/**
 * Human-only Production Pair P5 migration executor CLI.
 * Reuses m55_production_deployment_migration_authority live transport (no reimplementation).
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  acquireSecureStdinConnectionConfig,
  assertSecretSafeOutput,
  buildPairMigrationRegistryFromFiles,
  buildPairProductionObservationSqlManifest,
  computePairRegistrySha256,
  decidePairProductionMigrationStep,
  executePairProductionOneVersionViaLiveTransport,
  issuePairProductionHumanExecutorLiveConnectGrant,
  PAIR_PRODUCTION_CLERK_WEBHOOK_URL,
  PAIR_PRODUCTION_CONNECTION_USER,
  PAIR_PRODUCTION_HUMAN_EXECUTOR_MODULE_ID,
  PAIR_PRODUCTION_SESSION_POOLER_HOST,
  PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
  PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
  pairProductionTrafficProtectionRequiredForVersion,
  parsePairProductionTrafficProtectionEvidence,
  planPairProductionReadOnlyConnect,
  PRODUCTION_DATABASE_NAME,
  sealPairProductionObservationViaLiveTransport,
  serializeAuthorityValidationResult,
  validateProductionDeploymentMigrationAuthority,
  type PairProductionHumanExecutorLiveConnectGrant,
  type PairProductionTrafficProtectionEvidence,
  type ProductionDeploymentMigrationAuthority,
} from './m55_production_deployment_migration_authority.ts';
import { createDefaultExecutionPgClient } from '../../lib/m55/previewRemoteApply/remoteExecutionPgTransport.ts';
import type { ExecutionCredentialAcquisitionResult } from '../../lib/m55/previewRemoteApply/remoteExecutionCredentialAcquirer.ts';

export { PAIR_PRODUCTION_HUMAN_EXECUTOR_MODULE_ID };

export type PairProductionHumanExecutorDeps = {
  readonly acquireCredentials?: typeof acquireSecureStdinConnectionConfig;
  readonly createClient?: typeof createDefaultExecutionPgClient;
  readonly readPasswordFromClipboard?: () => string;
  readonly gitHead?: () => string;
};

function repoRoot(): string {
  return join(fileURLToPath(new URL('.', import.meta.url)), '../..');
}

function readPinnedTlsCaPem(root: string): string {
  const text = readFileSync(
    join(root, 'lib/m55/previewRemoteApply.remoteExecutionCredentialAndTransport.local.test.ts'),
    'utf8',
  );
  const match = text.match(/const SUPABASE_ROOT_2021_CA_PEM = `([^`]+)`/u);
  if (!match) throw new Error('HOLD_PAIR_TLS_CA_PIN_UNREADABLE');
  return match[1];
}

function readPasswordFromClipboardDefault(): string {
  const raw = execFileSync('pbpaste', [], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const trimmed = raw.trim();
  if (!trimmed) throw new Error('HOLD_PAIR_CLIPBOARD_PASSWORD_EMPTY');
  return trimmed;
}

function buildStdinConnectionConfigBuffer(root: string, password: string): Buffer {
  const config = {
    host: PAIR_PRODUCTION_SESSION_POOLER_HOST,
    port: 5432,
    database: PRODUCTION_DATABASE_NAME,
    user: PAIR_PRODUCTION_CONNECTION_USER,
    password,
    sslmode: 'require' as const,
    tlsCaPem: readPinnedTlsCaPem(root),
  };
  return Buffer.from(JSON.stringify(config), 'utf8');
}

function gitHeadDefault(root: string): string {
  const result = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' });
  if (result.status !== 0 || !result.stdout) throw new Error('HOLD_PAIR_GIT_HEAD_UNOBSERVED');
  return result.stdout.trim();
}

function parseArgs(argv: readonly string[]): {
  command: string | null;
  flags: Map<string, string | true>;
  positional: string[];
} {
  const flags = new Map<string, string | true>();
  const positional: string[] = [];
  let command: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token) continue;
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        flags.set(key, next);
        i++;
      } else {
        flags.set(key, true);
      }
      continue;
    }
    if (command === null) command = token;
    else positional.push(token);
  }
  return { command, flags, positional };
}

function flagTrue(flags: Map<string, string | true>, name: string): boolean {
  return flags.get(name) === true;
}

function flagString(flags: Map<string, string | true>, name: string): string | null {
  const value = flags.get(name);
  return typeof value === 'string' ? value : null;
}

function issueGrant(
  kind: 'READ_ONLY_OBSERVATION' | 'ONE_VERSION_APPLY',
  featureHead: string,
  sessionId: string,
): PairProductionHumanExecutorLiveConnectGrant {
  const issued = issuePairProductionHumanExecutorLiveConnectGrant(
    PAIR_PRODUCTION_HUMAN_EXECUTOR_MODULE_ID,
    {
      kind,
      approved_feature_head: featureHead,
      approved_production_app_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
      executor_session_id: sessionId,
    },
  );
  if (!('kind' in issued)) {
    emitJson({ ok: false, failed_flags: issued.failed_flags });
  }
  return issued;
}

function emitJson(payload: Record<string, unknown>): never {
  const text = JSON.stringify(payload);
  assertSecretSafeOutput(text);
  process.stdout.write(`${text}\n`);
  process.exit(payload.ok === true ? 0 : 1);
}

async function acquireProductionCredentials(
  deps: PairProductionHumanExecutorDeps,
  root: string,
  passwordSource: string,
): Promise<ExecutionCredentialAcquisitionResult> {
  const acquire = deps.acquireCredentials ?? acquireSecureStdinConnectionConfig;
  if (passwordSource === 'macos-clipboard') {
    let password = '';
    try {
      const readClipboard = deps.readPasswordFromClipboard ?? readPasswordFromClipboardDefault;
      password = readClipboard();
      const buffer = buildStdinConnectionConfigBuffer(root, password);
      password = '';
      return await acquire({ readBytes: () => buffer });
    } finally {
      password = '';
    }
  }
  return await acquire();
}

export async function runPairProductionHumanExecutorCli(
  argv: readonly string[],
  deps: PairProductionHumanExecutorDeps = {},
): Promise<number> {
  const root = repoRoot();
  const { command, flags, positional } = parseArgs(argv);
  if (!command) {
    emitJson({ ok: false, failed_flags: ['HOLD_PAIR_EXECUTOR_COMMAND_MISSING'] });
  }

  if (command === 'validate-authority') {
    const path = positional[0] ?? flagString(flags, 'authority-path');
    if (!path) emitJson({ ok: false, failed_flags: ['HOLD_PAIR_AUTHORITY_PATH_MISSING'] });
    let authority: ProductionDeploymentMigrationAuthority;
    try {
      const authorityPath = isAbsolute(path!) ? path! : join(root, path!);
      authority = JSON.parse(readFileSync(authorityPath, 'utf8')) as ProductionDeploymentMigrationAuthority;
    } catch {
      emitJson({ ok: false, failed_flags: ['HOLD_PAIR_AUTHORITY_JSON_UNREADABLE'] });
    }
    const result = validateProductionDeploymentMigrationAuthority(authority, { now: new Date() });
    process.stdout.write(`${serializeAuthorityValidationResult(result)}\n`);
    return result.ready ? 0 : 1;
  }

  const featureHeadObserved = (deps.gitHead ?? (() => gitHeadDefault(root)))();
  const approvedFeatureHead = flagString(flags, 'approved-feature-head') ?? featureHeadObserved;
  if (approvedFeatureHead !== featureHeadObserved) {
    emitJson({
      ok: false,
      failed_flags: ['HOLD_PAIR_FEATURE_HEAD_MISMATCH'],
      observed_feature_head: featureHeadObserved,
    });
  }

  const sessionId = flagString(flags, 'executor-session-id') ?? randomUUID();
  const passwordSource = flagString(flags, 'password-source') ?? 'stdin';

  if (command === 'observe') {
    if (!flagTrue(flags, 'human-production-read-only-session-authorized')) {
      emitJson({ ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_READ_ONLY_AUTH_MISSING'] });
    }
    const grant = issueGrant('READ_ONLY_OBSERVATION', approvedFeatureHead, sessionId);

    const acquisitionA = await acquireProductionCredentials(deps, root, passwordSource);
    const plan = planPairProductionReadOnlyConnect(acquisitionA, true, grant);
    if (plan.failed_flags.length > 0) {
      emitJson({ ok: false, failed_flags: plan.failed_flags });
    }
    const acquisitionB = await acquireProductionCredentials(deps, root, passwordSource);
    const sealed = await sealPairProductionObservationViaLiveTransport({
      connect_plan: plan,
      acquisition: acquisitionB,
      human_production_live_session_authorized: true,
      live_connect_grant: grant,
      createClient: deps.createClient,
      root,
    });
    if (!sealed.ok) {
      emitJson({
        ok: false,
        failed_flags: sealed.failed_flags,
        live_socket_opened: sealed.live_socket_opened,
      });
    }
    const manifest = buildPairProductionObservationSqlManifest(root);
    const registrySha = computePairRegistrySha256(buildPairMigrationRegistryFromFiles(root));
    emitJson({
      ok: true,
      command: 'observe',
      observed_feature_head: featureHeadObserved,
      observed_production_app_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
      manifest_preflight_sha256: manifest.preflight.sha256,
      manifest_postcheck_sha256: manifest.postcheck.sha256,
      pair_registry_sha256: registrySha,
      pair_observed_preflight_identity:
        sealed.session.acquisition_bundle.preflight_sql_row.pair_observed_preflight_identity,
      pair_required_apply_versions:
        sealed.session.acquisition_bundle.preflight_sql_row.pair_required_apply_versions,
      pair_history_object_contract_green:
        sealed.session.acquisition_bundle.preflight_sql_row.pair_history_object_contract_green,
      executor_session_id: sessionId,
    });
  }

  if (command === 'apply-one') {
    if (!flagTrue(flags, 'human-production-migration-apply-authorized')) {
      emitJson({ ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_APPLY_NOT_HUMAN_AUTHORIZED'] });
    }
    const approvedPreflightIdentity = flagString(flags, 'approved-preflight-identity');
    const approvedApplyRaw = flagString(flags, 'approved-required-apply-versions');
    const trafficPath = flagString(flags, 'traffic-evidence-json');
    if (!approvedPreflightIdentity || !/^[0-9a-f]{32}$/.test(approvedPreflightIdentity)) {
      emitJson({ ok: false, failed_flags: ['HOLD_PAIR_APPROVED_PREFLIGHT_IDENTITY_SHAPE'] });
    }
    if (!approvedApplyRaw) {
      emitJson({ ok: false, failed_flags: ['HOLD_PAIR_APPROVED_APPLY_SET_MISSING'] });
    }
    const approvedRequiredApplyVersions = approvedApplyRaw!
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    if (!trafficPath) {
      emitJson({ ok: false, failed_flags: ['HOLD_PAIR_TRAFFIC_EVIDENCE_PATH_MISSING'] });
    }
    let trafficEvidence: PairProductionTrafficProtectionEvidence;
    try {
      const parsed = parsePairProductionTrafficProtectionEvidence(
        JSON.parse(
          readFileSync(isAbsolute(trafficPath!) ? trafficPath! : join(root, trafficPath!), 'utf8'),
        ),
      );
      if (!parsed.ok) emitJson({ ok: false, failed_flags: parsed.failed_flags });
      trafficEvidence = parsed.evidence;
    } catch {
      emitJson({ ok: false, failed_flags: ['HOLD_PAIR_TRAFFIC_EVIDENCE_JSON_UNREADABLE'] });
    }

    const grant = issueGrant('ONE_VERSION_APPLY', approvedFeatureHead, sessionId);

    const acquisitionPlan = await acquireProductionCredentials(deps, root, passwordSource);
    const plan = planPairProductionReadOnlyConnect(acquisitionPlan, true, grant);
    if (plan.failed_flags.length > 0) emitJson({ ok: false, failed_flags: plan.failed_flags });

    const acquisitionSeal = await acquireProductionCredentials(deps, root, passwordSource);
    const sealed = await sealPairProductionObservationViaLiveTransport({
      connect_plan: plan,
      acquisition: acquisitionSeal,
      human_production_live_session_authorized: true,
      live_connect_grant: grant,
      createClient: deps.createClient,
      root,
    });
    if (!sealed.ok) {
      emitJson({
        ok: false,
        failed_flags: sealed.failed_flags,
        live_socket_opened: sealed.live_socket_opened,
      });
    }

    const observedIdentity =
      sealed.session.acquisition_bundle.preflight_sql_row.pair_observed_preflight_identity;
    const observedRequired =
      sealed.session.acquisition_bundle.preflight_sql_row.pair_required_apply_versions;

    if (observedIdentity !== approvedPreflightIdentity) {
      emitJson({
        ok: false,
        failed_flags: ['HOLD_PAIR_STALE_PREFLIGHT'],
        observed_preflight_identity: observedIdentity,
        approved_preflight_identity: approvedPreflightIdentity,
      });
    }
    if (
      observedRequired.length !== approvedRequiredApplyVersions.length ||
      observedRequired.some((v, i) => v !== approvedRequiredApplyVersions[i])
    ) {
      emitJson({
        ok: false,
        failed_flags: ['HOLD_PAIR_APPLY_SET_CHANGED'],
        observed_required_apply_versions: observedRequired,
      });
    }
    const nextVersion = observedRequired[0] ?? null;
    if (!nextVersion) {
      emitJson({ ok: false, failed_flags: ['HOLD_PAIR_NEXT_VERSION_INELIGIBLE'], action: 'COMPLETE' });
    }
    const window = pairProductionTrafficProtectionRequiredForVersion(nextVersion!);
    const trafficForDecision: PairProductionTrafficProtectionEvidence = {
      ...trafficEvidence!,
      stripe_hold_required: window.stripe_hold_required,
      clerk_hold_required: window.clerk_hold_required,
    };

    const decision = decidePairProductionMigrationStep({
      connect_plan: plan,
      sealed_session: sealed.session,
      human_production_migration_apply_authorized: true,
      acquisition_channel: 'PRODUCTION_READ_ONLY_SESSION_SQL',
      approved_preflight_identity: approvedPreflightIdentity!,
      observed_preflight_identity: observedIdentity,
      postcheck_identity: sealed.session.acquisition_bundle.postcheck_pair_observed_preflight_identity,
      approved_required_apply_versions: approvedRequiredApplyVersions,
      observed_required_apply_versions: observedRequired,
      pair_registry_sha256: sealed.session.registry_sha256,
      commit_ack_class: 'NOT_STARTED',
      observation_stop_required:
        sealed.session.acquisition_bundle.preflight_sql_row.pair_observation_preview_ledger_count !== 0,
      history_gap: false,
      traffic_protection_evidence: trafficForDecision,
    });
    if (decision.action !== 'APPLY_ONE' || !decision.version) {
      emitJson({
        ok: false,
        failed_flags: decision.failed_flags,
        action: decision.action,
      });
    }

    const acquisitionApply = await acquireProductionCredentials(deps, root, passwordSource);
    const applied = await executePairProductionOneVersionViaLiveTransport({
      decision,
      sealed_session: sealed.session,
      acquisition: acquisitionApply,
      human_production_migration_apply_authorized: true,
      live_connect_grant: grant,
      createClient: deps.createClient,
      root,
    });
    emitJson({
      ok: applied.ok,
      command: 'apply-one',
      version: applied.ok ? applied.version : decision.version,
      commit_ack_class: applied.commit_ack_class,
      post_commit_verification: applied.post_commit_verification,
      live_socket_opened: applied.live_socket_opened,
      failed_flags: applied.ok ? [] : applied.failed_flags,
      executor_session_id: sessionId,
    });
  }

  emitJson({ ok: false, failed_flags: ['HOLD_PAIR_EXECUTOR_COMMAND_UNKNOWN'] });
}

const entryPath = process.argv[1];
const isCliMain =
  typeof entryPath === 'string' &&
  import.meta.url === pathToFileURL(entryPath).href;
if (isCliMain) {
  void runPairProductionHumanExecutorCli(process.argv.slice(2)).then((code) => process.exit(code));
}
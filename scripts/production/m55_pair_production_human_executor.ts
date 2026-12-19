/**
 * Human-only Production Pair P5 migration executor CLI.
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  acquireSecureStdinConnectionConfig,
  assertSecretSafeOutput,
  buildPairMigrationRegistryFromFiles,
  buildPairApplyObservationEnvelope,
  buildPairP5HumanAuthorityPreparationDraft,
  validatePairApplyObservationEnvelopeForAuthorityPreparation,
  type PairProductionExecutionLatchReconciliationEvidence,
  buildPairProductionObservationSqlManifest,
  computePairRegistrySha256,
  computePairApplySetFromObservation,
  computeProductionDeploymentAuthorityMaterialSha256,
  releasePairProductionExecutionLatchAfterHumanReconciliation,
  decidePairProductionMigrationStep,
  executePairProductionOneVersionViaLiveTransport,
  issuePairProductionHumanExecutorAuthorityBinding,
  issuePairProductionHumanExecutorAuthorityGate,
  issuePairProductionHumanExecutorLiveConnectSession,
  latchPairProductionAmbiguousCommitAck,
  pairProductionAmbiguousCommitAckBlocksExecutor,
  pairProductionExecutionLatchBlocksCommand,
  pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny,
  PAIR_PRODUCTION_CLERK_WEBHOOK_URL,
  PAIR_PRODUCTION_CONNECTION_USER,
  PAIR_PRODUCTION_HUMAN_EXECUTOR_MODULE_ID,
  PAIR_PRODUCTION_SESSION_POOLER_HOST,
  PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
  PAIR_CANONICAL_VERSIONS,
  PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
  PAIR_P5_PRODUCTION_DEPLOYMENT_MIGRATION_GATE_TITLE,
  PAIR_SELECTED_CUTOVER_SOLUTION,
  PAIR_VERCEL_CUTOVER_CLERK_RULE_NAME,
  PAIR_VERCEL_CUTOVER_STRIPE_RULE_NAME,
  pairProductionObservationSealTrustIssued,
  pairProductionTrafficProtectionRequiredForVersion,
  parsePairProductionTrafficProtectionEvidence,
  planPairProductionReadOnlyConnect,
  rejectApplySetChangedAfterApproval,
  validatePairProductionAssembledTrafficEvidenceImmutability,
  validatePairProductionTrafficProtectionEvidence,
  verifyPairProductionAppIdentityAgainstMain,
  type PairApplyObservation,
  PRODUCTION_DATABASE_NAME,
  sealPairProductionObservationViaLiveTransport,
  serializeAuthorityValidationResult,
  validateProductionDeploymentMigrationAuthority,
  type PairProductionEvidenceClass,
  type PairProductionHumanExecutorAuthorityBinding,
  type PairProductionHumanExecutorLiveConnectSession,
  type PairProductionTrafficProtectionEvidence,
  type PairProductionVercelDenyProbeEvidence,
  type ProductionDeploymentMigrationAuthority,
} from './m55_production_deployment_migration_authority.ts';
import { createDefaultExecutionPgClient } from '../../lib/m55/previewRemoteApply/remoteExecutionPgTransport.ts';
import type { ExecutionCredentialAcquisitionResult } from '../../lib/m55/previewRemoteApply/remoteExecutionCredentialAcquirer.ts';
import {
  pairProductionAuthorityNonceFile,
  pairProductionAuthorityNonceSpent,
  readPairProductionPrivateJson,
  signPairProductionAuthorityLocally,
  verifyPairProductionAuthoritySignature,
} from './m55_pair_production_authority_signature.ts';


export { PAIR_PRODUCTION_HUMAN_EXECUTOR_MODULE_ID };

export type UrlProbeResult = {
  readonly http_status: number;
  readonly response_headers: Readonly<Record<string, string>>;
  readonly response_body_prefix: string;
};

export type PairProductionHumanExecutorDeps = {
  readonly acquireCredentials?: typeof acquireSecureStdinConnectionConfig;
  readonly createClient?: typeof createDefaultExecutionPgClient;
  readonly readPasswordFromClipboard?: () => string | Buffer;
  readonly gitHead?: () => string;
  readonly nowMs?: () => number;
  readonly probePostUrl?: (url: string) => UrlProbeResult;
  readonly synthetic_local_proof?: boolean;
  readonly verifyProductionAppIdentity?: typeof verifyPairProductionAppIdentityAgainstMain;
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
  const raw = execFileSync('pbpaste', [], { encoding: 'buffer', stdio: ['ignore', 'pipe', 'pipe'] });
  if (raw.length === 0) throw new Error('HOLD_PAIR_CLIPBOARD_PASSWORD_EMPTY');
  return raw.toString('utf8');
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

function finish(payload: Record<string, unknown>): number {
  const text = JSON.stringify(payload);
  assertSecretSafeOutput(text);
  process.stdout.write(`${text}\n`);
  return payload.ok === true ? 0 : 1;
}

function issueSession(
  input: {
    executor_session_id: string;
    approved_feature_head: string;
    authority_material_sha256?: string;
    read_only_observation_authorized: boolean;
    one_version_apply_authorized: boolean;
    initial_read_only_observation?: boolean;
  },
): PairProductionHumanExecutorLiveConnectSession | number {
  const issued = issuePairProductionHumanExecutorLiveConnectSession(
    PAIR_PRODUCTION_HUMAN_EXECUTOR_MODULE_ID,
    input,
  );
  if (!('executor_session_id' in issued)) {
    return finish({ ok: false, failed_flags: issued.failed_flags });
  }
  return issued;
}

type CredentialCache = { readBytes: () => Buffer };

function buildCredentialCache(
  deps: PairProductionHumanExecutorDeps,
  root: string,
  passwordSource: string,
): CredentialCache | { error: string } {
  if (passwordSource === 'macos-clipboard') {
    try {
      const readClipboard = deps.readPasswordFromClipboard ?? readPasswordFromClipboardDefault;
      const raw = readClipboard();
      const password = typeof raw === 'string' ? raw : raw.toString('utf8');
      const buffer = buildStdinConnectionConfigBuffer(root, password);
      return { readBytes: () => Buffer.from(buffer) };
    } catch {
      return { error: 'HOLD_PAIR_CLIPBOARD_PASSWORD_EMPTY' };
    }
  }
  return { readBytes: () => Buffer.alloc(0) };
}

async function acquireProductionCredentials(
  deps: PairProductionHumanExecutorDeps,
  cache: CredentialCache | null,
  passwordSource: string,
): Promise<ExecutionCredentialAcquisitionResult> {
  const acquire = deps.acquireCredentials ?? acquireSecureStdinConnectionConfig;
  if (passwordSource === 'macos-clipboard' && cache) {
    return await acquire({ readBytes: cache.readBytes });
  }
  return await acquire();
}

function loadAuthorityJson(
  root: string,
  path: string | null,
  nowMs: number,
): ProductionDeploymentMigrationAuthority | { error: string } {
  if (!path) return { error: 'HOLD_PAIR_AUTHORITY_PATH_MISSING' };
  try {
    const authorityPath = isAbsolute(path) ? path : join(root, path);
    const verified = verifyPairProductionAuthoritySignature(readPairProductionPrivateJson(authorityPath), nowMs);
    if ('error' in verified) return verified;
    if (verified.authority.gate_title !== PAIR_P5_PRODUCTION_DEPLOYMENT_MIGRATION_GATE_TITLE) {
      return { error: 'HOLD_PAIR_AUTHORITY_GATE_TITLE_MISMATCH' };
    }
    return verified.authority;
  } catch {
    return { error: 'HOLD_PAIR_AUTHORITY_JSON_UNREADABLE' };
  }
}

function evidenceClassForRun(syntheticProof: boolean): PairProductionEvidenceClass {
  return syntheticProof ? 'LOCAL_SYNTHETIC_PROOF' : 'PRODUCTION_HUMAN_AUTHORITY';
}

function parseRawHttpHeaders(headerBlock: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const line of headerBlock.split(/\r?\n/u)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (key.length > 0) headers[key] = value;
  }
  return headers;
}

export function probePostUrlWithCurl(url: string): UrlProbeResult {
  const result = spawnSync(
    'curl',
    [
      '-sS',
      '-D',
      '-',
      '-o',
      '-',
      '-X',
      'POST',
      '--max-time',
      '30',
      url,
    ],
    { encoding: 'buffer', maxBuffer: 64 * 1024 },
  );
  if (result.error || result.status !== 0) {
    throw new Error('HOLD_PAIR_TRAFFIC_PROBE_CURL_FAILED');
  }
  const raw = result.stdout;
  const split = raw.indexOf(Buffer.from('\r\n\r\n'));
  const headerEnd = split >= 0 ? split : raw.indexOf(Buffer.from('\n\n'));
  if (headerEnd < 0) throw new Error('HOLD_PAIR_TRAFFIC_PROBE_HEADERS_UNPARSEABLE');
  const headerText = raw.subarray(0, headerEnd).toString('utf8');
  const bodyBuf = raw.subarray(headerEnd + (split >= 0 ? 4 : 2));
  const statusLine = headerText.split(/\r?\n/u)[0] ?? '';
  const statusMatch = statusLine.match(/ (\d{3}) /);
  const http_status = statusMatch ? Number(statusMatch[1]) : 0;
  const response_headers = parseRawHttpHeaders(headerText);
  return {
    http_status,
    response_headers,
    response_body_prefix: bodyBuf.subarray(0, 256).toString('utf8'),
  };
}

function buildProbeEvidence(
  url: string,
  executorSessionId: string,
  acquiredAtMs: number,
  probe: UrlProbeResult,
): PairProductionVercelDenyProbeEvidence {
  return {
    request_method: 'POST',
    request_url: url,
    http_status: probe.http_status,
    response_headers: probe.response_headers,
    response_body_prefix: probe.response_body_prefix,
    executor_session_id: executorSessionId,
    acquired_at_ms: acquiredAtMs,
  };
}

function mergeTrafficAttestations(
  base: Record<string, unknown>,
  flags: Map<string, string | true>,
  sessionId: string,
  assembledAtMs: number,
): Record<string, unknown> {
  return {
    ...base,
    mechanism: PAIR_SELECTED_CUTOVER_SOLUTION,
    executor_session_id: sessionId,
    evidence_assembled_at_ms: assembledAtMs,
    stripe_rule_name: PAIR_VERCEL_CUTOVER_STRIPE_RULE_NAME,
    clerk_rule_name: PAIR_VERCEL_CUTOVER_CLERK_RULE_NAME,
    stripe_webhook_url: PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
    clerk_webhook_url: PAIR_PRODUCTION_CLERK_WEBHOOK_URL,
    stripe_hold_active_attested: flagTrue(flags, 'stripe-hold-active-attested'),
    clerk_hold_active_attested: flagTrue(flags, 'clerk-hold-active-attested'),
    stripe_recent_delivery_count_zero_attested: flagTrue(
      flags,
      'stripe-recent-delivery-count-zero-attested',
    ),
    stripe_in_flight_webhook_processing_quiesced_attested: flagTrue(
      flags,
      'stripe-in-flight-webhook-processing-quiesced-attested',
    ),
    stripe_unprocessed_events_preservation_acknowledged: flagTrue(
      flags,
      'stripe-unprocessed-events-preservation-acknowledged',
    ),
    failed_fulfillment_recovery_hold_acknowledged: flagTrue(
      flags,
      'failed-fulfillment-recovery-hold-acknowledged',
    ),
    clerk_recent_delivery_count_zero_attested: flagTrue(
      flags,
      'clerk-recent-delivery-count-zero-attested',
    ),
    clerk_in_flight_webhook_processing_quiesced_attested: flagTrue(
      flags,
      'clerk-in-flight-webhook-processing-quiesced-attested',
    ),
    in_flight_checkout_sessions_zero_attested: flagTrue(
      flags,
      'in-flight-checkout-sessions-zero-attested',
    ),
    no_provider_endpoint_disable_attested: flagTrue(
      flags,
      'no-provider-endpoint-disable-attested',
    ),
  };
}

export async function runPairProductionHumanExecutorCli(
  argv: readonly string[],
  deps: PairProductionHumanExecutorDeps = {},
): Promise<number> {
  const root = repoRoot();
  const { command, flags, positional } = parseArgs(argv);
  if (!command) {
    return finish({ ok: false, failed_flags: ['HOLD_PAIR_EXECUTOR_COMMAND_MISSING'] });
  }

  if (command === 'preflight-traffic-hold-probes') {
    const trafficExactVersion = flagString(flags, 'traffic-exact-version');
    if (!trafficExactVersion || !PAIR_CANONICAL_VERSIONS.includes(trafficExactVersion)) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_TRAFFIC_EXACT_VERSION_INVALID'] });
    }
    const trafficProtectionWindow = pairProductionTrafficProtectionRequiredForVersion(trafficExactVersion);
    const targets: Array<'stripe' | 'clerk'> = [];
    if (trafficProtectionWindow.stripe_hold_required) targets.push('stripe');
    if (trafficProtectionWindow.clerk_hold_required) targets.push('clerk');
    if (targets.length === 0) {
      return finish({
        ok: true,
        command: 'preflight-traffic-hold-probes',
        probes_required: 0,
        traffic_exact_version: trafficExactVersion,
      });
    }
    const failed: string[] = [];
    const acquiredAtMs = deps.nowMs?.() ?? Date.now();
    for (const target of targets) {
      const url =
        target === 'stripe' ? PAIR_PRODUCTION_STRIPE_WEBHOOK_URL : PAIR_PRODUCTION_CLERK_WEBHOOK_URL;
      let probe: UrlProbeResult;
      try {
        probe = deps.probePostUrl?.(url) ?? probePostUrlWithCurl(url);
      } catch {
        failed.push(
          target === 'stripe'
            ? 'HOLD_PAIR_TRAFFIC_STRIPE_EDGE_DENY_UNPROVEN'
            : 'HOLD_PAIR_TRAFFIC_CLERK_EDGE_DENY_UNPROVEN',
        );
        continue;
      }
      const denyProbe = buildProbeEvidence(url, 'preflight-traffic-diagnostic', acquiredAtMs, probe);
      if (!pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(denyProbe, url)) {
        failed.push(
          target === 'stripe'
            ? 'HOLD_PAIR_TRAFFIC_STRIPE_EDGE_DENY_UNPROVEN'
            : 'HOLD_PAIR_TRAFFIC_CLERK_EDGE_DENY_UNPROVEN',
        );
      }
    }
    if (failed.length > 0) {
      return finish({
        ok: false,
        failed_flags: [...new Set(failed)],
        command: 'preflight-traffic-hold-probes',
        traffic_exact_version: trafficExactVersion,
      });
    }
    return finish({
      ok: true,
      command: 'preflight-traffic-hold-probes',
      probes_required: targets.length,
      traffic_exact_version: trafficExactVersion,
    });
  }

  if (command === 'sign-authority') {
    const authorityPath = flagString(flags, 'unsigned-authority-json');
    const observationPath = flagString(flags, 'pair-apply-observation-json');
    const output = flagString(flags, 'output');
    const observedProduction = flagString(flags, 'observed-production-deployment-commit');
    if (!flagTrue(flags, 'human-production-authority-signing-authorized') || !authorityPath || !observationPath ||
        !output || !observedProduction || ![authorityPath, observationPath, output].every(isAbsolute)) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNING_INPUT'] });
    }
    // This command only issues Human-local evidence. It never acquires database credentials.
    try {
      const authority = readPairProductionPrivateJson(authorityPath) as ProductionDeploymentMigrationAuthority;
      const nowMs = Date.now();
      const observed = validatePairApplyObservationEnvelopeForAuthorityPreparation(readPairProductionPrivateJson(observationPath));
      if (!observed.ok) return finish({ ok: false, failed_flags: observed.failed_flags });
      const { envelope } = observed;
      const manifest = buildPairProductionObservationSqlManifest(root);
      const plan = computePairApplySetFromObservation(envelope.pair_apply_observation);
      const main = verifyPairProductionAppIdentityAgainstMain(root);
      if (!main.ok || main.main_commit !== observedProduction ||
          envelope.acquisition_evidence_class !== 'PRODUCTION_HUMAN_AUTHORITY' ||
          envelope.observed_feature_head !== authority.approved_feature_head ||
          envelope.observed_production_deployment_commit !== observedProduction ||
          envelope.manifest_preflight_sha256 !== manifest.preflight.sha256 ||
          envelope.manifest_postcheck_sha256 !== manifest.postcheck.sha256 ||
          plan.stop_required || plan.required_apply_versions.length === 0 ||
          !Number.isFinite(Date.parse(authority.issued_at)) || Date.parse(authority.issued_at) > nowMs ||
          !Number.isFinite(Date.parse(authority.expires_at)) || Date.parse(authority.expires_at) <= nowMs ||
          authority.gate_title !== PAIR_P5_PRODUCTION_DEPLOYMENT_MIGRATION_GATE_TITLE ||
          authority.approved_feature_head !== gitHeadDefault(root) ||
          authority.approved_main_commit !== observedProduction ||
          authority.current_production_deployment_commit !== observedProduction ||
          !/^[a-f0-9]{64}$/.test(authority.execution_nonce_hash) ||
          !/^[a-f0-9]{64}$/.test(authority.human_approval_phrase_hash)) {
        return finish({ ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNING_BINDING'] });
      }
      const validation = validateProductionDeploymentMigrationAuthority(authority, {
        now: new Date(nowMs), root, observedMainCommit: main.main_commit,
        observedProductionDeploymentCommit: observedProduction,
        observedFeatureHead: envelope.observed_feature_head,
        observedRegistrySha256: computePairRegistrySha256(buildPairMigrationRegistryFromFiles(root)),
        observedPreflightIdentity: plan.preflight_identity,
        observedSchemaIdentity: plan.preflight_identity,
        observedRequiredApplyVersions: plan.required_apply_versions,
      });
      if (!validation.ready) return finish({ ok: false, failed_flags: validation.failed_flags });
      if (pairProductionAuthorityNonceSpent(pairProductionAuthorityNonceFile(root, authority.execution_nonce_hash))) {
        return finish({ ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_AUTHORITY_NONCE_USED'] });
      }
      signPairProductionAuthorityLocally(authority, output, nowMs);
      return finish({ ok: true, command: 'sign-authority' });
    } catch {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNING_FAILED'] });
    }
  }

  if (command === 'validate-authority') {
    const path = positional[0] ?? flagString(flags, 'authority-path');
    const authority = loadAuthorityJson(root, path, deps.nowMs?.() ?? Date.now());
    if ('error' in authority) return finish({ ok: false, failed_flags: [authority.error] });
    try {
      if (pairProductionAuthorityNonceSpent(pairProductionAuthorityNonceFile(root, authority.execution_nonce_hash))) {
        return finish({ ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_AUTHORITY_NONCE_USED'] });
      }
    } catch {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_AUTHORITY_NONCE_STORAGE'] });
    }
    const approvedFeatureHead = flagString(flags, 'approved-feature-head');
    const featureHeadObserved = (deps.gitHead ?? (() => gitHeadDefault(root)))();
    const observedFeatureHead = approvedFeatureHead ?? featureHeadObserved;
    const observedProductionDeployment =
      flagString(flags, 'observed-production-deployment-commit') ?? undefined;
    const observedPreflight = flagString(flags, 'observed-preflight-identity');
    const observedApplyRaw = flagString(flags, 'observed-required-apply-versions');
    const observedApply = observedApplyRaw
      ? observedApplyRaw.split(',').map((v) => v.trim()).filter(Boolean)
      : undefined;
    const result = validateProductionDeploymentMigrationAuthority(authority, {
      now: new Date(deps.nowMs?.() ?? Date.now()),
      root,
      observedMainCommit: flagString(flags, 'observed-main-commit') ?? undefined,
      observedFeatureHead,
      observedRegistrySha256:
        flagString(flags, 'observed-registry-sha256') ??
        computePairRegistrySha256(buildPairMigrationRegistryFromFiles(root)),
      observedPreflightIdentity: observedPreflight ?? undefined,
      observedRequiredApplyVersions: observedApply,
      observedProductionDeploymentCommit: observedProductionDeployment,
      observedSchemaIdentity:
        flagString(flags, 'observed-schema-identity') ?? observedPreflight ?? undefined,
    });
    process.stdout.write(`${serializeAuthorityValidationResult(result)}\n`);
    return result.ready ? 0 : 1;
  }

  if (command === 'prepare-authority-fields') {
    const observationPath = flagString(flags, 'pair-apply-observation-json');
    const featureHead = flagString(flags, 'approved-feature-head');
    const productionCommit = flagString(flags, 'observed-production-deployment-commit');
    if (featureHead && featureHead !== (deps.gitHead ?? (() => gitHeadDefault(root)))()) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_FEATURE_HEAD_MISMATCH'] });
    }
    let pairApplyObservation: PairApplyObservation | undefined;
    let observedPreflightFromEnvelope: string | undefined;
    if (observationPath) {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(
          readFileSync(
            isAbsolute(observationPath) ? observationPath : join(root, observationPath),
            'utf8',
          ),
        );
      } catch {
        return finish({ ok: false, failed_flags: ['HOLD_PAIR_AUTHORITY_PREPARATION_OBSERVATION_UNREADABLE'] });
      }
      const envelopeParsed = validatePairApplyObservationEnvelopeForAuthorityPreparation(parsedJson);
      if (!envelopeParsed.ok) {
        return finish({ ok: false, failed_flags: envelopeParsed.failed_flags });
      }
      const manifest = buildPairProductionObservationSqlManifest(root);
      if (
        envelopeParsed.envelope.manifest_preflight_sha256 !== manifest.preflight.sha256 ||
        envelopeParsed.envelope.manifest_postcheck_sha256 !== manifest.postcheck.sha256
      ) {
        return finish({ ok: false, failed_flags: ['HOLD_PAIR_APPLY_OBSERVATION_ENVELOPE_MANIFEST_MISMATCH'] });
      }
      if (
        envelopeParsed.envelope.acquisition_evidence_class === 'PRODUCTION_HUMAN_AUTHORITY' &&
        (envelopeParsed.envelope.observed_feature_head !== featureHead ||
          envelopeParsed.envelope.observed_production_deployment_commit !== productionCommit)
      ) {
        return finish({ ok: false, failed_flags: ['HOLD_PAIR_AUTHORITY_PREPARATION_OBSERVATION_COMMIT_MISMATCH'] });
      }
      const envelopePreflightIdentity = envelopeParsed.envelope.pair_observed_preflight_identity;
      const observedPreflightFlag =
        flagString(flags, 'observed-preflight-identity') ??
        flagString(flags, 'observed-schema-identity') ??
        envelopePreflightIdentity;
      if (observedPreflightFlag !== envelopePreflightIdentity) {
        return finish({ ok: false, failed_flags: ['HOLD_PAIR_AUTHORITY_PREPARATION_PREFLIGHT_OBSERVATION_MISMATCH'] });
      }
      pairApplyObservation = envelopeParsed.envelope.pair_apply_observation;
      observedPreflightFromEnvelope = envelopePreflightIdentity;
    }
    const prep = buildPairP5HumanAuthorityPreparationDraft({
      root,
      pair_apply_observation: pairApplyObservation,
      observedMainCommit: flagString(flags, 'observed-main-commit') ?? undefined,
      observedFeatureHead: featureHead ?? undefined,
      observedProductionDeploymentCommit: productionCommit ?? undefined,
      observedPreflightIdentity:
        flagString(flags, 'observed-preflight-identity') ??
        flagString(flags, 'observed-schema-identity') ??
        observedPreflightFromEnvelope,
    });
    const prepJson = `${JSON.stringify(prep, null, 2)}\n`;
    process.stdout.write(prepJson);
    const prepOutPath = flagString(flags, 'output');
    if (prepOutPath) {
      const resolvedPrepOut = isAbsolute(prepOutPath) ? prepOutPath : join(root, prepOutPath);
      writeFileSync(resolvedPrepOut, prepJson, { encoding: 'utf8', mode: 0o600 });
    }
    if (!prep.preparation_ready) {
      return finish({ ok: false, failed_flags: [...prep.failed_flags] });
    }
    return finish({ ok: true, command: 'prepare-authority-fields' });
  }

  if (command === 'reconcile-execution-latch') {
    const authorityPath = flagString(flags, 'authority-json');
    if (!authorityPath) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_AUTHORITY_PATH_MISSING'] });
    }
    const resolvedAuthorityPath = isAbsolute(authorityPath) ? authorityPath : join(root, authorityPath);
    const authority = loadAuthorityJson(root, resolvedAuthorityPath, deps.nowMs?.() ?? Date.now());
    if ('error' in authority) return finish({ ok: false, failed_flags: [authority.error] });
    const recoveryApproved = flagTrue(flags, 'human-pair-production-execution-recovery-approved');
    const latchReleaseApproved = flagTrue(
      flags,
      'human-pair-production-execution-latch-release-approved',
    );
    const reconcilePreflight = flagString(flags, 'reconciliation-preflight-identity');
    const reconcileObservedRaw = flagString(flags, 'reconciliation-observed-at-ms');
    const reconcileVersion = flagString(flags, 'reconciliation-latch-version');
    const reconcileState = flagString(flags, 'reconciliation-latch-state');
    const reconcileMaterial = flagString(flags, 'reconciliation-latch-material-sha256');
    const reconcileNonce = flagString(flags, 'reconciliation-latch-execution-nonce-hash');
    const reconcileDisposition = flagString(flags, 'reconciliation-commit-disposition');
    if (
      !reconcilePreflight ||
      !reconcileObservedRaw ||
      !reconcileVersion ||
      !reconcileState ||
      !reconcileMaterial ||
      !reconcileNonce ||
      (reconcileDisposition !== 'COMMIT_ACK_AMBIGUOUS' &&
        reconcileDisposition !== 'COMMIT_ACK_CONFIRMED_UNVERIFIED' &&
        reconcileDisposition !== 'COMMIT_ATTEMPT_PENDING')
    ) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_EXECUTION_LATCH_RECONCILE_EVIDENCE_MISSING'] });
    }
    const reconcileObservedMs = Number(reconcileObservedRaw);
    const releaseAtMs = deps.nowMs?.() ?? Date.now();
    const observedApplyRaw = flagString(flags, 'observed-required-apply-versions');
    const observedApply = observedApplyRaw
      ? observedApplyRaw.split(',').map((v) => v.trim()).filter(Boolean)
      : undefined;
    const authorityValidation = validateProductionDeploymentMigrationAuthority(authority, {
      now: new Date(releaseAtMs),
      root,
      observedMainCommit: flagString(flags, 'observed-main-commit') ?? undefined,
      observedFeatureHead: flagString(flags, 'approved-feature-head') ?? authority.approved_feature_head,
      observedRegistrySha256:
        flagString(flags, 'observed-registry-sha256') ??
        computePairRegistrySha256(buildPairMigrationRegistryFromFiles(root)),
      observedPreflightIdentity: reconcilePreflight,
      observedRequiredApplyVersions: observedApply ?? [...authority.approved_required_apply_versions],
      observedProductionDeploymentCommit:
        flagString(flags, 'observed-production-deployment-commit') ??
        authority.current_production_deployment_commit,
      observedSchemaIdentity: reconcilePreflight,
    });
    const reconciliation: PairProductionExecutionLatchReconciliationEvidence = {
      reconciliation_read_only_preflight_identity: reconcilePreflight,
      reconciled_latch_version: reconcileVersion,
      reconciled_latch_state: reconcileState as PairProductionExecutionLatchReconciliationEvidence['reconciled_latch_state'],
      reconciled_latch_authority_material_sha256: reconcileMaterial,
      reconciled_latch_execution_nonce_hash: reconcileNonce,
      commit_disposition: reconcileDisposition,
      reconciliation_observed_at_ms: reconcileObservedMs,
    };
    const latchRootFlag = flagString(flags, 'latch-root');
    const latchRoot = latchRootFlag
      ? isAbsolute(latchRootFlag)
        ? latchRootFlag
        : join(root, latchRootFlag)
      : root;
    const release = releasePairProductionExecutionLatchAfterHumanReconciliation({
      latch_root: latchRoot,
      human_execution_recovery_approved: recoveryApproved,
      human_execution_latch_release_approved: latchReleaseApproved,
      new_authority: authority,
      reconciliation,
      authority_validation: authorityValidation,
      release_at_ms: releaseAtMs,
      authority_json_path: resolvedAuthorityPath,
    });
    if (!release.ok) return finish({ ok: false, failed_flags: release.failed_flags });
    return finish({ ok: true, command: 'reconcile-execution-latch' });
  }

  if (command === 'traffic-probe') {
    const sessionId = flagString(flags, 'executor-session-id');
    const target = flagString(flags, 'target');
    const outPath = flagString(flags, 'output');
    if (!sessionId || sessionId.length < 8) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_EXECUTOR_SESSION_ID'] });
    }
    if (target !== 'stripe' && target !== 'clerk') {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_TRAFFIC_PROBE_TARGET_INVALID'] });
    }
    const url =
      target === 'stripe' ? PAIR_PRODUCTION_STRIPE_WEBHOOK_URL : PAIR_PRODUCTION_CLERK_WEBHOOK_URL;
    const acquiredAtMs = deps.nowMs?.() ?? Date.now();
    let probe: UrlProbeResult;
    try {
      probe = deps.probePostUrl?.(url) ?? probePostUrlWithCurl(url);
    } catch {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_TRAFFIC_PROBE_CURL_FAILED'] });
    }
    const denyProbe = buildProbeEvidence(url, sessionId, acquiredAtMs, probe);
    if (!pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(denyProbe, url)) {
      return finish({
        ok: false,
        failed_flags: [
          target === 'stripe'
            ? 'HOLD_PAIR_TRAFFIC_STRIPE_EDGE_DENY_UNPROVEN'
            : 'HOLD_PAIR_TRAFFIC_CLERK_EDGE_DENY_UNPROVEN',
        ],
        command: 'traffic-probe',
        target,
        http_status: denyProbe.http_status,
      });
    }
    const payload: Record<string, unknown> = {
      ok: true,
      command: 'traffic-probe',
      target,
      executor_session_id: sessionId,
      acquired_at_ms: acquiredAtMs,
      stripe_deny_probe: target === 'stripe' ? denyProbe : null,
      clerk_deny_probe: target === 'clerk' ? denyProbe : null,
    };
    if (outPath) {
      const resolved = isAbsolute(outPath) ? outPath : join(root, outPath);
      writeFileSync(resolved, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
      return finish({ ok: true, command: 'traffic-probe', output: resolved, executor_session_id: sessionId });
    }
    return finish(payload);
  }

  if (command === 'assemble-traffic-evidence') {
    const sessionId = flagString(flags, 'executor-session-id');
    const stripeProbePath = flagString(flags, 'stripe-probe-json');
    const clerkProbePath = flagString(flags, 'clerk-probe-json');
    const trafficExactVersion = flagString(flags, 'traffic-exact-version');
    const outPath = flagString(flags, 'output');
    if (!sessionId || sessionId.length < 8) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_EXECUTOR_SESSION_ID'] });
    }
    if (!trafficExactVersion || !PAIR_CANONICAL_VERSIONS.includes(trafficExactVersion)) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_TRAFFIC_EXACT_VERSION_INVALID'] });
    }
    if (!outPath) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_TRAFFIC_EVIDENCE_OUTPUT_MISSING'] });
    }
    const trafficProtectionWindow = pairProductionTrafficProtectionRequiredForVersion(trafficExactVersion);
    const readProbeFile = (p: string | null) => {
      if (!p) return null;
      const resolved = isAbsolute(p) ? p : join(root, p);
      const raw = JSON.parse(readFileSync(resolved, 'utf8')) as Record<string, unknown>;
      const probe =
        (raw.stripe_deny_probe as PairProductionVercelDenyProbeEvidence | null) ??
        (raw.clerk_deny_probe as PairProductionVercelDenyProbeEvidence | null);
      return probe;
    };
  const stripeProbe = readProbeFile(stripeProbePath);
  const clerkProbe = readProbeFile(clerkProbePath);
    const assembledAtMs = deps.nowMs?.() ?? Date.now();
    const merged = mergeTrafficAttestations(
      {
        stripe_deny_probe: stripeProbe,
        clerk_deny_probe: clerkProbe,
        stripe_hold_required: trafficProtectionWindow.stripe_hold_required,
        clerk_hold_required: trafficProtectionWindow.clerk_hold_required,
      },
      flags,
      sessionId,
      assembledAtMs,
    );
    const parsed = parsePairProductionTrafficProtectionEvidence(merged);
    if (!parsed.ok) {
      return finish({ ok: false, failed_flags: parsed.failed_flags });
    }
    const resolvedOut = isAbsolute(outPath) ? outPath : join(root, outPath);
    writeFileSync(resolvedOut, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
    return finish({
      ok: true,
      command: 'assemble-traffic-evidence',
      output: resolvedOut,
      executor_session_id: sessionId,
      evidence_assembled_at_ms: assembledAtMs,
    });
  }

  const featureHeadObserved = (deps.gitHead ?? (() => gitHeadDefault(root)))();
  const approvedFeatureHead = flagString(flags, 'approved-feature-head');
  if (!approvedFeatureHead || !/^[0-9a-f]{40}$/.test(approvedFeatureHead)) {
    return finish({ ok: false, failed_flags: ['HOLD_PAIR_APPROVED_FEATURE_HEAD_REQUIRED'] });
  }
  if (approvedFeatureHead !== featureHeadObserved) {
    return finish({
      ok: false,
      failed_flags: ['HOLD_PAIR_FEATURE_HEAD_MISMATCH'],
      observed_feature_head: featureHeadObserved,
      approved_feature_head: approvedFeatureHead,
    });
  }

  const sessionId = flagString(flags, 'executor-session-id') ?? randomUUID();
  const passwordSource = flagString(flags, 'password-source') ?? 'stdin';
  const syntheticProof = deps.synthetic_local_proof === true;
  const authorityPath = flagString(flags, 'authority-json');
  let credentialCache: ReturnType<typeof buildCredentialCache> | null = null;
  const productionEvidenceClass = evidenceClassForRun(syntheticProof);
  const humanExecutionRecoveryApproved = flagTrue(
    flags,
    'human-pair-production-execution-recovery-approved',
  );
  const observedProductionDeploymentFlag = flagString(flags, 'observed-production-deployment-commit');
  const resolveObservedProductionDeploymentCommit = (): string | null => {
    if (syntheticProof) return 'SYNTHETIC_LOCAL_PROOF';
    if (
      !observedProductionDeploymentFlag ||
      !/^[0-9a-f]{40}$/.test(observedProductionDeploymentFlag)
    ) {
      return null;
    }
    return observedProductionDeploymentFlag;
  };

  const assertProductionAppIdentity = (observedProductionCommit: string):
    | {
        ok: true;
        observed_main_commit: string;
        review_baseline_production_app_commit: typeof PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT;
      }
    | { ok: false; exit: number } => {
    if (syntheticProof) {
      return {
        ok: true,
        observed_main_commit: 'SYNTHETIC_LOCAL_PROOF',
        review_baseline_production_app_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
      };
    }
    const verify =
      deps.verifyProductionAppIdentity ?? (() => verifyPairProductionAppIdentityAgainstMain(root));
    const checked = verify();
    if (!checked.ok) {
      return { ok: false, exit: finish({ ok: false, failed_flags: checked.failed_flags }) };
    }
    if (observedProductionCommit !== checked.main_commit) {
      const flag = flagTrue(flags, 'initial-read-only-observation')
        ? 'HOLD_PAIR_INITIAL_OBSERVATION_PRODUCTION_MAIN_MISMATCH'
        : 'HOLD_PRODUCTION_DEPLOYMENT_COMMIT_MISMATCH';
      return { ok: false, exit: finish({ ok: false, failed_flags: [flag] }) };
    }
    return {
      ok: true,
      observed_main_commit: checked.main_commit,
      review_baseline_production_app_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
    };
  };

  const resolveAuthorityAbsPath = (pathFlag: string): string =>
    isAbsolute(pathFlag) ? pathFlag : join(root, pathFlag);

  if (command === 'observe') {
    const emitPairApplyObservationOnly = flagTrue(flags, 'emit-pair-apply-observation-only');
    const pairApplyObservationOutput = flagString(flags, 'pair-apply-observation-output');
    if (!flagTrue(flags, 'human-production-read-only-session-authorized')) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_READ_ONLY_AUTH_MISSING'] });
    }
    const initialObservation = flagTrue(flags, 'initial-read-only-observation');
    if (initialObservation && (authorityPath || !pairApplyObservationOutput ||
        emitPairApplyObservationOnly || humanExecutionRecoveryApproved ||
        flagTrue(flags, 'human-production-migration-apply-authorized'))) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_INITIAL_OBSERVATION_SCOPE'] });
    }
    if (!syntheticProof && !authorityPath && !initialObservation) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_AUTHORITY_PATH_MISSING'] });
    }
    if (emitPairApplyObservationOnly && !syntheticProof) {
      return finish({
        ok: false,
        failed_flags: ['HOLD_PAIR_APPLY_OBSERVATION_EMISSION_REQUIRES_SYNTHETIC_LOCAL_PROOF'],
      });
    }
    const observedProductionDeploymentCommit = resolveObservedProductionDeploymentCommit();
    if (!observedProductionDeploymentCommit) {
      return finish({
        ok: false,
        failed_flags: ['HOLD_PAIR_OBSERVED_PRODUCTION_DEPLOYMENT_COMMIT_REQUIRED'],
      });
    }
    const identity = assertProductionAppIdentity(observedProductionDeploymentCommit);
    if (!identity.ok) return identity.exit;
    if (initialObservation) {
      const latch = pairProductionExecutionLatchBlocksCommand({
        latch_root: root,
        execution_nonce_hash: '',
        authority_material_sha256: '',
        command: 'READ_ONLY',
      });
      if (latch.blocked) return finish({ ok: false, failed_flags: latch.failed_flags });
    }
    const manifestObserve = buildPairProductionObservationSqlManifest(root);
    const registryShaObserve = computePairRegistrySha256(buildPairMigrationRegistryFromFiles(root));
    const authorityAbsPath = authorityPath ? resolveAuthorityAbsPath(authorityPath) : null;
    let authorityDoc: ProductionDeploymentMigrationAuthority | null = null;
    let authorityBinding: PairProductionHumanExecutorAuthorityBinding | null = null;
    if (!initialObservation && emitPairApplyObservationOnly) {
      const bindingIssued = issuePairProductionHumanExecutorAuthorityBinding({
        authority: {
          schema_version: 'm55_production_deployment_migration_authority_v1',
          approved_preflight_identity: '0'.repeat(32),
          approved_required_apply_versions: [],
          approved_feature_head: approvedFeatureHead,
          current_production_deployment_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
          current_schema_identity: 'pair-apply-observation-emission',
          execution_nonce_hash: 'pair-apply-observation-emission',
          approved_main_commit: approvedFeatureHead,
          approved_migration_registry: [],
        } as unknown as ProductionDeploymentMigrationAuthority,
        executor_session_id: sessionId,
        observed_feature_head: approvedFeatureHead,
        observed_main_commit: identity.observed_main_commit,
        observed_current_production_deployment_commit: observedProductionDeploymentCommit,
        observed_registry_sha256: registryShaObserve,
        observed_pair_preflight_identity: '0'.repeat(32),
        observed_schema_identity: '0'.repeat(32),
        observed_required_apply_versions: [],
        manifest_preflight_sha256: manifestObserve.preflight.sha256,
        manifest_postcheck_sha256: manifestObserve.postcheck.sha256,
        now: new Date(deps.nowMs?.() ?? Date.now()),
        evidence_class: 'LOCAL_SYNTHETIC_PROOF',
        operation: 'READ_ONLY',
        root,
      });
      if (!bindingIssued.ok) {
        return finish({ ok: false, failed_flags: bindingIssued.failed_flags });
      }
      authorityBinding = bindingIssued.binding;
    } else if (!initialObservation && !syntheticProof) {
      const loaded = loadAuthorityJson(root, authorityPath, deps.nowMs?.() ?? Date.now());
      if ('error' in loaded) return finish({ ok: false, failed_flags: [loaded.error] });
      authorityDoc = loaded;
      const gate = issuePairProductionHumanExecutorAuthorityGate({
        authority: authorityDoc,
        executor_session_id: sessionId,
        observed_feature_head: approvedFeatureHead,
        observed_current_production_deployment_commit: observedProductionDeploymentCommit,
        authority_json_path: authorityAbsPath,
        human_execution_recovery_approved: humanExecutionRecoveryApproved,
        root,
      });
      if (!gate.ok) return finish({ ok: false, failed_flags: gate.failed_flags });
      authorityBinding = gate.binding;
    } else if (!initialObservation) {
      const bindingIssued = issuePairProductionHumanExecutorAuthorityBinding({
        authority: {
          schema_version: 'm55_production_deployment_migration_authority_v1',
          approved_preflight_identity: '0'.repeat(64),
          approved_required_apply_versions: [],
          approved_feature_head: approvedFeatureHead,
          current_production_deployment_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
          current_schema_identity: 'synthetic',
          execution_nonce_hash: 'synthetic',
          approved_main_commit: approvedFeatureHead,
          approved_migration_registry: [],
        } as unknown as ProductionDeploymentMigrationAuthority,
        executor_session_id: sessionId,
        observed_feature_head: approvedFeatureHead,
        observed_main_commit: identity.observed_main_commit,
        observed_current_production_deployment_commit: observedProductionDeploymentCommit,
        observed_registry_sha256: registryShaObserve,
        observed_pair_preflight_identity: '0'.repeat(32),
        observed_schema_identity: '0'.repeat(32),
        observed_required_apply_versions: [],
        manifest_preflight_sha256: manifestObserve.preflight.sha256,
        manifest_postcheck_sha256: manifestObserve.postcheck.sha256,
        now: new Date(deps.nowMs?.() ?? Date.now()),
        evidence_class: productionEvidenceClass,
        operation: 'READ_ONLY',
        root,
      });
      if (!bindingIssued.ok) {
        return finish({ ok: false, failed_flags: bindingIssued.failed_flags });
      }
      authorityBinding = bindingIssued.binding;
    }
    const liveSession = issueSession({
      executor_session_id: sessionId,
      approved_feature_head: approvedFeatureHead,
      authority_material_sha256: authorityBinding?.authority_material_sha256,
      initial_read_only_observation: initialObservation,
      read_only_observation_authorized: true,
      one_version_apply_authorized: false,
    });
    if (typeof liveSession === 'number') return liveSession;

    if (passwordSource === 'macos-clipboard') {
      credentialCache = buildCredentialCache(deps, root, passwordSource);
      if ('error' in credentialCache) return finish({ ok: false, failed_flags: [credentialCache.error] });
    }

    const acquisitionA = await acquireProductionCredentials(
      deps,
      credentialCache && !('error' in credentialCache) ? credentialCache : null,
      passwordSource,
    );
    const plan = planPairProductionReadOnlyConnect(
      acquisitionA,
      true,
      liveSession,
      authorityBinding,
    );
    if (plan.failed_flags.length > 0) {
      return finish({ ok: false, failed_flags: plan.failed_flags });
    }
    const acquisitionB = await acquireProductionCredentials(
      deps,
      credentialCache && !('error' in credentialCache) ? credentialCache : null,
      passwordSource,
    );
    const sealed = await sealPairProductionObservationViaLiveTransport({
      connect_plan: plan,
      acquisition: acquisitionB,
      human_production_live_session_authorized: true,
      live_connect_session: liveSession,
      human_executor_authority_binding: authorityBinding,
      human_executor_synthetic_local_proof: syntheticProof ? true : undefined,
      createClient: deps.createClient,
      root,
    });
    if (!sealed.ok) {
      return finish({
        ok: false,
        failed_flags: sealed.failed_flags,
        live_socket_opened: sealed.live_socket_opened,
      });
    }
    const pairApplyObservation = sealed.session.pair_apply_observation;
    const pairApplyObservationFailedFlags = sealed.session.pair_apply_observation_failed_flags ?? [];
    let observationExported = false;
    if (pairApplyObservationOutput && pairApplyObservation) {
      const resolvedObsOut = isAbsolute(pairApplyObservationOutput)
        ? pairApplyObservationOutput
        : join(root, pairApplyObservationOutput);
      const envelope = buildPairApplyObservationEnvelope({
        acquisition_evidence_class: emitPairApplyObservationOnly
          ? 'LOCAL_SYNTHETIC_PROOF'
          : productionEvidenceClass === 'PRODUCTION_HUMAN_AUTHORITY'
            ? 'PRODUCTION_HUMAN_AUTHORITY'
            : 'LOCAL_SYNTHETIC_PROOF',
        pair_apply_observation: pairApplyObservation,
        pair_apply_observation_preparation_ready: sealed.session.pair_apply_observation_preparation_ready === true,
        pair_apply_observation_failed_flags: pairApplyObservationFailedFlags,
        pair_observed_preflight_identity:
          sealed.session.acquisition_bundle.preflight_sql_row.pair_observed_preflight_identity,
        manifest_preflight_sha256: sealed.session.acquisition_bundle.manifest_preflight_sha256,
        manifest_postcheck_sha256: sealed.session.acquisition_bundle.manifest_postcheck_sha256,
        executor_session_id: sessionId,
        observed_feature_head: featureHeadObserved,
        observed_production_deployment_commit: observedProductionDeploymentCommit,
        emit_pair_apply_observation_only: emitPairApplyObservationOnly ? true : undefined,
      });
      if (emitPairApplyObservationOnly || validatePairApplyObservationEnvelopeForAuthorityPreparation(envelope).ok) {
        try {
          writeFileSync(resolvedObsOut, `${JSON.stringify(envelope, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
          observationExported = true;
        } catch {
          return finish({ ok: false, failed_flags: ['HOLD_PAIR_APPLY_OBSERVATION_EXPORT_FAILED'] });
        }
      }
    }
    if (initialObservation) {
      if (!observationExported) {
        return finish({
          ok: false,
          failed_flags: ['HOLD_PAIR_INITIAL_OBSERVATION_EXPORT_REQUIRED', ...pairApplyObservationFailedFlags],
        });
      }
      return finish({
        ok: true,
        command: 'observe',
        initial_read_only_observation: true,
        production_query_seal_issued: sealed.session.connect_plan.production_query_seal_issued,
        production_observation_trust_issued: pairProductionObservationSealTrustIssued(
          sealed.session.acquisition_bundle,
        ),
        production_evidence_class: productionEvidenceClass,
        observed_feature_head: featureHeadObserved,
        observed_production_app_commit: observedProductionDeploymentCommit,
        observed_main_commit: identity.observed_main_commit,
        pair_registry_sha256: registryShaObserve,
        pair_observed_preflight_identity:
          sealed.session.acquisition_bundle.preflight_sql_row.pair_observed_preflight_identity,
        pair_required_apply_versions:
          sealed.session.acquisition_bundle.preflight_sql_row.pair_required_apply_versions,
        pair_apply_observation_output: pairApplyObservationOutput,
      });
    }
    if (authorityDoc && authorityAbsPath) {
      const observedPreflight =
        sealed.session.acquisition_bundle.preflight_sql_row.pair_observed_preflight_identity;
      const observedRequired =
        sealed.session.acquisition_bundle.preflight_sql_row.pair_required_apply_versions;
      const rebound = issuePairProductionHumanExecutorAuthorityBinding({
        authority: authorityDoc,
        executor_session_id: sessionId,
        observed_feature_head: approvedFeatureHead,
        observed_main_commit: identity.observed_main_commit,
        observed_current_production_deployment_commit: observedProductionDeploymentCommit,
        observed_registry_sha256: sealed.session.registry_sha256,
        observed_pair_preflight_identity: observedPreflight,
        observed_schema_identity: observedPreflight,
        observed_required_apply_versions: observedRequired,
        manifest_preflight_sha256: sealed.session.acquisition_bundle.manifest_preflight_sha256,
        manifest_postcheck_sha256: sealed.session.acquisition_bundle.manifest_postcheck_sha256,
        now: new Date(deps.nowMs?.() ?? Date.now()),
        evidence_class: productionEvidenceClass,
        operation: 'READ_ONLY',
        authority_json_path: authorityAbsPath,
        human_execution_recovery_approved: humanExecutionRecoveryApproved,
        root,
      });
      if (!rebound.ok) {
        return finish({ ok: false, failed_flags: rebound.failed_flags });
      }
      authorityBinding = rebound.binding;
    }
    if (emitPairApplyObservationOnly) {
      return finish({
        ok: pairApplyObservationFailedFlags.length === 0,
        command: 'observe',
        emit_pair_apply_observation_only: true,
        pair_apply_observation_output: pairApplyObservationOutput ?? null,
        pair_apply_observation_preparation_ready: sealed.session.pair_apply_observation_preparation_ready === true,
        failed_flags: [...pairApplyObservationFailedFlags],
        pair_observed_preflight_identity:
          sealed.session.acquisition_bundle.preflight_sql_row.pair_observed_preflight_identity,
        pair_required_apply_versions:
          sealed.session.acquisition_bundle.preflight_sql_row.pair_required_apply_versions,
        executor_session_id: sessionId,
        synthetic_local_proof: true,
      });
    }
    return finish({
      ok: true,
      command: 'observe',
      production_evidence_class: productionEvidenceClass,
      observed_feature_head: featureHeadObserved,
      observed_production_app_commit: observedProductionDeploymentCommit,
      observed_main_commit: identity.observed_main_commit,
      review_baseline_production_app_commit: identity.review_baseline_production_app_commit,
      manifest_preflight_sha256: manifestObserve.preflight.sha256,
      manifest_postcheck_sha256: manifestObserve.postcheck.sha256,
      pair_registry_sha256: registryShaObserve,
      pair_observed_preflight_identity:
        sealed.session.acquisition_bundle.preflight_sql_row.pair_observed_preflight_identity,
      pair_required_apply_versions:
        sealed.session.acquisition_bundle.preflight_sql_row.pair_required_apply_versions,
      pair_history_object_contract_green:
        sealed.session.acquisition_bundle.preflight_sql_row.pair_history_object_contract_green,
      pair_apply_observation: pairApplyObservation ?? null,
      pair_apply_observation_preparation_ready: sealed.session.pair_apply_observation_preparation_ready === true,
      pair_apply_observation_failed_flags: [...pairApplyObservationFailedFlags],
      pair_apply_observation_output: pairApplyObservationOutput ?? null,
      executor_session_id: sessionId,
      synthetic_local_proof: syntheticProof,
    });
  }

  if (command === 'apply-one') {
    if (flagTrue(flags, 'initial-read-only-observation')) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_INITIAL_OBSERVATION_SCOPE'] });
    }
    if (!flagTrue(flags, 'human-production-migration-apply-authorized')) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_APPLY_NOT_HUMAN_AUTHORIZED'] });
    }
    if (!syntheticProof && !authorityPath) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_AUTHORITY_PATH_MISSING'] });
    }
    const approvedPreflightIdentity = flagString(flags, 'approved-preflight-identity');
    const approvedApplyRaw = flagString(flags, 'approved-required-apply-versions');
    const trafficPath = flagString(flags, 'traffic-evidence-json');
    if (!approvedPreflightIdentity || !/^[0-9a-f]{32}$/.test(approvedPreflightIdentity)) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_APPROVED_PREFLIGHT_IDENTITY_SHAPE'] });
    }
    if (!approvedApplyRaw) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_APPROVED_APPLY_SET_MISSING'] });
    }
    const approvedRequiredApplyVersions = approvedApplyRaw
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    if (!trafficPath) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_TRAFFIC_EVIDENCE_PATH_MISSING'] });
    }

    let trafficRaw: Record<string, unknown>;
    try {
      trafficRaw = JSON.parse(
        readFileSync(isAbsolute(trafficPath) ? trafficPath : join(root, trafficPath), 'utf8'),
      ) as Record<string, unknown>;
    } catch {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_TRAFFIC_EVIDENCE_JSON_UNREADABLE'] });
    }
    const parsedTraffic = parsePairProductionTrafficProtectionEvidence(trafficRaw);
    if (!parsedTraffic.ok) {
      return finish({ ok: false, failed_flags: parsedTraffic.failed_flags });
    }
    const immutabilityFailed = validatePairProductionAssembledTrafficEvidenceImmutability({
      evidence: parsedTraffic.evidence,
      executor_session_id: sessionId,
      cli_flag_attested: (name) => flagTrue(flags, name),
    });
    if (immutabilityFailed.length > 0) {
      return finish({ ok: false, failed_flags: immutabilityFailed });
    }
    let trafficEvidence: PairProductionTrafficProtectionEvidence = parsedTraffic.evidence;

    const observedProductionDeploymentCommit = resolveObservedProductionDeploymentCommit();
    if (!observedProductionDeploymentCommit) {
      return finish({
        ok: false,
        failed_flags: ['HOLD_PAIR_OBSERVED_PRODUCTION_DEPLOYMENT_COMMIT_REQUIRED'],
      });
    }
    const identity = assertProductionAppIdentity(observedProductionDeploymentCommit);
    if (!identity.ok) return identity.exit;

    const manifestApply = buildPairProductionObservationSqlManifest(root);
    const registryShaApply = computePairRegistrySha256(buildPairMigrationRegistryFromFiles(root));
    const authorityAbsPathApply = authorityPath ? resolveAuthorityAbsPath(authorityPath) : null;
    let authorityDocApply: ProductionDeploymentMigrationAuthority | null = null;
    let authorityBinding: PairProductionHumanExecutorAuthorityBinding;
    if (!syntheticProof) {
      const loaded = loadAuthorityJson(root, authorityPath, deps.nowMs?.() ?? Date.now());
      if ('error' in loaded) return finish({ ok: false, failed_flags: [loaded.error] });
      try {
        const nonceFile = pairProductionAuthorityNonceFile(root, loaded.execution_nonce_hash);
        if (pairProductionAuthorityNonceSpent(nonceFile)) {
          return finish({ ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_AUTHORITY_NONCE_USED'] });
        }
      } catch {
        return finish({ ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_AUTHORITY_NONCE_STORAGE'] });
      }
      authorityDocApply = loaded;
      const gateApply = issuePairProductionHumanExecutorAuthorityGate({
        authority: authorityDocApply,
        executor_session_id: sessionId,
        observed_feature_head: approvedFeatureHead,
        observed_current_production_deployment_commit: observedProductionDeploymentCommit,
        authority_json_path: authorityAbsPathApply,
        root,
      });
      if (!gateApply.ok) return finish({ ok: false, failed_flags: gateApply.failed_flags });
      authorityBinding = gateApply.binding;
    } else {
      const bindingApplyIssued = issuePairProductionHumanExecutorAuthorityBinding({
        authority: {
          schema_version: 'm55_production_deployment_migration_authority_v1',
          approved_preflight_identity: approvedPreflightIdentity,
          approved_required_apply_versions: approvedRequiredApplyVersions,
          approved_feature_head: approvedFeatureHead,
          current_production_deployment_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
          current_schema_identity: approvedPreflightIdentity,
          execution_nonce_hash: 'synthetic',
          approved_main_commit: approvedFeatureHead,
          approved_migration_registry: [],
        } as unknown as ProductionDeploymentMigrationAuthority,
        executor_session_id: sessionId,
        observed_feature_head: approvedFeatureHead,
        observed_main_commit: identity.observed_main_commit,
        observed_current_production_deployment_commit: observedProductionDeploymentCommit,
        observed_registry_sha256: registryShaApply,
        observed_pair_preflight_identity: approvedPreflightIdentity,
        observed_schema_identity: approvedPreflightIdentity,
        observed_required_apply_versions: approvedRequiredApplyVersions,
        manifest_preflight_sha256: manifestApply.preflight.sha256,
        manifest_postcheck_sha256: manifestApply.postcheck.sha256,
        now: new Date(deps.nowMs?.() ?? Date.now()),
        evidence_class: productionEvidenceClass,
        operation: 'APPLY_ONE',
        exact_apply_version: approvedRequiredApplyVersions[0] ?? null,
        root,
      });
      if (!bindingApplyIssued.ok) {
        return finish({ ok: false, failed_flags: bindingApplyIssued.failed_flags });
      }
      authorityBinding = bindingApplyIssued.binding;
    }

    const liveSession = issueSession({
      executor_session_id: sessionId,
      approved_feature_head: approvedFeatureHead,
      authority_material_sha256: authorityBinding.authority_material_sha256,
      read_only_observation_authorized: true,
      one_version_apply_authorized: true,
    });
    if (typeof liveSession === 'number') return liveSession;

    if (passwordSource === 'macos-clipboard') {
      credentialCache = buildCredentialCache(deps, root, passwordSource);
      if ('error' in credentialCache) return finish({ ok: false, failed_flags: [credentialCache.error] });
    }
    const cache =
      credentialCache && !('error' in credentialCache) ? credentialCache : null;
    const acquisitionPlan = await acquireProductionCredentials(deps, cache, passwordSource);
    const plan = planPairProductionReadOnlyConnect(
      acquisitionPlan,
      true,
      liveSession,
      authorityBinding,
    );
    if (plan.failed_flags.length > 0) {
      return finish({ ok: false, failed_flags: plan.failed_flags });
    }

    const acquisitionSeal = await acquireProductionCredentials(deps, cache, passwordSource);
    const sealed = await sealPairProductionObservationViaLiveTransport({
      connect_plan: plan,
      acquisition: acquisitionSeal,
      human_production_live_session_authorized: true,
      live_connect_session: liveSession,
      human_executor_authority_binding: authorityBinding,
      human_executor_synthetic_local_proof: syntheticProof ? true : undefined,
      createClient: deps.createClient,
      root,
    });
    if (!sealed.ok) {
      return finish({
        ok: false,
        failed_flags: sealed.failed_flags,
        live_socket_opened: sealed.live_socket_opened,
      });
    }

    const observedIdentity =
      sealed.session.acquisition_bundle.preflight_sql_row.pair_observed_preflight_identity;
    const observedRequired =
      sealed.session.acquisition_bundle.preflight_sql_row.pair_required_apply_versions;

    if (authorityDocApply && authorityAbsPathApply) {
      const reboundApply = issuePairProductionHumanExecutorAuthorityBinding({
        authority: authorityDocApply,
        executor_session_id: sessionId,
        observed_feature_head: approvedFeatureHead,
        observed_main_commit: identity.observed_main_commit,
        observed_current_production_deployment_commit: observedProductionDeploymentCommit,
        observed_registry_sha256: sealed.session.registry_sha256,
        observed_pair_preflight_identity: observedIdentity,
        observed_schema_identity: observedIdentity,
        observed_required_apply_versions: observedRequired,
        manifest_preflight_sha256: sealed.session.acquisition_bundle.manifest_preflight_sha256,
        manifest_postcheck_sha256: sealed.session.acquisition_bundle.manifest_postcheck_sha256,
        now: new Date(deps.nowMs?.() ?? Date.now()),
        evidence_class: productionEvidenceClass,
        operation: 'APPLY_ONE',
        exact_apply_version: approvedRequiredApplyVersions[0] ?? null,
        authority_json_path: authorityAbsPathApply,
        root,
      });
      if (!reboundApply.ok) {
        return finish({ ok: false, failed_flags: reboundApply.failed_flags });
      }
      authorityBinding = reboundApply.binding;
    }

    if (observedIdentity !== approvedPreflightIdentity) {
      return finish({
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
      return finish({
        ok: false,
        failed_flags: ['HOLD_PAIR_APPLY_SET_CHANGED'],
        observed_required_apply_versions: observedRequired,
      });
    }
    const nextVersion = observedRequired[0] ?? null;
    if (!nextVersion) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_NEXT_VERSION_INELIGIBLE'], action: 'COMPLETE' });
    }
    const window = pairProductionTrafficProtectionRequiredForVersion(nextVersion);
    if (
      trafficEvidence.stripe_hold_required !== window.stripe_hold_required ||
      trafficEvidence.clerk_hold_required !== window.clerk_hold_required
    ) {
      return finish({ ok: false, failed_flags: ['HOLD_PAIR_TRAFFIC_EVIDENCE_VERSION_WINDOW_MISMATCH'] });
    }

    const mutationWallMsDecide = deps.nowMs?.() ?? Date.now();
    const trafficFlagsDecide = validatePairProductionTrafficProtectionEvidence({
      exact_version: nextVersion,
      evidence: trafficEvidence,
      executor_session_id: sessionId,
      apply_wall_clock_ms: mutationWallMsDecide,
    });
    if (trafficFlagsDecide.length > 0) {
      return finish({ ok: false, failed_flags: trafficFlagsDecide });
    }

    const decision = decidePairProductionMigrationStep({
      connect_plan: plan,
      sealed_session: sealed.session,
      human_production_migration_apply_authorized: true,
      human_executor_synthetic_local_proof: syntheticProof ? true : undefined,
      human_executor_authority_binding: authorityBinding,
      acquisition_channel: 'PRODUCTION_READ_ONLY_SESSION_SQL',
      approved_preflight_identity: approvedPreflightIdentity,
      observed_preflight_identity: observedIdentity,
      postcheck_identity: sealed.session.acquisition_bundle.postcheck_pair_observed_preflight_identity,
      approved_required_apply_versions: approvedRequiredApplyVersions,
      observed_required_apply_versions: observedRequired,
      pair_registry_sha256: sealed.session.registry_sha256,
      commit_ack_class: 'NOT_STARTED',
      observation_stop_required:
        sealed.session.acquisition_bundle.preflight_sql_row.pair_observation_preview_ledger_count !== 0,
      history_gap: false,
      traffic_protection_evidence: trafficEvidence,
      traffic_executor_session_id: sessionId,
      apply_wall_clock_ms: mutationWallMsDecide,
    });
    if (decision.action !== 'APPLY_ONE' || !decision.version) {
      return finish({
        ok: false,
        failed_flags: decision.failed_flags,
        action: decision.action,
      });
    }

    const mutationWallMsApply = deps.nowMs?.() ?? Date.now();
    const trafficFlagsApply = validatePairProductionTrafficProtectionEvidence({
      exact_version: decision.version,
      evidence: trafficEvidence,
      executor_session_id: sessionId,
      apply_wall_clock_ms: mutationWallMsApply,
    });
    if (trafficFlagsApply.length > 0) {
      return finish({ ok: false, failed_flags: trafficFlagsApply });
    }

    const acquisitionApply = await acquireProductionCredentials(deps, cache, passwordSource);
    const applied = await executePairProductionOneVersionViaLiveTransport({
      decision,
      sealed_session: sealed.session,
      acquisition: acquisitionApply,
      human_production_migration_apply_authorized: true,
      live_connect_session: liveSession,
      human_executor_authority_binding: authorityBinding,
      human_executor_synthetic_local_proof: syntheticProof ? true : undefined,
      pair_production_execution_latch: authorityAbsPathApply
        ? { latch_root: root, authority_json_path: authorityAbsPathApply }
        : { latch_root: root },
      traffic_protection_evidence: trafficEvidence,
      traffic_executor_session_id: sessionId,
      nowMs: deps.nowMs,
      mutation_wall_clock_ms: mutationWallMsApply,
      createClient: deps.createClient,
      root,
    });
    const ackClass = applied.commit_ack_class;
    if (
      !applied.ok &&
      (ackClass === 'COMMIT_ACK_AMBIGUOUS' || ackClass === 'UNKNOWN') &&
      authorityAbsPathApply
    ) {
      latchPairProductionAmbiguousCommitAck({
        execution_nonce_hash: authorityBinding.execution_nonce_hash,
        authority_material_sha256: authorityBinding.authority_material_sha256,
        version: decision.version ?? '',
        commit_ack_class: ackClass === 'COMMIT_ACK_AMBIGUOUS' ? 'COMMIT_ACK_AMBIGUOUS' : 'UNKNOWN',
        latch_root: root,
        authority_json_path: authorityAbsPathApply,
        latched_at_ms: mutationWallMsApply,
      });
    }
    return finish({
      ok: applied.ok,
      command: 'apply-one',
      production_evidence_class: productionEvidenceClass,
      version: applied.ok ? applied.version : decision.version,
      commit_ack_class: applied.commit_ack_class,
      post_commit_verification: applied.post_commit_verification,
      live_socket_opened: applied.live_socket_opened,
      failed_flags: applied.ok ? [] : applied.failed_flags,
      executor_session_id: sessionId,
      synthetic_local_proof: syntheticProof,
      observed_main_commit: identity.observed_main_commit,
      review_baseline_production_app_commit: identity.review_baseline_production_app_commit,
      mutation_wall_clock_ms_apply: mutationWallMsApply,
      production_observation_trust_issued: pairProductionObservationSealTrustIssued(
        sealed.session.acquisition_bundle,
      ),
    });
  }

  return finish({ ok: false, failed_flags: ['HOLD_PAIR_EXECUTOR_COMMAND_UNKNOWN'] });
}

const entryPath = process.argv[1];
const isCliMain =
  typeof entryPath === 'string' && import.meta.url === pathToFileURL(entryPath).href;
if (isCliMain) {
  void runPairProductionHumanExecutorCli(process.argv.slice(2)).then((code) => process.exit(code));
}
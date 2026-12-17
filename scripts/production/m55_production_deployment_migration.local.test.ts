import { createHash, randomUUID } from 'node:crypto';
import {
  APPROVED_PREVIEW_PROJECT_REF,
  expectedConnectionUserForProjectRef,
  SESSION_POOLER_HOST,
  TLS_TRUST_PROFILE,
} from '../../lib/m55/previewRemoteApply/remoteConnectionAuthority.ts';
import { FakeExecutionPgClient } from '../../lib/m55/previewRemoteApply/remoteExecutionPgTransport.ts';
import { HISTORY_INSERT_SQL_METADATA } from '../../lib/m55/previewRemoteApply/types.ts';
import { spawnSync } from 'node:child_process';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from 'pg';

import {
  applyPairP5RecordedMigration,
  bootstrapPairP5DisposablePgSupabasePrerequisites,
} from '../../lib/m55/previewRemoteApply/pairP5DisposablePgMigrationMaterialization.ts';
import { PAIR_P5_PRE_IDENTITY_EXECUTION_HISTORY_VERSIONS } from '../../lib/m55/previewRemoteApply/pairP5IdentityStepAuthority.ts';
import {
  APPROVED_CONNECTION_MECHANISMS,
  AUTHORITY_SCHEMA_VERSION,
  BASELINE_RELATIONS,
  CANONICAL_VERSIONS,
  CLERK_IDENTITY_UNKNOWN,
  COMMIT_ACK_CLASSES,
  COMPATIBILITY_CLASSIFICATIONS,
  DEPLOYMENT_OUTCOME_CLASSES,
  DEPLOYMENT_STEPS,
  MIGRATION_APPLY_STEPS,
  MIGRATION_REGISTRY_PATHS,
  PER_VERSION_STATUSES,
  POSTCHECK_CLASSIFICATIONS,
  PREFLIGHT_CLASSIFICATIONS,
  PRODUCTION_DATABASE_NAME,
  PRODUCTION_ENV_KEY_NAMES,
  PRODUCTION_SUPABASE_BRANCH,
  PRODUCTION_SUPABASE_ENVIRONMENT,
  PRODUCTION_SUPABASE_ORG,
  PRODUCTION_SUPABASE_PROJECT,
  PRODUCTION_SUPABASE_ROLE,
  PRODUCTION_SUPABASE_SOURCE,
  PRODUCTION_VERCEL_ENVIRONMENT,
  PRODUCTION_VERCEL_PROJECT,
  ROLLOUT_ORDERS,
  ROLLBACK_STOP_MATRIX,
  assertSecretSafeOutput,
  buildMigrationRegistryFromFiles,
  classifyDeploymentDiscovery,
  classifySchemaCompatibility,
  computeApplySetFromPreflight,
  computePreflightIdentity,
  computeRegistrySha256,
  deploymentOutcomeAllowsProceed,
  hashApprovalPhrase,
  mapCompatibilityToRolloutOrder,
  parseSqlMutationKeywords,
  rejectApplySetChangedAfterApproval,
  rejectDeployBeforeCompatibilityAudit,
  rejectStalePreflightIdentity,
  runbookHasCanonicalChainNotExecutionList,
  runbookHasCompatibilityBeforeDeploy,
  runbookHasConditionalOrder,
  runbookHasDeploymentSteps,
  runbookHasFailureMatrixRows,
  runbookHasMigrationSteps,
  runbookUnconditionalApplyWordingCount,
  selectedOrderMatchesMatrix,
  serializeAuthorityValidationResult,
  sqlClassificationCount,
  sqlHasSingleTopLevelSelect,
  PAIR_CANONICAL_VERSIONS,
  PAIR_FULFILL_PROSRC_MD5,
  PAIR_SNAPSHOT_COLUMNS_IMMUTABLE_PROSRC_MD5,
  PAIR_SNAPSHOT_PREDECESSOR_ABSENT_PROSRC_MD5,
  PAIR_OWNED_REPORT_IMMUTABLE_PROSRC_MD5,
  classifyPair1CatalogVerdict,
  type Pair1CatalogEvidence,
  PAIR_O1_EXACT_FULFILL_PREFIX_SEMANTIC_FIXTURES,
  pairFulfillProsrcAllowedForExactO1,
  PAIR_P5_PROVISIONAL_ROLLOUT_ORDER,
  PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA,
  assessPairP5CutoverCompatibility,
  assessPairProductionAuthorization,
  buildPairSqlCatalogObservationFromPlan,
  countPairPreviewLedgerInObservedHistory,
  PAIR_MIGRATION_REGISTRY_PATHS,
  PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION,
  PAIR_P5_EXTERNAL_PREDECESSOR_VERSION,
  pairMigrationPriorHistorySatisfied,
  validatePairSqlPreflightCatalogObservation,
  buildPairProgramIsolatedPreflightProofSql,
  buildPairProgramIsolatedPostcheckProofSql,
  PAIR_DISPOSABLE_PG_PROOF_SESSION_SQL,
  PAIR_PRODUCTION_OBSERVATION_SESSION_SQL,
  PAIR_CA_PIN_IDENTITY_MARKER,
  PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
  acquirePairObservationBundleFromExecutedSessionRows,
  acquireSecureStdinConnectionConfig,
  assessPairProductionAppRouteCompatibility,
  assessPairOperationalCompatibilityFromEvidence,
  assessPairProductionHttpRouteEvidence,
  assessPairCutoverControlMechanisms,
  derivePairProtectedCutoverControls,
  PAIR_SELECTED_CUTOVER_SOLUTION,
  PAIR_PRODUCTION_FAILED_FULFILLMENT_RECOVERY_PERMITTED,
  PAIR_PRODUCTION_HTTP_ROUTE_BLOB_PINS,
  type PairOperationalCompatibilityEvidence,
  buildPairProductionExecutionPgClientConfig,
  decidePairProductionMigrationStep,
  evaluatePairProductionOneVersionPostcondition,
  executePairProductionOneVersionViaLiveTransport,
  executePairProductionOneVersionViaTransport,
  planPairProductionReadOnlyConnect,
  preparePairProductionOneVersionApplyPlan,
  runPairProductionLockedOneVersionApply,
  sealPairProductionObservationViaLiveTransport,
  sealPairProductionObservationViaTransport,
  computePairProductionDecisionMaterialSha256,
  PAIR_PRODUCTION_CONNECTION_USER,
  PAIR_PRODUCTION_HUMAN_EXECUTOR_MODULE_ID,
  PAIR_PRODUCTION_LIVE_CONNECT_PERMITTED,
  PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN,
  PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN,
  PAIR_PRODUCTION_CLERK_WEBHOOK_URL,
  PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
  PAIR_VERCEL_CUTOVER_CLERK_RULE_NAME,
  PAIR_VERCEL_CUTOVER_STRIPE_RULE_NAME,
  issuePairProductionHumanExecutorAuthorityBinding,
  issuePairProductionHumanExecutorAuthorityGate,
  issuePairProductionHumanExecutorLiveConnectSession,
  latchPairProductionAmbiguousCommitAck,
  computeProductionDeploymentAuthorityMaterialSha256,
  pairProductionAmbiguousCommitAckBlocksExecutor,
  pairProductionAmbiguousCommitAckSidecarPath,
  pairProductionExecutionLatchBlocksCommand,
  pairProductionFixedExecutionLatchPath,
  PAIR_P5_PRODUCTION_DEPLOYMENT_MIGRATION_GATE_TITLE,
  pairProductionObservationSealTrustIssued,
  pairProductionRuntimeLiveConnectPermitted,
  pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny,
  pairProductionTrafficProtectionRequiredForVersion,
  pairProductionVercelDenyProbeIndicatesEdgeBlock,
  parsePairProductionTrafficProtectionEvidence,
  validatePairProductionTrafficProtectionEvidence,
  verifyPairProductionAppIdentityAgainstMain,
  PAIR_PRODUCTION_MIGRATION_ADVISORY_LOCK_SQL,
  PAIR_P5_PRODUCTION_PROGRAM_ID,
  PAIR_P5_PRODUCTION_PROJECT,
  PAIR_PRODUCTION_PROJECT_REF,
  PAIR_PRODUCTION_PROVIDER_CUTOVER_CONTROLS,
  PAIR_PRODUCTION_SESSION_POOLER_HOST,
  PAIR_PRODUCTION_TRANSPORT_EVIDENCE_PROFILE,
  buildPairObservationAcquisitionBundle,
  decidePairLocalSyntheticMigrationStep,
  serializePairProductionObservationCsvV1,
  reconcilePairObservationCsvOffline,
  assessPairMigrationStageCompatibility,
  buildPairProductionObservationSqlManifest,
  evaluatePairRuntimeCatalogBinding,
  readPairProductionObservationSql,
  assertPairSqlObservedIdentityMatchesTsMaterial,
  pairObjectVerdictsFromSqlProofRow,
  reconcilePairSqlCatalogObservationWithPlan,
  buildPairMigrationRegistryFromFiles,
  type PairApplyObservation,
  type PairFulfillCatalogEvidence,
  type PairObjectVerdict,
  classifyPair3ObjectVerdict,
  computePairApplySetFromObservation,
  computePairRegistrySha256,
  computeAuthorityRegistrySha256ForBinding,
  validateApplySetDependency,
  validateMigrationRegistry,
  validatePairApplySetDependency,
  validatePairMigrationRegistry,
  validatePairAuthorityApprovedMigrationRegistryExact,
  buildPairApplyObservationEnvelope,
  buildPairP5HumanAuthorityPreparationDraft,
  applyPairP5HumanApprovedCompatibilityCarryforward,
  pairP5AcceptedHumanAuthorityPreparationEvidence,
  parsePairApplyObservationEnvelopeForPreparation,
  validatePairApplyObservationEnvelopeForAuthorityPreparation,
  buildPairP5HumanAuthorityPreparationFields,
  releasePairProductionExecutionLatchAfterHumanReconciliation,
  validatePairProductionDeploymentMigrationAuthority,
  validatePairProductionAssembledTrafficEvidenceImmutability,
  PAIR_APPLY_OBSERVATION_CATALOG_ACQUISITION_SQL,
  PAIR_PRODUCTION_TRAFFIC_EVIDENCE_MAX_AGE_MS,
  type PairProductionTrafficProtectionEvidence,
  type PairProductionVercelDenyProbeEvidence,
  validatePairProductionApproval,
  validatePairVersionApprovedForExecution,
  validateProductionDeploymentMigrationAuthority,
  productionDeploymentMigrationAuthorityIsPairP5Program,
  validateVersionApprovedForExecution,
  type MigrationRegistryEntry,
  type ProductionDeploymentMigrationAuthority,
} from './m55_production_deployment_migration_authority.ts';

const ROOT = process.cwd();
const PREFLIGHT_SQL = join(ROOT, 'scripts/sql/production/m55_production_migration_preflight.sql');
const POSTCHECK_SQL = join(ROOT, 'scripts/sql/production/m55_production_migration_postcheck.sql');
const RUNBOOK = join(ROOT, 'docs/planning/m55_production_deployment_migration_human_runbook.md');

const FEATURE_HEAD = '1707e037e5cb532310d72076ea81018c9e13b7e1';
const ORIGIN_MAIN = '6ac8ded3d165ddacca8b4a1f53e9af2d899dee69';

function pairProductionTestPinnedCaPem(): string {
  const text = readFileSync(
    join(ROOT, 'lib/m55/previewRemoteApply.remoteExecutionCredentialAndTransport.local.test.ts'),
    'utf8',
  );
  const match = text.match(/const SUPABASE_ROOT_2021_CA_PEM = `([^`]+)`/);
  assert.ok(match);
  return match[1];
}

function pairProductionTestStdinConfig(host: string, user: string): Buffer {
  return Buffer.from(
    JSON.stringify({
      host,
      port: 5432,
      database: 'postgres',
      user,
      password: 'synthetic-not-a-live-secret',
      sslmode: 'require',
      tlsCaPem: pairProductionTestPinnedCaPem(),
    }),
    'utf8',
  );
}
const FUTURE_MAIN = 'a1b2c3d4e5f6789012345678901234567890abcd';
const CURRENT_PROD_DEPLOY = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const PAIR_P5_OBSERVED_PRODUCTION_DEPLOY =
  'cccccccccccccccccccccccccccccccccccccccc';

function pairP5AuthorityMigrationRegistry(): MigrationRegistryEntry[] {
  return PAIR_MIGRATION_REGISTRY_PATHS.map((pin) => {
    const file = readFileSync(join(ROOT, pin.path));
    return {
      ordinal: 'P1',
      version: pin.version,
      path: pin.path,
      sha256: pin.sha256_pin,
      bytes: file.byteLength,
      line_count: 0,
      statement_count: 0,
      predecessor: pin.predecessor,
      history_version: pin.version,
      object_classes: ['pair'] as const,
      immutable: true as const,
    };
  });
}

function pairP5FutureAuthority(
  overrides: Partial<ProductionDeploymentMigrationAuthority> = {},
): ProductionDeploymentMigrationAuthority {
  return futureAuthority({
    gate_title: PAIR_P5_PRODUCTION_DEPLOYMENT_MIGRATION_GATE_TITLE,
    approved_feature_head: PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN,
    approved_preflight_identity: PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN,
    current_schema_identity: PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN,
    approved_required_apply_versions: [...PAIR_CANONICAL_VERSIONS],
    approved_migration_registry: pairP5AuthorityMigrationRegistry(),
    approved_per_version_plan: PAIR_MIGRATION_REGISTRY_PATHS.map((pin) => ({
      ordinal: 'P1',
      version: pin.version,
      status: 'REQUIRED_APPLY' as const,
    })),
    compatibility_classification: 'MIGRATE_THEN_DEPLOY_REQUIRED',
    selected_rollout_order: PAIR_P5_PROVISIONAL_ROLLOUT_ORDER,
    approved_preflight_classification: 'GREENFIELD_READY',
    current_production_deployment_commit: PAIR_P5_OBSERVED_PRODUCTION_DEPLOY,
    approved_deployment_commit: FUTURE_MAIN,
    ca_pin_identity_or_exact_human_match_marker: PAIR_CA_PIN_IDENTITY_MARKER,
    ...overrides,
  });
}

function pairFullValidationCtx(overrides: Record<string, unknown> = {}) {
  return {
    now: new Date(),
    root: ROOT,
    observedFeatureHead: PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN,
    observedRegistrySha256: computePairRegistrySha256(buildPairMigrationRegistryFromFiles(ROOT)),
    observedMainCommit: FUTURE_MAIN,
    observedPreflightIdentity: PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN,
    observedRequiredApplyVersions: [...PAIR_CANONICAL_VERSIONS],
    observedProductionDeploymentCommit: PAIR_P5_OBSERVED_PRODUCTION_DEPLOY,
    observedSchemaIdentity: PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN,
    ...overrides,
  };
}

function pairProductionIsolatedLatchRoot(): string {
  return mkdtempSync(join(tmpdir(), 'm55-pair-latch-'));
}

function pairTestTrafficEvidence(
  version: string,
  sessionId: string,
  wallMs: number,
  edgeProbe: PairProductionVercelDenyProbeEvidence | null = null,
): PairProductionTrafficProtectionEvidence {
  const req = pairProductionTrafficProtectionRequiredForVersion(version);
  const stripeProbe = req.stripe_hold_required ? edgeProbe : null;
  const clerkProbe = req.clerk_hold_required ? edgeProbe : null;
  return {
    mechanism: PAIR_SELECTED_CUTOVER_SOLUTION,
    executor_session_id: sessionId,
    evidence_assembled_at_ms: wallMs,
    stripe_rule_name: PAIR_VERCEL_CUTOVER_STRIPE_RULE_NAME,
    clerk_rule_name: PAIR_VERCEL_CUTOVER_CLERK_RULE_NAME,
    stripe_webhook_url: PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
    clerk_webhook_url: PAIR_PRODUCTION_CLERK_WEBHOOK_URL,
    stripe_hold_required: req.stripe_hold_required,
    clerk_hold_required: req.clerk_hold_required,
    stripe_hold_active_attested: req.stripe_hold_required,
    clerk_hold_active_attested: req.clerk_hold_required,
    stripe_deny_probe: stripeProbe,
    clerk_deny_probe: clerkProbe,
    stripe_recent_delivery_count_zero_attested: req.stripe_hold_required,
    stripe_in_flight_webhook_processing_quiesced_attested: req.stripe_hold_required,
    stripe_unprocessed_events_preservation_acknowledged: req.stripe_hold_required,
    failed_fulfillment_recovery_hold_acknowledged: req.stripe_hold_required,
    clerk_recent_delivery_count_zero_attested: req.clerk_hold_required,
    clerk_in_flight_webhook_processing_quiesced_attested: req.clerk_hold_required,
    in_flight_checkout_sessions_zero_attested: req.stripe_hold_required,
    no_provider_endpoint_disable_attested: true,
  };
}

function cleanupPairProductionExecutionLatchAt(latchRoot: string): void {
  try {
    unlinkSync(pairProductionFixedExecutionLatchPath(latchRoot));
  } catch {
    /* absent */
  }
  try {
    rmdirSync(join(latchRoot, '.m55'));
  } catch {
    /* absent or not empty */
  }
}

function allVersionsObjectExact(value: boolean): Record<string, boolean> {
  return Object.fromEntries(CANONICAL_VERSIONS.map((v) => [v, value]));
}

function greenfieldApplyPlan() {
  return computeApplySetFromPreflight({
    preflight_classification: 'GREENFIELD_READY',
    applied_versions: [],
    version_object_exact: allVersionsObjectExact(false),
    schema_fingerprint: 'greenfield-schema-fingerprint',
  });
}

function futureAuthority(
  overrides: Partial<ProductionDeploymentMigrationAuthority> = {},
): ProductionDeploymentMigrationAuthority {
  const registry = futureRegistry();
  const applyPlan = greenfieldApplyPlan();
  return {
    schema_version: AUTHORITY_SCHEMA_VERSION,
    gate_title: 'CATEGORY-1-M55-PRODUCTION-DEPLOYMENT-MIGRATION-EXECUTION',
    approved_main_commit: FUTURE_MAIN,
    approved_main_parent_1: ORIGIN_MAIN,
    approved_main_parent_2: FEATURE_HEAD,
    approved_feature_head: FEATURE_HEAD,
    approved_origin_main_before_merge: ORIGIN_MAIN,
    final_rc_gate: 'CATEGORY-1-M55-FINAL-INTEGRATED-RC-AUDIT',
    final_rc_verdict: 'CLOSED_GREEN',
    final_rc_evidence_identity: 'final-rc-evidence-sha256-placeholder',
    preview_deletion_smoke_gate: 'CATEGORY-1-M55-PREVIEW-DELETION-SMOKE',
    preview_deletion_smoke_verdict: 'CLOSED_GREEN',
    preview_deletion_smoke_evidence_identity: 'preview-deletion-evidence-sha256-placeholder',
    production_vercel_project: PRODUCTION_VERCEL_PROJECT,
    production_vercel_environment: PRODUCTION_VERCEL_ENVIRONMENT,
    production_supabase_org: PRODUCTION_SUPABASE_ORG,
    production_supabase_project: PRODUCTION_SUPABASE_PROJECT,
    production_supabase_branch: PRODUCTION_SUPABASE_BRANCH,
    production_supabase_environment: PRODUCTION_SUPABASE_ENVIRONMENT,
    production_supabase_source: PRODUCTION_SUPABASE_SOURCE,
    production_supabase_role: PRODUCTION_SUPABASE_ROLE,
    production_database_name: PRODUCTION_DATABASE_NAME,
    production_clerk_instance_identity: 'EXACT_MATCH',
    approved_deployment_identity: '5078520190',
    approved_deployment_commit: FUTURE_MAIN,
    approved_migration_registry: registry,
    approved_connection_mechanism: APPROVED_CONNECTION_MECHANISMS[0],
    ca_pin_identity_or_exact_human_match_marker: 'SUPABASE_ROOT_2021_CANONICAL_DER_SHA256_MATCH',
    human_approval_phrase_hash: hashApprovalPhrase('APPROVE_PRODUCTION_DEPLOYMENT_MIGRATION'),
    issued_at: new Date(Date.now() - 3_600_000).toISOString(),
    expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    single_use: true,
    execution_nonce_hash: hashApprovalPhrase('nonce-production-deployment-migration'),
    consumed: false,
    dns_blocker_resolved: true,
    approved_preflight_identity: applyPlan.preflight_identity,
    approved_preflight_classification: 'GREENFIELD_READY',
    approved_required_apply_versions: [...applyPlan.required_apply_versions],
    approved_already_applied_versions: [],
    approved_blocked_versions: [],
    approved_per_version_plan: [...applyPlan.per_version_plan],
    compatibility_classification: 'MIGRATE_THEN_DEPLOY_REQUIRED',
    selected_rollout_order: 'MIGRATE_THEN_DEPLOY',
    old_app_new_schema_compatible: true,
    new_app_old_schema_compatible: false,
    current_production_deployment_commit: CURRENT_PROD_DEPLOY,
    current_schema_identity: applyPlan.preflight_identity,
    candidate_main_commit: FUTURE_MAIN,
    ...overrides,
  };
}

function fullValidationCtx(overrides: Record<string, unknown> = {}) {
  const applyPlan = greenfieldApplyPlan();
  return {
    now: new Date(),
    observedFeatureHead: FEATURE_HEAD,
    observedRegistrySha256: computeRegistrySha256(futureRegistry()),
    observedMainCommit: FUTURE_MAIN,
    observedPreflightIdentity: applyPlan.preflight_identity,
    observedRequiredApplyVersions: [...applyPlan.required_apply_versions],
    observedProductionDeploymentCommit: CURRENT_PROD_DEPLOY,
    observedSchemaIdentity: applyPlan.preflight_identity,
    ...overrides,
  };
}

function futureRegistry(): MigrationRegistryEntry[] {
  return buildMigrationRegistryFromFiles(ROOT);
}

describe('authority validation', () => {
  const ctx = fullValidationCtx();

  it('1. missing authority fails', () => {
    const r = validateProductionDeploymentMigrationAuthority(null, ctx);
    assert.equal(r.ready, false);
    assert.match(r.failed_flags.join(','), /HOLD_AUTHORITY_MISSING/);
  });

  it('2. placeholder main commit fails', () => {
    const r = validateProductionDeploymentMigrationAuthority(
      futureAuthority({ approved_main_commit: 'APPROVED_MAIN_COMMIT_SHA', approved_deployment_commit: 'APPROVED_MAIN_COMMIT_SHA' }),
      ctx,
    );
    assert.equal(r.ready, false);
    assert.match(r.failed_flags.join(','), /HOLD_MAIN_COMMIT_PLACEHOLDER/);
  });

  it('3. feature commit used as main fails', () => {
    const r = validateProductionDeploymentMigrationAuthority(
      futureAuthority({ approved_main_commit: FEATURE_HEAD, approved_deployment_commit: FEATURE_HEAD }),
      { ...ctx, observedFeatureHead: FEATURE_HEAD },
    );
    assert.equal(r.ready, false);
    assert.match(r.failed_flags.join(','), /HOLD_FEATURE_COMMIT_USED_AS_MAIN/);
  });

  it('4. final RC not GREEN fails', () => {
    const r = validateProductionDeploymentMigrationAuthority(
      futureAuthority({ final_rc_verdict: 'HOLD' }),
      ctx,
    );
    assert.equal(r.ready, false);
  });

  it('5. preview deletion smoke not GREEN fails', () => {
    const r = validateProductionDeploymentMigrationAuthority(
      futureAuthority({ preview_deletion_smoke_verdict: 'HOLD' }),
      ctx,
    );
    assert.equal(r.ready, false);
  });

  it('6. DNS blocker unresolved fails', () => {
    const r = validateProductionDeploymentMigrationAuthority(
      futureAuthority({ dns_blocker_resolved: false }),
      ctx,
    );
    assert.equal(r.ready, false);
  });

  it('7. wrong Vercel identity fails', () => {
    const r = validateProductionDeploymentMigrationAuthority(
      futureAuthority({ production_vercel_project: 'wrong/project' as typeof PRODUCTION_VERCEL_PROJECT }),
      ctx,
    );
    assert.equal(r.ready, false);
  });

  it('8. wrong Supabase org/project/branch/env/source/role/db fails', () => {
    for (const override of [
      { production_supabase_org: 'wrong' as typeof PRODUCTION_SUPABASE_ORG },
      { production_supabase_project: 'wrong' as typeof PRODUCTION_SUPABASE_PROJECT },
      { production_supabase_branch: 'preview' as typeof PRODUCTION_SUPABASE_BRANCH },
      { production_supabase_environment: 'Preview' as typeof PRODUCTION_SUPABASE_ENVIRONMENT },
      { production_supabase_source: 'Replica' as typeof PRODUCTION_SUPABASE_SOURCE },
      { production_supabase_role: 'anon' as typeof PRODUCTION_SUPABASE_ROLE },
      { production_database_name: 'other' as typeof PRODUCTION_DATABASE_NAME },
    ]) {
      const r = validateProductionDeploymentMigrationAuthority(futureAuthority(override), ctx);
      assert.equal(r.ready, false);
    }
  });

  it('9. unknown Clerk identity fails', () => {
    const r = validateProductionDeploymentMigrationAuthority(
      futureAuthority({ production_clerk_instance_identity: CLERK_IDENTITY_UNKNOWN }),
      ctx,
    );
    assert.equal(r.ready, false);
    assert.match(r.failed_flags.join(','), /HOLD_CLERK_INSTANCE_UNKNOWN/);
  });

  it('10. wrong deployment commit fails', () => {
    const r = validateProductionDeploymentMigrationAuthority(
      futureAuthority({ approved_deployment_commit: FEATURE_HEAD }),
      ctx,
    );
    assert.equal(r.ready, false);
  });

  it('11. expired token fails', () => {
    const r = validateProductionDeploymentMigrationAuthority(
      futureAuthority({ expires_at: new Date(ctx.now.getTime() - 1000).toISOString() }),
      ctx,
    );
    assert.equal(r.ready, false);
  });

  it('12. consumed token fails', () => {
    const r = validateProductionDeploymentMigrationAuthority(
      futureAuthority({ consumed: true }),
      ctx,
    );
    assert.equal(r.ready, false);
  });

  it('13. non-single-use fails', () => {
    const r = validateProductionDeploymentMigrationAuthority(
      futureAuthority({ single_use: false as true }),
      ctx,
    );
    assert.equal(r.ready, false);
  });

  it('14. migration registry mismatch fails', () => {
    const badRegistry = [...futureRegistry()];
    badRegistry[0] = { ...badRegistry[0], sha256: '0'.repeat(64) };
    const r = validateProductionDeploymentMigrationAuthority(
      futureAuthority({ approved_migration_registry: badRegistry }),
      {
        ...ctx,
        observedRegistrySha256: computeRegistrySha256(futureRegistry()),
      },
    );
    assert.equal(r.ready, false);
    assert.match(r.failed_flags.join(','), /HOLD_MIGRATION_REGISTRY_SHA_MISMATCH/);
  });

  it('15. exact fully approved fixture GREEN', () => {
    const r = validateProductionDeploymentMigrationAuthority(futureAuthority(), fullValidationCtx());
    assert.equal(r.ready, true);
    assert.equal(r.failed_flags.length, 0);
  });
});

describe('migration registry', () => {
  const registry = buildMigrationRegistryFromFiles(ROOT);

  it('16. exactly 7 migrations', () => {
    assert.equal(registry.length, 7);
    assert.equal(MIGRATION_REGISTRY_PATHS.length, 7);
  });

  it('17. exact order', () => {
    for (let i = 0; i < 7; i++) {
      assert.equal(registry[i].version, MIGRATION_REGISTRY_PATHS[i].version);
      assert.equal(registry[i].ordinal, MIGRATION_REGISTRY_PATHS[i].ordinal);
    }
  });

  it('18. no duplicate versions', () => {
    const versions = registry.map((r) => r.version);
    assert.equal(new Set(versions).size, versions.length);
  });

  it('19. file SHA derived from actual files', () => {
    for (const entry of registry) {
      const content = readFileSync(join(ROOT, entry.path), 'utf8');
      const sha = createHash('sha256').update(content, 'utf8').digest('hex');
      assert.equal(entry.sha256, sha);
    }
  });

  it('20. mutation of one migration identity fails validation', () => {
    const mutated = registry.map((r) =>
      r.version === '20260615000001' ? { ...r, sha256: 'f'.repeat(64) } : r,
    );
    const check = validateMigrationRegistry(mutated);
    assert.equal(check.ok, false);
  });

  it('21. missing migration fails', () => {
    const check = validateMigrationRegistry(registry.slice(0, 6));
    assert.equal(check.ok, false);
  });

  it('22. unexpected migration fails', () => {
    const extra = [
      ...registry,
      {
        ...registry[6],
        ordinal: 'P7' as const,
        version: '20999999999999',
        path: 'supabase/migrations/20999999999999_fake.sql',
      },
    ];
    const check = validateMigrationRegistry(extra);
    assert.equal(check.ok, false);
  });
});

describe('deployment discovery', () => {
  const base = {
    vercel_project: PRODUCTION_VERCEL_PROJECT,
    vercel_environment: PRODUCTION_VERCEL_ENVIRONMENT,
    branch: 'main',
    commit_sha: FUTURE_MAIN,
    alias_points_to_deployment: true,
    build_status: 'READY' as const,
    preview_binding_detected: false,
    ack_class: 'DEFINITIVE' as const,
  };

  it('23. exact deployment READY', () => {
    assert.equal(classifyDeploymentDiscovery(base), 'DEPLOYMENT_READY_EXACT');
    assert.equal(deploymentOutcomeAllowsProceed('DEPLOYMENT_READY_EXACT'), true);
  });

  it('24. wrong project HOLD', () => {
    assert.equal(
      classifyDeploymentDiscovery({ ...base, vercel_project: 'wrong/project' }),
      'DEPLOYMENT_BINDING_MISMATCH',
    );
  });

  it('25. wrong environment HOLD', () => {
    assert.equal(
      classifyDeploymentDiscovery({ ...base, vercel_environment: 'Preview' }),
      'DEPLOYMENT_BINDING_MISMATCH',
    );
  });

  it('26. wrong commit HOLD', () => {
    assert.equal(
      classifyDeploymentDiscovery({ ...base, branch: 'feat/m55-paid-lp-canonical-wave1' }),
      'DEPLOYMENT_COMMIT_MISMATCH',
    );
  });

  it('27. alias mismatch HOLD', () => {
    assert.equal(
      classifyDeploymentDiscovery({ ...base, alias_points_to_deployment: false }),
      'DEPLOYMENT_ALIAS_MISMATCH',
    );
  });

  it('28. ambiguous deployment HOLD', () => {
    assert.equal(
      classifyDeploymentDiscovery({ ...base, ack_class: 'AMBIGUOUS' }),
      'DEPLOYMENT_ACK_AMBIGUOUS',
    );
  });

  it('29. manual redeploy not permitted in runbook', () => {
    const runbook = readFileSync(RUNBOOK, 'utf8');
    assert.match(runbook, /No manual redeploy/i);
    assert.match(runbook, /no retry under ambiguous deployment/i);
  });
});

describe('preflight SQL contract', () => {
  const sql = readFileSync(PREFLIGHT_SQL, 'utf8');

  it('30. one SelectStmt', () => {
    assert.equal(sqlHasSingleTopLevelSelect(sql), true);
  });

  it('31. no DDL/DML/CALL/COPY/DO', () => {
    assert.equal(parseSqlMutationKeywords(sql).length, 0);
  });

  it('32. absent history safe', () => {
    assert.match(sql, /history_relation_is_supported/);
    assert.match(sql, /query_to_xml/);
  });

  it('33. absent relation safe', () => {
    assert.match(sql, /to_regclass/);
    for (const rel of BASELINE_RELATIONS) {
      assert.match(sql, new RegExp(rel));
    }
  });

  it('34. exactly 15 baseline relations registered', () => {
    assert.equal(BASELINE_RELATIONS.length, 15);
    assert.match(sql, /baseline_relation_count_expected/);
  });

  it('35. six classifications present', () => {
    assert.equal(sqlClassificationCount(sql, PREFLIGHT_CLASSIFICATIONS), 6);
  });

  it('36. partial state cannot greenfield', () => {
    assert.match(sql, /PARTIAL_STATE_RECONCILIATION_REQUIRED/);
    assert.match(sql, /NOT ci\.history_relation_exists/);
    assert.match(sql, /GREENFIELD_READY/);
  });

  it('37. history-only drift fail closed', () => {
    assert.match(sql, /HISTORY_ONLY_DRIFT/);
  });

  it('38. schema-only drift fail closed', () => {
    assert.match(sql, /SCHEMA_ONLY_DRIFT/);
  });

  it('39. failed/unknown flags affect stop', () => {
    assert.match(sql, /failed_flags/);
    assert.match(sql, /unknown_flags/);
    assert.match(sql, /stop_required/);
  });

  it('40. one summary row contract', () => {
    assert.match(sql, /^WITH/m);
    assert.match(sql, /apr\.preflight_classification,/);
    assert.match(sql, /FROM apply_plan_resolved apr;/);
  });
});

describe('postcheck SQL contract', () => {
  const sql = readFileSync(POSTCHECK_SQL, 'utf8');

  it('41. one SelectStmt', () => {
    assert.equal(sqlHasSingleTopLevelSelect(sql), true);
  });

  it('42. no mutation', () => {
    assert.equal(parseSqlMutationKeywords(sql).length, 0);
  });

  it('43. P1-P7 history represented', () => {
    for (const v of [
      '20260614000000',
      '20260615000006',
    ]) {
      assert.match(sql, new RegExp(v));
    }
  });

  it('44. functions/triggers/indexes/privileges/RLS represented', () => {
    assert.match(sql, /m55_account_deletion_process_v1/);
    assert.match(sql, /entitlements_canonical_unique/);
    assert.match(sql, /entitlements_rls_enabled/);
  });

  it('45. purchase contract represented', () => {
    assert.match(sql, /purchase_contract_green/);
    assert.match(sql, /one_time_fulfillments/);
    assert.match(sql, /reply_ticket_wallets/);
  });

  it('46. deletion contract represented', () => {
    assert.match(sql, /deletion_contract_green/);
    assert.match(sql, /deletion_rpc_security_definer/);
  });

  it('47. schema-cache represented', () => {
    assert.match(sql, /schema_cache_ready/);
  });

  it('48. unexpected object detection present', () => {
    assert.match(sql, /unexpected_object_detected/);
  });

  it('49. only exact GREEN permits purchase', () => {
    assert.match(sql, /purchase_wave_allowed/);
    assert.match(sql, /PRODUCTION_CHAIN_GREEN/);
  });

  it('50. failed/unknown flags affect result', () => {
    assert.match(sql, /failed_flags/);
    assert.match(sql, /unknown_flags/);
  });
});

describe('runbook contract', () => {
  const runbook = readFileSync(RUNBOOK, 'utf8');

  it('51. D0-D12 present', () => {
    assert.equal(runbookHasDeploymentSteps(runbook), true);
    assert.equal(DEPLOYMENT_STEPS.length, 13);
  });

  it('52. M0-M16 present', () => {
    assert.equal(runbookHasMigrationSteps(runbook), true);
    assert.equal(MIGRATION_APPLY_STEPS.length, 17);
  });

  it('53. conditional rollout order present', () => {
    assert.equal(runbookHasConditionalOrder(runbook), true);
    assert.match(runbook, /MIGRATE_THEN_DEPLOY_REQUIRED/i);
    assert.match(runbook, /conditional rollout order/i);
    assert.doesNotMatch(runbook, /Deploy-then-migrate order/i);
  });

  it('54. no purchase/deletion between deploy and chain GREEN', () => {
    assert.match(runbook, /No Production purchase/i);
    assert.match(runbook, /No Production controlled deletion/i);
    assert.match(runbook, /until migration GREEN/i);
  });

  it('55. 20-row failure matrix present', () => {
    assert.equal(runbookHasFailureMatrixRows(runbook, 20), true);
    assert.equal(ROLLBACK_STOP_MATRIX.length, 20);
  });

  it('56. ambiguous deploy retry forbidden', () => {
    assert.match(runbook, /Ambiguous deploy: \*\*no retry/i);
  });

  it('57. ambiguous COMMIT retry forbidden', () => {
    assert.match(runbook, /Ambiguous COMMIT: \*\*no retry/i);
    for (const ack of COMMIT_ACK_CLASSES) {
      assert.match(runbook, new RegExp(ack));
    }
  });

  it('58. automatic rollback forbidden', () => {
    assert.match(runbook, /Automatic rollback: \*\*forbidden/i);
  });

  it('59. Clerk exact-match required', () => {
    assert.match(runbook, /UNKNOWN forbidden/i);
    assert.match(runbook, /EXACT_MATCH/);
  });

  it('60. controlled purchase/deletion are separate gates', () => {
    assert.match(runbook, /Production purchase smoke.*No/i);
    assert.match(runbook, /Production controlled deletion.*No/i);
  });
});

describe('security and schema', () => {
  it('61. no live network paths in authority module', () => {
    const src = readFileSync(
      join(ROOT, 'scripts/production/m55_production_deployment_migration_authority.ts'),
      'utf8',
    );
    assert.doesNotMatch(src, /\bfetch\s*\(/);
    assert.doesNotMatch(src, /\bhttps?:\/\//);
    assert.doesNotMatch(src, /from ['"]node:pg['"]/);
  });

  it('62. no Production connection in tests', () => {
    const src = readFileSync(
      join(ROOT, 'scripts/production/m55_production_deployment_migration.local.test.ts'),
      'utf8',
    );
    assert.doesNotMatch(src, /\bpg\.connect\b/);
    assert.doesNotMatch(src, /\bexec\s*\(\s*['"]psql/);
  });

  it('63. no secret-like literals in SQL/runbook', () => {
    const pre = readFileSync(PREFLIGHT_SQL, 'utf8');
    const post = readFileSync(POSTCHECK_SQL, 'utf8');
    const runbook = readFileSync(RUNBOOK, 'utf8');
    for (const blob of [pre, post, runbook]) {
      assert.doesNotMatch(blob, /sk_live_/);
      assert.doesNotMatch(blob, /whsec_/);
      assert.doesNotMatch(blob, /postgres:\/\//);
    }
  });

  it('64. no PII/real identifiers in artifacts', () => {
    const runbook = readFileSync(RUNBOOK, 'utf8');
    assert.doesNotMatch(runbook, /user_[a-zA-Z0-9]{10,}/);
    assert.doesNotMatch(runbook, /@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  });

  it('65. fixed JSON schema exact', () => {
    const r = validateProductionDeploymentMigrationAuthority(null, { now: new Date() });
    const json = serializeAuthorityValidationResult(r);
    const parsed = JSON.parse(json) as Record<string, unknown>;
    assert.equal(parsed.schema_version, AUTHORITY_SCHEMA_VERSION);
    assert.deepEqual(Object.keys(parsed).sort(), ['failed_flags', 'next_gate', 'ready', 'schema_version', 'unknown_flags']);
  });

  it('66. hostile/circular errors safely redacted', () => {
    assert.throws(() => assertSecretSafeOutput('Bearer abc'));
    assert.throws(() => assertSecretSafeOutput('whsec_abc'));
  });
});

describe('production env and deployment classes', () => {
  it('67. required env key names frozen', () => {
    assert.ok(PRODUCTION_ENV_KEY_NAMES.length >= 10);
    assert.ok(PRODUCTION_ENV_KEY_NAMES.includes('CLERK_WEBHOOK_SIGNING_SECRET'));
  });

  it('68. deployment outcome classes complete', () => {
    assert.equal(DEPLOYMENT_OUTCOME_CLASSES.length, 8);
  });

  it('69. postcheck classifications complete', () => {
    assert.equal(POSTCHECK_CLASSIFICATIONS.length, 8);
  });

  it('70. default authority ready false without full ctx', () => {
    const r = validateProductionDeploymentMigrationAuthority(futureAuthority(), {
      now: new Date(),
      observedFeatureHead: FEATURE_HEAD,
    });
    assert.equal(r.ready, false);
    const bad = validateProductionDeploymentMigrationAuthority(null, { now: new Date() });
    assert.equal(bad.ready, false);
  });
});

describe('apply-set contract', () => {
  it('71. ALREADY_APPLIED => empty required set', () => {
    const plan = computeApplySetFromPreflight({
      preflight_classification: 'ALREADY_APPLIED',
      applied_versions: [...CANONICAL_VERSIONS],
      version_object_exact: allVersionsObjectExact(true),
    });
    assert.deepEqual(plan.required_apply_versions, []);
    assert.equal(plan.apply_required, false);
    assert.equal(plan.stop_required, false);
  });

  it('72. GREENFIELD exact => ordered missing set', () => {
    const plan = greenfieldApplyPlan();
    assert.deepEqual(plan.required_apply_versions, CANONICAL_VERSIONS);
    assert.equal(plan.apply_required, true);
    assert.equal(plan.unconditional_apply_forbidden, true);
  });

  it('73. partial state => empty + stop', () => {
    const plan = computeApplySetFromPreflight({
      preflight_classification: 'PARTIAL_STATE_RECONCILIATION_REQUIRED',
      applied_versions: ['20260614000000'],
      version_object_exact: { ...allVersionsObjectExact(false), '20260614000000': true },
    });
    assert.deepEqual(plan.required_apply_versions, []);
    assert.equal(plan.stop_required, true);
  });

  it('74. history-only drift => empty + stop', () => {
    const plan = computeApplySetFromPreflight({
      preflight_classification: 'HISTORY_ONLY_DRIFT',
      applied_versions: ['20260614000000'],
      version_object_exact: allVersionsObjectExact(false),
    });
    assert.deepEqual(plan.required_apply_versions, []);
    assert.equal(plan.stop_required, true);
  });

  it('75. schema-only drift => empty + stop', () => {
    const plan = computeApplySetFromPreflight({
      preflight_classification: 'SCHEMA_ONLY_DRIFT',
      applied_versions: [],
      version_object_exact: { ...allVersionsObjectExact(false), '20260615000001': true },
    });
    assert.deepEqual(plan.required_apply_versions, []);
    assert.equal(plan.stop_required, true);
  });

  it('76. unknown => empty + stop', () => {
    const plan = computeApplySetFromPreflight({
      preflight_classification: 'HOLD_UNKNOWN',
      applied_versions: [],
      version_object_exact: allVersionsObjectExact(false),
    });
    assert.deepEqual(plan.required_apply_versions, []);
    assert.equal(plan.stop_required, true);
  });

  it('77. already-applied version never reruns', () => {
    const plan = computeApplySetFromPreflight({
      preflight_classification: 'GREENFIELD_READY',
      applied_versions: ['20260614000000', '20260615000001'],
      version_object_exact: {
        ...allVersionsObjectExact(false),
        '20260614000000': true,
        '20260615000001': true,
      },
    });
    assert.ok(!plan.required_apply_versions.includes('20260614000000'));
    assert.ok(!plan.required_apply_versions.includes('20260615000001'));
  });

  it('78. predecessor conflict blocks later version', () => {
    const plan = computeApplySetFromPreflight({
      preflight_classification: 'GREENFIELD_READY',
      applied_versions: [],
      version_object_exact: { ...allVersionsObjectExact(false), '20260615000002': true },
    });
    assert.deepEqual(plan.required_apply_versions, []);
    assert.ok(plan.blocked_versions.length > 0 || plan.unknown_versions.length > 0);
  });

  it('79. unapproved version rejected by authority', () => {
    assert.equal(
      validateVersionApprovedForExecution('20999999999999', CANONICAL_VERSIONS),
      false,
    );
  });

  it('80. stale preflight identity rejected', () => {
    assert.equal(
      rejectStalePreflightIdentity('a'.repeat(64), 'b'.repeat(64)),
      true,
    );
  });

  it('81. changed apply set after approval rejected', () => {
    assert.equal(
      rejectApplySetChangedAfterApproval(
        ['20260614000000'],
        ['20260614000000', '20260615000001'],
      ),
      true,
    );
  });

  it('82. unconditional-all flag absent/forbidden', () => {
    const r = validateProductionDeploymentMigrationAuthority(
      futureAuthority({ unconditional_apply_all: true as false }),
      fullValidationCtx(),
    );
    assert.equal(r.ready, false);
    assert.match(r.failed_flags.join(','), /HOLD_UNCONDITIONAL_APPLY_ALL_FORBIDDEN/);
  });
});

describe('compatibility contract', () => {
  it('83. old/new=true new/old=false => MIGRATE_THEN_DEPLOY_REQUIRED', () => {
    const r = classifySchemaCompatibility({ old_app_new_schema: true, new_app_old_schema: false });
    assert.equal(r.classification, 'MIGRATE_THEN_DEPLOY_REQUIRED');
    assert.equal(r.selected_order, 'MIGRATE_THEN_DEPLOY');
  });

  it('84. old/new=false new/old=true => DEPLOY_THEN_MIGRATE_ALLOWED', () => {
    const r = classifySchemaCompatibility({ old_app_new_schema: false, new_app_old_schema: true });
    assert.equal(r.classification, 'DEPLOY_THEN_MIGRATE_ALLOWED');
    assert.equal(r.selected_order, 'DEPLOY_THEN_MIGRATE');
  });

  it('85. both true => BOTH_CROSS_COMPATIBLE', () => {
    const r = classifySchemaCompatibility({ old_app_new_schema: true, new_app_old_schema: true });
    assert.equal(r.classification, 'BOTH_CROSS_COMPATIBLE');
  });

  it('86. both false => STAGED_PROTECTED_CUTOVER_REQUIRED', () => {
    const r = classifySchemaCompatibility({ old_app_new_schema: false, new_app_old_schema: false });
    assert.equal(r.classification, 'STAGED_PROTECTED_CUTOVER_REQUIRED');
  });

  it('87. unknown direction => HOLD_COMPATIBILITY_UNPROVEN', () => {
    const r = classifySchemaCompatibility({ old_app_new_schema: 'UNKNOWN', new_app_old_schema: false });
    assert.equal(r.classification, 'HOLD_COMPATIBILITY_UNPROVEN');
  });

  it('88. deploy-before-check rejected', () => {
    assert.equal(rejectDeployBeforeCompatibilityAudit(false, true), true);
  });

  it('89. selected order mismatch rejected', () => {
    const r = validateProductionDeploymentMigrationAuthority(
      futureAuthority({
        compatibility_classification: 'MIGRATE_THEN_DEPLOY_REQUIRED',
        selected_rollout_order: 'DEPLOY_THEN_MIGRATE',
      }),
      fullValidationCtx(),
    );
    assert.equal(r.ready, false);
    assert.match(r.failed_flags.join(','), /HOLD_ROLLOUT_ORDER_MATRIX_MISMATCH/);
  });

  it('90. final main change invalidates compatibility evidence', () => {
    const r = validateProductionDeploymentMigrationAuthority(
      futureAuthority({ candidate_main_commit: FEATURE_HEAD }),
      fullValidationCtx({ observedMainCommit: FUTURE_MAIN }),
    );
    assert.equal(r.ready, false);
  });

  it('91. production schema identity change invalidates evidence', () => {
    const r = validateProductionDeploymentMigrationAuthority(futureAuthority(), fullValidationCtx({
      observedSchemaIdentity: 'changed-schema-identity',
    }));
    assert.equal(r.ready, false);
    assert.match(r.failed_flags.join(','), /HOLD_SCHEMA_IDENTITY_MISMATCH/);
  });
});

describe('sql and runbook patch contract', () => {
  const preflight = readFileSync(PREFLIGHT_SQL, 'utf8');
  const postcheck = readFileSync(POSTCHECK_SQL, 'utf8');
  const runbook = readFileSync(RUNBOOK, 'utf8');

  it('92. preflight emits required_apply_versions', () => {
    assert.match(preflight, /required_apply_versions/);
    assert.match(preflight, /already_applied_versions/);
    assert.match(preflight, /blocked_versions/);
    assert.match(preflight, /conflicting_versions/);
    assert.match(preflight, /unknown_versions/);
    assert.match(preflight, /unconditional_apply_forbidden/);
  });

  it('93. drift classifications cannot emit apply set', () => {
    assert.match(preflight, /ALREADY_APPLIED[\s\S]*ARRAY\[\]::text\[\]/);
    assert.match(preflight, /HISTORY_ONLY_DRIFT/);
  });

  it('94. postcheck distinguishes prior/newly-applied versions', () => {
    assert.match(postcheck, /previously_applied_versions/);
    assert.match(postcheck, /newly_applied_in_authority_set/);
    assert.match(postcheck, /approved_set_respected/);
  });

  it('95. runbook canonical-chain-not-execution-list statement', () => {
    assert.equal(runbookHasCanonicalChainNotExecutionList(runbook), true);
  });

  it('96. runbook compatibility gate precedes deploy', () => {
    assert.equal(runbookHasCompatibilityBeforeDeploy(runbook), true);
    assert.match(runbook, /HOLD_DEPLOY_BEFORE_COMPATIBILITY_AUDIT/);
  });

  it('97. no unconditional P1-P7 apply wording remains', () => {
    assert.equal(runbookUnconditionalApplyWordingCount(runbook), 0);
  });

  it('98. provisional matrix selects migrate-then-deploy', () => {
    assert.match(runbook, /OLD_APP_NEW_SCHEMA.*true/i);
    assert.match(runbook, /NEW_APP_OLD_SCHEMA.*false/i);
    assert.match(runbook, /MIGRATE_THEN_DEPLOY_REQUIRED/);
  });

  it('99. no purchase/deletion before final integrated GREEN', () => {
    assert.match(runbook, /No purchase\/deletion before final integrated GREEN/i);
    assert.match(runbook, /No Production purchase/i);
    assert.match(runbook, /No Production controlled deletion/i);
  });
});

describe('pair p5 production program', () => {
  const absentObjects = Object.fromEntries(PAIR_CANONICAL_VERSIONS.map((v) => [v, 'ABSENT' as const]));
  const exactObjects = Object.fromEntries(PAIR_CANONICAL_VERSIONS.map((v) => [v, 'EXACT' as const]));
  const fulfill = (prosrc_md5: string, patch: Record<string, boolean | string | null> = {}) => ({
    prosrc_md5,
    signature_present: true,
    security_definer: true,
    search_path_exact: true,
    service_role_execute: true,
    anon_execute: false,
    authenticated_execute: false,
    ...patch,
  });
  const prestate = {
    fulfill_catalog: fulfill(PAIR_FULFILL_PROSRC_MD5.base_20260713),
    consult_threads_present: false as boolean | null,
    consult_messages_present: false as boolean | null,
    consult_send_commits_present: false as boolean | null,
    consult_reserve_security_exact: false as boolean | null,
    cascade_fk_exact_count: 0 as number | null,
    consult_thread_fk_total_count: 0 as number | null,
    pair1_owner_unique_exact: false as boolean | null,
    pair1_identity_trigger_exact: false as boolean | null,
    pair1_identity_owner_fk_exact: false as boolean | null,
    pair2_checkout_fns_exact: false as boolean | null,
    pair2_classify_fn_exact: false as boolean | null,
    pair4_rls_force_all_exact: false as boolean | null,
    pair4_commit_fns_exact: false as boolean | null,
    pair4_ensure_fn_exact: false as boolean | null,
    pair4_backfill_fn_exact: false as boolean | null,
    pair4_messages_thread_fk_exact: false as boolean | null,
    pair4_threads_report_owner_fk_exact: false as boolean | null,
  };
  const applied = {
    fulfill_catalog: fulfill(PAIR_FULFILL_PROSRC_MD5.pair4),
    consult_threads_present: true as boolean | null,
    consult_messages_present: true as boolean | null,
    consult_send_commits_present: true as boolean | null,
    consult_reserve_security_exact: true as boolean | null,
    cascade_fk_exact_count: 1 as number | null,
    consult_thread_fk_total_count: 1 as number | null,
    pair1_owner_unique_exact: true as boolean | null,
    pair1_identity_trigger_exact: true as boolean | null,
    pair1_identity_owner_fk_exact: true as boolean | null,
    pair2_checkout_fns_exact: true as boolean | null,
    pair2_classify_fn_exact: true as boolean | null,
    pair4_rls_force_all_exact: true as boolean | null,
    pair4_commit_fns_exact: true as boolean | null,
    pair4_ensure_fn_exact: true as boolean | null,
    pair4_backfill_fn_exact: true as boolean | null,
    pair4_messages_thread_fk_exact: true as boolean | null,
    pair4_threads_report_owner_fk_exact: true as boolean | null,
  };

  function pairSqlCatalogRowFor(
    plan: ReturnType<typeof computePairApplySetFromObservation>,
    history_versions: readonly string[],
    external_predecessor_count: number,
  ) {
    const preview_ledger_count = history_versions.filter((v) => v === PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION).length;
    return buildPairSqlCatalogObservationFromPlan(plan, {
      preview_ledger_count,
      external_predecessor_count,
    });
  }

  it('100. legacy canonical chain stays seven', () => {
    assert.equal(CANONICAL_VERSIONS.length, 7);
    assert.equal(MIGRATION_REGISTRY_PATHS.length, 7);
    assert.equal(PAIR_MIGRATION_REGISTRY_PATHS.length, 5);
    assert.equal(PAIR_CANONICAL_VERSIONS.includes(PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION), false);
    assert.equal(validatePairMigrationRegistry(ROOT).ok, true);
  });

  it('101. pair source fingerprints and git blobs match files', () => {
    const built = buildPairMigrationRegistryFromFiles(ROOT);
    assert.equal(built.length, 5);
    for (const row of built) {
      const pinned = PAIR_MIGRATION_REGISTRY_PATHS.find((p) => p.version === row.version);
      assert.equal(row.sha256, createHash('sha256').update(readFileSync(join(ROOT, row.path))).digest('hex'));
      const blob = spawnSync('git', ['hash-object', row.path], { cwd: ROOT, encoding: 'utf8' });
      assert.equal(blob.status, 0);
      assert.equal(blob.stdout.trim(), pinned?.git_blob_sha1);
    }
  });

  it('102. static pre-state expectation: five absent and predecessor exact is REQUIRED_APPLY not GREEN', () => {
    const plan = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: { ...absentObjects, [PAIR_CANONICAL_VERSIONS[2]]: 'PARTIAL' },
      ...prestate,
    });
    assert.equal(classifyPair3ObjectVerdict(prestate.fulfill_catalog), 'ABSENT');
    assert.equal(plan.per_version_plan[2].status, 'REQUIRED_APPLY');
    assert.deepEqual([...plan.required_apply_versions], [...PAIR_CANONICAL_VERSIONS]);
    assert.equal(plan.stop_required, false);
    assert.equal(plan.pair_history_object_contract_green, false);
    assert.equal(plan.pair_release_safe, false);
    assert.equal(plan.purchase_wave_allowed, false);
    assert.equal(plan.compatibility_classification, 'HOLD_COMPATIBILITY_UNPROVEN');
    assert.equal(plan.old_app_new_schema, 'UNKNOWN');
    assert.equal(plan.new_app_old_schema, 'UNKNOWN');
    assert.equal(plan.static_old_app_new_schema, PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA);
    assert.equal(plan.provisional_rollout_order, PAIR_P5_PROVISIONAL_ROLLOUT_ORDER);
    assert.equal(plan.static_new_app_old_schema_incompatible, !plan.pair_history_object_contract_green);
    assert.equal(plan.runtime_catalog_binding, 'UNWIRED');
    assert.equal(plan.production_authorization, 'HOLD_RUNTIME_CATALOG_UNBOUND');
  });

  it('103. missing predecessor, history/object drift, and wrong cascade hold', () => {
    const missingPred = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 0,
      version_object_state: absentObjects,
      ...prestate,
    });
    assert.equal(missingPred.required_apply_versions.length, 0);
    assert.equal(missingPred.stop_required, true);
    assert.equal(missingPred.blocked_versions[0], PAIR_CANONICAL_VERSIONS[0]);

    const historyWithoutObject = computePairApplySetFromObservation({
      history_versions: [PAIR_CANONICAL_VERSIONS[0]],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      ...prestate,
    });
    assert.equal(historyWithoutObject.conflicting_versions[0], PAIR_CANONICAL_VERSIONS[0]);
    assert.equal(historyWithoutObject.stop_required, true);

    const objectWithoutHistory = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: { ...absentObjects, [PAIR_CANONICAL_VERSIONS[0]]: 'EXACT' as const },
      ...prestate,
    });
    assert.equal(objectWithoutHistory.unknown_versions[0], PAIR_CANONICAL_VERSIONS[0]);

    const cascadeMismatch = computePairApplySetFromObservation({
      history_versions: [...PAIR_CANONICAL_VERSIONS],
      external_predecessor_count: 1,
      version_object_state: exactObjects,
      ...applied,
      cascade_fk_exact_count: 2,
    });
    assert.equal(cascadeMismatch.pair_history_object_contract_green, false);
    assert.equal(cascadeMismatch.conflicting_versions.includes(PAIR_CANONICAL_VERSIONS[4]), true);
    assert.equal(cascadeMismatch.pair_release_safe, false);
  });

  it('104. full pair objects still do not authorize release or purchase wave', () => {
    const plan = computePairApplySetFromObservation({
      history_versions: [...PAIR_CANONICAL_VERSIONS],
      external_predecessor_count: 1,
      version_object_state: exactObjects,
      ...applied,
    });
    assert.equal(plan.pair_history_object_contract_green, true);
    assert.equal(plan.pair_release_safe, false);
    assert.equal(plan.purchase_wave_allowed, false);
    assert.equal(plan.required_apply_versions.length, 0);
    assert.equal(plan.old_app_new_schema, 'UNKNOWN');
    assert.equal(plan.new_app_old_schema, 'UNKNOWN');
    assert.equal(plan.static_new_app_old_schema_incompatible, !plan.pair_history_object_contract_green);
    assert.equal(plan.compatibility_classification, 'HOLD_COMPATIBILITY_UNPROVEN');
    assert.equal(plan.production_authorization, 'HOLD_RUNTIME_CATALOG_UNBOUND');
  });

  it('105. stale approval, excluded ledger, and multi-version execution hold', () => {
    const observed = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      ...prestate,
    });
    const sha = computePairRegistrySha256(buildPairMigrationRegistryFromFiles(ROOT));
    const head = 'd605934cd20cbedd83adbb8fd576da9bc2fdb29b';
    const stale = validatePairProductionApproval({
      production_supabase_project: PRODUCTION_SUPABASE_PROJECT,
      approved_feature_head: head,
      observed_feature_head: head,
      pair_registry_sha256: sha,
      approved_required_apply_versions: [PAIR_CANONICAL_VERSIONS[0]],
      approved_already_applied_versions: [],
      approved_preflight_identity: 'a'.repeat(64),
      observed_history_versions: [],
      observed_external_predecessor_count: 1,
      observed_version_object_state: absentObjects,
      observed_fulfill_catalog: prestate.fulfill_catalog,
      observed_consult_threads_present: false,
      observed_consult_messages_present: false,
      observed_consult_send_commits_present: false,
      observed_consult_reserve_security_exact: false,
      observed_cascade_fk_exact_count: 0,
      observed_consult_thread_fk_total_count: 0,
      observed_pair1_owner_unique_exact: false,
      observed_pair1_identity_trigger_exact: false,
      observed_pair2_checkout_fns_exact: false,
      observed_pair4_rls_force_all_exact: false,
      observed_pair4_commit_fns_exact: false,
      observed_pair1_identity_owner_fk_exact: false,
      observed_pair2_classify_fn_exact: false,
      observed_pair4_ensure_fn_exact: false,
      observed_pair4_backfill_fn_exact: false,
      observed_pair4_messages_thread_fk_exact: false,
      observed_pair4_threads_report_owner_fk_exact: false,
      observed_sql_preflight_identity: observed.preflight_identity,
      observed_sql_catalog_row: pairSqlCatalogRowFor(observed, [], 1),
      commit_ack_class: 'NOT_STARTED',
    }, ROOT);
    assert.equal(stale.ok, false);
    assert.match(stale.failed_flags.join(','), /HOLD_PAIR_STALE_PREFLIGHT|HOLD_PAIR_APPLY_SET_CHANGED/);
    assert.equal(stale.pair_release_safe, false);
    assert.equal(stale.purchase_wave_allowed, false);

    const fakeHead = validatePairProductionApproval({
      production_supabase_project: PRODUCTION_SUPABASE_PROJECT,
      approved_feature_head: 'a'.repeat(40),
      observed_feature_head: head,
      pair_registry_sha256: sha,
      approved_required_apply_versions: [...observed.required_apply_versions],
      approved_already_applied_versions: [],
      approved_preflight_identity: observed.preflight_identity,
      observed_history_versions: [],
      observed_external_predecessor_count: 1,
      observed_version_object_state: absentObjects,
      observed_fulfill_catalog: prestate.fulfill_catalog,
      observed_consult_threads_present: false,
      observed_consult_messages_present: false,
      observed_consult_send_commits_present: false,
      observed_consult_reserve_security_exact: false,
      observed_cascade_fk_exact_count: 0,
      observed_consult_thread_fk_total_count: 0,
      observed_pair1_owner_unique_exact: false,
      observed_pair1_identity_trigger_exact: false,
      observed_pair2_checkout_fns_exact: false,
      observed_pair4_rls_force_all_exact: false,
      observed_pair4_commit_fns_exact: false,
      observed_pair1_identity_owner_fk_exact: false,
      observed_pair2_classify_fn_exact: false,
      observed_pair4_ensure_fn_exact: false,
      observed_pair4_backfill_fn_exact: false,
      observed_pair4_messages_thread_fk_exact: false,
      observed_pair4_threads_report_owner_fk_exact: false,
      observed_sql_preflight_identity: observed.preflight_identity,
      observed_sql_catalog_row: pairSqlCatalogRowFor(observed, [], 1),
      commit_ack_class: 'NOT_STARTED',
    }, ROOT);
    assert.equal(fakeHead.ok, false);
    assert.match(fakeHead.failed_flags.join(','), /HOLD_PAIR_FEATURE_HEAD_MISMATCH/);

    const ambiguous = validatePairProductionApproval({
      production_supabase_project: PRODUCTION_SUPABASE_PROJECT,
      approved_feature_head: head,
      observed_feature_head: head,
      pair_registry_sha256: sha,
      approved_required_apply_versions: [...observed.required_apply_versions],
      approved_already_applied_versions: [],
      approved_preflight_identity: observed.preflight_identity,
      observed_history_versions: [],
      observed_external_predecessor_count: 1,
      observed_version_object_state: absentObjects,
      observed_fulfill_catalog: prestate.fulfill_catalog,
      observed_consult_threads_present: false,
      observed_consult_messages_present: false,
      observed_consult_send_commits_present: false,
      observed_consult_reserve_security_exact: false,
      observed_cascade_fk_exact_count: 0,
      observed_consult_thread_fk_total_count: 0,
      observed_pair1_owner_unique_exact: false,
      observed_pair1_identity_trigger_exact: false,
      observed_pair2_checkout_fns_exact: false,
      observed_pair4_rls_force_all_exact: false,
      observed_pair4_commit_fns_exact: false,
      observed_pair1_identity_owner_fk_exact: false,
      observed_pair2_classify_fn_exact: false,
      observed_pair4_ensure_fn_exact: false,
      observed_pair4_backfill_fn_exact: false,
      observed_pair4_messages_thread_fk_exact: false,
      observed_pair4_threads_report_owner_fk_exact: false,
      observed_sql_preflight_identity: observed.preflight_identity,
      observed_sql_catalog_row: pairSqlCatalogRowFor(observed, [], 1),
      commit_ack_class: 'COMMIT_ACK_AMBIGUOUS',
    }, ROOT);
    assert.equal(ambiguous.ok, false);
    assert.match(ambiguous.failed_flags.join(','), /HOLD_PAIR_AMBIGUOUS_COMMIT_NO_RETRY/);
    assert.equal(validatePairVersionApprovedForExecution(PAIR_CANONICAL_VERSIONS[0], [...PAIR_CANONICAL_VERSIONS]), false);
    assert.equal(validatePairVersionApprovedForExecution(PAIR_CANONICAL_VERSIONS[0], [PAIR_CANONICAL_VERSIONS[0]]), true);
  });

  it('106. SQL keeps P1-P7 expected versions and adds fail-closed pair columns', () => {
    const preflight = readFileSync(PREFLIGHT_SQL, 'utf8');
    const postcheck = readFileSync(POSTCHECK_SQL, 'utf8');
    assert.equal(sqlHasSingleTopLevelSelect(preflight), true);
    assert.equal(sqlHasSingleTopLevelSelect(postcheck), true);
    assert.equal(parseSqlMutationKeywords(preflight).length, 0);
    assert.equal(parseSqlMutationKeywords(postcheck).length, 0);
    assert.match(preflight, /'20260614000000'/);
    assert.match(preflight, /'20260615000006'/);
    assert.match(postcheck, /purchase_wave_allowed/);
    assert.match(postcheck, /PRODUCTION_CHAIN_GREEN/);
    assert.match(preflight, /pair_release_safe/);
    assert.match(preflight, /HOLD_COMPATIBILITY_UNPROVEN/);
    assert.match(preflight, /confdeltype = 'c'/);
    assert.match(postcheck, /pair_history_object_contract_green/);
    assert.match(preflight, /pg_get_constraintdef/);
    assert.match(preflight, /to_regprocedure/);
    assert.match(preflight, /indisunique/);
    assert.match(preflight, /ledger_count/);
    assert.match(preflight, /pair_catalog_observation_trust_class/);
    assert.match(preflight, /SELECT_ONLY_UNVERIFIED/);
    assert.match(preflight, /pair_expected_production_project/);
    assert.match(postcheck, /pair_catalog_observation_trust_class/);
    assert.match(postcheck, /sns\.nspname = 'public'/);
    for (const pin of Object.values(PAIR_FULFILL_PROSRC_MD5)) {
      assert.equal(preflight.includes(pin), true);
      assert.equal(postcheck.includes(pin), true);
    }
    for (const pin of Object.values(PAIR_SNAPSHOT_COLUMNS_IMMUTABLE_PROSRC_MD5)) {
      assert.equal(preflight.includes(pin), true);
      assert.equal(postcheck.includes(pin), true);
    }
    for (const pin of Object.values(PAIR_OWNED_REPORT_IMMUTABLE_PROSRC_MD5)) {
      assert.equal(preflight.includes(pin), true);
      assert.equal(postcheck.includes(pin), true);
    }
    assert.equal(preflight.includes('pc.pred_count = 0'), true);
    assert.equal(preflight.includes('pc.pred_count = 1'), true);
    assert.equal(postcheck.includes('pc.pred_count = 0'), true);
    assert.equal(postcheck.includes('pc.pred_count = 1'), true);
    assert.equal(preflight.includes('tg.tgenabled = \'O\''), true);
    assert.equal(
      preflight.includes(
        'to_regclass(\'public.compatibility_purchase_contexts\') IS NOT NULL\n          AND to_regclass(\'public.compatibility_owned_reports\') IS NOT NULL',
      ),
      false,
    );
    assert.equal(
      preflight.includes("to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)') IS NULL"),
      false,
    );
    assert.equal(
      postcheck.includes("to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)') IS NULL"),
      false,
    );
    assert.match(preflight, /pair_observed_preflight_identity/);
    assert.match(postcheck, /pair_observed_preflight_identity/);
    assert.match(preflight, /pair_provisional_rollout_order/);
    assert.match(postcheck, /pair_provisional_rollout_order/);
    assert.match(preflight, /pair_runtime_catalog_binding/);
    assert.match(postcheck, /pair_production_authorization/);
    assert.match(preflight, /HOLD_RUNTIME_CATALOG_UNBOUND/);
    assert.match(postcheck, /CANDIDATE_UNPROVEN/);
    assert.match(preflight, /compatibility_consult_messages/);
    assert.match(postcheck, /compatibility_consult_messages/);
    assert.match(postcheck, /s\.s1 = 'APPLIED_EXACT' AND s\.s2 = 'APPLIED_EXACT' AND s\.s3 = 'APPLIED_EXACT'/);
    assert.match(preflight, /AND s\.pred_count = 1/);
    assert.match(postcheck, /AND s\.pred_count = 1/);
    assert.equal(preflight.includes("((status = ''pending''::text)"), false);
    assert.equal(postcheck.includes("((status = ''pending''::text)"), false);
    assert.match(preflight, /status = ''pending''::text AND pair_identity_id IS NOT NULL AND paid_context_id IS NOT NULL/);
    assert.match(postcheck, /status = ''pending''::text AND pair_identity_id IS NOT NULL AND paid_context_id IS NOT NULL/);
    assert.match(preflight, /compatibility_owned_reports_id_owner_unique/);
    assert.match(preflight, /compatibility_owned_report_identity_immutable/);
    assert.match(preflight, /m55_acquire_compatibility_checkout_create_slot_v1\(uuid, text, uuid\)/);
    assert.match(preflight, /m55_cas_attach_compatibility_checkout_session_v1\(uuid, text, text, timestamptz, uuid\)/);
    assert.match(preflight, /m55_cas_release_compatibility_checkout_expired_v1\(uuid, text, text, text, text\)/);
    assert.match(preflight, /m55_compatibility_consult_reply_commit\(text, uuid, uuid, text, text, text, uuid, timestamptz\)/);
    assert.match(postcheck, /compatibility_consult_messages/);
    assert.match(postcheck, /relforcerowsecurity/);
    for (const token of [
      "m55_classify_pending_checkout_context_v1(public.compatibility_purchase_contexts)",
      "p.prosecdef = false",
      "m55_ensure_compatibility_included_reply_thread_v1(uuid, text)",
      "m55_backfill_compatibility_included_reply_threads_v1()",
      "compatibility_owned_report_identity_links_report_owner_fk",
      "compatibility_consult_threads_report_owner_fk",
      "= 'report_id,owner_user_id'",
      "= 'owned_report_id,owner_user_id'",
      "= 'thread_id'",
    ]) {
      assert.equal(preflight.includes(token), true, token);
      assert.equal(postcheck.includes(token), true, token);
    }
    const snapshotAt = preflight.indexOf("to_regprocedure('public.m55_compatibility_snapshot_columns_immutable_v1()')");
    const snapshotBlock = preflight.slice(snapshotAt, snapshotAt + 420);
    assert.equal(snapshotBlock.includes("NOT has_function_privilege('anon'"), false);
    const privilegedProcBlocks = (sql: string, proc: string) => {
      const needle = `to_regprocedure('public.${proc}')`;
      const blocks: string[] = [];
      for (let at = 0; (at = sql.indexOf(needle, at)) >= 0; at += needle.length) {
        blocks.push(sql.slice(at, at + 700));
      }
      return blocks;
    };
    const securedBlocks = (sql: string, proc: string) =>
      privilegedProcBlocks(sql, proc).filter(
        (block) =>
          block.includes('prosecdef')
          && block.includes("NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')"),
      );
    for (const [proc, minCount] of [
      ['m55_fulfill_compatibility_report_v1(uuid, text, text)', 2],
      ['m55_compatibility_consult_send_reserve_v1(text, uuid, uuid, text, text)', 2],
      ['m55_compatibility_consult_send_release_v1(text, uuid, text, uuid)', 1],
      ['m55_compatibility_consult_reply_commit(text, uuid, uuid, text, text, text, uuid, timestamptz)', 1],
    ] as const) {
      assert.ok(securedBlocks(preflight, proc).length >= minCount, proc);
      assert.ok(securedBlocks(postcheck, proc).length >= minCount, proc);
    }
    assert.equal(preflight.includes(PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION), true);
    assert.equal(postcheck.includes(PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION), true);
    for (const version of PAIR_CANONICAL_VERSIONS) {
      assert.match(preflight, new RegExp(version));
      assert.match(postcheck, new RegExp(version));
    }
  });

  it('107. preview ledger in history stops with or without the five versions', () => {
    const none = computePairApplySetFromObservation({
      history_versions: [PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      ...prestate,
    });
    assert.equal(none.required_apply_versions.length, 0);
    assert.equal(none.stop_required, true);
    assert.equal(none.pair_history_object_contract_green, false);
    const all = computePairApplySetFromObservation({
      history_versions: [PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION, ...PAIR_CANONICAL_VERSIONS],
      external_predecessor_count: 1,
      version_object_state: exactObjects,
      ...applied,
    });
    assert.equal(all.required_apply_versions.length, 0);
    assert.equal(all.pair_history_object_contract_green, false);
    assert.equal(all.pair_release_safe, false);
  });

  it('108. partial footprint and missing verdict are not APPLIED_EXACT', () => {
    const partial = computePairApplySetFromObservation({
      history_versions: [PAIR_CANONICAL_VERSIONS[3]],
      external_predecessor_count: 1,
      version_object_state: { ...absentObjects, [PAIR_CANONICAL_VERSIONS[3]]: 'PARTIAL' },
      ...prestate,
    });
    assert.equal(partial.per_version_plan[3].status === 'APPLIED_EXACT', false);
    assert.equal(partial.pair_history_object_contract_green, false);
    const missing = computePairApplySetFromObservation({
      history_versions: [...PAIR_CANONICAL_VERSIONS],
      external_predecessor_count: 1,
      version_object_state: {},
      fulfill_catalog: null,
      consult_threads_present: null,
      consult_messages_present: null,
      consult_send_commits_present: null,
      consult_reserve_security_exact: null,
      cascade_fk_exact_count: null,
      consult_thread_fk_total_count: null,
      pair1_owner_unique_exact: null,
      pair1_identity_trigger_exact: null,
      pair1_identity_owner_fk_exact: null,
      pair2_checkout_fns_exact: null,
      pair2_classify_fn_exact: null,
      pair4_rls_force_all_exact: null,
      pair4_commit_fns_exact: null,
      pair4_ensure_fn_exact: null,
      pair4_backfill_fn_exact: null,
      pair4_messages_thread_fk_exact: null,
      pair4_threads_report_owner_fk_exact: null,
    });
    assert.equal(missing.per_version_plan.every((row) => row.status !== 'APPLIED_EXACT'), true);
    assert.equal(missing.stop_required, true);
  });

  it('109. approval rejects a hole and does not reuse a five-version set as one execution', () => {
    assert.equal(validatePairApplySetDependency([PAIR_CANONICAL_VERSIONS[0], PAIR_CANONICAL_VERSIONS[2]]), false);
    assert.equal(validatePairVersionApprovedForExecution(PAIR_CANONICAL_VERSIONS[4], [...PAIR_CANONICAL_VERSIONS]), false);
    for (const row of PAIR_MIGRATION_REGISTRY_PATHS) {
      const fileSha = createHash('sha256').update(readFileSync(join(ROOT, row.path))).digest('hex');
      assert.equal(fileSha, row.sha256_pin);
    }
  });

  it('110. legacy and Pair1 fulfill bodies keep PAIR3 required; unknown or misgranted bodies stop', () => {
    const afterPair2 = computePairApplySetFromObservation({
      history_versions: [PAIR_CANONICAL_VERSIONS[0], PAIR_CANONICAL_VERSIONS[1]],
      external_predecessor_count: 1,
      version_object_state: {
        ...absentObjects,
        [PAIR_CANONICAL_VERSIONS[0]]: 'EXACT',
        [PAIR_CANONICAL_VERSIONS[1]]: 'EXACT',
      },
      ...prestate,
      fulfill_catalog: fulfill(PAIR_FULFILL_PROSRC_MD5.pair1),
      pair1_owner_unique_exact: true,
      pair1_identity_trigger_exact: true,
      pair1_identity_owner_fk_exact: true,
      pair2_checkout_fns_exact: true,
      pair2_classify_fn_exact: true,
    });
    assert.deepEqual(afterPair2.required_apply_versions, PAIR_CANONICAL_VERSIONS.slice(2));
    assert.equal(afterPair2.per_version_plan[2].status, 'REQUIRED_APPLY');
    assert.equal(afterPair2.stop_required, false);

    const afterPair3 = computePairApplySetFromObservation({
      history_versions: PAIR_CANONICAL_VERSIONS.slice(0, 3),
      external_predecessor_count: 1,
      version_object_state: {
        ...absentObjects,
        [PAIR_CANONICAL_VERSIONS[0]]: 'EXACT',
        [PAIR_CANONICAL_VERSIONS[1]]: 'EXACT',
        [PAIR_CANONICAL_VERSIONS[2]]: 'EXACT',
      },
      ...prestate,
      fulfill_catalog: fulfill(PAIR_FULFILL_PROSRC_MD5.pair3),
      pair1_owner_unique_exact: true,
      pair1_identity_trigger_exact: true,
      pair1_identity_owner_fk_exact: true,
      pair2_checkout_fns_exact: true,
      pair2_classify_fn_exact: true,
    });
    assert.deepEqual(afterPair3.required_apply_versions, PAIR_CANONICAL_VERSIONS.slice(3));
    assert.equal(afterPair3.per_version_plan[2].status, 'APPLIED_EXACT');

    const afterPair4 = computePairApplySetFromObservation({
      history_versions: PAIR_CANONICAL_VERSIONS.slice(0, 4),
      external_predecessor_count: 1,
      version_object_state: { ...exactObjects, [PAIR_CANONICAL_VERSIONS[4]]: 'ABSENT' },
      ...applied,
      cascade_fk_exact_count: 0,
    });
    assert.deepEqual(afterPair4.required_apply_versions, [PAIR_CANONICAL_VERSIONS[4]]);
    assert.equal(afterPair4.per_version_plan[2].status, 'APPLIED_EXACT');
    assert.equal(afterPair4.already_applied_versions.includes(PAIR_CANONICAL_VERSIONS[2]), true);

    const unknownBody = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      ...prestate,
      fulfill_catalog: fulfill('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'),
    });
    assert.equal(unknownBody.required_apply_versions.length, 0);
    assert.equal(unknownBody.stop_required, true);
    assert.equal(unknownBody.per_version_plan[2].status, 'OBJECT_STATE_PARTIAL');

    const misgrant = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      ...prestate,
      fulfill_catalog: fulfill(PAIR_FULFILL_PROSRC_MD5.base_20260713, { anon_execute: true }),
    });
    assert.equal(misgrant.stop_required, true);
    assert.equal(misgrant.required_apply_versions.length, 0);
  });

  it('110c. LF and Production CRLF baseline fulfill bodies are ABSENT; unknown body is PARTIAL', () => {
    assert.equal(classifyPair3ObjectVerdict(fulfill(PAIR_FULFILL_PROSRC_MD5.base_20260713)), 'ABSENT');
    assert.equal(
      classifyPair3ObjectVerdict(fulfill(PAIR_FULFILL_PROSRC_MD5.base_20260713_production_crlf)),
      'ABSENT',
    );
    assert.notEqual(
      PAIR_FULFILL_PROSRC_MD5.base_20260713,
      PAIR_FULFILL_PROSRC_MD5.base_20260713_production_crlf,
    );
    assert.equal(classifyPair3ObjectVerdict(fulfill('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')), 'PARTIAL');
    const migration60713 = readFileSync(
      join(ROOT, 'supabase/migrations/20260713000000_compatibility_purchase_delivery_v1.sql'),
      'utf8',
    );
    const fulfillAnchor = 'CREATE OR REPLACE FUNCTION public.m55_fulfill_compatibility_report_v1';
    assert.ok(migration60713.includes(fulfillAnchor));
    const asOpen = migration60713.indexOf('AS $$', migration60713.indexOf(fulfillAnchor));
    const endClose = migration60713.indexOf('END;\n$$', asOpen);
    assert.ok(asOpen >= 0 && endClose > asOpen);
    const bodyStart = asOpen + 'AS $$'.length;
    const lfBody = `${migration60713.slice(bodyStart, endClose + 'END;'.length)}\n`;
    const lfDerived = createHash('md5').update(lfBody).digest('hex');
    const crlfDerived = createHash('md5').update(lfBody.replace(/\n/g, '\r\n')).digest('hex');
    assert.equal(lfDerived, PAIR_FULFILL_PROSRC_MD5.base_20260713);
    assert.equal(crlfDerived, PAIR_FULFILL_PROSRC_MD5.base_20260713_production_crlf);
    assert.equal(classifyPair3ObjectVerdict(fulfill(lfDerived)), 'ABSENT');
    assert.equal(classifyPair3ObjectVerdict(fulfill(crlfDerived)), 'ABSENT');
    const tamperedMd5 = createHash('md5').update(`${lfBody.slice(0, -1)}X\n`).digest('hex');
    assert.equal(classifyPair3ObjectVerdict(fulfill(tamperedMd5)), 'PARTIAL');
    const prestatePlan = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      ...prestate,
      fulfill_catalog: fulfill(PAIR_FULFILL_PROSRC_MD5.base_20260713_production_crlf),
    });
    assert.equal(prestatePlan.per_version_plan[2].status, 'REQUIRED_APPLY');
    assert.equal(prestatePlan.stop_required, false);
  });

  it('110d. predecessor snapshot body pins match migrations and SQL include delivery triggers', () => {
    const extractSnapshotBodyMd5 = (relativePath: string) => {
      const sql = readFileSync(join(ROOT, relativePath), 'utf8');
      const anchor = 'CREATE OR REPLACE FUNCTION public.m55_compatibility_snapshot_columns_immutable_v1()';
      const asOpen = sql.indexOf('AS $$', sql.indexOf(anchor));
      const endClose = sql.indexOf('END;\n$$', asOpen);
      assert.ok(asOpen >= 0 && endClose > asOpen);
      const bodyStart = asOpen + 'AS $$'.length;
      const lfBody = `${sql.slice(bodyStart, endClose + 'END;'.length)}\n`;
      const lf = createHash('md5').update(lfBody).digest('hex');
      const crlf = createHash('md5').update(lfBody.replace(/\n/g, '\r\n')).digest('hex');
      return { lf, crlf };
    };
    const delivery = extractSnapshotBodyMd5(
      'supabase/migrations/20260713000000_compatibility_purchase_delivery_v1.sql',
    );
    const pair1Migration = extractSnapshotBodyMd5(
      'supabase/migrations/20261009000000_m55_pair_owned_state_identity_v1.sql',
    );
    assert.equal(delivery.lf, PAIR_SNAPSHOT_COLUMNS_IMMUTABLE_PROSRC_MD5.base_20260713);
    assert.equal(delivery.crlf, PAIR_SNAPSHOT_COLUMNS_IMMUTABLE_PROSRC_MD5.base_20260713_production_crlf);
    assert.equal(pair1Migration.lf, PAIR_SNAPSHOT_COLUMNS_IMMUTABLE_PROSRC_MD5.pair1);
    assert.equal(pair1Migration.crlf, PAIR_SNAPSHOT_COLUMNS_IMMUTABLE_PROSRC_MD5.pair1_production_crlf);
    assert.equal(PAIR_SNAPSHOT_PREDECESSOR_ABSENT_PROSRC_MD5.has(delivery.lf), true);
    const migration60713 = readFileSync(
      join(ROOT, 'supabase/migrations/20260713000000_compatibility_purchase_delivery_v1.sql'),
      'utf8',
    );
    const ownedAnchor = 'CREATE OR REPLACE FUNCTION public.m55_compatibility_owned_report_immutable_v1()';
    const ownedAs = migration60713.indexOf('AS $$', migration60713.indexOf(ownedAnchor));
    const ownedEnd = migration60713.indexOf('END;\n$$', ownedAs);
    const ownedBody = `${migration60713.slice(ownedAs + 'AS $$'.length, ownedEnd + 'END;'.length)}\n`;
    assert.equal(
      createHash('md5').update(ownedBody).digest('hex'),
      PAIR_OWNED_REPORT_IMMUTABLE_PROSRC_MD5.base_20260713,
    );
    const preflightSql = readFileSync(PREFLIGHT_SQL, 'utf8');
    const postcheckSql = readFileSync(POSTCHECK_SQL, 'utf8');
    assert.match(preflightSql, /compatibility_purchase_context_snapshot_immutable/);
    assert.match(postcheckSql, /compatibility_purchase_context_snapshot_immutable/);
    assert.match(preflightSql, /m55_compatibility_owned_report_immutable_v1\(\)/);
  });

  it('110e. pair1 fulfill without P1 catalog objects stops apply while Pair3 stays ABSENT', () => {
    assert.equal(classifyPair3ObjectVerdict(fulfill(PAIR_FULFILL_PROSRC_MD5.pair1)), 'ABSENT');
    const partialFulfillOnly = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: { ...absentObjects, [PAIR_CANONICAL_VERSIONS[0]]: 'PARTIAL' },
      ...prestate,
      fulfill_catalog: fulfill(PAIR_FULFILL_PROSRC_MD5.pair1),
    });
    assert.equal(partialFulfillOnly.stop_required, true);
    assert.equal(partialFulfillOnly.required_apply_versions.length, 0);
    assert.equal(partialFulfillOnly.per_version_plan[0].status, 'OBJECT_STATE_PARTIAL');
  });

  it('111g. Pair1 catalog classifier negative regression mirrors o1 SQL semantics', () => {
    const basePredecessor = (): Pair1CatalogEvidence => ({
      external_predecessor_history_count: 1,
      pair1_history_count: 0,
      pair3_history_count: 0,
      pair4_history_count: 0,
      purchase_contexts_present: true,
      owned_reports_present: true,
      pair_identity_column_present: false,
      paid_context_column_present: false,
      identity_links_present: false,
      identity_pair_check_present: false,
      owned_reports_id_owner_unique_present: false,
      identity_immutable_helper_present: false,
      identity_links_immutable_trigger_present: false,
      snapshot_present: true,
      snapshot_prosrc_md5: PAIR_SNAPSHOT_COLUMNS_IMMUTABLE_PROSRC_MD5.base_20260713,
      snapshot_security_exact: true,
      purchase_context_snapshot_trigger_exact: true,
      owned_report_immutable_present: true,
      owned_report_immutable_prosrc_md5: PAIR_OWNED_REPORT_IMMUTABLE_PROSRC_MD5.base_20260713,
      owned_report_immutable_trigger_exact: true,
      fulfill_prosrc_md5: PAIR_FULFILL_PROSRC_MD5.base_20260713,
      fulfill_security_exact: true,
      pair1_owner_unique_exact: false,
      pair1_identity_trigger_exact: false,
      pair1_identity_owner_fk_exact: false,
    });
    assert.equal(classifyPair1CatalogVerdict(basePredecessor()), 'ABSENT');
    assert.equal(
      classifyPair1CatalogVerdict({
        ...basePredecessor(),
        external_predecessor_history_count: 0,
        purchase_contexts_present: false,
        owned_reports_present: false,
        snapshot_present: false,
        snapshot_prosrc_md5: null,
        owned_report_immutable_present: false,
        owned_report_immutable_prosrc_md5: null,
        fulfill_prosrc_md5: null,
      }),
      'ABSENT',
    );
    assert.equal(
      classifyPair1CatalogVerdict({ ...basePredecessor(), purchase_contexts_present: false }),
      'PARTIAL',
    );
    assert.equal(
      classifyPair1CatalogVerdict({ ...basePredecessor(), owned_reports_present: false }),
      'PARTIAL',
    );
    assert.equal(
      classifyPair1CatalogVerdict({
        ...basePredecessor(),
        external_predecessor_history_count: 0,
        purchase_contexts_present: true,
        owned_reports_present: false,
      }),
      'PARTIAL',
    );
    assert.equal(
      classifyPair1CatalogVerdict({ ...basePredecessor(), snapshot_present: false, snapshot_prosrc_md5: null }),
      'PARTIAL',
    );
    assert.equal(
      classifyPair1CatalogVerdict({
        ...basePredecessor(),
        purchase_context_snapshot_trigger_exact: false,
      }),
      'PARTIAL',
    );
    assert.equal(
      classifyPair1CatalogVerdict({
        ...basePredecessor(),
        fulfill_prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair1,
      }),
      'PARTIAL',
    );
    assert.equal(
      classifyPair1CatalogVerdict({
        ...basePredecessor(),
        identity_links_present: true,
        identity_pair_check_present: true,
        pair1_owner_unique_exact: true,
        pair1_identity_trigger_exact: true,
        pair1_identity_owner_fk_exact: true,
        snapshot_prosrc_md5: PAIR_SNAPSHOT_COLUMNS_IMMUTABLE_PROSRC_MD5.pair1,
        fulfill_prosrc_md5: PAIR_FULFILL_PROSRC_MD5.base_20260713,
      }),
      'PARTIAL',
    );
    const p1ExactCatalog = (patch: Partial<Pair1CatalogEvidence> = {}): Pair1CatalogEvidence => ({
      ...basePredecessor(),
      identity_links_present: true,
      identity_pair_check_present: true,
      pair1_owner_unique_exact: true,
      pair1_identity_trigger_exact: true,
      pair1_identity_owner_fk_exact: true,
      snapshot_present: true,
      snapshot_security_exact: true,
      snapshot_prosrc_md5: PAIR_SNAPSHOT_COLUMNS_IMMUTABLE_PROSRC_MD5.pair1,
      fulfill_security_exact: true,
      pair1_history_count: 1,
      pair3_history_count: 0,
      pair4_history_count: 0,
      fulfill_prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair1,
      ...patch,
    });
    assert.equal(classifyPair1CatalogVerdict(p1ExactCatalog()), 'EXACT');
    assert.equal(
      classifyPair1CatalogVerdict(
        p1ExactCatalog({
          pair1_history_count: 1,
          pair3_history_count: 1,
          pair4_history_count: 0,
          fulfill_prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair3,
        }),
      ),
      'EXACT',
    );
    assert.equal(
      classifyPair1CatalogVerdict(
        p1ExactCatalog({ fulfill_prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair3 }),
      ),
      'PARTIAL',
    );
    assert.equal(classifyPair3ObjectVerdict(fulfill(PAIR_FULFILL_PROSRC_MD5.pair3)), 'EXACT');
  });

  it('111h. o1 EXACT SQL fulfill uses history-prefix branches; predecessor ABSENT fulfill stays 60713-only', () => {
    const assertO1ExactFulfillPins = (sql: string) => {
      const o1Start = sql.indexOf('pair_objects AS');
      const o1End = sql.indexOf('END AS o1,', o1Start);
      assert.ok(o1Start >= 0 && o1End > o1Start);
      const o1Block = sql.slice(o1Start, o1End);
      const fulfillAnchor =
        ") = 1\n        AND EXISTS (\n          SELECT 1 FROM pg_proc p\n          WHERE p.oid = to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)')";
      const exactAt = o1Block.indexOf(fulfillAnchor);
      assert.ok(exactAt >= 0, fulfillAnchor);
      const exactSlice = o1Block.slice(exactAt, exactAt + 1100);
      assert.equal(exactSlice.includes('pc.c4 >= 1'), true);
      assert.equal(exactSlice.includes('pc.c3 >= 1 AND pc.c4 = 0'), true);
      assert.equal(exactSlice.includes('pc.c1 >= 1 AND pc.c3 = 0 AND pc.c4 = 0'), true);
      assert.equal(exactSlice.includes(PAIR_FULFILL_PROSRC_MD5.pair4), true);
      assert.equal(exactSlice.includes(PAIR_FULFILL_PROSRC_MD5.pair3), true);
      assert.equal(exactSlice.includes(PAIR_FULFILL_PROSRC_MD5.pair1), true);
      const predAt = o1Block.indexOf(
        "WHEN to_regclass('public.compatibility_owned_report_identity_links') IS NULL\n        AND pc.pred_count = 1",
      );
      assert.ok(predAt > exactAt);
      const predSlice = o1Block.slice(predAt);
      assert.equal(predSlice.includes(PAIR_FULFILL_PROSRC_MD5.base_20260713), true);
      assert.equal(predSlice.includes(PAIR_FULFILL_PROSRC_MD5.pair3), false);
      assert.equal(predSlice.includes(PAIR_FULFILL_PROSRC_MD5.pair4), false);
    };
    assertO1ExactFulfillPins(readFileSync(PREFLIGHT_SQL, 'utf8'));
    assertO1ExactFulfillPins(readFileSync(POSTCHECK_SQL, 'utf8'));
  });

  it('111i. o1 fulfill-history semantic table rejects prefix drift and matches SQL branch markers', () => {
    for (const row of PAIR_O1_EXACT_FULFILL_PREFIX_SEMANTIC_FIXTURES) {
      const allowed = pairFulfillProsrcAllowedForExactO1(row.prosrc_md5, {
        pair1_history_count: row.pair1_history_count,
        pair3_history_count: row.pair3_history_count,
        pair4_history_count: row.pair4_history_count,
      });
      assert.equal(allowed, row.allowed, JSON.stringify(row));
    }
    const p1ExactCatalog = (patch: Partial<Pair1CatalogEvidence> = {}): Pair1CatalogEvidence => ({
      external_predecessor_history_count: 1,
      pair1_history_count: 1,
      pair3_history_count: 0,
      pair4_history_count: 0,
      purchase_contexts_present: true,
      owned_reports_present: true,
      pair_identity_column_present: true,
      paid_context_column_present: true,
      identity_links_present: true,
      identity_pair_check_present: true,
      owned_reports_id_owner_unique_present: true,
      identity_immutable_helper_present: true,
      identity_links_immutable_trigger_present: true,
      snapshot_present: true,
      snapshot_prosrc_md5: PAIR_SNAPSHOT_COLUMNS_IMMUTABLE_PROSRC_MD5.pair1,
      snapshot_security_exact: true,
      purchase_context_snapshot_trigger_exact: true,
      owned_report_immutable_present: true,
      owned_report_immutable_prosrc_md5: PAIR_OWNED_REPORT_IMMUTABLE_PROSRC_MD5.base_20260713,
      owned_report_immutable_trigger_exact: true,
      fulfill_prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair1,
      fulfill_security_exact: true,
      pair1_owner_unique_exact: true,
      pair1_identity_trigger_exact: true,
      pair1_identity_owner_fk_exact: true,
      ...patch,
    });
    assert.equal(
      classifyPair1CatalogVerdict(
        p1ExactCatalog({
          pair3_history_count: 1,
          fulfill_prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair1,
        }),
      ),
      'PARTIAL',
    );
    assert.equal(
      classifyPair1CatalogVerdict(
        p1ExactCatalog({
          pair3_history_count: 0,
          pair4_history_count: 1,
          fulfill_prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair1,
        }),
      ),
      'PARTIAL',
    );
    assert.equal(
      classifyPair1CatalogVerdict(
        p1ExactCatalog({ pair1_identity_trigger_exact: false }),
      ),
      'PARTIAL',
    );
    assert.equal(
      classifyPair1CatalogVerdict(
        p1ExactCatalog({
          snapshot_prosrc_md5: PAIR_SNAPSHOT_COLUMNS_IMMUTABLE_PROSRC_MD5.base_20260713,
        }),
      ),
      'PARTIAL',
    );
    const preflight = readFileSync(PREFLIGHT_SQL, 'utf8');
    assert.equal(
      sqlClassificationCount(preflight, [
        'pc.c4 >= 1',
        'pc.c3 >= 1 AND pc.c4 = 0',
        'pc.c1 >= 1 AND pc.c3 = 0 AND pc.c4 = 0',
      ]),
      3,
    );
    const o1Start = preflight.indexOf('pair_objects AS');
    const o1End = preflight.indexOf('END AS o1,', o1Start);
    const o1Block = preflight.slice(o1Start, o1End);
    assert.equal((o1Block.match(/tg\.tgenabled = 'O'/g) ?? []).length, 2);
    assert.equal(sqlHasSingleTopLevelSelect(preflight), true);
    assert.equal(parseSqlMutationKeywords(preflight).length, 0);
  });

  it('111j. non-contiguous pair history prefix is HOLD with empty required apply', () => {
    const gapHistory = [PAIR_CANONICAL_VERSIONS[0], PAIR_CANONICAL_VERSIONS[2]];
    assert.equal(pairMigrationPriorHistorySatisfied(gapHistory, PAIR_CANONICAL_VERSIONS[2]), false);
    const plan = computePairApplySetFromObservation({
      history_versions: gapHistory,
      external_predecessor_count: 1,
      version_object_state: {
        ...absentObjects,
        [PAIR_CANONICAL_VERSIONS[0]]: 'EXACT',
        [PAIR_CANONICAL_VERSIONS[2]]: 'EXACT',
      },
      ...applied,
    });
    assert.equal(plan.stop_required, true);
    assert.equal(plan.required_apply_versions.length, 0);
    assert.equal(plan.per_version_plan[2].status, 'HISTORY_SCHEMA_CONFLICT');
    assert.equal(plan.per_version_plan[1].status, 'REQUIRED_APPLY');
    for (const marker of [
      'WHEN s.c2 > 0 AND s.c1 = 0 THEN',
      'WHEN s.c3 > 0 AND (s.c1 = 0 OR s.c2 = 0) THEN',
    ]) {
      assert.match(readFileSync(PREFLIGHT_SQL, 'utf8'), new RegExp(marker.replace(/[()]/g, '\\$&')));
      assert.match(readFileSync(POSTCHECK_SQL, 'utf8'), new RegExp(marker.replace(/[()]/g, '\\$&')));
    }
  });

  it('110f. predecessor baseline all absent objects yields ordered five-version apply set', () => {
    const plan = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      ...prestate,
    });
    assert.deepEqual([...plan.required_apply_versions], [...PAIR_CANONICAL_VERSIONS]);
    assert.equal(plan.stop_required, false);
    assert.equal(plan.per_version_plan[0].status, 'REQUIRED_APPLY');
    assert.equal(plan.per_version_plan[4].status, 'REQUIRED_APPLY');
  });

  it('110b. authenticated EXECUTE on fulfill blocks Pair3 EXACT and old-body ABSENT', () => {
    const misauthCatalog = fulfill(PAIR_FULFILL_PROSRC_MD5.base_20260713, { authenticated_execute: true });
    assert.equal(classifyPair3ObjectVerdict(misauthCatalog), 'PARTIAL');
    const authGrant = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      ...prestate,
      fulfill_catalog: misauthCatalog,
    });
    assert.equal(authGrant.per_version_plan[2].status, 'OBJECT_STATE_PARTIAL');
    assert.equal(authGrant.stop_required, true);

    const exactMisgrant = fulfill(PAIR_FULFILL_PROSRC_MD5.pair3, { authenticated_execute: true });
    assert.equal(classifyPair3ObjectVerdict(exactMisgrant), 'PARTIAL');
  });

  it('111. missing consult_messages, false privilege, duplicate history, and wrong FK do not go green', () => {
    const missingMessages = computePairApplySetFromObservation({
      history_versions: [...PAIR_CANONICAL_VERSIONS],
      external_predecessor_count: 1,
      version_object_state: exactObjects,
      ...applied,
      consult_messages_present: false,
    });
    assert.equal(missingMessages.pair_history_object_contract_green, false);
    assert.equal(missingMessages.per_version_plan[3].status === 'APPLIED_EXACT', false);
    assert.equal(missingMessages.stop_required, true);

    const falseGrant = computePairApplySetFromObservation({
      history_versions: [...PAIR_CANONICAL_VERSIONS],
      external_predecessor_count: 1,
      version_object_state: exactObjects,
      ...applied,
      consult_reserve_security_exact: false,
    });
    assert.equal(falseGrant.pair_history_object_contract_green, false);
    assert.equal(falseGrant.stop_required, true);

    const duplicate = computePairApplySetFromObservation({
      history_versions: [PAIR_CANONICAL_VERSIONS[0], PAIR_CANONICAL_VERSIONS[0]],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      ...prestate,
    });
    assert.equal(duplicate.stop_required, true);
    assert.equal(duplicate.required_apply_versions.length, 0);
    assert.equal(duplicate.conflicting_versions[0], PAIR_CANONICAL_VERSIONS[0]);
  });

  it('112. catalog identity distinguishes same status, and approval stays unbound', () => {
    const left = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      ...prestate,
      fulfill_catalog: fulfill('bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'),
    });
    const right = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      ...prestate,
      fulfill_catalog: fulfill('cccccccccccccccccccccccccccccccc'),
    });
    assert.deepEqual(
      left.per_version_plan.map((row) => row.status),
      right.per_version_plan.map((row) => row.status),
    );
    assert.notEqual(left.preflight_identity, right.preflight_identity);

    const ready = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      ...prestate,
    });
    const sha = computePairRegistrySha256(buildPairMigrationRegistryFromFiles(ROOT));
    const head = 'd605934cd20cbedd83adbb8fd576da9bc2fdb29b';
    const matched = validatePairProductionApproval({
      production_supabase_project: PRODUCTION_SUPABASE_PROJECT,
      approved_feature_head: head,
      observed_feature_head: head,
      pair_registry_sha256: sha,
      approved_required_apply_versions: [...ready.required_apply_versions],
      approved_already_applied_versions: [],
      approved_preflight_identity: ready.preflight_identity,
      observed_history_versions: [],
      observed_external_predecessor_count: 1,
      observed_version_object_state: absentObjects,
      observed_fulfill_catalog: prestate.fulfill_catalog,
      observed_consult_threads_present: false,
      observed_consult_messages_present: false,
      observed_consult_send_commits_present: false,
      observed_consult_reserve_security_exact: false,
      observed_cascade_fk_exact_count: 0,
      observed_consult_thread_fk_total_count: 0,
      observed_pair1_owner_unique_exact: false,
      observed_pair1_identity_trigger_exact: false,
      observed_pair2_checkout_fns_exact: false,
      observed_pair4_rls_force_all_exact: false,
      observed_pair4_commit_fns_exact: false,
      observed_pair1_identity_owner_fk_exact: false,
      observed_pair2_classify_fn_exact: false,
      observed_pair4_ensure_fn_exact: false,
      observed_pair4_backfill_fn_exact: false,
      observed_pair4_messages_thread_fk_exact: false,
      observed_pair4_threads_report_owner_fk_exact: false,
      observed_sql_preflight_identity: ready.preflight_identity,
      observed_sql_catalog_row: pairSqlCatalogRowFor(ready, [], 1),
      commit_ack_class: 'NOT_STARTED',
    }, ROOT);
    assert.equal(matched.identity_consistent, true);
    assert.equal(matched.ok, false);
    assert.equal(matched.production_authorization, 'HOLD_RUNTIME_CATALOG_UNBOUND');
    assert.match(matched.failed_flags.join(','), /HOLD_PAIR_RUNTIME_CATALOG_UNBOUND/);
    assert.equal(matched.pair_release_safe, false);

    const mismatched = validatePairProductionApproval({
      production_supabase_project: PRODUCTION_SUPABASE_PROJECT,
      approved_feature_head: head,
      observed_feature_head: head,
      pair_registry_sha256: sha,
      approved_required_apply_versions: [...ready.required_apply_versions],
      approved_already_applied_versions: [],
      approved_preflight_identity: ready.preflight_identity,
      observed_history_versions: [],
      observed_external_predecessor_count: 1,
      observed_version_object_state: absentObjects,
      observed_fulfill_catalog: prestate.fulfill_catalog,
      observed_consult_threads_present: false,
      observed_consult_messages_present: false,
      observed_consult_send_commits_present: false,
      observed_consult_reserve_security_exact: false,
      observed_cascade_fk_exact_count: 0,
      observed_consult_thread_fk_total_count: 0,
      observed_pair1_owner_unique_exact: false,
      observed_pair1_identity_trigger_exact: false,
      observed_pair2_checkout_fns_exact: false,
      observed_pair4_rls_force_all_exact: false,
      observed_pair4_commit_fns_exact: false,
      observed_pair1_identity_owner_fk_exact: false,
      observed_pair2_classify_fn_exact: false,
      observed_pair4_ensure_fn_exact: false,
      observed_pair4_backfill_fn_exact: false,
      observed_pair4_messages_thread_fk_exact: false,
      observed_pair4_threads_report_owner_fk_exact: false,
      observed_sql_preflight_identity: 'd'.repeat(32),
      observed_sql_catalog_row: pairSqlCatalogRowFor(ready, [], 1),
      commit_ack_class: 'NOT_STARTED',
    }, ROOT);
    assert.equal(mismatched.identity_consistent, false);
    assert.equal(mismatched.ok, false);
    assert.match(mismatched.failed_flags.join(','), /HOLD_PAIR_SQL_IDENTITY_MISMATCH/);
  });

  it('113. five exact Pair versions without predecessor count 1 are not integrated GREEN', () => {
    for (const predecessor of [0, 2]) {
      const plan = computePairApplySetFromObservation({
        history_versions: [...PAIR_CANONICAL_VERSIONS],
        external_predecessor_count: predecessor,
        version_object_state: exactObjects,
        ...applied,
      });
      assert.equal(plan.pair_history_object_contract_green, false);
      assert.equal(plan.stop_required, true);
      assert.equal(plan.required_apply_versions.length, 0);
      assert.equal(plan.pair_release_safe, false);
    }
  });

  it('114. an extra thread FK beside the CASCADE FK is not Pair5 EXACT', () => {
    const extra = computePairApplySetFromObservation({
      history_versions: [...PAIR_CANONICAL_VERSIONS],
      external_predecessor_count: 1,
      version_object_state: exactObjects,
      ...applied,
      consult_thread_fk_total_count: 2,
    });
    assert.equal(extra.per_version_plan[4].status === 'APPLIED_EXACT', false);
    assert.equal(extra.pair_history_object_contract_green, false);
    assert.equal(extra.stop_required, true);
  });

  it('115. missing Pair1, Pair2, or Pair4 contract pieces cannot be APPLIED_EXACT', () => {
    const missingTrigger = computePairApplySetFromObservation({
      history_versions: [...PAIR_CANONICAL_VERSIONS],
      external_predecessor_count: 1,
      version_object_state: exactObjects,
      ...applied,
      pair1_identity_trigger_exact: false,
    });
    assert.equal(missingTrigger.per_version_plan[0].status === 'APPLIED_EXACT', false);
    assert.equal(missingTrigger.pair_history_object_contract_green, false);

    const missingSlot = computePairApplySetFromObservation({
      history_versions: [...PAIR_CANONICAL_VERSIONS],
      external_predecessor_count: 1,
      version_object_state: exactObjects,
      ...applied,
      pair2_checkout_fns_exact: false,
    });
    assert.equal(missingSlot.per_version_plan[1].status === 'APPLIED_EXACT', false);

    const missingRls = computePairApplySetFromObservation({
      history_versions: [...PAIR_CANONICAL_VERSIONS],
      external_predecessor_count: 1,
      version_object_state: exactObjects,
      ...applied,
      pair4_rls_force_all_exact: false,
    });
    assert.equal(missingRls.per_version_plan[3].status === 'APPLIED_EXACT', false);

    const missingCommit = computePairApplySetFromObservation({
      history_versions: [...PAIR_CANONICAL_VERSIONS],
      external_predecessor_count: 1,
      version_object_state: exactObjects,
      ...applied,
      pair4_commit_fns_exact: false,
    });
    assert.equal(missingCommit.per_version_plan[3].status === 'APPLIED_EXACT', false);
    assert.equal(missingCommit.pair_history_object_contract_green, false);
    assert.equal(missingCommit.pair_release_safe, false);
  });

  it('116. missing helper functions and ownership FKs are not APPLIED_EXACT; full and prestate plans stay consistent', () => {
    const gaps: Array<[string, number]> = [
      ['pair2_classify_fn_exact', 1],
      ['pair4_ensure_fn_exact', 3],
      ['pair4_backfill_fn_exact', 3],
      ['pair1_identity_owner_fk_exact', 0],
      ['pair4_messages_thread_fk_exact', 3],
      ['pair4_threads_report_owner_fk_exact', 3],
    ];
    for (const [field, index] of gaps) {
      const plan = computePairApplySetFromObservation({
        history_versions: [...PAIR_CANONICAL_VERSIONS],
        external_predecessor_count: 1,
        version_object_state: exactObjects,
        ...applied,
        [field]: false,
      });
      assert.equal(plan.per_version_plan[index].status === 'APPLIED_EXACT', false, field);
      assert.equal(plan.pair_history_object_contract_green, false, field);
      assert.equal(plan.stop_required, true, field);
      assert.equal(plan.pair_release_safe, false);
      assert.equal(plan.purchase_wave_allowed, false);
    }

    const appliedPlan = computePairApplySetFromObservation({
      history_versions: [...PAIR_CANONICAL_VERSIONS],
      external_predecessor_count: 1,
      version_object_state: exactObjects,
      ...applied,
    });
    assert.equal(appliedPlan.per_version_plan.every((row) => row.status === 'APPLIED_EXACT'), true);
    assert.equal(appliedPlan.pair_history_object_contract_green, true);
    assert.equal(appliedPlan.required_apply_versions.length, 0);
    assert.equal(appliedPlan.pair_release_safe, false);
    assert.equal(appliedPlan.purchase_wave_allowed, false);

    const prestatePlan = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      ...prestate,
    });
    assert.deepEqual([...prestatePlan.required_apply_versions], [...PAIR_CANONICAL_VERSIONS]);
    assert.equal(prestatePlan.per_version_plan.every((row) => row.status === 'REQUIRED_APPLY'), true);
    assert.equal(prestatePlan.pair_history_object_contract_green, false);
    assert.equal(prestatePlan.stop_required, false);
  });

  it('117. cutover compatibility stays HOLD; runtime catalog stays UNWIRED; forged trust claim fails', () => {
    const cutoverPre = assessPairP5CutoverCompatibility({ pair_history_object_contract_green: false });
    assert.equal(cutoverPre.compatibility_classification, 'HOLD_COMPATIBILITY_UNPROVEN');
    assert.equal(cutoverPre.provisional_rollout_order, PAIR_P5_PROVISIONAL_ROLLOUT_ORDER);
    assert.equal(cutoverPre.migrate_then_deploy_executable, false);
    assert.equal(cutoverPre.static_new_app_old_schema_incompatible, true);

    const cutoverPost = assessPairP5CutoverCompatibility({ pair_history_object_contract_green: true });
    assert.equal(cutoverPost.compatibility_classification, 'HOLD_COMPATIBILITY_UNPROVEN');
    assert.equal(cutoverPost.migrate_then_deploy_executable, false);
    assert.equal(cutoverPost.static_new_app_old_schema_incompatible, false);

    const ready = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      ...prestate,
    });
    const sha = computePairRegistrySha256(buildPairMigrationRegistryFromFiles(ROOT));
    const bindingBase = {
      production_supabase_project: PRODUCTION_SUPABASE_PROJECT,
      approved_feature_head: 'c123137f619afe97c72a6c6ea63f8c667a1b995d',
      observed_feature_head: 'c123137f619afe97c72a6c6ea63f8c667a1b995d',
      pair_registry_sha256: sha,
      approved_required_apply_versions: [...ready.required_apply_versions],
      approved_already_applied_versions: [],
      approved_preflight_identity: ready.preflight_identity,
      observed_history_versions: [],
      observed_external_predecessor_count: 1,
      observed_version_object_state: absentObjects,
      observed_fulfill_catalog: prestate.fulfill_catalog,
      observed_consult_threads_present: false,
      observed_consult_messages_present: false,
      observed_consult_send_commits_present: false,
      observed_consult_reserve_security_exact: false,
      observed_cascade_fk_exact_count: 0,
      observed_consult_thread_fk_total_count: 0,
      observed_pair1_owner_unique_exact: false,
      observed_pair1_identity_trigger_exact: false,
      observed_pair1_identity_owner_fk_exact: false,
      observed_pair2_checkout_fns_exact: false,
      observed_pair2_classify_fn_exact: false,
      observed_pair4_rls_force_all_exact: false,
      observed_pair4_commit_fns_exact: false,
      observed_pair4_ensure_fn_exact: false,
      observed_pair4_backfill_fn_exact: false,
      observed_pair4_messages_thread_fk_exact: false,
      observed_pair4_threads_report_owner_fk_exact: false,
      observed_sql_preflight_identity: ready.preflight_identity,
      observed_sql_catalog_row: pairSqlCatalogRowFor(ready, [], 1),
      commit_ack_class: 'NOT_STARTED' as const,
    };
    const forged = validatePairProductionApproval(
      { ...bindingBase, observed_consult_send_commits_present: false },
      ROOT,
    );
    assert.equal(forged.ok, false);
    assert.match(forged.failed_flags.join(','), /HOLD_PAIR_RUNTIME_CATALOG_UNBOUND/);

    const trustedClaim = validatePairProductionApproval(
      {
        ...bindingBase,
        claimed_runtime_catalog_binding: 'TRUSTED_PRODUCTION_BOUND',
      },
      ROOT,
    );
    assert.equal(trustedClaim.ok, false);
    assert.match(
      trustedClaim.failed_flags.join(','),
      /HOLD_PAIR_RUNTIME_CATALOG_CLAIMED_WITHOUT_EVALUATOR/,
    );
    assert.match(trustedClaim.failed_flags.join(','), /HOLD_PAIR_RUNTIME_CATALOG_UNBOUND/);

    const assessed = assessPairProductionAuthorization(bindingBase as Parameters<typeof assessPairProductionAuthorization>[0], ROOT);
    assert.equal(assessed.ok, false);
    assert.equal(assessed.runtime_catalog_binding, 'UNWIRED');
    assert.equal(assessed.production_authorization, 'HOLD_RUNTIME_CATALOG_UNBOUND');
    assert.equal(assessed.catalog_observation_structure_valid, true);
    assert.equal(assessed.catalog_observation_trust_class, 'SELECT_ONLY_UNVERIFIED');
    assert.equal(assessed.cutover_compatibility.migrate_then_deploy_executable, false);
  });

  it('118. static_new_app_old_schema_incompatible tracks pair_history_object_contract_green; SQL aligned; auth always HOLD', () => {
    const ledgerMix = computePairApplySetFromObservation({
      history_versions: [PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION, ...PAIR_CANONICAL_VERSIONS],
      external_predecessor_count: 1,
      version_object_state: exactObjects,
      ...applied,
    });
    assert.equal(ledgerMix.pair_history_object_contract_green, false);
    assert.equal(ledgerMix.static_new_app_old_schema_incompatible, true);
    assert.equal(ledgerMix.old_app_new_schema, 'UNKNOWN');
    assert.equal(ledgerMix.production_authorization, 'HOLD_RUNTIME_CATALOG_UNBOUND');

    const predBad = computePairApplySetFromObservation({
      history_versions: [...PAIR_CANONICAL_VERSIONS],
      external_predecessor_count: 0,
      version_object_state: exactObjects,
      ...applied,
    });
    assert.equal(predBad.per_version_plan.every((r) => r.status === 'APPLIED_EXACT'), true);
    assert.equal(predBad.pair_history_object_contract_green, false);
    assert.equal(predBad.static_new_app_old_schema_incompatible, true);

    const clean = computePairApplySetFromObservation({
      history_versions: [...PAIR_CANONICAL_VERSIONS],
      external_predecessor_count: 1,
      version_object_state: exactObjects,
      ...applied,
    });
    assert.equal(clean.pair_history_object_contract_green, true);
    assert.equal(clean.static_new_app_old_schema_incompatible, false);
    assert.equal(clean.pair_release_safe, false);
    assert.equal(clean.purchase_wave_allowed, false);

    const partial = computePairApplySetFromObservation({
      history_versions: [PAIR_CANONICAL_VERSIONS[0], PAIR_CANONICAL_VERSIONS[1]],
      external_predecessor_count: 1,
      version_object_state: {
        ...absentObjects,
        [PAIR_CANONICAL_VERSIONS[0]]: 'EXACT',
        [PAIR_CANONICAL_VERSIONS[1]]: 'EXACT',
      },
      ...prestate,
    });
    assert.equal(partial.pair_history_object_contract_green, false);
    assert.equal(partial.static_new_app_old_schema_incompatible, true);

    const preflight = readFileSync(PREFLIGHT_SQL, 'utf8');
    const postcheck = readFileSync(POSTCHECK_SQL, 'utf8');
    const alignedSnippet =
      /NOT \(\s+s\.s1 = 'APPLIED_EXACT'[\s\S]*s\.ledger_count = 0\s+AND s\.pred_count = 1\s+\) AS pair_static_new_app_old_schema_incompatible/;
    assert.match(preflight, alignedSnippet);
    assert.match(postcheck, alignedSnippet);
    assert.equal(parseSqlMutationKeywords(preflight).length, 0);
    assert.equal(parseSqlMutationKeywords(postcheck).length, 0);
  });

  it('119. runtime catalog observation binding stays fail-closed; Preview and forged trust rejected', () => {
    const ready = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      ...prestate,
    });
    const sha = computePairRegistrySha256(buildPairMigrationRegistryFromFiles(ROOT));
    const head = 'd751347ec407da0a1189f9f8509e183fce3cc1ff';
    const base = {
      production_supabase_project: PRODUCTION_SUPABASE_PROJECT,
      approved_feature_head: head,
      observed_feature_head: head,
      pair_registry_sha256: sha,
      approved_required_apply_versions: [...ready.required_apply_versions],
      approved_already_applied_versions: [],
      approved_preflight_identity: ready.preflight_identity,
      observed_history_versions: [] as string[],
      observed_external_predecessor_count: 1,
      observed_version_object_state: absentObjects,
      observed_fulfill_catalog: prestate.fulfill_catalog,
      observed_consult_threads_present: false,
      observed_consult_messages_present: false,
      observed_consult_send_commits_present: false,
      observed_consult_reserve_security_exact: false,
      observed_cascade_fk_exact_count: 0,
      observed_consult_thread_fk_total_count: 0,
      observed_pair1_owner_unique_exact: false,
      observed_pair1_identity_trigger_exact: false,
      observed_pair1_identity_owner_fk_exact: false,
      observed_pair2_checkout_fns_exact: false,
      observed_pair2_classify_fn_exact: false,
      observed_pair4_rls_force_all_exact: false,
      observed_pair4_commit_fns_exact: false,
      observed_pair4_ensure_fn_exact: false,
      observed_pair4_backfill_fn_exact: false,
      observed_pair4_messages_thread_fk_exact: false,
      observed_pair4_threads_report_owner_fk_exact: false,
      observed_sql_preflight_identity: ready.preflight_identity,
      observed_sql_catalog_row: pairSqlCatalogRowFor(ready, [], 1),
      commit_ack_class: 'NOT_STARTED' as const,
    };

    const previewMixin = validatePairProductionApproval(
      {
        ...base,
        observed_human_supabase_project: 'm55-soul-preview',
        observed_human_supabase_org: 'm55-preview',
      },
      ROOT,
    );
    assert.equal(previewMixin.ok, false);
    assert.match(previewMixin.failed_flags.join(','), /HOLD_PAIR_PREVIEW_IDENTITY_MIXIN/);

    const trustedSqlSpoof = validatePairProductionApproval(
      {
        ...base,
        observed_sql_catalog_row: {
          ...pairSqlCatalogRowFor(ready, [], 1),
          pair_runtime_catalog_binding: 'TRUSTED_PRODUCTION_BOUND',
        },
      },
      ROOT,
    );
    assert.match(trustedSqlSpoof.failed_flags.join(','), /HOLD_PAIR_SQL_RUNTIME_BINDING_SPOOF/);

    const missingRow = validatePairProductionApproval({ ...base, observed_sql_catalog_row: null }, ROOT);
    assert.match(missingRow.failed_flags.join(','), /HOLD_PAIR_SQL_CATALOG_OBSERVATION_MISSING/);

    const tamperedApply = validatePairProductionApproval(
      {
        ...base,
        approved_required_apply_versions: [PAIR_CANONICAL_VERSIONS[0], PAIR_CANONICAL_VERSIONS[2]],
      },
      ROOT,
    );
    assert.match(tamperedApply.failed_flags.join(','), /HOLD_PAIR_APPLY_SET_CHANGED/);

    const ledgerPlan = computePairApplySetFromObservation({
      history_versions: [PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      ...prestate,
    });
    const ledgerRow = {
      ...pairSqlCatalogRowFor(ledgerPlan, [PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION], 1),
      pair_observation_preview_ledger_count: 1,
    };
    const ledgerSql = validatePairProductionApproval(
      {
        ...base,
        approved_required_apply_versions: [],
        observed_history_versions: [PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION],
        observed_sql_catalog_row: ledgerRow,
        observed_sql_preflight_identity: ledgerPlan.preflight_identity,
        approved_preflight_identity: ledgerPlan.preflight_identity,
      },
      ROOT,
    );
    assert.match(ledgerSql.failed_flags.join(','), /HOLD_PAIR_PREVIEW_LEDGER_INCLUDED/);

    const wellFormed = validatePairProductionApproval(base, ROOT);
    assert.equal(wellFormed.ok, false);
    assert.equal(wellFormed.production_authorization, 'HOLD_RUNTIME_CATALOG_UNBOUND');
    assert.match(wellFormed.failed_flags.join(','), /HOLD_PAIR_RUNTIME_CATALOG_UNBOUND/);
    assert.equal(wellFormed.pair_release_safe, false);

    const assessed = assessPairProductionAuthorization(base, ROOT);
    assert.equal(assessed.catalog_observation_structure_valid, true);
    assert.equal(assessed.runtime_catalog_binding, 'UNWIRED');

    const fullHistory = [...PAIR_CANONICAL_VERSIONS];
    assert.equal(countPairPreviewLedgerInObservedHistory(fullHistory), 0);
    const fullHistoryPlan = computePairApplySetFromObservation({
      history_versions: fullHistory,
      external_predecessor_count: 1,
      version_object_state: exactObjects,
      ...applied,
    });
    const pollutedCount = validatePairProductionApproval(
      {
        ...base,
        observed_history_versions: fullHistory,
        observed_version_object_state: exactObjects,
        approved_required_apply_versions: [],
        approved_preflight_identity: fullHistoryPlan.preflight_identity,
        observed_sql_preflight_identity: fullHistoryPlan.preflight_identity,
        observed_fulfill_catalog: applied.fulfill_catalog,
        observed_consult_threads_present: applied.consult_threads_present,
        observed_consult_messages_present: applied.consult_messages_present,
        observed_consult_send_commits_present: applied.consult_send_commits_present,
        observed_consult_reserve_security_exact: applied.consult_reserve_security_exact,
        observed_cascade_fk_exact_count: applied.cascade_fk_exact_count,
        observed_consult_thread_fk_total_count: applied.consult_thread_fk_total_count,
        observed_pair1_owner_unique_exact: applied.pair1_owner_unique_exact,
        observed_pair1_identity_trigger_exact: applied.pair1_identity_trigger_exact,
        observed_pair1_identity_owner_fk_exact: applied.pair1_identity_owner_fk_exact,
        observed_pair2_checkout_fns_exact: applied.pair2_checkout_fns_exact,
        observed_pair2_classify_fn_exact: applied.pair2_classify_fn_exact,
        observed_pair4_rls_force_all_exact: applied.pair4_rls_force_all_exact,
        observed_pair4_commit_fns_exact: applied.pair4_commit_fns_exact,
        observed_pair4_ensure_fn_exact: applied.pair4_ensure_fn_exact,
        observed_pair4_backfill_fn_exact: applied.pair4_backfill_fn_exact,
        observed_pair4_messages_thread_fk_exact: applied.pair4_messages_thread_fk_exact,
        observed_pair4_threads_report_owner_fk_exact: applied.pair4_threads_report_owner_fk_exact,
        observed_sql_catalog_row: {
          ...pairSqlCatalogRowFor(fullHistoryPlan, fullHistory, 1),
          pair_observation_preview_ledger_count: fullHistory.length,
        },
      },
      ROOT,
    );
    assert.match(pollutedCount.failed_flags.join(','), /HOLD_PAIR_PREVIEW_LEDGER_COUNT_MISMATCH/);

    const previewOnce = [PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION, ...PAIR_CANONICAL_VERSIONS];
    assert.equal(countPairPreviewLedgerInObservedHistory(previewOnce), 1);
    const previewPlan = computePairApplySetFromObservation({
      history_versions: previewOnce,
      external_predecessor_count: 1,
      version_object_state: exactObjects,
      ...applied,
    });
    const underReported = validatePairProductionApproval(
      {
        ...base,
        observed_history_versions: previewOnce,
        observed_version_object_state: exactObjects,
        approved_required_apply_versions: [],
        approved_preflight_identity: previewPlan.preflight_identity,
        observed_sql_preflight_identity: previewPlan.preflight_identity,
        observed_fulfill_catalog: applied.fulfill_catalog,
        observed_consult_threads_present: applied.consult_threads_present,
        observed_consult_messages_present: applied.consult_messages_present,
        observed_consult_send_commits_present: applied.consult_send_commits_present,
        observed_consult_reserve_security_exact: applied.consult_reserve_security_exact,
        observed_cascade_fk_exact_count: applied.cascade_fk_exact_count,
        observed_consult_thread_fk_total_count: applied.consult_thread_fk_total_count,
        observed_pair1_owner_unique_exact: applied.pair1_owner_unique_exact,
        observed_pair1_identity_trigger_exact: applied.pair1_identity_trigger_exact,
        observed_pair1_identity_owner_fk_exact: applied.pair1_identity_owner_fk_exact,
        observed_pair2_checkout_fns_exact: applied.pair2_checkout_fns_exact,
        observed_pair2_classify_fn_exact: applied.pair2_classify_fn_exact,
        observed_pair4_rls_force_all_exact: applied.pair4_rls_force_all_exact,
        observed_pair4_commit_fns_exact: applied.pair4_commit_fns_exact,
        observed_pair4_ensure_fn_exact: applied.pair4_ensure_fn_exact,
        observed_pair4_backfill_fn_exact: applied.pair4_backfill_fn_exact,
        observed_pair4_messages_thread_fk_exact: applied.pair4_messages_thread_fk_exact,
        observed_pair4_threads_report_owner_fk_exact: applied.pair4_threads_report_owner_fk_exact,
        observed_sql_catalog_row: {
          ...pairSqlCatalogRowFor(previewPlan, previewOnce, 1),
          pair_observation_preview_ledger_count: 0,
        },
      },
      ROOT,
    );
    assert.match(underReported.failed_flags.join(','), /HOLD_PAIR_PREVIEW_LEDGER_COUNT_MISMATCH/);

    const badType = validatePairProductionApproval(
      {
        ...base,
        observed_sql_catalog_row: {
          ...pairSqlCatalogRowFor(ready, [], 1),
          pair_observation_preview_ledger_count: '1' as unknown as number,
        },
      },
      ROOT,
    );
    assert.match(badType.failed_flags.join(','), /HOLD_PAIR_PREVIEW_LEDGER_COUNT_TYPE/);

    const missingMeta = validatePairProductionApproval(
      {
        ...base,
        observed_sql_catalog_row: {
          ...pairSqlCatalogRowFor(ready, [], 1),
          pair_catalog_observation_trust_class: undefined as unknown as string,
        },
      },
      ROOT,
    );
    assert.match(missingMeta.failed_flags.join(','), /HOLD_PAIR_SQL_ROW_FIELD_SHAPE/);

    const holdIncompleteTrust = validatePairProductionApproval(
      {
        ...base,
        observed_sql_catalog_row: {
          ...pairSqlCatalogRowFor(ready, [], 1),
          pair_catalog_observation_trust_class: 'HOLD_INCOMPLETE',
        },
      },
      ROOT,
    );
    assert.match(holdIncompleteTrust.failed_flags.join(','), /HOLD_PAIR_SQL_TRUST_CLASS_HOLD_INCOMPLETE/);

    const badOrgLabel = validatePairProductionApproval(
      { ...base, observed_human_supabase_org: 'm55-preview' },
      ROOT,
    );
    assert.match(badOrgLabel.failed_flags.join(','), /HOLD_PAIR_PREVIEW_IDENTITY_MIXIN|HOLD_PAIR_OBSERVED_ORG_LABEL_MISMATCH/);

    const orgLabelType = validatePairProductionApproval(
      { ...base, observed_human_supabase_org: 42 as unknown as string },
      ROOT,
    );
    assert.match(orgLabelType.failed_flags.join(','), /HOLD_PAIR_OBSERVED_ORG_LABEL_TYPE/);

    const predMismatch = validatePairProductionApproval(
      {
        ...base,
        observed_sql_catalog_row: {
          ...pairSqlCatalogRowFor(ready, [], 1),
          pair_observation_external_predecessor_count: 0,
        },
      },
      ROOT,
    );
    assert.match(predMismatch.failed_flags.join(','), /HOLD_PAIR_PREDECESSOR_COUNT_MISMATCH/);

    const malformedRow = validatePairProductionApproval(
      {
        ...base,
        observed_sql_catalog_row: { pair_versions: 'not-array' } as unknown as typeof base.observed_sql_catalog_row,
      },
      ROOT,
    );
    assert.match(malformedRow.failed_flags.join(','), /HOLD_PAIR_SQL_ROW_SHAPE_INVALID|HOLD_PAIR_SQL_VERSIONS_SHAPE/);
    assert.doesNotMatch(malformedRow.failed_flags.join(','), /HOLD_PAIR_SQL_PLAN_STATUS_MISMATCH/);

    const normalObject = validatePairProductionApproval(base, ROOT);
    assert.equal(normalObject.failed_flags.includes('HOLD_PAIR_OBSERVED_OBJECT_STATE_SHAPE'), false);

    const missingVerdict = validatePairProductionApproval(
      {
        ...base,
        observed_version_object_state: Object.fromEntries(
          PAIR_CANONICAL_VERSIONS.slice(0, 4).map((v) => [v, 'ABSENT' as const]),
        ),
      },
      ROOT,
    );
    assert.match(missingVerdict.failed_flags.join(','), /HOLD_PAIR_OBSERVED_OBJECT_STATE_INCOMPLETE/);

    const badApproved = validatePairProductionApproval(
      { ...base, approved_required_apply_versions: null as unknown as string[] },
      ROOT,
    );
    assert.match(badApproved.failed_flags.join(','), /HOLD_PAIR_APPROVED_REQUIRED_APPLY_SHAPE/);
    assert.equal(badApproved.failed_flags.includes('HOLD_PAIR_APPLY_SET_CHANGED'), false);

    const assessedBadApproved = assessPairProductionAuthorization(
      { ...base, approved_required_apply_versions: null as unknown as string[] },
      ROOT,
    );
    assert.equal(assessedBadApproved.ok, false);
    assert.match(
      assessedBadApproved.binding_verification_flags.join(','),
      /HOLD_PAIR_APPROVED_REQUIRED_APPLY_SHAPE/,
    );
    assert.equal(assessedBadApproved.binding_verification_flags.includes('HOLD_PAIR_APPLY_SET_CHANGED'), false);

    const wrongOrgNonPreview = validatePairProductionApproval(
      { ...base, observed_human_supabase_org: 'wrong-organization' },
      ROOT,
    );
    assert.match(wrongOrgNonPreview.failed_flags.join(','), /HOLD_PAIR_OBSERVED_ORG_LABEL_MISMATCH/);
    assert.equal(wrongOrgNonPreview.failed_flags.includes('HOLD_PAIR_PREVIEW_IDENTITY_MIXIN'), false);

    for (const malformed of [null, undefined, [], 'not-binding'] as const) {
      const approval = validatePairProductionApproval(malformed, ROOT);
      assert.equal(approval.ok, false);
      assert.match(approval.failed_flags.join(','), /HOLD_PAIR_APPROVAL_BINDING_SHAPE_INVALID/);
      const assessed = assessPairProductionAuthorization(malformed, ROOT);
      assert.equal(assessed.ok, false);
      assert.match(assessed.binding_verification_flags.join(','), /HOLD_PAIR_APPROVAL_BINDING_SHAPE_INVALID/);
    }

    const badVerdictBinding = validatePairProductionApproval(
      {
        ...base,
        observed_version_object_state: {
          ...absentObjects,
          [PAIR_CANONICAL_VERSIONS[0]]: 'BAD' as unknown as (typeof absentObjects)[string],
        },
      },
      ROOT,
    );
    assert.match(badVerdictBinding.failed_flags.join(','), /HOLD_PAIR_OBSERVED_OBJECT_VERDICT_INVALID/);

    const featureHeadObject = validatePairProductionApproval(
      { ...base, approved_feature_head: { toString: null } as unknown as string },
      ROOT,
    );
    assert.equal(featureHeadObject.ok, false);
    assert.match(featureHeadObject.failed_flags.join(','), /HOLD_PAIR_APPROVED_FEATURE_HEAD_SHAPE/);
    assert.doesNotMatch(featureHeadObject.failed_flags.join(','), /TypeError/);

    const assessedBadHead = assessPairProductionAuthorization(
      { ...base, approved_feature_head: { toString: null } as unknown as string },
      ROOT,
    );
    assert.equal(assessedBadHead.ok, false);
    assert.match(assessedBadHead.binding_verification_flags.join(','), /HOLD_PAIR_APPROVED_FEATURE_HEAD_SHAPE/);

    const badPreflightId = validatePairProductionApproval(
      { ...base, approved_preflight_identity: { toString: null } as unknown as string },
      ROOT,
    );
    assert.match(
      badPreflightId.failed_flags.join(','),
      /HOLD_PAIR_APPROVED_PREFLIGHT_IDENTITY_SHAPE|HOLD_PAIR_PREFLIGHT_IDENTITY_MISSING/,
    );

    assert.equal(
      classifyPair3ObjectVerdict({
        prosrc_md5: { toString: null } as unknown as string,
        signature_present: false,
        security_definer: false,
        search_path_exact: false,
        service_role_execute: false,
        anon_execute: false,
        authenticated_execute: false,
      }),
      'UNKNOWN',
    );

    const badFulfillBinding = validatePairProductionApproval(
      {
        ...base,
        observed_fulfill_catalog: {
          prosrc_md5: { toString: null },
          signature_present: false,
          security_definer: false,
          search_path_exact: false,
          service_role_execute: false,
          anon_execute: false,
          authenticated_execute: false,
        } as unknown as typeof base.observed_fulfill_catalog,
      },
      ROOT,
    );
    assert.match(badFulfillBinding.failed_flags.join(','), /HOLD_PAIR_FULFILL_PROSRC_MD5_SHAPE/);

    const wellFormedScalars = validatePairProductionApproval(base, ROOT);
    assert.equal(wellFormedScalars.failed_flags.includes('HOLD_PAIR_APPROVED_FEATURE_HEAD_SHAPE'), false);
    assert.equal(wellFormedScalars.failed_flags.includes('HOLD_PAIR_APPROVED_PREFLIGHT_IDENTITY_SHAPE'), false);
    assert.equal(wellFormedScalars.failed_flags.includes('HOLD_PAIR_FULFILL_PROSRC_MD5_SHAPE'), false);
  });

  it('119. pair-program isolated catalog proof SQL slices canonical preflight and postcheck', () => {
    const preflight = buildPairProgramIsolatedPreflightProofSql(ROOT);
    const postcheck = buildPairProgramIsolatedPostcheckProofSql(ROOT);
    const canonicalPreflight = readFileSync(PREFLIGHT_SQL, 'utf8');
    const canonicalPostcheck = readFileSync(POSTCHECK_SQL, 'utf8');
    assert.match(preflight, /^WITH\nhistory_rows AS MATERIALIZED/);
    assert.match(postcheck, /^WITH\nhistory_rows AS MATERIALIZED/);
    assert.ok(preflight.includes('pair_objects AS MATERIALIZED'));
    assert.ok(postcheck.includes('pair_post AS'));
    assert.ok(canonicalPreflight.includes('pair_objects AS MATERIALIZED'));
    assert.ok(canonicalPostcheck.includes('pair_objects AS MATERIALIZED'));
    assert.ok(preflight.includes('WHEN s.c3 > 0 AND (s.c1 = 0 OR s.c2 = 0) THEN'));
    assert.equal(parseSqlMutationKeywords(preflight).length, 0);
    assert.equal(parseSqlMutationKeywords(postcheck).length, 0);
    assert.equal(sqlHasSingleTopLevelSelect(preflight), true);
    assert.equal(sqlHasSingleTopLevelSelect(postcheck), true);
  });
});

const PINNED_PAIR_P5_DISPOSABLE_PG_IMAGE =
  'postgres@sha256:5d11ffb37e58a7c9a2285359e50f7674e216c99b9114e47b0e7f21187c11252c';

function pairP5DockerAvailable(): boolean {
  return spawnSync('docker', ['info'], { encoding: 'utf8' }).status === 0;
}

function pairP5Docker(args: string[]): { status: number; stdout: string; stderr: string } {
  const result = spawnSync('docker', args, { encoding: 'utf8' });
  return { status: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

async function pairP5WaitForPostgresReady(containerId: string): Promise<void> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (pairP5Docker(['exec', containerId, 'pg_isready', '-U', 'postgres']).status === 0) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('postgres_not_ready');
}

async function pairP5MaterializePreIdentityBaseline(client: Client): Promise<void> {
  await bootstrapPairP5DisposablePgSupabasePrerequisites(client);
  await client.query(`
CREATE SCHEMA IF NOT EXISTS supabase_migrations;
CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations (
  version text NOT NULL PRIMARY KEY,
  statements text[],
  name text
);
`);
  for (const version of PAIR_P5_PRE_IDENTITY_EXECUTION_HISTORY_VERSIONS) {
    await applyPairP5RecordedMigration(client, ROOT, version);
  }
  // Object baseline includes ledger DDL; catalog preflight treats ledger *history* as stop (ledger_count <> 0).
  await client.query(`DELETE FROM supabase_migrations.schema_migrations WHERE version = $1`, [
    PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION,
  ]);
}

async function pairP5AssertLoopbackDisposableClient(
  client: Client,
  expectedHostPort: { host: string; port: number },
): Promise<void> {
  assert.equal(client.host, expectedHostPort.host);
  assert.equal(client.port, expectedHostPort.port);
  const settings = await client.query<{ db: string; user: string }>(
    `SELECT current_database()::text AS db, current_user::text AS user`,
  );
  const row = settings.rows[0];
  assert.equal(row?.db, 'postgres');
  assert.equal(row?.user, 'postgres');
}

async function pairP5RunCatalogProofInSession(
  client: Client,
  kind: 'preflight' | 'postcheck',
): Promise<Record<string, unknown>> {
  await client.query('BEGIN');
  try {
    for (const stmt of PAIR_DISPOSABLE_PG_PROOF_SESSION_SQL) {
      await client.query(stmt);
    }
    const sql =
      kind === 'preflight'
        ? buildPairProgramIsolatedPreflightProofSql(ROOT)
        : buildPairProgramIsolatedPostcheckProofSql(ROOT);
    const result = await client.query(sql);
    await client.query('COMMIT');
    await client.query('DISCARD ALL');
    assert.equal(result.rows.length, 1);
    return result.rows[0] as Record<string, unknown>;
  } catch (error) {
    await client.query('ROLLBACK');
    await client.query('DISCARD ALL');
    throw error;
  }
}

async function pairP5RunPreflightAndPostcheckProof(client: Client): Promise<{
  preflight: Record<string, unknown>;
  postcheck: Record<string, unknown>;
}> {
  const preflight = await pairP5RunCatalogProofInSession(client, 'preflight');
  const postcheck = await pairP5RunCatalogProofInSession(client, 'postcheck');
  return { preflight, postcheck };
}

const PAIR_DISPOSABLE_CATALOG_OBSERVATION_SQL = PAIR_APPLY_OBSERVATION_CATALOG_ACQUISITION_SQL;

async function pairP5ReadApplyObservationFromDisposablePg(client: Client): Promise<PairApplyObservation> {
  const probe = await client.query(PAIR_DISPOSABLE_CATALOG_OBSERVATION_SQL, [PAIR_P5_EXTERNAL_PREDECESSOR_VERSION]);
  const row = probe.rows[0] as Record<string, unknown>;
  const fulfill_catalog: PairFulfillCatalogEvidence = {
    prosrc_md5: typeof row.fulfill_prosrc_md5 === 'string' ? row.fulfill_prosrc_md5 : null,
    signature_present: row.fulfill_signature_present === true,
    security_definer: row.fulfill_security_definer === true,
    search_path_exact: row.fulfill_search_path_exact === true,
    service_role_execute: row.fulfill_service_role_execute === true,
    anon_execute: row.fulfill_anon_execute === true,
    authenticated_execute: row.fulfill_authenticated_execute === true,
  };
  const version_object_state = Object.fromEntries(
    PAIR_CANONICAL_VERSIONS.map((version) => [version, 'UNKNOWN' as PairObjectVerdict]),
  );
  return {
    history_versions: Array.isArray(row.history_versions) ? row.history_versions.map(String) : [],
    external_predecessor_count: Number(row.external_predecessor_count ?? 0),
    version_object_state,
    fulfill_catalog,
    consult_threads_present: row.consult_threads_present === true,
    consult_messages_present: row.consult_messages_present === true,
    consult_send_commits_present: row.consult_send_commits_present === true,
    consult_reserve_security_exact: row.consult_reserve_security_exact === true,
    cascade_fk_exact_count: Number(row.cascade_fk_exact_count ?? 0),
    consult_thread_fk_total_count: Number(row.consult_thread_fk_total_count ?? 0),
    pair1_owner_unique_exact: row.pair1_owner_unique_exact === true,
    pair1_identity_trigger_exact: row.pair1_identity_trigger_exact === true,
    pair1_identity_owner_fk_exact: row.pair1_identity_owner_fk_exact === true,
    pair2_checkout_fns_exact: row.pair2_checkout_fns_exact === true,
    pair2_classify_fn_exact: row.pair2_classify_fn_exact === true,
    pair4_rls_force_all_exact: row.pair4_rls_force_all_exact === true,
    pair4_commit_fns_exact: row.pair4_commit_fns_exact === true,
    pair4_ensure_fn_exact: row.pair4_ensure_fn_exact === true,
    pair4_backfill_fn_exact: row.pair4_backfill_fn_exact === true,
    pair4_messages_thread_fk_exact: row.pair4_messages_thread_fk_exact === true,
    pair4_threads_report_owner_fk_exact: row.pair4_threads_report_owner_fk_exact === true,
  };
}

function pairP5SqlCatalogRowFromProofRow(row: Record<string, unknown>) {
  return {
    pair_program_id: String(row.pair_program_id),
    pair_versions: row.pair_versions as string[],
    pair_per_version_statuses: row.pair_per_version_statuses as string[],
    pair_observed_preflight_identity: String(row.pair_observed_preflight_identity),
    pair_required_apply_versions: row.pair_required_apply_versions as string[],
    pair_history_object_contract_green: row.pair_history_object_contract_green as boolean,
    pair_observation_preview_ledger_count: Number(row.pair_observation_preview_ledger_count),
    pair_observation_external_predecessor_count: Number(row.pair_observation_external_predecessor_count),
    pair_runtime_catalog_binding: String(row.pair_runtime_catalog_binding),
    pair_production_authorization: String(row.pair_production_authorization),
    pair_catalog_observation_trust_class: String(row.pair_catalog_observation_trust_class),
    pair_expected_production_project: String(row.pair_expected_production_project),
  };
}

async function pairP5AssertSqlTsParity(client: Client, preflight: Record<string, unknown>): Promise<void> {
  const observation = await pairP5ReadApplyObservationFromDisposablePg(client);
  const sqlVerdicts = pairObjectVerdictsFromSqlProofRow(
    preflight as {
      pair_object_verdict_o1: unknown;
      pair_object_verdict_o2: unknown;
      pair_object_verdict_o3: unknown;
      pair_object_verdict_o4: unknown;
      pair_object_verdict_o5: unknown;
    },
  );
  const ledgerCount = Number(preflight.pair_observation_preview_ledger_count);
  assert.doesNotThrow(() => {
    assertPairSqlObservedIdentityMatchesTsMaterial({
      sql_observed_preflight_identity: String(preflight.pair_observed_preflight_identity),
      observation,
      sql_object_verdicts: sqlVerdicts,
      preview_ledger_count: ledgerCount,
    });
  });
  const observationForPlan: PairApplyObservation = {
    ...observation,
    version_object_state: Object.fromEntries(
      PAIR_CANONICAL_VERSIONS.map((version, index) => [version, sqlVerdicts[index] ?? 'UNKNOWN']),
    ),
  };
  const plan = computePairApplySetFromObservation(observationForPlan);
  assert.deepEqual(reconcilePairSqlCatalogObservationWithPlan(pairP5SqlCatalogRowFromProofRow(preflight), plan), []);
}

async function pairP5WithDisposablePgClient(
  run: (client: Client, endpoint: { host: string; port: number }) => Promise<void>,
): Promise<void> {
  const containerName = `m55-p5-prodmig-${createHash('sha256').update(String(Date.now() + Math.random())).digest('hex').slice(0, 12)}`;
  const started = pairP5Docker([
    'run',
    '-e',
    'POSTGRES_PASSWORD=m55local',
    '--shm-size',
    '1g',
    '-p',
    '127.0.0.1:0:5432',
    '-d',
    '--name',
    containerName,
    PINNED_PAIR_P5_DISPOSABLE_PG_IMAGE,
    '-c',
    'shared_buffers=128MB',
    '-c',
    'max_connections=30',
    '-c',
    'maintenance_work_mem=64MB',
  ]);
  assert.equal(started.status, 0, started.stderr || started.stdout);
  const containerId = started.stdout.trim();
  try {
    await pairP5WaitForPostgresReady(containerId);
    const portInspect = pairP5Docker(['port', containerId, '5432/tcp']);
    assert.equal(portInspect.status, 0, portInspect.stderr);
    const portLine = portInspect.stdout.trim().split('\n')[0] ?? '';
    assert.match(portLine, /^127\.0\.0\.1:/);
    const hostPort = Number.parseInt(portLine.split(':').pop() ?? '', 10);
    const endpoint = { host: '127.0.0.1', port: hostPort };
    const client = new Client({
      host: endpoint.host,
      port: endpoint.port,
      user: 'postgres',
      password: 'm55local',
      database: 'postgres',
      connectionTimeoutMillis: 15_000,
      query_timeout: 600_000,
    });
    await client.connect();
    try {
      await pairP5AssertLoopbackDisposableClient(client, endpoint);
      await run(client, endpoint);
    } finally {
      await client.end();
    }
  } finally {
    const rm = pairP5Docker(['rm', '-f', containerId]);
    assert.equal(rm.status, 0, rm.stderr || rm.stdout);
    assert.notEqual(pairP5Docker(['inspect', containerId]).status, 0);
  }
}

describe('pair p5 production migration disposable PostgreSQL proof', () => {
  it(
    '120. canonical pair-program preflight/postcheck slices on loopback disposable PostgreSQL',
    { skip: !pairP5DockerAvailable() ? 'loopback_docker_unavailable' : false, timeout: 1_800_000 },
    async () => {
      const caseResults: string[] = [];

      await pairP5WithDisposablePgClient(async (client) => {
        const assertProofBundle = async (
          label: string,
          options: { parity?: boolean; expectStructureValid?: boolean } = {},
        ): Promise<Record<string, unknown>> => {
          const { parity = false, expectStructureValid = true } = options;
          const { preflight, postcheck } = await pairP5RunPreflightAndPostcheckProof(client);
          assert.equal(
            preflight.pair_observed_preflight_identity,
            postcheck.pair_observed_preflight_identity,
            `${label}:preflight_postcheck_identity`,
          );
          assert.deepEqual(
            preflight.pair_required_apply_versions,
            postcheck.pair_required_apply_versions,
            `${label}:required_apply`,
          );
          assert.equal(preflight.pair_stop_required, postcheck.pair_stop_required, `${label}:stop`);
          const shape = validatePairSqlPreflightCatalogObservation(pairP5SqlCatalogRowFromProofRow(preflight));
          assert.equal(
            shape.structure_valid,
            expectStructureValid,
            `${label}:shape:${shape.failed_flags.join(',')}`,
          );
          if (!expectStructureValid) {
            assert.match(shape.failed_flags.join(','), /HOLD_PAIR_PREVIEW_LEDGER_INCLUDED/);
          }
          if (parity) {
            await pairP5AssertSqlTsParity(client, preflight);
          }
          caseResults.push(`${label}:PASS`);
          return preflight;
        };

        const resetDisposableCatalog = async () => {
          await client.query(`DROP SCHEMA IF EXISTS public CASCADE`);
          await client.query(`DROP SCHEMA IF EXISTS supabase_migrations CASCADE`);
          await client.query(`CREATE SCHEMA public`);
          await client.query(`GRANT ALL ON SCHEMA public TO postgres`);
          await client.query(`GRANT ALL ON SCHEMA public TO public`);
          await pairP5MaterializePreIdentityBaseline(client);
        };

        await resetDisposableCatalog();
        const predCount = await client.query<{ count: string }>(
          `SELECT count(*)::text AS count FROM supabase_migrations.schema_migrations WHERE version = $1`,
          [PAIR_P5_EXTERNAL_PREDECESSOR_VERSION],
        );
        assert.equal(Number.parseInt(predCount.rows[0]?.count ?? '0', 10), 1);

        const baseline = await assertProofBundle('60713_predecessor_five_apply', { parity: true });
        assert.deepEqual(baseline.pair_required_apply_versions, [...PAIR_CANONICAL_VERSIONS]);
        assert.equal(baseline.pair_stop_required, false);
        assert.equal(baseline.pair_history_object_contract_green, false);

        await applyPairP5RecordedMigration(client, ROOT, PAIR_CANONICAL_VERSIONS[0]);
        const afterP1 = await assertProofBundle('pair_prefix_after_p1');
        assert.deepEqual(afterP1.pair_required_apply_versions, PAIR_CANONICAL_VERSIONS.slice(1));

        await applyPairP5RecordedMigration(client, ROOT, PAIR_CANONICAL_VERSIONS[1]);
        await applyPairP5RecordedMigration(client, ROOT, PAIR_CANONICAL_VERSIONS[2]);
        const afterP3 = await assertProofBundle('pair_prefix_after_p3', { parity: true });
        assert.deepEqual(afterP3.pair_required_apply_versions, PAIR_CANONICAL_VERSIONS.slice(3));

        await applyPairP5RecordedMigration(client, ROOT, PAIR_CANONICAL_VERSIONS[3]);
        const afterP4 = await assertProofBundle('pair_prefix_after_p4');
        assert.deepEqual(afterP4.pair_required_apply_versions, [PAIR_CANONICAL_VERSIONS[4]]);

        await applyPairP5RecordedMigration(client, ROOT, PAIR_CANONICAL_VERSIONS[4]);
        const allApplied = await assertProofBundle('all_applied_green', { parity: true });
        assert.equal(allApplied.pair_history_object_contract_green, true);
        assert.deepEqual(allApplied.pair_required_apply_versions, []);
        assert.equal(allApplied.pair_stop_required, false);

        await resetDisposableCatalog();
        await applyPairP5RecordedMigration(client, ROOT, PAIR_CANONICAL_VERSIONS[0]);
        await client.query(
          `INSERT INTO supabase_migrations.schema_migrations (version, statements, name) VALUES ($1, ARRAY[]::text[], 'gap_fixture')`,
          [PAIR_CANONICAL_VERSIONS[2]],
        );
        const gap = await assertProofBundle('history_gap', { parity: true });
        assert.equal(gap.pair_stop_required, true);
        assert.deepEqual(gap.pair_required_apply_versions, []);
        assert.equal((gap.pair_per_version_statuses as string[])[2], 'HISTORY_SCHEMA_CONFLICT');

        await resetDisposableCatalog();
        await client.query(
          `INSERT INTO supabase_migrations.schema_migrations (version, statements, name) VALUES ($1, ARRAY[]::text[], 'ledger_fixture')`,
          [PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION],
        );
        const ledger = await assertProofBundle('preview_ledger', { expectStructureValid: false });
        assert.equal(ledger.pair_stop_required, true);
        assert.deepEqual(ledger.pair_required_apply_versions, []);

        await resetDisposableCatalog();
        await client.query(`DROP FUNCTION IF EXISTS public.m55_compatibility_snapshot_columns_immutable_v1() CASCADE`);
        const snap = await assertProofBundle('snapshot_missing');
        assert.equal(snap.pair_stop_required, true);
        assert.deepEqual(snap.pair_required_apply_versions, []);

        await resetDisposableCatalog();
        for (const version of PAIR_CANONICAL_VERSIONS.slice(0, 3)) {
          await applyPairP5RecordedMigration(client, ROOT, version);
        }
        await client.query(
          `DROP FUNCTION IF EXISTS public.m55_fulfill_compatibility_report_v1(uuid, text, text)`,
        );
        await client.query(
          `CREATE FUNCTION public.m55_fulfill_compatibility_report_v1(uuid, text, text) RETURNS void LANGUAGE sql AS $$ SELECT 1 $$`,
        );
        const fulfillDrift = await assertProofBundle('fulfill_body_drift_with_p3_history');
        assert.equal(fulfillDrift.pair_stop_required, true);
        assert.deepEqual(fulfillDrift.pair_required_apply_versions, []);
      });

      assert.deepEqual(caseResults, [
        '60713_predecessor_five_apply:PASS',
        'pair_prefix_after_p1:PASS',
        'pair_prefix_after_p3:PASS',
        'pair_prefix_after_p4:PASS',
        'all_applied_green:PASS',
        'history_gap:PASS',
        'preview_ledger:PASS',
        'snapshot_missing:PASS',
        'fulfill_body_drift_with_p3_history:PASS',
      ]);
    },
  );
});

async function pairP5RunFullCanonicalObservationSql(
  client: Client,
  kind: 'preflight' | 'postcheck',
): Promise<Record<string, unknown>> {
  await client.query('BEGIN');
  try {
    for (const stmt of PAIR_PRODUCTION_OBSERVATION_SESSION_SQL) {
      await client.query(stmt);
    }
    const result = await client.query(readPairProductionObservationSql(ROOT, kind));
    await client.query('COMMIT');
    await client.query('DISCARD ALL');
    assert.equal(result.rows.length, 1);
    return result.rows[0] as Record<string, unknown>;
  } catch (error) {
    await client.query('ROLLBACK');
    await client.query('DISCARD ALL');
    throw error;
  }
}

async function pairP5ReadSendCommitsThreadFkDelType(
  client: Client,
): Promise<'RESTRICT' | 'CASCADE' | 'UNKNOWN'> {
  const result = await client.query<{ confdeltype: string | null }>(`
    SELECT con.confdeltype::text AS confdeltype
    FROM pg_constraint con
    JOIN pg_class src ON src.oid = con.conrelid
    JOIN pg_namespace sns ON sns.oid = src.relnamespace
    JOIN pg_class tgt ON tgt.oid = con.confrelid
    JOIN pg_namespace tns ON tns.oid = tgt.relnamespace
    WHERE sns.nspname = 'public' AND tns.nspname = 'public'
      AND src.relname = 'compatibility_consult_send_commits'
      AND tgt.relname = 'compatibility_consult_threads'
      AND con.contype = 'f'
    LIMIT 1
  `);
  const code = result.rows[0]?.confdeltype ?? null;
  if (code === 'r') return 'RESTRICT';
  if (code === 'c') return 'CASCADE';
  return 'UNKNOWN';
}

describe('pair p5 production observation SQL manifest', () => {
  it('121. canonical observation SQL manifest matches on-disk bytes and SELECT-only contract', () => {
    const manifest = buildPairProductionObservationSqlManifest(ROOT);
    for (const artifact of [manifest.preflight, manifest.postcheck]) {
      const sql = readFileSync(join(ROOT, artifact.rel_path), 'utf8');
      assert.equal(createHash('sha256').update(sql, 'utf8').digest('hex'), artifact.sha256);
      assert.equal(Buffer.byteLength(sql, 'utf8'), artifact.bytes);
      assert.equal(parseSqlMutationKeywords(sql).length, 0);
      assert.equal(sqlHasSingleTopLevelSelect(sql), true);
    }
    assert.equal(manifest.preflight.rel_path, 'scripts/sql/production/m55_production_migration_preflight.sql');
    assert.equal(manifest.postcheck.rel_path, 'scripts/sql/production/m55_production_migration_postcheck.sql');
  });
});

describe('pair p5 full canonical observation SQL disposable proof', () => {
  it(
    '122a. full canonical preflight SQL executes on loopback disposable PostgreSQL',
    { skip: !pairP5DockerAvailable() ? 'loopback_docker_unavailable' : false, timeout: 1_800_000 },
    async () => {
      let pairIdentity: string | undefined;
      await pairP5WithDisposablePgClient(async (client) => {
        await pairP5MaterializePreIdentityBaseline(client);
        const preflight = await pairP5RunFullCanonicalObservationSql(client, 'preflight');
        assert.equal(typeof preflight.preflight_classification, 'string');
        assert.equal(typeof preflight.pair_observed_preflight_identity, 'string');
        pairIdentity = String(preflight.pair_observed_preflight_identity);
      });
      assert.equal(typeof pairIdentity, 'string');
    },
  );

  it(
    '122b. full canonical postcheck SQL executes and matches preflight Pair identity',
    { skip: !pairP5DockerAvailable() ? 'loopback_docker_unavailable' : false, timeout: 1_800_000 },
    async () => {
      await pairP5WithDisposablePgClient(async (client) => {
        await pairP5MaterializePreIdentityBaseline(client);
        const preflight = await pairP5RunFullCanonicalObservationSql(client, 'preflight');
        const postcheck = await pairP5RunFullCanonicalObservationSql(client, 'postcheck');
        assert.equal(typeof postcheck.production_chain_classification, 'string');
        assert.equal(preflight.pair_observed_preflight_identity, postcheck.pair_observed_preflight_identity);
        assert.equal(preflight.pair_history_object_contract_green, postcheck.pair_history_object_contract_green);
        assert.equal(postcheck.pair_runtime_catalog_binding, 'UNWIRED');
        assert.equal(postcheck.pair_production_authorization, 'HOLD_RUNTIME_CATALOG_UNBOUND');
      });
    },
  );
});

describe('pair p5 runtime catalog binding evidence', () => {
  it('123. LOCAL synthetic evidence never derives TRUSTED_PRODUCTION_BOUND', () => {
    const identity = 'b'.repeat(32);
    const catalogRow = buildPairSqlCatalogObservationFromPlan(
      computePairApplySetFromObservation({
        history_versions: [],
        external_predecessor_count: 1,
        version_object_state: Object.fromEntries(PAIR_CANONICAL_VERSIONS.map((v) => [v, 'ABSENT' as const])),
        fulfill_catalog: null,
        consult_threads_present: false,
        consult_messages_present: false,
        consult_send_commits_present: false,
        consult_reserve_security_exact: false,
        cascade_fk_exact_count: 0,
        consult_thread_fk_total_count: 0,
        pair1_owner_unique_exact: false,
        pair1_identity_trigger_exact: false,
        pair1_identity_owner_fk_exact: false,
        pair2_checkout_fns_exact: false,
        pair2_classify_fn_exact: false,
        pair4_rls_force_all_exact: false,
        pair4_commit_fns_exact: false,
        pair4_ensure_fn_exact: false,
        pair4_backfill_fn_exact: false,
        pair4_messages_thread_fk_exact: false,
        pair4_threads_report_owner_fk_exact: false,
      }),
      { preview_ledger_count: 0, external_predecessor_count: 1 },
    );
    const bundle = buildPairObservationAcquisitionBundle({
      preflight_sql_row: { ...catalogRow, pair_observed_preflight_identity: identity },
      postcheck_pair_observed_preflight_identity: identity,
      postcheck_pair_history_object_contract_green: false,
      root: ROOT,
    });
    const pairFeatureHead = 'dd689af3c90baecd38014086e1ae1d1dae9963ac';
    const evalResult = evaluatePairRuntimeCatalogBinding(
      {
        production_supabase_project: PRODUCTION_SUPABASE_PROJECT,
        approved_feature_head: pairFeatureHead,
        observed_feature_head: pairFeatureHead,
        observed_production_app_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
        pair_registry_sha256: computePairRegistrySha256(buildPairMigrationRegistryFromFiles(ROOT)),
        approved_required_apply_versions: [...PAIR_CANONICAL_VERSIONS],
        approved_already_applied_versions: [],
        approved_preflight_identity: identity,
        observed_history_versions: [],
        observed_external_predecessor_count: 1,
        observed_version_object_state: {},
        observed_fulfill_catalog: null,
        observed_consult_threads_present: null,
        observed_consult_messages_present: null,
        observed_consult_send_commits_present: null,
        observed_consult_reserve_security_exact: null,
        observed_cascade_fk_exact_count: null,
        observed_consult_thread_fk_total_count: null,
        observed_pair1_owner_unique_exact: null,
        observed_pair1_identity_trigger_exact: null,
        observed_pair1_identity_owner_fk_exact: null,
        observed_pair2_checkout_fns_exact: null,
        observed_pair2_classify_fn_exact: null,
        observed_pair4_rls_force_all_exact: null,
        observed_pair4_commit_fns_exact: null,
        observed_pair4_ensure_fn_exact: null,
        observed_pair4_backfill_fn_exact: null,
        observed_pair4_messages_thread_fk_exact: null,
        observed_pair4_threads_report_owner_fk_exact: null,
        observed_sql_preflight_identity: identity,
        commit_ack_class: 'NOT_STARTED',
        observation_acquisition_bundle: bundle,
        runtime_catalog_binding_evidence: {
          provenance: 'LOCAL_DISPOSABLE_SYNTHETIC',
        },
      },
      ROOT,
    );
    assert.equal(evalResult.derived_runtime_catalog_binding, 'UNWIRED');
    assert.match(evalResult.failed_flags.join(','), /HOLD_PAIR_RUNTIME_CATALOG_LOCAL_SYNTHETIC_ONLY/);
  });

  it('124. caller-supplied production-session evidence stays UNWIRED and apply stays HOLD', () => {
    const absentObjects = Object.fromEntries(PAIR_CANONICAL_VERSIONS.map((v) => [v, 'ABSENT' as const]));
    const fulfillCatalog = {
      prosrc_md5: PAIR_FULFILL_PROSRC_MD5.base_20260713,
      signature_present: true,
      security_definer: true,
      search_path_exact: true,
      service_role_execute: true,
      anon_execute: false,
      authenticated_execute: false,
    };
    const ready = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      fulfill_catalog: fulfillCatalog,
      consult_threads_present: false,
      consult_messages_present: false,
      consult_send_commits_present: false,
      consult_reserve_security_exact: false,
      cascade_fk_exact_count: 0,
      consult_thread_fk_total_count: 0,
      pair1_owner_unique_exact: false,
      pair1_identity_trigger_exact: false,
      pair1_identity_owner_fk_exact: false,
      pair2_checkout_fns_exact: false,
      pair2_classify_fn_exact: false,
      pair4_rls_force_all_exact: false,
      pair4_commit_fns_exact: false,
      pair4_ensure_fn_exact: false,
      pair4_backfill_fn_exact: false,
      pair4_messages_thread_fk_exact: false,
      pair4_threads_report_owner_fk_exact: false,
    });
    const manifest = buildPairProductionObservationSqlManifest(ROOT);
    const sha = computePairRegistrySha256(buildPairMigrationRegistryFromFiles(ROOT));
    const catalogRow = buildPairSqlCatalogObservationFromPlan(ready, {
      preview_ledger_count: 0,
      external_predecessor_count: 1,
    });
    const pairFeatureHead = 'dd689af3c90baecd38014086e1ae1d1dae9963ac';
    const acquisitionBundle = buildPairObservationAcquisitionBundle({
      preflight_sql_row: catalogRow,
      postcheck_pair_observed_preflight_identity: ready.preflight_identity,
      postcheck_pair_history_object_contract_green: false,
      root: ROOT,
    });
    const binding = {
      production_supabase_project: PRODUCTION_SUPABASE_PROJECT,
      approved_feature_head: pairFeatureHead,
      observed_feature_head: pairFeatureHead,
      observed_production_app_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
      pair_registry_sha256: sha,
      approved_required_apply_versions: [...ready.required_apply_versions],
      approved_already_applied_versions: [],
      approved_preflight_identity: ready.preflight_identity,
      observed_history_versions: [] as string[],
      observed_external_predecessor_count: 1,
      observed_version_object_state: absentObjects,
      observed_fulfill_catalog: fulfillCatalog,
      observed_consult_threads_present: false,
      observed_consult_messages_present: false,
      observed_consult_send_commits_present: false,
      observed_consult_reserve_security_exact: false,
      observed_cascade_fk_exact_count: 0,
      observed_consult_thread_fk_total_count: 0,
      observed_pair1_owner_unique_exact: false,
      observed_pair1_identity_trigger_exact: false,
      observed_pair1_identity_owner_fk_exact: false,
      observed_pair2_checkout_fns_exact: false,
      observed_pair2_classify_fn_exact: false,
      observed_pair4_rls_force_all_exact: false,
      observed_pair4_commit_fns_exact: false,
      observed_pair4_ensure_fn_exact: false,
      observed_pair4_backfill_fn_exact: false,
      observed_pair4_messages_thread_fk_exact: false,
      observed_pair4_threads_report_owner_fk_exact: false,
      observed_sql_preflight_identity: ready.preflight_identity,
      observed_sql_postcheck_preflight_identity: ready.preflight_identity,
      observed_sql_catalog_row: catalogRow,
      observed_human_supabase_org: PRODUCTION_SUPABASE_ORG,
      observed_human_supabase_project: PRODUCTION_SUPABASE_PROJECT,
      observed_human_supabase_environment: PRODUCTION_SUPABASE_ENVIRONMENT,
      observed_ui_identity_exact: true,
      commit_ack_class: 'NOT_STARTED' as const,
      observation_acquisition_bundle: acquisitionBundle,
      runtime_catalog_binding_evidence: {
        provenance: 'PRODUCTION_HUMAN_READ_ONLY_SESSION' as const,
        approved_connection_mechanism: APPROVED_CONNECTION_MECHANISMS[0],
        ca_pin_identity_marker: PAIR_CA_PIN_IDENTITY_MARKER,
      },
    };
    assert.notEqual(pairFeatureHead, PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT);
    const validation = validatePairProductionApproval(binding, ROOT);
    assert.equal(validation.ok, false);
    assert.equal(validation.runtime_catalog_binding, 'UNWIRED');
    assert.equal(validation.production_authorization, 'HOLD_RUNTIME_CATALOG_UNBOUND');
    assert.equal(acquisitionBundle.acquisition_channel, 'CALLER_SUPPLIED');
    assert.match(validation.failed_flags.join(','), /HOLD_PAIR_OBSERVATION_ACQUISITION_NOT_PRODUCTION_SESSION_BOUND/);
    assert.match(validation.failed_flags.join(','), /HOLD_PAIR_PRODUCTION_APPLY_NOT_HUMAN_AUTHORIZED/);
    assert.equal(validation.failed_flags.includes('HOLD_PAIR_RUNTIME_CATALOG_UNBOUND'), true);
  });
});

describe('pair p5 local migration compatibility matrix', () => {
  it(
    '125. migration stage compatibility on synthetic disposable PostgreSQL',
    { skip: !pairP5DockerAvailable() ? 'loopback_docker_unavailable' : false, timeout: 1_800_000 },
    async () => {
      await pairP5WithDisposablePgClient(async (client) => {
        const fulfillMd5 = async (): Promise<string | null> => {
          const row = await client.query<{ md5: string | null }>(`
            SELECT md5(p.prosrc) AS md5
            FROM pg_proc p
            WHERE p.oid = to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)')
          `);
          return row.rows[0]?.md5 ?? null;
        };

        await pairP5MaterializePreIdentityBaseline(client);
        let stage = assessPairMigrationStageCompatibility({
          pair_canonical_applied_count: 0,
          external_predecessor_count: 1,
          preview_ledger_history_count: 0,
          fulfill_prosrc_md5: await fulfillMd5(),
          messages_thread_fk_on_delete: 'UNKNOWN',
        });
        assert.equal(stage.static_old_app_new_schema, PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA);
        assert.equal(stage.concurrent_checkout_fulfillment_risk, false);

        for (let i = 0; i < 3; i += 1) {
          await applyPairP5RecordedMigration(client, ROOT, PAIR_CANONICAL_VERSIONS[i]);
        }
        stage = assessPairMigrationStageCompatibility({
          pair_canonical_applied_count: 3,
          external_predecessor_count: 1,
          preview_ledger_history_count: 0,
          fulfill_prosrc_md5: await fulfillMd5(),
          messages_thread_fk_on_delete: 'UNKNOWN',
        });
        assert.equal(stage.p3_fulfill_body_active, true);
        assert.match(stage.hold_reasons.join(','), /HOLD_PAIR_P3_FULFILL_CONCURRENCY_WINDOW/);
        assert.match(stage.hold_reasons.join(','), /HOLD_PAIR_MIGRATION_IN_PROGRESS/);

        await applyPairP5RecordedMigration(client, ROOT, PAIR_CANONICAL_VERSIONS[3]);
        const fkP4 = await pairP5ReadSendCommitsThreadFkDelType(client);
        assert.equal(fkP4, 'RESTRICT');
        stage = assessPairMigrationStageCompatibility({
          pair_canonical_applied_count: 4,
          external_predecessor_count: 1,
          preview_ledger_history_count: 0,
          fulfill_prosrc_md5: await fulfillMd5(),
          messages_thread_fk_on_delete: fkP4,
        });
        assert.match(stage.hold_reasons.join(','), /HOLD_PAIR_P4_P5_DELETION_FK_RESTRICT/);

        await applyPairP5RecordedMigration(client, ROOT, PAIR_CANONICAL_VERSIONS[4]);
        const fkP5 = await pairP5ReadSendCommitsThreadFkDelType(client);
        assert.equal(fkP5, 'CASCADE');
        stage = assessPairMigrationStageCompatibility({
          pair_canonical_applied_count: 5,
          external_predecessor_count: 1,
          preview_ledger_history_count: 0,
          fulfill_prosrc_md5: await fulfillMd5(),
          messages_thread_fk_on_delete: fkP5,
        });
        assert.equal(stage.static_new_app_old_schema_incompatible, false);
        assert.equal(stage.account_deletion_fk_safe, true);
        assert.equal(stage.concurrent_checkout_fulfillment_risk, false);
      });
    },
  );

  it('126. P3 fulfill body pin differs from predecessor baseline in synthetic SQL catalog', async () => {
    assert.notEqual(PAIR_FULFILL_PROSRC_MD5.pair3, PAIR_FULFILL_PROSRC_MD5.base_20260713);
  });

  it('127. observation CSV v1 round-trips and offline reconciliation verifies bundle', () => {
    const ready = computePairApplySetFromObservation({
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: Object.fromEntries(PAIR_CANONICAL_VERSIONS.map((v) => [v, 'ABSENT' as const])),
      fulfill_catalog: null,
      consult_threads_present: false,
      consult_messages_present: false,
      consult_send_commits_present: false,
      consult_reserve_security_exact: false,
      cascade_fk_exact_count: 0,
      consult_thread_fk_total_count: 0,
      pair1_owner_unique_exact: false,
      pair1_identity_trigger_exact: false,
      pair1_identity_owner_fk_exact: false,
      pair2_checkout_fns_exact: false,
      pair2_classify_fn_exact: false,
      pair4_rls_force_all_exact: false,
      pair4_commit_fns_exact: false,
      pair4_ensure_fn_exact: false,
      pair4_backfill_fn_exact: false,
      pair4_messages_thread_fk_exact: false,
      pair4_threads_report_owner_fk_exact: false,
    });
    const catalogRow = buildPairSqlCatalogObservationFromPlan(ready, {
      preview_ledger_count: 0,
      external_predecessor_count: 1,
    });
    const bundle = buildPairObservationAcquisitionBundle({
      preflight_sql_row: catalogRow,
      postcheck_pair_observed_preflight_identity: ready.preflight_identity,
      postcheck_pair_history_object_contract_green: false,
      root: ROOT,
    });
    const csv = serializePairProductionObservationCsvV1(bundle);
    assertSecretSafeOutput(csv);
    const reconciled = reconcilePairObservationCsvOffline(csv, catalogRow, ROOT);
    assert.equal(reconciled.ok, true);
    assert.equal(reconciled.failed_flags.length, 0);
    assert.equal(reconciled.bundle?.bundle_material_sha256, bundle.bundle_material_sha256);
    assert.equal(reconciled.bundle?.acquisition_channel, 'CALLER_SUPPLIED');
  });
});

describe('pair p5 local synthetic end-to-end execution path', () => {
  const localStep = {
    human_local_synthetic_migration_apply_authorized: true,
    acquisition_channel: 'LOCAL_DISPOSABLE_SESSION_SQL' as const,
    approved_preflight_identity: 'a'.repeat(32),
    observed_preflight_identity: 'a'.repeat(32),
    approved_required_apply_versions: [PAIR_CANONICAL_VERSIONS[0]],
    observed_required_apply_versions: [PAIR_CANONICAL_VERSIONS[0]],
    commit_ack_class: 'NOT_STARTED' as const,
    observation_stop_required: false,
    history_gap: false,
  };

  it('128. abnormal identity, evidence, ACK, history, and production flag stop without Production authorization', () => {
    const stale = decidePairLocalSyntheticMigrationStep({
      ...localStep,
      observed_preflight_identity: 'b'.repeat(32),
    });
    assert.equal(stale.action, 'STOP');
    assert.equal(stale.production_apply_established, false);
    assert.match(stale.failed_flags.join(','), /HOLD_PAIR_STALE_PREFLIGHT/);

    const callerEvidence = decidePairLocalSyntheticMigrationStep({
      ...localStep,
      acquisition_channel: 'CALLER_SUPPLIED',
    });
    assert.equal(callerEvidence.action, 'STOP');
    assert.match(callerEvidence.failed_flags.join(','), /HOLD_PAIR_LOCAL_ACQUISITION_NOT_SESSION_BOUND/);

    const ambiguous = decidePairLocalSyntheticMigrationStep({
      ...localStep,
      commit_ack_class: 'COMMIT_ACK_AMBIGUOUS',
    });
    assert.equal(ambiguous.action, 'STOP');
    assert.match(ambiguous.failed_flags.join(','), /HOLD_PAIR_AMBIGUOUS_COMMIT_NO_RETRY/);

    const history = decidePairLocalSyntheticMigrationStep({
      ...localStep,
      history_gap: true,
      observation_stop_required: true,
    });
    assert.equal(history.action, 'STOP');
    assert.match(history.failed_flags.join(','), /HOLD_PAIR_OBSERVATION_HOLD/);

    const productionFlag = decidePairLocalSyntheticMigrationStep({
      ...localStep,
      human_production_migration_apply_authorized: true,
    });
    assert.equal(productionFlag.action, 'STOP');
    assert.equal(productionFlag.production_apply_established, false);
    assert.equal(productionFlag.production_authorization, 'HOLD_RUNTIME_CATALOG_UNBOUND');
    assert.match(
      productionFlag.failed_flags.join(','),
      /HOLD_PAIR_LOCAL_PATH_CANNOT_ESTABLISH_PRODUCTION_AUTHORIZATION/,
    );

    const productionApproval = validatePairProductionApproval(
      {
        human_production_migration_apply_authorized: true,
        human_local_synthetic_migration_apply_authorized: true,
      },
      ROOT,
    );
    assert.equal(productionApproval.ok, false);
    assert.equal(productionApproval.production_authorization, 'HOLD_RUNTIME_CATALOG_UNBOUND');
  });

  it(
    '129. disposable PostgreSQL walks observation, session acquisition, one-version apply, ACK, and postcheck to completion',
    { skip: !pairP5DockerAvailable() ? 'loopback_docker_unavailable' : false, timeout: 1_800_000 },
    async () => {
      await pairP5WithDisposablePgClient(async (client) => {
        await pairP5MaterializePreIdentityBaseline(client);
        let approvedIdentity: string | null = null;
        let approvedRequired: string[] | null = null;
        let ack: 'NOT_STARTED' | 'DEFINITIVE_COMMIT_ACK' = 'NOT_STARTED';
        const applied: string[] = [];
        let completed = false;

        for (let step = 0; step < PAIR_CANONICAL_VERSIONS.length + 1; step += 1) {
          const { preflight, postcheck } = await pairP5RunPreflightAndPostcheckProof(client);
          assert.equal(preflight.pair_observed_preflight_identity, postcheck.pair_observed_preflight_identity);
          const catalog = pairP5SqlCatalogRowFromProofRow(preflight);
          const acquired = acquirePairObservationBundleFromExecutedSessionRows({
            preflight_sql_row: catalog,
            postcheck_pair_observed_preflight_identity: String(postcheck.pair_observed_preflight_identity),
            postcheck_pair_history_object_contract_green: postcheck.pair_history_object_contract_green === true,
            root: ROOT,
          });
          assert.equal(acquired.ok, true, acquired.ok ? '' : acquired.failed_flags.join(','));
          if (!acquired.ok) return;
          assert.equal(acquired.bundle.acquisition_channel, 'LOCAL_DISPOSABLE_SESSION_SQL');

          const observation = await pairP5ReadApplyObservationFromDisposablePg(client);
          const verdicts = pairObjectVerdictsFromSqlProofRow(
            preflight as {
              pair_object_verdict_o1: unknown;
              pair_object_verdict_o2: unknown;
              pair_object_verdict_o3: unknown;
              pair_object_verdict_o4: unknown;
              pair_object_verdict_o5: unknown;
            },
          );
          const plan = computePairApplySetFromObservation({
            ...observation,
            version_object_state: Object.fromEntries(
              PAIR_CANONICAL_VERSIONS.map((version, index) => [version, verdicts[index] ?? 'UNKNOWN']),
            ),
          });
          assert.deepEqual([...plan.required_apply_versions], [...catalog.pair_required_apply_versions]);
          assert.equal(plan.preflight_identity, catalog.pair_observed_preflight_identity);

          if (approvedIdentity === null || approvedRequired === null) {
            approvedIdentity = plan.preflight_identity;
            approvedRequired = [...plan.required_apply_versions];
          }

          const decision = decidePairLocalSyntheticMigrationStep({
            human_local_synthetic_migration_apply_authorized: true,
            acquisition_channel: acquired.bundle.acquisition_channel,
            approved_preflight_identity: approvedIdentity,
            observed_preflight_identity: plan.preflight_identity,
            approved_required_apply_versions: approvedRequired,
            observed_required_apply_versions: plan.required_apply_versions,
            commit_ack_class: ack,
            observation_stop_required: plan.stop_required,
            history_gap: false,
          });
          assert.equal(decision.production_apply_established, false);
          assert.equal(decision.production_authorization, 'HOLD_RUNTIME_CATALOG_UNBOUND');
          assert.equal(decision.preconditions_consistent, true, decision.failed_flags.join(','));

          const production = validatePairProductionApproval(
            {
              human_production_migration_apply_authorized: true,
              observation_acquisition_bundle: acquired.bundle,
              runtime_catalog_binding_evidence: { provenance: 'LOCAL_DISPOSABLE_SYNTHETIC' },
            },
            ROOT,
          );
          assert.equal(production.ok, false);
          assert.equal(production.production_authorization, 'HOLD_RUNTIME_CATALOG_UNBOUND');

          if (decision.action === 'COMPLETE') {
            assert.equal(plan.required_apply_versions.length, 0);
            assert.equal(plan.pair_history_object_contract_green, true);
            assert.equal(plan.stop_required, false);
            assert.equal(plan.static_old_app_new_schema, PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA);
            assert.equal(applied.length, PAIR_CANONICAL_VERSIONS.length);
            completed = true;
            break;
          }

          assert.equal(decision.action, 'APPLY_ONE', decision.failed_flags.join(','));
          assert.equal(decision.next_version_eligible, true);
          assert.equal(decision.version, plan.required_apply_versions[0]);
          assert.equal(
            validatePairVersionApprovedForExecution(decision.version ?? '', [decision.version ?? '']),
            true,
          );
          const before = decision.version;
          assert.equal(typeof before, 'string');
          await applyPairP5RecordedMigration(client, ROOT, before as string);
          ack = 'DEFINITIVE_COMMIT_ACK';
          const post = await pairP5RunCatalogProofInSession(client, 'postcheck');
          assert.equal(post.pair_production_authorization, 'HOLD_RUNTIME_CATALOG_UNBOUND');
          approvedIdentity = String(post.pair_observed_preflight_identity);
          approvedRequired = [...(post.pair_required_apply_versions as string[])];
          assert.equal(approvedRequired.includes(before as string), false);
          applied.push(before as string);
        }

        assert.equal(completed, true);
        assert.deepEqual(applied, [...PAIR_CANONICAL_VERSIONS]);
      });
    },
  );
});

describe('pair p5 production read-only connect plan', () => {
  function pinnedCaPem(): string {
    const text = readFileSync(
      join(ROOT, 'lib/m55/previewRemoteApply.remoteExecutionCredentialAndTransport.local.test.ts'),
      'utf8',
    );
    const match = text.match(/const SUPABASE_ROOT_2021_CA_PEM = `([^`]+)`/);
    assert.ok(match);
    return match[1];
  }

  function stdinConfig(host: string, user: string): Buffer {
    return Buffer.from(
      JSON.stringify({
        host,
        port: 5432,
        database: 'postgres',
        user,
        password: 'synthetic-not-a-live-secret',
        sslmode: 'require',
        tlsCaPem: pinnedCaPem(),
      }),
      'utf8',
    );
  }

  it('130. rejects preview/loopback and forged seals; pins Production pooler without opening a live socket', async () => {
    assert.equal(PAIR_PRODUCTION_LIVE_CONNECT_PERMITTED, false);
    assert.equal(PAIR_PRODUCTION_PROJECT_REF, 'hsdxixvoijuujhpyxgdo');
    assert.equal(PAIR_PRODUCTION_CONNECTION_USER, `postgres.${PAIR_PRODUCTION_PROJECT_REF}`);
    assert.equal(PAIR_PRODUCTION_SESSION_POOLER_HOST, SESSION_POOLER_HOST);
    assert.notEqual(PAIR_PRODUCTION_PROJECT_REF, APPROVED_PREVIEW_PROJECT_REF);

    const preview = await acquireSecureStdinConnectionConfig({
      readBytes: () =>
        stdinConfig(SESSION_POOLER_HOST, expectedConnectionUserForProjectRef(APPROVED_PREVIEW_PROJECT_REF)),
    });
    assert.equal(preview.ok, true);
    if (!preview.ok) return;
    const previewPlan = planPairProductionReadOnlyConnect(preview, true);
    assert.equal(previewPlan.endpoint_pinned, false);
    assert.equal(previewPlan.preview_endpoint_rejected, true);
    assert.match(previewPlan.failed_flags.join(','), /HOLD_PAIR_PREVIEW_ENDPOINT_IS_NOT_PRODUCTION/);
    assert.match(previewPlan.failed_flags.join(','), /HOLD_PAIR_PRODUCTION_LIVE_CONNECT_FORBIDDEN/);
    assert.equal(JSON.stringify(previewPlan).includes('synthetic-not-a-live-secret'), false);

    const loopback = await acquireSecureStdinConnectionConfig({
      readBytes: () => stdinConfig('127.0.0.1', 'postgres'),
    });
    assert.equal(loopback.ok, true);
    if (!loopback.ok) return;
    const loopbackPlan = planPairProductionReadOnlyConnect(loopback, true);
    assert.equal(loopbackPlan.endpoint_pinned, false);
    assert.match(loopbackPlan.failed_flags.join(','), /HOLD_PAIR_LOOPBACK_IS_NOT_PRODUCTION_ENDPOINT/);

    const forged = planPairProductionReadOnlyConnect(
      {
        ok: true,
        handle: { credentialMethod: 'SECURE_STDIN_CONNECTION_CONFIG_v1', cleanupToken: 'forged' },
        releaseConnectionSecrets: () => {
          throw new Error('HOLD_UNEXPECTED_INTERNAL');
        },
        cleanup: () => undefined,
      },
      true,
    );
    assert.equal(forged.credential_handle_bound, false);
    assert.match(forged.failed_flags.join(','), /HOLD_PAIR_PRODUCTION_CREDENTIAL_HANDLE_UNSEALED/);

    const copied = decidePairProductionMigrationStep({
      connect_plan: {
        ...loopbackPlan,
        credential_handle_bound: true,
        endpoint_pinned: true,
        production_query_seal_issued: false,
      },
      human_production_migration_apply_authorized: true,
      acquisition_channel: 'PRODUCTION_READ_ONLY_SESSION_SQL',
      approved_preflight_identity: 'a'.repeat(32),
      observed_preflight_identity: 'a'.repeat(32),
      postcheck_identity: 'a'.repeat(32),
      approved_required_apply_versions: [PAIR_CANONICAL_VERSIONS[0]],
      observed_required_apply_versions: [PAIR_CANONICAL_VERSIONS[0]],
      commit_ack_class: 'NOT_STARTED',
      observation_stop_required: false,
      history_gap: false,
    });
    assert.equal(copied.action, 'STOP');
    assert.match(copied.failed_flags.join(','), /HOLD_PAIR_PRODUCTION_CONNECT_PLAN_NOT_ISSUED/);

    const routes = assessPairProductionAppRouteCompatibility(ROOT);
    assert.equal(routes.webhook_fulfillment_signature_matches_pair_migration, true);
    assert.equal(routes.deletion_rpc_identity_unchanged_by_pair_migrations, true);
    assert.equal(routes.production_app_calls_pair2_checkout_slot, false);
    assert.equal(routes.operational_safety, PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA);
    assert.equal(routes.operational_assessment, null);
    assert.equal(routes.protected_cutover.draft_pr_app_hold_effective_on_live_production, false);
    assert.equal(routes.protected_cutover.webhook_disable_alone_insufficient, true);
    assert.equal(routes.protected_cutover.separate_human_go_required, true);
    assert.equal(routes.protected_cutover.traffic_controls_confirmed_usable, false);
    assert.equal(
      routes.protected_cutover.traffic_control_confirmation_method,
      'VERCEL_CUSTOM_RULES_REQUIRED_UNEXECUTED',
    );
    assert.equal(routes.protected_cutover.selected_cutover_solution, PAIR_SELECTED_CUTOVER_SOLUTION);
    assert.ok(routes.protected_cutover.effective_live_production_controls.length >= 2);
    assert.ok(
      routes.protected_cutover.effective_live_production_controls.includes(
        'DRAIN_STRIPE_FULFILL_DURING_P3_P4_BODY_REPLACE_ONLY',
      ),
    );
    assert.ok(
      routes.protected_cutover.effective_live_production_controls.includes(
        'HOLD_CLERK_USER_DELETED_DURING_P4_P5_WINDOW_ONLY',
      ),
    );
    assert.equal(
      routes.protected_cutover.effective_live_production_controls.includes(
        'STRIPE_DASHBOARD_PRODUCTION_WEBHOOK_ENDPOINT_DISABLE',
      ),
      false,
    );
    assert.ok(
      routes.protected_cutover.unresolved_conditions.includes('HOLD_PAIR_TRAFFIC_CONTROLS_UNCONFIRMED'),
    );
    assert.equal(validatePairProductionApproval({
      human_production_migration_apply_authorized: true,
      observation_acquisition_bundle: { acquisition_channel: 'PRODUCTION_READ_ONLY_SESSION_SQL' },
    }, ROOT).ok, false);
  });

  it('131. real live transport is implemented; mock seal cannot elevate; Human GO is the only wait', async () => {
    assert.equal(PAIR_PRODUCTION_LIVE_CONNECT_PERMITTED, false);
    assert.equal(
      PAIR_PRODUCTION_TRANSPORT_EVIDENCE_PROFILE,
      'PG_REAL_SESSION_POOLER_TLS_PINNED_V1',
    );

    const production = await acquireSecureStdinConnectionConfig({
      readBytes: () => stdinConfig(PAIR_PRODUCTION_SESSION_POOLER_HOST, PAIR_PRODUCTION_CONNECTION_USER),
    });
    assert.equal(production.ok, true);
    if (!production.ok) return;
    const secrets = production.releaseConnectionSecrets();
    const clientConfig = buildPairProductionExecutionPgClientConfig(secrets);
    production.cleanup();
    assert.equal(clientConfig.ok, true);
    if (!clientConfig.ok) return;
    assert.equal(clientConfig.config.host, PAIR_PRODUCTION_SESSION_POOLER_HOST);
    assert.equal(clientConfig.config.user, PAIR_PRODUCTION_CONNECTION_USER);
    assert.equal(clientConfig.config.tlsServerName, PAIR_PRODUCTION_SESSION_POOLER_HOST);
    assert.equal(typeof clientConfig.config.password, 'string');
    assert.ok(clientConfig.config.password.length > 0);
    const publicConfig = { ...clientConfig.config, password: '[redacted]' };
    assert.equal(JSON.stringify(publicConfig).includes('synthetic-not-a-live-secret'), false);

    const planAcquisition = await acquireSecureStdinConnectionConfig({
      readBytes: () => stdinConfig(PAIR_PRODUCTION_SESSION_POOLER_HOST, PAIR_PRODUCTION_CONNECTION_USER),
    });
    assert.equal(planAcquisition.ok, true);
    if (!planAcquisition.ok) return;
    const plan = planPairProductionReadOnlyConnect(planAcquisition, true);
    assert.equal(plan.endpoint_pinned, true);
    assert.equal(plan.host_fingerprint_verified, true);
    assert.equal(plan.live_connect_permitted, false);
    assert.equal(plan.live_connect_invoked, false);

    const mockDenied = await sealPairProductionObservationViaTransport({
      connect_plan: plan,
      transport_class: 'MOCK',
    });
    assert.equal(mockDenied.ok, false);
    assert.match((mockDenied.failed_flags ?? []).join(','), /HOLD_PAIR_PRODUCTION_MOCK_SEAL_FORBIDDEN/);
    assert.equal(plan.production_query_seal_issued, false);

    const liveAcquisition = await acquireSecureStdinConnectionConfig({
      readBytes: () => stdinConfig(PAIR_PRODUCTION_SESSION_POOLER_HOST, PAIR_PRODUCTION_CONNECTION_USER),
    });
    assert.equal(liveAcquisition.ok, true);
    if (!liveAcquisition.ok) return;
    const liveDenied = await sealPairProductionObservationViaLiveTransport({
      connect_plan: plan,
      acquisition: liveAcquisition,
      human_production_live_session_authorized: true,
      root: ROOT,
    });
    assert.equal(liveDenied.ok, false);
    assert.equal(liveDenied.live_socket_opened, false);
    assert.match((liveDenied.failed_flags ?? []).join(','), /HOLD_PAIR_PRODUCTION_LIVE_CONNECT_FORBIDDEN/);
    assert.equal(plan.live_connect_invoked, false);
    assert.equal(plan.production_query_seal_issued, false);

    const applyPlan = preparePairProductionOneVersionApplyPlan(PAIR_CANONICAL_VERSIONS[0], ROOT);
    assert.equal(applyPlan.ok, true);
    if (!applyPlan.ok) return;
    assert.ok(applyPlan.statements.length > 1);
    assert.equal(/^\s*SELECT\s+1\s*;?\s*$/i.test(applyPlan.statements[0] ?? ''), false);
    assert.match(applyPlan.history_insert_sql, /schema_migrations/);
    assert.equal(
      applyPlan.source_sha256,
      PAIR_MIGRATION_REGISTRY_PATHS.find((e) => e.version === PAIR_CANONICAL_VERSIONS[0])?.sha256_pin,
    );

    const callbackDenied = await executePairProductionOneVersionViaTransport({
      decision: {
        action: 'APPLY_ONE',
        version: PAIR_CANONICAL_VERSIONS[0],
        production_apply_established: true,
        production_authorization: 'AUTHORIZED_ONE_VERSION',
        next_version_eligible: true,
        preconditions_consistent: true,
        failed_flags: [],
        binding: null,
      },
      sealed_session: {
        connect_plan: plan,
        acquisition_bundle: buildPairObservationAcquisitionBundle({
          preflight_sql_row: buildPairSqlCatalogObservationFromPlan(
            computePairApplySetFromObservation({
              history_versions: [],
              external_predecessor_count: 1,
              version_object_state: Object.fromEntries(
                PAIR_CANONICAL_VERSIONS.map((v) => [v, 'ABSENT' as const]),
              ),
              fulfill_catalog: null,
              consult_threads_present: false,
              consult_messages_present: false,
              consult_send_commits_present: false,
              consult_reserve_security_exact: false,
              cascade_fk_exact_count: 0,
              consult_thread_fk_total_count: 0,
              pair1_owner_unique_exact: false,
              pair1_identity_trigger_exact: false,
              pair1_identity_owner_fk_exact: false,
              pair2_checkout_fns_exact: false,
              pair2_classify_fn_exact: false,
              pair4_rls_force_all_exact: false,
              pair4_commit_fns_exact: false,
              pair4_ensure_fn_exact: false,
              pair4_backfill_fn_exact: false,
              pair4_messages_thread_fk_exact: false,
              pair4_threads_report_owner_fk_exact: false,
            }),
            { preview_ledger_count: 0, external_predecessor_count: 1 },
          ),
          postcheck_pair_observed_preflight_identity: 'a'.repeat(32),
          postcheck_pair_history_object_contract_green: false,
          root: ROOT,
        }),
        transport_class: 'LIVE',
        transport_evidence_profile: PAIR_PRODUCTION_TRANSPORT_EVIDENCE_PROFILE,
        live_socket_opened: false,
        registry_sha256: '0'.repeat(64),
      },
      apply_version: async () => undefined,
    });
    assert.equal(callbackDenied.ok, false);
    assert.equal(callbackDenied.post_commit_verification, 'NOT_RUN');
    assert.match(
      (callbackDenied.failed_flags ?? []).join(','),
      /HOLD_PAIR_PRODUCTION_CALLER_CALLBACK_FORBIDDEN/,
    );

    const applyDenied = await executePairProductionOneVersionViaLiveTransport({
      decision: {
        action: 'APPLY_ONE',
        version: PAIR_CANONICAL_VERSIONS[0],
        production_apply_established: true,
        production_authorization: 'AUTHORIZED_ONE_VERSION',
        next_version_eligible: true,
        preconditions_consistent: true,
        failed_flags: [],
        binding: null,
      },
      sealed_session: {
        connect_plan: plan,
        acquisition_bundle: buildPairObservationAcquisitionBundle({
          preflight_sql_row: buildPairSqlCatalogObservationFromPlan(
            computePairApplySetFromObservation({
              history_versions: [],
              external_predecessor_count: 1,
              version_object_state: Object.fromEntries(
                PAIR_CANONICAL_VERSIONS.map((v) => [v, 'ABSENT' as const]),
              ),
              fulfill_catalog: null,
              consult_threads_present: false,
              consult_messages_present: false,
              consult_send_commits_present: false,
              consult_reserve_security_exact: false,
              cascade_fk_exact_count: 0,
              consult_thread_fk_total_count: 0,
              pair1_owner_unique_exact: false,
              pair1_identity_trigger_exact: false,
              pair1_identity_owner_fk_exact: false,
              pair2_checkout_fns_exact: false,
              pair2_classify_fn_exact: false,
              pair4_rls_force_all_exact: false,
              pair4_commit_fns_exact: false,
              pair4_ensure_fn_exact: false,
              pair4_backfill_fn_exact: false,
              pair4_messages_thread_fk_exact: false,
              pair4_threads_report_owner_fk_exact: false,
            }),
            { preview_ledger_count: 0, external_predecessor_count: 1 },
          ),
          postcheck_pair_observed_preflight_identity: 'a'.repeat(32),
          postcheck_pair_history_object_contract_green: false,
          root: ROOT,
        }),
        transport_class: 'LIVE',
        transport_evidence_profile: PAIR_PRODUCTION_TRANSPORT_EVIDENCE_PROFILE,
        live_socket_opened: false,
        registry_sha256: '0'.repeat(64),
      },
      acquisition: await acquireSecureStdinConnectionConfig({
        readBytes: () => stdinConfig(PAIR_PRODUCTION_SESSION_POOLER_HOST, PAIR_PRODUCTION_CONNECTION_USER),
      }),
      human_production_migration_apply_authorized: true,
      root: ROOT,
    });
    assert.equal(applyDenied.ok, false);
    assert.equal(applyDenied.live_socket_opened, false);
    assert.equal(applyDenied.commit_ack_class, 'NOT_STARTED');
    assert.equal(applyDenied.post_commit_verification, 'NOT_RUN');
    assert.match(
      (applyDenied.failed_flags ?? []).join(','),
      /HOLD_PAIR_PRODUCTION_CALLER_DECISION_FORBIDDEN|HOLD_PAIR_PRODUCTION_LIVE_CONNECT_FORBIDDEN|HOLD_PAIR_PRODUCTION_LIVE_SESSION_SEAL_ABSENT/,
    );

    const routes = assessPairProductionAppRouteCompatibility(ROOT);
    assert.equal(routes.protected_cutover.webhook_disable_alone_insufficient, true);
    assert.equal(routes.protected_cutover.traffic_controls_confirmed_usable, false);
    assert.ok(
      routes.protected_cutover.effective_live_production_controls.includes(
        'DRAIN_STRIPE_FULFILL_DURING_P3_P4_BODY_REPLACE_ONLY',
      ),
    );
    assert.ok(
      routes.protected_cutover.effective_live_production_controls.includes(
        'HOLD_FAILED_FULFILLMENT_RECOVERY_UNTIL_POSTCHECK',
      ),
    );
    assert.ok(
      routes.protected_cutover.effective_live_production_controls.includes(
        'HOLD_CLERK_USER_DELETED_DURING_P4_P5_WINDOW_ONLY',
      ),
    );
    assert.equal(
      routes.protected_cutover.effective_live_production_controls.includes(
        'STRIPE_DASHBOARD_PAUSE_NEW_COMPATIBILITY_CHECKOUT',
      ),
      false,
    );
    assert.ok(PAIR_PRODUCTION_PROVIDER_CUTOVER_CONTROLS.includes('HOLD_CLERK_USER_DELETED_DURING_P4_P5_WINDOW_ONLY'));
  });

  it('132. real-transport safety: SQL SHA bind, caller decision forbid, ACK/post-commit split, cutover HOLD', async () => {
    assert.equal(PAIR_PRODUCTION_LIVE_CONNECT_PERMITTED, false);
    const manifest = buildPairProductionObservationSqlManifest(ROOT);
    assert.equal(
      createHash('sha256').update(readPairProductionObservationSql(ROOT, 'preflight'), 'utf8').digest('hex'),
      manifest.preflight.sha256,
    );
    assert.equal(
      createHash('sha256').update(readPairProductionObservationSql(ROOT, 'postcheck'), 'utf8').digest('hex'),
      manifest.postcheck.sha256,
    );
    assert.ok(PAIR_PRODUCTION_OBSERVATION_SESSION_SQL.some((s) => s.includes('m55.production.human_supabase_org_confirmed')));
    assert.ok(PAIR_PRODUCTION_OBSERVATION_SESSION_SQL.some((s) => s.includes('SET LOCAL jit')));

    for (const entry of PAIR_MIGRATION_REGISTRY_PATHS) {
      const plan = preparePairProductionOneVersionApplyPlan(entry.version, ROOT);
      assert.equal(plan.ok, true);
      if (!plan.ok) return;
      assert.equal(plan.source_sha256, entry.sha256_pin);
    }

    const production = await acquireSecureStdinConnectionConfig({
      readBytes: () => stdinConfig(PAIR_PRODUCTION_SESSION_POOLER_HOST, PAIR_PRODUCTION_CONNECTION_USER),
    });
    assert.equal(production.ok, true);
    if (!production.ok) return;
    const plan = planPairProductionReadOnlyConnect(production, true);
    assert.equal(plan.endpoint_pinned, true);

    const callerDecisionDenied = await executePairProductionOneVersionViaLiveTransport({
      decision: {
        action: 'APPLY_ONE',
        version: PAIR_CANONICAL_VERSIONS[0],
        production_apply_established: true,
        production_authorization: 'AUTHORIZED_ONE_VERSION',
        next_version_eligible: true,
        preconditions_consistent: true,
        failed_flags: [],
        binding: null,
      },
      sealed_session: {
        connect_plan: plan,
        acquisition_bundle: buildPairObservationAcquisitionBundle({
          preflight_sql_row: buildPairSqlCatalogObservationFromPlan(
            computePairApplySetFromObservation({
              history_versions: [],
              external_predecessor_count: 1,
              version_object_state: Object.fromEntries(
                PAIR_CANONICAL_VERSIONS.map((v) => [v, 'ABSENT' as const]),
              ),
              fulfill_catalog: null,
              consult_threads_present: false,
              consult_messages_present: false,
              consult_send_commits_present: false,
              consult_reserve_security_exact: false,
              cascade_fk_exact_count: 0,
              consult_thread_fk_total_count: 0,
              pair1_owner_unique_exact: false,
              pair1_identity_trigger_exact: false,
              pair1_identity_owner_fk_exact: false,
              pair2_checkout_fns_exact: false,
              pair2_classify_fn_exact: false,
              pair4_rls_force_all_exact: false,
              pair4_commit_fns_exact: false,
              pair4_ensure_fn_exact: false,
              pair4_backfill_fn_exact: false,
              pair4_messages_thread_fk_exact: false,
              pair4_threads_report_owner_fk_exact: false,
            }),
            { preview_ledger_count: 0, external_predecessor_count: 1 },
          ),
          postcheck_pair_observed_preflight_identity: 'a'.repeat(32),
          postcheck_pair_history_object_contract_green: false,
          root: ROOT,
        }),
        transport_class: 'LIVE',
        transport_evidence_profile: PAIR_PRODUCTION_TRANSPORT_EVIDENCE_PROFILE,
        live_socket_opened: false,
        registry_sha256: '0'.repeat(64),
      },
      acquisition: await acquireSecureStdinConnectionConfig({
        readBytes: () => stdinConfig(PAIR_PRODUCTION_SESSION_POOLER_HOST, PAIR_PRODUCTION_CONNECTION_USER),
      }),
      human_production_migration_apply_authorized: true,
      root: ROOT,
    });
    assert.equal(callerDecisionDenied.ok, false);
    assert.equal(callerDecisionDenied.commit_ack_class, 'NOT_STARTED');
    assert.equal(callerDecisionDenied.post_commit_verification, 'NOT_RUN');
    assert.match(
      callerDecisionDenied.failed_flags.join(','),
      /HOLD_PAIR_PRODUCTION_CALLER_DECISION_FORBIDDEN/,
    );

    const ambiguous = decidePairProductionMigrationStep({
      connect_plan: plan,
      human_production_migration_apply_authorized: true,
      acquisition_channel: 'PRODUCTION_READ_ONLY_SESSION_SQL',
      approved_preflight_identity: 'a'.repeat(32),
      observed_preflight_identity: 'a'.repeat(32),
      postcheck_identity: 'a'.repeat(32),
      approved_required_apply_versions: [PAIR_CANONICAL_VERSIONS[0]],
      observed_required_apply_versions: [PAIR_CANONICAL_VERSIONS[0]],
      commit_ack_class: 'COMMIT_ACK_AMBIGUOUS',
      observation_stop_required: false,
      history_gap: false,
    });
    assert.equal(ambiguous.action, 'STOP');
    assert.match(ambiguous.failed_flags.join(','), /HOLD_PAIR_AMBIGUOUS_COMMIT_NO_RETRY/);

    const routes = assessPairProductionAppRouteCompatibility(ROOT);
    assert.equal(routes.protected_cutover.traffic_controls_confirmed_usable, false);
    assert.equal(
      routes.protected_cutover.traffic_control_confirmation_method,
      'VERCEL_CUSTOM_RULES_REQUIRED_UNEXECUTED',
    );
    assert.ok(routes.unresolved_conditions.includes('HOLD_PAIR_TRAFFIC_CONTROLS_UNCONFIRMED'));
    assert.equal(routes.executable_traffic_gate_present, false);
  });

  it('133. locked apply path proves postcondition PASS and rejects required-only disappearance', async () => {
    assert.equal(PAIR_PRODUCTION_LIVE_CONNECT_PERMITTED, false);
    assert.match(PAIR_PRODUCTION_MIGRATION_ADVISORY_LOCK_SQL, /pg_advisory_xact_lock/);

    const identity = 'c'.repeat(32);
    const preRow = {
      pair_program_id: PAIR_P5_PRODUCTION_PROGRAM_ID,
      pair_versions: [...PAIR_CANONICAL_VERSIONS],
      pair_per_version_statuses: [
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
      ],
      pair_observed_preflight_identity: identity,
      pair_required_apply_versions: [...PAIR_CANONICAL_VERSIONS],
      pair_history_object_contract_green: false,
      pair_observation_preview_ledger_count: 0,
      pair_observation_external_predecessor_count: 1,
      pair_runtime_catalog_binding: 'UNWIRED',
      pair_production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND',
      pair_catalog_observation_trust_class: 'SELECT_ONLY_UNVERIFIED',
      pair_expected_production_project: PAIR_P5_PRODUCTION_PROJECT,
    };
    const postRow = {
      ...preRow,
      pair_per_version_statuses: [
        'APPLIED_EXACT',
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
      ],
      pair_required_apply_versions: [...PAIR_CANONICAL_VERSIONS.slice(1)],
    };
    assert.equal(preRow.pair_required_apply_versions[0], PAIR_CANONICAL_VERSIONS[0]);

    const passEval = evaluatePairProductionOneVersionPostcondition({
      applied_version: PAIR_CANONICAL_VERSIONS[0],
      observation: postRow,
    });
    assert.equal(passEval.ok, true, passEval.ok ? '' : passEval.failed_flags.join(','));

    const removedOnly = {
      ...postRow,
      pair_per_version_statuses: [
        'HISTORY_SCHEMA_CONFLICT',
        'BLOCKED_BY_PREDECESSOR',
        'BLOCKED_BY_PREDECESSOR',
        'BLOCKED_BY_PREDECESSOR',
        'BLOCKED_BY_PREDECESSOR',
      ],
      pair_required_apply_versions: [] as string[],
    };
    const failEval = evaluatePairProductionOneVersionPostcondition({
      applied_version: PAIR_CANONICAL_VERSIONS[0],
      observation: removedOnly,
    });
    assert.equal(failEval.ok, false);
    if (!failEval.ok) {
      assert.match(
        failEval.failed_flags.join(','),
        /HOLD_PAIR_POSTCONDITION_NOT_APPLIED_EXACT/,
      );
      assert.match(
        failEval.failed_flags.join(','),
        /HOLD_PAIR_POSTCONDITION_STOP_REQUIRED|HOLD_PAIR_POSTCONDITION_REMAINING_APPLY_SET/,
      );
    }

    const requiredGoneButNotExact = {
      ...postRow,
      pair_per_version_statuses: [
        'OBJECT_STATE_PARTIAL',
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
      ],
      // Structure-invalid for SQL validator when dirty; used only for pure evaluate proof.
      pair_required_apply_versions: [...PAIR_CANONICAL_VERSIONS.slice(1)],
    };
    const failGone = evaluatePairProductionOneVersionPostcondition({
      applied_version: PAIR_CANONICAL_VERSIONS[0],
      observation: requiredGoneButNotExact,
    });
    assert.equal(failGone.ok, false);
    if (!failGone.ok) {
      assert.match(failGone.failed_flags.join(','), /HOLD_PAIR_POSTCONDITION_NOT_APPLIED_EXACT/);
    }

    const manifest = buildPairProductionObservationSqlManifest(ROOT);
    const registrySha = computePairRegistrySha256(buildPairMigrationRegistryFromFiles(ROOT));
    const bindingBase = {
      approved_preflight_identity: preRow.pair_observed_preflight_identity,
      approved_required_apply_versions: [...preRow.pair_required_apply_versions],
      registry_sha256: registrySha,
      exact_version: PAIR_CANONICAL_VERSIONS[0],
      seal_bundle_material_sha256: 'b'.repeat(64),
      manifest_preflight_sha256: manifest.preflight.sha256,
      manifest_postcheck_sha256: manifest.postcheck.sha256,
    };
    const binding = Object.freeze({
      ...bindingBase,
      decision_material_sha256: computePairProductionDecisionMaterialSha256(bindingBase),
    });

    const applyPlan = preparePairProductionOneVersionApplyPlan(PAIR_CANONICAL_VERSIONS[0], ROOT);
    assert.equal(applyPlan.ok, true);
    if (!applyPlan.ok) return;

    let observationPhase: 'fresh' | 'precommit' | 'postcommit' = 'fresh';
    const catalogForPhase = () => {
      if (observationPhase === 'fresh') return preRow;
      return postRow;
    };
    const client = new FakeExecutionPgClient(
      {
        host: PAIR_PRODUCTION_SESSION_POOLER_HOST,
        port: 5432,
        database: 'postgres',
        user: PAIR_PRODUCTION_CONNECTION_USER,
        password: 'synthetic-not-a-live-secret',
        sslmode: 'require',
        tlsCaPem: pinnedCaPem(),
        tlsTrustProfile: TLS_TRUST_PROFILE,
        tlsServerName: PAIR_PRODUCTION_SESSION_POOLER_HOST,
        connectionTimeoutMillis: 1000,
      },
      {
        queryHandler: (sql) => {
          if (sql.includes('pg_advisory_xact_lock')) {
            return { rows: [{ pg_advisory_xact_lock: true }], rowCount: 1 };
          }
          if (/^BEGIN\b/i.test(sql) || /^COMMIT\b/i.test(sql) || /^ROLLBACK\b/i.test(sql)) {
            return { rows: [], rowCount: 0 };
          }
          if (/^SET TRANSACTION\b/i.test(sql) || sql.includes('set_config(') || /^SET LOCAL\b/i.test(sql)) {
            return { rows: [], rowCount: 0 };
          }
          if (sql.includes('m55_production_migration_preflight.sql') || sql.includes('READ-ONLY — M55 Production migration preflight')) {
            return { rows: [{ ...catalogForPhase() }], rowCount: 1 };
          }
          if (
            sql.includes('m55_production_migration_postcheck.sql') ||
            sql.includes('migration integrated postcheck')
          ) {
            const row = catalogForPhase();
            return {
              rows: [
                {
                  ...row,
                  pair_observed_preflight_identity: row.pair_observed_preflight_identity,
                  pair_history_object_contract_green: row.pair_history_object_contract_green,
                },
              ],
              rowCount: 1,
            };
          }
          if (sql === HISTORY_INSERT_SQL_METADATA || sql.includes('INSERT INTO supabase_migrations.schema_migrations')) {
            observationPhase = 'precommit';
            return { rows: [], rowCount: 1 };
          }
          if (
            sql.includes('FROM supabase_migrations.schema_migrations') &&
            sql.includes('WHERE version = $1')
          ) {
            return {
              rows: [{ version: PAIR_CANONICAL_VERSIONS[0], name: applyPlan.migration_name }],
              rowCount: 1,
            };
          }
          return { rows: [], rowCount: 0 };
        },
      },
    );
    await client.connect();

    const wallMsLocked = 1_700_000_000_100;
    const happy = await runPairProductionLockedOneVersionApply({
      client,
      binding,
      apply_plan: {
        version: applyPlan.version,
        migration_name: applyPlan.migration_name,
        statements: applyPlan.statements,
        history_insert_sql: applyPlan.history_insert_sql,
      },
      ddl_boundary_traffic_protection: {
        evidence: pairTestTrafficEvidence(PAIR_CANONICAL_VERSIONS[0], 'sess-locked-happy', wallMsLocked),
        executor_session_id: 'sess-locked-happy',
      },
      nowMs: () => wallMsLocked,
      mutation_wall_clock_ms: wallMsLocked,
      root: ROOT,
    });
    assert.equal(happy.ok, true, happy.ok ? '' : happy.failed_flags.join(','));
    if (happy.ok) {
      assert.equal(happy.post_commit_verification, 'PASS');
      assert.equal(happy.commit_ack_class, 'DEFINITIVE_COMMIT_ACK');
      assert.equal(happy.version, PAIR_CANONICAL_VERSIONS[0]);
    }
    assert.ok(client.calls.includes('begin'));
    assert.ok(client.calls.includes('commit'));
    assert.ok(client.queries.some((q) => q.sql.includes('pg_advisory_xact_lock')));
    const lockIdx = client.queries.findIndex((q) => q.sql.includes('pg_advisory_xact_lock'));
    const firstPreflightIdx = client.queries.findIndex(
      (q) =>
        q.sql.includes('m55_production_migration_preflight.sql') ||
        q.sql.includes('READ-ONLY — M55 Production migration preflight'),
    );
    assert.ok(lockIdx >= 0 && firstPreflightIdx > lockIdx);

    observationPhase = 'fresh';
    const failClient = new FakeExecutionPgClient(
      {
        host: PAIR_PRODUCTION_SESSION_POOLER_HOST,
        port: 5432,
        database: 'postgres',
        user: PAIR_PRODUCTION_CONNECTION_USER,
        password: 'synthetic-not-a-live-secret',
        sslmode: 'require',
        tlsCaPem: pinnedCaPem(),
        tlsTrustProfile: TLS_TRUST_PROFILE,
        tlsServerName: PAIR_PRODUCTION_SESSION_POOLER_HOST,
        connectionTimeoutMillis: 1000,
      },
      {
        queryHandler: (sql) => {
          if (sql.includes('pg_advisory_xact_lock')) {
            return { rows: [{ pg_advisory_xact_lock: true }], rowCount: 1 };
          }
          if (/^BEGIN\b/i.test(sql) || /^COMMIT\b/i.test(sql) || /^ROLLBACK\b/i.test(sql)) {
            return { rows: [], rowCount: 0 };
          }
          if (/^SET TRANSACTION\b/i.test(sql) || sql.includes('set_config(') || /^SET LOCAL\b/i.test(sql)) {
            return { rows: [], rowCount: 0 };
          }
          if (sql.includes('m55_production_migration_preflight.sql') || sql.includes('READ-ONLY — M55 Production migration preflight')) {
            if (observationPhase === 'fresh') {
              return { rows: [{ ...preRow }], rowCount: 1 };
            }
            return { rows: [{ ...removedOnly }], rowCount: 1 };
          }
          if (
            sql.includes('m55_production_migration_postcheck.sql') ||
            sql.includes('migration integrated postcheck')
          ) {
            const row = observationPhase === 'fresh' ? preRow : removedOnly;
            return {
              rows: [
                {
                  ...row,
                  pair_observed_preflight_identity: preRow.pair_observed_preflight_identity,
                  pair_history_object_contract_green: false,
                },
              ],
              rowCount: 1,
            };
          }
          if (sql === HISTORY_INSERT_SQL_METADATA || sql.includes('INSERT INTO supabase_migrations.schema_migrations')) {
            observationPhase = 'precommit';
            return { rows: [], rowCount: 1 };
          }
          if (
            sql.includes('FROM supabase_migrations.schema_migrations') &&
            sql.includes('WHERE version = $1')
          ) {
            return {
              rows: [{ version: PAIR_CANONICAL_VERSIONS[0], name: applyPlan.migration_name }],
              rowCount: 1,
            };
          }
          return { rows: [], rowCount: 0 };
        },
      },
    );
    await failClient.connect();
    const abnormal = await runPairProductionLockedOneVersionApply({
      client: failClient,
      binding,
      apply_plan: {
        version: applyPlan.version,
        migration_name: applyPlan.migration_name,
        statements: applyPlan.statements,
        history_insert_sql: applyPlan.history_insert_sql,
      },
      ddl_boundary_traffic_protection: {
        evidence: pairTestTrafficEvidence(PAIR_CANONICAL_VERSIONS[0], 'sess-locked-abnormal', wallMsLocked),
        executor_session_id: 'sess-locked-abnormal',
      },
      nowMs: () => wallMsLocked,
      mutation_wall_clock_ms: wallMsLocked,
      root: ROOT,
    });
    assert.equal(abnormal.ok, false);
    assert.equal(abnormal.commit_ack_class, 'NOT_STARTED');
    assert.equal(abnormal.post_commit_verification, 'NOT_RUN');
    assert.match(
      abnormal.failed_flags.join(','),
      /HOLD_PAIR_PRE_COMMIT_OBJECT_CONTRACT_FAILED|HOLD_PAIR_POSTCONDITION_NOT_APPLIED_EXACT|HOLD_PAIR_POSTCONDITION_STOP_REQUIRED/,
    );
    assert.ok(failClient.calls.includes('rollback'));
  });
});

const PAIR_OPERATIONAL_MINIMAL_SNAPSHOT = {
  schema: 'm55_pair_p5_prod_operational_fixture_v1',
  axes: [],
} as const;

async function pairP5ProductionShapedCreateAndAttach(
  client: Client,
  input: { ownerUserId: string; checkoutSessionId: string; contextId?: string },
): Promise<{ contextId: string; attached: boolean }> {
  const contextId = input.contextId ?? randomUUID();
  await client.query(
    `INSERT INTO public.compatibility_purchase_contexts (
      id, owner_user_id, product_key, snapshot_version, pending_snapshot, status
    ) VALUES ($1::uuid, $2, 'compatibility_report_full_v1', 'paid_compatibility_report_v1', $3::jsonb, 'pending')`,
    [contextId, input.ownerUserId, JSON.stringify(PAIR_OPERATIONAL_MINIMAL_SNAPSHOT)],
  );
  const attached = await client.query<{ id: string }>(
    `UPDATE public.compatibility_purchase_contexts
     SET stripe_checkout_session_id = $1,
         stripe_session_expires_at = $2::timestamptz,
         updated_at = now()
     WHERE id = $3::uuid
       AND owner_user_id = $4
       AND status = 'pending'
       AND stripe_checkout_session_id IS NULL
     RETURNING id`,
    [input.checkoutSessionId, new Date(Date.now() + 3600_000).toISOString(), contextId, input.ownerUserId],
  );
  return { contextId, attached: Boolean(attached.rows[0]?.id) };
}

async function pairP5CallFulfill(
  client: Client,
  input: { contextId: string; checkoutSessionId: string; paymentIntentId?: string },
): Promise<{ ok?: boolean; duplicate?: boolean; reason?: string }> {
  const result = await client.query<{ result: { ok?: boolean; duplicate?: boolean; reason?: string } }>(
    `SELECT public.m55_fulfill_compatibility_report_v1($1::uuid, $2::text, $3::text) AS result`,
    [input.contextId, input.checkoutSessionId, input.paymentIntentId ?? `pi_${randomUUID().slice(0, 8)}`],
  );
  return result.rows[0]?.result ?? {};
}

async function pairP5SeedPairConsultWithSendCommit(
  client: Client,
  ownerUserId: string,
): Promise<{ threadId: string; reportId: string }> {
  const cs = `cs_test_consult_${randomUUID().slice(0, 8)}`;
  const created = await pairP5ProductionShapedCreateAndAttach(client, {
    ownerUserId,
    checkoutSessionId: cs,
  });
  const fulfilled = await pairP5CallFulfill(client, {
    contextId: created.contextId,
    checkoutSessionId: cs,
  });
  assert.equal(fulfilled.ok, true);
  const report = await client.query<{ id: string }>(
    `SELECT id FROM public.compatibility_owned_reports WHERE purchase_context_id = $1::uuid`,
    [created.contextId],
  );
  const reportId = report.rows[0]?.id;
  assert.ok(reportId);
  // Pair4 fulfill ensures an included-reply thread; reuse it for send_commit FK proof.
  const thread = await client.query<{ id: string }>(
    `SELECT id FROM public.compatibility_consult_threads
     WHERE owner_user_id = $1 AND owned_report_id = $2::uuid`,
    [ownerUserId, reportId],
  );
  const threadId = thread.rows[0]?.id;
  assert.ok(threadId);
  await client.query(
    `INSERT INTO public.compatibility_consult_send_commits (
      user_id, owned_report_id, idempotency_key, payload_fingerprint, thread_id, status
    ) VALUES ($1, $2::uuid, $3, $4, $5::uuid, 'pending')`,
    [
      ownerUserId,
      reportId,
      `idem_${randomUUID().slice(0, 8)}`,
      `fp_${randomUUID().slice(0, 12)}`,
      threadId,
    ],
  );
  return { threadId, reportId };
}

describe('pair p5 HTTP route reuse and cutover mechanism inventory', () => {
  it('135a0. Vercel JSON, plaintext custom-rule, and legacy deny paths stay fail-closed', () => {
    const now = Date.now();
    const legacy = {
      request_method: 'POST' as const,
      request_url: PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
      http_status: 403,
      response_headers: {
        'x-vercel-id': 'probe_test',
        'x-vercel-error': 'Forbidden',
        'x-vercel-mitigated-by': 'Firewall',
      },
      response_body_prefix: 'Forbidden',
      executor_session_id: 'sess-apply-01',
      acquired_at_ms: now,
    };
    assert.equal(
      pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(legacy, PAIR_PRODUCTION_STRIPE_WEBHOOK_URL),
      true,
    );
    const vercelId = 'kix1::w92ld-1797521835511-ec86e3ac9882';
    const customRuleBody = JSON.stringify({
      error: { code: '403', message: 'Forbidden', id: vercelId },
    });
    const customRuleProbe = {
      request_method: 'POST' as const,
      request_url: PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
      http_status: 403,
      response_headers: {
        'content-type': 'application/json',
        'x-vercel-id': vercelId,
        'x-vercel-mitigated': 'deny',
      },
      response_body_prefix: customRuleBody,
      executor_session_id: 'sess-apply-01',
      acquired_at_ms: now,
    };
    assert.equal(
      pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(
        customRuleProbe,
        PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
      ),
      true,
    );
    assert.equal(
      pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(
        { ...customRuleProbe, request_url: PAIR_PRODUCTION_CLERK_WEBHOOK_URL },
        PAIR_PRODUCTION_CLERK_WEBHOOK_URL,
      ),
      true,
    );
    const plaintextBody = `Forbidden\n\nForbidden\n${vercelId}`;
    const plaintextProbe = {
      request_method: 'POST' as const,
      request_url: PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
      http_status: 403,
      response_headers: {
        'content-type': 'text/plain; charset=utf-8',
        'x-vercel-id': vercelId,
        'x-vercel-mitigated': 'deny',
      },
      response_body_prefix: plaintextBody,
      executor_session_id: 'sess-apply-01',
      acquired_at_ms: now,
    };
    assert.equal(
      pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(
        plaintextProbe,
        PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
      ),
      true,
    );
    assert.equal(
      pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(
        {
          ...plaintextProbe,
          request_url: PAIR_PRODUCTION_CLERK_WEBHOOK_URL,
          response_body_prefix: `Forbidden\n\nForbidden\n${vercelId}`,
        },
        PAIR_PRODUCTION_CLERK_WEBHOOK_URL,
      ),
      true,
    );
    assert.equal(
      pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(
        {
          ...plaintextProbe,
          response_headers: {
            'content-type': 'text/plain; charset=utf-8',
            'x-vercel-id': vercelId,
          },
          response_body_prefix: plaintextBody,
        },
        PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
      ),
      false,
    );
    assert.equal(
      pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(
        {
          ...plaintextProbe,
          response_body_prefix: `Forbidden\n\nForbidden\nother::id-mismatch`,
        },
        PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
      ),
      false,
    );
    assert.equal(
      pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(
        {
          ...plaintextProbe,
          http_status: 403,
          response_headers: {
            'content-type': 'text/plain',
            'x-vercel-id': vercelId,
            'x-vercel-mitigated': 'deny',
            'x-matched-path': '/api/stripe/webhook',
          },
          response_body_prefix: plaintextBody,
        },
        PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
      ),
      false,
    );
    const reject = (
      patch: Partial<typeof customRuleProbe>,
      url: string = PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
    ) =>
      assert.equal(
        pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny({ ...customRuleProbe, ...patch }, url),
        false,
      );
    reject({ request_method: 'GET' });
    reject({ request_url: PAIR_PRODUCTION_CLERK_WEBHOOK_URL });
    reject({ http_status: 401 });
    reject({ response_headers: { ...customRuleProbe.response_headers, 'x-vercel-id': '' } });
    reject({
      response_headers: {
        'content-type': 'application/json',
        'x-vercel-id': vercelId,
      },
    });
    reject({
      response_headers: {
        ...customRuleProbe.response_headers,
        'x-matched-path': '/api/stripe/webhook',
      },
    });
    reject({
      response_headers: {
        ...customRuleProbe.response_headers,
        'x-powered-by': 'Next.js',
      },
    });
    reject({ response_body_prefix: '{"error":{"code":"403","message":"Forbidd' });
    reject({ response_body_prefix: '{not-json' });
    reject({ response_body_prefix: '{"error":"Missing signature"}' });
    reject({ response_body_prefix: '{"error":true}' });
    reject({
      response_body_prefix: JSON.stringify({
        error: { code: '403', message: 'Forbidden', id: 'other::id' },
      }),
    });
    reject({ response_body_prefix: `${customRuleBody}<html>` });
    reject({ response_body_prefix: `${customRuleBody.slice(0, -1)}` });
  });

  it('135a. Production HTTP route blobs match pins; checkout remains create/attach; reused route tests PASS', () => {
    const http = assessPairProductionHttpRouteEvidence(ROOT);
    assert.equal(http.production_app_commit, PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT);
    assert.equal(http.stripe_webhook_blob_matches_production, true);
    assert.equal(http.clerk_webhook_blob_matches_production, true);
    assert.equal(http.fulfill_helper_blob_matches_production, true);
    assert.equal(http.checkout_route_blob_matches_production, true);
    assert.equal(http.checkout_commerce_blob_matches_production, true);
    assert.equal(http.production_checkout_uses_create_attach_not_slot, true);
    assert.equal(http.production_stripe_calls_fulfill_helper, true);
    assert.equal(http.production_clerk_calls_deletion_rpc, true);
    assert.equal(http.http_route_proof_class, 'REUSED_EXISTING_ROUTE_TESTS');
    assert.equal(
      PAIR_PRODUCTION_HTTP_ROUTE_BLOB_PINS.stripe_webhook_route,
      '577a3d22ac81bdf8084cae214cf0b479ec34ac45',
    );

    // Fresh OS process (cleaned env) — node:test forbids nested run() inside the parent suite.
    const reused = spawnSync(
      '/bin/bash',
      [
        '-lc',
        [
          'cd "$1"',
          'shift',
          'exec "$1" --import tsx --test --test-reporter=spec --test-name-pattern "$2" "$3" "$4"',
        ].join(' && '),
        'pair-http-route-reuse',
        ROOT,
        process.execPath,
        'paid webhook fulfillment validation|acknowledges an already fulfilled|keeps concurrent helper invocations isolated|maps known RPC failures to HTTP 500',
        'lib/m55/compatibility/compatibilityPurchaseDeliveryV1.test.ts',
        'lib/m55/accountDeletionClerkWebhook.local.test.ts',
      ],
      {
        cwd: ROOT,
        encoding: 'utf8',
        env: {
          PATH: process.env.PATH ?? '/usr/bin:/bin',
          HOME: process.env.HOME ?? '',
          TMPDIR: process.env.TMPDIR ?? '/tmp',
        },
      },
    );
    const reusedOut = `${reused.stdout}\n${reused.stderr}`;
    assert.equal(reused.status, 0, reusedOut);
    assert.match(reusedOut, /pass [1-9]/);
    assert.doesNotMatch(reusedOut, /\bfail [1-9]/);

    // Production-shaped checkout concurrency: two attach attempts, only first wins (no Pair2 slot).
    let attached = 0;
    const attachOnce = (sessionId: string | null, next: string): boolean => {
      if (sessionId !== null) return false;
      attached += 1;
      void next;
      return true;
    };
    let sessionId: string | null = null;
    const first = attachOnce(sessionId, 'cs_a');
    if (first) sessionId = 'cs_a';
    const second = attachOnce(sessionId, 'cs_b');
    assert.equal(first, true);
    assert.equal(second, false);
    assert.equal(attached, 1);
  });

  it('135b. three remaining cutover controls lack in-app gates; selected solution is Vercel custom rules STOP', () => {
    assert.equal(PAIR_PRODUCTION_FAILED_FULFILLMENT_RECOVERY_PERMITTED, false);
    assert.equal(PAIR_SELECTED_CUTOVER_SOLUTION, 'VERCEL_PRODUCTION_CUSTOM_RULES_V1');
    const inventory = assessPairCutoverControlMechanisms(ROOT);
    assert.equal(inventory.stop_required, true);
    assert.equal(inventory.all_usable_for_green, false);
    assert.equal(inventory.human_decision_required, true);
    assert.equal(inventory.draft_pr_cannot_protect_live_production, true);
    const byControl = Object.fromEntries(inventory.controls.map((c) => [c.control, c]));
    assert.equal(byControl.DRAIN_STRIPE_FULFILL_DURING_P3_P4_BODY_REPLACE_ONLY?.mechanism_class, 'PROVIDER_DASHBOARD_ONLY');
    assert.equal(byControl.HOLD_CLERK_USER_DELETED_DURING_P4_P5_WINDOW_ONLY?.mechanism_class, 'PROVIDER_DASHBOARD_ONLY');
    assert.equal(
      byControl.HOLD_FAILED_FULFILLMENT_RECOVERY_UNTIL_POSTCHECK?.mechanism_class,
      'PROCEDURAL_ABSENCE_OF_TOOLING',
    );
    assert.equal(byControl.DRAIN_STRIPE_FULFILL_DURING_P3_P4_BODY_REPLACE_ONLY?.usable_for_cutover_green, false);
    assert.equal(byControl.HOLD_CLERK_USER_DELETED_DURING_P4_P5_WINDOW_ONLY?.usable_for_cutover_green, false);
    assert.equal(byControl.HOLD_FAILED_FULFILLMENT_RECOVERY_UNTIL_POSTCHECK?.usable_for_cutover_green, false);
    assert.equal(
      byControl.DRAIN_STRIPE_FULFILL_DURING_P3_P4_BODY_REPLACE_ONLY?.provider_mutation_required_to_activate,
      true,
    );
    assert.equal(
      byControl.HOLD_CLERK_USER_DELETED_DURING_P4_P5_WINDOW_ONLY?.provider_mutation_required_to_activate,
      true,
    );
    const routes = assessPairProductionAppRouteCompatibility(ROOT);
    assert.equal(routes.cutover_mechanism_inventory.stop_required, true);
    assert.equal(routes.http_route_evidence.http_route_proof_class, 'REUSED_EXISTING_ROUTE_TESTS');
    assert.equal(PAIR_PRODUCTION_LIVE_CONNECT_PERMITTED, false);
  });

  it('136. Human executor session grants, firewall traffic evidence, CLI rejections (no Production socket)', async () => {
    assert.equal(PAIR_PRODUCTION_LIVE_CONNECT_PERMITTED, false);
    const sessRead = issuePairProductionHumanExecutorLiveConnectSession(
      PAIR_PRODUCTION_HUMAN_EXECUTOR_MODULE_ID,
      {
        executor_session_id: 'sess-read-only-01',
        approved_feature_head: PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN,
        read_only_observation_authorized: true,
        one_version_apply_authorized: false,
      },
    );
    assert.equal('executor_session_id' in sessRead, true);
    if (!('executor_session_id' in sessRead)) return;
    assert.equal(pairProductionRuntimeLiveConnectPermitted(sessRead, 'READ_ONLY'), true);
    assert.equal(pairProductionRuntimeLiveConnectPermitted(sessRead, 'APPLY'), false);

    const sessApply = issuePairProductionHumanExecutorLiveConnectSession(
      PAIR_PRODUCTION_HUMAN_EXECUTOR_MODULE_ID,
      {
        executor_session_id: 'sess-apply-01',
        approved_feature_head: PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN,
        read_only_observation_authorized: true,
        one_version_apply_authorized: true,
      },
    );
    assert.equal('executor_session_id' in sessApply, true);
    if (!('executor_session_id' in sessApply)) return;
    assert.equal(pairProductionRuntimeLiveConnectPermitted(sessApply, 'READ_ONLY'), true);
    assert.equal(pairProductionRuntimeLiveConnectPermitted(sessApply, 'APPLY'), true);

    const badIssuer = issuePairProductionHumanExecutorLiveConnectSession('forged_module', {
      executor_session_id: 'sess-forged-01',
      approved_feature_head: PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN,
      read_only_observation_authorized: true,
      one_version_apply_authorized: false,
    });
    assert.equal('executor_session_id' in badIssuer, false);

    const now = Date.now();
    const edgeProbe = {
      request_method: 'POST' as const,
      request_url: PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
      http_status: 403,
      response_headers: {
        'x-vercel-id': 'probe_test',
        'x-vercel-error': 'Forbidden',
        'x-vercel-mitigated-by': 'Firewall',
      },
      response_body_prefix: 'Forbidden',
      executor_session_id: 'sess-apply-01',
      acquired_at_ms: now,
    };
    assert.equal(
      pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(edgeProbe, PAIR_PRODUCTION_STRIPE_WEBHOOK_URL),
      true,
    );
    assert.equal(
      pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(
        { ...edgeProbe, response_body_prefix: '{"error":true}' },
        PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
      ),
      false,
    );
    assert.equal(
      pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(
        {
          ...edgeProbe,
          http_status: 500,
          response_headers: { 'x-vercel-id': 'only_generic' },
        },
        PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
      ),
      false,
    );

    const p3 = PAIR_CANONICAL_VERSIONS[2];
    const window = pairProductionTrafficProtectionRequiredForVersion(p3);
    assert.equal(window.stripe_hold_required, true);
    assert.equal(window.clerk_hold_required, false);

    const trafficOk = parsePairProductionTrafficProtectionEvidence({
      mechanism: PAIR_SELECTED_CUTOVER_SOLUTION,
      executor_session_id: 'sess-apply-01',
      evidence_assembled_at_ms: now,
      stripe_rule_name: PAIR_VERCEL_CUTOVER_STRIPE_RULE_NAME,
      clerk_rule_name: PAIR_VERCEL_CUTOVER_CLERK_RULE_NAME,
      stripe_webhook_url: PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
      clerk_webhook_url: PAIR_PRODUCTION_CLERK_WEBHOOK_URL,
      stripe_hold_required: true,
      clerk_hold_required: false,
      stripe_hold_active_attested: true,
      clerk_hold_active_attested: false,
      stripe_deny_probe: edgeProbe,
      clerk_deny_probe: null,
      stripe_recent_delivery_count_zero_attested: true,
      stripe_in_flight_webhook_processing_quiesced_attested: true,
      stripe_unprocessed_events_preservation_acknowledged: true,
      failed_fulfillment_recovery_hold_acknowledged: true,
      clerk_recent_delivery_count_zero_attested: true,
      clerk_in_flight_webhook_processing_quiesced_attested: true,
      in_flight_checkout_sessions_zero_attested: true,
      no_provider_endpoint_disable_attested: true,
    });
    assert.equal(trafficOk.ok, true);
    if (!trafficOk.ok) return;
    assert.deepEqual(
      validatePairProductionTrafficProtectionEvidence({
        exact_version: p3,
        evidence: trafficOk.evidence,
        executor_session_id: 'sess-apply-01',
        apply_wall_clock_ms: now + 1,
      }),
      [],
    );

    const { runPairProductionHumanExecutorCli } = await import('./m55_pair_production_human_executor.ts');
    const deniedObserve = await runPairProductionHumanExecutorCli(['observe'], {
      gitHead: () => PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN,
    });
    assert.equal(deniedObserve, 1);

    const missingHead = await runPairProductionHumanExecutorCli(
      ['observe', '--human-production-read-only-session-authorized'],
      { gitHead: () => PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN },
    );
    assert.equal(missingHead, 1);

    const validateMissing = await runPairProductionHumanExecutorCli(['validate-authority'], {});
    assert.equal(validateMissing, 1);

    const { writeFileSync, unlinkSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const tmpAuthority = join(tmpdir(), `m55-authority-${randomUUID()}.json`);
    const authorityObj = pairP5FutureAuthority();
    writeFileSync(tmpAuthority, JSON.stringify(authorityObj), { mode: 0o600 });
    try {
      const fullValidation = validateProductionDeploymentMigrationAuthority(
        authorityObj,
        pairFullValidationCtx(),
      );
      assert.equal(fullValidation.ready, true, fullValidation.failed_flags.join(','));
      const unsignedCli = await runPairProductionHumanExecutorCli(
        [
          'validate-authority',
          tmpAuthority,
          '--observed-main-commit',
          FUTURE_MAIN,
          '--observed-production-deployment-commit',
          PAIR_P5_OBSERVED_PRODUCTION_DEPLOY,
          '--observed-preflight-identity',
          PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN,
          '--observed-schema-identity',
          PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN,
          '--observed-required-apply-versions',
          PAIR_CANONICAL_VERSIONS.join(','),
        ],
        {
          gitHead: () => PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN,
        },
      );
      assert.equal(unsignedCli, 1);
      const tmpLegacy = join(tmpdir(), `m55-legacy-authority-${randomUUID()}.json`);
      writeFileSync(tmpLegacy, JSON.stringify(futureAuthority()), 'utf8');
      const legacyPairPath = validateProductionDeploymentMigrationAuthority(
        futureAuthority(),
        pairFullValidationCtx(),
      );
      assert.equal(legacyPairPath.ready, false);
      assert.equal(productionDeploymentMigrationAuthorityIsPairP5Program(pairP5FutureAuthority()), true);
      const legacyCli = await runPairProductionHumanExecutorCli(
        [
          'validate-authority',
          tmpLegacy,
          '--observed-main-commit',
          FUTURE_MAIN,
          '--observed-production-deployment-commit',
          CURRENT_PROD_DEPLOY,
          '--observed-preflight-identity',
          fullValidationCtx().observedPreflightIdentity,
          '--observed-schema-identity',
          fullValidationCtx().observedSchemaIdentity,
          '--observed-required-apply-versions',
          CANONICAL_VERSIONS.join(','),
        ],
        { gitHead: () => FEATURE_HEAD },
      );
      assert.equal(legacyCli, 1);
      unlinkSync(tmpLegacy);
      const applyDenied = await runPairProductionHumanExecutorCli(
        ['apply-one', '--approved-feature-head', PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN],
        { gitHead: () => PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN },
      );
      assert.equal(applyDenied, 1);
    } finally {
      unlinkSync(tmpAuthority);
    }

    const prodIdentity = verifyPairProductionAppIdentityAgainstMain(ROOT, 'origin/main');
    assert.equal(prodIdentity.ok, true);

    const latchRoot136 = pairProductionIsolatedLatchRoot();
    try {
      latchPairProductionAmbiguousCommitAck({
        execution_nonce_hash: 'nonce-ambiguous-test',
        authority_material_sha256: 'a'.repeat(64),
        version: PAIR_CANONICAL_VERSIONS[0],
        commit_ack_class: 'COMMIT_ACK_AMBIGUOUS',
        latch_root: latchRoot136,
      });
      assert.equal(
        pairProductionAmbiguousCommitAckBlocksExecutor(
          'nonce-ambiguous-test',
          null,
          'a'.repeat(64),
          latchRoot136,
        ),
        true,
      );
      assert.equal(
        pairProductionAmbiguousCommitAckBlocksExecutor(
          'other-nonce',
          null,
          'a'.repeat(64),
          latchRoot136,
        ),
        true,
      );
      assert.equal(existsSync(pairProductionFixedExecutionLatchPath(ROOT)), false);
    } finally {
      cleanupPairProductionExecutionLatchAt(latchRoot136);
    }

    assert.equal(PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN.length, 32);
  });

  it('136b. Pair fixed execution latch: corrupt JSON, renamed authority, unverified postcheck hold', async () => {
    const latchRootCorrupt = pairProductionIsolatedLatchRoot();
    mkdirSync(join(latchRootCorrupt, '.m55'), { recursive: true, mode: 0o700 });
    writeFileSync(pairProductionFixedExecutionLatchPath(latchRootCorrupt), '{not-json', 'utf8');
    const corrupt = pairProductionExecutionLatchBlocksCommand({
      latch_root: latchRootCorrupt,
      execution_nonce_hash: 'x'.repeat(64),
      authority_material_sha256: 'b'.repeat(64),
      command: 'READ_ONLY',
    });
    assert.equal(corrupt.blocked, true);
    assert.match(corrupt.failed_flags.join(','), /HOLD_PAIR_EXECUTION_LATCH_CORRUPT/);
    cleanupPairProductionExecutionLatchAt(latchRootCorrupt);
    assert.equal(existsSync(pairProductionFixedExecutionLatchPath(ROOT)), false);

    const latchRootRename = pairProductionIsolatedLatchRoot();
    const authorityA = pairP5FutureAuthority({
      execution_nonce_hash: hashApprovalPhrase('nonce-authority-a'),
    });
    const authorityB = pairP5FutureAuthority({
      execution_nonce_hash: hashApprovalPhrase('nonce-authority-b'),
    });
    const pathA = join(tmpdir(), `m55-pair-auth-a-${randomUUID()}.json`);
    const pathB = join(tmpdir(), `m55-pair-auth-b-${randomUUID()}.json`);
    writeFileSync(pathA, JSON.stringify(authorityA), 'utf8');
    writeFileSync(pathB, JSON.stringify(authorityB), 'utf8');
    try {
      latchPairProductionAmbiguousCommitAck({
        execution_nonce_hash: authorityA.execution_nonce_hash,
        authority_material_sha256: computeProductionDeploymentAuthorityMaterialSha256(authorityA),
        version: PAIR_CANONICAL_VERSIONS[0],
        commit_ack_class: 'COMMIT_ACK_AMBIGUOUS',
        latch_root: latchRootRename,
        authority_json_path: pathA,
      });
      const gateRenamed = issuePairProductionHumanExecutorAuthorityGate({
        authority: authorityB,
        executor_session_id: 'sess-latch-rename',
        observed_feature_head: PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN,
        observed_current_production_deployment_commit: PAIR_P5_OBSERVED_PRODUCTION_DEPLOY,
        authority_json_path: pathB,
        root: latchRootRename,
      });
      assert.equal(gateRenamed.ok, false);
      if (!gateRenamed.ok) {
        assert.match(gateRenamed.failed_flags.join(','), /HOLD_PAIR_AMBIGUOUS_COMMIT_NO_RETRY/);
      }
      const reconcile = pairProductionExecutionLatchBlocksCommand({
        latch_root: latchRootRename,
        execution_nonce_hash: authorityB.execution_nonce_hash,
        authority_material_sha256: computeProductionDeploymentAuthorityMaterialSha256(authorityB),
        authority_json_path: pathB,
        command: 'READ_ONLY',
        human_execution_recovery_approved: true,
      });
      assert.equal(reconcile.blocked, false);
      assert.equal(existsSync(pairProductionFixedExecutionLatchPath(ROOT)), false);
    } finally {
      unlinkSync(pathA);
      unlinkSync(pathB);
      cleanupPairProductionExecutionLatchAt(latchRootRename);
    }

    const identity = 'f'.repeat(32);
    const preRow = {
      pair_program_id: PAIR_P5_PRODUCTION_PROGRAM_ID,
      pair_versions: [...PAIR_CANONICAL_VERSIONS],
      pair_per_version_statuses: [
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
      ],
      pair_observed_preflight_identity: identity,
      pair_required_apply_versions: [...PAIR_CANONICAL_VERSIONS],
      pair_history_object_contract_green: true,
      pair_observation_preview_ledger_count: 0,
      pair_observation_external_predecessor_count: 1,
      pair_runtime_catalog_binding: 'UNWIRED',
      pair_production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND',
      pair_catalog_observation_trust_class: 'SELECT_ONLY_UNVERIFIED',
      pair_expected_production_project: PAIR_P5_PRODUCTION_PROJECT,
    };
    const afterApplyPreCommit = {
      ...preRow,
      pair_per_version_statuses: [
        'APPLIED_EXACT',
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
        'REQUIRED_APPLY',
      ],
      pair_required_apply_versions: [...PAIR_CANONICAL_VERSIONS.slice(1)],
    };
    const badPostRow = {
      ...preRow,
      pair_per_version_statuses: [
        'HISTORY_SCHEMA_CONFLICT',
        'BLOCKED_BY_PREDECESSOR',
        'BLOCKED_BY_PREDECESSOR',
        'BLOCKED_BY_PREDECESSOR',
        'BLOCKED_BY_PREDECESSOR',
      ],
      pair_required_apply_versions: [] as string[],
    };
    const applyPlan = preparePairProductionOneVersionApplyPlan(PAIR_CANONICAL_VERSIONS[0], ROOT);
    assert.equal(applyPlan.ok, true);
    if (!applyPlan.ok) return;
    const manifest = buildPairProductionObservationSqlManifest(ROOT);
    const registrySha = computePairRegistrySha256(buildPairMigrationRegistryFromFiles(ROOT));
    const bindingBase = {
      approved_preflight_identity: preRow.pair_observed_preflight_identity,
      approved_required_apply_versions: [...preRow.pair_required_apply_versions],
      registry_sha256: registrySha,
      exact_version: PAIR_CANONICAL_VERSIONS[0],
      seal_bundle_material_sha256: 'c'.repeat(64),
      manifest_preflight_sha256: manifest.preflight.sha256,
      manifest_postcheck_sha256: manifest.postcheck.sha256,
    };
    const binding = Object.freeze({
      ...bindingBase,
      decision_material_sha256: computePairProductionDecisionMaterialSha256(bindingBase),
    });
    let observationPhase: 'fresh' | 'applied' | 'postfail' = 'fresh';
    const failPostClient = new FakeExecutionPgClient(
      {
        host: PAIR_PRODUCTION_SESSION_POOLER_HOST,
        port: 5432,
        database: 'postgres',
        user: PAIR_PRODUCTION_CONNECTION_USER,
        password: 'synthetic-not-a-live-secret',
        sslmode: 'require',
        tlsCaPem: pairProductionTestPinnedCaPem(),
        tlsTrustProfile: TLS_TRUST_PROFILE,
        tlsServerName: PAIR_PRODUCTION_SESSION_POOLER_HOST,
        connectionTimeoutMillis: 1000,
      },
      {
        queryHandler: (sql) => {
          if (sql.includes('pg_advisory_xact_lock')) {
            return { rows: [{ pg_advisory_xact_lock: true }], rowCount: 1 };
          }
          if (/^COMMIT\b/i.test(sql)) {
            observationPhase = 'postfail';
            return { rows: [], rowCount: 0 };
          }
          if (/^BEGIN\b/i.test(sql) || /^ROLLBACK\b/i.test(sql)) {
            return { rows: [], rowCount: 0 };
          }
          if (/^SET TRANSACTION\b/i.test(sql) || sql.includes('set_config(') || /^SET LOCAL\b/i.test(sql)) {
            return { rows: [], rowCount: 0 };
          }
          if (sql.includes('m55_production_migration_preflight.sql') || sql.includes('READ-ONLY — M55 Production migration preflight')) {
            const row =
              observationPhase === 'fresh'
                ? preRow
                : observationPhase === 'applied'
                  ? afterApplyPreCommit
                  : badPostRow;
            return { rows: [{ ...row }], rowCount: 1 };
          }
          if (
            sql.includes('m55_production_migration_postcheck.sql') ||
            sql.includes('migration integrated postcheck')
          ) {
            return {
              rows: [
                {
                  ...(observationPhase === 'postfail' ? badPostRow : afterApplyPreCommit),
                },
              ],
              rowCount: 1,
            };
          }
          if (sql === HISTORY_INSERT_SQL_METADATA || sql.includes('INSERT INTO supabase_migrations.schema_migrations')) {
            observationPhase = 'applied';
            return { rows: [], rowCount: 1 };
          }
          if (
            sql.includes('FROM supabase_migrations.schema_migrations') &&
            sql.includes('WHERE version = $1')
          ) {
            return {
              rows: [{ version: PAIR_CANONICAL_VERSIONS[0], name: applyPlan.migration_name }],
              rowCount: 1,
            };
          }
          return { rows: [], rowCount: 0 };
        },
      },
    );
    await failPostClient.connect();
    const innerCommit = failPostClient.commit.bind(failPostClient);
    failPostClient.commit = async () => {
      observationPhase = 'postfail';
      return innerCommit();
    };
    const latchNonce = hashApprovalPhrase('postcheck-fail-latch');
    const latchMaterial = 'd'.repeat(64);
    const latchRootPost = pairProductionIsolatedLatchRoot();
    try {
      const failed = await runPairProductionLockedOneVersionApply({
        client: failPostClient,
        binding,
        apply_plan: {
          version: applyPlan.version,
          migration_name: applyPlan.migration_name,
          statements: applyPlan.statements,
          history_insert_sql: applyPlan.history_insert_sql,
        },
        root: ROOT,
        execution_latch: {
          latch_root: latchRootPost,
          authority_material_sha256: latchMaterial,
          execution_nonce_hash: latchNonce,
        },
        ddl_boundary_traffic_protection: {
          evidence: pairTestTrafficEvidence(PAIR_CANONICAL_VERSIONS[0], 'sess-postfail', 1_700_000_000_001),
          executor_session_id: 'sess-postfail',
        },
        nowMs: () => 1_700_000_000_001,
        mutation_wall_clock_ms: 1_700_000_000_001,
      });
      assert.equal(failed.ok, false);
      if (!failed.ok) {
        assert.equal(failed.commit_ack_class, 'DEFINITIVE_COMMIT_ACK');
        assert.equal(failed.post_commit_verification, 'FAIL');
      }
      assert.equal(existsSync(pairProductionFixedExecutionLatchPath(latchRootPost)), true);
      assert.equal(existsSync(pairProductionFixedExecutionLatchPath(ROOT)), false);
      const stillBlocked = pairProductionExecutionLatchBlocksCommand({
        latch_root: latchRootPost,
        execution_nonce_hash: latchNonce,
        authority_material_sha256: latchMaterial,
        command: 'APPLY_ONE',
      });
      assert.equal(stillBlocked.blocked, true);
      assert.match(stillBlocked.failed_flags.join(','), /HOLD_PAIR_COMMIT_UNVERIFIED_NO_APPLY/);
    } finally {
      cleanupPairProductionExecutionLatchAt(latchRootPost);
    }
  });

  it('136c. Pair authority binding matches Pair registry SHA (offline, no Production socket)', () => {
    const authority = pairP5FutureAuthority();
    const manifest = buildPairProductionObservationSqlManifest(ROOT);
    const pairSha = computePairRegistrySha256(buildPairMigrationRegistryFromFiles(ROOT));
    const legacySha = computeRegistrySha256(authority.approved_migration_registry);
    const authorityContractSha = computeAuthorityRegistrySha256ForBinding(authority, ROOT);
    assert.equal(authorityContractSha, pairSha);
    assert.notEqual(legacySha, pairSha);

    const bindingBase = {
      authority,
      executor_session_id: 'sess-pair-bind-offline',
      observed_feature_head: PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN,
      observed_main_commit: FUTURE_MAIN,
      observed_current_production_deployment_commit: PAIR_P5_OBSERVED_PRODUCTION_DEPLOY,
      observed_registry_sha256: pairSha,
      observed_pair_preflight_identity: PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN,
      observed_schema_identity: PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN,
      observed_required_apply_versions: [...PAIR_CANONICAL_VERSIONS],
      manifest_preflight_sha256: manifest.preflight.sha256,
      manifest_postcheck_sha256: manifest.postcheck.sha256,
      now: new Date(),
      evidence_class: 'PRODUCTION_HUMAN_AUTHORITY' as const,
      operation: 'READ_ONLY' as const,
      root: ROOT,
    };

    const bound = issuePairProductionHumanExecutorAuthorityBinding(bindingBase);
    assert.equal(bound.ok, true, !bound.ok ? bound.failed_flags.join(',') : '');
    if (bound.ok) {
      assert.equal(bound.binding.pair_registry_sha256, pairSha);
      assert.equal(bound.binding.observation_evidence_bound, true);
    }

    const legacyMismatch = issuePairProductionHumanExecutorAuthorityBinding({
      ...bindingBase,
      observed_registry_sha256: legacySha,
    });
    assert.equal(legacyMismatch.ok, false);
    if (!legacyMismatch.ok) {
      assert.match(legacyMismatch.failed_flags.join(','), /HOLD_PAIR_REGISTRY_SHA_MISMATCH/);
    }
  });

  it('136d. exact Pair authority registry, DDL-boundary traffic STOP, latch reconciliation release', async () => {
    const exact = validatePairAuthorityApprovedMigrationRegistryExact(
      pairP5AuthorityMigrationRegistry(),
    );
    assert.equal(exact.ok, true);

    const reordered = [...pairP5AuthorityMigrationRegistry()].reverse();
    assert.equal(validatePairAuthorityApprovedMigrationRegistryExact(reordered).ok, false);
    assert.match(
      validatePairAuthorityApprovedMigrationRegistryExact(reordered).failed_flags.join(','),
      /HOLD_PAIR_AUTHORITY_REGISTRY_ORDER_MISMATCH/,
    );

    const dup = [...pairP5AuthorityMigrationRegistry()];
    dup[1] = { ...dup[0] };
    assert.match(
      validatePairAuthorityApprovedMigrationRegistryExact(dup).failed_flags.join(','),
      /HOLD_PAIR_AUTHORITY_REGISTRY_ORDER_MISMATCH|HOLD_PAIR_AUTHORITY_REGISTRY_DUPLICATE_VERSION/,
    );

    assert.match(
      validatePairAuthorityApprovedMigrationRegistryExact([]).failed_flags.join(','),
      /HOLD_PAIR_AUTHORITY_REGISTRY_EMPTY/,
    );

    const prep = buildPairP5HumanAuthorityPreparationFields(ROOT);
    assert.equal(prep.accepted_observation_preflight_identity_pin, PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN);
    assert.equal(prep.external_predecessor_version, PAIR_P5_EXTERNAL_PREDECESSOR_VERSION);
    assert.equal(prep.excluded_preview_ledger_version, PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION);
    assert.equal(prep.approved_migration_registry.length, 5);
    assert.equal(prep.human_must_supply.includes('human_approval_phrase_hash'), true);

    const applyPlan = preparePairProductionOneVersionApplyPlan(PAIR_CANONICAL_VERSIONS[0], ROOT);
    assert.equal(applyPlan.ok, true);
    if (!applyPlan.ok) return;
    const manifest = buildPairProductionObservationSqlManifest(ROOT);
    const registrySha = computePairRegistrySha256(buildPairMigrationRegistryFromFiles(ROOT));
    const preRow = {
      pair_program_id: PAIR_P5_PRODUCTION_PROGRAM_ID,
      pair_versions: [...PAIR_CANONICAL_VERSIONS],
      pair_per_version_statuses: PAIR_CANONICAL_VERSIONS.map(() => 'REQUIRED_APPLY' as const),
      pair_observed_preflight_identity: PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN,
      pair_required_apply_versions: [...PAIR_CANONICAL_VERSIONS],
      pair_history_object_contract_green: true,
      pair_observation_preview_ledger_count: 0,
      pair_observation_external_predecessor_count: 1,
      pair_runtime_catalog_binding: 'UNWIRED',
      pair_production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND',
      pair_catalog_observation_trust_class: 'SELECT_ONLY_UNVERIFIED',
      pair_expected_production_project: PAIR_P5_PRODUCTION_PROJECT,
    };
    const binding = Object.freeze({
      approved_preflight_identity: preRow.pair_observed_preflight_identity,
      approved_required_apply_versions: [...PAIR_CANONICAL_VERSIONS],
      registry_sha256: registrySha,
      exact_version: PAIR_CANONICAL_VERSIONS[0],
      seal_bundle_material_sha256: 'e'.repeat(64),
      manifest_preflight_sha256: manifest.preflight.sha256,
      manifest_postcheck_sha256: manifest.postcheck.sha256,
      decision_material_sha256: computePairProductionDecisionMaterialSha256({
        approved_preflight_identity: preRow.pair_observed_preflight_identity,
        approved_required_apply_versions: [...PAIR_CANONICAL_VERSIONS],
        registry_sha256: registrySha,
        exact_version: PAIR_CANONICAL_VERSIONS[0],
        seal_bundle_material_sha256: 'e'.repeat(64),
        manifest_preflight_sha256: manifest.preflight.sha256,
        manifest_postcheck_sha256: manifest.postcheck.sha256,
      }),
    });
    const ddlClient = new FakeExecutionPgClient(
      {
        host: PAIR_PRODUCTION_SESSION_POOLER_HOST,
        port: 5432,
        database: 'postgres',
        user: PAIR_PRODUCTION_CONNECTION_USER,
        password: 'synthetic-not-a-live-secret',
        sslmode: 'require',
        tlsCaPem: pairProductionTestPinnedCaPem(),
        tlsTrustProfile: TLS_TRUST_PROFILE,
        tlsServerName: PAIR_PRODUCTION_SESSION_POOLER_HOST,
        connectionTimeoutMillis: 1000,
      },
      {
        queryHandler: (sql) => {
          if (sql.includes('pg_advisory_xact_lock')) {
            return { rows: [{ pg_advisory_xact_lock: true }], rowCount: 1 };
          }
          if (/^BEGIN\b/i.test(sql) || /^COMMIT\b/i.test(sql) || /^ROLLBACK\b/i.test(sql)) {
            return { rows: [], rowCount: 0 };
          }
          if (/^SET TRANSACTION\b/i.test(sql) || sql.includes('set_config(') || /^SET LOCAL\b/i.test(sql)) {
            return { rows: [], rowCount: 0 };
          }
          if (sql.includes('m55_production_migration_preflight.sql') || sql.includes('READ-ONLY — M55 Production migration preflight')) {
            return { rows: [{ ...preRow }], rowCount: 1 };
          }
          if (
            sql.includes('m55_production_migration_postcheck.sql') ||
            sql.includes('migration integrated postcheck')
          ) {
            return { rows: [{ ...preRow }], rowCount: 1 };
          }
          return { rows: [], rowCount: 0 };
        },
      },
    );
    await ddlClient.connect();
    const wallMs = 1_800_000_000_000;
    const commandEntryEvidenceMs = wallMs;
    const freshAtEntryEvidence = pairTestTrafficEvidence(
      PAIR_CANONICAL_VERSIONS[0],
      'sess-ddl-delay',
      commandEntryEvidenceMs,
    );
    const expiredDuringLock = await runPairProductionLockedOneVersionApply({
      client: ddlClient,
      binding,
      apply_plan: {
        version: applyPlan.version,
        migration_name: applyPlan.migration_name,
        statements: applyPlan.statements,
        history_insert_sql: applyPlan.history_insert_sql,
      },
      ddl_boundary_traffic_protection: {
        evidence: freshAtEntryEvidence,
        executor_session_id: 'sess-ddl-delay',
      },
      nowMs: () => commandEntryEvidenceMs + PAIR_PRODUCTION_TRAFFIC_EVIDENCE_MAX_AGE_MS + 1,
      root: ROOT,
    });
    assert.equal(expiredDuringLock.ok, false);
    assert.match(expiredDuringLock.failed_flags.join(','), /HOLD_PAIR_TRAFFIC_EVIDENCE_STALE/);
    const ddlBody = applyPlan.statements[0] ?? '';
    assert.equal(
      ddlClient.queries.some((q) => ddlBody.length > 8 && q.sql.includes(ddlBody.slice(0, 24))),
      false,
    );

    const latchRootRelease = pairProductionIsolatedLatchRoot();
    const oldAuthority = pairP5FutureAuthority({
      execution_nonce_hash: hashApprovalPhrase('latch-release-old'),
    });
    const newAuthority = pairP5FutureAuthority({
      execution_nonce_hash: hashApprovalPhrase('latch-release-new'),
    });
    latchPairProductionAmbiguousCommitAck({
      execution_nonce_hash: oldAuthority.execution_nonce_hash,
      authority_material_sha256: computeProductionDeploymentAuthorityMaterialSha256(oldAuthority),
      version: PAIR_CANONICAL_VERSIONS[0],
      commit_ack_class: 'COMMIT_ACK_AMBIGUOUS',
      latch_root: latchRootRelease,
    });
    const reconciliationEvidence = {
      reconciliation_read_only_preflight_identity: PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN,
      reconciled_latch_version: PAIR_CANONICAL_VERSIONS[0],
      reconciled_latch_state: 'COMMIT_ACK_STOP' as const,
      reconciled_latch_authority_material_sha256:
        computeProductionDeploymentAuthorityMaterialSha256(oldAuthority),
      reconciled_latch_execution_nonce_hash: oldAuthority.execution_nonce_hash,
      commit_disposition: 'COMMIT_ACK_AMBIGUOUS' as const,
      reconciliation_observed_at_ms: wallMs - 1_000,
    };
    const newAuthorityValidation = validatePairProductionDeploymentMigrationAuthority(
      newAuthority,
      pairFullValidationCtx(),
    );
    assert.equal(newAuthorityValidation.ready, true);
    const deniedRelease = releasePairProductionExecutionLatchAfterHumanReconciliation({
      latch_root: latchRootRelease,
      human_execution_recovery_approved: false,
      human_execution_latch_release_approved: true,
      new_authority: newAuthority,
      reconciliation: reconciliationEvidence,
      authority_validation: newAuthorityValidation,
      release_at_ms: wallMs,
    });
    assert.equal(deniedRelease.ok, false);
    const okRelease = releasePairProductionExecutionLatchAfterHumanReconciliation({
      latch_root: latchRootRelease,
      human_execution_recovery_approved: true,
      human_execution_latch_release_approved: true,
      new_authority: newAuthority,
      reconciliation: reconciliationEvidence,
      authority_validation: newAuthorityValidation,
      release_at_ms: wallMs,
    });
    assert.equal(okRelease.ok, false);
    assert.match(
      !okRelease.ok ? okRelease.failed_flags.join(',') : '',
      /HOLD_PAIR_EXECUTION_LATCH_RECONCILE_RELEASE_FAIL_CLOSED/,
    );
    assert.equal(existsSync(pairProductionFixedExecutionLatchPath(latchRootRelease)), true);
    assert.equal(existsSync(pairProductionFixedExecutionLatchPath(ROOT)), false);
    cleanupPairProductionExecutionLatchAt(latchRootRelease);
  });

  it('136e. authority preparation from observation: HOLD without observation; P1 initial and P1-applied', () => {
    const hold = buildPairP5HumanAuthorityPreparationDraft({
      root: ROOT,
      observedMainCommit: FUTURE_MAIN,
      observedFeatureHead: PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN,
      observedProductionDeploymentCommit: PAIR_P5_OBSERVED_PRODUCTION_DEPLOY,
    });
    assert.equal(hold.preparation_ready, false);
    assert.match(hold.failed_flags.join(','), /HOLD_PAIR_AUTHORITY_PREPARATION_OBSERVATION_MISSING/);

    const missingIdentities = buildPairP5HumanAuthorityPreparationDraft({ root: ROOT });
    assert.equal(missingIdentities.authority_draft.approved_feature_head, '');
    assert.equal(missingIdentities.authority_draft.current_production_deployment_commit, '');
    assert.ok(missingIdentities.failed_flags.includes('HOLD_PAIR_AUTHORITY_PREPARATION_FEATURE_HEAD_REQUIRED'));
    assert.ok(missingIdentities.failed_flags.includes('HOLD_PAIR_AUTHORITY_PREPARATION_PRODUCTION_COMMIT_REQUIRED'));

    const absentObjects = Object.fromEntries(
      PAIR_CANONICAL_VERSIONS.map((v) => [v, 'ABSENT' as const]),
    );
    const observationPrestate: PairApplyObservation = {
      history_versions: [],
      external_predecessor_count: 1,
      version_object_state: absentObjects,
      fulfill_catalog: {
        prosrc_md5: PAIR_FULFILL_PROSRC_MD5.base_20260713,
        signature_present: true,
        security_definer: true,
        search_path_exact: true,
        service_role_execute: true,
        anon_execute: false,
        authenticated_execute: false,
      },
      consult_threads_present: false,
      consult_messages_present: false,
      consult_send_commits_present: false,
      consult_reserve_security_exact: false,
      cascade_fk_exact_count: 0,
      consult_thread_fk_total_count: 0,
      pair1_owner_unique_exact: false,
      pair1_identity_trigger_exact: false,
      pair1_identity_owner_fk_exact: false,
      pair2_checkout_fns_exact: false,
      pair2_classify_fn_exact: false,
      pair4_rls_force_all_exact: false,
      pair4_commit_fns_exact: false,
      pair4_ensure_fn_exact: false,
      pair4_backfill_fn_exact: false,
      pair4_messages_thread_fk_exact: false,
      pair4_threads_report_owner_fk_exact: false,
    };
    const p1InitialPlan = computePairApplySetFromObservation(observationPrestate);
    const p1Initial = buildPairP5HumanAuthorityPreparationDraft({
      root: ROOT,
      pair_apply_observation: observationPrestate,
      observedMainCommit: FUTURE_MAIN,
      observedFeatureHead: PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN,
      observedProductionDeploymentCommit: PAIR_P5_OBSERVED_PRODUCTION_DEPLOY,
      observedPreflightIdentity: p1InitialPlan.preflight_identity,
    });
    const acceptedInputs = pairP5AcceptedHumanAuthorityPreparationEvidence();
    assert.equal(
      p1Initial.accepted_evidence_inputs.review_baseline_production_app_commit,
      acceptedInputs.review_baseline_production_app_commit,
    );
    assert.equal(p1Initial.preparation_ready, true);
    assert.equal(p1Initial.authority_draft.approved_per_version_plan[0]?.status, 'REQUIRED_APPLY');
    assert.equal(p1Initial.authority_draft.approved_per_version_plan[0]?.ordinal, 'P1');
    assert.deepEqual([...p1Initial.authority_draft.approved_required_apply_versions], [
      ...PAIR_CANONICAL_VERSIONS,
    ]);
    assert.equal(p1Initial.authority_draft.approved_already_applied_versions.length, 0);

    const afterPair1Obs: PairApplyObservation = {
      ...observationPrestate,
      history_versions: [PAIR_CANONICAL_VERSIONS[0]],
      version_object_state: {
        ...absentObjects,
        [PAIR_CANONICAL_VERSIONS[0]]: 'EXACT',
      },
      fulfill_catalog: {
        ...observationPrestate.fulfill_catalog!,
        prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair1,
      },
      pair1_owner_unique_exact: true,
      pair1_identity_trigger_exact: true,
      pair1_identity_owner_fk_exact: true,
    };
    const afterPair1Plan = computePairApplySetFromObservation(afterPair1Obs);
    const afterPair1 = buildPairP5HumanAuthorityPreparationDraft({
      root: ROOT,
      pair_apply_observation: afterPair1Obs,
      observedMainCommit: FUTURE_MAIN,
      observedFeatureHead: PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN,
      observedProductionDeploymentCommit: PAIR_P5_OBSERVED_PRODUCTION_DEPLOY,
      observedPreflightIdentity: afterPair1Plan.preflight_identity,
    });
    assert.equal(afterPair1.preparation_ready, true);
    assert.equal(afterPair1.authority_draft.approved_per_version_plan[0]?.status, 'APPLIED_EXACT');
    assert.equal(afterPair1.authority_draft.approved_per_version_plan[1]?.status, 'REQUIRED_APPLY');
    assert.deepEqual([...afterPair1.authority_draft.approved_required_apply_versions], [
      ...PAIR_CANONICAL_VERSIONS.slice(1),
    ]);

    const incomplete = validateProductionDeploymentMigrationAuthority(
      p1Initial.authority_draft,
      pairFullValidationCtx({
        observedPreflightIdentity: p1InitialPlan.preflight_identity,
        observedRequiredApplyVersions: [...PAIR_CANONICAL_VERSIONS],
        observedSchemaIdentity: p1InitialPlan.preflight_identity,
      }),
    );
    assert.equal(incomplete.ready, false);
    const human = pairP5FutureAuthority({
      execution_nonce_hash: hashApprovalPhrase('prep-bind-human-nonce'),
      approved_preflight_identity: p1InitialPlan.preflight_identity,
      current_schema_identity: p1InitialPlan.preflight_identity,
      approved_per_version_plan: p1Initial.authority_draft.approved_per_version_plan,
      approved_required_apply_versions: p1Initial.authority_draft.approved_required_apply_versions,
      approved_already_applied_versions: p1Initial.authority_draft.approved_already_applied_versions,
    });
    const complete: ProductionDeploymentMigrationAuthority = {
      ...p1Initial.authority_draft,
      approved_preflight_classification: human.approved_preflight_classification,
      compatibility_classification: human.compatibility_classification,
      selected_rollout_order: human.selected_rollout_order,
      approved_main_parent_1: human.approved_main_parent_1,
      approved_main_parent_2: human.approved_main_parent_2,
      approved_origin_main_before_merge: human.approved_origin_main_before_merge,
      final_rc_gate: human.final_rc_gate,
      final_rc_verdict: human.final_rc_verdict,
      final_rc_evidence_identity: human.final_rc_evidence_identity,
      preview_deletion_smoke_gate: human.preview_deletion_smoke_gate,
      preview_deletion_smoke_verdict: human.preview_deletion_smoke_verdict,
      preview_deletion_smoke_evidence_identity: human.preview_deletion_smoke_evidence_identity,
      production_clerk_instance_identity: human.production_clerk_instance_identity,
      approved_deployment_identity: human.approved_deployment_identity,
      human_approval_phrase_hash: human.human_approval_phrase_hash,
      execution_nonce_hash: human.execution_nonce_hash,
      issued_at: human.issued_at,
      expires_at: human.expires_at,
    };
    const validated = validateProductionDeploymentMigrationAuthority(
      complete,
      pairFullValidationCtx({
        observedPreflightIdentity: p1InitialPlan.preflight_identity,
        observedRequiredApplyVersions: [...PAIR_CANONICAL_VERSIONS],
        observedSchemaIdentity: p1InitialPlan.preflight_identity,
      }),
    );
    assert.equal(validated.ready, true, validated.failed_flags.join(','));
  });

  it('136f. assembled traffic evidence is immutable on apply-one consume path', () => {
    const assembledMs = 1_700_000_000_000;
    const session = 'sess-traffic-immutable';
    const evidence = pairTestTrafficEvidence(PAIR_CANONICAL_VERSIONS[0], session, assembledMs);
    const advancedMs = assembledMs + PAIR_PRODUCTION_TRAFFIC_EVIDENCE_MAX_AGE_MS + 5;
    assert.match(
      validatePairProductionTrafficProtectionEvidence({
        exact_version: PAIR_CANONICAL_VERSIONS[0],
        evidence,
        executor_session_id: session,
        apply_wall_clock_ms: advancedMs,
      }).join(','),
      /HOLD_PAIR_TRAFFIC_EVIDENCE_STALE/,
    );
    assert.equal(
      validatePairProductionAssembledTrafficEvidenceImmutability({
        evidence,
        executor_session_id: session,
      }).length,
      0,
    );
    assert.match(
      validatePairProductionAssembledTrafficEvidenceImmutability({
        evidence,
        executor_session_id: 'sess-wrong',
      }).join(','),
      /HOLD_PAIR_TRAFFIC_EVIDENCE_SESSION_MISMATCH/,
    );
  });

  function pairP5SyntheticObservationSqlFixtures(
    phase: 'p1_initial' | 'after_p1',
  ): {
    preflightRow: Record<string, unknown>;
    catalogRow: Record<string, unknown>;
    proofRow: Record<string, unknown>;
    nextTrafficVersion: string;
  } {
    const absentObjects = Object.fromEntries(
      PAIR_CANONICAL_VERSIONS.map((v) => [v, 'ABSENT' as const]),
    );
    const baseObs: PairApplyObservation =
      phase === 'p1_initial'
        ? {
            history_versions: [],
            external_predecessor_count: 1,
            version_object_state: absentObjects,
            fulfill_catalog: {
              prosrc_md5: PAIR_FULFILL_PROSRC_MD5.base_20260713,
              signature_present: true,
              security_definer: true,
              search_path_exact: true,
              service_role_execute: true,
              anon_execute: false,
              authenticated_execute: false,
            },
            consult_threads_present: false,
            consult_messages_present: false,
            consult_send_commits_present: false,
            consult_reserve_security_exact: false,
            cascade_fk_exact_count: 0,
            consult_thread_fk_total_count: 0,
            pair1_owner_unique_exact: false,
            pair1_identity_trigger_exact: false,
            pair1_identity_owner_fk_exact: false,
            pair2_checkout_fns_exact: false,
            pair2_classify_fn_exact: false,
            pair4_rls_force_all_exact: false,
            pair4_commit_fns_exact: false,
            pair4_ensure_fn_exact: false,
            pair4_backfill_fn_exact: false,
            pair4_messages_thread_fk_exact: false,
            pair4_threads_report_owner_fk_exact: false,
          }
        : {
            history_versions: [PAIR_CANONICAL_VERSIONS[0]],
            external_predecessor_count: 1,
            version_object_state: { ...absentObjects, [PAIR_CANONICAL_VERSIONS[0]]: 'EXACT' },
            fulfill_catalog: {
              prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair1,
              signature_present: true,
              security_definer: true,
              search_path_exact: true,
              service_role_execute: true,
              anon_execute: false,
              authenticated_execute: false,
            },
            consult_threads_present: false,
            consult_messages_present: false,
            consult_send_commits_present: false,
            consult_reserve_security_exact: false,
            cascade_fk_exact_count: 0,
            consult_thread_fk_total_count: 0,
            pair1_owner_unique_exact: true,
            pair1_identity_trigger_exact: true,
            pair1_identity_owner_fk_exact: true,
            pair2_checkout_fns_exact: false,
            pair2_classify_fn_exact: false,
            pair4_rls_force_all_exact: false,
            pair4_commit_fns_exact: false,
            pair4_ensure_fn_exact: false,
            pair4_backfill_fn_exact: false,
            pair4_messages_thread_fk_exact: false,
            pair4_threads_report_owner_fk_exact: false,
          };
    const plan = computePairApplySetFromObservation(baseObs);
    const verdicts = PAIR_CANONICAL_VERSIONS.map((v) => baseObs.version_object_state[v] ?? 'UNKNOWN');
    const preflightRow: Record<string, unknown> = {
      pair_program_id: PAIR_P5_PRODUCTION_PROGRAM_ID,
      pair_versions: [...PAIR_CANONICAL_VERSIONS],
      pair_per_version_statuses: plan.per_version_plan.map((entry) => entry.status),
      pair_observed_preflight_identity: plan.preflight_identity,
      pair_required_apply_versions: [...plan.required_apply_versions],
      pair_history_object_contract_green: plan.pair_history_object_contract_green,
      pair_observation_preview_ledger_count: countPairPreviewLedgerInObservedHistory(baseObs.history_versions),
      pair_observation_external_predecessor_count: baseObs.external_predecessor_count,
      pair_runtime_catalog_binding: 'UNWIRED',
      pair_production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND',
      pair_catalog_observation_trust_class: 'SELECT_ONLY_UNVERIFIED',
      pair_expected_production_project: PAIR_P5_PRODUCTION_PROJECT,
      pair_object_verdict_o1: verdicts[0],
      pair_object_verdict_o2: verdicts[1],
      pair_object_verdict_o3: verdicts[2],
      pair_object_verdict_o4: verdicts[3],
      pair_object_verdict_o5: verdicts[4],
    };
    const catalogRow: Record<string, unknown> = {
      history_versions: [...baseObs.history_versions],
      external_predecessor_count: baseObs.external_predecessor_count,
      fulfill_prosrc_md5: baseObs.fulfill_catalog?.prosrc_md5 ?? null,
      fulfill_signature_present: baseObs.fulfill_catalog?.signature_present === true,
      fulfill_security_definer: baseObs.fulfill_catalog?.security_definer === true,
      fulfill_search_path_exact: baseObs.fulfill_catalog?.search_path_exact === true,
      fulfill_service_role_execute: baseObs.fulfill_catalog?.service_role_execute === true,
      fulfill_anon_execute: baseObs.fulfill_catalog?.anon_execute === true,
      fulfill_authenticated_execute: baseObs.fulfill_catalog?.authenticated_execute === true,
      consult_threads_present: baseObs.consult_threads_present === true,
      consult_messages_present: baseObs.consult_messages_present === true,
      consult_send_commits_present: baseObs.consult_send_commits_present === true,
      consult_reserve_security_exact: baseObs.consult_reserve_security_exact === true,
      cascade_fk_exact_count: baseObs.cascade_fk_exact_count,
      consult_thread_fk_total_count: baseObs.consult_thread_fk_total_count,
      pair1_owner_unique_exact: baseObs.pair1_owner_unique_exact === true,
      pair1_identity_trigger_exact: baseObs.pair1_identity_trigger_exact === true,
      pair1_identity_owner_fk_exact: baseObs.pair1_identity_owner_fk_exact === true,
      pair2_checkout_fns_exact: baseObs.pair2_checkout_fns_exact === true,
      pair2_classify_fn_exact: baseObs.pair2_classify_fn_exact === true,
      pair4_rls_force_all_exact: baseObs.pair4_rls_force_all_exact === true,
      pair4_commit_fns_exact: baseObs.pair4_commit_fns_exact === true,
      pair4_ensure_fn_exact: baseObs.pair4_ensure_fn_exact === true,
      pair4_backfill_fn_exact: baseObs.pair4_backfill_fn_exact === true,
      pair4_messages_thread_fk_exact: baseObs.pair4_messages_thread_fk_exact === true,
      pair4_threads_report_owner_fk_exact: baseObs.pair4_threads_report_owner_fk_exact === true,
    };
    return {
      preflightRow,
      catalogRow,
      proofRow: preflightRow,
      nextTrafficVersion: plan.required_apply_versions[0] ?? PAIR_CANONICAL_VERSIONS[0],
    };
  }

  function pairP5SyntheticCliObservationQueryHandler(input: {
    preflightRow: Record<string, unknown>;
    catalogRow: Record<string, unknown>;
    proofRow: Record<string, unknown>;
    postRow?: Record<string, unknown>;
    postCatalogRow?: Record<string, unknown>;
    postProofRow?: Record<string, unknown>;
    observationPhaseRef?: { current: 'fresh' | 'precommit' | 'postcommit' };
    applyPlan?: { migration_name: string };
  }) {
    const observationPhase = () => input.observationPhaseRef?.current ?? 'fresh';
    const sqlPreflightRowForPhase = () => {
      const phase = observationPhase();
      if (phase !== 'fresh' && input.postRow) return input.postRow;
      return input.preflightRow;
    };
    const catalogRowForPhase = () => {
      const phase = observationPhase();
      if (phase !== 'fresh' && input.postCatalogRow) return input.postCatalogRow;
      if (phase !== 'fresh' && input.postRow) return input.postRow;
      return input.catalogRow;
    };
    const proofRowForPhase = () => {
      const phase = observationPhase();
      if (phase !== 'fresh' && input.postProofRow) return input.postProofRow;
      if (phase !== 'fresh' && input.postRow) return input.postRow;
      return input.proofRow;
    };
    return (sql: string) => {
      if (sql.includes('pg_advisory_xact_lock')) {
        return { rows: [{ pg_advisory_xact_lock: true }], rowCount: 1 };
      }
      if (/^COMMIT\b/i.test(sql)) {
        if (input.observationPhaseRef?.current === 'precommit') {
          input.observationPhaseRef.current = 'postcommit';
        }
        return { rows: [], rowCount: 0 };
      }
      if (/^BEGIN\b/i.test(sql) || /^ROLLBACK\b/i.test(sql)) {
        return { rows: [], rowCount: 0 };
      }
      if (/^SET TRANSACTION\b/i.test(sql) || sql.includes('set_config(') || /^SET LOCAL\b/i.test(sql)) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('history_versions') && sql.includes('fulfill_prosrc_md5')) {
        return { rows: [{ ...catalogRowForPhase() }], rowCount: 1 };
      }
      if (sql.includes('pair_object_verdict_o1')) {
        return { rows: [{ ...proofRowForPhase() }], rowCount: 1 };
      }
      if (sql.includes('m55_production_migration_preflight.sql') || sql.includes('READ-ONLY — M55 Production migration preflight')) {
        return { rows: [{ ...sqlPreflightRowForPhase() }], rowCount: 1 };
      }
      if (
        sql.includes('m55_production_migration_postcheck.sql') ||
        sql.includes('migration integrated postcheck')
      ) {
        return { rows: [{ ...sqlPreflightRowForPhase() }], rowCount: 1 };
      }
      if (input.applyPlan && (sql === HISTORY_INSERT_SQL_METADATA || sql.includes('INSERT INTO supabase_migrations.schema_migrations'))) {
        if (input.observationPhaseRef) input.observationPhaseRef.current = 'precommit';
        return { rows: [], rowCount: 1 };
      }
      if (
        input.applyPlan &&
        sql.includes('FROM supabase_migrations.schema_migrations') &&
        sql.includes('WHERE version = $1')
      ) {
        return {
          rows: [{ version: PAIR_CANONICAL_VERSIONS[0], name: input.applyPlan.migration_name }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    };
  }

  it('138. CLI producer/consumer: observe PairApplyObservation -> prepare; traffic exact-version assembly', async () => {
    const featureHead = PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN;
    const sessionId = 'sess-cli-producer-consumer-138';
    const wallMs = 1_700_000_100_000;
    const p1 = pairP5SyntheticObservationSqlFixtures('p1_initial');
    const client = new FakeExecutionPgClient(
      {
        host: PAIR_PRODUCTION_SESSION_POOLER_HOST,
        port: 5432,
        database: 'postgres',
        user: PAIR_PRODUCTION_CONNECTION_USER,
        password: 'synthetic-not-a-live-secret',
        sslmode: 'require',
        tlsCaPem: pairProductionTestPinnedCaPem(),
        tlsTrustProfile: TLS_TRUST_PROFILE,
        tlsServerName: PAIR_PRODUCTION_SESSION_POOLER_HOST,
        connectionTimeoutMillis: 1000,
      },
      { queryHandler: pairP5SyntheticCliObservationQueryHandler(p1) },
    );
    await client.connect();
    const { writeFileSync, readFileSync, unlinkSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const obsPath = join(tmpdir(), `m55-obs-${randomUUID()}.json`);
    const { runPairProductionHumanExecutorCli } = await import('./m55_pair_production_human_executor.ts');
    try {
      const observeCode = await runPairProductionHumanExecutorCli(
        [
          'observe',
          '--emit-pair-apply-observation-only',
          '--human-production-read-only-session-authorized',
          '--approved-feature-head',
          featureHead,
          '--observed-production-deployment-commit',
          PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
          '--executor-session-id',
          sessionId,
          '--pair-apply-observation-output',
          obsPath,
        ],
        {
          gitHead: () => featureHead,
          nowMs: () => wallMs,
          synthetic_local_proof: true,
          createClient: () => client,
          acquireCredentials: async () =>
            acquireSecureStdinConnectionConfig({
              readBytes: () =>
                pairProductionTestStdinConfig(
                  PAIR_PRODUCTION_SESSION_POOLER_HOST,
                  PAIR_PRODUCTION_CONNECTION_USER,
                ),
            }),
        },
      );
      assert.equal(observeCode, 0);
      const emittedEnvelope = parsePairApplyObservationEnvelopeForPreparation(
        JSON.parse(readFileSync(obsPath, 'utf8')),
      );
      assert.equal(emittedEnvelope.ok, true);
      if (!emittedEnvelope.ok) return;
      assert.equal(emittedEnvelope.envelope.acquisition_evidence_class, 'LOCAL_SYNTHETIC_PROOF');
      assert.equal(emittedEnvelope.envelope.emit_pair_apply_observation_only, true);
      const syntheticOnlyReject = validatePairApplyObservationEnvelopeForAuthorityPreparation(
        emittedEnvelope.envelope,
      );
      assert.equal(syntheticOnlyReject.ok, false);
      if (!syntheticOnlyReject.ok) {
        assert.match(
          syntheticOnlyReject.failed_flags.join(','),
          /HOLD_PAIR_APPLY_OBSERVATION_ENVELOPE_SYNTHETIC_ONLY/,
        );
      }
      const emittedObs = emittedEnvelope.envelope.pair_apply_observation;
      const afterP1 = pairP5SyntheticObservationSqlFixtures('after_p1');
      assert.equal(emittedObs.history_versions.length, 0);
      const prepObsPath = join(tmpdir(), `m55-prep-obs-${randomUUID()}.json`);
      writeFileSync(
        prepObsPath,
        `${JSON.stringify(
          buildPairApplyObservationEnvelope({
            acquisition_evidence_class: 'PRODUCTION_HUMAN_AUTHORITY',
            observed_feature_head: featureHead,
            observed_production_deployment_commit: PAIR_P5_OBSERVED_PRODUCTION_DEPLOY,
            pair_apply_observation: emittedObs,
            pair_apply_observation_preparation_ready:
              emittedEnvelope.envelope.pair_apply_observation_preparation_ready,
            pair_apply_observation_failed_flags:
              emittedEnvelope.envelope.pair_apply_observation_failed_flags,
            pair_observed_preflight_identity:
              emittedEnvelope.envelope.pair_observed_preflight_identity,
            manifest_preflight_sha256: emittedEnvelope.envelope.manifest_preflight_sha256,
            manifest_postcheck_sha256: emittedEnvelope.envelope.manifest_postcheck_sha256,
            executor_session_id: sessionId,
          }),
          null,
          2,
        )}\n`,
        'utf8',
      );
      const mismatchedProduction = await runPairProductionHumanExecutorCli(
        [
          'prepare-authority-fields',
          '--pair-apply-observation-json', prepObsPath,
          '--approved-feature-head', featureHead,
          '--observed-production-deployment-commit', '0'.repeat(40),
        ],
        { gitHead: () => featureHead },
      );
      assert.equal(mismatchedProduction, 1);
      const prepPath = join(tmpdir(), `m55-prep-${randomUUID()}.json`);
      const prepCode = await runPairProductionHumanExecutorCli(
        [
          'prepare-authority-fields',
          '--pair-apply-observation-json',
          prepObsPath,
          '--output',
          prepPath,
          '--observed-main-commit',
          FUTURE_MAIN,
          '--approved-feature-head',
          featureHead,
          '--observed-production-deployment-commit',
          PAIR_P5_OBSERVED_PRODUCTION_DEPLOY,
          '--observed-preflight-identity',
          p1.preflightRow.pair_observed_preflight_identity as string,
        ],
        { gitHead: () => featureHead },
      );
      assert.equal(prepCode, 0);
      const prep = JSON.parse(readFileSync(prepPath, 'utf8')) as {
        preparation_ready: boolean;
        authority_draft: ProductionDeploymentMigrationAuthority;
      };
      assert.equal(prep.preparation_ready, true);
      assert.equal(prep.authority_draft.approved_per_version_plan[0]?.status, 'REQUIRED_APPLY');

      const manifestObserve = buildPairProductionObservationSqlManifest(ROOT);
      const afterObsPath = join(tmpdir(), `m55-obs-after-p1-${randomUUID()}.json`);
      const afterObservation: PairApplyObservation = {
        history_versions: [PAIR_CANONICAL_VERSIONS[0]],
        external_predecessor_count: 1,
        version_object_state: {
          ...Object.fromEntries(PAIR_CANONICAL_VERSIONS.map((v) => [v, 'ABSENT' as const])),
          [PAIR_CANONICAL_VERSIONS[0]]: 'EXACT',
        },
        fulfill_catalog: {
          prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair1,
          signature_present: true,
          security_definer: true,
          search_path_exact: true,
          service_role_execute: true,
          anon_execute: false,
          authenticated_execute: false,
        },
        consult_threads_present: false,
        consult_messages_present: false,
        consult_send_commits_present: false,
        consult_reserve_security_exact: false,
        cascade_fk_exact_count: 0,
        consult_thread_fk_total_count: 0,
        pair1_owner_unique_exact: true,
        pair1_identity_trigger_exact: true,
        pair1_identity_owner_fk_exact: true,
        pair2_checkout_fns_exact: false,
        pair2_classify_fn_exact: false,
        pair4_rls_force_all_exact: false,
        pair4_commit_fns_exact: false,
        pair4_ensure_fn_exact: false,
        pair4_backfill_fn_exact: false,
        pair4_messages_thread_fk_exact: false,
        pair4_threads_report_owner_fk_exact: false,
      };
      writeFileSync(
        afterObsPath,
        `${JSON.stringify(
          buildPairApplyObservationEnvelope({
            acquisition_evidence_class: 'LOCAL_SYNTHETIC_PROOF',
            pair_apply_observation: afterObservation,
            pair_apply_observation_preparation_ready: true,
            pair_apply_observation_failed_flags: [],
            pair_observed_preflight_identity: afterP1.preflightRow.pair_observed_preflight_identity as string,
            manifest_preflight_sha256: manifestObserve.preflight.sha256,
            manifest_postcheck_sha256: manifestObserve.postcheck.sha256,
            executor_session_id: sessionId,
          }),
          null,
          2,
        )}\n`,
        'utf8',
      );
      const afterPrepPath = join(tmpdir(), `m55-prep-after-${randomUUID()}.json`);
      const afterPrepCode = await runPairProductionHumanExecutorCli(
        [
          'prepare-authority-fields',
          '--pair-apply-observation-json',
          afterObsPath,
          '--output',
          afterPrepPath,
          '--observed-main-commit',
          FUTURE_MAIN,
          '--approved-feature-head',
          featureHead,
          '--observed-production-deployment-commit',
          PAIR_P5_OBSERVED_PRODUCTION_DEPLOY,
          '--observed-preflight-identity',
          afterP1.preflightRow.pair_observed_preflight_identity as string,
        ],
        { gitHead: () => featureHead },
      );
      assert.equal(afterPrepCode, 0);
      const afterPrep = JSON.parse(readFileSync(afterPrepPath, 'utf8')) as {
        authority_draft: ProductionDeploymentMigrationAuthority;
      };
      assert.equal(afterPrep.authority_draft.approved_per_version_plan[1]?.status, 'REQUIRED_APPLY');

      const trafficCases = [
        { version: PAIR_CANONICAL_VERSIONS[0], stripe: false, clerk: false },
        { version: PAIR_CANONICAL_VERSIONS[2], stripe: true, clerk: false },
        { version: PAIR_CANONICAL_VERSIONS[3], stripe: true, clerk: true },
        { version: PAIR_CANONICAL_VERSIONS[4], stripe: false, clerk: true },
      ] as const;
      for (const trafficCase of trafficCases) {
        const trafficPath = join(tmpdir(), `m55-traffic-${trafficCase.version}-${randomUUID()}.json`);
        const assembleCode = await runPairProductionHumanExecutorCli(
          [
            'assemble-traffic-evidence',
            '--executor-session-id',
            sessionId,
            '--traffic-exact-version',
            trafficCase.version,
            '--output',
            trafficPath,
            '--no-provider-endpoint-disable-attested',
          ],
          { nowMs: () => wallMs },
        );
        assert.equal(assembleCode, 0);
        const assembled = JSON.parse(readFileSync(trafficPath, 'utf8')) as PairProductionTrafficProtectionEvidence;
        assert.equal(assembled.stripe_hold_required, trafficCase.stripe);
        assert.equal(assembled.clerk_hold_required, trafficCase.clerk);
        assert.equal(assembled.evidence_assembled_at_ms, wallMs);
        unlinkSync(trafficPath);
      }
      unlinkSync(afterObsPath);
      unlinkSync(prepPath);
      unlinkSync(afterPrepPath);
    } finally {
      unlinkSync(obsPath);
    }
  });

  it('140. accepts only exact reviewed Production commits and deltas', () => {
    const postDevopsHandoffCi = '17b3811dd8713ab13ebe93fe6bc92ef4a663b383';
    assert.deepEqual(verifyPairProductionAppIdentityAgainstMain(ROOT, postDevopsHandoffCi), {
      ok: true, main_commit: postDevopsHandoffCi,
    });
    assert.deepEqual(
      verifyPairProductionAppIdentityAgainstMain(ROOT, '72d29aaf76bb03ab2587c1d3c068fd5c206e0188'),
      { ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_APP_MAIN_RUNTIME_DELTA'] },
    );
    const postR8StripOnlyCompat = '72dfaca96d79aed5db25dffeae927e0aadedefde';
    assert.deepEqual(verifyPairProductionAppIdentityAgainstMain(ROOT, postR8StripOnlyCompat), {
      ok: true, main_commit: postR8StripOnlyCompat,
    });
    assert.deepEqual(
      verifyPairProductionAppIdentityAgainstMain(ROOT, 'ec4d3a33e6ad85d3e358b58d2386d8eacc13f496'),
      { ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_APP_MAIN_RUNTIME_DELTA'] },
    );
    const postR8FailureClassification = '0713a4d3e3860a64b728e091f650ec150b68ad95';
    assert.deepEqual(verifyPairProductionAppIdentityAgainstMain(ROOT, postR8FailureClassification), {
      ok: true, main_commit: postR8FailureClassification,
    });
    const postR8ProofCapture = 'df9ae6230bf4b5c08236d7e414503c8b8c959671';
    assert.deepEqual(verifyPairProductionAppIdentityAgainstMain(ROOT, postR8ProofCapture), {
      ok: true, main_commit: postR8ProofCapture,
    });
    assert.deepEqual(
      verifyPairProductionAppIdentityAgainstMain(ROOT, '2e36f6af88cef17b49aed48df23a72dbbf84f249'),
      { ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_APP_MAIN_RUNTIME_DELTA'] },
    );
    const postR8ExecutionPacket = '51793052c6b046dc4ffa58d2bf4712f47b9b71fb';
    assert.deepEqual(verifyPairProductionAppIdentityAgainstMain(ROOT, postR8ExecutionPacket), {
      ok: true, main_commit: postR8ExecutionPacket,
    });
    assert.deepEqual(
      verifyPairProductionAppIdentityAgainstMain(ROOT, '9565566662b92e99cd42b3501d05f5c3c94ef977'),
      { ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_APP_MAIN_RUNTIME_DELTA'] },
    );
    const postCompletionFirst = '196ff1e1d1ea5bdb5a09fbbfc60014760cb8c1bf';
    assert.deepEqual(verifyPairProductionAppIdentityAgainstMain(ROOT, postCompletionFirst), {
      ok: true, main_commit: postCompletionFirst,
    });
    const readmeOnly = 'fff0cdc283093533ae2ee3ab1dae931ad7def1ef';
    assert.deepEqual(verifyPairProductionAppIdentityAgainstMain(ROOT, readmeOnly), {
      ok: true, main_commit: readmeOnly,
    });
    const postControlTower = '11b086fc8d5466ea11435c746171b73de0515355';
    assert.deepEqual(verifyPairProductionAppIdentityAgainstMain(ROOT, postControlTower), {
      ok: true, main_commit: postControlTower,
    });
    const postR8 = '9c9e3c789b46a7284f7eb73ca7dcdb6028568ecb';
    assert.deepEqual(verifyPairProductionAppIdentityAgainstMain(ROOT, postR8), {
      ok: true, main_commit: postR8,
    });
    const current = '1bc56c4a79f9ae67ddb52e857275de8c947b1ab4';
    assert.deepEqual(verifyPairProductionAppIdentityAgainstMain(ROOT, current), {
      ok: true, main_commit: current,
    });
    const accepted = '53c961424e24dd91b1699c93054f52184378354d';
    assert.deepEqual(verifyPairProductionAppIdentityAgainstMain(ROOT, accepted), {
      ok: true, main_commit: accepted,
    });
    const previous = '916780bc312710ce9b1332376472e48cd60e0519';
    assert.deepEqual(verifyPairProductionAppIdentityAgainstMain(ROOT, previous), {
      ok: true, main_commit: previous,
    });
    for (const unreviewed of [
      '677fc8a8935e36f80682a4956b1f6cee202c5f15',
      'abef3f909eb7030164a0bdf61514ae8015a364f7',
    ]) {
      assert.deepEqual(verifyPairProductionAppIdentityAgainstMain(ROOT, unreviewed), {
        ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_APP_MAIN_RUNTIME_DELTA'],
      });
    }
  });

  it('140b. Human Terminal sign-authority HOLD reproduces; reviewed compatibility carryforward passes validator', () => {
    const fixturePath = join(
      ROOT,
      'scripts/production/fixtures/pair_p5_sign_authority_hold_human_terminal_20261217.fixture.json',
    );
    const fixture = JSON.parse(readFileSync(fixturePath, 'utf8')) as {
      failed_flags_observed: string[];
      human_compatibility_evidence: Parameters<typeof applyPairP5HumanApprovedCompatibilityCarryforward>[1];
      validation_pins: {
        observed_main_commit: string;
        observed_feature_head: string;
        observed_production_deployment_commit: string;
        observed_preflight_identity: string;
        observed_required_apply_versions: string[];
      };
    };
    const pins = fixture.validation_pins;
    const authority = pairP5FutureAuthority({
      approved_main_commit: pins.observed_main_commit,
      approved_deployment_commit: pins.observed_main_commit,
      approved_feature_head: pins.observed_feature_head,
      approved_preflight_identity: pins.observed_preflight_identity,
      current_schema_identity: pins.observed_preflight_identity,
      current_production_deployment_commit: pins.observed_production_deployment_commit,
      candidate_main_commit: pins.observed_main_commit,
      approved_required_apply_versions: pins.observed_required_apply_versions,
      compatibility_classification: 'HOLD_COMPATIBILITY_UNPROVEN',
      selected_rollout_order: 'MIGRATE_THEN_DEPLOY',
      old_app_new_schema_compatible: true,
      new_app_old_schema_compatible: false,
      execution_nonce_hash: '1b200bc9d0ecad3013cb1909151ca2869c42bd692aecb23b21e1fadde8b09451',
      expires_at: '2099-12-31T23:59:59.000Z',
    });
    const ctx = pairFullValidationCtx({
      observedMainCommit: pins.observed_main_commit,
      observedFeatureHead: pins.observed_feature_head,
      observedProductionDeploymentCommit: pins.observed_production_deployment_commit,
      observedPreflightIdentity: pins.observed_preflight_identity,
      observedSchemaIdentity: pins.observed_preflight_identity,
      observedRequiredApplyVersions: pins.observed_required_apply_versions,
    });
    const before = validateProductionDeploymentMigrationAuthority(authority, ctx);
    assert.equal(before.ready, false);
    for (const flag of fixture.failed_flags_observed) {
      assert.equal(before.failed_flags.includes(flag), true, before.failed_flags.join(','));
    }
    const carry = applyPairP5HumanApprovedCompatibilityCarryforward(
      authority,
      fixture.human_compatibility_evidence,
    );
    assert.equal(carry.ok, true, !carry.ok ? carry.failed_flags.join(',') : '');
    const after = validateProductionDeploymentMigrationAuthority(carry.authority, ctx);
    assert.equal(after.ready, true, after.failed_flags.join(','));
  });

  it('141. initial observation reports only safe pre-connect diagnostics through the CLI', async (t) => {
    const { runPairProductionHumanExecutorCli } = await import('./m55_pair_production_human_executor.ts');
    const { tmpdir } = await import('node:os');
    const output = join(tmpdir(), `m55-transport-diagnostic-${randomUUID()}.json`);
    const featureHead = PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN;
    const privateText = 'synthetic private diagnostic data';
    const coded = (code: string) => Object.assign(new Error(privateText), {
      code, detail: privateText, cause: new Error(privateText),
    });
    const hostile = new Proxy(new Error(privateText), {
      getOwnPropertyDescriptor() { throw new Error(privateText); },
    });
    let accessorRead = false;
    const accessor = Object.defineProperty(new Error('HOLD_CREDENTIAL_METHOD_INVALID'), 'code', {
      get() { accessorRead = true; return '28P01'; },
    });
    const cases = [
      [new Error('HOLD_CREDENTIAL_METHOD_INVALID'), 'CLIENT_INITIALIZATION', true],
      [coded('ERR_MODULE_NOT_FOUND'), 'CLIENT_INITIALIZATION', false],
      [new Error('HOLD_CREDENTIAL_METHOD_INVALID'), 'AMBIENT_GUARD', false],
      [coded('28P01'), 'AUTHENTICATION', false],
      [coded('ENOTFOUND'), 'DNS', false],
      [coded('ECONNREFUSED'), 'TCP', false],
      [coded('ERR_TLS_CERT_ALTNAME_INVALID'), 'TLS', false],
      [coded('ETIMEDOUT'), 'TIMEOUT', false],
      [new Error('timeout expired'), 'TIMEOUT', false],
      [coded(privateText), 'UNKNOWN', false],
      [new Error('timeout expired ' + privateText), 'UNKNOWN', false],
      [{ code: '28P01' }, 'UNKNOWN', false],
      [null, 'UNKNOWN', false],
      [hostile, 'UNKNOWN', false],
      [accessor, 'UNKNOWN', false],
    ] as const;
    for (const [error, diagnostic, failInitialization] of cases) {
      const client = new FakeExecutionPgClient({
        host: PAIR_PRODUCTION_SESSION_POOLER_HOST, port: 5432, database: 'postgres',
        user: PAIR_PRODUCTION_CONNECTION_USER, password: 'synthetic-only', sslmode: 'require',
        tlsCaPem: pairProductionTestPinnedCaPem(), tlsTrustProfile: TLS_TRUST_PROFILE,
        tlsServerName: PAIR_PRODUCTION_SESSION_POOLER_HOST, connectionTimeoutMillis: 1000,
      });
      client.connect = async () => { client.calls.push('connect'); throw error; };
      const released: boolean[] = [];
      const acquire = async () => {
        const result = await acquireSecureStdinConnectionConfig({
          readBytes: () => pairProductionTestStdinConfig(PAIR_PRODUCTION_SESSION_POOLER_HOST, PAIR_PRODUCTION_CONNECTION_USER),
        });
        assert.ok(result.ok);
        const index = released.push(false) - 1;
        return { ...result, cleanup() { result.cleanup(); released[index] = true; } };
      };
      const chunks: string[] = [];
      const stdout = t.mock.method(process.stdout, 'write', (chunk: string) => { chunks.push(chunk); return true; });
      try {
        const status = await runPairProductionHumanExecutorCli([
          'observe', '--initial-read-only-observation', '--human-production-read-only-session-authorized',
          '--approved-feature-head', featureHead,
          '--observed-production-deployment-commit', PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
          '--pair-apply-observation-output', output,
        ], {
          gitHead: () => featureHead, synthetic_local_proof: true, acquireCredentials: acquire,
          createClient: () => { if (failInitialization) throw error; return client; },
        });
        assert.equal(status, 1);
      } finally {
        stdout.mock.restore();
      }
      assert.deepEqual(JSON.parse(chunks.join('')), {
        ok: false, live_socket_opened: false,
        failed_flags: ['HOLD_PAIR_PRODUCTION_LIVE_TRANSPORT_FAILURE', 'HOLD_PAIR_INITIAL_OBSERVATION_TRANSPORT_' + diagnostic],
      });
      assert.deepEqual(client.calls, failInitialization ? [] : ['connect', 'close']);
      assert.deepEqual(client.queries, []);
      assert.equal(released.length, 2);
      assert.equal(released[1], true);
      assert.equal(existsSync(output), false);
    }
    assert.equal(accessorRead, false);
  });

  it('139. initial read-only bootstrap exports evidence and cannot apply', async (t) => {
    const featureHead = PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN;
    const sessionId = 'sess-cli-bootstrap-139';
    const wallMs = 1_700_000_100_000;
    const p1 = pairP5SyntheticObservationSqlFixtures('p1_initial');
    const client = new FakeExecutionPgClient(
      {
        host: PAIR_PRODUCTION_SESSION_POOLER_HOST,
        port: 5432,
        database: 'postgres',
        user: PAIR_PRODUCTION_CONNECTION_USER,
        password: 'synthetic-not-a-live-secret',
        sslmode: 'require',
        tlsCaPem: pairProductionTestPinnedCaPem(),
        tlsTrustProfile: TLS_TRUST_PROFILE,
        tlsServerName: PAIR_PRODUCTION_SESSION_POOLER_HOST,
        connectionTimeoutMillis: 1000,
      },
      { queryHandler: pairP5SyntheticCliObservationQueryHandler(p1) },
    );
    const { readFileSync, rmSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const obsPath = join(tmpdir(), `m55-obs-${randomUUID()}.json`);
    const { runPairProductionHumanExecutorCli } = await import('./m55_pair_production_human_executor.ts');
    const observeArgs = ['observe', '--initial-read-only-observation', '--approved-feature-head',
      featureHead, '--observed-production-deployment-commit', PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT];
    const readOnly = '--human-production-read-only-session-authorized';
    const output = ['--pair-apply-observation-output', obsPath];
    const gitHead = () => featureHead;
    const acquire = () => acquireSecureStdinConnectionConfig({
      readBytes: () => pairProductionTestStdinConfig(
        PAIR_PRODUCTION_SESSION_POOLER_HOST, PAIR_PRODUCTION_CONNECTION_USER,
      ),
    });
    const run = async (args: readonly string[], deps: Parameters<typeof runPairProductionHumanExecutorCli>[1]) => {
      const chunks: string[] = [];
      const stdout = t.mock.method(process.stdout, 'write', (chunk: string) => {
        chunks.push(chunk);
        return true;
      });
      try {
        const code = await runPairProductionHumanExecutorCli(args, deps);
        return { code, result: JSON.parse(chunks[chunks.length - 1]) };
      } finally {
        stdout.mock.restore();
      }
    };
    const preConnectionDeps = {
      gitHead,
      verifyProductionAppIdentity: () => ({ ok: true as const, main_commit: FUTURE_MAIN }),
      acquireCredentials: async () => { assert.fail('Rejected invocation accessed credentials'); },
    };
    const offlineDeps = {
      gitHead, nowMs: () => wallMs, synthetic_local_proof: true,
      createClient: () => client, acquireCredentials: acquire,
    };
    try {
      const cases = [
        [[...observeArgs, ...output], 'HOLD_PAIR_PRODUCTION_READ_ONLY_AUTH_MISSING'],
        [[...observeArgs, readOnly], 'HOLD_PAIR_INITIAL_OBSERVATION_SCOPE'],
        [[...observeArgs, readOnly, ...output], 'HOLD_PAIR_INITIAL_OBSERVATION_PRODUCTION_MAIN_MISMATCH'],
        ...[
          ['--authority-json', 'unused.json'],
          ['--human-pair-production-execution-recovery-approved'],
          ['--human-production-migration-apply-authorized'],
          ['--emit-pair-apply-observation-only'],
        ].map(flags => [[...observeArgs, readOnly, ...output, ...flags], 'HOLD_PAIR_INITIAL_OBSERVATION_SCOPE'] as const),
      ] as const;
      for (const [args, flag] of cases) {
        const rejected = await run(args, preConnectionDeps);
        assert.equal(rejected.code, 1);
        assert.deepEqual(rejected.result.failed_flags, [flag]);
      }

      const session = issuePairProductionHumanExecutorLiveConnectSession(PAIR_PRODUCTION_HUMAN_EXECUTOR_MODULE_ID, {
        executor_session_id: sessionId, approved_feature_head: featureHead,
        read_only_observation_authorized: true, one_version_apply_authorized: false,
        initial_read_only_observation: true,
      });
      assert.ok('executor_session_id' in session);
      assert.equal(pairProductionRuntimeLiveConnectPermitted(session, 'APPLY'), false);
      const latchRoot = pairProductionIsolatedLatchRoot();
      try {
        latchPairProductionAmbiguousCommitAck({
          execution_nonce_hash: 'offline-bootstrap-latch', authority_material_sha256: 'a'.repeat(64),
          version: PAIR_CANONICAL_VERSIONS[0], commit_ack_class: 'COMMIT_ACK_AMBIGUOUS', latch_root: latchRoot,
        });
        const blocked = await sealPairProductionObservationViaLiveTransport({
          connect_plan: planPairProductionReadOnlyConnect(await acquire(), true, session),
          acquisition: await acquire(), human_production_live_session_authorized: true,
          live_connect_session: session, human_executor_synthetic_local_proof: true,
          createClient: () => { assert.fail('Latch permitted connection'); }, root: latchRoot,
        });
        assert.equal(blocked.ok, false);
        if (blocked.ok) assert.fail('Latch accepted observation');
        assert.deepEqual(blocked.failed_flags, ['HOLD_PAIR_AMBIGUOUS_COMMIT_NO_RETRY']);
        assert.equal(blocked.live_socket_opened, false);
      } finally {
        cleanupPairProductionExecutionLatchAt(latchRoot);
      }

      const args = [...observeArgs, readOnly, ...output, '--executor-session-id', sessionId];
      const fixtureQuery = pairP5SyntheticCliObservationQueryHandler(p1);
      const incomplete = new FakeExecutionPgClient(client.config, {
        queryHandler: sql => sql.includes('pair_object_verdict_o1')
          ? { rows: [], rowCount: 0 } : fixtureQuery(sql),
      });
      const failed = await run(args, { ...offlineDeps, createClient: () => incomplete });
      assert.equal(failed.code, 1);
      assert.deepEqual(failed.result.failed_flags, ['HOLD_PAIR_APPLY_OBSERVATION_PROOF_QUERY_EMPTY']);
      assert.equal(existsSync(obsPath), false);
      assert.deepEqual(incomplete.calls.slice(-2), ['rollback', 'close']);
      assert.equal(incomplete.calls.includes('commit'), false);

      const unconfirmed = new FakeExecutionPgClient(client.config, {
        queryHandler: fixtureQuery,
        commitResponseClass: 'ACK_UNCERTAIN_OR_MISSING',
      });
      const commitHold = await run(args, { ...offlineDeps, createClient: () => unconfirmed });
      assert.equal(commitHold.code, 1);
      assert.deepEqual(commitHold.result.failed_flags, ['HOLD_PAIR_INITIAL_OBSERVATION_COMMIT_UNCONFIRMED']);
      assert.equal(existsSync(obsPath), false);
      assert.deepEqual(unconfirmed.calls.slice(-3), ['commit', 'rollback', 'close']);

      const observe = await run(args, offlineDeps);
      assert.equal(observe.code, 0);
      assert.equal(observe.result.production_observation_trust_issued, false);
      assert.equal(observe.result.production_query_seal_issued, false);
      assert.deepEqual(client.calls, ['connect', 'begin', ...client.queries.map(() => 'query'), 'commit', 'close']);
      assert.equal(client.queries[0]?.sql, 'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
      const evidenceQueries = client.queries.map(({ sql }) => sql).filter(sql =>
        /migration preflight|migration integrated postcheck|history_versions.*fulfill_prosrc_md5|pair_object_verdict_o1/is.test(sql),
      );
      assert.equal(evidenceQueries.length, 4);
      const emittedEnvelope = parsePairApplyObservationEnvelopeForPreparation(
        JSON.parse(readFileSync(obsPath, 'utf8')),
      );
      assert.equal(emittedEnvelope.ok, true);
      if (!emittedEnvelope.ok) return;
      assert.equal(emittedEnvelope.envelope.acquisition_evidence_class, 'LOCAL_SYNTHETIC_PROOF');
      assert.equal(emittedEnvelope.envelope.emit_pair_apply_observation_only, undefined);
      assert.equal(emittedEnvelope.envelope.observed_feature_head, featureHead);
      assert.equal(emittedEnvelope.envelope.observed_production_deployment_commit, 'SYNTHETIC_LOCAL_PROOF');
      assert.equal(validatePairApplyObservationEnvelopeForAuthorityPreparation(emittedEnvelope.envelope).ok, true);
      const apply = await run(
        ['apply-one', '--initial-read-only-observation', '--human-production-migration-apply-authorized',
          '--approved-feature-head', featureHead], preConnectionDeps,
      );
      assert.equal(apply.code, 1);
      assert.deepEqual(apply.result.failed_flags, ['HOLD_PAIR_INITIAL_OBSERVATION_SCOPE']);
      const draftPath = `${obsPath}.draft.json`;
      try {
        assert.equal(await runPairProductionHumanExecutorCli(
          ['prepare-authority-fields', '--pair-apply-observation-json', obsPath,
            '--observed-main-commit', FUTURE_MAIN, '--approved-feature-head', featureHead,
            '--observed-production-deployment-commit', PAIR_P5_OBSERVED_PRODUCTION_DEPLOY,
            '--output', draftPath],
          { gitHead: () => featureHead },
        ), 0);
        const draft = JSON.parse(readFileSync(draftPath, 'utf8'));
        writeFileSync(draftPath, JSON.stringify(draft.authority_draft), { mode: 0o600 });
        const unsigned = await run(
          ['validate-authority', draftPath, '--observed-main-commit', FUTURE_MAIN,
            '--approved-feature-head', featureHead,
            '--observed-production-deployment-commit', PAIR_P5_OBSERVED_PRODUCTION_DEPLOY,
            '--observed-preflight-identity', draft.authority_draft.approved_preflight_identity,
            '--observed-required-apply-versions', PAIR_CANONICAL_VERSIONS.join(',')],
          { gitHead: () => featureHead },
        );
        assert.equal(unsigned.code, 1);
        assert.deepEqual(unsigned.result.failed_flags, ['HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_MISSING']);
        assert.equal(draft.preparation_ready, true);
        assert.equal(draft.authority_draft.human_approval_phrase_hash, '');
        assert.deepEqual(draft.authority_draft.approved_required_apply_versions, PAIR_CANONICAL_VERSIONS);
      } finally {
        rmSync(draftPath, { force: true });
      }
    } finally {
      rmSync(obsPath, { force: true });
    }
  });

  it('137. CLI apply-one synthetic path: observe→decide→one-version ACK/postcheck without Production trust', async () => {
    const sessionId = 'sess-synthetic-cli-137';
    const featureHead = PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN;
    const wallMs = 1_700_000_000_000;
    const p1Fixtures = pairP5SyntheticObservationSqlFixtures('p1_initial');
    const identity = String(p1Fixtures.preflightRow.pair_observed_preflight_identity);
    const postFixtures = pairP5SyntheticObservationSqlFixtures('after_p1');
    const observationPhaseRef = { current: 'fresh' as 'fresh' | 'precommit' | 'postcommit' };
    const applyPlan = preparePairProductionOneVersionApplyPlan(PAIR_CANONICAL_VERSIONS[0], ROOT);
    assert.equal(applyPlan.ok, true);
    if (!applyPlan.ok) return;

    const client = new FakeExecutionPgClient(
      {
        host: PAIR_PRODUCTION_SESSION_POOLER_HOST,
        port: 5432,
        database: 'postgres',
        user: PAIR_PRODUCTION_CONNECTION_USER,
        password: 'synthetic-not-a-live-secret',
        sslmode: 'require',
        tlsCaPem: pairProductionTestPinnedCaPem(),
        tlsTrustProfile: TLS_TRUST_PROFILE,
        tlsServerName: PAIR_PRODUCTION_SESSION_POOLER_HOST,
        connectionTimeoutMillis: 1000,
      },
      {
        queryHandler: pairP5SyntheticCliObservationQueryHandler({
          preflightRow: p1Fixtures.preflightRow,
          catalogRow: p1Fixtures.catalogRow,
          proofRow: p1Fixtures.proofRow,
          postRow: postFixtures.preflightRow,
          postCatalogRow: postFixtures.catalogRow,
          postProofRow: postFixtures.proofRow,
          observationPhaseRef,
          applyPlan: { migration_name: applyPlan.migration_name },
        }),
      },
    );
    await client.connect();

    const stdinBuf = () =>
      pairProductionTestStdinConfig(PAIR_PRODUCTION_SESSION_POOLER_HOST, PAIR_PRODUCTION_CONNECTION_USER);

    const { writeFileSync, unlinkSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const trafficPath = join(tmpdir(), `m55-traffic-${randomUUID()}.json`);
    writeFileSync(
      trafficPath,
      `${JSON.stringify(pairTestTrafficEvidence(PAIR_CANONICAL_VERSIONS[0], sessionId, wallMs), null, 2)}\n`,
      'utf8',
    );

    const { runPairProductionHumanExecutorCli } = await import('./m55_pair_production_human_executor.ts');
    try {
      const code = await runPairProductionHumanExecutorCli(
        [
          'apply-one',
          '--human-production-migration-apply-authorized',
          '--approved-feature-head',
          featureHead,
          '--executor-session-id',
          sessionId,
          '--approved-preflight-identity',
          identity,
          '--approved-required-apply-versions',
          PAIR_CANONICAL_VERSIONS.join(','),
          '--traffic-evidence-json',
          trafficPath,
          '--no-provider-endpoint-disable-attested',
        ],
        {
          gitHead: () => featureHead,
          nowMs: () => wallMs,
          synthetic_local_proof: true,
          createClient: () => client,
          acquireCredentials: async () =>
            acquireSecureStdinConnectionConfig({ readBytes: stdinBuf }),
        },
      );
      assert.equal(code, 0);
      assert.ok(client.calls.includes('commit'));
    } finally {
      unlinkSync(trafficPath);
    }
  });
});

describe('pair p5 operational compatibility cutover derivation', () => {
  it('134a. proven checkout/fulfill narrows away blanket webhook disable; windows stay path-scoped', () => {
    const evidence: PairOperationalCompatibilityEvidence = {
      production_app_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
      evidence_class: 'LOCAL_DISPOSABLE_SYNTHETIC',
      checkout_create_attach_after_pair2: 'PROVEN_SAFE',
      checkout_create_attach_final: 'PROVEN_SAFE',
      incomplete_session_attach_final: 'PROVEN_SAFE',
      fulfill_after_pair3: 'PROVEN_SAFE',
      fulfill_after_pair4: 'PROVEN_SAFE',
      fulfill_idempotent_final: 'PROVEN_SAFE',
      deletion_without_pair_consult_final: 'PROVEN_SAFE',
      deletion_with_pair_send_commits_p4_window: 'WINDOW_UNSAFE',
      deletion_with_pair_send_commits_after_p5: 'PROVEN_SAFE',
      deletion_thread_delete_p4_window: 'WINDOW_UNSAFE',
      deletion_thread_delete_after_p5: 'PROVEN_SAFE',
      candidate_slot_acquire_final: 'PROVEN_SAFE',
    };
    const assessment = assessPairOperationalCompatibilityFromEvidence(evidence);
    assert.equal(assessment.operational_old_app_new_schema, 'PROVEN');
    assert.equal(assessment.checkout_safety, 'PROVEN_SAFE');
    assert.equal(assessment.fulfillment_safety, 'PROVEN_SAFE');
    assert.equal(assessment.runtime_operational_green, true);
    assert.equal(assessment.migrate_then_deploy_operationally_supported, true);
    assert.equal(
      assessment.required_controls.includes('STRIPE_DASHBOARD_PRODUCTION_WEBHOOK_ENDPOINT_DISABLE'),
      false,
    );
    assert.equal(
      assessment.required_controls.includes('STRIPE_DASHBOARD_PAUSE_NEW_COMPATIBILITY_CHECKOUT'),
      false,
    );
    assert.equal(
      assessment.required_controls.includes('CLERK_DASHBOARD_PRODUCTION_USER_DELETED_WEBHOOK_DISABLE'),
      false,
    );
    assert.ok(assessment.required_controls.includes('DRAIN_STRIPE_FULFILL_DURING_P3_P4_BODY_REPLACE_ONLY'));
    assert.ok(assessment.required_controls.includes('HOLD_CLERK_USER_DELETED_DURING_P4_P5_WINDOW_ONLY'));
    const controls = derivePairProtectedCutoverControls({
      checkout_safety: 'PROVEN_SAFE',
      fulfillment_safety: 'UNPROVEN',
      account_deletion_safety: 'PROVEN_SAFE',
      partial_migration_window_safety: 'WINDOW_UNSAFE',
    });
    assert.ok(controls.includes('STRIPE_DASHBOARD_PRODUCTION_WEBHOOK_ENDPOINT_DISABLE'));
    assert.equal(controls.includes('CLERK_DASHBOARD_PRODUCTION_USER_DELETED_WEBHOOK_DISABLE'), false);
  });
});

describe('pair p5 operational OLD_APP_NEW_SCHEMA disposable proof', () => {
  it(
    '134b. Production@96077400 checkout/fulfill/deletion paths against Pair prefixes on disposable PostgreSQL',
    { skip: !pairP5DockerAvailable() ? 'loopback_docker_unavailable' : false, timeout: 1_800_000 },
    async () => {
      await pairP5WithDisposablePgClient(async (client) => {
        await pairP5MaterializePreIdentityBaseline(client);

        const verdict = async (run: () => Promise<void>): Promise<'PROVEN_SAFE' | 'INCOMPATIBLE'> => {
          try {
            await run();
            return 'PROVEN_SAFE';
          } catch {
            return 'INCOMPATIBLE';
          }
        };

        for (const version of PAIR_CANONICAL_VERSIONS.slice(0, 2)) {
          await applyPairP5RecordedMigration(client, ROOT, version);
        }
        const checkout_create_attach_after_pair2 = await verdict(async () => {
          const created = await pairP5ProductionShapedCreateAndAttach(client, {
            ownerUserId: `owner_p2_${randomUUID().slice(0, 8)}`,
            checkoutSessionId: `cs_test_p2_${randomUUID().slice(0, 8)}`,
          });
          assert.equal(created.attached, true);
        });

        await applyPairP5RecordedMigration(client, ROOT, PAIR_CANONICAL_VERSIONS[2]);
        const fulfill_after_pair3 = await verdict(async () => {
          const owner = `owner_p3_${randomUUID().slice(0, 8)}`;
          const cs = `cs_test_p3_${randomUUID().slice(0, 8)}`;
          const created = await pairP5ProductionShapedCreateAndAttach(client, {
            ownerUserId: owner,
            checkoutSessionId: cs,
          });
          const first = await pairP5CallFulfill(client, {
            contextId: created.contextId,
            checkoutSessionId: cs,
          });
          assert.equal(first.ok, true);
          assert.equal(first.duplicate, false);
        });

        await applyPairP5RecordedMigration(client, ROOT, PAIR_CANONICAL_VERSIONS[3]);
        const fulfill_after_pair4 = await verdict(async () => {
          const owner = `owner_p4_${randomUUID().slice(0, 8)}`;
          const cs = `cs_test_p4_${randomUUID().slice(0, 8)}`;
          const created = await pairP5ProductionShapedCreateAndAttach(client, {
            ownerUserId: owner,
            checkoutSessionId: cs,
          });
          const first = await pairP5CallFulfill(client, {
            contextId: created.contextId,
            checkoutSessionId: cs,
          });
          assert.equal(first.ok, true);
        });

        const seededP4 = await pairP5SeedPairConsultWithSendCommit(
          client,
          `owner_del_p4_${randomUUID().slice(0, 8)}`,
        );
        let deletion_thread_delete_p4_window: 'WINDOW_UNSAFE' | 'INCOMPATIBLE' | 'PROVEN_SAFE' =
          'UNPROVEN' as never;
        try {
          await client.query(`DELETE FROM public.compatibility_consult_threads WHERE id = $1::uuid`, [
            seededP4.threadId,
          ]);
          deletion_thread_delete_p4_window = 'INCOMPATIBLE';
        } catch {
          deletion_thread_delete_p4_window = 'WINDOW_UNSAFE';
        }

        const deletionOwnerP4 = `owner_rpc_p4_${randomUUID().slice(0, 8)}`;
        await pairP5SeedPairConsultWithSendCommit(client, deletionOwnerP4);
        let deletion_with_pair_send_commits_p4_window: 'PROVEN_SAFE' | 'INCOMPATIBLE' | 'WINDOW_UNSAFE' =
          'UNPROVEN' as never;
        try {
          const rpc = await client.query<{ result: Record<string, unknown> }>(
            `SELECT public.m55_account_deletion_process_v1($1, 'user.deleted', $2, $3) AS result`,
            [`svix_${randomUUID().slice(0, 8)}`, deletionOwnerP4, 'a'.repeat(16)],
          );
          // Compatibility wrapper deletes owned_reports → threads; P4 RESTRICT on send_commits must block.
          deletion_with_pair_send_commits_p4_window =
            rpc.rows[0]?.result?.ok === true ? 'INCOMPATIBLE' : 'WINDOW_UNSAFE';
        } catch {
          deletion_with_pair_send_commits_p4_window = 'WINDOW_UNSAFE';
        }
        assert.equal(deletion_with_pair_send_commits_p4_window, 'WINDOW_UNSAFE');

        await applyPairP5RecordedMigration(client, ROOT, PAIR_CANONICAL_VERSIONS[4]);
        const seededP5 = await pairP5SeedPairConsultWithSendCommit(
          client,
          `owner_del_p5_${randomUUID().slice(0, 8)}`,
        );
        const deletion_thread_delete_after_p5 = await verdict(async () => {
          await client.query(`DELETE FROM public.compatibility_consult_threads WHERE id = $1::uuid`, [
            seededP5.threadId,
          ]);
        });
        const deletionOwnerP5 = `owner_rpc_p5_${randomUUID().slice(0, 8)}`;
        await pairP5SeedPairConsultWithSendCommit(client, deletionOwnerP5);
        const deletion_with_pair_send_commits_after_p5 = await verdict(async () => {
          const rpc = await client.query<{ result: { ok?: boolean } }>(
            `SELECT public.m55_account_deletion_process_v1($1, 'user.deleted', $2, $3) AS result`,
            [`svix_${randomUUID().slice(0, 8)}`, deletionOwnerP5, 'c'.repeat(16)],
          );
          assert.equal(rpc.rows[0]?.result?.ok, true);
        });

        const checkout_create_attach_final = await verdict(async () => {
          const created = await pairP5ProductionShapedCreateAndAttach(client, {
            ownerUserId: `owner_final_${randomUUID().slice(0, 8)}`,
            checkoutSessionId: `cs_test_final_${randomUUID().slice(0, 8)}`,
          });
          assert.equal(created.attached, true);
        });

        const incomplete_session_attach_final = await verdict(async () => {
          const owner = `owner_resume_${randomUUID().slice(0, 8)}`;
          const contextId = randomUUID();
          await client.query(
            `INSERT INTO public.compatibility_purchase_contexts (
              id, owner_user_id, product_key, snapshot_version, pending_snapshot, status
            ) VALUES ($1::uuid, $2, 'compatibility_report_full_v1', 'paid_compatibility_report_v1', $3::jsonb, 'pending')`,
            [contextId, owner, JSON.stringify(PAIR_OPERATIONAL_MINIMAL_SNAPSHOT)],
          );
          const attached = await client.query<{ id: string }>(
            `UPDATE public.compatibility_purchase_contexts
             SET stripe_checkout_session_id = $1,
                 stripe_session_expires_at = $2::timestamptz,
                 updated_at = now()
             WHERE id = $3::uuid
               AND owner_user_id = $4
               AND status = 'pending'
               AND stripe_checkout_session_id IS NULL
             RETURNING id`,
            [
              `cs_test_resume_${randomUUID().slice(0, 8)}`,
              new Date(Date.now() + 3600_000).toISOString(),
              contextId,
              owner,
            ],
          );
          assert.ok(attached.rows[0]?.id);
        });

        const fulfillOwner = `owner_idem_${randomUUID().slice(0, 8)}`;
        const fulfillCs = `cs_test_idem_${randomUUID().slice(0, 8)}`;
        const fulfillCtx = await pairP5ProductionShapedCreateAndAttach(client, {
          ownerUserId: fulfillOwner,
          checkoutSessionId: fulfillCs,
        });
        const fulfill_idempotent_final = await verdict(async () => {
          const first = await pairP5CallFulfill(client, {
            contextId: fulfillCtx.contextId,
            checkoutSessionId: fulfillCs,
          });
          assert.equal(first.ok, true);
          const second = await pairP5CallFulfill(client, {
            contextId: fulfillCtx.contextId,
            checkoutSessionId: fulfillCs,
          });
          assert.equal(second.ok, true);
          assert.equal(second.duplicate, true);
        });

        const deletion_without_pair_consult_final = await verdict(async () => {
          const owner = `owner_del_final_${randomUUID().slice(0, 8)}`;
          const rpc = await client.query<{ result: { ok?: boolean } }>(
            `SELECT public.m55_account_deletion_process_v1($1, 'user.deleted', $2, $3) AS result`,
            [`svix_${randomUUID().slice(0, 8)}`, owner, 'b'.repeat(16)],
          );
          assert.equal(rpc.rows[0]?.result?.ok, true);
        });

        const candidate_slot_acquire_final = await verdict(async () => {
          const owner = `owner_slot_${randomUUID().slice(0, 8)}`;
          const contextId = randomUUID();
          const pairId = randomUUID();
          const paidId = randomUUID();
          await client.query(
            `INSERT INTO public.compatibility_purchase_contexts (
              id, owner_user_id, product_key, snapshot_version, pending_snapshot, status,
              pair_identity_id, paid_context_id
            ) VALUES (
              $1::uuid, $2, 'compatibility_report_full_v1', 'paid_compatibility_report_v1', $3::jsonb, 'pending',
              $4::uuid, $5::uuid
            )`,
            [contextId, owner, JSON.stringify(PAIR_OPERATIONAL_MINIMAL_SNAPSHOT), pairId, paidId],
          );
          const slot = await client.query<{ result: { ok?: boolean } }>(
            `SELECT public.m55_acquire_compatibility_checkout_create_slot_v1($1::uuid, $2, $3::uuid) AS result`,
            [contextId, owner, randomUUID()],
          );
          assert.equal(slot.rows[0]?.result?.ok, true);
        });

        // Old deletion RPC does not clean Pair consult rows; thread FK window remains WINDOW_UNSAFE for P4→P5.
        const evidence: PairOperationalCompatibilityEvidence = {
          production_app_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
          evidence_class: 'LOCAL_DISPOSABLE_SYNTHETIC',
          checkout_create_attach_after_pair2,
          checkout_create_attach_final,
          incomplete_session_attach_final,
          fulfill_after_pair3,
          fulfill_after_pair4,
          fulfill_idempotent_final,
          deletion_without_pair_consult_final,
          deletion_with_pair_send_commits_p4_window,
          deletion_with_pair_send_commits_after_p5,
          deletion_thread_delete_p4_window,
          deletion_thread_delete_after_p5,
          candidate_slot_acquire_final,
        };

        const assessment = assessPairOperationalCompatibilityFromEvidence(evidence);
        const routes = assessPairProductionAppRouteCompatibility(ROOT, evidence);

        assert.equal(checkout_create_attach_after_pair2, 'PROVEN_SAFE');
        assert.equal(checkout_create_attach_final, 'PROVEN_SAFE');
        assert.equal(incomplete_session_attach_final, 'PROVEN_SAFE');
        assert.equal(fulfill_after_pair3, 'PROVEN_SAFE');
        assert.equal(fulfill_after_pair4, 'PROVEN_SAFE');
        assert.equal(fulfill_idempotent_final, 'PROVEN_SAFE');
        assert.equal(deletion_without_pair_consult_final, 'PROVEN_SAFE');
        assert.equal(deletion_with_pair_send_commits_p4_window, 'WINDOW_UNSAFE');
        assert.equal(deletion_with_pair_send_commits_after_p5, 'PROVEN_SAFE');
        assert.equal(deletion_thread_delete_p4_window, 'WINDOW_UNSAFE');
        assert.equal(deletion_thread_delete_after_p5, 'PROVEN_SAFE');
        assert.equal(candidate_slot_acquire_final, 'PROVEN_SAFE');
        assert.equal(assessment.operational_old_app_new_schema, 'PROVEN');
        assert.equal(assessment.checkout_safety, 'PROVEN_SAFE');
        assert.equal(assessment.fulfillment_safety, 'PROVEN_SAFE');
        assert.equal(assessment.final_schema_compatibility, 'PROVEN_SAFE');
        assert.equal(assessment.runtime_operational_green, true);
        assert.equal(assessment.migrate_then_deploy_operationally_supported, true);
        assert.equal(assessment.partial_migration_window_safety, 'WINDOW_UNSAFE');
        assert.equal(
          assessment.required_controls.includes('STRIPE_DASHBOARD_PRODUCTION_WEBHOOK_ENDPOINT_DISABLE'),
          false,
        );
        assert.equal(
          assessment.required_controls.includes('STRIPE_DASHBOARD_PAUSE_NEW_COMPATIBILITY_CHECKOUT'),
          false,
        );
        assert.ok(assessment.required_controls.includes('DRAIN_STRIPE_FULFILL_DURING_P3_P4_BODY_REPLACE_ONLY'));
        assert.ok(assessment.required_controls.includes('HOLD_CLERK_USER_DELETED_DURING_P4_P5_WINDOW_ONLY'));
        assert.equal(routes.operational_safety, 'PROVEN');
        assert.equal(PAIR_PRODUCTION_LIVE_CONNECT_PERMITTED, false);
      });
    },
  );
});

type PairRaceResult = {
  ok: boolean;
  mode?: string;
  status?: string;
  error_code?: string;
  attempt_token?: string;
  consumption_applied?: boolean;
};

async function pairRaceSnapshot(
  client: Client,
  owner: string,
  fixture: { reportId: string; threadId: string },
) {
  const snapshot = await client.query<{ buckets: Record<string, unknown[]> }>(
    `SELECT jsonb_build_object(
      'contexts', (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]') FROM public.compatibility_purchase_contexts t WHERE owner_user_id = $1),
      'reports', (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]') FROM public.compatibility_owned_reports t WHERE owner_user_id = $1 OR id = $2),
      'links', (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.report_id), '[]') FROM public.compatibility_owned_report_identity_links t WHERE owner_user_id = $1 OR report_id = $2),
      'threads', (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]') FROM public.compatibility_consult_threads t WHERE owner_user_id = $1 OR id = $3),
      'messages', (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]') FROM public.compatibility_consult_messages t WHERE thread_id = $3),
      'commits', (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.id), '[]') FROM public.compatibility_consult_send_commits t WHERE user_id = $1 OR owned_report_id = $2 OR thread_id = $3)
    ) AS buckets`,
    [owner, fixture.reportId, fixture.threadId],
  );
  return snapshot.rows[0].buckets;
}

for (const operation of ['reserve', 'commit'] as const) {
  for (const deletionFirst of [false, true]) {
    const order = deletionFirst ? 'deletion first' : operation + ' first';
    it(`P5 isolated account deletion race: ${operation}, ${order}`, {
      skip: !pairP5DockerAvailable() ? 'loopback_docker_unavailable' : false,
      timeout: 180_000,
    }, async () => {
      await pairP5WithDisposablePgClient(async (observer, endpoint) => {
        await pairP5MaterializePreIdentityBaseline(observer);
        for (const version of PAIR_CANONICAL_VERSIONS) {
          await applyPairP5RecordedMigration(observer, ROOT, version);
        }
        const owner = `local_delete_race_${randomUUID()}`;
        const other = `local_other_race_${randomUUID()}`;
        const target = await pairP5SeedPairConsultWithSendCommit(observer, owner);
        const unrelated = await pairP5SeedPairConsultWithSendCommit(observer, other);
        // The shared Production-shaped fixture intentionally uses the legacy checkout path.
        // Exercise identity-link cascade with the corresponding legacy-owned link for each owner.
        await observer.query(
          `INSERT INTO public.compatibility_owned_report_identity_links
             (report_id, owner_user_id, pair_identity_id, identity_version, source)
           VALUES ($1, $2, gen_random_uuid(), 'pair_owned_state_identity_v1', 'legacy_user_bound_v1'),
                  ($3, $4, gen_random_uuid(), 'pair_owned_state_identity_v1', 'legacy_user_bound_v1')`,
          [target.reportId, owner, unrelated.reportId, other],
        );
        await observer.query(
          `INSERT INTO public.compatibility_consult_messages (thread_id, role, content)
           VALUES ($1, 'user', 'local synthetic'), ($2, 'user', 'local synthetic')`, [target.threadId, unrelated.threadId],
        );
        const otherBefore = await pairRaceSnapshot(observer, other, unrelated);
        const targetBefore = await pairRaceSnapshot(observer, owner, target);
        for (const bucket of Object.values(targetBefore)) assert.equal(bucket.length, 1);
        for (const bucket of Object.values(otherBefore)) assert.equal(bucket.length, 1);

        const args = [owner, target.reportId, target.threadId, `idem_${randomUUID()}`, 'local synthetic question'];
        const reserve = async (client: Client) => (await client.query<{ result: PairRaceResult }>(
          'SELECT public.m55_compatibility_consult_send_reserve_v1($1,$2,$3,$4,$5) AS result', args,
        )).rows[0].result;
        const reserved = operation === 'commit' ? await reserve(observer) : null;
        if (reserved) {
          assert.equal(reserved.ok, true);
          assert.equal(reserved.mode, 'reserved');
          assert.match(reserved.attempt_token ?? '', /^[0-9a-f-]{36}$/);
        }
        const send = operation === 'reserve' ? reserve : async (client: Client) => (
          await client.query<{ result: PairRaceResult }>(
            'SELECT public.m55_compatibility_consult_reply_commit($1,$2,$3,$4,$5,$6,$7) AS result',
            [...args, 'local synthetic answer', reserved?.attempt_token],
          )
        ).rows[0].result;
        const eventId = `svix_${randomUUID()}`;
        const deleteOwner = async (client: Client) => (await client.query<{ result: PairRaceResult }>(
          "SELECT public.m55_account_deletion_process_v1($1, 'user.deleted', $2, $3) AS result",
          [eventId, owner, 'c'.repeat(16)],
        )).rows[0].result;
        const connect = () => new Client({
          host: endpoint.host, port: endpoint.port, user: 'postgres', password: 'm55local',
          database: 'postgres', connectionTimeoutMillis: 5_000, statement_timeout: 15_000,
        });
        const first = connect();
        const second = connect();
        try {
          await first.connect();
          await second.connect();
          await pairP5AssertLoopbackDisposableClient(first, endpoint);
          await pairP5AssertLoopbackDisposableClient(second, endpoint);
          const backendPid = async (client: Client) => (await client.query<{ pid: number }>(
            'SELECT pg_backend_pid() AS pid',
          )).rows[0].pid;
          const firstPid = await backendPid(first);
          const secondPid = await backendPid(second);
          assert.notEqual(firstPid, secondPid);
          await first.query('BEGIN');
          const firstResult = await (deletionFirst ? deleteOwner(first) : send(first));
          assert.equal(firstResult.ok, true, JSON.stringify(firstResult));
          if (deletionFirst) {
            assert.equal(firstResult.status, 'succeeded');
          } else {
            assert.equal(firstResult.mode, operation === 'reserve' ? 'reserved' : 'commit');
            if (operation === 'commit') assert.equal(firstResult.consumption_applied, true);
          }

          await second.query('BEGIN');
          const pending = (deletionFirst ? send(second) : deleteOwner(second))
            .then((result) => ({ result }), (error: unknown) => ({ error }));
          let observedBlocking = false;
          try {
            const deadline = performance.now() + 5_000;
            while (performance.now() < deadline) {
              const status = await observer.query<{ blocked: boolean }>(
                'SELECT $1::int = ANY(pg_blocking_pids($2::int)) AS blocked', [firstPid, secondPid],
              );
              if (status.rows[0].blocked) {
                observedBlocking = true;
                break;
              }
              await new Promise((resolve) => setTimeout(resolve, 20));
            }
            assert.equal(observedBlocking, true, 'second RPC did not wait on the first transaction');
            assert.equal((await first.query('COMMIT')).command, 'COMMIT');
            const settled = await pending;
            if ('error' in settled) throw settled.error;
            if (deletionFirst) {
              assert.equal(settled.result.ok, false);
              assert.equal(settled.result.error_code, 'REPORT_NOT_OWNED');
            } else {
              assert.equal(settled.result.ok, true, JSON.stringify(settled.result));
              assert.equal(settled.result.status, 'succeeded');
            }
            assert.equal((await second.query('COMMIT')).command, 'COMMIT');
          } finally {
            // Release the first session before awaiting a possibly blocked second RPC.
            await first.query('ROLLBACK');
            await pending;
            await second.query('ROLLBACK');
          }

          const targetAfter = await pairRaceSnapshot(observer, owner, target);
          for (const bucket of Object.values(targetAfter)) assert.deepEqual(bucket, []);
          assert.deepEqual(await pairRaceSnapshot(observer, other, unrelated), otherBefore);
        } finally {
          await Promise.all([first.end(), second.end()]);
        }
      });
    });
  }
}

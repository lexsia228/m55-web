/**
 * M55 Production deployment + migration authority.
 * Live Production sockets open only with explicit Human-executor grants or
 * PAIR_PRODUCTION_LIVE_CONNECT_PERMITTED (global default remains false).
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import {
  claimPairProductionAuthorityNonce,
  pairProductionAuthorityNonceFile,
  pairProductionAuthorityNonceSpent,
  pairProductionVerifiedAuthorityExpiry,
} from './m55_pair_production_authority_signature.ts';


import {
  readPairP5MigrationNormalizedStatements,
  resolvePairP5MigrationSqlArtifact,
} from '../../lib/m55/previewRemoteApply/pairP5DisposablePgMigrationMaterialization.ts';
import {
  APPROVED_PREVIEW_PROJECT_REF,
  calculateCanonicalHostFingerprint,
  expectedConnectionUserForProjectRef,
  SESSION_POOLER_HOST,
  SESSION_POOLER_HOST_FINGERPRINT_SHA256,
  SESSION_POOLER_TLS_SERVER_NAME,
  TLS_TRUST_PROFILE,
} from '../../lib/m55/previewRemoteApply/remoteConnectionAuthority.ts';
import {
  acquireSecureStdinConnectionConfig,
  validatePinnedTlsCaPem,
  type ExecutionCredentialAcquisitionResult,
  type ParsedConnectionSecrets,
} from '../../lib/m55/previewRemoteApply/remoteExecutionCredentialAcquirer.ts';
import type { CommitResponseClass } from '../../lib/m55/previewRemoteApply/remoteExecutionLifecycleAuthority.ts';
import {
  createDefaultExecutionPgClient,
  EXECUTION_PG_TRANSPORT_EVIDENCE_PROFILE,
  type ExecutionPgClient,
  type ExecutionPgClientConfig,
} from '../../lib/m55/previewRemoteApply/remoteExecutionPgTransport.ts';
import { TIMEOUT_POLICY } from '../../lib/m55/previewRemoteApply/timeoutPolicy.ts';
import { HISTORY_INSERT_SQL_METADATA } from '../../lib/m55/previewRemoteApply/types.ts';

export const AUTHORITY_SCHEMA_VERSION =
  'm55_production_deployment_migration_authority_v1' as const;

export const PRODUCTION_VERCEL_PROJECT = 'm55-official/m55-webv2' as const;
export const PRODUCTION_VERCEL_ENVIRONMENT = 'Production' as const;
export const PRODUCTION_SUPABASE_ORG = 'm55-soul' as const;
export const PRODUCTION_SUPABASE_PROJECT = 'm55-soul-core' as const;
export const PRODUCTION_SUPABASE_BRANCH = 'main' as const;
export const PRODUCTION_SUPABASE_ENVIRONMENT = 'PRODUCTION' as const;
export const PRODUCTION_SUPABASE_SOURCE = 'Primary Database' as const;
export const PRODUCTION_SUPABASE_ROLE = 'postgres' as const;
export const PRODUCTION_DATABASE_NAME = 'postgres' as const;

export const CLERK_IDENTITY_UNKNOWN = 'UNKNOWN' as const;

export const APPROVED_CONNECTION_MECHANISMS = [
  'SECURE_STDIN_CONNECTION_CONFIG_v1',
  'TEMP_PGPASSFILE_0600_v1',
] as const;

export const BASELINE_RELATIONS = [
  'consult_messages',
  'consult_send_commits',
  'consult_threads',
  'dtr_guest_drafts',
  'dtr_report_snapshots',
  'entitlement_rights',
  'entitlements',
  'failed_fulfillments',
  'one_time_fulfillments',
  'reply_documents',
  'reply_sessions',
  'reply_ticket_wallets',
  'reply_wallet_ledgers',
  'stripe_events',
  'stripe_processed_events',
] as const;

export const CHAIN_OBJECTS = [
  'clerk_webhook_events',
  'm55_account_deletion_process_v1',
  'entitlements_user_id_key_unique',
  'dtr_report_snapshots_visible_unique',
] as const;

export const PRODUCTION_ENV_KEY_NAMES = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY',
  'CLERK_SECRET_KEY',
  'CLERK_WEBHOOK_SIGNING_SECRET',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'STRIPE_PRICE_DTR_CORE_LIGHT_V1',
  'STRIPE_PRICE_DTR_CORE_FULL_V1',
  'STRIPE_PRICE_DTR_CORE_LIGHT_TO_FULL_UPGRADE_V1',
] as const;

export const DEPLOYMENT_OUTCOME_CLASSES = [
  'DEPLOYMENT_READY_EXACT',
  'DEPLOYMENT_NOT_FOUND',
  'DEPLOYMENT_BUILDING',
  'DEPLOYMENT_FAILED',
  'DEPLOYMENT_COMMIT_MISMATCH',
  'DEPLOYMENT_BINDING_MISMATCH',
  'DEPLOYMENT_ALIAS_MISMATCH',
  'DEPLOYMENT_ACK_AMBIGUOUS',
] as const;

export type DeploymentOutcomeClass = (typeof DEPLOYMENT_OUTCOME_CLASSES)[number];

export const PREFLIGHT_CLASSIFICATIONS = [
  'GREENFIELD_READY',
  'ALREADY_APPLIED',
  'PARTIAL_STATE_RECONCILIATION_REQUIRED',
  'HISTORY_ONLY_DRIFT',
  'SCHEMA_ONLY_DRIFT',
  'HOLD_UNKNOWN',
] as const;

export const PER_VERSION_STATUSES = [
  'APPLIED_EXACT',
  'REQUIRED_APPLY',
  'BLOCKED_BY_PREDECESSOR',
  'HISTORY_SCHEMA_CONFLICT',
  'OBJECT_STATE_PARTIAL',
  'UNKNOWN',
] as const;

export type PerVersionStatus = (typeof PER_VERSION_STATUSES)[number];

export const COMPATIBILITY_CLASSIFICATIONS = [
  'BOTH_CROSS_COMPATIBLE',
  'MIGRATE_THEN_DEPLOY_REQUIRED',
  'DEPLOY_THEN_MIGRATE_ALLOWED',
  'STAGED_PROTECTED_CUTOVER_REQUIRED',
  'HOLD_COMPATIBILITY_UNPROVEN',
] as const;

export type CompatibilityClassification = (typeof COMPATIBILITY_CLASSIFICATIONS)[number];

export const ROLLOUT_ORDERS = [
  'MIGRATE_THEN_DEPLOY',
  'DEPLOY_THEN_MIGRATE',
  'STAGED_PROTECTED_CUTOVER',
  'NONE',
] as const;

export type RolloutOrder = (typeof ROLLOUT_ORDERS)[number];

export const COMMON_PREFIX_STEPS = [
  'C0',
  'C1',
  'C2',
  'C3',
  'C4',
  'C5',
  'C6',
  'C7',
  'C8',
] as const;

export type PerVersionPlanEntry = {
  ordinal: MigrationRegistryEntry['ordinal'];
  version: string;
  status: PerVersionStatus;
};

export type PreflightApplyPlan = {
  preflight_identity: string;
  preflight_classification: (typeof PREFLIGHT_CLASSIFICATIONS)[number];
  per_version_plan: readonly PerVersionPlanEntry[];
  required_apply_versions: readonly string[];
  already_applied_versions: readonly string[];
  blocked_versions: readonly string[];
  conflicting_versions: readonly string[];
  unknown_versions: readonly string[];
  dependency_order_valid: boolean;
  apply_set_exact: boolean;
  unconditional_apply_forbidden: true;
  apply_required: boolean;
  stop_required: boolean;
};

export type CompatibilityMatrixInput = {
  old_app_new_schema: boolean | 'UNKNOWN';
  new_app_old_schema: boolean | 'UNKNOWN';
};

export type CompatibilityMatrixResult = {
  classification: CompatibilityClassification;
  selected_order: RolloutOrder;
  old_app_new_schema: boolean | 'UNKNOWN';
  new_app_old_schema: boolean | 'UNKNOWN';
};

export const POSTCHECK_CLASSIFICATIONS = [
  'PRODUCTION_CHAIN_GREEN',
  'PRODUCTION_CHAIN_HOLD_HISTORY_DRIFT',
  'PRODUCTION_CHAIN_HOLD_OBJECT_MISMATCH',
  'PRODUCTION_CHAIN_HOLD_PRIVILEGE_MISMATCH',
  'PRODUCTION_CHAIN_HOLD_PURCHASE_CONTRACT',
  'PRODUCTION_CHAIN_HOLD_DELETION_CONTRACT',
  'PRODUCTION_CHAIN_HOLD_SCHEMA_CACHE',
  'PRODUCTION_CHAIN_UNKNOWN',
] as const;

export const DEPLOYMENT_STEPS = [
  'D0',
  'D1',
  'D2',
  'D3',
  'D4',
  'D5',
  'D6',
  'D7',
  'D8',
  'D9',
  'D10',
  'D11',
  'D12',
] as const;

export const MIGRATION_APPLY_STEPS = [
  'M0',
  'M1',
  'M2',
  'M3',
  'M4',
  'M5',
  'M6',
  'M7',
  'M8',
  'M9',
  'M10',
  'M11',
  'M12',
  'M13',
  'M14',
  'M15',
  'M16',
] as const;

export const COMMIT_ACK_CLASSES = [
  'DEFINITIVE_COMMIT_ACK',
  'DEFINITIVE_ROLLBACK',
  'TRANSPORT_FAILED_BEFORE_BEGIN',
  'TRANSPORT_FAILED_BEFORE_COMMIT',
  'TRANSPORT_FAILED_AFTER_COMMIT_SEND',
  'COMMIT_ACK_AMBIGUOUS',
  'UNKNOWN',
] as const;

export type MigrationRegistryEntry = {
  ordinal: `P${1 | 2 | 3 | 4 | 5 | 6 | 7}`;
  version: string;
  path: string;
  sha256: string;
  bytes: number;
  line_count: number;
  statement_count: number;
  predecessor: string | null;
  history_version: string;
  object_classes: readonly string[];
  immutable: true;
};

export const MIGRATION_REGISTRY_PATHS: readonly {
  ordinal: MigrationRegistryEntry['ordinal'];
  version: string;
  path: string;
  predecessor: string | null;
  object_classes: readonly string[];
}[] = [
  {
    ordinal: 'P1',
    version: '20260614000000',
    path: 'docs/planning/preview-baseline/migrations/20260614000000_preview_production_aligned_baseline_p1.sql',
    predecessor: null,
    object_classes: ['baseline_relations', 'baseline_indexes', 'baseline_constraints'],
  },
  {
    ordinal: 'P2',
    version: '20260615000001',
    path: 'supabase/migrations/20260615000001_failed_fulfillments_user_ref_hash.sql',
    predecessor: '20260614000000',
    object_classes: ['column', 'index', 'check_constraint'],
  },
  {
    ordinal: 'P3',
    version: '20260615000002',
    path: 'supabase/migrations/20260615000002_m55_account_deletion_ledger_v1.sql',
    predecessor: '20260615000001',
    object_classes: ['table', 'index', 'check_constraint'],
  },
  {
    ordinal: 'P4',
    version: '20260615000003',
    path: 'supabase/migrations/20260615000003_m55_account_deletion_process_rpc_v1.sql',
    predecessor: '20260615000002',
    object_classes: ['function', 'privilege'],
  },
  {
    ordinal: 'P5',
    version: '20260615000004',
    path: 'supabase/migrations/20260615000004_m55_entitlements_and_rights_access_security_v1.sql',
    predecessor: '20260615000003',
    object_classes: ['policy', 'privilege', 'rls'],
  },
  {
    ordinal: 'P6',
    version: '20260615000005',
    path: 'supabase/migrations/20260615000005_m55_dtr_visible_report_uniqueness_v1.sql',
    predecessor: '20260615000004',
    object_classes: ['index', 'function', 'trigger'],
  },
  {
    ordinal: 'P7',
    version: '20260615000006',
    path: 'supabase/migrations/20260615000006_m55_entitlements_unique_index_cleanup_v1.sql',
    predecessor: '20260615000005',
    object_classes: ['index', 'constraint'],
  },
];

export const CANONICAL_VERSIONS = MIGRATION_REGISTRY_PATHS.map((e) => e.version);

export type ProductionDeploymentMigrationAuthority = {
  schema_version: typeof AUTHORITY_SCHEMA_VERSION;
  gate_title: string;
  approved_main_commit: string;
  approved_main_parent_1: string;
  approved_main_parent_2: string;
  approved_feature_head: string;
  approved_origin_main_before_merge: string;
  final_rc_gate: string;
  final_rc_verdict: string;
  final_rc_evidence_identity: string;
  preview_deletion_smoke_gate: string;
  preview_deletion_smoke_verdict: string;
  preview_deletion_smoke_evidence_identity: string;
  production_vercel_project: typeof PRODUCTION_VERCEL_PROJECT;
  production_vercel_environment: typeof PRODUCTION_VERCEL_ENVIRONMENT;
  production_supabase_org: typeof PRODUCTION_SUPABASE_ORG;
  production_supabase_project: typeof PRODUCTION_SUPABASE_PROJECT;
  production_supabase_branch: typeof PRODUCTION_SUPABASE_BRANCH;
  production_supabase_environment: typeof PRODUCTION_SUPABASE_ENVIRONMENT;
  production_supabase_source: typeof PRODUCTION_SUPABASE_SOURCE;
  production_supabase_role: typeof PRODUCTION_SUPABASE_ROLE;
  production_database_name: typeof PRODUCTION_DATABASE_NAME;
  production_clerk_instance_identity: string;
  approved_deployment_identity: string;
  approved_deployment_commit: string;
  approved_migration_registry: readonly MigrationRegistryEntry[];
  approved_connection_mechanism: (typeof APPROVED_CONNECTION_MECHANISMS)[number];
  ca_pin_identity_or_exact_human_match_marker: string;
  human_approval_phrase_hash: string;
  issued_at: string;
  expires_at: string;
  single_use: true;
  execution_nonce_hash: string;
  consumed: boolean;
  dns_blocker_resolved: boolean;
  approved_preflight_identity: string;
  approved_preflight_classification: (typeof PREFLIGHT_CLASSIFICATIONS)[number];
  approved_required_apply_versions: readonly string[];
  approved_already_applied_versions: readonly string[];
  approved_blocked_versions: readonly string[];
  approved_per_version_plan: readonly PerVersionPlanEntry[];
  compatibility_classification: CompatibilityClassification;
  selected_rollout_order: RolloutOrder;
  old_app_new_schema_compatible: boolean;
  new_app_old_schema_compatible: boolean;
  current_production_deployment_commit: string;
  current_schema_identity: string;
  candidate_main_commit: string;
  unconditional_apply_all?: false;
};

export type AuthorityValidationResult = {
  schema_version: typeof AUTHORITY_SCHEMA_VERSION;
  ready: boolean;
  failed_flags: string[];
  unknown_flags: string[];
  next_gate: string;
};

export type DeploymentDiscoveryInput = {
  vercel_project: string;
  vercel_environment: string;
  branch: string;
  commit_sha: string;
  alias_points_to_deployment: boolean;
  build_status: 'READY' | 'BUILDING' | 'FAILED' | 'UNKNOWN';
  preview_binding_detected: boolean;
  ack_class: 'DEFINITIVE' | 'AMBIGUOUS';
};

export type RollbackStopRow = {
  row_id: number;
  phase: string;
  first_predicate: string;
  immediate_stop: true;
  read_only_classification: string;
  retry_allowed: false;
  recovery: 'forward_fix' | 'revert' | 'abort_unpublished' | 'read_only_classify';
  human_approval_required: boolean;
  release_state: string;
  next_gate: string;
};

export const ROLLBACK_STOP_MATRIX: readonly RollbackStopRow[] = [
  {
    row_id: 1,
    phase: 'main_push',
    first_predicate: 'HOLD_MAIN_PUSH_ACK_AMBIGUOUS',
    immediate_stop: true,
    read_only_classification: 'remote_main_sha_inspection_only',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-MAIN-INTEGRATION-RECOVERY',
  },
  {
    row_id: 2,
    phase: 'deployment',
    first_predicate: 'DEPLOYMENT_NOT_FOUND',
    immediate_stop: true,
    read_only_classification: 'deployment_discovery_read_only',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-DEPLOYMENT-VERIFICATION',
  },
  {
    row_id: 3,
    phase: 'deployment',
    first_predicate: 'DEPLOYMENT_BUILDING',
    immediate_stop: true,
    read_only_classification: 'wait_bound_exceeded_stop',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: false,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-DEPLOYMENT-VERIFICATION',
  },
  {
    row_id: 4,
    phase: 'deployment',
    first_predicate: 'DEPLOYMENT_FAILED',
    immediate_stop: true,
    read_only_classification: 'build_log_read_only',
    retry_allowed: false,
    recovery: 'forward_fix',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-DEPLOY-FORWARD-FIX',
  },
  {
    row_id: 5,
    phase: 'deployment',
    first_predicate: 'DEPLOYMENT_COMMIT_MISMATCH',
    immediate_stop: true,
    read_only_classification: 'deployment_identity_mismatch',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-DEPLOYMENT-VERIFICATION',
  },
  {
    row_id: 6,
    phase: 'deployment',
    first_predicate: 'DEPLOYMENT_BINDING_MISMATCH',
    immediate_stop: true,
    read_only_classification: 'binding_exact_match_required',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-DEPLOYMENT-VERIFICATION',
  },
  {
    row_id: 7,
    phase: 'preflight',
    first_predicate: 'HOLD_PREFLIGHT_MISMATCH',
    immediate_stop: true,
    read_only_classification: 'preflight_classification_only',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-MIGRATION-PREFLIGHT-REVIEW',
  },
  {
    row_id: 8,
    phase: 'migration_apply',
    first_predicate: 'TRANSPORT_FAILED_BEFORE_BEGIN',
    immediate_stop: true,
    read_only_classification: 'connection_identity_reconfirm',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-MIGRATION-RECOVERY',
  },
  {
    row_id: 9,
    phase: 'migration_apply',
    first_predicate: 'SQL_FAILURE_BEFORE_COMMIT',
    immediate_stop: true,
    read_only_classification: 'definitive_rollback_expected',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-MIGRATION-RECOVERY',
  },
  {
    row_id: 10,
    phase: 'migration_apply',
    first_predicate: 'TRANSPORT_FAILED_AFTER_COMMIT_SEND',
    immediate_stop: true,
    read_only_classification: 'fresh_read_only_postcheck_required',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-MIGRATION-RECOVERY',
  },
  {
    row_id: 11,
    phase: 'migration_apply',
    first_predicate: 'DEFINITIVE_ROLLBACK',
    immediate_stop: true,
    read_only_classification: 'version_not_applied',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-MIGRATION-RECOVERY',
  },
  {
    row_id: 12,
    phase: 'postcheck',
    first_predicate: 'HISTORY_SCHEMA_DISAGREEMENT',
    immediate_stop: true,
    read_only_classification: 'history_schema_drift',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-MIGRATION-RECOVERY',
  },
  {
    row_id: 13,
    phase: 'postcheck',
    first_predicate: 'PRODUCTION_CHAIN_HOLD_OBJECT_MISMATCH',
    immediate_stop: true,
    read_only_classification: 'object_registry_mismatch',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-MIGRATION-RECOVERY',
  },
  {
    row_id: 14,
    phase: 'postcheck',
    first_predicate: 'PRODUCTION_CHAIN_HOLD_SCHEMA_CACHE',
    immediate_stop: true,
    read_only_classification: 'schema_cache_not_ready',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-MIGRATION-RECOVERY',
  },
  {
    row_id: 15,
    phase: 'runtime',
    first_predicate: 'UNEXPECTED_LIVE_TRAFFIC_INCIDENT',
    immediate_stop: true,
    read_only_classification: 'incident_read_only_triage',
    retry_allowed: false,
    recovery: 'forward_fix',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-INCIDENT-RECOVERY',
  },
  {
    row_id: 16,
    phase: 'compatibility',
    first_predicate: 'HOLD_COMPATIBILITY_UNPROVEN',
    immediate_stop: true,
    read_only_classification: 'compatibility_matrix_read_only',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-COMPATIBILITY-AUDIT-REVIEW',
  },
  {
    row_id: 17,
    phase: 'preflight',
    first_predicate: 'HOLD_REQUIRED_APPLY_SET_AMBIGUOUS',
    immediate_stop: true,
    read_only_classification: 'apply_set_exact_required',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-MIGRATION-PREFLIGHT-REVIEW',
  },
  {
    row_id: 18,
    phase: 'migration_apply',
    first_predicate: 'HOLD_APPLY_SET_CHANGED_AFTER_APPROVAL',
    immediate_stop: true,
    read_only_classification: 'fresh_preflight_required',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-MIGRATION-PREFLIGHT-REVIEW',
  },
  {
    row_id: 19,
    phase: 'migration_apply',
    first_predicate: 'HOLD_UNAPPROVED_VERSION_REQUESTED',
    immediate_stop: true,
    read_only_classification: 'approved_apply_set_only',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-MIGRATION-APPLY-AUTHORITY-REVIEW',
  },
  {
    row_id: 20,
    phase: 'deployment',
    first_predicate: 'HOLD_DEPLOY_BEFORE_COMPATIBILITY_AUDIT',
    immediate_stop: true,
    read_only_classification: 'compatibility_audit_required_before_deploy',
    retry_allowed: false,
    recovery: 'read_only_classify',
    human_approval_required: true,
    release_state: 'BLOCKED',
    next_gate: 'CATEGORY-1-M55-PRODUCTION-COMPATIBILITY-AUDIT-REVIEW',
  },
];

const FORBIDDEN_OUTPUT_PATTERNS = [
  /sk_live_/,
  /sk_test_/,
  /whsec_/,
  /Bearer\s+/,
  /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/,
  /postgres(?:ql)?:\/\//i,
  /service_role_[A-Za-z0-9]+/,
];

const PLACEHOLDER_MAIN_COMMITS = new Set([
  'APPROVED_MAIN_COMMIT_SHA',
  'PLACEHOLDER_MAIN_SHA',
  'TBD',
]);

export function hashApprovalPhrase(phrase: string): string {
  return createHash('sha256').update(phrase, 'utf8').digest('hex');
}

export function assertSecretSafeOutput(value: string): void {
  for (const pattern of FORBIDDEN_OUTPUT_PATTERNS) {
    if (pattern.test(value)) {
      throw new Error('SECRET_OR_PII_OUTPUT_FORBIDDEN');
    }
  }
}

export function countExecutableStatements(sql: string): number {
  const stripped = sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ');
  const matches = stripped.match(/;(?=(?:[^'"]|'[^']*'|"[^"]*")*$)/g);
  return matches ? matches.length : 0;
}

export function buildMigrationRegistryFromFiles(root = process.cwd()): MigrationRegistryEntry[] {
  return MIGRATION_REGISTRY_PATHS.map((entry) => {
    const abs = join(root, entry.path);
    const content = readFileSync(abs, 'utf8');
    const sha256 = createHash('sha256').update(content, 'utf8').digest('hex');
    const bytes = Buffer.byteLength(content, 'utf8');
    const line_count = content.split('\n').length;
    return {
      ordinal: entry.ordinal,
      version: entry.version,
      path: entry.path,
      sha256,
      bytes,
      line_count,
      statement_count: countExecutableStatements(content),
      predecessor: entry.predecessor,
      history_version: entry.version,
      object_classes: entry.object_classes,
      immutable: true as const,
    };
  });
}

export function computeRegistrySha256(registry: readonly MigrationRegistryEntry[]): string {
  const canonical = registry.map((r) => ({
    ordinal: r.ordinal,
    version: r.version,
    path: r.path,
    sha256: r.sha256,
    bytes: r.bytes,
    line_count: r.line_count,
    statement_count: r.statement_count,
    predecessor: r.predecessor,
    history_version: r.history_version,
    object_classes: r.object_classes,
  }));
  return createHash('sha256').update(JSON.stringify(canonical), 'utf8').digest('hex');
}

export function validateMigrationRegistry(
  registry: readonly MigrationRegistryEntry[],
  root = process.cwd(),
): {
  ok: boolean;
  failed_flags: string[];
} {
  const failed: string[] = [];
  if (registry.length !== 7) failed.push('HOLD_MIGRATION_REGISTRY_NOT_EXACTLY_SEVEN');
  const versions = registry.map((r) => r.version);
  if (new Set(versions).size !== versions.length) failed.push('HOLD_MIGRATION_VERSION_DUPLICATE');
  const canonical = buildMigrationRegistryFromFiles(root);
  const compareLength = Math.min(registry.length, canonical.length, MIGRATION_REGISTRY_PATHS.length);
  for (let i = 0; i < compareLength; i++) {
    const expected = MIGRATION_REGISTRY_PATHS[i];
    const actual = registry[i];
    const canonicalEntry = canonical[i];
    if (!actual || actual.version !== expected.version || actual.path !== expected.path) {
      failed.push('HOLD_MIGRATION_ORDER_AMBIGUOUS');
      break;
    }
    if (actual.predecessor !== expected.predecessor) failed.push('HOLD_MIGRATION_PREDECESSOR_MISMATCH');
    if (canonicalEntry && actual.sha256 !== canonicalEntry.sha256) {
      failed.push('HOLD_MIGRATION_HASH_MISMATCH');
    }
  }
  if (registry.length > 7) failed.push('HOLD_UNEXPECTED_MIGRATION_COUNT');
  return { ok: failed.length === 0, failed_flags: failed };
}

export function classifySchemaCompatibility(
  input: CompatibilityMatrixInput,
): CompatibilityMatrixResult {
  const oldNew = input.old_app_new_schema;
  const newOld = input.new_app_old_schema;
  if (oldNew === 'UNKNOWN' || newOld === 'UNKNOWN') {
    return {
      classification: 'HOLD_COMPATIBILITY_UNPROVEN',
      selected_order: 'NONE',
      old_app_new_schema: oldNew,
      new_app_old_schema: newOld,
    };
  }
  if (oldNew && !newOld) {
    return {
      classification: 'MIGRATE_THEN_DEPLOY_REQUIRED',
      selected_order: 'MIGRATE_THEN_DEPLOY',
      old_app_new_schema: oldNew,
      new_app_old_schema: newOld,
    };
  }
  if (!oldNew && newOld) {
    return {
      classification: 'DEPLOY_THEN_MIGRATE_ALLOWED',
      selected_order: 'DEPLOY_THEN_MIGRATE',
      old_app_new_schema: oldNew,
      new_app_old_schema: newOld,
    };
  }
  if (oldNew && newOld) {
    return {
      classification: 'BOTH_CROSS_COMPATIBLE',
      selected_order: 'MIGRATE_THEN_DEPLOY',
      old_app_new_schema: oldNew,
      new_app_old_schema: newOld,
    };
  }
  return {
    classification: 'STAGED_PROTECTED_CUTOVER_REQUIRED',
    selected_order: 'STAGED_PROTECTED_CUTOVER',
    old_app_new_schema: oldNew,
    new_app_old_schema: newOld,
  };
}

export function computePreflightIdentity(parts: {
  classification: string;
  applied_versions: readonly string[];
  schema_fingerprint: string;
}): string {
  return createHash('sha256')
    .update(
      JSON.stringify({
        classification: parts.classification,
        applied_versions: [...parts.applied_versions].sort(),
        schema_fingerprint: parts.schema_fingerprint,
      }),
      'utf8',
    )
    .digest('hex');
}

export function computeApplySetFromPreflight(input: {
  preflight_classification: (typeof PREFLIGHT_CLASSIFICATIONS)[number];
  applied_versions: readonly string[];
  version_object_exact: Readonly<Record<string, boolean>>;
  schema_fingerprint?: string;
}): PreflightApplyPlan {
  const applied = new Set(input.applied_versions);
  const driftClasses = new Set<string>([
    'PARTIAL_STATE_RECONCILIATION_REQUIRED',
    'HISTORY_ONLY_DRIFT',
    'SCHEMA_ONLY_DRIFT',
    'HOLD_UNKNOWN',
  ]);

  const per_version_plan: PerVersionPlanEntry[] = [];
  const already_applied_versions: string[] = [];
  const required_apply_versions: string[] = [];
  const blocked_versions: string[] = [];
  const conflicting_versions: string[] = [];
  const unknown_versions: string[] = [];

  let predecessorReady = true;

  for (const entry of MIGRATION_REGISTRY_PATHS) {
    const version = entry.version;
    const inHistory = applied.has(version);
    const objectExact = input.version_object_exact[version] ?? false;

    let status: PerVersionStatus;
    if (driftClasses.has(input.preflight_classification)) {
      status = input.preflight_classification === 'HOLD_UNKNOWN' ? 'UNKNOWN' : 'OBJECT_STATE_PARTIAL';
    } else if (input.preflight_classification === 'ALREADY_APPLIED') {
      status = inHistory && objectExact ? 'APPLIED_EXACT' : 'HISTORY_SCHEMA_CONFLICT';
    } else if (inHistory && objectExact) {
      status = 'APPLIED_EXACT';
    } else if (inHistory && !objectExact) {
      status = 'HISTORY_SCHEMA_CONFLICT';
    } else if (!inHistory && objectExact) {
      status = 'OBJECT_STATE_PARTIAL';
    } else if (
      input.preflight_classification === 'GREENFIELD_READY' &&
      predecessorReady &&
      !inHistory &&
      !objectExact
    ) {
      status = 'REQUIRED_APPLY';
    } else if (!predecessorReady) {
      status = 'BLOCKED_BY_PREDECESSOR';
    } else {
      status = 'UNKNOWN';
    }

    per_version_plan.push({ ordinal: entry.ordinal, version, status });

    if (status === 'APPLIED_EXACT') already_applied_versions.push(version);
    if (status === 'REQUIRED_APPLY') required_apply_versions.push(version);
    if (status === 'BLOCKED_BY_PREDECESSOR') blocked_versions.push(version);
    if (status === 'HISTORY_SCHEMA_CONFLICT') conflicting_versions.push(version);
    if (status === 'OBJECT_STATE_PARTIAL' || status === 'UNKNOWN') unknown_versions.push(version);

    predecessorReady =
      predecessorReady &&
      (status === 'APPLIED_EXACT' || status === 'REQUIRED_APPLY');
  }

  const stopFromDrift = driftClasses.has(input.preflight_classification);
  const stopFromArrays =
    blocked_versions.length > 0 ||
    conflicting_versions.length > 0 ||
    unknown_versions.length > 0;

  const forcedEmptyRequired =
    input.preflight_classification !== 'GREENFIELD_READY' || stopFromDrift || stopFromArrays;

  const finalRequired = forcedEmptyRequired ? [] : [...required_apply_versions];
  const dependency_order_valid =
    finalRequired.length === 0 ||
    finalRequired.every((version, idx) => {
      if (idx === 0) return true;
      const prevIdx = CANONICAL_VERSIONS.indexOf(finalRequired[idx - 1]);
      const curIdx = CANONICAL_VERSIONS.indexOf(version);
      return prevIdx >= 0 && curIdx === prevIdx + 1;
    });

  const preflight_identity = computePreflightIdentity({
    classification: input.preflight_classification,
    applied_versions: input.applied_versions,
    schema_fingerprint: input.schema_fingerprint ?? 'schema-fingerprint-unset',
  });

  const apply_required = finalRequired.length > 0;
  let stop_required: boolean;
  if (input.preflight_classification === 'ALREADY_APPLIED') {
    stop_required = false;
  } else if (stopFromDrift || stopFromArrays) {
    stop_required = true;
  } else {
    stop_required = false;
  }

  return {
    preflight_identity,
    preflight_classification: input.preflight_classification,
    per_version_plan,
    required_apply_versions: finalRequired,
    already_applied_versions,
    blocked_versions,
    conflicting_versions,
    unknown_versions,
    dependency_order_valid,
    apply_set_exact: dependency_order_valid,
    unconditional_apply_forbidden: true,
    apply_required,
    stop_required,
  };
}

export function validateApplySetDependency(required: readonly string[]): boolean {
  if (required.length === 0) return true;
  for (let i = 0; i < required.length; i++) {
    const version = required[i];
    const idx = CANONICAL_VERSIONS.indexOf(version);
    if (idx < 0) return false;
    if (i === 0) continue;
    if (CANONICAL_VERSIONS.indexOf(required[i - 1]) !== idx - 1) return false;
  }
  return true;
}

/** Pair P5 production program. Does not extend CANONICAL_VERSIONS or P1–P7 registry. */
export const PAIR_P5_PRODUCTION_PROGRAM_ID = 'M55_PAIR_P5_PRODUCTION_MIGRATION_PROGRAM_v1' as const;
export const PAIR_P5_PRODUCTION_DEPLOYMENT_MIGRATION_GATE_TITLE =
  'CATEGORY-1-M55-PAIR-P5-PRODUCTION-MIGRATION-EXECUTION' as const;

export function productionDeploymentMigrationAuthorityIsPairP5Program(
  authority: ProductionDeploymentMigrationAuthority,
): boolean {
  return authority.gate_title === PAIR_P5_PRODUCTION_DEPLOYMENT_MIGRATION_GATE_TITLE;
}

export function pairProductionExecutionTargetFingerprint(): string {
  return createHash('sha256')
    .update(
      [
        PRODUCTION_VERCEL_PROJECT,
        PRODUCTION_SUPABASE_PROJECT,
        SESSION_POOLER_HOST,
        PAIR_P5_PRODUCTION_PROGRAM_ID,
        'one_version_apply',
      ].join('|'),
    )
    .digest('hex');
}

export function pairProductionFixedExecutionLatchPath(root = process.cwd()): string {
  return join(root, '.m55', 'pair_production_execution_latch_v2.json');
}
export const PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION = '20261008200000' as const;
export const PAIR_P5_EXTERNAL_PREDECESSOR_VERSION = '20260713000000' as const;
export const PAIR_P5_PRODUCTION_PROJECT = PRODUCTION_SUPABASE_PROJECT;

export type PairMigrationOrdinal = 'PAIR1' | 'PAIR2' | 'PAIR3' | 'PAIR4' | 'PAIR5';

export type PairMigrationRegistryPath = {
  ordinal: PairMigrationOrdinal;
  version: string;
  path: string;
  git_blob_sha1: string;
  sha256_pin: string;
  predecessor: string;
  object_classes: readonly string[];
};

export const PAIR_MIGRATION_REGISTRY_PATHS: readonly PairMigrationRegistryPath[] = [
  {
    ordinal: 'PAIR1',
    version: '20261009000000',
    path: 'supabase/migrations/20261009000000_m55_pair_owned_state_identity_v1.sql',
    git_blob_sha1: '14a68e7b47c21b81aa8fce345972eee9f44bff3f',
    sha256_pin: '193dee681b3e96c092729e563a69b3d3c47e6971a46928c7eddedf42849182fe',
    predecessor: PAIR_P5_EXTERNAL_PREDECESSOR_VERSION,
    object_classes: ['table', 'constraint', 'function', 'rls'],
  },
  {
    ordinal: 'PAIR2',
    version: '20261010000000',
    path: 'supabase/migrations/20261010000000_m55_pair_checkout_reservation_v1.sql',
    git_blob_sha1: '8647c1f30009a77ee233d2ffc6f3cc8e670d6d2a',
    sha256_pin: 'f68bf6438267713ea0c14583191a6614a7a602a003b43e814c4d34561dae6640',
    predecessor: '20261009000000',
    object_classes: ['index', 'function'],
  },
  {
    ordinal: 'PAIR3',
    version: '20261013110000',
    path: 'supabase/migrations/20261013110000_m55_pair_fulfill_tuple_advisory_v1.sql',
    git_blob_sha1: '108f9f11150a5b7623fda27d38300fabd8db7a89',
    sha256_pin: '82b74bfee724ef231062644dd9d5d51b0c5b68060ed0a05da28337d64bb42e75',
    predecessor: '20261010000000',
    object_classes: ['function'],
  },
  {
    ordinal: 'PAIR4',
    version: '20261030180000',
    path: 'supabase/migrations/20261030180000_m55_pair_included_reply_consult_v1.sql',
    git_blob_sha1: '07a72e7517b2a00c3f341562d8a07f92ce3f685c',
    sha256_pin: '5f03094961af7a92dac46c306f0af85f469d77503bb95041b4b771aec70a0249',
    predecessor: '20261013110000',
    object_classes: ['table', 'function', 'rls', 'foreign_key'],
  },
  {
    ordinal: 'PAIR5',
    version: '20261115175500',
    path: 'supabase/migrations/20261115175500_m55_pair_consult_send_commit_owner_delete_cascade_v1.sql',
    git_blob_sha1: 'a22a40060662e76479d120f6a68313dcbcb1caf3',
    sha256_pin: 'dba5b9602ac14cec140edbfb0c153d663adf1dc5c54a9970e2c6f181420b2402',
    predecessor: '20261030180000',
    object_classes: ['foreign_key'],
  },
];

export const PAIR_CANONICAL_VERSIONS = PAIR_MIGRATION_REGISTRY_PATHS.map((e) => e.version);

/**
 * md5(prosrc) of public.m55_fulfill_compatibility_report_v1, extracted from the
 * canonical migration body between AS $$ and $$;. Pair1 matches the existing
 * Pair identity pin 034a38e15248a40b801075444a5cc462. Pair3 matches the recorded
 * Preview catalog pin 18a4736e1db1625712aae5b056c7650c. These are file-derived
 * pins, not a fresh Production catalog read.
 * base_20260713_production_crlf is the observed pg_catalog md5(prosrc) when the
 * same 20260713 fulfill body is stored with CRLF newlines (Production measured).
 */
export const PAIR_FULFILL_PROSRC_MD5 = {
  base_20260713: '41a15c9bf1fb6ec59fbf1f6cefd61f2e',
  base_20260713_production_crlf: '1e90a0b5421afd2e3026ddb9463490a7',
  pair1: '034a38e15248a40b801075444a5cc462',
  pair3: '18a4736e1db1625712aae5b056c7650c',
  pair4: '593f8f414c3c9a9fe5956563e35f9282',
} as const;

/**
 * md5(prosrc) of public.m55_compatibility_snapshot_columns_immutable_v1 from
 * 20260713000000 (delivery predecessor) and 20261009000000 (Pair1 identity).
 * Pair1 replaces snapshot columns immutable and fulfill in the same migration.
 */
export const PAIR_SNAPSHOT_COLUMNS_IMMUTABLE_PROSRC_MD5 = {
  base_20260713: '2aaa136ff4548bb5ebbff264807defe3',
  base_20260713_production_crlf: 'e6daad0651a0122a78dc8e27b7989bb5',
  pair1: '1be04ec855cf80bab54d25f87824cb9d',
  pair1_production_crlf: '6dabf35b3d06561b887a346b5a01dae8',
} as const;

export const PAIR_SNAPSHOT_PREDECESSOR_ABSENT_PROSRC_MD5 = new Set<string>([
  PAIR_SNAPSHOT_COLUMNS_IMMUTABLE_PROSRC_MD5.base_20260713,
  PAIR_SNAPSHOT_COLUMNS_IMMUTABLE_PROSRC_MD5.base_20260713_production_crlf,
]);

/** md5(prosrc) of public.m55_compatibility_owned_report_immutable_v1 from 20260713000000. */
export const PAIR_OWNED_REPORT_IMMUTABLE_PROSRC_MD5 = {
  base_20260713: 'a73dac7290526372651988f4062e3815',
  base_20260713_production_crlf: '4d392e3bdf839b043b3df5dcafa1f4e3',
} as const;

const PAIR_OWNED_REPORT_IMMUTABLE_PREDECESSOR_MD5 = new Set<string>([
  PAIR_OWNED_REPORT_IMMUTABLE_PROSRC_MD5.base_20260713,
  PAIR_OWNED_REPORT_IMMUTABLE_PROSRC_MD5.base_20260713_production_crlf,
]);

const PAIR_PAIR1_SNAPSHOT_EXACT_MD5 = new Set<string>([
  PAIR_SNAPSHOT_COLUMNS_IMMUTABLE_PROSRC_MD5.pair1,
  PAIR_SNAPSHOT_COLUMNS_IMMUTABLE_PROSRC_MD5.pair1_production_crlf,
]);

const PAIR_PREDECESSOR_FULFILL_ABSENT_MD5 = new Set<string>([
  PAIR_FULFILL_PROSRC_MD5.base_20260713,
  PAIR_FULFILL_PROSRC_MD5.base_20260713_production_crlf,
]);

const PAIR_FULFILL_ABSENT_PROSRC_MD5 = new Set<string>([
  PAIR_FULFILL_PROSRC_MD5.base_20260713,
  PAIR_FULFILL_PROSRC_MD5.base_20260713_production_crlf,
  PAIR_FULFILL_PROSRC_MD5.pair1,
]);

export type PairMigrationRegistryEntry = PairMigrationRegistryPath & {
  sha256: string;
  bytes: number;
  immutable: true;
};

export type PairObjectVerdict = 'EXACT' | 'ABSENT' | 'PARTIAL' | 'UNKNOWN';

export type PairFulfillCatalogEvidence = {
  prosrc_md5: string | null;
  signature_present: boolean | null;
  security_definer: boolean | null;
  search_path_exact: boolean | null;
  service_role_execute: boolean | null;
  anon_execute: boolean | null;
  authenticated_execute: boolean | null;
};

export type PairApplyObservation = {
  history_versions: readonly string[];
  external_predecessor_count: number;
  version_object_state: Readonly<Record<string, PairObjectVerdict>>;
  fulfill_catalog: PairFulfillCatalogEvidence | null;
  consult_threads_present: boolean | null;
  consult_messages_present: boolean | null;
  consult_send_commits_present: boolean | null;
  consult_reserve_security_exact: boolean | null;
  cascade_fk_exact_count: number | null;
  consult_thread_fk_total_count: number | null;
  pair1_owner_unique_exact: boolean | null;
  pair1_identity_trigger_exact: boolean | null;
  pair1_identity_owner_fk_exact: boolean | null;
  pair2_checkout_fns_exact: boolean | null;
  pair2_classify_fn_exact: boolean | null;
  pair4_rls_force_all_exact: boolean | null;
  pair4_commit_fns_exact: boolean | null;
  pair4_ensure_fn_exact: boolean | null;
  pair4_backfill_fn_exact: boolean | null;
  pair4_messages_thread_fk_exact: boolean | null;
  pair4_threads_report_owner_fk_exact: boolean | null;
};

export type PairPerVersionPlanEntry = {
  ordinal: PairMigrationOrdinal;
  version: string;
  status: PerVersionStatus;
};

export const PAIR_P5_PROVISIONAL_ROLLOUT_ORDER = 'MIGRATE_THEN_DEPLOY' as const;
export const PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA = 'CANDIDATE_UNPROVEN' as const;
export const PAIR_P5_RUNTIME_CATALOG_BINDING_STATES = ['UNWIRED', 'TRUSTED_PRODUCTION_BOUND'] as const;
export type PairP5RuntimeCatalogBindingState = (typeof PAIR_P5_RUNTIME_CATALOG_BINDING_STATES)[number];

/** Preview Supabase identity pins — must never authorize Production catalog binding. */
export const PAIR_FORBIDDEN_PREVIEW_SUPABASE_ORG = 'm55-preview' as const;
export const PAIR_FORBIDDEN_PREVIEW_SUPABASE_PROJECT = 'm55-soul-preview' as const;

/** Review baseline **current Production app** (main) — identity reference only, not a feature-approval pin. */
export const PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT =
  '96077400756aa13dd1d910cad761aaa6bf4e93cb' as const;

export const PAIR_CA_PIN_IDENTITY_MARKER = 'SUPABASE_ROOT_2021_CANONICAL_DER_SHA256_MATCH' as const;

/** Fail-closed cutover: migration-in-progress traffic safety not guaranteed without these clears. */
export const PAIR_P5_PROTECTED_CUTOVER_HOLD_CONDITIONS = [
  'HOLD_PAIR_MIGRATION_IN_PROGRESS',
  'HOLD_PAIR_P3_FULFILL_CONCURRENCY_WINDOW',
  'HOLD_PAIR_P4_P5_DELETION_FK_RESTRICT',
  'HOLD_PAIR_OPERATIONAL_COMPATIBILITY_UNPROVEN',
  'HOLD_PAIR_PROTECTED_CUTOVER_TRAFFIC_UNSAFE',
] as const;

export const PAIR_PRODUCTION_OBSERVATION_SQL_REL_PATHS = {
  preflight: 'scripts/sql/production/m55_production_migration_preflight.sql',
  postcheck: 'scripts/sql/production/m55_production_migration_postcheck.sql',
} as const;

export type PairProductionObservationSqlArtifact = {
  readonly rel_path: string;
  readonly sha256: string;
  readonly bytes: number;
  readonly lines: number;
};

export type PairProductionObservationSqlManifest = {
  readonly preflight: PairProductionObservationSqlArtifact;
  readonly postcheck: PairProductionObservationSqlArtifact;
};

export function buildPairProductionObservationSqlManifest(root = process.cwd()): PairProductionObservationSqlManifest {
  const readArtifact = (rel_path: string): PairProductionObservationSqlArtifact => {
    const content = readFileSync(join(root, rel_path), 'utf8');
    const lines = content.length === 0 ? 0 : content.split(/\n/u).length;
    return {
      rel_path,
      sha256: createHash('sha256').update(content, 'utf8').digest('hex'),
      bytes: Buffer.byteLength(content, 'utf8'),
      lines,
    };
  };
  return {
    preflight: readArtifact(PAIR_PRODUCTION_OBSERVATION_SQL_REL_PATHS.preflight),
    postcheck: readArtifact(PAIR_PRODUCTION_OBSERVATION_SQL_REL_PATHS.postcheck),
  };
}

export function readPairProductionObservationSql(
  root: string,
  kind: 'preflight' | 'postcheck',
): string {
  const rel =
    kind === 'preflight'
      ? PAIR_PRODUCTION_OBSERVATION_SQL_REL_PATHS.preflight
      : PAIR_PRODUCTION_OBSERVATION_SQL_REL_PATHS.postcheck;
  return readFileSync(join(root, rel), 'utf8');
}

/** Human GUC labels for Production observation SQL (no secrets). */
export const PAIR_PRODUCTION_OBSERVATION_HUMAN_GUC_SQL = [
  `SELECT set_config('m55.production.human_supabase_org_confirmed', '${PRODUCTION_SUPABASE_ORG}', true)`,
  `SELECT set_config('m55.production.human_supabase_project_confirmed', '${PRODUCTION_SUPABASE_PROJECT}', true)`,
  `SELECT set_config('m55.production.human_supabase_environment_confirmed', '${PRODUCTION_SUPABASE_ENVIRONMENT}', true)`,
] as const;

export const PAIR_RUNTIME_CATALOG_BINDING_EVIDENCE_PROVENANCES = [
  'LOCAL_DISPOSABLE_SYNTHETIC',
  'PRODUCTION_HUMAN_READ_ONLY_SESSION',
] as const;

export type PairRuntimeCatalogBindingEvidenceProvenance =
  (typeof PAIR_RUNTIME_CATALOG_BINDING_EVIDENCE_PROVENANCES)[number];

/** Connection/session metadata only — never elevates trust without `observation_acquisition_bundle`. */
export type PairRuntimeCatalogBindingEvidence = {
  provenance: PairRuntimeCatalogBindingEvidenceProvenance;
  approved_connection_mechanism?: (typeof APPROVED_CONNECTION_MECHANISMS)[number];
  ca_pin_identity_marker?: string;
};

/**
 * How observation bytes were obtained.
 * `PRODUCTION_READ_ONLY_SESSION_SQL` is recognized and always rejected here:
 * this module does not mint a Production session seal.
 */
export const PAIR_OBSERVATION_ACQUISITION_CHANNELS = [
  'CALLER_SUPPLIED',
  'CSV_OFFLINE_RECONCILE',
  'LOCAL_DISPOSABLE_SESSION_SQL',
  'PRODUCTION_READ_ONLY_SESSION_SQL',
] as const;

export type PairObservationAcquisitionChannel = (typeof PAIR_OBSERVATION_ACQUISITION_CHANNELS)[number];

/** Material captured from read-only SQL execution (or CSV offline import), not caller prose. */
export type PairObservationAcquisitionBundle = {
  acquisition_channel: PairObservationAcquisitionChannel;
  manifest_preflight_sha256: string;
  manifest_postcheck_sha256: string;
  bundle_material_sha256: string;
  preflight_sql_row: PairSqlPreflightCatalogObservation;
  postcheck_pair_observed_preflight_identity: string;
  postcheck_pair_history_object_contract_green: boolean;
};

/** Only seals registered by the Production transport executor elevate Production acquisition trust. */
const PAIR_PRODUCTION_ISSUED_OBSERVATION_SEALS = new WeakSet<object>();

export const PAIR_OBSERVATION_CSV_V1_HEADERS = [
  'observation_kind',
  'field_name',
  'field_value',
] as const;

const PAIR_OBSERVATION_CSV_INJECTION_PREFIX_RE = /^[=+\-@\t\r]/;

function normalizePairObservationCsvCellV1(value: string | number | boolean): string {
  const raw = typeof value === 'boolean' ? (value ? 'true' : 'false') : String(value);
  const needsGuard = PAIR_OBSERVATION_CSV_INJECTION_PREFIX_RE.test(raw);
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const cell = needsGuard ? `'${normalized}` : normalized;
  if (/[",\n]/.test(cell)) {
    return `"${cell.replace(/"/g, '""')}"`;
  }
  return cell;
}

export function serializePairProductionObservationCsvV1(bundle: PairObservationAcquisitionBundle): string {
  const lines = [PAIR_OBSERVATION_CSV_V1_HEADERS.join(',')];
  const emit = (kind: string, name: string, value: string | number | boolean) => {
    lines.push(
      [
        normalizePairObservationCsvCellV1(kind),
        normalizePairObservationCsvCellV1(name),
        normalizePairObservationCsvCellV1(value),
      ].join(','),
    );
  };
  emit('bundle', 'acquisition_channel', bundle.acquisition_channel);
  emit('manifest', 'preflight_sha256', bundle.manifest_preflight_sha256);
  emit('manifest', 'postcheck_sha256', bundle.manifest_postcheck_sha256);
  emit('bundle', 'material_sha256', bundle.bundle_material_sha256);
  const pre = bundle.preflight_sql_row;
  emit('preflight', 'pair_observed_preflight_identity', pre.pair_observed_preflight_identity);
  emit('preflight', 'pair_observation_preview_ledger_count', pre.pair_observation_preview_ledger_count);
  emit('preflight', 'pair_observation_external_predecessor_count', pre.pair_observation_external_predecessor_count);
  emit('preflight', 'pair_history_object_contract_green', pre.pair_history_object_contract_green);
  emit('preflight', 'pair_required_apply_versions', pre.pair_required_apply_versions.join('|'));
  emit('preflight', 'pair_per_version_statuses', pre.pair_per_version_statuses.join('|'));
  emit('postcheck', 'pair_observed_preflight_identity', bundle.postcheck_pair_observed_preflight_identity);
  emit(
    'postcheck',
    'pair_history_object_contract_green',
    bundle.postcheck_pair_history_object_contract_green,
  );
  return `${lines.join('\n')}\n`;
}

export function parsePairProductionObservationCsvV1(csv: string): {
  ok: true;
  rows: { observation_kind: string; field_name: string; field_value: string }[];
} | {
  ok: false;
  failed_flags: string[];
} {
  const failed: string[] = [];
  const lines = csv.trimEnd().split('\n');
  if (lines.length < 2) {
    return { ok: false, failed_flags: ['HOLD_PAIR_OBSERVATION_CSV_EMPTY'] };
  }
  const header = lines[0].split(',');
  if (
    header.length !== 3 ||
    header[0] !== PAIR_OBSERVATION_CSV_V1_HEADERS[0] ||
    header[1] !== PAIR_OBSERVATION_CSV_V1_HEADERS[1] ||
    header[2] !== PAIR_OBSERVATION_CSV_V1_HEADERS[2]
  ) {
    return { ok: false, failed_flags: ['HOLD_PAIR_OBSERVATION_CSV_HEADER_MISMATCH'] };
  }
  const unquote = (cell: string): string => {
    const trimmed = cell.trim();
    if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
      return trimmed.slice(1, -1).replace(/""/g, '"');
    }
    if (trimmed.startsWith("'")) {
      return trimmed.slice(1);
    }
    return trimmed;
  };
  const rows: { observation_kind: string; field_name: string; field_value: string }[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const first = line.indexOf(',');
    const second = line.indexOf(',', first + 1);
    if (first < 0 || second < 0) {
      failed.push('HOLD_PAIR_OBSERVATION_CSV_ROW_SHAPE');
      break;
    }
    rows.push({
      observation_kind: unquote(line.slice(0, first)),
      field_name: unquote(line.slice(first + 1, second)),
      field_value: unquote(line.slice(second + 1)),
    });
  }
  if (failed.length > 0) return { ok: false, failed_flags: [...new Set(failed)] };
  return { ok: true, rows };
}

function pairObservationCsvField(
  rows: { observation_kind: string; field_name: string; field_value: string }[],
  kind: string,
  name: string,
): string | undefined {
  return rows.find((row) => row.observation_kind === kind && row.field_name === name)?.field_value;
}

export function pairObservationBundleFromCsvV1(
  csv: string,
  catalogRow: PairSqlPreflightCatalogObservation,
): { ok: true; bundle: PairObservationAcquisitionBundle } | { ok: false; failed_flags: string[] } {
  const parsed = parsePairProductionObservationCsvV1(csv);
  if (!parsed.ok) return parsed;
  const preflight_identity = pairObservationCsvField(parsed.rows, 'preflight', 'pair_observed_preflight_identity');
  const postcheck_identity = pairObservationCsvField(parsed.rows, 'postcheck', 'pair_observed_preflight_identity');
  const manifest_preflight = pairObservationCsvField(parsed.rows, 'manifest', 'preflight_sha256');
  const manifest_postcheck = pairObservationCsvField(parsed.rows, 'manifest', 'postcheck_sha256');
  const material = pairObservationCsvField(parsed.rows, 'bundle', 'material_sha256');
  if (!preflight_identity || !postcheck_identity || !manifest_preflight || !manifest_postcheck || !material) {
    return { ok: false, failed_flags: ['HOLD_PAIR_OBSERVATION_CSV_REQUIRED_FIELD_MISSING'] };
  }
  const postGreenRaw = pairObservationCsvField(parsed.rows, 'postcheck', 'pair_history_object_contract_green');
  const channelRaw = pairObservationCsvField(parsed.rows, 'bundle', 'acquisition_channel');
  const acquisition_channel: PairObservationAcquisitionChannel =
    channelRaw === 'LOCAL_DISPOSABLE_SESSION_SQL' ||
    channelRaw === 'CALLER_SUPPLIED' ||
    channelRaw === 'PRODUCTION_READ_ONLY_SESSION_SQL' ||
    channelRaw === 'CSV_OFFLINE_RECONCILE'
      ? channelRaw
      : 'CSV_OFFLINE_RECONCILE';
  const bundle: PairObservationAcquisitionBundle = {
    acquisition_channel,
    manifest_preflight_sha256: manifest_preflight,
    manifest_postcheck_sha256: manifest_postcheck,
    bundle_material_sha256: material,
    preflight_sql_row: { ...catalogRow, pair_observed_preflight_identity: preflight_identity },
    postcheck_pair_observed_preflight_identity: postcheck_identity,
    postcheck_pair_history_object_contract_green: postGreenRaw === 'true',
  };
  const materialCheck = computePairObservationBundleMaterialSha256(bundle);
  if (materialCheck !== material) {
    return { ok: false, failed_flags: ['HOLD_PAIR_OBSERVATION_CSV_MATERIAL_SHA_MISMATCH'] };
  }
  return { ok: true, bundle };
}

export function computePairObservationBundleMaterialSha256(
  bundle: PairObservationAcquisitionBundle,
): string {
  return createHash('sha256')
    .update(
      JSON.stringify({
        acquisition_channel: bundle.acquisition_channel,
        manifest_preflight_sha256: bundle.manifest_preflight_sha256,
        manifest_postcheck_sha256: bundle.manifest_postcheck_sha256,
        preflight_identity: bundle.preflight_sql_row.pair_observed_preflight_identity,
        postcheck_identity: bundle.postcheck_pair_observed_preflight_identity,
        preview_ledger_count: bundle.preflight_sql_row.pair_observation_preview_ledger_count,
        external_predecessor_count: bundle.preflight_sql_row.pair_observation_external_predecessor_count,
        required_apply: bundle.preflight_sql_row.pair_required_apply_versions,
        statuses: bundle.preflight_sql_row.pair_per_version_statuses,
        postcheck_green: bundle.postcheck_pair_history_object_contract_green,
      }),
      'utf8',
    )
    .digest('hex');
}

export function buildPairObservationAcquisitionBundle(input: {
  preflight_sql_row: PairSqlPreflightCatalogObservation;
  postcheck_pair_observed_preflight_identity: string;
  postcheck_pair_history_object_contract_green: boolean;
  root?: string;
}): PairObservationAcquisitionBundle {
  const manifest = buildPairProductionObservationSqlManifest(input.root ?? process.cwd());
  const draft: PairObservationAcquisitionBundle = {
    acquisition_channel: 'CALLER_SUPPLIED',
    manifest_preflight_sha256: manifest.preflight.sha256,
    manifest_postcheck_sha256: manifest.postcheck.sha256,
    bundle_material_sha256: '',
    preflight_sql_row: input.preflight_sql_row,
    postcheck_pair_observed_preflight_identity: input.postcheck_pair_observed_preflight_identity,
    postcheck_pair_history_object_contract_green: input.postcheck_pair_history_object_contract_green,
  };
  draft.bundle_material_sha256 = computePairObservationBundleMaterialSha256(draft);
  return draft;
}

/**
 * Seal a bundle only from rows already returned by executed preflight/postcheck SQL.
 * Caller-built catalogs must use `buildPairObservationAcquisitionBundle` (`CALLER_SUPPLIED`),
 * which cannot elevate Production trust.
 */
export function acquirePairObservationBundleFromExecutedSessionRows(input: {
  preflight_sql_row: PairSqlPreflightCatalogObservation;
  postcheck_pair_observed_preflight_identity: string;
  postcheck_pair_history_object_contract_green: boolean;
  root?: string;
}): { ok: true; bundle: PairObservationAcquisitionBundle } | { ok: false; bundle: null; failed_flags: string[] } {
  const failed = [...validatePairSqlPreflightCatalogObservation(input.preflight_sql_row).failed_flags];
  if (input.preflight_sql_row.pair_observed_preflight_identity !== input.postcheck_pair_observed_preflight_identity) {
    failed.push('HOLD_PAIR_PREFLIGHT_POSTCHECK_IDENTITY_DIVERGE');
  }
  if (failed.length > 0) {
    return { ok: false, bundle: null, failed_flags: [...new Set(failed)] };
  }
  const manifest = buildPairProductionObservationSqlManifest(input.root ?? process.cwd());
  const draft: PairObservationAcquisitionBundle = {
    acquisition_channel: 'LOCAL_DISPOSABLE_SESSION_SQL',
    manifest_preflight_sha256: manifest.preflight.sha256,
    manifest_postcheck_sha256: manifest.postcheck.sha256,
    bundle_material_sha256: '',
    preflight_sql_row: input.preflight_sql_row,
    postcheck_pair_observed_preflight_identity: input.postcheck_pair_observed_preflight_identity,
    postcheck_pair_history_object_contract_green: input.postcheck_pair_history_object_contract_green,
  };
  draft.bundle_material_sha256 = computePairObservationBundleMaterialSha256(draft);
  return { ok: true, bundle: draft };
}

export function verifyPairObservationAcquisitionBundle(
  bundle: PairObservationAcquisitionBundle | null | undefined,
  root = process.cwd(),
): string[] {
  const failed: string[] = [];
  if (!bundle) {
    failed.push('HOLD_PAIR_OBSERVATION_ACQUISITION_BUNDLE_MISSING');
    return failed;
  }
  let manifest: PairProductionObservationSqlManifest;
  try {
    manifest = buildPairProductionObservationSqlManifest(root);
  } catch {
    return ['HOLD_PAIR_OBSERVATION_SQL_MANIFEST_UNREADABLE'];
  }
  if (bundle.manifest_preflight_sha256 !== manifest.preflight.sha256) {
    failed.push('HOLD_PAIR_OBSERVATION_SQL_PREFLIGHT_SHA_MISMATCH');
  }
  if (bundle.manifest_postcheck_sha256 !== manifest.postcheck.sha256) {
    failed.push('HOLD_PAIR_OBSERVATION_SQL_POSTCHECK_SHA_MISMATCH');
  }
  if (computePairObservationBundleMaterialSha256(bundle) !== bundle.bundle_material_sha256) {
    failed.push('HOLD_PAIR_OBSERVATION_BUNDLE_MATERIAL_SHA_MISMATCH');
  }
  if (
    bundle.preflight_sql_row.pair_observed_preflight_identity !==
    bundle.postcheck_pair_observed_preflight_identity
  ) {
    failed.push('HOLD_PAIR_PREFLIGHT_POSTCHECK_IDENTITY_DIVERGE');
  }
  return failed;
}

export type PairOperationalRouteCompatibility = {
  checkout_reservation_path_verified: boolean;
  fulfillment_rpc_path_verified: boolean;
  account_deletion_path_verified: boolean;
  operational_old_app_new_schema: typeof PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA;
  hold_reasons: readonly string[];
};

/**
 * Route-shaped checks from catalog observation — not operational GREEN from SQL alone.
 * `PRE_APPLY` must not demand Pair2/P5 objects that the migration itself creates.
 * `POST_COMPLETE` is the only phase that requires those objects.
 */
export function assessPairOperationalRouteCompatibility(
  observation: PairApplyObservation,
  stage: PairMigrationStageCompatibilityAssessment,
  phase: 'PRE_APPLY' | 'POST_COMPLETE' = 'POST_COMPLETE',
): PairOperationalRouteCompatibility {
  const hold_reasons: string[] = [...stage.hold_reasons];
  const checkout_reservation_path_verified =
    observation.pair2_checkout_fns_exact === true && observation.pair2_classify_fn_exact === true;
  const fulfillment_rpc_path_verified =
    observation.fulfill_catalog !== null &&
    validatePairFulfillCatalogEvidenceShape(observation.fulfill_catalog).length === 0 &&
    classifyPair3ObjectVerdict(observation.fulfill_catalog) === 'EXACT';
  const account_deletion_path_verified = stage.account_deletion_fk_safe;
  if (phase === 'POST_COMPLETE') {
    if (!checkout_reservation_path_verified) {
      hold_reasons.push('HOLD_PAIR_CHECKOUT_ROUTE_UNVERIFIED');
    }
    if (!fulfillment_rpc_path_verified) {
      hold_reasons.push('HOLD_PAIR_FULFILLMENT_ROUTE_UNVERIFIED');
    }
    if (!account_deletion_path_verified) {
      hold_reasons.push('HOLD_PAIR_DELETION_ROUTE_UNVERIFIED');
    }
  }
  if (stage.concurrent_checkout_fulfillment_risk) {
    hold_reasons.push('HOLD_PAIR_PROTECTED_CUTOVER_TRAFFIC_UNSAFE');
    hold_reasons.push('HOLD_PAIR_OPERATIONAL_COMPATIBILITY_UNPROVEN');
  }
  return {
    checkout_reservation_path_verified,
    fulfillment_rpc_path_verified,
    account_deletion_path_verified,
    operational_old_app_new_schema: PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA,
    hold_reasons: [...new Set(hold_reasons)],
  };
}

export function reconcilePairObservationCsvOffline(
  csv: string,
  catalogRow: PairSqlPreflightCatalogObservation,
  root = process.cwd(),
): { ok: boolean; bundle: PairObservationAcquisitionBundle | null; failed_flags: string[] } {
  const fromCsv = pairObservationBundleFromCsvV1(csv, catalogRow);
  if (!fromCsv.ok) {
    return { ok: false, bundle: null, failed_flags: fromCsv.failed_flags };
  }
  const failed = verifyPairObservationAcquisitionBundle(fromCsv.bundle, root);
  return { ok: failed.length === 0, bundle: fromCsv.bundle, failed_flags: failed };
}

export type PairMigrationStageCompatibilityAssessment = {
  pair_canonical_applied_count: number;
  static_old_app_new_schema: typeof PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA;
  static_new_app_old_schema_incompatible: boolean;
  provisional_rollout_order: typeof PAIR_P5_PROVISIONAL_ROLLOUT_ORDER;
  concurrent_checkout_fulfillment_risk: boolean;
  account_deletion_fk_safe: boolean;
  p3_fulfill_body_active: boolean;
  hold_reasons: readonly string[];
};

/** LOCAL/synthetic stage assessment — never promotes OLD_APP_NEW_SCHEMA operational GREEN. */
export function assessPairMigrationStageCompatibility(input: {
  pair_canonical_applied_count: number;
  external_predecessor_count: number;
  preview_ledger_history_count: number;
  fulfill_prosrc_md5: string | null;
  messages_thread_fk_on_delete: 'RESTRICT' | 'CASCADE' | 'UNKNOWN';
}): PairMigrationStageCompatibilityAssessment {
  const count = Math.max(0, Math.min(PAIR_CANONICAL_VERSIONS.length, input.pair_canonical_applied_count));
  const history_green =
    count === PAIR_CANONICAL_VERSIONS.length &&
    input.external_predecessor_count === 1 &&
    input.preview_ledger_history_count === 0;
  const hold_reasons: string[] = [];
  if (input.preview_ledger_history_count > 0) {
    hold_reasons.push('HOLD_PAIR_PREVIEW_LEDGER_INCLUDED');
  }
  if (input.external_predecessor_count !== 1) {
    hold_reasons.push('HOLD_PAIR_EXTERNAL_PREDECESSOR_COUNT');
  }
  if (count > 0 && count < PAIR_CANONICAL_VERSIONS.length) {
    hold_reasons.push('HOLD_PAIR_MIGRATION_IN_PROGRESS');
  }
  const p3_fulfill_body_active =
    count >= 3 &&
    input.fulfill_prosrc_md5 !== null &&
    (input.fulfill_prosrc_md5 === PAIR_FULFILL_PROSRC_MD5.pair3 ||
      input.fulfill_prosrc_md5 === PAIR_FULFILL_PROSRC_MD5.pair4);
  if (p3_fulfill_body_active && count < PAIR_CANONICAL_VERSIONS.length) {
    hold_reasons.push('HOLD_PAIR_P3_FULFILL_CONCURRENCY_WINDOW');
  }
  const concurrent_checkout_fulfillment_risk = count > 0 && count < PAIR_CANONICAL_VERSIONS.length;
  const account_deletion_fk_safe =
    history_green && input.messages_thread_fk_on_delete === 'CASCADE';
  if (count >= 4 && input.messages_thread_fk_on_delete === 'RESTRICT') {
    hold_reasons.push('HOLD_PAIR_P4_P5_DELETION_FK_RESTRICT');
  }
  return {
    pair_canonical_applied_count: count,
    static_old_app_new_schema: PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA,
    static_new_app_old_schema_incompatible: !history_green,
    provisional_rollout_order: PAIR_P5_PROVISIONAL_ROLLOUT_ORDER,
    concurrent_checkout_fulfillment_risk,
    account_deletion_fk_safe,
    p3_fulfill_body_active,
    hold_reasons: [...new Set(hold_reasons)],
  };
}

export const PAIR_SQL_CATALOG_OBSERVATION_TRUST_CLASSES = [
  'SELECT_ONLY_UNVERIFIED',
  'HOLD_INCOMPLETE',
] as const;
export type PairSqlCatalogObservationTrustClass = (typeof PAIR_SQL_CATALOG_OBSERVATION_TRUST_CLASSES)[number];

/**
 * Caller-supplied snapshot of Pair columns from read-only preflight/postcheck SELECT.
 * Receipt of this object does not prove a trusted Production session; TS verifies structure only.
 */
export type PairSqlPreflightCatalogObservation = {
  pair_program_id: string;
  pair_versions: readonly string[];
  pair_per_version_statuses: readonly string[];
  pair_observed_preflight_identity: string;
  pair_required_apply_versions: readonly string[];
  pair_history_object_contract_green: boolean;
  pair_observation_preview_ledger_count: number;
  pair_observation_external_predecessor_count: number;
  pair_runtime_catalog_binding: string;
  pair_production_authorization: string;
  pair_catalog_observation_trust_class: string;
  pair_expected_production_project: string;
};

const PAIR_SQL_ROW_STRING_FIELDS = [
  'pair_program_id',
  'pair_observed_preflight_identity',
  'pair_runtime_catalog_binding',
  'pair_production_authorization',
  'pair_catalog_observation_trust_class',
  'pair_expected_production_project',
] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  if (!Array.isArray(value)) return false;
  return value.every((entry) => typeof entry === 'string');
}

export function validatePairSqlCatalogRowShape(row: unknown): { shape_valid: boolean; failed_flags: string[] } {
  const failed: string[] = [];
  if (!isPlainObject(row)) {
    failed.push('HOLD_PAIR_SQL_ROW_SHAPE_INVALID');
    return { shape_valid: false, failed_flags: failed };
  }
  for (const key of PAIR_SQL_ROW_STRING_FIELDS) {
    const value = row[key];
    if (typeof value !== 'string' || value.length === 0) {
      failed.push('HOLD_PAIR_SQL_ROW_FIELD_SHAPE');
      break;
    }
  }
  if (!isStringArray(row.pair_versions)) {
    failed.push('HOLD_PAIR_SQL_VERSIONS_SHAPE');
  } else {
    for (const version of row.pair_versions) {
      if (typeof version !== 'string') {
        failed.push('HOLD_PAIR_SQL_VERSION_ELEMENT_SHAPE');
        break;
      }
    }
  }
  if (!isStringArray(row.pair_per_version_statuses)) {
    failed.push('HOLD_PAIR_SQL_STATUSES_SHAPE');
  } else {
    for (const status of row.pair_per_version_statuses) {
      if (typeof status !== 'string') {
        failed.push('HOLD_PAIR_SQL_STATUS_ELEMENT_SHAPE');
        break;
      }
    }
  }
  if (!isStringArray(row.pair_required_apply_versions)) {
    failed.push('HOLD_PAIR_SQL_REQUIRED_APPLY_SHAPE');
  } else {
    for (const version of row.pair_required_apply_versions) {
      if (typeof version !== 'string') {
        failed.push('HOLD_PAIR_SQL_REQUIRED_APPLY_ELEMENT_SHAPE');
        break;
      }
    }
  }
  if (typeof row.pair_history_object_contract_green !== 'boolean') {
    failed.push('HOLD_PAIR_SQL_GREEN_FIELD_SHAPE');
  }
  if (
    typeof row.pair_observation_preview_ledger_count !== 'number' ||
    !Number.isInteger(row.pair_observation_preview_ledger_count) ||
    row.pair_observation_preview_ledger_count < 0
  ) {
    failed.push('HOLD_PAIR_SQL_LEDGER_COUNT_INVALID');
  }
  if (
    typeof row.pair_observation_external_predecessor_count !== 'number' ||
    !Number.isInteger(row.pair_observation_external_predecessor_count) ||
    row.pair_observation_external_predecessor_count < 0
  ) {
    failed.push('HOLD_PAIR_SQL_PREDECESSOR_COUNT_INVALID');
  }
  return { shape_valid: failed.length === 0, failed_flags: [...new Set(failed)] };
}

export function validatePairApprovalBindingTopLevelShape(binding: unknown): string[] {
  if (!isPlainObject(binding)) {
    return ['HOLD_PAIR_APPROVAL_BINDING_SHAPE_INVALID'];
  }
  return [];
}

export function validatePairBindingObservationShape(binding: unknown): string[] {
  const failed: string[] = [...validatePairApprovalBindingTopLevelShape(binding)];
  if (failed.length > 0) {
    return failed;
  }
  const b = binding as PairApprovalBinding;
  if (!Array.isArray(b.observed_history_versions)) {
    failed.push('HOLD_PAIR_OBSERVED_HISTORY_SHAPE');
  } else {
    for (const version of b.observed_history_versions) {
      if (typeof version !== 'string') {
        failed.push('HOLD_PAIR_OBSERVED_HISTORY_ELEMENT_SHAPE');
        break;
      }
    }
  }
  if (
    typeof b.observed_external_predecessor_count !== 'number' ||
    !Number.isInteger(b.observed_external_predecessor_count) ||
    b.observed_external_predecessor_count < 0
  ) {
    failed.push('HOLD_PAIR_BINDING_PREDECESSOR_COUNT_TYPE');
  }
  if (
    b.observed_version_object_state === null ||
    typeof b.observed_version_object_state !== 'object' ||
    Array.isArray(b.observed_version_object_state)
  ) {
    failed.push('HOLD_PAIR_OBSERVED_OBJECT_STATE_SHAPE');
  }
  if (!Array.isArray(b.approved_required_apply_versions)) {
    failed.push('HOLD_PAIR_APPROVED_REQUIRED_APPLY_SHAPE');
  } else {
    for (const version of b.approved_required_apply_versions) {
      if (typeof version !== 'string') {
        failed.push('HOLD_PAIR_APPROVED_REQUIRED_APPLY_ELEMENT_SHAPE');
        break;
      }
    }
  }
  if (!Array.isArray(b.approved_already_applied_versions)) {
    failed.push('HOLD_PAIR_APPROVED_ALREADY_APPLIED_SHAPE');
  } else {
    for (const version of b.approved_already_applied_versions) {
      if (typeof version !== 'string') {
        failed.push('HOLD_PAIR_APPROVED_ALREADY_APPLIED_ELEMENT_SHAPE');
        break;
      }
    }
  }
  if (typeof b.production_supabase_project !== 'string') {
    failed.push('HOLD_PAIR_PRODUCTION_PROJECT_SHAPE');
  }
  if (typeof b.approved_feature_head !== 'string') {
    failed.push('HOLD_PAIR_APPROVED_FEATURE_HEAD_SHAPE');
  }
  if (typeof b.observed_feature_head !== 'string') {
    failed.push('HOLD_PAIR_OBSERVED_FEATURE_HEAD_SHAPE');
  }
  if (typeof b.approved_preflight_identity !== 'string') {
    failed.push('HOLD_PAIR_APPROVED_PREFLIGHT_IDENTITY_SHAPE');
  }
  if (typeof b.observed_sql_preflight_identity !== 'string') {
    failed.push('HOLD_PAIR_OBSERVED_SQL_PREFLIGHT_IDENTITY_SHAPE');
  }
  if (typeof b.pair_registry_sha256 !== 'string') {
    failed.push('HOLD_PAIR_REGISTRY_SHA_SHAPE');
  }
  if (typeof b.commit_ack_class !== 'string') {
    failed.push('HOLD_PAIR_COMMIT_ACK_SHAPE');
  }
  failed.push(...validatePairFulfillCatalogEvidenceShape(b.observed_fulfill_catalog));
  return [...new Set(failed)];
}

const PAIR_FULFILL_CATALOG_BOOL_FIELDS = [
  'signature_present',
  'security_definer',
  'search_path_exact',
  'service_role_execute',
  'anon_execute',
  'authenticated_execute',
] as const;

export function validatePairFulfillCatalogEvidenceShape(catalog: unknown): string[] {
  if (catalog === null || catalog === undefined) return [];
  if (!isPlainObject(catalog)) return ['HOLD_PAIR_FULFILL_CATALOG_SHAPE'];
  const record = catalog as Record<string, unknown>;
  const failed: string[] = [];
  for (const key of PAIR_FULFILL_CATALOG_BOOL_FIELDS) {
    const value = record[key];
    if (value !== null && value !== undefined && typeof value !== 'boolean') {
      failed.push('HOLD_PAIR_FULFILL_CATALOG_FIELD_SHAPE');
      break;
    }
  }
  const md5 = record.prosrc_md5;
  if (md5 !== null && md5 !== undefined && typeof md5 !== 'string') {
    failed.push('HOLD_PAIR_FULFILL_PROSRC_MD5_SHAPE');
  }
  return failed;
}

export function validatePairObservedExternalPredecessorCount(sqlCount: unknown, bindingCount: unknown): string[] {
  if (
    typeof bindingCount !== 'number' ||
    !Number.isInteger(bindingCount) ||
    bindingCount < 0
  ) {
    return ['HOLD_PAIR_BINDING_PREDECESSOR_COUNT_TYPE'];
  }
  if (typeof sqlCount !== 'number' || !Number.isInteger(sqlCount) || sqlCount < 0) {
    return ['HOLD_PAIR_SQL_PREDECESSOR_COUNT_INVALID'];
  }
  if (sqlCount !== bindingCount) {
    return ['HOLD_PAIR_PREDECESSOR_COUNT_MISMATCH'];
  }
  return [];
}

function validateProvidedProductionLabel(
  value: unknown,
  field:
    | 'HOLD_PAIR_OBSERVED_ORG_LABEL_TYPE'
    | 'HOLD_PAIR_OBSERVED_PROJECT_LABEL_TYPE'
    | 'HOLD_PAIR_OBSERVED_ENVIRONMENT_LABEL_TYPE',
): { failed: string[]; normalized: string | null } {
  if (value === undefined || value === null) return { failed: [], normalized: null };
  if (typeof value !== 'string') return { failed: [field], normalized: null };
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    if (field === 'HOLD_PAIR_OBSERVED_ORG_LABEL_TYPE') return { failed: ['HOLD_PAIR_OBSERVED_ORG_LABEL_EMPTY'], normalized: null };
    if (field === 'HOLD_PAIR_OBSERVED_PROJECT_LABEL_TYPE') return { failed: ['HOLD_PAIR_OBSERVED_PROJECT_LABEL_EMPTY'], normalized: null };
    return { failed: ['HOLD_PAIR_OBSERVED_ENVIRONMENT_LABEL_EMPTY'], normalized: null };
  }
  return { failed: [], normalized: trimmed };
}

function isPerVersionStatus(value: string): value is PerVersionStatus {
  return (PER_VERSION_STATUSES as readonly string[]).includes(value);
}

function pairStatusesImplyDirty(
  statuses: readonly PerVersionStatus[],
  ledgerCount: number,
  predecessorCount: number,
): boolean {
  return (
    statuses.some((status) =>
      ['HISTORY_SCHEMA_CONFLICT', 'OBJECT_STATE_PARTIAL', 'BLOCKED_BY_PREDECESSOR', 'UNKNOWN'].includes(status),
    ) ||
    ledgerCount > 0 ||
    predecessorCount !== 1
  );
}

function deriveRequiredApplyFromSqlStatuses(
  statuses: readonly PerVersionStatus[],
  ledgerCount: number,
  predecessorCount: number,
): string[] {
  if (pairStatusesImplyDirty(statuses, ledgerCount, predecessorCount)) return [];
  const required: string[] = [];
  for (let i = 0; i < statuses.length; i++) {
    if (statuses[i] === 'REQUIRED_APPLY') required.push(PAIR_CANONICAL_VERSIONS[i]);
  }
  return required;
}

export function validatePairProductionHumanIdentityLabels(input: {
  observed_human_supabase_org?: string | null;
  observed_human_supabase_project?: string | null;
  observed_human_supabase_environment?: string | null;
  observed_ui_identity_exact?: boolean | null;
}): string[] {
  const failed: string[] = [];
  const orgParsed = validateProvidedProductionLabel(
    input.observed_human_supabase_org,
    'HOLD_PAIR_OBSERVED_ORG_LABEL_TYPE',
  );
  const projectParsed = validateProvidedProductionLabel(
    input.observed_human_supabase_project,
    'HOLD_PAIR_OBSERVED_PROJECT_LABEL_TYPE',
  );
  const environmentParsed = validateProvidedProductionLabel(
    input.observed_human_supabase_environment,
    'HOLD_PAIR_OBSERVED_ENVIRONMENT_LABEL_TYPE',
  );
  failed.push(...orgParsed.failed, ...projectParsed.failed, ...environmentParsed.failed);
  const org = orgParsed.normalized;
  const project = projectParsed.normalized;
  const environment = environmentParsed.normalized;
  if (org === PAIR_FORBIDDEN_PREVIEW_SUPABASE_ORG || project === PAIR_FORBIDDEN_PREVIEW_SUPABASE_PROJECT) {
    failed.push('HOLD_PAIR_PREVIEW_IDENTITY_MIXIN');
  }
  if (org !== null && org !== PRODUCTION_SUPABASE_ORG) {
    failed.push('HOLD_PAIR_OBSERVED_ORG_LABEL_MISMATCH');
  }
  if (project !== null && project !== PAIR_P5_PRODUCTION_PROJECT) {
    failed.push('HOLD_PAIR_OBSERVED_PROJECT_LABEL_MISMATCH');
  }
  if (environment !== null && environment !== PRODUCTION_SUPABASE_ENVIRONMENT) {
    failed.push('HOLD_PAIR_OBSERVED_ENVIRONMENT_LABEL_MISMATCH');
  }
  if (
    input.observed_ui_identity_exact !== undefined &&
    input.observed_ui_identity_exact !== null &&
    typeof input.observed_ui_identity_exact !== 'boolean'
  ) {
    failed.push('HOLD_PAIR_UI_IDENTITY_EXACT_SHAPE');
  } else if (input.observed_ui_identity_exact === true && (org !== PRODUCTION_SUPABASE_ORG || project !== PAIR_P5_PRODUCTION_PROJECT)) {
    failed.push('HOLD_PAIR_UI_IDENTITY_CLAIM_UNPROVEN');
  }
  return [...new Set(failed)];
}

export function validatePairSqlPreflightCatalogObservation(row: unknown): {
  structure_valid: boolean;
  observation_trust_class: PairSqlCatalogObservationTrustClass;
  failed_flags: string[];
} {
  const shape = validatePairSqlCatalogRowShape(row);
  if (!shape.shape_valid) {
    return {
      structure_valid: false,
      observation_trust_class: 'HOLD_INCOMPLETE',
      failed_flags: shape.failed_flags,
    };
  }
  const typed = row as PairSqlPreflightCatalogObservation;
  const failed: string[] = [];
  if (typed.pair_program_id !== PAIR_P5_PRODUCTION_PROGRAM_ID) {
    failed.push('HOLD_PAIR_SQL_PROGRAM_MISMATCH');
  }
  if (typed.pair_versions.length !== PAIR_CANONICAL_VERSIONS.length) {
    failed.push('HOLD_PAIR_SQL_VERSION_COUNT');
  } else {
    for (let i = 0; i < PAIR_CANONICAL_VERSIONS.length; i++) {
      if (typed.pair_versions[i] !== PAIR_CANONICAL_VERSIONS[i]) failed.push('HOLD_PAIR_SQL_VERSION_ORDER');
    }
  }
  if (typed.pair_per_version_statuses.length !== PAIR_CANONICAL_VERSIONS.length) {
    failed.push('HOLD_PAIR_SQL_STATUS_COUNT');
  } else {
    for (const status of typed.pair_per_version_statuses) {
      if (!isPerVersionStatus(status)) failed.push('HOLD_PAIR_SQL_STATUS_UNKNOWN');
    }
  }
  if (
    typeof typed.pair_observed_preflight_identity !== 'string' ||
    !/^[0-9a-f]{32}$/.test(typed.pair_observed_preflight_identity)
  ) {
    failed.push('HOLD_PAIR_SQL_PREFLIGHT_IDENTITY_SHAPE');
  }
  if (typed.pair_production_authorization !== 'HOLD_RUNTIME_CATALOG_UNBOUND') {
    failed.push('HOLD_PAIR_SQL_AUTHORIZATION_SPOOF');
  }
  if (typed.pair_runtime_catalog_binding !== 'UNWIRED') {
    failed.push('HOLD_PAIR_SQL_RUNTIME_BINDING_SPOOF');
  }
  if (typed.pair_catalog_observation_trust_class !== 'SELECT_ONLY_UNVERIFIED') {
    if (typed.pair_catalog_observation_trust_class === 'HOLD_INCOMPLETE') {
      failed.push('HOLD_PAIR_SQL_TRUST_CLASS_HOLD_INCOMPLETE');
    } else if (typed.pair_catalog_observation_trust_class === 'TRUSTED_PRODUCTION_BOUND') {
      failed.push('HOLD_PAIR_SQL_TRUST_CLASS_SPOOF');
    } else {
      failed.push('HOLD_PAIR_SQL_TRUST_CLASS_UNKNOWN');
    }
  }
  if (typed.pair_expected_production_project !== PAIR_P5_PRODUCTION_PROJECT) {
    failed.push('HOLD_PAIR_SQL_EXPECTED_PROJECT_MISMATCH');
  }
  if (typed.pair_observation_preview_ledger_count > 0) {
    failed.push('HOLD_PAIR_PREVIEW_LEDGER_INCLUDED');
  }
  const statuses: PerVersionStatus[] = [];
  let statusesTyped = true;
  for (const status of typed.pair_per_version_statuses) {
    if (!isPerVersionStatus(status)) {
      statusesTyped = false;
      break;
    }
    statuses.push(status);
  }
  if (statusesTyped) {
    const impliedRequired = deriveRequiredApplyFromSqlStatuses(
      statuses,
      typed.pair_observation_preview_ledger_count,
      typed.pair_observation_external_predecessor_count,
    );
    if (
      impliedRequired.length !== typed.pair_required_apply_versions.length ||
      impliedRequired.some((version, index) => version !== typed.pair_required_apply_versions[index])
    ) {
      failed.push('HOLD_PAIR_SQL_REQUIRED_APPLY_INCONSISTENT');
    }
  }
  const structure_valid = failed.length === 0;
  return {
    structure_valid,
    observation_trust_class: structure_valid ? 'SELECT_ONLY_UNVERIFIED' : 'HOLD_INCOMPLETE',
    failed_flags: [...new Set(failed)],
  };
}

export function buildPairSqlCatalogObservationFromPlan(
  plan: PairApplyPlan,
  counts: { preview_ledger_count: number; external_predecessor_count: number },
): PairSqlPreflightCatalogObservation {
  return {
    pair_program_id: PAIR_P5_PRODUCTION_PROGRAM_ID,
    pair_versions: [...PAIR_CANONICAL_VERSIONS],
    pair_per_version_statuses: plan.per_version_plan.map((entry) => entry.status),
    pair_observed_preflight_identity: plan.preflight_identity,
    pair_required_apply_versions: [...plan.required_apply_versions],
    pair_history_object_contract_green: plan.pair_history_object_contract_green,
    pair_observation_preview_ledger_count: counts.preview_ledger_count,
    pair_observation_external_predecessor_count: counts.external_predecessor_count,
    pair_runtime_catalog_binding: 'UNWIRED',
    pair_production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND',
    pair_catalog_observation_trust_class: 'SELECT_ONLY_UNVERIFIED',
    pair_expected_production_project: PAIR_P5_PRODUCTION_PROJECT,
  };
}

export function reconcilePairSqlCatalogObservationWithPlan(row: unknown, plan: PairApplyPlan): string[] {
  const shape = validatePairSqlCatalogRowShape(row);
  if (!shape.shape_valid) {
    return shape.failed_flags;
  }
  const typed = row as PairSqlPreflightCatalogObservation;
  const failed: string[] = [];
  if (typed.pair_observed_preflight_identity !== plan.preflight_identity) {
    failed.push('HOLD_PAIR_SQL_PLAN_IDENTITY_MISMATCH');
  }
  if (
    plan.per_version_plan.length !== typed.pair_per_version_statuses.length ||
    plan.per_version_plan.some((entry, index) => entry.status !== typed.pair_per_version_statuses[index])
  ) {
    failed.push('HOLD_PAIR_SQL_PLAN_STATUS_MISMATCH');
  }
  if (
    typed.pair_required_apply_versions.length !== plan.required_apply_versions.length ||
    typed.pair_required_apply_versions.some((version, index) => version !== plan.required_apply_versions[index])
  ) {
    failed.push('HOLD_PAIR_SQL_PLAN_APPLY_SET_MISMATCH');
  }
  if (typed.pair_history_object_contract_green !== plan.pair_history_object_contract_green) {
    failed.push('HOLD_PAIR_SQL_PLAN_GREEN_MISMATCH');
  }
  return failed;
}

/** Human-approved cutover direction only; does not authorize migration apply or deploy. */
export type PairP5CutoverCompatibilityAssessment = {
  compatibility_classification: 'HOLD_COMPATIBILITY_UNPROVEN';
  provisional_rollout_order: typeof PAIR_P5_PROVISIONAL_ROLLOUT_ORDER;
  static_old_app_new_schema: typeof PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA;
  static_new_app_old_schema_incompatible: boolean;
  migrate_then_deploy_executable: false;
  runtime_operational_green: false;
};

export function assessPairP5CutoverCompatibility(input: {
  pair_history_object_contract_green: boolean;
}): PairP5CutoverCompatibilityAssessment {
  return {
    compatibility_classification: 'HOLD_COMPATIBILITY_UNPROVEN',
    provisional_rollout_order: PAIR_P5_PROVISIONAL_ROLLOUT_ORDER,
    static_old_app_new_schema: PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA,
    static_new_app_old_schema_incompatible: !input.pair_history_object_contract_green,
    migrate_then_deploy_executable: false,
    runtime_operational_green: false,
  };
}

export type PairApplyPlan = {
  program_id: typeof PAIR_P5_PRODUCTION_PROGRAM_ID;
  per_version_plan: readonly PairPerVersionPlanEntry[];
  required_apply_versions: readonly string[];
  already_applied_versions: readonly string[];
  blocked_versions: readonly string[];
  conflicting_versions: readonly string[];
  unknown_versions: readonly string[];
  preflight_identity: string;
  apply_required: boolean;
  stop_required: boolean;
  pair_history_object_contract_green: boolean;
  pair_release_safe: false;
  purchase_wave_allowed: false;
  old_app_new_schema: 'UNKNOWN';
  new_app_old_schema: 'UNKNOWN';
  compatibility_classification: 'HOLD_COMPATIBILITY_UNPROVEN';
  provisional_rollout_order: typeof PAIR_P5_PROVISIONAL_ROLLOUT_ORDER;
  static_old_app_new_schema: typeof PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA;
  static_new_app_old_schema_incompatible: boolean;
  runtime_catalog_binding: 'UNWIRED';
  production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND';
};

export function buildPairMigrationRegistryFromFiles(root = process.cwd()): PairMigrationRegistryEntry[] {
  return PAIR_MIGRATION_REGISTRY_PATHS.map((entry) => {
    const content = readFileSync(join(root, entry.path));
    return {
      ...entry,
      sha256: createHash('sha256').update(content).digest('hex'),
      bytes: content.byteLength,
      immutable: true as const,
    };
  });
}

export function computeAuthorityRegistrySha256ForBinding(
  authority: ProductionDeploymentMigrationAuthority,
  root = process.cwd(),
): string {
  if (productionDeploymentMigrationAuthorityIsPairP5Program(authority)) {
    return computePairRegistrySha256(buildPairMigrationRegistryFromFiles(root));
  }
  return computeRegistrySha256(authority.approved_migration_registry);
}

export function computePairRegistrySha256(registry: readonly PairMigrationRegistryEntry[]): string {
  return createHash('sha256')
    .update(
      JSON.stringify(
        registry.map((r) => ({
          ordinal: r.ordinal,
          version: r.version,
          path: r.path,
          git_blob_sha1: r.git_blob_sha1,
          sha256_pin: r.sha256_pin,
          sha256: r.sha256,
          bytes: r.bytes,
          predecessor: r.predecessor,
        })),
      ),
      'utf8',
    )
    .digest('hex');
}

export function validatePairAuthorityApprovedMigrationRegistryExact(
  registry: readonly MigrationRegistryEntry[] | null | undefined,
): { ok: boolean; failed_flags: string[] } {
  const failed: string[] = [];
  if (!registry || registry.length === 0) {
    failed.push('HOLD_PAIR_AUTHORITY_REGISTRY_EMPTY');
    return { ok: false, failed_flags: failed };
  }
  if (registry.length !== PAIR_MIGRATION_REGISTRY_PATHS.length) {
    failed.push('HOLD_PAIR_AUTHORITY_REGISTRY_COUNT_MISMATCH');
    return { ok: false, failed_flags: failed };
  }
  const seen = new Set<string>();
  for (let i = 0; i < PAIR_MIGRATION_REGISTRY_PATHS.length; i += 1) {
    const authorityEntry = registry[i];
    const pin = PAIR_MIGRATION_REGISTRY_PATHS[i];
    if (authorityEntry.version !== pin.version) {
      failed.push('HOLD_PAIR_AUTHORITY_REGISTRY_ORDER_MISMATCH');
      break;
    }
    if (authorityEntry.sha256 !== pin.sha256_pin) {
      failed.push('HOLD_PAIR_AUTHORITY_REGISTRY_SHA_MISMATCH');
      break;
    }
    if (authorityEntry.path !== pin.path) {
      failed.push('HOLD_PAIR_AUTHORITY_REGISTRY_PATH_MISMATCH');
      break;
    }
    if (seen.has(authorityEntry.version)) {
      failed.push('HOLD_PAIR_AUTHORITY_REGISTRY_DUPLICATE_VERSION');
      break;
    }
    seen.add(authorityEntry.version);
  }
  for (const entry of registry) {
    if (!PAIR_MIGRATION_REGISTRY_PATHS.some((pin) => pin.version === entry.version)) {
      failed.push('HOLD_PAIR_AUTHORITY_REGISTRY_UNEXPECTED_VERSION');
      break;
    }
  }
  return { ok: failed.length === 0, failed_flags: [...new Set(failed)] };
}

const PAIR_P5_HUMAN_AUTHORITY_PREPARATION_HUMAN_FIELDS = [
  'final_rc_gate',
  'final_rc_verdict',
  'final_rc_evidence_identity',
  'preview_deletion_smoke_gate',
  'preview_deletion_smoke_verdict',
  'preview_deletion_smoke_evidence_identity',
  'human_approval_phrase_hash',
  'execution_nonce_hash',
  'issued_at',
  'expires_at',
  'approved_main_parent_1',
  'approved_main_parent_2',
  'approved_origin_main_before_merge',
  'approved_deployment_identity',
  'production_clerk_instance_identity',
] as const;

export type PairP5AcceptedHumanAuthorityPreparationEvidence = {
  readonly review_baseline_feature_head_pin: typeof PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN;
  readonly review_baseline_production_app_commit: typeof PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT;
  /** CLOSED GREEN historical pin only — never substitute for fresh observe preflight identity. */
  readonly accepted_observation_preflight_identity_pin: typeof PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN;
  readonly external_predecessor_version: typeof PAIR_P5_EXTERNAL_PREDECESSOR_VERSION;
  readonly excluded_preview_ledger_version: typeof PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION;
};

export function pairP5AcceptedHumanAuthorityPreparationEvidence(): PairP5AcceptedHumanAuthorityPreparationEvidence {
  return {
    review_baseline_feature_head_pin: PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN,
    review_baseline_production_app_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
    accepted_observation_preflight_identity_pin: PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN,
    external_predecessor_version: PAIR_P5_EXTERNAL_PREDECESSOR_VERSION,
    excluded_preview_ledger_version: PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION,
  };
}

export type PairP5HumanAuthorityPreparationResult = {
  readonly schema_version: 'm55_pair_p5_human_authority_preparation_v1';
  readonly preparation_ready: boolean;
  readonly failed_flags: readonly string[];
  readonly authority_draft: ProductionDeploymentMigrationAuthority;
  readonly pair_registry_sha256: string;
  readonly human_must_supply: readonly string[];
  readonly pair_apply_plan: PairApplyPlan | null;
  readonly accepted_evidence_inputs: PairP5AcceptedHumanAuthorityPreparationEvidence;
  readonly observation_pins: {
    readonly accepted_preflight_identity_pin: typeof PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN;
    readonly external_predecessor_version: typeof PAIR_P5_EXTERNAL_PREDECESSOR_VERSION;
    readonly excluded_preview_ledger_version: typeof PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION;
  };
};

function pairAuthorityOrdinalFromRegistryIndex(index: number): MigrationRegistryEntry['ordinal'] {
  return `P${index + 1}` as MigrationRegistryEntry['ordinal'];
}

function pairP5AuthorityMigrationRegistryEntries(root: string): MigrationRegistryEntry[] {
  return PAIR_MIGRATION_REGISTRY_PATHS.map((pin, index) => {
    const file = readFileSync(join(root, pin.path));
    return {
      ordinal: pairAuthorityOrdinalFromRegistryIndex(index),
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

function pairP5PreflightClassificationFromApplyPlan(plan: PairApplyPlan): (typeof PREFLIGHT_CLASSIFICATIONS)[number] {
  if (plan.stop_required) return 'HOLD_UNKNOWN';
  if (plan.already_applied_versions.length === PAIR_CANONICAL_VERSIONS.length) return 'ALREADY_APPLIED';
  if (plan.required_apply_versions.length > 0) return 'GREENFIELD_READY';
  return 'HOLD_UNKNOWN';
}

export function buildPairP5HumanAuthorityPreparationDraft(input: {
  root?: string;
  pair_apply_observation?: PairApplyObservation;
  observedMainCommit?: string;
  observedFeatureHead?: string;
  observedProductionDeploymentCommit?: string;
  /** Must match computed observation preflight when supplied — not a historical pin substitute. */
  observedPreflightIdentity?: string;
}): PairP5HumanAuthorityPreparationResult {
  const root = input.root ?? process.cwd();
  const registry = pairP5AuthorityMigrationRegistryEntries(root);
  const preparationFailed: string[] = [];
  const acceptedEvidence = pairP5AcceptedHumanAuthorityPreparationEvidence();
  const mainCommit = input.observedMainCommit ?? '';
  const featureHead = input.observedFeatureHead ?? '';
  const deploymentCommit = input.observedProductionDeploymentCommit ?? '';
  if (!/^[0-9a-f]{40}$/.test(mainCommit)) {
    preparationFailed.push('HOLD_PAIR_AUTHORITY_PREPARATION_MAIN_COMMIT_MISSING');
  }
  if (!/^[0-9a-f]{40}$/.test(featureHead)) {
    preparationFailed.push('HOLD_PAIR_AUTHORITY_PREPARATION_FEATURE_HEAD_REQUIRED');
  }
  if (!/^[0-9a-f]{40}$/.test(deploymentCommit)) {
    preparationFailed.push('HOLD_PAIR_AUTHORITY_PREPARATION_PRODUCTION_COMMIT_REQUIRED');
  }
  if (!input.pair_apply_observation) {
    preparationFailed.push('HOLD_PAIR_AUTHORITY_PREPARATION_OBSERVATION_MISSING');
  }
  const applyPlan = input.pair_apply_observation
    ? computePairApplySetFromObservation(input.pair_apply_observation)
    : null;
  if (applyPlan && input.observedPreflightIdentity && input.observedPreflightIdentity !== applyPlan.preflight_identity) {
    preparationFailed.push('HOLD_PAIR_AUTHORITY_PREPARATION_PREFLIGHT_OBSERVATION_MISMATCH');
  }
  if (applyPlan?.stop_required) {
    preparationFailed.push('HOLD_PAIR_AUTHORITY_PREPARATION_OBSERVATION_STOP_REQUIRED');
  }
  const preflight = applyPlan?.preflight_identity ?? '';
  const applyVersions = applyPlan ? [...applyPlan.required_apply_versions] : [];
  const alreadyApplied = applyPlan ? [...applyPlan.already_applied_versions] : [];
  const blockedVersions = applyPlan ? [...applyPlan.blocked_versions] : [];
  const perVersionPlan: PerVersionPlanEntry[] = applyPlan
    ? applyPlan.per_version_plan.map((row, index) => ({
        ordinal: pairAuthorityOrdinalFromRegistryIndex(index),
        version: row.version,
        status: row.status,
      }))
    : [];
  const preflightClassification = applyPlan
    ? pairP5PreflightClassificationFromApplyPlan(applyPlan)
    : 'HOLD_UNKNOWN';
  const authority_draft: ProductionDeploymentMigrationAuthority = {
    schema_version: AUTHORITY_SCHEMA_VERSION,
    gate_title: PAIR_P5_PRODUCTION_DEPLOYMENT_MIGRATION_GATE_TITLE,
    approved_main_commit: mainCommit,
    approved_main_parent_1: '',
    approved_main_parent_2: '',
    approved_feature_head: featureHead,
    approved_origin_main_before_merge: '',
    final_rc_gate: '',
    final_rc_verdict: '',
    final_rc_evidence_identity: '',
    preview_deletion_smoke_gate: '',
    preview_deletion_smoke_verdict: '',
    preview_deletion_smoke_evidence_identity: '',
    production_vercel_project: PRODUCTION_VERCEL_PROJECT,
    production_vercel_environment: PRODUCTION_VERCEL_ENVIRONMENT,
    production_supabase_org: PRODUCTION_SUPABASE_ORG,
    production_supabase_project: PRODUCTION_SUPABASE_PROJECT,
    production_supabase_branch: PRODUCTION_SUPABASE_BRANCH,
    production_supabase_environment: PRODUCTION_SUPABASE_ENVIRONMENT,
    production_supabase_source: PRODUCTION_SUPABASE_SOURCE,
    production_supabase_role: PRODUCTION_SUPABASE_ROLE,
    production_database_name: PRODUCTION_DATABASE_NAME,
    production_clerk_instance_identity: '',
    approved_deployment_identity: '',
    approved_deployment_commit: mainCommit,
    approved_migration_registry: registry,
    approved_connection_mechanism: APPROVED_CONNECTION_MECHANISMS[0],
    ca_pin_identity_or_exact_human_match_marker: PAIR_CA_PIN_IDENTITY_MARKER,
    human_approval_phrase_hash: '',
    issued_at: '',
    expires_at: '',
    single_use: true,
    execution_nonce_hash: '',
    consumed: false,
    dns_blocker_resolved: true,
    approved_preflight_identity: preflight,
    approved_preflight_classification: preflightClassification,
    approved_required_apply_versions: applyVersions,
    approved_already_applied_versions: alreadyApplied,
    approved_blocked_versions: blockedVersions,
    approved_per_version_plan: perVersionPlan,
    compatibility_classification: applyPlan?.compatibility_classification ?? 'MIGRATE_THEN_DEPLOY_REQUIRED',
    selected_rollout_order: PAIR_P5_PROVISIONAL_ROLLOUT_ORDER,
    old_app_new_schema_compatible: true,
    new_app_old_schema_compatible: false,
    current_production_deployment_commit: deploymentCommit,
    current_schema_identity: preflight,
    candidate_main_commit: mainCommit,
  };
  const preparation_ready = preparationFailed.length === 0 && applyPlan !== null;
  return {
    schema_version: 'm55_pair_p5_human_authority_preparation_v1',
    preparation_ready,
    failed_flags: [...new Set(preparationFailed)],
    authority_draft,
    pair_registry_sha256: computePairRegistrySha256(buildPairMigrationRegistryFromFiles(root)),
    human_must_supply: [...PAIR_P5_HUMAN_AUTHORITY_PREPARATION_HUMAN_FIELDS],
    pair_apply_plan: applyPlan,
    accepted_evidence_inputs: acceptedEvidence,
    observation_pins: {
      accepted_preflight_identity_pin: PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN,
      external_predecessor_version: PAIR_P5_EXTERNAL_PREDECESSOR_VERSION,
      excluded_preview_ledger_version: PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION,
    },
  };
}

/** Human-bound compatibility evidence (Final RC + preview deletion + matrix) — not observation auto-trust. */
export type PairP5HumanApprovedCompatibilityEvidence = {
  compatibility_classification: CompatibilityClassification;
  selected_rollout_order: RolloutOrder;
  old_app_new_schema_compatible: boolean;
  new_app_old_schema_compatible: boolean;
};

/**
 * Observation drafts always carry cutover HOLD; Human template supplies reviewed compatibility
 * only when CLOSED_GREEN smoke evidence is already bound on the authority envelope.
 */
export function applyPairP5HumanApprovedCompatibilityCarryforward(
  authority: ProductionDeploymentMigrationAuthority,
  human: PairP5HumanApprovedCompatibilityEvidence,
): { ok: true; authority: ProductionDeploymentMigrationAuthority } | { ok: false; failed_flags: string[] } {
  const failed: string[] = [];
  if (!productionDeploymentMigrationAuthorityIsPairP5Program(authority)) {
    failed.push('HOLD_PAIR_AUTHORITY_GATE_TITLE_MISMATCH');
    return { ok: false, failed_flags: failed };
  }
  if (authority.compatibility_classification !== 'HOLD_COMPATIBILITY_UNPROVEN') {
    failed.push('HOLD_PAIR_COMPATIBILITY_CARRYFORWARD_UNEXPECTED_BASE');
  }
  if (human.compatibility_classification === 'HOLD_COMPATIBILITY_UNPROVEN') {
    failed.push('HOLD_PAIR_HUMAN_COMPATIBILITY_UNPROVEN');
  }
  if (
    authority.approved_preflight_classification !== 'GREENFIELD_READY' &&
    authority.approved_preflight_classification !== 'ALREADY_APPLIED'
  ) {
    failed.push('HOLD_PAIR_COMPATIBILITY_CARRYFORWARD_PREFLIGHT_NOT_READY');
  }
  if (authority.final_rc_verdict !== 'CLOSED_GREEN' || authority.preview_deletion_smoke_verdict !== 'CLOSED_GREEN') {
    failed.push('HOLD_PAIR_COMPATIBILITY_CARRYFORWARD_HUMAN_EVIDENCE_INCOMPLETE');
  }
  const matrix = classifySchemaCompatibility({
    old_app_new_schema: human.old_app_new_schema_compatible,
    new_app_old_schema: human.new_app_old_schema_compatible,
  });
  if (matrix.classification !== human.compatibility_classification) {
    failed.push('HOLD_PAIR_HUMAN_COMPATIBILITY_MATRIX_MISMATCH');
  }
  if (!selectedOrderMatchesMatrix(human.compatibility_classification, human.selected_rollout_order)) {
    failed.push('HOLD_ROLLOUT_ORDER_MATRIX_MISMATCH');
  }
  if (human.selected_rollout_order !== PAIR_P5_PROVISIONAL_ROLLOUT_ORDER) {
    failed.push('HOLD_PAIR_ROLLOUT_ORDER_MISMATCH');
  }
  if (failed.length > 0) {
    return { ok: false, failed_flags: [...new Set(failed)] };
  }
  return {
    ok: true,
    authority: {
      ...authority,
      compatibility_classification: human.compatibility_classification,
      selected_rollout_order: human.selected_rollout_order,
      old_app_new_schema_compatible: human.old_app_new_schema_compatible,
      new_app_old_schema_compatible: human.new_app_old_schema_compatible,
    },
  };
}

export function validatePairProductionAssembledTrafficEvidenceImmutability(input: {
  evidence: PairProductionTrafficProtectionEvidence;
  executor_session_id: string;
  cli_flag_attested?: (flagName: string) => boolean;
}): string[] {
  const failed: string[] = [];
  if (input.evidence.executor_session_id !== input.executor_session_id) {
    failed.push('HOLD_PAIR_TRAFFIC_EVIDENCE_SESSION_MISMATCH');
  }
  if (!input.cli_flag_attested) return failed;
  const mustMatchWhenFlagged: Array<{
    flag: string;
    field: keyof PairProductionTrafficProtectionEvidence;
  }> = [
    { flag: 'stripe-hold-active-attested', field: 'stripe_hold_active_attested' },
    { flag: 'clerk-hold-active-attested', field: 'clerk_hold_active_attested' },
    { flag: 'stripe-recent-delivery-count-zero-attested', field: 'stripe_recent_delivery_count_zero_attested' },
    {
      flag: 'stripe-in-flight-webhook-processing-quiesced-attested',
      field: 'stripe_in_flight_webhook_processing_quiesced_attested',
    },
    {
      flag: 'stripe-unprocessed-events-preservation-acknowledged',
      field: 'stripe_unprocessed_events_preservation_acknowledged',
    },
    {
      flag: 'failed-fulfillment-recovery-hold-acknowledged',
      field: 'failed_fulfillment_recovery_hold_acknowledged',
    },
    { flag: 'clerk-recent-delivery-count-zero-attested', field: 'clerk_recent_delivery_count_zero_attested' },
    {
      flag: 'clerk-in-flight-webhook-processing-quiesced-attested',
      field: 'clerk_in_flight_webhook_processing_quiesced_attested',
    },
    { flag: 'in-flight-checkout-sessions-zero-attested', field: 'in_flight_checkout_sessions_zero_attested' },
    { flag: 'no-provider-endpoint-disable-attested', field: 'no_provider_endpoint_disable_attested' },
  ];
  for (const { flag, field } of mustMatchWhenFlagged) {
    if (!input.cli_flag_attested(flag)) continue;
    if (input.evidence[field] !== true) {
      failed.push('HOLD_PAIR_TRAFFIC_EVIDENCE_ATTESTATION_MISMATCH');
      break;
    }
  }
  return failed;
}

/** @deprecated Prefer buildPairP5HumanAuthorityPreparationDraft for validator-compatible drafts. */
export function buildPairP5HumanAuthorityPreparationFields(root = process.cwd()) {
  const prep = buildPairP5HumanAuthorityPreparationDraft({ root });
  return {
    gate_title: PAIR_P5_PRODUCTION_DEPLOYMENT_MIGRATION_GATE_TITLE,
    accepted_observation_preflight_identity_pin: PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN,
    external_predecessor_version: PAIR_P5_EXTERNAL_PREDECESSOR_VERSION,
    excluded_preview_ledger_version: PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION,
    pair_canonical_versions: [...PAIR_CANONICAL_VERSIONS],
    approved_migration_registry: PAIR_MIGRATION_REGISTRY_PATHS.map((pin) => ({
      version: pin.version,
      path: pin.path,
      sha256: pin.sha256_pin,
      git_blob_sha1: pin.git_blob_sha1,
      predecessor: pin.predecessor,
      ordinal: pin.ordinal,
    })),
    pair_registry_sha256: prep.pair_registry_sha256,
    selected_rollout_order: PAIR_P5_PROVISIONAL_ROLLOUT_ORDER,
    human_must_supply: prep.human_must_supply,
  };
}

export type PairProductionExecutionLatchCommitDisposition =
  | 'COMMIT_ACK_AMBIGUOUS'
  | 'COMMIT_ACK_CONFIRMED_UNVERIFIED'
  | 'COMMIT_ATTEMPT_PENDING';

export type PairProductionExecutionLatchReconciliationEvidence = {
  readonly reconciliation_read_only_preflight_identity: string;
  readonly reconciled_latch_version: string;
  readonly reconciled_latch_state: PairProductionExecutionLatchState;
  readonly reconciled_latch_authority_material_sha256: string;
  readonly reconciled_latch_execution_nonce_hash: string;
  readonly commit_disposition: PairProductionExecutionLatchCommitDisposition;
  readonly reconciliation_observed_at_ms: number;
};

function latchDispositionMatchesState(
  disposition: PairProductionExecutionLatchCommitDisposition,
  state: PairProductionExecutionLatchState,
): boolean {
  switch (disposition) {
    case 'COMMIT_ACK_AMBIGUOUS':
      return state === 'COMMIT_ACK_STOP';
    case 'COMMIT_ACK_CONFIRMED_UNVERIFIED':
      return state === 'COMMIT_ACK_CONFIRMED_UNVERIFIED';
    case 'COMMIT_ATTEMPT_PENDING':
      return state === 'COMMIT_ATTEMPT_PENDING';
    default:
      return false;
  }
}

export function pairProductionExecutionLatchFilePresent(latchRoot: string): boolean {
  return existsSync(pairProductionFixedExecutionLatchPath(latchRoot));
}

export function validatePairMigrationRegistry(root = process.cwd()): { ok: boolean; failed_flags: string[] } {
  const failed: string[] = [];
  if (PAIR_MIGRATION_REGISTRY_PATHS.length !== 5) failed.push('HOLD_PAIR_REGISTRY_NOT_EXACTLY_FIVE');
  if (PAIR_CANONICAL_VERSIONS.includes(PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION)) {
    failed.push('HOLD_PAIR_PREVIEW_LEDGER_INCLUDED');
  }
  if (CANONICAL_VERSIONS.length !== 7) failed.push('HOLD_LEGACY_CANONICAL_DRIFT');
  const seen = new Set<string>();
  for (let i = 0; i < PAIR_MIGRATION_REGISTRY_PATHS.length; i++) {
    const entry = PAIR_MIGRATION_REGISTRY_PATHS[i];
    if (seen.has(entry.version)) failed.push('HOLD_PAIR_VERSION_DUPLICATE');
    seen.add(entry.version);
    if (i > 0 && entry.predecessor !== PAIR_MIGRATION_REGISTRY_PATHS[i - 1].version) {
      failed.push('HOLD_PAIR_PREDECESSOR_MISMATCH');
    }
    if (i === 0 && entry.predecessor !== PAIR_P5_EXTERNAL_PREDECESSOR_VERSION) {
      failed.push('HOLD_PAIR_EXTERNAL_PREDECESSOR_MISMATCH');
    }
  }
  try {
    const built = buildPairMigrationRegistryFromFiles(root);
    if (built.length !== 5) failed.push('HOLD_PAIR_FILE_COUNT');
    for (const row of built) {
      const pinned = PAIR_MIGRATION_REGISTRY_PATHS.find((entry) => entry.version === row.version);
      if (!pinned || row.sha256 !== pinned.sha256_pin) failed.push('HOLD_PAIR_SHA256_PIN_MISMATCH');
      const blob = spawnSync('git', ['hash-object', row.path], { cwd: root, encoding: 'utf8' });
      if (blob.status !== 0 || blob.stdout.trim() !== pinned?.git_blob_sha1) {
        failed.push('HOLD_PAIR_GIT_BLOB_MISMATCH');
      }
    }
  } catch {
    failed.push('HOLD_PAIR_SOURCE_UNREADABLE');
  }
  return { ok: failed.length === 0, failed_flags: failed };
}

function pairHistoryCount(versions: readonly string[], version: string): number {
  return versions.filter((v) => v === version).length;
}

/** Pair program history must be a contiguous prefix of PAIR_CANONICAL_VERSIONS (no gaps/out-of-order). */
export function pairMigrationPriorHistorySatisfied(
  history_versions: readonly string[],
  version: string,
): boolean {
  const idx = PAIR_CANONICAL_VERSIONS.indexOf(version);
  if (idx < 0) return false;
  if (idx === 0) return true;
  for (let i = 0; i < idx; i++) {
    if (pairHistoryCount(history_versions, PAIR_CANONICAL_VERSIONS[i]) !== 1) {
      return false;
    }
  }
  return true;
}

/** Preview-only ledger version `20261008200000` occurrences in observed history (not total history length). */
export function countPairPreviewLedgerInObservedHistory(history_versions: readonly string[]): number {
  return pairHistoryCount(history_versions, PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION);
}

/** Runtime type check first; then exact match against preview-ledger version occurrences only. */
export function validatePairObservedPreviewLedgerCount(
  reported_count: unknown,
  history_versions: unknown,
): string[] {
  if (typeof reported_count !== 'number' || !Number.isInteger(reported_count) || reported_count < 0) {
    return ['HOLD_PAIR_PREVIEW_LEDGER_COUNT_TYPE'];
  }
  if (!Array.isArray(history_versions)) {
    return ['HOLD_PAIR_OBSERVED_HISTORY_SHAPE'];
  }
  for (const version of history_versions) {
    if (typeof version !== 'string') {
      return ['HOLD_PAIR_OBSERVED_HISTORY_ELEMENT_SHAPE'];
    }
  }
  const expected = countPairPreviewLedgerInObservedHistory(history_versions);
  if (reported_count !== expected) {
    return ['HOLD_PAIR_PREVIEW_LEDGER_COUNT_MISMATCH'];
  }
  return [];
}

function suppliedVerdict(input: PairApplyObservation, version: string): PairObjectVerdict {
  const raw = input.version_object_state?.[version];
  if (raw === 'EXACT' || raw === 'ABSENT' || raw === 'PARTIAL' || raw === 'UNKNOWN') return raw;
  return 'UNKNOWN';
}

export function classifyPair3ObjectVerdict(
  evidence: PairFulfillCatalogEvidence | null | undefined,
): PairObjectVerdict {
  if (!evidence) return 'UNKNOWN';
  if (!isPlainObject(evidence)) return 'UNKNOWN';
  if (validatePairFulfillCatalogEvidenceShape(evidence).length > 0) return 'UNKNOWN';
  const observed = [
    evidence.signature_present,
    evidence.security_definer,
    evidence.search_path_exact,
    evidence.service_role_execute,
    evidence.anon_execute,
    evidence.authenticated_execute,
  ];
  if (observed.some((value) => value !== true && value !== false)) return 'UNKNOWN';
  const md5 = evidence.prosrc_md5;
  if (md5 !== null && typeof md5 === 'string' && !/^[0-9a-f]{32}$/.test(md5)) return 'UNKNOWN';
  const securityExact =
    evidence.signature_present === true &&
    evidence.security_definer === true &&
    evidence.search_path_exact === true &&
    evidence.service_role_execute === true &&
    evidence.anon_execute === false &&
    evidence.authenticated_execute === false;
  if (!securityExact) return 'PARTIAL';
  if (evidence.prosrc_md5 === PAIR_FULFILL_PROSRC_MD5.pair3 || evidence.prosrc_md5 === PAIR_FULFILL_PROSRC_MD5.pair4) {
    return 'EXACT';
  }
  if (evidence.prosrc_md5 !== null && PAIR_FULFILL_ABSENT_PROSRC_MD5.has(evidence.prosrc_md5)) {
    return 'ABSENT';
  }
  return 'PARTIAL';
}

/**
 * Offline mirror of pair_objects.o1 SQL (preflight/postcheck). Used for negative
 * regression without supplying version_object_state into the apply planner.
 */
export type PairFulfillHistoryPrefixCounts = {
  pair1_history_count: number;
  pair3_history_count: number;
  pair4_history_count: number;
};

/** Mirrors o1 EXACT fulfill md5 × Pair1/Pair3/Pair4 history prefix in preflight/postcheck SQL. */
export const PAIR_O1_EXACT_FULFILL_PREFIX_SEMANTIC_FIXTURES = [
  {
    pair1_history_count: 1,
    pair3_history_count: 0,
    pair4_history_count: 0,
    prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair1,
    allowed: true,
  },
  {
    pair1_history_count: 1,
    pair3_history_count: 0,
    pair4_history_count: 0,
    prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair3,
    allowed: false,
  },
  {
    pair1_history_count: 1,
    pair3_history_count: 1,
    pair4_history_count: 0,
    prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair3,
    allowed: true,
  },
  {
    pair1_history_count: 1,
    pair3_history_count: 1,
    pair4_history_count: 0,
    prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair1,
    allowed: false,
  },
  {
    pair1_history_count: 1,
    pair3_history_count: 1,
    pair4_history_count: 1,
    prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair4,
    allowed: true,
  },
  {
    pair1_history_count: 1,
    pair3_history_count: 1,
    pair4_history_count: 1,
    prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair3,
    allowed: false,
  },
  {
    pair1_history_count: 1,
    pair3_history_count: 0,
    pair4_history_count: 1,
    prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair1,
    allowed: false,
  },
  {
    pair1_history_count: 1,
    pair3_history_count: 0,
    pair4_history_count: 1,
    prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair4,
    allowed: true,
  },
  {
    pair1_history_count: 0,
    pair3_history_count: 0,
    pair4_history_count: 0,
    prosrc_md5: PAIR_FULFILL_PROSRC_MD5.pair1,
    allowed: false,
  },
] as const;

export function pairFulfillProsrcAllowedForExactO1(
  prosrc_md5: string | null,
  counts: PairFulfillHistoryPrefixCounts,
): boolean {
  if (prosrc_md5 === null || typeof prosrc_md5 !== 'string' || !/^[0-9a-f]{32}$/.test(prosrc_md5)) {
    return false;
  }
  const c1 = counts.pair1_history_count;
  const c3 = counts.pair3_history_count;
  const c4 = counts.pair4_history_count;
  if (!Number.isInteger(c1) || !Number.isInteger(c3) || !Number.isInteger(c4) || c1 < 0 || c3 < 0 || c4 < 0) {
    return false;
  }
  if (c4 >= 1) return prosrc_md5 === PAIR_FULFILL_PROSRC_MD5.pair4;
  if (c3 >= 1 && c4 === 0) return prosrc_md5 === PAIR_FULFILL_PROSRC_MD5.pair3;
  if (c1 >= 1 && c3 === 0 && c4 === 0) return prosrc_md5 === PAIR_FULFILL_PROSRC_MD5.pair1;
  return false;
}

export type Pair1CatalogEvidence = {
  external_predecessor_history_count: number | null;
  pair1_history_count: number | null;
  pair3_history_count: number | null;
  pair4_history_count: number | null;
  purchase_contexts_present: boolean | null;
  owned_reports_present: boolean | null;
  pair_identity_column_present: boolean | null;
  paid_context_column_present: boolean | null;
  identity_links_present: boolean | null;
  identity_pair_check_present: boolean | null;
  owned_reports_id_owner_unique_present: boolean | null;
  identity_immutable_helper_present: boolean | null;
  identity_links_immutable_trigger_present: boolean | null;
  snapshot_present: boolean | null;
  snapshot_prosrc_md5: string | null;
  snapshot_security_exact: boolean | null;
  purchase_context_snapshot_trigger_exact: boolean | null;
  owned_report_immutable_present: boolean | null;
  owned_report_immutable_prosrc_md5: string | null;
  owned_report_immutable_trigger_exact: boolean | null;
  fulfill_prosrc_md5: string | null;
  fulfill_security_exact: boolean | null;
  pair1_owner_unique_exact: boolean | null;
  pair1_identity_trigger_exact: boolean | null;
  pair1_identity_owner_fk_exact: boolean | null;
};

function pair1CatalogMd5Known(md5: string | null | undefined): boolean {
  return md5 === null || (typeof md5 === 'string' && /^[0-9a-f]{32}$/.test(md5));
}

function pair1P1FootprintAbsent(evidence: Pair1CatalogEvidence): boolean | null {
  const fields = [
    evidence.identity_links_present,
    evidence.identity_immutable_helper_present,
    evidence.identity_pair_check_present,
    evidence.owned_reports_id_owner_unique_present,
    evidence.identity_links_immutable_trigger_present,
  ];
  if (fields.some((value) => !knownBool(value))) return null;
  return fields.every((value) => value === false);
}

function pair1PredecessorDeliveryFingerprintExact(evidence: Pair1CatalogEvidence): boolean | null {
  const boolFields = [
    evidence.purchase_contexts_present,
    evidence.owned_reports_present,
    evidence.pair_identity_column_present,
    evidence.paid_context_column_present,
    evidence.snapshot_present,
    evidence.snapshot_security_exact,
    evidence.purchase_context_snapshot_trigger_exact,
    evidence.owned_report_immutable_present,
    evidence.owned_report_immutable_trigger_exact,
    evidence.fulfill_security_exact,
  ];
  if (boolFields.some((value) => !knownBool(value))) return null;
  if (
    !evidence.purchase_contexts_present ||
    !evidence.owned_reports_present ||
    evidence.pair_identity_column_present ||
    evidence.paid_context_column_present ||
    !evidence.snapshot_present ||
    !evidence.snapshot_security_exact ||
    !evidence.purchase_context_snapshot_trigger_exact ||
    !evidence.owned_report_immutable_present ||
    !evidence.owned_report_immutable_trigger_exact ||
    !evidence.fulfill_security_exact
  ) {
    return false;
  }
  if (!pair1CatalogMd5Known(evidence.snapshot_prosrc_md5)) return null;
  if (!pair1CatalogMd5Known(evidence.owned_report_immutable_prosrc_md5)) return null;
  if (!pair1CatalogMd5Known(evidence.fulfill_prosrc_md5)) return null;
  if (
    evidence.snapshot_prosrc_md5 === null ||
    !PAIR_SNAPSHOT_PREDECESSOR_ABSENT_PROSRC_MD5.has(evidence.snapshot_prosrc_md5)
  ) {
    return false;
  }
  if (
    evidence.owned_report_immutable_prosrc_md5 === null ||
    !PAIR_OWNED_REPORT_IMMUTABLE_PREDECESSOR_MD5.has(evidence.owned_report_immutable_prosrc_md5)
  ) {
    return false;
  }
  if (
    evidence.fulfill_prosrc_md5 === null ||
    !PAIR_PREDECESSOR_FULFILL_ABSENT_MD5.has(evidence.fulfill_prosrc_md5)
  ) {
    return false;
  }
  if (evidence.fulfill_prosrc_md5 === PAIR_FULFILL_PROSRC_MD5.pair1) return false;
  return true;
}

export function classifyPair1CatalogVerdict(
  evidence: Pair1CatalogEvidence | null | undefined,
): PairObjectVerdict {
  if (!evidence) return 'UNKNOWN';
  if (!knownCount(evidence.external_predecessor_history_count)) return 'UNKNOWN';
  if (
    !pair1CatalogMd5Known(evidence.snapshot_prosrc_md5) ||
    !pair1CatalogMd5Known(evidence.owned_report_immutable_prosrc_md5) ||
    !pair1CatalogMd5Known(evidence.fulfill_prosrc_md5)
  ) {
    return 'UNKNOWN';
  }

  const p1FootprintAbsent = pair1P1FootprintAbsent(evidence);
  if (p1FootprintAbsent === null) return 'UNKNOWN';

  const pair1ExactFlags = [
    evidence.pair1_owner_unique_exact,
    evidence.pair1_identity_trigger_exact,
    evidence.pair1_identity_owner_fk_exact,
  ];
  const pair1ExactKnown = pair1ExactFlags.every((value) => knownBool(value));
  const pair1ExactAllTrue = pair1ExactKnown && pair1ExactFlags.every((value) => value === true);

  if (
    evidence.identity_links_present === true &&
    evidence.identity_pair_check_present === true &&
    pair1ExactAllTrue &&
    evidence.snapshot_present === true &&
    evidence.snapshot_security_exact === true &&
    evidence.snapshot_prosrc_md5 !== null &&
    PAIR_PAIR1_SNAPSHOT_EXACT_MD5.has(evidence.snapshot_prosrc_md5) &&
    evidence.fulfill_security_exact === true &&
    knownCount(evidence.pair1_history_count) &&
    knownCount(evidence.pair3_history_count) &&
    knownCount(evidence.pair4_history_count) &&
    pairFulfillProsrcAllowedForExactO1(evidence.fulfill_prosrc_md5, {
      pair1_history_count: evidence.pair1_history_count,
      pair3_history_count: evidence.pair3_history_count,
      pair4_history_count: evidence.pair4_history_count,
    })
  ) {
    return 'EXACT';
  }

  if (p1FootprintAbsent) {
    if (
      evidence.external_predecessor_history_count === 0 &&
      evidence.snapshot_present === false &&
      evidence.purchase_contexts_present === false &&
      evidence.owned_reports_present === false
    ) {
      return 'ABSENT';
    }
    if (evidence.external_predecessor_history_count === 1) {
      const predecessorExact = pair1PredecessorDeliveryFingerprintExact(evidence);
      if (predecessorExact === true) return 'ABSENT';
      if (predecessorExact === null) return 'UNKNOWN';
    }
  }

  return 'PARTIAL';
}

function knownBool(value: boolean | null | undefined): value is boolean {
  return value === true || value === false;
}

function knownCount(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function resolvePair1Verdict(input: PairApplyObservation, supplied: PairObjectVerdict): PairObjectVerdict {
  if (
    !knownBool(input.pair1_owner_unique_exact) ||
    !knownBool(input.pair1_identity_trigger_exact) ||
    !knownBool(input.pair1_identity_owner_fk_exact)
  ) {
    return 'UNKNOWN';
  }
  if (supplied === 'UNKNOWN') return 'UNKNOWN';
  if (
    !input.pair1_owner_unique_exact &&
    !input.pair1_identity_trigger_exact &&
    !input.pair1_identity_owner_fk_exact &&
    supplied === 'ABSENT'
  ) {
    return 'ABSENT';
  }
  if (input.pair1_owner_unique_exact && input.pair1_identity_trigger_exact && input.pair1_identity_owner_fk_exact) {
    return supplied;
  }
  return 'PARTIAL';
}

function resolvePair2Verdict(input: PairApplyObservation, supplied: PairObjectVerdict): PairObjectVerdict {
  if (!knownBool(input.pair2_checkout_fns_exact) || !knownBool(input.pair2_classify_fn_exact)) return 'UNKNOWN';
  if (supplied === 'UNKNOWN') return 'UNKNOWN';
  if (!input.pair2_checkout_fns_exact && !input.pair2_classify_fn_exact && supplied === 'ABSENT') return 'ABSENT';
  if (input.pair2_checkout_fns_exact && input.pair2_classify_fn_exact) return supplied;
  return 'PARTIAL';
}

function resolvePair4Verdict(input: PairApplyObservation, supplied: PairObjectVerdict): PairObjectVerdict {
  const flags = [
    input.consult_threads_present,
    input.consult_messages_present,
    input.consult_send_commits_present,
    input.consult_reserve_security_exact,
    input.pair4_rls_force_all_exact,
    input.pair4_commit_fns_exact,
    input.pair4_ensure_fn_exact,
    input.pair4_backfill_fn_exact,
    input.pair4_messages_thread_fk_exact,
    input.pair4_threads_report_owner_fk_exact,
  ];
  if (flags.some((value) => !knownBool(value))) return 'UNKNOWN';
  if (supplied === 'UNKNOWN') return 'UNKNOWN';
  const present = [
    input.consult_threads_present,
    input.consult_messages_present,
    input.consult_send_commits_present,
  ].filter((value) => value === true).length;
  const contract =
    input.consult_reserve_security_exact === true &&
    input.pair4_rls_force_all_exact === true &&
    input.pair4_commit_fns_exact === true &&
    input.pair4_ensure_fn_exact === true &&
    input.pair4_backfill_fn_exact === true &&
    input.pair4_messages_thread_fk_exact === true &&
    input.pair4_threads_report_owner_fk_exact === true;
  if (
    present === 0 &&
    input.consult_reserve_security_exact === false &&
    input.pair4_rls_force_all_exact === false &&
    input.pair4_commit_fns_exact === false &&
    input.pair4_ensure_fn_exact === false &&
    input.pair4_backfill_fn_exact === false &&
    input.pair4_messages_thread_fk_exact === false &&
    input.pair4_threads_report_owner_fk_exact === false &&
    supplied === 'ABSENT'
  ) {
    return 'ABSENT';
  }
  if (present === 3 && contract) return supplied;
  return 'PARTIAL';
}

function resolvePair5Verdict(input: PairApplyObservation, supplied: PairObjectVerdict): PairObjectVerdict {
  if (!knownCount(input.cascade_fk_exact_count) || !knownCount(input.consult_thread_fk_total_count)) return 'UNKNOWN';
  if (supplied === 'UNKNOWN') return 'UNKNOWN';
  if (input.cascade_fk_exact_count === 1 && input.consult_thread_fk_total_count === 1 && supplied === 'EXACT') {
    return 'EXACT';
  }
  if (input.cascade_fk_exact_count === 0 && input.consult_thread_fk_total_count <= 1 && supplied === 'ABSENT') {
    return 'ABSENT';
  }
  return 'PARTIAL';
}

function pairObjectVerdict(input: PairApplyObservation, version: string): PairObjectVerdict {
  const supplied = suppliedVerdict(input, version);
  if (version === PAIR_CANONICAL_VERSIONS[0]) return resolvePair1Verdict(input, supplied);
  if (version === PAIR_CANONICAL_VERSIONS[1]) return resolvePair2Verdict(input, supplied);
  if (version === PAIR_CANONICAL_VERSIONS[2]) return classifyPair3ObjectVerdict(input.fulfill_catalog);
  if (version === PAIR_CANONICAL_VERSIONS[3]) return resolvePair4Verdict(input, supplied);
  if (version === PAIR_CANONICAL_VERSIONS[4]) return resolvePair5Verdict(input, supplied);
  return supplied;
}

function tokenBool(value: boolean | null | undefined): string {
  if (value === true) return 'true';
  if (value === false) return 'false';
  return 'UNKNOWN';
}

function fulfillMd5Token(catalog: PairFulfillCatalogEvidence | null): string {
  if (!catalog) return 'UNKNOWN';
  if (validatePairFulfillCatalogEvidenceShape(catalog).length > 0) return 'UNKNOWN';
  if (catalog.signature_present === false && (catalog.prosrc_md5 === null || catalog.prosrc_md5 === '')) return 'MISSING';
  if (typeof catalog.prosrc_md5 === 'string' && /^[0-9a-f]{32}$/.test(catalog.prosrc_md5)) return catalog.prosrc_md5;
  return 'UNKNOWN';
}

export function buildPairObservedPreflightIdentityMaterial(
  input: PairApplyObservation,
  verdicts: readonly PairObjectVerdict[],
  ledgerCount: number,
): string {
  const cascade = knownCount(input.cascade_fk_exact_count) ? String(input.cascade_fk_exact_count) : 'UNKNOWN';
  const threadFkTotal = knownCount(input.consult_thread_fk_total_count)
    ? String(input.consult_thread_fk_total_count)
    : 'UNKNOWN';
  return [
    PAIR_P5_PRODUCTION_PROGRAM_ID,
    PAIR_P5_PRODUCTION_PROJECT,
    String(input.external_predecessor_count),
    String(ledgerCount),
    [...input.history_versions].sort().join(','),
    fulfillMd5Token(input.fulfill_catalog),
    ...verdicts,
    tokenBool(input.consult_threads_present),
    tokenBool(input.consult_messages_present),
    tokenBool(input.consult_send_commits_present),
    cascade,
    tokenBool(input.consult_reserve_security_exact),
    threadFkTotal,
    tokenBool(input.pair1_owner_unique_exact),
    tokenBool(input.pair1_identity_trigger_exact),
    tokenBool(input.pair2_checkout_fns_exact),
    tokenBool(input.pair4_rls_force_all_exact),
    tokenBool(input.pair4_commit_fns_exact),
    tokenBool(input.pair1_identity_owner_fk_exact),
    tokenBool(input.pair2_classify_fn_exact),
    tokenBool(input.pair4_ensure_fn_exact),
    tokenBool(input.pair4_backfill_fn_exact),
    tokenBool(input.pair4_messages_thread_fk_exact),
    tokenBool(input.pair4_threads_report_owner_fk_exact),
  ].join('|');
}

export function computePairApplySetFromObservation(input: PairApplyObservation): PairApplyPlan {
  const ledgerCount = pairHistoryCount(input.history_versions, PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION);
  const per_version_plan: PairPerVersionPlanEntry[] = [];
  const verdicts: PairObjectVerdict[] = [];
  let predecessorReady = input.external_predecessor_count === 1;
  for (const entry of PAIR_MIGRATION_REGISTRY_PATHS) {
    const count = pairHistoryCount(input.history_versions, entry.version);
    const verdict = pairObjectVerdict(input, entry.version);
    verdicts.push(verdict);
    let status: PerVersionStatus;
    if (count > 1) status = 'HISTORY_SCHEMA_CONFLICT';
    else if (count === 1 && !pairMigrationPriorHistorySatisfied(input.history_versions, entry.version)) {
      status = 'HISTORY_SCHEMA_CONFLICT';
    } else if (count === 1 && verdict === 'EXACT') status = 'APPLIED_EXACT';
    else if (count === 1 && verdict === 'UNKNOWN') status = 'UNKNOWN';
    else if (count === 1) status = 'HISTORY_SCHEMA_CONFLICT';
    else if (count === 0 && (verdict === 'EXACT' || verdict === 'PARTIAL')) status = 'OBJECT_STATE_PARTIAL';
    else if (count === 0 && verdict === 'UNKNOWN') status = 'UNKNOWN';
    else if (count === 0 && verdict === 'ABSENT' && predecessorReady) status = 'REQUIRED_APPLY';
    else if (!predecessorReady) status = 'BLOCKED_BY_PREDECESSOR';
    else status = 'UNKNOWN';
    per_version_plan.push({ ordinal: entry.ordinal, version: entry.version, status });
    predecessorReady = predecessorReady && (status === 'APPLIED_EXACT' || status === 'REQUIRED_APPLY');
  }
  const already_applied_versions = per_version_plan.filter((r) => r.status === 'APPLIED_EXACT').map((r) => r.version);
  const required_raw = per_version_plan.filter((r) => r.status === 'REQUIRED_APPLY').map((r) => r.version);
  const blocked_versions = per_version_plan.filter((r) => r.status === 'BLOCKED_BY_PREDECESSOR').map((r) => r.version);
  const conflicting_versions = per_version_plan.filter((r) => r.status === 'HISTORY_SCHEMA_CONFLICT').map((r) => r.version);
  const unknown_versions = per_version_plan
    .filter((r) => r.status === 'OBJECT_STATE_PARTIAL' || r.status === 'UNKNOWN')
    .map((r) => r.version);
  const predecessorExact = input.external_predecessor_count === 1;
  const dirty =
    blocked_versions.length + conflicting_versions.length + unknown_versions.length > 0 ||
    ledgerCount > 0 ||
    !predecessorExact;
  const required_apply_versions = dirty ? [] : required_raw;
  const pair_history_object_contract_green =
    predecessorExact &&
    ledgerCount === 0 &&
    !dirty &&
    required_raw.length === 0 &&
    already_applied_versions.length === PAIR_CANONICAL_VERSIONS.length;
  const preflight_identity = createHash('md5')
    .update(buildPairObservedPreflightIdentityMaterial(input, verdicts, ledgerCount), 'utf8')
    .digest('hex');
  const cutover = assessPairP5CutoverCompatibility({
    pair_history_object_contract_green,
  });
  return {
    program_id: PAIR_P5_PRODUCTION_PROGRAM_ID,
    per_version_plan,
    required_apply_versions,
    already_applied_versions,
    blocked_versions,
    conflicting_versions,
    unknown_versions,
    preflight_identity,
    apply_required: required_apply_versions.length > 0,
    stop_required: dirty,
    pair_history_object_contract_green,
    pair_release_safe: false,
    purchase_wave_allowed: false,
    old_app_new_schema: 'UNKNOWN',
    new_app_old_schema: 'UNKNOWN',
    compatibility_classification: cutover.compatibility_classification,
    provisional_rollout_order: cutover.provisional_rollout_order,
    static_old_app_new_schema: cutover.static_old_app_new_schema,
    static_new_app_old_schema_incompatible: !pair_history_object_contract_green,
    runtime_catalog_binding: 'UNWIRED',
    production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND',
  };
}

export type PairApprovalBinding = {
  production_supabase_project: string;
  approved_feature_head: string;
  observed_feature_head: string;
  pair_registry_sha256: string;
  approved_required_apply_versions: readonly string[];
  approved_already_applied_versions: readonly string[];
  approved_preflight_identity: string;
  observed_history_versions: readonly string[];
  observed_external_predecessor_count: number;
  observed_version_object_state: Readonly<Record<string, PairObjectVerdict>>;
  observed_fulfill_catalog: PairFulfillCatalogEvidence | null;
  observed_consult_threads_present: boolean | null;
  observed_consult_messages_present: boolean | null;
  observed_consult_send_commits_present: boolean | null;
  observed_consult_reserve_security_exact: boolean | null;
  observed_cascade_fk_exact_count: number | null;
  observed_consult_thread_fk_total_count: number | null;
  observed_pair1_owner_unique_exact: boolean | null;
  observed_pair1_identity_trigger_exact: boolean | null;
  observed_pair1_identity_owner_fk_exact: boolean | null;
  observed_pair2_checkout_fns_exact: boolean | null;
  observed_pair2_classify_fn_exact: boolean | null;
  observed_pair4_rls_force_all_exact: boolean | null;
  observed_pair4_commit_fns_exact: boolean | null;
  observed_pair4_ensure_fn_exact: boolean | null;
  observed_pair4_backfill_fn_exact: boolean | null;
  observed_pair4_messages_thread_fk_exact: boolean | null;
  observed_pair4_threads_report_owner_fk_exact: boolean | null;
  observed_sql_preflight_identity: string;
  commit_ack_class: 'NOT_STARTED' | 'DEFINITIVE_COMMIT_ACK' | 'COMMIT_ACK_AMBIGUOUS' | 'UNKNOWN';
  /** Untrusted caller claims do not authorize Production apply; TRUSTED requires a separate Human-bound wiring gate. */
  claimed_runtime_catalog_binding?: PairP5RuntimeCatalogBindingState;
  /** Optional SELECT-only preflight/postcheck row snapshot; structure-checked, never auto-trusted. */
  observed_sql_catalog_row?: PairSqlPreflightCatalogObservation | null;
  observed_human_supabase_org?: string | null;
  observed_human_supabase_project?: string | null;
  observed_human_supabase_environment?: string | null;
  observed_ui_identity_exact?: boolean | null;
  observed_sql_postcheck_preflight_identity?: string;
  /** Current Production **app** deployment commit (Vercel/main runtime); independent of Pair feature head. */
  observed_production_app_commit?: string | null;
  runtime_catalog_binding_evidence?: PairRuntimeCatalogBindingEvidence | null;
  /** Captured SQL/CSV observation material; required for production trust elevation. */
  observation_acquisition_bundle?: PairObservationAcquisitionBundle | null;
  /** Explicit Human execution GO only — never set by LOCAL synthetic proof. */
  human_production_migration_apply_authorized?: boolean;
};

export function evaluatePairRuntimeCatalogBinding(
  binding: PairApprovalBinding,
  root = process.cwd(),
): {
  derived_runtime_catalog_binding: PairP5RuntimeCatalogBindingState;
  failed_flags: string[];
  evidence_provenance: PairRuntimeCatalogBindingEvidenceProvenance | null;
} {
  const failed: string[] = [];
  const evidence = binding.runtime_catalog_binding_evidence;
  if (binding.claimed_runtime_catalog_binding === 'TRUSTED_PRODUCTION_BOUND') {
    failed.push('HOLD_PAIR_RUNTIME_CATALOG_CLAIMED_WITHOUT_EVALUATOR');
  }
  if (!evidence) {
    failed.push('HOLD_PAIR_RUNTIME_CATALOG_EVIDENCE_MISSING');
    return { derived_runtime_catalog_binding: 'UNWIRED', failed_flags: failed, evidence_provenance: null };
  }
  if (!PAIR_RUNTIME_CATALOG_BINDING_EVIDENCE_PROVENANCES.includes(evidence.provenance)) {
    failed.push('HOLD_PAIR_RUNTIME_CATALOG_EVIDENCE_PROVENANCE_UNKNOWN');
    return {
      derived_runtime_catalog_binding: 'UNWIRED',
      failed_flags: failed,
      evidence_provenance: null,
    };
  }
  failed.push(...verifyPairObservationAcquisitionBundle(binding.observation_acquisition_bundle, root));
  if (
    typeof binding.observed_sql_postcheck_preflight_identity === 'string' &&
    binding.observation_acquisition_bundle &&
    binding.observed_sql_postcheck_preflight_identity !==
      binding.observation_acquisition_bundle.postcheck_pair_observed_preflight_identity
  ) {
    failed.push('HOLD_PAIR_POSTCHECK_IDENTITY_BINDING_DIVERGE');
  }
  if (evidence.provenance === 'LOCAL_DISPOSABLE_SYNTHETIC') {
    failed.push('HOLD_PAIR_RUNTIME_CATALOG_LOCAL_SYNTHETIC_ONLY');
    return {
      derived_runtime_catalog_binding: 'UNWIRED',
      failed_flags: [...new Set(failed)],
      evidence_provenance: evidence.provenance,
    };
  }
  if (binding.observation_acquisition_bundle?.acquisition_channel === 'PRODUCTION_READ_ONLY_SESSION_SQL') {
    if (!PAIR_PRODUCTION_ISSUED_OBSERVATION_SEALS.has(binding.observation_acquisition_bundle)) {
      failed.push('HOLD_PAIR_PRODUCTION_SESSION_SEAL_NOT_ISSUED_BY_EXECUTOR');
    }
  } else {
    failed.push('HOLD_PAIR_OBSERVATION_ACQUISITION_NOT_PRODUCTION_SESSION_BOUND');
  }
  if (binding.observed_ui_identity_exact !== true) {
    failed.push('HOLD_PAIR_UI_IDENTITY_NOT_EXACT');
  }
  if (
    !evidence.approved_connection_mechanism ||
    !APPROVED_CONNECTION_MECHANISMS.includes(evidence.approved_connection_mechanism)
  ) {
    failed.push('HOLD_PAIR_CONNECTION_MECHANISM_UNAPPROVED');
  }
  if (evidence.ca_pin_identity_marker !== PAIR_CA_PIN_IDENTITY_MARKER) {
    failed.push('HOLD_PAIR_CA_PIN_MISMATCH');
  }
  if (
    typeof binding.observed_production_app_commit !== 'string' ||
    !/^[0-9a-f]{40}$/.test(binding.observed_production_app_commit)
  ) {
    failed.push('HOLD_PAIR_PRODUCTION_APP_COMMIT_SHAPE');
  }
  if (typeof binding.approved_feature_head !== 'string' || !/^[0-9a-f]{40}$/.test(binding.approved_feature_head)) {
    failed.push('HOLD_PAIR_FEATURE_HEAD_MISSING');
  }
  if (binding.observed_feature_head !== binding.approved_feature_head) {
    failed.push('HOLD_PAIR_FEATURE_HEAD_MISMATCH');
  }
  if (
    binding.commit_ack_class === 'COMMIT_ACK_AMBIGUOUS' ||
    binding.commit_ack_class === 'UNKNOWN'
  ) {
    failed.push('HOLD_PAIR_AMBIGUOUS_COMMIT_NO_RETRY');
  }
  if (failed.length > 0) {
    return {
      derived_runtime_catalog_binding: 'UNWIRED',
      failed_flags: [...new Set(failed)],
      evidence_provenance: evidence.provenance,
    };
  }
  return {
    derived_runtime_catalog_binding: 'TRUSTED_PRODUCTION_BOUND',
    failed_flags: [],
    evidence_provenance: evidence.provenance,
  };
}

export type PairProductionAuthorizationAssessment = {
  ok: false;
  production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND';
  runtime_catalog_binding: PairP5RuntimeCatalogBindingState;
  catalog_observation_trust_class: PairSqlCatalogObservationTrustClass;
  catalog_observation_structure_valid: boolean;
  binding_verification_flags: string[];
  cutover_compatibility: PairP5CutoverCompatibilityAssessment;
  identity_consistent: boolean;
  pair_release_safe: false;
  purchase_wave_allowed: false;
};

export function validatePairApplySetDependency(required: readonly string[]): boolean {
  if (required.length === 0) return true;
  for (let i = 0; i < required.length; i++) {
    const idx = PAIR_CANONICAL_VERSIONS.indexOf(required[i]);
    if (idx < 0) return false;
    if (i === 0) continue;
    if (PAIR_CANONICAL_VERSIONS.indexOf(required[i - 1]) !== idx - 1) return false;
  }
  return true;
}

export function assessPairProductionAuthorization(
  binding: unknown,
  root = process.cwd(),
): PairProductionAuthorizationAssessment {
  const validation = validatePairProductionApproval(binding, root);
  const bindingShapeReady = validatePairBindingObservationShape(binding).length === 0;
  const bindingTyped = isPlainObject(binding) ? (binding as PairApprovalBinding) : null;
  const observedPlan = computePairApplySetFromObservation(
    bindingShapeReady && bindingTyped
      ? {
          history_versions: bindingTyped.observed_history_versions,
          external_predecessor_count: bindingTyped.observed_external_predecessor_count,
          version_object_state: bindingTyped.observed_version_object_state,
          fulfill_catalog: bindingTyped.observed_fulfill_catalog,
          consult_threads_present: bindingTyped.observed_consult_threads_present,
          consult_messages_present: bindingTyped.observed_consult_messages_present,
          consult_send_commits_present: bindingTyped.observed_consult_send_commits_present,
          consult_reserve_security_exact: bindingTyped.observed_consult_reserve_security_exact,
          cascade_fk_exact_count: bindingTyped.observed_cascade_fk_exact_count,
          consult_thread_fk_total_count: bindingTyped.observed_consult_thread_fk_total_count,
          pair1_owner_unique_exact: bindingTyped.observed_pair1_owner_unique_exact,
          pair1_identity_trigger_exact: bindingTyped.observed_pair1_identity_trigger_exact,
          pair1_identity_owner_fk_exact: bindingTyped.observed_pair1_identity_owner_fk_exact,
          pair2_checkout_fns_exact: bindingTyped.observed_pair2_checkout_fns_exact,
          pair2_classify_fn_exact: bindingTyped.observed_pair2_classify_fn_exact,
          pair4_rls_force_all_exact: bindingTyped.observed_pair4_rls_force_all_exact,
          pair4_commit_fns_exact: bindingTyped.observed_pair4_commit_fns_exact,
          pair4_ensure_fn_exact: bindingTyped.observed_pair4_ensure_fn_exact,
          pair4_backfill_fn_exact: bindingTyped.observed_pair4_backfill_fn_exact,
          pair4_messages_thread_fk_exact: bindingTyped.observed_pair4_messages_thread_fk_exact,
          pair4_threads_report_owner_fk_exact: bindingTyped.observed_pair4_threads_report_owner_fk_exact,
        }
      : {
          history_versions: [],
          external_predecessor_count: 0,
          version_object_state: Object.fromEntries(PAIR_CANONICAL_VERSIONS.map((v) => [v, 'UNKNOWN' as const])),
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
        },
  );
  const sqlStructure =
    bindingTyped?.observed_sql_catalog_row != null
      ? validatePairSqlPreflightCatalogObservation(bindingTyped.observed_sql_catalog_row)
      : null;
  const runtimeBindingEval =
    bindingTyped !== null ? evaluatePairRuntimeCatalogBinding(bindingTyped, root) : null;
  return {
    ok: false,
    production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND',
    runtime_catalog_binding: runtimeBindingEval?.derived_runtime_catalog_binding ?? 'UNWIRED',
    catalog_observation_trust_class: sqlStructure?.observation_trust_class ?? 'HOLD_INCOMPLETE',
    catalog_observation_structure_valid: sqlStructure?.structure_valid ?? false,
    binding_verification_flags: validation.failed_flags,
    cutover_compatibility: assessPairP5CutoverCompatibility({
      pair_history_object_contract_green: observedPlan.pair_history_object_contract_green,
    }),
    identity_consistent: validation.identity_consistent,
    pair_release_safe: false,
    purchase_wave_allowed: false,
  };
}

export function validatePairProductionApproval(binding: unknown, root = process.cwd()): {
  ok: false;
  identity_consistent: boolean;
  production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND';
  runtime_catalog_binding: PairP5RuntimeCatalogBindingState;
  failed_flags: string[];
  pair_release_safe: false;
  purchase_wave_allowed: false;
} {
  const failed: string[] = [];
  const topLevelFlags = validatePairApprovalBindingTopLevelShape(binding);
  if (topLevelFlags.length > 0) {
    failed.push(...topLevelFlags, 'HOLD_PAIR_RUNTIME_CATALOG_UNBOUND');
    return {
      ok: false,
      identity_consistent: false,
      production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND',
      runtime_catalog_binding: 'UNWIRED',
      failed_flags: [...new Set(failed)],
      pair_release_safe: false,
      purchase_wave_allowed: false,
    };
  }
  const bindingObj = binding as PairApprovalBinding;
  const registry = validatePairMigrationRegistry(root);
  if (!registry.ok) failed.push(...registry.failed_flags);
  if (bindingObj.production_supabase_project !== PAIR_P5_PRODUCTION_PROJECT) {
    failed.push('HOLD_PAIR_PROJECT_MISMATCH');
  }
  failed.push(
    ...validatePairProductionHumanIdentityLabels({
      observed_human_supabase_org: bindingObj.observed_human_supabase_org,
      observed_human_supabase_project: bindingObj.observed_human_supabase_project,
      observed_human_supabase_environment: bindingObj.observed_human_supabase_environment,
      observed_ui_identity_exact: bindingObj.observed_ui_identity_exact,
    }),
  );
  const bindingShapeFlags = validatePairBindingObservationShape(bindingObj);
  failed.push(...bindingShapeFlags);
  const bindingShapeReady = bindingShapeFlags.length === 0;
  if (typeof bindingObj.approved_feature_head === 'string' && !/^[0-9a-f]{40}$/.test(bindingObj.approved_feature_head)) {
    failed.push('HOLD_PAIR_FEATURE_HEAD_MISSING');
  }
  if (
    typeof bindingObj.approved_feature_head === 'string' &&
    typeof bindingObj.observed_feature_head === 'string' &&
    bindingObj.observed_feature_head !== bindingObj.approved_feature_head
  ) {
    failed.push('HOLD_PAIR_FEATURE_HEAD_MISMATCH');
  }
  if (
    typeof bindingObj.commit_ack_class === 'string' &&
    bindingObj.commit_ack_class !== 'NOT_STARTED' &&
    bindingObj.commit_ack_class !== 'DEFINITIVE_COMMIT_ACK'
  ) {
    failed.push('HOLD_PAIR_AMBIGUOUS_COMMIT_NO_RETRY');
  }
  const observedPlan = computePairApplySetFromObservation(
    bindingShapeReady
      ? {
          history_versions: bindingObj.observed_history_versions,
          external_predecessor_count: bindingObj.observed_external_predecessor_count,
          version_object_state: bindingObj.observed_version_object_state,
          fulfill_catalog: bindingObj.observed_fulfill_catalog,
          consult_threads_present: bindingObj.observed_consult_threads_present,
          consult_messages_present: bindingObj.observed_consult_messages_present,
          consult_send_commits_present: bindingObj.observed_consult_send_commits_present,
          consult_reserve_security_exact: bindingObj.observed_consult_reserve_security_exact,
          cascade_fk_exact_count: bindingObj.observed_cascade_fk_exact_count,
          consult_thread_fk_total_count: bindingObj.observed_consult_thread_fk_total_count,
          pair1_owner_unique_exact: bindingObj.observed_pair1_owner_unique_exact,
          pair1_identity_trigger_exact: bindingObj.observed_pair1_identity_trigger_exact,
          pair1_identity_owner_fk_exact: bindingObj.observed_pair1_identity_owner_fk_exact,
          pair2_checkout_fns_exact: bindingObj.observed_pair2_checkout_fns_exact,
          pair2_classify_fn_exact: bindingObj.observed_pair2_classify_fn_exact,
          pair4_rls_force_all_exact: bindingObj.observed_pair4_rls_force_all_exact,
          pair4_commit_fns_exact: bindingObj.observed_pair4_commit_fns_exact,
          pair4_ensure_fn_exact: bindingObj.observed_pair4_ensure_fn_exact,
          pair4_backfill_fn_exact: bindingObj.observed_pair4_backfill_fn_exact,
          pair4_messages_thread_fk_exact: bindingObj.observed_pair4_messages_thread_fk_exact,
          pair4_threads_report_owner_fk_exact: bindingObj.observed_pair4_threads_report_owner_fk_exact,
        }
      : {
          history_versions: [],
          external_predecessor_count: 0,
          version_object_state: Object.fromEntries(PAIR_CANONICAL_VERSIONS.map((v) => [v, 'UNKNOWN' as const])),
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
        },
  );
  if (observedPlan.stop_required) failed.push('HOLD_PAIR_OBSERVATION_HOLD');
  if (bindingObj.approved_preflight_identity !== observedPlan.preflight_identity) {
    failed.push('HOLD_PAIR_STALE_PREFLIGHT');
  }
  if (bindingObj.observed_sql_preflight_identity !== observedPlan.preflight_identity) {
    failed.push('HOLD_PAIR_SQL_IDENTITY_MISMATCH');
  }
  if (!bindingObj.observed_sql_catalog_row) {
    failed.push('HOLD_PAIR_SQL_CATALOG_OBSERVATION_MISSING');
  } else {
    failed.push(
      ...validatePairObservedPreviewLedgerCount(
        bindingObj.observed_sql_catalog_row.pair_observation_preview_ledger_count,
        bindingObj.observed_history_versions,
      ),
    );
    failed.push(
      ...validatePairObservedExternalPredecessorCount(
        bindingObj.observed_sql_catalog_row.pair_observation_external_predecessor_count,
        bindingObj.observed_external_predecessor_count,
      ),
    );
    const sqlValidation = validatePairSqlPreflightCatalogObservation(bindingObj.observed_sql_catalog_row);
    failed.push(...sqlValidation.failed_flags);
    if (sqlValidation.structure_valid) {
      failed.push(...reconcilePairSqlCatalogObservationWithPlan(bindingObj.observed_sql_catalog_row, observedPlan));
    }
    if (isPlainObject(bindingObj.observed_sql_catalog_row)) {
      const identity = bindingObj.observed_sql_catalog_row.pair_observed_preflight_identity;
      if (typeof identity === 'string' && identity !== bindingObj.observed_sql_preflight_identity) {
        failed.push('HOLD_PAIR_SQL_ROW_BINDING_IDENTITY_DIVERGE');
      }
    }
  }
  if (Array.isArray(bindingObj.observed_history_versions)) {
    const historyDup = new Set(bindingObj.observed_history_versions);
    if (historyDup.size !== bindingObj.observed_history_versions.length) {
      failed.push('HOLD_PAIR_OBSERVED_HISTORY_DUPLICATE');
    }
  }
  if (bindingShapeReady) {
    for (const version of PAIR_CANONICAL_VERSIONS) {
      if (!(version in bindingObj.observed_version_object_state)) {
        failed.push('HOLD_PAIR_OBSERVED_OBJECT_STATE_INCOMPLETE');
        break;
      }
    }
    for (const key of Object.keys(bindingObj.observed_version_object_state)) {
      const verdict = bindingObj.observed_version_object_state[key];
      if (verdict !== 'EXACT' && verdict !== 'ABSENT' && verdict !== 'PARTIAL' && verdict !== 'UNKNOWN') {
        failed.push('HOLD_PAIR_OBSERVED_OBJECT_VERDICT_INVALID');
        break;
      }
    }
  }
  if (bindingShapeReady) {
    const appliedCount = bindingObj.approved_already_applied_versions.length;
    const stageCompat = assessPairMigrationStageCompatibility({
      pair_canonical_applied_count: appliedCount,
      external_predecessor_count: bindingObj.observed_external_predecessor_count,
      preview_ledger_history_count: countPairPreviewLedgerInObservedHistory(
        bindingObj.observed_history_versions,
      ),
      fulfill_prosrc_md5: bindingObj.observed_fulfill_catalog?.prosrc_md5 ?? null,
      messages_thread_fk_on_delete:
        bindingObj.observed_pair4_messages_thread_fk_exact === true &&
        appliedCount >= 5
          ? 'CASCADE'
          : appliedCount >= 4
            ? 'RESTRICT'
            : 'UNKNOWN',
    });
    const routeCompat = assessPairOperationalRouteCompatibility(
      {
        history_versions: bindingObj.observed_history_versions,
        external_predecessor_count: bindingObj.observed_external_predecessor_count,
        version_object_state: bindingObj.observed_version_object_state,
        fulfill_catalog: bindingObj.observed_fulfill_catalog,
        consult_threads_present: bindingObj.observed_consult_threads_present,
        consult_messages_present: bindingObj.observed_consult_messages_present,
        consult_send_commits_present: bindingObj.observed_consult_send_commits_present,
        consult_reserve_security_exact: bindingObj.observed_consult_reserve_security_exact,
        cascade_fk_exact_count: bindingObj.observed_cascade_fk_exact_count,
        consult_thread_fk_total_count: bindingObj.observed_consult_thread_fk_total_count,
        pair1_owner_unique_exact: bindingObj.observed_pair1_owner_unique_exact,
        pair1_identity_trigger_exact: bindingObj.observed_pair1_identity_trigger_exact,
        pair1_identity_owner_fk_exact: bindingObj.observed_pair1_identity_owner_fk_exact,
        pair2_checkout_fns_exact: bindingObj.observed_pair2_checkout_fns_exact,
        pair2_classify_fn_exact: bindingObj.observed_pair2_classify_fn_exact,
        pair4_rls_force_all_exact: bindingObj.observed_pair4_rls_force_all_exact,
        pair4_commit_fns_exact: bindingObj.observed_pair4_commit_fns_exact,
        pair4_ensure_fn_exact: bindingObj.observed_pair4_ensure_fn_exact,
        pair4_backfill_fn_exact: bindingObj.observed_pair4_backfill_fn_exact,
        pair4_messages_thread_fk_exact: bindingObj.observed_pair4_messages_thread_fk_exact,
        pair4_threads_report_owner_fk_exact: bindingObj.observed_pair4_threads_report_owner_fk_exact,
      },
      stageCompat,
      observedPlan.pair_history_object_contract_green ? 'POST_COMPLETE' : 'PRE_APPLY',
    );
    if (observedPlan.pair_history_object_contract_green) {
      failed.push(...routeCompat.hold_reasons);
    }
  }
  const runtimeBindingEval = evaluatePairRuntimeCatalogBinding(bindingObj, root);
  failed.push(...runtimeBindingEval.failed_flags);
  const runtime_catalog_binding = runtimeBindingEval.derived_runtime_catalog_binding;
  if (runtime_catalog_binding !== 'TRUSTED_PRODUCTION_BOUND') {
    failed.push('HOLD_PAIR_RUNTIME_CATALOG_UNBOUND');
  }
  if (bindingObj.human_production_migration_apply_authorized !== true) {
    failed.push('HOLD_PAIR_PRODUCTION_APPLY_NOT_HUMAN_AUTHORIZED');
  }
  if (bindingShapeReady) {
    if (
      bindingObj.approved_already_applied_versions.length !== observedPlan.already_applied_versions.length ||
      bindingObj.approved_already_applied_versions.some((version, index) => version !== observedPlan.already_applied_versions[index])
    ) {
      failed.push('HOLD_PAIR_ALREADY_APPLIED_MISMATCH');
    }
    if (
      bindingObj.approved_required_apply_versions.length !== observedPlan.required_apply_versions.length ||
      bindingObj.approved_required_apply_versions.some((version, index) => version !== observedPlan.required_apply_versions[index])
    ) {
      failed.push('HOLD_PAIR_APPLY_SET_CHANGED');
    }
    if (!validatePairApplySetDependency(bindingObj.approved_required_apply_versions)) {
      failed.push('HOLD_PAIR_APPLY_SET_AMBIGUOUS');
    }
    const allNamed = [
      ...bindingObj.approved_required_apply_versions,
      ...bindingObj.approved_already_applied_versions,
    ];
    if (allNamed.includes(PAIR_P5_EXCLUDED_PREVIEW_LEDGER_VERSION)) failed.push('HOLD_PAIR_PREVIEW_LEDGER_INCLUDED');
    for (const version of allNamed) {
      if (!PAIR_CANONICAL_VERSIONS.includes(version)) failed.push('HOLD_PAIR_UNAPPROVED_VERSION');
    }
  }
  let expectedSha = '';
  try {
    expectedSha = computePairRegistrySha256(buildPairMigrationRegistryFromFiles(root));
  } catch {
    failed.push('HOLD_PAIR_SOURCE_UNREADABLE');
  }
  if (
    typeof bindingObj.pair_registry_sha256 === 'string' &&
    (!expectedSha || bindingObj.pair_registry_sha256 !== expectedSha)
  ) {
    failed.push('HOLD_PAIR_REGISTRY_SHA_MISMATCH');
  }
  if (
    typeof bindingObj.approved_preflight_identity !== 'string' ||
    bindingObj.approved_preflight_identity.length !== 32
  ) {
    failed.push('HOLD_PAIR_PREFLIGHT_IDENTITY_MISSING');
  }
  const flags = [...new Set(failed)];
  const identity_consistent = !flags.some((flag) =>
    [
      'HOLD_PAIR_STALE_PREFLIGHT',
      'HOLD_PAIR_SQL_IDENTITY_MISMATCH',
      'HOLD_PAIR_PREFLIGHT_IDENTITY_MISSING',
      'HOLD_PAIR_ALREADY_APPLIED_MISMATCH',
      'HOLD_PAIR_APPLY_SET_CHANGED',
    ].includes(flag),
  );
  return {
    ok: false,
    identity_consistent,
    production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND',
    runtime_catalog_binding,
    failed_flags: flags,
    pair_release_safe: false,
    purchase_wave_allowed: false,
  };
}

export function validatePairVersionApprovedForExecution(
  version: string,
  approvedRequired: readonly string[],
): boolean {
  return PAIR_CANONICAL_VERSIONS.includes(version) && approvedRequired.length === 1 && approvedRequired[0] === version;
}

export type PairLocalSyntheticStepDecision = {
  local_execution_permitted: boolean;
  production_apply_established: false;
  production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND';
  action: 'APPLY_ONE' | 'COMPLETE' | 'STOP';
  version: string | null;
  next_version_eligible: boolean;
  preconditions_consistent: boolean;
  failed_flags: string[];
};

/**
 * LOCAL disposable execution gate. Never establishes Production authorization.
 * Requires a session-sealed acquisition (`LOCAL_DISPOSABLE_SESSION_SQL`) and an
 * explicit synthetic flag that is not `human_production_migration_apply_authorized`.
 */
export function decidePairLocalSyntheticMigrationStep(input: {
  human_local_synthetic_migration_apply_authorized: boolean;
  human_production_migration_apply_authorized?: boolean;
  acquisition_channel: PairObservationAcquisitionChannel;
  approved_preflight_identity: string;
  observed_preflight_identity: string;
  approved_required_apply_versions: readonly string[];
  observed_required_apply_versions: readonly string[];
  commit_ack_class: PairApprovalBinding['commit_ack_class'];
  observation_stop_required: boolean;
  history_gap: boolean;
}): PairLocalSyntheticStepDecision {
  const failed: string[] = [];
  if (input.human_production_migration_apply_authorized === true) {
    failed.push('HOLD_PAIR_LOCAL_PATH_CANNOT_ESTABLISH_PRODUCTION_AUTHORIZATION');
  }
  if (input.human_local_synthetic_migration_apply_authorized !== true) {
    failed.push('HOLD_PAIR_LOCAL_SYNTHETIC_AUTH_MISSING');
  }
  if (input.acquisition_channel !== 'LOCAL_DISPOSABLE_SESSION_SQL') {
    failed.push('HOLD_PAIR_LOCAL_ACQUISITION_NOT_SESSION_BOUND');
  }
  const identityOk = input.approved_preflight_identity === input.observed_preflight_identity;
  const applySetOk = !rejectApplySetChangedAfterApproval(
    input.approved_required_apply_versions,
    input.observed_required_apply_versions,
  );
  if (!identityOk) failed.push('HOLD_PAIR_STALE_PREFLIGHT');
  if (!applySetOk) failed.push('HOLD_PAIR_APPLY_SET_CHANGED');
  if (input.commit_ack_class === 'COMMIT_ACK_AMBIGUOUS' || input.commit_ack_class === 'UNKNOWN') {
    failed.push('HOLD_PAIR_AMBIGUOUS_COMMIT_NO_RETRY');
  }
  if (input.history_gap || input.observation_stop_required) {
    failed.push('HOLD_PAIR_OBSERVATION_HOLD');
  }
  const preconditions_consistent = identityOk && applySetOk;
  const stopped = {
    local_execution_permitted: false as const,
    production_apply_established: false as const,
    production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND' as const,
    action: 'STOP' as const,
    version: null,
    next_version_eligible: false,
    preconditions_consistent,
    failed_flags: [...new Set(failed)],
  };
  if (failed.length > 0) return stopped;
  if (input.observed_required_apply_versions.length === 0) {
    return {
      local_execution_permitted: true,
      production_apply_established: false,
      production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND',
      action: 'COMPLETE',
      version: null,
      next_version_eligible: false,
      preconditions_consistent: true,
      failed_flags: [],
    };
  }
  const version = input.observed_required_apply_versions[0];
  if (!validatePairVersionApprovedForExecution(version, [version])) {
    return {
      ...stopped,
      failed_flags: ['HOLD_PAIR_NEXT_VERSION_INELIGIBLE'],
      preconditions_consistent: true,
    };
  }
  return {
    local_execution_permitted: true,
    production_apply_established: false,
    production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND',
    action: 'APPLY_ONE',
    version,
    next_version_eligible: true,
    preconditions_consistent: true,
    failed_flags: [],
  };
}

/**
 * Global fail-closed default. Library callers without a Human-executor grant cannot open sockets.
 * The Human CLI issues a per-process grant after explicit subcommand authorization (not unconditional).
 */
export const PAIR_PRODUCTION_LIVE_CONNECT_PERMITTED = false as const;

export const PAIR_PRODUCTION_HUMAN_EXECUTOR_MODULE_ID = 'm55_pair_production_human_executor_v1' as const;

/** Accepted read-only observation pin (CLOSED GREEN). Each apply requires fresh observed === approved. */
export const PAIR_P5_ACCEPTED_OBSERVATION_PREFLIGHT_IDENTITY_PIN =
  'e6dbbde0659532802420637ccbb1ca33' as const;

export const PAIR_P5_REVIEW_BASELINE_FEATURE_HEAD_PIN =
  '61f93a36477e228eb5cfa7175aa025464bc8cd2f' as const;

export const PAIR_SELECTED_CUTOVER_SOLUTION = 'VERCEL_PRODUCTION_CUSTOM_RULES_V1' as const;

export const PAIR_VERCEL_CUTOVER_STRIPE_RULE_NAME = 'M55-Pair-P5-Stripe-Hold' as const;
export const PAIR_VERCEL_CUTOVER_CLERK_RULE_NAME = 'M55-Pair-P5-Clerk-Hold' as const;
function pairProductionWebhookUrl(host: string, path: string): string {
  const scheme = ['http', 's'].join('');
  return `${scheme}:${'/'}//${host}${path}`;
}

export const PAIR_PRODUCTION_STRIPE_WEBHOOK_URL = pairProductionWebhookUrl(
  'm55-webv2.vercel.app',
  '/api/stripe/webhook',
);
export const PAIR_PRODUCTION_CLERK_WEBHOOK_URL = pairProductionWebhookUrl(
  'm-55.jp',
  '/api/clerk/webhook',
);

/** Explicit Human-executor session: read-only observation and one-version apply are separately authorized. */
export type PairProductionHumanExecutorLiveConnectSession = {
  readonly executor_session_id: string;
  readonly approved_feature_head: string;
  readonly approved_production_app_commit: typeof PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT;
  readonly authority_material_sha256?: string;
  readonly read_only_observation_authorized: boolean;
  readonly one_version_apply_authorized: boolean;
  readonly initial_read_only_observation?: boolean;
};

const PAIR_PRODUCTION_HUMAN_EXECUTOR_LIVE_CONNECT_SESSIONS =
  new WeakSet<PairProductionHumanExecutorLiveConnectSession>();

export const PAIR_PRODUCTION_TRAFFIC_EVIDENCE_MAX_AGE_MS = 900_000 as const;

export type PairProductionVercelDenyProbeEvidence = {
  readonly request_method: 'POST';
  readonly request_url: string;
  readonly http_status: number;
  readonly response_headers: Readonly<Record<string, string>>;
  readonly response_body_prefix: string;
  readonly executor_session_id: string;
  readonly acquired_at_ms: number;
};

export type PairProductionTrafficProtectionEvidence = {
  readonly mechanism: typeof PAIR_SELECTED_CUTOVER_SOLUTION;
  readonly executor_session_id: string;
  readonly evidence_assembled_at_ms: number;
  readonly stripe_rule_name: typeof PAIR_VERCEL_CUTOVER_STRIPE_RULE_NAME;
  readonly clerk_rule_name: typeof PAIR_VERCEL_CUTOVER_CLERK_RULE_NAME;
  readonly stripe_webhook_url: typeof PAIR_PRODUCTION_STRIPE_WEBHOOK_URL;
  readonly clerk_webhook_url: typeof PAIR_PRODUCTION_CLERK_WEBHOOK_URL;
  readonly stripe_hold_required: boolean;
  readonly clerk_hold_required: boolean;
  readonly stripe_hold_active_attested: boolean;
  readonly clerk_hold_active_attested: boolean;
  readonly stripe_deny_probe: PairProductionVercelDenyProbeEvidence | null;
  readonly clerk_deny_probe: PairProductionVercelDenyProbeEvidence | null;
  readonly stripe_recent_delivery_count_zero_attested: boolean;
  readonly stripe_in_flight_webhook_processing_quiesced_attested: boolean;
  readonly stripe_unprocessed_events_preservation_acknowledged: boolean;
  readonly failed_fulfillment_recovery_hold_acknowledged: boolean;
  readonly clerk_recent_delivery_count_zero_attested: boolean;
  readonly clerk_in_flight_webhook_processing_quiesced_attested: boolean;
  readonly in_flight_checkout_sessions_zero_attested: boolean;
  readonly no_provider_endpoint_disable_attested: boolean;
};

const PAIR_VERSIONS_REQUIRING_STRIPE_VERCEL_HOLD = new Set([
  PAIR_CANONICAL_VERSIONS[2],
  PAIR_CANONICAL_VERSIONS[3],
]);
const PAIR_VERSIONS_REQUIRING_CLERK_VERCEL_HOLD = new Set([
  PAIR_CANONICAL_VERSIONS[3],
  PAIR_CANONICAL_VERSIONS[4],
]);

export function pairProductionTrafficProtectionRequiredForVersion(version: string): {
  stripe_hold_required: boolean;
  clerk_hold_required: boolean;
} {
  return {
    stripe_hold_required: PAIR_VERSIONS_REQUIRING_STRIPE_VERCEL_HOLD.has(version),
    clerk_hold_required: PAIR_VERSIONS_REQUIRING_CLERK_VERCEL_HOLD.has(version),
  };
}

function headerLookup(headers: Readonly<Record<string, string>>, name: string): string | null {
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) return value;
  }
  return null;
}

/** Production Custom Rule deny body: `{"error":{"code":"403","message":"Forbidden","id":"<x-vercel-id>"}}`. */
function pairProductionVercelCustomRuleJsonDenyEnvelope(
  body: string,
  vercelId: string,
): boolean {
  if (body.includes('Missing signature')) return false;
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return false;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
  const top = parsed as Record<string, unknown>;
  if (Object.keys(top).length !== 1 || !Object.prototype.hasOwnProperty.call(top, 'error')) return false;
  const error = top.error;
  if (!error || typeof error !== 'object' || Array.isArray(error)) return false;
  const err = error as Record<string, unknown>;
  const errKeys = Object.keys(err).sort();
  if (errKeys.length !== 3 || errKeys[0] !== 'code' || errKeys[1] !== 'id' || errKeys[2] !== 'message') {
    return false;
  }
  if (err.code !== '403' || err.message !== 'Forbidden') return false;
  if (typeof err.id !== 'string' || !err.id.includes('::') || err.id !== vercelId) return false;
  return true;
}

/** Production Custom Rule deny body: `Forbidden`, optional blank lines, optional repeat `Forbidden`, then `<x-vercel-id>`. */
function pairProductionVercelCustomRulePlaintextDenyEnvelope(
  body: string,
  vercelId: string,
): boolean {
  if (body.includes('Missing signature')) return false;
  const normalized = body.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  if (lines.length < 2) return false;
  const bodyId = lines[lines.length - 1];
  if (typeof bodyId !== 'string' || bodyId !== vercelId || !bodyId.includes('::')) return false;
  const prefix = lines.slice(0, -1);
  if (!prefix.some((line) => line === 'Forbidden')) return false;
  for (const line of prefix) {
    if (line !== '' && line !== 'Forbidden') return false;
  }
  return true;
}

/** Vercel Firewall deny at edge — affirmative firewall/WAF evidence only (no generic 403/404/500 GREEN). */
export function pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(
  probe: PairProductionVercelDenyProbeEvidence,
  expectedUrl: string,
): boolean {
  if (probe.request_method !== 'POST') return false;
  if (probe.request_url !== expectedUrl) return false;
  const contentType = headerLookup(probe.response_headers, 'content-type');
  const jsonMedia =
    typeof contentType === 'string' && contentType.toLowerCase().includes('application/json');
  if (jsonMedia) {
    if (probe.http_status !== 403) return false;
    const vercelId = headerLookup(probe.response_headers, 'x-vercel-id');
    if (typeof vercelId !== 'string' || vercelId.length === 0) return false;
    const mitigated = headerLookup(probe.response_headers, 'x-vercel-mitigated');
    if (typeof mitigated !== 'string' || mitigated.toLowerCase() !== 'deny') return false;
    const poweredBy = headerLookup(probe.response_headers, 'x-powered-by');
    if (typeof poweredBy === 'string' && poweredBy.toLowerCase().includes('next')) return false;
    const matchedPath = headerLookup(probe.response_headers, 'x-matched-path');
    if (typeof matchedPath === 'string' && matchedPath.length > 0) return false;
    const body = probe.response_body_prefix;
    if (body.includes('__NEXT_DATA__') || body.includes('Next.js')) return false;
    if (/<!DOCTYPE html/i.test(body) || /<html[\s>]/i.test(body)) return false;
    return pairProductionVercelCustomRuleJsonDenyEnvelope(body, vercelId);
  }
  const plainMedia =
    typeof contentType === 'string' && contentType.toLowerCase().includes('text/plain');
  if (plainMedia) {
    if (probe.http_status !== 403) return false;
    const vercelId = headerLookup(probe.response_headers, 'x-vercel-id');
    if (typeof vercelId !== 'string' || vercelId.length === 0) return false;
    const mitigated = headerLookup(probe.response_headers, 'x-vercel-mitigated');
    if (typeof mitigated !== 'string' || mitigated.toLowerCase() !== 'deny') return false;
    const poweredBy = headerLookup(probe.response_headers, 'x-powered-by');
    if (typeof poweredBy === 'string' && poweredBy.toLowerCase().includes('next')) return false;
    const matchedPath = headerLookup(probe.response_headers, 'x-matched-path');
    if (typeof matchedPath === 'string' && matchedPath.length > 0) return false;
    const body = probe.response_body_prefix;
    if (body.includes('__NEXT_DATA__') || body.includes('Next.js')) return false;
    if (/^\s*\{/.test(body) && body.includes('"')) return false;
    if (/<!DOCTYPE html/i.test(body) || /<html[\s>]/i.test(body)) return false;
    return pairProductionVercelCustomRulePlaintextDenyEnvelope(body, vercelId);
  }
  if (probe.http_status === 404 || probe.http_status === 500 || probe.http_status === 502) {
    return false;
  }
  if (probe.http_status < 401) return false;
  const vercelId = headerLookup(probe.response_headers, 'x-vercel-id');
  if (typeof vercelId !== 'string' || vercelId.length === 0) return false;
  const poweredBy = headerLookup(probe.response_headers, 'x-powered-by');
  if (typeof poweredBy === 'string' && poweredBy.toLowerCase().includes('next')) return false;
  const matchedPath = headerLookup(probe.response_headers, 'x-matched-path');
  if (typeof matchedPath === 'string' && matchedPath.length > 0) return false;
  const mitigatedBy = headerLookup(probe.response_headers, 'x-vercel-mitigated-by');
  const firewallMitigated =
    typeof mitigatedBy === 'string' && /firewall|waf|custom.rule|edge.rule/i.test(mitigatedBy);
  const vercelError = headerLookup(probe.response_headers, 'x-vercel-error');
  const firewallError =
    typeof vercelError === 'string' &&
    /forbidden|denied|blocked|firewall|waf|custom.rule/i.test(vercelError);
  if (!firewallMitigated && !firewallError) return false;
  const body = probe.response_body_prefix;
  if (body.includes('__NEXT_DATA__') || body.includes('Next.js')) return false;
  if (/^\s*\{/.test(body) && body.includes('"')) return false;
  if (/<!DOCTYPE html/i.test(body) || /<html[\s>]/i.test(body)) return false;
  return true;
}

/** @deprecated Prefer pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny with exact URL. */
export function pairProductionVercelDenyProbeIndicatesEdgeBlock(
  probe: PairProductionVercelDenyProbeEvidence,
): boolean {
  return pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(probe, probe.request_url);
}

export function pairProductionObservationSealTrustIssued(bundle: PairObservationAcquisitionBundle): boolean {
  return PAIR_PRODUCTION_ISSUED_OBSERVATION_SEALS.has(bundle);
}

export const PAIR_PRODUCTION_EVIDENCE_CLASSES = [
  'PRODUCTION_HUMAN_AUTHORITY',
  'LOCAL_SYNTHETIC_PROOF',
] as const;
export type PairProductionEvidenceClass = (typeof PAIR_PRODUCTION_EVIDENCE_CLASSES)[number];

export type PairProductionHumanExecutorAuthorityBinding = {
  readonly authority_material_sha256: string;
  readonly execution_nonce_hash: string;
  readonly executor_session_id: string;
  readonly approved_feature_head: string;
  /** Static review baseline for OLD_APP route compatibility — not live Production deployment SHA. */
  readonly approved_production_app_commit: typeof PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT;
  readonly observed_current_production_deployment_commit: string;
  readonly manifest_preflight_sha256: string;
  readonly manifest_postcheck_sha256: string;
  readonly pair_registry_sha256: string;
  readonly approved_preflight_identity: string;
  readonly approved_required_apply_versions: readonly string[];
  readonly approved_next_version: string | null;
  readonly evidence_class: PairProductionEvidenceClass;
  /** False until signed authority is reconciled against a live sealed observation bundle. */
  readonly observation_evidence_bound: boolean;
};

const signedProductionBindings = new WeakMap<PairProductionHumanExecutorAuthorityBinding, number>();
const PAIR_PRODUCTION_HUMAN_EXECUTOR_AUTHORITY_BINDINGS =
  new WeakSet<PairProductionHumanExecutorAuthorityBinding>();
const PAIR_PRODUCTION_AMBIGUOUS_COMMIT_ACK_NONCES = new Set<string>();

export const PAIR_PRODUCTION_AMBIGUOUS_COMMIT_ACK_SIDECAR_SUFFIX =
  '.m55_pair_ambiguous_commit_ack_v1.json' as const;

export type PairProductionExecutionLatchState =
  | 'COMMIT_ATTEMPT_PENDING'
  | 'COMMIT_ACK_CONFIRMED_UNVERIFIED'
  | 'COMMIT_ACK_STOP';

type PairProductionExecutionLatchRecordV2 = {
  readonly schema_version: 'm55_pair_production_execution_latch_v2';
  readonly production_target_fingerprint: string;
  readonly authority_material_sha256: string;
  readonly execution_nonce_hash: string;
  readonly state: PairProductionExecutionLatchState;
  readonly version: string;
  readonly commit_ack_class?: 'COMMIT_ACK_AMBIGUOUS' | 'UNKNOWN';
  readonly updated_at_ms: number;
};

type PairProductionAmbiguousCommitAckRecordV1 = {
  readonly schema_version: 'm55_pair_production_ambiguous_commit_ack_v1';
  readonly execution_nonce_hash: string;
  readonly latched_at_ms: number;
  readonly commit_ack_class: 'COMMIT_ACK_AMBIGUOUS' | 'UNKNOWN';
  readonly version: string;
};

export function pairProductionAmbiguousCommitAckSidecarPath(authorityJsonPath: string): string {
  return `${authorityJsonPath}${PAIR_PRODUCTION_AMBIGUOUS_COMMIT_ACK_SIDECAR_SUFFIX}`;
}

function parsePairProductionExecutionLatchRecord(
  raw: unknown,
): PairProductionExecutionLatchRecordV2 | { corrupt: true } | null {
  if (!raw || typeof raw !== 'object') return { corrupt: true };
  const o = raw as Record<string, unknown>;
  if (o.schema_version === 'm55_pair_production_execution_latch_v2') {
    if (typeof o.authority_material_sha256 !== 'string' || o.authority_material_sha256.length !== 64) {
      return { corrupt: true };
    }
    if (typeof o.execution_nonce_hash !== 'string' || o.execution_nonce_hash.length < 8) {
      return { corrupt: true };
    }
    const targetFingerprint =
      typeof o.production_target_fingerprint === 'string' &&
      o.production_target_fingerprint.length === 64
        ? o.production_target_fingerprint
        : pairProductionExecutionTargetFingerprint();
    if (
      o.state !== 'COMMIT_ATTEMPT_PENDING' &&
      o.state !== 'COMMIT_ACK_STOP' &&
      o.state !== 'COMMIT_ACK_CONFIRMED_UNVERIFIED'
    ) {
      return { corrupt: true };
    }
    if (typeof o.version !== 'string') {
      return { corrupt: true };
    }
    if (typeof o.updated_at_ms !== 'number' || !Number.isFinite(o.updated_at_ms)) {
      return { corrupt: true };
    }
    return {
      schema_version: 'm55_pair_production_execution_latch_v2',
      production_target_fingerprint: targetFingerprint,
      authority_material_sha256: o.authority_material_sha256,
      execution_nonce_hash: o.execution_nonce_hash,
      state: o.state,
      version: o.version,
      commit_ack_class:
        o.commit_ack_class === 'COMMIT_ACK_AMBIGUOUS' || o.commit_ack_class === 'UNKNOWN'
          ? o.commit_ack_class
          : undefined,
      updated_at_ms: o.updated_at_ms,
    };
  }
  if (o.schema_version === 'm55_pair_production_ambiguous_commit_ack_v1') {
    if (typeof o.execution_nonce_hash !== 'string' || o.execution_nonce_hash.length < 8) {
      return { corrupt: true };
    }
    if (o.commit_ack_class !== 'COMMIT_ACK_AMBIGUOUS' && o.commit_ack_class !== 'UNKNOWN') {
      return { corrupt: true };
    }
    const v1 = o as PairProductionAmbiguousCommitAckRecordV1;
    return {
      schema_version: 'm55_pair_production_execution_latch_v2',
      production_target_fingerprint: pairProductionExecutionTargetFingerprint(),
      authority_material_sha256: '0'.repeat(64),
      execution_nonce_hash: v1.execution_nonce_hash,
      state: 'COMMIT_ACK_STOP',
      version: v1.version,
      commit_ack_class: v1.commit_ack_class,
      updated_at_ms: v1.latched_at_ms,
    };
  }
  return { corrupt: true };
}

type PairProductionExecutionLatchRead =
  | { status: 'absent' }
  | { status: 'corrupt' }
  | { status: 'ok'; record: PairProductionExecutionLatchRecordV2 };

function readPairProductionExecutionLatchAtPath(latchPath: string): PairProductionExecutionLatchRead {
  if (!existsSync(latchPath)) {
    return { status: 'absent' };
  }
  let raw: string;
  try {
    raw = readFileSync(latchPath, 'utf8');
  } catch {
    return { status: 'corrupt' };
  }
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw) as unknown;
  } catch {
    return { status: 'corrupt' };
  }
  const parsed = parsePairProductionExecutionLatchRecord(parsedJson);
  if (parsed === null) return { status: 'absent' };
  if ('corrupt' in parsed) return { status: 'corrupt' };
  return { status: 'ok', record: parsed };
}

function readPairProductionExecutionLatch(input: {
  latch_root: string;
  authority_json_path?: string | null;
}): PairProductionExecutionLatchRead {
  const fixed = readPairProductionExecutionLatchAtPath(
    pairProductionFixedExecutionLatchPath(input.latch_root),
  );
  if (fixed.status !== 'absent') return fixed;
  if (!input.authority_json_path) return { status: 'absent' };
  return readPairProductionExecutionLatchAtPath(
    pairProductionAmbiguousCommitAckSidecarPath(input.authority_json_path),
  );
}

function persistPairProductionExecutionLatchRecord(input: {
  latch_root: string;
  record: PairProductionExecutionLatchRecordV2;
}): void {
  const target = pairProductionFixedExecutionLatchPath(input.latch_root);
  mkdirSync(join(input.latch_root, '.m55'), { recursive: true, mode: 0o700 });
  const tmp = `${target}.tmp.${process.pid}`;
  writeFileSync(tmp, JSON.stringify(input.record), { encoding: 'utf8', mode: 0o600 });
  renameSync(tmp, target);
}

function executionLatchAppliesToProductionTarget(record: PairProductionExecutionLatchRecordV2): boolean {
  return record.production_target_fingerprint === pairProductionExecutionTargetFingerprint();
}

export function pairProductionExecutionLatchBlocksCommand(input: {
  latch_root?: string;
  execution_nonce_hash: string;
  authority_material_sha256: string;
  authority_json_path?: string | null;
  command: 'READ_ONLY' | 'APPLY_ONE';
  human_execution_recovery_approved?: boolean;
}): { blocked: boolean; failed_flags: string[] } {
  const latchRoot = input.latch_root ?? process.cwd();
  if (PAIR_PRODUCTION_AMBIGUOUS_COMMIT_ACK_NONCES.has(input.execution_nonce_hash)) {
    return { blocked: true, failed_flags: ['HOLD_PAIR_AMBIGUOUS_COMMIT_NO_RETRY'] };
  }
  const read = readPairProductionExecutionLatch({
    latch_root: latchRoot,
    authority_json_path: input.authority_json_path,
  });
  if (read.status === 'absent') return { blocked: false, failed_flags: [] };
  if (read.status === 'corrupt') {
    return { blocked: true, failed_flags: ['HOLD_PAIR_EXECUTION_LATCH_CORRUPT'] };
  }
  if (!executionLatchAppliesToProductionTarget(read.record)) {
    return { blocked: false, failed_flags: [] };
  }
  if (input.command === 'APPLY_ONE') {
    if (read.record.state === 'COMMIT_ATTEMPT_PENDING') {
      return { blocked: true, failed_flags: ['HOLD_PAIR_COMMIT_ATTEMPT_PENDING_NO_RETRY'] };
    }
    if (read.record.state === 'COMMIT_ACK_CONFIRMED_UNVERIFIED') {
      return { blocked: true, failed_flags: ['HOLD_PAIR_COMMIT_UNVERIFIED_NO_APPLY'] };
    }
    if (read.record.state === 'COMMIT_ACK_STOP') {
      return { blocked: true, failed_flags: ['HOLD_PAIR_AMBIGUOUS_COMMIT_NO_RETRY'] };
    }
  }
  if (
    input.command === 'READ_ONLY' &&
    input.human_execution_recovery_approved === true &&
    (read.record.state === 'COMMIT_ACK_STOP' ||
      read.record.state === 'COMMIT_ACK_CONFIRMED_UNVERIFIED' ||
      read.record.state === 'COMMIT_ATTEMPT_PENDING')
  ) {
    return { blocked: false, failed_flags: [] };
  }
  if (input.command === 'READ_ONLY' && read.record.state === 'COMMIT_ATTEMPT_PENDING') {
    return { blocked: true, failed_flags: ['HOLD_PAIR_COMMIT_ATTEMPT_PENDING_NO_RETRY'] };
  }
  if (input.command === 'READ_ONLY' && read.record.state === 'COMMIT_ACK_STOP') {
    return { blocked: true, failed_flags: ['HOLD_PAIR_AMBIGUOUS_COMMIT_NO_RETRY'] };
  }
  if (input.command === 'READ_ONLY' && read.record.state === 'COMMIT_ACK_CONFIRMED_UNVERIFIED') {
    return { blocked: true, failed_flags: ['HOLD_PAIR_COMMIT_UNVERIFIED_RECONCILE_REQUIRED'] };
  }
  return { blocked: false, failed_flags: [] };
}

export function recordPairProductionCommitAttemptPending(input: {
  latch_root: string;
  authority_material_sha256: string;
  execution_nonce_hash: string;
  version: string;
  updated_at_ms: number;
}): void {
  const record: PairProductionExecutionLatchRecordV2 = {
    schema_version: 'm55_pair_production_execution_latch_v2',
    production_target_fingerprint: pairProductionExecutionTargetFingerprint(),
    authority_material_sha256: input.authority_material_sha256,
    execution_nonce_hash: input.execution_nonce_hash,
    state: 'COMMIT_ATTEMPT_PENDING',
    version: input.version,
    updated_at_ms: input.updated_at_ms,
  };
  persistPairProductionExecutionLatchRecord({ latch_root: input.latch_root, record });
}

export function recordPairProductionCommitAckConfirmedUnverified(input: {
  latch_root: string;
  authority_material_sha256: string;
  execution_nonce_hash: string;
  version: string;
  updated_at_ms: number;
}): void {
  const record: PairProductionExecutionLatchRecordV2 = {
    schema_version: 'm55_pair_production_execution_latch_v2',
    production_target_fingerprint: pairProductionExecutionTargetFingerprint(),
    authority_material_sha256: input.authority_material_sha256,
    execution_nonce_hash: input.execution_nonce_hash,
    state: 'COMMIT_ACK_CONFIRMED_UNVERIFIED',
    version: input.version,
    updated_at_ms: input.updated_at_ms,
  };
  persistPairProductionExecutionLatchRecord({ latch_root: input.latch_root, record });
}

export function releasePairProductionExecutionLatchAfterHumanReconciliation(input: {
  latch_root: string;
  human_execution_recovery_approved: boolean;
  human_execution_latch_release_approved: boolean;
  new_authority: ProductionDeploymentMigrationAuthority;
  reconciliation: PairProductionExecutionLatchReconciliationEvidence;
  authority_validation: AuthorityValidationResult;
  release_at_ms: number;
  authority_json_path?: string | null;
  reconciliation_max_age_ms?: number;
}): { ok: true } | { ok: false; failed_flags: string[] } {
  const failed: string[] = [];
  const maxReconcileAge = input.reconciliation_max_age_ms ?? PAIR_PRODUCTION_TRAFFIC_EVIDENCE_MAX_AGE_MS;
  if (input.human_execution_recovery_approved !== true) {
    failed.push('HOLD_PAIR_EXECUTION_RECOVERY_NOT_APPROVED');
  }
  if (input.human_execution_latch_release_approved !== true) {
    failed.push('HOLD_PAIR_EXECUTION_LATCH_RELEASE_NOT_APPROVED');
  }
  if (!Number.isFinite(input.release_at_ms)) {
    failed.push('HOLD_PAIR_EXECUTION_LATCH_RELEASE_WALL_CLOCK_INVALID');
  }
  const authority = input.new_authority;
  const materialSha = computeProductionDeploymentAuthorityMaterialSha256(authority);
  if (!input.authority_validation.ready) {
    failed.push(...input.authority_validation.failed_flags);
    failed.push('HOLD_PAIR_EXECUTION_LATCH_RELEASE_NEW_AUTHORITY_INVALID');
  }
  if (authority.execution_nonce_hash.length < 16) {
    failed.push('HOLD_PAIR_EXECUTION_LATCH_RELEASE_NEW_NONCE_MISSING');
  }
  const reconciliation = input.reconciliation;
  if (!/^[0-9a-f]{32}$/.test(reconciliation.reconciliation_read_only_preflight_identity)) {
    failed.push('HOLD_PAIR_EXECUTION_LATCH_RECONCILE_PREFLIGHT_SHAPE');
  }
  if (
    reconciliation.reconciliation_read_only_preflight_identity !==
    authority.approved_preflight_identity
  ) {
    failed.push('HOLD_PAIR_EXECUTION_LATCH_RECONCILE_PREFLIGHT_MISMATCH');
  }
  if (!Number.isFinite(reconciliation.reconciliation_observed_at_ms)) {
    failed.push('HOLD_PAIR_EXECUTION_LATCH_RECONCILE_OBSERVED_AT_INVALID');
  } else if (reconciliation.reconciliation_observed_at_ms > input.release_at_ms) {
    failed.push('HOLD_PAIR_EXECUTION_LATCH_RECONCILE_OBSERVED_AT_FUTURE');
  } else if (input.release_at_ms - reconciliation.reconciliation_observed_at_ms > maxReconcileAge) {
    failed.push('HOLD_PAIR_EXECUTION_LATCH_RECONCILE_OBSERVED_AT_STALE');
  }
  if (!latchDispositionMatchesState(reconciliation.commit_disposition, reconciliation.reconciled_latch_state)) {
    failed.push('HOLD_PAIR_EXECUTION_LATCH_RECONCILE_DISPOSITION_STATE_MISMATCH');
  }
  const read = readPairProductionExecutionLatch({
    latch_root: input.latch_root,
    authority_json_path: input.authority_json_path,
  });
  if (read.status === 'absent') {
    failed.push('HOLD_PAIR_EXECUTION_LATCH_RELEASE_NOTHING_TO_RELEASE');
  } else if (read.status === 'corrupt') {
    failed.push('HOLD_PAIR_EXECUTION_LATCH_CORRUPT');
  } else if (!executionLatchAppliesToProductionTarget(read.record)) {
    failed.push('HOLD_PAIR_EXECUTION_LATCH_RELEASE_TARGET_MISMATCH');
  } else {
    const record = read.record;
    if (record.version !== reconciliation.reconciled_latch_version) {
      failed.push('HOLD_PAIR_EXECUTION_LATCH_RECONCILE_VERSION_MISMATCH');
    }
    if (record.state !== reconciliation.reconciled_latch_state) {
      failed.push('HOLD_PAIR_EXECUTION_LATCH_RECONCILE_STATE_MISMATCH');
    }
    if (record.authority_material_sha256 !== reconciliation.reconciled_latch_authority_material_sha256) {
      failed.push('HOLD_PAIR_EXECUTION_LATCH_RECONCILE_MATERIAL_MISMATCH');
    }
    if (record.execution_nonce_hash !== reconciliation.reconciled_latch_execution_nonce_hash) {
      failed.push('HOLD_PAIR_EXECUTION_LATCH_RECONCILE_NONCE_MISMATCH');
    }
    if (record.execution_nonce_hash === authority.execution_nonce_hash) {
      failed.push('HOLD_PAIR_EXECUTION_LATCH_RELEASE_REQUIRES_NEW_AUTHORITY_NONCE');
    }
  }
  if (failed.length > 0) return { ok: false, failed_flags: [...new Set(failed)] };
  if (read.status !== 'ok') {
    return { ok: false, failed_flags: ['HOLD_PAIR_EXECUTION_LATCH_RELEASE_NOTHING_TO_RELEASE'] };
  }
  // Unresolved commit recovery: latch release stays fail-closed (no alternate clear path).
  void materialSha;
  failed.push('HOLD_PAIR_EXECUTION_LATCH_RECONCILE_RELEASE_FAIL_CLOSED');
  return { ok: false, failed_flags: [...new Set(failed)] };
}

export function clearPairProductionExecutionLatch(input: {
  latch_root: string;
  execution_nonce_hash: string;
  authority_json_path?: string | null;
}): void {
  try {
    unlinkSync(pairProductionFixedExecutionLatchPath(input.latch_root));
  } catch {
    /* absent latch is cleared */
  }
  if (input.authority_json_path) {
    try {
      unlinkSync(pairProductionAmbiguousCommitAckSidecarPath(input.authority_json_path));
    } catch {
      /* ignore legacy sidecar */
    }
  }
  PAIR_PRODUCTION_AMBIGUOUS_COMMIT_ACK_NONCES.delete(input.execution_nonce_hash);
}

export function computeProductionDeploymentAuthorityMaterialSha256(
  authority: ProductionDeploymentMigrationAuthority,
): string {
  return createHash('sha256').update(JSON.stringify(authority)).digest('hex');
}

export function pairProductionHumanCommitAckClassFromTransport(
  responseClass: CommitResponseClass,
): 'NOT_STARTED' | 'DEFINITIVE_COMMIT_ACK' | 'COMMIT_ACK_AMBIGUOUS' | 'UNKNOWN' {
  switch (responseClass) {
    case 'DEFINITIVE_COMMIT_ACK':
      return 'DEFINITIVE_COMMIT_ACK';
    case 'ACK_UNCERTAIN_OR_MISSING':
      return 'COMMIT_ACK_AMBIGUOUS';
    case 'DEFINITIVE_TRANSACTION_REJECTION':
      return 'NOT_STARTED';
    default:
      return 'UNKNOWN';
  }
}

export function pairProductionAmbiguousCommitAckBlocksExecutor(
  executionNonceHash: string,
  authorityJsonPath?: string | null,
  authorityMaterialSha256 = '0'.repeat(64),
  latchRoot = process.cwd(),
): boolean {
  return pairProductionExecutionLatchBlocksCommand({
    latch_root: latchRoot,
    execution_nonce_hash: executionNonceHash,
    authority_material_sha256: authorityMaterialSha256,
    authority_json_path: authorityJsonPath,
    command: 'APPLY_ONE',
  }).blocked;
}

export function latchPairProductionAmbiguousCommitAck(input: {
  execution_nonce_hash: string;
  version: string;
  commit_ack_class: 'COMMIT_ACK_AMBIGUOUS' | 'UNKNOWN';
  latch_root?: string;
  authority_json_path?: string | null;
  authority_material_sha256?: string;
  latched_at_ms?: number;
}): void {
  if (input.commit_ack_class === 'COMMIT_ACK_AMBIGUOUS' || input.commit_ack_class === 'UNKNOWN') {
    PAIR_PRODUCTION_AMBIGUOUS_COMMIT_ACK_NONCES.add(input.execution_nonce_hash);
    const record: PairProductionExecutionLatchRecordV2 = {
      schema_version: 'm55_pair_production_execution_latch_v2',
      production_target_fingerprint: pairProductionExecutionTargetFingerprint(),
      authority_material_sha256: input.authority_material_sha256 ?? '0'.repeat(64),
      execution_nonce_hash: input.execution_nonce_hash,
      state: 'COMMIT_ACK_STOP',
      version: input.version,
      commit_ack_class: input.commit_ack_class,
      updated_at_ms: input.latched_at_ms ?? Date.now(),
    };
    persistPairProductionExecutionLatchRecord({
      latch_root: input.latch_root ?? process.cwd(),
      record,
    });
  }
}

export function pairProductionHumanExecutorAuthorityBindingActive(
  binding: PairProductionHumanExecutorAuthorityBinding | null | undefined,
): boolean {
  return binding !== null && binding !== undefined && PAIR_PRODUCTION_HUMAN_EXECUTOR_AUTHORITY_BINDINGS.has(binding);
}

/**
 * Pre-seal gate: pins Human authority material to the executor session without
 * treating unsigned authority fields as live Production observation evidence.
 */
export function issuePairProductionHumanExecutorAuthorityGate(input: {
  authority: ProductionDeploymentMigrationAuthority;
  executor_session_id: string;
  observed_feature_head: string;
  observed_current_production_deployment_commit: string;
  authority_json_path?: string | null;
  human_execution_recovery_approved?: boolean;
  root?: string;
}): { ok: true; binding: PairProductionHumanExecutorAuthorityBinding } | { ok: false; failed_flags: string[] } {
  const failed: string[] = [];
  const authority = input.authority;
  const materialSha = computeProductionDeploymentAuthorityMaterialSha256(authority);
  const latch = pairProductionExecutionLatchBlocksCommand({
    latch_root: input.root ?? process.cwd(),
    execution_nonce_hash: authority.execution_nonce_hash,
    authority_material_sha256: materialSha,
    authority_json_path: input.authority_json_path,
    command: 'READ_ONLY',
    human_execution_recovery_approved: input.human_execution_recovery_approved,
  });
  if (latch.blocked) failed.push(...latch.failed_flags);
  if (authority.approved_feature_head !== input.observed_feature_head) {
    failed.push('HOLD_PAIR_FEATURE_HEAD_MISMATCH');
  }
  if (
    authority.current_production_deployment_commit !==
    input.observed_current_production_deployment_commit
  ) {
    failed.push('HOLD_PRODUCTION_DEPLOYMENT_COMMIT_MISMATCH');
  }
  if (authority.ca_pin_identity_or_exact_human_match_marker !== PAIR_CA_PIN_IDENTITY_MARKER) {
    failed.push('HOLD_PAIR_CA_PIN_MISMATCH');
  }
  if (failed.length > 0) return { ok: false, failed_flags: [...new Set(failed)] };
  const binding: PairProductionHumanExecutorAuthorityBinding = Object.freeze({
    authority_material_sha256: computeProductionDeploymentAuthorityMaterialSha256(authority),
    execution_nonce_hash: authority.execution_nonce_hash,
    executor_session_id: input.executor_session_id,
    approved_feature_head: authority.approved_feature_head,
    approved_production_app_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
    observed_current_production_deployment_commit: input.observed_current_production_deployment_commit,
    manifest_preflight_sha256: '0'.repeat(64),
    manifest_postcheck_sha256: '0'.repeat(64),
    pair_registry_sha256: '0'.repeat(64),
    approved_preflight_identity: authority.approved_preflight_identity,
    approved_required_apply_versions: Object.freeze([...authority.approved_required_apply_versions]),
    approved_next_version: authority.approved_required_apply_versions[0] ?? null,
    evidence_class: 'PRODUCTION_HUMAN_AUTHORITY',
    observation_evidence_bound: false,
  });
  PAIR_PRODUCTION_HUMAN_EXECUTOR_AUTHORITY_BINDINGS.add(binding);
  const signedExpiry = pairProductionVerifiedAuthorityExpiry(authority);
  if (signedExpiry !== undefined) signedProductionBindings.set(binding, signedExpiry);
  return { ok: true, binding };
}

export function issuePairProductionHumanExecutorAuthorityBinding(input: {
  authority: ProductionDeploymentMigrationAuthority;
  executor_session_id: string;
  observed_feature_head: string;
  observed_main_commit: string;
  observed_current_production_deployment_commit: string;
  observed_registry_sha256: string;
  observed_pair_preflight_identity: string;
  observed_schema_identity: string;
  observed_required_apply_versions: readonly string[];
  manifest_preflight_sha256: string;
  manifest_postcheck_sha256: string;
  now: Date;
  evidence_class: PairProductionEvidenceClass;
  operation: 'READ_ONLY' | 'APPLY_ONE';
  exact_apply_version?: string | null;
  authority_json_path?: string | null;
  human_execution_recovery_approved?: boolean;
  root?: string;
}): { ok: true; binding: PairProductionHumanExecutorAuthorityBinding } | { ok: false; failed_flags: string[] } {
  const failed: string[] = [];
  if (input.evidence_class === 'LOCAL_SYNTHETIC_PROOF') {
    const binding: PairProductionHumanExecutorAuthorityBinding = Object.freeze({
      authority_material_sha256: '0'.repeat(64),
      execution_nonce_hash: 'synthetic-local-proof',
      executor_session_id: input.executor_session_id,
      approved_feature_head: input.observed_feature_head,
      approved_production_app_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
      observed_current_production_deployment_commit: 'SYNTHETIC_LOCAL_PROOF',
      manifest_preflight_sha256: input.manifest_preflight_sha256,
      manifest_postcheck_sha256: input.manifest_postcheck_sha256,
      pair_registry_sha256: input.observed_registry_sha256,
      approved_preflight_identity: input.observed_pair_preflight_identity,
      approved_required_apply_versions: [...input.observed_required_apply_versions],
      approved_next_version: input.observed_required_apply_versions[0] ?? null,
      evidence_class: 'LOCAL_SYNTHETIC_PROOF',
      observation_evidence_bound: true,
    });
    PAIR_PRODUCTION_HUMAN_EXECUTOR_AUTHORITY_BINDINGS.add(binding);
    return { ok: true, binding };
  }

  const authority = input.authority;
  const materialSha = computeProductionDeploymentAuthorityMaterialSha256(authority);
  const bindingRoot = input.root ?? process.cwd();
  const latch = pairProductionExecutionLatchBlocksCommand({
    latch_root: bindingRoot,
    execution_nonce_hash: authority.execution_nonce_hash,
    authority_material_sha256: materialSha,
    authority_json_path: input.authority_json_path,
    command: input.operation === 'APPLY_ONE' ? 'APPLY_ONE' : 'READ_ONLY',
    human_execution_recovery_approved: input.human_execution_recovery_approved,
  });
  if (latch.blocked) failed.push(...latch.failed_flags);
  const observedCurrentDeployment = input.observed_current_production_deployment_commit;
  const validation = validateProductionDeploymentMigrationAuthority(authority, {
    now: input.now,
    root: bindingRoot,
    observedFeatureHead: input.observed_feature_head,
    observedRegistrySha256: input.observed_registry_sha256,
    observedPreflightIdentity: input.observed_pair_preflight_identity,
    observedRequiredApplyVersions: [...input.observed_required_apply_versions],
    observedProductionDeploymentCommit: observedCurrentDeployment,
    observedSchemaIdentity: input.observed_schema_identity,
    observedMainCommit: input.observed_main_commit,
  });
  if (!validation.ready) failed.push(...validation.failed_flags);
  if (authority.approved_feature_head !== input.observed_feature_head) {
    failed.push('HOLD_PAIR_FEATURE_HEAD_MISMATCH');
  }
  if (authority.current_production_deployment_commit !== observedCurrentDeployment) {
    failed.push('HOLD_PRODUCTION_DEPLOYMENT_COMMIT_MISMATCH');
  }
  if (authority.approved_preflight_identity !== input.observed_pair_preflight_identity) {
    failed.push('HOLD_PAIR_AUTHORITY_PREFLIGHT_IDENTITY_MISMATCH');
  }
  if (
    rejectApplySetChangedAfterApproval(
      authority.approved_required_apply_versions,
      input.observed_required_apply_versions,
    )
  ) {
    failed.push('HOLD_PAIR_APPLY_SET_CHANGED');
  }
  if (authority.ca_pin_identity_or_exact_human_match_marker !== PAIR_CA_PIN_IDENTITY_MARKER) {
    failed.push('HOLD_PAIR_CA_PIN_MISMATCH');
  }
  const registrySha = computeAuthorityRegistrySha256ForBinding(authority, bindingRoot);
  if (registrySha !== input.observed_registry_sha256) {
    failed.push('HOLD_PAIR_REGISTRY_SHA_MISMATCH');
  }
  const manifest = buildPairProductionObservationSqlManifest(bindingRoot);
  if (
    manifest.preflight.sha256 !== input.manifest_preflight_sha256 ||
    manifest.postcheck.sha256 !== input.manifest_postcheck_sha256
  ) {
    failed.push('HOLD_PAIR_OBSERVATION_SQL_MANIFEST_MISMATCH');
  }
  const approvedNext = authority.approved_required_apply_versions[0] ?? null;
  if (input.operation === 'APPLY_ONE') {
    if (!approvedNext || !input.exact_apply_version) {
      failed.push('HOLD_PAIR_AUTHORITY_NEXT_VERSION_MISSING');
    } else if (approvedNext !== input.exact_apply_version) {
      failed.push('HOLD_PAIR_AUTHORITY_NEXT_VERSION_MISMATCH');
    }
  }
  if (failed.length > 0) return { ok: false, failed_flags: [...new Set(failed)] };
  const binding: PairProductionHumanExecutorAuthorityBinding = Object.freeze({
    authority_material_sha256: computeProductionDeploymentAuthorityMaterialSha256(authority),
    execution_nonce_hash: authority.execution_nonce_hash,
    executor_session_id: input.executor_session_id,
    approved_feature_head: authority.approved_feature_head,
    approved_production_app_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
    observed_current_production_deployment_commit: observedCurrentDeployment,
    manifest_preflight_sha256: input.manifest_preflight_sha256,
    manifest_postcheck_sha256: input.manifest_postcheck_sha256,
    pair_registry_sha256: input.observed_registry_sha256,
    approved_preflight_identity: authority.approved_preflight_identity,
    approved_required_apply_versions: Object.freeze([...authority.approved_required_apply_versions]),
    approved_next_version: approvedNext,
    evidence_class: 'PRODUCTION_HUMAN_AUTHORITY',
    observation_evidence_bound: true,
  });
  PAIR_PRODUCTION_HUMAN_EXECUTOR_AUTHORITY_BINDINGS.add(binding);
  const signedExpiry = pairProductionVerifiedAuthorityExpiry(authority);
  if (signedExpiry !== undefined) signedProductionBindings.set(binding, signedExpiry);
  return { ok: true, binding };
}

export function parsePairProductionTrafficProtectionEvidence(
  value: unknown,
): { ok: true; evidence: PairProductionTrafficProtectionEvidence } | { ok: false; failed_flags: string[] } {
  const failed: string[] = [];
  if (!value || typeof value !== 'object') {
    return { ok: false, failed_flags: ['HOLD_PAIR_TRAFFIC_EVIDENCE_SHAPE'] };
  }
  const o = value as Record<string, unknown>;
  if (o.mechanism !== PAIR_SELECTED_CUTOVER_SOLUTION) failed.push('HOLD_PAIR_TRAFFIC_MECHANISM_MISMATCH');
  if (o.stripe_rule_name !== PAIR_VERCEL_CUTOVER_STRIPE_RULE_NAME) {
    failed.push('HOLD_PAIR_TRAFFIC_STRIPE_RULE_NAME');
  }
  if (o.clerk_rule_name !== PAIR_VERCEL_CUTOVER_CLERK_RULE_NAME) {
    failed.push('HOLD_PAIR_TRAFFIC_CLERK_RULE_NAME');
  }
  if (o.stripe_webhook_url !== PAIR_PRODUCTION_STRIPE_WEBHOOK_URL) {
    failed.push('HOLD_PAIR_TRAFFIC_STRIPE_URL_MISMATCH');
  }
  if (o.clerk_webhook_url !== PAIR_PRODUCTION_CLERK_WEBHOOK_URL) {
    failed.push('HOLD_PAIR_TRAFFIC_CLERK_URL_MISMATCH');
  }
  const parseProbe = (raw: unknown, label: string): PairProductionVercelDenyProbeEvidence | null => {
    if (raw === null) return null;
    if (!raw || typeof raw !== 'object') {
      failed.push(`HOLD_PAIR_TRAFFIC_${label}_PROBE_SHAPE`);
      return null;
    }
    const p = raw as Record<string, unknown>;
    const probeFailed: string[] = [];
    if (p.request_method !== 'POST') probeFailed.push(`HOLD_PAIR_TRAFFIC_${label}_PROBE_METHOD`);
    if (typeof p.request_url !== 'string') probeFailed.push(`HOLD_PAIR_TRAFFIC_${label}_PROBE_URL`);
    if (typeof p.http_status !== 'number') probeFailed.push(`HOLD_PAIR_TRAFFIC_${label}_PROBE_STATUS`);
    if (typeof p.executor_session_id !== 'string' || p.executor_session_id.length < 8) {
      probeFailed.push(`HOLD_PAIR_TRAFFIC_${label}_PROBE_SESSION`);
    }
    if (typeof p.acquired_at_ms !== 'number' || !Number.isFinite(p.acquired_at_ms)) {
      probeFailed.push(`HOLD_PAIR_TRAFFIC_${label}_PROBE_ACQUIRED_AT`);
    }
    if (!p.response_headers || typeof p.response_headers !== 'object') {
      probeFailed.push(`HOLD_PAIR_TRAFFIC_${label}_PROBE_HEADERS`);
    }
    if (typeof p.response_body_prefix !== 'string') {
      probeFailed.push(`HOLD_PAIR_TRAFFIC_${label}_PROBE_BODY_PREFIX`);
    }
    if (probeFailed.length > 0) {
      failed.push(...probeFailed);
      return null;
    }
    return {
      request_method: 'POST',
      request_url: p.request_url as string,
      http_status: p.http_status as number,
      response_headers: p.response_headers as Readonly<Record<string, string>>,
      response_body_prefix: p.response_body_prefix as string,
      executor_session_id: p.executor_session_id as string,
      acquired_at_ms: p.acquired_at_ms as number,
    };
  };
  if (typeof o.executor_session_id !== 'string' || o.executor_session_id.length < 8) {
    failed.push('HOLD_PAIR_TRAFFIC_EXECUTOR_SESSION');
  }
  if (typeof o.evidence_assembled_at_ms !== 'number' || !Number.isFinite(o.evidence_assembled_at_ms)) {
    failed.push('HOLD_PAIR_TRAFFIC_EVIDENCE_ASSEMBLED_AT');
  }
  if (failed.length > 0) return { ok: false, failed_flags: [...new Set(failed)] };
  const evidence: PairProductionTrafficProtectionEvidence = {
    mechanism: PAIR_SELECTED_CUTOVER_SOLUTION,
    executor_session_id: o.executor_session_id as string,
    evidence_assembled_at_ms: o.evidence_assembled_at_ms as number,
    stripe_rule_name: PAIR_VERCEL_CUTOVER_STRIPE_RULE_NAME,
    clerk_rule_name: PAIR_VERCEL_CUTOVER_CLERK_RULE_NAME,
    stripe_webhook_url: PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
    clerk_webhook_url: PAIR_PRODUCTION_CLERK_WEBHOOK_URL,
    stripe_hold_required: o.stripe_hold_required === true,
    clerk_hold_required: o.clerk_hold_required === true,
    stripe_hold_active_attested: o.stripe_hold_active_attested === true,
    clerk_hold_active_attested: o.clerk_hold_active_attested === true,
    stripe_deny_probe: parseProbe(o.stripe_deny_probe, 'STRIPE'),
    clerk_deny_probe: parseProbe(o.clerk_deny_probe, 'CLERK'),
    stripe_recent_delivery_count_zero_attested: o.stripe_recent_delivery_count_zero_attested === true,
    stripe_in_flight_webhook_processing_quiesced_attested:
      o.stripe_in_flight_webhook_processing_quiesced_attested === true,
    stripe_unprocessed_events_preservation_acknowledged:
      o.stripe_unprocessed_events_preservation_acknowledged === true,
    failed_fulfillment_recovery_hold_acknowledged:
      o.failed_fulfillment_recovery_hold_acknowledged === true,
    clerk_recent_delivery_count_zero_attested: o.clerk_recent_delivery_count_zero_attested === true,
    clerk_in_flight_webhook_processing_quiesced_attested:
      o.clerk_in_flight_webhook_processing_quiesced_attested === true,
    in_flight_checkout_sessions_zero_attested: o.in_flight_checkout_sessions_zero_attested === true,
    no_provider_endpoint_disable_attested: o.no_provider_endpoint_disable_attested === true,
  };
  if (failed.length > 0) return { ok: false, failed_flags: [...new Set(failed)] };
  return { ok: true, evidence };
}

export function validatePairProductionTrafficProtectionEvidence(input: {
  exact_version: string;
  evidence: PairProductionTrafficProtectionEvidence | null;
  executor_session_id: string;
  apply_wall_clock_ms: number;
}): string[] {
  const failed: string[] = [];
  const required = pairProductionTrafficProtectionRequiredForVersion(input.exact_version);
  if (!Number.isFinite(input.apply_wall_clock_ms)) {
    failed.push('HOLD_PAIR_DDL_BOUNDARY_WALL_CLOCK_INVALID');
    return failed;
  }
  if (!input.evidence) {
    failed.push('HOLD_PAIR_TRAFFIC_EVIDENCE_MISSING');
    return failed;
  }
  const evidence = input.evidence;
  if (evidence.executor_session_id !== input.executor_session_id) {
    failed.push('HOLD_PAIR_TRAFFIC_EXECUTOR_SESSION_MISMATCH');
  }
  if (!Number.isFinite(evidence.evidence_assembled_at_ms)) {
    failed.push('HOLD_PAIR_TRAFFIC_EVIDENCE_ASSEMBLED_AT_INVALID');
  } else if (evidence.evidence_assembled_at_ms > input.apply_wall_clock_ms) {
    failed.push('HOLD_PAIR_TRAFFIC_EVIDENCE_FUTURE');
  } else {
    const ageMs = input.apply_wall_clock_ms - evidence.evidence_assembled_at_ms;
    if (ageMs > PAIR_PRODUCTION_TRAFFIC_EVIDENCE_MAX_AGE_MS) {
      failed.push('HOLD_PAIR_TRAFFIC_EVIDENCE_STALE');
    }
  }
  if (evidence.no_provider_endpoint_disable_attested !== true) {
    failed.push('HOLD_PAIR_TRAFFIC_PROVIDER_DISABLE_FORBIDDEN');
  }
  const validateProbeFreshness = (
    probe: PairProductionVercelDenyProbeEvidence | null,
    label: string,
  ) => {
    if (!probe) return;
    if (probe.executor_session_id !== input.executor_session_id) {
      failed.push(`HOLD_PAIR_TRAFFIC_${label}_PROBE_SESSION_MISMATCH`);
    }
    if (!Number.isFinite(probe.acquired_at_ms)) {
      failed.push(`HOLD_PAIR_TRAFFIC_${label}_PROBE_ACQUIRED_AT_INVALID`);
      return;
    }
    if (probe.acquired_at_ms > input.apply_wall_clock_ms) {
      failed.push(`HOLD_PAIR_TRAFFIC_${label}_PROBE_FUTURE`);
      return;
    }
    const probeAge = input.apply_wall_clock_ms - probe.acquired_at_ms;
    if (probeAge > PAIR_PRODUCTION_TRAFFIC_EVIDENCE_MAX_AGE_MS) {
      failed.push(`HOLD_PAIR_TRAFFIC_${label}_PROBE_STALE`);
    }
  };
  if (required.stripe_hold_required) {
    if (evidence.stripe_hold_required !== true) failed.push('HOLD_PAIR_TRAFFIC_STRIPE_HOLD_FLAG');
    if (evidence.stripe_hold_active_attested !== true) {
      failed.push('HOLD_PAIR_TRAFFIC_STRIPE_HOLD_INACTIVE');
    }
    if (evidence.stripe_recent_delivery_count_zero_attested !== true) {
      failed.push('HOLD_PAIR_TRAFFIC_STRIPE_DELIVERIES_NOT_DRAINED');
    }
    if (evidence.stripe_in_flight_webhook_processing_quiesced_attested !== true) {
      failed.push('HOLD_PAIR_TRAFFIC_STRIPE_INFLIGHT_PROCESSING_NOT_QUIESCED');
    }
    if (evidence.stripe_unprocessed_events_preservation_acknowledged !== true) {
      failed.push('HOLD_PAIR_TRAFFIC_STRIPE_EVENT_PRESERVATION_UNACKNOWLEDGED');
    }
    if (evidence.failed_fulfillment_recovery_hold_acknowledged !== true) {
      failed.push('HOLD_PAIR_TRAFFIC_FAILED_FULFILLMENT_RECOVERY_UNACKNOWLEDGED');
    }
    if (evidence.in_flight_checkout_sessions_zero_attested !== true) {
      failed.push('HOLD_PAIR_TRAFFIC_CHECKOUT_SESSIONS_NOT_ZERO');
    }
    validateProbeFreshness(evidence.stripe_deny_probe, 'STRIPE');
    if (
      !evidence.stripe_deny_probe ||
      !pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(
        evidence.stripe_deny_probe,
        PAIR_PRODUCTION_STRIPE_WEBHOOK_URL,
      )
    ) {
      failed.push('HOLD_PAIR_TRAFFIC_STRIPE_EDGE_DENY_UNPROVEN');
    }
  }
  if (required.clerk_hold_required) {
    if (evidence.clerk_hold_required !== true) failed.push('HOLD_PAIR_TRAFFIC_CLERK_HOLD_FLAG');
    if (evidence.clerk_hold_active_attested !== true) {
      failed.push('HOLD_PAIR_TRAFFIC_CLERK_HOLD_INACTIVE');
    }
    if (evidence.clerk_recent_delivery_count_zero_attested !== true) {
      failed.push('HOLD_PAIR_TRAFFIC_CLERK_DELIVERIES_NOT_DRAINED');
    }
    if (evidence.clerk_in_flight_webhook_processing_quiesced_attested !== true) {
      failed.push('HOLD_PAIR_TRAFFIC_CLERK_INFLIGHT_PROCESSING_NOT_QUIESCED');
    }
    validateProbeFreshness(evidence.clerk_deny_probe, 'CLERK');
    if (
      !evidence.clerk_deny_probe ||
      !pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny(
        evidence.clerk_deny_probe,
        PAIR_PRODUCTION_CLERK_WEBHOOK_URL,
      )
    ) {
      failed.push('HOLD_PAIR_TRAFFIC_CLERK_EDGE_DENY_UNPROVEN');
    }
  }
  return [...new Set(failed)];
}

export function pairProductionRuntimeLiveConnectPermitted(
  session: PairProductionHumanExecutorLiveConnectSession | null | undefined,
  operation: 'READ_ONLY' | 'APPLY',
): boolean {
  if (PAIR_PRODUCTION_LIVE_CONNECT_PERMITTED) return true;
  if (!session || !PAIR_PRODUCTION_HUMAN_EXECUTOR_LIVE_CONNECT_SESSIONS.has(session)) return false;
  if (operation === 'READ_ONLY' && session.read_only_observation_authorized) return true;
  if (operation === 'APPLY' && session.one_version_apply_authorized) return true;
  return false;
}

export function issuePairProductionHumanExecutorLiveConnectSession(
  issuer_module_id: string,
  input: {
    executor_session_id: string;
    approved_feature_head: string;
    authority_material_sha256?: string;
    read_only_observation_authorized: boolean;
    one_version_apply_authorized: boolean;
    initial_read_only_observation?: boolean;
  },
): PairProductionHumanExecutorLiveConnectSession | { ok: false; failed_flags: string[] } {
  const failed: string[] = [];
  if (issuer_module_id !== PAIR_PRODUCTION_HUMAN_EXECUTOR_MODULE_ID) {
    failed.push('HOLD_PAIR_EXECUTOR_MODULE_UNAUTHORIZED');
  }
  if (!/^[0-9a-f]{40}$/.test(input.approved_feature_head)) {
    failed.push('HOLD_PAIR_FEATURE_HEAD_MISSING');
  }
  if (!input.executor_session_id || input.executor_session_id.length < 8) {
    failed.push('HOLD_PAIR_EXECUTOR_SESSION_ID');
  }
  if (!input.read_only_observation_authorized && !input.one_version_apply_authorized) {
    failed.push('HOLD_PAIR_EXECUTOR_SESSION_NO_AUTHORIZATION');
  }
  if (input.initial_read_only_observation &&
      (!input.read_only_observation_authorized || input.one_version_apply_authorized || input.authority_material_sha256)) {
    failed.push('HOLD_PAIR_INITIAL_OBSERVATION_SCOPE');
  }
  if (failed.length > 0) return { ok: false, failed_flags: [...new Set(failed)] };
  const session: PairProductionHumanExecutorLiveConnectSession = Object.freeze({
    executor_session_id: input.executor_session_id,
    approved_feature_head: input.approved_feature_head,
    approved_production_app_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
    ...(input.authority_material_sha256
      ? { authority_material_sha256: input.authority_material_sha256 }
      : {}),
    read_only_observation_authorized: input.read_only_observation_authorized === true,
    one_version_apply_authorized: input.one_version_apply_authorized === true,
    initial_read_only_observation: input.initial_read_only_observation === true,
  });
  PAIR_PRODUCTION_HUMAN_EXECUTOR_LIVE_CONNECT_SESSIONS.add(session);
  return session;
}

/** Durable Production Session pooler pin (m55-soul-core), distinct from Preview `sbogwyzldjxxouhqtpnq`. */
export const PAIR_PRODUCTION_PROJECT_REF = 'hsdxixvoijuujhpyxgdo' as const;
export const PAIR_PRODUCTION_CONNECTION_USER =
  `postgres.${PAIR_PRODUCTION_PROJECT_REF}` as const;
export const PAIR_PRODUCTION_SESSION_POOLER_HOST = SESSION_POOLER_HOST;
export const PAIR_PRODUCTION_SESSION_POOLER_HOST_FINGERPRINT_SHA256 =
  SESSION_POOLER_HOST_FINGERPRINT_SHA256;
export const PAIR_PRODUCTION_TRANSPORT_EVIDENCE_PROFILE =
  EXECUTION_PG_TRANSPORT_EVIDENCE_PROFILE.PG_REAL_SESSION_POOLER_TLS_PINNED_V1;

const PAIR_PRODUCTION_CONNECT_PLANS = new WeakSet<object>();
const PAIR_PRODUCTION_SEALED_SESSIONS = new WeakSet<object>();
const PAIR_PRODUCTION_ISSUED_DECISIONS = new WeakSet<object>();

export type PairProductionReadOnlyConnectPlan = {
  endpoint_pinned: boolean;
  live_connect_permitted: boolean;
  live_connect_invoked: boolean;
  credential_handle_bound: boolean;
  approved_mechanism: boolean;
  tls_ca_pin_verified: boolean;
  host_fingerprint_verified: boolean;
  preview_endpoint_rejected: boolean;
  production_query_seal_issued: boolean;
  production_apply_established: false;
  failed_flags: readonly string[];
};

export function classifyPairProductionEndpoint(secrets: ParsedConnectionSecrets): string[] {
  const failed: string[] = [];
  const previewUser = expectedConnectionUserForProjectRef(APPROVED_PREVIEW_PROJECT_REF);
  if (secrets.user === previewUser || (secrets.host === SESSION_POOLER_HOST && secrets.user === previewUser)) {
    failed.push('HOLD_PAIR_PREVIEW_ENDPOINT_IS_NOT_PRODUCTION');
  }
  if (secrets.host === '127.0.0.1' || secrets.host === 'localhost') {
    failed.push('HOLD_PAIR_LOOPBACK_IS_NOT_PRODUCTION_ENDPOINT');
  }
  if (secrets.host !== PAIR_PRODUCTION_SESSION_POOLER_HOST) {
    failed.push('HOLD_PAIR_PRODUCTION_HOST_MISMATCH');
  }
  const fingerprint = calculateCanonicalHostFingerprint(secrets.host);
  if (
    !fingerprint.ok ||
    fingerprint.fingerprintSha256 !== PAIR_PRODUCTION_SESSION_POOLER_HOST_FINGERPRINT_SHA256
  ) {
    failed.push('HOLD_PAIR_PRODUCTION_HOST_FINGERPRINT_MISMATCH');
  }
  if (secrets.user !== PAIR_PRODUCTION_CONNECTION_USER) {
    failed.push('HOLD_PAIR_PRODUCTION_USER_MISMATCH');
  }
  if (secrets.database !== PRODUCTION_DATABASE_NAME || secrets.port !== 5432 || secrets.sslmode !== 'require') {
    failed.push('HOLD_PAIR_PRODUCTION_ENDPOINT_SHAPE');
  }
  if (!validatePinnedTlsCaPem(secrets.tlsCaPem)) {
    failed.push('HOLD_PAIR_CA_PIN_MISMATCH');
  }
  return failed;
}

/** Builds the real TLS-pinned Session pooler client config. Does not open a socket. */
export function buildPairProductionExecutionPgClientConfig(
  secrets: ParsedConnectionSecrets,
): { ok: true; config: ExecutionPgClientConfig } | { ok: false; failed_flags: string[] } {
  const failed = classifyPairProductionEndpoint(secrets);
  if (failed.length > 0) return { ok: false, failed_flags: [...new Set(failed)] };
  return {
    ok: true,
    config: {
      host: secrets.host,
      port: secrets.port,
      database: secrets.database,
      user: secrets.user,
      password: secrets.password,
      sslmode: 'require',
      tlsCaPem: secrets.tlsCaPem,
      tlsTrustProfile: TLS_TRUST_PROFILE,
      tlsServerName: SESSION_POOLER_TLS_SERVER_NAME,
      connectionTimeoutMillis: TIMEOUT_POLICY.values.connectMs,
    },
  };
}

/** Registry-backed migration statements + history insert for one Pair version. */
export function preparePairProductionOneVersionApplyPlan(
  version: string,
  root = process.cwd(),
): {
  ok: true;
  version: string;
  migration_name: string;
  statements: readonly string[];
  source_sha256: string;
  history_insert_sql: typeof HISTORY_INSERT_SQL_METADATA;
} | { ok: false; failed_flags: string[] } {
  if (!PAIR_CANONICAL_VERSIONS.includes(version)) {
    return { ok: false, failed_flags: ['HOLD_PAIR_UNAPPROVED_VERSION'] };
  }
  const pinned = PAIR_MIGRATION_REGISTRY_PATHS.find((entry) => entry.version === version);
  if (!pinned) {
    return { ok: false, failed_flags: ['HOLD_PAIR_UNAPPROVED_VERSION'] };
  }
  try {
    const artifact = resolvePairP5MigrationSqlArtifact(root, version);
    const sourceBytes = readFileSync(artifact.absolutePath);
    const source_sha256 = createHash('sha256').update(sourceBytes).digest('hex');
    if (source_sha256 !== pinned.sha256_pin) {
      return { ok: false, failed_flags: ['HOLD_PAIR_MIGRATION_BYTES_MISMATCH'] };
    }
    const statements = readPairP5MigrationNormalizedStatements(root, version);
    if (statements.length === 0) {
      return { ok: false, failed_flags: ['HOLD_PAIR_MIGRATION_STATEMENTS_EMPTY'] };
    }
    if (statements.some((statement) => /^\s*SELECT\s+1\s*;?\s*$/i.test(statement))) {
      return { ok: false, failed_flags: ['HOLD_PAIR_MIGRATION_SELECT_ONE_FORBIDDEN'] };
    }
    return {
      ok: true,
      version: artifact.version,
      migration_name: artifact.migrationName,
      statements,
      source_sha256,
      history_insert_sql: HISTORY_INSERT_SQL_METADATA,
    };
  } catch {
    return { ok: false, failed_flags: ['HOLD_PAIR_MIGRATION_SOURCE_UNREADABLE'] };
  }
}

/**
 * Binds an approved credential handle and pins the Production Session pooler endpoint.
 * Secrets are released only for classification, then `cleanup()` runs.
 */
export function planPairProductionReadOnlyConnect(
  acquisition: ExecutionCredentialAcquisitionResult,
  human_production_read_only_session_authorized: boolean,
  live_connect_session: PairProductionHumanExecutorLiveConnectSession | null = null,
  human_executor_authority_binding: PairProductionHumanExecutorAuthorityBinding | null = null,
): PairProductionReadOnlyConnectPlan {
  const failed: string[] = [];
  if (human_production_read_only_session_authorized !== true) {
    failed.push('HOLD_PAIR_PRODUCTION_READ_ONLY_AUTH_MISSING');
  }
  if (human_executor_authority_binding) {
    if (!pairProductionHumanExecutorAuthorityBindingActive(human_executor_authority_binding)) {
      failed.push('HOLD_PAIR_EXECUTOR_AUTHORITY_BINDING_NOT_ISSUED');
    } else if (
      live_connect_session &&
      live_connect_session.executor_session_id !== human_executor_authority_binding.executor_session_id
    ) {
      failed.push('HOLD_PAIR_EXECUTOR_SESSION_MISMATCH');
    } else if (
      live_connect_session?.authority_material_sha256 &&
      live_connect_session.authority_material_sha256 !==
        human_executor_authority_binding.authority_material_sha256
    ) {
      failed.push('HOLD_PAIR_EXECUTOR_AUTHORITY_SESSION_DRIFT');
    }
  }
  let credential_handle_bound = false;
  let approved_mechanism = false;
  let tls_ca_pin_verified = false;
  let host_fingerprint_verified = false;
  let endpoint_pinned = false;
  if (!acquisition.ok) {
    failed.push('HOLD_PAIR_PRODUCTION_CREDENTIAL_ACQUISITION_FAILED');
  } else {
    let sealed = false;
    try {
      const secrets = acquisition.releaseConnectionSecrets();
      sealed = true;
      credential_handle_bound = true;
      approved_mechanism = (APPROVED_CONNECTION_MECHANISMS as readonly string[]).includes(
        acquisition.handle.credentialMethod,
      );
      if (!approved_mechanism) failed.push('HOLD_PAIR_CONNECTION_MECHANISM_UNAPPROVED');
      const endpointFlags = classifyPairProductionEndpoint(secrets);
      failed.push(...endpointFlags);
      tls_ca_pin_verified = !endpointFlags.includes('HOLD_PAIR_CA_PIN_MISMATCH');
      host_fingerprint_verified = !endpointFlags.includes('HOLD_PAIR_PRODUCTION_HOST_FINGERPRINT_MISMATCH');
      endpoint_pinned =
        endpointFlags.length === 0 &&
        secrets.host === PAIR_PRODUCTION_SESSION_POOLER_HOST &&
        secrets.user === PAIR_PRODUCTION_CONNECTION_USER;
    } catch {
      if (!sealed) failed.push('HOLD_PAIR_PRODUCTION_CREDENTIAL_HANDLE_UNSEALED');
    } finally {
      acquisition.cleanup();
    }
  }
  const live_connect_permitted = pairProductionRuntimeLiveConnectPermitted(
    live_connect_session,
    'READ_ONLY',
  );
  if (!live_connect_permitted) {
    failed.push('HOLD_PAIR_PRODUCTION_LIVE_CONNECT_FORBIDDEN');
  }
  const plan: PairProductionReadOnlyConnectPlan = {
    endpoint_pinned,
    live_connect_permitted,
    live_connect_invoked: false,
    credential_handle_bound,
    approved_mechanism,
    tls_ca_pin_verified,
    host_fingerprint_verified,
    preview_endpoint_rejected: failed.includes('HOLD_PAIR_PREVIEW_ENDPOINT_IS_NOT_PRODUCTION'),
    production_query_seal_issued: false,
    production_apply_established: false,
    failed_flags: [...new Set(failed)],
  };
  PAIR_PRODUCTION_CONNECT_PLANS.add(plan);
  return plan;
}

export type PairProductionSealedSession = {
  connect_plan: PairProductionReadOnlyConnectPlan;
  acquisition_bundle: PairObservationAcquisitionBundle;
  transport_class: 'LIVE';
  transport_evidence_profile: typeof PAIR_PRODUCTION_TRANSPORT_EVIDENCE_PROFILE;
  live_socket_opened: boolean;
  registry_sha256: string;
  pair_apply_observation?: PairApplyObservation;
  pair_apply_observation_preparation_ready?: boolean;
  pair_apply_observation_failed_flags?: readonly string[];
  /** Set when Human executor runs synthetic local proof — never elevates Production observation trust. */
  human_executor_synthetic_local_proof?: true;
};

export type PairProductionDecisionBinding = {
  readonly approved_preflight_identity: string;
  readonly approved_required_apply_versions: readonly string[];
  readonly registry_sha256: string;
  readonly exact_version: string | null;
  readonly seal_bundle_material_sha256: string;
  readonly manifest_preflight_sha256: string;
  readonly manifest_postcheck_sha256: string;
  readonly decision_material_sha256: string;
};

export type PairProductionMigrationStepDecision = {
  readonly production_apply_established: boolean;
  readonly production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND' | 'AUTHORIZED_ONE_VERSION';
  readonly action: 'STOP' | 'APPLY_ONE' | 'COMPLETE';
  readonly version: string | null;
  readonly next_version_eligible: boolean;
  readonly preconditions_consistent: boolean;
  readonly failed_flags: readonly string[];
  readonly binding: PairProductionDecisionBinding | null;
};

export function computePairProductionDecisionMaterialSha256(
  binding: Omit<PairProductionDecisionBinding, 'decision_material_sha256'>,
): string {
  return createHash('sha256')
    .update(
      JSON.stringify({
        approved_preflight_identity: binding.approved_preflight_identity,
        approved_required_apply_versions: [...binding.approved_required_apply_versions],
        registry_sha256: binding.registry_sha256,
        exact_version: binding.exact_version,
        seal_bundle_material_sha256: binding.seal_bundle_material_sha256,
        manifest_preflight_sha256: binding.manifest_preflight_sha256,
        manifest_postcheck_sha256: binding.manifest_postcheck_sha256,
      }),
      'utf8',
    )
    .digest('hex');
}

function freezePairProductionDecision(
  decision: PairProductionMigrationStepDecision,
): PairProductionMigrationStepDecision {
  if (decision.binding) {
    Object.freeze(decision.binding.approved_required_apply_versions);
    Object.freeze(decision.binding);
  }
  Object.freeze(decision.failed_flags);
  return Object.freeze(decision);
}

export const PAIR_PRODUCTION_MIGRATION_ADVISORY_LOCK_SQL =
  `SELECT pg_advisory_xact_lock(hashtextextended('m55_pair_p5_production_one_version_apply', 0))` as const;

export function derivePairObservationStopRequired(
  observation: PairSqlPreflightCatalogObservation,
): boolean {
  const dirtyStatus = observation.pair_per_version_statuses.some(
    (status) =>
      status === 'HISTORY_SCHEMA_CONFLICT' ||
      status === 'OBJECT_STATE_PARTIAL' ||
      status === 'BLOCKED_BY_PREDECESSOR' ||
      status === 'UNKNOWN',
  );
  return (
    dirtyStatus ||
    observation.pair_observation_preview_ledger_count !== 0 ||
    observation.pair_observation_external_predecessor_count !== 1
  );
}

/**
 * Postcondition for one applied Pair version: APPLIED_EXACT, stop=false,
 * exact history prefix, and exact remaining apply set (not merely "removed from required").
 */
export function evaluatePairProductionOneVersionPostcondition(input: {
  applied_version: string;
  observation: PairSqlPreflightCatalogObservation;
}): { ok: true } | { ok: false; failed_flags: string[] } {
  const failed: string[] = [];
  const idx = PAIR_CANONICAL_VERSIONS.indexOf(input.applied_version);
  if (idx < 0) {
    return { ok: false, failed_flags: ['HOLD_PAIR_POSTCONDITION_UNAPPROVED_VERSION'] };
  }
  if (input.observation.pair_versions.length !== PAIR_CANONICAL_VERSIONS.length) {
    failed.push('HOLD_PAIR_POSTCONDITION_VERSION_VECTOR');
  }
  if (input.observation.pair_per_version_statuses.length !== PAIR_CANONICAL_VERSIONS.length) {
    failed.push('HOLD_PAIR_POSTCONDITION_STATUS_VECTOR');
  }
  const status = input.observation.pair_per_version_statuses[idx];
  if (status !== 'APPLIED_EXACT') {
    failed.push('HOLD_PAIR_POSTCONDITION_NOT_APPLIED_EXACT');
  }
  if (derivePairObservationStopRequired(input.observation)) {
    failed.push('HOLD_PAIR_POSTCONDITION_STOP_REQUIRED');
  }
  const expectedPrefix = PAIR_CANONICAL_VERSIONS.slice(0, idx + 1);
  for (let i = 0; i < expectedPrefix.length; i += 1) {
    if (input.observation.pair_per_version_statuses[i] !== 'APPLIED_EXACT') {
      failed.push('HOLD_PAIR_POSTCONDITION_HISTORY_PREFIX');
      break;
    }
  }
  const expectedRemaining = PAIR_CANONICAL_VERSIONS.slice(idx + 1);
  if (
    input.observation.pair_required_apply_versions.length !== expectedRemaining.length ||
    expectedRemaining.some((version, i) => version !== input.observation.pair_required_apply_versions[i])
  ) {
    failed.push('HOLD_PAIR_POSTCONDITION_REMAINING_APPLY_SET');
  }
  if (input.observation.pair_required_apply_versions.includes(input.applied_version)) {
    failed.push('HOLD_PAIR_POST_COMMIT_VERSION_STILL_REQUIRED');
  }
  if (failed.length > 0) return { ok: false, failed_flags: [...new Set(failed)] };
  return { ok: true };
}

export function pairSqlCatalogObservationFromExecutedRow(
  row: Record<string, unknown>,
): { ok: true; observation: PairSqlPreflightCatalogObservation } | { ok: false; failed_flags: string[] } {
  const observation: PairSqlPreflightCatalogObservation = {
    pair_program_id: String(row.pair_program_id ?? ''),
    pair_versions: Array.isArray(row.pair_versions) ? row.pair_versions.map(String) : [],
    pair_per_version_statuses: Array.isArray(row.pair_per_version_statuses)
      ? row.pair_per_version_statuses.map(String)
      : [],
    pair_observed_preflight_identity: String(row.pair_observed_preflight_identity ?? ''),
    pair_required_apply_versions: Array.isArray(row.pair_required_apply_versions)
      ? row.pair_required_apply_versions.map(String)
      : [],
    pair_history_object_contract_green: row.pair_history_object_contract_green === true,
    pair_observation_preview_ledger_count: Number(row.pair_observation_preview_ledger_count ?? -1),
    pair_observation_external_predecessor_count: Number(
      row.pair_observation_external_predecessor_count ?? -1,
    ),
    pair_runtime_catalog_binding: String(row.pair_runtime_catalog_binding ?? ''),
    pair_production_authorization: String(row.pair_production_authorization ?? ''),
    pair_catalog_observation_trust_class: String(row.pair_catalog_observation_trust_class ?? ''),
    pair_expected_production_project: String(row.pair_expected_production_project ?? ''),
  };
  const validation = validatePairSqlPreflightCatalogObservation(observation);
  if (!validation.structure_valid) {
    return { ok: false, failed_flags: validation.failed_flags };
  }
  return { ok: true, observation };
}

type PairProductionObservationSqlResult =
  | {
      ok: true;
      preflight: PairSqlPreflightCatalogObservation;
      postcheck_identity: string;
      postcheck_green: boolean;
      executed_preflight_sha256: string;
      executed_postcheck_sha256: string;
    }
  | { ok: false; failed_flags: string[] };

async function runPairProductionObservationSqlOnClient(
  client: ExecutionPgClient,
  root: string,
  mode: 'standalone_read_only' | 'within_transaction' = 'standalone_read_only',
): Promise<PairProductionObservationSqlResult> {
  const manifest = buildPairProductionObservationSqlManifest(root);
  const preflightSql = readPairProductionObservationSql(root, 'preflight');
  const postcheckSql = readPairProductionObservationSql(root, 'postcheck');
  const executed_preflight_sha256 = createHash('sha256').update(preflightSql, 'utf8').digest('hex');
  const executed_postcheck_sha256 = createHash('sha256').update(postcheckSql, 'utf8').digest('hex');
  if (executed_preflight_sha256 !== manifest.preflight.sha256) {
    return { ok: false, failed_flags: ['HOLD_PAIR_OBSERVATION_SQL_PREFLIGHT_SHA_MISMATCH'] };
  }
  if (executed_postcheck_sha256 !== manifest.postcheck.sha256) {
    return { ok: false, failed_flags: ['HOLD_PAIR_OBSERVATION_SQL_POSTCHECK_SHA_MISMATCH'] };
  }
  const ownsTxn = mode === 'standalone_read_only';
  if (ownsTxn) {
    await client.query('BEGIN READ ONLY ISOLATION LEVEL REPEATABLE READ');
  }
  try {
    for (const stmt of PAIR_PRODUCTION_OBSERVATION_SESSION_SQL) {
      await client.query(stmt);
    }
    const preflightResult = await client.query(preflightSql);
    if (preflightResult.rowCount !== 1 || !preflightResult.rows[0]) {
      if (ownsTxn) await client.query('ROLLBACK');
      return { ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_OBSERVATION_QUERY_EMPTY'] };
    }
    const preflightParsed = pairSqlCatalogObservationFromExecutedRow(preflightResult.rows[0]);
    if (!preflightParsed.ok) {
      if (ownsTxn) await client.query('ROLLBACK');
      return preflightParsed;
    }
    const postcheckResult = await client.query(postcheckSql);
    if (postcheckResult.rowCount !== 1 || !postcheckResult.rows[0]) {
      if (ownsTxn) await client.query('ROLLBACK');
      return { ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_POSTCHECK_QUERY_EMPTY'] };
    }
    const postIdentity = String(postcheckResult.rows[0].pair_observed_preflight_identity ?? '');
    const postGreen = postcheckResult.rows[0].pair_history_object_contract_green === true;
    if (postIdentity !== preflightParsed.observation.pair_observed_preflight_identity) {
      if (ownsTxn) await client.query('ROLLBACK');
      return { ok: false, failed_flags: ['HOLD_PAIR_PREFLIGHT_POSTCHECK_IDENTITY_DIVERGE'] };
    }
    if (ownsTxn) await client.query('COMMIT');
    return {
      ok: true,
      preflight: preflightParsed.observation,
      postcheck_identity: postIdentity,
      postcheck_green: postGreen,
      executed_preflight_sha256,
      executed_postcheck_sha256,
    };
  } catch (error) {
    if (ownsTxn) {
      try {
        await client.query('ROLLBACK');
      } catch {
        /* ignore */
      }
    }
    throw error;
  }
}

// Use only own data properties and fixed output literals. Never read nested error details.
function classifyPairInitialObservationTransportFailure(error: unknown, connectStarted: boolean): string {
  const unknown = 'HOLD_PAIR_INITIAL_OBSERVATION_TRANSPORT_UNKNOWN';
  try {
    if (!(error instanceof Error)) return unknown;
    const code = Object.getOwnPropertyDescriptor(error, 'code');
    if (!code) {
      const message = Object.getOwnPropertyDescriptor(error, 'message')?.value;
      if (message === 'HOLD_CREDENTIAL_METHOD_INVALID') {
        return connectStarted
          ? 'HOLD_PAIR_INITIAL_OBSERVATION_TRANSPORT_AMBIENT_GUARD'
          : 'HOLD_PAIR_INITIAL_OBSERVATION_TRANSPORT_CLIENT_INITIALIZATION';
      }
      if (connectStarted && message === 'timeout expired') {
        return 'HOLD_PAIR_INITIAL_OBSERVATION_TRANSPORT_TIMEOUT';
      }
      return unknown;
    }
    if (!connectStarted) return unknown;
    switch (code.value) {
      case 'ERR_MODULE_NOT_FOUND':
      case 'MODULE_NOT_FOUND':
        return 'HOLD_PAIR_INITIAL_OBSERVATION_TRANSPORT_CLIENT_INITIALIZATION';
      case '28P01':
      case '28000':
        return 'HOLD_PAIR_INITIAL_OBSERVATION_TRANSPORT_AUTHENTICATION';
      case 'ENOTFOUND':
      case 'EAI_AGAIN':
        return 'HOLD_PAIR_INITIAL_OBSERVATION_TRANSPORT_DNS';
      case 'ECONNREFUSED':
      case 'ECONNRESET':
      case 'EHOSTUNREACH':
      case 'ENETUNREACH':
        return 'HOLD_PAIR_INITIAL_OBSERVATION_TRANSPORT_TCP';
      case 'ERR_TLS_CERT_ALTNAME_INVALID':
      case 'UNABLE_TO_VERIFY_LEAF_SIGNATURE':
      case 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY':
      case 'SELF_SIGNED_CERT_IN_CHAIN':
      case 'DEPTH_ZERO_SELF_SIGNED_CERT':
      case 'CERT_HAS_EXPIRED':
        return 'HOLD_PAIR_INITIAL_OBSERVATION_TRANSPORT_TLS';
      case 'ETIMEDOUT':
        return 'HOLD_PAIR_INITIAL_OBSERVATION_TRANSPORT_TIMEOUT';
      default:
        return unknown;
    }
  } catch {
    return unknown;
  }
}

/**
 * Production observation seal from the real Session-pooler transport only.
 * Mock / caller-supplied rows cannot register a Production seal.
 * Opens a socket only when `PAIR_PRODUCTION_LIVE_CONNECT_PERMITTED` is true.
 */
export async function sealPairProductionObservationViaLiveTransport(input: {
  connect_plan: PairProductionReadOnlyConnectPlan;
  acquisition: ExecutionCredentialAcquisitionResult;
  human_production_live_session_authorized: boolean;
  live_connect_session?: PairProductionHumanExecutorLiveConnectSession | null;
  human_executor_authority_binding?: PairProductionHumanExecutorAuthorityBinding | null;
  human_executor_synthetic_local_proof?: boolean;
  createClient?: typeof createDefaultExecutionPgClient;
  root?: string;
}): Promise<
  | { ok: true; session: PairProductionSealedSession }
  | { ok: false; session: null; failed_flags: string[]; live_socket_opened: boolean }
> {
  const failed: string[] = [];
  const root = input.root ?? process.cwd();
  if (!PAIR_PRODUCTION_CONNECT_PLANS.has(input.connect_plan)) {
    failed.push('HOLD_PAIR_PRODUCTION_CONNECT_PLAN_NOT_ISSUED');
  }
  if (!input.connect_plan.endpoint_pinned || !input.connect_plan.tls_ca_pin_verified) {
    failed.push('HOLD_PAIR_PRODUCTION_ENDPOINT_REJECTED');
  }
  if (input.human_production_live_session_authorized !== true) {
    failed.push('HOLD_PAIR_PRODUCTION_LIVE_SESSION_AUTH_MISSING');
  }
  const authorityBinding = input.human_executor_authority_binding ?? null;
  const session = input.live_connect_session ?? null;
  if (
    !pairProductionRuntimeLiveConnectPermitted(session, 'READ_ONLY') ||
    !input.connect_plan.live_connect_permitted
  ) {
    failed.push('HOLD_PAIR_PRODUCTION_LIVE_CONNECT_FORBIDDEN');
  }
  const createClient = input.createClient ?? createDefaultExecutionPgClient;
  const usingDefaultLiveClient = createClient === createDefaultExecutionPgClient;
  const syntheticProof = input.human_executor_synthetic_local_proof === true;
  const initialObservation = session?.initial_read_only_observation === true &&
    pairProductionRuntimeLiveConnectPermitted(session, 'READ_ONLY');
  if (initialObservation) {
    const latch = pairProductionExecutionLatchBlocksCommand({
      latch_root: root,
      execution_nonce_hash: '',
      authority_material_sha256: '',
      command: 'READ_ONLY',
    });
    failed.push(...latch.failed_flags);
    if (authorityBinding) failed.push('HOLD_PAIR_INITIAL_OBSERVATION_SCOPE');
  } else if (syntheticProof) {
    if (
      !authorityBinding ||
      authorityBinding.evidence_class !== 'LOCAL_SYNTHETIC_PROOF' ||
      !pairProductionHumanExecutorAuthorityBindingActive(authorityBinding)
    ) {
      failed.push('HOLD_PAIR_SYNTHETIC_AUTHORITY_BINDING_REQUIRED');
    }
  } else if (
    !authorityBinding ||
    !pairProductionHumanExecutorAuthorityBindingActive(authorityBinding) ||
    authorityBinding.evidence_class !== 'PRODUCTION_HUMAN_AUTHORITY'
  ) {
    failed.push('HOLD_PAIR_EXECUTOR_AUTHORITY_BINDING_MISSING');
  } else if (usingDefaultLiveClient && (signedProductionBindings.get(authorityBinding) ?? 0) <= Date.now()) {
    failed.push('HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_REQUIRED');
  }
  if (!input.acquisition.ok) {
    failed.push('HOLD_PAIR_PRODUCTION_CREDENTIAL_ACQUISITION_FAILED');
    return { ok: false, session: null, failed_flags: [...new Set(failed)], live_socket_opened: false };
  }
  let client: ExecutionPgClient | null = null;
  let live_socket_opened = false;
  let initialTransactionOpen = false;
  if (syntheticProof && usingDefaultLiveClient) {
    failed.push('HOLD_PAIR_SYNTHETIC_PROOF_REQUIRES_INJECTED_CLIENT');
    return { ok: false, session: null, failed_flags: [...new Set(failed)], live_socket_opened: false };
  }
  if (!syntheticProof && !usingDefaultLiveClient) {
    failed.push('HOLD_PAIR_INJECTED_CLIENT_CANNOT_ISSUE_PRODUCTION_TRUST');
    return { ok: false, session: null, failed_flags: [...new Set(failed)], live_socket_opened: false };
  }
  let connectStarted = false;
  try {
    const secrets = input.acquisition.releaseConnectionSecrets();
    const endpointFlags = classifyPairProductionEndpoint(secrets);
    failed.push(...endpointFlags);
    if (failed.length > 0) {
      return { ok: false, session: null, failed_flags: [...new Set(failed)], live_socket_opened: false };
    }
    const built = buildPairProductionExecutionPgClientConfig(secrets);
    if (!built.ok) {
      return {
        ok: false,
        session: null,
        failed_flags: [...new Set([...failed, ...built.failed_flags])],
        live_socket_opened: false,
      };
    }
    client = createClient(built.config);
    connectStarted = true;
    await client.connect();
    live_socket_opened = true;
    input.connect_plan.live_connect_invoked = true;
    if (initialObservation) {
      await client.begin();
      initialTransactionOpen = true;
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    }
    const observed = await runPairProductionObservationSqlOnClient(
      client, root, initialObservation ? 'within_transaction' : 'standalone_read_only',
    );
    if (!observed.ok) {
      return {
        ok: false,
        session: null,
        failed_flags: observed.failed_flags,
        live_socket_opened: true,
      };
    }
    const manifest = buildPairProductionObservationSqlManifest(root);
    if (
      observed.executed_preflight_sha256 !== manifest.preflight.sha256 ||
      observed.executed_postcheck_sha256 !== manifest.postcheck.sha256
    ) {
      return {
        ok: false,
        session: null,
        failed_flags: ['HOLD_PAIR_OBSERVATION_SQL_EXECUTED_SHA_MISMATCH'],
        live_socket_opened: true,
      };
    }
    const pairApplyObservationAcquisition = await acquirePairApplyObservationFromConnectedClient({
      client,
      root,
      preflight_sql_row: observed.preflight,
    });
    if (initialObservation) {
      if (!pairApplyObservationAcquisition.preparation_ready) {
        return {
          ok: false,
          session: null,
          failed_flags: [...pairApplyObservationAcquisition.failed_flags],
          live_socket_opened,
        };
      }
      const commit = await client.commit();
      if (commit.responseClass !== 'DEFINITIVE_COMMIT_ACK') {
        return {
          ok: false,
          session: null,
          failed_flags: ['HOLD_PAIR_INITIAL_OBSERVATION_COMMIT_UNCONFIRMED'],
          live_socket_opened,
        };
      }
      initialTransactionOpen = false;
    }
    const registrySha = computePairRegistrySha256(buildPairMigrationRegistryFromFiles(root));
    const draft: PairObservationAcquisitionBundle = {
      acquisition_channel: 'PRODUCTION_READ_ONLY_SESSION_SQL',
      manifest_preflight_sha256: observed.executed_preflight_sha256,
      manifest_postcheck_sha256: observed.executed_postcheck_sha256,
      bundle_material_sha256: '',
      preflight_sql_row: observed.preflight,
      postcheck_pair_observed_preflight_identity: observed.postcheck_identity,
      postcheck_pair_history_object_contract_green: observed.postcheck_green,
    };
    draft.bundle_material_sha256 = computePairObservationBundleMaterialSha256(draft);
    if (!initialObservation && !syntheticProof && usingDefaultLiveClient) {
      PAIR_PRODUCTION_ISSUED_OBSERVATION_SEALS.add(draft);
    }
    input.connect_plan.production_query_seal_issued = !initialObservation;
    const sealedSession: PairProductionSealedSession = {
      connect_plan: input.connect_plan,
      acquisition_bundle: draft,
      transport_class: 'LIVE',
      transport_evidence_profile: PAIR_PRODUCTION_TRANSPORT_EVIDENCE_PROFILE,
      live_socket_opened: true,
      registry_sha256: registrySha,
      pair_apply_observation: pairApplyObservationAcquisition.observation,
      pair_apply_observation_preparation_ready: pairApplyObservationAcquisition.preparation_ready,
      pair_apply_observation_failed_flags: pairApplyObservationAcquisition.failed_flags,
      ...(syntheticProof ? { human_executor_synthetic_local_proof: true as const } : {}),
    };
    PAIR_PRODUCTION_SEALED_SESSIONS.add(sealedSession);
    return { ok: true, session: sealedSession };
  } catch (error) {
    failed.push('HOLD_PAIR_PRODUCTION_LIVE_TRANSPORT_FAILURE');
    if (initialObservation && !live_socket_opened) {
      failed.push(classifyPairInitialObservationTransportFailure(error, connectStarted));
    }
    return {
      ok: false,
      session: null,
      failed_flags: [...new Set(failed)],
      live_socket_opened,
    };
  } finally {
    input.acquisition.cleanup();
    if (client) {
      try {
        if (initialTransactionOpen) await client.rollback();
      } catch {
        /* Connection cleanup still runs. */
      }
      try {
        await client.close();
      } catch {
        /* ignore */
      }
    }
  }
}

/** Mock / caller transport cannot issue a Production seal. */
export async function sealPairProductionObservationViaTransport(input: {
  connect_plan: PairProductionReadOnlyConnectPlan;
  transport_class: 'MOCK' | 'LIVE';
  acquisition?: ExecutionCredentialAcquisitionResult;
  human_production_live_session_authorized?: boolean;
  root?: string;
}): Promise<
  | { ok: true; session: PairProductionSealedSession }
  | { ok: false; session: null; failed_flags: string[]; live_socket_opened?: boolean }
> {
  if (input.transport_class !== 'LIVE') {
    return {
      ok: false,
      session: null,
      failed_flags: ['HOLD_PAIR_PRODUCTION_MOCK_SEAL_FORBIDDEN'],
      live_socket_opened: false,
    };
  }
  if (!input.acquisition) {
    return {
      ok: false,
      session: null,
      failed_flags: ['HOLD_PAIR_PRODUCTION_CREDENTIAL_ACQUISITION_FAILED'],
      live_socket_opened: false,
    };
  }
  return sealPairProductionObservationViaLiveTransport({
    connect_plan: input.connect_plan,
    acquisition: input.acquisition,
    human_production_live_session_authorized: input.human_production_live_session_authorized === true,
    root: input.root,
  });
}

/**
 * Production apply decision. Requires a LIVE real-transport seal.
 * Mock seals never authorize.
 */
export function decidePairProductionMigrationStep(input: {
  connect_plan: PairProductionReadOnlyConnectPlan;
  sealed_session?: PairProductionSealedSession | null;
  human_production_migration_apply_authorized: boolean;
  human_local_synthetic_migration_apply_authorized?: boolean;
  acquisition_channel: PairObservationAcquisitionChannel;
  approved_preflight_identity: string;
  observed_preflight_identity: string;
  postcheck_identity: string;
  approved_required_apply_versions: readonly string[];
  observed_required_apply_versions: readonly string[];
  pair_registry_sha256?: string;
  commit_ack_class: PairApprovalBinding['commit_ack_class'];
  observation_stop_required: boolean;
  history_gap: boolean;
  traffic_protection_evidence?: PairProductionTrafficProtectionEvidence | null;
  traffic_executor_session_id?: string;
  apply_wall_clock_ms?: number;
  human_executor_synthetic_local_proof?: boolean;
  human_executor_authority_binding?: PairProductionHumanExecutorAuthorityBinding | null;
}): PairProductionMigrationStepDecision {
  const failed: string[] = [];
  if (!PAIR_PRODUCTION_CONNECT_PLANS.has(input.connect_plan)) {
    failed.push('HOLD_PAIR_PRODUCTION_CONNECT_PLAN_NOT_ISSUED');
  }
  if (input.human_local_synthetic_migration_apply_authorized === true) {
    failed.push('HOLD_PAIR_LOCAL_SYNTHETIC_CANNOT_AUTHORIZE_PRODUCTION');
  }
  if (input.human_production_migration_apply_authorized !== true) {
    failed.push('HOLD_PAIR_PRODUCTION_APPLY_NOT_HUMAN_AUTHORIZED');
  }
  const authorityBinding = input.human_executor_authority_binding ?? null;
  const sealSyntheticEarly = input.sealed_session?.human_executor_synthetic_local_proof === true;
  if (sealSyntheticEarly) {
    if (
      input.human_executor_synthetic_local_proof !== true ||
      !authorityBinding ||
      authorityBinding.evidence_class !== 'LOCAL_SYNTHETIC_PROOF' ||
      !pairProductionHumanExecutorAuthorityBindingActive(authorityBinding)
    ) {
      failed.push('HOLD_PAIR_SYNTHETIC_AUTHORITY_BINDING_REQUIRED');
    }
  } else if (
    !authorityBinding ||
    !pairProductionHumanExecutorAuthorityBindingActive(authorityBinding) ||
    authorityBinding.evidence_class !== 'PRODUCTION_HUMAN_AUTHORITY'
  ) {
    failed.push('HOLD_PAIR_EXECUTOR_AUTHORITY_BINDING_MISSING');
  } else if (!authorityBinding.observation_evidence_bound) {
    failed.push('HOLD_PAIR_EXECUTOR_AUTHORITY_OBSERVATION_NOT_BOUND');
  }
  if (input.acquisition_channel !== 'PRODUCTION_READ_ONLY_SESSION_SQL') {
    failed.push('HOLD_PAIR_PRODUCTION_ACQUISITION_CHANNEL');
  }
  if (!input.connect_plan.credential_handle_bound || !input.connect_plan.approved_mechanism) {
    failed.push('HOLD_PAIR_PRODUCTION_CREDENTIAL_HANDLE_UNSEALED');
  }
  if (!input.connect_plan.endpoint_pinned) {
    failed.push('HOLD_PAIR_PRODUCTION_ENDPOINT_REJECTED');
  }
  const seal = input.sealed_session ?? null;
  const sealSynthetic = seal?.human_executor_synthetic_local_proof === true;
  const sealTrustedProduction =
    seal !== null && PAIR_PRODUCTION_ISSUED_OBSERVATION_SEALS.has(seal.acquisition_bundle);
  if (
    !seal ||
    !PAIR_PRODUCTION_SEALED_SESSIONS.has(seal) ||
    !input.connect_plan.production_query_seal_issued ||
    seal.acquisition_bundle.acquisition_channel !== 'PRODUCTION_READ_ONLY_SESSION_SQL' ||
    seal.transport_class !== 'LIVE' ||
    seal.transport_evidence_profile !== PAIR_PRODUCTION_TRANSPORT_EVIDENCE_PROFILE
  ) {
    failed.push('HOLD_PAIR_PRODUCTION_LIVE_SESSION_SEAL_ABSENT');
  } else if (sealSynthetic) {
    if (input.human_executor_synthetic_local_proof !== true) {
      failed.push('HOLD_PAIR_SYNTHETIC_PROOF_NOT_AUTHORIZED');
    }
    if (sealTrustedProduction) {
      failed.push('HOLD_PAIR_SYNTHETIC_CANNOT_ELEVATE_PRODUCTION_TRUST');
    }
  } else if (!sealTrustedProduction) {
    failed.push('HOLD_PAIR_PRODUCTION_LIVE_SESSION_SEAL_ABSENT');
  }
  if (
    seal &&
    sealTrustedProduction &&
    computePairObservationBundleMaterialSha256(seal.acquisition_bundle) !==
      seal.acquisition_bundle.bundle_material_sha256
  ) {
    failed.push('HOLD_PAIR_PRODUCTION_SEAL_TAMPERED');
  }
  if (
    seal &&
    typeof input.pair_registry_sha256 === 'string' &&
    input.pair_registry_sha256 !== seal.registry_sha256
  ) {
    failed.push('HOLD_PAIR_REGISTRY_SHA_MISMATCH');
  }
  const identityOk = input.approved_preflight_identity === input.observed_preflight_identity;
  const postcheckOk = input.postcheck_identity === input.observed_preflight_identity;
  const applySetOk = !rejectApplySetChangedAfterApproval(
    input.approved_required_apply_versions,
    input.observed_required_apply_versions,
  );
  if (!identityOk) failed.push('HOLD_PAIR_STALE_PREFLIGHT');
  if (!postcheckOk) failed.push('HOLD_PAIR_PREFLIGHT_POSTCHECK_IDENTITY_DIVERGE');
  if (!applySetOk) failed.push('HOLD_PAIR_APPLY_SET_CHANGED');
  if (input.commit_ack_class === 'COMMIT_ACK_AMBIGUOUS' || input.commit_ack_class === 'UNKNOWN') {
    failed.push('HOLD_PAIR_AMBIGUOUS_COMMIT_NO_RETRY');
  }
  if (input.history_gap || input.observation_stop_required) {
    failed.push('HOLD_PAIR_OBSERVATION_HOLD');
  }
  const version = input.observed_required_apply_versions[0] ?? null;
  const versionEligible =
    input.observed_required_apply_versions.length > 0 &&
    version !== null &&
    validatePairVersionApprovedForExecution(version, [version]);
  if (input.observed_required_apply_versions.length > 0 && !versionEligible) {
    failed.push('HOLD_PAIR_NEXT_VERSION_INELIGIBLE');
  }
  if (version !== null && input.human_production_migration_apply_authorized === true) {
    if (
      authorityBinding &&
      authorityBinding.approved_next_version &&
      authorityBinding.approved_next_version !== version
    ) {
      failed.push('HOLD_PAIR_AUTHORITY_NEXT_VERSION_MISMATCH');
    }
    if (
      authorityBinding &&
      typeof input.pair_registry_sha256 === 'string' &&
      authorityBinding.pair_registry_sha256 !== input.pair_registry_sha256
    ) {
      failed.push('HOLD_PAIR_REGISTRY_SHA_MISMATCH');
    }
    const sessionId = input.traffic_executor_session_id;
    const wallMs = input.apply_wall_clock_ms;
    if (typeof sessionId !== 'string' || typeof wallMs !== 'number') {
      failed.push('HOLD_PAIR_TRAFFIC_EXECUTION_BINDING_MISSING');
    } else {
      failed.push(
        ...validatePairProductionTrafficProtectionEvidence({
          exact_version: version,
          evidence: input.traffic_protection_evidence ?? null,
          executor_session_id: sessionId,
          apply_wall_clock_ms: wallMs,
        }),
      );
    }
  }
  const flags = [...new Set(failed)];
  const preconditions_consistent = identityOk && postcheckOk && applySetOk;
  if (flags.length > 0) {
    return freezePairProductionDecision({
      production_apply_established: false,
      production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND',
      action: 'STOP',
      version: null,
      next_version_eligible: false,
      preconditions_consistent,
      failed_flags: flags,
      binding: null,
    });
  }
  if (!seal) {
    return freezePairProductionDecision({
      production_apply_established: false,
      production_authorization: 'HOLD_RUNTIME_CATALOG_UNBOUND',
      action: 'STOP',
      version: null,
      next_version_eligible: false,
      preconditions_consistent,
      failed_flags: ['HOLD_PAIR_PRODUCTION_LIVE_SESSION_SEAL_ABSENT'],
      binding: null,
    });
  }
  const bindingBase = {
    approved_preflight_identity: input.approved_preflight_identity,
    approved_required_apply_versions: Object.freeze([...input.approved_required_apply_versions]),
    registry_sha256: seal.registry_sha256,
    exact_version: null as string | null,
    seal_bundle_material_sha256: seal.acquisition_bundle.bundle_material_sha256,
    manifest_preflight_sha256: seal.acquisition_bundle.manifest_preflight_sha256,
    manifest_postcheck_sha256: seal.acquisition_bundle.manifest_postcheck_sha256,
  };
  if (input.observed_required_apply_versions.length === 0) {
    const completeBinding: PairProductionDecisionBinding = Object.freeze({
      ...bindingBase,
      decision_material_sha256: computePairProductionDecisionMaterialSha256(bindingBase),
    });
    const complete = freezePairProductionDecision({
      production_apply_established: true,
      production_authorization: 'AUTHORIZED_ONE_VERSION',
      action: 'COMPLETE',
      version: null,
      next_version_eligible: false,
      preconditions_consistent: true,
      failed_flags: [],
      binding: completeBinding,
    });
    PAIR_PRODUCTION_ISSUED_DECISIONS.add(complete);
    return complete;
  }
  const applyBindingBase = {
    ...bindingBase,
    exact_version: version,
  };
  const applyBinding: PairProductionDecisionBinding = Object.freeze({
    ...applyBindingBase,
    decision_material_sha256: computePairProductionDecisionMaterialSha256(applyBindingBase),
  });
  const applyOne = freezePairProductionDecision({
    production_apply_established: true,
    production_authorization: 'AUTHORIZED_ONE_VERSION',
    action: 'APPLY_ONE',
    version,
    next_version_eligible: true,
    preconditions_consistent: true,
    failed_flags: [],
    binding: applyBinding,
  });
  PAIR_PRODUCTION_ISSUED_DECISIONS.add(applyOne);
  return applyOne;
}

export type PairProductionPostCommitVerification = 'NOT_RUN' | 'PASS' | 'FAIL';

export type PairProductionOneVersionApplyResult =
  | {
      ok: true;
      commit_ack_class: 'DEFINITIVE_COMMIT_ACK';
      post_commit_verification: 'PASS';
      version: string;
      live_socket_opened: boolean;
      statements_applied: number;
      history_recorded: true;
    }
  | {
      ok: false;
      commit_ack_class:
        | 'DEFINITIVE_COMMIT_ACK'
        | 'COMMIT_ACK_AMBIGUOUS'
        | 'NOT_STARTED'
        | 'UNKNOWN';
      post_commit_verification: PairProductionPostCommitVerification;
      failed_flags: string[];
      live_socket_opened: boolean;
    };

async function verifyPairProductionAppliedHistoryRow(
  client: ExecutionPgClient,
  version: string,
  migration_name: string,
): Promise<{ ok: true } | { ok: false; failed_flags: string[] }> {
  const history = await client.query(
    `SELECT version, name
     FROM supabase_migrations.schema_migrations
     WHERE version = $1`,
    [version],
  );
  if (history.rowCount !== 1 || !history.rows[0]) {
    return { ok: false, failed_flags: ['HOLD_PAIR_PRE_COMMIT_HISTORY_MISSING'] };
  }
  if (String(history.rows[0].version) !== version) {
    return { ok: false, failed_flags: ['HOLD_PAIR_PRE_COMMIT_HISTORY_VERSION_MISMATCH'] };
  }
  if (String(history.rows[0].name ?? '') !== migration_name) {
    return { ok: false, failed_flags: ['HOLD_PAIR_PRE_COMMIT_HISTORY_NAME_MISMATCH'] };
  }
  return { ok: true };
}

function verifyPairProductionDecisionBindingIntact(
  decision: PairProductionMigrationStepDecision,
  seal: PairProductionSealedSession,
): string[] {
  const failed: string[] = [];
  const binding = decision.binding;
  if (!binding) {
    failed.push('HOLD_PAIR_PRODUCTION_DECISION_BINDING_ABSENT');
    return failed;
  }
  const recomputed = computePairProductionDecisionMaterialSha256({
    approved_preflight_identity: binding.approved_preflight_identity,
    approved_required_apply_versions: binding.approved_required_apply_versions,
    registry_sha256: binding.registry_sha256,
    exact_version: binding.exact_version,
    seal_bundle_material_sha256: binding.seal_bundle_material_sha256,
    manifest_preflight_sha256: binding.manifest_preflight_sha256,
    manifest_postcheck_sha256: binding.manifest_postcheck_sha256,
  });
  if (recomputed !== binding.decision_material_sha256) {
    failed.push('HOLD_PAIR_PRODUCTION_DECISION_BINDING_TAMPERED');
  }
  if (binding.exact_version !== decision.version) {
    failed.push('HOLD_PAIR_DECISION_VERSION_MISMATCH');
  }
  if (binding.seal_bundle_material_sha256 !== seal.acquisition_bundle.bundle_material_sha256) {
    failed.push('HOLD_PAIR_PRODUCTION_SEAL_BINDING_MISMATCH');
  }
  if (binding.registry_sha256 !== seal.registry_sha256) {
    failed.push('HOLD_PAIR_REGISTRY_SHA_MISMATCH');
  }
  if (
    binding.manifest_preflight_sha256 !== seal.acquisition_bundle.manifest_preflight_sha256 ||
    binding.manifest_postcheck_sha256 !== seal.acquisition_bundle.manifest_postcheck_sha256
  ) {
    failed.push('HOLD_PAIR_OBSERVATION_SQL_EXECUTED_SHA_MISMATCH');
  }
  if (
    binding.approved_preflight_identity !==
    seal.acquisition_bundle.preflight_sql_row.pair_observed_preflight_identity
  ) {
    failed.push('HOLD_PAIR_STALE_PREFLIGHT');
  }
  if (
    rejectApplySetChangedAfterApproval(
      binding.approved_required_apply_versions,
      seal.acquisition_bundle.preflight_sql_row.pair_required_apply_versions,
    )
  ) {
    failed.push('HOLD_PAIR_APPLY_SET_CHANGED');
  }
  return failed;
}

/**
 * Locked observe→mutate→verify cycle on an already-connected client.
 * Advisory xact lock covers fresh preflight through COMMIT.
 */
export async function runPairProductionLockedOneVersionApply(input: {
  client: ExecutionPgClient;
  binding: PairProductionDecisionBinding;
  apply_plan: {
    version: string;
    migration_name: string;
    statements: readonly string[];
    history_insert_sql: typeof HISTORY_INSERT_SQL_METADATA;
  };
  execution_latch?: {
    readonly latch_root: string;
    readonly authority_json_path?: string | null;
    readonly authority_material_sha256: string;
    readonly execution_nonce_hash: string;
  };
  ddl_boundary_traffic_protection?: {
    readonly evidence: PairProductionTrafficProtectionEvidence | null;
    readonly executor_session_id: string;
  };
  authority_expires_at_ms?: number;
  nowMs?: () => number;
  mutation_wall_clock_ms?: number;
  root?: string;
}): Promise<PairProductionOneVersionApplyResult> {
  const root = input.root ?? process.cwd();
  const applyPlan = input.apply_plan;
  const binding = input.binding;
  let commit_ack_class: PairProductionOneVersionApplyResult['commit_ack_class'] = 'NOT_STARTED';
  let commit_sent = false;
  try {
    await input.client.begin();
    await input.client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await input.client.query(PAIR_PRODUCTION_MIGRATION_ADVISORY_LOCK_SQL);
    const fresh = await runPairProductionObservationSqlOnClient(
      input.client,
      root,
      'within_transaction',
    );
    if (!fresh.ok) {
      try {
        await input.client.rollback();
      } catch {
        /* ignore */
      }
      return {
        ok: false,
        commit_ack_class: 'NOT_STARTED',
        post_commit_verification: 'NOT_RUN',
        failed_flags: fresh.failed_flags,
        live_socket_opened: false,
      };
    }
    const boundaryFailed: string[] = [];
    if (fresh.executed_preflight_sha256 !== binding.manifest_preflight_sha256) {
      boundaryFailed.push('HOLD_PAIR_OBSERVATION_SQL_PREFLIGHT_SHA_MISMATCH');
    }
    if (fresh.executed_postcheck_sha256 !== binding.manifest_postcheck_sha256) {
      boundaryFailed.push('HOLD_PAIR_OBSERVATION_SQL_POSTCHECK_SHA_MISMATCH');
    }
    if (fresh.preflight.pair_observed_preflight_identity !== binding.approved_preflight_identity) {
      boundaryFailed.push('HOLD_PAIR_STALE_PREFLIGHT');
    }
    if (fresh.postcheck_identity !== binding.approved_preflight_identity) {
      boundaryFailed.push('HOLD_PAIR_PREFLIGHT_POSTCHECK_IDENTITY_DIVERGE');
    }
    if (
      rejectApplySetChangedAfterApproval(
        binding.approved_required_apply_versions,
        fresh.preflight.pair_required_apply_versions,
      )
    ) {
      boundaryFailed.push('HOLD_PAIR_APPLY_SET_CHANGED');
    }
    const registrySha = computePairRegistrySha256(buildPairMigrationRegistryFromFiles(root));
    if (registrySha !== binding.registry_sha256) {
      boundaryFailed.push('HOLD_PAIR_REGISTRY_SHA_MISMATCH');
    }
    if (fresh.preflight.pair_required_apply_versions[0] !== applyPlan.version) {
      boundaryFailed.push('HOLD_PAIR_NEXT_VERSION_INELIGIBLE');
    }
    if (binding.exact_version !== applyPlan.version) {
      boundaryFailed.push('HOLD_PAIR_DECISION_VERSION_MISMATCH');
    }
    const trafficBinding = input.ddl_boundary_traffic_protection;
    if (!trafficBinding) {
      boundaryFailed.push('HOLD_PAIR_DDL_BOUNDARY_TRAFFIC_BINDING_MISSING');
    } else {
      const ddlBoundaryWallMs = input.nowMs?.() ?? Date.now();
      if (input.authority_expires_at_ms !== undefined && Date.now() >= input.authority_expires_at_ms) {
        boundaryFailed.push('HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_TIME');
      }
      boundaryFailed.push(
        ...validatePairProductionTrafficProtectionEvidence({
          exact_version: applyPlan.version,
          evidence: trafficBinding.evidence,
          executor_session_id: trafficBinding.executor_session_id,
          apply_wall_clock_ms: ddlBoundaryWallMs,
        }),
      );
    }
    if (boundaryFailed.length > 0) {
      try {
        await input.client.rollback();
      } catch {
        /* ignore */
      }
      return {
        ok: false,
        commit_ack_class: 'NOT_STARTED',
        post_commit_verification: 'NOT_RUN',
        failed_flags: [...new Set(boundaryFailed)],
        live_socket_opened: false,
      };
    }

    for (const statement of applyPlan.statements) {
      await input.client.query(statement);
    }
    await input.client.query(applyPlan.history_insert_sql, [
      applyPlan.version,
      [...applyPlan.statements],
      applyPlan.migration_name,
    ]);
    const historyCheck = await verifyPairProductionAppliedHistoryRow(
      input.client,
      applyPlan.version,
      applyPlan.migration_name,
    );
    if (!historyCheck.ok) {
      try {
        await input.client.rollback();
      } catch {
        /* ignore */
      }
      return {
        ok: false,
        commit_ack_class: 'NOT_STARTED',
        post_commit_verification: 'NOT_RUN',
        failed_flags: historyCheck.failed_flags,
        live_socket_opened: false,
      };
    }
    const preCommitObs = await runPairProductionObservationSqlOnClient(
      input.client,
      root,
      'within_transaction',
    );
    if (!preCommitObs.ok) {
      try {
        await input.client.rollback();
      } catch {
        /* ignore */
      }
      return {
        ok: false,
        commit_ack_class: 'NOT_STARTED',
        post_commit_verification: 'NOT_RUN',
        failed_flags: [
          'HOLD_PAIR_PRE_COMMIT_OBJECT_CONTRACT_UNPROVEN',
          ...preCommitObs.failed_flags,
        ],
        live_socket_opened: false,
      };
    }
    const preCommitEval = evaluatePairProductionOneVersionPostcondition({
      applied_version: applyPlan.version,
      observation: preCommitObs.preflight,
    });
    if (!preCommitEval.ok) {
      try {
        await input.client.rollback();
      } catch {
        /* ignore */
      }
      return {
        ok: false,
        commit_ack_class: 'NOT_STARTED',
        post_commit_verification: 'NOT_RUN',
        failed_flags: [
          'HOLD_PAIR_PRE_COMMIT_OBJECT_CONTRACT_FAILED',
          ...preCommitEval.failed_flags,
        ],
        live_socket_opened: false,
      };
    }

    if (input.execution_latch) {
      recordPairProductionCommitAttemptPending({
        latch_root: input.execution_latch.latch_root,
        authority_material_sha256: input.execution_latch.authority_material_sha256,
        execution_nonce_hash: input.execution_latch.execution_nonce_hash,
        version: applyPlan.version,
        updated_at_ms: input.mutation_wall_clock_ms ?? Date.now(),
      });
    }
    commit_sent = true;
    const ack = await input.client.commit();
    commit_ack_class = pairProductionHumanCommitAckClassFromTransport(ack.responseClass);
    if (commit_ack_class !== 'DEFINITIVE_COMMIT_ACK') {
      const failedFlags =
        commit_ack_class === 'COMMIT_ACK_AMBIGUOUS' || commit_ack_class === 'UNKNOWN'
          ? ['HOLD_PAIR_AMBIGUOUS_COMMIT_NO_RETRY']
          : ['HOLD_PAIR_COMMIT_DEFINITIVE_ACK_MISSING'];
      if (
        input.execution_latch &&
        (commit_ack_class === 'COMMIT_ACK_AMBIGUOUS' || commit_ack_class === 'UNKNOWN')
      ) {
        latchPairProductionAmbiguousCommitAck({
          execution_nonce_hash: input.execution_latch.execution_nonce_hash,
          authority_material_sha256: input.execution_latch.authority_material_sha256,
          version: applyPlan.version,
          commit_ack_class: commit_ack_class === 'COMMIT_ACK_AMBIGUOUS' ? 'COMMIT_ACK_AMBIGUOUS' : 'UNKNOWN',
          latch_root: input.execution_latch.latch_root,
          authority_json_path: input.execution_latch.authority_json_path,
          latched_at_ms: input.mutation_wall_clock_ms ?? Date.now(),
        });
      }
      return {
        ok: false,
        commit_ack_class,
        post_commit_verification: 'NOT_RUN',
        failed_flags: failedFlags,
        live_socket_opened: false,
      };
    }
    if (input.execution_latch) {
      recordPairProductionCommitAckConfirmedUnverified({
        latch_root: input.execution_latch.latch_root,
        authority_material_sha256: input.execution_latch.authority_material_sha256,
        execution_nonce_hash: input.execution_latch.execution_nonce_hash,
        version: applyPlan.version,
        updated_at_ms: input.mutation_wall_clock_ms ?? Date.now(),
      });
    }

    const postcheck = await runPairProductionObservationSqlOnClient(
      input.client,
      root,
      'standalone_read_only',
    );
    if (!postcheck.ok) {
      return {
        ok: false,
        commit_ack_class: 'DEFINITIVE_COMMIT_ACK',
        post_commit_verification: 'FAIL',
        failed_flags: ['HOLD_PAIR_POST_COMMIT_VERIFICATION_FAILED', ...postcheck.failed_flags],
        live_socket_opened: false,
      };
    }
    const postEval = evaluatePairProductionOneVersionPostcondition({
      applied_version: applyPlan.version,
      observation: postcheck.preflight,
    });
    if (!postEval.ok) {
      return {
        ok: false,
        commit_ack_class: 'DEFINITIVE_COMMIT_ACK',
        post_commit_verification: 'FAIL',
        failed_flags: ['HOLD_PAIR_POST_COMMIT_VERIFICATION_FAILED', ...postEval.failed_flags],
        live_socket_opened: false,
      };
    }
    if (input.execution_latch) {
      clearPairProductionExecutionLatch({
        latch_root: input.execution_latch.latch_root,
        execution_nonce_hash: input.execution_latch.execution_nonce_hash,
        authority_json_path: input.execution_latch.authority_json_path,
      });
    }
    return {
      ok: true,
      commit_ack_class: 'DEFINITIVE_COMMIT_ACK',
      post_commit_verification: 'PASS',
      version: applyPlan.version,
      live_socket_opened: false,
      statements_applied: applyPlan.statements.length,
      history_recorded: true,
    };
  } catch {
    if (commit_ack_class === 'DEFINITIVE_COMMIT_ACK') {
      return {
        ok: false,
        commit_ack_class: 'DEFINITIVE_COMMIT_ACK',
        post_commit_verification: 'FAIL',
        failed_flags: ['HOLD_PAIR_POST_COMMIT_VERIFICATION_FAILED'],
        live_socket_opened: false,
      };
    }
    if (commit_sent) {
      if (input.execution_latch) {
        latchPairProductionAmbiguousCommitAck({
          execution_nonce_hash: input.execution_latch.execution_nonce_hash,
          authority_material_sha256: input.execution_latch.authority_material_sha256,
          version: applyPlan.version,
          commit_ack_class: 'COMMIT_ACK_AMBIGUOUS',
          latch_root: input.execution_latch.latch_root,
          authority_json_path: input.execution_latch.authority_json_path,
          latched_at_ms: input.mutation_wall_clock_ms ?? Date.now(),
        });
      }
      return {
        ok: false,
        commit_ack_class: 'COMMIT_ACK_AMBIGUOUS',
        post_commit_verification: 'NOT_RUN',
        failed_flags: ['HOLD_PAIR_AMBIGUOUS_COMMIT_NO_RETRY'],
        live_socket_opened: false,
      };
    }
    try {
      await input.client.rollback();
    } catch {
      /* ignore */
    }
    return {
      ok: false,
      commit_ack_class: 'NOT_STARTED',
      post_commit_verification: 'NOT_RUN',
      failed_flags: ['HOLD_PAIR_PRODUCTION_LIVE_TRANSPORT_FAILURE'],
      live_socket_opened: false,
    };
  }
}

/**
 * One-version Production apply on the real Session-pooler transport.
 * Migration statements and history insert share one locked transaction.
 * Opens a socket only when `PAIR_PRODUCTION_LIVE_CONNECT_PERMITTED` is true.
 */
export async function executePairProductionOneVersionViaLiveTransport(input: {
  decision: PairProductionMigrationStepDecision;
  sealed_session: PairProductionSealedSession;
  acquisition: ExecutionCredentialAcquisitionResult;
  human_production_migration_apply_authorized: boolean;
  live_connect_session?: PairProductionHumanExecutorLiveConnectSession | null;
  human_executor_synthetic_local_proof?: boolean;
  human_executor_authority_binding?: PairProductionHumanExecutorAuthorityBinding | null;
  pair_production_execution_latch?: {
    readonly latch_root: string;
    readonly authority_json_path?: string | null;
  };
  mutation_wall_clock_ms?: number;
  traffic_protection_evidence?: PairProductionTrafficProtectionEvidence | null;
  traffic_executor_session_id?: string;
  nowMs?: () => number;
  createClient?: typeof createDefaultExecutionPgClient;
  root?: string;
}): Promise<PairProductionOneVersionApplyResult> {
  const failed: string[] = [];
  const root = input.root ?? process.cwd();
  if (input.human_production_migration_apply_authorized !== true) {
    failed.push('HOLD_PAIR_PRODUCTION_APPLY_NOT_HUMAN_AUTHORIZED');
  }
  const authorityBinding = input.human_executor_authority_binding ?? null;
  if (!PAIR_PRODUCTION_ISSUED_DECISIONS.has(input.decision)) {
    failed.push('HOLD_PAIR_PRODUCTION_CALLER_DECISION_FORBIDDEN');
  }
  if (input.decision.action !== 'APPLY_ONE' || !input.decision.version || !input.decision.binding) {
    failed.push('HOLD_PAIR_PRODUCTION_DECISION_NOT_APPLY_ONE');
  }
  const createClientEarly = input.createClient ?? createDefaultExecutionPgClient;
  const usingDefaultLiveClientEarly = createClientEarly === createDefaultExecutionPgClient;
  const seal = input.sealed_session;
  const sealSynthetic = seal.human_executor_synthetic_local_proof === true;
  const sealTrustedProduction = PAIR_PRODUCTION_ISSUED_OBSERVATION_SEALS.has(seal.acquisition_bundle);
  if (sealSynthetic && usingDefaultLiveClientEarly) {
    failed.push('HOLD_PAIR_SYNTHETIC_PROOF_REQUIRES_INJECTED_CLIENT');
  }
  if (!sealSynthetic && !usingDefaultLiveClientEarly) {
    failed.push('HOLD_PAIR_INJECTED_CLIENT_PRODUCTION_APPLY_FORBIDDEN');
  }
  if (sealSynthetic) {
    if (
      input.human_executor_synthetic_local_proof !== true ||
      !authorityBinding ||
      authorityBinding.evidence_class !== 'LOCAL_SYNTHETIC_PROOF'
    ) {
      failed.push('HOLD_PAIR_SYNTHETIC_AUTHORITY_BINDING_REQUIRED');
    }
  } else if (
    !authorityBinding ||
    !pairProductionHumanExecutorAuthorityBindingActive(authorityBinding) ||
    authorityBinding.evidence_class !== 'PRODUCTION_HUMAN_AUTHORITY'
  ) {
    failed.push('HOLD_PAIR_EXECUTOR_AUTHORITY_BINDING_MISSING');
  } else if (!authorityBinding.observation_evidence_bound) {
    failed.push('HOLD_PAIR_EXECUTOR_AUTHORITY_OBSERVATION_NOT_BOUND');
  } else if (
    pairProductionAmbiguousCommitAckBlocksExecutor(
      authorityBinding.execution_nonce_hash,
      input.pair_production_execution_latch?.authority_json_path,
      authorityBinding.authority_material_sha256,
      input.pair_production_execution_latch?.latch_root ?? root,
    )
  ) {
    failed.push('HOLD_PAIR_AMBIGUOUS_COMMIT_NO_RETRY');
  }
  if (
    !PAIR_PRODUCTION_SEALED_SESSIONS.has(seal) ||
    seal.transport_class !== 'LIVE' ||
    seal.transport_evidence_profile !== PAIR_PRODUCTION_TRANSPORT_EVIDENCE_PROFILE
  ) {
    failed.push('HOLD_PAIR_PRODUCTION_LIVE_SESSION_SEAL_ABSENT');
  } else if (sealSynthetic) {
    if (input.human_executor_synthetic_local_proof !== true) {
      failed.push('HOLD_PAIR_SYNTHETIC_PROOF_NOT_AUTHORIZED');
    }
    if (sealTrustedProduction) {
      failed.push('HOLD_PAIR_SYNTHETIC_CANNOT_ELEVATE_PRODUCTION_TRUST');
    }
  } else if (!sealTrustedProduction) {
    failed.push('HOLD_PAIR_PRODUCTION_LIVE_SESSION_SEAL_ABSENT');
  }
  if (
    sealTrustedProduction &&
    computePairObservationBundleMaterialSha256(seal.acquisition_bundle) !==
      seal.acquisition_bundle.bundle_material_sha256
  ) {
    failed.push('HOLD_PAIR_PRODUCTION_SEAL_TAMPERED');
  }
  if (input.decision.binding) {
    failed.push(...verifyPairProductionDecisionBindingIntact(input.decision, seal));
  }
  const liveSession = input.live_connect_session ?? null;
  if (!pairProductionRuntimeLiveConnectPermitted(liveSession, 'APPLY')) {
    failed.push('HOLD_PAIR_PRODUCTION_LIVE_CONNECT_FORBIDDEN');
  }
  if (!input.acquisition.ok) {
    failed.push('HOLD_PAIR_PRODUCTION_CREDENTIAL_ACQUISITION_FAILED');
    return {
      ok: false,
      commit_ack_class: 'NOT_STARTED',
      post_commit_verification: 'NOT_RUN',
      failed_flags: [...new Set(failed)],
      live_socket_opened: false,
    };
  }
  if (!input.traffic_executor_session_id || !input.traffic_protection_evidence) {
    failed.push('HOLD_PAIR_DDL_BOUNDARY_TRAFFIC_BINDING_MISSING');
    input.acquisition.cleanup();
    return {
      ok: false,
      commit_ack_class: 'NOT_STARTED',
      post_commit_verification: 'NOT_RUN',
      failed_flags: [...new Set(failed)],
      live_socket_opened: false,
    };
  }
  const applyPlanRaw = input.decision.version
    ? preparePairProductionOneVersionApplyPlan(input.decision.version, root)
    : ({ ok: false as const, failed_flags: ['HOLD_PAIR_PRODUCTION_DECISION_NOT_APPLY_ONE'] } as const);
  if (!applyPlanRaw.ok) failed.push(...applyPlanRaw.failed_flags);
  if (failed.length > 0 || !applyPlanRaw.ok || !input.decision.binding) {
    input.acquisition.cleanup();
    return {
      ok: false,
      commit_ack_class: 'NOT_STARTED',
      post_commit_verification: 'NOT_RUN',
      failed_flags: [...new Set(failed)],
      live_socket_opened: false,
    };
  }
  const signedExpiry = authorityBinding ? signedProductionBindings.get(authorityBinding) : undefined;
  if (!sealSynthetic) {
    let claimHold: string | null = null;
    if (!authorityBinding || signedExpiry === undefined || signedExpiry <= Date.now()) {
      claimHold = 'HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_REQUIRED';
    } else {
      try {
        const nonceFile = pairProductionAuthorityNonceFile(root, authorityBinding.execution_nonce_hash);
        if (pairProductionAuthorityNonceSpent(nonceFile)) {
          claimHold = 'HOLD_PAIR_PRODUCTION_AUTHORITY_NONCE_USED';
        } else {
          try {
            claimPairProductionAuthorityNonce(nonceFile);
          } catch {
            claimHold = pairProductionAuthorityNonceSpent(nonceFile)
              ? 'HOLD_PAIR_PRODUCTION_AUTHORITY_NONCE_USED'
              : 'HOLD_PAIR_PRODUCTION_AUTHORITY_NONCE_STORAGE';
          }
        }
      } catch {
        claimHold = 'HOLD_PAIR_PRODUCTION_AUTHORITY_NONCE_STORAGE';
      }
    }
    if (claimHold) {
      input.acquisition.cleanup();
      return {
        ok: false, commit_ack_class: 'NOT_STARTED', post_commit_verification: 'NOT_RUN',
        failed_flags: [claimHold], live_socket_opened: false,
      };
    }
  }
  const applyPlan = applyPlanRaw;
  const binding = input.decision.binding;
  let client: ExecutionPgClient | null = null;
  let live_socket_opened = false;
  const createClient = createClientEarly;
  try {
    const secrets = input.acquisition.releaseConnectionSecrets();
    const built = buildPairProductionExecutionPgClientConfig(secrets);
    if (!built.ok) {
      return {
        ok: false,
        commit_ack_class: 'NOT_STARTED',
        post_commit_verification: 'NOT_RUN',
        failed_flags: [...new Set([...failed, ...built.failed_flags])],
        live_socket_opened: false,
      };
    }
    client = createClient(built.config);
    await client.connect();
    live_socket_opened = true;
    const executionLatch =
      authorityBinding && input.pair_production_execution_latch && !sealSynthetic
        ? {
            latch_root: input.pair_production_execution_latch.latch_root,
            authority_json_path: input.pair_production_execution_latch.authority_json_path,
            authority_material_sha256: authorityBinding.authority_material_sha256,
            execution_nonce_hash: authorityBinding.execution_nonce_hash,
          }
        : undefined;
    const cycle = await runPairProductionLockedOneVersionApply({
      client,
      binding,
      apply_plan: {
        version: applyPlan.version,
        migration_name: applyPlan.migration_name,
        statements: applyPlan.statements,
        history_insert_sql: applyPlan.history_insert_sql,
      },
      execution_latch: executionLatch,
      ddl_boundary_traffic_protection:
        input.traffic_executor_session_id && input.traffic_protection_evidence
          ? {
              evidence: input.traffic_protection_evidence,
              executor_session_id: input.traffic_executor_session_id,
            }
          : undefined,
      authority_expires_at_ms: signedExpiry,
      nowMs: input.nowMs,
      mutation_wall_clock_ms: input.mutation_wall_clock_ms,
      root,
    });
    if (cycle.ok) {
      return {
        ok: true,
        commit_ack_class: 'DEFINITIVE_COMMIT_ACK',
        post_commit_verification: 'PASS',
        version: cycle.version,
        live_socket_opened: true,
        statements_applied: cycle.statements_applied,
        history_recorded: true,
      };
    }
    return {
      ok: false,
      commit_ack_class: cycle.commit_ack_class,
      post_commit_verification: cycle.post_commit_verification,
      failed_flags: cycle.failed_flags,
      live_socket_opened: true,
    };
  } catch {
    return {
      ok: false,
      commit_ack_class: 'NOT_STARTED',
      post_commit_verification: 'NOT_RUN',
      failed_flags: ['HOLD_PAIR_PRODUCTION_LIVE_TRANSPORT_FAILURE'],
      live_socket_opened,
    };
  } finally {
    input.acquisition.cleanup();
    if (client) {
      try {
        await client.close();
      } catch {
        /* ignore */
      }
    }
  }
}

/** @deprecated Use executePairProductionOneVersionViaLiveTransport. Mock apply is forbidden. */
export async function executePairProductionOneVersionViaTransport(input: {
  decision: PairProductionMigrationStepDecision;
  sealed_session: PairProductionSealedSession;
  acquisition?: ExecutionCredentialAcquisitionResult;
  human_production_migration_apply_authorized?: boolean;
  root?: string;
  apply_version?: (version: string) => Promise<void>;
}): Promise<PairProductionOneVersionApplyResult> {
  if (typeof input.apply_version === 'function') {
    return {
      ok: false,
      commit_ack_class: 'NOT_STARTED',
      post_commit_verification: 'NOT_RUN',
      failed_flags: ['HOLD_PAIR_PRODUCTION_CALLER_CALLBACK_FORBIDDEN'],
      live_socket_opened: false,
    };
  }
  if (!input.acquisition) {
    return {
      ok: false,
      commit_ack_class: 'NOT_STARTED',
      post_commit_verification: 'NOT_RUN',
      failed_flags: ['HOLD_PAIR_PRODUCTION_CREDENTIAL_ACQUISITION_FAILED'],
      live_socket_opened: false,
    };
  }
  return executePairProductionOneVersionViaLiveTransport({
    decision: input.decision,
    sealed_session: input.sealed_session,
    acquisition: input.acquisition,
    human_production_migration_apply_authorized: input.human_production_migration_apply_authorized === true,
    root: input.root,
  });
}

/**
 * Known provider/control catalog. Not a default "disable everything" prescription.
 * `derivePairProtectedCutoverControls` selects only unproven/unsafe paths.
 */
export const PAIR_PRODUCTION_PROVIDER_CUTOVER_CONTROLS = [
  'STRIPE_DASHBOARD_PRODUCTION_WEBHOOK_ENDPOINT_DISABLE',
  'CLERK_DASHBOARD_PRODUCTION_USER_DELETED_WEBHOOK_DISABLE',
  'STRIPE_DASHBOARD_PAUSE_NEW_COMPATIBILITY_CHECKOUT',
  'DRAIN_IN_FLIGHT_STRIPE_WEBHOOK_DELIVERIES',
  'HOLD_UNPROCESSED_STRIPE_EVENTS_NO_REPLAY_UNTIL_POSTCHECK',
  'HOLD_FAILED_FULFILLMENT_RECOVERY_UNTIL_POSTCHECK',
  'HOLD_CLERK_USER_DELETED_DURING_P4_P5_WINDOW_ONLY',
  'DRAIN_STRIPE_FULFILL_DURING_P3_P4_BODY_REPLACE_ONLY',
] as const;

export type PairProductionProviderCutoverControl =
  (typeof PAIR_PRODUCTION_PROVIDER_CUTOVER_CONTROLS)[number];

/** Production@review-baseline blob pins for HTTP route identity (not candidate HEAD). */
export const PAIR_PRODUCTION_HTTP_ROUTE_BLOB_PINS = {
  stripe_webhook_route: '577a3d22ac81bdf8084cae214cf0b479ec34ac45',
  clerk_webhook_route: 'a294b9297cdfaadca5b2f1b993ea7a6d2f4f4a65',
  compatibility_checkout_fulfillment: '91d846ffab8fb9ed8b5cb60f6d3cfe38d7c393ab',
  compatibility_checkout_route: 'ddd87bc2bc0aade68688989c1f4a4e344ea19551',
  compatibility_commerce_db: 'f8e2f00557a6c294838214f9d3530f5b4bcadea4',
} as const;

export const PAIR_PRODUCTION_FAILED_FULFILLMENT_RECOVERY_PERMITTED = false as const;

export const PAIR_OPERATIONAL_PATH_VERDICTS = [
  'PROVEN_SAFE',
  'UNPROVEN',
  'INCOMPATIBLE',
  'WINDOW_UNSAFE',
] as const;
export type PairOperationalPathVerdict = (typeof PAIR_OPERATIONAL_PATH_VERDICTS)[number];

export const PAIR_OPERATIONAL_OLD_APP_NEW_SCHEMA_STATES = [
  'PROVEN',
  'CANDIDATE_UNPROVEN',
  'INCOMPATIBLE',
] as const;
export type PairOperationalOldAppNewSchemaState =
  (typeof PAIR_OPERATIONAL_OLD_APP_NEW_SCHEMA_STATES)[number];

/**
 * LOCAL disposable / synthetic operational evidence for Production app @ review baseline.
 * Catalog observation alone must not populate PROVEN_SAFE.
 */
export type PairOperationalCompatibilityEvidence = {
  readonly production_app_commit: typeof PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT;
  readonly evidence_class: 'LOCAL_DISPOSABLE_SYNTHETIC';
  readonly checkout_create_attach_after_pair2: PairOperationalPathVerdict;
  readonly checkout_create_attach_final: PairOperationalPathVerdict;
  readonly incomplete_session_attach_final: PairOperationalPathVerdict;
  readonly fulfill_after_pair3: PairOperationalPathVerdict;
  readonly fulfill_after_pair4: PairOperationalPathVerdict;
  readonly fulfill_idempotent_final: PairOperationalPathVerdict;
  readonly deletion_without_pair_consult_final: PairOperationalPathVerdict;
  readonly deletion_with_pair_send_commits_p4_window: PairOperationalPathVerdict;
  readonly deletion_with_pair_send_commits_after_p5: PairOperationalPathVerdict;
  readonly deletion_thread_delete_p4_window: PairOperationalPathVerdict;
  readonly deletion_thread_delete_after_p5: PairOperationalPathVerdict;
  readonly candidate_slot_acquire_final: PairOperationalPathVerdict;
};

export type PairOperationalCompatibilityAssessment = {
  readonly production_app_commit: typeof PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT;
  readonly operational_old_app_new_schema: PairOperationalOldAppNewSchemaState;
  readonly checkout_safety: PairOperationalPathVerdict;
  readonly fulfillment_safety: PairOperationalPathVerdict;
  readonly account_deletion_safety: PairOperationalPathVerdict;
  readonly partial_migration_window_safety: 'WINDOW_UNSAFE';
  readonly final_schema_compatibility: PairOperationalPathVerdict;
  readonly candidate_app_final_schema: PairOperationalPathVerdict;
  readonly protected_cutover_required: boolean;
  readonly required_controls: readonly PairProductionProviderCutoverControl[];
  readonly hold_reasons: readonly string[];
  readonly migrate_then_deploy_operationally_supported: boolean;
  readonly runtime_operational_green: boolean;
};

function worstOperationalVerdict(
  values: readonly PairOperationalPathVerdict[],
): PairOperationalPathVerdict {
  if (values.includes('INCOMPATIBLE')) return 'INCOMPATIBLE';
  if (values.includes('WINDOW_UNSAFE')) return 'WINDOW_UNSAFE';
  if (values.includes('UNPROVEN')) return 'UNPROVEN';
  return 'PROVEN_SAFE';
}

/** Path-scoped cutover: proven-safe routes do not inherit blanket webhook disable. */
export function derivePairProtectedCutoverControls(assessment: {
  readonly checkout_safety: PairOperationalPathVerdict;
  readonly fulfillment_safety: PairOperationalPathVerdict;
  readonly account_deletion_safety: PairOperationalPathVerdict;
  readonly partial_migration_window_safety: 'WINDOW_UNSAFE' | PairOperationalPathVerdict;
  readonly deletion_with_pair_send_commits_p4_window?: PairOperationalPathVerdict;
  readonly fulfill_body_replace_window?: PairOperationalPathVerdict;
}): readonly PairProductionProviderCutoverControl[] {
  const required: PairProductionProviderCutoverControl[] = [];
  const push = (control: PairProductionProviderCutoverControl) => {
    if (!required.includes(control)) required.push(control);
  };

  if (assessment.checkout_safety !== 'PROVEN_SAFE') {
    push('STRIPE_DASHBOARD_PAUSE_NEW_COMPATIBILITY_CHECKOUT');
  }
  if (assessment.fulfillment_safety === 'INCOMPATIBLE' || assessment.fulfillment_safety === 'UNPROVEN') {
    push('STRIPE_DASHBOARD_PRODUCTION_WEBHOOK_ENDPOINT_DISABLE');
    push('DRAIN_IN_FLIGHT_STRIPE_WEBHOOK_DELIVERIES');
    push('HOLD_UNPROCESSED_STRIPE_EVENTS_NO_REPLAY_UNTIL_POSTCHECK');
    push('HOLD_FAILED_FULFILLMENT_RECOVERY_UNTIL_POSTCHECK');
  } else if (
    assessment.fulfill_body_replace_window === 'WINDOW_UNSAFE' ||
    assessment.partial_migration_window_safety === 'WINDOW_UNSAFE'
  ) {
    push('DRAIN_STRIPE_FULFILL_DURING_P3_P4_BODY_REPLACE_ONLY');
    push('HOLD_FAILED_FULFILLMENT_RECOVERY_UNTIL_POSTCHECK');
  }

  if (assessment.account_deletion_safety === 'INCOMPATIBLE' || assessment.account_deletion_safety === 'UNPROVEN') {
    push('CLERK_DASHBOARD_PRODUCTION_USER_DELETED_WEBHOOK_DISABLE');
  } else if (
    assessment.deletion_with_pair_send_commits_p4_window === 'WINDOW_UNSAFE' ||
    assessment.account_deletion_safety === 'WINDOW_UNSAFE'
  ) {
    push('HOLD_CLERK_USER_DELETED_DURING_P4_P5_WINDOW_ONLY');
  }

  return required;
}

export function assessPairOperationalCompatibilityFromEvidence(
  evidence: PairOperationalCompatibilityEvidence,
): PairOperationalCompatibilityAssessment {
  if (evidence.production_app_commit !== PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT) {
    return {
      production_app_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
      operational_old_app_new_schema: 'CANDIDATE_UNPROVEN',
      checkout_safety: 'UNPROVEN',
      fulfillment_safety: 'UNPROVEN',
      account_deletion_safety: 'UNPROVEN',
      partial_migration_window_safety: 'WINDOW_UNSAFE',
      final_schema_compatibility: 'UNPROVEN',
      candidate_app_final_schema: 'UNPROVEN',
      protected_cutover_required: true,
      required_controls: [
        'STRIPE_DASHBOARD_PAUSE_NEW_COMPATIBILITY_CHECKOUT',
        'STRIPE_DASHBOARD_PRODUCTION_WEBHOOK_ENDPOINT_DISABLE',
        'CLERK_DASHBOARD_PRODUCTION_USER_DELETED_WEBHOOK_DISABLE',
        'DRAIN_IN_FLIGHT_STRIPE_WEBHOOK_DELIVERIES',
        'HOLD_UNPROCESSED_STRIPE_EVENTS_NO_REPLAY_UNTIL_POSTCHECK',
        'HOLD_FAILED_FULFILLMENT_RECOVERY_UNTIL_POSTCHECK',
      ],
      hold_reasons: ['HOLD_PAIR_OPERATIONAL_PRODUCTION_APP_COMMIT_MISMATCH'],
      migrate_then_deploy_operationally_supported: false,
      runtime_operational_green: false,
    };
  }

  const checkout_safety = worstOperationalVerdict([
    evidence.checkout_create_attach_after_pair2,
    evidence.checkout_create_attach_final,
    evidence.incomplete_session_attach_final,
  ]);
  const fulfillment_safety = worstOperationalVerdict([
    evidence.fulfill_after_pair3,
    evidence.fulfill_after_pair4,
    evidence.fulfill_idempotent_final,
  ]);
  const account_deletion_safety = worstOperationalVerdict([
    evidence.deletion_without_pair_consult_final,
    evidence.deletion_with_pair_send_commits_p4_window,
    evidence.deletion_with_pair_send_commits_after_p5,
    evidence.deletion_thread_delete_after_p5,
  ]);
  const final_schema_compatibility = worstOperationalVerdict([
    evidence.checkout_create_attach_final,
    evidence.incomplete_session_attach_final,
    evidence.fulfill_idempotent_final,
    evidence.deletion_without_pair_consult_final,
    evidence.deletion_with_pair_send_commits_after_p5,
    evidence.deletion_thread_delete_after_p5,
  ]);
  const candidate_app_final_schema = evidence.candidate_slot_acquire_final;

  const hold_reasons: string[] = [];
  if (checkout_safety !== 'PROVEN_SAFE') hold_reasons.push('HOLD_PAIR_CHECKOUT_OPERATIONAL_UNPROVEN');
  if (fulfillment_safety !== 'PROVEN_SAFE') hold_reasons.push('HOLD_PAIR_FULFILLMENT_OPERATIONAL_UNPROVEN');
  if (account_deletion_safety === 'INCOMPATIBLE') {
    hold_reasons.push('HOLD_PAIR_DELETION_OPERATIONAL_INCOMPATIBLE');
  } else if (account_deletion_safety !== 'PROVEN_SAFE') {
    hold_reasons.push('HOLD_PAIR_DELETION_OPERATIONAL_UNPROVEN');
  }
  if (evidence.deletion_thread_delete_p4_window === 'WINDOW_UNSAFE') {
    hold_reasons.push('HOLD_PAIR_P4_P5_DELETION_FK_RESTRICT');
  }
  if (evidence.fulfill_after_pair3 === 'PROVEN_SAFE' || evidence.fulfill_after_pair4 === 'PROVEN_SAFE') {
    hold_reasons.push('HOLD_PAIR_P3_FULFILL_CONCURRENCY_WINDOW');
  }
  hold_reasons.push('HOLD_PAIR_MIGRATION_IN_PROGRESS');
  if (final_schema_compatibility === 'INCOMPATIBLE') {
    hold_reasons.push('HOLD_PAIR_OPERATIONAL_INCOMPATIBLE');
  }
  if (candidate_app_final_schema !== 'PROVEN_SAFE') {
    hold_reasons.push('HOLD_PAIR_CANDIDATE_APP_FINAL_SCHEMA_UNPROVEN');
  }

  const operational_old_app_new_schema: PairOperationalOldAppNewSchemaState =
    final_schema_compatibility === 'INCOMPATIBLE'
      ? 'INCOMPATIBLE'
      : final_schema_compatibility === 'PROVEN_SAFE' &&
          checkout_safety === 'PROVEN_SAFE' &&
          fulfillment_safety === 'PROVEN_SAFE' &&
          (account_deletion_safety === 'PROVEN_SAFE' ||
            account_deletion_safety === 'WINDOW_UNSAFE')
        ? 'PROVEN'
        : 'CANDIDATE_UNPROVEN';

  const base = {
    checkout_safety,
    fulfillment_safety,
    account_deletion_safety,
    partial_migration_window_safety: 'WINDOW_UNSAFE' as const,
    deletion_with_pair_send_commits_p4_window: evidence.deletion_with_pair_send_commits_p4_window,
    fulfill_body_replace_window: 'WINDOW_UNSAFE' as const,
    hold_reasons,
  };
  const required_controls = derivePairProtectedCutoverControls(base);
  const protected_cutover_required = required_controls.length > 0;
  const migrate_then_deploy_operationally_supported =
    operational_old_app_new_schema === 'PROVEN' && candidate_app_final_schema === 'PROVEN_SAFE';
  const runtime_operational_green =
    operational_old_app_new_schema === 'PROVEN' && final_schema_compatibility === 'PROVEN_SAFE';

  return {
    production_app_commit: evidence.production_app_commit,
    operational_old_app_new_schema,
    checkout_safety,
    fulfillment_safety,
    account_deletion_safety,
    partial_migration_window_safety: 'WINDOW_UNSAFE',
    final_schema_compatibility,
    candidate_app_final_schema,
    protected_cutover_required,
    required_controls,
    hold_reasons: [...new Set(hold_reasons)],
    migrate_then_deploy_operationally_supported,
    runtime_operational_green,
  };
}

export type PairCutoverControlMechanismClass =
  | 'IN_APP_EXECUTABLE_GATE'
  | 'PROVIDER_DASHBOARD_ONLY'
  | 'PROCEDURAL_ABSENCE_OF_TOOLING'
  | 'ABSENT';

export type PairCutoverControlMechanismAssessment = {
  readonly control: PairProductionProviderCutoverControl;
  readonly mechanism_class: PairCutoverControlMechanismClass;
  readonly in_app_executable_on_live_production: false;
  readonly machine_verifiable_without_provider_mutation: boolean;
  readonly provider_mutation_required_to_activate: boolean;
  readonly concrete_operation: string;
  readonly usable_for_cutover_green: false;
  readonly blocker: string;
};

export type PairCutoverMechanismInventory = {
  readonly selected_solution: typeof PAIR_SELECTED_CUTOVER_SOLUTION;
  readonly production_app_commit: typeof PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT;
  readonly draft_pr_cannot_protect_live_production: true;
  readonly controls: readonly PairCutoverControlMechanismAssessment[];
  readonly all_usable_for_green: false;
  readonly stop_required: true;
  readonly human_decision_required: true;
  readonly failed_fulfillment_recovery_permitted: typeof PAIR_PRODUCTION_FAILED_FULFILLMENT_RECOVERY_PERMITTED;
  readonly unresolved_conditions: readonly string[];
};

/**
 * Inventory live Production protection for the three remaining path-scoped controls.
 * Abstract control names / Human attestation alone never set usable_for_cutover_green.
 */
export function assessPairCutoverControlMechanisms(
  root = process.cwd(),
): PairCutoverMechanismInventory {
  const stripe = gitShowAtCommit(
    root,
    PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
    'app/api/stripe/webhook/route.ts',
  );
  const clerk = gitShowAtCommit(
    root,
    PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
    'app/api/clerk/webhook/route.ts',
  );
  const hasStripeKill =
    stripe?.includes('PAIR_PRODUCTION') === true ||
    stripe?.includes('M55_PAIR_CUTOVER') === true ||
    stripe?.includes('DRAIN_STRIPE_FULFILL') === true;
  const hasClerkKill =
    clerk?.includes('PAIR_PRODUCTION') === true ||
    clerk?.includes('M55_PAIR_CUTOVER') === true ||
    clerk?.includes('HOLD_CLERK_USER_DELETED') === true;
  const repairCompatScripts = PAIR_MIGRATION_REGISTRY_PATHS.length >= 0; // keep root used
  void repairCompatScripts;
  const compatibilityRecoveryScriptPresent = (() => {
    try {
      const entries = readdirSync(join(root, 'scripts/repair'));
      return entries.some((name) => /compat|compatibility/i.test(name));
    } catch {
      return false;
    }
  })();

  const controls: PairCutoverControlMechanismAssessment[] = [
    {
      control: 'DRAIN_STRIPE_FULFILL_DURING_P3_P4_BODY_REPLACE_ONLY',
      mechanism_class: hasStripeKill ? 'IN_APP_EXECUTABLE_GATE' : 'PROVIDER_DASHBOARD_ONLY',
      in_app_executable_on_live_production: false,
      machine_verifiable_without_provider_mutation: false,
      provider_mutation_required_to_activate: true,
      concrete_operation:
        `Vercel Production Custom Rule ${PAIR_VERCEL_CUTOVER_STRIPE_RULE_NAME}: Deny POST ${PAIR_PRODUCTION_STRIPE_WEBHOOK_URL}; activate before P3/P4 apply; machine-verify edge deny (headers + non-JSON body, not status alone); Stripe deliveries 0; open checkout sessions 0; disable rule after version postcheck (no Replay)`,
      usable_for_cutover_green: false,
      blocker: 'HOLD_PAIR_CUTOVER_DRAIN_REQUIRES_VERCEL_RULE_ACTIVE',
    },
    {
      control: 'HOLD_CLERK_USER_DELETED_DURING_P4_P5_WINDOW_ONLY',
      mechanism_class: hasClerkKill ? 'IN_APP_EXECUTABLE_GATE' : 'PROVIDER_DASHBOARD_ONLY',
      in_app_executable_on_live_production: false,
      machine_verifiable_without_provider_mutation: false,
      provider_mutation_required_to_activate: true,
      concrete_operation:
        `Vercel Production Custom Rule ${PAIR_VERCEL_CUTOVER_CLERK_RULE_NAME}: Deny POST ${PAIR_PRODUCTION_CLERK_WEBHOOK_URL}; activate before P4 apply through P5 postcheck; Clerk deliveries 0; endpoints remain enabled at providers`,
      usable_for_cutover_green: false,
      blocker: 'HOLD_PAIR_CUTOVER_CLERK_HOLD_REQUIRES_VERCEL_RULE_ACTIVE',
    },
    {
      control: 'HOLD_FAILED_FULFILLMENT_RECOVERY_UNTIL_POSTCHECK',
      mechanism_class: compatibilityRecoveryScriptPresent
        ? 'ABSENT'
        : 'PROCEDURAL_ABSENCE_OF_TOOLING',
      in_app_executable_on_live_production: false,
      machine_verifiable_without_provider_mutation: !compatibilityRecoveryScriptPresent,
      provider_mutation_required_to_activate: false,
      concrete_operation:
        'No compatibility failed-fulfillment recovery script under scripts/repair; PAIR_PRODUCTION_FAILED_FULFILLMENT_RECOVERY_PERMITTED=false; do not run DTR repair tooling against Pair checkout sessions until integrated postcheck GREEN',
      usable_for_cutover_green: false,
      blocker: compatibilityRecoveryScriptPresent
        ? 'HOLD_PAIR_COMPAT_RECOVERY_TOOLING_UNGATED'
        : 'HOLD_PAIR_FAILED_FULFILLMENT_HOLD_NEEDS_HUMAN_OPS_ATTESTATION_FORBIDDEN_ALONE',
    },
  ];

  return {
    selected_solution: PAIR_SELECTED_CUTOVER_SOLUTION,
    production_app_commit: PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT,
    draft_pr_cannot_protect_live_production: true,
    controls,
    all_usable_for_green: false,
    stop_required: true,
    human_decision_required: true,
    failed_fulfillment_recovery_permitted: PAIR_PRODUCTION_FAILED_FULFILLMENT_RECOVERY_PERMITTED,
    unresolved_conditions: [
      'HOLD_PAIR_CUTOVER_DRAIN_REQUIRES_VERCEL_RULE_ACTIVE',
      'HOLD_PAIR_CUTOVER_CLERK_HOLD_REQUIRES_VERCEL_RULE_ACTIVE',
      'HOLD_PAIR_PROVIDER_CUTOVER_GO_REQUIRED',
      'HOLD_PAIR_TRAFFIC_CONTROLS_UNCONFIRMED',
    ],
  };
}

export type PairProductionHttpRouteEvidence = {
  readonly production_app_commit: typeof PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT;
  readonly stripe_webhook_blob_matches_production: boolean;
  readonly clerk_webhook_blob_matches_production: boolean;
  readonly fulfill_helper_blob_matches_production: boolean;
  readonly checkout_route_blob_matches_production: boolean;
  readonly checkout_commerce_blob_matches_production: boolean;
  readonly production_checkout_uses_create_attach_not_slot: boolean;
  readonly production_stripe_calls_fulfill_helper: boolean;
  readonly production_clerk_calls_deletion_rpc: boolean;
  readonly http_route_proof_class: 'REUSED_EXISTING_ROUTE_TESTS' | 'UNPROVEN';
  readonly reused_route_test_targets: readonly string[];
  readonly hold_reasons: readonly string[];
};

function gitBlobShaAtCommit(root: string, commit: string, path: string): string | null {
  const result = spawnSync('git', ['--no-replace-objects', 'rev-parse', `${commit}:${path}`], {
    cwd: root,
    encoding: 'utf8',
  });
  if (result.status !== 0) return null;
  return result.stdout.trim();
}

/** HTTP/route identity vs Production commit — distinct from disposable SQL/RPC proof. */
export function assessPairProductionHttpRouteEvidence(
  root = process.cwd(),
): PairProductionHttpRouteEvidence {
  const commit = PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT;
  const stripeBlob = gitBlobShaAtCommit(root, commit, 'app/api/stripe/webhook/route.ts');
  const clerkBlob = gitBlobShaAtCommit(root, commit, 'app/api/clerk/webhook/route.ts');
  const fulfillBlob = gitBlobShaAtCommit(
    root,
    commit,
    'lib/m55/compatibility/compatibilityCheckoutFulfillment.ts',
  );
  const checkoutBlob = gitBlobShaAtCommit(root, commit, 'app/api/compatibility/checkout/route.ts');
  const commerceBlob = gitBlobShaAtCommit(
    root,
    commit,
    'lib/m55/compatibility/compatibilityCommerceDb.ts',
  );
  const headStripe = gitBlobShaAtCommit(root, 'HEAD', 'app/api/stripe/webhook/route.ts');
  const headClerk = gitBlobShaAtCommit(root, 'HEAD', 'app/api/clerk/webhook/route.ts');
  const headFulfill = gitBlobShaAtCommit(
    root,
    'HEAD',
    'lib/m55/compatibility/compatibilityCheckoutFulfillment.ts',
  );

  const stripeSrc = gitShowAtCommit(root, commit, 'app/api/stripe/webhook/route.ts');
  const clerkSrc = gitShowAtCommit(root, commit, 'app/api/clerk/webhook/route.ts');
  const checkoutSrc = gitShowAtCommit(root, commit, 'app/api/compatibility/checkout/route.ts');
  const commerceSrc = gitShowAtCommit(root, commit, 'lib/m55/compatibility/compatibilityCommerceDb.ts');

  const stripe_webhook_blob_matches_production =
    stripeBlob === PAIR_PRODUCTION_HTTP_ROUTE_BLOB_PINS.stripe_webhook_route &&
    stripeBlob === headStripe;
  const clerk_webhook_blob_matches_production =
    clerkBlob === PAIR_PRODUCTION_HTTP_ROUTE_BLOB_PINS.clerk_webhook_route &&
    clerkBlob === headClerk;
  const fulfill_helper_blob_matches_production =
    fulfillBlob === PAIR_PRODUCTION_HTTP_ROUTE_BLOB_PINS.compatibility_checkout_fulfillment &&
    fulfillBlob === headFulfill;
  const checkout_route_blob_matches_production =
    checkoutBlob === PAIR_PRODUCTION_HTTP_ROUTE_BLOB_PINS.compatibility_checkout_route;
  const checkout_commerce_blob_matches_production =
    commerceBlob === PAIR_PRODUCTION_HTTP_ROUTE_BLOB_PINS.compatibility_commerce_db;

  const production_checkout_uses_create_attach_not_slot =
    checkoutSrc?.includes('createCompatibilityPurchaseContext') === true &&
    checkoutSrc?.includes('attachCompatibilityCheckoutSession') === true &&
    commerceSrc?.includes('m55_acquire_compatibility_checkout_create_slot_v1') !== true &&
    checkoutSrc?.includes('m55_acquire_compatibility_checkout_create_slot_v1') !== true;

  const production_stripe_calls_fulfill_helper =
    stripeSrc?.includes('fulfillCompatibilityCheckoutSession') === true;
  const production_clerk_calls_deletion_rpc =
    clerkSrc?.includes("'m55_account_deletion_process_v1'") === true;

  const hold_reasons: string[] = [];
  if (!stripe_webhook_blob_matches_production) {
    hold_reasons.push('HOLD_PAIR_HTTP_STRIPE_ROUTE_NOT_PRODUCTION_IDENTICAL');
  }
  if (!clerk_webhook_blob_matches_production) {
    hold_reasons.push('HOLD_PAIR_HTTP_CLERK_ROUTE_NOT_PRODUCTION_IDENTICAL');
  }
  if (!fulfill_helper_blob_matches_production) {
    hold_reasons.push('HOLD_PAIR_HTTP_FULFILL_HELPER_NOT_PRODUCTION_IDENTICAL');
  }
  if (!production_checkout_uses_create_attach_not_slot) {
    hold_reasons.push('HOLD_PAIR_HTTP_CHECKOUT_PRODUCTION_PATH_UNVERIFIED');
  }

  const reused_route_test_targets = [
    'lib/m55/compatibility/compatibilityPurchaseDeliveryV1.test.ts#paid webhook fulfillment validation',
    'lib/m55/accountDeletionClerkWebhook.local.test.ts#keeps concurrent helper invocations isolated',
    'lib/m55/accountDeletionClerkWebhook.local.test.ts#maps known RPC failures to HTTP 500',
  ] as const;

  const http_route_proof_class =
    hold_reasons.length === 0 &&
    production_stripe_calls_fulfill_helper &&
    production_clerk_calls_deletion_rpc
      ? ('REUSED_EXISTING_ROUTE_TESTS' as const)
      : ('UNPROVEN' as const);

  return {
    production_app_commit: commit,
    stripe_webhook_blob_matches_production,
    clerk_webhook_blob_matches_production,
    fulfill_helper_blob_matches_production,
    checkout_route_blob_matches_production,
    checkout_commerce_blob_matches_production,
    production_checkout_uses_create_attach_not_slot,
    production_stripe_calls_fulfill_helper,
    production_clerk_calls_deletion_rpc,
    http_route_proof_class,
    reused_route_test_targets,
    hold_reasons,
  };
}

export type PairProductionProtectedCutoverAssessment = {
  draft_pr_app_hold_effective_on_live_production: false;
  webhook_disable_alone_insufficient: true;
  app_route_files_not_edited: true;
  signature_compatible_with_pair_migrations: boolean;
  operational_safety: PairOperationalOldAppNewSchemaState | typeof PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA;
  effective_live_production_controls: readonly PairProductionProviderCutoverControl[];
  traffic_controls_confirmed_usable: false;
  traffic_control_confirmation_method: 'VERCEL_CUSTOM_RULES_REQUIRED_UNEXECUTED';
  selected_cutover_solution: typeof PAIR_SELECTED_CUTOVER_SOLUTION;
  separate_human_go_required: true;
  unresolved_conditions: readonly string[];
};

export const PAIR_PRODUCTION_TRAFFIC_GATE_PATHS = [
  'app/api/stripe/webhook/route.ts',
  'app/api/clerk/webhook/route.ts',
  'lib/m55/compatibility/compatibilityCheckoutFulfillment.ts',
] as const;

/**
 * Accepted raw Git diffs against the original reviewed baseline. Each digest
 * covers the exact paths, modes and object IDs, including deletions.
 */
const PAIR_P5_ACCEPTED_PRODUCTION_DELTAS: ReadonlyMap<string, string> = new Map([
  [PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT, createHash('sha256').update('').digest('hex')],
  ['916780bc312710ce9b1332376472e48cd60e0519', '86d9780a5b118f506b77b531c3d5cbec5d288a12556dade5685cda22a809215e'],
  ['53c961424e24dd91b1699c93054f52184378354d', '3271cee208c1cdce77636fc5fa8062a72462bc352721fbcd4aafe67ca803c7da'],
  ['1bc56c4a79f9ae67ddb52e857275de8c947b1ab4', 'd705dbc23818fca303085d238d1f77000b06a8badfc7b65daca10385755215a1'],
  ['9c9e3c789b46a7284f7eb73ca7dcdb6028568ecb', '6f512f9cdf95141ce04791e7f1785c47a9fde684d0aa37365edd7c9a3552924d'],
  ['11b086fc8d5466ea11435c746171b73de0515355', '2fe14ae094965aae923a1470e7658e0cd5707981bb132b1f91c0f4ff0291da6b'],
  ['fff0cdc283093533ae2ee3ab1dae931ad7def1ef', 'c33dda3108cd5ac401dbcdc584a18e630beab8a7f12712a5659347313caef323'],
  ['196ff1e1d1ea5bdb5a09fbbfc60014760cb8c1bf', '9b77cf0f60d1ec8488c25b1269c67f4523552083b0c4fb78d510c6cc5ff7ffb7'],
  ['51793052c6b046dc4ffa58d2bf4712f47b9b71fb', '3ec4daff8f8688e273d2a7898a508c9ed86cf51881aa30692749b4b4b3a6d4bd'],
  // df9ae623: accepted only as 51793052 plus the three R8 proof-capture files.
  // Traffic-gate blobs stay identical to the review baseline.
  ['df9ae6230bf4b5c08236d7e414503c8b8c959671', '5d2e391aa8d1105ca208bb6566f348d27e9165bee2004d86e0b513ddbea9b8d8'],
  // 0713a4d3: accepted only as df9ae623 plus two R8 proof-failure-classification files.
  ['0713a4d3e3860a64b728e091f650ec150b68ad95', 'd4cbe6e31041dfae0b5daa203ec45d55f43281754b692ce866d83090093d3a98'],
  // 72dfaca: accepted only as 0713a4d3 plus two R8 strip-only-compat proof CLI files.
  ['72dfaca96d79aed5db25dffeae927e0aadedefde', '66ed2d815d10c30efa51b66038cfe84cccf01087d2c9aae4e3b3c677e515640d'],
  // 17b3811: accepted only as 72dfaca plus #283 devops handoff CI/test delta (no app routes).
  ['17b3811dd8713ab13ebe93fe6bc92ef4a663b383', '43080f604a1bb1932ac0f791af6ab5c57c3f3948d3e4334a3296e9d410bd5b83'],
]);

export function verifyPairProductionAppIdentityAgainstMain(
  root = process.cwd(),
  mainRef = 'origin/main',
): { ok: true; main_commit: string } | { ok: false; failed_flags: string[] } {
  const baseline = PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT;
  const mainRev = spawnSync('git', ['--no-replace-objects', 'rev-parse', '--verify', '--end-of-options', `${mainRef}^{commit}`], {
    cwd: root, encoding: 'utf8',
  });
  const mainCommit = mainRev.stdout?.trim();
  if (mainRev.status !== 0 || !mainCommit || !/^[0-9a-f]{40}$/.test(mainCommit)) {
    return { ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_MAIN_REF_UNOBSERVED'] };
  }
  const expectedDelta = PAIR_P5_ACCEPTED_PRODUCTION_DELTAS.get(mainCommit);
  const diff = spawnSync('git', [
    '--no-replace-objects', 'diff', '--raw', '--no-abbrev', '--no-renames', '--no-ext-diff',
    '-O/dev/null', '-z', baseline, mainCommit, '--',
  ], { cwd: root });
  if (diff.status !== 0) {
    return { ok: false, failed_flags: ['HOLD_PAIR_PRODUCTION_MAIN_DELTA_UNOBSERVED'] };
  }
  const failed: string[] = [];
  if (!expectedDelta || createHash('sha256').update(diff.stdout).digest('hex') !== expectedDelta) {
    failed.push('HOLD_PAIR_PRODUCTION_APP_MAIN_RUNTIME_DELTA');
  }
  for (const gatePath of PAIR_PRODUCTION_TRAFFIC_GATE_PATHS) {
    const baseBlob = gitBlobShaAtCommit(root, baseline, gatePath);
    const mainBlob = gitBlobShaAtCommit(root, mainCommit, gatePath);
    if (!baseBlob || !mainBlob || baseBlob !== mainBlob) {
      failed.push('HOLD_PAIR_PRODUCTION_APP_ROUTE_RUNTIME_DRIFT');
      break;
    }
  }
  if (failed.length > 0) return { ok: false, failed_flags: [...new Set(failed)] };
  return { ok: true, main_commit: mainCommit };
}

export type PairProductionAppRouteCompatibility = {
  production_app_commit: typeof PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT;
  webhook_fulfillment_signature_matches_pair_migration: boolean;
  deletion_rpc_identity_unchanged_by_pair_migrations: boolean;
  production_app_calls_pair2_checkout_slot: boolean;
  operational_safety: PairOperationalOldAppNewSchemaState | typeof PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA;
  executable_traffic_gate_present: boolean;
  protected_cutover: PairProductionProtectedCutoverAssessment;
  operational_assessment: PairOperationalCompatibilityAssessment | null;
  http_route_evidence: PairProductionHttpRouteEvidence;
  cutover_mechanism_inventory: PairCutoverMechanismInventory;
  minimum_unapproved_gate_paths: typeof PAIR_PRODUCTION_TRAFFIC_GATE_PATHS;
  unresolved_conditions: readonly string[];
};

function gitShowAtCommit(root: string, commit: string, path: string): string | null {
  const result = spawnSync('git', ['show', `${commit}:${path}`], { cwd: root, encoding: 'utf8' });
  if (result.status !== 0) return null;
  return result.stdout;
}

/**
 * Static call-site check against the pinned Production app commit.
 * Optional LOCAL disposable evidence may narrow required controls; catalog alone never GREEN.
 */
export function assessPairProductionAppRouteCompatibility(
  root = process.cwd(),
  operationalEvidence: PairOperationalCompatibilityEvidence | null = null,
): PairProductionAppRouteCompatibility {
  const commit = PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT;
  const stripe = gitShowAtCommit(root, commit, 'app/api/stripe/webhook/route.ts');
  const clerk = gitShowAtCommit(root, commit, 'app/api/clerk/webhook/route.ts');
  const commerce = gitShowAtCommit(root, commit, 'lib/m55/compatibility/compatibilityCommerceDb.ts');
  const fulfillMigration = readFileSync(
    join(root, 'supabase/migrations/20261013110000_m55_pair_fulfill_tuple_advisory_v1.sql'),
    'utf8',
  );
  const pairSql = PAIR_MIGRATION_REGISTRY_PATHS.map((entry) => readFileSync(join(root, entry.path), 'utf8')).join('\n');
  const fulfillSignature =
    fulfillMigration.includes('p_purchase_context_id uuid') &&
    fulfillMigration.includes('p_checkout_session_id text') &&
    fulfillMigration.includes('p_payment_intent_id text');
  const appFulfillCall =
    stripe?.includes('fulfillCompatibilityCheckoutSession') === true &&
    commerce?.includes("rpc('m55_fulfill_compatibility_report_v1'") === true &&
    commerce?.includes('p_purchase_context_id:') === true &&
    commerce?.includes('p_checkout_session_id:') === true &&
    commerce?.includes('p_payment_intent_id:') === true;
  const deletionUnchanged =
    clerk?.includes("'m55_account_deletion_process_v1'") === true &&
    clerk?.includes('p_svix_id:') === true &&
    clerk?.includes('p_clerk_user_id:') === true &&
    !pairSql.includes('CREATE OR REPLACE FUNCTION public.m55_account_deletion_process_v1') &&
    !pairSql.includes('CREATE FUNCTION public.m55_account_deletion_process_v1');
  const callsSlot = commerce?.includes('m55_acquire_compatibility_checkout_create_slot_v1') === true;
  const signatureCompatible = fulfillSignature && appFulfillCall && deletionUnchanged;

  const operational_assessment = operationalEvidence
    ? assessPairOperationalCompatibilityFromEvidence(operationalEvidence)
    : null;
  const http_route_evidence = assessPairProductionHttpRouteEvidence(root);
  const cutover_mechanism_inventory = assessPairCutoverControlMechanisms(root);

  const unresolved: string[] = [];
  if (!operational_assessment || operational_assessment.operational_old_app_new_schema !== 'PROVEN') {
    unresolved.push('HOLD_PAIR_OPERATIONAL_COMPATIBILITY_UNPROVEN');
  }
  if (http_route_evidence.http_route_proof_class !== 'REUSED_EXISTING_ROUTE_TESTS') {
    unresolved.push('HOLD_PAIR_HTTP_ROUTE_PROOF_UNPROVEN');
  }
  unresolved.push(...http_route_evidence.hold_reasons);
  unresolved.push('HOLD_PAIR_P3_FULFILL_CONCURRENCY_WINDOW');
  unresolved.push('HOLD_PAIR_P4_P5_DELETION_FK_RESTRICT');
  unresolved.push('HOLD_PAIR_PROVIDER_CUTOVER_GO_REQUIRED');
  unresolved.push('HOLD_PAIR_TRAFFIC_CONTROLS_UNCONFIRMED');
  unresolved.push(...cutover_mechanism_inventory.unresolved_conditions);
  if (operational_assessment) {
    unresolved.push(...operational_assessment.hold_reasons);
  }

  const effective_live_production_controls = operational_assessment
    ? operational_assessment.required_controls
    : ([
        'DRAIN_STRIPE_FULFILL_DURING_P3_P4_BODY_REPLACE_ONLY',
        'HOLD_CLERK_USER_DELETED_DURING_P4_P5_WINDOW_ONLY',
        'HOLD_FAILED_FULFILLMENT_RECOVERY_UNTIL_POSTCHECK',
      ] as const);

  return {
    production_app_commit: commit,
    webhook_fulfillment_signature_matches_pair_migration: fulfillSignature && appFulfillCall,
    deletion_rpc_identity_unchanged_by_pair_migrations: deletionUnchanged,
    production_app_calls_pair2_checkout_slot: callsSlot,
    operational_safety: operational_assessment?.operational_old_app_new_schema ?? PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA,
    executable_traffic_gate_present: false,
    protected_cutover: {
      draft_pr_app_hold_effective_on_live_production: false,
      webhook_disable_alone_insufficient: true,
      app_route_files_not_edited: true,
      signature_compatible_with_pair_migrations: signatureCompatible,
      operational_safety: operational_assessment?.operational_old_app_new_schema ?? PAIR_P5_STATIC_OLD_APP_NEW_SCHEMA,
      effective_live_production_controls,
      traffic_controls_confirmed_usable: false,
      traffic_control_confirmation_method: 'VERCEL_CUSTOM_RULES_REQUIRED_UNEXECUTED',
      selected_cutover_solution: PAIR_SELECTED_CUTOVER_SOLUTION,
      separate_human_go_required: true,
      unresolved_conditions: [...new Set(unresolved)],
    },
    operational_assessment,
    http_route_evidence,
    cutover_mechanism_inventory,
    minimum_unapproved_gate_paths: PAIR_PRODUCTION_TRAFFIC_GATE_PATHS,
    unresolved_conditions: [...new Set(unresolved)],
  };
}

export { acquireSecureStdinConnectionConfig };

export function validateVersionApprovedForExecution(
  version: string,
  approvedRequired: readonly string[],
): boolean {
  return approvedRequired.includes(version);
}

export function rejectStalePreflightIdentity(
  approvedIdentity: string,
  observedIdentity: string,
): boolean {
  return approvedIdentity !== observedIdentity;
}

export function rejectApplySetChangedAfterApproval(
  approvedRequired: readonly string[],
  observedRequired: readonly string[],
): boolean {
  if (approvedRequired.length !== observedRequired.length) return true;
  return approvedRequired.some((v, i) => v !== observedRequired[i]);
}

export function mapCompatibilityToRolloutOrder(
  classification: CompatibilityClassification,
): RolloutOrder {
  switch (classification) {
    case 'MIGRATE_THEN_DEPLOY_REQUIRED':
    case 'BOTH_CROSS_COMPATIBLE':
      return 'MIGRATE_THEN_DEPLOY';
    case 'DEPLOY_THEN_MIGRATE_ALLOWED':
      return 'DEPLOY_THEN_MIGRATE';
    case 'STAGED_PROTECTED_CUTOVER_REQUIRED':
      return 'STAGED_PROTECTED_CUTOVER';
    default:
      return 'NONE';
  }
}

export function rejectDeployBeforeCompatibilityAudit(
  compatibilityAuditComplete: boolean,
  deployAttempted: boolean,
): boolean {
  return deployAttempted && !compatibilityAuditComplete;
}

export function selectedOrderMatchesMatrix(
  classification: CompatibilityClassification,
  selectedOrder: RolloutOrder,
): boolean {
  return mapCompatibilityToRolloutOrder(classification) === selectedOrder;
}

export function validatePairProductionDeploymentMigrationAuthority(
  authority: ProductionDeploymentMigrationAuthority,
  ctx: {
    now: Date;
    observedMainCommit?: string;
    observedFeatureHead?: string;
    observedRegistrySha256?: string;
    observedPreflightIdentity?: string;
    observedRequiredApplyVersions?: readonly string[];
    observedProductionDeploymentCommit?: string;
    observedSchemaIdentity?: string;
    root?: string;
  },
): AuthorityValidationResult {
  const shared = validateProductionDeploymentMigrationAuthority(authority, {
    ...ctx,
    pairP5ScopedValidation: true,
  });
  const failed = [...shared.failed_flags];
  const unknown = [...shared.unknown_flags];
  const root = ctx.root ?? process.cwd();
  if (authority.gate_title !== PAIR_P5_PRODUCTION_DEPLOYMENT_MIGRATION_GATE_TITLE) {
    failed.push('HOLD_PAIR_AUTHORITY_GATE_TITLE_MISMATCH');
  }
  if (!authority.approved_preflight_identity || !/^[0-9a-f]{32}$/.test(authority.approved_preflight_identity)) {
    failed.push('HOLD_PAIR_AUTHORITY_PREFLIGHT_IDENTITY_SHAPE');
  }
  if (
    ctx.observedPreflightIdentity &&
    authority.approved_preflight_identity !== ctx.observedPreflightIdentity
  ) {
    failed.push('HOLD_PAIR_AUTHORITY_PREFLIGHT_IDENTITY_MISMATCH');
  }
  const pairRegistry = validatePairMigrationRegistry(root);
  if (!pairRegistry.ok) failed.push(...pairRegistry.failed_flags);
  const expectedPairSha = computePairRegistrySha256(buildPairMigrationRegistryFromFiles(root));
  if (ctx.observedRegistrySha256 && ctx.observedRegistrySha256 !== expectedPairSha) {
    failed.push('HOLD_PAIR_REGISTRY_SHA_MISMATCH');
  }
  const authorityRegistryExact = validatePairAuthorityApprovedMigrationRegistryExact(
    authority.approved_migration_registry,
  );
  if (!authorityRegistryExact.ok) failed.push(...authorityRegistryExact.failed_flags);
  if (!validatePairApplySetDependency(authority.approved_required_apply_versions)) {
    failed.push('HOLD_PAIR_REQUIRED_APPLY_SET_AMBIGUOUS');
  }
  for (const version of authority.approved_required_apply_versions) {
    if (!PAIR_CANONICAL_VERSIONS.includes(version)) {
      failed.push('HOLD_PAIR_UNAPPROVED_VERSION');
      break;
    }
  }
  if (authority.selected_rollout_order !== PAIR_P5_PROVISIONAL_ROLLOUT_ORDER) {
    failed.push('HOLD_PAIR_ROLLOUT_ORDER_MISMATCH');
  }
  if (
    ctx.observedSchemaIdentity &&
    authority.current_schema_identity !== ctx.observedSchemaIdentity
  ) {
    failed.push('HOLD_PAIR_SCHEMA_IDENTITY_MISMATCH');
  }
  return result(failed.length === 0 && unknown.length === 0, [...new Set(failed)], unknown);
}

export function validateProductionDeploymentMigrationAuthority(
  authority: ProductionDeploymentMigrationAuthority | null | undefined,
  ctx: {
    now: Date;
    observedMainCommit?: string;
    observedFeatureHead?: string;
    observedRegistrySha256?: string;
    observedPreflightIdentity?: string;
    observedRequiredApplyVersions?: readonly string[];
    observedProductionDeploymentCommit?: string;
    observedSchemaIdentity?: string;
    root?: string;
    pairP5ScopedValidation?: boolean;
  },
): AuthorityValidationResult {
  const failed: string[] = [];
  const unknown: string[] = [];

  if (!authority) {
    return result(false, ['HOLD_AUTHORITY_MISSING'], unknown);
  }

  if (
    productionDeploymentMigrationAuthorityIsPairP5Program(authority) &&
    ctx.pairP5ScopedValidation !== true
  ) {
    return validatePairProductionDeploymentMigrationAuthority(authority, ctx);
  }

  if (authority.schema_version !== AUTHORITY_SCHEMA_VERSION) {
    failed.push('HOLD_AUTHORITY_SCHEMA_MISMATCH');
  }
  if (authority.single_use !== true) failed.push('HOLD_AUTHORITY_SINGLE_USE_REQUIRED');
  if (authority.consumed) failed.push('HOLD_AUTHORITY_ALREADY_CONSUMED');

  const expires = Date.parse(authority.expires_at);
  if (!Number.isFinite(expires) || ctx.now.getTime() > expires) {
    failed.push('HOLD_AUTHORITY_EXPIRED');
  }

  if (
    PLACEHOLDER_MAIN_COMMITS.has(authority.approved_main_commit) ||
    authority.approved_main_commit.length !== 40
  ) {
    failed.push('HOLD_MAIN_COMMIT_PLACEHOLDER');
  }

  if (ctx.observedFeatureHead && authority.approved_main_commit === ctx.observedFeatureHead) {
    failed.push('HOLD_FEATURE_COMMIT_USED_AS_MAIN');
  }

  if (authority.final_rc_verdict !== 'CLOSED_GREEN') {
    failed.push('HOLD_FINAL_RC_NOT_GREEN');
  }
  if (authority.preview_deletion_smoke_verdict !== 'CLOSED_GREEN') {
    failed.push('HOLD_PREVIEW_DELETION_SMOKE_NOT_GREEN');
  }
  if (authority.dns_blocker_resolved !== true) {
    failed.push('HOLD_DNS_BLOCKER_UNRESOLVED');
  }

  if (authority.production_vercel_project !== PRODUCTION_VERCEL_PROJECT) {
    failed.push('HOLD_VERCEL_PROJECT_MISMATCH');
  }
  if (authority.production_vercel_environment !== PRODUCTION_VERCEL_ENVIRONMENT) {
    failed.push('HOLD_VERCEL_ENVIRONMENT_MISMATCH');
  }
  if (authority.production_supabase_org !== PRODUCTION_SUPABASE_ORG) failed.push('HOLD_SUPABASE_ORG_MISMATCH');
  if (authority.production_supabase_project !== PRODUCTION_SUPABASE_PROJECT) {
    failed.push('HOLD_SUPABASE_PROJECT_MISMATCH');
  }
  if (authority.production_supabase_branch !== PRODUCTION_SUPABASE_BRANCH) {
    failed.push('HOLD_SUPABASE_BRANCH_MISMATCH');
  }
  if (authority.production_supabase_environment !== PRODUCTION_SUPABASE_ENVIRONMENT) {
    failed.push('HOLD_SUPABASE_ENVIRONMENT_MISMATCH');
  }
  if (authority.production_supabase_source !== PRODUCTION_SUPABASE_SOURCE) {
    failed.push('HOLD_SUPABASE_SOURCE_MISMATCH');
  }
  if (authority.production_supabase_role !== PRODUCTION_SUPABASE_ROLE) {
    failed.push('HOLD_SUPABASE_ROLE_MISMATCH');
  }
  if (authority.production_database_name !== PRODUCTION_DATABASE_NAME) {
    failed.push('HOLD_DATABASE_NAME_MISMATCH');
  }

  if (
    !authority.production_clerk_instance_identity ||
    authority.production_clerk_instance_identity === CLERK_IDENTITY_UNKNOWN
  ) {
    failed.push('HOLD_CLERK_INSTANCE_UNKNOWN');
  }

  if (authority.approved_deployment_commit !== authority.approved_main_commit) {
    failed.push('HOLD_DEPLOYMENT_COMMIT_MISMATCH');
  }

  if (!authority.human_approval_phrase_hash || authority.human_approval_phrase_hash.length !== 64) {
    failed.push('HOLD_APPROVAL_HASH_MISSING');
  }
  if (!authority.execution_nonce_hash || authority.execution_nonce_hash.length !== 64) {
    failed.push('HOLD_EXECUTION_NONCE_MISSING');
  }

  if (
    !APPROVED_CONNECTION_MECHANISMS.includes(authority.approved_connection_mechanism)
  ) {
    failed.push('HOLD_CONNECTION_MECHANISM_INVALID');
  }
  if (!authority.ca_pin_identity_or_exact_human_match_marker) {
    failed.push('HOLD_CA_PIN_IDENTITY_MISSING');
  }

  if (!ctx.pairP5ScopedValidation) {
    const registryCheck = validateMigrationRegistry(authority.approved_migration_registry);
    if (!registryCheck.ok) failed.push(...registryCheck.failed_flags);

    const expectedSha = computeRegistrySha256(authority.approved_migration_registry);
    if (ctx.observedRegistrySha256 && ctx.observedRegistrySha256 !== expectedSha) {
      failed.push('HOLD_MIGRATION_REGISTRY_SHA_MISMATCH');
    }
  }

  if (ctx.observedMainCommit && ctx.observedMainCommit !== authority.approved_main_commit) {
    failed.push('HOLD_OBSERVED_MAIN_COMMIT_MISMATCH');
  }

  if ((authority as { unconditional_apply_all?: boolean }).unconditional_apply_all === true) {
    failed.push('HOLD_UNCONDITIONAL_APPLY_ALL_FORBIDDEN');
  }

  if (!ctx.observedMainCommit) {
    failed.push('HOLD_OBSERVED_MAIN_COMMIT_MISSING');
  }
  if (!ctx.observedPreflightIdentity) {
    failed.push('HOLD_OBSERVED_PREFLIGHT_IDENTITY_MISSING');
  }
  if (!ctx.observedRequiredApplyVersions) {
    failed.push('HOLD_OBSERVED_APPLY_SET_MISSING');
  }
  if (!ctx.observedProductionDeploymentCommit) {
    failed.push('HOLD_OBSERVED_PRODUCTION_DEPLOYMENT_COMMIT_MISSING');
  }
  if (!ctx.observedSchemaIdentity) {
    failed.push('HOLD_OBSERVED_SCHEMA_IDENTITY_MISSING');
  }

  if (!ctx.pairP5ScopedValidation) {
    if (!authority.approved_preflight_identity || authority.approved_preflight_identity.length !== 64) {
      failed.push('HOLD_PREFLIGHT_IDENTITY_MISSING');
    }

    if (
      ctx.observedPreflightIdentity &&
      authority.approved_preflight_identity !== ctx.observedPreflightIdentity
    ) {
      failed.push('HOLD_PREFLIGHT_IDENTITY_MISMATCH');
    }
  }

  if (
    ctx.observedRequiredApplyVersions &&
    rejectApplySetChangedAfterApproval(
      authority.approved_required_apply_versions,
      ctx.observedRequiredApplyVersions,
    )
  ) {
    failed.push('HOLD_APPLY_SET_CHANGED_AFTER_APPROVAL');
  }

  if (
    !PREFLIGHT_CLASSIFICATIONS.includes(authority.approved_preflight_classification)
  ) {
    failed.push('HOLD_PREFLIGHT_CLASSIFICATION_INVALID');
  }

  if (!ctx.pairP5ScopedValidation) {
    if (!validateApplySetDependency(authority.approved_required_apply_versions)) {
      failed.push('HOLD_REQUIRED_APPLY_SET_AMBIGUOUS');
    }

    for (const version of authority.approved_required_apply_versions) {
      if (!CANONICAL_VERSIONS.includes(version)) {
        failed.push('HOLD_UNAPPROVED_VERSION_REQUESTED');
        break;
      }
    }
  }

  for (const entry of authority.approved_per_version_plan) {
    if (
      entry.status === 'HISTORY_SCHEMA_CONFLICT' ||
      entry.status === 'OBJECT_STATE_PARTIAL' ||
      entry.status === 'UNKNOWN'
    ) {
      failed.push('HOLD_REQUIRED_APPLY_SET_AMBIGUOUS');
      break;
    }
  }

  if (authority.approved_blocked_versions.length > 0) {
    failed.push('HOLD_REQUIRED_APPLY_SET_AMBIGUOUS');
  }

  if (authority.compatibility_classification === 'HOLD_COMPATIBILITY_UNPROVEN') {
    failed.push('HOLD_COMPATIBILITY_UNPROVEN');
  }

  if (
    !COMPATIBILITY_CLASSIFICATIONS.includes(authority.compatibility_classification)
  ) {
    failed.push('HOLD_COMPATIBILITY_UNPROVEN');
  }

  if (
    !selectedOrderMatchesMatrix(
      authority.compatibility_classification,
      authority.selected_rollout_order,
    )
  ) {
    failed.push('HOLD_ROLLOUT_ORDER_MATRIX_MISMATCH');
  }

  if (
    authority.candidate_main_commit !== authority.approved_main_commit ||
    authority.candidate_main_commit.length !== 40
  ) {
    failed.push('HOLD_CANDIDATE_MAIN_COMMIT_MISMATCH');
  }

  if (
    !authority.current_production_deployment_commit ||
    authority.current_production_deployment_commit.length !== 40
  ) {
    failed.push('HOLD_PRODUCTION_DEPLOYMENT_COMMIT_MISSING');
  }

  if (
    ctx.observedProductionDeploymentCommit &&
    authority.current_production_deployment_commit !== ctx.observedProductionDeploymentCommit
  ) {
    failed.push('HOLD_PRODUCTION_DEPLOYMENT_COMMIT_MISMATCH');
  }

  if (!authority.current_schema_identity || authority.current_schema_identity.length < 8) {
    failed.push('HOLD_SCHEMA_IDENTITY_MISSING');
  }

  if (
    ctx.observedSchemaIdentity &&
    authority.current_schema_identity !== ctx.observedSchemaIdentity
  ) {
    failed.push('HOLD_SCHEMA_IDENTITY_MISMATCH');
  }

  return result(failed.length === 0 && unknown.length === 0, failed, unknown);
}

function result(
  ready: boolean,
  failed_flags: string[],
  unknown_flags: string[],
): AuthorityValidationResult {
  return {
    schema_version: AUTHORITY_SCHEMA_VERSION,
    ready,
    failed_flags,
    unknown_flags,
    next_gate: ready
      ? 'CATEGORY-1-M55-PRODUCTION-DEPLOYMENT-VERIFICATION-AND-MIGRATION-PREFLIGHT'
      : 'CATEGORY-1-M55-PRODUCTION-DEPLOYMENT-MIGRATION-AUTHORITY-REVIEW',
  };
}

export function serializeAuthorityValidationResult(
  value: AuthorityValidationResult,
): string {
  const json = JSON.stringify(value);
  assertSecretSafeOutput(json);
  return json;
}

export function classifyDeploymentDiscovery(
  input: DeploymentDiscoveryInput,
): DeploymentOutcomeClass {
  if (input.ack_class === 'AMBIGUOUS') return 'DEPLOYMENT_ACK_AMBIGUOUS';
  if (input.vercel_project !== PRODUCTION_VERCEL_PROJECT) return 'DEPLOYMENT_BINDING_MISMATCH';
  if (input.vercel_environment !== PRODUCTION_VERCEL_ENVIRONMENT) return 'DEPLOYMENT_BINDING_MISMATCH';
  if (input.preview_binding_detected) return 'DEPLOYMENT_BINDING_MISMATCH';
  if (input.build_status === 'BUILDING') return 'DEPLOYMENT_BUILDING';
  if (input.build_status === 'FAILED') return 'DEPLOYMENT_FAILED';
  if (!input.alias_points_to_deployment) return 'DEPLOYMENT_ALIAS_MISMATCH';
  if (input.commit_sha.length !== 40) return 'DEPLOYMENT_NOT_FOUND';
  if (input.branch !== 'main') return 'DEPLOYMENT_COMMIT_MISMATCH';
  if (input.build_status === 'READY') return 'DEPLOYMENT_READY_EXACT';
  return 'DEPLOYMENT_NOT_FOUND';
}

export function deploymentOutcomeAllowsProceed(outcome: DeploymentOutcomeClass): boolean {
  return outcome === 'DEPLOYMENT_READY_EXACT';
}

export function parseSqlMutationKeywords(sql: string): string[] {
  const stripped = sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ')
    .replace(/has_function_privilege\([^)]*\)/gi, ' ');
  const forbidden = [
    'INSERT',
    'UPDATE',
    'DELETE',
    'MERGE',
    'TRUNCATE',
    'CREATE',
    'ALTER',
    'DROP',
    'GRANT',
    'REVOKE',
    'COPY',
    'CALL',
    'DO',
    'NOTIFY',
  ];
  const hits: string[] = [];
  for (const word of forbidden) {
    const re = new RegExp(`\\b${word}\\b`, 'i');
    if (re.test(stripped)) hits.push(word);
  }
  const executeRe = /\bEXECUTE\b/i;
  if (executeRe.test(stripped)) hits.push('EXECUTE');
  return hits;
}

export function sqlHasSingleTopLevelSelect(sql: string): boolean {
  const stripped = sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ')
    .trim();
  return /^(WITH\b[\s\S]+)?SELECT\b/i.test(stripped);
}

export function sqlClassificationCount(sql: string, markers: readonly string[]): number {
  return markers.filter((m) => sql.includes(m)).length;
}

export function runbookHasDeploymentSteps(text: string): boolean {
  return DEPLOYMENT_STEPS.every((s) => new RegExp(`\\b${s}\\b`).test(text));
}

export function runbookHasMigrationSteps(text: string): boolean {
  return MIGRATION_APPLY_STEPS.every((s) => new RegExp(`\\b${s}\\b`).test(text));
}

export function runbookHasFailureMatrixRows(text: string, expected = 20): boolean {
  const matches = text.match(/ROLLBACK-STOP-ROW-\d+/g) ?? [];
  return matches.length >= expected;
}

export function runbookHasCanonicalChainNotExecutionList(text: string): boolean {
  return /P1[–-]P7.*canonical chain.*not.*unconditional execution list/i.test(text);
}

export function runbookHasCompatibilityBeforeDeploy(text: string): boolean {
  return /compatibility audit.*before.*deploy/i.test(text) || /C6.*compatibility/i.test(text);
}

export function runbookHasConditionalOrder(text: string): boolean {
  return (
    /MIGRATE_THEN_DEPLOY_REQUIRED/i.test(text) &&
    /DEPLOY_THEN_MIGRATE_ALLOWED/i.test(text) &&
    /conditional rollout order/i.test(text)
  );
}

function annotatePairProgramCteBlockMaterialized(pairCteBlock: string): string {
  // Materialize only compact CTEs; pair_resolved/pair_post stay inline to cap disposable PG peak memory.
  return pairCteBlock
    .replace(/\bpair_program AS \(/g, 'pair_program AS MATERIALIZED (')
    .replace(/\bpair_counts AS \(/g, 'pair_counts AS MATERIALIZED (')
    .replace(/\bpair_objects AS \(/g, 'pair_objects AS MATERIALIZED (');
}

function buildPairProgramCatalogProofSelectSql(identitySource: 'pair_resolved' | 'pair_post'): string {
  const identityRef =
    identitySource === 'pair_post'
      ? 'pp.pair_observed_preflight_identity'
      : 'pr.pair_observed_preflight_identity';
  const bindingRef =
    identitySource === 'pair_post' ? 'pp.pair_production_authorization' : 'pr.pair_production_authorization';
  const runtimeRef =
    identitySource === 'pair_post' ? 'pp.pair_runtime_catalog_binding' : 'pr.pair_runtime_catalog_binding';
  const fromClause =
    identitySource === 'pair_post'
      ? `FROM pair_post pp
  CROSS JOIN pair_resolved pr
  CROSS JOIN pair_program pprog
  CROSS JOIN pair_counts pc
  CROSS JOIN pair_objects po`
      : `FROM pair_resolved pr
  CROSS JOIN pair_program pprog
  CROSS JOIN pair_counts pc
  CROSS JOIN pair_objects po`;
  return `SELECT
  pr.pair_program_id,
  pprog.pair_versions,
  pr.pair_statuses AS pair_per_version_statuses,
  pr.pair_history_object_contract_green,
  ${identityRef} AS pair_observed_preflight_identity,
  ${runtimeRef} AS pair_runtime_catalog_binding,
  ${bindingRef} AS pair_production_authorization,
  po.o1 AS pair_object_verdict_o1,
  po.o2 AS pair_object_verdict_o2,
  po.o3 AS pair_object_verdict_o3,
  po.o4 AS pair_object_verdict_o4,
  po.o5 AS pair_object_verdict_o5,
  CASE
    WHEN (
      ('HISTORY_SCHEMA_CONFLICT' = ANY (pr.pair_statuses))
      OR ('OBJECT_STATE_PARTIAL' = ANY (pr.pair_statuses))
      OR ('BLOCKED_BY_PREDECESSOR' = ANY (pr.pair_statuses))
      OR ('UNKNOWN' = ANY (pr.pair_statuses))
      OR pc.ledger_count <> 0
      OR pc.pred_count IS DISTINCT FROM 1
    ) THEN ARRAY[]::text[]
    ELSE COALESCE(
      (
        SELECT array_agg(pprog.pair_versions[i] ORDER BY i)
        FROM generate_series(1, 5) AS i
        WHERE pr.pair_statuses[i] = 'REQUIRED_APPLY'
      ),
      ARRAY[]::text[]
    )
  END AS pair_required_apply_versions,
  (
    ('HISTORY_SCHEMA_CONFLICT' = ANY (pr.pair_statuses))
    OR ('OBJECT_STATE_PARTIAL' = ANY (pr.pair_statuses))
    OR ('BLOCKED_BY_PREDECESSOR' = ANY (pr.pair_statuses))
    OR ('UNKNOWN' = ANY (pr.pair_statuses))
    OR pc.ledger_count <> 0
    OR pc.pred_count IS DISTINCT FROM 1
  ) AS pair_stop_required,
  pc.ledger_count AS pair_observation_preview_ledger_count,
  pc.pred_count AS pair_observation_external_predecessor_count,
  'SELECT_ONLY_UNVERIFIED'::text AS pair_catalog_observation_trust_class,
  'm55-soul-core'::text AS pair_expected_production_project
  ${fromClause};`;
}

function buildPairProgramIsolatedCatalogProofSql(
  root: string,
  kind: 'preflight' | 'postcheck',
): string {
  const relPath =
    kind === 'preflight'
      ? 'scripts/sql/production/m55_production_migration_preflight.sql'
      : 'scripts/sql/production/m55_production_migration_postcheck.sql';
  const mainSelectMarker =
    kind === 'preflight'
      ? '\nSELECT\n  apr.preflight_classification'
      : '\nSELECT\n  c.production_chain_classification';
  const full = readFileSync(join(root, relPath), 'utf8');
  const programStart = full.indexOf('pair_program AS');
  const mainSelect = full.indexOf(mainSelectMarker, programStart);
  if (programStart < 0 || mainSelect < 0) {
    throw new Error(`PAIR_PROGRAM_ISOLATED_${kind.toUpperCase()}_SLICE_BOUNDARY_MISSING`);
  }
  const pairCteBlock = annotatePairProgramCteBlockMaterialized(
    full.slice(programStart, mainSelect).replace(/,\s*$/, ''),
  );
  const identitySource = kind === 'postcheck' ? 'pair_post' : 'pair_resolved';
  return `WITH
history_rows AS MATERIALIZED (
  SELECT version::text AS version
  FROM supabase_migrations.schema_migrations
  WHERE version IS NOT NULL
),
${pairCteBlock}
${buildPairProgramCatalogProofSelectSql(identitySource)}`;
}

/**
 * Byte-faithful Pair-program slice of canonical preflight SQL (pair_program → pair_resolved[/pair_post]).
 * Direct history_rows read matches supported supabase_migrations access; MATERIALIZED CTE hints match
 * canonical pair_counts/pair_objects annotations; single-row FROM plan avoids scalar-subquery replans.
 */
export function buildPairProgramIsolatedPreflightProofSql(root = process.cwd()): string {
  return buildPairProgramIsolatedCatalogProofSql(root, 'preflight');
}

/** Byte-faithful Pair-program slice of canonical postcheck SQL through pair_post. */
export function buildPairProgramIsolatedPostcheckProofSql(root = process.cwd()): string {
  return buildPairProgramIsolatedCatalogProofSql(root, 'postcheck');
}

export const PAIR_DISPOSABLE_PG_PROOF_SESSION_SQL = [
  `SET LOCAL jit = off`,
  `SET LOCAL max_parallel_workers_per_gather = 0`,
  `SET LOCAL work_mem = '8MB'`,
  `SET LOCAL temp_buffers = '8MB'`,
] as const;

export const PAIR_PRODUCTION_OBSERVATION_SESSION_SQL = [
  ...PAIR_PRODUCTION_OBSERVATION_HUMAN_GUC_SQL,
  ...PAIR_DISPOSABLE_PG_PROOF_SESSION_SQL,
] as const;

export const PAIR_APPLY_OBSERVATION_CATALOG_ACQUISITION_SQL = `
SELECT
  COALESCE((SELECT array_agg(version::text ORDER BY version::text) FROM supabase_migrations.schema_migrations), ARRAY[]::text[]) AS history_versions,
  (SELECT count(*)::int FROM supabase_migrations.schema_migrations WHERE version = $1) AS external_predecessor_count,
  (SELECT md5(p.prosrc) FROM pg_proc p WHERE p.oid = to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)')) AS fulfill_prosrc_md5,
  to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)') IS NOT NULL AS fulfill_signature_present,
  COALESCE((SELECT p.prosecdef FROM pg_proc p WHERE p.oid = to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)')), false) AS fulfill_security_definer,
  EXISTS (
    SELECT 1 FROM pg_proc p
    WHERE p.oid = to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)')
      AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
  ) AS fulfill_search_path_exact,
  EXISTS (
    SELECT 1 FROM pg_proc p
    WHERE p.oid = to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)')
      AND has_function_privilege('service_role', p.oid, 'EXECUTE')
  ) AS fulfill_service_role_execute,
  EXISTS (
    SELECT 1 FROM pg_proc p
    WHERE p.oid = to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)')
      AND has_function_privilege('anon', p.oid, 'EXECUTE')
  ) AS fulfill_anon_execute,
  EXISTS (
    SELECT 1 FROM pg_proc p
    WHERE p.oid = to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)')
      AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
  ) AS fulfill_authenticated_execute,
  to_regclass('public.compatibility_consult_threads') IS NOT NULL AS consult_threads_present,
  to_regclass('public.compatibility_consult_messages') IS NOT NULL AS consult_messages_present,
  to_regclass('public.compatibility_consult_send_commits') IS NOT NULL AS consult_send_commits_present,
  EXISTS (
    SELECT 1 FROM pg_proc p
    WHERE p.oid = to_regprocedure('public.m55_compatibility_consult_send_reserve_v1(text, uuid, uuid, text, text)')
      AND p.prosecdef
      AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
      AND has_function_privilege('service_role', p.oid, 'EXECUTE')
      AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
      AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
  ) AS consult_reserve_security_exact,
  (
    SELECT count(*)::int
    FROM pg_constraint con
    JOIN pg_class src ON src.oid = con.conrelid
    JOIN pg_namespace sns ON sns.oid = src.relnamespace
    WHERE sns.nspname = 'public'
      AND src.relname = 'compatibility_consult_send_commits'
      AND src.relkind = 'r'
      AND con.contype = 'f'
      AND con.confrelid = (
        SELECT c.oid FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname = 'compatibility_consult_threads' AND c.relkind = 'r'
      )
      AND con.confdeltype = 'c'
      AND con.confupdtype = 'a'
      AND con.confmatchtype = 's'
      AND con.convalidated
      AND NOT con.condeferrable
      AND NOT con.condeferred
  ) AS cascade_fk_exact_count,
  (
    SELECT count(*)::int
    FROM pg_constraint con
    JOIN pg_class src ON src.oid = con.conrelid
    JOIN pg_namespace sns ON sns.oid = src.relnamespace
    WHERE sns.nspname = 'public'
      AND src.relname = 'compatibility_consult_send_commits'
      AND src.relkind = 'r'
      AND con.contype = 'f'
      AND con.confrelid = (
        SELECT c.oid FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname = 'compatibility_consult_threads' AND c.relkind = 'r'
      )
  ) AS consult_thread_fk_total_count,
  EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace ns ON ns.oid = rel.relnamespace
    WHERE ns.nspname = 'public'
      AND rel.relname = 'compatibility_owned_reports'
      AND con.contype = 'u'
      AND con.conname = 'compatibility_owned_reports_id_owner_unique'
      AND con.convalidated
  ) AS pair1_owner_unique_exact,
  EXISTS (
    SELECT 1 FROM pg_trigger tg
    JOIN pg_class c ON c.oid = tg.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'compatibility_owned_report_identity_links'
      AND tg.tgname = 'compatibility_owned_report_identity_immutable'
      AND NOT tg.tgisinternal
      AND (tg.tgtype & 16) = 16
  ) AS pair1_identity_trigger_exact,
  EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class src ON src.oid = con.conrelid
    JOIN pg_namespace sns ON sns.oid = src.relnamespace
    WHERE sns.nspname = 'public'
      AND src.relname = 'compatibility_owned_report_identity_links'
      AND con.conname = 'compatibility_owned_report_identity_links_report_owner_fk'
      AND con.confdeltype = 'c'
  ) AS pair1_identity_owner_fk_exact,
  (
    to_regprocedure('public.m55_acquire_compatibility_checkout_create_slot_v1(uuid, text, uuid)') IS NOT NULL
    AND to_regprocedure('public.m55_cas_attach_compatibility_checkout_session_v1(uuid, text, text, timestamptz, uuid)') IS NOT NULL
    AND to_regprocedure('public.m55_cas_release_compatibility_checkout_expired_v1(uuid, text, text, text, text)') IS NOT NULL
  ) AS pair2_checkout_fns_exact,
  EXISTS (
    SELECT 1 FROM pg_proc p
    WHERE p.oid = to_regprocedure('public.m55_classify_pending_checkout_context_v1(public.compatibility_purchase_contexts)')
      AND p.prosecdef = false
  ) AS pair2_classify_fn_exact,
  (
    SELECT count(*)::int
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname IN (
        'compatibility_consult_threads',
        'compatibility_consult_messages',
        'compatibility_consult_send_commits'
      )
      AND c.relkind = 'r'
      AND c.relrowsecurity
      AND c.relforcerowsecurity
  ) = 3 AS pair4_rls_force_all_exact,
  (
    to_regprocedure('public.m55_compatibility_consult_send_release_v1(text, uuid, text, uuid)') IS NOT NULL
    AND to_regprocedure('public.m55_compatibility_consult_reply_commit(text, uuid, uuid, text, text, text, uuid, timestamptz)') IS NOT NULL
  ) AS pair4_commit_fns_exact,
  to_regprocedure('public.m55_ensure_compatibility_included_reply_thread_v1(uuid, text)') IS NOT NULL AS pair4_ensure_fn_exact,
  to_regprocedure('public.m55_backfill_compatibility_included_reply_threads_v1()') IS NOT NULL AS pair4_backfill_fn_exact,
  EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class src ON src.oid = con.conrelid
    JOIN pg_namespace sns ON sns.oid = src.relnamespace
    JOIN pg_class tgt ON tgt.oid = con.confrelid
    JOIN pg_namespace tns ON tns.oid = tgt.relnamespace
    WHERE sns.nspname = 'public' AND tns.nspname = 'public'
      AND src.relname = 'compatibility_consult_messages'
      AND tgt.relname = 'compatibility_consult_threads'
      AND con.contype = 'f'
      AND con.confdeltype = 'c'
  ) AS pair4_messages_thread_fk_exact,
  EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class src ON src.oid = con.conrelid
    JOIN pg_namespace sns ON sns.oid = src.relnamespace
    WHERE sns.nspname = 'public'
      AND src.relname = 'compatibility_consult_threads'
      AND con.conname = 'compatibility_consult_threads_report_owner_fk'
      AND con.confdeltype = 'c'
  ) AS pair4_threads_report_owner_fk_exact
`;

export type PairSqlObjectVerdictProofRow = {
  pair_object_verdict_o1: unknown;
  pair_object_verdict_o2: unknown;
  pair_object_verdict_o3: unknown;
  pair_object_verdict_o4: unknown;
  pair_object_verdict_o5: unknown;
};

export function pairSqlObjectVerdictProofRowFromUnknown(
  row: unknown,
): { ok: true; row: PairSqlObjectVerdictProofRow } | { ok: false; failed_flags: string[] } {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    return { ok: false, failed_flags: ['HOLD_PAIR_SQL_OBJECT_VERDICT_ROW_SHAPE'] };
  }
  const record = row as Record<string, unknown>;
  const normalized: PairSqlObjectVerdictProofRow = {
    pair_object_verdict_o1: record.pair_object_verdict_o1,
    pair_object_verdict_o2: record.pair_object_verdict_o2,
    pair_object_verdict_o3: record.pair_object_verdict_o3,
    pair_object_verdict_o4: record.pair_object_verdict_o4,
    pair_object_verdict_o5: record.pair_object_verdict_o5,
  };
  for (const key of [
    'pair_object_verdict_o1',
    'pair_object_verdict_o2',
    'pair_object_verdict_o3',
    'pair_object_verdict_o4',
    'pair_object_verdict_o5',
  ] as const) {
    if (!(key in record)) {
      return { ok: false, failed_flags: ['HOLD_PAIR_SQL_OBJECT_VERDICT_ROW_SHAPE'] };
    }
  }
  return { ok: true, row: normalized };
}

export function pairObjectVerdictsFromSqlProofRow(row: PairSqlObjectVerdictProofRow): PairObjectVerdict[] {
  const raw = [
    row.pair_object_verdict_o1,
    row.pair_object_verdict_o2,
    row.pair_object_verdict_o3,
    row.pair_object_verdict_o4,
    row.pair_object_verdict_o5,
  ];
  return raw.map((value) => {
    if (value === 'EXACT' || value === 'ABSENT' || value === 'PARTIAL' || value === 'UNKNOWN') return value;
    return 'UNKNOWN';
  });
}

export function computePairObservedPreflightIdentityDigest(
  observation: PairApplyObservation,
  sqlObjectVerdicts: readonly PairObjectVerdict[],
  ledgerCount: number,
): string {
  return createHash('md5')
    .update(buildPairObservedPreflightIdentityMaterial(observation, sqlObjectVerdicts, ledgerCount), 'utf8')
    .digest('hex');
}

export function assertPairSqlObservedIdentityMatchesTsMaterial(input: {
  sql_observed_preflight_identity: string;
  observation: PairApplyObservation;
  sql_object_verdicts: readonly PairObjectVerdict[];
  preview_ledger_count: number;
}): void {
  const computed = computePairObservedPreflightIdentityDigest(
    input.observation,
    input.sql_object_verdicts,
    input.preview_ledger_count,
  );
  if (computed !== input.sql_observed_preflight_identity) {
    throw new Error('PAIR_SQL_TS_IDENTITY_MISMATCH');
  }
}

export function pairApplyObservationFromCatalogAcquisitionRow(
  row: Record<string, unknown>,
  objectVerdicts: readonly PairObjectVerdict[],
): PairApplyObservation {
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
    PAIR_CANONICAL_VERSIONS.map((version, index) => [version, objectVerdicts[index] ?? ('UNKNOWN' as const)]),
  ) as Readonly<Record<string, PairObjectVerdict>>;
  return {
    history_versions: Array.isArray(row.history_versions) ? row.history_versions.map(String) : [],
    external_predecessor_count: Number(row.external_predecessor_count ?? 0),
    version_object_state,
    fulfill_catalog,
    consult_threads_present: row.consult_threads_present === true ? true : row.consult_threads_present === false ? false : null,
    consult_messages_present: row.consult_messages_present === true ? true : row.consult_messages_present === false ? false : null,
    consult_send_commits_present: row.consult_send_commits_present === true ? true : row.consult_send_commits_present === false ? false : null,
    consult_reserve_security_exact: row.consult_reserve_security_exact === true ? true : row.consult_reserve_security_exact === false ? false : null,
    cascade_fk_exact_count: typeof row.cascade_fk_exact_count === 'number' ? row.cascade_fk_exact_count : null,
    consult_thread_fk_total_count:
      typeof row.consult_thread_fk_total_count === 'number' ? row.consult_thread_fk_total_count : null,
    pair1_owner_unique_exact: row.pair1_owner_unique_exact === true ? true : row.pair1_owner_unique_exact === false ? false : null,
    pair1_identity_trigger_exact: row.pair1_identity_trigger_exact === true ? true : row.pair1_identity_trigger_exact === false ? false : null,
    pair1_identity_owner_fk_exact: row.pair1_identity_owner_fk_exact === true ? true : row.pair1_identity_owner_fk_exact === false ? false : null,
    pair2_checkout_fns_exact: row.pair2_checkout_fns_exact === true ? true : row.pair2_checkout_fns_exact === false ? false : null,
    pair2_classify_fn_exact: row.pair2_classify_fn_exact === true ? true : row.pair2_classify_fn_exact === false ? false : null,
    pair4_rls_force_all_exact: row.pair4_rls_force_all_exact === true ? true : row.pair4_rls_force_all_exact === false ? false : null,
    pair4_commit_fns_exact: row.pair4_commit_fns_exact === true ? true : row.pair4_commit_fns_exact === false ? false : null,
    pair4_ensure_fn_exact: row.pair4_ensure_fn_exact === true ? true : row.pair4_ensure_fn_exact === false ? false : null,
    pair4_backfill_fn_exact: row.pair4_backfill_fn_exact === true ? true : row.pair4_backfill_fn_exact === false ? false : null,
    pair4_messages_thread_fk_exact: row.pair4_messages_thread_fk_exact === true ? true : row.pair4_messages_thread_fk_exact === false ? false : null,
    pair4_threads_report_owner_fk_exact: row.pair4_threads_report_owner_fk_exact === true ? true : row.pair4_threads_report_owner_fk_exact === false ? false : null,
  };
}

export type PairApplyObservationAcquisitionResult = {
  readonly observation: PairApplyObservation;
  readonly pair_apply_plan: PairApplyPlan;
  readonly preparation_ready: boolean;
  readonly failed_flags: readonly string[];
};

export const PAIR_APPLY_OBSERVATION_ENVELOPE_SCHEMA = 'm55_pair_apply_observation_envelope_v1' as const;

export type PairApplyObservationEnvelopeEvidenceClass =
  | 'PRODUCTION_HUMAN_AUTHORITY'
  | 'LOCAL_SYNTHETIC_PROOF';

export type PairApplyObservationEnvelope = {
  readonly schema_version: typeof PAIR_APPLY_OBSERVATION_ENVELOPE_SCHEMA;
  readonly acquisition_evidence_class: PairApplyObservationEnvelopeEvidenceClass;
  readonly pair_apply_observation: PairApplyObservation;
  readonly pair_apply_observation_preparation_ready: boolean;
  readonly pair_apply_observation_failed_flags: readonly string[];
  readonly pair_observed_preflight_identity: string;
  readonly manifest_preflight_sha256: string;
  readonly manifest_postcheck_sha256: string;
  readonly executor_session_id: string;
  readonly observed_feature_head?: string;
  readonly observed_production_deployment_commit?: string;
  readonly emit_pair_apply_observation_only?: boolean;
};

function pairApplyObservationShapeValid(value: unknown): value is PairApplyObservation {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const o = value as Record<string, unknown>;
  return Array.isArray(o.history_versions) && typeof o.external_predecessor_count === 'number';
}

export function buildPairApplyObservationEnvelope(input: {
  acquisition_evidence_class: PairApplyObservationEnvelopeEvidenceClass;
  pair_apply_observation: PairApplyObservation;
  pair_apply_observation_preparation_ready: boolean;
  pair_apply_observation_failed_flags: readonly string[];
  pair_observed_preflight_identity: string;
  manifest_preflight_sha256: string;
  manifest_postcheck_sha256: string;
  executor_session_id: string;
  observed_feature_head?: string;
  observed_production_deployment_commit?: string;
  emit_pair_apply_observation_only?: boolean;
}): PairApplyObservationEnvelope {
  return {
    schema_version: PAIR_APPLY_OBSERVATION_ENVELOPE_SCHEMA,
    acquisition_evidence_class: input.acquisition_evidence_class,
    pair_apply_observation: input.pair_apply_observation,
    pair_apply_observation_preparation_ready: input.pair_apply_observation_preparation_ready,
    pair_apply_observation_failed_flags: [...input.pair_apply_observation_failed_flags],
    pair_observed_preflight_identity: input.pair_observed_preflight_identity,
    manifest_preflight_sha256: input.manifest_preflight_sha256,
    manifest_postcheck_sha256: input.manifest_postcheck_sha256,
    executor_session_id: input.executor_session_id,
    observed_feature_head: input.observed_feature_head,
    observed_production_deployment_commit: input.observed_production_deployment_commit,
    ...(input.emit_pair_apply_observation_only ? { emit_pair_apply_observation_only: true } : {}),
  };
}

export function parsePairApplyObservationEnvelopeForPreparation(
  value: unknown,
): { ok: true; envelope: PairApplyObservationEnvelope } | { ok: false; failed_flags: string[] } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, failed_flags: ['HOLD_PAIR_APPLY_OBSERVATION_ENVELOPE_SHAPE'] };
  }
  const o = value as Record<string, unknown>;
  if (o.schema_version !== PAIR_APPLY_OBSERVATION_ENVELOPE_SCHEMA) {
    return { ok: false, failed_flags: ['HOLD_PAIR_APPLY_OBSERVATION_ENVELOPE_REQUIRED'] };
  }
  if (
    o.acquisition_evidence_class !== 'PRODUCTION_HUMAN_AUTHORITY' &&
    o.acquisition_evidence_class !== 'LOCAL_SYNTHETIC_PROOF'
  ) {
    return { ok: false, failed_flags: ['HOLD_PAIR_APPLY_OBSERVATION_ENVELOPE_EVIDENCE_CLASS'] };
  }
  if (!pairApplyObservationShapeValid(o.pair_apply_observation)) {
    return { ok: false, failed_flags: ['HOLD_PAIR_APPLY_OBSERVATION_ENVELOPE_OBSERVATION_SHAPE'] };
  }
  if (typeof o.pair_observed_preflight_identity !== 'string' || !/^[0-9a-f]{32}$/.test(o.pair_observed_preflight_identity)) {
    return { ok: false, failed_flags: ['HOLD_PAIR_APPLY_OBSERVATION_ENVELOPE_PREFLIGHT_SHAPE'] };
  }
  if (typeof o.manifest_preflight_sha256 !== 'string' || o.manifest_preflight_sha256.length !== 64) {
    return { ok: false, failed_flags: ['HOLD_PAIR_APPLY_OBSERVATION_ENVELOPE_MANIFEST_SHAPE'] };
  }
  if (typeof o.manifest_postcheck_sha256 !== 'string' || o.manifest_postcheck_sha256.length !== 64) {
    return { ok: false, failed_flags: ['HOLD_PAIR_APPLY_OBSERVATION_ENVELOPE_MANIFEST_SHAPE'] };
  }
  if (typeof o.executor_session_id !== 'string' || o.executor_session_id.length < 8) {
    return { ok: false, failed_flags: ['HOLD_PAIR_APPLY_OBSERVATION_ENVELOPE_SESSION_SHAPE'] };
  }
  const observation = o.pair_apply_observation as PairApplyObservation;
  const envelope: PairApplyObservationEnvelope = {
    schema_version: PAIR_APPLY_OBSERVATION_ENVELOPE_SCHEMA,
    acquisition_evidence_class: o.acquisition_evidence_class,
    pair_apply_observation: observation,
    pair_apply_observation_preparation_ready: o.pair_apply_observation_preparation_ready === true,
    pair_apply_observation_failed_flags: Array.isArray(o.pair_apply_observation_failed_flags)
      ? o.pair_apply_observation_failed_flags.map(String)
      : [],
    pair_observed_preflight_identity: o.pair_observed_preflight_identity,
    manifest_preflight_sha256: o.manifest_preflight_sha256,
    manifest_postcheck_sha256: o.manifest_postcheck_sha256,
    executor_session_id: o.executor_session_id,
    observed_feature_head: typeof o.observed_feature_head === 'string' ? o.observed_feature_head : undefined,
    observed_production_deployment_commit: typeof o.observed_production_deployment_commit === 'string'
      ? o.observed_production_deployment_commit : undefined,
    ...(o.emit_pair_apply_observation_only === true ? { emit_pair_apply_observation_only: true } : {}),
  };
  return { ok: true, envelope };
}

export function validatePairApplyObservationEnvelopeForAuthorityPreparation(
  value: unknown,
): { ok: true; envelope: PairApplyObservationEnvelope } | { ok: false; failed_flags: string[] } {
  const parsed = parsePairApplyObservationEnvelopeForPreparation(value);
  if (!parsed.ok) return parsed;
  const envelope = parsed.envelope;
  const failed: string[] = [];
  if (envelope.emit_pair_apply_observation_only === true) {
    failed.push('HOLD_PAIR_APPLY_OBSERVATION_ENVELOPE_SYNTHETIC_ONLY');
  }
  if (envelope.pair_apply_observation_preparation_ready !== true) {
    failed.push('HOLD_PAIR_APPLY_OBSERVATION_ENVELOPE_PREPARATION_NOT_READY');
  }
  if (envelope.pair_apply_observation_failed_flags.length > 0) {
    failed.push('HOLD_PAIR_APPLY_OBSERVATION_ENVELOPE_ACQUISITION_FAILED');
  }
  const computedPlan = computePairApplySetFromObservation(envelope.pair_apply_observation);
  if (computedPlan.preflight_identity !== envelope.pair_observed_preflight_identity) {
    failed.push('HOLD_PAIR_APPLY_OBSERVATION_ENVELOPE_PREFLIGHT_IDENTITY_MISMATCH');
  }
  if (computedPlan.stop_required) {
    failed.push('HOLD_PAIR_APPLY_OBSERVATION_ENVELOPE_OBSERVATION_STOP_REQUIRED');
  }
  if (failed.length > 0) {
    return { ok: false, failed_flags: [...new Set(failed)] };
  }
  return { ok: true, envelope };
}

export async function acquirePairApplyObservationFromConnectedClient(input: {
  client: ExecutionPgClient;
  root?: string;
  preflight_sql_row: PairSqlPreflightCatalogObservation;
}): Promise<PairApplyObservationAcquisitionResult> {
  const root = input.root ?? process.cwd();
  const failed: string[] = [];
  const catalogResult = await input.client.query(PAIR_APPLY_OBSERVATION_CATALOG_ACQUISITION_SQL, [
    PAIR_P5_EXTERNAL_PREDECESSOR_VERSION,
  ]);
  if (catalogResult.rowCount !== 1 || !catalogResult.rows[0]) {
    return {
      observation: {
        history_versions: [],
        external_predecessor_count: 0,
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
      },
      pair_apply_plan: computePairApplySetFromObservation({
        history_versions: [],
        external_predecessor_count: 0,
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
      }),
      preparation_ready: false,
      failed_flags: ['HOLD_PAIR_APPLY_OBSERVATION_CATALOG_QUERY_EMPTY'],
    };
  }
  const proofSql = buildPairProgramIsolatedPreflightProofSql(root);
  const proofResult = await input.client.query(proofSql);
  if (proofResult.rowCount !== 1 || !proofResult.rows[0]) {
    failed.push('HOLD_PAIR_APPLY_OBSERVATION_PROOF_QUERY_EMPTY');
    const uniqueFailed = [...new Set(failed)];
    return {
      observation: {
        history_versions: [],
        external_predecessor_count: 0,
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
      },
      pair_apply_plan: computePairApplySetFromObservation({
        history_versions: [],
        external_predecessor_count: 0,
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
      }),
      preparation_ready: false,
      failed_flags: uniqueFailed,
    };
  }
  const proofParsed = pairSqlObjectVerdictProofRowFromUnknown(proofResult.rows[0]);
  if (!proofParsed.ok) {
    failed.push(...proofParsed.failed_flags);
    const uniqueFailed = [...new Set(failed)];
    return {
      observation: {
        history_versions: [],
        external_predecessor_count: 0,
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
      },
      pair_apply_plan: computePairApplySetFromObservation({
        history_versions: [],
        external_predecessor_count: 0,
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
      }),
      preparation_ready: false,
      failed_flags: uniqueFailed,
    };
  }
  const objectVerdicts = pairObjectVerdictsFromSqlProofRow(proofParsed.row);
  const observation = pairApplyObservationFromCatalogAcquisitionRow(
    catalogResult.rows[0] as Record<string, unknown>,
    objectVerdicts,
  );
  const pairApplyPlan = computePairApplySetFromObservation(observation);
  failed.push(...reconcilePairSqlCatalogObservationWithPlan(input.preflight_sql_row, pairApplyPlan));
  const ledgerCount = input.preflight_sql_row.pair_observation_preview_ledger_count;
  try {
    assertPairSqlObservedIdentityMatchesTsMaterial({
      sql_observed_preflight_identity: input.preflight_sql_row.pair_observed_preflight_identity,
      observation,
      sql_object_verdicts: objectVerdicts,
      preview_ledger_count: ledgerCount,
    });
  } catch {
    failed.push('HOLD_PAIR_APPLY_OBSERVATION_SQL_TS_IDENTITY_MISMATCH');
  }
  if (pairApplyPlan.stop_required) {
    failed.push('HOLD_PAIR_AUTHORITY_PREPARATION_OBSERVATION_STOP_REQUIRED');
  }
  const uniqueFailed = [...new Set(failed)];
  return {
    observation,
    pair_apply_plan: pairApplyPlan,
    preparation_ready: uniqueFailed.length === 0,
    failed_flags: uniqueFailed,
  };
}

export function runbookUnconditionalApplyWordingCount(text: string): number {
  const patterns = [
    /apply P1 through P7/gi,
    /apply all P1/i,
    /unconditionally apply/i,
    /run P1 through P7/gi,
  ];
  let count = 0;
  for (const p of patterns) {
    const m = text.match(p);
    if (m) count += m.length;
  }
  return count;
}

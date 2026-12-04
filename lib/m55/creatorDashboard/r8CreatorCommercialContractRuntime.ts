import {
  isIsolatedLocalStackSupabaseMutationCandidateV1,
  isMisconfiguredLocalStackSupabaseMutationTargetV1,
  listIsolatedSupabaseMutationTargetChecklistV1,
  M55_R8_ISOLATED_SUPABASE_STACK_DOCKER_NETWORK_ENV_V1,
  M55_R8_ISOLATED_SUPABASE_STACK_PROJECT_ID_ENV_V1,
} from '../creatorProvider/r8IsolatedSupabaseAlignment';
import { isM55ProductionRuntime } from '../creatorProvider/runtimeEnvironment';

/**
 * Creator-commercial R8 contract authority (structural, env-derived).
 *
 * - PRE_ACTIVATION_R7: confirmed pre-activation (Production / Preview / ordinary R7 local).
 * - ISOLATED_R8_STRUCTURAL: legitimate isolated target matching existing mutation-target structural checklist.
 * - FAIL_CLOSED_INCONSISTENT: isolation markers / local-stack shape present but structurally incomplete or mismatched.
 *
 * Never infers activation from DB / PostgREST errors.
 * Structural ISOLATED_R8 does not grant live mutation permit (live permit remains separate).
 * Production formal activation remains a separate source/DB/provider gate.
 */
export type R8CreatorCommercialContractAuthorityV1 =
  | 'PRE_ACTIVATION_R7'
  | 'ISOLATED_R8_STRUCTURAL'
  | 'FAIL_CLOSED_INCONSISTENT';

const ISOLATED_AUTHORITY_INTENT_ENV_KEYS_V1 = [
  'M55_R8_ISOLATED_DATABASE_URL',
  'M55_R8_ISOLATED_SUPABASE_PROJECT_REF',
  M55_R8_ISOLATED_SUPABASE_STACK_PROJECT_ID_ENV_V1,
  M55_R8_ISOLATED_SUPABASE_STACK_DOCKER_NETWORK_ENV_V1,
] as const;

function hasIsolatedAuthorityIntentV1(env: NodeJS.ProcessEnv): boolean {
  for (const key of ISOLATED_AUTHORITY_INTENT_ENV_KEYS_V1) {
    if (String(env[key] ?? '').trim().length > 0) return true;
  }
  // Local-stack API shape alone is isolation intent (including misconfigured DB port/host).
  return (
    isIsolatedLocalStackSupabaseMutationCandidateV1(env) ||
    isMisconfiguredLocalStackSupabaseMutationTargetV1(env)
  );
}

export function resolveR8CreatorCommercialContractAuthorityV1(
  env: NodeJS.ProcessEnv = process.env,
): R8CreatorCommercialContractAuthorityV1 {
  if (isM55ProductionRuntime(env)) return 'PRE_ACTIVATION_R7';
  if (env.VERCEL_ENV === 'preview') return 'PRE_ACTIVATION_R7';

  if (!hasIsolatedAuthorityIntentV1(env)) {
    return 'PRE_ACTIVATION_R7';
  }

  // Reuse exact isolated mutation-target structural checklist (does not weaken live mutation permit).
  const structuralGaps = listIsolatedSupabaseMutationTargetChecklistV1(env);
  if (structuralGaps.length === 0) {
    return 'ISOLATED_R8_STRUCTURAL';
  }
  return 'FAIL_CLOSED_INCONSISTENT';
}

/**
 * True when commercial paths must use strict R8 contracts (authorized isolated OR inconsistent fail-closed).
 * False only for confirmed pre-activation R7.
 */
export function isR8CreatorCommercialContractRuntimeV1(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return resolveR8CreatorCommercialContractAuthorityV1(env) !== 'PRE_ACTIVATION_R7';
}

export type CreatorReferralClearanceModeV1 = 'R7_TABLE' | 'R8_RPC';
export type ReferralOperatingModelModeV1 = 'PRESERVE_R7' | 'STRICT_R8';
export type ComplianceReadModeV1 = 'R7_TABLE' | 'R8_RPC';
export type SettlementBundleReadModeV1 = 'EMPTY_PRE_ACTIVATION' | 'STRICT_R8_DB';

export type SettlementPersistedListGateV1 =
  | { action: 'RETURN_EMPTY_NO_DB' }
  | { action: 'QUERY_DB_FAIL_CLOSED' };

export function resolveCreatorReferralClearanceModeV1(
  env: NodeJS.ProcessEnv = process.env,
): CreatorReferralClearanceModeV1 {
  return isR8CreatorCommercialContractRuntimeV1(env) ? 'R8_RPC' : 'R7_TABLE';
}

export function resolveReferralOperatingModelModeV1(
  env: NodeJS.ProcessEnv = process.env,
): ReferralOperatingModelModeV1 {
  return isR8CreatorCommercialContractRuntimeV1(env) ? 'STRICT_R8' : 'PRESERVE_R7';
}

export function resolveComplianceReadModeV1(
  env: NodeJS.ProcessEnv = process.env,
): ComplianceReadModeV1 {
  return isR8CreatorCommercialContractRuntimeV1(env) ? 'R8_RPC' : 'R7_TABLE';
}

export function resolveSettlementBundleReadModeV1(
  env: NodeJS.ProcessEnv = process.env,
): SettlementBundleReadModeV1 {
  return isR8CreatorCommercialContractRuntimeV1(env) ? 'STRICT_R8_DB' : 'EMPTY_PRE_ACTIVATION';
}

/** Settlement list gate: pre-activation empty without DB; otherwise query and fail-closed on errors. */
export function resolveSettlementPersistedListGateV1(
  env: NodeJS.ProcessEnv = process.env,
): SettlementPersistedListGateV1 {
  return isR8CreatorCommercialContractRuntimeV1(env)
    ? { action: 'QUERY_DB_FAIL_CLOSED' }
    : { action: 'RETURN_EMPTY_NO_DB' };
}

/**
 * Behavioral contract for a settlement list DB/PostgREST failure under the resolved gate.
 * Does not inspect error text for activation — authority is resolved first.
 */
export function settlementListOutcomeOnDbFailureV1(
  env: NodeJS.ProcessEnv,
  failure: Error,
): [] | never {
  const gate = resolveSettlementPersistedListGateV1(env);
  if (gate.action === 'RETURN_EMPTY_NO_DB') {
    return [];
  }
  throw failure;
}

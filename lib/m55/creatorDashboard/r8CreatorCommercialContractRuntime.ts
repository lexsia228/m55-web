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
 *
 * FAIL_CLOSED_INCONSISTENT is not strict R8 DB execution — callers must reject before DB ops.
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

/** True only for legitimate isolated structural authority — never for FAIL_CLOSED_INCONSISTENT. */
export function isR8CreatorCommercialContractRuntimeV1(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return resolveR8CreatorCommercialContractAuthorityV1(env) === 'ISOLATED_R8_STRUCTURAL';
}

export type CreatorReferralClearanceModeV1 =
  | 'R7_TABLE'
  | 'R8_RPC'
  | 'REJECT_INCONSISTENT';
export type ReferralOperatingModelModeV1 =
  | 'PRESERVE_R7'
  | 'STRICT_R8'
  | 'REJECT_INCONSISTENT';
export type ComplianceReadModeV1 = 'R7_TABLE' | 'R8_RPC' | 'REJECT_INCONSISTENT';
export type SettlementBundleReadModeV1 =
  | 'EMPTY_PRE_ACTIVATION'
  | 'STRICT_R8_DB'
  | 'REJECT_INCONSISTENT';

export type SettlementPersistedListGateV1 =
  | { action: 'RETURN_EMPTY_NO_DB' }
  | { action: 'REJECT_BEFORE_DB' }
  | { action: 'QUERY_DB_FAIL_CLOSED' };

export function resolveCreatorReferralClearanceModeV1(
  env: NodeJS.ProcessEnv = process.env,
): CreatorReferralClearanceModeV1 {
  switch (resolveR8CreatorCommercialContractAuthorityV1(env)) {
    case 'ISOLATED_R8_STRUCTURAL':
      return 'R8_RPC';
    case 'FAIL_CLOSED_INCONSISTENT':
      return 'REJECT_INCONSISTENT';
    case 'PRE_ACTIVATION_R7':
      return 'R7_TABLE';
  }
}

export function resolveReferralOperatingModelModeV1(
  env: NodeJS.ProcessEnv = process.env,
): ReferralOperatingModelModeV1 {
  switch (resolveR8CreatorCommercialContractAuthorityV1(env)) {
    case 'ISOLATED_R8_STRUCTURAL':
      return 'STRICT_R8';
    case 'FAIL_CLOSED_INCONSISTENT':
      return 'REJECT_INCONSISTENT';
    case 'PRE_ACTIVATION_R7':
      return 'PRESERVE_R7';
  }
}

export function resolveComplianceReadModeV1(
  env: NodeJS.ProcessEnv = process.env,
): ComplianceReadModeV1 {
  switch (resolveR8CreatorCommercialContractAuthorityV1(env)) {
    case 'ISOLATED_R8_STRUCTURAL':
      return 'R8_RPC';
    case 'FAIL_CLOSED_INCONSISTENT':
      return 'REJECT_INCONSISTENT';
    case 'PRE_ACTIVATION_R7':
      return 'R7_TABLE';
  }
}

export function resolveSettlementBundleReadModeV1(
  env: NodeJS.ProcessEnv = process.env,
): SettlementBundleReadModeV1 {
  switch (resolveR8CreatorCommercialContractAuthorityV1(env)) {
    case 'ISOLATED_R8_STRUCTURAL':
      return 'STRICT_R8_DB';
    case 'FAIL_CLOSED_INCONSISTENT':
      return 'REJECT_INCONSISTENT';
    case 'PRE_ACTIVATION_R7':
      return 'EMPTY_PRE_ACTIVATION';
  }
}

/** Settlement list gate derived from the three-state authority (no boolean collapse). */
export function resolveSettlementPersistedListGateV1(
  env: NodeJS.ProcessEnv = process.env,
): SettlementPersistedListGateV1 {
  switch (resolveR8CreatorCommercialContractAuthorityV1(env)) {
    case 'PRE_ACTIVATION_R7':
      return { action: 'RETURN_EMPTY_NO_DB' };
    case 'FAIL_CLOSED_INCONSISTENT':
      return { action: 'REJECT_BEFORE_DB' };
    case 'ISOLATED_R8_STRUCTURAL':
      return { action: 'QUERY_DB_FAIL_CLOSED' };
  }
}

export type R8ProviderCommercialOpsGateErrorV1 =
  | 'PROVIDER_SURFACE_INACTIVE'
  | 'COMMERCIAL_AUTHORITY_INCONSISTENT';

/** Fail-closed gate for creator-facing R8 provider DB / mutation entry points. */
export function evaluateR8ProviderCommercialOpsGateV1(
  env: NodeJS.ProcessEnv = process.env,
):
  | { ok: true }
  | { ok: false; error: R8ProviderCommercialOpsGateErrorV1 } {
  const authority = resolveR8CreatorCommercialContractAuthorityV1(env);
  if (authority === 'ISOLATED_R8_STRUCTURAL') {
    return { ok: true };
  }
  if (authority === 'PRE_ACTIVATION_R7') {
    return { ok: false, error: 'PROVIDER_SURFACE_INACTIVE' };
  }
  return { ok: false, error: 'COMMERCIAL_AUTHORITY_INCONSISTENT' };
}

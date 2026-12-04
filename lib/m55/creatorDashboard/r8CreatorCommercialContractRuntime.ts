import { isM55ProductionRuntime } from '../creatorProvider/runtimeEnvironment';

/** Same env key as r8IsolatedSupabaseAlignment (string only — avoid heavy alignment import). */
const M55_R8_ISOLATED_SUPABASE_STACK_PROJECT_ID_ENV = 'M55_R8_ISOLATED_SUPABASE_STACK_PROJECT_ID';

/**
 * R8 creator-commercial schema contract boundary.
 *
 * Reuses existing runtime authority (not DB error inference, not a new product flag):
 * - Production / Vercel Preview: R7 commercial paths (shared Production DB; R8 not activated).
 * - Authorized isolated local stack: strict R8 RPC / operating-model / settlement contracts.
 *
 * Never treats schema-cache / missing-object PostgREST errors as activation evidence.
 */
export function isR8CreatorCommercialContractRuntimeV1(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (isM55ProductionRuntime(env)) return false;
  if (env.VERCEL_ENV === 'preview') return false;

  const isolatedDb = String(env.M55_R8_ISOLATED_DATABASE_URL ?? '').trim();
  const stackProjectId = String(env[M55_R8_ISOLATED_SUPABASE_STACK_PROJECT_ID_ENV] ?? '').trim();
  return isolatedDb.length > 0 || stackProjectId.length > 0;
}

export type CreatorReferralClearanceModeV1 = 'R7_TABLE' | 'R8_RPC';
export type ReferralOperatingModelModeV1 = 'PRESERVE_R7' | 'STRICT_R8';
export type ComplianceReadModeV1 = 'R7_TABLE' | 'R8_RPC';
export type SettlementBundleReadModeV1 = 'EMPTY_PRE_ACTIVATION' | 'STRICT_R8_DB';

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

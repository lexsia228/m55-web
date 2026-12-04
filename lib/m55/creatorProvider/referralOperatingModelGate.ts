import 'server-only';
import { evaluateProviderDisbursementGateV1 } from './providerFreshness';
import { isProviderCapabilityDowngradeActiveFromDbV1 } from './providerDowngradePersistence';
import { loadTaxProfileV1 } from './taxProfileRepository';
import { getSupabaseAdmin } from '../../supabaseAdmin';
import { isMissingSchemaObjectErrorV1 } from '../creatorDashboard/r7ProductionSchemaCompat';

export type OperatingModelReferralGateResultV1 =
  | { kind: 'SCHEMA_ABSENT' }
  | { kind: 'EVALUATED'; met: boolean };

/**
 * R8 operating-model referral gate.
 * - SCHEMA_ABSENT: R8 provider tables not applied yet → callers keep R7 referral permission.
 * - EVALUATED: schema present → strict provider readiness (missing row / not ready = false).
 */
export async function evaluateOperatingModelReferralGateV1(
  creatorEconomicIdentityId: string,
): Promise<OperatingModelReferralGateResultV1> {
  const db = getSupabaseAdmin() as any;
  const { data, error } = await db
    .from('m55_r8_stripe_connected_accounts_v1')
    .select(
      'stripe_account_id,link_state,last_provider_snapshot,last_synced_at,provider_capability_downgrade_active',
    )
    .eq('creator_economic_identity_id', creatorEconomicIdentityId)
    .maybeSingle();

  if (error) {
    if (isMissingSchemaObjectErrorV1(error)) return { kind: 'SCHEMA_ABSENT' };
    return { kind: 'EVALUATED', met: false };
  }
  if (!data) {
    return { kind: 'EVALUATED', met: false };
  }

  let taxProfile = null;
  try {
    taxProfile = await loadTaxProfileV1(creatorEconomicIdentityId);
  } catch {
    return { kind: 'EVALUATED', met: false };
  }

  const snapshot = data.last_provider_snapshot as Parameters<
    typeof evaluateProviderDisbursementGateV1
  >[0]['snapshot'];
  const providerDowngradeActive =
    (data.provider_capability_downgrade_active as boolean | null) === true ||
    (await isProviderCapabilityDowngradeActiveFromDbV1({
      creatorEconomicIdentityId,
      storedSnapshot: snapshot,
    }));

  const gate = evaluateProviderDisbursementGateV1({
    stripeAccountId: (data.stripe_account_id as string | null) ?? null,
    linkState: data.link_state,
    snapshot,
    taxProfile,
    lastSyncedAt: (data.last_synced_at as string | null) ?? null,
    asOfUtc: new Date(),
    providerDowngradeActive,
  });

  return { kind: 'EVALUATED', met: gate.referralTransferReadinessPermitted };
}

/** @deprecated Prefer evaluateOperatingModelReferralGateV1 for Production-safe callers. */
export async function isOperatingModelReferralGateMetV1(
  creatorEconomicIdentityId: string,
): Promise<boolean> {
  const result = await evaluateOperatingModelReferralGateV1(creatorEconomicIdentityId);
  if (result.kind === 'SCHEMA_ABSENT') return false;
  return result.met;
}

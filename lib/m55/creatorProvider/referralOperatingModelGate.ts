import 'server-only';
import { evaluateProviderDisbursementGateV1 } from './providerFreshness';
import { isProviderCapabilityDowngradeActiveFromDbV1 } from './providerDowngradePersistence';
import { loadTaxProfileV1 } from './taxProfileRepository';
import { getSupabaseAdmin } from '../../supabaseAdmin';

/**
 * Strict R8 operating-model referral gate.
 * Call only under `ISOLATED_R8_STRUCTURAL` authority (never FAIL_CLOSED_INCONSISTENT).
 * Any DB / tax failure is fail-closed (met=false) — never schema-error permission.
 */
export async function isOperatingModelReferralGateMetV1(
  creatorEconomicIdentityId: string,
): Promise<boolean> {
  const db = getSupabaseAdmin() as any;
  const { data, error } = await db
    .from('m55_r8_stripe_connected_accounts_v1')
    .select(
      'stripe_account_id,link_state,last_provider_snapshot,last_synced_at,provider_capability_downgrade_active',
    )
    .eq('creator_economic_identity_id', creatorEconomicIdentityId)
    .maybeSingle();

  if (error || !data) {
    return false;
  }

  let taxProfile = null;
  try {
    taxProfile = await loadTaxProfileV1(creatorEconomicIdentityId);
  } catch {
    return false;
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

  return gate.referralTransferReadinessPermitted;
}

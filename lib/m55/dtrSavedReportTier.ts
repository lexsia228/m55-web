/**
 * Saved-report tier summary — light / FULL / legacy static (server-only).
 * Upgrade SKU is not an ownership body. Light→Full commercial completion is reflected
 * via wallet FULL-equivalent capability (1+4 cap 5), not dtr_core_full_v1 entitlement.
 */
import {
  DTR_CORE_FULL_V1,
  DTR_CORE_LIGHT_V1,
  DTR_CORE_STATIC_V1,
} from '../oneTimeCheckout';
import { getSupabaseAdmin } from '../supabaseAdmin';
import { getVisibleDtrReportSnapshot } from './dtrDraftDb';
import { hasSavedReportPaymentBacking } from './dtrSavedReportOwnership';
import { resolveSavedReportProductPaidStateV1 } from './dtrCurrentPaidAccess';
import { isFullEquivalentReplyWallet } from './reply/replyTicketCheckoutConstants';
import { readWalletLiveCountsV1 } from './reply/replyWalletSpendable';

export type SavedReportTierSummary = {
  hasLight: boolean;
  hasFull: boolean;
  hasLegacyStatic: boolean;
  canUpgradeFromLight: boolean;
  reportInstanceId: string | null;
};

export function deriveSavedReportTierSummary(params: {
  lightBacked: boolean;
  fullBacked: boolean;
  legacyStaticBacked: boolean;
  hasPaymentBacking: boolean;
  lightSnapshotReportInstanceId: string | null;
  walletFullEquivalent?: boolean;
}): SavedReportTierSummary {
  const walletFullEquivalent = params.walletFullEquivalent ?? false;
  const hasLight = params.lightBacked && !walletFullEquivalent;
  const hasFull = params.fullBacked || walletFullEquivalent;
  const hasLegacyStatic =
    params.legacyStaticBacked && !hasLight && !hasFull;
  const canUpgradeFromLight =
    params.lightBacked &&
    !params.fullBacked &&
    !walletFullEquivalent &&
    params.hasPaymentBacking &&
    params.lightSnapshotReportInstanceId != null;

  return {
    hasLight,
    hasFull,
    hasLegacyStatic,
    canUpgradeFromLight,
    reportInstanceId: canUpgradeFromLight
      ? params.lightSnapshotReportInstanceId
      : null,
  };
}

async function hasActiveProductBacking(
  db: any,
  userId: string,
  productId: string,
): Promise<boolean> {
  const state = await resolveSavedReportProductPaidStateV1(db, userId, productId);
  return state.kind === 'paid';
}

async function readWalletFullEquivalentForReport(
  db: any,
  userId: string,
  reportInstanceId: string | null,
): Promise<boolean> {
  if (!reportInstanceId?.trim()) return false;
  const { data, error } = await db
    .from('reply_ticket_wallets')
    .select('id, status')
    .eq('user_id', userId)
    .eq('report_instance_id', reportInstanceId.trim())
    .maybeSingle();
  if (error || !data || data.status !== 'active') return false;
  // Lifetime counters keep refunded history; only purchases that are still valid decide the tier.
  const live = await readWalletLiveCountsV1(db, String(data.id));
  return live !== null && isFullEquivalentReplyWallet(live.included, live.purchased);
}

export async function resolveSavedReportTierSummary(
  userId: string,
): Promise<SavedReportTierSummary> {
  try {
    const db = getSupabaseAdmin();
    const [
      lightBacked,
      fullBacked,
      legacyStaticBacked,
      hasPaymentBacking,
      lightSnap,
    ] = await Promise.all([
      hasActiveProductBacking(db, userId, DTR_CORE_LIGHT_V1),
      hasActiveProductBacking(db, userId, DTR_CORE_FULL_V1),
      hasActiveProductBacking(db, userId, DTR_CORE_STATIC_V1),
      hasSavedReportPaymentBacking(db, userId),
      getVisibleDtrReportSnapshot(userId, DTR_CORE_LIGHT_V1),
    ]);

    const lightSnapshotReportInstanceId = lightSnap?.reportInstanceId ?? null;
    const walletFullEquivalent = await readWalletFullEquivalentForReport(
      db,
      userId,
      lightSnapshotReportInstanceId,
    );

    return deriveSavedReportTierSummary({
      lightBacked,
      fullBacked,
      legacyStaticBacked,
      hasPaymentBacking,
      lightSnapshotReportInstanceId,
      walletFullEquivalent,
    });
  } catch {
    return {
      hasLight: false,
      hasFull: false,
      hasLegacyStatic: false,
      canUpgradeFromLight: false,
      reportInstanceId: null,
    };
  }
}

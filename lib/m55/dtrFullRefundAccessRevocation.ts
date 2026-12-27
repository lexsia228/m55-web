/**
 * Full-refund access revocation for saved-report purchases.
 * Partial refunds never enter this module.
 * Shared rights and independently purchased tickets are preserved when another valid source remains.
 */
import { DTR_SAVED_REPORT_OWNERSHIP_PRODUCT_IDS } from '../oneTimeCheckout';
import { DTR_CORE_RIGHT_KEY } from './dtrCoreCheckoutFulfillment';
import {
  ADDITIONAL_REPLY_TICKET_PRODUCT_KEY,
  DTR_CORE_LIGHT_TO_FULL_UPGRADE_V1_PRODUCT_KEY,
} from './reply/replyTicketCheckoutConstants';
import { resolveSavedReportCurrentPaidAccessV1 } from './dtrCurrentPaidAccess';

const INDEPENDENT_TICKET_PRODUCT_KEYS = new Set<string>([
  ADDITIONAL_REPLY_TICKET_PRODUCT_KEY,
  DTR_CORE_LIGHT_TO_FULL_UPGRADE_V1_PRODUCT_KEY,
]);

export type WalletGrantLedgerRow = {
  event_type: string;
  delta: number;
  product_key?: string | null;
  stripe_payment_intent_id?: string | null;
};

export type FullRefundWalletPlan =
  | { action: 'noop'; reason: 'other_paid_purchase_remains' | 'already_reconciled' }
  | {
      action: 'adjust';
      nextInitialIncludedCount: number;
      nextPurchasedCount: number;
      nextAvailableCount: number;
      availableDelta: number;
    }
  | { action: 'unsafe_mixed_consumption' };

function nonNegInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.trunc(value));
}

export function countIndependentPurchasedUnitsV1(
  rows: WalletGrantLedgerRow[],
  refundedPaymentIntentId: string | null,
): number {
  let total = 0;
  for (const row of rows) {
    if (row.event_type !== 'purchase_grant') continue;
    const delta = nonNegInt(row.delta);
    if (delta <= 0) continue;
    const productKey = typeof row.product_key === 'string' ? row.product_key.trim() : '';
    const pi =
      typeof row.stripe_payment_intent_id === 'string'
        ? row.stripe_payment_intent_id.trim()
        : '';
    if (productKey && INDEPENDENT_TICKET_PRODUCT_KEYS.has(productKey)) {
      total += delta;
      continue;
    }
    if (pi && refundedPaymentIntentId && pi !== refundedPaymentIntentId) {
      total += delta;
    }
  }
  return total;
}

export function planFullRefundWalletAdjustmentV1(params: {
  initialIncludedCount: number;
  purchasedCount: number;
  consumedCount: number;
  availableCount: number;
  independentPurchasedGranted: number;
  otherActiveSavedReportPurchaseRemains: boolean;
}): FullRefundWalletPlan {
  if (params.otherActiveSavedReportPurchaseRemains) {
    return { action: 'noop', reason: 'other_paid_purchase_remains' };
  }

  const initial = nonNegInt(params.initialIncludedCount);
  const purchased = nonNegInt(params.purchasedCount);
  const consumed = nonNegInt(params.consumedCount);
  const available = nonNegInt(params.availableCount);
  const independent = Math.min(purchased, nonNegInt(params.independentPurchasedGranted));

  if (consumed === 0) {
    const nextInitial = 0;
    const nextPurchased = independent;
    const nextAvailable = nextPurchased;
    if (nextInitial === initial && nextPurchased === purchased && nextAvailable === available) {
      return { action: 'noop', reason: 'already_reconciled' };
    }
    return {
      action: 'adjust',
      nextInitialIncludedCount: nextInitial,
      nextPurchasedCount: nextPurchased,
      nextAvailableCount: nextAvailable,
      availableDelta: nextAvailable - available,
    };
  }

  if (independent === 0) {
    const nextAvailable = 0;
    const nextInitial = Math.min(initial, consumed);
    const nextPurchased = Math.max(0, consumed - nextInitial);
    if (nextAvailable === available && nextInitial === initial && nextPurchased === purchased) {
      return { action: 'noop', reason: 'already_reconciled' };
    }
    return {
      action: 'adjust',
      nextInitialIncludedCount: nextInitial,
      nextPurchasedCount: nextPurchased,
      nextAvailableCount: nextAvailable,
      availableDelta: nextAvailable - available,
    };
  }

  return { action: 'unsafe_mixed_consumption' };
}

export async function applyFullRefundSavedReportAccessRevocationV1(params: {
  db: any;
  userId: string;
  productId: string;
  checkoutSessionId: string | null;
  paymentIntentId: string | null;
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { db, userId, productId, checkoutSessionId, paymentIntentId } = params;

  const { data: entitlement, error: entReadErr } = await db
    .from('entitlements')
    .select('id, status, stripe_session_id')
    .eq('user_id', userId)
    .eq('product_id', productId)
    .maybeSingle();
  if (entReadErr) return { ok: false, reason: 'entitlement_read_failed' };

  const currentSessionId =
    typeof entitlement?.stripe_session_id === 'string' ? entitlement.stripe_session_id : null;
  if (
    checkoutSessionId &&
    currentSessionId &&
    currentSessionId !== checkoutSessionId
  ) {
    return { ok: true };
  }

  const { error: revokeEntErr } = await db
    .from('entitlements')
    .update({ status: 'revoked' })
    .eq('user_id', userId)
    .eq('product_id', productId);
  if (revokeEntErr) return { ok: false, reason: 'entitlement_revoke_failed' };

  const remainingPaid = await resolveSavedReportCurrentPaidAccessV1(db, userId);
  if (remainingPaid.kind === 'read_error') {
    return { ok: false, reason: 'remaining_paid_access_read_failed' };
  }

  if (remainingPaid.kind !== 'paid') {
    const { error: delErr } = await db
      .from('entitlement_rights')
      .delete()
      .eq('user_id', userId)
      .eq('right_key', DTR_CORE_RIGHT_KEY);
    if (delErr) return { ok: false, reason: 'right_delete_failed' };
  }

  const walletResult = await reconcileWalletAfterFullRefundV1({
    db,
    userId,
    paymentIntentId,
    otherActiveSavedReportPurchaseRemains: remainingPaid.kind === 'paid',
  });
  if (!walletResult.ok) return walletResult;

  return { ok: true };
}

async function reconcileWalletAfterFullRefundV1(params: {
  db: any;
  userId: string;
  paymentIntentId: string | null;
  otherActiveSavedReportPurchaseRemains: boolean;
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { db, userId, paymentIntentId, otherActiveSavedReportPurchaseRemains } = params;

  const { data: wallets, error: walletErr } = await db
    .from('reply_ticket_wallets')
    .select(
      'id, initial_included_count, purchased_count, consumed_count, available_count, status, report_instance_id',
    )
    .eq('user_id', userId);
  if (walletErr) return { ok: false, reason: 'wallet_read_failed' };
  const walletRows = Array.isArray(wallets) ? wallets : [];
  if (walletRows.length === 0) return { ok: true };

  for (const wallet of walletRows) {
    const { data: ledgerRows, error: ledgerErr } = await db
      .from('reply_wallet_ledgers')
      .select('event_type, delta, product_key, stripe_payment_intent_id')
      .eq('wallet_id', wallet.id);
    if (ledgerErr) return { ok: false, reason: 'wallet_ledger_read_failed' };

    const independent = countIndependentPurchasedUnitsV1(
      Array.isArray(ledgerRows) ? ledgerRows : [],
      paymentIntentId,
    );
    const plan = planFullRefundWalletAdjustmentV1({
      initialIncludedCount: Number(wallet.initial_included_count),
      purchasedCount: Number(wallet.purchased_count),
      consumedCount: Number(wallet.consumed_count),
      availableCount: Number(wallet.available_count),
      independentPurchasedGranted: independent,
      otherActiveSavedReportPurchaseRemains,
    });

    if (plan.action === 'noop') continue;
    if (plan.action === 'unsafe_mixed_consumption') {
      console.info(
        '[dtrFullRefundAccess]',
        JSON.stringify({
          event: 'wallet_mixed_consumption_unresolved',
          user_id_present: true,
          wallet_id_present: true,
        }),
      );
      continue;
    }

    if (plan.nextAvailableCount < 0) {
      return { ok: false, reason: 'wallet_negative_available_blocked' };
    }

    const { error: updateErr } = await db
      .from('reply_ticket_wallets')
      .update({
        initial_included_count: plan.nextInitialIncludedCount,
        purchased_count: plan.nextPurchasedCount,
        available_count: plan.nextAvailableCount,
        updated_at: new Date().toISOString(),
      })
      .eq('id', wallet.id)
      .eq('consumed_count', wallet.consumed_count);
    if (updateErr) return { ok: false, reason: 'wallet_update_failed' };

    if (plan.availableDelta !== 0) {
      const { error: ledgerInsertErr } = await db.from('reply_wallet_ledgers').insert({
        user_id: userId,
        wallet_id: wallet.id,
        delta: plan.availableDelta,
        balance_after: plan.nextAvailableCount,
        event_type: 'recovery_adjust',
        source_of_grant: 'RECOVERY',
      });
      if (ledgerInsertErr) return { ok: false, reason: 'wallet_ledger_write_failed' };
    }
  }

  return { ok: true };
}

export function isSavedReportRefundProductId(productId: string): boolean {
  return (DTR_SAVED_REPORT_OWNERSHIP_PRODUCT_IDS as readonly string[]).includes(productId);
}

/**
 * Full-refund access revocation for saved-report purchases.
 * Partial refunds never enter this module.
 * Rights reconciliation is performed by the atomic database RPC.
 */
import { DTR_SAVED_REPORT_OWNERSHIP_PRODUCT_IDS } from '../oneTimeCheckout';

export type FullRefundReconcileOutcome =
  | 'succeeded'
  | 'already_reconciled'
  | 'durable_unresolved'
  | 'retryable_failure';

export type FullRefundReconcileResult =
  | { ok: true; outcome: 'succeeded' | 'already_reconciled' }
  | { ok: false; outcome: 'durable_unresolved' | 'retryable_failure'; reason: string };

export async function recordFullRefundChargeObservationV1(params: {
  db: any;
  paymentIntentId: string;
  checkoutSessionId: string;
  /** Null when the refund arrives before a provable owner exists. */
  userId: string | null;
  productId: string | null;
  amountJpy: number;
  amountRefundedJpy: number;
  stripeEventId: string;
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { data, error } = await params.db.rpc('m55_dtr_record_full_refund_charge_observation_v1', {
    p_payment_intent_id: params.paymentIntentId,
    p_checkout_session_id: params.checkoutSessionId,
    p_user_id: params.userId,
    p_product_id: params.productId,
    p_amount_jpy: params.amountJpy,
    p_amount_refunded_jpy: params.amountRefundedJpy,
    p_stripe_event_id: params.stripeEventId,
  });
  if (error) return { ok: false, reason: 'observation_rpc_failed' };
  const row = (data ?? {}) as Record<string, unknown>;
  if (row.ok !== true) {
    return { ok: false, reason: typeof row.reason === 'string' ? row.reason : 'observation_rejected' };
  }
  return { ok: true };
}

export async function applyFullRefundSavedReportAccessRevocationV1(params: {
  db: any;
  userId: string;
  productId: string;
  checkoutSessionId: string | null;
  paymentIntentId: string | null;
}): Promise<FullRefundReconcileResult> {
  const { db, userId, productId, checkoutSessionId, paymentIntentId } = params;
  if (!checkoutSessionId || !paymentIntentId) {
    return { ok: false, outcome: 'retryable_failure', reason: 'refund_identity_incomplete' };
  }

  const { data, error } = await db.rpc('m55_dtr_full_refund_rights_reconcile_v1', {
    p_payment_intent_id: paymentIntentId,
    p_checkout_session_id: checkoutSessionId,
    p_user_id: userId,
    p_product_id: productId,
  });
  if (error) {
    return { ok: false, outcome: 'retryable_failure', reason: 'reconcile_rpc_failed' };
  }

  const row = (data ?? {}) as Record<string, unknown>;
  const outcome = typeof row.outcome === 'string' ? row.outcome : '';
  if (row.ok === true && (outcome === 'succeeded' || outcome === 'already_reconciled')) {
    return { ok: true, outcome };
  }
  if (outcome === 'durable_unresolved') {
    return {
      ok: false,
      outcome: 'durable_unresolved',
      reason: typeof row.reason === 'string' ? row.reason : 'durable_unresolved',
    };
  }
  return {
    ok: false,
    outcome: 'retryable_failure',
    reason: typeof row.reason === 'string' ? row.reason : 'reconcile_rejected',
  };
}

export function isSavedReportRefundProductId(productId: string): boolean {
  return (DTR_SAVED_REPORT_OWNERSHIP_PRODUCT_IDS as readonly string[]).includes(productId);
}

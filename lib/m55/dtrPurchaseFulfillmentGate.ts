/**
 * DTR purchase fulfillment against the database rights contract. Server-only.
 *
 * Write-fence activation is deploy-operational only (service_role RPC
 * `m55_dtr_activate_wallet_write_fence_v1`). Application code must not activate it.
 */

/** The rights migration is not applied (or not yet in the PostgREST schema cache). */
export function isRightsContractAbsentError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 'PGRST202' || code === '42883' || code === 'PGRST205' || code === '42P01';
}

export type PurchaseRefundGate = 'clear' | 'refunded' | 'read_error';

export async function readPurchaseRefundGateV1(
  db: any,
  checkoutSessionId: string,
  paymentIntentId: string | null,
): Promise<PurchaseRefundGate> {
  const { data, error } = await db.rpc('m55_dtr_purchase_fulfillment_blocked_by_refund_v1', {
    p_checkout_session_id: checkoutSessionId,
    p_payment_intent_id: paymentIntentId,
  });
  if (error || typeof data !== 'boolean') return 'read_error';
  return data ? 'refunded' : 'clear';
}

export type SavedReportFulfillResult =
  | { ok: true; fulfillmentNewlyCreated: boolean }
  | { ok: false; reason: 'purchase_refunded' | 'purchase_revoked' | 'db_error'; detail?: string };

/**
 * Records the purchase, entitlement, right and contracted reply grants in one transaction.
 * Without the rights migration this fails before any write, so a retry completes the purchase.
 */
export async function fulfillSavedReportPurchaseV1(
  db: any,
  params: {
    userId: string;
    productId: string;
    checkoutSessionId: string;
    paymentIntentId: string | null;
    eventId: string;
  },
): Promise<SavedReportFulfillResult> {
  const { data, error } = await db.rpc('m55_dtr_saved_report_fulfill_v1', {
    p_user_id: params.userId,
    p_product_id: params.productId,
    p_checkout_session_id: params.checkoutSessionId,
    p_payment_intent_id: params.paymentIntentId,
    p_event_id: params.eventId,
  });
  if (error) {
    return {
      ok: false,
      reason: 'db_error',
      detail: isRightsContractAbsentError(error)
        ? 'rights_contract_absent'
        : String(error.message ?? error),
    };
  }
  const row = (data ?? {}) as Record<string, unknown>;
  if (row.ok === true) {
    return { ok: true, fulfillmentNewlyCreated: row.fulfillment_newly_created === true };
  }
  if (row.reason === 'purchase_refunded' || row.reason === 'purchase_revoked') {
    return { ok: false, reason: row.reason };
  }
  return { ok: false, reason: 'db_error', detail: String(row.reason ?? 'fulfillment_rejected') };
}

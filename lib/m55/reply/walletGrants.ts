type IncludedGrantResult =
  | { applied: true; walletId: string; availableAfter: number }
  | { applied: false; reason: 'already_granted' | 'wallet_conflict' };

export type PurchasedTopUpGrantResult =
  | { applied: true; walletId: string; availableAfter: number; purchasedDelta: number }
  | {
      applied: false;
      reason: 'already_full_equivalent' | 'wallet_not_found' | 'no_delta' | 'wallet_conflict';
    };

export type SavedReportGrantIdentity = {
  productId: string;
  checkoutSessionId: string;
  paymentIntentId: string | null;
};

function requireGrantIdentity(identity: SavedReportGrantIdentity | undefined): SavedReportGrantIdentity {
  const productId = identity?.productId?.trim() ?? '';
  const checkoutSessionId = identity?.checkoutSessionId?.trim() ?? '';
  if (!productId || !checkoutSessionId) {
    throw new Error('saved_report_grant_identity_required');
  }
  return {
    productId,
    checkoutSessionId,
    paymentIntentId: identity?.paymentIntentId?.trim() || null,
  };
}

async function callSavedReportGrantRpc(
  db: any,
  userId: string,
  identity: SavedReportGrantIdentity,
  grantKind: 'included' | 'full_topup',
): Promise<Record<string, unknown>> {
  const { data, error } = await db.rpc('m55_dtr_saved_report_wallet_grant_v1', {
    p_user_id: userId,
    p_product_id: identity.productId,
    p_checkout_session_id: identity.checkoutSessionId,
    p_payment_intent_id: identity.paymentIntentId,
    p_grant_kind: grantKind,
  });
  if (error) {
    throw error;
  }
  const row = (data ?? {}) as Record<string, unknown>;
  if (row.ok !== true) {
    const reason = typeof row.reason === 'string' ? row.reason : 'saved_report_grant_failed';
    if (reason === 'purchase_refunded') {
      throw new Error('purchase_refunded');
    }
    throw new Error(reason);
  }
  return row;
}

/**
 * 初回同梱返書を1件だけ付与する。
 * 正本判定は DB 契約（返金されていない購入の有効枠）。同一購入への再付与はしない。
 */
export async function grantInitialIncludedReplyIfNeeded(
  db: any,
  userId: string,
  identity?: SavedReportGrantIdentity,
): Promise<IncludedGrantResult> {
  const grantIdentity = requireGrantIdentity(identity);
  const row = await callSavedReportGrantRpc(db, userId, grantIdentity, 'included');
  if (row.applied === true) {
    return {
      applied: true,
      walletId: String(row.wallet_id),
      availableAfter: Number(row.available_after),
    };
  }
  if (row.reason === 'wallet_conflict') {
    return { applied: false, reason: 'wallet_conflict' };
  }
  return { applied: false, reason: 'already_granted' };
}

export async function grantPurchasedReplyTickets(
  _db: any,
  _userId: string,
  _ticketCount: number,
): Promise<{ walletId: string; availableAfter: number }> {
  throw new Error('grantPurchasedReplyTickets_retired_unscoped_writer');
}

/**
 * FULL purchased units (1+4). The database decides the delta from purchases that are still valid;
 * lifetime counters keep refunded history and cannot decide it.
 */
export async function grantPurchasedTopUpToFullEquivalentIfNeeded(
  db: any,
  userId: string,
  identity?: SavedReportGrantIdentity,
): Promise<PurchasedTopUpGrantResult> {
  const grantIdentity = requireGrantIdentity(identity);
  const row = await callSavedReportGrantRpc(db, userId, grantIdentity, 'full_topup');
  if (row.applied === true) {
    return {
      applied: true,
      walletId: String(row.wallet_id),
      availableAfter: Number(row.available_after),
      purchasedDelta: Number(row.purchased_delta),
    };
  }
  if (row.reason === 'already_full_equivalent') {
    return { applied: false, reason: 'already_full_equivalent' };
  }
  if (row.reason === 'no_delta') {
    return { applied: false, reason: 'no_delta' };
  }
  if (row.reason === 'wallet_not_found') {
    return { applied: false, reason: 'wallet_not_found' };
  }
  return { applied: false, reason: 'wallet_conflict' };
}

export async function relinkSavedReportWalletV1(
  db: any,
  userId: string,
  reportInstanceId: string,
): Promise<{ ok: true; rowsUpdated: number } | { ok: false; reason: string }> {
  const { data, error } = await db.rpc('m55_dtr_relink_wallet_report_v1', {
    p_user_id: userId,
    p_report_instance_id: reportInstanceId,
  });
  if (error) {
    return { ok: false, reason: 'relink_rpc_failed' };
  }
  const row = (data ?? {}) as Record<string, unknown>;
  if (row.ok !== true) {
    return { ok: false, reason: typeof row.reason === 'string' ? row.reason : 'relink_failed' };
  }
  return { ok: true, rowsUpdated: Number(row.rows_updated ?? 0) };
}

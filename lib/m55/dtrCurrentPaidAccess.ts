/**
 * Current saved-report paid-access authority.
 * Snapshot rows and historical fulfillment are not sufficient proof of current paid access.
 * Revoked entitlement is authoritative over leftover fulfillment for that product.
 * Missing entitlement + historical fulfillment remains legacy compatibility unless that
 * purchase has a durable full-refund reconciliation.
 */
import { DTR_SAVED_REPORT_OWNERSHIP_PRODUCT_IDS } from '../oneTimeCheckout';
import { isRightsContractAbsentError } from './dtrPurchaseFulfillmentGate';

export type SavedReportProductPaidState =
  | { kind: 'paid'; source: 'active_entitlement' | 'legacy_fulfillment' }
  | { kind: 'unpaid' }
  | { kind: 'read_error' };

export type SavedReportCurrentPaidAccess =
  | {
      kind: 'paid';
      productId: string;
      source: 'active_entitlement' | 'legacy_fulfillment';
    }
  | { kind: 'unpaid' }
  | { kind: 'read_error' };

async function sessionHasFullRefundDispositionV1(
  db: any,
  checkoutSessionId: string | null | undefined,
): Promise<'none' | 'reconciled' | 'unresolved' | 'read_error'> {
  const sessionId = typeof checkoutSessionId === 'string' ? checkoutSessionId.trim() : '';
  if (!sessionId) return 'none';
  const { data, error } = await db
    .from('m55_dtr_full_refund_rights_reconciliations_v1')
    .select('status')
    .eq('checkout_session_id', sessionId)
    .maybeSingle();
  // Before the rights migration no reconciliation can exist; owners keep access.
  if (error) return isRightsContractAbsentError(error) ? 'none' : 'read_error';
  const status = typeof data?.status === 'string' ? data.status : null;
  if (status === 'succeeded') return 'reconciled';
  if (status === 'unresolved') return 'unresolved';
  return 'none';
}

export async function resolveSavedReportProductPaidStateV1(
  db: any,
  userId: string,
  productId: string,
): Promise<SavedReportProductPaidState> {
  const { data: entRow, error: entErr } = await db
    .from('entitlements')
    .select('id, status, stripe_session_id')
    .eq('user_id', userId)
    .eq('product_id', productId)
    .maybeSingle();
  if (entErr) return { kind: 'read_error' };

  const status = typeof entRow?.status === 'string' ? entRow.status : null;
  const sessionId =
    typeof entRow?.stripe_session_id === 'string' ? entRow.stripe_session_id : null;

  if (status === 'active') {
    const refundState = await sessionHasFullRefundDispositionV1(db, sessionId);
    if (refundState === 'read_error') return { kind: 'read_error' };
    if (refundState === 'reconciled' || refundState === 'unresolved') {
      return { kind: 'unpaid' };
    }
    return { kind: 'paid', source: 'active_entitlement' };
  }
  if (status === 'revoked') {
    return { kind: 'unpaid' };
  }
  if (status != null) {
    return { kind: 'unpaid' };
  }

  const { data: otfRow, error: otfErr } = await db
    .from('one_time_fulfillments')
    .select('checkout_session_id')
    .eq('user_id', userId)
    .eq('product_id', productId)
    .order('fulfilled_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (otfErr) return { kind: 'read_error' };
  if (otfRow) {
    const fulfillmentSession =
      typeof otfRow.checkout_session_id === 'string' ? otfRow.checkout_session_id : null;
    const refundState = await sessionHasFullRefundDispositionV1(db, fulfillmentSession);
    if (refundState === 'read_error') return { kind: 'read_error' };
    if (refundState === 'reconciled' || refundState === 'unresolved') {
      return { kind: 'unpaid' };
    }
    return { kind: 'paid', source: 'legacy_fulfillment' };
  }
  return { kind: 'unpaid' };
}

export async function resolveSavedReportCurrentPaidAccessV1(
  db: any,
  userId: string,
): Promise<SavedReportCurrentPaidAccess> {
  let sawReadError = false;
  for (const productId of DTR_SAVED_REPORT_OWNERSHIP_PRODUCT_IDS) {
    const state = await resolveSavedReportProductPaidStateV1(db, userId, productId);
    if (state.kind === 'read_error') {
      sawReadError = true;
      continue;
    }
    if (state.kind === 'paid') {
      return { kind: 'paid', productId, source: state.source };
    }
  }
  if (sawReadError) return { kind: 'read_error' };
  return { kind: 'unpaid' };
}

export async function hasCurrentSavedReportPaidAccessV1(
  db: any,
  userId: string,
): Promise<boolean> {
  const access = await resolveSavedReportCurrentPaidAccessV1(db, userId);
  return access.kind === 'paid';
}

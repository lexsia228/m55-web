/**
 * Saved-report ownership helpers — light / FULL / legacy static SKU mapping (server-only).
 */
import {
  DTR_SAVED_REPORT_OWNERSHIP_PRODUCT_IDS,
  isDtrCoreSavedReportOneTimeProduct,
} from '../oneTimeCheckout';
import {
  getLatestDtrReportSnapshotIncludingHidden,
  getVisibleDtrReportSnapshot,
  readLatestDtrReportSnapshotStrictV1,
  readVisibleDtrReportSnapshotStrictV1,
  type DtrReportSnapshotReadOutcome,
  type DtrReportSnapshotLatestReadOutcome,
  type DtrReportSnapshotRow,
} from './dtrDraftDb';

export { DTR_SAVED_REPORT_OWNERSHIP_PRODUCT_IDS };

export function isDtrSavedReportOwnershipProductId(productId: string): boolean {
  return isDtrCoreSavedReportOneTimeProduct(productId);
}

/** Commerce / hide / repurchase gate — fail-closed snapshot disposition. */
export type SavedReportSnapshotCommerceState =
  | { kind: 'visible'; row: DtrReportSnapshotRow }
  | { kind: 'hidden_only' }
  | { kind: 'absent' }
  | { kind: 'read_error' };

export type SavedReportSnapshotCommerceReaders = {
  readVisible: (userId: string, productId: string) => Promise<DtrReportSnapshotReadOutcome>;
  readLatest: (userId: string, productId: string) => Promise<DtrReportSnapshotLatestReadOutcome>;
};

const defaultCommerceReaders: SavedReportSnapshotCommerceReaders = {
  readVisible: readVisibleDtrReportSnapshotStrictV1,
  readLatest: readLatestDtrReportSnapshotStrictV1,
};

/**
 * Strict saved-report snapshot disposition for repurchase and hide (FULL → LIGHT → legacy STATIC).
 * Never treats including-hidden rows as hidden unless `user_hidden_at` is set.
 */
export async function resolveSavedReportSnapshotCommerceStateV1(
  userId: string,
  readers: SavedReportSnapshotCommerceReaders = defaultCommerceReaders,
): Promise<SavedReportSnapshotCommerceState> {
  for (const productId of DTR_SAVED_REPORT_OWNERSHIP_PRODUCT_IDS) {
    const visible = await readers.readVisible(userId, productId);
    if (!visible.ok) {
      return { kind: 'read_error' };
    }
    if (visible.row) {
      return { kind: 'visible', row: visible.row };
    }
  }

  let sawHiddenRow = false;
  for (const productId of DTR_SAVED_REPORT_OWNERSHIP_PRODUCT_IDS) {
    const latest = await readers.readLatest(userId, productId);
    if (!latest.ok) {
      return { kind: 'read_error' };
    }
    if (!latest.row) {
      continue;
    }
    if (latest.row.user_hidden_at == null) {
      return { kind: 'visible', row: latest.row };
    }
    sawHiddenRow = true;
  }

  if (sawHiddenRow) {
    return { kind: 'hidden_only' };
  }
  return { kind: 'absent' };
}

/** Latest visible snapshot across FULL → light → legacy static. */
export async function getVisibleSavedReportSnapshot(
  userId: string,
): Promise<DtrReportSnapshotRow | null> {
  for (const productId of DTR_SAVED_REPORT_OWNERSHIP_PRODUCT_IDS) {
    const snap = await getVisibleDtrReportSnapshot(userId, productId);
    if (snap) return snap;
  }
  return null;
}

/** Confirmed hidden-only saved-report family (strict reads; false on read_error). */
export async function hasHiddenOnlySavedReportSnapshot(userId: string): Promise<boolean> {
  const state = await resolveSavedReportSnapshotCommerceStateV1(userId);
  return state.kind === 'hidden_only';
}

export async function hasSavedReportPaymentBacking(
  db: any,
  userId: string,
): Promise<boolean> {
  for (const productId of DTR_SAVED_REPORT_OWNERSHIP_PRODUCT_IDS) {
    const { data: entRow, error: entErr } = await db
      .from('entitlements')
      .select('id')
      .eq('user_id', userId)
      .eq('product_id', productId)
      .eq('status', 'active')
      .maybeSingle();
    if (!entErr && entRow) return true;

    const { data: otfRow, error: otfErr } = await db
      .from('one_time_fulfillments')
      .select('checkout_session_id')
      .eq('user_id', userId)
      .eq('product_id', productId)
      .order('fulfilled_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!otfErr && otfRow) return true;
  }
  return false;
}

export async function findActiveSavedReportEntitlement(
  db: any,
  userId: string,
): Promise<{ id: string; product_id: string; status: string } | null> {
  for (const productId of DTR_SAVED_REPORT_OWNERSHIP_PRODUCT_IDS) {
    const { data: entRow, error: entErr } = await db
      .from('entitlements')
      .select('id, product_id, status')
      .eq('user_id', userId)
      .eq('product_id', productId)
      .eq('status', 'active')
      .maybeSingle();
    if (!entErr && entRow) {
      return entRow as { id: string; product_id: string; status: string };
    }
  }
  return null;
}
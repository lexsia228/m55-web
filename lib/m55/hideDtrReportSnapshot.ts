/**
 * Server-only: soft-hide visible DTR report snapshot (user-facing 削除).
 * Updates hide columns only — no DELETE, no envelope/profile mutation.
 *
 * Targets the user's current visible saved-report snapshot (FULL → LIGHT → legacy STATIC).
 */
import { getSupabaseAdmin } from '../supabaseAdmin';
import { resolveSavedReportSnapshotCommerceStateV1 } from './dtrSavedReportOwnership';

export const DTR_USER_HIDDEN_SOURCE_MY_PANEL = 'my_panel' as const;

/** Non-PII audit slug — no freeform user input. */
export const DTR_USER_HIDDEN_REASON_USER_DELETE = 'user_delete' as const;

const HIDE_UPDATE_KEYS = [
  'user_hidden_at',
  'user_hidden_source',
  'user_hidden_reason',
] as const;

export type HideDtrReportSnapshotErrorCode =
  | 'no_visible_snapshot'
  | 'already_hidden'
  | 'hide_failed';

export type HideDtrReportSnapshotResult =
  | { ok: true; productId: string }
  | { ok: false; code: HideDtrReportSnapshotErrorCode };

export type UserHideSnapshotUpdateRow = {
  user_hidden_at: string;
  user_hidden_source: typeof DTR_USER_HIDDEN_SOURCE_MY_PANEL;
  user_hidden_reason: typeof DTR_USER_HIDDEN_REASON_USER_DELETE;
};

/** Columns allowed on hide UPDATE (tests + SSOT guard). */
export function buildUserHideSnapshotUpdateRow(now: Date = new Date()): UserHideSnapshotUpdateRow {
  return {
    user_hidden_at: now.toISOString(),
    user_hidden_source: DTR_USER_HIDDEN_SOURCE_MY_PANEL,
    user_hidden_reason: DTR_USER_HIDDEN_REASON_USER_DELETE,
  };
}

export function isAllowedHideUpdatePayload(payload: Record<string, unknown>): boolean {
  const keys = Object.keys(payload);
  if (keys.length !== HIDE_UPDATE_KEYS.length) return false;
  return keys.every((k) => (HIDE_UPDATE_KEYS as readonly string[]).includes(k));
}

/**
 * Soft-hide the current visible saved-report snapshot for the user.
 * Hidden-only state returns `already_hidden` without a second UPDATE.
 * Read failures return `hide_failed` (no cross-SKU fallthrough).
 */
export async function hideVisibleDtrReportSnapshotForUser(
  userId: string,
): Promise<HideDtrReportSnapshotResult> {
  const state = await resolveSavedReportSnapshotCommerceStateV1(userId);
  if (state.kind === 'read_error') {
    return { ok: false, code: 'hide_failed' };
  }
  if (state.kind === 'hidden_only') {
    return { ok: false, code: 'already_hidden' };
  }
  if (state.kind === 'absent') {
    return { ok: false, code: 'no_visible_snapshot' };
  }

  const visible = state.row;
  const productId = visible.product_id;
  const patch = buildUserHideSnapshotUpdateRow();
  if (!isAllowedHideUpdatePayload(patch)) {
    return { ok: false, code: 'hide_failed' };
  }

  try {
    const db = getSupabaseAdmin() as any;
    const { data, error } = await db
      .from('dtr_report_snapshots')
      .update(patch)
      .eq('id', visible.reportInstanceId)
      .eq('user_id', userId)
      .eq('product_id', productId)
      .is('user_hidden_at', null)
      .select('id')
      .maybeSingle();

    if (error) {
      const e = error as { code?: string; message?: string };
      console.error(
        '[hideDtrReportSnapshot] update failed',
        JSON.stringify({ code: e.code ?? null, message: e.message ?? null }),
      );
      return { ok: false, code: 'hide_failed' };
    }

    if (!data) {
      return { ok: false, code: 'already_hidden' };
    }

    return { ok: true, productId };
  } catch (e) {
    console.error('[hideDtrReportSnapshot] unexpected', String(e));
    return { ok: false, code: 'hide_failed' };
  }
}
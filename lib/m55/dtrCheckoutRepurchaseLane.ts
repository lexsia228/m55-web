/**
 * DTR core checkout snapshot gate — visible blocks; hidden-only enables repurchase lane.
 * Server-only. No Stripe calls.
 *
 * Uses the same saved-report SKU family resolution as ownership (FULL → LIGHT → legacy STATIC).
 */
import type { DtrReportSnapshotRow } from './dtrDraftDb';
import {
  getVisibleSavedReportSnapshot,
  hasHiddenOnlySavedReportSnapshot,
} from './dtrSavedReportOwnership';

export type DtrCoreCheckoutSnapshotGateResult =
  | { action: 'block_already_purchased' }
  | { action: 'allow'; repurchaseLane: boolean };

export type DtrCheckoutSnapshotReaders = {
  getVisibleSavedReport: (userId: string) => Promise<DtrReportSnapshotRow | null>;
  hasHiddenOnlySavedReport: (userId: string) => Promise<boolean>;
};

const defaultReaders: DtrCheckoutSnapshotReaders = {
  getVisibleSavedReport: getVisibleSavedReportSnapshot,
  hasHiddenOnlySavedReport: hasHiddenOnlySavedReportSnapshot,
};

/**
 * Resolves whether checkout must block on an existing saved report.
 * - Visible snapshot on any saved-report SKU → block (already_purchased).
 * - Hidden-only rows on any saved-report SKU → allow checkout (repurchase lane).
 * - No snapshot rows → allow; fulfillment_pending rules apply separately when owned without snapshot.
 */
export async function resolveDtrCoreCheckoutSnapshotGate(
  userId: string,
  readers: DtrCheckoutSnapshotReaders = defaultReaders,
): Promise<DtrCoreCheckoutSnapshotGateResult> {
  const visible = await readers.getVisibleSavedReport(userId);
  if (visible) {
    return { action: 'block_already_purchased' };
  }
  const hiddenOnly = await readers.hasHiddenOnlySavedReport(userId);
  return {
    action: 'allow',
    repurchaseLane: hiddenOnly,
  };
}
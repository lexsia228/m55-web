/**
 * DTR core checkout snapshot gate — visible blocks; hidden-only enables repurchase lane.
 * Server-only. No Stripe calls.
 *
 * Uses strict saved-report SKU family resolution (FULL → LIGHT → legacy STATIC).
 */
import {
  resolveSavedReportSnapshotCommerceStateV1,
  type SavedReportSnapshotCommerceReaders,
  type SavedReportSnapshotCommerceState,
} from './dtrSavedReportOwnership';

export type DtrCoreCheckoutSnapshotGateResult =
  | { action: 'block_already_purchased' }
  | { action: 'block_snapshot_read_error' }
  | { action: 'allow'; repurchaseLane: boolean };

export type DtrCheckoutSnapshotReaders = {
  resolveCommerceState: (userId: string) => Promise<SavedReportSnapshotCommerceState>;
};

const defaultReaders: DtrCheckoutSnapshotReaders = {
  resolveCommerceState: (userId) => resolveSavedReportSnapshotCommerceStateV1(userId),
};

/**
 * Resolves whether checkout must block on an existing saved report.
 * - Visible snapshot on any saved-report SKU → block (already_purchased).
 * - Confirmed hidden-only → allow checkout (repurchase lane).
 * - Snapshot read failure → terminal block (checkout must not create Stripe session).
 * - No snapshot rows → allow; fulfillment_pending rules apply separately when owned without snapshot.
 */
export async function resolveDtrCoreCheckoutSnapshotGate(
  userId: string,
  readers: DtrCheckoutSnapshotReaders = defaultReaders,
): Promise<DtrCoreCheckoutSnapshotGateResult> {
  const state = await readers.resolveCommerceState(userId);
  if (state.kind === 'visible') {
    return { action: 'block_already_purchased' };
  }
  if (state.kind === 'read_error') {
    return { action: 'block_snapshot_read_error' };
  }
  if (state.kind === 'hidden_only') {
    return { action: 'allow', repurchaseLane: true };
  }
  return { action: 'allow', repurchaseLane: false };
}
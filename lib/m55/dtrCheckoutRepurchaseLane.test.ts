import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DTR_CORE_FULL_V1,
  DTR_CORE_LIGHT_V1,
  DTR_CORE_STATIC_V1,
} from '../oneTimeCheckout';
import { resolveDtrCoreCheckoutSnapshotGate } from './dtrCheckoutRepurchaseLane';
import type { DtrReportSnapshotRow } from './dtrDraftDb';
import type { SavedReportSnapshotCommerceState } from './dtrSavedReportOwnership';

const CHECKOUT_ROUTE = join(process.cwd(), 'app/api/purchase/checkout/route.ts');

function mockRow(id: string, productId: string): DtrReportSnapshotRow {
  return {
    reportInstanceId: id,
    user_id: 'user-1',
    product_id: productId,
    checkout_session_id: 'cs_test',
    profile_snapshot: { nickname: 'A', birthDate: '1990-01-01' },
    draft_snapshot: null,
    envelope_json: {} as DtrReportSnapshotRow['envelope_json'],
    engine_version: null,
    engine_context_json: null,
  };
}

function gateReaders(state: SavedReportSnapshotCommerceState) {
  return {
    resolveCommerceState: async () => state,
  };
}

describe('resolveDtrCoreCheckoutSnapshotGate', () => {
  it('visible legacy STATIC snapshot → block_already_purchased', async () => {
    const result = await resolveDtrCoreCheckoutSnapshotGate(
      'user-1',
      gateReaders({ kind: 'visible', row: mockRow('vis-1', DTR_CORE_STATIC_V1) }),
    );
    assert.deepEqual(result, { action: 'block_already_purchased' });
  });

  it('visible FULL snapshot → block_already_purchased', async () => {
    const result = await resolveDtrCoreCheckoutSnapshotGate(
      'user-1',
      gateReaders({ kind: 'visible', row: mockRow('full-1', DTR_CORE_FULL_V1) }),
    );
    assert.deepEqual(result, { action: 'block_already_purchased' });
  });

  it('visible LIGHT snapshot → block_already_purchased', async () => {
    const result = await resolveDtrCoreCheckoutSnapshotGate(
      'user-1',
      gateReaders({ kind: 'visible', row: mockRow('light-1', DTR_CORE_LIGHT_V1) }),
    );
    assert.deepEqual(result, { action: 'block_already_purchased' });
  });

  it('confirmed hidden-only → allow with repurchaseLane true', async () => {
    const result = await resolveDtrCoreCheckoutSnapshotGate(
      'user-1',
      gateReaders({ kind: 'hidden_only' }),
    );
    assert.deepEqual(result, { action: 'allow', repurchaseLane: true });
  });

  it('read_error → block_snapshot_read_error (terminal, distinct from absent)', async () => {
    const readError = await resolveDtrCoreCheckoutSnapshotGate(
      'user-1',
      gateReaders({ kind: 'read_error' }),
    );
    const absent = await resolveDtrCoreCheckoutSnapshotGate(
      'user-1',
      gateReaders({ kind: 'absent' }),
    );
    assert.deepEqual(readError, { action: 'block_snapshot_read_error' });
    assert.deepEqual(absent, { action: 'allow', repurchaseLane: false });
    assert.notDeepEqual(readError, absent);
  });

  it('no snapshot rows → allow with repurchaseLane false', async () => {
    const result = await resolveDtrCoreCheckoutSnapshotGate(
      'user-1',
      gateReaders({ kind: 'absent' }),
    );
    assert.deepEqual(result, { action: 'allow', repurchaseLane: false });
  });
});

describe('checkout route snapshot read_error terminal guard', () => {
  it('handles block_snapshot_read_error before ownership and Stripe price resolution', () => {
    const src = readFileSync(CHECKOUT_ROUTE, 'utf8');
    const readErrorGuard = src.indexOf("snapGate.action === 'block_snapshot_read_error'");
    const ownership = src.indexOf('await resolveEntryReportOwnership(userId)');
    const staleEscape = src.indexOf('allowNewCheckoutForStaleProfile = isStaleSessionEscapeAllowed()');
    const stripePrice = src.indexOf('const resolvedPrice = resolveOneTimeStripePriceId(productId)');
    assert.ok(readErrorGuard > 0, 'read_error guard present');
    assert.ok(ownership > 0, 'ownership resolution present');
    assert.ok(staleEscape > 0, 'stale-session escape present');
    assert.ok(stripePrice > 0, 'Stripe price resolution present');
    assert.ok(readErrorGuard < ownership, 'before ownership');
    assert.ok(readErrorGuard < staleEscape, 'before stale-session escape');
    assert.ok(readErrorGuard < stripePrice, 'before Stripe session path');
    const afterGuard = src.slice(readErrorGuard, readErrorGuard + 600);
    assert.ok(afterGuard.includes('publicCheckoutError(503)'));
  });
});

describe('checkout route repurchase wiring', () => {
  it('uses snapshot gate and skips fulfillment_pending when repurchaseLane', () => {
    const src = readFileSync(CHECKOUT_ROUTE, 'utf8');
    assert.ok(src.includes('resolveDtrCoreCheckoutSnapshotGate'));
    assert.ok(src.includes('repurchaseLane'));
    assert.ok(src.includes('block_already_purchased'));
    assert.ok(src.includes('block_snapshot_read_error'));
    assert.equal(src.includes('getVisibleDtrReportSnapshot'), false);
    assert.equal(src.includes('getLatestDtrReportSnapshotIncludingHidden'), false);
    assert.ok(src.includes('repurchase_lane_hidden_only') || src.includes('repurchaseLane'));
  });

  it('has no hard delete or snapshot body mutation', () => {
    const src = readFileSync(CHECKOUT_ROUTE, 'utf8');
    assert.equal(src.includes('.delete('), false);
    assert.equal(src.includes('envelope_json'), false);
  });

  it('visible snapshot blocks only while current paid access remains', () => {
    const src = readFileSync(CHECKOUT_ROUTE, 'utf8');
    const visible = src.indexOf("snapGate.action === 'block_already_purchased'");
    const block = src.slice(visible, visible + 900);
    assert.ok(visible > 0);
    assert.ok(block.includes('resolveSavedReportCurrentPaidAccessV1'));
    assert.ok(block.includes("code: 'already_purchased'"));
    assert.ok(block.indexOf('resolveSavedReportCurrentPaidAccessV1') < block.indexOf("code: 'already_purchased'"));
    assert.ok(src.includes("paidAccess.kind === 'read_error'"));
    assert.ok(src.includes('dtrRepurchaseLane = true'));
  });
});

describe('dtrCheckoutRepurchaseLane strict commerce wiring', () => {
  it('delegates to strict saved-report commerce state resolver', () => {
    const src = readFileSync(join(process.cwd(), 'lib/m55/dtrCheckoutRepurchaseLane.ts'), 'utf8');
    assert.ok(src.includes('resolveSavedReportSnapshotCommerceStateV1'));
    assert.equal(src.includes('hasHiddenOnlySavedReportSnapshot'), false);
  });
});
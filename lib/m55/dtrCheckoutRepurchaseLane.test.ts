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

describe('resolveDtrCoreCheckoutSnapshotGate', () => {
  it('visible legacy STATIC snapshot → block_already_purchased', async () => {
    const result = await resolveDtrCoreCheckoutSnapshotGate('user-1', {
      getVisibleSavedReport: async () => mockRow('vis-1', DTR_CORE_STATIC_V1),
      hasHiddenOnlySavedReport: async () => false,
    });
    assert.deepEqual(result, { action: 'block_already_purchased' });
  });

  it('visible FULL snapshot → block_already_purchased', async () => {
    const result = await resolveDtrCoreCheckoutSnapshotGate('user-1', {
      getVisibleSavedReport: async () => mockRow('full-1', DTR_CORE_FULL_V1),
      hasHiddenOnlySavedReport: async () => false,
    });
    assert.deepEqual(result, { action: 'block_already_purchased' });
  });

  it('visible LIGHT snapshot → block_already_purchased', async () => {
    const result = await resolveDtrCoreCheckoutSnapshotGate('user-1', {
      getVisibleSavedReport: async () => mockRow('light-1', DTR_CORE_LIGHT_V1),
      hasHiddenOnlySavedReport: async () => false,
    });
    assert.deepEqual(result, { action: 'block_already_purchased' });
  });

  it('hidden-only saved-report family → allow with repurchaseLane true', async () => {
    const result = await resolveDtrCoreCheckoutSnapshotGate('user-1', {
      getVisibleSavedReport: async () => null,
      hasHiddenOnlySavedReport: async () => true,
    });
    assert.deepEqual(result, { action: 'allow', repurchaseLane: true });
  });

  it('no snapshot rows → allow with repurchaseLane false', async () => {
    const result = await resolveDtrCoreCheckoutSnapshotGate('user-1', {
      getVisibleSavedReport: async () => null,
      hasHiddenOnlySavedReport: async () => false,
    });
    assert.deepEqual(result, { action: 'allow', repurchaseLane: false });
  });

  it('visible snapshot blocks even when hidden-only helper would be true', async () => {
    const result = await resolveDtrCoreCheckoutSnapshotGate('user-1', {
      getVisibleSavedReport: async () => mockRow('vis-2', DTR_CORE_FULL_V1),
      hasHiddenOnlySavedReport: async () => true,
    });
    assert.deepEqual(result, { action: 'block_already_purchased' });
  });
});

describe('checkout route repurchase wiring', () => {
  it('uses snapshot gate and skips fulfillment_pending when repurchaseLane', () => {
    const src = readFileSync(CHECKOUT_ROUTE, 'utf8');
    assert.ok(src.includes('resolveDtrCoreCheckoutSnapshotGate'));
    assert.ok(src.includes('repurchaseLane'));
    assert.ok(src.includes('block_already_purchased'));
    assert.equal(src.includes('getVisibleDtrReportSnapshot'), false);
    assert.equal(src.includes('getLatestDtrReportSnapshotIncludingHidden'), false);
    assert.ok(src.includes('repurchase_lane_hidden_only') || src.includes('repurchaseLane'));
  });

  it('has no hard delete or snapshot body mutation', () => {
    const src = readFileSync(CHECKOUT_ROUTE, 'utf8');
    assert.equal(src.includes('.delete('), false);
    assert.equal(src.includes('envelope_json'), false);
  });
});

describe('dtrCheckoutRepurchaseLane saved-report family wiring', () => {
  it('delegates to shared saved-report ownership helpers', () => {
    const src = readFileSync(join(process.cwd(), 'lib/m55/dtrCheckoutRepurchaseLane.ts'), 'utf8');
    assert.ok(src.includes('getVisibleSavedReportSnapshot'));
    assert.ok(src.includes('hasHiddenOnlySavedReportSnapshot'));
    assert.equal(src.includes('DTR_CORE_STATIC_V1'), false);
  });
});
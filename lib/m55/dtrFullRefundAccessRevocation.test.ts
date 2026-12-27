import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  countIndependentPurchasedUnitsV1,
  planFullRefundWalletAdjustmentV1,
} from './dtrFullRefundAccessRevocation';
import {
  resolveSavedReportCurrentPaidAccessV1,
  resolveSavedReportProductPaidStateV1,
} from './dtrCurrentPaidAccess';

function mockDb(tables: Record<string, any[]>) {
  return {
    from(table: string) {
      const rows = tables[table] ?? [];
      const filters: Array<(row: any) => boolean> = [];
      const api: any = {
        select() {
          return api;
        },
        eq(column: string, value: unknown) {
          filters.push((row) => row[column] === value);
          return api;
        },
        order() {
          return api;
        },
        limit() {
          return api;
        },
        async maybeSingle() {
          const matched = rows.filter((row) => filters.every((fn) => fn(row)));
          return { data: matched[0] ?? null, error: null };
        },
      };
      return api;
    },
  };
}

describe('current paid access authority', () => {
  it('active FULL entitlement is current paid access', async () => {
    const db = mockDb({
      entitlements: [{ user_id: 'u1', product_id: 'dtr_core_full_v1', status: 'active' }],
      one_time_fulfillments: [],
    });
    const state = await resolveSavedReportProductPaidStateV1(db, 'u1', 'dtr_core_full_v1');
    assert.deepEqual(state, { kind: 'paid', source: 'active_entitlement' });
  });

  it('revoked entitlement is unpaid even when historical fulfillment remains', async () => {
    const db = mockDb({
      entitlements: [{ user_id: 'u1', product_id: 'dtr_core_full_v1', status: 'revoked' }],
      one_time_fulfillments: [
        { user_id: 'u1', product_id: 'dtr_core_full_v1', checkout_session_id: 'cs_old' },
      ],
    });
    const state = await resolveSavedReportProductPaidStateV1(db, 'u1', 'dtr_core_full_v1');
    assert.deepEqual(state, { kind: 'unpaid' });
    const access = await resolveSavedReportCurrentPaidAccessV1(db, 'u1');
    assert.deepEqual(access, { kind: 'unpaid' });
  });

  it('legacy fulfillment without entitlement remains paid compatibility', async () => {
    const db = mockDb({
      entitlements: [],
      one_time_fulfillments: [
        { user_id: 'u1', product_id: 'DTR_CORE_STATIC_V1', checkout_session_id: 'cs_legacy' },
      ],
    });
    const access = await resolveSavedReportCurrentPaidAccessV1(db, 'u1');
    assert.equal(access.kind, 'paid');
    if (access.kind === 'paid') {
      assert.equal(access.source, 'legacy_fulfillment');
      assert.equal(access.productId, 'DTR_CORE_STATIC_V1');
    }
  });

  it('LIGHT remains paid when FULL is revoked', async () => {
    const db = mockDb({
      entitlements: [
        { user_id: 'u1', product_id: 'dtr_core_full_v1', status: 'revoked' },
        { user_id: 'u1', product_id: 'dtr_core_light_v1', status: 'active' },
      ],
      one_time_fulfillments: [],
    });
    const access = await resolveSavedReportCurrentPaidAccessV1(db, 'u1');
    assert.equal(access.kind, 'paid');
    if (access.kind === 'paid') assert.equal(access.productId, 'dtr_core_light_v1');
  });
});

describe('full refund wallet grant provenance', () => {
  it('counts independent ticket grants and ignores refunded DTR top-up grants', () => {
    const independent = countIndependentPurchasedUnitsV1(
      [
        { event_type: 'included_grant', delta: 1 },
        { event_type: 'purchase_grant', delta: 4 },
        {
          event_type: 'purchase_grant',
          delta: 1,
          product_key: 'additional_reply_ticket',
          stripe_payment_intent_id: 'pi_ticket',
        },
      ],
      'pi_dtr',
    );
    assert.equal(independent, 1);
  });

  it('revokes unused purchase-derived units and keeps independent tickets', () => {
    const plan = planFullRefundWalletAdjustmentV1({
      initialIncludedCount: 1,
      purchasedCount: 5,
      consumedCount: 0,
      availableCount: 6,
      independentPurchasedGranted: 1,
      otherActiveSavedReportPurchaseRemains: false,
    });
    assert.equal(plan.action, 'adjust');
    if (plan.action === 'adjust') {
      assert.equal(plan.nextInitialIncludedCount, 0);
      assert.equal(plan.nextPurchasedCount, 1);
      assert.equal(plan.nextAvailableCount, 1);
      assert.ok(plan.nextAvailableCount >= 0);
    }
  });

  it('does not mutate wallet when another paid saved-report purchase remains', () => {
    const plan = planFullRefundWalletAdjustmentV1({
      initialIncludedCount: 1,
      purchasedCount: 4,
      consumedCount: 0,
      availableCount: 5,
      independentPurchasedGranted: 0,
      otherActiveSavedReportPurchaseRemains: true,
    });
    assert.deepEqual(plan, { action: 'noop', reason: 'other_paid_purchase_remains' });
  });

  it('zeros unused spendable units after consumption when no independent tickets remain', () => {
    const plan = planFullRefundWalletAdjustmentV1({
      initialIncludedCount: 1,
      purchasedCount: 4,
      consumedCount: 2,
      availableCount: 3,
      independentPurchasedGranted: 0,
      otherActiveSavedReportPurchaseRemains: false,
    });
    assert.equal(plan.action, 'adjust');
    if (plan.action === 'adjust') {
      assert.equal(plan.nextAvailableCount, 0);
      assert.equal(plan.nextInitialIncludedCount + plan.nextPurchasedCount, 2);
    }
  });

  it('refuses mixed independent consumption instead of guessing', () => {
    const plan = planFullRefundWalletAdjustmentV1({
      initialIncludedCount: 1,
      purchasedCount: 2,
      consumedCount: 1,
      availableCount: 2,
      independentPurchasedGranted: 1,
      otherActiveSavedReportPurchaseRemains: false,
    });
    assert.deepEqual(plan, { action: 'unsafe_mixed_consumption' });
  });
});

describe('full refund access wiring', () => {
  it('partial refund still returns before access revocation', () => {
    const src = readFileSync(join(process.cwd(), 'app/api/stripe/webhook/route.ts'), 'utf8');
    const body = src.slice(src.indexOf('async function handleChargeRefunded'));
    const partial = body.indexOf('if (!isFullRefund)');
    const revoke = body.indexOf('applyFullRefundSavedReportAccessRevocationV1');
    assert.ok(partial > 0 && revoke > partial);
  });

  it('does not delete shared rights solely by legacy STATIC product id', () => {
    const src = readFileSync(join(process.cwd(), 'app/api/stripe/webhook/route.ts'), 'utf8');
    const helper = readFileSync(
      join(process.cwd(), 'lib/m55/dtrFullRefundAccessRevocation.ts'),
      'utf8',
    );
    assert.equal(src.includes('productId === PRODUCT_ID_FROM_META'), false);
    assert.ok(helper.includes('remainingPaid.kind !== \'paid\''));
    assert.ok(helper.includes('currentSessionId !== checkoutSessionId'));
  });

  it('reader, ready, shelf and reply ownership share current paid-access authority', () => {
    const ownership = readFileSync(join(process.cwd(), 'lib/m55/dtrOwnershipGate.ts'), 'utf8');
    const snapshot = readFileSync(join(process.cwd(), 'lib/m55/dtrSavedReportOwnership.ts'), 'utf8');
    const reply = readFileSync(
      join(process.cwd(), 'lib/m55/reply/replyTicketCheckoutValidate.ts'),
      'utf8',
    );
    const checkout = readFileSync(join(process.cwd(), 'app/api/purchase/checkout/route.ts'), 'utf8');
    assert.ok(ownership.includes('hasSavedReportPaymentBacking'));
    assert.ok(snapshot.includes('resolveSavedReportProductPaidStateV1'));
    assert.ok(reply.includes('resolveSavedReportCurrentPaidAccessV1'));
    assert.ok(checkout.includes('resolveSavedReportCurrentPaidAccessV1'));
    assert.ok(checkout.includes('block_snapshot_read_error'));
  });

  it('does not physically delete snapshots or consumption history', () => {
    const helper = readFileSync(
      join(process.cwd(), 'lib/m55/dtrFullRefundAccessRevocation.ts'),
      'utf8',
    );
    assert.equal(helper.includes('dtr_report_snapshots'), false);
    assert.equal(helper.includes('consumed_count:'), false);
    assert.equal(helper.includes("status: 'closed'"), false);
    assert.equal(helper.includes("status: 'suspended'"), false);
  });
});

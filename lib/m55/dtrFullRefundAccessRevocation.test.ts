import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
      m55_dtr_full_refund_rights_reconciliations_v1: [],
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
      m55_dtr_full_refund_rights_reconciliations_v1: [],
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
      m55_dtr_full_refund_rights_reconciliations_v1: [],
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
      m55_dtr_full_refund_rights_reconciliations_v1: [],
    });
    const access = await resolveSavedReportCurrentPaidAccessV1(db, 'u1');
    assert.equal(access.kind, 'paid');
    if (access.kind === 'paid') assert.equal(access.productId, 'dtr_core_light_v1');
  });

  it('legacy fulfillment is unpaid after durable full-refund reconciliation', async () => {
    const db = mockDb({
      entitlements: [],
      one_time_fulfillments: [
        { user_id: 'u1', product_id: 'DTR_CORE_STATIC_V1', checkout_session_id: 'cs_legacy' },
      ],
      m55_dtr_full_refund_rights_reconciliations_v1: [
        { checkout_session_id: 'cs_legacy', status: 'succeeded' },
      ],
    });
    const access = await resolveSavedReportCurrentPaidAccessV1(db, 'u1');
    assert.deepEqual(access, { kind: 'unpaid' });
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

  it('records authenticated charge observation before reconcile RPC', () => {
    const src = readFileSync(join(process.cwd(), 'app/api/stripe/webhook/route.ts'), 'utf8');
    const helper = readFileSync(
      join(process.cwd(), 'lib/m55/dtrFullRefundAccessRevocation.ts'),
      'utf8',
    );
    const body = src.slice(src.indexOf('async function handleChargeRefunded'));
    assert.ok(body.indexOf('recordFullRefundChargeObservationV1') < body.indexOf('applyFullRefundSavedReportAccessRevocationV1'));
    assert.ok(helper.includes('m55_dtr_full_refund_rights_reconcile_v1'));
    assert.equal(helper.includes('unsafe_mixed_consumption'), false);
    assert.equal(helper.includes('other_paid_purchase_remains'), false);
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
    assert.ok(reply.includes('resolveSavedReportProductPaidStateV1'));
    assert.ok(checkout.includes('resolveSavedReportCurrentPaidAccessV1'));
    assert.ok(checkout.includes('block_snapshot_read_error'));
  });

  it('does not physically delete snapshots or consumption history', () => {
    const helper = readFileSync(
      join(process.cwd(), 'lib/m55/dtrFullRefundAccessRevocation.ts'),
      'utf8',
    );
    const sql = readFileSync(
      join(
        process.cwd(),
        'supabase/migrations/20261227170000_m55_dtr_full_refund_rights_reconciliation_v1.sql',
      ),
      'utf8',
    );
    assert.equal(helper.includes('dtr_report_snapshots'), false);
    assert.equal(sql.includes('DELETE FROM public.dtr_report_snapshots'), false);
    assert.equal(sql.includes("status = 'closed'"), false);
    assert.equal(sql.includes("status = 'suspended'"), false);
    assert.ok(sql.includes('m55_dtr_full_refund_rights_reconcile_v1'));
    assert.ok(sql.includes('grant_ledger_id'));
  });
});

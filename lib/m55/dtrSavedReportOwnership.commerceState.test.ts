import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DTR_CORE_FULL_V1, DTR_CORE_LIGHT_V1, DTR_CORE_STATIC_V1 } from '../oneTimeCheckout';
import {
  resolveSavedReportSnapshotCommerceStateV1,
  type SavedReportSnapshotCommerceReaders,
} from './dtrSavedReportOwnership';
import type { DtrReportSnapshotRow } from './dtrDraftDb';

function row(
  id: string,
  productId: string,
  hiddenAt: string | null = null,
): DtrReportSnapshotRow & { user_hidden_at: string | null } {
  return {
    reportInstanceId: id,
    user_id: 'user-1',
    product_id: productId,
    checkout_session_id: 'cs',
    profile_snapshot: { nickname: 'A', birthDate: '1990-01-01' },
    draft_snapshot: null,
    envelope_json: {} as DtrReportSnapshotRow['envelope_json'],
    engine_version: null,
    engine_context_json: null,
    user_hidden_at: hiddenAt,
  };
}

function readers(
  impl: Partial<SavedReportSnapshotCommerceReaders>,
): SavedReportSnapshotCommerceReaders {
  return {
    readVisible: impl.readVisible ?? (async () => ({ ok: true, row: null })),
    readLatest: impl.readLatest ?? (async () => ({ ok: true, row: null })),
  };
}

describe('resolveSavedReportSnapshotCommerceStateV1', () => {
  it('FULL visible read success → visible', async () => {
    const full = row('full-1', DTR_CORE_FULL_V1);
    const state = await resolveSavedReportSnapshotCommerceStateV1(
      'user-1',
      readers({
        readVisible: async (_u, productId) =>
          productId === DTR_CORE_FULL_V1 ? { ok: true, row: full } : { ok: true, row: null },
      }),
    );
    assert.deepEqual(state, { kind: 'visible', row: full });
  });

  it('visible read failure → read_error (no latest fallback)', async () => {
    const state = await resolveSavedReportSnapshotCommerceStateV1(
      'user-1',
      readers({
        readVisible: async () => ({ ok: false }),
        readLatest: async () => ({
          ok: true,
          row: row('hid', DTR_CORE_FULL_V1, '2026-01-01T00:00:00.000Z'),
        }),
      }),
    );
    assert.deepEqual(state, { kind: 'read_error' });
  });

  it('visible miss but latest returns visible row → visible (fail-closed block)', async () => {
    const visibleViaLatest = row('vis', DTR_CORE_FULL_V1, null);
    const state = await resolveSavedReportSnapshotCommerceStateV1(
      'user-1',
      readers({
        readVisible: async () => ({ ok: true, row: null }),
        readLatest: async () => ({ ok: true, row: visibleViaLatest }),
      }),
    );
    assert.deepEqual(state, { kind: 'visible', row: visibleViaLatest });
  });

  it('confirmed hidden-only when user_hidden_at set', async () => {
    const state = await resolveSavedReportSnapshotCommerceStateV1(
      'user-1',
      readers({
        readVisible: async () => ({ ok: true, row: null }),
        readLatest: async (_u, productId) =>
          productId === DTR_CORE_FULL_V1
            ? { ok: true, row: row('hid', DTR_CORE_FULL_V1, '2026-01-01T00:00:00.000Z') }
            : { ok: true, row: null },
      }),
    );
    assert.deepEqual(state, { kind: 'hidden_only' });
  });

  it('latest read failure → read_error', async () => {
    const state = await resolveSavedReportSnapshotCommerceStateV1(
      'user-1',
      readers({
        readVisible: async () => ({ ok: true, row: null }),
        readLatest: async () => ({ ok: false }),
      }),
    );
    assert.deepEqual(state, { kind: 'read_error' });
  });

  it('successful zero-row reads → absent', async () => {
    const state = await resolveSavedReportSnapshotCommerceStateV1(
      'user-1',
      readers({
        readVisible: async () => ({ ok: true, row: null }),
        readLatest: async () => ({ ok: true, row: null }),
      }),
    );
    assert.deepEqual(state, { kind: 'absent' });
  });

  it('LIGHT visible blocks after FULL miss (tier order)', async () => {
    const light = row('light-1', DTR_CORE_LIGHT_V1);
    const state = await resolveSavedReportSnapshotCommerceStateV1(
      'user-1',
      readers({
        readVisible: async (_u, productId) =>
          productId === DTR_CORE_LIGHT_V1 ? { ok: true, row: light } : { ok: true, row: null },
      }),
    );
    assert.deepEqual(state, { kind: 'visible', row: light });
  });

  it('legacy STATIC visible', async () => {
    const legacy = row('static-1', DTR_CORE_STATIC_V1);
    const state = await resolveSavedReportSnapshotCommerceStateV1(
      'user-1',
      readers({
        readVisible: async (_u, productId) =>
          productId === DTR_CORE_STATIC_V1 ? { ok: true, row: legacy } : { ok: true, row: null },
      }),
    );
    assert.deepEqual(state, { kind: 'visible', row: legacy });
  });
});
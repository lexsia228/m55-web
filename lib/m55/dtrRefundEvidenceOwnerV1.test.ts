import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isM55DeletionSubjectId,
  lookupDeletionSubjectIdByUserRefHashV1,
  parseCheckoutSessionUserRefHashV1,
  resolveRefundEvidenceOwnerUserIdV1,
} from './dtrRefundEvidenceOwnerV1';

function mockDb(tables: Record<string, unknown[]>) {
  return {
    from(table: string) {
      const rows = (tables[table] ?? []) as Record<string, unknown>[];
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      let orderAsc = true;
      const api: Record<string, unknown> = {
        select() {
          return api;
        },
        eq(column: string, value: unknown) {
          filters.push((row) => row[column] === value);
          return api;
        },
        not(column: string, _op: string, value: unknown) {
          if (value === null) {
            filters.push((row) => row[column] != null);
          }
          return api;
        },
        order(_column: string, options: { ascending: boolean }) {
          orderAsc = options.ascending;
          return api;
        },
        limit() {
          return api;
        },
        async maybeSingle() {
          let matched = rows.filter((row) => filters.every((fn) => fn(row)));
          if (orderAsc === false) matched = matched.slice().reverse();
          return { data: matched[0] ?? null, error: null };
        },
      };
      return api;
    },
  };
}

describe('dtrRefundEvidenceOwnerV1', () => {
  it('detects deletion subject ids', () => {
    assert.equal(isM55DeletionSubjectId('m55-del:0123456789abcdef0123456789abcdef'), true);
    assert.equal(isM55DeletionSubjectId('user_abc'), false);
  });

  it('parses checkout session user_ref_hash metadata', () => {
    assert.equal(parseCheckoutSessionUserRefHashV1({ user_ref_hash: '0123456789abcdef' }), '0123456789abcdef');
    assert.equal(parseCheckoutSessionUserRefHashV1({ user_ref_hash: 'bad' }), null);
  });

  it('maps deleted accounts via user_ref_hash instead of raw Clerk id', async () => {
    const db = mockDb({
      clerk_webhook_events: [
        {
          user_ref_hash: '0123456789abcdef',
          status: 'succeeded',
          deletion_subject_id: 'm55-del:0123456789abcdef0123456789abcdef',
          completed_at: '2026-01-01',
        },
      ],
      entitlements: [],
      reply_ticket_wallets: [],
    });
    const subject = await lookupDeletionSubjectIdByUserRefHashV1(db, '0123456789abcdef');
    assert.equal(subject, 'm55-del:0123456789abcdef0123456789abcdef');
    const resolved = await resolveRefundEvidenceOwnerUserIdV1(db, {
      candidateUserId: 'user_raw_clerk',
      userRefHash: '0123456789abcdef',
    });
    assert.equal(resolved, 'm55-del:0123456789abcdef0123456789abcdef');
  });

  it('keeps live Clerk ids when the account still exists', async () => {
    const db = mockDb({
      clerk_webhook_events: [],
      entitlements: [{ user_id: 'user_live', id: '1' }],
      reply_ticket_wallets: [],
    });
    const resolved = await resolveRefundEvidenceOwnerUserIdV1(db, {
      candidateUserId: 'user_live',
      userRefHash: null,
    });
    assert.equal(resolved, 'user_live');
  });

  it('returns null for deleted-looking Clerk id without authoritative hash evidence', async () => {
    const db = mockDb({
      clerk_webhook_events: [],
      entitlements: [],
      reply_ticket_wallets: [],
    });
    const resolved = await resolveRefundEvidenceOwnerUserIdV1(db, {
      candidateUserId: 'user_gone',
      userRefHash: null,
    });
    assert.equal(resolved, null);
  });
});
import assert from 'node:assert/strict';
import { mock, describe, it, before } from 'node:test';

const OP_ID = '11111111-1111-4111-8111-111111111111';
const ECONOMIC_ID = '22222222-2222-4222-8222-222222222222';
const STRIPE_ID = 'acct_ack_fixture';
const GENERATION = 4;
const SNAPSHOT = {
  detailsSubmitted: true,
  chargesEnabled: false,
  payoutsEnabled: true,
  transfersCapability: 'active',
  requirementsCurrentlyDueCount: 0,
};

mock.module('server-only', { namedExports: {}, defaultExport: {} });
mock.module('./r8IsolatedSupabaseAlignment.ts', {
  namedExports: {
    assertIsolatedSupabaseMutationPermittedLiveV1: async () => ({ ok: true }),
  },
});

const dbState: {
  mode: string;
  finalizeArgs: { p_observation_completed_at?: string } | null;
  failCalled: number;
  accountReads: number;
} = {
  mode: 'match',
  finalizeArgs: null,
  failCalled: 0,
  accountReads: 0,
};

function operationRow(observedAt: string | null) {
  return {
    id: OP_ID,
    status: 'COMPLETED',
    outcome: 'SYNCED',
    operation_generation: GENERATION,
    creator_economic_identity_id: ECONOMIC_ID,
    stripe_account_id: dbState.mode === 'account-mismatch' ? 'acct_other' : STRIPE_ID,
    observation_completed_at: dbState.mode === 'time-mismatch' ? '2020-01-01T00:00:00.000Z' : observedAt,
  };
}

function accountRow(observedAt: string | null) {
  dbState.accountReads += 1;
  const fence = dbState.mode === 'fence-advanced' ? GENERATION + 1 : GENERATION;
  const snapshot = { ...SNAPSHOT };
  if (dbState.mode === 'snapshot-mismatch') snapshot.chargesEnabled = true;
  return {
    id: '33333333-3333-4333-8333-333333333333',
    creator_economic_identity_id: ECONOMIC_ID,
    stripe_account_id: STRIPE_ID,
    link_state: dbState.mode === 'link-mismatch' ? 'PROVIDER_DETAILS_SUBMITTED' : 'PAYOUTS_CAPABILITY_ACTIVE',
    create_idempotency_key: 'idem-ack',
    last_onboarding_session_id: null,
    last_provider_snapshot: snapshot,
    last_synced_at: dbState.mode === 'time-mismatch' ? '2020-01-01T00:00:00.000Z' : observedAt,
    last_error_code: null,
    provider_capability_downgrade_active: dbState.mode === 'fence-advanced',
    provider_sync_fence_generation: fence,
  };
}

function queryApi(table: string) {
  const api = {
    select() {
      return api;
    },
    eq() {
      return api;
    },
    maybeSingle: async () => {
      const observedAt = dbState.finalizeArgs?.p_observation_completed_at ?? null;
      if (table === 'm55_r8_provider_snapshot_sync_operations_v1') {
        return { data: operationRow(observedAt), error: null };
      }
      if (table === 'm55_r8_stripe_connected_accounts_v1') {
        if (dbState.mode === 'account-read-fail') {
          return { data: null, error: { message: 'read failed' } };
        }
        return { data: accountRow(observedAt), error: null };
      }
      return { data: null, error: { message: 'unexpected table' } };
    },
  };
  return api;
}

mock.module('../../supabaseAdmin.ts', {
  namedExports: {
    getSupabaseAdmin: () => ({
      rpc: async (name: string, args: { p_observation_completed_at?: string }) => {
        if (name === 'm55_r8_provider_sync_reserve_v1') {
          return {
            data: {
              result: 'RESERVED',
              operationId: OP_ID,
              operationGeneration: GENERATION,
              leaseExpiresAt: '2030-01-01T00:00:00.000Z',
            },
            error: null,
          };
        }
        if (name === 'm55_r8_provider_sync_finalize_v1') {
          dbState.finalizeArgs = args;
          if (dbState.mode === 'finalize-ok') {
            return { data: { result: 'COMPLETED', outcome: 'SYNCED' }, error: null };
          }
          return { data: null, error: { message: 'FETCH_FAILED' } };
        }
        if (name === 'm55_r8_provider_sync_fail_v1') {
          dbState.failCalled += 1;
          return { error: null };
        }
        return { data: null, error: { message: `unexpected rpc ${name}` } };
      },
      from: (table: string) => queryApi(table),
    }),
  },
});

const adapter = {
  mode: 'FAKE',
  retrieveAccountSnapshot: async () => ({ ...SNAPSHOT }),
};

let attemptProviderSnapshotSyncV1: typeof import('./onboardingService.ts').attemptProviderSnapshotSyncV1;

describe('attemptProviderSnapshotSyncV1 lost finalize ack', () => {
  before(async () => {
    ({ attemptProviderSnapshotSyncV1 } = await import('./onboardingService.ts'));
  });

  async function run() {
    dbState.finalizeArgs = null;
    dbState.failCalled = 0;
    dbState.accountReads = 0;
    return attemptProviderSnapshotSyncV1({
      creatorEconomicIdentityId: ECONOMIC_ID,
      stripeAccountId: STRIPE_ID,
      syncIdempotencyKey: 'ack-key-001',
      operationKind: 'CREATOR_POST',
      bypassIdentityRateLimit: true,
      adapter: adapter as never,
    });
  }

  it('recovers an exact durable completion after the finalize response is lost', async () => {
    dbState.mode = 'match';
    const result = await run();
    assert.equal(result.ok, true);
    if (result.ok && result.row) {
      assert.equal(result.outcome, 'SYNCED');
      assert.equal(result.row.stripeAccountId, STRIPE_ID);
      assert.equal(result.row.providerSyncFenceGeneration, GENERATION);
      assert.equal(result.row.linkState, 'PAYOUTS_CAPABILITY_ACTIVE');
    } else {
      assert.fail('expected recovered account row');
    }
    assert.equal(dbState.failCalled, 0);
  });

  it('keeps the normal finalize success path', async () => {
    dbState.mode = 'finalize-ok';
    const result = await run();
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.outcome, 'SYNCED');
    assert.equal(dbState.failCalled, 0);
  });

  it('fail-closes when a later downgrade advanced the fence', async () => {
    dbState.mode = 'fence-advanced';
    const result = await run();
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.retryable, true);
  });

  it('fail-closes when the stored snapshot does not match the retrieved snapshot', async () => {
    dbState.mode = 'snapshot-mismatch';
    const result = await run();
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.retryable, true);
  });

  it('fail-closes when the observation timestamp does not match', async () => {
    dbState.mode = 'time-mismatch';
    const result = await run();
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.retryable, true);
  });

  it('fail-closes when the bound Stripe account does not match', async () => {
    dbState.mode = 'account-mismatch';
    const result = await run();
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.retryable, true);
  });

  it('fail-closes when the account row cannot be re-read', async () => {
    dbState.mode = 'account-read-fail';
    const result = await run();
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.retryable, true);
  });
});

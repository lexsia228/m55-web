import assert from 'node:assert/strict';
import { before, describe, it, mock } from 'node:test';
import type { R8ProviderAccountSnapshotV1, R8TaxProfileRecordV1 } from './contract.ts';
import { evaluateProviderDisbursementGateV1 } from './providerFreshness.ts';
import {
  mapConnectWebhookPersistResultToHttpV1,
  parseVerifiedStripeConnectWebhookEventV1,
} from './providerStripeConnectWebhookIngress.ts';
import { resetProviderEventStoreSingletonForTestsV1 } from './providerWebhookEventContract.ts';

const ECONOMIC_ID = '33333333-3333-4333-8333-333333333333';
const ACCOUNT_ID = 'acct_failclosed1234';

const greenSnapshot: R8ProviderAccountSnapshotV1 = {
  detailsSubmitted: true,
  chargesEnabled: true,
  payoutsEnabled: true,
  transfersCapability: 'active',
  requirementsCurrentlyDueCount: 0,
};

const eligibleTax: R8TaxProfileRecordV1 = {
  schemaVersion: '2026-10-29-v1',
  taxResidency: 'JAPAN_RESIDENT',
  payeeType: 'INDIVIDUAL',
  invoiceRegistrationStatus: 'NOT_REGISTERED',
  invoiceRegistrationNumberIfAny: null,
  withholdingClassification: 'ORDINARY_JP_AFFILIATE_V1_ZERO',
  taxProfileEffectiveAt: '2026-10-29T00:00:00.000Z',
  v1JapanResidentAttested: true,
  v1Age18PlusAttested: true,
};

type PersistCall = {
  recordDowngrade: boolean;
  downgradeIdempotencyKey: string;
  receiptIdempotencyKey: string;
  eventType: string;
  stripeEventId: string | null;
  eventCreatedAtUtc: string | null;
};

type SyncMode = 'unproven' | 'retryable' | 'proven' | 'duplicate-completed';

const db = {
  calls: [] as PersistCall[],
  syncCalls: 0,
  syncMode: 'unproven' as SyncMode,
  unprovenThrows: false,
  malformedAck: false,
  downgradeActive: false,
  fence: 0,
  accountLastSyncedAt: '2020-01-01T00:00:00.000Z',
  observationStartedAt: null as string | null,
  completedEventIds: new Set<string>(),
  seenDowngradeKeys: new Set<string>(),
  seenReceipts: new Set<string>(),
  downgradeBeforeSync: null as boolean | null,
  hold: null as Promise<void> | null,
  markSyncEntered: () => {},
  syncEntered: Promise.resolve(),
};

function resetDb(): void {
  db.calls = [];
  db.syncCalls = 0;
  db.syncMode = 'unproven';
  db.unprovenThrows = false;
  db.malformedAck = false;
  db.downgradeActive = false;
  db.fence = 0;
  db.accountLastSyncedAt = '2020-01-01T00:00:00.000Z';
  db.observationStartedAt = null;
  db.completedEventIds = new Set();
  db.seenDowngradeKeys = new Set();
  db.seenReceipts = new Set();
  db.downgradeBeforeSync = null;
  db.hold = null;
  db.syncEntered = new Promise((resolve) => {
    db.markSyncEntered = resolve;
  });
  resetProviderEventStoreSingletonForTestsV1();
}

function eventSupersedesCurrentSnapshot(input: PersistCall): boolean {
  if (input.eventType === 'account.application.deauthorized') return false;
  if (input.stripeEventId && db.completedEventIds.has(input.stripeEventId)) return true;
  if (!input.eventCreatedAtUtc || !db.observationStartedAt || !db.accountLastSyncedAt) return false;
  const started = Date.parse(db.observationStartedAt);
  const completed = Date.parse(db.accountLastSyncedAt);
  const eventAt = Date.parse(input.eventCreatedAtUtc);
  if (!Number.isFinite(started) || !Number.isFinite(completed) || !Number.isFinite(eventAt)) return false;
  if (completed < started) return false;
  return started > eventAt;
}

function referralPermittedFromPersistedDowngrade(): boolean {
  const gate = evaluateProviderDisbursementGateV1({
    stripeAccountId: ACCOUNT_ID,
    linkState: 'PAYOUTS_CAPABILITY_ACTIVE',
    snapshot: greenSnapshot,
    taxProfile: eligibleTax,
    lastSyncedAt: new Date().toISOString(),
    asOfUtc: new Date(),
    providerDowngradeActive: db.downgradeActive,
  });
  return gate.referralTransferReadinessPermitted;
}

mock.module('server-only', { namedExports: {}, defaultExport: {} });

const repositoryMock = {
  loadCreatorEconomicIdentityByStripeAccountIdV1: async () => ECONOMIC_ID,
  persistProviderConnectWebhookV1: async (input: PersistCall) => {
    db.calls.push({ ...input });
    if (db.malformedAck) {
      throw new Error('PROVIDER_WEBHOOK_PERSIST_MALFORMED');
    }
    if (db.unprovenThrows && input.recordDowngrade) {
      throw new Error('PROVIDER_WEBHOOK_PERSIST_FAILED');
    }
    const receiptDuplicate = db.seenReceipts.has(input.receiptIdempotencyKey);
    db.seenReceipts.add(input.receiptIdempotencyKey);
    const downgradeSuperseded = eventSupersedesCurrentSnapshot(input);
    let downgradeDuplicate = false;
    if (input.recordDowngrade && !downgradeSuperseded) {
      if (db.seenDowngradeKeys.has(input.downgradeIdempotencyKey)) {
        downgradeDuplicate = true;
      } else {
        db.seenDowngradeKeys.add(input.downgradeIdempotencyKey);
        db.downgradeActive = true;
        db.fence += 1;
      }
    }
    return { result: 'PERSISTED' as const, receiptDuplicate, downgradeDuplicate, downgradeSuperseded };
  },
};

mock.module('./providerAccountRepository.ts', { namedExports: repositoryMock });
mock.module('./onboardingService.ts', {
  namedExports: {
    attemptProviderSnapshotSyncForWebhookV1: async () => {
      db.syncCalls += 1;
      db.downgradeBeforeSync = db.downgradeActive;
      db.markSyncEntered();
      if (db.hold) await db.hold;
      if (db.syncMode === 'proven') {
        db.downgradeActive = false;
        return { ok: true as const, outcome: 'SYNCED' as const };
      }
      if (db.syncMode === 'duplicate-completed') {
        return { ok: true as const, outcome: 'SYNCED' as const, duplicateCompleted: true };
      }
      if (db.syncMode === 'retryable') {
        return { ok: false as const, retryable: true, reason: 'SYNC_FAILED' as const };
      }
      return { ok: false as const, retryable: false, reason: 'SNAPSHOT_UNPROVEN' as const };
    },
  },
});

type PersistFn = typeof import('./providerStripeConnectWebhookService.ts').persistIsolatedStripeConnectWebhookEventV1;
let persistIsolated: PersistFn;

before(async () => {
  ({ persistIsolatedStripeConnectWebhookEventV1: persistIsolated } = await import(
    './providerStripeConnectWebhookService.ts'
  ));
});

function parsed(eventId: string, eventType: string) {
  return {
    ok: true as const,
    stripeEventId: eventId,
    eventType,
    apiGeneration: (eventType.startsWith('v2.') ? 'v2_core' : 'v1_connect') as 'v1_connect' | 'v2_core',
    accountId: ACCOUNT_ID,
    accountIdSuffix: ACCOUNT_ID.slice(-8),
    idempotencyKey: `stripe_evt:${eventId}`,
    livemode: false,
    thinEvent: eventType.startsWith('v2.'),
    eventCreatedAtUtc: new Date().toISOString() as string | null,
  };
}

function unprovenCalls(): PersistCall[] {
  return db.calls.filter((call) => call.downgradeIdempotencyKey.startsWith('webhook:unproven:'));
}

describe('webhook snapshot fail-closed', () => {
  it('stops referral issue after a fresh green account receives an unproven snapshot', async () => {
    resetDb();
    assert.equal(referralPermittedFromPersistedDowngrade(), true);
    const result = await persistIsolated(parsed('evt_malformed_green', 'account.updated'));
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, 'SYNC_RETRYABLE');
    const http = mapConnectWebhookPersistResultToHttpV1(result);
    assert.notEqual(http.status, 200);
    assert.equal(http.status, 503);
    assert.equal(unprovenCalls().length, 1);
    assert.equal(unprovenCalls()[0]?.recordDowngrade, true);
    assert.equal(unprovenCalls()[0]?.downgradeIdempotencyKey, 'webhook:unproven:evt_malformed_green');
    assert.equal(db.downgradeActive, true);
    assert.equal(db.fence, 1);
    assert.equal(referralPermittedFromPersistedDowngrade(), false);
  });

  it('does not acknowledge success when the safe-state write fails', async () => {
    resetDb();
    db.unprovenThrows = true;
    const result = await persistIsolated(parsed('evt_persist_fail', 'capability.updated'));
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, 'DB_UNAVAILABLE');
    const http = mapConnectWebhookPersistResultToHttpV1(result);
    assert.notEqual(http.status, 200);
    assert.equal(http.status, 503);
    assert.equal(unprovenCalls().length, 1);
    assert.equal(unprovenCalls()[0]?.recordDowngrade, true);
    assert.equal(db.downgradeActive, false);
    assert.equal(db.fence, 0);
  });

  it('persists downgrade before retrying a retrieve failure', async () => {
    resetDb();
    db.syncMode = 'retryable';
    const result = await persistIsolated(parsed('evt_retrieve_fail', 'v2.core.account.updated'));
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, 'SYNC_RETRYABLE');
    assert.notEqual(mapConnectWebhookPersistResultToHttpV1(result).status, 200);
    assert.equal(db.downgradeActive, true);
    assert.equal(referralPermittedFromPersistedDowngrade(), false);
  });

  it('keeps one downgrade across a duplicate delivery of the same event', async () => {
    resetDb();
    const event = parsed('evt_redelivery', 'account.updated');
    const first = await persistIsolated(event);
    const second = await persistIsolated(event);
    assert.equal(first.ok, false);
    assert.equal(second.ok, false);
    assert.equal(db.fence, 1);
    assert.equal(db.downgradeActive, true);
    assert.equal(unprovenCalls().length, 2);
    assert.equal(unprovenCalls().every((call) => call.downgradeIdempotencyKey === 'webhook:unproven:evt_redelivery'), true);
    assert.equal(referralPermittedFromPersistedDowngrade(), false);
    assert.notEqual(mapConnectWebhookPersistResultToHttpV1(second).status, 200);
  });

  it('acknowledges a later canonical snapshot without another unproven downgrade', async () => {
    resetDb();
    db.syncMode = 'unproven';
    const blocked = await persistIsolated(parsed('evt_then_recover_bad', 'account.updated'));
    assert.equal(blocked.ok, false);
    assert.equal(referralPermittedFromPersistedDowngrade(), false);
    db.syncMode = 'proven';
    const recovered = await persistIsolated(parsed('evt_then_recover_good', 'account.updated'));
    assert.equal(recovered.ok, true);
    if (recovered.ok) {
      assert.equal(recovered.snapshotSync.attempted, true);
      assert.equal(recovered.snapshotSync.proven, true);
    }
    assert.equal(mapConnectWebhookPersistResultToHttpV1(recovered).status, 200);
    assert.equal(db.downgradeBeforeSync, true);
    assert.equal(
      db.calls.filter((call) => call.downgradeIdempotencyKey === 'webhook:unproven:evt_then_recover_good').length,
      1,
    );
    assert.equal(db.downgradeActive, false);
    assert.equal(referralPermittedFromPersistedDowngrade(), true);
  });

  it('acknowledges a completed duplicate of the same proven event', async () => {
    resetDb();
    db.completedEventIds.add('evt_completed_again');
    const result = await persistIsolated(parsed('evt_completed_again', 'account.updated'));
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.snapshotSync.attempted, false);
    assert.equal(mapConnectWebhookPersistResultToHttpV1(result).status, 200);
    assert.equal(db.syncCalls, 0);
    assert.equal(db.fence, 0);
    assert.equal(db.downgradeActive, false);
  });

  it('denies referral issue and rotate while snapshot retrieval is still held', async () => {
    resetDb();
    let releaseHold: () => void = () => {};
    db.hold = new Promise((resolve) => {
      releaseHold = resolve;
    });
    const pending = persistIsolated(parsed('evt_hold_retrieve', 'account.updated'));
    await db.syncEntered;
    assert.equal(db.downgradeBeforeSync, true);
    assert.equal(db.syncCalls, 1);
    assert.equal(referralPermittedFromPersistedDowngrade(), false);
    assert.equal(referralPermittedFromPersistedDowngrade(), false);
    releaseHold();
    const result = await pending;
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, 'SYNC_RETRYABLE');
  });

  it('does not downgrade a proven-newer snapshot for an older event', async () => {
    resetDb();
    db.observationStartedAt = '2024-01-01T00:00:00.000Z';
    db.accountLastSyncedAt = new Date().toISOString();
    const event = parsed('evt_old_after_recovery', 'account.updated');
    event.eventCreatedAtUtc = '2020-01-01T00:00:00.000Z';
    const result = await persistIsolated(event);
    assert.equal(result.ok, true);
    assert.equal(db.syncCalls, 0);
    assert.equal(db.fence, 0);
    assert.equal(db.downgradeActive, false);
    assert.equal(referralPermittedFromPersistedDowngrade(), true);
    assert.equal(mapConnectWebhookPersistResultToHttpV1(result).status, 200);
  });

  it('still downgrades when observation started at the event time even if completion is later', async () => {
    resetDb();
    const same = '2026-11-21T01:00:00.000Z';
    db.observationStartedAt = same;
    db.accountLastSyncedAt = '2026-11-21T02:00:00.000Z';
    const event = parsed('evt_equal_time', 'account.updated');
    event.eventCreatedAtUtc = same;
    const result = await persistIsolated(event);
    assert.equal(result.ok, false);
    assert.equal(db.downgradeActive, true);
    assert.equal(db.fence, 1);
    assert.equal(referralPermittedFromPersistedDowngrade(), false);
  });

  it('does not skip when observation started before the event even if completion is later', async () => {
    resetDb();
    db.observationStartedAt = '2020-01-01T00:00:00.000Z';
    db.accountLastSyncedAt = '2026-11-21T03:00:00.000Z';
    const event = parsed('evt_during_retrieve', 'account.updated');
    event.eventCreatedAtUtc = '2024-06-01T00:00:00.000Z';
    const result = await persistIsolated(event);
    assert.equal(result.ok, false);
    assert.equal(db.downgradeActive, true);
    assert.equal(db.fence, 1);
    assert.equal(referralPermittedFromPersistedDowngrade(), false);
  });

  it('does not skip when the canonical observation start is missing', async () => {
    resetDb();
    db.observationStartedAt = null;
    db.accountLastSyncedAt = new Date().toISOString();
    const event = parsed('evt_missing_start', 'account.updated');
    event.eventCreatedAtUtc = '2020-01-01T00:00:00.000Z';
    const result = await persistIsolated(event);
    assert.equal(result.ok, false);
    assert.equal(db.downgradeActive, true);
    assert.equal(referralPermittedFromPersistedDowngrade(), false);
  });

  it('does not clear deauthorization when the event is older than the snapshot', async () => {
    resetDb();
    db.accountLastSyncedAt = new Date().toISOString();
    const event = parsed('evt_old_deauth', 'account.application.deauthorized');
    event.eventCreatedAtUtc = '2020-01-01T00:00:00.000Z';
    const result = await persistIsolated(event);
    assert.equal(result.ok, true);
    assert.equal(db.syncCalls, 0);
    assert.equal(db.downgradeActive, true);
    assert.equal(referralPermittedFromPersistedDowngrade(), false);
  });

  it('invalidates and withholds success when the Stripe event time is missing', async () => {
    resetDb();
    const event = parsed('evt_missing_time', 'account.updated');
    event.eventCreatedAtUtc = null;
    const result = await persistIsolated(event);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, 'SYNC_RETRYABLE');
    assert.equal(db.syncCalls, 0);
    assert.equal(db.downgradeActive, true);
    assert.notEqual(mapConnectWebhookPersistResultToHttpV1(result).status, 200);
  });

  it('does not acknowledge an unknown persist response', async () => {
    resetDb();
    db.malformedAck = true;
    const result = await persistIsolated(parsed('evt_bad_ack', 'account.updated'));
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, 'DB_UNAVAILABLE');
    assert.equal(db.syncCalls, 0);
    assert.equal(db.downgradeActive, false);
    assert.notEqual(mapConnectWebhookPersistResultToHttpV1(result).status, 200);
  });

  it('keeps a non-snapshot deauthorization on the existing success path', async () => {
    resetDb();
    const result = await persistIsolated(parsed('evt_deauth_unrelated', 'account.application.deauthorized'));
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.snapshotSync.attempted, false);
    assert.equal(mapConnectWebhookPersistResultToHttpV1(result).status, 200);
    assert.equal(db.syncCalls, 0);
    assert.equal(unprovenCalls().length, 0);
    assert.equal(db.calls.length, 1);
    assert.equal(db.calls[0]?.recordDowngrade, true);
    assert.equal(db.calls[0]?.downgradeIdempotencyKey, 'webhook:evt_deauth_unrelated');
    assert.equal(referralPermittedFromPersistedDowngrade(), false);
  });

  it('recovers a duplicate v2 event through snapshot sync without another receipt or downgrade', async () => {
    resetDb();
    db.syncMode = 'proven';
    const created = '2024-09-26T17:46:22.134Z';
    const verified = parseVerifiedStripeConnectWebhookEventV1({
      id: 'evt_v2_recover',
      type: 'v2.core.account.updated',
      livemode: false,
      created,
      related_object: { id: ACCOUNT_ID, type: 'v2.core.account' },
    });
    assert.equal(verified.ok, true);
    if (!verified.ok) return;
    assert.equal(verified.eventCreatedAtUtc, created);

    const first = await persistIsolated(verified);
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.duplicate, false);
    assert.equal(first.snapshotSync.attempted, true);
    assert.equal(first.snapshotSync.proven, true);
    assert.equal(mapConnectWebhookPersistResultToHttpV1(first).status, 200);
    assert.equal(db.syncCalls, 1);
    assert.equal(db.calls[0]?.eventCreatedAtUtc, created);
    assert.equal(db.seenReceipts.size, 1);
    assert.equal(db.seenDowngradeKeys.size, 1);
    assert.equal(db.fence, 1);

    const second = await persistIsolated(verified);
    assert.equal(second.ok, true);
    if (!second.ok) return;
    assert.equal(second.duplicate, true);
    assert.equal(second.snapshotSync.attempted, true);
    assert.equal(second.snapshotSync.proven, true);
    assert.equal(mapConnectWebhookPersistResultToHttpV1(second).status, 200);
    assert.equal(db.syncCalls, 2);
    assert.equal(db.seenReceipts.size, 1);
    assert.equal(db.seenDowngradeKeys.size, 1);
    assert.equal(db.fence, 1);
    assert.equal(db.calls.length, 2);
    assert.equal(db.calls[1]?.eventCreatedAtUtc, created);
    assert.equal(db.calls[0]?.receiptIdempotencyKey, db.calls[1]?.receiptIdempotencyKey);
    assert.equal(db.calls[0]?.downgradeIdempotencyKey, db.calls[1]?.downgradeIdempotencyKey);
  });
});

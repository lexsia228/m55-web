import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildPublicReadinessSnapshotV1 } from './readinessModel.ts';
import {
  PROVIDER_EVENT_CAPABILITY_DOWNGRADE_V1,
  PROVIDER_EVENT_CAPABILITY_RECOVERY_V1,
  classifyProviderObservationAgainstStoredV1,
  evaluateProviderDisbursementGateV1,
  evaluateProviderSnapshotFreshnessV1,
  resolveCapabilityDowngradeStateFromEventsV1,
} from './providerFreshness.ts';
import {
  createProviderEventStoreV1,
  fixtureProviderPayoutCapabilityRevokedEventV1,
  ingestNormalizedProviderCapabilityEventV1,
} from './providerWebhookEventContract.ts';
import { isProviderSnapshotFieldsGreenV1 } from './providerPayoutReadinessPredicate.ts';

const eligibleTax = {
  schemaVersion: '2026-10-29-v1' as const,
  taxResidency: 'JAPAN_RESIDENT' as const,
  payeeType: 'INDIVIDUAL' as const,
  invoiceRegistrationStatus: 'NOT_REGISTERED' as const,
  invoiceRegistrationNumberIfAny: null,
  withholdingClassification: 'ORDINARY_JP_AFFILIATE_V1_ZERO' as const,
  taxProfileEffectiveAt: '2026-10-29T00:00:00.000Z',
  v1JapanResidentAttested: true,
  v1Age18PlusAttested: true,
};

describe('R8-C provider freshness and downgrade', () => {
  it('matches JS green predicate without requiring chargesEnabled', () => {
    assert.equal(
      isProviderSnapshotFieldsGreenV1({
        detailsSubmitted: true,
        chargesEnabled: false,
        payoutsEnabled: true,
        transfersCapability: 'active',
        requirementsCurrentlyDueCount: 0,
      }),
      true,
    );
  });

  it('rejects stale provider observation against stored last_synced_at', () => {
    const stored = '2026-06-01T12:00:00.000Z';
    const verdict = classifyProviderObservationAgainstStoredV1({
      storedLastSyncedAt: stored,
      observationStartedAtUtc: '2026-06-01T11:59:00.000Z',
      observationCompletedAtUtc: '2026-06-01T11:59:30.000Z',
      asOfUtc: new Date('2026-06-02T00:00:00.000Z'),
    });
    assert.equal(verdict, 'STALE_OBSERVATION');
  });

  it('accepts newer observation after stored snapshot time', () => {
    const verdict = classifyProviderObservationAgainstStoredV1({
      storedLastSyncedAt: '2026-06-01T12:00:00.000Z',
      observationStartedAtUtc: '2026-06-01T12:01:00.000Z',
      observationCompletedAtUtc: '2026-06-01T12:01:05.000Z',
      asOfUtc: new Date('2026-06-01T13:00:00.000Z'),
    });
    assert.equal(verdict, 'ACCEPT');
  });

  it('resolves downgrade vs recovery using observedAt not insertion order', () => {
    const state = resolveCapabilityDowngradeStateFromEventsV1([
      {
        eventType: PROVIDER_EVENT_CAPABILITY_RECOVERY_V1,
        idempotencyKey: 'r1',
        createdAt: '2026-03-01T00:00:00.000Z',
        payloadRedacted: { observedAt: '2026-01-01T00:00:00.000Z' },
      },
      {
        eventType: PROVIDER_EVENT_CAPABILITY_DOWNGRADE_V1,
        idempotencyKey: 'd1',
        createdAt: '2026-01-01T00:00:00.000Z',
        payloadRedacted: { observedAt: '2026-06-01T00:00:00.000Z' },
      },
    ]);
    assert.equal(state, 'DOWNGRADE_ACTIVE');
  });

  it('rejects future observation beyond skew budget', () => {
    const now = new Date('2026-06-01T12:00:00.000Z');
    const verdict = classifyProviderObservationAgainstStoredV1({
      storedLastSyncedAt: null,
      observationStartedAtUtc: '2026-06-01T12:05:00.000Z',
      observationCompletedAtUtc: '2026-06-01T12:05:01.000Z',
      asOfUtc: now,
    });
    assert.equal(verdict, 'FUTURE_OBSERVATION');
  });

  it('marks future last_synced_at as stale fail-closed', () => {
    const freshness = evaluateProviderSnapshotFreshnessV1({
      lastSyncedAt: new Date(Date.now() + 60_000).toISOString(),
      asOfUtc: new Date(),
      snapshot: {
        detailsSubmitted: true,
        chargesEnabled: true,
        payoutsEnabled: true,
        transfersCapability: 'active',
        requirementsCurrentlyDueCount: 0,
      },
    });
    assert.equal(freshness, 'STALE');
  });

  it('marks stale snapshots as not disbursement-ready', () => {
    const freshness = evaluateProviderSnapshotFreshnessV1({
      lastSyncedAt: '2020-01-01T00:00:00.000Z',
      asOfUtc: new Date(),
      snapshot: {
        detailsSubmitted: true,
        chargesEnabled: true,
        payoutsEnabled: true,
        transfersCapability: 'active',
        requirementsCurrentlyDueCount: 0,
      },
    });
    assert.equal(freshness, 'STALE');
  });

  it('blocks referral readiness after normalized downgrade event', () => {
    const store = createProviderEventStoreV1();
    const creatorId = '22222222-2222-4222-8222-222222222222';
    ingestNormalizedProviderCapabilityEventV1(
      store,
      creatorId,
      fixtureProviderPayoutCapabilityRevokedEventV1(),
    );
    const duplicate = ingestNormalizedProviderCapabilityEventV1(
      store,
      creatorId,
      fixtureProviderPayoutCapabilityRevokedEventV1(),
    );
    assert.equal(duplicate.ok, true);
    if (duplicate.ok) assert.equal(duplicate.duplicate, true);

    const gate = evaluateProviderDisbursementGateV1({
      stripeAccountId: 'acct_test',
      linkState: 'PAYOUTS_CAPABILITY_ACTIVE',
      snapshot: fixtureProviderPayoutCapabilityRevokedEventV1().snapshotAfter,
      taxProfile: eligibleTax,
      lastSyncedAt: new Date().toISOString(),
      asOfUtc: new Date(),
      providerDowngradeActive: true,
    });
    assert.equal(gate.referralTransferReadinessPermitted, false);
    assert.ok(gate.blockReasons.includes('PROVIDER_CAPABILITY_DOWNGRADE'));
  });

  it('denies UI green when snapshot is stale despite green fields', () => {
    const snapshot = buildPublicReadinessSnapshotV1({
      profileStatus: 'ACTIVE',
      r7ReferralIssueEligible: true,
      complianceBlocksReferral: false,
      taxProfileReady: true,
      taxProfile: eligibleTax,
      linkState: 'PAYOUTS_CAPABILITY_ACTIVE',
      stripeAccountId: 'acct_test',
      providerSnapshot: {
        detailsSubmitted: true,
        chargesEnabled: true,
        payoutsEnabled: true,
        transfersCapability: 'active',
        requirementsCurrentlyDueCount: 0,
      },
      providerLastSyncedAt: '2020-01-01T00:00:00.000Z',
      providerDowngradeActive: false,
      v1JapanBlocked: false,
    });
    assert.equal(snapshot.providerPayoutReadinessGreen, false);
  });
});

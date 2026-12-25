import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isProviderSnapshotFieldsGreenV1 } from './providerPayoutReadinessPredicate.ts';
import {
  PROVIDER_EVENT_CAPABILITY_DOWNGRADE_V1,
  PROVIDER_EVENT_CAPABILITY_RECOVERY_V1,
  observationInstantFromCapabilityEventV1,
  resolveCapabilityDowngradeStateFromEventsV1,
  stableProviderEventKeyDigestV1,
  type ProviderCapabilityEventRowV1,
} from './providerFreshness.ts';

function row(
  eventType: string,
  observedAt: string,
  createdAt: string,
  key = 'k1',
): ProviderCapabilityEventRowV1 {
  return {
    eventType,
    idempotencyKey: key,
    createdAt,
    payloadRedacted: { observedAt },
  };
}

describe('providerDowngradePersistence', () => {
  it('prefers payload observedAt over created_at for ordering', () => {
    const laterCreatedEarlierObserved = row(
      PROVIDER_EVENT_CAPABILITY_DOWNGRADE_V1,
      '2026-01-01T00:00:00.000Z',
      '2026-02-01T00:00:00.000Z',
    );
    const earlierCreatedLaterObserved = row(
      PROVIDER_EVENT_CAPABILITY_RECOVERY_V1,
      '2026-03-01T00:00:00.000Z',
      '2026-01-15T00:00:00.000Z',
    );
    assert.equal(
      observationInstantFromCapabilityEventV1(laterCreatedEarlierObserved),
      Date.parse('2026-01-01T00:00:00.000Z'),
    );
    assert.equal(
      observationInstantFromCapabilityEventV1(earlierCreatedLaterObserved),
      Date.parse('2026-03-01T00:00:00.000Z'),
    );
    const state = resolveCapabilityDowngradeStateFromEventsV1([
      laterCreatedEarlierObserved,
      earlierCreatedLaterObserved,
    ]);
    assert.equal(state, 'RECOVERED');
  });

  it('keeps downgrade active when recovery observation is older than downgrade', () => {
    const events = [
      row(PROVIDER_EVENT_CAPABILITY_RECOVERY_V1, '2026-01-01T00:00:00.000Z', '2026-03-01T00:00:00.000Z'),
      row(PROVIDER_EVENT_CAPABILITY_DOWNGRADE_V1, '2026-06-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
    ];
    assert.equal(resolveCapabilityDowngradeStateFromEventsV1(events), 'DOWNGRADE_ACTIVE');
  });

  it('does not truncate idempotency material into collision-prone short keys', () => {
    const a = stableProviderEventKeyDigestV1('downgrade', 'creator-key-a-with-distinct-suffix');
    const b = stableProviderEventKeyDigestV1('downgrade', 'creator-key-b-with-distinct-suffix');
    assert.notEqual(a, b);
    assert.ok(a.length > 48);
  });

  it('uses observed snapshot green predicate for capability transitions', () => {
    assert.equal(
      isProviderSnapshotFieldsGreenV1({
        detailsSubmitted: true,
        chargesEnabled: true,
        payoutsEnabled: true,
        transfersCapability: 'active',
        requirementsCurrentlyDueCount: 0,
      }),
      true,
    );
    assert.equal(
      isProviderSnapshotFieldsGreenV1({
        detailsSubmitted: true,
        chargesEnabled: true,
        payoutsEnabled: false,
        transfersCapability: 'inactive',
        requirementsCurrentlyDueCount: 1,
      }),
      false,
    );
  });
});
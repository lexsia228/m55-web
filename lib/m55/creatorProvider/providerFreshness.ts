import { createHash } from 'node:crypto';
import type { R8ProviderAccountSnapshotV1 } from './contract';
import { evaluateCreatorProviderPayoutReadinessV1 } from './providerPayoutReadinessPredicate';

export const PROVIDER_EVENT_CAPABILITY_DOWNGRADE_V1 = 'PROVIDER_CAPABILITY_DOWNGRADE' as const;
export const PROVIDER_EVENT_CAPABILITY_RECOVERY_V1 = 'PROVIDER_CAPABILITY_RECOVERY' as const;

export type ProviderCapabilityEventRowV1 = {
  eventType: string;
  idempotencyKey: string;
  createdAt: string;
  payloadRedacted: Record<string, unknown>;
};

export function stableProviderEventKeyDigestV1(prefix: string, material: string): string {
  const digest = createHash('sha256').update(material).digest('hex').slice(0, 40);
  return `${prefix}:${digest}`;
}

export function observationInstantFromCapabilityEventV1(row: ProviderCapabilityEventRowV1): number {
  const fromPayload = row.payloadRedacted?.observedAt;
  if (typeof fromPayload === 'string') {
    const ms = Date.parse(fromPayload);
    if (Number.isFinite(ms)) return ms;
  }
  const createdMs = Date.parse(row.createdAt);
  return Number.isFinite(createdMs) ? createdMs : 0;
}

export function resolveCapabilityDowngradeStateFromEventsV1(
  events: ProviderCapabilityEventRowV1[],
): 'DOWNGRADE_ACTIVE' | 'RECOVERED' | 'NONE' {
  let latestDown: number | null = null;
  let latestRec: number | null = null;
  for (const e of events) {
    const t = observationInstantFromCapabilityEventV1(e);
    if (e.eventType === PROVIDER_EVENT_CAPABILITY_DOWNGRADE_V1) {
      if (latestDown == null || t > latestDown) latestDown = t;
    }
    if (e.eventType === PROVIDER_EVENT_CAPABILITY_RECOVERY_V1) {
      if (latestRec == null || t > latestRec) latestRec = t;
    }
  }
  if (latestDown == null) return 'NONE';
  if (latestRec == null || latestDown > latestRec) return 'DOWNGRADE_ACTIVE';
  return 'RECOVERED';
}

export const R8_C_PROVIDER_SNAPSHOT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export const R8_C_PROVIDER_SYNC_RATE_WINDOW_MS = 5000;
export const R8_C_PROVIDER_OBSERVATION_MAX_SKEW_MS = 60_000;

export type ProviderObservationRejectReasonV1 =
  | 'FUTURE_OBSERVATION'
  | 'STALE_OBSERVATION'
  | 'INVALID_OBSERVATION';

export function parseObservationInstantMsV1(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return null;
  return ms;
}

export function classifyProviderObservationAgainstStoredV1(input: {
  storedLastSyncedAt: string | null;
  observationStartedAtUtc: string;
  observationCompletedAtUtc: string;
  asOfUtc: Date;
}): 'ACCEPT' | ProviderObservationRejectReasonV1 {
  const completedMs = parseObservationInstantMsV1(input.observationCompletedAtUtc);
  const startedMs = parseObservationInstantMsV1(input.observationStartedAtUtc);
  if (completedMs == null || startedMs == null) return 'INVALID_OBSERVATION';
  if (completedMs < startedMs) return 'INVALID_OBSERVATION';
  const nowMs = input.asOfUtc.getTime();
  if (completedMs > nowMs + R8_C_PROVIDER_OBSERVATION_MAX_SKEW_MS) return 'FUTURE_OBSERVATION';
  if (startedMs > nowMs + R8_C_PROVIDER_OBSERVATION_MAX_SKEW_MS) return 'FUTURE_OBSERVATION';
  const storedMs = parseObservationInstantMsV1(input.storedLastSyncedAt);
  if (storedMs != null && completedMs <= storedMs) return 'STALE_OBSERVATION';
  return 'ACCEPT';
}

export type ProviderSnapshotFreshnessV1 = 'FRESH' | 'STALE' | 'MISSING';

export type ProviderDisbursementGateV1 = {
  disbursementPermitted: false;
  referralTransferReadinessPermitted: boolean;
  blockReasons: Array<
    | 'PROVIDER_SNAPSHOT_MISSING'
    | 'PROVIDER_SNAPSHOT_STALE'
    | 'PROVIDER_CAPABILITY_DOWNGRADE'
    | 'PROVIDER_PAYOUT_READINESS_NOT_MET'
  >;
  freshness: ProviderSnapshotFreshnessV1;
};

export function evaluateProviderSnapshotFreshnessV1(input: {
  lastSyncedAt: string | null;
  asOfUtc: Date;
  snapshot: R8ProviderAccountSnapshotV1 | null;
}): ProviderSnapshotFreshnessV1 {
  if (!input.snapshot) return 'MISSING';
  if (!input.lastSyncedAt) return 'STALE';
  const syncedMs = Date.parse(input.lastSyncedAt);
  if (!Number.isFinite(syncedMs)) return 'STALE';
  const ageMs = input.asOfUtc.getTime() - syncedMs;
  if (ageMs < 0) return 'STALE';
  if (ageMs > R8_C_PROVIDER_SNAPSHOT_MAX_AGE_MS) return 'STALE';
  return 'FRESH';
}

export function evaluateProviderDisbursementGateV1(input: {
  stripeAccountId: string | null;
  linkState: Parameters<typeof evaluateCreatorProviderPayoutReadinessV1>[0]['linkState'];
  snapshot: R8ProviderAccountSnapshotV1 | null;
  taxProfile: Parameters<typeof evaluateCreatorProviderPayoutReadinessV1>[0]['taxProfile'];
  lastSyncedAt: string | null;
  asOfUtc: Date;
  providerDowngradeActive: boolean;
}): ProviderDisbursementGateV1 {
  const freshness = evaluateProviderSnapshotFreshnessV1({
    lastSyncedAt: input.lastSyncedAt,
    asOfUtc: input.asOfUtc,
    snapshot: input.snapshot,
  });
  const blockReasons: ProviderDisbursementGateV1['blockReasons'] = [];

  if (freshness === 'MISSING') blockReasons.push('PROVIDER_SNAPSHOT_MISSING');
  if (freshness === 'STALE') blockReasons.push('PROVIDER_SNAPSHOT_STALE');
  if (input.providerDowngradeActive) blockReasons.push('PROVIDER_CAPABILITY_DOWNGRADE');

  const readinessGreen =
    freshness === 'FRESH' &&
    !input.providerDowngradeActive &&
    evaluateCreatorProviderPayoutReadinessV1({
      stripeAccountId: input.stripeAccountId,
      linkState: input.linkState,
      snapshot: input.snapshot,
      taxProfile: input.taxProfile,
    });

  if (!readinessGreen) blockReasons.push('PROVIDER_PAYOUT_READINESS_NOT_MET');

  return {
    disbursementPermitted: false,
    referralTransferReadinessPermitted: readinessGreen,
    blockReasons: [...new Set(blockReasons)],
    freshness,
  };
}

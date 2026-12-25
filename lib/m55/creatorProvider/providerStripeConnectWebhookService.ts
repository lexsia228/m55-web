import 'server-only';
import type Stripe from 'stripe';
import {
  loadCreatorEconomicIdentityByStripeAccountIdV1,
  persistProviderConnectWebhookV1,
} from './providerAccountRepository';
import {
  buildNormalizedCapabilityEventFromVerifiedWebhookV1,
  isConnectWebhookEventEligibleForSnapshotSyncV1,
  parseVerifiedStripeConnectWebhookEventV1,
  type ConnectWebhookPersistSuccessV1,
  type VerifiedConnectWebhookParseResultV1,
} from './providerStripeConnectWebhookIngress';
import { attemptProviderSnapshotSyncForWebhookV1 } from './onboardingService';
import {
  ingestNormalizedProviderCapabilityEventV1,
  getProviderEventStoreSingletonV1,
} from './providerWebhookEventContract';

import type { StripeConnectWebhookApiGenerationV1 } from './providerStripeConnectWebhookIngress';
export type PersistConnectWebhookResultV1 =
  | ConnectWebhookPersistSuccessV1
  | { ok: false; reason: 'ACCOUNT_UNBOUND' | 'DB_UNAVAILABLE' | 'MALFORMED' | 'SYNC_RETRYABLE' };

export async function persistIsolatedStripeConnectWebhookEventV1(
  parsed: Extract<VerifiedConnectWebhookParseResultV1, { ok: true }>,
): Promise<PersistConnectWebhookResultV1> {
  const creatorEconomicIdentityId = await loadCreatorEconomicIdentityByStripeAccountIdV1(parsed.accountId);
  if (!creatorEconomicIdentityId) {
    return { ok: false, reason: 'ACCOUNT_UNBOUND' };
  }

  const normalized = buildNormalizedCapabilityEventFromVerifiedWebhookV1(parsed);
  const mem = ingestNormalizedProviderCapabilityEventV1(
    getProviderEventStoreSingletonV1(),
    creatorEconomicIdentityId,
    normalized,
  );
  if (!mem.ok) return { ok: false, reason: 'MALFORMED' };

  const observedAtUtc = new Date().toISOString();
  const snapshotEligible = isConnectWebhookEventEligibleForSnapshotSyncV1(parsed);
  const recordDowngrade = snapshotEligible || normalized.capabilityDowngrade;
  let persist;
  try {
    persist = await persistProviderConnectWebhookV1({
      creatorEconomicIdentityId,
      stripeAccountId: parsed.accountId,
      receiptIdempotencyKey: parsed.idempotencyKey,
      receiptPayload: {
        stripeEventId: parsed.stripeEventId,
        eventType: parsed.eventType,
        accountIdSuffix: parsed.accountIdSuffix,
        apiGeneration: parsed.apiGeneration,
        thinEvent: parsed.thinEvent,
      },
      recordDowngrade,
      downgradeIdempotencyKey: snapshotEligible
        ? `webhook:unproven:${parsed.stripeEventId}`
        : `webhook:${parsed.stripeEventId}`,
      downgradeObservedAtUtc: observedAtUtc,
      eventType: parsed.eventType,
      stripeEventId: parsed.stripeEventId,
      eventCreatedAtUtc: parsed.eventCreatedAtUtc,
    });
  } catch {
    return { ok: false, reason: 'DB_UNAVAILABLE' };
  }

  const duplicate = persist.receiptDuplicate || persist.downgradeSuperseded || mem.duplicate;
  const accepted = {
    ok: true as const,
    duplicate,
    accountIdSuffix: parsed.accountIdSuffix,
    eventType: parsed.eventType,
    apiGeneration: parsed.apiGeneration,
    thinEvent: parsed.thinEvent,
  };

  if (persist.downgradeSuperseded || !snapshotEligible) {
    return {
      ...accepted,
      snapshotSync: { attempted: false, proven: false },
    };
  }

  if (parsed.eventCreatedAtUtc == null) {
    return { ok: false, reason: 'SYNC_RETRYABLE' };
  }

  const webhookSync = await attemptProviderSnapshotSyncForWebhookV1({
    creatorEconomicIdentityId,
    stripeAccountId: parsed.accountId,
    stripeEventId: parsed.stripeEventId,
  });
  if (webhookSync.ok) {
    return {
      ...accepted,
      snapshotSync: {
        attempted: true,
        proven: webhookSync.duplicateCompleted !== true,
        outcome: webhookSync.outcome,
        duplicateCompleted: webhookSync.duplicateCompleted === true,
      },
    };
  }
  return { ok: false, reason: 'SYNC_RETRYABLE' };
}

export async function handleVerifiedStripeConnectWebhookEventV1(
  event: Stripe.Event,
): Promise<PersistConnectWebhookResultV1> {
  const parsed = parseVerifiedStripeConnectWebhookEventV1(event);
  if (!parsed.ok) {
    if (parsed.reason === 'ACCOUNT_UNRESOLVED') return { ok: false, reason: 'ACCOUNT_UNBOUND' };
    return { ok: false, reason: 'MALFORMED' };
  }
  return persistIsolatedStripeConnectWebhookEventV1(parsed);
}
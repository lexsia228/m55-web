import Stripe from 'stripe';
import { isM55ProductionRuntime } from './runtimeEnvironment';
import {
  assertIsolatedSupabaseMutationPermittedLiveV1,
  evaluateIsolatedSupabaseAlignmentStructuralV1,
  isIsolatedLocalStackSupabaseMutationCandidateV1,
  listIsolatedSupabaseAlignmentChecklistV1,
  listIsolatedSupabaseMutationTargetChecklistV1,
  type IsolatedSupabaseLocalStackVerificationDepsV1,
  type IsolatedSupabaseMutationLivePermitResultV1,
} from './r8IsolatedSupabaseAlignment';
import type { NormalizedProviderCapabilityEventV1 } from './providerWebhookEventContract';

export type ProviderStripeWebhookIngressModeV1 = 'DISABLED' | 'ISOLATED_TEST';

export type StripeConnectWebhookApiGenerationV1 = 'v1_connect' | 'v2_core';

/** Production ingress remains DISABLED; isolated test uses env gate + alignment. */
export function resolveProviderStripeWebhookIngressModeV1(
  env: NodeJS.ProcessEnv = process.env,
): ProviderStripeWebhookIngressModeV1 {
  if (isM55ProductionRuntime(env)) return 'DISABLED';
  if (env.M55_R8_ISOLATED_STRIPE_CONNECT_WEBHOOK_ENABLED === 'true') return 'ISOLATED_TEST';
  return 'DISABLED';
}

export function listProviderStripeWebhookIngressBlockersV1(
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  if (resolveProviderStripeWebhookIngressModeV1(env) !== 'ISOLATED_TEST') {
    return ['Set M55_R8_ISOLATED_STRIPE_CONNECT_WEBHOOK_ENABLED=true (non-Production only)'];
  }
  const alignment = listIsolatedSupabaseMutationTargetChecklistV1(env);
  if (alignment.length > 0) return alignment;
  const secret =
    env.M55_R8_STRIPE_CONNECT_WEBHOOK_SECRET?.trim() || env.STRIPE_CONNECT_WEBHOOK_SECRET?.trim() || '';
  if (!secret) {
    return ['Set M55_R8_STRIPE_CONNECT_WEBHOOK_SECRET (Stripe test webhook signing secret)'];
  }
  if (env.M55_STRIPE_CONNECT_TESTMODE_ENABLED !== 'true') {
    return ['Set M55_STRIPE_CONNECT_TESTMODE_ENABLED=true'];
  }
  return [];
}

const ALLOWED_V1_CONNECT_WEBHOOK_TYPES = new Set([
  'account.updated',
  'capability.updated',
  'account.application.deauthorized',
]);

/** Accounts v2 / thin events — do not parse with v1 object shape. */
const ALLOWED_V2_CORE_CONNECT_WEBHOOK_TYPES = new Set([
  'v2.core.account.updated',
  'v2.core.account[configuration.recipient].updated',
  'v2.core.account[requirements].updated',
  'v2.core.account[configuration.recipient].capability_status_updated',
]);

export type VerifiedConnectWebhookParseResultV1 =
  | { ok: false; reason: 'SIGNATURE_INVALID' | 'MALFORMED_PAYLOAD' | 'EVENT_TYPE_UNSUPPORTED' | 'ACCOUNT_UNRESOLVED' }
  | {
      ok: true;
      stripeEventId: string;
      eventType: string;
      apiGeneration: StripeConnectWebhookApiGenerationV1;
      accountId: string;
      accountIdSuffix: string;
      idempotencyKey: string;
      livemode: boolean;
      thinEvent: boolean;
      eventCreatedAtUtc: string | null;
    };

export function classifyConnectWebhookEventTypeV1(eventType: string): StripeConnectWebhookApiGenerationV1 | null {
  if (eventType.startsWith('v2.core.')) return 'v2_core';
  if (ALLOWED_V1_CONNECT_WEBHOOK_TYPES.has(eventType)) return 'v1_connect';
  return null;
}

const STRIPE_EVENT_CREATED_UNIX_SECOND_MIN_V1 = 1_000_000_000;
const STRIPE_EVENT_CREATED_UNIX_SECOND_MAX_V1 = 9_999_999_999;
const STRIPE_EVENT_CREATED_FUTURE_SKEW_MS_V1 = 60_000;
/** Official v2 example: 2024-09-26T17:46:22.134Z. Zulu and millisecond precision only. */
const STRIPE_V2_EVENT_CREATED_UTC_V1 =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})\.(\d{3})Z$/;

function parseV2StripeEventCreatedAtUtcV1(created: string, nowMs: number): string | null {
  const match = STRIPE_V2_EVENT_CREATED_UTC_V1.exec(created);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const millis = Number(match[7]);
  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) return null;
  const ms = Date.UTC(year, month - 1, day, hour, minute, second, millis);
  const date = new Date(ms);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    date.getUTCHours() !== hour ||
    date.getUTCMinutes() !== minute ||
    date.getUTCSeconds() !== second ||
    date.getUTCMilliseconds() !== millis
  ) {
    return null;
  }
  const unixSecond = Math.floor(ms / 1000);
  if (unixSecond < STRIPE_EVENT_CREATED_UNIX_SECOND_MIN_V1 || unixSecond > STRIPE_EVENT_CREATED_UNIX_SECOND_MAX_V1) {
    return null;
  }
  if (ms > nowMs + STRIPE_EVENT_CREATED_FUTURE_SKEW_MS_V1) return null;
  return date.toISOString();
}

/** v1 created is integer Unix seconds. v2 created is UTC `YYYY-MM-DDTHH:mm:ss.sssZ`. Unknown or invalid stays null. */
export function parseStripeEventCreatedAtV1(created: unknown, nowMs: number = Date.now()): string | null {
  if (typeof created === 'string') return parseV2StripeEventCreatedAtUtcV1(created, nowMs);
  if (typeof created !== 'number' || !Number.isInteger(created)) return null;
  if (created < STRIPE_EVENT_CREATED_UNIX_SECOND_MIN_V1 || created > STRIPE_EVENT_CREATED_UNIX_SECOND_MAX_V1) {
    return null;
  }
  const ms = created * 1000;
  if (ms > nowMs + STRIPE_EVENT_CREATED_FUTURE_SKEW_MS_V1) return null;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function parseVerifiedStripeConnectWebhookEventV1(
  event: Stripe.Event,
): VerifiedConnectWebhookParseResultV1 {
  if (typeof event.id !== 'string' || !event.id.startsWith('evt_')) {
    return { ok: false, reason: 'MALFORMED_PAYLOAD' };
  }
  if (event.livemode === true) {
    return { ok: false, reason: 'MALFORMED_PAYLOAD' };
  }

  const generation = classifyConnectWebhookEventTypeV1(event.type);
  if (!generation) {
    return { ok: false, reason: 'EVENT_TYPE_UNSUPPORTED' };
  }

  if (generation === 'v2_core' && !ALLOWED_V2_CORE_CONNECT_WEBHOOK_TYPES.has(event.type)) {
    return { ok: false, reason: 'EVENT_TYPE_UNSUPPORTED' };
  }
  if (generation === 'v1_connect' && !ALLOWED_V1_CONNECT_WEBHOOK_TYPES.has(event.type)) {
    return { ok: false, reason: 'EVENT_TYPE_UNSUPPORTED' };
  }

  const accountId = extractConnectAccountIdFromStripeEventV1(event, generation);
  if (!accountId) return { ok: false, reason: 'ACCOUNT_UNRESOLVED' };

  const thinEvent = generation === 'v2_core';

  return {
    ok: true,
    stripeEventId: event.id,
    eventType: event.type,
    apiGeneration: generation,
    accountId,
    accountIdSuffix: accountId.slice(-8),
    idempotencyKey: `stripe_evt:${event.id}`,
    livemode: false,
    thinEvent,
    eventCreatedAtUtc: parseStripeEventCreatedAtV1(event.created),
  };
}

function extractConnectAccountIdFromStripeEventV1(
  event: Stripe.Event,
  generation: StripeConnectWebhookApiGenerationV1,
): string | null {
  if (generation === 'v2_core') {
    const thinRoot = event as Stripe.Event & {
      related_object?: { id?: unknown; type?: unknown };
    };
    const related = thinRoot.related_object;
    if (typeof related?.id !== 'string' || !related.id.startsWith('acct_')) {
      return null;
    }
    if (typeof related.type === 'string' && !related.type.includes('account')) {
      return null;
    }
    return related.id;
  }

  const raw: unknown = event.data?.object;
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.id === 'string' && obj.id.startsWith('acct_')) return obj.id;
  if (typeof obj.account === 'string' && obj.account.startsWith('acct_')) return obj.account;
  return null;
}

export function isConnectWebhookEventEligibleForSnapshotSyncV1(
  parsed: Extract<VerifiedConnectWebhookParseResultV1, { ok: true }>,
): boolean {
  const syncTypes = new Set([
    'account.updated',
    'capability.updated',
    'v2.core.account.updated',
    'v2.core.account[configuration.recipient].updated',
    'v2.core.account[requirements].updated',
    'v2.core.account[configuration.recipient].capability_status_updated',
  ]);
  return syncTypes.has(parsed.eventType);
}

export function buildNormalizedCapabilityEventFromVerifiedWebhookV1(
  parsed: Extract<VerifiedConnectWebhookParseResultV1, { ok: true }>,
): NormalizedProviderCapabilityEventV1 {
  const downgradeTypes = new Set([
    'account.application.deauthorized',
    'v2.core.account[configuration.recipient].capability_status_updated',
  ]);
  return {
    providerEventId: parsed.idempotencyKey,
    stripeEventId: parsed.stripeEventId,
    eventType: parsed.eventType,
    accountIdSuffix: parsed.accountIdSuffix,
    receivedAtUtc: new Date(),
    idempotencyKey: parsed.idempotencyKey,
    snapshotAfter: null,
    capabilityDowngrade:
      downgradeTypes.has(parsed.eventType) ||
      (parsed.apiGeneration === 'v1_connect' && parsed.eventType === 'account.application.deauthorized'),
  };
}

export function verifyStripeConnectWebhookSignatureV1(input: {
  rawBody: string;
  signatureHeader: string | null;
  webhookSecret: string;
  stripe?: Stripe;
}): { ok: true; event: Stripe.Event } | { ok: false; reason: 'SIGNATURE_INVALID' } {
  if (!input.signatureHeader) return { ok: false, reason: 'SIGNATURE_INVALID' };
  try {
    const stripe = input.stripe ?? new Stripe('sk_test_placeholder');
    const event = stripe.webhooks.constructEvent(
      input.rawBody,
      input.signatureHeader,
      input.webhookSecret,
    );
    return { ok: true, event };
  } catch {
    return { ok: false, reason: 'SIGNATURE_INVALID' };
  }
}

/** Fresh LOCAL_STACK_MUTATION_PROBE required after signature verify, before DB append. */
export async function assertIsolatedConnectWebhookMutationPermittedLiveV1(
  env: NodeJS.ProcessEnv = process.env,
  deps: IsolatedSupabaseLocalStackVerificationDepsV1 = {},
): Promise<IsolatedSupabaseMutationLivePermitResultV1> {
  return assertIsolatedSupabaseMutationPermittedLiveV1(env, deps);
}

export function canAcceptIsolatedConnectWebhookRequestV1(
  env: NodeJS.ProcessEnv = process.env,
): { ok: true } | { ok: false; httpStatus: 503; checklist: string[] } {
  const checklist = listProviderStripeWebhookIngressBlockersV1(env);
  if (checklist.length > 0) {
    return { ok: false, httpStatus: 503, checklist };
  }
  const alignment = evaluateIsolatedSupabaseAlignmentStructuralV1(env, {
    ...(isIsolatedLocalStackSupabaseMutationCandidateV1(env)
      ? { allowLocalStackUnconfirmedProjectRefV1: true }
      : {}),
  });
  if (!alignment.ok) {
    return {
      ok: false,
      httpStatus: 503,
      checklist: listIsolatedSupabaseMutationTargetChecklistV1(env),
    };
  }
  return { ok: true };
}

export type ConnectWebhookHttpDispositionV1 =
  | { status: 200; body: Record<string, unknown> }
  | { status: 400; body: { error: string } }
  | { status: 422; body: { error: string } }
  | {
      status: 503;
      body: { error: string; retryable?: boolean; persisted?: boolean; duplicate?: boolean };
    };

/** Maps persist outcome to Stripe-retry-safe HTTP (no success without DB receipt). */
export type ConnectWebhookPersistSuccessV1 = {
  ok: true;
  duplicate: boolean;
  accountIdSuffix: string;
  eventType: string;
  apiGeneration: StripeConnectWebhookApiGenerationV1;
  thinEvent: boolean;
  snapshotSync: {
    attempted: boolean;
    proven: boolean;
    outcome?: 'SYNCED' | 'NOOP_UNCHANGED';
    retryable?: boolean;
    duplicateCompleted?: boolean;
  };
};

export function mapConnectWebhookPersistResultToHttpV1(
  handled:
    | ConnectWebhookPersistSuccessV1
    | { ok: false; reason: 'ACCOUNT_UNBOUND' | 'DB_UNAVAILABLE' | 'MALFORMED' | 'SYNC_RETRYABLE' },
): ConnectWebhookHttpDispositionV1 {
  if (!handled.ok) {
    if (handled.reason === 'ACCOUNT_UNBOUND') {
      return { status: 503, body: { error: 'ACCOUNT_UNBOUND', retryable: true } };
    }
    if (handled.reason === 'DB_UNAVAILABLE' || handled.reason === 'SYNC_RETRYABLE') {
      return { status: 503, body: { error: 'STORAGE_UNAVAILABLE', retryable: true } };
    }
    return { status: 422, body: { error: 'EVENT_REJECTED' } };
  }
  if (
    handled.snapshotSync.attempted &&
    !handled.snapshotSync.proven &&
    handled.snapshotSync.duplicateCompleted !== true
  ) {
    return {
      status: 503,
      body: {
        error: 'SNAPSHOT_SYNC_UNPROVEN',
        retryable: true,
        persisted: true,
        duplicate: handled.duplicate,
      },
    };
  }
  return {
    status: 200,
    body: {
      ok: true,
      duplicate: handled.duplicate,
      accountIdSuffix: handled.accountIdSuffix,
      eventType: handled.eventType,
      apiGeneration: handled.apiGeneration,
      thinEvent: handled.thinEvent,
      persisted: true,
      snapshotSyncApplied: handled.snapshotSync.proven,
      snapshotSyncProven: handled.snapshotSync.proven,
      snapshotSyncOutcome: handled.snapshotSync.outcome ?? null,
    },
  };
}

import 'server-only';
import { getSupabaseAdmin } from '../../supabaseAdmin';
import {
  resolveStripeAccountBindingV1,
  stableProviderCreateIdempotencyKeyV1,
} from './providerAccountBindingLogic';
import {
  type R8ProviderAccountSnapshotV1,
  type R8StripeLinkStateV1,
  redactProviderSnapshotForStorage,
} from './contract';
import { classifyProviderObservationAgainstStoredV1 } from './providerFreshness';
import { decideOnboardingSessionCreateV1 } from './providerOnboardingSessionLogic';
import { deriveProviderLinkStateFromSnapshotSyncV1 } from './providerPayoutReadinessPredicate';
import {
  parseProviderSyncCompletedOutcomeV1,
  parseProviderWebhookPersistFlagsV1,
  proveLostFinalizeAckMatchesCurrentAccountV1,
} from './providerSyncRpcContracts';

export type ProviderAccountRowV1 = {
  id: string;
  creatorEconomicIdentityId: string;
  stripeAccountId: string | null;
  linkState: R8StripeLinkStateV1;
  createIdempotencyKey: string;
  lastOnboardingSessionId: string | null;
  lastProviderSnapshot: R8ProviderAccountSnapshotV1 | null;
  lastSyncedAt: string | null;
  lastErrorCode: string | null;
  providerCapabilityDowngradeActive: boolean;
  providerSyncFenceGeneration: number;
};

export type ProviderSyncOperationKindV1 = 'CREATOR_POST' | 'WEBHOOK' | 'SESSION_RETURN' | 'CAPABILITY_DOWNGRADE';

export type ProviderSyncReserveResultV1 =
  | { result: 'DUPLICATE_COMPLETED'; operationId: string; outcome: 'SYNCED' | 'NOOP_UNCHANGED' }
  | { result: 'DUPLICATE_PENDING'; operationId: string; operationGeneration: number; leaseExpiresAt: string }
  | { result: 'RATE_LIMITED' }
  | { result: 'CONFLICT_PENDING'; operationId: string }
  | { result: 'RESERVED'; operationId: string; operationGeneration: number; leaseExpiresAt: string };

export type ProviderSyncFinalizeResultV1 = {
  result: 'COMPLETED';
  outcome: 'SYNCED' | 'NOOP_UNCHANGED';
};

type DbRow = {
  id: string;
  creator_economic_identity_id: string;
  stripe_account_id: string | null;
  link_state: string;
  create_idempotency_key: string;
  last_onboarding_session_id: string | null;
  last_provider_snapshot: R8ProviderAccountSnapshotV1 | null;
  last_synced_at: string | null;
  last_error_code: string | null;
  provider_capability_downgrade_active: boolean | null;
  provider_sync_fence_generation: number | null;
};

function mapRow(row: DbRow): ProviderAccountRowV1 {
  if (row.provider_capability_downgrade_active === null || row.provider_sync_fence_generation === null) {
    throw new Error('PROVIDER_ACCOUNT_ROW_MALFORMED');
  }
  const fence = Number(row.provider_sync_fence_generation);
  if (!Number.isInteger(fence) || fence < 0) {
    throw new Error('PROVIDER_ACCOUNT_ROW_MALFORMED');
  }
  return {
    id: row.id,
    creatorEconomicIdentityId: row.creator_economic_identity_id,
    stripeAccountId: row.stripe_account_id,
    linkState: row.link_state as R8StripeLinkStateV1,
    createIdempotencyKey: row.create_idempotency_key,
    lastOnboardingSessionId: row.last_onboarding_session_id,
    lastProviderSnapshot: row.last_provider_snapshot,
    lastSyncedAt: row.last_synced_at,
    lastErrorCode: row.last_error_code,
    providerCapabilityDowngradeActive: row.provider_capability_downgrade_active,
    providerSyncFenceGeneration: fence,
  };
}

const SELECT_FIELDS =
  'id,creator_economic_identity_id,stripe_account_id,link_state,create_idempotency_key,last_onboarding_session_id,last_provider_snapshot,last_synced_at,last_error_code,provider_capability_downgrade_active,provider_sync_fence_generation';

export async function loadProviderAccountByEconomicIdentityV1(
  creatorEconomicIdentityId: string,
): Promise<ProviderAccountRowV1 | null> {
  const db = getSupabaseAdmin() as any;
  const { data, error } = await db
    .from('m55_r8_stripe_connected_accounts_v1')
    .select(SELECT_FIELDS)
    .eq('creator_economic_identity_id', creatorEconomicIdentityId)
    .maybeSingle();
  if (error) throw new Error('PROVIDER_ACCOUNT_UNAVAILABLE');
  if (!data) return null;
  return mapRow(data as DbRow);
}

export async function loadCreatorEconomicIdentityByStripeAccountIdV1(
  stripeAccountId: string,
): Promise<string | null> {
  const db = getSupabaseAdmin() as any;
  const { data, error } = await db
    .from('m55_r8_stripe_connected_accounts_v1')
    .select('creator_economic_identity_id')
    .eq('stripe_account_id', stripeAccountId)
    .maybeSingle();
  if (error) throw new Error('PROVIDER_ACCOUNT_UNAVAILABLE');
  if (!data?.creator_economic_identity_id) return null;
  return data.creator_economic_identity_id as string;
}

export type ProviderOnboardingEventRowV1 = {
  eventType: string;
  idempotencyKey: string;
  createdAt: string;
  payloadRedacted: Record<string, unknown>;
};

export async function loadRecentProviderOnboardingEventsV1(
  creatorEconomicIdentityId: string,
  limit: number,
): Promise<ProviderOnboardingEventRowV1[]> {
  const db = getSupabaseAdmin() as any;
  const { data, error } = await db
    .from('m55_r8_provider_onboarding_events_v1')
    .select('event_type,idempotency_key,created_at,payload_redacted')
    .eq('creator_economic_identity_id', creatorEconomicIdentityId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error('PROVIDER_EVENT_UNAVAILABLE');
  return (data ?? []).map(
    (row: {
      event_type: string;
      idempotency_key: string;
      created_at: string;
      payload_redacted: Record<string, unknown> | null;
    }) => ({
      eventType: row.event_type,
      idempotencyKey: row.idempotency_key,
      createdAt: row.created_at,
      payloadRedacted: row.payload_redacted ?? {},
    }),
  );
}

export async function loadProviderOnboardingEventsByTypesV1(input: {
  creatorEconomicIdentityId: string;
  eventTypes: string[];
  limit: number;
}): Promise<ProviderOnboardingEventRowV1[]> {
  const db = getSupabaseAdmin() as any;
  const { data, error } = await db
    .from('m55_r8_provider_onboarding_events_v1')
    .select('event_type,idempotency_key,created_at,payload_redacted')
    .eq('creator_economic_identity_id', input.creatorEconomicIdentityId)
    .in('event_type', input.eventTypes)
    .order('created_at', { ascending: false })
    .limit(input.limit);
  if (error) throw new Error('PROVIDER_EVENT_UNAVAILABLE');
  return (data ?? []).map(
    (row: {
      event_type: string;
      idempotency_key: string;
      created_at: string;
      payload_redacted: Record<string, unknown> | null;
    }) => ({
      eventType: row.event_type,
      idempotencyKey: row.idempotency_key,
      createdAt: row.created_at,
      payloadRedacted: row.payload_redacted ?? {},
    }),
  );
}

export async function findProviderOnboardingEventByIdempotencyKeyV1(
  idempotencyKey: string,
): Promise<ProviderOnboardingEventRowV1 | null> {
  const db = getSupabaseAdmin() as any;
  const { data, error } = await db
    .from('m55_r8_provider_onboarding_events_v1')
    .select('event_type,idempotency_key,created_at,payload_redacted')
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle();
  if (error) throw new Error('PROVIDER_EVENT_UNAVAILABLE');
  if (!data) return null;
  return {
    eventType: data.event_type as string,
    idempotencyKey: data.idempotency_key as string,
    createdAt: data.created_at as string,
    payloadRedacted: (data.payload_redacted as Record<string, unknown> | null) ?? {},
  };
}

export async function countRecentProviderSnapshotSyncEventsV1(input: {
  creatorEconomicIdentityId: string;
  sinceIso: string;
}): Promise<number> {
  const db = getSupabaseAdmin() as any;
  const { count, error } = await db
    .from('m55_r8_provider_onboarding_events_v1')
    .select('id', { count: 'exact', head: true })
    .eq('creator_economic_identity_id', input.creatorEconomicIdentityId)
    .eq('event_type', 'PROVIDER_SNAPSHOT_SYNCED')
    .gte('created_at', input.sinceIso);
  if (error) throw new Error('PROVIDER_EVENT_UNAVAILABLE');
  return count ?? 0;
}

export async function appendProviderOnboardingEventV1(input: {
  creatorEconomicIdentityId: string;
  eventType: string;
  idempotencyKey: string;
  payloadRedacted?: Record<string, unknown>;
}): Promise<'inserted' | 'duplicate'> {
  const db = getSupabaseAdmin() as any;
  const { error } = await db.from('m55_r8_provider_onboarding_events_v1').insert({
    creator_economic_identity_id: input.creatorEconomicIdentityId,
    event_type: input.eventType,
    idempotency_key: input.idempotencyKey,
    payload_redacted: input.payloadRedacted ?? {},
  });
  if (!error) return 'inserted';
  const code = String((error as { code?: string }).code ?? '');
  const message = String(error.message ?? '');
  if (code === '23505' || message.includes('duplicate')) return 'duplicate';
  throw new Error('PROVIDER_EVENT_APPEND_FAILED');
}

export async function ensureProviderAccountCreationRowV1(
  creatorEconomicIdentityId: string,
): Promise<ProviderAccountRowV1> {
  const db = getSupabaseAdmin() as any;
  const createIdempotencyKey = stableProviderCreateIdempotencyKeyV1(creatorEconomicIdentityId);
  const existing = await loadProviderAccountByEconomicIdentityV1(creatorEconomicIdentityId);
  if (existing) return existing;

  const now = new Date().toISOString();
  const { data, error } = await db
    .from('m55_r8_stripe_connected_accounts_v1')
    .insert({
      creator_economic_identity_id: creatorEconomicIdentityId,
      stripe_account_id: null,
      link_state: 'NOT_STARTED',
      create_idempotency_key: createIdempotencyKey,
      updated_at: now,
    })
    .select(SELECT_FIELDS)
    .single();

  if (error) {
    const raced = await loadProviderAccountByEconomicIdentityV1(creatorEconomicIdentityId);
    if (raced) return raced;
    throw new Error('PROVIDER_ACCOUNT_UNAVAILABLE');
  }
  if (!data) throw new Error('PROVIDER_ACCOUNT_UNAVAILABLE');
  return mapRow(data as DbRow);
}

export async function bindStripeAccountIdV1(input: {
  creatorEconomicIdentityId: string;
  stripeAccountId: string;
}): Promise<ProviderAccountRowV1> {
  const row = await loadProviderAccountByEconomicIdentityV1(input.creatorEconomicIdentityId);
  if (!row) throw new Error('PROVIDER_ACCOUNT_UNAVAILABLE');

  const decision = resolveStripeAccountBindingV1({
    existingStripeAccountId: row.stripeAccountId,
    incomingStripeAccountId: input.stripeAccountId,
  });
  if (!decision.ok) throw new Error(decision.error);
  if (decision.action === 'noop') return row;

  const db = getSupabaseAdmin() as any;
  const now = new Date().toISOString();
  const { data, error } = await db
    .from('m55_r8_stripe_connected_accounts_v1')
    .update({
      stripe_account_id: input.stripeAccountId,
      link_state: 'ACCOUNT_STUB',
      updated_at: now,
    })
    .eq('creator_economic_identity_id', input.creatorEconomicIdentityId)
    .is('stripe_account_id', null)
    .select(SELECT_FIELDS)
    .single();

  if (error || !data) {
    const current = await loadProviderAccountByEconomicIdentityV1(input.creatorEconomicIdentityId);
    if (current?.stripeAccountId === input.stripeAccountId) return current;
    if (current?.stripeAccountId && current.stripeAccountId !== input.stripeAccountId) {
      throw new Error('PROVIDER_ACCOUNT_BINDING_CONFLICT');
    }
    throw new Error('PROVIDER_ACCOUNT_UNAVAILABLE');
  }
  return mapRow(data as DbRow);
}

/** @deprecated use ensureProviderAccountCreationRowV1 + bindStripeAccountIdV1 */
export async function upsertProviderAccountStubV1(input: {
  creatorEconomicIdentityId: string;
  createIdempotencyKey: string;
  stripeAccountId: string;
}): Promise<ProviderAccountRowV1> {
  await ensureProviderAccountCreationRowV1(input.creatorEconomicIdentityId);
  return bindStripeAccountIdV1({
    creatorEconomicIdentityId: input.creatorEconomicIdentityId,
    stripeAccountId: input.stripeAccountId,
  });
}

export async function recordOnboardingLinkIssuedV1(input: {
  creatorEconomicIdentityId: string;
  sessionId: string;
}): Promise<void> {
  const db = getSupabaseAdmin() as any;
  const now = new Date().toISOString();
  const { error } = await db
    .from('m55_r8_stripe_connected_accounts_v1')
    .update({
      link_state: 'ONBOARDING_LINK_ISSUED',
      last_onboarding_session_id: input.sessionId,
      last_onboarding_url_issued_at: now,
      updated_at: now,
    })
    .eq('creator_economic_identity_id', input.creatorEconomicIdentityId);
  if (error) throw new Error('PROVIDER_ACCOUNT_UNAVAILABLE');
}

function providerSnapshotFingerprintV1(snapshot: R8ProviderAccountSnapshotV1): string {
  return JSON.stringify(snapshot);
}

export type ProviderSnapshotPersistOutcomeV1 = 'SYNCED' | 'NOOP_UNCHANGED';

export async function syncProviderSnapshotWithObservationV1(input: {
  creatorEconomicIdentityId: string;
  stripeAccountId: string;
  snapshot: R8ProviderAccountSnapshotV1;
  observationStartedAtUtc: string;
  observedAtUtc: string;
}): Promise<{ outcome: ProviderSnapshotPersistOutcomeV1; row: ProviderAccountRowV1 }> {
  const redacted = redactProviderSnapshotForStorage(input.snapshot);
  const linkState = deriveProviderLinkStateFromSnapshotSyncV1(redacted);

  const db = getSupabaseAdmin() as any;
  const current = await loadProviderAccountByEconomicIdentityV1(input.creatorEconomicIdentityId);
  if (!current?.stripeAccountId) throw new Error('PROVIDER_NOT_LINKED');
  if (current.stripeAccountId !== input.stripeAccountId) {
    throw new Error('PROVIDER_ACCOUNT_BINDING_CONFLICT');
  }

  const observationClass = classifyProviderObservationAgainstStoredV1({
    storedLastSyncedAt: current.lastSyncedAt,
    observationStartedAtUtc: input.observationStartedAtUtc,
    observationCompletedAtUtc: input.observedAtUtc,
    asOfUtc: new Date(),
  });
  if (observationClass === 'STALE_OBSERVATION') throw new Error('PROVIDER_OBSERVATION_STALE');
  if (observationClass === 'FUTURE_OBSERVATION') throw new Error('PROVIDER_OBSERVATION_FUTURE');
  if (observationClass === 'INVALID_OBSERVATION') throw new Error('PROVIDER_OBSERVATION_INVALID');

  const nextFingerprint = providerSnapshotFingerprintV1(redacted);
  const priorFingerprint = current.lastProviderSnapshot
    ? providerSnapshotFingerprintV1(current.lastProviderSnapshot)
    : null;
  if (
    priorFingerprint === nextFingerprint &&
    current.lastSyncedAt === input.observedAtUtc &&
    current.linkState === linkState
  ) {
    return { outcome: 'NOOP_UNCHANGED', row: current };
  }

  let updateQuery = db
    .from('m55_r8_stripe_connected_accounts_v1')
    .update({
      link_state: linkState,
      last_provider_snapshot: redacted,
      last_synced_at: input.observedAtUtc,
      last_error_code: null,
      updated_at: input.observedAtUtc,
    })
    .eq('creator_economic_identity_id', input.creatorEconomicIdentityId)
    .eq('stripe_account_id', input.stripeAccountId);
  if (current.lastSyncedAt) {
    updateQuery = updateQuery.eq('last_synced_at', current.lastSyncedAt);
  } else {
    updateQuery = updateQuery.is('last_synced_at', null);
  }

  const { data, error } = await updateQuery.select(SELECT_FIELDS).maybeSingle();
  if (error) throw new Error('PROVIDER_ACCOUNT_UNAVAILABLE');
  if (!data) {
    const refreshed = await loadProviderAccountByEconomicIdentityV1(input.creatorEconomicIdentityId);
    if (!refreshed) throw new Error('PROVIDER_ACCOUNT_UNAVAILABLE');
    const postConflictClass = classifyProviderObservationAgainstStoredV1({
      storedLastSyncedAt: refreshed.lastSyncedAt,
      observationStartedAtUtc: input.observationStartedAtUtc,
      observationCompletedAtUtc: input.observedAtUtc,
      asOfUtc: new Date(),
    });
    if (postConflictClass !== 'ACCEPT') {
      throw new Error(
        postConflictClass === 'STALE_OBSERVATION'
          ? 'PROVIDER_OBSERVATION_STALE'
          : postConflictClass === 'FUTURE_OBSERVATION'
            ? 'PROVIDER_OBSERVATION_FUTURE'
            : 'PROVIDER_OBSERVATION_INVALID',
      );
    }
    if (
      refreshed.lastSyncedAt === input.observedAtUtc &&
      providerSnapshotFingerprintV1(refreshed.lastProviderSnapshot ?? redacted) === nextFingerprint
    ) {
      return { outcome: 'SYNCED', row: refreshed };
    }
    throw new Error('PROVIDER_SNAPSHOT_SYNC_CONFLICT');
  }
  return { outcome: 'SYNCED', row: mapRow(data as DbRow) };
}

/** @deprecated Prefer syncProviderSnapshotWithObservationV1 */
export async function syncProviderSnapshotV1(input: {
  creatorEconomicIdentityId: string;
  stripeAccountId: string;
  snapshot: R8ProviderAccountSnapshotV1;
}): Promise<ProviderAccountRowV1> {
  const observedAtUtc = new Date().toISOString();
  const result = await syncProviderSnapshotWithObservationV1({
    ...input,
    observationStartedAtUtc: observedAtUtc,
    observedAtUtc,
  });
  return result.row;
}

export async function createOnboardingSessionV1(input: {
  creatorEconomicIdentityId: string;
  clientIdempotencyKey: string;
  returnPath: string;
  ttlMs?: number;
}): Promise<{ sessionId: string; reused: boolean }> {
  const db = getSupabaseAdmin() as any;
  const existing = await db
    .from('m55_r8_provider_onboarding_sessions_v1')
    .select('id,status,expires_at')
    .eq('creator_economic_identity_id', input.creatorEconomicIdentityId)
    .eq('client_idempotency_key', input.clientIdempotencyKey)
    .maybeSingle();

  const decision = decideOnboardingSessionCreateV1({
    existingStatus: (existing.data?.status as 'PENDING' | 'COMPLETED' | 'EXPIRED' | undefined) ?? null,
  });

  if (decision.action === 'reuse') {
    if (new Date(existing.data!.expires_at as string).getTime() < Date.now()) {
      await db
        .from('m55_r8_provider_onboarding_sessions_v1')
        .update({ status: 'EXPIRED' })
        .eq('id', existing.data!.id);
      throw new Error('ONBOARDING_SESSION_IDEMPOTENCY_EXHAUSTED');
    }
    return { sessionId: existing.data!.id as string, reused: true };
  }

  if (decision.action === 'reject') {
    throw new Error('ONBOARDING_SESSION_IDEMPOTENCY_EXHAUSTED');
  }

  const expiresAt = new Date(Date.now() + (input.ttlMs ?? 60 * 60 * 1000)).toISOString();
  const { data, error } = await db
    .from('m55_r8_provider_onboarding_sessions_v1')
    .insert({
      creator_economic_identity_id: input.creatorEconomicIdentityId,
      client_idempotency_key: input.clientIdempotencyKey,
      status: 'PENDING',
      return_path: input.returnPath,
      expires_at: expiresAt,
    })
    .select('id')
    .single();
  if (error || !data?.id) throw new Error('ONBOARDING_SESSION_UNAVAILABLE');
  return { sessionId: data.id as string, reused: false };
}

export async function verifyOnboardingSessionOwnedAndPendingV1(input: {
  creatorEconomicIdentityId: string;
  sessionId: string;
}): Promise<boolean> {
  const db = getSupabaseAdmin() as any;
  const { data, error } = await db
    .from('m55_r8_provider_onboarding_sessions_v1')
    .select('id,status,expires_at')
    .eq('id', input.sessionId)
    .eq('creator_economic_identity_id', input.creatorEconomicIdentityId)
    .maybeSingle();
  if (error || !data) return false;
  if (data.status !== 'PENDING') return false;
  if (new Date(data.expires_at as string).getTime() < Date.now()) {
    await db
      .from('m55_r8_provider_onboarding_sessions_v1')
      .update({ status: 'EXPIRED' })
      .eq('id', input.sessionId);
    return false;
  }
  return true;
}

export async function markOnboardingSessionCompletedV1(input: {
  creatorEconomicIdentityId: string;
  sessionId: string;
}): Promise<void> {
  const db = getSupabaseAdmin() as any;
  await db
    .from('m55_r8_provider_onboarding_sessions_v1')
    .update({ status: 'COMPLETED', completed_at: new Date().toISOString() })
    .eq('id', input.sessionId)
    .eq('creator_economic_identity_id', input.creatorEconomicIdentityId)
    .eq('status', 'PENDING');
}

export async function completeOnboardingSessionIfOwnedV1(input: {
  creatorEconomicIdentityId: string;
  sessionId: string;
}): Promise<boolean> {
  const ok = await verifyOnboardingSessionOwnedAndPendingV1(input);
  if (!ok) return false;
  await markOnboardingSessionCompletedV1(input);
  return true;
}

const UUID_V1 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertUuidV1(value: unknown, label: string): string {
  const s = typeof value === 'string' ? value : '';
  if (!UUID_V1.test(s)) throw new Error(`PROVIDER_SYNC_${label}_MALFORMED`);
  return s;
}

function assertPositiveInt(value: unknown, label: string): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`PROVIDER_SYNC_${label}_MALFORMED`);
  return n;
}

function parseProviderSyncReserveResultV1(payload: unknown): ProviderSyncReserveResultV1 {
  if (payload == null || typeof payload !== 'object') throw new Error('PROVIDER_SYNC_RESERVE_MALFORMED');
  const body = payload as Record<string, unknown>;
  const result = body.result;
  if (result === 'DUPLICATE_COMPLETED') {
    return {
      result: 'DUPLICATE_COMPLETED',
      operationId: assertUuidV1(body.operationId, 'OPERATION_ID'),
      outcome: parseProviderSyncCompletedOutcomeV1(body.outcome),
    };
  }
  if (result === 'RATE_LIMITED') return { result: 'RATE_LIMITED' };
  if (result === 'CONFLICT_PENDING') {
    return { result: 'CONFLICT_PENDING', operationId: assertUuidV1(body.operationId, 'OPERATION_ID') };
  }
  if (result === 'DUPLICATE_PENDING') {
    const leaseExpiresAt = typeof body.leaseExpiresAt === 'string' ? body.leaseExpiresAt : '';
    if (!leaseExpiresAt || Number.isNaN(Date.parse(leaseExpiresAt))) {
      throw new Error('PROVIDER_SYNC_LEASE_MALFORMED');
    }
    return {
      result: 'DUPLICATE_PENDING',
      operationId: assertUuidV1(body.operationId, 'OPERATION_ID'),
      operationGeneration: assertPositiveInt(body.operationGeneration, 'GENERATION'),
      leaseExpiresAt,
    };
  }
  if (result === 'RESERVED') {
    const leaseExpiresAt = typeof body.leaseExpiresAt === 'string' ? body.leaseExpiresAt : '';
    if (!leaseExpiresAt || Number.isNaN(Date.parse(leaseExpiresAt))) {
      throw new Error('PROVIDER_SYNC_LEASE_MALFORMED');
    }
    return {
      result: 'RESERVED',
      operationId: assertUuidV1(body.operationId, 'OPERATION_ID'),
      operationGeneration: assertPositiveInt(body.operationGeneration, 'GENERATION'),
      leaseExpiresAt,
    };
  }
  throw new Error('PROVIDER_SYNC_RESERVE_MALFORMED');
}

export async function reserveProviderSnapshotSyncV1(input: {
  creatorEconomicIdentityId: string;
  stripeAccountId: string;
  operationKind: ProviderSyncOperationKindV1;
  idempotencyKey: string;
  bypassIdentityRateLimit?: boolean;
}): Promise<ProviderSyncReserveResultV1> {
  const db = getSupabaseAdmin() as any;
  const { data, error } = await db.rpc('m55_r8_provider_sync_reserve_v1', {
    p_creator_economic_identity_id: input.creatorEconomicIdentityId,
    p_stripe_account_id: input.stripeAccountId,
    p_operation_kind: input.operationKind,
    p_idempotency_key: input.idempotencyKey,
    p_bypass_identity_rate_limit: input.bypassIdentityRateLimit ?? false,
  });
  if (error) {
    const message = String(error.message ?? '');
    if (message.includes('PROVIDER_ACCOUNT_BINDING_CONFLICT')) {
      throw new Error('PROVIDER_ACCOUNT_BINDING_CONFLICT');
    }
    throw new Error('PROVIDER_SYNC_RESERVE_FAILED');
  }
  return parseProviderSyncReserveResultV1(data);
}

export async function loadProviderSnapshotSyncOperationV1(
  operationId: string,
): Promise<{
  id: string;
  status: string;
  outcome: string | null;
  operationGeneration: number;
  creatorEconomicIdentityId: string;
  stripeAccountId: string;
  observationCompletedAt: string | null;
} | null> {
  const db = getSupabaseAdmin() as any;
  const { data, error } = await db
    .from('m55_r8_provider_snapshot_sync_operations_v1')
    .select(
      'id, status, outcome, operation_generation, creator_economic_identity_id, stripe_account_id, observation_completed_at',
    )
    .eq('id', operationId)
    .maybeSingle();
  if (error || !data) return null;
  const generation = assertPositiveInt(data.operation_generation, 'GENERATION');
  if (typeof data.id !== 'string' || typeof data.status !== 'string') return null;
  if (typeof data.creator_economic_identity_id !== 'string') return null;
  if (typeof data.stripe_account_id !== 'string' || data.stripe_account_id.length === 0) return null;
  const observationCompletedAt =
    data.observation_completed_at === null || typeof data.observation_completed_at === 'string'
      ? data.observation_completed_at
      : null;
  if (data.observation_completed_at != null && observationCompletedAt === null) return null;
  const outcome = data.outcome === null || typeof data.outcome === 'string' ? data.outcome : null;
  return {
    id: data.id,
    status: data.status,
    outcome,
    operationGeneration: generation,
    creatorEconomicIdentityId: data.creator_economic_identity_id,
    stripeAccountId: data.stripe_account_id,
    observationCompletedAt,
  };
}

export async function tryReclaimProviderSyncAfterLostFinalizeAckV1(input: {
  operationId: string;
  operationGeneration: number;
  creatorEconomicIdentityId: string;
  stripeAccountId: string;
  canonicalSnapshot: R8ProviderAccountSnapshotV1;
  linkState: R8StripeLinkStateV1;
  observationCompletedAtUtc: string;
}): Promise<{ ok: true; outcome: 'SYNCED' | 'NOOP_UNCHANGED'; row: ProviderAccountRowV1 } | { ok: false }> {
  let durable;
  try {
    durable = await loadProviderSnapshotSyncOperationV1(input.operationId);
  } catch {
    return { ok: false };
  }
  if (!durable) return { ok: false };
  let account: ProviderAccountRowV1 | null;
  try {
    account = await loadProviderAccountByEconomicIdentityV1(input.creatorEconomicIdentityId);
  } catch {
    return { ok: false };
  }
  const proved = proveLostFinalizeAckMatchesCurrentAccountV1({
    reserveOperationId: input.operationId,
    reserveOperationGeneration: input.operationGeneration,
    creatorEconomicIdentityId: input.creatorEconomicIdentityId,
    stripeAccountId: input.stripeAccountId,
    linkState: input.linkState,
    observationCompletedAtUtc: input.observationCompletedAtUtc,
    canonicalSnapshot: redactProviderSnapshotForStorage(input.canonicalSnapshot),
    durableOperation: durable
      ? {
          id: durable.id,
          status: durable.status,
          outcome: durable.outcome,
          operation_generation: durable.operationGeneration,
          stripeAccountId: durable.stripeAccountId,
          creatorEconomicIdentityId: durable.creatorEconomicIdentityId,
          observationCompletedAt: durable.observationCompletedAt,
        }
      : null,
    account: account
      ? {
          creatorEconomicIdentityId: account.creatorEconomicIdentityId,
          stripeAccountId: account.stripeAccountId,
          linkState: account.linkState,
          lastSyncedAt: account.lastSyncedAt,
          providerSyncFenceGeneration: account.providerSyncFenceGeneration,
          lastProviderSnapshot: account.lastProviderSnapshot,
        }
      : null,
  });
  if (!proved.ok || !account) return { ok: false };
  return { ok: true, outcome: proved.outcome, row: account };
}

export async function finalizeProviderSnapshotSyncV1(input: {
  operationId: string;
  operationGeneration: number;
  linkState: R8StripeLinkStateV1;
  snapshot: R8ProviderAccountSnapshotV1;
  observationStartedAtUtc: string;
  observationCompletedAtUtc: string;
}): Promise<ProviderSyncFinalizeResultV1> {
  const db = getSupabaseAdmin() as any;
  const redacted = redactProviderSnapshotForStorage(input.snapshot);
  const { data, error } = await db.rpc('m55_r8_provider_sync_finalize_v1', {
    p_operation_id: input.operationId,
    p_operation_generation: input.operationGeneration,
    p_link_state: input.linkState,
    p_snapshot: redacted,
    p_observation_started_at: input.observationStartedAtUtc,
    p_observation_completed_at: input.observationCompletedAtUtc,
  });
  if (error) {
    const message = String(error.message ?? '');
    if (message.includes('PROVIDER_OBSERVATION_')) throw new Error(message.split('\n')[0] ?? 'PROVIDER_SYNC_FAILED');
    if (message.includes('PROVIDER_SYNC_FENCE_MISMATCH') || message.includes('PROVIDER_SYNC_OPERATION_STALE')) {
      throw new Error('PROVIDER_SYNC_FAILED');
    }
    throw new Error('PROVIDER_SYNC_FINALIZE_FAILED');
  }
  if (data == null || typeof data !== 'object') throw new Error('PROVIDER_SYNC_FINALIZE_FAILED');
  const body = data as Record<string, unknown>;
  if (body.result !== 'COMPLETED') throw new Error('PROVIDER_SYNC_FINALIZE_FAILED');
  return {
    result: 'COMPLETED',
    outcome: parseProviderSyncCompletedOutcomeV1(body.outcome),
  };
}

export async function failProviderSnapshotSyncV1(input: {
  operationId: string;
  operationGeneration: number;
  errorCode: string;
}): Promise<void> {
  const db = getSupabaseAdmin() as any;
  const { error } = await db.rpc('m55_r8_provider_sync_fail_v1', {
    p_operation_id: input.operationId,
    p_operation_generation: input.operationGeneration,
    p_error_code: input.errorCode,
  });
  if (error) throw new Error('PROVIDER_SYNC_FAIL_MARK_FAILED');
}

export type ProviderWebhookPersistResultV1 = {
  result: 'PERSISTED';
  receiptDuplicate: boolean;
  downgradeDuplicate: boolean;
  downgradeSuperseded: boolean;
};

function parseProviderWebhookPersistResultV1(payload: unknown): ProviderWebhookPersistResultV1 {
  if (payload == null || typeof payload !== 'object') throw new Error('PROVIDER_WEBHOOK_PERSIST_MALFORMED');
  const body = payload as Record<string, unknown>;
  if (body.result !== 'PERSISTED') throw new Error('PROVIDER_WEBHOOK_PERSIST_MALFORMED');
  const flags = parseProviderWebhookPersistFlagsV1(body);
  return {
    result: 'PERSISTED',
    receiptDuplicate: flags.receiptDuplicate,
    downgradeDuplicate: flags.downgradeDuplicate,
    downgradeSuperseded: flags.downgradeSuperseded,
  };
}

export async function persistProviderConnectWebhookV1(input: {
  creatorEconomicIdentityId: string;
  stripeAccountId: string;
  receiptIdempotencyKey: string;
  receiptPayload: Record<string, unknown>;
  recordDowngrade: boolean;
  downgradeIdempotencyKey: string;
  downgradeObservedAtUtc: string;
  eventType: string;
  stripeEventId: string | null;
  eventCreatedAtUtc: string | null;
}): Promise<ProviderWebhookPersistResultV1> {
  const db = getSupabaseAdmin() as any;
  const { data, error } = await db.rpc('m55_r8_provider_webhook_persist_v1', {
    p_creator_economic_identity_id: input.creatorEconomicIdentityId,
    p_stripe_account_id: input.stripeAccountId,
    p_receipt_idempotency_key: input.receiptIdempotencyKey,
    p_receipt_payload: input.receiptPayload,
    p_record_downgrade: input.recordDowngrade,
    p_downgrade_idempotency_key: input.downgradeIdempotencyKey,
    p_downgrade_observed_at: input.downgradeObservedAtUtc,
    p_event_type: input.eventType,
    p_stripe_event_id: input.stripeEventId,
    p_event_created_at: input.eventCreatedAtUtc,
  });
  if (error) {
    const message = String(error.message ?? '');
    if (message.includes('PROVIDER_ACCOUNT_BINDING_CONFLICT')) {
      throw new Error('PROVIDER_ACCOUNT_BINDING_CONFLICT');
    }
    throw new Error('PROVIDER_WEBHOOK_PERSIST_FAILED');
  }
  return parseProviderWebhookPersistResultV1(data);
}

import 'server-only';
import { clerkClient } from '@clerk/nextjs/server';
import {
  isCreatorReferralCapabilityPermittedV1,
  resolveCreatorContextFromSession,
  type ResolvedCreatorContext,
} from '../creatorDashboard/creatorContext';
import { buildPublicReadinessSnapshotV1 } from './readinessModel';
import { loadTaxProfileV1, upsertTaxProfileV1 } from './taxProfileRepository';
import {
  appendProviderOnboardingEventV1,
  bindStripeAccountIdV1,
  createOnboardingSessionV1,
  ensureProviderAccountCreationRowV1,
  failProviderSnapshotSyncV1,
  finalizeProviderSnapshotSyncV1,
  tryReclaimProviderSyncAfterLostFinalizeAckV1,
  loadProviderAccountByEconomicIdentityV1,
  markOnboardingSessionCompletedV1,
  recordOnboardingLinkIssuedV1,
  reserveProviderSnapshotSyncV1,
  type ProviderSyncOperationKindV1,
  verifyOnboardingSessionOwnedAndPendingV1,
} from './providerAccountRepository';
import { isProviderCapabilityDowngradeActiveFromDbV1 } from './providerDowngradePersistence';
import {
  deriveProviderLinkStateFromSnapshotSyncV1,
  isProviderSnapshotWellFormedV1,
} from './providerPayoutReadinessPredicate';
import { isR8AProviderPlaneEditableV1 } from './providerEligibility';
import { stableProviderCreateIdempotencyKeyV1 } from './providerAccountBindingLogic';
import {
  assertSafeRedirectUrl,
  buildCreatorPortalProviderRefreshUrl,
  buildCreatorPortalProviderReturnUrl,
  resolveCreatorProviderPublicOrigin,
  resolveStripeConnectAdapter,
  type StripeConnectAdapter,
} from './stripeConnectAdapter';
import { evaluateR8ProviderCommercialOpsGateV1 } from '../creatorDashboard/r8CreatorCommercialContractRuntime';
import { parseClientIdempotencyKey, type R8PublicReadinessSnapshotV1, type R8TaxProfileInputV1 } from './contract';
import {
  isTaxProfileEligibleForProviderPayoutReadinessV1,
  isTaxProfileRecordWellFormedV1,
} from './providerPayoutReadinessPredicate';
import { assertIsolatedSupabaseMutationPermittedLiveV1 } from './r8IsolatedSupabaseAlignment';

async function requireIsolatedProviderMutationPermitV1(): Promise<
  { ok: true } | { ok: false; error: 'ISOLATED_RUNTIME_NOT_VERIFIED' }
> {
  const mutationPermit = await assertIsolatedSupabaseMutationPermittedLiveV1();
  if (!mutationPermit.ok) {
    return { ok: false, error: 'ISOLATED_RUNTIME_NOT_VERIFIED' };
  }
  return { ok: true };
}

export type ProviderStatusBundleV1 = {
  readiness: R8PublicReadinessSnapshotV1;
  taxProfile: Awaited<ReturnType<typeof loadTaxProfileV1>>;
  onboardingUrl: string | null;
  adapterMode: StripeConnectAdapter['mode'];
  providerSync?: {
    lastAttempt?: 'NONE' | 'SYNCED' | 'NOOP_UNCHANGED' | 'FAILED' | 'SKIPPED_NO_PERMIT' | 'LEGACY_REFRESH_REJECTED';
    retryable?: boolean;
  };
};

export type ProviderSnapshotSyncErrorV1 =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'CREATOR_PROFILE_REQUIRED'
  | 'INVALID_INPUT'
  | 'ORIGIN_FORBIDDEN'
  | 'RATE_LIMITED'
  | 'PROVIDER_NOT_LINKED'
  | 'ISOLATED_RUNTIME_NOT_VERIFIED'
  | 'PROVIDER_SYNC_FAILED'
  | 'PROVIDER_ACCOUNT_BINDING_CONFLICT'
  | 'PORTAL_UNAVAILABLE'
  | 'PROVIDER_SURFACE_INACTIVE'
  | 'COMMERCIAL_AUTHORITY_INCONSISTENT';

export type CreatorProviderCommercialSurfaceErrorV1 =
  | 'PROVIDER_SURFACE_INACTIVE'
  | 'COMMERCIAL_AUTHORITY_INCONSISTENT';

function rejectCreatorProviderCommercialSurfaceV1():
  | { ok: true }
  | { ok: false; error: CreatorProviderCommercialSurfaceErrorV1 } {
  return evaluateR8ProviderCommercialOpsGateV1();
}

export type ProviderSnapshotSyncResultV1 =
  | {
      ok: true;
      outcome: 'SYNCED' | 'NOOP_UNCHANGED';
      readiness: R8PublicReadinessSnapshotV1;
      taxProfile: Awaited<ReturnType<typeof loadTaxProfileV1>>;
      adapterMode: StripeConnectAdapter['mode'];
    }
  | { ok: false; error: ProviderSnapshotSyncErrorV1; retryable?: boolean };

function assertCreatorMutationOriginV1(requestOrigin: string | null | undefined): boolean {
  if (!requestOrigin?.trim()) return false;
  try {
    const allowed = new URL(resolveCreatorProviderPublicOrigin());
    const actual = new URL(requestOrigin);
    return actual.origin === allowed.origin;
  } catch {
    return false;
  }
}

async function resolveProviderDowngradeActiveV1(
  creatorEconomicIdentityId: string,
  snapshot: import('./contract').R8ProviderAccountSnapshotV1 | null,
): Promise<boolean> {
  return isProviderCapabilityDowngradeActiveFromDbV1({
    creatorEconomicIdentityId,
    storedSnapshot: snapshot,
  });
}

export async function attemptProviderSnapshotSyncV1(input: {
  creatorEconomicIdentityId: string;
  stripeAccountId: string;
  syncIdempotencyKey: string;
  operationKind: ProviderSyncOperationKindV1;
  bypassIdentityRateLimit?: boolean;
  adapter?: StripeConnectAdapter;
}): Promise<
  | {
      ok: true;
      outcome: 'SYNCED' | 'NOOP_UNCHANGED';
      row: Awaited<ReturnType<typeof loadProviderAccountByEconomicIdentityV1>>;
      duplicateCompleted?: boolean;
    }
  | { ok: false; error: string; retryable?: boolean }
> {
  const adapter = input.adapter ?? resolveStripeConnectAdapter();
  const mutationPermit = await requireIsolatedProviderMutationPermitV1();
  if (!mutationPermit.ok) {
    return { ok: false, error: 'ISOLATED_RUNTIME_NOT_VERIFIED', retryable: true };
  }

  let reserve;
  try {
    reserve = await reserveProviderSnapshotSyncV1({
      creatorEconomicIdentityId: input.creatorEconomicIdentityId,
      stripeAccountId: input.stripeAccountId,
      operationKind: input.operationKind,
      idempotencyKey: input.syncIdempotencyKey,
      bypassIdentityRateLimit: input.bypassIdentityRateLimit,
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (message === 'PROVIDER_ACCOUNT_BINDING_CONFLICT') {
      return { ok: false, error: 'PROVIDER_ACCOUNT_BINDING_CONFLICT', retryable: false };
    }
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }

  if (reserve.result === 'DUPLICATE_COMPLETED') {
    const row = await loadProviderAccountByEconomicIdentityV1(input.creatorEconomicIdentityId);
    if (!row?.stripeAccountId) {
      return { ok: false, error: 'PROVIDER_NOT_LINKED', retryable: false };
    }
    return { ok: true, outcome: reserve.outcome, row, duplicateCompleted: true };
  }
  if (reserve.result === 'RATE_LIMITED') {
    return { ok: false, error: 'RATE_LIMITED', retryable: true };
  }
  if (reserve.result === 'CONFLICT_PENDING' || reserve.result === 'DUPLICATE_PENDING') {
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }

  const observationStartedAtUtc = new Date().toISOString();
  let snapshot;
  try {
    snapshot = await adapter.retrieveAccountSnapshot(input.stripeAccountId);
  } catch {
    try {
      await failProviderSnapshotSyncV1({
        operationId: reserve.operationId,
        operationGeneration: reserve.operationGeneration,
        errorCode: 'RETRIEVE_FAILED',
      });
    } catch {
      /* fail-closed mark best-effort */
    }
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }
  if (!isProviderSnapshotWellFormedV1(snapshot)) {
    try {
      await failProviderSnapshotSyncV1({
        operationId: reserve.operationId,
        operationGeneration: reserve.operationGeneration,
        errorCode: 'MALFORMED_SNAPSHOT',
      });
    } catch {
      /* fail-closed mark best-effort */
    }
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: false };
  }

  const observedAtUtc = new Date().toISOString();
  const linkState = deriveProviderLinkStateFromSnapshotSyncV1(snapshot);
  let finalized;
  try {
    finalized = await finalizeProviderSnapshotSyncV1({
      operationId: reserve.operationId,
      operationGeneration: reserve.operationGeneration,
      linkState,
      snapshot,
      observationStartedAtUtc,
      observationCompletedAtUtc: observedAtUtc,
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    const reclaimed = await tryReclaimProviderSyncAfterLostFinalizeAckV1({
      operationId: reserve.operationId,
      operationGeneration: reserve.operationGeneration,
      creatorEconomicIdentityId: input.creatorEconomicIdentityId,
      stripeAccountId: input.stripeAccountId,
      canonicalSnapshot: snapshot,
      linkState,
      observationCompletedAtUtc: observedAtUtc,
    });
    if (reclaimed.ok) {
      return { ok: true, outcome: reclaimed.outcome, row: reclaimed.row };
    }
    try {
      await failProviderSnapshotSyncV1({
        operationId: reserve.operationId,
        operationGeneration: reserve.operationGeneration,
        errorCode: message.slice(0, 64) || 'FINALIZE_FAILED',
      });
    } catch {
      /* fail-closed mark best-effort */
    }
    if (message === 'PROVIDER_ACCOUNT_BINDING_CONFLICT') {
      return { ok: false, error: 'PROVIDER_ACCOUNT_BINDING_CONFLICT', retryable: false };
    }
    if (message.startsWith('PROVIDER_OBSERVATION_') || message === 'PROVIDER_CAPABILITY_DOWNGRADE_FENCED') {
      return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: false };
    }
    if (
      message === 'PROVIDER_SYNC_FINALIZE_FAILED' ||
      message === 'PROVIDER_SYNC_OUTCOME_MALFORMED' ||
      message === 'PROVIDER_LINK_STATE_MISMATCH'
    ) {
      return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
    }
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }

  const row = await loadProviderAccountByEconomicIdentityV1(input.creatorEconomicIdentityId);
  if (!row) return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  return { ok: true, outcome: finalized.outcome, row };
}

export async function syncCreatorProviderSnapshotForSessionV1(input: {
  idempotencyKey: string;
  requestOrigin?: string | null;
  adapter?: StripeConnectAdapter;
}): Promise<ProviderSnapshotSyncResultV1> {
  const ctx = await resolveCreatorContextFromSession();
  if (!ctx.ok) {
    const error: ProviderSnapshotSyncErrorV1 =
      ctx.error === 'UNAUTHORIZED' ? 'UNAUTHORIZED' : 'CREATOR_PROFILE_REQUIRED';
    return { ok: false, error };
  }
  if (ctx.profileStatus !== 'ACTIVE') {
    return { ok: false, error: 'FORBIDDEN' };
  }
  if (!assertCreatorMutationOriginV1(input.requestOrigin ?? null)) {
    return { ok: false, error: 'ORIGIN_FORBIDDEN', retryable: false };
  }

  const surfaceGate = rejectCreatorProviderCommercialSurfaceV1();
  if (!surfaceGate.ok) {
    return { ok: false, error: surfaceGate.error, retryable: false };
  }

  const clientKey = parseClientIdempotencyKey(input.idempotencyKey);
  if (!clientKey) return { ok: false, error: 'INVALID_INPUT' };

  const providerRow = await loadProviderAccountByEconomicIdentityV1(ctx.creatorEconomicIdentityId);
  if (!providerRow?.stripeAccountId) {
    return { ok: false, error: 'PROVIDER_NOT_LINKED', retryable: false };
  }

  const sync = await attemptProviderSnapshotSyncV1({
    creatorEconomicIdentityId: ctx.creatorEconomicIdentityId,
    stripeAccountId: providerRow.stripeAccountId,
    syncIdempotencyKey: `creator:${clientKey}`,
    operationKind: 'CREATOR_POST',
    adapter: input.adapter,
  });
  if (!sync.ok) {
    const error = sync.error as ProviderSnapshotSyncErrorV1;
    return { ok: false, error, retryable: sync.retryable };
  }

  const taxProfile = await loadTaxProfileV1(ctx.creatorEconomicIdentityId);
  const taxProfileReady = isTaxProfileRecordWellFormedV1(taxProfile);
  const complianceHold = await complianceBlocksReferral(ctx);
  const providerDowngradeActive = await resolveProviderDowngradeActiveV1(
    ctx.creatorEconomicIdentityId,
    sync.row?.lastProviderSnapshot ?? null,
  );
  const readiness = buildPublicReadinessSnapshotV1({
    profileStatus: ctx.profileStatus,
    r7ReferralIssueEligible: ctx.r7ReferralIssueEligible,
    complianceBlocksReferral: complianceHold,
    taxProfileReady,
    taxProfile,
    linkState: sync.row?.linkState ?? 'NOT_STARTED',
    providerSnapshot: sync.row?.lastProviderSnapshot ?? null,
    stripeAccountId: sync.row?.stripeAccountId ?? null,
    providerLastSyncedAt: sync.row?.lastSyncedAt ?? null,
    providerDowngradeActive,
    v1JapanBlocked: false,
  });

  const adapter = input.adapter ?? resolveStripeConnectAdapter();
  return {
    ok: true,
    outcome: sync.outcome,
    readiness,
    taxProfile,
    adapterMode: adapter.mode,
  };
}

export async function attemptProviderSnapshotSyncForWebhookV1(input: {
  creatorEconomicIdentityId: string;
  stripeAccountId: string;
  stripeEventId: string;
  adapter?: StripeConnectAdapter;
}): Promise<
  | { ok: true; outcome: 'SYNCED' | 'NOOP_UNCHANGED'; duplicateCompleted?: boolean }
  | { ok: false; retryable: boolean; reason: 'SYNC_FAILED' | 'SNAPSHOT_UNPROVEN' | 'NOT_VERIFIED' | 'NOT_LINKED' }
> {
  const syncKey = `webhook:${input.stripeEventId}`;
  const sync = await attemptProviderSnapshotSyncV1({
    creatorEconomicIdentityId: input.creatorEconomicIdentityId,
    stripeAccountId: input.stripeAccountId,
    syncIdempotencyKey: syncKey,
    operationKind: 'WEBHOOK',
    adapter: input.adapter,
  });
  if (!sync.ok) {
    return {
      ok: false,
      retryable: sync.retryable ?? true,
      reason:
        sync.error === 'ISOLATED_RUNTIME_NOT_VERIFIED'
          ? 'NOT_VERIFIED'
          : sync.error === 'PROVIDER_NOT_LINKED'
            ? 'NOT_LINKED'
            : sync.retryable === false
              ? 'SNAPSHOT_UNPROVEN'
              : 'SYNC_FAILED',
    };
  }
  return { ok: true, outcome: sync.outcome, duplicateCompleted: sync.duplicateCompleted };
}

async function resolveCreatorContactEmail(clerkUserId: string): Promise<string | null> {
  try {
    const user = await (await clerkClient()).users.getUser(clerkUserId);
    const primary = user.emailAddresses.find((entry) => entry.id === user.primaryEmailAddressId);
    return primary?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? null;
  } catch {
    return null;
  }
}

function mapProviderAdapterError(cause: unknown): string {
  const message = cause instanceof Error ? cause.message : '';
  if (message === 'PROVIDER_ADAPTER_DISABLED' || message === 'LIVE_STRIPE_CONNECT_BLOCKED_R8_A') {
    return 'PROVIDER_ADAPTER_DISABLED';
  }
  if (message === 'CREATOR_CONTACT_EMAIL_REQUIRED') {
    return 'CREATOR_CONTACT_EMAIL_REQUIRED';
  }
  if (message === 'CORPORATION_STRIPE_NOT_SUPPORTED_V1') {
    return 'CORPORATION_STRIPE_NOT_SUPPORTED_V1';
  }
  if (message === 'PROVIDER_ACCOUNT_BINDING_CONFLICT') {
    return 'PROVIDER_ACCOUNT_BINDING_CONFLICT';
  }
  return 'PROVIDER_ONBOARDING_UNAVAILABLE';
}

async function complianceBlocksReferral(ctx: Extract<ResolvedCreatorContext, { ok: true }>): Promise<boolean> {
  if (ctx.profileStatus !== 'ACTIVE') return false;
  try {
    const permitted = await isCreatorReferralCapabilityPermittedV1(
      ctx.creatorEconomicIdentityId,
      ctx.profileStatus,
    );
    return !permitted;
  } catch {
    throw new Error('PROVIDER_STATUS_UNAVAILABLE');
  }
}

export async function buildProviderStatusBundleV1(options?: {
  refreshProvider?: boolean;
  returnSessionId?: string | null;
  adapter?: StripeConnectAdapter;
}): Promise<
  | {
      ok: false;
      error:
        | 'UNAUTHORIZED'
        | 'CREATOR_PROFILE_REQUIRED'
        | 'PORTAL_UNAVAILABLE'
        | CreatorProviderCommercialSurfaceErrorV1;
    }
  | { ok: true; bundle: ProviderStatusBundleV1 }
> {
  const ctx = await resolveCreatorContextFromSession();
  if (!ctx.ok) return ctx;

  const surfaceGate = rejectCreatorProviderCommercialSurfaceV1();
  if (!surfaceGate.ok) {
    return { ok: false, error: surfaceGate.error };
  }

  const adapter = options?.adapter ?? resolveStripeConnectAdapter();
  const taxProfile = await loadTaxProfileV1(ctx.creatorEconomicIdentityId);
  const taxProfileReady = isTaxProfileRecordWellFormedV1(taxProfile);
  let providerRow = await loadProviderAccountByEconomicIdentityV1(ctx.creatorEconomicIdentityId);

  const sessionId = options?.returnSessionId?.trim() || null;
  let providerSync: ProviderStatusBundleV1['providerSync'] = { lastAttempt: 'NONE' };

  if (options?.refreshProvider === true && !sessionId) {
    providerSync = { lastAttempt: 'LEGACY_REFRESH_REJECTED', retryable: false };
  }

  const sessionPending =
    sessionId != null && sessionId.length > 0
      ? await verifyOnboardingSessionOwnedAndPendingV1({
          creatorEconomicIdentityId: ctx.creatorEconomicIdentityId,
          sessionId,
        })
      : false;

  if (sessionPending && providerRow?.stripeAccountId && sessionId) {
    const sync = await attemptProviderSnapshotSyncV1({
      creatorEconomicIdentityId: ctx.creatorEconomicIdentityId,
      stripeAccountId: providerRow.stripeAccountId,
      syncIdempotencyKey: `session:${sessionId}`,
      operationKind: 'SESSION_RETURN',
      adapter,
    });
    if (sync.ok) {
      providerRow = sync.row;
      providerSync = { lastAttempt: sync.outcome };
      await markOnboardingSessionCompletedV1({
        creatorEconomicIdentityId: ctx.creatorEconomicIdentityId,
        sessionId,
      });
    } else if (sync.error === 'ISOLATED_RUNTIME_NOT_VERIFIED') {
      providerSync = { lastAttempt: 'SKIPPED_NO_PERMIT', retryable: true };
    } else {
      providerSync = { lastAttempt: 'FAILED', retryable: sync.retryable };
    }
  }

  const complianceHold = await complianceBlocksReferral(ctx);
  const providerDowngradeActive = await resolveProviderDowngradeActiveV1(
    ctx.creatorEconomicIdentityId,
    providerRow?.lastProviderSnapshot ?? null,
  );
  const readiness = buildPublicReadinessSnapshotV1({
    profileStatus: ctx.profileStatus,
    r7ReferralIssueEligible: ctx.r7ReferralIssueEligible,
    complianceBlocksReferral: complianceHold,
    taxProfileReady,
    taxProfile,
    linkState: providerRow?.linkState ?? 'NOT_STARTED',
    providerSnapshot: providerRow?.lastProviderSnapshot ?? null,
    stripeAccountId: providerRow?.stripeAccountId ?? null,
    providerLastSyncedAt: providerRow?.lastSyncedAt ?? null,
    providerDowngradeActive,
    v1JapanBlocked: false,
  });

  return {
    ok: true,
    bundle: {
      readiness,
      taxProfile,
      onboardingUrl: null,
      adapterMode: adapter.mode,
      providerSync,
    },
  };
}

export async function saveCreatorTaxProfileForSessionV1(
  input: R8TaxProfileInputV1,
): Promise<
  | {
      ok: false;
      error:
        | 'UNAUTHORIZED'
        | 'CREATOR_PROFILE_REQUIRED'
        | 'FORBIDDEN'
        | 'TAX_PROFILE_INVALID'
        | 'TAX_PROFILE_UNAVAILABLE'
        | 'ISOLATED_RUNTIME_NOT_VERIFIED'
        | CreatorProviderCommercialSurfaceErrorV1;
    }
  | { ok: true; taxProfile: Awaited<ReturnType<typeof upsertTaxProfileV1>> }
> {
  const ctx = await resolveCreatorContextFromSession();
  if (!ctx.ok) {
    return { ok: false, error: ctx.error === 'PORTAL_UNAVAILABLE' ? 'TAX_PROFILE_UNAVAILABLE' : ctx.error };
  }
  if (!isR8AProviderPlaneEditableV1(ctx.profileStatus)) {
    return { ok: false, error: 'FORBIDDEN' };
  }

  const surfaceGate = rejectCreatorProviderCommercialSurfaceV1();
  if (!surfaceGate.ok) {
    return { ok: false, error: surfaceGate.error };
  }
  const mutationPermit = await requireIsolatedProviderMutationPermitV1();
  if (!mutationPermit.ok) {
    return { ok: false, error: 'ISOLATED_RUNTIME_NOT_VERIFIED' };
  }
  try {
    const taxProfile = await upsertTaxProfileV1(ctx.creatorEconomicIdentityId, input);
    return { ok: true, taxProfile };
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (message === 'TAX_PROFILE_INVALID' || message === 'V1_ELIGIBILITY_BLOCKED') {
      return { ok: false, error: 'TAX_PROFILE_INVALID' };
    }
    return { ok: false, error: 'TAX_PROFILE_UNAVAILABLE' };
  }
}

export async function startCreatorProviderOnboardingV1(body: {
  action: 'START' | 'RESUME';
  idempotencyKey: string;
  adapter?: StripeConnectAdapter;
}): Promise<
  | { ok: false; error: string }
  | { ok: true; onboardingUrl: string; sessionId: string; reused: boolean }
> {
  const ctx = await resolveCreatorContextFromSession();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  if (!isR8AProviderPlaneEditableV1(ctx.profileStatus)) return { ok: false, error: 'FORBIDDEN' };

  const surfaceGate = rejectCreatorProviderCommercialSurfaceV1();
  if (!surfaceGate.ok) {
    return { ok: false, error: surfaceGate.error };
  }

  const clientKey = parseClientIdempotencyKey(body.idempotencyKey);
  if (!clientKey) return { ok: false, error: 'INVALID_INPUT' };

  const taxProfile = await loadTaxProfileV1(ctx.creatorEconomicIdentityId);
  if (!taxProfile) return { ok: false, error: 'TAX_PROFILE_REQUIRED' };
  if (taxProfile.payeeType === 'CORPORATION') {
    return { ok: false, error: 'CORPORATION_STRIPE_NOT_SUPPORTED_V1' };
  }
  if (!isTaxProfileEligibleForProviderPayoutReadinessV1(taxProfile)) {
    return { ok: false, error: 'TAX_PROFILE_INVALID' };
  }

  if (ctx.profileStatus === 'ACTIVE') {
    const complianceHold = await complianceBlocksReferral(ctx);
    if (complianceHold) return { ok: false, error: 'COMPLIANCE_HOLD' };
  }

  const adapter = body.adapter ?? resolveStripeConnectAdapter();
  const origin = resolveCreatorProviderPublicOrigin();
  const refreshUrl = assertSafeRedirectUrl(buildCreatorPortalProviderRefreshUrl(), origin);
  if (!refreshUrl) return { ok: false, error: 'ORIGIN_MISCONFIGURED' };

  const mutationPermit = await requireIsolatedProviderMutationPermitV1();
  if (!mutationPermit.ok) {
    return { ok: false, error: 'ISOLATED_RUNTIME_NOT_VERIFIED' };
  }

  const createKey = stableProviderCreateIdempotencyKeyV1(ctx.creatorEconomicIdentityId);
  let providerRow = await ensureProviderAccountCreationRowV1(ctx.creatorEconomicIdentityId);
  if (!providerRow.stripeAccountId) {
    const contactEmail = await resolveCreatorContactEmail(ctx.clerkUserId);
    if (!contactEmail) {
      return { ok: false, error: 'CREATOR_CONTACT_EMAIL_REQUIRED' };
    }
    try {
      const stub = await adapter.createConnectedAccountStub({
        economicIdentityId: ctx.creatorEconomicIdentityId,
        idempotencyKey: createKey,
        contactEmail,
        payeeType: taxProfile.payeeType,
      });
      providerRow = await bindStripeAccountIdV1({
        creatorEconomicIdentityId: ctx.creatorEconomicIdentityId,
        stripeAccountId: stub.accountId,
      });
      await appendProviderOnboardingEventV1({
        creatorEconomicIdentityId: ctx.creatorEconomicIdentityId,
        eventType: 'PROVIDER_ACCOUNT_STUB',
        idempotencyKey: createKey,
        payloadRedacted: { accountIdSuffix: stub.accountId.slice(-6) },
      });
    } catch (cause) {
      return { ok: false, error: mapProviderAdapterError(cause) };
    }
  }

  const { sessionId, reused } = await createOnboardingSessionV1({
    creatorEconomicIdentityId: ctx.creatorEconomicIdentityId,
    clientIdempotencyKey: clientKey,
    returnPath: '/creator/portal',
  });

  const returnUrl = assertSafeRedirectUrl(buildCreatorPortalProviderReturnUrl(sessionId), origin);
  if (!returnUrl || !providerRow.stripeAccountId) {
    return { ok: false, error: 'ORIGIN_MISCONFIGURED' };
  }

  try {
    const link = await adapter.createAccountOnboardingLink({
      accountId: providerRow.stripeAccountId,
      refreshUrl,
      returnUrl,
    });
    await recordOnboardingLinkIssuedV1({
      creatorEconomicIdentityId: ctx.creatorEconomicIdentityId,
      sessionId,
    });
    await appendProviderOnboardingEventV1({
      creatorEconomicIdentityId: ctx.creatorEconomicIdentityId,
      eventType: body.action === 'RESUME' ? 'ONBOARDING_LINK_RESUME' : 'ONBOARDING_LINK_START',
      idempotencyKey: `link:${sessionId}:${clientKey}`,
      payloadRedacted: { sessionId },
    });
    return { ok: true, onboardingUrl: link.url, sessionId, reused };
  } catch (cause) {
    return { ok: false, error: mapProviderAdapterError(cause) };
  }
}

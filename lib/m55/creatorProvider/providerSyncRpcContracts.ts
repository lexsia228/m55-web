export function parseProviderSyncCompletedOutcomeV1(value: unknown): 'SYNCED' | 'NOOP_UNCHANGED' {
  if (value === 'NOOP_UNCHANGED') return 'NOOP_UNCHANGED';
  if (value === 'SYNCED') return 'SYNCED';
  throw new Error('PROVIDER_SYNC_OUTCOME_MALFORMED');
}

export type ProviderSyncLostAckReclassifyResultV1 =
  | { ok: true; outcome: 'SYNCED' | 'NOOP_UNCHANGED' }
  | { ok: false; error: string; retryable: boolean };

function strictSyncGenerationsMatchV1(stored: unknown, expected: number): boolean {
  if (typeof expected !== 'number' || !Number.isInteger(expected) || expected < 1) {
    return false;
  }
  if (typeof stored === 'number' && Number.isInteger(stored)) {
    return stored === expected;
  }
  if (typeof stored === 'string' && /^[1-9]\d*$/.test(stored)) {
    return BigInt(stored) === BigInt(expected);
  }
  if (typeof stored === 'bigint') {
    return stored === BigInt(expected);
  }
  return false;
}

export function reclassifyProviderSyncAfterLostFinalizeAckV1(input: {
  reserveOperationId: string;
  reserveOperationGeneration: number;
  durableOperation: {
    id: string;
    status: string;
    outcome: string | null;
    operation_generation: string | number | bigint;
  } | null;
}): ProviderSyncLostAckReclassifyResultV1 {
  const durableOperation = input.durableOperation;
  if (!durableOperation) {
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }
  if (durableOperation.id !== input.reserveOperationId) {
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }
  if (!strictSyncGenerationsMatchV1(durableOperation.operation_generation, input.reserveOperationGeneration)) {
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }
  if (durableOperation.status !== 'COMPLETED') {
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }
  try {
    const outcome = parseProviderSyncCompletedOutcomeV1(durableOperation.outcome);
    return { ok: true, outcome };
  } catch {
    return { ok: false, error: 'PROVIDER_SYNC_OUTCOME_MALFORMED', retryable: true };
  }
}

const LOST_ACK_SNAPSHOT_KEYS = [
  'detailsSubmitted',
  'chargesEnabled',
  'payoutsEnabled',
  'transfersCapability',
  'requirementsCurrentlyDueCount',
] as const;

function sameUtcInstantV1(left: string | null | undefined, right: string | null | undefined): boolean {
  if (typeof left !== 'string' || typeof right !== 'string' || left.length === 0 || right.length === 0) {
    return false;
  }
  const a = Date.parse(left);
  const b = Date.parse(right);
  return Number.isFinite(a) && a === b;
}

function storedSnapshotMatchesCanonicalV1(
  stored: Record<string, unknown> | null,
  canonical: Record<string, unknown>,
): boolean {
  if (!stored) return false;
  return LOST_ACK_SNAPSHOT_KEYS.every((key) => stored[key] === canonical[key]);
}

export function proveLostFinalizeAckMatchesCurrentAccountV1(input: {
  reserveOperationId: string;
  reserveOperationGeneration: number;
  creatorEconomicIdentityId: string;
  stripeAccountId: string;
  linkState: string;
  observationCompletedAtUtc: string;
  canonicalSnapshot: Record<string, unknown>;
  durableOperation: {
    id: string;
    status: string;
    outcome: string | null;
    operation_generation: string | number | bigint;
    stripeAccountId: string;
    creatorEconomicIdentityId: string;
    observationCompletedAt: string | null;
  } | null;
  account: {
    creatorEconomicIdentityId: string;
    stripeAccountId: string | null;
    linkState: string;
    lastSyncedAt: string | null;
    providerSyncFenceGeneration: number;
    lastProviderSnapshot: Record<string, unknown> | null;
  } | null;
}): ProviderSyncLostAckReclassifyResultV1 {
  if (!input.account || !input.durableOperation) {
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }
  if (input.durableOperation.creatorEconomicIdentityId !== input.creatorEconomicIdentityId) {
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }
  if (input.durableOperation.stripeAccountId !== input.stripeAccountId) {
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }
  if (input.account.creatorEconomicIdentityId !== input.creatorEconomicIdentityId) {
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }
  if (input.account.stripeAccountId !== input.stripeAccountId) {
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }
  if (
    typeof input.account.providerSyncFenceGeneration !== 'number' ||
    !Number.isInteger(input.account.providerSyncFenceGeneration) ||
    input.account.providerSyncFenceGeneration !== input.reserveOperationGeneration
  ) {
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }
  if (input.account.linkState !== input.linkState) {
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }
  if (
    !sameUtcInstantV1(input.account.lastSyncedAt, input.observationCompletedAtUtc) ||
    !sameUtcInstantV1(input.durableOperation.observationCompletedAt, input.observationCompletedAtUtc)
  ) {
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }
  if (!storedSnapshotMatchesCanonicalV1(input.account.lastProviderSnapshot, input.canonicalSnapshot)) {
    return { ok: false, error: 'PROVIDER_SYNC_FAILED', retryable: true };
  }
  return reclassifyProviderSyncAfterLostFinalizeAckV1({
    reserveOperationId: input.reserveOperationId,
    reserveOperationGeneration: input.reserveOperationGeneration,
    durableOperation: input.durableOperation,
  });
}

export function parseProviderWebhookPersistFlagsV1(body: Record<string, unknown>): {
  receiptDuplicate: boolean;
  downgradeDuplicate: boolean;
  downgradeSuperseded: boolean;
} {
  if (typeof body.receiptDuplicate !== 'boolean') {
    throw new Error('PROVIDER_WEBHOOK_PERSIST_MALFORMED');
  }
  if (typeof body.downgradeDuplicate !== 'boolean') {
    throw new Error('PROVIDER_WEBHOOK_PERSIST_MALFORMED');
  }
  if (typeof body.downgradeSuperseded !== 'boolean') {
    throw new Error('PROVIDER_WEBHOOK_PERSIST_MALFORMED');
  }
  return {
    receiptDuplicate: body.receiptDuplicate,
    downgradeDuplicate: body.downgradeDuplicate,
    downgradeSuperseded: body.downgradeSuperseded,
  };
}
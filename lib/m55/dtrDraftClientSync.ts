/**
 * Client-only: sync free profile intake to server draft (DB SSOT; cookie holds draft id).
 */
export type DtrDraftSyncPayload = {
  nickname: string;
  birthDate: string;
  extraJson?: Record<string, unknown>;
};

export type DtrDraftSyncStatus = 'idle' | 'saving' | 'saved' | 'error';

export type DtrDraftSyncState = {
  status: DtrDraftSyncStatus;
  /** Set only after a logged-in remote save succeeds. */
  lastSavedAt: number | null;
};

export type DtrDraftAuthResolution =
  | { kind: 'UNRESOLVED' }
  | { kind: 'RESOLVED_GUEST' }
  | { kind: 'RESOLVED_AUTHENTICATED'; ownerId: string };

export const DTR_DRAFT_SYNC_USER_COPY = {
  savingJa: '回答を保存しています…',
  savedJa: '回答を保存しました',
  failedJa: '回答の保存に失敗しました。再試行できます。',
  retryJa: '再試行',
} as const;

type DraftSyncListener = (state: DtrDraftSyncState) => void;

type SyncRequestContext = {
  requestId: number;
  authEpochAtStart: number;
};

const IDLE_STATE: DtrDraftSyncState = { status: 'idle', lastSavedAt: null };

let currentState: DtrDraftSyncState = IDLE_STATE;
const listeners = new Set<DraftSyncListener>();
/** Auth owner / session transition generation — not advanced by queue alone. */
let authEpoch = 0;
/** Same-owner sync request ordering — advanced by queue/retry. */
let syncRequestSequence = 0;
let authResolution: DtrDraftAuthResolution = { kind: 'UNRESOLVED' };
let lastFailedPayload: { userId: string; profile: DtrDraftSyncPayload } | null = null;

function sameAuthResolution(a: DtrDraftAuthResolution, b: DtrDraftAuthResolution): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'RESOLVED_AUTHENTICATED' && b.kind === 'RESOLVED_AUTHENTICATED') {
    return a.ownerId === b.ownerId;
  }
  return true;
}

function syncUserMatchesResolution(userId: string | null): boolean {
  if (authResolution.kind === 'UNRESOLVED') return false;
  if (authResolution.kind === 'RESOLVED_GUEST') return userId === null;
  return userId === authResolution.ownerId;
}

function emitState(next: DtrDraftSyncState): void {
  currentState = next;
  for (const listener of listeners) {
    listener(currentState);
  }
}

/** Auth notification — only caller that may change resolved auth owner / epoch. */
export function sealDtrDraftAuthOwner(resolution: DtrDraftAuthResolution): number {
  if (sameAuthResolution(authResolution, resolution)) return authEpoch;

  authResolution = resolution;
  authEpoch += 1;
  syncRequestSequence += 1;
  if (
    lastFailedPayload &&
    (resolution.kind !== 'RESOLVED_AUTHENTICATED' ||
      lastFailedPayload.userId !== resolution.ownerId)
  ) {
    lastFailedPayload = null;
  }
  emitState(IDLE_STATE);
  return authEpoch;
}

export function isDtrDraftAuthEpochCurrent(
  userId: string | null | undefined,
  epoch: number,
): boolean {
  if (epoch !== authEpoch) return false;
  const queueUserId = userId && userId.length > 0 ? userId : null;
  return syncUserMatchesResolution(queueUserId);
}

function isSyncRequestLive(userId: string | null, ctx: SyncRequestContext): boolean {
  return (
    ctx.requestId === syncRequestSequence &&
    ctx.authEpochAtStart === authEpoch &&
    syncUserMatchesResolution(userId)
  );
}

export function getDtrDraftSyncState(): DtrDraftSyncState {
  return currentState;
}

export function subscribeDtrDraftSync(listener: DraftSyncListener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

function isLoggedInDraftSync(userId: string | null): userId is string {
  return typeof userId === 'string' && userId.length > 0;
}

async function performDraftSync(
  userId: string | null,
  profile: DtrDraftSyncPayload,
  ctx: SyncRequestContext,
): Promise<void> {
  if (typeof window === 'undefined') return;

  const trackedRemote = isLoggedInDraftSync(userId);

  if (trackedRemote) {
    emitState({ status: 'saving', lastSavedAt: currentState.lastSavedAt });
  }

  try {
    const response = await fetch('/api/dtr/draft', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nickname: profile.nickname,
        birthDate: profile.birthDate,
        extraJson: profile.extraJson,
      }),
    });

    if (!isSyncRequestLive(userId, ctx)) return;

    if (!response.ok) {
      if (trackedRemote) {
        lastFailedPayload = { userId, profile };
        emitState({ status: 'error', lastSavedAt: currentState.lastSavedAt });
      }
      return;
    }

    const data = (await response.json().catch(() => null)) as { ok?: boolean } | null;
    if (!isSyncRequestLive(userId, ctx)) return;

    if (!data?.ok) {
      if (trackedRemote) {
        lastFailedPayload = { userId, profile };
        emitState({ status: 'error', lastSavedAt: currentState.lastSavedAt });
      }
      return;
    }

    if (trackedRemote) {
      lastFailedPayload = null;
      emitState({ status: 'saved', lastSavedAt: Date.now() });
    }
  } catch {
    if (!isSyncRequestLive(userId, ctx)) return;
    if (trackedRemote) {
      lastFailedPayload = { userId, profile };
      emitState({ status: 'error', lastSavedAt: currentState.lastSavedAt });
    }
  }
}

export function queueDtrDraftSync(userId: string | null, profile: DtrDraftSyncPayload): void {
  if (authResolution.kind === 'UNRESOLVED') return;
  if (!syncUserMatchesResolution(userId)) return;

  const ctx: SyncRequestContext = {
    authEpochAtStart: authEpoch,
    requestId: ++syncRequestSequence,
  };
  void performDraftSync(userId, profile, ctx);
}

export function retryDtrDraftSync(asUserId?: string | null): void {
  if (!lastFailedPayload) return;
  if (asUserId !== undefined && lastFailedPayload.userId !== asUserId) return;
  if (!isDtrDraftAuthEpochCurrent(lastFailedPayload.userId, authEpoch)) return;
  if (authResolution.kind === 'UNRESOLVED') return;
  if (!syncUserMatchesResolution(lastFailedPayload.userId)) return;

  const ctx: SyncRequestContext = {
    authEpochAtStart: authEpoch,
    requestId: ++syncRequestSequence,
  };
  void performDraftSync(lastFailedPayload.userId, lastFailedPayload.profile, ctx);
}

/** Test-only reset — not for production callers. */
export function resetDtrDraftSyncStateForTest(): void {
  authEpoch = 0;
  syncRequestSequence = 0;
  authResolution = { kind: 'UNRESOLVED' };
  lastFailedPayload = null;
  emitState(IDLE_STATE);
}

export function getDtrDraftAuthEpochForTest(): number {
  return authEpoch;
}

export function getDtrDraftAuthResolutionForTest(): DtrDraftAuthResolution {
  return authResolution;
}
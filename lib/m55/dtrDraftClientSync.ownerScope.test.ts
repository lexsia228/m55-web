import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  getDtrDraftSyncState,
  isDtrDraftAuthEpochCurrent,
  queueDtrDraftSync,
  resetDtrDraftSyncStateForTest,
  retryDtrDraftSync,
  sealDtrDraftAuthOwner,
  subscribeDtrDraftSync,
} from './dtrDraftClientSync';

const OWNER_A = 'user_async_owner_a';
const OWNER_B = 'user_async_owner_b';

function installDeferredFetch(): {
  resolve: () => void;
  observedBodies: string[];
} {
  let resolve!: () => void;
  const deferred = new Promise<void>((r) => {
    resolve = r;
  });
  const observedBodies: string[] = [];
  Object.defineProperty(globalThis, 'fetch', {
    value: async (_input: unknown, init?: { body?: string }) => {
      observedBodies.push(init?.body ?? '');
      await deferred;
      return { ok: true, json: async () => ({ ok: true }) };
    },
    configurable: true,
    writable: true,
  });
  return { resolve, observedBodies };
}

describe('dtrDraftClientSync owner invalidation', () => {
  beforeEach(() => {
    resetDtrDraftSyncStateForTest();
    Object.defineProperty(globalThis, 'window', { value: {}, configurable: true });
  });

  afterEach(() => {
    resetDtrDraftSyncStateForTest();
  });

  it('A queue → B auth switch without B queue invalidates A completion', async () => {
    const { resolve, observedBodies } = installDeferredFetch();
    const states: string[] = [];
    subscribeDtrDraftSync((s) => states.push(s.status));

    const epochA = sealDtrDraftAuthOwner({ kind: 'RESOLVED_AUTHENTICATED', ownerId: OWNER_A });
    queueDtrDraftSync(OWNER_A, {
      nickname: 'a',
      birthDate: '1992-12-19',
      extraJson: { freeAnswerSet: { a: '1' } },
    });
    assert.equal(getDtrDraftSyncState().status, 'saving');
    assert.ok(isDtrDraftAuthEpochCurrent(OWNER_A, epochA));

    sealDtrDraftAuthOwner({ kind: 'RESOLVED_AUTHENTICATED', ownerId: OWNER_B });
    assert.equal(getDtrDraftSyncState().status, 'idle');

    resolve();
    await new Promise((r) => setTimeout(r, 50));

    assert.equal(getDtrDraftSyncState().status, 'idle');
    assert.equal(states.includes('saved'), false);
    assert.equal(observedBodies.length, 1);
  });

  it('A→B→A does not resurrect first A epoch write state', async () => {
    const { resolve } = installDeferredFetch();
    const epochA1 = sealDtrDraftAuthOwner({ kind: 'RESOLVED_AUTHENTICATED', ownerId: OWNER_A });
    queueDtrDraftSync(OWNER_A, { nickname: 'a1', birthDate: '1990-01-01' });
    sealDtrDraftAuthOwner({ kind: 'RESOLVED_AUTHENTICATED', ownerId: OWNER_B });
    sealDtrDraftAuthOwner({ kind: 'RESOLVED_AUTHENTICATED', ownerId: OWNER_A });
    assert.equal(isDtrDraftAuthEpochCurrent(OWNER_A, epochA1), false);
    resolve();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(getDtrDraftSyncState().status, 'idle');
  });

  it('same-owner queue does not advance auth epoch', () => {
    const epoch = sealDtrDraftAuthOwner({ kind: 'RESOLVED_AUTHENTICATED', ownerId: OWNER_A });
    queueDtrDraftSync(OWNER_A, { nickname: 'a', birthDate: '1990-01-01' });
    queueDtrDraftSync(OWNER_A, { nickname: 'a2', birthDate: '1990-01-02' });
    assert.ok(isDtrDraftAuthEpochCurrent(OWNER_A, epoch));
  });

  it('retry is bound to the active owner epoch', async () => {
    Object.defineProperty(globalThis, 'fetch', {
      value: async () => ({ ok: false, json: async () => ({ ok: false }) }),
      configurable: true,
    });
    sealDtrDraftAuthOwner({ kind: 'RESOLVED_AUTHENTICATED', ownerId: OWNER_A });
    queueDtrDraftSync(OWNER_A, { nickname: 'a', birthDate: '1990-01-01' });
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(getDtrDraftSyncState().status, 'error');

    let retryCount = 0;
    Object.defineProperty(globalThis, 'fetch', {
      value: async () => {
        retryCount++;
        return { ok: true, json: async () => ({ ok: true }) };
      },
      configurable: true,
    });

    retryDtrDraftSync(OWNER_B);
    assert.equal(retryCount, 0);
    retryDtrDraftSync(OWNER_A);
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(retryCount, 1);
    assert.equal(getDtrDraftSyncState().status, 'saved');
  });
});
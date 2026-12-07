import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  getDtrDraftAuthResolutionForTest,
  isDtrDraftAuthEpochCurrent,
  queueDtrDraftSync,
  resetDtrDraftSyncStateForTest,
  sealDtrDraftAuthOwner,
} from './dtrDraftClientSync';

const OWNER_A = 'user_auth_state_a';
const OWNER_B = 'user_auth_state_b';
const PROFILE_A = { nickname: 'a', birthDate: '1990-01-01' };

let fetchCalls = 0;

function installFetchCounter(): void {
  fetchCalls = 0;
  Object.defineProperty(globalThis, 'window', { value: {}, configurable: true });
  Object.defineProperty(globalThis, 'fetch', {
    value: async () => {
      fetchCalls += 1;
      return { ok: true, json: async () => ({ ok: true }) };
    },
    configurable: true,
  });
}

describe('dtrDraftClientSync authoritative auth state', () => {
  beforeEach(() => {
    resetDtrDraftSyncStateForTest();
    installFetchCounter();
  });

  afterEach(() => {
    resetDtrDraftSyncStateForTest();
  });

  it('A: UNRESOLVED — queue does not start sync', () => {
    queueDtrDraftSync(OWNER_A, PROFILE_A);
    queueDtrDraftSync(null, PROFILE_A);
    assert.equal(fetchCalls, 0);
    assert.equal(getDtrDraftAuthResolutionForTest().kind, 'UNRESOLVED');
  });

  it('B: authenticated A → UNRESOLVED → queue(null) does not sync', () => {
    sealDtrDraftAuthOwner({ kind: 'RESOLVED_AUTHENTICATED', ownerId: OWNER_A });
    sealDtrDraftAuthOwner({ kind: 'UNRESOLVED' });
    queueDtrDraftSync(null, PROFILE_A);
    assert.equal(fetchCalls, 0);
  });

  it('C: A → UNRESOLVED → same A — sync resumes after auth notification', async () => {
    const epochA = sealDtrDraftAuthOwner({ kind: 'RESOLVED_AUTHENTICATED', ownerId: OWNER_A });
    const epochUnresolved = sealDtrDraftAuthOwner({ kind: 'UNRESOLVED' });
    assert.equal(isDtrDraftAuthEpochCurrent(OWNER_A, epochA), false);
    assert.equal(isDtrDraftAuthEpochCurrent(OWNER_A, epochUnresolved), false);
    queueDtrDraftSync(OWNER_A, PROFILE_A);
    assert.equal(fetchCalls, 0);

    const epochA2 = sealDtrDraftAuthOwner({ kind: 'RESOLVED_AUTHENTICATED', ownerId: OWNER_A });
    assert.notEqual(epochA2, epochA);
    assert.ok(isDtrDraftAuthEpochCurrent(OWNER_A, epochA2));
    queueDtrDraftSync(OWNER_A, PROFILE_A);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(fetchCalls, 1);
  });

  it('D: queue from uninitialized state does not set auth owner', () => {
    queueDtrDraftSync(OWNER_A, PROFILE_A);
    queueDtrDraftSync(null, PROFILE_A);
    assert.equal(getDtrDraftAuthResolutionForTest().kind, 'UNRESOLVED');
    assert.equal(fetchCalls, 0);
  });

  it('E: resolved guest and authenticated owners allow matching queue only', async () => {
    sealDtrDraftAuthOwner({ kind: 'RESOLVED_GUEST' });
    queueDtrDraftSync(OWNER_A, PROFILE_A);
    assert.equal(fetchCalls, 0);
    queueDtrDraftSync(null, PROFILE_A);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(fetchCalls, 1);

    fetchCalls = 0;
    sealDtrDraftAuthOwner({ kind: 'RESOLVED_AUTHENTICATED', ownerId: OWNER_A });
    queueDtrDraftSync(null, PROFILE_A);
    assert.equal(fetchCalls, 0);
    queueDtrDraftSync(OWNER_A, PROFILE_A);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(fetchCalls, 1);
  });

  it('foreign owner queue does not impersonate authenticated owner', async () => {
    sealDtrDraftAuthOwner({ kind: 'RESOLVED_AUTHENTICATED', ownerId: OWNER_A });
    queueDtrDraftSync(OWNER_B, PROFILE_A);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(fetchCalls, 0);
    assert.deepEqual(getDtrDraftAuthResolutionForTest(), {
      kind: 'RESOLVED_AUTHENTICATED',
      ownerId: OWNER_A,
    });
  });
});
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { ProfileRepository } from '../../soul/profile';
import { ensureSealedCoreResult } from '../coreResult/store';
import { resetCalendarBundleCacheForTests } from '../calendar/loadCalendarBundle';
import {
  buildFreeResultFingerprint,
  commitFreeResult,
  emptyPersistedFunnel,
  FREE_ANSWERS_SESSION_KEY,
  PAID_ANSWERS_SESSION_KEY,
  scopedSelfFunnelSessionKey,
  SELF_FUNNEL_SESSION_KEY,
} from './selfFunnelRuntimeState';
import {
  hydrateCoreEssenceFromStore,
} from './coreEssenceHydration';
import {
  onBasicInfoIdentityChanged,
  promoteGuestFunnelToClerkUser,
  readCheckoutAnswerSets,
  readEffectivePersistedFunnel,
  readPaidAnswers,
  readPersistedFunnel,
  resolveFunnelStorageOwnerKey,
  writePersistedFunnel,
} from './selfFunnelClientStore';

const DEVICE = 'device-owner-storage-test';
const CLERK_A = 'user_clerk_storage_a';
const CLERK_B = 'user_clerk_storage_b';
const GUEST_BASIC = { nickname: 'guest', birthDate: '1992-12-19' };
const CLERK_BASIC = { nickname: 'clerk', birthDate: '1983-02-28' };
const GUEST_ANSWERS = {
  'free.start_style': 'free.start_style.map_first',
  'free.decision_style': 'free.decision_style.sort_first',
  'free.recovery_style': 'free.recovery_style.pause_short',
  'free.distance_style': 'free.distance_style.middle_steady',
  'free.change_style': 'free.change_style.observe_first',
  'free.primary_theme': 'free.primary_theme.work',
} as const;

const local = new Map<string, string>();
const session = new Map<string, string>();

function installBrowserGlobals(): void {
  Object.defineProperty(globalThis, 'window', {
    value: { dispatchEvent: () => true },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => local.get(k) ?? null,
      setItem: (k: string, v: string) => local.set(k, v),
      removeItem: (k: string) => local.delete(k),
    },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: {
      getItem: (k: string) => session.get(k) ?? null,
      setItem: (k: string, v: string) => session.set(k, v),
      removeItem: (k: string) => session.delete(k),
    },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'fetch', {
    value: async () => ({ ok: true, json: async () => ({ ok: true }) }),
    configurable: true,
    writable: true,
  });
}

function seedGuestResult(): void {
  ProfileRepository.save(null, GUEST_BASIC);
  const committed = commitFreeResult(emptyPersistedFunnel(), GUEST_BASIC, GUEST_ANSWERS);
  assert.ok(committed);
  writePersistedFunnel(committed!, null);
  ensureSealedCoreResult(null, GUEST_BASIC);
}

describe('owner-scoped funnel session storage', () => {
  beforeEach(() => {
    local.clear();
    session.clear();
    local.set('m55_device_id_v1', DEVICE);
    installBrowserGlobals();
    resetCalendarBundleCacheForTests();
  });

  afterEach(() => {
    local.clear();
    session.clear();
  });

  it('does not hydrate clerk owner from guest scoped funnel', () => {
    seedGuestResult();
    ProfileRepository.save(CLERK_A, CLERK_BASIC);

    const clerkSnap = hydrateCoreEssenceFromStore(CLERK_A);
    assert.equal(clerkSnap.uxPhase, 'QUESTIONNAIRE');
    assert.equal(Object.keys(clerkSnap.committedAnswers).length, 0);
    assert.equal(readPersistedFunnel(CLERK_A).committedFreeAnswers, null);
  });

  it('same nickname/DOB on different owners does not share scoped answers', () => {
    const shared = { nickname: 'same', birthDate: '1990-01-01' };
    ProfileRepository.save(null, shared);
    ProfileRepository.save(CLERK_A, shared);
    const guestCommitted = commitFreeResult(emptyPersistedFunnel(), shared, GUEST_ANSWERS);
    writePersistedFunnel(guestCommitted!, null);

    assert.equal(hydrateCoreEssenceFromStore(CLERK_A).uxPhase, 'QUESTIONNAIRE');
    assert.equal(
      readEffectivePersistedFunnel(CLERK_A).committedFreeAnswers,
      null,
    );
  });

  it('promoteGuestFunnelToClerkUser copies only when profiles match and clerk is empty', () => {
    seedGuestResult();
    ProfileRepository.save(CLERK_A, GUEST_BASIC);
    const promoted = promoteGuestFunnelToClerkUser(CLERK_A, { profileHandoffApplied: true });
    assert.equal(promoted, true);
    assert.equal(promoteGuestFunnelToClerkUser(CLERK_A, { profileHandoffApplied: true }), true);
    const clerkSnap = hydrateCoreEssenceFromStore(CLERK_A);
    assert.equal(clerkSnap.uxPhase, 'RESULT');
    assert.equal(
      clerkSnap.committedAnswers['free.primary_theme'],
      GUEST_ANSWERS['free.primary_theme'],
    );
    assert.equal(
      readPersistedFunnel(null).committedFreeAnswers?.['free.primary_theme'],
      GUEST_ANSWERS['free.primary_theme'],
    );
  });

  it('refuses to overwrite clerk committed funnel', () => {
    ProfileRepository.save(null, GUEST_BASIC);
    const guest = commitFreeResult(emptyPersistedFunnel(), GUEST_BASIC, GUEST_ANSWERS);
    writePersistedFunnel(guest!, null);

    ProfileRepository.save(CLERK_B, GUEST_BASIC);
    const clerkAnswers = { ...GUEST_ANSWERS, 'free.primary_theme': 'free.primary_theme.relation' };
    const clerkCommitted = commitFreeResult(emptyPersistedFunnel(), GUEST_BASIC, clerkAnswers);
    writePersistedFunnel(clerkCommitted!, CLERK_B);

    assert.equal(promoteGuestFunnelToClerkUser(CLERK_B), false);
    assert.equal(
      readPersistedFunnel(CLERK_B).committedFreeAnswers?.['free.primary_theme'],
      'free.primary_theme.relation',
    );
  });

  it('does not promote funnel on profile match alone without handoff flag', () => {
    seedGuestResult();
    ProfileRepository.save(CLERK_A, GUEST_BASIC);
    assert.equal(promoteGuestFunnelToClerkUser(CLERK_A), false);
    assert.equal(hydrateCoreEssenceFromStore(CLERK_A).uxPhase, 'QUESTIONNAIRE');
  });

  it('legacy tab-global blobs are not adopted or destroyed for guest', () => {
    const legacy = commitFreeResult(emptyPersistedFunnel(), GUEST_BASIC, GUEST_ANSWERS);
    session.set(SELF_FUNNEL_SESSION_KEY, JSON.stringify(legacy));
    session.set(FREE_ANSWERS_SESSION_KEY, JSON.stringify(GUEST_ANSWERS));
    session.set(PAID_ANSWERS_SESSION_KEY, JSON.stringify({ paid_q1: 'x' }));

    ProfileRepository.save(null, GUEST_BASIC);
    const read = readPersistedFunnel(null);
    assert.equal(read.committedFreeAnswers, null);
    assert.equal(readPaidAnswers(null).paid_q1, undefined);
    assert.ok(session.get(SELF_FUNNEL_SESSION_KEY));
    assert.ok(session.get(FREE_ANSWERS_SESSION_KEY));
    assert.ok(session.get(PAID_ANSWERS_SESSION_KEY));

    onBasicInfoIdentityChanged(GUEST_BASIC, { ...GUEST_BASIC, nickname: 'guest2' }, null);
    assert.ok(session.get(SELF_FUNNEL_SESSION_KEY));
    assert.ok(session.get(PAID_ANSWERS_SESSION_KEY));

    ProfileRepository.save(CLERK_A, CLERK_BASIC);
    assert.equal(readPersistedFunnel(CLERK_A).committedFreeAnswers, null);
  });

  it('readCheckoutAnswerSets is fail-closed without owner or fingerprint', () => {
    assert.deepEqual(readCheckoutAnswerSets(null), {});
    ProfileRepository.save(CLERK_A, CLERK_BASIC);
    assert.deepEqual(readCheckoutAnswerSets(CLERK_A), {});
    const committed = commitFreeResult(emptyPersistedFunnel(), CLERK_BASIC, GUEST_ANSWERS);
    writePersistedFunnel(committed!, CLERK_A);
    const sets = readCheckoutAnswerSets(CLERK_A);
    assert.ok(sets.freeAnswerSet);
  });

  it('fingerprint mismatch fail-closed clears committed for active owner only', () => {
    ProfileRepository.save(CLERK_A, CLERK_BASIC);
    const bad = {
      ...emptyPersistedFunnel(),
      draftFreeAnswers: GUEST_ANSWERS,
      committedFreeAnswers: GUEST_ANSWERS,
      freeResultFingerprint: 'invalid',
    };
    writePersistedFunnel(bad, CLERK_A);
    const effective = readEffectivePersistedFunnel(CLERK_A);
    assert.equal(effective.committedFreeAnswers, null);
    assert.equal(effective.freeResultFingerprint, null);
    assert.deepEqual(effective.draftFreeAnswers, GUEST_ANSWERS);
  });
});
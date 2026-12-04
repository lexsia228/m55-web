/**
 * Offline same-mount fixture: Clerk isLoaded=false / ownerId=null → delayed Clerk id.
 * Mirrors CoreEssencePanel promote + hydrate + sealed resolution order without React DOM.
 * Synthetic ids only — no Clerk/Supabase/provider I/O.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { ProfileRepository, promoteGuestProfileToClerkUser } from '../../soul/profile';
import { resetCalendarBundleCacheForTests } from '../calendar/loadCalendarBundle';
import {
  ensureSealedCoreResult,
  promoteGuestCoreSnapshotToClerkUser,
} from '../coreResult/store';
import type { CoreResult } from '../coreResult/types';
import { hydrateCoreEssenceFromStore } from './coreEssenceHydration';
import {
  SELF_FUNNEL_SCHEMA_VERSION,
  SELF_FUNNEL_SESSION_KEY,
  buildFreeResultFingerprint,
  isValidBasicInfo,
} from './selfFunnelRuntimeState';

const DEVICE_ID = 'fixture-device-owner-delay-v1';
const CLERK_OWNER = 'user_fixture_clerk_owner_a';
const OTHER_CLERK = 'user_fixture_clerk_owner_b';

const GUEST_PROFILE = { nickname: 'guest_alpha', birthDate: '1992-12-19' } as const;
const CLERK_PROFILE = { nickname: 'clerk_beta', birthDate: '1983-02-28' } as const;
const OTHER_PROFILE = { nickname: 'clerk_gamma', birthDate: '1990-06-15' } as const;

const GUEST_ANSWERS = {
  'free.start_style': 'free.start_style.map_first',
  'free.decision_style': 'free.decision_style.sort_first',
  'free.recovery_style': 'free.recovery_style.pause_short',
  'free.distance_style': 'free.distance_style.middle_steady',
  'free.change_style': 'free.change_style.observe_first',
  'free.primary_theme': 'free.primary_theme.work',
} as const;

const CLERK_ANSWERS = {
  'free.start_style': 'free.start_style.jump_first',
  'free.decision_style': 'free.decision_style.feel_first',
  'free.recovery_style': 'free.recovery_style.move_short',
  'free.distance_style': 'free.distance_style.close_warm',
  'free.change_style': 'free.change_style.try_first',
  'free.primary_theme': 'free.primary_theme.love',
} as const;

const local = new Map<string, string>();
const session = new Map<string, string>();

function storageAdapter(values: Map<string, string>) {
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}

function installBrowserGlobals(): void {
  Object.defineProperty(globalThis, 'window', {
    value: { dispatchEvent: () => true },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'localStorage', {
    value: storageAdapter(local),
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: storageAdapter(session),
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'fetch', {
    value: async () => ({ ok: true, json: async () => ({ ok: true }) }),
    configurable: true,
    writable: true,
  });
}

function profileKey(ownerId: string): string {
  return `m55_profile_v1_${ownerId}`;
}

function resultKey(ownerId: string): string {
  return `m55_core_result_v3_${ownerId}`;
}

function readProfileRaw(ownerId: string): string | null {
  return local.get(profileKey(ownerId)) ?? null;
}

function readResultRaw(ownerId: string): string | null {
  return local.get(resultKey(ownerId)) ?? null;
}

function seedFunnelAnswers(
  answers: Record<string, string>,
  basic: { nickname: string; birthDate: string },
  generationCount = 1,
): void {
  session.set(
    SELF_FUNNEL_SESSION_KEY,
    JSON.stringify({
      schemaVersion: SELF_FUNNEL_SCHEMA_VERSION,
      draftFreeAnswers: answers,
      committedFreeAnswers: answers,
      freeResultFingerprint: buildFreeResultFingerprint(basic, answers),
      questionIndex: 5,
      generationCount,
    }),
  );
}

type SealedKind = 'loading' | 'locked' | 'ready' | 'error';

type DisplayedPersonal = {
  kind: SealedKind;
  ownerId: string | null;
  nickname: string | null;
  birthDate: string | null;
  resultLockedAt: string | null;
  stemLaneIndex: number | null;
};

/**
 * Same-mount harness: retains instance state across Clerk delay ticks.
 * Effect order matches CoreEssencePanel (promote → epoch → hydrate → sealed).
 */
class CoreOwnerDelayedTransitionMount {
  isLoaded = false;
  userId: string | null = null;
  profileEpoch = 0;
  hydrated = false;
  uxPhase = 'INTRO';
  draftAnswers: Record<string, string> = {};
  committedAnswers: Record<string, string> = {};
  questionIndex = 0;
  generationCount = 0;
  displayed: DisplayedPersonal = {
    kind: 'loading',
    ownerId: null,
    nickname: null,
    birthDate: null,
    resultLockedAt: null,
    stemLaneIndex: null,
  };
  /** Personal displays observed across ticks (for transient leak checks). */
  personalHistory: DisplayedPersonal[] = [];
  ensureCalls = 0;
  lastEnsureOwner: string | null = null;

  get ownerId(): string | null {
    return this.userId;
  }

  /** Initial mount: isLoaded=false, ownerId=null — hydrate guest path only. */
  mountUnloaded(): void {
    assert.equal(this.isLoaded, false);
    assert.equal(this.userId, null);
    this.runHydrateEffect();
    this.resolveSealedLikeMemo();
  }

  /**
   * Delayed Clerk id confirmation on the same mount.
   * Simulates one React commit: ownerId flips first (useMemo), then promote+hydrate effects.
   */
  confirmClerkUser(clerkUserId: string): void {
    this.isLoaded = true;
    this.userId = clerkUserId;

    // Render-phase sealed with new ownerId before promote effects (no guest personal under clerk id).
    this.resolveSealedLikeMemo();
    const prePromoteDisplay = { ...this.displayed };

    // Effects: promote then hydrate (profileEpoch bump), matching panel.
    if (this.isLoaded && this.userId) {
      promoteGuestProfileToClerkUser(this.userId);
      promoteGuestCoreSnapshotToClerkUser(this.userId);
      this.profileEpoch += 1;
    }
    this.runHydrateEffect();
    this.resolveSealedLikeMemo();

    // Pre-promote sealed under clerk owner must not show guest-only personal identity.
    if (prePromoteDisplay.kind === 'ready') {
      assert.notEqual(prePromoteDisplay.nickname, GUEST_PROFILE.nickname);
      assert.notEqual(prePromoteDisplay.birthDate, GUEST_PROFILE.birthDate);
    }
  }

  private runHydrateEffect(): void {
    const snap = hydrateCoreEssenceFromStore(this.ownerId);
    this.uxPhase = snap.uxPhase;
    this.draftAnswers = snap.draftAnswers;
    this.committedAnswers = snap.committedAnswers;
    this.questionIndex = snap.questionIndex;
    this.generationCount = snap.generationCount;
    this.hydrated = true;
  }

  private resolveSealedLikeMemo(): void {
    if (!this.hydrated) {
      this.recordDisplay({
        kind: 'loading',
        ownerId: this.ownerId,
        nickname: null,
        birthDate: null,
        resultLockedAt: null,
        stemLaneIndex: null,
      });
      return;
    }

    const profile = ProfileRepository.get(this.ownerId);
    if (!isValidBasicInfo(profile)) {
      this.recordDisplay({
        kind: 'locked',
        ownerId: this.ownerId,
        nickname: null,
        birthDate: null,
        resultLockedAt: null,
        stemLaneIndex: null,
      });
      return;
    }

    this.ensureCalls += 1;
    this.lastEnsureOwner = this.ownerId;
    let result: CoreResult;
    try {
      result = ensureSealedCoreResult(this.ownerId, profile!);
    } catch {
      this.recordDisplay({
        kind: 'error',
        ownerId: this.ownerId,
        nickname: profile!.nickname,
        birthDate: profile!.birthDate,
        resultLockedAt: null,
        stemLaneIndex: null,
      });
      return;
    }

    this.recordDisplay({
      kind: 'ready',
      ownerId: this.ownerId,
      nickname: profile!.nickname.trim(),
      birthDate: profile!.birthDate.trim().slice(0, 10),
      resultLockedAt: result.lockedAt,
      stemLaneIndex: result.stemLaneIndex,
    });
  }

  private recordDisplay(next: DisplayedPersonal): void {
    this.displayed = next;
    if (next.kind === 'ready') {
      this.personalHistory.push({ ...next });
    }
  }
}

describe('Core owner delayed transition — same-mount offline fixture', () => {
  beforeEach(() => {
    local.clear();
    session.clear();
    local.set('m55_device_id_v1', DEVICE_ID);
    installBrowserGlobals();
    resetCalendarBundleCacheForTests();
  });

  afterEach(() => {
    local.clear();
    session.clear();
  });

  it('panel source still binds delayed Clerk promote + owner hydrate on one mount path', () => {
    const panel = readFileSync(
      join(process.cwd(), 'components/core/CoreEssencePanel.tsx'),
      'utf8',
    );
    assert.match(panel, /const\s*\{\s*user,\s*isLoaded/);
    assert.match(panel, /const ownerId = user\?\.id \?\? null/);
    assert.match(panel, /if\s*\(\s*!isLoaded\s*\|\|\s*!user\?\.id\s*\)\s*return/);
    assert.match(panel, /promoteGuestProfileToClerkUser\(user\.id\)/);
    assert.match(panel, /promoteGuestCoreSnapshotToClerkUser\(user\.id\)/);
    assert.match(panel, /hydrateCoreEssenceFromStore\(ownerId\)/);
    assert.match(panel, /\[ownerId,\s*profileEpoch\]/);
    assert.match(panel, /\[isLoaded,\s*user\?\.id\]/);
  });

  it('A1–A8: delayed Clerk restore keeps owner isolation and does not flash foreign personal results', () => {
    // Distinct guest vs clerk synthetic state.
    ProfileRepository.save(null, GUEST_PROFILE);
    const guestResult = ensureSealedCoreResult(null, GUEST_PROFILE);
    const guestResultRaw = readResultRaw(DEVICE_ID);
    assert.ok(guestResultRaw);
    assert.ok(guestResult.lockedAt);

    ProfileRepository.save(CLERK_OWNER, CLERK_PROFILE);
    const clerkResult = ensureSealedCoreResult(CLERK_OWNER, CLERK_PROFILE);
    const clerkResultRaw = readResultRaw(CLERK_OWNER);
    assert.ok(clerkResultRaw);
    assert.ok(clerkResult.lockedAt);
    assert.notEqual(guestResult.lockedAt, clerkResult.lockedAt);
    assert.notEqual(GUEST_PROFILE.birthDate, CLERK_PROFILE.birthDate);

    seedFunnelAnswers({ ...CLERK_ANSWERS }, CLERK_PROFILE, 2);
    const guestProfileRaw = readProfileRaw(DEVICE_ID);
    const clerkProfileRaw = readProfileRaw(CLERK_OWNER);

    const mount = new CoreOwnerDelayedTransitionMount();

    // 1) Same mount starts unloaded / null owner.
    mount.mountUnloaded();
    assert.equal(mount.isLoaded, false);
    assert.equal(mount.ownerId, null);
    assert.equal(mount.hydrated, true);
    // Guest path may be ready; record guest personal for later isolation checks.
    assert.equal(mount.displayed.kind, 'ready');
    assert.equal(mount.displayed.nickname, GUEST_PROFILE.nickname);
    assert.equal(mount.displayed.birthDate, GUEST_PROFILE.birthDate);
    assert.equal(mount.displayed.resultLockedAt, guestResult.lockedAt);

    const ensureCallsAfterGuest = mount.ensureCalls;

    // 3–4) Clerk id arrives late on the same mount.
    mount.confirmClerkUser(CLERK_OWNER);

    // 4) Correct owner profile restored.
    assert.equal(mount.ownerId, CLERK_OWNER);
    assert.equal(mount.displayed.kind, 'ready');
    assert.equal(mount.displayed.nickname, CLERK_PROFILE.nickname);
    assert.equal(mount.displayed.birthDate, CLERK_PROFILE.birthDate);

    // 5) Correct owner sealed result restored.
    assert.equal(mount.displayed.resultLockedAt, clerkResult.lockedAt);
    assert.equal(mount.displayed.stemLaneIndex, clerkResult.stemLaneIndex);
    assert.equal(readResultRaw(CLERK_OWNER), clerkResultRaw);

    // 6) Existing clerk result not unnecessarily regenerated (raw envelope unchanged).
    assert.equal(readResultRaw(CLERK_OWNER), clerkResultRaw);
    assert.equal(mount.displayed.resultLockedAt, clerkResult.lockedAt);
    assert.ok(mount.ensureCalls > ensureCallsAfterGuest);

    // 7) Guest / other owner storage not overwritten.
    assert.equal(readProfileRaw(DEVICE_ID), guestProfileRaw);
    assert.equal(readProfileRaw(CLERK_OWNER), clerkProfileRaw);
    assert.equal(readResultRaw(DEVICE_ID), guestResultRaw);
    assert.equal(ProfileRepository.get(null)?.nickname, GUEST_PROFILE.nickname);
    assert.equal(ProfileRepository.get(CLERK_OWNER)?.nickname, CLERK_PROFILE.nickname);

    // Promote must be fill-empty-only: complete clerk profile stays put.
    assert.equal(promoteGuestProfileToClerkUser(CLERK_OWNER), false);

    // 8) After clerk confirmation, no personal history entry shows guest identity under clerk owner.
    for (const row of mount.personalHistory) {
      if (row.ownerId === CLERK_OWNER) {
        assert.notEqual(row.nickname, GUEST_PROFILE.nickname);
        assert.notEqual(row.birthDate, GUEST_PROFILE.birthDate);
        assert.notEqual(row.resultLockedAt, guestResult.lockedAt);
        assert.equal(row.nickname, CLERK_PROFILE.nickname);
        assert.equal(row.birthDate, CLERK_PROFILE.birthDate);
      }
    }

    // Hydration snap under clerk owner restores the owner-matching saved funnel result path.
    assert.equal(mount.uxPhase, 'RESULT');
    assert.equal(mount.committedAnswers['free.primary_theme'], CLERK_ANSWERS['free.primary_theme']);
    assert.equal(mount.generationCount, 2);
  });

  it('empty clerk receives permitted guest→Clerk promotion without cross-owner overwrite of a second clerk', () => {
    ProfileRepository.save(null, GUEST_PROFILE);
    const guestSealed = ensureSealedCoreResult(null, GUEST_PROFILE);
    const guestRaw = readResultRaw(DEVICE_ID);
    assert.ok(guestRaw);

    ProfileRepository.save(OTHER_CLERK, OTHER_PROFILE);
    const otherSealed = ensureSealedCoreResult(OTHER_CLERK, OTHER_PROFILE);
    const otherProfileRaw = readProfileRaw(OTHER_CLERK);
    const otherResultRaw = readResultRaw(OTHER_CLERK);
    assert.ok(otherResultRaw);

    seedFunnelAnswers({ ...GUEST_ANSWERS }, GUEST_PROFILE, 1);

    const mount = new CoreOwnerDelayedTransitionMount();
    mount.mountUnloaded();
    assert.equal(mount.displayed.nickname, GUEST_PROFILE.nickname);

    mount.confirmClerkUser(CLERK_OWNER);

    // Permitted promotion: empty clerk filled from guest.
    assert.equal(ProfileRepository.get(CLERK_OWNER)?.nickname, GUEST_PROFILE.nickname);
    assert.equal(ProfileRepository.get(CLERK_OWNER)?.birthDate, GUEST_PROFILE.birthDate);
    assert.equal(mount.displayed.kind, 'ready');
    assert.equal(mount.displayed.nickname, GUEST_PROFILE.nickname);
    assert.equal(mount.displayed.birthDate, GUEST_PROFILE.birthDate);
    assert.ok(readResultRaw(CLERK_OWNER));

    // Different clerk owner untouched.
    assert.equal(readProfileRaw(OTHER_CLERK), otherProfileRaw);
    assert.equal(readResultRaw(OTHER_CLERK), otherResultRaw);
    assert.equal(ProfileRepository.get(OTHER_CLERK)?.nickname, OTHER_PROFILE.nickname);
    assert.equal(
      JSON.parse(readResultRaw(OTHER_CLERK)!).coreResult.lockedAt,
      otherSealed.lockedAt,
    );

    // Guest device snapshot remains (promotion copies; does not require guest wipe).
    assert.equal(ProfileRepository.get(null)?.nickname, GUEST_PROFILE.nickname);
    assert.equal(readResultRaw(DEVICE_ID), guestRaw);
    assert.equal(guestSealed.lockedAt, guestSealed.lockedAt);
  });

  it('cross-owner mutation is rejected when clerk already has a complete distinct profile', () => {
    ProfileRepository.save(null, GUEST_PROFILE);
    ensureSealedCoreResult(null, GUEST_PROFILE);
    ProfileRepository.save(CLERK_OWNER, CLERK_PROFILE);
    const clerkSealed = ensureSealedCoreResult(CLERK_OWNER, CLERK_PROFILE);
    const beforeProfile = readProfileRaw(CLERK_OWNER);
    const beforeResult = readResultRaw(CLERK_OWNER);

    const mount = new CoreOwnerDelayedTransitionMount();
    mount.mountUnloaded();
    mount.confirmClerkUser(CLERK_OWNER);

    assert.equal(promoteGuestProfileToClerkUser(CLERK_OWNER), false);
    // Usable clerk snapshot: promote path returns success without rewriting storage.
    assert.equal(promoteGuestCoreSnapshotToClerkUser(CLERK_OWNER), true);
    assert.equal(readProfileRaw(CLERK_OWNER), beforeProfile);
    assert.equal(readResultRaw(CLERK_OWNER), beforeResult);
    assert.equal(mount.displayed.nickname, CLERK_PROFILE.nickname);
    assert.equal(mount.displayed.resultLockedAt, clerkSealed.lockedAt);
    assert.notEqual(mount.displayed.nickname, GUEST_PROFILE.nickname);
  });
});


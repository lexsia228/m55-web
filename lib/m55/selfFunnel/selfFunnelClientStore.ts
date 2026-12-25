/**
 * Client session store for Self funnel runtime (sessionStorage).
 * Profile nickname/DOB remain in ProfileRepository (localStorage).
 * Funnel snapshots are partitioned per canonical storage owner key.
 */

import { PAID_QUESTION_IDS } from '../individualization/answerIdMapsV1';
import { isCompleteFreeAnswerSet } from '../freeResult/ensureFreeAnswerSetCompleteV1';
import { ProfileRepository, type BirthProfile } from '../../soul/profile';
import {
  buildFreeResultFingerprint,
  emptyPersistedFunnel,
  isPaidAnswerSetComplete,
  isValidBasicInfo,
  parsePersistedFunnel,
  resolveResumeQuestionIndex,
  resolveSelfFunnelStage,
  scopedFreeAnswersSessionKey,
  scopedPaidAnswersSessionKey,
  scopedSelfFunnelSessionKey,
  type SelfFunnelBasicInfo,
  type SelfFunnelPersistedV1,
  type SelfFunnelStage,
} from './selfFunnelRuntimeState';

function isClient(): boolean {
  return typeof window !== 'undefined';
}

/** Canonical storage partition — device id for guest, Clerk id for signed-in. */
export function resolveFunnelStorageOwnerKey(ownerId?: string | null): string {
  return ProfileRepository.getOwnerId(ownerId);
}

export function readBasicInfo(ownerId?: string | null): SelfFunnelBasicInfo | null {
  if (!isClient()) return null;
  const profile = ProfileRepository.get(ownerId);
  if (!isValidBasicInfo(profile)) return null;
  return {
    nickname: profile.nickname.trim(),
    birthDate: profile.birthDate.trim().slice(0, 10),
  };
}

function guestScopedFunnelBlobExists(storageOwnerKey: string): boolean {
  if (!isClient()) return false;
  return sessionStorage.getItem(scopedSelfFunnelSessionKey(storageOwnerKey)) !== null;
}

function funnelsEqual(a: SelfFunnelPersistedV1, b: SelfFunnelPersistedV1): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function writePersistedFunnelScoped(next: SelfFunnelPersistedV1, storageOwnerKey: string): void {
  if (!isClient()) return;
  try {
    sessionStorage.setItem(scopedSelfFunnelSessionKey(storageOwnerKey), JSON.stringify(next));
    if (next.committedFreeAnswers) {
      sessionStorage.setItem(
        scopedFreeAnswersSessionKey(storageOwnerKey),
        JSON.stringify(next.committedFreeAnswers),
      );
    }
  } catch {
    /* no-op */
  }
}

export function readPersistedFunnel(ownerId?: string | null): SelfFunnelPersistedV1 {
  if (!isClient()) return emptyPersistedFunnel();
  const storageOwnerKey = resolveFunnelStorageOwnerKey(ownerId);
  try {
    const scopedRaw = sessionStorage.getItem(scopedSelfFunnelSessionKey(storageOwnerKey));
    if (scopedRaw) {
      return parsePersistedFunnel(JSON.parse(scopedRaw));
    }

    return emptyPersistedFunnel();
  } catch {
    return emptyPersistedFunnel();
  }
}

/** Fingerprint fail-closed normalization (committed only); mirrors readSelfFunnelStage. */
export function readEffectivePersistedFunnel(ownerId?: string | null): SelfFunnelPersistedV1 {
  const basicInfo = readBasicInfo(ownerId);
  let persisted = readPersistedFunnel(ownerId);
  if (
    basicInfo &&
    persisted.committedFreeAnswers &&
    persisted.freeResultFingerprint &&
    persisted.freeResultFingerprint !==
      buildFreeResultFingerprint(basicInfo, persisted.committedFreeAnswers)
  ) {
    persisted = {
      ...persisted,
      committedFreeAnswers: null,
      freeResultFingerprint: null,
    };
    writePersistedFunnel(persisted, ownerId);
  }
  return persisted;
}

export function writePersistedFunnel(
  next: SelfFunnelPersistedV1,
  ownerId?: string | null,
): void {
  if (!isClient()) return;
  writePersistedFunnelScoped(next, resolveFunnelStorageOwnerKey(ownerId));
}

export function readPaidAnswers(ownerId?: string | null): Record<string, string> {
  if (!isClient()) return {};
  const storageOwnerKey = resolveFunnelStorageOwnerKey(ownerId);
  try {
    const scopedRaw = sessionStorage.getItem(scopedPaidAnswersSessionKey(storageOwnerKey));
    if (scopedRaw) {
      const parsed = JSON.parse(scopedRaw) as Record<string, string>;
      return parsed && typeof parsed === 'object' ? parsed : {};
    }
    return {};
  } catch {
    return {};
  }
}

export function writePaidAnswers(
  answers: Record<string, string>,
  ownerId?: string | null,
): void {
  if (!isClient()) return;
  try {
    sessionStorage.setItem(
      scopedPaidAnswersSessionKey(resolveFunnelStorageOwnerKey(ownerId)),
      JSON.stringify(answers),
    );
  } catch {
    /* no-op */
  }
}

export function clearPaidAnswers(ownerId?: string | null): void {
  if (!isClient()) return;
  const storageOwnerKey = resolveFunnelStorageOwnerKey(ownerId);
  try {
    sessionStorage.removeItem(scopedPaidAnswersSessionKey(storageOwnerKey));
  } catch {
    /* no-op */
  }
}

/** Fail-closed checkout payloads — owner-scoped authoritative answers only. */
export function readCheckoutAnswerSets(ownerId: string | null | undefined): {
  freeAnswerSet?: Record<string, string>;
  paidAnswerSet?: Record<string, string>;
} {
  if (!ownerId?.trim()) {
    return {};
  }
  const basic = readBasicInfo(ownerId);
  const persisted = readEffectivePersistedFunnel(ownerId);
  let freeAnswerSet: Record<string, string> | undefined;
  if (
    basic &&
    persisted.committedFreeAnswers &&
    persisted.freeResultFingerprint &&
    persisted.freeResultFingerprint ===
      buildFreeResultFingerprint(basic, persisted.committedFreeAnswers)
  ) {
    freeAnswerSet = persisted.committedFreeAnswers;
  }
  const paidRaw = readPaidAnswers(ownerId);
  const paidAnswerSet = isPaidAnswerSetComplete(paidRaw) ? paidRaw : undefined;
  const out: {
    freeAnswerSet?: Record<string, string>;
    paidAnswerSet?: Record<string, string>;
  } = {};
  if (freeAnswerSet) out.freeAnswerSet = freeAnswerSet;
  if (paidAnswerSet) out.paidAnswerSet = paidAnswerSet;
  return out;
}

export function readSelfFunnelStage(ownerId?: string | null, purchased = false): SelfFunnelStage {
  const basicInfo = readBasicInfo(ownerId);
  const persisted = readEffectivePersistedFunnel(ownerId);
  const paidAnswers = readPaidAnswers(ownerId);

  if (!basicInfo) {
    return 'EMPTY';
  }

  return resolveSelfFunnelStage({
    basicInfo,
    draftFreeAnswers: persisted.draftFreeAnswers,
    committedFreeAnswers: persisted.committedFreeAnswers,
    freeResultFingerprint: persisted.freeResultFingerprint,
    paidAnswers,
    purchased,
  });
}

export function syncDraftAnswers(
  answers: Record<string, string>,
  ownerId?: string | null,
  questionIndex?: number,
): void {
  const current = readPersistedFunnel(ownerId);
  writePersistedFunnel(
    {
      ...current,
      draftFreeAnswers: answers,
      questionIndex:
        typeof questionIndex === 'number'
          ? questionIndex
          : resolveResumeQuestionIndex(answers),
    },
    ownerId,
  );
}

export function onBasicInfoIdentityChanged(
  previous: BirthProfile | null,
  next: BirthProfile,
  ownerId?: string | null,
): void {
  if (!isValidBasicInfo(next)) return;
  const prevOk = isValidBasicInfo(previous);
  const identityChanged =
    !prevOk ||
    previous!.nickname.trim() !== next.nickname.trim() ||
    previous!.birthDate.trim().slice(0, 10) !== next.birthDate.trim().slice(0, 10);
  if (!identityChanged) return;

  const current = readPersistedFunnel(ownerId);
  writePersistedFunnel(
    {
      ...current,
      committedFreeAnswers: null,
      freeResultFingerprint: null,
      draftFreeAnswers: {},
      questionIndex: 0,
    },
    ownerId,
  );
  clearPaidAnswers(ownerId);
}

export type GuestFunnelHandoffOptions = {
  /** True when promoteGuestProfileToClerkUser copied guest → clerk this session. */
  profileHandoffApplied?: boolean;
};

/**
 * Copy guest scoped funnel → clerk only after an permitted profile handoff and
 * when clerk partition has no draft/committed/paid answers to overwrite.
 */
export function promoteGuestFunnelToClerkUser(
  clerkUserId: string,
  options?: GuestFunnelHandoffOptions,
): boolean {
  if (!isClient() || !clerkUserId?.trim()) return false;
  const guestKey = resolveFunnelStorageOwnerKey(null);
  const clerkKey = resolveFunnelStorageOwnerKey(clerkUserId);
  if (guestKey === clerkKey) return false;

  if (!guestScopedFunnelBlobExists(guestKey)) return false;

  const guestBasic = readBasicInfo(null);
  const clerkBasic = readBasicInfo(clerkUserId);
  if (!guestBasic || !clerkBasic) return false;
  if (
    guestBasic.nickname !== clerkBasic.nickname ||
    guestBasic.birthDate !== clerkBasic.birthDate
  ) {
    return false;
  }

  const guestPersisted = readEffectivePersistedFunnel(null);
  const clerkPersisted = readPersistedFunnel(clerkUserId);
  if (funnelsEqual(guestPersisted, clerkPersisted)) return true;

  const clerkPaid = readPaidAnswers(clerkUserId);
  if (Object.keys(clerkPaid).length > 0) return false;
  if (
    clerkPersisted.committedFreeAnswers &&
    Object.keys(clerkPersisted.committedFreeAnswers).length > 0
  ) {
    return false;
  }
  if (Object.keys(clerkPersisted.draftFreeAnswers).length > 0) return false;

  if (options?.profileHandoffApplied !== true) return false;

  const hasGuestData =
    Object.keys(guestPersisted.draftFreeAnswers).length > 0 ||
    Boolean(guestPersisted.committedFreeAnswers);
  if (!hasGuestData) return false;

  if (guestPersisted.committedFreeAnswers) {
    const fp = buildFreeResultFingerprint(guestBasic, guestPersisted.committedFreeAnswers);
    if (guestPersisted.freeResultFingerprint !== fp) return false;
  }

  writePersistedFunnel(guestPersisted, clerkUserId);
  const guestPaid = readPaidAnswers(null);
  if (Object.keys(guestPaid).length > 0) {
    writePaidAnswers(guestPaid, clerkUserId);
  }
  return true;
}

export function exposeFunnelDebug(payload: {
  generationCount: number;
  stage: SelfFunnelStage;
  analyticsCompletionCount?: number;
}): void {
  if (!isClient()) return;
  try {
    (window as unknown as { __m55SelfFunnelDebug?: unknown }).__m55SelfFunnelDebug = payload;
  } catch {
    /* no-op */
  }
}

export function paidAnswersAreComplete(ownerId?: string | null): boolean {
  return isPaidAnswerSetComplete(readPaidAnswers(ownerId));
}

const PREMIUM_FREE_RESULT_STAGES = new Set<SelfFunnelStage>([
  'FREE_RESULT_READY',
  'PAID_QUESTIONS_IN_PROGRESS',
  'PAID_QUESTIONS_COMPLETE',
  'PLAN_SELECTION',
]);

/** Authoritative free-result prerequisite for Premium intro/context (owner-scoped). */
export function readPremiumFreeResultPrerequisite(
  ownerId: string | null | undefined,
): {
  profile: BirthProfile;
  basic: SelfFunnelBasicInfo;
  committedAnswers: Record<string, string>;
} | null {
  if (!isClient()) return null;
  const profile = ProfileRepository.get(ownerId ?? null);
  if (!isValidBasicInfo(profile)) return null;
  const basic = {
    nickname: profile.nickname.trim(),
    birthDate: profile.birthDate.trim().slice(0, 10),
  };
  const persisted = readEffectivePersistedFunnel(ownerId ?? null);
  const answers = persisted.committedFreeAnswers;
  if (!answers || !isCompleteFreeAnswerSet(answers)) return null;
  if (
    !persisted.freeResultFingerprint ||
    persisted.freeResultFingerprint !== buildFreeResultFingerprint(basic, answers)
  ) {
    return null;
  }
  const stage = resolveSelfFunnelStage({
    basicInfo: basic,
    draftFreeAnswers: persisted.draftFreeAnswers,
    committedFreeAnswers: answers,
    freeResultFingerprint: persisted.freeResultFingerprint,
    paidAnswers: readPaidAnswers(ownerId ?? null),
  });
  if (!PREMIUM_FREE_RESULT_STAGES.has(stage)) return null;
  return { profile, basic, committedAnswers: answers };
}

export function hydratePaidQuestionnaireUiState(
  ownerId?: string | null,
  storedOverride?: Record<string, string>,
): {
  answers: Record<string, string>;
  phase: 'question' | 'review';
  questionIndex: number;
} {
  const stored = storedOverride ?? readPaidAnswers(ownerId);
  if (isPaidAnswerSetComplete(stored)) {
    return {
      answers: stored,
      phase: 'review',
      questionIndex: Math.max(PAID_QUESTION_IDS.length - 1, 0),
    };
  }
  if (Object.keys(stored).length > 0) {
    let questionIndex = 0;
    for (let i = 0; i < PAID_QUESTION_IDS.length; i++) {
      if (!stored[PAID_QUESTION_IDS[i]!]) {
        questionIndex = i;
        break;
      }
    }
    return { answers: stored, phase: 'question', questionIndex };
  }
  return { answers: {}, phase: 'question', questionIndex: 0 };
}
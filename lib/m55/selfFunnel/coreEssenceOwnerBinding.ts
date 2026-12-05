import {
  buildFreeResultFingerprint,
  isValidBasicInfo,
  type SelfFunnelBasicInfo,
} from './selfFunnelRuntimeState';
import { isCompleteFreeAnswerSet } from '../freeResult/ensureFreeAnswerSetCompleteV1';

/** Panel/runtime: funnel state is bound to this storage partition key. */
export function isOwnerFunnelBound(
  boundOwnerKey: string | null,
  currentOwnerKey: string,
  hydrated: boolean,
): boolean {
  return hydrated && boundOwnerKey !== null && boundOwnerKey === currentOwnerKey;
}

export type ProfileIntakeSaveOperation = {
  ownerKey: string;
  ownerTransitionEpoch: number;
};

export type ProfileIntakeSaveGateSnapshot = {
  authLoaded: boolean;
  hydrated: boolean;
  ownerRebinding: boolean;
  ownerFunnelBound: boolean;
  boundOwnerKey: string | null;
  ownerKey: string;
  ownerTransitionEpoch: number;
  ownerId: string | null;
};

/** Profile intake persistence matches resolved Clerk owner partition. */
export function isProfileIntakeSaveAuthorized(input: {
  authLoaded: boolean;
  hydrated: boolean;
  ownerRebinding: boolean;
  boundOwnerKey: string | null;
  ownerKey: string;
}): boolean {
  if (!input.authLoaded || !input.hydrated || input.ownerRebinding) return false;
  return input.boundOwnerKey === input.ownerKey;
}

/** Immutable profile save operation — commit must compare frozen op vs current gate, not stale booleans. */
export function isProfileIntakeSaveOperationAuthorized(
  operation: ProfileIntakeSaveOperation,
  current: ProfileIntakeSaveGateSnapshot,
): boolean {
  if (!isProfileIntakeSaveAuthorized(current)) return false;
  if (!current.ownerFunnelBound) return false;
  return (
    operation.ownerKey === current.ownerKey &&
    operation.ownerTransitionEpoch === current.ownerTransitionEpoch
  );
}

export function isOwnerRebinding(
  boundOwnerKey: string | null,
  currentOwnerKey: string,
  hydrated: boolean,
): boolean {
  return hydrated && boundOwnerKey !== null && boundOwnerKey !== currentOwnerKey;
}

/** Committed answers may drive composition/result only when fingerprint matches current basic info. */
export function answersAuthorizedForResult(
  basic: SelfFunnelBasicInfo,
  committedAnswers: Record<string, string>,
  persistedFingerprint: string | null,
): boolean {
  if (!isValidBasicInfo(basic)) return false;
  if (!isCompleteFreeAnswerSet(committedAnswers)) return false;
  if (!persistedFingerprint) return false;
  return persistedFingerprint === buildFreeResultFingerprint(basic, committedAnswers);
}

export type OwnerRevealOperation = {
  ownerKey: string;
  ownerTransitionEpoch: number;
};

export type OwnerBoundSnapshot<T> = T & { ownerKey: string };

export function resolveOwnerBoundSnapshot<T>(
  snapshot: OwnerBoundSnapshot<T> | null,
  currentOwnerKey: string | null,
  authReady: boolean,
): T | null {
  if (!authReady || !currentOwnerKey || !snapshot) return null;
  if (snapshot.ownerKey !== currentOwnerKey) return null;
  return snapshot;
}

/** Immutable reveal operation — callback must compare against its frozen operation, not shared refs. */
export function isOwnerRevealOperationAuthorized(
  operation: OwnerRevealOperation,
  current: {
    ownerFunnelBound: boolean;
    boundOwnerKey: string | null;
    ownerKey: string;
    ownerTransitionEpoch: number;
  },
): boolean {
  if (!current.ownerFunnelBound || current.boundOwnerKey !== current.ownerKey) return false;
  return (
    operation.ownerKey === current.ownerKey &&
    operation.ownerTransitionEpoch === current.ownerTransitionEpoch
  );
}

export function mayBuildPersonalComposition(input: {
  ownerFunnelBound: boolean;
  sealedReady: boolean;
  questionnaireDone: boolean;
  answersAuthorized: boolean;
}): boolean {
  if (!input.ownerFunnelBound || !input.sealedReady) return false;
  if (!input.questionnaireDone) return false;
  return input.answersAuthorized;
}
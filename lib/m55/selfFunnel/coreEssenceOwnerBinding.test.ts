import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  answersAuthorizedForResult,
  isOwnerFunnelBound,
  isOwnerRebinding,
  isOwnerRevealOperationAuthorized,
  isProfileIntakeSaveAuthorized,
  isProfileIntakeSaveOperationAuthorized,
  mayBuildPersonalComposition,
  resolveOwnerBoundSnapshot,
  type OwnerBoundSnapshot,
} from './coreEssenceOwnerBinding';
import { buildFreeResultFingerprint } from './selfFunnelRuntimeState';

const BASIC = { nickname: 'mi', birthDate: '1992-12-19' };
const ANSWERS = {
  'free.start_style': 'free.start_style.map_first',
  'free.decision_style': 'free.decision_style.sort_first',
  'free.recovery_style': 'free.recovery_style.pause_short',
  'free.distance_style': 'free.distance_style.middle_steady',
  'free.change_style': 'free.change_style.observe_first',
  'free.primary_theme': 'free.primary_theme.work',
};

describe('coreEssenceOwnerBinding', () => {
  it('detects rebounding vs bound owner funnel', () => {
    assert.equal(isOwnerRebinding('guest', 'clerk', true), true);
    assert.equal(isOwnerFunnelBound('guest', 'guest', true), true);
    assert.equal(isOwnerFunnelBound('guest', 'clerk', true), false);
  });

  it('gates composition on fingerprint authorization', () => {
    const fp = buildFreeResultFingerprint(BASIC, ANSWERS);
    assert.equal(answersAuthorizedForResult(BASIC, ANSWERS, fp), true);
    assert.equal(answersAuthorizedForResult(BASIC, ANSWERS, 'wrong'), false);
    assert.equal(
      mayBuildPersonalComposition({
        ownerFunnelBound: true,
        sealedReady: true,
        questionnaireDone: true,
        answersAuthorized: true,
      }),
      true,
    );
    assert.equal(
      mayBuildPersonalComposition({
        ownerFunnelBound: false,
        sealedReady: true,
        questionnaireDone: true,
        answersAuthorized: true,
      }),
      false,
    );
  });

  it('immutable reveal operation blocks stale owner callback after transition', () => {
    const staleOp = { ownerKey: 'owner-a', ownerTransitionEpoch: 2 };
    assert.equal(
      isOwnerRevealOperationAuthorized(staleOp, {
        ownerFunnelBound: true,
        boundOwnerKey: 'owner-a',
        ownerKey: 'owner-a',
        ownerTransitionEpoch: 3,
      }),
      false,
    );
    assert.equal(
      isOwnerRevealOperationAuthorized(
        { ownerKey: 'owner-b', ownerTransitionEpoch: 0 },
        {
          ownerFunnelBound: true,
          boundOwnerKey: 'owner-b',
          ownerKey: 'owner-b',
          ownerTransitionEpoch: 0,
        },
      ),
      true,
    );
    assert.equal(
      isOwnerRevealOperationAuthorized(staleOp, {
        ownerFunnelBound: true,
        boundOwnerKey: 'owner-b',
        ownerKey: 'owner-b',
        ownerTransitionEpoch: 1,
      }),
      false,
    );
  });

  it('stale profile intake operation is rejected against current gate', () => {
    const staleOp = { ownerKey: 'guest-key', ownerTransitionEpoch: 0 };
    const currentGate = {
      authLoaded: true,
      hydrated: true,
      ownerRebinding: false,
      ownerFunnelBound: true,
      boundOwnerKey: 'guest-key',
      ownerKey: 'guest-key',
      ownerTransitionEpoch: 1,
      ownerId: 'device-1',
    };
    assert.equal(isProfileIntakeSaveOperationAuthorized(staleOp, currentGate), false);
    assert.equal(
      isProfileIntakeSaveOperationAuthorized(
        { ownerKey: 'guest-key', ownerTransitionEpoch: 1 },
        currentGate,
      ),
      true,
    );
    assert.equal(
      isProfileIntakeSaveOperationAuthorized(staleOp, {
        ...currentGate,
        ownerKey: 'clerk-b',
        boundOwnerKey: 'clerk-b',
      }),
      false,
    );
  });

  it('profile intake save requires resolved auth and bound owner partition', () => {
    assert.equal(
      isProfileIntakeSaveAuthorized({
        authLoaded: false,
        hydrated: true,
        ownerRebinding: false,
        boundOwnerKey: 'guest-key',
        ownerKey: 'guest-key',
      }),
      false,
    );
    assert.equal(
      isProfileIntakeSaveAuthorized({
        authLoaded: true,
        hydrated: true,
        ownerRebinding: false,
        boundOwnerKey: 'guest-key',
        ownerKey: 'guest-key',
      }),
      true,
    );
    assert.equal(
      isProfileIntakeSaveAuthorized({
        authLoaded: true,
        hydrated: true,
        ownerRebinding: true,
        boundOwnerKey: 'a',
        ownerKey: 'b',
      }),
      false,
    );
  });

  it('resolveOwnerBoundSnapshot returns null on owner mismatch at render', () => {
    const snap: OwnerBoundSnapshot<{ title: string }> = {
      ownerKey: 'owner-a',
      title: 'foreign',
    };
    assert.equal(resolveOwnerBoundSnapshot(snap, 'owner-b', true), null);
    assert.equal(resolveOwnerBoundSnapshot(snap, 'owner-a', true)?.title, 'foreign');
    assert.equal(resolveOwnerBoundSnapshot(snap, 'owner-a', false), null);
  });
});
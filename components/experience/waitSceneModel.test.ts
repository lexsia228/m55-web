import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  WAIT_SCENE_LIGHT_PASS_CAP,
  canShowFinishedLook,
  nextLightPassCount,
  resolveWaitScenePhase,
  shouldScheduleAnotherLightPass,
  waitSceneKindIndex,
} from './waitSceneModel';

describe('waitSceneModel', () => {
  it('maps the five approved scenes', () => {
    assert.equal(waitSceneKindIndex('self-free'), 0);
    assert.equal(waitSceneKindIndex('self-premium'), 1);
    assert.equal(waitSceneKindIndex('pair-free'), 2);
    assert.equal(waitSceneKindIndex('pair-premium'), 3);
    assert.equal(waitSceneKindIndex('additional-reading'), 4);
  });

  it('shows the finished look only after real completion', () => {
    assert.equal(resolveWaitScenePhase({ finished: false, started: true }), 'hold');
    assert.equal(canShowFinishedLook('hold'), false);
    assert.equal(resolveWaitScenePhase({ finished: true, started: true }), 'done');
    assert.equal(canShowFinishedLook('done'), true);
  });

  it('does not invent progress while payment is still being checked', () => {
    assert.equal(resolveWaitScenePhase({ finished: false, pay: true }), 'pay');
    assert.equal(canShowFinishedLook('pay'), false);
  });

  it('caps light passes and then rests', () => {
    let count = 0;
    for (let i = 0; i < 30; i += 1) count = nextLightPassCount(count);
    assert.equal(count, WAIT_SCENE_LIGHT_PASS_CAP);
    assert.equal(shouldScheduleAnotherLightPass(count), false);
  });
});

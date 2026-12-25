import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { ProfileRepository } from '../../soul/profile';
import { ensureSealedCoreResult } from '../coreResult/store';
import { resetCalendarBundleCacheForTests } from '../calendar/loadCalendarBundle';
import { PAID_QUESTION_IDS } from '../individualization/answerIdMapsV1';
import {
  commitFreeResult,
  emptyPersistedFunnel,
} from './selfFunnelRuntimeState';
import {
  hydratePaidQuestionnaireUiState,
  readPremiumFreeResultPrerequisite,
  writePaidAnswers,
  writePersistedFunnel,
} from './selfFunnelClientStore';

const DEVICE = 'premium-owner-device';
const CLERK_A = 'user_premium_a';
const CLERK_B = 'user_premium_b';
const BASIC_A = { nickname: 'owner-a', birthDate: '1991-03-10' };
const BASIC_B = { nickname: 'owner-b', birthDate: '1984-07-22' };
const FREE_ANSWERS = {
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
}

function seedFreeResult(ownerId: string | null, basic: typeof BASIC_A): void {
  ProfileRepository.save(ownerId, basic);
  const committed = commitFreeResult(emptyPersistedFunnel(), basic, FREE_ANSWERS);
  assert.ok(committed);
  writePersistedFunnel(committed!, ownerId);
  ensureSealedCoreResult(ownerId, basic);
}

describe('Premium owner-scoped continuity', () => {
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

  it('authenticated owner reads own free prerequisite; guest blob does not leak', () => {
    seedFreeResult(null, BASIC_A);
    seedFreeResult(CLERK_A, BASIC_A);
    ProfileRepository.save(CLERK_B, BASIC_B);

    assert.equal(readPremiumFreeResultPrerequisite(CLERK_B), null);
    assert.ok(readPremiumFreeResultPrerequisite(CLERK_A));
    assert.equal(readPremiumFreeResultPrerequisite(null)?.basic.nickname, BASIC_A.nickname);
  });

  it('A review → B partial answers hydrates B as question phase', () => {
    const completePaid = Object.fromEntries(
      PAID_QUESTION_IDS.map((id, i) => [id, `paid.answer.${i}`]),
    ) as Record<string, string>;
    const partialPaid = { [PAID_QUESTION_IDS[0]!]: 'paid.answer.0' };

    writePaidAnswers(completePaid, CLERK_A);
    const review = hydratePaidQuestionnaireUiState(CLERK_A);
    assert.equal(review.phase, 'review');

    writePaidAnswers(partialPaid, CLERK_B);
    const question = hydratePaidQuestionnaireUiState(CLERK_B);
    assert.equal(question.phase, 'question');
    assert.equal(question.questionIndex, 1);
  });

  it('incomplete paid set cannot pass plan gate via hydrate state', () => {
    writePaidAnswers({ [PAID_QUESTION_IDS[0]!]: 'paid.answer.0' }, CLERK_A);
    const ui = hydratePaidQuestionnaireUiState(CLERK_A);
    assert.equal(ui.phase, 'question');
    assert.notEqual(ui.phase, 'review');
  });
});
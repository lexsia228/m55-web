'use client';

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  PAID_QUESTIONNAIRE_COPY_V1,
  type PaidQuestionId,
} from '../../lib/m55/paidResult/questionnaireCopyV1';
import { PAID_QUESTION_IDS } from '../../lib/m55/individualization/answerIdMapsV1';
import {
  DTR_DRAFT_SYNC_USER_COPY,
  getDtrDraftSyncState,
  queueDtrDraftSync,
  retryDtrDraftSync,
  subscribeDtrDraftSync,
} from '../../lib/m55/dtrDraftClientSync';
import { ProfileRepository } from '../../lib/soul/profile';
import { useAuth } from '@clerk/nextjs';
import {
  clearPaidAnswers,
  hydratePaidQuestionnaireUiState,
  readPaidAnswers,
  resolveFunnelStorageOwnerKey,
  writePaidAnswers,
} from '../../lib/m55/selfFunnel/selfFunnelClientStore';
import { sealDtrDraftAuthOwner } from '../../lib/m55/dtrDraftClientSync';
import { sanitizeInProgressPaidAnswers } from '../../lib/m55/commercialUx/assetLedger/legacyPaidQuestionAdapter';
import {
  M55_FUNNEL_EVENTS,
  trackFunnelAction,
  trackFunnelImpressionOnce,
} from '../../lib/m55/privacySafeFunnelAnalytics';
import DtrPaidResultContextStrip from './DtrPaidResultContextStrip';
import SelfPremiumSamplePreview from './SelfPremiumSamplePreview';
import DtrPaidJourneyStepRail from './DtrPaidJourneyStepRail';
import PremiumDecisionSurface from '../experience/PremiumDecisionSurface';
import { PREMIUM_FUNNEL_PAGE_CONTENT as C } from '../../lib/m55/commercialUx/experience/pageContent/premiumFunnelCopy';
import { paidQuestionReportTraceLineJa } from '../../lib/m55/paidResult/paidQuestionReportTraceDisplayV1';
import styles from './DtrPaidDecisionUx.module.css';

type Props = {
  onComplete?: () => void;
};

type Phase = 'question' | 'review' | 'edit';

function isCompletePaidAnswerSet(answers: Record<string, string>): boolean {
  return PAID_QUESTION_IDS.every((id) => Boolean(answers[id]));
}

function labelForAnswer(questionId: PaidQuestionId, answerId: string): string {
  const q = PAID_QUESTIONNAIRE_COPY_V1.find((item) => item.questionId === questionId);
  return q?.choices.find((c) => c.answerId === answerId)?.labelJa ?? '';
}

function indexForQuestionId(questionId: PaidQuestionId): number {
  return PAID_QUESTIONNAIRE_COPY_V1.findIndex((q) => q.questionId === questionId);
}

export default function DtrPaidQuestionnaireLayer({ onComplete }: Props) {
  const { userId, isLoaded } = useAuth();
  const ownerKey = useMemo(
    () => (isLoaded ? resolveFunnelStorageOwnerKey(userId) : null),
    [isLoaded, userId],
  );
  const [boundOwnerKey, setBoundOwnerKey] = useState<string | null>(null);
  const [draftSyncState, setDraftSyncState] = useState(getDtrDraftSyncState);
  const [phase, setPhase] = useState<Phase>('question');
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [hydrated, setHydrated] = useState(false);
  const startFiredRef = useRef(false);
  const ownerBound = hydrated && boundOwnerKey !== null && boundOwnerKey === ownerKey;
  const headingId = useId();
  const total = PAID_QUESTIONNAIRE_COPY_V1.length;
  const current = PAID_QUESTIONNAIRE_COPY_V1[index]!;
  const selected = answers[current.questionId] ?? '';
  const progressLabel = `${index + 1} / ${total}`;
  const isEditingFromReview = phase === 'edit';

  useEffect(() => subscribeDtrDraftSync(setDraftSyncState), []);

  useLayoutEffect(() => {
    if (!isLoaded) {
      sealDtrDraftAuthOwner({ kind: 'UNRESOLVED' });
      return;
    }
    if (!ownerKey) return;
    if (!userId) {
      sealDtrDraftAuthOwner({ kind: 'RESOLVED_GUEST' });
    } else {
      sealDtrDraftAuthOwner({ kind: 'RESOLVED_AUTHENTICATED', ownerId: userId });
    }
    setHydrated(false);
    const raw = readPaidAnswers(userId);
    const { answers: stored, clearedLegacy } = sanitizeInProgressPaidAnswers(raw);
    if (clearedLegacy && Object.keys(stored).length > 0) {
      writePaidAnswers(stored, userId);
    }
    const ui = hydratePaidQuestionnaireUiState(userId, stored);
    setAnswers(ui.answers);
    setPhase(ui.phase);
    setIndex(ui.questionIndex);
    if (!startFiredRef.current) {
      startFiredRef.current = true;
      trackFunnelAction(M55_FUNNEL_EVENTS.paidQuestionnaireStart, 'dtr_paid_questionnaire');
      trackFunnelAction(M55_FUNNEL_EVENTS.paidQuestionsStarted, 'dtr_paid_questionnaire');
    }
    setBoundOwnerKey(ownerKey);
    setHydrated(true);
  }, [isLoaded, ownerKey, userId]);

  function persistAndComplete(merged: Record<string, string>) {
    if (!ownerBound || !isCompletePaidAnswerSet(merged)) return;
    const profile = ProfileRepository.get(userId ?? null);
    if (profile?.birthDate && profile.nickname?.trim()) {
      queueDtrDraftSync(userId ?? null, {
        nickname: profile.nickname.trim(),
        birthDate: profile.birthDate,
        extraJson: { paidAnswerSet: merged },
      });
    }
    writePaidAnswers(merged, userId);
    trackFunnelImpressionOnce(
      M55_FUNNEL_EVENTS.paidQuestionnaireComplete,
      'dtr_paid_questionnaire',
      'dtr-paid-questionnaire-complete',
    );
    trackFunnelImpressionOnce(
      M55_FUNNEL_EVENTS.paidQuestionsCompleted,
      'dtr_paid_questionnaire',
      'dtr-paid-questions-completed',
    );
    setAnswers(merged);
    setPhase('review');
  }

  function mergeCurrentAnswer(): Record<string, string> {
    return { ...answers, [current.questionId]: selected };
  }

  function goNext() {
    if (!ownerBound || !selected) return;
    const merged = mergeCurrentAnswer();
    setAnswers(merged);
    writePaidAnswers(merged, userId);

    if (isEditingFromReview) {
      setPhase('review');
      return;
    }

    if (index >= total - 1) {
      persistAndComplete(merged);
      return;
    }
    setIndex((n) => Math.min(n + 1, total - 1));
  }

  function goBack() {
    if (isEditingFromReview) {
      setPhase('review');
      return;
    }
    setIndex((n) => Math.max(n - 1, 0));
  }

  function openEdit(questionId: PaidQuestionId) {
    setIndex(indexForQuestionId(questionId));
    setPhase('edit');
  }

  function restartFromBeginning() {
    if (!ownerBound) return;
    const confirmed = window.confirm(
      'これまでの回答を消して、最初から回答し直しますか？',
    );
    if (!confirmed) return;
    setAnswers({});
    setIndex(0);
    setPhase('question');
    clearPaidAnswers(userId);
  }

  function goToPlans() {
    if (!ownerBound || phase !== 'review' || !isCompletePaidAnswerSet(answers)) return;
    onComplete?.();
  }

  if (!isLoaded || !hydrated || !ownerBound) {
    return (
      <section className={styles.shell} data-m55-paid-phase="loading" aria-busy="true">
        <p className={styles.lead}>読み込み中…</p>
      </section>
    );
  }

  if (phase === 'review') {
    return (
      <PremiumDecisionSurface stateId="premium.lp.answer_review" testId="m55-premium-experience-review">
        <section
          className={styles.shell}
          data-m55-paid-phase="review"
          data-testid="m55-paid-answer-review"
          aria-labelledby={headingId}
        >
          <DtrPaidJourneyStepRail activeStep={1} />
          <p className={styles.overline}>プレミアムレポートの質問</p>
          <h2 id={headingId} className={styles.title}>
            回答内容を確認
          </h2>
          <p className={styles.reviewStatus} data-testid="m55-paid-review-status">
            {total} / {total} 回答済み
          </p>
          <p className={styles.lead}>{C.answerReviewValueJa}</p>
          <ul className={styles.answerList}>
            {PAID_QUESTIONNAIRE_COPY_V1.map((q) => {
              const answerId = answers[q.questionId] ?? '';
              return (
                <li key={q.questionId} className={styles.answerItem}>
                  <div className={styles.answerRow}>
                    <div className={styles.answerRowBody}>
                      <span className={styles.answerQ}>{q.shortLabelJa}</span>
                      <span className={styles.answerA}>{labelForAnswer(q.questionId, answerId)}</span>
                      {answerId ? (
                        <span className={styles.hint} data-testid={`m55-paid-answer-trace-${q.questionId}`}>
                          {paidQuestionReportTraceLineJa(answerId)}
                        </span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className={styles.answerEditBtn}
                      data-testid={`m55-paid-answer-edit-${q.questionId}`}
                      onClick={() => openEdit(q.questionId)}
                    >
                      変更
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          {userId && draftSyncState.status !== 'idle' ? (
            <div role="status" aria-live="polite" data-testid="m55-draft-sync-status">
              {draftSyncState.status === 'saving' ? (
                <p className={styles.hint}>{DTR_DRAFT_SYNC_USER_COPY.savingJa}</p>
              ) : null}
              {draftSyncState.status === 'saved' ? (
                <p className={styles.hint}>{DTR_DRAFT_SYNC_USER_COPY.savedJa}</p>
              ) : null}
              {draftSyncState.status === 'error' ? (
                <div>
                  <p className={styles.hint}>{DTR_DRAFT_SYNC_USER_COPY.failedJa}</p>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => retryDtrDraftSync(userId ?? null)}
                    data-testid="m55-draft-sync-retry"
                  >
                    {DTR_DRAFT_SYNC_USER_COPY.retryJa}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.commercialPrimaryBtn}
              data-testid="m55-paid-review-continue"
              onClick={goToPlans}
              disabled={!isCompletePaidAnswerSet(answers)}
            >
              {C.reviewContinueJa}
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              data-testid="m55-paid-review-restart"
              onClick={restartFromBeginning}
            >
              最初から回答し直す
            </button>
          </div>
        </section>
      </PremiumDecisionSurface>
    );
  }

  const questionStateId = isEditingFromReview ? 'premium.lp.answer_edit' : 'premium.lp.questions';

  return (
    <PremiumDecisionSurface stateId={questionStateId} testId="m55-premium-experience-questions">
      <section
        className={styles.shell}
        data-m55-paid-phase="question"
        data-testid="m55-paid-questionnaire-active"
        data-m55-paid-answer-edit={isEditingFromReview ? 'true' : undefined}
        data-m55-questionnaire-column="true"
        aria-labelledby={headingId}
      >
        <DtrPaidJourneyStepRail activeStep={0} />
        {index === 0 && !isEditingFromReview ? (
          <DtrPaidResultContextStrip ownerId={userId ?? null} ownerReady={ownerBound} />
        ) : null}
        {index === 0 && !isEditingFromReview ? <SelfPremiumSamplePreview /> : null}
        <div className={styles.progressRow}>
          <p className={styles.overline}>プレミアムレポートの質問</p>
          <span className={styles.progressLabel} aria-live="polite">
            {progressLabel}
          </span>
        </div>
        <div
          className={styles.progressTrack}
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={total}
          aria-valuenow={index + 1}
          aria-label={`質問 ${progressLabel}`}
        >
          <span
            className={styles.progressFill}
            style={{ width: `${((index + 1) / total) * 100}%` }}
          />
        </div>

        <p className={styles.sceneContext} data-testid="m55-premium-scene-context">
          {current.sceneContextJa}
        </p>
        <p className={styles.questionLabel}>{current.shortLabelJa}</p>
        <h2
          id={headingId}
          className={styles.questionTitle}
          data-testid="m55-premium-question-headline"
        >
          {current.questionJa}
        </h2>

        <div className={styles.choices} role="radiogroup" aria-label={current.questionJa}>
          {current.choices.map((choice) => {
            const isSelected = selected === choice.answerId;
            return (
              <button
                key={choice.answerId}
                type="button"
                role="radio"
                aria-checked={isSelected}
                className={`${styles.choice}${isSelected ? ` ${styles.choiceSelected}` : ''}`}
                onClick={() => {
                  const merged = { ...answers, [current.questionId]: choice.answerId };
                  setAnswers(merged);
                  writePaidAnswers(merged, userId);
                }}
              >
                {choice.labelJa}
              </button>
            );
          })}
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={goBack}
            disabled={!isEditingFromReview && index === 0}
          >
            戻る
          </button>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={goNext}
            disabled={!selected}
          >
            {isEditingFromReview
              ? '保存して確認に戻る'
              : index >= total - 1
                ? '回答を確認する'
                : '次へ'}
          </button>
        </div>
      </section>
    </PremiumDecisionSurface>
  );
}

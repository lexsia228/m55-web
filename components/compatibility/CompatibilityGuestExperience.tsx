'use client';

import WaitScene from '../experience/WaitScene';
import { useAuth } from '@clerk/nextjs';
import { FormEvent, useEffect, useMemo, useState, useTransition } from 'react';
import { buildGuestCompatibilityResult } from '../../app/synastry/actions';
import {
  clearPairContinuityForUser,
  persistCompletedPairJourney,
  purgeUnownedPairGuestSession,
  readCompatibilityGuestJourneyV3FromSession,
  readLastCompletedPairJourney,
  readProfileBirthDate,
  resolvePairGuestMountBootstrap,
} from '../../lib/m55/compatibility/pairGuestClientStore';
import {
  backFromGuestQuestionnaire,
  clearGuestRelationStageAnswers,
  clearGuestSessionStorage,
  mergeGuestAnswerSelection,
  prepareGuestSubmitAnswers,
  sanitizeGuestSessionAnswers,
} from '../../lib/m55/compatibility/pairReadingGuestClientSafe';
import {
  COMPATIBILITY_GUEST_SESSION_KEY,
  isCompleteCompatibilityGuestInput,
  isValidCompatibilityRelationStatusId,
  type CompatibilityGuestInput,
  type CompatibilityGuestJourneyV3,
  type CompatibilityPublicResult,
} from '../../lib/m55/compatibility/pairReadingGuestContract';
import { RELATIONSHIP_LOOP_STEP_LABELS } from '../../lib/m55/compatibility/currentContextContract.v1';
import {
  isCompleteCompatibilityCurrentContextV2,
  questionsForRelationStage,
  RELATIONSHIP_LOOP_STEP_LABELS_V2,
  relationshipLoopStepLabelsFor,
  stagePremiumBridgeCopy,
  type CompatibilityCurrentContextAnswersV2,
  type CompatibilityCurrentQuestionIdV2,
} from '../../lib/m55/compatibility/currentContextContract.v2';
import { RELATION_STATUS_CATALOG } from '../../lib/m55/compatibility/pairReadingCatalog.v1';
import type { RelationStatusId } from '../../lib/m55/compatibility/pairReadingTypes';
import { COMPATIBILITY_GUEST_PURCHASE_CTA_JA } from '../../lib/m55/compatibility/compatibilityCommerceAuthority';
import { buildPairDisplayIdentity, isSpecificPairPartnerLabel } from '../../lib/m55/compatibility/pairDisplayIdentity';
import { PAIR_READING_FREE_STRUCTURE_ITEMS } from '../../lib/m55/compatibility/pairReadingPublicStructure';
import {
  M55_FUNNEL_EVENTS,
  trackFunnelAction,
  trackFunnelImpressionOnce,
} from '../../lib/m55/privacySafeFunnelAnalytics';
import PairFreeShareCTA from './PairFreeShareCTA';
import PairSegmentedDobFields from './PairSegmentedDobFields';
import PairManualBlock from '../narrative/PairManualBlock';
import { buildPairFreeInsightSpecV2 } from '../../lib/m55/compatibility/pairFreeInsightSpecV2';
import { resolvePairTraitIdentityV1 } from '../../lib/m55/compatibility/pairTraitIdentityV1';
import { projectCompatibilityFreeNarrativeV1 } from '../../lib/m55/narrative/projectCompatibilityFreeNarrativeV1';
import styles from './CompatibilityGuestExperience.module.css';

const EMPTY_INPUT: CompatibilityGuestInput = { personA: '', personB: '' };

function formatProfileBirthDateDisplay(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  if (!year || !month || !day) return isoDate;
  return `${year}/${month}/${day}`;
}

type JourneyPhase = 'dob' | 'questions' | 'result';
type PartialCurrentContext = Partial<CompatibilityCurrentContextAnswersV2>;

function restoreLegacyV2DobOnly(): CompatibilityGuestInput | null {
  try {
    const raw = sessionStorage.getItem(COMPATIBILITY_GUEST_SESSION_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as { input?: Partial<CompatibilityGuestInput> };
    const input = {
      personA: typeof value.input?.personA === 'string' ? value.input.personA : '',
      personB: typeof value.input?.personB === 'string' ? value.input.personB : '',
    };
    return isCompleteCompatibilityGuestInput(input) ? input : null;
  } catch {
    return null;
  }
}

const BUILD_INTERRUPTED_JA =
  '接続が途切れたため、読み解きを表示できませんでした。入力と回答は残っています。通信を確認して、もう一度お試しください。';

function restoreSessionJourney(): CompatibilityGuestJourneyV3 | null {
  return readCompatibilityGuestJourneyV3FromSession(
    typeof sessionStorage !== 'undefined' ? sessionStorage : null,
  );
}

export type PairGuestPreviewFixture = {
  input: CompatibilityGuestInput;
  relationStatusId: RelationStatusId;
  partnerLabel: string;
  answers: CompatibilityCurrentContextAnswersV2;
  result: CompatibilityPublicResult;
};

export default function CompatibilityGuestExperience({
  commerceEnabled = false,
  previewFixture,
}: {
  commerceEnabled?: boolean;
  previewFixture?: PairGuestPreviewFixture;
}) {
  const isPreviewFixture = Boolean(previewFixture);
  const { userId, isLoaded: authLoaded } = useAuth();
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const profileBirthDate = useMemo(
    () => (authLoaded ? readProfileBirthDate(userId ?? null) : null),
    [authLoaded, userId],
  );
  const [input, setInput] = useState<CompatibilityGuestInput>(previewFixture?.input ?? EMPTY_INPUT);
  const [relationStatusId, setRelationStatusId] = useState<RelationStatusId | ''>(
    previewFixture?.relationStatusId ?? '',
  );
  const [partnerLabel, setPartnerLabel] = useState(previewFixture?.partnerLabel ?? '');
  const [answers, setAnswers] = useState<PartialCurrentContext>(previewFixture?.answers ?? {});
  const [phase, setPhase] = useState<JourneyPhase>(previewFixture ? 'result' : 'dob');
  const [questionIndex, setQuestionIndex] = useState(0);
  const [inQuestionnaire, setInQuestionnaire] = useState(false);
  const [result, setResult] = useState<CompatibilityPublicResult | null>(previewFixture?.result ?? null);
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();
  /** Connection failure only. Inputs and answers stay in place so the same reading can be retried. */
  const [buildInterrupted, setBuildInterrupted] = useState(false);
  const [resultJustCompleted, setResultJustCompleted] = useState(false);
  const complete = isCompleteCompatibilityGuestInput(input, today);
  const questions = useMemo(
    () => (relationStatusId ? questionsForRelationStage(relationStatusId) : []),
    [relationStatusId],
  );

  useEffect(() => {
    if (isPreviewFixture) return;
    if (!authLoaded) return;

    trackFunnelImpressionOnce(
      M55_FUNNEL_EVENTS.compatibilityInputView,
      'compatibility_guest',
      'compatibility-input-view',
    );

    if (userId) {
      purgeUnownedPairGuestSession(
        typeof sessionStorage !== 'undefined' ? sessionStorage : null,
      );
    }

    const bootstrap = resolvePairGuestMountBootstrap({
      clerkUserId: userId ?? null,
      profileBirthDate,
      persistedJourney: userId ? readLastCompletedPairJourney(userId) : null,
      sessionJourney: restoreSessionJourney(),
      legacyDobInput: restoreLegacyV2DobOnly(),
    });

    if (bootstrap.kind === 'restore_result') {
      const restored = bootstrap.journey;
      setInput(restored.input);
      setRelationStatusId(restored.relationStatusId);
      setPartnerLabel(restored.displayIdentity?.partnerLabel === '相手' ? '' : (restored.displayIdentity?.partnerLabel ?? ''));
      setAnswers(restored.answers);
      setInQuestionnaire(true);
      startTransition(async () => {
        const outcome = await buildGuestCompatibilityResult(
          restored.input,
          restored.relationStatusId,
          restored.answers,
        ).catch(() => null);
        if (outcome?.ok) {
          setResult(outcome.value);
          setPhase('result');
          return;
        }
        if (!outcome) {
          setQuestionIndex(
            Math.max(0, questionsForRelationStage(restored.relationStatusId).length - 1),
          );
          setPhase('questions');
          setBuildInterrupted(true);
          setError(BUILD_INTERRUPTED_JA);
        }
      });
      return;
    }

    if (bootstrap.kind === 'legacy_dob') {
      setInput(bootstrap.input);
      setPhase('questions');
      return;
    }

    if (bootstrap.kind === 'profile_only') {
      setInput({ personA: bootstrap.personA, personB: '' });
    }
  }, [authLoaded, isPreviewFixture, profileBirthDate, userId]);

  useEffect(() => {
    if (isPreviewFixture) return;
    if (!result) return;
    trackFunnelImpressionOnce(
      M55_FUNNEL_EVENTS.compatibilityPersonalizedResultView,
      'compatibility_guest',
      'compatibility-personalized-result-view',
    );
    trackFunnelImpressionOnce(
      M55_FUNNEL_EVENTS.compatibilityPersonalizedPaidBridgeView,
      'compatibility_guest',
      'compatibility-personalized-paid-bridge-view',
    );
  }, [isPreviewFixture, result]);

  function updateInput(field: keyof CompatibilityGuestInput, value: string) {
    setInput((current) => ({ ...current, [field]: value }));
    setResult(null);
    setError('');
  }

  function startRelationStage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!complete) {
      setError('二人分の有効な生年月日を入力してください。');
      return;
    }
    if (!isSpecificPairPartnerLabel(partnerLabel)) {
      setError('この二人を区別するため、相手の短い呼び名を入力してください。');
      return;
    }
    setError('');
    setInQuestionnaire(false);
    setPhase('questions');
  }

  function selectRelationStage(stageId: RelationStatusId) {
    setRelationStatusId(stageId);
    setAnswers(clearGuestRelationStageAnswers());
    setQuestionIndex(0);
    setResult(null);
    setError('');
  }

  function startQuestionnaire() {
    if (!relationStatusId) {
      setError('関係の段階を選んでください。');
      return;
    }
    setPhase('questions');
    setQuestionIndex(0);
    setInQuestionnaire(true);
    trackFunnelImpressionOnce(
      M55_FUNNEL_EVENTS.compatibilityQuestionnaireView,
      'compatibility_guest',
      'compatibility-questionnaire-view',
    );
    trackFunnelAction(
      M55_FUNNEL_EVENTS.compatibilityQuestionnaireStart,
      'compatibility_guest',
    );
  }

  function selectAnswer(questionId: CompatibilityCurrentQuestionIdV2, answerId: string) {
    setAnswers((current) => mergeGuestAnswerSelection(current, questionId, answerId));
    setError('');
  }

  function goBack() {
    setBuildInterrupted(false);
    const next = backFromGuestQuestionnaire(inQuestionnaire, questionIndex, answers);
    setInQuestionnaire(next.inQuestionnaire);
    setQuestionIndex(next.questionIndex);
    setAnswers(next.answers);
    if (phase === 'questions' && !inQuestionnaire) {
      setPhase('dob');
    }
  }

  function goNext() {
    if (phase === 'questions' && !inQuestionnaire) {
      if (!relationStatusId) {
        setError('関係の段階を選んでください。');
        return;
      }
      startQuestionnaire();
      return;
    }
    const question = questions[questionIndex]!;
    const selected = answers[question.questionId];
    if (!selected && !question.optional) return;
    if (questionIndex < questions.length - 1) {
      setQuestionIndex((current) => current + 1);
      return;
    }
    if (!relationStatusId || !isCompleteCompatibilityCurrentContextV2(answers, relationStatusId)) {
      setError('現在の二人について、必要な回答を確認してください。');
      return;
    }
    const completeAnswers = prepareGuestSubmitAnswers(
      answers as CompatibilityCurrentContextAnswersV2,
    );
    trackFunnelAction(
      M55_FUNNEL_EVENTS.compatibilityQuestionnaireComplete,
      'compatibility_guest',
    );
    setError('');
    setBuildInterrupted(false);
    startTransition(async () => {
      const outcome = await buildGuestCompatibilityResult(
        input,
        relationStatusId,
        completeAnswers,
      ).catch(() => null);
      if (!outcome) {
        setBuildInterrupted(true);
        setError(BUILD_INTERRUPTED_JA);
        return;
      }
      if (!outcome.ok) {
        setError(outcome.message);
        return;
      }
      const journey: CompatibilityGuestJourneyV3 = {
        version: 'journey_v3',
        input,
        relationStatusId,
        answers: completeAnswers,
        displayIdentity: buildPairDisplayIdentity(partnerLabel, relationStatusId),
      };
      persistCompletedPairJourney(sessionStorage, userId, journey);
      setAnswers(completeAnswers);
      setResultJustCompleted(true);
      setResult(outcome.value);
      setPhase('result');
    });
  }

  function updateCurrentPair() {
    setPhase('questions');
    setInQuestionnaire(true);
    setQuestionIndex(0);
    setError('');
  }

  function startDifferentPartner() {
    clearPairContinuityForUser(userId, sessionStorage);
    try {
      clearGuestSessionStorage(sessionStorage);
    } catch {
      /* Clear visible state even when tab storage is unavailable. */
    }
    const ownBirth = profileBirthDate ?? input.personA;
    setInput({ personA: ownBirth, personB: '' });
    setRelationStatusId('');
    setAnswers({});
    setResult(null);
    setQuestionIndex(0);
    setInQuestionnaire(false);
    setPhase('dob');
    setError('');
  }

  function handleEditDob() {
    setResult(null);
    setPhase('dob');
    setError('');
  }

  function resetJourney() {
    clearPairContinuityForUser(userId, sessionStorage);
    try {
      clearGuestSessionStorage(sessionStorage);
    } catch {
      /* Reset still clears visible state when tab storage is unavailable. */
    }
    const ownBirth = profileBirthDate ?? '';
    setInput(ownBirth ? { personA: ownBirth, personB: '' } : EMPTY_INPUT);
    setRelationStatusId('');
    setAnswers({});
    setResult(null);
    setQuestionIndex(0);
    setInQuestionnaire(false);
    setPhase('dob');
    setError('');
  }

  const personAFromProfile = Boolean(userId && profileBirthDate && input.personA === profileBirthDate);

  const currentQuestion = questions[questionIndex];
  const selectedAnswer = currentQuestion ? answers[currentQuestion.questionId] ?? '' : '';
  const context = result?.currentContext;
  const pairInsight = useMemo(() => {
    if (phase !== 'result' || !result || !context || !relationStatusId) return null;
    if (!isCompleteCompatibilityCurrentContextV2(answers, relationStatusId)) return null;
    try {
      return buildPairFreeInsightSpecV2({
        answersV2: sanitizeGuestSessionAnswers(
          answers as CompatibilityCurrentContextAnswersV2,
        ),
        pairAxisId: result.pairDerivation.pairAxisId,
        personABirthDate: input.personA,
        personBBirthDate: input.personB,
        personAUsesFirstPerspective: result.pairDerivation.personAUsesFirstPerspective,
        focusLabel: context.focusLabel,
        relationStatusId,
      });
    } catch {
      return null;
    }
  }, [phase, result, context, answers, input.personA, input.personB, relationStatusId]);
  const pairNarrative = pairInsight
    ? projectCompatibilityFreeNarrativeV1({ spec: pairInsight })
    : null;
  const questionTotal = questions.length;
  const loopLabels = relationStatusId
    ? relationshipLoopStepLabelsFor(relationStatusId)
    : RELATIONSHIP_LOOP_STEP_LABELS_V2;
  const premiumBridge = relationStatusId ? stagePremiumBridgeCopy(relationStatusId) : null;
  const pairTraitIdentity = useMemo(() => {
    if (!complete) return null;
    try {
      return resolvePairTraitIdentityV1(input.personA, input.personB);
    } catch {
      return null;
    }
  }, [complete, input.personA, input.personB]);
  const displayIdentity = useMemo(() => {
    if (!relationStatusId) return null;
    return buildPairDisplayIdentity(partnerLabel, relationStatusId);
  }, [partnerLabel, relationStatusId]);

  return (
    <div
      className={styles.page}
      data-m55-visual-subsystem="pair"
      data-m55-preview-fixture={isPreviewFixture ? 'pair_guest_result' : undefined}
    >
      {!isPreviewFixture && phase === 'dob' ? (
      <section
        className={styles.intro}
        aria-labelledby="compatibility-title"
        data-testid="compatibility-dob-step"
      >
        <p className={styles.eyebrow}>二人の関係を読み解く</p>
        <h1 id="compatibility-title">二人の関係を、重なりと違いから読み解きます</h1>
        <p className={styles.lead}>
          良し悪しや点数ではなく、距離・反応・進め方の違いを確認します。
        </p>

        <form className={styles.form} onSubmit={startRelationStage} noValidate>
          <div className={styles.inputGrid}>
            {personAFromProfile ? (
              <div className={styles.inputCard} data-testid="compatibility-person-a-card">
                <span className={styles.inputRole}>あなた</span>
                <span className={styles.inputLabel}>あなたの生年月日</span>
                <div
                  className={styles.profileBirthdateLocked}
                  data-testid="compatibility-profile-birthdate-locked"
                  aria-label={`あなたの生年月日 ${formatProfileBirthDateDisplay(input.personA)}`}
                >
                  <span className={styles.profileBirthdateValue} aria-hidden="true">
                    {formatProfileBirthDateDisplay(input.personA)}
                  </span>
                </div>
                <p className={styles.profileBirthdateNote}>
                  プロフィールの生年月日を使用しています。
                  <br />
                  変更する場合はマイページで編集できます。
                </p>
                <a className={styles.profileBirthdateChangeLink} href="/my">
                  マイページで変更
                </a>
              </div>
            ) : (
              <div className={styles.inputCard}>
                <span data-testid="compatibility-person-a-card" className={styles.inputCardMarker} aria-hidden="true" />
                <span className={styles.inputRole}>あなた</span>
                <span className={styles.inputLabel}>あなたの生年月日</span>
                <PairSegmentedDobFields
                  isoDate={input.personA}
                  onIsoDateChange={(value) => updateInput('personA', value)}
                  ariaLabelPrefix="あなたの生年月日"
                  maxIso={today}
                  enableBirthdayAutocomplete
                />
              </div>
            )}
            <div className={styles.inputCard}>
              <span data-testid="compatibility-person-b-card" className={styles.inputCardMarker} aria-hidden="true" />
              <span className={styles.inputRole}>相手</span>
              <span className={styles.inputLabel}>相手の生年月日</span>
              <PairSegmentedDobFields
                id="compatibility-partner-dob"
                isoDate={input.personB}
                onIsoDateChange={(value) => updateInput('personB', value)}
                ariaLabelPrefix="相手の生年月日"
                maxIso={today}
              />
            </div>
            <div className={styles.inputCard} data-testid="compatibility-partner-name-card">
              <span className={styles.inputLabel}>相手の呼び名</span>
              <input
                id="compatibility-partner-label"
                type="text"
                required
                maxLength={24}
                value={partnerLabel}
                placeholder="例：Aさん、Y"
                autoComplete="off"
                aria-label="相手の呼び名"
                onChange={(event) => setPartnerLabel(event.target.value)}
              />
              <small className={styles.partnerLabelPrivacy}>
                本名は不要です。この二人とレポートを区別するために使い、購入時は非公開レポートの呼び名として保存します。公開シェアには自動で含めません。
              </small>
            </div>
          </div>
          <p className={styles.privacyNote}>
            {userId
              ? 'ログイン中は、この端末に前回の二人の読み解きを保存して再開できます。'
              : '入力はこの結果の組み立てにだけ使い、このタブを閉じると保持されません。'}
          </p>
          <ul
            className={styles.trustStrip}
            data-testid="compatibility-trust-strip"
            aria-label="この読み解きの進め方"
          >
            <li>回答するのはあなた一人です</li>
            <li>相手の本音や性格を当てるものではありません</li>
            <li>このあと、無料の読み解きまで進めます</li>
          </ul>
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          <button className={styles.submit} type="submit" disabled={!complete || isPending}>
            関係の段階を選ぶ
          </button>
        </form>
      </section>
      ) : null}

      {!isPreviewFixture && phase === 'questions' && !inQuestionnaire ? (
        <section
          className={styles.questionnaire}
          aria-labelledby="compatibility-relation-title"
          data-testid="compatibility-relation-step"
        >
          <p className={styles.eyebrow}>今の二人の関係</p>
          <h1 id="compatibility-relation-title" className={styles.questionTitle}>
            今、あなたと関係を知りたい相手の間は、どの段階に近いですか？
          </h1>
          <p className={styles.observationNote}>
            あなた自身の観察として選んでください。相手が回答したものではありません。
          </p>
          <div className={styles.choiceList} role="radiogroup" aria-label="関係の段階">
            {RELATION_STATUS_CATALOG.map((entry) => {
              const selected = relationStatusId === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={selected ? styles.choiceSelected : styles.choice}
                  onClick={() => selectRelationStage(entry.id)}
                >
                  <span>{entry.labelJa}</span>
                  {selected ? <small>選択中</small> : null}
                </button>
              );
            })}
          </div>
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          <div className={styles.questionActions}>
            <button type="button" className={styles.backButton} onClick={goBack} disabled={isPending}>
              戻る
            </button>
            <button
              type="button"
              className={styles.nextButton}
              onClick={goNext}
              disabled={!relationStatusId || isPending}
            >
              今の二人について答える
            </button>
          </div>
        </section>
      ) : null}

      {!isPreviewFixture && phase === 'questions' && inQuestionnaire && currentQuestion ? (
        <section
          className={styles.questionnaire}
          aria-labelledby="compatibility-question-title"
          data-testid="compatibility-question-step"
        >
          <div
            className={
              questionIndex === 0 ? styles.questionPurpose : styles.questionPurposeCompact
            }
          >
            <p className={styles.eyebrow}>今の二人を重ねる</p>
            {questionIndex === 0 ? (
              <>
                <p>
                  選んだ関係の段階に合わせて、今の二人について答えられる質問だけを出します。
                </p>
                <p className={styles.observationNote}>
                  回答するのは、あなたから観察できる二人の間の状況です。相手が回答したものではありません。
                </p>
              </>
            ) : (
              <p className={styles.questionShortLine}>
                同じ生年月日でも、今の距離や会話によって内容が変わります。
              </p>
            )}
          </div>
          <div className={styles.progressRow}>
            <span>整理 {questionIndex + 1}/{questionTotal}</span>
            <div
              className={styles.progressTrack}
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={questionTotal}
              aria-valuenow={questionIndex + 1}
              aria-label={`整理 ${questionIndex + 1}/${questionTotal}`}
            >
              <span style={{ width: `${((questionIndex + 1) / questionTotal) * 100}%` }} />
            </div>
          </div>
          <h1 id="compatibility-question-title" className={styles.questionTitle}>
            {currentQuestion.question}
          </h1>
          {isPending || buildInterrupted ? (
            <div className={styles.buildStage} data-testid="m55-pair-free-wait">
              <WaitScene
                kind="pair-free"
                finished={false}
                paused={buildInterrupted && !isPending}
                label={isPending ? '読み解きを組み立てています' : '接続が途切れました'}
              />
            </div>
          ) : null}
          <div
            className={styles.choiceList}
            role="radiogroup"
            aria-label={currentQuestion.question}
            hidden={isPending}
          >
            {currentQuestion.choices.map((choice) => {
              const selected = selectedAnswer === choice.answerId;
              return (
                <button
                  key={choice.answerId}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={selected ? styles.choiceSelected : styles.choice}
                  onClick={() => selectAnswer(currentQuestion.questionId, choice.answerId)}
                >
                  <span>{choice.label}</span>
                  {selected ? <small>選択中</small> : null}
                </button>
              );
            })}
          </div>
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          <div className={styles.questionActions}>
            <button type="button" className={styles.backButton} onClick={goBack} disabled={isPending}>
              戻る
            </button>
            <button
              type="button"
              className={styles.nextButton}
              onClick={goNext}
              disabled={!selectedAnswer || isPending}
            >
              {questionIndex === questionTotal - 1
                ? isPending
                  ? '読み解きを組み立てています'
                  : buildInterrupted
                    ? 'もう一度読み解く'
                    : '今の二人の読み解きを見る'
                : '次へ'}
            </button>
          </div>
        </section>
      ) : null}

      {phase === 'result' && result && context ? (
        <div className={styles.result} data-testid="compatibility-personalized-result">
          <div className={styles.pairFreeResultColumn}>
          <section
            className={styles.pairResultHero}
            data-testid="m55-pair-relational-grammar"
            aria-labelledby="pair-result-thesis"
            id="pair-free-lead"
          >
            <div className={styles.pairResultCover} aria-hidden>
              <picture>
                <source media="(max-width: 699px)" srcSet="/m55-art/pair-cover-m.webp" />
                <img src="/m55-art/pair-cover.webp" alt="" decoding="async" />
              </picture>
              {resultJustCompleted ? (
                <div className={styles.pairResultFinish}>
                  <WaitScene kind="pair-free" finished label="二人の読み解きができました" />
                </div>
              ) : null}
            </div>
            <p className={styles.eyebrow}>二人の無料読み解き</p>
            {displayIdentity ? (
              <p className={styles.pairIdentityStrip} data-testid="m55-pair-identity-strip">
                <span className={styles.pairIdentityDyad}>
                  あなた × {displayIdentity.partnerLabel}
                </span>
                <span className={styles.pairIdentityRelation}>{displayIdentity.relationLabel}</span>
              </p>
            ) : null}
            <h2 id="pair-result-thesis" className={styles.pairResultThesis} data-testid="m55-pair-result-thesis">
              {pairNarrative?.openingHit.text ?? '今の二人の読み解き'}
            </h2>
            {pairNarrative?.fusedDiscovery?.text ? (
              <p className={styles.pairResultSupport}>{pairNarrative.fusedDiscovery.text}</p>
            ) : (
              <p className={styles.pairResultSupport}>
                資質の違いと、今回の回答から見える今の関係を重ねて読みます。
              </p>
            )}
            {pairTraitIdentity ? (
              <div className={styles.pairTraitBadgeRow} data-testid="m55-pair-trait-badge">
                <span className={styles.pairTraitBadgeItem}>
                  <img
                    className={styles.pairTraitBadgeImage}
                    src={pairTraitIdentity.personA.imagePath}
                    alt=""
                    decoding="async"
                  />
                  <span>{pairTraitIdentity.personA.traitName}</span>
                </span>
                <span className={styles.pairTraitBadgeBridge} aria-hidden>
                  ×
                </span>
                <span className={styles.pairTraitBadgeItem}>
                  <img
                    className={styles.pairTraitBadgeImage}
                    src={pairTraitIdentity.personB.imagePath}
                    alt=""
                    decoding="async"
                  />
                  <span>{pairTraitIdentity.personB.traitName}</span>
                </span>
              </div>
            ) : null}
            {pairNarrative?.trustCue?.text ? (
              <p className={styles.pairResultTrust}>{pairNarrative.trustCue.text}</p>
            ) : null}
          </section>

          <section
            className={styles.pairConvictionStack}
            data-testid="pair-free-conviction-stack"
            aria-labelledby="pair-conviction-title"
          >
            <p className={styles.eyebrow}>無料で見えること</p>
            <h3 id="pair-conviction-title">二人の重なりから、いま起きていることまで</h3>

            <article className={styles.pairConvictionBlock} data-testid="m55-pair-free-overlap">
              <span className={styles.convictionLabel}>二人の重なり</span>
              <p className={styles.convictionBody}>{result.free.overlap}</p>
              {pairInsight?.meshMoment ? (
                <p className={styles.convictionSupport}>{pairInsight.meshMoment}</p>
              ) : null}
            </article>

            <article className={styles.pairConvictionBlock} data-testid="m55-pair-free-difference">
              <span className={styles.convictionLabel}>二人の違い</span>
              <p className={styles.convictionBody}>{result.free.difference}</p>
            </article>

            <article
              className={styles.pairConvictionBlock}
              data-testid="compatibility-current-expression"
            >
              <span className={styles.convictionLabel}>
                {PAIR_READING_FREE_STRUCTURE_ITEMS[1].titleJa}
              </span>
              <p className={styles.glanceLabel} data-testid="compatibility-glance-label">
                {context.glanceLabel}
              </p>
              <p className={styles.convictionBody}>{context.currentExpression}</p>
            </article>

            {pairInsight?.mismatchEntry ? (
              <article className={styles.pairConvictionBlock} data-testid="m55-pair-free-mismatch">
                <span className={styles.convictionLabel}>ズレが始まるところ</span>
                <p className={styles.convictionBody}>{pairInsight.mismatchEntry}</p>
              </article>
            ) : null}

            <section
              className={styles.pairRelationshipFlow}
              data-testid="compatibility-current-loop"
              aria-labelledby="pair-relationship-flow-title"
            >
              <span className={styles.convictionLabel}>
                {PAIR_READING_FREE_STRUCTURE_ITEMS[2].titleJa}
              </span>
              <h4 id="pair-relationship-flow-title" className={styles.flowTitle}>
                この二人では、こういう順番でズレやすい
              </h4>
              <ol className={styles.loopSteps}>
                {context.relationshipLoopSteps.map((step, index) => (
                  <li key={loopLabels[index] ?? RELATIONSHIP_LOOP_STEP_LABELS[index]}>
                    <span className={styles.loopStepLabel}>
                      {loopLabels[index] ?? RELATIONSHIP_LOOP_STEP_LABELS[index]}
                    </span>
                    <p>{step}</p>
                  </li>
                ))}
              </ol>
            </section>

            {(pairInsight?.betweenThem || result.freeTeaser) ? (
              <article className={styles.pairConvictionConclusion} data-testid="m55-pair-free-conclusion">
                <span className={styles.convictionLabel}>ふたりについて</span>
                <p className={styles.convictionBody}>
                  {pairInsight?.betweenThem ?? result.freeTeaser}
                </p>
              </article>
            ) : null}
          </section>

          {pairNarrative ? (
            <PairManualBlock manual={pairNarrative.manualSpec} mode="free-depth" />
          ) : null}

          <section
            className={styles.freeDetail}
            id="compatibility-free-detail"
            aria-labelledby="free-detail-title"
          >
            <p className={styles.eyebrow}>ここまでのまとめ</p>
            <h3 id="free-detail-title">無料で読めるのは、ここまでです</h3>
            <p>{result.freeTeaser}</p>
          </section>

          <section className={styles.paidBridge} aria-labelledby="paid-bridge-title">
            <h3 id="paid-bridge-title">この二人の続きとして読めること</h3>
            <p className={styles.unresolvedQuestion} data-testid="compatibility-premium-unresolved-question">
              {premiumBridge?.unresolvedQuestion}
            </p>
            <p className={styles.deliverableLead}>
              {premiumBridge?.deliverableLead ??
                '続きでは、二人それぞれの見え方から、ズレの入口と戻し方を場面ごとに読みます。'}
            </p>
            <ul className={styles.toolkitTiles} aria-label="レポートで受け取れるもの">
              {(premiumBridge?.groupedOutcomes ?? [
                { title: '見立て', body: '二人それぞれの視点と、すれ違いが始まる場面' },
                { title: '戻し方', body: '戻る順序と、そのまま使える短い言葉' },
                { title: '試し方', body: '小さな実験と、あとで振り返る一問' },
              ]).map((tile) => (
                <li key={tile.title}>
                  <strong>{tile.title}</strong>
                  <span>{tile.body}</span>
                </li>
              ))}
            </ul>
            <h4 className={styles.mappedTitle}>この二人なら、最初に読む場面</h4>
            <div
              className={styles.mappedChapters}
              id="compatibility-mapped-chapters"
            >
              {result.mappedChapters.slice(0, 1).map((chapter) => (
                <article key={chapter.chapterId}>
                  <h4>{chapter.chapterTitle}</h4>
                  <p className={styles.connectionLabel}>今の二人とつながる理由</p>
                  <p>{chapter.currentConnection}</p>
                  <p className={styles.connectionLabel}>ここで受け取れるもの</p>
                  <p className={styles.concreteValue}>{chapter.concreteValue}</p>
                </article>
              ))}
            </div>

            <h4 className={styles.sixTitle} id="compatibility-six-chapters">レポートを使う場面</h4>
            <div className={styles.useCases}>
              {(premiumBridge?.useCases ?? ['会話の前に読む', 'あとで振り返る']).map((label) => (
                <span key={label}>{label}</span>
              ))}
            </div>
            {commerceEnabled ? (
              <div className={styles.commerceOffer}>
                <div>
                  <strong>二人の相性レポート</strong>
                  <span>¥1,480（税込）・買い切り</span>
                  <small>自動更新はありません。購入後はマイページから読み返せます。</small>
                </div>
                {isSpecificPairPartnerLabel(partnerLabel) ? (
                  <a
                    className={styles.purchaseLink}
                    href="/synastry/purchase/confirm"
                    data-testid="m55-pair-premium-primary-cta"
                    onClick={() => {
                      const displayIdentity = buildPairDisplayIdentity(
                        partnerLabel,
                        relationStatusId as RelationStatusId,
                      );
                      persistCompletedPairJourney(sessionStorage, userId, {
                        version: 'journey_v3',
                        input,
                        relationStatusId: relationStatusId as RelationStatusId,
                        answers: answers as CompatibilityCurrentContextAnswersV2,
                        displayIdentity,
                      });
                      trackFunnelAction(
                        M55_FUNNEL_EVENTS.compatibilityPaidBridgeClick,
                        'compatibility_guest',
                      );
                      trackFunnelAction(
                        M55_FUNNEL_EVENTS.compatibilityPersonalizedPaidBridgeClick,
                        'compatibility_guest',
                      );
                    }}
                  >
                    {COMPATIBILITY_GUEST_PURCHASE_CTA_JA}
                  </a>
                ) : (
                  <div className={styles.partnerLabelCompletion}>
                    <label htmlFor="compatibility-legacy-partner-label">相手の短い呼び名</label>
                    <input
                      id="compatibility-legacy-partner-label"
                      type="text"
                      required
                      maxLength={24}
                      value={partnerLabel}
                      placeholder="例：Aさん、Y"
                      autoComplete="off"
                      onChange={(event) => setPartnerLabel(event.target.value)}
                    />
                    <small>本名は不要です。購入した非公開レポートを区別するために保存し、公開シェアには自動で含めません。</small>
                  </div>
                )}
              </div>
            ) : (
              <p className={styles.bridgePending}>
                このレポートは現在準備中です。無料の読み解きは、このままお使いいただけます。
              </p>
            )}
          </section>

          <PairFreeShareCTA
            insight={pairInsight}
            personAStemLaneIndex={pairTraitIdentity?.personA.stemLaneIndex}
            personBStemLaneIndex={pairTraitIdentity?.personB.stemLaneIndex}
          />

          <p className={styles.revisitNote}>
            {userId
              ? 'この端末では、ログイン中に前回の二人の読み解きを保存して再開できます。'
              : 'この結果は、タブを開いている間は同じ内容で読み返せます。'}
          </p>
          <div
            className={styles.resultMaintenanceActions}
            data-testid="m55-pair-result-maintenance-actions"
          >
            <button
              type="button"
              className={styles.backButton}
              onClick={handleEditDob}
              data-testid="m55-pair-edit-dob"
            >
              二人の生年月日を変更する
            </button>
            <button type="button" className={styles.backButton} onClick={updateCurrentPair}>
              今の二人を更新する
            </button>
            <button type="button" className={styles.backButton} onClick={startDifferentPartner}>
              別の相手を見る
            </button>
          </div>
          <button type="button" className={styles.resetJourney} onClick={resetJourney}>
            入力と回答を消して、最初から見る
          </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

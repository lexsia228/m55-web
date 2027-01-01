/**
 * Deterministic paid saved-report chapter bodies from individualization selectors-v1.
 * Uses paidChapterEmphasisIds as composition authority (not chapterBias).
 * Production path — never uses test/fake chapter body generator.
 *
 * Q1 editorial progression:
 *   s1 portrait → s2 mechanism/conditions → s3 expression/load → s4 handling/return
 *
 * Wave 2 completion:
 *   Chapter I opens with birth portrait already joined to current answers.
 *   Chapters II–IV weave answer facts into existing editorial paragraphs.
 *   Answer meaning is also exported for a future Hybrid payload; it is not sent.
 */
import { buildPersonalFreeInsightSpecV2 } from '../freeResult/personalFreeInsightSpecV2';
import type { IndividualizationDraft } from '../individualization/types';
import type { PaidChapterEmphasisIdV1 } from '../individualization/individualizationSelectorTypesV1';
import type { ChapterMaterialPack } from '../dtrPaidChapterMaterialPack';
import type { PaidDtrGeneratedChapterBodies } from '../dtrEngine';
import {
  PAID_CHAPTER_EMPHASIS_COPY_V1,
  PAID_CHAPTER_EMPHASIS_EXPLANATION_V1,
} from './paidChapterEmphasisCopyV1';
import type {
  ChangeTendency,
  DecisionTendency,
  DistanceTendency,
  ExpressionAxisId,
  RecoveryTendency,
  StartTendency,
} from '../individualization/types';

const AXIS_LABEL_JA: Readonly<Record<ExpressionAxisId, string>> = {
  start: '始め方',
  decision: '決め方',
  recovery: '回復の仕方',
  distance: '距離の取り方',
  change: '変化への向き合い方',
};

const START_JA: Readonly<Record<StartTendency, string>> = {
  map: '先に全体を整えてから動く',
  try: '小さく試してから広げる',
  ask: '周囲に確かめてから動く',
};

const DECISION_JA: Readonly<Record<DecisionTendency, string>> = {
  sort: '比べてから決める',
  deadline: '区切りを置いて決める',
  wait: '一度置いてから決める',
};

const DISTANCE_JA: Readonly<Record<DistanceTendency, string>> = {
  close: '近い距離で言葉を交わす',
  middle: '一定の距離を保って関わる',
  solo: '一人の時間で整えてから関わる',
};

const CHANGE_JA: Readonly<Record<ChangeTendency, string>> = {
  observe: 'まず様子を見る',
  adjust: '変わった部分だけ直す',
  rebuild: '前提から組み直す',
};

const RECOVERY_JA: Readonly<Record<RecoveryTendency, string>> = {
  pause: '短く区切って休む',
  shrink: '抱える量を減らす',
  scene: '場面を切り替えて戻る',
};

const WORK_FOCUS_JA: Readonly<Record<string, string>> = {
  'paid.work_focus.priority': '後回しにする作業を先に決める',
  'paid.work_focus.pace': '進め方の速さを生活のリズムに合わせる',
  'paid.work_focus.boundary': '今日はここまで、と範囲を先に置く',
};

const DECISION_FRICTION_JA: Readonly<Record<string, string>> = {
  'paid.decision_friction.too_many': '候補が多いこと',
  'paid.decision_friction.unclear_end': '終わりが見えにくいこと',
  'paid.decision_friction.fear_mistake': '失敗が気になること',
};

const RELATION_FOCUS_JA: Readonly<Record<string, string>> = {
  'paid.relation_focus.words': '感じたことを一つ返す言葉',
  'paid.relation_focus.timing': '結論の前に返すタイミング',
  'paid.relation_focus.recovery': '違和感を小さく外に出すこと',
};

const FATIGUE_SIGNAL_JA: Readonly<Record<string, string>> = {
  'paid.fatigue_signal.after_push': '無理をして押し切ったあと',
  'paid.fatigue_signal.before_start': '着手の前に重さが先に立つとき',
  'paid.fatigue_signal.long_stretch': '休めない続きや切り替えが多いとき',
};

const RECOVERY_SEQUENCE_JA: Readonly<Record<string, string>> = {
  'paid.recovery_sequence.pause_first': '決めごとを減らして休む時間を先に作る',
  'paid.recovery_sequence.small_start': '小さな完了を一つ置いて動きを戻す',
  'paid.recovery_sequence.sort_materials': '比較と区切りを先に置いて材料を並べ直す',
};

const RESTART_CONDITION_JA: Readonly<Record<string, string>> = {
  'paid.restart_condition.overview_first': '全体の図を一度見渡して論点を一本化する',
  'paid.restart_condition.shrink_scope': '今日決める範囲を小さくする',
  'paid.restart_condition.trusted_support': '信頼できる相手に一度話す',
};

/**
 * Answer-derived life-language pack shared by deterministic composition.
 * Hybrid transmission of this pack is not authorized by the current send contract.
 */
export type AnswerDerivedCompositeJaV1 = {
  birthHypothesesJa: string;
  answerFactsJa: string;
  relationsJa: string;
  sceneSwitchesJa: string;
  strengthConditionsJa: string;
  loadConditionsJa: string;
  observedLoadTimingJa: string;
  chosenActionsJa: string;
  decisionFrictionJa: string;
  chosenThemeJa: string;
  integrationCandidatesJa: string;
  chapterDiscoveriesJa: {
    identity: string;
    work: string;
    relation: string;
    handling: string;
  };
  dialogueContractJa: string;
};

export type AnswerDerivedMeaningJaV1 = {
  portraitJa: string;
  workJa: string;
  relationJa: string;
  handlingJa: string;
  workActionJa?: string;
  sharedAxes?: {
    birth: IndividualizationDraft['fingerprint']['dobBase']['axes'];
    answers: IndividualizationDraft['fingerprint']['freeExpression']['axes'];
  };
  chapterInsightsJa?: { work: string; relation: string; handling: string };
  compositeJa?: AnswerDerivedCompositeJaV1;
};

function paidAnswer(draft: IndividualizationDraft, questionId: string): string | null {
  const value = draft.questionnaire.paidAnswerSet?.[questionId];
  return typeof value === 'string' && value.trim() ? value : null;
}

function userChoseTheme(draft: IndividualizationDraft): boolean {
  const primary = draft.fingerprint.freeExpression.primaryReplyTheme;
  const chosenThemeId = draft.questionnaire.freeAnswerSet['free.primary_theme'];
  return (
    chosenThemeId != null &&
    chosenThemeId !== 'free.primary_theme.report_preview' &&
    primary != null &&
    primary !== 'report'
  );
}

function themeLabelJa(draft: IndividualizationDraft): string | null {
  if (!userChoseTheme(draft)) return null;
  const primary = draft.fingerprint.freeExpression.primaryReplyTheme;
  const map: Record<string, string> = {
    work: '仕事・進め方',
    relation: '人との関係',
    fatigue: '疲れ・生活のリズム',
    tendency: '自分の傾向の読み方',
  };
  return primary != null ? (map[primary] ?? null) : null;
}

function alignDivergeCue(draft: IndividualizationDraft): string {
  const align = draft.fingerprint.alignItems[0];
  const diverge = draft.fingerprint.divergeItems[0];
  if (!align && !diverge) return '';

  const cues: string[] = [];
  if (align) {
    cues.push(`${AXIS_LABEL_JA[align.axisId]}の視点では重なりやすい`);
  }
  if (diverge) {
    cues.push(`${AXIS_LABEL_JA[diverge.axisId]}の視点では少しずれる`);
  }
  return cues.length === 2 ? `${cues[0]}一方、${cues[1]}` : (cues[0] ?? '');
}

function portraitSwitchSentence(draft: IndividualizationDraft): string {
  const axes = draft.fingerprint.freeExpression.axes;
  const dob = draft.fingerprint.dobBase.axes;
  const answerStart = START_JA[axes.start];
  const answerChange = CHANGE_JA[axes.change];
  const birthStart = START_JA[dob.start];
  const birthChange = CHANGE_JA[dob.change];
  const startDiff = dob.start !== axes.start;
  const changeDiff = dob.change !== axes.change;
  const scene = `着手の場面では「${answerStart}」動きが出やすく、予定が変わった場面では「${answerChange}」動きが出やすいです。`;
  if (!startDiff && !changeDiff) {
    return `${scene}いまの回答でも、始め方と変化への向き合い方は基調と同じ方向に出やすいです。`;
  }
  const notes: string[] = [];
  if (startDiff) {
    notes.push(
      `生年月日から置く基調では始め方が「${birthStart}」寄りでも、いまの回答では「${answerStart}」が先に立ちます`,
    );
  }
  if (changeDiff) {
    notes.push(
      `変化への向き合い方は、基調では「${birthChange}」寄りでも、いまの回答では「${answerChange}」が先に立ちます`,
    );
  }
  return `${scene}${notes.join('。')}。一見違う動きは、場面が切り替わったときの出方として読みます。`;
}

function workMeaningJa(draft: IndividualizationDraft): string {
  const axes = draft.fingerprint.freeExpression.axes;
  const friction =
    DECISION_FRICTION_JA[paidAnswer(draft, 'paid.decision_friction') ?? ''] ?? '判断が止まりやすい条件';
  return `着手は「${START_JA[axes.start]}」、判断は「${DECISION_JA[axes.decision]}」。迷いの条件は「${friction}」。`;
}

function relationMeaningJa(draft: IndividualizationDraft): string {
  const axes = draft.fingerprint.freeExpression.axes;
  const focusId = paidAnswer(draft, 'paid.relation_focus');
  const relation = RELATION_FOCUS_JA[focusId ?? ''];
  const focusNote =
    focusId === 'paid.relation_focus.words'
      ? '（自分の観察や反応を短く共有する一手）'
      : focusId === 'paid.relation_focus.timing'
        ? '（結論の前に短い返答を置く順番）'
        : '';
  const distance = `人との関わりでは「${DISTANCE_JA[axes.distance]}」。`;
  return relation ? `${distance}焦点は「${relation}」${focusNote}。` : distance;
}

function handlingMeaningJa(draft: IndividualizationDraft): string {
  const axes = draft.fingerprint.freeExpression.axes;
  const signalId = paidAnswer(draft, 'paid.fatigue_signal');
  const signal = FATIGUE_SIGNAL_JA[signalId ?? ''];
  const rest = RECOVERY_SEQUENCE_JA[paidAnswer(draft, 'paid.recovery_sequence') ?? ''];
  const restartId = paidAnswer(draft, 'paid.restart_condition');
  const restart = RESTART_CONDITION_JA[restartId ?? ''];
  const restartNote = restartId === 'paid.restart_condition.overview_first'
    ? '（全体を見渡したうえで論点を一つに絞る）'
    : '';
  return [
    signal ? `負荷の時点「${signal}」。` : '',
    `普段の回復「${RECOVERY_JA[axes.recovery]}」。`,
    rest ? `休息への手順「${rest}」。` : '',
    restart ? `休んだ後の再開条件「${restart}」${restartNote}。` : '',
  ].join('');
}

function unusedAxisRelationJa(draft: IndividualizationDraft): string {
  const axes = draft.fingerprint.freeExpression.axes;
  const dob = draft.fingerprint.dobBase.axes;
  const covered = new Set<ExpressionAxisId>([
    'start',
    'change',
    draft.fingerprint.alignItems[0]?.axisId,
    draft.fingerprint.divergeItems[0]?.axisId,
  ].filter((axis): axis is ExpressionAxisId => Boolean(axis)));
  const labels: Record<Exclude<ExpressionAxisId, 'start' | 'change'>, (value: string) => string> = {
    decision: (value) => DECISION_JA[value as DecisionTendency],
    recovery: (value) => RECOVERY_JA[value as RecoveryTendency],
    distance: (value) => DISTANCE_JA[value as DistanceTendency],
  };
  const notes: string[] = [];
  for (const axis of ['decision', 'distance', 'recovery'] as const) {
    if (covered.has(axis)) continue;
    const birth = labels[axis](dob[axis]);
    const answer = labels[axis](axes[axis]);
    if (dob[axis] === axes[axis]) {
      notes.push(`${AXIS_LABEL_JA[axis]}は、基調と今の回答が同じ方向です（「${answer}」）`);
    } else {
      notes.push(
        `${AXIS_LABEL_JA[axis]}は、基調では「${birth}」寄りでも、いまの回答では「${answer}」が先に立ちます`,
      );
    }
  }
  return notes.length ? `${notes.join('。')}。` : '';
}

function portraitMeaningJa(draft: IndividualizationDraft): string {
  const cueText = alignDivergeCue(draft);
  const theme = themeLabelJa(draft);
  const themeSentence = theme
    ? `いま確かめたい入口は、「${theme}」に近いところです。`
    : 'いまの入口は、いま表に出ている動き方から置きます。';
  const cueSentence = cueText
    ? `このレポートで生年月日から置く基調と、今の回答を分けて見ると、${cueText}ことが手がかりになります。`
    : '';
  return `${cueSentence}${portraitSwitchSentence(draft)}${unusedAxisRelationJa(draft)}${themeSentence}`;
}

/** Birth-start bridge for II work actions — keeps the same answer meaning. */
function birthStartBridgeJa(draft: IndividualizationDraft, actionCoreJa: string): string {
  const axes = draft.fingerprint.freeExpression.axes;
  const dob = draft.fingerprint.dobBase.axes;
  if (dob.start === axes.start) {
    return `いまは「${START_JA[axes.start]}」順番が先に立つので、${actionCoreJa}`;
  }
  return `生年月日から置く始め方の基調は「${START_JA[dob.start]}」寄りでも、いま先に立つのは「${START_JA[axes.start]}」で、${actionCoreJa}`;
}

/** Birth-distance bridge for III — same answer focus, individualized posture. */
function birthDistanceBridgeJa(draft: IndividualizationDraft): string {
  const axes = draft.fingerprint.freeExpression.axes;
  const dob = draft.fingerprint.dobBase.axes;
  if (dob.distance === axes.distance) {
    return `いまの関わりは「${DISTANCE_JA[axes.distance]}」側に出やすいので、`;
  }
  return `生年月日から置く距離の基調は「${DISTANCE_JA[dob.distance]}」寄りでも、いま先に出るのは「${DISTANCE_JA[axes.distance]}」で、`;
}

/** Birth-decision relation for II — same judgment meaning, individualized baseline. */
function birthDecisionRelationJa(draft: IndividualizationDraft): string {
  const axes = draft.fingerprint.freeExpression.axes;
  const dob = draft.fingerprint.dobBase.axes;
  if (dob.decision === axes.decision) {
    return `決め方は、基調と今の回答が同じ方向です（「${DECISION_JA[axes.decision]}」）。`;
  }
  return `生年月日から置く決め方の基調は「${DECISION_JA[dob.decision]}」寄りでも、いまの判断では「${DECISION_JA[axes.decision]}」が先に立ちます。`;
}

/** Birth-recovery relation for IV — same handling meaning, individualized baseline. */
function birthRecoveryRelationJa(draft: IndividualizationDraft): string {
  const axes = draft.fingerprint.freeExpression.axes;
  const dob = draft.fingerprint.dobBase.axes;
  if (dob.recovery === axes.recovery) {
    return `回復の仕方は、基調と今の回答が同じ方向です（「${RECOVERY_JA[axes.recovery]}」）。`;
  }
  return `生年月日から置く回復の基調は「${RECOVERY_JA[dob.recovery]}」寄りでも、いまの回答では「${RECOVERY_JA[axes.recovery]}」が先に立ちます。`;
}

function birthHypothesesJa(draft: IndividualizationDraft): string {
  const dob = draft.fingerprint.dobBase.axes;
  return `始め方の基調は「${START_JA[dob.start]}」、決め方の基調は「${DECISION_JA[dob.decision]}」、距離の基調は「${DISTANCE_JA[dob.distance]}」、変化への基調は「${CHANGE_JA[dob.change]}」、回復の基調は「${RECOVERY_JA[dob.recovery]}」。`;
}

function answerFactsJa(draft: IndividualizationDraft): string {
  const axes = draft.fingerprint.freeExpression.axes;
  return `いまの回答では、着手は「${START_JA[axes.start]}」、判断は「${DECISION_JA[axes.decision]}」、距離は「${DISTANCE_JA[axes.distance]}」、変化は「${CHANGE_JA[axes.change]}」、回復は「${RECOVERY_JA[axes.recovery]}」。`;
}

function groundedIntegrationCandidatesJa(draft: IndividualizationDraft): string {
  const { dobBase, freeExpression } = draft.fingerprint;
  const birth = dobBase.axes;
  const answer = freeExpression.axes;
  const starting = `着手では「${START_JA[answer.start]}」、予定が変わった場面では「${CHANGE_JA[answer.change]}」という回答が並ぶ。場面が変われば、先に取る動きも変わり得る。`;
  const choosing = `「${START_JA[answer.start]}」という動き出し方と、「${DECISION_JA[answer.decision]}」という決め方が共存する。動き出す時点と、判断がまとまる時点は分けて描ける。`;
  const birthComparison = birth.start === answer.start
    ? `着手は出生仮説と回答が「${START_JA[answer.start]}」で重なる。`
    : `着手の出生仮説は「${START_JA[birth.start]}」寄りで、今の回答は「${START_JA[answer.start]}」。二つの情報の違いとして扱う。`;
  const recoveryContrast = `人と関わる距離の答えは「${DISTANCE_JA[answer.distance]}」、回復の答えは「${RECOVERY_JA[answer.recovery]}」。人と過ごす場面と、自分を整える場面では、別の手がかりが選ばれている。`;
  const changeHypothesis = birth.change === answer.change
    ? `予定変更への「${CHANGE_JA[answer.change]}」は出生仮説と回答の双方にある。新しく始める場面とは別に、途中の変化をどう受け取るかを描ける。`
    : `予定変更では出生仮説の「${CHANGE_JA[birth.change]}」と回答の「${CHANGE_JA[answer.change]}」が異なる。例えば身近な約束が変わった場面では、本人が選んだ対応を描き、別の対応は仮説の幅として残せる。`;
  return `${starting}${choosing}${birthComparison}${changeHypothesis}${recoveryContrast}`;
}

function compositeChapterDiscoveriesJa(draft: IndividualizationDraft): AnswerDerivedCompositeJaV1['chapterDiscoveriesJa'] {
  const { dobBase, freeExpression } = draft.fingerprint;
  const birth = dobBase.axes;
  const answer = freeExpression.axes;
  const friction = DECISION_FRICTION_JA[paidAnswer(draft, 'paid.decision_friction') ?? ''];
  const relation = RELATION_FOCUS_JA[paidAnswer(draft, 'paid.relation_focus') ?? ''];
  const recovery = RECOVERY_SEQUENCE_JA[paidAnswer(draft, 'paid.recovery_sequence') ?? ''];
  const restart = RESTART_CONDITION_JA[paidAnswer(draft, 'paid.restart_condition') ?? ''];
  return {
    identity: birth.start === answer.start
      ? '始め方に共通する輪郭を軸に、予定が変わった場面では別の選び方が出る余地を描く。'
      : '自然に取りやすい始め方と、今選んだ入り方を分ける。場面が違えば両方が役立ち得る。',
    work: friction === DECISION_FRICTION_JA['paid.decision_friction.too_many']
      ? '比較そのものが仕事になるほど候補がある場面では、見比べる条件と、どこまで扱うかの境界を別に置ける。'
      : friction
      ? '迷いを性格に還元せず、どんな選択肢の並びで判断しづらくなるかと、本人の一手がどこを変えるかを結ぶ。'
      : '始めるための判断と、選択を確定する判断は分けて考えられる。',
    relation: (birth.distance === answer.distance
      ? '関わりやすい距離が重なる場面で、本人が何を言葉にするかを見せる。'
      : '人と関わるときの距離と、一人で整えるための距離は、別の場面で共存し得る。') +
      (relation ? '言葉の具体例は本人が選んだ焦点に沿わせる。' : ''),
    handling: recovery || restart
      ? '負担に気づく時点と、休息や再開を選ぶ時点を分ける。負担の原因や休息の効果は未確認。'
      : '回答された回復の選び方の範囲で、何を切り替えるかを扱う。',
  };
}

function dialogueContractJa(draft: IndividualizationDraft): string {
  const focusId = paidAnswer(draft, 'paid.relation_focus');
  const speaker = '会話例の話し手は本人、聞き手は相手。';
  if (focusId === 'paid.relation_focus.words') {
    return `${speaker}相手の話を受け、自分が感じたことや気づいた点を一つ、短く言葉にする。返事の予告だけでその反応を置き換えない。`;
  }
  if (focusId === 'paid.relation_focus.timing') {
    return `${speaker}相手の話への短い反応のあとに具体的な結論を同じ返答で続ける。後日の返事の予告で結論を置き換えない。`;
  }
  if (focusId === 'paid.relation_focus.recovery') {
    return `${speaker}その場で生じた小さな違和感を一つ、自分の言葉で伝える。`;
  }
  return '';
}

function chosenActionsJa(draft: IndividualizationDraft): string {
  const work = WORK_FOCUS_JA[paidAnswer(draft, 'paid.work_focus') ?? ''];
  const relation = RELATION_FOCUS_JA[paidAnswer(draft, 'paid.relation_focus') ?? ''];
  const recovery = RECOVERY_SEQUENCE_JA[paidAnswer(draft, 'paid.recovery_sequence') ?? ''];
  const restart = RESTART_CONDITION_JA[paidAnswer(draft, 'paid.restart_condition') ?? ''];
  const parts = [
    work ? `判断の一手は「${work}」。` : '',
    relation ? `言葉の焦点は「${relation}」。` : '',
    recovery ? `休息への手順は「${recovery}」。` : '',
    restart ? `再開条件は「${restart}」。` : '',
  ].filter(Boolean);
  return parts.length
    ? parts.join('')
    : '有料回答が揃っていないため、本人が選んだ具体的な行動は置いていません。';
}

function buildAnswerDerivedCompositeJaV1(
  draft: IndividualizationDraft,
): AnswerDerivedCompositeJaV1 {
  const axes = draft.fingerprint.freeExpression.axes;
  const signal = FATIGUE_SIGNAL_JA[paidAnswer(draft, 'paid.fatigue_signal') ?? ''];
  const alignment = alignDivergeCue(draft);
  const shared = buildPersonalFreeInsightSpecV2(axes);
  return {
    birthHypothesesJa: birthHypothesesJa(draft),
    answerFactsJa: answerFactsJa(draft),
    relationsJa: `${alignment ? `${alignment}。` : ''}${unusedAxisRelationJa(draft)}`.trim(),
    sceneSwitchesJa: `着手の場面では「${START_JA[axes.start]}」、予定が変わった場面では「${CHANGE_JA[axes.change]}」。`,
    strengthConditionsJa: shared.strengthConditions[0],
    loadConditionsJa: shared.loadConditions[1],
    observedLoadTimingJa: signal ?? '',
    chosenActionsJa: chosenActionsJa(draft),
    decisionFrictionJa: DECISION_FRICTION_JA[paidAnswer(draft, 'paid.decision_friction') ?? ''] ?? '',
    chosenThemeJa: themeLabelJa(draft) ?? '',
    integrationCandidatesJa: groundedIntegrationCandidatesJa(draft),
    chapterDiscoveriesJa: compositeChapterDiscoveriesJa(draft),
    dialogueContractJa: dialogueContractJa(draft),
  };
}

/** Local meaning pack for deterministic chapters. Not a Hybrid send payload. */
export function buildAnswerDerivedMeaningJaV1(
  draft: IndividualizationDraft,
): AnswerDerivedMeaningJaV1 {
  const emphasis = draft.fingerprint.selectors?.paidChapterEmphasisIds;
  const selectInsight = (ids: readonly PaidChapterEmphasisIdV1[], prefix: string): string => {
    const selected = ids.find(id => id.startsWith(prefix));
    if (!selected) return '';
    const paragraph = (selectorBoundSubstance([selected], draft) || consequenceTail([selected])).trim();
    // Keep the selected scene and its consequence, omitting the repeated answer recap.
    const sentences = paragraph.match(/[^。]+。?/gu) ?? [];
    if (selected === 'paid_ch2__decision_friction_too_many') {
      return sentences.slice(0, 2).join('');
    }
    if (selected === 'paid_ch3__relation_focus_words') {
      return '感じたことを一つ返すとは、自分の観察や反応を短く共有することです。たとえば相手の説明の中で分かりやすかった点を、一つだけ本人の言葉で返せます。';
    }
    if (selected === 'paid_ch3__relation_focus_timing') {
      return '結論の前に一つだけ返すのは、結論の前に短い返答を置く順番です。短い反応のあとに具体的な結論を続けると、やりとりの温度が保たれやすくなります。会話例の話し手は本人で、同じ返答の中で結論まで届けます。';
    }
    if (selected === 'paid_ch4__recovery_sequence_pause_first') {
      return '決めごとを減らすのは休む前の手順。休息中には次の作業を割り当てない。';
    }
    return sentences.length > 2 ? sentences[0] + sentences[sentences.length - 1] : paragraph;
  };
  const workInsightCore = emphasis && DECISION_FRICTION_JA[paidAnswer(draft, 'paid.decision_friction') ?? '']
    ? selectInsight(emphasis.chapter2, 'paid_ch2__decision_friction_')
    : '';
  const relationInsightCore = emphasis && RELATION_FOCUS_JA[paidAnswer(draft, 'paid.relation_focus') ?? '']
    ? selectInsight(emphasis.chapter3, 'paid_ch3__relation_focus_')
    : '';
  const handlingInsightCore = emphasis && RECOVERY_SEQUENCE_JA[paidAnswer(draft, 'paid.recovery_sequence') ?? '']
    ? selectInsight(emphasis.chapter4, 'paid_ch4__recovery_sequence_')
    : '';
  const workAction = WORK_FOCUS_JA[paidAnswer(draft, 'paid.work_focus') ?? ''];
  const chapterInsightsJa = emphasis && {
    work: [
      workInsightCore,
      workAction ? `判断の一手は「${workAction}」。` : '',
      birthDecisionRelationJa(draft),
      birthStartBridgeJa(draft, '仕事の入口でも同じ始め方が出やすい。'),
    ]
      .filter(Boolean)
      .join(''),
    relation: [
      relationInsightCore,
      `${birthDistanceBridgeJa(draft)}言葉の場面でも同じ距離が出やすい。`,
    ]
      .filter(Boolean)
      .join(''),
    handling: [handlingInsightCore, birthRecoveryRelationJa(draft)].filter(Boolean).join(''),
  };
  return {
    sharedAxes: {
      birth: draft.fingerprint.dobBase.axes,
      answers: draft.fingerprint.freeExpression.axes,
    },
    portraitJa: portraitMeaningJa(draft),
    workJa: workMeaningJa(draft),
    workActionJa: WORK_FOCUS_JA[paidAnswer(draft, 'paid.work_focus') ?? ''],
    relationJa: relationMeaningJa(draft),
    handlingJa: handlingMeaningJa(draft),
    chapterInsightsJa,
    compositeJa: buildAnswerDerivedCompositeJaV1(draft),
  };
}

function softenAbstractDisplayPhrases(text: string): string {
  return text
    .replaceAll('動きの輪郭がはっきりします', '次の一手が見えやすくなります')
    .replaceAll(
      '次の一手の材料が足りず、内側だけが先に止まりやすい',
      '次の一手の材料が足りず、着手が遅れやすい',
    )
    .replaceAll('内側だけが先に止まりやすい', '着手が遅れやすい')
    .replaceAll('輪郭が整いやすい', '次の一手が見えやすい')
    .replaceAll('輪郭が整う', '次の一手が見えやすくなる')
    .replaceAll('輪郭が定まりにくい', '次の一手が決まりにくい')
    .replaceAll('短いフィードバックループ', '短い反応の往復');
}

function chapterDomainBody(
  materialPack: ChapterMaterialPack,
  sectionId: 's1_identity' | 's2_composition' | 's3_essence' | 's4_strengths',
): string {
  const seed = materialPack.seedBodies[sectionId];
  if (!seed?.trim()) return '';

  const domainNotes: string[] = [seed];

  if (sectionId === 's1_identity' && materialPack.identityDesignViz.blueprint.core) {
    domainNotes.push(`\n\n${materialPack.identityDesignViz.blueprint.core}`);
  }
  if (sectionId === 's2_composition' && materialPack.compositionStructureViz.patternCaption) {
    domainNotes.push(`\n\n${materialPack.compositionStructureViz.patternCaption}`);
  }
  if (sectionId === 's3_essence' && materialPack.essenceStabilityViz.stabilize) {
    domainNotes.push(`\n\n${materialPack.essenceStabilityViz.stabilize}`);
  }
  if (sectionId === 's4_strengths' && materialPack.handlingHint) {
    domainNotes.push(`\n\n${materialPack.handlingHint}`);
  }

  return softenAbstractDisplayPhrases(domainNotes.join(''));
}

/** Chapter I — join birth portrait and current answers from the opening. */
function composeChapterOne(portraitBase: string, draft: IndividualizationDraft): string {
  const blocks = portraitBase
    .split(/\n\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const firstBlock = blocks[0] ?? '';
  const sentenceEnd = firstBlock.indexOf('。');
  const opening =
    sentenceEnd >= 0 ? firstBlock.slice(0, sentenceEnd + 1) : firstBlock;
  const remainderFirst =
    sentenceEnd >= 0 ? firstBlock.slice(sentenceEnd + 1).replace(/^\n+/, '') : '';
  const rest = [remainderFirst, ...blocks.slice(1)].filter(Boolean);
  const meaning = portraitMeaningJa(draft);
  const integratedOpening = opening ? `${opening}${meaning}` : meaning;
  return [integratedOpening, ...rest].join('\n\n');
}

function insertAfterFirstSentence(text: string, insertion: string): string {
  const end = text.indexOf('。');
  if (end < 0) return `${insertion}${text}`;
  return `${text.slice(0, end + 1)}${insertion}${text.slice(end + 1)}`;
}

function weaveEmphasisParagraph(
  id: PaidChapterEmphasisIdV1,
  text: string,
  draft: IndividualizationDraft,
): string {
  const axes = draft.fingerprint.freeExpression.axes;
  if (id === 'paid_ch2__start_rhythm') {
    return insertAfterFirstSentence(
      text,
      `いまの回答では、着手は「${START_JA[axes.start]}」側に出やすく、この順番が崩れる日ほど仕事の入口の負荷が変わります。`,
    );
  }
  if (id === 'paid_ch2__decision_flow') {
    const friction =
      DECISION_FRICTION_JA[paidAnswer(draft, 'paid.decision_friction') ?? ''] ??
      '判断が止まりやすい条件';
    return insertAfterFirstSentence(
      text,
      `いま迷うときは「${DECISION_JA[axes.decision]}」流れが先に出やすく、止まりやすいのは${friction}です。`,
    );
  }
  if (id === 'paid_ch2__work_focus_priority') {
    return `同時に頼まれる場面では、全部を等しく扱うより、先に「今日は後回しにする作業」を決めるほうが入口が整います。${birthStartBridgeJa(draft, '後回しの線を先に置くと着手前の比較が短くなります。')}逆に、後回しの線引きが曖昧なまま量だけ増えると、「${DECISION_JA[axes.decision]}」流れが長く残り、着手が遅れます。`;
  }
  if (id === 'paid_ch2__work_focus_pace') {
    return `進め方のペースは、疲れのたまり方とセットで動きます。${birthStartBridgeJa(draft, '生活のリズムに合わせて区切ると、同じ仕事量でも余白が戻ります。')}一方、区切りが薄いまま続くと、ペースを保とうとして内側の検討だけが増えます。`;
  }
  if (id === 'paid_ch2__work_focus_boundary') {
    return `始める前に「今日はここまで」を自分の言葉で置くと、入口の幅が先に決まります。${birthStartBridgeJa(draft, '範囲を先に置く一手が、頼まれが続く日の負荷を外側で整えます。')}境界がないまま進むと、終わりの見えない仕事が積み上がります。`;
  }
  if (id === 'paid_ch2__decision_friction_too_many') {
    return `候補が並ぶ場面では、比較そのものが仕事になります。いま止まりやすいのは候補が多いことで、「${DECISION_JA[axes.decision]}」流れが先に出ると、考える量が増えて判断がさらに重くなります。比較を先に終わらせるより、今日決める範囲を狭めるほうが戻りやすい日もあります。`;
  }
  if (id === 'paid_ch2__decision_friction_unclear_end') {
    return `終わりの見えない仕事は、着手後も区切りが残ります。いま止まりやすいのは終わりが見えにくいことで、「${DECISION_JA[axes.decision]}」流れのまま進むと、一つ進めたあとも完了感が戻りません。一つ進めたらその日はそこで止める、という区切りが手当てになります。`;
  }
  if (id === 'paid_ch2__decision_friction_fear_mistake') {
    return `失敗が気になる場面では、一度で決め切るより、見直せる小さな確認単位に分けたほうが次の一手が選べます。いま止まりやすいのは失敗が気になることで、「${DECISION_JA[axes.decision]}」流れのまま確認単位が大きいと、また一括判断に戻ります。`;
  }
  if (id === 'paid_ch3__distance_posture') {
    return `距離の取り方は、関係の負荷を左右する入口です。いまの回答では「${DISTANCE_JA[axes.distance]}」ことが先に出るので、近すぎると調整が増え、遠すぎると材料が足りなくなる、という出方がこの距離で分かれます。相手の内心は決めつけません。`;
  }
  if (id === 'paid_ch3__relation_focus_words') {
    return `言葉の場面では、正しさを先に整えるより、感じたことを一つ返すほうが関係の流れが軽くなります。${birthDistanceBridgeJa(draft)}いま使えるのは感じたことを一つ返す言葉で、自分の観察や反応を短く共有する一手です。正しさを急ぐ日は、返事が遅れて内側だけが忙しくなることがあります。`;
  }
  if (id === 'paid_ch3__relation_focus_timing') {
    return `言葉が詰まる場面では、結論の前に一つだけ返す順番が有効です。${birthDistanceBridgeJa(draft)}いま使えるのは結論の前に返すタイミングで、結論の前に短い返答を置く順番です。短い反応のあとに具体的な結論を続けると、やりとりの温度が保たれやすくなります。`;
  }
  if (id === 'paid_ch3__relation_focus_recovery') {
    return `不快感を内部に溜めると、距離の戻し方が分からなくなります。いま使えるのは違和感を小さく外に出すことで、関係の中で起きた違和感を外に出さない日は、表面上は穏やかでも、次の会話の入口が重くなります。小さな違和感を一つ言葉にしたほうが、戻りの線が見えやすくなります。`;
  }
  if (id === 'paid_ch4__recovery_pace') {
    return insertAfterFirstSentence(
      text,
      `いまの回答では、回復は「${RECOVERY_JA[axes.recovery]}」側に出やすいです。`,
    );
  }
  if (id === 'paid_ch4__fatigue_signal_after_push') {
    return `無理をして押し切ったあとは、余白が戻るまで動きが重くなります。いま負荷が先に出やすいのは無理をして押し切ったあとなので、押し切る前に一度止まるほうが、同じ仕事量でも翌日の入口が整います。余白が戻る前に次を積むと、疲れが「続けられない日」として表に出ます。`;
  }
  if (id === 'paid_ch4__fatigue_signal_before_start') {
    return `重さに気づくのは、手をつける前だと答えています。その時点を、何を減らして休むか確かめる目印にできます。`;
  }
  if (id === 'paid_ch4__fatigue_signal_long_stretch') {
    return `休めない続きや切り替えの多さは、崩れやすい条件として先に置く価値があります。いま負荷が先に出やすいのは休めない続きや切り替えが多いときなので、条件が見えていると、「今日は区切りを増やす」という戻し方を選べます。条件を見ないまま続けると、原因が自分の意志のように感じられます。`;
  }
  if (id === 'paid_ch4__recovery_sequence_pause_first') {
    return `今日決めなくていいことを一つ横に置き、休める時間を先に作ると、戻る場所が見えます。いま戻りやすい休み方は決めごとを減らして休む時間を先に作ることで、休みの前に決めごとを増やすと、休んでいるのに頭が動き続けます。`;
  }
  if (id === 'paid_ch4__recovery_sequence_small_start') {
    return `小さな手ごたえが見えると、動きを戻す単位が小さくなります。いま戻りやすい休み方は小さな完了を一つ置いて動きを戻すことで、大きな成果を待つより、短い完了を一つ置くほうが続きやすい日があります。完了が遠いままだと、再開の入口自体が重くなります。`;
  }
  if (id === 'paid_ch4__recovery_sequence_sort_materials') {
    return `迷いが出る場面では、比較と区切りを先に置くと戻りやすくなります。いま戻りやすい休み方は比較と区切りを先に置いて材料を並べ直すことで、並べずに進むと、同じ比較が作業の途中に何度も戻ります。`;
  }
  if (id === 'paid_ch4__restart_condition_overview_first') {
    return `急かされる場面や見通しの立ちにくさでは、論点を一本化したほうが判断へ戻れます。いまの再開条件は全体の図を一度見渡して論点を一本化することで、全体を見渡したうえで論点を一つに絞ります。図がないまま細部だけ動くと、進んだのに迷いが残ります。`;
  }
  if (id === 'paid_ch4__restart_condition_shrink_scope') {
    return `確かめたい点を一つに絞り、今日決める範囲を小さくすると、判断の入口が戻ります。いまの再開条件は今日決める範囲を小さくすることで、範囲が広いままだと、比較だけが増えて再開が遅れます。`;
  }
  if (id === 'paid_ch4__restart_condition_trusted_support') {
    return `信頼できる相手に一度話すと、回復とつながりのバランスが整います。いまの再開条件は信頼できる相手に一度話すことで、一人で抱え続けると、つながりはあるのに距離だけが開きます。`;
  }
  return text;
}

function selectorBoundSubstance(
  ids: readonly PaidChapterEmphasisIdV1[],
  draft?: IndividualizationDraft,
): string {
  const paragraphs = ids
    .map((id) => {
      const text = PAID_CHAPTER_EMPHASIS_EXPLANATION_V1[id];
      if (!text?.trim()) return '';
      return draft ? weaveEmphasisParagraph(id, text, draft) : text;
    })
    .filter((text): text is string => Boolean(text.trim()));
  if (!paragraphs.length) return '';
  return `\n\n${paragraphs.join('\n\n')}`;
}

/** Fallback only — skip when substantive explanation already covers this ID. */
function consequenceTail(ids: readonly PaidChapterEmphasisIdV1[]): string {
  const lines = ids
    .filter((id) => !PAID_CHAPTER_EMPHASIS_EXPLANATION_V1[id]?.trim())
    .map((id) => PAID_CHAPTER_EMPHASIS_COPY_V1[id])
    .filter(Boolean);
  if (!lines.length) return '';
  return `\n\n${lines.join('\n')}`;
}

function weaveMissingChapterFacts(
  chapter: 2 | 3 | 4,
  ids: readonly PaidChapterEmphasisIdV1[],
  editorial: string,
  draft: IndividualizationDraft,
): string {
  const axes = draft.fingerprint.freeExpression.axes;
  const extras: string[] = [];
  if (chapter === 2) {
    if (!ids.includes('paid_ch2__start_rhythm') && !editorial.includes(START_JA[axes.start])) {
      extras.push(
        `いまの回答では、着手は「${START_JA[axes.start]}」側に出やすく、仕事の入口でも同じ順番が先に立ちます。`,
      );
    }
    if (!ids.includes('paid_ch2__decision_flow') && !editorial.includes(DECISION_JA[axes.decision])) {
      const friction =
        DECISION_FRICTION_JA[paidAnswer(draft, 'paid.decision_friction') ?? ''] ??
        '判断が止まりやすい条件';
      extras.push(
        `いま迷うときは「${DECISION_JA[axes.decision]}」流れが先に出やすく、止まりやすいのは${friction}です。`,
      );
    }
  }
  if (
    chapter === 3 &&
    !ids.includes('paid_ch3__distance_posture') &&
    !editorial.includes(DISTANCE_JA[axes.distance])
  ) {
    extras.push(
      `いまの回答では、「${DISTANCE_JA[axes.distance]}」ことが先に出ます。相手の内心は決めつけません。`,
    );
  }
  if (
    chapter === 4 &&
    !ids.includes('paid_ch4__recovery_pace') &&
    !editorial.includes(RECOVERY_JA[axes.recovery]) &&
    !editorial.includes('休み方')
  ) {
    extras.push(`いまの回答では、回復は「${RECOVERY_JA[axes.recovery]}」側に出やすいです。`);
  }
  if (!extras.length) return editorial;
  if (!editorial.trim()) return `\n\n${extras.join('')}`;
  return editorial.replace(/^\n\n([^\n]+)/, (_match, first: string) => `\n\n${insertAfterFirstSentence(first, extras.join(''))}`);
}

function chapterEditorialLayer(
  ids: readonly PaidChapterEmphasisIdV1[],
  draft: IndividualizationDraft,
  chapter: 2 | 3 | 4,
): string {
  return weaveMissingChapterFacts(
    chapter,
    ids,
    selectorBoundSubstance(ids, draft) + consequenceTail(ids),
    draft,
  );
}

/**
 * Build four chapter bodies (Light/FULL identical for same input).
 */
export function buildPaidSavedReportChapterBodiesV1(params: {
  draft: IndividualizationDraft;
  materialPack: ChapterMaterialPack;
}): PaidDtrGeneratedChapterBodies {
  const selectors = params.draft.fingerprint.selectors;
  if (!selectors) {
    throw new Error('missing_selectors');
  }
  const emphasis = selectors.paidChapterEmphasisIds;

  const portraitBase = chapterDomainBody(params.materialPack, 's1_identity');
  const mechanismBase = chapterDomainBody(params.materialPack, 's2_composition');
  const expressionBase = chapterDomainBody(params.materialPack, 's3_essence');
  const handlingBase = chapterDomainBody(params.materialPack, 's4_strengths');

  return {
    s1_identity: composeChapterOne(portraitBase, params.draft),
    s2_composition: mechanismBase + chapterEditorialLayer(emphasis.chapter2, params.draft, 2),
    s3_essence: expressionBase + chapterEditorialLayer(emphasis.chapter3, params.draft, 3),
    s4_strengths: handlingBase + chapterEditorialLayer(emphasis.chapter4, params.draft, 4),
  };
}

export function hashChapterBodiesForEquality(
  bodies: PaidDtrGeneratedChapterBodies,
): string {
  const parts = [
    bodies.s1_identity ?? '',
    bodies.s2_composition ?? '',
    bodies.s3_essence ?? '',
    bodies.s4_strengths ?? '',
  ];
  return parts.join('\u001f');
}

/** Test/export helper — substantive selector-bound paragraphs for a chapter emphasis set. */
export function collectSelectorBoundSubstanceText(
  ids: readonly PaidChapterEmphasisIdV1[],
): string {
  return selectorBoundSubstance(ids).replace(/^\n+/, '');
}

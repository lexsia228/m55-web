/**
 * Deterministic paid saved-report chapter bodies from individualization selectors-v1.
 * Uses paidChapterEmphasisIds as composition authority (not chapterBias).
 * Production path — never uses test/fake chapter body generator.
 *
 * Q1 editorial progression:
 *   s1 portrait → s2 mechanism/conditions → s3 expression/load → s4 handling/return
 */
import type { IndividualizationDraft } from '../individualization/types';
import type { PaidChapterEmphasisIdV1 } from '../individualization/individualizationSelectorTypesV1';
import type { ChapterMaterialPack } from '../dtrPaidChapterMaterialPack';
import type { PaidDtrGeneratedChapterBodies } from '../dtrEngine';
import {
  PAID_CHAPTER_EMPHASIS_COPY_V1,
  PAID_CHAPTER_EMPHASIS_EXPLANATION_V1,
} from './paidChapterEmphasisCopyV1';

function selectorBoundSubstance(ids: readonly PaidChapterEmphasisIdV1[]): string {
  const paragraphs = ids
    .map((id) => PAID_CHAPTER_EMPHASIS_EXPLANATION_V1[id])
    .filter((text): text is string => Boolean(text?.trim()));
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
  'paid.restart_condition.overview_first': '全体の図を一度置いて論点を一本化する',
  'paid.restart_condition.shrink_scope': '今日決める範囲を小さくする',
  'paid.restart_condition.trusted_support': '信頼できる相手に一度話す',
};

function paidAnswer(draft: IndividualizationDraft, questionId: string): string | null {
  const value = draft.questionnaire.paidAnswerSet?.[questionId];
  return typeof value === 'string' && value.trim() ? value : null;
}

/** Portrait layer — one compact align/diverge read (chapter I only). */
function alignDivergeParagraph(draft: IndividualizationDraft): string {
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
  const cueText =
    cues.length === 2
      ? `${cues[0]}一方、${cues[1]}`
      : cues[0] ?? '';

  return `\n\nこのレポートで生年月日から置く基調と、今の回答を分けて見ると、${cueText}ことが手がかりになります。`;
}

/** Portrait layer — primary theme entry point (chapter I only). */
function themeParagraph(draft: IndividualizationDraft): string {
  const primary = draft.fingerprint.freeExpression.primaryReplyTheme;
  const chosenThemeId = draft.questionnaire.freeAnswerSet['free.primary_theme'];
  const userChoseTheme =
    chosenThemeId != null &&
    chosenThemeId !== 'free.primary_theme.report_preview' &&
    primary != null &&
    primary !== 'report';

  if (!userChoseTheme) {
    return `\n\nいまの入口は、いま表に出ている動き方から置きます。`;
  }

  const map: Record<string, string> = {
    work: '仕事・進め方',
    relation: '人との関係',
    fatigue: '疲れ・生活のリズム',
    tendency: '自分の傾向の読み方',
  };
  const label = map[primary] ?? 'いまの出方';
  return `\n\nいまの入口は、「${label}」に近いところです。`;
}

function portraitSwitchParagraph(draft: IndividualizationDraft): string {
  const axes = draft.fingerprint.freeExpression.axes;
  const dob = draft.fingerprint.dobBase.axes;
  const answerStart = START_JA[axes.start];
  const answerChange = CHANGE_JA[axes.change];
  const birthStart = START_JA[dob.start];
  const birthChange = CHANGE_JA[dob.change];
  const startDiff = dob.start !== axes.start;
  const changeDiff = dob.change !== axes.change;
  const scene = `同じ人の中でも、着手の場面では「${answerStart}」動きが出やすく、予定が変わった場面では「${answerChange}」動きが出やすいです。`;
  if (!startDiff && !changeDiff) {
    return `\n\n${scene}いまの回答でも、始め方と変化への向き合い方は基調と同じ方向に出やすいです。`;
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
  return `\n\n${scene}${notes.join('。')}。一見違う動きは、場面が切り替わったときの出方として読みます。`;
}

function chapter2AnswerParagraph(draft: IndividualizationDraft): string {
  const axes = draft.fingerprint.freeExpression.axes;
  const work = WORK_FOCUS_JA[paidAnswer(draft, 'paid.work_focus') ?? ''] ?? '仕事の進め方を具体的に切る';
  const friction =
    DECISION_FRICTION_JA[paidAnswer(draft, 'paid.decision_friction') ?? ''] ?? '判断が止まりやすい条件';
  return `\n\n仕事の判断では、${START_JA[axes.start]}流れと、${DECISION_JA[axes.decision]}流れが同じ順番で出ます。迷いの原因は${friction}に寄りやすく、対応は${work}ところから入ると扱いやすいです。`;
}

function chapter3AnswerParagraph(draft: IndividualizationDraft): string {
  const axes = draft.fingerprint.freeExpression.axes;
  const relation =
    RELATION_FOCUS_JA[paidAnswer(draft, 'paid.relation_focus') ?? ''] ?? '自分が使える言葉と返す順番';
  return `\n\n人との関わりでは、${DISTANCE_JA[axes.distance]}ことが先に出ます。相手の内心は決めつけず、いま使えるのは${relation}です。次に言葉が詰まったとき、正しさを急ぐ前に一つ返すところから置けます。`;
}

function chapter4AnswerParagraph(draft: IndividualizationDraft): string {
  const axes = draft.fingerprint.freeExpression.axes;
  const signal =
    FATIGUE_SIGNAL_JA[paidAnswer(draft, 'paid.fatigue_signal') ?? ''] ?? '負荷が表に出る時点';
  const rest =
    RECOVERY_SEQUENCE_JA[paidAnswer(draft, 'paid.recovery_sequence') ?? ''] ??
    RECOVERY_JA[axes.recovery];
  const restart =
    RESTART_CONDITION_JA[paidAnswer(draft, 'paid.restart_condition') ?? ''] ??
    '今日戻れる範囲を小さく置く';
  return `\n\n負荷は、${signal}に先に出やすいです。休み方は${rest}こと、再開の条件は${restart}ことです。いまの回復の仕方は、${RECOVERY_JA[axes.recovery]}ことです。`;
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

  return domainNotes.join('');
}

/** Chapter I — portrait bridge only; no ch1 catalog explanation/tail blocks. */
function chapterPortraitEditorialLayer(draft: IndividualizationDraft): string {
  return alignDivergeParagraph(draft) + themeParagraph(draft) + portraitSwitchParagraph(draft);
}

function chapterEditorialLayer(ids: readonly PaidChapterEmphasisIdV1[]): string {
  const substance = selectorBoundSubstance(ids);
  const tail = consequenceTail(ids);
  return substance + tail;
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
    s1_identity: portraitBase + chapterPortraitEditorialLayer(params.draft),
    s2_composition:
      mechanismBase + chapterEditorialLayer(emphasis.chapter2) + chapter2AnswerParagraph(params.draft),
    s3_essence:
      expressionBase + chapterEditorialLayer(emphasis.chapter3) + chapter3AnswerParagraph(params.draft),
    s4_strengths:
      handlingBase + chapterEditorialLayer(emphasis.chapter4) + chapter4AnswerParagraph(params.draft),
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

/**
 * Hybrid AI prompt payload builder.
 *
 * Converts a ChapterMaterialPack + PaidDtrIndividualization into a structured
 * HybridAiPromptPayload that can be sent to any AI provider.
 *
 * Critical constraints:
 * - Raw internal labels (stemLaneIndex numbers, solarTerm keys like "xiaohan",
 *   DB IDs, internal code names) MUST NOT appear in the user-facing prompt sections.
 * - AI must not re-judge the primary trait or auxiliary tendency.
 * - Fortune-telling hard claims, medical/financial/relationship assertions forbidden.
 * - Each section has a role constraint; the AI must respect it.
 * - This module is pure-function: no network, no AI, no DB.
 * - Answer-derived meaning is prepared only on the offline candidate path.
 *   Live fulfillment still uses buildHybridAiPromptPayload and does not send it.
 */
import { AXIS_DESCS, AXIS_LABELS } from './dtrPaidModules';
import type { ChapterMaterialPack } from './dtrPaidChapterMaterialPack';
import type { PaidDtrIndividualization } from './dtrPaidIndividualization';
import { sharedTrialDecisionReadingJa } from './freeResult/personalFreeFusedInsightSpecV3';
import type { AnswerDerivedCompositeJaV1, AnswerDerivedMeaningJaV1 } from './paidResult/buildPaidSavedReportChapterBodiesV1';

// ── Prompt version ─────────────────────────────────────────────────────────────

export const HYBRID_AI_PROMPT_VERSION = 'hybrid-prompt-v2-2026-12' as const;

// ── Types ──────────────────────────────────────────────────────────────────────

/** Human-readable description of a single chapter's generation role. */
export type SectionPromptSpec = {
  sectionId: string;
  roleDescription: string;
  forbiddenTopics: readonly string[];
  requiredThemes: readonly string[];
  lengthGuidance: string;
};

/** Structured context about the primary trait (no internal codes). */
export type TraitContext = {
  publicTitle: string;
  interactionNote: string;
  blueprintDescription: string;
};

/** Structured DOB-derived context (no solarTerm keys, no raw numbers). */
export type DobContext = {
  seasonDescription: string;
  phaseDescription: string;
  essenceNote: string;
  auxiliaryNote: string;
};

/**
 * The complete prompt payload passed to any HybridAiProvider.
 * Contains everything the AI needs and nothing it should not see.
 */
export type HybridAiPromptPayload = {
  promptVersion: typeof HYBRID_AI_PROMPT_VERSION;
  /** Shared system-level constraints (applies to all sections). */
  systemConstraints: {
    toneName: string;
    forbiddenPhrases: readonly string[];
    hardClaims: readonly string[];
    styleGuidance: string;
    roleGuidance: string;
  };
  traitContext: TraitContext;
  dobContext: DobContext;
  sections: readonly SectionPromptSpec[];
  /** v2.1 fallback material as reference (style anchor; not verbatim output). */
  fallbackMaterial: {
    s1Note: string;
    s2Note: string;
    s3Note: string;
    s4Note: string;
  };
};

// ── Season / phase → human description ────────────────────────────────────────

const SEASON_DESCRIPTIONS: Readonly<Record<string, string>> = {
  winter: '急がず土台を温めてから動くほど扱いやすい',
  spring: '小さく始めて確かめる余白を置くと次の一手が見えやすい',
  summer: '動く前に休息のリズムを先に確保すると続けやすい',
  autumn: '残すものを先に決めてから集中すると無理なく進めやすい',
};

const PHASE_DESCRIPTIONS: Readonly<Record<string, string>> = {
  early: '始める場面では、試す範囲を小さく切ると扱いやすい',
  mid: '続ける場面では、途中で確かめるほど疲れが溜まりにくい',
  late: '進めるときは、一度に抱える量を減らすと扱いやすい'
};

// ── Forbidden phrases / hard claims ───────────────────────────────────────────

const SYSTEM_FORBIDDEN_PHRASES: readonly string[] = [
  'このタイプ', '分析', '判定', '観測', '外部化',
  '感受の解像度', '微細な信号', '観測所型', '読み取りです', '正午基準',
  '補正した読み取り', 'miさん',
  // Astrological specialist terms (full terms, not individual chars — 辛い/丁寧/甲斐 etc. are allowed)
  '天干', '地支', '五行', '節気',
  '甲木', '乙木', '丙火', '丁火', '戊土', '己土', '庚金', '辛金', '壬水', '癸水',
  // Solar term romanized codes
  'xiaohan', 'dahan', 'lichun', 'yushui', 'jingzhe', 'chunfen',
  'qingming', 'guyu', 'lixia', 'xiaoman', 'mangzhong', 'xiazhi',
  'xiaoshu', 'dashu', 'liqiu', 'chushu', 'bailu', 'qiufen',
  'hanlu', 'shuangjiang', 'lidong', 'xiaoxue', 'daxue', 'dongzhi',
];

const HARD_CLAIM_PATTERNS: readonly string[] = [
  '必ず成功', '絶対に', '必ず失敗', '運命的', '宿命',
  '病気になります', '健康に注意', '金銭的に危険',
  '恋愛が', '結婚できない', '離婚', 'お金を失い',
  '仕事を失い', '人間関係が壊れ',
];

// ── Section specs ─────────────────────────────────────────────────────────────

const SECTION_SPECS: readonly SectionPromptSpec[] = [
  {
    sectionId: 's1_identity',
    roleDescription: '「輪郭を見る」— 人物像、同じ人の中の二面、傾向が切り替わる条件を伝える章。読んだ人が「自分の形」を感じられること。',
    forbiddenTopics: ['仕事の成功/失敗の断定', '恋愛/結婚の断定', '健康の断定', '金銭的断定'],
    requiredThemes: ['自分の形・輪郭', '二面が切り替わる条件', '力の出やすい場面'],
    lengthGuidance: '200〜400字程度。1〜3段落。自然な読み物として。',
  },
  {
    sectionId: 's2_composition',
    roleDescription: '「構造を読む」— 仕事での判断基準・迷いの原因・具体的な対応を伝える章。疲労回復やリセット手順は書かない。',
    forbiddenTopics: ['仕事の断定', '能力の優劣評価', '達成の保証'],
    requiredThemes: ['判断の切り方', '迷いの原因', '仕事の場面'],
    lengthGuidance: '250〜450字程度。実践的で読みやすく。',
  },
  {
    sectionId: 's3_essence',
    roleDescription: '「無理を知る」— 人との関わり、言葉、伝えるタイミングを伝える章。相手の内心は決めつけない。暦名や「生まれとして」で性格を説明しない。',
    forbiddenTopics: ['断定的な運命言及', '他者との比較評価', '月の前半/中頃/後半の生まれとして', '相手の内心の断定'],
    requiredThemes: ['近い人との距離', '言葉と伝え方', 'やりとりのタイミング'],
    lengthGuidance: '300〜500字程度。プレミアムレポートとして読み返せる深さ。',
  },
  {
    sectionId: 's4_strengths',
    roleDescription: '「楽に扱う」— 負荷が生じる時点、休み方、再開条件を伝える章。体調断定でなく「戻し方・切り替え方」に寄せる。',
    forbiddenTopics: ['健康断定', '病気の示唆', '金銭・恋愛の断定'],
    requiredThemes: ['負荷が出る時点', '休み方', '再開の条件'],
    lengthGuidance: '200〜400字程度。生活語として読める文体。',
  },
];

// ── Builder ────────────────────────────────────────────────────────────────────

/**
 * Build a HybridAiPromptPayload from a ChapterMaterialPack and fallback individualization.
 * Pure function — no AI, no network, no DB.
 */
export function buildHybridAiPromptPayload(
  materialPack: ChapterMaterialPack,
  fallbackInd: PaidDtrIndividualization,
): HybridAiPromptPayload {
  const traitContext: TraitContext = {
    publicTitle: materialPack.publicTitle,
    interactionNote: materialPack.interactionNote,
    blueprintDescription: materialPack.axisEntry.note,
  };

  const dobContext: DobContext = {
    seasonDescription: SEASON_DESCRIPTIONS[materialPack.seasonGroup] ?? '季節のリズム',
    phaseDescription: PHASE_DESCRIPTIONS[materialPack.lunarPhase] ?? '月のリズム',
    essenceNote: materialPack.essenceRhythmNote,
    auxiliaryNote: materialPack.auxiliaryReading,
  };

  return {
    promptVersion: HYBRID_AI_PROMPT_VERSION,
    systemConstraints: {
      toneName: 'M55生活語',
      forbiddenPhrases: SYSTEM_FORBIDDEN_PHRASES,
      hardClaims: HARD_CLAIM_PATTERNS,
      styleGuidance: [
        'プレミアムレポートとして読み返せる丁寧な日本語で書くこと。',
        'ユーザーを決めつけず、「〜しやすくなります」「〜が合いやすくなります」の形を基本にすること。',
        '「あなたは必ず〜」「絶対に〜」は使わないこと。',
        '占い断定・医療断定・金銭断定・恋愛断定は一切しないこと。',
        '購入済みの本文だけで読み終えられるよう、各章の結論を欠かさないこと。追加の読み解きを促すために結論をぼかさないこと。',
        '見出し・markdown記法は使わないこと。',
        '章の役割を必ず守ること。',
        '天干・地支・五行・節気などの中国思想専門語や、甲木・乙木・丙火などの干支コードは出力に使わないこと。辛い・辛さ・丁寧・甲斐・乙女などの一般的な日本語は問題なく使ってよい。',
      ].join('\n'),
      roleGuidance: [
        '与えられた特性・回答の緊張・章の役割の交差で、いま使える傾向を生活語で伝えること。',
        '生年月日の月の位置や節気を、性格や行動の原因として書かないこと。',
        '主要特性（publicTitle）と補助傾向は、与えられた情報以外に判断・再定義しないこと。',
        '各章のroleDescriptionに従い、章の役割を超えないこと。',
        '節気名（雨水など）や旧暦・「時期の生まれとして」といった暦の因果説明は使わないこと。',
        '「月初め／中頃／後半に近い生まれとして」と行動結論を結び付けないこと。',
        '同じ助言を言い換えて全章に配らないこと。各章は別の判断と別の行動を書くこと。',
        '出生由来の傾向と、いま与えられた材料を一つの人物像として結ぶこと。根拠のない性格・感情・過去・能力は書かないこと。',
        '内部の回答ID、CASE名、解析用ラベルは本文に出さないこと。',
      ].join('\n'),
    },
    traitContext,
    dobContext,
    sections: SECTION_SPECS,
    fallbackMaterial: {
      s1Note: fallbackInd.s1IdentityRhythmNote ?? '',
      s2Note: fallbackInd.s2CompositionRhythmNote ?? '',
      s3Note: fallbackInd.essenceRhythmNote,
      s4Note: fallbackInd.s4StrengthsRhythmNote ?? '',
    },
  };
}

// ── Offline candidate path (not wired to live fulfillment / provider send) ─────

/**
 * Candidate prompt version for offline/mock Hybrid answer-meaning evaluation.
 * Distinct from HYBRID_AI_PROMPT_VERSION so live snapshots keep the current contract.
 */
export const HYBRID_AI_ANSWER_MEANING_CANDIDATE_VERSION =
  'hybrid-prompt-answer-meaning-candidate-v13' as const;

/**
 * Minimum life-language pack derived from current answers.
 * Field names stay internal to the candidate payload; they are not live send fields.
 */
export type HybridAiAnswerMeaningJaV1 = {
  portraitJa: string;
  workJa: string;
  relationJa: string;
  handlingJa: string;
  workActionJa?: string;
  trialDecision?: AnswerDerivedMeaningJaV1['trialDecision'];
  chapterInsightsJa?: { work: string; relation: string; handling: string };
  compositeJa?: AnswerDerivedCompositeJaV1;
};

export type HybridAiAnswerMeaningCandidatePayloadV1 = HybridAiPromptPayload & {
  candidatePromptVersion: typeof HYBRID_AI_ANSWER_MEANING_CANDIDATE_VERSION;
  answerMeaning: HybridAiAnswerMeaningJaV1;
  traitReadingJa: string;
};

const CANDIDATE_UNSAFE_MEANING =
  /\d{4}-\d{2}-\d{2}|(?:paid|free)\.[a-z0-9_.]+|user[_-]?id|nickname|checkout|stripe|raw[_-]?(?:draft|snapshot)/i;

function assertCandidateMeaningSafe(answerMeaning: HybridAiAnswerMeaningJaV1): void {
  const fields = ['portraitJa', 'workJa', 'relationJa', 'handlingJa'] as const;
  const compositeValues = answerMeaning.compositeJa
    ? [
        answerMeaning.compositeJa.birthHypothesesJa,
        answerMeaning.compositeJa.answerFactsJa,
        answerMeaning.compositeJa.relationsJa,
        answerMeaning.compositeJa.sceneSwitchesJa,
        answerMeaning.compositeJa.strengthConditionsJa,
        answerMeaning.compositeJa.loadConditionsJa,
        answerMeaning.compositeJa.observedLoadTimingJa,
        answerMeaning.compositeJa.chosenActionsJa,
        answerMeaning.compositeJa.integrationCandidatesJa,
        answerMeaning.compositeJa.dialogueContractJa,
        ...Object.values(answerMeaning.compositeJa.chapterDiscoveriesJa),
      ]
    : [];
  for (const insight of [
    answerMeaning.workActionJa ?? '',
    ...Object.values(answerMeaning.chapterInsightsJa ?? {}),
    ...compositeValues,
  ]) {
    if (CANDIDATE_UNSAFE_MEANING.test(insight)) throw new Error('hybrid_candidate_unsafe_insight');
  }
  for (const field of fields) {
    const value = answerMeaning[field].trim();
    if (!value) {
      throw new Error(`hybrid_answer_meaning_candidate_empty:${field}`);
    }
    if (CANDIDATE_UNSAFE_MEANING.test(value)) {
      throw new Error(`hybrid_answer_meaning_candidate_unsafe:${field}`);
    }
  }
}

/**
 * Build an offline Hybrid candidate payload that can receive answer-derived meaning.
 * Pure function. Not called by snapshot generation, fulfillment hook, or live serializer.
 */
export function buildHybridAiAnswerMeaningCandidatePayloadV1(
  materialPack: ChapterMaterialPack,
  fallbackInd: PaidDtrIndividualization,
  answerMeaning: HybridAiAnswerMeaningJaV1,
): HybridAiAnswerMeaningCandidatePayloadV1 {
  assertCandidateMeaningSafe(answerMeaning);
  const { balance, note } = materialPack.axisEntry;
  const highest = Math.max(...balance);
  const primary = AXIS_LABELS.filter((_, index) => balance[index] === highest);
  const supporting = AXIS_LABELS.filter((_, index) => balance[index] === 2 && balance[index] < highest);
  const pattern = primary.length > 1
    ? `「${primary.join('」「')}」が同じ強さで並ぶ。`
    : `「${primary[0]}」が前に出る。`;
  const roles = AXIS_DESCS.filter((_, index) => balance[index] === highest || balance[index] === 2);
  const mechanisms = roles.length ? `働きの手がかりは「${roles.join('」「')}」。場面を読むときは、それぞれが何を受け取り、何を整え、どこから動きを支え得るかを分ける。` : '';
  const support = supporting.length ? `「${supporting.join('」「')}」がそれを補う。` : '';
  const { blueprint } = materialPack.identityDesignViz;
  const { strengthEmergence, links } = materialPack.compositionStructureViz;
  const { stabilize, maximize } = materialPack.essenceStabilityViz;
  const linkedRoles = links.map(([first, second]) => `${first}と${second}`).join('、');
  // Import positive descriptions and environmental conditions only. Risk,
  // collapse, seed and recovery prose can imply facts absent from the answers.
  const birthKnowledge = [
    `人物像の核: ${blueprint.core}。`,
    `資質のつながり: ${linkedRoles}。重なって出やすい持ち味: ${strengthEmergence}`,
    `落ち着いて扱いやすい環境: ${stabilize}。力を出しやすい環境: ${maximize}。`,
  ].join('\n');
  if (CANDIDATE_UNSAFE_MEANING.test(birthKnowledge)) throw new Error('hybrid_candidate_unsafe_birth_knowledge');
  const trialReading = answerMeaning.trialDecision
    ? sharedTrialDecisionReadingJa(materialPack.stemLaneIndex, answerMeaning.trialDecision)
    : '';
  const compositeJa = answerMeaning.compositeJa && {
    ...answerMeaning.compositeJa,
    integrationCandidatesJa: answerMeaning.compositeJa.integrationCandidatesJa + trialReading,
  };
  return {
    ...buildHybridAiPromptPayload(materialPack, fallbackInd),
    candidatePromptVersion: HYBRID_AI_ANSWER_MEANING_CANDIDATE_VERSION,
    traitReadingJa: `${pattern}${support}${note}${mechanisms}\n${birthKnowledge}`,
    answerMeaning: {
      portraitJa: answerMeaning.portraitJa.trim(),
      workJa: answerMeaning.workJa.trim(),
      relationJa: answerMeaning.relationJa.trim(),
      handlingJa: answerMeaning.handlingJa.trim(),
      workActionJa: answerMeaning.workActionJa,
      chapterInsightsJa: answerMeaning.chapterInsightsJa,
      compositeJa,
    },
  };
}

/**
 * Case-bound fidelity notes for the offline candidate user message only.
 * Affirmative meaning anchors — do not seed reader prose with wrong-example lists.
 * Common system instructions must not list other cases' concrete actions.
 */
function candidateWorkActionFidelityNote(workActionJa: string): string {
  if (workActionJa.includes('後回しにする作業を先に決める')) {
    return '肯定的な芯: 後回しにする対象を先に一つ決める順序そのものを残す。優先順位の一般論や、着手しやすい作業選びへ薄めない。';
  }
  if (workActionJa.includes('今日はここまで')) {
    return '肯定的な芯: 今日扱う範囲の境界を先に置く判断を残す。着手対象の並べ替えや別作業の優先付けへ薄めない。';
  }
  if (workActionJa.includes('進め方の速さ')) {
    return '肯定的な芯: 生活のリズムに合わせるペース調整を残す。休息手順や再開条件の話へ薄めない。';
  }
  return '肯定的な芯: この一手の文言の意味・対象・順序を残す。';
}

function candidateCaseFidelityNotes(answerMeaning: HybridAiAnswerMeaningJaV1): string[] {
  const handlingInsight = answerMeaning.chapterInsightsJa?.handling ?? '';
  const bundle = [
    answerMeaning.workJa,
    answerMeaning.relationJa,
    answerMeaning.handlingJa,
    answerMeaning.workActionJa ?? '',
    handlingInsight,
    answerMeaning.chapterInsightsJa?.work ?? '',
  ].join('\n');
  const notes: string[] = [];

  if (bundle.includes('全体の図を一度見渡して論点を一本化する')) {
    notes.push(
      '肯定的な芯: 「全体の図を一度見渡して論点を一本化する」は、全体を見渡したうえで論点を一つに絞る再開手順。',
    );
  }
  if (bundle.includes('不安や恐れと決めつけない') || bundle.includes('着手の前に重さが先に立つ')) {
    notes.push(
      '本人が選んだ負担の時点は、手をつける前。',
    );
  }
  return notes;
}

/**
 * Serialize the offline candidate into system/user messages.
 * Reuses the live system contract and selects only useful candidate material.
 * The live serializer and its outbound payload remain separate.
 */
export function serializeHybridAnswerMeaningCandidateToMessagesV1(
  liveMessages: { systemMessage: string; userMessage: string },
  candidate: HybridAiAnswerMeaningCandidatePayloadV1,
): { systemMessage: string; userMessage: string } {
  assertCandidateMeaningSafe(candidate.answerMeaning);
  const { answerMeaning } = candidate;
  const caseFidelityNotes = candidateCaseFidelityNotes(answerMeaning);

  const lengths = ['500〜650字', '600〜800字', '600〜800字', '500〜750字'];
  const chapterSystem = candidate.sections.reduce(
    (text, section, index) => text.replace(section.lengthGuidance, lengths[index]),
    liveMessages.systemMessage,
  );
  const systemMessage = [
    chapterSystem
      .replace(
        'ユーザーを決めつけず、「〜しやすくなります」「〜が合いやすくなります」の形を基本にすること。',
        '本人に向けて自然で洗練された生活語で書く。断定を避けるために同じ語尾を繰り返さず、観察・条件・提案を書き分けること。',
      )
      .replace('同じ人の中の二面、傾向が切り替わる条件', '場面による動きの違い')
      .replace('仕事での判断基準・迷いの原因・具体的な対応', '仕事での判断基準・迷いが出る場面・具体的な対応')
      .replace(' / miさん', ''),
    '',
    '【照合済みの人物像を読み物にする】',
    '編集原則: 解析は深く、言葉はやさしく。読んだ後に、一つの気づきが残る。',
    '出生由来の特徴、いまの回答、統合による解釈、仮定の具体例を混同しないこと。',
    'すでに照合された人物像と章ごとの発見を、読み手が日常を思い出せる言葉にする。場面が違えば現れ方も違う。裏付けのない二面性や、共存した理由、隠れた動機を創作しない。',
    '統合解釈は、材料に置かれた候補だけを使う。資質同士の補完は出生仮説の中の関係であり、本人の経験や行動の原因を示さない。相関を因果として断定しない。材料にない重なり・相違・共存理由は作らない。出生由来材料に根拠があるときだけ、Ⅱ〜Ⅳでも個別性を足す。',
    '定型版由来の洞察は、章ごとの条件付き解釈・提案であり、本人の回答や実際に起きた出来事ではない。本人の回答と区別し、相手の内心を推測しない規則は人物像に転用しないこと。',
    '「ようです」「でしょう」「かもしれません」「大切になるでしょう」の一律反復や一般論で字数を埋めない。仮説の確かさは条件で示すこと。',
    '本人の回答を出生由来の仮説で上書きしないこと。同じ回答の意味を無理に別意味へ変換しないこと。',
    '回答材料の行動・対象・順序・タイミングは言い換えても意味を変えない。具体例でも意味を保持し、他ケースの行動を混入させない。負荷が出る時点を原因に置き換えない。書かれていない価値観・動機・不安・恐れ・他者の感情を事実として補わない。負荷の時点について、気力・不安・恐れを原因として確定することも、原因ではないと除外することもしない。',
    '読者向け本文では、行動の肯定的な意味と順番だけを書くこと。編集ルールの説明、禁止事項の言い換え、誤答例・他ケースの否定例、内部ラベルの露出は書かない。',
    '回答材料を列挙するだけで終わらず、行動が変わる条件を書くこと。単なる特徴の列挙、一般論、抽象的な励まし、過剰な比喩、根拠のない称賛を避ける。',
    '仕事に限らず、身近な予定や暮らしの情景を選び、各章で小さな発見を短い一文に置く。柔らかい生活語と具体的な動詞を使い、性別と結び付けた決めつけや抽象的な励ましを避ける。読者が自分の経験を重ねられるところで章を閉じる。',
    '全体2200〜3000字、中心は約2600字。各章は指定字数帯の下限付近まで、具体的な場面と条件で埋める。言い換えや反復で水増ししない。',
    '読みやすさの目安として、1段落70〜140字、1文35〜55字を意識する。機械的な文字数制限ではなく編集指針として扱う。各章の値は散文とし、意味のまとまりごとに空行で段落を分ける。先に場面・発見・読み解き・生活で使う一手などの流れを組み、各章4〜7段落を目安に話題の変わり目で区切る。最終JSONの各章の文字列に空行を \\n\\n のJSONエスケープとして含める。文字数による機械的な分割はしない。見出しや箇条書きは使わない。',
    'Ⅰ 出生仮説と今の回答の重なりか違いのうち、その人を最もよく描く場面から、ケース固有の書き出しで始める。「あなたの中には」など決まった導入句は使わない。出生の基調と今の回答が重なるところ、別の動きが表に出る場面を描き、負荷の原因に結び付けず、その章だけの結びで閉じる。',
    'Ⅱ 仕事や日常の依頼を一例に、何を比べるうちに迷いが増えるのか、何を基準に区切ると判断できるのかを示す。出生基調との関係があるときは、同じ一手の意味を保ったまま個別性を添える。提案は本人が既にしている行動と区別し、このリクエストの判断の一手の文言を薄めない。',
    'Ⅲ 今の回答にある距離の取り方が現れるやり取りを描く。会話例の契約があるときは契約に沿う短い一例を「」で示す。契約がないときは、回答から分かる距離の取り方や場面を描く。',
    'Ⅳ 負荷が表れる時点、減らす対象、休息の取り方、休んだ後に再開する条件を順に区別する。負荷が出る時点から、どの強みが負荷を生んだかを推定しない。再開のための作業を休息中に課さない。休息前・休息中・再開時を混同しない。負荷の時点は条件として描き、気力や不安の有無を確定しない。',
    '例は「たとえば〜なら」と仮定し、本人の実体験として書かない。材料が弱い箇所は条件付きで述べる。',
    '章ごとに異なる発見・書き出し・結びを置く。資質の関係はⅠ、選び方とそれが活きる場面はⅡ、距離と言葉はⅢ、本人が選んだ休み方から日常へ戻る筋道はⅣで深める。',
    '内部の回答ID、CASE名、解析用ラベルは本文に出さないこと。',
    '購入本文だけで読み解きが完結するよう、各章の結論を欠かさないこと。',
  ].join('\n');

  const userMessage = [
    '【出生由来の仮説（回答の意味を変更する根拠にしない）】',
    `資質の重なりと補い方（出生仮説）: ${candidate.traitReadingJa}`,
    `季節から置く生活リズム: ${candidate.dobContext.seasonDescription}`,
    `続ける・進める場面の生活リズム: ${candidate.dobContext.phaseDescription}`,
    '季節と位相の語彙は取り組む速さや区切りを描くときの補助。回答や出来事の理由には使わない。',
    '',
    '【意味と表現の分離】',
    '保持する意味: 回答の対象・順序・条件、および下に置いた照合済み関係。',
    '編集してよい表現: 説明文の言い回し。材料の逐語再現は求めない。',
    '',
    '【いまの回答から置く材料（生活語。出生由来の基調とは分けて読む）】',
    `仕事と判断: ${answerMeaning.workJa}`,
    `関わりと言葉: ${answerMeaning.relationJa}`,
    `負荷と戻り方: ${answerMeaning.handlingJa}`,
    '',
    ...(answerMeaning.compositeJa
      ? [
          '【構造化した複合解析材料】',
          `出生由来の仮説: ${answerMeaning.compositeJa.birthHypothesesJa}`,
          `現在の回答による事実: ${answerMeaning.compositeJa.answerFactsJa}`,
          `一致・違い・共存: ${answerMeaning.compositeJa.relationsJa}`,
          `強みが働く場面の仮説（Freeと共有）: ${answerMeaning.compositeJa.strengthConditionsJa}`,
          `負担になり得る場面の仮説（Freeと共有）: ${answerMeaning.compositeJa.loadConditionsJa}`,
          ...(answerMeaning.compositeJa.observedLoadTimingJa
            ? [`回答にある負荷の時点: ${answerMeaning.compositeJa.observedLoadTimingJa}`]
            : []),
          `根拠のある統合解釈候補: ${answerMeaning.compositeJa.integrationCandidatesJa}`,
          `章ごとの発見: Ⅰ ${answerMeaning.compositeJa.chapterDiscoveriesJa.identity} Ⅱ ${answerMeaning.compositeJa.chapterDiscoveriesJa.work} Ⅲ ${answerMeaning.compositeJa.chapterDiscoveriesJa.relation} Ⅳ ${answerMeaning.compositeJa.chapterDiscoveriesJa.handling}`,
          ...(answerMeaning.compositeJa.dialogueContractJa
            ? [`会話例の契約: ${answerMeaning.compositeJa.dialogueContractJa}`]
            : []),
          '',
        ]
      : []),
    ...(!answerMeaning.compositeJa ? ['【回答と出生仮説を照合した読み（Ⅰ）】', answerMeaning.portraitJa] : []),
    ...([
      ['Ⅱ', answerMeaning.chapterInsightsJa?.work],
      ['Ⅲ', answerMeaning.chapterInsightsJa?.relation],
      ['Ⅳ', answerMeaning.chapterInsightsJa?.handling],
    ] as const).flatMap(([chapter, insight]) => insight?.trim()
      ? [`【定型版由来の条件付き洞察・提案（${chapter}）】`, insight.trim()]
      : []),
    '',
    ...(answerMeaning.workActionJa
      ? [
          '【判断の一手（Ⅱ・提案）】',
          answerMeaning.workActionJa,
          `（${candidateWorkActionFidelityNote(answerMeaning.workActionJa)}）`,
        ]
      : []),
    ...(caseFidelityNotes.length
      ? ['', '【この回答だけの肯定的な意味の芯】', ...caseFidelityNotes]
      : []),
  ].join('\n');

  return { systemMessage, userMessage };
}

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
import type { ChapterMaterialPack } from './dtrPaidChapterMaterialPack';
import type { PaidDtrIndividualization } from './dtrPaidIndividualization';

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
  'hybrid-prompt-answer-meaning-candidate-v6' as const;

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
  chapterInsightsJa?: { work: string; relation: string; handling: string };
};

export type HybridAiAnswerMeaningCandidatePayloadV1 = HybridAiPromptPayload & {
  candidatePromptVersion: typeof HYBRID_AI_ANSWER_MEANING_CANDIDATE_VERSION;
  answerMeaning: HybridAiAnswerMeaningJaV1;
};

const CANDIDATE_UNSAFE_MEANING =
  /\d{4}-\d{2}-\d{2}|(?:paid|free)\.[a-z0-9_.]+|user[_-]?id|nickname|checkout|stripe|raw[_-]?(?:draft|snapshot)/i;

function assertCandidateMeaningSafe(answerMeaning: HybridAiAnswerMeaningJaV1): void {
  const fields = ['portraitJa', 'workJa', 'relationJa', 'handlingJa'] as const;
  for (const insight of [answerMeaning.workActionJa ?? '', ...Object.values(answerMeaning.chapterInsightsJa ?? {})]) {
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
  return {
    ...buildHybridAiPromptPayload(materialPack, fallbackInd),
    candidatePromptVersion: HYBRID_AI_ANSWER_MEANING_CANDIDATE_VERSION,
    answerMeaning: {
      portraitJa: answerMeaning.portraitJa.trim(),
      workJa: answerMeaning.workJa.trim(),
      relationJa: answerMeaning.relationJa.trim(),
      handlingJa: answerMeaning.handlingJa.trim(),
      workActionJa: answerMeaning.workActionJa,
      chapterInsightsJa: answerMeaning.chapterInsightsJa,
    },
  };
}

/**
 * Case-bound fidelity notes for the offline candidate user message only.
 * Common system instructions must not list other cases' concrete actions.
 */
function candidateWorkActionFidelityNote(workActionJa: string): string {
  if (workActionJa.includes('後回しにする作業を先に決める')) {
    return 'この一手の意味を保持する。優先順位の一般論や、着手しやすい作業を選ぶ話へ薄めない。後回しにする対象を先に決める順序そのものを残す。';
  }
  if (workActionJa.includes('今日はここまで')) {
    return 'この一手の意味を保持する。範囲を先に置く判断であり、別作業の優先順位付けや後回し行動への置換ではない。他ケースの「後回しを先に決める」行動を混入させない。';
  }
  if (workActionJa.includes('進め方の速さ')) {
    return 'この一手の意味を保持する。生活のリズムに合わせるペース調整であり、休息手順や再開条件へ置換しない。';
  }
  return 'この一手の文言の意味を薄めず、別の行動・順序・条件へ置換しない。';
}

function candidateCaseFidelityNotes(answerMeaning: HybridAiAnswerMeaningJaV1): string[] {
  const relationInsight = answerMeaning.chapterInsightsJa?.relation ?? '';
  const handlingInsight = answerMeaning.chapterInsightsJa?.handling ?? '';
  const bundle = [
    answerMeaning.workJa,
    answerMeaning.relationJa,
    answerMeaning.handlingJa,
    answerMeaning.workActionJa ?? '',
    relationInsight,
    handlingInsight,
    answerMeaning.chapterInsightsJa?.work ?? '',
  ].join('\n');
  const notes: string[] = [];

  if (bundle.includes('感じたことを一つ返す')) {
    notes.push(
      '「感じたことを一つ返す」は自分の観察や反応を短く共有すること。相手の感情を受け止めるだけの相づち、受け流し、意図的に軽い返答で流す、へ変えない。',
    );
  }
  if (bundle.includes('結論の前に返す') || bundle.includes('結論の前に一つだけ返す')) {
    notes.push(
      '「結論の前に返す」は返答の保留・先送り・話題の回避ではない。結論の前に短い返答を置く順番である。「わかった、後で詳しく話そう」「詳しい結論はこれから考えますね」のような保留例へ変えない。会話例もその意味に合わせる。',
    );
  }
  if (bundle.includes('違和感を小さく外に出す')) {
    notes.push(
      '「違和感を小さく外に出す」は小さな違和感を言葉にすること。黙って耐える・話題を変える・結論を先送りする、へ変えない。',
    );
  }
  if (bundle.includes('全体の図を一度見渡して論点を一本化する')) {
    notes.push(
      '「全体の図を一度見渡して論点を一本化する」は全体を脇に退けることではない。全体を見渡したうえで論点を一つに絞ることである。',
    );
  }
  if (bundle.includes('不安や恐れと決めつけない')) {
    notes.push(
      '着手前の重さを不安や恐れと決めつけない。根拠のない心理・動機・過去を事実として書かない。',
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
        '本人に向けて自然な日本語で書く。断定を避けるために同じ語尾を繰り返さず、観察・条件・提案を書き分けること。',
      )
      .replace(' / miさん', ''),
    '',
    '【回答材料の統合 — 候補経路のみ】',
    '編集原則: 解析は深く、言葉はやさしく。読んだ後に、一つの気づきが残る。',
    '出生由来の特徴、いまの回答、統合による解釈、仮定の具体例を混同しないこと。',
    '材料に裏付けがあるときだけ、基調・場面差・切り替え条件・現在の回答との一致や違い・強みが負担へ変わる境目・条件付き洞察・実生活での活用を、一人の人物像として結ぶこと。裏付けのない二面性・矛盾・動機を作らない。',
    '共通指示は文章品質・安全性・意味保持に限定する。回答固有の行動・対象・順序・条件は、このリクエストの材料にだけ従う。他ケースの行動を混入させない。',
    '定型版由来の洞察は、章ごとの条件付き解釈・提案であり、本人の回答や実際に起きた出来事ではない。本人の回答と区別し、相手の内心を推測しない規則は人物像に転用しないこと。',
    '「ようです」「でしょう」「かもしれません」「大切になるでしょう」の一律反復や一般論で字数を埋めない。仮説の確かさは条件で示すこと。',
    '本人の回答を出生由来の仮説で上書きしないこと。',
    '回答材料の行動・対象・順序・タイミングは言い換えても意味を変えない。説明文だけでなく具体例の意味も保持する。負荷が出る時点を原因に置き換えない。書かれていない価値観・動機・不安・恐れ・他者の感情を事実として補わない。',
    '内部の編集指示・禁止例・材料ラベルを読者向け本文に露出させないこと。',
    '回答材料を列挙するだけで終わらず、行動が変わる条件を書くこと。単なる特徴の列挙、一般論、抽象的な励ましを避ける。',
    '人物の意外な一面、相反する特徴が共存する理由、特徴が切り替わる条件、得意なことが負担へ変わる場面、本人に合った具体的な行動、読み返したくなる洞察を、生活語で書くこと。',
    '全体2200〜3000字、中心は約2600字。各章は指定字数帯の下限付近まで、具体的な場面と条件で埋める。言い換えや反復で水増ししない。',
    '読みやすさの目安として、1段落70〜140字、1文35〜55字を意識する。機械的な文字数制限ではなく編集指針として扱う。',
    'Ⅰ 出生仮説と今の回答の重なりか違いのうち、その人を最もよく描く場面から、ケース固有の書き出しで始める。「あなたの中には」など決まった導入句は使わない。何が変わるともう一面が出るか、力が生きる条件と負担になる境目を描き、その章だけの結びで閉じる。',
    'Ⅱ 仕事や日常の依頼を一例に、何を比べるうちに迷いが増えるのか、何を基準に区切ると判断できるのかを示す。提案は本人が既にしている行動と区別し、このリクエストの判断の一手の文言を薄めない。',
    'Ⅲ 近い人とのやり取りで負担が重なる条件を描き、このリクエストの回答焦点に沿う短い会話例を「」で必ず示す。応答の意味を保留・先送り・受け流しへ変えない。「返答を返す」など同語反復を避ける。何をいつ返すか、その順番の意味まで書く。',
    'Ⅳ 負荷が表れる時点、減らす対象、休息の取り方、休んだ後に再開する条件を順に区別する。再開のための作業を休息中に課さない。',
    '例は「たとえば〜なら」と仮定し、本人の実体験として書かない。材料が弱い箇所は条件付きで述べる。',
    '根拠のない性格、過去、能力、相手の内心は書かないこと。',
    '章の役割を守り、同じ助言を言い換えて繰り返さないこと。章ごとに異なる役割・書き出し・結びを保つこと。',
    '内部の回答ID、CASE名、解析用ラベルは本文に出さないこと。',
    '購入本文だけで読み解きが完結するよう、各章の結論を欠かさないこと。',
  ].join('\n');

  const userMessage = [
    '【出生由来の仮説（回答の意味を変更する根拠にしない）】',
    candidate.traitContext.interactionNote,
    candidate.traitContext.blueprintDescription,
    '',
    '【いまの回答から置く材料（生活語。出生由来の基調とは分けて読む）】',
    `仕事と判断: ${answerMeaning.workJa}`,
    `関わりと言葉: ${answerMeaning.relationJa}`,
    `負荷と戻り方: ${answerMeaning.handlingJa}`,
    '',
    '【回答と出生仮説を照合した読み（Ⅰ）】',
    answerMeaning.portraitJa,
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
      ? ['', '【この回答だけの意味保持】', ...caseFidelityNotes]
      : []),
  ].join('\n');

  return { systemMessage, userMessage };
}

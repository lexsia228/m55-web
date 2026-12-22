import { CHAPTER_CATALOG, getChapterTitle } from '../compatibility/pairReadingCatalog.v1';
import type { ChapterId } from '../compatibility/pairReadingTypes';

/**
 * Post-generation quality / tone passes for Lane A consult replies.
 * Runs only after output-side safety sanitizer returns allow (no block / 422).
 * Does not replace medical/legal/financial/refusal handling — see m55AiOutputSanitizer.
 */

export type M55ConsultReplyQualityProductLane = 'pair_included_reply';

export type M55ConsultReplyQualityOptions = {
  productLane?: M55ConsultReplyQualityProductLane;
};
export type M55ConsultReplyQualityCategory =
  | 'generic_advice'
  | 'over_empathy_counseling'
  | 'outcome_guarantee'
  | 'other_check_first'
  | 'heavy_self_mgmt';

export type ApplyM55ConsultReplyQualityResult = {
  text: string;
  replacementCount: number;
  categoriesTriggered: M55ConsultReplyQualityCategory[];
};

type PhraseRule = {
  category: M55ConsultReplyQualityCategory;
  from: string;
  to: string;
};

type RegexRule = {
  category: M55ConsultReplyQualityCategory;
  pattern: RegExp;
  replace: (substring: string) => string;
};

/** Do not deliver quality-mangled ultra-short output. */
const MIN_OUTPUT_LENGTH = 50;

/**
 * Scoped phrase replacements (longest match first).
 * Avoid standalone 修復 / 深化 — too broad per TARGET-MAPPING.
 */
const PHRASE_RULES_UNSORTED: PhraseRule[] = [
  {
    category: 'generic_advice',
    from: '心に影響を与えているかもしれません',
    to: '心が張りつめやすい状態につながりやすいです',
  },
  {
    category: 'generic_advice',
    from: 'スムーズに進められる可能性があります',
    to: '進め方を選び直しやすくなります',
  },
  {
    category: 'generic_advice',
    from: '良いことが多いです',
    to: '良い面もあります',
  },
  {
    category: 'generic_advice',
    from: '手助けになることが多いです',
    to: '手助けになります',
  },
  {
    category: 'generic_advice',
    from: '解消していくことができることが多いです',
    to: '解消していきやすいです',
  },
  {
    category: 'generic_advice',
    from: 'できることが多いです',
    to: 'できます',
  },
  {
    category: 'other_check_first',
    from: '相手の意見や気持ちを確認する',
    to: 'いまの中で、言葉と距離を一度分けてみる',
  },
  {
    category: 'generic_advice',
    from: 'してみてはいかがでしょうか',
    to: 'いまの場面では、ここだけ試せます',
  },
  {
    category: 'generic_advice',
    from: 'してみてはどうでしょうか',
    to: 'いまの場面では、ここだけ試せます',
  },
  {
    category: 'generic_advice',
    from: '手助けになると思います',
    to: '相談の場面に戻しやすいです',
  },
  {
    category: 'generic_advice',
    from: '役立つかもしれません',
    to: '相談の場面に戻しやすいです',
  },
  {
    category: 'generic_advice',
    from: '役に立つかもしれません',
    to: '相談の場面に戻しやすいです',
  },
  {
    category: 'heavy_self_mgmt',
    from: '自分の限界を意識する',
    to: 'いま抱えすぎている線を見る',
  },
  {
    category: 'heavy_self_mgmt',
    from: '自分の限界を意識',
    to: 'いま抱えすぎている線を見',
  },
  {
    category: 'other_check_first',
    from: '相手に直接尋ねてみる',
    to: 'いまの中で、言葉と距離を一度分けてみる',
  },
  {
    category: 'other_check_first',
    from: 'あなたはどう思っているの？',
    to: 'いま自分の中で、どこが引っかかっているかを見る',
  },
  {
    category: 'over_empathy_counseling',
    from: '深化につながる',
    to: '見え方を深めやすくする',
  },
  {
    category: 'outcome_guarantee',
    from: '安定につながる',
    to: '落ち着きを取り戻しやすくする材料になる',
  },
  {
    category: 'over_empathy_counseling',
    from: '関係の修復',
    to: '距離の取り直し',
  },
  {
    category: 'over_empathy_counseling',
    from: '心的負担',
    to: '心が張りつめやすい状態',
  },
  {
    category: 'over_empathy_counseling',
    from: '心の安定',
    to: '落ち着いて考え直す余白',
  },
  {
    category: 'generic_advice',
    from: 'お勧めします',
    to: 'まずはここからで十分です',
  },
  {
    category: 'generic_advice',
    from: 'おすすめします',
    to: 'まずはここからで十分です',
  },
  {
    category: 'generic_advice',
    from: '効果的です',
    to: '使いやすいです',
  },
  {
    category: 'generic_advice',
    from: '効果的な',
    to: '使いやすい',
  },
  {
    category: 'generic_advice',
    from: '重要です',
    to: 'ここに立ち返ると見えやすいです',
  },
  {
    category: 'generic_advice',
    from: 'ことが重要です',
    to: '手がかりになります',
  },
  {
    category: 'generic_advice',
    from: '大切です',
    to: 'ここに意識を向けると見えやすくなります',
  },
  {
    category: 'generic_advice',
    from: 'ことが大切です',
    to: '手がかりになります',
  },
  {
    category: 'over_empathy_counseling',
    from: '受け止めます',
    to: 'その気持ちの重さは自然です',
  },
  {
    category: 'other_check_first',
    from: 'どう思っているの？',
    to: 'いま自分の中で、どこが引っかかっているかを見る',
  },
  {
    category: 'generic_advice',
    from: '誰にでも起こりうる',
    to: 'このプレミアムレポートの傾向として見える範囲では',
  },
  {
    category: 'over_empathy_counseling',
    from: 'まずは受け入れることが大切',
    to: 'いまの無理の置き所を見る',
  },
  {
    category: 'generic_advice',
    from: '焦らず自分のペースで',
    to: 'いまの場面で選べる歩幅で',
  },
  {
    category: 'generic_advice',
    from: '一般的には',
    to: 'この抜粋では',
  },
  {
    category: 'generic_advice',
    from: '自分の心の声に耳を傾ける',
    to: '相談文の具体語と照らす',
  },
  {
    category: 'generic_advice',
    from: '新しいカフェに行ってみる',
    to: 'いま書いた場面に近い小さな一手にする',
  },
  {
    category: 'generic_advice',
    from: '他者と比較せず',
    to: 'プレミアムレポートの章の観点だけに留める',
  },
  {
    category: 'generic_advice',
    from: '無理に行動しなくて大丈夫です',
    to: '今日の一手は1つに絞る',
  },
  {
    category: 'generic_advice',
    from: '自分らしく進みましょう',
    to: 'プレミアムレポートの章を読み直して選び直す',
  },
  {
    category: 'over_empathy_counseling',
    from: '自然なことです',
    to: 'その重さは場面に応じて出やすい',
  },
];

const PAIR_INCLUDED_REPLY_PHRASE_RULES_UNSORTED: PhraseRule[] = [
  {
    category: 'generic_advice',
    from: 'お互いを理解し合うことが大切です',
    to: 'いまの距離感と言葉の出方を一度分けて見られます',
  },
  {
    category: 'generic_advice',
    from: '関係性が良くなるでしょう',
    to: 'いまのやりとりの形を少し選び直しやすくなります',
  },
  {
    category: 'generic_advice',
    from: '関係がうまくいくはずです',
    to: 'いまの場面では、ペースと距離を揃え直しやすいです',
  },
  {
    category: 'other_check_first',
    from: '相手の意図を確認することが重要であるとされています',
    to: 'いまの距離と言葉の出方を一度分けて見る材料になります',
  },
];

const PHRASE_RULES = [...PHRASE_RULES_UNSORTED].sort((a, b) => b.from.length - a.from.length);
const PAIR_INCLUDED_REPLY_PHRASE_RULES = [...PAIR_INCLUDED_REPLY_PHRASE_RULES_UNSORTED].sort(
  (a, b) => b.from.length - a.from.length,
);

const REGEX_RULES: RegexRule[] = [
  {
    category: 'outcome_guarantee',
    pattern: /([^。\n]{1,40})につながります/g,
    replace: (lead) => `${lead.trimEnd()}につながることがあります`,
  },
];

/** Living-language rewrites for cold/generic paid-reply wording (post-pass). */
const LIVING_LANGUAGE_OUTPUT_REWRITES: PhraseRule[] = [
  {
    category: 'generic_advice',
    from: '実践可能な整え方を提案していきます',
    to: '今日から試せる整え方を見ていきます',
  },
  {
    category: 'generic_advice',
    from: '意図的にコミュニケーションの機会を増やすことが必要です',
    to: '意識して、短くやりとりする機会を作ると整理しやすいです',
  },
  {
    category: 'generic_advice',
    from: '意図的にコミュニケーションの機会を増やす',
    to: '意識して、短くやりとりする機会を作る',
  },
  {
    category: 'generic_advice',
    from: '自分自身を労わることも忘れずに行ってみてください',
    to: '今日は一段小さく休むことも試してみてください',
  },
  {
    category: 'generic_advice',
    from: '周囲とのコミュニケーションを増やす',
    to: '伝え方を少し変えてみる',
  },
  {
    category: 'generic_advice',
    from: 'コミュニケーションの機会を増やす',
    to: '短くやりとりする機会を作る',
  },
  {
    category: 'generic_advice',
    from: 'コミュニケーションを増やす',
    to: '伝え方を少し変えてみる',
  },
  {
    category: 'generic_advice',
    from: 'リフレッシュの時間を設定する',
    to: '短く休む時間を先に決める',
  },
  {
    category: 'generic_advice',
    from: '考えてみることが必要です',
    to: '少し視点を変えてみるだけでも、楽になることがあります',
  },
  {
    category: 'generic_advice',
    from: '忘れずに行ってみてください',
    to: '試してみてください',
  },
  {
    category: 'generic_advice',
    from: 'エネルギーを回復させること',
    to: '力を戻すこと',
  },
  {
    category: 'generic_advice',
    from: 'エネルギーを維持しやすくなる',
    to: '動きやすさを保ちやすくなる',
  },
  { category: 'generic_advice', from: '再構築する', to: '少し組み直す' },
  { category: 'generic_advice', from: '軽減する', to: '和らげる' },
  { category: 'generic_advice', from: '自分自身を労わる', to: '今日は一段小さく休む' },
  { category: 'generic_advice', from: 'フィードバックループ', to: '短いやりとり' },
  { category: 'over_empathy_counseling', from: '自己否定', to: '自分を責めやすい状態' },
  { category: 'generic_advice', from: '再構築', to: '組み直し' },
  { category: 'generic_advice', from: '軽減', to: '和らげる' },
  { category: 'generic_advice', from: '有効です', to: '使いやすいです' },
  { category: 'generic_advice', from: '有効な', to: '使いやすい' },
  { category: 'generic_advice', from: 'リフレッシュ', to: '休息' },
  { category: 'over_empathy_counseling', from: 'ストレス', to: '張りつめ' },
  { category: 'over_empathy_counseling', from: '不安', to: '心配' },
  { category: 'over_empathy_counseling', from: '消耗', to: '疲れがたまる' },
  { category: 'over_empathy_counseling', from: '要因', to: '背景' },
  { category: 'over_empathy_counseling', from: '負荷', to: '無理' },
  { category: 'generic_advice', from: 'ここが論点になりやすいです', to: 'ここに立ち返ると見えやすいです' },
  {
    category: 'generic_advice',
    from: 'コミュニケーションを意識的に増やす',
    to: '短いやりとりを少し増やす',
  },
  {
    category: 'generic_advice',
    from: 'コミュニケーションを意識的に増やし',
    to: '短いやりとりを少し増やし',
  },
  { category: 'generic_advice', from: '休息の時間を設定して', to: '少し休む時間を作って' },
  { category: 'generic_advice', from: '休息の時間を設定', to: '少し休む時間を作る' },
  { category: 'generic_advice', from: '効果的に届く', to: '届きやすくなる' },
  { category: 'generic_advice', from: '高いエネルギー', to: '強く動く力' },
  { category: 'over_empathy_counseling', from: '疲労感', to: '疲れ' },
  { category: 'generic_advice', from: '試みてください', to: '試してみてください' },
  { category: 'generic_advice', from: '視点の補助線として', to: '見直すときの目印として' },
  { category: 'generic_advice', from: '見方の補助線として', to: '見直すときの目印として' },
  { category: 'generic_advice', from: '視点の補助線', to: '見直すときの目印' },
  { category: 'generic_advice', from: '見方の補助線', to: '見直すときの目印' },
  {
    category: 'generic_advice',
    from: '無理が出やすい状況に直面した際には',
    to: 'しんどさが出てきたときは',
  },
  {
    category: 'generic_advice',
    from: '無理が出やすい場面を考えると',
    to: 'いましんどさが出やすいのは、たとえばこんな場面です',
  },
  { category: 'generic_advice', from: 'これらの背景が影響して', to: 'この流れが重なると' },
  {
    category: 'generic_advice',
    from: '言葉や行動で伝えることに得意なあなた',
    to: '言葉や行動で伝えることが得意なあなた',
  },
  {
    category: 'over_empathy_counseling',
    from: '自分を責めやすい状態の感情',
    to: '自分を責めやすい気持ち',
  },
  {
    category: 'over_empathy_counseling',
    from: '無理となっているようです',
    to: 'しんどさにつながっているようです',
  },
  // Generic coaching leakage
  {
    category: 'generic_advice',
    from: 'より良いコミュニケーションを',
    to: '伝わりやすいやりとりを',
  },
  {
    category: 'generic_advice',
    from: 'より良いコミュニケーション',
    to: '伝わりやすいやりとり',
  },
  {
    category: 'generic_advice',
    from: 'コミュニケーションが生まれます',
    to: 'やりとりが生まれやすくなります',
  },
  // Cold language leakage
  {
    category: 'over_empathy_counseling',
    from: '自己評価が低下しやすい',
    to: '自分を責める方向に寄りやすい',
  },
  {
    category: 'over_empathy_counseling',
    from: '自己評価が低下します',
    to: '気持ちが沈みやすくなります',
  },
  {
    category: 'over_empathy_counseling',
    from: '自己評価が低下する',
    to: '気持ちが沈みやすい',
  },
];
const LIVING_LANGUAGE_OUTPUT_REWRITES_SORTED = [...LIVING_LANGUAGE_OUTPUT_REWRITES].sort(
  (a, b) => b.from.length - a.from.length,
);

/**
 * Repeat caps only where the replacement is a same-strength paraphrase of the whole phrase.
 * 「かもしれません」「可能性があります」「ことが多いです」 are not capped here:
 * CONSULT_REPLY_QUALITY_VOICE_JA asks generation to use them sparingly, but splicing
 * 「出やすいです」 onto the preceding verb changes possibility into tendency and breaks grammar.
 * When a safe same-strength rewrite cannot be fixed from the ending alone, the clause is kept.
 */
const PHRASE_OCCURRENCE_LIMITS: {
  phrase: string;
  maxKeep: number;
  replacement: string;
  category: M55ConsultReplyQualityCategory;
}[] = [
  {
    phrase: '最初の手がかりになります',
    maxKeep: 1,
    replacement: '手がかりになります',
    category: 'generic_advice',
  },
  {
    phrase: '整理しやすくなります',
    maxKeep: 2,
    replacement: '見えやすくなります',
    category: 'generic_advice',
  },
];

/** Chapter title lines from report context — do not rewrite. */
const CHAPTER_TITLE_LINE = /^\s*【[^】]+】\s*$/;

function applyPhraseRules(
  line: string,
  categories: Set<M55ConsultReplyQualityCategory>,
  phraseRules: readonly PhraseRule[] = PHRASE_RULES,
): { text: string; count: number } {
  let text = line;
  let count = 0;

  for (const rule of phraseRules) {
    if (!text.includes(rule.from)) continue;
    const parts = text.split(rule.from);
    if (parts.length <= 1) continue;
    text = parts.join(rule.to);
    count += parts.length - 1;
    categories.add(rule.category);
  }

  return { text, count };
}

function applyRegexRules(
  line: string,
  categories: Set<M55ConsultReplyQualityCategory>,
): { text: string; count: number } {
  let text = line;
  let count = 0;

  for (const rule of REGEX_RULES) {
    text = text.replace(rule.pattern, (...args: string[]) => {
      count += 1;
      categories.add(rule.category);
      return rule.replace(args[1] ?? '');
    });
  }

  return { text, count };
}

function limitPhraseOccurrences(
  text: string,
  categories: Set<M55ConsultReplyQualityCategory>,
): { text: string; count: number } {
  let out = text;
  let count = 0;

  for (const rule of PHRASE_OCCURRENCE_LIMITS) {
    if (!out.includes(rule.phrase)) continue;
    const parts = out.split(rule.phrase);
    if (parts.length <= 1) continue;

    let seen = 0;
    const rebuilt: string[] = [];
    for (let i = 0; i < parts.length; i += 1) {
      rebuilt.push(parts[i] ?? '');
      if (i < parts.length - 1) {
        seen += 1;
        if (seen <= rule.maxKeep) {
          rebuilt.push(rule.phrase);
        } else {
          count += 1;
          categories.add(rule.category);
          rebuilt.push(rule.replacement);
        }
      }
    }
    out = rebuilt.join('');
  }

  return { text: out, count };
}

function applyLivingLanguageOutputRewrites(
  line: string,
  categories: Set<M55ConsultReplyQualityCategory>,
): { text: string; count: number } {
  let text = line;
  let count = 0;
  for (const rule of LIVING_LANGUAGE_OUTPUT_REWRITES_SORTED) {
    if (!text.includes(rule.from)) continue;
    const parts = text.split(rule.from);
    if (parts.length <= 1) continue;
    text = parts.join(rule.to);
    count += parts.length - 1;
    categories.add(rule.category);
  }
  return { text, count };
}

function repairBrokenJapaneseParticles(text: string): string {
  return text.replace(/ことがを/g, 'ことを').replace(/ものがを/g, 'ものを');
}

/** Repair duplicate-verb and splice artifacts from phrase/regex rewrites. */
export function repairConsultReplyGrammarArtifacts(text: string): string {
  let out = repairBrokenJapaneseParticles(text);
  const replacements: [string, string][] = [
    ['和らげるする手助け', '和らげる手がかり'],
    ['手がかり手助け', '手がかり'],
    ['短い短い往復', '短いやりとり'],
    ['短い往復', '短いやりとり'],
    ['組み直しする', '少し組み直す'],
    ['和らげるする', '和らげる'],
    ['短い短い', '短い'],
    ['短いやりとりのやりとり', '短いやりとり'],
    ['短い休息する', '少し休む'],
    ['休息する時間', '少し休む時間'],
    ['ことがここに意識を向けると見えやすくなります', '手がかりになります'],
    ['ことがここを手がかりに見ると整理しやすいです', '手がかりになります'],
    ['ことが必要です', 'ことで、整理しやすくなります'],
    ['コミュニケーションの機会を増やす', '短くやりとりする機会を作る'],
    ['自分自身を労わる', '今日は一段小さく休む'],
    ['忘れずに行ってみてください', '試してみてください'],
    ['まずまずは', 'まずは'],
    ['少し休む時間を作るし', '少し休む時間を作り'],
    ['届きやすくなるようになります', '届きやすくなります'],
    ['場面です、特に', '場面です。特に'],
    ['この流れが重なるといる', 'この流れが重なると'],
    ['です、この流れ', 'です。この流れ'],
    ['これらの背景が影響していることが多いです', 'この流れが重なることが多いです'],
    ['この流れが重なるとことが', 'この流れが重なることが'],
    ['少し視点を変えて少し視点を変えてみる', '少し視点を変えてみる'],
    [
      '短くやりとりする機会を作る最初の手がかりになります',
      '短くやりとりする機会を作ると、整理しやすくなります',
    ],
    [
      '自分自身の感情に目を向ける最初の手がかりになります',
      'まずは、自分の気持ちに目を向けてみてください',
    ],
    [
      'その感覚に気づく最初の手がかりになります',
      'その感覚に気づくことが、最初の手がかりになります',
    ],
    [
      '確認する最初の手がかりになります',
      '確認してみると、今の進め方を整えやすくなります',
    ],
    ['作るして', '作って'],
    ['になる出やすいです', 'になることがあります'],
    ['せる出やすいです', 'せることがあります'],
    ['できる出やすいです', 'できることがあります'],
    ['なる出やすいです', 'なることがあります'],
  ];
  for (const [from, to] of replacements) {
    if (!out.includes(from)) continue;
    out = out.split(from).join(to);
  }
  out = out.replace(
    /([^。]{1,40})する整理しやすくなります/g,
    '$1すると整理しやすくなります',
  );
  out = out.replace(
    /([^。]{1,40})していく整理しやすくなります/g,
    '$1していくと整理しやすくなります',
  );
  out = out.replace(/([^。]{1,40})を意識する整理しやすくなります/g, '$1を意識すると整理しやすくなります');
  out = out.replace(/手助けになることが多いです/g, '手助けになります');
  out = out.replace(/できることが多いです/g, 'できます');
  out = out.replace(/良いことが多いです/g, '良い面もあります');
  return out;
}

const FIRST_HANDGRIP_PHRASE = '最初の手がかりになります';
const FIRST_HANDGRIP_MAX = 1;
const FIRST_HANDGRIP_OVERFLOW = '手がかりになります';

/** Cap repeated repair-phrase injection in one reply. */
export function limitConsultReplyPhraseOccurrences(
  text: string,
  phrase: string,
  maxKeep: number,
  replacement: string,
): string {
  if (!text.includes(phrase)) return text;
  const parts = text.split(phrase);
  if (parts.length <= 1) return text;

  let seen = 0;
  const rebuilt: string[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    rebuilt.push(parts[i] ?? '');
    if (i < parts.length - 1) {
      seen += 1;
      rebuilt.push(seen <= maxKeep ? phrase : replacement);
    }
  }
  return rebuilt.join('');
}

function applyToLine(
  line: string,
  categories: Set<M55ConsultReplyQualityCategory>,
  phraseRules: readonly PhraseRule[] = PHRASE_RULES,
): { text: string; count: number } {
  if (CHAPTER_TITLE_LINE.test(line)) {
    return { text: line, count: 0 };
  }

  const phrase = applyPhraseRules(line, categories, phraseRules);
  const living = applyLivingLanguageOutputRewrites(phrase.text, categories);
  const regex = applyRegexRules(living.text, categories);
  return { text: regex.text, count: phrase.count + living.count + regex.count };
}

const PAIR_CHAPTER_KEY_TOKEN = '(?:you_pace|other_pace|pair_gap|topic_deep|today_clue|about)';

export function containsPairConsultChapterKeyLeakage(text: string): boolean {
  return new RegExp(
    `(?:^|[^\\w])ch_${PAIR_CHAPTER_KEY_TOKEN}(?:[^\\w]|$)|_ch_${PAIR_CHAPTER_KEY_TOKEN}\\b|\\[ch_${PAIR_CHAPTER_KEY_TOKEN}\\]`,
    'i',
  ).test(text);
}

function publicTitleForChapterKey(key: ChapterId, topicLabel?: string | null): string {
  if (key === 'ch_topic_deep') {
    return topicLabel?.trim() || '話題に沿った章';
  }
  return getChapterTitle(key);
}

function repairPairChapterReplacementArtifacts(text: string): string {
  let out = text;
  out = out.replace(/、\s+の/g, 'の');
  out = out.replace(/。\s+の/g, '。');
  out = out.replace(/であるのでは/g, 'である');
  out = out.replace(/[ \t]{2,}/g, ' ');
  out = out.replace(/\n{3,}/g, '\n\n');
  return out.trim();
}

/** Replace known Pair chapter keys with catalog public titles (no bare deletion). */
export function replacePairConsultInternalChapterIdentifiers(
  text: string,
  options: { topicLabel?: string | null } = {},
): string {
  let out = text;
  for (const entry of CHAPTER_CATALOG) {
    const key = entry.id;
    const title = publicTitleForChapterKey(key, options.topicLabel);
    const esc = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`\\[${esc}\\]`, 'gi'), title);
    out = out.replace(new RegExp(`[（(]\\s*${esc}\\s*[）)]`, 'gi'), `（${title}）`);
    out = out.replace(new RegExp(`[「『"']${esc}[」』"']`, 'gi'), `「${title}」`);
    out = out.replace(new RegExp(esc, 'gi'), title);
  }
  return repairPairChapterReplacementArtifacts(out);
}

/** @deprecated Use replacePairConsultInternalChapterIdentifiers */
export function stripPairConsultInternalIdentifierLeakage(text: string): string {
  return replacePairConsultInternalChapterIdentifiers(text);
}

function isPairConsultQualityMode(text: string, options?: M55ConsultReplyQualityOptions): boolean {
  return options?.productLane === 'pair_included_reply' || containsPairConsultChapterKeyLeakage(text);
}

/**
 * Light phrase quality passes on safety-allowed consult reply text.
 * Never blocks, refuses, or short-circuits RPC.
 */
export function applyM55ConsultReplyQualityPasses(
  input: string,
  options?: M55ConsultReplyQualityOptions,
): ApplyM55ConsultReplyQualityResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { text: trimmed, replacementCount: 0, categoriesTriggered: [] };
  }

  const pairMode = isPairConsultQualityMode(trimmed, options);
  const baseText = pairMode ? replacePairConsultInternalChapterIdentifiers(trimmed) : trimmed;
  const phraseRules = pairMode
    ? [...PAIR_INCLUDED_REPLY_PHRASE_RULES, ...PHRASE_RULES]
    : PHRASE_RULES;

  const categories = new Set<M55ConsultReplyQualityCategory>();
  let replacementCount = 0;
  const lines = baseText.split('\n');
  const outLines: string[] = [];

  for (const line of lines) {
    const applied = applyToLine(line, categories, phraseRules);
    outLines.push(applied.text);
    replacementCount += applied.count;
  }

  let text = outLines.join('\n');
  const limited = limitPhraseOccurrences(text, categories);
  text = limited.text;
  replacementCount += limited.count;

  text = repairConsultReplyGrammarArtifacts(text);
  text = limitConsultReplyPhraseOccurrences(
    text,
    FIRST_HANDGRIP_PHRASE,
    FIRST_HANDGRIP_MAX,
    FIRST_HANDGRIP_OVERFLOW,
  );

  if (pairMode) {
    text = replacePairConsultInternalChapterIdentifiers(text);
  }

  // Fail-closed only when a long reply would be over-shortened by replacements.
  if (
    baseText.length >= MIN_OUTPUT_LENGTH &&
    text.trim().length < MIN_OUTPUT_LENGTH
  ) {
    return {
      text: baseText,
      replacementCount: 0,
      categoriesTriggered: [],
    };
  }

  return {
    text,
    replacementCount,
    categoriesTriggered: [...categories],
  };
}

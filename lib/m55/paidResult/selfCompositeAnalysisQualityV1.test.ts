/**
 * Wave 2 Self composite analysis quality — affected fixture checks.
 * Deterministic / mock only. No live AI, purchase, or production calls.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { validateSelfV9Candidate } from '../../../scripts/validate-self-v9-candidate';
import { DTR_CORE_LIGHT_V1 } from '../../oneTimeCheckout';
import { resetCalendarBundleCacheForTests } from '../calendar/loadCalendarBundle';
import { buildV2FulfillmentSnapshotFromFields } from '../compositeStem/buildV2FulfillmentSnapshot';
import { ENGINE_VERSION_V2 } from '../compositeStem/constants';
import { resolveDisplayedDtrEnvelope } from '../compositeStem/resolveDisplayedDtrEnvelope';
import type { DtrReportSnapshotReadRow } from '../compositeStem/storedEnvelopeRead';
import { composePaidIndividualizationFromEngineContext } from '../dtrPaidIndividualizationCompose';
import { AXIS_DATA, AXIS_LABELS, INTERACTION_NOTE } from '../dtrPaidModules';
import { compositionStructureVizForStem, essenceStabilityVizForStem, identityDesignVizForStem } from '../dtrEngine';
import { buildPaidDtrChapterMaterialPack } from '../dtrPaidChapterMaterialPack';
import {
  buildHybridAiAnswerMeaningCandidatePayloadV1,
  buildHybridAiPromptPayload,
  serializeHybridAnswerMeaningCandidateToMessagesV1,
} from '../dtrHybridAiPrompt';
import { serializeHybridPayloadToMessages } from '../dtrOpenAiHybridAiProvider';
import { createMockHybridAiProvider } from '../dtrHybridAiProvider';
import { runHybridAiSnapshotGeneration } from '../dtrHybridAiSnapshotGeneration';
import { ensureCompleteFreeAnswerSet } from '../freeResult/ensureFreeAnswerSetCompleteV1';
import { resolveDobAxes, resolveFreeAxes } from '../freeResult/buildFreeFiveViewCompositionV1';
import { buildFreeDepthAnalysisV1 } from '../freeResult/buildFreeDepthAnalysisV1';
import { sharedCompositeReadings } from '../freeResult/personalFreeFusedInsightSpecV3';
import { lintPersonalPrimaryCopy } from '../freeResult/personalFreeManifestationV4';
import {
  buildAnswerDerivedMeaningJaV1,
  buildPaidSavedReportChapterBodiesV1,
  hashChapterBodiesForEquality,
} from './buildPaidSavedReportChapterBodiesV1';
import { parseReportBodyBlocks } from './reportBodyBlocks';
import {
  buildPurchaseInputSnapshotV1,
  purchaseInputExtraJson,
} from './purchaseInputSnapshotV1';

const INTERNAL_LEAK =
  /paid\.|free\.|paid_ch|report_preview|CASE|stemLane|s1_identity|s2_composition/;

function freeCore(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    'free.start_style': 'free.start_style.map_first',
    'free.decision_style': 'free.decision_style.sort_first',
    'free.recovery_style': 'free.recovery_style.pause_short',
    'free.distance_style': 'free.distance_style.close_careful',
    'free.change_style': 'free.change_style.adjust_fast',
    ...overrides,
  };
}

function paidCore(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    'paid.work_focus': 'paid.work_focus.priority',
    'paid.decision_friction': 'paid.decision_friction.too_many',
    'paid.relation_focus': 'paid.relation_focus.words',
    'paid.fatigue_signal': 'paid.fatigue_signal.after_push',
    'paid.recovery_sequence': 'paid.recovery_sequence.pause_first',
    'paid.restart_condition': 'paid.restart_condition.overview_first',
    ...overrides,
  };
}

function profile(birthDate: string, nickname = 'QA') {
  return {
    nickname,
    birthDate,
    birthTime: null,
    birthplace: null,
    timezone: null,
    birthTimeUnknown: true as const,
    country: 'JP',
  };
}

function buildPremium(params: {
  birthDate: string;
  freeAnswerSet: Record<string, string>;
  paidAnswerSet: Record<string, string>;
  nickname?: string;
}) {
  resetCalendarBundleCacheForTests();
  const fields = profile(params.birthDate, params.nickname);
  const completeFree = ensureCompleteFreeAnswerSet(params.freeAnswerSet);
  assert.ok(completeFree);
  const v2 = buildV2FulfillmentSnapshotFromFields(fields);
  const purchase = buildPurchaseInputSnapshotV1({
    userId: 'wave2_fixture_user',
    productId: DTR_CORE_LIGHT_V1,
    profile: fields,
    freeAnswerSet: completeFree!,
    paidAnswerSet: params.paidAnswerSet,
    stemLaneIndex: v2.engine_context_json.stemLaneIndex,
    createdAt: '2026-12-26T00:00:00.000Z',
  });
  assert.equal(purchase.ok, true);
  const report = buildV2FulfillmentSnapshotFromFields(fields, {
    purchaseInput: purchase.value,
  });
  const ind = composePaidIndividualizationFromEngineContext(report.engine_context_json);
  const pack = buildPaidDtrChapterMaterialPack(report.engine_context_json, ind);
  const bodies = buildPaidSavedReportChapterBodiesV1({
    draft: purchase.value.individualization,
    materialPack: pack,
  });
  const prompt = buildHybridAiPromptPayload(pack, ind);
  const messages = serializeHybridPayloadToMessages(prompt);
  const meaning = buildAnswerDerivedMeaningJaV1(purchase.value.individualization);
  const candidate = buildHybridAiAnswerMeaningCandidatePayloadV1(pack, ind, meaning);
  const candidateMessages = serializeHybridAnswerMeaningCandidateToMessagesV1(
    messages,
    candidate,
  );
  return {
    fields,
    purchase: purchase.value,
    report,
    bodies,
    prompt,
    messages,
    meaning,
    candidate,
    candidateMessages,
    ind,
    pack,
  };
}

describe('Wave 2 Self free-result answer grounding', () => {
  it('does not overwrite an adjust answer with a rebuild intention', () => {
    const built = buildFreeDepthAnalysisV1({
      birthDate: '1983-02-28',
      stemLaneIndex: 9,
      freeAnswerSet: ensureCompleteFreeAnswerSet(freeCore())!,
    });
    assert.equal(built.ok, true);
    if (!built.ok) return;
    assert.doesNotMatch(built.value.manifestationJa, /やり直すつもり/);
    assert.match(built.value.manifestationJa, /変わったところだけ直す/);
    assert.deepEqual(lintPersonalPrimaryCopy(built.value.headlineJa), []);
  });

  it('same DOB with different free answers changes the free reading', () => {
    const a = buildFreeDepthAnalysisV1({
      birthDate: '1990-01-15',
      stemLaneIndex: 2,
      freeAnswerSet: ensureCompleteFreeAnswerSet(freeCore())!,
    });
    const b = buildFreeDepthAnalysisV1({
      birthDate: '1990-01-15',
      stemLaneIndex: 2,
      freeAnswerSet: ensureCompleteFreeAnswerSet(
        freeCore({
          'free.start_style': 'free.start_style.try_first',
          'free.change_style': 'free.change_style.rebuild_slow',
        }),
      )!,
    });
    assert.equal(a.ok && b.ok, true);
    if (!a.ok || !b.ok) return;
    assert.notEqual(a.value.manifestationJa, b.value.manifestationJa);
  });

  it('same free answers with different DOB keep answer-side facts and can change birth-side reading', () => {
    const answers = ensureCompleteFreeAnswerSet(freeCore())!;
    const x = buildFreeDepthAnalysisV1({
      birthDate: '1983-02-28',
      stemLaneIndex: 9,
      freeAnswerSet: answers,
    });
    const y = buildFreeDepthAnalysisV1({
      birthDate: '1992-08-20',
      stemLaneIndex: 3,
      freeAnswerSet: answers,
    });
    assert.equal(x.ok && y.ok, true);
    if (!x.ok || !y.ok) return;
    assert.notEqual(x.value.manifestationJa, y.value.manifestationJa);
    assert.equal(x.value.currentExpressionJa, y.value.currentExpressionJa);
  });
});

describe('Wave 2 Self Premium chapter grounding', () => {
  it('rejects incomplete free or paid answers instead of inventing missing facts', () => {
    assert.equal(ensureCompleteFreeAnswerSet({ 'free.start_style': 'free.start_style.map_first' }), null);
    const purchase = buildPurchaseInputSnapshotV1({
      userId: 'wave2_fixture_user',
      productId: DTR_CORE_LIGHT_V1,
      profile: profile('1990-01-15'),
      freeAnswerSet: ensureCompleteFreeAnswerSet(freeCore())!,
      paidAnswerSet: { 'paid.work_focus': 'paid.work_focus.priority' },
      stemLaneIndex: 2,
      createdAt: '2026-12-26T00:00:00.000Z',
    });
    assert.equal(purchase.ok, false);
  });

  it('does not present an auto-completed default theme as a chosen interest', () => {
    const built = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore(),
      paidAnswerSet: paidCore(),
    });
    assert.equal(
      built.purchase.individualization.fingerprint.freeExpression.primaryReplyTheme,
      'report',
    );
    assert.doesNotMatch(built.bodies.s1_identity ?? '', /いまの読み|全体の整理|自分全体をまとめて見たい/);
    assert.match(built.bodies.s1_identity ?? '', /いまの入口は、いま表に出ている動き方から置きます/);
    const opening = (built.bodies.s1_identity ?? '').split('\n\n')[0] ?? '';
    assert.match(opening, /このレポートで生年月日から置く基調と、今の回答を分けて見ると/);
    assert.match(opening, /着手の場面では/);
  });

  it('keeps an explicitly chosen theme as the chapter I entry', () => {
    const built = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore(),
    });
    assert.match(built.bodies.s1_identity ?? '', /仕事・進め方/);
  });

  it('same DOB with different answers changes Premium chapters without leaking IDs', () => {
    const a = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore(),
    });
    const b = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({
        'free.primary_theme': 'free.primary_theme.work',
        'free.start_style': 'free.start_style.try_first',
        'free.change_style': 'free.change_style.observe_first',
      }),
      paidAnswerSet: paidCore({
        'paid.work_focus': 'paid.work_focus.boundary',
        'paid.relation_focus': 'paid.relation_focus.timing',
        'paid.fatigue_signal': 'paid.fatigue_signal.before_start',
      }),
    });
    assert.notEqual(hashChapterBodiesForEquality(a.bodies), hashChapterBodiesForEquality(b.bodies));
    assert.notEqual(a.bodies.s2_composition, b.bodies.s2_composition);
    assert.notEqual(a.bodies.s3_essence, b.bodies.s3_essence);
    assert.notEqual(a.bodies.s4_strengths, b.bodies.s4_strengths);
    for (const body of Object.values(a.bodies)) {
      assert.doesNotMatch(body ?? '', INTERNAL_LEAK);
    }
  });

  it('same answers with different DOB keep shared answer facts', () => {
    const free = freeCore({ 'free.primary_theme': 'free.primary_theme.relation' });
    const paid = paidCore({ 'paid.relation_focus': 'paid.relation_focus.timing' });
    const a = buildPremium({ birthDate: '1990-01-15', freeAnswerSet: free, paidAnswerSet: paid });
    const b = buildPremium({ birthDate: '1983-02-28', freeAnswerSet: free, paidAnswerSet: paid });
    assert.match(a.bodies.s3_essence ?? '', /結論の前に返すタイミング/);
    assert.match(b.bodies.s3_essence ?? '', /結論の前に返すタイミング/);
    assert.notEqual(a.bodies.s1_identity, b.bodies.s1_identity);
    assert.match(a.bodies.s2_composition ?? '', /先に全体を整えてから動く/);
    assert.match(b.bodies.s2_composition ?? '', /先に全体を整えてから動く/);
    assert.doesNotMatch(a.bodies.s2_composition ?? '', /仕事の判断では/);
    assert.doesNotMatch(a.bodies.s3_essence ?? '', /人との関わりでは、/);
    assert.doesNotMatch(a.bodies.s4_strengths ?? '', /負荷は、/);
  });

  it('does not claim a start-style switch when birth and answers share the same start', () => {
    const built = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore(),
    });
    assert.doesNotMatch(
      built.bodies.s1_identity ?? '',
      /始め方が「先に全体を整えてから動く」寄りでも、いまの回答では「先に全体を整えてから動く」/,
    );
  });

  it('changing only Premium answers changes chapters II–IV and keeps chapter I answer facts', () => {
    const free = freeCore({ 'free.primary_theme': 'free.primary_theme.work' });
    const a = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: free,
      paidAnswerSet: paidCore(),
    });
    const b = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: free,
      paidAnswerSet: paidCore({
        'paid.work_focus': 'paid.work_focus.pace',
        'paid.restart_condition': 'paid.restart_condition.shrink_scope',
      }),
    });
    assert.equal(a.bodies.s1_identity, b.bodies.s1_identity);
    assert.notEqual(a.bodies.s2_composition, b.bodies.s2_composition);
    assert.notEqual(a.bodies.s4_strengths, b.bodies.s4_strengths);
  });

  it('does not repeat the same chapter-specific advice across II–IV', () => {
    const built = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore(),
    });
    assert.match(built.bodies.s2_composition ?? '', /先に全体を整えてから動く/);
    assert.match(built.bodies.s3_essence ?? '', /相手の内心は決めつけません/);
    assert.match(built.bodies.s4_strengths ?? '', /いまの再開条件は/);
    assert.doesNotMatch(built.bodies.s2_composition ?? '', /いまの再開条件は/);
    assert.doesNotMatch(built.bodies.s4_strengths ?? '', /相手の内心は決めつけません/);
    assert.doesNotMatch(built.bodies.s2_composition ?? '', /いま戻りやすい休み方は/);
    assert.doesNotMatch(built.bodies.s2_composition ?? '', /仕事の判断では/);
    assert.doesNotMatch(built.bodies.s1_identity ?? '', /動きの輪郭|内側だけが先に止まる/);
  });
});

describe('Wave 2 Hybrid prompt contract', () => {
  it('aligns chapter III/IV instructions and keeps transmission fields unchanged', () => {
    const a = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore(),
    });
    const b = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({
        'free.primary_theme': 'free.primary_theme.relation',
        'free.start_style': 'free.start_style.try_first',
      }),
      paidAnswerSet: paidCore({ 'paid.work_focus': 'paid.work_focus.boundary' }),
    });
    const s3 = a.prompt.sections.find((section) => section.sectionId === 's3_essence');
    const s4 = a.prompt.sections.find((section) => section.sectionId === 's4_strengths');
    assert.match(s3?.roleDescription ?? '', /人との関わり/);
    assert.match(s4?.roleDescription ?? '', /再開条件/);
    assert.doesNotMatch(a.prompt.systemConstraints.styleGuidance, /返書購入につながる余白/);
    assert.match(a.prompt.systemConstraints.styleGuidance, /結論を欠かさない/);
    assert.equal(a.messages.userMessage, b.messages.userMessage);
    assert.doesNotMatch(a.messages.userMessage, /1990-01-15|paid\.|free\./);
    assert.doesNotMatch(a.messages.systemMessage, /paid\.work_focus|free\.start_style/);
    const meaningA = buildAnswerDerivedMeaningJaV1(a.purchase.individualization);
    const meaningB = buildAnswerDerivedMeaningJaV1(b.purchase.individualization);
    assert.notEqual(meaningA.portraitJa, meaningB.portraitJa);
    assert.notEqual(meaningA.workJa, meaningB.workJa);
    assert.doesNotMatch(a.messages.userMessage, /いまの回答では|着手の場面では/);
    assert.doesNotMatch(JSON.stringify(a.prompt), /answerDerived|portraitJa|workJa/);
  });

  it('offline candidate prompt changes with answers while live send fields stay frozen', () => {
    const a = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore(),
    });
    const b = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({
        'free.primary_theme': 'free.primary_theme.work',
        'free.start_style': 'free.start_style.try_first',
        'free.change_style': 'free.change_style.observe_first',
      }),
      paidAnswerSet: paidCore({
        'paid.work_focus': 'paid.work_focus.boundary',
        'paid.relation_focus': 'paid.relation_focus.timing',
        'paid.fatigue_signal': 'paid.fatigue_signal.before_start',
      }),
    });
    const c = buildPremium({
      birthDate: '1983-02-28',
      freeAnswerSet: freeCore({
        'free.primary_theme': 'free.primary_theme.work',
        'free.start_style': 'free.start_style.try_first',
        'free.change_style': 'free.change_style.observe_first',
      }),
      paidAnswerSet: paidCore({
        'paid.work_focus': 'paid.work_focus.boundary',
        'paid.relation_focus': 'paid.relation_focus.timing',
        'paid.fatigue_signal': 'paid.fatigue_signal.before_start',
      }),
    });

    assert.equal(a.messages.userMessage, b.messages.userMessage);
    assert.notEqual(a.candidateMessages.userMessage, b.candidateMessages.userMessage);
    for (const { candidateMessages, meaning } of [a, b, c]) {
      for (const fact of [meaning.workJa, meaning.relationJa, meaning.handlingJa]) {
        assert.ok(candidateMessages.userMessage.includes(fact));
      }
      assert.doesNotMatch(candidateMessages.userMessage, /相手の内心は決めつけず|同じ力が.*負担側へ/);
      assert.equal(candidateMessages.userMessage.split('比較そのものが仕事になります').length, 2);
      assert.match(candidateMessages.userMessage, /定型版由来の条件付き洞察・提案（Ⅲ）/);
      assert.doesNotMatch(candidateMessages.userMessage, /折り返し|月相のリズム|スタイル参考素材/);
      assert.doesNotMatch(candidateMessages.systemMessage, /の形を基本にすること|miさん/);
      assert.deepEqual(candidateMessages.systemMessage.match(/\d+〜\d+字/g),
        ['2200〜3000字', '70〜140字', '35〜55字', '500〜650字', '600〜800字', '600〜800字', '500〜750字']);
      assert.match(candidateMessages.systemMessage, /会話例/);
      assert.match(candidateMessages.systemMessage, /あなたの中には/);
      assert.match(candidateMessages.systemMessage, /解析は深く、言葉はやさしく/);
      assert.match(candidateMessages.systemMessage, /他ケースの行動を混入させない/);
      assert.match(candidateMessages.systemMessage, /誤答例・他ケースの否定例/);
      assert.doesNotMatch(candidateMessages.systemMessage, /後回しにする作業を先に決める/);
      assert.doesNotMatch(candidateMessages.systemMessage, /今日はここまで/);
      assert.doesNotMatch(candidateMessages.systemMessage, /感じたことを一つ返す/);
      assert.doesNotMatch(candidateMessages.systemMessage, /結論の前に返す/);
      assert.doesNotMatch(candidateMessages.systemMessage, /全体の図を一度見渡して論点を一本化する/);
      assert.doesNotMatch(candidateMessages.userMessage, /字数のため|会話例を「」で必ず示す/);
      assert.match(candidateMessages.userMessage, /休息への手順.*休んだ後の再開条件/);
      assert.match(candidateMessages.userMessage, /比較そのものが仕事になります。.*判断がさらに重く/);
    }
    assert.equal(a.candidate.candidatePromptVersion, 'hybrid-prompt-answer-meaning-candidate-v14');
    assert.equal(a.meaning.workActionJa, '後回しにする作業を先に決める');
    assert.match(a.candidateMessages.userMessage, /後回しにする作業を先に決める/);
    assert.match(a.candidateMessages.userMessage, /後回しにする対象を先に一つ決める順序そのものを残す/);
    assert.match(a.candidateMessages.userMessage, /自分の観察や反応を短く共有する/);
    assert.match(a.candidateMessages.userMessage, /この回答だけの肯定的な意味の芯/);
    assert.match(a.meaning.chapterInsightsJa?.relation ?? '', /自分の観察や反応を短く共有する/);
    assert.doesNotMatch(a.meaning.chapterInsightsJa?.relation ?? '', /へ変えない|ではない/);
    assert.match(b.candidateMessages.userMessage, /結論の前に短い返答を置く順番/);
    assert.match(b.meaning.chapterInsightsJa?.relation ?? '', /短い反応のあとに具体的な結論/);
    assert.match(b.candidateMessages.userMessage, /会話例の話し手は本人/);
    assert.doesNotMatch(a.candidateMessages.userMessage, /同じ返答|結論の前に/);
    assert.doesNotMatch(b.candidateMessages.userMessage, /わかった、後で詳しく話そう|詳しい結論はこれから考えますね/);
    assert.doesNotMatch(b.candidateMessages.userMessage, /始め方のリズム|内側だけが忙しくなる|同じ力が.*負担側/);
    assert.match(a.candidateMessages.userMessage, /全体の図を一度見渡して論点を一本化する/);
    assert.match(a.candidateMessages.userMessage, /全体を見渡したうえで論点を一つに絞る/);
    assert.doesNotMatch(a.candidateMessages.userMessage, /脇に退けるのではなく|わかった、後で詳しく話そう/);
    assert.equal(b.meaning.workActionJa, '今日はここまで、と範囲を先に置く');
    assert.match(b.candidateMessages.userMessage, /今日扱う範囲の境界を先に置く判断を残す/);
    assert.doesNotMatch(b.candidateMessages.userMessage, /後回しにする作業を先に決める/);
    assert.doesNotMatch(b.candidateMessages.systemMessage, /後回しにする作業を先に決める|優先順位の一般論/);
    assert.match(a.candidateMessages.systemMessage, /読者向け本文では、行動の肯定的な意味と順番だけを書く/);
    assert.match(a.candidateMessages.systemMessage, /出生由来材料に根拠があるときだけ、Ⅱ〜Ⅳでも/);
    assert.doesNotMatch(a.meaning.portraitJa, /負担側へ傾きやすくなります/);
    assert.equal(b.meaning.workActionJa, c.meaning.workActionJa);
    assert.notDeepEqual(b.meaning.chapterInsightsJa, c.meaning.chapterInsightsJa);
    assert.throws(() => buildHybridAiAnswerMeaningCandidatePayloadV1(a.pack, a.ind,
      { ...a.meaning, workActionJa: 'free.start_style.try_first' }), /unsafe/);
    assert.notEqual(a.meaning.portraitJa, b.meaning.portraitJa);
    assert.notEqual(a.meaning.workJa, b.meaning.workJa);
    assert.notEqual(a.meaning.relationJa, b.meaning.relationJa);
    assert.notEqual(a.meaning.handlingJa, b.meaning.handlingJa);
    assert.match(a.candidateMessages.userMessage, /先に全体を整えてから動く/);
    assert.match(b.candidateMessages.userMessage, /小さく試してから広げる/);
    assert.match(a.candidateMessages.systemMessage, /本人の回答を出生由来の仮説で上書きしない/);
    assert.match(a.candidateMessages.userMessage, /出生由来の基調とは分けて読む/);
    assert.match(a.candidateMessages.systemMessage, /裏付けのない二面性/);

    assert.equal(b.meaning.workJa, c.meaning.workJa);
    assert.equal(b.meaning.relationJa, c.meaning.relationJa);
    assert.equal(b.meaning.handlingJa, c.meaning.handlingJa);
    assert.equal(b.meaning.workActionJa, c.meaning.workActionJa);
    assert.notEqual(b.meaning.chapterInsightsJa?.work, c.meaning.chapterInsightsJa?.work);
    assert.notEqual(b.meaning.chapterInsightsJa?.relation, c.meaning.chapterInsightsJa?.relation);
    assert.notEqual(b.meaning.chapterInsightsJa?.handling, c.meaning.chapterInsightsJa?.handling);
    assert.notEqual(b.prompt.traitContext.publicTitle, c.prompt.traitContext.publicTitle);
    assert.notEqual(b.messages.userMessage, c.messages.userMessage);
    assert.match(b.candidateMessages.userMessage, /小さく試してから広げる/);
    assert.match(c.candidateMessages.userMessage, /小さく試してから広げる/);

    const liveFromCandidate = serializeHybridPayloadToMessages(a.candidate);
    assert.equal(liveFromCandidate.userMessage, a.messages.userMessage);
    assert.doesNotMatch(liveFromCandidate.userMessage, /いまの回答から置く材料|人物像:/);
  });

  it('candidate messages omit identifiers and do not treat auto-completed theme as a chosen interest', () => {
    const chosen = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore(),
      nickname: 'QA-NICK',
    });
    const autoTheme = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore(),
      paidAnswerSet: paidCore(),
      nickname: 'QA-NICK',
    });
    const missingPaid = buildAnswerDerivedMeaningJaV1({
      ...chosen.purchase.individualization,
      questionnaire: {
        ...chosen.purchase.individualization.questionnaire,
        paidAnswerSet: null,
      },
    });
    const missingCandidate = buildHybridAiAnswerMeaningCandidatePayloadV1(
      chosen.pack,
      chosen.ind,
      missingPaid,
    );
    const missingMessages = serializeHybridAnswerMeaningCandidateToMessagesV1(
      chosen.messages,
      missingCandidate,
    );

    for (const text of [
      chosen.candidateMessages.userMessage,
      autoTheme.candidateMessages.userMessage,
      missingMessages.userMessage,
    ]) {
      assert.doesNotMatch(text, /1990-01-15|QA-NICK|wave2_fixture_user|paid\.|free\.|report_preview/);
      assert.doesNotMatch(text, INTERNAL_LEAK);
    }
    assert.match(chosen.candidateMessages.userMessage, /仕事・進め方/);
    assert.doesNotMatch(autoTheme.candidateMessages.userMessage, /仕事・進め方|人との関係/);
    assert.match(autoTheme.candidateMessages.userMessage, /いま表に出ている動き方から置きます/);
    assert.match(missingMessages.userMessage, /仕事の進め方を具体的に切る|判断が止まりやすい条件/);
  });

  it('live fulfillment and provider sources stay disconnected from the candidate path', () => {
    const snapshotSrc = readFileSync(
      join(process.cwd(), 'lib/m55/dtrHybridAiSnapshotGeneration.ts'),
      'utf8',
    );
    const hookSrc = readFileSync(
      join(process.cwd(), 'lib/m55/dtrFulfillmentSnapshotGenerationHook.ts'),
      'utf8',
    );
    const providerSrc = readFileSync(
      join(process.cwd(), 'lib/m55/dtrOpenAiHybridAiProvider.ts'),
      'utf8',
    );
    for (const src of [snapshotSrc, hookSrc, providerSrc]) {
      assert.equal(src.includes('buildHybridAiAnswerMeaningCandidatePayloadV1'), false);
      assert.equal(src.includes('serializeHybridAnswerMeaningCandidateToMessagesV1'), false);
      assert.equal(src.includes('answerMeaning'), false);
    }
    assert.ok(snapshotSrc.includes('buildHybridAiPromptPayload(materialPack, fallbackInd)'));
    assert.ok(providerSrc.includes('serializeHybridPayloadToMessages(payload)'));
  });

  it('mocked Hybrid success and failure stay fail-closed without a live provider', async () => {
    const built = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore(),
    });
    const ok = await runHybridAiSnapshotGeneration(
      built.report.engine_context_json,
      built.ind,
      createMockHybridAiProvider(),
    );
    assert.equal(ok.ok, true);
    const failed = await runHybridAiSnapshotGeneration(
      built.report.engine_context_json,
      built.ind,
      {
        providerId: 'mock_throw',
        async generate() {
          throw new Error('provider_timeout');
        },
      },
    );
    assert.equal(failed.ok, false);
    assert.equal(failed.mode, 'hybrid_ai_fallback');
  });

  it('mock Hybrid generation still uses the live payload and keeps stored bodies frozen', async () => {
    const built = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore(),
    });
    let seenPayload: unknown;
    const recordingProvider = {
      providerId: 'mock_record_live_payload',
      async generate(payload: typeof built.prompt) {
        seenPayload = payload;
        return createMockHybridAiProvider().generate(payload);
      },
    };
    const ok = await runHybridAiSnapshotGeneration(
      built.report.engine_context_json,
      built.ind,
      recordingProvider,
    );
    assert.equal(ok.ok, true);
    assert.equal(JSON.stringify(seenPayload).includes('portraitJa'), false);
    assert.equal(JSON.stringify(seenPayload).includes('answerMeaning'), false);
    if (!ok.ok) return;
    const hybridBuilt = buildV2FulfillmentSnapshotFromFields(built.fields, {
      generatedChapterBodies: ok.sections,
    });
    const storedS1 = hybridBuilt.envelope_json.payload.fullSections.find(
      (section) => section.id === 's1_identity',
    )!.body;
    assert.equal(typeof storedS1, 'string');
    assert.ok((storedS1 ?? '').length > 20);
  });
});

describe('Wave 2 V8 grounded composite + meaning/expression split (offline candidate)', () => {
  it('passes unused birth rhythms and remaining axis relations without calendar leakage', () => {
    const sameAnswersA = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({
        'free.primary_theme': 'free.primary_theme.work',
        'free.start_style': 'free.start_style.try_first',
        'free.change_style': 'free.change_style.observe_first',
      }),
      paidAnswerSet: paidCore({
        'paid.work_focus': 'paid.work_focus.boundary',
        'paid.relation_focus': 'paid.relation_focus.timing',
        'paid.fatigue_signal': 'paid.fatigue_signal.before_start',
      }),
    });
    const sameAnswersB = buildPremium({
      birthDate: '1983-02-28',
      freeAnswerSet: freeCore({
        'free.primary_theme': 'free.primary_theme.work',
        'free.start_style': 'free.start_style.try_first',
        'free.change_style': 'free.change_style.observe_first',
      }),
      paidAnswerSet: paidCore({
        'paid.work_focus': 'paid.work_focus.boundary',
        'paid.relation_focus': 'paid.relation_focus.timing',
        'paid.fatigue_signal': 'paid.fatigue_signal.before_start',
      }),
    });
    const alignedStart = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore(),
    });

    assert.match(sameAnswersA.candidateMessages.userMessage, /季節から置く生活リズム:/);
    assert.match(sameAnswersA.candidateMessages.userMessage, /続ける・進める場面の生活リズム:/);
    assert.match(sameAnswersA.candidateMessages.userMessage, /意味と表現の分離/);
    assert.match(sameAnswersA.candidateMessages.userMessage, /材料の逐語再現は求めない/);
    assert.doesNotMatch(sameAnswersA.candidateMessages.userMessage, /折り返し|月相のリズム|スタイル参考素材|インフルエンサー|アナリスト/);
    assert.notEqual(
      sameAnswersA.prompt.dobContext.seasonDescription,
      sameAnswersB.prompt.dobContext.seasonDescription,
    );
    assert.match(
      sameAnswersA.candidateMessages.userMessage,
      new RegExp(sameAnswersA.prompt.dobContext.seasonDescription),
    );
    assert.match(
      sameAnswersB.candidateMessages.userMessage,
      new RegExp(sameAnswersB.prompt.dobContext.seasonDescription),
    );
    assert.notEqual(sameAnswersA.meaning.portraitJa, sameAnswersB.meaning.portraitJa);
    assert.match(sameAnswersA.meaning.portraitJa, /距離の取り方は、基調では/);
    assert.match(sameAnswersB.meaning.portraitJa, /回復の仕方は、基調では/);
    assert.match(sameAnswersA.meaning.chapterInsightsJa?.work ?? '', /生年月日から置く始め方の基調/);
    assert.match(sameAnswersA.meaning.chapterInsightsJa?.work ?? '', /生年月日から置く決め方の基調/);
    assert.doesNotMatch(sameAnswersB.meaning.chapterInsightsJa?.work ?? '', /生年月日から置く決め方の基調/);
    assert.match(sameAnswersB.meaning.chapterInsightsJa?.work ?? '', /決め方は、基調と今の回答が同じ方向です/);
    assert.match(alignedStart.meaning.chapterInsightsJa?.work ?? '', /いまは「先に全体を整えてから動く」順番が先に立つ/);
    assert.doesNotMatch(alignedStart.meaning.chapterInsightsJa?.work ?? '', /生年月日から置く始め方の基調/);
    assert.match(sameAnswersA.meaning.chapterInsightsJa?.relation ?? '', /生年月日から置く距離の基調/);
    assert.match(sameAnswersB.meaning.chapterInsightsJa?.relation ?? '', /いまの関わりは「近い距離で言葉を交わす」/);
    assert.match(sameAnswersB.meaning.chapterInsightsJa?.handling ?? '', /生年月日から置く回復の基調/);
    assert.match(sameAnswersA.candidateMessages.systemMessage, /材料にない重なり・相違・共存理由は作らない/);
    assert.match(sameAnswersA.candidateMessages.systemMessage, /気力・不安・恐れを原因として確定することも、原因ではないと除外することもしない/);
    assert.match(sameAnswersA.candidateMessages.systemMessage, /会話例の契約があるときは契約に沿う/);
    assert.match(sameAnswersA.candidateMessages.systemMessage, /意味のまとまりごとに空行で段落を分ける/);
    assert.match(sameAnswersA.candidateMessages.systemMessage, /文字数による機械的な分割はしない/);
    assert.doesNotMatch(sameAnswersA.candidateMessages.systemMessage, /今日はここまで|結論の前に返す/);
  });

  it('does not invent paid-specific integration when paid answers are missing', () => {
    const chosen = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore(),
    });
    const missingPaid = buildAnswerDerivedMeaningJaV1({
      ...chosen.purchase.individualization,
      questionnaire: {
        ...chosen.purchase.individualization.questionnaire,
        paidAnswerSet: null,
      },
    });
    assert.equal(missingPaid.workActionJa, undefined);
    assert.match(missingPaid.workJa, /判断が止まりやすい条件/);
    assert.doesNotMatch(missingPaid.chapterInsightsJa?.work ?? '', /後回しにする作業を先に決める|今日はここまで/);
    assert.match(missingPaid.portraitJa, /始め方|距離の取り方|回復の仕方/);
  });
});

describe('Wave 2 V7 portrait integration + affirmative meaning (offline candidate)', () => {
  it('keeps case-specific actions out of shared system instructions', () => {
    const priorityWords = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore(),
    });
    const boundaryTiming = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore({
        'paid.work_focus': 'paid.work_focus.boundary',
        'paid.relation_focus': 'paid.relation_focus.timing',
        'paid.fatigue_signal': 'paid.fatigue_signal.before_start',
        'paid.restart_condition': 'paid.restart_condition.shrink_scope',
      }),
    });

    for (const built of [priorityWords, boundaryTiming]) {
      assert.doesNotMatch(built.candidateMessages.systemMessage, /後回しにする作業を先に決める/);
      assert.doesNotMatch(built.candidateMessages.systemMessage, /今日はここまで/);
      assert.doesNotMatch(built.candidateMessages.systemMessage, /感じたことを一つ返す/);
      assert.doesNotMatch(built.candidateMessages.systemMessage, /結論の前に返す/);
      assert.doesNotMatch(built.candidateMessages.systemMessage, /わかった、後で詳しく話そう/);
      assert.doesNotMatch(built.candidateMessages.systemMessage, /全体の図を一度見渡して論点を一本化する/);
      assert.match(built.candidateMessages.systemMessage, /他ケースの行動を混入させない/);
      assert.match(built.candidateMessages.systemMessage, /誤答例・他ケースの否定例/);
    }

    assert.match(priorityWords.candidateMessages.userMessage, /後回しにする作業を先に決める/);
    assert.match(priorityWords.candidateMessages.userMessage, /感じたことを一つ返す/);
    assert.doesNotMatch(priorityWords.candidateMessages.userMessage, /今日はここまで、と範囲を先に置く/);
    assert.doesNotMatch(priorityWords.candidateMessages.userMessage, /わかった、後で詳しく話そう/);

    assert.match(boundaryTiming.candidateMessages.userMessage, /今日はここまで、と範囲を先に置く/);
    assert.match(boundaryTiming.candidateMessages.userMessage, /結論の前に短い返答を置く順番/);
    assert.doesNotMatch(boundaryTiming.candidateMessages.userMessage, /わかった、後で詳しく話そう|詳しい結論はこれから考えますね/);
    assert.doesNotMatch(boundaryTiming.candidateMessages.userMessage, /後回しにする作業を先に決める/);
    assert.doesNotMatch(boundaryTiming.candidateMessages.userMessage, /感じたことを一つ返す/);
    assert.doesNotMatch(boundaryTiming.candidateMessages.userMessage, /全体の図を一度見渡して論点を一本化する/);
  });

  it('preserves reply-before-conclusion meaning with affirmative reader prose', () => {
    const built = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.relation' }),
      paidAnswerSet: paidCore({ 'paid.relation_focus': 'paid.relation_focus.timing' }),
    });
    assert.match(built.bodies.s3_essence ?? '', /結論の前に返すタイミング/);
    assert.match(built.bodies.s3_essence ?? '', /結論の前に短い返答を置く順番/);
    assert.match(built.bodies.s3_essence ?? '', /短い反応のあとに具体的な結論/);
    assert.doesNotMatch(built.bodies.s3_essence ?? '', /わかった、後で詳しく話そう|詳しい結論はこれから考えますね|へ変えません|保留や先送りではなく/);
    assert.doesNotMatch(built.meaning.chapterInsightsJa?.relation ?? '', /わかった、後で詳しく話そう|詳しい結論はこれから考えますね|へ変えないこと|ではありません/);
    assert.match(built.meaning.chapterInsightsJa?.relation ?? '', /短い反応のあとに具体的な結論/);
    assert.match(built.candidateMessages.userMessage, /この回答だけの肯定的な意味の芯/);
    assert.match(built.candidateMessages.userMessage, /短い反応のあとに具体的な結論を同じ返答で続ける/);
    assert.doesNotMatch(built.candidateMessages.userMessage, /わかった、後で詳しく話そう|詳しい結論はこれから考えますね/);
    assert.doesNotMatch(built.candidateMessages.systemMessage, /わかった、後で詳しく話そう/);
  });

  it('does not rewrite boundary work focus into another case deferral action', () => {
    const built = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore({ 'paid.work_focus': 'paid.work_focus.boundary' }),
    });
    assert.equal(built.meaning.workActionJa, '今日はここまで、と範囲を先に置く');
    assert.match(built.candidateMessages.userMessage, /今日扱う範囲の境界を先に置く判断を残す/);
    assert.doesNotMatch(built.candidateMessages.userMessage, /後回しにする作業を先に決める|後回し行動への置換ではない/);
    assert.doesNotMatch(built.candidateMessages.systemMessage, /優先順位の一般論/);
  });

  it('keeps evidence classes and internal editing instructions out of reader-facing leakage checks', () => {
    const built = buildPremium({
      birthDate: '1983-02-28',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore({
        'paid.relation_focus': 'paid.relation_focus.timing',
        'paid.fatigue_signal': 'paid.fatigue_signal.before_start',
      }),
    });
    assert.match(built.candidateMessages.systemMessage, /出生由来の特徴、いまの回答、統合による解釈、仮定の具体例を混同しない/);
    assert.match(built.candidateMessages.systemMessage, /誤答例・他ケースの否定例/);
    assert.match(built.candidateMessages.userMessage, /この回答だけの肯定的な意味の芯/);
    for (const body of Object.values(built.bodies)) {
      assert.doesNotMatch(body ?? '', /この回答だけの肯定的な意味の芯|内部の編集指示|他ケースの行動を混入|誤答例/);
      assert.doesNotMatch(body ?? '', /わかった、後で詳しく話そう|詳しい結論はこれから考えますね/);
      assert.doesNotMatch(body ?? '', /へ変えません|保留や先送りではなく|脇に退けるのではなく/);
      assert.doesNotMatch(body ?? '', INTERNAL_LEAK);
    }
    assert.doesNotMatch(built.candidateMessages.userMessage, INTERNAL_LEAK);
  });

  it('weaves grounded birth start into II when birth and answer diverge', () => {
    const aligned = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({
        'free.primary_theme': 'free.primary_theme.work',
        'free.start_style': 'free.start_style.map_first',
      }),
      paidAnswerSet: paidCore({ 'paid.work_focus': 'paid.work_focus.priority' }),
    });
    const diverged = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({
        'free.primary_theme': 'free.primary_theme.work',
        'free.start_style': 'free.start_style.try_first',
      }),
      paidAnswerSet: paidCore({ 'paid.work_focus': 'paid.work_focus.priority' }),
    });
    assert.equal(aligned.meaning.workActionJa, diverged.meaning.workActionJa);
    assert.match(diverged.bodies.s2_composition ?? '', /生年月日から置く始め方の基調/);
    assert.match(diverged.bodies.s2_composition ?? '', /後回しにする作業/);
    assert.doesNotMatch(aligned.bodies.s2_composition ?? '', /生年月日から置く始め方の基調/);
    assert.doesNotMatch(diverged.meaning.portraitJa, /負担側へ傾きやすくなります/);
  });
});

describe('Wave 2 V14 composite analysis + dialogue/paragraph contract (offline candidate)', () => {
  it('precomputes scene relations and chapter readings without assigning unsupported causes', () => {
    const case1 = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore(),
    });
    const case2 = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({
        'free.primary_theme': 'free.primary_theme.work',
        'free.start_style': 'free.start_style.try_first',
        'free.change_style': 'free.change_style.observe_first',
      }),
      paidAnswerSet: paidCore({
        'paid.work_focus': 'paid.work_focus.boundary',
        'paid.relation_focus': 'paid.relation_focus.timing',
        'paid.fatigue_signal': 'paid.fatigue_signal.before_start',
      }),
    });
    const case3 = buildPremium({
      birthDate: '1983-02-28',
      freeAnswerSet: freeCore({
        'free.primary_theme': 'free.primary_theme.work',
        'free.start_style': 'free.start_style.try_first',
        'free.change_style': 'free.change_style.observe_first',
      }),
      paidAnswerSet: paidCore({
        'paid.work_focus': 'paid.work_focus.boundary',
        'paid.relation_focus': 'paid.relation_focus.timing',
        'paid.fatigue_signal': 'paid.fatigue_signal.before_start',
      }),
    });
    const unmatched = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({
        'free.primary_theme': 'free.primary_theme.work',
        'free.start_style': 'free.start_style.map_first',
        'free.change_style': 'free.change_style.observe_first',
      }),
      paidAnswerSet: paidCore(),
    });

    for (const built of [case1, case2, case3]) {
      assert.equal(built.candidate.candidatePromptVersion, 'hybrid-prompt-answer-meaning-candidate-v14');
      assert.ok(built.meaning.compositeJa);
      assert.match(built.candidateMessages.userMessage, /構造化した複合解析材料/);
      assert.match(built.candidateMessages.userMessage, /出生由来の仮説:/);
      assert.match(built.candidateMessages.userMessage, /現在の回答による事実:/);
      assert.match(built.candidateMessages.userMessage, /根拠のある統合解釈候補:/);
      assert.match(built.candidateMessages.systemMessage, /相関を因果として断定しない/);
      assert.match(built.candidateMessages.userMessage, /話し手は本人、聞き手は相手/);
      assert.doesNotMatch(built.candidateMessages.userMessage, INTERNAL_LEAK);
      assert.doesNotMatch(JSON.stringify(built.prompt), /compositeJa|integrationCandidatesJa/);
    }

    assert.match(case1.meaning.compositeJa?.integrationCandidatesJa ?? '', /着手では「先に全体を整えてから動く」、予定が変わった場面では「変わった部分だけ直す」/);
    assert.match(case2.meaning.compositeJa?.integrationCandidatesJa ?? '', /着手では「小さく試してから広げる」、予定が変わった場面では「まず様子を見る」/);
    assert.equal(case2.meaning.compositeJa?.answerFactsJa, case3.meaning.compositeJa?.answerFactsJa);
    assert.match(case2.candidate.answerMeaning.compositeJa?.integrationCandidatesJa ?? '', /手応えを、次の候補を比べる/);
    assert.match(case3.candidate.answerMeaning.compositeJa?.integrationCandidatesJa ?? '', /違いを見つけて比べるための下見/);
    assert.doesNotMatch(case1.candidate.answerMeaning.compositeJa?.integrationCandidatesJa ?? '', /ための下見/);
    assert.notEqual(case2.meaning.compositeJa?.birthHypothesesJa, case3.meaning.compositeJa?.birthHypothesesJa);
    assert.notEqual(case2.meaning.compositeJa?.chapterDiscoveriesJa.identity, case3.meaning.compositeJa?.chapterDiscoveriesJa.identity);
    assert.match(unmatched.meaning.compositeJa?.integrationCandidatesJa ?? '', /着手では「先に全体を整えてから動く」、予定が変わった場面では「まず様子を見る」/);
    for (const built of [case1, case2, case3, unmatched]) {
      assert.doesNotMatch(built.candidateMessages.userMessage, /変更箇所を見極める手がかり|同じ力が.*負担側へ|疲れが溜まりにくい/);
      assert.match(built.candidateMessages.systemMessage, /空行を \\n\\n のJSONエスケープとして含める/);
      assert.match(built.candidateMessages.systemMessage, /どの強みが負荷を生んだかを推定しない/);
    }
    assert.match(case1.meaning.compositeJa?.dialogueContractJa ?? '', /話し手は本人/);
    assert.equal(case2.meaning.compositeJa?.dialogueContractJa, case3.meaning.compositeJa?.dialogueContractJa);
    assert.match(case2.meaning.compositeJa?.dialogueContractJa ?? '', /短い反応のあとに具体的な結論を同じ返答で続ける/);
    assert.match(case2.meaning.compositeJa?.dialogueContractJa ?? '', /後日の返事の予告で結論を置き換えない/);
    assert.doesNotMatch(case1.candidateMessages.userMessage, /今日はここまで/);
    assert.doesNotMatch(case2.candidateMessages.userMessage, /後回しにする作業を先に決める/);
  });

  it('uses only supported birth links for a relationship and recovery reading', () => {
    const answers = {
      start: 'ask', decision: 'deadline', change: 'observe', distance: 'close', recovery: 'pause',
    } as const;
    const found = sharedCompositeReadings(9, answers, answers);
    assert.equal(found.length, 1);
    assert.match(found[0]!.reading, /近くで言葉を交わす時間.*区切って休む時間/);
    assert.deepEqual(sharedCompositeReadings(2, answers, answers), []);
    assert.deepEqual(sharedCompositeReadings(9, { ...answers, distance: 'solo' }, answers), []);
    assert.deepEqual(sharedCompositeReadings(9, answers, { ...answers, recovery: 'scene' }), []);
  });

  it('reuses all ten trait balances and their existing positive interpretation and environment material', () => {
    const built = buildPremium({ birthDate: '1983-02-28', freeAnswerSet: freeCore(), paidAnswerSet: paidCore() });
    assert.equal(AXIS_DATA.length, 10);
    const profiles = AXIS_DATA.map((axisEntry, stemLaneIndex) => {
      const candidate = buildHybridAiAnswerMeaningCandidatePayloadV1({
        ...built.pack,
        stemLaneIndex,
        axisEntry,
        interactionNote: INTERACTION_NOTE[stemLaneIndex]!,
        identityDesignViz: identityDesignVizForStem(stemLaneIndex),
        compositionStructureViz: compositionStructureVizForStem(stemLaneIndex),
        essenceStabilityViz: essenceStabilityVizForStem(stemLaneIndex),
      }, built.ind, built.meaning);
      const highest = Math.max(...axisEntry.balance);
      for (const [i, label] of AXIS_LABELS.entries()) {
        if (axisEntry.balance[i] === highest) assert.ok(candidate.traitReadingJa.includes(label));
      }
      assert.ok(candidate.traitReadingJa.includes(axisEntry.note));
      assert.ok(candidate.traitReadingJa.includes(identityDesignVizForStem(stemLaneIndex).blueprint.core));
      assert.ok(candidate.traitReadingJa.includes(compositionStructureVizForStem(stemLaneIndex).strengthEmergence));
      assert.ok(candidate.traitReadingJa.includes(essenceStabilityVizForStem(stemLaneIndex).stabilize));
      assert.ok(!candidate.traitReadingJa.includes(compositionStructureVizForStem(stemLaneIndex).flipRisk));
      assert.ok(!candidate.traitReadingJa.includes(essenceStabilityVizForStem(stemLaneIndex).collapse));
      return candidate.traitReadingJa;
    });
    assert.equal(new Set(profiles).size, 10);
    assert.doesNotMatch(JSON.stringify(built.prompt), /traitReadingJa/);
  });

  it('traces a different combination through birth, shared answers and paid chapter choices', () => {
    const freeAnswerSet = freeCore({
      'free.start_style': 'free.start_style.ask_first',
      'free.decision_style': 'free.decision_style.wait_first',
      'free.change_style': 'free.change_style.rebuild_slow',
      'free.distance_style': 'free.distance_style.solo_reset',
      'free.recovery_style': 'free.recovery_style.change_scene',
    });
    const paidAnswerSet = paidCore({
      'paid.work_focus': 'paid.work_focus.pace',
      'paid.decision_friction': 'paid.decision_friction.unclear_end',
      'paid.relation_focus': 'paid.relation_focus.recovery',
      'paid.recovery_sequence': 'paid.recovery_sequence.small_start',
      'paid.restart_condition': 'paid.restart_condition.trusted_support',
    });
    const first = buildPremium({ birthDate: '1990-01-15', freeAnswerSet, paidAnswerSet });
    const second = buildPremium({ birthDate: '1983-02-28', freeAnswerSet, paidAnswerSet });
    const a = first.meaning.compositeJa!;
    const b = second.meaning.compositeJa!;
    assert.equal(a.answerFactsJa, b.answerFactsJa);
    assert.notEqual(a.birthHypothesesJa, b.birthHypothesesJa);
    assert.notDeepEqual(a.chapterDiscoveriesJa, b.chapterDiscoveriesJa);
    assert.match(a.integrationCandidatesJa, /周囲に確かめてから動く.*前提から組み直す/);
    assert.match(a.integrationCandidatesJa, /一度置いてから決める/);
    assert.match(a.chapterDiscoveriesJa.work, /終わりが見えにくいこと/);
    assert.match(a.chapterDiscoveriesJa.relation, /一人の時間で整えてから関わる.*違和感を小さく外に出す/);
    assert.match(a.chapterDiscoveriesJa.handling, /小さな完了を一つ置いて動きを戻す.*信頼できる相手に一度話す/);
    assert.doesNotMatch(first.candidateMessages.userMessage, /後回しにする作業を先に決める|今日はここまで|同じ返答/);
  });

  it('keeps Free and Premium on the same answer facts without contradicting the person', () => {
    const freeAnswers = ensureCompleteFreeAnswerSet(
      freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
    )!;
    const free = buildFreeDepthAnalysisV1({
      birthDate: '1990-01-15',
      stemLaneIndex: 2,
      freeAnswerSet: freeAnswers,
    });
    const premium = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore(),
    });
    assert.equal(free.ok, true);
    if (!free.ok) return;
    assert.match(free.value.manifestationJa, /細部だけ直し始めている|変わったところだけ直/);
    assert.match(premium.meaning.portraitJa, /変わった部分だけ直す/);
    assert.match(premium.meaning.compositeJa?.answerFactsJa ?? '', /先に全体を整えてから動く/);
    assert.match(premium.meaning.compositeJa?.answerFactsJa ?? '', /変わった部分だけ直す/);
    assert.doesNotMatch(premium.bodies.s1_identity ?? '', /やり直すつもり/);
    assert.doesNotMatch(free.value.manifestationJa, /やり直すつもり/);
    assert.equal(premium.meaning.compositeJa?.strengthConditionsJa, free.value.strengthConditionsJa[0]);
    assert.equal(premium.meaning.compositeJa?.loadConditionsJa, free.value.loadConditionsJa[1]);
    assert.match(premium.candidateMessages.userMessage, /負担になり得る場面の仮説（Freeと共有）/);
    assert.doesNotMatch(free.value.hiddenSideJa + free.value.currentExpressionJa + free.value.conclusionJa, /レイヤー|人に見られても|内側では/);
    assert.ok((free.value.hiddenSideJa ?? '').length > 20);
    assert.match(free.value.premiumOpenLoopJa, /プレミアムでは/);
  });

  it('reuses Free birth and answer axes across Premium-only choices and input variations', () => {
    for (const birthDate of ['1990-01-15', '1983-02-28']) {
      for (const startStyle of ['map_first', 'try_first']) {
        const freeAnswerSet = freeCore({ 'free.start_style': `free.start_style.${startStyle}` });
        const words = buildPremium({ birthDate, freeAnswerSet, paidAnswerSet: paidCore() });
        const timing = buildPremium({
          birthDate,
          freeAnswerSet,
          paidAnswerSet: paidCore({ 'paid.relation_focus': 'paid.relation_focus.timing' }),
        });
        const sharedAnswers = ensureCompleteFreeAnswerSet(freeAnswerSet)!;
        const dob = resolveDobAxes({ birthDate });
        const answers = resolveFreeAxes(sharedAnswers);
        assert.ok(dob.ok && answers.ok);
        for (const built of [words, timing]) {
          const fingerprint = built.purchase.individualization.fingerprint;
          assert.deepEqual(fingerprint.dobBase.axes, dob.value);
          assert.deepEqual(fingerprint.freeExpression.axes, answers.value.axes);
        }
        const free = buildFreeDepthAnalysisV1({ birthDate, freeAnswerSet: sharedAnswers });
        assert.ok(free.ok);
        assert.ok(free.value.hiddenSideJa.trim());
        assert.doesNotMatch(JSON.stringify(free.value), /感じたことを一つ返す|結論の前に返す|paid\./);
        assert.equal(words.meaning.compositeJa?.answerFactsJa, timing.meaning.compositeJa?.answerFactsJa);
        assert.equal(words.meaning.compositeJa?.birthHypothesesJa, timing.meaning.compositeJa?.birthHypothesesJa);
        assert.notEqual(words.meaning.compositeJa?.dialogueContractJa, timing.meaning.compositeJa?.dialogueContractJa);
      }
    }
  });

  it('screens saved chapter output for structural and dialogue defects', () => {
    const observation = '「地図があると、どこへ行くか想像しやすかったよ」';
    const ordered = '「その日なら集まりやすいね。木曜の午後にしよう」';
    const deferred = '「その日なら集まりやすいね。明日、時間を見て返事するね」';
    const reversed = '「話を聞いてくれてありがとう。木曜の午後にしよう」';
    const prose = '段取りが見えると、動き始めるまでの迷いが減ります。';
    const output = (quote: string) => ({
      s1_identity: `${prose}\n\n予定の一箇所が動いた日は、変わったところだけを見直せます。`,
      s2_composition: `${prose}\n\n比較を始める前に、決めたいことを一つに絞ってみます。`,
      s3_essence: `たとえば予定を相談されたとき、${quote}\n\n近い相手にも、考えたことが伝わる場面です。`,
      s4_strengths: `${prose}\n\n立ち止まったあとは、予定を見渡すところから戻れます。`,
    });

    for (const [quote, focus] of [[observation, 'words'], [ordered, 'timing']] as const) {
      const saved = JSON.parse(JSON.stringify({ value: output(quote) }));
      const result = validateSelfV9Candidate(saved, focus);
      assert.deepEqual(result.dialogueFlags, []);
      assert.ok(result.chapters.every(chapter => chapter.paragraphCount === 2 && chapter.readerUnitCount === 2));
      assert.ok(result.semanticReviewRequired.length > 0);
      assert.equal(parseReportBodyBlocks(saved.value.s3_essence)[0]?.units.length, 2);
    }

    assert.deepEqual(validateSelfV9Candidate(output(deferred), 'timing').dialogueFlags, ['possible_deferred_reply']);
    assert.deepEqual(validateSelfV9Candidate(output(reversed), 'timing').dialogueFlags, ['possible_role_reversal']);
    assert.deepEqual(validateSelfV9Candidate(output('日程を見直します。'), 'timing').dialogueFlags, ['missing_dialogue_quote']);
    assert.deepEqual(validateSelfV9Candidate(output('日程を見直します。'), 'none').dialogueFlags, []);

    const flat = { ...output(ordered), s1_identity: output(ordered).s1_identity.replace('\n\n', '\n') };
    const result = validateSelfV9Candidate(flat, 'timing');
    const repeated = output(deferred);
    const paragraph = '話しながら決める日も、いったん様子を見てから言葉を交わしてみる日もあります。';
    const repeatedResult = validateSelfV9Candidate({
      ...repeated,
      s1_identity: `${paragraph}\n\n${paragraph}`,
    }, 'none');
    assert.deepEqual(repeatedResult.duplicateParagraphSections, ['s1_identity']);
    assert.equal(result.chapters[0]?.paragraphCount, 1);
    assert.equal(result.chapters[0]?.readerUnitCount, 2);
    assert.equal(result.automaticChecksPass, false);
  });

  it('does not invent chosen paid actions when paid answers are missing', () => {
    const chosen = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore(),
    });
    const missingPaid = buildAnswerDerivedMeaningJaV1({
      ...chosen.purchase.individualization,
      questionnaire: {
        ...chosen.purchase.individualization.questionnaire,
        paidAnswerSet: null,
      },
    });
    const missingCandidate = buildHybridAiAnswerMeaningCandidatePayloadV1(chosen.pack, chosen.ind, missingPaid);
    const messages = serializeHybridAnswerMeaningCandidateToMessagesV1(chosen.messages, missingCandidate);
    assert.equal(missingPaid.compositeJa?.dialogueContractJa, '');
    assert.doesNotMatch(missingPaid.handlingJa, /休息への手順|休んだ後の再開条件/);
    assert.doesNotMatch(missingPaid.compositeJa?.chapterDiscoveriesJa.work ?? '', /候補が多い/);
    assert.doesNotMatch(missingPaid.compositeJa?.chapterDiscoveriesJa.handling ?? '', /休んだ後に再開する条件/);
    assert.doesNotMatch(messages.userMessage, /会話例の契約:|同じ返答|感じたことを一つ返す/);
    assert.equal(missingPaid.compositeJa?.observedLoadTimingJa, '');
    assert.doesNotMatch(messages.userMessage, /回答にある負荷の時点:/);
    const recovery = buildPremium({
      birthDate: chosen.fields.birthDate,
      freeAnswerSet: freeCore(),
      paidAnswerSet: paidCore({ 'paid.relation_focus': 'paid.relation_focus.recovery' }),
    });
    assert.match(recovery.candidateMessages.userMessage, /小さな違和感を一つ、自分の言葉で伝える/);
    assert.doesNotMatch(recovery.candidateMessages.userMessage, /同じ返答|結論の前に|感じたことを一つ返す/);
    assert.match(missingPaid.compositeJa?.chosenActionsJa ?? '', /具体的な行動は置いていません/);
    assert.doesNotMatch(missingPaid.compositeJa?.chosenActionsJa ?? '', /後回しにする作業を先に決める/);
  });
});

describe('Wave 2 purchased-report protection', () => {
  it('does not rewrite stored Hybrid envelope bodies on re-read', async () => {
    const built = buildPremium({
      birthDate: '1983-02-28',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.relation' }),
      paidAnswerSet: paidCore(),
      nickname: 'GX',
    });
    const candidate = await runHybridAiSnapshotGeneration(
      built.report.engine_context_json,
      built.ind,
      createMockHybridAiProvider(),
    );
    assert.equal(candidate.ok, true);
    if (!candidate.ok) return;
    const hybridBuilt = buildV2FulfillmentSnapshotFromFields(built.fields, {
      generatedChapterBodies: candidate.sections,
    });
    const storedS1 = hybridBuilt.envelope_json.payload.fullSections.find(
      (section) => section.id === 's1_identity',
    )!.body;
    const row: DtrReportSnapshotReadRow = {
      reportInstanceId: 'wave2-hybrid',
      user_id: 'wave2_fixture_user',
      product_id: DTR_CORE_LIGHT_V1,
      checkout_session_id: 'cs_wave2',
      profile_snapshot: hybridBuilt.profile_snapshot,
      draft_snapshot: {
        extra_json: purchaseInputExtraJson(built.purchase, null),
      },
      envelope_json: hybridBuilt.envelope_json,
      engine_version: ENGINE_VERSION_V2,
      engine_context_json: hybridBuilt.engine_context_json,
      generation_mode: 'hybrid_ai',
      quality_passed: true,
    };
    const read = resolveDisplayedDtrEnvelope(row);
    assert.equal(read.ok, true);
    if (!read.ok) return;
    assert.equal(read.mode, 'stored_v2_hybrid_ai');
    const displayedS1 = read.envelope.payload.fullSections.find(
      (section) => section.id === 's1_identity',
    )!.body;
    assert.equal(displayedS1, storedS1);
    assert.equal(
      JSON.stringify(row.envelope_json),
      JSON.stringify(hybridBuilt.envelope_json),
    );
  });

  it('keeps frozen purchase input while deterministic stored_v2 display recomposes from current catalog', () => {
    const built = buildPremium({
      birthDate: '1990-01-15',
      freeAnswerSet: freeCore({ 'free.primary_theme': 'free.primary_theme.work' }),
      paidAnswerSet: paidCore(),
    });
    const frozenHash = built.purchase.individualization.audit.outputHash;
    const row: DtrReportSnapshotReadRow = {
      reportInstanceId: 'wave2-det',
      user_id: 'wave2_fixture_user',
      product_id: DTR_CORE_LIGHT_V1,
      checkout_session_id: 'cs_wave2_det',
      profile_snapshot: built.report.profile_snapshot,
      draft_snapshot: {
        extra_json: purchaseInputExtraJson(built.purchase, null),
      },
      envelope_json: built.report.envelope_json,
      engine_version: ENGINE_VERSION_V2,
      engine_context_json: built.report.engine_context_json,
      generation_mode: null,
    };
    const storedJson = JSON.stringify(row.envelope_json);
    const read = resolveDisplayedDtrEnvelope(row);
    assert.equal(read.ok, true);
    if (!read.ok) return;
    assert.equal(read.mode, 'stored_v2');
    assert.equal(JSON.stringify(row.envelope_json), storedJson);
    assert.equal(built.purchase.individualization.audit.outputHash, frozenHash);
    const displayedS2 = read.envelope.payload.fullSections.find(
      (section) => section.id === 's2_composition',
    )!.body;
    assert.match(displayedS2, /先に全体を整えてから動く/);
  });
});

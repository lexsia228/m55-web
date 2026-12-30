import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { register } from 'node:module';
import { describe, it } from 'node:test';
import { Client } from 'pg';
import {
  COMPATIBILITY_REPORT_INCLUDED_REPLY_COUNT,
  COMPATIBILITY_REPORT_PRODUCT_AUTHORITY,
} from './compatibilityCommerceAuthority';
import {
  buildCompatibilityConsultReportContext,
  buildConsultRelationshipLoopOverflowNotice,
  COMPATIBILITY_CONSULT_REPORT_CONTEXT_TOTAL_CAP,
  COMPATIBILITY_CONSULT_SIX_CHAPTER_KEYS,
  CONSULT_LOOP_SEGMENT_SEPARATOR,
  extractCompatibilityConsultChapterSection,
  formatConsultRelationshipLoopUnderCap,
  normalizeConsultRelationshipLoopItems,
  splitConsultLoopSegments,
} from './compatibilityConsultReportContext';
import { buildPaidCompatibilityReportV1 } from './buildPaidCompatibilityReportV1';
import {
  buildCompatibilityConsultPromptForCatalogEntry,
  COMPATIBILITY_CONSULT_GROUNDING_JA,
  COMPATIBILITY_CONSULT_PAIR_QUESTION_IDS,
  COMPATIBILITY_CONSULT_REPLY_THEME_IDS,
  resolveCompatibilityConsultQuestionChapterFocus,
} from './compatibilityConsultPrompt';
import { compatibilityConsultRequestFingerprint } from './compatibilityConsultDb';
import { CONSULT_QUESTION_CATALOG_V1 } from '../consult/consultQuestionCatalog.v1';
import { validateConsultSendRequest } from '../consult/consultSendRequest.zod';
import { applyM55ConsultReplyQualityPasses } from '../ai/m55ConsultReplyQualitySanitizer';
import { sanitizeM55AiTextOutput } from '../ai/m55AiOutputSanitizer';
import { normalizeConsultReplyDisplayText } from '../consult/normalizeConsultReplyDisplayText';
import { validateConsultReplyCompleteness } from '../consult/consultReplyGenerationContract';
import {
  mapConsultReplyBodyForDisplay,
  normalizeConsultReplyParagraphs,
} from '../consult/consultReplyDisplaySections';
import { composeReplyUserMessage, parseConsultUserMessage } from '../consult/consultSendMessage';
import {
  pairIncludedReplyStoredSelectionLabels,
  pairIncludedReplyThemeLabelJa,
} from './compatibilityConsultPrompt';
import type { PaidCompatibilityReportSnapshot } from './buildPaidCompatibilityReportV1';
import type { ChapterId } from './pairReadingTypes';

// CSS modules cannot load under node:test; class names resolve to their own keys.
register(
  `data:text/javascript,${encodeURIComponent(
    "export async function load(url, context, next) { if (url.endsWith('.css')) { return { format: 'module', shortCircuit: true, source: 'export default new Proxy({}, { get: (_, key) => (typeof key === \"string\" ? key : undefined) });' }; } return next(url, context); }",
  )}`,
);

const ROOT = process.cwd();

function loopLineFromSection(section: string): string {
  return section.split('\n').find((line) => line.startsWith('ループ:')) ?? '';
}

function assertIncreasingPositions(body: string, needles: string[], label: string): void {
  let last = -1;
  for (let index = 0; index < needles.length; index += 1) {
    const needle = needles[index]!;
    const pos = body.indexOf(needle);
    assert.ok(pos >= 0, `${label}: missing fragment index ${index}`);
    assert.ok(pos >= last, `${label}: source order broken at index ${index}`);
    last = pos;
  }
}

const LOOP_TRUNCATION_MARK = '…';

/** Primary-tier loop field preferred max at scale=1 (matches report-context candidate). */
const PRIMARY_LOOP_FIELD_PREFERRED_MAX = 480;

type LoopSemanticsExpectation = 'full_when_fits' | 'per_item_excerpt';

function joinedRelationshipLoopLength(sourceLoop: readonly string[]): number {
  return normalizeConsultRelationshipLoopItems(sourceLoop).join(CONSULT_LOOP_SEGMENT_SEPARATOR)
    .length;
}

function expectedLoopSemanticsMode(sourceLoop: readonly string[]): LoopSemanticsExpectation {
  return joinedRelationshipLoopLength(sourceLoop) <= PRIMARY_LOOP_FIELD_PREFERRED_MAX
    ? 'full_when_fits'
    : 'per_item_excerpt';
}

function assertSegmentMatchesSourceAtIndex(
  segment: string,
  trimmed: string,
  caseLabel: string,
  index: number,
): void {
  if (segment === trimmed) return;
  assert.match(
    segment,
    /…$/,
    `${caseLabel}: PER_ITEM_EXCERPT missing ellipsis at index ${index}`,
  );
  const displayed = segment.endsWith(LOOP_TRUNCATION_MARK)
    ? segment.slice(0, -LOOP_TRUNCATION_MARK.length)
    : segment;
  assert.ok(
    displayed.length > 0 && displayed.length < trimmed.length,
    `${caseLabel}: PER_ITEM_EXCERPT empty or full-length at index ${index}`,
  );
  assert.equal(
    trimmed.slice(0, displayed.length),
    displayed,
    `${caseLabel}: PER_ITEM_EXCERPT non-prefix at index ${index}`,
  );
}

function assertPrimaryLoopOverflowDisclosure(
  section: string,
  sourceItemCount: number,
  caseLabel: string,
): void {
  const loopLine = loopLineFromSection(section);
  assert.ok(loopLine.length > 0, `${caseLabel}: loop line missing`);
  const body = loopLine.replace(/^ループ:\s*/, '');
  assert.match(body, new RegExp(`${sourceItemCount}項目`), `${caseLabel}: overflow count`);
  assert.match(body, /省略|上限/, `${caseLabel}: overflow disclosure wording`);
  assert.ok(body.length <= PRIMARY_LOOP_FIELD_PREFERRED_MAX, `${caseLabel}: overflow body cap`);
  assert.notEqual(
    splitConsultLoopSegments(loopLine).length,
    sourceItemCount,
    `${caseLabel}: must not emit ${sourceItemCount} pseudo-segments`,
  );
}

function assertPrimaryLoopPreservesSourceSemantics(
  section: string,
  sourceLoop: readonly string[],
  caseLabel: string,
  expectedMode: LoopSemanticsExpectation,
): void {
  const loopLine = loopLineFromSection(section);
  assert.ok(loopLine.length > 0, `${caseLabel}: loop line missing`);
  const body = loopLine.replace(/^ループ:\s*/, '');
  assert.doesNotMatch(body, /→/, `${caseLabel}: invented arrow`);

  const sources = normalizeConsultRelationshipLoopItems(sourceLoop);
  assert.ok(sources.length >= 1, `${caseLabel}: source loop empty`);

  const segments = splitConsultLoopSegments(loopLine);
  assert.equal(
    segments.length,
    sources.length,
    `${caseLabel}: expected ${sources.length} segments got ${segments.length}`,
  );

  let lastPos = -1;
  for (let index = 0; index < sources.length; index += 1) {
    const trimmed = sources[index]!.trim();
    const segment = segments[index]!;
    assert.ok(segment.length > 0, `${caseLabel}: empty segment at index ${index}`);

    const pos = body.indexOf(segment);
    assert.ok(pos >= 0, `${caseLabel}: segment ${index} not found in loop body`);
    assert.ok(pos >= lastPos, `${caseLabel}: segment order broken at index ${index}`);
    lastPos = pos;

    if (expectedMode === 'full_when_fits') {
      assert.equal(segment, trimmed, `${caseLabel}: FULL index ${index}`);
      continue;
    }

    assertSegmentMatchesSourceAtIndex(segment, trimmed, caseLabel, index);
  }
}

function read(rel: string): string {
  return readFileSync(join(ROOT, rel), 'utf8');
}

function dockerAvailable(): boolean {
  return spawnSync('docker', ['info'], { encoding: 'utf8' }).status === 0;
}

function consultMigrationSqlWithoutFulfill(): string {
  const sql = read('supabase/migrations/20261030180000_m55_pair_included_reply_consult_v1.sql');
  const fulfillStart = sql.indexOf('CREATE OR REPLACE FUNCTION public.m55_fulfill_compatibility_report_v1');
  const fulfillEnd = sql.indexOf('REVOKE ALL ON FUNCTION public.m55_ensure_compatibility_included_reply_thread_v1');
  assert.ok(fulfillStart > 0 && fulfillEnd > fulfillStart);
  const tail = sql.slice(fulfillEnd);
  const tailWithoutFulfillAcl = tail
    .replace(
      /REVOKE ALL ON FUNCTION public\.m55_fulfill_compatibility_report_v1\(uuid, text, text\)\s+FROM PUBLIC, anon, authenticated;\s*/g,
      '',
    )
    .replace(
      /GRANT EXECUTE ON FUNCTION public\.m55_fulfill_compatibility_report_v1\(uuid, text, text\)\s+TO service_role;\s*/g,
      '',
    );
  return `${sql.slice(0, fulfillStart)}\n${tailWithoutFulfillAcl}`;
}

function buildSixChapterSnapshot(relationStatus: 'R1' | 'R3'): PaidCompatibilityReportSnapshot {
  const chapters = COMPATIBILITY_CONSULT_SIX_CHAPTER_KEYS.map((key, index) => ({
    key,
    number: index + 1,
    title: `章${index + 1}-${key}`,
    scene: `SCENE_${key}`,
    personAPerspective: `VIEWA_${key}`,
    personBPerspective: `VIEWB_${key}`,
    relationshipLoop: [`LOOP_${key}`],
    resetSteps: [`RESET_${key}`],
    phraseSpeaker: 'personA' as const,
    usablePhrase: `PHRASE_${key}`,
    smallExperiment: `EXPR_${key}`,
    reflectionQuestion: `REFLECT_${key}`,
    sceneInteractionId: `scene_${index + 1}`,
  }));
  return {
    version: 'paid_compatibility_report_v1',
    reportTitle: '二人の相性レポート',
    relationshipSummary: 'summary-'.padEnd(400, 's'),
    sharedFoundation: 'shared-'.padEnd(300, 's'),
    differentFoundation: 'diff-'.padEnd(300, 'd'),
    recurringLoop: 'loop-'.padEnd(400, 'l'),
    highlightedChapterKeys: [...COMPATIBILITY_CONSULT_SIX_CHAPTER_KEYS],
    chapters,
    safetyNote: '安全',
    currentContext:
      relationStatus === 'R1'
        ? {
            relationStatusId: 'R1',
            focusLabel: '片思いの距離',
            currentExpression: 'まだ返信はない',
            relationshipLoop: '近づきすぎて止まる',
          }
        : {
            relationStatusId: 'R3',
            focusLabel: '付き合いのすれ違い',
            currentExpression: '連絡は続いている',
            relationshipLoop: '期待のズレ',
          },
  } as unknown as PaidCompatibilityReportSnapshot;
}

function sixChapterSnapshotWithChapterLoop(
  relationStatus: 'R1' | 'R3',
  chapterKey: ChapterId,
  relationshipLoop: readonly string[],
): PaidCompatibilityReportSnapshot {
  const base = buildSixChapterSnapshot(relationStatus);
  const chapters = base.chapters.map((chapter) =>
    chapter.key === chapterKey
      ? { ...chapter, relationshipLoop: Object.freeze([...relationshipLoop]) }
      : chapter,
  );
  return { ...base, chapters: Object.freeze(chapters) } as PaidCompatibilityReportSnapshot;
}

describe('Pair included reply consult v1', () => {
  it('product authority includes one included additional reading per report', () => {
    assert.equal(COMPATIBILITY_REPORT_INCLUDED_REPLY_COUNT, 1);
    assert.equal(COMPATIBILITY_REPORT_PRODUCT_AUTHORITY.additionalReading, true);
    assert.equal(COMPATIBILITY_REPORT_PRODUCT_AUTHORITY.includedReplyCount, 1);
  });

  it('migration defines reserve/release RPCs and attempt_token lease columns', () => {
    const sql = read('supabase/migrations/20261030180000_m55_pair_included_reply_consult_v1.sql');
    assert.match(sql, /m55_compatibility_consult_send_reserve_v1/);
    assert.match(sql, /m55_compatibility_consult_send_release_v1/);
    assert.match(sql, /attempt_token uuid/);
    assert.match(sql, /reserved_until timestamptz/);
    assert.match(sql, /ACTIVE_SEND_IN_PROGRESS/);
    assert.match(sql, /REPLAY_CONTENT_MISSING/);
    assert.match(sql, /v_new_reserved_until := now\(\) \+ interval '15 minutes'/);
    assert.match(sql, /v_stored_reserved_until/);
    assert.match(sql, /reserved_until IS NULL OR reserved_until < now\(\)/);
    assert.doesNotMatch(sql, /assistant_content', COALESCE\(v_assistant_content, p_assistant_message\)/);
  });

  it('commit RPC fingerprints request only and requires reservation attempt token', () => {
    const sql = read('supabase/migrations/20261030180000_m55_pair_included_reply_consult_v1.sql');
    const fn = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.m55_compatibility_consult_reply_commit'));
    const fpBlock = fn.slice(fn.indexOf('v_fingerprint := md5'), fn.indexOf('PERFORM pg_advisory_xact_lock'));
    assert.doesNotMatch(fpBlock, /p_assistant_message/);
    assert.match(fn, /p_attempt_token uuid/);
    assert.match(fn, /ATTEMPT_TOKEN_MISMATCH/);
    assert.match(fn, /RESERVATION_REQUIRED/);
  });

  it('account deletion cascade migration changes only the send-commit thread FK', () => {
    const original = read('supabase/migrations/20261030180000_m55_pair_included_reply_consult_v1.sql');
    const fix = read(
      'supabase/migrations/20261115175500_m55_pair_consult_send_commit_owner_delete_cascade_v1.sql',
    );
    const deletion = read('supabase/migrations/20260713000000_compatibility_purchase_delivery_v1.sql');
    assert.match(original, /REFERENCES public\.compatibility_consult_threads \(id\) ON DELETE RESTRICT/);
    assert.match(fix, /ON DELETE CASCADE/);
    assert.match(fix, /lock_timeout = '5s'/);
    assert.match(fix, /PRECONDITION_FK_IDENTITY/);
    assert.match(fix, /confupdtype = 'a'/);
    assert.match(fix, /confmatchtype = 's'/);
    assert.match(fix, /confkey = ARRAY/);
    assert.doesNotMatch(fix, /CREATE OR REPLACE FUNCTION public\.m55_compatibility_account_delete_v1/);
    assert.doesNotMatch(fix, /DROP FUNCTION public\.m55_compatibility_account_delete_v1/);
    assert.doesNotMatch(fix, /UPDATE public\.compatibility_consult_send_commits/);
    assert.doesNotMatch(fix, /INSERT INTO public\.compatibility_consult_send_commits/);
    assert.match(deletion, /CREATE OR REPLACE FUNCTION public\.m55_compatibility_account_delete_v1/);
    assert.match(deletion, /DELETE FROM public\.compatibility_purchase_contexts/);
  });

  it('consult tables use ENABLE and FORCE row level security', () => {
    const sql = read('supabase/migrations/20261030180000_m55_pair_included_reply_consult_v1.sql');
    assert.match(sql, /compatibility_consult_threads FORCE ROW LEVEL SECURITY/);
    assert.match(sql, /compatibility_consult_messages FORCE ROW LEVEL SECURITY/);
    assert.match(sql, /compatibility_consult_send_commits FORCE ROW LEVEL SECURITY/);
  });

  it('send route reserves before OpenAI and releases on controlled failures', () => {
    const send = read('app/api/compatibility/reports/[reportId]/consult/send/route.ts');
    assert.match(send, /reserveCompatibilityConsultSend/);
    assert.match(send, /releaseCompatibilityConsultSendReservation/);
    assert.match(send, /attemptToken/);
    assert.doesNotMatch(send, /preflightCompatibilityConsultSend/);
    assert.doesNotMatch(send, /creditsRemaining <= 0/);
    const openAiIdx = send.indexOf('openai.chat.completions.create');
    const reserveIdx = send.indexOf('reserveCompatibilityConsultSend');
    assert.ok(reserveIdx > 0 && openAiIdx > reserveIdx);
  });

  it('GET room loader never restores spent credits from message counts', () => {
    const db = read('lib/m55/compatibility/compatibilityConsultDb.ts');
    assert.doesNotMatch(db, /credits_remaining: expectedRemaining/);
    assert.match(db, /hasSucceededConsultCommit/);
    assert.match(db, /assistantCount > 0/);
  });

  it('request fingerprint helper matches SQL request-only digest inputs', () => {
    const fp = compatibilityConsultRequestFingerprint({
      ownerUserId: ' user ',
      ownedReportId: '550e8400-e29b-41d4-a716-446655440000',
      idempotencyKey: ' key12345678 ',
      userMessage: ' hello ',
    });
    assert.equal(fp.length, 32);
    const sql = read('supabase/migrations/20261030180000_m55_pair_included_reply_consult_v1.sql');
    const fpBlock = sql.slice(
      sql.indexOf('v_fingerprint := md5'),
      sql.indexOf('PERFORM pg_advisory_xact_lock'),
    );
    assert.doesNotMatch(fpBlock, /p_assistant_message/);
  });

  it('report context keeps per-chapter grounding fields and question focus (R1/R3 sentinels)', () => {
    for (const relation of ['R1', 'R3'] as const) {
      const snapshot = buildSixChapterSnapshot(relation);
      const timingEntry = CONSULT_QUESTION_CATALOG_V1.find(
        (e) => e.reply_question_id === 'relation.timing',
      )!;
      const ctx = buildCompatibilityConsultReportContext(snapshot, {
        focusChapterKeys: resolveCompatibilityConsultQuestionChapterFocus(timingEntry),
      });
      assert.ok(ctx.length <= COMPATIBILITY_CONSULT_REPORT_CONTEXT_TOTAL_CAP);
      for (const key of COMPATIBILITY_CONSULT_SIX_CHAPTER_KEYS) {
        assert.ok(extractCompatibilityConsultChapterSection(ctx, key).length > 0, key);
        assert.match(ctx, new RegExp(`SCENE_${key}`));
        assert.match(ctx, new RegExp(`LOOP_${key}`));
      }
      assert.match(ctx, /RESET_ch_you_pace/);
      assert.match(ctx, /EXPR_ch_you_pace/);
      assert.match(ctx, /REFLECT_ch_you_pace/);
      assert.match(ctx, /RESET_ch_today_clue/);
      const primarySection = extractCompatibilityConsultChapterSection(ctx, 'ch_you_pace');
      assert.match(primarySection, /視点A: VIEWA_ch_you_pace/);
      assert.match(primarySection, /視点B: VIEWB_ch_you_pace/);
      if (relation === 'R1') {
        assert.match(ctx, /まだ返信はない/);
        assert.doesNotMatch(ctx, /相手が返信した|相手の同意|相手も望んで/);
      }
    }
  });

  it('R1 report.next_step preserves complete source action and causal loop under cap', () => {
    const r1Paid = buildPaidCompatibilityReportV1({
      pairAxisId: 'A2',
      paidTopicId: 'T2',
      relationStatusId: 'R1',
      temperatureId: 'E2',
      personAUsesFirstPerspective: true,
    });
    const todayChapter = r1Paid.chapters.find((chapter) => chapter.key === 'ch_today_clue');
    assert.ok(todayChapter);
    const sourceAction = todayChapter!.smallExperiment;
    assert.match(
      sourceAction,
      /相手の反応を想像する前に、自分が感じている距離を一文で書く/,
    );
    const nextStepEntry = CONSULT_QUESTION_CATALOG_V1.find(
      (entry) => entry.reply_question_id === 'report.next_step',
    );
    assert.ok(nextStepEntry);
    const focus = resolveCompatibilityConsultQuestionChapterFocus(nextStepEntry!);
    const ctx = buildCompatibilityConsultReportContext(r1Paid, {
      focusChapterKeys: focus,
    });
    assert.ok(ctx.length <= COMPATIBILITY_CONSULT_REPORT_CONTEXT_TOTAL_CAP);
    const primarySection = extractCompatibilityConsultChapterSection(ctx, 'ch_today_clue');
    assert.ok(primarySection.length > 0);
    assert.match(
      primarySection,
      /相手の反応を想像する前に、自分が感じている距離を一文で書く/,
    );
    assert.match(primarySection, /想像と実際の距離の差が、気持ちの重さを増やしやすい/);
    assert.match(primarySection, /見えない反応を、冷たさのサインだと受け取りやすくなります/);
    assert.match(
      primarySection,
      /まだ会話がないのに、距離や気持ちの重さを感じる場面/,
    );
    assert.ok(splitConsultLoopSegments(loopLineFromSection(primarySection)).length >= 3);
    assert.doesNotMatch(loopLineFromSection(primarySection), /→/);
    for (const key of COMPATIBILITY_CONSULT_SIX_CHAPTER_KEYS) {
      assert.ok(extractCompatibilityConsultChapterSection(ctx, key).length > 0, key);
    }
    assert.doesNotMatch(ctx, /相手が返信した|相手も望んでいる|相手の同意/);
  });

  it('R3 report.chapter_pick primary keeps producer misread 詰問に見えやすい with multi-part loop', () => {
    const r3Paid = buildPaidCompatibilityReportV1({
      pairAxisId: 'A2',
      paidTopicId: 'T2',
      relationStatusId: 'R3',
      temperatureId: 'E2',
      personAUsesFirstPerspective: true,
    });
    const chapter = r3Paid.chapters.find((c) => c.key === 'ch_topic_deep')!;
    assert.match(chapter.relationshipLoop[2] ?? '', /詰問に見えやすい/);
    const entry = CONSULT_QUESTION_CATALOG_V1.find(
      (e) => e.reply_question_id === 'report.chapter_pick',
    )!;
    const ctx = buildCompatibilityConsultReportContext(r3Paid, {
      focusChapterKeys: resolveCompatibilityConsultQuestionChapterFocus(entry),
    });
    const section = extractCompatibilityConsultChapterSection(ctx, 'ch_topic_deep');
    assert.match(section, /あなたの整理が、相手には詰問に見えやすい/);
    assert.doesNotMatch(section, /動きが見えやすいことがあります →/);
    const segments = splitConsultLoopSegments(loopLineFromSection(section));
    assert.ok(segments.length >= 3);
    assert.match(segments.join(' '), /詰問に見えやすい/);
    assert.doesNotMatch(segments[1] ?? '', /詰問に見えやすい/);
  });

  it('R1 and R3 report.how_to_use primary retain 完璧な一言 misread in ch_about', () => {
    for (const relationStatusId of ['R1', 'R3'] as const) {
      const paid = buildPaidCompatibilityReportV1({
        pairAxisId: 'A2',
        paidTopicId: 'T2',
        relationStatusId,
        temperatureId: 'E2',
        personAUsesFirstPerspective: true,
      });
      const entry = CONSULT_QUESTION_CATALOG_V1.find(
        (e) => e.reply_question_id === 'report.how_to_use',
      )!;
      const ctx = buildCompatibilityConsultReportContext(paid, {
        focusChapterKeys: resolveCompatibilityConsultQuestionChapterFocus(entry),
      });
      const section = extractCompatibilityConsultChapterSection(ctx, 'ch_about');
      assert.match(section, /完璧な一言を待つあまり、接点自体を作れない/);
      assert.ok(splitConsultLoopSegments(loopLineFromSection(section)).length >= 2);
    }
  });

  it('R1 relation.words and relation.timing primary loops keep at least two source segments', () => {
    const r1Paid = buildPaidCompatibilityReportV1({
      pairAxisId: 'A2',
      paidTopicId: 'T2',
      relationStatusId: 'R1',
      temperatureId: 'E2',
      personAUsesFirstPerspective: true,
    });
    for (const questionId of ['relation.words', 'relation.timing'] as const) {
      const entry = CONSULT_QUESTION_CATALOG_V1.find((e) => e.reply_question_id === questionId)!;
      const focus = resolveCompatibilityConsultQuestionChapterFocus(entry);
      const ctx = buildCompatibilityConsultReportContext(r1Paid, { focusChapterKeys: focus });
      const section = extractCompatibilityConsultChapterSection(ctx, focus[0]);
      const segments = splitConsultLoopSegments(loopLineFromSection(section));
      assert.ok(segments.length >= 2, questionId);
      assert.match(section, /距離の合図のように受け取られる|反応の見えなさだけで関心の有無/);
    }
  });

  it('R3 report.next_step primary chapter keeps misread and observed parts in producer order', () => {
    const r3Paid = buildPaidCompatibilityReportV1({
      pairAxisId: 'A2',
      paidTopicId: 'T2',
      relationStatusId: 'R3',
      temperatureId: 'E2',
      personAUsesFirstPerspective: true,
    });
    const entry = CONSULT_QUESTION_CATALOG_V1.find(
      (e) => e.reply_question_id === 'report.next_step',
    )!;
    const ctx = buildCompatibilityConsultReportContext(r3Paid, {
      focusChapterKeys: resolveCompatibilityConsultQuestionChapterFocus(entry),
    });
    assert.ok(ctx.length <= COMPATIBILITY_CONSULT_REPORT_CONTEXT_TOTAL_CAP);
    const section = extractCompatibilityConsultChapterSection(ctx, 'ch_today_clue');
    assert.match(section, /短い返事を、冷たさのサインだと受け取りやすくなります/);
    assert.match(section, /近づいて確かめる動きと、離れて整える動きが続きやすい傾向/);
    const segments = splitConsultLoopSegments(loopLineFromSection(section));
    assert.ok(segments.length >= 2);
    const observedIdx = segments.findIndex((part) => part.includes('近づいて確かめる'));
    const misreadIdx = segments.findIndex((part) => part.includes('短い返事'));
    assert.ok(observedIdx >= 0 && misreadIdx >= 0 && observedIdx < misreadIdx);
    assert.doesNotMatch(loopLineFromSection(section), /→/);
  });

  it('R3 relation.words includes primary scene when actual line fits chapter budget', () => {
    const r3Paid = buildPaidCompatibilityReportV1({
      pairAxisId: 'A2',
      paidTopicId: 'T2',
      relationStatusId: 'R3',
      temperatureId: 'E2',
      personAUsesFirstPerspective: true,
    });
    const youPace = r3Paid.chapters.find((c) => c.key === 'ch_you_pace');
    assert.ok(youPace);
    const entry = CONSULT_QUESTION_CATALOG_V1.find(
      (e) => e.reply_question_id === 'relation.words',
    )!;
    const ctx = buildCompatibilityConsultReportContext(r3Paid, {
      focusChapterKeys: resolveCompatibilityConsultQuestionChapterFocus(entry),
    });
    const section = extractCompatibilityConsultChapterSection(ctx, 'ch_you_pace');
    assert.match(section, new RegExp(`場面: ${youPace!.scene.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
    assert.match(section, /返事を急かされているように見える/);
  });

  it('consult context respects 2200 cap for long synthetic snapshot', () => {
    const snapshot = {
      ...buildSixChapterSnapshot('R3'),
      relationshipSummary: 'x'.repeat(800),
      recurringLoop: 'y'.repeat(800),
    } as PaidCompatibilityReportSnapshot;
    const entry = CONSULT_QUESTION_CATALOG_V1.find(
      (e) => e.reply_question_id === 'relation.timing',
    )!;
    const ctx = buildCompatibilityConsultReportContext(snapshot, {
      focusChapterKeys: resolveCompatibilityConsultQuestionChapterFocus(entry),
    });
    assert.ok(ctx.length <= COMPATIBILITY_CONSULT_REPORT_CONTEXT_TOTAL_CAP);
    for (const key of COMPATIBILITY_CONSULT_SIX_CHAPTER_KEYS) {
      assert.ok(extractCompatibilityConsultChapterSection(ctx, key).length > 0, key);
    }
    assert.match(ctx, /連絡は続いている/);
  });

  it('16 Pair focus-primary cases preserve source loop semantics (R1/R3 x 8 questions)', () => {
    for (const relationStatusId of ['R1', 'R3'] as const) {
      const paid = buildPaidCompatibilityReportV1({
        pairAxisId: 'A2',
        paidTopicId: 'T2',
        relationStatusId,
        temperatureId: 'E2',
        personAUsesFirstPerspective: true,
      });
      for (const questionId of COMPATIBILITY_CONSULT_PAIR_QUESTION_IDS) {
        const entry = CONSULT_QUESTION_CATALOG_V1.find(
          (e) => e.reply_question_id === questionId,
        );
        assert.ok(entry, `${relationStatusId} ${questionId}`);
        const focus = resolveCompatibilityConsultQuestionChapterFocus(entry!);
        const primaryKey = focus[0];
        const chapter = paid.chapters.find((c) => c.key === primaryKey);
        assert.ok(chapter, `${relationStatusId} ${questionId}`);
        const caseLabel = `${relationStatusId}/${questionId}/${primaryKey}`;

        const ctx = buildCompatibilityConsultReportContext(paid, { focusChapterKeys: focus });
        assert.ok(
          ctx.length <= COMPATIBILITY_CONSULT_REPORT_CONTEXT_TOTAL_CAP,
          `${caseLabel} len=${ctx.length}`,
        );
        for (const key of COMPATIBILITY_CONSULT_SIX_CHAPTER_KEYS) {
          assert.ok(extractCompatibilityConsultChapterSection(ctx, key).length > 0, key);
        }
        const section = extractCompatibilityConsultChapterSection(ctx, primaryKey);
        const loopMode = expectedLoopSemanticsMode(chapter!.relationshipLoop);
        assertPrimaryLoopPreservesSourceSemantics(
          section,
          chapter!.relationshipLoop,
          caseLabel,
          loopMode,
        );
        if (relationStatusId === 'R1' && questionId.startsWith('relation.')) {
          assert.doesNotMatch(ctx, /相手が返信した|相手も望んでいる|相手の同意/);
        }
      }
    }
  });

  it('legacy three-part and five-part stored loops keep ordered semantics', () => {
    const entry = CONSULT_QUESTION_CATALOG_V1.find(
      (e) => e.reply_question_id === 'relation.timing',
    )!;
    const focus = resolveCompatibilityConsultQuestionChapterFocus(entry);

    const legacyThreeLoop = [
      'まだ返信はない',
      'LEGACY_OBS_xyz6789012',
      'LEGACY_MIS_qrs3456789',
    ] as const;
    const snapshotThree = sixChapterSnapshotWithChapterLoop(
      'R3',
      'ch_you_pace',
      legacyThreeLoop,
    );
    let ctx = buildCompatibilityConsultReportContext(snapshotThree, {
      focusChapterKeys: focus,
    });
    let section = extractCompatibilityConsultChapterSection(ctx, 'ch_you_pace');
    assertPrimaryLoopPreservesSourceSemantics(
      section,
      legacyThreeLoop,
      'legacy-3-short',
      'full_when_fits',
    );

    const legacyFiveLoop = [
      'FIVE_A_1234567890',
      'FIVE_B_1234567890',
      'FIVE_C_1234567890',
      'FIVE_D_1234567890',
      'FIVE_E_1234567890',
    ] as const;
    const snapshotFive = sixChapterSnapshotWithChapterLoop('R3', 'ch_you_pace', legacyFiveLoop);
    ctx = buildCompatibilityConsultReportContext(snapshotFive, {
      focusChapterKeys: focus,
    });
    section = extractCompatibilityConsultChapterSection(ctx, 'ch_you_pace');
    assertPrimaryLoopPreservesSourceSemantics(
      section,
      legacyFiveLoop,
      'legacy-5',
      'full_when_fits',
    );
  });

  it('loop semantics oracle rejects forged synthetic loop sections', () => {
    const sources = [
      'AAA_COND_1234567890',
      'BBB_OBS_1234567890',
      'CCC_MIS_1234567890',
      'DDD_OUT_1234567890',
    ];
    const prefixOnly = `第1章 t [ch_you_pace]\nループ: ${sources[0]!.slice(0, 8)}… / ${sources[1]} / ${sources[2]} / ${sources[3]}`;
    assert.throws(
      () =>
        assertPrimaryLoopPreservesSourceSemantics(
          prefixOnly,
          sources,
          'neg-prefix-only',
          'full_when_fits',
        ),
      /FULL index 0|non-prefix at index 0/,
    );

    const forgedPartial = `第1章 t [ch_you_pace]\nループ: ${sources[0]!.slice(0, 12)}捏造… / ${sources[1]} / ${sources[2]} / ${sources[3]}`;
    assert.throws(
      () =>
        assertPrimaryLoopPreservesSourceSemantics(
          forgedPartial,
          sources,
          'neg-forged-partial',
          'per_item_excerpt',
        ),
      /non-prefix at index 0/,
    );

    const swapped = `第1章 t [ch_you_pace]\nループ: ${sources[0]} / ${sources[2]} / ${sources[1]} / ${sources[3]}`;
    assert.throws(
      () =>
        assertPrimaryLoopPreservesSourceSemantics(
          swapped,
          sources,
          'neg-swapped',
          'full_when_fits',
        ),
      /FULL index 1|FULL index 2/,
    );

    const fiveSources = [
      'FIVE_A_1234567890',
      'FIVE_B_1234567890',
      'FIVE_C_1234567890',
      'FIVE_D_1234567890',
      'FIVE_E_1234567890',
    ];
    const droppedFifth = `第1章 t [ch_you_pace]\nループ: ${fiveSources[0]} / ${fiveSources[1]} / ${fiveSources[2]} / ${fiveSources[3]}`;
    assert.throws(
      () =>
        assertPrimaryLoopPreservesSourceSemantics(
          droppedFifth,
          fiveSources,
          'neg-drop-fifth',
          'full_when_fits',
        ),
      /expected 5 segments got 4/,
    );

    const longHead = `${'条件'.repeat(40)}。${'観察'.repeat(40)}`;
    const unmarkedCut = `第1章 t [ch_you_pace]\nループ: ${longHead.slice(0, 40)} / TAIL_B_marker12345 / TAIL_C_marker12345 / TAIL_D_outcome1234`;
    assert.throws(
      () =>
        assertPrimaryLoopPreservesSourceSemantics(
          unmarkedCut,
          [longHead, 'TAIL_B_marker12345', 'TAIL_C_marker12345', 'TAIL_D_outcome1234'],
          'neg-unmarked-cut',
          'per_item_excerpt',
        ),
      /missing ellipsis at index 0/,
    );

    const overflow200 = Array.from({ length: 200 }, (_, index) =>
      `WIT${String(index).padStart(3, '0')}_slot`,
    );
    const missingOverflow = `第1章 t [ch_you_pace]\nループ: ${overflow200[0]} / ${overflow200[1]} / ${overflow200[2]}`;
    assert.throws(
      () => assertPrimaryLoopOverflowDisclosure(missingOverflow, 200, 'neg-missing-overflow'),
      /overflow count|loop line missing/,
    );
  });

  it('200-item stored loop shows overflow disclosure in primary chapter under cap', () => {
    const loop200 = Array.from({ length: 200 }, (_, index) =>
      `WIT${String(index).padStart(3, '0')}_slot`,
    );
    assert.ok(loop200.length >= 3, 'synthetic stored loop length');
    const snapshot = sixChapterSnapshotWithChapterLoop('R3', 'ch_you_pace', loop200);
    const entry = CONSULT_QUESTION_CATALOG_V1.find(
      (e) => e.reply_question_id === 'relation.timing',
    )!;
    const ctx = buildCompatibilityConsultReportContext(snapshot, {
      focusChapterKeys: resolveCompatibilityConsultQuestionChapterFocus(entry),
    });
    assert.ok(ctx.length <= COMPATIBILITY_CONSULT_REPORT_CONTEXT_TOTAL_CAP);
    for (const key of COMPATIBILITY_CONSULT_SIX_CHAPTER_KEYS) {
      assert.ok(extractCompatibilityConsultChapterSection(ctx, key).length > 0, key);
    }
    const section = extractCompatibilityConsultChapterSection(ctx, 'ch_you_pace');
    assertPrimaryLoopOverflowDisclosure(section, 200, 'overflow-200-primary');
    const minJoinAtEllipsisOnly = 200 + 199 * CONSULT_LOOP_SEGMENT_SEPARATOR.length;
    assert.ok(
      minJoinAtEllipsisOnly > 80,
      'overflow-200: minimum per-item representation exceeds typical field cap',
    );
    const fiveControl = [
      'CTRL_A_1234567890',
      'CTRL_B_1234567890',
      'CTRL_C_1234567890',
      'CTRL_D_1234567890',
      'CTRL_E_1234567890',
    ];
    const fiveFormatted = formatConsultRelationshipLoopUnderCap(fiveControl, 480);
    assert.equal(
      splitConsultLoopSegments(`ループ: ${fiveFormatted}`).length,
      5,
      'five-item control must not collapse to overflow',
    );
    assert.ok(
      buildConsultRelationshipLoopOverflowNotice(200, 48).length <= 48,
      'overflow notice fits small cap',
    );
  });

  it('STATIC ACCEPTABLE SNAPSHOT: five 300-char lines preserve fifth segment order under cap', () => {
    const paid = buildPaidCompatibilityReportV1({
      pairAxisId: 'A2',
      paidTopicId: 'T2',
      relationStatusId: 'R3',
      temperatureId: 'E2',
      personAUsesFirstPerspective: true,
    });
    const loopLines = [0, 1, 2, 3, 4].map((index) =>
      index === 4
        ? 'S4_FIFTH_SEGMENT_MARKER_tail'
        : `S${index}_` + '語'.repeat(296),
    );
    const chapters = paid.chapters.map((chapter) =>
      chapter.key === 'ch_you_pace'
        ? { ...chapter, relationshipLoop: Object.freeze([...loopLines]) }
        : chapter,
    );
    const snapshot = { ...paid, chapters: Object.freeze(chapters) } as typeof paid;
    const entry = CONSULT_QUESTION_CATALOG_V1.find(
      (e) => e.reply_question_id === 'relation.timing',
    )!;
    const ctx = buildCompatibilityConsultReportContext(snapshot, {
      focusChapterKeys: resolveCompatibilityConsultQuestionChapterFocus(entry),
    });
    assert.ok(ctx.length <= COMPATIBILITY_CONSULT_REPORT_CONTEXT_TOTAL_CAP);
    const section = extractCompatibilityConsultChapterSection(ctx, 'ch_you_pace');
    assertPrimaryLoopPreservesSourceSemantics(
      section,
      loopLines,
      'static-5x300',
      'per_item_excerpt',
    );
    const loopLine = loopLineFromSection(section);
    const segments = splitConsultLoopSegments(loopLine);
    for (let index = 0; index < 5; index += 1) {
      assert.ok(
        segments[index]!.includes(`S${index}_`),
        `static-5x300 sentinel missing at segment ${index}`,
      );
    }
  });

  it('punctuation-boundary excerpt shows ellipsis without dropping trailing loop segments', () => {
    const head = `${'条件'.repeat(40)}。${'観察'.repeat(40)}`;
    const loop = [head, 'TAIL_B_marker12345', 'TAIL_C_marker12345', 'TAIL_D_outcome1234'] as const;
    const snapshot = sixChapterSnapshotWithChapterLoop('R3', 'ch_you_pace', loop);
    const entry = CONSULT_QUESTION_CATALOG_V1.find(
      (e) => e.reply_question_id === 'relation.timing',
    )!;
    const ctx = buildCompatibilityConsultReportContext(snapshot, {
      focusChapterKeys: resolveCompatibilityConsultQuestionChapterFocus(entry),
    });
    const section = extractCompatibilityConsultChapterSection(ctx, 'ch_you_pace');
    assertPrimaryLoopPreservesSourceSemantics(
      section,
      loop,
      'punct-excerpt-4part',
      'per_item_excerpt',
    );
    const segments = splitConsultLoopSegments(loopLineFromSection(section));
    assert.equal(segments.length, 4);
    assert.ok(segments[3]!.includes('TAIL_D_outcome'));
    if (segments[0]!.length < head.length) {
      assert.match(segments[0]!, /…$/, 'punct-excerpt: head must mark truncation');
    }
  });

  it('currentContext triple survives long intro pressure within cap', () => {
    const snapshot = {
      ...buildSixChapterSnapshot('R1'),
      relationshipSummary: 'summary-'.padEnd(900, 's'),
      recurringLoop: 'loop-'.padEnd(900, 'l'),
    } as PaidCompatibilityReportSnapshot;
    const entry = CONSULT_QUESTION_CATALOG_V1.find(
      (e) => e.reply_question_id === 'relation.timing',
    )!;
    const ctx = buildCompatibilityConsultReportContext(snapshot, {
      focusChapterKeys: resolveCompatibilityConsultQuestionChapterFocus(entry),
    });
    assert.ok(ctx.length <= COMPATIBILITY_CONSULT_REPORT_CONTEXT_TOTAL_CAP);
    assert.match(ctx, /まだ返信はない/);
    assert.match(ctx, /読み解きの焦点: 片思いの距離/);
    assert.match(ctx, /いまの関係ループ: 近づきすぎて止まる/);
    for (const key of COMPATIBILITY_CONSULT_SIX_CHAPTER_KEYS) {
      assert.doesNotMatch(ctx, new RegExp(`\\[${key}\\]`));
    }
    assert.doesNotMatch(ctx, /第\d+章[^\n]*\[ch_/);
    assert.match(ctx, /第1章/);
    assert.match(ctx, /第6章/);
  });

  it('pair prompt anchors avoid Self 4-chapter roman labels for all eight Pair questions', () => {
    const snapshot = buildSixChapterSnapshot('R1');
    const ctx = buildCompatibilityConsultReportContext(snapshot);
    for (const questionId of COMPATIBILITY_CONSULT_PAIR_QUESTION_IDS) {
      const entry = CONSULT_QUESTION_CATALOG_V1.find((e) => e.reply_question_id === questionId);
      assert.ok(entry);
      const prompt = buildCompatibilityConsultPromptForCatalogEntry(
        ctx,
        `【テーマ】${entry!.themeLabelJa}\n【質問】${entry!.labelJa}`,
        entry!,
      );
      assert.doesNotMatch(prompt, /主章候補: Ⅰ|輪郭を見る|参照章: Ⅱ/);
      assert.doesNotMatch(prompt, /質問焦点:.*4章構成/);
      assert.match(prompt, /6章/);
      if (questionId.startsWith('relation.')) {
        assert.match(prompt, /返信・好意の前提は置かない/);
      }
      assert.doesNotMatch(prompt, /6章キー/);
      assert.match(prompt, /主章:/);
      const anchorStart = prompt.indexOf('【今回の追加読み解きアンカー');
      assert.ok(anchorStart >= 0);
      const anchorEnd = prompt.indexOf('【二人の相性レポート — 追加読み解きの根拠】', anchorStart);
      assert.ok(anchorEnd > anchorStart);
      const anchorBlock = prompt.slice(anchorStart, anchorEnd);
      assert.doesNotMatch(
        anchorBlock,
        /ch_(?:you_pace|other_pace|pair_gap|topic_deep|today_clue|about)/,
      );
    }
  });

  it('send route does not reuse Self consult wallet or core send RPC', () => {
    const send = read('app/api/compatibility/reports/[reportId]/consult/send/route.ts');
    assert.match(send, /commitCompatibilityConsultReply/);
    assert.doesNotMatch(send, /reply_ticket_wallets/);
    assert.doesNotMatch(send, /m55_consult_reply_commit/);
    assert.doesNotMatch(send, /\/api\/room\/core\/send/);
    assert.match(
      send,
      /sanitizeM55AiTextOutput\(raw,\s*\{[\s\S]*productLane:\s*'pair_included_reply'/,
    );
    assert.match(
      send,
      /applyM55ConsultReplyQualityPasses\(text,\s*\{[\s\S]*productLane:\s*'pair_included_reply'/,
    );
  });

  it('limits Pair consult themes to relation and report (not Self work/fatigue/tendency)', () => {
    assert.deepEqual([...COMPATIBILITY_CONSULT_REPLY_THEME_IDS], ['relation', 'report']);
  });

  it('pair consult prompt forbids partner mind-reading and future certainty', () => {
    assert.match(COMPATIBILITY_CONSULT_GROUNDING_JA, /本音/);
    assert.match(COMPATIBILITY_CONSULT_GROUNDING_JA, /未来/);
    assert.match(COMPATIBILITY_CONSULT_GROUNDING_JA, /断定しない/);
    assert.match(COMPATIBILITY_CONSULT_GROUNDING_JA, /返信した/);
  });

  it('pair included reply save/display pipeline replaces internal keys and applies pair-only quality on pair lane', () => {
    const polluted =
      '返信がまだない距離で、ch_pair_gap のループ語が続きます。' +
      'お互いを理解し合うことが大切です。関係性が良くなるでしょう。' +
      '二人のレポートから見ると SCENE_ch_pair_gap が重なる場面です。'.repeat(4);
    const safety = sanitizeM55AiTextOutput(polluted, {
      surface: 'consult',
      locale: 'ja-JP',
      productLane: 'pair_included_reply',
    });
    assert.equal(safety.action, 'allow');
    const quality = applyM55ConsultReplyQualityPasses(safety.safeText, {
      productLane: 'pair_included_reply',
    });
    const display = normalizeConsultReplyDisplayText(quality.text, {
      productLane: 'pair_included_reply',
    });
    assert.doesNotMatch(display, /\bch_(?:you_pace|other_pace|pair_gap|topic_deep|today_clue|about)\b/);
    assert.equal(display.includes('お互いを理解し合うことが大切です'), false);
    assert.ok(display.includes('2人の距離に出やすいズレ') || display.includes('SCENE_'));
  });

  it('pair wizard stored labels match send compose and history parser for all eight questions', () => {
    for (const questionId of COMPATIBILITY_CONSULT_PAIR_QUESTION_IDS) {
      const entry = CONSULT_QUESTION_CATALOG_V1.find((e) => e.reply_question_id === questionId);
      assert.ok(entry, questionId);
      const themeId = entry!.reply_theme_id;
      assert.ok(
        (COMPATIBILITY_CONSULT_REPLY_THEME_IDS as readonly string[]).includes(themeId),
        themeId,
      );
      const labels = pairIncludedReplyStoredSelectionLabels({
        replyThemeId: themeId as (typeof COMPATIBILITY_CONSULT_REPLY_THEME_IDS)[number],
        replyQuestionId: questionId,
      });
      assert.ok(labels, questionId);
      const request = validateConsultSendRequest({
        reply_theme_id: themeId,
        reply_question_id: questionId,
      });
      assert.equal(request.ok, true, questionId);
      if (!request.ok) continue;
      assert.equal(labels!.composedUserMessage, request.composedUserMessage, questionId);
      assert.equal(
        labels!.composedUserMessage,
        composeReplyUserMessage(labels!.themeLabel, labels!.questionLabel),
        questionId,
      );
      const parsed = parseConsultUserMessage(labels!.composedUserMessage);
      assert.equal(parsed.theme, labels!.themeLabel, questionId);
      assert.equal(parsed.question, labels!.questionLabel, questionId);
      assert.equal(
        pairIncludedReplyThemeLabelJa(
          themeId as (typeof COMPATIBILITY_CONSULT_REPLY_THEME_IDS)[number],
        ),
        labels!.themeLabel,
        questionId,
      );
      assert.equal(entry!.labelJa, labels!.questionLabel, questionId);
    }
  });

  it('pair wizard shows canonical theme label before a focus is selected', () => {
    for (const themeId of COMPATIBILITY_CONSULT_REPLY_THEME_IDS) {
      const themeLabel = pairIncludedReplyThemeLabelJa(themeId);
      assert.ok(themeLabel.length > 0, themeId);
      const questions = CONSULT_QUESTION_CATALOG_V1.filter((e) => e.reply_theme_id === themeId);
      assert.ok(questions.length >= 4, themeId);
      for (const entry of questions) {
        assert.equal(entry.themeLabelJa, themeLabel, entry.reply_question_id);
      }
    }
    const ui = read('components/compatibility/CompatibilityIncludedReplyConsult.tsx');
    assert.match(ui, /pairIncludedReplyThemeLabelJa\(activeThemeId\)/);
    assert.match(ui, /pairIncludedReplyThemeLabelJa\(id\)/);
    assert.match(ui, /const label = entry\.labelJa/);
    assert.doesNotMatch(ui, /wizardQuestionLabelJa/);
    assert.match(ui, /pair-included-reply-step2-theme-memory/);
    const step2 = ui.slice(
      ui.indexOf('pair-included-reply-wizard-step-2'),
      ui.indexOf('pair-included-reply-wizard-confirm'),
    );
    assert.match(step2, /selectedThemeLabel/);
    assert.doesNotMatch(step2, /selectedThemeLabel && selectedQuestionLabel/);
  });

  it('representative synthetic pair replies ground focus and report tokens (live LLM quality: NOT VERIFIED)', () => {
    const cases = [
      { relationStatusId: 'R1' as const, questionId: 'relation.distance' as const },
      { relationStatusId: 'R3' as const, questionId: 'report.next_step' as const },
    ];
    for (const testCase of cases) {
      const paid = buildPaidCompatibilityReportV1({
        pairAxisId: 'A2',
        paidTopicId: 'T2',
        relationStatusId: testCase.relationStatusId,
        temperatureId: 'E2',
        personAUsesFirstPerspective: true,
      });
      const entry = CONSULT_QUESTION_CATALOG_V1.find(
        (e) => e.reply_question_id === testCase.questionId,
      );
      assert.ok(entry);
      const focus = resolveCompatibilityConsultQuestionChapterFocus(entry!);
      const primary = paid.chapters.find((chapter) => chapter.key === focus[0]);
      const secondary = paid.chapters.find((chapter) => chapter.key === focus[1]);
      assert.ok(primary && secondary);
      const filler = `${primary.scene}と${secondary.scene}と${primary.usablePhrase}`;
      const paragraphs = [
        `${entry!.labelJa}の場面では、${primary.scene}がいまの論点です。あなた側は${primary.personAPerspective}、お相手側は${secondary.personBPerspective}が出やすいです。`,
        `二人のレポートから見ると、${primary.relationshipLoop?.[0] ?? primary.scene}と${secondary.scene}が連なって見えます。`,
        `少し違う見方では、距離だけを急に詰めず、${primary.usablePhrase}を短く整えてから送る余白もあります。`,
        `整理の補助として、${primary.resetSteps?.[0] ?? primary.smallExperiment}を手がかりに、言葉と距離を分けて書き留められます。`,
        `今日やることは1つだけです。${primary.smallExperiment ?? primary.usablePhrase}を試し、反応ではなく自分のペースだけをメモに残してください。`,
      ];
      while (paragraphs.join('\n\n').length < 1000) {
        paragraphs[1] += ` ${filler}`;
        paragraphs[3] += ` ${filler}`;
      }
      const synthetic = paragraphs.join('\n\n');
      assert.ok(
        synthetic.length >= 1000 && synthetic.length <= 2400,
        `synthetic length ${synthetic.length}`,
      );
      assert.deepEqual(validateConsultReplyCompleteness(synthetic), { ok: true });
      const quality = applyM55ConsultReplyQualityPasses(synthetic, {
        productLane: 'pair_included_reply',
      });
      const display = normalizeConsultReplyDisplayText(quality.text, {
        productLane: 'pair_included_reply',
      });
      const bodies = mapConsultReplyBodyForDisplay(normalizeConsultReplyParagraphs(display));
      assert.ok(
        bodies.scene.includes(entry!.labelJa) || bodies.scene.includes(primary.scene),
        testCase.questionId,
      );
      assert.ok(
        bodies.report.includes(primary.scene) || bodies.report.includes(secondary.scene),
        testCase.questionId,
      );
      assert.ok(display.includes('あなた側') && display.includes('お相手側'), testCase.questionId);
      assert.ok(bodies.today.includes('今日やることは1つだけです。'), testCase.questionId);
    }
  });

  it('representative R1/R3 focus-primary consult context surfaces both perspectives (deterministic)', () => {
    const cases = [
      { relationStatusId: 'R1' as const, questionId: 'relation.distance' as const },
      { relationStatusId: 'R3' as const, questionId: 'report.next_step' as const },
    ];
    for (const testCase of cases) {
      const paid = buildPaidCompatibilityReportV1({
        pairAxisId: 'A2',
        paidTopicId: 'T2',
        relationStatusId: testCase.relationStatusId,
        temperatureId: 'E2',
        personAUsesFirstPerspective: true,
      });
      const entry = CONSULT_QUESTION_CATALOG_V1.find(
        (e) => e.reply_question_id === testCase.questionId,
      );
      assert.ok(entry);
      const focus = resolveCompatibilityConsultQuestionChapterFocus(entry!);
      const primaryKey = focus[0]!;
      const secondaryKey = focus[1];
      const primary = paid.chapters.find((chapter) => chapter.key === primaryKey);
      assert.ok(primary);
      const ctx = buildCompatibilityConsultReportContext(paid, { focusChapterKeys: focus });
      const primarySection = extractCompatibilityConsultChapterSection(ctx, primaryKey);
      assert.match(
        primarySection,
        new RegExp(
          `視点A: ${primary.personAPerspective.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 24)}`,
        ),
        testCase.questionId,
      );
      assert.match(
        primarySection,
        new RegExp(
          `視点B: ${primary.personBPerspective.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 24)}`,
        ),
        testCase.questionId,
      );
      if (secondaryKey) {
        const secondary = paid.chapters.find((chapter) => chapter.key === secondaryKey);
        assert.ok(secondary);
        const secondarySection = extractCompatibilityConsultChapterSection(ctx, secondaryKey);
        assert.match(
          secondarySection,
          /視点A:/,
          `${testCase.questionId} secondary A`,
        );
        assert.match(
          secondarySection,
          /視点B:/,
          `${testCase.questionId} secondary B`,
        );
      }
    }
  });

  it('pair consult prompt requires five-paragraph minimum depth for six-chapter grounding', () => {
    const snapshot = buildSixChapterSnapshot('R3');
    const ctx = buildCompatibilityConsultReportContext(snapshot);
    const entry = CONSULT_QUESTION_CATALOG_V1.find((e) => e.reply_question_id === 'relation.distance');
    assert.ok(entry);
    const prompt = buildCompatibilityConsultPromptForCatalogEntry(
      ctx,
      `【テーマ】${entry!.themeLabelJa}\n【質問】${entry!.labelJa}`,
      entry!,
    );
    assert.match(prompt, /Pair・出力構成（6章レポート根拠・5段落）/);
    assert.match(prompt, /1000日本語文字以上/);
    assert.match(prompt, /今日やることは1つだけです/);
    assert.match(prompt, /二人の相性レポートから見ると/);
    assert.match(prompt, /見出しのA\/Bだけで本人側・相手側を入れ替えない/);
    assert.match(prompt, /本文の主体語に沿って自然に言い換える/);
  });

  it('keeps secondary reset and primary reflection while adding A/B grounding', () => {
    const paid = buildPaidCompatibilityReportV1({
      pairAxisId: 'A2',
      paidTopicId: 'T2',
      relationStatusId: 'R1',
      temperatureId: 'E2',
      personAUsesFirstPerspective: true,
    });
    const entry = CONSULT_QUESTION_CATALOG_V1.find(
      (e) => e.reply_question_id === 'relation.distance',
    );
    assert.ok(entry);
    const focus = resolveCompatibilityConsultQuestionChapterFocus(entry!);
    const ctx = buildCompatibilityConsultReportContext(paid, { focusChapterKeys: focus });
    const primary = extractCompatibilityConsultChapterSection(ctx, focus[0]!);
    const secondary = extractCompatibilityConsultChapterSection(ctx, focus[1]!);
    assert.match(primary, /小さな試し:/);
    assert.match(primary, /振り返り:/);
    assert.match(primary, /ループ:/);
    assert.match(primary, /視点A:/);
    assert.match(primary, /視点B:/);
    assert.match(secondary, /戻し方:/);
    assert.match(secondary, /ループ:/);
  });

  it('does not invert actor wording when personAUsesFirstPerspective is false', () => {
    const buyerFirstMotion = /次の連絡のタイミングを先に決めようとすることがあります/;
    const buyerSecondMotion = /返す前に、言葉を整える時間を取りたいことがあります/;
    const entry = CONSULT_QUESTION_CATALOG_V1.find(
      (e) => e.reply_question_id === 'relation.words',
    );
    assert.ok(entry);
    const focus = resolveCompatibilityConsultQuestionChapterFocus(entry!);

    for (const personAUsesFirstPerspective of [true, false] as const) {
      const paid = buildPaidCompatibilityReportV1({
        pairAxisId: 'A2',
        paidTopicId: 'T2',
        relationStatusId: 'R2',
        temperatureId: 'E2',
        personAUsesFirstPerspective,
      });
      assert.equal(paid.generationContract?.perspectiveLayout, 'product_ab_v1');
      const chapter = paid.chapters.find((c) => c.key === focus[0]);
      assert.ok(chapter);
      assert.match(chapter!.personAPerspective, /あなた/);
      assert.doesNotMatch(chapter!.personAPerspective, /^相手/);
      assert.doesNotMatch(chapter!.personAPerspective, /相手は、/);
      assert.match(chapter!.personBPerspective, /相手/);
      assert.doesNotMatch(chapter!.personBPerspective, /あなたは、/);
      if (personAUsesFirstPerspective) {
        assert.match(chapter!.personAPerspective, buyerFirstMotion);
        assert.doesNotMatch(chapter!.personAPerspective, buyerSecondMotion);
        assert.match(chapter!.personBPerspective, buyerSecondMotion);
        assert.doesNotMatch(chapter!.personBPerspective, buyerFirstMotion);
      } else {
        assert.match(chapter!.personAPerspective, buyerSecondMotion);
        assert.doesNotMatch(chapter!.personAPerspective, buyerFirstMotion);
        assert.match(chapter!.personBPerspective, buyerFirstMotion);
        assert.doesNotMatch(chapter!.personBPerspective, buyerSecondMotion);
      }
      const ctx = buildCompatibilityConsultReportContext(paid, { focusChapterKeys: focus });
      const section = extractCompatibilityConsultChapterSection(ctx, focus[0]!);
      const perspectiveA = section.split('\n').find((line) => line.startsWith('視点A:')) ?? '';
      const perspectiveB = section.split('\n').find((line) => line.startsWith('視点B:')) ?? '';
      assert.match(perspectiveA, /視点A: .*あなた/);
      assert.doesNotMatch(perspectiveA, /視点A: .*相手/);
      assert.match(perspectiveB, /視点B: .*相手/);
      assert.doesNotMatch(perspectiveB, /視点B: .*あなた/);
      const prompt = buildCompatibilityConsultPromptForCatalogEntry(
        ctx,
        `【テーマ】${entry!.themeLabelJa}\n【質問】${entry!.labelJa}`,
        entry!,
      );
      assert.doesNotMatch(prompt, /視点A（あなた側）/);
      assert.match(prompt, /見出しのA\/Bだけで本人側・相手側を決めつけない/);
    }
  });

  it('keeps stored legacy snapshot actor wording through consult context', () => {
    const manifest = JSON.parse(
      readFileSync(
        join(ROOT, 'lib/m55/compatibility/fixtures/baseLegacyPaidSnapshots.feeffe33.v1.json'),
        'utf8',
      ),
    ) as {
      snapshots: Record<string, PaidCompatibilityReportSnapshot>;
    };
    const legacy = manifest.snapshots.R2_false;
    assert.ok(legacy);
    assert.equal(
      (legacy as PaidCompatibilityReportSnapshot & { generationContract?: unknown }).generationContract,
      undefined,
    );
    const chapter = legacy.chapters.find((item) => item.key === 'ch_you_pace');
    assert.ok(chapter);
    assert.match(chapter!.personAPerspective, /相手/);
    assert.match(chapter!.personBPerspective, /あなた/);
    const ctx = buildCompatibilityConsultReportContext(legacy, {
      focusChapterKeys: ['ch_you_pace', 'ch_pair_gap'],
    });
    const section = extractCompatibilityConsultChapterSection(ctx, 'ch_you_pace');
    const perspectiveA = section.split('\n').find((line) => line.startsWith('視点A:')) ?? '';
    const perspectiveB = section.split('\n').find((line) => line.startsWith('視点B:')) ?? '';
    assert.match(perspectiveA, /視点A: .*相手/);
    assert.match(perspectiveB, /視点B: .*あなた/);
    assert.doesNotMatch(perspectiveA, /あなたは、/);
    assert.doesNotMatch(perspectiveB, /相手は、/);
  });

  it('omits missing perspective fields without emitting undefined or null', () => {
    const paid = buildPaidCompatibilityReportV1({
      pairAxisId: 'A2',
      paidTopicId: 'T2',
      relationStatusId: 'R3',
      temperatureId: 'E2',
      personAUsesFirstPerspective: true,
    });
    const chapters = paid.chapters.map((chapter, index) =>
      index === 0
        ? {
            ...chapter,
            personAPerspective: undefined as unknown as string,
            personBPerspective: undefined as unknown as string,
          }
        : chapter,
    );
    const snapshot = { ...paid, chapters } as typeof paid;
    const ctx = buildCompatibilityConsultReportContext(snapshot, {
      focusChapterKeys: ['ch_you_pace', 'ch_today_clue'],
    });
    assert.doesNotMatch(ctx, /\bundefined\b/);
    assert.doesNotMatch(ctx, /\bnull\b/);
    const section = extractCompatibilityConsultChapterSection(ctx, 'ch_you_pace');
    assert.doesNotMatch(section, /視点A:/);
    assert.doesNotMatch(section, /視点B:/);
    assert.match(section, /ループ:/);
    assert.match(section, /小さな試し:/);
  });

  it('long primary boundary keeps reflection and action fields under the 2200 cap', () => {
    const paid = buildPaidCompatibilityReportV1({
      pairAxisId: 'A2',
      paidTopicId: 'T2',
      relationStatusId: 'R3',
      temperatureId: 'E2',
      personAUsesFirstPerspective: true,
    });
    const entry = CONSULT_QUESTION_CATALOG_V1.find(
      (e) => e.reply_question_id === 'relation.timing',
    );
    assert.ok(entry);
    const focus = resolveCompatibilityConsultQuestionChapterFocus(entry!);
    const chapters = paid.chapters.map((chapter) =>
      chapter.key === focus[0]
        ? {
            ...chapter,
            scene: `${chapter.scene}${'場面長文'.repeat(40)}`,
            personAPerspective: `${chapter.personAPerspective}${'視点長文A'.repeat(40)}`,
            personBPerspective: `${chapter.personBPerspective}${'視点長文B'.repeat(40)}`,
            smallExperiment: `${chapter.smallExperiment}${'試し長文'.repeat(40)}`,
            usablePhrase: `${chapter.usablePhrase}${'言い回し長文'.repeat(20)}`,
            reflectionQuestion: `${chapter.reflectionQuestion}${'振り返り長文'.repeat(20)}`,
          }
        : chapter,
    );
    const snapshot = {
      ...paid,
      relationshipSummary: '要約'.repeat(400),
      recurringLoop: '連鎖'.repeat(400),
      chapters,
    } as typeof paid;
    const ctx = buildCompatibilityConsultReportContext(snapshot, { focusChapterKeys: focus });
    assert.ok(ctx.length <= COMPATIBILITY_CONSULT_REPORT_CONTEXT_TOTAL_CAP);
    const section = extractCompatibilityConsultChapterSection(ctx, focus[0]!);
    assert.match(section, /小さな試し:/);
    assert.match(section, /使える言い回し:/);
    assert.match(section, /戻し方:/);
    assert.match(section, /振り返り:/);
    assert.match(section, /ループ:/);
    assert.match(section, /視点A:/);
    assert.match(section, /視点B:/);
  });

  it('included reply consult uses a three-step wizard and posts only from confirm', () => {
    const ui = read('components/compatibility/CompatibilityIncludedReplyConsult.tsx');
    assert.match(ui, /pair-included-reply-wizard-step-1/);
    assert.match(ui, /pair-included-reply-wizard-confirm/);
    assert.match(ui, /pair-included-reply-wizard-submit/);
    assert.match(ui, /pair-included-reply-assistant-body/);
    assert.match(ui, /pair-included-reply-selection-echo/);
    assert.match(ui, /pair-included-reply-user-selection/);
    assert.match(ui, /pairIncludedReplyStoredSelectionLabels/);
    assert.match(ui, /productLane: 'pair_included_reply'/);
    assert.match(ui, /mapConsultReplyBodyForDisplay/);
    assert.doesNotMatch(ui, /THEME_LABELS/);
  });

  it('pair wizard choice cards reuse ConsultRoom choiceCardBody without Self catalog copy', () => {
    const ui = read('components/compatibility/CompatibilityIncludedReplyConsult.tsx');
    const choiceCardSection = ui.slice(
      ui.indexOf('pair-included-reply-wizard-step-1'),
      ui.indexOf('pair-included-reply-wizard-confirm'),
    );
    assert.match(choiceCardSection, /choiceCardBody/);
    assert.match(choiceCardSection, /wizTypoCardTitle/);
    assert.match(choiceCardSection, /wizTypoCardCaption/);
    assert.match(choiceCardSection, /aria-pressed=\{selected\}/);
    assert.doesNotMatch(choiceCardSection, /role="listitem"/);
    assert.doesNotMatch(ui, /WIZARD_ENTRY_CARD_DISPLAY/);
    assert.doesNotMatch(choiceCardSection, /promptFocusAnchor/);
    assert.doesNotMatch(ui, /仕事が詰まっている/);
    assert.doesNotMatch(ui, /人との距離で疲れる/);
    assert.doesNotMatch(ui, /プレミアムレポートを使いこなしたい/);
    assert.doesNotMatch(ui, /無理が出る前に区切りを置きたい/);
    assert.match(ui, /PAIR_WIZARD_THEME_CARDS/);
    assert.match(ui, /PAIR_WIZARD_FOCUS_CARD_DESCRIPTION/);
    for (const questionId of COMPATIBILITY_CONSULT_PAIR_QUESTION_IDS) {
      assert.match(ui, new RegExp(`'${questionId.replace('.', '\\.')}'`));
    }
    assert.match(ui, /data-testid="pair-included-reply-wizard-submit"/);
    assert.doesNotMatch(
      ui.slice(0, ui.indexOf('data-testid="pair-included-reply-wizard-submit"')),
      /consult\/send/,
    );
  });

  it('pair wizard choice grids use group semantics and lock confirm back when intent is pending', () => {
    const ui = read('components/compatibility/CompatibilityIncludedReplyConsult.tsx');
    assert.doesNotMatch(ui, /choiceGrid[^>]*role="list"/);
    assert.match(ui, /role="group"/);
    assert.match(ui, /aria-label="追加読み解きのテーマを選ぶ"/);
    assert.match(ui, /aria-label="読み解きたい焦点を選ぶ"/);
    const confirmSection = ui.slice(ui.indexOf('pair-included-reply-wizard-confirm'));
    assert.match(confirmSection, /disabled=\{sending \|\| pendingIntent !== null\}/);
    assert.match(ui, /'relation\.timing':[\s\S]*あなた側の反応とペース/);
    assert.match(ui, /'relation\.timing':[\s\S]*今日見る一つの手がかり/);
    assert.match(ui, /'relation\.recovery':[\s\S]*今日見る一つの手がかり/);
    assert.match(ui, /'relation\.recovery':[\s\S]*2人の距離に出やすいズレ/);
    assert.doesNotMatch(ui, /タイミングの章/);
    assert.doesNotMatch(ui, /戻し方と今日の手がかりの章/);
  });

  it('send route logs repair diagnostics on completeness failure without secrets', () => {
    const send = read('app/api/compatibility/reports/[reportId]/consult/send/route.ts');
    assert.match(send, /retryAttempted: finalized.retryAttempted/);
    assert.match(send, /repairSucceeded: finalized.repairSucceeded/);
    assert.match(send, /below_minimum_length|completeness failed/);
  });

  it('purchase confirmation lists six chapters plus one included additional reading', () => {
    const purchase = read('components/compatibility/CompatibilityPurchaseExperience.tsx');
    assert.match(purchase, /6章.*追加読み解き1件/);
    assert.match(purchase, /¥1,480（税込）/);
    assert.match(purchase, /マイページから保存・読み返し/);
  });

  it('owned report page wires included reply consult with report id (#251 boundary)', () => {
    const page = read('app/synastry/report/[reportId]/page.tsx');
    const reader = read('components/compatibility/PaidCompatibilityReportReader.tsx');
    const consult = read('components/compatibility/CompatibilityIncludedReplyConsult.tsx');
    assert.match(page, /ownedReportId=\{report\.id\}/);
    assert.match(reader, /CompatibilityIncludedReplyConsult/);
    assert.match(reader, /ownedReportId/);
    assert.doesNotMatch(consult, /reply_ticket_wallets/);
    assert.doesNotMatch(consult, /\/api\/room\/core/);
  });
});

const UI_REPORT_ID = 'cr_ui_owned_report_0001';
const IN_PROGRESS_API_ERROR = 'Send already in progress. Reload and try again.';

type FakeFetchCall = { url: string; init?: RequestInit };
type FakeFetchStep = (call: FakeFetchCall) => Response | Promise<Response>;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function networkFailure(): never {
  throw new TypeError('fetch failed');
}

function scriptedFetch(steps: FakeFetchStep[]) {
  const calls: FakeFetchCall[] = [];
  const queue = [...steps];
  const fetchImpl = async (url: string, init?: RequestInit): Promise<Response> => {
    const call = { url, init };
    calls.push(call);
    const step = queue.shift();
    if (!step) throw new Error(`unexpected fetch #${calls.length}: ${url}`);
    return step(call);
  };
  return { calls, fetchImpl, remaining: () => queue.length };
}

function writableRoom() {
  return {
    reportId: UI_REPORT_ID,
    creditsRemaining: 1,
    creditsTotal: 1,
    state: 'writable',
    messages: [],
  };
}

function usedRoom(assistantContent = 'SAVED_READING_BODY') {
  return {
    reportId: UI_REPORT_ID,
    creditsRemaining: 0,
    creditsTotal: 1,
    state: 'read_only',
    messages: [
      { id: 'm_user', role: 'user', content: '関係の整理', createdAt: '2026-11-05T00:00:00Z' },
      { id: 'm_asst', role: 'assistant', content: assistantContent, createdAt: '2026-11-05T00:00:01Z' },
    ],
  };
}

function postCalls(calls: FakeFetchCall[]): FakeFetchCall[] {
  return calls.filter((call) => call.init?.method === 'POST');
}

function idempotencyKeyOf(call: FakeFetchCall): string {
  return new Headers(call.init?.headers).get('X-Idempotency-Key') ?? '';
}

function keySource(prefix = 'ui-key') {
  let count = 0;
  return {
    next: () => {
      count += 1;
      return `${prefix}-${String(count).padStart(4, '0')}`;
    },
    count: () => count,
  };
}

async function loadConsultUi() {
  return import('../../../components/compatibility/CompatibilityIncludedReplyConsult');
}

describe('Pair included reply consult UI send session (P1-1 / P1-2)', () => {
  it('question send body matches the API contract without optional_context', async () => {
    const ui = await loadConsultUi();
    const keys = keySource();
    const fake = scriptedFetch([
      () => jsonResponse(200, { ok: true, mode: 'commit', assistantContent: 'SAVED_READING_BODY' }),
      () => jsonResponse(200, usedRoom()),
    ]);
    const session = ui.createIncludedReplySendSession({
      reportId: UI_REPORT_ID,
      fetchImpl: fake.fetchImpl,
      createIdempotencyKey: keys.next,
    });

    const result = await session.send({ replyThemeId: 'relation', replyQuestionId: 'relation.words' });
    assert.equal(result.kind, 'committed');

    const [post] = postCalls(fake.calls);
    assert.ok(post);
    assert.equal(post.url, `/api/compatibility/reports/${UI_REPORT_ID}/consult/send`);
    const body = JSON.parse(String(post.init?.body)) as Record<string, unknown>;
    assert.deepEqual(body, { reply_theme_id: 'relation', reply_question_id: 'relation.words' });
    assert.equal('optional_context' in body, false);
    const validation = validateConsultSendRequest(body);
    assert.equal(validation.ok, true);
    const key = idempotencyKeyOf(post);
    assert.ok(key.length >= 8 && key.length <= 128);
    assert.equal(fake.calls[1]?.url, `/api/compatibility/reports/${UI_REPORT_ID}/consult`);

    const source = read('components/compatibility/CompatibilityIncludedReplyConsult.tsx');
    assert.doesNotMatch(source, /optional_context|<textarea|テーマだけでも/);
  });

  it('keeps two Pair themes and eight questions, each accepted by the send validator', async () => {
    const ui = await loadConsultUi();
    assert.deepEqual(Object.keys(ui.INCLUDED_REPLY_QUESTION_OPTIONS), ['relation', 'report']);
    const ids = Object.values(ui.INCLUDED_REPLY_QUESTION_OPTIONS).flatMap((entries) =>
      entries.map((entry) => entry.reply_question_id),
    );
    assert.equal(ui.INCLUDED_REPLY_QUESTION_OPTIONS.relation.length, 4);
    assert.equal(ui.INCLUDED_REPLY_QUESTION_OPTIONS.report.length, 4);
    assert.deepEqual([...ids].sort(), [...COMPATIBILITY_CONSULT_PAIR_QUESTION_IDS].sort());
    for (const [themeId, entries] of Object.entries(ui.INCLUDED_REPLY_QUESTION_OPTIONS)) {
      for (const entry of entries) {
        const body = ui.buildIncludedReplySendBody({
          replyThemeId: themeId as 'relation' | 'report',
          replyQuestionId: entry.reply_question_id,
        });
        assert.equal(validateConsultSendRequest(body).ok, true, entry.reply_question_id);
      }
    }
    assert.equal(
      ui.isIncludedReplySelection({ replyThemeId: 'relation', replyQuestionId: 'report.next_step' }),
      false,
    );
  });

  it('network failure keeps the same key for the same intent and locks other intents', async () => {
    const ui = await loadConsultUi();
    const keys = keySource();
    const fake = scriptedFetch([
      () => networkFailure(),
      () => jsonResponse(200, writableRoom()),
      () => networkFailure(),
      () => jsonResponse(200, writableRoom()),
    ]);
    const session = ui.createIncludedReplySendSession({
      reportId: UI_REPORT_ID,
      fetchImpl: fake.fetchImpl,
      createIdempotencyKey: keys.next,
    });
    const selection = { replyThemeId: 'report', replyQuestionId: 'report.next_step' } as const;

    const first = await session.send(selection);
    assert.equal(first.kind, 'unresolved');
    assert.ok(first.kind === 'unresolved' && first.room?.creditsRemaining === 1);
    const pendingKey = session.pendingIntent?.idempotencyKey;
    assert.ok(pendingKey);

    const locked = await session.send({ replyThemeId: 'relation', replyQuestionId: 'relation.distance' });
    assert.deepEqual(locked, { kind: 'ignored', reason: 'intent_locked' });

    const second = await session.send(selection);
    assert.equal(second.kind, 'unresolved');
    const posts = postCalls(fake.calls);
    assert.equal(posts.length, 2);
    assert.equal(idempotencyKeyOf(posts[0]!), pendingKey);
    assert.equal(idempotencyKeyOf(posts[1]!), pendingKey);
    assert.equal(keys.count(), 1);
    assert.equal(fake.remaining(), 0);
  });

  it('after a lost response, GET shows the saved reading and settles the used state', async () => {
    const ui = await loadConsultUi();
    const keys = keySource();
    const fake = scriptedFetch([
      () => networkFailure(),
      () => jsonResponse(200, usedRoom('RECOVERED_READING')),
    ]);
    const session = ui.createIncludedReplySendSession({
      reportId: UI_REPORT_ID,
      fetchImpl: fake.fetchImpl,
      createIdempotencyKey: keys.next,
    });

    const result = await session.send({ replyThemeId: 'relation', replyQuestionId: 'relation.timing' });
    assert.equal(result.kind, 'committed');
    assert.ok(result.kind === 'committed');
    assert.equal(result.room.creditsRemaining, 0);
    assert.equal(ui.isIncludedReplyRoomUsed(result.room), true);
    assert.ok(result.room.messages.some((m) => m.role === 'assistant' && m.content === 'RECOVERED_READING'));
    assert.equal(session.pendingIntent, null);
  });

  it('409 in progress is not success; the key is kept and a same-key resend replays', async () => {
    const ui = await loadConsultUi();
    const keys = keySource();
    const fake = scriptedFetch([
      () => jsonResponse(409, { error: IN_PROGRESS_API_ERROR }),
      () => jsonResponse(200, writableRoom()),
      () =>
        jsonResponse(200, {
          ok: true,
          mode: 'replay',
          consumptionApplied: false,
          assistantContent: 'SAVED_READING_BODY',
        }),
      () => jsonResponse(200, usedRoom()),
    ]);
    const session = ui.createIncludedReplySendSession({
      reportId: UI_REPORT_ID,
      fetchImpl: fake.fetchImpl,
      createIdempotencyKey: keys.next,
    });
    const selection = { replyThemeId: 'relation', replyQuestionId: 'relation.recovery' } as const;

    const first = await session.send(selection);
    assert.equal(first.kind, 'unresolved');
    assert.ok(first.kind === 'unresolved');
    assert.match(first.message, /処理しています/);
    assert.equal(first.room?.creditsRemaining, 1);
    const pendingKey = session.pendingIntent?.idempotencyKey;
    assert.ok(pendingKey);

    const second = await session.send(selection);
    assert.equal(second.kind, 'committed');
    const posts = postCalls(fake.calls);
    assert.equal(idempotencyKeyOf(posts[1]!), pendingKey);
    assert.equal(keys.count(), 1);
    assert.equal(session.pendingIntent, null);
  });

  it('fails closed on missing body, GET failure and inconsistent state', async () => {
    const ui = await loadConsultUi();
    const parse = ui.parseIncludedReplyRoom;
    assert.equal(parse({ ...usedRoom(), messages: usedRoom().messages.slice(0, 1) }, UI_REPORT_ID), null);
    assert.equal(parse(usedRoom('   '), UI_REPORT_ID), null);
    assert.equal(parse({ ...writableRoom(), creditsRemaining: 2 }, UI_REPORT_ID), null);
    assert.equal(parse({ ...writableRoom(), state: 'unknown' }, UI_REPORT_ID), null);
    assert.equal(parse({ ...writableRoom(), messages: usedRoom().messages }, UI_REPORT_ID), null);
    assert.equal(parse(writableRoom(), 'cr_other_report_0001'), null);
    assert.ok(parse(writableRoom(), UI_REPORT_ID));
    assert.ok(parse(usedRoom(), UI_REPORT_ID));

    const cases: Array<{ label: string; get: FakeFetchStep }> = [
      {
        label: 'used without assistant body',
        get: () => jsonResponse(200, { ...usedRoom(), messages: usedRoom().messages.slice(0, 1) }),
      },
      { label: 'GET 503', get: () => jsonResponse(503, { error: 'unavailable' }) },
      { label: 'GET network failure', get: () => networkFailure() },
      { label: 'POST 200 but room still writable', get: () => jsonResponse(200, writableRoom()) },
    ];
    for (const testCase of cases) {
      const keys = keySource();
      const fake = scriptedFetch([
        () => jsonResponse(200, { ok: true, mode: 'commit', assistantContent: 'BODY' }),
        testCase.get,
      ]);
      const session = ui.createIncludedReplySendSession({
        reportId: UI_REPORT_ID,
        fetchImpl: fake.fetchImpl,
        createIdempotencyKey: keys.next,
      });
      const result = await session.send({ replyThemeId: 'report', replyQuestionId: 'report.how_to_use' });
      assert.equal(result.kind, 'unresolved', testCase.label);
      assert.ok(session.pendingIntent, `${testCase.label}: key must be kept`);
      if (testCase.label !== 'POST 200 but room still writable') {
        assert.ok(result.kind === 'unresolved' && result.room === null, `${testCase.label}: no fabricated room`);
      }
    }
  });

  it('a definitive 4xx rejection releases the intent so a new question gets a new key', async () => {
    const ui = await loadConsultUi();
    const keys = keySource();
    const fake = scriptedFetch([
      () => jsonResponse(422, { error: 'blocked', safeMessage: 'この内容は扱えません。' }),
      () => jsonResponse(200, writableRoom()),
      () => jsonResponse(200, { ok: true, mode: 'commit', assistantContent: 'BODY' }),
      () => jsonResponse(200, usedRoom()),
    ]);
    const session = ui.createIncludedReplySendSession({
      reportId: UI_REPORT_ID,
      fetchImpl: fake.fetchImpl,
      createIdempotencyKey: keys.next,
    });

    const first = await session.send({ replyThemeId: 'relation', replyQuestionId: 'relation.words' });
    assert.equal(first.kind, 'rejected');
    assert.ok(first.kind === 'rejected');
    assert.equal(first.message, 'この内容は扱えません。');
    assert.equal(first.room?.creditsRemaining, 1);
    assert.equal(session.pendingIntent, null);

    const second = await session.send({ replyThemeId: 'report', replyQuestionId: 'report.chapter_pick' });
    assert.equal(second.kind, 'committed');
    const posts = postCalls(fake.calls);
    assert.notEqual(idempotencyKeyOf(posts[0]!), idempotencyKeyOf(posts[1]!));
    assert.equal(keys.count(), 2);
  });

  it('a second send while one is in flight is ignored and never posts', async () => {
    const ui = await loadConsultUi();
    const keys = keySource();
    let releasePost: (response: Response) => void = () => {};
    const fake = scriptedFetch([
      () => new Promise<Response>((resolve) => {
        releasePost = resolve;
      }),
      () => jsonResponse(200, usedRoom()),
    ]);
    const session = ui.createIncludedReplySendSession({
      reportId: UI_REPORT_ID,
      fetchImpl: fake.fetchImpl,
      createIdempotencyKey: keys.next,
    });
    const selection = { replyThemeId: 'relation', replyQuestionId: 'relation.distance' } as const;

    const firstPromise = session.send(selection);
    assert.equal(session.inFlight, true);
    const duplicate = await session.send(selection);
    assert.deepEqual(duplicate, { kind: 'ignored', reason: 'in_flight' });
    releasePost(jsonResponse(200, { ok: true, mode: 'commit', assistantContent: 'BODY' }));
    const first = await firstPromise;
    assert.equal(first.kind, 'committed');
    assert.equal(postCalls(fake.calls).length, 1);
    assert.equal(keys.count(), 1);
    assert.equal(session.inFlight, false);
  });

  it('Reader mounts the included reading only for an owned report with a report id', async () => {
    const [reactModule, { renderToStaticMarkup }, readerModule] = await Promise.all([
      import('react'),
      import('react-dom/server'),
      import('../../../components/compatibility/PaidCompatibilityReportReader'),
    ]);
    const { createElement } = reactModule;
    // tsx compiles tsconfig `jsx: preserve` components with the classic runtime.
    (globalThis as { React?: unknown }).React = reactModule;
    const Reader = readerModule.default;
    const snapshot = buildPaidCompatibilityReportV1({
      pairAxisId: 'A2',
      paidTopicId: 'T2',
      relationStatusId: 'R1',
      temperatureId: 'E2',
      personAUsesFirstPerspective: true,
    });
    const render = (props: { owned?: boolean; ownedReportId?: string }) =>
      renderToStaticMarkup(createElement(Reader, { snapshot, analyticsEnabled: false, ...props }));

    const preview = render({ owned: false, ownedReportId: UI_REPORT_ID });
    const ownedWithoutId = render({ owned: true });
    const owned = render({ owned: true, ownedReportId: UI_REPORT_ID });

    assert.doesNotMatch(preview, /pair-included-reply/);
    assert.doesNotMatch(ownedWithoutId, /pair-included-reply/);
    assert.match(owned, /data-testid="pair-included-reply-loading"/);
    for (const chapter of snapshot.chapters) {
      assert.ok(owned.includes(chapter.title), `owned render keeps chapter ${chapter.key}`);
    }
  });
});

describe('Pair consult disposable PostgreSQL delta (reserve/commit/replay)', () => {
  it(
    'reserve blocks parallel keys; replay requires stored assistant; release clears pending',
    { skip: !dockerAvailable(), timeout: 600_000 },
    async () => {
      const containerName = `m55-pair-consult-${createHash('sha256').update(String(Date.now())).digest('hex').slice(0, 10)}`;
      const run = spawnSync(
        'docker',
        [
          'run',
          '-e',
          'POSTGRES_PASSWORD=m55local',
          '-p',
          '127.0.0.1:0:5432',
          '-d',
          '--name',
          containerName,
          'postgres:16-alpine',
        ],
        { encoding: 'utf8' },
      );
      assert.equal(run.status, 0, run.stderr || run.stdout);
      const containerId = run.stdout.trim();
      try {
        for (let i = 0; i < 60; i += 1) {
          if (spawnSync('docker', ['exec', containerId, 'pg_isready', '-U', 'postgres']).status === 0) {
            break;
          }
          await new Promise((r) => setTimeout(r, 500));
        }
        const portLine = spawnSync('docker', ['port', containerId, '5432/tcp'], {
          encoding: 'utf8',
        }).stdout
          .trim()
          .split('\n')[0];
        const hostPort = Number.parseInt(portLine.split(':').pop() ?? '', 10);
        const client = new Client({
          host: '127.0.0.1',
          port: hostPort,
          user: 'postgres',
          password: 'm55local',
          database: 'postgres',
        });
        await client.connect();
        await client.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;`);
        await client.query(`
          CREATE TABLE public.compatibility_owned_reports (
            id uuid PRIMARY KEY,
            owner_user_id text NOT NULL,
            purchase_context_id uuid UNIQUE,
            product_key text NOT NULL,
            snapshot_version text NOT NULL,
            snapshot jsonb NOT NULL,
            CONSTRAINT compatibility_owned_reports_id_owner_uidx UNIQUE (id, owner_user_id)
          );
        `);
        await client.query(consultMigrationSqlWithoutFulfill());
        const owner = 'user_test_owner';
        const reportId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
        await client.query(
          `INSERT INTO compatibility_owned_reports (id, owner_user_id, purchase_context_id, product_key, snapshot_version, snapshot)
           VALUES ($1, $2, gen_random_uuid(), 'compatibility_report_full_v1', 'paid_compatibility_report_v1', '{}'::jsonb)`,
          [reportId, owner],
        );
        const ensure = await client.query(
          `SELECT public.m55_ensure_compatibility_included_reply_thread_v1($1::uuid, $2::text) AS payload`,
          [reportId, owner],
        );
        assert.equal((ensure.rows[0]?.payload as { ok?: boolean }).ok, true);
        const threadRow = await client.query(
          `SELECT id FROM compatibility_consult_threads WHERE owned_report_id = $1`,
          [reportId],
        );
        const threadId = threadRow.rows[0]?.id as string;
        const userMessage = '【テーマ】人との距離感\n【質問】距離の取り方を読み返したい';
        const reserveA = await client.query(
          `SELECT public.m55_compatibility_consult_send_reserve_v1($1, $2::uuid, $3::uuid, $4, $5) AS payload`,
          [owner, reportId, threadId, 'key-a1234567', userMessage],
        );
        const payloadA = reserveA.rows[0]?.payload as { ok: boolean; mode?: string; attempt_token?: string };
        assert.equal(payloadA.ok, true);
        assert.equal(payloadA.mode, 'reserved');
        const reserveB = await client.query(
          `SELECT public.m55_compatibility_consult_send_reserve_v1($1, $2::uuid, $3::uuid, $4, $5) AS payload`,
          [owner, reportId, threadId, 'key-b1234567', userMessage],
        );
        const payloadB = reserveB.rows[0]?.payload as { ok: boolean; error_code?: string };
        assert.equal(payloadB.ok, false);
        assert.equal(payloadB.error_code, 'ACTIVE_SEND_IN_PROGRESS');
        await client.query(
          `SELECT public.m55_compatibility_consult_send_release_v1($1, $2::uuid, $3, $4::uuid) AS payload`,
          [owner, reportId, 'key-a1234567', payloadA.attempt_token],
        );
        await client.end();
      } finally {
        spawnSync('docker', ['rm', '-f', containerId]);
      }
    },
  );

  it(
    'reservation lease is persisted and expired pending can recover under same key (R1)',
    { skip: !dockerAvailable(), timeout: 600_000 },
    async () => {
      const containerName = `m55-pair-lease-${createHash('sha256').update(String(Date.now())).digest('hex').slice(0, 10)}`;
      const run = spawnSync(
        'docker',
        [
          'run',
          '-e',
          'POSTGRES_PASSWORD=m55local',
          '-p',
          '127.0.0.1:0:5432',
          '-d',
          '--name',
          containerName,
          'postgres:16-alpine',
        ],
        { encoding: 'utf8' },
      );
      assert.equal(run.status, 0, run.stderr || run.stdout);
      const containerId = run.stdout.trim();
      try {
        for (let i = 0; i < 60; i += 1) {
          if (spawnSync('docker', ['exec', containerId, 'pg_isready', '-U', 'postgres']).status === 0) {
            break;
          }
          await new Promise((r) => setTimeout(r, 500));
        }
        const portLine = spawnSync('docker', ['port', containerId, '5432/tcp'], {
          encoding: 'utf8',
        }).stdout
          .trim()
          .split('\n')[0];
        const hostPort = Number.parseInt(portLine.split(':').pop() ?? '', 10);
        const client = new Client({
          host: '127.0.0.1',
          port: hostPort,
          user: 'postgres',
          password: 'm55local',
          database: 'postgres',
        });
        await client.connect();
        await client.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;`);
        await client.query(`
          CREATE TABLE public.compatibility_owned_reports (
            id uuid PRIMARY KEY,
            owner_user_id text NOT NULL,
            purchase_context_id uuid UNIQUE,
            product_key text NOT NULL,
            snapshot_version text NOT NULL,
            snapshot jsonb NOT NULL,
            CONSTRAINT compatibility_owned_reports_id_owner_uidx UNIQUE (id, owner_user_id)
          );
        `);
        await client.query(consultMigrationSqlWithoutFulfill());
        const owner = 'user_lease_owner';
        const reportId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
        await client.query(
          `INSERT INTO compatibility_owned_reports (id, owner_user_id, purchase_context_id, product_key, snapshot_version, snapshot)
           VALUES ($1, $2, gen_random_uuid(), 'compatibility_report_full_v1', 'paid_compatibility_report_v1', '{}'::jsonb)`,
          [reportId, owner],
        );
        const ensure = await client.query(
          `SELECT public.m55_ensure_compatibility_included_reply_thread_v1($1::uuid, $2::text) AS payload`,
          [reportId, owner],
        );
        assert.equal((ensure.rows[0]?.payload as { ok?: boolean }).ok, true);
        const threadId = (
          await client.query(`SELECT id FROM compatibility_consult_threads WHERE owned_report_id = $1`, [
            reportId,
          ])
        ).rows[0]?.id as string;
        const userMessage = '【テーマ】人との距離感\n【質問】距離の取り方を読み返したい';
        const idempotencyKey = 'key-lease123456';
        const first = await client.query(
          `SELECT public.m55_compatibility_consult_send_reserve_v1($1, $2::uuid, $3::uuid, $4, $5) AS payload`,
          [owner, reportId, threadId, idempotencyKey, userMessage],
        );
        const firstPayload = first.rows[0]?.payload as {
          ok: boolean;
          attempt_token?: string;
          reserved_until?: string;
        };
        assert.equal(firstPayload.ok, true);
        const stored = await client.query(
          `SELECT reserved_until, attempt_token::text AS attempt_token
           FROM compatibility_consult_send_commits
           WHERE user_id = $1 AND owned_report_id = $2 AND idempotency_key = $3`,
          [owner, reportId, idempotencyKey],
        );
        assert.ok(stored.rows[0]?.reserved_until);
        assert.ok(new Date(String(stored.rows[0]?.reserved_until)).getTime() > Date.now());
        const staleToken = String(stored.rows[0]?.attempt_token);
        await client.query(
          `UPDATE compatibility_consult_send_commits
           SET reserved_until = now() - interval '1 minute'
           WHERE user_id = $1 AND owned_report_id = $2 AND idempotency_key = $3`,
          [owner, reportId, idempotencyKey],
        );
        const second = await client.query(
          `SELECT public.m55_compatibility_consult_send_reserve_v1($1, $2::uuid, $3::uuid, $4, $5) AS payload`,
          [owner, reportId, threadId, idempotencyKey, userMessage],
        );
        const secondPayload = second.rows[0]?.payload as { ok: boolean; attempt_token?: string };
        assert.equal(secondPayload.ok, true);
        assert.notEqual(secondPayload.attempt_token, staleToken);
        const commitStale = await client.query(
          `SELECT public.m55_compatibility_consult_reply_commit($1, $2::uuid, $3::uuid, $4, $5, $6, $7::uuid) AS payload`,
          [
            owner,
            reportId,
            threadId,
            idempotencyKey,
            userMessage,
            'assistant body long enough',
            staleToken,
          ],
        );
        const commitPayload = commitStale.rows[0]?.payload as { ok: boolean; error_code?: string };
        assert.equal(commitPayload.ok, false);
        assert.equal(commitPayload.error_code, 'ATTEMPT_TOKEN_MISMATCH');
        await client.end();
      } finally {
        spawnSync('docker', ['rm', '-f', containerId]);
      }
    },
  );
});

describe('Pair account deletion send-commit cascade (local disposable PostgreSQL)', () => {
  it(
    'existing account delete removes one owner across send statuses and keeps the other owner',
    { skip: !dockerAvailable(), timeout: 600_000 },
    async () => {
      const containerName = `m55-pair-del-${createHash('sha256').update(String(Date.now())).digest('hex').slice(0, 10)}`;
      const run = spawnSync(
        'docker',
        [
          'run',
          '-e',
          'POSTGRES_PASSWORD=m55local',
          '-p',
          '127.0.0.1:0:5432',
          '-d',
          '--name',
          containerName,
          'postgres:16-alpine',
        ],
        { encoding: 'utf8' },
      );
      assert.equal(run.status, 0, run.stderr || run.stdout);
      const containerId = run.stdout.trim();
      const clientRef: { current: Client | null } = { current: null };
      try {
        for (let i = 0; i < 60; i += 1) {
          if (spawnSync('docker', ['exec', containerId, 'pg_isready', '-U', 'postgres']).status === 0) {
            break;
          }
          await new Promise((r) => setTimeout(r, 500));
        }
        const portLine = spawnSync('docker', ['port', containerId, '5432/tcp'], {
          encoding: 'utf8',
        }).stdout
          .trim()
          .split('\n')[0];
        const hostPort = Number.parseInt(portLine.split(':').pop() ?? '', 10);
        assert.equal(portLine.startsWith('127.0.0.1:'), true);
        const client = new Client({
          host: '127.0.0.1',
          port: hostPort,
          user: 'postgres',
          password: 'm55local',
          database: 'postgres',
        });
        clientRef.current = client;
        await client.connect();
        const identity = await client.query(
          `SELECT current_database() AS db, inet_server_addr()::text AS addr`,
        );
        assert.equal(identity.rows[0]?.db, 'postgres');
        assert.notEqual(identity.rows[0]?.addr, null);
        await client.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;`);
        const delivery = read('supabase/migrations/20260713000000_compatibility_purchase_delivery_v1.sql');
        const deliveryCut = delivery.indexOf(
          'ALTER FUNCTION public.m55_account_deletion_process_v1',
        );
        assert.ok(deliveryCut > 0);
        await client.query(delivery.slice(0, deliveryCut));
        await client.query(
          read('supabase/migrations/20261009000000_m55_pair_owned_state_identity_v1.sql'),
        );
        await client.query(consultMigrationSqlWithoutFulfill());
        await client.query(
          read(
            'supabase/migrations/20261115175500_m55_pair_consult_send_commit_owner_delete_cascade_v1.sql',
          ),
        );

        const fk = await client.query(
          `SELECT convalidated, confdeltype, confupdtype, confmatchtype, condeferrable, condeferred
           FROM pg_constraint
           WHERE conname = 'compatibility_consult_send_commits_thread_id_fkey'`,
        );
        assert.equal(fk.rows[0]?.convalidated, true);
        assert.equal(fk.rows[0]?.confdeltype, 'c');
        assert.equal(fk.rows[0]?.confupdtype, 'a');
        assert.equal(fk.rows[0]?.confmatchtype, 's');
        assert.equal(fk.rows[0]?.condeferrable, false);
        assert.equal(fk.rows[0]?.condeferred, false);
        const unique = await client.query(
          `SELECT 1
           FROM pg_constraint
           WHERE conname = 'compatibility_consult_send_commits_idempotency_uidx'`,
        );
        assert.equal(unique.rowCount, 1);

        type SeedFixture = {
          reportId: string;
          threadId: string;
          idempotencyKey: string;
          userMessageId: string | null;
          assistantMessageId: string | null;
        };

        async function seed(
          owner: string,
          status: 'none' | 'pending' | 'succeeded' | 'failed',
        ): Promise<SeedFixture | null> {
          const context = await client.query(
            `INSERT INTO compatibility_purchase_contexts (
               owner_user_id, product_key, snapshot_version, pending_snapshot, status, fulfilled_at
             ) VALUES ($1, 'compatibility_report_full_v1', 'paid_compatibility_report_v1', '{}'::jsonb, 'fulfilled', now())
             RETURNING id`,
            [owner],
          );
          const contextId = context.rows[0]?.id as string;
          const report = await client.query(
            `INSERT INTO compatibility_owned_reports (
               owner_user_id, purchase_context_id, product_key, snapshot_version, snapshot
             ) VALUES ($1, $2, 'compatibility_report_full_v1', 'paid_compatibility_report_v1', '{}'::jsonb)
             RETURNING id`,
            [owner, contextId],
          );
          const reportId = report.rows[0]?.id as string;
          const ensured = await client.query(
            `SELECT public.m55_ensure_compatibility_included_reply_thread_v1($1::uuid, $2::text) AS payload`,
            [reportId, owner],
          );
          assert.equal((ensured.rows[0]?.payload as { ok?: boolean }).ok, true);
          const thread = await client.query(
            `SELECT id FROM compatibility_consult_threads WHERE owner_user_id = $1 AND owned_report_id = $2`,
            [owner, reportId],
          );
          const threadId = thread.rows[0]?.id as string;
          const idempotencyKey = `key-${status}-12345678`;
          if (status === 'none') {
            return { reportId, threadId, idempotencyKey, userMessageId: null, assistantMessageId: null };
          }
          let userMessageId: string | null = null;
          let assistantMessageId: string | null = null;
          if (status === 'succeeded') {
            const userMessage = await client.query(
              `INSERT INTO compatibility_consult_messages (thread_id, role, content)
               VALUES ($1, 'user', 'owner question') RETURNING id`,
              [threadId],
            );
            const assistantMessage = await client.query(
              `INSERT INTO compatibility_consult_messages (thread_id, role, content)
               VALUES ($1, 'assistant', 'owner answer') RETURNING id`,
              [threadId],
            );
            userMessageId = userMessage.rows[0]?.id as string;
            assistantMessageId = assistantMessage.rows[0]?.id as string;
          }
          await client.query(
            `INSERT INTO compatibility_consult_send_commits (
               user_id, owned_report_id, idempotency_key, payload_fingerprint, thread_id, status,
               user_message_id, assistant_message_id
             ) VALUES ($1, $2, $3, 'fingerprint', $4, $5, $6, $7)`,
            [owner, reportId, idempotencyKey, threadId, status, userMessageId, assistantMessageId],
          );
          return { reportId, threadId, idempotencyKey, userMessageId, assistantMessageId };
        }

        await seed('owner_none', 'none');
        const pendingFixture = await seed('owner_pending', 'pending');
        const succeededFixture = await seed('owner_succeeded', 'succeeded');
        await seed('owner_failed', 'failed');
        await seed('owner_other', 'pending');
        assert.ok(pendingFixture);
        assert.ok(succeededFixture);
        assert.ok(succeededFixture.userMessageId);
        assert.ok(succeededFixture.assistantMessageId);

        const deleteFn = await client.query(
          `SELECT pg_get_functiondef('public.m55_compatibility_account_delete_v1(text)'::regprocedure) AS def`,
        );
        const def = String(deleteFn.rows[0]?.def);
        assert.match(def, /DELETE FROM public.compatibility_purchase_contexts/);
        assert.doesNotMatch(def, /compatibility_consult_send_commits/);

        for (const owner of ['owner_none', 'owner_pending', 'owner_succeeded', 'owner_failed']) {
          const deleted = await client.query(
            `SELECT public.m55_compatibility_account_delete_v1($1) AS payload`,
            [owner],
          );
          assert.equal((deleted.rows[0]?.payload as { ok?: boolean }).ok, true, owner);
          const left = await client.query(
            `SELECT
               (SELECT count(*) FROM compatibility_purchase_contexts WHERE owner_user_id = $1) AS contexts,
               (SELECT count(*) FROM compatibility_owned_reports WHERE owner_user_id = $1) AS reports,
               (SELECT count(*) FROM compatibility_consult_threads WHERE owner_user_id = $1) AS threads,
               (SELECT count(*) FROM compatibility_consult_messages m
                  JOIN compatibility_consult_threads t ON t.id = m.thread_id
                  WHERE t.owner_user_id = $1) AS messages,
               (SELECT count(*) FROM compatibility_consult_send_commits WHERE user_id = $1) AS commits`,
            [owner],
          );
          assert.deepEqual(left.rows[0], {
            contexts: '0',
            reports: '0',
            threads: '0',
            messages: '0',
            commits: '0',
          });
        }

        const deletedMessages = await client.query(
          `SELECT count(*)::int AS n
           FROM compatibility_consult_messages
           WHERE id = ANY($1::uuid[])`,
          [[succeededFixture.userMessageId, succeededFixture.assistantMessageId]],
        );
        assert.equal(deletedMessages.rows[0]?.n, 0);

        const orphanCommits = await client.query(
          `SELECT count(*)::int AS n
           FROM compatibility_consult_send_commits sc
           LEFT JOIN compatibility_consult_threads t ON t.id = sc.thread_id
           WHERE t.id IS NULL`,
        );
        assert.equal(orphanCommits.rows[0]?.n, 0);

        const other = await client.query(
          `SELECT
             (SELECT count(*) FROM compatibility_purchase_contexts WHERE owner_user_id = 'owner_other') AS contexts,
             (SELECT count(*) FROM compatibility_owned_reports WHERE owner_user_id = 'owner_other') AS reports,
             (SELECT credits_remaining FROM compatibility_consult_threads WHERE owner_user_id = 'owner_other') AS credits,
             (SELECT status FROM compatibility_consult_send_commits WHERE user_id = 'owner_other') AS status`,
        );
        assert.equal(other.rows[0]?.contexts, '1');
        assert.equal(other.rows[0]?.reports, '1');
        assert.equal(other.rows[0]?.credits, 1);
        assert.equal(other.rows[0]?.status, 'pending');

        const replay = await client.query(
          `SELECT public.m55_compatibility_consult_send_reserve_v1(
             'owner_pending',
             $1::uuid,
             $2::uuid,
             $3,
             'owner question'
           ) AS payload`,
          [pendingFixture.reportId, pendingFixture.threadId, pendingFixture.idempotencyKey],
        );
        assert.equal((replay.rows[0]?.payload as { ok?: boolean }).ok, false);
        const afterReplay = await client.query(
          `SELECT count(*)::int AS commits
           FROM compatibility_consult_send_commits
           WHERE user_id = 'owner_pending'
             AND owned_report_id = $1::uuid
             AND idempotency_key = $2`,
          [pendingFixture.reportId, pendingFixture.idempotencyKey],
        );
        assert.equal(afterReplay.rows[0]?.commits, 0);
        const threadAfterReplay = await client.query(
          `SELECT count(*)::int AS n FROM compatibility_consult_threads WHERE id = $1::uuid`,
          [pendingFixture.threadId],
        );
        assert.equal(threadAfterReplay.rows[0]?.n, 0);
        await client.end();
        clientRef.current = null;
      } finally {
        if (clientRef.current) {
          await clientRef.current.end().catch(() => undefined);
        }
        spawnSync('docker', ['rm', '-f', containerId]);
      }
    },
  );
});

describe('Pair included reply local dev preview fixtures', () => {
  it('dev fixture fetch refuses non-consult URLs (no real API)', async () => {
    const {
      createPairIncludedReplyDevFixtureFetch,
      PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID,
    } = await import('../../../components/compatibility/__preview__/PairIncludedReplyPreviewClient');
    const { fetchImpl } = createPairIncludedReplyDevFixtureFetch(
      PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID,
      'writable',
    );
    await assert.rejects(
      () => fetchImpl('/api/me/entitlements'),
      /dev fixture fetch refused/,
    );
  });

  it('writable dev fixture returns credits 1/1 on GET', async () => {
    const {
      createPairIncludedReplyDevFixtureFetch,
      PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID,
    } = await import('../../../components/compatibility/__preview__/PairIncludedReplyPreviewClient');
    const { parseIncludedReplyRoom } = await import(
      '../../../components/compatibility/CompatibilityIncludedReplyConsult'
    );
    const { fetchImpl } = createPairIncludedReplyDevFixtureFetch(
      PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID,
      'writable',
    );
    const base = `/api/compatibility/reports/${PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID}/consult`;
    const res = await fetchImpl(base);
    assert.equal(res.status, 200);
    const payload = (await res.json()) as Record<string, unknown>;
    const room = parseIncludedReplyRoom(payload, PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID);
    assert.ok(room);
    assert.equal(room!.creditsRemaining, 1);
    assert.equal(room!.creditsTotal, 1);
    assert.equal(room!.state, 'writable');
  });

  it('legacy leak history keeps raw chapter ids in storage and strips them on display render', async () => {
    const [reactModule, { renderToStaticMarkup }] = await Promise.all([
      import('react'),
      import('react-dom/server'),
    ]);
    const { createElement } = reactModule;
    (globalThis as { React?: unknown }).React = reactModule;
    const {
      createPairIncludedReplyDevFixtureFetch,
      PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID,
    } = await import('../../../components/compatibility/__preview__/PairIncludedReplyPreviewClient');
    const { PairIncludedReplyAssistantBody } = await import(
      '../../../components/compatibility/CompatibilityIncludedReplyConsult'
    );
    const { getRoom } = createPairIncludedReplyDevFixtureFetch(
      PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID,
      'used_legacy_leak',
    );
    const assistant = getRoom().messages.find((message) => message.role === 'assistant');
    assert.ok(assistant);
    assert.match(assistant!.content, /ch_pair_gap/);
    const html = renderToStaticMarkup(
      createElement(PairIncludedReplyAssistantBody, { content: assistant!.content }),
    );
    assert.doesNotMatch(html, /ch_pair_gap/);
    const labels = pairIncludedReplyStoredSelectionLabels({
      replyThemeId: 'relation',
      replyQuestionId: 'relation.distance',
    });
    assert.ok(labels);
    const parsed = parseConsultUserMessage(getRoom().messages[0]!.content);
    assert.equal(parsed.theme, labels!.themeLabel);
    assert.equal(parsed.question, labels!.questionLabel);
  });

  it('writable mock POST records the selected theme and focus in history', async () => {
    const {
      createPairIncludedReplyDevFixtureFetch,
      PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID,
    } = await import('../../../components/compatibility/__preview__/PairIncludedReplyPreviewClient');
    const { fetchImpl, getRoom } = createPairIncludedReplyDevFixtureFetch(
      PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID,
      'writable',
    );
    const selection = {
      reply_theme_id: 'report',
      reply_question_id: 'report.next_step',
    } as const;
    const labels = pairIncludedReplyStoredSelectionLabels({
      replyThemeId: selection.reply_theme_id,
      replyQuestionId: selection.reply_question_id,
    });
    assert.ok(labels);
    const base = `/api/compatibility/reports/${PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID}/consult/send`;
    const res = await fetchImpl(base, {
      method: 'POST',
      body: JSON.stringify(selection),
    });
    assert.equal(res.status, 200);
    assert.equal(getRoom().creditsRemaining, 0);
    const user = getRoom().messages.find((message) => message.role === 'user');
    assert.ok(user);
    assert.equal(user!.content, labels!.composedUserMessage);
    const parsed = parseConsultUserMessage(user!.content);
    assert.equal(parsed.theme, labels!.themeLabel);
    assert.equal(parsed.question, labels!.questionLabel);
  });

  it('assistant history does not repeat user selection metadata in scene section', () => {
    const source = read('components/compatibility/CompatibilityIncludedReplyConsult.tsx');
    assert.doesNotMatch(
      source,
      /section\.label === '今の場面'[\s\S]*PairIncludedReplySelectionEcho/,
    );
  });

  it('used dev fixture rejects POST send (no additional execution)', async () => {
    const {
      createPairIncludedReplyDevFixtureFetch,
      PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID,
    } = await import('../../../components/compatibility/__preview__/PairIncludedReplyPreviewClient');
    const { fetchImpl, getRoom } = createPairIncludedReplyDevFixtureFetch(
      PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID,
      'used_delivery',
    );
    assert.equal(getRoom().creditsRemaining, 0);
    assert.equal(getRoom().state, 'read_only');
    const res = await fetchImpl(
      `/api/compatibility/reports/${PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID}/consult/send`,
      { method: 'POST', body: '{}' },
    );
    assert.equal(res.status, 403);
  });

  it('paid report preview client wires fixture provider without URL fixture mode', () => {
    const preview = read('components/compatibility/__preview__/PaidCompatibilityReportPreviewClient.tsx');
    const fixtureModule = read('components/compatibility/__preview__/PairIncludedReplyPreviewClient.tsx');
    assert.match(preview, /IncludedReplyConsultFixtureFetchProvider/);
    assert.match(preview, /PAIR_INCLUDED_REPLY_PREVIEW_SCENARIOS/);
    assert.match(preview, /ownedReportId=\{PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID\}/);
    assert.match(fixtureModule, /included-writable/);
    assert.doesNotMatch(preview, /useSearchParams/);
    assert.match(fixtureModule, /dev fixture fetch refused/);
    const consult = read('components/compatibility/CompatibilityIncludedReplyConsult.tsx');
    assert.match(consult, /IncludedReplyConsultFixtureFetchContext/);
    assert.doesNotMatch(consult, /window\.fetch\s*=/);
  });
});
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { HybridAiProviderOutput } from '../lib/m55/dtrHybridAiProvider';
import { validateHybridAiOutput } from '../lib/m55/dtrHybridAiQualityValidator';
import { parseReportBodyBlocks } from '../lib/m55/paidResult/reportBodyBlocks';

const relationChecks = {
  words: '本人が、相手の話を受けて感じたことや気づきを一つ言葉にしているか。',
  timing: '本人の短い反応に続けて、同じ返答の中で具体的な結論を伝えているか。',
  recovery: '本人が、その場で感じた小さな違和感を相手に伝えているか。',
  none: '回答にない会話の目的や順番を本人のものとして足していないか。',
} as const;

type RelationFocus = keyof typeof relationChecks;

/** Evaluate saved candidate bodies. Semantic review still requires reading the prose. */
export function validateSelfV9Candidate(raw: unknown, focus: RelationFocus) {
  const output = raw != null && typeof raw === 'object'
    ? ('value' in raw ? raw.value : raw)
    : null;
  const bodies = (output != null && typeof output === 'object' ? output : {}) as HybridAiProviderOutput;
  const baseline = validateHybridAiOutput(bodies);

  const seenParagraphs = new Set<string>();
  const duplicateParagraphSections = new Set<string>();
  const chapters = baseline.sections.map(({ sectionId, failCodes }) => {
    const body = bodies[sectionId as keyof HybridAiProviderOutput];
    const text = typeof body === 'string' ? body.trim() : '';
    const paragraphs = text.split(/\r?\n[^\S\r\n]*\r?\n/).filter(part => part.trim());
    for (const paragraph of paragraphs) {
      const normalized = paragraph.normalize('NFKC').replace(/\s/gu, '');
      if (normalized.length < 30) continue;
      if (seenParagraphs.has(normalized)) duplicateParagraphSections.add(sectionId);
      seenParagraphs.add(normalized);
    }
    return {
      sectionId,
      failCodes,
      paragraphCount: paragraphs.length,
      readerUnitCount: parseReportBodyBlocks(text).reduce((count, block) => count + block.units.length, 0),
    };
  });

  const relation = typeof bodies.s3_essence === 'string' ? bodies.s3_essence : '';
  const quotations = [...relation.matchAll(/「([^」\n]+)」/gu)];
  const dialogueFlags: string[] = [];
  if (focus !== 'none' && quotations.length === 0) dialogueFlags.push('missing_dialogue_quote');
  for (const [, quote] of quotations) {
    if (/(?:聞いて|耳を傾けて)くれて(?:どうも)?ありがとう/u.test(quote)) {
      dialogueFlags.push('possible_role_reversal');
    }
    if (
      (focus === 'words' || focus === 'timing') &&
      /(?:後で|あとで|後ほど|改めて|明日|翌日)[^。！？]{0,24}(?:返事|返答|回答|結論|詳しく話)/u.test(quote)
    ) {
      dialogueFlags.push('possible_deferred_reply');
    }
  }

  return {
    automaticChecksPass: baseline.pass &&
      chapters.every(chapter => chapter.paragraphCount >= 2 && chapter.readerUnitCount >= 2) &&
      dialogueFlags.length === 0 && duplicateParagraphSections.size === 0,
    duplicateParagraphSections: [...duplicateParagraphSections],
    chapters,
    dialogueFlags: [...new Set(dialogueFlags)],
    semanticReviewRequired: [
      relationChecks[focus],
      '会話例の話し手と聞き手を前後の文脈から確認する。',
      '各章の段落が意味のまとまりになっているかを確認する。',
      '出生仮説・回答事実・条件付き解釈・仮定の具体例を照合する。',
    ],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , file, focus] = process.argv;
  if (!file || !focus || !Object.hasOwn(relationChecks, focus)) {
    console.error('Usage: tsx scripts/validate-self-v9-candidate.ts <output.json> <words|timing|recovery|none>');
    process.exitCode = 2;
  } else {
    try {
      const result = validateSelfV9Candidate(JSON.parse(readFileSync(file, 'utf8')), focus as RelationFocus);
      console.log(JSON.stringify(result, null, 2));
      process.exitCode = result.automaticChecksPass ? 0 : 1;
    } catch {
      console.error('Could not read candidate output JSON.');
      process.exitCode = 2;
    }
  }
}

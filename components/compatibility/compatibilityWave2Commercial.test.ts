import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(path, 'utf8');

test('Wave 2 SELF radar isolates the plot square from caption and tip flow', () => {
  const reader = read('components/dtr/DtrFullReader.tsx');
  const css = read('components/dtr/DtrFullReader.module.css');
  assert.match(reader, /className=\{styles\.strMapPlot\}/);
  assert.match(reader, /strMapPlot[\s\S]*strMapSvg[\s\S]*radarAxisBtn[\s\S]*<\/div>\s*\{activeAxis/);
  assert.match(css, /\.strMapPlot \{/);
  assert.match(css, /min-width: 44px/);
  assert.match(css, /font-size: 0\.8125rem/);
  assert.doesNotMatch(css, /\.roleVisualSummary \.strMapFig \{\s*max-width: min\(280px, 72%\)/);
});

test('Wave 2 PAIR identity omits redundant role labels without inventing names', () => {
  const reader = read('components/compatibility/PaidCompatibilityReportReader.tsx');
  assert.match(reader, /displayIdentity\.selfLabel === 'あなた'/);
  assert.match(reader, /displayIdentity\.partnerLabel === '相手'/);
  assert.match(reader, /displayIdentity\.partnerLabel/);
  assert.doesNotMatch(reader, /personAUsesFirstPerspective/);
});

test('Wave 2 paid share keeps private manual before public range and 4:5 actions', () => {
  const share = read('components/narrative/CompatibilityPaidShareBlock.tsx');
  const manualAt = share.indexOf('<PairManualBlock');
  const headingAt = share.indexOf('共有できる範囲');
  const previewAt = share.indexOf('<PublicShareCardPreview');
  const actionsAt = share.indexOf('<NarrativeShareActions');
  assert.ok(manualAt > 0 && headingAt > manualAt && previewAt > headingAt && actionsAt > previewAt);
  assert.match(share, /aspectRatio="4:5"/);
  assert.doesNotMatch(share, /displayIdentity|partnerLabel/);
  const css = read('components/narrative/NarrativeShare.module.css');
  assert.match(css, /\.paidSharePublic > \.chooserLead/);
  assert.match(css, /grid-template-rows: auto 1fr 1fr auto/);
  const preview = read('components/narrative/PublicShareCardPreview.tsx');
  assert.match(preview, /pairGenericHeadlineLead/);
  assert.match(preview, /二人の相性レポート/);
  assert.match(preview, /を読みました/);
});

test('Wave 2 PAIR chapter index keeps Japanese line-break strict', () => {
  const css = read('components/compatibility/PaidCompatibilityReportReader.module.css');
  assert.match(css, /\.chapterIndex strong \{[\s\S]*line-break: strict/);
});

test('Wave 2 chapter III motif is paired curves, not a warning triangle', () => {
  const reader = read('components/dtr/DtrFullReader.tsx');
  assert.match(reader, /M4 9 C 16 9, 16 15, 20 15/);
  assert.doesNotMatch(reader, /M20 6 L33 30 H7 Z/);
});

test('Wave 2 SELF FAB stays available on summary and yields during narrow chapter reading', () => {
  const reader = read('components/dtr/DtrFullReader.tsx');
  assert.match(reader, /suppressOnNarrowChapter=\{typeof openPanel === 'string' && openPanel\.startsWith\('chapter-'\)\}/);
  assert.match(reader, /max-width: 430px/);
  assert.doesNotMatch(read('components/dtr/DtrFullReader.module.css'), /\.readingGuideFab \{\s*display: none;/);
  assert.match(
    read('components/dtr/DtrFullReader.module.css'),
    /\.drawerSummaryPanel > :global\(\[data-testid='m55-premium-narrative-close'\]\)[\s\S]*padding-inline-end: 72px/,
  );
});

test('Wave 2 final SELF radar keeps narrow-axis glyphs and caption inset', () => {
  const reader = read('components/dtr/DtrFullReader.tsx');
  const css = read('components/dtr/DtrFullReader.module.css');
  assert.match(reader, /className=\{styles\.radarAxisGlyph\}/);
  assert.match(reader, /className=\{styles\.radarAxisVertexRing\}/);
  assert.match(reader, /outerGridPoly/);
  assert.match(css, /\.strMapFig \.strMapLinksCaption[\s\S]*padding-inline-end: 4px/);
  assert.match(css, /repeat\(auto-fit, minmax\(min\(100%, 7em\), 1fr\)\)/);
  assert.doesNotMatch(css, /\.strMapLinksCaption,\s*\n\s*\.strMapReadLegend/);
});

test('Wave 2 remediation D-3 keeps radar and reading FAB transitions disabled under reduce', () => {
  const css = read('components/dtr/DtrFullReader.module.css');
  assert.match(
    css,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.radarAxisBtn[\s\S]*transition: none/,
  );
  assert.match(
    css,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.readingGuideFab[\s\S]*transition: none/,
  );
});

test('Wave 2 final SELF premium takeaway preview keeps inner inset on 4:5 card', () => {
  const css = read('components/narrative/NarrativeShare.module.css');
  assert.match(
    css,
    /\.premiumClose > \.card\[data-m55-share-subsystem='self'\]\[data-card-variant='premium_takeaway'\]\[data-share-art='false'\]\[data-share-aspect='4:5'\][\s\S]*padding: 16px/,
  );
  assert.match(css, /gap: 10px/);
});

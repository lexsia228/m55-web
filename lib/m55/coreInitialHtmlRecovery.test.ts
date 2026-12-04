import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const ROOT = join(import.meta.dirname, '../..');

function read(rel: string): string {
  return readFileSync(join(ROOT, rel), 'utf8');
}

describe('/core initial HTML recovery — source contract', () => {
  it('app/core/page.tsx no longer null-gates the shell behind a client ready flag', () => {
    const page = read('app/core/page.tsx');
    assert.doesNotMatch(page, /useState\s*\(\s*false\s*\)/);
    assert.doesNotMatch(page, /setReady/);
    assert.doesNotMatch(page, /if\s*\(\s*!ready\s*\)\s*return\s*null/);
    assert.match(page, /ShellLayout/);
    assert.match(page, /CoreEssencePanel/);
    assert.doesNotMatch(page, /['"]use client['"]/);
  });

  it('CoreEssencePanel pre-hydration branch renders public H1 + crawlable links without personal writes', () => {
    const panel = read('components/core/CoreEssencePanel.tsx');
    assert.match(panel, /data-testid="m55-core-public-initial"/);
    assert.match(panel, /data-testid="m55-core-public-initial-title"/);
    assert.match(panel, /無料で自分の傾向を見る/);
    assert.match(panel, /TOP_FREE_ENTRY_PUBLIC_COPY\.freeEntry\.leadJa/);
    assert.match(panel, /href:\s*'\/home'/);
    assert.match(panel, /M55_METHOD_CANONICAL_ROUTE/);
    assert.match(panel, /href:\s*'\/ten-views'/);
    assert.match(panel, /href:\s*'\/self-understanding'/);
    assert.match(panel, /href:\s*'\/synastry'/);

    const loadingBranch = panel.match(
      /if\s*\(\s*sealed\.kind\s*===\s*'loading'\s*\)\s*\{([\s\S]*?)\n\s*\}/,
    )?.[1];
    assert.ok(loadingBranch, 'loading branch missing');
    assert.match(loadingBranch, /CorePublicInitialContent/);
    assert.doesNotMatch(loadingBranch, /読み込み中/);
    assert.doesNotMatch(loadingBranch, /CoreFreeProfileIntakeSection/);
    assert.doesNotMatch(loadingBranch, /ProfileRepository\.(save|get)/);
    assert.doesNotMatch(loadingBranch, /hydrateCoreEssenceFromStore/);
  });

  it('personal intake remains gated to locked after hydration', () => {
    const panel = read('components/core/CoreEssencePanel.tsx');
    assert.match(panel, /if\s*\(\s*!hydrated\s*\)\s*return\s*\{\s*kind:\s*'loading'/);
    assert.match(
      panel,
      /if\s*\(\s*sealed\.kind\s*===\s*'locked'\s*\)\s*\{[\s\S]*CoreFreeProfileIntakeSection/,
    );
  });
});

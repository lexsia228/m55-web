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

  it('shared public entry H1 + related links live on the intake surface', () => {
    const intake = read('components/core/CoreFreeProfileIntakeSection.tsx');
    assert.match(intake, /CORE_PUBLIC_ENTRY_H1_JA\s*=\s*'無料で自分の傾向を見る'/);
    assert.match(intake, /TOP_FREE_ENTRY_PUBLIC_COPY\.freeEntry\.leadJa/);
    assert.match(intake, /C\.lockedSupport1Ja/);
    assert.match(intake, /href:\s*'\/home'/);
    assert.match(intake, /M55_METHOD_CANONICAL_ROUTE/);
    assert.match(intake, /href:\s*'\/ten-views'/);
    assert.match(intake, /href:\s*'\/self-understanding'/);
    assert.match(intake, /href:\s*'\/synastry'/);
    assert.match(intake, /interactionEnabled/);
    assert.match(intake, /m55-core-intake-form-region/);
    assert.match(intake, /inert:\s*true/);
    assert.doesNotMatch(intake, /m55-core-public-initial-form-slot/);
    assert.doesNotMatch(intake, /GUEST_PROFILE_INTAKE_COPY_V1\.titleJa/);
  });

  it('CoreEssencePanel loading reuses intake chrome with writes disabled', () => {
    const panel = read('components/core/CoreEssencePanel.tsx');
    const loadingBranch = panel.match(
      /if\s*\(\s*sealed\.kind\s*===\s*'loading'\s*\)\s*\{([\s\S]*?)\n\s*\}/,
    )?.[1];
    assert.ok(loadingBranch, 'loading branch missing');
    assert.match(loadingBranch, /CoreFreeProfileIntakeSection/);
    assert.match(loadingBranch, /interactionEnabled=\{false\}/);
    assert.match(loadingBranch, /ownerId=\{null\}/);
    assert.doesNotMatch(loadingBranch, /読み込み中/);
    assert.doesNotMatch(loadingBranch, /ProfileRepository\.(save|get)/);
  });

  it('locked intake keeps interactive public-parity chrome after hydration', () => {
    const panel = read('components/core/CoreEssencePanel.tsx');
    assert.match(panel, /if\s*\(\s*!hydrated\s*\)\s*return\s*\{\s*kind:\s*'loading'/);
    assert.match(
      panel,
      /if\s*\(\s*sealed\.kind\s*===\s*'locked'\s*\)\s*\{[\s\S]*interactionEnabled/,
    );
    assert.match(
      panel,
      /if\s*\(\s*sealed\.kind\s*===\s*'locked'\s*\)\s*\{[\s\S]*CoreFreeProfileIntakeSection/,
    );
  });

  it('owner hydrate remains bound to ownerId and does not write before interaction', () => {
    const panel = read('components/core/CoreEssencePanel.tsx');
    const intake = read('components/core/CoreFreeProfileIntakeSection.tsx');
    assert.match(panel, /hydrateCoreEssenceFromStore\(ownerId\)/);
    assert.match(panel, /\[ownerId,\s*profileEpoch\]/);
    assert.match(panel, /if\s*\(\s*!isLoaded\s*\|\|\s*!user\?\.id\s*\)\s*return/);
    assert.match(panel, /promoteGuestProfileToClerkUser\(user\.id\)/);
    assert.match(intake, /if\s*\(\s*!interactionEnabled\s*\)\s*return/);
    assert.match(intake, /ProfileRepository\.save\(ownerId/);
  });
});

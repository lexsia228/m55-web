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
    const firstPaint = panel.match(
      /data-testid="m55-core-public-initial-shell"([\s\S]*?)<\/div>/,
    )?.[1];
    assert.ok(firstPaint, 'initial shell missing');
    assert.match(firstPaint, /CoreFreeProfileIntakeSection/);
    assert.match(firstPaint, /interactionEnabled=\{false\}/);
    assert.match(firstPaint, /ownerId=\{null\}/);
    assert.doesNotMatch(firstPaint, /profileSaveOperation|onTryCommitProfile|ProfileRepository/);
  });

  it('locked intake binds the owner and epoch to the live save boundary', () => {
    const panel = read('components/core/CoreEssencePanel.tsx');
    const lockedIntake = panel.match(
      /if \(sealed\.kind === 'locked'\) \{([\s\S]*?)<\/div>/,
    )?.[1];
    assert.ok(lockedIntake, 'locked intake missing');
    assert.match(lockedIntake, /CoreFreeProfileIntakeSection/);
    assert.match(lockedIntake, /profile-intake:\$\{ownerKey\}:\$\{ownerTransitionEpoch\}/);
    assert.match(lockedIntake, /profileSaveOperation=\{profileIntakeSaveOperation\}/);
    assert.match(lockedIntake, /profileIntakeEnabled=\{profileIntakeSaveAuthorized\}/);
    assert.match(lockedIntake, /onTryCommitProfile=\{tryCommitProfileIntake\}/);
  });

  it('unresolved auth and inert intake cannot access personal storage', () => {
    const panel = read('components/core/CoreEssencePanel.tsx');
    const intake = read('components/core/CoreFreeProfileIntakeSection.tsx');
    assert.match(panel, /isLoaded \? resolveFunnelStorageOwnerKey\(ownerId\)/);
    assert.match(panel, /if \(!isLoaded \|\| !ownerFunnelBound\) return \{ kind: 'loading' \};\s*const profile = ProfileRepository\.get\(ownerId\)/);
    assert.match(panel, /if \(!isLoaded\) \{\s*setBoundOwnerKey\(null\);\s*return;\s*\}\s*const snap = hydrateCoreEssenceFromStore\(ownerId\)/);
    assert.match(panel, /if \(!isLoaded \|\| !ownerId\) return;[\s\S]*promoteGuestProfileToClerkUser\(ownerId\)/);
    assert.match(intake, /if \(!interactionEnabled\) return;\s*const existing = ProfileRepository\.get/);
    assert.match(intake, /if \(!interactionEnabled \|\| !profileIntakeEnabled \|\| !profileSaveOperation \|\| !onTryCommitProfile\) return;/);
    assert.doesNotMatch(intake, /ProfileRepository\.save/);
  });
});

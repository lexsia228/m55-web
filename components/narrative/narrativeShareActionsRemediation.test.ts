import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

function read(rel: string) {
  return readFileSync(join(ROOT, rel), 'utf8');
}

describe('NarrativeShareActions remediation D-1', () => {
  const src = read('components/narrative/NarrativeShareActions.tsx');

  it('classifies AbortError as cancelled for native and image flows', () => {
    assert.match(src, /function shareInteractionFailureStatus/);
    assert.match(src, /AbortError/);
    assert.match(src, /'cancelled'/);
  });

  it('fires shareImageSaved only after successful file share or desktop download', () => {
    const primaryBlock = src.slice(src.indexOf('async function handleImagePrimary'));
    const saveBlock = src.slice(src.indexOf('async function handleSaveImage'));
    assert.doesNotMatch(
      primaryBlock.slice(0, primaryBlock.indexOf('await downloadShareImageFile')),
      /shareImageSaved[\s\S]*await navigator\.share/,
    );
    assert.match(
      primaryBlock,
      /await navigator\.share\([\s\S]*trackFunnelActionOnce\([\s\S]*shareImageSaved/,
    );
    assert.match(
      saveBlock,
      /await navigator\.share\([\s\S]*trackFunnelActionOnce\([\s\S]*shareImageSaved/,
    );
    assert.match(saveBlock, /shareInteractionFailureStatus\(err\)/);
  });
});
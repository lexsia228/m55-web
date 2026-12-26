import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

describe('ScrollToTop reduced motion D-2', () => {
  it('uses auto scroll behavior when reduced motion is preferred', () => {
    const tsx = readFileSync(
      join(ROOT, 'components/common/ScrollToTopButton.tsx'),
      'utf8',
    );
    const css = readFileSync(
      join(ROOT, 'components/common/ScrollToTopButton.module.css'),
      'utf8',
    );
    assert.match(tsx, /prefers-reduced-motion: reduce/);
    assert.match(tsx, /return 'auto'/);
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.btn[\s\S]*transition: none/);
  });
});
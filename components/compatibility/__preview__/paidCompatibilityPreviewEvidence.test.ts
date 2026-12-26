import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');

function read(rel: string) {
  return readFileSync(join(ROOT, rel), 'utf8');
}

describe('Paid compatibility preview evidence fixtures', () => {
  const preview = read('components/compatibility/__preview__/PaidCompatibilityReportPreviewClient.tsx');

  it('exposes base legacy R2_false and R4_false through owned reader path', () => {
    assert.match(preview, /PaidCompatibilityPreviewLegacySnapshots/);
    const loader = read('lib/m55/compatibility/paidCompatibilityPreviewLegacyV1.ts');
    assert.match(loader, /baseLegacyPaidSnapshots\.feeffe33\.v1\.json/);
    const page = read('app/dev/synastry-paid-report-preview/page.tsx');
    assert.match(page, /loadPaidCompatibilityPreviewLegacySnapshots/);
    assert.match(preview, /legacy-r2-false/);
    assert.match(preview, /legacy-r4-false/);
    assert.match(preview, /preparePaidCompatibilityReportForDisplay/);
    assert.match(preview, /ownedReportId="dev-base-legacy-feeffe33-fixture"/);
  });

  it('adds 24-character Japanese and half-width partner label scenarios', () => {
    assert.match(preview, /long-name-ja-24/);
    assert.match(preview, /long-name-hw-24/);
    assert.match(preview, /'東'\.repeat\(24\)/);
    assert.match(preview, /ABCDEFGHIJKLMNOPQRSTUVWX/);
  });
});
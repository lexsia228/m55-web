import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PaidCompatibilityReportSnapshot } from './buildPaidCompatibilityReportV1';

const FIXTURE_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  'fixtures/baseLegacyPaidSnapshots.feeffe33.v1.json',
);

export type PaidCompatibilityPreviewLegacyKey = 'R2_false' | 'R4_false';

export type PaidCompatibilityPreviewLegacySnapshots = Record<
  PaidCompatibilityPreviewLegacyKey,
  PaidCompatibilityReportSnapshot
>;

/** Dev-preview only: immutable feeffe33 legacy snapshots without generationContract. */
export function loadPaidCompatibilityPreviewLegacySnapshots(): PaidCompatibilityPreviewLegacySnapshots {
  const manifest = JSON.parse(readFileSync(FIXTURE_PATH, 'utf8')) as {
    snapshots: Record<string, PaidCompatibilityReportSnapshot>;
  };
  const r2 = manifest.snapshots.R2_false;
  const r4 = manifest.snapshots.R4_false;
  if (!r2 || !r4) {
    throw new Error('paidCompatibilityPreviewLegacyV1: missing R2_false or R4_false snapshot');
  }
  if (r2.generationContract !== undefined || r4.generationContract !== undefined) {
    throw new Error('paidCompatibilityPreviewLegacyV1: legacy preview requires missing generationContract');
  }
  return { R2_false: r2, R4_false: r4 };
}
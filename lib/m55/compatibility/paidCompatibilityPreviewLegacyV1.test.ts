import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadPaidCompatibilityPreviewLegacySnapshots } from './paidCompatibilityPreviewLegacyV1';

describe('paidCompatibilityPreviewLegacyV1', () => {
  it('loads R2_false and R4_false without generationContract', () => {
    const snapshots = loadPaidCompatibilityPreviewLegacySnapshots();
    assert.equal(snapshots.R2_false.generationContract, undefined);
    assert.equal(snapshots.R4_false.generationContract, undefined);
    assert.ok(snapshots.R2_false.chapters.length >= 6);
    assert.ok(snapshots.R4_false.chapters.length >= 6);
  });
});
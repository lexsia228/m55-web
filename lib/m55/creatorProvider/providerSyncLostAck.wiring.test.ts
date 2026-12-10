import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

describe('R8 provider sync lost-finalize ACK — service wiring', () => {
  it('onboardingService reclaims durable completion before fail-closed', () => {
    const src = readFileSync(join(process.cwd(), 'lib/m55/creatorProvider/onboardingService.ts'), 'utf8');
    assert.match(src, /tryReclaimProviderSyncAfterLostFinalizeAckV1/);
    assert.match(src, /canonicalSnapshot: snapshot/);
    assert.match(src, /observationCompletedAtUtc: observedAtUtc/);
    assert.match(src, /reclaimed\.row/);
    assert.match(
      src,
      /finalizeProviderSnapshotSyncV1[\s\S]*catch[\s\S]*tryReclaimProviderSyncAfterLostFinalizeAckV1/,
    );
  });

  it('providerAccountRepository exposes durable operation load + reclaim', () => {
    const src = readFileSync(join(process.cwd(), 'lib/m55/creatorProvider/providerAccountRepository.ts'), 'utf8');
    assert.match(src, /loadProviderSnapshotSyncOperationV1/);
    assert.match(src, /tryReclaimProviderSyncAfterLostFinalizeAckV1/);
    assert.match(src, /proveLostFinalizeAckMatchesCurrentAccountV1/);
    assert.match(src, /observation_completed_at/);
    assert.match(src, /proveLostFinalizeAckMatchesCurrentAccountV1/);
    assert.match(src, /providerSyncFenceGeneration/);
  });
});
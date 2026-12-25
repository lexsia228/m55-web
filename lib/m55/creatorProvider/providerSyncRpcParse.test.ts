import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  parseProviderSyncCompletedOutcomeV1,
  parseProviderWebhookPersistFlagsV1,
  reclassifyProviderSyncAfterLostFinalizeAckV1,
} from './providerSyncRpcContracts.ts';

describe('provider sync RPC outcome parse', () => {
  it('accepts SYNCED and NOOP_UNCHANGED only', () => {
    assert.equal(parseProviderSyncCompletedOutcomeV1('SYNCED'), 'SYNCED');
    assert.equal(parseProviderSyncCompletedOutcomeV1('NOOP_UNCHANGED'), 'NOOP_UNCHANGED');
    assert.throws(() => parseProviderSyncCompletedOutcomeV1('UNKNOWN'), /MALFORMED/);
    assert.throws(() => parseProviderSyncCompletedOutcomeV1(null), /MALFORMED/);
  });

  it('rejects loose generation coercion on lost ack reclaim', () => {
    const badGen = reclassifyProviderSyncAfterLostFinalizeAckV1({
      reserveOperationId: '11111111-1111-4111-8111-111111111111',
      reserveOperationGeneration: 3,
      durableOperation: {
        id: '11111111-1111-4111-8111-111111111111',
        status: 'COMPLETED',
        outcome: 'SYNCED',
        operation_generation: '3.5',
      },
    });
    assert.equal(badGen.ok, false);
  });

  it('reclassifies durable completion after lost finalize ack', () => {
    const ok = reclassifyProviderSyncAfterLostFinalizeAckV1({
      reserveOperationId: '11111111-1111-4111-8111-111111111111',
      reserveOperationGeneration: 3,
      durableOperation: {
        id: '11111111-1111-4111-8111-111111111111',
        status: 'COMPLETED',
        outcome: 'SYNCED',
        operation_generation: 3,
      },
    });
    assert.equal(ok.ok, true);
    if (ok.ok) assert.equal(ok.outcome, 'SYNCED');
    const bad = reclassifyProviderSyncAfterLostFinalizeAckV1({
      reserveOperationId: '11111111-1111-4111-8111-111111111111',
      reserveOperationGeneration: 3,
      durableOperation: {
        id: '11111111-1111-4111-8111-111111111111',
        status: 'COMPLETED',
        outcome: 'UNKNOWN',
        operation_generation: 3,
      },
    });
    assert.equal(bad.ok, false);
  });

  it('rejects non-boolean webhook duplicate flags', () => {
    assert.throws(
      () => parseProviderWebhookPersistFlagsV1({ receiptDuplicate: 'true', downgradeDuplicate: false }),
      /MALFORMED/,
    );
    assert.throws(
      () =>
        parseProviderWebhookPersistFlagsV1({
          receiptDuplicate: false,
          downgradeDuplicate: false,
        }),
      /MALFORMED/,
    );
    assert.deepEqual(
      parseProviderWebhookPersistFlagsV1({
        receiptDuplicate: false,
        downgradeDuplicate: false,
        downgradeSuperseded: true,
      }),
      { receiptDuplicate: false, downgradeDuplicate: false, downgradeSuperseded: true },
    );
  });
});
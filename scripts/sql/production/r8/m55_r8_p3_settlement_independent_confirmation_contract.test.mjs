import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FRESH_EXECUTION_EVIDENCE_MAX_CONFIRM_TO_ISSUE_MS,
  FRESH_EXECUTION_EVIDENCE_MAX_PROOF_AGE_MS,
  validateFreshExecutionSigningTiming,
} from './_r8_production_human_execution_lib.mjs';

const OUT = dirname(fileURLToPath(import.meta.url));

describe('m55 r8 independent confirmation contract (P3 + Settlement packet)', () => {
  const lib = readFileSync(join(OUT, '_r8_production_human_execution_lib.mjs'), 'utf8');
  const index = readFileSync(
    join(OUT, 'm55_r8_p3_settlement_production_execution_human_index_v1.txt'),
    'utf8',
  );

  it('prohibits local Date.now substitution for independent confirmation in handoff docs', () => {
    assert.doesNotMatch(
      lib,
      /M55_R8_INDEPENDENT_CONFIRMED_AT_MS[^\n]*Date\.now/,
      'lib handoff must not instruct Date.now for independent confirmation',
    );
    assert.doesNotMatch(
      index,
      /M55_R8_INDEPENDENT_CONFIRMED_AT_MS[^\n]*Date\.now/,
      'human index must not instruct Date.now for independent confirmation',
    );
    assert.match(lib, /PROHIBITED:.*M55_R8_INDEPENDENT_CONFIRMED_AT_MS/);
    assert.match(
      lib,
      /from Human\+GPT independent confirmation record/,
    );
    assert.match(
      index,
      /from Human\+GPT independent confirmation record/,
    );
  });

  it('requires externally supplied independent confirmation timestamp at signing', () => {
    assert.match(
      lib,
      /HOLD_FRESH_EXECUTION_INDEPENDENT_CONFIRMATION_TIMESTAMP_INVALID/,
    );
  });

  it('rejects missing independent confirmation timestamp', () => {
    const now = Date.now();
    assert.equal(
      validateFreshExecutionSigningTiming({
        proofExecutedAtMs: now - 60_000,
        independentConfirmedAtMs: undefined,
        approvalIssuedAtMs: now - 30_000,
        approvalExpiresAtMs: now + 600_000,
        now,
      }),
      'HOLD_FRESH_EXECUTION_INDEPENDENT_CONFIRMATION_TIMESTAMP_MISSING',
    );
  });

  it('rejects independent confirmation before proof capture time', () => {
    const now = Date.now();
    const proof = now - 60_000;
    assert.equal(
      validateFreshExecutionSigningTiming({
        proofExecutedAtMs: proof,
        independentConfirmedAtMs: proof - 1,
        approvalIssuedAtMs: now - 10_000,
        approvalExpiresAtMs: now + 600_000,
        now,
      }),
      'HOLD_FRESH_EXECUTION_INDEPENDENT_CONFIRMATION_BEFORE_PROOF',
    );
  });

  it('rejects stale independent confirmation relative to approval issuance', () => {
    const now = Date.now();
    const proof = now - FRESH_EXECUTION_EVIDENCE_MAX_PROOF_AGE_MS + 60_000;
    const independent = proof + 1_000;
    const issued = independent + FRESH_EXECUTION_EVIDENCE_MAX_CONFIRM_TO_ISSUE_MS + 1;
    assert.equal(
      validateFreshExecutionSigningTiming({
        proofExecutedAtMs: proof,
        independentConfirmedAtMs: independent,
        approvalIssuedAtMs: issued,
        approvalExpiresAtMs: issued + 600_000,
        now: issued + 1,
      }),
      'HOLD_FRESH_EXECUTION_INDEPENDENT_CONFIRMATION_STALE',
    );
  });

  it('rejects proof age exceeded', () => {
    const wall = 10_000_000_000_000;
    const proof = wall - FRESH_EXECUTION_EVIDENCE_MAX_PROOF_AGE_MS - 1_000;
    const issued = wall - 100;
    const independent = issued - 5_000;
    assert.equal(
      validateFreshExecutionSigningTiming({
        proofExecutedAtMs: proof,
        independentConfirmedAtMs: independent,
        approvalIssuedAtMs: issued,
        approvalExpiresAtMs: issued + 600_000,
        now: issued + 50,
      }),
      'HOLD_FRESH_EXECUTION_PROOF_AGE_EXCEEDED',
    );
  });

  it('accepts valid external confirmation timing chain', () => {
    const now = Date.now();
    const proof = now - 120_000;
    const independent = proof + 30_000;
    const issued = independent + 5_000;
    assert.equal(
      validateFreshExecutionSigningTiming({
        proofExecutedAtMs: proof,
        independentConfirmedAtMs: independent,
        approvalIssuedAtMs: issued,
        approvalExpiresAtMs: issued + 600_000,
        now: issued + 1,
      }),
      null,
    );
  });
});
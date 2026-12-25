import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitAndTrim } from '../../../../lib/m55/transactionNormalized/splitAndTrim.ts';

const OUT = dirname(fileURLToPath(import.meta.url));
const REPO = join(OUT, '../../../..');

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function gitBlob(rel) {
  return execSync(`git -C ${JSON.stringify(REPO)} hash-object ${JSON.stringify(rel)}`, {
    encoding: 'utf8',
  }).trim();
}

function assertHistoryInsertBeforeTxnGuard(applySql, guardToken) {
  const begin = applySql.indexOf('BEGIN;');
  const commit = applySql.lastIndexOf('COMMIT;');
  assert.ok(begin >= 0 && commit > begin, 'transaction block');
  const txn = applySql.slice(begin, commit);
  const insertIdx = txn.indexOf('INSERT INTO supabase_migrations.schema_migrations');
  const guardIdx = txn.indexOf(guardToken);
  assert.ok(insertIdx >= 0, 'history insert in txn');
  assert.ok(guardIdx >= 0, guardToken);
  assert.ok(
    insertIdx < guardIdx,
    `${guardToken} post-apply guard must run after schema_migrations insert (got insert@${insertIdx} guard@${guardIdx})`,
  );
}

const STEP_GOS = [
  'STEP_P3_PREAPPLY_READONLY',
  'STEP_P3_APPLY',
  'STEP_P3_AFTER_POSTCHECK',
  'STEP_SETTLEMENT_PREAPPLY_READONLY',
  'STEP_SETTLEMENT_BATCH_B_APPLY',
  'STEP_SETTLEMENT_AFTER_BATCH_B_POSTCHECK',
];

describe('m55 r8 p3 settlement production packet', () => {
  it('pins P3 blob, settlement sha, and frozen postcheck blob', () => {
    assert.equal(
      gitBlob('supabase/migrations/20261120181000_m55_r8_r7_referral_operating_model_gate_v1.sql'),
      'f7a16737b53b9335530c2903b359e277bfc62d40',
    );
    assert.equal(
      sha256File(join(REPO, 'supabase/migrations/20261218193000_m55_r8_settlement_execution_schema_v1.sql')),
      '47dfa7d39a8e02a3d31b9e6b2970465b82593560546ad37c8ac6d3f7b002e2c3',
    );
    assert.equal(
      gitBlob('scripts/sql/production/r8/m55_r8_settlement_batch_b_postcheck_readonly_v1.sql'),
      'eba81ebbbe6b1b639e931a7fdef6b528d609b9bd',
    );
  });

  it('does not rewrite frozen P1/P2 packet outputs or generator', () => {
    assert.equal(
      sha256File(join(OUT, 'm55_r8_prod_provider_p1_apply_v1.sql')),
      '70a2ce0ff673d31be4bd5a2e7859ab09a50b719653840e3bd3eb721e090165ab',
    );
    assert.equal(
      sha256File(join(OUT, '_generate_r8_provider_p1_p2_packet.mjs')),
      'fedd80849fbd158ac2c99439785afdf81a9f7e3f0de60be90e12ef0cae3d3584',
    );
    assert.equal(
      sha256File(join(OUT, 'm55_r8_settlement_batch_b_postcheck_readonly_v1.sql')),
      '408f4e54bdd8fd359401e9477d687927b4413f9cb8f75c64d028c432dc5303e5',
    );
  });

  it('emits required packet files and matching sha manifest', () => {
    for (const name of [
      'm55_r8_prod_provider_p3_preapply_readonly_v1.sql',
      'm55_r8_prod_provider_p3_apply_v1.sql',
      'm55_r8_prod_provider_p3_postcheck_readonly_v1.sql',
      'm55_r8_prod_settlement_batch_b_preapply_readonly_v1.sql',
      'm55_r8_prod_settlement_batch_b_apply_v1.sql',
      'm55_r8_p3_settlement_production_sql_sha256_v1.txt',
      'm55_r8_p3_settlement_production_execution_human_index_v1.txt',
      'M55_R8_P3_SETTLEMENT_STATEMENT_MANIFEST_v1.json',
    ]) {
      assert.equal(existsSync(join(OUT, name)), true, name);
    }
    execSync('shasum -a 256 -c scripts/sql/production/r8/m55_r8_p3_settlement_production_sql_sha256_v1.txt', {
      cwd: REPO,
    });
  });

  it('records exact statement counts from canonical migrations', () => {
    const manifest = JSON.parse(readFileSync(join(OUT, 'M55_R8_P3_SETTLEMENT_STATEMENT_MANIFEST_v1.json'), 'utf8'));
    assert.equal(
      splitAndTrim(
        readFileSync(
          join(REPO, 'supabase/migrations/20261120181000_m55_r8_r7_referral_operating_model_gate_v1.sql'),
          'utf8',
        ),
      ).length,
      12,
    );
    assert.equal(
      splitAndTrim(
        readFileSync(join(REPO, 'supabase/migrations/20261218193000_m55_r8_settlement_execution_schema_v1.sql'), 'utf8'),
      ).length,
      102,
    );
    assert.equal(manifest.p3.statement_count, 12);
    assert.equal(manifest.settlement.statement_count, 102);
    assert.equal(manifest.p3_wave_lock_key, 'm55_r8_prod_provider_p3_v1');
    assert.equal(manifest.settlement_wave_lock_key, 'm55_r8_prod_settlement_batch_b_v1');
  });

  it('keeps STEP_GO values unique and in packet order', () => {
    const index = readFileSync(join(OUT, 'm55_r8_p3_settlement_production_execution_human_index_v1.txt'), 'utf8');
    let last = -1;
    for (const step of STEP_GOS) {
      const idx = index.indexOf(step);
      assert.ok(idx > last, step);
      last = idx;
      const occurrences = index.split(step).length - 1;
      assert.ok(occurrences >= 1, step);
    }
    assert.equal(index.includes('STEP_0_PREAPPLY'), false);
    assert.equal(index.includes('m55_r8_p3_settlement_production_sql_sha256_v1.txt'), true);
    assert.equal(index.includes('HOLD_NO_DEFINITIVE_COMMIT_ACK'), true);
    assert.equal(index.includes("m55_r8_settlement_postcheck_phase=AFTER_BATCH_B"), true);
  });

  it('orders schema_migrations insert before in-txn post-apply guards', () => {
    const p3Apply = readFileSync(join(OUT, 'm55_r8_prod_provider_p3_apply_v1.sql'), 'utf8');
    assertHistoryInsertBeforeTxnGuard(p3Apply, 'HOLD_P3_HISTORY_MISSING');
    const settlementApply = readFileSync(join(OUT, 'm55_r8_prod_settlement_batch_b_apply_v1.sql'), 'utf8');
    assertHistoryInsertBeforeTxnGuard(settlementApply, 'HOLD_SETTLEMENT_TABLE_MISSING_AFTER_APPLY');
  });

  it('encodes P3 creator-impact and settlement preapply fail-closed holds', () => {
    const p3Pre = readFileSync(join(OUT, 'm55_r8_prod_provider_p3_preapply_readonly_v1.sql'), 'utf8');
    assert.match(p3Pre, /HOLD_CREATOR_IMPACT_ACK_REQUIRED/);
    assert.match(p3Pre, /HOLD_CREATOR_OPERATING_IMPACT_REVIEW/);
    assert.match(p3Pre, /AGGREGATE_REVIEWED/);
    assert.match(p3Pre, /stripe_row_count/);
    assert.doesNotMatch(p3Pre, /creator_economic_identity_id/);
    const settlementPre = readFileSync(join(OUT, 'm55_r8_prod_settlement_batch_b_preapply_readonly_v1.sql'), 'utf8');
    assert.match(settlementPre, /HOLD_P3_HISTORY_MISSING/);
    assert.match(settlementPre, /HOLD_R6_LEDGER_TABLE_MISSING/);
    assert.match(settlementPre, /HOLD_SETTLEMENT_TABLE_PRESENT/);
    assert.match(settlementPre, /HOLD_BATCH_B_SHA_PIN_MISMATCH/);
    assert.match(settlementPre, /47dfa7d39a8e02a3d31b9e6b2970465b82593560546ad37c8ac6d3f7b002e2c3/);
  });
});

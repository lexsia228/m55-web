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
const DTR_REL = 'supabase/migrations/20261227170000_m55_dtr_full_refund_rights_reconciliation_v1.sql';

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

describe('m55 pr298 dtr production packet', () => {
  it('does not modify frozen R8 settlement SQL outputs', () => {
    assert.equal(
      sha256File(join(REPO, 'scripts/sql/production/r8/m55_r8_prod_settlement_batch_b_apply_v1.sql')),
      'c7c5a9b41fece6783c3a71413e3e63bc45f17db89bea61cd721d7189e9b51a8f',
    );
  });

  it('matches manifest sha to canonical migration file', () => {
    const manifest = JSON.parse(
      readFileSync(join(OUT, 'M55_PR298_DTR_STATEMENT_MANIFEST_v1.json'), 'utf8'),
    );
    const fileSha = sha256File(join(REPO, DTR_REL));
    assert.equal(manifest.dtr.sha256, fileSha);
    assert.equal(splitAndTrim(readFileSync(join(REPO, DTR_REL), 'utf8')).length, manifest.dtr.statement_count);
  });

  it('emits sha manifest check clean', () => {
    execSync(`shasum -a 256 -c ${JSON.stringify(join(OUT, 'm55_pr298_dtr_production_sql_sha256_v1.txt'))}`, {
      cwd: REPO,
      encoding: 'utf8',
    });
  });

  it('places history insert before post-apply DTR present guard', () => {
    const applySql = readFileSync(join(OUT, 'm55_pr298_prod_dtr_full_refund_rights_apply_v1.sql'), 'utf8');
    const begin = applySql.indexOf('BEGIN;');
    const commit = applySql.lastIndexOf('COMMIT;');
    const txn = applySql.slice(begin, commit);
    const insertIdx = txn.indexOf('INSERT INTO supabase_migrations.schema_migrations');
    const guardIdx = txn.indexOf('HOLD_DTR_HISTORY_MISSING');
    assert.ok(insertIdx >= 0 && guardIdx > insertIdx);
  });
});
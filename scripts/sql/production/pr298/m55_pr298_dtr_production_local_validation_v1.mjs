#!/usr/bin/env node
/**
 * Bounded static validation for PR #298 DTR Production packet.
 */
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitAndTrim } from '../../../../lib/m55/transactionNormalized/splitAndTrim.ts';

const OUT = dirname(fileURLToPath(import.meta.url));
const REPO = join(OUT, '../../../..');
const DTR_REL = 'supabase/migrations/20261227170000_m55_dtr_full_refund_rights_reconciliation_v1.sql';
const SHA_PINS = join(OUT, 'm55_pr298_dtr_production_sql_sha256_v1.txt');
const MANIFEST = join(OUT, 'M55_PR298_DTR_STATEMENT_MANIFEST_v1.json');
const HUMAN_INDEX = join(OUT, 'm55_pr298_dtr_production_execution_human_index_v1.txt');
const SETTLEMENT_PRE_SHA = 'd5430c18664e4144309682935dc8d366317fb2d7ed745f78cb9cffa5db6b6d4b';
const SETTLEMENT_APPLY_SHA = 'c7c5a9b41fece6783c3a71413e3e63bc45f17db89bea61cd721d7189e9b51a8f';
const STEP_GOS = [
  'STEP_DTR_FULL_REFUND_PREAPPLY_READONLY',
  'STEP_DTR_FULL_REFUND_RIGHTS_APPLY',
  'STEP_DTR_FULL_REFUND_AFTER_POSTCHECK',
];

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok: Boolean(ok), detail });
}

check(
  'r8_settlement_preapply_preserved',
  sha256File(join(REPO, 'scripts/sql/production/r8/m55_r8_prod_settlement_batch_b_preapply_readonly_v1.sql')) ===
    SETTLEMENT_PRE_SHA,
);
check(
  'r8_settlement_apply_preserved',
  sha256File(join(REPO, 'scripts/sql/production/r8/m55_r8_prod_settlement_batch_b_apply_v1.sql')) ===
    SETTLEMENT_APPLY_SHA,
);

const required = [
  'm55_pr298_prod_dtr_full_refund_preapply_readonly_v1.sql',
  'm55_pr298_prod_dtr_full_refund_rights_apply_v1.sql',
  'm55_pr298_prod_dtr_full_refund_postcheck_readonly_v1.sql',
  'm55_pr298_dtr_production_sql_sha256_v1.txt',
  'm55_pr298_dtr_production_execution_human_index_v1.txt',
  'M55_PR298_DTR_STATEMENT_MANIFEST_v1.json',
];
for (const name of required) {
  check(`exists_${name}`, existsSync(join(OUT, name)));
}

if (existsSync(SHA_PINS)) {
  try {
    execSync(`shasum -a 256 -c ${JSON.stringify(SHA_PINS)}`, { cwd: REPO, encoding: 'utf8' });
    check('sha_manifest_check', true);
  } catch (err) {
    check('sha_manifest_check', false, String(err.stdout || err.message));
  }
}

const dtrSha = sha256File(join(REPO, DTR_REL));
const dtrCount = splitAndTrim(readFileSync(join(REPO, DTR_REL), 'utf8')).length;

if (existsSync(MANIFEST)) {
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  check('manifest_dtr_sha', manifest.dtr?.sha256 === dtrSha, manifest.dtr?.sha256);
  check('manifest_statement_count', manifest.dtr?.statement_count === dtrCount, String(manifest.dtr?.statement_count));
  check('manifest_apply_go', manifest.apply_go === 'DTR_FULL_REFUND_RIGHTS_V1');
}

const pre = existsSync(join(OUT, 'm55_pr298_prod_dtr_full_refund_preapply_readonly_v1.sql'))
  ? readFileSync(join(OUT, 'm55_pr298_prod_dtr_full_refund_preapply_readonly_v1.sql'), 'utf8')
  : '';
check('preapply_readonly', pre.includes('BEGIN READ ONLY;'));
check('preapply_dtr_absent', pre.includes('HOLD_DTR_HISTORY_PRESENT'));
check('preapply_duplicate_groups', pre.includes('HOLD_GRANT_PURCHASE_DUPLICATE_GROUPS'));
check('preapply_wallet_floor', pre.includes(String(16)));

const apply = existsSync(join(OUT, 'm55_pr298_prod_dtr_full_refund_rights_apply_v1.sql'))
  ? readFileSync(join(OUT, 'm55_pr298_prod_dtr_full_refund_rights_apply_v1.sql'), 'utf8')
  : '';
check('apply_wave_lock', apply.includes("hashtext('m55_pr298_dtr_full_refund_rights_v1')"));
check('apply_go', apply.includes('DTR_FULL_REFUND_RIGHTS_V1'));
check('apply_commit', apply.includes('\nCOMMIT;\n'));
check('apply_fence_off_guard', apply.includes('HOLD_WRITE_FENCE_NOT_OFF'));

const post = existsSync(join(OUT, 'm55_pr298_prod_dtr_full_refund_postcheck_readonly_v1.sql'))
  ? readFileSync(join(OUT, 'm55_pr298_prod_dtr_full_refund_postcheck_readonly_v1.sql'), 'utf8')
  : '';
check('postcheck_verdict', post.includes('M55_PR298_DTR_FULL_REFUND_POSTCHECK_VERDICT: PASS'));

const mig = readFileSync(join(REPO, DTR_REL), 'utf8');
check('migration_production_contract_header', mig.includes('m55.pr298.dtr.packet.v1'));
check('migration_no_local_only_ban', !mig.includes('Local migration only'));

if (existsSync(HUMAN_INDEX)) {
  const index = readFileSync(HUMAN_INDEX, 'utf8');
  check('human_index_pr298_sha_pins', index.includes('m55_pr298_dtr_production_sql_sha256_v1.txt'));
  for (const s of STEP_GOS) {
    check(`human_step_${s}`, index.includes(s));
  }
  check('human_index_drain_probe', index.includes('m55_pr298_post_deploy_legacy_writer_drain_probe_v1.sql'));
}

const failed = checks.filter((c) => !c.ok);
if (failed.length) {
  console.error('M55_PR298_DTR_LOCAL_VALIDATION_FAIL');
  for (const f of failed) {
    console.error(`${f.name}: ${f.detail}`);
  }
  process.exit(1);
}
console.log('M55_PR298_DTR_LOCAL_VALIDATION_PASS', checks.length);
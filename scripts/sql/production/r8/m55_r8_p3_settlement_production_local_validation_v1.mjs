#!/usr/bin/env node
/**
 * Bounded static validation for the P3 + Settlement Production packet.
 * Disposable Batch-B replay is out of scope and must not run from this script.
 */
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitAndTrim } from '../../../../lib/m55/transactionNormalized/splitAndTrim.ts';

const OUT = dirname(fileURLToPath(import.meta.url));
const REPO = join(OUT, '../../../..');
const SHA_PINS = join(OUT, 'm55_r8_p3_settlement_production_sql_sha256_v1.txt');
const HUMAN_INDEX = join(OUT, 'm55_r8_p3_settlement_production_execution_human_index_v1.txt');
const MANIFEST = join(OUT, 'M55_R8_P3_SETTLEMENT_STATEMENT_MANIFEST_v1.json');
const P3_REL = 'supabase/migrations/20261120181000_m55_r8_r7_referral_operating_model_gate_v1.sql';
const SETTLEMENT_REL = 'supabase/migrations/20261218193000_m55_r8_settlement_execution_schema_v1.sql';
const POSTCHECK_REL = 'scripts/sql/production/r8/m55_r8_settlement_batch_b_postcheck_readonly_v1.sql';
const P3_BLOB = 'f7a16737b53b9335530c2903b359e277bfc62d40';
const SETTLEMENT_SHA = '47dfa7d39a8e02a3d31b9e6b2970465b82593560546ad37c8ac6d3f7b002e2c3';
const POSTCHECK_BLOB = '8e8e9e91612544b424120750cab25dd7722d438e';
const STEP_GOS = [
  'STEP_P3_PREAPPLY_READONLY',
  'STEP_P3_APPLY',
  'STEP_P3_AFTER_POSTCHECK',
  'STEP_SETTLEMENT_PREAPPLY_READONLY',
  'STEP_SETTLEMENT_BATCH_B_APPLY',
  'STEP_SETTLEMENT_AFTER_BATCH_B_POSTCHECK',
];
const PRESERVED = {
  'scripts/sql/production/r8/m55_r8_prod_provider_p1_p2_preapply_readonly_v1.sql':
    '002d1521abf03ef755edcd206ce239762115646d6bc21d4c4f83ab9e1c9aa63b',
  'scripts/sql/production/r8/m55_r8_prod_provider_p1_apply_v1.sql':
    '70a2ce0ff673d31be4bd5a2e7859ab09a50b719653840e3bd3eb721e090165ab',
  'scripts/sql/production/r8/m55_r8_prod_provider_p2_apply_v1.sql':
    'd797065916815daafb3139e8fd001e82ceb7325999449189e9ea385e50a958d6',
  'scripts/sql/production/r8/m55_r8_prod_provider_p1_p2_postcheck_readonly_v1.sql':
    '41ead558d2ee83ec70641449f71760d379793a80d98854bfec6024c39a4e03f5',
  'scripts/sql/production/r8/m55_r8_prod_provider_p1_p2_execution_human_index_v1.txt':
    '68f83a429ff42f9eef8bd7e46a1fa9e5daa42c9ee5a541ff8282417f71d81b5a',
  'scripts/sql/production/r8/m55_r8_prod_provider_p1_p2_sql_sha256_v1.txt':
    'ca2324f7abcd9a8243cc36e2975b0babfee18d6d83c748b2556b65d611d0ad70',
  'scripts/sql/production/r8/M55_R8_PROVIDER_P1_P2_STATEMENT_MANIFEST_v1.json':
    'c7bce237bc8111c703c76d457b6cafc4ea72ed2c2391245b2a2b700314c98641',
  'scripts/sql/production/r8/_generate_r8_provider_p1_p2_packet.mjs':
    'fedd80849fbd158ac2c99439785afdf81a9f7e3f0de60be90e12ef0cae3d3584',
  [POSTCHECK_REL]: 'c4a571549a91e3dfbe00d1e307e64d83c6325e111e2f909e06c9a338f24213bf',
};

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function gitBlob(rel) {
  return execSync(`git -C ${JSON.stringify(REPO)} hash-object ${JSON.stringify(rel)}`, {
    encoding: 'utf8',
  }).trim();
}

const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok: Boolean(ok), detail });
}

const generatorSrc = readFileSync(join(OUT, '_generate_r8_p3_settlement_production_packet.mjs'), 'utf8');
check(
  'no_batch_b_disposable_replay',
  !/\bdocker\b/.test(generatorSrc) &&
    !generatorSrc.includes('m55_r8_settlement_batch_b_local_validation_v1.mjs') &&
    !generatorSrc.includes('m55_r8_disposable_pg_'),
);

check('p3_git_blob_pin', gitBlob(P3_REL) === P3_BLOB, gitBlob(P3_REL));
check('settlement_sha256_pin', sha256File(join(REPO, SETTLEMENT_REL)) === SETTLEMENT_SHA);
check('settlement_postcheck_blob_pin', gitBlob(POSTCHECK_REL) === POSTCHECK_BLOB, gitBlob(POSTCHECK_REL));

for (const [rel, expected] of Object.entries(PRESERVED)) {
  const actual = sha256File(join(REPO, rel));
  check(`preserved_${rel.split('/').pop()}`, actual === expected, actual);
}

const required = [
  'm55_r8_prod_provider_p3_preapply_readonly_v1.sql',
  'm55_r8_prod_provider_p3_apply_v1.sql',
  'm55_r8_prod_provider_p3_postcheck_readonly_v1.sql',
  'm55_r8_prod_settlement_batch_b_preapply_readonly_v1.sql',
  'm55_r8_prod_settlement_batch_b_apply_v1.sql',
  'm55_r8_p3_settlement_production_sql_sha256_v1.txt',
  'm55_r8_p3_settlement_production_execution_human_index_v1.txt',
  'M55_R8_P3_SETTLEMENT_STATEMENT_MANIFEST_v1.json',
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

const p3Count = splitAndTrim(readFileSync(join(REPO, P3_REL), 'utf8')).length;
const settlementCount = splitAndTrim(readFileSync(join(REPO, SETTLEMENT_REL), 'utf8')).length;
check('p3_statement_count_12', p3Count === 12, String(p3Count));
check('settlement_statement_count_102', settlementCount === 102, String(settlementCount));

if (existsSync(MANIFEST)) {
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  check('manifest_p3_statement_count', manifest.p3?.statement_count === 12, String(manifest.p3?.statement_count));
  check(
    'manifest_settlement_statement_count',
    manifest.settlement?.statement_count === 102,
    String(manifest.settlement?.statement_count),
  );
  check('manifest_p3_blob', manifest.p3?.git_blob_sha1 === P3_BLOB);
  check('manifest_settlement_sha', manifest.settlement?.sha256 === SETTLEMENT_SHA);
  check('manifest_p3_wave_lock', manifest.p3_wave_lock_key === 'm55_r8_prod_provider_p3_v1');
  check('manifest_settlement_wave_lock', manifest.settlement_wave_lock_key === 'm55_r8_prod_settlement_batch_b_v1');
}

if (existsSync(HUMAN_INDEX)) {
  const index = readFileSync(HUMAN_INDEX, 'utf8');
  const found = [...index.matchAll(/STEP_[A-Z0-9_]+/g)].map((m) => m[0]);
  const packetSteps = found.filter((s) => STEP_GOS.includes(s) || s.startsWith('STEP_P3_') || s.startsWith('STEP_SETTLEMENT_'));
  const unique = new Set(packetSteps);
  check('step_go_unique', unique.size === STEP_GOS.length && STEP_GOS.every((s) => unique.has(s)));
  const orderIdx = STEP_GOS.map((s) => index.indexOf(`stepGo: '${s}'`) >= 0 ? index.indexOf(s) : index.indexOf(s));
  let ordered = true;
  for (let i = 1; i < STEP_GOS.length; i += 1) {
    if (index.indexOf(STEP_GOS[i]) <= index.indexOf(STEP_GOS[i - 1])) ordered = false;
  }
  check('step_go_order', ordered, orderIdx.join(','));
  check('human_index_uses_own_sha_manifest', index.includes('m55_r8_p3_settlement_production_sql_sha256_v1.txt'));
  check('human_index_reuses_settlement_postcheck', index.includes('m55_r8_settlement_batch_b_postcheck_readonly_v1.sql'));
  check('human_index_commit_ack', index.includes('HOLD_NO_DEFINITIVE_COMMIT_ACK'));
  check('no_p1_p2_step_go', !index.includes('STEP_0_PREAPPLY') && !index.includes('STEP_1_P1_APPLY'));
}

const p3Pre = existsSync(join(OUT, 'm55_r8_prod_provider_p3_preapply_readonly_v1.sql'))
  ? readFileSync(join(OUT, 'm55_r8_prod_provider_p3_preapply_readonly_v1.sql'), 'utf8')
  : '';
check('p3_preapply_ack_hold', p3Pre.includes('HOLD_CREATOR_IMPACT_ACK_REQUIRED'));
check('p3_preapply_operating_hold', p3Pre.includes('HOLD_CREATOR_OPERATING_IMPACT_REVIEW'));
check('p3_preapply_ack_value', p3Pre.includes('AGGREGATE_REVIEWED'));
check('p3_preapply_aggregate_only', p3Pre.includes('stripe_row_count') && p3Pre.includes('link_state_count') && p3Pre.includes('tax_profile_count'));
check('p3_preapply_readonly', p3Pre.includes('BEGIN READ ONLY;'));

const p3Apply = existsSync(join(OUT, 'm55_r8_prod_provider_p3_apply_v1.sql'))
  ? readFileSync(join(OUT, 'm55_r8_prod_provider_p3_apply_v1.sql'), 'utf8')
  : '';
check('p3_apply_wave_lock', p3Apply.includes("hashtext('m55_r8_prod_provider_p3_v1')"));
check('p3_apply_history_insert', p3Apply.includes("INSERT INTO supabase_migrations.schema_migrations"));
check('p3_apply_commit', /\nCOMMIT;\n?$/.test(p3Apply) || p3Apply.includes('\nCOMMIT;\n'));
if (p3Apply) {
  const begin = p3Apply.indexOf('BEGIN;');
  const commit = p3Apply.lastIndexOf('COMMIT;');
  const txn = begin >= 0 && commit > begin ? p3Apply.slice(begin, commit) : '';
  const insertIdx = txn.indexOf('INSERT INTO supabase_migrations.schema_migrations');
  const guardIdx = txn.indexOf('HOLD_P3_HISTORY_MISSING');
  check('p3_apply_history_before_post_guard', insertIdx >= 0 && guardIdx > insertIdx, `${insertIdx},${guardIdx}`);
}

const settlementPre = existsSync(join(OUT, 'm55_r8_prod_settlement_batch_b_preapply_readonly_v1.sql'))
  ? readFileSync(join(OUT, 'm55_r8_prod_settlement_batch_b_preapply_readonly_v1.sql'), 'utf8')
  : '';
check('settlement_preapply_p3_required', settlementPre.includes('HOLD_P3_HISTORY_MISSING'));
check('settlement_preapply_r6', settlementPre.includes('HOLD_R6_LEDGER_TABLE_MISSING'));
check('settlement_preapply_tables_absent', settlementPre.includes('HOLD_SETTLEMENT_TABLE_PRESENT'));
check('settlement_preapply_sha_pin', settlementPre.includes(SETTLEMENT_SHA));

const settlementApply = existsSync(join(OUT, 'm55_r8_prod_settlement_batch_b_apply_v1.sql'))
  ? readFileSync(join(OUT, 'm55_r8_prod_settlement_batch_b_apply_v1.sql'), 'utf8')
  : '';
check('settlement_apply_wave_lock', settlementApply.includes("hashtext('m55_r8_prod_settlement_batch_b_v1')"));
check('settlement_apply_history_insert', settlementApply.includes('20261218193000'));
if (settlementApply) {
  const begin = settlementApply.indexOf('BEGIN;');
  const commit = settlementApply.lastIndexOf('COMMIT;');
  const txn = begin >= 0 && commit > begin ? settlementApply.slice(begin, commit) : '';
  const insertIdx = txn.indexOf('INSERT INTO supabase_migrations.schema_migrations');
  const guardIdx = txn.indexOf('HOLD_SETTLEMENT_TABLE_MISSING_AFTER_APPLY');
  check(
    'settlement_apply_history_before_post_guard',
    insertIdx >= 0 && guardIdx > insertIdx,
    `${insertIdx},${guardIdx}`,
  );
}

const failed = checks.filter((c) => !c.ok);
for (const c of checks) {
  console.log(`${c.ok ? 'PASS' : 'FAIL'} ${c.name}${c.detail ? ` ${c.detail}` : ''}`);
}
if (failed.length) {
  console.error(`HOLD_STATIC_VALIDATION_FAILED count=${failed.length}`);
  process.exit(1);
}
console.log('M55_R8_P3_SETTLEMENT_STATIC_VALIDATION_PASS');

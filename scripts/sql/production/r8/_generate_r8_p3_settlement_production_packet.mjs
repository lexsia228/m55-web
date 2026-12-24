#!/usr/bin/env node
/**
 * P3 + Settlement Batch-B Production apply packet.
 * Reuses P1/P2 atomic apply, history recording, Human index gates, and COMMIT ACK.
 * Does not rewrite P1/P2 generator outputs. Settlement postcheck SQL is packet-pinned.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitAndTrim } from '../../../../lib/m55/transactionNormalized/splitAndTrim.ts';
import { statementSha256 } from '../../../../lib/m55/transactionNormalized/statementStream.ts';
import {
  PRODUCTION_REF,
  FRESH_EXECUTION_EVIDENCE_DOMAIN,
  configureHumanExecutionLib,
  sha256File,
  humanFreshExecutionEvidenceSigningProcedureBlock,
  humanStepBlock,
} from './_r8_production_human_execution_lib.mjs';

const OUT = dirname(fileURLToPath(import.meta.url));
const REPO = join(OUT, '../../../..');
const PATCH = 'm55.r8.p3-settlement.packet.v1';
const SHA_PINS_NAME = 'm55_r8_p3_settlement_production_sql_sha256_v1.txt';
const SHA_PINS_REL = `scripts/sql/production/r8/${SHA_PINS_NAME}`;
const P1_APPLY_REL = 'scripts/sql/production/r8/m55_r8_prod_provider_p1_apply_v1.sql';
const P1_APPLY_SHA256_PIN = '70a2ce0ff673d31be4bd5a2e7859ab09a50b719653840e3bd3eb721e090165ab';
const SETTLEMENT_POSTCHECK_REL =
  'scripts/sql/production/r8/m55_r8_settlement_batch_b_postcheck_readonly_v1.sql';
const SETTLEMENT_POSTCHECK_BLOB = 'eba81ebbbe6b1b639e931a7fdef6b528d609b9bd';
const SETTLEMENT_SHA256_PIN = '47dfa7d39a8e02a3d31b9e6b2970465b82593560546ad37c8ac6d3f7b002e2c3';
const P3_WAVE_LOCK = 'm55_r8_prod_provider_p3_v1';
const SETTLEMENT_WAVE_LOCK = 'm55_r8_prod_settlement_batch_b_v1';
const P1_VERSION = '20261029000000';
const P2_VERSION = '20261120180000';
const RPC_WAVE_VERSIONS = ['20261113153000', '20261119160000', '20261119170000'];
const CREATOR_IMPACT_ACK = 'AGGREGATE_REVIEWED';
const KNOWN_SAFE_LINK_STATES = [
  'NOT_STARTED',
  'ACCOUNT_STUB',
  'ONBOARDING_LINK_ISSUED',
  'PROVIDER_DETAILS_SUBMITTED',
  'PAYOUTS_CAPABILITY_ACTIVE',
  'BLOCKED',
  'ERROR',
];
const SETTLEMENT_TABLES = [
  'm55_r8_payout_batches_v1',
  'm55_r8_payout_instructions_v1',
  'm55_r8_payout_batch_lines_v1',
  'm55_r8_payout_fee_charges_v1',
  'm55_r8_payout_attempts_v1',
  'm55_r8_provider_settlement_events_v1',
  'm55_r8_platform_liquidity_funding_sources_v1',
  'm55_r8_platform_liquidity_coverage_v1',
  'm55_r8_platform_liquidity_reservations_v1',
  'm55_r8_japanese_bank_calendar_days_v1',
];
const R7_ISSUE_SIG = 'public.m55_r7_creator_referral_issue_or_get_v1(uuid,uuid,uuid,text)';
const R7_ROTATE_SIG = 'public.m55_r7_creator_referral_rotate_v1(uuid,uuid,uuid,uuid,text)';
const P3_LOCKED_SIG =
  'public.m55_r8_provider_referral_readiness_locked_v1(uuid,text,text,jsonb,timestamptz,boolean)';
const P3_MET_SIG = 'public.m55_r8_provider_referral_readiness_met_v1(uuid)';
const SNAPSHOT_GREEN_SIG = 'public.m55_r8_snapshot_fields_green_v1(jsonb)';

const P3 = {
  version: '20261120181000',
  name: 'm55_r8_r7_referral_operating_model_gate_v1',
  relPath: 'supabase/migrations/20261120181000_m55_r8_r7_referral_operating_model_gate_v1.sql',
  gitBlob: 'f7a16737b53b9335530c2903b359e277bfc62d40',
};
const SETTLEMENT = {
  version: '20261218193000',
  name: 'm55_r8_settlement_execution_schema_v1',
  relPath: 'supabase/migrations/20261218193000_m55_r8_settlement_execution_schema_v1.sql',
  sha256: SETTLEMENT_SHA256_PIN,
};

const STEP_GOS = [
  'STEP_P3_PREAPPLY_READONLY',
  'STEP_P3_APPLY',
  'STEP_P3_AFTER_POSTCHECK',
  'STEP_SETTLEMENT_PREAPPLY_READONLY',
  'STEP_SETTLEMENT_BATCH_B_APPLY',
  'STEP_SETTLEMENT_AFTER_BATCH_B_POSTCHECK',
];

configureHumanExecutionLib({ repo: REPO, shaPinsRel: SHA_PINS_REL });

function pgQuote(s) {
  return "'" + s.replace(/'/g, "''") + "'";
}

function fnOid(sig) {
  return `to_regprocedure(${pgQuote(sig)})`;
}

function gitBlobSha1(relFromRepoRoot) {
  return execSync(`git -C ${JSON.stringify(REPO)} hash-object ${JSON.stringify(relFromRepoRoot)}`, {
    encoding: 'utf8',
  }).trim();
}

function md5Hex(text) {
  return createHash('md5').update(text, 'utf8').digest('hex');
}

function emitExecStatement(stmt) {
  const trimmed = stmt.trimEnd();
  return trimmed.endsWith(';') ? trimmed : `${trimmed};`;
}

function assertCanonicalInputs() {
  const p3Blob = gitBlobSha1(P3.relPath);
  if (p3Blob !== P3.gitBlob) {
    throw new Error(`HOLD_GIT_BLOB_MISMATCH ${P3.relPath} expected=${P3.gitBlob} actual=${p3Blob}`);
  }
  const settlementSha = sha256File(join(REPO, SETTLEMENT.relPath));
  if (settlementSha !== SETTLEMENT.sha256) {
    throw new Error(
      `HOLD_SETTLEMENT_SHA256_MISMATCH ${SETTLEMENT.relPath} expected=${SETTLEMENT.sha256} actual=${settlementSha}`,
    );
  }
  const postBlob = gitBlobSha1(SETTLEMENT_POSTCHECK_REL);
  if (postBlob !== SETTLEMENT_POSTCHECK_BLOB) {
    throw new Error(
      `HOLD_SETTLEMENT_POSTCHECK_BLOB_MISMATCH expected=${SETTLEMENT_POSTCHECK_BLOB} actual=${postBlob}`,
    );
  }
  const p1ApplySha = sha256File(join(REPO, P1_APPLY_REL));
  if (p1ApplySha !== P1_APPLY_SHA256_PIN) {
    throw new Error(
      `HOLD_P1_APPLY_GUARD_SOURCE_SHA256_MISMATCH expected=${P1_APPLY_SHA256_PIN} actual=${p1ApplySha}`,
    );
  }
}

function sliceGuardsFromP1Apply() {
  const p = join(REPO, P1_APPLY_REL);
  if (sha256File(p) !== P1_APPLY_SHA256_PIN) {
    throw new Error('HOLD_P1_APPLY_GUARD_SOURCE_SHA256_MISMATCH_AT_SLICE');
  }
  const text = readFileSync(p, 'utf8');
  const identityStart = text.indexOf('DO $$\nBEGIN\n  IF current_database()');
  const historyStart = text.indexOf('DO $$\nDECLARE\n  cols text[];');
  const historyEnd = text.indexOf('\nDO $$\nDECLARE\n  v_present text[];', historyStart);
  if (identityStart < 0 || historyStart < 0 || historyEnd < 0) {
    throw new Error('HOLD_P1_APPLY_GUARD_SLICE_MARKERS_MISSING');
  }
  return {
    identity: text.slice(identityStart, historyStart).trimEnd(),
    historySchema: text.slice(historyStart, historyEnd).trimEnd(),
  };
}

function waveLockGuard(lockKey, version) {
  return `
SELECT pg_advisory_xact_lock(hashtext(${pgQuote(lockKey)}));
LOCK TABLE supabase_migrations.schema_migrations IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(version)}) THEN
    RAISE EXCEPTION 'HOLD_VERSION_ALREADY_APPLIED';
  END IF;
END $$;`;
}

function historyInsert(version, name, statements) {
  const elems = statements.map((s) => `${pgQuote(s)}::text`).join(',\n    ');
  return `
INSERT INTO supabase_migrations.schema_migrations (version, statements, name)
VALUES (
  ${pgQuote(version)},
  ARRAY[
    ${elems}
  ]::text[],
  ${pgQuote(name)}
);`;
}

function verifyHumanExecutionGates(applyGo) {
  return `
SELECT set_config('m55.r8.provider.apply_go', :'m55_r8_provider_apply_go', false);
SELECT set_config('m55.r8.provider.execution.binding_gate', :'m55_r8_provider_binding_gate', false);
SELECT set_config('m55.r8.provider.binding_evidence_ref', :'m55_r8_provider_binding_evidence_ref', false);
SELECT set_config('m55.r8.provider.target_ref', :'m55_r8_provider_target_ref', false);
DO $$
BEGIN
  IF current_setting('m55.r8.provider.execution.binding_gate', true) IS DISTINCT FROM 'RESOLVED' THEN
    RAISE EXCEPTION 'HOLD_BINDING_GATE_UNPROVEN';
  END IF;
  IF current_setting('m55.r8.provider.binding_evidence_ref', true) IS NULL
     OR length(btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) = 0 THEN
    RAISE EXCEPTION 'HOLD_BINDING_EVIDENCE_REF_UNSET';
  END IF;
  IF position('<' IN btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) > 0
     OR position('>' IN btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) > 0
     OR btrim(current_setting('m55.r8.provider.binding_evidence_ref', true)) IN (
       '<BINDING_CLOSE_EVIDENCE_ID>',
       '<INDEPENDENT_BINDING_CLOSE_EVIDENCE_ID>'
     ) THEN
    RAISE EXCEPTION 'HOLD_BINDING_EVIDENCE_PLACEHOLDER_UNSUBSTITUTED';
  END IF;
  IF btrim(current_setting('m55.r8.provider.binding_evidence_ref', true)) IN (
       'RESOLVED', 'UNKNOWN', 'YES', 'TRUE', '1'
     )
     OR btrim(current_setting('m55.r8.provider.binding_evidence_ref', true)) LIKE 'LOCAL_%'
     OR length(btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) < 16 THEN
    RAISE EXCEPTION 'HOLD_BINDING_EVIDENCE_REF_NOT_INDEPENDENT_CITATION';
  END IF;
  IF current_setting('m55.r8.provider.target_ref', true) IS DISTINCT FROM ${pgQuote(PRODUCTION_REF)} THEN
    RAISE EXCEPTION 'HOLD_TARGET_REF_MISMATCH';
  END IF;
  IF current_setting('m55.r8.provider.apply_go', true) IS DISTINCT FROM ${pgQuote(applyGo)} THEN
    RAISE EXCEPTION 'HOLD_APPLY_GO_MISSING_OR_MISMATCH';
  END IF;
END $$;`;
}

function verifyHumanPreapplyGatesHeader({ includeCreatorImpactAck = false, includeSettlementSha = false } = {}) {
  const extraSets = [];
  if (includeCreatorImpactAck) {
    extraSets.push(
      `SELECT set_config('m55.r8.p3.creator_impact_ack', :'m55_r8_p3_creator_impact_ack', false);`,
    );
  }
  if (includeSettlementSha) {
    extraSets.push(
      `SELECT set_config('m55.r8.settlement.batch_b_sha256_expected', :'m55_r8_settlement_batch_b_sha256_expected', false);`,
    );
  }
  return `
SELECT set_config('m55.r8.provider.execution.binding_gate', :'m55_r8_provider_binding_gate', false);
SELECT set_config('m55.r8.provider.binding_evidence_ref', :'m55_r8_provider_binding_evidence_ref', false);
SELECT set_config('m55.r8.provider.target_ref', :'m55_r8_provider_target_ref', false);
${extraSets.join('\n')}
DO $$
BEGIN
  IF current_setting('m55.r8.provider.execution.binding_gate', true) IS DISTINCT FROM 'RESOLVED' THEN
    RAISE EXCEPTION 'HOLD_BINDING_GATE_UNPROVEN';
  END IF;
  IF current_setting('m55.r8.provider.binding_evidence_ref', true) IS NULL
     OR length(btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) = 0 THEN
    RAISE EXCEPTION 'HOLD_BINDING_EVIDENCE_REF_UNSET';
  END IF;
  IF position('<' IN btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) > 0
     OR position('>' IN btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) > 0
     OR btrim(current_setting('m55.r8.provider.binding_evidence_ref', true)) IN (
       '<BINDING_CLOSE_EVIDENCE_ID>',
       '<INDEPENDENT_BINDING_CLOSE_EVIDENCE_ID>'
     ) THEN
    RAISE EXCEPTION 'HOLD_BINDING_EVIDENCE_PLACEHOLDER_UNSUBSTITUTED';
  END IF;
  IF btrim(current_setting('m55.r8.provider.binding_evidence_ref', true)) IN (
       'RESOLVED', 'UNKNOWN', 'YES', 'TRUE', '1'
     )
     OR btrim(current_setting('m55.r8.provider.binding_evidence_ref', true)) LIKE 'LOCAL_%'
     OR length(btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) < 16 THEN
    RAISE EXCEPTION 'HOLD_BINDING_EVIDENCE_REF_NOT_INDEPENDENT_CITATION';
  END IF;
  IF current_setting('m55.r8.provider.target_ref', true) IS DISTINCT FROM ${pgQuote(PRODUCTION_REF)} THEN
    RAISE EXCEPTION 'HOLD_TARGET_REF_MISMATCH';
  END IF;
END $$;`;
}

function verifyRpcAndProviderWavePresent() {
  return `
DO $$
DECLARE
  v_present text[];
  v_need text[] := ARRAY[${RPC_WAVE_VERSIONS.map(pgQuote).join(', ')}]::text[];
BEGIN
  SELECT coalesce(array_agg(m.version ORDER BY m.version), ARRAY[]::text[])
    INTO v_present
    FROM supabase_migrations.schema_migrations m
   WHERE m.version = ANY (v_need);
  IF v_present IS DISTINCT FROM v_need THEN
    RAISE EXCEPTION 'HOLD_RPC_WAVE_HISTORY_INCOMPLETE present=% need=%', v_present, v_need;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(P1_VERSION)}) THEN
    RAISE EXCEPTION 'HOLD_P1_HISTORY_MISSING';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(P2_VERSION)}) THEN
    RAISE EXCEPTION 'HOLD_P2_HISTORY_MISSING';
  END IF;
  IF to_regclass('public.m55_r8_stripe_connected_accounts_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_P1_STRIPE_TABLE_MISSING';
  END IF;
  IF to_regclass('public.m55_r8_creator_tax_profiles_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_P1_TAX_TABLE_MISSING';
  END IF;
  IF ${fnOid(SNAPSHOT_GREEN_SIG)} IS NULL THEN
    RAISE EXCEPTION 'HOLD_P2_SNAPSHOT_GREEN_MISSING';
  END IF;
  IF ${fnOid(R7_ISSUE_SIG)} IS NULL OR ${fnOid(R7_ROTATE_SIG)} IS NULL THEN
    RAISE EXCEPTION 'HOLD_R7_PREREQUISITE_RPC_MISSING';
  END IF;
END $$;`;
}

function verifyP3Absent() {
  return `
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(P3.version)}) THEN
    RAISE EXCEPTION 'HOLD_P3_HISTORY_PRESENT';
  END IF;
  IF ${fnOid(P3_MET_SIG)} IS NOT NULL OR ${fnOid(P3_LOCKED_SIG)} IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_P3_READINESS_RPC_PRESENT';
  END IF;
END $$;`;
}

function verifyP3Present() {
  return `
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(P3.version)}) THEN
    RAISE EXCEPTION 'HOLD_P3_HISTORY_MISSING';
  END IF;
  IF ${fnOid(P3_MET_SIG)} IS NULL THEN
    RAISE EXCEPTION 'HOLD_P3_READINESS_MET_MISSING';
  END IF;
  IF ${fnOid(P3_LOCKED_SIG)} IS NULL THEN
    RAISE EXCEPTION 'HOLD_P3_READINESS_LOCKED_MISSING';
  END IF;
END $$;`;
}

function settlementTablesAbsentSql() {
  return SETTLEMENT_TABLES.map(
    (t) => `  IF to_regclass(${pgQuote(`public.${t}`)}) IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_SETTLEMENT_TABLE_PRESENT: ${t}';
  END IF;`,
  ).join('\n');
}

function verifySettlementAbsent() {
  return `
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(SETTLEMENT.version)}) THEN
    RAISE EXCEPTION 'HOLD_SETTLEMENT_HISTORY_PRESENT';
  END IF;
${settlementTablesAbsentSql()}
END $$;`;
}

function verifyR6LedgerPresent() {
  return `
DO $$
BEGIN
  IF to_regclass('public.m55_r6_commission_ledger_events') IS NULL THEN
    RAISE EXCEPTION 'HOLD_R6_LEDGER_TABLE_MISSING';
  END IF;
END $$;`;
}

function verifySettlementShaPin() {
  return `
DO $$
BEGIN
  IF current_setting('m55.r8.settlement.batch_b_sha256_expected', true)
     IS DISTINCT FROM ${pgQuote(SETTLEMENT_SHA256_PIN)} THEN
    RAISE EXCEPTION 'HOLD_BATCH_B_SHA_PIN_MISMATCH';
  END IF;
END $$;`;
}

function creatorImpactAggregateSql() {
  const safe = KNOWN_SAFE_LINK_STATES.map(pgQuote).join(', ');
  return `
SELECT count(*)::bigint AS stripe_row_count
  FROM public.m55_r8_stripe_connected_accounts_v1;
SELECT link_state, count(*)::bigint AS link_state_count
  FROM public.m55_r8_stripe_connected_accounts_v1
 GROUP BY link_state
 ORDER BY link_state;
SELECT payee_type, invoice_registration_status, withholding_classification, count(*)::bigint AS tax_profile_count
  FROM public.m55_r8_creator_tax_profiles_v1
 GROUP BY payee_type, invoice_registration_status, withholding_classification
 ORDER BY payee_type, invoice_registration_status, withholding_classification;
DO $$
DECLARE
  v_unsafe bigint;
  v_green_fail bigint := 0;
  r record;
  v_green boolean;
BEGIN
  SELECT count(*) INTO v_unsafe
    FROM public.m55_r8_stripe_connected_accounts_v1 a
   WHERE a.link_state IS NULL
      OR a.link_state NOT IN (${safe});
  IF v_unsafe <> 0 THEN
    RAISE EXCEPTION 'HOLD_CREATOR_OPERATING_IMPACT_REVIEW';
  END IF;
  FOR r IN
    SELECT a.last_provider_snapshot
      FROM public.m55_r8_stripe_connected_accounts_v1 a
  LOOP
    BEGIN
      v_green := public.m55_r8_snapshot_fields_green_v1(r.last_provider_snapshot);
      IF v_green IS NULL THEN
        v_green_fail := v_green_fail + 1;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_green_fail := v_green_fail + 1;
    END;
  END LOOP;
  IF v_green_fail <> 0 THEN
    RAISE EXCEPTION 'HOLD_CREATOR_OPERATING_IMPACT_REVIEW';
  END IF;
  IF current_setting('m55.r8.p3.creator_impact_ack', true) IS DISTINCT FROM ${pgQuote(CREATOR_IMPACT_ACK)} THEN
    RAISE EXCEPTION 'HOLD_CREATOR_IMPACT_ACK_REQUIRED';
  END IF;
END $$;`;
}

function verifyPredecessorHistoryPack(version, name, statements) {
  const md5Checks = statements
    .map(
      (s, i) => `  IF md5(coalesce((SELECT m.statements[${i + 1}] FROM supabase_migrations.schema_migrations m WHERE m.version = ${pgQuote(version)}), '')) IS DISTINCT FROM
     ${pgQuote(md5Hex(s))} THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT${i + 1}_MD5';
  END IF;`,
    )
    .join('\n');
  return `
DO $$
DECLARE
  v_name text;
  v_len int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(version)}) THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_MISSING: ${version}';
  END IF;
  SELECT m.name, coalesce(array_length(m.statements, 1), 0)
    INTO v_name, v_len
    FROM supabase_migrations.schema_migrations m WHERE m.version = ${pgQuote(version)};
  IF v_name IS DISTINCT FROM ${pgQuote(name)} THEN RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_NAME'; END IF;
  IF v_len IS DISTINCT FROM ${statements.length} THEN RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT_COUNT'; END IF;
${md5Checks}
END $$;`;
}

function buildMigrationApply(pack, { waveLock, applyGo, preludeSql, postApplySql, extraHeaderSql = '' }) {
  const abs = join(REPO, pack.relPath);
  const sql = readFileSync(abs, 'utf8');
  const statements = splitAndTrim(sql);
  const guards = sliceGuardsFromP1Apply();
  const pinLine = pack.gitBlob
    ? `-- wave_lock=${waveLock} git_blob=${pack.gitBlob}`
    : `-- wave_lock=${waveLock} sha256=${pack.sha256}`;
  const body = [
    `-- M55 R8 P3/Settlement apply (Human-operated) ${PATCH}`,
    `-- version=${pack.version} name=${pack.name} statements=${statements.length}`,
    pinLine,
    `-- Requires psql -v m55_r8_provider_binding_gate=RESOLVED -v m55_r8_provider_target_ref=${PRODUCTION_REF} -v m55_r8_provider_apply_go=${applyGo}`,
    `\\set ON_ERROR_STOP on`,
    extraHeaderSql,
    verifyHumanExecutionGates(applyGo),
    `BEGIN;`,
    `SET LOCAL lock_timeout = '5s';`,
    `SET LOCAL statement_timeout = '600s';`,
    waveLockGuard(waveLock, pack.version),
    guards.identity,
    guards.historySchema,
    verifyRpcAndProviderWavePresent(),
    preludeSql || '',
    ...statements.map((s, i) => `-- statement ${i + 1} sha256 ${statementSha256(s)}\n${emitExecStatement(s)}`),
    // History row must exist before post-apply guards that reference schema_migrations (P3 present checks).
    historyInsert(pack.version, pack.name, statements),
    postApplySql || '',
    `COMMIT;`,
    ``,
  ].join('\n');
  return {
    body,
    statements,
    manifest: {
      version: pack.version,
      name: pack.name,
      relPath: pack.relPath,
      git_blob_sha1: pack.gitBlob || gitBlobSha1(pack.relPath),
      sha256: pack.sha256 || sha256File(abs),
      statement_count: statements.length,
      statement_sha256: statements.map(statementSha256),
    },
  };
}

function buildP3PreapplySql() {
  const guards = sliceGuardsFromP1Apply();
  return `-- READ ONLY pre-apply P3 provider operating-model gate (fail-closed) ${PATCH}
-- Requires: psql -v m55_r8_provider_binding_gate=RESOLVED -v m55_r8_provider_target_ref=${PRODUCTION_REF} -v m55_r8_p3_creator_impact_ack=${CREATOR_IMPACT_ACK}
-- Binding must be proven out-of-band; postgres/postgres alone is not Production proof.
-- Creator impact is aggregate counts only; no row-level creator identifiers.
\\set ON_ERROR_STOP on
${verifyHumanPreapplyGatesHeader({ includeCreatorImpactAck: true })}
BEGIN READ ONLY;
SELECT current_database(), current_user, pg_is_in_recovery();
SHOW transaction_read_only;
${guards.identity}
${guards.historySchema}
${verifyRpcAndProviderWavePresent()}
${verifyP3Absent()}
${verifySettlementAbsent()}
${creatorImpactAggregateSql()}
ROLLBACK;
`;
}

function buildP3ApplyInterruptedStateReadonlySql() {
  const guards = sliceGuardsFromP1Apply();
  return `-- READ ONLY — post-failed P3 apply tx probe (expect full rollback; not preapply replay) ${PATCH}
-- Requires: psql ${humanBindVarsPlaceholder()} (binding_gate=RESOLVED)
\\set ON_ERROR_STOP on
BEGIN READ ONLY;
SELECT current_database(), current_user, pg_is_in_recovery();
SHOW transaction_read_only;
${guards.identity}
${guards.historySchema}
${verifyRpcAndProviderWavePresent()}
${verifyP3Absent()}
${verifySettlementAbsent()}
DO $$
BEGIN
  RAISE NOTICE 'M55_R8_P3_APPLY_INTERRUPTED_STATE_PROBE: PASS (P3 absent; no committed apply wave)';
END $$;
ROLLBACK;
`;
}

function humanBindVarsPlaceholder() {
  return `-v m55_r8_provider_binding_gate=RESOLVED -v m55_r8_provider_binding_evidence_ref="$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" -v m55_r8_provider_target_ref=${PRODUCTION_REF}`;
}

function buildP3PostcheckSql(p3Pack) {
  return `-- READ ONLY postcheck P3 provider operating-model gate ${PATCH}
-- Invoke: psql -v m55_r8_p3_postcheck_phase=AFTER_P3 -f ...
\\set ON_ERROR_STOP on
SELECT set_config('m55.r8.p3.postcheck.phase', :'m55_r8_p3_postcheck_phase', false);
BEGIN READ ONLY;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.p3.postcheck.phase', true);
BEGIN
  IF v_phase IS NULL OR length(trim(v_phase)) = 0 THEN
    RAISE EXCEPTION 'HOLD_POSTCHECK_PHASE_UNSET';
  END IF;
  IF v_phase IS DISTINCT FROM 'AFTER_P3' THEN
    RAISE EXCEPTION 'HOLD_POSTCHECK_PHASE_INVALID: %', v_phase;
  END IF;
END $$;

${verifyRpcAndProviderWavePresent()}
${verifyP3Present()}
${verifySettlementAbsent()}
${verifyPredecessorHistoryPack(p3Pack.manifest.version, p3Pack.manifest.name, p3Pack.statements)}

DO $$
BEGIN
  RAISE NOTICE 'M55_R8_POSTCHECK_VERDICT: PASS phase=%', current_setting('m55.r8.p3.postcheck.phase', true);
END $$;
ROLLBACK;
`;
}

function buildSettlementPreapplySql() {
  const guards = sliceGuardsFromP1Apply();
  return `-- READ ONLY pre-apply Settlement Batch-B (fail-closed) ${PATCH}
-- Requires: psql -v m55_r8_provider_binding_gate=RESOLVED -v m55_r8_provider_target_ref=${PRODUCTION_REF} -v m55_r8_settlement_batch_b_sha256_expected=${SETTLEMENT_SHA256_PIN}
-- Binding must be proven out-of-band; postgres/postgres alone is not Production proof.
\\set ON_ERROR_STOP on
${verifyHumanPreapplyGatesHeader({ includeSettlementSha: true })}
BEGIN READ ONLY;
SELECT current_database(), current_user, pg_is_in_recovery();
SHOW transaction_read_only;
${guards.identity}
${guards.historySchema}
${verifySettlementShaPin()}
${verifyRpcAndProviderWavePresent()}
${verifyP3Present()}
${verifyR6LedgerPresent()}
${verifySettlementAbsent()}
ROLLBACK;
`;
}

assertCanonicalInputs();

const p3Pack = buildMigrationApply(P3, {
  waveLock: P3_WAVE_LOCK,
  applyGo: 'P3',
  preludeSql: `
${verifyP3Absent()}
${verifySettlementAbsent()}`,
  postApplySql: verifyP3Present(),
});

const settlementPack = buildMigrationApply(SETTLEMENT, {
  waveLock: SETTLEMENT_WAVE_LOCK,
  applyGo: 'SETTLEMENT_BATCH_B',
  extraHeaderSql: `SELECT set_config('m55.r8.settlement.batch_b_sha256_expected', :'m55_r8_settlement_batch_b_sha256_expected', false);`,
  preludeSql: `
${verifySettlementShaPin()}
${verifyP3Present()}
${verifyR6LedgerPresent()}
${verifySettlementAbsent()}`,
  postApplySql: `
DO $$
BEGIN
  IF ${SETTLEMENT_TABLES.map((t) => `to_regclass(${pgQuote(`public.${t}`)}) IS NULL`).join('\n     OR ')} THEN
    RAISE EXCEPTION 'HOLD_SETTLEMENT_TABLE_MISSING_AFTER_APPLY';
  END IF;
END $$;`,
});

const paths = {
  p3Preapply: join(OUT, 'm55_r8_prod_provider_p3_preapply_readonly_v1.sql'),
  p3Apply: join(OUT, 'm55_r8_prod_provider_p3_apply_v1.sql'),
  p3Postcheck: join(OUT, 'm55_r8_prod_provider_p3_postcheck_readonly_v1.sql'),
  p3InterruptedProbe: join(OUT, 'm55_r8_prod_provider_p3_apply_interrupted_state_readonly_v1.sql'),
  settlementPreapply: join(OUT, 'm55_r8_prod_settlement_batch_b_preapply_readonly_v1.sql'),
  settlementApply: join(OUT, 'm55_r8_prod_settlement_batch_b_apply_v1.sql'),
  manifest: join(OUT, 'M55_R8_P3_SETTLEMENT_STATEMENT_MANIFEST_v1.json'),
  shaPins: join(OUT, SHA_PINS_NAME),
  humanIndex: join(OUT, 'm55_r8_p3_settlement_production_execution_human_index_v1.txt'),
};

mkdirSync(OUT, { recursive: true });
writeFileSync(paths.p3Preapply, buildP3PreapplySql());
writeFileSync(paths.p3Apply, p3Pack.body);
writeFileSync(paths.p3Postcheck, buildP3PostcheckSql(p3Pack));
writeFileSync(paths.p3InterruptedProbe, buildP3ApplyInterruptedStateReadonlySql());
writeFileSync(paths.settlementPreapply, buildSettlementPreapplySql());
writeFileSync(paths.settlementApply, settlementPack.body);
writeFileSync(
  paths.manifest,
  JSON.stringify(
    {
      schema: 'm55.r8.p3-settlement-statement-manifest.v1',
      packet_patch: PATCH,
      p3_wave_lock_key: P3_WAVE_LOCK,
      settlement_wave_lock_key: SETTLEMENT_WAVE_LOCK,
      production_execution_gate: 'SERVER_SIDE_BINDING_MUST_NOT_BE_UNKNOWN',
      sha_bind_working_directory: 'repository_root',
      production_target_ref: PRODUCTION_REF,
      settlement_postcheck: {
        relPath: SETTLEMENT_POSTCHECK_REL,
        git_blob_sha1: SETTLEMENT_POSTCHECK_BLOB,
      },
      p3: p3Pack.manifest,
      settlement: settlementPack.manifest,
      step_go: STEP_GOS,
    },
    null,
    2,
  ) + '\n',
);

const shaFiles = [
  'm55_r8_prod_provider_p3_preapply_readonly_v1.sql',
  'm55_r8_prod_provider_p3_apply_v1.sql',
  'm55_r8_prod_provider_p3_apply_interrupted_state_readonly_v1.sql',
  'm55_r8_prod_provider_p3_postcheck_readonly_v1.sql',
  'm55_r8_prod_settlement_batch_b_preapply_readonly_v1.sql',
  'm55_r8_prod_settlement_batch_b_apply_v1.sql',
  'm55_r8_settlement_batch_b_postcheck_readonly_v1.sql',
];
const shaBlock = shaFiles
  .map((name) => `${sha256File(join(OUT, name))}  scripts/sql/production/r8/${name}`)
  .join('\n');
writeFileSync(
  paths.shaPins,
  `# P3/Settlement SQL SHA-256 (bind before Production execution) ${PATCH}\n# sha_bind_working_directory: repository_root\n# Run from repository root:\n#   shasum -a 256 -c ${SHA_PINS_REL}\n# binding_gate=RESOLVED alone is insufficient; binding_evidence_ref must cite independent close evidence.\n${shaBlock}\n`,
);

const humanBindVars = `-v m55_r8_provider_binding_gate=RESOLVED -v m55_r8_provider_binding_evidence_ref="$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" -v m55_r8_provider_target_ref=${PRODUCTION_REF}`;

writeFileSync(
  paths.humanIndex,
  `# M55 R8 P3 + Settlement — Human execution index ${PATCH}
${humanFreshExecutionEvidenceSigningProcedureBlock()}
# Historical binding close remains pinned to deployment dpl_6qjkR9SVoPUki24ujDUFBABGtZru and is not current Production proof.
# Fresh execution evidence uses scripts/production/m55_r8_runtime_binding_proof.ts with Human Ed25519 signed approval (domain ${FRESH_EXECUTION_EVIDENCE_DOMAIN}); not Production server issuance.
# Fresh authoritative Production metadata and independent Human/GPT confirmation are required immediately before each Production step.
# binding_evidence_ref is a citation of independent close evidence; the typed string is not proof.
# Unsubstituted placeholders, RESOLVED, arbitrary strings, and self-declared booleans are not binding proof.
# Historical close consumption is not Production preapply or apply approval.
# SQL gates: binding_gate + binding_evidence_ref + target_ref + per-step apply_go.
# Hash check failure must stop the step (exit 1) before acquire/psql.
# Acquire script SHA256 is verified before source; acquire retains runtime identity/host/ref/CA pin checks.
# Prerequisite: P1/P2 CLOSED. Order is P3 then Settlement Batch-B. PRODUCTION_CASH_ACTIVATION remains false.
# Each step is a separate Human EXECUTE session. Do not continue after SHA mismatch.
# STEP_GO values are unique to this packet and are not P1/P2 STEP_0..STEP_4 values.
#
# Step P3 preapply (readonly; creator impact aggregates + ACK):
${humanStepBlock({
    mode: 'readonly',
    appName: 'm55_r8_provider_p3_preapply',
    psqlVars: `${humanBindVars} -v m55_r8_p3_creator_impact_ack="$M55_R8_P3_CREATOR_IMPACT_ACK"`,
    sqlFile: 'm55_r8_prod_provider_p3_preapply_readonly_v1.sql',
    expectCommit: false,
    expectPostcheckPass: false,
    stepGo: 'STEP_P3_PREAPPLY_READONLY',
  })}
#
# Step P3 apply (mutate — separate Human apply GO):
${humanStepBlock({
    mode: 'apply',
    appName: 'm55_r8_provider_p3_apply',
    psqlVars: `${humanBindVars} -v m55_r8_provider_apply_go=P3`,
    sqlFile: 'm55_r8_prod_provider_p3_apply_v1.sql',
    expectCommit: true,
    expectPostcheckPass: false,
    stepGo: 'STEP_P3_APPLY',
  })}
#
# Step P3 AFTER postcheck (readonly):
${humanStepBlock({
    mode: 'readonly',
    appName: 'm55_r8_provider_p3_postcheck_after_p3',
    psqlVars: '-v m55_r8_p3_postcheck_phase=AFTER_P3',
    sqlFile: 'm55_r8_prod_provider_p3_postcheck_readonly_v1.sql',
    expectCommit: false,
    expectPostcheckPass: true,
    postcheckVerdict: 'M55_R8_POSTCHECK_VERDICT: PASS',
    stepGo: 'STEP_P3_AFTER_POSTCHECK',
  })}
#
# Step Settlement preapply (readonly):
${humanStepBlock({
    mode: 'readonly',
    appName: 'm55_r8_settlement_batch_b_preapply',
    psqlVars: `${humanBindVars} -v m55_r8_settlement_batch_b_sha256_expected=${SETTLEMENT_SHA256_PIN}`,
    sqlFile: 'm55_r8_prod_settlement_batch_b_preapply_readonly_v1.sql',
    expectCommit: false,
    expectPostcheckPass: false,
    stepGo: 'STEP_SETTLEMENT_PREAPPLY_READONLY',
  })}
#
# Step Settlement Batch-B apply (mutate — separate Human apply GO):
${humanStepBlock({
    mode: 'apply',
    appName: 'm55_r8_settlement_batch_b_apply',
    psqlVars: `${humanBindVars} -v m55_r8_provider_apply_go=SETTLEMENT_BATCH_B -v m55_r8_settlement_batch_b_sha256_expected=${SETTLEMENT_SHA256_PIN}`,
    sqlFile: 'm55_r8_prod_settlement_batch_b_apply_v1.sql',
    expectCommit: true,
    expectPostcheckPass: false,
    stepGo: 'STEP_SETTLEMENT_BATCH_B_APPLY',
  })}
#
# Step Settlement AFTER_BATCH_B postcheck (readonly; reuse frozen postcheck SQL):
${humanStepBlock({
    mode: 'readonly',
    appName: 'm55_r8_settlement_batch_b_postcheck_after_batch_b',
    psqlVars: `-v m55_r8_settlement_postcheck_phase=AFTER_BATCH_B -v m55_r8_settlement_batch_b_sha256_expected=${SETTLEMENT_SHA256_PIN}`,
    sqlFile: 'm55_r8_settlement_batch_b_postcheck_readonly_v1.sql',
    expectCommit: false,
    expectPostcheckPass: true,
    postcheckVerdict: 'M55_R8_SETTLEMENT_BATCH_B_POSTCHECK_VERDICT: PASS',
    stepGo: 'STEP_SETTLEMENT_AFTER_BATCH_B_POSTCHECK',
  })}
#
# Bounded local validation: node scripts/sql/production/r8/m55_r8_p3_settlement_production_local_validation_v1.mjs
`,
);

console.log('p3_settlement_packet_generated', OUT);
console.log('p3_statements', p3Pack.manifest.statement_count);
console.log('settlement_statements', settlementPack.manifest.statement_count);

#!/usr/bin/env node
/**
 * PR #298 DTR full-refund rights — Production apply packet.
 * Reuses R8 P1 apply guards, connection acquire, and Human execution gate patterns.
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
  humanShaGate,
  humanProductionBindingGate,
} from '../r8/_r8_production_human_execution_lib.mjs';

const OUT = dirname(fileURLToPath(import.meta.url));
const REPO = join(OUT, '../../../..');
const PATCH = 'm55.pr298.dtr.packet.v1';
const SHA_PINS_NAME = 'm55_pr298_dtr_production_sql_sha256_v1.txt';
const SHA_PINS_REL = `scripts/sql/production/pr298/${SHA_PINS_NAME}`;
const ACQUIRE_REL = 'scripts/sql/production/r8/m55_r8_prod_execution_connection_acquire_v1.sh';
const P1_APPLY_REL = 'scripts/sql/production/r8/m55_r8_prod_provider_p1_apply_v1.sql';
const P1_APPLY_SHA256_PIN = '70a2ce0ff673d31be4bd5a2e7859ab09a50b719653840e3bd3eb721e090165ab';

const WAVE_LOCK = 'm55_pr298_dtr_full_refund_rights_v1';
const APPLY_GO = 'DTR_FULL_REFUND_RIGHTS_V1';
const PREDECESSOR_VERSION = '20261218193000';
const PREDECESSOR_NAME = 'm55_r8_settlement_execution_schema_v1';

const DTR = {
  version: '20261227170000',
  name: 'm55_dtr_full_refund_rights_reconciliation_v1',
  relPath: 'supabase/migrations/20261227170000_m55_dtr_full_refund_rights_reconciliation_v1.sql',
};

const STEP_GOS = [
  'STEP_DTR_FULL_REFUND_PREAPPLY_READONLY',
  'STEP_DTR_FULL_REFUND_RIGHTS_APPLY',
  'STEP_DTR_FULL_REFUND_AFTER_POSTCHECK',
];

const PRODUCTION_WALLET_FLOOR = 16;
const PRODUCTION_LEDGER_FLOOR = 39;

const DTR_TABLES = [
  'm55_dtr_full_refund_charge_observations_v1',
  'm55_dtr_full_refund_rights_reconciliations_v1',
  'm55_dtr_full_refund_grant_revocations_v1',
  'm55_dtr_wallet_runtime_v1',
];

const DTR_CORE_RPC_SIGS = [
  'public.m55_dtr_saved_report_fulfill_v1(text,text,text,text,text)',
  'public.m55_dtr_wallet_spendable_count_v1(uuid)',
  'public.m55_dtr_full_refund_rights_reconcile_v1(text,text,text,text)',
  'public.m55_dtr_saved_report_wallet_grant_v1(text,text,text,text,text)',
  'public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(text,text)',
  'public.m55_dtr_activate_wallet_write_fence_v1(interval)',
  'public.m55_dtr_deactivate_wallet_write_fence_v1()',
];

const HISTORY_TAIL = [
  '20260914000000',
  '20260919000000',
  '20260920000000',
  '20260921000000',
  '20260922000000',
  '20260923000000',
  '20260924000000',
  '20260927000000',
  '20260927100000',
  '20260927200000',
  '20261008000000',
  '20261029000000',
  '20261113153000',
  '20261119160000',
  '20261119170000',
  '20261120180000',
  '20261120181000',
  PREDECESSOR_VERSION,
  DTR.version,
];

configureHumanExecutionLib({ repo: REPO, shaPinsRel: SHA_PINS_REL });

function pgQuote(s) {
  return `'${String(s).replace(/'/g, "''")}'`;
}

function fnOid(sig) {
  return `to_regprocedure(${pgQuote(sig)})`;
}

function gitBlobSha1(rel) {
  return execSync(`git -C ${JSON.stringify(REPO)} hash-object ${JSON.stringify(rel)}`, {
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
  const p1ApplySha = sha256File(join(REPO, P1_APPLY_REL));
  if (p1ApplySha !== P1_APPLY_SHA256_PIN) {
    throw new Error(`HOLD_P1_APPLY_GUARD_SOURCE_SHA256_MISMATCH expected=${P1_APPLY_SHA256_PIN} actual=${p1ApplySha}`);
  }
}

function sliceGuardsFromP1Apply() {
  const p = join(REPO, P1_APPLY_REL);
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
     OR position('>' IN btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) > 0 THEN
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

function verifyHumanPreapplyGatesHeader(includeDtrSha) {
  const extra = includeDtrSha
    ? `SELECT set_config('m55.pr298.dtr.sha256_expected', :'m55_pr298_dtr_sha256_expected', false);\n`
    : '';
  return `
SELECT set_config('m55.r8.provider.execution.binding_gate', :'m55_r8_provider_binding_gate', false);
SELECT set_config('m55.r8.provider.binding_evidence_ref', :'m55_r8_provider_binding_evidence_ref', false);
SELECT set_config('m55.r8.provider.target_ref', :'m55_r8_provider_target_ref', false);
${extra}DO $$
BEGIN
  IF current_setting('m55.r8.provider.execution.binding_gate', true) IS DISTINCT FROM 'RESOLVED' THEN
    RAISE EXCEPTION 'HOLD_BINDING_GATE_UNPROVEN';
  END IF;
  IF current_setting('m55.r8.provider.binding_evidence_ref', true) IS NULL
     OR length(btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) = 0 THEN
    RAISE EXCEPTION 'HOLD_BINDING_EVIDENCE_REF_UNSET';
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

function verifyDtrShaPin(sha256) {
  return `
DO $$
BEGIN
  IF current_setting('m55.pr298.dtr.sha256_expected', true) IS DISTINCT FROM ${pgQuote(sha256)} THEN
    RAISE EXCEPTION 'HOLD_DTR_SHA_PIN_MISMATCH';
  END IF;
END $$;`;
}

function verifyPredecessorSettlementPresent() {
  return `
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(PREDECESSOR_VERSION)}
  ) THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_SETTLEMENT_MISSING';
  END IF;
END $$;`;
}

function verifyDtrAbsent() {
  const tablesAbsent = DTR_TABLES.map(
    (t) => `  IF to_regclass(${pgQuote(`public.${t}`)}) IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_PRESENT: ${t}';
  END IF;`,
  ).join('\n');
  return `
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(DTR.version)}) THEN
    RAISE EXCEPTION 'HOLD_DTR_HISTORY_PRESENT';
  END IF;
${tablesAbsent}
  IF (SELECT count(*)::int FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname LIKE 'm55_dtr_%') <> 0 THEN
    RAISE EXCEPTION 'HOLD_DTR_FUNCTIONS_PRESENT_BEFORE_APPLY';
  END IF;
END $$;`;
}

function verifyDtrPresent() {
  const tablesPresent = DTR_TABLES.map(
    (t) => `  IF to_regclass(${pgQuote(`public.${t}`)}) IS NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_MISSING: ${t}';
  END IF;`,
  ).join('\n');
  const rpcPresent = DTR_CORE_RPC_SIGS.map(
    (s) => `  IF ${fnOid(s)} IS NULL THEN RAISE EXCEPTION 'HOLD_DTR_RPC_MISSING: ${s}'; END IF;`,
  ).join('\n');
  return `
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(DTR.version)}) THEN
    RAISE EXCEPTION 'HOLD_DTR_HISTORY_MISSING';
  END IF;
${tablesPresent}
${rpcPresent}
  IF (SELECT count(*)::int FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname LIKE 'm55_dtr_%') < 10 THEN
    RAISE EXCEPTION 'HOLD_DTR_FUNCTION_COUNT_LOW';
  END IF;
END $$;`;
}

function verifyR6EvidencePresent() {
  return `
DO $$
BEGIN
  IF to_regclass('public.m55_r6_purchase_money_evidence') IS NULL
     OR to_regclass('public.m55_r6_refund_economic_evidence') IS NULL THEN
    RAISE EXCEPTION 'HOLD_R6_EVIDENCE_TABLES_MISSING';
  END IF;
END $$;`;
}

function verifyBaselineRelations() {
  const rels = [
    'reply_ticket_wallets',
    'reply_wallet_ledgers',
    'entitlements',
    'entitlement_rights',
    'one_time_fulfillments',
    'stripe_events',
  ];
  return `
DO $$
BEGIN
${rels.map((t) => `  IF to_regclass(${pgQuote(`public.${t}`)}) IS NULL THEN RAISE EXCEPTION 'HOLD_BASELINE_RELATION_MISSING: ${t}'; END IF;`).join('\n')}
END $$;`;
}

function verifyProductionDataFloors() {
  return `
DO $$
DECLARE
  v_w int;
  v_l int;
BEGIN
  SELECT count(*)::int INTO v_w FROM public.reply_ticket_wallets;
  SELECT count(*)::int INTO v_l FROM public.reply_wallet_ledgers;
  IF v_w < ${PRODUCTION_WALLET_FLOOR} THEN
    RAISE EXCEPTION 'HOLD_WALLET_COUNT_BELOW_PRODUCTION_FLOOR got=% need>=%', v_w, ${PRODUCTION_WALLET_FLOOR};
  END IF;
  IF v_l < ${PRODUCTION_LEDGER_FLOOR} THEN
    RAISE EXCEPTION 'HOLD_LEDGER_COUNT_BELOW_PRODUCTION_FLOOR got=% need>=%', v_l, ${PRODUCTION_LEDGER_FLOOR};
  END IF;
END $$;`;
}

function verifyGrantPurchaseDuplicateGroupsZero() {
  return `
DO $$
DECLARE
  v_dup bigint;
BEGIN
  SELECT count(*) INTO v_dup
    FROM (
      SELECT wallet_id, stripe_checkout_session_id, event_type, COALESCE(product_key, ''), count(*) AS c
        FROM public.reply_wallet_ledgers
       WHERE event_type IN ('included_grant', 'purchase_grant')
         AND stripe_checkout_session_id IS NOT NULL
       GROUP BY 1, 2, 3, 4
      HAVING count(*) > 1
    ) d;
  IF v_dup <> 0 THEN
    RAISE EXCEPTION 'HOLD_GRANT_PURCHASE_DUPLICATE_GROUPS: %', v_dup;
  END IF;
END $$;`;
}

function verifyFenceOff() {
  return `
DO $$
DECLARE
  v text;
BEGIN
  SELECT value INTO v FROM public.m55_dtr_wallet_runtime_v1 WHERE key = 'write_fence_enforced';
  IF v IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'HOLD_WRITE_FENCE_NOT_OFF: %', coalesce(v, '<null>');
  END IF;
END $$;`;
}

function verifyServiceRoleDtrTableGrants() {
  return `
DO $$
BEGIN
  IF has_table_privilege('service_role', 'public.m55_dtr_full_refund_charge_observations_v1', 'SELECT') IS NOT TRUE
     OR has_table_privilege('service_role', 'public.m55_dtr_full_refund_rights_reconciliations_v1', 'SELECT') IS NOT TRUE
     OR has_table_privilege('service_role', 'public.m55_dtr_full_refund_grant_revocations_v1', 'SELECT') IS NOT TRUE THEN
    RAISE EXCEPTION 'HOLD_DTR_SERVICE_ROLE_GRANTS';
  END IF;
END $$;`;
}

function verifyMigrationHistoryTail(includeDtr) {
  const versions = includeDtr ? HISTORY_TAIL : HISTORY_TAIL.filter((v) => v !== DTR.version);
  return `
DO $$
DECLARE
  v_missing text[];
BEGIN
  SELECT array_agg(e ORDER BY e) INTO v_missing
    FROM unnest(ARRAY[${versions.map(pgQuote).join(', ')}]::text[]) AS e
   WHERE NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations m WHERE m.version = e);
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_MIGRATION_HISTORY_TAIL_MISSING: %', v_missing;
  END IF;
END $$;`;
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

function buildMigrationApply(dtrSha256) {
  const abs = join(REPO, DTR.relPath);
  const sql = readFileSync(abs, 'utf8');
  const statements = splitAndTrim(sql);
  const guards = sliceGuardsFromP1Apply();
  const body = [
    `-- M55 PR #298 DTR apply (Human-operated) ${PATCH}`,
    `-- version=${DTR.version} name=${DTR.name} statements=${statements.length}`,
    `-- wave_lock=${WAVE_LOCK} sha256=${dtrSha256}`,
    `\\set ON_ERROR_STOP on`,
    `SELECT set_config('m55.pr298.dtr.sha256_expected', :'m55_pr298_dtr_sha256_expected', false);`,
    verifyHumanExecutionGates(APPLY_GO),
    `BEGIN;`,
    `SET LOCAL lock_timeout = '5s';`,
    `SET LOCAL statement_timeout = '1800s';`,
    waveLockGuard(WAVE_LOCK, DTR.version),
    guards.identity,
    guards.historySchema,
    verifyPredecessorSettlementPresent(),
    verifyDtrAbsent(),
    verifyDtrShaPin(dtrSha256),
    ...statements.map((s, i) => `-- statement ${i + 1} sha256 ${statementSha256(s)}\n${emitExecStatement(s)}`),
    historyInsert(DTR.version, DTR.name, statements),
    verifyDtrPresent(),
    verifyFenceOff(),
    `COMMIT;`,
    ``,
  ].join('\n');
  return { body, statements, sha256: dtrSha256 };
}

function buildPreapplySql(dtrSha256) {
  const guards = sliceGuardsFromP1Apply();
  return `-- READ ONLY pre-apply DTR full-refund rights (fail-closed) ${PATCH}
-- Requires: psql -v m55_r8_provider_binding_gate=RESOLVED -v m55_r8_provider_target_ref=${PRODUCTION_REF} -v m55_pr298_dtr_sha256_expected=${dtrSha256}
\\set ON_ERROR_STOP on
${verifyHumanPreapplyGatesHeader(true)}
BEGIN READ ONLY;
SELECT current_database(), current_user, pg_is_in_recovery();
SHOW transaction_read_only;
${guards.identity}
${guards.historySchema}
${verifyDtrShaPin(dtrSha256)}
${verifyPredecessorSettlementPresent()}
${verifyBaselineRelations()}
${verifyR6EvidencePresent()}
${verifyProductionDataFloors()}
${verifyGrantPurchaseDuplicateGroupsZero()}
${verifyDtrAbsent()}
ROLLBACK;
`;
}

function buildPostcheckSql(dtrSha256) {
  return `-- READ ONLY postcheck — DTR full-refund rights (PR #298) ${PATCH}
-- Invoke: psql -v m55_pr298_dtr_postcheck_phase=AFTER_DTR_FULL_REFUND_RIGHTS -v m55_pr298_dtr_sha256_expected=${dtrSha256} -f ...
\\set ON_ERROR_STOP on
SELECT set_config('m55.pr298.dtr.postcheck.phase', :'m55_pr298_dtr_postcheck_phase', false);
SELECT set_config('m55.pr298.dtr.sha256_expected', :'m55_pr298_dtr_sha256_expected', false);
BEGIN READ ONLY;

DO $$
DECLARE
  v_phase text := current_setting('m55.pr298.dtr.postcheck.phase', true);
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_DTR_FULL_REFUND_RIGHTS' THEN
    RAISE EXCEPTION 'HOLD_POSTCHECK_PHASE_INVALID: %', coalesce(v_phase, '<null>');
  END IF;
END $$;

${verifyDtrShaPin(dtrSha256)}
${verifyMigrationHistoryTail(true)}
DO $$
DECLARE
  v_name text;
BEGIN
  SELECT m.name INTO v_name FROM supabase_migrations.schema_migrations m WHERE m.version = ${pgQuote(DTR.version)};
  IF v_name IS DISTINCT FROM ${pgQuote(DTR.name)} THEN
    RAISE EXCEPTION 'HOLD_DTR_MIGRATION_NAME: %', coalesce(v_name, '<null>');
  END IF;
END $$;
${verifyDtrPresent()}
${verifyFenceOff()}
${verifyServiceRoleDtrTableGrants()}
${verifyProductionDataFloors()}
${verifyGrantPurchaseDuplicateGroupsZero()}

DO $$
BEGIN
  RAISE NOTICE 'M55_PR298_DTR_FULL_REFUND_POSTCHECK_VERDICT: PASS phase=%', current_setting('m55.pr298.dtr.postcheck.phase', true);
END $$;
ROLLBACK;
`;
}

function buildInterruptedProbeSql() {
  const guards = sliceGuardsFromP1Apply();
  return `-- READ ONLY — post-failed DTR apply tx probe (expect full rollback) ${PATCH}
\\set ON_ERROR_STOP on
BEGIN READ ONLY;
${guards.identity}
${verifyPredecessorSettlementPresent()}
${verifyDtrAbsent()}
DO $$
BEGIN
  RAISE NOTICE 'M55_PR298_DTR_APPLY_INTERRUPTED_STATE_PROBE: PASS';
END $$;
ROLLBACK;
`;
}

/** PR #298 SQL under pr298/; connection acquire stays on r8/. */
function humanPr298StepBlock({
  mode,
  appName,
  psqlVars,
  sqlFile,
  expectCommit,
  expectPostcheckPass,
  postcheckVerdict,
  stepGo,
}) {
  const ack = expectCommit
    ? `if ! grep -E '^COMMIT$' "$LOG_FILE" >/dev/null; then
  m55_r8_prod_preserve_step_evidence "$LOG_FILE" "HOLD_NO_DEFINITIVE_COMMIT_ACK" || true
  printf 'HOLD_NO_DEFINITIVE_COMMIT_ACK\\n' >&2
  exit 3
fi`
    : '';
  const post = expectPostcheckPass
    ? `if ! grep -E '${postcheckVerdict || 'M55_PR298_DTR_FULL_REFUND_POSTCHECK_VERDICT: PASS'}' "$LOG_FILE" >/dev/null; then
  m55_r8_prod_preserve_step_evidence "$LOG_FILE" "HOLD_POSTCHECK_VERDICT_NOT_PASS" || true
  printf 'HOLD_POSTCHECK_VERDICT_NOT_PASS\\n' >&2
  exit 4
fi`
    : '';
  return `${humanShaGate()}
${humanProductionBindingGate(stepGo)}
PR298_SQL="$(git rev-parse --show-toplevel)/scripts/sql/production/pr298"
SQL_BASE="$(git rev-parse --show-toplevel)/scripts/sql/production/r8"
PSQL_BIN="/opt/homebrew/opt/libpq/bin/psql"
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE PGSSLROOTCERT PGPASSFILE
unset M55_R8_CONNECTION_SYNTAX_PROBE M55_R8_TEST_HARNESS M55_R8_PASSFILE M55_R8_PASSFILE_OWNED M55_R8_CA_FILE M55_R8_PSQL_CONN_ARGS M55_R8_PGOPTIONS
umask 077
source "$SQL_BASE/m55_r8_prod_execution_connection_acquire_v1.sh"
if ! m55_r8_prod_reject_inherited_connection_state; then
  exit 6
fi
LOG_FILE="$(mktemp -t m55_pr298_step.XXXXXX)" || { printf 'HOLD_LOG_MKTEMP_FAILED\\n' >&2; exit 8; }
chmod 600 "$LOG_FILE" || true
cleanup_step() {
  m55_r8_prod_finalize_step_cleanup || true
  rm -f -- "$LOG_FILE"
}
trap cleanup_step EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP
if ! m55_r8_prod_acquire_pg_connection ${mode} ${appName}; then
  printf 'HOLD_CREDENTIAL_ACQUISITION_FAILED\\n' >&2
  exit 5
fi
set +e
set -o pipefail
if [[ -n "\${M55_R8_PGOPTIONS:-}" ]]; then
  env -i PATH="/opt/homebrew/opt/libpq/bin:/usr/bin:/bin" \\
    PGPASSFILE="$M55_R8_PASSFILE" \\
    PGSSLROOTCERT="$M55_R8_CA_FILE" \\
    PGOPTIONS="$M55_R8_PGOPTIONS" \\
    "$PSQL_BIN" -X -w -v ON_ERROR_STOP=1 --pset=pager=off \\
    "$M55_R8_PSQL_CONN_ARGS" ${psqlVars} \\
    -f "$PR298_SQL/${sqlFile}" \\
    2>&1 | tee "$LOG_FILE"
else
  env -i PATH="/opt/homebrew/opt/libpq/bin:/usr/bin:/bin" \\
    PGPASSFILE="$M55_R8_PASSFILE" \\
    PGSSLROOTCERT="$M55_R8_CA_FILE" \\
    "$PSQL_BIN" -X -w -v ON_ERROR_STOP=1 --pset=pager=off \\
    "$M55_R8_PSQL_CONN_ARGS" ${psqlVars} \\
    -f "$PR298_SQL/${sqlFile}" \\
    2>&1 | tee "$LOG_FILE"
fi
_m55_r8_pipestatus=("\${PIPESTATUS[@]}")
PSQL_EXIT="\${_m55_r8_pipestatus[0]:-99}"
TEE_EXIT="\${_m55_r8_pipestatus[1]:-99}"
set -e
if [[ "$PSQL_EXIT" -ne 0 || "$TEE_EXIT" -ne 0 ]]; then
  m55_r8_prod_preserve_step_evidence "$LOG_FILE" "STOP_PSQL_TEE psql=$PSQL_EXIT tee=$TEE_EXIT" || true
  printf 'STOP_PSQL_TEE psql=%s tee=%s\\n' "$PSQL_EXIT" "$TEE_EXIT" >&2
  exit 7
fi
${ack}
${post}
m55_r8_prod_finalize_step_cleanup || exit 9`;
}

assertCanonicalInputs();

const dtrSha256 = sha256File(join(REPO, DTR.relPath));
const dtrPack = buildMigrationApply(dtrSha256);

const files = {
  preapply: join(OUT, 'm55_pr298_prod_dtr_full_refund_preapply_readonly_v1.sql'),
  apply: join(OUT, 'm55_pr298_prod_dtr_full_refund_rights_apply_v1.sql'),
  postcheck: join(OUT, 'm55_pr298_prod_dtr_full_refund_postcheck_readonly_v1.sql'),
  interrupted: join(OUT, 'm55_pr298_prod_dtr_apply_interrupted_state_readonly_v1.sql'),
  manifest: join(OUT, 'M55_PR298_DTR_STATEMENT_MANIFEST_v1.json'),
  shaPins: join(OUT, SHA_PINS_NAME),
  humanIndex: join(OUT, 'm55_pr298_dtr_production_execution_human_index_v1.txt'),
};

mkdirSync(OUT, { recursive: true });
writeFileSync(files.preapply, buildPreapplySql(dtrSha256));
writeFileSync(files.apply, dtrPack.body);
writeFileSync(files.postcheck, buildPostcheckSql(dtrSha256));
writeFileSync(files.interrupted, buildInterruptedProbeSql());

writeFileSync(
  files.manifest,
  JSON.stringify(
    {
      schema: 'm55.pr298.dtr-statement-manifest.v1',
      packet_patch: PATCH,
      wave_lock_key: WAVE_LOCK,
      apply_go: APPLY_GO,
      production_target_ref: PRODUCTION_REF,
      production_wallet_floor: PRODUCTION_WALLET_FLOOR,
      production_ledger_floor: PRODUCTION_LEDGER_FLOOR,
      acquire_script_rel: ACQUIRE_REL,
      dtr: {
        version: DTR.version,
        name: DTR.name,
        relPath: DTR.relPath,
        git_blob_sha1: gitBlobSha1(DTR.relPath),
        sha256: dtrSha256,
        statement_count: dtrPack.statements.length,
        statement_sha256: dtrPack.statements.map(statementSha256),
      },
      step_go: STEP_GOS,
      release_order: ['migration', 'application', 'drain', 'fence'],
      predecessor_version: PREDECESSOR_VERSION,
    },
    null,
    2,
  ) + '\n',
);

const shaNames = [
  'm55_pr298_prod_dtr_full_refund_preapply_readonly_v1.sql',
  'm55_pr298_prod_dtr_full_refund_rights_apply_v1.sql',
  'm55_pr298_prod_dtr_apply_interrupted_state_readonly_v1.sql',
  'm55_pr298_prod_dtr_full_refund_postcheck_readonly_v1.sql',
  'm55_pr298_post_deploy_legacy_writer_drain_probe_v1.sql',
];
const shaBlock = shaNames
  .map((n) => `${sha256File(join(OUT, n))}  scripts/sql/production/pr298/${n}`)
  .join('\n');
writeFileSync(
  files.shaPins,
  `# PR #298 DTR SQL SHA-256 (bind before Production execution) ${PATCH}\n# sha_bind_working_directory: repository_root\n#   shasum -a 256 -c ${SHA_PINS_REL}\n${shaBlock}\n`,
);

const humanBindVars = `-v m55_r8_provider_binding_gate=RESOLVED -v m55_r8_provider_binding_evidence_ref="$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" -v m55_r8_provider_target_ref=${PRODUCTION_REF}`;
const dtrShaVar = `-v m55_pr298_dtr_sha256_expected=${dtrSha256}`;

writeFileSync(
  files.humanIndex,
  `# M55 PR #298 DTR full-refund rights — Human execution index ${PATCH}
${humanFreshExecutionEvidenceSigningProcedureBlock()}
# Reuses R8 connection acquire (${ACQUIRE_REL}) and binding gate patterns; DTR SQL under scripts/sql/production/pr298/.
# Production app during migration must remain on pre-merge SHA (migrate-then-deploy). PRODUCTION_CASH_ACTIVATION remains false.
# Post-migration: write fence stays OFF until separate GO-FENCE after deploy + drain.
#
# Release safety (enforceable, not quiet-period-only):
# - OLD@NEW: migration with pre-merge app OK; fence OFF after apply.
# - NEW@OLD forbidden: merge only after migration postcheck PASS.
# - Legacy-writer exclusion (post-deploy, before GO-FENCE): Production must run PR #298 RPC writers only.
#   Run read-only scripts/sql/production/pr298/m55_pr298_post_deploy_legacy_writer_drain_probe_v1.sql with
#   m55_pr298_deploy_observed_at set to merge deploy time. PASS requires structural legacy signature count = 0
#   since deploy AND m55_dtr_activate_wallet_write_fence_v1 must not be called until that PASS.
# - Fulfillment recovery: webhook 500 + failed_fulfillments + Stripe retry; no duplicate grants (atomic fulfill RPC).
# - Deploy failure forward recovery: keep migration; roll app back only with fence OFF; m55_dtr_deactivate_wallet_write_fence_v1 if fence was enabled in error.
# - Schema rollback after apply is NOT PROVEN SAFE.
#
# Step DTR preapply:
${humanPr298StepBlock({
    mode: 'readonly',
    appName: 'm55_pr298_dtr_preapply',
    psqlVars: `${humanBindVars} ${dtrShaVar}`,
    sqlFile: 'm55_pr298_prod_dtr_full_refund_preapply_readonly_v1.sql',
    expectCommit: false,
    expectPostcheckPass: false,
    stepGo: 'STEP_DTR_FULL_REFUND_PREAPPLY_READONLY',
  })}
#
# Step DTR apply:
${humanPr298StepBlock({
    mode: 'apply',
    appName: 'm55_pr298_dtr_apply',
    psqlVars: `${humanBindVars} -v m55_r8_provider_apply_go=${APPLY_GO} ${dtrShaVar}`,
    sqlFile: 'm55_pr298_prod_dtr_full_refund_rights_apply_v1.sql',
    expectCommit: true,
    expectPostcheckPass: false,
    stepGo: 'STEP_DTR_FULL_REFUND_RIGHTS_APPLY',
  })}
#
# Step DTR postcheck:
${humanPr298StepBlock({
    mode: 'readonly',
    appName: 'm55_pr298_dtr_postcheck',
    psqlVars: `-v m55_pr298_dtr_postcheck_phase=AFTER_DTR_FULL_REFUND_RIGHTS ${dtrShaVar}`,
    sqlFile: 'm55_pr298_prod_dtr_full_refund_postcheck_readonly_v1.sql',
    expectCommit: false,
    expectPostcheckPass: true,
    postcheckVerdict: 'M55_PR298_DTR_FULL_REFUND_POSTCHECK_VERDICT: PASS',
    stepGo: 'STEP_DTR_FULL_REFUND_AFTER_POSTCHECK',
  })}
#
# Bounded local validation: node scripts/sql/production/pr298/m55_pr298_dtr_production_local_validation_v1.mjs
`,
);

console.log('pr298_dtr_packet_generated', OUT);
console.log('dtr_sha256', dtrSha256);
console.log('dtr_statements', dtrPack.statements.length);
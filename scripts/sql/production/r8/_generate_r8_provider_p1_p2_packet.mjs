#!/usr/bin/env node
/**
 * P1/P2 provider-plane Production apply packet (PATCH-1).
 * Reuses PATCH-4 history schema guard bytes from frozen RPC apply_1530 SQL.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitAndTrim } from '../../../../lib/m55/transactionNormalized/splitAndTrim.ts';
import { statementSha256 } from '../../../../lib/m55/transactionNormalized/statementStream.ts';

const OUT = dirname(fileURLToPath(import.meta.url));
const REPO = join(OUT, '../../../..');
const PATCH = 'm55.r8.provider-p1-p2.packet.final';
const ACQUIRE_REL = 'scripts/sql/production/r8/m55_r8_prod_execution_connection_acquire_v1.sh';
const WAVE_LOCK_KEY = 'm55_r8_prod_provider_p1_p2_v1';
const PRODUCTION_REF = 'hsdxixvoijuujhpyxgdo';
const BINDING_CLOSE_CITATION = 'M55_R8_BINDING_CLOSE_dpl_6qjkR9SVoPUki24ujDUFBABGtZru';
const BINDING_CLOSE_DEPLOYMENT_ID = 'dpl_6qjkR9SVoPUki24ujDUFBABGtZru';
const BINDING_CLOSE_COMMIT = '11b086fc8d5466ea11435c746171b73de0515355';
const BINDING_CLOSE_HOSTNAME = 'm55-webv2-9nffj6uae-m55-official.vercel.app';
const BINDING_CLOSE_CANONICAL_ALIAS = 'm-55.jp';
const BINDING_CLOSE_VERCEL_TEAM = 'm55-official';
const BINDING_CLOSE_VERCEL_PROJECT = 'm55-webv2';
const BINDING_CLOSE_VERCEL_PROJECT_ID = 'prj_xV9X6WGhIkBoowsrak8qQPJVJJbX';
const BINDING_CLOSE_ENVIRONMENT = 'production';
const BINDING_CLOSE_BRANCH = 'main';
const BINDING_CLOSE_PROVENANCE =
  'HUMAN_TERMINAL_ACTUAL_EXECUTION_GPT_SCREENSHOT_GITHUB_VERCEL_IDENTITY';
const BINDING_CLOSE_CREDENTIAL_KIND = 'LEGACY_SERVICE_ROLE';
const FRESH_EXECUTION_EVIDENCE_DOMAIN = 'm55-r8-fresh-execution-evidence-approval-v1';
const FRESH_EXECUTION_EVIDENCE_SCHEMA = 'm55.r8.fresh-execution-evidence-approval.v1';
const FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS = 900_000;
const FRESH_EXECUTION_EVIDENCE_MAX_PROOF_AGE_MS = 86_400_000;
const FRESH_EXECUTION_EVIDENCE_MAX_CONFIRM_TO_ISSUE_MS = 300_000;
const HUMAN_ED25519_SIGNING_KEY_PATH =
  '/Volumes/M55_PAIR_P5_SIGNING_KEY/M55_PAIR_P5_ED25519_PRIVATE.pem';
const HUMAN_ED25519_TRUST_KEY_ID = 'm55-pair-p5-human-ed25519-v1';
const HUMAN_ED25519_PUBLIC_KEY_SPKI_DER_SHA256 =
  'ed26629878b8dba852a1e7d74ca1ee05f4d6bba3209aa57454be14290b8367ee';
const HUMAN_ED25519_PUBLIC_KEY_SPKI_DER_BASE64 =
  'MCowBQYDK2VwAyEAFRYHPu/aI935ejZlFFVJjg/Le7Pik+Pj80m9HYt9nYg=';
const RPC_GUARD_SOURCE_REL = 'scripts/sql/production/r8/m55_r8_prod_apply_20261113153000_v1.sql';
const RPC_GUARD_SOURCE_SHA256_PIN = '89df1ee9a4aba2c51265df246c86d222ae3454f4646d0cd433cba0faaeeced44';
const R7_POSTCHECK_SOURCE_REL = 'scripts/sql/production/r8/m55_r8_prod_postcheck_readonly_v1.sql';
const R7_POSTCHECK_SOURCE_SHA256_PIN = 'd413d6ff72f0e4becc3c8cb2eae4ba526e37e67a3c778ca6878803ab47138d47';
const LEGACY_WEBHOOK_SIG =
  'public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text)';
const P3_VERSION = '20261120181000';
const FUTURE_VERSIONS = ['20261029000000', '20261120180000', P3_VERSION];
const RPC_WAVE_VERSIONS = ['20261113153000', '20261119160000', '20261119170000'];

const P1 = {
  version: '20261029000000',
  name: 'm55_r8_a_creator_provider_onboarding_v1',
  relPath: 'supabase/migrations/20261029000000_m55_r8_a_creator_provider_onboarding_v1.sql',
  gitBlob: 'f56b0b755c36089a3983fd697ad262334fd45cc3',
};
const P2 = {
  version: '20261120180000',
  name: 'm55_r8_provider_atomic_sync_v1',
  relPath: 'supabase/migrations/20261120180000_m55_r8_provider_atomic_sync_v1.sql',
  gitBlob: 'b728b01cd6658985c33dc9fc43d8b753104ad3a8',
};

const R7_ISSUE_SIG = 'public.m55_r7_creator_referral_issue_or_get_v1(uuid,uuid,uuid,text)';
const R7_ROTATE_SIG = 'public.m55_r7_creator_referral_rotate_v1(uuid,uuid,uuid,uuid,text)';

if (process.env.M55_R8_HUMAN_INDEX_ONLY !== '1') {
  assertCanonicalInputs();
}

function pgQuote(s) {
  return "'" + s.replace(/'/g, "''") + "'";
}

function fnOid(sig) {
  return `to_regprocedure(${pgQuote(sig)})`;
}

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function gitBlobSha1(relFromRepoRoot) {
  return execSync(`git -C ${JSON.stringify(REPO)} hash-object ${JSON.stringify(relFromRepoRoot)}`, {
    encoding: 'utf8',
  }).trim();
}

function assertCanonicalInputs() {
  const p1Blob = gitBlobSha1(P1.relPath);
  const p2Blob = gitBlobSha1(P2.relPath);
  if (p1Blob !== P1.gitBlob) {
    throw new Error(`HOLD_GIT_BLOB_MISMATCH ${P1.relPath} expected=${P1.gitBlob} actual=${p1Blob}`);
  }
  if (p2Blob !== P2.gitBlob) {
    throw new Error(`HOLD_GIT_BLOB_MISMATCH ${P2.relPath} expected=${P2.gitBlob} actual=${p2Blob}`);
  }
  const guardAbs = join(REPO, RPC_GUARD_SOURCE_REL);
  const guardSha = sha256File(guardAbs);
  if (guardSha !== RPC_GUARD_SOURCE_SHA256_PIN) {
    throw new Error(
      `HOLD_RPC_GUARD_SOURCE_SHA256_MISMATCH ${RPC_GUARD_SOURCE_REL} expected=${RPC_GUARD_SOURCE_SHA256_PIN} actual=${guardSha}`,
    );
  }
  const r7Sha = sha256File(join(REPO, R7_POSTCHECK_SOURCE_REL));
  if (r7Sha !== R7_POSTCHECK_SOURCE_SHA256_PIN) {
    throw new Error(
      `HOLD_R7_POSTCHECK_SOURCE_SHA256_MISMATCH ${R7_POSTCHECK_SOURCE_REL} expected=${R7_POSTCHECK_SOURCE_SHA256_PIN} actual=${r7Sha}`,
    );
  }
}

function md5Hex(text) {
  return createHash('md5').update(text, 'utf8').digest('hex');
}

function emitExecStatement(stmt) {
  const trimmed = stmt.trimEnd();
  return trimmed.endsWith(';') ? trimmed : `${trimmed};`;
}

function sliceGuardsFromRpcApply1530() {
  const p = join(REPO, RPC_GUARD_SOURCE_REL);
  if (sha256File(p) !== RPC_GUARD_SOURCE_SHA256_PIN) {
    throw new Error('HOLD_RPC_GUARD_SOURCE_SHA256_MISMATCH_AT_SLICE');
  }
  const lines = readFileSync(p, 'utf8').split('\n');
  return {
    identity: lines.slice(16, 25).join('\n'),
    historySchema: lines.slice(26, 176).join('\n'),
  };
}

function waveLockGuard(version) {
  return `
SELECT pg_advisory_xact_lock(hashtext(${pgQuote(WAVE_LOCK_KEY)}));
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

function verifyProviderWaveAbsent() {
  return `
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations m
     WHERE m.version = ANY (ARRAY[${FUTURE_VERSIONS.map(pgQuote).join(', ')}]::text[])
  ) THEN
    RAISE EXCEPTION 'HOLD_PROVIDER_WAVE_HISTORY_PRESENT';
  END IF;
  IF to_regclass('public.m55_r8_creator_tax_profiles_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_P1_OBJECTS_ALREADY_PRESENT';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_sync_reserve_v1'
  ) OR EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_referral_readiness_met_v1'
  ) THEN
    RAISE EXCEPTION 'HOLD_PROVIDER_FUTURE_OBJECT_PRESENT';
  END IF;
END $$;`;
}

function verifyRpcWavePrerequisite() {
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
  IF ${fnOid('public.m55_r5_creator_referral_clearance_v1(uuid)')} IS NULL THEN
    RAISE EXCEPTION 'HOLD_RPC_CLEARANCE_MISSING';
  END IF;
  IF ${fnOid('public.m55_r7_list_owned_compliance_cases_v1(uuid,timestamptz,timestamptz,timestamptz,uuid,int)')} IS NULL THEN
    RAISE EXCEPTION 'HOLD_RPC_LIST_OWNED_MISSING';
  END IF;
END $$;`;
}

function captureR7DefinitionMd5() {
  return `
DO $$
DECLARE v_oid oid;
BEGIN
  v_oid := ${fnOid(R7_ISSUE_SIG)};
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_R7_ISSUE_MISSING'; END IF;
  PERFORM set_config('m55.r8.wave.r7_issue_def_md5', md5(pg_get_functiondef(v_oid)), true);
  v_oid := ${fnOid(R7_ROTATE_SIG)};
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_R7_ROTATE_MISSING'; END IF;
  PERFORM set_config('m55.r8.wave.r7_rotate_def_md5', md5(pg_get_functiondef(v_oid)), true);
END $$;`;
}

function verifyR7Unchanged() {
  return `
DO $$
DECLARE
  issue_md5 text;
  rotate_md5 text;
BEGIN
  SELECT md5(pg_get_functiondef(${fnOid(R7_ISSUE_SIG)})) INTO issue_md5;
  SELECT md5(pg_get_functiondef(${fnOid(R7_ROTATE_SIG)})) INTO rotate_md5;
  IF issue_md5 IS DISTINCT FROM current_setting('m55.r8.wave.r7_issue_def_md5', true) THEN
    RAISE EXCEPTION 'HOLD_R7_ISSUE_DEFINITION_CHANGED';
  END IF;
  IF rotate_md5 IS DISTINCT FROM current_setting('m55.r8.wave.r7_rotate_def_md5', true) THEN
    RAISE EXCEPTION 'HOLD_R7_ROTATE_DEFINITION_CHANGED';
  END IF;
END $$;`;
}

function lockAndRequireEmptyStripeAndEvents() {
  return `
LOCK TABLE public.m55_r8_stripe_connected_accounts_v1 IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.m55_r8_provider_onboarding_events_v1 IN SHARE ROW EXCLUSIVE MODE;
DO $$
DECLARE
  v_stripe bigint;
  v_events bigint;
BEGIN
  SELECT count(*) INTO v_stripe FROM public.m55_r8_stripe_connected_accounts_v1;
  SELECT count(*) INTO v_events FROM public.m55_r8_provider_onboarding_events_v1;
  IF v_stripe <> 0 THEN
    RAISE EXCEPTION 'HOLD_STRIPE_CONNECTED_ACCOUNTS_NOT_EMPTY count=%', v_stripe;
  END IF;
  IF v_events <> 0 THEN
    RAISE EXCEPTION 'HOLD_PROVIDER_ONBOARDING_EVENTS_NOT_EMPTY count=%', v_events;
  END IF;
END $$;`;
}

function verifyP2BackfillTargetsAbsent() {
  return `
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(P1.version)}
  ) THEN
    RAISE EXCEPTION 'HOLD_P1_HISTORY_MISSING_BEFORE_P2';
  END IF;
  IF to_regclass('public.m55_r8_stripe_connected_accounts_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_STRIPE_PLANE_TABLE_MISSING';
  END IF;
  IF to_regclass('public.m55_r8_provider_onboarding_events_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_EVENTS_PLANE_TABLE_MISSING';
  END IF;
END $$;
${lockAndRequireEmptyStripeAndEvents()}`;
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

function verifyHumanPreapplyGatesHeader() {
  return `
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
END $$;`;
}

function verifyPreapplyFailClosedBody() {
  const guards = sliceGuardsFromRpcApply1530();
  return `${guards.identity}
${guards.historySchema}
DO $$
BEGIN
  IF pg_is_in_recovery() THEN
    RAISE EXCEPTION 'HOLD_NOT_PRIMARY_WRITABLE';
  END IF;
  IF (SELECT count(*) FROM supabase_migrations.schema_migrations
       WHERE version = ANY (ARRAY[${RPC_WAVE_VERSIONS.map(pgQuote).join(', ')}]::text[])) <> 3 THEN
    RAISE EXCEPTION 'HOLD_RPC_WAVE_NOT_COMPLETE';
  END IF;
  IF EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations
     WHERE version = ANY (ARRAY[${FUTURE_VERSIONS.map(pgQuote).join(', ')}]::text[])
  ) THEN
    RAISE EXCEPTION 'HOLD_PROVIDER_MIGRATIONS_ALREADY_PRESENT';
  END IF;
  IF (
    to_regclass('public.m55_r8_creator_tax_profiles_v1') IS NOT NULL
    OR to_regclass('public.m55_r8_stripe_connected_accounts_v1') IS NOT NULL
    OR to_regclass('public.m55_r8_provider_onboarding_sessions_v1') IS NOT NULL
    OR to_regclass('public.m55_r8_provider_onboarding_events_v1') IS NOT NULL
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_reject_provider_onboarding_event_mutation_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_trigger t
        JOIN pg_class c ON c.oid = t.tgrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = 'm55_r8_provider_onboarding_events_v1'
         AND t.tgname = 'm55_r8_provider_onboarding_events_immutable' AND NOT t.tgisinternal
    )
  ) AND NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(P1.version)}
  ) THEN
    RAISE EXCEPTION 'HOLD_PARTIAL_P1_SURFACE_WITHOUT_HISTORY';
  END IF;
  IF (
    ${P2_PARTIAL_OBJECT_CHECKS}
  ) AND NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(P2.version)}
  ) THEN
    RAISE EXCEPTION 'HOLD_PARTIAL_P2_SURFACE_WITHOUT_HISTORY';
  END IF;
  IF ${fnOid('public.m55_r5_creator_referral_clearance_v1(uuid)')} IS NULL THEN
    RAISE EXCEPTION 'HOLD_RPC_CLEARANCE_MISSING';
  END IF;
  IF ${fnOid('public.m55_r7_list_owned_compliance_cases_v1(uuid,timestamptz,timestamptz,timestamptz,uuid,int)')} IS NULL THEN
    RAISE EXCEPTION 'HOLD_RPC_LIST_OWNED_MISSING';
  END IF;
  IF ${fnOid(R7_ISSUE_SIG)} IS NULL OR ${fnOid(R7_ROTATE_SIG)} IS NULL THEN
    RAISE EXCEPTION 'HOLD_R7_PREREQUISITE_RPC_MISSING';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN
    RAISE EXCEPTION 'HOLD_EXTENSIONS_SCHEMA_MISSING';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_extension e
      JOIN pg_namespace n ON n.oid = e.extnamespace
     WHERE e.extname = 'pgcrypto' AND n.nspname IS DISTINCT FROM 'extensions'
  ) THEN
    RAISE EXCEPTION 'HOLD_PGCrypto_WRONG_SCHEMA_PLACEMENT';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_extension e
      JOIN pg_namespace n ON n.oid = e.extnamespace
     WHERE e.extname = 'pgcrypto' AND n.nspname = 'extensions'
  ) THEN
    IF NOT EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pgcrypto') THEN
      RAISE EXCEPTION 'HOLD_PGCrypto_EXTENSION_UNAVAILABLE';
    END IF;
    RAISE EXCEPTION 'HOLD_PGCrypto_NOT_INSTALLED_IN_EXTENSIONS';
  END IF;
  IF to_regprocedure('extensions.digest(bytea, text)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_EXTENSIONS_DIGEST_NOT_EXECUTABLE';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_referral_readiness_met_v1'
  ) THEN
    RAISE EXCEPTION 'HOLD_P3_READINESS_RPC_PRESENT';
  END IF;
END $$;`;
}

function assertColumnSql(rel, name, typ, notNull) {
  const nn = notNull ? 'AND a.attnotnull' : 'AND NOT a.attnotnull';
  return `
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = ${pgQuote(rel)}::regclass
       AND a.attname = ${pgQuote(name)} AND a.attnum > 0 AND NOT a.attisdropped
       ${nn}
       AND format_type(a.atttypid, a.atttypmod) = ${pgQuote(typ)}
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: ${rel}.${name}'; END IF;`;
}

function assertColumnDefaultSql(rel, name, defaultSql) {
  return `
  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = ${pgQuote(rel)}::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = ${pgQuote(rel)}::regclass AND attname = ${pgQuote(name)})) IS DISTINCT FROM ${pgQuote(defaultSql)} THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: ${rel}.${name}';
  END IF;`;
}

function assertColumnNoDefaultSql(rel, name) {
  return `
  IF EXISTS (
    SELECT 1 FROM pg_attrdef d
      JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
     WHERE a.attrelid = ${pgQuote(rel)}::regclass AND a.attname = ${pgQuote(name)}
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_UNEXPECTED: ${rel}.${name}'; END IF;`;
}

function assertColumnCountSql(rel, expected, holdName) {
  return `
  IF (SELECT count(*) FROM pg_attribute a
       WHERE a.attrelid = ${pgQuote(rel)}::regclass AND a.attnum > 0 AND NOT a.attisdropped) <> ${expected} THEN
    RAISE EXCEPTION '${holdName}: ${rel}';
  END IF;`;
}

function assertPkSql(rel, colsSql, holdName) {
  return `
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = ${pgQuote(rel)}::regclass AND c.contype = 'p'
       AND pg_get_constraintdef(c.oid) LIKE ${pgQuote('%PRIMARY KEY (' + colsSql + ')%')}
  ) THEN RAISE EXCEPTION '${holdName}'; END IF;`;
}

function assertFkRestrictSql(rel, col, holdName) {
  return `
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = ${pgQuote(rel)}::regclass AND c.contype = 'f'
       AND c.confrelid = 'public.m55_creator_profiles'::regclass
       AND c.confdeltype = 'r'
       AND pg_get_constraintdef(c.oid) LIKE ${pgQuote('%(' + col + ')%')}
       AND pg_get_constraintdef(c.oid) LIKE '%economic_identity_id%'
  ) THEN RAISE EXCEPTION '${holdName}'; END IF;`;
}

function assertUniqueColsSql(rel, colsSql, holdName, conname) {
  const namePred = conname ? `AND c.conname = ${pgQuote(conname)}` : '';
  return `
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = ${pgQuote(rel)}::regclass AND c.contype = 'u'
       ${namePred}
       AND pg_get_constraintdef(c.oid) LIKE ${pgQuote('%UNIQUE (' + colsSql + ')%')}
  ) THEN RAISE EXCEPTION '${holdName}'; END IF;`;
}

function normalizeCatalogExprSql(exprSql) {
  return `btrim(regexp_replace(${exprSql}, '\\s+', ' ', 'g'))`;
}

function assertCheckExactSetSql(rel, expectedDefs, holdName) {
  const membership = expectedDefs
    .map(
      (def) => `
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = ${pgQuote(rel)}::regclass AND c.contype = 'c'
       AND ${normalizeCatalogExprSql('pg_get_constraintdef(c.oid)')} = ${pgQuote(def)}
  ) THEN RAISE EXCEPTION '${holdName}'; END IF;`,
    )
    .join('');
  return `${membership}
  IF (SELECT count(*) FROM pg_constraint c
       WHERE c.conrelid = ${pgQuote(rel)}::regclass AND c.contype = 'c') <> ${expectedDefs.length} THEN
    RAISE EXCEPTION '${holdName}';
  END IF;`;
}

function assertIndexSql({ rel, name, cols, unique, descFlags, predicateExact, holdName }) {
  const colChecks = cols
    .map(
      (col, i) =>
        `AND pg_get_indexdef(i.indexrelid, ${i + 1}, true) = ${pgQuote(col)} AND ((i.indoption[${i}] & 1) = ${descFlags[i] ? 1 : 0})`,
    )
    .join('\n       ');
  const pred = predicateExact
    ? `AND ${normalizeCatalogExprSql('pg_get_expr(i.indpred, i.indrelid)')} = ${pgQuote(predicateExact)}
       AND ${normalizeCatalogExprSql('pg_get_expr(i.indpred, i.indrelid)')} IS DISTINCT FROM '(status <> ''PENDING''::text)'`
    : 'AND i.indpred IS NULL';
  return `
  IF NOT EXISTS (
    SELECT 1
      FROM pg_class ic
      JOIN pg_namespace n ON n.oid = ic.relnamespace
      JOIN pg_index i ON i.indexrelid = ic.oid
     WHERE n.nspname = 'public'
       AND ic.relname = ${pgQuote(name)}
       AND i.indrelid = ${pgQuote(rel)}::regclass
       AND i.indisunique = ${unique ? 'true' : 'false'}
       AND i.indnkeyatts = ${cols.length}
       ${colChecks}
       ${pred}
  ) THEN RAISE EXCEPTION '${holdName}'; END IF;`;
}

const TABLE_PRIV_CHECKS = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'];

function verifyTableAclCanonical(rel) {
  const forbidden = ['public', 'anon', 'authenticated']
    .map(
      (role) => TABLE_PRIV_CHECKS.map(
        (priv) => `
  IF has_table_privilege(${pgQuote(role)}, ${pgQuote(rel)}, ${pgQuote(priv)}) THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: ${rel} role=${role} priv=${priv}';
  END IF;`,
      ).join(''),
    )
    .join('');
  const serviceNeed = TABLE_PRIV_CHECKS.map(
    (priv) => `has_table_privilege('service_role', ${pgQuote(rel)}, ${pgQuote(priv)})`,
  ).join(' AND ');
  return `${forbidden}
  IF EXISTS (
    SELECT 1
      FROM pg_class c
      CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
     WHERE c.oid = ${pgQuote(rel)}::regclass
       AND (
         a.grantee = 0
         OR a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'anon')
         OR a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'authenticated')
       )
  ) THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_ACL_ROW: ${rel}';
  END IF;
  IF NOT (${serviceNeed}) THEN
    RAISE EXCEPTION 'HOLD_TABLE_SERVICE_ROLE_GRANT_ALL_INCOMPLETE: ${rel}';
  END IF;
  IF (
    SELECT count(*) FROM pg_class c
      CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
     WHERE c.oid = ${pgQuote(rel)}::regclass
       AND a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'service_role')
       AND a.privilege_type = ANY (ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']::text[])
  ) < 7 THEN
    RAISE EXCEPTION 'HOLD_TABLE_SERVICE_ROLE_ACL_GRANT_ALL_ROWS: ${rel}';
  END IF;`;
}

function verifyRpcExecuteAclDeep(sig) {
  return `
DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := ${fnOid(sig)};
  v_owner_oid oid;
  v_service_role oid;
  v_postgres oid;
  v_acl record;
  v_service_execute_grants int;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING_ACL: ${sig}'; END IF;
  v_owner_oid := (SELECT proowner FROM pg_proc WHERE oid = v_oid);
  v_service_role := (SELECT oid FROM pg_roles WHERE rolname = 'service_role');
  v_postgres := (SELECT oid FROM pg_roles WHERE rolname = 'postgres');
  IF pg_get_userbyid(v_owner_oid) IS DISTINCT FROM 'postgres' THEN
    RAISE EXCEPTION 'HOLD_RPC_OWNER_NOT_POSTGRES: ${sig}';
  END IF;
  IF has_function_privilege('public', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_EFFECTIVE: ${sig}';
  END IF;
  v_service_execute_grants := 0;
  FOR v_acl IN
    SELECT a.grantor, a.grantee, a.privilege_type, a.is_grantable
      FROM aclexplode(
        coalesce(
          (SELECT proacl FROM pg_proc WHERE oid = v_oid),
          acldefault('f', v_owner_oid)
        )
      ) a
     WHERE a.privilege_type = 'EXECUTE'
  LOOP
    IF v_acl.grantee = 0 THEN RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_ACL_ROW: ${sig}'; END IF;
    IF v_acl.grantee = v_owner_oid THEN
      IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_OWNER_EXECUTE_GRANTABLE: ${sig}'; END IF;
      CONTINUE;
    END IF;
    IF v_acl.grantee IS DISTINCT FROM v_service_role THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTEE: ${sig} grantee=%', v_acl.grantee::regrole;
    END IF;
    IF v_acl.grantor IS DISTINCT FROM v_postgres THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTOR: ${sig} grantor=%', v_acl.grantor::regrole;
    END IF;
    IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_EXECUTE_MUST_NOT_BE_GRANTABLE: ${sig}'; END IF;
    v_service_execute_grants := v_service_execute_grants + 1;
  END LOOP;
  IF v_service_execute_grants <> 1 THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_GRANT_COUNT: ${sig} count=%', v_service_execute_grants;
  END IF;
END $$;`;
}

const P2_PARTIAL_OBJECT_CHECKS = `
    to_regclass('public.m55_r8_provider_snapshot_sync_operations_v1') IS NOT NULL
    OR EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'm55_r8_stripe_connected_accounts_v1'
         AND column_name = 'provider_sync_fence_generation'
    )
    OR EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'm55_r8_stripe_connected_accounts_v1'
         AND column_name = 'provider_capability_downgrade_active'
    )
    OR EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'm55_r8_stripe_connected_accounts_v1'
         AND column_name = 'provider_capability_transition_observed_at'
    )
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_lock_profile_row_before_provider_account_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_sync_reserve_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_sync_finalize_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_sync_fail_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_webhook_persist_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_sync_idempotency_digest_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_snapshot_well_formed_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_snapshot_fields_green_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = 'm55_r8_provider_sync_ops_economic_reserved_idx'
    )
    OR EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = 'm55_r8_provider_sync_ops_economic_status_idx'
    )
    OR EXISTS (
      SELECT 1 FROM pg_constraint c
       WHERE c.conname = 'm55_r8_provider_sync_scoped_idempotency'
    )`;

function verifyPgcryptoDigestApplyClosed() {
  return `
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN
    RAISE EXCEPTION 'HOLD_EXTENSIONS_SCHEMA_MISSING';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
     WHERE e.extname = 'pgcrypto' AND n.nspname IS DISTINCT FROM 'extensions'
  ) THEN
    RAISE EXCEPTION 'HOLD_PGCrypto_WRONG_SCHEMA_PLACEMENT';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
     WHERE e.extname = 'pgcrypto' AND n.nspname = 'extensions'
  ) THEN
    RAISE EXCEPTION 'HOLD_PGCrypto_NOT_INSTALLED_IN_EXTENSIONS';
  END IF;
  IF to_regprocedure('extensions.digest(bytea, text)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_EXTENSIONS_DIGEST_NOT_EXECUTABLE';
  END IF;
END $$;`;
}

function verifyProviderRpcContract({ sig, securityDefiner, result, volatility, lang, identityArgs }) {
  const secCheck = securityDefiner
    ? `IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = v_oid) THEN RAISE EXCEPTION 'HOLD_NOT_SECURITY_DEFINER: ${sig}'; END IF;`
    : `IF (SELECT prosecdef FROM pg_proc WHERE oid = v_oid) THEN RAISE EXCEPTION 'HOLD_UNEXPECTED_SECURITY_DEFINER: ${sig}'; END IF;`;
  const identCheck = identityArgs
    ? `IF pg_get_function_identity_arguments(v_oid) IS DISTINCT FROM ${pgQuote(identityArgs)} THEN
    RAISE EXCEPTION 'HOLD_IDENTITY_ARGS_MISMATCH: ${sig}';
  END IF;`
    : '';
  return `
DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := ${fnOid(sig)};
  v_lang text;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING: ${sig}'; END IF;
  ${secCheck}
  IF pg_get_function_result(v_oid) IS DISTINCT FROM ${pgQuote(result)} THEN
    RAISE EXCEPTION 'HOLD_RESULT_MISMATCH: ${sig}';
  END IF;
  IF (SELECT provolatile FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM ${pgQuote(volatility)} THEN
    RAISE EXCEPTION 'HOLD_VOLATILITY_MISMATCH: ${sig}';
  END IF;
  SELECT l.lanname INTO v_lang
    FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
   WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM ${pgQuote(lang)} THEN
    RAISE EXCEPTION 'HOLD_LANGUAGE_MISMATCH: ${sig}';
  END IF;
  IF (SELECT proconfig FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM ARRAY['search_path=""']::text[] THEN
    RAISE EXCEPTION 'HOLD_SEARCH_PATH_MISMATCH: ${sig}';
  END IF;
  ${identCheck}
  IF NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_DENIED: ${sig}';
  END IF;
  IF has_function_privilege('anon', v_oid, 'EXECUTE')
     OR has_function_privilege('authenticated', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_ANON_OR_AUTHENTICATED_EXECUTE: ${sig}';
  END IF;
END $$;`;
}

const PROVIDER_RPC_CONTRACTS = [
  {
    sig: 'public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)',
    securityDefiner: false,
    result: 'text',
    volatility: 'i',
    lang: 'sql',
    identityArgs: 'p_creator_economic_identity_id uuid, p_stripe_account_id text, p_operation_kind text, p_idempotency_key text',
  },
  {
    sig: 'public.m55_r8_snapshot_well_formed_v1(jsonb)',
    securityDefiner: false,
    result: 'boolean',
    volatility: 'i',
    lang: 'plpgsql',
    identityArgs: 'p_snapshot jsonb',
  },
  {
    sig: 'public.m55_r8_snapshot_fields_green_v1(jsonb)',
    securityDefiner: false,
    result: 'boolean',
    volatility: 'i',
    lang: 'plpgsql',
    identityArgs: 'p_snapshot jsonb',
  },
  {
    sig: 'public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)',
    securityDefiner: true,
    result: 'void',
    volatility: 'v',
    lang: 'plpgsql',
    identityArgs: 'p_creator_economic_identity_id uuid',
  },
  {
    sig: 'public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)',
    securityDefiner: true,
    result: 'jsonb',
    volatility: 'v',
    lang: 'plpgsql',
    identityArgs:
      'p_creator_economic_identity_id uuid, p_stripe_account_id text, p_operation_kind text, p_idempotency_key text, p_bypass_identity_rate_limit boolean',
  },
  {
    sig: 'public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)',
    securityDefiner: true,
    result: 'jsonb',
    volatility: 'v',
    lang: 'plpgsql',
    identityArgs:
      'p_operation_id uuid, p_operation_generation bigint, p_link_state text, p_snapshot jsonb, p_observation_started_at timestamp with time zone, p_observation_completed_at timestamp with time zone',
  },
  {
    sig: 'public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)',
    securityDefiner: true,
    result: 'void',
    volatility: 'v',
    lang: 'plpgsql',
    identityArgs: 'p_operation_id uuid, p_operation_generation bigint, p_error_code text',
  },
  {
    sig: 'public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)',
    securityDefiner: true,
    result: 'jsonb',
    volatility: 'v',
    lang: 'plpgsql',
    identityArgs:
      'p_creator_economic_identity_id uuid, p_stripe_account_id text, p_receipt_idempotency_key text, p_receipt_payload jsonb, p_record_downgrade boolean, p_downgrade_idempotency_key text, p_downgrade_observed_at timestamp with time zone, p_event_type text, p_stripe_event_id text, p_event_created_at timestamp with time zone',
  },
];

function verifyP1CatalogPostcheck() {
  const relT = 'public.m55_r8_creator_tax_profiles_v1';
  const relS = 'public.m55_r8_stripe_connected_accounts_v1';
  const relSes = 'public.m55_r8_provider_onboarding_sessions_v1';
  const relE = 'public.m55_r8_provider_onboarding_events_v1';
  return `
DO $$
DECLARE v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
BEGIN
  IF v_phase NOT IN ('AFTER_P1', 'AFTER_P2') THEN RETURN; END IF;
${[relT, relS, relSes, relE]
  .map((rel) => {
    return `
  IF to_regclass(${pgQuote(rel)}) IS NULL THEN RAISE EXCEPTION 'HOLD_P1_TABLE_MISSING: ${rel}'; END IF;
  IF NOT (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = ${pgQuote(rel)}::regclass) THEN
    RAISE EXCEPTION 'HOLD_P1_RLS_DISABLED: ${rel}';
  END IF;
${verifyTableAclCanonical(rel)}`;
  })
  .join('')}
${assertColumnCountSql(relT, 12, 'HOLD_P1_TAX_COLUMN_COUNT')}
${assertColumnSql(relT, 'creator_economic_identity_id', 'uuid', true)}
${assertColumnSql(relT, 'schema_version', 'text', true)}
${assertColumnSql(relT, 'tax_residency', 'text', true)}
${assertColumnSql(relT, 'payee_type', 'text', true)}
${assertColumnSql(relT, 'invoice_registration_status', 'text', true)}
${assertColumnSql(relT, 'invoice_registration_number', 'text', false)}
${assertColumnSql(relT, 'withholding_classification', 'text', true)}
${assertColumnSql(relT, 'tax_profile_effective_at', 'timestamp with time zone', true)}
${assertColumnSql(relT, 'v1_japan_resident_attested', 'boolean', true)}
${assertColumnSql(relT, 'v1_age_18_plus_attested', 'boolean', true)}
${assertColumnSql(relT, 'created_at', 'timestamp with time zone', true)}
${assertColumnSql(relT, 'updated_at', 'timestamp with time zone', true)}
${assertColumnDefaultSql(relT, 'schema_version', "'2026-10-29-v1'::text")}
${assertColumnDefaultSql(relT, 'v1_japan_resident_attested', 'true')}
${assertColumnDefaultSql(relT, 'v1_age_18_plus_attested', 'true')}
${assertColumnDefaultSql(relT, 'created_at', 'now()')}
${assertColumnDefaultSql(relT, 'updated_at', 'now()')}
${assertColumnNoDefaultSql(relT, 'creator_economic_identity_id')}
${assertColumnNoDefaultSql(relT, 'tax_residency')}
${assertColumnNoDefaultSql(relT, 'invoice_registration_number')}
${assertPkSql(relT, 'creator_economic_identity_id', 'HOLD_P1_TAX_PK')}
${assertFkRestrictSql(relT, 'creator_economic_identity_id', 'HOLD_P1_TAX_FK')}
${assertCheckExactSetSql(
    relT,
    [
      "CHECK ((schema_version = '2026-10-29-v1'::text))",
      "CHECK ((tax_residency = 'JAPAN_RESIDENT'::text))",
      "CHECK ((payee_type = ANY (ARRAY['INDIVIDUAL'::text, 'CORPORATION'::text])))",
      "CHECK ((invoice_registration_status = ANY (ARRAY['NOT_REGISTERED'::text, 'REGISTERED'::text, 'NOT_APPLICABLE'::text])))",
      "CHECK ((withholding_classification = 'ORDINARY_JP_AFFILIATE_V1_ZERO'::text))",
      "CHECK ((((invoice_registration_status = 'REGISTERED'::text) AND (invoice_registration_number IS NOT NULL)) OR ((invoice_registration_status <> 'REGISTERED'::text) AND (invoice_registration_number IS NULL))))",
    ],
    'HOLD_P1_TAX_CHECK_CONTRACT',
  )}
  IF v_phase = 'AFTER_P1' THEN
${assertColumnCountSql(relS, 12, 'HOLD_P1_STRIPE_COLUMN_COUNT')}
  ELSE
${assertColumnCountSql(relS, 15, 'HOLD_P2_STRIPE_COLUMN_COUNT')}
  END IF;
${assertColumnSql(relS, 'id', 'uuid', true)}
${assertColumnSql(relS, 'creator_economic_identity_id', 'uuid', true)}
${assertColumnSql(relS, 'stripe_account_id', 'text', false)}
${assertColumnSql(relS, 'link_state', 'text', true)}
${assertColumnSql(relS, 'create_idempotency_key', 'text', true)}
${assertColumnSql(relS, 'last_onboarding_session_id', 'uuid', false)}
${assertColumnSql(relS, 'last_onboarding_url_issued_at', 'timestamp with time zone', false)}
${assertColumnSql(relS, 'last_provider_snapshot', 'jsonb', false)}
${assertColumnSql(relS, 'last_synced_at', 'timestamp with time zone', false)}
${assertColumnSql(relS, 'last_error_code', 'text', false)}
${assertColumnSql(relS, 'created_at', 'timestamp with time zone', true)}
${assertColumnSql(relS, 'updated_at', 'timestamp with time zone', true)}
${assertColumnDefaultSql(relS, 'id', 'gen_random_uuid()')}
${assertColumnDefaultSql(relS, 'link_state', "'NOT_STARTED'::text")}
${assertColumnDefaultSql(relS, 'created_at', 'now()')}
${assertColumnDefaultSql(relS, 'updated_at', 'now()')}
${assertColumnNoDefaultSql(relS, 'creator_economic_identity_id')}
${assertColumnNoDefaultSql(relS, 'stripe_account_id')}
${assertPkSql(relS, 'id', 'HOLD_P1_STRIPE_PK')}
${assertFkRestrictSql(relS, 'creator_economic_identity_id', 'HOLD_P1_STRIPE_FK')}
${assertUniqueColsSql(relS, 'create_idempotency_key', 'HOLD_P1_STRIPE_CREATE_IDEMPOTENCY_UNIQUE', 'm55_r8_stripe_create_idempotency_unique')}
${assertUniqueColsSql(relS, 'creator_economic_identity_id', 'HOLD_P1_STRIPE_ECONOMIC_UNIQUE', null)}
${assertUniqueColsSql(relS, 'stripe_account_id', 'HOLD_P1_STRIPE_ACCOUNT_ID_UNIQUE', null)}
  IF v_phase = 'AFTER_P1' THEN
${assertCheckExactSetSql(
    relS,
    [
      "CHECK ((link_state = ANY (ARRAY['NOT_STARTED'::text, 'ACCOUNT_STUB'::text, 'ONBOARDING_LINK_ISSUED'::text, 'PROVIDER_DETAILS_SUBMITTED'::text, 'PAYOUTS_CAPABILITY_ACTIVE'::text, 'BLOCKED'::text, 'ERROR'::text])))",
    ],
    'HOLD_P1_STRIPE_LINK_STATE_CHECK',
  )}
  ELSE
${assertCheckExactSetSql(
    relS,
    [
      "CHECK ((link_state = ANY (ARRAY['NOT_STARTED'::text, 'ACCOUNT_STUB'::text, 'ONBOARDING_LINK_ISSUED'::text, 'PROVIDER_DETAILS_SUBMITTED'::text, 'PAYOUTS_CAPABILITY_ACTIVE'::text, 'BLOCKED'::text, 'ERROR'::text])))",
      'CHECK ((provider_sync_fence_generation >= 0))',
    ],
    'HOLD_P2_STRIPE_CHECK_CONTRACT',
  )}
  END IF;
${assertColumnCountSql(relSes, 8, 'HOLD_P1_SESSION_COLUMN_COUNT')}
${assertColumnSql(relSes, 'id', 'uuid', true)}
${assertColumnSql(relSes, 'creator_economic_identity_id', 'uuid', true)}
${assertColumnSql(relSes, 'client_idempotency_key', 'text', true)}
${assertColumnSql(relSes, 'status', 'text', true)}
${assertColumnSql(relSes, 'return_path', 'text', true)}
${assertColumnSql(relSes, 'expires_at', 'timestamp with time zone', true)}
${assertColumnSql(relSes, 'completed_at', 'timestamp with time zone', false)}
${assertColumnSql(relSes, 'created_at', 'timestamp with time zone', true)}
${assertColumnDefaultSql(relSes, 'id', 'gen_random_uuid()')}
${assertColumnDefaultSql(relSes, 'status', "'PENDING'::text")}
${assertColumnDefaultSql(relSes, 'created_at', 'now()')}
${assertColumnNoDefaultSql(relSes, 'client_idempotency_key')}
${assertPkSql(relSes, 'id', 'HOLD_P1_SESSION_PK')}
${assertFkRestrictSql(relSes, 'creator_economic_identity_id', 'HOLD_P1_SESSION_FK')}
${assertUniqueColsSql(relSes, 'creator_economic_identity_id, client_idempotency_key', 'HOLD_P1_SESSION_SCOPED_UNIQUE', 'm55_r8_onboarding_session_idempotency')}
${assertCheckExactSetSql(
    relSes,
    ["CHECK ((status = ANY (ARRAY['PENDING'::text, 'COMPLETED'::text, 'EXPIRED'::text, 'FAILED'::text])))"],
    'HOLD_P1_SESSION_STATUS_CHECK',
  )}
${assertCheckExactSetSql(relE, [], 'HOLD_P1_EVENTS_CHECK_CONTRACT')}
${assertIndexSql({
    rel: relSes,
    name: 'm55_r8_onboarding_sessions_economic_idx',
    cols: ['creator_economic_identity_id', 'created_at'],
    unique: false,
    descFlags: [false, true],
    predicateExact: null,
    holdName: 'HOLD_P1_SESSIONS_ECONOMIC_IDX',
  })}
${assertColumnCountSql(relE, 6, 'HOLD_P1_EVENTS_COLUMN_COUNT')}
${assertColumnSql(relE, 'id', 'uuid', true)}
${assertColumnSql(relE, 'creator_economic_identity_id', 'uuid', true)}
${assertColumnSql(relE, 'event_type', 'text', true)}
${assertColumnSql(relE, 'idempotency_key', 'text', true)}
${assertColumnSql(relE, 'payload_redacted', 'jsonb', true)}
${assertColumnSql(relE, 'created_at', 'timestamp with time zone', true)}
${assertColumnDefaultSql(relE, 'id', 'gen_random_uuid()')}
${assertColumnDefaultSql(relE, 'payload_redacted', "'{}'::jsonb")}
${assertColumnDefaultSql(relE, 'created_at', 'now()')}
${assertPkSql(relE, 'id', 'HOLD_P1_EVENTS_PK')}
${assertFkRestrictSql(relE, 'creator_economic_identity_id', 'HOLD_P1_EVENTS_FK')}
${assertUniqueColsSql(relE, 'idempotency_key', 'HOLD_P1_EVENTS_IDEMPOTENCY_UNIQUE', null)}
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname = 'm55_r8_reject_provider_onboarding_event_mutation_v1'
       AND pg_get_function_result(p.oid) = 'trigger'
  ) THEN RAISE EXCEPTION 'HOLD_P1_APPEND_ONLY_FUNCTION'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname = 'm55_r8_provider_onboarding_events_v1'
       AND t.tgname = 'm55_r8_provider_onboarding_events_immutable'
       AND NOT t.tgisinternal
       AND t.tgenabled = 'O'
       AND t.tgtype = 27
       AND (t.tgtype::int & 1) = 1
       AND (t.tgtype::int & 2) = 2
       AND (t.tgtype::int & 4) = 0
       AND (t.tgtype::int & 8) = 8
       AND (t.tgtype::int & 16) = 16
       AND (t.tgtype::int & 32) = 0
       AND t.tgfoid = ${fnOid('public.m55_r8_reject_provider_onboarding_event_mutation_v1()')}
  ) THEN RAISE EXCEPTION 'HOLD_P1_APPEND_ONLY_TRIGGER_BINDING'; END IF;
END $$;`;
}

function verifyP2CatalogPostcheck() {
  const relOps = 'public.m55_r8_provider_snapshot_sync_operations_v1';
  const relStripe = 'public.m55_r8_stripe_connected_accounts_v1';
  const rpcChecks = PROVIDER_RPC_CONTRACTS.map((c) => verifyProviderRpcContract(c)).join('\n');
  return `
DO $$
DECLARE v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF to_regclass(${pgQuote(relOps)}) IS NULL THEN RAISE EXCEPTION 'HOLD_P2_OPERATIONS_TABLE_MISSING'; END IF;
  IF NOT (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = ${pgQuote(relOps)}::regclass) THEN
    RAISE EXCEPTION 'HOLD_P2_OPERATIONS_RLS_DISABLED';
  END IF;
${verifyTableAclCanonical(relOps)}
${assertColumnCountSql(relOps, 14, 'HOLD_P2_OPERATIONS_COLUMN_COUNT')}
${assertColumnSql(relOps, 'id', 'uuid', true)}
${assertColumnSql(relOps, 'creator_economic_identity_id', 'uuid', true)}
${assertColumnSql(relOps, 'stripe_account_id', 'text', true)}
${assertColumnSql(relOps, 'operation_kind', 'text', true)}
${assertColumnSql(relOps, 'idempotency_digest', 'text', true)}
${assertColumnSql(relOps, 'operation_generation', 'bigint', true)}
${assertColumnSql(relOps, 'status', 'text', true)}
${assertColumnSql(relOps, 'lease_expires_at', 'timestamp with time zone', true)}
${assertColumnSql(relOps, 'reserved_at', 'timestamp with time zone', true)}
${assertColumnSql(relOps, 'completed_at', 'timestamp with time zone', false)}
${assertColumnSql(relOps, 'outcome', 'text', false)}
${assertColumnSql(relOps, 'error_code', 'text', false)}
${assertColumnSql(relOps, 'observation_started_at', 'timestamp with time zone', false)}
${assertColumnSql(relOps, 'observation_completed_at', 'timestamp with time zone', false)}
${assertColumnDefaultSql(relOps, 'id', 'gen_random_uuid()')}
${assertColumnDefaultSql(relOps, 'status', "'PENDING'::text")}
${assertColumnDefaultSql(relOps, 'reserved_at', 'now()')}
${assertColumnNoDefaultSql(relOps, 'operation_generation')}
${assertPkSql(relOps, 'id', 'HOLD_P2_OPERATIONS_PK')}
${assertFkRestrictSql(relOps, 'creator_economic_identity_id', 'HOLD_P2_OPERATIONS_FK')}
${assertUniqueColsSql(relOps, 'creator_economic_identity_id, idempotency_digest', 'HOLD_P2_OPERATIONS_SCOPED_UNIQUE', 'm55_r8_provider_sync_scoped_idempotency')}
${assertCheckExactSetSql(
    relOps,
    [
      "CHECK ((operation_kind = ANY (ARRAY['CREATOR_POST'::text, 'WEBHOOK'::text, 'SESSION_RETURN'::text, 'CAPABILITY_DOWNGRADE'::text])))",
      'CHECK ((operation_generation > 0))',
      "CHECK ((status = ANY (ARRAY['PENDING'::text, 'COMPLETED'::text, 'FAILED'::text])))",
      "CHECK (((outcome IS NULL) OR (outcome = ANY (ARRAY['SYNCED'::text, 'NOOP_UNCHANGED'::text]))))",
    ],
    'HOLD_P2_OPERATIONS_CHECK_CONTRACT',
  )}
${assertIndexSql({
    rel: relOps,
    name: 'm55_r8_provider_sync_ops_economic_reserved_idx',
    cols: ['creator_economic_identity_id', 'reserved_at'],
    unique: false,
    descFlags: [false, true],
    predicateExact: null,
    holdName: 'HOLD_P2_OPERATIONS_RESERVED_IDX',
  })}
${assertIndexSql({
    rel: relOps,
    name: 'm55_r8_provider_sync_ops_economic_status_idx',
    cols: ['creator_economic_identity_id', 'status'],
    unique: false,
    descFlags: [false, false],
    predicateExact: "(status = 'PENDING'::text)",
    holdName: 'HOLD_P2_OPERATIONS_ECONOMIC_STATUS_IDX',
  })}
${verifyTableAclCanonical(relStripe)}
${assertColumnSql(relStripe, 'provider_sync_fence_generation', 'bigint', true)}
${assertColumnSql(relStripe, 'provider_capability_downgrade_active', 'boolean', true)}
${assertColumnSql(relStripe, 'provider_capability_transition_observed_at', 'timestamp with time zone', false)}
${assertColumnDefaultSql(relStripe, 'provider_sync_fence_generation', '0')}
${assertColumnDefaultSql(relStripe, 'provider_capability_downgrade_active', 'false')}
${assertColumnNoDefaultSql(relStripe, 'provider_capability_transition_observed_at')}
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = ${pgQuote(relStripe)}::regclass AND c.contype = 'c'
       AND ${normalizeCatalogExprSql('pg_get_constraintdef(c.oid)')} = 'CHECK ((provider_sync_fence_generation >= 0))'
  ) THEN RAISE EXCEPTION 'HOLD_P2_STRIPE_FENCE_CHECK'; END IF;
  IF to_regprocedure(${pgQuote(LEGACY_WEBHOOK_SIG)}) IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_LEGACY_WEBHOOK_SIGNATURE_PRESENT';
  END IF;
  IF to_regprocedure('extensions.digest(bytea, text)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_EXTENSIONS_DIGEST_MISSING';
  END IF;
  IF NOT has_function_privilege('service_role', to_regprocedure('extensions.digest(bytea, text)'), 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_EXTENSIONS_DIGEST_SERVICE_ROLE_DENIED';
  END IF;
END $$;
${rpcChecks}
${PROVIDER_RPC_CONTRACTS.map((c) => verifyRpcExecuteAclDeep(c.sig)).join('\n')}`;
}

function verifyPredecessorHistoryPack(version, name, statements, opts = {}) {
  const phaseGate =
    opts.onlyWhenPhase === 'AFTER_P2'
      ? `  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);\n`
      : '';
  const phaseReturn =
    opts.onlyWhenPhase === 'AFTER_P2'
      ? `  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;\n`
      : '';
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
${phaseGate}BEGIN
${phaseReturn}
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

function verifyP1PostObjects() {
  return `
DO $$
BEGIN
  IF to_regclass('public.m55_r8_creator_tax_profiles_v1') IS NULL THEN RAISE EXCEPTION 'HOLD_P1_TAX_TABLE_MISSING'; END IF;
  IF to_regclass('public.m55_r8_stripe_connected_accounts_v1') IS NULL THEN RAISE EXCEPTION 'HOLD_P1_STRIPE_TABLE_MISSING'; END IF;
  IF to_regclass('public.m55_r8_provider_onboarding_sessions_v1') IS NULL THEN RAISE EXCEPTION 'HOLD_P1_SESSIONS_TABLE_MISSING'; END IF;
  IF to_regclass('public.m55_r8_provider_onboarding_events_v1') IS NULL THEN RAISE EXCEPTION 'HOLD_P1_EVENTS_TABLE_MISSING'; END IF;
END $$;`;
}

function verifyP2PostObjects() {
  return `
DO $$
BEGIN
  IF ${fnOid('public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)')} IS NULL THEN
    RAISE EXCEPTION 'HOLD_P2_SYNC_RESERVE_MISSING';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_referral_readiness_met_v1'
  ) THEN
    RAISE EXCEPTION 'HOLD_P3_READINESS_RPC_PRESENT';
  END IF;
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(P3_VERSION)}) THEN
    RAISE EXCEPTION 'HOLD_P3_HISTORY_PRESENT';
  END IF;
END $$;`;
}

function buildMigrationApply(pack, { preludeSql, postApplySql, includeProviderAbsent = false, applyGo }) {
  const abs = join(REPO, pack.relPath);
  const sql = readFileSync(abs, 'utf8');
  const statements = splitAndTrim(sql);
  const guards = sliceGuardsFromRpcApply1530();
  const body = [
    `-- M55 R8 provider plane apply (Human-operated) P1/P2 packet ${PATCH}`,
    `-- version=${pack.version} name=${pack.name} statements=${statements.length}`,
    `-- wave_lock=${WAVE_LOCK_KEY} git_blob=${pack.gitBlob}`,
    `-- Requires psql -v m55_r8_provider_binding_gate=RESOLVED -v m55_r8_provider_target_ref=${PRODUCTION_REF} -v m55_r8_provider_apply_go=${applyGo}`,
    `\\set ON_ERROR_STOP on`,
    verifyHumanExecutionGates(applyGo),
    `BEGIN;`,
    `SET LOCAL lock_timeout = '5s';`,
    `SET LOCAL statement_timeout = '600s';`,
    waveLockGuard(pack.version),
    guards.identity,
    guards.historySchema,
    verifyRpcWavePrerequisite(),
    includeProviderAbsent ? verifyProviderWaveAbsent() : '',
    captureR7DefinitionMd5(),
    preludeSql || '',
    ...statements.map((s, i) => `-- statement ${i + 1} sha256 ${statementSha256(s)}\n${emitExecStatement(s)}`),
    postApplySql || '',
    verifyR7Unchanged(),
    historyInsert(pack.version, pack.name, statements),
    `COMMIT;`,
    ``,
  ].join('\n');
  return { body, statements, manifest: { version: pack.version, name: pack.name, relPath: pack.relPath, git_blob_sha1: pack.gitBlob, statement_count: statements.length, statement_sha256: statements.map(statementSha256) } };
}

function buildPreapplySql() {
  return `-- READ ONLY pre-apply P1/P2 provider plane (fail-closed) ${PATCH}
-- Requires: psql -v m55_r8_provider_binding_gate=RESOLVED -v m55_r8_provider_target_ref=${PRODUCTION_REF}
-- Binding must be proven out-of-band; postgres/postgres alone is not Production proof.
\\set ON_ERROR_STOP on
${verifyHumanPreapplyGatesHeader()}
BEGIN READ ONLY;
SELECT current_database(), current_user, pg_is_in_recovery();
SHOW transaction_read_only;
${verifyPreapplyFailClosedBody()}
ROLLBACK;
`;
}

function buildPostcheckSql(p1Pack, p2Pack) {
  const r7Path = join(REPO, R7_POSTCHECK_SOURCE_REL);
  if (sha256File(r7Path) !== R7_POSTCHECK_SOURCE_SHA256_PIN) {
    throw new Error('HOLD_R7_POSTCHECK_SOURCE_SHA256_MISMATCH_AT_SLICE');
  }
  const rpcPost = readFileSync(r7Path, 'utf8');
  const r7Marker =
    '\nDO $$\nDECLARE\n  v_oid oid;\n  v_ident text;\n  v_args text;\n  v_res text;\n  v_cfg text[];\n  v_owner name;\n  v_service_role oid;\n  v_postgres oid;\n  v_owner_oid oid;\n  v_acl record;\n  v_service_execute_grants int;\nBEGIN\n  v_oid := to_regprocedure(\'public.m55_r7_creator_referral_issue_or_get_v1(uuid,uuid,uuid,text)\');';
  const r7Start = rpcPost.indexOf(r7Marker);
  const r7End = rpcPost.indexOf("PERFORM set_config('m55.r8.wave.r7_rotate_def_md5'", r7Start);
  const r7EndBlock = rpcPost.indexOf('END $$;', r7End) + 'END $$;'.length;
  const r7CanonicalBlock = rpcPost.slice(r7Start, r7EndBlock);

  const p1History = verifyPredecessorHistoryPack(p1Pack.manifest.version, p1Pack.manifest.name, p1Pack.statements);
  const p2History = verifyPredecessorHistoryPack(p2Pack.manifest.version, p2Pack.manifest.name, p2Pack.statements, {
    onlyWhenPhase: 'AFTER_P2',
  });

  return `-- READ ONLY postcheck P1/P2 provider plane ${PATCH}
-- Invoke: psql -v m55_r8_provider_postcheck_phase=AFTER_P1|AFTER_P2 -f ...
\\set ON_ERROR_STOP on
SELECT set_config('m55.r8.provider.postcheck.phase', :'m55_r8_provider_postcheck_phase', false);
BEGIN READ ONLY;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_present text[];
BEGIN
  IF v_phase IS NULL OR length(trim(v_phase)) = 0 THEN
    RAISE EXCEPTION 'HOLD_POSTCHECK_PHASE_UNSET';
  END IF;
  IF v_phase NOT IN ('AFTER_P1', 'AFTER_P2') THEN
    RAISE EXCEPTION 'HOLD_POSTCHECK_PHASE_INVALID: %', v_phase;
  END IF;
  IF EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations m
     WHERE m.version = ${pgQuote(P3_VERSION)}
  ) THEN
    RAISE EXCEPTION 'HOLD_P3_HISTORY_PRESENT';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_referral_readiness_met_v1'
  ) THEN
    RAISE EXCEPTION 'HOLD_P3_READINESS_RPC_PRESENT';
  END IF;
  IF v_phase = 'AFTER_P1' THEN
    IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(P1.version)}) THEN
      RAISE EXCEPTION 'HOLD_P1_HISTORY_MISSING';
    END IF;
    IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(P2.version)}) THEN
      RAISE EXCEPTION 'HOLD_P2_HISTORY_UNEXPECTED_AFTER_P1_ONLY';
    END IF;
    IF (SELECT count(*)::bigint FROM public.m55_r8_stripe_connected_accounts_v1) <> 0 THEN
      RAISE EXCEPTION 'HOLD_STRIPE_CONNECTED_ACCOUNTS_NOT_EMPTY_AFTER_P1';
    END IF;
    IF (SELECT count(*)::bigint FROM public.m55_r8_provider_onboarding_events_v1) <> 0 THEN
      RAISE EXCEPTION 'HOLD_PROVIDER_ONBOARDING_EVENTS_NOT_EMPTY_AFTER_P1';
    END IF;
  ELSIF v_phase = 'AFTER_P2' THEN
    IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(P1.version)}) THEN
      RAISE EXCEPTION 'HOLD_P1_HISTORY_MISSING';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(P2.version)}) THEN
      RAISE EXCEPTION 'HOLD_P2_HISTORY_MISSING';
    END IF;
    IF ${fnOid('public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)')} IS NULL THEN
      RAISE EXCEPTION 'HOLD_P2_SYNC_RESERVE_MISSING';
    END IF;
  END IF;
END $$;

${p1History}
${p2History}

${verifyP1CatalogPostcheck()}
${verifyP2CatalogPostcheck()}

${r7CanonicalBlock}
DO $$
BEGIN
  RAISE NOTICE 'M55_R8_POSTCHECK_VERDICT: PASS phase=%', current_setting('m55.r8.provider.postcheck.phase', true);
END $$;
ROLLBACK;
`;
}

let p1Pack;
let p2Pack;
if (process.env.M55_R8_HUMAN_INDEX_ONLY !== '1') {
  p1Pack = buildMigrationApply(P1, {
    includeProviderAbsent: true,
    postApplySql: verifyP1PostObjects(),
    applyGo: 'P1',
  });
  p2Pack = buildMigrationApply(P2, {
    includeProviderAbsent: false,
    applyGo: 'P2',
    preludeSql: `
${verifyPredecessorHistoryPack(P1.version, P1.name, p1Pack.statements)}
${verifyP2BackfillTargetsAbsent()}
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN
    RAISE EXCEPTION 'HOLD_EXTENSIONS_SCHEMA_MISSING';
  END IF;
  IF to_regclass('public.m55_r8_creator_tax_profiles_v1') IS NULL THEN RAISE EXCEPTION 'HOLD_P1_PLANE_MISSING'; END IF;
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(P2.version)}) THEN
    RAISE EXCEPTION 'HOLD_P2_ALREADY_APPLIED';
  END IF;
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = ${pgQuote(P3_VERSION)}) THEN
    RAISE EXCEPTION 'HOLD_P3_HISTORY_PRESENT';
  END IF;
  IF (${P2_PARTIAL_OBJECT_CHECKS}) THEN
    RAISE EXCEPTION 'HOLD_P2_OBJECTS_ALREADY_PRESENT';
  END IF;
END $$;
${verifyPgcryptoDigestApplyClosed()}`,
    postApplySql: verifyP2PostObjects(),
  });
}

const paths = {
  preapply: join(OUT, 'm55_r8_prod_provider_p1_p2_preapply_readonly_v1.sql'),
  applyP1: join(OUT, 'm55_r8_prod_provider_p1_apply_v1.sql'),
  applyP2: join(OUT, 'm55_r8_prod_provider_p2_apply_v1.sql'),
  postcheck: join(OUT, 'm55_r8_prod_provider_p1_p2_postcheck_readonly_v1.sql'),
  manifest: join(OUT, 'M55_R8_PROVIDER_P1_P2_STATEMENT_MANIFEST_v1.json'),
  shaPins: join(OUT, 'm55_r8_prod_provider_p1_p2_sql_sha256_v1.txt'),
  humanIndex: join(OUT, 'm55_r8_prod_provider_p1_p2_execution_human_index_v1.txt'),
};

const HUMAN_INDEX_ONLY = process.env.M55_R8_HUMAN_INDEX_ONLY === '1';

mkdirSync(OUT, { recursive: true });
if (!HUMAN_INDEX_ONLY) {
writeFileSync(paths.preapply, buildPreapplySql());
writeFileSync(paths.applyP1, p1Pack.body);
writeFileSync(paths.applyP2, p2Pack.body);
writeFileSync(paths.postcheck, buildPostcheckSql(p1Pack, p2Pack));
writeFileSync(
  paths.manifest,
  JSON.stringify(
    {
      schema: 'm55.r8.provider-p1-p2-statement-manifest.final',
      packet_patch: PATCH,
      wave_lock_key: WAVE_LOCK_KEY,
      production_execution_gate: 'SERVER_SIDE_BINDING_MUST_NOT_BE_UNKNOWN',
      canonical_guard_source: {
        relPath: RPC_GUARD_SOURCE_REL,
        sha256: RPC_GUARD_SOURCE_SHA256_PIN,
      },
      r7_postcheck_extract_source: {
        relPath: R7_POSTCHECK_SOURCE_REL,
        sha256: R7_POSTCHECK_SOURCE_SHA256_PIN,
      },
      sha_bind_working_directory: 'repository_root',
      production_target_ref: PRODUCTION_REF,
      p1: p1Pack.manifest,
      p2: p2Pack.manifest,
      deferred: { version: P3_VERSION, name: 'm55_r8_r7_referral_operating_model_gate_v1' },
    },
    null,
    2,
  ) + '\n',
);

const shaBlock = [
  'm55_r8_prod_provider_p1_p2_preapply_readonly_v1.sql',
  'm55_r8_prod_provider_p1_apply_v1.sql',
  'm55_r8_prod_provider_p2_apply_v1.sql',
  'm55_r8_prod_provider_p1_p2_postcheck_readonly_v1.sql',
]
  .map((name) => `${sha256File(join(OUT, name))}  scripts/sql/production/r8/${name}`)
  .join('\n');
writeFileSync(
  paths.shaPins,
  `# P1/P2 provider SQL SHA-256 (bind before Production execution) ${PATCH}\n# sha_bind_working_directory: repository_root\n# Run from repository root:\n#   shasum -a 256 -c scripts/sql/production/r8/m55_r8_prod_provider_p1_p2_sql_sha256_v1.txt\n# binding_gate=RESOLVED alone is insufficient; binding_evidence_ref must cite independent close evidence.\n${shaBlock}\n`,
);
}

function humanShaGate() {
  const acquireSha = sha256File(join(REPO, ACQUIRE_REL));
  return `cd "$(git rev-parse --show-toplevel)" || exit 1
if ! shasum -a 256 -c scripts/sql/production/r8/m55_r8_prod_provider_p1_p2_sql_sha256_v1.txt; then
  printf 'HOLD_SHA256_MISMATCH\\n' >&2
  exit 1
fi
ACQUIRE_SHA_EXPECTED='${acquireSha}'
ACQUIRE_SHA_ACTUAL="$(shasum -a 256 scripts/sql/production/r8/m55_r8_prod_execution_connection_acquire_v1.sh | awk '{print $1}')"
if [[ -z "$ACQUIRE_SHA_ACTUAL" || "$ACQUIRE_SHA_ACTUAL" != "$ACQUIRE_SHA_EXPECTED" ]]; then
  printf 'HOLD_ACQUIRE_SCRIPT_SHA256_MISMATCH\\n' >&2
  exit 1
fi`;
}

function humanHistoricalBindingCloseGate() {
  return `if [[ -z "\${M55_R8_PROVIDER_BINDING_EVIDENCE_REF:-}" ]]; then
  printf 'HOLD_BINDING_EVIDENCE_REF_UNSET\\n' >&2
  exit 1
fi
if [[ "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == *'<'* || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == *'>'* \\
   || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == '<BINDING_CLOSE_EVIDENCE_ID>' \\
   || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == '<INDEPENDENT_BINDING_CLOSE_EVIDENCE_ID>' ]]; then
  printf 'HOLD_BINDING_EVIDENCE_PLACEHOLDER_UNSUBSTITUTED\\n' >&2
  exit 1
fi
if [[ "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == 'RESOLVED' \\
   || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == 'UNKNOWN' \\
   || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == 'YES' \\
   || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == 'TRUE' \\
   || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == '1' \\
   || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == LOCAL_* \\
   || \${#M55_R8_PROVIDER_BINDING_EVIDENCE_REF} -lt 16 \\
   || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" != '${BINDING_CLOSE_CITATION}' ]]; then
  printf 'HOLD_BINDING_EVIDENCE_REF_NOT_INDEPENDENT_CITATION\\n' >&2
  exit 1
fi
# Historical close remains pinned to the collected deployment. It is not current Production proof.
if [[ -z "\${M55_R8_BINDING_CLOSE_DEPLOYMENT_ID:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_COMMIT:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_HOSTNAME:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_CANONICAL_ALIAS:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_VERCEL_TEAM:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_VERCEL_PROJECT:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_VERCEL_PROJECT_ID:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_ENVIRONMENT:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_BRANCH:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_SUPABASE_REF:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_SOURCE_IDENTITY:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_PREFLIGHT:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_PRODUCTION_IDENTITY_EXACT:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_SUPABASE_URL_EXACT:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_CREDENTIAL_EXACT:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_EXIT_CODE:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_CREDENTIAL_KIND:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_PROVENANCE:-}" ]]; then
  printf 'HOLD_BINDING_CLOSE_EVIDENCE_MISSING\\n' >&2
  exit 1
fi
if [[ "$M55_R8_BINDING_CLOSE_SOURCE_IDENTITY" != 'GREEN' \\
   || "$M55_R8_BINDING_CLOSE_PREFLIGHT" != 'GREEN' \\
   || "$M55_R8_BINDING_CLOSE_PRODUCTION_IDENTITY_EXACT" != 'true' \\
   || "$M55_R8_BINDING_CLOSE_SUPABASE_URL_EXACT" != 'true' \\
   || "$M55_R8_BINDING_CLOSE_CREDENTIAL_EXACT" != 'true' \\
   || "$M55_R8_BINDING_CLOSE_EXIT_CODE" != '0' \\
   || "$M55_R8_BINDING_CLOSE_CREDENTIAL_KIND" != '${BINDING_CLOSE_CREDENTIAL_KIND}' ]]; then
  printf 'HOLD_BINDING_CLOSE_RESULT_NOT_GREEN\\n' >&2
  exit 1
fi
if [[ "$M55_R8_BINDING_CLOSE_DEPLOYMENT_ID" != '${BINDING_CLOSE_DEPLOYMENT_ID}' \\
   || "$M55_R8_BINDING_CLOSE_COMMIT" != '${BINDING_CLOSE_COMMIT}' \\
   || "$M55_R8_BINDING_CLOSE_HOSTNAME" != '${BINDING_CLOSE_HOSTNAME}' \\
   || "$M55_R8_BINDING_CLOSE_CANONICAL_ALIAS" != '${BINDING_CLOSE_CANONICAL_ALIAS}' \\
   || "$M55_R8_BINDING_CLOSE_VERCEL_TEAM" != '${BINDING_CLOSE_VERCEL_TEAM}' \\
   || "$M55_R8_BINDING_CLOSE_VERCEL_PROJECT" != '${BINDING_CLOSE_VERCEL_PROJECT}' \\
   || "$M55_R8_BINDING_CLOSE_VERCEL_PROJECT_ID" != '${BINDING_CLOSE_VERCEL_PROJECT_ID}' \\
   || "$M55_R8_BINDING_CLOSE_ENVIRONMENT" != '${BINDING_CLOSE_ENVIRONMENT}' \\
   || "$M55_R8_BINDING_CLOSE_BRANCH" != '${BINDING_CLOSE_BRANCH}' \\
   || "$M55_R8_BINDING_CLOSE_SUPABASE_REF" != '${PRODUCTION_REF}' \\
   || "$M55_R8_BINDING_CLOSE_PROVENANCE" != '${BINDING_CLOSE_PROVENANCE}' ]]; then
  printf 'HOLD_BINDING_CLOSE_EVIDENCE_MISMATCH\\n' >&2
  exit 1
fi
printf 'HISTORICAL_BINDING_CLOSE_CONSUMED\\n'`;
}

function freshExecutionEvidenceVerifierNodeSource() {
  return `import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
const DOMAIN='${FRESH_EXECUTION_EVIDENCE_DOMAIN}';
const SCHEMA='${FRESH_EXECUTION_EVIDENCE_SCHEMA}';
const MAX_TTL=${FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS};
const MAX_PROOF_AGE=${FRESH_EXECUTION_EVIDENCE_MAX_PROOF_AGE_MS};
const MAX_CONFIRM_TO_ISSUE=${FRESH_EXECUTION_EVIDENCE_MAX_CONFIRM_TO_ISSUE_MS};
const HISTORICAL_DPL='${BINDING_CLOSE_DEPLOYMENT_ID}';
const HISTORICAL_COMMIT='${BINDING_CLOSE_COMMIT}';
const PINNED_TEAM='${BINDING_CLOSE_VERCEL_TEAM}';
const PINNED_PROJECT='${BINDING_CLOSE_VERCEL_PROJECT}';
const PINNED_PROJECT_ID='${BINDING_CLOSE_VERCEL_PROJECT_ID}';
const PINNED_BRANCH='${BINDING_CLOSE_BRANCH}';
const PINNED_ALIAS='${BINDING_CLOSE_CANONICAL_ALIAS}';
const PINNED_REF='${PRODUCTION_REF}';
const HOST_RE=/^m55-webv2-[a-z0-9]{9}-m55-official\\.vercel\\.app$/;
const TRUST=[{id:'${HUMAN_ED25519_TRUST_KEY_ID}',b64:'${HUMAN_ED25519_PUBLIC_KEY_SPKI_DER_BASE64}',sha:'${HUMAN_ED25519_PUBLIC_KEY_SPKI_DER_SHA256}'}];
const KEYS=['schema','domain','trustKeyId','trustPublicKeySpkiSha256','proofArtifactSha256','proofExecutedAtMs','independentConfirmedAtMs','approvalIssuedAtMs','approvalExpiresAtMs','vercelTeam','vercelProject','vercelProjectId','vercelTarget','deploymentId','commitSha','branch','deploymentHostname','canonicalProductionAlias','supabaseProjectRef','proofProductionIdentityExact','proofSupabaseUrlExact','proofCredentialExact','productionStepGo'];
const fail=(m)=>{console.error(m);process.exit(1);};
const loadKey=(b64,sha)=>{const der=Buffer.from(b64,'base64');if(createHash('sha256').update(der).digest('hex')!==sha)fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');const key=createPublicKey({key:der,type:'spki',format:'der'});if(key.asymmetricKeyType!=='ed25519')fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');return key;};
const canonical=(obj)=>{if(!obj||typeof obj!=='object'||Array.isArray(obj))fail('HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN');const seen=new Set(Object.keys(obj));for(const k of KEYS){if(!seen.has(k))fail('HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN');seen.delete(k);}if(seen.size)fail('HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN');const ordered={};for(const k of KEYS)ordered[k]=obj[k];return JSON.stringify(ordered);};
const int=(v)=>typeof v==='number'&&Number.isSafeInteger(v);
const sigOk=(v)=>typeof v==='string'&&/^[A-Za-z0-9_-]{86}$/.test(v)&&Buffer.from(v,'base64url').length===64;
const _cli=process.argv.includes('--')?process.argv.slice(process.argv.indexOf('--')+1):process.argv.slice(1);
const [artifactPath,approvalPath,sigPath,stepGo]=_cli;
const env=(k)=>process.env[k]??'';
if(!artifactPath||!approvalPath||!sigPath||!stepGo)fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISSING');
const artifact=readFileSync(artifactPath);
if(artifact.length<1||artifact.length>2048)fail('HOLD_FRESH_EXECUTION_EVIDENCE_ARTIFACT_UNREADABLE');
const artifactSha=createHash('sha256').update(artifact).digest('hex');
let proof;try{proof=JSON.parse(artifact.toString('utf8').trim());}catch{fail('HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN');}
const proofRaw=JSON.stringify({deployment:proof.deployment,commit:proof.commit,productionIdentityExact:true,supabaseUrlExact:true,credentialExact:true});
if(artifact.toString('utf8').trim()!==proofRaw||proof.productionIdentityExact!==true||proof.supabaseUrlExact!==true||proof.credentialExact!==true)fail('HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN');
const approvalRaw=readFileSync(approvalPath,'utf8').trim();
let approvalObj;try{approvalObj=JSON.parse(approvalRaw);}catch{fail('HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN');}
if(canonical(approvalObj)!==approvalRaw)fail('HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN');
const sigRaw=readFileSync(sigPath,'utf8').trim();
if(!sigOk(sigRaw))fail('HOLD_FRESH_EXECUTION_SIGNATURE_INVALID');
const anchor=TRUST.find((row)=>row.id===approvalObj.trustKeyId&&row.sha===approvalObj.trustPublicKeySpkiSha256);
if(!anchor)fail('HOLD_FRESH_EXECUTION_SIGNATURE_INVALID');
const key=loadKey(anchor.b64,anchor.sha);
const message=Buffer.from(JSON.stringify([DOMAIN,JSON.parse(canonical(approvalObj))]));
if(!verify(null,message,key,Buffer.from(sigRaw,'base64url')))fail('HOLD_FRESH_EXECUTION_SIGNATURE_INVALID');
const now=Date.now();
const {proofExecutedAtMs,independentConfirmedAtMs,approvalIssuedAtMs,approvalExpiresAtMs}=approvalObj;
if(!int(proofExecutedAtMs)||!int(independentConfirmedAtMs)||!int(approvalIssuedAtMs)||!int(approvalExpiresAtMs))fail('HOLD_FRESH_EXECUTION_EVIDENCE_STALE');
if(approvalExpiresAtMs-approvalIssuedAtMs>MAX_TTL||approvalExpiresAtMs-approvalIssuedAtMs<=0)fail('HOLD_FRESH_EXECUTION_EVIDENCE_STALE');
if(approvalIssuedAtMs-independentConfirmedAtMs>MAX_CONFIRM_TO_ISSUE)fail('HOLD_FRESH_EXECUTION_EVIDENCE_STALE');
if(proofExecutedAtMs>now||independentConfirmedAtMs<proofExecutedAtMs||approvalIssuedAtMs<independentConfirmedAtMs||approvalExpiresAtMs<=approvalIssuedAtMs)fail('HOLD_FRESH_EXECUTION_EVIDENCE_STALE');
if(now<approvalIssuedAtMs||now>=approvalExpiresAtMs||now-proofExecutedAtMs>MAX_PROOF_AGE)fail('HOLD_FRESH_EXECUTION_EVIDENCE_STALE');
if(approvalObj.schema!==SCHEMA||approvalObj.domain!==DOMAIN)fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');
if(approvalObj.proofArtifactSha256!==artifactSha)fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');
if(approvalObj.productionStepGo!==stepGo)fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');
if(approvalObj.deploymentId!==proof.deployment||approvalObj.commitSha!==proof.commit)fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');
if(approvalObj.deploymentId===HISTORICAL_DPL&&approvalObj.commitSha===HISTORICAL_COMMIT)fail('HOLD_HISTORICAL_CLOSE_REUSED_AS_FRESH_EXECUTION');
if(env('M55_R8_FRESH_VERCEL_TEAM')!==PINNED_TEAM||env('M55_R8_FRESH_VERCEL_PROJECT')!==PINNED_PROJECT||env('M55_R8_FRESH_VERCEL_PROJECT_ID')!==PINNED_PROJECT_ID||env('M55_R8_FRESH_VERCEL_TARGET')!=='production'||env('M55_R8_FRESH_BRANCH')!==PINNED_BRANCH||env('M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS')!==PINNED_ALIAS||env('M55_R8_FRESH_CANONICAL_ALIAS_BOUND')!=='true'||env('M55_R8_FRESH_SUPABASE_REF')!==PINNED_REF)fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');
if(env('M55_R8_FRESH_DEPLOYMENT_ID')!==approvalObj.deploymentId||env('M55_R8_FRESH_COMMIT_SHA')!==approvalObj.commitSha||env('M55_R8_FRESH_DEPLOYMENT_HOSTNAME')!==approvalObj.deploymentHostname||approvalObj.vercelTeam!==PINNED_TEAM||approvalObj.vercelProject!==PINNED_PROJECT||approvalObj.vercelProjectId!==PINNED_PROJECT_ID||approvalObj.vercelTarget!=='production'||approvalObj.branch!==PINNED_BRANCH||approvalObj.canonicalProductionAlias!==PINNED_ALIAS||approvalObj.supabaseProjectRef!==PINNED_REF)fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');
if(!/^dpl_[a-zA-Z0-9]{8,64}$/.test(approvalObj.deploymentId)||!/^[a-f0-9]{40}$/.test(approvalObj.commitSha)||!HOST_RE.test(approvalObj.deploymentHostname))fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');
if(approvalObj.proofProductionIdentityExact!==true||approvalObj.proofSupabaseUrlExact!==true||approvalObj.proofCredentialExact!==true)fail('HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN');
console.log('FRESH_EXECUTION_EVIDENCE_VERIFIED');`;
}

function humanFreshExecutionEvidenceTrustedNodePinBlock() {
  return `# Trusted Node: path + SHA-256 must match an independent Human+GPT Node identity confirmation record for this wave.
# Runtime checks below prove file/execPath self-consistency only; ad-hoc path+sha chosen only at gate time is not independent approval.
if [[ -z "\${M55_R8_TRUSTED_NODE_BIN:-}" || -z "\${M55_R8_TRUSTED_NODE_SHA256:-}" ]]; then
  printf 'HOLD_FRESH_EXECUTION_NODE_BIN_UNTRUSTED\\n' >&2
  exit 1
fi
if [[ "\${M55_R8_TRUSTED_NODE_BIN}" != /* || ! -f "\${M55_R8_TRUSTED_NODE_BIN}" || ! -x "\${M55_R8_TRUSTED_NODE_BIN}" ]]; then
  printf 'HOLD_FRESH_EXECUTION_NODE_BIN_UNTRUSTED\\n' >&2
  exit 1
fi
M55_R8_NODE_SHA_ACTUAL="$(/usr/bin/shasum -a 256 "\${M55_R8_TRUSTED_NODE_BIN}" | /usr/bin/awk '{print $1}')"
if [[ -z "\$M55_R8_NODE_SHA_ACTUAL" || "\$M55_R8_NODE_SHA_ACTUAL" != "\${M55_R8_TRUSTED_NODE_SHA256}" ]]; then
  printf 'HOLD_FRESH_EXECUTION_NODE_BIN_MISMATCH\\n' >&2
  exit 1
fi
M55_R8_NODE_EXEC_PATH="$(/usr/bin/env -i "\${M55_R8_TRUSTED_NODE_BIN}" -p 'process.execPath' 2>/dev/null || true)"
if [[ -z "\$M55_R8_NODE_EXEC_PATH" || "\$M55_R8_NODE_EXEC_PATH" != "\${M55_R8_TRUSTED_NODE_BIN}" ]]; then
  printf 'HOLD_FRESH_EXECUTION_NODE_EXEC_MISMATCH\\n' >&2
  exit 1
fi`;
}

const SIGNING_PROCEDURE_BEGIN = '# BEGIN M55_R8_HUMAN_FRESH_EXECUTION_SIGNING_PROCEDURE_V1';
const SIGNING_PROCEDURE_END = '# END M55_R8_HUMAN_FRESH_EXECUTION_SIGNING_PROCEDURE_V1';
const PROOF_CAPTURE_BEGIN = '# BEGIN M55_R8_HUMAN_FRESH_EXECUTION_PROOF_CAPTURE_V1';
const PROOF_CAPTURE_END = '# END M55_R8_HUMAN_FRESH_EXECUTION_PROOF_CAPTURE_V1';
const HANDOFF_BEGIN = '# BEGIN M55_R8_HUMAN_GPT_INDEPENDENT_CONFIRMATION_HANDOFF_V1';
const HANDOFF_END = '# END M55_R8_HUMAN_GPT_INDEPENDENT_CONFIRMATION_HANDOFF_V1';
const SIGNING_ISSUANCE_BEGIN = '# BEGIN M55_R8_HUMAN_FRESH_EXECUTION_SIGNING_ISSUANCE_V1';
const SIGNING_ISSUANCE_END = '# END M55_R8_HUMAN_FRESH_EXECUTION_SIGNING_ISSUANCE_V1';
const SIGNING_APPROVAL_EXPIRES_OFFSET_MS =
  FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS - 5_000;
const SIGNING_APPROVAL_KEYS_JSON = JSON.stringify([
  'schema',
  'domain',
  'trustKeyId',
  'trustPublicKeySpkiSha256',
  'proofArtifactSha256',
  'proofExecutedAtMs',
  'independentConfirmedAtMs',
  'approvalIssuedAtMs',
  'approvalExpiresAtMs',
  'vercelTeam',
  'vercelProject',
  'vercelProjectId',
  'vercelTarget',
  'deploymentId',
  'commitSha',
  'branch',
  'deploymentHostname',
  'canonicalProductionAlias',
  'supabaseProjectRef',
  'proofProductionIdentityExact',
  'proofSupabaseUrlExact',
  'proofCredentialExact',
  'productionStepGo',
]);

function freshExecutionEvidenceProofCaptureShellSource() {
  return `set -euo pipefail
umask 077
_m55_r8_proof_abort() {
  local _msg="\${1:-HOLD_FRESH_EXECUTION_PROOF_CAPTURE_FAILED}"
  /bin/rm -f "\${M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH:-}" 2>/dev/null || true
  /usr/bin/printf '%s\\n' "\$_msg" >&2
  exit 1
}
REPO="\$(git rev-parse --show-toplevel)"
PROOF_CLI="\$REPO/scripts/production/m55_r8_runtime_binding_proof.ts"
for _v in M55_R8_TRUSTED_NODE_BIN M55_R8_TRUSTED_NODE_SHA256 M55_R8_FRESH_VERCEL_TEAM M55_R8_FRESH_VERCEL_PROJECT M55_R8_FRESH_VERCEL_PROJECT_ID M55_R8_FRESH_VERCEL_TARGET M55_R8_FRESH_DEPLOYMENT_ID M55_R8_FRESH_COMMIT_SHA M55_R8_FRESH_BRANCH M55_R8_FRESH_DEPLOYMENT_HOSTNAME M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS M55_R8_FRESH_CANONICAL_ALIAS_BOUND M55_R8_FRESH_SUPABASE_REF M55_R8_PROVIDER_PRODUCTION_STEP_GO M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH; do
  if [[ -z "\${!_v:-}" ]]; then
    _m55_r8_proof_abort HOLD_FRESH_EXECUTION_PROOF_CAPTURE_INPUT_MISSING
  fi
done
/bin/mkdir -p "\$(dirname "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH")"
/bin/rm -f "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" 2>/dev/null || true
PROOF_TMP="\$(mktemp -t m55r8proof.XXXXXX)"
chmod 600 "\$PROOF_TMP" 2>/dev/null || true
set +e
"\$M55_R8_TRUSTED_NODE_BIN" "\$PROOF_CLI" --human-approved-once \\
  "\$M55_R8_FRESH_DEPLOYMENT_ID" \\
  "\$M55_R8_FRESH_COMMIT_SHA" \\
  "\$M55_R8_FRESH_DEPLOYMENT_HOSTNAME" >"\$PROOF_TMP" 2>/dev/null
PROOF_RC=\$?
set -e
if [[ \$PROOF_RC -ne 0 ]]; then
  /bin/rm -f "\$PROOF_TMP"
  _m55_r8_proof_abort HOLD_FRESH_EXECUTION_PROOF_CAPTURE_FAILED
fi
if [[ ! -s "\$PROOF_TMP" ]]; then
  /bin/rm -f "\$PROOF_TMP"
  _m55_r8_proof_abort HOLD_FRESH_EXECUTION_PROOF_CAPTURE_FAILED
fi
/bin/mv -f "\$PROOF_TMP" "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH"
if ! chmod 600 "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" 2>/dev/null; then
  /bin/rm -f "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH"
  _m55_r8_proof_abort HOLD_FRESH_EXECUTION_PROOF_CAPTURE_FAILED
fi
M55_R8_PROOF_ARTIFACT_SHA256_CAPTURED="\$(/usr/bin/shasum -a 256 "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" | /usr/bin/awk '{print \$1}')"
export M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH M55_R8_FRESH_DEPLOYMENT_ID M55_R8_FRESH_COMMIT_SHA
set +e
"\$M55_R8_TRUSTED_NODE_BIN" --input-type=module <<'M55_R8_PROOF_VALIDATE_V1'
import { readFileSync } from 'node:fs';
const fail = () => process.exit(1);
const artifact = readFileSync(process.env.M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH);
if (artifact.length < 1 || artifact.length > 2048) fail();
const raw = artifact.toString('utf8').trim();
let proof;
try { proof = JSON.parse(raw); } catch { fail(); }
const canonical = JSON.stringify({ deployment: proof.deployment, commit: proof.commit, productionIdentityExact: true, supabaseUrlExact: true, credentialExact: true });
if (raw !== canonical || proof.productionIdentityExact !== true || proof.supabaseUrlExact !== true || proof.credentialExact !== true) fail();
if (proof.deployment !== process.env.M55_R8_FRESH_DEPLOYMENT_ID || proof.commit !== process.env.M55_R8_FRESH_COMMIT_SHA) fail();
M55_R8_PROOF_VALIDATE_V1
PROOF_VALIDATE_RC=\$?
set -e
if [[ \$PROOF_VALIDATE_RC -ne 0 ]]; then
  /bin/rm -f "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH"
  _m55_r8_proof_abort HOLD_FRESH_EXECUTION_PROOF_CAPTURE_FAILED
fi
export M55_R8_PROOF_EXECUTED_AT_MS="\$("\$M55_R8_TRUSTED_NODE_BIN" -p 'String(Date.now())')"
/usr/bin/printf 'M55_R8_FRESH_EXECUTION_PROOF_CAPTURE_COMPLETE\\n'
/usr/bin/printf 'M55_R8_PROOF_CAPTURE_EXIT_CODE=0\\n'
/usr/bin/printf 'M55_R8_PROOF_ARTIFACT_SHA256=%s\\n' "\$M55_R8_PROOF_ARTIFACT_SHA256_CAPTURED"
/usr/bin/printf 'M55_R8_PROOF_EXECUTED_AT_MS=%s\\n' "\$M55_R8_PROOF_EXECUTED_AT_MS"
/usr/bin/printf 'M55_R8_PROOF_CAPTURE_STEP_GO=%s\\n' "\$M55_R8_PROVIDER_PRODUCTION_STEP_GO"`;
}

function freshExecutionEvidenceSigningIssuanceShellSource() {
  return `set -euo pipefail
umask 077
_m55_r8_sign_cleanup_all() {
  /bin/rm -f \\
    "\${M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH:-}" \\
    "\${M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH:-}" \\
    "\${M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH:-}.part" \\
    "\${M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH:-}.part" 2>/dev/null || true
}
trap '_m55_r8_sign_cleanup_all; exit 130' INT
trap '_m55_r8_sign_cleanup_all; exit 143' TERM
_m55_r8_sign_abort() {
  local _msg="\${1:-HOLD_FRESH_EXECUTION_SIGNING_PROCEDURE_FAILED}"
  _m55_r8_sign_cleanup_all
  /usr/bin/printf '%s\\n' "\$_msg" >&2
  exit 1
}
M55_R8_HUMAN_ED25519_SIGNING_KEY_PATH="${HUMAN_ED25519_SIGNING_KEY_PATH}"
M55_R8_REGISTERED_TRUST_KEY_ID="${HUMAN_ED25519_TRUST_KEY_ID}"
M55_R8_REGISTERED_TRUST_SPKI_SHA256="${HUMAN_ED25519_PUBLIC_KEY_SPKI_DER_SHA256}"
for _v in M55_R8_TRUSTED_NODE_BIN M55_R8_TRUSTED_NODE_SHA256 M55_R8_FRESH_VERCEL_TEAM M55_R8_FRESH_VERCEL_PROJECT M55_R8_FRESH_VERCEL_PROJECT_ID M55_R8_FRESH_VERCEL_TARGET M55_R8_FRESH_DEPLOYMENT_ID M55_R8_FRESH_COMMIT_SHA M55_R8_FRESH_BRANCH M55_R8_FRESH_DEPLOYMENT_HOSTNAME M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS M55_R8_FRESH_CANONICAL_ALIAS_BOUND M55_R8_FRESH_SUPABASE_REF M55_R8_PROVIDER_PRODUCTION_STEP_GO M55_R8_INDEPENDENT_CONFIRMED_STEP_GO M55_R8_PROOF_ARTIFACT_SHA256 M55_R8_PROOF_EXECUTED_AT_MS M55_R8_INDEPENDENT_CONFIRMED_AT_MS M55_R8_APPROVAL_ISSUED_AT_MS M55_R8_APPROVAL_EXPIRES_AT_MS M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH; do
  if [[ -z "\${!_v:-}" ]]; then
    _m55_r8_sign_abort HOLD_FRESH_EXECUTION_SIGNING_INPUT_MISSING
  fi
done
if [[ "\$M55_R8_INDEPENDENT_CONFIRMED_STEP_GO" != "\$M55_R8_PROVIDER_PRODUCTION_STEP_GO" ]]; then
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_STEP_GO_MISMATCH
fi
/bin/mkdir -p "\$(dirname "\$M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH")" "\$(dirname "\$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH")"
_m55_r8_sign_cleanup_all
if [[ ! -f "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" || ! -s "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" ]]; then
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_PROOF_ARTIFACT_MISSING
fi
M55_R8_PROOF_ARTIFACT_SHA256_COMPUTED="\$(/usr/bin/shasum -a 256 "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" | /usr/bin/awk '{print \$1}')"
if [[ "\$M55_R8_PROOF_ARTIFACT_SHA256" != "\$M55_R8_PROOF_ARTIFACT_SHA256_COMPUTED" ]]; then
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_PROOF_DIGEST_MISMATCH
fi
export M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH M55_R8_FRESH_DEPLOYMENT_ID M55_R8_FRESH_COMMIT_SHA
set +e
"\$M55_R8_TRUSTED_NODE_BIN" --input-type=module <<'M55_R8_PROOF_VALIDATE_V1'
import { readFileSync } from 'node:fs';
const fail = () => process.exit(1);
const artifact = readFileSync(process.env.M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH);
if (artifact.length < 1 || artifact.length > 2048) fail();
const raw = artifact.toString('utf8').trim();
let proof;
try { proof = JSON.parse(raw); } catch { fail(); }
const canonical = JSON.stringify({ deployment: proof.deployment, commit: proof.commit, productionIdentityExact: true, supabaseUrlExact: true, credentialExact: true });
if (raw !== canonical || proof.productionIdentityExact !== true || proof.supabaseUrlExact !== true || proof.credentialExact !== true) fail();
if (proof.deployment !== process.env.M55_R8_FRESH_DEPLOYMENT_ID || proof.commit !== process.env.M55_R8_FRESH_COMMIT_SHA) fail();
M55_R8_PROOF_VALIDATE_V1
PROOF_VALIDATE_RC=\$?
set -e
if [[ \$PROOF_VALIDATE_RC -ne 0 ]]; then
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_PROOF_ARTIFACT_UNREADABLE
fi
export M55_R8_HUMAN_ED25519_SIGNING_KEY_PATH M55_R8_REGISTERED_TRUST_KEY_ID M55_R8_REGISTERED_TRUST_SPKI_SHA256
export M55_R8_PROOF_ARTIFACT_SHA256 M55_R8_PROOF_EXECUTED_AT_MS M55_R8_INDEPENDENT_CONFIRMED_AT_MS
export M55_R8_APPROVAL_ISSUED_AT_MS M55_R8_APPROVAL_EXPIRES_AT_MS M55_R8_PROVIDER_PRODUCTION_STEP_GO
export M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH
export M55_R8_FRESH_VERCEL_TEAM M55_R8_FRESH_VERCEL_PROJECT M55_R8_FRESH_VERCEL_PROJECT_ID M55_R8_FRESH_VERCEL_TARGET
export M55_R8_FRESH_DEPLOYMENT_ID M55_R8_FRESH_COMMIT_SHA M55_R8_FRESH_BRANCH M55_R8_FRESH_DEPLOYMENT_HOSTNAME
export M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS M55_R8_FRESH_CANONICAL_ALIAS_BOUND M55_R8_FRESH_SUPABASE_REF
set +e
"\$M55_R8_TRUSTED_NODE_BIN" --input-type=module <<'M55_R8_FRESH_EXECUTION_SIGN_V1'
import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const fail = () => process.exit(1);
const int = (v) => typeof v === 'number' && Number.isSafeInteger(v);
const DOMAIN = '${FRESH_EXECUTION_EVIDENCE_DOMAIN}';
const SCHEMA = '${FRESH_EXECUTION_EVIDENCE_SCHEMA}';
const KEYS = ${SIGNING_APPROVAL_KEYS_JSON};
const MAX_TTL = ${FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS};
const MAX_PROOF_AGE = ${FRESH_EXECUTION_EVIDENCE_MAX_PROOF_AGE_MS};
const MAX_CONFIRM_TO_ISSUE = ${FRESH_EXECUTION_EVIDENCE_MAX_CONFIRM_TO_ISSUE_MS};
const artifactPath = process.env.M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH;
const artifact = readFileSync(artifactPath);
const artifactSha = createHash('sha256').update(artifact).digest('hex');
if (artifactSha !== process.env.M55_R8_PROOF_ARTIFACT_SHA256) fail();
const proofExecutedAtMs = Number(process.env.M55_R8_PROOF_EXECUTED_AT_MS);
const independentConfirmedAtMs = Number(process.env.M55_R8_INDEPENDENT_CONFIRMED_AT_MS);
const approvalIssuedAtMs = Number(process.env.M55_R8_APPROVAL_ISSUED_AT_MS);
const approvalExpiresAtMs = Number(process.env.M55_R8_APPROVAL_EXPIRES_AT_MS);
if (![proofExecutedAtMs, independentConfirmedAtMs, approvalIssuedAtMs, approvalExpiresAtMs].every(int)) fail();
const now = Date.now();
if (approvalExpiresAtMs - approvalIssuedAtMs > MAX_TTL || approvalExpiresAtMs - approvalIssuedAtMs <= 0) fail();
if (approvalIssuedAtMs - independentConfirmedAtMs > MAX_CONFIRM_TO_ISSUE) fail();
if (proofExecutedAtMs > now || independentConfirmedAtMs < proofExecutedAtMs || approvalIssuedAtMs < independentConfirmedAtMs || approvalExpiresAtMs <= approvalIssuedAtMs) fail();
if (now < approvalIssuedAtMs || now >= approvalExpiresAtMs || now - proofExecutedAtMs > MAX_PROOF_AGE) fail();
const pem = readFileSync(process.env.M55_R8_HUMAN_ED25519_SIGNING_KEY_PATH);
const privateKey = createPrivateKey(pem);
const publicKey = createPublicKey(privateKey);
if (publicKey.asymmetricKeyType !== 'ed25519') fail();
const der = publicKey.export({ type: 'spki', format: 'der' });
const derivedSha = createHash('sha256').update(der).digest('hex');
const expectedSha = process.env.M55_R8_REGISTERED_TRUST_SPKI_SHA256;
const expectedKeyId = process.env.M55_R8_REGISTERED_TRUST_KEY_ID;
if (!expectedSha || !expectedKeyId || derivedSha !== expectedSha) fail();
const approval = {
  schema: SCHEMA,
  domain: DOMAIN,
  trustKeyId: expectedKeyId,
  trustPublicKeySpkiSha256: expectedSha,
  proofArtifactSha256: artifactSha,
  proofExecutedAtMs,
  independentConfirmedAtMs,
  approvalIssuedAtMs,
  approvalExpiresAtMs,
  vercelTeam: process.env.M55_R8_FRESH_VERCEL_TEAM,
  vercelProject: process.env.M55_R8_FRESH_VERCEL_PROJECT,
  vercelProjectId: process.env.M55_R8_FRESH_VERCEL_PROJECT_ID,
  vercelTarget: process.env.M55_R8_FRESH_VERCEL_TARGET,
  deploymentId: process.env.M55_R8_FRESH_DEPLOYMENT_ID,
  commitSha: process.env.M55_R8_FRESH_COMMIT_SHA,
  branch: process.env.M55_R8_FRESH_BRANCH,
  deploymentHostname: process.env.M55_R8_FRESH_DEPLOYMENT_HOSTNAME,
  canonicalProductionAlias: process.env.M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS,
  supabaseProjectRef: process.env.M55_R8_FRESH_SUPABASE_REF,
  proofProductionIdentityExact: true,
  proofSupabaseUrlExact: true,
  proofCredentialExact: true,
  productionStepGo: process.env.M55_R8_PROVIDER_PRODUCTION_STEP_GO,
};
const ordered = {};
for (const key of KEYS) ordered[key] = approval[key];
const approvalJson = JSON.stringify(ordered);
if (approvalJson !== JSON.stringify(approval)) fail();
const message = Buffer.from(JSON.stringify([DOMAIN, ordered]));
const signature = sign(null, message, privateKey).toString('base64url');
const approvalPart = process.env.M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH + '.part';
const signaturePart = process.env.M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH + '.part';
writeFileSync(approvalPart, approvalJson);
writeFileSync(signaturePart, signature);
M55_R8_FRESH_EXECUTION_SIGN_V1
SIGN_RC=\$?
set -e
if [[ \$SIGN_RC -ne 0 ]]; then
  _m55_r8_sign_cleanup_all
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_SIGNING_PROCEDURE_FAILED
fi
if [[ ! -s "\$M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH.part" || ! -s "\$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH.part" ]]; then
  _m55_r8_sign_cleanup_all
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_SIGNING_PROCEDURE_FAILED
fi
if ! /bin/mv -f "\$M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH.part" "\$M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH"; then
  _m55_r8_sign_cleanup_all
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_SIGNING_PROCEDURE_FAILED
fi
if ! /bin/mv -f "\$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH.part" "\$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH"; then
  _m55_r8_sign_cleanup_all
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_SIGNING_PROCEDURE_FAILED
fi
set +e
chmod 600 "\$M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH" 2>/dev/null
APPROVAL_CHMOD_RC=\$?
chmod 600 "\$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH" 2>/dev/null
SIGNATURE_CHMOD_RC=\$?
set -e
if [[ \$APPROVAL_CHMOD_RC -ne 0 || \$SIGNATURE_CHMOD_RC -ne 0 ]]; then
  _m55_r8_sign_cleanup_all
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_SIGNING_OUTPUT_PERMISSION_FAILED
fi
if [[ ! -s "\$M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH" || ! -s "\$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH" ]]; then
  _m55_r8_sign_cleanup_all
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_SIGNING_PROCEDURE_FAILED
fi
/usr/bin/printf 'M55_R8_FRESH_EXECUTION_SIGNING_ISSUANCE_COMPLETE\\n'`;
}

function commentWrapProcedureShell(shell) {
  return shell
    .split('\n')
    .map((line) => (line.length ? '# ' + line : '#'))
    .join('\n');
}

function humanGptIndependentConfirmationHandoffBlock() {
  return `${HANDOFF_BEGIN}
# Human/GPT independent confirmation between proof capture and signing issuance (reuse existing Human+GPT session record; no new authority).
# Do not re-run scripts/production/m55_r8_runtime_binding_proof.ts in this handoff or in signing issuance.
#
# A) Confirm proof capture stdout (exact lines) and exit code 0 from the capture session:
#    M55_R8_FRESH_EXECUTION_PROOF_CAPTURE_COMPLETE
#    M55_R8_PROOF_CAPTURE_EXIT_CODE=0
#    M55_R8_PROOF_ARTIFACT_SHA256=<64-hex>
#    M55_R8_PROOF_EXECUTED_AT_MS=<safe-integer-ms>
#    M55_R8_PROOF_CAPTURE_STEP_GO=<production step GO for this gate>
#
# B) Independently verify the private proof artifact bytes at M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH:
#    CAPTURE_DIGEST="\$(/usr/bin/shasum -a 256 "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" | /usr/bin/awk '{print \$1}')"
#    test "\$CAPTURE_DIGEST" = "<M55_R8_PROOF_ARTIFACT_SHA256 from capture stdout>"
#    test -s "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH"
#
# C) After Human+GPT agreement, export confirmation time and transcribe capture values to signing inputs (same shell session or sourced env before issuance):
#    export M55_R8_INDEPENDENT_CONFIRMED_AT_MS="\$("\$M55_R8_TRUSTED_NODE_BIN" -p 'String(Date.now())')"
#    export M55_R8_PROOF_ARTIFACT_SHA256="<digest from capture stdout>"
#    export M55_R8_PROOF_EXECUTED_AT_MS="<ms from capture stdout>"
#    export M55_R8_INDEPENDENT_CONFIRMED_STEP_GO="<step from M55_R8_PROOF_CAPTURE_STEP_GO>"
#    export M55_R8_PROVIDER_PRODUCTION_STEP_GO="<same step required by this Production gate>"
#    export M55_R8_APPROVAL_ISSUED_AT_MS="\$("\$M55_R8_TRUSTED_NODE_BIN" -p 'String(Date.now())')"
#    export M55_R8_APPROVAL_EXPIRES_AT_MS="\$("\$M55_R8_TRUSTED_NODE_BIN" -p 'String(Number(process.env.M55_R8_APPROVAL_ISSUED_AT_MS)+${SIGNING_APPROVAL_EXPIRES_OFFSET_MS})')"
#
# D) Execute only ${SIGNING_ISSUANCE_BEGIN} … ${SIGNING_ISSUANCE_END} (signing issuance does not invoke proof CLI).
${HANDOFF_END}`;
}

function humanFreshExecutionEvidenceSigningProcedureBlock() {
  return `${SIGNING_PROCEDURE_BEGIN}
${PROOF_CAPTURE_BEGIN}
${commentWrapProcedureShell(freshExecutionEvidenceProofCaptureShellSource())}
${PROOF_CAPTURE_END}
${humanGptIndependentConfirmationHandoffBlock()}
${SIGNING_ISSUANCE_BEGIN}
${commentWrapProcedureShell(freshExecutionEvidenceSigningIssuanceShellSource())}
${SIGNING_ISSUANCE_END}
${SIGNING_PROCEDURE_END}`;
}

function humanFreshExecutionEvidenceGate(stepGo) {
  const verifySrcB64 = Buffer.from(freshExecutionEvidenceVerifierNodeSource(), 'utf8').toString('base64');
  return `# Execute ${SIGNING_PROCEDURE_BEGIN} block before this gate (proof capture, then independent confirmation, then signing issuance).
# Fresh execution evidence route: scripts/production/m55_r8_runtime_binding_proof.ts
# Human Ed25519 approval (domain ${FRESH_EXECUTION_EVIDENCE_DOMAIN}) binds artifact SHA-256, proof times, metadata, and step GO.
# This is independent Human approval — not Production server-issued signed proof.
# Verifier launch: absolute pinned Node SHA + process.execPath match; env -i allowlist only; exact stdout success token (no partial match).
${humanFreshExecutionEvidenceTrustedNodePinBlock()}
if [[ -z "\${M55_R8_FRESH_VERCEL_TEAM:-}" \\
   || -z "\${M55_R8_FRESH_VERCEL_PROJECT:-}" \\
   || -z "\${M55_R8_FRESH_VERCEL_PROJECT_ID:-}" \\
   || -z "\${M55_R8_FRESH_VERCEL_TARGET:-}" \\
   || -z "\${M55_R8_FRESH_DEPLOYMENT_ID:-}" \\
   || -z "\${M55_R8_FRESH_COMMIT_SHA:-}" \\
   || -z "\${M55_R8_FRESH_BRANCH:-}" \\
   || -z "\${M55_R8_FRESH_DEPLOYMENT_HOSTNAME:-}" \\
   || -z "\${M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS:-}" \\
   || -z "\${M55_R8_FRESH_CANONICAL_ALIAS_BOUND:-}" \\
   || -z "\${M55_R8_FRESH_SUPABASE_REF:-}" \\
   || -z "\${M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH:-}" \\
   || -z "\${M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH:-}" \\
   || -z "\${M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH:-}" ]]; then
  printf 'HOLD_FRESH_EXECUTION_EVIDENCE_MISSING\\n' >&2
  exit 1
fi
if [[ ! -f "$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" || ! -f "$M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH" || ! -f "$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH" ]]; then
  printf 'HOLD_FRESH_EXECUTION_EVIDENCE_ARTIFACT_UNREADABLE\\n' >&2
  exit 1
fi
FRESH_VERIFY_STDOUT="$(mktemp -t m55r8fv.out.XXXXXX)"
FRESH_VERIFY_STDERR="$(mktemp -t m55r8fv.err.XXXXXX)"
chmod 600 "\$FRESH_VERIFY_STDOUT" "\$FRESH_VERIFY_STDERR" 2>/dev/null || true
_m55_r8_fresh_verify_cleanup() {
  /bin/rm -f "\$FRESH_VERIFY_STDOUT" "\$FRESH_VERIFY_STDERR"
}
_m55_r8_fresh_verify_fail() {
  local _combined
  _combined="\$(/bin/cat "\$FRESH_VERIFY_STDERR" "\$FRESH_VERIFY_STDOUT" 2>/dev/null || true)"
  _m55_r8_fresh_verify_cleanup
  if /usr/bin/printf '%s' "\$_combined" | /usr/bin/grep -Eq 'HOLD_[A-Z0-9_]+'; then
    /usr/bin/printf '%s\\n' "\$(/usr/bin/printf '%s' "\$_combined" | /usr/bin/grep -Eo 'HOLD_[A-Z0-9_]+' | /usr/bin/tail -n 1)" >&2
  else
    printf 'HOLD_FRESH_EXECUTION_VERIFY_OUTPUT_MISMATCH\\n' >&2
  fi
  exit 1
}
set +e
/usr/bin/env -i \\
  "M55_R8_FRESH_VERCEL_TEAM=\${M55_R8_FRESH_VERCEL_TEAM}" \\
  "M55_R8_FRESH_VERCEL_PROJECT=\${M55_R8_FRESH_VERCEL_PROJECT}" \\
  "M55_R8_FRESH_VERCEL_PROJECT_ID=\${M55_R8_FRESH_VERCEL_PROJECT_ID}" \\
  "M55_R8_FRESH_VERCEL_TARGET=\${M55_R8_FRESH_VERCEL_TARGET}" \\
  "M55_R8_FRESH_DEPLOYMENT_ID=\${M55_R8_FRESH_DEPLOYMENT_ID}" \\
  "M55_R8_FRESH_COMMIT_SHA=\${M55_R8_FRESH_COMMIT_SHA}" \\
  "M55_R8_FRESH_BRANCH=\${M55_R8_FRESH_BRANCH}" \\
  "M55_R8_FRESH_DEPLOYMENT_HOSTNAME=\${M55_R8_FRESH_DEPLOYMENT_HOSTNAME}" \\
  "M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS=\${M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS}" \\
  "M55_R8_FRESH_CANONICAL_ALIAS_BOUND=\${M55_R8_FRESH_CANONICAL_ALIAS_BOUND}" \\
  "M55_R8_FRESH_SUPABASE_REF=\${M55_R8_FRESH_SUPABASE_REF}" \\
  "\${M55_R8_TRUSTED_NODE_BIN}" --input-type=module -e "\$(/usr/bin/printf '%s' '${verifySrcB64}' | /usr/bin/base64 -d)" -- \\
  "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" \\
  "\$M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH" \\
  "\$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH" \\
  '${stepGo}' >"\$FRESH_VERIFY_STDOUT" 2>"\$FRESH_VERIFY_STDERR"
FRESH_VERIFY_RC=$?
set -e
FRESH_VERIFY_STDERR_BYTES="\$(/usr/bin/wc -c <"\$FRESH_VERIFY_STDERR" | /usr/bin/tr -d '[:space:]')"
if [[ \$FRESH_VERIFY_RC -ne 0 ]]; then
  _m55_r8_fresh_verify_fail
fi
if [[ -z "\$FRESH_VERIFY_STDERR_BYTES" || "\$FRESH_VERIFY_STDERR_BYTES" -ne 0 ]]; then
  _m55_r8_fresh_verify_fail
fi
if ! /usr/bin/printf '%s' \$'FRESH_EXECUTION_EVIDENCE_VERIFIED\\n' | /usr/bin/cmp -s - "\$FRESH_VERIFY_STDOUT"; then
  _m55_r8_fresh_verify_fail
fi
_m55_r8_fresh_verify_cleanup
printf 'FRESH_EXECUTION_EVIDENCE_ACCEPTED\\n'`;
}

function humanProductionBindingGate(stepGo) {
  return `${humanHistoricalBindingCloseGate()}
${humanFreshExecutionEvidenceGate(stepGo)}
if [[ -z "\${M55_R8_PROVIDER_PRODUCTION_STEP_GO:-}" \\
   || "$M55_R8_PROVIDER_PRODUCTION_STEP_GO" != '${stepGo}' ]]; then
  printf 'HOLD_PRODUCTION_STEP_GO_MISSING\\n' >&2
  exit 1
fi
# Historical close consumption is not Production preapply or apply approval.
printf 'PRODUCTION_BINDING_GATE_READY\\n'`;
}

function humanStepBlock({ mode, appName, psqlVars, sqlFile, expectCommit, expectPostcheckPass, stepGo }) {
  const ack = expectCommit
    ? `if ! grep -E '^COMMIT$' "$LOG_FILE" >/dev/null; then
  m55_r8_prod_preserve_step_evidence "$LOG_FILE" "HOLD_NO_DEFINITIVE_COMMIT_ACK" || true
  printf 'HOLD_NO_DEFINITIVE_COMMIT_ACK\\n' >&2
  exit 3
fi`
    : '';
  const post = expectPostcheckPass
    ? `if ! grep -E 'M55_R8_POSTCHECK_VERDICT: PASS' "$LOG_FILE" >/dev/null; then
  m55_r8_prod_preserve_step_evidence "$LOG_FILE" "HOLD_POSTCHECK_VERDICT_NOT_PASS" || true
  printf 'HOLD_POSTCHECK_VERDICT_NOT_PASS\\n' >&2
  exit 4
fi`
    : '';
  return `${humanShaGate()}
${humanProductionBindingGate(stepGo)}
SQL_BASE="$(git rev-parse --show-toplevel)/scripts/sql/production/r8"
PSQL_BIN="/opt/homebrew/opt/libpq/bin/psql"
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE PGSSLROOTCERT PGPASSFILE
unset M55_R8_CONNECTION_SYNTAX_PROBE M55_R8_TEST_HARNESS M55_R8_PASSFILE M55_R8_PASSFILE_OWNED M55_R8_CA_FILE M55_R8_PSQL_CONN_ARGS M55_R8_PGOPTIONS
umask 077
source "$SQL_BASE/m55_r8_prod_execution_connection_acquire_v1.sh"
if ! m55_r8_prod_reject_inherited_connection_state; then
  exit 6
fi
LOG_FILE="$(mktemp -t m55_r8_step.XXXXXX)" || { printf 'HOLD_LOG_MKTEMP_FAILED\\n' >&2; exit 8; }
chmod 600 "$LOG_FILE" || true
cleanup_step() {
  m55_r8_prod_finalize_step_cleanup || true
  rm -f -- "$LOG_FILE"
}
trap cleanup_step EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP
# KEY: copy from Mac Passwords, then Enter when prompted.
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
    -f "$SQL_BASE/${sqlFile}" \\
    2>&1 | tee "$LOG_FILE"
else
  env -i PATH="/opt/homebrew/opt/libpq/bin:/usr/bin:/bin" \\
    PGPASSFILE="$M55_R8_PASSFILE" \\
    PGSSLROOTCERT="$M55_R8_CA_FILE" \\
    "$PSQL_BIN" -X -w -v ON_ERROR_STOP=1 --pset=pager=off \\
    "$M55_R8_PSQL_CONN_ARGS" ${psqlVars} \\
    -f "$SQL_BASE/${sqlFile}" \\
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

const humanBindVars =
  `-v m55_r8_provider_binding_gate=RESOLVED -v m55_r8_provider_binding_evidence_ref="$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" -v m55_r8_provider_target_ref=${PRODUCTION_REF}`;

writeFileSync(
  paths.humanIndex,
  `# M55 R8 provider P1/P2 — Human execution index ${PATCH}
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
# Prerequisite: RPC wave CLOSED GREEN (${RPC_WAVE_VERSIONS.join(', ')}). P3 (${P3_VERSION}) deferred.
# Each step is a separate Human EXECUTE session. Do not continue after SHA mismatch.
#
# Step 0 (readonly preapply):
${humanStepBlock({
    mode: 'readonly',
    appName: 'm55_r8_provider_p1_p2_preapply',
    psqlVars: humanBindVars,
    sqlFile: 'm55_r8_prod_provider_p1_p2_preapply_readonly_v1.sql',
    expectCommit: false,
    expectPostcheckPass: false,
    stepGo: 'STEP_0_PREAPPLY',
  })}
#
# Step 1 (mutate P1 — separate Human apply GO):
${humanStepBlock({
    mode: 'apply',
    appName: 'm55_r8_provider_p1_apply',
    psqlVars: `${humanBindVars} -v m55_r8_provider_apply_go=P1`,
    sqlFile: 'm55_r8_prod_provider_p1_apply_v1.sql',
    expectCommit: true,
    expectPostcheckPass: false,
    stepGo: 'STEP_1_P1_APPLY',
  })}
#
# Step 2 (readonly AFTER_P1):
${humanStepBlock({
    mode: 'readonly',
    appName: 'm55_r8_provider_p1_p2_postcheck_after_p1',
    psqlVars: '-v m55_r8_provider_postcheck_phase=AFTER_P1',
    sqlFile: 'm55_r8_prod_provider_p1_p2_postcheck_readonly_v1.sql',
    expectCommit: false,
    expectPostcheckPass: true,
    stepGo: 'STEP_2_AFTER_P1',
  })}
#
# Step 3 (mutate P2 — separate Human apply GO):
${humanStepBlock({
    mode: 'apply',
    appName: 'm55_r8_provider_p2_apply',
    psqlVars: `${humanBindVars} -v m55_r8_provider_apply_go=P2`,
    sqlFile: 'm55_r8_prod_provider_p2_apply_v1.sql',
    expectCommit: true,
    expectPostcheckPass: false,
    stepGo: 'STEP_3_P2_APPLY',
  })}
#
# Step 4 (readonly AFTER_P2):
${humanStepBlock({
    mode: 'readonly',
    appName: 'm55_r8_provider_p1_p2_postcheck_after_p2',
    psqlVars: '-v m55_r8_provider_postcheck_phase=AFTER_P2',
    sqlFile: 'm55_r8_prod_provider_p1_p2_postcheck_readonly_v1.sql',
    expectCommit: false,
    expectPostcheckPass: true,
    stepGo: 'STEP_4_AFTER_P2',
  })}
#
# Bounded local validation: node scripts/sql/production/r8/m55_r8_prod_provider_p1_p2_local_validation_v1.mjs
`,
);

if (HUMAN_INDEX_ONLY) {
  console.log('human_index_only_generated', paths.humanIndex);
} else {
  console.log('provider_p1_p2_packet_generated', OUT);
  console.log('p1_statements', p1Pack.manifest.statement_count);
  console.log('p2_statements', p2Pack.manifest.statement_count);
}
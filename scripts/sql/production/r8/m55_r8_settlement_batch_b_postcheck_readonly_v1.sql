-- READ ONLY postcheck — R8 Batch-B settlement execution schema (canonical migration).
-- Invoke: psql -v m55_r8_settlement_postcheck_phase=AFTER_BATCH_B -f ...
\set ON_ERROR_STOP on
SELECT set_config('m55.r8.settlement.postcheck.phase', :'m55_r8_settlement_postcheck_phase', false);
BEGIN READ ONLY;

DO $phase$
DECLARE
  v_phase text := current_setting('m55.r8.settlement.postcheck.phase', true);
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_BATCH_B' THEN
    RAISE EXCEPTION 'HOLD_POSTCHECK_PHASE_INVALID: %', coalesce(v_phase, '<null>');
  END IF;
END $phase$;

-- Frozen migration chain identity (local bounded apply order; not full replay).
DO $hist$
DECLARE
  v_ver text;
  v_expected text[] := ARRAY[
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
    '20261218193000'
  ];
  v_missing text[];
BEGIN
  IF to_regnamespace('supabase_migrations') IS NULL THEN
    RAISE EXCEPTION 'HOLD_MIGRATION_SCHEMA_MISSING';
  END IF;
  SELECT array_agg(e ORDER BY e)
    INTO v_missing
    FROM unnest(v_expected) AS e
   WHERE NOT EXISTS (
     SELECT 1 FROM supabase_migrations.schema_migrations m WHERE m.version = e
   );
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_MIGRATION_HISTORY_MISSING: %', v_missing;
  END IF;
  SELECT m.name INTO v_ver
    FROM supabase_migrations.schema_migrations m
   WHERE m.version = '20261218193000';
  IF v_ver IS DISTINCT FROM 'm55_r8_settlement_execution_schema_v1' THEN
    RAISE EXCEPTION 'HOLD_BATCH_B_MIGRATION_NAME: %', coalesce(v_ver, '<null>');
  END IF;
END $hist$;

-- Frozen relation inventory (10 tables).
DO $tables$
DECLARE
  v_expected text[] := ARRAY[
    'm55_r8_payout_batches_v1',
    'm55_r8_payout_instructions_v1',
    'm55_r8_payout_batch_lines_v1',
    'm55_r8_payout_fee_charges_v1',
    'm55_r8_payout_attempts_v1',
    'm55_r8_provider_settlement_events_v1',
    'm55_r8_platform_liquidity_funding_sources_v1',
    'm55_r8_platform_liquidity_coverage_v1',
    'm55_r8_platform_liquidity_reservations_v1',
    'm55_r8_japanese_bank_calendar_days_v1'
  ];
  v_rel text;
  v_rls boolean;
BEGIN
  FOREACH v_rel IN ARRAY v_expected LOOP
    IF to_regclass('public.' || v_rel) IS NULL THEN
      RAISE EXCEPTION 'HOLD_TABLE_MISSING: %', v_rel;
    END IF;
    SELECT c.relrowsecurity INTO v_rls
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname = v_rel;
    IF NOT coalesce(v_rls, false) THEN
      RAISE EXCEPTION 'HOLD_RLS_DISABLED: %', v_rel;
    END IF;
  END LOOP;
END $tables$;

-- Frozen policy names (service_role-only).
DO $policies$
DECLARE
  v_expected text[] := ARRAY[
    'm55_r8_payout_batches_v1_service_role_only',
    'm55_r8_payout_instructions_v1_service_role_only',
    'm55_r8_payout_batch_lines_v1_service_role_only',
    'm55_r8_payout_fee_charges_v1_service_role_only',
    'm55_r8_payout_attempts_v1_service_role_only',
    'm55_r8_provider_settlement_events_v1_service_role_only',
    'm55_r8_platform_liquidity_funding_sources_v1_service_role_only',
    'm55_r8_platform_liquidity_coverage_v1_service_role_only',
    'm55_r8_platform_liquidity_reservations_v1_service_role_only',
    'm55_r8_japanese_bank_calendar_days_v1_service_role_only'
  ];
  v_pol text;
BEGIN
  FOREACH v_pol IN ARRAY v_expected LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.policyname = v_pol) THEN
      RAISE EXCEPTION 'HOLD_POLICY_MISSING: %', v_pol;
    END IF;
  END LOOP;
END $policies$;

-- Frozen function identities (9 functions).
DO $funcs$
DECLARE
  v_lock oid := to_regprocedure(
    'public.m55_r8_lock_payout_batch_v1(uuid,timestamptz,text,text,bigint,uuid,timestamptz,timestamptz)'
  );
  v_def boolean;
  v_cfg text[];
BEGIN
  IF v_lock IS NULL THEN RAISE EXCEPTION 'HOLD_LOCK_RPC_MISSING'; END IF;
  SELECT p.prosecdef, p.proconfig INTO v_def, v_cfg
    FROM pg_proc p WHERE p.oid = v_lock;
  IF NOT coalesce(v_def, false) THEN RAISE EXCEPTION 'HOLD_LOCK_NOT_SECURITY_DEFINER'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM unnest(coalesce(v_cfg, ARRAY[]::text[])) AS c(v)
     WHERE c.v LIKE 'search_path=%'
  ) THEN
    RAISE EXCEPTION 'HOLD_LOCK_SEARCH_PATH';
  END IF;
  IF to_regprocedure('public.m55_r8_compute_funding_economic_canon_key_v1(text,text,text,text)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_H1_MISSING';
  END IF;
  IF to_regprocedure('public.m55_r8_compute_standard_payout_fee_jpy_v1(bigint)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_H2_MISSING';
  END IF;
  IF to_regprocedure('public.m55_r8_build_lock_result_json_v1(uuid)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_H8_MISSING';
  END IF;
END $funcs$;

-- Effective table ACL contract (fail-closed).
DO $tbl_acl$
BEGIN
  IF has_table_privilege('public', 'public.m55_r8_payout_batches_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_PUBLIC_SELECT_PAYOUT_BATCHES';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_payout_batches_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_ANON_SELECT_PAYOUT_BATCHES';
  END IF;
  IF NOT has_table_privilege('service_role', 'public.m55_r8_payout_batches_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_PAYOUT_BATCHES_INSERT';
  END IF;
  IF has_table_privilege('service_role', 'public.m55_r8_platform_liquidity_funding_sources_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_FUNDING_UPDATE';
  END IF;
  IF NOT has_table_privilege('service_role', 'public.m55_r8_platform_liquidity_funding_sources_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_FUNDING_INSERT';
  END IF;
  IF has_table_privilege('service_role', 'public.m55_r8_japanese_bank_calendar_days_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_CALENDAR_INSERT';
  END IF;
  IF NOT has_table_privilege('service_role', 'public.m55_r8_japanese_bank_calendar_days_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_CALENDAR_SELECT';
  END IF;
END $tbl_acl$;

-- Function EXECUTE effective privileges.
DO $fn_acl$
DECLARE
  v_h1 oid := to_regprocedure('public.m55_r8_compute_funding_economic_canon_key_v1(text,text,text,text)');
  v_h2 oid := to_regprocedure('public.m55_r8_compute_standard_payout_fee_jpy_v1(bigint)');
  v_lock oid := to_regprocedure(
    'public.m55_r8_lock_payout_batch_v1(uuid,timestamptz,text,text,bigint,uuid,timestamptz,timestamptz)'
  );
BEGIN
  IF has_function_privilege('public', v_h1, 'EXECUTE') THEN RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_H1'; END IF;
  IF NOT has_function_privilege('service_role', v_h1, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_H1';
  END IF;
  IF has_function_privilege('service_role', v_h2, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_H2_DIRECT';
  END IF;
  IF has_function_privilege('public', v_lock, 'EXECUTE') THEN RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_LOCK'; END IF;
  IF NOT has_function_privilege('service_role', v_lock, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_LOCK';
  END IF;
  IF (SELECT rolsuper FROM pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_IS_SUPERUSER';
  END IF;
  IF (SELECT rolbypassrls FROM pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_BYPASSRLS';
  END IF;
END $fn_acl$;

-- Frozen index + constraint anchors (not count-only).
DO $constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname = 'public'
       AND i.tablename = 'm55_r8_platform_liquidity_funding_sources_v1'
       AND i.indexdef LIKE '%(economic_canon_key)%'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_ECONOMIC_CANON_KEY';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'm55_r8_payout_batches_v1_idempotency_key_unique'
       AND conrelid = 'public.m55_r8_payout_batches_v1'::regclass
  ) THEN
    RAISE EXCEPTION 'HOLD_CONSTRAINT_BATCH_IDEMPOTENCY';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'm55_r8_platform_liquidity_reservations_v1_batch_unique'
       AND conrelid = 'public.m55_r8_platform_liquidity_reservations_v1'::regclass
  ) THEN
    RAISE EXCEPTION 'HOLD_CONSTRAINT_RESERVATION_BATCH_UNIQUE';
  END IF;
END $constraints$;

DO $pass$
BEGIN
  RAISE NOTICE 'M55_R8_SETTLEMENT_BATCH_B_POSTCHECK_VERDICT: PASS phase=%',
    current_setting('m55.r8.settlement.postcheck.phase', true);
END $pass$;

COMMIT;
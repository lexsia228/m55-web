-- READ ONLY postcheck — R8 Batch-B settlement execution schema (canonical migration).
-- Invoke: psql -v m55_r8_settlement_postcheck_phase=AFTER_BATCH_B -f ...
\set ON_ERROR_STOP on
SELECT set_config('m55.r8.settlement.postcheck.phase', :'m55_r8_settlement_postcheck_phase', false);
SELECT set_config('m55.r8.settlement.batch_b_sha256_expected', :'m55_r8_settlement_batch_b_sha256_expected', false);
BEGIN READ ONLY;

DO $pin$
BEGIN
  IF current_setting('m55.r8.settlement.batch_b_sha256_expected', true)
     IS DISTINCT FROM '47dfa7d39a8e02a3d31b9e6b2970465b82593560546ad37c8ac6d3f7b002e2c3' THEN
    RAISE EXCEPTION 'HOLD_BATCH_B_SHA_PIN_MISMATCH';
  END IF;
END $pin$;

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
  v_force boolean;
  v_owner name;
BEGIN
  FOREACH v_rel IN ARRAY v_expected LOOP
    IF to_regclass('public.' || v_rel) IS NULL THEN
      RAISE EXCEPTION 'HOLD_TABLE_MISSING: %', v_rel;
    END IF;
    SELECT c.relrowsecurity, c.relforcerowsecurity, pg_get_userbyid(c.relowner)
      INTO v_rls, v_force, v_owner
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname = v_rel;
    IF NOT coalesce(v_rls, false) THEN
      RAISE EXCEPTION 'HOLD_RLS_DISABLED: %', v_rel;
    END IF;
    IF coalesce(v_force, false) THEN
      RAISE EXCEPTION 'HOLD_FORCE_RLS_UNEXPECTED: %', v_rel;
    END IF;
    IF v_owner IS DISTINCT FROM 'postgres' THEN
      RAISE EXCEPTION 'HOLD_TABLE_OWNER: % owner=%', v_rel, v_owner;
    END IF;
  END LOOP;
END $tables$;

-- Frozen column inventory from canonical migration (20261218193000…).
DO $columns$
DECLARE
  rec record;
  v_col text;
  v_missing text[];
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('m55_r8_payout_batches_v1', ARRAY['batch_id','creator_economic_identity_id','cutoff_at','idempotency_key','locked_at','instruction_id','applicable_legal_due_at']),
      ('m55_r8_payout_instructions_v1', ARRAY['instruction_id','batch_id','creator_economic_identity_id','mode','payout_due_at','settlement_payable_jpy','payout_processing_fee_jpy','payout_fee_policy_version','withholding_jpy','net_payout_jpy','parent_instruction_id','locked_at','payout_due_reliable']),
      ('m55_r8_payout_batch_lines_v1', ARRAY['commission_event_id','instruction_id','allocated_gross_commission_jpy']),
      ('m55_r8_payout_fee_charges_v1', ARRAY['fee_charge_id','instruction_id','fee_jpy','fee_policy_version','idempotency_key']),
      ('m55_r8_payout_attempts_v1', ARRAY['attempt_id','instruction_id','attempt_number','status','idempotency_key','parent_attempt_id']),
      ('m55_r8_provider_settlement_events_v1', ARRAY['provider_event_id','creator_economic_identity_id','stripe_event_id','event_type','idempotency_key','normalized_at','payload_redacted']),
      ('m55_r8_platform_liquidity_funding_sources_v1', ARRAY['funding_source_id','proof_kind','verified_evidence_digest','stripe_platform_scope_ref','balance_currency_code','balance_segment','economic_canon_key','created_at']),
      ('m55_r8_platform_liquidity_coverage_v1', ARRAY['coverage_snapshot_id','funding_source_id','observed_at','available_jpy','coverage_ratio_bps','source_label','proof_kind']),
      ('m55_r8_platform_liquidity_reservations_v1', ARRAY['reservation_id','batch_id','coverage_snapshot_id','reserved_net_jpy','created_at','released_at']),
      ('m55_r8_japanese_bank_calendar_days_v1', ARRAY['jst_year','jst_month','jst_day','classification'])
    ) AS t(rel, expected_cols)
  LOOP
    IF (SELECT count(*)::int FROM information_schema.columns c
         WHERE c.table_schema = 'public' AND c.table_name = rec.rel)
       IS DISTINCT FROM array_length(rec.expected_cols, 1) THEN
      RAISE EXCEPTION 'HOLD_COLUMN_COUNT: %', rec.rel;
    END IF;
    FOREACH v_col IN ARRAY rec.expected_cols LOOP
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns c
         WHERE c.table_schema = 'public' AND c.table_name = rec.rel AND c.column_name = v_col
      ) THEN
        v_missing := array_append(v_missing, rec.rel || '.' || v_col);
      END IF;
    END LOOP;
  END LOOP;
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_COLUMNS_MISSING: %', v_missing;
  END IF;
END $columns$;

-- Frozen column types / nullability (canonical migration contract; not live-catalog derived).
DO $col_types$
DECLARE
  rec record;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('m55_r8_payout_batches_v1', 'batch_id', 'uuid', 'NO'),
      ('m55_r8_payout_batches_v1', 'creator_economic_identity_id', 'uuid', 'NO'),
      ('m55_r8_payout_batches_v1', 'cutoff_at', 'timestamp with time zone', 'NO'),
      ('m55_r8_payout_batches_v1', 'idempotency_key', 'text', 'NO'),
      ('m55_r8_payout_batches_v1', 'locked_at', 'timestamp with time zone', 'NO'),
      ('m55_r8_payout_batches_v1', 'instruction_id', 'uuid', 'NO'),
      ('m55_r8_payout_batches_v1', 'applicable_legal_due_at', 'timestamp with time zone', 'YES'),
      ('m55_r8_payout_instructions_v1', 'instruction_id', 'uuid', 'NO'),
      ('m55_r8_payout_instructions_v1', 'mode', 'text', 'NO'),
      ('m55_r8_payout_instructions_v1', 'settlement_payable_jpy', 'bigint', 'NO'),
      ('m55_r8_payout_instructions_v1', 'net_payout_jpy', 'bigint', 'NO'),
      ('m55_r8_payout_instructions_v1', 'payout_due_reliable', 'boolean', 'NO'),
      ('m55_r8_payout_batch_lines_v1', 'commission_event_id', 'uuid', 'NO'),
      ('m55_r8_payout_batch_lines_v1', 'allocated_gross_commission_jpy', 'bigint', 'NO'),
      ('m55_r8_platform_liquidity_funding_sources_v1', 'proof_kind', 'text', 'NO'),
      ('m55_r8_platform_liquidity_funding_sources_v1', 'economic_canon_key', 'text', 'NO'),
      ('m55_r8_platform_liquidity_coverage_v1', 'available_jpy', 'bigint', 'NO'),
      ('m55_r8_platform_liquidity_coverage_v1', 'coverage_ratio_bps', 'integer', 'NO'),
      ('m55_r8_platform_liquidity_reservations_v1', 'reserved_net_jpy', 'bigint', 'NO'),
      ('m55_r8_japanese_bank_calendar_days_v1', 'classification', 'text', 'NO')
    ) AS t(rel, col, dtype, nullable)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns c
       WHERE c.table_schema = 'public'
         AND c.table_name = rec.rel
         AND c.column_name = rec.col
         AND c.data_type = rec.dtype
         AND c.is_nullable = rec.nullable
    ) THEN
      RAISE EXCEPTION 'HOLD_COLUMN_TYPE: %.% expected % nullable=%',
        rec.rel, rec.col, rec.dtype, rec.nullable;
    END IF;
  END LOOP;
END $col_types$;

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
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies p
       WHERE p.schemaname = 'public'
         AND p.policyname = v_pol
         AND p.cmd = 'ALL'
         AND p.roles = ARRAY['service_role']::name[]
         AND coalesce(p.qual, 'true') = 'true'
         AND coalesce(p.with_check, 'true') = 'true'
    ) THEN
      RAISE EXCEPTION 'HOLD_POLICY_CONTRACT: %', v_pol;
    END IF;
  END LOOP;
  IF EXISTS (
    SELECT 1 FROM pg_policies p
     WHERE p.schemaname = 'public'
       AND p.tablename LIKE 'm55_r8_%'
       AND p.policyname <> ALL (v_expected)
  ) THEN
    RAISE EXCEPTION 'HOLD_UNEXPECTED_POLICY';
  END IF;
END $policies$;

-- Frozen function identities (9 functions) — canonical migration contract.
DO $funcs$
DECLARE
  rec record;
  v_oid oid;
  v_def boolean;
  v_cfg text[];
  v_owner name;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('public.m55_r8_compute_funding_economic_canon_key_v1(text,text,text,text)', false),
      ('public.m55_r8_compute_standard_payout_fee_jpy_v1(bigint)', false),
      ('public.m55_r8_compute_tail_payout_fee_jpy_v1(bigint)', false),
      ('public.m55_r8_jst_ymd_v1(timestamptz)', false),
      ('public.m55_r8_classify_jst_bank_day_v1(timestamptz)', false),
      ('public.m55_r8_adjust_next_japanese_bank_business_day_v1(timestamptz)', false),
      ('public.m55_r8_standard_payout_due_utc_v1(timestamptz)', false),
      ('public.m55_r8_build_lock_result_json_v1(uuid)', false),
      ('public.m55_r8_lock_payout_batch_v1(uuid,timestamptz,text,text,bigint,uuid,timestamptz,timestamptz)', true)
    ) AS f(sig, expect_definer)
  LOOP
    v_oid := to_regprocedure(rec.sig);
    IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_FUNCTION_MISSING: %', rec.sig; END IF;
    SELECT p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner)
      INTO v_def, v_cfg, v_owner
      FROM pg_proc p WHERE p.oid = v_oid;
    IF coalesce(v_def, false) IS DISTINCT FROM rec.expect_definer THEN
      RAISE EXCEPTION 'HOLD_FUNCTION_SECURITY: %', rec.sig;
    END IF;
    IF v_owner IS DISTINCT FROM 'postgres' THEN
      RAISE EXCEPTION 'HOLD_FUNCTION_OWNER: %', rec.sig;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM unnest(coalesce(v_cfg, ARRAY[]::text[])) AS c(v)
       WHERE c.v IN ('search_path=', 'search_path=""')
    ) THEN
      RAISE EXCEPTION 'HOLD_FUNCTION_SEARCH_PATH: %', rec.sig;
    END IF;
  END LOOP;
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
  IF has_table_privilege('authenticated', 'public.m55_r8_payout_batches_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_AUTHENTICATED_SELECT_PAYOUT_BATCHES';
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
  IF has_table_privilege('service_role', 'public.m55_r8_japanese_bank_calendar_days_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_CALENDAR_UPDATE';
  END IF;
  IF has_table_privilege('service_role', 'public.m55_r8_japanese_bank_calendar_days_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_CALENDAR_DELETE';
  END IF;
  IF NOT has_table_privilege('service_role', 'public.m55_r8_japanese_bank_calendar_days_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_CALENDAR_SELECT';
  END IF;
  IF NOT has_table_privilege('service_role', 'public.m55_r8_platform_liquidity_reservations_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_RESERVATIONS_UPDATE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_platform_liquidity_funding_sources_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_ANON_FUNDING_SELECT';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_platform_liquidity_coverage_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_AUTHENTICATED_COVERAGE_INSERT';
  END IF;
END $tbl_acl$;

-- Function EXECUTE effective privileges.
DO $fn_acl$
DECLARE
  rec record;
  v_oid oid;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('public.m55_r8_compute_funding_economic_canon_key_v1(text,text,text,text)', true, false),
      ('public.m55_r8_compute_standard_payout_fee_jpy_v1(bigint)', false, false),
      ('public.m55_r8_compute_tail_payout_fee_jpy_v1(bigint)', false, false),
      ('public.m55_r8_jst_ymd_v1(timestamptz)', false, false),
      ('public.m55_r8_classify_jst_bank_day_v1(timestamptz)', false, false),
      ('public.m55_r8_adjust_next_japanese_bank_business_day_v1(timestamptz)', false, false),
      ('public.m55_r8_standard_payout_due_utc_v1(timestamptz)', false, false),
      ('public.m55_r8_build_lock_result_json_v1(uuid)', false, false),
      ('public.m55_r8_lock_payout_batch_v1(uuid,timestamptz,text,text,bigint,uuid,timestamptz,timestamptz)', false, true)
    ) AS f(sig, expect_sr, expect_lock)
  LOOP
    v_oid := to_regprocedure(rec.sig);
    IF has_function_privilege('public', v_oid, 'EXECUTE') THEN
      RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE: %', rec.sig;
    END IF;
    IF has_function_privilege('anon', v_oid, 'EXECUTE') THEN
      RAISE EXCEPTION 'HOLD_ANON_EXECUTE: %', rec.sig;
    END IF;
    IF has_function_privilege('authenticated', v_oid, 'EXECUTE') THEN
      RAISE EXCEPTION 'HOLD_AUTHENTICATED_EXECUTE: %', rec.sig;
    END IF;
    IF rec.expect_sr AND NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
      RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_REQUIRED: %', rec.sig;
    END IF;
    IF NOT rec.expect_sr AND NOT rec.expect_lock AND has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
      RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_FORBIDDEN: %', rec.sig;
    END IF;
    IF rec.expect_lock AND NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
      RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_LOCK';
    END IF;
  END LOOP;
  IF (SELECT rolsuper FROM pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_IS_SUPERUSER';
  END IF;
  IF (SELECT rolbypassrls FROM pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_BYPASSRLS';
  END IF;
END $fn_acl$;

-- Frozen constraints / indexes (canonical migration names).
DO $constraints$
DECLARE
  v_c text;
  v_expected text[] := ARRAY[
    'm55_r8_payout_batches_v1_idempotency_key_unique',
    'm55_r8_payout_instructions_v1_net_nonnegative',
    'm55_r8_payout_fee_charges_v1_idempotency_key_unique',
    'm55_r8_payout_fee_charges_v1_instruction_unique',
    'm55_r8_payout_attempts_v1_idempotency_key_unique',
    'm55_r8_payout_attempts_v1_instruction_attempt_unique',
    'm55_r8_provider_settlement_events_v1_idempotency_key_unique',
    'm55_r8_provider_settlement_events_v1_stripe_event_unique',
    'm55_r8_platform_liquidity_reservations_v1_batch_unique'
  ];
BEGIN
  FOREACH v_c IN ARRAY v_expected LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = v_c) THEN
      RAISE EXCEPTION 'HOLD_CONSTRAINT_MISSING: %', v_c;
    END IF;
  END LOOP;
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
     WHERE conrelid = 'public.m55_r8_payout_instructions_v1'::regclass
       AND contype = 'f'
       AND confrelid = 'public.m55_r8_payout_batches_v1'::regclass
  ) THEN
    RAISE EXCEPTION 'HOLD_FK_INSTRUCTION_BATCH';
  END IF;
END $constraints$;

DO $pass$
BEGIN
  RAISE NOTICE 'M55_R8_SETTLEMENT_BATCH_B_POSTCHECK_VERDICT: PASS phase=%',
    current_setting('m55.r8.settlement.postcheck.phase', true);
END $pass$;

COMMIT;
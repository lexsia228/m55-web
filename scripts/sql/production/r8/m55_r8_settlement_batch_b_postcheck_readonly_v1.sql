-- READ ONLY postcheck — R8 Batch-B settlement execution schema (canonical migration).
-- Invoke: psql -v m55_r8_settlement_postcheck_phase=AFTER_BATCH_B -f ...
\set ON_ERROR_STOP on
SELECT set_config('m55.r8.settlement.postcheck.phase', :'m55_r8_settlement_postcheck_phase', false);
SELECT set_config('m55.r8.settlement.batch_b_sha256_expected', :'m55_r8_settlement_batch_b_sha256_expected', false);

-- pg_get_constraintdef deparse may add redundant outer parens on CHECK; normalize before oracle compare (migration 20261218193000).
CREATE OR REPLACE FUNCTION pg_temp.m55_r8_norm_constraint_def(defn text) RETURNS text
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  v text;
  v_prev text;
  i int;
BEGIN
  IF defn IS NULL THEN
    RETURN NULL;
  END IF;
  v := btrim(regexp_replace(defn, E'\\s+', ' ', 'g'));
  v := replace(v, 'public.', '');
  v := replace(v, 'balance_currency_code::text', 'balance_currency_code');
  IF v ~* '^CHECK\s' THEN
    v := regexp_replace(v, '^CHECK\s*', '', 'i');
    v := regexp_replace(v, '\)\s+AND\s+\(', ' AND ', 'g');
    v := regexp_replace(v, '\)\s+OR\s+\(', ' OR ', 'g');
    FOR i IN 1..8 LOOP
      EXIT WHEN v !~ '^\(.+\)$';
      v := substring(v from 2 for char_length(v) - 2);
    END LOOP;
    LOOP
      v_prev := v;
      v := regexp_replace(v, '\((char_length\([^)]+\) (?:>=|<=) [0-9]+)\)', '\1', 'g');
      EXIT WHEN v = v_prev;
    END LOOP;
    RETURN btrim(v);
  END IF;
  RETURN v;
END;
$$;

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

-- Supabase Production service_role contract (aligned with entitlements):
-- role exists, NOSUPERUSER, BYPASSRLS. RLS does not constrain service_role;
-- GRANT/REVOKE remains the fail-closed access boundary.
DO $service_role_shape$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_MISSING';
  END IF;
  IF (SELECT rolsuper FROM pg_roles WHERE rolname = 'service_role') IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_IS_SUPERUSER';
  END IF;
  IF (SELECT rolbypassrls FROM pg_roles WHERE rolname = 'service_role') IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_BYPASSRLS_REQUIRED';
  END IF;
END $service_role_shape$;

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

-- Full frozen column contract (canonical migration 20261218193000; not catalog-derived).
DO $col_contract$
DECLARE
  rec record;
  v_len int;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('m55_r8_payout_batches_v1', 'batch_id', 'uuid', 'NO', null::int),
      ('m55_r8_payout_batches_v1', 'creator_economic_identity_id', 'uuid', 'NO', null::int),
      ('m55_r8_payout_batches_v1', 'cutoff_at', 'timestamp with time zone', 'NO', null::int),
      ('m55_r8_payout_batches_v1', 'idempotency_key', 'text', 'NO', null::int),
      ('m55_r8_payout_batches_v1', 'locked_at', 'timestamp with time zone', 'NO', null::int),
      ('m55_r8_payout_batches_v1', 'instruction_id', 'uuid', 'NO', null::int),
      ('m55_r8_payout_batches_v1', 'applicable_legal_due_at', 'timestamp with time zone', 'YES', null::int),
      ('m55_r8_payout_instructions_v1', 'instruction_id', 'uuid', 'NO', null::int),
      ('m55_r8_payout_instructions_v1', 'batch_id', 'uuid', 'NO', null::int),
      ('m55_r8_payout_instructions_v1', 'creator_economic_identity_id', 'uuid', 'NO', null::int),
      ('m55_r8_payout_instructions_v1', 'mode', 'text', 'NO', null::int),
      ('m55_r8_payout_instructions_v1', 'payout_due_at', 'timestamp with time zone', 'NO', null::int),
      ('m55_r8_payout_instructions_v1', 'settlement_payable_jpy', 'bigint', 'NO', null::int),
      ('m55_r8_payout_instructions_v1', 'payout_processing_fee_jpy', 'bigint', 'NO', null::int),
      ('m55_r8_payout_instructions_v1', 'payout_fee_policy_version', 'text', 'NO', null::int),
      ('m55_r8_payout_instructions_v1', 'withholding_jpy', 'bigint', 'NO', null::int),
      ('m55_r8_payout_instructions_v1', 'net_payout_jpy', 'bigint', 'NO', null::int),
      ('m55_r8_payout_instructions_v1', 'parent_instruction_id', 'uuid', 'YES', null::int),
      ('m55_r8_payout_instructions_v1', 'locked_at', 'timestamp with time zone', 'NO', null::int),
      ('m55_r8_payout_instructions_v1', 'payout_due_reliable', 'boolean', 'NO', null::int),
      ('m55_r8_payout_batch_lines_v1', 'commission_event_id', 'uuid', 'NO', null::int),
      ('m55_r8_payout_batch_lines_v1', 'instruction_id', 'uuid', 'NO', null::int),
      ('m55_r8_payout_batch_lines_v1', 'allocated_gross_commission_jpy', 'bigint', 'NO', null::int),
      ('m55_r8_payout_fee_charges_v1', 'fee_charge_id', 'uuid', 'NO', null::int),
      ('m55_r8_payout_fee_charges_v1', 'instruction_id', 'uuid', 'NO', null::int),
      ('m55_r8_payout_fee_charges_v1', 'fee_jpy', 'bigint', 'NO', null::int),
      ('m55_r8_payout_fee_charges_v1', 'fee_policy_version', 'text', 'NO', null::int),
      ('m55_r8_payout_fee_charges_v1', 'idempotency_key', 'text', 'NO', null::int),
      ('m55_r8_payout_attempts_v1', 'attempt_id', 'uuid', 'NO', null::int),
      ('m55_r8_payout_attempts_v1', 'instruction_id', 'uuid', 'NO', null::int),
      ('m55_r8_payout_attempts_v1', 'attempt_number', 'integer', 'NO', null::int),
      ('m55_r8_payout_attempts_v1', 'status', 'text', 'NO', null::int),
      ('m55_r8_payout_attempts_v1', 'idempotency_key', 'text', 'NO', null::int),
      ('m55_r8_payout_attempts_v1', 'parent_attempt_id', 'uuid', 'YES', null::int),
      ('m55_r8_provider_settlement_events_v1', 'provider_event_id', 'uuid', 'NO', null::int),
      ('m55_r8_provider_settlement_events_v1', 'creator_economic_identity_id', 'uuid', 'NO', null::int),
      ('m55_r8_provider_settlement_events_v1', 'stripe_event_id', 'text', 'NO', null::int),
      ('m55_r8_provider_settlement_events_v1', 'event_type', 'text', 'NO', null::int),
      ('m55_r8_provider_settlement_events_v1', 'idempotency_key', 'text', 'NO', null::int),
      ('m55_r8_provider_settlement_events_v1', 'normalized_at', 'timestamp with time zone', 'NO', null::int),
      ('m55_r8_provider_settlement_events_v1', 'payload_redacted', 'jsonb', 'NO', null::int),
      ('m55_r8_platform_liquidity_funding_sources_v1', 'funding_source_id', 'uuid', 'NO', null::int),
      ('m55_r8_platform_liquidity_funding_sources_v1', 'proof_kind', 'text', 'NO', null::int),
      ('m55_r8_platform_liquidity_funding_sources_v1', 'verified_evidence_digest', 'text', 'NO', null::int),
      ('m55_r8_platform_liquidity_funding_sources_v1', 'stripe_platform_scope_ref', 'text', 'NO', null::int),
      ('m55_r8_platform_liquidity_funding_sources_v1', 'balance_currency_code', 'character', 'NO', 3),
      ('m55_r8_platform_liquidity_funding_sources_v1', 'balance_segment', 'text', 'NO', null::int),
      ('m55_r8_platform_liquidity_funding_sources_v1', 'economic_canon_key', 'text', 'NO', null::int),
      ('m55_r8_platform_liquidity_funding_sources_v1', 'created_at', 'timestamp with time zone', 'NO', null::int),
      ('m55_r8_platform_liquidity_coverage_v1', 'coverage_snapshot_id', 'uuid', 'NO', null::int),
      ('m55_r8_platform_liquidity_coverage_v1', 'funding_source_id', 'uuid', 'NO', null::int),
      ('m55_r8_platform_liquidity_coverage_v1', 'observed_at', 'timestamp with time zone', 'NO', null::int),
      ('m55_r8_platform_liquidity_coverage_v1', 'available_jpy', 'bigint', 'NO', null::int),
      ('m55_r8_platform_liquidity_coverage_v1', 'coverage_ratio_bps', 'integer', 'NO', null::int),
      ('m55_r8_platform_liquidity_coverage_v1', 'source_label', 'text', 'NO', null::int),
      ('m55_r8_platform_liquidity_coverage_v1', 'proof_kind', 'text', 'NO', null::int),
      ('m55_r8_platform_liquidity_reservations_v1', 'reservation_id', 'uuid', 'NO', null::int),
      ('m55_r8_platform_liquidity_reservations_v1', 'batch_id', 'uuid', 'NO', null::int),
      ('m55_r8_platform_liquidity_reservations_v1', 'coverage_snapshot_id', 'uuid', 'NO', null::int),
      ('m55_r8_platform_liquidity_reservations_v1', 'reserved_net_jpy', 'bigint', 'NO', null::int),
      ('m55_r8_platform_liquidity_reservations_v1', 'created_at', 'timestamp with time zone', 'NO', null::int),
      ('m55_r8_platform_liquidity_reservations_v1', 'released_at', 'timestamp with time zone', 'YES', null::int),
      ('m55_r8_japanese_bank_calendar_days_v1', 'jst_year', 'integer', 'NO', null::int),
      ('m55_r8_japanese_bank_calendar_days_v1', 'jst_month', 'integer', 'NO', null::int),
      ('m55_r8_japanese_bank_calendar_days_v1', 'jst_day', 'integer', 'NO', null::int),
      ('m55_r8_japanese_bank_calendar_days_v1', 'classification', 'text', 'NO', null::int)
    ) AS t(rel, col, dtype, nullable, char_len)
  LOOP
    SELECT c.character_maximum_length
      INTO v_len
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = rec.rel
       AND c.column_name = rec.col
       AND c.data_type = rec.dtype
       AND c.is_nullable = rec.nullable;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'HOLD_COLUMN_CONTRACT: %.% % nullable=%', rec.rel, rec.col, rec.dtype, rec.nullable;
    END IF;
    IF rec.char_len IS NOT NULL AND v_len IS DISTINCT FROM rec.char_len THEN
      RAISE EXCEPTION 'HOLD_COLUMN_CHAR_LEN: %.%', rec.rel, rec.col;
    END IF;
  END LOOP;
END $col_contract$;

-- Frozen column defaults (canonical migration; pg_get_expr oracle — not information_schema LIKE samples).
DO $col_defaults$
DECLARE
  rec record;
  v_expr text;
BEGIN
  IF (SELECT pg_get_expr(d.adbin, d.adrelid)
         FROM pg_attrdef d
         JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
        WHERE a.attrelid = 'public.m55_r8_payout_instructions_v1'::regclass AND a.attname = 'payout_due_reliable')
     IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: m55_r8_payout_instructions_v1.payout_due_reliable';
  END IF;
  IF (SELECT pg_get_expr(d.adbin, d.adrelid)
         FROM pg_attrdef d
         JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
        WHERE a.attrelid = 'public.m55_r8_provider_settlement_events_v1'::regclass AND a.attname = 'payload_redacted')
     IS DISTINCT FROM $e$'{}'::jsonb$e$ THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: m55_r8_provider_settlement_events_v1.payload_redacted';
  END IF;
  SELECT pg_get_expr(d.adbin, d.adrelid)
    INTO v_expr
    FROM pg_attrdef d
    JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
   WHERE a.attrelid = 'public.m55_r8_platform_liquidity_funding_sources_v1'::regclass
     AND a.attname = 'balance_currency_code';
  IF v_expr IS DISTINCT FROM $e$'JPY'::bpchar$e$
     AND v_expr IS DISTINCT FROM $e$'JPY'::character(3)$e$ THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: m55_r8_platform_liquidity_funding_sources_v1.balance_currency_code';
  END IF;
  IF (SELECT pg_get_expr(d.adbin, d.adrelid)
         FROM pg_attrdef d
         JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
        WHERE a.attrelid = 'public.m55_r8_platform_liquidity_funding_sources_v1'::regclass AND a.attname = 'balance_segment')
     IS DISTINCT FROM $e$'AVAILABLE'::text$e$ THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: m55_r8_platform_liquidity_funding_sources_v1.balance_segment';
  END IF;
  IF (SELECT pg_get_expr(d.adbin, d.adrelid)
         FROM pg_attrdef d
         JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
        WHERE a.attrelid = 'public.m55_r8_platform_liquidity_funding_sources_v1'::regclass AND a.attname = 'created_at')
     IS DISTINCT FROM 'now()' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: m55_r8_platform_liquidity_funding_sources_v1.created_at';
  END IF;
  FOR rec IN
    SELECT c.table_name, c.column_name
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name IN (
         'm55_r8_payout_batches_v1','m55_r8_payout_instructions_v1','m55_r8_payout_batch_lines_v1',
         'm55_r8_payout_fee_charges_v1','m55_r8_payout_attempts_v1','m55_r8_provider_settlement_events_v1',
         'm55_r8_platform_liquidity_funding_sources_v1','m55_r8_platform_liquidity_coverage_v1',
         'm55_r8_platform_liquidity_reservations_v1','m55_r8_japanese_bank_calendar_days_v1'
       )
  LOOP
    IF EXISTS (
      SELECT 1 FROM pg_attrdef d
        JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
       WHERE a.attrelid = ('public.' || rec.table_name)::regclass
         AND a.attname = rec.column_name
         AND NOT (
           (rec.table_name = 'm55_r8_payout_instructions_v1' AND rec.column_name = 'payout_due_reliable') OR (rec.table_name = 'm55_r8_provider_settlement_events_v1' AND rec.column_name = 'payload_redacted') OR (rec.table_name = 'm55_r8_platform_liquidity_funding_sources_v1' AND rec.column_name = 'balance_currency_code') OR (rec.table_name = 'm55_r8_platform_liquidity_funding_sources_v1' AND rec.column_name = 'balance_segment') OR (rec.table_name = 'm55_r8_platform_liquidity_funding_sources_v1' AND rec.column_name = 'created_at')
         )
    ) THEN
      RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_UNEXPECTED: %.%', rec.table_name, rec.column_name;
    END IF;
  END LOOP;
END $col_defaults$;

-- No unexpected columns on frozen Batch-B tables.
DO $unexpected_cols$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name IN (
         'm55_r8_payout_batches_v1','m55_r8_payout_instructions_v1','m55_r8_payout_batch_lines_v1',
         'm55_r8_payout_fee_charges_v1','m55_r8_payout_attempts_v1','m55_r8_provider_settlement_events_v1',
         'm55_r8_platform_liquidity_funding_sources_v1','m55_r8_platform_liquidity_coverage_v1',
         'm55_r8_platform_liquidity_reservations_v1','m55_r8_japanese_bank_calendar_days_v1'
       )
       AND NOT EXISTS (
         SELECT 1 FROM (VALUES
           ('m55_r8_payout_batches_v1','batch_id'),('m55_r8_payout_batches_v1','creator_economic_identity_id'),
           ('m55_r8_payout_batches_v1','cutoff_at'),('m55_r8_payout_batches_v1','idempotency_key'),
           ('m55_r8_payout_batches_v1','locked_at'),('m55_r8_payout_batches_v1','instruction_id'),
           ('m55_r8_payout_batches_v1','applicable_legal_due_at'),
           ('m55_r8_payout_instructions_v1','instruction_id'),('m55_r8_payout_instructions_v1','batch_id'),
           ('m55_r8_payout_instructions_v1','creator_economic_identity_id'),('m55_r8_payout_instructions_v1','mode'),
           ('m55_r8_payout_instructions_v1','payout_due_at'),('m55_r8_payout_instructions_v1','settlement_payable_jpy'),
           ('m55_r8_payout_instructions_v1','payout_processing_fee_jpy'),('m55_r8_payout_instructions_v1','payout_fee_policy_version'),
           ('m55_r8_payout_instructions_v1','withholding_jpy'),('m55_r8_payout_instructions_v1','net_payout_jpy'),
           ('m55_r8_payout_instructions_v1','parent_instruction_id'),('m55_r8_payout_instructions_v1','locked_at'),
           ('m55_r8_payout_instructions_v1','payout_due_reliable'),
           ('m55_r8_payout_batch_lines_v1','commission_event_id'),('m55_r8_payout_batch_lines_v1','instruction_id'),
           ('m55_r8_payout_batch_lines_v1','allocated_gross_commission_jpy'),
           ('m55_r8_payout_fee_charges_v1','fee_charge_id'),('m55_r8_payout_fee_charges_v1','instruction_id'),
           ('m55_r8_payout_fee_charges_v1','fee_jpy'),('m55_r8_payout_fee_charges_v1','fee_policy_version'),
           ('m55_r8_payout_fee_charges_v1','idempotency_key'),
           ('m55_r8_payout_attempts_v1','attempt_id'),('m55_r8_payout_attempts_v1','instruction_id'),
           ('m55_r8_payout_attempts_v1','attempt_number'),('m55_r8_payout_attempts_v1','status'),
           ('m55_r8_payout_attempts_v1','idempotency_key'),('m55_r8_payout_attempts_v1','parent_attempt_id'),
           ('m55_r8_provider_settlement_events_v1','provider_event_id'),('m55_r8_provider_settlement_events_v1','creator_economic_identity_id'),
           ('m55_r8_provider_settlement_events_v1','stripe_event_id'),('m55_r8_provider_settlement_events_v1','event_type'),
           ('m55_r8_provider_settlement_events_v1','idempotency_key'),('m55_r8_provider_settlement_events_v1','normalized_at'),
           ('m55_r8_provider_settlement_events_v1','payload_redacted'),
           ('m55_r8_platform_liquidity_funding_sources_v1','funding_source_id'),('m55_r8_platform_liquidity_funding_sources_v1','proof_kind'),
           ('m55_r8_platform_liquidity_funding_sources_v1','verified_evidence_digest'),('m55_r8_platform_liquidity_funding_sources_v1','stripe_platform_scope_ref'),
           ('m55_r8_platform_liquidity_funding_sources_v1','balance_currency_code'),('m55_r8_platform_liquidity_funding_sources_v1','balance_segment'),
           ('m55_r8_platform_liquidity_funding_sources_v1','economic_canon_key'),('m55_r8_platform_liquidity_funding_sources_v1','created_at'),
           ('m55_r8_platform_liquidity_coverage_v1','coverage_snapshot_id'),('m55_r8_platform_liquidity_coverage_v1','funding_source_id'),
           ('m55_r8_platform_liquidity_coverage_v1','observed_at'),('m55_r8_platform_liquidity_coverage_v1','available_jpy'),
           ('m55_r8_platform_liquidity_coverage_v1','coverage_ratio_bps'),('m55_r8_platform_liquidity_coverage_v1','source_label'),
           ('m55_r8_platform_liquidity_coverage_v1','proof_kind'),
           ('m55_r8_platform_liquidity_reservations_v1','reservation_id'),('m55_r8_platform_liquidity_reservations_v1','batch_id'),
           ('m55_r8_platform_liquidity_reservations_v1','coverage_snapshot_id'),('m55_r8_platform_liquidity_reservations_v1','reserved_net_jpy'),
           ('m55_r8_platform_liquidity_reservations_v1','created_at'),('m55_r8_platform_liquidity_reservations_v1','released_at'),
           ('m55_r8_japanese_bank_calendar_days_v1','jst_year'),('m55_r8_japanese_bank_calendar_days_v1','jst_month'),
           ('m55_r8_japanese_bank_calendar_days_v1','jst_day'),('m55_r8_japanese_bank_calendar_days_v1','classification')
         ) AS frozen(rel, col) WHERE frozen.rel = c.table_name AND frozen.col = c.column_name
       )
  ) THEN
    RAISE EXCEPTION 'HOLD_UNEXPECTED_COLUMN';
  END IF;
END $unexpected_cols$;

-- Frozen policies (canonical migration; full definition oracle — not name-only).
-- Catalog inventory only: Production service_role has BYPASSRLS, so these policies
-- are not the service_role access-control boundary. Effective isolation is the
-- table/function GRANT/REVOKE matrix below (PUBLIC/anon/authenticated denied).
DO $policies$
DECLARE
  rec record;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('m55_r8_payout_batches_v1', 'm55_r8_payout_batches_v1_service_role_only'),
      ('m55_r8_payout_instructions_v1', 'm55_r8_payout_instructions_v1_service_role_only'),
      ('m55_r8_payout_batch_lines_v1', 'm55_r8_payout_batch_lines_v1_service_role_only'),
      ('m55_r8_payout_fee_charges_v1', 'm55_r8_payout_fee_charges_v1_service_role_only'),
      ('m55_r8_payout_attempts_v1', 'm55_r8_payout_attempts_v1_service_role_only'),
      ('m55_r8_provider_settlement_events_v1', 'm55_r8_provider_settlement_events_v1_service_role_only'),
      ('m55_r8_platform_liquidity_funding_sources_v1', 'm55_r8_platform_liquidity_funding_sources_v1_service_role_only'),
      ('m55_r8_platform_liquidity_coverage_v1', 'm55_r8_platform_liquidity_coverage_v1_service_role_only'),
      ('m55_r8_platform_liquidity_reservations_v1', 'm55_r8_platform_liquidity_reservations_v1_service_role_only'),
      ('m55_r8_japanese_bank_calendar_days_v1', 'm55_r8_japanese_bank_calendar_days_v1_service_role_only')
    ) AS t(tablename, policyname)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies p
       WHERE p.schemaname = 'public'
         AND p.tablename = rec.tablename
         AND p.policyname = rec.policyname
         AND p.cmd = 'ALL'
         AND p.permissive = 'PERMISSIVE'
         AND p.roles = ARRAY['service_role']::name[]
         AND coalesce(p.qual, 'true') = 'true'
         AND coalesce(p.with_check, 'true') = 'true'
    ) THEN
      RAISE EXCEPTION 'HOLD_POLICY_DEF: %.%', rec.tablename, rec.policyname;
    END IF;
  END LOOP;
  IF (SELECT count(*)::int FROM pg_policies p
       WHERE p.schemaname = 'public' AND p.tablename LIKE 'm55_r8_%') IS DISTINCT FROM 10 THEN
    RAISE EXCEPTION 'HOLD_POLICY_INVENTORY_COUNT';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policies p
     WHERE p.schemaname = 'public'
       AND p.tablename LIKE 'm55_r8_%'
       AND NOT (p.policyname LIKE '%_service_role_only' AND p.cmd = 'ALL' AND p.roles = ARRAY['service_role']::name[])
  ) THEN
    RAISE EXCEPTION 'HOLD_UNEXPECTED_POLICY_DEF';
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
  v_lang name;
  v_vol char;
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
    SELECT p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner), l.lanname,
           CASE p.provolatile WHEN 'i' THEN 'i' WHEN 's' THEN 's' ELSE 'v' END
      INTO v_def, v_cfg, v_owner, v_lang, v_vol
      FROM pg_proc p
      JOIN pg_language l ON l.oid = p.prolang
     WHERE p.oid = v_oid;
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
  v_oid := to_regprocedure('public.m55_r8_compute_funding_economic_canon_key_v1(text,text,text,text)');
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_FUNCTION_MISSING: public.m55_r8_compute_funding_economic_canon_key_v1(text,text,text,text)'; END IF;
  SELECT l.lanname, CASE p.provolatile WHEN 'i' THEN 'i' WHEN 's' THEN 's' ELSE 'v' END
    INTO v_lang, v_vol FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'sql' OR v_vol IS DISTINCT FROM 'i' THEN
    RAISE EXCEPTION 'HOLD_FUNCTION_LANG_VOL: public.m55_r8_compute_funding_economic_canon_key_v1(text,text,text,text)';
  END IF;
  v_oid := to_regprocedure('public.m55_r8_compute_standard_payout_fee_jpy_v1(bigint)');
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_FUNCTION_MISSING: public.m55_r8_compute_standard_payout_fee_jpy_v1(bigint)'; END IF;
  SELECT l.lanname, CASE p.provolatile WHEN 'i' THEN 'i' WHEN 's' THEN 's' ELSE 'v' END
    INTO v_lang, v_vol FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'plpgsql' OR v_vol IS DISTINCT FROM 'i' THEN
    RAISE EXCEPTION 'HOLD_FUNCTION_LANG_VOL: public.m55_r8_compute_standard_payout_fee_jpy_v1(bigint)';
  END IF;
  v_oid := to_regprocedure('public.m55_r8_compute_tail_payout_fee_jpy_v1(bigint)');
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_FUNCTION_MISSING: public.m55_r8_compute_tail_payout_fee_jpy_v1(bigint)'; END IF;
  SELECT l.lanname, CASE p.provolatile WHEN 'i' THEN 'i' WHEN 's' THEN 's' ELSE 'v' END
    INTO v_lang, v_vol FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'plpgsql' OR v_vol IS DISTINCT FROM 'i' THEN
    RAISE EXCEPTION 'HOLD_FUNCTION_LANG_VOL: public.m55_r8_compute_tail_payout_fee_jpy_v1(bigint)';
  END IF;
  v_oid := to_regprocedure('public.m55_r8_jst_ymd_v1(timestamptz)');
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_FUNCTION_MISSING: public.m55_r8_jst_ymd_v1(timestamptz)'; END IF;
  SELECT l.lanname, CASE p.provolatile WHEN 'i' THEN 'i' WHEN 's' THEN 's' ELSE 'v' END
    INTO v_lang, v_vol FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'sql' OR v_vol IS DISTINCT FROM 'i' THEN
    RAISE EXCEPTION 'HOLD_FUNCTION_LANG_VOL: public.m55_r8_jst_ymd_v1(timestamptz)';
  END IF;
  v_oid := to_regprocedure('public.m55_r8_classify_jst_bank_day_v1(timestamptz)');
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_FUNCTION_MISSING: public.m55_r8_classify_jst_bank_day_v1(timestamptz)'; END IF;
  SELECT l.lanname, CASE p.provolatile WHEN 'i' THEN 'i' WHEN 's' THEN 's' ELSE 'v' END
    INTO v_lang, v_vol FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'plpgsql' OR v_vol IS DISTINCT FROM 's' THEN
    RAISE EXCEPTION 'HOLD_FUNCTION_LANG_VOL: public.m55_r8_classify_jst_bank_day_v1(timestamptz)';
  END IF;
  v_oid := to_regprocedure('public.m55_r8_adjust_next_japanese_bank_business_day_v1(timestamptz)');
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_FUNCTION_MISSING: public.m55_r8_adjust_next_japanese_bank_business_day_v1(timestamptz)'; END IF;
  SELECT l.lanname, CASE p.provolatile WHEN 'i' THEN 'i' WHEN 's' THEN 's' ELSE 'v' END
    INTO v_lang, v_vol FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'plpgsql' OR v_vol IS DISTINCT FROM 's' THEN
    RAISE EXCEPTION 'HOLD_FUNCTION_LANG_VOL: public.m55_r8_adjust_next_japanese_bank_business_day_v1(timestamptz)';
  END IF;
  v_oid := to_regprocedure('public.m55_r8_standard_payout_due_utc_v1(timestamptz)');
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_FUNCTION_MISSING: public.m55_r8_standard_payout_due_utc_v1(timestamptz)'; END IF;
  SELECT l.lanname, CASE p.provolatile WHEN 'i' THEN 'i' WHEN 's' THEN 's' ELSE 'v' END
    INTO v_lang, v_vol FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'sql' OR v_vol IS DISTINCT FROM 'i' THEN
    RAISE EXCEPTION 'HOLD_FUNCTION_LANG_VOL: public.m55_r8_standard_payout_due_utc_v1(timestamptz)';
  END IF;
  v_oid := to_regprocedure('public.m55_r8_build_lock_result_json_v1(uuid)');
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_FUNCTION_MISSING: public.m55_r8_build_lock_result_json_v1(uuid)'; END IF;
  SELECT l.lanname, CASE p.provolatile WHEN 'i' THEN 'i' WHEN 's' THEN 's' ELSE 'v' END
    INTO v_lang, v_vol FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'plpgsql' OR v_vol IS DISTINCT FROM 's' THEN
    RAISE EXCEPTION 'HOLD_FUNCTION_LANG_VOL: public.m55_r8_build_lock_result_json_v1(uuid)';
  END IF;
  v_oid := to_regprocedure('public.m55_r8_lock_payout_batch_v1(uuid,timestamptz,text,text,bigint,uuid,timestamptz,timestamptz)');
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_FUNCTION_MISSING: public.m55_r8_lock_payout_batch_v1(uuid,timestamptz,text,text,bigint,uuid,timestamptz,timestamptz)'; END IF;
  SELECT l.lanname, CASE p.provolatile WHEN 'i' THEN 'i' WHEN 's' THEN 's' ELSE 'v' END
    INTO v_lang, v_vol FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'plpgsql' OR v_vol IS DISTINCT FROM 'v' THEN
    RAISE EXCEPTION 'HOLD_FUNCTION_LANG_VOL: public.m55_r8_lock_payout_batch_v1(uuid,timestamptz,text,text,bigint,uuid,timestamptz,timestamptz)';
  END IF;
END $funcs$;

-- Complete effective table privilege matrix (PUBLIC, anon, authenticated, service_role).
DO $full_tbl_acl$
DECLARE
  rec record;
  r name;
  privs text[] := ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'];
  p text;
  v_has boolean;
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('m55_r8_payout_batches_v1', 'ALL'),
      ('m55_r8_payout_instructions_v1', 'ALL'),
      ('m55_r8_payout_batch_lines_v1', 'ALL'),
      ('m55_r8_payout_fee_charges_v1', 'ALL'),
      ('m55_r8_payout_attempts_v1', 'ALL'),
      ('m55_r8_provider_settlement_events_v1', 'ALL'),
      ('m55_r8_platform_liquidity_funding_sources_v1', 'SELECT_INSERT'),
      ('m55_r8_platform_liquidity_coverage_v1', 'SELECT_INSERT'),
      ('m55_r8_platform_liquidity_reservations_v1', 'SELECT_INSERT_UPDATE'),
      ('m55_r8_japanese_bank_calendar_days_v1', 'SELECT_ONLY')
    ) AS x(rel, contract)
  LOOP
    FOREACH r IN ARRAY ARRAY['public','anon','authenticated','service_role']::name[] LOOP
      FOREACH p IN ARRAY privs LOOP
        v_has := has_table_privilege(r, 'public.' || rec.rel, p);
        IF r IN ('public','anon','authenticated') AND v_has THEN
          RAISE EXCEPTION 'HOLD_TABLE_PRIV_FORBIDDEN: role=% rel=% priv=%', r, rec.rel, p;
        END IF;
        IF r = 'service_role' THEN
          IF rec.contract = 'ALL' AND NOT v_has THEN
            RAISE EXCEPTION 'HOLD_TABLE_PRIV_REQUIRED: service_role % %', rec.rel, p;
          END IF;
          IF rec.contract = 'SELECT_INSERT' AND p IN ('SELECT','INSERT') AND NOT v_has THEN
            RAISE EXCEPTION 'HOLD_TABLE_PRIV_REQUIRED: service_role % %', rec.rel, p;
          END IF;
          IF rec.contract = 'SELECT_INSERT' AND p NOT IN ('SELECT','INSERT') AND v_has THEN
            RAISE EXCEPTION 'HOLD_TABLE_PRIV_FORBIDDEN: service_role % %', rec.rel, p;
          END IF;
          IF rec.contract = 'SELECT_INSERT_UPDATE' AND p IN ('SELECT','INSERT','UPDATE') AND NOT v_has THEN
            RAISE EXCEPTION 'HOLD_TABLE_PRIV_REQUIRED: service_role % %', rec.rel, p;
          END IF;
          IF rec.contract = 'SELECT_INSERT_UPDATE' AND p IN ('DELETE','TRUNCATE','REFERENCES','TRIGGER') AND v_has THEN
            RAISE EXCEPTION 'HOLD_TABLE_PRIV_FORBIDDEN: service_role % %', rec.rel, p;
          END IF;
          IF rec.contract = 'SELECT_ONLY' AND p = 'SELECT' AND NOT v_has THEN
            RAISE EXCEPTION 'HOLD_TABLE_PRIV_REQUIRED: service_role % %', rec.rel, p;
          END IF;
          IF rec.contract = 'SELECT_ONLY' AND p <> 'SELECT' AND v_has THEN
            RAISE EXCEPTION 'HOLD_TABLE_PRIV_FORBIDDEN: service_role % %', rec.rel, p;
          END IF;
        END IF;
      END LOOP;
    END LOOP;
  END LOOP;
END $full_tbl_acl$;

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
END $fn_acl$;

-- Frozen constraints (canonical migration 20261218193000; pg_get_constraintdef oracle with deparse-normalization).
DO $constraint_defs$
DECLARE
  v_actual text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_batches_v1' AND c.conname = 'm55_r8_payout_batches_v1_pkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('PRIMARY KEY (batch_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_batches_v1' AND c.conname = 'm55_r8_payout_batches_v1_pkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_batches_v1', 'm55_r8_payout_batches_v1_pkey', right('PRIMARY KEY (batch_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_batches_v1' AND c.conname = 'm55_r8_payout_batches_v1_idempotency_key_unique'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('UNIQUE (idempotency_key)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_batches_v1' AND c.conname = 'm55_r8_payout_batches_v1_idempotency_key_unique' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_batches_v1', 'm55_r8_payout_batches_v1_idempotency_key_unique', right('UNIQUE (idempotency_key)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_pkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('PRIMARY KEY (instruction_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_pkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_instructions_v1', 'm55_r8_payout_instructions_v1_pkey', right('PRIMARY KEY (instruction_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_batch_id_fkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('FOREIGN KEY (batch_id) REFERENCES m55_r8_payout_batches_v1(batch_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_batch_id_fkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_instructions_v1', 'm55_r8_payout_instructions_v1_batch_id_fkey', right('FOREIGN KEY (batch_id) REFERENCES m55_r8_payout_batches_v1(batch_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_parent_instruction_id_fkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('FOREIGN KEY (parent_instruction_id) REFERENCES m55_r8_payout_instructions_v1(instruction_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_parent_instruction_id_fkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_instructions_v1', 'm55_r8_payout_instructions_v1_parent_instruction_id_fkey', right('FOREIGN KEY (parent_instruction_id) REFERENCES m55_r8_payout_instructions_v1(instruction_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_mode_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((mode = ANY (ARRAY[''STANDARD_THRESHOLD''::text, ''TAIL_FORCED''::text, ''LEGAL_DEADLINE''::text])))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_mode_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_instructions_v1', 'm55_r8_payout_instructions_v1_mode_check', right('CHECK ((mode = ANY (ARRAY[''STANDARD_THRESHOLD''::text, ''TAIL_FORCED''::text, ''LEGAL_DEADLINE''::text])))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_settlement_payable_jpy_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((settlement_payable_jpy >= 0))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_settlement_payable_jpy_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_instructions_v1', 'm55_r8_payout_instructions_v1_settlement_payable_jpy_check', right('CHECK ((settlement_payable_jpy >= 0))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_payout_processing_fee_jpy_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((payout_processing_fee_jpy >= 0))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_payout_processing_fee_jpy_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_instructions_v1', 'm55_r8_payout_instructions_v1_payout_processing_fee_jpy_check', right('CHECK ((payout_processing_fee_jpy >= 0))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_withholding_jpy_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((withholding_jpy >= 0))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_withholding_jpy_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_instructions_v1', 'm55_r8_payout_instructions_v1_withholding_jpy_check', right('CHECK ((withholding_jpy >= 0))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_net_payout_jpy_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((net_payout_jpy >= 0))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_net_payout_jpy_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_instructions_v1', 'm55_r8_payout_instructions_v1_net_payout_jpy_check', right('CHECK ((net_payout_jpy >= 0))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_net_nonnegative'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((net_payout_jpy = (settlement_payable_jpy - payout_processing_fee_jpy - withholding_jpy)))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_instructions_v1' AND c.conname = 'm55_r8_payout_instructions_v1_net_nonnegative' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_instructions_v1', 'm55_r8_payout_instructions_v1_net_nonnegative', right('CHECK ((net_payout_jpy = (settlement_payable_jpy - payout_processing_fee_jpy - withholding_jpy)))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_batch_lines_v1' AND c.conname = 'm55_r8_payout_batch_lines_v1_pkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('PRIMARY KEY (commission_event_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_batch_lines_v1' AND c.conname = 'm55_r8_payout_batch_lines_v1_pkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_batch_lines_v1', 'm55_r8_payout_batch_lines_v1_pkey', right('PRIMARY KEY (commission_event_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_batch_lines_v1' AND c.conname = 'm55_r8_payout_batch_lines_v1_instruction_id_fkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('FOREIGN KEY (instruction_id) REFERENCES m55_r8_payout_instructions_v1(instruction_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_batch_lines_v1' AND c.conname = 'm55_r8_payout_batch_lines_v1_instruction_id_fkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_batch_lines_v1', 'm55_r8_payout_batch_lines_v1_instruction_id_fkey', right('FOREIGN KEY (instruction_id) REFERENCES m55_r8_payout_instructions_v1(instruction_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_batch_lines_v1' AND c.conname = 'm55_r8_payout_batch_lines_v1_allocated_gross_commission_j_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((allocated_gross_commission_jpy >= 0))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_batch_lines_v1' AND c.conname = 'm55_r8_payout_batch_lines_v1_allocated_gross_commission_j_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_batch_lines_v1', 'm55_r8_payout_batch_lines_v1_allocated_gross_commission_j_check', right('CHECK ((allocated_gross_commission_jpy >= 0))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_fee_charges_v1' AND c.conname = 'm55_r8_payout_fee_charges_v1_pkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('PRIMARY KEY (fee_charge_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_fee_charges_v1' AND c.conname = 'm55_r8_payout_fee_charges_v1_pkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_fee_charges_v1', 'm55_r8_payout_fee_charges_v1_pkey', right('PRIMARY KEY (fee_charge_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_fee_charges_v1' AND c.conname = 'm55_r8_payout_fee_charges_v1_instruction_id_fkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('FOREIGN KEY (instruction_id) REFERENCES m55_r8_payout_instructions_v1(instruction_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_fee_charges_v1' AND c.conname = 'm55_r8_payout_fee_charges_v1_instruction_id_fkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_fee_charges_v1', 'm55_r8_payout_fee_charges_v1_instruction_id_fkey', right('FOREIGN KEY (instruction_id) REFERENCES m55_r8_payout_instructions_v1(instruction_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_fee_charges_v1' AND c.conname = 'm55_r8_payout_fee_charges_v1_fee_jpy_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((fee_jpy >= 0))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_fee_charges_v1' AND c.conname = 'm55_r8_payout_fee_charges_v1_fee_jpy_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_fee_charges_v1', 'm55_r8_payout_fee_charges_v1_fee_jpy_check', right('CHECK ((fee_jpy >= 0))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_fee_charges_v1' AND c.conname = 'm55_r8_payout_fee_charges_v1_idempotency_key_unique'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('UNIQUE (idempotency_key)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_fee_charges_v1' AND c.conname = 'm55_r8_payout_fee_charges_v1_idempotency_key_unique' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_fee_charges_v1', 'm55_r8_payout_fee_charges_v1_idempotency_key_unique', right('UNIQUE (idempotency_key)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_fee_charges_v1' AND c.conname = 'm55_r8_payout_fee_charges_v1_instruction_unique'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('UNIQUE (instruction_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_fee_charges_v1' AND c.conname = 'm55_r8_payout_fee_charges_v1_instruction_unique' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_fee_charges_v1', 'm55_r8_payout_fee_charges_v1_instruction_unique', right('UNIQUE (instruction_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_attempts_v1' AND c.conname = 'm55_r8_payout_attempts_v1_pkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('PRIMARY KEY (attempt_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_attempts_v1' AND c.conname = 'm55_r8_payout_attempts_v1_pkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_attempts_v1', 'm55_r8_payout_attempts_v1_pkey', right('PRIMARY KEY (attempt_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_attempts_v1' AND c.conname = 'm55_r8_payout_attempts_v1_instruction_id_fkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('FOREIGN KEY (instruction_id) REFERENCES m55_r8_payout_instructions_v1(instruction_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_attempts_v1' AND c.conname = 'm55_r8_payout_attempts_v1_instruction_id_fkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_attempts_v1', 'm55_r8_payout_attempts_v1_instruction_id_fkey', right('FOREIGN KEY (instruction_id) REFERENCES m55_r8_payout_instructions_v1(instruction_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_attempts_v1' AND c.conname = 'm55_r8_payout_attempts_v1_parent_attempt_id_fkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('FOREIGN KEY (parent_attempt_id) REFERENCES m55_r8_payout_attempts_v1(attempt_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_attempts_v1' AND c.conname = 'm55_r8_payout_attempts_v1_parent_attempt_id_fkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_attempts_v1', 'm55_r8_payout_attempts_v1_parent_attempt_id_fkey', right('FOREIGN KEY (parent_attempt_id) REFERENCES m55_r8_payout_attempts_v1(attempt_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_attempts_v1' AND c.conname = 'm55_r8_payout_attempts_v1_attempt_number_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((attempt_number >= 1))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_attempts_v1' AND c.conname = 'm55_r8_payout_attempts_v1_attempt_number_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_attempts_v1', 'm55_r8_payout_attempts_v1_attempt_number_check', right('CHECK ((attempt_number >= 1))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_attempts_v1' AND c.conname = 'm55_r8_payout_attempts_v1_status_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((status = ANY (ARRAY[''QUEUED''::text, ''PROCESSING''::text, ''POSTED''::text, ''FAILED''::text, ''RETURNED''::text])))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_attempts_v1' AND c.conname = 'm55_r8_payout_attempts_v1_status_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_attempts_v1', 'm55_r8_payout_attempts_v1_status_check', right('CHECK ((status = ANY (ARRAY[''QUEUED''::text, ''PROCESSING''::text, ''POSTED''::text, ''FAILED''::text, ''RETURNED''::text])))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_attempts_v1' AND c.conname = 'm55_r8_payout_attempts_v1_idempotency_key_unique'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('UNIQUE (idempotency_key)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_attempts_v1' AND c.conname = 'm55_r8_payout_attempts_v1_idempotency_key_unique' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_attempts_v1', 'm55_r8_payout_attempts_v1_idempotency_key_unique', right('UNIQUE (idempotency_key)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_attempts_v1' AND c.conname = 'm55_r8_payout_attempts_v1_instruction_attempt_unique'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('UNIQUE (instruction_id, attempt_number)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_payout_attempts_v1' AND c.conname = 'm55_r8_payout_attempts_v1_instruction_attempt_unique' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_payout_attempts_v1', 'm55_r8_payout_attempts_v1_instruction_attempt_unique', right('UNIQUE (instruction_id, attempt_number)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_provider_settlement_events_v1' AND c.conname = 'm55_r8_provider_settlement_events_v1_pkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('PRIMARY KEY (provider_event_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_provider_settlement_events_v1' AND c.conname = 'm55_r8_provider_settlement_events_v1_pkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_provider_settlement_events_v1', 'm55_r8_provider_settlement_events_v1_pkey', right('PRIMARY KEY (provider_event_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_provider_settlement_events_v1' AND c.conname = 'm55_r8_provider_settlement_events_v1_idempotency_key_unique'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('UNIQUE (idempotency_key)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_provider_settlement_events_v1' AND c.conname = 'm55_r8_provider_settlement_events_v1_idempotency_key_unique' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_provider_settlement_events_v1', 'm55_r8_provider_settlement_events_v1_idempotency_key_unique', right('UNIQUE (idempotency_key)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_provider_settlement_events_v1' AND c.conname = 'm55_r8_provider_settlement_events_v1_stripe_event_unique'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('UNIQUE (stripe_event_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_provider_settlement_events_v1' AND c.conname = 'm55_r8_provider_settlement_events_v1_stripe_event_unique' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_provider_settlement_events_v1', 'm55_r8_provider_settlement_events_v1_stripe_event_unique', right('UNIQUE (stripe_event_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_funding_sources_v1' AND c.conname = 'm55_r8_platform_liquidity_funding_sources_v1_pkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('PRIMARY KEY (funding_source_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_funding_sources_v1' AND c.conname = 'm55_r8_platform_liquidity_funding_sources_v1_pkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_funding_sources_v1', 'm55_r8_platform_liquidity_funding_sources_v1_pkey', right('PRIMARY KEY (funding_source_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_funding_sources_v1' AND c.conname = 'm55_r8_platform_liquidity_funding_sources_v1_proof_kind_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((proof_kind = ANY (ARRAY[''BANK_BALANCE_SNAPSHOT''::text, ''STRIPE_BALANCE_SNAPSHOT''::text])))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_funding_sources_v1' AND c.conname = 'm55_r8_platform_liquidity_funding_sources_v1_proof_kind_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_funding_sources_v1', 'm55_r8_platform_liquidity_funding_sources_v1_proof_kind_check', right('CHECK ((proof_kind = ANY (ARRAY[''BANK_BALANCE_SNAPSHOT''::text, ''STRIPE_BALANCE_SNAPSHOT''::text])))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_funding_sources_v1' AND c.conname = 'm55_r8_platform_liquidity_fundin_verified_evidence_digest_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((verified_evidence_digest ~ ''^[0-9a-f]{64}$''::text))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_funding_sources_v1' AND c.conname = 'm55_r8_platform_liquidity_fundin_verified_evidence_digest_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_funding_sources_v1', 'm55_r8_platform_liquidity_fundin_verified_evidence_digest_check', right('CHECK ((verified_evidence_digest ~ ''^[0-9a-f]{64}$''::text))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_funding_sources_v1' AND c.conname = 'm55_r8_platform_liquidity_fundi_stripe_platform_scope_ref_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK (((char_length(stripe_platform_scope_ref) >= 8) AND (char_length(stripe_platform_scope_ref) <= 64)))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_funding_sources_v1' AND c.conname = 'm55_r8_platform_liquidity_fundi_stripe_platform_scope_ref_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_funding_sources_v1', 'm55_r8_platform_liquidity_fundi_stripe_platform_scope_ref_check', right('CHECK (((char_length(stripe_platform_scope_ref) >= 8) AND (char_length(stripe_platform_scope_ref) <= 64)))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_funding_sources_v1' AND c.conname = 'm55_r8_platform_liquidity_funding_s_balance_currency_code_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((balance_currency_code ~ ''^[A-Z]{3}$''::text))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_funding_sources_v1' AND c.conname = 'm55_r8_platform_liquidity_funding_s_balance_currency_code_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_funding_sources_v1', 'm55_r8_platform_liquidity_funding_s_balance_currency_code_check', right('CHECK ((balance_currency_code ~ ''^[A-Z]{3}$''::text))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_funding_sources_v1' AND c.conname = 'm55_r8_platform_liquidity_funding_sources_balance_segment_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((balance_segment = ANY (ARRAY[''AVAILABLE''::text, ''PENDING''::text])))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_funding_sources_v1' AND c.conname = 'm55_r8_platform_liquidity_funding_sources_balance_segment_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_funding_sources_v1', 'm55_r8_platform_liquidity_funding_sources_balance_segment_check', right('CHECK ((balance_segment = ANY (ARRAY[''AVAILABLE''::text, ''PENDING''::text])))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_funding_sources_v1' AND c.conname = 'm55_r8_platform_liquidity_funding_sour_economic_canon_key_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK (((char_length(economic_canon_key) >= 16) AND (char_length(economic_canon_key) <= 128)))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_funding_sources_v1' AND c.conname = 'm55_r8_platform_liquidity_funding_sour_economic_canon_key_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_funding_sources_v1', 'm55_r8_platform_liquidity_funding_sour_economic_canon_key_check', right('CHECK (((char_length(economic_canon_key) >= 16) AND (char_length(economic_canon_key) <= 128)))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_funding_sources_v1' AND c.conname = 'm55_r8_platform_liquidity_funding_sources_v1_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((economic_canon_key = public.m55_r8_compute_funding_economic_canon_key_v1(proof_kind, stripe_platform_scope_ref, balance_currency_code, balance_segment)))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_funding_sources_v1' AND c.conname = 'm55_r8_platform_liquidity_funding_sources_v1_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_funding_sources_v1', 'm55_r8_platform_liquidity_funding_sources_v1_check', right('CHECK ((economic_canon_key = public.m55_r8_compute_funding_economic_canon_key_v1(proof_kind, stripe_platform_scope_ref, balance_currency_code, balance_segment)))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_coverage_v1' AND c.conname = 'm55_r8_platform_liquidity_coverage_v1_pkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('PRIMARY KEY (coverage_snapshot_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_coverage_v1' AND c.conname = 'm55_r8_platform_liquidity_coverage_v1_pkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_coverage_v1', 'm55_r8_platform_liquidity_coverage_v1_pkey', right('PRIMARY KEY (coverage_snapshot_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_coverage_v1' AND c.conname = 'm55_r8_platform_liquidity_coverage_v1_funding_source_id_fkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('FOREIGN KEY (funding_source_id) REFERENCES m55_r8_platform_liquidity_funding_sources_v1(funding_source_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_coverage_v1' AND c.conname = 'm55_r8_platform_liquidity_coverage_v1_funding_source_id_fkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_coverage_v1', 'm55_r8_platform_liquidity_coverage_v1_funding_source_id_fkey', right('FOREIGN KEY (funding_source_id) REFERENCES m55_r8_platform_liquidity_funding_sources_v1(funding_source_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_coverage_v1' AND c.conname = 'm55_r8_platform_liquidity_coverage_v1_available_jpy_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((available_jpy >= 0))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_coverage_v1' AND c.conname = 'm55_r8_platform_liquidity_coverage_v1_available_jpy_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_coverage_v1', 'm55_r8_platform_liquidity_coverage_v1_available_jpy_check', right('CHECK ((available_jpy >= 0))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_coverage_v1' AND c.conname = 'm55_r8_platform_liquidity_coverage_v1_coverage_ratio_bps_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK (((coverage_ratio_bps >= 10000) AND (coverage_ratio_bps <= 20000)))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_coverage_v1' AND c.conname = 'm55_r8_platform_liquidity_coverage_v1_coverage_ratio_bps_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_coverage_v1', 'm55_r8_platform_liquidity_coverage_v1_coverage_ratio_bps_check', right('CHECK (((coverage_ratio_bps >= 10000) AND (coverage_ratio_bps <= 20000)))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_coverage_v1' AND c.conname = 'm55_r8_platform_liquidity_coverage_v1_source_label_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK (((char_length(source_label) >= 1) AND (char_length(source_label) <= 64)))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_coverage_v1' AND c.conname = 'm55_r8_platform_liquidity_coverage_v1_source_label_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_coverage_v1', 'm55_r8_platform_liquidity_coverage_v1_source_label_check', right('CHECK (((char_length(source_label) >= 1) AND (char_length(source_label) <= 64)))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_coverage_v1' AND c.conname = 'm55_r8_platform_liquidity_coverage_v1_proof_kind_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((proof_kind = ANY (ARRAY[''BANK_BALANCE_SNAPSHOT''::text, ''STRIPE_BALANCE_SNAPSHOT''::text])))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_coverage_v1' AND c.conname = 'm55_r8_platform_liquidity_coverage_v1_proof_kind_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_coverage_v1', 'm55_r8_platform_liquidity_coverage_v1_proof_kind_check', right('CHECK ((proof_kind = ANY (ARRAY[''BANK_BALANCE_SNAPSHOT''::text, ''STRIPE_BALANCE_SNAPSHOT''::text])))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_reservations_v1' AND c.conname = 'm55_r8_platform_liquidity_reservations_v1_pkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('PRIMARY KEY (reservation_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_reservations_v1' AND c.conname = 'm55_r8_platform_liquidity_reservations_v1_pkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_reservations_v1', 'm55_r8_platform_liquidity_reservations_v1_pkey', right('PRIMARY KEY (reservation_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_reservations_v1' AND c.conname = 'm55_r8_platform_liquidity_reservations_v1_batch_id_fkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('FOREIGN KEY (batch_id) REFERENCES m55_r8_payout_batches_v1(batch_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_reservations_v1' AND c.conname = 'm55_r8_platform_liquidity_reservations_v1_batch_id_fkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_reservations_v1', 'm55_r8_platform_liquidity_reservations_v1_batch_id_fkey', right('FOREIGN KEY (batch_id) REFERENCES m55_r8_payout_batches_v1(batch_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_reservations_v1' AND c.conname = 'm55_r8_platform_liquidity_reservation_coverage_snapshot_id_fkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('FOREIGN KEY (coverage_snapshot_id) REFERENCES m55_r8_platform_liquidity_coverage_v1(coverage_snapshot_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_reservations_v1' AND c.conname = 'm55_r8_platform_liquidity_reservation_coverage_snapshot_id_fkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_reservations_v1', 'm55_r8_platform_liquidity_reservation_coverage_snapshot_id_fkey', right('FOREIGN KEY (coverage_snapshot_id) REFERENCES m55_r8_platform_liquidity_coverage_v1(coverage_snapshot_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_reservations_v1' AND c.conname = 'm55_r8_platform_liquidity_reservations_v_reserved_net_jpy_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((reserved_net_jpy > 0))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_reservations_v1' AND c.conname = 'm55_r8_platform_liquidity_reservations_v_reserved_net_jpy_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_reservations_v1', 'm55_r8_platform_liquidity_reservations_v_reserved_net_jpy_check', right('CHECK ((reserved_net_jpy > 0))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_reservations_v1' AND c.conname = 'm55_r8_platform_liquidity_reservations_v1_batch_unique'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('UNIQUE (batch_id)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_platform_liquidity_reservations_v1' AND c.conname = 'm55_r8_platform_liquidity_reservations_v1_batch_unique' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_platform_liquidity_reservations_v1', 'm55_r8_platform_liquidity_reservations_v1_batch_unique', right('UNIQUE (batch_id)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_japanese_bank_calendar_days_v1' AND c.conname = 'm55_r8_japanese_bank_calendar_days_v1_pkey'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('PRIMARY KEY (jst_year, jst_month, jst_day)')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_japanese_bank_calendar_days_v1' AND c.conname = 'm55_r8_japanese_bank_calendar_days_v1_pkey' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_japanese_bank_calendar_days_v1', 'm55_r8_japanese_bank_calendar_days_v1_pkey', right('PRIMARY KEY (jst_year, jst_month, jst_day)', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_japanese_bank_calendar_days_v1' AND c.conname = 'm55_r8_japanese_bank_calendar_days_v1_jst_month_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK (((jst_month >= 1) AND (jst_month <= 12)))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_japanese_bank_calendar_days_v1' AND c.conname = 'm55_r8_japanese_bank_calendar_days_v1_jst_month_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_japanese_bank_calendar_days_v1', 'm55_r8_japanese_bank_calendar_days_v1_jst_month_check', right('CHECK (((jst_month >= 1) AND (jst_month <= 12)))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_japanese_bank_calendar_days_v1' AND c.conname = 'm55_r8_japanese_bank_calendar_days_v1_jst_day_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK (((jst_day >= 1) AND (jst_day <= 31)))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_japanese_bank_calendar_days_v1' AND c.conname = 'm55_r8_japanese_bank_calendar_days_v1_jst_day_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_japanese_bank_calendar_days_v1', 'm55_r8_japanese_bank_calendar_days_v1_jst_day_check', right('CHECK (((jst_day >= 1) AND (jst_day <= 31)))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class r ON r.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_japanese_bank_calendar_days_v1' AND c.conname = 'm55_r8_japanese_bank_calendar_days_v1_classification_check'
       AND pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) = pg_temp.m55_r8_norm_constraint_def('CHECK ((classification = ANY (ARRAY[''BUSINESS''::text, ''NON_BUSINESS''::text])))')
  ) THEN
    SELECT pg_temp.m55_r8_norm_constraint_def(pg_get_constraintdef(c.oid, true)) INTO v_actual
      FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = 'm55_r8_japanese_bank_calendar_days_v1' AND c.conname = 'm55_r8_japanese_bank_calendar_days_v1_classification_check' LIMIT 1;
    RAISE EXCEPTION 'HOLD_CONSTRAINT_DEF: %.%; expected tail=%; actual=%', 'm55_r8_japanese_bank_calendar_days_v1', 'm55_r8_japanese_bank_calendar_days_v1_classification_check', right('CHECK ((classification = ANY (ARRAY[''BUSINESS''::text, ''NON_BUSINESS''::text])))', 48), coalesce(v_actual, '<missing>');
  END IF;
  IF (SELECT count(*)::int FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
      WHERE n.nspname='public' AND r.relname = ANY (ARRAY['m55_r8_payout_batches_v1','m55_r8_payout_instructions_v1','m55_r8_payout_batch_lines_v1','m55_r8_payout_fee_charges_v1','m55_r8_payout_attempts_v1','m55_r8_provider_settlement_events_v1','m55_r8_platform_liquidity_funding_sources_v1','m55_r8_platform_liquidity_coverage_v1','m55_r8_platform_liquidity_reservations_v1','m55_r8_japanese_bank_calendar_days_v1'])) IS DISTINCT FROM 52 THEN
    RAISE EXCEPTION 'HOLD_CONSTRAINT_INVENTORY_COUNT';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace
     WHERE n.nspname = 'public' AND r.relname = ANY (ARRAY['m55_r8_payout_batches_v1','m55_r8_payout_instructions_v1','m55_r8_payout_batch_lines_v1','m55_r8_payout_fee_charges_v1','m55_r8_payout_attempts_v1','m55_r8_provider_settlement_events_v1','m55_r8_platform_liquidity_funding_sources_v1','m55_r8_platform_liquidity_coverage_v1','m55_r8_platform_liquidity_reservations_v1','m55_r8_japanese_bank_calendar_days_v1'])
       AND c.conname <> ALL (ARRAY['m55_r8_payout_batches_v1_pkey','m55_r8_payout_batches_v1_idempotency_key_unique','m55_r8_payout_instructions_v1_pkey','m55_r8_payout_instructions_v1_batch_id_fkey','m55_r8_payout_instructions_v1_parent_instruction_id_fkey','m55_r8_payout_instructions_v1_mode_check','m55_r8_payout_instructions_v1_settlement_payable_jpy_check','m55_r8_payout_instructions_v1_payout_processing_fee_jpy_check','m55_r8_payout_instructions_v1_withholding_jpy_check','m55_r8_payout_instructions_v1_net_payout_jpy_check','m55_r8_payout_instructions_v1_net_nonnegative','m55_r8_payout_batch_lines_v1_pkey','m55_r8_payout_batch_lines_v1_instruction_id_fkey','m55_r8_payout_batch_lines_v1_allocated_gross_commission_j_check','m55_r8_payout_fee_charges_v1_pkey','m55_r8_payout_fee_charges_v1_instruction_id_fkey','m55_r8_payout_fee_charges_v1_fee_jpy_check','m55_r8_payout_fee_charges_v1_idempotency_key_unique','m55_r8_payout_fee_charges_v1_instruction_unique','m55_r8_payout_attempts_v1_pkey','m55_r8_payout_attempts_v1_instruction_id_fkey','m55_r8_payout_attempts_v1_parent_attempt_id_fkey','m55_r8_payout_attempts_v1_attempt_number_check','m55_r8_payout_attempts_v1_status_check','m55_r8_payout_attempts_v1_idempotency_key_unique','m55_r8_payout_attempts_v1_instruction_attempt_unique','m55_r8_provider_settlement_events_v1_pkey','m55_r8_provider_settlement_events_v1_idempotency_key_unique','m55_r8_provider_settlement_events_v1_stripe_event_unique','m55_r8_platform_liquidity_funding_sources_v1_pkey','m55_r8_platform_liquidity_funding_sources_v1_proof_kind_check','m55_r8_platform_liquidity_fundin_verified_evidence_digest_check','m55_r8_platform_liquidity_fundi_stripe_platform_scope_ref_check','m55_r8_platform_liquidity_funding_s_balance_currency_code_check','m55_r8_platform_liquidity_funding_sources_balance_segment_check','m55_r8_platform_liquidity_funding_sour_economic_canon_key_check','m55_r8_platform_liquidity_funding_sources_v1_check','m55_r8_platform_liquidity_coverage_v1_pkey','m55_r8_platform_liquidity_coverage_v1_funding_source_id_fkey','m55_r8_platform_liquidity_coverage_v1_available_jpy_check','m55_r8_platform_liquidity_coverage_v1_coverage_ratio_bps_check','m55_r8_platform_liquidity_coverage_v1_source_label_check','m55_r8_platform_liquidity_coverage_v1_proof_kind_check','m55_r8_platform_liquidity_reservations_v1_pkey','m55_r8_platform_liquidity_reservations_v1_batch_id_fkey','m55_r8_platform_liquidity_reservation_coverage_snapshot_id_fkey','m55_r8_platform_liquidity_reservations_v_reserved_net_jpy_check','m55_r8_platform_liquidity_reservations_v1_batch_unique','m55_r8_japanese_bank_calendar_days_v1_pkey','m55_r8_japanese_bank_calendar_days_v1_jst_month_check','m55_r8_japanese_bank_calendar_days_v1_jst_day_check','m55_r8_japanese_bank_calendar_days_v1_classification_check'])
  ) THEN RAISE EXCEPTION 'HOLD_UNEXPECTED_CONSTRAINT';
  END IF;
END $constraint_defs$;

-- Frozen indexes (exact indexdef oracle; includes PK/UNIQUE + secondary btree).
DO $index_defs$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_payout_batches_v1' AND i.indexname='m55_r8_payout_batches_v1_pkey'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_payout_batches_v1_pkey ON public.m55_r8_payout_batches_v1 USING btree (batch_id)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_payout_batches_v1_pkey';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_payout_batches_v1' AND i.indexname='m55_r8_payout_batches_v1_idempotency_key_unique'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_payout_batches_v1_idempotency_key_unique ON public.m55_r8_payout_batches_v1 USING btree (idempotency_key)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_payout_batches_v1_idempotency_key_unique';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_payout_instructions_v1' AND i.indexname='m55_r8_payout_instructions_v1_pkey'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_payout_instructions_v1_pkey ON public.m55_r8_payout_instructions_v1 USING btree (instruction_id)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_payout_instructions_v1_pkey';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_payout_batch_lines_v1' AND i.indexname='m55_r8_payout_batch_lines_v1_pkey'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_payout_batch_lines_v1_pkey ON public.m55_r8_payout_batch_lines_v1 USING btree (commission_event_id)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_payout_batch_lines_v1_pkey';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_payout_fee_charges_v1' AND i.indexname='m55_r8_payout_fee_charges_v1_pkey'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_payout_fee_charges_v1_pkey ON public.m55_r8_payout_fee_charges_v1 USING btree (fee_charge_id)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_payout_fee_charges_v1_pkey';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_payout_fee_charges_v1' AND i.indexname='m55_r8_payout_fee_charges_v1_idempotency_key_unique'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_payout_fee_charges_v1_idempotency_key_unique ON public.m55_r8_payout_fee_charges_v1 USING btree (idempotency_key)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_payout_fee_charges_v1_idempotency_key_unique';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_payout_fee_charges_v1' AND i.indexname='m55_r8_payout_fee_charges_v1_instruction_unique'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_payout_fee_charges_v1_instruction_unique ON public.m55_r8_payout_fee_charges_v1 USING btree (instruction_id)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_payout_fee_charges_v1_instruction_unique';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_payout_attempts_v1' AND i.indexname='m55_r8_payout_attempts_v1_pkey'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_payout_attempts_v1_pkey ON public.m55_r8_payout_attempts_v1 USING btree (attempt_id)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_payout_attempts_v1_pkey';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_payout_attempts_v1' AND i.indexname='m55_r8_payout_attempts_v1_idempotency_key_unique'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_payout_attempts_v1_idempotency_key_unique ON public.m55_r8_payout_attempts_v1 USING btree (idempotency_key)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_payout_attempts_v1_idempotency_key_unique';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_payout_attempts_v1' AND i.indexname='m55_r8_payout_attempts_v1_instruction_attempt_unique'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_payout_attempts_v1_instruction_attempt_unique ON public.m55_r8_payout_attempts_v1 USING btree (instruction_id, attempt_number)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_payout_attempts_v1_instruction_attempt_unique';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_provider_settlement_events_v1' AND i.indexname='m55_r8_provider_settlement_events_v1_pkey'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_provider_settlement_events_v1_pkey ON public.m55_r8_provider_settlement_events_v1 USING btree (provider_event_id)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_provider_settlement_events_v1_pkey';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_provider_settlement_events_v1' AND i.indexname='m55_r8_provider_settlement_events_v1_idempotency_key_unique'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_provider_settlement_events_v1_idempotency_key_unique ON public.m55_r8_provider_settlement_events_v1 USING btree (idempotency_key)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_provider_settlement_events_v1_idempotency_key_unique';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_provider_settlement_events_v1' AND i.indexname='m55_r8_provider_settlement_events_v1_stripe_event_unique'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_provider_settlement_events_v1_stripe_event_unique ON public.m55_r8_provider_settlement_events_v1 USING btree (stripe_event_id)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_provider_settlement_events_v1_stripe_event_unique';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_platform_liquidity_funding_sources_v1' AND i.indexname='m55_r8_platform_liquidity_funding_sources_v1_pkey'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_platform_liquidity_funding_sources_v1_pkey ON public.m55_r8_platform_liquidity_funding_sources_v1 USING btree (funding_source_id)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_platform_liquidity_funding_sources_v1_pkey';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_platform_liquidity_coverage_v1' AND i.indexname='m55_r8_platform_liquidity_coverage_v1_pkey'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_platform_liquidity_coverage_v1_pkey ON public.m55_r8_platform_liquidity_coverage_v1 USING btree (coverage_snapshot_id)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_platform_liquidity_coverage_v1_pkey';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_platform_liquidity_reservations_v1' AND i.indexname='m55_r8_platform_liquidity_reservations_v1_pkey'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_platform_liquidity_reservations_v1_pkey ON public.m55_r8_platform_liquidity_reservations_v1 USING btree (reservation_id)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_platform_liquidity_reservations_v1_pkey';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_platform_liquidity_reservations_v1' AND i.indexname='m55_r8_platform_liquidity_reservations_v1_batch_unique'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_platform_liquidity_reservations_v1_batch_unique ON public.m55_r8_platform_liquidity_reservations_v1 USING btree (batch_id)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_platform_liquidity_reservations_v1_batch_unique';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_japanese_bank_calendar_days_v1' AND i.indexname='m55_r8_japanese_bank_calendar_days_v1_pkey'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE UNIQUE INDEX m55_r8_japanese_bank_calendar_days_v1_pkey ON public.m55_r8_japanese_bank_calendar_days_v1 USING btree (jst_year, jst_month, jst_day)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_japanese_bank_calendar_days_v1_pkey';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes i
     WHERE i.schemaname='public' AND i.tablename='m55_r8_platform_liquidity_funding_sources_v1' AND i.indexname='m55_r8_platform_liquidity_funding_sources_v1_economic_canon_key'
       AND btrim(regexp_replace(i.indexdef, E'\\s+', ' ', 'g')) = 'CREATE INDEX m55_r8_platform_liquidity_funding_sources_v1_economic_canon_key ON public.m55_r8_platform_liquidity_funding_sources_v1 USING btree (economic_canon_key)'
  ) THEN
    RAISE EXCEPTION 'HOLD_INDEX_DEF: %', 'm55_r8_platform_liquidity_funding_sources_v1_economic_canon_key';
  END IF;
  IF (SELECT count(*)::int FROM pg_indexes i WHERE i.schemaname='public' AND i.tablename = ANY (ARRAY['m55_r8_payout_batches_v1','m55_r8_payout_instructions_v1','m55_r8_payout_batch_lines_v1','m55_r8_payout_fee_charges_v1','m55_r8_payout_attempts_v1','m55_r8_provider_settlement_events_v1','m55_r8_platform_liquidity_funding_sources_v1','m55_r8_platform_liquidity_coverage_v1','m55_r8_platform_liquidity_reservations_v1','m55_r8_japanese_bank_calendar_days_v1'])) IS DISTINCT FROM 19 THEN
    RAISE EXCEPTION 'HOLD_INDEX_INVENTORY_COUNT';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_indexes i WHERE i.schemaname = 'public' AND i.tablename = ANY (ARRAY['m55_r8_payout_batches_v1','m55_r8_payout_instructions_v1','m55_r8_payout_batch_lines_v1','m55_r8_payout_fee_charges_v1','m55_r8_payout_attempts_v1','m55_r8_provider_settlement_events_v1','m55_r8_platform_liquidity_funding_sources_v1','m55_r8_platform_liquidity_coverage_v1','m55_r8_platform_liquidity_reservations_v1','m55_r8_japanese_bank_calendar_days_v1'])
      AND i.indexname <> ALL (ARRAY['m55_r8_payout_batches_v1_pkey','m55_r8_payout_batches_v1_idempotency_key_unique','m55_r8_payout_instructions_v1_pkey','m55_r8_payout_batch_lines_v1_pkey','m55_r8_payout_fee_charges_v1_pkey','m55_r8_payout_fee_charges_v1_idempotency_key_unique','m55_r8_payout_fee_charges_v1_instruction_unique','m55_r8_payout_attempts_v1_pkey','m55_r8_payout_attempts_v1_idempotency_key_unique','m55_r8_payout_attempts_v1_instruction_attempt_unique','m55_r8_provider_settlement_events_v1_pkey','m55_r8_provider_settlement_events_v1_idempotency_key_unique','m55_r8_provider_settlement_events_v1_stripe_event_unique','m55_r8_platform_liquidity_funding_sources_v1_pkey','m55_r8_platform_liquidity_coverage_v1_pkey','m55_r8_platform_liquidity_reservations_v1_pkey','m55_r8_platform_liquidity_reservations_v1_batch_unique','m55_r8_japanese_bank_calendar_days_v1_pkey','m55_r8_platform_liquidity_funding_sources_v1_economic_canon_key'])
  ) THEN RAISE EXCEPTION 'HOLD_UNEXPECTED_INDEX';
  END IF;
END $index_defs$;


DO $pass$
BEGIN
  RAISE NOTICE 'M55_R8_SETTLEMENT_BATCH_B_POSTCHECK_VERDICT: PASS phase=%',
    current_setting('m55.r8.settlement.postcheck.phase', true);
END $pass$;

COMMIT;
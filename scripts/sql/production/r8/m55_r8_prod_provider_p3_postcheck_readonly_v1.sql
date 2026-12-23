-- READ ONLY postcheck P3 provider operating-model gate m55.r8.p3-settlement.packet.v1
-- Invoke: psql -v m55_r8_p3_postcheck_phase=AFTER_P3 -f ...
\set ON_ERROR_STOP on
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


DO $$
DECLARE
  v_present text[];
  v_need text[] := ARRAY['20261113153000', '20261119160000', '20261119170000']::text[];
BEGIN
  SELECT coalesce(array_agg(m.version ORDER BY m.version), ARRAY[]::text[])
    INTO v_present
    FROM supabase_migrations.schema_migrations m
   WHERE m.version = ANY (v_need);
  IF v_present IS DISTINCT FROM v_need THEN
    RAISE EXCEPTION 'HOLD_RPC_WAVE_HISTORY_INCOMPLETE present=% need=%', v_present, v_need;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261029000000') THEN
    RAISE EXCEPTION 'HOLD_P1_HISTORY_MISSING';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261120180000') THEN
    RAISE EXCEPTION 'HOLD_P2_HISTORY_MISSING';
  END IF;
  IF to_regclass('public.m55_r8_stripe_connected_accounts_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_P1_STRIPE_TABLE_MISSING';
  END IF;
  IF to_regclass('public.m55_r8_creator_tax_profiles_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_P1_TAX_TABLE_MISSING';
  END IF;
  IF to_regprocedure('public.m55_r8_snapshot_fields_green_v1(jsonb)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_P2_SNAPSHOT_GREEN_MISSING';
  END IF;
  IF to_regprocedure('public.m55_r7_creator_referral_issue_or_get_v1(uuid,uuid,uuid,text)') IS NULL OR to_regprocedure('public.m55_r7_creator_referral_rotate_v1(uuid,uuid,uuid,uuid,text)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_R7_PREREQUISITE_RPC_MISSING';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261120181000') THEN
    RAISE EXCEPTION 'HOLD_P3_HISTORY_MISSING';
  END IF;
  IF to_regprocedure('public.m55_r8_provider_referral_readiness_met_v1(uuid)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_P3_READINESS_MET_MISSING';
  END IF;
  IF to_regprocedure('public.m55_r8_provider_referral_readiness_locked_v1(uuid,text,text,jsonb,timestamptz,boolean)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_P3_READINESS_LOCKED_MISSING';
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261218193000') THEN
    RAISE EXCEPTION 'HOLD_SETTLEMENT_HISTORY_PRESENT';
  END IF;
  IF to_regclass('public.m55_r8_payout_batches_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_SETTLEMENT_TABLE_PRESENT: m55_r8_payout_batches_v1';
  END IF;
  IF to_regclass('public.m55_r8_payout_instructions_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_SETTLEMENT_TABLE_PRESENT: m55_r8_payout_instructions_v1';
  END IF;
  IF to_regclass('public.m55_r8_payout_batch_lines_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_SETTLEMENT_TABLE_PRESENT: m55_r8_payout_batch_lines_v1';
  END IF;
  IF to_regclass('public.m55_r8_payout_fee_charges_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_SETTLEMENT_TABLE_PRESENT: m55_r8_payout_fee_charges_v1';
  END IF;
  IF to_regclass('public.m55_r8_payout_attempts_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_SETTLEMENT_TABLE_PRESENT: m55_r8_payout_attempts_v1';
  END IF;
  IF to_regclass('public.m55_r8_provider_settlement_events_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_SETTLEMENT_TABLE_PRESENT: m55_r8_provider_settlement_events_v1';
  END IF;
  IF to_regclass('public.m55_r8_platform_liquidity_funding_sources_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_SETTLEMENT_TABLE_PRESENT: m55_r8_platform_liquidity_funding_sources_v1';
  END IF;
  IF to_regclass('public.m55_r8_platform_liquidity_coverage_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_SETTLEMENT_TABLE_PRESENT: m55_r8_platform_liquidity_coverage_v1';
  END IF;
  IF to_regclass('public.m55_r8_platform_liquidity_reservations_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_SETTLEMENT_TABLE_PRESENT: m55_r8_platform_liquidity_reservations_v1';
  END IF;
  IF to_regclass('public.m55_r8_japanese_bank_calendar_days_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_SETTLEMENT_TABLE_PRESENT: m55_r8_japanese_bank_calendar_days_v1';
  END IF;
END $$;

DO $$
DECLARE
  v_name text;
  v_len int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261120181000') THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_MISSING: 20261120181000';
  END IF;
  SELECT m.name, coalesce(array_length(m.statements, 1), 0)
    INTO v_name, v_len
    FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120181000';
  IF v_name IS DISTINCT FROM 'm55_r8_r7_referral_operating_model_gate_v1' THEN RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_NAME'; END IF;
  IF v_len IS DISTINCT FROM 12 THEN RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT_COUNT'; END IF;
  IF md5(coalesce((SELECT m.statements[1] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120181000'), '')) IS DISTINCT FROM
     'c7e71b448e95eb2f9f0ffd25337ebde1' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT1_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[2] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120181000'), '')) IS DISTINCT FROM
     '151cfa6688c940f29b55f716f6031203' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT2_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[3] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120181000'), '')) IS DISTINCT FROM
     'e5c431ee1d9f84ea3b2f60c9f41a95e0' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT3_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[4] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120181000'), '')) IS DISTINCT FROM
     '4a42c0acf562165fd22e163b43104b34' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT4_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[5] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120181000'), '')) IS DISTINCT FROM
     '8fc37d6aef3340f2428b74b407a90e1c' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT5_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[6] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120181000'), '')) IS DISTINCT FROM
     'b1adb114b9f31ac1e4cfbb458f2ea5fa' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT6_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[7] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120181000'), '')) IS DISTINCT FROM
     '582fd36e9d4edbfe707979dee66de925' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT7_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[8] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120181000'), '')) IS DISTINCT FROM
     '78fcf159702a00c636e550a1c15f69aa' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT8_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[9] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120181000'), '')) IS DISTINCT FROM
     'fb918861763e3d227fd9c61d1d0d4dd6' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT9_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[10] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120181000'), '')) IS DISTINCT FROM
     '8fc7e5cad1dcca49fc24d4b41a557587' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT10_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[11] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120181000'), '')) IS DISTINCT FROM
     '606499adea827875db37f5933f24074b' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT11_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[12] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120181000'), '')) IS DISTINCT FROM
     '249d60fc933ef58228eecf9f786f4cf1' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT12_MD5';
  END IF;
END $$;

DO $$
BEGIN
  RAISE NOTICE 'M55_R8_POSTCHECK_VERDICT: PASS phase=%', current_setting('m55.r8.p3.postcheck.phase', true);
END $$;
ROLLBACK;

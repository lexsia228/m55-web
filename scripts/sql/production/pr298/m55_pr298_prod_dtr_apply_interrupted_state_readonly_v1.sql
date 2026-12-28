-- READ ONLY — post-failed DTR apply tx probe (expect full rollback) m55.pr298.dtr.packet.v1
\set ON_ERROR_STOP on
BEGIN READ ONLY;
DO $$
BEGIN
  IF current_database() <> 'postgres' OR current_user <> 'postgres' THEN
    RAISE EXCEPTION 'HOLD_PRIMARY_IDENTITY_MISMATCH';
  END IF;
  IF pg_is_in_recovery() THEN
    RAISE EXCEPTION 'HOLD_NOT_PRIMARY_WRITABLE';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261218193000'
  ) THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_SETTLEMENT_MISSING';
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261227170000') THEN
    RAISE EXCEPTION 'HOLD_DTR_HISTORY_PRESENT';
  END IF;
  IF to_regclass('public.m55_dtr_full_refund_charge_observations_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_PRESENT: m55_dtr_full_refund_charge_observations_v1';
  END IF;
  IF to_regclass('public.m55_dtr_full_refund_rights_reconciliations_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_PRESENT: m55_dtr_full_refund_rights_reconciliations_v1';
  END IF;
  IF to_regclass('public.m55_dtr_full_refund_grant_revocations_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_PRESENT: m55_dtr_full_refund_grant_revocations_v1';
  END IF;
  IF to_regclass('public.m55_dtr_wallet_runtime_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_PRESENT: m55_dtr_wallet_runtime_v1';
  END IF;
  IF (SELECT count(*)::int FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname LIKE 'm55_dtr_%') <> 0 THEN
    RAISE EXCEPTION 'HOLD_DTR_FUNCTIONS_PRESENT_BEFORE_APPLY';
  END IF;
END $$;
DO $$
BEGIN
  RAISE NOTICE 'M55_PR298_DTR_APPLY_INTERRUPTED_STATE_PROBE: PASS';
END $$;
ROLLBACK;

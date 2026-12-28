-- READ ONLY postcheck — DTR full-refund rights (PR #298) m55.pr298.dtr.packet.v1
-- Invoke: psql -v m55_pr298_dtr_postcheck_phase=AFTER_DTR_FULL_REFUND_RIGHTS -v m55_pr298_dtr_sha256_expected=ff83169c028fd34a5a97754df3cdc62e83c9e75e94ca65f0bdee161234185711 -f ...
\set ON_ERROR_STOP on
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


DO $$
BEGIN
  IF current_setting('m55.pr298.dtr.sha256_expected', true) IS DISTINCT FROM 'ff83169c028fd34a5a97754df3cdc62e83c9e75e94ca65f0bdee161234185711' THEN
    RAISE EXCEPTION 'HOLD_DTR_SHA_PIN_MISMATCH';
  END IF;
END $$;

DO $$
DECLARE
  v_missing text[];
BEGIN
  SELECT array_agg(e ORDER BY e) INTO v_missing
    FROM unnest(ARRAY['20260914000000', '20260919000000', '20260920000000', '20260921000000', '20260922000000', '20260923000000', '20260924000000', '20260927000000', '20260927100000', '20260927200000', '20261008000000', '20261029000000', '20261113153000', '20261119160000', '20261119170000', '20261120180000', '20261120181000', '20261218193000', '20261227170000']::text[]) AS e
   WHERE NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations m WHERE m.version = e);
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_MIGRATION_HISTORY_TAIL_MISSING: %', v_missing;
  END IF;
END $$;
DO $$
DECLARE
  v_name text;
BEGIN
  SELECT m.name INTO v_name FROM supabase_migrations.schema_migrations m WHERE m.version = '20261227170000';
  IF v_name IS DISTINCT FROM 'm55_dtr_full_refund_rights_reconciliation_v1' THEN
    RAISE EXCEPTION 'HOLD_DTR_MIGRATION_NAME: %', coalesce(v_name, '<null>');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261227170000') THEN
    RAISE EXCEPTION 'HOLD_DTR_HISTORY_MISSING';
  END IF;
  IF to_regclass('public.m55_dtr_full_refund_charge_observations_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_MISSING: m55_dtr_full_refund_charge_observations_v1';
  END IF;
  IF to_regclass('public.m55_dtr_full_refund_rights_reconciliations_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_MISSING: m55_dtr_full_refund_rights_reconciliations_v1';
  END IF;
  IF to_regclass('public.m55_dtr_full_refund_grant_revocations_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_MISSING: m55_dtr_full_refund_grant_revocations_v1';
  END IF;
  IF to_regclass('public.m55_dtr_wallet_runtime_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_MISSING: m55_dtr_wallet_runtime_v1';
  END IF;
  IF to_regprocedure('public.m55_dtr_saved_report_fulfill_v1(text,text,text,text,text)') IS NULL THEN RAISE EXCEPTION 'HOLD_DTR_RPC_MISSING: public.m55_dtr_saved_report_fulfill_v1(text,text,text,text,text)'; END IF;
  IF to_regprocedure('public.m55_dtr_wallet_spendable_count_v1(uuid)') IS NULL THEN RAISE EXCEPTION 'HOLD_DTR_RPC_MISSING: public.m55_dtr_wallet_spendable_count_v1(uuid)'; END IF;
  IF to_regprocedure('public.m55_dtr_full_refund_rights_reconcile_v1(text,text,text,text)') IS NULL THEN RAISE EXCEPTION 'HOLD_DTR_RPC_MISSING: public.m55_dtr_full_refund_rights_reconcile_v1(text,text,text,text)'; END IF;
  IF to_regprocedure('public.m55_dtr_saved_report_wallet_grant_v1(text,text,text,text,text)') IS NULL THEN RAISE EXCEPTION 'HOLD_DTR_RPC_MISSING: public.m55_dtr_saved_report_wallet_grant_v1(text,text,text,text,text)'; END IF;
  IF to_regprocedure('public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(text,text)') IS NULL THEN RAISE EXCEPTION 'HOLD_DTR_RPC_MISSING: public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(text,text)'; END IF;
  IF to_regprocedure('public.m55_dtr_activate_wallet_write_fence_v1(interval)') IS NULL THEN RAISE EXCEPTION 'HOLD_DTR_RPC_MISSING: public.m55_dtr_activate_wallet_write_fence_v1(interval)'; END IF;
  IF to_regprocedure('public.m55_dtr_deactivate_wallet_write_fence_v1()') IS NULL THEN RAISE EXCEPTION 'HOLD_DTR_RPC_MISSING: public.m55_dtr_deactivate_wallet_write_fence_v1()'; END IF;
  IF (SELECT count(*)::int FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname LIKE 'm55_dtr_%') < 10 THEN
    RAISE EXCEPTION 'HOLD_DTR_FUNCTION_COUNT_LOW';
  END IF;
END $$;

DO $$
DECLARE
  v text;
BEGIN
  SELECT value INTO v FROM public.m55_dtr_wallet_runtime_v1 WHERE key = 'write_fence_enforced';
  IF v IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'HOLD_WRITE_FENCE_NOT_OFF: %', coalesce(v, '<null>');
  END IF;
END $$;

DO $$
BEGIN
  IF has_table_privilege('service_role', 'public.m55_dtr_full_refund_charge_observations_v1', 'SELECT') IS NOT TRUE
     OR has_table_privilege('service_role', 'public.m55_dtr_full_refund_rights_reconciliations_v1', 'SELECT') IS NOT TRUE
     OR has_table_privilege('service_role', 'public.m55_dtr_full_refund_grant_revocations_v1', 'SELECT') IS NOT TRUE THEN
    RAISE EXCEPTION 'HOLD_DTR_SERVICE_ROLE_GRANTS';
  END IF;
END $$;

DO $$
DECLARE
  v_w int;
  v_l int;
BEGIN
  SELECT count(*)::int INTO v_w FROM public.reply_ticket_wallets;
  SELECT count(*)::int INTO v_l FROM public.reply_wallet_ledgers;
  IF v_w < 16 THEN
    RAISE EXCEPTION 'HOLD_WALLET_COUNT_BELOW_PRODUCTION_FLOOR got=% need>=%', v_w, 16;
  END IF;
  IF v_l < 39 THEN
    RAISE EXCEPTION 'HOLD_LEDGER_COUNT_BELOW_PRODUCTION_FLOOR got=% need>=%', v_l, 39;
  END IF;
END $$;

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
END $$;

DO $$
BEGIN
  RAISE NOTICE 'M55_PR298_DTR_FULL_REFUND_POSTCHECK_VERDICT: PASS phase=%', current_setting('m55.pr298.dtr.postcheck.phase', true);
END $$;
ROLLBACK;

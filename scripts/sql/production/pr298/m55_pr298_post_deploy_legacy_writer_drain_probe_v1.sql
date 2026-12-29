-- READ ONLY post-deploy legacy-writer structural drain probe m55.pr298.dtr.packet.v1
-- Requires: psql -v m55_pr298_deploy_observed_at='2026-12-28T00:00:00+00' (timestamptz string from merge deploy observation)
\set ON_ERROR_STOP on
SELECT set_config('m55.pr298.deploy_observed_at', :'m55_pr298_deploy_observed_at', false);
BEGIN READ ONLY;
DO $$
DECLARE
  v_deploy timestamptz;
  v_legacy bigint;
BEGIN
  IF length(btrim(current_setting('m55.pr298.deploy_observed_at', true))) < 10 THEN
    RAISE EXCEPTION 'HOLD_DEPLOY_OBSERVED_AT_UNSET';
  END IF;
  v_deploy := current_setting('m55.pr298.deploy_observed_at', true)::timestamptz;
  SELECT count(*) INTO v_legacy
    FROM public.reply_wallet_ledgers l
   WHERE l.created_at >= v_deploy
     AND (
       (l.event_type IN ('included_grant', 'purchase_grant')
          AND l.stripe_checkout_session_id IS NULL
          AND l.source_of_grant IS DISTINCT FROM 'ADMIN_ADJUST')
       OR (l.event_type = 'reply_consume' AND l.grant_ledger_id IS NULL)
     );
  IF v_legacy <> 0 THEN
    RAISE EXCEPTION 'M55_DTR_LEGACY_WRITERS_NOT_DRAINED structural_count=% deploy_at=%', v_legacy, v_deploy;
  END IF;
  RAISE NOTICE 'M55_PR298_LEGACY_WRITER_DRAIN_PROBE: PASS deploy_at=%', v_deploy;
END $$;
ROLLBACK;
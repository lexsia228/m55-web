-- Pair P5 test-only seed. Execute as one parameterized statement in the
-- verified Preview connection's transaction. The caller checks the result
-- and the persisted graph before COMMIT. No checkout/payment identifiers.
WITH input AS (
  SELECT $1::text AS owner, $2::text AS observed_owner,
         $3::text AS project_ref, $4::text AS subject_label, $5::text AS user_ref_hash,
         gen_random_uuid() AS pair_id, gen_random_uuid() AS paid_id,
         '{"schema":"m55_pair_p5_prod_operational_fixture_v1","axes":[]}'::jsonb AS snapshot
), eligible AS (
  SELECT i.* FROM input i
  WHERE i.owner = i.observed_owner
    AND i.owner ~ '^user_[A-Za-z0-9_-]{8,128}$'
    AND i.project_ref = 'sbogwyzldjxxouhqtpnq'
    AND i.subject_label = 'M55_PAIR_P5_PREVIEW_DELETE_01'
    AND i.user_ref_hash ~ '^[0-9a-f]{16}$'
    AND NOT EXISTS (SELECT 1 FROM public.clerk_webhook_events WHERE user_ref_hash = i.user_ref_hash AND event_type = 'user.deleted')
    AND current_database() = 'postgres' AND current_user = 'postgres'
    AND NOT EXISTS (SELECT 1 FROM public.compatibility_purchase_contexts
      WHERE owner_user_id = i.owner OR pair_identity_id = i.pair_id OR paid_context_id = i.paid_id)
    AND NOT EXISTS (SELECT 1 FROM public.compatibility_owned_reports WHERE owner_user_id = i.owner)
    AND NOT EXISTS (SELECT 1 FROM public.compatibility_owned_report_identity_links
      WHERE owner_user_id = i.owner OR pair_identity_id = i.pair_id OR paid_context_id = i.paid_id)
    AND NOT EXISTS (SELECT 1 FROM public.compatibility_consult_threads WHERE owner_user_id = i.owner)
    AND NOT EXISTS (SELECT 1 FROM public.compatibility_consult_send_commits WHERE user_id = i.owner)
), purchase AS (
  INSERT INTO public.compatibility_purchase_contexts
    (owner_user_id, product_key, snapshot_version, pending_snapshot, status, fulfilled_at, pair_identity_id, paid_context_id)
  SELECT owner, 'compatibility_report_full_v1', 'paid_compatibility_report_v1',
         snapshot, 'fulfilled', statement_timestamp(), pair_id, paid_id
  FROM eligible
  RETURNING id, owner_user_id, product_key, snapshot_version, pending_snapshot, pair_identity_id, paid_context_id
), report AS (
  INSERT INTO public.compatibility_owned_reports
    (owner_user_id, purchase_context_id, product_key, snapshot_version, snapshot)
  SELECT owner_user_id, id, product_key, snapshot_version, pending_snapshot FROM purchase
  RETURNING id, owner_user_id
), link AS (
  INSERT INTO public.compatibility_owned_report_identity_links
    (report_id, owner_user_id, pair_identity_id, paid_context_id, identity_version, source)
  SELECT r.id, r.owner_user_id, p.pair_identity_id, p.paid_context_id,
         'pair_owned_state_identity_v1', 'purchase_context_v1'
  FROM report r JOIN purchase p USING (owner_user_id)
  RETURNING report_id, owner_user_id
), thread AS (
  INSERT INTO public.compatibility_consult_threads (owned_report_id, owner_user_id)
  SELECT report_id, owner_user_id FROM link
  RETURNING id, owned_report_id, owner_user_id
), message AS (
  INSERT INTO public.compatibility_consult_messages (thread_id, role, content)
  SELECT id, 'user', 'Pair P5 deletion smoke fixture' FROM thread
  RETURNING id, thread_id
), send AS (
  INSERT INTO public.compatibility_consult_send_commits
    (user_id, owned_report_id, idempotency_key, payload_fingerprint, thread_id, status, user_message_id)
  SELECT t.owner_user_id, t.owned_report_id, 'pair-p5-smoke-' || t.id::text,
         'pair-p5-deletion-fixture', t.id, 'pending', m.id
  FROM thread t JOIN message m ON m.thread_id = t.id
  RETURNING id
)
SELECT (SELECT count(*) FROM purchase)::int AS purchase_contexts,
       (SELECT count(*) FROM report)::int AS owned_reports,
       (SELECT count(*) FROM link)::int AS identity_links,
       (SELECT count(*) FROM thread)::int AS consult_threads,
       (SELECT count(*) FROM message)::int AS consult_messages,
       (SELECT count(*) FROM send)::int AS send_commits;

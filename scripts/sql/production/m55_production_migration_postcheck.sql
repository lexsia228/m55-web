-- =============================================================================
-- READ-ONLY — M55 Production migration integrated postcheck
-- Path: scripts/sql/production/m55_production_migration_postcheck.sql
--
-- Human target: Supabase organization m55-soul / project m55-soul-core ONLY
-- SELECT/WITH only. No DDL/DML/CALL/COPY/DO. No row PII dumps.
-- =============================================================================

WITH
params AS (
  SELECT ARRAY[
    '20260614000000',
    '20260615000001',
    '20260615000002',
    '20260615000003',
    '20260615000004',
    '20260615000005',
    '20260615000006'
  ]::text[] AS expected_versions
),
history_shape AS (
  SELECT
    to_regclass('supabase_migrations.schema_migrations') IS NOT NULL AS history_relation_exists,
    COALESCE(
      (
        SELECT
          c.oid IS NOT NULL
          AND n.nspname = 'supabase_migrations'
          AND c.relname = 'schema_migrations'
          AND c.relkind = 'r'
        FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE c.oid = to_regclass('supabase_migrations.schema_migrations')
      ),
      false
    ) AS history_relation_is_supported,
    'SELECT version::text AS version FROM supabase_migrations.schema_migrations'::text AS history_query_text
),
history_rows AS (
  SELECT x.version
  FROM history_shape hs
  CROSS JOIN LATERAL (
    SELECT query_to_xml(hs.history_query_text, false, false, '') AS doc
  ) q
  CROSS JOIN LATERAL XMLTABLE(
    '/table/row'
    PASSING q.doc
    COLUMNS version text PATH 'version'
  ) AS x
  WHERE hs.history_relation_is_supported
    AND x.version IS NOT NULL
),
history_eval AS (
  SELECT
    COALESCE((SELECT array_agg(hr.version ORDER BY hr.version) FROM history_rows hr), ARRAY[]::text[]) AS applied_versions,
    (
      SELECT COALESCE(array_agg(ev ORDER BY ev), ARRAY[]::text[])
      FROM unnest(p.expected_versions) AS ev
      WHERE NOT (ev = ANY (COALESCE((SELECT array_agg(hr.version) FROM history_rows hr), ARRAY[]::text[])))
    ) AS missing_versions,
    (
      SELECT COALESCE(array_agg(v ORDER BY v), ARRAY[]::text[])
      FROM unnest(COALESCE((SELECT array_agg(hr.version) FROM history_rows hr), ARRAY[]::text[])) AS v
      WHERE NOT (v = ANY (p.expected_versions))
    ) AS unexpected_versions,
    (
      SELECT COUNT(*) > 0
      FROM (
        SELECT hr.version
        FROM history_rows hr
        GROUP BY hr.version
        HAVING COUNT(*) > 1
      ) d
    ) AS duplicate_versions
  FROM params p
),
required_tables AS (
  SELECT
    COUNT(*) FILTER (WHERE to_regclass(format('public.%I', t.name)) IS NOT NULL)::integer AS present_count,
    COUNT(*)::integer AS expected_count
  FROM (
    VALUES
      ('consult_messages'),
      ('consult_send_commits'),
      ('consult_threads'),
      ('dtr_guest_drafts'),
      ('dtr_report_snapshots'),
      ('entitlement_rights'),
      ('entitlements'),
      ('failed_fulfillments'),
      ('one_time_fulfillments'),
      ('reply_documents'),
      ('reply_sessions'),
      ('reply_ticket_wallets'),
      ('reply_wallet_ledgers'),
      ('stripe_events'),
      ('stripe_processed_events'),
      ('clerk_webhook_events')
  ) AS t(name)
),
function_eval AS (
  SELECT
    to_regprocedure('public.m55_account_deletion_process_v1(text,text,text,text)') IS NOT NULL AS deletion_rpc_present,
    COALESCE(
      (
        SELECT p.prosecdef
        FROM pg_catalog.pg_proc p
        JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname = 'm55_account_deletion_process_v1'
          AND pg_catalog.pg_get_function_identity_arguments(p.oid) = 'p_svix_id text, p_event_type text, p_clerk_user_id text, p_user_ref_hash text'
        LIMIT 1
      ),
      false
    ) AS deletion_rpc_security_definer,
    EXISTS (
      SELECT 1
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname = 'm55_account_deletion_process_v1'
        AND pg_catalog.pg_get_function_identity_arguments(p.oid) = 'p_svix_id text, p_event_type text, p_clerk_user_id text, p_user_ref_hash text'
    ) AS deletion_rpc_signature_exact
),
index_eval AS (
  SELECT
    (
      EXISTS (
        SELECT 1
        FROM pg_catalog.pg_class ic
        JOIN pg_catalog.pg_index i ON i.indexrelid = ic.oid
        JOIN pg_catalog.pg_class rc ON rc.oid = i.indrelid
        JOIN pg_catalog.pg_namespace rn ON rn.oid = rc.relnamespace
        WHERE rn.nspname = 'public'
          AND rc.relname = 'entitlements'
          AND ic.relname = 'entitlements_user_id_product_id_key'
          AND i.indisunique
      )
      OR EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint con
        JOIN pg_catalog.pg_class rc ON rc.oid = con.conrelid
        JOIN pg_catalog.pg_namespace rn ON rn.oid = rc.relnamespace
        WHERE rn.nspname = 'public'
          AND rc.relname = 'entitlements'
          AND con.conname = 'entitlements_user_id_product_id_key'
          AND con.contype = 'u'
      )
    ) AS entitlements_canonical_unique,
    EXISTS (
      SELECT 1
      FROM pg_catalog.pg_class ic
      JOIN pg_catalog.pg_index i ON i.indexrelid = ic.oid
      JOIN pg_catalog.pg_class rc ON rc.oid = i.indrelid
      JOIN pg_catalog.pg_namespace rn ON rn.oid = rc.relnamespace
      WHERE rn.nspname = 'public'
        AND rc.relname = 'dtr_report_snapshots'
        AND ic.relname LIKE '%visible%'
        AND i.indisunique
    ) AS dtr_visible_unique,
    NOT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_class ic
      JOIN pg_catalog.pg_index i ON i.indexrelid = ic.oid
      JOIN pg_catalog.pg_class rc ON rc.oid = i.indrelid
      JOIN pg_catalog.pg_namespace rn ON rn.oid = rc.relnamespace
      WHERE rn.nspname = 'public'
        AND rc.relname = 'entitlements'
        AND ic.relname = 'entitlements_user_product_uq'
    ) AS p7_dup_index_user_product_uq_absent,
    NOT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_class ic
      JOIN pg_catalog.pg_index i ON i.indexrelid = ic.oid
      JOIN pg_catalog.pg_class rc ON rc.oid = i.indrelid
      JOIN pg_catalog.pg_namespace rn ON rn.oid = rc.relnamespace
      WHERE rn.nspname = 'public'
        AND rc.relname = 'entitlements'
        AND ic.relname = 'uq_entitlements_user_product'
    ) AS p7_dup_index_uq_entitlements_user_product_absent
),
privilege_eval AS (
  SELECT
    EXISTS (
      SELECT 1
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname = 'm55_account_deletion_process_v1'
        AND pg_catalog.pg_get_function_identity_arguments(p.oid) = 'p_svix_id text, p_event_type text, p_clerk_user_id text, p_user_ref_hash text'
        AND pg_catalog.has_function_privilege('service_role', p.oid, 'EXECUTE')
    ) AS deletion_rpc_service_role_execute,
    EXISTS (
      SELECT 1
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = 'entitlements'
        AND c.relrowsecurity
    ) AS entitlements_rls_enabled
),
purchase_eval AS (
  SELECT
    to_regclass('public.one_time_fulfillments') IS NOT NULL AS purchase_fulfillment_table,
    to_regclass('public.reply_ticket_wallets') IS NOT NULL AS wallet_table,
    to_regclass('public.reply_wallet_ledgers') IS NOT NULL AS ledger_table,
    to_regclass('public.dtr_report_snapshots') IS NOT NULL AS snapshot_table
),
schema_cache_eval AS (
  SELECT
    EXISTS (
      SELECT 1
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname = 'm55_account_deletion_process_v1'
    ) AS deletion_rpc_visible_in_catalog,
    EXISTS (
      SELECT 1
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = 'clerk_webhook_events'
    ) AS clerk_events_visible_in_catalog
),
unexpected_eval AS (
  SELECT false AS unexpected_object_detected
),
authority_inputs AS (
  SELECT
    COALESCE(
      NULLIF(current_setting('m55.production.approved_required_apply_versions', true), ''),
      ''
    )::text AS approved_required_apply_versions_csv,
    COALESCE(
      NULLIF(current_setting('m55.production.approved_preflight_identity', true), ''),
      ''
    )::text AS approved_preflight_identity
),
apply_evidence AS (
  SELECT
    ai.approved_required_apply_versions_csv,
    ai.approved_preflight_identity,
    CASE
      WHEN ai.approved_required_apply_versions_csv = '' THEN ARRAY[]::text[]
      ELSE string_to_array(ai.approved_required_apply_versions_csv, ',')
    END AS approved_required_apply_versions,
    he.applied_versions,
    rt.present_count,
    (
      SELECT COALESCE(array_agg(v ORDER BY v), ARRAY[]::text[])
      FROM unnest(he.applied_versions) AS v
      WHERE v = ANY (
        CASE
          WHEN ai.approved_required_apply_versions_csv = '' THEN ARRAY[]::text[]
          ELSE string_to_array(ai.approved_required_apply_versions_csv, ',')
        END
      )
    ) AS newly_applied_in_authority_set,
    (
      SELECT COALESCE(array_agg(v ORDER BY v), ARRAY[]::text[])
      FROM unnest(he.applied_versions) AS v
      WHERE NOT (
        v = ANY (
          CASE
            WHEN ai.approved_required_apply_versions_csv = '' THEN ARRAY[]::text[]
            ELSE string_to_array(ai.approved_required_apply_versions_csv, ',')
          END
        )
      )
    ) AS previously_applied_versions,
    (
      ai.approved_required_apply_versions_csv = ''
      OR NOT EXISTS (
        SELECT 1
        FROM unnest(he.applied_versions) AS v
        WHERE v <> ALL (
          CASE
            WHEN ai.approved_required_apply_versions_csv = '' THEN ARRAY[]::text[]
            ELSE string_to_array(ai.approved_required_apply_versions_csv, ',')
          END
        )
        AND v <> ALL (p.expected_versions)
      )
    ) AS approved_set_respected,
    md5(
      COALESCE(array_to_string(he.applied_versions, ','), '')
      || ':'
      || rt.present_count::text
    ) AS current_schema_identity
  FROM authority_inputs ai
  CROSS JOIN history_eval he
  CROSS JOIN params p
  CROSS JOIN required_tables rt
),
summary AS (
  SELECT
    he.applied_versions,
    he.missing_versions,
    he.unexpected_versions,
    he.duplicate_versions,
    rt.present_count,
    rt.expected_count,
    fe.deletion_rpc_present,
    fe.deletion_rpc_security_definer,
    fe.deletion_rpc_signature_exact,
    ie.entitlements_canonical_unique,
    ie.dtr_visible_unique,
    pe.deletion_rpc_service_role_execute,
    pe.entitlements_rls_enabled,
    pu.purchase_fulfillment_table,
    pu.wallet_table,
    pu.ledger_table,
    pu.snapshot_table,
    sc.deletion_rpc_visible_in_catalog,
    sc.clerk_events_visible_in_catalog,
    ue.unexpected_object_detected,
    ae.approved_required_apply_versions,
    ae.newly_applied_in_authority_set,
    ae.previously_applied_versions,
    ae.approved_set_respected,
    ae.current_schema_identity,
    (
      cardinality(he.missing_versions) = 0
      AND cardinality(he.unexpected_versions) = 0
      AND NOT he.duplicate_versions
      AND he.applied_versions = p.expected_versions
    ) AS history_green,
    (
      rt.present_count = rt.expected_count
      AND fe.deletion_rpc_present
      AND fe.deletion_rpc_signature_exact
      AND ie.entitlements_canonical_unique
      AND ie.dtr_visible_unique
      AND ie.p7_dup_index_user_product_uq_absent
      AND ie.p7_dup_index_uq_entitlements_user_product_absent
    ) AS objects_green,
    (
      pe.deletion_rpc_service_role_execute
      AND pe.entitlements_rls_enabled
    ) AS privileges_green,
    (
      pu.purchase_fulfillment_table
      AND pu.wallet_table
      AND pu.ledger_table
      AND pu.snapshot_table
    ) AS purchase_contract_green,
    (
      fe.deletion_rpc_present
      AND fe.deletion_rpc_security_definer
      AND fe.deletion_rpc_signature_exact
      AND pe.deletion_rpc_service_role_execute
    ) AS deletion_contract_green,
    (
      sc.deletion_rpc_visible_in_catalog
      AND sc.clerk_events_visible_in_catalog
    ) AS schema_cache_ready
  FROM history_eval he
  CROSS JOIN params p
  CROSS JOIN required_tables rt
  CROSS JOIN function_eval fe
  CROSS JOIN index_eval ie
  CROSS JOIN privilege_eval pe
  CROSS JOIN purchase_eval pu
  CROSS JOIN schema_cache_eval sc
  CROSS JOIN unexpected_eval ue
  CROSS JOIN apply_evidence ae
),
classification AS (
  SELECT
    s.*,
    CASE
      WHEN NOT s.history_green THEN 'PRODUCTION_CHAIN_HOLD_HISTORY_DRIFT'
      WHEN NOT s.objects_green THEN 'PRODUCTION_CHAIN_HOLD_OBJECT_MISMATCH'
      WHEN NOT s.privileges_green THEN 'PRODUCTION_CHAIN_HOLD_PRIVILEGE_MISMATCH'
      WHEN NOT s.purchase_contract_green THEN 'PRODUCTION_CHAIN_HOLD_PURCHASE_CONTRACT'
      WHEN NOT s.deletion_contract_green THEN 'PRODUCTION_CHAIN_HOLD_DELETION_CONTRACT'
      WHEN NOT s.schema_cache_ready THEN 'PRODUCTION_CHAIN_HOLD_SCHEMA_CACHE'
      WHEN s.history_green
        AND s.objects_green
        AND s.privileges_green
        AND s.purchase_contract_green
        AND s.deletion_contract_green
        AND s.schema_cache_ready
        AND NOT s.unexpected_object_detected
        THEN 'PRODUCTION_CHAIN_GREEN'
      ELSE 'PRODUCTION_CHAIN_UNKNOWN'
    END AS production_chain_classification,
    ARRAY_REMOVE(ARRAY[
      CASE WHEN NOT s.history_green THEN 'history_drift' END,
      CASE WHEN NOT s.objects_green THEN 'object_mismatch' END,
      CASE WHEN NOT s.privileges_green THEN 'privilege_mismatch' END,
      CASE WHEN NOT s.purchase_contract_green THEN 'purchase_contract_mismatch' END,
      CASE WHEN NOT s.deletion_contract_green THEN 'deletion_contract_mismatch' END,
      CASE WHEN NOT s.schema_cache_ready THEN 'schema_cache_not_ready' END,
      CASE WHEN s.unexpected_object_detected THEN 'unexpected_object_detected' END
    ], NULL) AS failed_flags,
    ARRAY_REMOVE(ARRAY[
      CASE
        WHEN s.history_green
          AND s.objects_green
          AND s.privileges_green
          AND s.purchase_contract_green
          AND s.deletion_contract_green
          AND s.schema_cache_ready
          AND NOT s.unexpected_object_detected
          THEN NULL
        ELSE 'review_required'
      END
    ], NULL) AS unknown_flags
  FROM summary s
),
pair_program AS (
  SELECT
    'M55_PAIR_P5_PRODUCTION_MIGRATION_PROGRAM_v1'::text AS pair_program_id,
    ARRAY[
      '20261009000000',
      '20261010000000',
      '20261013110000',
      '20261030180000',
      '20261115175500'
    ]::text[] AS pair_versions,
    '20261008200000'::text AS excluded_preview_ledger,
    '20260713000000'::text AS external_predecessor
),
pair_counts AS MATERIALIZED (
  SELECT
    (SELECT count(*)::int FROM history_rows hr WHERE hr.version = pp.external_predecessor) AS pred_count,
    (SELECT count(*)::int FROM history_rows hr WHERE hr.version = pp.pair_versions[1]) AS c1,
    (SELECT count(*)::int FROM history_rows hr WHERE hr.version = pp.pair_versions[2]) AS c2,
    (SELECT count(*)::int FROM history_rows hr WHERE hr.version = pp.pair_versions[3]) AS c3,
    (SELECT count(*)::int FROM history_rows hr WHERE hr.version = pp.pair_versions[4]) AS c4,
    (SELECT count(*)::int FROM history_rows hr WHERE hr.version = pp.pair_versions[5]) AS c5,
    (SELECT count(*)::int FROM history_rows hr WHERE hr.version = pp.excluded_preview_ledger) AS ledger_count
  FROM pair_program pp
),
pair_objects AS MATERIALIZED (
  SELECT
    CASE
      WHEN to_regclass('public.compatibility_owned_report_identity_links') IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM pg_constraint con
          JOIN pg_class rel ON rel.oid = con.conrelid
          JOIN pg_namespace ns ON ns.oid = rel.relnamespace
          WHERE ns.nspname = 'public'
            AND rel.relname = 'compatibility_purchase_contexts'
            AND rel.relkind = 'r'
            AND con.contype = 'c'
            AND con.conname = 'compatibility_purchase_contexts_identity_pair_check'
            AND con.convalidated
            AND pg_get_constraintdef(con.oid, false) = 'CHECK ((((pair_identity_id IS NULL) AND (paid_context_id IS NULL)) OR ((pair_identity_id IS NOT NULL) AND (paid_context_id IS NOT NULL))))'
        )
        AND EXISTS (
          SELECT 1
          FROM pg_index i
          JOIN pg_class ic ON ic.oid = i.indexrelid
          JOIN pg_class tc ON tc.oid = i.indrelid
          JOIN pg_namespace ins ON ins.oid = ic.relnamespace
          JOIN pg_namespace tns ON tns.oid = tc.relnamespace
          WHERE ins.nspname = 'public' AND tns.nspname = 'public'
            AND ic.relname = 'compatibility_owned_report_identity_exact_ctx_idx'
            AND tc.relname = 'compatibility_owned_report_identity_links'
            AND i.indisunique
            AND pg_get_expr(i.indpred, i.indrelid, true) = 'paid_context_id IS NOT NULL'
            AND array_to_string(ARRAY(
              SELECT att.attname
              FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord)
              JOIN pg_attribute att ON att.attrelid = tc.oid AND att.attnum = k.attnum
              WHERE k.attnum > 0
              ORDER BY k.ord
            ), ',') = 'owner_user_id,pair_identity_id,paid_context_id'
        )
        AND EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_compatibility_snapshot_columns_immutable_v1()')
            AND p.prosecdef = false
            AND EXISTS (
              SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS cfg
              WHERE cfg = 'search_path=public, pg_temp'
            )
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND md5(p.prosrc) IN (
              '1be04ec855cf80bab54d25f87824cb9d',
              '6dabf35b3d06561b887a346b5a01dae8'
            )
        )
        AND EXISTS (
          SELECT 1 FROM pg_constraint con
          JOIN pg_class rel ON rel.oid = con.conrelid
          JOIN pg_namespace ns ON ns.oid = rel.relnamespace
          WHERE ns.nspname = 'public'
            AND rel.relname = 'compatibility_owned_reports'
            AND rel.relkind = 'r'
            AND con.contype = 'u'
            AND con.conname = 'compatibility_owned_reports_id_owner_unique'
            AND con.convalidated
            AND array_to_string(ARRAY(
              SELECT att.attname
              FROM unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord)
              JOIN pg_attribute att ON att.attrelid = rel.oid AND att.attnum = k.attnum
              ORDER BY k.ord
            ), ',') = 'id,owner_user_id'
        )
        AND EXISTS (
          SELECT 1
          FROM pg_trigger tg
          JOIN pg_class c ON c.oid = tg.tgrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
          JOIN pg_proc p ON p.oid = tg.tgfoid
          WHERE n.nspname = 'public'
            AND c.relname = 'compatibility_owned_report_identity_links'
            AND tg.tgname = 'compatibility_owned_report_identity_immutable'
            AND NOT tg.tgisinternal
            AND (tg.tgtype & 1) = 1
            AND (tg.tgtype & 2) = 2
            AND (tg.tgtype & 16) = 16
            AND (tg.tgtype & 4) = 0
            AND (tg.tgtype & 8) = 0
            AND (tg.tgtype & 32) = 0
            AND (tg.tgtype & 64) = 0
            AND p.oid = to_regprocedure('public.m55_compatibility_owned_report_identity_immutable_v1()')
            AND p.prosecdef = false
            AND EXISTS (
              SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg
              WHERE cfg = 'search_path=public, pg_temp'
            )
        )
        AND EXISTS (
          SELECT 1 FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public'
            AND c.relname = 'compatibility_owned_report_identity_links'
            AND c.relkind = 'r'
            AND c.relrowsecurity
        )
        AND (
          SELECT count(*)::int
          FROM pg_constraint con
          JOIN pg_class src ON src.oid = con.conrelid
          JOIN pg_namespace sns ON sns.oid = src.relnamespace
          JOIN pg_class tgt ON tgt.oid = con.confrelid
          JOIN pg_namespace tns ON tns.oid = tgt.relnamespace
          WHERE sns.nspname = 'public' AND tns.nspname = 'public'
            AND src.relname = 'compatibility_owned_report_identity_links'
            AND tgt.relname = 'compatibility_owned_reports'
            AND src.relkind = 'r' AND tgt.relkind = 'r'
            AND con.contype = 'f'
            AND con.conname = 'compatibility_owned_report_identity_links_report_owner_fk'
            AND con.confdeltype = 'c'
            AND con.confupdtype = 'a'
            AND con.confmatchtype = 's'
            AND con.convalidated
            AND NOT con.condeferrable
            AND NOT con.condeferred
            AND array_to_string(ARRAY(
              SELECT att.attname
              FROM unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord)
              JOIN pg_attribute att ON att.attrelid = src.oid AND att.attnum = k.attnum
              ORDER BY k.ord
            ), ',') = 'report_id,owner_user_id'
            AND array_to_string(ARRAY(
              SELECT att.attname
              FROM unnest(con.confkey) WITH ORDINALITY AS k(attnum, ord)
              JOIN pg_attribute att ON att.attrelid = tgt.oid AND att.attnum = k.attnum
              ORDER BY k.ord
            ), ',') = 'id,owner_user_id'
        ) = 1
        AND EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)')
            AND p.prosecdef
            AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
            AND (
              (pc.c4 >= 1 AND md5(p.prosrc) IN ('593f8f414c3c9a9fe5956563e35f9282'))
              OR (pc.c3 >= 1 AND pc.c4 = 0 AND md5(p.prosrc) IN ('18a4736e1db1625712aae5b056c7650c'))
              OR (pc.c1 >= 1 AND pc.c3 = 0 AND pc.c4 = 0 AND md5(p.prosrc) IN ('034a38e15248a40b801075444a5cc462'))
            )
        )
      THEN 'EXACT'
      WHEN to_regclass('public.compatibility_owned_report_identity_links') IS NULL
        AND to_regprocedure('public.m55_compatibility_owned_report_identity_immutable_v1()') IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM pg_constraint con
          JOIN pg_class rel ON rel.oid = con.conrelid
          JOIN pg_namespace ns ON ns.oid = rel.relnamespace
          WHERE ns.nspname = 'public' AND rel.relname = 'compatibility_purchase_contexts'
            AND con.conname = 'compatibility_purchase_contexts_identity_pair_check'
        )
        AND NOT EXISTS (
          SELECT 1 FROM pg_constraint con
          JOIN pg_class rel ON rel.oid = con.conrelid
          JOIN pg_namespace ns ON ns.oid = rel.relnamespace
          WHERE ns.nspname = 'public' AND rel.relname = 'compatibility_owned_reports'
            AND con.conname = 'compatibility_owned_reports_id_owner_unique'
        )
        AND NOT EXISTS (
          SELECT 1 FROM pg_trigger tg
          JOIN pg_class c ON c.oid = tg.tgrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public'
            AND c.relname = 'compatibility_owned_report_identity_links'
            AND tg.tgname = 'compatibility_owned_report_identity_immutable'
        )
        AND NOT EXISTS (
          SELECT 1 FROM pg_constraint con
          JOIN pg_class src ON src.oid = con.conrelid
          JOIN pg_namespace sns ON sns.oid = src.relnamespace
          WHERE sns.nspname = 'public'
            AND src.relname = 'compatibility_owned_report_identity_links'
            AND con.conname = 'compatibility_owned_report_identity_links_report_owner_fk'
        )
        AND pc.pred_count = 0
        AND to_regprocedure('public.m55_compatibility_snapshot_columns_immutable_v1()') IS NULL
        AND to_regclass('public.compatibility_purchase_contexts') IS NULL
        AND to_regclass('public.compatibility_owned_reports') IS NULL
      THEN 'ABSENT'
      WHEN to_regclass('public.compatibility_owned_report_identity_links') IS NULL
        AND pc.pred_count = 1
        AND to_regprocedure('public.m55_compatibility_owned_report_identity_immutable_v1()') IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM pg_constraint con
          JOIN pg_class rel ON rel.oid = con.conrelid
          JOIN pg_namespace ns ON ns.oid = rel.relnamespace
          WHERE ns.nspname = 'public' AND rel.relname = 'compatibility_purchase_contexts'
            AND con.conname = 'compatibility_purchase_contexts_identity_pair_check'
        )
        AND NOT EXISTS (
          SELECT 1 FROM pg_constraint con
          JOIN pg_class rel ON rel.oid = con.conrelid
          JOIN pg_namespace ns ON ns.oid = rel.relnamespace
          WHERE ns.nspname = 'public' AND rel.relname = 'compatibility_owned_reports'
            AND con.conname = 'compatibility_owned_reports_id_owner_unique'
        )
        AND NOT EXISTS (
          SELECT 1 FROM pg_trigger tg
          JOIN pg_class c ON c.oid = tg.tgrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public'
            AND c.relname = 'compatibility_owned_report_identity_links'
            AND tg.tgname = 'compatibility_owned_report_identity_immutable'
        )
        AND NOT EXISTS (
          SELECT 1 FROM pg_constraint con
          JOIN pg_class src ON src.oid = con.conrelid
          JOIN pg_namespace sns ON sns.oid = src.relnamespace
          WHERE sns.nspname = 'public'
            AND src.relname = 'compatibility_owned_report_identity_links'
            AND con.conname = 'compatibility_owned_report_identity_links_report_owner_fk'
        )
        AND to_regclass('public.compatibility_purchase_contexts') IS NOT NULL
        AND to_regclass('public.compatibility_owned_reports') IS NOT NULL
        AND NOT EXISTS (
          SELECT 1
          FROM pg_attribute att
          JOIN pg_class c ON c.oid = att.attrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public'
            AND c.relname = 'compatibility_purchase_contexts'
            AND c.relkind = 'r'
            AND att.attname = 'pair_identity_id'
            AND att.attnum > 0
            AND NOT att.attisdropped
        )
        AND NOT EXISTS (
          SELECT 1
          FROM pg_attribute att
          JOIN pg_class c ON c.oid = att.attrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public'
            AND c.relname = 'compatibility_purchase_contexts'
            AND c.relkind = 'r'
            AND att.attname = 'paid_context_id'
            AND att.attnum > 0
            AND NOT att.attisdropped
        )
        AND EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_compatibility_snapshot_columns_immutable_v1()')
            AND p.prosecdef = false
            AND EXISTS (
              SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS cfg
              WHERE cfg = 'search_path=public, pg_temp'
            )
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND md5(p.prosrc) IN (
              '2aaa136ff4548bb5ebbff264807defe3',
              'e6daad0651a0122a78dc8e27b7989bb5'
            )
        )
        AND EXISTS (
          SELECT 1
          FROM pg_trigger tg
          JOIN pg_class c ON c.oid = tg.tgrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
          JOIN pg_proc p ON p.oid = tg.tgfoid
          WHERE n.nspname = 'public'
            AND c.relname = 'compatibility_purchase_contexts'
            AND c.relkind = 'r'
            AND tg.tgname = 'compatibility_purchase_context_snapshot_immutable'
            AND NOT tg.tgisinternal
            AND tg.tgenabled = 'O'
            AND (tg.tgtype & 1) = 1
            AND (tg.tgtype & 2) = 2
            AND (tg.tgtype & 16) = 16
            AND (tg.tgtype & 4) = 0
            AND (tg.tgtype & 8) = 0
            AND p.oid = to_regprocedure('public.m55_compatibility_snapshot_columns_immutable_v1()')
        )
        AND EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_compatibility_owned_report_immutable_v1()')
            AND p.prosecdef = false
            AND EXISTS (
              SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS cfg
              WHERE cfg = 'search_path=public, pg_temp'
            )
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND md5(p.prosrc) IN (
              'a73dac7290526372651988f4062e3815',
              '4d392e3bdf839b043b3df5dcafa1f4e3'
            )
        )
        AND EXISTS (
          SELECT 1
          FROM pg_trigger tg
          JOIN pg_class c ON c.oid = tg.tgrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
          JOIN pg_proc p ON p.oid = tg.tgfoid
          WHERE n.nspname = 'public'
            AND c.relname = 'compatibility_owned_reports'
            AND c.relkind = 'r'
            AND tg.tgname = 'compatibility_owned_report_immutable'
            AND NOT tg.tgisinternal
            AND tg.tgenabled = 'O'
            AND (tg.tgtype & 1) = 1
            AND (tg.tgtype & 2) = 2
            AND (tg.tgtype & 16) = 16
            AND (tg.tgtype & 4) = 0
            AND (tg.tgtype & 8) = 0
            AND p.oid = to_regprocedure('public.m55_compatibility_owned_report_immutable_v1()')
        )
        AND EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)')
            AND p.prosecdef
            AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
            AND md5(p.prosrc) IN (
              '41a15c9bf1fb6ec59fbf1f6cefd61f2e',
              '1e90a0b5421afd2e3026ddb9463490a7'
            )
        )
        AND NOT EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)')
            AND md5(p.prosrc) IN ('034a38e15248a40b801075444a5cc462')
        )
      THEN 'ABSENT'
      ELSE 'PARTIAL'
    END AS o1,
    CASE
      WHEN EXISTS (
          SELECT 1
          FROM pg_index i
          JOIN pg_class ic ON ic.oid = i.indexrelid
          JOIN pg_class tc ON tc.oid = i.indrelid
          JOIN pg_namespace ins ON ins.oid = ic.relnamespace
          JOIN pg_namespace tns ON tns.oid = tc.relnamespace
          WHERE ins.nspname = 'public' AND tns.nspname = 'public'
            AND ic.relname = 'compatibility_purchase_contexts_pending_tuple_uidx'
            AND tc.relname = 'compatibility_purchase_contexts'
            AND i.indisunique
            AND pg_get_expr(i.indpred, i.indrelid, true) = 'status = ''pending''::text AND pair_identity_id IS NOT NULL AND paid_context_id IS NOT NULL'
            AND array_to_string(ARRAY(
              SELECT att.attname
              FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord)
              JOIN pg_attribute att ON att.attrelid = tc.oid AND att.attnum = k.attnum
              WHERE k.attnum > 0
              ORDER BY k.ord
            ), ',') = 'owner_user_id,pair_identity_id,paid_context_id'
        )
        AND EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_reserve_compatibility_checkout_v1(uuid, text, uuid, uuid, jsonb, text)')
            AND p.prosecdef
            AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        )
        AND EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_acquire_compatibility_checkout_create_slot_v1(uuid, text, uuid)')
            AND p.prosecdef
            AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        )
        AND EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_cas_attach_compatibility_checkout_session_v1(uuid, text, text, timestamptz, uuid)')
            AND p.prosecdef
            AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        )
        AND EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_cas_release_compatibility_checkout_expired_v1(uuid, text, text, text, text)')
            AND p.prosecdef
            AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        )
        AND EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_classify_pending_checkout_context_v1(public.compatibility_purchase_contexts)')
            AND p.prosecdef = false
            AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        )
      THEN 'EXACT'
      WHEN to_regclass('public.compatibility_purchase_contexts_pending_tuple_uidx') IS NULL
        AND to_regprocedure('public.m55_reserve_compatibility_checkout_v1(uuid, text, uuid, uuid, jsonb, text)') IS NULL
        AND to_regprocedure('public.m55_acquire_compatibility_checkout_create_slot_v1(uuid, text, uuid)') IS NULL
        AND to_regprocedure('public.m55_cas_attach_compatibility_checkout_session_v1(uuid, text, text, timestamptz, uuid)') IS NULL
        AND to_regprocedure('public.m55_cas_release_compatibility_checkout_expired_v1(uuid, text, text, text, text)') IS NULL
        AND to_regprocedure('public.m55_classify_pending_checkout_context_v1(public.compatibility_purchase_contexts)') IS NULL
      THEN 'ABSENT'
      ELSE 'PARTIAL'
    END AS o2,
    CASE
      WHEN EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)')
            AND p.prosecdef
            AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
            AND md5(p.prosrc) IN (
              '18a4736e1db1625712aae5b056c7650c',
              '593f8f414c3c9a9fe5956563e35f9282'
            )
        )
      THEN 'EXACT'
      WHEN EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)')
            AND p.prosecdef
            AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
            AND md5(p.prosrc) IN (
              '41a15c9bf1fb6ec59fbf1f6cefd61f2e',
              '1e90a0b5421afd2e3026ddb9463490a7',
              '034a38e15248a40b801075444a5cc462'
            )
        )
      THEN 'ABSENT'
      ELSE 'PARTIAL'
    END AS o3,
    CASE
      WHEN to_regclass('public.compatibility_consult_threads') IS NOT NULL
        AND to_regclass('public.compatibility_consult_messages') IS NOT NULL
        AND to_regclass('public.compatibility_consult_send_commits') IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public' AND c.relname = 'compatibility_consult_threads'
            AND c.relkind = 'r' AND c.relrowsecurity AND c.relforcerowsecurity
        )
        AND EXISTS (
          SELECT 1 FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public' AND c.relname = 'compatibility_consult_messages'
            AND c.relkind = 'r' AND c.relrowsecurity AND c.relforcerowsecurity
        )
        AND EXISTS (
          SELECT 1 FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public' AND c.relname = 'compatibility_consult_send_commits'
            AND c.relkind = 'r' AND c.relrowsecurity AND c.relforcerowsecurity
        )
        AND EXISTS (
          SELECT 1 FROM pg_attribute att
          JOIN pg_class c ON c.oid = att.attrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public' AND c.relname = 'compatibility_consult_threads'
            AND att.attname = 'owned_report_id' AND NOT att.attisdropped
        )
        AND EXISTS (
          SELECT 1 FROM pg_attribute att
          JOIN pg_class c ON c.oid = att.attrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public' AND c.relname = 'compatibility_consult_send_commits'
            AND att.attname = 'thread_id' AND NOT att.attisdropped
        )
        AND EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_compatibility_consult_send_reserve_v1(text, uuid, uuid, text, text)')
            AND p.prosecdef
            AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        )
        AND EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_compatibility_consult_send_release_v1(text, uuid, text, uuid)')
            AND p.prosecdef
            AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        )
        AND EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_compatibility_consult_reply_commit(text, uuid, uuid, text, text, text, uuid, timestamptz)')
            AND p.prosecdef
            AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        )
        AND EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_ensure_compatibility_included_reply_thread_v1(uuid, text)')
            AND p.prosecdef
            AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        )
        AND EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_backfill_compatibility_included_reply_threads_v1()')
            AND p.prosecdef
            AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        )
        AND (
          SELECT count(*)::int
          FROM pg_constraint con
          JOIN pg_class src ON src.oid = con.conrelid
          JOIN pg_namespace sns ON sns.oid = src.relnamespace
          JOIN pg_class tgt ON tgt.oid = con.confrelid
          JOIN pg_namespace tns ON tns.oid = tgt.relnamespace
          WHERE sns.nspname = 'public' AND tns.nspname = 'public'
            AND src.relname = 'compatibility_consult_messages'
            AND tgt.relname = 'compatibility_consult_threads'
            AND src.relkind = 'r' AND tgt.relkind = 'r'
            AND con.contype = 'f'
            AND con.confdeltype = 'c'
            AND con.confupdtype = 'a'
            AND con.confmatchtype = 's'
            AND con.convalidated
            AND NOT con.condeferrable
            AND NOT con.condeferred
            AND array_to_string(ARRAY(
              SELECT att.attname FROM unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord)
              JOIN pg_attribute att ON att.attrelid = src.oid AND att.attnum = k.attnum
              ORDER BY k.ord
            ), ',') = 'thread_id'
            AND array_to_string(ARRAY(
              SELECT att.attname FROM unnest(con.confkey) WITH ORDINALITY AS k(attnum, ord)
              JOIN pg_attribute att ON att.attrelid = tgt.oid AND att.attnum = k.attnum
              ORDER BY k.ord
            ), ',') = 'id'
        ) = 1
        AND (
          SELECT count(*)::int
          FROM pg_constraint con
          JOIN pg_class src ON src.oid = con.conrelid
          JOIN pg_namespace sns ON sns.oid = src.relnamespace
          JOIN pg_class tgt ON tgt.oid = con.confrelid
          JOIN pg_namespace tns ON tns.oid = tgt.relnamespace
          WHERE sns.nspname = 'public' AND tns.nspname = 'public'
            AND src.relname = 'compatibility_consult_threads'
            AND tgt.relname = 'compatibility_owned_reports'
            AND src.relkind = 'r' AND tgt.relkind = 'r'
            AND con.contype = 'f'
            AND con.conname = 'compatibility_consult_threads_report_owner_fk'
            AND con.confdeltype = 'c'
            AND con.confupdtype = 'a'
            AND con.confmatchtype = 's'
            AND con.convalidated
            AND NOT con.condeferrable
            AND NOT con.condeferred
            AND array_to_string(ARRAY(
              SELECT att.attname FROM unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord)
              JOIN pg_attribute att ON att.attrelid = src.oid AND att.attnum = k.attnum
              ORDER BY k.ord
            ), ',') = 'owned_report_id,owner_user_id'
            AND array_to_string(ARRAY(
              SELECT att.attname FROM unnest(con.confkey) WITH ORDINALITY AS k(attnum, ord)
              JOIN pg_attribute att ON att.attrelid = tgt.oid AND att.attnum = k.attnum
              ORDER BY k.ord
            ), ',') = 'id,owner_user_id'
        ) = 1
        AND (
          SELECT count(*)::int
          FROM pg_constraint con
          JOIN pg_class src ON src.oid = con.conrelid
          JOIN pg_namespace sns ON sns.oid = src.relnamespace
          WHERE sns.nspname = 'public'
            AND src.relname = 'compatibility_consult_send_commits'
            AND src.relkind = 'r'
            AND con.contype = 'f'
            AND con.confrelid = (
              SELECT c.oid FROM pg_class c
              JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE n.nspname = 'public' AND c.relname = 'compatibility_consult_threads' AND c.relkind = 'r'
            )
        ) = 1
      THEN 'EXACT'
      WHEN to_regclass('public.compatibility_consult_threads') IS NULL
        AND to_regclass('public.compatibility_consult_messages') IS NULL
        AND to_regclass('public.compatibility_consult_send_commits') IS NULL
        AND to_regprocedure('public.m55_compatibility_consult_send_reserve_v1(text, uuid, uuid, text, text)') IS NULL
        AND to_regprocedure('public.m55_compatibility_consult_send_release_v1(text, uuid, text, uuid)') IS NULL
        AND to_regprocedure('public.m55_compatibility_consult_reply_commit(text, uuid, uuid, text, text, text, uuid, timestamptz)') IS NULL
        AND to_regprocedure('public.m55_ensure_compatibility_included_reply_thread_v1(uuid, text)') IS NULL
        AND to_regprocedure('public.m55_backfill_compatibility_included_reply_threads_v1()') IS NULL
      THEN 'ABSENT'
      ELSE 'PARTIAL'
    END AS o4,
    CASE
      WHEN (
          SELECT count(*)::int
          FROM pg_constraint con
          JOIN pg_class src ON src.oid = con.conrelid
          JOIN pg_namespace sns ON sns.oid = src.relnamespace
          WHERE sns.nspname = 'public'
            AND src.relname = 'compatibility_consult_send_commits'
            AND src.relkind = 'r'
            AND con.contype = 'f'
            AND con.confrelid = (
              SELECT c.oid FROM pg_class c
              JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE n.nspname = 'public' AND c.relname = 'compatibility_consult_threads' AND c.relkind = 'r'
            )
            AND con.confdeltype = 'c'
            AND con.confupdtype = 'a'
            AND con.confmatchtype = 's'
            AND con.convalidated
            AND NOT con.condeferrable
            AND NOT con.condeferred
            AND con.conkey = ARRAY[
              (
                SELECT att.attnum FROM pg_attribute att
                WHERE att.attrelid = src.oid AND att.attname = 'thread_id' AND NOT att.attisdropped
              )
            ]::smallint[]
            AND con.confkey = ARRAY[
              (
                SELECT att.attnum FROM pg_attribute att
                WHERE att.attrelid = con.confrelid AND att.attname = 'id' AND NOT att.attisdropped
              )
            ]::smallint[]
        ) = 1
        AND (
          SELECT count(*)::int
          FROM pg_constraint con
          JOIN pg_class src ON src.oid = con.conrelid
          JOIN pg_namespace sns ON sns.oid = src.relnamespace
          WHERE sns.nspname = 'public'
            AND src.relname = 'compatibility_consult_send_commits'
            AND src.relkind = 'r'
            AND con.contype = 'f'
            AND con.confrelid = (
              SELECT c.oid FROM pg_class c
              JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE n.nspname = 'public' AND c.relname = 'compatibility_consult_threads' AND c.relkind = 'r'
            )
        ) = 1
      THEN 'EXACT'
      WHEN (
          SELECT count(*)::int
          FROM pg_constraint con
          JOIN pg_class src ON src.oid = con.conrelid
          JOIN pg_namespace sns ON sns.oid = src.relnamespace
          WHERE sns.nspname = 'public'
            AND src.relname = 'compatibility_consult_send_commits'
            AND src.relkind = 'r'
            AND con.contype = 'f'
            AND con.confrelid = (
              SELECT c.oid FROM pg_class c
              JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE n.nspname = 'public' AND c.relname = 'compatibility_consult_threads' AND c.relkind = 'r'
            )
            AND con.confdeltype = 'c'
        ) = 0
        AND (
          SELECT count(*)::int
          FROM pg_constraint con
          JOIN pg_class src ON src.oid = con.conrelid
          JOIN pg_namespace sns ON sns.oid = src.relnamespace
          WHERE sns.nspname = 'public'
            AND src.relname = 'compatibility_consult_send_commits'
            AND src.relkind = 'r'
            AND con.contype = 'f'
            AND con.confrelid = (
              SELECT c.oid FROM pg_class c
              JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE n.nspname = 'public' AND c.relname = 'compatibility_consult_threads' AND c.relkind = 'r'
            )
        ) <= 1
      THEN 'ABSENT'
      ELSE 'PARTIAL'
    END AS o5
  FROM pair_counts pc
),
pair_s1 AS (
  SELECT
    c.*,
    o.o1, o.o2, o.o3, o.o4, o.o5,
    CASE
      WHEN c.c1 > 1 THEN 'HISTORY_SCHEMA_CONFLICT'
      WHEN c.c1 = 1 AND o.o1 = 'EXACT' THEN 'APPLIED_EXACT'
      WHEN c.c1 = 1 AND o.o1 = 'UNKNOWN' THEN 'UNKNOWN'
      WHEN c.c1 = 1 THEN 'HISTORY_SCHEMA_CONFLICT'
      WHEN c.c1 = 0 AND o.o1 IN ('EXACT', 'PARTIAL') THEN 'OBJECT_STATE_PARTIAL'
      WHEN c.c1 = 0 AND o.o1 = 'UNKNOWN' THEN 'UNKNOWN'
      WHEN c.c1 = 0 AND o.o1 = 'ABSENT' AND c.pred_count = 1 THEN 'REQUIRED_APPLY'
      WHEN c.pred_count IS DISTINCT FROM 1 THEN 'BLOCKED_BY_PREDECESSOR'
      ELSE 'UNKNOWN'
    END AS s1
  FROM pair_counts c
  CROSS JOIN pair_objects o
),
pair_s2 AS (
  SELECT s.*,
    CASE
      WHEN s.c2 > 1 THEN 'HISTORY_SCHEMA_CONFLICT'
      WHEN s.c2 > 0 AND s.c1 = 0 THEN 'HISTORY_SCHEMA_CONFLICT'
      WHEN s.c2 = 1 AND s.o2 = 'EXACT' THEN 'APPLIED_EXACT'
      WHEN s.c2 = 1 AND s.o2 = 'UNKNOWN' THEN 'UNKNOWN'
      WHEN s.c2 = 1 THEN 'HISTORY_SCHEMA_CONFLICT'
      WHEN s.c2 = 0 AND s.o2 IN ('EXACT', 'PARTIAL') THEN 'OBJECT_STATE_PARTIAL'
      WHEN s.c2 = 0 AND s.o2 = 'UNKNOWN' THEN 'UNKNOWN'
      WHEN s.c2 = 0 AND s.o2 = 'ABSENT' AND s.s1 IN ('APPLIED_EXACT', 'REQUIRED_APPLY') THEN 'REQUIRED_APPLY'
      WHEN s.s1 NOT IN ('APPLIED_EXACT', 'REQUIRED_APPLY') THEN 'BLOCKED_BY_PREDECESSOR'
      ELSE 'UNKNOWN'
    END AS s2
  FROM pair_s1 s
),
pair_s3 AS (
  SELECT s.*,
    CASE
      WHEN s.c3 > 1 THEN 'HISTORY_SCHEMA_CONFLICT'
      WHEN s.c3 > 0 AND (s.c1 = 0 OR s.c2 = 0) THEN 'HISTORY_SCHEMA_CONFLICT'
      WHEN s.c3 = 1 AND s.o3 = 'EXACT' THEN 'APPLIED_EXACT'
      WHEN s.c3 = 1 AND s.o3 = 'UNKNOWN' THEN 'UNKNOWN'
      WHEN s.c3 = 1 THEN 'HISTORY_SCHEMA_CONFLICT'
      WHEN s.c3 = 0 AND s.o3 IN ('EXACT', 'PARTIAL') THEN 'OBJECT_STATE_PARTIAL'
      WHEN s.c3 = 0 AND s.o3 = 'UNKNOWN' THEN 'UNKNOWN'
      WHEN s.c3 = 0 AND s.o3 = 'ABSENT' AND s.s2 IN ('APPLIED_EXACT', 'REQUIRED_APPLY') THEN 'REQUIRED_APPLY'
      WHEN s.s2 NOT IN ('APPLIED_EXACT', 'REQUIRED_APPLY') THEN 'BLOCKED_BY_PREDECESSOR'
      ELSE 'UNKNOWN'
    END AS s3
  FROM pair_s2 s
),
pair_s4 AS (
  SELECT s.*,
    CASE
      WHEN s.c4 > 1 THEN 'HISTORY_SCHEMA_CONFLICT'
      WHEN s.c4 > 0 AND (s.c1 = 0 OR s.c2 = 0 OR s.c3 = 0) THEN 'HISTORY_SCHEMA_CONFLICT'
      WHEN s.c4 = 1 AND s.o4 = 'EXACT' THEN 'APPLIED_EXACT'
      WHEN s.c4 = 1 AND s.o4 = 'UNKNOWN' THEN 'UNKNOWN'
      WHEN s.c4 = 1 THEN 'HISTORY_SCHEMA_CONFLICT'
      WHEN s.c4 = 0 AND s.o4 IN ('EXACT', 'PARTIAL') THEN 'OBJECT_STATE_PARTIAL'
      WHEN s.c4 = 0 AND s.o4 = 'UNKNOWN' THEN 'UNKNOWN'
      WHEN s.c4 = 0 AND s.o4 = 'ABSENT' AND s.s3 IN ('APPLIED_EXACT', 'REQUIRED_APPLY') THEN 'REQUIRED_APPLY'
      WHEN s.s3 NOT IN ('APPLIED_EXACT', 'REQUIRED_APPLY') THEN 'BLOCKED_BY_PREDECESSOR'
      ELSE 'UNKNOWN'
    END AS s4
  FROM pair_s3 s
),
pair_s5 AS (
  SELECT s.*,
    CASE
      WHEN s.c5 > 1 THEN 'HISTORY_SCHEMA_CONFLICT'
      WHEN s.c5 > 0 AND (s.c1 = 0 OR s.c2 = 0 OR s.c3 = 0 OR s.c4 = 0) THEN 'HISTORY_SCHEMA_CONFLICT'
      WHEN s.c5 = 1 AND s.o5 = 'EXACT' THEN 'APPLIED_EXACT'
      WHEN s.c5 = 1 AND s.o5 = 'UNKNOWN' THEN 'UNKNOWN'
      WHEN s.c5 = 1 THEN 'HISTORY_SCHEMA_CONFLICT'
      WHEN s.c5 = 0 AND s.o5 IN ('EXACT', 'PARTIAL') THEN 'OBJECT_STATE_PARTIAL'
      WHEN s.c5 = 0 AND s.o5 = 'UNKNOWN' THEN 'UNKNOWN'
      WHEN s.c5 = 0 AND s.o5 = 'ABSENT' AND s.s4 IN ('APPLIED_EXACT', 'REQUIRED_APPLY') THEN 'REQUIRED_APPLY'
      WHEN s.s4 NOT IN ('APPLIED_EXACT', 'REQUIRED_APPLY') THEN 'BLOCKED_BY_PREDECESSOR'
      ELSE 'UNKNOWN'
    END AS s5
  FROM pair_s4 s
),
pair_resolved AS (
  SELECT
    pp.pair_program_id,
    pp.pair_versions,
    pp.excluded_preview_ledger,
    s.s1, s.s2, s.s3, s.s4, s.s5,
    ARRAY[s.s1, s.s2, s.s3, s.s4, s.s5]::text[] AS pair_statuses,
    (
      s.s1 = 'APPLIED_EXACT' AND s.s2 = 'APPLIED_EXACT' AND s.s3 = 'APPLIED_EXACT'
      AND s.s4 = 'APPLIED_EXACT' AND s.s5 = 'APPLIED_EXACT'
      AND s.ledger_count = 0
      AND s.pred_count = 1
    ) AS pair_history_object_contract_green,
    false AS pair_release_safe,
    false AS pair_purchase_wave_allowed,
    'UNKNOWN'::text AS pair_old_app_new_schema,
    'UNKNOWN'::text AS pair_new_app_old_schema,
    'HOLD_COMPATIBILITY_UNPROVEN'::text AS pair_compatibility_classification,
    'MIGRATE_THEN_DEPLOY'::text AS pair_provisional_rollout_order,
    'CANDIDATE_UNPROVEN'::text AS pair_static_old_app_new_schema,
    NOT (
      s.s1 = 'APPLIED_EXACT' AND s.s2 = 'APPLIED_EXACT' AND s.s3 = 'APPLIED_EXACT'
      AND s.s4 = 'APPLIED_EXACT' AND s.s5 = 'APPLIED_EXACT'
      AND s.ledger_count = 0
      AND s.pred_count = 1
    ) AS pair_static_new_app_old_schema_incompatible,
    'UNWIRED'::text AS pair_runtime_catalog_binding,
    'HOLD_RUNTIME_CATALOG_UNBOUND'::text AS pair_production_authorization,
    md5(
      'M55_PAIR_P5_PRODUCTION_MIGRATION_PROGRAM_v1'
      || '|' || 'm55-soul-core'
      || '|' || s.pred_count::text
      || '|' || s.ledger_count::text
      || '|' || COALESCE((SELECT string_agg(hr.version, ',' ORDER BY hr.version) FROM history_rows hr), '')
      || '|' || COALESCE((
        SELECT md5(p.prosrc)
        FROM pg_proc p
        WHERE p.oid = to_regprocedure('public.m55_fulfill_compatibility_report_v1(uuid, text, text)')
      ), 'MISSING')
      || '|' || s.o1 || '|' || s.o2 || '|' || s.o3 || '|' || s.o4 || '|' || s.o5
      || '|' || CASE WHEN to_regclass('public.compatibility_consult_threads') IS NOT NULL THEN 'true' ELSE 'false' END
      || '|' || CASE WHEN to_regclass('public.compatibility_consult_messages') IS NOT NULL THEN 'true' ELSE 'false' END
      || '|' || CASE WHEN to_regclass('public.compatibility_consult_send_commits') IS NOT NULL THEN 'true' ELSE 'false' END
      || '|' || (
        SELECT count(*)::text
        FROM pg_constraint con
        JOIN pg_class src ON src.oid = con.conrelid
        JOIN pg_namespace sns ON sns.oid = src.relnamespace
        WHERE sns.nspname = 'public'
          AND src.relname = 'compatibility_consult_send_commits'
          AND src.relkind = 'r'
          AND con.contype = 'f'
          AND con.confrelid = (
            SELECT c.oid FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND c.relname = 'compatibility_consult_threads' AND c.relkind = 'r'
          )
          AND con.confdeltype = 'c'
          AND con.confupdtype = 'a'
          AND con.confmatchtype = 's'
          AND con.convalidated
          AND NOT con.condeferrable
          AND NOT con.condeferred
          AND con.conkey = ARRAY[
            (
              SELECT att.attnum FROM pg_attribute att
              WHERE att.attrelid = src.oid AND att.attname = 'thread_id' AND NOT att.attisdropped
            )
          ]::smallint[]
          AND con.confkey = ARRAY[
            (
              SELECT att.attnum FROM pg_attribute att
              WHERE att.attrelid = con.confrelid AND att.attname = 'id' AND NOT att.attisdropped
            )
          ]::smallint[]
      )
      || '|' || CASE
        WHEN EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_compatibility_consult_send_reserve_v1(text, uuid, uuid, text, text)')
            AND p.prosecdef
            AND EXISTS (SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg WHERE cfg = 'search_path=public, pg_temp')
            AND has_function_privilege('service_role', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        ) THEN 'true'
        ELSE 'false'
      END
      || '|' || (
        SELECT count(*)::text
        FROM pg_constraint con
        JOIN pg_class src ON src.oid = con.conrelid
        JOIN pg_namespace sns ON sns.oid = src.relnamespace
        WHERE sns.nspname = 'public'
          AND src.relname = 'compatibility_consult_send_commits'
          AND src.relkind = 'r'
          AND con.contype = 'f'
          AND con.confrelid = (
            SELECT c.oid FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND c.relname = 'compatibility_consult_threads' AND c.relkind = 'r'
          )
      )
      || '|' || CASE
        WHEN EXISTS (
          SELECT 1 FROM pg_constraint con
          JOIN pg_class rel ON rel.oid = con.conrelid
          JOIN pg_namespace ns ON ns.oid = rel.relnamespace
          WHERE ns.nspname = 'public'
            AND rel.relname = 'compatibility_owned_reports'
            AND con.contype = 'u'
            AND con.conname = 'compatibility_owned_reports_id_owner_unique'
            AND con.convalidated
        ) THEN 'true' ELSE 'false'
      END
      || '|' || CASE
        WHEN EXISTS (
          SELECT 1 FROM pg_trigger tg
          JOIN pg_class c ON c.oid = tg.tgrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public'
            AND c.relname = 'compatibility_owned_report_identity_links'
            AND tg.tgname = 'compatibility_owned_report_identity_immutable'
            AND NOT tg.tgisinternal
            AND (tg.tgtype & 16) = 16
        ) THEN 'true' ELSE 'false'
      END
      || '|' || CASE
        WHEN to_regprocedure('public.m55_acquire_compatibility_checkout_create_slot_v1(uuid, text, uuid)') IS NOT NULL
          AND to_regprocedure('public.m55_cas_attach_compatibility_checkout_session_v1(uuid, text, text, timestamptz, uuid)') IS NOT NULL
          AND to_regprocedure('public.m55_cas_release_compatibility_checkout_expired_v1(uuid, text, text, text, text)') IS NOT NULL
        THEN 'true' ELSE 'false'
      END
      || '|' || CASE
        WHEN (
          SELECT count(*)::int
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public'
            AND c.relname IN (
              'compatibility_consult_threads',
              'compatibility_consult_messages',
              'compatibility_consult_send_commits'
            )
            AND c.relkind = 'r'
            AND c.relrowsecurity
            AND c.relforcerowsecurity
        ) = 3 THEN 'true' ELSE 'false'
      END
      || '|' || CASE
        WHEN to_regprocedure('public.m55_compatibility_consult_send_release_v1(text, uuid, text, uuid)') IS NOT NULL
          AND to_regprocedure('public.m55_compatibility_consult_reply_commit(text, uuid, uuid, text, text, text, uuid, timestamptz)') IS NOT NULL
        THEN 'true' ELSE 'false'
      END
      || '|' || CASE
        WHEN EXISTS (
          SELECT 1 FROM pg_constraint con
          JOIN pg_class src ON src.oid = con.conrelid
          JOIN pg_namespace sns ON sns.oid = src.relnamespace
          WHERE sns.nspname = 'public'
            AND src.relname = 'compatibility_owned_report_identity_links'
            AND con.conname = 'compatibility_owned_report_identity_links_report_owner_fk'
            AND con.confdeltype = 'c'
        ) THEN 'true' ELSE 'false'
      END
      || '|' || CASE
        WHEN EXISTS (
          SELECT 1 FROM pg_proc p
          WHERE p.oid = to_regprocedure('public.m55_classify_pending_checkout_context_v1(public.compatibility_purchase_contexts)')
            AND p.prosecdef = false
        ) THEN 'true' ELSE 'false'
      END
      || '|' || CASE
        WHEN to_regprocedure('public.m55_ensure_compatibility_included_reply_thread_v1(uuid, text)') IS NOT NULL
        THEN 'true' ELSE 'false'
      END
      || '|' || CASE
        WHEN to_regprocedure('public.m55_backfill_compatibility_included_reply_threads_v1()') IS NOT NULL
        THEN 'true' ELSE 'false'
      END
      || '|' || CASE
        WHEN EXISTS (
          SELECT 1 FROM pg_constraint con
          JOIN pg_class src ON src.oid = con.conrelid
          JOIN pg_namespace sns ON sns.oid = src.relnamespace
          JOIN pg_class tgt ON tgt.oid = con.confrelid
          JOIN pg_namespace tns ON tns.oid = tgt.relnamespace
          WHERE sns.nspname = 'public' AND tns.nspname = 'public'
            AND src.relname = 'compatibility_consult_messages'
            AND tgt.relname = 'compatibility_consult_threads'
            AND con.contype = 'f'
            AND con.confdeltype = 'c'
        ) THEN 'true' ELSE 'false'
      END
      || '|' || CASE
        WHEN EXISTS (
          SELECT 1 FROM pg_constraint con
          JOIN pg_class src ON src.oid = con.conrelid
          JOIN pg_namespace sns ON sns.oid = src.relnamespace
          WHERE sns.nspname = 'public'
            AND src.relname = 'compatibility_consult_threads'
            AND con.conname = 'compatibility_consult_threads_report_owner_fk'
            AND con.confdeltype = 'c'
        ) THEN 'true' ELSE 'false'
      END
    ) AS pair_observed_preflight_identity
  FROM pair_s5 s
  CROSS JOIN pair_program pp
),
pair_post AS (
  SELECT
    pr.pair_program_id,
    pr.pair_versions,
    pr.pair_history_object_contract_green,
    pr.pair_release_safe,
    pr.pair_old_app_new_schema,
    pr.pair_new_app_old_schema,
    pr.pair_compatibility_classification,
    pr.pair_provisional_rollout_order,
    pr.pair_static_old_app_new_schema,
    pr.pair_static_new_app_old_schema_incompatible,
    pr.pair_runtime_catalog_binding,
    pr.pair_production_authorization,
    pr.pair_observed_preflight_identity,
    (length(COALESCE(current_setting('m55.production.pair_approved_preflight_identity', true), '')) = 32) AS pair_approval_setting_present
  FROM pair_resolved pr
)
SELECT
  c.production_chain_classification,
  c.history_green,
  c.objects_green,
  c.privileges_green,
  c.purchase_contract_green,
  c.deletion_contract_green,
  c.schema_cache_ready,
  c.applied_versions,
  c.missing_versions,
  c.unexpected_versions,
  c.present_count AS object_registry_present_count,
  c.expected_count AS object_registry_expected_count,
  c.failed_flags,
  c.unknown_flags,
  c.approved_required_apply_versions,
  c.newly_applied_in_authority_set,
  c.previously_applied_versions,
  c.approved_set_respected,
  c.current_schema_identity,
  (c.production_chain_classification = 'PRODUCTION_CHAIN_GREEN') AS purchase_wave_allowed,
  CASE
    WHEN c.production_chain_classification = 'PRODUCTION_CHAIN_GREEN' THEN
      'CATEGORY-1-M55-PRODUCTION-PURCHASE-WAVE-AUTHORITY-PLANNING'::text
    ELSE
      'CATEGORY-1-M55-PRODUCTION-MIGRATION-POSTCHECK-HOLD-REV1'::text
  END AS next_gate,
  (SELECT pp.pair_program_id FROM pair_post pp) AS pair_program_id,
  (SELECT pp.pair_versions FROM pair_post pp) AS pair_versions,
  (SELECT pp.pair_history_object_contract_green FROM pair_post pp) AS pair_history_object_contract_green,
  (SELECT pp.pair_release_safe FROM pair_post pp) AS pair_release_safe,
  (SELECT pp.pair_old_app_new_schema FROM pair_post pp) AS pair_old_app_new_schema,
  (SELECT pp.pair_new_app_old_schema FROM pair_post pp) AS pair_new_app_old_schema,
  (SELECT pp.pair_compatibility_classification FROM pair_post pp) AS pair_compatibility_classification,
  (SELECT pp.pair_provisional_rollout_order FROM pair_post pp) AS pair_provisional_rollout_order,
  (SELECT pp.pair_static_old_app_new_schema FROM pair_post pp) AS pair_static_old_app_new_schema,
  (SELECT pp.pair_static_new_app_old_schema_incompatible FROM pair_post pp) AS pair_static_new_app_old_schema_incompatible,
  (SELECT pp.pair_runtime_catalog_binding FROM pair_post pp) AS pair_runtime_catalog_binding,
  (SELECT pp.pair_production_authorization FROM pair_post pp) AS pair_production_authorization,
  (SELECT pp.pair_observed_preflight_identity FROM pair_post pp) AS pair_observed_preflight_identity,
  (SELECT pp.pair_approval_setting_present FROM pair_post pp) AS pair_approval_setting_present,
  (SELECT pc.ledger_count FROM pair_counts pc) AS pair_observation_preview_ledger_count,
  (SELECT pc.pred_count FROM pair_counts pc) AS pair_observation_external_predecessor_count,
  'm55-soul-core'::text AS pair_expected_production_project,
  'SELECT_ONLY_UNVERIFIED'::text AS pair_catalog_observation_trust_class
FROM classification c;

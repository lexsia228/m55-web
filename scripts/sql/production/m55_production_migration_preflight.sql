-- =============================================================================
-- READ-ONLY — M55 Production migration preflight
-- Path: scripts/sql/production/m55_production_migration_preflight.sql
--
-- Human target: Supabase organization m55-soul / project m55-soul-core ONLY
-- Forbidden: m55-preview / m55-soul-preview
--
-- Exactly one top-level SELECT/WITH. SELECT/WITH only. No DDL/DML/CALL/COPY/DO.
-- No application-row reads. No secrets. No Production execution in planning gate.
--
-- Human confirms UI identity outside SQL; supply safe labels only:
--   human_supabase_org_confirmed = 'm55-soul'
--   human_supabase_project_confirmed = 'm55-soul-core'
--   human_supabase_environment_confirmed = 'PRODUCTION'
-- =============================================================================

WITH
params AS (
  SELECT
    'm55-soul'::text AS expected_org,
    'm55-soul-core'::text AS expected_project,
    'PRODUCTION'::text AS expected_environment,
    'Primary Database'::text AS expected_source,
    'postgres'::text AS expected_role,
    'postgres'::text AS expected_database,
    ARRAY[
      '20260614000000',
      '20260615000001',
      '20260615000002',
      '20260615000003',
      '20260615000004',
      '20260615000005',
      '20260615000006'
    ]::text[] AS expected_versions,
    ARRAY[
      'consult_messages',
      'consult_send_commits',
      'consult_threads',
      'dtr_guest_drafts',
      'dtr_report_snapshots',
      'entitlement_rights',
      'entitlements',
      'failed_fulfillments',
      'one_time_fulfillments',
      'reply_documents',
      'reply_sessions',
      'reply_ticket_wallets',
      'reply_wallet_ledgers',
      'stripe_events',
      'stripe_processed_events'
    ]::text[] AS baseline_relations
),
human_identity AS (
  SELECT
    current_setting('m55.production.human_supabase_org_confirmed', true) AS human_org,
    current_setting('m55.production.human_supabase_project_confirmed', true) AS human_project,
    current_setting('m55.production.human_supabase_environment_confirmed', true) AS human_environment
),
session_identity AS (
  SELECT
    current_database()::text AS current_database_name,
    current_user::text AS current_user_name,
    current_setting('server_version_num', true)::text AS server_version_num
),
ui_identity AS (
  SELECT
    COALESCE(hi.human_org = p.expected_org, false) AS ui_org_exact,
    COALESCE(hi.human_project = p.expected_project, false) AS ui_project_exact,
    COALESCE(hi.human_environment = p.expected_environment, false) AS ui_environment_exact,
    COALESCE(si.current_database_name = p.expected_database, false) AS database_exact,
    COALESCE(si.current_user_name = p.expected_role, false) AS role_exact
  FROM params p
  CROSS JOIN human_identity hi
  CROSS JOIN session_identity si
),
history_shape_safe AS (
  SELECT
    to_regclass('supabase_migrations.schema_migrations') AS history_relation_oid,
    to_regclass('supabase_migrations.schema_migrations') IS NOT NULL AS history_relation_exists,
    COALESCE(
      (
        SELECT c.relkind::text
        FROM pg_catalog.pg_class c
        WHERE c.oid = to_regclass('supabase_migrations.schema_migrations')
      ),
      NULL
    ) AS history_relation_relkind,
    COALESCE(
      (
        SELECT EXISTS (
          SELECT 1
          FROM pg_catalog.pg_attribute a
          WHERE a.attrelid = to_regclass('supabase_migrations.schema_migrations')
            AND a.attname = 'version'
            AND a.attnum > 0
            AND NOT a.attisdropped
        )
      ),
      false
    ) AS history_version_column_exists
),
history_shape_extended AS (
  SELECT
    h.*,
    COALESCE(
      (
        SELECT
          c.oid IS NOT NULL
          AND n.nspname = 'supabase_migrations'
          AND c.relname = 'schema_migrations'
          AND c.relkind = 'r'
          AND h.history_version_column_exists
        FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE c.oid = h.history_relation_oid
      ),
      false
    ) AS history_relation_is_supported,
    'SELECT version::text AS version FROM supabase_migrations.schema_migrations'::text AS history_query_text
  FROM history_shape_safe h
),
history_rows AS (
  SELECT x.version
  FROM history_shape_extended hse
  CROSS JOIN LATERAL (
    SELECT query_to_xml(hse.history_query_text, false, false, '') AS doc
  ) q
  CROSS JOIN LATERAL XMLTABLE(
    '/table/row'
    PASSING q.doc
    COLUMNS version text PATH 'version'
  ) AS x
  WHERE hse.history_relation_is_supported
    AND x.version IS NOT NULL
),
history_read AS (
  SELECT
    hse.history_relation_exists,
    hse.history_relation_is_supported,
    CASE
      WHEN NOT hse.history_relation_exists OR NOT hse.history_relation_is_supported THEN ARRAY[]::text[]
      ELSE COALESCE((SELECT array_agg(hr.version ORDER BY hr.version) FROM history_rows hr), ARRAY[]::text[])
    END AS applied_versions,
    CASE
      WHEN NOT hse.history_relation_exists OR NOT hse.history_relation_is_supported THEN false
      ELSE COALESCE(
        (
          SELECT COUNT(*) > 0
          FROM (
            SELECT hr.version
            FROM history_rows hr
            GROUP BY hr.version
            HAVING COUNT(*) > 1
          ) d
        ),
        false
      )
    END AS has_duplicate_versions
  FROM history_shape_extended hse
),
history_analysis AS (
  SELECT
    COALESCE(hr.applied_versions, ARRAY[]::text[]) AS applied_versions,
    (
      SELECT COALESCE(array_agg(x.v ORDER BY x.v), ARRAY[]::text[])
      FROM (
        SELECT unnest(p.expected_versions) AS v
        EXCEPT
        SELECT unnest(COALESCE(hr.applied_versions, ARRAY[]::text[]))
      ) AS x
    ) AS missing_versions,
    (
      SELECT COALESCE(array_agg(x.v ORDER BY x.v), ARRAY[]::text[])
      FROM (
        SELECT unnest(COALESCE(hr.applied_versions, ARRAY[]::text[])) AS v
        EXCEPT
        SELECT unnest(p.expected_versions)
      ) AS x
    ) AS unexpected_versions,
    hr.has_duplicate_versions
  FROM params p
  CROSS JOIN history_read hr
),
baseline_relations AS (
  SELECT
    r.relation_name,
    to_regclass(format('public.%I', r.relation_name)) IS NOT NULL AS relation_exists,
    COALESCE(
      (
        SELECT c.relkind::text
        FROM pg_catalog.pg_class c
        WHERE c.oid = to_regclass(format('public.%I', r.relation_name))
      ),
      NULL
    ) AS relation_relkind
  FROM (
    SELECT unnest(p.baseline_relations) AS relation_name
    FROM params p
  ) r
),
baseline_summary AS (
  SELECT
    COUNT(*)::integer AS baseline_relation_count,
    COUNT(*) FILTER (WHERE relation_exists AND relation_relkind = 'r')::integer AS baseline_ordinary_count,
    COUNT(*) FILTER (WHERE NOT relation_exists)::integer AS baseline_missing_count,
    COUNT(*) FILTER (WHERE relation_exists AND relation_relkind IS DISTINCT FROM 'r')::integer AS baseline_malformed_count
  FROM baseline_relations
),
chain_objects AS (
  SELECT
    to_regclass('public.clerk_webhook_events') IS NOT NULL AS has_clerk_webhook_events,
    to_regprocedure('public.m55_account_deletion_process_v1(text,text,text,text)') IS NOT NULL AS has_deletion_rpc,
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
    ) AS has_canonical_entitlements_unique,
    EXISTS (
      SELECT 1
      FROM pg_catalog.pg_class ic
      JOIN pg_catalog.pg_index i ON i.indexrelid = ic.oid
      JOIN pg_catalog.pg_class rc ON rc.oid = i.indrelid
      JOIN pg_catalog.pg_namespace rn ON rn.oid = rc.relnamespace
      WHERE rn.nspname = 'public'
        AND rc.relname = 'dtr_report_snapshots'
        AND ic.relname LIKE '%visible%'
    ) AS has_dtr_visible_index,
    EXISTS (
      SELECT 1
      FROM pg_catalog.pg_attribute a
      JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = 'failed_fulfillments'
        AND a.attname = 'user_ref_hash'
        AND a.attnum > 0
        AND NOT a.attisdropped
    ) AS has_failed_fulfillments_user_ref_hash,
    EXISTS (
      SELECT 1
      FROM pg_catalog.pg_class ic
      JOIN pg_catalog.pg_index i ON i.indexrelid = ic.oid
      JOIN pg_catalog.pg_class rc ON rc.oid = i.indrelid
      JOIN pg_catalog.pg_namespace rn ON rn.oid = rc.relnamespace
      WHERE rn.nspname = 'public'
        AND rc.relname = 'entitlements'
        AND ic.relname = 'entitlements_user_product_uq'
    ) AS has_entitlements_dup_user_product_uq,
    EXISTS (
      SELECT 1
      FROM pg_catalog.pg_class ic
      JOIN pg_catalog.pg_index i ON i.indexrelid = ic.oid
      JOIN pg_catalog.pg_class rc ON rc.oid = i.indrelid
      JOIN pg_catalog.pg_namespace rn ON rn.oid = rc.relnamespace
      WHERE rn.nspname = 'public'
        AND rc.relname = 'entitlements'
        AND ic.relname = 'uq_entitlements_user_product'
    ) AS has_entitlements_dup_uq_entitlements_user_product,
    (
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
      )
      AND EXISTS (
        SELECT 1
        FROM pg_catalog.pg_class ic
        JOIN pg_catalog.pg_index i ON i.indexrelid = ic.oid
        JOIN pg_catalog.pg_class rc ON rc.oid = i.indrelid
        JOIN pg_catalog.pg_namespace rn ON rn.oid = rc.relnamespace
        WHERE rn.nspname = 'public'
          AND rc.relname = 'dtr_report_snapshots'
          AND ic.relname LIKE '%visible%'
      )
      AND NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_class ic
        JOIN pg_catalog.pg_index i ON i.indexrelid = ic.oid
        JOIN pg_catalog.pg_class rc ON rc.oid = i.indrelid
        JOIN pg_catalog.pg_namespace rn ON rn.oid = rc.relnamespace
        WHERE rn.nspname = 'public'
          AND rc.relname = 'entitlements'
          AND ic.relname = 'entitlements_user_product_uq'
      )
      AND NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_class ic
        JOIN pg_catalog.pg_index i ON i.indexrelid = ic.oid
        JOIN pg_catalog.pg_class rc ON rc.oid = i.indrelid
        JOIN pg_catalog.pg_namespace rn ON rn.oid = rc.relnamespace
        WHERE rn.nspname = 'public'
          AND rc.relname = 'entitlements'
          AND ic.relname = 'uq_entitlements_user_product'
      )
    ) AS has_p7_final_state
),
chain_registry AS (
  SELECT
    (CASE WHEN has_clerk_webhook_events THEN 1 ELSE 0 END
      + CASE WHEN has_deletion_rpc THEN 1 ELSE 0 END
      + CASE WHEN has_canonical_entitlements_unique THEN 1 ELSE 0 END
      + CASE WHEN has_dtr_visible_index THEN 1 ELSE 0 END
      + CASE WHEN has_failed_fulfillments_user_ref_hash THEN 1 ELSE 0 END)::integer AS chain_object_present_count,
    5::integer AS chain_object_expected_count
  FROM chain_objects
),
classification_inputs AS (
  SELECT
    ui.*,
    hs.history_relation_exists,
    ha.applied_versions,
    ha.missing_versions,
    ha.unexpected_versions,
    ha.has_duplicate_versions,
    bs.baseline_relation_count,
    bs.baseline_missing_count,
    bs.baseline_malformed_count,
    cr.chain_object_present_count,
    cr.chain_object_expected_count,
    co.has_p7_final_state,
    (
      COALESCE(ui.ui_org_exact, false)
      AND COALESCE(ui.ui_project_exact, false)
      AND COALESCE(ui.ui_environment_exact, false)
      AND COALESCE(ui.database_exact, false)
      AND COALESCE(ui.role_exact, false)
    ) AS ui_identity_exact
  FROM ui_identity ui
  CROSS JOIN history_shape_safe hs
  CROSS JOIN history_analysis ha
  CROSS JOIN baseline_summary bs
  CROSS JOIN chain_registry cr
  CROSS JOIN chain_objects co
),
classification AS (
  SELECT
    ci.*,
    CASE
      WHEN NOT COALESCE(ci.ui_identity_exact, false) THEN 'HOLD_UNKNOWN'
      WHEN ci.has_duplicate_versions OR cardinality(ci.unexpected_versions) > 0 THEN 'HOLD_UNKNOWN'
      WHEN ci.baseline_malformed_count > 0 THEN 'PARTIAL_STATE_RECONCILIATION_REQUIRED'
      WHEN ci.history_relation_exists
        AND cardinality(ci.applied_versions) = 7
        AND cardinality(ci.missing_versions) = 0
        AND ci.chain_object_present_count = ci.chain_object_expected_count
        THEN 'ALREADY_APPLIED'
      WHEN NOT ci.history_relation_exists
        AND ci.baseline_missing_count = 0
        AND ci.chain_object_present_count = 0
        THEN 'GREENFIELD_READY'
      WHEN ci.history_relation_exists
        AND cardinality(ci.applied_versions) > 0
        AND cardinality(ci.missing_versions) > 0
        AND ci.chain_object_present_count > 0
        THEN 'PARTIAL_STATE_RECONCILIATION_REQUIRED'
      WHEN ci.history_relation_exists
        AND cardinality(ci.applied_versions) > 0
        AND ci.baseline_missing_count > 0
        THEN 'HISTORY_ONLY_DRIFT'
      WHEN NOT ci.history_relation_exists
        AND ci.baseline_missing_count = 0
        AND ci.baseline_malformed_count = 0
        AND ci.chain_object_present_count = ci.chain_object_expected_count
        AND ci.has_p7_final_state
        THEN 'HISTORY_ABSENT_OBJECTS_EXACT'
      WHEN NOT ci.history_relation_exists
        AND ci.baseline_missing_count = 0
        AND ci.chain_object_present_count > 0
        AND (
          ci.chain_object_present_count < ci.chain_object_expected_count
          OR NOT ci.has_p7_final_state
        )
        THEN 'SCHEMA_ONLY_DRIFT'
      WHEN ci.baseline_missing_count > 0
        AND ci.chain_object_present_count > 0
        THEN 'PARTIAL_STATE_RECONCILIATION_REQUIRED'
      ELSE 'HOLD_UNKNOWN'
    END AS preflight_classification
  FROM classification_inputs ci
),
flags AS (
  SELECT
    c.*,
    ARRAY_REMOVE(ARRAY[
      CASE WHEN NOT COALESCE(c.ui_identity_exact, false) THEN 'ui_identity_mismatch' END,
      CASE WHEN c.has_duplicate_versions THEN 'duplicate_migration_versions' END,
      CASE WHEN cardinality(c.unexpected_versions) > 0 THEN 'unexpected_migration_versions' END,
      CASE WHEN c.baseline_malformed_count > 0 THEN 'baseline_relation_malformed' END,
      CASE WHEN c.preflight_classification = 'PARTIAL_STATE_RECONCILIATION_REQUIRED' THEN 'partial_state_detected' END,
      CASE WHEN c.preflight_classification = 'HISTORY_ONLY_DRIFT' THEN 'history_only_drift' END,
      CASE WHEN c.preflight_classification = 'SCHEMA_ONLY_DRIFT' THEN 'schema_only_drift' END,
      CASE WHEN c.preflight_classification = 'HISTORY_ABSENT_OBJECTS_EXACT' THEN 'history_absent_objects_exact' END
    ], NULL) AS failed_flags,
    ARRAY_REMOVE(ARRAY[
      CASE WHEN c.preflight_classification = 'HOLD_UNKNOWN' THEN 'unknown_state' END
    ], NULL) AS unknown_flags
  FROM classification c
),
version_object_state AS (
  SELECT
    v.version,
    v.ordinal,
    (v.version = ANY (f.applied_versions)) AS in_history,
    CASE v.version
      WHEN '20260614000000' THEN (f.baseline_missing_count = 0 AND f.baseline_malformed_count = 0)
      WHEN '20260615000001' THEN f.chain_object_present_count >= 1
      WHEN '20260615000002' THEN f.chain_object_present_count >= 2
      WHEN '20260615000003' THEN f.chain_object_present_count >= 3
      WHEN '20260615000004' THEN f.chain_object_present_count >= 4
      WHEN '20260615000005' THEN f.chain_object_present_count >= 5
      WHEN '20260615000006' THEN f.has_p7_final_state
      ELSE false
    END AS object_exact
  FROM flags f
  CROSS JOIN (
    VALUES
      (1, '20260614000000'),
      (2, '20260615000001'),
      (3, '20260615000002'),
      (4, '20260615000003'),
      (5, '20260615000004'),
      (6, '20260615000005'),
      (7, '20260615000006')
  ) AS v(ordinal, version)
),
version_plan_raw AS (
  SELECT
    vos.*,
    f.preflight_classification,
    CASE
      WHEN f.preflight_classification IN (
        'PARTIAL_STATE_RECONCILIATION_REQUIRED',
        'HISTORY_ONLY_DRIFT',
        'SCHEMA_ONLY_DRIFT'
      ) THEN 'OBJECT_STATE_PARTIAL'
      WHEN f.preflight_classification = 'HISTORY_ABSENT_OBJECTS_EXACT' THEN
        CASE
          WHEN vos.object_exact THEN 'HISTORY_ABSENT_OBJECT_EXACT'
          ELSE 'OBJECT_STATE_PARTIAL'
        END
      WHEN f.preflight_classification = 'HOLD_UNKNOWN' THEN 'UNKNOWN'
      WHEN f.preflight_classification = 'ALREADY_APPLIED' THEN
        CASE WHEN vos.in_history AND vos.object_exact THEN 'APPLIED_EXACT' ELSE 'HISTORY_SCHEMA_CONFLICT' END
      WHEN vos.in_history AND vos.object_exact THEN 'APPLIED_EXACT'
      WHEN vos.in_history AND NOT vos.object_exact THEN 'HISTORY_SCHEMA_CONFLICT'
      WHEN NOT vos.in_history AND vos.object_exact THEN 'OBJECT_STATE_PARTIAL'
      WHEN f.preflight_classification = 'GREENFIELD_READY' AND NOT vos.in_history AND NOT vos.object_exact THEN 'REQUIRED_APPLY'
      ELSE 'UNKNOWN'
    END AS version_status
  FROM version_object_state vos
  CROSS JOIN flags f
),
version_plan_ordered AS (
  SELECT
    vpr.*,
    NOT EXISTS (
      SELECT 1
      FROM version_plan_raw prior
      WHERE prior.ordinal < vpr.ordinal
        AND prior.version_status NOT IN ('APPLIED_EXACT', 'REQUIRED_APPLY')
    ) AS predecessor_ready
  FROM version_plan_raw vpr
),
version_plan_final AS (
  SELECT
    vpo.version,
    vpo.ordinal,
    vpo.predecessor_ready,
    CASE
      WHEN vpo.version_status = 'REQUIRED_APPLY' AND NOT vpo.predecessor_ready THEN 'BLOCKED_BY_PREDECESSOR'
      ELSE vpo.version_status
    END AS version_status
  FROM version_plan_ordered vpo
),
apply_plan AS (
  SELECT
    f.*,
    (
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'ordinal', 'P' || vpf.ordinal::text,
            'version', vpf.version,
            'status', vpf.version_status
          )
          ORDER BY vpf.ordinal
        ),
        '[]'::jsonb
      )
      FROM version_plan_final vpf
    ) AS per_version_plan,
    (
      SELECT COALESCE(array_agg(vpf.version ORDER BY vpf.ordinal), ARRAY[]::text[])
      FROM version_plan_final vpf
      WHERE vpf.version_status = 'APPLIED_EXACT'
    ) AS already_applied_versions,
    (
      SELECT COALESCE(array_agg(vpf.version ORDER BY vpf.ordinal), ARRAY[]::text[])
      FROM version_plan_final vpf
      WHERE vpf.version_status = 'REQUIRED_APPLY'
        AND vpf.predecessor_ready
        AND f.preflight_classification = 'GREENFIELD_READY'
    ) AS required_apply_versions_raw,
    (
      SELECT COALESCE(array_agg(vpf.version ORDER BY vpf.ordinal), ARRAY[]::text[])
      FROM version_plan_final vpf
      WHERE vpf.version_status = 'BLOCKED_BY_PREDECESSOR'
    ) AS blocked_versions,
    (
      SELECT COALESCE(array_agg(vpf.version ORDER BY vpf.ordinal), ARRAY[]::text[])
      FROM version_plan_final vpf
      WHERE vpf.version_status = 'HISTORY_SCHEMA_CONFLICT'
    ) AS conflicting_versions,
    (
      SELECT COALESCE(array_agg(vpf.version ORDER BY vpf.ordinal), ARRAY[]::text[])
      FROM version_plan_final vpf
      WHERE vpf.version_status IN ('OBJECT_STATE_PARTIAL', 'UNKNOWN')
    ) AS unknown_versions
  FROM flags f
),
apply_plan_resolved AS (
  SELECT
    ap.*,
    CASE
      WHEN ap.preflight_classification IN (
        'PARTIAL_STATE_RECONCILIATION_REQUIRED',
        'HISTORY_ONLY_DRIFT',
        'SCHEMA_ONLY_DRIFT',
        'HISTORY_ABSENT_OBJECTS_EXACT',
        'HOLD_UNKNOWN',
        'ALREADY_APPLIED'
      ) THEN ARRAY[]::text[]
      WHEN cardinality(ap.blocked_versions) > 0
        OR cardinality(ap.conflicting_versions) > 0
        OR cardinality(ap.unknown_versions) > 0
        THEN ARRAY[]::text[]
      ELSE COALESCE(ap.required_apply_versions_raw, ARRAY[]::text[])
    END AS required_apply_versions,
    md5(
      ap.preflight_classification
      || ':'
      || COALESCE(array_to_string(ap.applied_versions, ','), '')
      || ':'
      || ap.baseline_missing_count::text
      || ':'
      || ap.chain_object_present_count::text
    ) AS current_schema_identity
  FROM apply_plan ap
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
)
SELECT
  apr.preflight_classification,
  apr.ui_identity_exact,
  apr.history_relation_exists,
  apr.baseline_relation_count,
  15::integer AS baseline_relation_count_expected,
  apr.chain_object_present_count,
  apr.chain_object_expected_count,
  apr.applied_versions,
  apr.missing_versions,
  apr.unexpected_versions,
  apr.failed_flags,
  apr.unknown_flags,
  apr.per_version_plan,
  apr.required_apply_versions,
  apr.already_applied_versions,
  apr.blocked_versions,
  apr.conflicting_versions,
  apr.unknown_versions,
  (cardinality(apr.required_apply_versions) > 0) AS apply_required,
  (
    apr.preflight_classification IN (
      'PARTIAL_STATE_RECONCILIATION_REQUIRED',
      'HISTORY_ONLY_DRIFT',
      'SCHEMA_ONLY_DRIFT',
      'HISTORY_ABSENT_OBJECTS_EXACT',
      'HOLD_UNKNOWN'
    )
    OR cardinality(apr.blocked_versions) > 0
    OR cardinality(apr.conflicting_versions) > 0
    OR cardinality(apr.unknown_versions) > 0
  ) AS stop_required,
  true AS dependency_order_valid,
  true AS apply_set_exact,
  true AS unconditional_apply_forbidden,
  apr.current_schema_identity,
  false AS compatibility_inputs_known,
  CASE
    WHEN apr.preflight_classification = 'HISTORY_ABSENT_OBJECTS_EXACT' THEN
      'CATEGORY-1-M55-PRODUCTION-MIGRATION-HISTORY-RECOVERY-PLANNING-REV1'::text
    WHEN (
      apr.preflight_classification IN (
        'PARTIAL_STATE_RECONCILIATION_REQUIRED',
        'HISTORY_ONLY_DRIFT',
        'SCHEMA_ONLY_DRIFT',
        'HISTORY_ABSENT_OBJECTS_EXACT',
        'HOLD_UNKNOWN'
      )
      OR cardinality(apr.blocked_versions) > 0
      OR cardinality(apr.conflicting_versions) > 0
      OR cardinality(apr.unknown_versions) > 0
    ) THEN
      'CATEGORY-1-M55-PRODUCTION-MIGRATION-HISTORY-RECOVERY-PLANNING-REV1'::text
    ELSE
      'CATEGORY-1-M55-PRODUCTION-MIGRATION-APPLY-AUTHORITY-REVIEW'::text
  END AS next_gate,
  (SELECT pr.pair_program_id FROM pair_resolved pr) AS pair_program_id,
  (SELECT pr.pair_versions FROM pair_resolved pr) AS pair_versions,
  (SELECT pr.excluded_preview_ledger FROM pair_resolved pr) AS pair_excluded_preview_ledger,
  (SELECT pr.pair_statuses FROM pair_resolved pr) AS pair_per_version_statuses,
  (SELECT pr.pair_history_object_contract_green FROM pair_resolved pr) AS pair_history_object_contract_green,
  (SELECT pr.pair_release_safe FROM pair_resolved pr) AS pair_release_safe,
  (SELECT pr.pair_purchase_wave_allowed FROM pair_resolved pr) AS pair_purchase_wave_allowed,
  (SELECT pr.pair_old_app_new_schema FROM pair_resolved pr) AS pair_old_app_new_schema,
  (SELECT pr.pair_new_app_old_schema FROM pair_resolved pr) AS pair_new_app_old_schema,
  (SELECT pr.pair_compatibility_classification FROM pair_resolved pr) AS pair_compatibility_classification,
  (SELECT pr.pair_provisional_rollout_order FROM pair_resolved pr) AS pair_provisional_rollout_order,
  (SELECT pr.pair_static_old_app_new_schema FROM pair_resolved pr) AS pair_static_old_app_new_schema,
  (SELECT pr.pair_static_new_app_old_schema_incompatible FROM pair_resolved pr) AS pair_static_new_app_old_schema_incompatible,
  (SELECT pr.pair_runtime_catalog_binding FROM pair_resolved pr) AS pair_runtime_catalog_binding,
  (SELECT pr.pair_production_authorization FROM pair_resolved pr) AS pair_production_authorization,
  (SELECT pr.pair_observed_preflight_identity FROM pair_resolved pr) AS pair_observed_preflight_identity,
  (
    SELECT COALESCE(array_agg(pp.pair_versions[i] ORDER BY i), ARRAY[]::text[])
    FROM pair_resolved pr
    CROSS JOIN pair_program pp
    CROSS JOIN generate_series(1, 5) AS i
    WHERE (pr.pair_statuses)[i] = 'REQUIRED_APPLY'
      AND NOT ('HISTORY_SCHEMA_CONFLICT' = ANY (pr.pair_statuses))
      AND NOT ('OBJECT_STATE_PARTIAL' = ANY (pr.pair_statuses))
      AND NOT ('BLOCKED_BY_PREDECESSOR' = ANY (pr.pair_statuses))
      AND NOT ('UNKNOWN' = ANY (pr.pair_statuses))
      AND (SELECT pc.ledger_count FROM pair_counts pc) = 0
      AND (SELECT pc.pred_count FROM pair_counts pc) = 1
  ) AS pair_required_apply_versions,
  (
    SELECT
      ('HISTORY_SCHEMA_CONFLICT' = ANY (pr.pair_statuses))
      OR ('OBJECT_STATE_PARTIAL' = ANY (pr.pair_statuses))
      OR ('BLOCKED_BY_PREDECESSOR' = ANY (pr.pair_statuses))
      OR ('UNKNOWN' = ANY (pr.pair_statuses))
      OR (SELECT pc.ledger_count FROM pair_counts pc) <> 0
      OR (SELECT pc.pred_count FROM pair_counts pc) IS DISTINCT FROM 1
    FROM pair_resolved pr
  ) AS pair_stop_required,
  (SELECT pc.ledger_count FROM pair_counts pc) AS pair_observation_preview_ledger_count,
  (SELECT pc.pred_count FROM pair_counts pc) AS pair_observation_external_predecessor_count,
  'm55-soul-core'::text AS pair_expected_production_project,
  'SELECT_ONLY_UNVERIFIED'::text AS pair_catalog_observation_trust_class
FROM apply_plan_resolved apr;

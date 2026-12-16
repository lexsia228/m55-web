-- READ ONLY pre-apply P1/P2 provider plane (fail-closed) m55.r8.provider-p1-p2.packet.final
-- Requires: psql -v m55_r8_provider_binding_gate=RESOLVED -v m55_r8_provider_target_ref=hsdxixvoijuujhpyxgdo
-- Binding must be proven out-of-band; postgres/postgres alone is not Production proof.
\set ON_ERROR_STOP on

SELECT set_config('m55.r8.provider.execution.binding_gate', :'m55_r8_provider_binding_gate', false);
SELECT set_config('m55.r8.provider.binding_evidence_ref', :'m55_r8_provider_binding_evidence_ref', false);
SELECT set_config('m55.r8.provider.target_ref', :'m55_r8_provider_target_ref', false);
DO $$
BEGIN
  IF current_setting('m55.r8.provider.execution.binding_gate', true) IS DISTINCT FROM 'RESOLVED' THEN
    RAISE EXCEPTION 'HOLD_BINDING_GATE_UNPROVEN';
  END IF;
  IF current_setting('m55.r8.provider.binding_evidence_ref', true) IS NULL
     OR length(btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) = 0 THEN
    RAISE EXCEPTION 'HOLD_BINDING_EVIDENCE_REF_UNSET';
  END IF;
  IF position('<' IN btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) > 0
     OR position('>' IN btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) > 0
     OR btrim(current_setting('m55.r8.provider.binding_evidence_ref', true)) IN (
       '<BINDING_CLOSE_EVIDENCE_ID>',
       '<INDEPENDENT_BINDING_CLOSE_EVIDENCE_ID>'
     ) THEN
    RAISE EXCEPTION 'HOLD_BINDING_EVIDENCE_PLACEHOLDER_UNSUBSTITUTED';
  END IF;
  IF btrim(current_setting('m55.r8.provider.binding_evidence_ref', true)) IN (
       'RESOLVED', 'UNKNOWN', 'YES', 'TRUE', '1'
     )
     OR btrim(current_setting('m55.r8.provider.binding_evidence_ref', true)) LIKE 'LOCAL_%'
     OR length(btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) < 16 THEN
    RAISE EXCEPTION 'HOLD_BINDING_EVIDENCE_REF_NOT_INDEPENDENT_CITATION';
  END IF;
  IF current_setting('m55.r8.provider.target_ref', true) IS DISTINCT FROM 'hsdxixvoijuujhpyxgdo' THEN
    RAISE EXCEPTION 'HOLD_TARGET_REF_MISMATCH';
  END IF;
END $$;
BEGIN READ ONLY;
SELECT current_database(), current_user, pg_is_in_recovery();
SHOW transaction_read_only;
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
DECLARE
  cols text[];
BEGIN
  SELECT array_agg(a.attname ORDER BY a.attnum)
    INTO cols
    FROM pg_attribute a
   WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass
     AND a.attnum > 0 AND NOT a.attisdropped;
  IF cols IS DISTINCT FROM ARRAY['version','statements','name','created_by','idempotency_key','rollback']::text[] THEN
    RAISE EXCEPTION 'HOLD_HISTORY_SCHEMA_MISMATCH: %', cols;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass AND a.attname = 'version' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_COLUMN_VERSION'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass AND a.attname = 'statements' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull AND format_type(a.atttypid, a.atttypmod) = 'text[]'
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_COLUMN_STATEMENTS'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass AND a.attname = 'name' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_COLUMN_NAME'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass AND a.attname = 'created_by' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_COLUMN_CREATED_BY'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass AND a.attname = 'idempotency_key' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_COLUMN_IDEMPOTENCY_KEY'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass AND a.attname = 'rollback' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull AND format_type(a.atttypid, a.atttypmod) = 'text[]'
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_COLUMN_ROLLBACK'; END IF;
  IF EXISTS (
    SELECT 1 FROM pg_attrdef d
      JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
     WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass AND a.attnum > 0 AND NOT a.attisdropped
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_COLUMN_DEFAULT_PRESENT'; END IF;
  IF EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass AND a.attnum > 0 AND NOT a.attisdropped
       AND ((a.attidentity IS NOT NULL AND a.attidentity <> '') OR (a.attgenerated IS NOT NULL AND a.attgenerated <> ''))
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_COLUMN_IDENTITY_OR_GENERATED'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND c.contype = 'p' AND c.conname = 'schema_migrations_pkey'
       AND NOT c.condeferrable AND NOT c.condeferred AND c.convalidated
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_PK_VERSION'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND c.contype = 'u' AND c.conname = 'schema_migrations_idempotency_key_key'
       AND NOT c.condeferrable AND NOT c.condeferred AND c.convalidated
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_UNIQUE_IDEMPOTENCY_KEY'; END IF;
  IF (SELECT count(*)::int FROM pg_constraint c WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass) <> 2 THEN
    RAISE EXCEPTION 'HOLD_HISTORY_CONSTRAINT_COUNT';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND NOT c.convalidated
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_CONSTRAINT_NOT_VALIDATED'; END IF;
  IF (
    SELECT array_agg(a.attname::text ORDER BY u.ord)
      FROM pg_constraint c
      JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS u(attnum, ord) ON true
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = u.attnum AND NOT a.attisdropped
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND c.contype = 'p' AND c.conname = 'schema_migrations_pkey'
  ) IS DISTINCT FROM ARRAY['version']::text[] THEN
    RAISE EXCEPTION 'HOLD_HISTORY_PK_COLUMN_KEYS';
  END IF;
  IF (
    SELECT array_agg(a.attname::text ORDER BY u.ord)
      FROM pg_constraint c
      JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS u(attnum, ord) ON true
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = u.attnum AND NOT a.attisdropped
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND c.contype = 'u' AND c.conname = 'schema_migrations_idempotency_key_key'
  ) IS DISTINCT FROM ARRAY['idempotency_key']::text[] THEN
    RAISE EXCEPTION 'HOLD_HISTORY_UNIQUE_COLUMN_KEYS';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_index i ON i.indexrelid = c.conindid
      JOIN pg_class ic ON ic.oid = i.indexrelid
      JOIN pg_am am ON am.oid = ic.relam
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND c.conname = 'schema_migrations_pkey'
       AND i.indisunique AND i.indisprimary AND i.indisvalid AND i.indisready AND i.indislive
       AND i.indpred IS NULL AND am.amname = 'btree'
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_PK_INDEX_LIVE'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_index i ON i.indexrelid = c.conindid
      JOIN pg_class ic ON ic.oid = i.indexrelid
      JOIN pg_am am ON am.oid = ic.relam
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND c.conname = 'schema_migrations_idempotency_key_key'
       AND i.indisunique AND NOT i.indisprimary AND i.indisvalid AND i.indisready AND i.indislive
       AND i.indpred IS NULL AND NOT i.indnullsnotdistinct AND am.amname = 'btree'
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_UNIQUE_INDEX_LIVE'; END IF;
  IF (
    SELECT array_agg(a.attname::text ORDER BY u.n)
      FROM pg_constraint c
      JOIN pg_index i ON i.indexrelid = c.conindid
      CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS u(attnum, n)
      JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = u.attnum AND u.attnum > 0
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND c.conname = 'schema_migrations_pkey'
  ) IS DISTINCT FROM ARRAY['version']::text[] THEN
    RAISE EXCEPTION 'HOLD_HISTORY_PK_INDEX_KEYS';
  END IF;
  IF (
    SELECT array_agg(a.attname::text ORDER BY u.n)
      FROM pg_constraint c
      JOIN pg_index i ON i.indexrelid = c.conindid
      CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS u(attnum, n)
      JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = u.attnum AND u.attnum > 0
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND c.conname = 'schema_migrations_idempotency_key_key'
  ) IS DISTINCT FROM ARRAY['idempotency_key']::text[] THEN
    RAISE EXCEPTION 'HOLD_HISTORY_UNIQUE_INDEX_KEYS';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_index i WHERE i.indrelid = 'supabase_migrations.schema_migrations'::regclass AND i.indpred IS NOT NULL
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_PARTIAL_INDEX'; END IF;
  IF (SELECT count(*)::int FROM pg_index i WHERE i.indrelid = 'supabase_migrations.schema_migrations'::regclass AND i.indpred IS NULL) <> 2 THEN
    RAISE EXCEPTION 'HOLD_HISTORY_INDEX_COUNT';
  END IF;
  IF (SELECT count(*) FROM pg_index i
        JOIN pg_class t ON t.oid = i.indrelid
        JOIN pg_class ic ON ic.oid = i.indexrelid
        JOIN pg_am am ON am.oid = ic.relam
       WHERE t.oid = 'supabase_migrations.schema_migrations'::regclass AND i.indisprimary AND i.indisunique AND i.indisvalid AND i.indisready AND i.indislive
         AND i.indpred IS NULL AND am.amname = 'btree') <> 1 THEN
    RAISE EXCEPTION 'HOLD_HISTORY_PRIMARY_BTREE_INDEX';
  END IF;
  IF (SELECT count(*) FROM pg_index i
        JOIN pg_class t ON t.oid = i.indrelid
        JOIN pg_class ic ON ic.oid = i.indexrelid
        JOIN pg_am am ON am.oid = ic.relam
        JOIN pg_constraint c ON c.conindid = i.indexrelid AND c.contype = 'u'
       WHERE t.oid = 'supabase_migrations.schema_migrations'::regclass AND NOT i.indisprimary AND i.indisunique AND i.indisvalid AND i.indisready AND i.indislive
         AND i.indpred IS NULL AND NOT i.indnullsnotdistinct
         AND c.conname = 'schema_migrations_idempotency_key_key' AND am.amname = 'btree') <> 1 THEN
    RAISE EXCEPTION 'HOLD_HISTORY_IDEMPOTENCY_BTREE_INDEX';
  END IF;
END $$;
DO $$
BEGIN
  IF pg_is_in_recovery() THEN
    RAISE EXCEPTION 'HOLD_NOT_PRIMARY_WRITABLE';
  END IF;
  IF (SELECT count(*) FROM supabase_migrations.schema_migrations
       WHERE version = ANY (ARRAY['20261113153000', '20261119160000', '20261119170000']::text[])) <> 3 THEN
    RAISE EXCEPTION 'HOLD_RPC_WAVE_NOT_COMPLETE';
  END IF;
  IF EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations
     WHERE version = ANY (ARRAY['20261029000000', '20261120180000', '20261120181000']::text[])
  ) THEN
    RAISE EXCEPTION 'HOLD_PROVIDER_MIGRATIONS_ALREADY_PRESENT';
  END IF;
  IF (
    to_regclass('public.m55_r8_creator_tax_profiles_v1') IS NOT NULL
    OR to_regclass('public.m55_r8_stripe_connected_accounts_v1') IS NOT NULL
    OR to_regclass('public.m55_r8_provider_onboarding_sessions_v1') IS NOT NULL
    OR to_regclass('public.m55_r8_provider_onboarding_events_v1') IS NOT NULL
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_reject_provider_onboarding_event_mutation_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_trigger t
        JOIN pg_class c ON c.oid = t.tgrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = 'm55_r8_provider_onboarding_events_v1'
         AND t.tgname = 'm55_r8_provider_onboarding_events_immutable' AND NOT t.tgisinternal
    )
  ) AND NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261029000000'
  ) THEN
    RAISE EXCEPTION 'HOLD_PARTIAL_P1_SURFACE_WITHOUT_HISTORY';
  END IF;
  IF (
    
    to_regclass('public.m55_r8_provider_snapshot_sync_operations_v1') IS NOT NULL
    OR EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'm55_r8_stripe_connected_accounts_v1'
         AND column_name = 'provider_sync_fence_generation'
    )
    OR EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'm55_r8_stripe_connected_accounts_v1'
         AND column_name = 'provider_capability_downgrade_active'
    )
    OR EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'm55_r8_stripe_connected_accounts_v1'
         AND column_name = 'provider_capability_transition_observed_at'
    )
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_lock_profile_row_before_provider_account_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_sync_reserve_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_sync_finalize_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_sync_fail_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_webhook_persist_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_sync_idempotency_digest_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_snapshot_well_formed_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public' AND p.proname = 'm55_r8_snapshot_fields_green_v1'
    )
    OR EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = 'm55_r8_provider_sync_ops_economic_reserved_idx'
    )
    OR EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = 'm55_r8_provider_sync_ops_economic_status_idx'
    )
    OR EXISTS (
      SELECT 1 FROM pg_constraint c
       WHERE c.conname = 'm55_r8_provider_sync_scoped_idempotency'
    )
  ) AND NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261120180000'
  ) THEN
    RAISE EXCEPTION 'HOLD_PARTIAL_P2_SURFACE_WITHOUT_HISTORY';
  END IF;
  IF to_regprocedure('public.m55_r5_creator_referral_clearance_v1(uuid)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_RPC_CLEARANCE_MISSING';
  END IF;
  IF to_regprocedure('public.m55_r7_list_owned_compliance_cases_v1(uuid,timestamptz,timestamptz,timestamptz,uuid,int)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_RPC_LIST_OWNED_MISSING';
  END IF;
  IF to_regprocedure('public.m55_r7_creator_referral_issue_or_get_v1(uuid,uuid,uuid,text)') IS NULL OR to_regprocedure('public.m55_r7_creator_referral_rotate_v1(uuid,uuid,uuid,uuid,text)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_R7_PREREQUISITE_RPC_MISSING';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN
    RAISE EXCEPTION 'HOLD_EXTENSIONS_SCHEMA_MISSING';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_extension e
      JOIN pg_namespace n ON n.oid = e.extnamespace
     WHERE e.extname = 'pgcrypto' AND n.nspname IS DISTINCT FROM 'extensions'
  ) THEN
    RAISE EXCEPTION 'HOLD_PGCrypto_WRONG_SCHEMA_PLACEMENT';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_extension e
      JOIN pg_namespace n ON n.oid = e.extnamespace
     WHERE e.extname = 'pgcrypto' AND n.nspname = 'extensions'
  ) THEN
    IF NOT EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pgcrypto') THEN
      RAISE EXCEPTION 'HOLD_PGCrypto_EXTENSION_UNAVAILABLE';
    END IF;
    RAISE EXCEPTION 'HOLD_PGCrypto_NOT_INSTALLED_IN_EXTENSIONS';
  END IF;
  IF to_regprocedure('extensions.digest(bytea, text)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_EXTENSIONS_DIGEST_NOT_EXECUTABLE';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_referral_readiness_met_v1'
  ) THEN
    RAISE EXCEPTION 'HOLD_P3_READINESS_RPC_PRESENT';
  END IF;
END $$;
ROLLBACK;

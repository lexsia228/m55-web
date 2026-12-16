-- M55 R8 provider plane apply (Human-operated) P1/P2 packet m55.r8.provider-p1-p2.packet.final
-- version=20261120180000 name=m55_r8_provider_atomic_sync_v1 statements=41
-- wave_lock=m55_r8_prod_provider_p1_p2_v1 git_blob=b728b01cd6658985c33dc9fc43d8b753104ad3a8
-- Requires psql -v m55_r8_provider_binding_gate=RESOLVED -v m55_r8_provider_target_ref=hsdxixvoijuujhpyxgdo -v m55_r8_provider_apply_go=P2
\set ON_ERROR_STOP on

SELECT set_config('m55.r8.provider.apply_go', :'m55_r8_provider_apply_go', false);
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
  IF current_setting('m55.r8.provider.apply_go', true) IS DISTINCT FROM 'P2' THEN
    RAISE EXCEPTION 'HOLD_APPLY_GO_MISSING_OR_MISMATCH';
  END IF;
END $$;
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '600s';

SELECT pg_advisory_xact_lock(hashtext('m55_r8_prod_provider_p1_p2_v1'));
LOCK TABLE supabase_migrations.schema_migrations IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261120180000') THEN
    RAISE EXCEPTION 'HOLD_VERSION_ALREADY_APPLIED';
  END IF;
END $$;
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
  IF to_regprocedure('public.m55_r5_creator_referral_clearance_v1(uuid)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_RPC_CLEARANCE_MISSING';
  END IF;
  IF to_regprocedure('public.m55_r7_list_owned_compliance_cases_v1(uuid,timestamptz,timestamptz,timestamptz,uuid,int)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_RPC_LIST_OWNED_MISSING';
  END IF;
END $$;


DO $$
DECLARE v_oid oid;
BEGIN
  v_oid := to_regprocedure('public.m55_r7_creator_referral_issue_or_get_v1(uuid,uuid,uuid,text)');
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_R7_ISSUE_MISSING'; END IF;
  PERFORM set_config('m55.r8.wave.r7_issue_def_md5', md5(pg_get_functiondef(v_oid)), true);
  v_oid := to_regprocedure('public.m55_r7_creator_referral_rotate_v1(uuid,uuid,uuid,uuid,text)');
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_R7_ROTATE_MISSING'; END IF;
  PERFORM set_config('m55.r8.wave.r7_rotate_def_md5', md5(pg_get_functiondef(v_oid)), true);
END $$;


DO $$
DECLARE
  v_name text;
  v_len int;
BEGIN

  IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261029000000') THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_MISSING: 20261029000000';
  END IF;
  SELECT m.name, coalesce(array_length(m.statements, 1), 0)
    INTO v_name, v_len
    FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000';
  IF v_name IS DISTINCT FROM 'm55_r8_a_creator_provider_onboarding_v1' THEN RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_NAME'; END IF;
  IF v_len IS DISTINCT FROM 19 THEN RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT_COUNT'; END IF;
  IF md5(coalesce((SELECT m.statements[1] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'cd12a50e59b0e9d4e730a01621b0516b' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT1_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[2] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'f06ab294860b3a136203e7ff95af3aed' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT2_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[3] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '24c5fce54ad6d79bc06069e88be21566' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT3_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[4] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'b61930edcf8c696e823fbcd4510d0e55' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT4_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[5] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '011c1a43dfa7d42d82f4bbd2063fdff3' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT5_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[6] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '4e6a408ecb0c6a03feffcbd4c20187b4' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT6_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[7] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'c501babafdc4b27123c7a5c69adce74e' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT7_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[8] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '2076bb76f0e69d359013b503f8cac24a' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT8_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[9] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'cbb3c592f8f340139c9a102acf476dcf' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT9_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[10] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'ab25622beb04b0f7e555c31486fc9147' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT10_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[11] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'd0eb09f91782c42e2b5a47781016da12' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT11_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[12] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'bf6a029aa306a6666301b04f4e71e48f' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT12_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[13] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '40c9354f07441772f54c09e9193f1da8' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT13_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[14] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '3f22ced95e6e250848f3502d38b290be' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT14_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[15] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'f808fdebbb8a002a2cc02d744f105f22' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT15_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[16] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'ce9df01ce6abedc50f480f7263c59437' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT16_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[17] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '0ce229e9e689e2ce2f9cb895be0c73e5' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT17_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[18] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '2a03c523f7d9d2780ad573c6246b730a' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT18_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[19] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '8fe3703d262296cc448354fbac9e9e7c' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT19_MD5';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261029000000'
  ) THEN
    RAISE EXCEPTION 'HOLD_P1_HISTORY_MISSING_BEFORE_P2';
  END IF;
  IF to_regclass('public.m55_r8_stripe_connected_accounts_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_STRIPE_PLANE_TABLE_MISSING';
  END IF;
  IF to_regclass('public.m55_r8_provider_onboarding_events_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_EVENTS_PLANE_TABLE_MISSING';
  END IF;
END $$;

LOCK TABLE public.m55_r8_stripe_connected_accounts_v1 IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.m55_r8_provider_onboarding_events_v1 IN SHARE ROW EXCLUSIVE MODE;
DO $$
DECLARE
  v_stripe bigint;
  v_events bigint;
BEGIN
  SELECT count(*) INTO v_stripe FROM public.m55_r8_stripe_connected_accounts_v1;
  SELECT count(*) INTO v_events FROM public.m55_r8_provider_onboarding_events_v1;
  IF v_stripe <> 0 THEN
    RAISE EXCEPTION 'HOLD_STRIPE_CONNECTED_ACCOUNTS_NOT_EMPTY count=%', v_stripe;
  END IF;
  IF v_events <> 0 THEN
    RAISE EXCEPTION 'HOLD_PROVIDER_ONBOARDING_EVENTS_NOT_EMPTY count=%', v_events;
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN
    RAISE EXCEPTION 'HOLD_EXTENSIONS_SCHEMA_MISSING';
  END IF;
  IF to_regclass('public.m55_r8_creator_tax_profiles_v1') IS NULL THEN RAISE EXCEPTION 'HOLD_P1_PLANE_MISSING'; END IF;
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261120180000') THEN
    RAISE EXCEPTION 'HOLD_P2_ALREADY_APPLIED';
  END IF;
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261120181000') THEN
    RAISE EXCEPTION 'HOLD_P3_HISTORY_PRESENT';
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
    )) THEN
    RAISE EXCEPTION 'HOLD_P2_OBJECTS_ALREADY_PRESENT';
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN
    RAISE EXCEPTION 'HOLD_EXTENSIONS_SCHEMA_MISSING';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
     WHERE e.extname = 'pgcrypto' AND n.nspname IS DISTINCT FROM 'extensions'
  ) THEN
    RAISE EXCEPTION 'HOLD_PGCrypto_WRONG_SCHEMA_PLACEMENT';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
     WHERE e.extname = 'pgcrypto' AND n.nspname = 'extensions'
  ) THEN
    RAISE EXCEPTION 'HOLD_PGCrypto_NOT_INSTALLED_IN_EXTENSIONS';
  END IF;
  IF to_regprocedure('extensions.digest(bytea, text)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_EXTENSIONS_DIGEST_NOT_EXECUTABLE';
  END IF;
END $$;
-- statement 1 sha256 396254e29d58526c0ca98cd1df8155616c017a67c36bc944b5a866fa6d8effc0
-- M55 R8 — Provider atomic snapshot sync reservation / finalize (forward-only; LOCAL file until Human apply GO).
-- No Stripe network I/O inside transactions. service_role-only RPCs.

create extension if not exists pgcrypto;
-- statement 2 sha256 bf5188ca819279e0c4a2696cc51ee9e3db9afaeae3fd505a1893751fceb6b184
grant execute on function extensions.digest(bytea, text) to service_role;
-- statement 3 sha256 3c19104a2ef255437f3e60c4b2e79523f2affeb3fecb54714b9504e6633f6797
alter table public.m55_r8_stripe_connected_accounts_v1
  add column if not exists provider_sync_fence_generation bigint not null default 0
    check (provider_sync_fence_generation >= 0),
  add column if not exists provider_capability_downgrade_active boolean not null default false,
  add column if not exists provider_capability_transition_observed_at timestamptz null;
-- statement 4 sha256 37cdf1f1144a6816fa05214183a397d676ddf598beccf02fa6f550c62c45c5c7
create table if not exists public.m55_r8_provider_snapshot_sync_operations_v1 (
  id uuid primary key default gen_random_uuid(),
  creator_economic_identity_id uuid not null
    references public.m55_creator_profiles (economic_identity_id) on delete restrict,
  stripe_account_id text not null,
  operation_kind text not null
    check (operation_kind in ('CREATOR_POST', 'WEBHOOK', 'SESSION_RETURN', 'CAPABILITY_DOWNGRADE')),
  idempotency_digest text not null,
  operation_generation bigint not null check (operation_generation > 0),
  status text not null default 'PENDING'
    check (status in ('PENDING', 'COMPLETED', 'FAILED')),
  lease_expires_at timestamptz not null,
  reserved_at timestamptz not null default now(),
  completed_at timestamptz null,
  outcome text null check (outcome is null or outcome in ('SYNCED', 'NOOP_UNCHANGED')),
  error_code text null,
  observation_started_at timestamptz null,
  observation_completed_at timestamptz null,
  constraint m55_r8_provider_sync_scoped_idempotency unique (creator_economic_identity_id, idempotency_digest)
);
-- statement 5 sha256 7873e787c70f3445535078eb6977e0033555b0726e483ed54b9bef639e2f373e
create index if not exists m55_r8_provider_sync_ops_economic_reserved_idx
  on public.m55_r8_provider_snapshot_sync_operations_v1 (creator_economic_identity_id, reserved_at desc);
-- statement 6 sha256 4b7d9448437d00f8539dc49d5dbda48d7ed6618e6b32af07ed0e2560b877cf90
create index if not exists m55_r8_provider_sync_ops_economic_status_idx
  on public.m55_r8_provider_snapshot_sync_operations_v1 (creator_economic_identity_id, status)
  where status = 'PENDING';
-- statement 7 sha256 33e865ec7d09b6a928149b8ec4063faf71b1bba2b3e95faca84b32ea03fb5499
alter table public.m55_r8_provider_snapshot_sync_operations_v1 enable row level security;
-- statement 8 sha256 f49bfe1faa074de3fcfda21632fc9d67a3036a1600b4a5ac87c7a58c7c48bbbe
revoke all on public.m55_r8_provider_snapshot_sync_operations_v1 from public, anon, authenticated;
-- statement 9 sha256 369c22c1a721376e1cf417dfbe9de6611945dedf95e9dc2febdd384b87abd3d6
grant all on public.m55_r8_provider_snapshot_sync_operations_v1 to service_role;
-- statement 10 sha256 5ca7e06f76fc8c2c49ba7327bf8c89edc6301b5934edca1572f707f615ebf5c1
create or replace function public.m55_r8_provider_sync_idempotency_digest_v1(
  p_creator_economic_identity_id uuid,
  p_stripe_account_id text,
  p_operation_kind text,
  p_idempotency_key text
)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(
    extensions.digest(
      convert_to(
        coalesce(p_creator_economic_identity_id::text, '') || '|' ||
        coalesce(p_stripe_account_id, '') || '|' ||
        coalesce(p_operation_kind, '') || '|' ||
        coalesce(p_idempotency_key, ''),
        'UTF8'
      ),
      'sha256'
    ),
    'hex'
  );
$$;
-- statement 11 sha256 b7b079a7b1a09b2304ffd5a161c07667f47926f9beb0a45d7d05d1eff6b024d2
revoke all on function public.m55_r8_provider_sync_idempotency_digest_v1(uuid, text, text, text)
  from public, anon, authenticated;
-- statement 12 sha256 1d60eca9fcffdb49691f8cc692044aba1dc0a4f3862ccbd987ddfd199ff5ab23
grant execute on function public.m55_r8_provider_sync_idempotency_digest_v1(uuid, text, text, text) to service_role;
-- statement 13 sha256 5534ff2fcee5fb4082dcf3161e2ff94629876403171d296cc57c0e4b2630aab9
create or replace function public.m55_r8_snapshot_well_formed_v1(p_snapshot jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $fn$
declare
  v_req numeric;
begin
  if p_snapshot is null or jsonb_typeof(p_snapshot) <> 'object' then
    return false;
  end if;
  if not (
    p_snapshot ? 'detailsSubmitted'
    and jsonb_typeof(p_snapshot -> 'detailsSubmitted') = 'boolean'
  ) then
    return false;
  end if;
  if not (
    p_snapshot ? 'chargesEnabled'
    and jsonb_typeof(p_snapshot -> 'chargesEnabled') = 'boolean'
  ) then
    return false;
  end if;
  if not (
    p_snapshot ? 'payoutsEnabled'
    and jsonb_typeof(p_snapshot -> 'payoutsEnabled') = 'boolean'
  ) then
    return false;
  end if;
  if not (
    p_snapshot ? 'transfersCapability'
    and jsonb_typeof(p_snapshot -> 'transfersCapability') = 'string'
  ) then
    return false;
  end if;
  if (p_snapshot ->> 'transfersCapability') not in ('inactive', 'pending', 'active', 'unknown') then
    return false;
  end if;
  if not (
    p_snapshot ? 'requirementsCurrentlyDueCount'
    and jsonb_typeof(p_snapshot -> 'requirementsCurrentlyDueCount') = 'number'
  ) then
    return false;
  end if;
  v_req := (p_snapshot -> 'requirementsCurrentlyDueCount')::numeric;
  if v_req <> trunc(v_req) or v_req < 0 or v_req > 2147483647 then
    return false;
  end if;
  return true;
end;
$fn$;
-- statement 14 sha256 9ecddda11f3d5199e8b80da8fe6a5994422b43ec0f484ee0963bc000ec137c95
create or replace function public.m55_r8_snapshot_fields_green_v1(p_snapshot jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $fn$
declare
  v_req int;
begin
  if not public.m55_r8_snapshot_well_formed_v1(p_snapshot) then
    return false;
  end if;
  if (p_snapshot -> 'detailsSubmitted')::boolean is not true
     or (p_snapshot -> 'payoutsEnabled')::boolean is not true
     or (p_snapshot ->> 'transfersCapability') <> 'active' then
    return false;
  end if;
  v_req := (p_snapshot -> 'requirementsCurrentlyDueCount')::int;
  if v_req is null then
    return false;
  end if;
  if v_req = 0 then
    return true;
  end if;
  return false;
end;
$fn$;
-- statement 15 sha256 d4ee240c06ecddb5498e68742fee519ca00027244f1ea5a69bad7b81b456928c
revoke all on function public.m55_r8_snapshot_well_formed_v1(jsonb) from public, anon, authenticated;
-- statement 16 sha256 c52c413bee403ecc7c848b20c922a92a20c4fb6bb9ec0ef6c2f6dbfb1311a08f
revoke all on function public.m55_r8_snapshot_fields_green_v1(jsonb) from public, anon, authenticated;
-- statement 17 sha256 4f1083a2d1ce125457d12e70cc3744042b2d725a34eb4bf668d85631336b75fa
grant execute on function public.m55_r8_snapshot_well_formed_v1(jsonb) to service_role;
-- statement 18 sha256 fd616b4ababb7a596465a13274020e6bc0ccb055165283c2e2e310d8dc5b7b18
grant execute on function public.m55_r8_snapshot_fields_green_v1(jsonb) to service_role;
-- statement 19 sha256 633a2cc6181507ac4fb1a44842d594c5e9ee8282b3d3bd793af2e89379e7a16b
update public.m55_r8_stripe_connected_accounts_v1 as a
set provider_capability_downgrade_active = true
where a.provider_capability_downgrade_active is distinct from true
  and a.last_provider_snapshot is not null
  and not public.m55_r8_snapshot_well_formed_v1(a.last_provider_snapshot);
-- statement 20 sha256 4fa2d2e5832c4ff2c4051828fe914f1a654af16317a5ef3e65ebdc8698366340
update public.m55_r8_stripe_connected_accounts_v1 as a
set provider_capability_downgrade_active = true
where a.provider_capability_downgrade_active is distinct from true
  and a.last_provider_snapshot is not null
  and public.m55_r8_snapshot_well_formed_v1(a.last_provider_snapshot)
  and not public.m55_r8_snapshot_fields_green_v1(a.last_provider_snapshot);
-- statement 21 sha256 563b682eac3dd558d8dbc28caa26b616f8f49692ca2533d07873f131bb3e8af7
update public.m55_r8_stripe_connected_accounts_v1 as a
set provider_capability_downgrade_active = true
where a.provider_capability_downgrade_active is distinct from true
  and exists (
    select 1
    from public.m55_r8_provider_onboarding_events_v1 as e
    where e.creator_economic_identity_id = a.creator_economic_identity_id
      and e.event_type in ('PROVIDER_CAPABILITY_DOWNGRADE', 'PROVIDER_CONNECT_DEAUTHORIZED')
  );
-- statement 22 sha256 d7c88324c011a0af555792ac3e92df704bf3376c69abc6855ee095a355cedfba
update public.m55_r8_stripe_connected_accounts_v1 as a
set provider_capability_downgrade_active = true
where a.provider_capability_downgrade_active is distinct from true
  and exists (
    select 1
    from public.m55_r8_provider_onboarding_events_v1 as e
    where e.creator_economic_identity_id = a.creator_economic_identity_id
      and e.event_type = 'STRIPE_CONNECT_WEBHOOK_RECEIVED'
      and (
        coalesce(e.payload_redacted ->> 'eventType', '') = 'account.application.deauthorized'
        or coalesce(e.payload_redacted ->> 'stripeEventType', '') = 'account.application.deauthorized'
        or coalesce(e.payload_redacted ->> 'type', '') = 'account.application.deauthorized'
      )
  );
-- statement 23 sha256 ae5abf75d313ca9355b6cb854d25bf391d05f4c0a2ccdcceb1e6642be0603e92
insert into public.m55_r8_provider_onboarding_events_v1 as d (
  creator_economic_identity_id,
  event_type,
  idempotency_key,
  payload_redacted
)
select
  e.creator_economic_identity_id,
  'PROVIDER_CONNECT_DEAUTHORIZED',
  'legacy:deauth:' || e.idempotency_key,
  jsonb_build_object(
    'migratedFrom', 'STRIPE_CONNECT_WEBHOOK_RECEIVED',
    'legacyEventType', coalesce(e.payload_redacted ->> 'eventType', e.payload_redacted ->> 'stripeEventType', e.payload_redacted ->> 'type', '')
  )
from public.m55_r8_provider_onboarding_events_v1 as e
where e.event_type = 'STRIPE_CONNECT_WEBHOOK_RECEIVED'
  and (
    coalesce(e.payload_redacted ->> 'eventType', '') = 'account.application.deauthorized'
    or coalesce(e.payload_redacted ->> 'stripeEventType', '') = 'account.application.deauthorized'
    or coalesce(e.payload_redacted ->> 'type', '') = 'account.application.deauthorized'
  )
on conflict (idempotency_key) do nothing;
-- statement 24 sha256 05c29a00457e18391d7fa4b1cf98209191117648be711a3ef6b5dcdced236047
update public.m55_r8_stripe_connected_accounts_v1 as a
set provider_capability_downgrade_active = true
where a.provider_capability_downgrade_active is distinct from true
  and a.last_provider_snapshot is not null
  and public.m55_r8_snapshot_fields_green_v1(a.last_provider_snapshot)
  and not exists (
    select 1
    from public.m55_r8_provider_onboarding_events_v1 as e
    where e.creator_economic_identity_id = a.creator_economic_identity_id
      and e.event_type = 'PROVIDER_SNAPSHOT_SYNCED'
      and e.idempotency_key like 'sync:prove:%'
  );
-- statement 25 sha256 5b0370cb8b3f23116f04917c7d259687a825ccb47aaff70329be40cf306d9595
update public.m55_r8_stripe_connected_accounts_v1 as a
set provider_capability_transition_observed_at = coalesce(a.last_synced_at, a.created_at, now())
where a.provider_capability_downgrade_active = true
  and a.provider_capability_transition_observed_at is null;
-- statement 26 sha256 780a5277ebf49b229f14caecb92ea8e5201e720c0da12dbb2bc34d61f5930f51
-- Lock hierarchy (shared with R7 issue/rotate): creator profile row, then connected account.
-- FOR NO KEY UPDATE serializes with R7 FOR UPDATE without blocking FK KEY SHARE from our own event insert.
-- Event INSERT otherwise takes FOR KEY SHARE on m55_creator_profiles after the account row lock and deadlocks (40P01).
create or replace function public.m55_r8_lock_profile_row_before_provider_account_v1(
  p_creator_economic_identity_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if p_creator_economic_identity_id is null then
    raise exception 'INVALID_INPUT';
  end if;
  perform 1
  from public.m55_creator_profiles as p
  where p.economic_identity_id = p_creator_economic_identity_id
  for no key update;
end;
$fn$;
-- statement 27 sha256 9a33733284dcd4fbf99cf93072f465582fc98d8eed2a7d441579a4f9cfc9bc35
revoke all on function public.m55_r8_lock_profile_row_before_provider_account_v1(uuid) from public, anon, authenticated;
-- statement 28 sha256 4772c8f701d98f857992b876710aba4e6a5ba43e7929f9cd2dcfbf0406453ac5
grant execute on function public.m55_r8_lock_profile_row_before_provider_account_v1(uuid) to service_role;
-- statement 29 sha256 90ab9acf81e3acdef2e12cd0f6b380866c4792fe8754e8bc81eea7be43057c49
create or replace function public.m55_r8_provider_sync_reserve_v1(
  p_creator_economic_identity_id uuid,
  p_stripe_account_id text,
  p_operation_kind text,
  p_idempotency_key text,
  p_bypass_identity_rate_limit boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_account record;
  v_digest text;
  v_existing record;
  v_pending record;
  v_generation bigint;
  v_op_id uuid;
  v_lease interval := interval '2 minutes';
  v_lease_expires timestamptz;
  v_rate_window interval := interval '5 seconds';
begin
  if p_creator_economic_identity_id is null
     or p_stripe_account_id is null
     or btrim(p_stripe_account_id) = ''
     or p_operation_kind is null
     or p_idempotency_key is null
     or length(p_idempotency_key) < 8
     or length(p_idempotency_key) > 256 then
    raise exception 'INVALID_INPUT';
  end if;

  if p_operation_kind not in ('CREATOR_POST', 'WEBHOOK', 'SESSION_RETURN', 'CAPABILITY_DOWNGRADE') then
    raise exception 'INVALID_INPUT';
  end if;

  v_digest := public.m55_r8_provider_sync_idempotency_digest_v1(
    p_creator_economic_identity_id,
    p_stripe_account_id,
    p_operation_kind,
    p_idempotency_key
  );

  perform public.m55_r8_lock_profile_row_before_provider_account_v1(p_creator_economic_identity_id);

  select *
  into v_account
  from public.m55_r8_stripe_connected_accounts_v1 as a
  where a.creator_economic_identity_id = p_creator_economic_identity_id
  for update;

  if not found or v_account.stripe_account_id is distinct from p_stripe_account_id then
    raise exception 'PROVIDER_ACCOUNT_BINDING_CONFLICT';
  end if;

  select *
  into v_existing
  from public.m55_r8_provider_snapshot_sync_operations_v1 as o
  where o.creator_economic_identity_id = p_creator_economic_identity_id
    and o.idempotency_digest = v_digest;

  if v_existing.id is not null and v_existing.status = 'COMPLETED' then
    if v_existing.stripe_account_id is distinct from p_stripe_account_id then
      raise exception 'PROVIDER_ACCOUNT_BINDING_CONFLICT';
    end if;
    return jsonb_build_object(
      'result', 'DUPLICATE_COMPLETED',
      'operationId', v_existing.id,
      'operationGeneration', v_existing.operation_generation,
      'outcome', v_existing.outcome
    );
  end if;

  update public.m55_r8_provider_snapshot_sync_operations_v1 as o
  set status = 'FAILED', completed_at = now(), error_code = 'LEASE_EXPIRED'
  where o.creator_economic_identity_id = p_creator_economic_identity_id
    and o.status = 'PENDING'
    and o.lease_expires_at < now();

  if not coalesce(p_bypass_identity_rate_limit, false)
     and p_operation_kind <> 'CAPABILITY_DOWNGRADE' then
    if exists (
      select 1
      from public.m55_r8_provider_snapshot_sync_operations_v1 as o
      where o.creator_economic_identity_id = p_creator_economic_identity_id
        and o.reserved_at > now() - v_rate_window
    ) then
      return jsonb_build_object('result', 'RATE_LIMITED');
    end if;
  end if;

  select *
  into v_pending
  from public.m55_r8_provider_snapshot_sync_operations_v1 as o
  where o.creator_economic_identity_id = p_creator_economic_identity_id
    and o.status = 'PENDING'
    and o.lease_expires_at >= now()
    and o.idempotency_digest is distinct from v_digest
  limit 1;

  if v_pending.id is not null then
    return jsonb_build_object('result', 'CONFLICT_PENDING', 'operationId', v_pending.id);
  end if;

  if v_existing.id is not null and v_existing.status = 'PENDING' and v_existing.lease_expires_at >= now() then
    if v_existing.operation_generation is distinct from v_account.provider_sync_fence_generation then
      raise exception 'PROVIDER_SYNC_FENCE_MISMATCH';
    end if;
    return jsonb_build_object(
      'result', 'DUPLICATE_PENDING',
      'operationId', v_existing.id,
      'operationGeneration', v_existing.operation_generation,
      'leaseExpiresAt', v_existing.lease_expires_at
    );
  end if;

  v_lease_expires := now() + v_lease;

  update public.m55_r8_stripe_connected_accounts_v1 as a
  set provider_sync_fence_generation = a.provider_sync_fence_generation + 1
  where a.creator_economic_identity_id = p_creator_economic_identity_id
  returning a.provider_sync_fence_generation into v_generation;

  if v_existing.id is not null then
    update public.m55_r8_provider_snapshot_sync_operations_v1 as o
    set
      stripe_account_id = p_stripe_account_id,
      operation_kind = p_operation_kind,
      operation_generation = v_generation,
      status = 'PENDING',
      lease_expires_at = v_lease_expires,
      reserved_at = now(),
      completed_at = null,
      outcome = null,
      error_code = null,
      observation_started_at = null,
      observation_completed_at = null
    where o.id = v_existing.id
    returning o.id into v_op_id;
  else
    insert into public.m55_r8_provider_snapshot_sync_operations_v1 (
      creator_economic_identity_id,
      stripe_account_id,
      operation_kind,
      idempotency_digest,
      operation_generation,
      status,
      lease_expires_at
    ) values (
      p_creator_economic_identity_id,
      p_stripe_account_id,
      p_operation_kind,
      v_digest,
      v_generation,
      'PENDING',
      v_lease_expires
    )
    returning id into v_op_id;
  end if;

  return jsonb_build_object(
    'result', 'RESERVED',
    'operationId', v_op_id,
    'operationGeneration', v_generation,
    'leaseExpiresAt', v_lease_expires
  );
end;
$fn$;
-- statement 30 sha256 bc48c951d04e4fcf8074aa48bd8e5b4a64bb3054f016e4b35975ef97657fb212
revoke all on function public.m55_r8_provider_sync_reserve_v1(uuid, text, text, text, boolean)
  from public, anon, authenticated;
-- statement 31 sha256 fc41331e28861e23a8288267b5f8e54d761e7c199041ba36128b8ddecb401e79
grant execute on function public.m55_r8_provider_sync_reserve_v1(uuid, text, text, text, boolean) to service_role;
-- statement 32 sha256 2c8c6226f3af1ff1f9c34747aed8b84af1863c47a40b6a87917ecf7bbede8157
create or replace function public.m55_r8_provider_sync_finalize_v1(
  p_operation_id uuid,
  p_operation_generation bigint,
  p_link_state text,
  p_snapshot jsonb,
  p_observation_started_at timestamptz,
  p_observation_completed_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_op record;
  v_account record;
  v_economic_id uuid;
  v_prev_fingerprint text;
  v_next_fingerprint text;
  v_outcome text;
  v_green boolean;
  v_max_skew interval := interval '60 seconds';
  v_deauth_unrecovered boolean;
  v_downgrade_before boolean;
  v_downgrade_after boolean;
  v_recovery_recorded boolean;
begin
  if p_operation_id is null or p_operation_generation is null
     or p_link_state is null or p_snapshot is null
     or p_observation_started_at is null or p_observation_completed_at is null then
    raise exception 'INVALID_INPUT';
  end if;

  if p_observation_completed_at < p_observation_started_at then
    raise exception 'PROVIDER_OBSERVATION_INVALID';
  end if;

  if p_observation_completed_at > now() + v_max_skew
     or p_observation_started_at > now() + v_max_skew then
    raise exception 'PROVIDER_OBSERVATION_FUTURE';
  end if;

  select o.creator_economic_identity_id
  into v_economic_id
  from public.m55_r8_provider_snapshot_sync_operations_v1 as o
  where o.id = p_operation_id;

  if not found then
    raise exception 'PROVIDER_SYNC_OPERATION_NOT_FOUND';
  end if;

  perform public.m55_r8_lock_profile_row_before_provider_account_v1(v_economic_id);

  select *
  into v_account
  from public.m55_r8_stripe_connected_accounts_v1 as a
  where a.creator_economic_identity_id = v_economic_id
  for update;

  select *
  into v_op
  from public.m55_r8_provider_snapshot_sync_operations_v1 as o
  where o.id = p_operation_id
  for update;

  if v_op.status <> 'PENDING'
     or v_op.operation_generation <> p_operation_generation
     or v_op.lease_expires_at < now() then
    raise exception 'PROVIDER_SYNC_OPERATION_STALE';
  end if;

  if v_account.stripe_account_id is distinct from v_op.stripe_account_id then
    raise exception 'PROVIDER_ACCOUNT_BINDING_CONFLICT';
  end if;

  if v_account.provider_sync_fence_generation <> v_op.operation_generation then
    raise exception 'PROVIDER_SYNC_FENCE_MISMATCH';
  end if;

  if v_account.provider_capability_downgrade_active
     and (
       v_account.provider_capability_transition_observed_at is null
       or p_observation_completed_at <= v_account.provider_capability_transition_observed_at
     ) then
    raise exception 'PROVIDER_CAPABILITY_DOWNGRADE_FENCED';
  end if;

  if v_account.last_synced_at is not null and p_observation_completed_at <= v_account.last_synced_at then
    raise exception 'PROVIDER_OBSERVATION_STALE';
  end if;

  if not public.m55_r8_snapshot_well_formed_v1(p_snapshot) then
    raise exception 'PROVIDER_SNAPSHOT_MALFORMED';
  end if;

  v_green := public.m55_r8_snapshot_fields_green_v1(p_snapshot);

  if v_green and p_link_state is distinct from 'PAYOUTS_CAPABILITY_ACTIVE' then
    raise exception 'PROVIDER_LINK_STATE_MISMATCH';
  end if;
  if not v_green and p_link_state = 'PAYOUTS_CAPABILITY_ACTIVE' then
    raise exception 'PROVIDER_LINK_STATE_MISMATCH';
  end if;

  v_downgrade_before := v_account.provider_capability_downgrade_active;

  select exists (
    select 1
    from public.m55_r8_provider_onboarding_events_v1 as e
    where e.creator_economic_identity_id = v_op.creator_economic_identity_id
      and e.event_type = 'PROVIDER_CONNECT_DEAUTHORIZED'
  )
  into v_deauth_unrecovered;

  v_prev_fingerprint := coalesce(v_account.last_provider_snapshot::text, '');
  v_next_fingerprint := p_snapshot::text;

  if v_prev_fingerprint = v_next_fingerprint
     and v_account.last_synced_at is not distinct from p_observation_completed_at
     and v_account.link_state = p_link_state then
    v_outcome := 'NOOP_UNCHANGED';
  else
    v_outcome := 'SYNCED';
    update public.m55_r8_stripe_connected_accounts_v1 as a
    set
      link_state = p_link_state,
      last_provider_snapshot = p_snapshot,
      last_synced_at = p_observation_completed_at,
      last_error_code = null,
      provider_capability_downgrade_active = case
        when v_green
          and a.provider_capability_downgrade_active
          and a.provider_capability_transition_observed_at is not null
          and p_observation_completed_at > a.provider_capability_transition_observed_at
          and not exists (
            select 1
            from public.m55_r8_provider_onboarding_events_v1 as e
            where e.creator_economic_identity_id = v_op.creator_economic_identity_id
              and e.event_type = 'PROVIDER_CONNECT_DEAUTHORIZED'
              and not exists (
                select 1
                from public.m55_r8_provider_onboarding_events_v1 as r
                where r.creator_economic_identity_id = e.creator_economic_identity_id
                  and r.event_type = 'PROVIDER_CAPABILITY_RECOVERY'
                  and r.created_at > e.created_at
              )
          )
        then false
        when not v_green then true
        else a.provider_capability_downgrade_active
      end,
      provider_capability_transition_observed_at = case
        when not v_green then p_observation_completed_at
        when v_green
          and a.provider_capability_downgrade_active
          and p_observation_completed_at > coalesce(a.provider_capability_transition_observed_at, '-infinity'::timestamptz)
        then p_observation_completed_at
        else a.provider_capability_transition_observed_at
      end,
      updated_at = p_observation_completed_at
    where a.creator_economic_identity_id = v_op.creator_economic_identity_id;
  end if;

  select a.provider_capability_downgrade_active
  into v_downgrade_after
  from public.m55_r8_stripe_connected_accounts_v1 as a
  where a.creator_economic_identity_id = v_op.creator_economic_identity_id;

  v_recovery_recorded :=
    v_green
    and v_downgrade_before is true
    and v_downgrade_after is false
    and not coalesce(v_deauth_unrecovered, false);

  if not v_green and v_outcome <> 'NOOP_UNCHANGED' then
    insert into public.m55_r8_provider_onboarding_events_v1 (
      creator_economic_identity_id,
      event_type,
      idempotency_key,
      payload_redacted
    ) values (
      v_op.creator_economic_identity_id,
      'PROVIDER_CAPABILITY_DOWNGRADE',
      'downgrade:atomic:' || v_op.idempotency_digest,
      jsonb_build_object('observedAt', p_observation_completed_at, 'operationId', v_op.id::text)
    )
    on conflict (idempotency_key) do nothing;
  elsif v_recovery_recorded then
    insert into public.m55_r8_provider_onboarding_events_v1 (
      creator_economic_identity_id,
      event_type,
      idempotency_key,
      payload_redacted
    ) values (
      v_op.creator_economic_identity_id,
      'PROVIDER_CAPABILITY_RECOVERY',
      'recovery:atomic:' || v_op.idempotency_digest,
      jsonb_build_object('observedAt', p_observation_completed_at, 'operationId', v_op.id::text)
    )
    on conflict (idempotency_key) do nothing;
  end if;

  insert into public.m55_r8_provider_onboarding_events_v1 (
    creator_economic_identity_id,
    event_type,
    idempotency_key,
    payload_redacted
  ) values (
    v_op.creator_economic_identity_id,
    'PROVIDER_SNAPSHOT_SYNCED',
    'sync:prove:' || v_op.idempotency_digest,
    jsonb_build_object(
      'outcome', v_outcome,
      'linkState', p_link_state,
      'observedAt', p_observation_completed_at,
      'operationGeneration', v_op.operation_generation
    )
  )
  on conflict (idempotency_key) do nothing;

  update public.m55_r8_provider_snapshot_sync_operations_v1 as o
  set
    status = 'COMPLETED',
    completed_at = now(),
    outcome = v_outcome,
    observation_started_at = p_observation_started_at,
    observation_completed_at = p_observation_completed_at
  where o.id = p_operation_id;

  return jsonb_build_object('result', 'COMPLETED', 'outcome', v_outcome);
end;
$fn$;
-- statement 33 sha256 be53af52b7fb5480d15a6365641d3b889a1b1e38bd3d7d2cc8442e4252f802eb
revoke all on function public.m55_r8_provider_sync_finalize_v1(uuid, bigint, text, jsonb, timestamptz, timestamptz)
  from public, anon, authenticated;
-- statement 34 sha256 ed5231c8ee0b38f32492482e297a22e8024f4043238493924c47f5d859179e11
grant execute on function public.m55_r8_provider_sync_finalize_v1(uuid, bigint, text, jsonb, timestamptz, timestamptz) to service_role;
-- statement 35 sha256 c1f85a4de940f490eaa4528454fef5b99d2e695769e515cba967fab90c55f550
create or replace function public.m55_r8_provider_sync_fail_v1(
  p_operation_id uuid,
  p_operation_generation bigint,
  p_error_code text
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_economic_id uuid;
  v_rows int;
begin
  select o.creator_economic_identity_id
  into v_economic_id
  from public.m55_r8_provider_snapshot_sync_operations_v1 as o
  where o.id = p_operation_id;

  if not found then
    raise exception 'PROVIDER_SYNC_OPERATION_NOT_FOUND';
  end if;

  perform public.m55_r8_lock_profile_row_before_provider_account_v1(v_economic_id);

  perform 1
  from public.m55_r8_stripe_connected_accounts_v1 as a
  where a.creator_economic_identity_id = v_economic_id
  for update;

  update public.m55_r8_provider_snapshot_sync_operations_v1 as o
  set status = 'FAILED', completed_at = now(), error_code = left(coalesce(p_error_code, 'FAILED'), 64)
  where o.id = p_operation_id
    and o.operation_generation = p_operation_generation
    and o.status = 'PENDING'
    and o.creator_economic_identity_id = v_economic_id
    and o.operation_generation = (
      select a.provider_sync_fence_generation
      from public.m55_r8_stripe_connected_accounts_v1 as a
      where a.creator_economic_identity_id = v_economic_id
    );

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'PROVIDER_SYNC_OPERATION_STALE';
  end if;
end;
$fn$;
-- statement 36 sha256 208cfe19bb946d264ed5b4d54f02a4bb16f8cf5db18baeaab5a6d6e6bbfe21e5
revoke all on function public.m55_r8_provider_sync_fail_v1(uuid, bigint, text)
  from public, anon, authenticated;
-- statement 37 sha256 c27148ac0535883b310d230bfa4bb04ad0c7b20bf415b7afccccd49ef6198eda
grant execute on function public.m55_r8_provider_sync_fail_v1(uuid, bigint, text) to service_role;
-- statement 38 sha256 8fce8d98e72de8f8884e1e6142327842ba8027311c2cce302726eff7822de9c1
drop function if exists public.m55_r8_provider_webhook_persist_v1(uuid, text, text, jsonb, boolean, text, timestamptz, text);
-- statement 39 sha256 0fd147c8eaf2c5c8b685a24d641a968ab3e1e9f2be15609fd265ff9646ec4241
create or replace function public.m55_r8_provider_webhook_persist_v1(
  p_creator_economic_identity_id uuid,
  p_stripe_account_id text,
  p_receipt_idempotency_key text,
  p_receipt_payload jsonb,
  p_record_downgrade boolean,
  p_downgrade_idempotency_key text,
  p_downgrade_observed_at timestamptz,
  p_event_type text,
  p_stripe_event_id text,
  p_event_created_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_account record;
  v_downgrade_digest text;
  v_receipt_duplicate boolean := false;
  v_downgrade_duplicate boolean := false;
  v_downgrade_superseded boolean := false;
  v_receipt_inserted uuid;
begin
  if p_creator_economic_identity_id is null
     or p_stripe_account_id is null
     or p_receipt_idempotency_key is null then
    raise exception 'INVALID_INPUT';
  end if;

  perform public.m55_r8_lock_profile_row_before_provider_account_v1(p_creator_economic_identity_id);

  select *
  into v_account
  from public.m55_r8_stripe_connected_accounts_v1 as a
  where a.creator_economic_identity_id = p_creator_economic_identity_id
  for update;

  if not found or v_account.stripe_account_id is distinct from p_stripe_account_id then
    raise exception 'PROVIDER_ACCOUNT_BINDING_CONFLICT';
  end if;

  insert into public.m55_r8_provider_onboarding_events_v1 (
    creator_economic_identity_id,
    event_type,
    idempotency_key,
    payload_redacted
  ) values (
    p_creator_economic_identity_id,
    'STRIPE_CONNECT_WEBHOOK_RECEIVED',
    p_receipt_idempotency_key,
    coalesce(p_receipt_payload, '{}'::jsonb)
  )
  on conflict (idempotency_key) do nothing
  returning id into v_receipt_inserted;

  v_receipt_duplicate := v_receipt_inserted is null;

  if coalesce(p_event_type, '') <> 'account.application.deauthorized' then
    if p_stripe_event_id is not null
       and btrim(p_stripe_event_id) ~ '^evt_[A-Za-z0-9_]{4,}$' then
      if exists (
        select 1
        from public.m55_r8_provider_snapshot_sync_operations_v1 as o
        where o.creator_economic_identity_id = p_creator_economic_identity_id
          and o.stripe_account_id = p_stripe_account_id
          and o.status = 'COMPLETED'
          and o.operation_kind = 'WEBHOOK'
          and o.idempotency_digest = public.m55_r8_provider_sync_idempotency_digest_v1(
            p_creator_economic_identity_id,
            p_stripe_account_id,
            'WEBHOOK',
            'webhook:' || btrim(p_stripe_event_id)
          )
      ) then
        v_downgrade_superseded := true;
      end if;
    end if;

    -- last_synced_at is observation completion, not observation start.
    -- Skip only when the current fence-matched COMPLETED operation
    -- started strictly after this event and wrote the saved green snapshot.
    if p_event_created_at is not null
       and v_account.last_synced_at is not null
       and v_account.provider_capability_downgrade_active is false
       and public.m55_r8_snapshot_fields_green_v1(v_account.last_provider_snapshot)
       and (
         select count(*)
         from public.m55_r8_provider_snapshot_sync_operations_v1 as o
         where o.creator_economic_identity_id = p_creator_economic_identity_id
           and o.stripe_account_id = p_stripe_account_id
           and o.status = 'COMPLETED'
           and o.outcome in ('SYNCED', 'NOOP_UNCHANGED')
           and o.operation_generation = v_account.provider_sync_fence_generation
           and o.observation_started_at is not null
           and o.observation_completed_at is not null
           and o.observation_completed_at >= o.observation_started_at
           and o.observation_completed_at = v_account.last_synced_at
           and o.observation_started_at > p_event_created_at
       ) = 1 then
      v_downgrade_superseded := true;
    end if;
  end if;

  if coalesce(p_record_downgrade, false) and not v_downgrade_superseded then
    if p_downgrade_idempotency_key is null or p_downgrade_observed_at is null then
      raise exception 'INVALID_INPUT';
    end if;
    if p_downgrade_observed_at > now() + interval '60 seconds' then
      raise exception 'PROVIDER_OBSERVATION_FUTURE';
    end if;

    v_downgrade_digest := public.m55_r8_provider_sync_idempotency_digest_v1(
      p_creator_economic_identity_id,
      p_stripe_account_id,
      'CAPABILITY_DOWNGRADE',
      p_downgrade_idempotency_key
    );

    if exists (
      select 1
      from public.m55_r8_provider_onboarding_events_v1 as e
      where e.idempotency_key = 'downgrade:webhook:' || v_downgrade_digest
    ) then
      v_downgrade_duplicate := true;
    else
      update public.m55_r8_provider_snapshot_sync_operations_v1 as o
      set status = 'FAILED', completed_at = now(), error_code = 'OBSOLETED_BY_DOWNGRADE'
      where o.creator_economic_identity_id = p_creator_economic_identity_id
        and o.status = 'PENDING';

      update public.m55_r8_stripe_connected_accounts_v1 as a
      set
        provider_sync_fence_generation = a.provider_sync_fence_generation + 1,
        provider_capability_downgrade_active = true,
        provider_capability_transition_observed_at = case
          when a.provider_capability_transition_observed_at is null
            or p_downgrade_observed_at >= a.provider_capability_transition_observed_at
          then p_downgrade_observed_at
          else a.provider_capability_transition_observed_at
        end,
        updated_at = now()
      where a.creator_economic_identity_id = p_creator_economic_identity_id;

      insert into public.m55_r8_provider_onboarding_events_v1 (
        creator_economic_identity_id,
        event_type,
        idempotency_key,
        payload_redacted
      ) values (
        p_creator_economic_identity_id,
        case
          when coalesce(p_event_type, '') = 'account.application.deauthorized'
          then 'PROVIDER_CONNECT_DEAUTHORIZED'
          else 'PROVIDER_CAPABILITY_DOWNGRADE'
        end,
        'downgrade:webhook:' || v_downgrade_digest,
        jsonb_build_object('observedAt', p_downgrade_observed_at, 'stripeEventType', coalesce(p_event_type, ''))
      )
      on conflict (idempotency_key) do nothing;
    end if;
  end if;

  return jsonb_build_object(
    'result', 'PERSISTED',
    'receiptDuplicate', v_receipt_duplicate,
    'downgradeDuplicate', v_downgrade_duplicate,
    'downgradeSuperseded', v_downgrade_superseded
  );
end;
$fn$;
-- statement 40 sha256 44df7fb41432fa8b4d04927391d8833b4324877ec80bbe3c4c58eee3ce51faf1
revoke all on function public.m55_r8_provider_webhook_persist_v1(uuid, text, text, jsonb, boolean, text, timestamptz, text, text, timestamptz)
  from public, anon, authenticated;
-- statement 41 sha256 f83a9113f3c04ce8696a9bf598a8cbe1ad4b75adbae7b718a71b62bde6e5cf6f
grant execute on function public.m55_r8_provider_webhook_persist_v1(uuid, text, text, jsonb, boolean, text, timestamptz, text, text, timestamptz) to service_role;

DO $$
BEGIN
  IF to_regprocedure('public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_P2_SYNC_RESERVE_MISSING';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_referral_readiness_met_v1'
  ) THEN
    RAISE EXCEPTION 'HOLD_P3_READINESS_RPC_PRESENT';
  END IF;
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261120181000') THEN
    RAISE EXCEPTION 'HOLD_P3_HISTORY_PRESENT';
  END IF;
END $$;

DO $$
DECLARE
  issue_md5 text;
  rotate_md5 text;
BEGIN
  SELECT md5(pg_get_functiondef(to_regprocedure('public.m55_r7_creator_referral_issue_or_get_v1(uuid,uuid,uuid,text)'))) INTO issue_md5;
  SELECT md5(pg_get_functiondef(to_regprocedure('public.m55_r7_creator_referral_rotate_v1(uuid,uuid,uuid,uuid,text)'))) INTO rotate_md5;
  IF issue_md5 IS DISTINCT FROM current_setting('m55.r8.wave.r7_issue_def_md5', true) THEN
    RAISE EXCEPTION 'HOLD_R7_ISSUE_DEFINITION_CHANGED';
  END IF;
  IF rotate_md5 IS DISTINCT FROM current_setting('m55.r8.wave.r7_rotate_def_md5', true) THEN
    RAISE EXCEPTION 'HOLD_R7_ROTATE_DEFINITION_CHANGED';
  END IF;
END $$;

INSERT INTO supabase_migrations.schema_migrations (version, statements, name)
VALUES (
  '20261120180000',
  ARRAY[
    '-- M55 R8 — Provider atomic snapshot sync reservation / finalize (forward-only; LOCAL file until Human apply GO).
-- No Stripe network I/O inside transactions. service_role-only RPCs.

create extension if not exists pgcrypto'::text,
    'grant execute on function extensions.digest(bytea, text) to service_role'::text,
    'alter table public.m55_r8_stripe_connected_accounts_v1
  add column if not exists provider_sync_fence_generation bigint not null default 0
    check (provider_sync_fence_generation >= 0),
  add column if not exists provider_capability_downgrade_active boolean not null default false,
  add column if not exists provider_capability_transition_observed_at timestamptz null'::text,
    'create table if not exists public.m55_r8_provider_snapshot_sync_operations_v1 (
  id uuid primary key default gen_random_uuid(),
  creator_economic_identity_id uuid not null
    references public.m55_creator_profiles (economic_identity_id) on delete restrict,
  stripe_account_id text not null,
  operation_kind text not null
    check (operation_kind in (''CREATOR_POST'', ''WEBHOOK'', ''SESSION_RETURN'', ''CAPABILITY_DOWNGRADE'')),
  idempotency_digest text not null,
  operation_generation bigint not null check (operation_generation > 0),
  status text not null default ''PENDING''
    check (status in (''PENDING'', ''COMPLETED'', ''FAILED'')),
  lease_expires_at timestamptz not null,
  reserved_at timestamptz not null default now(),
  completed_at timestamptz null,
  outcome text null check (outcome is null or outcome in (''SYNCED'', ''NOOP_UNCHANGED'')),
  error_code text null,
  observation_started_at timestamptz null,
  observation_completed_at timestamptz null,
  constraint m55_r8_provider_sync_scoped_idempotency unique (creator_economic_identity_id, idempotency_digest)
)'::text,
    'create index if not exists m55_r8_provider_sync_ops_economic_reserved_idx
  on public.m55_r8_provider_snapshot_sync_operations_v1 (creator_economic_identity_id, reserved_at desc)'::text,
    'create index if not exists m55_r8_provider_sync_ops_economic_status_idx
  on public.m55_r8_provider_snapshot_sync_operations_v1 (creator_economic_identity_id, status)
  where status = ''PENDING'''::text,
    'alter table public.m55_r8_provider_snapshot_sync_operations_v1 enable row level security'::text,
    'revoke all on public.m55_r8_provider_snapshot_sync_operations_v1 from public, anon, authenticated'::text,
    'grant all on public.m55_r8_provider_snapshot_sync_operations_v1 to service_role'::text,
    'create or replace function public.m55_r8_provider_sync_idempotency_digest_v1(
  p_creator_economic_identity_id uuid,
  p_stripe_account_id text,
  p_operation_kind text,
  p_idempotency_key text
)
returns text
language sql
immutable
set search_path = ''''
as $$
  select encode(
    extensions.digest(
      convert_to(
        coalesce(p_creator_economic_identity_id::text, '''') || ''|'' ||
        coalesce(p_stripe_account_id, '''') || ''|'' ||
        coalesce(p_operation_kind, '''') || ''|'' ||
        coalesce(p_idempotency_key, ''''),
        ''UTF8''
      ),
      ''sha256''
    ),
    ''hex''
  );
$$'::text,
    'revoke all on function public.m55_r8_provider_sync_idempotency_digest_v1(uuid, text, text, text)
  from public, anon, authenticated'::text,
    'grant execute on function public.m55_r8_provider_sync_idempotency_digest_v1(uuid, text, text, text) to service_role'::text,
    'create or replace function public.m55_r8_snapshot_well_formed_v1(p_snapshot jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''''
as $fn$
declare
  v_req numeric;
begin
  if p_snapshot is null or jsonb_typeof(p_snapshot) <> ''object'' then
    return false;
  end if;
  if not (
    p_snapshot ? ''detailsSubmitted''
    and jsonb_typeof(p_snapshot -> ''detailsSubmitted'') = ''boolean''
  ) then
    return false;
  end if;
  if not (
    p_snapshot ? ''chargesEnabled''
    and jsonb_typeof(p_snapshot -> ''chargesEnabled'') = ''boolean''
  ) then
    return false;
  end if;
  if not (
    p_snapshot ? ''payoutsEnabled''
    and jsonb_typeof(p_snapshot -> ''payoutsEnabled'') = ''boolean''
  ) then
    return false;
  end if;
  if not (
    p_snapshot ? ''transfersCapability''
    and jsonb_typeof(p_snapshot -> ''transfersCapability'') = ''string''
  ) then
    return false;
  end if;
  if (p_snapshot ->> ''transfersCapability'') not in (''inactive'', ''pending'', ''active'', ''unknown'') then
    return false;
  end if;
  if not (
    p_snapshot ? ''requirementsCurrentlyDueCount''
    and jsonb_typeof(p_snapshot -> ''requirementsCurrentlyDueCount'') = ''number''
  ) then
    return false;
  end if;
  v_req := (p_snapshot -> ''requirementsCurrentlyDueCount'')::numeric;
  if v_req <> trunc(v_req) or v_req < 0 or v_req > 2147483647 then
    return false;
  end if;
  return true;
end;
$fn$'::text,
    'create or replace function public.m55_r8_snapshot_fields_green_v1(p_snapshot jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''''
as $fn$
declare
  v_req int;
begin
  if not public.m55_r8_snapshot_well_formed_v1(p_snapshot) then
    return false;
  end if;
  if (p_snapshot -> ''detailsSubmitted'')::boolean is not true
     or (p_snapshot -> ''payoutsEnabled'')::boolean is not true
     or (p_snapshot ->> ''transfersCapability'') <> ''active'' then
    return false;
  end if;
  v_req := (p_snapshot -> ''requirementsCurrentlyDueCount'')::int;
  if v_req is null then
    return false;
  end if;
  if v_req = 0 then
    return true;
  end if;
  return false;
end;
$fn$'::text,
    'revoke all on function public.m55_r8_snapshot_well_formed_v1(jsonb) from public, anon, authenticated'::text,
    'revoke all on function public.m55_r8_snapshot_fields_green_v1(jsonb) from public, anon, authenticated'::text,
    'grant execute on function public.m55_r8_snapshot_well_formed_v1(jsonb) to service_role'::text,
    'grant execute on function public.m55_r8_snapshot_fields_green_v1(jsonb) to service_role'::text,
    'update public.m55_r8_stripe_connected_accounts_v1 as a
set provider_capability_downgrade_active = true
where a.provider_capability_downgrade_active is distinct from true
  and a.last_provider_snapshot is not null
  and not public.m55_r8_snapshot_well_formed_v1(a.last_provider_snapshot)'::text,
    'update public.m55_r8_stripe_connected_accounts_v1 as a
set provider_capability_downgrade_active = true
where a.provider_capability_downgrade_active is distinct from true
  and a.last_provider_snapshot is not null
  and public.m55_r8_snapshot_well_formed_v1(a.last_provider_snapshot)
  and not public.m55_r8_snapshot_fields_green_v1(a.last_provider_snapshot)'::text,
    'update public.m55_r8_stripe_connected_accounts_v1 as a
set provider_capability_downgrade_active = true
where a.provider_capability_downgrade_active is distinct from true
  and exists (
    select 1
    from public.m55_r8_provider_onboarding_events_v1 as e
    where e.creator_economic_identity_id = a.creator_economic_identity_id
      and e.event_type in (''PROVIDER_CAPABILITY_DOWNGRADE'', ''PROVIDER_CONNECT_DEAUTHORIZED'')
  )'::text,
    'update public.m55_r8_stripe_connected_accounts_v1 as a
set provider_capability_downgrade_active = true
where a.provider_capability_downgrade_active is distinct from true
  and exists (
    select 1
    from public.m55_r8_provider_onboarding_events_v1 as e
    where e.creator_economic_identity_id = a.creator_economic_identity_id
      and e.event_type = ''STRIPE_CONNECT_WEBHOOK_RECEIVED''
      and (
        coalesce(e.payload_redacted ->> ''eventType'', '''') = ''account.application.deauthorized''
        or coalesce(e.payload_redacted ->> ''stripeEventType'', '''') = ''account.application.deauthorized''
        or coalesce(e.payload_redacted ->> ''type'', '''') = ''account.application.deauthorized''
      )
  )'::text,
    'insert into public.m55_r8_provider_onboarding_events_v1 as d (
  creator_economic_identity_id,
  event_type,
  idempotency_key,
  payload_redacted
)
select
  e.creator_economic_identity_id,
  ''PROVIDER_CONNECT_DEAUTHORIZED'',
  ''legacy:deauth:'' || e.idempotency_key,
  jsonb_build_object(
    ''migratedFrom'', ''STRIPE_CONNECT_WEBHOOK_RECEIVED'',
    ''legacyEventType'', coalesce(e.payload_redacted ->> ''eventType'', e.payload_redacted ->> ''stripeEventType'', e.payload_redacted ->> ''type'', '''')
  )
from public.m55_r8_provider_onboarding_events_v1 as e
where e.event_type = ''STRIPE_CONNECT_WEBHOOK_RECEIVED''
  and (
    coalesce(e.payload_redacted ->> ''eventType'', '''') = ''account.application.deauthorized''
    or coalesce(e.payload_redacted ->> ''stripeEventType'', '''') = ''account.application.deauthorized''
    or coalesce(e.payload_redacted ->> ''type'', '''') = ''account.application.deauthorized''
  )
on conflict (idempotency_key) do nothing'::text,
    'update public.m55_r8_stripe_connected_accounts_v1 as a
set provider_capability_downgrade_active = true
where a.provider_capability_downgrade_active is distinct from true
  and a.last_provider_snapshot is not null
  and public.m55_r8_snapshot_fields_green_v1(a.last_provider_snapshot)
  and not exists (
    select 1
    from public.m55_r8_provider_onboarding_events_v1 as e
    where e.creator_economic_identity_id = a.creator_economic_identity_id
      and e.event_type = ''PROVIDER_SNAPSHOT_SYNCED''
      and e.idempotency_key like ''sync:prove:%''
  )'::text,
    'update public.m55_r8_stripe_connected_accounts_v1 as a
set provider_capability_transition_observed_at = coalesce(a.last_synced_at, a.created_at, now())
where a.provider_capability_downgrade_active = true
  and a.provider_capability_transition_observed_at is null'::text,
    '-- Lock hierarchy (shared with R7 issue/rotate): creator profile row, then connected account.
-- FOR NO KEY UPDATE serializes with R7 FOR UPDATE without blocking FK KEY SHARE from our own event insert.
-- Event INSERT otherwise takes FOR KEY SHARE on m55_creator_profiles after the account row lock and deadlocks (40P01).
create or replace function public.m55_r8_lock_profile_row_before_provider_account_v1(
  p_creator_economic_identity_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''''
as $fn$
begin
  if p_creator_economic_identity_id is null then
    raise exception ''INVALID_INPUT'';
  end if;
  perform 1
  from public.m55_creator_profiles as p
  where p.economic_identity_id = p_creator_economic_identity_id
  for no key update;
end;
$fn$'::text,
    'revoke all on function public.m55_r8_lock_profile_row_before_provider_account_v1(uuid) from public, anon, authenticated'::text,
    'grant execute on function public.m55_r8_lock_profile_row_before_provider_account_v1(uuid) to service_role'::text,
    'create or replace function public.m55_r8_provider_sync_reserve_v1(
  p_creator_economic_identity_id uuid,
  p_stripe_account_id text,
  p_operation_kind text,
  p_idempotency_key text,
  p_bypass_identity_rate_limit boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''''
as $fn$
declare
  v_account record;
  v_digest text;
  v_existing record;
  v_pending record;
  v_generation bigint;
  v_op_id uuid;
  v_lease interval := interval ''2 minutes'';
  v_lease_expires timestamptz;
  v_rate_window interval := interval ''5 seconds'';
begin
  if p_creator_economic_identity_id is null
     or p_stripe_account_id is null
     or btrim(p_stripe_account_id) = ''''
     or p_operation_kind is null
     or p_idempotency_key is null
     or length(p_idempotency_key) < 8
     or length(p_idempotency_key) > 256 then
    raise exception ''INVALID_INPUT'';
  end if;

  if p_operation_kind not in (''CREATOR_POST'', ''WEBHOOK'', ''SESSION_RETURN'', ''CAPABILITY_DOWNGRADE'') then
    raise exception ''INVALID_INPUT'';
  end if;

  v_digest := public.m55_r8_provider_sync_idempotency_digest_v1(
    p_creator_economic_identity_id,
    p_stripe_account_id,
    p_operation_kind,
    p_idempotency_key
  );

  perform public.m55_r8_lock_profile_row_before_provider_account_v1(p_creator_economic_identity_id);

  select *
  into v_account
  from public.m55_r8_stripe_connected_accounts_v1 as a
  where a.creator_economic_identity_id = p_creator_economic_identity_id
  for update;

  if not found or v_account.stripe_account_id is distinct from p_stripe_account_id then
    raise exception ''PROVIDER_ACCOUNT_BINDING_CONFLICT'';
  end if;

  select *
  into v_existing
  from public.m55_r8_provider_snapshot_sync_operations_v1 as o
  where o.creator_economic_identity_id = p_creator_economic_identity_id
    and o.idempotency_digest = v_digest;

  if v_existing.id is not null and v_existing.status = ''COMPLETED'' then
    if v_existing.stripe_account_id is distinct from p_stripe_account_id then
      raise exception ''PROVIDER_ACCOUNT_BINDING_CONFLICT'';
    end if;
    return jsonb_build_object(
      ''result'', ''DUPLICATE_COMPLETED'',
      ''operationId'', v_existing.id,
      ''operationGeneration'', v_existing.operation_generation,
      ''outcome'', v_existing.outcome
    );
  end if;

  update public.m55_r8_provider_snapshot_sync_operations_v1 as o
  set status = ''FAILED'', completed_at = now(), error_code = ''LEASE_EXPIRED''
  where o.creator_economic_identity_id = p_creator_economic_identity_id
    and o.status = ''PENDING''
    and o.lease_expires_at < now();

  if not coalesce(p_bypass_identity_rate_limit, false)
     and p_operation_kind <> ''CAPABILITY_DOWNGRADE'' then
    if exists (
      select 1
      from public.m55_r8_provider_snapshot_sync_operations_v1 as o
      where o.creator_economic_identity_id = p_creator_economic_identity_id
        and o.reserved_at > now() - v_rate_window
    ) then
      return jsonb_build_object(''result'', ''RATE_LIMITED'');
    end if;
  end if;

  select *
  into v_pending
  from public.m55_r8_provider_snapshot_sync_operations_v1 as o
  where o.creator_economic_identity_id = p_creator_economic_identity_id
    and o.status = ''PENDING''
    and o.lease_expires_at >= now()
    and o.idempotency_digest is distinct from v_digest
  limit 1;

  if v_pending.id is not null then
    return jsonb_build_object(''result'', ''CONFLICT_PENDING'', ''operationId'', v_pending.id);
  end if;

  if v_existing.id is not null and v_existing.status = ''PENDING'' and v_existing.lease_expires_at >= now() then
    if v_existing.operation_generation is distinct from v_account.provider_sync_fence_generation then
      raise exception ''PROVIDER_SYNC_FENCE_MISMATCH'';
    end if;
    return jsonb_build_object(
      ''result'', ''DUPLICATE_PENDING'',
      ''operationId'', v_existing.id,
      ''operationGeneration'', v_existing.operation_generation,
      ''leaseExpiresAt'', v_existing.lease_expires_at
    );
  end if;

  v_lease_expires := now() + v_lease;

  update public.m55_r8_stripe_connected_accounts_v1 as a
  set provider_sync_fence_generation = a.provider_sync_fence_generation + 1
  where a.creator_economic_identity_id = p_creator_economic_identity_id
  returning a.provider_sync_fence_generation into v_generation;

  if v_existing.id is not null then
    update public.m55_r8_provider_snapshot_sync_operations_v1 as o
    set
      stripe_account_id = p_stripe_account_id,
      operation_kind = p_operation_kind,
      operation_generation = v_generation,
      status = ''PENDING'',
      lease_expires_at = v_lease_expires,
      reserved_at = now(),
      completed_at = null,
      outcome = null,
      error_code = null,
      observation_started_at = null,
      observation_completed_at = null
    where o.id = v_existing.id
    returning o.id into v_op_id;
  else
    insert into public.m55_r8_provider_snapshot_sync_operations_v1 (
      creator_economic_identity_id,
      stripe_account_id,
      operation_kind,
      idempotency_digest,
      operation_generation,
      status,
      lease_expires_at
    ) values (
      p_creator_economic_identity_id,
      p_stripe_account_id,
      p_operation_kind,
      v_digest,
      v_generation,
      ''PENDING'',
      v_lease_expires
    )
    returning id into v_op_id;
  end if;

  return jsonb_build_object(
    ''result'', ''RESERVED'',
    ''operationId'', v_op_id,
    ''operationGeneration'', v_generation,
    ''leaseExpiresAt'', v_lease_expires
  );
end;
$fn$'::text,
    'revoke all on function public.m55_r8_provider_sync_reserve_v1(uuid, text, text, text, boolean)
  from public, anon, authenticated'::text,
    'grant execute on function public.m55_r8_provider_sync_reserve_v1(uuid, text, text, text, boolean) to service_role'::text,
    'create or replace function public.m55_r8_provider_sync_finalize_v1(
  p_operation_id uuid,
  p_operation_generation bigint,
  p_link_state text,
  p_snapshot jsonb,
  p_observation_started_at timestamptz,
  p_observation_completed_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''''
as $fn$
declare
  v_op record;
  v_account record;
  v_economic_id uuid;
  v_prev_fingerprint text;
  v_next_fingerprint text;
  v_outcome text;
  v_green boolean;
  v_max_skew interval := interval ''60 seconds'';
  v_deauth_unrecovered boolean;
  v_downgrade_before boolean;
  v_downgrade_after boolean;
  v_recovery_recorded boolean;
begin
  if p_operation_id is null or p_operation_generation is null
     or p_link_state is null or p_snapshot is null
     or p_observation_started_at is null or p_observation_completed_at is null then
    raise exception ''INVALID_INPUT'';
  end if;

  if p_observation_completed_at < p_observation_started_at then
    raise exception ''PROVIDER_OBSERVATION_INVALID'';
  end if;

  if p_observation_completed_at > now() + v_max_skew
     or p_observation_started_at > now() + v_max_skew then
    raise exception ''PROVIDER_OBSERVATION_FUTURE'';
  end if;

  select o.creator_economic_identity_id
  into v_economic_id
  from public.m55_r8_provider_snapshot_sync_operations_v1 as o
  where o.id = p_operation_id;

  if not found then
    raise exception ''PROVIDER_SYNC_OPERATION_NOT_FOUND'';
  end if;

  perform public.m55_r8_lock_profile_row_before_provider_account_v1(v_economic_id);

  select *
  into v_account
  from public.m55_r8_stripe_connected_accounts_v1 as a
  where a.creator_economic_identity_id = v_economic_id
  for update;

  select *
  into v_op
  from public.m55_r8_provider_snapshot_sync_operations_v1 as o
  where o.id = p_operation_id
  for update;

  if v_op.status <> ''PENDING''
     or v_op.operation_generation <> p_operation_generation
     or v_op.lease_expires_at < now() then
    raise exception ''PROVIDER_SYNC_OPERATION_STALE'';
  end if;

  if v_account.stripe_account_id is distinct from v_op.stripe_account_id then
    raise exception ''PROVIDER_ACCOUNT_BINDING_CONFLICT'';
  end if;

  if v_account.provider_sync_fence_generation <> v_op.operation_generation then
    raise exception ''PROVIDER_SYNC_FENCE_MISMATCH'';
  end if;

  if v_account.provider_capability_downgrade_active
     and (
       v_account.provider_capability_transition_observed_at is null
       or p_observation_completed_at <= v_account.provider_capability_transition_observed_at
     ) then
    raise exception ''PROVIDER_CAPABILITY_DOWNGRADE_FENCED'';
  end if;

  if v_account.last_synced_at is not null and p_observation_completed_at <= v_account.last_synced_at then
    raise exception ''PROVIDER_OBSERVATION_STALE'';
  end if;

  if not public.m55_r8_snapshot_well_formed_v1(p_snapshot) then
    raise exception ''PROVIDER_SNAPSHOT_MALFORMED'';
  end if;

  v_green := public.m55_r8_snapshot_fields_green_v1(p_snapshot);

  if v_green and p_link_state is distinct from ''PAYOUTS_CAPABILITY_ACTIVE'' then
    raise exception ''PROVIDER_LINK_STATE_MISMATCH'';
  end if;
  if not v_green and p_link_state = ''PAYOUTS_CAPABILITY_ACTIVE'' then
    raise exception ''PROVIDER_LINK_STATE_MISMATCH'';
  end if;

  v_downgrade_before := v_account.provider_capability_downgrade_active;

  select exists (
    select 1
    from public.m55_r8_provider_onboarding_events_v1 as e
    where e.creator_economic_identity_id = v_op.creator_economic_identity_id
      and e.event_type = ''PROVIDER_CONNECT_DEAUTHORIZED''
  )
  into v_deauth_unrecovered;

  v_prev_fingerprint := coalesce(v_account.last_provider_snapshot::text, '''');
  v_next_fingerprint := p_snapshot::text;

  if v_prev_fingerprint = v_next_fingerprint
     and v_account.last_synced_at is not distinct from p_observation_completed_at
     and v_account.link_state = p_link_state then
    v_outcome := ''NOOP_UNCHANGED'';
  else
    v_outcome := ''SYNCED'';
    update public.m55_r8_stripe_connected_accounts_v1 as a
    set
      link_state = p_link_state,
      last_provider_snapshot = p_snapshot,
      last_synced_at = p_observation_completed_at,
      last_error_code = null,
      provider_capability_downgrade_active = case
        when v_green
          and a.provider_capability_downgrade_active
          and a.provider_capability_transition_observed_at is not null
          and p_observation_completed_at > a.provider_capability_transition_observed_at
          and not exists (
            select 1
            from public.m55_r8_provider_onboarding_events_v1 as e
            where e.creator_economic_identity_id = v_op.creator_economic_identity_id
              and e.event_type = ''PROVIDER_CONNECT_DEAUTHORIZED''
              and not exists (
                select 1
                from public.m55_r8_provider_onboarding_events_v1 as r
                where r.creator_economic_identity_id = e.creator_economic_identity_id
                  and r.event_type = ''PROVIDER_CAPABILITY_RECOVERY''
                  and r.created_at > e.created_at
              )
          )
        then false
        when not v_green then true
        else a.provider_capability_downgrade_active
      end,
      provider_capability_transition_observed_at = case
        when not v_green then p_observation_completed_at
        when v_green
          and a.provider_capability_downgrade_active
          and p_observation_completed_at > coalesce(a.provider_capability_transition_observed_at, ''-infinity''::timestamptz)
        then p_observation_completed_at
        else a.provider_capability_transition_observed_at
      end,
      updated_at = p_observation_completed_at
    where a.creator_economic_identity_id = v_op.creator_economic_identity_id;
  end if;

  select a.provider_capability_downgrade_active
  into v_downgrade_after
  from public.m55_r8_stripe_connected_accounts_v1 as a
  where a.creator_economic_identity_id = v_op.creator_economic_identity_id;

  v_recovery_recorded :=
    v_green
    and v_downgrade_before is true
    and v_downgrade_after is false
    and not coalesce(v_deauth_unrecovered, false);

  if not v_green and v_outcome <> ''NOOP_UNCHANGED'' then
    insert into public.m55_r8_provider_onboarding_events_v1 (
      creator_economic_identity_id,
      event_type,
      idempotency_key,
      payload_redacted
    ) values (
      v_op.creator_economic_identity_id,
      ''PROVIDER_CAPABILITY_DOWNGRADE'',
      ''downgrade:atomic:'' || v_op.idempotency_digest,
      jsonb_build_object(''observedAt'', p_observation_completed_at, ''operationId'', v_op.id::text)
    )
    on conflict (idempotency_key) do nothing;
  elsif v_recovery_recorded then
    insert into public.m55_r8_provider_onboarding_events_v1 (
      creator_economic_identity_id,
      event_type,
      idempotency_key,
      payload_redacted
    ) values (
      v_op.creator_economic_identity_id,
      ''PROVIDER_CAPABILITY_RECOVERY'',
      ''recovery:atomic:'' || v_op.idempotency_digest,
      jsonb_build_object(''observedAt'', p_observation_completed_at, ''operationId'', v_op.id::text)
    )
    on conflict (idempotency_key) do nothing;
  end if;

  insert into public.m55_r8_provider_onboarding_events_v1 (
    creator_economic_identity_id,
    event_type,
    idempotency_key,
    payload_redacted
  ) values (
    v_op.creator_economic_identity_id,
    ''PROVIDER_SNAPSHOT_SYNCED'',
    ''sync:prove:'' || v_op.idempotency_digest,
    jsonb_build_object(
      ''outcome'', v_outcome,
      ''linkState'', p_link_state,
      ''observedAt'', p_observation_completed_at,
      ''operationGeneration'', v_op.operation_generation
    )
  )
  on conflict (idempotency_key) do nothing;

  update public.m55_r8_provider_snapshot_sync_operations_v1 as o
  set
    status = ''COMPLETED'',
    completed_at = now(),
    outcome = v_outcome,
    observation_started_at = p_observation_started_at,
    observation_completed_at = p_observation_completed_at
  where o.id = p_operation_id;

  return jsonb_build_object(''result'', ''COMPLETED'', ''outcome'', v_outcome);
end;
$fn$'::text,
    'revoke all on function public.m55_r8_provider_sync_finalize_v1(uuid, bigint, text, jsonb, timestamptz, timestamptz)
  from public, anon, authenticated'::text,
    'grant execute on function public.m55_r8_provider_sync_finalize_v1(uuid, bigint, text, jsonb, timestamptz, timestamptz) to service_role'::text,
    'create or replace function public.m55_r8_provider_sync_fail_v1(
  p_operation_id uuid,
  p_operation_generation bigint,
  p_error_code text
)
returns void
language plpgsql
security definer
set search_path = ''''
as $fn$
declare
  v_economic_id uuid;
  v_rows int;
begin
  select o.creator_economic_identity_id
  into v_economic_id
  from public.m55_r8_provider_snapshot_sync_operations_v1 as o
  where o.id = p_operation_id;

  if not found then
    raise exception ''PROVIDER_SYNC_OPERATION_NOT_FOUND'';
  end if;

  perform public.m55_r8_lock_profile_row_before_provider_account_v1(v_economic_id);

  perform 1
  from public.m55_r8_stripe_connected_accounts_v1 as a
  where a.creator_economic_identity_id = v_economic_id
  for update;

  update public.m55_r8_provider_snapshot_sync_operations_v1 as o
  set status = ''FAILED'', completed_at = now(), error_code = left(coalesce(p_error_code, ''FAILED''), 64)
  where o.id = p_operation_id
    and o.operation_generation = p_operation_generation
    and o.status = ''PENDING''
    and o.creator_economic_identity_id = v_economic_id
    and o.operation_generation = (
      select a.provider_sync_fence_generation
      from public.m55_r8_stripe_connected_accounts_v1 as a
      where a.creator_economic_identity_id = v_economic_id
    );

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception ''PROVIDER_SYNC_OPERATION_STALE'';
  end if;
end;
$fn$'::text,
    'revoke all on function public.m55_r8_provider_sync_fail_v1(uuid, bigint, text)
  from public, anon, authenticated'::text,
    'grant execute on function public.m55_r8_provider_sync_fail_v1(uuid, bigint, text) to service_role'::text,
    'drop function if exists public.m55_r8_provider_webhook_persist_v1(uuid, text, text, jsonb, boolean, text, timestamptz, text)'::text,
    'create or replace function public.m55_r8_provider_webhook_persist_v1(
  p_creator_economic_identity_id uuid,
  p_stripe_account_id text,
  p_receipt_idempotency_key text,
  p_receipt_payload jsonb,
  p_record_downgrade boolean,
  p_downgrade_idempotency_key text,
  p_downgrade_observed_at timestamptz,
  p_event_type text,
  p_stripe_event_id text,
  p_event_created_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''''
as $fn$
declare
  v_account record;
  v_downgrade_digest text;
  v_receipt_duplicate boolean := false;
  v_downgrade_duplicate boolean := false;
  v_downgrade_superseded boolean := false;
  v_receipt_inserted uuid;
begin
  if p_creator_economic_identity_id is null
     or p_stripe_account_id is null
     or p_receipt_idempotency_key is null then
    raise exception ''INVALID_INPUT'';
  end if;

  perform public.m55_r8_lock_profile_row_before_provider_account_v1(p_creator_economic_identity_id);

  select *
  into v_account
  from public.m55_r8_stripe_connected_accounts_v1 as a
  where a.creator_economic_identity_id = p_creator_economic_identity_id
  for update;

  if not found or v_account.stripe_account_id is distinct from p_stripe_account_id then
    raise exception ''PROVIDER_ACCOUNT_BINDING_CONFLICT'';
  end if;

  insert into public.m55_r8_provider_onboarding_events_v1 (
    creator_economic_identity_id,
    event_type,
    idempotency_key,
    payload_redacted
  ) values (
    p_creator_economic_identity_id,
    ''STRIPE_CONNECT_WEBHOOK_RECEIVED'',
    p_receipt_idempotency_key,
    coalesce(p_receipt_payload, ''{}''::jsonb)
  )
  on conflict (idempotency_key) do nothing
  returning id into v_receipt_inserted;

  v_receipt_duplicate := v_receipt_inserted is null;

  if coalesce(p_event_type, '''') <> ''account.application.deauthorized'' then
    if p_stripe_event_id is not null
       and btrim(p_stripe_event_id) ~ ''^evt_[A-Za-z0-9_]{4,}$'' then
      if exists (
        select 1
        from public.m55_r8_provider_snapshot_sync_operations_v1 as o
        where o.creator_economic_identity_id = p_creator_economic_identity_id
          and o.stripe_account_id = p_stripe_account_id
          and o.status = ''COMPLETED''
          and o.operation_kind = ''WEBHOOK''
          and o.idempotency_digest = public.m55_r8_provider_sync_idempotency_digest_v1(
            p_creator_economic_identity_id,
            p_stripe_account_id,
            ''WEBHOOK'',
            ''webhook:'' || btrim(p_stripe_event_id)
          )
      ) then
        v_downgrade_superseded := true;
      end if;
    end if;

    -- last_synced_at is observation completion, not observation start.
    -- Skip only when the current fence-matched COMPLETED operation
    -- started strictly after this event and wrote the saved green snapshot.
    if p_event_created_at is not null
       and v_account.last_synced_at is not null
       and v_account.provider_capability_downgrade_active is false
       and public.m55_r8_snapshot_fields_green_v1(v_account.last_provider_snapshot)
       and (
         select count(*)
         from public.m55_r8_provider_snapshot_sync_operations_v1 as o
         where o.creator_economic_identity_id = p_creator_economic_identity_id
           and o.stripe_account_id = p_stripe_account_id
           and o.status = ''COMPLETED''
           and o.outcome in (''SYNCED'', ''NOOP_UNCHANGED'')
           and o.operation_generation = v_account.provider_sync_fence_generation
           and o.observation_started_at is not null
           and o.observation_completed_at is not null
           and o.observation_completed_at >= o.observation_started_at
           and o.observation_completed_at = v_account.last_synced_at
           and o.observation_started_at > p_event_created_at
       ) = 1 then
      v_downgrade_superseded := true;
    end if;
  end if;

  if coalesce(p_record_downgrade, false) and not v_downgrade_superseded then
    if p_downgrade_idempotency_key is null or p_downgrade_observed_at is null then
      raise exception ''INVALID_INPUT'';
    end if;
    if p_downgrade_observed_at > now() + interval ''60 seconds'' then
      raise exception ''PROVIDER_OBSERVATION_FUTURE'';
    end if;

    v_downgrade_digest := public.m55_r8_provider_sync_idempotency_digest_v1(
      p_creator_economic_identity_id,
      p_stripe_account_id,
      ''CAPABILITY_DOWNGRADE'',
      p_downgrade_idempotency_key
    );

    if exists (
      select 1
      from public.m55_r8_provider_onboarding_events_v1 as e
      where e.idempotency_key = ''downgrade:webhook:'' || v_downgrade_digest
    ) then
      v_downgrade_duplicate := true;
    else
      update public.m55_r8_provider_snapshot_sync_operations_v1 as o
      set status = ''FAILED'', completed_at = now(), error_code = ''OBSOLETED_BY_DOWNGRADE''
      where o.creator_economic_identity_id = p_creator_economic_identity_id
        and o.status = ''PENDING'';

      update public.m55_r8_stripe_connected_accounts_v1 as a
      set
        provider_sync_fence_generation = a.provider_sync_fence_generation + 1,
        provider_capability_downgrade_active = true,
        provider_capability_transition_observed_at = case
          when a.provider_capability_transition_observed_at is null
            or p_downgrade_observed_at >= a.provider_capability_transition_observed_at
          then p_downgrade_observed_at
          else a.provider_capability_transition_observed_at
        end,
        updated_at = now()
      where a.creator_economic_identity_id = p_creator_economic_identity_id;

      insert into public.m55_r8_provider_onboarding_events_v1 (
        creator_economic_identity_id,
        event_type,
        idempotency_key,
        payload_redacted
      ) values (
        p_creator_economic_identity_id,
        case
          when coalesce(p_event_type, '''') = ''account.application.deauthorized''
          then ''PROVIDER_CONNECT_DEAUTHORIZED''
          else ''PROVIDER_CAPABILITY_DOWNGRADE''
        end,
        ''downgrade:webhook:'' || v_downgrade_digest,
        jsonb_build_object(''observedAt'', p_downgrade_observed_at, ''stripeEventType'', coalesce(p_event_type, ''''))
      )
      on conflict (idempotency_key) do nothing;
    end if;
  end if;

  return jsonb_build_object(
    ''result'', ''PERSISTED'',
    ''receiptDuplicate'', v_receipt_duplicate,
    ''downgradeDuplicate'', v_downgrade_duplicate,
    ''downgradeSuperseded'', v_downgrade_superseded
  );
end;
$fn$'::text,
    'revoke all on function public.m55_r8_provider_webhook_persist_v1(uuid, text, text, jsonb, boolean, text, timestamptz, text, text, timestamptz)
  from public, anon, authenticated'::text,
    'grant execute on function public.m55_r8_provider_webhook_persist_v1(uuid, text, text, jsonb, boolean, text, timestamptz, text, text, timestamptz) to service_role'::text
  ]::text[],
  'm55_r8_provider_atomic_sync_v1'
);
COMMIT;

-- READ ONLY pre-apply P3 provider operating-model gate (fail-closed) m55.r8.p3-settlement.packet.v1
-- Requires: psql -v m55_r8_provider_binding_gate=RESOLVED -v m55_r8_provider_target_ref=hsdxixvoijuujhpyxgdo -v m55_r8_p3_creator_impact_ack=AGGREGATE_REVIEWED
-- Binding must be proven out-of-band; postgres/postgres alone is not Production proof.
-- Creator impact is aggregate counts only; no row-level creator identifiers.
\set ON_ERROR_STOP on

SELECT set_config('m55.r8.provider.execution.binding_gate', :'m55_r8_provider_binding_gate', false);
SELECT set_config('m55.r8.provider.binding_evidence_ref', :'m55_r8_provider_binding_evidence_ref', false);
SELECT set_config('m55.r8.provider.target_ref', :'m55_r8_provider_target_ref', false);
SELECT set_config('m55.r8.p3.creator_impact_ack', :'m55_r8_p3_creator_impact_ack', false);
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
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261120181000') THEN
    RAISE EXCEPTION 'HOLD_P3_HISTORY_PRESENT';
  END IF;
  IF to_regprocedure('public.m55_r8_provider_referral_readiness_met_v1(uuid)') IS NOT NULL OR to_regprocedure('public.m55_r8_provider_referral_readiness_locked_v1(uuid,text,text,jsonb,timestamptz,boolean)') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_P3_READINESS_RPC_PRESENT';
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

SELECT count(*)::bigint AS stripe_row_count
  FROM public.m55_r8_stripe_connected_accounts_v1;
SELECT link_state, count(*)::bigint AS link_state_count
  FROM public.m55_r8_stripe_connected_accounts_v1
 GROUP BY link_state
 ORDER BY link_state;
SELECT payee_type, invoice_registration_status, withholding_classification, count(*)::bigint AS tax_profile_count
  FROM public.m55_r8_creator_tax_profiles_v1
 GROUP BY payee_type, invoice_registration_status, withholding_classification
 ORDER BY payee_type, invoice_registration_status, withholding_classification;
DO $$
DECLARE
  v_unsafe bigint;
  v_green_fail bigint := 0;
  r record;
  v_green boolean;
BEGIN
  SELECT count(*) INTO v_unsafe
    FROM public.m55_r8_stripe_connected_accounts_v1 a
   WHERE a.link_state IS NULL
      OR a.link_state NOT IN ('NOT_STARTED', 'ACCOUNT_STUB', 'ONBOARDING_LINK_ISSUED', 'PROVIDER_DETAILS_SUBMITTED', 'PAYOUTS_CAPABILITY_ACTIVE', 'BLOCKED', 'ERROR');
  IF v_unsafe <> 0 THEN
    RAISE EXCEPTION 'HOLD_CREATOR_OPERATING_IMPACT_REVIEW';
  END IF;
  FOR r IN
    SELECT a.last_provider_snapshot
      FROM public.m55_r8_stripe_connected_accounts_v1 a
  LOOP
    BEGIN
      v_green := public.m55_r8_snapshot_fields_green_v1(r.last_provider_snapshot);
      IF v_green IS NULL THEN
        v_green_fail := v_green_fail + 1;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_green_fail := v_green_fail + 1;
    END;
  END LOOP;
  IF v_green_fail <> 0 THEN
    RAISE EXCEPTION 'HOLD_CREATOR_OPERATING_IMPACT_REVIEW';
  END IF;
  IF current_setting('m55.r8.p3.creator_impact_ack', true) IS DISTINCT FROM 'AGGREGATE_REVIEWED' THEN
    RAISE EXCEPTION 'HOLD_CREATOR_IMPACT_ACK_REQUIRED';
  END IF;
END $$;
ROLLBACK;

-- M55 R8 P3/Settlement apply (Human-operated) m55.r8.p3-settlement.packet.v1
-- version=20261218193000 name=m55_r8_settlement_execution_schema_v1 statements=102
-- wave_lock=m55_r8_prod_settlement_batch_b_v1 sha256=47dfa7d39a8e02a3d31b9e6b2970465b82593560546ad37c8ac6d3f7b002e2c3
-- Requires psql -v m55_r8_provider_binding_gate=RESOLVED -v m55_r8_provider_target_ref=hsdxixvoijuujhpyxgdo -v m55_r8_provider_apply_go=SETTLEMENT_BATCH_B
\set ON_ERROR_STOP on
SELECT set_config('m55.r8.settlement.batch_b_sha256_expected', :'m55_r8_settlement_batch_b_sha256_expected', false);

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
  IF current_setting('m55.r8.provider.apply_go', true) IS DISTINCT FROM 'SETTLEMENT_BATCH_B' THEN
    RAISE EXCEPTION 'HOLD_APPLY_GO_MISSING_OR_MISMATCH';
  END IF;
END $$;
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '600s';

SELECT pg_advisory_xact_lock(hashtext('m55_r8_prod_settlement_batch_b_v1'));
LOCK TABLE supabase_migrations.schema_migrations IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261218193000') THEN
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
  IF current_setting('m55.r8.settlement.batch_b_sha256_expected', true)
     IS DISTINCT FROM '47dfa7d39a8e02a3d31b9e6b2970465b82593560546ad37c8ac6d3f7b002e2c3' THEN
    RAISE EXCEPTION 'HOLD_BATCH_B_SHA_PIN_MISMATCH';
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
  IF to_regclass('public.m55_r6_commission_ledger_events') IS NULL THEN
    RAISE EXCEPTION 'HOLD_R6_LEDGER_TABLE_MISSING';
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
-- statement 1 sha256 ab1667e9ca486a0a210ebb20455b26a8d1d6257a75e90815a21bd72003d0504d
-- M55 R8-B settlement execution schema v1 (canonical migration; PRE_ACTIVATION — no Stripe transfer/cash).
-- Parity source: docs/planning/M55_R8_SETTLEMENT_EXECUTION_SCHEMA_PROPOSAL_2026-10-30.sql
-- Requires: public.m55_r6_commission_ledger_events (R6). service_role-only financial writes.
-- Human batch-B GO 2026-12-18. PRODUCTION_CASH_ACTIVATION remains false until separate gates.


create table if not exists public.m55_r8_payout_batches_v1 (
  batch_id uuid primary key,
  creator_economic_identity_id uuid not null,
  cutoff_at timestamptz not null,
  idempotency_key text not null,
  locked_at timestamptz not null,
  instruction_id uuid not null,
  applicable_legal_due_at timestamptz null,
  constraint m55_r8_payout_batches_v1_idempotency_key_unique unique (idempotency_key)
);
-- statement 2 sha256 fd5ede10044e69cd0b6521539d99081fd063261f8c96b5bb50fe5804a3cae9ad
create table if not exists public.m55_r8_payout_instructions_v1 (
  instruction_id uuid primary key,
  batch_id uuid not null references public.m55_r8_payout_batches_v1 (batch_id),
  creator_economic_identity_id uuid not null,
  mode text not null check (mode in ('STANDARD_THRESHOLD', 'TAIL_FORCED', 'LEGAL_DEADLINE')),
  payout_due_at timestamptz not null,
  settlement_payable_jpy bigint not null check (settlement_payable_jpy >= 0),
  payout_processing_fee_jpy bigint not null check (payout_processing_fee_jpy >= 0),
  payout_fee_policy_version text not null,
  withholding_jpy bigint not null check (withholding_jpy >= 0),
  net_payout_jpy bigint not null check (net_payout_jpy >= 0),
  parent_instruction_id uuid null references public.m55_r8_payout_instructions_v1 (instruction_id),
  locked_at timestamptz not null,
  payout_due_reliable boolean not null default false,
  constraint m55_r8_payout_instructions_v1_net_nonnegative check (
    net_payout_jpy = settlement_payable_jpy - payout_processing_fee_jpy - withholding_jpy
  )
);
-- statement 3 sha256 35e3b4ed3100b17b23ada381a4143326c7e3f73977c32ce5c765ea7d1113aa59
create table if not exists public.m55_r8_payout_batch_lines_v1 (
  commission_event_id uuid primary key,
  instruction_id uuid not null references public.m55_r8_payout_instructions_v1 (instruction_id),
  allocated_gross_commission_jpy bigint not null check (allocated_gross_commission_jpy >= 0)
);
-- statement 4 sha256 994ed3cff42dca2f035d3a8b2fcce7011e5a1d8c7aab7c3c85b5256cf8683979
create table if not exists public.m55_r8_payout_fee_charges_v1 (
  fee_charge_id uuid primary key,
  instruction_id uuid not null references public.m55_r8_payout_instructions_v1 (instruction_id),
  fee_jpy bigint not null check (fee_jpy >= 0),
  fee_policy_version text not null,
  idempotency_key text not null,
  constraint m55_r8_payout_fee_charges_v1_idempotency_key_unique unique (idempotency_key),
  constraint m55_r8_payout_fee_charges_v1_instruction_unique unique (instruction_id)
);
-- statement 5 sha256 9d66d48e9721c7d04d5a55c1953b385a063d666326ca3c74bd5ea24d43e1bdb8
create table if not exists public.m55_r8_payout_attempts_v1 (
  attempt_id uuid primary key,
  instruction_id uuid not null references public.m55_r8_payout_instructions_v1 (instruction_id),
  attempt_number int not null check (attempt_number >= 1),
  status text not null check (status in ('QUEUED', 'PROCESSING', 'POSTED', 'FAILED', 'RETURNED')),
  idempotency_key text not null,
  parent_attempt_id uuid null references public.m55_r8_payout_attempts_v1 (attempt_id),
  constraint m55_r8_payout_attempts_v1_idempotency_key_unique unique (idempotency_key),
  constraint m55_r8_payout_attempts_v1_instruction_attempt_unique unique (instruction_id, attempt_number)
);
-- statement 6 sha256 e3bdbe9857bcf79fc873207f1908314822e73ff588233a1c0ac4db85003fc33b
create table if not exists public.m55_r8_provider_settlement_events_v1 (
  provider_event_id uuid primary key,
  creator_economic_identity_id uuid not null,
  stripe_event_id text not null,
  event_type text not null,
  idempotency_key text not null,
  normalized_at timestamptz not null,
  payload_redacted jsonb not null default '{}'::jsonb,
  constraint m55_r8_provider_settlement_events_v1_idempotency_key_unique unique (idempotency_key),
  constraint m55_r8_provider_settlement_events_v1_stripe_event_unique unique (stripe_event_id)
);
-- statement 7 sha256 76faa03e94b6bfc754360272296d4b9349656d6b40d79be1ea45f1764534f333
revoke all on public.m55_r8_payout_batches_v1 from public, anon, authenticated;
-- statement 8 sha256 992840d3c7ffb30f4489226b37879455aa5b128937aac0642b9854826175c9dc
revoke all on public.m55_r8_payout_instructions_v1 from public, anon, authenticated;
-- statement 9 sha256 325ddccf7e9c0c82c4e06b4960bc1948e6339d1ccf5375dbcc9ffcf6d43b468c
revoke all on public.m55_r8_payout_batch_lines_v1 from public, anon, authenticated;
-- statement 10 sha256 03c7e7813703e701f1fb2bcd9c1257cc285cb95a8b8cfe6698247e376579dd7a
revoke all on public.m55_r8_payout_fee_charges_v1 from public, anon, authenticated;
-- statement 11 sha256 4ada101f5b5073d328435b58f3bf28e4a40e24ac1c750558768e0dd31ee50a1c
revoke all on public.m55_r8_payout_attempts_v1 from public, anon, authenticated;
-- statement 12 sha256 1d218163ea34929517fe539c35ace60229074f78aaff8dfbfb98b4c2592f337b
revoke all on public.m55_r8_provider_settlement_events_v1 from public, anon, authenticated;
-- statement 13 sha256 b7ed5501c5606c2705e6f208a5c5b0e7531e1aa1057ca04f46aa580582c40b18
grant all on public.m55_r8_payout_batches_v1 to service_role;
-- statement 14 sha256 28e9444b570e1dc0822c3a86a3b473f397efd0c5c8f915d6a7a91fe4e30b8807
grant all on public.m55_r8_payout_instructions_v1 to service_role;
-- statement 15 sha256 562ef3a73c378ddcec0d8ad34333c52a897d2e3ad62d221468d7d397bec888ce
grant all on public.m55_r8_payout_batch_lines_v1 to service_role;
-- statement 16 sha256 340b56f6c427eaba3ff6970d632d97e77cc6681c4b3dd36137bcc47b2e17d25e
grant all on public.m55_r8_payout_fee_charges_v1 to service_role;
-- statement 17 sha256 8937f307327ffe2d9abda78ae97caad9fe5c58c3d8c2210b525e54d0687ac3eb
grant all on public.m55_r8_payout_attempts_v1 to service_role;
-- statement 18 sha256 886b5cb69c1fe69c2bc894877d2557e23b163cc628e9014b466f079f2b27b185
grant all on public.m55_r8_provider_settlement_events_v1 to service_role;
-- statement 19 sha256 ae55eec11be9cdbb642ff76f7b690e70942c46584b6cba7b876a716f9c0e5b18
-- Platform liquidity coverage is the only authority for 100% cash coverage (not caller-supplied integers).
-- Economic identity (reservation serialization) is economic_canon_key — not funding_source_id, source_label, or digest alone.
-- verified_evidence_digest proves snapshot authenticity; it is not the economic same-funds key.

create or replace function public.m55_r8_compute_funding_economic_canon_key_v1(
  p_proof_kind text,
  p_liquidity_scope_ref text,
  p_balance_currency_code text,
  p_balance_segment text
) returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_proof_kind = 'STRIPE_BALANCE_SNAPSHOT'
      and p_liquidity_scope_ref is not null
      and p_balance_currency_code ~ '^[A-Z]{3}$'
      and p_balance_segment in ('AVAILABLE', 'PENDING') then
      'STRIPE:' || btrim(p_liquidity_scope_ref) || ':' || p_balance_currency_code || ':' || p_balance_segment
    when p_proof_kind = 'BANK_BALANCE_SNAPSHOT'
      and p_liquidity_scope_ref is not null
      and p_balance_currency_code ~ '^[A-Z]{3}$'
      and p_balance_segment in ('AVAILABLE', 'PENDING') then
      'BANK:' || btrim(p_liquidity_scope_ref) || ':' || p_balance_currency_code || ':' || p_balance_segment
    else null
  end;
$$;
-- statement 20 sha256 6bad670cd98909a5a74e985e676f90bd1f0589206fb6392046eff7946104e4a2
create table if not exists public.m55_r8_platform_liquidity_funding_sources_v1 (
  funding_source_id uuid primary key,
  proof_kind text not null check (proof_kind in ('BANK_BALANCE_SNAPSHOT', 'STRIPE_BALANCE_SNAPSHOT')),
  verified_evidence_digest text not null check (verified_evidence_digest ~ '^[0-9a-f]{64}$'),
  stripe_platform_scope_ref text not null check (char_length(stripe_platform_scope_ref) between 8 and 64),
  balance_currency_code char(3) not null default 'JPY' check (balance_currency_code ~ '^[A-Z]{3}$'),
  balance_segment text not null default 'AVAILABLE' check (balance_segment in ('AVAILABLE', 'PENDING')),
  economic_canon_key text not null check (char_length(economic_canon_key) between 16 and 128),
  created_at timestamptz not null default now(),
  check (
    economic_canon_key = public.m55_r8_compute_funding_economic_canon_key_v1(
      proof_kind,
      stripe_platform_scope_ref,
      balance_currency_code,
      balance_segment
    )
  )
);
-- statement 21 sha256 ec3eeae714ad0ddbae43f88323d2dbb1ec1cb796aa4437e0a81470522c8cac63
create index if not exists m55_r8_platform_liquidity_funding_sources_v1_economic_canon_key_idx
  on public.m55_r8_platform_liquidity_funding_sources_v1 (economic_canon_key);
-- statement 22 sha256 d5a6fa44a5ad64c624de98f93cf69d0894e56b418d3090f317647bb00b24c1ef
create table if not exists public.m55_r8_platform_liquidity_coverage_v1 (
  coverage_snapshot_id uuid primary key,
  funding_source_id uuid not null references public.m55_r8_platform_liquidity_funding_sources_v1 (funding_source_id),
  observed_at timestamptz not null,
  available_jpy bigint not null check (available_jpy >= 0),
  coverage_ratio_bps integer not null check (coverage_ratio_bps >= 10000 and coverage_ratio_bps <= 20000),
  source_label text not null check (char_length(source_label) between 1 and 64),
  proof_kind text not null check (proof_kind in ('BANK_BALANCE_SNAPSHOT', 'STRIPE_BALANCE_SNAPSHOT'))
);
-- statement 23 sha256 a77190364301acd8e16e800e645b17a46bbfb78b4d67a02bce7fcdf67b866468
alter table public.m55_r8_payout_batches_v1 enable row level security;
-- statement 24 sha256 1219230b8a20ee49fa8e1212337d517942a67627363850abb070509fb21dd349
alter table public.m55_r8_payout_instructions_v1 enable row level security;
-- statement 25 sha256 b4678e3915ecfe202beba7dc477e51fde13a915f828403ccc7f66eac328eb119
alter table public.m55_r8_payout_batch_lines_v1 enable row level security;
-- statement 26 sha256 861eecc6f49a5627ee3002e5f02f6d926b771bba4917f6bd06bac216678311f7
alter table public.m55_r8_payout_fee_charges_v1 enable row level security;
-- statement 27 sha256 14a9eccbd8952550a6bee6656a7002257eaa814d501377d15359e63977d83637
alter table public.m55_r8_payout_attempts_v1 enable row level security;
-- statement 28 sha256 9370773cd9a24501856902b8f43410df85b47b82afa9e376873008322591b761
alter table public.m55_r8_provider_settlement_events_v1 enable row level security;
-- statement 29 sha256 5bd2d9bf3aba618039cc5a375498298f902151e13eafad9f61e13b99b16aaa75
alter table public.m55_r8_platform_liquidity_coverage_v1 enable row level security;
-- statement 30 sha256 7a6bc3407a6fb03aade885d0787d7308a55b2e326403bce694e04b17de054028
revoke all on public.m55_r8_platform_liquidity_funding_sources_v1 from public, anon, authenticated;
-- statement 31 sha256 50ac9c6697d9d6f9e96dda72b1a21d7b4ce2651815271b444b2ce68c456dbc0f
grant select, insert on public.m55_r8_platform_liquidity_funding_sources_v1 to service_role;
-- statement 32 sha256 9e64f1747155e8ae39afe7ef17d0ff729ae0f6c8ecc4d36aae406d14d6130d53
alter table public.m55_r8_platform_liquidity_funding_sources_v1 enable row level security;
-- statement 33 sha256 bfec9268af6bbc84a51bf6eee9c2dd3ed5c91d03f766deb6f9a557e913089958
create policy m55_r8_platform_liquidity_funding_sources_v1_service_role_only
  on public.m55_r8_platform_liquidity_funding_sources_v1
  for all to service_role using (true) with check (true);
-- statement 34 sha256 c884ec2c73521cd61f8840025c754ac5edd9567a6748f666b6f79511a805b841
revoke all on public.m55_r8_platform_liquidity_coverage_v1 from public, anon, authenticated;
-- statement 35 sha256 d94aa2c44e4e4ccecd956e281fd45a05abf3711148e0069e947db7e554bc59e8
grant select, insert on public.m55_r8_platform_liquidity_coverage_v1 to service_role;
-- statement 36 sha256 9c9adb9804d39eb14a5fe4b8f7d7556facf987e0248b1002df4f516f1b5c71c6
create policy m55_r8_payout_batches_v1_service_role_only on public.m55_r8_payout_batches_v1
  for all to service_role using (true) with check (true);
-- statement 37 sha256 fb14b7bafa7fc59e92cee1d96ac731edc6674baaf79a755e9cddb264b76a65d7
create policy m55_r8_payout_instructions_v1_service_role_only on public.m55_r8_payout_instructions_v1
  for all to service_role using (true) with check (true);
-- statement 38 sha256 0473bafd3b43360b7fd7bafa803611e799b2e7590932e4cbec19da908a4ff2eb
create policy m55_r8_payout_batch_lines_v1_service_role_only on public.m55_r8_payout_batch_lines_v1
  for all to service_role using (true) with check (true);
-- statement 39 sha256 2884d5b79155dedf88475595a0a75280f1853fba3575c95858c69e8af40f91c3
create policy m55_r8_payout_fee_charges_v1_service_role_only on public.m55_r8_payout_fee_charges_v1
  for all to service_role using (true) with check (true);
-- statement 40 sha256 99daa417d2e145e6aa16459fcd9a3b71ba54c0a53885a808e3206f4934a481aa
create policy m55_r8_payout_attempts_v1_service_role_only on public.m55_r8_payout_attempts_v1
  for all to service_role using (true) with check (true);
-- statement 41 sha256 6d36dcf81fd244ee58650dc36e29163c7e1c8dac74630a299c3df5e402dfaff6
create policy m55_r8_provider_settlement_events_v1_service_role_only on public.m55_r8_provider_settlement_events_v1
  for all to service_role using (true) with check (true);
-- statement 42 sha256 0c9cbe3f58bc419931a5f2affb62f94592ad98a75b03bfd1c841f84aeee14499
create policy m55_r8_platform_liquidity_coverage_v1_service_role_only on public.m55_r8_platform_liquidity_coverage_v1
  for all to service_role using (true) with check (true);
-- statement 43 sha256 e50cc866f946fc38938d1b1466fae87a96743fecfce067e155287392cc14151b
-- Lock RPC (service_role only): derives eligible lines from R6 ledger, validates coverage snapshot, writes batch atomically.

-- Fragment: appended into M55_R8_SETTLEMENT_EXECUTION_SCHEMA_PROPOSAL_2026-10-30.sql (canonical proposal).

create table if not exists public.m55_r8_platform_liquidity_reservations_v1 (
  reservation_id uuid primary key,
  batch_id uuid not null references public.m55_r8_payout_batches_v1 (batch_id),
  coverage_snapshot_id uuid not null references public.m55_r8_platform_liquidity_coverage_v1 (coverage_snapshot_id),
  reserved_net_jpy bigint not null check (reserved_net_jpy > 0),
  created_at timestamptz not null,
  released_at timestamptz null,
  constraint m55_r8_platform_liquidity_reservations_v1_batch_unique unique (batch_id)
);
-- statement 44 sha256 1cb757ff58ea83502184fed9f96fdd9925f7e7d2bda4978f546d66aef0776b8f
create table if not exists public.m55_r8_japanese_bank_calendar_days_v1 (
  jst_year integer not null,
  jst_month integer not null check (jst_month between 1 and 12),
  jst_day integer not null check (jst_day between 1 and 31),
  classification text not null check (classification in ('BUSINESS', 'NON_BUSINESS')),
  primary key (jst_year, jst_month, jst_day)
);
-- statement 45 sha256 66047cabcf8ba43aab21c85a84affe15f1d661418935f6b9c796040d4c4ea0f2
revoke all on public.m55_r8_platform_liquidity_reservations_v1 from public, anon, authenticated;
-- statement 46 sha256 f720306f410e5a850e4896072f18b8223e9f3b8676dd6cf67176fcf600b6e254
revoke all on public.m55_r8_japanese_bank_calendar_days_v1 from public, anon, authenticated;
-- statement 47 sha256 9756bf6a3d708cb1780888a283cdabe092edd10d2b3e33dcd163799fbb4557c7
grant select, insert, update on public.m55_r8_platform_liquidity_reservations_v1 to service_role;
-- statement 48 sha256 46b72077b81ecf76972f15363c16c70fb55aa42642afb55ffbbd83eefd1ce250
grant select on public.m55_r8_japanese_bank_calendar_days_v1 to service_role;
-- statement 49 sha256 06239265934e035f7f413fa1afcc98b0c6af5b697659dabb03207eaede211539
alter table public.m55_r8_platform_liquidity_reservations_v1 enable row level security;
-- statement 50 sha256 0022899442771e4bf92e36ff1bf6ab0c399d44471e7ca053b538b3a5ed6b04e1
alter table public.m55_r8_japanese_bank_calendar_days_v1 enable row level security;
-- statement 51 sha256 60ca372d0ff721b5030dcb6f9c723494f44efc8ea5340d4c023b8c5e9c9bf9f5
create policy m55_r8_platform_liquidity_reservations_v1_service_role_only
  on public.m55_r8_platform_liquidity_reservations_v1
  for all to service_role using (true) with check (true);
-- statement 52 sha256 3b89243fb0be0feba945ab2f2fc42c8b8c99ed5d0055c3dce35060f0425a62a3
create policy m55_r8_japanese_bank_calendar_days_v1_service_role_only
  on public.m55_r8_japanese_bank_calendar_days_v1
  for all to service_role using (true) with check (true);
-- statement 53 sha256 720f053de06515556ece507628e4928fdce2880953c3551e38f66369ec70d4de
create or replace function public.m55_r8_compute_standard_payout_fee_jpy_v1(p_settlement_payable bigint)
returns bigint
language plpgsql
immutable
set search_path = ''
as $fn$
declare
  v_excess bigint;
  v_increment_tens bigint;
begin
  if p_settlement_payable is null or p_settlement_payable < 0 or p_settlement_payable > 1000000000 then
    return null;
  end if;
  v_excess := greatest(p_settlement_payable - 20000, 0);
  v_increment_tens := ((v_excess * 55 + 99999) / 100000);
  return 770 + 10 * v_increment_tens;
end;
$fn$;
-- statement 54 sha256 56660efc6be1860a629d3069a58203c9f55101e29b38ad9ec13c17b99f694b28
create or replace function public.m55_r8_compute_tail_payout_fee_jpy_v1(p_settlement_payable bigint)
returns bigint
language plpgsql
immutable
set search_path = ''
as $fn$
declare
  v_standard bigint;
  v_cap bigint;
begin
  v_standard := public.m55_r8_compute_standard_payout_fee_jpy_v1(p_settlement_payable);
  if v_standard is null then
    return null;
  end if;
  v_cap := p_settlement_payable / 4;
  return least(v_standard, v_cap);
end;
$fn$;
-- statement 55 sha256 924de198cbb92bce8d1edd746e04f21f689ecf532e80fc6677ed93aecb733907
create or replace function public.m55_r8_jst_ymd_v1(p_ts timestamptz, out y int, out m int, out d int)
language sql
immutable
set search_path = ''
as $fn$
  select
    extract(year from (p_ts at time zone 'Asia/Tokyo'))::int,
    extract(month from (p_ts at time zone 'Asia/Tokyo'))::int,
    extract(day from (p_ts at time zone 'Asia/Tokyo'))::int;
$fn$;
-- statement 56 sha256 7d838f4f73e18f0b4281053e77f5ef48248f985b768ac58fe87be3c53b235d44
create or replace function public.m55_r8_classify_jst_bank_day_v1(p_ts timestamptz)
returns text
language plpgsql
stable
set search_path = ''
as $fn$
declare
  v_y int;
  v_m int;
  v_d int;
  v_class text;
begin
  select y, m, d into v_y, v_m, v_d from public.m55_r8_jst_ymd_v1(p_ts);
  select c.classification
  into v_class
  from public.m55_r8_japanese_bank_calendar_days_v1 as c
  where c.jst_year = v_y and c.jst_month = v_m and c.jst_day = v_d;
  if v_class is null then
    return 'UNKNOWN';
  end if;
  return v_class;
end;
$fn$;
-- statement 57 sha256 e0f35c33ea8ebad2f34430a8739d01881fd6352f8f2c6a256510edf224056f44
create or replace function public.m55_r8_adjust_next_japanese_bank_business_day_v1(p_scheduled timestamptz)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $fn$
declare
  v_cursor timestamptz := p_scheduled;
  v_i int;
  v_class text;
begin
  for v_i in 0..369 loop
    v_class := public.m55_r8_classify_jst_bank_day_v1(v_cursor);
    if v_class = 'UNKNOWN' then
      return null;
    end if;
    if v_class = 'BUSINESS' then
      return v_cursor;
    end if;
    v_cursor := v_cursor + interval '1 day';
  end loop;
  return null;
end;
$fn$;
-- statement 58 sha256 a0784ca538ccc9b83c0f65fbb4aa1ebbb3071492c3584f58ec3c7b45f230ff2c
create or replace function public.m55_r8_standard_payout_due_utc_v1(p_cutoff timestamptz)
returns timestamptz
language sql
immutable
set search_path = ''
as $fn$
  with jst as (
    select (p_cutoff at time zone 'Asia/Tokyo') as local_ts
  ),
  parts as (
    select
      extract(year from local_ts)::int as y,
      extract(month from local_ts)::int as m
    from jst
  ),
  next_month as (
    select
      case when m = 12 then y + 1 else y end as y,
      case when m = 12 then 1 else m + 1 end as m
    from parts
  )
  select make_timestamptz(y, m, 15, 0, 0, 0, 'Asia/Tokyo')
  from next_month;
$fn$;
-- statement 59 sha256 0f6fcad3e64f2d1aa6e4632fddc1b5d9013cc86814b3854aff0cf4806f4f8ad6
create or replace function public.m55_r8_build_lock_result_json_v1(p_batch_id uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $fn$
declare
  v_batch public.m55_r8_payout_batches_v1%rowtype;
  v_inst public.m55_r8_payout_instructions_v1%rowtype;
  v_fee public.m55_r8_payout_fee_charges_v1%rowtype;
  v_lines jsonb;
begin
  select * into v_batch from public.m55_r8_payout_batches_v1 b where b.batch_id = p_batch_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'SETTLEMENT_STORAGE_UNAVAILABLE');
  end if;
  select * into v_inst from public.m55_r8_payout_instructions_v1 i where i.instruction_id = v_batch.instruction_id;
  select * into v_fee from public.m55_r8_payout_fee_charges_v1 f where f.instruction_id = v_batch.instruction_id;
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'commissionEventId', l.commission_event_id,
        'instructionId', l.instruction_id,
        'allocatedGrossCommissionJpy', l.allocated_gross_commission_jpy
      )
      order by l.commission_event_id
    ),
    '[]'::jsonb
  )
  into v_lines
  from public.m55_r8_payout_batch_lines_v1 l
  where l.instruction_id = v_batch.instruction_id;

  return jsonb_build_object(
    'ok', true,
    'created', false,
    'bundle', jsonb_build_object(
      'batch', jsonb_build_object(
        'batchId', v_batch.batch_id,
        'creatorEconomicIdentityId', v_batch.creator_economic_identity_id,
        'cutoffInstantUtc', to_jsonb(v_batch.cutoff_at),
        'idempotencyKey', v_batch.idempotency_key,
        'lockedAtUtc', to_jsonb(v_batch.locked_at),
        'instructionId', v_batch.instruction_id
      ),
      'instruction', jsonb_build_object(
        'instructionId', v_inst.instruction_id,
        'creatorEconomicIdentityId', v_inst.creator_economic_identity_id,
        'batchId', v_inst.batch_id,
        'idempotencyKey', v_batch.idempotency_key,
        'mode', v_inst.mode,
        'cutoffInstantUtc', to_jsonb(v_batch.cutoff_at),
        'payoutDueAtUtc', to_jsonb(v_inst.payout_due_at),
        'settlementPayableJpy', v_inst.settlement_payable_jpy,
        'payoutProcessingFeeJpy', v_inst.payout_processing_fee_jpy,
        'payoutFeePolicyVersion', v_inst.payout_fee_policy_version,
        'withholdingJpy', v_inst.withholding_jpy,
        'netPayoutJpy', v_inst.net_payout_jpy,
        'lockedAtUtc', to_jsonb(v_inst.locked_at),
        'parentInstructionId', v_inst.parent_instruction_id,
        'payoutDueReliable', v_inst.payout_due_reliable
      ),
      'feeCharge', jsonb_build_object(
        'feeChargeId', v_fee.fee_charge_id,
        'instructionId', v_fee.instruction_id,
        'feeJpy', v_fee.fee_jpy,
        'feePolicyVersion', v_fee.fee_policy_version,
        'idempotencyKey', v_fee.idempotency_key
      ),
      'batchLines', v_lines
    )
  );
end;
$fn$;
-- statement 60 sha256 105e32684afebece34a920676e8669b76907f20840b9b7eca05c1716e19c4178
create or replace function public.m55_r8_lock_payout_batch_v1(
  p_creator_economic_identity_id uuid,
  p_cutoff_at timestamptz,
  p_batch_idempotency_key text,
  p_fee_idempotency_key text,
  p_withholding_jpy bigint,
  p_coverage_snapshot_id uuid,
  p_applicable_legal_due_at timestamptz,
  p_as_of timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_existing_batch_id uuid;
  v_existing_creator uuid;
  v_existing_cutoff timestamptz;
  v_existing_fee_key text;
  v_fee_instruction_id uuid;
  v_fee_batch_id uuid;
  v_available bigint;
  v_ratio int;
  v_observed timestamptz;
  v_proof_kind text;
  v_source_label text;
  v_funding_source_id uuid;
  v_economic_canon_key text;
  v_balance_segment text;
  v_evidence_digest text;
  v_fs_proof_kind text;
  v_existing_legal_due timestamptz;
  v_reserved bigint;
  v_effective bigint;
  v_settlement_payable bigint := 0;
  v_oldest timestamptz;
  v_mode text;
  v_fee bigint;
  v_net bigint;
  v_due timestamptz;
  v_due_reliable boolean := false;
  v_batch_id uuid;
  v_instruction_id uuid;
  v_fee_charge_id uuid;
  v_tail_due timestamptz;
  v_tail_forced boolean := false;
  v_candidate timestamptz;
  v_result jsonb;
  v_line record;
  v_payable_already_allocated boolean := false;
begin
  if to_regclass('public.m55_r8_payout_batches_v1') is null
     or to_regclass('public.m55_r6_commission_ledger_events') is null
     or to_regclass('public.m55_r8_platform_liquidity_reservations_v1') is null
     or to_regclass('public.m55_r8_platform_liquidity_funding_sources_v1') is null then
    return jsonb_build_object('ok', false, 'reason', 'SETTLEMENT_STORAGE_UNAVAILABLE');
  end if;

  if p_batch_idempotency_key is null or char_length(p_batch_idempotency_key) < 8
     or p_fee_idempotency_key is null or char_length(p_fee_idempotency_key) < 8 then
    return jsonb_build_object('ok', false, 'reason', 'SETTLEMENT_STORAGE_UNAVAILABLE');
  end if;

  if p_withholding_jpy is null or p_withholding_jpy < 0 or p_withholding_jpy > 1000000000 then
    return jsonb_build_object('ok', false, 'reason', 'NEGATIVE_NET_PAYOUT');
  end if;

  if p_cutoff_at > p_as_of or p_as_of > (clock_timestamp() + interval '1 minute') then
    return jsonb_build_object('ok', false, 'reason', 'SETTLEMENT_STORAGE_UNAVAILABLE');
  end if;

  perform pg_advisory_xact_lock(hashtext('m55_r8_batch:' || p_batch_idempotency_key));

  select b.batch_id
  into v_existing_batch_id
  from public.m55_r8_payout_batches_v1 as b
  where b.idempotency_key = p_batch_idempotency_key
  for update;

  if v_existing_batch_id is not null then
    select
      b.creator_economic_identity_id,
      b.cutoff_at,
      f.idempotency_key,
      b.applicable_legal_due_at
    into v_existing_creator, v_existing_cutoff, v_existing_fee_key, v_existing_legal_due
    from public.m55_r8_payout_batches_v1 as b
    join public.m55_r8_payout_instructions_v1 as i on i.instruction_id = b.instruction_id
    join public.m55_r8_payout_fee_charges_v1 as f on f.instruction_id = b.instruction_id
    where b.batch_id = v_existing_batch_id;

    if v_existing_creator is distinct from p_creator_economic_identity_id
       or v_existing_cutoff is distinct from p_cutoff_at
       or v_existing_fee_key is distinct from p_fee_idempotency_key
       or v_existing_legal_due is distinct from p_applicable_legal_due_at then
      return jsonb_build_object('ok', false, 'reason', 'DUPLICATE_IDEMPOTENCY_CONFLICT');
    end if;

    return public.m55_r8_build_lock_result_json_v1(v_existing_batch_id);
  end if;

  select f.instruction_id
  into v_fee_instruction_id
  from public.m55_r8_payout_fee_charges_v1 as f
  where f.idempotency_key = p_fee_idempotency_key;

  if v_fee_instruction_id is not null then
    select i.batch_id into v_fee_batch_id
    from public.m55_r8_payout_instructions_v1 as i
    where i.instruction_id = v_fee_instruction_id;
    if v_fee_batch_id is not null then
      return jsonb_build_object('ok', false, 'reason', 'DUPLICATE_IDEMPOTENCY_CONFLICT');
    end if;
  end if;

  select
    c.available_jpy,
    c.coverage_ratio_bps,
    c.observed_at,
    c.proof_kind,
    c.source_label,
    c.funding_source_id,
    fs.verified_evidence_digest,
    fs.proof_kind,
    fs.economic_canon_key,
    fs.balance_segment
  into
    v_available,
    v_ratio,
    v_observed,
    v_proof_kind,
    v_source_label,
    v_funding_source_id,
    v_evidence_digest,
    v_fs_proof_kind,
    v_economic_canon_key,
    v_balance_segment
  from public.m55_r8_platform_liquidity_coverage_v1 as c
  join public.m55_r8_platform_liquidity_funding_sources_v1 as fs
    on fs.funding_source_id = c.funding_source_id
  where c.coverage_snapshot_id = p_coverage_snapshot_id;

  if v_funding_source_id is null
     or v_evidence_digest is null
     or v_fs_proof_kind is null
     or v_economic_canon_key is null then
    return jsonb_build_object('ok', false, 'reason', 'INSUFFICIENT_CASH_COVERAGE');
  end if;

  if v_fs_proof_kind is distinct from v_proof_kind then
    return jsonb_build_object('ok', false, 'reason', 'INSUFFICIENT_CASH_COVERAGE');
  end if;

  if v_balance_segment is distinct from 'AVAILABLE' then
    return jsonb_build_object('ok', false, 'reason', 'INSUFFICIENT_CASH_COVERAGE');
  end if;

  perform pg_advisory_xact_lock(hashtext('m55_r8_economic:' || v_economic_canon_key));

  select c.available_jpy, c.coverage_ratio_bps, c.observed_at, c.proof_kind, c.source_label
  into v_available, v_ratio, v_observed, v_proof_kind, v_source_label
  from public.m55_r8_platform_liquidity_coverage_v1 as c
  where c.coverage_snapshot_id = p_coverage_snapshot_id
    and c.funding_source_id = v_funding_source_id
  for update;

  if v_available is null or v_ratio is null or v_ratio < 10000 then
    return jsonb_build_object('ok', false, 'reason', 'INSUFFICIENT_CASH_COVERAGE');
  end if;

  if v_proof_kind is null or v_proof_kind not in ('BANK_BALANCE_SNAPSHOT', 'STRIPE_BALANCE_SNAPSHOT') then
    return jsonb_build_object('ok', false, 'reason', 'INSUFFICIENT_CASH_COVERAGE');
  end if;

  if v_source_label is null or char_length(btrim(v_source_label)) < 8 then
    return jsonb_build_object('ok', false, 'reason', 'INSUFFICIENT_CASH_COVERAGE');
  end if;

  if v_observed is null
     or v_observed > p_as_of
     or v_observed < (p_as_of - interval '24 hours') then
    return jsonb_build_object('ok', false, 'reason', 'INSUFFICIENT_CASH_COVERAGE');
  end if;

  select coalesce(sum(r.reserved_net_jpy), 0)
  into v_reserved
  from public.m55_r8_platform_liquidity_reservations_v1 as r
  join public.m55_r8_platform_liquidity_coverage_v1 as c
    on c.coverage_snapshot_id = r.coverage_snapshot_id
  join public.m55_r8_platform_liquidity_funding_sources_v1 as fs
    on fs.funding_source_id = c.funding_source_id
  where r.released_at is null
    and fs.economic_canon_key = v_economic_canon_key;

  if v_reserved > v_available then
    return jsonb_build_object('ok', false, 'reason', 'INSUFFICIENT_CASH_COVERAGE');
  end if;

  v_effective := v_available - v_reserved;
  if v_effective < 0 then
    v_effective := 0;
  end if;

  create temporary table tmp_r8_eligible (
    commission_event_id uuid primary key,
    payable_at timestamptz not null,
    gross_jpy bigint not null
  ) on commit drop;

  -- Cutoff eligibility: PAYABLE as-of p_cutoff_at. Lock amount: latest PAYABLE entitlement as-of p_as_of (post-cutoff adjustments apply).
  insert into tmp_r8_eligible (commission_event_id, payable_at, gross_jpy)
  with ordered as (
    select
      e.commission_event_id,
      e.origin_commission_event_id,
      e.event_family,
      e.lifecycle_state_after_event,
      e.entitlement_after_event_jpy,
      e.recorded_at,
      e.ledger_event_seq,
      case
        when e.event_family = 'COMMISSION_ACCRUED' then e.commission_event_id
        else e.origin_commission_event_id
      end as origin_key
    from public.m55_r6_commission_ledger_events as e
    where e.creator_economic_identity_id = p_creator_economic_identity_id
  ),
  first_payable as (
    select
      case
        when e.event_family = 'COMMISSION_ACCRUED' then e.commission_event_id
        else e.origin_commission_event_id
      end as origin_key,
      min(e.recorded_at) as first_payable_at
    from public.m55_r6_commission_ledger_events as e
    where e.creator_economic_identity_id = p_creator_economic_identity_id
      and e.lifecycle_state_after_event = 'COMMISSION_PAYABLE'
    group by 1
  ),
  state_at_cutoff as (
    select distinct on (o.origin_key)
      o.origin_key,
      o.lifecycle_state_after_event
    from ordered as o
    where o.origin_key is not null
      and o.recorded_at <= p_cutoff_at
    order by o.origin_key, o.ledger_event_seq desc
  ),
  state_at_lock as (
    select distinct on (o.origin_key)
      o.origin_key as commission_event_id,
      o.lifecycle_state_after_event,
      o.entitlement_after_event_jpy as gross_jpy
    from ordered as o
    where o.origin_key is not null
      and o.recorded_at <= p_as_of
    order by o.origin_key, o.ledger_event_seq desc
  )
  select sal.commission_event_id, fp.first_payable_at as payable_at, sal.gross_jpy
  from state_at_cutoff as sac
  join state_at_lock as sal on sal.commission_event_id = sac.origin_key
  join first_payable as fp on fp.origin_key = sac.origin_key
  where sac.lifecycle_state_after_event = 'COMMISSION_PAYABLE'
    and sal.lifecycle_state_after_event = 'COMMISSION_PAYABLE'
    and sal.gross_jpy > 0
    and sal.gross_jpy <= 1000000000
    and fp.first_payable_at <= p_cutoff_at
    and not exists (
      select 1
      from public.m55_r8_payout_batch_lines_v1 as bl
      where bl.commission_event_id = sal.commission_event_id
    );

  select coalesce(sum(t.gross_jpy), 0), min(t.payable_at)
  into v_settlement_payable, v_oldest
  from tmp_r8_eligible as t;

  if v_settlement_payable is null or v_settlement_payable <= 0 then
    select exists (
      with ordered as (
        select
          e.commission_event_id,
          e.origin_commission_event_id,
          e.event_family,
          e.lifecycle_state_after_event,
          e.recorded_at,
          e.ledger_event_seq,
          case
            when e.event_family = 'COMMISSION_ACCRUED' then e.commission_event_id
            else e.origin_commission_event_id
          end as origin_key
        from public.m55_r6_commission_ledger_events as e
        where e.creator_economic_identity_id = p_creator_economic_identity_id
      ),
      state_at_cutoff as (
        select distinct on (o.origin_key)
          o.origin_key,
          o.lifecycle_state_after_event
        from ordered as o
        where o.origin_key is not null
          and o.recorded_at <= p_cutoff_at
        order by o.origin_key, o.ledger_event_seq desc
      )
      select 1
      from state_at_cutoff as sac
      where sac.lifecycle_state_after_event = 'COMMISSION_PAYABLE'
        and exists (
          select 1
          from public.m55_r8_payout_batch_lines_v1 as bl
          where bl.commission_event_id = sac.origin_key
        )
    )
    into v_payable_already_allocated;

    if v_payable_already_allocated then
      return jsonb_build_object('ok', false, 'reason', 'COMMISSION_ALREADY_ALLOCATED');
    end if;
    return jsonb_build_object('ok', false, 'reason', 'NO_ELIGIBLE_COMMISSIONS');
  end if;

  if v_oldest is not null then
    v_tail_due := v_oldest + make_interval(days => 180);
    v_tail_forced := p_as_of >= v_tail_due;
  end if;

  if p_applicable_legal_due_at is not null and p_as_of >= p_applicable_legal_due_at then
    v_mode := 'LEGAL_DEADLINE';
  elsif v_settlement_payable >= 20000 then
    v_mode := 'STANDARD_THRESHOLD';
  elsif v_tail_forced then
    v_mode := 'TAIL_FORCED';
  else
    return jsonb_build_object('ok', false, 'reason', 'SETTLEMENT_MODE_UNRESOLVED');
  end if;

  v_candidate := null;
  if v_mode = 'STANDARD_THRESHOLD' then
    v_candidate := public.m55_r8_standard_payout_due_utc_v1(p_cutoff_at);
  elsif v_mode in ('TAIL_FORCED', 'LEGAL_DEADLINE') then
    if v_oldest is null then
      return jsonb_build_object('ok', false, 'reason', 'PAYOUT_DUE_UNRESOLVED');
    end if;
    v_candidate := v_oldest + make_interval(days => 180);
  end if;

  if p_applicable_legal_due_at is not null then
    if v_candidate is null or p_applicable_legal_due_at < v_candidate then
      v_candidate := p_applicable_legal_due_at;
    end if;
  end if;

  if v_candidate is null then
    return jsonb_build_object('ok', false, 'reason', 'PAYOUT_DUE_UNRESOLVED');
  end if;

  v_due := public.m55_r8_adjust_next_japanese_bank_business_day_v1(v_candidate);
  if v_due is null then
    return jsonb_build_object('ok', false, 'reason', 'PAYOUT_DUE_UNRESOLVED');
  end if;
  v_due_reliable := true;

  if v_mode in ('TAIL_FORCED', 'LEGAL_DEADLINE') then
    v_fee := public.m55_r8_compute_tail_payout_fee_jpy_v1(v_settlement_payable);
  else
    v_fee := public.m55_r8_compute_standard_payout_fee_jpy_v1(v_settlement_payable);
  end if;

  if v_fee is null then
    return jsonb_build_object('ok', false, 'reason', 'NEGATIVE_NET_PAYOUT');
  end if;

  v_net := v_settlement_payable - v_fee - p_withholding_jpy;
  if v_net < 0 then
    return jsonb_build_object('ok', false, 'reason', 'NEGATIVE_NET_PAYOUT');
  end if;

  select coalesce(sum(r.reserved_net_jpy), 0)
  into v_reserved
  from public.m55_r8_platform_liquidity_reservations_v1 as r
  join public.m55_r8_platform_liquidity_coverage_v1 as c
    on c.coverage_snapshot_id = r.coverage_snapshot_id
  join public.m55_r8_platform_liquidity_funding_sources_v1 as fs
    on fs.funding_source_id = c.funding_source_id
  where r.released_at is null
    and fs.economic_canon_key = v_economic_canon_key;

  if v_reserved > v_available then
    return jsonb_build_object('ok', false, 'reason', 'INSUFFICIENT_CASH_COVERAGE');
  end if;

  v_effective := v_available - v_reserved;
  if v_effective < 0 then
    v_effective := 0;
  end if;

  if v_effective < v_net then
    return jsonb_build_object('ok', false, 'reason', 'INSUFFICIENT_CASH_COVERAGE');
  end if;

  v_batch_id := gen_random_uuid();
  v_instruction_id := gen_random_uuid();
  v_fee_charge_id := gen_random_uuid();

  begin
    insert into public.m55_r8_payout_batches_v1 (
      batch_id,
      creator_economic_identity_id,
      cutoff_at,
      idempotency_key,
      locked_at,
      instruction_id,
      applicable_legal_due_at
    ) values (
      v_batch_id,
      p_creator_economic_identity_id,
      p_cutoff_at,
      p_batch_idempotency_key,
      p_as_of,
      v_instruction_id,
      p_applicable_legal_due_at
    );

    insert into public.m55_r8_payout_instructions_v1 (
      instruction_id,
      batch_id,
      creator_economic_identity_id,
      mode,
      payout_due_at,
      settlement_payable_jpy,
      payout_processing_fee_jpy,
      payout_fee_policy_version,
      withholding_jpy,
      net_payout_jpy,
      parent_instruction_id,
      locked_at,
      payout_due_reliable
    ) values (
      v_instruction_id,
      v_batch_id,
      p_creator_economic_identity_id,
      v_mode,
      v_due,
      v_settlement_payable,
      v_fee,
      'r8_b_payout_fee_v1',
      p_withholding_jpy,
      v_net,
      null,
      p_as_of,
      v_due_reliable
    );

    insert into public.m55_r8_payout_fee_charges_v1 (
      fee_charge_id,
      instruction_id,
      fee_jpy,
      fee_policy_version,
      idempotency_key
    ) values (
      v_fee_charge_id,
      v_instruction_id,
      v_fee,
      'r8_b_payout_fee_v1',
      p_fee_idempotency_key
    );

    for v_line in select * from tmp_r8_eligible loop
      insert into public.m55_r8_payout_batch_lines_v1 (
        commission_event_id,
        instruction_id,
        allocated_gross_commission_jpy
      ) values (
        v_line.commission_event_id,
        v_instruction_id,
        v_line.gross_jpy
      );
    end loop;

    insert into public.m55_r8_platform_liquidity_reservations_v1 (
      reservation_id,
      batch_id,
      coverage_snapshot_id,
      reserved_net_jpy,
      created_at,
      released_at
    ) values (
      gen_random_uuid(),
      v_batch_id,
      p_coverage_snapshot_id,
      v_net,
      p_as_of,
      null
    );
  exception
    when unique_violation then
      return jsonb_build_object('ok', false, 'reason', 'COMMISSION_ALREADY_ALLOCATED');
  end;

  v_result := public.m55_r8_build_lock_result_json_v1(v_batch_id);
  v_result := jsonb_set(v_result, '{created}', 'true'::jsonb, true);
  return v_result;
end;
$fn$;
-- statement 61 sha256 4002b3b0532f7435383b4c9d514adccaca13244273e056d265c24d344a703020
revoke all on function public.m55_r8_lock_payout_batch_v1(
  uuid, timestamptz, text, text, bigint, uuid, timestamptz, timestamptz
) from public, anon, authenticated;
-- statement 62 sha256 63da6a0772f34ce3fbab6b555ef8fcc29b07c6c615911375af1ac2f5221822d1
grant execute on function public.m55_r8_lock_payout_batch_v1(
  uuid, timestamptz, text, text, bigint, uuid, timestamptz, timestamptz
) to service_role;
-- statement 63 sha256 8d5016caf4f1ffc7b227443eedf6acff6c5bff61c60e55168f545e31043ccd13
-- PATCH-2: helper EXECUTE contract (batch-B completion; Human 2026-12-19).
-- H1: service_role may EXECUTE for CHECK-constrained funding INSERT; H2–H8: lock-internal only.

revoke all on function public.m55_r8_compute_funding_economic_canon_key_v1(
  text, text, text, text
) from public, anon, authenticated;
-- statement 64 sha256 951d53248c41a6cda60f4f71d8ebe693f6d4e6ce1db91be9a224a572689d017c
grant execute on function public.m55_r8_compute_funding_economic_canon_key_v1(
  text, text, text, text
) to service_role;
-- statement 65 sha256 ba5709c745bc4573d02645eb79e4bd860f61db6e717584a8de0581c78088264b
revoke all on function public.m55_r8_compute_standard_payout_fee_jpy_v1(bigint)
  from public, anon, authenticated;
-- statement 66 sha256 35f8a26ff8621b00d8b94e3acba5c310d99b88acb78e10f18ce08cad9193c91a
revoke all on function public.m55_r8_compute_tail_payout_fee_jpy_v1(bigint)
  from public, anon, authenticated;
-- statement 67 sha256 eba7839a8f8dd211eab526bc4d1ac24532274fec4602e3292a92be7cf5409998
revoke all on function public.m55_r8_jst_ymd_v1(timestamptz)
  from public, anon, authenticated;
-- statement 68 sha256 e54f558734100efa5e8469a4553357d44c2016615b14f4decdad835dcab5b722
revoke all on function public.m55_r8_classify_jst_bank_day_v1(timestamptz)
  from public, anon, authenticated;
-- statement 69 sha256 5472d7f14a8c7abad69ef19b9fe9add98a8e9239694586bc6885e3b930c9c88f
revoke all on function public.m55_r8_adjust_next_japanese_bank_business_day_v1(timestamptz)
  from public, anon, authenticated;
-- statement 70 sha256 3096438dcb864045993584deb12aa9f2d6f44b515e687aa1a1dabd4fece340f7
revoke all on function public.m55_r8_standard_payout_due_utc_v1(timestamptz)
  from public, anon, authenticated;
-- statement 71 sha256 0599abe6e8f056093f1df92b9d0a31ec92d8b934c732c8dacf96b6976c24bd86
revoke all on function public.m55_r8_build_lock_result_json_v1(uuid)
  from public, anon, authenticated;
-- statement 72 sha256 48f6bfd81131888c61a5cc3c0410f2a70efb03a1717c5bc9ce78cbcf755b2243
-- PATCH-3: Production-shaped ACL (batch-B completion; Human 2026-12-19).
-- R6 revoke-then-grant pattern: strip default/legacy grants from PUBLIC + Supabase API roles, then approved subset only.

revoke all on public.m55_r8_payout_batches_v1 from public, anon, authenticated, service_role;
-- statement 73 sha256 5a64bc31a2c484f3dd183bb096cf3abfda9bf461d75b6af24094abd44607a4a6
revoke all on public.m55_r8_payout_instructions_v1 from public, anon, authenticated, service_role;
-- statement 74 sha256 dcc021c0bd4e9c62ec6a0c490f692c9e3ed475d2ea8f86e6b528c11b0ae87fa8
revoke all on public.m55_r8_payout_batch_lines_v1 from public, anon, authenticated, service_role;
-- statement 75 sha256 a1aa74f53b038146c6a139633a69f55890956aa7979527d6a84119fcd62f46b9
revoke all on public.m55_r8_payout_fee_charges_v1 from public, anon, authenticated, service_role;
-- statement 76 sha256 9e39536b1c127c9bd4283beb7f33f91203de2489d8f7b52e42144150c9bd58b6
revoke all on public.m55_r8_payout_attempts_v1 from public, anon, authenticated, service_role;
-- statement 77 sha256 cd9cec47c15d1afa480787e969f6cce6bfa0bdd77193473ad495c8381ebdd11b
revoke all on public.m55_r8_provider_settlement_events_v1 from public, anon, authenticated, service_role;
-- statement 78 sha256 b7ed5501c5606c2705e6f208a5c5b0e7531e1aa1057ca04f46aa580582c40b18
grant all on public.m55_r8_payout_batches_v1 to service_role;
-- statement 79 sha256 28e9444b570e1dc0822c3a86a3b473f397efd0c5c8f915d6a7a91fe4e30b8807
grant all on public.m55_r8_payout_instructions_v1 to service_role;
-- statement 80 sha256 562ef3a73c378ddcec0d8ad34333c52a897d2e3ad62d221468d7d397bec888ce
grant all on public.m55_r8_payout_batch_lines_v1 to service_role;
-- statement 81 sha256 340b56f6c427eaba3ff6970d632d97e77cc6681c4b3dd36137bcc47b2e17d25e
grant all on public.m55_r8_payout_fee_charges_v1 to service_role;
-- statement 82 sha256 8937f307327ffe2d9abda78ae97caad9fe5c58c3d8c2210b525e54d0687ac3eb
grant all on public.m55_r8_payout_attempts_v1 to service_role;
-- statement 83 sha256 886b5cb69c1fe69c2bc894877d2557e23b163cc628e9014b466f079f2b27b185
grant all on public.m55_r8_provider_settlement_events_v1 to service_role;
-- statement 84 sha256 29d5dbff1da150ef15b2eeb43ecb4e8e3e9c9c6060d8b83d55dbcecb6b2bb55f
revoke all on public.m55_r8_platform_liquidity_funding_sources_v1 from public, anon, authenticated, service_role;
-- statement 85 sha256 4c865184a82b99c56ec6596964741d17a9f3909a1b16c34a93dc467e02783f4f
revoke all on public.m55_r8_platform_liquidity_coverage_v1 from public, anon, authenticated, service_role;
-- statement 86 sha256 50ac9c6697d9d6f9e96dda72b1a21d7b4ce2651815271b444b2ce68c456dbc0f
grant select, insert on public.m55_r8_platform_liquidity_funding_sources_v1 to service_role;
-- statement 87 sha256 d94aa2c44e4e4ccecd956e281fd45a05abf3711148e0069e947db7e554bc59e8
grant select, insert on public.m55_r8_platform_liquidity_coverage_v1 to service_role;
-- statement 88 sha256 be680589da810b8a175886911b09c4aafd84f3aeb7d26f0b795fa0801f43f21c
revoke all on public.m55_r8_platform_liquidity_reservations_v1 from public, anon, authenticated, service_role;
-- statement 89 sha256 9756bf6a3d708cb1780888a283cdabe092edd10d2b3e33dcd163799fbb4557c7
grant select, insert, update on public.m55_r8_platform_liquidity_reservations_v1 to service_role;
-- statement 90 sha256 352c390526457a413975f017a378d1dd424a79cb4e81ec9ecaa0ff6d04a11801
revoke all on public.m55_r8_japanese_bank_calendar_days_v1 from public, anon, authenticated, service_role;
-- statement 91 sha256 46b72077b81ecf76972f15363c16c70fb55aa42642afb55ffbbd83eefd1ce250
grant select on public.m55_r8_japanese_bank_calendar_days_v1 to service_role;
-- statement 92 sha256 5dacb275c06d0d86ef74c3e3a486f76fade07440148fd5e764c1cad7c69e5243
revoke all on function public.m55_r8_compute_funding_economic_canon_key_v1(
  text, text, text, text
) from public, anon, authenticated, service_role;
-- statement 93 sha256 5bb02376034c2659ea3c032a6361cecf4c16d2e8b156a1570715b69ff5c71775
revoke all on function public.m55_r8_compute_standard_payout_fee_jpy_v1(bigint)
  from public, anon, authenticated, service_role;
-- statement 94 sha256 fa9ad23ad09eb241d8b7e5037af219058324f552ff4381e410ff2d53d6cdc503
revoke all on function public.m55_r8_compute_tail_payout_fee_jpy_v1(bigint)
  from public, anon, authenticated, service_role;
-- statement 95 sha256 7d54f841169c56f34e7424610ccd7b24334cfaaa46163df24720192aeb28b911
revoke all on function public.m55_r8_jst_ymd_v1(timestamptz)
  from public, anon, authenticated, service_role;
-- statement 96 sha256 efac904c3db4fe7a3ac580d8d9a285fac9cae11f4f9531849a2bc9c669c0c498
revoke all on function public.m55_r8_classify_jst_bank_day_v1(timestamptz)
  from public, anon, authenticated, service_role;
-- statement 97 sha256 200ead254f2c401f48a8da529fcba619f790c4c70a601706b2e4c59218c553cf
revoke all on function public.m55_r8_adjust_next_japanese_bank_business_day_v1(timestamptz)
  from public, anon, authenticated, service_role;
-- statement 98 sha256 a4a9bcda2457ca51eeddcb1b59f2fc9b46e6bf6d22c7fd8aa3d508e229d257e1
revoke all on function public.m55_r8_standard_payout_due_utc_v1(timestamptz)
  from public, anon, authenticated, service_role;
-- statement 99 sha256 a5e2b54212fb3d225ce6496814409702d1410ead9fcde497d0ab0e938074efab
revoke all on function public.m55_r8_build_lock_result_json_v1(uuid)
  from public, anon, authenticated, service_role;
-- statement 100 sha256 33570cfaabbf222196318be7b671ec583d561d2d39fb6f87c79d6731e15dc6b0
revoke all on function public.m55_r8_lock_payout_batch_v1(
  uuid, timestamptz, text, text, bigint, uuid, timestamptz, timestamptz
) from public, anon, authenticated, service_role;
-- statement 101 sha256 951d53248c41a6cda60f4f71d8ebe693f6d4e6ce1db91be9a224a572689d017c
grant execute on function public.m55_r8_compute_funding_economic_canon_key_v1(
  text, text, text, text
) to service_role;
-- statement 102 sha256 63da6a0772f34ce3fbab6b555ef8fcc29b07c6c615911375af1ac2f5221822d1
grant execute on function public.m55_r8_lock_payout_batch_v1(
  uuid, timestamptz, text, text, bigint, uuid, timestamptz, timestamptz
) to service_role;

INSERT INTO supabase_migrations.schema_migrations (version, statements, name)
VALUES (
  '20261218193000',
  ARRAY[
    '-- M55 R8-B settlement execution schema v1 (canonical migration; PRE_ACTIVATION — no Stripe transfer/cash).
-- Parity source: docs/planning/M55_R8_SETTLEMENT_EXECUTION_SCHEMA_PROPOSAL_2026-10-30.sql
-- Requires: public.m55_r6_commission_ledger_events (R6). service_role-only financial writes.
-- Human batch-B GO 2026-12-18. PRODUCTION_CASH_ACTIVATION remains false until separate gates.


create table if not exists public.m55_r8_payout_batches_v1 (
  batch_id uuid primary key,
  creator_economic_identity_id uuid not null,
  cutoff_at timestamptz not null,
  idempotency_key text not null,
  locked_at timestamptz not null,
  instruction_id uuid not null,
  applicable_legal_due_at timestamptz null,
  constraint m55_r8_payout_batches_v1_idempotency_key_unique unique (idempotency_key)
)'::text,
    'create table if not exists public.m55_r8_payout_instructions_v1 (
  instruction_id uuid primary key,
  batch_id uuid not null references public.m55_r8_payout_batches_v1 (batch_id),
  creator_economic_identity_id uuid not null,
  mode text not null check (mode in (''STANDARD_THRESHOLD'', ''TAIL_FORCED'', ''LEGAL_DEADLINE'')),
  payout_due_at timestamptz not null,
  settlement_payable_jpy bigint not null check (settlement_payable_jpy >= 0),
  payout_processing_fee_jpy bigint not null check (payout_processing_fee_jpy >= 0),
  payout_fee_policy_version text not null,
  withholding_jpy bigint not null check (withholding_jpy >= 0),
  net_payout_jpy bigint not null check (net_payout_jpy >= 0),
  parent_instruction_id uuid null references public.m55_r8_payout_instructions_v1 (instruction_id),
  locked_at timestamptz not null,
  payout_due_reliable boolean not null default false,
  constraint m55_r8_payout_instructions_v1_net_nonnegative check (
    net_payout_jpy = settlement_payable_jpy - payout_processing_fee_jpy - withholding_jpy
  )
)'::text,
    'create table if not exists public.m55_r8_payout_batch_lines_v1 (
  commission_event_id uuid primary key,
  instruction_id uuid not null references public.m55_r8_payout_instructions_v1 (instruction_id),
  allocated_gross_commission_jpy bigint not null check (allocated_gross_commission_jpy >= 0)
)'::text,
    'create table if not exists public.m55_r8_payout_fee_charges_v1 (
  fee_charge_id uuid primary key,
  instruction_id uuid not null references public.m55_r8_payout_instructions_v1 (instruction_id),
  fee_jpy bigint not null check (fee_jpy >= 0),
  fee_policy_version text not null,
  idempotency_key text not null,
  constraint m55_r8_payout_fee_charges_v1_idempotency_key_unique unique (idempotency_key),
  constraint m55_r8_payout_fee_charges_v1_instruction_unique unique (instruction_id)
)'::text,
    'create table if not exists public.m55_r8_payout_attempts_v1 (
  attempt_id uuid primary key,
  instruction_id uuid not null references public.m55_r8_payout_instructions_v1 (instruction_id),
  attempt_number int not null check (attempt_number >= 1),
  status text not null check (status in (''QUEUED'', ''PROCESSING'', ''POSTED'', ''FAILED'', ''RETURNED'')),
  idempotency_key text not null,
  parent_attempt_id uuid null references public.m55_r8_payout_attempts_v1 (attempt_id),
  constraint m55_r8_payout_attempts_v1_idempotency_key_unique unique (idempotency_key),
  constraint m55_r8_payout_attempts_v1_instruction_attempt_unique unique (instruction_id, attempt_number)
)'::text,
    'create table if not exists public.m55_r8_provider_settlement_events_v1 (
  provider_event_id uuid primary key,
  creator_economic_identity_id uuid not null,
  stripe_event_id text not null,
  event_type text not null,
  idempotency_key text not null,
  normalized_at timestamptz not null,
  payload_redacted jsonb not null default ''{}''::jsonb,
  constraint m55_r8_provider_settlement_events_v1_idempotency_key_unique unique (idempotency_key),
  constraint m55_r8_provider_settlement_events_v1_stripe_event_unique unique (stripe_event_id)
)'::text,
    'revoke all on public.m55_r8_payout_batches_v1 from public, anon, authenticated'::text,
    'revoke all on public.m55_r8_payout_instructions_v1 from public, anon, authenticated'::text,
    'revoke all on public.m55_r8_payout_batch_lines_v1 from public, anon, authenticated'::text,
    'revoke all on public.m55_r8_payout_fee_charges_v1 from public, anon, authenticated'::text,
    'revoke all on public.m55_r8_payout_attempts_v1 from public, anon, authenticated'::text,
    'revoke all on public.m55_r8_provider_settlement_events_v1 from public, anon, authenticated'::text,
    'grant all on public.m55_r8_payout_batches_v1 to service_role'::text,
    'grant all on public.m55_r8_payout_instructions_v1 to service_role'::text,
    'grant all on public.m55_r8_payout_batch_lines_v1 to service_role'::text,
    'grant all on public.m55_r8_payout_fee_charges_v1 to service_role'::text,
    'grant all on public.m55_r8_payout_attempts_v1 to service_role'::text,
    'grant all on public.m55_r8_provider_settlement_events_v1 to service_role'::text,
    '-- Platform liquidity coverage is the only authority for 100% cash coverage (not caller-supplied integers).
-- Economic identity (reservation serialization) is economic_canon_key — not funding_source_id, source_label, or digest alone.
-- verified_evidence_digest proves snapshot authenticity; it is not the economic same-funds key.

create or replace function public.m55_r8_compute_funding_economic_canon_key_v1(
  p_proof_kind text,
  p_liquidity_scope_ref text,
  p_balance_currency_code text,
  p_balance_segment text
) returns text
language sql
immutable
set search_path = ''''
as $$
  select case
    when p_proof_kind = ''STRIPE_BALANCE_SNAPSHOT''
      and p_liquidity_scope_ref is not null
      and p_balance_currency_code ~ ''^[A-Z]{3}$''
      and p_balance_segment in (''AVAILABLE'', ''PENDING'') then
      ''STRIPE:'' || btrim(p_liquidity_scope_ref) || '':'' || p_balance_currency_code || '':'' || p_balance_segment
    when p_proof_kind = ''BANK_BALANCE_SNAPSHOT''
      and p_liquidity_scope_ref is not null
      and p_balance_currency_code ~ ''^[A-Z]{3}$''
      and p_balance_segment in (''AVAILABLE'', ''PENDING'') then
      ''BANK:'' || btrim(p_liquidity_scope_ref) || '':'' || p_balance_currency_code || '':'' || p_balance_segment
    else null
  end;
$$'::text,
    'create table if not exists public.m55_r8_platform_liquidity_funding_sources_v1 (
  funding_source_id uuid primary key,
  proof_kind text not null check (proof_kind in (''BANK_BALANCE_SNAPSHOT'', ''STRIPE_BALANCE_SNAPSHOT'')),
  verified_evidence_digest text not null check (verified_evidence_digest ~ ''^[0-9a-f]{64}$''),
  stripe_platform_scope_ref text not null check (char_length(stripe_platform_scope_ref) between 8 and 64),
  balance_currency_code char(3) not null default ''JPY'' check (balance_currency_code ~ ''^[A-Z]{3}$''),
  balance_segment text not null default ''AVAILABLE'' check (balance_segment in (''AVAILABLE'', ''PENDING'')),
  economic_canon_key text not null check (char_length(economic_canon_key) between 16 and 128),
  created_at timestamptz not null default now(),
  check (
    economic_canon_key = public.m55_r8_compute_funding_economic_canon_key_v1(
      proof_kind,
      stripe_platform_scope_ref,
      balance_currency_code,
      balance_segment
    )
  )
)'::text,
    'create index if not exists m55_r8_platform_liquidity_funding_sources_v1_economic_canon_key_idx
  on public.m55_r8_platform_liquidity_funding_sources_v1 (economic_canon_key)'::text,
    'create table if not exists public.m55_r8_platform_liquidity_coverage_v1 (
  coverage_snapshot_id uuid primary key,
  funding_source_id uuid not null references public.m55_r8_platform_liquidity_funding_sources_v1 (funding_source_id),
  observed_at timestamptz not null,
  available_jpy bigint not null check (available_jpy >= 0),
  coverage_ratio_bps integer not null check (coverage_ratio_bps >= 10000 and coverage_ratio_bps <= 20000),
  source_label text not null check (char_length(source_label) between 1 and 64),
  proof_kind text not null check (proof_kind in (''BANK_BALANCE_SNAPSHOT'', ''STRIPE_BALANCE_SNAPSHOT''))
)'::text,
    'alter table public.m55_r8_payout_batches_v1 enable row level security'::text,
    'alter table public.m55_r8_payout_instructions_v1 enable row level security'::text,
    'alter table public.m55_r8_payout_batch_lines_v1 enable row level security'::text,
    'alter table public.m55_r8_payout_fee_charges_v1 enable row level security'::text,
    'alter table public.m55_r8_payout_attempts_v1 enable row level security'::text,
    'alter table public.m55_r8_provider_settlement_events_v1 enable row level security'::text,
    'alter table public.m55_r8_platform_liquidity_coverage_v1 enable row level security'::text,
    'revoke all on public.m55_r8_platform_liquidity_funding_sources_v1 from public, anon, authenticated'::text,
    'grant select, insert on public.m55_r8_platform_liquidity_funding_sources_v1 to service_role'::text,
    'alter table public.m55_r8_platform_liquidity_funding_sources_v1 enable row level security'::text,
    'create policy m55_r8_platform_liquidity_funding_sources_v1_service_role_only
  on public.m55_r8_platform_liquidity_funding_sources_v1
  for all to service_role using (true) with check (true)'::text,
    'revoke all on public.m55_r8_platform_liquidity_coverage_v1 from public, anon, authenticated'::text,
    'grant select, insert on public.m55_r8_platform_liquidity_coverage_v1 to service_role'::text,
    'create policy m55_r8_payout_batches_v1_service_role_only on public.m55_r8_payout_batches_v1
  for all to service_role using (true) with check (true)'::text,
    'create policy m55_r8_payout_instructions_v1_service_role_only on public.m55_r8_payout_instructions_v1
  for all to service_role using (true) with check (true)'::text,
    'create policy m55_r8_payout_batch_lines_v1_service_role_only on public.m55_r8_payout_batch_lines_v1
  for all to service_role using (true) with check (true)'::text,
    'create policy m55_r8_payout_fee_charges_v1_service_role_only on public.m55_r8_payout_fee_charges_v1
  for all to service_role using (true) with check (true)'::text,
    'create policy m55_r8_payout_attempts_v1_service_role_only on public.m55_r8_payout_attempts_v1
  for all to service_role using (true) with check (true)'::text,
    'create policy m55_r8_provider_settlement_events_v1_service_role_only on public.m55_r8_provider_settlement_events_v1
  for all to service_role using (true) with check (true)'::text,
    'create policy m55_r8_platform_liquidity_coverage_v1_service_role_only on public.m55_r8_platform_liquidity_coverage_v1
  for all to service_role using (true) with check (true)'::text,
    '-- Lock RPC (service_role only): derives eligible lines from R6 ledger, validates coverage snapshot, writes batch atomically.

-- Fragment: appended into M55_R8_SETTLEMENT_EXECUTION_SCHEMA_PROPOSAL_2026-10-30.sql (canonical proposal).

create table if not exists public.m55_r8_platform_liquidity_reservations_v1 (
  reservation_id uuid primary key,
  batch_id uuid not null references public.m55_r8_payout_batches_v1 (batch_id),
  coverage_snapshot_id uuid not null references public.m55_r8_platform_liquidity_coverage_v1 (coverage_snapshot_id),
  reserved_net_jpy bigint not null check (reserved_net_jpy > 0),
  created_at timestamptz not null,
  released_at timestamptz null,
  constraint m55_r8_platform_liquidity_reservations_v1_batch_unique unique (batch_id)
)'::text,
    'create table if not exists public.m55_r8_japanese_bank_calendar_days_v1 (
  jst_year integer not null,
  jst_month integer not null check (jst_month between 1 and 12),
  jst_day integer not null check (jst_day between 1 and 31),
  classification text not null check (classification in (''BUSINESS'', ''NON_BUSINESS'')),
  primary key (jst_year, jst_month, jst_day)
)'::text,
    'revoke all on public.m55_r8_platform_liquidity_reservations_v1 from public, anon, authenticated'::text,
    'revoke all on public.m55_r8_japanese_bank_calendar_days_v1 from public, anon, authenticated'::text,
    'grant select, insert, update on public.m55_r8_platform_liquidity_reservations_v1 to service_role'::text,
    'grant select on public.m55_r8_japanese_bank_calendar_days_v1 to service_role'::text,
    'alter table public.m55_r8_platform_liquidity_reservations_v1 enable row level security'::text,
    'alter table public.m55_r8_japanese_bank_calendar_days_v1 enable row level security'::text,
    'create policy m55_r8_platform_liquidity_reservations_v1_service_role_only
  on public.m55_r8_platform_liquidity_reservations_v1
  for all to service_role using (true) with check (true)'::text,
    'create policy m55_r8_japanese_bank_calendar_days_v1_service_role_only
  on public.m55_r8_japanese_bank_calendar_days_v1
  for all to service_role using (true) with check (true)'::text,
    'create or replace function public.m55_r8_compute_standard_payout_fee_jpy_v1(p_settlement_payable bigint)
returns bigint
language plpgsql
immutable
set search_path = ''''
as $fn$
declare
  v_excess bigint;
  v_increment_tens bigint;
begin
  if p_settlement_payable is null or p_settlement_payable < 0 or p_settlement_payable > 1000000000 then
    return null;
  end if;
  v_excess := greatest(p_settlement_payable - 20000, 0);
  v_increment_tens := ((v_excess * 55 + 99999) / 100000);
  return 770 + 10 * v_increment_tens;
end;
$fn$'::text,
    'create or replace function public.m55_r8_compute_tail_payout_fee_jpy_v1(p_settlement_payable bigint)
returns bigint
language plpgsql
immutable
set search_path = ''''
as $fn$
declare
  v_standard bigint;
  v_cap bigint;
begin
  v_standard := public.m55_r8_compute_standard_payout_fee_jpy_v1(p_settlement_payable);
  if v_standard is null then
    return null;
  end if;
  v_cap := p_settlement_payable / 4;
  return least(v_standard, v_cap);
end;
$fn$'::text,
    'create or replace function public.m55_r8_jst_ymd_v1(p_ts timestamptz, out y int, out m int, out d int)
language sql
immutable
set search_path = ''''
as $fn$
  select
    extract(year from (p_ts at time zone ''Asia/Tokyo''))::int,
    extract(month from (p_ts at time zone ''Asia/Tokyo''))::int,
    extract(day from (p_ts at time zone ''Asia/Tokyo''))::int;
$fn$'::text,
    'create or replace function public.m55_r8_classify_jst_bank_day_v1(p_ts timestamptz)
returns text
language plpgsql
stable
set search_path = ''''
as $fn$
declare
  v_y int;
  v_m int;
  v_d int;
  v_class text;
begin
  select y, m, d into v_y, v_m, v_d from public.m55_r8_jst_ymd_v1(p_ts);
  select c.classification
  into v_class
  from public.m55_r8_japanese_bank_calendar_days_v1 as c
  where c.jst_year = v_y and c.jst_month = v_m and c.jst_day = v_d;
  if v_class is null then
    return ''UNKNOWN'';
  end if;
  return v_class;
end;
$fn$'::text,
    'create or replace function public.m55_r8_adjust_next_japanese_bank_business_day_v1(p_scheduled timestamptz)
returns timestamptz
language plpgsql
stable
set search_path = ''''
as $fn$
declare
  v_cursor timestamptz := p_scheduled;
  v_i int;
  v_class text;
begin
  for v_i in 0..369 loop
    v_class := public.m55_r8_classify_jst_bank_day_v1(v_cursor);
    if v_class = ''UNKNOWN'' then
      return null;
    end if;
    if v_class = ''BUSINESS'' then
      return v_cursor;
    end if;
    v_cursor := v_cursor + interval ''1 day'';
  end loop;
  return null;
end;
$fn$'::text,
    'create or replace function public.m55_r8_standard_payout_due_utc_v1(p_cutoff timestamptz)
returns timestamptz
language sql
immutable
set search_path = ''''
as $fn$
  with jst as (
    select (p_cutoff at time zone ''Asia/Tokyo'') as local_ts
  ),
  parts as (
    select
      extract(year from local_ts)::int as y,
      extract(month from local_ts)::int as m
    from jst
  ),
  next_month as (
    select
      case when m = 12 then y + 1 else y end as y,
      case when m = 12 then 1 else m + 1 end as m
    from parts
  )
  select make_timestamptz(y, m, 15, 0, 0, 0, ''Asia/Tokyo'')
  from next_month;
$fn$'::text,
    'create or replace function public.m55_r8_build_lock_result_json_v1(p_batch_id uuid)
returns jsonb
language plpgsql
stable
set search_path = ''''
as $fn$
declare
  v_batch public.m55_r8_payout_batches_v1%rowtype;
  v_inst public.m55_r8_payout_instructions_v1%rowtype;
  v_fee public.m55_r8_payout_fee_charges_v1%rowtype;
  v_lines jsonb;
begin
  select * into v_batch from public.m55_r8_payout_batches_v1 b where b.batch_id = p_batch_id;
  if not found then
    return jsonb_build_object(''ok'', false, ''reason'', ''SETTLEMENT_STORAGE_UNAVAILABLE'');
  end if;
  select * into v_inst from public.m55_r8_payout_instructions_v1 i where i.instruction_id = v_batch.instruction_id;
  select * into v_fee from public.m55_r8_payout_fee_charges_v1 f where f.instruction_id = v_batch.instruction_id;
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        ''commissionEventId'', l.commission_event_id,
        ''instructionId'', l.instruction_id,
        ''allocatedGrossCommissionJpy'', l.allocated_gross_commission_jpy
      )
      order by l.commission_event_id
    ),
    ''[]''::jsonb
  )
  into v_lines
  from public.m55_r8_payout_batch_lines_v1 l
  where l.instruction_id = v_batch.instruction_id;

  return jsonb_build_object(
    ''ok'', true,
    ''created'', false,
    ''bundle'', jsonb_build_object(
      ''batch'', jsonb_build_object(
        ''batchId'', v_batch.batch_id,
        ''creatorEconomicIdentityId'', v_batch.creator_economic_identity_id,
        ''cutoffInstantUtc'', to_jsonb(v_batch.cutoff_at),
        ''idempotencyKey'', v_batch.idempotency_key,
        ''lockedAtUtc'', to_jsonb(v_batch.locked_at),
        ''instructionId'', v_batch.instruction_id
      ),
      ''instruction'', jsonb_build_object(
        ''instructionId'', v_inst.instruction_id,
        ''creatorEconomicIdentityId'', v_inst.creator_economic_identity_id,
        ''batchId'', v_inst.batch_id,
        ''idempotencyKey'', v_batch.idempotency_key,
        ''mode'', v_inst.mode,
        ''cutoffInstantUtc'', to_jsonb(v_batch.cutoff_at),
        ''payoutDueAtUtc'', to_jsonb(v_inst.payout_due_at),
        ''settlementPayableJpy'', v_inst.settlement_payable_jpy,
        ''payoutProcessingFeeJpy'', v_inst.payout_processing_fee_jpy,
        ''payoutFeePolicyVersion'', v_inst.payout_fee_policy_version,
        ''withholdingJpy'', v_inst.withholding_jpy,
        ''netPayoutJpy'', v_inst.net_payout_jpy,
        ''lockedAtUtc'', to_jsonb(v_inst.locked_at),
        ''parentInstructionId'', v_inst.parent_instruction_id,
        ''payoutDueReliable'', v_inst.payout_due_reliable
      ),
      ''feeCharge'', jsonb_build_object(
        ''feeChargeId'', v_fee.fee_charge_id,
        ''instructionId'', v_fee.instruction_id,
        ''feeJpy'', v_fee.fee_jpy,
        ''feePolicyVersion'', v_fee.fee_policy_version,
        ''idempotencyKey'', v_fee.idempotency_key
      ),
      ''batchLines'', v_lines
    )
  );
end;
$fn$'::text,
    'create or replace function public.m55_r8_lock_payout_batch_v1(
  p_creator_economic_identity_id uuid,
  p_cutoff_at timestamptz,
  p_batch_idempotency_key text,
  p_fee_idempotency_key text,
  p_withholding_jpy bigint,
  p_coverage_snapshot_id uuid,
  p_applicable_legal_due_at timestamptz,
  p_as_of timestamptz
) returns jsonb
language plpgsql
security definer
set search_path = ''''
as $fn$
declare
  v_existing_batch_id uuid;
  v_existing_creator uuid;
  v_existing_cutoff timestamptz;
  v_existing_fee_key text;
  v_fee_instruction_id uuid;
  v_fee_batch_id uuid;
  v_available bigint;
  v_ratio int;
  v_observed timestamptz;
  v_proof_kind text;
  v_source_label text;
  v_funding_source_id uuid;
  v_economic_canon_key text;
  v_balance_segment text;
  v_evidence_digest text;
  v_fs_proof_kind text;
  v_existing_legal_due timestamptz;
  v_reserved bigint;
  v_effective bigint;
  v_settlement_payable bigint := 0;
  v_oldest timestamptz;
  v_mode text;
  v_fee bigint;
  v_net bigint;
  v_due timestamptz;
  v_due_reliable boolean := false;
  v_batch_id uuid;
  v_instruction_id uuid;
  v_fee_charge_id uuid;
  v_tail_due timestamptz;
  v_tail_forced boolean := false;
  v_candidate timestamptz;
  v_result jsonb;
  v_line record;
  v_payable_already_allocated boolean := false;
begin
  if to_regclass(''public.m55_r8_payout_batches_v1'') is null
     or to_regclass(''public.m55_r6_commission_ledger_events'') is null
     or to_regclass(''public.m55_r8_platform_liquidity_reservations_v1'') is null
     or to_regclass(''public.m55_r8_platform_liquidity_funding_sources_v1'') is null then
    return jsonb_build_object(''ok'', false, ''reason'', ''SETTLEMENT_STORAGE_UNAVAILABLE'');
  end if;

  if p_batch_idempotency_key is null or char_length(p_batch_idempotency_key) < 8
     or p_fee_idempotency_key is null or char_length(p_fee_idempotency_key) < 8 then
    return jsonb_build_object(''ok'', false, ''reason'', ''SETTLEMENT_STORAGE_UNAVAILABLE'');
  end if;

  if p_withholding_jpy is null or p_withholding_jpy < 0 or p_withholding_jpy > 1000000000 then
    return jsonb_build_object(''ok'', false, ''reason'', ''NEGATIVE_NET_PAYOUT'');
  end if;

  if p_cutoff_at > p_as_of or p_as_of > (clock_timestamp() + interval ''1 minute'') then
    return jsonb_build_object(''ok'', false, ''reason'', ''SETTLEMENT_STORAGE_UNAVAILABLE'');
  end if;

  perform pg_advisory_xact_lock(hashtext(''m55_r8_batch:'' || p_batch_idempotency_key));

  select b.batch_id
  into v_existing_batch_id
  from public.m55_r8_payout_batches_v1 as b
  where b.idempotency_key = p_batch_idempotency_key
  for update;

  if v_existing_batch_id is not null then
    select
      b.creator_economic_identity_id,
      b.cutoff_at,
      f.idempotency_key,
      b.applicable_legal_due_at
    into v_existing_creator, v_existing_cutoff, v_existing_fee_key, v_existing_legal_due
    from public.m55_r8_payout_batches_v1 as b
    join public.m55_r8_payout_instructions_v1 as i on i.instruction_id = b.instruction_id
    join public.m55_r8_payout_fee_charges_v1 as f on f.instruction_id = b.instruction_id
    where b.batch_id = v_existing_batch_id;

    if v_existing_creator is distinct from p_creator_economic_identity_id
       or v_existing_cutoff is distinct from p_cutoff_at
       or v_existing_fee_key is distinct from p_fee_idempotency_key
       or v_existing_legal_due is distinct from p_applicable_legal_due_at then
      return jsonb_build_object(''ok'', false, ''reason'', ''DUPLICATE_IDEMPOTENCY_CONFLICT'');
    end if;

    return public.m55_r8_build_lock_result_json_v1(v_existing_batch_id);
  end if;

  select f.instruction_id
  into v_fee_instruction_id
  from public.m55_r8_payout_fee_charges_v1 as f
  where f.idempotency_key = p_fee_idempotency_key;

  if v_fee_instruction_id is not null then
    select i.batch_id into v_fee_batch_id
    from public.m55_r8_payout_instructions_v1 as i
    where i.instruction_id = v_fee_instruction_id;
    if v_fee_batch_id is not null then
      return jsonb_build_object(''ok'', false, ''reason'', ''DUPLICATE_IDEMPOTENCY_CONFLICT'');
    end if;
  end if;

  select
    c.available_jpy,
    c.coverage_ratio_bps,
    c.observed_at,
    c.proof_kind,
    c.source_label,
    c.funding_source_id,
    fs.verified_evidence_digest,
    fs.proof_kind,
    fs.economic_canon_key,
    fs.balance_segment
  into
    v_available,
    v_ratio,
    v_observed,
    v_proof_kind,
    v_source_label,
    v_funding_source_id,
    v_evidence_digest,
    v_fs_proof_kind,
    v_economic_canon_key,
    v_balance_segment
  from public.m55_r8_platform_liquidity_coverage_v1 as c
  join public.m55_r8_platform_liquidity_funding_sources_v1 as fs
    on fs.funding_source_id = c.funding_source_id
  where c.coverage_snapshot_id = p_coverage_snapshot_id;

  if v_funding_source_id is null
     or v_evidence_digest is null
     or v_fs_proof_kind is null
     or v_economic_canon_key is null then
    return jsonb_build_object(''ok'', false, ''reason'', ''INSUFFICIENT_CASH_COVERAGE'');
  end if;

  if v_fs_proof_kind is distinct from v_proof_kind then
    return jsonb_build_object(''ok'', false, ''reason'', ''INSUFFICIENT_CASH_COVERAGE'');
  end if;

  if v_balance_segment is distinct from ''AVAILABLE'' then
    return jsonb_build_object(''ok'', false, ''reason'', ''INSUFFICIENT_CASH_COVERAGE'');
  end if;

  perform pg_advisory_xact_lock(hashtext(''m55_r8_economic:'' || v_economic_canon_key));

  select c.available_jpy, c.coverage_ratio_bps, c.observed_at, c.proof_kind, c.source_label
  into v_available, v_ratio, v_observed, v_proof_kind, v_source_label
  from public.m55_r8_platform_liquidity_coverage_v1 as c
  where c.coverage_snapshot_id = p_coverage_snapshot_id
    and c.funding_source_id = v_funding_source_id
  for update;

  if v_available is null or v_ratio is null or v_ratio < 10000 then
    return jsonb_build_object(''ok'', false, ''reason'', ''INSUFFICIENT_CASH_COVERAGE'');
  end if;

  if v_proof_kind is null or v_proof_kind not in (''BANK_BALANCE_SNAPSHOT'', ''STRIPE_BALANCE_SNAPSHOT'') then
    return jsonb_build_object(''ok'', false, ''reason'', ''INSUFFICIENT_CASH_COVERAGE'');
  end if;

  if v_source_label is null or char_length(btrim(v_source_label)) < 8 then
    return jsonb_build_object(''ok'', false, ''reason'', ''INSUFFICIENT_CASH_COVERAGE'');
  end if;

  if v_observed is null
     or v_observed > p_as_of
     or v_observed < (p_as_of - interval ''24 hours'') then
    return jsonb_build_object(''ok'', false, ''reason'', ''INSUFFICIENT_CASH_COVERAGE'');
  end if;

  select coalesce(sum(r.reserved_net_jpy), 0)
  into v_reserved
  from public.m55_r8_platform_liquidity_reservations_v1 as r
  join public.m55_r8_platform_liquidity_coverage_v1 as c
    on c.coverage_snapshot_id = r.coverage_snapshot_id
  join public.m55_r8_platform_liquidity_funding_sources_v1 as fs
    on fs.funding_source_id = c.funding_source_id
  where r.released_at is null
    and fs.economic_canon_key = v_economic_canon_key;

  if v_reserved > v_available then
    return jsonb_build_object(''ok'', false, ''reason'', ''INSUFFICIENT_CASH_COVERAGE'');
  end if;

  v_effective := v_available - v_reserved;
  if v_effective < 0 then
    v_effective := 0;
  end if;

  create temporary table tmp_r8_eligible (
    commission_event_id uuid primary key,
    payable_at timestamptz not null,
    gross_jpy bigint not null
  ) on commit drop;

  -- Cutoff eligibility: PAYABLE as-of p_cutoff_at. Lock amount: latest PAYABLE entitlement as-of p_as_of (post-cutoff adjustments apply).
  insert into tmp_r8_eligible (commission_event_id, payable_at, gross_jpy)
  with ordered as (
    select
      e.commission_event_id,
      e.origin_commission_event_id,
      e.event_family,
      e.lifecycle_state_after_event,
      e.entitlement_after_event_jpy,
      e.recorded_at,
      e.ledger_event_seq,
      case
        when e.event_family = ''COMMISSION_ACCRUED'' then e.commission_event_id
        else e.origin_commission_event_id
      end as origin_key
    from public.m55_r6_commission_ledger_events as e
    where e.creator_economic_identity_id = p_creator_economic_identity_id
  ),
  first_payable as (
    select
      case
        when e.event_family = ''COMMISSION_ACCRUED'' then e.commission_event_id
        else e.origin_commission_event_id
      end as origin_key,
      min(e.recorded_at) as first_payable_at
    from public.m55_r6_commission_ledger_events as e
    where e.creator_economic_identity_id = p_creator_economic_identity_id
      and e.lifecycle_state_after_event = ''COMMISSION_PAYABLE''
    group by 1
  ),
  state_at_cutoff as (
    select distinct on (o.origin_key)
      o.origin_key,
      o.lifecycle_state_after_event
    from ordered as o
    where o.origin_key is not null
      and o.recorded_at <= p_cutoff_at
    order by o.origin_key, o.ledger_event_seq desc
  ),
  state_at_lock as (
    select distinct on (o.origin_key)
      o.origin_key as commission_event_id,
      o.lifecycle_state_after_event,
      o.entitlement_after_event_jpy as gross_jpy
    from ordered as o
    where o.origin_key is not null
      and o.recorded_at <= p_as_of
    order by o.origin_key, o.ledger_event_seq desc
  )
  select sal.commission_event_id, fp.first_payable_at as payable_at, sal.gross_jpy
  from state_at_cutoff as sac
  join state_at_lock as sal on sal.commission_event_id = sac.origin_key
  join first_payable as fp on fp.origin_key = sac.origin_key
  where sac.lifecycle_state_after_event = ''COMMISSION_PAYABLE''
    and sal.lifecycle_state_after_event = ''COMMISSION_PAYABLE''
    and sal.gross_jpy > 0
    and sal.gross_jpy <= 1000000000
    and fp.first_payable_at <= p_cutoff_at
    and not exists (
      select 1
      from public.m55_r8_payout_batch_lines_v1 as bl
      where bl.commission_event_id = sal.commission_event_id
    );

  select coalesce(sum(t.gross_jpy), 0), min(t.payable_at)
  into v_settlement_payable, v_oldest
  from tmp_r8_eligible as t;

  if v_settlement_payable is null or v_settlement_payable <= 0 then
    select exists (
      with ordered as (
        select
          e.commission_event_id,
          e.origin_commission_event_id,
          e.event_family,
          e.lifecycle_state_after_event,
          e.recorded_at,
          e.ledger_event_seq,
          case
            when e.event_family = ''COMMISSION_ACCRUED'' then e.commission_event_id
            else e.origin_commission_event_id
          end as origin_key
        from public.m55_r6_commission_ledger_events as e
        where e.creator_economic_identity_id = p_creator_economic_identity_id
      ),
      state_at_cutoff as (
        select distinct on (o.origin_key)
          o.origin_key,
          o.lifecycle_state_after_event
        from ordered as o
        where o.origin_key is not null
          and o.recorded_at <= p_cutoff_at
        order by o.origin_key, o.ledger_event_seq desc
      )
      select 1
      from state_at_cutoff as sac
      where sac.lifecycle_state_after_event = ''COMMISSION_PAYABLE''
        and exists (
          select 1
          from public.m55_r8_payout_batch_lines_v1 as bl
          where bl.commission_event_id = sac.origin_key
        )
    )
    into v_payable_already_allocated;

    if v_payable_already_allocated then
      return jsonb_build_object(''ok'', false, ''reason'', ''COMMISSION_ALREADY_ALLOCATED'');
    end if;
    return jsonb_build_object(''ok'', false, ''reason'', ''NO_ELIGIBLE_COMMISSIONS'');
  end if;

  if v_oldest is not null then
    v_tail_due := v_oldest + make_interval(days => 180);
    v_tail_forced := p_as_of >= v_tail_due;
  end if;

  if p_applicable_legal_due_at is not null and p_as_of >= p_applicable_legal_due_at then
    v_mode := ''LEGAL_DEADLINE'';
  elsif v_settlement_payable >= 20000 then
    v_mode := ''STANDARD_THRESHOLD'';
  elsif v_tail_forced then
    v_mode := ''TAIL_FORCED'';
  else
    return jsonb_build_object(''ok'', false, ''reason'', ''SETTLEMENT_MODE_UNRESOLVED'');
  end if;

  v_candidate := null;
  if v_mode = ''STANDARD_THRESHOLD'' then
    v_candidate := public.m55_r8_standard_payout_due_utc_v1(p_cutoff_at);
  elsif v_mode in (''TAIL_FORCED'', ''LEGAL_DEADLINE'') then
    if v_oldest is null then
      return jsonb_build_object(''ok'', false, ''reason'', ''PAYOUT_DUE_UNRESOLVED'');
    end if;
    v_candidate := v_oldest + make_interval(days => 180);
  end if;

  if p_applicable_legal_due_at is not null then
    if v_candidate is null or p_applicable_legal_due_at < v_candidate then
      v_candidate := p_applicable_legal_due_at;
    end if;
  end if;

  if v_candidate is null then
    return jsonb_build_object(''ok'', false, ''reason'', ''PAYOUT_DUE_UNRESOLVED'');
  end if;

  v_due := public.m55_r8_adjust_next_japanese_bank_business_day_v1(v_candidate);
  if v_due is null then
    return jsonb_build_object(''ok'', false, ''reason'', ''PAYOUT_DUE_UNRESOLVED'');
  end if;
  v_due_reliable := true;

  if v_mode in (''TAIL_FORCED'', ''LEGAL_DEADLINE'') then
    v_fee := public.m55_r8_compute_tail_payout_fee_jpy_v1(v_settlement_payable);
  else
    v_fee := public.m55_r8_compute_standard_payout_fee_jpy_v1(v_settlement_payable);
  end if;

  if v_fee is null then
    return jsonb_build_object(''ok'', false, ''reason'', ''NEGATIVE_NET_PAYOUT'');
  end if;

  v_net := v_settlement_payable - v_fee - p_withholding_jpy;
  if v_net < 0 then
    return jsonb_build_object(''ok'', false, ''reason'', ''NEGATIVE_NET_PAYOUT'');
  end if;

  select coalesce(sum(r.reserved_net_jpy), 0)
  into v_reserved
  from public.m55_r8_platform_liquidity_reservations_v1 as r
  join public.m55_r8_platform_liquidity_coverage_v1 as c
    on c.coverage_snapshot_id = r.coverage_snapshot_id
  join public.m55_r8_platform_liquidity_funding_sources_v1 as fs
    on fs.funding_source_id = c.funding_source_id
  where r.released_at is null
    and fs.economic_canon_key = v_economic_canon_key;

  if v_reserved > v_available then
    return jsonb_build_object(''ok'', false, ''reason'', ''INSUFFICIENT_CASH_COVERAGE'');
  end if;

  v_effective := v_available - v_reserved;
  if v_effective < 0 then
    v_effective := 0;
  end if;

  if v_effective < v_net then
    return jsonb_build_object(''ok'', false, ''reason'', ''INSUFFICIENT_CASH_COVERAGE'');
  end if;

  v_batch_id := gen_random_uuid();
  v_instruction_id := gen_random_uuid();
  v_fee_charge_id := gen_random_uuid();

  begin
    insert into public.m55_r8_payout_batches_v1 (
      batch_id,
      creator_economic_identity_id,
      cutoff_at,
      idempotency_key,
      locked_at,
      instruction_id,
      applicable_legal_due_at
    ) values (
      v_batch_id,
      p_creator_economic_identity_id,
      p_cutoff_at,
      p_batch_idempotency_key,
      p_as_of,
      v_instruction_id,
      p_applicable_legal_due_at
    );

    insert into public.m55_r8_payout_instructions_v1 (
      instruction_id,
      batch_id,
      creator_economic_identity_id,
      mode,
      payout_due_at,
      settlement_payable_jpy,
      payout_processing_fee_jpy,
      payout_fee_policy_version,
      withholding_jpy,
      net_payout_jpy,
      parent_instruction_id,
      locked_at,
      payout_due_reliable
    ) values (
      v_instruction_id,
      v_batch_id,
      p_creator_economic_identity_id,
      v_mode,
      v_due,
      v_settlement_payable,
      v_fee,
      ''r8_b_payout_fee_v1'',
      p_withholding_jpy,
      v_net,
      null,
      p_as_of,
      v_due_reliable
    );

    insert into public.m55_r8_payout_fee_charges_v1 (
      fee_charge_id,
      instruction_id,
      fee_jpy,
      fee_policy_version,
      idempotency_key
    ) values (
      v_fee_charge_id,
      v_instruction_id,
      v_fee,
      ''r8_b_payout_fee_v1'',
      p_fee_idempotency_key
    );

    for v_line in select * from tmp_r8_eligible loop
      insert into public.m55_r8_payout_batch_lines_v1 (
        commission_event_id,
        instruction_id,
        allocated_gross_commission_jpy
      ) values (
        v_line.commission_event_id,
        v_instruction_id,
        v_line.gross_jpy
      );
    end loop;

    insert into public.m55_r8_platform_liquidity_reservations_v1 (
      reservation_id,
      batch_id,
      coverage_snapshot_id,
      reserved_net_jpy,
      created_at,
      released_at
    ) values (
      gen_random_uuid(),
      v_batch_id,
      p_coverage_snapshot_id,
      v_net,
      p_as_of,
      null
    );
  exception
    when unique_violation then
      return jsonb_build_object(''ok'', false, ''reason'', ''COMMISSION_ALREADY_ALLOCATED'');
  end;

  v_result := public.m55_r8_build_lock_result_json_v1(v_batch_id);
  v_result := jsonb_set(v_result, ''{created}'', ''true''::jsonb, true);
  return v_result;
end;
$fn$'::text,
    'revoke all on function public.m55_r8_lock_payout_batch_v1(
  uuid, timestamptz, text, text, bigint, uuid, timestamptz, timestamptz
) from public, anon, authenticated'::text,
    'grant execute on function public.m55_r8_lock_payout_batch_v1(
  uuid, timestamptz, text, text, bigint, uuid, timestamptz, timestamptz
) to service_role'::text,
    '-- PATCH-2: helper EXECUTE contract (batch-B completion; Human 2026-12-19).
-- H1: service_role may EXECUTE for CHECK-constrained funding INSERT; H2–H8: lock-internal only.

revoke all on function public.m55_r8_compute_funding_economic_canon_key_v1(
  text, text, text, text
) from public, anon, authenticated'::text,
    'grant execute on function public.m55_r8_compute_funding_economic_canon_key_v1(
  text, text, text, text
) to service_role'::text,
    'revoke all on function public.m55_r8_compute_standard_payout_fee_jpy_v1(bigint)
  from public, anon, authenticated'::text,
    'revoke all on function public.m55_r8_compute_tail_payout_fee_jpy_v1(bigint)
  from public, anon, authenticated'::text,
    'revoke all on function public.m55_r8_jst_ymd_v1(timestamptz)
  from public, anon, authenticated'::text,
    'revoke all on function public.m55_r8_classify_jst_bank_day_v1(timestamptz)
  from public, anon, authenticated'::text,
    'revoke all on function public.m55_r8_adjust_next_japanese_bank_business_day_v1(timestamptz)
  from public, anon, authenticated'::text,
    'revoke all on function public.m55_r8_standard_payout_due_utc_v1(timestamptz)
  from public, anon, authenticated'::text,
    'revoke all on function public.m55_r8_build_lock_result_json_v1(uuid)
  from public, anon, authenticated'::text,
    '-- PATCH-3: Production-shaped ACL (batch-B completion; Human 2026-12-19).
-- R6 revoke-then-grant pattern: strip default/legacy grants from PUBLIC + Supabase API roles, then approved subset only.

revoke all on public.m55_r8_payout_batches_v1 from public, anon, authenticated, service_role'::text,
    'revoke all on public.m55_r8_payout_instructions_v1 from public, anon, authenticated, service_role'::text,
    'revoke all on public.m55_r8_payout_batch_lines_v1 from public, anon, authenticated, service_role'::text,
    'revoke all on public.m55_r8_payout_fee_charges_v1 from public, anon, authenticated, service_role'::text,
    'revoke all on public.m55_r8_payout_attempts_v1 from public, anon, authenticated, service_role'::text,
    'revoke all on public.m55_r8_provider_settlement_events_v1 from public, anon, authenticated, service_role'::text,
    'grant all on public.m55_r8_payout_batches_v1 to service_role'::text,
    'grant all on public.m55_r8_payout_instructions_v1 to service_role'::text,
    'grant all on public.m55_r8_payout_batch_lines_v1 to service_role'::text,
    'grant all on public.m55_r8_payout_fee_charges_v1 to service_role'::text,
    'grant all on public.m55_r8_payout_attempts_v1 to service_role'::text,
    'grant all on public.m55_r8_provider_settlement_events_v1 to service_role'::text,
    'revoke all on public.m55_r8_platform_liquidity_funding_sources_v1 from public, anon, authenticated, service_role'::text,
    'revoke all on public.m55_r8_platform_liquidity_coverage_v1 from public, anon, authenticated, service_role'::text,
    'grant select, insert on public.m55_r8_platform_liquidity_funding_sources_v1 to service_role'::text,
    'grant select, insert on public.m55_r8_platform_liquidity_coverage_v1 to service_role'::text,
    'revoke all on public.m55_r8_platform_liquidity_reservations_v1 from public, anon, authenticated, service_role'::text,
    'grant select, insert, update on public.m55_r8_platform_liquidity_reservations_v1 to service_role'::text,
    'revoke all on public.m55_r8_japanese_bank_calendar_days_v1 from public, anon, authenticated, service_role'::text,
    'grant select on public.m55_r8_japanese_bank_calendar_days_v1 to service_role'::text,
    'revoke all on function public.m55_r8_compute_funding_economic_canon_key_v1(
  text, text, text, text
) from public, anon, authenticated, service_role'::text,
    'revoke all on function public.m55_r8_compute_standard_payout_fee_jpy_v1(bigint)
  from public, anon, authenticated, service_role'::text,
    'revoke all on function public.m55_r8_compute_tail_payout_fee_jpy_v1(bigint)
  from public, anon, authenticated, service_role'::text,
    'revoke all on function public.m55_r8_jst_ymd_v1(timestamptz)
  from public, anon, authenticated, service_role'::text,
    'revoke all on function public.m55_r8_classify_jst_bank_day_v1(timestamptz)
  from public, anon, authenticated, service_role'::text,
    'revoke all on function public.m55_r8_adjust_next_japanese_bank_business_day_v1(timestamptz)
  from public, anon, authenticated, service_role'::text,
    'revoke all on function public.m55_r8_standard_payout_due_utc_v1(timestamptz)
  from public, anon, authenticated, service_role'::text,
    'revoke all on function public.m55_r8_build_lock_result_json_v1(uuid)
  from public, anon, authenticated, service_role'::text,
    'revoke all on function public.m55_r8_lock_payout_batch_v1(
  uuid, timestamptz, text, text, bigint, uuid, timestamptz, timestamptz
) from public, anon, authenticated, service_role'::text,
    'grant execute on function public.m55_r8_compute_funding_economic_canon_key_v1(
  text, text, text, text
) to service_role'::text,
    'grant execute on function public.m55_r8_lock_payout_batch_v1(
  uuid, timestamptz, text, text, bigint, uuid, timestamptz, timestamptz
) to service_role'::text
  ]::text[],
  'm55_r8_settlement_execution_schema_v1'
);

DO $$
BEGIN
  IF to_regclass('public.m55_r8_payout_batches_v1') IS NULL
     OR to_regclass('public.m55_r8_payout_instructions_v1') IS NULL
     OR to_regclass('public.m55_r8_payout_batch_lines_v1') IS NULL
     OR to_regclass('public.m55_r8_payout_fee_charges_v1') IS NULL
     OR to_regclass('public.m55_r8_payout_attempts_v1') IS NULL
     OR to_regclass('public.m55_r8_provider_settlement_events_v1') IS NULL
     OR to_regclass('public.m55_r8_platform_liquidity_funding_sources_v1') IS NULL
     OR to_regclass('public.m55_r8_platform_liquidity_coverage_v1') IS NULL
     OR to_regclass('public.m55_r8_platform_liquidity_reservations_v1') IS NULL
     OR to_regclass('public.m55_r8_japanese_bank_calendar_days_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_SETTLEMENT_TABLE_MISSING_AFTER_APPLY';
  END IF;
END $$;
COMMIT;

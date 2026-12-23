-- M55 R8 P3/Settlement apply (Human-operated) m55.r8.p3-settlement.packet.v1
-- version=20261120181000 name=m55_r8_r7_referral_operating_model_gate_v1 statements=12
-- wave_lock=m55_r8_prod_provider_p3_v1 git_blob=f7a16737b53b9335530c2903b359e277bfc62d40
-- Requires psql -v m55_r8_provider_binding_gate=RESOLVED -v m55_r8_provider_target_ref=hsdxixvoijuujhpyxgdo -v m55_r8_provider_apply_go=P3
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
  IF current_setting('m55.r8.provider.apply_go', true) IS DISTINCT FROM 'P3' THEN
    RAISE EXCEPTION 'HOLD_APPLY_GO_MISSING_OR_MISMATCH';
  END IF;
END $$;
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '600s';

SELECT pg_advisory_xact_lock(hashtext('m55_r8_prod_provider_p3_v1'));
LOCK TABLE supabase_migrations.schema_migrations IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261120181000') THEN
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
-- statement 1 sha256 2689ff55c8ace464bbc6c4d45da247aebe2b7307b6d6cb8d7202917a154fd908
-- M55 R8 → R7 referral operating-model gate (forward-only; depends on 20261120180000_m55_r8_provider_atomic_sync_v1.sql).

create or replace function public.m55_r8_provider_referral_readiness_locked_v1(
  p_creator_economic_identity_id uuid,
  p_stripe_account_id text,
  p_link_state text,
  p_snapshot jsonb,
  p_last_synced_at timestamptz,
  p_downgrade_active boolean
) returns boolean
language plpgsql
stable
set search_path = ''
as $fn$
declare
  v_freshness interval := interval '24 hours';
begin
  if p_stripe_account_id is null or btrim(p_stripe_account_id) = '' then
    return false;
  end if;

  if p_downgrade_active is distinct from false then
    return false;
  end if;

  if p_link_state is distinct from 'PAYOUTS_CAPABILITY_ACTIVE' then
    return false;
  end if;

  if p_snapshot is null or jsonb_typeof(p_snapshot) <> 'object' then
    return false;
  end if;

  if p_last_synced_at is null or p_last_synced_at > now() then
    return false;
  end if;

  if p_last_synced_at < now() - v_freshness then
    return false;
  end if;

  if not public.m55_r8_snapshot_fields_green_v1(p_snapshot) then
    return false;
  end if;

  return true;
end;
$fn$;
-- statement 2 sha256 f95a65e99d8e3c8ac07600fcbd168b52e4b07f8af762d3665b9dd0157fb61244
revoke all on function public.m55_r8_provider_referral_readiness_locked_v1(uuid, text, text, jsonb, timestamptz, boolean)
  from public, anon, authenticated;
-- statement 3 sha256 42f38ea2c6f0668ab0e25ab3637d8828e7bcda7ecb9fcc555b1b35309ebdaddb
grant execute on function public.m55_r8_provider_referral_readiness_locked_v1(uuid, text, text, jsonb, timestamptz, boolean)
  to service_role;
-- statement 4 sha256 7a7a7b3c8866f332cd6b87aed9d221b129a4a9c54e3568624b79d76310282234
create or replace function public.m55_r8_provider_referral_readiness_met_v1(
  p_creator_economic_identity_id uuid
) returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_account record;
begin
  if p_creator_economic_identity_id is null then
    return false;
  end if;

  select
    a.stripe_account_id,
    a.link_state,
    a.last_provider_snapshot,
    a.last_synced_at,
    a.provider_capability_downgrade_active
  into v_account
  from public.m55_r8_stripe_connected_accounts_v1 as a
  where a.creator_economic_identity_id = p_creator_economic_identity_id;

  if not found then
    return false;
  end if;

  if not public.m55_r8_provider_referral_readiness_locked_v1(
    p_creator_economic_identity_id,
    v_account.stripe_account_id,
    v_account.link_state,
    v_account.last_provider_snapshot,
    v_account.last_synced_at,
    v_account.provider_capability_downgrade_active
  ) then
    return false;
  end if;

  if not exists (
    select 1
    from public.m55_r8_creator_tax_profiles_v1 as t
    where t.creator_economic_identity_id = p_creator_economic_identity_id
      and t.schema_version = '2026-10-29-v1'
      and t.tax_residency = 'JAPAN_RESIDENT'
      and t.v1_japan_resident_attested is true
      and t.v1_age_18_plus_attested is true
      and t.withholding_classification = 'ORDINARY_JP_AFFILIATE_V1_ZERO'
      and t.payee_type = 'INDIVIDUAL'
  ) then
    return false;
  end if;

  return true;
end;
$fn$;
-- statement 5 sha256 3096ea8be1e72cbb7411545b9b106e74f406ce72740cb543f45889dd64d0417c
revoke all on function public.m55_r8_provider_referral_readiness_met_v1(uuid) from public, anon, authenticated;
-- statement 6 sha256 86fcd8e089611e80f449f6293d73f2c3bb30acba427e2d015b2100331224a2c7
grant execute on function public.m55_r8_provider_referral_readiness_met_v1(uuid) to service_role;
-- statement 7 sha256 699b1018ec4c61bde22b0ef3560d1146cc8756ad4af7d97a30bc4d08f39839e0
-- R7 issue/rotate lock order stays profile FOR UPDATE, then connected account FOR UPDATE.
-- Provider RPCs take the same profile row FOR NO KEY UPDATE before the account row
-- so webhook event INSERT cannot invert the lock order (SQLSTATE 40P01).
create or replace function public.m55_r7_creator_referral_issue_or_get_v1(
  p_creator_profile_id uuid,
  p_creator_economic_identity_id uuid,
  p_link_id uuid,
  p_token_digest text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_existing uuid;
  v_profile_locked uuid;
  v_account record;
begin
  if p_creator_profile_id is null
     or p_creator_economic_identity_id is null
     or p_link_id is null
     or p_token_digest is null
     or p_token_digest !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_INPUT';
  end if;

  select p.id
  into v_profile_locked
  from public.m55_creator_profiles as p
  where p.id = p_creator_profile_id
    and p.economic_identity_id = p_creator_economic_identity_id
    and p.status = 'ACTIVE'
  for update;

  if v_profile_locked is null then
    raise exception 'CREATOR_REFERRAL_NOT_PERMITTED';
  end if;

  select *
  into v_account
  from public.m55_r8_stripe_connected_accounts_v1 as a
  where a.creator_economic_identity_id = p_creator_economic_identity_id
  for update;

  if not public.m55_r5_creator_referral_clearance_v1(p_creator_economic_identity_id) then
    raise exception 'CREATOR_REFERRAL_NOT_PERMITTED';
  end if;

  if not exists (
    select 1
    from public.m55_r8_creator_tax_profiles_v1 as t
    where t.creator_economic_identity_id = p_creator_economic_identity_id
      and t.schema_version = '2026-10-29-v1'
      and t.tax_residency = 'JAPAN_RESIDENT'
      and t.v1_japan_resident_attested is true
      and t.v1_age_18_plus_attested is true
      and t.withholding_classification = 'ORDINARY_JP_AFFILIATE_V1_ZERO'
      and t.payee_type = 'INDIVIDUAL'
  ) then
    raise exception 'CREATOR_REFERRAL_NOT_PERMITTED';
  end if;

  if not found then
    raise exception 'CREATOR_REFERRAL_NOT_PERMITTED';
  end if;

  if not public.m55_r8_provider_referral_readiness_locked_v1(
    p_creator_economic_identity_id,
    v_account.stripe_account_id,
    v_account.link_state,
    v_account.last_provider_snapshot,
    v_account.last_synced_at,
    v_account.provider_capability_downgrade_active
  ) then
    raise exception 'CREATOR_REFERRAL_NOT_PERMITTED';
  end if;

  select l.id
  into v_existing
  from public.m55_creator_referral_links as l
  where l.creator_economic_identity_id = p_creator_economic_identity_id
    and l.ingest_state = 'ACTIVE'
  limit 1
  for update;

  if v_existing is not null then
    return v_existing;
  end if;

  insert into public.m55_creator_referral_links (
    id,
    creator_profile_id,
    creator_economic_identity_id,
    token_version,
    token_digest,
    ingest_state
  ) values (
    p_link_id,
    p_creator_profile_id,
    p_creator_economic_identity_id,
    'v1',
    p_token_digest,
    'ACTIVE'
  );

  return p_link_id;
end;
$fn$;
-- statement 8 sha256 6d55ac7712d873db12457cc9fa382b4b3e5531e6efdebe0b93326d0c0957a274
create or replace function public.m55_r7_creator_referral_rotate_v1(
  p_creator_profile_id uuid,
  p_creator_economic_identity_id uuid,
  p_expected_active_link_id uuid,
  p_new_link_id uuid,
  p_new_token_digest text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_updated uuid;
  v_profile_locked uuid;
  v_account record;
begin
  if p_creator_profile_id is null
     or p_creator_economic_identity_id is null
     or p_expected_active_link_id is null
     or p_new_link_id is null
     or p_new_token_digest is null
     or p_new_token_digest !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_INPUT';
  end if;

  select p.id
  into v_profile_locked
  from public.m55_creator_profiles as p
  where p.id = p_creator_profile_id
    and p.economic_identity_id = p_creator_economic_identity_id
    and p.status = 'ACTIVE'
  for update;

  if v_profile_locked is null then
    raise exception 'CREATOR_REFERRAL_NOT_PERMITTED';
  end if;

  select *
  into v_account
  from public.m55_r8_stripe_connected_accounts_v1 as a
  where a.creator_economic_identity_id = p_creator_economic_identity_id
  for update;

  if not public.m55_r5_creator_referral_clearance_v1(p_creator_economic_identity_id) then
    raise exception 'CREATOR_REFERRAL_NOT_PERMITTED';
  end if;

  if not exists (
    select 1
    from public.m55_r8_creator_tax_profiles_v1 as t
    where t.creator_economic_identity_id = p_creator_economic_identity_id
      and t.schema_version = '2026-10-29-v1'
      and t.tax_residency = 'JAPAN_RESIDENT'
      and t.v1_japan_resident_attested is true
      and t.v1_age_18_plus_attested is true
      and t.withholding_classification = 'ORDINARY_JP_AFFILIATE_V1_ZERO'
      and t.payee_type = 'INDIVIDUAL'
  ) then
    raise exception 'CREATOR_REFERRAL_NOT_PERMITTED';
  end if;

  if not found then
    raise exception 'CREATOR_REFERRAL_NOT_PERMITTED';
  end if;

  if not public.m55_r8_provider_referral_readiness_locked_v1(
    p_creator_economic_identity_id,
    v_account.stripe_account_id,
    v_account.link_state,
    v_account.last_provider_snapshot,
    v_account.last_synced_at,
    v_account.provider_capability_downgrade_active
  ) then
    raise exception 'CREATOR_REFERRAL_NOT_PERMITTED';
  end if;

  update public.m55_creator_referral_links as l
  set
    ingest_state = 'RETIRED_OR_REVOKED',
    retired_at = now()
  where l.id = p_expected_active_link_id
    and l.creator_economic_identity_id = p_creator_economic_identity_id
    and l.ingest_state = 'ACTIVE'
  returning l.id into v_updated;

  if v_updated is null then
    raise exception 'STALE_ACTIVE_LINK';
  end if;

  insert into public.m55_creator_referral_links (
    id,
    creator_profile_id,
    creator_economic_identity_id,
    token_version,
    token_digest,
    ingest_state
  ) values (
    p_new_link_id,
    p_creator_profile_id,
    p_creator_economic_identity_id,
    'v1',
    p_new_token_digest,
    'ACTIVE'
  );

  return p_new_link_id;
end;
$fn$;
-- statement 9 sha256 978acd27febf16915611c12fd2be6e66899577c05e2fc6e331242773a912583c
revoke all on function public.m55_r7_creator_referral_issue_or_get_v1(uuid, uuid, uuid, text)
  from public, anon, authenticated;
-- statement 10 sha256 ea60063c3e97d04aa183bc14ea9dba623eac122efc253365fad1e9088899a067
revoke all on function public.m55_r7_creator_referral_rotate_v1(uuid, uuid, uuid, uuid, text)
  from public, anon, authenticated;
-- statement 11 sha256 3e081c06351e8fad9422e49a86f1e21a7602e349ca4663cdb09fc3f2707a8f15
grant execute on function public.m55_r7_creator_referral_issue_or_get_v1(uuid, uuid, uuid, text) to service_role;
-- statement 12 sha256 29162d1a59ec15f0e2ccd15d7ff2f0a5381977f323141a7bd382302f8d1358a7
grant execute on function public.m55_r7_creator_referral_rotate_v1(uuid, uuid, uuid, uuid, text) to service_role;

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

INSERT INTO supabase_migrations.schema_migrations (version, statements, name)
VALUES (
  '20261120181000',
  ARRAY[
    '-- M55 R8 → R7 referral operating-model gate (forward-only; depends on 20261120180000_m55_r8_provider_atomic_sync_v1.sql).

create or replace function public.m55_r8_provider_referral_readiness_locked_v1(
  p_creator_economic_identity_id uuid,
  p_stripe_account_id text,
  p_link_state text,
  p_snapshot jsonb,
  p_last_synced_at timestamptz,
  p_downgrade_active boolean
) returns boolean
language plpgsql
stable
set search_path = ''''
as $fn$
declare
  v_freshness interval := interval ''24 hours'';
begin
  if p_stripe_account_id is null or btrim(p_stripe_account_id) = '''' then
    return false;
  end if;

  if p_downgrade_active is distinct from false then
    return false;
  end if;

  if p_link_state is distinct from ''PAYOUTS_CAPABILITY_ACTIVE'' then
    return false;
  end if;

  if p_snapshot is null or jsonb_typeof(p_snapshot) <> ''object'' then
    return false;
  end if;

  if p_last_synced_at is null or p_last_synced_at > now() then
    return false;
  end if;

  if p_last_synced_at < now() - v_freshness then
    return false;
  end if;

  if not public.m55_r8_snapshot_fields_green_v1(p_snapshot) then
    return false;
  end if;

  return true;
end;
$fn$'::text,
    'revoke all on function public.m55_r8_provider_referral_readiness_locked_v1(uuid, text, text, jsonb, timestamptz, boolean)
  from public, anon, authenticated'::text,
    'grant execute on function public.m55_r8_provider_referral_readiness_locked_v1(uuid, text, text, jsonb, timestamptz, boolean)
  to service_role'::text,
    'create or replace function public.m55_r8_provider_referral_readiness_met_v1(
  p_creator_economic_identity_id uuid
) returns boolean
language plpgsql
security definer
set search_path = ''''
as $fn$
declare
  v_account record;
begin
  if p_creator_economic_identity_id is null then
    return false;
  end if;

  select
    a.stripe_account_id,
    a.link_state,
    a.last_provider_snapshot,
    a.last_synced_at,
    a.provider_capability_downgrade_active
  into v_account
  from public.m55_r8_stripe_connected_accounts_v1 as a
  where a.creator_economic_identity_id = p_creator_economic_identity_id;

  if not found then
    return false;
  end if;

  if not public.m55_r8_provider_referral_readiness_locked_v1(
    p_creator_economic_identity_id,
    v_account.stripe_account_id,
    v_account.link_state,
    v_account.last_provider_snapshot,
    v_account.last_synced_at,
    v_account.provider_capability_downgrade_active
  ) then
    return false;
  end if;

  if not exists (
    select 1
    from public.m55_r8_creator_tax_profiles_v1 as t
    where t.creator_economic_identity_id = p_creator_economic_identity_id
      and t.schema_version = ''2026-10-29-v1''
      and t.tax_residency = ''JAPAN_RESIDENT''
      and t.v1_japan_resident_attested is true
      and t.v1_age_18_plus_attested is true
      and t.withholding_classification = ''ORDINARY_JP_AFFILIATE_V1_ZERO''
      and t.payee_type = ''INDIVIDUAL''
  ) then
    return false;
  end if;

  return true;
end;
$fn$'::text,
    'revoke all on function public.m55_r8_provider_referral_readiness_met_v1(uuid) from public, anon, authenticated'::text,
    'grant execute on function public.m55_r8_provider_referral_readiness_met_v1(uuid) to service_role'::text,
    '-- R7 issue/rotate lock order stays profile FOR UPDATE, then connected account FOR UPDATE.
-- Provider RPCs take the same profile row FOR NO KEY UPDATE before the account row
-- so webhook event INSERT cannot invert the lock order (SQLSTATE 40P01).
create or replace function public.m55_r7_creator_referral_issue_or_get_v1(
  p_creator_profile_id uuid,
  p_creator_economic_identity_id uuid,
  p_link_id uuid,
  p_token_digest text
) returns uuid
language plpgsql
security definer
set search_path = ''''
as $fn$
declare
  v_existing uuid;
  v_profile_locked uuid;
  v_account record;
begin
  if p_creator_profile_id is null
     or p_creator_economic_identity_id is null
     or p_link_id is null
     or p_token_digest is null
     or p_token_digest !~ ''^[0-9a-f]{64}$'' then
    raise exception ''INVALID_INPUT'';
  end if;

  select p.id
  into v_profile_locked
  from public.m55_creator_profiles as p
  where p.id = p_creator_profile_id
    and p.economic_identity_id = p_creator_economic_identity_id
    and p.status = ''ACTIVE''
  for update;

  if v_profile_locked is null then
    raise exception ''CREATOR_REFERRAL_NOT_PERMITTED'';
  end if;

  select *
  into v_account
  from public.m55_r8_stripe_connected_accounts_v1 as a
  where a.creator_economic_identity_id = p_creator_economic_identity_id
  for update;

  if not public.m55_r5_creator_referral_clearance_v1(p_creator_economic_identity_id) then
    raise exception ''CREATOR_REFERRAL_NOT_PERMITTED'';
  end if;

  if not exists (
    select 1
    from public.m55_r8_creator_tax_profiles_v1 as t
    where t.creator_economic_identity_id = p_creator_economic_identity_id
      and t.schema_version = ''2026-10-29-v1''
      and t.tax_residency = ''JAPAN_RESIDENT''
      and t.v1_japan_resident_attested is true
      and t.v1_age_18_plus_attested is true
      and t.withholding_classification = ''ORDINARY_JP_AFFILIATE_V1_ZERO''
      and t.payee_type = ''INDIVIDUAL''
  ) then
    raise exception ''CREATOR_REFERRAL_NOT_PERMITTED'';
  end if;

  if not found then
    raise exception ''CREATOR_REFERRAL_NOT_PERMITTED'';
  end if;

  if not public.m55_r8_provider_referral_readiness_locked_v1(
    p_creator_economic_identity_id,
    v_account.stripe_account_id,
    v_account.link_state,
    v_account.last_provider_snapshot,
    v_account.last_synced_at,
    v_account.provider_capability_downgrade_active
  ) then
    raise exception ''CREATOR_REFERRAL_NOT_PERMITTED'';
  end if;

  select l.id
  into v_existing
  from public.m55_creator_referral_links as l
  where l.creator_economic_identity_id = p_creator_economic_identity_id
    and l.ingest_state = ''ACTIVE''
  limit 1
  for update;

  if v_existing is not null then
    return v_existing;
  end if;

  insert into public.m55_creator_referral_links (
    id,
    creator_profile_id,
    creator_economic_identity_id,
    token_version,
    token_digest,
    ingest_state
  ) values (
    p_link_id,
    p_creator_profile_id,
    p_creator_economic_identity_id,
    ''v1'',
    p_token_digest,
    ''ACTIVE''
  );

  return p_link_id;
end;
$fn$'::text,
    'create or replace function public.m55_r7_creator_referral_rotate_v1(
  p_creator_profile_id uuid,
  p_creator_economic_identity_id uuid,
  p_expected_active_link_id uuid,
  p_new_link_id uuid,
  p_new_token_digest text
) returns uuid
language plpgsql
security definer
set search_path = ''''
as $fn$
declare
  v_updated uuid;
  v_profile_locked uuid;
  v_account record;
begin
  if p_creator_profile_id is null
     or p_creator_economic_identity_id is null
     or p_expected_active_link_id is null
     or p_new_link_id is null
     or p_new_token_digest is null
     or p_new_token_digest !~ ''^[0-9a-f]{64}$'' then
    raise exception ''INVALID_INPUT'';
  end if;

  select p.id
  into v_profile_locked
  from public.m55_creator_profiles as p
  where p.id = p_creator_profile_id
    and p.economic_identity_id = p_creator_economic_identity_id
    and p.status = ''ACTIVE''
  for update;

  if v_profile_locked is null then
    raise exception ''CREATOR_REFERRAL_NOT_PERMITTED'';
  end if;

  select *
  into v_account
  from public.m55_r8_stripe_connected_accounts_v1 as a
  where a.creator_economic_identity_id = p_creator_economic_identity_id
  for update;

  if not public.m55_r5_creator_referral_clearance_v1(p_creator_economic_identity_id) then
    raise exception ''CREATOR_REFERRAL_NOT_PERMITTED'';
  end if;

  if not exists (
    select 1
    from public.m55_r8_creator_tax_profiles_v1 as t
    where t.creator_economic_identity_id = p_creator_economic_identity_id
      and t.schema_version = ''2026-10-29-v1''
      and t.tax_residency = ''JAPAN_RESIDENT''
      and t.v1_japan_resident_attested is true
      and t.v1_age_18_plus_attested is true
      and t.withholding_classification = ''ORDINARY_JP_AFFILIATE_V1_ZERO''
      and t.payee_type = ''INDIVIDUAL''
  ) then
    raise exception ''CREATOR_REFERRAL_NOT_PERMITTED'';
  end if;

  if not found then
    raise exception ''CREATOR_REFERRAL_NOT_PERMITTED'';
  end if;

  if not public.m55_r8_provider_referral_readiness_locked_v1(
    p_creator_economic_identity_id,
    v_account.stripe_account_id,
    v_account.link_state,
    v_account.last_provider_snapshot,
    v_account.last_synced_at,
    v_account.provider_capability_downgrade_active
  ) then
    raise exception ''CREATOR_REFERRAL_NOT_PERMITTED'';
  end if;

  update public.m55_creator_referral_links as l
  set
    ingest_state = ''RETIRED_OR_REVOKED'',
    retired_at = now()
  where l.id = p_expected_active_link_id
    and l.creator_economic_identity_id = p_creator_economic_identity_id
    and l.ingest_state = ''ACTIVE''
  returning l.id into v_updated;

  if v_updated is null then
    raise exception ''STALE_ACTIVE_LINK'';
  end if;

  insert into public.m55_creator_referral_links (
    id,
    creator_profile_id,
    creator_economic_identity_id,
    token_version,
    token_digest,
    ingest_state
  ) values (
    p_new_link_id,
    p_creator_profile_id,
    p_creator_economic_identity_id,
    ''v1'',
    p_new_token_digest,
    ''ACTIVE''
  );

  return p_new_link_id;
end;
$fn$'::text,
    'revoke all on function public.m55_r7_creator_referral_issue_or_get_v1(uuid, uuid, uuid, text)
  from public, anon, authenticated'::text,
    'revoke all on function public.m55_r7_creator_referral_rotate_v1(uuid, uuid, uuid, uuid, text)
  from public, anon, authenticated'::text,
    'grant execute on function public.m55_r7_creator_referral_issue_or_get_v1(uuid, uuid, uuid, text) to service_role'::text,
    'grant execute on function public.m55_r7_creator_referral_rotate_v1(uuid, uuid, uuid, uuid, text) to service_role'::text
  ]::text[],
  'm55_r8_r7_referral_operating_model_gate_v1'
);
COMMIT;

-- M55 R8 provider plane apply (Human-operated) P1/P2 packet m55.r8.provider-p1-p2.packet.final
-- version=20261029000000 name=m55_r8_a_creator_provider_onboarding_v1 statements=19
-- wave_lock=m55_r8_prod_provider_p1_p2_v1 git_blob=f56b0b755c36089a3983fd697ad262334fd45cc3
-- Requires psql -v m55_r8_provider_binding_gate=RESOLVED -v m55_r8_provider_target_ref=hsdxixvoijuujhpyxgdo -v m55_r8_provider_apply_go=P1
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
  IF current_setting('m55.r8.provider.apply_go', true) IS DISTINCT FROM 'P1' THEN
    RAISE EXCEPTION 'HOLD_APPLY_GO_MISSING_OR_MISMATCH';
  END IF;
END $$;
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '600s';

SELECT pg_advisory_xact_lock(hashtext('m55_r8_prod_provider_p1_p2_v1'));
LOCK TABLE supabase_migrations.schema_migrations IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261029000000') THEN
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

DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations m
     WHERE m.version = ANY (ARRAY['20261029000000', '20261120180000', '20261120181000']::text[])
  ) THEN
    RAISE EXCEPTION 'HOLD_PROVIDER_WAVE_HISTORY_PRESENT';
  END IF;
  IF to_regclass('public.m55_r8_creator_tax_profiles_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_P1_OBJECTS_ALREADY_PRESENT';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_sync_reserve_v1'
  ) OR EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_referral_readiness_met_v1'
  ) THEN
    RAISE EXCEPTION 'HOLD_PROVIDER_FUTURE_OBJECT_PRESENT';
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

-- statement 1 sha256 95b9d34707f66cbb41b9530572186e533e4a2736af368c13ebef7ef119848c72
-- M55 R8-A Creator provider onboarding v1 — tax profile + Stripe linkage plane (draft; local only until Human apply GO).
-- Stores provider ids and redacted readiness snapshots only. No bank account numbers, My Number, KYC blobs, or secrets.

create table public.m55_r8_creator_tax_profiles_v1 (
  creator_economic_identity_id uuid primary key
    references public.m55_creator_profiles (economic_identity_id) on delete restrict,
  schema_version text not null default '2026-10-29-v1'
    check (schema_version = '2026-10-29-v1'),
  tax_residency text not null
    check (tax_residency = 'JAPAN_RESIDENT'),
  payee_type text not null
    check (payee_type in ('INDIVIDUAL', 'CORPORATION')),
  invoice_registration_status text not null
    check (invoice_registration_status in ('NOT_REGISTERED', 'REGISTERED', 'NOT_APPLICABLE')),
  invoice_registration_number text null,
  withholding_classification text not null
    check (withholding_classification = 'ORDINARY_JP_AFFILIATE_V1_ZERO'),
  tax_profile_effective_at timestamptz not null,
  v1_japan_resident_attested boolean not null default true,
  v1_age_18_plus_attested boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint m55_r8_tax_invoice_number_when_registered check (
    (invoice_registration_status = 'REGISTERED' and invoice_registration_number is not null)
    or (invoice_registration_status <> 'REGISTERED' and invoice_registration_number is null)
  )
);
-- statement 2 sha256 9f6175a2296b4a5a65454d430685de28d396946dcc5f47d703f42e454143d8f5
create table public.m55_r8_stripe_connected_accounts_v1 (
  id uuid primary key default gen_random_uuid(),
  creator_economic_identity_id uuid not null unique
    references public.m55_creator_profiles (economic_identity_id) on delete restrict,
  stripe_account_id text null unique,
  link_state text not null default 'NOT_STARTED'
    check (link_state in (
      'NOT_STARTED',
      'ACCOUNT_STUB',
      'ONBOARDING_LINK_ISSUED',
      'PROVIDER_DETAILS_SUBMITTED',
      'PAYOUTS_CAPABILITY_ACTIVE',
      'BLOCKED',
      'ERROR'
    )),
  create_idempotency_key text not null,
  last_onboarding_session_id uuid null,
  last_onboarding_url_issued_at timestamptz null,
  last_provider_snapshot jsonb null,
  last_synced_at timestamptz null,
  last_error_code text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint m55_r8_stripe_create_idempotency_unique unique (create_idempotency_key)
);
-- statement 3 sha256 23c39029d68b7afabd0cde16e60d41058e3193e026310783ccf8355d91806aa3
create table public.m55_r8_provider_onboarding_sessions_v1 (
  id uuid primary key default gen_random_uuid(),
  creator_economic_identity_id uuid not null
    references public.m55_creator_profiles (economic_identity_id) on delete restrict,
  client_idempotency_key text not null,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'COMPLETED', 'EXPIRED', 'FAILED')),
  return_path text not null,
  expires_at timestamptz not null,
  completed_at timestamptz null,
  created_at timestamptz not null default now(),
  constraint m55_r8_onboarding_session_idempotency unique (creator_economic_identity_id, client_idempotency_key)
);
-- statement 4 sha256 54fef70f690e9ff7836fdace365d0b40b139fdcffbf0bb8ad57c05db686dbee4
create index m55_r8_onboarding_sessions_economic_idx
  on public.m55_r8_provider_onboarding_sessions_v1 (creator_economic_identity_id, created_at desc);
-- statement 5 sha256 2e21b54cc1dc91b19994c148fbe38a82bb2b64b836934293dcda76a17895b0fd
create table public.m55_r8_provider_onboarding_events_v1 (
  id uuid primary key default gen_random_uuid(),
  creator_economic_identity_id uuid not null
    references public.m55_creator_profiles (economic_identity_id) on delete restrict,
  event_type text not null,
  idempotency_key text not null unique,
  payload_redacted jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
-- statement 6 sha256 5abaac003cd66660ec8a31496a31db58280c0afffadf6d9230ee53ffee1c1885
create or replace function public.m55_r8_reject_provider_onboarding_event_mutation_v1()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'R8_PROVIDER_ONBOARDING_EVENTS_APPEND_ONLY';
end $$;
-- statement 7 sha256 75ba9664b10f334bd230bec38269f66140129cfe60064a10d2621f8929549cb8
create trigger m55_r8_provider_onboarding_events_immutable
  before update or delete on public.m55_r8_provider_onboarding_events_v1
  for each row execute function public.m55_r8_reject_provider_onboarding_event_mutation_v1();
-- statement 8 sha256 21d36a88380639318b8c1edb0e9778ec47455d59c646ac663391fb80240b5cf0
alter table public.m55_r8_creator_tax_profiles_v1 enable row level security;
-- statement 9 sha256 76be1a2190ed72ad916b6b001b07d17ecea8121fe11c180178076e7a4a734ad7
alter table public.m55_r8_stripe_connected_accounts_v1 enable row level security;
-- statement 10 sha256 260693b2287564c33f48e3509d4bdd292a66340e36f6397c734ae9c8594f5b63
alter table public.m55_r8_provider_onboarding_sessions_v1 enable row level security;
-- statement 11 sha256 e933af3f873ca5a7a93bfc0b32e9d25ee23b198a27a75f2a1efd409928327c40
alter table public.m55_r8_provider_onboarding_events_v1 enable row level security;
-- statement 12 sha256 d17c63bd5c5900fa50b2f05486916a835c5250beabd2104c44b35d3eb6f77d30
revoke all on public.m55_r8_creator_tax_profiles_v1 from public, anon, authenticated;
-- statement 13 sha256 6a3857d99a7741862526a9ab6a121e2ad1e8fcf56712b67d818846887a2d6078
revoke all on public.m55_r8_stripe_connected_accounts_v1 from public, anon, authenticated;
-- statement 14 sha256 f83ab1269949dc08fb8705e8aabd6c5fc5716f6380ccf27d49fc8483d864badd
revoke all on public.m55_r8_provider_onboarding_sessions_v1 from public, anon, authenticated;
-- statement 15 sha256 eb6f0e69e52dd78ea6ed55a794a5afbdb30aae3bd380c543edfe7554e6d2091d
revoke all on public.m55_r8_provider_onboarding_events_v1 from public, anon, authenticated;
-- statement 16 sha256 81ef1e97102d47108f57dc05874186db7eb70ad944eaf346bb669f6b40531a75
grant all on public.m55_r8_creator_tax_profiles_v1 to service_role;
-- statement 17 sha256 ff58a53605e0279833223905cfffe55aadd64e616e94443ce66493cecb692d59
grant all on public.m55_r8_stripe_connected_accounts_v1 to service_role;
-- statement 18 sha256 c581879f9c71df5066f6e71eeaa55441d59a4c583bde44530537b412420eadcb
grant all on public.m55_r8_provider_onboarding_sessions_v1 to service_role;
-- statement 19 sha256 ac2d6687c9cf9456fb4821ed379c41c27fc882590b5025f05696ec00836c4a31
grant all on public.m55_r8_provider_onboarding_events_v1 to service_role;

DO $$
BEGIN
  IF to_regclass('public.m55_r8_creator_tax_profiles_v1') IS NULL THEN RAISE EXCEPTION 'HOLD_P1_TAX_TABLE_MISSING'; END IF;
  IF to_regclass('public.m55_r8_stripe_connected_accounts_v1') IS NULL THEN RAISE EXCEPTION 'HOLD_P1_STRIPE_TABLE_MISSING'; END IF;
  IF to_regclass('public.m55_r8_provider_onboarding_sessions_v1') IS NULL THEN RAISE EXCEPTION 'HOLD_P1_SESSIONS_TABLE_MISSING'; END IF;
  IF to_regclass('public.m55_r8_provider_onboarding_events_v1') IS NULL THEN RAISE EXCEPTION 'HOLD_P1_EVENTS_TABLE_MISSING'; END IF;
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
  '20261029000000',
  ARRAY[
    '-- M55 R8-A Creator provider onboarding v1 — tax profile + Stripe linkage plane (draft; local only until Human apply GO).
-- Stores provider ids and redacted readiness snapshots only. No bank account numbers, My Number, KYC blobs, or secrets.

create table public.m55_r8_creator_tax_profiles_v1 (
  creator_economic_identity_id uuid primary key
    references public.m55_creator_profiles (economic_identity_id) on delete restrict,
  schema_version text not null default ''2026-10-29-v1''
    check (schema_version = ''2026-10-29-v1''),
  tax_residency text not null
    check (tax_residency = ''JAPAN_RESIDENT''),
  payee_type text not null
    check (payee_type in (''INDIVIDUAL'', ''CORPORATION'')),
  invoice_registration_status text not null
    check (invoice_registration_status in (''NOT_REGISTERED'', ''REGISTERED'', ''NOT_APPLICABLE'')),
  invoice_registration_number text null,
  withholding_classification text not null
    check (withholding_classification = ''ORDINARY_JP_AFFILIATE_V1_ZERO''),
  tax_profile_effective_at timestamptz not null,
  v1_japan_resident_attested boolean not null default true,
  v1_age_18_plus_attested boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint m55_r8_tax_invoice_number_when_registered check (
    (invoice_registration_status = ''REGISTERED'' and invoice_registration_number is not null)
    or (invoice_registration_status <> ''REGISTERED'' and invoice_registration_number is null)
  )
)'::text,
    'create table public.m55_r8_stripe_connected_accounts_v1 (
  id uuid primary key default gen_random_uuid(),
  creator_economic_identity_id uuid not null unique
    references public.m55_creator_profiles (economic_identity_id) on delete restrict,
  stripe_account_id text null unique,
  link_state text not null default ''NOT_STARTED''
    check (link_state in (
      ''NOT_STARTED'',
      ''ACCOUNT_STUB'',
      ''ONBOARDING_LINK_ISSUED'',
      ''PROVIDER_DETAILS_SUBMITTED'',
      ''PAYOUTS_CAPABILITY_ACTIVE'',
      ''BLOCKED'',
      ''ERROR''
    )),
  create_idempotency_key text not null,
  last_onboarding_session_id uuid null,
  last_onboarding_url_issued_at timestamptz null,
  last_provider_snapshot jsonb null,
  last_synced_at timestamptz null,
  last_error_code text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint m55_r8_stripe_create_idempotency_unique unique (create_idempotency_key)
)'::text,
    'create table public.m55_r8_provider_onboarding_sessions_v1 (
  id uuid primary key default gen_random_uuid(),
  creator_economic_identity_id uuid not null
    references public.m55_creator_profiles (economic_identity_id) on delete restrict,
  client_idempotency_key text not null,
  status text not null default ''PENDING''
    check (status in (''PENDING'', ''COMPLETED'', ''EXPIRED'', ''FAILED'')),
  return_path text not null,
  expires_at timestamptz not null,
  completed_at timestamptz null,
  created_at timestamptz not null default now(),
  constraint m55_r8_onboarding_session_idempotency unique (creator_economic_identity_id, client_idempotency_key)
)'::text,
    'create index m55_r8_onboarding_sessions_economic_idx
  on public.m55_r8_provider_onboarding_sessions_v1 (creator_economic_identity_id, created_at desc)'::text,
    'create table public.m55_r8_provider_onboarding_events_v1 (
  id uuid primary key default gen_random_uuid(),
  creator_economic_identity_id uuid not null
    references public.m55_creator_profiles (economic_identity_id) on delete restrict,
  event_type text not null,
  idempotency_key text not null unique,
  payload_redacted jsonb not null default ''{}''::jsonb,
  created_at timestamptz not null default now()
)'::text,
    'create or replace function public.m55_r8_reject_provider_onboarding_event_mutation_v1()
returns trigger language plpgsql set search_path = '''' as $$
begin
  raise exception ''R8_PROVIDER_ONBOARDING_EVENTS_APPEND_ONLY'';
end $$'::text,
    'create trigger m55_r8_provider_onboarding_events_immutable
  before update or delete on public.m55_r8_provider_onboarding_events_v1
  for each row execute function public.m55_r8_reject_provider_onboarding_event_mutation_v1()'::text,
    'alter table public.m55_r8_creator_tax_profiles_v1 enable row level security'::text,
    'alter table public.m55_r8_stripe_connected_accounts_v1 enable row level security'::text,
    'alter table public.m55_r8_provider_onboarding_sessions_v1 enable row level security'::text,
    'alter table public.m55_r8_provider_onboarding_events_v1 enable row level security'::text,
    'revoke all on public.m55_r8_creator_tax_profiles_v1 from public, anon, authenticated'::text,
    'revoke all on public.m55_r8_stripe_connected_accounts_v1 from public, anon, authenticated'::text,
    'revoke all on public.m55_r8_provider_onboarding_sessions_v1 from public, anon, authenticated'::text,
    'revoke all on public.m55_r8_provider_onboarding_events_v1 from public, anon, authenticated'::text,
    'grant all on public.m55_r8_creator_tax_profiles_v1 to service_role'::text,
    'grant all on public.m55_r8_stripe_connected_accounts_v1 to service_role'::text,
    'grant all on public.m55_r8_provider_onboarding_sessions_v1 to service_role'::text,
    'grant all on public.m55_r8_provider_onboarding_events_v1 to service_role'::text
  ]::text[],
  'm55_r8_a_creator_provider_onboarding_v1'
);
COMMIT;

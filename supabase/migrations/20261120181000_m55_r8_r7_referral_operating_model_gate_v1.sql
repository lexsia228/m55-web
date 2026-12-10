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

revoke all on function public.m55_r8_provider_referral_readiness_locked_v1(uuid, text, text, jsonb, timestamptz, boolean)
  from public, anon, authenticated;
grant execute on function public.m55_r8_provider_referral_readiness_locked_v1(uuid, text, text, jsonb, timestamptz, boolean)
  to service_role;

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

revoke all on function public.m55_r8_provider_referral_readiness_met_v1(uuid) from public, anon, authenticated;
grant execute on function public.m55_r8_provider_referral_readiness_met_v1(uuid) to service_role;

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

revoke all on function public.m55_r7_creator_referral_issue_or_get_v1(uuid, uuid, uuid, text)
  from public, anon, authenticated;
revoke all on function public.m55_r7_creator_referral_rotate_v1(uuid, uuid, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.m55_r7_creator_referral_issue_or_get_v1(uuid, uuid, uuid, text) to service_role;
grant execute on function public.m55_r7_creator_referral_rotate_v1(uuid, uuid, uuid, uuid, text) to service_role;
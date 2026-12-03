-- M55 R8 — Provider atomic snapshot sync reservation / finalize (forward-only; LOCAL file until Human apply GO).
-- No Stripe network I/O inside transactions. service_role-only RPCs.

create extension if not exists pgcrypto;

grant execute on function extensions.digest(bytea, text) to service_role;

alter table public.m55_r8_stripe_connected_accounts_v1
  add column if not exists provider_sync_fence_generation bigint not null default 0
    check (provider_sync_fence_generation >= 0),
  add column if not exists provider_capability_downgrade_active boolean not null default false,
  add column if not exists provider_capability_transition_observed_at timestamptz null;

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

create index if not exists m55_r8_provider_sync_ops_economic_reserved_idx
  on public.m55_r8_provider_snapshot_sync_operations_v1 (creator_economic_identity_id, reserved_at desc);

create index if not exists m55_r8_provider_sync_ops_economic_status_idx
  on public.m55_r8_provider_snapshot_sync_operations_v1 (creator_economic_identity_id, status)
  where status = 'PENDING';

alter table public.m55_r8_provider_snapshot_sync_operations_v1 enable row level security;
revoke all on public.m55_r8_provider_snapshot_sync_operations_v1 from public, anon, authenticated;
grant all on public.m55_r8_provider_snapshot_sync_operations_v1 to service_role;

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

revoke all on function public.m55_r8_provider_sync_idempotency_digest_v1(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.m55_r8_provider_sync_idempotency_digest_v1(uuid, text, text, text) to service_role;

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

revoke all on function public.m55_r8_snapshot_well_formed_v1(jsonb) from public, anon, authenticated;
revoke all on function public.m55_r8_snapshot_fields_green_v1(jsonb) from public, anon, authenticated;
grant execute on function public.m55_r8_snapshot_well_formed_v1(jsonb) to service_role;
grant execute on function public.m55_r8_snapshot_fields_green_v1(jsonb) to service_role;

update public.m55_r8_stripe_connected_accounts_v1 as a
set provider_capability_downgrade_active = true
where a.provider_capability_downgrade_active is distinct from true
  and a.last_provider_snapshot is not null
  and not public.m55_r8_snapshot_well_formed_v1(a.last_provider_snapshot);

update public.m55_r8_stripe_connected_accounts_v1 as a
set provider_capability_downgrade_active = true
where a.provider_capability_downgrade_active is distinct from true
  and a.last_provider_snapshot is not null
  and public.m55_r8_snapshot_well_formed_v1(a.last_provider_snapshot)
  and not public.m55_r8_snapshot_fields_green_v1(a.last_provider_snapshot);

update public.m55_r8_stripe_connected_accounts_v1 as a
set provider_capability_downgrade_active = true
where a.provider_capability_downgrade_active is distinct from true
  and exists (
    select 1
    from public.m55_r8_provider_onboarding_events_v1 as e
    where e.creator_economic_identity_id = a.creator_economic_identity_id
      and e.event_type in ('PROVIDER_CAPABILITY_DOWNGRADE', 'PROVIDER_CONNECT_DEAUTHORIZED')
  );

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

update public.m55_r8_stripe_connected_accounts_v1 as a
set provider_capability_transition_observed_at = coalesce(a.last_synced_at, a.created_at, now())
where a.provider_capability_downgrade_active = true
  and a.provider_capability_transition_observed_at is null;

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

revoke all on function public.m55_r8_lock_profile_row_before_provider_account_v1(uuid) from public, anon, authenticated;
grant execute on function public.m55_r8_lock_profile_row_before_provider_account_v1(uuid) to service_role;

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

revoke all on function public.m55_r8_provider_sync_reserve_v1(uuid, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.m55_r8_provider_sync_reserve_v1(uuid, text, text, text, boolean) to service_role;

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

revoke all on function public.m55_r8_provider_sync_finalize_v1(uuid, bigint, text, jsonb, timestamptz, timestamptz)
  from public, anon, authenticated;
grant execute on function public.m55_r8_provider_sync_finalize_v1(uuid, bigint, text, jsonb, timestamptz, timestamptz) to service_role;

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

revoke all on function public.m55_r8_provider_sync_fail_v1(uuid, bigint, text)
  from public, anon, authenticated;
grant execute on function public.m55_r8_provider_sync_fail_v1(uuid, bigint, text) to service_role;

drop function if exists public.m55_r8_provider_webhook_persist_v1(uuid, text, text, jsonb, boolean, text, timestamptz, text);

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

revoke all on function public.m55_r8_provider_webhook_persist_v1(uuid, text, text, jsonb, boolean, text, timestamptz, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.m55_r8_provider_webhook_persist_v1(uuid, text, text, jsonb, boolean, text, timestamptz, text, text, timestamptz) to service_role;

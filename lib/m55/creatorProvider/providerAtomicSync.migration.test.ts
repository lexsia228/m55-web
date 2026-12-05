import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const ROOT = process.cwd();
const ATOMIC_SQL = join(
  ROOT,
  'supabase/migrations/20261120180000_m55_r8_provider_atomic_sync_v1.sql',
);
const INTERLOCK_SQL = join(
  ROOT,
  'supabase/migrations/20261120181000_m55_r8_r7_referral_operating_model_gate_v1.sql',
);

describe('R8 provider atomic sync migrations — static contract', () => {
  it('declares sync operation table, fencing columns, and service_role-only RPC grants', () => {
    const sql = readFileSync(ATOMIC_SQL, 'utf8');
    assert.match(sql, /m55_r8_provider_snapshot_sync_operations_v1/);
    assert.match(sql, /provider_sync_fence_generation/);
    assert.match(sql, /provider_capability_downgrade_active/);
    assert.match(sql, /m55_r8_provider_sync_reserve_v1/);
    assert.match(sql, /m55_r8_provider_sync_finalize_v1/);
    assert.match(sql, /drop function if exists public\.m55_r8_provider_webhook_persist_v1\(uuid, text, text, jsonb, boolean, text, timestamptz, text\);/);
    assert.match(
      sql,
      /m55_r8_provider_webhook_persist_v1\(\s*p_creator_economic_identity_id uuid,\s*p_stripe_account_id text,\s*p_receipt_idempotency_key text,\s*p_receipt_payload jsonb,\s*p_record_downgrade boolean,\s*p_downgrade_idempotency_key text,\s*p_downgrade_observed_at timestamptz,\s*p_event_type text,\s*p_stripe_event_id text,\s*p_event_created_at timestamptz\s*\)/,
    );
    const persistStart = sql.indexOf('create or replace function public.m55_r8_provider_webhook_persist_v1');
    assert.ok(persistStart >= 0);
    const persistBody = sql.slice(persistStart);
    assert.match(persistBody, /o\.observation_started_at is not null/);
    assert.match(persistBody, /o\.observation_completed_at is not null/);
    assert.match(persistBody, /o\.observation_completed_at >= o\.observation_started_at/);
    assert.match(persistBody, /o\.observation_completed_at = v_account\.last_synced_at/);
    assert.match(persistBody, /o\.operation_generation = v_account\.provider_sync_fence_generation/);
    assert.match(persistBody, /o\.stripe_account_id = p_stripe_account_id/);
    assert.match(persistBody, /o\.observation_started_at > p_event_created_at/);
    assert.match(persistBody, /m55_r8_snapshot_fields_green_v1\(v_account\.last_provider_snapshot\)/);
    assert.match(persistBody, /provider_capability_downgrade_active is false/);
    assert.doesNotMatch(persistBody, /v_account\.last_synced_at > p_event_created_at/);
    assert.doesNotMatch(persistBody, /v_account\.last_synced_at >= p_event_created_at/);
    assert.match(sql, /coalesce\(p_event_type, ''\) <> 'account\.application\.deauthorized'/);
    assert.match(sql, /'downgradeSuperseded', v_downgrade_superseded/);
    assert.match(
      sql,
      /grant execute on function public\.m55_r8_provider_webhook_persist_v1\(uuid, text, text, jsonb, boolean, text, timestamptz, text, text, timestamptz\) to service_role/,
    );
    assert.match(sql, /m55_r8_provider_sync_scoped_idempotency/);
    assert.match(sql, /extensions\.digest/);
    assert.match(sql, /m55_r8_snapshot_well_formed_v1/);
    assert.match(sql, /p_snapshot \? 'detailsSubmitted'/);
    assert.match(sql, /DUPLICATE_PENDING/);
    assert.doesNotMatch(sql, /coalesce\(p_snapshot #>> '\{chargesEnabled\}'/);
    assert.match(sql, /security definer/);
    assert.match(sql, /set search_path = ''/);
    assert.match(sql, /revoke all on function public\.m55_r8_provider_sync_reserve_v1/);
    assert.match(sql, /grant execute on function public\.m55_r8_provider_sync_reserve_v1.*service_role/);
    assert.match(sql, /idempotency_digest text not null/);
  });

  it('finalize records snapshot and capability in one function body', () => {
    const sql = readFileSync(ATOMIC_SQL, 'utf8');
    const finalizeStart = sql.indexOf('create or replace function public.m55_r8_provider_sync_finalize_v1');
    const finalizeEnd = sql.indexOf('create or replace function public.m55_r8_provider_sync_fail_v1');
    assert.ok(finalizeStart >= 0 && finalizeEnd > finalizeStart);
    const body = sql.slice(finalizeStart, finalizeEnd);
    assert.match(body, /update public\.m55_r8_stripe_connected_accounts_v1/);
    assert.match(body, /PROVIDER_SNAPSHOT_SYNCED/);
    assert.match(body, /PROVIDER_SYNC_FENCE_MISMATCH/);
    assert.match(body, /PROVIDER_OBSERVATION_STALE/);
  });

  it('R7 referral interlock migration guards issue/rotate with provider readiness helper', () => {
    const sql = readFileSync(INTERLOCK_SQL, 'utf8');
    assert.match(sql, /m55_r8_provider_referral_readiness_met_v1/);
    assert.match(sql, /m55_r8_provider_referral_readiness_locked_v1\(\s*p_creator_economic_identity_id/);
    assert.match(sql, /p_downgrade_active is distinct from false/);
    assert.doesNotMatch(sql, /readiness_locked_v1[\s\S]*language plpgsql[\s\S]*immutable/);
    assert.match(sql, /m55_r5_creator_referral_clearance_v1/);
    assert.match(sql, /interval '24 hours'/);
    assert.match(sql, /provider_capability_downgrade_active/);
    assert.match(sql, /m55_r7_creator_referral_issue_or_get_v1/);
    assert.match(sql, /m55_r7_creator_referral_rotate_v1/);
    assert.match(sql, /grant execute on function public\.m55_r7_creator_referral_issue_or_get_v1.*service_role/);
  });
});
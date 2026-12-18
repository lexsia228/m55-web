import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const ROOT = process.cwd();
const MIGRATION_SQL = join(
  ROOT,
  'supabase/migrations/20261218193000_m55_r8_settlement_execution_schema_v1.sql',
);

describe('R8 settlement execution schema migration — static contract', () => {
  it('declares payout tables, liquidity coverage, calendar, and lock RPC for service_role only', () => {
    const sql = readFileSync(MIGRATION_SQL, 'utf8');
    assert.match(sql, /m55_r8_payout_batches_v1/);
    assert.match(sql, /m55_r8_payout_instructions_v1/);
    assert.match(sql, /m55_r8_payout_batch_lines_v1/);
    assert.match(sql, /m55_r8_platform_liquidity_funding_sources_v1/);
    assert.match(sql, /m55_r8_platform_liquidity_coverage_v1/);
    assert.match(sql, /m55_r8_platform_liquidity_reservations_v1/);
    assert.match(sql, /m55_r8_japanese_bank_calendar_days_v1/);
    assert.match(sql, /m55_r8_lock_payout_batch_v1/);
    assert.match(sql, /m55_r6_commission_ledger_events/);
    assert.match(sql, /revoke all on public\.m55_r8_payout_batches_v1 from public, anon, authenticated/);
    assert.match(
      sql,
      /grant execute on function public\.m55_r8_lock_payout_batch_v1\(\s*uuid, timestamptz, text, text, bigint, uuid, timestamptz, timestamptz\s*\) to service_role/,
    );
    assert.match(sql, /security definer/);
    assert.match(sql, /set search_path = ''/);
    assert.doesNotMatch(sql, /m55_r8_test_seed_r6_/);
    assert.doesNotMatch(sql, /drop schema if exists public cascade/);
    assert.doesNotMatch(
      sql,
      /alter table public\.m55_r8_platform_liquidity_coverage_v1\s*\nrevoke all on public\.m55_r8_platform_liquidity_reservations_v1/,
    );
    assert.match(
      sql,
      /create table if not exists public\.m55_r8_platform_liquidity_coverage_v1 \([\s\S]*proof_kind text not null check \(proof_kind in \('BANK_BALANCE_SNAPSHOT', 'STRIPE_BALANCE_SNAPSHOT'\)\)/,
    );
  });

  it('pins migration version identity for batch-B canonical artifact', () => {
    assert.match(
      MIGRATION_SQL,
      /20261218193000_m55_r8_settlement_execution_schema_v1\.sql$/,
    );
  });
});

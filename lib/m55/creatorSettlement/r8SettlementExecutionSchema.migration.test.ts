import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const ROOT = process.cwd();
const MIGRATION_REL = 'supabase/migrations/20261218193000_m55_r8_settlement_execution_schema_v1.sql';
const MIGRATION_SQL = join(ROOT, MIGRATION_REL);

const HELPERS_H2_H8 = [
  'm55_r8_compute_standard_payout_fee_jpy_v1(bigint)',
  'm55_r8_compute_tail_payout_fee_jpy_v1(bigint)',
  'm55_r8_jst_ymd_v1(timestamptz)',
  'm55_r8_classify_jst_bank_day_v1(timestamptz)',
  'm55_r8_adjust_next_japanese_bank_business_day_v1(timestamptz)',
  'm55_r8_standard_payout_due_utc_v1(timestamptz)',
  'm55_r8_build_lock_result_json_v1(uuid)',
] as const;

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
    assert.match(
      sql,
      /revoke all on public\.m55_r8_payout_batches_v1 from public, anon, authenticated, service_role/,
    );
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

  it('pins migration version identity and PATCH-3 production-shaped ACL contract', () => {
    assert.match(MIGRATION_SQL, /20261218193000_m55_r8_settlement_execution_schema_v1\.sql$/);
    const sql = readFileSync(MIGRATION_SQL, 'utf8');
    assert.match(
      sql,
      /grant execute on function public\.m55_r8_compute_funding_economic_canon_key_v1\(\s*text, text, text, text\s*\) to service_role/,
    );
    assert.match(sql, /PATCH-3: Production-shaped ACL/);
    assert.match(
      sql,
      /revoke all on function public\.m55_r8_compute_funding_economic_canon_key_v1\(\s*text, text, text, text\s*\) from public, anon, authenticated, service_role/,
    );
    assert.match(
      sql,
      /revoke all on function public\.m55_r8_lock_payout_batch_v1\(\s*uuid, timestamptz, text, text, bigint, uuid, timestamptz, timestamptz\s*\) from public, anon, authenticated, service_role/,
    );
    for (const sig of HELPERS_H2_H8) {
      const escaped = sig.replace(/[()]/g, '\\$&').replace(/,/g, ',\\s*');
      assert.match(
        sql,
        new RegExp(
          `revoke all on function public\\.${escaped}\\s*from public, anon, authenticated, service_role`,
        ),
      );
      assert.doesNotMatch(sql, new RegExp(`grant execute on function public\\.${sig.split('(')[0]}`, 'i'));
    }
    const bytes = readFileSync(MIGRATION_SQL);
    const sha = createHash('sha256').update(bytes).digest('hex');
    assert.equal(sha, '47dfa7d39a8e02a3d31b9e6b2970465b82593560546ad37c8ac6d3f7b002e2c3');
    assert.notEqual(sha, '1067d49e7f295e0665d4a5482e73a78c0e92e37b527c2aad8cd318aaf7df18c9');
  });
});
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isR8CreatorCommercialContractRuntimeV1,
  resolveComplianceReadModeV1,
  resolveCreatorReferralClearanceModeV1,
  resolveReferralOperatingModelModeV1,
  resolveSettlementBundleReadModeV1,
} from './r8CreatorCommercialContractRuntime.ts';

function env(partial: Record<string, string | undefined>): NodeJS.ProcessEnv {
  return { ...partial } as NodeJS.ProcessEnv;
}

describe('isR8CreatorCommercialContractRuntimeV1 — activation authority', () => {
  it('pre-activation Production stays R7 (not R8 contract)', () => {
    const e = env({ VERCEL_ENV: 'production', NODE_ENV: 'production' });
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), false);
    assert.equal(resolveCreatorReferralClearanceModeV1(e), 'R7_TABLE');
    assert.equal(resolveReferralOperatingModelModeV1(e), 'PRESERVE_R7');
    assert.equal(resolveComplianceReadModeV1(e), 'R7_TABLE');
    assert.equal(resolveSettlementBundleReadModeV1(e), 'EMPTY_PRE_ACTIVATION');
  });

  it('Vercel Preview stays R7 (shared Production DB)', () => {
    const e = env({
      VERCEL_ENV: 'preview',
      NODE_ENV: 'production',
      M55_R8_ISOLATED_DATABASE_URL: 'postgresql://127.0.0.1:54322/postgres',
    });
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), false);
    assert.equal(resolveSettlementBundleReadModeV1(e), 'EMPTY_PRE_ACTIVATION');
  });

  it('isolated TEST stack enables strict R8 contract', () => {
    const e = env({
      NODE_ENV: 'development',
      M55_R8_ISOLATED_DATABASE_URL: 'postgresql://127.0.0.1:54322/postgres',
    });
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), true);
    assert.equal(resolveCreatorReferralClearanceModeV1(e), 'R8_RPC');
    assert.equal(resolveReferralOperatingModelModeV1(e), 'STRICT_R8');
    assert.equal(resolveComplianceReadModeV1(e), 'R8_RPC');
    assert.equal(resolveSettlementBundleReadModeV1(e), 'STRICT_R8_DB');
  });

  it('isolated stack project id alone authorizes R8 contract', () => {
    const e = env({
      NODE_ENV: 'development',
      M55_R8_ISOLATED_SUPABASE_STACK_PROJECT_ID: 'm55_r8_isolated_stack_20261105',
    });
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), true);
  });

  it('ordinary local without isolated markers stays pre-activation R7', () => {
    const e = env({ NODE_ENV: 'development' });
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), false);
    assert.equal(resolveReferralOperatingModelModeV1(e), 'PRESERVE_R7');
  });

  it('never treats schema absence markers or cache hints as activation (authority is env-only)', () => {
    const e = env({
      VERCEL_ENV: 'production',
      // Noise that must not flip activation if someone stuffed it into env by mistake for DB errors.
      PGRST202: '1',
      SCHEMA_CACHE: 'stale',
    });
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), false);
  });
});

describe('activation boundary behavioral matrix', () => {
  it('activated R8 ready path uses strict modes (ready vs not-ready decided by gate, not schema errors)', () => {
    const e = env({
      NODE_ENV: 'development',
      M55_R8_ISOLATED_DATABASE_URL: 'postgresql://127.0.0.1:54322/postgres',
    });
    assert.equal(resolveReferralOperatingModelModeV1(e), 'STRICT_R8');
    assert.equal(resolveSettlementBundleReadModeV1(e), 'STRICT_R8_DB');
  });

  it('missing schema after activation remains STRICT (fail-closed mode, not R7 fallback)', () => {
    // Activation is isolated env presence — once active, modes stay R8 even if DB later fails.
    const e = env({
      NODE_ENV: 'development',
      M55_R8_ISOLATED_DATABASE_URL: 'postgresql://127.0.0.1:54322/postgres',
    });
    assert.equal(resolveCreatorReferralClearanceModeV1(e), 'R8_RPC');
    assert.equal(resolveComplianceReadModeV1(e), 'R8_RPC');
    assert.notEqual(resolveCreatorReferralClearanceModeV1(e), 'R7_TABLE');
  });

  it('partial migration / permission / timeout must not switch to PRESERVE_R7 via error inference', () => {
    const e = env({
      NODE_ENV: 'development',
      M55_R8_ISOLATED_SUPABASE_STACK_PROJECT_ID: 'm55_r8_isolated_stack_20261105',
    });
    // Modes are independent of any DB error object — there is no error→mode API.
    assert.equal(resolveReferralOperatingModelModeV1(e), 'STRICT_R8');
    assert.equal(resolveSettlementBundleReadModeV1(e), 'STRICT_R8_DB');
  });

  it('settlement read failure on activated runtime is STRICT_R8_DB (caller must fail-closed, not empty)', () => {
    const activated = env({
      NODE_ENV: 'development',
      M55_R8_ISOLATED_DATABASE_URL: 'postgresql://127.0.0.1:54322/postgres',
    });
    assert.equal(resolveSettlementBundleReadModeV1(activated), 'STRICT_R8_DB');
    const pre = env({ VERCEL_ENV: 'production' });
    assert.equal(resolveSettlementBundleReadModeV1(pre), 'EMPTY_PRE_ACTIVATION');
  });

  it('stale schema cache / permission / timeout cannot flip modes without env change', () => {
    const activated = env({
      NODE_ENV: 'development',
      M55_R8_ISOLATED_DATABASE_URL: 'postgresql://127.0.0.1:54322/postgres',
    });
    const afterImaginedDbErrors = { ...activated, LAST_DB_ERROR: 'PGRST202 schema cache' };
    assert.equal(resolveSettlementBundleReadModeV1(afterImaginedDbErrors), 'STRICT_R8_DB');
    assert.equal(resolveCreatorReferralClearanceModeV1(afterImaginedDbErrors), 'R8_RPC');
    assert.equal(resolveReferralOperatingModelModeV1(afterImaginedDbErrors), 'STRICT_R8');
  });
});

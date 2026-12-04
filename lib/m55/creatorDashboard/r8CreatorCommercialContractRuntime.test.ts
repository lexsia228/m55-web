import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isR8CreatorCommercialContractRuntimeV1,
  resolveComplianceReadModeV1,
  resolveCreatorReferralClearanceModeV1,
  resolveR8CreatorCommercialContractAuthorityV1,
  resolveReferralOperatingModelModeV1,
  resolveSettlementBundleReadModeV1,
  resolveSettlementPersistedListGateV1,
  settlementListOutcomeOnDbFailureV1,
} from './r8CreatorCommercialContractRuntime.ts';
import {
  listIsolatedSupabaseMutationTargetChecklistV1,
  M55_R8_ISOLATED_SUPABASE_STACK_DOCKER_NETWORK_ENV_V1,
  M55_R8_ISOLATED_SUPABASE_STACK_PROJECT_ID_ENV_V1,
} from '../creatorProvider/r8IsolatedSupabaseAlignment.ts';
import { SettlementPersistedReadError } from '../creatorSettlement/settlementReadErrors.ts';

function env(partial: Record<string, string | undefined>): NodeJS.ProcessEnv {
  return { ...partial } as NodeJS.ProcessEnv;
}

function fakeServiceRoleJwtWithoutRef(role = 'service_role'): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ role })).toString('base64url');
  return `${header}.${payload}.testsignature`;
}

function fakeServiceRoleJwt(projectRef: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ ref: projectRef, role: 'service_role' })).toString(
    'base64url',
  );
  return `${header}.${payload}.testsignature`;
}

const LOCAL_STACK_ID = 'm55_r8_isolated_stack_20261105';
const LOCAL_STACK_DOCKER_NETWORK = 'm55_r8_isolated_net_20261105';

/** Legitimate isolated local-stack structural fixture (same shape as mutation structural gate). */
function legitimateLocalStackEnv(): NodeJS.ProcessEnv {
  return env({
    VERCEL_ENV: 'development',
    NODE_ENV: 'development',
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
    SUPABASE_SERVICE_ROLE_KEY: fakeServiceRoleJwtWithoutRef('service_role'),
    M55_R8_ISOLATED_DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
    [M55_R8_ISOLATED_SUPABASE_STACK_PROJECT_ID_ENV_V1]: LOCAL_STACK_ID,
    [M55_R8_ISOLATED_SUPABASE_STACK_DOCKER_NETWORK_ENV_V1]: LOCAL_STACK_DOCKER_NETWORK,
  });
}

function legitimateHostedIsolatedEnv(ref = 'abcdefghijklmnop'): NodeJS.ProcessEnv {
  return env({
    VERCEL_ENV: 'development',
    NODE_ENV: 'development',
    NEXT_PUBLIC_SUPABASE_URL: `https://${ref}.supabase.co`,
    SUPABASE_SERVICE_ROLE_KEY: fakeServiceRoleJwt(ref),
    M55_R8_ISOLATED_DATABASE_URL: `postgresql://postgres:x@db.${ref}.supabase.co:5432/postgres`,
    M55_R8_ISOLATED_SUPABASE_PROJECT_REF: ref,
  });
}

describe('resolveR8CreatorCommercialContractAuthorityV1 — structural authority', () => {
  it('pre-activation Production stays PRE_ACTIVATION_R7 (not env-presence R8)', () => {
    const e = env({
      VERCEL_ENV: 'production',
      NODE_ENV: 'production',
      M55_R8_ISOLATED_DATABASE_URL: 'postgresql://127.0.0.1:54322/postgres',
      [M55_R8_ISOLATED_SUPABASE_STACK_PROJECT_ID_ENV_V1]: LOCAL_STACK_ID,
    });
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'PRE_ACTIVATION_R7');
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), false);
    assert.equal(resolveCreatorReferralClearanceModeV1(e), 'R7_TABLE');
    assert.equal(resolveReferralOperatingModelModeV1(e), 'PRESERVE_R7');
    assert.equal(resolveComplianceReadModeV1(e), 'R7_TABLE');
    assert.equal(resolveSettlementBundleReadModeV1(e), 'EMPTY_PRE_ACTIVATION');
  });

  it('Vercel Preview stays PRE_ACTIVATION_R7 even with isolated markers', () => {
    const e = {
      ...legitimateLocalStackEnv(),
      VERCEL_ENV: 'preview',
      NODE_ENV: 'production',
    } as NodeJS.ProcessEnv;
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'PRE_ACTIVATION_R7');
    assert.equal(resolveSettlementBundleReadModeV1(e), 'EMPTY_PRE_ACTIVATION');
  });

  it('ordinary local without isolated markers stays PRE_ACTIVATION_R7 (R7 continues)', () => {
    const e = env({
      NODE_ENV: 'development',
      NEXT_PUBLIC_SUPABASE_URL: 'https://abcdefghijklmnop.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: fakeServiceRoleJwt('abcdefghijklmnop'),
    });
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'PRE_ACTIVATION_R7');
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), false);
    assert.equal(resolveReferralOperatingModelModeV1(e), 'PRESERVE_R7');
  });

  it('legitimate isolated local stack is ISOLATED_R8_STRUCTURAL and matches mutation structural checklist', () => {
    const e = legitimateLocalStackEnv();
    assert.deepEqual(listIsolatedSupabaseMutationTargetChecklistV1(e), []);
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'ISOLATED_R8_STRUCTURAL');
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), true);
    assert.equal(resolveCreatorReferralClearanceModeV1(e), 'R8_RPC');
    assert.equal(resolveReferralOperatingModelModeV1(e), 'STRICT_R8');
    assert.equal(resolveComplianceReadModeV1(e), 'R8_RPC');
    assert.equal(resolveSettlementBundleReadModeV1(e), 'STRICT_R8_DB');
  });

  it('legitimate hosted isolated structural alignment is ISOLATED_R8_STRUCTURAL', () => {
    const e = legitimateHostedIsolatedEnv();
    assert.deepEqual(listIsolatedSupabaseMutationTargetChecklistV1(e), []);
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'ISOLATED_R8_STRUCTURAL');
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), true);
  });

  it('DATABASE_URL presence alone is FAIL_CLOSED_INCONSISTENT (not R8 authorized, not R7 fallback)', () => {
    const e = env({
      NODE_ENV: 'development',
      M55_R8_ISOLATED_DATABASE_URL: 'postgresql://127.0.0.1:54322/postgres',
    });
    assert.notEqual(listIsolatedSupabaseMutationTargetChecklistV1(e).length, 0);
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'FAIL_CLOSED_INCONSISTENT');
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), true);
    assert.equal(resolveReferralOperatingModelModeV1(e), 'STRICT_R8');
    assert.equal(resolveSettlementBundleReadModeV1(e), 'STRICT_R8_DB');
    assert.notEqual(resolveReferralOperatingModelModeV1(e), 'PRESERVE_R7');
  });

  it('stack project id alone is FAIL_CLOSED_INCONSISTENT', () => {
    const e = env({
      NODE_ENV: 'development',
      [M55_R8_ISOLATED_SUPABASE_STACK_PROJECT_ID_ENV_V1]: LOCAL_STACK_ID,
    });
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'FAIL_CLOSED_INCONSISTENT');
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), true);
  });

  it('partial local stack (missing docker network) is FAIL_CLOSED_INCONSISTENT', () => {
    const e = { ...legitimateLocalStackEnv() } as NodeJS.ProcessEnv;
    delete e[M55_R8_ISOLATED_SUPABASE_STACK_DOCKER_NETWORK_ENV_V1];
    assert.ok(listIsolatedSupabaseMutationTargetChecklistV1(e).length > 0);
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'FAIL_CLOSED_INCONSISTENT');
    assert.equal(resolveSettlementBundleReadModeV1(e), 'STRICT_R8_DB');
  });

  it('mismatched local API vs Postgres ports is FAIL_CLOSED_INCONSISTENT', () => {
    const e = env({
      NODE_ENV: 'development',
      NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
      SUPABASE_SERVICE_ROLE_KEY: fakeServiceRoleJwtWithoutRef(),
      // Wrong Postgres port — not supabase_local_stack
      M55_R8_ISOLATED_DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:5432/postgres',
      [M55_R8_ISOLATED_SUPABASE_STACK_PROJECT_ID_ENV_V1]: LOCAL_STACK_ID,
      [M55_R8_ISOLATED_SUPABASE_STACK_DOCKER_NETWORK_ENV_V1]: LOCAL_STACK_DOCKER_NETWORK,
    });
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'FAIL_CLOSED_INCONSISTENT');
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), true);
  });

  it('never treats schema-cache / DB error markers as activation authority', () => {
    const e = env({
      VERCEL_ENV: 'production',
      PGRST202: '1',
      SCHEMA_CACHE: 'stale',
      LAST_DB_ERROR: 'permission denied',
    });
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'PRE_ACTIVATION_R7');
  });
});

describe('activation boundary behavioral matrix — modes + DB failure', () => {
  it('activated isolated R8 ready path uses strict modes', () => {
    const e = legitimateLocalStackEnv();
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'ISOLATED_R8_STRUCTURAL');
    assert.equal(resolveReferralOperatingModelModeV1(e), 'STRICT_R8');
    assert.equal(resolveSettlementBundleReadModeV1(e), 'STRICT_R8_DB');
    assert.deepEqual(resolveSettlementPersistedListGateV1(e), { action: 'QUERY_DB_FAIL_CLOSED' });
  });

  it('missing schema after activation remains STRICT (fail-closed mode, not R7 fallback)', () => {
    const e = legitimateLocalStackEnv();
    assert.equal(resolveCreatorReferralClearanceModeV1(e), 'R8_RPC');
    assert.equal(resolveComplianceReadModeV1(e), 'R8_RPC');
    assert.notEqual(resolveCreatorReferralClearanceModeV1(e), 'R7_TABLE');
  });

  it('partial migration / permission / timeout markers cannot flip FAIL_CLOSED to PRESERVE_R7', () => {
    const e = env({
      NODE_ENV: 'development',
      M55_R8_ISOLATED_DATABASE_URL: 'postgresql://127.0.0.1:54322/postgres',
      LAST_DB_ERROR: 'timeout',
      PGRST301: 'permission denied',
    });
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'FAIL_CLOSED_INCONSISTENT');
    assert.equal(resolveReferralOperatingModelModeV1(e), 'STRICT_R8');
    assert.equal(resolveSettlementBundleReadModeV1(e), 'STRICT_R8_DB');
  });

  it('settlement DB failure: pre-activation returns empty; isolated and inconsistent throw', () => {
    const pre = env({ VERCEL_ENV: 'production' });
    const isolated = legitimateLocalStackEnv();
    const inconsistent = env({
      NODE_ENV: 'development',
      M55_R8_ISOLATED_DATABASE_URL: 'postgresql://127.0.0.1:54322/postgres',
    });
    const failure = new SettlementPersistedReadError();

    assert.deepEqual(resolveSettlementPersistedListGateV1(pre), { action: 'RETURN_EMPTY_NO_DB' });
    assert.deepEqual(settlementListOutcomeOnDbFailureV1(pre, failure), []);

    for (const activated of [isolated, inconsistent]) {
      assert.deepEqual(resolveSettlementPersistedListGateV1(activated), {
        action: 'QUERY_DB_FAIL_CLOSED',
      });
      assert.equal(resolveSettlementBundleReadModeV1(activated), 'STRICT_R8_DB');
      assert.throws(
        () => settlementListOutcomeOnDbFailureV1(activated, failure),
        (err: unknown) => err instanceof SettlementPersistedReadError,
      );
    }
  });

  it('stale schema cache noise cannot flip modes without structural authority change', () => {
    const activated = legitimateLocalStackEnv();
    const afterImaginedDbErrors = {
      ...activated,
      LAST_DB_ERROR: 'PGRST202 schema cache',
    };
    assert.equal(
      resolveR8CreatorCommercialContractAuthorityV1(afterImaginedDbErrors),
      'ISOLATED_R8_STRUCTURAL',
    );
    assert.equal(resolveSettlementBundleReadModeV1(afterImaginedDbErrors), 'STRICT_R8_DB');
    assert.equal(resolveCreatorReferralClearanceModeV1(afterImaginedDbErrors), 'R8_RPC');
    assert.equal(resolveReferralOperatingModelModeV1(afterImaginedDbErrors), 'STRICT_R8');
  });

  it('structural ISOLATED_R8 does not imply empty mutation checklist was rewritten (reuse intact)', () => {
    const e = legitimateLocalStackEnv();
    const before = listIsolatedSupabaseMutationTargetChecklistV1(e);
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'ISOLATED_R8_STRUCTURAL');
    assert.deepEqual(listIsolatedSupabaseMutationTargetChecklistV1(e), before);
    assert.deepEqual(before, []);
  });
});

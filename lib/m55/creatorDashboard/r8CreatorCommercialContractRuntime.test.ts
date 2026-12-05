import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isR8CreatorCommercialContractRuntimeV1,
  resolveComplianceReadModeV1,
  resolveCreatorReferralClearanceModeV1,
  evaluateR8ProviderCommercialOpsGateV1,
  resolveR8CreatorCommercialContractAuthorityV1,
  resolveReferralOperatingModelModeV1,
  resolveSettlementBundleReadModeV1,
  resolveSettlementPersistedListGateV1,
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

function inconsistentEnv(): NodeJS.ProcessEnv {
  return env({
    NODE_ENV: 'development',
    M55_R8_ISOLATED_DATABASE_URL: 'postgresql://127.0.0.1:54322/postgres',
  });
}

/** Mirrors clearance call-site switch in creatorContext.ts */
async function clearanceCallerV1(
  processEnv: NodeJS.ProcessEnv,
  db: { rpc: () => Promise<boolean>; table: () => Promise<boolean> },
): Promise<boolean> {
  const authority = resolveR8CreatorCommercialContractAuthorityV1(processEnv);
  if (authority === 'FAIL_CLOSED_INCONSISTENT') {
    throw new Error('PORTAL_UNAVAILABLE');
  }
  return db.rpc();
}

/** Mirrors creatorContext OM branch after clearance eligibility */
async function omGateCallerV1(
  processEnv: NodeJS.ProcessEnv,
  db: { om: () => Promise<boolean> },
): Promise<boolean | 'PRESERVE_R7'> {
  const authority = resolveR8CreatorCommercialContractAuthorityV1(processEnv);
  if (authority === 'FAIL_CLOSED_INCONSISTENT') {
    throw new Error('PORTAL_UNAVAILABLE');
  }
  if (authority === 'ISOLATED_R8_STRUCTURAL') {
    return db.om();
  }
  return 'PRESERVE_R7';
}

/** Mirrors loadOwnedComplianceCasesPageV1 authority branch */
async function complianceCallerV1(
  processEnv: NodeJS.ProcessEnv,
  db: { rpc: () => Promise<string>; table: () => Promise<string> },
): Promise<string> {
  const authority = resolveR8CreatorCommercialContractAuthorityV1(processEnv);
  if (authority === 'FAIL_CLOSED_INCONSISTENT') {
    throw new Error('COMPLIANCE_READ_FAILED');
  }
  return db.rpc();
}

/** Mirrors listPersistedSettlementBundlesForCreatorV1 authority branch */
async function settlementCallerV1(
  processEnv: NodeJS.ProcessEnv,
  db: { query: () => Promise<unknown[]> },
): Promise<unknown[]> {
  const authority = resolveR8CreatorCommercialContractAuthorityV1(processEnv);
  if (authority === 'PRE_ACTIVATION_R7') {
    return [];
  }
  if (authority === 'FAIL_CLOSED_INCONSISTENT') {
    throw new SettlementPersistedReadError();
  }
  return db.query();
}

describe('resolveR8CreatorCommercialContractAuthorityV1 — structural authority', () => {
  it('pre-activation Production stays PRE_ACTIVATION_R7', () => {
    const e = env({
      VERCEL_ENV: 'production',
      NODE_ENV: 'production',
      M55_R8_ISOLATED_DATABASE_URL: 'postgresql://127.0.0.1:54322/postgres',
      [M55_R8_ISOLATED_SUPABASE_STACK_PROJECT_ID_ENV_V1]: LOCAL_STACK_ID,
    });
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'PRE_ACTIVATION_R7');
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), false);
    assert.equal(resolveCreatorReferralClearanceModeV1(e), 'R8_RPC');
    assert.equal(resolveReferralOperatingModelModeV1(e), 'PRESERVE_R7');
    assert.equal(resolveComplianceReadModeV1(e), 'R8_RPC');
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

  it('ordinary local without isolated markers stays PRE_ACTIVATION_R7', () => {
    const e = env({
      NODE_ENV: 'development',
      NEXT_PUBLIC_SUPABASE_URL: 'https://abcdefghijklmnop.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: fakeServiceRoleJwt('abcdefghijklmnop'),
    });
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'PRE_ACTIVATION_R7');
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), false);
  });

  it('legitimate isolated local stack is ISOLATED_R8_STRUCTURAL only', () => {
    const e = legitimateLocalStackEnv();
    assert.deepEqual(listIsolatedSupabaseMutationTargetChecklistV1(e), []);
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'ISOLATED_R8_STRUCTURAL');
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), true);
    assert.equal(resolveCreatorReferralClearanceModeV1(e), 'R8_RPC');
    assert.equal(resolveReferralOperatingModelModeV1(e), 'STRICT_R8');
    assert.equal(resolveComplianceReadModeV1(e), 'R8_RPC');
    assert.equal(resolveSettlementBundleReadModeV1(e), 'STRICT_R8_DB');
  });

  it('legitimate hosted isolated is ISOLATED_R8_STRUCTURAL', () => {
    const e = legitimateHostedIsolatedEnv();
    assert.deepEqual(listIsolatedSupabaseMutationTargetChecklistV1(e), []);
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'ISOLATED_R8_STRUCTURAL');
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), true);
  });

  it('DATABASE_URL alone is FAIL_CLOSED_INCONSISTENT — not boolean-collapsed into R8 runtime', () => {
    const e = inconsistentEnv();
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'FAIL_CLOSED_INCONSISTENT');
    assert.equal(isR8CreatorCommercialContractRuntimeV1(e), false);
    assert.equal(resolveCreatorReferralClearanceModeV1(e), 'REJECT_INCONSISTENT');
    assert.equal(resolveReferralOperatingModelModeV1(e), 'REJECT_INCONSISTENT');
    assert.equal(resolveComplianceReadModeV1(e), 'REJECT_INCONSISTENT');
    assert.equal(resolveSettlementBundleReadModeV1(e), 'REJECT_INCONSISTENT');
    assert.deepEqual(resolveSettlementPersistedListGateV1(e), { action: 'REJECT_BEFORE_DB' });
  });

  it('never treats schema-cache markers as activation authority', () => {
    const e = env({
      VERCEL_ENV: 'production',
      PGRST202: '1',
      SCHEMA_CACHE: 'stale',
    });
    assert.equal(resolveR8CreatorCommercialContractAuthorityV1(e), 'PRE_ACTIVATION_R7');
  });
});

describe('caller behavior — zero DB on FAIL_CLOSED_INCONSISTENT', () => {
  it('clearance rejects before rpc/table DB callbacks', async () => {
    let dbCalls = 0;
    const db = {
      rpc: async () => {
        dbCalls += 1;
        return true;
      },
      table: async () => {
        dbCalls += 1;
        return true;
      },
    };
    await assert.rejects(() => clearanceCallerV1(inconsistentEnv(), db), /PORTAL_UNAVAILABLE/);
    assert.equal(dbCalls, 0);

    assert.equal(await clearanceCallerV1(env({ VERCEL_ENV: 'production' }), db), true);
    assert.equal(dbCalls, 1);
    assert.equal(await clearanceCallerV1(legitimateLocalStackEnv(), db), true);
    assert.equal(dbCalls, 2);
    let tableCalls = 0;
    await clearanceCallerV1(env({ VERCEL_ENV: 'production' }), {
      rpc: async () => {
        dbCalls += 1;
        return true;
      },
      table: async () => {
        tableCalls += 1;
        return true;
      },
    });
    assert.equal(tableCalls, 0);
  });

  it('OM gate rejects before provider DB callback', async () => {
    let dbCalls = 0;
    const db = {
      om: async () => {
        dbCalls += 1;
        return true;
      },
    };
    await assert.rejects(() => omGateCallerV1(inconsistentEnv(), db), /PORTAL_UNAVAILABLE/);
    assert.equal(dbCalls, 0);
    assert.equal(await omGateCallerV1(env({ VERCEL_ENV: 'production' }), db), 'PRESERVE_R7');
    assert.equal(dbCalls, 0);
    assert.equal(await omGateCallerV1(legitimateLocalStackEnv(), db), true);
    assert.equal(dbCalls, 1);
  });

  it('compliance rejects before rpc/table DB callbacks', async () => {
    let dbCalls = 0;
    const db = {
      rpc: async () => {
        dbCalls += 1;
        return 'rpc';
      },
      table: async () => {
        dbCalls += 1;
        return 'table';
      },
    };
    await assert.rejects(() => complianceCallerV1(inconsistentEnv(), db), /COMPLIANCE_READ_FAILED/);
    assert.equal(dbCalls, 0);
    assert.equal(await complianceCallerV1(env({ VERCEL_ENV: 'production' }), db), 'rpc');
    assert.equal(dbCalls, 1);
    assert.equal(await complianceCallerV1(legitimateLocalStackEnv(), db), 'rpc');
    assert.equal(dbCalls, 2);
    let tableCalls = 0;
    await complianceCallerV1(env({ VERCEL_ENV: 'preview', NODE_ENV: 'production' }), {
      rpc: async () => {
        dbCalls += 1;
        return 'rpc';
      },
      table: async () => {
        tableCalls += 1;
        return 'table';
      },
    });
    assert.equal(tableCalls, 0);
  });

  it('settlement rejects before query DB callback; pre-activation returns empty', async () => {
    let dbCalls = 0;
    const db = {
      query: async () => {
        dbCalls += 1;
        return [{ id: 1 }];
      },
    };
    await assert.rejects(
      () => settlementCallerV1(inconsistentEnv(), db),
      (err: unknown) => err instanceof SettlementPersistedReadError,
    );
    assert.equal(dbCalls, 0);
    assert.deepEqual(await settlementCallerV1(env({ VERCEL_ENV: 'production' }), db), []);
    assert.equal(dbCalls, 0);
    assert.deepEqual(await settlementCallerV1(legitimateLocalStackEnv(), db), [{ id: 1 }]);
    assert.equal(dbCalls, 1);
  });

  it('provider commercial ops gate: pre-activation inactive; isolated ok; inconsistent rejected', () => {
    const production = env({ VERCEL_ENV: 'production', NODE_ENV: 'production' });
    assert.deepEqual(evaluateR8ProviderCommercialOpsGateV1(production), {
      ok: false,
      error: 'PROVIDER_SURFACE_INACTIVE',
    });
    assert.deepEqual(evaluateR8ProviderCommercialOpsGateV1(legitimateLocalStackEnv()), { ok: true });
    assert.deepEqual(evaluateR8ProviderCommercialOpsGateV1(inconsistentEnv()), {
      ok: false,
      error: 'COMMERCIAL_AUTHORITY_INCONSISTENT',
    });
  });

  it('isolated settlement DB failure remains fail-closed throw (not empty)', async () => {
    const gate = resolveSettlementPersistedListGateV1(legitimateLocalStackEnv());
    assert.deepEqual(gate, { action: 'QUERY_DB_FAIL_CLOSED' });
    await assert.rejects(
      () =>
        settlementCallerV1(legitimateLocalStackEnv(), {
          query: async () => {
            throw new SettlementPersistedReadError();
          },
        }),
      (err: unknown) => err instanceof SettlementPersistedReadError,
    );
  });
});

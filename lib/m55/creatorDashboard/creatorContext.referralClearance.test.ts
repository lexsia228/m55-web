import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CLEARANCE_SQL = readFileSync(
  join(root, 'supabase/migrations/20261113153000_m55_r5_creator_referral_clearance_v1.sql'),
  'utf8',
);
const CTX_SRC = readFileSync(join(root, 'lib/m55/creatorDashboard/creatorContext.ts'), 'utf8');

const require = createRequire(import.meta.url);
const serverOnlyPath = require.resolve('server-only');
require.cache[serverOnlyPath] = {
  id: serverOnlyPath,
  filename: serverOnlyPath,
  loaded: true,
  exports: {},
} as NodeModule;

const { isCreatorReferralCapabilityPermittedV1, resolveCreatorContextFromSession } = await import(
  './creatorContext.ts'
);

const ECONOMIC_ID = '22222222-2222-4222-8222-222222222222';
const PREVIEW_ENV = {
  VERCEL_ENV: 'preview',
  NODE_ENV: 'production',
} as NodeJS.ProcessEnv;

describe('m55_r5_creator_referral_clearance_v1', () => {
  it('is SECURITY DEFINER with fixed search_path and boolean-only surface', () => {
    assert.match(CLEARANCE_SQL, /security definer/i);
    assert.match(CLEARANCE_SQL, /set search_path = ''/i);
    assert.match(CLEARANCE_SQL, /returns boolean/i);
    assert.doesNotMatch(CLEARANCE_SQL, /returns jsonb/i);
    assert.doesNotMatch(CLEARANCE_SQL, /returns setof/i);
  });

  it('preserves OPEN/HOLD blocking decision predicate', () => {
    assert.match(CLEARANCE_SQL, /status in \('OPEN', 'HOLD'\)/);
    assert.match(CLEARANCE_SQL, /decision is null/i);
    assert.match(CLEARANCE_SQL, /'KEEP_HOLD'/);
    assert.match(CLEARANCE_SQL, /'REQUEST_CORRECTION'/);
    assert.match(CLEARANCE_SQL, /'PAUSE_CREATOR'/);
    assert.match(CLEARANCE_SQL, /'TERMINATE_PARTNERSHIP'/);
    assert.match(CLEARANCE_SQL, /not exists/i);
  });

  it('grants EXECUTE only to service_role', () => {
    assert.match(
      CLEARANCE_SQL,
      /revoke all on function public\.m55_r5_creator_referral_clearance_v1\(uuid\)/i,
    );
    assert.match(
      CLEARANCE_SQL,
      /grant execute on function public\.m55_r5_creator_referral_clearance_v1\(uuid\) to service_role/i,
    );
    assert.doesNotMatch(CLEARANCE_SQL, /to authenticated/i);
    assert.doesNotMatch(CLEARANCE_SQL, /to anon/i);
    assert.doesNotMatch(CLEARANCE_SQL, /grant select on public\.m55_r5_compliance_cases/i);
  });

  it('does not relax table ACL on m55_r5_compliance_cases', () => {
    assert.doesNotMatch(CLEARANCE_SQL, /grant .* on public\.m55_r5_compliance_cases/i);
  });
});

describe('creatorContext referral clearance wiring', () => {
  it('uses clearance RPC for pre-activation and isolated; no compliance table access', () => {
    assert.match(CTX_SRC, /resolveR8CreatorCommercialContractAuthorityV1/);
    assert.match(CTX_SRC, /ISOLATED_R8_STRUCTURAL/);
    assert.match(CTX_SRC, /FAIL_CLOSED_INCONSISTENT/);
    assert.match(CTX_SRC, /\.rpc\('m55_r5_creator_referral_clearance_v1'/);
    assert.doesNotMatch(CTX_SRC, /\.from\('m55_r5_compliance_cases'\)/);
    assert.doesNotMatch(CTX_SRC, /isMissingSchemaObjectErrorV1/);
  });
});

describe('isCreatorReferralCapabilityPermittedV1 — caller behavior', () => {
  it('pre-activation: RPC only with authenticated creator economic identity', async () => {
    let rpcEconomicId: string | null = null;
    let tableCalls = 0;
    const fakeDb = {
      rpc: (name: string, args: { p_creator_economic_identity_id: string }) => {
        assert.equal(name, 'm55_r5_creator_referral_clearance_v1');
        rpcEconomicId = args.p_creator_economic_identity_id;
        return Promise.resolve({ data: true, error: null });
      },
      from: () => {
        tableCalls += 1;
        throw new Error('compliance table access forbidden');
      },
    };

    const permitted = await isCreatorReferralCapabilityPermittedV1(ECONOMIC_ID, 'ACTIVE', {
      env: PREVIEW_ENV,
      getSupabaseAdminFn: () => fakeDb,
    });
    assert.equal(permitted, true);
    assert.equal(rpcEconomicId, ECONOMIC_ID);
    assert.equal(tableCalls, 0);
  });

  it('RPC permission denied fail-closed — no table fallback', async () => {
    let tableCalls = 0;
    const fakeDb = {
      rpc: () =>
        Promise.resolve({
          data: null,
          error: { code: '42501', message: 'permission denied for function' },
        }),
      from: () => {
        tableCalls += 1;
        throw new Error('table fallback must not run');
      },
    };

    await assert.rejects(
      () =>
        isCreatorReferralCapabilityPermittedV1(ECONOMIC_ID, 'ACTIVE', {
          env: PREVIEW_ENV,
          getSupabaseAdminFn: () => fakeDb,
        }),
      /PORTAL_UNAVAILABLE/,
    );
    assert.equal(tableCalls, 0);
  });

  it('missing RPC fail-closed — no table fallback', async () => {
    let tableCalls = 0;
    const fakeDb = {
      rpc: () =>
        Promise.resolve({
          data: null,
          error: { code: 'PGRST202', message: 'Could not find the function' },
        }),
      from: () => {
        tableCalls += 1;
        throw new Error('table fallback must not run');
      },
    };

    await assert.rejects(
      () =>
        isCreatorReferralCapabilityPermittedV1(ECONOMIC_ID, 'ACTIVE', {
          env: PREVIEW_ENV,
          getSupabaseAdminFn: () => fakeDb,
        }),
      /PORTAL_UNAVAILABLE/,
    );
    assert.equal(tableCalls, 0);
  });
});

describe('resolveCreatorContextFromSession — clearance after profile ownership', () => {
  it('loads profile then RPC clearance with session economic identity', async () => {
    const calls: string[] = [];
    const fakeDb = {
      from: (table: string) => {
        calls.push(`from:${table}`);
        if (table !== 'm55_creator_profiles') {
          throw new Error(`unexpected table ${table}`);
        }
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () =>
                Promise.resolve({
                  data: {
                    id: '11111111-1111-4111-8111-111111111111',
                    economic_identity_id: ECONOMIC_ID,
                    status: 'ACTIVE',
                  },
                  error: null,
                }),
            }),
          }),
        };
      },
      rpc: (name: string, args: { p_creator_economic_identity_id: string }) => {
        calls.push(`rpc:${name}:${args.p_creator_economic_identity_id}`);
        return Promise.resolve({ data: true, error: null });
      },
    };

    const result = await resolveCreatorContextFromSession({
      env: PREVIEW_ENV,
      authFn: async () => ({ userId: 'user_preview_test' }),
      getSupabaseAdminFn: () => fakeDb,
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.creatorEconomicIdentityId, ECONOMIC_ID);
    assert.equal(result.referralIssuePermitted, true);
    assert.deepEqual(calls, [
      'from:m55_creator_profiles',
      `rpc:m55_r5_creator_referral_clearance_v1:${ECONOMIC_ID}`,
    ]);
  });
});
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';

const root = process.cwd();

function resolveRelativeImport(fromFile: string, importPath: string): string {
  let current = dirname(join(root, fromFile));
  for (const segment of importPath.split('/')) {
    if (segment === '..') current = dirname(current);
    else if (segment !== '.') current = join(current, segment);
  }
  return `${current}.ts`;
}

describe('creator dashboard surface contracts', () => {
  it('resolves deep creator API imports to repository lib root', () => {
    for (const routeFile of [
      'app/api/creator/dashboard/export/route.ts',
      'app/api/creator/compliance/cases/route.ts',
    ]) {
      const src = readFileSync(join(root, routeFile), 'utf8');
      const importPath = src.match(
        /from '((?:\.\.\/)+lib\/m55\/creatorDashboard\/creatorContext)'/,
      )?.[1];
      assert.ok(importPath, `missing creatorContext import in ${routeFile}`);
      const ups = (importPath.match(/\.\.\//g) ?? []).length;
      const dirDepth = routeFile.split('/').slice(0, -1).length;
      assert.equal(ups, dirDepth, `import depth mismatch in ${routeFile}`);
      const resolved = resolveRelativeImport(routeFile, importPath);
      assert.equal(existsSync(resolved), true, resolved);
    }
  });

  it('registers R7 routes in route access contract', () => {
    const contract = readFileSync(join(root, 'lib/m55/authRouting/routeAccessContract.ts'), 'utf8');
    assert.match(contract, /'\/creator\/dashboard'/);
    assert.match(contract, /'\/m55\/r'/);
    assert.match(contract, /'\/api\/creator\/dashboard'/);
    assert.match(contract, /'\/api\/creator\/referrals\/issue'/);
  });

  it('does not expose token digest fields in referral API modules', () => {
    const lifecycle = readFileSync(join(root, 'lib/m55/creatorDashboard/referralLifecycle.ts'), 'utf8');
    assert.equal(lifecycle.includes('token_digest'), true);
    const issueRoute = readFileSync(join(root, 'app/api/creator/referrals/issue/route.ts'), 'utf8');
    assert.equal(issueRoute.includes('digest'), false);
    assert.match(issueRoute, /resolveCreatorReferralShareOriginV1/);
  });

  it('routes referral capability by three-state commercial authority', () => {
    const ctxSrc = readFileSync(join(root, 'lib/m55/creatorDashboard/creatorContext.ts'), 'utf8');
    assert.match(ctxSrc, /m55_r5_creator_referral_clearance_v1/);
    assert.match(ctxSrc, /resolveR8CreatorCommercialContractAuthorityV1/);
    assert.match(ctxSrc, /ISOLATED_R8_STRUCTURAL/);
    assert.match(ctxSrc, /FAIL_CLOSED_INCONSISTENT/);
    assert.doesNotMatch(ctxSrc, /\.from\('m55_r5_compliance_cases'\)/);
    assert.doesNotMatch(ctxSrc, /SCHEMA_ABSENT/);
  });

  it('paginates commission activity and compliance history with cursor propagation', () => {
    const clientSrc = readFileSync(
      join(root, 'app/creator/dashboard/CreatorDashboardClient.tsx'),
      'utf8',
    );
    assert.match(clientSrc, /commissionNextCursor/);
    assert.match(clientSrc, /complianceNextCursor/);
    assert.match(clientSrc, /loadMoreCommissionActivity/);
    assert.match(clientSrc, /loadMoreComplianceCases/);
    assert.match(clientSrc, /cursor: commissionNextCursor/);
    assert.match(clientSrc, /cursor: complianceNextCursor/);
    assert.match(clientSrc, /fromMs: String\(dashboard\.range\.fromMs\)/);
    assert.match(clientSrc, /コミッション活動をさらに読み込む/);
    assert.match(clientSrc, /コンプライアンス記録をさらに読み込む/);
    assert.match(clientSrc, /commissionMoreError/);
    assert.match(clientSrc, /\.\.\.prev\.commissionActivity\.rows/);
    assert.match(clientSrc, /\.\.\.prev, \.\.\.\(payload\.cases/);
  });

  it('surfaces referral copy, rotate confirm, scoped errors, and export feedback', () => {
    const clientSrc = readFileSync(
      join(root, 'app/creator/dashboard/CreatorDashboardClient.tsx'),
      'utf8',
    );
    assert.match(clientSrc, /URLをコピー/);
    assert.match(clientSrc, /ROTATE_CONFIRM_MESSAGE/);
    assert.match(clientSrc, /loadError/);
    assert.match(clientSrc, /referralActionError/);
    assert.match(clientSrc, /exportError/);
    assert.match(clientSrc, /referralLoadStatus/);
    assert.match(clientSrc, /downloadExport/);
    assert.doesNotMatch(clientSrc, /if \(error\) \{\s*return/);
    assert.doesNotMatch(clientSrc, /引き続き有効/);
    assert.match(clientSrc, /REFERRAL_ROTATE_UNCERTAIN_MESSAGE/);
    assert.match(clientSrc, /REFERRAL_ISSUE_UNCERTAIN_MESSAGE/);
    assert.match(clientSrc, /loadReferralCurrentIndependent/);
    assert.match(clientSrc, /tryInputToUtcZ/);
    assert.match(
      clientSrc,
      /setExportBusy\(true\);[\s\S]*try \{[\s\S]*tryInputToUtcZ\(exportFrom\)/,
    );
  });

  it('distinguishes compliance fetch failure from empty history (ID-07)', () => {
    const clientSrc = readFileSync(
      join(root, 'app/creator/dashboard/CreatorDashboardClient.tsx'),
      'utf8',
    );
    assert.match(clientSrc, /loadComplianceCasesIndependent/);
    assert.match(clientSrc, /complianceLoadStatus/);
    assert.match(clientSrc, /COMPLIANCE_LOAD_ERROR_MESSAGE/);
    assert.match(clientSrc, /if \(!complianceRes\.ok\)/);
    assert.match(clientSrc, /setComplianceLoadStatus\('loaded'\)/);
    assert.match(clientSrc, /setComplianceLoadStatus\('failed'\)/);
    assert.match(clientSrc, /complianceLoadStatus === 'loading'/);
    assert.match(clientSrc, /complianceLoadStatus === 'failed'/);
    assert.match(clientSrc, /complianceLoadStatus === 'failed'/);
    assert.match(
      clientSrc,
      /complianceLoadStatus === 'failed'[\s\S]*complianceCases\.length === 0[\s\S]*この期間の記録は0件です/,
    );
    assert.match(clientSrc, /コンプライアンス記録を再読み込み/);
    assert.doesNotMatch(
      clientSrc,
      /if \(complianceRes\.ok\)[\s\S]*else \{[\s\S]*setComplianceCases\(\[\]\)/,
    );
  });

  it('exports reconciliation CSV with Japanese column headers', () => {
    const exportRoute = readFileSync(
      join(root, 'app/api/creator/dashboard/export/route.ts'),
      'utf8',
    );
    assert.match(exportRoute, /参照ID/);
    assert.match(exportRoute, /活動額（円）/);
    assert.match(exportRoute, /EXPORT_HEADERS_JA/);
  });

  it('loads owned compliance history via security-definer RPC for pre-activation and isolated', () => {
    const readModel = readFileSync(join(root, 'lib/m55/creatorDashboard/dashboardReadModel.ts'), 'utf8');
    assert.match(readModel, /m55_r7_list_owned_compliance_cases_v1/);
    assert.match(readModel, /parseOwnedComplianceCasesRpcPageV1/);
    assert.match(readModel, /resolveR8CreatorCommercialContractAuthorityV1/);
    assert.match(readModel, /FAIL_CLOSED_INCONSISTENT/);
    assert.doesNotMatch(readModel, /\.from\('m55_r5_compliance_cases'\)/);
    const sql = readFileSync(
      join(root,
        'supabase/migrations/20261119170000_m55_r7_creator_compliance_cases_owned_read_fix_v1.sql'),
      'utf8',
    );
    assert.match(sql, /grant execute on function public\.m55_r7_list_owned_compliance_cases_v1/);
    assert.doesNotMatch(sql, /grant .* on public\.m55_r5_compliance_cases/i);
  });

  it('separates private cache headers from JSON charset headers', () => {
    const security = readFileSync(join(root, 'lib/m55/creatorDistribution/security.ts'), 'utf8');
    assert.match(security, /PRIVATE_RESPONSE_HEADERS/);
    assert.match(security, /PRIVATE_JSON_RESPONSE_HEADERS/);
    assert.doesNotMatch(
      security,
      /PRIVATE_RESPONSE_HEADERS\s*=\s*\{[^}]*Content-Type[^}]*application\/json/s,
    );
    const exportRoute = readFileSync(join(root, 'app/api/creator/dashboard/export/route.ts'), 'utf8');
    assert.match(exportRoute, /text\/csv; charset=utf-8/);
    const statementRoute = readFileSync(join(root, 'app/api/creator/statement/route.ts'), 'utf8');
    assert.match(statementRoute, /PRIVATE_JSON_RESPONSE_HEADERS/);
  });

  it('migration enforces service-role-only RPC grants', () => {
    const sql = readFileSync(
      join(root, 'supabase/migrations/20261008000000_m55_r7_creator_dashboard_v1.sql'),
      'utf8',
    );
    assert.match(sql, /R7_REFERRAL_DUPLICATE_ACTIVE_PRECONDITION_FAILED/);
    assert.match(sql, /m55_r7_creator_referral_one_active_per_economic_identity/);
    assert.match(sql, /grant execute on function public\.m55_r7_creator_referral_issue_or_get_v1/);
    assert.match(sql, /for update/);
    assert.match(sql, /m55_r5_compliance_cases/);
    assert.match(sql, /to service_role/);
    assert.equal(/grant execute.*to authenticated/i.test(sql), false);
  });
});

const require = createRequire(import.meta.url);
const serverOnlyPath = require.resolve('server-only');
require.cache[serverOnlyPath] = {
  id: serverOnlyPath,
  filename: serverOnlyPath,
  loaded: true,
  exports: {},
} as NodeModule;

const { loadOwnedComplianceCasesPageV1 } = await import('./dashboardReadModel.ts');

const LOAD_ECONOMIC_ID = '33333333-3333-4333-8333-333333333333';

describe('loadOwnedComplianceCasesPageV1 — caller behavior', () => {
  it('pre-activation uses owned-history RPC with creator economic identity only', async () => {
    let rpcEconomicId: string | null = null;
    let tableCalls = 0;
    const fakeDb = {
      rpc: (name: string, args: Record<string, unknown>) => {
        assert.equal(name, 'm55_r7_list_owned_compliance_cases_v1');
        rpcEconomicId = args.p_creator_economic_identity_id as string;
        return Promise.resolve({
          data: { rows: [], has_more: false },
          error: null,
        });
      },
      from: () => {
        tableCalls += 1;
        throw new Error('compliance table access forbidden');
      },
    };

    const page = await loadOwnedComplianceCasesPageV1({
      creatorEconomicIdentityId: LOAD_ECONOMIC_ID,
      fromMs: Date.now() - 86_400_000,
      toMs: Date.now(),
      cursor: null,
      limit: 50,
      displayReferenceFor: (id) => id.slice(0, 8),
      env: { VERCEL_ENV: 'preview', NODE_ENV: 'production' },
      getSupabaseAdminFn: () => fakeDb,
    });
    assert.deepEqual(page.rows, []);
    assert.equal(rpcEconomicId, LOAD_ECONOMIC_ID);
    assert.equal(tableCalls, 0);
  });

  it('inconsistent environment rejects before RPC', async () => {
    let rpcCalls = 0;
    const fakeDb = {
      rpc: () => {
        rpcCalls += 1;
        return Promise.resolve({ data: null, error: null });
      },
    };
    await assert.rejects(
      () =>
        loadOwnedComplianceCasesPageV1({
          creatorEconomicIdentityId: LOAD_ECONOMIC_ID,
          fromMs: Date.now() - 86_400_000,
          toMs: Date.now(),
          cursor: null,
          limit: 50,
          displayReferenceFor: (id) => id,
          env: {
            NODE_ENV: 'development',
            M55_R8_ISOLATED_DATABASE_URL: 'postgresql://127.0.0.1:54322/postgres',
          },
          getSupabaseAdminFn: () => fakeDb,
        }),
      /COMPLIANCE_READ_FAILED/,
    );
    assert.equal(rpcCalls, 0);
  });
});

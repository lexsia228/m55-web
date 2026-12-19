#!/usr/bin/env node
/**
 * LOCAL disposable PostgreSQL — R8 Batch-B bounded release-chain apply + postcheck + integration wave.
 * PRE_ACTIVATION only. No Production/Preview credentials.
 * Unsafe port reaper removed (corrective delta 2026-12-19).
 */
import { createHash } from 'node:crypto';
import { execSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const REPO = join(import.meta.dirname, '../../../..');
const OWNER_LABEL = 'm55-r8-batch-b-validation';
const PORT_CANDIDATES = [15438, 15439, 15440, 15441, 15442, 15443, 15444, 15445];
const SR_PASSWORD = 'disposable_sr_fixture_only';
const POSTGRES_PASSWORD = 'disposable_postgres_fixture';
const TSC_ERROR_BASELINE = 124;
const TSC_DIAGNOSTICS_SHA256_PIN =
  '3880fecd2ddf9b1aa14d0724f04f87a6a8db3cebcea11a3352e9c86aab5a85a0';

const BATCH_B_FILE = '20261218193000_m55_r8_settlement_execution_schema_v1.sql';
const BATCH_B_SHA256_PIN = '47dfa7d39a8e02a3d31b9e6b2970465b82593560546ad37c8ac6d3f7b002e2c3';

/** Pinned at corrective delta — must match workspace files before apply (authority), not computed-only logging. */
const PINNED_RELEASE_CHAIN_SHA256 = {
  '20260914000000_m55_creator_distribution_foundation_v1.sql':
    'f84d177d6c4b87b517d07973e1f4c589963158972a36e5049c334653e8ebd107',
  '20260919000000_m55_attribution_touch_schema_v1.sql':
    '976e265334e954ab4c7325798e5e7247865a73e614310978cc26e6b4f8f73ff1',
  '20260920000000_m55_r5_attribution_admit_qualified_touch_v1.sql':
    '878af19c2e89d1b2effad371505e95fd5b82a6bb2219d37c55f4ac364c74b68a',
  '20260921000000_m55_r5_attribution_purchase_lock_v1.sql':
    '5c2a31f9ef309a27eea60d103aadb0bc0cb5620efdc3e5cf335122b57e019f8e',
  '20260922000000_m55_r5_attribution_admit_acceptance_linearized_v1.sql':
    '04abf681780f47d0adb58f174188c03cf797c29cda977f7ccc5c5e7221eb4ecd',
  '20260923000000_m55_r5_attribution_purchase_lock_abuse_guards_v1.sql':
    '6c9940222f1bbba28394cdae66afe60977747266d85731e06e0538543c7170db',
  '20260924000000_m55_r5_compliance_control_plane_v1.sql':
    'be909ec8e3737f87f668d6504400fafde2c5d57203667aaedc93b3c0b308d159',
  '20260927000000_m55_r6_purchase_money_evidence_v1.sql':
    'a36b1cbc0a8fca47c3796f57702a05aa4706775142380d8559714f622452b5c2',
  '20260927100000_m55_r6_refund_dispute_economic_evidence_v1.sql':
    '4f47b1a14ef942e347dc4a7eb428825fd495c9f3d3b62f7c5c6b17127fa8b0c6',
  '20260927200000_m55_r6_commission_ledger_v1.sql':
    '2bbd7231047f1bdcce2f7b4bb1b4d253fecd1868ebdc77848ddb367d4b13bcad',
  '20261008000000_m55_r7_creator_dashboard_v1.sql':
    'a903a1e186b37b4e3be14af31e700a999947b91df1769cbb4c4c97c191e3c7e6',
  '20261029000000_m55_r8_a_creator_provider_onboarding_v1.sql':
    '46a2c7f04bc7bc0165eae0e306696fa7715bfac8837fc29aa4ffbe93db61878f',
  '20261113153000_m55_r5_creator_referral_clearance_v1.sql':
    '36880b5be950b96013ce24713c864eb0e18ad63b19e1fe823f061fe6708694eb',
  '20261119160000_m55_r7_creator_compliance_cases_owned_read_v1.sql':
    '9a6d2ff12cf55b380c2fb4b4443f9174fbf4f8e0d2f87498174773233f2eaed4',
  '20261119170000_m55_r7_creator_compliance_cases_owned_read_fix_v1.sql':
    'f3fb239d585713692f567124401624e8af2aee2cbb0f769e6db7d1e576007978',
  '20261120180000_m55_r8_provider_atomic_sync_v1.sql':
    'fda268475faca69a231830a35e8a7ef12bf507d3381fa23a179351dbad223286',
  '20261120181000_m55_r8_r7_referral_operating_model_gate_v1.sql':
    '2a57668f7ef594dda011e64f8d043a003241d5219a5abc4aa4b9ccd96bcbf1b8',
  [BATCH_B_FILE]: BATCH_B_SHA256_PIN,
};

const RELEASE_CHAIN_FILES = Object.keys(PINNED_RELEASE_CHAIN_SHA256);

const RUN_ID = `batchb_${Date.now().toString(36)}`;
const CONTAINER = `m55_r8_disposable_pg_${RUN_ID}`;
const VOLUME = `m55_r8_disposable_vol_${RUN_ID}`;
const CHAIN_DB = `m55_r8_disposable_chain_${RUN_ID}`;
const INTEGRATION_DB = `m55_r8_disposable_integration_${RUN_ID}`;
const DRIFT_DB = `m55_r8_disposable_drift_${RUN_ID}`;
const CHAIN_INSTANCE_ID = `m55.r8.batchb.chain.${RUN_ID}`;
const INTEGRATION_INSTANCE_ID = `m55.r8.batchb.integration.${RUN_ID}`;
const DOCKER_NETWORK = `m55_r8_batch_b_isolated_${RUN_ID}`;

/** Pinned after assertDockerLocal(); every docker invocation uses this context. */
let DOCKER_CTX = null;

function sh(cmd) {
  return execSync(cmd, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
}

function docker(args) {
  const base = DOCKER_CTX ? ['--context', DOCKER_CTX] : [];
  return spawnSync('docker', [...base, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function dockerSh(shellArgs) {
  const ctx = DOCKER_CTX ? `docker --context ${DOCKER_CTX} ` : 'docker ';
  return sh(ctx + shellArgs);
}

function sha256File(rel) {
  return createHash('sha256').update(readFileSync(join(REPO, rel))).digest('hex');
}

function assertPinnedSha256(file) {
  const rel = `supabase/migrations/${file}`;
  const actual = sha256File(rel);
  const expected = PINNED_RELEASE_CHAIN_SHA256[file];
  if (actual !== expected) {
    throw new Error(`PINNED_SHA256_MISMATCH:${file}:expected=${expected}:actual=${actual}`);
  }
  return expected;
}

function assertDockerLocal() {
  const ctx = sh('docker context show 2>/dev/null || echo unknown');
  DOCKER_CTX = ctx;
  const endpoint = sh(
    `docker --context ${ctx} context inspect ${ctx} --format '{{.Endpoints.docker.Host}}' 2>/dev/null || echo unknown`,
  );
  if (!/unix:|\/docker\.sock/.test(endpoint)) {
    throw new Error(`DISPOSABLE_DOCKER_ENDPOINT_NOT_LOCAL:${endpoint}`);
  }
  return { context: ctx, endpoint };
}

const SUPABASE_LIKE_DEFAULT_PRIVILEGE_SQL = [
  'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role',
  'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role',
  'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role',
];

function installSupabaseLikeDefaultPrivilegesFixture(db) {
  for (const stmt of SUPABASE_LIKE_DEFAULT_PRIVILEGE_SQL) {
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${db} -v ON_ERROR_STOP=1 -c ${JSON.stringify(stmt)}`,
    );
  }
  const count = Number(
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${db} -tA -c "SELECT count(*)::int FROM pg_default_acl d JOIN pg_namespace n ON n.oid = d.defaclnamespace JOIN pg_roles r ON r.oid = d.defaclrole WHERE n.nspname = 'public' AND r.rolname = 'postgres'"`,
    ),
  );
  if (!Number.isFinite(count) || count < 1) {
    throw new Error(`DEFAULT_ACL_FIXTURE_INACTIVE:${db}`);
  }
  return count;
}

function tscDiagnosticsSha(repoRoot) {
  const out = spawnSync('npx', ['tsc', '--noEmit', '-p', 'tsconfig.json'], {
    cwd: repoRoot,
    encoding: 'utf8',
    env: minimalEnv({}),
  });
  const text = `${out.stdout ?? ''}\n${out.stderr ?? ''}`;
  const lines = text
    .split('\n')
    .filter((l) => /error TS\d+/.test(l))
    .map((l) => l.replaceAll(repoRoot + '/', '').replaceAll(repoRoot, ''))
    .sort();
  return createHash('sha256').update(lines.join('\n')).digest('hex');
}

function portPublishOccupied(port) {
  const q = docker(['ps', '--filter', `publish=${port}`, '-q']);
  return Boolean((q.stdout ?? '').trim());
}

function selectDedicatedPort() {
  for (const port of PORT_CANDIDATES) {
    if (!portPublishOccupied(port)) return port;
  }
  throw new Error(`DISPOSABLE_PORT_UNAVAILABLE:${PORT_CANDIDATES.join(',')}`);
}

function cleanupOwned() {
  const rm = docker(['rm', '-f', CONTAINER]);
  const vol = docker(['volume', 'rm', '-f', VOLUME]);
  const rmOk = rm.status === 0 || /No such container/i.test(`${rm.stderr ?? ''}${rm.stdout ?? ''}`);
  const volOk = vol.status === 0 || /No such volume/i.test(`${vol.stderr ?? ''}${vol.stdout ?? ''}`);
  const leftover = (docker(['ps', '-a', '--filter', `name=^/${CONTAINER}$`, '-q']).stdout ?? '').trim();
  const volLeft = (docker(['volume', 'ls', '--filter', `name=^${VOLUME}$`, '-q']).stdout ?? '').trim();
  return { rmOk, volOk, containerLeftover: leftover.length > 0, volumeLeftover: volLeft.length > 0 };
}

function minimalEnv(extra) {
  return {
    HOME: process.env.HOME ?? '/tmp',
    PATH: process.env.PATH ?? '/usr/bin:/bin',
    USER: process.env.USER ?? 'unknown',
    TMPDIR: process.env.TMPDIR ?? '/tmp',
    ...extra,
  };
}

function parseVersion(filename) {
  return filename.slice(0, 14);
}

function parseName(filename) {
  return filename.replace(/^\d+_/, '').replace(/\.sql$/, '');
}

function psqlChain(args) {
  return spawnSync('docker', ['exec', CONTAINER, 'psql', '-U', 'postgres', '-d', CHAIN_DB, ...args], {
    encoding: 'utf8',
  });
}

function psqlDrift(args) {
  return spawnSync('docker', ['exec', CONTAINER, 'psql', '-U', 'postgres', '-d', DRIFT_DB, ...args], {
    encoding: 'utf8',
  });
}

function runPostcheck(db, phase, extraVars = []) {
  const args = [
    'exec',
    CONTAINER,
    'psql',
    '-U',
    'postgres',
    '-d',
    db,
    '-v',
    'ON_ERROR_STOP=1',
    '-v',
    `m55_r8_settlement_postcheck_phase=${phase}`,
    '-v',
    `m55_r8_settlement_batch_b_sha256_expected=${BATCH_B_SHA256_PIN}`,
    ...extraVars,
    '-f',
    '/repo/scripts/sql/production/r8/m55_r8_settlement_batch_b_postcheck_readonly_v1.sql',
  ];
  return spawnSync('docker', args, { encoding: 'utf8' });
}

const report = {
  schemaVersion: 'm55-r8-settlement-batch-b-local-validation-v3-patch3',
  runId: RUN_ID,
  ownerLabel: OWNER_LABEL,
  productionCashActivation: false,
  portReaperIncidentEvidence:
    'No durable non-secret artifact proving unrelated container removal by prior runner; old logic only targeted publish-port occupants.',
  repoHead: sh(`git -C ${JSON.stringify(REPO)} rev-parse HEAD`),
  docker: null,
  disposable: null,
  releaseChain: [],
  postcheck: { chainPass: false, driftNegativePass: false, driftPopulatedNegativePass: false },
  defaultAclFixture: null,
  integrationDatabase: { separateFromChain: true, proof: 'fixture_bootstrap_only' },
  tests: {},
  pass: false,
};

function main() {
  for (const file of RELEASE_CHAIN_FILES) assertPinnedSha256(file);

  const port = selectDedicatedPort();
  report.docker = assertDockerLocal();
  const netCreate = docker(['network', 'create', DOCKER_NETWORK]);
  if (netCreate.status !== 0) {
    throw new Error(`DISPOSABLE_NETWORK_CREATE_FAILED:${netCreate.stderr}`);
  }
  report.docker.isolatedNetwork = DOCKER_NETWORK;
  report.disposable = {
    container: CONTAINER,
    volume: VOLUME,
    chainDatabase: CHAIN_DB,
    integrationDatabase: INTEGRATION_DB,
    driftDatabase: DRIFT_DB,
    chainInstanceId: CHAIN_INSTANCE_ID,
    integrationInstanceId: INTEGRATION_INSTANCE_ID,
    bind: `127.0.0.1:${port}`,
    loopbackOnly: true,
  };

  const run = docker([
    'run',
    '-d',
    '--name',
    CONTAINER,
    '--label',
    `m55.disposable.runId=${RUN_ID}`,
    '--label',
    `m55.disposable.owner=${OWNER_LABEL}`,
    '--network',
    DOCKER_NETWORK,
    '-e',
    `POSTGRES_PASSWORD=${POSTGRES_PASSWORD}`,
    '-p',
    `127.0.0.1:${port}:5432`,
    '-v',
    `${VOLUME}:/var/lib/postgresql/data`,
    '-v',
    `${REPO}:/repo:ro`,
    'postgres:17-alpine',
  ]);
  if (run.status !== 0) throw new Error(`DISPOSABLE_CONTAINER_START_FAILED:${run.stderr}`);

  try {
    for (let i = 0; i < 60; i++) {
      const ready = docker(['exec', CONTAINER, 'pg_isready', '-U', 'postgres', '-q']);
      if (ready.status === 0) break;
      execSync('sleep 1');
    }
    if (docker(['exec', CONTAINER, 'pg_isready', '-U', 'postgres', '-q']).status !== 0) {
      throw new Error('DISPOSABLE_POSTGRES_NOT_READY');
    }
    const outboundProbe = docker([
      'exec',
      CONTAINER,
      'sh',
      '-c',
      'wget -q --timeout=2 -O /dev/null http://127.0.0.1:5432 2>/dev/null; echo local_pg=$?',
    ]);
    report.networkIsolation = {
      dedicatedBridgeNetwork: DOCKER_NETWORK,
      loopbackHostBindOnly: true,
      outboundProbeTail: `${outboundProbe.stdout ?? ''}`.trim(),
    };

    for (const db of [CHAIN_DB, INTEGRATION_DB]) {
      dockerSh(
        `exec ${CONTAINER} psql -U postgres -v ON_ERROR_STOP=1 -c ${JSON.stringify(`CREATE DATABASE ${db}`)}`,
      );
    }
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${CHAIN_DB} -v ON_ERROR_STOP=1 -c ${JSON.stringify(`ALTER DATABASE ${CHAIN_DB} SET app.m55_r8_disposable_instance_id TO '${CHAIN_INSTANCE_ID}'`)}`,
    );
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${INTEGRATION_DB} -v ON_ERROR_STOP=1 -c ${JSON.stringify(`ALTER DATABASE ${INTEGRATION_DB} SET app.m55_r8_disposable_instance_id TO '${INTEGRATION_INSTANCE_ID}'`)}`,
    );

    for (const stmt of [
      'CREATE SCHEMA IF NOT EXISTS extensions',
      'CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA extensions',
    ]) {
      for (const db of [CHAIN_DB, INTEGRATION_DB]) {
        dockerSh(
          `exec ${CONTAINER} psql -U postgres -d ${db} -v ON_ERROR_STOP=1 -c ${JSON.stringify(stmt)}`,
        );
      }
    }
    for (const stmt of [
      'CREATE ROLE anon NOLOGIN NOSUPERUSER NOBYPASSRLS',
      'CREATE ROLE authenticated NOLOGIN NOSUPERUSER NOBYPASSRLS',
      `CREATE ROLE service_role LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '${SR_PASSWORD}'`,
    ]) {
      try {
        dockerSh(
          `exec ${CONTAINER} psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c ${JSON.stringify(stmt)}`,
        );
      } catch (e) {
        if (!/already exists/i.test(String(e))) throw e;
      }
    }
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c ${JSON.stringify(`ALTER ROLE service_role LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '${SR_PASSWORD}'`)}`,
    );
    const dbBootstrap = [
      'CREATE SCHEMA IF NOT EXISTS supabase_migrations',
      'CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations (version text PRIMARY KEY, statements text[], name text)',
      'GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role',
    ];
    for (const db of [CHAIN_DB, INTEGRATION_DB]) {
      for (const stmt of dbBootstrap) {
        dockerSh(
          `exec ${CONTAINER} psql -U postgres -d ${db} -v ON_ERROR_STOP=1 -c ${JSON.stringify(stmt)}`,
        );
      }
    }

    const chainDefaultAcl = installSupabaseLikeDefaultPrivilegesFixture(CHAIN_DB);
    const integrationDefaultAcl = installSupabaseLikeDefaultPrivilegesFixture(INTEGRATION_DB);
    report.defaultAclFixture = {
      chainDefaultAclEntries: chainDefaultAcl,
      integrationDefaultAclEntries: integrationDefaultAcl,
      proof: 'supabase_like_default_privileges_before_migration_apply',
    };

    for (const file of RELEASE_CHAIN_FILES) {
      const rel = `supabase/migrations/${file}`;
      const sha = assertPinnedSha256(file);
      const version = parseVersion(file);
      const name = parseName(file);
      dockerSh(`exec ${CONTAINER} psql -U postgres -d ${CHAIN_DB} -v ON_ERROR_STOP=1 -f /repo/${rel}`);
      dockerSh(
        `exec ${CONTAINER} psql -U postgres -d ${CHAIN_DB} -v ON_ERROR_STOP=1 -c ${JSON.stringify(`INSERT INTO supabase_migrations.schema_migrations (version, statements, name) VALUES ('${version}', ARRAY['applied'], '${name}')`)}`,
      );
      report.releaseChain.push({ file, version, sha256: sha, name, pinMatch: true });
    }

    const postRun = runPostcheck(CHAIN_DB, 'AFTER_BATCH_B');
    const postOut = `${postRun.stdout ?? ''}\n${postRun.stderr ?? ''}`;
    report.postcheck.chainPass =
      postRun.status === 0 && /M55_R8_SETTLEMENT_BATCH_B_POSTCHECK_VERDICT: PASS/.test(postOut);

    dockerSh(
      `exec ${CONTAINER} psql -U postgres -v ON_ERROR_STOP=1 -c ${JSON.stringify(`CREATE DATABASE ${DRIFT_DB}`)}`,
    );
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${DRIFT_DB} -v ON_ERROR_STOP=1 -c "CREATE SCHEMA IF NOT EXISTS supabase_migrations; CREATE TABLE supabase_migrations.schema_migrations (version text PRIMARY KEY, statements text[], name text);"`,
    );
    const driftRun = runPostcheck(DRIFT_DB, 'AFTER_BATCH_B');
    report.postcheck.driftNegativePass = driftRun.status !== 0;

    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${CHAIN_DB} -v ON_ERROR_STOP=1 -c ${JSON.stringify('REVOKE INSERT ON TABLE public.m55_r8_payout_batches_v1 FROM service_role')}`,
    );
    const driftPop = runPostcheck(CHAIN_DB, 'AFTER_BATCH_B');
    report.postcheck.driftPopulatedNegativePass = driftPop.status !== 0;

    const integrationUrl = `postgresql://postgres:${POSTGRES_PASSWORD}@127.0.0.1:${port}/${INTEGRATION_DB}`;
    const env = minimalEnv({
      M55_R8_INTEGRATION_ALLOW_DESTRUCTIVE: 'true',
      M55_R8_INTEGRATION_DATABASE_URL: integrationUrl,
      M55_R8_INTEGRATION_INSTANCE_ID: INTEGRATION_INSTANCE_ID,
    });

    const staticTest = spawnSync(
      'npx',
      ['tsx', '--test', 'lib/m55/creatorSettlement/r8SettlementExecutionSchema.migration.test.ts'],
      { cwd: REPO, env, encoding: 'utf8' },
    );
    report.tests.migrationStatic = { code: staticTest.status, pass: staticTest.status === 0 };

    const integ = spawnSync(
      'npx',
      ['tsx', '--test', 'lib/m55/creatorSettlement/r8SettlementPostgres.integration.test.ts'],
      { cwd: REPO, env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
    );
    report.tests.integration = {
      code: integ.status,
      pass: integ.status === 0,
      database: INTEGRATION_DB,
      tail: `${integ.stdout ?? ''}\n${integ.stderr ?? ''}`.slice(-5000),
    };

    const tsc = spawnSync('npx', ['tsc', '--noEmit', '-p', 'tsconfig.json'], {
      cwd: REPO,
      encoding: 'utf8',
      env: minimalEnv({}),
    });
    const tscText = `${tsc.stdout ?? ''}\n${tsc.stderr ?? ''}`;
    const tscErrors = tscText.match(/error TS\d+/g)?.length ?? 0;
    const diagSha = tscDiagnosticsSha(REPO);
    report.tests.typecheck = {
      code: tsc.status,
      errorCount: tscErrors,
      baseline: TSC_ERROR_BASELINE,
      diagnosticsSha256: diagSha,
      diagnosticsSha256Expected: TSC_DIAGNOSTICS_SHA256_PIN,
      pass: tscErrors === TSC_ERROR_BASELINE && diagSha === TSC_DIAGNOSTICS_SHA256_PIN,
    };

    report.pass =
      report.postcheck.chainPass &&
      report.postcheck.driftNegativePass &&
      report.postcheck.driftPopulatedNegativePass &&
      report.tests.migrationStatic.pass &&
      report.tests.integration.pass &&
      report.tests.typecheck.pass;

    const outDir = join(REPO, '.artifact');
    mkdirSync(outDir, { recursive: true });
    const outPath = join(outDir, `M55_R8_SETTLEMENT_BATCH_B_LOCAL_VALIDATION_${RUN_ID}.json`);
    writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ verdict: report.pass ? 'PASS' : 'HOLD', outPath, report }, null, 2));
  } finally {
    const cleanup = cleanupOwned();
    report.cleanup = cleanup;
    const netRm = docker(['network', 'rm', DOCKER_NETWORK]);
    report.cleanup.networkRmOk =
      netRm.status === 0 || /no such network/i.test(`${netRm.stderr ?? ''}${netRm.stdout ?? ''}`);
    if (
      cleanup.containerLeftover ||
      cleanup.volumeLeftover ||
      !cleanup.rmOk ||
      !cleanup.volOk ||
      !report.cleanup.networkRmOk
    ) {
      throw new Error(`CLEANUP_INCOMPLETE:${JSON.stringify(cleanup)}`);
    }
  }
}

let validationExitCode = 0;
try {
  main();
  if (!report.pass) validationExitCode = 1;
} catch (e) {
  console.error(String(e));
  validationExitCode = 1;
}
process.exit(validationExitCode);
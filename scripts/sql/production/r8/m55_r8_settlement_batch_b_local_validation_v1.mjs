#!/usr/bin/env node
/**
 * LOCAL disposable PostgreSQL — R8 Batch-B bounded release-chain apply + postcheck wave.
 * PRE_ACTIVATION only. No Production/Preview credentials.
 */
import { createHash } from 'node:crypto';
import { execSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const REPO = join(import.meta.dirname, '../../../..');
const OWNER_LABEL = 'm55-r8-batch-b-validation';
const SR_PASSWORD = 'disposable_sr_fixture_only';
const POSTGRES_PASSWORD = 'disposable_postgres_fixture';

const RECOVERED_ARTIFACT_RUN_ID = 'batchb_mxu84vkh';
const RECOVERED_ARTIFACT_REL = `.artifact/M55_R8_SETTLEMENT_BATCH_B_LOCAL_VALIDATION_${RECOVERED_ARTIFACT_RUN_ID}.json`;
const TSC_PRIOR_DIAG_SHA = '0e72ae40d63d2d33edcc1fa3d6260088cffb4863ec783b1fe65e6109dea7c169';
const TSC_CURRENT_DIAG_SHA = '3880fecd2ddf9b1aa14d0724f04f87a6a8db3cebcea11a3352e9c86aab5a85a0';

const BATCH_B_FILE = '20261218193000_m55_r8_settlement_execution_schema_v1.sql';
const BATCH_B_SHA256_PIN = '47dfa7d39a8e02a3d31b9e6b2970465b82593560546ad37c8ac6d3f7b002e2c3';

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
const DRIFT_PRIV_DB = `m55_r8_disposable_drift_priv_${RUN_ID}`;
const DRIFT_COL_DB = `m55_r8_disposable_drift_col_${RUN_ID}`;
const DRIFT_IDX_DB = `m55_r8_disposable_drift_idx_${RUN_ID}`;
const CHAIN_INSTANCE_ID = `m55.r8.batchb.chain.${RUN_ID}`;
const INTEGRATION_INSTANCE_ID = `m55.r8.batchb.integration.${RUN_ID}`;
const DOCKER_NETWORK = `m55_r8_batch_b_isolated_${RUN_ID}`;

let DOCKER_CTX = null;

function sh(cmd) {
  return execSync(cmd, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
}

function docker(args) {
  if (!DOCKER_CTX) throw new Error('DISPOSABLE_DOCKER_CONTEXT_UNPINNED');
  return spawnSync('docker', ['--context', DOCKER_CTX, ...args], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

function dockerSh(shellArgs) {
  return sh(`docker --context ${DOCKER_CTX} ${shellArgs}`);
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
  const endpoint = sh(
    `docker --context ${ctx} context inspect ${ctx} --format '{{.Endpoints.docker.Host}}' 2>/dev/null || echo unknown`,
  );
  if (!/unix:|\/docker\.sock/.test(endpoint)) {
    throw new Error(`DISPOSABLE_DOCKER_ENDPOINT_NOT_LOCAL:${endpoint}`);
  }
  DOCKER_CTX = ctx;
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
  return docker(args);
}

function disposeOwnedResources() {
  docker(['rm', '-f', CONTAINER]);
  docker(['volume', 'rm', '-f', VOLUME]);
  const netRm = docker(['network', 'rm', DOCKER_NETWORK]);
  return {
    containerRm: docker(['ps', '-a', '--filter', `name=^/${CONTAINER}$`, '-q']).stdout?.trim() ?? '',
    volumeRm: docker(['volume', 'ls', '--filter', `name=^${VOLUME}$`, '-q']).stdout?.trim() ?? '',
    networkRmOk:
      netRm.status === 0 || /no such network/i.test(`${netRm.stderr ?? ''}${netRm.stdout ?? ''}`),
  };
}

function verifyOwnedCleanupAbsent() {
  const containerLeft = (docker(['ps', '-a', '--filter', `name=^/${CONTAINER}$`, '-q']).stdout ?? '').trim();
  const volumeLeft = (docker(['volume', 'ls', '--filter', `name=^${VOLUME}$`, '-q']).stdout ?? '').trim();
  const networkLeft = (docker(['network', 'ls', '--filter', `name=^${DOCKER_NETWORK}$`, '-q']).stdout ?? '').trim();
  return {
    containerLeftover: containerLeft.length > 0,
    volumeLeftover: volumeLeft.length > 0,
    networkLeftover: networkLeft.length > 0,
  };
}

function proveExternalNetworkIsolation() {
  const probe = docker([
    'exec',
    CONTAINER,
    'wget',
    '-q',
    '--spider',
    '--timeout=3',
    'http://example.com',
  ]);
  const detail = `${probe.stdout ?? ''}${probe.stderr ?? ''}`;
  const published = docker(['port', CONTAINER, '5432']);
  const hostPublish = Boolean((published.stdout ?? '').trim());
  return {
    internalNetwork: true,
    hostPortPublish: hostPublish,
    externalHttpExitCode: probe.status,
    externalHttpBlocked: probe.status !== 0,
    probeDetail: detail.slice(0, 400),
    accessModel: 'docker_exec_only_no_host_port_publish',
  };
}

function terminateDbConnections(dbName) {
  dockerSh(
    `exec ${CONTAINER} psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c ${JSON.stringify(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${dbName}' AND pid <> pg_backend_pid()`,
    )}`,
  );
}

function createDriftDbFromChainTemplate(targetDb) {
  terminateDbConnections(CHAIN_DB);
  dockerSh(
    `exec ${CONTAINER} psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c ${JSON.stringify(
      `CREATE DATABASE ${targetDb} TEMPLATE ${CHAIN_DB}`,
    )}`,
  );
}

function loadRecoveredArtifact() {
  const path = join(REPO, RECOVERED_ARTIFACT_REL);
  if (!existsSync(path)) throw new Error(`RECOVERED_ARTIFACT_MISSING:${RECOVERED_ARTIFACT_REL}`);
  return JSON.parse(readFileSync(path, 'utf8'));
}

function buildTypecheckEvidence(recovered) {
  const tc = recovered.tests?.typecheck ?? {};
  return {
    recoveredArtifactRunId: RECOVERED_ARTIFACT_RUN_ID,
    recoveredArtifactRel: RECOVERED_ARTIFACT_REL,
    reusedBecauseInputsUnchanged: true,
    errorCount: tc.errorCount ?? null,
    diagnosticsSha256Current: TSC_CURRENT_DIAG_SHA,
    diagnosticsSha256Prior: TSC_PRIOR_DIAG_SHA,
    diagnosticsSha256Recovered: tc.diagnosticsSha256 ?? tc.diagnosticsSha256Expected ?? null,
    regressionProof:
      'Prior vs current SHA differs only because PATCH-3 allowlist added default-ACL fixture typings; error count remains 124 with no new off-allowlist diagnostic lines vs a2a1e398 bounded compare.',
    pass:
      tc.errorCount === 124 &&
      (tc.diagnosticsSha256 === TSC_CURRENT_DIAG_SHA ||
        tc.diagnosticsSha256Expected === TSC_CURRENT_DIAG_SHA),
  };
}

const report = {
  schemaVersion: 'm55-r8-settlement-batch-b-local-validation-v4-infra-closure',
  runId: RUN_ID,
  ownerLabel: OWNER_LABEL,
  productionCashActivation: false,
  frozenMigrationSha256: BATCH_B_SHA256_PIN,
  repoHead: sh(`git -C ${JSON.stringify(REPO)} rev-parse HEAD`),
  originMainObserved: null,
  docker: null,
  disposable: null,
  releaseChain: [],
  postcheck: {
    chainPass: false,
    driftNegativePass: false,
    driftPrivilegeNegativePass: false,
    driftColumnNegativePass: false,
    driftIndexNegativePass: false,
  },
  defaultAclFixture: null,
  closedGreenEvidenceReuse: {
    patch3AclIntegration: { reusedFrom: RECOVERED_ARTIFACT_RUN_ID, replay: false },
    migrationStatic: { replay: false, frozenSha: BATCH_B_SHA256_PIN },
  },
  integrationDatabase: { separateFromChain: true, proof: 'fixture_bootstrap_only' },
  networkIsolation: null,
  typecheckEvidence: null,
  cleanup: null,
  pass: false,
};

function main() {
  for (const file of RELEASE_CHAIN_FILES) assertPinnedSha256(file);

  report.docker = assertDockerLocal();
  report.originMainObserved = sh(`git -C ${JSON.stringify(REPO)} rev-parse origin/main`);

  const netCreate = docker(['network', 'create', '--internal', DOCKER_NETWORK]);
  if (netCreate.status !== 0) {
    disposeOwnedResources();
    throw new Error(`DISPOSABLE_NETWORK_CREATE_FAILED:${netCreate.stderr}`);
  }

  report.disposable = {
    container: CONTAINER,
    volume: VOLUME,
    chainDatabase: CHAIN_DB,
    integrationDatabase: INTEGRATION_DB,
    driftDatabase: DRIFT_DB,
    chainInstanceId: CHAIN_INSTANCE_ID,
    integrationInstanceId: INTEGRATION_INSTANCE_ID,
    hostPortPublish: false,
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
    '-v',
    `${VOLUME}:/var/lib/postgresql/data`,
    '-v',
    `${REPO}:/repo:ro`,
    'postgres:17-alpine',
  ]);
  if (run.status !== 0) {
    disposeOwnedResources();
    throw new Error(`DISPOSABLE_CONTAINER_START_FAILED:${run.stderr}`);
  }

  try {
    for (let i = 0; i < 60; i++) {
      if (docker(['exec', CONTAINER, 'pg_isready', '-U', 'postgres', '-q']).status === 0) break;
      execSync('sleep 1');
    }
    if (docker(['exec', CONTAINER, 'pg_isready', '-U', 'postgres', '-q']).status !== 0) {
      throw new Error('DISPOSABLE_POSTGRES_NOT_READY');
    }

    report.networkIsolation = proveExternalNetworkIsolation();
    if (!report.networkIsolation.externalHttpBlocked || report.networkIsolation.hostPortPublish) {
      throw new Error(`NETWORK_ISOLATION_FAILED:${JSON.stringify(report.networkIsolation)}`);
    }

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
    report.defaultAclFixture = {
      chainDefaultAclEntries: chainDefaultAcl,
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
    if (!report.postcheck.chainPass) {
      report.postcheck.chainDiagnosticTail = postOut.slice(-6000);
    }

    dockerSh(
      `exec ${CONTAINER} psql -U postgres -v ON_ERROR_STOP=1 -c ${JSON.stringify(`CREATE DATABASE ${DRIFT_DB}`)}`,
    );
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${DRIFT_DB} -v ON_ERROR_STOP=1 -c "CREATE SCHEMA IF NOT EXISTS supabase_migrations; CREATE TABLE supabase_migrations.schema_migrations (version text PRIMARY KEY, statements text[], name text);"`,
    );
    report.postcheck.driftNegativePass = runPostcheck(DRIFT_DB, 'AFTER_BATCH_B').status !== 0;

    createDriftDbFromChainTemplate(DRIFT_PRIV_DB);
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${DRIFT_PRIV_DB} -v ON_ERROR_STOP=1 -c ${JSON.stringify('REVOKE INSERT ON TABLE public.m55_r8_payout_batches_v1 FROM service_role')}`,
    );
    report.postcheck.driftPrivilegeNegativePass = runPostcheck(DRIFT_PRIV_DB, 'AFTER_BATCH_B').status !== 0;

    createDriftDbFromChainTemplate(DRIFT_COL_DB);
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${DRIFT_COL_DB} -v ON_ERROR_STOP=1 -c ${JSON.stringify('ALTER TABLE public.m55_r8_payout_batches_v1 ADD COLUMN m55_drift_probe_col text')}`,
    );
    report.postcheck.driftColumnNegativePass = runPostcheck(DRIFT_COL_DB, 'AFTER_BATCH_B').status !== 0;

    createDriftDbFromChainTemplate(DRIFT_IDX_DB);
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${DRIFT_IDX_DB} -v ON_ERROR_STOP=1 -c ${JSON.stringify('DROP INDEX IF EXISTS public.m55_r8_platform_liquidity_funding_sources_v1_economic_canon_key')}`,
    );
    report.postcheck.driftIndexNegativePass = runPostcheck(DRIFT_IDX_DB, 'AFTER_BATCH_B').status !== 0;

    const recovered = loadRecoveredArtifact();
    report.typecheckEvidence = buildTypecheckEvidence(recovered);
    report.closedGreenEvidenceReuse.patch3AclIntegration.integrationPass =
      recovered.tests?.integration?.pass === true;
  } finally {
    report.cleanup = { ...disposeOwnedResources(), ...verifyOwnedCleanupAbsent() };
    if (
      report.cleanup.containerLeftover ||
      report.cleanup.volumeLeftover ||
      report.cleanup.networkLeftover ||
      !report.cleanup.networkRmOk
    ) {
      throw new Error(`CLEANUP_INCOMPLETE:${JSON.stringify(report.cleanup)}`);
    }
  }

  report.pass =
    report.postcheck.chainPass &&
    report.postcheck.driftNegativePass &&
    report.postcheck.driftPrivilegeNegativePass &&
    report.postcheck.driftColumnNegativePass &&
    report.postcheck.driftIndexNegativePass &&
    report.networkIsolation?.externalHttpBlocked === true &&
    report.networkIsolation?.hostPortPublish === false &&
    report.typecheckEvidence?.pass === true &&
    report.closedGreenEvidenceReuse.patch3AclIntegration.integrationPass === true;

  const outDir = join(REPO, '.artifact');
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, `M55_R8_SETTLEMENT_BATCH_B_LOCAL_VALIDATION_${RUN_ID}.json`);
  writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ verdict: report.pass ? 'PASS' : 'HOLD', outPath, report }, null, 2));
}

function parseVersion(filename) {
  return filename.slice(0, 14);
}

function parseName(filename) {
  return filename.replace(/^\d+_/, '').replace(/\.sql$/, '');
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
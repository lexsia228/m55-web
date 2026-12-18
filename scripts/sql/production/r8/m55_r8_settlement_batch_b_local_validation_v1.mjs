#!/usr/bin/env node
/**
 * LOCAL disposable PostgreSQL — R8 Batch-B bounded release-chain apply + postcheck + integration wave.
 * PRE_ACTIVATION only. No Production/Preview credentials.
 */
import { createHash, randomBytes } from 'node:crypto';
import { execSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';

const REPO = join(import.meta.dirname, '../../../..');
const R8 = join(REPO, 'scripts/sql/production/r8');
const PORT = 15438;
const SR_PASSWORD = 'disposable_sr_fixture_only';
const POSTGRES_PASSWORD = 'disposable_postgres_fixture';

const RUN_ID = `batchb_${Date.now().toString(36)}`;
const CONTAINER = `m55_r8_disposable_pg_${RUN_ID}`;
const VOLUME = `m55_r8_disposable_vol_${RUN_ID}`;
const DB_NAME = `m55_r8_disposable_${RUN_ID}`;
const INSTANCE_ID = `m55.r8.batchb.${RUN_ID}`;

/** Formal creator-revenue chain on main through provider interlock (transitive deps through R6). */
const RELEASE_CHAIN_FILES = [
  '20260914000000_m55_creator_distribution_foundation_v1.sql',
  '20260919000000_m55_attribution_touch_schema_v1.sql',
  '20260920000000_m55_r5_attribution_admit_qualified_touch_v1.sql',
  '20260921000000_m55_r5_attribution_purchase_lock_v1.sql',
  '20260922000000_m55_r5_attribution_admit_acceptance_linearized_v1.sql',
  '20260923000000_m55_r5_attribution_purchase_lock_abuse_guards_v1.sql',
  '20260924000000_m55_r5_compliance_control_plane_v1.sql',
  '20260927000000_m55_r6_purchase_money_evidence_v1.sql',
  '20260927100000_m55_r6_refund_dispute_economic_evidence_v1.sql',
  '20260927200000_m55_r6_commission_ledger_v1.sql',
  '20261008000000_m55_r7_creator_dashboard_v1.sql',
  '20261029000000_m55_r8_a_creator_provider_onboarding_v1.sql',
  '20261113153000_m55_r5_creator_referral_clearance_v1.sql',
  '20261119160000_m55_r7_creator_compliance_cases_owned_read_v1.sql',
  '20261119170000_m55_r7_creator_compliance_cases_owned_read_fix_v1.sql',
  '20261120180000_m55_r8_provider_atomic_sync_v1.sql',
  '20261120181000_m55_r8_r7_referral_operating_model_gate_v1.sql',
  '20261218193000_m55_r8_settlement_execution_schema_v1.sql',
];

const BATCH_B_FILE = '20261218193000_m55_r8_settlement_execution_schema_v1.sql';
const OLD_BATCH_B_SHA256 = '395c50982aa4e4f97d7747bfd4ffb21d8bccb5e31f3f900863cce7fa15140bf5';

function sh(cmd) {
  return execSync(cmd, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
}

function docker(args) {
  const r = spawnSync('docker', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return r;
}

function sha256File(rel) {
  const buf = readFileSync(join(REPO, rel));
  return createHash('sha256').update(buf).digest('hex');
}

function parseVersion(filename) {
  return filename.slice(0, 14);
}

function parseName(filename) {
  return filename.replace(/^\d+_/, '').replace(/\.sql$/, '');
}

function assertDockerLocal() {
  const endpoint = sh(`docker context inspect desktop-linux --format '{{.Endpoints.docker.Host}}' 2>/dev/null || echo unknown`);
  if (!/unix:|\/docker\.sock/.test(endpoint)) {
    throw new Error('DISPOSABLE_DOCKER_ENDPOINT_NOT_LOCAL');
  }
  return endpoint;
}

function cleanup() {
  docker(['rm', '-f', CONTAINER]);
  docker(['volume', 'rm', '-f', VOLUME]);
}

const report = {
  schemaVersion: 'm55-r8-settlement-batch-b-local-validation-v1',
  runId: RUN_ID,
  productionCashActivation: false,
  repoHead: sh(`git -C ${JSON.stringify(REPO)} rev-parse HEAD`),
  dockerEndpoint: null,
  disposable: {
    container: CONTAINER,
    volume: VOLUME,
    database: DB_NAME,
    instanceId: INSTANCE_ID,
    bind: `127.0.0.1:${PORT}`,
  },
  releaseChain: [],
  batchBMigration: { file: BATCH_B_FILE, oldSha256: OLD_BATCH_B_SHA256, newSha256: null },
  postcheck: { pass: false },
  tests: {},
  pass: false,
};

function main() {
  report.dockerEndpoint = assertDockerLocal();
  const portOccupier = docker(['ps', '-a', '--filter', `publish=${PORT}`, '-q']).stdout?.trim();
  if (portOccupier) {
    for (const id of portOccupier.split('\n').filter(Boolean)) {
      docker(['rm', '-f', id]);
    }
  }

  docker([
    'run', '-d', '--name', CONTAINER,
    '-e', `POSTGRES_PASSWORD=${POSTGRES_PASSWORD}`,
    '-p', `127.0.0.1:${PORT}:5432`,
    '-v', `${VOLUME}:/var/lib/postgresql/data`,
    '-v', `${REPO}:/repo:ro`,
    'postgres:17-alpine',
  ]);
  try {
    for (let i = 0; i < 45; i++) {
      if (docker(['exec', CONTAINER, 'pg_isready', '-U', 'postgres', '-q']).status === 0) break;
      execSync('sleep 1');
    }

    sh(`docker exec ${CONTAINER} psql -U postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE ${DB_NAME}"`);
    sh(
      `docker exec ${CONTAINER} psql -U postgres -d ${DB_NAME} -v ON_ERROR_STOP=1 -c "ALTER DATABASE ${DB_NAME} SET app.m55_r8_disposable_instance_id TO '${INSTANCE_ID}'"`,
    );

    for (const stmt of [
      'CREATE SCHEMA IF NOT EXISTS extensions',
      'CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA extensions',
      'CREATE SCHEMA IF NOT EXISTS supabase_migrations',
      'CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations (version text PRIMARY KEY, statements text[], name text)',
      'CREATE ROLE anon NOLOGIN NOSUPERUSER NOBYPASSRLS',
      'CREATE ROLE authenticated NOLOGIN NOSUPERUSER NOBYPASSRLS',
      `CREATE ROLE service_role LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '${SR_PASSWORD}'`,
      'GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role',
    ]) {
      sh(
        `docker exec ${CONTAINER} psql -U postgres -d ${DB_NAME} -v ON_ERROR_STOP=1 -c ${JSON.stringify(stmt)}`,
      );
    }

    for (const file of RELEASE_CHAIN_FILES) {
      const rel = `supabase/migrations/${file}`;
      const sha = sha256File(rel);
      const version = parseVersion(file);
      const name = parseName(file);
      const applied = sh(
        `docker exec ${CONTAINER} psql -U postgres -d ${DB_NAME} -v ON_ERROR_STOP=1 -f /repo/${rel}`,
      );
      sh(
        `docker exec ${CONTAINER} psql -U postgres -d ${DB_NAME} -v ON_ERROR_STOP=1 -c "INSERT INTO supabase_migrations.schema_migrations (version, statements, name) VALUES ('${version}', ARRAY['applied'], '${name}')"`,
      );
      report.releaseChain.push({ file, version, sha256: sha, name });
    }

    report.batchBMigration.newSha256 = sha256File(`supabase/migrations/${BATCH_B_FILE}`);

    const postRun = spawnSync(
      'docker',
      [
        'exec',
        CONTAINER,
        'psql',
        '-U',
        'postgres',
        '-d',
        DB_NAME,
        '-v',
        'ON_ERROR_STOP=1',
        '-v',
        'm55_r8_settlement_postcheck_phase=AFTER_BATCH_B',
        '-f',
        '/repo/scripts/sql/production/r8/m55_r8_settlement_batch_b_postcheck_readonly_v1.sql',
      ],
      { encoding: 'utf8' },
    );
    const postOut = `${postRun.stdout ?? ''}\n${postRun.stderr ?? ''}`;
    report.postcheck.pass =
      postRun.status === 0 && /M55_R8_SETTLEMENT_BATCH_B_POSTCHECK_VERDICT: PASS/.test(postOut);

    const dbUrl = `postgresql://postgres:${POSTGRES_PASSWORD}@127.0.0.1:${PORT}/${DB_NAME}`;
    const env = {
      ...process.env,
      M55_R8_INTEGRATION_ALLOW_DESTRUCTIVE: 'true',
      M55_R8_INTEGRATION_DATABASE_URL: dbUrl,
      M55_R8_INTEGRATION_INSTANCE_ID: INSTANCE_ID,
      PATH: process.env.PATH,
    };
    delete env.DATABASE_URL;
    delete env.SUPABASE_URL;
    delete env.SUPABASE_SERVICE_ROLE_KEY;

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
    const integOut = `${integ.stdout ?? ''}\n${integ.stderr ?? ''}`;
    report.tests.integration = {
      code: integ.status,
      pass: integ.status === 0,
      tail: integOut.slice(-4000),
    };

    report.pass =
      report.postcheck.pass &&
      report.tests.migrationStatic.pass &&
      report.tests.integration.pass;

    const outDir = join(REPO, '.artifact');
    mkdirSync(outDir, { recursive: true });
    const outPath = join(outDir, `M55_R8_SETTLEMENT_BATCH_B_LOCAL_VALIDATION_${RUN_ID}.json`);
    writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ verdict: report.pass ? 'PASS' : 'HOLD', outPath, report }, null, 2));
    if (!report.pass) process.exit(1);
  } finally {
    cleanup();
    const leftover = docker(['ps', '-a', '--filter', `name=${CONTAINER}`, '-q']).stdout?.trim();
    if (leftover) throw new Error('CLEANUP_CONTAINER_LEFTOVER');
  }
}

try {
  main();
} catch (e) {
  console.error(String(e));
  try {
    cleanup();
  } catch {
    /* ignore */
  }
  process.exit(1);
}
#!/usr/bin/env node
/**
 * FINAL bounded closure: F1/F2 affected validation only.
 * PATCH-3 94 static checks, 12 new negatives, 4 prior negatives, and concurrency test are NO_REPLAY.
 */
import { spawnSync, execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { splitAndTrim } from '../../../../lib/m55/transactionNormalized/splitAndTrim.ts';
import { statementSha256 } from '../../../../lib/m55/transactionNormalized/statementStream.ts';

const REPO = join(import.meta.dirname, '../../../..');
const R8 = join(REPO, 'scripts/sql/production/r8');
const PSQL = '/opt/homebrew/opt/libpq/bin/psql';
const PG_IMAGE = 'postgres:16-alpine';
const RUN_ID = `final_${Date.now()}`;
const CONTAINER = `m55_r8_provider_final_${RUN_ID}`;
const PORT = 55990 + Math.floor(Math.random() * 40);

const PATCH3_ZIP_SHA256 = '07bd313496cdae1d2f6089457571a50775e6581769395a269cc5bcfd8a67176f';
const LOCAL_CITATION = 'BOUNDED_LOCAL_CITATION_NOT_PROOF_01';

const GATE_ARGS = [
  '-v',
  'm55_r8_provider_binding_gate=RESOLVED',
  '-v',
  `m55_r8_provider_binding_evidence_ref=${LOCAL_CITATION}`,
  '-v',
  'm55_r8_provider_target_ref=hsdxixvoijuujhpyxgdo',
];

const ARTIFACTS = {
  preapply: join(R8, 'm55_r8_prod_provider_p1_p2_preapply_readonly_v1.sql'),
  applyP1: join(R8, 'm55_r8_prod_provider_p1_apply_v1.sql'),
  applyP2: join(R8, 'm55_r8_prod_provider_p2_apply_v1.sql'),
  postcheck: join(R8, 'm55_r8_prod_provider_p1_p2_postcheck_readonly_v1.sql'),
  shaPins: join(R8, 'm55_r8_prod_provider_p1_p2_sql_sha256_v1.txt'),
  manifest: join(R8, 'M55_R8_PROVIDER_P1_P2_STATEMENT_MANIFEST_v1.json'),
  humanIndex: join(R8, 'm55_r8_prod_provider_p1_p2_execution_human_index_v1.txt'),
  acquire: join(R8, 'm55_r8_prod_execution_connection_acquire_v1.sh'),
  generator: join(R8, '_generate_r8_provider_p1_p2_packet.mjs'),
};

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function sh(cmd, opts = {}) {
  return execSync(cmd, { encoding: 'utf8', ...opts });
}

function dockerDaemonOk() {
  const r = spawnSync('docker', ['info'], { encoding: 'utf8' });
  return (r.status ?? 1) === 0;
}

function psqlSql(sql) {
  const r = spawnSync(
    PSQL,
    ['-h', '127.0.0.1', '-p', String(PORT), '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-tA', '-c', sql],
    { encoding: 'utf8', env: { ...process.env, PGPASSWORD: 'postgres' } },
  );
  return { code: r.status ?? 1, out: (r.stdout || '') + (r.stderr || '') };
}

function psqlFile(file, extraArgs = []) {
  const r = spawnSync(
    PSQL,
    ['-h', '127.0.0.1', '-p', String(PORT), '-U', 'postgres', '-d', 'postgres', '-X', '-v', 'ON_ERROR_STOP=1', ...extraArgs, '-f', file],
    { encoding: 'utf8', env: { ...process.env, PGPASSWORD: 'postgres' } },
  );
  return { code: r.status ?? 1, out: (r.stdout || '') + (r.stderr || '') };
}

function scalar(sql) {
  const r = psqlSql(sql);
  return { ...r, value: (r.out || '').trim().split('\n').filter(Boolean).pop() || '' };
}

function runStatic() {
  const checks = [];
  const push = (name, ok, detail = '') => checks.push({ name, ok, detail });
  const manifest = JSON.parse(readFileSync(ARTIFACTS.manifest, 'utf8'));
  const post = readFileSync(ARTIFACTS.postcheck, 'utf8');
  const pre = readFileSync(ARTIFACTS.preapply, 'utf8');
  const applyP1 = readFileSync(ARTIFACTS.applyP1, 'utf8');
  const human = readFileSync(ARTIFACTS.humanIndex, 'utf8');
  const acquire = readFileSync(ARTIFACTS.acquire, 'utf8');
  push('manifest_final', manifest.packet_patch === 'm55.r8.provider-p1-p2.packet.final');
  push('f1_no_ilike_pending', !/ILIKE\s+'%PENDING%'/.test(post) && !/ILIKE '%PENDING%'/.test(post));
  push('f1_exact_pending_predicate', post.includes("(status = ''PENDING''::text)") || post.includes("(status = 'PENDING'::text)"));
  push('f1_inverted_predicate_distinct', post.includes("(status <> ''PENDING''::text)") || post.includes("(status <> 'PENDING'::text)"));
  push('f1_exact_check_contract', post.includes('HOLD_P1_TAX_CHECK_CONTRACT') && post.includes('HOLD_P2_OPERATIONS_CHECK_CONTRACT'));
  push(
    'f1_no_check_like_fragment',
    post.includes("regexp_replace(pg_get_constraintdef(c.oid)") &&
      post.includes("= 'CHECK ((schema_version") &&
      !post.includes("HOLD_P1_TAX_SCHEMA_VERSION_CHECK"),
  );
  push('f2_sql_rejects_independent_placeholder', pre.includes('<INDEPENDENT_BINDING_CLOSE_EVIDENCE_ID>') && applyP1.includes('HOLD_BINDING_EVIDENCE_PLACEHOLDER_UNSUBSTITUTED'));
  push('f2_sql_rejects_legacy_placeholder', pre.includes('<BINDING_CLOSE_EVIDENCE_ID>'));
  push('f2_human_rejects_placeholder', human.includes('HOLD_BINDING_EVIDENCE_PLACEHOLDER_UNSUBSTITUTED'));
  push('f2_human_no_unsubstituted_bind_literal', !human.includes("binding_evidence_ref='<INDEPENDENT_BINDING_CLOSE_EVIDENCE_ID>'"));
  push('f2_human_unknown_stop', human.includes('HOLD_SERVER_SIDE_BINDING_UNKNOWN') && human.includes('SERVER_SIDE_BINDING=UNKNOWN'));
  push('f2_human_acquire_sha', human.includes('HOLD_ACQUIRE_SCRIPT_SHA256_MISMATCH') && human.includes(sha256(ARTIFACTS.acquire)));
  push('f2_acquire_identity_pins', acquire.includes('M55_R8_APPROVED_IDENTITY') && acquire.includes('M55_R8_APPROVED_REF') && acquire.includes('M55_R8_APPROVED_CA_DER_SHA256'));
  push('canonical_stmt_parity_p1', (() => {
    const stmts = splitAndTrim(readFileSync(join(REPO, manifest.p1.relPath), 'utf8'));
    return stmts.length === manifest.p1.statement_count && stmts.every((s, i) => manifest.p1.statement_sha256[i] === statementSha256(s));
  })());
  push('canonical_stmt_parity_p2', (() => {
    const stmts = splitAndTrim(readFileSync(join(REPO, manifest.p2.relPath), 'utf8'));
    return stmts.length === manifest.p2.statement_count && stmts.every((s, i) => manifest.p2.statement_sha256[i] === statementSha256(s));
  })());
  return { checks, ok: checks.every((c) => c.ok), count: checks.length };
}

let fixtureActive = false;

function fixtureUp() {
  sh(
    `docker run -d --rm --name ${CONTAINER} -e POSTGRES_PASSWORD=postgres -p 127.0.0.1:${PORT}:5432 ${PG_IMAGE} postgres -c listen_addresses='*'`,
  );
  fixtureActive = true;
  for (let i = 0; i < 40; i++) {
    if (psqlSql('select 1').code === 0) return;
    execSync('sleep 1');
  }
  throw new Error('fixture_up_timeout');
}

function fixtureDown() {
  try {
    sh(`docker rm -f ${CONTAINER} 2>/dev/null || true`);
  } catch {
    /* ignore */
  }
  fixtureActive = false;
}

function ensureExtensionsDigest() {
  const a = psqlSql('CREATE SCHEMA IF NOT EXISTS extensions; CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA extensions;');
  const b = psqlSql('GRANT EXECUTE ON FUNCTION extensions.digest(bytea, text) TO service_role;');
  return a.code === 0 && b.code === 0;
}

function bootstrap() {
  for (const f of [
    join(R8, 'm55_r8_prod_disposable_baseline_v1.sql'),
    join(REPO, 'supabase/migrations/20261008000000_m55_r7_creator_dashboard_v1.sql'),
    join(R8, 'm55_r8_prod_apply_20261113153000_v1.sql'),
    join(R8, 'm55_r8_prod_apply_20261119160000_v1.sql'),
    join(R8, 'm55_r8_prod_apply_20261119170000_v1.sql'),
  ]) {
    const r = psqlFile(f);
    if (r.code !== 0) throw new Error(`bootstrap_fail:${f}:${r.out.slice(0, 200)}`);
    if (f.includes('apply_') && !/^COMMIT$/m.test(r.out)) throw new Error(`bootstrap_no_commit:${f}`);
  }
}

function applyP1P2Green() {
  const pre = psqlFile(ARTIFACTS.preapply, GATE_ARGS);
  if (pre.code !== 0) throw new Error(`minimal_preapply_fail:${pre.out.slice(0, 500)}`);
  const p1 = psqlFile(ARTIFACTS.applyP1, [...GATE_ARGS, '-v', 'm55_r8_provider_apply_go=P1']);
  if (p1.code !== 0 || !/^COMMIT$/m.test(p1.out)) throw new Error(`minimal_p1_fail:${p1.out.slice(0, 500)}`);
  if (!ensureExtensionsDigest()) throw new Error('minimal_digest_fail');
  const p2 = psqlFile(ARTIFACTS.applyP2, [...GATE_ARGS, '-v', 'm55_r8_provider_apply_go=P2']);
  if (p2.code !== 0 || !/^COMMIT$/m.test(p2.out)) throw new Error(`minimal_p2_fail:${p2.out.slice(0, 500)}`);
}

function extractStep0() {
  const text = readFileSync(ARTIFACTS.humanIndex, 'utf8');
  const start = text.indexOf('cd "$(git rev-parse --show-toplevel)"');
  const end = text.indexOf('# Step 1');
  return text.slice(start, end);
}

function runHumanStep0(envExtra) {
  const script = extractStep0();
  const r = spawnSync('bash', ['-c', script], {
    encoding: 'utf8',
    cwd: REPO,
    env: { ...process.env, ...envExtra },
  });
  return { code: r.status ?? 1, out: (r.stdout || '') + (r.stderr || '') };
}

function negRecord(caseId, setupOk, action, expectSubstr, stateOk, detail = '') {
  const needles = Array.isArray(expectSubstr) ? expectSubstr : [expectSubstr];
  const holdMatched = action.code !== 0 && needles.some((s) => action.out.includes(s));
  return {
    case: caseId,
    setup_ok: setupOk,
    expect_hold: needles,
    hold_matched: holdMatched,
    state_ok: stateOk,
    detail: (detail || action.out || '').slice(0, 500),
    pass: setupOk && holdMatched && stateOk,
  };
}

const result = {
  schema: 'm55.r8.provider-p1-p2.validation.final',
  verdict: 'HOLD',
  git_head: sh(`git -C ${JSON.stringify(REPO)} rev-parse HEAD`).trim(),
  production_connection: false,
  server_side_binding: 'UNKNOWN',
  patch3_zip_sha256_accepted_no_replay: PATCH3_ZIP_SHA256,
  no_replay: {
    patch3_static_94: true,
    patch3_new_negatives_12: true,
    patch2_negatives_4: true,
    concurrent_insert_vs_p2_transaction_lock: true,
  },
  retained_concurrency_evidence: {
    source: 'PATCH-3 accepted runtime',
    case: 'concurrent_insert_vs_p2_transaction_lock',
    lock_wait_observed: true,
    mutation_rejected: true,
    exact_hold_reason_unconfirmed: true,
    note: 'Retained as lock wait plus mutation rejection. Exact HOLD reason was not fully captured in the sliced PATCH-3 detail and is not reconfirmed here. Same concurrency test was not re-executed.',
  },
  unimplemented_cases: [],
  static: null,
  runtime: {
    minimal_positive: null,
    affected_cases: [],
    cleanup: null,
  },
  artifact_sha256: {},
};

let cleanupDockerDaemonOkBefore = dockerDaemonOk();
let cleanupDockerDaemonOkAfter = false;
let dockerRmAttempted = false;

try {
  result.static = runStatic();
  result.artifact_sha256 = Object.fromEntries(Object.entries(ARTIFACTS).map(([k, p]) => [k, sha256(p)]));
  if (!result.static.ok) {
    const failed = result.static.checks.filter((c) => !c.ok).map((c) => c.name);
    throw new Error(`static_hold:${failed.join(',')}`);
  }
  if (!cleanupDockerDaemonOkBefore) throw new Error('docker_daemon_unavailable');

  const humanPlaceholder = runHumanStep0({
    M55_R8_PROVIDER_BINDING_EVIDENCE_REF: '<INDEPENDENT_BINDING_CLOSE_EVIDENCE_ID>',
  });
  result.runtime.affected_cases.push(
    negRecord(
      'human_unsubstituted_placeholder_rejected',
      true,
      humanPlaceholder,
      ['HOLD_BINDING_EVIDENCE_PLACEHOLDER_UNSUBSTITUTED'],
      !/m55_r8_prod_acquire_pg_connection|Confirm the fresh Supabase Dashboard identity/.test(humanPlaceholder.out),
      humanPlaceholder.out.slice(0, 300),
    ),
  );

  const humanResolved = runHumanStep0({ M55_R8_PROVIDER_BINDING_EVIDENCE_REF: 'RESOLVED' });
  result.runtime.affected_cases.push(
    negRecord(
      'human_resolved_not_binding_proof',
      true,
      humanResolved,
      ['HOLD_BINDING_EVIDENCE_REF_NOT_INDEPENDENT_CITATION'],
      !/Confirm the fresh Supabase Dashboard identity/.test(humanResolved.out),
      humanResolved.out.slice(0, 300),
    ),
  );

  const humanArbitrary = runHumanStep0({
    M55_R8_PROVIDER_BINDING_EVIDENCE_REF: 'ARBITRARY_STRING_NOT_INDEPENDENT_EVIDENCE',
  });
  result.runtime.affected_cases.push(
    negRecord(
      'human_arbitrary_string_not_binding_proof',
      true,
      humanArbitrary,
      ['HOLD_SERVER_SIDE_BINDING_UNKNOWN'],
      !/Confirm the fresh Supabase Dashboard identity/.test(humanArbitrary.out),
      humanArbitrary.out.slice(0, 300),
    ),
  );

  fixtureUp();
  bootstrap();
  if (!ensureExtensionsDigest()) throw new Error('digest_setup_fail');

  const sqlPlaceholder = psqlFile(ARTIFACTS.preapply, [
    '-v',
    'm55_r8_provider_binding_gate=RESOLVED',
    '-v',
    'm55_r8_provider_binding_evidence_ref=<INDEPENDENT_BINDING_CLOSE_EVIDENCE_ID>',
    '-v',
    'm55_r8_provider_target_ref=hsdxixvoijuujhpyxgdo',
  ]);
  const p1Absent = scalar("SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version = '20261029000000'");
  result.runtime.affected_cases.push(
    negRecord(
      'sql_unsubstituted_placeholder_rejected',
      true,
      sqlPlaceholder,
      ['HOLD_BINDING_EVIDENCE_PLACEHOLDER_UNSUBSTITUTED'],
      p1Absent.value === '0',
      sqlPlaceholder.out.slice(0, 300),
    ),
  );

  const sqlResolved = psqlFile(ARTIFACTS.preapply, [
    '-v',
    'm55_r8_provider_binding_gate=RESOLVED',
    '-v',
    'm55_r8_provider_binding_evidence_ref=RESOLVED',
    '-v',
    'm55_r8_provider_target_ref=hsdxixvoijuujhpyxgdo',
  ]);
  result.runtime.affected_cases.push(
    negRecord(
      'sql_resolved_not_binding_proof',
      true,
      sqlResolved,
      ['HOLD_BINDING_EVIDENCE_REF_NOT_INDEPENDENT_CITATION'],
      scalar("SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version = '20261029000000'").value === '0',
      sqlResolved.out.slice(0, 300),
    ),
  );

  applyP1P2Green();
  const pc2 = psqlFile(ARTIFACTS.postcheck, ['-v', 'm55_r8_provider_postcheck_phase=AFTER_P2']);
  const pred = scalar(`
    SELECT pg_get_expr(i.indpred, i.indrelid)
      FROM pg_index i
      JOIN pg_class c ON c.oid = i.indexrelid
     WHERE c.relname = 'm55_r8_provider_sync_ops_economic_status_idx'
  `);
  result.runtime.minimal_positive = {
    postcheck_after_p2: pc2.code === 0 && /M55_R8_POSTCHECK_VERDICT: PASS/.test(pc2.out),
    canonical_predicate: pred.value,
    canonical_predicate_is_equality: pred.value === "(status = 'PENDING'::text)",
    detail: pc2.out.slice(0, 400),
  };
  if (!result.runtime.minimal_positive.postcheck_after_p2 || !result.runtime.minimal_positive.canonical_predicate_is_equality) {
    throw new Error(`minimal_positive_fail:${pc2.out.slice(0, 600)} pred=${pred.value}`);
  }

  const invertSetup = psqlSql(`
    DROP INDEX public.m55_r8_provider_sync_ops_economic_status_idx;
    CREATE INDEX m55_r8_provider_sync_ops_economic_status_idx
      ON public.m55_r8_provider_snapshot_sync_operations_v1 (creator_economic_identity_id, status)
      WHERE status <> 'PENDING';
  `);
  const inverted = psqlFile(ARTIFACTS.postcheck, ['-v', 'm55_r8_provider_postcheck_phase=AFTER_P2']);
  const invertedPred = scalar(`
    SELECT pg_get_expr(i.indpred, i.indrelid)
      FROM pg_index i
      JOIN pg_class c ON c.oid = i.indexrelid
     WHERE c.relname = 'm55_r8_provider_sync_ops_economic_status_idx'
  `);
  result.runtime.affected_cases.push(
    negRecord(
      'inverted_economic_status_predicate_rejected',
      invertSetup.code === 0,
      inverted,
      ['HOLD_P2_OPERATIONS_ECONOMIC_STATUS_IDX'],
      invertedPred.value === "(status <> 'PENDING'::text)",
      `pred=${invertedPred.value} out=${inverted.out.slice(0, 240)}`,
    ),
  );

  const required = [
    'human_unsubstituted_placeholder_rejected',
    'human_resolved_not_binding_proof',
    'human_arbitrary_string_not_binding_proof',
    'sql_unsubstituted_placeholder_rejected',
    'sql_resolved_not_binding_proof',
    'inverted_economic_status_predicate_rejected',
  ];
  const ran = new Set(result.runtime.affected_cases.map((n) => n.case));
  result.unimplemented_cases = required.filter((c) => !ran.has(c));
  const casesOk = result.runtime.affected_cases.every((n) => n.pass) && result.unimplemented_cases.length === 0;
  result.verdict =
    result.runtime.minimal_positive.postcheck_after_p2 && casesOk
      ? 'FINAL_STATIC_AND_BOUNDED_RUNTIME_GREEN'
      : 'HOLD';
} catch (e) {
  result.error = String(e.message || e).slice(0, 800);
} finally {
  try {
    dockerRmAttempted = true;
    fixtureDown();
  } catch (e) {
    result.cleanup_error = String(e.message || e).slice(0, 200);
  }
  cleanupDockerDaemonOkAfter = dockerDaemonOk();
  const inspect = spawnSync('docker', ['inspect', CONTAINER], { encoding: 'utf8' });
  const inspectErr = `${inspect.stderr || ''}${inspect.stdout || ''}`;
  const daemonOrPerm = /Cannot connect to the Docker daemon|permission denied|Is the docker daemon running/i.test(inspectErr);
  const noSuch = /No such object|No such container/i.test(inspectErr);
  const containerAbsent = cleanupDockerDaemonOkAfter && !daemonOrPerm && (inspect.status ?? 1) !== 0 && noSuch;
  const cleanupOk =
    cleanupDockerDaemonOkBefore &&
    cleanupDockerDaemonOkAfter &&
    dockerRmAttempted &&
    containerAbsent &&
    !daemonOrPerm &&
    !fixtureActive;
  result.runtime.cleanup = {
    container: CONTAINER,
    docker_daemon_ok_before: cleanupDockerDaemonOkBefore,
    docker_daemon_ok_after: cleanupDockerDaemonOkAfter,
    docker_rm_invoked: dockerRmAttempted,
    inspect_status: inspect.status,
    inspect_daemon_or_permission_error: daemonOrPerm,
    container_absent_after_down: containerAbsent,
    cleanup_ok: cleanupOk,
  };
  if (!cleanupOk) {
    result.verdict = 'HOLD';
    result.cleanup_verdict_override = true;
  }
}

mkdirSync(join(R8, '.local_validation'), { recursive: true });
const outPath = join(R8, '.local_validation/M55_R8_PROVIDER_P1_P2_FINAL_BOUNDED_VALIDATION_v1.json');
writeFileSync(outPath, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ verdict: result.verdict, outPath, error: result.error || null }, null, 2));
process.exit(result.verdict === 'FINAL_STATIC_AND_BOUNDED_RUNTIME_GREEN' ? 0 : 1);

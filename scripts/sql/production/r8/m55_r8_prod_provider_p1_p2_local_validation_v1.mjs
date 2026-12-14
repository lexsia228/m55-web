#!/usr/bin/env node
/**
 * Binding-close consumption affected validation only.
 * SQL regeneration, DB/psql, Production HTTP, and prior GREEN replay are out of scope.
 */
import { spawnSync, execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const REPO = join(import.meta.dirname, '../../../..');
const R8 = join(REPO, 'scripts/sql/production/r8');

const PRESERVED = {
  preapply: ['m55_r8_prod_provider_p1_p2_preapply_readonly_v1.sql', '002d1521abf03ef755edcd206ce239762115646d6bc21d4c4f83ab9e1c9aa63b'],
  applyP1: ['m55_r8_prod_provider_p1_apply_v1.sql', '70a2ce0ff673d31be4bd5a2e7859ab09a50b719653840e3bd3eb721e090165ab'],
  applyP2: ['m55_r8_prod_provider_p2_apply_v1.sql', 'd797065916815daafb3139e8fd001e82ceb7325999449189e9ea385e50a958d6'],
  postcheck: ['m55_r8_prod_provider_p1_p2_postcheck_readonly_v1.sql', '41ead558d2ee83ec70641449f71760d379793a80d98854bfec6024c39a4e03f5'],
  shaPins: ['m55_r8_prod_provider_p1_p2_sql_sha256_v1.txt', 'ca2324f7abcd9a8243cc36e2975b0babfee18d6d83c748b2556b65d611d0ad70'],
  manifest: ['M55_R8_PROVIDER_P1_P2_STATEMENT_MANIFEST_v1.json', 'c7bce237bc8111c703c76d457b6cafc4ea72ed2c2391245b2a2b700314c98641'],
};

const ACQUIRE_SHA = 'aaa1bc2b65faae664ad246c8fb1d62c00066c8e6dafbfa25a190d0fbf3a829e6';
const CITATION = 'M55_R8_BINDING_CLOSE_dpl_6qjkR9SVoPUki24ujDUFBABGtZru';
const CLOSE = {
  M55_R8_PROVIDER_BINDING_EVIDENCE_REF: CITATION,
  M55_R8_BINDING_CLOSE_DEPLOYMENT_ID: 'dpl_6qjkR9SVoPUki24ujDUFBABGtZru',
  M55_R8_BINDING_CLOSE_COMMIT: '11b086fc8d5466ea11435c746171b73de0515355',
  M55_R8_BINDING_CLOSE_HOSTNAME: 'm55-webv2-9nffj6uae-m55-official.vercel.app',
  M55_R8_BINDING_CLOSE_CANONICAL_ALIAS: 'm-55.jp',
  M55_R8_BINDING_CLOSE_VERCEL_TEAM: 'm55-official',
  M55_R8_BINDING_CLOSE_VERCEL_PROJECT: 'm55-webv2',
  M55_R8_BINDING_CLOSE_VERCEL_PROJECT_ID: 'prj_xV9X6WGhIkBoowsrak8qQPJVJJbX',
  M55_R8_BINDING_CLOSE_ENVIRONMENT: 'production',
  M55_R8_BINDING_CLOSE_BRANCH: 'main',
  M55_R8_BINDING_CLOSE_SUPABASE_REF: 'hsdxixvoijuujhpyxgdo',
  M55_R8_BINDING_CLOSE_SOURCE_IDENTITY: 'GREEN',
  M55_R8_BINDING_CLOSE_PREFLIGHT: 'GREEN',
  M55_R8_BINDING_CLOSE_PRODUCTION_IDENTITY_EXACT: 'true',
  M55_R8_BINDING_CLOSE_SUPABASE_URL_EXACT: 'true',
  M55_R8_BINDING_CLOSE_CREDENTIAL_EXACT: 'true',
  M55_R8_BINDING_CLOSE_EXIT_CODE: '0',
  M55_R8_BINDING_CLOSE_CREDENTIAL_KIND: 'LEGACY_SERVICE_ROLE',
  M55_R8_BINDING_CLOSE_PROVENANCE: 'HUMAN_TERMINAL_ACTUAL_EXECUTION_GPT_SCREENSHOT_GITHUB_VERCEL_IDENTITY',
  M55_R8_FRESH_BINDING_DEPLOYMENT_ID: 'dpl_6qjkR9SVoPUki24ujDUFBABGtZru',
  M55_R8_FRESH_BINDING_COMMIT: '11b086fc8d5466ea11435c746171b73de0515355',
  M55_R8_FRESH_BINDING_HOSTNAME: 'm55-webv2-9nffj6uae-m55-official.vercel.app',
  M55_R8_FRESH_BINDING_CANONICAL_ALIAS: 'm-55.jp',
  M55_R8_FRESH_BINDING_VERCEL_TEAM: 'm55-official',
  M55_R8_FRESH_BINDING_VERCEL_PROJECT: 'm55-webv2',
  M55_R8_FRESH_BINDING_VERCEL_PROJECT_ID: 'prj_xV9X6WGhIkBoowsrak8qQPJVJJbX',
  M55_R8_FRESH_BINDING_ENVIRONMENT: 'production',
  M55_R8_FRESH_BINDING_BRANCH: 'main',
  M55_R8_FRESH_BINDING_SUPABASE_REF: 'hsdxixvoijuujhpyxgdo',
  M55_R8_PROVIDER_PRODUCTION_STEP_GO: 'STEP_0_PREAPPLY',
};

const BINDING_ENV_KEYS = Object.keys(CLOSE);
const STEP_MARKERS = [
  ['# Step 0 (readonly preapply):', '# Step 1', 'STEP_0_PREAPPLY'],
  ['# Step 1 (mutate P1 — separate Human apply GO):', '# Step 2', 'STEP_1_P1_APPLY'],
  ['# Step 2 (readonly AFTER_P1):', '# Step 3', 'STEP_2_AFTER_P1'],
  ['# Step 3 (mutate P2 — separate Human apply GO):', '# Step 4', 'STEP_3_P2_APPLY'],
  ['# Step 4 (readonly AFTER_P2):', '# Bounded local validation:', 'STEP_4_AFTER_P2'],
];

const ARTIFACTS = {
  preapply: join(R8, PRESERVED.preapply[0]),
  applyP1: join(R8, PRESERVED.applyP1[0]),
  applyP2: join(R8, PRESERVED.applyP2[0]),
  postcheck: join(R8, PRESERVED.postcheck[0]),
  shaPins: join(R8, PRESERVED.shaPins[0]),
  manifest: join(R8, PRESERVED.manifest[0]),
  humanIndex: join(R8, 'm55_r8_prod_provider_p1_p2_execution_human_index_v1.txt'),
  acquire: join(R8, 'm55_r8_prod_execution_connection_acquire_v1.sh'),
  generator: join(R8, '_generate_r8_provider_p1_p2_packet.mjs'),
  validation: join(R8, 'm55_r8_prod_provider_p1_p2_local_validation_v1.mjs'),
};

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function isolatedEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const key of BINDING_ENV_KEYS) {
    if (!(key in extra)) delete env[key];
  }
  return env;
}

function extractStepSlice(text, startMarker, endMarker) {
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker, start + startMarker.length);
  if (start < 0 || end < 0) throw new Error(`step_slice_missing:${startMarker}`);
  const body = text.slice(start, end);
  const cd = body.indexOf('cd "$(git rev-parse --show-toplevel)"');
  const sqlBase = body.indexOf('SQL_BASE=');
  if (cd < 0 || sqlBase < 0) throw new Error(`step_gate_bounds_missing:${startMarker}`);
  return `${body.slice(cd, sqlBase)}\nexit 0\n`;
}

function runSlice(script, extra) {
  const r = spawnSync('bash', ['-c', script], {
    encoding: 'utf8',
    cwd: REPO,
    env: isolatedEnv(extra),
  });
  return { code: r.status ?? 1, out: `${r.stdout || ''}${r.stderr || ''}` };
}

function negRecord(caseId, action, expectSubstr) {
  const needles = Array.isArray(expectSubstr) ? expectSubstr : [expectSubstr];
  const holdMatched = action.code !== 0 && needles.some((s) => action.out.includes(s));
  const stoppedBeforeAcquire = !/m55_r8_prod_acquire_pg_connection|Confirm the fresh Supabase Dashboard identity|SQL_BASE=/.test(action.out);
  return {
    case: caseId,
    expect_hold: needles,
    hold_matched: holdMatched,
    stopped_before_acquire: stoppedBeforeAcquire,
    detail: (action.out || '').slice(0, 400),
    pass: holdMatched && stoppedBeforeAcquire,
  };
}

function posRecord(caseId, action) {
  return {
    case: caseId,
    consumed: action.code === 0 && action.out.includes('BINDING_CLOSE_CONSUMED'),
    stopped_before_acquire: !/m55_r8_prod_acquire_pg_connection|Confirm the fresh Supabase Dashboard identity|SQL_BASE=/.test(action.out),
    detail: (action.out || '').slice(0, 400),
    pass: action.code === 0 && action.out.includes('BINDING_CLOSE_CONSUMED') && !/HOLD_/.test(action.out),
  };
}

function secretHits(text) {
  const patterns = [
    /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/,
    /sb_secret_[A-Za-z0-9]+/,
    /service_role["'\s:=]+[A-Za-z0-9._-]{20,}/i,
    /SUPABASE_SERVICE_ROLE_KEY\s*=\s*['"][^'"]+['"]/,
    /postgres:\/\/[^:\s]+:[^@\s]+@/i,
    /BEGIN (RSA |OPENSSH )?PRIVATE KEY/,
  ];
  return patterns.filter((re) => re.test(text)).map((re) => String(re));
}

const result = {
  schema: 'm55.r8.provider-p1-p2.validation.binding-close-consumption',
  verdict: 'HOLD',
  git_head: execSync(`git -C ${JSON.stringify(REPO)} rev-parse HEAD`, { encoding: 'utf8' }).trim(),
  production_connection: false,
  db_or_psql: false,
  production_http: false,
  sql_regenerated: false,
  no_replay: {
    patch3_static_94: true,
    patch3_new_negatives_12: true,
    patch2_negatives_4: true,
    concurrent_insert_vs_p2_transaction_lock: true,
    prior_sql_runtime_green: true,
  },
  static: null,
  runtime: { affected_cases: [], positive: null },
  unimplemented_cases: [],
  artifact_sha256: {},
  secret_hits: {},
};

try {
  const human = readFileSync(ARTIFACTS.humanIndex, 'utf8');
  const generator = readFileSync(ARTIFACTS.generator, 'utf8');
  const checks = [];
  const push = (name, ok, detail = '') => checks.push({ name, ok, detail });

  for (const [key, [name, expected]] of Object.entries(PRESERVED)) {
    const actual = sha256(ARTIFACTS[key]);
    push(`preserved_${key}`, actual === expected, actual);
  }
  push('acquire_sha_pin', sha256(ARTIFACTS.acquire) === ACQUIRE_SHA);
  push('human_unknown_stop_removed', !human.includes('HOLD_SERVER_SIDE_BINDING_UNKNOWN') && !human.includes('SERVER_SIDE_BINDING=UNKNOWN'));
  push('generator_unknown_stop_removed', !generator.includes('HOLD_SERVER_SIDE_BINDING_UNKNOWN') && !generator.includes('SERVER_SIDE_BINDING remains UNKNOWN'));
  push('human_citation_pin', human.includes(CITATION) && human.split(CITATION).length - 1 === 5);
  push('generator_citation_pin', generator.includes(CITATION));
  push('binding_time_commit_pin', human.includes("11b086fc8d5466ea11435c746171b73de0515355") && generator.includes("11b086fc8d5466ea11435c746171b73de0515355"));
  push('fresh_main_not_substituted_as_close_commit', !human.includes("M55_R8_BINDING_CLOSE_COMMIT\" != 'fff0cdc283093533ae2ee3ab1dae931ad7def1ef'"));
  push('consumption_not_preapply_approval', human.includes('Binding close consumption is not Production preapply or apply approval.') && generator.includes('Binding close consumption is not Production preapply or apply approval.'));
  push('human_step_go_pins', STEP_MARKERS.every(([, , stepGo]) => human.includes(`M55_R8_PROVIDER_PRODUCTION_STEP_GO" != '${stepGo}'`)));
  push('generator_step_go_pins', ['STEP_0_PREAPPLY', 'STEP_1_P1_APPLY', 'STEP_2_AFTER_P1', 'STEP_3_P2_APPLY', 'STEP_4_AFTER_P2'].every((s) => generator.includes(`stepGo: '${s}'`)));
  push('human_generator_consumed_marker', (human.match(/BINDING_CLOSE_CONSUMED/g) || []).length === 5 && generator.includes("printf 'BINDING_CLOSE_CONSUMED\\\\n'"));
  push('self_declared_boolean_rejected_path', human.includes('self-declared booleans are not binding proof'));
  result.static = { checks, ok: checks.every((c) => c.ok), count: checks.length };
  result.artifact_sha256 = Object.fromEntries(Object.entries(ARTIFACTS).map(([k, p]) => [k, sha256(p)]));
  result.secret_hits = Object.fromEntries(
    Object.entries(ARTIFACTS)
      .filter(([k]) => k !== 'acquire')
      .map(([k, p]) => [k, secretHits(readFileSync(p, 'utf8'))]),
  );
  if (!result.static.ok) {
    throw new Error(`static_hold:${result.static.checks.filter((c) => !c.ok).map((c) => c.name).join(',')}`);
  }
  if (Object.values(result.secret_hits).some((hits) => hits.length > 0)) {
    throw new Error('secret_hits_present');
  }

  const step0 = extractStepSlice(human, STEP_MARKERS[0][0], STEP_MARKERS[0][1]);

  result.runtime.affected_cases.push(
    negRecord('missing_evidence', runSlice(step0, {}), 'HOLD_BINDING_EVIDENCE_REF_UNSET'),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'arbitrary_citation',
      runSlice(step0, { ...CLOSE, M55_R8_PROVIDER_BINDING_EVIDENCE_REF: 'ARBITRARY_STRING_NOT_INDEPENDENT_EVIDENCE' }),
      'HOLD_BINDING_EVIDENCE_REF_NOT_INDEPENDENT_CITATION',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'resolved_only',
      runSlice(step0, { M55_R8_PROVIDER_BINDING_EVIDENCE_REF: 'RESOLVED' }),
      'HOLD_BINDING_EVIDENCE_REF_NOT_INDEPENDENT_CITATION',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'citation_without_structured_close',
      runSlice(step0, { M55_R8_PROVIDER_BINDING_EVIDENCE_REF: CITATION }),
      'HOLD_BINDING_CLOSE_EVIDENCE_MISSING',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'deployment_mismatch',
      runSlice(step0, {
        ...CLOSE,
        M55_R8_BINDING_CLOSE_DEPLOYMENT_ID: 'dpl_wrongDeploymentIdentity01',
        M55_R8_FRESH_BINDING_DEPLOYMENT_ID: 'dpl_wrongDeploymentIdentity01',
      }),
      'HOLD_BINDING_CLOSE_EVIDENCE_MISMATCH',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'commit_mismatch',
      runSlice(step0, {
        ...CLOSE,
        M55_R8_BINDING_CLOSE_COMMIT: 'ffffffffffffffffffffffffffffffffffffffff',
        M55_R8_FRESH_BINDING_COMMIT: 'ffffffffffffffffffffffffffffffffffffffff',
      }),
      'HOLD_BINDING_CLOSE_EVIDENCE_MISMATCH',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'project_ref_mismatch',
      runSlice(step0, {
        ...CLOSE,
        M55_R8_BINDING_CLOSE_SUPABASE_REF: 'wrongprojectrefvalue01',
        M55_R8_FRESH_BINDING_SUPABASE_REF: 'wrongprojectrefvalue01',
      }),
      'HOLD_BINDING_CLOSE_EVIDENCE_MISMATCH',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'preview_production_mix',
      runSlice(step0, {
        ...CLOSE,
        M55_R8_BINDING_CLOSE_ENVIRONMENT: 'preview',
        M55_R8_FRESH_BINDING_ENVIRONMENT: 'preview',
      }),
      'HOLD_BINDING_CLOSE_EVIDENCE_MISMATCH',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'result_flag_false',
      runSlice(step0, { ...CLOSE, M55_R8_BINDING_CLOSE_CREDENTIAL_EXACT: 'false' }),
      'HOLD_BINDING_CLOSE_RESULT_NOT_GREEN',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'exit_code_nonzero',
      runSlice(step0, { ...CLOSE, M55_R8_BINDING_CLOSE_EXIT_CODE: '1' }),
      'HOLD_BINDING_CLOSE_RESULT_NOT_GREEN',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'unconfirmed_fresh_identity',
      runSlice(step0, Object.fromEntries(Object.entries(CLOSE).filter(([k]) => !k.startsWith('M55_R8_FRESH_BINDING_')))),
      'HOLD_FRESH_IDENTITY_UNCONFIRMED',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'missing_production_step_go',
      runSlice(step0, Object.fromEntries(Object.entries(CLOSE).filter(([k]) => k !== 'M55_R8_PROVIDER_PRODUCTION_STEP_GO'))),
      'HOLD_PRODUCTION_STEP_GO_MISSING',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'self_declared_true_not_proof',
      runSlice(step0, { M55_R8_PROVIDER_BINDING_EVIDENCE_REF: 'TRUE' }),
      'HOLD_BINDING_EVIDENCE_REF_NOT_INDEPENDENT_CITATION',
    ),
  );

  result.runtime.positive = posRecord('accepted_human_close', runSlice(step0, CLOSE));

  const laterSteps = STEP_MARKERS.slice(1).map(([start, end, stepGo]) => {
    const slice = extractStepSlice(human, start, end);
    const okGo = posRecord(`${stepGo}_accepted_close`, runSlice(slice, { ...CLOSE, M55_R8_PROVIDER_PRODUCTION_STEP_GO: stepGo }));
    const wrongGo = negRecord(
      `${stepGo}_rejects_step0_go`,
      runSlice(slice, CLOSE),
      'HOLD_PRODUCTION_STEP_GO_MISSING',
    );
    return { okGo, wrongGo };
  });
  for (const row of laterSteps) {
    result.runtime.affected_cases.push(row.wrongGo);
    if (!row.okGo.pass) throw new Error(`later_step_positive_fail:${row.okGo.case}:${row.okGo.detail}`);
  }

  const required = [
    'missing_evidence',
    'arbitrary_citation',
    'resolved_only',
    'deployment_mismatch',
    'commit_mismatch',
    'project_ref_mismatch',
    'preview_production_mix',
    'result_flag_false',
    'exit_code_nonzero',
    'unconfirmed_fresh_identity',
    'missing_production_step_go',
  ];
  const ran = new Set(result.runtime.affected_cases.map((n) => n.case));
  result.unimplemented_cases = required.filter((c) => !ran.has(c));
  const casesOk = result.runtime.affected_cases.every((n) => n.pass) && result.unimplemented_cases.length === 0;
  result.verdict =
    result.static.ok && result.runtime.positive.pass && casesOk
      ? 'BINDING_CLOSE_CONSUMPTION_AFFECTED_GREEN'
      : 'HOLD';
} catch (e) {
  result.error = String(e.message || e).slice(0, 800);
}

console.log(JSON.stringify(result, null, 2));
process.exit(result.verdict === 'BINDING_CLOSE_CONSUMPTION_AFFECTED_GREEN' ? 0 : 1);

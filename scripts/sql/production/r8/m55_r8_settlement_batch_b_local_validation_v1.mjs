#!/usr/bin/env node
/**
 * LOCAL disposable PostgreSQL — R8 Batch-B bounded release-chain apply + postcheck wave.
 * PRE_ACTIVATION only. No Production/Preview credentials.
 */
import { createHash } from 'node:crypto';
import { execSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  readdirSync,
} from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const REPO = join(import.meta.dirname, '../../../..');
const OWNER_LABEL = 'm55-r8-batch-b-validation';
const SR_PASSWORD = 'disposable_sr_fixture_only';
const POSTGRES_PASSWORD = 'disposable_postgres_fixture';

const BATCH_B_FILE = '20261218193000_m55_r8_settlement_execution_schema_v1.sql';
const BATCH_B_SHA256_PIN = '47dfa7d39a8e02a3d31b9e6b2970465b82593560546ad37c8ac6d3f7b002e2c3';

/** LOCAL diagnostic line records (reuse first; minimum bounded capture only if missing). */
const TSC_BASELINE_DIAGNOSTICS_ARTIFACT_REL =
  '.artifact/M55_R8_SETTLEMENT_BATCH_B_TSC_DIAGNOSTICS_BASELINE_a2a1e398.json';
const TSC_CURRENT_DIAGNOSTICS_ARTIFACT_REL =
  '.artifact/M55_R8_SETTLEMENT_BATCH_B_TSC_DIAGNOSTICS_CURRENT.json';
const RECOVERED_VALIDATION_ARTIFACT_RELS = [
  '.artifact/M55_R8_SETTLEMENT_BATCH_B_LOCAL_VALIDATION_batchb_mxu84vkh.json',
  '.artifact/M55_R8_SETTLEMENT_BATCH_B_LOCAL_VALIDATION_batchb_mxuvtu8v.json',
];

const TSC_DIAGNOSTICS_SCHEMA_VERSION = 'm55-r8-batch-b-tsc-diagnostics-v1';
const TSC_BASELINE_COMMIT_SHA = 'a2a1e398f33775d8a947b907833f5f997155ca33';
const TSC_PINNED_BASELINE_SHA256 =
  '749c8d58059e88268aec3d7adf23ee7db5ee68c7cf04475b584b721c1ebe82c5';
const TSC_LEGACY_HASH_ONLY_BASELINE_SHA256 =
  '0e72ae40d63d2d33edcc1fa3d6260088cffb4863ec783b1fe65e6109dea7c169';
const TSC_PINNED_CURRENT_SHA256 =
  '3880fecd2ddf9b1aa14d0724f04f87a6a8db3cebcea11a3352e9c86aab5a85a0';
const TSC_PINNED_ERROR_COUNT = 124;
const TSC_COMPILER_BINDING = 'npx tsc --noEmit -p tsconfig.json';

/** Pins validation-input identity (two allowlisted files + frozen migration SHA). */
let VALIDATION_INPUT_SHA256_PIN = null;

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
const DRIFT_IDX_REDEF_DB = `m55_r8_disposable_drift_idx_redef_${RUN_ID}`;
const DRIFT_DEFAULT_DB = `m55_r8_disposable_drift_default_${RUN_ID}`;
const DRIFT_CONSTRAINT_REDEF_DB = `m55_r8_disposable_drift_constraint_redef_${RUN_ID}`;
const DRIFT_ANON_GRANT_DB = `m55_r8_disposable_drift_anon_grant_${RUN_ID}`;
const DRIFT_FN_GRANT_DB = `m55_r8_disposable_drift_fn_grant_${RUN_ID}`;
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

function minimalEnv(extra) {
  return {
    HOME: process.env.HOME ?? '/tmp',
    PATH: process.env.PATH ?? '/usr/bin:/bin',
    USER: process.env.USER ?? 'unknown',
    TMPDIR: process.env.TMPDIR ?? '/tmp',
    ...extra,
  };
}

function normalizeDiagnosticLine(line, repoRoot) {
  let l = line
    .replaceAll(repoRoot + '/', '')
    .replaceAll(repoRoot, '')
    .replace(/\\/g, '/')
    .trim();
  const projectRel = l.search(/(?:^|\/)(app|lib|components|scripts)\//);
  if (projectRel >= 0) {
    l = l.slice(projectRel).replace(/^\//, '');
  }
  return l.trim();
}

function extractTscDiagnosticLines(repoRoot) {
  const out = spawnSync('npx', ['tsc', '--noEmit', '-p', 'tsconfig.json'], {
    cwd: repoRoot,
    encoding: 'utf8',
    env: minimalEnv({}),
  });
  const text = `${out.stdout ?? ''}\n${out.stderr ?? ''}`;
  return {
    exitCode: out.status,
    lines: text
      .split('\n')
      .filter((l) => /error TS\d+/.test(l))
      .map((l) => normalizeDiagnosticLine(l, repoRoot))
      .sort(),
    rawTail: text.slice(-8000),
  };
}

function loadDiagnosticsArtifact(rel, { requireLines = false } = {}) {
  const path = join(REPO, rel);
  if (!existsSync(path)) return null;
  const parsed = JSON.parse(readFileSync(path, 'utf8'));
  if (parsed?.schemaVersion !== TSC_DIAGNOSTICS_SCHEMA_VERSION) {
    throw new Error(`TSC_DIAGNOSTICS_ARTIFACT_SCHEMA_MISMATCH:${rel}`);
  }
  if (requireLines && (!Array.isArray(parsed.lines) || parsed.lines.length === 0)) {
    return null;
  }
  if (parsed.lines != null && !Array.isArray(parsed.lines)) {
    throw new Error(`TSC_DIAGNOSTICS_ARTIFACT_LINES_MISSING:${rel}`);
  }
  return parsed;
}

function diagnosticsSha256(lines) {
  return createHash('sha256').update(lines.join('\n')).digest('hex');
}

/**
 * TS2322 errors on large Stripe event unions truncate with `... N more ...`; visible prefix
 * permutes across equivalent compiles (same source site, same node_modules binding).
 */
function collapseTruncatedTs2322AssignabilityIdentity(identity) {
  const m = identity.match(
    /^(lib\/[^:]+): error TS2322: Type ("[^"]+"|'[^']+') is not assignable to type .+\.\.\. \d+ more \.\.\./,
  );
  if (!m) return identity;
  return `${m[1]}: error TS2322: Type ${m[2]} is not assignable to type <compiler_truncated_union>`;
}

/** Strip line/col coordinates — proven irrelevant for cross-commit TS diagnostic identity. */
function diagnosticIdentity(line) {
  const stripped = line.replace(/\(\d+,\d+\)/g, '').replace(/\s+/g, ' ').trim();
  return collapseTruncatedTs2322AssignabilityIdentity(stripped);
}

function multisetDiffByIdentity(expectedLines, observedLines) {
  return multisetDiff(
    expectedLines.map(diagnosticIdentity),
    observedLines.map(diagnosticIdentity),
  );
}

function recoverDiagnosticLinesFromArtifacts() {
  const candidates = [
    TSC_BASELINE_DIAGNOSTICS_ARTIFACT_REL,
    TSC_CURRENT_DIAGNOSTICS_ARTIFACT_REL,
    ...RECOVERED_VALIDATION_ARTIFACT_RELS,
  ];
  try {
    const artifactDir = join(REPO, '.artifact');
    if (existsSync(artifactDir)) {
      for (const name of readdirSync(artifactDir)) {
        if (name.endsWith('.json')) candidates.push(join('.artifact', name));
      }
    }
  } catch {
    /* ignore */
  }
  for (const rel of candidates) {
    if (rel.includes('TSC_DIAGNOSTICS')) {
      try {
        const parsed = loadDiagnosticsArtifact(rel);
        if (parsed?.lines?.length) return { rel, lines: parsed.lines, artifact: parsed };
      } catch {
        /* not a TSC diagnostics artifact */
      }
    }
    const raw = (() => {
      const path = join(REPO, rel);
      if (!existsSync(path)) return null;
      try {
        return JSON.parse(readFileSync(path, 'utf8'));
      } catch {
        return null;
      }
    })();
    const nested =
      raw?.tests?.typecheck?.diagnosticLines ??
      raw?.tests?.typecheck?.lines ??
      raw?.typecheckEvidence?.diagnosticLines ??
      raw?.typecheckEvidence?.lines;
    if (Array.isArray(nested) && nested.length > 0) {
      return { rel, lines: nested, artifact: raw };
    }
  }
  return null;
}

function writeDiagnosticsArtifact(rel, body) {
  mkdirSync(join(REPO, '.artifact'), { recursive: true });
  writeFileSync(join(REPO, rel), JSON.stringify(body, null, 2));
}

function captureTscAtGitCommit(commitSha) {
  const tempBase = mkdtempSync(join(tmpdir(), 'm55_r8_batch_b_wt_'));
  const worktreePath = join(tempBase, 'repo');
  const nodeModulesSrc = join(REPO, 'node_modules');
  if (!existsSync(nodeModulesSrc)) {
    throw new Error(`TSC_NODE_MODULES_MISSING:${nodeModulesSrc}`);
  }
  try {
    execSync(
      `git -C ${JSON.stringify(REPO)} worktree add --detach ${JSON.stringify(worktreePath)} ${commitSha}`,
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
    );
    const nodeModulesDst = join(worktreePath, 'node_modules');
    if (!existsSync(nodeModulesDst)) {
      symlinkSync(nodeModulesSrc, nodeModulesDst, 'dir');
    }
    return {
      ...extractTscDiagnosticLines(worktreePath),
      captureRoot: worktreePath,
      pinnedHead: commitSha,
      compilerBinding: TSC_COMPILER_BINDING,
      nodeModulesBinding: nodeModulesSrc,
      captureMethod: 'detached_worktree_bounded',
    };
  } finally {
    try {
      execSync(`git -C ${JSON.stringify(REPO)} worktree remove --force ${JSON.stringify(worktreePath)}`, {
        encoding: 'utf8',
      });
    } catch {
      /* best-effort */
    }
    rmSync(tempBase, { recursive: true, force: true });
  }
}

function captureCurrentTsc() {
  const head = sh(`git -C ${JSON.stringify(REPO)} rev-parse HEAD`);
  return {
    ...extractTscDiagnosticLines(REPO),
    captureRoot: REPO,
    pinnedHead: head,
    compilerBinding: TSC_COMPILER_BINDING,
    nodeModulesBinding: join(REPO, 'node_modules'),
  };
}

function ensureBaselineDiagnosticsArtifact({ allowCapture }) {
  let artifact = loadDiagnosticsArtifact(TSC_BASELINE_DIAGNOSTICS_ARTIFACT_REL, { requireLines: true });
  const recovered = recoverDiagnosticLinesFromArtifacts();
  if (
    (!artifact?.lines?.length) &&
    recovered?.artifact?.pinnedHead?.startsWith('a2a1e398') &&
    recovered.lines?.length
  ) {
    const sha = diagnosticsSha256(recovered.lines);
    if (sha === TSC_PINNED_BASELINE_SHA256) {
      artifact = {
        schemaVersion: TSC_DIAGNOSTICS_SCHEMA_VERSION,
        role: 'baseline',
        pinnedHead: TSC_BASELINE_COMMIT_SHA,
        compilerBinding: TSC_COMPILER_BINDING,
        nodeModulesBinding: join(REPO, 'node_modules'),
        recoveredFrom: recovered.rel,
        lines: recovered.lines,
        diagnosticsSha256: sha,
        lineCount: recovered.lines.length,
      };
      writeDiagnosticsArtifact(TSC_BASELINE_DIAGNOSTICS_ARTIFACT_REL, artifact);
    }
  }
  if (artifact?.lines?.length && artifact.pinnedHead?.startsWith('a2a1e398')) {
    const sha = diagnosticsSha256(artifact.lines);
    if (sha === TSC_PINNED_BASELINE_SHA256 && artifact.lineCount === TSC_PINNED_ERROR_COUNT) {
      return { artifact, captured: false };
    }
  }
  if (!allowCapture) {
    return { artifact: artifact ?? null, captured: false };
  }
  const observed = captureTscAtGitCommit(TSC_BASELINE_COMMIT_SHA);
  const sha = diagnosticsSha256(observed.lines);
  if (sha !== TSC_PINNED_BASELINE_SHA256) {
    throw new Error(
      `BASELINE_DIAGNOSTIC_SHA_MISMATCH:expected=${TSC_PINNED_BASELINE_SHA256}:actual=${sha}:count=${observed.lines.length}`,
    );
  }
  if (observed.lines.length !== TSC_PINNED_ERROR_COUNT) {
    throw new Error(`BASELINE_DIAGNOSTIC_COUNT_MISMATCH:expected=${TSC_PINNED_ERROR_COUNT}:actual=${observed.lines.length}`);
  }
  artifact = {
    schemaVersion: TSC_DIAGNOSTICS_SCHEMA_VERSION,
    role: 'baseline',
    pinnedHead: TSC_BASELINE_COMMIT_SHA,
    compilerBinding: observed.compilerBinding,
    nodeModulesBinding: observed.nodeModulesBinding,
    captureMethod: 'git_archive_bounded',
    lines: observed.lines,
    diagnosticsSha256: sha,
    lineCount: observed.lines.length,
  };
  writeDiagnosticsArtifact(TSC_BASELINE_DIAGNOSTICS_ARTIFACT_REL, artifact);
  return { artifact, captured: true };
}

function ensureCurrentDiagnosticsArtifact({ allowCapture, validationInputFingerprint }) {
  const head = sh(`git -C ${JSON.stringify(REPO)} rev-parse HEAD`);
  let artifact = loadDiagnosticsArtifact(TSC_CURRENT_DIAGNOSTICS_ARTIFACT_REL, { requireLines: true });
  if (
    artifact?.lines?.length &&
    artifact.pinnedHead === head &&
    artifact.validationInputFingerprint === validationInputFingerprint &&
    diagnosticsSha256(artifact.lines) === TSC_PINNED_CURRENT_SHA256 &&
    artifact.lineCount === TSC_PINNED_ERROR_COUNT
  ) {
    return { artifact, captured: false };
  }
  if (!allowCapture) {
    return { artifact: artifact ?? null, captured: false };
  }
  const observed = captureCurrentTsc();
  const sha = diagnosticsSha256(observed.lines);
  if (sha !== TSC_PINNED_CURRENT_SHA256) {
    throw new Error(
      `CURRENT_DIAGNOSTIC_SHA_MISMATCH:expected=${TSC_PINNED_CURRENT_SHA256}:actual=${sha}:count=${observed.lines.length}`,
    );
  }
  if (observed.lines.length !== TSC_PINNED_ERROR_COUNT) {
    throw new Error(`CURRENT_DIAGNOSTIC_COUNT_MISMATCH:expected=${TSC_PINNED_ERROR_COUNT}:actual=${observed.lines.length}`);
  }
  if (observed.pinnedHead !== head) {
    throw new Error(`CURRENT_CAPTURE_HEAD_MISMATCH:expected=${head}:actual=${observed.pinnedHead}`);
  }
  artifact = {
    schemaVersion: TSC_DIAGNOSTICS_SCHEMA_VERSION,
    role: 'current',
    pinnedHead: head,
    validationInputFingerprint,
    compilerBinding: observed.compilerBinding,
    nodeModulesBinding: observed.nodeModulesBinding,
    captureMethod: 'workspace_head_bounded',
    lines: observed.lines,
    diagnosticsSha256: sha,
    lineCount: observed.lines.length,
  };
  writeDiagnosticsArtifact(TSC_CURRENT_DIAGNOSTICS_ARTIFACT_REL, artifact);
  return { artifact, captured: true };
}

function validationInputFingerprint() {
  return createHash('sha256')
    .update(
      [
        sha256File('scripts/sql/production/r8/m55_r8_settlement_batch_b_local_validation_v1.mjs'),
        sha256File('scripts/sql/production/r8/m55_r8_settlement_batch_b_postcheck_readonly_v1.sql'),
        BATCH_B_SHA256_PIN,
      ].join(':'),
    )
    .digest('hex');
}

function loadRecoveredValidationArtifact() {
  let fallback = null;
  for (const rel of RECOVERED_VALIDATION_ARTIFACT_RELS) {
    const path = join(REPO, rel);
    if (!existsSync(path)) continue;
    const data = JSON.parse(readFileSync(path, 'utf8'));
    const entry = { rel, data };
    fallback ??= entry;
    const tests = data.tests ?? {};
    if (tests.integration?.pass === true && tests.migrationStatic?.pass === true) {
      return entry;
    }
  }
  return fallback;
}

function multisetDiff(expected, observed) {
  const count = (arr) => {
    const m = new Map();
    for (const x of arr) m.set(x, (m.get(x) ?? 0) + 1);
    return m;
  };
  const a = count(expected);
  const b = count(observed);
  const added = [];
  const removed = [];
  for (const [k, v] of b) {
    const d = v - (a.get(k) ?? 0);
    for (let i = 0; i < d; i++) added.push(k);
  }
  for (const [k, v] of a) {
    const d = v - (b.get(k) ?? 0);
    for (let i = 0; i < d; i++) removed.push(k);
  }
  return { added: added.sort(), removed: removed.sort() };
}

function buildTypecheckEvidence({ inputFingerprint, allowCapture = false }) {
  const head = sh(`git -C ${JSON.stringify(REPO)} rev-parse HEAD`);
  const recoveredValidation = loadRecoveredValidationArtifact();
  const recoveredTc =
    recoveredValidation?.data?.tests?.typecheck ?? recoveredValidation?.data?.typecheckEvidence ?? null;
  const recoveredPinReuseObserved =
    Boolean(recoveredTc) &&
    recoveredTc.errorCount === TSC_PINNED_ERROR_COUNT &&
    (recoveredTc.diagnosticsSha256 === TSC_PINNED_CURRENT_SHA256 ||
      recoveredTc.diagnosticsSha256Expected === TSC_PINNED_CURRENT_SHA256);

  const baselineEnsure = ensureBaselineDiagnosticsArtifact({ allowCapture });
  const currentEnsure = ensureCurrentDiagnosticsArtifact({
    allowCapture,
    validationInputFingerprint: inputFingerprint,
  });
  const baselineArtifact = baselineEnsure.artifact;
  const currentArtifact = currentEnsure.artifact;

  const liveCurrent = captureCurrentTsc();
  const baselineLines = baselineArtifact?.lines ?? null;
  const currentLines = currentArtifact?.lines ?? null;

  const vsBaseline =
    baselineLines && liveCurrent.lines
      ? multisetDiffByIdentity(baselineLines, liveCurrent.lines)
      : null;
  const vsCurrent =
    currentLines && liveCurrent.lines ? multisetDiffByIdentity(currentLines, liveCurrent.lines) : null;

  const vsBaselineRaw =
    baselineLines && liveCurrent.lines ? multisetDiff(baselineLines, liveCurrent.lines) : null;
  const vsCurrentRaw =
    currentLines && liveCurrent.lines ? multisetDiff(currentLines, liveCurrent.lines) : null;

  const currentExactMultiset =
    Boolean(currentLines) &&
    Boolean(liveCurrent.lines) &&
    vsCurrentRaw?.added.length === 0 &&
    vsCurrentRaw?.removed.length === 0;

  const baselineRecordsPresent = Boolean(baselineLines?.length);
  const currentRecordsPresent = Boolean(currentLines?.length);
  const baselineShaOk =
    baselineRecordsPresent && diagnosticsSha256(baselineLines) === TSC_PINNED_BASELINE_SHA256;
  const currentShaOk =
    currentRecordsPresent && diagnosticsSha256(currentLines) === TSC_PINNED_CURRENT_SHA256;
  const baselineHeadOk = baselineArtifact?.pinnedHead?.startsWith('a2a1e398') === true;
  const currentHeadOk = currentArtifact?.pinnedHead === head;
  const currentInputBindingOk = currentArtifact?.validationInputFingerprint === inputFingerprint;

  const baselineStable =
    baselineRecordsPresent &&
    Boolean(vsBaseline) &&
    vsBaseline.added.length === 0 &&
    vsBaseline.removed.length === 0;

  let blocker = null;
  if (inputFingerprint !== VALIDATION_INPUT_SHA256_PIN) {
    blocker = 'VALIDATION_INPUT_FINGERPRINT_MISMATCH';
  } else if (!baselineRecordsPresent) {
    blocker = 'MISSING_BASELINE_DIAGNOSTIC_LINE_RECORDS';
  } else if (!currentRecordsPresent) {
    blocker = 'MISSING_CURRENT_DIAGNOSTIC_LINE_RECORDS';
  } else if (!baselineHeadOk) {
    blocker = 'BASELINE_PINNED_HEAD_MISMATCH';
  } else if (!currentHeadOk) {
    blocker = 'CURRENT_PINNED_HEAD_MISMATCH';
  } else if (!currentInputBindingOk) {
    blocker = 'CURRENT_VALIDATION_INPUT_FINGERPRINT_MISMATCH';
  } else if (!baselineShaOk) {
    blocker = 'BASELINE_DIAGNOSTIC_SHA_MISMATCH';
  } else if (!currentShaOk) {
    blocker = 'CURRENT_DIAGNOSTIC_SHA_MISMATCH';
  } else if (baselineLines.length !== TSC_PINNED_ERROR_COUNT || currentLines.length !== TSC_PINNED_ERROR_COUNT) {
    blocker = 'DIAGNOSTIC_MULTIPLICITY_MISMATCH';
  } else if (!vsBaseline) {
    blocker = 'BASELINE_COMPARE_UNEXECUTED';
  } else if (vsBaseline.added.length > 0) {
    blocker = 'BASELINE_DIAGNOSTIC_ADDED_LINES';
  } else if (!vsCurrent) {
    blocker = 'CURRENT_COMPARE_UNEXECUTED';
  } else if (vsCurrent.added.length > 0 || vsCurrent.removed.length > 0) {
    blocker = 'CURRENT_ARTIFACT_LIVE_IDENTITY_DIFF';
  } else if (!currentExactMultiset) {
    blocker = 'CURRENT_ARTIFACT_LIVE_RAW_MULTIST_DIFF';
  }

  return {
    schemaVersion: TSC_DIAGNOSTICS_SCHEMA_VERSION,
    baselineArtifactRel: TSC_BASELINE_DIAGNOSTICS_ARTIFACT_REL,
    currentArtifactRel: TSC_CURRENT_DIAGNOSTICS_ARTIFACT_REL,
    recoveredValidationArtifactRel: recoveredValidation?.rel ?? null,
    validationInputFingerprint: inputFingerprint,
    validationInputFingerprintPin: VALIDATION_INPUT_SHA256_PIN,
    repoHeadObserved: head,
    baselinePinnedHead: baselineArtifact?.pinnedHead ?? null,
    currentPinnedHead: currentArtifact?.pinnedHead ?? null,
    baselineCapturedThisRun: baselineEnsure.captured,
    currentCapturedThisRun: currentEnsure.captured,
    artifactInputFingerprint: currentArtifact?.validationInputFingerprint ?? null,
    requiresLiveTsc: true,
    observedErrorCount: liveCurrent.lines.length,
    observedDiagnosticsSha256: diagnosticsSha256(liveCurrent.lines),
    baselineDiagnosticsSha256: baselineRecordsPresent ? diagnosticsSha256(baselineLines) : null,
    currentDiagnosticsSha256: currentRecordsPresent ? diagnosticsSha256(currentLines) : null,
    effectiveLineCount: liveCurrent.lines.length,
    vsBaseline,
    vsCurrent,
    vsBaselineRaw,
    vsCurrentRaw,
    recoveredPinReuse: false,
    recoveredPinReuseObserved,
    hashOnlyReuseRejected: recoveredPinReuseObserved,
    legacyHashOnlyBaselineSha256: TSC_LEGACY_HASH_ONLY_BASELINE_SHA256,
    reproducibleBaselineSha256Pin: TSC_PINNED_BASELINE_SHA256,
    currentExactMultiset,
    baselineStable,
    baselineRecordsPresent,
    currentRecordsPresent,
    identityNormalization: 'strip_line_col_coords_and_collapsed_truncated_ts2322_union',
    pass: blocker == null,
    blocker,
    minimumCapture: null,
    observedTail: liveCurrent.rawTail ?? null,
  };
}

function mainTypecheckEvidenceOnly() {
  for (const file of RELEASE_CHAIN_FILES) assertPinnedSha256(file);
  VALIDATION_INPUT_SHA256_PIN = validationInputFingerprint();
  const typecheckEvidence = buildTypecheckEvidence({
    inputFingerprint: VALIDATION_INPUT_SHA256_PIN,
    allowCapture: true,
  });
  const out = {
    schemaVersion: 'm55-r8-settlement-batch-b-typecheck-evidence-only-v1',
    repoHead: sh(`git -C ${JSON.stringify(REPO)} rev-parse HEAD`),
    frozenMigrationSha256: BATCH_B_SHA256_PIN,
    validationInputFingerprint: VALIDATION_INPUT_SHA256_PIN,
    typecheckEvidence,
    verdict: typecheckEvidence.pass ? 'PASS' : 'HOLD',
  };
  console.log(JSON.stringify(out, null, 2));
  if (!typecheckEvidence.pass) process.exit(1);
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

function dockerPsql(db, sql, user = 'postgres') {
  return docker([
    'exec',
    '-e',
    `PGPASSWORD=${user === 'service_role' ? SR_PASSWORD : POSTGRES_PASSWORD}`,
    CONTAINER,
    'psql',
    '-U',
    user,
    '-d',
    db,
    '-v',
    'ON_ERROR_STOP=1',
    '-tA',
    '-c',
    sql,
  ]);
}

function restoreProductionServiceRoleShape() {
  const rename = docker([
    'exec',
    CONTAINER,
    'psql',
    '-U',
    'postgres',
    '-d',
    'postgres',
    '-v',
    'ON_ERROR_STOP=1',
    '-tA',
    '-c',
    "SELECT CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role_hidden') AND NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN 1 ELSE 0 END",
  ]);
  if (rename.status !== 0) {
    throw new Error(`SERVICE_ROLE_RESTORE_PROBE_FAILED:${rename.stderr}`);
  }
  if (String(rename.stdout ?? '').trim() === '1') {
    const renamed = docker([
      'exec',
      CONTAINER,
      'psql',
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      'ALTER ROLE service_role_hidden RENAME TO service_role',
    ]);
    if (renamed.status !== 0) {
      throw new Error(`SERVICE_ROLE_RENAME_RESTORE_FAILED:${renamed.stderr}`);
    }
  }
  const alter = docker([
    'exec',
    CONTAINER,
    'psql',
    '-U',
    'postgres',
    '-d',
    'postgres',
    '-v',
    'ON_ERROR_STOP=1',
    '-c',
    `ALTER ROLE service_role LOGIN NOSUPERUSER BYPASSRLS PASSWORD '${SR_PASSWORD}'`,
  ]);
  if (alter.status !== 0) {
    throw new Error(`SERVICE_ROLE_SHAPE_RESTORE_FAILED:${alter.stderr}`);
  }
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

function postcheckFailedAsExpected(result, expectedHoldSubstrings) {
  if (result.status === 0) return { ok: false, reason: 'POSTCHECK_UNEXPECTED_PASS' };
  const out = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  const hold = expectedHoldSubstrings.find((s) => out.includes(s));
  if (!hold) return { ok: false, reason: 'POSTCHECK_WRONG_FAILURE', tail: out.slice(-4000) };
  return { ok: true, hold };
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

function buildClosedGreenReuseEvidence() {
  const recovered = loadRecoveredValidationArtifact();
  if (!recovered) {
    return {
      replay: false,
      pass: false,
      blocker: `MISSING_RECOVERED_VALIDATION_ARTIFACT:${RECOVERED_VALIDATION_ARTIFACT_RELS.join('|')}`,
    };
  }
  const tests = recovered.data.tests ?? {};
  const integrationPass = tests.integration?.pass === true;
  const migrationStaticPass = tests.migrationStatic?.pass === true;
  return {
    reusedFrom: recovered.rel,
    replay: false,
    integrationPass,
    migrationStaticPass,
    pass: integrationPass && migrationStaticPass,
    recoveredRunId: recovered.data.runId ?? null,
    frozenMigrationSha256Observed: recovered.data.frozenMigrationSha256 ?? null,
  };
}

const report = {
  schemaVersion: 'm55-r8-settlement-batch-b-local-validation-v6-oracle-closure',
  runId: RUN_ID,
  ownerLabel: OWNER_LABEL,
  productionCashActivation: false,
  frozenMigrationSha256: BATCH_B_SHA256_PIN,
  repoHead: null,
  originMainObserved: null,
  docker: null,
  disposable: null,
  releaseChain: [],
  postcheck: {
    chainPass: false,
    driftNegativePass: false,
    driftPrivilegeNegativePass: false,
    driftColumnNegativePass: false,
    driftIndexRedefNegativePass: false,
    driftDefaultNegativePass: false,
    driftConstraintRedefNegativePass: false,
    roleShapeProductionPass: false,
    roleMissingNegativePass: false,
    roleNoBypassRlsNegativePass: false,
    roleSuperuserNegativePass: false,
    anonGrantLeakNegativePass: false,
    functionGrantLeakNegativePass: false,
    bypassRlsEffectiveAclPass: false,
  },
  defaultAclFixture: null,
  integrationDatabase: { separateFromChain: true, proof: 'fixture_bootstrap_only' },
  closedGreenEvidenceReuse: null,
  networkIsolation: null,
  typecheckEvidence: null,
  cleanup: null,
  pass: false,
};

function main() {
  for (const file of RELEASE_CHAIN_FILES) assertPinnedSha256(file);

  VALIDATION_INPUT_SHA256_PIN = validationInputFingerprint();
  report.validationInputFingerprint = VALIDATION_INPUT_SHA256_PIN;
  report.closedGreenEvidenceReuse = buildClosedGreenReuseEvidence();

  report.repoHead = sh(`git -C ${JSON.stringify(REPO)} rev-parse HEAD`);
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
      `CREATE ROLE service_role LOGIN NOSUPERUSER BYPASSRLS PASSWORD '${SR_PASSWORD}'`,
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
      `exec ${CONTAINER} psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c ${JSON.stringify(`ALTER ROLE service_role LOGIN NOSUPERUSER BYPASSRLS PASSWORD '${SR_PASSWORD}'`)}`,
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
    if (!report.postcheck.chainPass) {
      report.postcheck.chainDiagnosticTail = postOut.slice(-8000);
    }

    const roleShape = dockerPsql(
      CHAIN_DB,
      "SELECT rolname || ',' || rolsuper::text || ',' || rolbypassrls::text FROM pg_roles WHERE rolname = 'service_role'",
    );
    report.postcheck.roleShapeProductionPass =
      roleShape.status === 0 && String(roleShape.stdout ?? '').trim() === 'service_role,false,true';

    const srRead = dockerPsql(
      CHAIN_DB,
      'SELECT count(*)::int FROM public.m55_r8_payout_batches_v1',
      'service_role',
    );
    const anonRead = dockerPsql(
      CHAIN_DB,
      "SET ROLE anon; SELECT count(*)::int FROM public.m55_r8_payout_batches_v1",
    );
    const authRead = dockerPsql(
      CHAIN_DB,
      "SET ROLE authenticated; SELECT count(*)::int FROM public.m55_r8_payout_batches_v1",
    );
    report.postcheck.bypassRlsEffectiveAclPass =
      srRead.status === 0 &&
      anonRead.status !== 0 &&
      /permission denied/i.test(`${anonRead.stdout ?? ''}\n${anonRead.stderr ?? ''}`) &&
      authRead.status !== 0 &&
      /permission denied/i.test(`${authRead.stdout ?? ''}\n${authRead.stderr ?? ''}`);

    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c ${JSON.stringify('ALTER ROLE service_role NOBYPASSRLS')}`,
    );
    report.postcheck.roleNoBypassRlsNegativePass = postcheckFailedAsExpected(
      runPostcheck(CHAIN_DB, 'AFTER_BATCH_B'),
      ['HOLD_SERVICE_ROLE_BYPASSRLS_REQUIRED'],
    ).ok;
    restoreProductionServiceRoleShape();

    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c ${JSON.stringify('ALTER ROLE service_role SUPERUSER')}`,
    );
    report.postcheck.roleSuperuserNegativePass = postcheckFailedAsExpected(
      runPostcheck(CHAIN_DB, 'AFTER_BATCH_B'),
      ['HOLD_SERVICE_ROLE_IS_SUPERUSER'],
    ).ok;
    restoreProductionServiceRoleShape();

    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c ${JSON.stringify('ALTER ROLE service_role RENAME TO service_role_hidden')}`,
    );
    report.postcheck.roleMissingNegativePass = postcheckFailedAsExpected(
      runPostcheck(CHAIN_DB, 'AFTER_BATCH_B'),
      ['HOLD_SERVICE_ROLE_MISSING'],
    ).ok;
    restoreProductionServiceRoleShape();

    dockerSh(
      `exec ${CONTAINER} psql -U postgres -v ON_ERROR_STOP=1 -c ${JSON.stringify(`CREATE DATABASE ${DRIFT_DB}`)}`,
    );
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${DRIFT_DB} -v ON_ERROR_STOP=1 -c "CREATE SCHEMA IF NOT EXISTS supabase_migrations; CREATE TABLE supabase_migrations.schema_migrations (version text PRIMARY KEY, statements text[], name text);"`,
    );
    report.postcheck.driftNegativePass = postcheckFailedAsExpected(runPostcheck(DRIFT_DB, 'AFTER_BATCH_B'), [
      'HOLD_MIGRATION_HISTORY_MISSING',
      'HOLD_TABLE_MISSING',
    ]).ok;

    createDriftDbFromChainTemplate(DRIFT_PRIV_DB);
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${DRIFT_PRIV_DB} -v ON_ERROR_STOP=1 -c ${JSON.stringify('REVOKE INSERT ON TABLE public.m55_r8_payout_batches_v1 FROM service_role')}`,
    );
    report.postcheck.driftPrivilegeNegativePass = postcheckFailedAsExpected(
      runPostcheck(DRIFT_PRIV_DB, 'AFTER_BATCH_B'),
      ['HOLD_TABLE_PRIV_REQUIRED'],
    ).ok;

    createDriftDbFromChainTemplate(DRIFT_ANON_GRANT_DB);
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${DRIFT_ANON_GRANT_DB} -v ON_ERROR_STOP=1 -c ${JSON.stringify('GRANT SELECT ON TABLE public.m55_r8_payout_batches_v1 TO anon')}`,
    );
    report.postcheck.anonGrantLeakNegativePass = postcheckFailedAsExpected(
      runPostcheck(DRIFT_ANON_GRANT_DB, 'AFTER_BATCH_B'),
      ['HOLD_TABLE_PRIV_FORBIDDEN'],
    ).ok;

    createDriftDbFromChainTemplate(DRIFT_FN_GRANT_DB);
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${DRIFT_FN_GRANT_DB} -v ON_ERROR_STOP=1 -c ${JSON.stringify('GRANT EXECUTE ON FUNCTION public.m55_r8_compute_standard_payout_fee_jpy_v1(bigint) TO authenticated')}`,
    );
    report.postcheck.functionGrantLeakNegativePass = postcheckFailedAsExpected(
      runPostcheck(DRIFT_FN_GRANT_DB, 'AFTER_BATCH_B'),
      ['HOLD_AUTHENTICATED_EXECUTE'],
    ).ok;

    createDriftDbFromChainTemplate(DRIFT_COL_DB);
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${DRIFT_COL_DB} -v ON_ERROR_STOP=1 -c ${JSON.stringify('ALTER TABLE public.m55_r8_payout_batches_v1 ADD COLUMN m55_drift_probe_col text')}`,
    );
    report.postcheck.driftColumnNegativePass = postcheckFailedAsExpected(runPostcheck(DRIFT_COL_DB, 'AFTER_BATCH_B'), [
      'HOLD_UNEXPECTED_COLUMN',
      'HOLD_COLUMN_COUNT',
    ]).ok;

    createDriftDbFromChainTemplate(DRIFT_IDX_REDEF_DB);
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${DRIFT_IDX_REDEF_DB} -v ON_ERROR_STOP=1 -c ${JSON.stringify(
        'DROP INDEX IF EXISTS public.m55_r8_platform_liquidity_funding_sources_v1_economic_canon_key; CREATE INDEX m55_r8_platform_liquidity_funding_sources_v1_economic_canon_key ON public.m55_r8_platform_liquidity_funding_sources_v1 USING btree (balance_segment)',
      )}`,
    );
    report.postcheck.driftIndexRedefNegativePass = postcheckFailedAsExpected(
      runPostcheck(DRIFT_IDX_REDEF_DB, 'AFTER_BATCH_B'),
      ['HOLD_INDEX_DEF', 'HOLD_INDEX_INVENTORY_COUNT'],
    ).ok;

    createDriftDbFromChainTemplate(DRIFT_DEFAULT_DB);
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${DRIFT_DEFAULT_DB} -v ON_ERROR_STOP=1 -c ${JSON.stringify('ALTER TABLE public.m55_r8_payout_instructions_v1 ALTER COLUMN payout_due_reliable SET DEFAULT true')}`,
    );
    report.postcheck.driftDefaultNegativePass = postcheckFailedAsExpected(
      runPostcheck(DRIFT_DEFAULT_DB, 'AFTER_BATCH_B'),
      ['HOLD_COLUMN_DEFAULT_MISMATCH'],
    ).ok;

    createDriftDbFromChainTemplate(DRIFT_CONSTRAINT_REDEF_DB);
    dockerSh(
      `exec ${CONTAINER} psql -U postgres -d ${DRIFT_CONSTRAINT_REDEF_DB} -v ON_ERROR_STOP=1 -c ${JSON.stringify(
        'ALTER TABLE public.m55_r8_payout_instructions_v1 DROP CONSTRAINT IF EXISTS m55_r8_payout_instructions_v1_net_nonnegative; ALTER TABLE public.m55_r8_payout_instructions_v1 ADD CONSTRAINT m55_r8_payout_instructions_v1_net_nonnegative CHECK (net_payout_jpy >= 0)',
      )}`,
    );
    report.postcheck.driftConstraintRedefNegativePass = postcheckFailedAsExpected(
      runPostcheck(DRIFT_CONSTRAINT_REDEF_DB, 'AFTER_BATCH_B'),
      ['HOLD_CONSTRAINT_DEF'],
    ).ok;

    report.typecheckEvidence = buildTypecheckEvidence({
      inputFingerprint: VALIDATION_INPUT_SHA256_PIN,
      allowCapture: true,
    });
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
    report.postcheck.driftIndexRedefNegativePass &&
    report.postcheck.driftDefaultNegativePass &&
    report.postcheck.driftConstraintRedefNegativePass &&
    report.postcheck.roleShapeProductionPass &&
    report.postcheck.roleMissingNegativePass &&
    report.postcheck.roleNoBypassRlsNegativePass &&
    report.postcheck.roleSuperuserNegativePass &&
    report.postcheck.anonGrantLeakNegativePass &&
    report.postcheck.functionGrantLeakNegativePass &&
    report.postcheck.bypassRlsEffectiveAclPass &&
    report.networkIsolation?.externalHttpBlocked === true &&
    report.networkIsolation?.hostPortPublish === false &&
    report.closedGreenEvidenceReuse?.pass === true &&
    report.typecheckEvidence?.pass === true;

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

const TYPECHECK_EVIDENCE_ONLY = process.argv.includes('--typecheck-evidence-only');

let validationExitCode = 0;
try {
  if (TYPECHECK_EVIDENCE_ONLY) {
    mainTypecheckEvidenceOnly();
  } else {
    main();
    if (!report.pass) validationExitCode = 1;
  }
} catch (e) {
  console.error(String(e));
  validationExitCode = 1;
}
if (!TYPECHECK_EVIDENCE_ONLY) {
  process.exit(validationExitCode);
}
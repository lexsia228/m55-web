#!/usr/bin/env node
/**
 * Signed execution evidence acceptance affected validation only.
 * SQL regeneration, DB/psql, Production HTTP, and prior GREEN replay are out of scope.
 */
import {
  R8_PRODUCTION_RUNTIME_BINDING_TRUST_KEY_ID,
  R8_PRODUCTION_RUNTIME_BINDING_PUBLIC_KEY_SPKI_DER_SHA256,
} from '../../../../lib/m55/diagnostics/r8ProductionRuntimeBindingProof.ts';
import { spawnSync, execSync } from 'node:child_process';
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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
const HISTORICAL_DPL = 'dpl_6qjkR9SVoPUki24ujDUFBABGtZru';
const HISTORICAL_COMMIT = '11b086fc8d5466ea11435c746171b73de0515355';
const FRESH_DPL = 'dpl_FreshExecEvidence01';
const FRESH_COMMIT = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const FRESH_HOST = 'm55-webv2-abcdefghi-m55-official.vercel.app';

const FRESH_EXECUTION_EVIDENCE_DOMAIN = 'm55-r8-fresh-execution-evidence-approval-v1';
const FRESH_EXECUTION_EVIDENCE_SCHEMA = 'm55.r8.fresh-execution-evidence-approval.v1';
const FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS = 86_400_000;
const FRESH_EXECUTION_EVIDENCE_MAX_PROOF_AGE_MS = 86_400_000;
/** Human-approved signed-execution-evidence lane (PR #278); not inferred without authority. */
const TTL_AUTHORITY_REF =
  'm55.r8.fresh-execution-evidence-approval.v1 packet contract (86400000ms approval TTL + proof age)';

const APPROVAL_KEYS = [
  'schema',
  'domain',
  'trustKeyId',
  'trustPublicKeySpkiSha256',
  'proofArtifactSha256',
  'proofExecutedAtMs',
  'independentConfirmedAtMs',
  'approvalIssuedAtMs',
  'approvalExpiresAtMs',
  'vercelTeam',
  'vercelProject',
  'vercelProjectId',
  'vercelTarget',
  'deploymentId',
  'commitSha',
  'branch',
  'deploymentHostname',
  'canonicalProductionAlias',
  'supabaseProjectRef',
  'proofProductionIdentityExact',
  'proofSupabaseUrlExact',
  'proofCredentialExact',
  'productionStepGo',
];

let disposableTrust;
function createDisposableSigningTrust() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const der = publicKey.export({ type: 'spki', format: 'der' });
  const sha = createHash('sha256').update(der).digest('hex');
  const b64 = der.toString('base64');
  const id = `m55-r8-validation-disposable-${sha.slice(0, 16)}-v1`;
  return { privateKey, trustRow: { id, b64, sha } };
}

function defaultDisposableTrust() {
  if (!disposableTrust) disposableTrust = createDisposableSigningTrust();
  return disposableTrust;
}

let otherTestKeyPair;
function otherTestPrivateKey() {
  if (!otherTestKeyPair) otherTestKeyPair = generateKeyPairSync('ed25519');
  return otherTestKeyPair.privateKey;
}

function buildFreshExecutionVerifierNodeSource(trustRows) {
  const trustLiteral = trustRows
    .map((row) => `{id:'${row.id}',b64:'${row.b64}',sha:'${row.sha}'}`)
    .join(',');
  return `import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
const DOMAIN='${FRESH_EXECUTION_EVIDENCE_DOMAIN}';
const SCHEMA='${FRESH_EXECUTION_EVIDENCE_SCHEMA}';
const MAX_TTL=${FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS};
const MAX_PROOF_AGE=${FRESH_EXECUTION_EVIDENCE_MAX_PROOF_AGE_MS};
const HISTORICAL_DPL='${HISTORICAL_DPL}';
const HISTORICAL_COMMIT='${HISTORICAL_COMMIT}';
const PINNED_TEAM='m55-official';
const PINNED_PROJECT='m55-webv2';
const PINNED_PROJECT_ID='prj_xV9X6WGhIkBoowsrak8qQPJVJJbX';
const PINNED_BRANCH='main';
const PINNED_ALIAS='m-55.jp';
const PINNED_REF='hsdxixvoijuujhpyxgdo';
const HOST_RE=/^m55-webv2-[a-z0-9]{9}-m55-official\\.vercel\\.app$/;
const TRUST=[${trustLiteral}];
const KEYS=['schema','domain','trustKeyId','trustPublicKeySpkiSha256','proofArtifactSha256','proofExecutedAtMs','independentConfirmedAtMs','approvalIssuedAtMs','approvalExpiresAtMs','vercelTeam','vercelProject','vercelProjectId','vercelTarget','deploymentId','commitSha','branch','deploymentHostname','canonicalProductionAlias','supabaseProjectRef','proofProductionIdentityExact','proofSupabaseUrlExact','proofCredentialExact','productionStepGo'];
const fail=(m)=>{console.error(m);process.exit(1);};
const loadKey=(b64,sha)=>{const der=Buffer.from(b64,'base64');if(createHash('sha256').update(der).digest('hex')!==sha)fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');const key=createPublicKey({key:der,type:'spki',format:'der'});if(key.asymmetricKeyType!=='ed25519')fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');return key;};
const canonical=(obj)=>{if(!obj||typeof obj!=='object'||Array.isArray(obj))fail('HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN');const seen=new Set(Object.keys(obj));for(const k of KEYS){if(!seen.has(k))fail('HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN');seen.delete(k);}if(seen.size)fail('HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN');const ordered={};for(const k of KEYS)ordered[k]=obj[k];return JSON.stringify(ordered);};
const int=(v)=>typeof v==='number'&&Number.isSafeInteger(v);
const sigOk=(v)=>typeof v==='string'&&/^[A-Za-z0-9_-]{86}$/.test(v)&&Buffer.from(v,'base64url').length===64;
const _cli=process.argv.includes('--')?process.argv.slice(process.argv.indexOf('--')+1):process.argv.slice(1);
const [artifactPath,approvalPath,sigPath,stepGo]=_cli;
const env=(k)=>process.env[k]??'';
if(!artifactPath||!approvalPath||!sigPath||!stepGo)fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISSING');
const artifact=readFileSync(artifactPath);
if(artifact.length<1||artifact.length>2048)fail('HOLD_FRESH_EXECUTION_EVIDENCE_ARTIFACT_UNREADABLE');
const artifactSha=createHash('sha256').update(artifact).digest('hex');
let proof;try{proof=JSON.parse(artifact.toString('utf8').trim());}catch{fail('HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN');}
const proofRaw=JSON.stringify({deployment:proof.deployment,commit:proof.commit,productionIdentityExact:true,supabaseUrlExact:true,credentialExact:true});
if(artifact.toString('utf8').trim()!==proofRaw||proof.productionIdentityExact!==true||proof.supabaseUrlExact!==true||proof.credentialExact!==true)fail('HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN');
const approvalRaw=readFileSync(approvalPath,'utf8').trim();
let approvalObj;try{approvalObj=JSON.parse(approvalRaw);}catch{fail('HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN');}
if(canonical(approvalObj)!==approvalRaw)fail('HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN');
const sigRaw=readFileSync(sigPath,'utf8').trim();
if(!sigOk(sigRaw))fail('HOLD_FRESH_EXECUTION_SIGNATURE_INVALID');
const anchor=TRUST.find((row)=>row.id===approvalObj.trustKeyId&&row.sha===approvalObj.trustPublicKeySpkiSha256);
if(!anchor)fail('HOLD_FRESH_EXECUTION_SIGNATURE_INVALID');
const key=loadKey(anchor.b64,anchor.sha);
const message=Buffer.from(JSON.stringify([DOMAIN,JSON.parse(canonical(approvalObj))]));
if(!verify(null,message,key,Buffer.from(sigRaw,'base64url')))fail('HOLD_FRESH_EXECUTION_SIGNATURE_INVALID');
const now=Date.now();
const {proofExecutedAtMs,independentConfirmedAtMs,approvalIssuedAtMs,approvalExpiresAtMs}=approvalObj;
if(!int(proofExecutedAtMs)||!int(independentConfirmedAtMs)||!int(approvalIssuedAtMs)||!int(approvalExpiresAtMs))fail('HOLD_FRESH_EXECUTION_EVIDENCE_STALE');
if(approvalExpiresAtMs-approvalIssuedAtMs>MAX_TTL||approvalExpiresAtMs-approvalIssuedAtMs<=0)fail('HOLD_FRESH_EXECUTION_EVIDENCE_STALE');
if(proofExecutedAtMs>now||independentConfirmedAtMs<proofExecutedAtMs||approvalIssuedAtMs<independentConfirmedAtMs||approvalExpiresAtMs<=approvalIssuedAtMs)fail('HOLD_FRESH_EXECUTION_EVIDENCE_STALE');
if(now<approvalIssuedAtMs||now>=approvalExpiresAtMs||now-proofExecutedAtMs>MAX_PROOF_AGE)fail('HOLD_FRESH_EXECUTION_EVIDENCE_STALE');
if(approvalObj.schema!==SCHEMA||approvalObj.domain!==DOMAIN)fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');
if(approvalObj.proofArtifactSha256!==artifactSha)fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');
if(approvalObj.productionStepGo!==stepGo)fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');
if(approvalObj.deploymentId!==proof.deployment||approvalObj.commitSha!==proof.commit)fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');
if(approvalObj.deploymentId===HISTORICAL_DPL&&approvalObj.commitSha===HISTORICAL_COMMIT)fail('HOLD_HISTORICAL_CLOSE_REUSED_AS_FRESH_EXECUTION');
if(env('M55_R8_FRESH_VERCEL_TEAM')!==PINNED_TEAM||env('M55_R8_FRESH_VERCEL_PROJECT')!==PINNED_PROJECT||env('M55_R8_FRESH_VERCEL_PROJECT_ID')!==PINNED_PROJECT_ID||env('M55_R8_FRESH_VERCEL_TARGET')!=='production'||env('M55_R8_FRESH_BRANCH')!==PINNED_BRANCH||env('M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS')!==PINNED_ALIAS||env('M55_R8_FRESH_CANONICAL_ALIAS_BOUND')!=='true'||env('M55_R8_FRESH_SUPABASE_REF')!==PINNED_REF)fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');
if(env('M55_R8_FRESH_DEPLOYMENT_ID')!==approvalObj.deploymentId||env('M55_R8_FRESH_COMMIT_SHA')!==approvalObj.commitSha||env('M55_R8_FRESH_DEPLOYMENT_HOSTNAME')!==approvalObj.deploymentHostname||approvalObj.vercelTeam!==PINNED_TEAM||approvalObj.vercelProject!==PINNED_PROJECT||approvalObj.vercelProjectId!==PINNED_PROJECT_ID||approvalObj.vercelTarget!=='production'||approvalObj.branch!==PINNED_BRANCH||approvalObj.canonicalProductionAlias!==PINNED_ALIAS||approvalObj.supabaseProjectRef!==PINNED_REF)fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');
if(!/^dpl_[a-zA-Z0-9]{8,64}$/.test(approvalObj.deploymentId)||!/^[a-f0-9]{40}$/.test(approvalObj.commitSha)||!HOST_RE.test(approvalObj.deploymentHostname))fail('HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH');
if(approvalObj.proofProductionIdentityExact!==true||approvalObj.proofSupabaseUrlExact!==true||approvalObj.proofCredentialExact!==true)fail('HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN');
console.log('FRESH_EXECUTION_EVIDENCE_VERIFIED');`;
}

function decodeEmbeddedProductionVerifierSources(humanText) {
  const out = [];
  for (const line of humanText.split('\n')) {
    if (!line.includes('FRESH_VERIFY_OUT=') || !line.includes('base64 -d')) continue;
    const b64 = line.match(/printf '%s' '([^']+)' \| base64 -d/)?.[1];
    const stepGo = line.match(/'(STEP_[^']+)'\s+2>&1\)/)?.[1];
    if (b64 && stepGo) {
      out.push({ stepGo, source: Buffer.from(b64, 'base64').toString('utf8') });
    }
  }
  return out;
}

function analyzeVerifierTrust(source) {
  const trustMatch = source.match(/const TRUST=\[([\s\S]*?)\];/);
  if (!trustMatch) return { count: 0, ids: [], syntheticCount: 0 };
  const body = trustMatch[1];
  const ids = [...body.matchAll(/id:'([^']+)'/g)].map((m) => m[1]);
  const syntheticCount = ids.filter((id) => id.includes('synthetic') || id.includes('validation-disposable')).length;
  return { count: ids.length, ids, syntheticCount };
}

function runVerifierSource(source, { artifactPath, approvalPath, signaturePath, stepGo }, extraEnv = {}) {
  return spawnSync('node', ['--input-type=module', '-e', source, '--', artifactPath, approvalPath, signaturePath, stepGo], {
    encoding: 'utf8',
    cwd: REPO,
    env: { ...process.env, ...freshMetadataEnv(), ...extraEnv },
  });
}

const HISTORICAL_CLOSE = {
  M55_R8_PROVIDER_BINDING_EVIDENCE_REF: CITATION,
  M55_R8_BINDING_CLOSE_DEPLOYMENT_ID: HISTORICAL_DPL,
  M55_R8_BINDING_CLOSE_COMMIT: HISTORICAL_COMMIT,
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
};

function canonicalProofStdout(deployment, commit) {
  return JSON.stringify({
    deployment,
    commit,
    productionIdentityExact: true,
    supabaseUrlExact: true,
    credentialExact: true,
  });
}

function writeProofArtifact(deployment, commit, { content } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'm55-r8-proof-'));
  const path = join(dir, 'runtime-proof.stdout.json');
  const stdout = content ?? canonicalProofStdout(deployment, commit);
  writeFileSync(path, stdout, 'utf8');
  const hash = createHash('sha256').update(stdout).digest('hex');
  return { path, hash, dir, stdout };
}

function canonicalApprovalObject(fields) {
  const obj = {};
  for (const key of APPROVAL_KEYS) obj[key] = fields[key];
  return obj;
}

function canonicalApprovalJson(fields) {
  return JSON.stringify(canonicalApprovalObject(fields));
}

function signApproval(approvalFields, privateKey) {
  const approval = canonicalApprovalObject(approvalFields);
  const message = Buffer.from(JSON.stringify([FRESH_EXECUTION_EVIDENCE_DOMAIN, approval]));
  const signature = sign(null, message, privateKey).toString('base64url');
  return { approval, approvalJson: JSON.stringify(approval), signature };
}

function writeSignedEvidenceBundle({
  deployment,
  commit,
  hostname,
  stepGo,
  approvalOverrides = {},
  proofContent,
  signingPrivateKey,
  trustKeyId,
  trustSpkiSha,
  trustRow,
} = {}) {
  const disposable = defaultDisposableTrust();
  const resolvedTrust =
    trustRow ??
    ({
      id: trustKeyId ?? disposable.trustRow.id,
      b64: disposable.trustRow.b64,
      sha: trustSpkiSha ?? disposable.trustRow.sha,
    });
  const resolvedPrivateKey = signingPrivateKey ?? disposable.privateKey;
  const artifact = writeProofArtifact(deployment, commit, { content: proofContent });
  const now = Date.now();
  const times = {
    proofExecutedAtMs: now - 120_000,
    independentConfirmedAtMs: now - 60_000,
    approvalIssuedAtMs: now - 30_000,
    approvalExpiresAtMs: now + FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS - 30_000,
  };
  const approvalFields = {
    schema: FRESH_EXECUTION_EVIDENCE_SCHEMA,
    domain: FRESH_EXECUTION_EVIDENCE_DOMAIN,
    trustKeyId: resolvedTrust.id,
    trustPublicKeySpkiSha256: resolvedTrust.sha,
    proofArtifactSha256: artifact.hash,
    ...times,
    vercelTeam: 'm55-official',
    vercelProject: 'm55-webv2',
    vercelProjectId: 'prj_xV9X6WGhIkBoowsrak8qQPJVJJbX',
    vercelTarget: 'production',
    deploymentId: deployment,
    commitSha: commit,
    branch: 'main',
    deploymentHostname: hostname,
    canonicalProductionAlias: 'm-55.jp',
    supabaseProjectRef: 'hsdxixvoijuujhpyxgdo',
    proofProductionIdentityExact: true,
    proofSupabaseUrlExact: true,
    proofCredentialExact: true,
    productionStepGo: stepGo,
    ...approvalOverrides,
  };
  const signed = signApproval(approvalFields, resolvedPrivateKey);
  const approvalPath = join(artifact.dir, 'approval.json');
  const signaturePath = join(artifact.dir, 'signature.b64url');
  writeFileSync(approvalPath, signed.approvalJson, 'utf8');
  writeFileSync(signaturePath, signed.signature, 'utf8');
  return {
    artifact,
    approvalPath,
    signaturePath,
    approvalFields,
    signed,
    trustRow: resolvedTrust,
    signingPrivateKey: resolvedPrivateKey,
  };
}

function freshMetadataEnv(overrides = {}) {
  return {
    M55_R8_FRESH_VERCEL_TEAM: 'm55-official',
    M55_R8_FRESH_VERCEL_PROJECT: 'm55-webv2',
    M55_R8_FRESH_VERCEL_PROJECT_ID: 'prj_xV9X6WGhIkBoowsrak8qQPJVJJbX',
    M55_R8_FRESH_VERCEL_TARGET: 'production',
    M55_R8_FRESH_DEPLOYMENT_ID: FRESH_DPL,
    M55_R8_FRESH_COMMIT_SHA: FRESH_COMMIT,
    M55_R8_FRESH_BRANCH: 'main',
    M55_R8_FRESH_DEPLOYMENT_HOSTNAME: FRESH_HOST,
    M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS: 'm-55.jp',
    M55_R8_FRESH_CANONICAL_ALIAS_BOUND: 'true',
    M55_R8_FRESH_SUPABASE_REF: 'hsdxixvoijuujhpyxgdo',
    ...overrides,
  };
}

function acceptedStepEnv(stepGo, freshOverrides = {}, bundleOpts = {}) {
  const deployment = freshOverrides.M55_R8_FRESH_DEPLOYMENT_ID ?? FRESH_DPL;
  const commit = freshOverrides.M55_R8_FRESH_COMMIT_SHA ?? FRESH_COMMIT;
  const hostname = freshOverrides.M55_R8_FRESH_DEPLOYMENT_HOSTNAME ?? FRESH_HOST;
  const bundle = writeSignedEvidenceBundle({
    deployment,
    commit,
    hostname,
    stepGo,
    ...bundleOpts,
  });
  return {
    ...HISTORICAL_CLOSE,
    ...freshMetadataEnv({
      M55_R8_FRESH_DEPLOYMENT_ID: deployment,
      M55_R8_FRESH_COMMIT_SHA: commit,
      M55_R8_FRESH_DEPLOYMENT_HOSTNAME: hostname,
      ...freshOverrides,
    }),
    M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH: bundle.artifact.path,
    M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH: bundle.approvalPath,
    M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH: bundle.signaturePath,
    M55_R8_PROVIDER_PRODUCTION_STEP_GO: stepGo,
  };
}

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

const POSITIVE_MARKERS = [
  'HISTORICAL_BINDING_CLOSE_CONSUMED',
  'FRESH_EXECUTION_EVIDENCE_ACCEPTED',
  'PRODUCTION_BINDING_GATE_READY',
];

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function isolatedEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const key of Object.keys(env)) {
    if (
      key.startsWith('M55_R8_PROVIDER_') ||
      key.startsWith('M55_R8_BINDING_CLOSE_') ||
      key.startsWith('M55_R8_FRESH_')
    ) {
      if (!(key in extra)) delete env[key];
    }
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
  const markersOk = POSITIVE_MARKERS.every((m) => action.out.includes(m));
  const stoppedBeforeAcquire = !/m55_r8_prod_acquire_pg_connection|Confirm the fresh Supabase Dashboard identity|SQL_BASE=/.test(action.out);
  return {
    case: caseId,
    markers_ok: markersOk,
    stopped_before_acquire: stoppedBeforeAcquire,
    detail: (action.out || '').slice(0, 400),
    pass: action.code === 0 && markersOk && stoppedBeforeAcquire && !/HOLD_/.test(action.out),
  };
}

function runIsolationVerifier(stepGo, bundleOpts = {}, verifierStepGo = stepGo) {
  const trust = defaultDisposableTrust();
  const bundle = writeSignedEvidenceBundle({
    deployment: FRESH_DPL,
    commit: FRESH_COMMIT,
    hostname: FRESH_HOST,
    stepGo,
    trustRow: trust.trustRow,
    signingPrivateKey: trust.privateKey,
    ...bundleOpts,
  });
  const source = buildFreshExecutionVerifierNodeSource([trust.trustRow]);
  const r = runVerifierSource(
    source,
    {
      artifactPath: bundle.artifact.path,
      approvalPath: bundle.approvalPath,
      signaturePath: bundle.signaturePath,
      stepGo: verifierStepGo,
    },
    bundleOpts.freshEnvOverrides ?? {},
  );
  return { code: r.status ?? 1, out: `${r.stdout || ''}${r.stderr || ''}`, bundle };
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

const VERDICT_GREEN = 'SIGNED_EXECUTION_EVIDENCE_ACCEPTANCE_AFFECTED_GREEN';

const result = {
  schema: 'm55.r8.provider-p1-p2.validation.signed-execution-evidence-acceptance',
  registered_public_key: {
    trustKeyId: R8_PRODUCTION_RUNTIME_BINDING_TRUST_KEY_ID,
    spkiDerSha256: R8_PRODUCTION_RUNTIME_BINDING_PUBLIC_KEY_SPKI_DER_SHA256,
  },
  trust_boundary:
    'Production embedded verifier trusts exactly one registered Human Ed25519 anchor; disposable keys exist only in isolated validation verifier (never in Human index).',
  ttl_authority: TTL_AUTHORITY_REF,
  production_trust_anchor_count: 1,
  decoded_production_verifiers: [],
  verdict: 'HOLD',
  git_head: execSync(`git -C ${JSON.stringify(REPO)} rev-parse HEAD`, { encoding: 'utf8' }).trim(),
  production_connection: false,
  db_or_psql: false,
  production_http: false,
  sql_regenerated: false,
  no_replay: {
    prior_binding_close_consumption_green: true,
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
  private_evidence_route: 'scripts/production/m55_r8_runtime_binding_proof.ts',
};

try {
  const human = readFileSync(ARTIFACTS.humanIndex, 'utf8');
  const generator = readFileSync(ARTIFACTS.generator, 'utf8');
  const decodedProductionVerifiers = decodeEmbeddedProductionVerifierSources(human);
  result.decoded_production_verifiers = decodedProductionVerifiers.map(({ stepGo, source }) => ({
    stepGo,
    trust: analyzeVerifierTrust(source),
  }));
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
  push('historical_close_deployment_pin', human.includes(HISTORICAL_DPL) && generator.includes(HISTORICAL_DPL));
  push('historical_close_commit_pin', human.includes(HISTORICAL_COMMIT) && generator.includes(HISTORICAL_COMMIT));
  push('fresh_main_not_substituted_as_close_commit', !human.includes(`M55_R8_BINDING_CLOSE_COMMIT" != 'fff0cdc283093533ae2ee3ab1dae931ad7def1ef'`));
  push(
    'consumption_not_preapply_approval',
    human.includes('Historical close consumption is not Production preapply or apply approval.') &&
      generator.includes('Historical close consumption is not Production preapply or apply approval.'),
  );
  push('human_step_go_pins', STEP_MARKERS.every(([, , stepGo]) => human.includes(`M55_R8_PROVIDER_PRODUCTION_STEP_GO" != '${stepGo}'`)));
  push(
    'generator_step_go_pins',
    ['STEP_0_PREAPPLY', 'STEP_1_P1_APPLY', 'STEP_2_AFTER_P1', 'STEP_3_P2_APPLY', 'STEP_4_AFTER_P2'].every((s) => generator.includes(`stepGo: '${s}'`)),
  );
  push(
    'human_generator_gate_ready_marker',
    (human.match(/PRODUCTION_BINDING_GATE_READY/g) || []).length === 5 && generator.includes("printf 'PRODUCTION_BINDING_GATE_READY\\\\n'"),
  );
  push('no_fresh_binding_contract', !human.includes('M55_R8_FRESH_BINDING_') && !generator.includes('M55_R8_FRESH_BINDING_'));
  push(
    'fresh_deployment_not_git_pinned',
    !human.includes(`M55_R8_FRESH_DEPLOYMENT_ID" != '${FRESH_DPL}'`) && !generator.includes(`M55_R8_FRESH_DEPLOYMENT_ID" != '${FRESH_DPL}'`),
  );
  push(
    'private_evidence_route_referenced',
    human.includes('m55_r8_runtime_binding_proof.ts') && generator.includes('m55_r8_runtime_binding_proof.ts'),
  );
  push(
    'historical_reuse_hold_present',
    generator.includes('HOLD_HISTORICAL_CLOSE_REUSED_AS_FRESH_EXECUTION') &&
      (human.includes('HOLD_HISTORICAL_CLOSE_REUSED_AS_FRESH_EXECUTION') || human.includes('base64 -d')),
  );
  push(
    'no_env_only_fresh_proof_contract',
    !human.includes('M55_R8_FRESH_PROOF_DEPLOYMENT_ID') &&
      !generator.includes('M55_R8_FRESH_PROOF_DEPLOYMENT_ID') &&
      !human.includes('M55_R8_FRESH_EXECUTION_EVIDENCE_SHA256:-') &&
      !human.includes('M55_R8_FRESH_EXECUTION_EVIDENCE_IDENTITY:-'),
  );
  push(
    'signed_approval_paths_present',
    human.includes('M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH') &&
      human.includes('M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH') &&
      generator.includes('M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH'),
  );
  push(
    'human_ed25519_anchor_pinned',
    generator.includes(R8_PRODUCTION_RUNTIME_BINDING_TRUST_KEY_ID) &&
      generator.includes(R8_PRODUCTION_RUNTIME_BINDING_PUBLIC_KEY_SPKI_DER_SHA256) &&
      (human.includes(R8_PRODUCTION_RUNTIME_BINDING_TRUST_KEY_ID) || human.includes('base64 -d')),
  );
  push(
    'execution_evidence_domain_separated',
    generator.includes(FRESH_EXECUTION_EVIDENCE_DOMAIN) &&
      !generator.includes('m55-r8-production-runtime-auth-v1') &&
      human.includes(FRESH_EXECUTION_EVIDENCE_DOMAIN),
  );
  push(
    'node_signature_verifier_embedded',
    generator.includes('HOLD_FRESH_EXECUTION_SIGNATURE_INVALID') &&
      (human.includes('HOLD_FRESH_EXECUTION_SIGNATURE_INVALID') ||
        (human.includes('base64 -d') && human.includes('FRESH_VERIFY_OUT'))),
  );
  push('self_declared_boolean_rejected_path', human.includes('self-declared booleans are not binding proof'));
  const generatorTrustBody = generator.match(/const TRUST=\[([^\]]+)\]/)?.[1] ?? '';
  push(
    'generator_production_trust_human_only',
    !generator.includes('SYNTHETIC_TEST') &&
      !generator.includes('m55-r8-synthetic') &&
      (generatorTrustBody.match(/\{id:/g) || []).length === 1 &&
      generator.includes('HUMAN_ED25519_TRUST_KEY_ID'),
  );
  push(
    'candidate_fixed_synthetic_private_key_removed',
    !generator.includes('SYNTHETIC_TEST_PRIVATE_KEY') &&
      !generator.includes('ec69d8456730a5afb49b0037f83f9e72156b8619d77ca843c3d9d81304657a19'),
  );
  push('decoded_production_verifier_step_count', decodedProductionVerifiers.length === 5);
  for (const { stepGo, source } of decodedProductionVerifiers) {
    const trust = analyzeVerifierTrust(source);
    push(`decoded_verifier_${stepGo}_trust_count_1`, trust.count === 1, `count=${trust.count}`);
    push(
      `decoded_verifier_${stepGo}_human_anchor_only`,
      trust.count === 1 &&
        trust.syntheticCount === 0 &&
        trust.ids[0] === R8_PRODUCTION_RUNTIME_BINDING_TRUST_KEY_ID &&
        source.includes(R8_PRODUCTION_RUNTIME_BINDING_PUBLIC_KEY_SPKI_DER_SHA256),
      trust.ids.join(','),
    );
    push(`decoded_verifier_${stepGo}_no_synthetic_substring`, !source.includes('m55-r8-synthetic'));
  }

  result.static = { checks, ok: checks.every((c) => c.ok), count: checks.length };
  result.artifact_sha256 = Object.fromEntries(Object.entries(ARTIFACTS).map(([k, p]) => [k, sha256(p)]));
  result.secret_hits = Object.fromEntries(
    Object.entries(ARTIFACTS)
      .filter(([k]) => k !== 'acquire' && k !== 'validation')
      .map(([k, p]) => [k, secretHits(readFileSync(p, 'utf8'))]),
  );
  if (!result.static.ok) {
    throw new Error(`static_hold:${result.static.checks.filter((c) => !c.ok).map((c) => c.name).join(',')}`);
  }
  if (Object.values(result.secret_hits).some((hits) => hits.length > 0)) {
    throw new Error('secret_hits_present');
  }

  const step0 = extractStepSlice(human, STEP_MARKERS[0][0], STEP_MARKERS[0][1]);
  const accept0 = acceptedStepEnv('STEP_0_PREAPPLY');

  result.runtime.affected_cases.push(
    negRecord('missing_evidence', runSlice(step0, {}), 'HOLD_BINDING_EVIDENCE_REF_UNSET'),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'arbitrary_citation',
      runSlice(step0, { ...accept0, M55_R8_PROVIDER_BINDING_EVIDENCE_REF: 'ARBITRARY_STRING_NOT_INDEPENDENT_EVIDENCE' }),
      'HOLD_BINDING_EVIDENCE_REF_NOT_INDEPENDENT_CITATION',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord('resolved_only', runSlice(step0, { M55_R8_PROVIDER_BINDING_EVIDENCE_REF: 'RESOLVED' }), 'HOLD_BINDING_EVIDENCE_REF_NOT_INDEPENDENT_CITATION'),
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
        ...accept0,
        M55_R8_BINDING_CLOSE_DEPLOYMENT_ID: 'dpl_wrongDeploymentIdentity01',
      }),
      'HOLD_BINDING_CLOSE_EVIDENCE_MISMATCH',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'commit_mismatch',
      runSlice(step0, {
        ...accept0,
        M55_R8_BINDING_CLOSE_COMMIT: 'ffffffffffffffffffffffffffffffffffffffff',
      }),
      'HOLD_BINDING_CLOSE_EVIDENCE_MISMATCH',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'project_ref_mismatch',
      runSlice(step0, {
        ...accept0,
        M55_R8_BINDING_CLOSE_SUPABASE_REF: 'wrongprojectrefvalue01',
      }),
      'HOLD_BINDING_CLOSE_EVIDENCE_MISMATCH',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'preview_production_mix_historical',
      runSlice(step0, {
        ...accept0,
        M55_R8_BINDING_CLOSE_ENVIRONMENT: 'preview',
      }),
      'HOLD_BINDING_CLOSE_EVIDENCE_MISMATCH',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'result_flag_false',
      runSlice(step0, { ...accept0, M55_R8_BINDING_CLOSE_CREDENTIAL_EXACT: 'false' }),
      'HOLD_BINDING_CLOSE_RESULT_NOT_GREEN',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'exit_code_nonzero',
      runSlice(step0, { ...accept0, M55_R8_BINDING_CLOSE_EXIT_CODE: '1' }),
      'HOLD_BINDING_CLOSE_RESULT_NOT_GREEN',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'missing_fresh_execution_evidence',
      runSlice(step0, { ...HISTORICAL_CLOSE, M55_R8_PROVIDER_PRODUCTION_STEP_GO: 'STEP_0_PREAPPLY' }),
      'HOLD_FRESH_EXECUTION_EVIDENCE_MISSING',
    ),
  );
  const baseBundle = writeSignedEvidenceBundle({
    deployment: FRESH_DPL,
    commit: FRESH_COMMIT,
    hostname: FRESH_HOST,
    stepGo: 'STEP_0_PREAPPLY',
  });
  result.runtime.affected_cases.push(
    negRecord(
      'arbitrary_artifact_self_hash_without_signature',
      runSlice(step0, {
        ...HISTORICAL_CLOSE,
        ...freshMetadataEnv(),
        M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH: baseBundle.artifact.path,
        M55_R8_PROVIDER_PRODUCTION_STEP_GO: 'STEP_0_PREAPPLY',
      }),
      'HOLD_FRESH_EXECUTION_EVIDENCE_MISSING',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'missing_signed_approval_files',
      runSlice(step0, {
        ...HISTORICAL_CLOSE,
        ...freshMetadataEnv(),
        M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH: baseBundle.artifact.path,
        M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH: baseBundle.approvalPath,
        M55_R8_PROVIDER_PRODUCTION_STEP_GO: 'STEP_0_PREAPPLY',
      }),
      'HOLD_FRESH_EXECUTION_EVIDENCE_MISSING',
    ),
  );
  const wrongKeyBundle = writeSignedEvidenceBundle({
    deployment: FRESH_DPL,
    commit: FRESH_COMMIT,
    hostname: FRESH_HOST,
    stepGo: 'STEP_0_PREAPPLY',
    signingPrivateKey: otherTestPrivateKey(),
    trustKeyId: 'm55-r8-unknown-test-ed25519-v1',
    trustSpkiSha: 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
  });
  result.runtime.affected_cases.push(
    negRecord(
      'wrong_key_signature',
      runSlice(step0, {
        ...HISTORICAL_CLOSE,
        ...freshMetadataEnv(),
        M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH: wrongKeyBundle.artifact.path,
        M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH: wrongKeyBundle.approvalPath,
        M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH: wrongKeyBundle.signaturePath,
        M55_R8_PROVIDER_PRODUCTION_STEP_GO: 'STEP_0_PREAPPLY',
      }),
      'HOLD_FRESH_EXECUTION_SIGNATURE_INVALID',
    ),
  );
  const badSigBundle = writeSignedEvidenceBundle({
    deployment: FRESH_DPL,
    commit: FRESH_COMMIT,
    hostname: FRESH_HOST,
    stepGo: 'STEP_0_PREAPPLY',
  });
  writeFileSync(badSigBundle.signaturePath, 'A'.repeat(86), 'utf8');
  result.runtime.affected_cases.push(
    negRecord(
      'bad_signature',
      runSlice(step0, {
        ...HISTORICAL_CLOSE,
        ...freshMetadataEnv(),
        M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH: badSigBundle.artifact.path,
        M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH: badSigBundle.approvalPath,
        M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH: badSigBundle.signaturePath,
        M55_R8_PROVIDER_PRODUCTION_STEP_GO: 'STEP_0_PREAPPLY',
      }),
      'HOLD_FRESH_EXECUTION_SIGNATURE_INVALID',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'wrong_domain',
      runIsolationVerifier('STEP_0_PREAPPLY', { approvalOverrides: { domain: 'm55-r8-wrong-domain-v1' } }),
      'HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'wrong_step_in_approval',
      runIsolationVerifier('STEP_0_PREAPPLY', { approvalOverrides: { productionStepGo: 'STEP_3_P2_APPLY' } }),
      'HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH',
    ),
  );
  const tamperBundle = writeSignedEvidenceBundle({
    deployment: FRESH_DPL,
    commit: FRESH_COMMIT,
    hostname: FRESH_HOST,
    stepGo: 'STEP_0_PREAPPLY',
  });
  writeFileSync(tamperBundle.approvalPath, `${tamperBundle.signed.approvalJson}x`, 'utf8');
  result.runtime.affected_cases.push(
    negRecord(
      'approval_payload_tampered',
      runSlice(step0, {
        ...HISTORICAL_CLOSE,
        ...freshMetadataEnv(),
        M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH: tamperBundle.artifact.path,
        M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH: tamperBundle.approvalPath,
        M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH: tamperBundle.signaturePath,
        M55_R8_PROVIDER_PRODUCTION_STEP_GO: 'STEP_0_PREAPPLY',
      }),
      'HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN',
    ),
  );
  const postSignTamper = writeSignedEvidenceBundle({
    deployment: FRESH_DPL,
    commit: FRESH_COMMIT,
    hostname: FRESH_HOST,
    stepGo: 'STEP_0_PREAPPLY',
  });
  writeFileSync(postSignTamper.artifact.path, `${postSignTamper.artifact.stdout}x`, 'utf8');
  result.runtime.affected_cases.push(
    negRecord(
      'artifact_tampered_after_signature',
      runSlice(step0, {
        ...HISTORICAL_CLOSE,
        ...freshMetadataEnv(),
        M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH: postSignTamper.artifact.path,
        M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH: postSignTamper.approvalPath,
        M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH: postSignTamper.signaturePath,
        M55_R8_PROVIDER_PRODUCTION_STEP_GO: 'STEP_0_PREAPPLY',
      }),
      ['HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH', 'HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN'],
    ),
  );
  const extraFieldBundle = writeSignedEvidenceBundle({
    deployment: FRESH_DPL,
    commit: FRESH_COMMIT,
    hostname: FRESH_HOST,
    stepGo: 'STEP_0_PREAPPLY',
  });
  const extraApproval = JSON.parse(readFileSync(extraFieldBundle.approvalPath, 'utf8'));
  extraApproval.unapprovedExtension = true;
  writeFileSync(extraFieldBundle.approvalPath, `${JSON.stringify(extraApproval)}`, 'utf8');
  result.runtime.affected_cases.push(
    negRecord(
      'unsigned_extra_field',
      runSlice(step0, {
        ...HISTORICAL_CLOSE,
        ...freshMetadataEnv(),
        M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH: extraFieldBundle.artifact.path,
        M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH: extraFieldBundle.approvalPath,
        M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH: extraFieldBundle.signaturePath,
        M55_R8_PROVIDER_PRODUCTION_STEP_GO: 'STEP_0_PREAPPLY',
      }),
      'HOLD_FRESH_EXECUTION_RESULT_NOT_GREEN',
    ),
  );
  const now = Date.now();
  result.runtime.affected_cases.push(
    negRecord(
      'expired_approval',
      runIsolationVerifier('STEP_0_PREAPPLY', {
        approvalOverrides: {
          approvalIssuedAtMs: now - 200_000,
          approvalExpiresAtMs: now - 10_000,
        },
      }),
      'HOLD_FRESH_EXECUTION_EVIDENCE_STALE',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'future_proof_time',
      runIsolationVerifier('STEP_0_PREAPPLY', { approvalOverrides: { proofExecutedAtMs: now + 120_000 } }),
      'HOLD_FRESH_EXECUTION_EVIDENCE_STALE',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'invalid_time_order',
      runIsolationVerifier('STEP_0_PREAPPLY', {
        approvalOverrides: { independentConfirmedAtMs: now - 180_000, proofExecutedAtMs: now - 60_000 },
      }),
      'HOLD_FRESH_EXECUTION_EVIDENCE_STALE',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'historical_close_reused_as_fresh',
      runIsolationVerifier('STEP_0_PREAPPLY', {
        deployment: HISTORICAL_DPL,
        commit: HISTORICAL_COMMIT,
        hostname: 'm55-webv2-9nffj6uae-m55-official.vercel.app',
      }),
      'HOLD_HISTORICAL_CLOSE_REUSED_AS_FRESH_EXECUTION',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'fresh_metadata_team_mismatch',
      runIsolationVerifier('STEP_0_PREAPPLY', { freshEnvOverrides: { M55_R8_FRESH_VERCEL_TEAM: 'wrong-team-slug' } }),
      'HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'fresh_preview_target',
      runIsolationVerifier('STEP_0_PREAPPLY', { freshEnvOverrides: { M55_R8_FRESH_VERCEL_TARGET: 'preview' } }),
      'HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'fresh_canonical_alias_mismatch',
      runIsolationVerifier('STEP_0_PREAPPLY', {
        freshEnvOverrides: { M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS: 'wrong.example.com' },
      }),
      'HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'fresh_deployment_env_mismatch',
      runIsolationVerifier('STEP_0_PREAPPLY', {
        freshEnvOverrides: { M55_R8_FRESH_COMMIT_SHA: 'cccccccccccccccccccccccccccccccccccccccc' },
      }),
      'HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'missing_production_step_go',
      runSlice(step0, Object.fromEntries(Object.entries(accept0).filter(([k]) => k !== 'M55_R8_PROVIDER_PRODUCTION_STEP_GO'))),
      ['HOLD_PRODUCTION_STEP_GO_MISSING', 'HOLD_FRESH_EXECUTION_SIGNATURE_INVALID'],
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'self_declared_true_not_proof',
      runSlice(step0, { M55_R8_PROVIDER_BINDING_EVIDENCE_REF: 'TRUE' }),
      'HOLD_BINDING_EVIDENCE_REF_NOT_INDEPENDENT_CITATION',
    ),
  );

  result.runtime.affected_cases.push(
    negRecord(
      'production_bash_gate_rejects_disposable_signature',
      runSlice(step0, accept0),
      'HOLD_FRESH_EXECUTION_SIGNATURE_INVALID',
    ),
  );

  const disposablePositive = runIsolationVerifier('STEP_0_PREAPPLY');
  result.runtime.positive = {
    case: 'isolated_disposable_verifier_accepts_synthetic_signature',
    pass:
      disposablePositive.code === 0 &&
      disposablePositive.out.includes('FRESH_EXECUTION_EVIDENCE_VERIFIED') &&
      !disposablePositive.out.includes('HOLD_'),
    detail: disposablePositive.out.slice(0, 400),
  };

  for (const { stepGo, source } of decodedProductionVerifiers) {
    const bundle = writeSignedEvidenceBundle({
      deployment: FRESH_DPL,
      commit: FRESH_COMMIT,
      hostname: FRESH_HOST,
      stepGo,
    });
    const prodRun = runVerifierSource(source, {
      artifactPath: bundle.artifact.path,
      approvalPath: bundle.approvalPath,
      signaturePath: bundle.signaturePath,
      stepGo,
    });
    result.runtime.affected_cases.push(
      negRecord(
        `production_embedded_verifier_rejects_disposable_${stepGo}`,
        { code: prodRun.status ?? 1, out: `${prodRun.stdout || ''}${prodRun.stderr || ''}` },
        'HOLD_FRESH_EXECUTION_SIGNATURE_INVALID',
      ),
    );
    const isolationOk = runIsolationVerifier(stepGo);
    result.runtime.affected_cases.push({
      case: `isolated_verifier_accepts_disposable_${stepGo}`,
      expect_hold: [],
      hold_matched: false,
      stopped_before_acquire: true,
      detail: isolationOk.out.slice(0, 200),
      pass: isolationOk.code === 0 && isolationOk.out.includes('FRESH_EXECUTION_EVIDENCE_VERIFIED'),
    });
  }

  const laterSteps = STEP_MARKERS.slice(1).map(([start, end, stepGo]) => {
    const slice = extractStepSlice(human, start, end);
    return negRecord(
      `${stepGo}_rejects_step0_go`,
      runSlice(slice, accept0),
      ['HOLD_FRESH_EXECUTION_SIGNATURE_INVALID', 'HOLD_FRESH_EXECUTION_EVIDENCE_MISMATCH', 'HOLD_PRODUCTION_STEP_GO_MISSING'],
    );
  });
  for (const row of laterSteps) {
    result.runtime.affected_cases.push(row);
  }

  const required = [
    'missing_evidence',
    'deployment_mismatch',
    'missing_fresh_execution_evidence',
    'arbitrary_artifact_self_hash_without_signature',
    'production_bash_gate_rejects_disposable_signature',
    'wrong_key_signature',
    'bad_signature',
    'wrong_domain',
    'wrong_step_in_approval',
    'artifact_tampered_after_signature',
    'expired_approval',
    'future_proof_time',
    'historical_close_reused_as_fresh',
    'missing_production_step_go',
  ];
  const ran = new Set(result.runtime.affected_cases.map((n) => n.case));
  result.unimplemented_cases = required.filter((c) => !ran.has(c));
  const isolationStepPasses = result.runtime.affected_cases
    .filter((c) => c.case.startsWith('isolated_verifier_accepts_disposable_'))
    .every((c) => c.pass);
  const casesOk = result.runtime.affected_cases.every((n) => n.pass) && result.unimplemented_cases.length === 0;
  result.verdict =
    result.static.ok && result.runtime.positive.pass && isolationStepPasses && casesOk ? VERDICT_GREEN : 'HOLD';
} catch (e) {
  result.error = String(e.message || e).slice(0, 800);
}

console.log(JSON.stringify(result, null, 2));
process.exit(result.verdict === VERDICT_GREEN ? 0 : 1);
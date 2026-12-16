#!/usr/bin/env node
/**
 * Signed execution evidence acceptance affected validation only.
 * SQL regeneration, DB/psql, Production HTTP, and prior GREEN replay are out of scope.
 */
import {
  R8_PRODUCTION_RUNTIME_BINDING_TRUST_KEY_ID,
  R8_PRODUCTION_RUNTIME_BINDING_PUBLIC_KEY_SPKI_DER_SHA256,
} from '../../../../lib/m55/diagnostics/r8ProductionRuntimeBindingProof.ts';
import { spawn, spawnSync, execSync } from 'node:child_process';
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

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
const FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS = 900_000;
const FRESH_EXECUTION_EVIDENCE_MAX_PROOF_AGE_MS = 86_400_000;
const FRESH_EXECUTION_EVIDENCE_MAX_CONFIRM_TO_ISSUE_MS = 300_000;
const HUMAN_SIGNING_KEY_PATH = '/Volumes/M55_PAIR_P5_SIGNING_KEY/M55_PAIR_P5_ED25519_PRIVATE.pem';
/** Explicit Human Authority (R8 verifier execution boundary closure). */
const TTL_AUTHORITY_REF =
  'Human Authority 2026-12-15: proof max age 86400000ms; approval max TTL 900000ms; confirm-to-issue max 300000ms';
const FRESH_VERIFY_SUCCESS_STDOUT = 'FRESH_EXECUTION_EVIDENCE_VERIFIED\n';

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
const MAX_CONFIRM_TO_ISSUE=${FRESH_EXECUTION_EVIDENCE_MAX_CONFIRM_TO_ISSUE_MS};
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
if(approvalIssuedAtMs-independentConfirmedAtMs>MAX_CONFIRM_TO_ISSUE)fail('HOLD_FRESH_EXECUTION_EVIDENCE_STALE');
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
  const re =
    /\/usr\/bin\/printf '%s' '([^']+)' \| \/usr\/bin\/base64 -d[\s\S]*?'(STEP_[A-Z0-9_]+)'\s*>/g;
  for (const m of humanText.matchAll(re)) {
    out.push({ stepGo: m[2], source: Buffer.from(m[1], 'base64').toString('utf8') });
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
  const nodeBin = process.execPath;
  const allow = { ...freshMetadataEnv(), ...extraEnv };
  const env = {};
  for (const [key, value] of Object.entries(allow)) {
    if (key.startsWith('M55_R8_FRESH_')) env[key] = value;
  }
  return spawnSync(
    nodeBin,
    ['--input-type=module', '-e', source, '--', artifactPath, approvalPath, signaturePath, stepGo],
    {
      encoding: 'utf8',
      cwd: REPO,
      env,
    },
  );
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
  const approvalIssuedAtMs = now - 30_000;
  const times = {
    proofExecutedAtMs: now - 120_000,
    independentConfirmedAtMs: now - 60_000,
    approvalIssuedAtMs,
    approvalExpiresAtMs: approvalIssuedAtMs + FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS - 5_000,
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

function trustedNodeEnvForValidation() {
  const nodeBin = process.execPath;
  const sha = createHash('sha256').update(readFileSync(nodeBin)).digest('hex');
  return {
    M55_R8_TRUSTED_NODE_BIN: nodeBin,
    M55_R8_TRUSTED_NODE_SHA256: sha,
  };
}

const SIGNING_PROCEDURE_BEGIN = '# BEGIN M55_R8_HUMAN_FRESH_EXECUTION_SIGNING_PROCEDURE_V1';
const SIGNING_PROCEDURE_END = '# END M55_R8_HUMAN_FRESH_EXECUTION_SIGNING_PROCEDURE_V1';
const PROOF_CAPTURE_BEGIN = '# BEGIN M55_R8_HUMAN_FRESH_EXECUTION_PROOF_CAPTURE_V1';
const PROOF_CAPTURE_END = '# END M55_R8_HUMAN_FRESH_EXECUTION_PROOF_CAPTURE_V1';
const HANDOFF_BEGIN = '# BEGIN M55_R8_HUMAN_GPT_INDEPENDENT_CONFIRMATION_HANDOFF_V1';
const HANDOFF_END = '# END M55_R8_HUMAN_GPT_INDEPENDENT_CONFIRMATION_HANDOFF_V1';
const SIGNING_ISSUANCE_BEGIN = '# BEGIN M55_R8_HUMAN_FRESH_EXECUTION_SIGNING_ISSUANCE_V1';
const SIGNING_ISSUANCE_END = '# END M55_R8_HUMAN_FRESH_EXECUTION_SIGNING_ISSUANCE_V1';
const PRODUCTION_PROOF_CLI_REL = 'scripts/production/m55_r8_runtime_binding_proof.ts';
const PHASE_MARKER_BODIES = new Set([
  'BEGIN M55_R8_HUMAN_FRESH_EXECUTION_SIGNING_PROCEDURE_V1',
  'END M55_R8_HUMAN_FRESH_EXECUTION_SIGNING_PROCEDURE_V1',
  'BEGIN M55_R8_HUMAN_FRESH_EXECUTION_PROOF_CAPTURE_V1',
  'END M55_R8_HUMAN_FRESH_EXECUTION_PROOF_CAPTURE_V1',
  'BEGIN M55_R8_HUMAN_FRESH_EXECUTION_SIGNING_ISSUANCE_V1',
  'END M55_R8_HUMAN_FRESH_EXECUTION_SIGNING_ISSUANCE_V1',
  'BEGIN M55_R8_HUMAN_GPT_INDEPENDENT_CONFIRMATION_HANDOFF_V1',
  'END M55_R8_HUMAN_GPT_INDEPENDENT_CONFIRMATION_HANDOFF_V1',
]);

function uncommentProcedureBlock(humanText, beginMarker, endMarker, searchFrom = 0) {
  const start = humanText.indexOf(beginMarker, searchFrom);
  const end = humanText.indexOf(endMarker, start < 0 ? searchFrom : start);
  if (start < 0 || end < 0 || end <= start) {
    throw new Error(`signing_procedure_block_missing:${beginMarker}`);
  }
  const block = humanText.slice(start, end + endMarker.length);
  const lines = [];
  for (const line of block.split('\n')) {
    if (line === beginMarker || line === endMarker) continue;
    let body;
    if (line.startsWith('# ')) body = line.slice(2);
    else if (line === '#') body = '';
    else throw new Error(`signing_procedure_line_invalid:${line.slice(0, 48)}`);
    if (PHASE_MARKER_BODIES.has(body)) continue;
    lines.push(body);
  }
  return lines.join('\n').replace(/\\\$/g, '$');
}

function extractPublishedProcedurePhase(humanText, phase) {
  if (phase === 'proof_capture') {
    return uncommentProcedureBlock(humanText, PROOF_CAPTURE_BEGIN, PROOF_CAPTURE_END);
  }
  if (phase === 'signing_issuance') {
    const handoffEnd = humanText.indexOf(HANDOFF_END);
    const searchFrom = handoffEnd >= 0 ? handoffEnd + HANDOFF_END.length : 0;
    return uncommentProcedureBlock(humanText, SIGNING_ISSUANCE_BEGIN, SIGNING_ISSUANCE_END, searchFrom);
  }
  if (phase === 'full') {
    return uncommentProcedureBlock(humanText, SIGNING_PROCEDURE_BEGIN, SIGNING_PROCEDURE_END);
  }
  throw new Error(`unknown_procedure_phase:${phase}`);
}

function substituteValidatorFixtures(bashSource, { proofCliPath, signingKeyPath, trustKeyId, trustSpkiSha }) {
  const productionProofCliToken = `$REPO/${PRODUCTION_PROOF_CLI_REL}`;
  return bashSource
    .split(productionProofCliToken).join(proofCliPath)
    .split(HUMAN_SIGNING_KEY_PATH).join(signingKeyPath)
    .split(R8_PRODUCTION_RUNTIME_BINDING_TRUST_KEY_ID).join(trustKeyId)
    .split(R8_PRODUCTION_RUNTIME_BINDING_PUBLIC_KEY_SPKI_DER_SHA256).join(trustSpkiSha);
}

function parseProofCaptureEvidence(stdout) {
  const digest = stdout.match(/^M55_R8_PROOF_ARTIFACT_SHA256=(.+)$/m)?.[1]?.trim() ?? '';
  const proofExecutedAtMs = stdout.match(/^M55_R8_PROOF_EXECUTED_AT_MS=(.+)$/m)?.[1]?.trim() ?? '';
  const stepGo = stdout.match(/^M55_R8_PROOF_CAPTURE_STEP_GO=(.+)$/m)?.[1]?.trim() ?? '';
  const exitCode = stdout.match(/^M55_R8_PROOF_CAPTURE_EXIT_CODE=(.+)$/m)?.[1]?.trim() ?? '';
  return { digest, proofExecutedAtMs, stepGo, exitCode };
}

/** Independent confirmation and issue timestamps are set after proof capture (capture → confirm → issue). */
function signingProcedureClockEnv(proofExecutedAtMs) {
  const proofMs = Number(proofExecutedAtMs);
  const now = Date.now();
  const independentConfirmedAtMs = Math.min(now - 2, Math.max(proofMs + 1, now - 45_000));
  const approvalIssuedAtMs = Math.min(now - 1, Math.max(independentConfirmedAtMs + 1, now - 15_000));
  const approvalExpiresAtMs = approvalIssuedAtMs + FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS - 5_000;
  return {
    M55_R8_PROOF_EXECUTED_AT_MS: String(proofMs),
    M55_R8_INDEPENDENT_CONFIRMED_AT_MS: String(independentConfirmedAtMs),
    M55_R8_APPROVAL_ISSUED_AT_MS: String(approvalIssuedAtMs),
    M55_R8_APPROVAL_EXPIRES_AT_MS: String(approvalExpiresAtMs),
  };
}

function signingPrivateOutputPaths(approvalPath, signaturePath) {
  return [approvalPath, signaturePath, `${approvalPath}.part`, `${signaturePath}.part`];
}

function signingPrivateOutputResidue(approvalPath, signaturePath) {
  return signingPrivateOutputPaths(approvalPath, signaturePath).some((p) => {
    try {
      statSync(p);
      return true;
    } catch {
      return false;
    }
  });
}

function signingIssuanceInterruptMidWriteMutator(bashSource) {
  return bashSource.replace(
    'writeFileSync(approvalPart, approvalJson);\nwriteFileSync(signaturePart, signature);',
    `writeFileSync(approvalPart, approvalJson);
if (process.env.M55_R8_VALIDATION_INTERRUPT_HANG_V1 === '1') {
  setInterval(() => {}, 2_147_483_647);
}
writeFileSync(signaturePart, signature);`,
  );
}

function runSigningIssuanceInterruptMidWriteSync(bashSource, env) {
  const workDir = mkdtempSync(join(tmpdir(), 'm55-r8-sign-int-'));
  const bashPath = join(workDir, 'interrupt_procedure.sh');
  writeFileSync(bashPath, bashSource, { mode: 0o700 });
  const approvalPath = env.M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH;
  const signaturePath = env.M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH;
  const approvalPart = `${approvalPath}.part`;
  const signaturePart = `${signaturePath}.part`;
  const mergedEnv = { ...process.env, ...env };
  const helperPath = join(workDir, 'interrupt_runner.mjs');
  writeFileSync(
    helperPath,
    `import { spawn } from 'node:child_process';
import { statSync } from 'node:fs';
const bashPath = process.argv[2];
const cfg = JSON.parse(process.argv[3]);
let sawNonemptyApprovalPart = false;
let approvalPartSizeBeforeExit = 0;
let sigIntSent = false;
let finished = false;
const child = spawn('/bin/bash', [bashPath], { env: cfg.env, cwd: cfg.cwd, stdio: 'ignore', detached: true });
const finish = (payload) => {
  if (finished) return;
  finished = true;
  clearInterval(poll);
  clearTimeout(hardStop);
  process.stdout.write(JSON.stringify(payload));
};
const poll = setInterval(() => {
  try {
    const sz = statSync(cfg.approvalPart).size;
    if (sz > 0) {
      sawNonemptyApprovalPart = true;
      approvalPartSizeBeforeExit = sz;
      if (!sigIntSent) {
        sigIntSent = true;
        try {
          process.kill(-child.pid, 'SIGINT');
        } catch {
          child.kill('SIGINT');
        }
      }
    }
  } catch {}
}, 10);
const hardStop = setTimeout(() => {
  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch {
    child.kill('SIGKILL');
  }
  finish({
    status: null,
    signal: 'TIMEOUT',
    sawNonemptyApprovalPartBeforeExit: sawNonemptyApprovalPart,
    approvalPartSizeBeforeExit,
    sigIntSent,
  });
}, 20_000);
child.on('close', (code, signal) => {
  finish({
    status: code,
    signal,
    sawNonemptyApprovalPartBeforeExit: sawNonemptyApprovalPart,
    approvalPartSizeBeforeExit,
    sigIntSent,
  });
});
`,
    { mode: 0o600 },
  );
  const r = spawnSync(
    process.execPath,
    [helperPath, bashPath, JSON.stringify({ env: mergedEnv, cwd: REPO, approvalPart })],
    { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
  );
  let parsed = { status: 1, sawNonemptyApprovalPartBeforeExit: false, approvalPartSizeBeforeExit: 0 };
  try {
    parsed = { ...parsed, ...JSON.parse((r.stdout || '').trim() || '{}') };
  } catch {
    /* keep defaults */
  }
  return {
    workDir,
    bashPath,
    approvalPath,
    signaturePath,
    approvalPart,
    signaturePart,
    helperStdout: r.stdout ?? '',
    helperStderr: r.stderr ?? '',
    ...parsed,
  };
}

function writeDisposableSigningPem(path, privateKey) {
  writeFileSync(path, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
}

function writeProofCliStub(modulePath, mode, identity) {
  const { deployment, commit } = identity;
  const okJson = canonicalProofStdout(deployment, commit);
  const wrongDeployJson = canonicalProofStdout('dpl_wrong_identity_stub', commit);
  const script = `const mode = ${JSON.stringify(mode)};
const [flag, deployment, commit, hostname] = process.argv.slice(2);
if (flag !== '--human-approved-once' || process.argv.length !== 6) process.exit(2);
if (mode === 'missing_args') process.exit(2);
if (mode === 'nonzero') process.exit(1);
if (mode === 'empty') process.exit(0);
if (mode === 'bad_json') {
  process.stdout.write('not-json');
  process.exit(0);
}
if (mode === 'identity_mismatch') {
  process.stdout.write(${JSON.stringify(wrongDeployJson)});
  process.exit(0);
}
if (mode === 'ok') {
  process.stdout.write(${JSON.stringify(okJson)});
  process.exit(0);
}
if (mode === 'tty_contract') {
  if (!process.stdin.isTTY || !process.stderr.isTTY) process.exit(91);
  process.stderr.write('SYNTHETIC_TTY_CREDENTIAL_PROMPT\\n');
  process.stdout.write(${JSON.stringify(okJson)});
  process.exit(0);
}
process.exit(1);
`;
  writeFileSync(modulePath, script, { mode: 0o600 });
}

function buildValidatorFixtureContext(workDir) {
  const trust = defaultDisposableTrust();
  const pemPath = join(workDir, 'disposable_ed25519.pem');
  writeDisposableSigningPem(pemPath, trust.privateKey);
  const stubPath = join(workDir, 'runtime_binding_proof_stub.mjs');
  return { trust, pemPath, stubPath };
}

function runPublishedProcedureBash(bashSource, env) {
  const workDir = mkdtempSync(join(tmpdir(), 'm55-r8-published-sign-'));
  const bashPath = join(workDir, 'published_procedure.sh');
  writeFileSync(bashPath, bashSource, { mode: 0o700 });
  const run = spawnSync('/bin/bash', [bashPath], {
    env: { ...process.env, ...env },
    cwd: REPO,
    encoding: 'utf8',
  });
  return { workDir, bashPath, run };
}

/** Published proof-capture procedure under isolated PTY (synthetic stub only). */
function runPublishedProcedureBashInPty(bashSource, env) {
  const workDir = mkdtempSync(join(tmpdir(), 'm55-r8-published-pty-'));
  const bashPath = join(workDir, 'published_procedure_pty.sh');
  const helperPath = join(workDir, 'pty_runner.py');
  writeFileSync(bashPath, bashSource, { mode: 0o700 });
  writeFileSync(
    helperPath,
    `#!/usr/bin/env python3
import os, pty, select, sys
bash_path, cwd = sys.argv[1:3]
pid, fd = pty.fork()
if pid == 0:
    os.chdir(cwd)
    os.execve('/bin/bash', ['bash', bash_path], os.environ)
buf = b''
status = 1
reaped = False
while True:
    r, _, _ = select.select([fd], [], [], 0.25)
    if r:
        try:
            chunk = os.read(fd, 4096)
            if not chunk:
                break
            buf += chunk
        except OSError:
            break
    try:
        wp, st = os.waitpid(pid, os.WNOHANG)
        if wp != 0:
            status = st
            reaped = True
            break
    except ChildProcessError:
        reaped = True
        break
if not reaped:
    _, status = os.waitpid(pid, 0)
sys.stdout.buffer.write(buf)
sys.exit(status >> 8 if os.WIFEXITED(status) else 1)
`,
    { mode: 0o700 },
  );
  const mergedEnv = { ...process.env, ...env };
  const run = spawnSync('/usr/bin/env', ['python3', helperPath, bashPath, REPO], {
    env: mergedEnv,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
  return { workDir, bashPath, run };
}

function runProofCapturePhaseInPty(humanText, { stubMode, envOverrides = {} } = {}) {
  const fixtures = buildValidatorFixtureContext(mkdtempSync(join(tmpdir(), 'm55-r8-pty-fix-')));
  writeProofCliStub(fixtures.stubPath, stubMode, {
    deployment: FRESH_DPL,
    commit: FRESH_COMMIT,
    hostname: FRESH_HOST,
  });
  const bashSource = substituteValidatorFixtures(extractPublishedProcedurePhase(humanText, 'proof_capture'), {
    proofCliPath: fixtures.stubPath,
    signingKeyPath: fixtures.pemPath,
    trustKeyId: fixtures.trust.trustRow.id,
    trustSpkiSha: fixtures.trust.trustRow.sha,
  });
  const proofPath = join(dirname(fixtures.pemPath), 'runtime-proof.stdout.json');
  const { workDir, run } = runPublishedProcedureBashInPty(bashSource, {
    ...freshMetadataEnv(),
    ...trustedNodeEnvForValidation(),
    M55_R8_PROVIDER_PRODUCTION_STEP_GO: 'STEP_0_PREAPPLY',
    M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH: proofPath,
    ...envOverrides,
  });
  let artifactExists = false;
  let artifactParseOk = false;
  let artifactContainsPrompt = false;
  try {
    const body = readFileSync(proofPath, 'utf8');
    artifactExists = body.length > 0;
    artifactContainsPrompt = body.includes('SYNTHETIC_TTY_CREDENTIAL_PROMPT');
    const parsed = JSON.parse(body.trim());
    artifactParseOk =
      parsed.deployment === FRESH_DPL &&
      parsed.commit === FRESH_COMMIT &&
      parsed.productionIdentityExact === true;
  } catch {
    /* keep false */
  }
  return {
    status: run.status ?? 1,
    stdout: run.stdout ?? '',
    stderr: run.stderr ?? '',
    workDir,
    proofPath,
    fixtures,
    artifactExists,
    artifactParseOk,
    artifactContainsPrompt,
    evidence: parseProofCaptureEvidence(`${run.stdout ?? ''}${run.stderr ?? ''}`),
  };
}

function runProofCapturePhase(humanText, { stubMode, bashMutator, envOverrides = {} } = {}) {
  const fixtures = buildValidatorFixtureContext(mkdtempSync(join(tmpdir(), 'm55-r8-fix-')));
  writeProofCliStub(fixtures.stubPath, stubMode, {
    deployment: FRESH_DPL,
    commit: FRESH_COMMIT,
    hostname: FRESH_HOST,
  });
  let bashSource = substituteValidatorFixtures(extractPublishedProcedurePhase(humanText, 'proof_capture'), {
    proofCliPath: fixtures.stubPath,
    signingKeyPath: fixtures.pemPath,
    trustKeyId: fixtures.trust.trustRow.id,
    trustSpkiSha: fixtures.trust.trustRow.sha,
  });
  if (bashMutator) bashSource = bashMutator(bashSource);
  const proofPath = join(dirname(fixtures.pemPath), 'runtime-proof.stdout.json');
  const { workDir, run } = runPublishedProcedureBash(bashSource, {
    ...freshMetadataEnv(),
    ...trustedNodeEnvForValidation(),
    M55_R8_PROVIDER_PRODUCTION_STEP_GO: 'STEP_0_PREAPPLY',
    M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH: proofPath,
    ...envOverrides,
  });
  let artifactExists = false;
  try {
    artifactExists = statSync(proofPath).size > 0;
  } catch {
    artifactExists = false;
  }
  return {
    status: run.status ?? 1,
    stdout: run.stdout ?? '',
    stderr: run.stderr ?? '',
    workDir,
    proofPath,
    fixtures,
    artifactExists,
    evidence: parseProofCaptureEvidence(`${run.stdout ?? ''}${run.stderr ?? ''}`),
  };
}

function runSigningIssuancePhase(
  humanText,
  { fixtures, proofPath, proofDigest, proofExecutedAtMs, stepGo, bashMutator, envOverrides = {} } = {},
) {
  const fx = fixtures ?? buildValidatorFixtureContext(mkdtempSync(join(tmpdir(), 'm55-r8-fix-')));
  let bashSource = substituteValidatorFixtures(extractPublishedProcedurePhase(humanText, 'signing_issuance'), {
    proofCliPath: fx.stubPath,
    signingKeyPath: fx.pemPath,
    trustKeyId: fx.trust.trustRow.id,
    trustSpkiSha: fx.trust.trustRow.sha,
  });
  if (bashMutator) bashSource = bashMutator(bashSource);
  const workDir = dirname(fx.pemPath);
  const approvalPath = join(workDir, 'approval.json');
  const signaturePath = join(workDir, 'signature.b64url');
  const clock = signingProcedureClockEnv(Number(proofExecutedAtMs));
  const { run } = runPublishedProcedureBash(bashSource, {
    ...freshMetadataEnv(),
    ...trustedNodeEnvForValidation(),
    ...clock,
    M55_R8_PROVIDER_PRODUCTION_STEP_GO: stepGo ?? 'STEP_0_PREAPPLY',
    M55_R8_INDEPENDENT_CONFIRMED_STEP_GO: stepGo ?? 'STEP_0_PREAPPLY',
    M55_R8_PROOF_ARTIFACT_SHA256: proofDigest,
    M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH: proofPath,
    M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH: approvalPath,
    M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH: signaturePath,
    ...envOverrides,
  });
  const modeStat = (p) => {
    try {
      return readFileSync(p, { encoding: 'utf8' });
    } catch {
      return null;
    }
  };
  const fileExistsNonEmpty = (p) => {
    try {
      return statSync(p).size > 0;
    } catch {
      return false;
    }
  };
  return {
    status: run.status ?? 1,
    stdout: run.stdout ?? '',
    stderr: run.stderr ?? '',
    workDir,
    proofPath,
    approvalPath,
    signaturePath,
    trust: fx.trust,
    approvalExists: fileExistsNonEmpty(approvalPath),
    signatureExists: fileExistsNonEmpty(signaturePath),
    approvalPartExists: fileExistsNonEmpty(`${approvalPath}.part`),
    signaturePartExists: fileExistsNonEmpty(`${signaturePath}.part`),
    privateOutputResidue: signingPrivateOutputResidue(approvalPath, signaturePath),
    proofExists: modeStat(proofPath),
  };
}

function runPublishedSigningTransaction(humanText, options = {}) {
  const capture = runProofCapturePhase(humanText, options);
  if (capture.status !== 0) {
    return { phase: 'proof_capture', capture, signing: null };
  }
  const signing = runSigningIssuancePhase(humanText, {
    fixtures: capture.fixtures,
    proofPath: capture.proofPath,
    proofDigest: capture.evidence.digest,
    proofExecutedAtMs: capture.evidence.proofExecutedAtMs,
    stepGo: capture.evidence.stepGo || 'STEP_0_PREAPPLY',
    bashMutator: options.signingBashMutator,
    envOverrides: options.signingEnvOverrides,
  });
  return { phase: 'complete', capture, signing };
}

function verifyPublishedProcedureOutputs(run, stepGo = 'STEP_0_PREAPPLY') {
  const source = buildFreshExecutionVerifierNodeSource([run.trust.trustRow]);
  const v = runVerifierSource(source, {
    artifactPath: run.proofPath,
    approvalPath: run.approvalPath,
    signaturePath: run.signaturePath,
    stepGo,
  });
  return {
    verifierCode: v.status ?? 1,
    verifierOut: `${v.stdout || ''}${v.stderr || ''}`,
    proofMode: (() => {
      try {
        return (statSync(run.proofPath).mode & 0o777).toString(8);
      } catch {
        return null;
      }
    })(),
  };
}

/** Test-harness fixture node only — bytes baked in (Production verifier launch uses env -i without validation vars). */
function writeValidationFixtureNodeScript(binPath, { stdoutPath, stderrPath, rc }) {
  const safeOut = stdoutPath.replace(/'/g, "'\\''");
  const safeErr = stderrPath.replace(/'/g, "'\\''");
  const script = `#!/bin/sh
M55_R8_TRUSTED_NODE_SELF='${
    binPath.replace(/'/g, "'\\''")
  }'
if [ "$1" = "-p" ] && [ "$2" = "process.execPath" ]; then
  printf '%s' "$M55_R8_TRUSTED_NODE_SELF"
  exit 0
fi
if [ "$1" = "--input-type=module" ]; then
  if [ -f '${safeOut}' ]; then
    /bin/cat '${safeOut}'
  fi
  if [ -s '${safeErr}' ]; then
    /bin/cat '${safeErr}' >&2
  fi
  exit ${rc}
fi
exit 127
`;
  writeFileSync(binPath, script, { mode: 0o700 });
}

function productionWrapperBaseEnv(stepGo, fixtureNodePath) {
  return {
    ...acceptedStepEnv(stepGo),
    M55_R8_TRUSTED_NODE_BIN: fixtureNodePath,
    M55_R8_TRUSTED_NODE_SHA256: sha256(fixtureNodePath),
  };
}

const PRODUCTION_WRAPPER_FIXTURE_CASES = [
  {
    case: 'stdout_exact_bytes',
    stdout: FRESH_VERIFY_SUCCESS_STDOUT,
    stderr: '',
    rc: 0,
    positive: true,
    expectHold: null,
  },
  {
    case: 'stdout_prefix_extra_char',
    stdout: `X${FRESH_VERIFY_SUCCESS_STDOUT}`,
    stderr: '',
    rc: 0,
    positive: false,
    expectHold: 'HOLD_FRESH_EXECUTION_VERIFY_OUTPUT_MISMATCH',
  },
  {
    case: 'stdout_suffix_extra_char',
    stdout: `${FRESH_VERIFY_SUCCESS_STDOUT}X`,
    stderr: '',
    rc: 0,
    positive: false,
    expectHold: 'HOLD_FRESH_EXECUTION_VERIFY_OUTPUT_MISMATCH',
  },
  {
    case: 'stdout_extra_trailing_newline',
    stdout: `${FRESH_VERIFY_SUCCESS_STDOUT}\n`,
    stderr: '',
    rc: 0,
    positive: false,
    expectHold: 'HOLD_FRESH_EXECUTION_VERIFY_OUTPUT_MISMATCH',
  },
  {
    case: 'stdout_missing_trailing_lf',
    stdout: 'FRESH_EXECUTION_EVIDENCE_VERIFIED',
    stderr: '',
    rc: 0,
    positive: false,
    expectHold: 'HOLD_FRESH_EXECUTION_VERIFY_OUTPUT_MISMATCH',
  },
  {
    case: 'stderr_nonempty',
    stdout: FRESH_VERIFY_SUCCESS_STDOUT,
    stderr: 'fixture-verifier-stderr-bytes\n',
    rc: 0,
    positive: false,
    expectHold: 'HOLD_FRESH_EXECUTION_VERIFY_OUTPUT_MISMATCH',
  },
  {
    case: 'nonzero_exit',
    stdout: FRESH_VERIFY_SUCCESS_STDOUT,
    stderr: '',
    rc: 1,
    positive: false,
    expectHold: 'HOLD_FRESH_EXECUTION_VERIFY_OUTPUT_MISMATCH',
  },
];

function runProductionWrapperFixtureCase(stepSlice, stepGo, spec) {
  const dir = mkdtempSync(join(tmpdir(), 'm55-r8-wrapper-fixture-'));
  const stdoutPath = join(dir, 'stdout.fixture');
  const stderrPath = join(dir, 'stderr.fixture');
  const fixtureNodePath = join(dir, 'm55_r8_validation_fixture_node.sh');
  writeFileSync(stdoutPath, spec.stdout);
  writeFileSync(stderrPath, spec.stderr);
  writeValidationFixtureNodeScript(fixtureNodePath, {
    stdoutPath,
    stderrPath,
    rc: spec.rc,
  });
  const action = runSlice(stepSlice, productionWrapperBaseEnv(stepGo, fixtureNodePath));
  const stoppedBeforeAcquire = !/m55_r8_prod_acquire_pg_connection|Confirm the fresh Supabase Dashboard identity|SQL_BASE=/.test(
    action.out,
  );
  if (spec.positive) {
    const markersOk = POSITIVE_MARKERS.every((m) => action.out.includes(m));
    return {
      case: `${stepGo}_${spec.case}`,
      pass: action.code === 0 && markersOk && stoppedBeforeAcquire && !/HOLD_/.test(action.out),
      stopped_before_acquire: stoppedBeforeAcquire,
      detail: action.out.slice(0, 300),
    };
  }
  const holdOk = action.code !== 0 && action.out.includes(spec.expectHold);
  return {
    case: `${stepGo}_${spec.case}`,
    pass: holdOk && stoppedBeforeAcquire,
    expect_hold: spec.expectHold,
    stopped_before_acquire: stoppedBeforeAcquire,
    detail: action.out.slice(0, 300),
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
    ...trustedNodeEnvForValidation(),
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
      key.startsWith('M55_R8_FRESH_') ||
      key.startsWith('M55_R8_TRUSTED_NODE_')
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
  wrapper_validation: [],
  published_signing_procedure: null,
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
        (human.includes('base64 -d') && human.includes('FRESH_VERIFY_STDOUT'))),
  );
  push('self_declared_boolean_rejected_path', human.includes('self-declared booleans are not binding proof'));
  const handoffEndIdx = human.indexOf(HANDOFF_END);
  const signingIssuanceBeginAfterHandoff =
    handoffEndIdx >= 0 ? human.indexOf(SIGNING_ISSUANCE_BEGIN, handoffEndIdx + HANDOFF_END.length) : -1;
  push(
    'single_signing_procedure_ssot_block',
    human.includes(SIGNING_PROCEDURE_BEGIN) &&
      human.includes(SIGNING_PROCEDURE_END) &&
      human.includes(PROOF_CAPTURE_BEGIN) &&
      human.includes(HANDOFF_BEGIN) &&
      human.includes(HANDOFF_END) &&
      human.indexOf(HANDOFF_BEGIN) > human.indexOf(PROOF_CAPTURE_END) &&
      signingIssuanceBeginAfterHandoff > handoffEndIdx &&
      human.includes(SIGNING_ISSUANCE_BEGIN) &&
      !human.includes('A) Independent Node identity') &&
      !human.includes('node -e') &&
      human.includes('M55_R8_FRESH_EXECUTION_SIGN_V1') &&
      human.includes('M55_R8_PROOF_VALIDATE_V1') &&
      human.includes('--human-approved-once') &&
      human.includes('M55_R8_FRESH_EXECUTION_PROOF_CAPTURE_COMPLETE') &&
      human.includes('M55_R8_FRESH_EXECUTION_SIGNING_ISSUANCE_COMPLETE'),
  );
  push(
    'production_signing_procedure_no_fixture_override_hooks',
    !human.includes('M55_R8_RUNTIME_BINDING_PROOF_CLI') &&
      !human.includes('M55_R8_HUMAN_ED25519_SIGNING_KEY_PATH:-') &&
      !human.includes('M55_R8_REGISTERED_TRUST_SPKI_SHA256:-') &&
      !human.includes('M55_R8_REGISTERED_TRUST_KEY_ID:-'),
  );
  push(
    'signing_issuance_no_proof_cli_reinvoke',
    signingIssuanceBeginAfterHandoff > 0 &&
      human.indexOf('--human-approved-once') < signingIssuanceBeginAfterHandoff &&
      !extractPublishedProcedurePhase(human, 'signing_issuance').includes('--human-approved-once'),
  );
  push(
    'human_gpt_handoff_between_capture_and_signing',
    human.includes(HANDOFF_BEGIN) &&
      human.includes('Do not re-run scripts/production/m55_r8_runtime_binding_proof.ts') &&
      human.includes('M55_R8_PROOF_ARTIFACT_SHA256') &&
      human.includes('M55_R8_INDEPENDENT_CONFIRMED_AT_MS') &&
      human.includes('M55_R8_APPROVAL_ISSUED_AT_MS') &&
      human.includes('M55_R8_APPROVAL_EXPIRES_AT_MS') &&
      human.includes('/usr/bin/shasum -a 256') &&
      human.includes(SIGNING_ISSUANCE_BEGIN),
  );
  push(
    'generator_human_gpt_handoff_block_parity',
    generator.includes(HANDOFF_BEGIN) &&
      generator.includes('humanGptIndependentConfirmationHandoffBlock') &&
      generator.includes('HANDOFF_BEGIN'),
  );
  push(
    'proof_capture_uses_measured_execution_time',
    human.includes("String(Date.now())") && !human.includes('Date.now() - 10000'),
  );
  const proofCaptureShell = extractPublishedProcedurePhase(human, 'proof_capture');
  push(
    'proof_capture_cli_stderr_tty_connected',
    proofCaptureShell.includes('"$M55_R8_FRESH_DEPLOYMENT_HOSTNAME" >"$PROOF_TMP"') &&
      !proofCaptureShell.includes('>"$PROOF_TMP" 2>/dev/null'),
  );
  push(
    'generator_proof_capture_cli_stderr_tty_connected',
    generator.includes('>"\\$PROOF_TMP"') &&
      !generator.includes('>"\\$PROOF_TMP" 2>/dev/null'),
  );
  push(
    'human_signing_procedure_executable',
    human.includes('M55_R8_INDEPENDENT_CONFIRMED_STEP_GO') &&
    human.includes('HOLD_FRESH_EXECUTION_STEP_GO_MISMATCH') &&
      human.includes(HUMAN_SIGNING_KEY_PATH) &&
      human.includes('MAX_CONFIRM_TO_ISSUE = 300000') &&
      human.includes('MAX_TTL = 900000') &&
      human.includes('MAX_PROOF_AGE = 86400000') &&
      human.includes('m55_r8_runtime_binding_proof.ts') &&
      human.includes('M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH'),
  );
  push(
    'generator_human_signing_procedure_block_parity',
    generator.includes(SIGNING_PROCEDURE_BEGIN) &&
      generator.includes(PROOF_CAPTURE_BEGIN) &&
      generator.includes(SIGNING_ISSUANCE_BEGIN) &&
      generator.includes('freshExecutionEvidenceProofCaptureShellSource') &&
      generator.includes('freshExecutionEvidenceSigningIssuanceShellSource') &&
      generator.includes("<<'M55_R8_FRESH_EXECUTION_SIGN_V1'"),
  );
  push(
    'trusted_node_independent_confirmation_contract',
    human.includes('ad-hoc path+sha chosen only at gate time is not independent approval') &&
      generator.includes('ad-hoc path+sha chosen only at gate time is not independent approval'),
  );
  push(
    'generator_ttl_authority_constants',
    generator.includes('FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS = 900_000') &&
      generator.includes('FRESH_EXECUTION_EVIDENCE_MAX_CONFIRM_TO_ISSUE_MS = 300_000') &&
      generator.includes('FRESH_EXECUTION_EVIDENCE_MAX_PROOF_AGE_MS = 86_400_000'),
  );
  push(
    'human_verifier_no_partial_success_grep',
    !human.includes("grep -Fq 'FRESH_EXECUTION_EVIDENCE_VERIFIED'"),
  );
  push(
    'human_exact_success_stdout_contract',
    human.includes('FRESH_VERIFY_STDOUT') &&
      human.includes('/usr/bin/cmp -s - "$FRESH_VERIFY_STDOUT"') &&
      human.includes('FRESH_VERIFY_STDERR_BYTES') &&
      human.includes('HOLD_FRESH_EXECUTION_VERIFY_OUTPUT_MISMATCH') &&
      (human.match(/FRESH_VERIFY_STDOUT=/g) || []).length >= 5,
  );
  push(
    'human_trusted_node_pin_all_steps',
    (human.match(/HOLD_FRESH_EXECUTION_NODE_BIN_UNTRUSTED/g) || []).length >= 5 &&
      (human.match(/\/usr\/bin\/env -i \\/g) || []).length >= 5 &&
      (human.match(/M55_R8_TRUSTED_NODE_BIN/g) || []).length >= 10,
  );
  push(
    'human_base64_trusted_path',
    (human.match(/\/usr\/bin\/printf '%s'/g) || []).length >= 5 &&
      (human.match(/\/usr\/bin\/base64 -d/g) || []).length >= 5,
  );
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
    push(
      `decoded_verifier_${stepGo}_ttl_authority`,
      source.includes('MAX_TTL=900000') &&
        source.includes('MAX_CONFIRM_TO_ISSUE=300000') &&
        source.includes('MAX_PROOF_AGE=86400000'),
    );
    push(
      `decoded_verifier_${stepGo}_confirm_to_issue_check`,
      source.includes('approvalIssuedAtMs-independentConfirmedAtMs>MAX_CONFIRM_TO_ISSUE'),
    );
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
  const trustedNode = trustedNodeEnvForValidation();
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
      runSlice(step0, { ...HISTORICAL_CLOSE, ...trustedNode, M55_R8_PROVIDER_PRODUCTION_STEP_GO: 'STEP_0_PREAPPLY' }),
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
        ...trustedNode,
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
        ...trustedNode,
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
        ...trustedNode,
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
        ...trustedNode,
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
        ...trustedNode,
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
        ...trustedNode,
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
        ...trustedNode,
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
  const acceptNoTrusted = Object.fromEntries(
    Object.entries(accept0).filter(([k]) => !k.startsWith('M55_R8_TRUSTED_NODE_')),
  );
  result.runtime.affected_cases.push(
    negRecord('missing_trusted_node_pin', runSlice(step0, acceptNoTrusted), 'HOLD_FRESH_EXECUTION_NODE_BIN_UNTRUSTED'),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'trusted_node_sha_mismatch',
      runSlice(step0, { ...accept0, M55_R8_TRUSTED_NODE_SHA256: 'f'.repeat(64) }),
      'HOLD_FRESH_EXECUTION_NODE_BIN_MISMATCH',
    ),
  );
  const nowEdge = Date.now();
  result.runtime.affected_cases.push(
    negRecord(
      'approval_ttl_exceeds_900000ms',
      runIsolationVerifier('STEP_0_PREAPPLY', {
        approvalOverrides: {
          proofExecutedAtMs: nowEdge - 600_000,
          independentConfirmedAtMs: nowEdge - 500_000,
          approvalIssuedAtMs: nowEdge - 400_000,
          approvalExpiresAtMs: nowEdge - 400_000 + 900_001,
        },
      }),
      'HOLD_FRESH_EXECUTION_EVIDENCE_STALE',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'confirm_to_issue_exceeds_300000ms',
      runIsolationVerifier('STEP_0_PREAPPLY', {
        approvalOverrides: {
          proofExecutedAtMs: nowEdge - 800_000,
          independentConfirmedAtMs: nowEdge - 700_000,
          approvalIssuedAtMs: nowEdge - 350_000,
          approvalExpiresAtMs: nowEdge + 500_000,
        },
      }),
      'HOLD_FRESH_EXECUTION_EVIDENCE_STALE',
    ),
  );
  result.runtime.affected_cases.push(
    negRecord(
      'proof_age_exceeds_86400000ms',
      runIsolationVerifier('STEP_0_PREAPPLY', {
        approvalOverrides: {
          proofExecutedAtMs: nowEdge - 86_400_001,
          independentConfirmedAtMs: nowEdge - 2_000,
          approvalIssuedAtMs: nowEdge - 1_000,
          approvalExpiresAtMs: nowEdge + 600_000,
        },
      }),
      'HOLD_FRESH_EXECUTION_EVIDENCE_STALE',
    ),
  );
  const trust = defaultDisposableTrust();
  const extraStdoutSource = buildFreshExecutionVerifierNodeSource([trust.trustRow]).replace(
    "console.log('FRESH_EXECUTION_EVIDENCE_VERIFIED');",
    "console.log('FRESH_EXECUTION_EVIDENCE_VERIFIED');console.log('EXTRA');",
  );
  const bundleExtra = writeSignedEvidenceBundle({ deployment: FRESH_DPL, commit: FRESH_COMMIT, hostname: FRESH_HOST, stepGo: 'STEP_0_PREAPPLY' });
  const extraOutRun = runVerifierSource(extraStdoutSource, {
    artifactPath: bundleExtra.artifact.path,
    approvalPath: bundleExtra.approvalPath,
    signaturePath: bundleExtra.signaturePath,
    stepGo: 'STEP_0_PREAPPLY',
  });
  result.runtime.affected_cases.push({
    case: 'isolated_verifier_rejects_extra_stdout',
    expect_hold: ['extra_stdout'],
    hold_matched: (extraOutRun.status ?? 1) !== 0 || extraOutRun.stdout !== FRESH_VERIFY_SUCCESS_STDOUT,
    stopped_before_acquire: true,
    detail: `${extraOutRun.stdout || ''}${extraOutRun.stderr || ''}`.slice(0, 200),
    pass: extraOutRun.stdout !== FRESH_VERIFY_SUCCESS_STDOUT,
  });
  const injectBundle = writeSignedEvidenceBundle({
    deployment: FRESH_DPL,
    commit: FRESH_COMMIT,
    hostname: FRESH_HOST,
    stepGo: 'STEP_0_PREAPPLY',
  });
  const injectRun = runVerifierSource(
    buildFreshExecutionVerifierNodeSource([defaultDisposableTrust().trustRow]),
    {
      artifactPath: injectBundle.artifact.path,
      approvalPath: injectBundle.approvalPath,
      signaturePath: injectBundle.signaturePath,
      stepGo: 'STEP_0_PREAPPLY',
    },
    { NODE_OPTIONS: '--eval=process.exit(1)', M55_R8_FRESH_VERCEL_TEAM: 'm55-official' },
  );
  result.runtime.affected_cases.push({
    case: 'isolated_verifier_env_allowlist_excludes_node_options',
    expect_hold: [],
    hold_matched: false,
    stopped_before_acquire: true,
    detail: `${injectRun.stdout || ''}${injectRun.stderr || ''}`.slice(0, 120),
    pass: (injectRun.status ?? 1) === 0 && injectRun.stdout === FRESH_VERIFY_SUCCESS_STDOUT,
  });

  const disposablePositive = runIsolationVerifier('STEP_0_PREAPPLY');
  result.runtime.positive = {
    case: 'isolated_disposable_verifier_accepts_synthetic_signature',
    pass:
      disposablePositive.code === 0 &&
      disposablePositive.out === FRESH_VERIFY_SUCCESS_STDOUT &&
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
      pass: isolationOk.code === 0 && isolationOk.out === FRESH_VERIFY_SUCCESS_STDOUT,
    });
  }

  for (const [start, end, stepGo] of STEP_MARKERS) {
    const stepSlice = extractStepSlice(human, start, end);
    for (const spec of PRODUCTION_WRAPPER_FIXTURE_CASES) {
      result.wrapper_validation.push(runProductionWrapperFixtureCase(stepSlice, stepGo, spec));
    }
  }
  const publishedCases = [];
  const recordPublished = (name, pass, detail = '') => publishedCases.push({ case: name, pass, detail: detail.slice(0, 240) });

  const positiveTxnStartedMs = Date.now();
  const positiveTxn = runPublishedSigningTransaction(human, { stubMode: 'ok' });
  const positiveSigning = positiveTxn.signing;
  const measuredProofMs = Number(positiveTxn.capture?.evidence?.proofExecutedAtMs ?? 0);
  const confirmIssueClock = signingProcedureClockEnv(measuredProofMs);
  const confirmMs = Number(confirmIssueClock.M55_R8_INDEPENDENT_CONFIRMED_AT_MS);
  const issueMs = Number(confirmIssueClock.M55_R8_APPROVAL_ISSUED_AT_MS);
  const positiveVerify = positiveSigning
    ? verifyPublishedProcedureOutputs(positiveSigning, 'STEP_0_PREAPPLY')
    : { verifierCode: 1, verifierOut: '', proofMode: null };
  recordPublished(
    'published_capture_then_signing_issuance_positive',
    positiveTxn.capture.status === 0 &&
      positiveTxn.capture.stdout.includes('M55_R8_FRESH_EXECUTION_PROOF_CAPTURE_COMPLETE') &&
      positiveTxn.capture.evidence.exitCode === '0' &&
      positiveTxn.capture.evidence.digest.length === 64 &&
      measuredProofMs > 0 &&
      measuredProofMs >= positiveTxnStartedMs - 15_000 &&
      measuredProofMs <= Date.now() + 1_000 &&
      confirmMs >= measuredProofMs + 1 &&
      issueMs >= confirmMs + 1 &&
      issueMs < Date.now() + 1_000 &&
      positiveSigning?.status === 0 &&
      positiveSigning.stdout.includes('M55_R8_FRESH_EXECUTION_SIGNING_ISSUANCE_COMPLETE') &&
      positiveVerify.verifierCode === 0 &&
      positiveVerify.verifierOut.trim() === FRESH_VERIFY_SUCCESS_STDOUT.trim() &&
      positiveVerify.proofMode === '600',
    `cap=${positiveTxn.capture.status} sign=${positiveSigning?.status}`,
  );

  const stubPathProbe = join(mkdtempSync(join(tmpdir(), 'm55-r8-stub-')), 'proof_stub.mjs');
  writeProofCliStub(stubPathProbe, 'ok', { deployment: FRESH_DPL, commit: FRESH_COMMIT, hostname: FRESH_HOST });
  const stubArgProbe = spawnSync(process.execPath, [stubPathProbe, '--human-approved-once', FRESH_DPL, FRESH_COMMIT], {
    encoding: 'utf8',
  });
  recordPublished(
    'published_proof_stub_rejects_missing_cli_args',
    (stubArgProbe.status ?? 1) === 2,
    String(stubArgProbe.status),
  );
  rmSync(dirname(stubPathProbe), { recursive: true, force: true });

  const captureFail = runProofCapturePhase(human, { stubMode: 'nonzero' });
  recordPublished(
    'published_proof_capture_nonzero_exit',
    captureFail.status !== 0 && /HOLD_FRESH_EXECUTION_PROOF_CAPTURE_FAILED/.test(captureFail.stderr),
    captureFail.stderr.slice(0, 120),
  );

  const captureNoPty = runProofCapturePhase(human, { stubMode: 'tty_contract' });
  recordPublished(
    'published_proof_capture_tty_required_without_pty',
    captureNoPty.status !== 0 &&
      /HOLD_FRESH_EXECUTION_PROOF_CAPTURE_FAILED/.test(captureNoPty.stderr) &&
      !captureNoPty.artifactExists,
    `status=${captureNoPty.status}`,
  );

  const capturePtyOk = runProofCapturePhaseInPty(human, { stubMode: 'tty_contract' });
  recordPublished(
    'published_proof_capture_isolated_pty_positive',
    capturePtyOk.status === 0 &&
      capturePtyOk.artifactParseOk &&
      !capturePtyOk.artifactContainsPrompt &&
      capturePtyOk.stdout.includes('SYNTHETIC_TTY_CREDENTIAL_PROMPT') &&
      capturePtyOk.evidence.exitCode === '0' &&
      capturePtyOk.stdout.includes('M55_R8_FRESH_EXECUTION_PROOF_CAPTURE_COMPLETE'),
    `status=${capturePtyOk.status} artifact=${capturePtyOk.artifactParseOk}`,
  );

  const capturePtyFail = runProofCapturePhaseInPty(human, { stubMode: 'nonzero' });
  let capturePtyFailResidue = false;
  try {
    capturePtyFailResidue = statSync(capturePtyFail.proofPath).size >= 0;
  } catch {
    capturePtyFailResidue = false;
  }
  recordPublished(
    'published_proof_capture_isolated_pty_failure_cleanup',
    capturePtyFail.status !== 0 &&
      /HOLD_FRESH_EXECUTION_PROOF_CAPTURE_FAILED/.test(`${capturePtyFail.stdout}${capturePtyFail.stderr}`) &&
      !capturePtyFailResidue,
    `status=${capturePtyFail.status} residue=${capturePtyFailResidue}`,
  );

  const captureOk = runProofCapturePhase(human, { stubMode: 'ok' });
  const digestBad = runSigningIssuancePhase(human, {
    fixtures: captureOk.fixtures,
    proofPath: captureOk.proofPath,
    proofDigest: '0'.repeat(64),
    proofExecutedAtMs: captureOk.evidence.proofExecutedAtMs,
    stepGo: captureOk.evidence.stepGo,
  });
  recordPublished(
    'published_signing_approved_digest_mismatch',
    digestBad.status !== 0 && /HOLD_FRESH_EXECUTION_PROOF_DIGEST_MISMATCH/.test(digestBad.stderr),
    digestBad.stderr.slice(0, 120),
  );

  const captureForTime = runProofCapturePhase(human, { stubMode: 'ok' });
  const futureProofMs = Number(captureForTime.evidence.proofExecutedAtMs) + 60_000;
  const timeBad = runSigningIssuancePhase(human, {
    fixtures: captureForTime.fixtures,
    proofPath: captureForTime.proofPath,
    proofDigest: captureForTime.evidence.digest,
    proofExecutedAtMs: String(futureProofMs),
    stepGo: captureForTime.evidence.stepGo,
    envOverrides: signingProcedureClockEnv(futureProofMs),
  });
  recordPublished(
    'published_signing_independent_confirmation_time_inconsistent',
    timeBad.status !== 0,
    timeBad.stderr.slice(0, 120),
  );

  const captureForStep = runProofCapturePhase(human, { stubMode: 'ok' });
  const stepBad = runSigningIssuancePhase(human, {
    fixtures: captureForStep.fixtures,
    proofPath: captureForStep.proofPath,
    proofDigest: captureForStep.evidence.digest,
    proofExecutedAtMs: captureForStep.evidence.proofExecutedAtMs,
    stepGo: 'STEP_0_PREAPPLY',
    envOverrides: { M55_R8_INDEPENDENT_CONFIRMED_STEP_GO: 'STEP_3_P2_APPLY' },
  });
  recordPublished(
    'published_signing_step_go_mismatch_before_key_read',
    stepBad.status !== 0 &&
      /HOLD_FRESH_EXECUTION_STEP_GO_MISMATCH/.test(stepBad.stderr) &&
      !stepBad.privateOutputResidue,
    stepBad.stderr.slice(0, 120),
  );

  recordPublished(
    'published_production_procedure_has_no_runtime_proof_cli_override',
    !extractPublishedProcedurePhase(human, 'proof_capture').includes('M55_R8_RUNTIME_BINDING_PROOF_CLI') &&
      !extractPublishedProcedurePhase(human, 'signing_issuance').includes(PRODUCTION_PROOF_CLI_REL),
  );

  const captureForFault = runProofCapturePhase(human, { stubMode: 'ok' });
  const secondWriteFail = runSigningIssuancePhase(human, {
    fixtures: captureForFault.fixtures,
    proofPath: captureForFault.proofPath,
    proofDigest: captureForFault.evidence.digest,
    proofExecutedAtMs: captureForFault.evidence.proofExecutedAtMs,
    stepGo: captureForFault.evidence.stepGo,
    bashMutator: (src) => src.replace('writeFileSync(signaturePart, signature);', 'fail();'),
  });
  recordPublished(
    'published_signing_second_write_failure_cleans_outputs',
    secondWriteFail.status !== 0 && !secondWriteFail.privateOutputResidue,
    `a=${secondWriteFail.approvalExists} s=${secondWriteFail.signatureExists}`,
  );

  const captureForChmod = runProofCapturePhase(human, { stubMode: 'ok' });
  const chmodFail = runSigningIssuancePhase(human, {
    fixtures: captureForChmod.fixtures,
    proofPath: captureForChmod.proofPath,
    proofDigest: captureForChmod.evidence.digest,
    proofExecutedAtMs: captureForChmod.evidence.proofExecutedAtMs,
    stepGo: captureForChmod.evidence.stepGo,
    bashMutator: (src) => src.replace('SIGNATURE_CHMOD_RC=$?', 'SIGNATURE_CHMOD_RC=1'),
  });
  recordPublished(
    'published_signing_chmod_failure_cleans_outputs',
    chmodFail.status !== 0 &&
      /HOLD_FRESH_EXECUTION_SIGNING_OUTPUT_PERMISSION_FAILED/.test(chmodFail.stderr) &&
      !chmodFail.privateOutputResidue,
    chmodFail.stderr.slice(0, 120),
  );

  const captureForRename = runProofCapturePhase(human, { stubMode: 'ok' });
  const renameFail = runSigningIssuancePhase(human, {
    fixtures: captureForRename.fixtures,
    proofPath: captureForRename.proofPath,
    proofDigest: captureForRename.evidence.digest,
    proofExecutedAtMs: captureForRename.evidence.proofExecutedAtMs,
    stepGo: captureForRename.evidence.stepGo,
    bashMutator: (src) =>
      src.replace(
        '/bin/mv -f "$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH.part" "$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH"',
        'false',
      ),
  });
  recordPublished(
    'published_signing_rename_failure_cleans_outputs',
    renameFail.status !== 0 && !renameFail.privateOutputResidue,
    renameFail.stderr.slice(0, 120),
  );

  const captureForInterrupt = runProofCapturePhase(human, { stubMode: 'ok' });
  const fxInt = captureForInterrupt.fixtures;
  let interruptBash = substituteValidatorFixtures(extractPublishedProcedurePhase(human, 'signing_issuance'), {
    proofCliPath: fxInt.stubPath,
    signingKeyPath: fxInt.pemPath,
    trustKeyId: fxInt.trust.trustRow.id,
    trustSpkiSha: fxInt.trust.trustRow.sha,
  });
  interruptBash = signingIssuanceInterruptMidWriteMutator(interruptBash);
  const intWorkDir = dirname(fxInt.pemPath);
  const intApproval = join(intWorkDir, 'interrupt-approval.json');
  const intSignature = join(intWorkDir, 'interrupt-signature.b64url');
  const intClock = signingProcedureClockEnv(Number(captureForInterrupt.evidence.proofExecutedAtMs));
  const interruptRun = runSigningIssuanceInterruptMidWriteSync(interruptBash, {
    ...freshMetadataEnv(),
    ...trustedNodeEnvForValidation(),
    ...intClock,
    M55_R8_PROVIDER_PRODUCTION_STEP_GO: 'STEP_0_PREAPPLY',
    M55_R8_INDEPENDENT_CONFIRMED_STEP_GO: 'STEP_0_PREAPPLY',
    M55_R8_PROOF_ARTIFACT_SHA256: captureForInterrupt.evidence.digest,
    M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH: captureForInterrupt.proofPath,
    M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH: intApproval,
    M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH: intSignature,
    M55_R8_VALIDATION_INTERRUPT_HANG_V1: '1',
  });
  const intResidue = signingPrivateOutputResidue(intApproval, intSignature);
  const intTrapExit = interruptRun.status === 130;
  recordPublished(
    'published_signing_interrupt_cleans_private_outputs',
    interruptRun.sawNonemptyApprovalPartBeforeExit === true &&
      interruptRun.approvalPartSizeBeforeExit > 0 &&
      interruptRun.sigIntSent === true &&
      intTrapExit &&
      !intResidue,
    `status=${interruptRun.status} signal=${interruptRun.signal ?? ''} sawPart=${interruptRun.sawNonemptyApprovalPartBeforeExit} partBytes=${interruptRun.approvalPartSizeBeforeExit} residue=${intResidue}`,
  );

  result.published_signing_procedure = {
    pass: publishedCases.every((row) => row.pass),
    cases: publishedCases,
    domain: FRESH_EXECUTION_EVIDENCE_DOMAIN,
    production_human_key_path_not_used_in_validation: true,
    fixture_substitution_isolated_copy_only: true,
    isolated_verifier_same_outputs_as_procedure:
      publishedCases.find((c) => c.case === 'published_capture_then_signing_issuance_positive')?.pass === true,
  };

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
    'missing_trusted_node_pin',
    'trusted_node_sha_mismatch',
    'wrong_key_signature',
    'bad_signature',
    'wrong_domain',
    'wrong_step_in_approval',
    'artifact_tampered_after_signature',
    'expired_approval',
    'future_proof_time',
    'approval_ttl_exceeds_900000ms',
    'confirm_to_issue_exceeds_300000ms',
    'proof_age_exceeds_86400000ms',
    'historical_close_reused_as_fresh',
    'missing_production_step_go',
  ];
  const ran = new Set(result.runtime.affected_cases.map((n) => n.case));
  result.unimplemented_cases = required.filter((c) => !ran.has(c));
  const isolationStepPasses = result.runtime.affected_cases
    .filter((c) => c.case.startsWith('isolated_verifier_accepts_disposable_'))
    .every((c) => c.pass);
  const casesOk = result.runtime.affected_cases.every((n) => n.pass) && result.unimplemented_cases.length === 0;
  const wrapperOk =
    result.wrapper_validation.length === STEP_MARKERS.length * PRODUCTION_WRAPPER_FIXTURE_CASES.length &&
    result.wrapper_validation.every((row) => row.pass);
  const wrapperPositiveOk = STEP_MARKERS.every(([, , stepGo]) =>
    result.wrapper_validation.some((row) => row.case === `${stepGo}_stdout_exact_bytes` && row.pass),
  );
  result.verdict =
    result.static.ok &&
    result.runtime.positive.pass &&
    isolationStepPasses &&
    casesOk &&
    wrapperOk &&
    wrapperPositiveOk &&
    result.published_signing_procedure?.pass
      ? VERDICT_GREEN
      : 'HOLD';
} catch (e) {
  result.error = String(e.message || e).slice(0, 800);
}

console.log(JSON.stringify(result, null, 2));
process.exit(result.verdict === VERDICT_GREEN ? 0 : 1);
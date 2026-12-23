/**
 * Shared Human Production execution gates for the P3 + Settlement packet.
 * Copied from _generate_r8_provider_p1_p2_packet.mjs; P1/P2 generator is not refactored.
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const ACQUIRE_REL = 'scripts/sql/production/r8/m55_r8_prod_execution_connection_acquire_v1.sh';
const WAVE_LOCK_KEY = 'm55_r8_prod_provider_p1_p2_v1';
const PRODUCTION_REF = 'hsdxixvoijuujhpyxgdo';
const BINDING_CLOSE_CITATION = 'M55_R8_BINDING_CLOSE_dpl_6qjkR9SVoPUki24ujDUFBABGtZru';
const BINDING_CLOSE_DEPLOYMENT_ID = 'dpl_6qjkR9SVoPUki24ujDUFBABGtZru';
const BINDING_CLOSE_COMMIT = '11b086fc8d5466ea11435c746171b73de0515355';
const BINDING_CLOSE_HOSTNAME = 'm55-webv2-9nffj6uae-m55-official.vercel.app';
const BINDING_CLOSE_CANONICAL_ALIAS = 'm-55.jp';
const BINDING_CLOSE_VERCEL_TEAM = 'm55-official';
const BINDING_CLOSE_VERCEL_PROJECT = 'm55-webv2';
const BINDING_CLOSE_VERCEL_PROJECT_ID = 'prj_xV9X6WGhIkBoowsrak8qQPJVJJbX';
const BINDING_CLOSE_ENVIRONMENT = 'production';
const BINDING_CLOSE_BRANCH = 'main';
const BINDING_CLOSE_PROVENANCE =
  'HUMAN_TERMINAL_ACTUAL_EXECUTION_GPT_SCREENSHOT_GITHUB_VERCEL_IDENTITY';
const BINDING_CLOSE_CREDENTIAL_KIND = 'LEGACY_SERVICE_ROLE';
const FRESH_EXECUTION_EVIDENCE_DOMAIN = 'm55-r8-fresh-execution-evidence-approval-v1';
const FRESH_EXECUTION_EVIDENCE_SCHEMA = 'm55.r8.fresh-execution-evidence-approval.v1';
const FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS = 900_000;
const FRESH_EXECUTION_EVIDENCE_MAX_PROOF_AGE_MS = 86_400_000;
const FRESH_EXECUTION_EVIDENCE_MAX_CONFIRM_TO_ISSUE_MS = 300_000;
const HUMAN_ED25519_SIGNING_KEY_PATH =
  '/Volumes/M55_PAIR_P5_SIGNING_KEY/M55_PAIR_P5_ED25519_PRIVATE.pem';
const HUMAN_ED25519_TRUST_KEY_ID = 'm55-pair-p5-human-ed25519-v1';
const HUMAN_ED25519_PUBLIC_KEY_SPKI_DER_SHA256 =
  'ed26629878b8dba852a1e7d74ca1ee05f4d6bba3209aa57454be14290b8367ee';
const HUMAN_ED25519_PUBLIC_KEY_SPKI_DER_BASE64 =
  'MCowBQYDK2VwAyEAFRYHPu/aI935ejZlFFVJjg/Le7Pik+Pj80m9HYt9nYg=';

let REPO = '';
let SHA_PINS_REL = '';

export function configureHumanExecutionLib({ repo, shaPinsRel }) {
  REPO = repo;
  SHA_PINS_REL = shaPinsRel;
}

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function humanShaGate() {
  const acquireSha = sha256File(join(REPO, ACQUIRE_REL));
  return `cd "$(git rev-parse --show-toplevel)" || exit 1
if ! shasum -a 256 -c ${SHA_PINS_REL}; then
  printf 'HOLD_SHA256_MISMATCH\\n' >&2
  exit 1
fi
ACQUIRE_SHA_EXPECTED='${acquireSha}'
ACQUIRE_SHA_ACTUAL="$(shasum -a 256 scripts/sql/production/r8/m55_r8_prod_execution_connection_acquire_v1.sh | awk '{print $1}')"
if [[ -z "$ACQUIRE_SHA_ACTUAL" || "$ACQUIRE_SHA_ACTUAL" != "$ACQUIRE_SHA_EXPECTED" ]]; then
  printf 'HOLD_ACQUIRE_SCRIPT_SHA256_MISMATCH\\n' >&2
  exit 1
fi`;
}

function humanHistoricalBindingCloseGate() {
  return `if [[ -z "\${M55_R8_PROVIDER_BINDING_EVIDENCE_REF:-}" ]]; then
  printf 'HOLD_BINDING_EVIDENCE_REF_UNSET\\n' >&2
  exit 1
fi
if [[ "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == *'<'* || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == *'>'* \\
   || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == '<BINDING_CLOSE_EVIDENCE_ID>' \\
   || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == '<INDEPENDENT_BINDING_CLOSE_EVIDENCE_ID>' ]]; then
  printf 'HOLD_BINDING_EVIDENCE_PLACEHOLDER_UNSUBSTITUTED\\n' >&2
  exit 1
fi
if [[ "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == 'RESOLVED' \\
   || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == 'UNKNOWN' \\
   || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == 'YES' \\
   || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == 'TRUE' \\
   || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == '1' \\
   || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" == LOCAL_* \\
   || \${#M55_R8_PROVIDER_BINDING_EVIDENCE_REF} -lt 16 \\
   || "$M55_R8_PROVIDER_BINDING_EVIDENCE_REF" != '${BINDING_CLOSE_CITATION}' ]]; then
  printf 'HOLD_BINDING_EVIDENCE_REF_NOT_INDEPENDENT_CITATION\\n' >&2
  exit 1
fi
# Historical close remains pinned to the collected deployment. It is not current Production proof.
if [[ -z "\${M55_R8_BINDING_CLOSE_DEPLOYMENT_ID:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_COMMIT:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_HOSTNAME:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_CANONICAL_ALIAS:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_VERCEL_TEAM:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_VERCEL_PROJECT:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_VERCEL_PROJECT_ID:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_ENVIRONMENT:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_BRANCH:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_SUPABASE_REF:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_SOURCE_IDENTITY:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_PREFLIGHT:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_PRODUCTION_IDENTITY_EXACT:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_SUPABASE_URL_EXACT:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_CREDENTIAL_EXACT:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_EXIT_CODE:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_CREDENTIAL_KIND:-}" \\
   || -z "\${M55_R8_BINDING_CLOSE_PROVENANCE:-}" ]]; then
  printf 'HOLD_BINDING_CLOSE_EVIDENCE_MISSING\\n' >&2
  exit 1
fi
if [[ "$M55_R8_BINDING_CLOSE_SOURCE_IDENTITY" != 'GREEN' \\
   || "$M55_R8_BINDING_CLOSE_PREFLIGHT" != 'GREEN' \\
   || "$M55_R8_BINDING_CLOSE_PRODUCTION_IDENTITY_EXACT" != 'true' \\
   || "$M55_R8_BINDING_CLOSE_SUPABASE_URL_EXACT" != 'true' \\
   || "$M55_R8_BINDING_CLOSE_CREDENTIAL_EXACT" != 'true' \\
   || "$M55_R8_BINDING_CLOSE_EXIT_CODE" != '0' \\
   || "$M55_R8_BINDING_CLOSE_CREDENTIAL_KIND" != '${BINDING_CLOSE_CREDENTIAL_KIND}' ]]; then
  printf 'HOLD_BINDING_CLOSE_RESULT_NOT_GREEN\\n' >&2
  exit 1
fi
if [[ "$M55_R8_BINDING_CLOSE_DEPLOYMENT_ID" != '${BINDING_CLOSE_DEPLOYMENT_ID}' \\
   || "$M55_R8_BINDING_CLOSE_COMMIT" != '${BINDING_CLOSE_COMMIT}' \\
   || "$M55_R8_BINDING_CLOSE_HOSTNAME" != '${BINDING_CLOSE_HOSTNAME}' \\
   || "$M55_R8_BINDING_CLOSE_CANONICAL_ALIAS" != '${BINDING_CLOSE_CANONICAL_ALIAS}' \\
   || "$M55_R8_BINDING_CLOSE_VERCEL_TEAM" != '${BINDING_CLOSE_VERCEL_TEAM}' \\
   || "$M55_R8_BINDING_CLOSE_VERCEL_PROJECT" != '${BINDING_CLOSE_VERCEL_PROJECT}' \\
   || "$M55_R8_BINDING_CLOSE_VERCEL_PROJECT_ID" != '${BINDING_CLOSE_VERCEL_PROJECT_ID}' \\
   || "$M55_R8_BINDING_CLOSE_ENVIRONMENT" != '${BINDING_CLOSE_ENVIRONMENT}' \\
   || "$M55_R8_BINDING_CLOSE_BRANCH" != '${BINDING_CLOSE_BRANCH}' \\
   || "$M55_R8_BINDING_CLOSE_SUPABASE_REF" != '${PRODUCTION_REF}' \\
   || "$M55_R8_BINDING_CLOSE_PROVENANCE" != '${BINDING_CLOSE_PROVENANCE}' ]]; then
  printf 'HOLD_BINDING_CLOSE_EVIDENCE_MISMATCH\\n' >&2
  exit 1
fi
printf 'HISTORICAL_BINDING_CLOSE_CONSUMED\\n'`;
}

function freshExecutionEvidenceVerifierNodeSource() {
  return `import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
const DOMAIN='${FRESH_EXECUTION_EVIDENCE_DOMAIN}';
const SCHEMA='${FRESH_EXECUTION_EVIDENCE_SCHEMA}';
const MAX_TTL=${FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS};
const MAX_PROOF_AGE=${FRESH_EXECUTION_EVIDENCE_MAX_PROOF_AGE_MS};
const MAX_CONFIRM_TO_ISSUE=${FRESH_EXECUTION_EVIDENCE_MAX_CONFIRM_TO_ISSUE_MS};
const HISTORICAL_DPL='${BINDING_CLOSE_DEPLOYMENT_ID}';
const HISTORICAL_COMMIT='${BINDING_CLOSE_COMMIT}';
const PINNED_TEAM='${BINDING_CLOSE_VERCEL_TEAM}';
const PINNED_PROJECT='${BINDING_CLOSE_VERCEL_PROJECT}';
const PINNED_PROJECT_ID='${BINDING_CLOSE_VERCEL_PROJECT_ID}';
const PINNED_BRANCH='${BINDING_CLOSE_BRANCH}';
const PINNED_ALIAS='${BINDING_CLOSE_CANONICAL_ALIAS}';
const PINNED_REF='${PRODUCTION_REF}';
const HOST_RE=/^m55-webv2-[a-z0-9]{9}-m55-official\\.vercel\\.app$/;
const TRUST=[{id:'${HUMAN_ED25519_TRUST_KEY_ID}',b64:'${HUMAN_ED25519_PUBLIC_KEY_SPKI_DER_BASE64}',sha:'${HUMAN_ED25519_PUBLIC_KEY_SPKI_DER_SHA256}'}];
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

function humanFreshExecutionEvidenceTrustedNodePinBlock() {
  return `# Trusted Node: path + SHA-256 must match an independent Human+GPT Node identity confirmation record for this wave.
# Runtime checks below prove file/execPath self-consistency only; ad-hoc path+sha chosen only at gate time is not independent approval.
if [[ -z "\${M55_R8_TRUSTED_NODE_BIN:-}" || -z "\${M55_R8_TRUSTED_NODE_SHA256:-}" ]]; then
  printf 'HOLD_FRESH_EXECUTION_NODE_BIN_UNTRUSTED\\n' >&2
  exit 1
fi
if [[ "\${M55_R8_TRUSTED_NODE_BIN}" != /* || ! -f "\${M55_R8_TRUSTED_NODE_BIN}" || ! -x "\${M55_R8_TRUSTED_NODE_BIN}" ]]; then
  printf 'HOLD_FRESH_EXECUTION_NODE_BIN_UNTRUSTED\\n' >&2
  exit 1
fi
M55_R8_NODE_SHA_ACTUAL="$(/usr/bin/shasum -a 256 "\${M55_R8_TRUSTED_NODE_BIN}" | /usr/bin/awk '{print $1}')"
if [[ -z "\$M55_R8_NODE_SHA_ACTUAL" || "\$M55_R8_NODE_SHA_ACTUAL" != "\${M55_R8_TRUSTED_NODE_SHA256}" ]]; then
  printf 'HOLD_FRESH_EXECUTION_NODE_BIN_MISMATCH\\n' >&2
  exit 1
fi
M55_R8_NODE_EXEC_PATH="$(/usr/bin/env -i "\${M55_R8_TRUSTED_NODE_BIN}" -p 'process.execPath' 2>/dev/null || true)"
if [[ -z "\$M55_R8_NODE_EXEC_PATH" || "\$M55_R8_NODE_EXEC_PATH" != "\${M55_R8_TRUSTED_NODE_BIN}" ]]; then
  printf 'HOLD_FRESH_EXECUTION_NODE_EXEC_MISMATCH\\n' >&2
  exit 1
fi`;
}

const SIGNING_PROCEDURE_BEGIN = '# BEGIN M55_R8_HUMAN_FRESH_EXECUTION_SIGNING_PROCEDURE_V1';
const SIGNING_PROCEDURE_END = '# END M55_R8_HUMAN_FRESH_EXECUTION_SIGNING_PROCEDURE_V1';
const PROOF_CAPTURE_BEGIN = '# BEGIN M55_R8_HUMAN_FRESH_EXECUTION_PROOF_CAPTURE_V1';
const PROOF_CAPTURE_END = '# END M55_R8_HUMAN_FRESH_EXECUTION_PROOF_CAPTURE_V1';
const HANDOFF_BEGIN = '# BEGIN M55_R8_HUMAN_GPT_INDEPENDENT_CONFIRMATION_HANDOFF_V1';
const HANDOFF_END = '# END M55_R8_HUMAN_GPT_INDEPENDENT_CONFIRMATION_HANDOFF_V1';
const SIGNING_ISSUANCE_BEGIN = '# BEGIN M55_R8_HUMAN_FRESH_EXECUTION_SIGNING_ISSUANCE_V1';
const SIGNING_ISSUANCE_END = '# END M55_R8_HUMAN_FRESH_EXECUTION_SIGNING_ISSUANCE_V1';
const SIGNING_APPROVAL_EXPIRES_OFFSET_MS =
  FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS - 5_000;
const SIGNING_APPROVAL_KEYS_JSON = JSON.stringify([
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
]);

function freshExecutionEvidenceProofCaptureShellSource() {
  return `set -euo pipefail
umask 077
_m55_r8_proof_abort() {
  local _msg="\${1:-HOLD_FRESH_EXECUTION_PROOF_CAPTURE_FAILED}"
  /bin/rm -f "\${M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH:-}" 2>/dev/null || true
  /usr/bin/printf '%s\\n' "\$_msg" >&2
  exit 1
}
REPO="\$(git rev-parse --show-toplevel)"
PROOF_CLI="\$REPO/scripts/production/m55_r8_runtime_binding_proof.ts"
for _v in M55_R8_TRUSTED_NODE_BIN M55_R8_TRUSTED_NODE_SHA256 M55_R8_FRESH_VERCEL_TEAM M55_R8_FRESH_VERCEL_PROJECT M55_R8_FRESH_VERCEL_PROJECT_ID M55_R8_FRESH_VERCEL_TARGET M55_R8_FRESH_DEPLOYMENT_ID M55_R8_FRESH_COMMIT_SHA M55_R8_FRESH_BRANCH M55_R8_FRESH_DEPLOYMENT_HOSTNAME M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS M55_R8_FRESH_CANONICAL_ALIAS_BOUND M55_R8_FRESH_SUPABASE_REF M55_R8_PROVIDER_PRODUCTION_STEP_GO M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH; do
  if [[ -z "\${!_v:-}" ]]; then
    _m55_r8_proof_abort HOLD_FRESH_EXECUTION_PROOF_CAPTURE_INPUT_MISSING
  fi
done
/bin/mkdir -p "\$(dirname "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH")"
/bin/rm -f "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" 2>/dev/null || true
PROOF_TMP="\$(mktemp -t m55r8proof.XXXXXX)"
chmod 600 "\$PROOF_TMP" 2>/dev/null || true
set +e
"\$M55_R8_TRUSTED_NODE_BIN" "\$PROOF_CLI" --human-approved-once \\
  "\$M55_R8_FRESH_DEPLOYMENT_ID" \\
  "\$M55_R8_FRESH_COMMIT_SHA" \\
  "\$M55_R8_FRESH_DEPLOYMENT_HOSTNAME" >"\$PROOF_TMP"
PROOF_RC=\$?
set -e
if [[ \$PROOF_RC -ne 0 ]]; then
  /bin/rm -f "\$PROOF_TMP"
  _m55_r8_proof_abort HOLD_FRESH_EXECUTION_PROOF_CAPTURE_FAILED
fi
if [[ ! -s "\$PROOF_TMP" ]]; then
  /bin/rm -f "\$PROOF_TMP"
  _m55_r8_proof_abort HOLD_FRESH_EXECUTION_PROOF_CAPTURE_FAILED
fi
/bin/mv -f "\$PROOF_TMP" "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH"
if ! chmod 600 "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" 2>/dev/null; then
  /bin/rm -f "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH"
  _m55_r8_proof_abort HOLD_FRESH_EXECUTION_PROOF_CAPTURE_FAILED
fi
M55_R8_PROOF_ARTIFACT_SHA256_CAPTURED="\$(/usr/bin/shasum -a 256 "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" | /usr/bin/awk '{print \$1}')"
export M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH M55_R8_FRESH_DEPLOYMENT_ID M55_R8_FRESH_COMMIT_SHA
set +e
"\$M55_R8_TRUSTED_NODE_BIN" --input-type=module <<'M55_R8_PROOF_VALIDATE_V1'
import { readFileSync } from 'node:fs';
const fail = () => process.exit(1);
const artifact = readFileSync(process.env.M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH);
if (artifact.length < 1 || artifact.length > 2048) fail();
const raw = artifact.toString('utf8').trim();
let proof;
try { proof = JSON.parse(raw); } catch { fail(); }
const canonical = JSON.stringify({ deployment: proof.deployment, commit: proof.commit, productionIdentityExact: true, supabaseUrlExact: true, credentialExact: true });
if (raw !== canonical || proof.productionIdentityExact !== true || proof.supabaseUrlExact !== true || proof.credentialExact !== true) fail();
if (proof.deployment !== process.env.M55_R8_FRESH_DEPLOYMENT_ID || proof.commit !== process.env.M55_R8_FRESH_COMMIT_SHA) fail();
M55_R8_PROOF_VALIDATE_V1
PROOF_VALIDATE_RC=\$?
set -e
if [[ \$PROOF_VALIDATE_RC -ne 0 ]]; then
  /bin/rm -f "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH"
  _m55_r8_proof_abort HOLD_FRESH_EXECUTION_PROOF_CAPTURE_FAILED
fi
export M55_R8_PROOF_EXECUTED_AT_MS="\$("\$M55_R8_TRUSTED_NODE_BIN" -p 'String(Date.now())')"
/usr/bin/printf 'M55_R8_FRESH_EXECUTION_PROOF_CAPTURE_COMPLETE\\n'
/usr/bin/printf 'M55_R8_PROOF_CAPTURE_EXIT_CODE=0\\n'
/usr/bin/printf 'M55_R8_PROOF_ARTIFACT_SHA256=%s\\n' "\$M55_R8_PROOF_ARTIFACT_SHA256_CAPTURED"
/usr/bin/printf 'M55_R8_PROOF_EXECUTED_AT_MS=%s\\n' "\$M55_R8_PROOF_EXECUTED_AT_MS"
/usr/bin/printf 'M55_R8_PROOF_CAPTURE_STEP_GO=%s\\n' "\$M55_R8_PROVIDER_PRODUCTION_STEP_GO"`;
}

function freshExecutionEvidenceSigningIssuanceShellSource() {
  return `set -euo pipefail
umask 077
_m55_r8_sign_cleanup_all() {
  /bin/rm -f \\
    "\${M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH:-}" \\
    "\${M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH:-}" \\
    "\${M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH:-}.part" \\
    "\${M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH:-}.part" 2>/dev/null || true
}
trap '_m55_r8_sign_cleanup_all; exit 130' INT
trap '_m55_r8_sign_cleanup_all; exit 143' TERM
_m55_r8_sign_abort() {
  local _msg="\${1:-HOLD_FRESH_EXECUTION_SIGNING_PROCEDURE_FAILED}"
  _m55_r8_sign_cleanup_all
  /usr/bin/printf '%s\\n' "\$_msg" >&2
  exit 1
}
M55_R8_HUMAN_ED25519_SIGNING_KEY_PATH="${HUMAN_ED25519_SIGNING_KEY_PATH}"
M55_R8_REGISTERED_TRUST_KEY_ID="${HUMAN_ED25519_TRUST_KEY_ID}"
M55_R8_REGISTERED_TRUST_SPKI_SHA256="${HUMAN_ED25519_PUBLIC_KEY_SPKI_DER_SHA256}"
for _v in M55_R8_TRUSTED_NODE_BIN M55_R8_TRUSTED_NODE_SHA256 M55_R8_FRESH_VERCEL_TEAM M55_R8_FRESH_VERCEL_PROJECT M55_R8_FRESH_VERCEL_PROJECT_ID M55_R8_FRESH_VERCEL_TARGET M55_R8_FRESH_DEPLOYMENT_ID M55_R8_FRESH_COMMIT_SHA M55_R8_FRESH_BRANCH M55_R8_FRESH_DEPLOYMENT_HOSTNAME M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS M55_R8_FRESH_CANONICAL_ALIAS_BOUND M55_R8_FRESH_SUPABASE_REF M55_R8_PROVIDER_PRODUCTION_STEP_GO M55_R8_INDEPENDENT_CONFIRMED_STEP_GO M55_R8_PROOF_ARTIFACT_SHA256 M55_R8_PROOF_EXECUTED_AT_MS M55_R8_INDEPENDENT_CONFIRMED_AT_MS M55_R8_APPROVAL_ISSUED_AT_MS M55_R8_APPROVAL_EXPIRES_AT_MS M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH; do
  if [[ -z "\${!_v:-}" ]]; then
    _m55_r8_sign_abort HOLD_FRESH_EXECUTION_SIGNING_INPUT_MISSING
  fi
done
if [[ "\$M55_R8_INDEPENDENT_CONFIRMED_STEP_GO" != "\$M55_R8_PROVIDER_PRODUCTION_STEP_GO" ]]; then
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_STEP_GO_MISMATCH
fi
if [[ ! "\$M55_R8_INDEPENDENT_CONFIRMED_AT_MS" =~ ^[0-9]+$ ]] || [[ \${#M55_R8_INDEPENDENT_CONFIRMED_AT_MS} -lt 13 ]]; then
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_INDEPENDENT_CONFIRMATION_TIMESTAMP_INVALID
fi
/bin/mkdir -p "\$(dirname "\$M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH")" "\$(dirname "\$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH")"
_m55_r8_sign_cleanup_all
if [[ ! -f "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" || ! -s "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" ]]; then
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_PROOF_ARTIFACT_MISSING
fi
M55_R8_PROOF_ARTIFACT_SHA256_COMPUTED="\$(/usr/bin/shasum -a 256 "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" | /usr/bin/awk '{print \$1}')"
if [[ "\$M55_R8_PROOF_ARTIFACT_SHA256" != "\$M55_R8_PROOF_ARTIFACT_SHA256_COMPUTED" ]]; then
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_PROOF_DIGEST_MISMATCH
fi
export M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH M55_R8_FRESH_DEPLOYMENT_ID M55_R8_FRESH_COMMIT_SHA
set +e
"\$M55_R8_TRUSTED_NODE_BIN" --input-type=module <<'M55_R8_PROOF_VALIDATE_V1'
import { readFileSync } from 'node:fs';
const fail = () => process.exit(1);
const artifact = readFileSync(process.env.M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH);
if (artifact.length < 1 || artifact.length > 2048) fail();
const raw = artifact.toString('utf8').trim();
let proof;
try { proof = JSON.parse(raw); } catch { fail(); }
const canonical = JSON.stringify({ deployment: proof.deployment, commit: proof.commit, productionIdentityExact: true, supabaseUrlExact: true, credentialExact: true });
if (raw !== canonical || proof.productionIdentityExact !== true || proof.supabaseUrlExact !== true || proof.credentialExact !== true) fail();
if (proof.deployment !== process.env.M55_R8_FRESH_DEPLOYMENT_ID || proof.commit !== process.env.M55_R8_FRESH_COMMIT_SHA) fail();
M55_R8_PROOF_VALIDATE_V1
PROOF_VALIDATE_RC=\$?
set -e
if [[ \$PROOF_VALIDATE_RC -ne 0 ]]; then
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_PROOF_ARTIFACT_UNREADABLE
fi
export M55_R8_HUMAN_ED25519_SIGNING_KEY_PATH M55_R8_REGISTERED_TRUST_KEY_ID M55_R8_REGISTERED_TRUST_SPKI_SHA256
export M55_R8_PROOF_ARTIFACT_SHA256 M55_R8_PROOF_EXECUTED_AT_MS M55_R8_INDEPENDENT_CONFIRMED_AT_MS
export M55_R8_APPROVAL_ISSUED_AT_MS M55_R8_APPROVAL_EXPIRES_AT_MS M55_R8_PROVIDER_PRODUCTION_STEP_GO
export M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH
export M55_R8_FRESH_VERCEL_TEAM M55_R8_FRESH_VERCEL_PROJECT M55_R8_FRESH_VERCEL_PROJECT_ID M55_R8_FRESH_VERCEL_TARGET
export M55_R8_FRESH_DEPLOYMENT_ID M55_R8_FRESH_COMMIT_SHA M55_R8_FRESH_BRANCH M55_R8_FRESH_DEPLOYMENT_HOSTNAME
export M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS M55_R8_FRESH_CANONICAL_ALIAS_BOUND M55_R8_FRESH_SUPABASE_REF
set +e
"\$M55_R8_TRUSTED_NODE_BIN" --input-type=module <<'M55_R8_FRESH_EXECUTION_SIGN_V1'
import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const fail = () => process.exit(1);
const int = (v) => typeof v === 'number' && Number.isSafeInteger(v);
const DOMAIN = '${FRESH_EXECUTION_EVIDENCE_DOMAIN}';
const SCHEMA = '${FRESH_EXECUTION_EVIDENCE_SCHEMA}';
const KEYS = ${SIGNING_APPROVAL_KEYS_JSON};
const MAX_TTL = ${FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS};
const MAX_PROOF_AGE = ${FRESH_EXECUTION_EVIDENCE_MAX_PROOF_AGE_MS};
const MAX_CONFIRM_TO_ISSUE = ${FRESH_EXECUTION_EVIDENCE_MAX_CONFIRM_TO_ISSUE_MS};
const artifactPath = process.env.M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH;
const artifact = readFileSync(artifactPath);
const artifactSha = createHash('sha256').update(artifact).digest('hex');
if (artifactSha !== process.env.M55_R8_PROOF_ARTIFACT_SHA256) fail();
const proofExecutedAtMs = Number(process.env.M55_R8_PROOF_EXECUTED_AT_MS);
const independentConfirmedAtMs = Number(process.env.M55_R8_INDEPENDENT_CONFIRMED_AT_MS);
const approvalIssuedAtMs = Number(process.env.M55_R8_APPROVAL_ISSUED_AT_MS);
const approvalExpiresAtMs = Number(process.env.M55_R8_APPROVAL_EXPIRES_AT_MS);
if (![proofExecutedAtMs, independentConfirmedAtMs, approvalIssuedAtMs, approvalExpiresAtMs].every(int)) fail();
const now = Date.now();
if (approvalExpiresAtMs - approvalIssuedAtMs > MAX_TTL || approvalExpiresAtMs - approvalIssuedAtMs <= 0) fail();
if (approvalIssuedAtMs - independentConfirmedAtMs > MAX_CONFIRM_TO_ISSUE) fail();
if (proofExecutedAtMs > now || independentConfirmedAtMs < proofExecutedAtMs || approvalIssuedAtMs < independentConfirmedAtMs || approvalExpiresAtMs <= approvalIssuedAtMs) fail();
if (now < approvalIssuedAtMs || now >= approvalExpiresAtMs || now - proofExecutedAtMs > MAX_PROOF_AGE) fail();
const pem = readFileSync(process.env.M55_R8_HUMAN_ED25519_SIGNING_KEY_PATH);
const privateKey = createPrivateKey(pem);
const publicKey = createPublicKey(privateKey);
if (publicKey.asymmetricKeyType !== 'ed25519') fail();
const der = publicKey.export({ type: 'spki', format: 'der' });
const derivedSha = createHash('sha256').update(der).digest('hex');
const expectedSha = process.env.M55_R8_REGISTERED_TRUST_SPKI_SHA256;
const expectedKeyId = process.env.M55_R8_REGISTERED_TRUST_KEY_ID;
if (!expectedSha || !expectedKeyId || derivedSha !== expectedSha) fail();
const approval = {
  schema: SCHEMA,
  domain: DOMAIN,
  trustKeyId: expectedKeyId,
  trustPublicKeySpkiSha256: expectedSha,
  proofArtifactSha256: artifactSha,
  proofExecutedAtMs,
  independentConfirmedAtMs,
  approvalIssuedAtMs,
  approvalExpiresAtMs,
  vercelTeam: process.env.M55_R8_FRESH_VERCEL_TEAM,
  vercelProject: process.env.M55_R8_FRESH_VERCEL_PROJECT,
  vercelProjectId: process.env.M55_R8_FRESH_VERCEL_PROJECT_ID,
  vercelTarget: process.env.M55_R8_FRESH_VERCEL_TARGET,
  deploymentId: process.env.M55_R8_FRESH_DEPLOYMENT_ID,
  commitSha: process.env.M55_R8_FRESH_COMMIT_SHA,
  branch: process.env.M55_R8_FRESH_BRANCH,
  deploymentHostname: process.env.M55_R8_FRESH_DEPLOYMENT_HOSTNAME,
  canonicalProductionAlias: process.env.M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS,
  supabaseProjectRef: process.env.M55_R8_FRESH_SUPABASE_REF,
  proofProductionIdentityExact: true,
  proofSupabaseUrlExact: true,
  proofCredentialExact: true,
  productionStepGo: process.env.M55_R8_PROVIDER_PRODUCTION_STEP_GO,
};
const ordered = {};
for (const key of KEYS) ordered[key] = approval[key];
const approvalJson = JSON.stringify(ordered);
if (approvalJson !== JSON.stringify(approval)) fail();
const message = Buffer.from(JSON.stringify([DOMAIN, ordered]));
const signature = sign(null, message, privateKey).toString('base64url');
const approvalPart = process.env.M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH + '.part';
const signaturePart = process.env.M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH + '.part';
writeFileSync(approvalPart, approvalJson);
writeFileSync(signaturePart, signature);
M55_R8_FRESH_EXECUTION_SIGN_V1
SIGN_RC=\$?
set -e
if [[ \$SIGN_RC -ne 0 ]]; then
  _m55_r8_sign_cleanup_all
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_SIGNING_PROCEDURE_FAILED
fi
if [[ ! -s "\$M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH.part" || ! -s "\$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH.part" ]]; then
  _m55_r8_sign_cleanup_all
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_SIGNING_PROCEDURE_FAILED
fi
if ! /bin/mv -f "\$M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH.part" "\$M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH"; then
  _m55_r8_sign_cleanup_all
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_SIGNING_PROCEDURE_FAILED
fi
if ! /bin/mv -f "\$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH.part" "\$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH"; then
  _m55_r8_sign_cleanup_all
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_SIGNING_PROCEDURE_FAILED
fi
set +e
chmod 600 "\$M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH" 2>/dev/null
APPROVAL_CHMOD_RC=\$?
chmod 600 "\$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH" 2>/dev/null
SIGNATURE_CHMOD_RC=\$?
set -e
if [[ \$APPROVAL_CHMOD_RC -ne 0 || \$SIGNATURE_CHMOD_RC -ne 0 ]]; then
  _m55_r8_sign_cleanup_all
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_SIGNING_OUTPUT_PERMISSION_FAILED
fi
if [[ ! -s "\$M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH" || ! -s "\$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH" ]]; then
  _m55_r8_sign_cleanup_all
  _m55_r8_sign_abort HOLD_FRESH_EXECUTION_SIGNING_PROCEDURE_FAILED
fi
/usr/bin/printf 'M55_R8_FRESH_EXECUTION_SIGNING_ISSUANCE_COMPLETE\\n'`;
}

function commentWrapProcedureShell(shell) {
  return shell
    .split('\n')
    .map((line) => (line.length ? '# ' + line : '#'))
    .join('\n');
}

function humanGptIndependentConfirmationHandoffBlock() {
  return `${HANDOFF_BEGIN}
# Human/GPT independent confirmation between proof capture and signing issuance (reuse existing Human+GPT session record; no new authority).
# Do not re-run scripts/production/m55_r8_runtime_binding_proof.ts in this handoff or in signing issuance.
#
# A) Confirm proof capture stdout (exact lines) and exit code 0 from the capture session:
#    M55_R8_FRESH_EXECUTION_PROOF_CAPTURE_COMPLETE
#    M55_R8_PROOF_CAPTURE_EXIT_CODE=0
#    M55_R8_PROOF_ARTIFACT_SHA256=<64-hex>
#    M55_R8_PROOF_EXECUTED_AT_MS=<safe-integer-ms>
#    M55_R8_PROOF_CAPTURE_STEP_GO=<production step GO for this gate>
#
# B) Independently verify the private proof artifact bytes at M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH:
#    CAPTURE_DIGEST="\$(/usr/bin/shasum -a 256 "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" | /usr/bin/awk '{print \$1}')"
#    test "\$CAPTURE_DIGEST" = "<M55_R8_PROOF_ARTIFACT_SHA256 from capture stdout>"
#    test -s "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH"
#
# C) After Human+GPT agreement, transcribe the externally recorded independent confirmation time and capture values into signing inputs (30_signing_session.env or exports before issuance):
#    PROHIBITED: local Date.now() / Trusted Node now substitution for M55_R8_INDEPENDENT_CONFIRMED_AT_MS (must be the actual Human+GPT independent confirmation ms).
#    export M55_R8_INDEPENDENT_CONFIRMED_AT_MS="<safe-integer-ms from Human+GPT independent confirmation record>"
#    export M55_R8_PROOF_ARTIFACT_SHA256="<digest from capture stdout>"
#    export M55_R8_PROOF_EXECUTED_AT_MS="<ms from capture stdout>"
#    export M55_R8_INDEPENDENT_CONFIRMED_STEP_GO="<step from M55_R8_PROOF_CAPTURE_STEP_GO>"
#    export M55_R8_PROVIDER_PRODUCTION_STEP_GO="<same step required by this Production gate>"
#    export M55_R8_APPROVAL_ISSUED_AT_MS="\$("\$M55_R8_TRUSTED_NODE_BIN" -p 'String(Date.now())')"
#    export M55_R8_APPROVAL_EXPIRES_AT_MS="\$("\$M55_R8_TRUSTED_NODE_BIN" -p 'String(Number(process.env.M55_R8_APPROVAL_ISSUED_AT_MS)+${SIGNING_APPROVAL_EXPIRES_OFFSET_MS})')"
#
# D) Execute only ${SIGNING_ISSUANCE_BEGIN} … ${SIGNING_ISSUANCE_END} (signing issuance does not invoke proof CLI).
${HANDOFF_END}`;
}

function humanFreshExecutionEvidenceSigningProcedureBlock() {
  return `${SIGNING_PROCEDURE_BEGIN}
${PROOF_CAPTURE_BEGIN}
${commentWrapProcedureShell(freshExecutionEvidenceProofCaptureShellSource())}
${PROOF_CAPTURE_END}
${humanGptIndependentConfirmationHandoffBlock()}
${SIGNING_ISSUANCE_BEGIN}
${commentWrapProcedureShell(freshExecutionEvidenceSigningIssuanceShellSource())}
${SIGNING_ISSUANCE_END}
${SIGNING_PROCEDURE_END}`;
}

function humanFreshExecutionEvidenceGate(stepGo) {
  const verifySrcB64 = Buffer.from(freshExecutionEvidenceVerifierNodeSource(), 'utf8').toString('base64');
  return `# Execute ${SIGNING_PROCEDURE_BEGIN} block before this gate (proof capture, then independent confirmation, then signing issuance).
# Fresh execution evidence route: scripts/production/m55_r8_runtime_binding_proof.ts
# Human Ed25519 approval (domain ${FRESH_EXECUTION_EVIDENCE_DOMAIN}) binds artifact SHA-256, proof times, metadata, and step GO.
# This is independent Human approval — not Production server-issued signed proof.
# Verifier launch: absolute pinned Node SHA + process.execPath match; env -i allowlist only; exact stdout success token (no partial match).
${humanFreshExecutionEvidenceTrustedNodePinBlock()}
if [[ -z "\${M55_R8_FRESH_VERCEL_TEAM:-}" \\
   || -z "\${M55_R8_FRESH_VERCEL_PROJECT:-}" \\
   || -z "\${M55_R8_FRESH_VERCEL_PROJECT_ID:-}" \\
   || -z "\${M55_R8_FRESH_VERCEL_TARGET:-}" \\
   || -z "\${M55_R8_FRESH_DEPLOYMENT_ID:-}" \\
   || -z "\${M55_R8_FRESH_COMMIT_SHA:-}" \\
   || -z "\${M55_R8_FRESH_BRANCH:-}" \\
   || -z "\${M55_R8_FRESH_DEPLOYMENT_HOSTNAME:-}" \\
   || -z "\${M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS:-}" \\
   || -z "\${M55_R8_FRESH_CANONICAL_ALIAS_BOUND:-}" \\
   || -z "\${M55_R8_FRESH_SUPABASE_REF:-}" \\
   || -z "\${M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH:-}" \\
   || -z "\${M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH:-}" \\
   || -z "\${M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH:-}" ]]; then
  printf 'HOLD_FRESH_EXECUTION_EVIDENCE_MISSING\\n' >&2
  exit 1
fi
if [[ ! -f "$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" || ! -f "$M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH" || ! -f "$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH" ]]; then
  printf 'HOLD_FRESH_EXECUTION_EVIDENCE_ARTIFACT_UNREADABLE\\n' >&2
  exit 1
fi
FRESH_VERIFY_STDOUT="$(mktemp -t m55r8fv.out.XXXXXX)"
FRESH_VERIFY_STDERR="$(mktemp -t m55r8fv.err.XXXXXX)"
chmod 600 "\$FRESH_VERIFY_STDOUT" "\$FRESH_VERIFY_STDERR" 2>/dev/null || true
_m55_r8_fresh_verify_cleanup() {
  /bin/rm -f "\$FRESH_VERIFY_STDOUT" "\$FRESH_VERIFY_STDERR"
}
_m55_r8_fresh_verify_fail() {
  local _combined
  _combined="\$(/bin/cat "\$FRESH_VERIFY_STDERR" "\$FRESH_VERIFY_STDOUT" 2>/dev/null || true)"
  _m55_r8_fresh_verify_cleanup
  if /usr/bin/printf '%s' "\$_combined" | /usr/bin/grep -Eq 'HOLD_[A-Z0-9_]+'; then
    /usr/bin/printf '%s\\n' "\$(/usr/bin/printf '%s' "\$_combined" | /usr/bin/grep -Eo 'HOLD_[A-Z0-9_]+' | /usr/bin/tail -n 1)" >&2
  else
    printf 'HOLD_FRESH_EXECUTION_VERIFY_OUTPUT_MISMATCH\\n' >&2
  fi
  exit 1
}
set +e
/usr/bin/env -i \\
  "M55_R8_FRESH_VERCEL_TEAM=\${M55_R8_FRESH_VERCEL_TEAM}" \\
  "M55_R8_FRESH_VERCEL_PROJECT=\${M55_R8_FRESH_VERCEL_PROJECT}" \\
  "M55_R8_FRESH_VERCEL_PROJECT_ID=\${M55_R8_FRESH_VERCEL_PROJECT_ID}" \\
  "M55_R8_FRESH_VERCEL_TARGET=\${M55_R8_FRESH_VERCEL_TARGET}" \\
  "M55_R8_FRESH_DEPLOYMENT_ID=\${M55_R8_FRESH_DEPLOYMENT_ID}" \\
  "M55_R8_FRESH_COMMIT_SHA=\${M55_R8_FRESH_COMMIT_SHA}" \\
  "M55_R8_FRESH_BRANCH=\${M55_R8_FRESH_BRANCH}" \\
  "M55_R8_FRESH_DEPLOYMENT_HOSTNAME=\${M55_R8_FRESH_DEPLOYMENT_HOSTNAME}" \\
  "M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS=\${M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS}" \\
  "M55_R8_FRESH_CANONICAL_ALIAS_BOUND=\${M55_R8_FRESH_CANONICAL_ALIAS_BOUND}" \\
  "M55_R8_FRESH_SUPABASE_REF=\${M55_R8_FRESH_SUPABASE_REF}" \\
  "\${M55_R8_TRUSTED_NODE_BIN}" --input-type=module -e "\$(/usr/bin/printf '%s' '${verifySrcB64}' | /usr/bin/base64 -d)" -- \\
  "\$M55_R8_FRESH_RUNTIME_PROOF_ARTIFACT_PATH" \\
  "\$M55_R8_FRESH_EXECUTION_EVIDENCE_APPROVAL_PATH" \\
  "\$M55_R8_FRESH_EXECUTION_EVIDENCE_SIGNATURE_PATH" \\
  '${stepGo}' >"\$FRESH_VERIFY_STDOUT" 2>"\$FRESH_VERIFY_STDERR"
FRESH_VERIFY_RC=$?
set -e
FRESH_VERIFY_STDERR_BYTES="\$(/usr/bin/wc -c <"\$FRESH_VERIFY_STDERR" | /usr/bin/tr -d '[:space:]')"
if [[ \$FRESH_VERIFY_RC -ne 0 ]]; then
  _m55_r8_fresh_verify_fail
fi
if [[ -z "\$FRESH_VERIFY_STDERR_BYTES" || "\$FRESH_VERIFY_STDERR_BYTES" -ne 0 ]]; then
  _m55_r8_fresh_verify_fail
fi
if ! /usr/bin/printf '%s' \$'FRESH_EXECUTION_EVIDENCE_VERIFIED\\n' | /usr/bin/cmp -s - "\$FRESH_VERIFY_STDOUT"; then
  _m55_r8_fresh_verify_fail
fi
_m55_r8_fresh_verify_cleanup
printf 'FRESH_EXECUTION_EVIDENCE_ACCEPTED\\n'`;
}

function humanProductionBindingGate(stepGo) {
  return `${humanHistoricalBindingCloseGate()}
${humanFreshExecutionEvidenceGate(stepGo)}
if [[ -z "\${M55_R8_PROVIDER_PRODUCTION_STEP_GO:-}" \\
   || "$M55_R8_PROVIDER_PRODUCTION_STEP_GO" != '${stepGo}' ]]; then
  printf 'HOLD_PRODUCTION_STEP_GO_MISSING\\n' >&2
  exit 1
fi
# Historical close consumption is not Production preapply or apply approval.
printf 'PRODUCTION_BINDING_GATE_READY\\n'`;
}

function humanStepBlock({ mode, appName, psqlVars, sqlFile, expectCommit, expectPostcheckPass, postcheckVerdict, stepGo }) {
  const ack = expectCommit
    ? `if ! grep -E '^COMMIT$' "$LOG_FILE" >/dev/null; then
  m55_r8_prod_preserve_step_evidence "$LOG_FILE" "HOLD_NO_DEFINITIVE_COMMIT_ACK" || true
  printf 'HOLD_NO_DEFINITIVE_COMMIT_ACK\\n' >&2
  exit 3
fi`
    : '';
  const post = expectPostcheckPass
    ? `if ! grep -E '${postcheckVerdict || 'M55_R8_POSTCHECK_VERDICT: PASS'}' "$LOG_FILE" >/dev/null; then
  m55_r8_prod_preserve_step_evidence "$LOG_FILE" "HOLD_POSTCHECK_VERDICT_NOT_PASS" || true
  printf 'HOLD_POSTCHECK_VERDICT_NOT_PASS\\n' >&2
  exit 4
fi`
    : '';
  return `${humanShaGate()}
${humanProductionBindingGate(stepGo)}
SQL_BASE="$(git rev-parse --show-toplevel)/scripts/sql/production/r8"
PSQL_BIN="/opt/homebrew/opt/libpq/bin/psql"
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGSSLMODE PGSSLROOTCERT PGPASSFILE
unset M55_R8_CONNECTION_SYNTAX_PROBE M55_R8_TEST_HARNESS M55_R8_PASSFILE M55_R8_PASSFILE_OWNED M55_R8_CA_FILE M55_R8_PSQL_CONN_ARGS M55_R8_PGOPTIONS
umask 077
source "$SQL_BASE/m55_r8_prod_execution_connection_acquire_v1.sh"
if ! m55_r8_prod_reject_inherited_connection_state; then
  exit 6
fi
LOG_FILE="$(mktemp -t m55_r8_step.XXXXXX)" || { printf 'HOLD_LOG_MKTEMP_FAILED\\n' >&2; exit 8; }
chmod 600 "$LOG_FILE" || true
cleanup_step() {
  m55_r8_prod_finalize_step_cleanup || true
  rm -f -- "$LOG_FILE"
}
trap cleanup_step EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP
# KEY: copy from Mac Passwords, then Enter when prompted.
if ! m55_r8_prod_acquire_pg_connection ${mode} ${appName}; then
  printf 'HOLD_CREDENTIAL_ACQUISITION_FAILED\\n' >&2
  exit 5
fi
set +e
set -o pipefail
if [[ -n "\${M55_R8_PGOPTIONS:-}" ]]; then
  env -i PATH="/opt/homebrew/opt/libpq/bin:/usr/bin:/bin" \\
    PGPASSFILE="$M55_R8_PASSFILE" \\
    PGSSLROOTCERT="$M55_R8_CA_FILE" \\
    PGOPTIONS="$M55_R8_PGOPTIONS" \\
    "$PSQL_BIN" -X -w -v ON_ERROR_STOP=1 --pset=pager=off \\
    "$M55_R8_PSQL_CONN_ARGS" ${psqlVars} \\
    -f "$SQL_BASE/${sqlFile}" \\
    2>&1 | tee "$LOG_FILE"
else
  env -i PATH="/opt/homebrew/opt/libpq/bin:/usr/bin:/bin" \\
    PGPASSFILE="$M55_R8_PASSFILE" \\
    PGSSLROOTCERT="$M55_R8_CA_FILE" \\
    "$PSQL_BIN" -X -w -v ON_ERROR_STOP=1 --pset=pager=off \\
    "$M55_R8_PSQL_CONN_ARGS" ${psqlVars} \\
    -f "$SQL_BASE/${sqlFile}" \\
    2>&1 | tee "$LOG_FILE"
fi
_m55_r8_pipestatus=("\${PIPESTATUS[@]}")
PSQL_EXIT="\${_m55_r8_pipestatus[0]:-99}"
TEE_EXIT="\${_m55_r8_pipestatus[1]:-99}"
set -e
if [[ "$PSQL_EXIT" -ne 0 || "$TEE_EXIT" -ne 0 ]]; then
  m55_r8_prod_preserve_step_evidence "$LOG_FILE" "STOP_PSQL_TEE psql=$PSQL_EXIT tee=$TEE_EXIT" || true
  printf 'STOP_PSQL_TEE psql=%s tee=%s\\n' "$PSQL_EXIT" "$TEE_EXIT" >&2
  exit 7
fi
${ack}
${post}
m55_r8_prod_finalize_step_cleanup || exit 9`;
}

const int = (v) => typeof v === 'number' && Number.isSafeInteger(v);

/** Mirrors signing-issuance timing contract (for regression tests). */
export function validateFreshExecutionSigningTiming({
  proofExecutedAtMs,
  independentConfirmedAtMs,
  approvalIssuedAtMs,
  approvalExpiresAtMs,
  now = Date.now(),
}) {
  if (!int(proofExecutedAtMs)) {
    return 'HOLD_FRESH_EXECUTION_PROOF_TIMESTAMP_INVALID';
  }
  if (!int(independentConfirmedAtMs)) {
    return 'HOLD_FRESH_EXECUTION_INDEPENDENT_CONFIRMATION_TIMESTAMP_MISSING';
  }
  if (!int(approvalIssuedAtMs) || !int(approvalExpiresAtMs)) {
    return 'HOLD_FRESH_EXECUTION_APPROVAL_TIMESTAMP_INVALID';
  }
  if (
    approvalExpiresAtMs - approvalIssuedAtMs > FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS ||
    approvalExpiresAtMs - approvalIssuedAtMs <= 0
  ) {
    return 'HOLD_FRESH_EXECUTION_EVIDENCE_STALE';
  }
  if (
    approvalIssuedAtMs - independentConfirmedAtMs >
    FRESH_EXECUTION_EVIDENCE_MAX_CONFIRM_TO_ISSUE_MS
  ) {
    return 'HOLD_FRESH_EXECUTION_INDEPENDENT_CONFIRMATION_STALE';
  }
  if (proofExecutedAtMs > now) {
    return 'HOLD_FRESH_EXECUTION_PROOF_TIMESTAMP_FUTURE';
  }
  if (independentConfirmedAtMs < proofExecutedAtMs) {
    return 'HOLD_FRESH_EXECUTION_INDEPENDENT_CONFIRMATION_BEFORE_PROOF';
  }
  if (approvalIssuedAtMs < independentConfirmedAtMs) {
    return 'HOLD_FRESH_EXECUTION_INDEPENDENT_CONFIRMATION_FUTURE';
  }
  if (approvalExpiresAtMs <= approvalIssuedAtMs) {
    return 'HOLD_FRESH_EXECUTION_APPROVAL_EXPIRY_INVALID';
  }
  if (now < approvalIssuedAtMs || now >= approvalExpiresAtMs) {
    return 'HOLD_FRESH_EXECUTION_APPROVAL_WALL_CLOCK';
  }
  if (now - proofExecutedAtMs > FRESH_EXECUTION_EVIDENCE_MAX_PROOF_AGE_MS) {
    return 'HOLD_FRESH_EXECUTION_PROOF_AGE_EXCEEDED';
  }
  return null;
}

export {
  ACQUIRE_REL,
  PRODUCTION_REF,
  BINDING_CLOSE_CITATION,
  FRESH_EXECUTION_EVIDENCE_DOMAIN,
  FRESH_EXECUTION_EVIDENCE_APPROVAL_MAX_TTL_MS,
  FRESH_EXECUTION_EVIDENCE_MAX_PROOF_AGE_MS,
  FRESH_EXECUTION_EVIDENCE_MAX_CONFIRM_TO_ISSUE_MS,
  sha256File,
  humanShaGate,
  humanHistoricalBindingCloseGate,
  humanFreshExecutionEvidenceSigningProcedureBlock,
  humanProductionBindingGate,
  humanStepBlock,
};

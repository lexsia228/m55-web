import { createPrivateKey, createPublicKey, randomBytes, sign } from 'node:crypto';
import { closeSync, openSync, readFileSync, readSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import {
  authenticationMessage,
  credentialMessage,
  freshDeploymentMetadataExact,
  freshDeploymentMetadataFromEnv,
  parseCanonicalBindingResponse,
  productionBranch,
  registeredKey,
  validTarget,
} from '../../lib/m55/diagnostics/r8ProductionRuntimeBindingProof.ts';

const COMMON_HOLD = 'HOLD: runtime binding proof unavailable';

class ProofStageFailure extends Error {
  readonly stageCode: string;

  constructor(stageCode: string) {
    super();
    this.name = 'ProofStageFailure';
    this.stageCode = stageCode;
  }
}

function failProof(stageCode?: string) {
  if (stageCode) console.error(stageCode);
  console.error(COMMON_HOLD);
  process.exitCode = 1;
}

function hiddenCredential(): string {
  const tty = process.stdin;
  if (!tty.isTTY || !process.stderr.isTTY || tty.isRaw) throw new ProofStageFailure('HOLD_CREDENTIAL_INPUT');
  const fd = openSync('/dev/tty', 'r');
  const input = Buffer.alloc(4096);
  const stty = (...args: string[]) => execFileSync('/bin/stty', args, {
    stdio: [fd, 'pipe', 'ignore'],
    encoding: 'utf8',
  }).trim();
  try {
    const original = stty('-g');
    try {
      stty('-echo', '-echonl', 'icanon');
      process.stderr.write('Production secret credential (hidden, Enter to finish): ');
      const count = readSync(fd, input, 0, input.length, null);
      if (count < 2 || input[count - 1] !== 10) throw new ProofStageFailure('HOLD_CREDENTIAL_INPUT');
      return input.toString('utf8', 0, count - 1);
    } finally {
      stty(original);
      process.stderr.write('\n');
    }
  } catch (err) {
    if (err instanceof ProofStageFailure) throw err;
    throw new ProofStageFailure('HOLD_CREDENTIAL_INPUT');
  } finally {
    input.fill(0);
    closeSync(fd);
  }
}

function credentialFormatAccepted(value: string): boolean {
  if (!value || value.trim() !== value || /[\r\n]/.test(value)) return false;
  if (value.startsWith('sb_secret_') && value.length > 'sb_secret_'.length) return true;
  const parts = value.split('.');
  return parts.length === 3 && parts.every((part) => /^[\w-]+$/.test(part));
}

async function main() {
  const [flag, deployment, commit, hostname] = process.argv.slice(2);
  if (flag !== '--human-approved-once' || process.argv.length !== 6) throw new Error();
  const target = { deployment, commit, branch: productionBranch, hostname };
  // Format restriction only. CLI arguments alone are not Fresh metadata proof.
  if (!validTarget(target)) throw new Error();
  if (!freshDeploymentMetadataExact(target, freshDeploymentMetadataFromEnv(process.env))) {
    throw new Error();
  }
  const pem = readFileSync('/Volumes/M55_PAIR_P5_SIGNING_KEY/M55_PAIR_P5_ED25519_PRIVATE.pem');
  const key = (() => {
    try {
      return createPrivateKey(pem);
    } finally {
      pem.fill(0);
    }
  })();
  if (!createPublicKey(key).equals(registeredKey())) throw new Error();
  const credential = hiddenCredential();
  // Format acceptance is not project-identity proof.
  if (!credentialFormatAccepted(credential)) throw new ProofStageFailure('HOLD_CREDENTIAL_FORMAT');
  const issued = Date.now();
  const challenge = {
    ...target,
    nonce: randomBytes(32).toString('hex'),
    issued,
    expires: issued + 60_000,
  };
  let proof: string;
  let auth: string;
  try {
    proof = sign(null, credentialMessage(challenge, credential), key).toString('base64url');
    auth = sign(null, authenticationMessage(challenge, proof), key).toString('base64url');
  } catch {
    throw new ProofStageFailure('HOLD_PROOF_SIGNING');
  }
  let response: Response;
  try {
    response = await fetch('https://' + hostname + '/api/diagnostics/build', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challenge, proof, auth }),
    });
  } catch {
    throw new ProofStageFailure('HOLD_FETCH_FAILED');
  }
  if (response.status !== 200) {
    throw new ProofStageFailure(`HOLD_HTTP_STATUS=${response.status}`);
  }
  if (response.headers.get('cache-control') !== 'no-store') {
    throw new ProofStageFailure('HOLD_HTTP_CACHE');
  }
  const raw = await response.text();
  const result = parseCanonicalBindingResponse(raw, {
    deployment,
    commit,
    nonce: challenge.nonce,
  });
  if (!result) throw new ProofStageFailure('HOLD_RESPONSE_PARSE');
  const { supabaseUrlExact, credentialExact } = result;
  console.log(JSON.stringify({
    deployment,
    commit,
    productionIdentityExact: true,
    supabaseUrlExact,
    credentialExact,
  }));
  if (!supabaseUrlExact || !credentialExact) process.exitCode = 1;
}

main().catch((err) => {
  if (err instanceof ProofStageFailure) {
    failProof(err.stageCode);
    return;
  }
  failProof();
});
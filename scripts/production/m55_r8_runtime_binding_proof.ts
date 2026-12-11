import { createPrivateKey, createPublicKey, randomBytes, sign } from 'node:crypto';
import { closeSync, openSync, readFileSync, readSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import {
  authenticationMessage,
  credentialMessage,
  freshDeploymentMetadataExact,
  freshDeploymentMetadataFromEnv,
  productionBranch,
  registeredKey,
  validTarget,
} from '../../lib/m55/diagnostics/r8ProductionRuntimeBindingProof.ts';

function hiddenCredential(): string {
  const tty = process.stdin;
  if (!tty.isTTY || !process.stderr.isTTY || tty.isRaw) throw new Error();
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
      if (count < 2 || input[count - 1] !== 10) throw new Error();
      return input.toString('utf8', 0, count - 1);
    } finally {
      stty(original);
      process.stderr.write('\n');
    }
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
  if (!credentialFormatAccepted(credential)) throw new Error();
  const issued = Date.now();
  const challenge = {
    ...target,
    nonce: randomBytes(32).toString('hex'),
    issued,
    expires: issued + 60_000,
  };
  const proof = sign(null, credentialMessage(challenge, credential), key).toString('base64url');
  const auth = sign(null, authenticationMessage(challenge, proof), key).toString('base64url');
  const response = await fetch('https://' + hostname + '/api/diagnostics/build', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(30_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ challenge, proof, auth }),
  });
  if (response.status !== 200 || response.headers.get('cache-control') !== 'no-store') {
    throw new Error();
  }
  const result = await response.json() as {
    deployment?: unknown;
    commit?: unknown;
    productionIdentityExact?: unknown;
    supabaseUrlExact?: unknown;
    credentialExact?: unknown;
  };
  if (result.deployment !== deployment ||
      result.commit !== commit ||
      result.productionIdentityExact !== true ||
      typeof result.supabaseUrlExact !== 'boolean' ||
      typeof result.credentialExact !== 'boolean') {
    throw new Error();
  }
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

main().catch(() => {
  console.error('HOLD: runtime binding proof unavailable');
  process.exitCode = 1;
});

import { execFileSync } from 'node:child_process';
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { closeSync, constants, existsSync, fsyncSync, fstatSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  PAIR_P5_OPERATIONAL_HUMAN_ATTESTATION_TRUST_ANCHORS,
  PAIR_P5_OPERATIONAL_HUMAN_PUBLIC_KEY_SPKI_DER_SHA256,
  PAIR_P5_OPERATIONAL_HUMAN_TRUST_KEY_ID,
} from '../../lib/m55/previewRemoteApply/pairP5HumanPreviewUiAttestation.ts';
import type { ProductionDeploymentMigrationAuthority } from './m55_production_deployment_migration_authority.ts';

const DOMAIN = 'm55-pair-p5-production-migration-authority:v1';
const verifiedAuthorities = new WeakMap<ProductionDeploymentMigrationAuthority, { issued: number; expiry: number }>();

export function pairProductionVerifiedAuthorityExpiry(authority: ProductionDeploymentMigrationAuthority): number | undefined {
  const verified = verifiedAuthorities.get(authority);
  const now = Date.now();
  return verified && verified.issued <= now && now < verified.expiry ? verified.expiry : undefined;
}

function freezeJson(value: unknown): void {
  if (!value || typeof value !== 'object') return;
  for (const child of Object.values(value)) freezeJson(child);
  Object.freeze(value);
}

const HUMAN_KEY_PATH = '/Volumes/M55_PAIR_P5_SIGNING_KEY/M55_PAIR_P5_ED25519_PRIVATE.pem';

function registeredKey() {
  const anchor = PAIR_P5_OPERATIONAL_HUMAN_ATTESTATION_TRUST_ANCHORS.find(
    (item) => item.status === 'ACTIVE' && item.trustKeyId === PAIR_P5_OPERATIONAL_HUMAN_TRUST_KEY_ID,
  );
  if (!anchor) throw new Error('HOLD_PAIR_PRODUCTION_AUTHORITY_TRUST_ANCHOR');
  const der = Buffer.from(anchor.publicKeySpkiDerBase64, 'base64');
  if (createHash('sha256').update(der).digest('hex') !== PAIR_P5_OPERATIONAL_HUMAN_PUBLIC_KEY_SPKI_DER_SHA256) {
    throw new Error('HOLD_PAIR_PRODUCTION_AUTHORITY_TRUST_ANCHOR');
  }
  const key = createPublicKey({ key: der, format: 'der', type: 'spki' });
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('HOLD_PAIR_PRODUCTION_AUTHORITY_TRUST_ANCHOR');
  return key;
}

function message(authority: ProductionDeploymentMigrationAuthority): Buffer {
  return Buffer.from(JSON.stringify({ domain: DOMAIN, authority }), 'utf8');
}

export function readPairProductionPrivateJson(path: string): unknown {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.uid !== process.getuid?.() || (stat.mode & 0o777) !== 0o600 || stat.size > 1_048_576) {
      throw new Error('HOLD_PAIR_PRODUCTION_AUTHORITY_PRIVATE_FILE');
    }
    return JSON.parse(readFileSync(fd, 'utf8')) as unknown;
  } finally {
    closeSync(fd);
  }
}

export function verifyPairProductionAuthoritySignature(
  input: unknown,
  nowMs: number,
): { authority: ProductionDeploymentMigrationAuthority } | { error: string } {
  if (!input || typeof input !== 'object' || !('signature_base64' in input)) {
    return { error: 'HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_MISSING' };
  }
  const envelope = input as { domain?: unknown; authority?: ProductionDeploymentMigrationAuthority; signature_base64?: unknown };
  if (envelope.domain !== DOMAIN) return { error: 'HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_DOMAIN' };
  if (Object.keys(envelope).length !== 3 || !envelope.authority || typeof envelope.authority !== 'object' ||
      Array.isArray(envelope.authority) || typeof envelope.signature_base64 !== 'string') {
    return { error: 'HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_INVALID' };
  }
  try {
    const signature = Buffer.from(envelope.signature_base64, 'base64');
    const signedMessage = message(envelope.authority);
    if (signature.length !== 64 || signature.toString('base64') !== envelope.signature_base64 ||
        !verify(null, signedMessage, registeredKey(), signature)) {
      return { error: 'HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_INVALID' };
    }
    const { authority } = JSON.parse(signedMessage.toString('utf8')) as {
      authority: ProductionDeploymentMigrationAuthority;
    };
    if (!authority || typeof authority !== 'object' || Array.isArray(authority)) {
      return { error: 'HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_INVALID' };
    }
    const issued = Date.parse(authority.issued_at);
    const expiry = Date.parse(authority.expires_at);
    if (!Number.isFinite(nowMs) || !Number.isFinite(issued) || !Number.isFinite(expiry) ||
        new Date(issued).toISOString() !== authority.issued_at ||
        new Date(expiry).toISOString() !== authority.expires_at ||
        issued > nowMs || expiry <= nowMs || expiry <= issued) {
      return { error: 'HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_TIME' };
    }
    freezeJson(authority);
    verifiedAuthorities.set(authority, { issued, expiry });
    return { authority };
  } catch {
    return { error: 'HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_INVALID' };
  }
}

/** Human-local CLI only. The signer has no injectable key or backend access. */
export function signPairProductionAuthorityLocally(
  authority: ProductionDeploymentMigrationAuthority,
  output: string,
  nowMs: number,
): void {
  if (process.platform !== 'darwin' || !process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('HOLD_PAIR_PRODUCTION_AUTHORITY_HUMAN_LOCAL_REQUIRED');
  }
  const fd = openSync(HUMAN_KEY_PATH, constants.O_RDONLY | constants.O_NOFOLLOW);
  let pem: Buffer | undefined;
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.uid !== process.getuid?.() || (stat.mode & 0o077) !== 0 || stat.size > 16_384) {
      throw new Error('HOLD_PAIR_PRODUCTION_AUTHORITY_PRIVATE_KEY_FILE');
    }
    pem = readFileSync(fd);
    const key = createPrivateKey(pem);
    if (!createPublicKey(key).equals(registeredKey())) {
      throw new Error('HOLD_PAIR_PRODUCTION_AUTHORITY_HUMAN_KEY_MISMATCH');
    }
    const envelope = { domain: DOMAIN, authority, signature_base64: sign(null, message(authority), key).toString('base64') };
    if ('error' in verifyPairProductionAuthoritySignature(envelope, nowMs)) {
      throw new Error('HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_SELF_CHECK');
    }
    writeFileSync(output, JSON.stringify(envelope, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  } finally {
    pem?.fill(0);
    closeSync(fd);
  }
}

/** Common across linked worktrees. A claimed nonce remains spent even on later failure. */
export function pairProductionAuthorityNonceFile(root: string, nonceHash: string): string {
  if (!/^[0-9a-f]{64}$/.test(nonceHash)) throw new Error('HOLD_PAIR_PRODUCTION_AUTHORITY_NONCE_INVALID');
  const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
  if (!common.startsWith('/')) throw new Error('HOLD_PAIR_PRODUCTION_AUTHORITY_NONCE_STORAGE');
  return join(common, 'm55-pair-p5-production-authority-nonces', nonceHash);
}

export function pairProductionAuthorityNonceSpent(file: string): boolean {
  return existsSync(file);
}

export function claimPairProductionAuthorityNonce(file: string): void {
  const dir = dirname(file);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const fd = openSync(file, 'wx', 0o600);
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  for (const path of [dir, dirname(dir)]) {
    const directory = openSync(path, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
    try {
      fsyncSync(directory);
    } finally {
      closeSync(directory);
    }
  }
}

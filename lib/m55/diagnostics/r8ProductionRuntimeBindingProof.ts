import { createHash, createPublicKey, verify } from 'node:crypto';

/**
 * Production binding verification trust registration for the existing Human
 * Ed25519 public key. This is not Preview attestation inheritance.
 */
export const R8_PRODUCTION_RUNTIME_BINDING_TRUST_KEY_ID =
  'm55-pair-p5-human-ed25519-v1' as const;

export const R8_PRODUCTION_RUNTIME_BINDING_PUBLIC_KEY_SPKI_DER_SHA256 =
  'ed26629878b8dba852a1e7d74ca1ee05f4d6bba3209aa57454be14290b8367ee' as const;

export const R8_PRODUCTION_RUNTIME_BINDING_PUBLIC_KEY_SPKI_DER_BASE64 =
  'MCowBQYDK2VwAyEAFRYHPu/aI935ejZlFFVJjg/Le7Pik+Pj80m9HYt9nYg=' as const;

export const productionBranch = 'main';
export const productionRef = 'hsdxixvoijuujhpyxgdo';
export const productionSupabaseUrl = 'https://hsdxixvoijuujhpyxgdo.supabase.co';
export const productionCredentialDomain = 'm55-r8-production-runtime-credential-v1';
export const productionAuthDomain = 'm55-r8-production-runtime-auth-v1';
export const previewCredentialDomain = 'm55-pair-p5-runtime-credential-v1';
export const previewAuthDomain = 'm55-pair-p5-runtime-auth-v1';
export const productionTeam = 'm55-official';
export const productionProject = 'm55-webv2';
export const productionProjectId = 'prj_xV9X6WGhIkBoowsrak8qQPJVJJbX';
export const canonicalProductionAlias = 'm-55.jp';
export const productionDeploymentHostnamePattern =
  /^m55-webv2-[a-z0-9]{9}-m55-official\.vercel\.app$/;

const limit = 2048;

export type Challenge = {
  deployment: string;
  commit: string;
  branch: string;
  hostname: string;
  nonce: string;
  issued: number;
  expires: number;
};

export function validTarget(
  value: Pick<Challenge, 'deployment' | 'commit' | 'branch' | 'hostname'>,
): boolean {
  return typeof value.deployment === 'string' &&
    /^dpl_[a-zA-Z0-9]{8,64}$/.test(value.deployment) &&
    typeof value.commit === 'string' &&
    /^[a-f0-9]{40}$/.test(value.commit) &&
    value.branch === productionBranch &&
    typeof value.hostname === 'string' &&
    productionDeploymentHostnamePattern.test(value.hostname);
}

export type FreshProductionDeploymentMetadata = {
  team: string;
  project: string;
  projectId: string;
  target: string;
  deploymentId: string;
  commitSha: string;
  branch: string;
  deploymentHostname: string;
  canonicalProductionAlias: string;
  canonicalProductionAliasBound: boolean;
};

/**
 * Format restriction is not Fresh metadata proof.
 * CLI arguments alone are not Fresh metadata proof.
 * Human execution must match Fresh authoritative deployment metadata exactly.
 */
export function freshDeploymentMetadataExact(
  target: Pick<Challenge, 'deployment' | 'commit' | 'branch' | 'hostname'>,
  metadata: FreshProductionDeploymentMetadata,
): boolean {
  return validTarget(target) &&
    metadata.team === productionTeam &&
    metadata.project === productionProject &&
    metadata.projectId === productionProjectId &&
    metadata.target === 'production' &&
    metadata.deploymentId === target.deployment &&
    metadata.commitSha === target.commit &&
    metadata.branch === productionBranch &&
    metadata.deploymentHostname === target.hostname &&
    metadata.canonicalProductionAlias === canonicalProductionAlias &&
    metadata.canonicalProductionAliasBound === true;
}

export function freshDeploymentMetadataFromEnv(
  env: Record<string, string | undefined>,
): FreshProductionDeploymentMetadata {
  return {
    team: env.M55_R8_FRESH_VERCEL_TEAM ?? '',
    project: env.M55_R8_FRESH_VERCEL_PROJECT ?? '',
    projectId: env.M55_R8_FRESH_VERCEL_PROJECT_ID ?? '',
    target: env.M55_R8_FRESH_VERCEL_TARGET ?? '',
    deploymentId: env.M55_R8_FRESH_DEPLOYMENT_ID ?? '',
    commitSha: env.M55_R8_FRESH_COMMIT_SHA ?? '',
    branch: env.M55_R8_FRESH_BRANCH ?? '',
    deploymentHostname: env.M55_R8_FRESH_DEPLOYMENT_HOSTNAME ?? '',
    canonicalProductionAlias: env.M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS ?? '',
    canonicalProductionAliasBound: env.M55_R8_FRESH_CANONICAL_ALIAS_BOUND === 'true',
  };
}

export type BindingResponse = {
  deployment: string;
  commit: string;
  nonce: string;
  productionIdentityExact: true;
  supabaseUrlExact: boolean;
  credentialExact: boolean;
};

export function canonicalBindingResponse(value: BindingResponse): string {
  return JSON.stringify({
    deployment: value.deployment,
    commit: value.commit,
    nonce: value.nonce,
    productionIdentityExact: true,
    supabaseUrlExact: value.supabaseUrlExact,
    credentialExact: value.credentialExact,
  });
}

export function parseCanonicalBindingResponse(
  raw: string,
  expected: { deployment: string; commit: string; nonce: string },
): { supabaseUrlExact: boolean; credentialExact: boolean } | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const { deployment, commit, nonce, productionIdentityExact, supabaseUrlExact, credentialExact } = parsed;
    if (typeof deployment !== 'string' ||
        typeof commit !== 'string' ||
        typeof nonce !== 'string' ||
        !/^[a-f0-9]{64}$/.test(nonce) ||
        productionIdentityExact !== true ||
        typeof supabaseUrlExact !== 'boolean' ||
        typeof credentialExact !== 'boolean') {
      return null;
    }
    if (raw !== canonicalBindingResponse({
      deployment,
      commit,
      nonce,
      productionIdentityExact: true,
      supabaseUrlExact,
      credentialExact,
    })) {
      return null;
    }
    if (deployment !== expected.deployment ||
        commit !== expected.commit ||
        nonce !== expected.nonce) {
      return null;
    }
    return { supabaseUrlExact, credentialExact };
  } catch {
    return null;
  }
}

export function credentialMessage(challenge: Challenge, credential: string) {
  return Buffer.from(JSON.stringify([productionCredentialDomain, challenge, credential]));
}

export function authenticationMessage(challenge: Challenge, proof: string) {
  return Buffer.from(JSON.stringify([productionAuthDomain, challenge, proof]));
}

export function registeredKey() {
  const der = Buffer.from(R8_PRODUCTION_RUNTIME_BINDING_PUBLIC_KEY_SPKI_DER_BASE64, 'base64');
  if (createHash('sha256').update(der).digest('hex') !==
      R8_PRODUCTION_RUNTIME_BINDING_PUBLIC_KEY_SPKI_DER_SHA256) {
    throw new Error('Invalid anchor');
  }
  const key = createPublicKey({ key: der, type: 'spki', format: 'der' });
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('Invalid algorithm');
  return key;
}

async function readBody(request: Request) {
  if (request.headers.get('content-type') !== 'application/json' ||
      request.headers.has('content-encoding') ||
      Number(request.headers.get('content-length')) > limit) {
    return null;
  }
  const reader = request.body?.getReader();
  if (!reader) return null;
  const data = Buffer.alloc(limit);
  let size = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    if (size + chunk.value.length > limit) {
      await reader.cancel();
      return null;
    }
    data.set(chunk.value, size);
    size += chunk.value.length;
  }
  return data.toString('utf8', 0, size);
}

function signature(value: unknown) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{86}$/.test(value)) return null;
  const bytes = Buffer.from(value, 'base64url');
  return bytes.length === 64 && bytes.toString('base64url') === value ? bytes : null;
}

export async function runtimeBindingResponse(request: Request): Promise<Response> {
  const headers = { 'Cache-Control': 'no-store' };
  const denied = () => new Response(null, { status: 404, headers });
  try {
    if (request.method !== 'POST' ||
        process.env.VERCEL !== '1' ||
        process.env.VERCEL_ENV !== 'production' ||
        process.env.VERCEL_GIT_COMMIT_REF !== productionBranch) {
      return denied();
    }
    const raw = await readBody(request);
    if (!raw) return denied();
    const parsed = JSON.parse(raw) as {
      challenge?: Challenge;
      proof?: unknown;
      auth?: unknown;
    };
    const challenge = parsed.challenge;
    const proof = parsed.proof;
    const auth = parsed.auth;
    if (!challenge || typeof challenge !== 'object') return denied();
    const { deployment, commit, branch, hostname, nonce, issued, expires } = challenge;
    const expected = { deployment, commit, branch, hostname, nonce, issued, expires };
    // Exact wire encoding also rejects duplicate properties and unsigned extensions.
    // Short-lived challenge only; this is not a one-time nonce consumption claim.
    if (raw !== JSON.stringify({ challenge: expected, proof, auth }) ||
        !validTarget(expected) ||
        deployment !== process.env.VERCEL_DEPLOYMENT_ID ||
        commit !== process.env.VERCEL_GIT_COMMIT_SHA ||
        hostname !== process.env.VERCEL_URL ||
        typeof nonce !== 'string' ||
        !/^[a-f0-9]{64}$/.test(nonce) ||
        !Number.isSafeInteger(issued) ||
        !Number.isSafeInteger(expires) ||
        expires - issued > 60_000 ||
        issued > Date.now() ||
        expires <= Date.now()) {
      return denied();
    }
    const authBytes = signature(auth);
    const proofBytes = signature(proof);
    const key = registeredKey();
    if (!authBytes || !proofBytes ||
        !verify(null, authenticationMessage(expected, String(proof)), key, authBytes)) {
      return denied();
    }
    const credential = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const matches = !!credential &&
      verify(null, credentialMessage(expected, credential), key, proofBytes);
    return new Response(canonicalBindingResponse({
      deployment,
      commit,
      nonce,
      productionIdentityExact: true,
      supabaseUrlExact: process.env.NEXT_PUBLIC_SUPABASE_URL === productionSupabaseUrl,
      credentialExact: matches,
    }), {
      status: 200,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  } catch {
    return denied();
  }
}

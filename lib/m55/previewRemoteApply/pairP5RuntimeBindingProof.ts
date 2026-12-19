import { createHash, createPublicKey, verify } from 'node:crypto';
import {
  PAIR_P5_OPERATIONAL_HUMAN_ATTESTATION_TRUST_ANCHORS,
  PAIR_P5_OPERATIONAL_HUMAN_PUBLIC_KEY_SPKI_DER_SHA256,
  PAIR_P5_OPERATIONAL_HUMAN_TRUST_KEY_ID,
} from './pairP5HumanPreviewUiAttestation.ts';

export const pairBranch = 'feat/m55-pair-p5-owned-state-identity-v1';
export const previewRef = 'sbogwyzldjxxouhqtpnq';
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

export function validTarget(value: Pick<Challenge, 'deployment' | 'commit' | 'branch' | 'hostname'>): boolean {
  return typeof value.deployment === 'string' && /^dpl_[a-zA-Z0-9]{8,64}$/.test(value.deployment) &&
    typeof value.commit === 'string' && /^[a-f0-9]{40}$/.test(value.commit) &&
    value.branch === pairBranch && typeof value.hostname === 'string' &&
    /^m55-webv2-[a-z0-9]{9}-m55-official\.vercel\.app$/.test(value.hostname);
}

export function credentialMessage(challenge: Challenge, credential: string) {
  return Buffer.from(JSON.stringify(['m55-pair-p5-runtime-credential-v1', challenge, credential]));
}

export function authenticationMessage(challenge: Challenge, proof: string) {
  return Buffer.from(JSON.stringify(['m55-pair-p5-runtime-auth-v1', challenge, proof]));
}

export function registeredKey() {
  const anchor = PAIR_P5_OPERATIONAL_HUMAN_ATTESTATION_TRUST_ANCHORS.find(
    entry => entry.status === 'ACTIVE' && entry.trustKeyId === PAIR_P5_OPERATIONAL_HUMAN_TRUST_KEY_ID,
  );
  if (!anchor) throw new Error('Unavailable anchor');
  const der = Buffer.from(anchor.publicKeySpkiDerBase64, 'base64');
  if (createHash('sha256').update(der).digest('hex') !== PAIR_P5_OPERATIONAL_HUMAN_PUBLIC_KEY_SPKI_DER_SHA256) {
    throw new Error('Invalid anchor');
  }
  const key = createPublicKey({ key: der, type: 'spki', format: 'der' });
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('Invalid algorithm');
  return key;
}

async function readBody(request: Request) {
  if (request.headers.get('content-type') !== 'application/json' || request.headers.has('content-encoding') ||
      Number(request.headers.get('content-length')) > limit) return null;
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
    if (request.method !== 'POST' || process.env.VERCEL !== '1' || process.env.VERCEL_ENV !== 'preview' ||
        process.env.VERCEL_GIT_COMMIT_REF !== pairBranch) return denied();
    const raw = await readBody(request);
    if (!raw) return denied();
    const { challenge, proof, auth } = JSON.parse(raw);
    const { deployment, commit, branch, hostname, nonce, issued, expires } = challenge;
    const expected = { deployment, commit, branch, hostname, nonce, issued, expires };
    // Exact wire encoding also rejects duplicate properties and unsigned extensions.
    if (raw !== JSON.stringify({ challenge: expected, proof, auth }) || !validTarget(expected) ||
        deployment !== process.env.VERCEL_DEPLOYMENT_ID || commit !== process.env.VERCEL_GIT_COMMIT_SHA ||
        hostname !== process.env.VERCEL_URL || typeof nonce !== 'string' || !/^[a-f0-9]{64}$/.test(nonce) ||
        !Number.isSafeInteger(issued) || !Number.isSafeInteger(expires) || expires - issued > 60_000 ||
        issued > Date.now() || expires <= Date.now()) return denied();
    const authBytes = signature(auth);
    const proofBytes = signature(proof);
    const key = registeredKey();
    if (!authBytes || !proofBytes || !verify(null, authenticationMessage(expected, proof), key, authBytes)) {
      return denied();
    }
    const credential = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const matches = !!credential && verify(null, credentialMessage(expected, credential), key, proofBytes);
    return Response.json({
      deployment, commit, previewIdentityExact: true,
      supabaseUrlExact: process.env.NEXT_PUBLIC_SUPABASE_URL === 'https://' + previewRef + '.supabase.co',
      credentialExact: matches,
    }, { headers });
  } catch {
    return denied();
  }
}

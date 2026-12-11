import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { GET } from '../../../app/api/diagnostics/build/route.ts';
import * as operational from './pairP5RuntimeBindingProof.ts';

const source = readFileSync(new URL('./pairP5RuntimeBindingProof.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
const der = publicKey.export({ format: 'der', type: 'spki' });
const secret = 'offline-synthetic-credential';
const deployment = 'dpl_synthetic001';
const commit = 'a'.repeat(40);
const hostname = 'm55-webv2-abcdef123-m55-official.vercel.app';
const environment = {
  VERCEL: '1', VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: operational.pairBranch,
  VERCEL_GIT_COMMIT_SHA: commit, VERCEL_DEPLOYMENT_ID: deployment, VERCEL_URL: hostname,
  NEXT_PUBLIC_SUPABASE_URL: 'https://' + operational.previewRef + '.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: secret,
};

// Only this private copy sees the ephemeral key. No network, disk or provider dependencies.
function isolated(env = environment) {
  const exports = {} as typeof operational;
  runInNewContext(code, {
    exports, process: { env }, Buffer, Response,
    require(name: string) {
      if (name === 'node:crypto') return crypto;
      assert.equal(name, './pairP5HumanPreviewUiAttestation.ts');
      return {
        PAIR_P5_OPERATIONAL_HUMAN_TRUST_KEY_ID: 'fixture',
        PAIR_P5_OPERATIONAL_HUMAN_PUBLIC_KEY_SPKI_DER_SHA256: crypto.createHash('sha256').update(der).digest('hex'),
        PAIR_P5_OPERATIONAL_HUMAN_ATTESTATION_TRUST_ANCHORS: [
          { status: 'ACTIVE', trustKeyId: 'fixture', publicKeySpkiDerBase64: der.toString('base64') },
        ],
      };
    },
  });
  return exports.runtimeBindingResponse;
}

function signed(overrides: Partial<operational.Challenge> = {}, value = secret) {
  const issued = Date.now() - 1000;
  const challenge = {
    deployment, commit, branch: operational.pairBranch, hostname, nonce: '1'.repeat(64),
    issued, expires: issued + 60_000, ...overrides,
  };
  const proof = crypto.sign(null, operational.credentialMessage(challenge, value), privateKey).toString('base64url');
  const auth = crypto.sign(null, operational.authenticationMessage(challenge, proof), privateKey).toString('base64url');
  return { challenge, proof, auth };
}

function request(body: unknown) {
  return new Request('https://' + hostname + '/api/diagnostics/build', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

async function reject(body: unknown, env = environment) {
  const response = await isolated(env)(request(body));
  assert.equal(response.status, 404);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(await response.text(), '');
}

test('authenticated results expose only identity and booleans, with independent comparisons', async () => {
  for (const [url, key] of [[true, true], [true, false], [false, true]]) {
    const env = { ...environment, NEXT_PUBLIC_SUPABASE_URL: environment.NEXT_PUBLIC_SUPABASE_URL + (url ? '' : '/') };
    const payload = signed({}, key ? secret : 'other');
    assert.equal(JSON.stringify(payload).includes(secret), false);
    const response = await isolated(env)(request(payload));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), {
      deployment, commit, previewIdentityExact: true, supabaseUrlExact: url, credentialExact: key,
    });
  }
});

test('untrusted keys, proof substitution, domain confusion and unsigned changes fail closed', async () => {
  const body = signed();
  assert.equal(crypto.verify(null, operational.authenticationMessage(body.challenge, body.proof),
    operational.registeredKey(), Buffer.from(body.auth, 'base64url')), false);
  await reject({ ...body, auth: body.proof });
  await reject({ ...body, proof: signed({}, 'other').proof });
  await reject({ ...body, auth: signed({ nonce: '2'.repeat(64) }).auth });
  await reject({ ...body, publicKey: der.toString('base64') });
  await reject({ ...body, challenge: { ...body.challenge, extra: true } });
});

test('reject malformed, duplicate, oversized, expired, future and overlong requests', async () => {
  const now = Date.now();
  for (const body of ['{', '{}', 'x'.repeat(2049), '{"auth":"x",' + JSON.stringify(signed()).slice(1),
    signed({ nonce: 'bad' }), signed({ issued: now - 2000, expires: now - 1 }),
    signed({ issued: now + 5000, expires: now + 6000 }), signed({ issued: now, expires: now + 60001 })]) {
    await reject(body);
  }
});

test('system identity is required even with the expected request hostname', async () => {
  for (const change of [
    { VERCEL_ENV: 'production' }, { VERCEL_ENV: 'development' }, { VERCEL: '' },
    { VERCEL_GIT_COMMIT_REF: 'main' }, { VERCEL_DEPLOYMENT_ID: 'dpl_someOtherId' },
    { VERCEL_GIT_COMMIT_SHA: 'b'.repeat(40) }, { VERCEL_URL: '' }, { VERCEL_URL: 'other.vercel.app' },
  ]) await reject(signed(), { ...environment, ...change });
});

test('GET retains its original build-only contract', async () => {
  const response = await GET();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), {
    vercel_env: process.env.VERCEL_ENV ?? null,
    vercel_git_sha: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
    vercel_branch: process.env.VERCEL_GIT_COMMIT_REF ?? null,
    node_env: process.env.NODE_ENV ?? null,
  });
});

test('isolated local client disables echo and sends one compatible request without credential material', async () => {
  const clientSource = readFileSync(new URL('../../../scripts/preview/m55_pair_p5_runtime_binding_proof.ts', import.meta.url), 'utf8');
  const clientCode = ts.transpileModule(clientSource, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const claims = Buffer.from(JSON.stringify({ role: 'service_role', ref: operational.previewRef })).toString('base64url');
  const input = 'synthetic.' + claims + '.fixture';
  const handler = isolated({ ...environment, SUPABASE_SERVICE_ROLE_KEY: input });
  let echo = true;
  let requests = 0;
  const output: string[] = [];
  const completed = new Promise<void>((resolve, rejectClient) => {
    runInNewContext(clientCode, {
      exports: {}, Buffer, AbortSignal,
      process: {
        argv: ['node', 'offline', '--human-approved-once', deployment, commit, hostname],
        stdin: { isTTY: true }, stderr: { isTTY: true, write: (value: string) => output.push(value) },
      },
      console: {
        log(value: string) { output.push(value); resolve(); },
        error() { rejectClient(new Error('Offline client failed')); },
      },
      require(name: string) {
        switch (name) {
          case 'node:crypto': return { ...crypto, createPrivateKey: () => privateKey };
          case 'node:fs': return {
            readFileSync: () => Buffer.alloc(1), openSync: () => 42, closeSync: () => {},
            readSync(_fd: number, buffer: Buffer) {
              assert.equal(echo, false);
              return buffer.write(input + '\n');
            },
          };
          case 'node:child_process': return {
            execFileSync(_path: string, args: string[]) {
              if (args[0] === '-g') return 'original';
              echo = args[0] === 'original';
              return '';
            },
          };
          case '../../lib/m55/previewRemoteApply/pairP5RuntimeBindingProof.ts':
            return { ...operational, registeredKey: () => publicKey };
          default: throw new Error('Unexpected client dependency');
        }
      },
      async fetch(url: string, options: RequestInit) {
        requests++;
        assert.equal(echo, true);
        assert.equal(url, 'https://' + hostname + '/api/diagnostics/build');
        assert.equal(options.redirect, 'error');
        assert.equal(JSON.stringify(options).includes(claims), false);
        return handler(new Request(url, options));
      },
    });
  });
  await completed;
  assert.equal(requests, 1);
  assert.equal(output.join('').includes(claims), false);
  assert.deepEqual(JSON.parse(output.at(-1)!), {
    deployment, commit, previewIdentityExact: true, supabaseUrlExact: true, credentialExact: true,
  });
});

/**
 * Synthetic Production runtime-binding tests. No real key, DB, network or runtime.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { GET, POST } from '../../../app/api/diagnostics/build/route.ts';
import {
  R8_PRODUCTION_RUNTIME_BINDING_PUBLIC_KEY_SPKI_DER_BASE64,
  R8_PRODUCTION_RUNTIME_BINDING_PUBLIC_KEY_SPKI_DER_SHA256,
  R8_PRODUCTION_RUNTIME_BINDING_TRUST_KEY_ID,
  authenticationMessage,
  credentialMessage,
  canonicalBindingResponse,
  canonicalProductionAlias,
  freshDeploymentMetadataExact,
  parseCanonicalBindingResponse,
  productionAuthDomain,
  productionBranch,
  productionCredentialDomain,
  productionProject,
  productionProjectId,
  productionTeam,
  previewAuthDomain,
  previewCredentialDomain,
  registeredKey,
  validTarget,
} from './r8ProductionRuntimeBindingProof.ts';

const fixtureHostname = 'm55-webv2-abcdef123-m55-official.vercel.app';
const COMMON_HOLD = 'HOLD: runtime binding proof unavailable';

function stderrText(result: { errors: string[] }) {
  return result.errors.join('\n');
}

function assertStageFailure(
  result: { errors: string[]; exitCode: number; credential?: string; logs?: string[]; stderrWrites?: string[] },
  stage: string | RegExp,
) {
  assert.equal(result.exitCode, 1);
  const err = stderrText(result);
  assert.equal(err.includes(COMMON_HOLD), true);
  if (typeof stage === 'string') assert.equal(err.includes(stage), true);
  else assert.match(err, stage);
  const blob = `${err}\n${(result.logs ?? []).join('\n')}\n${(result.stderrWrites ?? []).join('\n')}`;
  if (result.credential) assert.equal(blob.includes(result.credential), false);
}

function assertPreconditionFailure(result: { errors: string[]; exitCode: number }) {
  assert.equal(result.exitCode, 1);
  assert.deepEqual(result.errors, [COMMON_HOLD]);
}

function fixtureMetadata(overrides: Record<string, unknown> = {}) {
  return {
    team: productionTeam,
    project: productionProject,
    projectId: productionProjectId,
    target: 'production',
    deploymentId: 'dpl_fixtureProduction1',
    commitSha: 'a'.repeat(40),
    branch: 'main',
    deploymentHostname: fixtureHostname,
    canonicalProductionAlias,
    canonicalProductionAliasBound: true,
    ...overrides,
  };
}

function fixtureMetadataEnv(overrides: Record<string, string> = {}) {
  return {
    M55_R8_FRESH_VERCEL_TEAM: productionTeam,
    M55_R8_FRESH_VERCEL_PROJECT: productionProject,
    M55_R8_FRESH_VERCEL_PROJECT_ID: productionProjectId,
    M55_R8_FRESH_VERCEL_TARGET: 'production',
    M55_R8_FRESH_DEPLOYMENT_ID: 'dpl_fixtureProduction1',
    M55_R8_FRESH_COMMIT_SHA: 'a'.repeat(40),
    M55_R8_FRESH_BRANCH: 'main',
    M55_R8_FRESH_DEPLOYMENT_HOSTNAME: fixtureHostname,
    M55_R8_FRESH_CANONICAL_PRODUCTION_ALIAS: canonicalProductionAlias,
    M55_R8_FRESH_CANONICAL_ALIAS_BOUND: 'true',
    ...overrides,
  };
}

const require = createRequire(import.meta.url);

function transpile(file: string) {
  return ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
}

function isolate(file: string, env: Record<string, unknown> = {}, extraRequire: Record<string, unknown> = {}) {
  const loadedModule = { exports: {} as Record<string, unknown> };
  runInNewContext(transpile(file), {
    module: loadedModule,
    exports: loadedModule.exports,
    require: (id: string) => extraRequire[id] ?? require(id),
    process: { env, argv: ['node', 'test'], stderr: { write() {}, isTTY: true }, stdin: { isTTY: true, isRaw: false }, exitCode: 0 },
    Buffer, Response, Request, URL, Date, JSON, Number, Error, console, AbortSignal, fetch: extraRequire.fetch,
  });
  return loadedModule.exports as {
    runtimeBindingResponse: (request: Request) => Promise<Response>;
  };
}

test('Production binding uses synthetic key and never contacts DB or provider', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const dir = mkdtempSync(join(tmpdir(), 'm55-r8-bind-'));
  const isolated = join(dir, 'proof.ts');
  const der = publicKey.export({ type: 'spki', format: 'der' });
  const source = readFileSync(new URL('./r8ProductionRuntimeBindingProof.ts', import.meta.url), 'utf8')
    .replace(R8_PRODUCTION_RUNTIME_BINDING_PUBLIC_KEY_SPKI_DER_BASE64, der.toString('base64'))
    .replace(R8_PRODUCTION_RUNTIME_BINDING_PUBLIC_KEY_SPKI_DER_SHA256, createHash('sha256').update(der).digest('hex'));
  writeFileSync(isolated, source);
  try {
    const commit = 'a'.repeat(40);
    const deployment = 'dpl_fixtureProduction1';
    const hostname = fixtureHostname;
    const secret = 'sb_secret_fixture_not_a_real_credential';
    const jwt = 'aaa.bbb.ccc';
    const env = {
      VERCEL: '1',
      VERCEL_ENV: 'production',
      VERCEL_GIT_COMMIT_REF: 'main',
      VERCEL_DEPLOYMENT_ID: deployment,
      VERCEL_GIT_COMMIT_SHA: commit,
      VERCEL_URL: hostname,
      NEXT_PUBLIC_SUPABASE_URL: 'https://hsdxixvoijuujhpyxgdo.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: secret,
    };
    const api = isolate(isolated, env);

    const make = (
      patch: Record<string, unknown> = {},
      extra: Record<string, unknown> = {},
      options: { domainProof?: string; domainAuth?: string; credential?: string; key?: typeof privateKey } = {},
    ) => {
      const challenge = {
        deployment,
        commit,
        branch: 'main',
        hostname,
        nonce: 'b'.repeat(64),
        issued: Date.now() - 1000,
        expires: Date.now() + 30_000,
        ...patch,
      };
      const usedKey = options.key ?? privateKey;
      const credential = options.credential ?? secret;
      const proofDomain = options.domainProof ?? productionCredentialDomain;
      const authDomain = options.domainAuth ?? productionAuthDomain;
      const proof = sign(null, Buffer.from(JSON.stringify([proofDomain, challenge, credential])), usedKey).toString('base64url');
      const auth = sign(null, Buffer.from(JSON.stringify([authDomain, challenge, proof])), usedKey).toString('base64url');
      const wire = JSON.stringify({ challenge, proof, auth, ...extra });
      return new Request('https://' + hostname + '/api/diagnostics/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: wire,
      });
    };

    const denied = async (request: Request) => {
      const result = await api.runtimeBindingResponse(request);
      assert.equal(result.status, 404);
      assert.equal(result.headers.get('cache-control'), 'no-store');
    };

    const good = await api.runtimeBindingResponse(make());
    assert.equal(good.status, 200);
    const goodRaw = await good.text();
    const goodJson = JSON.parse(goodRaw) as Record<string, unknown>;
    assert.equal(goodRaw, canonicalBindingResponse({
      deployment,
      commit,
      nonce: 'b'.repeat(64),
      productionIdentityExact: true,
      supabaseUrlExact: true,
      credentialExact: true,
    }));
    assert.deepEqual(goodJson, {
      deployment,
      commit,
      nonce: 'b'.repeat(64),
      productionIdentityExact: true,
      supabaseUrlExact: true,
      credentialExact: true,
    });
    assert.equal(JSON.stringify(goodJson).includes(secret), false);
    assert.equal(parseCanonicalBindingResponse(goodRaw, {
      deployment,
      commit,
      nonce: 'b'.repeat(64),
    })?.credentialExact, true);

    env.SUPABASE_SERVICE_ROLE_KEY = jwt;
    const jwtOk = await isolate(isolated, env).runtimeBindingResponse(make({}, {}, { credential: jwt }));
    assert.equal(jwtOk.status, 200);
    assert.equal((await jwtOk.json() as { credentialExact: boolean }).credentialExact, true);
    env.SUPABASE_SERVICE_ROLE_KEY = secret;

    env.VERCEL_ENV = 'preview';
    await denied(make());
    env.VERCEL_ENV = 'development';
    await denied(make());
    env.VERCEL_ENV = 'production';
    env.VERCEL = '0';
    await denied(make());
    env.VERCEL = '1';
    env.VERCEL_GIT_COMMIT_REF = 'feat/m55-pair-p5-owned-state-identity-v1';
    await denied(make({ branch: 'feat/m55-pair-p5-owned-state-identity-v1' }));
    env.VERCEL_GIT_COMMIT_REF = 'main';

    await denied(make({}, {}, { domainProof: previewCredentialDomain, domainAuth: previewAuthDomain }));
    await denied(make({}, {}, { domainAuth: previewAuthDomain }));
    const previewCredential = await api.runtimeBindingResponse(make({}, {}, { domainProof: previewCredentialDomain }));
    assert.equal(previewCredential.status, 200);
    const previewCredentialJson = await previewCredential.json() as { credentialExact: boolean };
    assert.equal(previewCredentialJson.credentialExact, false);
    assert.equal(JSON.stringify(previewCredentialJson).includes(secret), false);

    const other = generateKeyPairSync('ed25519').privateKey;
    await denied(make({}, {}, { key: other }));
    await denied(make({ commit: 'c'.repeat(40) }));
    await denied(make({ deployment: 'dpl_fixtureProduction2' }));
    await denied(make({ hostname: 'preview.example.test' }));
    await denied(make({ hostname: 'm-55.jp' }));
    await denied(make({ hostname: 'example.com' }));
    await denied(make({ hostname: 'other-project-abcdef123-m55-official.vercel.app' }));
    await denied(make({ hostname: 'm55-webv2-abcdef123-other-team.vercel.app' }));
    await denied(make({ hostname: 'm55-webv2-abcdef123-m55-official.vercel.app.evil.com' }));
    await denied(make({ hostname: 'evil-m55-webv2-abcdef123-m55-official.vercel.app' }));
    await denied(make({ hostname: 'm55-webv2.vercel.app' }));
    await denied(make({ issued: Date.now() - 70_000, expires: Date.now() - 1000 }));
    await denied(make({ issued: Date.now() + 10_000, expires: Date.now() + 20_000 }));
    await denied(make({ issued: Date.now() - 1000, expires: Date.now() + 70_000 }));
    await denied(make({}, { note: 'unsigned-extension' }));
    const duplicate = new Request('https://' + hostname + '/api/diagnostics/build', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"challenge":{"deployment":"' + deployment + '","commit":"' + commit + '","branch":"main","hostname":"' + hostname + '","nonce":"' + 'b'.repeat(64) + '","issued":1,"expires":2},"challenge":{"deployment":"' + deployment + '","commit":"' + commit + '","branch":"main","hostname":"' + hostname + '","nonce":"' + 'b'.repeat(64) + '","issued":1,"expires":2},"proof":"x","auth":"y"}',
    });
    await denied(duplicate);
    await denied(new Request('https://' + hostname + '/api/diagnostics/build', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"broken"',
    }));
    await denied(new Request('https://' + hostname + '/api/diagnostics/build', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': '3000' },
      body: 'x'.repeat(3000),
    }));
    await denied(new Request('https://' + hostname + '/api/diagnostics/build', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'x'.repeat(3000),
    }));

    env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    const urlMismatch = await api.runtimeBindingResponse(make());
    assert.equal(urlMismatch.status, 200);
    const urlJson = await urlMismatch.json() as { supabaseUrlExact: boolean; credentialExact: boolean };
    assert.equal(urlJson.supabaseUrlExact, false);
    assert.equal(urlJson.credentialExact, true);
    env.NEXT_PUBLIC_SUPABASE_URL = 'https://hsdxixvoijuujhpyxgdo.supabase.co';

    env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_other_fixture';
    const credMismatch = await api.runtimeBindingResponse(make());
    assert.equal(credMismatch.status, 200);
    const credJson = await credMismatch.json() as { supabaseUrlExact: boolean; credentialExact: boolean };
    assert.equal(credJson.credentialExact, false);
    assert.equal(credJson.supabaseUrlExact, true);
    env.SUPABASE_SERVICE_ROLE_KEY = secret;

    const unsigned = await POST(new Request('https://' + hostname + '/api/diagnostics/build', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    }));
    assert.equal(unsigned.status, 404);
    assert.equal(unsigned.headers.get('cache-control'), 'no-store');

    const get = await GET();
    assert.equal(get.headers.get('cache-control'), 'no-store');
    assert.deepEqual(Object.keys(await get.json()), ['vercel_env', 'vercel_git_sha', 'vercel_branch', 'node_env']);

    const mismatchSource = source.replace(createHash('sha256').update(der).digest('hex'), '0'.repeat(64));
    writeFileSync(isolated, mismatchSource);
    const mismatchApi = isolate(isolated, env);
    const mismatchResult = await mismatchApi.runtimeBindingResponse(make());
    assert.equal(mismatchResult.status, 404);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('registered Production binding public key fingerprint matches accepted identity', () => {
  const der = Buffer.from(R8_PRODUCTION_RUNTIME_BINDING_PUBLIC_KEY_SPKI_DER_BASE64, 'base64');
  assert.equal(createHash('sha256').update(der).digest('hex'), R8_PRODUCTION_RUNTIME_BINDING_PUBLIC_KEY_SPKI_DER_SHA256);
  assert.equal(R8_PRODUCTION_RUNTIME_BINDING_TRUST_KEY_ID, 'm55-pair-p5-human-ed25519-v1');
  assert.equal(registeredKey().asymmetricKeyType, 'ed25519');
  assert.equal(createPublicKey({ key: der, type: 'spki', format: 'der' }).asymmetricKeyType, 'ed25519');
});

test('sources do not access DB, provider, secrets output, or Preview modules', () => {
  for (const file of [
    'lib/m55/diagnostics/r8ProductionRuntimeBindingProof.ts',
    'app/api/diagnostics/build/route.ts',
    'scripts/production/m55_r8_runtime_binding_proof.ts',
  ]) {
    const source = readFileSync(file, 'utf8');
    assert.equal(source.includes('previewRemoteApply'), false);
    assert.equal(source.includes('createClient'), false);
    assert.equal(source.includes('@supabase'), false);
    assert.equal(source.includes("from 'pg'"), false);
    assert.equal(source.includes('console.log') && file !== 'scripts/production/m55_r8_runtime_binding_proof.ts', false);
  }
  const client = readFileSync('scripts/production/m55_r8_runtime_binding_proof.ts', 'utf8');
  assert.match(client, /stty\('-echo', '-echonl', 'icanon'\)/);
  assert.match(client, /redirect: 'error'/);
  assert.match(client, /https:\/\/' \+ hostname \+ '\/api\/diagnostics\/build'/);
  assert.doesNotMatch(client, /console\.log\(credential/);
  assert.doesNotMatch(client, /argv.*credential|credential.*argv/);
});

test('Human script parses under approved Node strip-only direct execution (invalid argv)', () => {
  const client = readFileSync('scripts/production/m55_r8_runtime_binding_proof.ts', 'utf8');
  assert.doesNotMatch(client, /constructor\s*\(\s*readonly\s+/);
  const trustedNode =
    process.env.M55_R8_TRUSTED_NODE_BIN ??
    '/Users/lexsia/.m55/r8-isolated-trusted-node/v24.24.0/root/node-v24.24.0-darwin-arm64/bin/node';
  const run = spawnSync(trustedNode, ['scripts/production/m55_r8_runtime_binding_proof.ts'], {
    cwd: process.cwd(),
    encoding: 'utf8',
  });
  assert.equal(run.stderr.includes('ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX'), false);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /HOLD: runtime binding proof unavailable/);
});

async function runClient(options: {
  tty?: boolean;
  credential?: string;
  shortCredentialRead?: boolean;
  signThrows?: boolean;
  fetchMode?: 'ok' | 'redirect' | 'status' | 'cache' | 'shape' | 'url-mismatch' | 'credential-mismatch';
  hostname?: string;
  env?: Record<string, string>;
  deployment?: string;
  commit?: string;
  responseBody?: string | ((nonce: string) => string);
}) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const credential = options.credential ?? 'sb_secret_fixture_not_a_real_credential';
  const hostname = options.hostname ?? fixtureHostname;
  const fetches: Array<{ url: string; init: { redirect?: string } }> = [];
  const logs: string[] = [];
  const errors: string[] = [];
  const sttyCalls: string[][] = [];
  const stderrWrites: string[] = [];
  const keyReads: string[] = [];
  let credentialReads = 0;
  let finished = false;
  const proc = {
    env: options.env ?? fixtureMetadataEnv({
      M55_R8_FRESH_DEPLOYMENT_HOSTNAME: hostname,
    }),
    argv: ['node', 'script', '--human-approved-once', options.deployment ?? 'dpl_fixtureProduction1', options.commit ?? 'a'.repeat(40), hostname],
    stdin: { isTTY: options.tty !== false, isRaw: false },
    stderr: {
      isTTY: options.tty !== false,
      write(value: string) { stderrWrites.push(String(value)); },
    },
    exitCode: 0,
  };
  const loadedModule = { exports: {} };
  runInNewContext(transpile('scripts/production/m55_r8_runtime_binding_proof.ts'), {
    module: loadedModule,
    exports: loadedModule.exports,
    require: (id: string) => {
      if (id === 'node:fs') {
        return {
          openSync: () => {
            credentialReads += 1;
            return 7;
          },
          closeSync: () => undefined,
          readFileSync: (path: string) => {
            keyReads.push(path);
            assert.equal(path, '/Volumes/M55_PAIR_P5_SIGNING_KEY/M55_PAIR_P5_ED25519_PRIVATE.pem');
            return Buffer.from(String(pem));
          },
          readSync: (_fd: number, input: Buffer) => {
            credentialReads += 1;
            if (options.shortCredentialRead) {
              input[0] = 10;
              return 1;
            }
            const bytes = Buffer.from(credential + '\n');
            bytes.copy(input);
            return bytes.length;
          },
        };
      }
      if (id === 'node:crypto') {
        const crypto = require('node:crypto');
        if (options.signThrows) {
          return {
            ...crypto,
            sign: () => {
              throw new Error('sign');
            },
          };
        }
        return crypto;
      }
      if (id === 'node:child_process') {
        return {
          execFileSync: (_file: string, args: string[]) => {
            sttyCalls.push(args);
            return args[0] === '-g' ? 'orig' : '';
          },
        };
      }
      if (id.includes('r8ProductionRuntimeBindingProof')) {
        return {
          authenticationMessage,
          credentialMessage,
          productionBranch,
          validTarget,
          registeredKey: () => publicKey,
          freshDeploymentMetadataExact,
          parseCanonicalBindingResponse,
          canonicalBindingResponse,
          freshDeploymentMetadataFromEnv: (env: Record<string, string | undefined>) => ({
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
          }),
        };
      }
      return require(id);
    },
    process: proc,
    Buffer, Response, Request, URL, Date, JSON, Number, Error, AbortSignal,
    console: {
      log(value: unknown) { logs.push(String(value)); finished = true; },
      error(value: unknown) { errors.push(String(value)); finished = true; },
    },
    fetch: async (url: string, init: { redirect?: string; body?: string }) => {
      fetches.push({ url, init });
      if (options.fetchMode === 'redirect') throw new TypeError('redirect');
      const requestBody = JSON.parse(String(init.body ?? '{}')) as { challenge?: { nonce?: string } };
      const nonce = requestBody.challenge?.nonce ?? '';
      const okBody = canonicalBindingResponse({
        deployment: 'dpl_fixtureProduction1',
        commit: 'a'.repeat(40),
        nonce,
        productionIdentityExact: true,
        supabaseUrlExact: options.fetchMode !== 'url-mismatch',
        credentialExact: options.fetchMode !== 'credential-mismatch',
      });
      const body = typeof options.responseBody === 'function'
        ? options.responseBody(nonce)
        : options.responseBody ?? (options.fetchMode === 'shape' ? '{"unexpected":true}' : okBody);
      if (options.fetchMode === 'status') {
        return { status: 503, headers: { get: () => 'no-store' }, text: async () => body, json: async () => ({}) };
      }
      if (options.fetchMode === 'cache') {
        return { status: 200, headers: { get: () => 'public' }, text: async () => body, json: async () => ({}) };
      }
      return {
        status: 200,
        headers: { get: (name: string) => name === 'cache-control' ? 'no-store' : null },
        text: async () => body,
        json: async () => JSON.parse(body),
      };
    },
  });
  const started = Date.now();
  while (!finished && Date.now() - started < 2000) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return { fetches, logs, errors, sttyCalls, stderrWrites, exitCode: proc.exitCode, credential, keyReads, credentialReads };
}

test('Human script uses hidden input, destination limits, and rejects redirect or abnormal responses', async () => {
  const ok = await runClient({ fetchMode: 'ok' });
  assert.equal(ok.fetches.length, 1);
  assert.equal(ok.fetches[0]?.url, 'https://' + fixtureHostname + '/api/diagnostics/build');
  assert.equal(ok.fetches[0]?.init.redirect, 'error');
  assert.equal(ok.sttyCalls.some((args) => args.includes('-echo')), true);
  assert.equal(ok.logs.join('\n').includes(ok.credential), false);
  assert.equal(ok.stderrWrites.join('\n').includes(ok.credential), false);
  assert.match(ok.logs[0] ?? '', /productionIdentityExact/);

  const hiddenAbsent = await runClient({ tty: false });
  assert.equal(hiddenAbsent.fetches.length, 0);
  assertStageFailure(hiddenAbsent, 'HOLD_CREDENTIAL_INPUT');

  const shortRead = await runClient({ shortCredentialRead: true });
  assert.equal(shortRead.fetches.length, 0);
  assertStageFailure(shortRead, 'HOLD_CREDENTIAL_INPUT');

  const badFormat = await runClient({ credential: 'not-a-valid-credential-shape' });
  assert.equal(badFormat.fetches.length, 0);
  assertStageFailure(badFormat, 'HOLD_CREDENTIAL_FORMAT');

  const signFail = await runClient({ signThrows: true });
  assert.equal(signFail.fetches.length, 0);
  assertStageFailure(signFail, 'HOLD_PROOF_SIGNING');

  const redirected = await runClient({ fetchMode: 'redirect' });
  assert.equal(redirected.fetches.length, 1);
  assertStageFailure(redirected, 'HOLD_FETCH_FAILED');

  const abnormal = await runClient({ fetchMode: 'status' });
  assertStageFailure(abnormal, 'HOLD_HTTP_STATUS=503');

  const cache = await runClient({ fetchMode: 'cache' });
  assertStageFailure(cache, 'HOLD_HTTP_CACHE');

  const shape = await runClient({ fetchMode: 'shape' });
  assertStageFailure(shape, 'HOLD_RESPONSE_PARSE');

  const badHost = await runClient({ hostname: 'm-55.jp/evil' });
  assert.equal(badHost.fetches.length, 0);
  assertPreconditionFailure(badHost);
});

test('Human script accepts only M55 deployment hostnames and binds Fresh metadata exactly', async () => {
  assert.equal(validTarget({
    deployment: 'dpl_fixtureProduction1',
    commit: 'a'.repeat(40),
    branch: 'main',
    hostname: fixtureHostname,
  }), true);
  assert.equal(freshDeploymentMetadataExact({
    deployment: 'dpl_fixtureProduction1',
    commit: 'a'.repeat(40),
    branch: 'main',
    hostname: fixtureHostname,
  }, fixtureMetadata()), true);

  const accepted = await runClient({ fetchMode: 'ok' });
  assert.equal(accepted.fetches.length, 1);
  assert.equal(accepted.keyReads.length, 1);

  const rejectedHosts = [
    'example.com',
    'm-55.jp',
    'attacker.example.test',
    'other-project-abcdef123-m55-official.vercel.app',
    'm55-webv2-abcdef123-otherteam.vercel.app',
    'm55-webv2.vercel.app',
    'm55-webv2-git-main-m55-official.vercel.app',
    'm55-webv2-abcdef123-m55-official.vercel.app.evil.com',
    'evil-m55-webv2-abcdef123-m55-official.vercel.app',
    'm55-webv2-abcdef123-m55-official.vercel.app.',
    'prefix.vercel.app',
  ];
  for (const hostname of rejectedHosts) {
    assert.equal(validTarget({
      deployment: 'dpl_fixtureProduction1',
      commit: 'a'.repeat(40),
      branch: 'main',
      hostname,
    }), false);
    const rejected = await runClient({ hostname, fetchMode: 'ok' });
    assert.equal(rejected.fetches.length, 0);
    assert.equal(rejected.keyReads.length, 0);
    assert.equal(rejected.credentialReads, 0);
    assert.equal(rejected.exitCode, 1);
  }

  const missingMetadata = await runClient({ env: {}, fetchMode: 'ok' });
  assert.equal(missingMetadata.fetches.length, 0);
  assert.equal(missingMetadata.keyReads.length, 0);
  assert.equal(missingMetadata.credentialReads, 0);

  const hostnameMismatch = await runClient({
    fetchMode: 'ok',
    env: fixtureMetadataEnv({ M55_R8_FRESH_DEPLOYMENT_HOSTNAME: 'm55-webv2-zzzzzzzzz-m55-official.vercel.app' }),
  });
  assert.equal(hostnameMismatch.fetches.length, 0);
  assert.equal(hostnameMismatch.keyReads.length, 0);

  const deploymentMismatch = await runClient({
    fetchMode: 'ok',
    env: fixtureMetadataEnv({ M55_R8_FRESH_DEPLOYMENT_ID: 'dpl_fixtureProduction2' }),
  });
  assert.equal(deploymentMismatch.fetches.length, 0);
  assert.equal(deploymentMismatch.keyReads.length, 0);
  assert.equal(deploymentMismatch.credentialReads, 0);

  const commitMismatch = await runClient({
    fetchMode: 'ok',
    env: fixtureMetadataEnv({ M55_R8_FRESH_COMMIT_SHA: 'c'.repeat(40) }),
  });
  assert.equal(commitMismatch.fetches.length, 0);
  assert.equal(commitMismatch.keyReads.length, 0);
  assert.equal(commitMismatch.credentialReads, 0);

  const previewTarget = await runClient({
    fetchMode: 'ok',
    env: fixtureMetadataEnv({ M55_R8_FRESH_VERCEL_TARGET: 'preview' }),
  });
  assert.equal(previewTarget.fetches.length, 0);
  assert.equal(previewTarget.keyReads.length, 0);
});

test('Human script binds the current challenge nonce and rejects non-canonical responses', async () => {
  const ok = await runClient({ fetchMode: 'ok' });
  assert.equal(ok.exitCode, 0);
  assert.equal(ok.logs.join('\n').includes(ok.credential), false);

  const stale = await runClient({
    fetchMode: 'ok',
    responseBody: () => canonicalBindingResponse({
      deployment: 'dpl_fixtureProduction1',
      commit: 'a'.repeat(40),
      nonce: 'c'.repeat(64),
      productionIdentityExact: true,
      supabaseUrlExact: true,
      credentialExact: true,
    }),
  });
  assertStageFailure(stale, 'HOLD_RESPONSE_PARSE');

  const missingNonce = await runClient({
    fetchMode: 'ok',
    responseBody: JSON.stringify({
      deployment: 'dpl_fixtureProduction1',
      commit: 'a'.repeat(40),
      productionIdentityExact: true,
      supabaseUrlExact: true,
      credentialExact: true,
    }),
  });
  assert.equal(missingNonce.exitCode, 1);

  const mismatchedNonce = await runClient({
    fetchMode: 'ok',
    responseBody: (nonce) => canonicalBindingResponse({
      deployment: 'dpl_fixtureProduction1',
      commit: 'a'.repeat(40),
      nonce: nonce === 'd'.repeat(64) ? 'e'.repeat(64) : 'd'.repeat(64),
      productionIdentityExact: true,
      supabaseUrlExact: true,
      credentialExact: true,
    }),
  });
  assert.equal(mismatchedNonce.exitCode, 1);

  const badNonceType = await runClient({
    fetchMode: 'ok',
    responseBody: (nonce) => '{"deployment":"dpl_fixtureProduction1","commit":"' + 'a'.repeat(40) + '","nonce":' + JSON.stringify(Number(nonce) || 1) + ',"productionIdentityExact":true,"supabaseUrlExact":true,"credentialExact":true}',
  });
  assert.equal(badNonceType.exitCode, 1);

  const duplicate = await runClient({
    fetchMode: 'ok',
    responseBody: (nonce) => '{"deployment":"dpl_fixtureProduction1","commit":"' + 'a'.repeat(40) + '","nonce":"' + nonce + '","nonce":"' + nonce + '","productionIdentityExact":true,"supabaseUrlExact":true,"credentialExact":true}',
  });
  assert.equal(duplicate.exitCode, 1);

  const extra = await runClient({
    fetchMode: 'ok',
    responseBody: (nonce) => canonicalBindingResponse({
      deployment: 'dpl_fixtureProduction1',
      commit: 'a'.repeat(40),
      nonce,
      productionIdentityExact: true,
      supabaseUrlExact: true,
      credentialExact: true,
    }).replace(/}$/, ',"extra":true}'),
  });
  assert.equal(extra.exitCode, 1);

  const missingField = await runClient({
    fetchMode: 'ok',
    responseBody: (nonce) => JSON.stringify({
      deployment: 'dpl_fixtureProduction1',
      commit: 'a'.repeat(40),
      nonce,
      productionIdentityExact: true,
      supabaseUrlExact: true,
    }),
  });
  assert.equal(missingField.exitCode, 1);

  const badBoolean = await runClient({
    fetchMode: 'ok',
    responseBody: (nonce) => '{"deployment":"dpl_fixtureProduction1","commit":"' + 'a'.repeat(40) + '","nonce":"' + nonce + '","productionIdentityExact":true,"supabaseUrlExact":"true","credentialExact":true}',
  });
  assert.equal(badBoolean.exitCode, 1);

  const malformed = await runClient({
    fetchMode: 'ok',
    responseBody: '{broken',
  });
  assert.equal(malformed.exitCode, 1);
  assert.equal(malformed.errors.join('\n').includes(malformed.credential), false);

  const urlMismatch = await runClient({ fetchMode: 'url-mismatch' });
  assert.equal(urlMismatch.exitCode, 1);
  assert.match(urlMismatch.logs[0] ?? '', /"supabaseUrlExact":false/);

  const credMismatch = await runClient({ fetchMode: 'credential-mismatch' });
  assert.equal(credMismatch.exitCode, 1);
  assert.match(credMismatch.logs[0] ?? '', /"credentialExact":false/);
  assert.equal(credMismatch.logs.join('\n').includes(credMismatch.credential), false);
});

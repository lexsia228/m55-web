import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as childProcess from 'node:child_process';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as operational from './m55_pair_production_authority_signature.ts';

const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
const der = publicKey.export({ format: 'der', type: 'spki' });
const domain = 'm55-pair-p5-production-migration-authority:v1';
const now = Date.now();
const authority = {
  approved_required_apply_versions: ['20261009000000'],
  execution_nonce_hash: 'a'.repeat(64),
  issued_at: new Date(now - 1000).toISOString(),
  expires_at: new Date(now + 60_000).toISOString(),
};

function envelope(payload = authority, messageDomain = domain) {
  const message = Buffer.from(JSON.stringify({ domain: messageDomain, authority: payload }));
  return { domain, authority: payload, signature_base64: crypto.sign(null, message, privateKey).toString('base64') };
}

test('Pair Production signature binds domain and complete authority to the registered key and expiry', () => {
  // Isolate the module for a positive disposable-key test. Operational APIs have no key override.
  const source = fs.readFileSync(new URL('./m55_pair_production_authority_signature.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const isolated = {} as typeof operational;
  const builtins = { 'node:crypto': crypto, 'node:fs': fs, 'node:path': path, 'node:child_process': childProcess };
  runInNewContext(code, {
    exports: isolated, Buffer,
    require(name: keyof typeof builtins) {
      if (Object.hasOwn(builtins, name)) return builtins[name];
      assert.equal(name, '../../lib/m55/previewRemoteApply/pairP5HumanPreviewUiAttestation.ts');
      return {
        PAIR_P5_OPERATIONAL_HUMAN_TRUST_KEY_ID: 'fixture',
        PAIR_P5_OPERATIONAL_HUMAN_PUBLIC_KEY_SPKI_DER_SHA256: crypto.createHash('sha256').update(der).digest('hex'),
        PAIR_P5_OPERATIONAL_HUMAN_ATTESTATION_TRUST_ANCHORS: [
          { status: 'ACTIVE', trustKeyId: 'fixture', publicKeySpkiDerBase64: der.toString('base64') },
        ],
      };
    },
  });

  const valid = envelope();
  const verified = isolated.verifyPairProductionAuthoritySignature(valid, now);
  assert.ok('authority' in verified);
  assert.equal(isolated.pairProductionVerifiedAuthorityExpiry(verified.authority), now + 60_000);
  assert.equal(isolated.pairProductionVerifiedAuthorityExpiry({ ...verified.authority }), undefined);
  function reject(value: unknown, code: string, at = now) {
    const result = isolated.verifyPairProductionAuthoritySignature(value, at);
    assert.ok('error' in result);
    assert.equal(result.error, code);
  }
  reject(authority, 'HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_MISSING');
  reject({ ...valid, authority: { ...authority, approved_required_apply_versions: ['20261010000000'] } },
    'HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_INVALID');
  reject({ ...valid, domain: 'm55-pair-p5-preview-deletion:approval:v1' },
    'HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_DOMAIN');
  reject(envelope(authority, 'm55-pair-p5-preview-deletion:approval:v1'),
    'HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_INVALID');
  reject(valid, 'HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_TIME', now + 60_000);
  reject(envelope({ ...authority, expires_at: authority.expires_at.slice(0, -1) }),
    'HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_TIME');
  reject(envelope({ ...authority, issued_at: new Date(now + 1).toISOString() }),
    'HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_TIME');
  const future = isolated.verifyPairProductionAuthoritySignature(
    envelope({ ...authority, issued_at: new Date(now + 20_000).toISOString() }),
    now + 20_000,
  );
  assert.ok('authority' in future);
  assert.equal(isolated.pairProductionVerifiedAuthorityExpiry(future.authority), undefined);
  const untrusted = operational.verifyPairProductionAuthoritySignature(valid, now);
  assert.deepEqual(untrusted, { error: 'HOLD_PAIR_PRODUCTION_AUTHORITY_SIGNATURE_INVALID' });

  assert.throws(() => { verified.authority.approved_required_apply_versions = ['20261010000000']; });
  assert.equal(Object.isFrozen(verified.authority.approved_required_apply_versions), true);
  const forgedObject = { ...authority, approved_required_apply_versions: ['20261010000000'], toJSON: () => authority };
  const fromSnapshot = isolated.verifyPairProductionAuthoritySignature({ ...valid, authority: forgedObject }, now);
  assert.ok('authority' in fromSnapshot);
  assert.equal(fromSnapshot.authority.approved_required_apply_versions[0], '20261009000000');
  assert.equal(isolated.pairProductionVerifiedAuthorityExpiry(forgedObject as never), undefined);
});

test('Pair Production execution nonce is claimed once across linked worktrees', () => {
  const local = fs.mkdtempSync(path.join(tmpdir(), 'm55-pair-production-nonce-'));
  const repo = path.join(local, 'repo');
  const linked = path.join(local, 'linked');
  const git = (cwd: string, args: string[]) => childProcess.execFileSync('git', args, {
    cwd, stdio: 'ignore', env: { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' },
  });
  try {
    fs.mkdirSync(repo);
    git(repo, ['init', '--quiet']);
    git(repo, ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--allow-empty', '-qm', 'fixture']);
    git(repo, ['worktree', 'add', '--detach', linked]);
    const nonce = operational.pairProductionAuthorityNonceFile(repo, authority.execution_nonce_hash);
    assert.equal(operational.pairProductionAuthorityNonceFile(linked, authority.execution_nonce_hash), nonce);
    assert.equal(operational.pairProductionAuthorityNonceSpent(nonce), false);
    operational.claimPairProductionAuthorityNonce(nonce);
    assert.equal(operational.pairProductionAuthorityNonceSpent(nonce), true);
    assert.throws(() => operational.claimPairProductionAuthorityNonce(nonce), { code: 'EEXIST' });
  } finally {
    fs.rmSync(local, { recursive: true, force: true });
  }
});

test('Pair Production apply rejects unsigned authority before clipboard or database acquisition', async () => {
  const { runPairProductionHumanExecutorCli } = await import('./m55_pair_production_human_executor.ts');
  const local = fs.mkdtempSync(path.join(tmpdir(), 'm55-pair-production-unsigned-'));
  const draft = path.join(local, 'unsigned.json');
  const traffic = path.join(local, 'traffic.json');
  const feature = 'a'.repeat(40);
  const main = 'b'.repeat(40);
  const session = 'synthetic-session-id';
  const touched = () => assert.fail('unsigned authority reached credential acquisition or transport');
  try {
    fs.writeFileSync(draft, JSON.stringify(authority), { mode: 0o600 });
    assert.equal(await runPairProductionHumanExecutorCli([
      'assemble-traffic-evidence', '--executor-session-id', session, '--traffic-exact-version',
      '20261009000000', '--no-provider-endpoint-disable-attested', '--output', traffic,
    ]), 0);
    assert.equal(await runPairProductionHumanExecutorCli([
      'apply-one', '--human-production-migration-apply-authorized', '--password-source', 'macos-clipboard',
      '--approved-feature-head', feature, '--observed-production-deployment-commit', main,
      '--executor-session-id', session, '--approved-preflight-identity', 'c'.repeat(32),
      '--approved-required-apply-versions', '20261009000000',
      '--authority-json', draft, '--traffic-evidence-json', traffic, '--no-provider-endpoint-disable-attested',
    ], {
      gitHead: () => feature,
      verifyProductionAppIdentity: () => ({ ok: true, main_commit: main }),
      readPasswordFromClipboard: touched, acquireCredentials: touched, createClient: touched,
    }), 1);
  } finally {
    fs.rmSync(local, { recursive: true, force: true });
  }
});

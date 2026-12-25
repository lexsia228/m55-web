import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as chain from './m55_preview_deletion_evidence_chain.ts';
import { parseSecureStdinConnectionConfig } from '../../lib/m55/previewRemoteApply/remoteExecutionCredentialAcquirer.ts';
const { canonicalJson, canonicalSha256 } = chain;
import { pairP5SingleUseApprovalHolds, type PairP5SignedApproval } from './m55_preview_post_remediation_deletion_authority.ts';

const url = new URL('./m55_pair_p5_deletion_human_executor.ts', import.meta.url);
const source = readFileSync(url, 'utf8').replaceAll('import.meta.url', JSON.stringify(url.href));
const compiled = ts.transpileModule(source + '\nexport { run, preparePrecheck, prepareClosure, formatSqlResult, readHidden };', {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const anchor = crypto.generateKeyPairSync('ed25519');
const otherKey = crypto.generateKeyPairSync('ed25519');
const head = 'a'.repeat(40);
const bindingDigest = '2d4ecb1a8a2f6b74c7433dbd7f3e0e0826347f9a5c5586bab4d91e3e86735ce3';
const subject = 'user_synthetic';
const prefix = 'M55_PAIR_P5_PREVIEW_DELETE_01';
const base = { subjectId: subject, verifiedDevelopmentSubjectId: subject };
const migrationBytes = 'offline migration';
const migrationHash = crypto.createHash('sha256').update(migrationBytes).digest('hex');
const evidence = { legacyPrecheck: { migration_sha256: migrationHash },
  precheck: { feature_head: head, deployment_id: 'dpl_fixturexx', catalog_sha256: 'c'.repeat(64) } };

function verify(purpose: string, payload: unknown, signature: string) {
  return crypto.verify(null, Buffer.from(canonicalJson({ domain: 'm55-pair-p5-preview-deletion:' + purpose + ':v1', payload })),
    anchor.publicKey, Buffer.from(signature, 'base64'));
}

// Only this in-memory copy has mock filesystem, Git, signing key and execution collaborators.
function harness({ wrongKey = false, noAck = false, dirty = false } = {}) {
  const binding = { feature_head: head, deployment_id: 'dpl_fixturexx', catalog_sha256: 'c'.repeat(64) };
  const files = new Map<string, string>([['M55_PAIR_P5_PREVIEW_BINDING_693c21eb.json',
    JSON.stringify({ approved: binding, observed: binding, binding_sha256: bindingDigest })]]);
  let seedCalls = 0;
  let seedConsumed = false;
  const privateStat = { isDirectory: () => true, isFile: () => true, mode: 0o700, uid: 42 };
  const exports: {
    run?: (command: string, input: unknown) => Promise<string>;
    preparePrecheck?: (binding: unknown, subject: string, row: unknown) => { legacyPrecheck: chain.PrecheckEvidence; precheck: chain.PairP5BoundDeletionObservation };
    formatSqlResult?: (sql: string) => string;
    prepareClosure?: (binding: unknown, subject: string, evidence: unknown, digest: string,
      row: unknown, delivery: unknown) => { postcheck: chain.PairP5BoundDeletionObservation; outcome: unknown };
  } = {};
  runInNewContext(compiled, {
    exports, Buffer, URL, process: { getuid: () => 42, argv: [] },
    require(name: string) {
      switch (name) {
        case 'node:crypto': return crypto;
        case 'node:os': return { homedir: () => '/private/mock' };
        case 'node:path': return { join: (...parts: string[]) => parts.join('/') };
        case 'node:url': return { pathToFileURL };
        case 'node:child_process': return { execFileSync: (_file: string, args: string[]) => {
          if (dirty && args[0] === 'diff') throw Error('dirty');
          return Buffer.from(head);
        } };
        case 'node:fs': return {
          constants: { O_RDONLY: 0, O_NOFOLLOW: 256 },
          lstatSync: () => privateStat,
          readFileSync: (path: string | URL) => {
            if (path instanceof URL) return migrationBytes;
            if (path.endsWith('.pem')) return Buffer.from((wrongKey ? otherKey : anchor).privateKey.export({ type: 'pkcs8', format: 'pem' }));
            return files.get(path);
          },
          fstatSync: () => ({ ...privateStat, mode: 0o600, size: 10 }),
          openSync: (path: string, mode: string | number, permissions: number) => {
            const file = basename(path);
            if (mode === 'wx') {
              assert.equal(permissions, 0o600);
              if (files.has(file)) throw Error('already used');
              files.set(file, '');
            }
            return file;
          },
          closeSync() {}, fsyncSync() {},
          writeFileSync: (file: string, text: string) => files.set(file, text),
        };
        case '../../lib/m55/previewRemoteApply/pairP5RuntimeBindingProof.ts':
          return { registeredKey: () => anchor.publicKey };
        case '../../lib/m55/previewRemoteApply/remoteExecutionCredentialAcquirer.ts':
          return { parseSecureStdinConnectionConfig: () => ({ ok: true }) };
        case './m55_preview_post_remediation_deletion_authority.ts':
          return {
            pairP5PreviewBindingHolds: () => [],
            pairP5SingleUseApprovalHolds(a: PairP5SignedApproval, purpose: string, digest: string,
              subjectSha: string, precheck: string | null, now: Date) {
              return a.approval_sha256 === canonicalSha256(a.approval) && verify('approval', a.approval, a.signature) &&
                a.approval.purpose === purpose && a.approval.binding_sha256 === digest &&
                a.approval.subject_sha256 === subjectSha && a.approval.precheck_sha256 === precheck &&
                now.getTime() < Date.parse(a.approval.expires_at) ? [] : ['HOLD'];
            },
            pairP5DeletionConsumptionHolds: () => [],
          };
        case './m55_preview_deletion_evidence_chain.ts':
          return {
            ...chain,
            canonicalJson,
            canonicalSha256: (value: object) => 'feature_head' in value ? bindingDigest : canonicalSha256(value),
            deriveUserRefHash() {},
            PAIR_P5_DELETION_SUBJECT: prefix,
            validatePairP5DeletionObservation: (row: object) => ({ ready: true, sha256: canonicalSha256(row) }),
            generatePairP5DeletionSqlPackage: () => 'WITH legacy_observation AS (SELECT 1);\nROLLBACK;',
          };
        case './m55_preview_post_remediation_deletion_smoke.ts': return {
          seedAuthorizedPairP5Fixture: async () => {
            if (seedConsumed) return { ok: false, failed_flags: ['HOLD_PAIR_P5_FIXTURE_ONE_SHOT_UNAVAILABLE'] };
            seedConsumed = true;
            seedCalls++;
            return noAck ? { ok: false, failed_flags: ['HOLD_PAIR_P5_FIXTURE_COMMIT_UNCONFIRMED', 'HOLD_PAIR_P5_FIXTURE_ROLLBACK_UNCONFIRMED'] } : { ok: true };
          },
          classifyPairP5DeletionEvidence: () => assert.fail('Unexpected mock classification'),
        };
        default: throw Error('Unexpected dependency');
      }
    },
  });
  assert.ok(exports.run);
  return { ...exports, run: exports.run, binding: { observed: binding }, files, seedCalls: () => seedCalls };
}
const future = () => new Date(Date.now() + 30_000).toISOString();

test('default and forbidden commands never read operational input', () => {
  const args = ['--import', 'tsx', fileURLToPath(url)];
  assert.equal(execFileSync(process.execPath, args, { encoding: 'utf8' }).trim(), 'DRY_RUN_NO_OPERATION');
  let failure: unknown;
  try { execFileSync(process.execPath, [...args, 'delete', '--human-authorized'], { stdio: 'pipe' }); }
  catch (error) { failure = error; }
  assert.ok(failure);
  assert.match(String(failure), /HOLD_PAIR_P5_HUMAN_LOCAL/);
});

test('approval signing, validated precheck binding and exclusive consumption', async () => {
  const { run, files } = harness();
  await run('issue-seed', { ...base, expiresAt: future() });
  const approval = JSON.parse(files.get(prefix + '.seed-approval.json')!);
  assert.equal(verify('approval', approval.approval, approval.signature), true);
  assert.deepEqual(pairP5SingleUseApprovalHolds(approval, 'FIXTURE_SEED', bindingDigest,
    chain.sha256Hex(subject), null, new Date()), ['HOLD_PAIR_P5_HUMAN_APPROVAL_UNVERIFIED']);
  assert.equal(verify('consumption', approval.approval, approval.signature), false);
  assert.equal(JSON.stringify(approval).includes(subject), false);
  await run('seed', { ...base, connectionConfig: Buffer.from('synthetic') });
  await run('precheck-sql', base);
  files.set(prefix + '.precheck.json', JSON.stringify(evidence));
  await run('issue-delete', { ...base, expiresAt: future() });
  files.set(prefix + '.precheck.json', JSON.stringify({ ...evidence,
    precheck: { ...evidence.precheck, changed: true } }));
  await assert.rejects(run('consume-delete', base));
  files.set(prefix + '.precheck.json', JSON.stringify(evidence));
  await run('consume-delete', base);
  await assert.rejects(run('consume-delete', base));
  await run('postcheck-sql', base);

});

test('missing authority, mismatch, expiration, wrong key and ambiguous seed stop', async () => {
  const { run, files, seedCalls } = harness({ noAck: true });
  await assert.rejects(run('seed', { ...base, connectionConfig: Buffer.from('synthetic') }));
  await assert.rejects(run('issue-seed', { ...base, verifiedDevelopmentSubjectId: 'user_other', expiresAt: future() }));
  await assert.rejects(run('issue-seed', { ...base, expiresAt: '2000-01-01T00:00:00.000Z' }));
  await assert.rejects(harness({ wrongKey: true }).run('issue-seed', { ...base, expiresAt: future() }));
  await assert.rejects(harness({ dirty: true }).run('issue-seed', { ...base, expiresAt: future() }));
  const drift = harness();
  const frozen = 'M55_PAIR_P5_PREVIEW_BINDING_693c21eb.json';
  const changed = JSON.parse(drift.files.get(frozen)!);
  changed.binding_sha256 = '0'.repeat(64);
  drift.files.set(frozen, JSON.stringify(changed));
  await assert.rejects(drift.run('issue-seed', { ...base, expiresAt: future() }));
  assert.equal(drift.files.has(prefix + '.seed-approval.json'), false);
  await run('issue-seed', { ...base, expiresAt: future() });
  const name = prefix + '.seed-approval.json';
  const raw = files.get(name)!;
  const forged = JSON.parse(raw);
  forged.approval.purpose = 'DELETE';
  forged.approval_sha256 = canonicalSha256(forged.approval);
  files.set(name, JSON.stringify(forged));
  await assert.rejects(run('seed', { ...base, connectionConfig: Buffer.from('synthetic') }));
  assert.equal(seedCalls(), 0);
  files.set(name, raw);
  await assert.rejects(run('seed', { ...base, connectionConfig: Buffer.from('synthetic') }), error =>
    JSON.stringify(error).includes('HOLD_PAIR_P5_FIXTURE_COMMIT_UNCONFIRMED') &&
    JSON.stringify(error).includes('HOLD_PAIR_P5_FIXTURE_ROLLBACK_UNCONFIRMED'));
  assert.equal(seedCalls(), 1);
  assert.equal(files.has(prefix + '.seed-confirmed.json'), false);
  await assert.rejects(run('precheck-sql', base));
  await assert.rejects(run('seed', { ...base, connectionConfig: Buffer.from('synthetic') }));
  assert.equal(seedCalls(), 1);
});

test('actual SQL generator and evidence validators accept projected SQL rows and reject drift', () => {
  const { preparePrecheck, prepareClosure, formatSqlResult, binding } = harness();
  assert.ok(preparePrecheck && prepareClosure && formatSqlResult);
  const subjectSha = chain.sha256Hex(subject);
  const baseSegments = chain.M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_V1.segments;
  const raw = baseSegments.map(segment => ({ ...segment, row_count: 0, segment_digest_sql: 'a'.repeat(32) }));
  const segments = raw.map(({ segment_digest_sql, ...rest }) => ({
    ...rest, segment_sha256: canonicalSha256({ row_count: 0, segment_digest_sql, segment_id: rest.segment_id }),
  }));
  const now = new Date().toISOString();
  const row = { ...binding.observed, subject_sha256: subjectSha, observed_at: now,
    pair: { counts: Object.fromEntries(chain.PAIR_P5_FIXTURE_COUNT_KEYS.map(key => [key, 1])),
      exact_graphs: 1, unrelated_sha256: 'b'.repeat(64) },
    result: {
      schema_version: chain.POSTCHECK_SQL_IDENTITY, subject_label: chain.SUBJECT_LABEL, identity_green: true,
      overall_predicate: true, scenario_mode: 'PRE_DELETE_DEPLOYMENT_SUBJECT', failed_flags: [], unknown_flags: [],
      event_watermark: { correlated_user_deleted_count: 0, max_created_at: null },
      postdelete: { correlated_succeeded_event_count: 0, deletion_subject_id_valid: null,
        failed_fulfillment_exact_ids_existing: 0, failed_fulfillment_exact_ids_scrubbed: 0 },
      target_baseline_counts: Object.fromEntries(
        ['entitlements', 'one_time_fulfillments', 'consult_threads', 'reply_sessions', 'dtr_guest_drafts', 'dtr_report_snapshots']
          .map(key => [key, 0])),
      failed_fulfillments: { sorted_uuid_list: [], count: 0,
        digest_sql_md5: crypto.createHash('md5').update('EMPTY_SET').digest('hex') },
      unrelated_surface_registry: chain.M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_BINDING,
      unrelated_audited_surface: { segments: raw, digest_sha256: chain.buildUnrelatedSurfaceDigest(segments) },
    },
  };
  const prepared = preparePrecheck(binding, subjectSha, row);
  const legacyResult = chain.validatePrecheckEvidence(prepared.legacyPrecheck);
  assert.equal(legacyResult.ready, true, legacyResult.failed_flags.join(','));
  const pre = chain.validatePairP5DeletionObservation(prepared.precheck, bindingDigest, subjectSha, prepared.legacyPrecheck);
  assert.equal(pre.ready, true, pre.failed_flags.join(','));
  assert.ok(pre.sha256);
  assert.throws(() => preparePrecheck(binding, subjectSha, { ...row, subject_sha256: '0'.repeat(64) }));

  const delivery = {
    clerkAction: 'CLERK_DELETE_CONFIRMED', transport: 'WEBHOOK_ACCEPTED_EXACT', deliveryCount: 1,
    naturalSignedDelivery: true, humanClerkMarkerPresent: true, humanTransportMarkerPresent: true,
    manualRpc: false, manualRepair: false, syntheticWebhook: false, replay: false, retry: false,
  };
  const postRow = { ...row,
    pair: { ...row.pair, counts: Object.fromEntries(chain.PAIR_P5_FIXTURE_COUNT_KEYS.map(key => [key, 0])), exact_graphs: 0 },
    result: { ...row.result, scenario_mode: 'INTEGRATED_PREVIEW_DELETION_CLOSURE',
      event_watermark: { correlated_user_deleted_count: 1, max_created_at: now },
      postdelete: { ...row.result.postdelete, correlated_succeeded_event_count: 1, deletion_subject_id_valid: true } },
  };
  const closure = prepareClosure(binding, subjectSha, prepared, pre.sha256, postRow, delivery);
  assert.equal(chain.validatePairP5DeletionObservation(closure.postcheck, bindingDigest, subjectSha,
    prepared.legacyPrecheck, prepared.precheck).ready, true);
  assert.throws(() => prepareClosure(binding, subjectSha, prepared, pre.sha256!, postRow, { ...delivery, deliveryCount: 2 }));

  const template = readFileSync(new URL('../sql/preview/m55_preview_post_remediation_deletion_smoke_postcheck.sql', url), 'utf8');
  const baseSql = { rawClerkUserId: subject, finalPushedHead: head, deploymentIdentity: row.deployment_id,
    migrationIdentity: chain.MIGRATION_IDENTITY, migrationSha256: migrationHash, postapplyCatalogIdentity: row.catalog_sha256,
    sqlTemplate: template, bindingSha256: bindingDigest };
  for (const args of [
    { ...baseSql, mode: 'PRE_DELETE_DEPLOYMENT_SUBJECT' as const },
    { ...baseSql, mode: 'INTEGRATED_PREVIEW_DELETION_CLOSURE' as const,
      precheckEvidence: prepared.legacyPrecheck, pairPrecheck: prepared.precheck },
  ]) {
    const sql = formatSqlResult(chain.generatePairP5DeletionSqlPackage(args));
    assert.match(sql, /^BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;/);
    assert.match(sql, /SELECT row_to_json\(snapshot\) FROM \(SELECT observed/);
    assert.match(sql, /AS observed\) AS snapshot;\nROLLBACK;$/);
  }
});

test('raw secure config parser rejects duplicate keys and oversized input', () => {
  const duplicate = Buffer.from('{"password":"synthetic","passw\\u006frd":"other"}');
  assert.equal(parseSecureStdinConnectionConfig(duplicate).ok, false);
  assert.equal(parseSecureStdinConnectionConfig(Buffer.alloc(8193)).ok, false);
});

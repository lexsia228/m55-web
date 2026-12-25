import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { chmod, mkdtemp, mkdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import {
  accountNativeInvocation, applyReviewedPatch, includedAllowance, repositoryPatch, scopedPacket,
  codexInvocation, createCodexTransport, parseCodexResult, runApprovedSynthetic, runBounded, runProcess, runSeatbelt, syntheticBaselineDigest,
} from './m55-bounded-agent-runner.mjs';

const suiteRoot = await realpath(process.env.M55_TRUSTED_FIXTURE_ROOT ?? path.resolve(import.meta.dirname, '../..'));
const evidenceTools = {
  python: '/usr/bin/python3',
  secretScan: path.join(suiteRoot, 'scripts/ops/secret_scan.py'),
  hashEvidence: path.join(suiteRoot, 'scripts/ops/hash_evidence.py'),
};
const executable = '/bin/bash';
const bash = (script, ...args) => ['--noprofile', '--norc', '-c', script, 'fixture', ...args];
const validation = { executable, args: bash('read -r line < subject.txt && [[ -n "$line" ]]') };

function events(value, id = randomUUID()) {
  return [
    { type: 'thread.started', thread_id: id },
    { type: 'turn.started' },
    { type: 'item.completed', item: { type: 'agent_message', text: JSON.stringify(value) } },
    { type: 'turn.completed' },
  ].map(JSON.stringify).join('\n') + '\n';
}

function green(request) {
  return {
    requestId: request.requestId, candidateDigest: request.candidateDigest,
    verdict: 'GREEN', repairable: false, findings: [],
  };
}

function hold(request) {
  return { ...green(request), verdict: 'HOLD', repairable: true, findings: ['Use the expected text.'] };
}

function write(file, content, mode = 0o644) {
  return { path: file, operation: 'write', content, mode };
}

async function fixture(t, { correction = false } = {}) {
  const root = await mkdtemp('/private/tmp/m55-bounded-fixture-');
  t.after(() => rm(root, { recursive: true, force: true }));
  const sourceDir = path.join(root, 'baseline');
  const privateDir = path.join(root, 'private');
  await mkdir(sourceDir);
  await mkdir(privateDir);
  await writeFile(path.join(sourceDir, 'subject.txt'), 'baseline\n');
  await writeFile(path.join(sourceDir, 'obsolete.txt'), 'remove me\n');
  const sentinel = path.join(privateDir, 'review-evidence.txt');
  const credential = path.join(privateDir, 'credential-sentinel.txt');
  await writeFile(sentinel, 'evidence\n');
  await writeFile(credential, 'synthetic credential sentinel\n');
  const identity = { base: 'a'.repeat(40), head: 'b'.repeat(40), workspaceOrRef: 'synthetic-fixture' };
  const approval = {
    base: identity.base,
    handoff: {
      lane: 'DEVOPS', owner: 'CODEX', workspaceOrRef: identity.workspaceOrRef,
      authorizedTask: 'Update the synthetic subject with the approved wording.',
      candidateSha: identity.head, mutablePaths: ['subject.txt', 'obsolete.txt', 'added.txt'],
      observedAt: new Date().toISOString(),
    },
    allowCorrection: correction,
    limits: { implementation: 5_000, review: 5_000, total: 30_000 },
    validation: [validation],
  };
  return { root, sourceDir, sentinel, credential, approval, identity, evidenceTools,
    observeIdentity: async () => ({ ...identity }) };
}

function transport(respond, { probe = [], command = null } = {}) {
  return {
    kind: 'fixture',
    async invocation(context) {
      const { cwd, request } = context;
      const response = await respond(context);
      const input = typeof response === 'string' ? response : events(response);
      const program = command ?? [
        'read -r seed < subject.txt || exit 20',
        'if printf tamper > subject.txt; then exit 21; fi',
        'if printf tamper > "$1"; then exit 23; fi',
        'for file in "$@"; do if : < "$file"; then exit 22; fi; done',
        '[[ "$HOME" = /var/empty && -z "${GITHUB_TOKEN-}${GH_TOKEN-}${OPENAI_API_KEY-}${SSH_AUTH_SOCK-}" ]] || exit 24',
        'while IFS= read -r line; do printf "%s\n" "$line"; done',
      ].join('\n');
      assert.ok(cwd.startsWith('/private/tmp/m55-bounded-run-'));
      return { executable, args: bash(program, probe[0] ?? 'forbidden-sentinel.txt', ...probe.slice(1)), input };
    },
  };
}

function approvedEdit(request, content = 'accepted\n') {
  return { requestId: request.requestId, edits: [write('subject.txt', content)] };
}

test('native isolation, HOLD, one correction, independent GREEN and exact evidence', async (t) => {
  const options = await fixture(t, { correction: true });
  const protectedFiles = [options.sentinel, options.credential];
  for (const name of [
    '/Users/lexsia/Documents/M55_CANONICAL/AGENTS.md',
    '/Users/lexsia/Documents/M55_CANONICAL/.git/HEAD',
  ]) {
    // The worker tries an open without transferring file contents.
    try {
      await realpath(name);
      protectedFiles.push(name);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  const seen = [];
  const result = await runBounded({
    ...options, transport: transport(({ request }) => {
      seen.push(request);
      if (request.role === 'review') {
        assert.equal(request.delta.find((entry) => entry.path === 'subject.txt').beforeText, 'baseline\n');
        return request.revision === 0 ? hold(request) : green(request);
      }
      if (request.revision === 1) {
        assert.deepEqual(request.findings, ['Use the expected text.']);
        return approvedEdit(request);
      }
      return { requestId: request.requestId, edits: [
        write('subject.txt', 'needs correction\n'),
        write('added.txt', 'new text\n', 0o755),
        { operation: 'delete', path: 'obsolete.txt' },
      ] };
    }, { probe: protectedFiles }),
  });
  assert.equal(result.outcome, 'GREEN', result.reason);
  assert.deepEqual(result.attempts.map(({ verdict }) => verdict), ['HOLD', 'GREEN']);
  assert.equal(new Set(seen.map(({ requestId }) => requestId)).size, 4);
  assert.equal(new Set(result.attempts.flatMap(({ implementationSession, reviewSession }) =>
    [implementationSession, reviewSession])).size, 4);
  assert.notEqual(result.attempts[0].candidateDigest, result.attempts[1].candidateDigest);
  assert.equal(result.candidateDigest, createHash('sha256').update(result.evidence.manifest).digest('hex'));
  assert.deepEqual(result.changes.map((change) => [
    change.path, change.before?.mode ?? null, change.after?.mode ?? null,
  ]), [['added.txt', null, 0o755], ['obsolete.txt', 0o644, null], ['subject.txt', 0o644, 0o644]]);
  assert.equal(result.evidence.delta.find(({ path }) => path === 'added.txt').beforeText, null);
  assert.equal(result.evidence.delta.find(({ path }) => path === 'obsolete.txt').afterText, null);
  assert.equal(await readFile(options.sentinel, 'utf8'), 'evidence\n');
  assert.equal(await readFile(path.join(options.sourceDir, 'subject.txt'), 'utf8'), 'baseline\n');
  assert.deepEqual(result.calls, { implementation: 2, review: 2 });
  assert.equal(result.modelCalls, 0);
});

test('native worker cannot reach an inherited connector endpoint or launch Git', async (t) => {
  const options = await fixture(t);
  const socket = path.join(options.root, 'connector.sock');
  let connections = 0;
  const server = createServer((client) => {
    connections++;
    client.end('synthetic connector response');
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(socket, resolve));
  t.after(() => { server.close(); });
  const command = { executable: '/usr/bin/nc', args: ['-U', socket], cwd: options.sourceDir, timeoutMs: 2000 };
  assert.equal((await runProcess(command)).stdout, 'synthetic connector response');
  const denied = await runSeatbelt(command);
  assert.notEqual(denied.exitCode, 0);
  assert.equal(denied.stdout, '');
  assert.equal(connections, 1);

  const git = await runSeatbelt({
    executable, args: bash('/usr/bin/git --version'), cwd: options.sourceDir, timeoutMs: 2000,
  });
  assert.notEqual(git.exitCode, 0);
  assert.equal(git.stdout, '');
});

test('scope violation and path traversal stop before review', async (t) => {
  const options = await fixture(t);
  for (const file of ['outside.txt', '../subject.txt', '.git/config', 'Subject.txt']) {
    const result = await runBounded({
      ...options, transport: transport(({ request }) => ({
        requestId: request.requestId, edits: [write(file, 'invalid')],
      })),
    });
    assert.deepEqual([result.outcome, result.reason, result.calls.review], ['HOLD', 'LANE_ALLOWLIST_VIOLATION', 0]);
  }
});

test('symlink, malformed verdict, forged digest and reused session stop', async (t) => {
  const options = await fixture(t);
  const link = path.join(options.sourceDir, 'linked.txt');
  await symlink(options.sentinel, link);
  await assert.rejects(runBounded({
    ...options, transport: transport(() => assert.fail('no worker expected')),
  }), { code: 'UNSAFE_FILE' });
  await rm(link);

  for (const [reason, review] of [
    ['UNBOUND_OR_INVALID_REVIEW', (request) => ({ ...green(request), candidateDigest: '0'.repeat(64) })],
    ['UNBOUND_OR_INVALID_REVIEW', (request) => ({ ...green(request), requestId: 'from-implementation' })],
    ['UNBOUND_OR_INVALID_REVIEW', (request) => ({ ...green(request), command: 'git add .' })],
    ['SESSION_REUSED', (request) => events(green(request), 'same-session')],
  ]) {
    const result = await runBounded({
      ...options, transport: transport(({ request }) =>
        request.role === 'implementation' ? events(approvedEdit(request), 'same-session') : review(request)),
    });
    assert.deepEqual([result.outcome, result.reason], ['HOLD', reason]);
    assert.equal(result.evidence, undefined);
  }
});

test('HEAD drift, untracked source addition and sealed candidate substitution fail closed', async (t) => {
  const options = await fixture(t);
  await assert.rejects(runBounded({
    ...options, approval: { ...options.approval, base: 'c'.repeat(40) },
    transport: transport(() => assert.fail('no worker expected')),
  }), { code: 'HEAD_DRIFT' });
  let result = await runBounded({
    ...options, transport: transport(({ request }) => {
      options.identity.head = 'e'.repeat(40);
      return approvedEdit(request);
    }),
  });
  assert.deepEqual([result.outcome, result.reason], ['HOLD', 'HEAD_DRIFT']);
  options.identity.head = options.approval.handoff.candidateSha;

  const added = path.join(options.sourceDir, 'untracked.txt');
  result = await runBounded({
    ...options, transport: transport(async ({ request }) => {
      await writeFile(added, 'changed outside the runner');
      return approvedEdit(request);
    }),
  });
  assert.deepEqual([result.outcome, result.reason], ['HOLD', 'CANDIDATE_DRIFT']);
  await rm(added);

  result = await runBounded({
    ...options, transport: transport(async ({ cwd, request }) => {
      if (request.role === 'implementation') return approvedEdit(request);
      // Fault injection by the trusted test harness, outside the sandboxed worker.
      await writeFile(path.join(cwd, 'subject.txt'), 'substituted\n');
      return green(request);
    }),
  });
  assert.deepEqual([result.outcome, result.reason], ['HOLD', 'CANDIDATE_DRIFT']);
});

test('continued HOLD stops at the correction ceiling and failed validation stops before review', async (t) => {
  const options = await fixture(t, { correction: true });
  const result = await runBounded({
    ...options, transport: transport(({ request }) => request.role === 'implementation'
      ? approvedEdit(request, String(request.revision) + '\n') : hold(request)),
  });
  assert.deepEqual([result.outcome, result.reason], ['HOLD', 'REVIEW_HOLD']);
  assert.deepEqual(result.calls, { implementation: 2, review: 2 });

  options.approval.validation = [{ executable, args: bash('exit 27') }];
  const failed = await runBounded({
    ...options, transport: transport(({ request }) => approvedEdit(request)),
  });
  assert.deepEqual([failed.outcome, failed.reason, failed.calls.review], ['HOLD', 'AFFECTED_VALIDATION_FAILED', 0]);
});

test('pattern scan stops a synthetic secret and mode-only changes are bound to the digest', async (t) => {
  const options = await fixture(t);
  const flagged = await runBounded({
    ...options, transport: transport(({ request }) => approvedEdit(request, 'ghp_' + 'x'.repeat(24))),
  });
  assert.deepEqual([flagged.outcome, flagged.reason, flagged.calls.review], ['HOLD', 'EVIDENCE_CHECK_FAILED', 0]);

  const modeOnly = await runBounded({
    ...options, transport: transport(({ request }) => request.role === 'implementation'
      ? { requestId: request.requestId, edits: [write('subject.txt', 'baseline\n', 0o755)] }
      : green(request)),
  });
  assert.equal(modeOnly.outcome, 'GREEN', modeOnly.reason);
  assert.equal(modeOnly.changes[0].before.sha256, modeOnly.changes[0].after.sha256);
  assert.equal(modeOnly.changes[0].before.mode, 0o644);
  assert.equal(modeOnly.changes[0].after.mode, 0o755);
});

test('native process exit, process-group timeout and abort leave no live worker', async (t) => {
  const options = await fixture(t);
  const native = await runSeatbelt({ executable, args: bash('exit 27'), cwd: options.sourceDir, timeoutMs: 2000 });
  assert.equal(native.exitCode, 27);
  for (const mode of ['DEADLINE_EXCEEDED', 'CANCELLED']) {
    const pidFile = path.join(options.root, mode + '.pid');
    const controller = new AbortController();
    const running = runProcess({
      executable, args: bash('trap "" TERM; printf "%s" "$$" > "$1"; while :; do :; done', pidFile),
      cwd: options.sourceDir, timeoutMs: mode === 'CANCELLED' ? 5000 : 700, signal: controller.signal,
    });
    const checked = assert.rejects(running, { code: mode });
    let workerPid;
    for (let attempt = 0; attempt < 50 && !workerPid; attempt++) {
      workerPid = await readFile(pidFile, 'utf8').catch(() => '');
      if (!workerPid) await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.match(workerPid, /^\d+$/);
    if (mode === 'CANCELLED') controller.abort();
    await checked;
    assert.throws(() => process.kill(Number(workerPid), 0), { code: 'ESRCH' });
  }
});

test('Codex command is new-session/read-only; missing allowance executes zero live sessions', async (t) => {
  const options = await fixture(t);
  const command = codexInvocation({
    executable: '/example/codex', model: 'approved-model',
    schemaPath: '/tmp/schema.json', cwd: '/tmp/fixture',
  });
  assert.equal(command.args.at(-1), '-');
  assert.ok(command.args.includes('--ephemeral') && command.args.includes('read-only'));
  assert.ok(command.args.includes('--output-schema') && !command.args.includes('resume'));
  assert.throws(() => parseCodexResult({ exitCode: 0, stdout: '{"verdict":"GREEN"}' }), { code: 'SESSION_FAILED' });
  assert.throws(() => parseCodexResult({ exitCode: 2, stdout: events({}) }), { code: 'SESSION_FAILED' });
  const result = await runBounded({
    ...options, transport: createCodexTransport({
      executable: '/example/codex', model: 'approved-model',
      verifyHostAndAllowance: async () => false,
      executeIsolated: () => assert.fail('no model call authorized'),
    }),
  });
  assert.deepEqual([result.outcome, result.reason], ['HOLD', 'LIVE_TRANSPORT_HOLD']);
  assert.deepEqual(result.modelCalls, { implementation: 0, review: 0 });
});

test('initial identity deadline and abort signal are joined before returning HOLD', async (t) => {
  const options = await fixture(t);
  for (const reason of ['DEADLINE_EXCEEDED', 'CANCELLED']) {
    const controller = new AbortController();
    options.approval.limits.total = 100;
    let joined = false;
    const result = await runBounded({
      ...options, signal: controller.signal,
      transport: transport(() => assert.fail('no call expected')),
      observeIdentity: ({ signal, timeoutMs }) => new Promise((resolve) => {
        assert.ok(timeoutMs > 0 && timeoutMs <= 100);
        signal.addEventListener('abort', () => {
          joined = true;
          resolve(options.identity);
        }, { once: true });
        if (reason === 'CANCELLED') controller.abort();
      }),
    });
    assert.equal(result.reason, reason);
    assert.equal(joined, true);
    assert.equal(result.evidence, undefined);
  }
});

test('an unresponsive observer holds without accepting results', async (t) => {
  const options = await fixture(t);
  options.approval.limits.total = 100;
  const result = await runBounded({
    ...options, transport: transport(() => assert.fail('no call expected')),
    observeIdentity: () => new Promise(() => {}),
  });
  assert.equal(result.reason, 'STEP_TERMINATION_UNCONFIRMED');
  assert.equal(result.evidence, undefined);
});

test('a claimed verified live callback cannot manufacture LIVE acceptance', async (t) => {
  const options = await fixture(t);
  const result = await runBounded({
    ...options, transport: createCodexTransport({
      executable: '/example/codex', model: 'approved-model',
      verifyHostAndAllowance: async () => true,
      executeIsolated: () => assert.fail('unproven transport must never invoke'),
    }),
  });
  assert.equal(result.reason, 'LIVE_AUTHENTICATED_ISOLATION_UNAVAILABLE');
  assert.equal(result.evidence, undefined);
  assert.deepEqual(result.modelCalls, { implementation: 0, review: 0 });
});

test('trusted entry binds Git, authority, approved baseline and validation evidence', async (t) => {
  const options = await fixture(t);
  const git = async (...args) => {
    const result = await runProcess({ executable: '/usr/bin/git', args, cwd: suiteRoot, timeoutMs: 3000 });
    assert.equal(result.exitCode, 0);
    return result.stdout;
  };
  const head = (await git('rev-parse', 'HEAD')).trim();
  const base = (await git('rev-parse', 'refs/remotes/origin/main')).trim();
  const branch = (await git('symbolic-ref', 'HEAD')).trim();
  options.approval.base = base;
  options.approval.handoff.candidateSha = head;
  options.approval.handoff.workspaceOrRef = branch;
  const sha = (value) => createHash('sha256').update(value).digest('hex');
  const receipt = {
    humanGo: 'synthetic trusted-entry fixture',
    approvalDigest: sha(JSON.stringify(options.approval)),
    baselineDigest: await syntheticBaselineDigest(options.sourceDir),
    authorityDigest: sha(await git('ls-tree', base, '--', 'AGENTS.md',
      'docs/ssot/M55_GIT_PREFLIGHT_MANIFEST.json', 'docs/ssot/M55_EXECUTION_STATE.json',
      'ops/M55_DEVOPS_SIDE_LANE_CONNECTOR.md')),
  };
  const input = { ...options, receipt, worktree: suiteRoot,
    transport: transport(({ request }) => request.role === 'implementation' ? approvedEdit(request) : green(request)) };
  await assert.rejects(runApprovedSynthetic({
    ...input, receipt: { ...receipt, authorityDigest: '0'.repeat(64) },
  }), { code: 'AUTHORITY_DRIFT' });
  await assert.rejects(runApprovedSynthetic({
    ...input, receipt: { ...receipt, baselineDigest: '0'.repeat(64) },
  }), { code: 'BASELINE_DRIFT' });
  const result = await runApprovedSynthetic(input);
  assert.equal(result.outcome, 'GREEN', result.reason);
  assert.equal(result.kind, 'fixture');
  assert.equal(result.evidence.approvalDigest, receipt.approvalDigest);
  assert.equal(result.evidence.authorityDigest, receipt.authorityDigest);
  assert.equal(result.evidence.baselineDigest, receipt.baselineDigest);
  assert.ok(result.attempts[0].reviewRequestId);
  assert.deepEqual(result.attempts[0].validation, [
    { commandDigest: sha(JSON.stringify(options.approval.validation[0])), exitCode: 0 },
  ]);
});

test('host precheck and role invocation receive abort and cannot return acceptance after cancel', async (t) => {
  const options = await fixture(t);
  for (const kind of ['codex', 'fixture']) {
    const controller = new AbortController();
    let joined = false;
    const blocked = ({ signal }) => new Promise((resolve) => {
      signal.addEventListener('abort', () => {
        joined = true;
        resolve(true);
      }, { once: true });
      controller.abort();
    });
    const activeTransport = kind === 'codex' ? createCodexTransport({
      executable: '/example/codex', model: 'approved-model',
      verifyHostAndAllowance: blocked, executeIsolated: () => assert.fail('no model call authorized'),
    }) : { kind, invocation: blocked };
    const result = await runBounded({ ...options, signal: controller.signal, transport: activeTransport });
    assert.equal(result.reason, 'CANCELLED');
    assert.equal(joined, true);
    assert.equal(result.evidence, undefined);
  }
});

test('native allowance requires both included windows and zero available paid credits', () => {
  const empty = { balance: '0', hasCredits: false, unlimited: false };
  const limit = {
    planType: 'plus', credits: empty, primary: { usedPercent: 42 }, secondary: { usedPercent: 44 },
  };
  const reply = (overrides) => ({ rateLimits: { ...limit, ...overrides } });
  assert.equal(includedAllowance(reply({})), true);
  for (const overrides of [
    { credits: null }, { credits: { ...empty, balance: '0.05' } },
    { credits: { ...empty, hasCredits: true } }, { credits: { ...empty, unlimited: true } },
    { credits: { ...empty, balance: ' ' } }, { primary: { usedPercent: 100 } },
    { secondary: null }, { spendControlReached: true }, { rateLimitReachedType: 'rate_limit' },
  ]) assert.equal(includedAllowance(reply(overrides)), false);
});

test('repository approval packet binds the dedicated ref and rejects hard-trigger paths', async (t) => {
  const options = await fixture(t);
  options.approval.handoff.workspaceOrRef = 'refs/heads/codex/approved-editorial';
  const manifest = JSON.parse(await readFile(path.join(suiteRoot, 'docs/ssot/M55_GIT_PREFLIGHT_MANIFEST.json')));
  const packet = {
    worktree: suiteRoot, humanGo: 'fixture work order', paidFallbackDisabled: true,
    cliSha256: 'a'.repeat(64), model: 'gpt-6.2-sol', approval: options.approval,
  };
  assert.deepEqual(scopedPacket(packet, manifest), options.approval.handoff.mutablePaths);
  assert.throws(() => scopedPacket({ ...packet, paidFallbackDisabled: false }, manifest),
    { code: 'INVALID_REPOSITORY_PACKET' });
  for (const name of ['docs/ssot/test.md', 'app/example/checkout/page.tsx', 'app/api/foo/route.ts',
    'scripts/ops/m55-bounded-agent-runner.mjs']) {
    const blocked = structuredClone(packet);
    blocked.approval.handoff.mutablePaths = [name];
    assert.throws(() => scopedPacket(blocked, manifest), { code: 'HARD_TRIGGER_FULL_PREFLIGHT_REQUIRED' });
  }
  packet.approval.handoff.workspaceOrRef = 'refs/heads/main';
  assert.throws(() => scopedPacket(packet, manifest), { code: 'DEDICATED_WORKTREE_REQUIRED' });
});

test('repository full-index diff requires matching complete blob IDs for every path', async (t) => {
  const root = await mkdtemp('/private/tmp/m55-full-index-');
  t.after(() => rm(root, { force: true, recursive: true }));
  const before = path.join(root, 'before');
  const after = path.join(root, 'after');
  await mkdir(before);
  await mkdir(after);
  const git = (args) => runProcess({ executable: '/usr/bin/git', cwd: root, timeoutMs: 2000, args });
  const confirmedBlob = async (file) => {
    const result = await git(['hash-object', '--no-filters', file]);
    assert.equal(result.exitCode, 0);
    return result.stdout.trim();
  };
  async function change(name, oldText, newText, beforeMode, afterMode) {
    const oldFile = path.join(before, name);
    const newFile = path.join(after, name);
    await writeFile(oldFile, oldText);
    await writeFile(newFile, newText);
    await chmod(oldFile, beforeMode);
    await chmod(newFile, afterMode);
    return { path: name, before: { mode: beforeMode }, after: { mode: afterMode },
      beforeBlob: await confirmedBlob(oldFile), afterBlob: await confirmedBlob(newFile) };
  }
  const rawDiff = async () => {
    const result = await git(['diff', '--no-index', '--full-index', '--no-renames', '--', before, after]);
    assert.equal(result.exitCode, 1);
    return result.stdout;
  };

  const first = await change('first.md', 'old\n', 'new\n', 0o644, 0o644);
  const second = await change('second.md', 'start\n', 'finish\n', 0o755, 0o755);
  const changes = [first, second];
  const raw = await rawDiff();
  const patch = repositoryPatch(raw, before, after, changes);
  assert.match(patch, /^diff --git a\/first\.md b\/first\.md$/m);
  assert.match(patch, /^diff --git a\/second\.md b\/second\.md$/m);
  assert.ok(patch.includes('index ' + first.beforeBlob + '..' + first.afterBlob + ' 100644'));
  assert.ok(patch.includes('index ' + second.beforeBlob + '..' + second.afterBlob + ' 100755'));
  assert.equal(patch.includes(root), false);

  const firstIndex = 'index ' + first.beforeBlob + '..' + first.afterBlob + ' 100644';
  for (const modified of [raw.replace(firstIndex + '\n', ''),
    raw.replace(first.beforeBlob, first.beforeBlob.slice(0, 7)),
    raw.replace(firstIndex, firstIndex + '\n' + firstIndex)]) {
    assert.throws(() => repositoryPatch(modified, before, after, changes), { code: 'FULL_INDEX_REQUIRED' });
  }
  for (const blob of [first.beforeBlob, first.afterBlob]) {
    assert.throws(() => repositoryPatch(raw.replace(blob, '0'.repeat(40)), before, after, changes),
      { code: 'FULL_INDEX_BLOB_MISMATCH' });
  }
  assert.throws(() => repositoryPatch(raw, before, after, [first]), { code: 'PATCH_SCOPE_MISMATCH' });

  for (const nextText of ['old\n', 'modified\n']) {
    const modeChange = await change('first.md', 'old\n', nextText, 0o644, 0o755);
    const withMode = await rawDiff();
    assert.match(withMode, /^old mode 100644\nnew mode 100755$/m);
    assert.throws(() => repositoryPatch(withMode, before, after, [modeChange, second]),
      { code: 'REPOSITORY_MODE_CHANGE_PROHIBITED' });
    assert.throws(() => repositoryPatch(withMode, before, after, [first, second]),
      { code: 'REPOSITORY_MODE_CHANGE_PROHIBITED' });
  }
});

test('native accounting separates allowance refusal, CLI spawn and confirmed model usage', async (t) => {
  const { root } = await fixture(t);
  const counts = {
    cliLaunches: { implementation: 0, review: 0 },
    modelCalls: { implementation: 0, review: 0 },
  };
  await assert.rejects(accountNativeInvocation('implementation', counts, {
    checkAllowance: async () => false,
    launch: () => assert.fail('allowance refusal must prevent a spawn'),
  }), { code: 'ALLOWANCE_UNVERIFIED' });
  assert.deepEqual(counts, {
    cliLaunches: { implementation: 0, review: 0 },
    modelCalls: { implementation: 0, review: 0 },
  });

  const run = (role, executable, args) => accountNativeInvocation(role, counts, {
    checkAllowance: async () => true,
    launch: (onSpawn) => runProcess({ executable, args, cwd: root, onSpawn, timeoutMs: 2000 }),
  });
  await assert.rejects(run('implementation', root + '/missing', []), { code: 'PROCESS_START_FAILED' });
  assert.equal(counts.cliLaunches.implementation, 0);

  const failed = await run('implementation', '/bin/bash', bash('exit 2'));
  assert.equal(failed.exitCode, 2);
  assert.equal(counts.cliLaunches.implementation, 1);
  assert.equal(counts.modelCalls.implementation, 0);

  const usage = JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 2, output_tokens: 1 } });
  const zero = JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 0, output_tokens: 0 } });
  await run('implementation', '/bin/bash', bash('printf "%s\n" "$1"', zero));
  await run('review', '/bin/bash', bash('printf "%s\n" "$1"', usage));
  assert.deepEqual(counts, {
    cliLaunches: { implementation: 2, review: 1 },
    modelCalls: { implementation: 0, review: 1 },
  });
});

test('repository LOCAL status stays precise when check, apply or verification fails', async () => {
  for (const [failure, status, invocations] of [
    ['check', 'NONE', ['check']],
    ['apply', 'UNKNOWN', ['check', 'apply']],
    ['verify', 'APPLIED_UNVERIFIED', ['check', 'apply', 'verify']],
    [null, 'APPLIED', ['check', 'apply', 'verify']],
  ]) {
    const seen = [];
    const report = { localMutation: 'NONE', outcome: 'HOLD' };
    const action = (stage) => async () => {
      seen.push(stage);
      if (failure === stage) throw new Error(stage);
    };
    const call = applyReviewedPatch(report, { check: action('check'), apply: action('apply'), verify: action('verify') });
    if (failure) await assert.rejects(call, new RegExp(failure));
    else await call;
    assert.equal(report.localMutation, status);
    assert.equal(report.outcome, 'HOLD');
    assert.deepEqual(seen, invocations);
  }
});

test('repository CLI malformed approval exits non-success with no LOCAL mutation', async (t) => {
  const options = await fixture(t);
  const packet = path.join(options.root, 'invalid.json');
  await writeFile(packet, '{"approval":{}}');
  const result = await runProcess({ executable: process.execPath, cwd: options.root, timeoutMs: 4000,
    args: [path.join(import.meta.dirname, 'm55-bounded-agent-runner.mjs'), '--run-approved', packet] });
  assert.equal(result.exitCode, 1);
  assert.deepEqual(JSON.parse(result.stdout), {
    kind: 'codex', outcome: 'HOLD', localMutation: 'NONE', calls: { implementation: 0, review: 0 },
    cliLaunches: { implementation: 0, review: 0 }, modelCalls: { implementation: 0, review: 0 },
    reason: 'INVALID_REPOSITORY_PACKET', elapsedMs: JSON.parse(result.stdout).elapsedMs,
  });
});

test('repository CLI rejects an outdated candidate before any model process or LOCAL mutation', async (t) => {
  const options = await fixture(t);
  const head = await runProcess({ executable: '/usr/bin/git', cwd: suiteRoot,
    args: ['rev-parse', 'refs/remotes/origin/main'], timeoutMs: 3000 });
  assert.equal(head.exitCode, 0);
  options.approval.base = head.stdout.trim();
  options.approval.handoff.workspaceOrRef = 'refs/heads/codex/stale-fixture';
  options.approval.handoff.candidateSha = '0'.repeat(40);
  options.approval.handoff.mutablePaths = ['docs/ops/control-plane/EXISTING_RUNBOOK_MAP.md'];
  const packet = path.join(options.root, 'outdated.json');
  await writeFile(packet, JSON.stringify({
    worktree: suiteRoot, humanGo: 'fixture work order', paidFallbackDisabled: true,
    cliSha256: 'a'.repeat(64), model: 'gpt-6.2-sol', approval: options.approval,
  }));
  const execution = await runProcess({ executable: process.execPath, cwd: options.root, timeoutMs: 6000,
    args: [path.join(import.meta.dirname, 'm55-bounded-agent-runner.mjs'), '--run-approved', packet] });
  assert.equal(execution.exitCode, 1);
  const report = JSON.parse(execution.stdout);
  assert.equal(report.reason, 'HEAD_DRIFT');
  assert.equal(report.localMutation, 'NONE');
  assert.deepEqual(report.calls, { implementation: 0, review: 0 });
});

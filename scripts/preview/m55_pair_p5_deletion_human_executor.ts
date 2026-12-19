import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { execFileSync, type ExecFileSyncOptions } from 'node:child_process';
import { closeSync, constants, fstatSync, fsyncSync, lstatSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseSecureStdinConnectionConfig, readBoundedStdinBytesOnce, SECURE_STDIN_MAX_BYTES } from '../../lib/m55/previewRemoteApply/remoteExecutionCredentialAcquirer.ts';
import { registeredKey } from '../../lib/m55/previewRemoteApply/pairP5RuntimeBindingProof.ts';
import {
  pairP5PreviewBindingHolds, pairP5SingleUseApprovalHolds, pairP5DeletionConsumptionHolds,
  type PairP5PreviewBinding, type PairP5SingleUseApproval, type PairP5SignedApproval,
  type PairP5DeletionConsumption,
} from './m55_preview_post_remediation_deletion_authority.ts';
import {
  buildFailedFulfillmentBundle, buildUnrelatedSurfaceDigest, canonicalJson, canonicalSha256, deriveUserRefHash, generatePairP5DeletionSqlPackage,
  MIGRATION_IDENTITY, PAIR_P5_DELETION_SUBJECT, POSTCHECK_SQL_IDENTITY, PRECHECK_EVIDENCE_SCHEMA_VERSION,
  SUBJECT_LABEL, validatePairP5DeletionObservation,
} from './m55_preview_deletion_evidence_chain.ts';
import {
  classifyPairP5DeletionEvidence, seedAuthorizedPairP5Fixture,
} from './m55_preview_post_remediation_deletion_smoke.ts';

type Classification = Parameters<typeof classifyPairP5DeletionEvidence>[0];
type Evidence = Pick<Classification, 'legacyPrecheck' | 'precheck'>;
type Outcome = Omit<Classification,
  'approved' | 'observed' | 'approval' | 'consumption' | 'legacyPrecheck' | 'precheck' | 'postcheck' | 'now'>;
type BindingFile = { approved: PairP5PreviewBinding; observed: PairP5PreviewBinding; binding_sha256: string };

const root = new URL('../..', import.meta.url);
const custody = join(homedir(), '.m55-pair-p5-human', 'evidence');
const frozenDigest = '2d4ecb1a8a2f6b74c7433dbd7f3e0e0826347f9a5c5586bab4d91e3e86735ce3';
const bindingName = 'M55_PAIR_P5_PREVIEW_BINDING_693c21eb.json';
const prefix = 'M55_PAIR_P5_PREVIEW_DELETE_01';
const seedName = prefix + '.seed-approval.json';
const seedAckName = prefix + '.seed-confirmed.json';
const deleteName = prefix + '.delete-approval.json';
const markerName = prefix + '.delete-consumed.json';

function requireThat(condition: unknown): asserts condition {
  if (!condition) throw new Error('HOLD');
}

function verifyCustody() {
  const directory = lstatSync(custody);
  requireThat(directory.isDirectory() && directory.uid === process.getuid?.() && (directory.mode & 0o777) === 0o700);
}

function readPrivate<T>(name: string): T {
  const fd = openSync(join(custody, name), constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const file = fstatSync(fd);
    requireThat(file.isFile() && file.uid === process.getuid?.() && (file.mode & 0o777) === 0o600 &&
      file.size <= 1_048_576);
    return JSON.parse(readFileSync(fd, 'utf8')) as T;
  } finally { closeSync(fd); }
}

function savePrivate(name: string, content: string) {
  const fd = openSync(join(custody, name), 'wx', 0o600);
  try { writeFileSync(fd, content); fsyncSync(fd); } finally { closeSync(fd); }
  const dir = openSync(custody, 'r');
  try { fsyncSync(dir); } finally { closeSync(dir); }
}

function checkedBinding() {
  const binding = readPrivate<BindingFile>(bindingName);
  requireThat(binding.binding_sha256 === frozenDigest &&
    canonicalSha256(binding.observed) === frozenDigest && canonicalSha256(binding.approved) === frozenDigest &&
    !pairP5PreviewBindingHolds(binding.approved, binding.observed).length);
  const gitOptions: ExecFileSyncOptions = { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] };
  requireThat(execFileSync('git', ['rev-parse', 'HEAD'], gitOptions).toString().trim() === binding.observed.feature_head);
  execFileSync('git', ['diff', '--quiet', 'HEAD', '--'], gitOptions);
  return binding;
}

function signPayload(purpose: 'approval' | 'consumption', payload: unknown) {
  const pem = readFileSync('/Volumes/M55_PAIR_P5_SIGNING_KEY/M55_PAIR_P5_ED25519_PRIVATE.pem');
  try {
    const key = createPrivateKey(pem);
    requireThat(createPublicKey(key).equals(registeredKey()));
    return sign(null, Buffer.from(canonicalJson({ domain: 'm55-pair-p5-preview-deletion:' + purpose + ':v1', payload })),
      key).toString('base64');
  } finally { pem.fill(0); }
}

function migrationSha() {
  return createHash('sha256').update(readFileSync(new URL('supabase/migrations/' + MIGRATION_IDENTITY + '.sql', root))).digest('hex');
}

function observation(binding: BindingFile, subjectSha: string, evidence: Evidence, postcheck?: Classification['postcheck']) {
  const { precheck, legacyPrecheck } = evidence;
  const observed = binding.observed;
  requireThat(precheck.feature_head === observed.feature_head && precheck.deployment_id === observed.deployment_id &&
    precheck.catalog_sha256 === observed.catalog_sha256 && legacyPrecheck.migration_sha256 === migrationSha());
  const verdict = validatePairP5DeletionObservation(postcheck ?? precheck, frozenDigest, subjectSha, legacyPrecheck,
    postcheck ? precheck : undefined);
  requireThat(verdict.ready && verdict.sha256);
  return verdict.sha256;
}

class SafeHold extends Error {
  readonly codes: string[];
  constructor(flags: string[]) {
    super('HOLD');
    this.codes = flags.filter(flag => /^HOLD_[A-Z0-9_]{1,100}$/.test(flag));
    if (!this.codes.length || this.codes.length !== flags.length) this.codes = ['HOLD_PAIR_P5_HUMAN_LOCAL'];
  }
}

function readHidden(label: string): Buffer {
  requireThat(process.stdin.isTTY && process.stderr.isTTY && !process.stdin.isRaw);
  const fd = openSync('/dev/tty', 'r');
  const buffer = Buffer.alloc(SECURE_STDIN_MAX_BYTES + 1);
  const stty = (...args: string[]) => execFileSync('/bin/stty', args, {
    stdio: [fd, 'pipe', 'ignore'], encoding: 'utf8',
  }).trim();
  try {
    const original = stty('-g');
    try {
      stty('-echo', '-echonl', '-icanon', '-isig', 'min', '1', 'time', '0');
      process.stderr.write(label + ': ');
      let invalid = false;
      let size = 0;
      for (;;) {
        const slot = Math.min(size, SECURE_STDIN_MAX_BYTES);
        requireThat(readSync(fd, buffer, slot, 1, null) === 1);
        const byte = buffer[slot];
        if (byte === 4 || byte === 3) {
          requireThat(byte === 4 && !invalid && size > 0);
          return Buffer.from(buffer.subarray(0, size));
        }
        invalid ||= size === SECURE_STDIN_MAX_BYTES || (byte < 32 && ![9, 10, 13].includes(byte));
        if (!invalid) size++;
      }
    } finally {
      stty(original);
      process.stderr.write('\n');
    }
  } finally { buffer.fill(0); closeSync(fd); }
}

type LegacyRow = Classification['precheck']['legacy'];
type SqlRow = Pick<Classification['precheck'], 'feature_head' | 'deployment_id' | 'catalog_sha256' | 'pair'> & {
  subject_sha256: string;
  observed_at: string;
  result: Omit<LegacyRow, 'unrelated_audited_surface'> & {
    schema_version: string;
    identity_green: boolean;
    subject_label: string;
    target_baseline_counts: Evidence['legacyPrecheck']['target_baseline_counts'];
    failed_fulfillments: { sorted_uuid_list: string[]; count: number; digest_sql_md5: string };
    unrelated_audited_surface: {
      segments: (Omit<Evidence['legacyPrecheck']['unrelated_segments'][number], 'segment_sha256'> &
        { segment_digest_sql: string })[];
      digest_sha256: string;
    };
  };
};
type HumanDelivery = Omit<Outcome, 'dbEvidence'>;

function formatSqlResult(sql: string): string {
  const marker = 'WITH legacy_observation AS (';
  const end = ';\nROLLBACK;';
  requireThat(sql.split(marker).length === 2 && sql.endsWith(end));
  return sql.replace(marker,
    "SELECT row_to_json(snapshot) FROM (SELECT observed.*, transaction_timestamp() AS observed_at, " +
    "encode(digest(current_setting('m55.preview_deletion_smoke.raw_subject_token'), 'sha256'), 'hex') AS subject_sha256 FROM (" + marker
  ).slice(0, -end.length) + ') AS observed) AS snapshot' + end;
}

function fromSqlRow(binding: BindingFile, subjectSha: string, row: SqlRow, legacyDigest: string, precheckDigest: string | null):
Classification['precheck'] {
  const { result, feature_head, deployment_id, catalog_sha256, pair } = row;
  requireThat(feature_head === binding.observed.feature_head && deployment_id === binding.observed.deployment_id &&
    catalog_sha256 === binding.observed.catalog_sha256 && row.subject_sha256 === subjectSha &&
    Number.isFinite(Date.parse(row.observed_at)) && result.schema_version === POSTCHECK_SQL_IDENTITY &&
    result.identity_green === true && result.subject_label === SUBJECT_LABEL &&
    result.overall_predicate === true && Array.isArray(result.failed_flags) && result.failed_flags.length === 0 &&
    Array.isArray(result.unknown_flags) && result.unknown_flags.length === 0);
  const segments = result.unrelated_audited_surface.segments.map(({ segment_digest_sql, ...segment }) => {
    requireThat(/^[a-f0-9]{32}$/.test(segment_digest_sql));
    return { ...segment, segment_sha256: canonicalSha256({
      row_count: segment.row_count, segment_digest_sql, segment_id: segment.segment_id,
    }) };
  });
  const digest = buildUnrelatedSurfaceDigest(segments);
  requireThat(digest === result.unrelated_audited_surface.digest_sha256);
  return {
    feature_head, deployment_id, catalog_sha256, pair, binding_sha256: frozenDigest, subject_sha256: subjectSha,
    precheck_sha256: precheckDigest, legacy_precheck_sha256: legacyDigest,
    legacy: {
      scenario_mode: result.scenario_mode, overall_predicate: result.overall_predicate,
      failed_flags: result.failed_flags, unknown_flags: result.unknown_flags, event_watermark: result.event_watermark,
      unrelated_surface_registry: result.unrelated_surface_registry,
      unrelated_audited_surface: { digest_sha256: digest, segments }, postdelete: result.postdelete,
    },
  };
}

function preparePrecheck(binding: BindingFile, subjectSha: string, row: SqlRow): Evidence {
  const precheck = fromSqlRow(binding, subjectSha, row, '', null);
  const { result } = row;
  const failed = buildFailedFulfillmentBundle(result.failed_fulfillments.sorted_uuid_list);
  const list = failed.sorted_uuid_list;
  requireThat(failed.count === result.failed_fulfillments.count &&
    createHash('md5').update(list.length ? list.join('|') : 'EMPTY_SET').digest('hex') === result.failed_fulfillments.digest_sql_md5 &&
    Object.keys(result.target_baseline_counts).length === 6 &&
    ['entitlements', 'one_time_fulfillments', 'consult_threads', 'reply_sessions', 'dtr_guest_drafts', 'dtr_report_snapshots']
      .every(key => Number.isSafeInteger(result.target_baseline_counts[key]) && result.target_baseline_counts[key] >= 0));
  const legacyPrecheck: Evidence['legacyPrecheck'] = {
    schema_version: PRECHECK_EVIDENCE_SCHEMA_VERSION, subject_label: SUBJECT_LABEL,
    final_pushed_head: row.feature_head, deployment_identity: row.deployment_id, migration_identity: MIGRATION_IDENTITY,
    migration_sha256: migrationSha(), postapply_catalog_identity: row.catalog_sha256, generated_at: row.observed_at,
    event_watermark: result.event_watermark, target_baseline_counts: result.target_baseline_counts,
    failed_fulfillments: failed, unrelated_surface_registry: result.unrelated_surface_registry,
    unrelated_segments: precheck.legacy.unrelated_audited_surface.segments,
    unrelated_audited_surface_sha256: result.unrelated_audited_surface.digest_sha256,
  };
  return { legacyPrecheck, precheck: { ...precheck, legacy_precheck_sha256: canonicalSha256(legacyPrecheck) } };
}

function prepareClosure(binding: BindingFile, subjectSha: string, evidence: Evidence, precheckDigest: string,
  row: SqlRow, delivery: HumanDelivery) {
  const postcheck = fromSqlRow(binding, subjectSha, row, canonicalSha256(evidence.legacyPrecheck), precheckDigest);
  const eventCount = postcheck.legacy.event_watermark.correlated_user_deleted_count;
  // clerk_webhook_events is the deletion ledger. Its succeeded status is written after RPC verification.
  const rpcCount = postcheck.legacy.postdelete.correlated_succeeded_event_count;
  requireThat(eventCount === 1 && rpcCount === 1 && postcheck.legacy.postdelete.deletion_subject_id_valid &&
    delivery.clerkAction === 'CLERK_DELETE_CONFIRMED' && delivery.transport === 'WEBHOOK_ACCEPTED_EXACT' &&
    delivery.deliveryCount === 1 && delivery.naturalSignedDelivery === true && delivery.humanClerkMarkerPresent === true &&
    delivery.humanTransportMarkerPresent === true);
  const outcome: Outcome = {
    clerkAction: delivery.clerkAction, transport: delivery.transport, deliveryCount: delivery.deliveryCount,
    naturalSignedDelivery: delivery.naturalSignedDelivery, humanClerkMarkerPresent: delivery.humanClerkMarkerPresent,
    humanTransportMarkerPresent: delivery.humanTransportMarkerPresent, manualRpc: delivery.manualRpc,
    manualRepair: delivery.manualRepair, syntheticWebhook: delivery.syntheticWebhook, replay: delivery.replay, retry: delivery.retry,
    dbEvidence: { event_row_count: eventCount, deletion_ledger_row_count: eventCount, rpc_success_count: rpcCount,
      duplicate_event: eventCount > 1, duplicate_ledger: eventCount > 1, partial_unknown_state: false },
  };
  return { postcheck, outcome };
}

type PrivateInput = {
  subjectId: string;
  verifiedDevelopmentSubjectId: string;
  connectionConfig?: Buffer;
  expiresAt?: string;
};

async function run(command: string, input: PrivateInput) {
  verifyCustody();
  const binding = checkedBinding();
  const { subjectId, verifiedDevelopmentSubjectId } = input;
  requireThat(typeof subjectId === 'string' && subjectId === verifiedDevelopmentSubjectId &&
    /^user_[A-Za-z0-9]+$/.test(subjectId));
  deriveUserRefHash(subjectId);
  const subjectSha = createHash('sha256').update(subjectId).digest('hex');
  const now = new Date();
  const evidence = ['issue-delete', 'consume-delete', 'postcheck-sql', 'classify'].includes(command)
    ? readPrivate<Evidence>(prefix + '.precheck.json') : undefined;
  const approvalHolds = (approval: PairP5SignedApproval, purpose: PairP5SingleUseApproval['purpose'],
    precheck: string | null, at = now) =>
    pairP5SingleUseApprovalHolds(approval, purpose, frozenDigest, subjectSha, precheck, at);

  if (command !== 'issue-seed' && command !== 'seed') {
    const ack = readPrivate<{ subject_sha256: string }>(seedAckName);
    requireThat(ack.subject_sha256 === subjectSha);
  }

  if (command === 'issue-seed' || command === 'issue-delete') {
    const purpose = command === 'issue-seed' ? 'FIXTURE_SEED' : 'DELETE';
    if (purpose === 'DELETE') requireThat(evidence);
    requireThat(typeof input.expiresAt === 'string');
    const expires = new Date(input.expiresAt);
    requireThat(now < expires);
    const precheck = evidence && purpose === 'DELETE' ? observation(binding, subjectSha, evidence) : null;
    const approval: PairP5SingleUseApproval = {
      purpose, subject_label: PAIR_P5_DELETION_SUBJECT, binding_sha256: frozenDigest, subject_sha256: subjectSha,
      precheck_sha256: precheck, issued_at: now.toISOString(), expires_at: expires.toISOString(),
      single_use: true, consumed: false,
    };
    const envelope = { approval, approval_sha256: canonicalSha256(approval), signature: signPayload('approval', approval) };
    requireThat(!approvalHolds(envelope, purpose, precheck).length);
    savePrivate(purpose === 'FIXTURE_SEED' ? seedName : deleteName, canonicalJson(envelope));
    return 'APPROVAL_SAVED';
  }

  if (command === 'seed') {
    const approval = readPrivate<PairP5SignedApproval>(seedName);
    const connectionConfig = input.connectionConfig;
    requireThat(!approvalHolds(approval, 'FIXTURE_SEED', null).length && connectionConfig &&
      parseSecureStdinConnectionConfig(connectionConfig).ok);
    try {
      // The existing helper owns exclusive consumption, transport and definitive-ACK validation.
      const result = await seedAuthorizedPairP5Fixture({ ...binding, approval, verifiedDevelopmentSubjectId, subjectId,
        connectionConfig });
      if (!result.ok) throw new SafeHold(result.failed_flags);
    } finally { connectionConfig.fill(0); }
    savePrivate(seedAckName, canonicalJson({ subject_sha256: subjectSha, approval_sha256: approval.approval_sha256 }));
    return 'SEED_CONFIRMED';
  }

  if (command === 'import-precheck') {
    const row = readPrivate<SqlRow>(prefix + '.precheck-result.json');
    const prepared = preparePrecheck(binding, subjectSha, row);
    observation(binding, subjectSha, prepared);
    savePrivate(prefix + '.precheck.json', canonicalJson(prepared));
    return 'PRECHECK_VALIDATED';
  }

  if (command === 'precheck-sql' || command === 'postcheck-sql') {
    const post = command === 'postcheck-sql';
    if (post) {
      requireThat(evidence);
      const approval = readPrivate<PairP5SignedApproval>(deleteName);
      const marker = readPrivate<{ consumed_at: string; approval_sha256: string }>(markerName);
      requireThat(marker.approval_sha256 === approval.approval_sha256 &&
        !approvalHolds(approval, 'DELETE', observation(binding, subjectSha, evidence), new Date(marker.consumed_at)).length);
    }
    const sql = generatePairP5DeletionSqlPackage({
      mode: post ? 'INTEGRATED_PREVIEW_DELETION_CLOSURE' : 'PRE_DELETE_DEPLOYMENT_SUBJECT',
      rawClerkUserId: subjectId, bindingSha256: frozenDigest, finalPushedHead: binding.observed.feature_head,
      deploymentIdentity: binding.observed.deployment_id, postapplyCatalogIdentity: binding.observed.catalog_sha256,
      migrationIdentity: MIGRATION_IDENTITY, migrationSha256: migrationSha(),
      sqlTemplate: readFileSync(new URL('scripts/sql/preview/m55_preview_post_remediation_deletion_smoke_postcheck.sql', root), 'utf8'),
      ...(post && { precheckEvidence: evidence?.legacyPrecheck, pairPrecheck: evidence?.precheck }),
    });
    savePrivate(prefix + '.' + command + '.sql', formatSqlResult(sql));
    return 'PRIVATE_SQL_SAVED';
  }

  requireThat(evidence);
  const precheck = observation(binding, subjectSha, evidence);
  const approval = readPrivate<PairP5SignedApproval>(deleteName);
  if (command === 'consume-delete') {
    requireThat(!approvalHolds(approval, 'DELETE', precheck).length);
    savePrivate(markerName, canonicalJson({ approval_sha256: approval.approval_sha256, consumed_at: now.toISOString() }));
    return 'DELETE_CONSUMPTION_RECORDED';
  }

  requireThat(command === 'classify' && now < new Date(approval.approval.expires_at));
  const row = readPrivate<SqlRow>(prefix + '.postcheck-result.json');
  const delivery = readPrivate<HumanDelivery>(prefix + '.delivery.json');
  const closure = prepareClosure(binding, subjectSha, evidence, precheck, row, delivery);
  const marker = readPrivate<{ consumed_at: string; approval_sha256: string }>(markerName);
  requireThat(marker.approval_sha256 === approval.approval_sha256 &&
    !approvalHolds(approval, 'DELETE', precheck, new Date(marker.consumed_at)).length);
  const postcheck = observation(binding, subjectSha, evidence, closure.postcheck);
  const {
    clerkAction, transport, deliveryCount, naturalSignedDelivery, dbEvidence, humanClerkMarkerPresent,
    humanTransportMarkerPresent, manualRpc, manualRepair, syntheticWebhook, replay, retry,
  } = closure.outcome;
  requireThat(manualRpc === false && manualRepair === false && syntheticWebhook === false &&
    replay === false && retry === false);
  const outcome: Outcome = {
    clerkAction, transport, deliveryCount, naturalSignedDelivery, dbEvidence, humanClerkMarkerPresent,
    humanTransportMarkerPresent, manualRpc, manualRepair, syntheticWebhook, replay, retry,
  };
  const receipt: PairP5DeletionConsumption = {
    purpose: 'DELETE', approval_sha256: approval.approval_sha256, consumed: true, consumed_at: marker.consumed_at,
    observed_at: new Date(row.observed_at).toISOString(), postcheck_sha256: postcheck, outcome_sha256: canonicalSha256(outcome),
  };
  const consumption = { receipt, signature: signPayload('consumption', receipt) };
  requireThat(!pairP5DeletionConsumptionHolds(consumption, approval, postcheck, receipt.outcome_sha256, now).length);
  const result = classifyPairP5DeletionEvidence({
    ...outcome, approved: binding.approved, observed: binding.observed,
    precheck: evidence.precheck, legacyPrecheck: evidence.legacyPrecheck,
    approval, consumption, postcheck: closure.postcheck, now,
  });
  requireThat(result.classification === 'PAIR_P5_PREVIEW_DELETION_GREEN' && !result.failed_flags.length);
  savePrivate(prefix + '.delete-receipt.json', canonicalJson(consumption));
  return result.classification;
}

async function main() {
  const [command, confirmation, ...extra] = process.argv.slice(2);
  if (!command && !confirmation) {
    console.log('DRY_RUN_NO_OPERATION');
    return;
  }
  requireThat(extra.length === 1 && confirmation === '--human-authorized' &&
    ['verify-local', 'issue-seed', 'seed', 'precheck-sql', 'import-precheck', 'issue-delete', 'consume-delete', 'postcheck-sql', 'classify'].includes(command));
  const [reviewedSha] = extra;
  requireThat(typeof reviewedSha === 'string' && /^[a-f0-9]{64}$/.test(reviewedSha) &&
    createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex') === reviewedSha);
  if (command === 'verify-local') {
    verifyCustody();
    checkedBinding();
    console.log('LOCAL_BINDING_VERIFIED');
    return;
  }
  requireThat(command !== 'seed' || process.stdin.isTTY);
  const bytes = process.stdin.isTTY ? readHidden('Private metadata JSON (finish with Ctrl-D)') : await readBoundedStdinBytesOnce();
  let config: Buffer | undefined;
  try {
    requireThat(bytes.length > 0);
    const metadata = JSON.parse(bytes.toString('utf8'));
    requireThat(metadata && Object.keys(metadata).every(key =>
      ['subjectId', 'verifiedDevelopmentSubjectId', 'expiresAt'].includes(key)));
    if (command === 'seed') config = readHidden('Original connection-config JSON (finish with Ctrl-D)');
    console.log(await run(command, { ...metadata, connectionConfig: config }));
  } finally { bytes.fill(0); config?.fill(0); }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(error => { console.error(error instanceof SafeHold ? error.codes.join(' ') : 'HOLD_PAIR_P5_HUMAN_LOCAL'); process.exitCode = 1; });
}

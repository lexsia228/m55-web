import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { spawnSync } from 'node:child_process';
import { createPrivateKey, sign } from 'node:crypto';
import { generatePairP5HumanAttestationTestKeyMaterialForTestsOnly } from '../../lib/m55/previewRemoteApply/pairP5HumanPreviewUiAttestation.ts';
import { join } from 'node:path';
import {
  APPROVED_CORRELATION_MIGRATION_IDENTITY,
  APPROVED_FEATURE_HEAD,
  APPROVED_POSTCHECK_IDENTITY,
  EXPECTED_BASE_FEATURE_HEAD,
  EXTERNAL_AUTHORITY_REQUIRED,
  parseSqlMutationKeywords,
  sqlHasSingleTopLevelSelect,
  sqlModeCount,
  validatePreviewDeletionExternalAuthority,
} from './m55_preview_post_remediation_deletion_authority.ts';
import {
  PreviewPostRemediationDeletionSmokeHarness,
  SUBJECT_LABEL,
  sqlPostcheckModeCount,
} from './m55_preview_post_remediation_deletion_smoke.ts';
import {
  EXTERNAL_AUTHORITY_SCHEMA_VERSION,
  EXPECTED_BASE_HEAD,
  MIGRATION_IDENTITY,
  M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_BINDING,
  M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_V1,
  POSTCHECK_SQL_IDENTITY,
  PRECHECK_EVIDENCE_SCHEMA_VERSION,
  buildFailedFulfillmentBundle,
  buildUnrelatedSurfaceDigest,
  canonicalJson,
  canonicalSha256,
  deriveUserRefHash,
  generatePreviewSqlPackage,
  sha256Hex,
  validateExternalAuthority,
  validatePrecheckEvidence,
  type ExternalDeletionAuthority,
  type PrecheckEvidence,
  type UnrelatedSegment,
} from './m55_preview_deletion_evidence_chain.ts';

const ROOT = process.cwd();
const SQL_PATH = join(ROOT, 'scripts/sql/preview/m55_preview_post_remediation_deletion_smoke_postcheck.sql');
const MIGRATION_PATH = join(ROOT, 'supabase/migrations/20260617000001_m55_clerk_webhook_user_ref_hash_v1.sql');
const RUNBOOK_PATH = join(ROOT, 'docs/planning/m55_preview_post_remediation_deletion_smoke_human_runbook.md');
const AUTHORITY_PATH = join(ROOT, 'scripts/preview/m55_preview_post_remediation_deletion_authority.ts');
const ORCHESTRATOR_PATH = join(ROOT, 'scripts/preview/m55_preview_post_remediation_deletion_smoke.ts');
const HELPER_PATH = join(ROOT, 'scripts/preview/m55_preview_deletion_evidence_chain.ts');

const EMPTY_SEGMENT_DIGEST_SQL = 'beaf7711345d6d299ecedc43e53111d7';
const PRECHECK_EMPTY_UNRELATED_SURFACE_SHA256 =
  'c5c6b420608e6193614480387ca0c33eb9a6bc202a6626beb882f8d5c87953f7';

function compactSegmentInnerJson(row_count: number, segment_digest_sql: string, segment_id: string) {
  return `{"row_count":${row_count},"segment_digest_sql":"${segment_digest_sql}","segment_id":"${segment_id}"}`;
}

function compactSqlEvidenceSegment(
  contract: (typeof M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_V1.segments)[number],
  row_count: number,
  segment_digest_sql: string,
) {
  const inner_sha = sha256Hex(compactSegmentInnerJson(row_count, segment_digest_sql, contract.segment_id));
  switch (contract.segment_id) {
    case 'stripe_events_all_v1':
      return `{"audited_columns":["event_id","event_type","received_at"],"authorized_change_policy_id":"none_v1","canonical_encoding_version":"ordered_jsonb_build_array_v1","empty_set_representation":"EMPTY_SET","post_delete_exclusion_policy_id":"exclude_none_v1","pre_delete_exclusion_policy_id":"exclude_none_v1","relation":"public.stripe_events","relation_name":"stripe_events","row_count":${row_count},"schema_name":"public","segment_id":"stripe_events_all_v1","segment_schema_version":"stripe_events_v1","segment_sha256":"${inner_sha}","sort_key_columns":["event_id"]}`;
    case 'stripe_processed_events_all_v1':
      return `{"audited_columns":["stripe_event_id","processed_at"],"authorized_change_policy_id":"none_v1","canonical_encoding_version":"ordered_jsonb_build_array_v1","empty_set_representation":"EMPTY_SET","post_delete_exclusion_policy_id":"exclude_none_v1","pre_delete_exclusion_policy_id":"exclude_none_v1","relation":"public.stripe_processed_events","relation_name":"stripe_processed_events","row_count":${row_count},"schema_name":"public","segment_id":"stripe_processed_events_all_v1","segment_schema_version":"stripe_processed_events_v1","segment_sha256":"${inner_sha}","sort_key_columns":["stripe_event_id"]}`;
    case 'clerk_webhook_events_excluding_subject_v1':
      return `{"audited_columns":["event_type","status","error_code"],"authorized_change_policy_id":"expected_subject_event_only_v1","canonical_encoding_version":"ordered_jsonb_build_array_v1","empty_set_representation":"EMPTY_SET","post_delete_exclusion_policy_id":"exclude_subject_user_ref_hash_v1","pre_delete_exclusion_policy_id":"exclude_subject_user_ref_hash_v1","relation":"public.clerk_webhook_events","relation_name":"clerk_webhook_events","row_count":${row_count},"schema_name":"public","segment_id":"clerk_webhook_events_excluding_subject_v1","segment_schema_version":"clerk_webhook_events_excluding_subject_v1","segment_sha256":"${inner_sha}","sort_key_columns":["created_at","event_type"]}`;
    case 'failed_fulfillments_excluding_bound_v1':
      return `{"audited_columns":["id","failure_reason","created_at"],"authorized_change_policy_id":"scrub_bound_failed_fulfillments_only_v1","canonical_encoding_version":"ordered_jsonb_build_array_v1","empty_set_representation":"EMPTY_SET","post_delete_exclusion_policy_id":"exclude_bound_failed_fulfillment_ids_v1","pre_delete_exclusion_policy_id":"exclude_bound_failed_fulfillment_ids_v1","relation":"public.failed_fulfillments","relation_name":"failed_fulfillments","row_count":${row_count},"schema_name":"public","segment_id":"failed_fulfillments_excluding_bound_v1","segment_schema_version":"failed_fulfillments_excluding_bound_v1","segment_sha256":"${inner_sha}","sort_key_columns":["id"]}`;
    default:
      throw new Error('unknown_segment');
  }
}

function compactSqlUnrelatedSurfaceDigest(
  segments: { segment_id: string; row_count: number; segment_digest_sql: string }[],
) {
  const parts = M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_V1.segments.map((contract) => {
    const seg = segments.find((item) => item.segment_id === contract.segment_id);
    if (!seg) throw new Error('missing_segment');
    return compactSqlEvidenceSegment(contract, seg.row_count, seg.segment_digest_sql);
  });
  return sha256Hex(`[${parts.join(',')}]`);
}

function mapSqlSegmentsForTest(
  sqlSegments: { segment_id: string; row_count: number; segment_digest_sql: string }[],
): UnrelatedSegment[] {
  return M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_V1.segments.map((contract) => {
    const segment = sqlSegments.find((item) => item.segment_id === contract.segment_id);
    if (!segment) throw new Error('missing_segment');
    const segment_sha256 = sha256Hex(
      canonicalJson({
        segment_id: contract.segment_id,
        row_count: segment.row_count,
        segment_digest_sql: segment.segment_digest_sql,
      }),
    );
    return { ...contract, row_count: segment.row_count, segment_sha256 };
  });
}

function emptySqlSegments() {
  return M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_V1.segments.map((contract) => ({
    segment_id: contract.segment_id,
    row_count: 0,
    segment_digest_sql: EMPTY_SEGMENT_DIGEST_SQL,
  }));
}

const DEPLOYMENT_ID = 'dpl_POST_PUSH_READY_123456789';
const FINAL_HEAD = 'f'.repeat(40);
const MIGRATION_SHA = 'a'.repeat(64);
const CATALOG_IDENTITY = 'postapply-catalog-identity-94c4fe9a';

function segments(): UnrelatedSegment[] {
  return M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_V1.segments.map((segment, idx) => ({
    ...segment,
    row_count: idx,
    segment_sha256: String(idx + 1).repeat(64),
  }));
}

function evidence(overrides: Partial<PrecheckEvidence> = {}): PrecheckEvidence {
  const ff = buildFailedFulfillmentBundle(['00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001']);
  const unrelated_segments = segments();
  return {
    schema_version: PRECHECK_EVIDENCE_SCHEMA_VERSION,
    subject_label: SUBJECT_LABEL,
    final_pushed_head: FINAL_HEAD,
    deployment_identity: DEPLOYMENT_ID,
    migration_identity: MIGRATION_IDENTITY,
    migration_sha256: MIGRATION_SHA,
    postapply_catalog_identity: CATALOG_IDENTITY,
    generated_at: '2026-06-17T00:00:00.000Z',
    event_watermark: { correlated_user_deleted_count: 0, max_created_at: null },
    target_baseline_counts: { entitlements: 0, one_time_fulfillments: 0 },
    failed_fulfillments: ff,
    unrelated_surface_registry: M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_BINDING,
    unrelated_segments,
    unrelated_audited_surface_sha256: buildUnrelatedSurfaceDigest(unrelated_segments),
    ...overrides,
  };
}

function authority(precheckSha: string, overrides: Partial<ExternalDeletionAuthority> = {}): ExternalDeletionAuthority {
  return {
    schema_version: EXTERNAL_AUTHORITY_SCHEMA_VERSION,
    final_pushed_head: FINAL_HEAD,
    deployment_id: DEPLOYMENT_ID,
    deployment_commit: FINAL_HEAD,
    deployment_ready: true,
    branch_alias_current: true,
    production_binding: false,
    migration_identity: MIGRATION_IDENTITY,
    migration_sha256: MIGRATION_SHA,
    postapply_catalog_identity: CATALOG_IDENTITY,
    preview_binding_confirmations: {
      vercel_preview_deployment_exact: true,
      supabase_preview_binding_exact: true,
      clerk_development_instance_exact: true,
      clerk_development_endpoint_exact: true,
      signing_secret_preview_scope_exact: true,
      webhook_url_exact: true,
      webhook_route_exact: true,
    },
    subject_label: SUBJECT_LABEL,
    precreated: true,
    precheck_evidence_sha256: precheckSha,
    issued_at: '2026-06-17T00:00:00.000Z',
    expires_at: '2026-06-18T00:00:00.000Z',
    single_use: true,
    consumed: false,
    budgets: { subject_create_total: 1, additional_subject_create: 0, delete_action: 1, natural_webhook: 1, replay: 0 },
    ...overrides,
  };
}

describe('hash and evidence chain helper', () => {
  it('derives exact route-compatible hash for UTF-8 input', () => {
    assert.equal(deriveUserRefHash('user_TEST_12345678'), '34df2ff14686520c');
  });

  it('rejects independent invalid raw subject input', () => {
    assert.throws(() => deriveUserRefHash('not-a-clerk-id'), /HOLD_RAW_SUBJECT_INVALID/);
  });

  it('canonical JSON is deterministic regardless of key order', () => {
    assert.equal(canonicalSha256({ b: 1, a: [2, null] }), canonicalSha256({ a: [2, null], b: 1 }));
  });

  it('failed_fulfillments UUID bundle sorts and binds count plus digest', () => {
    const b = buildFailedFulfillmentBundle(['00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001']);
    assert.deepEqual(b.sorted_uuid_list, ['00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002']);
    assert.equal(b.count, 2);
    assert.match(b.digest_sha256, /^[0-9a-f]{64}$/);
  });

  it('zero UUID state is explicit and valid', () => {
    const b = buildFailedFulfillmentBundle([]);
    assert.equal(b.count, 0);
    assert.deepEqual(b.sorted_uuid_list, []);
  });

  it('duplicate UUIDs reject', () => {
    assert.throws(() => buildFailedFulfillmentBundle(['00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001']), /DUPLICATE/);
  });

  it('unrelated segment digest binds relation names and counts', () => {
    assert.match(buildUnrelatedSurfaceDigest(segments()), /^[0-9a-f]{64}$/);
  });

  it('compact SQL digest matches evidence-chain precheck digest for empty unchanged surfaces', () => {
    const sqlSegments = emptySqlSegments();
    const evidenceDigest = buildUnrelatedSurfaceDigest(mapSqlSegmentsForTest(sqlSegments));
    const sqlDigest = compactSqlUnrelatedSurfaceDigest(sqlSegments);
    assert.equal(evidenceDigest, PRECHECK_EMPTY_UNRELATED_SURFACE_SHA256);
    assert.equal(sqlDigest, evidenceDigest);
  });

  it('compact SQL digest changes when unrelated surface segment digest changes', () => {
    const sqlSegments = emptySqlSegments();
    sqlSegments[0] = { ...sqlSegments[0], segment_digest_sql: 'ffffffffffffffffffffffffffffffff' };
    const evidenceDigest = buildUnrelatedSurfaceDigest(mapSqlSegmentsForTest(sqlSegments));
    assert.notEqual(evidenceDigest, PRECHECK_EMPTY_UNRELATED_SURFACE_SHA256);
    assert.notEqual(compactSqlUnrelatedSurfaceDigest(sqlSegments), PRECHECK_EMPTY_UNRELATED_SURFACE_SHA256);
  });

  it('precheck evidence schema validates and produces SHA', () => {
    const result = validatePrecheckEvidence(evidence());
    assert.equal(result.ready, true);
    assert.match(result.sha256 ?? '', /^[0-9a-f]{64}$/);
  });

  it('missing or extra evidence fields reject', () => {
    const e = evidence() as unknown as Record<string, unknown>;
    delete e.generated_at;
    assert.equal(validatePrecheckEvidence(e).ready, false);
    assert.equal(validatePrecheckEvidence({ ...evidence(), extra: true }).ready, false);
  });

  it('tampered UUID count or digest rejects', () => {
    assert.equal(validatePrecheckEvidence(evidence({ failed_fulfillments: { ...evidence().failed_fulfillments, count: 99 } })).ready, false);
    assert.equal(validatePrecheckEvidence(evidence({ failed_fulfillments: { ...evidence().failed_fulfillments, digest_sha256: 'b'.repeat(64) } })).ready, false);
  });

  it('precheck SHA changes on material field changes', () => {
    const a = validatePrecheckEvidence(evidence()).sha256;
    const b = validatePrecheckEvidence(evidence({ deployment_identity: 'dpl_OTHER_READY_123456789' })).sha256;
    assert.notEqual(a, b);
  });

  it('raw subject and hash never serialize into evidence artifacts', () => {
    assert.equal(JSON.stringify(evidence()).includes('user_TEST_12345678'), false);
    assert.equal(JSON.stringify(evidence()).includes(deriveUserRefHash('user_TEST_12345678')), false);
  });

  it('arbitrary relation and columns with recomputed digests reject', () => {
    const arbitrary = [{
      ...segments()[0],
      segment_id: 'made_up_segment',
      relation: 'public.not_approved',
      relation_name: 'not_approved',
      audited_columns: ['made_up'],
      segment_sha256: '9'.repeat(64),
    }];
    const bad = evidence({ unrelated_segments: arbitrary, unrelated_audited_surface_sha256: canonicalSha256(arbitrary) });
    assert.equal(validatePrecheckEvidence(bad).ready, false);
  });

  it('changed relation with recomputed digests rejects', () => {
    const changed = segments();
    changed[0] = { ...changed[0], relation: 'public.other_table', relation_name: 'other_table' };
    assert.equal(validatePrecheckEvidence(evidence({ unrelated_segments: changed, unrelated_audited_surface_sha256: canonicalSha256(changed) })).ready, false);
  });

  it('changed audited column with recomputed digests rejects', () => {
    const changed = segments();
    changed[0] = { ...changed[0], audited_columns: ['event_id', 'event_type', 'wrong_column'] };
    assert.equal(validatePrecheckEvidence(evidence({ unrelated_segments: changed, unrelated_audited_surface_sha256: canonicalSha256(changed) })).ready, false);
  });

  it('reordered audited columns with recomputed digests rejects', () => {
    const changed = segments();
    changed[0] = { ...changed[0], audited_columns: [...changed[0].audited_columns].reverse() };
    assert.equal(validatePrecheckEvidence(evidence({ unrelated_segments: changed, unrelated_audited_surface_sha256: canonicalSha256(changed) })).ready, false);
  });

  it('changed pre-delete exclusion policy rejects', () => {
    const changed = segments();
    changed[0] = { ...changed[0], pre_delete_exclusion_policy_id: 'changed_policy' };
    assert.equal(validatePrecheckEvidence(evidence({ unrelated_segments: changed, unrelated_audited_surface_sha256: canonicalSha256(changed) })).ready, false);
  });

  it('changed post-delete exclusion policy rejects', () => {
    const changed = segments();
    changed[0] = { ...changed[0], post_delete_exclusion_policy_id: 'changed_policy' };
    assert.equal(validatePrecheckEvidence(evidence({ unrelated_segments: changed, unrelated_audited_surface_sha256: canonicalSha256(changed) })).ready, false);
  });

  it('changed encoding version rejects', () => {
    const changed = segments();
    changed[0] = { ...changed[0], canonical_encoding_version: 'ambiguous_concat_v0' };
    assert.equal(validatePrecheckEvidence(evidence({ unrelated_segments: changed, unrelated_audited_surface_sha256: canonicalSha256(changed) })).ready, false);
  });

  it('missing segment rejects', () => {
    const changed = segments().slice(0, -1);
    assert.equal(validatePrecheckEvidence(evidence({ unrelated_segments: changed, unrelated_audited_surface_sha256: canonicalSha256(changed) })).ready, false);
  });

  it('extra segment rejects', () => {
    const changed = [...segments(), { ...segments()[0], segment_id: 'extra_segment_v1' }];
    assert.equal(validatePrecheckEvidence(evidence({ unrelated_segments: changed, unrelated_audited_surface_sha256: canonicalSha256(changed) })).ready, false);
  });

  it('duplicate segment ID rejects', () => {
    const changed = segments();
    changed[1] = { ...changed[1], segment_id: changed[0].segment_id };
    assert.equal(validatePrecheckEvidence(evidence({ unrelated_segments: changed, unrelated_audited_surface_sha256: canonicalSha256(changed) })).ready, false);
  });

  it('unknown segment ID rejects', () => {
    const changed = segments();
    changed[0] = { ...changed[0], segment_id: 'unknown_segment_v1' };
    assert.equal(validatePrecheckEvidence(evidence({ unrelated_segments: changed, unrelated_audited_surface_sha256: canonicalSha256(changed) })).ready, false);
  });

  it('non-canonical segment order rejects', () => {
    const changed = [...segments()].reverse();
    assert.equal(validatePrecheckEvidence(evidence({ unrelated_segments: changed, unrelated_audited_surface_sha256: canonicalSha256(changed) })).ready, false);
  });

  it('wrong registry_id rejects', () => {
    assert.equal(validatePrecheckEvidence(evidence({ unrelated_surface_registry: { ...M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_BINDING, registry_id: 'WRONG_REGISTRY' } })).ready, false);
  });

  it('wrong registry_schema_version rejects', () => {
    assert.equal(validatePrecheckEvidence(evidence({ unrelated_surface_registry: { ...M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_BINDING, registry_schema_version: 'wrong_schema' } })).ready, false);
  });

  it('wrong registry_sha256 rejects', () => {
    assert.equal(validatePrecheckEvidence(evidence({ unrelated_surface_registry: { ...M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_BINDING, registry_sha256: '3'.repeat(64) } })).ready, false);
  });

  it('stripe_events registry binds required core columns without processed_at', () => {
    const stripeEvents = M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_V1.segments[0];
    assert.deepEqual(stripeEvents.audited_columns, ['event_id', 'event_type', 'received_at']);
  });

  it('stripe_processed_events registry binds stripe_event_id without optional event_id', () => {
    const stripeProcessed = M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_V1.segments[1];
    assert.deepEqual(stripeProcessed.sort_key_columns, ['stripe_event_id']);
    assert.deepEqual(stripeProcessed.audited_columns, ['stripe_event_id', 'processed_at']);
    assert.equal(M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_V1.registry_sha256, '834107bbf22b02a5ea12c5c6c089aa683517765948baf6200d7c4dfe518d87ee');
  });

  it('exact immutable registry with valid DB-derived segment results passes', () => {
    assert.equal(validatePrecheckEvidence(evidence()).ready, true);
  });

  it('exact registry canonicalization is deterministic', () => {
    assert.equal(canonicalSha256(M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_V1), canonicalSha256(M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_V1));
  });

  it('any immutable registry change changes registry_sha256', () => {
    const changed = { ...M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_V1, segments: [{ ...M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_V1.segments[0], audited_columns: ['changed'] }] };
    assert.notEqual(canonicalSha256(changed), M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_V1.registry_sha256);
  });

  it('postcheck generation refuses wrong-registry evidence', () => {
    const bad = evidence({ unrelated_surface_registry: { ...M55_PREVIEW_DELETION_UNRELATED_SURFACE_REGISTRY_BINDING, registry_id: 'WRONG_REGISTRY' } });
    assert.throws(() => generatePreviewSqlPackage({ mode: 'POST_DELETE_UNRELATED', rawClerkUserId: 'user_TEST_12345678', finalPushedHead: FINAL_HEAD, deploymentIdentity: DEPLOYMENT_ID, migrationIdentity: MIGRATION_IDENTITY, migrationSha256: MIGRATION_SHA, postapplyCatalogIdentity: CATALOG_IDENTITY, precheckEvidence: bad }), /HOLD_UNRELATED_REGISTRY_ID_MISMATCH/);
  });

  it('raw identity and hash serialization remains absent with registry evidence', () => {
    const serialized = JSON.stringify(evidence());
    assert.equal(serialized.includes('user_TEST_12345678'), false);
    assert.equal(serialized.includes(deriveUserRefHash('user_TEST_12345678')), false);
  });

  it('SQL package generation uses one raw input and does not use psql placeholders', () => {
    const pkg = generatePreviewSqlPackage({ mode: 'PRE_DELETE_DEPLOYMENT_SUBJECT', rawClerkUserId: 'user_TEST_12345678', finalPushedHead: FINAL_HEAD, deploymentIdentity: DEPLOYMENT_ID, migrationIdentity: MIGRATION_IDENTITY, migrationSha256: MIGRATION_SHA, postapplyCatalogIdentity: CATALOG_IDENTITY });
    assert.match(pkg, /SET LOCAL/);
    assert.doesNotMatch(pkg, /:'[A-Za-z0-9_]+/);
  });
});

describe('external authority', () => {
  it('source head is base only, not final self-reference', () => {
    assert.equal(EXPECTED_BASE_HEAD, 'c5cae11010c29fe9f8207bc5891338a723a51a3b');
    assert.equal(APPROVED_FEATURE_HEAD, EXPECTED_BASE_FEATURE_HEAD);
  });

  it('external authority validates when bound to precheck SHA', () => {
    const sha = validatePrecheckEvidence(evidence()).sha256!;
    const result = validateExternalAuthority(authority(sha), { now: new Date('2026-06-17T01:00:00.000Z'), precheckEvidenceSha256: sha, observedFinalHead: FINAL_HEAD, observedDeploymentId: DEPLOYMENT_ID, observedDeploymentCommit: FINAL_HEAD, migrationSha256: MIGRATION_SHA, postapplyCatalogIdentity: CATALOG_IDENTITY });
    assert.equal(result.ready, true);
  });

  it('authority is not ready before matching precheck evidence SHA', () => {
    const sha = validatePrecheckEvidence(evidence()).sha256!;
    const result = validateExternalAuthority(authority('b'.repeat(64)), { now: new Date('2026-06-17T01:00:00.000Z'), precheckEvidenceSha256: sha, observedFinalHead: FINAL_HEAD, observedDeploymentId: DEPLOYMENT_ID, observedDeploymentCommit: FINAL_HEAD, migrationSha256: MIGRATION_SHA, postapplyCatalogIdentity: CATALOG_IDENTITY });
    assert.equal(result.ready, false);
  });

  it('single-use expiry and consumed state fail closed', () => {
    const sha = validatePrecheckEvidence(evidence()).sha256!;
    const result = validatePreviewDeletionExternalAuthority(authority(sha, { consumed: true }), { now: new Date('2026-06-17T01:00:00.000Z'), precheckEvidenceSha256: sha, observedFinalHead: FINAL_HEAD, observedDeploymentId: DEPLOYMENT_ID, observedDeploymentCommit: FINAL_HEAD, migrationSha256: MIGRATION_SHA, postapplyCatalogIdentity: CATALOG_IDENTITY });
    assert.equal(result.ready, false);
  });

  it('deployment commit must match final runtime head', () => {
    const sha = validatePrecheckEvidence(evidence()).sha256!;
    const result = validateExternalAuthority(authority(sha, { deployment_commit: 'e'.repeat(40) }), { now: new Date('2026-06-17T01:00:00.000Z'), precheckEvidenceSha256: sha, observedFinalHead: FINAL_HEAD, observedDeploymentId: DEPLOYMENT_ID, observedDeploymentCommit: 'e'.repeat(40), migrationSha256: MIGRATION_SHA, postapplyCatalogIdentity: CATALOG_IDENTITY });
    assert.equal(result.ready, false);
  });

  it('historical source authority is superseded by external authority requirement', () => {
    assert.equal(EXTERNAL_AUTHORITY_REQUIRED, true);
    assert.equal(APPROVED_CORRELATION_MIGRATION_IDENTITY, MIGRATION_IDENTITY);
    assert.equal(APPROVED_POSTCHECK_IDENTITY, POSTCHECK_SQL_IDENTITY);
  });
});

describe('orchestrator precreated subject and evidence flow', () => {
  it('records safe-label-only precreated subject evidence', () => {
    const h = new PreviewPostRemediationDeletionSmokeHarness();
    h.runS0AuthorityValidation();
    h.runS1PreviewBindingReverify();
    h.recordHumanSubjectPrecreated();
    const s2 = h.evidenceRecord.steps_completed[2] as Record<string, unknown>;
    assert.equal(s2.subject_label, SUBJECT_LABEL);
    assert.equal(s2.precreated, true);
    assert.equal('human_ref' in s2, false);
  });

  it('second creation is structurally blocked after precreated path', () => {
    const h = new PreviewPostRemediationDeletionSmokeHarness();
    h.runS0AuthorityValidation();
    h.runS1PreviewBindingReverify();
    h.recordHumanSubjectPrecreated();
    h.recordHumanSubjectCreation({ label: 'unsafe-second-create', recorded_at: new Date().toISOString() });
    assert.equal(h.irreversibleBudget.subject_create, 1);
    assert.equal(h.evidenceRecord.steps_completed.length, 3);
  });

  it('precheck may proceed after precreated subject', () => {
    const h = new PreviewPostRemediationDeletionSmokeHarness();
    h.runS0AuthorityValidation();
    h.runS1PreviewBindingReverify();
    h.recordHumanSubjectPrecreated();
    h.runS3SafeLabelMapping();
    h.runS4PredeleteReadonlyPrecheck({ deployment_identity_exact: true, subject_exists: true, subject_newly_created: true, historical_reuse_detected: false, real_user_risk: false, target_baseline_captured: true, retained_baseline_captured: true, unrelated_baseline_captured: true, prior_event_absent: true, prior_deletion_ledger_absent: true });
    assert.equal(h.evidenceRecord.verdict, 'GREEN');
  });

  it('deletion authority cannot issue before evidence SHA', () => {
    const h = new PreviewPostRemediationDeletionSmokeHarness();
    assert.equal(h.canIssueDeletionAuthority(), false);
  });

  it('postcheck generation is bound to matching evidence SHA only', () => {
    const h = new PreviewPostRemediationDeletionSmokeHarness();
    const sha = h.recordValidatedPrecheckEvidence(evidence());
    assert.equal(h.canGeneratePostcheckFromBoundEvidence(sha!), true);
    assert.equal(h.canGeneratePostcheckFromBoundEvidence('c'.repeat(64)), false);
  });
});

describe('migration contract', () => {
  const migration = readFileSync(MIGRATION_PATH, 'utf8');

  it('adds nullable user_ref_hash column', () => {
    assert.match(migration, /ADD COLUMN IF NOT EXISTS user_ref_hash text NULL/);
    assert.doesNotMatch(migration, /user_ref_hash text NOT NULL/);
  });

  it('format check is exact 16 lowercase hex or NULL', () => {
    assert.match(migration, /clerk_webhook_events_user_ref_hash_check/);
    assert.match(migration, /user_ref_hash ~ '\^\[0-9a-f\]\{16\}\$'/);
  });

  it('partial non-unique index is exact', () => {
    assert.match(migration, /CREATE INDEX IF NOT EXISTS idx_clerk_webhook_events_user_ref_hash/);
    assert.match(migration, /ON public\.clerk_webhook_events \(user_ref_hash\)/);
    assert.match(migration, /WHERE user_ref_hash IS NOT NULL/);
    assert.doesNotMatch(migration, /CREATE UNIQUE INDEX/);
  });

  it('error code contract preserves values and adds CORRELATION_MISMATCH only', () => {
    for (const code of ['INVALID_PROCESSING_STATE', 'CLEANUP_FAILED', 'VERIFICATION_FAILED', 'CORRELATION_MISMATCH']) assert.match(migration, new RegExp(code));
    assert.match(migration, /error_code IN \(/);
  });

  it('same signature security definer and search path preserved', () => {
    assert.match(migration, /CREATE OR REPLACE FUNCTION public\.m55_account_deletion_process_v1\(\s*p_svix_id text,\s*p_event_type text,\s*p_clerk_user_id text,\s*p_user_ref_hash text\s*\)/s);
    assert.match(migration, /RETURNS jsonb/);
    assert.match(migration, /SECURITY DEFINER/);
    assert.match(migration, /SET search_path = public, pg_temp/);
  });

  it('new rows persist hash', () => {
    assert.match(migration, /user_ref_hash\s*\)\s*VALUES[\s\S]*p_user_ref_hash/);
  });

  it('nonnull mismatch fails before status shortcut', () => {
    const mismatch = migration.indexOf('v_existing_user_ref_hash IS NOT NULL');
    const succeeded = migration.indexOf("IF v_ledger_status = 'succeeded' THEN", mismatch);
    assert.ok(mismatch > 0 && succeeded > mismatch);
    assert.match(migration, /CORRELATION_MISMATCH/);
  });

  it('succeeded mismatch does not overwrite succeeded evidence', () => {
    assert.match(migration, /IF v_ledger_status IS DISTINCT FROM 'succeeded' THEN[\s\S]*status = 'failed'/);
  });

  it('NULL succeeded is legacy transport-only success', () => {
    assert.match(migration, /v_existing_user_ref_hash IS NULL[\s\S]*LEGACY_SUCCEEDED_UNCORRELATED/);
  });

  it('NULL non-succeeded fails closed before retry processing', () => {
    const nullBlock = migration.indexOf('IF v_existing_user_ref_hash IS NULL THEN');
    const failedRetry = migration.indexOf("ELSIF v_ledger_status = 'failed' THEN", nullBlock);
    assert.ok(nullBlock > 0 && failedRetry > nullBlock);
    assert.match(migration.slice(nullBlock, failedRetry), /CORRELATION_MISMATCH/);
  });

  it('route change is not required by migration', () => {
    assert.doesNotMatch(migration, /app\/api\/clerk\/webhook/);
  });
});

describe('SQL static contract', () => {
  const sql = readFileSync(SQL_PATH, 'utf8');

  it('is one top-level SelectStmt-shaped WITH query', () => {
    assert.equal(sqlHasSingleTopLevelSelect(sql), true);
    assert.equal((sql.match(/^SELECT\b/gm) ?? []).length, 1);
  });

  it('has all six modes exactly', () => {
    assert.equal(sqlPostcheckModeCount(sql), 6);
    assert.equal(sqlModeCount(sql), 6);
  });

  it('has no mutation keywords or psql placeholders', () => {
    assert.deepEqual(parseSqlMutationKeywords(sql), []);
    assert.doesNotMatch(sql, /:'[A-Za-z0-9_]+/);
  });

  it('uses correlated event filter, not global total equals one', () => {
    assert.match(sql, /c\.user_ref_hash = fb\.user_ref_hash|c\.user_ref_hash = g\.user_ref_hash|c\.user_ref_hash = fp\.user_ref_hash/);
    assert.doesNotMatch(sql, /global_succeeded_event_count/);
  });

  it('legacy NULL rows never qualify for subject proof', () => {
    assert.match(sql, /user_ref_hash IS NULL/);
    assert.match(sql, /legacy_uncorrelated_succeeded_count/);
    assert.match(sql, /c\.user_ref_hash = fb\.user_ref_hash/);
  });

  it('failed_fulfillments exact UUID proof is present', () => {
    assert.match(sql, /failed_fulfillment_uuid_list/);
    assert.match(sql, /bound_failed_fulfillment_ids/);
    assert.match(sql, /bound_ff_scrubbed_count/);
    assert.doesNotMatch(sql, /global_null/);
  });

  it('unrelated audited surface uses typed json arrays and deterministic order', () => {
    assert.match(sql, /jsonb_build_array/);
    assert.match(sql, /ORDER BY/);
    assert.match(sql, /EMPTY_SET/);
  });

  it('unrelated evidence digest uses compact canonical JSON without jsonb text serialization', () => {
    const block = sql.slice(sql.indexOf('unrelated_evidence AS'), sql.indexOf('), classified AS'));
    assert.doesNotMatch(block, /jsonb_agg\(/);
    assert.doesNotMatch(block, /::text/);
    assert.match(
      block,
      /format\(\s*'\{"row_count":%s,"segment_digest_sql":"%s","segment_id":"%s"\}'/,
    );
    assert.match(block, /unrelated_surface_digest_evidence_chain/);
  });

  it('surface digest output uses digest_sha256 not digest_sql_md5', () => {
    assert.match(sql, /'digest_sha256',unrelated_surface_digest_sql/);
    assert.doesNotMatch(sql, /'digest_sql_md5',unrelated_surface_digest_sql/);
  });

  it('stripe_events segment avoids optional processed_at and uses received_at', () => {
    assert.doesNotMatch(sql, /\bse\.processed_at\b/);
    assert.match(sql, /\bse\.received_at\b/);
    assert.match(sql, /'audited_columns',jsonb_build_array\('event_id','event_type','received_at'\)/);
    const stripeEventsBlock = sql.slice(sql.indexOf('stripe_events_all_v1'), sql.indexOf('stripe_processed_events_all_v1'));
    assert.doesNotMatch(stripeEventsBlock, /\bprocessed_at\b/);
  });

  it('stripe_processed_events segment avoids optional event_id and uses stripe_event_id', () => {
    assert.doesNotMatch(sql, /\bspe\.event_id\b/);
    assert.match(sql, /\bspe\.stripe_event_id\b/);
    assert.match(sql, /'audited_columns',jsonb_build_array\('stripe_event_id','processed_at'\)/);
    const stripeProcessedBlock = sql.slice(sql.indexOf('stripe_processed_events_all_v1'), sql.indexOf('clerk_webhook_events_excluding_subject_v1'));
    assert.doesNotMatch(stripeProcessedBlock, /\bspe\.event_id\b/);
    assert.doesNotMatch(stripeProcessedBlock, /'sort_key_columns',jsonb_build_array\('event_id'\)/);
    assert.match(stripeProcessedBlock, /stripe_event_id/);
  });

  it('stripe_processed_events segment may retain processed_at on spe alias only', () => {
    assert.match(sql, /\bspe\.processed_at\b/);
    const stripeEventsBlock = sql.slice(sql.indexOf('stripe_events_all_v1'), sql.indexOf('stripe_processed_events_all_v1'));
    assert.doesNotMatch(stripeEventsBlock, /\bprocessed_at\b/);
  });

  it('does not output raw or hash as selected fields', () => {
    assert.doesNotMatch(sql, /'raw_subject_token'/);
    assert.doesNotMatch(sql, /'user_ref_hash'/);
    assert.doesNotMatch(sql, /email/);
  });
});

describe('runbook and scope', () => {
  it('single runbook has 18-step sequence and no parallel SSOT', () => {
    const runbook = readFileSync(RUNBOOK_PATH, 'utf8');
    for (let i = 1; i <= 18; i++) assert.match(runbook, new RegExp(`^${i}\\.`, 'm'));
    assert.match(runbook, /only live runbook/);
  });

  it('route and P1-P7 are not changed by this suite', () => {
    const helper = readFileSync(HELPER_PATH, 'utf8');
    assert.match(helper, /deriveUserRefHash/);
    assert.doesNotMatch(readFileSync(AUTHORITY_PATH, 'utf8'), /applyPatchToRoute|modifyWebhookRoute/);
    assert.doesNotMatch(readFileSync(ORCHESTRATOR_PATH, 'utf8'), /\.rpc\s*\(/);
  });

  it('no skip only or todo markers in test source', () => {
    const self = readFileSync(join(ROOT, 'scripts/preview/m55_preview_post_remediation_deletion_smoke.local.test.ts'), 'utf8');
    assert.doesNotMatch(self, /\.only\(/);
    assert.doesNotMatch(self, /\.skip\(/);
    assert.doesNotMatch(self, /\.todo\(/);
  });
});

function pairP5TestSigner() {
  const key = generatePairP5HumanAttestationTestKeyMaterialForTestsOnly('pair-p5-deletion-local-test');
  const privateKey = createPrivateKey({ key: Buffer.from(key.privateKeyPkcs8DerBase64, 'base64'), format: 'der', type: 'pkcs8' });
  return {
    publicKey: key.publicKeySpkiDerBase64,
    signature(purpose: 'approval' | 'consumption', payload: unknown): string {
      return sign(null, Buffer.from(canonicalJson({ domain: `m55-pair-p5-preview-deletion:${purpose}:v1`, payload })),
        privateKey).toString('base64');
    },
  };
}

describe('Pair P5 dedicated deletion delta', () => {
  it('binds the dedicated pre/post evidence, keeps the old subject, and rejects missing proof and forbidden operations', async () => {
    const { pairP5PreviewBindingHolds, PAIR_P5_PREVIEW_ALIAS, PAIR_P5_PREVIEW_WEBHOOK_URL,
      PAIR_P5_PREVIEW_BRANCH, PAIR_P5_PREVIEW_REF } =
      await import('./m55_preview_post_remediation_deletion_authority.ts');
    const { PAIR_P5_DELETION_SUBJECT, PAIR_P5_FIXTURE_COUNT_KEYS, validatePairP5DeletionObservation,
      buildPairP5DeletionObservationSql } = await import('./m55_preview_deletion_evidence_chain.ts');
    const { classifyPairP5DeletionEvidence } = await import('./m55_preview_post_remediation_deletion_smoke.ts');
    assert.equal(SUBJECT_LABEL, 'M55_PREVIEW_DELETE_POST_REMEDIATION_01');
    assert.equal(EXPECTED_BASE_HEAD, 'c5cae11010c29fe9f8207bc5891338a723a51a3b');
    assert.match(readFileSync(RUNBOOK_PATH, 'utf8'), /CLOSED_WITH_LIMITATION \/ NO_REPLAY/u);
    const binding = {
      feature_head: 'a'.repeat(40), deployment_id: 'dpl_test012345', deployment_commit: 'a'.repeat(40),
      deployment_ready: true, vercel_project: 'm55-webv2', environment: 'Preview',
      branch: PAIR_P5_PREVIEW_BRANCH, alias: PAIR_P5_PREVIEW_ALIAS, alias_deployment_id: 'dpl_test012345',
      supabase_ref: PAIR_P5_PREVIEW_REF, clerk_instance_id: 'ins_test', clerk_environment: 'Development',
      clerk_endpoint_id: 'ep_test', webhook_url: PAIR_P5_PREVIEW_WEBHOOK_URL, signing_secret_preview_scope_exact: true,
      supabase_preview_runtime_exact: true, natural_delivery_destination_count: 1,
      production_binding: false, catalog_sha256: 'b'.repeat(64),
    };
    assert.deepEqual(pairP5PreviewBindingHolds(binding, binding), []);
    assert.deepEqual(pairP5PreviewBindingHolds(binding, { ...binding, alias_deployment_id: 'dpl_other000' }),
      ['HOLD_PAIR_P5_PREVIEW_BINDING_DRIFT']);
    for (const wrong of [
      { ...binding, environment: 'Production' }, { ...binding, supabase_ref: 'wrong-project' },
      { ...binding, natural_delivery_destination_count: 2 }, { ...binding, clerk_environment: 'Production' },
    ]) assert.deepEqual(pairP5PreviewBindingHolds(wrong, wrong), ['HOLD_PAIR_P5_PREVIEW_BINDING_INVALID']);
    const bindingSha = canonicalSha256(binding);
    const subject = 'c'.repeat(64);
    const counts = (count: number) =>
      Object.fromEntries(PAIR_P5_FIXTURE_COUNT_KEYS.map(key => [key, count])) as
      Record<(typeof PAIR_P5_FIXTURE_COUNT_KEYS)[number], number>;
    const legacyPrecheck = evidence({
      final_pushed_head: binding.feature_head, deployment_identity: binding.deployment_id,
      postapply_catalog_identity: binding.catalog_sha256, generated_at: '2026-12-09T00:00:00Z',
    });
    const signer = pairP5TestSigner();
    const legacyDb = { correlated_succeeded_event_count: 0, deletion_subject_id_valid: false,
      failed_fulfillment_exact_ids_existing: 0, failed_fulfillment_exact_ids_scrubbed: 0 };
    const pre = {
      feature_head: binding.feature_head, deployment_id: binding.deployment_id, catalog_sha256: binding.catalog_sha256,
      binding_sha256: bindingSha, subject_sha256: subject, precheck_sha256: null,
      legacy_precheck_sha256: canonicalSha256(legacyPrecheck),
      legacy: { scenario_mode: 'PRE_DELETE_DEPLOYMENT_SUBJECT' as const, overall_predicate: true,
        failed_flags: [], unknown_flags: [], event_watermark: { correlated_user_deleted_count: 0, max_created_at: null },
        unrelated_surface_registry: legacyPrecheck.unrelated_surface_registry,
        unrelated_audited_surface: { digest_sha256: legacyPrecheck.unrelated_audited_surface_sha256,
          segments: legacyPrecheck.unrelated_segments }, postdelete: legacyDb },
      pair: { counts: counts(1), exact_graphs: 1, unrelated_sha256: 'e'.repeat(64) },
    };
    const preResult = validatePairP5DeletionObservation(pre, bindingSha, subject, legacyPrecheck);
    assert.ok(preResult.ready && preResult.sha256);
    const post = {
      ...pre, precheck_sha256: preResult.sha256,
      legacy: { ...pre.legacy, scenario_mode: 'INTEGRATED_PREVIEW_DELETION_CLOSURE' as const,
        event_watermark: { correlated_user_deleted_count: 1, max_created_at: '2026-12-09T00:15:00Z' },
        postdelete: { correlated_succeeded_event_count: 1, deletion_subject_id_valid: true,
          failed_fulfillment_exact_ids_existing: legacyPrecheck.failed_fulfillments.count,
          failed_fulfillment_exact_ids_scrubbed: legacyPrecheck.failed_fulfillments.count } },
      pair: { ...pre.pair, counts: counts(0), exact_graphs: 0 },
    };
    const approval = {
      purpose: 'DELETE' as const, subject_label: PAIR_P5_DELETION_SUBJECT, binding_sha256: bindingSha,
      subject_sha256: subject, precheck_sha256: preResult.sha256,
      issued_at: '2026-12-09T00:00:00Z', expires_at: '2026-12-09T01:00:00Z',
      single_use: true as const, consumed: false as const,
    };
    const postResult = validatePairP5DeletionObservation(post, bindingSha, subject, legacyPrecheck, pre);
    assert.ok(postResult.ready && postResult.sha256);
    const outcome = {
      clerkAction: 'CLERK_DELETE_CONFIRMED' as const, transport: 'WEBHOOK_ACCEPTED_EXACT' as const,
      deliveryCount: 1, naturalSignedDelivery: true, humanClerkMarkerPresent: true, humanTransportMarkerPresent: true,
      dbEvidence: { event_row_count: 1, deletion_ledger_row_count: 1, rpc_success_count: 1,
        duplicate_event: false, duplicate_ledger: false, partial_unknown_state: false },
      manualRpc: false, manualRepair: false, syntheticWebhook: false, replay: false, retry: false,
    };
    const consumption = {
      purpose: 'DELETE' as const, approval_sha256: canonicalSha256(approval), consumed: true as const,
      consumed_at: '2026-12-09T00:10:00Z', observed_at: '2026-12-09T00:20:00Z',
      postcheck_sha256: postResult.sha256, outcome_sha256: canonicalSha256(outcome),
    };
    const candidate = {
      approved: binding, observed: binding, precheck: pre, postcheck: post, legacyPrecheck,
      approval: { approval, approval_sha256: canonicalSha256(approval), signature: signer.signature('approval', approval) },
      consumption: { receipt: consumption, signature: signer.signature('consumption', consumption) },
      now: new Date('2026-12-09T00:30:00Z'),
      ...outcome,
    };
    const classify = classifyPairP5DeletionEvidence;
    const synthetic = classify(candidate);
    assert.equal(synthetic.classification, 'HOLD');
    assert.ok(synthetic.failed_flags.includes('HOLD_PAIR_P5_HUMAN_APPROVAL_UNVERIFIED'));
    assert.ok(synthetic.failed_flags.includes('HOLD_PAIR_P5_DELETE_CONSUMPTION_UNVERIFIED'));
    assert.ok(classify({ ...candidate, approval: { ...candidate.approval, approval_sha256: '3'.repeat(64) } })
      .failed_flags.includes('HOLD_PAIR_P5_HUMAN_APPROVAL_UNVERIFIED'));
    assert.ok(classify({ ...candidate, consumption: undefined as never })
      .failed_flags.includes('HOLD_PAIR_P5_DELETE_CONSUMPTION_UNVERIFIED'));
    const mismatched = { ...consumption, approval_sha256: '3'.repeat(64) };
    assert.ok(classify({ ...candidate, consumption: { receipt: mismatched, signature: signer.signature('consumption', mismatched) } })
      .failed_flags.includes('HOLD_PAIR_P5_DELETE_CONSUMPTION_MISMATCH'));
    assert.ok(classify({ ...candidate, legacyPrecheck: { ...legacyPrecheck, generated_at: '2026-12-09T00:01:00Z' } })
      .failed_flags.includes('HOLD_PAIR_P5_LEGACY_PRECHECK_INVALID'));
    for (const op of ['manualRpc', 'manualRepair', 'syntheticWebhook', 'replay', 'retry'] as const) {
      assert.ok(classify({ ...candidate, [op]: true }).failed_flags.includes('HOLD_PAIR_P5_UNAUTHORIZED_OPERATION'));
    }
    assert.equal(classify({ ...candidate, transport: 'WEBHOOK_RESPONSE_AMBIGUOUS' as never }).classification, 'HOLD');
    assert.equal(classify({ ...candidate, deliveryCount: 2 }).classification, 'HOLD');
    for (const invalid of [
      { ...post, precheck_sha256: '2'.repeat(64) },
      { ...post, subject_sha256: '2'.repeat(64) },
      { ...post, pair: { ...post.pair, counts: counts(1) } },
      { ...post, pair: { ...post.pair, unrelated_sha256: '2'.repeat(64) } },
    ]) assert.equal(validatePairP5DeletionObservation(invalid, bindingSha, subject, legacyPrecheck, pre).ready, false);
    assert.equal(validatePairP5DeletionObservation({ ...pre, pair: { ...pre.pair, exact_graphs: 0 } },
      bindingSha, subject, legacyPrecheck).ready, false);
    assert.deepEqual(parseSqlMutationKeywords(buildPairP5DeletionObservationSql(readFileSync(SQL_PATH, 'utf8'))), []);
  });

  it('seeds exactly six owner-linked rows and rolls back on the pinned disposable local database', async () => {
    const { spawnSync } = await import('node:child_process');
    const { randomUUID } = await import('node:crypto');
    const { Client } = await import('pg');
    const { readPairP5FixtureObservationSql, pairP5FixtureObservationMatches, deriveUserRefHash, generatePairP5DeletionSqlPackage } =
      await import('./m55_preview_deletion_evidence_chain.ts');
    const { materializePairP5PostCheckoutPreviewHistory, applyPairP5RecordedMigration } =
      await import('../../lib/m55/previewRemoteApply/pairP5DisposablePgMigrationMaterialization.ts');
    const { isApprovedDockerDesktopEndpoint } = await import('../m55/previewBaselineDisposableRuntime.ts');
    const docker = (args: string[]) => {
      const result = spawnSync('docker', ['--context', 'desktop-linux', ...args], { encoding: 'utf8' });
      assert.equal(result.status, 0, `disposable Docker step failed: ${args[0]}`);
      return result.stdout.trim();
    };
    assert.ok(isApprovedDockerDesktopEndpoint(docker(['context', 'inspect', 'desktop-linux', '--format', '{{.Endpoints.docker.Host}}'])));
    const pinned = 'postgres@sha256:5d11ffb37e58a7c9a2285359e50f7674e216c99b9114e47b0e7f21187c11252c';
    const image = docker(['image', 'inspect', pinned, '--format', '{{.Id}}']);
    const label = `m55-p5-fixture-${randomUUID()}`;
    const container = docker(['run', '--pull=never', '-d', '--name', label, '--label', `m55.pair-fixture=${label}`,
      '--tmpfs', '/var/lib/postgresql/data', '-p', '127.0.0.1:0:5432', '-e', 'POSTGRES_PASSWORD=m55local', pinned]);
    let client: InstanceType<typeof Client> | undefined;
    try {
      const inspect = JSON.parse(docker(['inspect', container]))[0];
      assert.equal(inspect.Id, container);
      assert.equal(inspect.Image, image);
      assert.equal(inspect.Config.Labels['m55.pair-fixture'], label);
      assert.ok(inspect.Mounts.every((mount: { Type: string }) => mount.Type === 'tmpfs'));
      const ports = inspect.NetworkSettings.Ports['5432/tcp'];
      assert.equal(ports.length, 1);
      assert.equal(ports[0].HostIp, '127.0.0.1');
      const port = Number(ports[0].HostPort);
      assert.ok(Number.isInteger(port) && port > 1024 && port <= 65535);
      for (let attempt = 0; ; attempt++) {
        if (spawnSync('docker', ['--context', 'desktop-linux', 'exec', container, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres']).status === 0) break;
        assert.ok(attempt < 50, 'disposable PostgreSQL readiness timeout');
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      client = new Client({ host: '127.0.0.1', port, user: 'postgres', database: 'postgres',
        password: 'm55local', ssl: false, connectionTimeoutMillis: 5000, query_timeout: 30000 });
      await client.connect();
      assert.deepEqual((await client.query('SELECT current_database() AS db, current_user AS role, inet_server_port() AS port')).rows,
        [{ db: 'postgres', role: 'postgres', port: 5432 }]);
      await materializePairP5PostCheckoutPreviewHistory(client, ROOT);
      for (const v of ['20261013110000', '20261030180000', '20261115175500']) {
        await applyPairP5RecordedMigration(client, ROOT, v);
      }
      const seed = readFileSync(join(ROOT, 'scripts/sql/preview/m55_pair_p5_deletion_smoke_fixture_seed.sql'), 'utf8');
      const read = readPairP5FixtureObservationSql(readFileSync(SQL_PATH, 'utf8'));
      const owner = 'user_pairFixtureTarget';
      const control = 'user_pairFixtureControl';
      const ref = 'sbogwyzldjxxouhqtpnq';
      const params = (id: string, observed = id, project = ref) =>
        [id, observed, project, 'M55_PAIR_P5_PREVIEW_DELETE_01', deriveUserRefHash(id)];
      const result = async (id: string) => (await client!.query(read, [id])).rows[0];
      const run = async (values: string[]) => Object.values((await client!.query(seed, values)).rows[0]);
      assert.deepEqual(await run(params(owner, control)), [0, 0, 0, 0, 0, 0]);
      assert.deepEqual(await run(params(owner, owner, 'wrong-preview')), [0, 0, 0, 0, 0, 0]);
      assert.ok(pairP5FixtureObservationMatches(await result(owner), 0));
      await client.query('BEGIN');
      assert.deepEqual(await run(params(control)), [1, 1, 1, 1, 1, 1]);
      await client.query('COMMIT');
      const before = await result(owner);
      await client.query('BEGIN');
      assert.deepEqual(await run(params(owner)), [1, 1, 1, 1, 1, 1]);
      const inside = await result(owner);
      assert.ok(pairP5FixtureObservationMatches(inside, 1));
      assert.equal(inside.unrelated_sha256, before.unrelated_sha256);
      await client.query('ROLLBACK');
      assert.deepEqual(await result(owner), before);

      await client.query('BEGIN');
      // Fail at the last write without changing the persistent catalog.
      await client.query('ALTER TABLE public.compatibility_consult_send_commits ADD CONSTRAINT local_seed_reject CHECK (false) NOT VALID');
      await assert.rejects(client.query(seed, params(owner)), (error: unknown) => (error as { code?: string }).code === '23514');
      await client.query('ROLLBACK');
      assert.deepEqual(await result(owner), before);
      await client.query('BEGIN');
      assert.deepEqual(await run(params(owner)), [1, 1, 1, 1, 1, 1]);
      await client.query('COMMIT');
      assert.deepEqual(await run(params(owner)), [0, 0, 0, 0, 0, 0]);
      assert.ok(pairP5FixtureObservationMatches(await result(owner), 1));
      assert.equal((await result(owner)).unrelated_sha256, before.unrelated_sha256);
      await client.query('BEGIN');
      await client.query('UPDATE public.compatibility_consult_send_commits SET user_id = $2 WHERE user_id = $1', [owner, control]);
      assert.equal(pairP5FixtureObservationMatches(await result(owner), 1), false);
      await client.query('ROLLBACK');
      assert.ok(pairP5FixtureObservationMatches(await result(owner), 1));
      const packageSql = generatePairP5DeletionSqlPackage({
        mode: 'PRE_DELETE_DEPLOYMENT_SUBJECT', rawClerkUserId: owner, finalPushedHead: 'a'.repeat(40),
        deploymentIdentity: 'dpl_fixturetest01', migrationIdentity: MIGRATION_IDENTITY, migrationSha256: 'b'.repeat(64),
        postapplyCatalogIdentity: 'f'.repeat(64), bindingSha256: 'c'.repeat(64),
        sqlTemplate: readFileSync(SQL_PATH, 'utf8'),
      });
      const observations = await client.query(packageSql);
      assert.ok(Array.isArray(observations));
      const observed = observations.find(entry => entry.rows[0]?.pair)?.rows[0];
      assert.ok(pairP5FixtureObservationMatches(observed?.pair, 1));
      assert.equal(observed.feature_head, 'a'.repeat(40));
      assert.equal(observed.deployment_id, 'dpl_fixturetest01');
      assert.equal(observed.catalog_sha256, 'f'.repeat(64));
      console.log('Disposable: pinned image, tmpfs data, 127.0.0.1 dynamic port, isolated catalog; 6-row commit and partial-write rollback verified.');
    } finally {
      try { await client?.end(); } finally {
        docker(['rm', '-f', container]);
        assert.notEqual(spawnSync('docker', ['--context', 'desktop-linux', 'inspect', container]).status, 0);
      }
    }
  });
});

it('Pair P5 operational seed rejects synthetic keys and clients even with the test environment flag', async () => {
  const { FakeExecutionPgClient } = await import('../../lib/m55/previewRemoteApply/remoteExecutionPgTransport.ts');
  const { seedAuthorizedPairP5Fixture } =
    await import('./m55_preview_post_remediation_deletion_smoke.ts');
  const { PAIR_P5_PREVIEW_ALIAS, PAIR_P5_PREVIEW_BRANCH, PAIR_P5_PREVIEW_REF, PAIR_P5_PREVIEW_WEBHOOK_URL } =
    await import('./m55_preview_post_remediation_deletion_authority.ts');
  const { PAIR_P5_DELETION_SUBJECT } = await import('./m55_preview_deletion_evidence_chain.ts');
  const { SESSION_POOLER_HOST, TLS_TRUST_PROFILE } = await import('../../lib/m55/previewRemoteApply/remoteConnectionAuthority.ts');
  const signer = pairP5TestSigner();
  const subjectId = 'user_PairP5SeedMock';
  const binding = {
    feature_head: '1'.repeat(40), deployment_id: 'dpl_fixturemock01', deployment_commit: '1'.repeat(40),
    deployment_ready: true, vercel_project: 'm55-webv2', environment: 'Preview',
    branch: PAIR_P5_PREVIEW_BRANCH, alias: PAIR_P5_PREVIEW_ALIAS, alias_deployment_id: 'dpl_fixturemock01',
    supabase_ref: PAIR_P5_PREVIEW_REF, clerk_instance_id: 'ins_test', clerk_environment: 'Development',
    clerk_endpoint_id: 'ep_test', webhook_url: PAIR_P5_PREVIEW_WEBHOOK_URL, signing_secret_preview_scope_exact: true,
    supabase_preview_runtime_exact: true, natural_delivery_destination_count: 1,
    production_binding: false, catalog_sha256: '2'.repeat(64),
  };
  const approval = {
    purpose: 'FIXTURE_SEED' as const, subject_label: PAIR_P5_DELETION_SUBJECT, binding_sha256: canonicalSha256(binding),
    subject_sha256: sha256Hex(subjectId), precheck_sha256: null,
    issued_at: new Date(Date.now() - 60_000).toISOString(), expires_at: new Date(Date.now() + 60_000).toISOString(),
    single_use: true as const, consumed: false as const,
  };
  const signApproval = (payload: typeof approval) => ({
    approval: payload, approval_sha256: canonicalSha256(payload), signature: signer.signature('approval', payload),
  });
  const input = () => ({
    approved: binding, observed: binding, subjectId, verifiedDevelopmentSubjectId: subjectId,
    approval: signApproval(approval), connectionConfig: Buffer.from('fixture-test-placeholder'),
  });
  const client = new FakeExecutionPgClient({
    host: SESSION_POOLER_HOST, port: 5432, database: 'postgres', user: 'fixture',
    password: 'not-a-credential', sslmode: 'require', tlsCaPem: '',
    tlsTrustProfile: TLS_TRUST_PROFILE, tlsServerName: SESSION_POOLER_HOST, connectionTimeoutMillis: 5000,
  });
  const prior = process.env.NODE_TEST_CONTEXT;
  process.env.NODE_TEST_CONTEXT = 'spoofed-by-caller';
  try {
    const request = { ...input(), testPublicKey: signer.publicKey, clients: [client, client] };
    assert.deepEqual(await seedAuthorizedPairP5Fixture(request), {
      ok: false, failed_flags: ['HOLD_PAIR_P5_HUMAN_APPROVAL_UNVERIFIED'],
    });
    assert.ok(request.connectionConfig.every(byte => byte === 0));
    assert.deepEqual(client.calls, []);
    const expired = signApproval({ ...approval, expires_at: '2026-01-01T00:00:00Z' });
    const denied = await seedAuthorizedPairP5Fixture({ ...input(), approval: expired });
    assert.ok(!denied.ok && denied.failed_flags.includes('HOLD_PAIR_P5_SINGLE_USE_APPROVAL_INVALID'));
    assert.deepEqual(await seedAuthorizedPairP5Fixture({
      ...input(), verifiedDevelopmentSubjectId: 'user_AnotherFixture',
    }), { ok: false, failed_flags: ['HOLD_PAIR_P5_FIXTURE_OWNER_MISMATCH'] });
  } finally {
    if (prior === undefined) delete process.env.NODE_TEST_CONTEXT;
    else process.env.NODE_TEST_CONTEXT = prior;
  }
});

it('Pair P5 modules expose no synthetic authority or seed adapter to non-test consumers', () => {
  const code = `
    import assert from 'node:assert/strict';
    import * as smoke from './scripts/preview/m55_preview_post_remediation_deletion_smoke.ts';
    import * as authority from './scripts/preview/m55_preview_post_remediation_deletion_authority.ts';
    for (const value of [smoke, authority]) {
      assert.ok(Object.keys(value).every(key => !/ForTestsOnly|TestContext|^exercise/i.test(key)));
    }
    assert.equal(authority.verifyPairP5HumanDeletionSignature, undefined);
  `;
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], { env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});

it('Pair P5 isolated seed transport preserves receipt, commit, readback and cleanup checks', async () => {
  const { FakeExecutionPgClient } = await import('../../lib/m55/previewRemoteApply/remoteExecutionPgTransport.ts');
  type SeedOperation = typeof import('./m55_preview_post_remediation_deletion_smoke.ts').seedAuthorizedPairP5Fixture;
  const { PAIR_P5_PREVIEW_ALIAS, PAIR_P5_PREVIEW_BRANCH, PAIR_P5_PREVIEW_REF, PAIR_P5_PREVIEW_WEBHOOK_URL } =
    await import('./m55_preview_post_remediation_deletion_authority.ts');
  const { PAIR_P5_DELETION_SUBJECT, PAIR_P5_FIXTURE_COUNT_KEYS } = await import('./m55_preview_deletion_evidence_chain.ts');
  const { SESSION_POOLER_HOST, TLS_TRUST_PROFILE } = await import('../../lib/m55/previewRemoteApply/remoteConnectionAuthority.ts');
  const signer = pairP5TestSigner();
  const now = Date.now();
  const subjectId = 'user_PairP5SeedMock';
  const binding = {
    feature_head: '1'.repeat(40), deployment_id: 'dpl_fixturemock01', deployment_commit: '1'.repeat(40),
    deployment_ready: true, vercel_project: 'm55-webv2', environment: 'Preview',
    branch: PAIR_P5_PREVIEW_BRANCH, alias: PAIR_P5_PREVIEW_ALIAS, alias_deployment_id: 'dpl_fixturemock01',
    supabase_ref: PAIR_P5_PREVIEW_REF, clerk_instance_id: 'ins_test', clerk_environment: 'Development',
    clerk_endpoint_id: 'ep_test', webhook_url: PAIR_P5_PREVIEW_WEBHOOK_URL, signing_secret_preview_scope_exact: true,
    supabase_preview_runtime_exact: true, natural_delivery_destination_count: 1,
    production_binding: false, catalog_sha256: '2'.repeat(64),
  };
  const approval = {
    purpose: 'FIXTURE_SEED' as const, subject_label: PAIR_P5_DELETION_SUBJECT, binding_sha256: canonicalSha256(binding),
    subject_sha256: sha256Hex(subjectId), precheck_sha256: null,
    issued_at: new Date(now - 60_000).toISOString(), expires_at: new Date(now + 60_000).toISOString(),
    single_use: true as const, consumed: false as const,
  };
  const signApproval = (payload: typeof approval) => ({
    approval: payload, approval_sha256: canonicalSha256(payload), signature: signer.signature('approval', payload),
  });
  const input = () => ({
    approved: binding, observed: binding, subjectId, verifiedDevelopmentSubjectId: subjectId,
    approval: signApproval(approval), connectionConfig: Buffer.from('fixture-test-placeholder'),
  });
  const config = { host: SESSION_POOLER_HOST, port: 5432, database: 'postgres', user: `postgres.${PAIR_P5_PREVIEW_REF}`,
    password: 'not-a-credential', sslmode: 'require' as const, tlsCaPem: '',
    tlsTrustProfile: TLS_TRUST_PROFILE, tlsServerName: SESSION_POOLER_HOST, connectionTimeoutMillis: 5000 };
  const counts = (count: number) => Object.fromEntries(PAIR_P5_FIXTURE_COUNT_KEYS.map(key => [key, count]));
  const row = (n: number, digest = '3'.repeat(64)) => ({
    rows: [{ counts: counts(n), exact_graphs: n, unrelated_sha256: digest }], rowCount: 1,
  });
  const guard = { rows: [{ current_database_name: 'postgres', current_user_name: 'postgres' }], rowCount: 1 };
  const fixture = (options: { rejected?: boolean; badPostcommit?: boolean; ambiguous?: boolean; cleanupFails?: boolean } = {}) => {
    let reads = 0;
    const write = new FakeExecutionPgClient(config, {
      commitResponseClass: options.ambiguous ? 'ACK_UNCERTAIN_OR_MISSING' : 'DEFINITIVE_COMMIT_ACK',
      failRollback: options.cleanupFails,
      queryHandler(sql) {
        if (sql.startsWith('SELECT current_database()')) return guard;
        if (sql.includes('WITH subject AS')) return row(reads++);
        if (sql.includes('INSERT INTO public.compatibility_purchase_contexts')) {
          return { rows: [counts(options.rejected ? 0 : 1)], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      },
    });
    const read = new FakeExecutionPgClient(config, {
      queryHandler: sql => sql.includes('current_database()') ? guard :
        row(1, options.badPostcommit ? '4'.repeat(64) : '3'.repeat(64)),
    });
    if (options.cleanupFails) read.close = async () => { throw new Error('fixture close failure'); };
    return [write, read] as [typeof write, typeof read];
  };
  const root = mkdtempSync(join(tmpdir(), 'm55-p5-seed-mock-'));
  try {
    const context = (name: string, clients = fixture()) => {
      const receiptDir = join(root, name, '.m55-pair-p5-preview-deletion');
      const testHome = join(root, name);
      const repoRequire = createRequire(ORCHESTRATOR_PATH);
      const code = ts.transpileModule(
        readFileSync(ORCHESTRATOR_PATH, 'utf8').replaceAll('import.meta.url', JSON.stringify(pathToFileURL(ORCHESTRATOR_PATH).href)),
        { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
      ).outputText;
      // This isolated TS copy can only use fake transport. The production
      // module has no trust-anchor override and is never patched by this test.
      let nextClient = 0;
      const allowed = new Set([
        'node:fs', 'node:path', './m55_preview_deletion_evidence_chain.ts',
        '../../lib/m55/previewRemoteApply/remoteConnectionAuthority.ts',
      ]);
      const localRequire = (specifier: string) => {
        switch (specifier) {
          case 'node:child_process': return { execFileSync: () => binding.feature_head };
          case 'node:os': return { homedir: () => testHome };
          case '../../lib/m55/previewRemoteApply/remoteExecutionPgTransport.ts':
            return { createDefaultExecutionPgClient: () => {
              const client = clients[nextClient++];
              assert.ok(client instanceof FakeExecutionPgClient);
              return client;
            } };
          case '../../lib/m55/previewRemoteApply/remoteExecutionCredentialAcquirer.ts':
            return { parseSecureStdinConnectionConfig: () => ({ ok: true, secrets: config }) };
          case './m55_preview_post_remediation_deletion_authority.ts':
            return { ...repoRequire(specifier),
              pairP5SingleUseApprovalHolds: (signed: ReturnType<typeof signApproval>) =>
                canonicalSha256(signed.approval) === signed.approval_sha256 &&
                signApproval(signed.approval).signature === signed.signature
                  ? [] : ['HOLD_FIXTURE_TEST_SIGNATURE_INVALID'],
            };
          default:
            assert.ok(allowed.has(specifier), `unexpected fixture dependency ${specifier}`);
            return repoRequire(specifier);
        }
      };
      const exports: { seedAuthorizedPairP5Fixture?: SeedOperation } = {};
      runInNewContext(code, {
        exports, require: localRequire, URL, Buffer, process: { argv: [], getuid: process.getuid },
      });
      assert.ok(exports.seedAuthorizedPairP5Fixture);
      const seed = exports.seedAuthorizedPairP5Fixture;
      const run: SeedOperation = async input => structuredClone(await seed(input));
      return { clients, receiptDir, run };
    };
    const good = context('good');
    assert.deepEqual(await good.run(input()), { ok: true });
    assert.ok(good.clients[0].calls.includes('commit'));
    assert.deepEqual(good.clients[1].calls, ['connect', 'query', 'query', 'close']);
    const receipt = JSON.parse(readFileSync(join(good.receiptDir, sha256Hex(subjectId)), 'utf8'));
    assert.equal(receipt.consumed, true);
    assert.equal(receipt.approval_sha256, signApproval(approval).approval_sha256);
    const retry = context('good');
    assert.deepEqual(await retry.run(input()),
      { ok: false, failed_flags: ['HOLD_PAIR_P5_FIXTURE_ONE_SHOT_UNAVAILABLE'] });
    assert.deepEqual(retry.clients[0].calls, []);

    const ambiguous = context('ambiguous', fixture({ ambiguous: true }));
    assert.deepEqual(await ambiguous.run(input()),
      { ok: false, failed_flags: ['HOLD_PAIR_P5_FIXTURE_COMMIT_UNCONFIRMED'] });
    assert.deepEqual(ambiguous.clients[1].calls, []);
    const changed = context('changed', fixture({ badPostcommit: true, cleanupFails: true }));
    assert.deepEqual(await changed.run(input()), {
      ok: false, failed_flags: ['HOLD_PAIR_P5_FIXTURE_POSTCOMMIT_UNVERIFIED', 'HOLD_PAIR_P5_FIXTURE_CLOSE_UNCONFIRMED'],
    });
    const rejected = context('rejected', fixture({ rejected: true, cleanupFails: true }));
    assert.deepEqual(await rejected.run(input()), {
      ok: false, failed_flags: ['HOLD_PAIR_P5_FIXTURE_SEED_REJECTED', 'HOLD_PAIR_P5_FIXTURE_ROLLBACK_UNCONFIRMED'],
    });
    assert.equal(rejected.clients[0].calls.includes('commit'), false);
    assert.ok(rejected.clients[0].calls.includes('close'));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

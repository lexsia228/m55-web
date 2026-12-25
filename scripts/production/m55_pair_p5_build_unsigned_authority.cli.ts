#!/usr/bin/env node
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

import {
  applyPairP5HumanApprovedCompatibilityCarryforward,
  type ProductionDeploymentMigrationAuthority,
} from './m55_production_deployment_migration_authority.ts';

const [
  prepPath,
  tplPath,
  outPath,
  FEAT,
  MAIN,
  PROD,
  PARENT1,
  PARENT2,
  FINAL_RC_ID,
  P1_VERSION,
  PROD_DEPLOY,
] = process.argv.slice(2);

if (!prepPath || !tplPath || !outPath || !FEAT || !MAIN || !PROD || !P1_VERSION) {
  console.error('usage: prep tpl out feat main prod parent1 parent2 final_rc p1_version prod_deploy');
  process.exit(1);
}

const inheritKeys = [
  'human_approval_phrase_hash',
  'final_rc_gate',
  'final_rc_verdict',
  'final_rc_evidence_identity',
  'preview_deletion_smoke_gate',
  'preview_deletion_smoke_verdict',
  'preview_deletion_smoke_evidence_identity',
  'production_clerk_instance_identity',
] as const;

const prep = JSON.parse(readFileSync(prepPath, 'utf8')) as {
  preparation_ready: boolean;
  failed_flags: string[];
  authority_draft: ProductionDeploymentMigrationAuthority;
};
if (!prep.preparation_ready) {
  console.error(JSON.stringify(prep.failed_flags));
  process.exit(2);
}

const tpl = JSON.parse(readFileSync(tplPath, 'utf8')) as ProductionDeploymentMigrationAuthority & {
  human_approval_phrase_hash: string;
};
if (
  tpl.current_production_deployment_commit !== PROD ||
  tpl.approved_deployment_commit !== PROD
) {
  console.error('template deployment commit mismatch');
  process.exit(3);
}
if (tpl.approved_deployment_identity !== PROD_DEPLOY) {
  console.error('template deployment id mismatch');
  process.exit(7);
}
const phrase = tpl.human_approval_phrase_hash;
if (typeof phrase !== 'string' || !/^[0-9a-f]{64}$/.test(phrase)) {
  console.error('invalid human_approval_phrase_hash');
  process.exit(4);
}

const u: ProductionDeploymentMigrationAuthority = {
  ...prep.authority_draft,
  approved_feature_head: FEAT,
  approved_main_commit: MAIN,
  approved_main_parent_1: PARENT1,
  approved_main_parent_2: PARENT2,
  approved_origin_main_before_merge: PARENT1,
  current_production_deployment_commit: PROD,
  approved_deployment_commit: PROD,
  candidate_main_commit: MAIN,
  consumed: false,
  issued_at: new Date(Date.now()).toISOString(),
  expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
  human_approval_phrase_hash: phrase,
  approved_deployment_identity: PROD_DEPLOY,
  execution_nonce_hash: randomBytes(32).toString('hex'),
  final_rc_gate: 'C0 — Final RC',
  final_rc_verdict: 'CLOSED_GREEN',
  final_rc_evidence_identity: FINAL_RC_ID,
};

for (const k of inheritKeys) {
  const v = tpl[k];
  if (v === undefined || v === '') {
    console.error(`missing inherit ${k}`);
    process.exit(5);
  }
  (u as Record<string, unknown>)[k] = v;
}

if (u.approved_required_apply_versions[0] !== P1_VERSION) {
  console.error('first required version is not P1');
  process.exit(6);
}

const carry = applyPairP5HumanApprovedCompatibilityCarryforward(u, {
  compatibility_classification: tpl.compatibility_classification,
  selected_rollout_order: tpl.selected_rollout_order,
  old_app_new_schema_compatible: tpl.old_app_new_schema_compatible,
  new_app_old_schema_compatible: tpl.new_app_old_schema_compatible,
});
if (!carry.ok) {
  console.error(JSON.stringify(carry.failed_flags));
  process.exit(8);
}

writeFileSync(outPath, `${JSON.stringify(carry.authority, null, 2)}\n`, { mode: 0o600 });
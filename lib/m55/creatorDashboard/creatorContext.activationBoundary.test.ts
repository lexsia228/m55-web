import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

describe('creatorContext / compliance / settlement activation wiring', () => {
  it('creatorContext branches on runtime authority, not missing-schema error classifiers', () => {
    const src = readFileSync(join(root, 'lib/m55/creatorDashboard/creatorContext.ts'), 'utf8');
    assert.match(src, /isR8CreatorCommercialContractRuntimeV1/);
    assert.match(src, /isCreatorReferralClearanceViaRpcV1/);
    assert.match(src, /isCreatorReferralClearanceViaComplianceTableV1/);
    assert.match(src, /isOperatingModelReferralGateMetV1/);
    assert.doesNotMatch(src, /isMissingSchemaObjectErrorV1/);
    assert.doesNotMatch(src, /SCHEMA_ABSENT/);
  });

  it('compliance read selects R7 table or R8 RPC by runtime authority', () => {
    const src = readFileSync(join(root, 'lib/m55/creatorDashboard/dashboardReadModel.ts'), 'utf8');
    assert.match(src, /isR8CreatorCommercialContractRuntimeV1/);
    assert.match(src, /m55_r7_list_owned_compliance_cases_v1/);
    assert.match(src, /\.from\('m55_r5_compliance_cases'\)/);
    assert.doesNotMatch(src, /isMissingSchemaObjectErrorV1/);
  });

  it('settlement returns empty only on pre-activation mode; activated path throws on DB error', () => {
    const src = readFileSync(
      join(root, 'lib/m55/creatorSettlement/r8SettlementPostgresRepository.ts'),
      'utf8',
    );
    assert.match(src, /isR8CreatorCommercialContractRuntimeV1/);
    assert.match(src, /return \[\]/);
    assert.match(src, /if \(error\) throw new SettlementPersistedReadError/);
    assert.doesNotMatch(src, /isMissingSchemaObjectErrorV1/);
  });

  it('operating-model gate has no SCHEMA_ABSENT permit path', () => {
    const src = readFileSync(
      join(root, 'lib/m55/creatorProvider/referralOperatingModelGate.ts'),
      'utf8',
    );
    assert.doesNotMatch(src, /SCHEMA_ABSENT/);
    assert.doesNotMatch(src, /isMissingSchemaObjectErrorV1/);
    assert.match(src, /if \(error \|\| !data\)/);
  });
});

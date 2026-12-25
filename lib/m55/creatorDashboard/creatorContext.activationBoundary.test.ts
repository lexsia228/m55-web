import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

describe('creatorContext / compliance / settlement fail-closed wiring', () => {
  it('creatorContext switches on three-state authority; rejects inconsistent before clearance/OM DB', () => {
    const src = readFileSync(join(root, 'lib/m55/creatorDashboard/creatorContext.ts'), 'utf8');
    assert.match(src, /resolveR8CreatorCommercialContractAuthorityV1/);
    assert.match(src, /FAIL_CLOSED_INCONSISTENT/);
    assert.match(src, /ISOLATED_R8_STRUCTURAL/);
    assert.match(src, /isCreatorReferralClearanceViaRpcV1/);
    assert.doesNotMatch(src, /isCreatorReferralClearanceViaComplianceTableV1/);
    assert.doesNotMatch(src, /\.from\('m55_r5_compliance_cases'\)/);
    assert.match(src, /isOperatingModelReferralGateMetV1/);
    assert.doesNotMatch(src, /isMissingSchemaObjectErrorV1/);
    assert.doesNotMatch(src, /SCHEMA_ABSENT/);

    const capabilityFn = src.slice(src.indexOf('export async function isCreatorReferralCapabilityPermittedV1'));
    const capabilityRejectIdx = capabilityFn.indexOf("authority === 'FAIL_CLOSED_INCONSISTENT'");
    const capabilityRpcCallIdx = capabilityFn.indexOf('return isCreatorReferralClearanceViaRpcV1');
    assert.ok(capabilityRejectIdx >= 0);
    assert.ok(capabilityRejectIdx < capabilityRpcCallIdx);

    const sessionFn = src.slice(src.indexOf('export async function resolveCreatorContextFromSession'));
    const sessionRejectIdx = sessionFn.indexOf("authority === 'FAIL_CLOSED_INCONSISTENT'");
    const sessionProfileDbIdx = sessionFn.indexOf("from('m55_creator_profiles')");
    const sessionOmIdx = sessionFn.indexOf('isOperatingModelReferralGateMetV1');
    assert.ok(sessionRejectIdx >= 0);
    assert.ok(sessionProfileDbIdx > sessionRejectIdx);
    assert.ok(sessionOmIdx > sessionRejectIdx);
  });

  it('compliance rejects inconsistent before getSupabaseAdmin / owned-history RPC', () => {
    const src = readFileSync(join(root, 'lib/m55/creatorDashboard/dashboardReadModel.ts'), 'utf8');
    assert.match(src, /resolveR8CreatorCommercialContractAuthorityV1/);
    assert.match(src, /FAIL_CLOSED_INCONSISTENT/);
    assert.match(src, /m55_r7_list_owned_compliance_cases_v1/);
    assert.doesNotMatch(src, /\.from\('m55_r5_compliance_cases'\)/);
    assert.doesNotMatch(src, /isMissingSchemaObjectErrorV1/);

    const loadFn = src.slice(src.indexOf('export async function loadOwnedComplianceCasesPageV1'));
    const rejectIdx = loadFn.indexOf("authority === 'FAIL_CLOSED_INCONSISTENT'");
    const dbIdx = loadFn.indexOf('const db = (input.getSupabaseAdminFn ?? getSupabaseAdmin)');
    assert.ok(rejectIdx >= 0);
    assert.ok(dbIdx > rejectIdx);
  });

  it('settlement returns empty on pre-activation; rejects inconsistent before getSupabaseAdmin', () => {
    const src = readFileSync(
      join(root, 'lib/m55/creatorSettlement/r8SettlementPostgresRepository.ts'),
      'utf8',
    );
    assert.match(src, /resolveR8CreatorCommercialContractAuthorityV1/);
    assert.match(src, /PRE_ACTIVATION_R7/);
    assert.match(src, /FAIL_CLOSED_INCONSISTENT/);
    assert.match(src, /return \[\]/);
    assert.match(src, /if \(error\) throw new SettlementPersistedReadError/);
    assert.doesNotMatch(src, /isMissingSchemaObjectErrorV1/);

    const listFn = src.slice(src.indexOf('export async function listPersistedSettlementBundlesForCreatorV1'));
    const rejectIdx = listFn.indexOf("authority === 'FAIL_CLOSED_INCONSISTENT'");
    const dbIdx = listFn.indexOf('getSupabaseAdmin');
    assert.ok(rejectIdx >= 0);
    assert.ok(dbIdx > rejectIdx);
  });

  it('onboardingService rejects provider commercial ops before R8 provider DB reads', () => {
    const src = readFileSync(join(root, 'lib/m55/creatorProvider/onboardingService.ts'), 'utf8');
    assert.match(src, /evaluateR8ProviderCommercialOpsGateV1/);
    assert.match(src, /rejectCreatorProviderCommercialSurfaceV1/);
    const webhookFn = src.slice(src.indexOf('export async function attemptProviderSnapshotSyncForWebhookV1'));
    const webhookBodyEnd = webhookFn.indexOf('async function resolveCreatorContactEmail');
    const webhookBody = webhookFn.slice(0, webhookBodyEnd > 0 ? webhookBodyEnd : 1200);
    assert.doesNotMatch(webhookBody, /rejectCreatorProviderCommercialSurfaceV1/);

    const statusFn = src.slice(src.indexOf('export async function buildProviderStatusBundleV1'));
    const gateIdx = statusFn.indexOf('rejectCreatorProviderCommercialSurfaceV1');
    const taxIdx = statusFn.indexOf('loadTaxProfileV1');
    assert.ok(gateIdx >= 0);
    assert.ok(taxIdx > gateIdx);

    const syncFn = src.slice(src.indexOf('export async function syncCreatorProviderSnapshotForSessionV1'));
    const syncGateIdx = syncFn.indexOf('rejectCreatorProviderCommercialSurfaceV1');
    const providerLoadIdx = syncFn.indexOf('loadProviderAccountByEconomicIdentityV1');
    assert.ok(syncGateIdx >= 0);
    assert.ok(providerLoadIdx > syncGateIdx);
  });

  it('operating-model gate has no SCHEMA_ABSENT permit path', () => {
    const src = readFileSync(
      join(root, 'lib/m55/creatorProvider/referralOperatingModelGate.ts'),
      'utf8',
    );
    assert.doesNotMatch(src, /SCHEMA_ABSENT/);
    assert.doesNotMatch(src, /isMissingSchemaObjectErrorV1/);
    assert.match(src, /if \(error \|\| !data\)/);
    assert.match(src, /ISOLATED_R8_STRUCTURAL/);
  });
});

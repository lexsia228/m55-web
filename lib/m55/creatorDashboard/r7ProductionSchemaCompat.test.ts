import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { isMissingSchemaObjectErrorV1 } from './r7ProductionSchemaCompat.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

describe('isMissingSchemaObjectErrorV1', () => {
  it('classifies PostgREST missing function/table codes', () => {
    assert.equal(isMissingSchemaObjectErrorV1({ code: 'PGRST202', message: 'x' }), true);
    assert.equal(isMissingSchemaObjectErrorV1({ code: 'PGRST205', message: 'x' }), true);
    assert.equal(isMissingSchemaObjectErrorV1({ code: '42P01', message: 'relation missing' }), true);
    assert.equal(isMissingSchemaObjectErrorV1({ code: '42883', message: 'function missing' }), true);
  });

  it('classifies common message shapes', () => {
    assert.equal(
      isMissingSchemaObjectErrorV1({
        message: 'Could not find the function public.m55_r5_creator_referral_clearance_v1',
      }),
      true,
    );
    assert.equal(
      isMissingSchemaObjectErrorV1({ message: 'relation "m55_r8_payout_instructions_v1" does not exist' }),
      true,
    );
  });

  it('does not treat ordinary failures as schema-absent', () => {
    assert.equal(isMissingSchemaObjectErrorV1({ code: '42501', message: 'permission denied' }), false);
    assert.equal(isMissingSchemaObjectErrorV1({ code: '57014', message: 'timeout' }), false);
    assert.equal(isMissingSchemaObjectErrorV1(null), false);
  });
});

describe('Production-safe R7 wiring (source contracts)', () => {
  it('creatorContext prefers clearance RPC then falls back to compliance table', () => {
    const src = readFileSync(join(root, 'lib/m55/creatorDashboard/creatorContext.ts'), 'utf8');
    assert.match(src, /\.rpc\('m55_r5_creator_referral_clearance_v1'/);
    assert.match(src, /isMissingSchemaObjectErrorV1/);
    assert.match(src, /\.from\('m55_r5_compliance_cases'\)/);
    assert.match(src, /evaluateOperatingModelReferralGateV1/);
    assert.match(src, /SCHEMA_ABSENT/);
  });

  it('compliance read prefers owned RPC then falls back to table SELECT', () => {
    const src = readFileSync(join(root, 'lib/m55/creatorDashboard/dashboardReadModel.ts'), 'utf8');
    assert.match(src, /\.rpc\('m55_r7_list_owned_compliance_cases_v1'/);
    assert.match(src, /isMissingSchemaObjectErrorV1/);
    assert.match(src, /\.from\('m55_r5_compliance_cases'\)/);
  });

  it('settlement statement treats missing payout tables as empty bundles', () => {
    const src = readFileSync(
      join(root, 'lib/m55/creatorSettlement/r8SettlementPostgresRepository.ts'),
      'utf8',
    );
    assert.match(src, /isMissingSchemaObjectErrorV1\(error\)/);
    assert.match(src, /return \[\]/);
  });

  it('operating-model gate distinguishes SCHEMA_ABSENT from fail-closed EVALUATED', () => {
    const src = readFileSync(
      join(root, 'lib/m55/creatorProvider/referralOperatingModelGate.ts'),
      'utf8',
    );
    assert.match(src, /SCHEMA_ABSENT/);
    assert.match(src, /EVALUATED/);
    assert.match(src, /isMissingSchemaObjectErrorV1/);
  });
});

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  assertIsolatedConnectWebhookMutationPermittedLiveV1,
  isConnectWebhookEventEligibleForSnapshotSyncV1,
  mapConnectWebhookPersistResultToHttpV1,
  parseStripeEventCreatedAtV1,
  parseVerifiedStripeConnectWebhookEventV1,
  resolveProviderStripeWebhookIngressModeV1,
  verifyStripeConnectWebhookSignatureV1,
} from './providerStripeConnectWebhookIngress.ts';

function signStripePayload(secret: string, payload: string, timestamp: number): string {
  const signed = createHmac('sha256', secret).update(`${timestamp}.${payload}`, 'utf8').digest('hex');
  return `t=${timestamp},v1=${signed}`;
}

describe('R8 isolated Stripe Connect webhook ingress', () => {
  it('keeps production ingress disabled', () => {
    assert.equal(
      resolveProviderStripeWebhookIngressModeV1({ VERCEL_ENV: 'production', NODE_ENV: 'production' }),
      'DISABLED',
    );
  });

  it('rejects invalid signatures', () => {
    const result = verifyStripeConnectWebhookSignatureV1({
      rawBody: '{"id":"evt_test"}',
      signatureHeader: 't=1,v1=deadbeef',
      webhookSecret: 'whsec_test_secret',
    });
    assert.equal(result.ok, false);
  });

  it('parses signed v1 connect events separately from v2 core thin events', () => {
    const secret = 'whsec_test_secret';
    const v1Payload = JSON.stringify({
      id: 'evt_v1_account_updated',
      object: 'event',
      type: 'account.updated',
      livemode: false,
      data: { object: { id: 'acct_test1234567890' } },
    });
    const ts = Math.floor(Date.now() / 1000);
    const v1Verified = verifyStripeConnectWebhookSignatureV1({
      rawBody: v1Payload,
      signatureHeader: signStripePayload(secret, v1Payload, ts),
      webhookSecret: secret,
    });
    assert.equal(v1Verified.ok, true);
    if (!v1Verified.ok) return;
    const v1Parsed = parseVerifiedStripeConnectWebhookEventV1(v1Verified.event);
    assert.equal(v1Parsed.ok, true);
    if (!v1Parsed.ok) return;
    assert.equal(v1Parsed.apiGeneration, 'v1_connect');
    assert.equal(v1Parsed.thinEvent, false);

    const v2Parsed = parseVerifiedStripeConnectWebhookEventV1({
      id: 'evt_v2_req',
      type: 'v2.core.account[requirements].updated',
      livemode: false,
      related_object: { id: 'acct_0000000012345678', type: 'v2.core.account' },
      data: { object: {} },
    } as any);
    assert.equal(v2Parsed.ok, true);
    if (!v2Parsed.ok) return;
    assert.equal(v2Parsed.apiGeneration, 'v2_core');
    assert.equal(v2Parsed.thinEvent, true);
    assert.equal(v2Parsed.accountIdSuffix, '12345678');
    assert.equal(v2Parsed.stripeEventId, 'evt_v2_req');

    const nestedOnly = parseVerifiedStripeConnectWebhookEventV1({
      id: 'evt_v2_nested_only',
      type: 'v2.core.account.updated',
      livemode: false,
      data: {
        object: {
          related_object: { id: 'acct_nestedonly123456', type: 'v2.core.account' },
        },
      },
    } as any);
    assert.equal(nestedOnly.ok, false);
    if (!nestedOnly.ok) assert.equal(nestedOnly.reason, 'ACCOUNT_UNRESOLVED');
  });

  it('assertIsolatedConnectWebhookMutationPermittedLiveV1 fails closed on local stack when Docker inspect is unavailable', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url');
    const jwt = `${header}.${payload}.signature`;
    const permit = await assertIsolatedConnectWebhookMutationPermittedLiveV1(
      {
        VERCEL_ENV: 'development',
        NODE_ENV: 'development',
        M55_R8_ISOLATED_STRIPE_CONNECT_WEBHOOK_ENABLED: 'true',
        M55_STRIPE_CONNECT_TESTMODE_ENABLED: 'true',
        M55_R8_STRIPE_CONNECT_WEBHOOK_SECRET: 'whsec_test',
        NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
        SUPABASE_SERVICE_ROLE_KEY: jwt,
        M55_R8_ISOLATED_DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
        M55_R8_ISOLATED_SUPABASE_STACK_PROJECT_ID: 'm55_r8_isolated_stack_20261105',
        M55_R8_ISOLATED_SUPABASE_STACK_DOCKER_NETWORK: 'm55_r8_isolated_net_20261105',
      },
      { inspectLocalStackDockerBindingImpl: async () => null },
    );
    assert.equal(permit.ok, false);
    if (!permit.ok) assert.equal(permit.httpStatus, 503);
  });

  it('does not return HTTP 200 when persistence did not succeed', () => {
    const unbound = mapConnectWebhookPersistResultToHttpV1({ ok: false, reason: 'ACCOUNT_UNBOUND' });
    assert.equal(unbound.status, 503);
    const db = mapConnectWebhookPersistResultToHttpV1({ ok: false, reason: 'DB_UNAVAILABLE' });
    assert.equal(db.status, 503);
    const ok = mapConnectWebhookPersistResultToHttpV1({
      ok: true,
      duplicate: true,
      accountIdSuffix: 'abcd1234',
      eventType: 'v2.core.account.updated',
      apiGeneration: 'v2_core',
      thinEvent: true,
      snapshotSync: { attempted: false, proven: false },
    });
    assert.equal(ok.status, 200);
    assert.equal((ok.body as { persisted?: boolean }).persisted, true);
    assert.equal((ok.body as { snapshotSyncProven?: boolean }).snapshotSyncProven, false);

    const retry = mapConnectWebhookPersistResultToHttpV1({
      ok: true,
      duplicate: false,
      accountIdSuffix: 'abcd1234',
      eventType: 'account.updated',
      apiGeneration: 'v1_connect',
      thinEvent: false,
      snapshotSync: { attempted: true, proven: false, retryable: true },
    });
    assert.equal(retry.status, 503);
    const unproven = mapConnectWebhookPersistResultToHttpV1({
      ok: true,
      duplicate: false,
      accountIdSuffix: 'abcd1234',
      eventType: 'account.updated',
      apiGeneration: 'v1_connect',
      thinEvent: false,
      snapshotSync: { attempted: true, proven: false, retryable: false },
    });
    assert.equal(unproven.status, 503);
    const completedAgain = mapConnectWebhookPersistResultToHttpV1({
      ok: true,
      duplicate: true,
      accountIdSuffix: 'abcd1234',
      eventType: 'account.updated',
      apiGeneration: 'v1_connect',
      thinEvent: false,
      snapshotSync: {
        attempted: true,
        proven: false,
        outcome: 'SYNCED',
        duplicateCompleted: true,
      },
    });
    assert.equal(completedAgain.status, 200);
  });

  it('persists downgrade on capability-down webhook before optional snapshot sync', () => {
    const src = readFileSync(
      join(process.cwd(), 'lib/m55/creatorProvider/providerStripeConnectWebhookService.ts'),
      'utf8',
    );
    assert.match(src, /persistProviderConnectWebhookV1/);
    assert.match(src, /const recordDowngrade = snapshotEligible \|\| normalized.capabilityDowngrade/);
    assert.match(src, /eventCreatedAtUtc: parsed.eventCreatedAtUtc/);
    assert.match(src, /duplicateCompleted/);
  });

  it('classifies account.updated as snapshot-sync eligible', () => {
    const parsed = parseVerifiedStripeConnectWebhookEventV1({
      id: 'evt_eligible',
      type: 'account.updated',
      livemode: false,
      created: 1_700_000_000,
      data: { object: { id: 'acct_eligible12345' } },
    } as any);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(isConnectWebhookEventEligibleForSnapshotSyncV1(parsed), true);
    assert.equal(parsed.eventCreatedAtUtc, '2023-11-14T22:13:20.000Z');
  });

  it('accepts only integer Stripe event.created seconds', () => {
    const now = Date.parse('2026-11-21T00:00:00.000Z');
    assert.equal(parseStripeEventCreatedAtV1(1_700_000_000, now), '2023-11-14T22:13:20.000Z');
    assert.equal(parseStripeEventCreatedAtV1(1_000_000_000, now), '2001-09-09T01:46:40.000Z');
    assert.equal(parseStripeEventCreatedAtV1(999_999_999, now), null);
    assert.equal(parseStripeEventCreatedAtV1(10_000_000_000, now), null);
    assert.equal(parseStripeEventCreatedAtV1(undefined, now), null);
    assert.equal(parseStripeEventCreatedAtV1(null, now), null);
    assert.equal(parseStripeEventCreatedAtV1(1.5, now), null);
    assert.equal(parseStripeEventCreatedAtV1('1700000000', now), null);
    assert.equal(parseStripeEventCreatedAtV1(1_700_000_000_000, now), null);
    assert.equal(parseStripeEventCreatedAtV1(true, now), null);
    assert.equal(parseStripeEventCreatedAtV1({}, now), null);
  });

  it('accepts an official v2 UTC timestamp without changing its milliseconds', () => {
    const now = Date.parse('2026-11-21T00:00:00.000Z');
    const created = '2024-09-26T17:46:22.134Z';
    assert.equal(parseStripeEventCreatedAtV1(created, now), created);
    assert.equal(parseStripeEventCreatedAtV1('2024-02-29T00:00:00.000Z', now), '2024-02-29T00:00:00.000Z');
  });

  it('rejects ambiguous, impossible, or non-Zulu created strings', () => {
    const now = Date.parse('2026-11-21T00:00:00.000Z');
    const rejected = [
      '2024-09-26T17:46:22Z',
      '2024-09-26T17:46:22.13Z',
      '2024-09-26T17:46:22.1340Z',
      '2024-09-26T17:46:22.134',
      '2024-09-26T17:46:22.134+00:00',
      '2024-09-26T17:46:22.134z',
      '2024-09-26 17:46:22.134Z',
      '2023-02-29T00:00:00.000Z',
      '2024-02-31T00:00:00.000Z',
      '2024-13-01T00:00:00.000Z',
      '2024-00-10T00:00:00.000Z',
      '2024-09-26T24:00:00.000Z',
      '2024-09-26T17:46:60.000Z',
      '2001-09-09T01:46:39.999Z',
      '',
    ];
    for (const created of rejected) {
      assert.equal(parseStripeEventCreatedAtV1(created, now), null, created);
    }
  });

  it('keeps the 60 second future skew boundary for v1 and v2', () => {
    const now = Date.parse('2026-11-21T00:00:00.000Z');
    const plus60Seconds = Math.floor(now / 1000) + 60;
    const at60 = new Date(now + 60_000).toISOString();
    const at61 = new Date(now + 61_000).toISOString();
    assert.equal(parseStripeEventCreatedAtV1(plus60Seconds, now), at60);
    assert.equal(parseStripeEventCreatedAtV1(plus60Seconds + 1, now), null);
    assert.equal(parseStripeEventCreatedAtV1(at60, now), at60);
    assert.equal(parseStripeEventCreatedAtV1(at61, now), null);
  });

  it('propagates an official v2 created timestamp into eventCreatedAtUtc', () => {
    const created = '2024-09-26T17:46:22.134Z';
    const parsed = parseVerifiedStripeConnectWebhookEventV1({
      id: 'evt_v2_created',
      type: 'v2.core.account.updated',
      livemode: false,
      created,
      related_object: { id: 'acct_v2created1234', type: 'v2.core.account' },
    } as any);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.thinEvent, true);
    assert.equal(parsed.apiGeneration, 'v2_core');
    assert.equal(parsed.eventCreatedAtUtc, created);
    assert.equal(isConnectWebhookEventEligibleForSnapshotSyncV1(parsed), true);
  });

  it('does not let a duplicate receipt skip snapshot sync when created is present', () => {
    const src = readFileSync(
      join(process.cwd(), 'lib/m55/creatorProvider/providerStripeConnectWebhookService.ts'),
      'utf8',
    );
    const persistAt = src.indexOf('persist = await persistProviderConnectWebhookV1');
    const nullAt = src.indexOf('if (parsed.eventCreatedAtUtc == null)');
    const syncAt = src.indexOf('const webhookSync = await attemptProviderSnapshotSyncForWebhookV1');
    assert.ok(persistAt > 0 && nullAt > persistAt && syncAt > nullAt);
    const guarded = src.slice(persistAt, syncAt);
    assert.equal(/if\s*\(\s*persist\.receiptDuplicate/.test(guarded), false);
    assert.equal(/if\s*\(\s*duplicate\b/.test(guarded), false);
  });
});

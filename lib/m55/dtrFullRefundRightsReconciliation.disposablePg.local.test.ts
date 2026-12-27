import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, it } from 'node:test';
import { Client } from 'pg';

const PINNED_POSTGRES_IMAGE =
  'postgres@sha256:5d11ffb37e58a7c9a2285359e50f7674e216c99b9114e47b0e7f21187c11252c';
const MIGRATION = readFileSync(
  join(
    process.cwd(),
    'supabase/migrations/20261227170000_m55_dtr_full_refund_rights_reconciliation_v1.sql',
  ),
  'utf8',
);

function dockerAvailable(): boolean {
  return spawnSync('docker', ['info'], { encoding: 'utf8' }).status === 0;
}

function docker(args: string[]): { status: number; stdout: string; stderr: string } {
  const result = spawnSync('docker', args, { encoding: 'utf8' });
  return { status: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

function waitForPostgresReady(containerId: string): void {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (docker(['exec', containerId, 'pg_isready', '-U', 'postgres']).status === 0) return;
  }
  throw new Error('postgres_not_ready');
}

async function withDisposablePostgres(run: (port: number, containerId: string) => Promise<void>): Promise<void> {
  const containerName = `m55-refund-${createHash('sha256').update(String(Date.now()) + Math.random()).digest('hex').slice(0, 12)}`;
  const started = docker([
    'run',
    '-e',
    'POSTGRES_PASSWORD=m55local',
    '-p',
    '127.0.0.1:0:5432',
    '-d',
    '--name',
    containerName,
    PINNED_POSTGRES_IMAGE,
  ]);
  assert.equal(started.status, 0, started.stderr || started.stdout);
  const containerId = started.stdout.trim();
  waitForPostgresReady(containerId);
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const portInspect = docker(['port', containerId, '5432/tcp']);
  assert.equal(portInspect.status, 0, portInspect.stderr);
  const portLine = portInspect.stdout.trim().split('\n')[0] ?? '';
  const hostPort = Number.parseInt(portLine.split(':').pop() ?? '', 10);
  try {
    await run(hostPort, containerId);
  } finally {
    const rm = docker(['rm', '-f', containerId]);
    assert.equal(rm.status, 0, rm.stderr || rm.stdout);
    const leftover = docker(['ps', '-aq', '--filter', `name=${containerName}`]);
    assert.equal((leftover.stdout ?? '').trim(), '');
  }
}

function makeClient(port: number): Client {
  return new Client({
    host: '127.0.0.1',
    port,
    user: 'postgres',
    password: 'm55local',
    database: 'postgres',
  });
}

const BASELINE_SQL = `
CREATE EXTENSION IF NOT EXISTS pgcrypto;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role; END IF;
END $$;

CREATE TABLE entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  product_id text NOT NULL,
  grant_type text NOT NULL DEFAULT 'one_time',
  source text NOT NULL DEFAULT 'stripe_checkout',
  status text NOT NULL DEFAULT 'active',
  stripe_session_id text,
  UNIQUE (user_id, product_id)
);
CREATE TABLE entitlement_rights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  right_key text NOT NULL,
  right_value text NOT NULL,
  UNIQUE (user_id, right_key)
);
CREATE TABLE one_time_fulfillments (
  checkout_session_id text PRIMARY KEY,
  payment_intent_id text,
  event_id text NOT NULL,
  user_id text NOT NULL,
  product_id text NOT NULL,
  fulfilled_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE dtr_report_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  product_id text NOT NULL,
  checkout_session_id text,
  profile_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  envelope_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  user_hidden_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE reply_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  theme text NOT NULL,
  input_mode text NOT NULL DEFAULT 'free',
  selected_subquestions_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  schema_version text NOT NULL DEFAULT '1.1',
  idempotency_key text NOT NULL,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);
CREATE TABLE reply_ticket_wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  initial_included_count integer NOT NULL CHECK (initial_included_count >= 0),
  purchased_count integer NOT NULL CHECK (purchased_count >= 0),
  consumed_count integer NOT NULL CHECK (consumed_count >= 0),
  available_count integer NOT NULL CHECK (available_count >= 0),
  status text NOT NULL CHECK (status IN ('active', 'suspended', 'closed')),
  report_instance_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (available_count = initial_included_count + purchased_count - consumed_count)
);
CREATE UNIQUE INDEX reply_ticket_wallets_user_report_uidx
  ON reply_ticket_wallets (user_id, report_instance_id)
  WHERE report_instance_id IS NOT NULL;
CREATE TABLE reply_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reply_session_id uuid NOT NULL UNIQUE REFERENCES reply_sessions (id) ON DELETE CASCADE,
  user_id text NOT NULL,
  theme text NOT NULL,
  payload_json jsonb NOT NULL,
  version text NOT NULL DEFAULT '1.1',
  generator_version text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE consult_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  report_key text NOT NULL,
  credits_total integer NOT NULL DEFAULT 1,
  credits_remaining integer NOT NULL DEFAULT 1,
  state text NOT NULL DEFAULT 'writable',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE consult_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES consult_threads(id) ON DELETE CASCADE,
  role text NOT NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE consult_send_commits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  report_instance_id uuid NOT NULL,
  idempotency_key text NOT NULL,
  payload_fingerprint text NOT NULL,
  consult_thread_id uuid NOT NULL REFERENCES consult_threads (id),
  status text NOT NULL,
  user_message_id uuid,
  assistant_message_id uuid,
  wallet_id uuid,
  wallet_before integer,
  wallet_after integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, report_instance_id, idempotency_key)
);
CREATE TABLE reply_wallet_ledgers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  wallet_id uuid NOT NULL REFERENCES reply_ticket_wallets (id) ON DELETE CASCADE,
  reply_session_id uuid REFERENCES reply_sessions (id) ON DELETE SET NULL,
  consult_commit_id uuid,
  delta integer NOT NULL,
  balance_after integer NOT NULL CHECK (balance_after >= 0),
  event_type text NOT NULL,
  source_of_grant text,
  report_instance_id uuid,
  stripe_event_id text,
  stripe_checkout_session_id text,
  stripe_payment_intent_id text,
  product_key text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE stripe_processed_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_event_id text,
  checkout_session_id text,
  payment_intent_id text,
  product_key text,
  report_instance_id uuid,
  user_ref_hash text,
  status text,
  processed_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
CREATE UNIQUE INDEX m55_uidx_stripe_processed_events_stripe_event_id
  ON stripe_processed_events (stripe_event_id);
`;

async function setup(client: Client): Promise<void> {
  await client.query(BASELINE_SQL);
  await client.query(MIGRATION);
}

async function grantIncluded(
  client: Client,
  userId: string,
  productId: string,
  sessionId: string,
  pi: string,
) {
  const res = await client.query(
    `SELECT public.m55_dtr_saved_report_wallet_grant_v1($1,$2,$3,$4,'included') AS result`,
    [userId, productId, sessionId, pi],
  );
  return res.rows[0].result;
}

async function grantFullTopUp(
  client: Client,
  userId: string,
  sessionId: string,
  pi: string,
) {
  const res = await client.query(
    `SELECT public.m55_dtr_saved_report_wallet_grant_v1($1,'dtr_core_full_v1',$2,$3,'full_topup') AS result`,
    [userId, sessionId, pi],
  );
  return res.rows[0].result;
}

async function observeAndReconcile(
  client: Client,
  params: {
    userId: string;
    productId: string;
    sessionId: string;
    pi: string;
    amount?: number;
    eventId?: string;
  },
) {
  const amount = params.amount ?? 1480;
  await client.query(
    `SELECT public.m55_dtr_record_full_refund_charge_observation_v1($1,$2,$3,$4,$5,$6,$7)`,
    [params.pi, params.sessionId, params.userId, params.productId, amount, amount, params.eventId ?? `evt_${params.pi}`],
  );
  const res = await client.query(
    `SELECT public.m55_dtr_full_refund_rights_reconcile_v1($1,$2,$3,$4) AS result`,
    [params.pi, params.sessionId, params.userId, params.productId],
  );
  return res.rows[0].result;
}

describe('dtr full refund rights disposable postgres', { skip: !dockerAvailable() }, () => {
  it('applies migration, grants with provenance, allocates included first, and reconciles full refund', async () => {
    await withDisposablePostgres(async (port) => {
      const client = makeClient(port);
      await client.connect();
      try {
        await setup(client);

        await client.query(
          `INSERT INTO one_time_fulfillments (checkout_session_id, payment_intent_id, event_id, user_id, product_id)
           VALUES ('cs_full', 'pi_full', 'evt_pay', 'user_a', 'dtr_core_full_v1')`,
        );
        await client.query(
          `INSERT INTO entitlements (user_id, product_id, status, stripe_session_id)
           VALUES ('user_a', 'dtr_core_full_v1', 'active', 'cs_full')`,
        );
        await client.query(
          `INSERT INTO entitlement_rights (user_id, right_key, right_value)
           VALUES ('user_a', 'm55_p:core_origin', '1')`,
        );

        const included = await grantIncluded(client, 'user_a', 'dtr_core_full_v1', 'cs_full', 'pi_full');
        assert.equal(included.ok, true);
        assert.equal(included.applied, true);
        const topup = await grantFullTopUp(client, 'user_a', 'cs_full', 'pi_full');
        assert.equal(topup.ok, true);
        assert.equal(topup.applied, true);

        const grants = await client.query(
          `SELECT event_type, delta, stripe_checkout_session_id, product_key
           FROM reply_wallet_ledgers
           WHERE user_id = 'user_a'
           ORDER BY created_at, id`,
        );
        assert.equal(grants.rows[0].event_type, 'included_grant');
        assert.equal(grants.rows[0].stripe_checkout_session_id, 'cs_full');
        assert.equal(grants.rows[1].event_type, 'purchase_grant');
        assert.equal(Number(grants.rows[1].delta), 4);

        const snap = await client.query(
          `INSERT INTO dtr_report_snapshots (user_id, product_id, checkout_session_id)
           VALUES ('user_a', 'dtr_core_full_v1', 'cs_full') RETURNING id`,
        );
        await client.query(`SELECT public.m55_dtr_relink_wallet_report_v1('user_a', $1)`, [snap.rows[0].id]);

        const thread = await client.query(
          `INSERT INTO consult_threads (user_id, report_key) VALUES ('user_a', 'm55_p:core_origin') RETURNING id`,
        );
        const consume = await client.query(
          `SELECT public.m55_consult_reply_commit($1,$2,$3,$4,$5,$6) AS result`,
          [
            'user_a',
            snap.rows[0].id,
            thread.rows[0].id,
            'idem-consume-1',
            'please read this reply now',
            'assistant reply body',
          ],
        );
        assert.equal(consume.rows[0].result.ok, true);
        const consumeLedger = await client.query(
          `SELECT grant_ledger_id, event_type FROM reply_wallet_ledgers WHERE event_type = 'reply_consume'`,
        );
        assert.equal(consumeLedger.rows.length, 1);
        const includedId = await client.query(
          `SELECT id FROM reply_wallet_ledgers WHERE event_type = 'included_grant'`,
        );
        assert.equal(consumeLedger.rows[0].grant_ledger_id, includedId.rows[0].id);

        const refund = await observeAndReconcile(client, {
          userId: 'user_a',
          productId: 'dtr_core_full_v1',
          sessionId: 'cs_full',
          pi: 'pi_full',
        });
        assert.equal(refund.ok, true);
        assert.equal(refund.outcome, 'succeeded');

        const wallet = await client.query(
          `SELECT available_count, purchased_count, initial_included_count, consumed_count, status
           FROM reply_ticket_wallets WHERE user_id = 'user_a'`,
        );
        assert.equal(wallet.rows[0].consumed_count, 1);
        assert.equal(wallet.rows[0].available_count, 0);
        assert.equal(wallet.rows[0].status, 'active');

        const entitlement = await client.query(
          `SELECT status FROM entitlements WHERE user_id = 'user_a' AND product_id = 'dtr_core_full_v1'`,
        );
        assert.equal(entitlement.rows[0].status, 'revoked');

        const dup = await observeAndReconcile(client, {
          userId: 'user_a',
          productId: 'dtr_core_full_v1',
          sessionId: 'cs_full',
          pi: 'pi_full',
          eventId: 'evt_other',
        });
        assert.equal(dup.outcome, 'already_reconciled');

        const recoveries = await client.query(
          `SELECT count(*)::int AS n FROM reply_wallet_ledgers WHERE event_type = 'recovery_adjust'`,
        );
        assert.ok(recoveries.rows[0].n >= 1);
      } finally {
        await client.end();
      }
    });
  });

  it('preserves independent tickets and later LIGHT purchase while revoking FULL unused rights', async () => {
    await withDisposablePostgres(async (port) => {
      const client = makeClient(port);
      await client.connect();
      try {
        await setup(client);
        await client.query(
          `INSERT INTO one_time_fulfillments (checkout_session_id, payment_intent_id, event_id, user_id, product_id)
           VALUES
             ('cs_light', 'pi_light', 'evt_l', 'user_b', 'dtr_core_light_v1'),
             ('cs_full', 'pi_full', 'evt_f', 'user_b', 'dtr_core_full_v1')`,
        );
        await client.query(
          `INSERT INTO entitlements (user_id, product_id, status, stripe_session_id)
           VALUES
             ('user_b', 'dtr_core_light_v1', 'active', 'cs_light'),
             ('user_b', 'dtr_core_full_v1', 'active', 'cs_full')`,
        );
        await grantIncluded(client, 'user_b', 'dtr_core_light_v1', 'cs_light', 'pi_light');
        await grantFullTopUp(client, 'user_b', 'cs_full', 'pi_full');

        const wallet = await client.query(`SELECT id FROM reply_ticket_wallets WHERE user_id = 'user_b'`);
        await client.query(`ALTER TABLE reply_ticket_wallets DISABLE TRIGGER m55_dtr_wallet_write_fence`);
        await client.query(`ALTER TABLE reply_wallet_ledgers DISABLE TRIGGER m55_dtr_ledger_write_fence`);
        await client.query(
          `UPDATE reply_ticket_wallets
           SET purchased_count = purchased_count + 1, available_count = available_count + 1
           WHERE id = $1`,
          [wallet.rows[0].id],
        );
        await client.query(
          `INSERT INTO reply_wallet_ledgers (
             user_id, wallet_id, delta, balance_after, event_type, source_of_grant,
             stripe_checkout_session_id, stripe_payment_intent_id, product_key
           )
           SELECT 'user_b', id, 1, available_count, 'purchase_grant', 'PURCHASE', 'cs_ticket', 'pi_ticket', 'additional_reply_ticket'
           FROM reply_ticket_wallets WHERE user_id = 'user_b'`,
        );
        await client.query(`ALTER TABLE reply_ticket_wallets ENABLE TRIGGER m55_dtr_wallet_write_fence`);
        await client.query(`ALTER TABLE reply_wallet_ledgers ENABLE TRIGGER m55_dtr_ledger_write_fence`);

        const refund = await observeAndReconcile(client, {
          userId: 'user_b',
          productId: 'dtr_core_full_v1',
          sessionId: 'cs_full',
          pi: 'pi_full',
          amount: 1480,
        });
        assert.equal(refund.ok, true);

        const after = await client.query(
          `SELECT available_count, initial_included_count, purchased_count FROM reply_ticket_wallets WHERE user_id = 'user_b'`,
        );
        assert.equal(after.rows[0].initial_included_count, 1);
        assert.equal(after.rows[0].purchased_count, 1);
        assert.equal(after.rows[0].available_count, 2);

        const light = await client.query(
          `SELECT status FROM entitlements WHERE user_id = 'user_b' AND product_id = 'dtr_core_light_v1'`,
        );
        assert.equal(light.rows[0].status, 'active');
      } finally {
        await client.end();
      }
    });
  });

  it('persists durable unresolved state for historical unattributed consumption and does not succeed', async () => {
    await withDisposablePostgres(async (port) => {
      const client = makeClient(port);
      await client.connect();
      try {
        await setup(client);
        await client.query(
          `INSERT INTO one_time_fulfillments (checkout_session_id, payment_intent_id, event_id, user_id, product_id)
           VALUES ('cs_hist', 'pi_hist', 'evt_h', 'user_c', 'dtr_core_full_v1')`,
        );
        await client.query(
          `INSERT INTO entitlements (user_id, product_id, status, stripe_session_id)
           VALUES ('user_c', 'dtr_core_full_v1', 'active', 'cs_hist')`,
        );
        await grantIncluded(client, 'user_c', 'dtr_core_full_v1', 'cs_hist', 'pi_hist');
        await grantFullTopUp(client, 'user_c', 'cs_hist', 'pi_hist');
        const wallet = await client.query(`SELECT id, available_count FROM reply_ticket_wallets WHERE user_id = 'user_c'`);
        await client.query(`ALTER TABLE reply_ticket_wallets DISABLE TRIGGER m55_dtr_wallet_write_fence`);
        await client.query(
          `UPDATE reply_ticket_wallets SET consumed_count = 1, available_count = available_count - 1 WHERE id = $1`,
          [wallet.rows[0].id],
        );
        await client.query(`ALTER TABLE reply_ticket_wallets ENABLE TRIGGER m55_dtr_wallet_write_fence`);
        const histSession = await client.query(
          `INSERT INTO reply_sessions (user_id, theme, idempotency_key, status)
           VALUES ('user_c', 'core', 'hist-1', 'succeeded') RETURNING id`,
        );
        await client.query(`ALTER TABLE reply_wallet_ledgers DISABLE TRIGGER m55_dtr_ledger_write_fence`);
        await client.query(
          `INSERT INTO reply_wallet_ledgers (user_id, wallet_id, delta, balance_after, event_type, reply_session_id)
           VALUES ('user_c', $1, -1, $2, 'reply_consume', $3)`,
          [wallet.rows[0].id, wallet.rows[0].available_count - 1, histSession.rows[0].id],
        );
        await client.query(`ALTER TABLE reply_wallet_ledgers ENABLE TRIGGER m55_dtr_ledger_write_fence`);

        const refund = await observeAndReconcile(client, {
          userId: 'user_c',
          productId: 'dtr_core_full_v1',
          sessionId: 'cs_hist',
          pi: 'pi_hist',
        });
        assert.equal(refund.ok, false);
        assert.equal(refund.outcome, 'durable_unresolved');

        const recon = await client.query(
          `SELECT status FROM m55_dtr_full_refund_rights_reconciliations_v1 WHERE payment_intent_id = 'pi_hist'`,
        );
        assert.equal(recon.rows[0].status, 'unresolved');

        const spendable = await client.query(
          `SELECT public.m55_dtr_wallet_spendable_count_v1(id) AS n FROM reply_ticket_wallets WHERE user_id = 'user_c'`,
        );
        assert.equal(Number(spendable.rows[0].n), 0);
      } finally {
        await client.end();
      }
    });
  });

  it('rejects caller-only reconcile without full-refund evidence and fences unattributed old writes', async () => {
    await withDisposablePostgres(async (port) => {
      const client = makeClient(port);
      await client.connect();
      try {
        await setup(client);
        await client.query(
          `INSERT INTO one_time_fulfillments (checkout_session_id, payment_intent_id, event_id, user_id, product_id)
           VALUES ('cs_x', 'pi_x', 'evt_x', 'user_d', 'dtr_core_full_v1')`,
        );
        await assert.rejects(
          () =>
            client.query(
              `SELECT public.m55_dtr_full_refund_rights_reconcile_v1('pi_x','cs_x','user_d','dtr_core_full_v1')`,
            ),
          /M55_DTR_FULL_REFUND_EVIDENCE_MISSING/,
        );

        await assert.rejects(
          () =>
            client.query(
              `INSERT INTO reply_ticket_wallets (user_id, initial_included_count, purchased_count, consumed_count, available_count, status)
               VALUES ('user_d', 1, 0, 0, 1, 'active')`,
            ),
          /M55_DTR_WALLET_WRITE_FENCE/,
        );

        await client.query(`SELECT set_config('m55.dtr_wallet_rpc', '1', true)`);
        await grantIncluded(client, 'user_d', 'dtr_core_full_v1', 'cs_x', 'pi_x');
        await assert.rejects(
          () =>
            client.query(
              `INSERT INTO reply_wallet_ledgers (user_id, wallet_id, delta, balance_after, event_type, source_of_grant)
               SELECT 'user_d', id, 1, available_count, 'included_grant', 'INCLUDED' FROM reply_ticket_wallets WHERE user_id = 'user_d'`,
            ),
          /M55_DTR_GRANT_PROVENANCE_REQUIRED|M55_DTR_LEDGER_WRITE_FENCE/,
        );
      } finally {
        await client.end();
      }
    });
  });

  it('rolls back a forced ledger failure and allows retry', async () => {
    await withDisposablePostgres(async (port) => {
      const client = makeClient(port);
      await client.connect();
      try {
        await setup(client);
        await client.query(
          `INSERT INTO one_time_fulfillments (checkout_session_id, payment_intent_id, event_id, user_id, product_id)
           VALUES ('cs_r', 'pi_r', 'evt_r', 'user_e', 'dtr_core_light_v1')`,
        );
        await client.query(
          `INSERT INTO entitlements (user_id, product_id, status, stripe_session_id)
           VALUES ('user_e', 'dtr_core_light_v1', 'active', 'cs_r')`,
        );
        await grantIncluded(client, 'user_e', 'dtr_core_light_v1', 'cs_r', 'pi_r');
        await client.query(
          `SELECT public.m55_dtr_record_full_refund_charge_observation_v1('pi_r','cs_r','user_e','dtr_core_light_v1',1000,1000,'evt_ref')`,
        );
        await client.query(`
          CREATE OR REPLACE FUNCTION fail_recovery_adjust() RETURNS trigger LANGUAGE plpgsql AS $$
          BEGIN
            IF NEW.event_type = 'recovery_adjust' THEN
              RAISE EXCEPTION 'forced_ledger_failure';
            END IF;
            RETURN NEW;
          END $$;
          CREATE TRIGGER fail_recovery_adjust
            BEFORE INSERT ON reply_wallet_ledgers
            FOR EACH ROW EXECUTE FUNCTION fail_recovery_adjust();
        `);
        await assert.rejects(
          () =>
            client.query(
              `SELECT public.m55_dtr_full_refund_rights_reconcile_v1('pi_r','cs_r','user_e','dtr_core_light_v1')`,
            ),
          /forced_ledger_failure/,
        );
        const wallet = await client.query(
          `SELECT available_count FROM reply_ticket_wallets WHERE user_id = 'user_e'`,
        );
        assert.equal(wallet.rows[0].available_count, 1);
        const recon = await client.query(
          `SELECT count(*)::int AS n FROM m55_dtr_full_refund_rights_reconciliations_v1 WHERE payment_intent_id = 'pi_r'`,
        );
        assert.equal(recon.rows[0].n, 0);

        await client.query(`DROP TRIGGER fail_recovery_adjust ON reply_wallet_ledgers`);
        const retry = await client.query(
          `SELECT public.m55_dtr_full_refund_rights_reconcile_v1('pi_r','cs_r','user_e','dtr_core_light_v1') AS result`,
        );
        assert.equal(retry.rows[0].result.ok, true);
      } finally {
        await client.end();
      }
    });
  });

  it('serializes concurrent duplicate refunds and denies unauthorized execute', async () => {
    await withDisposablePostgres(async (port) => {
      const setupClient = makeClient(port);
      await setupClient.connect();
      try {
        await setup(setupClient);
        await setupClient.query(
          `INSERT INTO one_time_fulfillments (checkout_session_id, payment_intent_id, event_id, user_id, product_id)
           VALUES ('cs_c', 'pi_c', 'evt_c', 'user_f', 'dtr_core_light_v1')`,
        );
        await setupClient.query(
          `INSERT INTO entitlements (user_id, product_id, status, stripe_session_id)
           VALUES ('user_f', 'dtr_core_light_v1', 'active', 'cs_c')`,
        );
        await grantIncluded(setupClient, 'user_f', 'dtr_core_light_v1', 'cs_c', 'pi_c');
        await setupClient.query(
          `SELECT public.m55_dtr_record_full_refund_charge_observation_v1('pi_c','cs_c','user_f','dtr_core_light_v1',1000,1000,'evt_c1')`,
        );
      } finally {
        await setupClient.end();
      }

      const a = makeClient(port);
      const b = makeClient(port);
      await a.connect();
      await b.connect();
      try {
        const [ra, rb] = await Promise.all([
          a.query(`SELECT public.m55_dtr_full_refund_rights_reconcile_v1('pi_c','cs_c','user_f','dtr_core_light_v1') AS result`),
          b.query(`SELECT public.m55_dtr_full_refund_rights_reconcile_v1('pi_c','cs_c','user_f','dtr_core_light_v1') AS result`),
        ]);
        const outcomes = [ra.rows[0].result.outcome, rb.rows[0].result.outcome].sort();
        assert.deepEqual(outcomes, ['already_reconciled', 'succeeded']);
        const recoveries = await a.query(
          `SELECT count(*)::int AS n FROM reply_wallet_ledgers WHERE event_type = 'recovery_adjust'`,
        );
        assert.equal(recoveries.rows[0].n, 1);
      } finally {
        await a.end();
        await b.end();
      }

      const unauth = makeClient(port);
      await unauth.connect();
      try {
        await unauth.query(`SET ROLE anon`);
        await assert.rejects(
          () =>
            unauth.query(
              `SELECT public.m55_dtr_full_refund_rights_reconcile_v1('pi_c','cs_c','user_f','dtr_core_light_v1')`,
            ),
          /permission denied|must be owner/i,
        );
      } finally {
        await unauth.end();
      }
    });
  });

  it('allocates purchased grants chronologically after included grants are exhausted', async () => {
    await withDisposablePostgres(async (port) => {
      const client = makeClient(port);
      await client.connect();
      try {
        await setup(client);
        await client.query(
          `INSERT INTO one_time_fulfillments (checkout_session_id, payment_intent_id, event_id, user_id, product_id)
           VALUES ('cs_full', 'pi_full', 'evt_pay', 'user_h', 'dtr_core_full_v1')`,
        );
        await grantIncluded(client, 'user_h', 'dtr_core_full_v1', 'cs_full', 'pi_full');
        await grantFullTopUp(client, 'user_h', 'cs_full', 'pi_full');
        const snap = await client.query(
          `INSERT INTO dtr_report_snapshots (user_id, product_id, checkout_session_id)
           VALUES ('user_h', 'dtr_core_full_v1', 'cs_full') RETURNING id`,
        );
        await client.query(`SELECT public.m55_dtr_relink_wallet_report_v1('user_h', $1)`, [snap.rows[0].id]);
        const thread = await client.query(
          `INSERT INTO consult_threads (user_id, report_key) VALUES ('user_h', 'm55_p:core_origin') RETURNING id`,
        );
        for (const key of ['idem-alloc-a', 'idem-alloc-b']) {
          const consume = await client.query(
            `SELECT public.m55_consult_reply_commit($1,$2,$3,$4,$5,$6) AS result`,
            ['user_h', snap.rows[0].id, thread.rows[0].id, key, 'please read this reply now', 'assistant reply body'],
          );
          assert.equal(consume.rows[0].result.ok, true);
        }
        const consumes = await client.query(
          `SELECT g.event_type
           FROM reply_wallet_ledgers c
           JOIN reply_wallet_ledgers g ON g.id = c.grant_ledger_id
           WHERE c.event_type = 'reply_consume'
           ORDER BY c.created_at, c.id`,
        );
        assert.equal(consumes.rows[0].event_type, 'included_grant');
        assert.equal(consumes.rows[1].event_type, 'purchase_grant');
      } finally {
        await client.end();
      }
    });
  });

  it('generate commit fails closed when wallet scope is ambiguous', async () => {
    await withDisposablePostgres(async (port) => {
      const client = makeClient(port);
      await client.connect();
      try {
        await setup(client);
        await grantIncluded(client, 'user_i', 'dtr_core_light_v1', 'cs_i', 'pi_i');
        await client.query(`ALTER TABLE reply_ticket_wallets DISABLE TRIGGER m55_dtr_wallet_write_fence`);
        await client.query(
          `INSERT INTO reply_ticket_wallets (user_id, initial_included_count, purchased_count, consumed_count, available_count, status, report_instance_id)
           VALUES ('user_i', 0, 1, 0, 1, 'active', gen_random_uuid())`,
        );
        await client.query(`ALTER TABLE reply_ticket_wallets ENABLE TRIGGER m55_dtr_wallet_write_fence`);
        const session = await client.query(
          `INSERT INTO reply_sessions (user_id, theme, idempotency_key, status)
           VALUES ('user_i', 'core', 'gen-1', 'accepted') RETURNING id`,
        );
        const result = await client.query(
          `SELECT public.m55_reply_generate_commit($1,$2,$3::jsonb,$4) AS result`,
          ['user_i', session.rows[0].id, JSON.stringify({ theme: 'core', version: '1.1' }), 'core'],
        );
        assert.equal(result.rows[0].result.ok, false);
      } finally {
        await client.end();
      }
    });
  });

  it('does not authorize refund from mismatched purchase identity', async () => {
    await withDisposablePostgres(async (port) => {
      const client = makeClient(port);
      await client.connect();
      try {
        await setup(client);
        await client.query(
          `INSERT INTO one_time_fulfillments (checkout_session_id, payment_intent_id, event_id, user_id, product_id)
           VALUES ('cs_ok', 'pi_ok', 'evt_ok', 'user_j', 'dtr_core_light_v1')`,
        );
        await grantIncluded(client, 'user_j', 'dtr_core_light_v1', 'cs_ok', 'pi_ok');
        await client.query(
          `SELECT public.m55_dtr_record_full_refund_charge_observation_v1('pi_ok','cs_ok','user_j','dtr_core_light_v1',1000,1000,'evt_j')`,
        );
        await assert.rejects(
          () =>
            client.query(
              `SELECT public.m55_dtr_full_refund_rights_reconcile_v1('pi_ok','cs_other','user_j','dtr_core_light_v1')`,
            ),
          /M55_DTR_REFUND_PURCHASE_IDENTITY_MISMATCH/,
        );
        const wallet = await client.query(
          `SELECT available_count FROM reply_ticket_wallets WHERE user_id = 'user_j'`,
        );
        assert.equal(wallet.rows[0].available_count, 1);
      } finally {
        await client.end();
      }
    });
  });

  it('reissues contracted included grant after refund reduced initial_included_count', async () => {
    await withDisposablePostgres(async (port) => {
      const client = makeClient(port);
      await client.connect();
      try {
        await setup(client);
        await client.query(
          `INSERT INTO one_time_fulfillments (checkout_session_id, payment_intent_id, event_id, user_id, product_id)
           VALUES ('cs_old', 'pi_old', 'evt_old', 'user_g', 'dtr_core_light_v1')`,
        );
        await client.query(
          `INSERT INTO entitlements (user_id, product_id, status, stripe_session_id)
           VALUES ('user_g', 'dtr_core_light_v1', 'active', 'cs_old')`,
        );
        await grantIncluded(client, 'user_g', 'dtr_core_light_v1', 'cs_old', 'pi_old');
        const refund = await observeAndReconcile(client, {
          userId: 'user_g',
          productId: 'dtr_core_light_v1',
          sessionId: 'cs_old',
          pi: 'pi_old',
          amount: 1000,
        });
        assert.equal(refund.ok, true);

        await client.query(
          `INSERT INTO one_time_fulfillments (checkout_session_id, payment_intent_id, event_id, user_id, product_id)
           VALUES ('cs_new', 'pi_new', 'evt_new', 'user_g', 'dtr_core_light_v1')`,
        );
        await client.query(
          `UPDATE entitlements SET status = 'active', stripe_session_id = 'cs_new'
           WHERE user_id = 'user_g' AND product_id = 'dtr_core_light_v1'`,
        );
        const regrant = await grantIncluded(client, 'user_g', 'dtr_core_light_v1', 'cs_new', 'pi_new');
        assert.equal(regrant.applied, true);
        const wallet = await client.query(
          `SELECT initial_included_count, available_count FROM reply_ticket_wallets WHERE user_id = 'user_g'`,
        );
        assert.equal(wallet.rows[0].initial_included_count, 1);
        assert.equal(wallet.rows[0].available_count, 1);
      } finally {
        await client.end();
      }
    });
  });
});

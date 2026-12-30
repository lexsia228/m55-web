/**
 * Behavioral regression for the full-refund rights contract on real PostgreSQL.
 *
 * Applies the repository's real migration chain, then clones one database per test.
 * Never starts a server or Docker. Provide an owned, loopback-only, disposable PostgreSQL 17:
 *   M55_DISPOSABLE_PG_PORT, M55_DISPOSABLE_PG_DATA_DIR (checked against the server before any SQL).
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { Client } from 'pg';
import { resolveSavedReportProductPaidStateV1 } from './dtrCurrentPaidAccess';
import {
  applyFullRefundSavedReportAccessRevocationV1,
  recordFullRefundChargeObservationV1,
} from './dtrFullRefundAccessRevocation';
import { fulfillSavedReportPurchaseV1, readPurchaseRefundGateV1 } from './dtrPurchaseFulfillmentGate';
import { readReplyWalletProbe } from './reply/readReplyWalletProbe';
import { readWalletLiveCountsV1, readWalletSpendableCountV1 } from './reply/replyWalletSpendable';
import {
  grantInitialIncludedReplyIfNeeded,
  grantPurchasedTopUpToFullEquivalentIfNeeded,
  relinkSavedReportWalletV1,
} from './reply/walletGrants';

const MIGRATIONS = join(process.cwd(), 'supabase/migrations');
const TARGET = '20261227170000_m55_dtr_full_refund_rights_reconciliation_v1.sql';
const PORT = Number.parseInt(process.env.M55_DISPOSABLE_PG_PORT ?? '', 10);
const DATA_DIR = process.env.M55_DISPOSABLE_PG_DATA_DIR ?? '';
const ENABLED = Number.isFinite(PORT) && PORT > 0 && PORT !== 54322 && DATA_DIR.length > 0;
const RUN = `m55t_${process.pid}`;

const LIGHT = 'dtr_core_light_v1';
const FULL = 'dtr_core_full_v1';
const UPGRADE = 'dtr_core_light_to_full_upgrade_v1';

function connect(database: string): Client {
  return new Client({ host: '127.0.0.1', port: PORT, user: 'postgres', database });
}

async function admin(sql: string): Promise<void> {
  const c = connect('postgres');
  await c.connect();
  try {
    await c.query(sql);
  } finally {
    await c.end();
  }
}

/** Objects the hosted platform provides before the repository chain runs. */
const PLATFORM_SQL = `
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto SCHEMA extensions;
GRANT USAGE ON SCHEMA public, extensions TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
CREATE TABLE stripe_events (
  event_id text PRIMARY KEY, event_type text NOT NULL, received_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE stripe_processed_events (
  id uuid DEFAULT gen_random_uuid(), stripe_event_id text, checkout_session_id text, payment_intent_id text,
  product_key text, report_instance_id uuid, user_ref_hash text, status text, processed_at timestamptz,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE UNIQUE INDEX m55_uidx_stripe_processed_events_stripe_event_id ON stripe_processed_events (stripe_event_id)
  WHERE stripe_event_id IS NOT NULL AND length(btrim(stripe_event_id)) > 0;
CREATE TABLE entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id text NOT NULL, product_id text NOT NULL,
  grant_type text NOT NULL, source text NOT NULL, status text NOT NULL DEFAULT 'active',
  purchase_ref text, stripe_event_id text, created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz, stripe_session_id text);
ALTER TABLE entitlements ADD CONSTRAINT entitlements_user_id_product_id_key UNIQUE (user_id, product_id);
CREATE UNIQUE INDEX entitlements_user_product_uq ON entitlements (user_id, product_id);
CREATE UNIQUE INDEX uq_entitlements_user_product ON entitlements (user_id, product_id);
ALTER TABLE entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE stripe_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE stripe_processed_events ENABLE ROW LEVEL SECURITY;
`;

let seq = 0;
async function withDb(
  template: 'before' | 'after',
  run: (db: Client, open: () => Promise<Client>) => Promise<void>,
): Promise<void> {
  const name = `${RUN}_${(seq += 1)}`;
  await admin(`CREATE DATABASE ${name} TEMPLATE ${RUN}_${template}`);
  const clients: Client[] = [];
  const open = async () => {
    const c = connect(name);
    await c.connect();
    clients.push(c);
    return c;
  };
  try {
    await run(await open(), open);
  } finally {
    await Promise.all(clients.map((c) => c.end()));
    await admin(`DROP DATABASE ${name} WITH (FORCE)`);
  }
}

async function call(db: Client, fn: string, args: unknown[]): Promise<any> {
  const marks = args.map((_, i) => `$${i + 1}`).join(',');
  return (await db.query(`SELECT public.${fn}(${marks}) AS r`, args)).rows[0].r;
}

const pi = (session: string) => `pi_${session}`;
const fulfill = (db: Client, user: string, product: string, session: string) =>
  call(db, 'm55_dtr_saved_report_fulfill_v1', [user, product, session, pi(session), `evt_${session}`]);
const observe = (db: Client, user: string | null, product: string | null, session: string) =>
  call(db, 'm55_dtr_record_full_refund_charge_observation_v1', [
    pi(session), session, user, product, 1480, 1480, `evt_refund_${session}`,
  ]);
const reconcile = (db: Client, user: string, product: string, session: string) =>
  call(db, 'm55_dtr_full_refund_rights_reconcile_v1', [pi(session), session, user, product]);
async function refund(db: Client, user: string, product: string, session: string): Promise<any> {
  assert.equal((await observe(db, user, product, session)).ok, true);
  return reconcile(db, user, product, session);
}
async function wallet(db: Client, user: string): Promise<any> {
  return (await db.query(`SELECT * FROM reply_ticket_wallets WHERE user_id=$1 ORDER BY created_at, id`, [user])).rows[0];
}
async function spendable(db: Client, user: string): Promise<number> {
  return Number(
    (await db.query(
      `SELECT COALESCE(sum(m55_dtr_wallet_spendable_count_v1(id)),0) n FROM reply_ticket_wallets WHERE user_id=$1`,
      [user],
    )).rows[0].n,
  );
}
async function entitlement(db: Client, user: string, product: string): Promise<any> {
  return (await db.query(
    `SELECT status, stripe_session_id FROM entitlements WHERE user_id=$1 AND product_id=$2`, [user, product],
  )).rows[0];
}
async function report(db: Client, user: string, product: string, session: string): Promise<string> {
  return (await db.query(
    `INSERT INTO dtr_report_snapshots (user_id, product_id, checkout_session_id, profile_snapshot, envelope_json)
     VALUES ($1,$2,$3,'{}','{}') RETURNING id`, [user, product, session],
  )).rows[0].id;
}
const relink = (db: Client, user: string, id: string) => call(db, 'm55_dtr_relink_wallet_report_v1', [user, id]);

/** Consumes through the real consult RPC; ensures a report link and thread exist. */
async function consume(db: Client, user: string, key: string, reportId?: string): Promise<any> {
  const w = await wallet(db, user);
  let target = reportId ?? w?.report_instance_id;
  if (!target) {
    target = '00000000-0000-4000-8000-000000000001';
    await db.query(
      `BEGIN; SELECT set_config('m55.dtr_wallet_rpc','1',true);
       UPDATE reply_ticket_wallets SET report_instance_id='${target}' WHERE id='${w.id}'; COMMIT`,
    );
  }
  await db.query(
    `INSERT INTO consult_threads (user_id, report_key, credits_total, credits_remaining, state)
     SELECT $1,'m55_p:core_origin',1,1,'writable'
     WHERE NOT EXISTS (SELECT 1 FROM consult_threads WHERE user_id=$1)`, [user],
  );
  const thread = (await db.query(`SELECT id FROM consult_threads WHERE user_id=$1`, [user])).rows[0].id;
  return call(db, 'm55_consult_reply_commit', [
    user, target, thread, `idem-key-${key}`, 'please read this reply now', 'assistant reply body', new Date(),
  ]);
}
async function consumeN(db: Client, user: string, n: number, tag = 'c'): Promise<void> {
  for (let i = 0; i < n; i += 1) {
    const r = await consume(db, user, `${tag}-${i}`);
    assert.equal(r.ok, true, JSON.stringify(r));
  }
}

/** Rows exactly as the pre-contract runtime wrote them: no purchase on grants, no grant on consumption. */
async function legacyPurchase(
  db: Client,
  p: { user: string; product: string; session: string; included: number; purchased: number; daysAgo: number },
): Promise<void> {
  const at = `now() - interval '${p.daysAgo} days'`;
  await db.query(
    `INSERT INTO one_time_fulfillments (checkout_session_id, payment_intent_id, event_id, user_id, product_id, fulfilled_at)
     VALUES ('${p.session}','${pi(p.session)}','evt','${p.user}','${p.product}',${at});
     INSERT INTO entitlements (user_id, product_id, grant_type, source, status, stripe_session_id)
     VALUES ('${p.user}','${p.product}','one_time','stripe_checkout','active','${p.session}')
     ON CONFLICT (user_id, product_id) DO UPDATE SET status='active', stripe_session_id=EXCLUDED.stripe_session_id;
     INSERT INTO reply_ticket_wallets (user_id, initial_included_count, purchased_count, consumed_count, available_count, status, created_at)
     VALUES ('${p.user}',0,0,0,0,'active',${at}) ON CONFLICT (user_id) DO NOTHING;
     UPDATE reply_ticket_wallets SET initial_included_count=initial_included_count+${p.included},
       purchased_count=purchased_count+${p.purchased}, available_count=available_count+${p.included + p.purchased}
     WHERE user_id='${p.user}';`,
  );
  for (const [n, type, source] of [[p.included, 'included_grant', 'INCLUDED'], [p.purchased, 'purchase_grant', 'PURCHASE']] as const) {
    if (n > 0) {
      await db.query(
        `INSERT INTO reply_wallet_ledgers (user_id, wallet_id, delta, balance_after, event_type, source_of_grant, created_at)
         SELECT user_id, id, ${n}, available_count, '${type}', '${source}', ${at} FROM reply_ticket_wallets WHERE user_id='${p.user}'`,
      );
    }
  }
}
const legacyWrite = (db: Client, user: string) =>
  legacyPurchase(db, { user, product: FULL, session: `s_${user}`, included: 1, purchased: 4, daysAgo: 0 });
async function legacyConsume(db: Client, user: string, daysAgo: number, count = 1): Promise<void> {
  for (let i = 0; i < count; i += 1) {
    await db.query(
      `UPDATE reply_ticket_wallets SET consumed_count=consumed_count+1, available_count=available_count-1 WHERE user_id='${user}';
       INSERT INTO reply_sessions (user_id, theme, input_mode, selected_subquestions_json, idempotency_key, status)
       VALUES ('${user}','core','free','[]','legacy-${daysAgo}-${i}','succeeded');
       INSERT INTO reply_wallet_ledgers (user_id, wallet_id, reply_session_id, delta, balance_after, event_type, created_at)
       SELECT '${user}', w.id, s.id, -1, w.available_count, 'reply_consume', now() - interval '${daysAgo} days'
       FROM reply_ticket_wallets w, reply_sessions s
       WHERE w.user_id='${user}' AND s.user_id='${user}' AND s.idempotency_key='legacy-${daysAgo}-${i}'`,
    );
  }
}
async function upgrade(db: Client, user: string, session: string, reportId: string): Promise<any> {
  return call(db, 'm55_reply_ticket_fulfill_checkout_event', [
    `evt_${session}`, session, pi(session), UPGRADE, reportId, user, null, 1,
  ]);
}
/** Minimal PostgREST-shaped client so the application helpers run against the real schema. */
function appDb(db: Client): any {
  const run = async (sql: string, values: unknown[]) => {
    try {
      return { rows: (await db.query(sql, values)).rows, error: null };
    } catch (e) {
      return { rows: [], error: { code: (e as { code?: string }).code, message: (e as Error).message } };
    }
  };
  return {
    async rpc(fn: string, args: Record<string, unknown>) {
      const names = Object.keys(args);
      const { rows, error } = await run(
        `SELECT public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) AS r`,
        names.map((n) => args[n]),
      );
      return { data: rows[0]?.r ?? null, error };
    },
    from(table: string) {
      let columns = '*';
      let tail = '';
      const where: string[] = [];
      const values: unknown[] = [];
      const q: any = {
        select: (c: string) => ((columns = c), q),
        eq: (c: string, v: unknown) => (values.push(v), where.push(`${c}::text = $${values.length}::text`), q),
        order: (c: string) => ((tail = ` ORDER BY ${c} DESC`), q),
        limit: () => q,
        async maybeSingle() {
          const { rows, error } = await run(
            `SELECT ${columns} FROM public.${table} WHERE ${where.join(' AND ')}${tail} LIMIT 1`, values);
          return { data: rows[0] ?? null, error };
        },
      };
      return q;
    },
  };
}

/** Resolves true when the query is still blocked after a short wait. */
async function isBlocked(p: Promise<unknown>): Promise<boolean> {
  return Promise.race([
    p.then(() => false, () => false),
    new Promise<boolean>((r) => setTimeout(() => r(true), 250)),
  ]);
}

describe('dtr full refund rights on disposable postgres', { skip: ENABLED ? false : 'disposable_pg_not_provided', concurrency: false }, () => {
  before(async () => {
    const c = connect('postgres');
    await c.connect();
    const id = (await c.query(
      `SELECT current_setting('data_directory') d, inet_server_addr()::text a, current_setting('listen_addresses') l`,
    )).rows[0];
    assert.equal(realpathSync(id.d), realpathSync(DATA_DIR), 'server identity mismatch');
    assert.match(id.a, /^127\.0\.0\.1/);
    assert.equal(id.l, '127.0.0.1');
    for (const role of ['anon', 'authenticated', 'service_role']) {
      await c.query(
        `DO $$ BEGIN CREATE ROLE ${role} ${role === 'service_role' ? 'BYPASSRLS' : ''}; EXCEPTION WHEN duplicate_object THEN NULL; END $$`,
      );
    }
    await c.end();
    await admin(`CREATE DATABASE ${RUN}_before`);
    const b = connect(`${RUN}_before`);
    await b.connect();
    await b.query(PLATFORM_SQL);
    for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql') && f < TARGET).sort()) {
      if (file.startsWith('20260615000004')) {
        // Hosted state asserted by this migration but not created by the repository chain.
        await b.query('ALTER TABLE entitlement_rights ENABLE ROW LEVEL SECURITY');
      }
      try {
        await b.query(readFileSync(join(MIGRATIONS, file), 'utf8'));
      } catch (e) {
        throw new Error(`${file}: ${(e as Error).message}`);
      }
    }
    // The chain seeds one smoke-test wallet; tests own all data.
    await b.query('DELETE FROM reply_ticket_wallets');
    await b.end();
    await admin(`CREATE DATABASE ${RUN}_after TEMPLATE ${RUN}_before`);
    const a = connect(`${RUN}_after`);
    await a.connect();
    await a.query(readFileSync(join(MIGRATIONS, TARGET), 'utf8'));
    await a.end();
  });
  after(async () => {
    await admin(`DROP DATABASE IF EXISTS ${RUN}_after WITH (FORCE)`);
    await admin(`DROP DATABASE IF EXISTS ${RUN}_before WITH (FORCE)`);
  });

  // ── Existing customers ──
  it('keeps unrefunded pre-contract customers fully usable and never re-grants from an old URL', () =>
    withDb('after', async (db) => {
      await legacyPurchase(db, { user: 'u', product: FULL, session: 'old', included: 1, purchased: 4, daysAgo: 30 });
      await legacyConsume(db, 'u', 20);
      assert.equal(await spendable(db, 'u'), 4);
      const again = await fulfill(db, 'u', FULL, 'old');
      assert.equal(again.ok, true);
      assert.equal(again.fulfillment_newly_created, false);
      assert.equal(await spendable(db, 'u'), 4);
      await consumeN(db, 'u', 4);
      assert.equal((await consume(db, 'u', 'over')).error_code, 'WALLET_NO_BALANCE');
      const unattributed = await db.query(
        `SELECT count(*)::int n FROM reply_wallet_ledgers WHERE event_type='reply_consume' AND grant_ledger_id IS NULL`);
      assert.equal(unattributed.rows[0].n, 1, 'historical consumption stays unattributed');
    }));

  it('keeps wallet units that have no ledger grant row usable', () =>
    withDb('after', async (db) => {
      await legacyPurchase(db, { user: 'u', product: FULL, session: 'old', included: 1, purchased: 4, daysAgo: 30 });
      await db.query(`DELETE FROM reply_wallet_ledgers`);
      assert.equal(await spendable(db, 'u'), 5);
      await consumeN(db, 'u', 5);
      assert.equal(await spendable(db, 'u'), 0);
      const w = await wallet(db, 'u');
      assert.deepEqual([w.initial_included_count, w.purchased_count, w.consumed_count, w.available_count], [1, 4, 5, 0]);
    }));

  // ── Grant validity and ambiguity ──
  it('R1.1 provenance-less unused FULL cannot be spent after full refund', () =>
    withDb('after', async (db) => {
      await legacyPurchase(db, { user: 'u', product: FULL, session: 'old', included: 1, purchased: 4, daysAgo: 30 });
      assert.equal((await refund(db, 'u', FULL, 'old')).outcome, 'succeeded');
      assert.equal(await spendable(db, 'u'), 0);
      assert.equal((await consume(db, 'u', 'x')).ok, false);
    }));

  it('evidence alone blocks spending before reconciliation runs', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', FULL, 's1');
      await observe(db, 'u', FULL, 's1');
      assert.equal(await spendable(db, 'u'), 0);
      assert.equal((await consume(db, 'u', 'x')).ok, false);
    }));

  it('R1.2 unattributed history followed by an attributed FULL purchase and its refund leaves nothing spendable', () =>
    withDb('after', async (db) => {
      await legacyPurchase(db, { user: 'u', product: LIGHT, session: 'l', included: 1, purchased: 0, daysAgo: 30 });
      await legacyConsume(db, 'u', 20);
      await fulfill(db, 'u', FULL, 'f');
      assert.equal(await spendable(db, 'u'), 4);
      assert.equal((await refund(db, 'u', FULL, 'f')).outcome, 'succeeded');
      assert.equal(await spendable(db, 'u'), 0);
    }));

  it('R1.3 preserves the guaranteed independent minimum and restricts only the ambiguous unit', () =>
    withDb('after', async (db) => {
      await legacyPurchase(db, { user: 'u', product: LIGHT, session: 'l', included: 1, purchased: 0, daysAgo: 30 });
      await db.query(
        `INSERT INTO reply_wallet_ledgers (user_id, wallet_id, delta, balance_after, event_type, source_of_grant,
           stripe_checkout_session_id, stripe_payment_intent_id, product_key, created_at)
         SELECT 'u', id, 4, 5, 'purchase_grant','PURCHASE','up','pi_up','${UPGRADE}', now() - interval '25 days' FROM reply_ticket_wallets;
         UPDATE reply_ticket_wallets SET purchased_count=4, available_count=5`);
      await legacyConsume(db, 'u', 20);
      const r = await refund(db, 'u', LIGHT, 'l');
      assert.equal(r.outcome, 'durable_unresolved');
      assert.equal(r.reason, 'historical_consumption_unattributed');
      assert.equal(await spendable(db, 'u'), 3);
      const w = await wallet(db, 'u');
      assert.equal(w.available_count, 4, 'restricted unit is retained, not confiscated');
      assert.equal(w.status, 'active');
      await consumeN(db, 'u', 3);
      assert.equal((await consume(db, 'u', 'x')).ok, false);
      // Separately authorized attribution evidence later resolves it without a new contract.
      await db.query(
        `UPDATE reply_wallet_ledgers SET grant_ledger_id=(SELECT id FROM reply_wallet_ledgers WHERE event_type='included_grant')
         WHERE event_type='reply_consume' AND grant_ledger_id IS NULL`);
      assert.equal((await reconcile(db, 'u', LIGHT, 'l')).outcome, 'succeeded');
      assert.equal(await spendable(db, 'u'), 1);
    }));

  it('D3 a later upgrade loses spendability when it is itself refunded, and that resolves the earlier refund', () =>
    withDb('after', async (db) => {
      await legacyPurchase(db, { user: 'u', product: LIGHT, session: 'l', included: 1, purchased: 0, daysAgo: 30 });
      await db.query(
        `INSERT INTO reply_wallet_ledgers (user_id, wallet_id, delta, balance_after, event_type, source_of_grant,
           stripe_checkout_session_id, stripe_payment_intent_id, product_key, created_at)
         SELECT 'u', id, 4, 5, 'purchase_grant','PURCHASE','up','pi_up','${UPGRADE}', now() - interval '25 days' FROM reply_ticket_wallets;
         UPDATE reply_ticket_wallets SET purchased_count=4, available_count=5`);
      await legacyConsume(db, 'u', 20);
      await refund(db, 'u', LIGHT, 'l');
      assert.equal(await spendable(db, 'u'), 3);
      await refund(db, 'u', UPGRADE, 'up');
      assert.equal(await spendable(db, 'u'), 0);
      const open = await db.query(`SELECT count(*)::int n FROM m55_dtr_full_refund_rights_reconciliations_v1 WHERE status<>'succeeded'`);
      assert.equal(open.rows[0].n, 0);
    }));

  it('D1/R6 does not allocate new consumption to a possibly exhausted included grant', () =>
    withDb('after', async (db) => {
      await legacyPurchase(db, { user: 'u', product: FULL, session: 'old', included: 1, purchased: 4, daysAgo: 30 });
      await legacyConsume(db, 'u', 20);
      await consumeN(db, 'u', 1);
      const g = await db.query(
        `SELECT g.event_type FROM reply_wallet_ledgers c JOIN reply_wallet_ledgers g ON g.id=c.grant_ledger_id WHERE c.event_type='reply_consume'`);
      assert.deepEqual(g.rows, [{ event_type: 'purchase_grant' }]);
    }));

  it('restricts only the unprovable grant when its purchase cannot be determined', () =>
    withDb('after', async (db) => {
      await legacyPurchase(db, { user: 'u', product: LIGHT, session: 'l', included: 0, purchased: 0, daysAgo: 30 });
      await legacyPurchase(db, { user: 'u', product: FULL, session: 'f', included: 1, purchased: 4, daysAgo: 29 });
      const r = await refund(db, 'u', FULL, 'f');
      assert.equal(r.outcome, 'durable_unresolved');
      assert.equal(r.reason, 'grant_provenance_missing');
      assert.equal(await spendable(db, 'u'), 0);
      const w = await wallet(db, 'u');
      assert.deepEqual([w.initial_included_count, w.purchased_count, w.available_count], [1, 0, 1]);
      assert.equal((await entitlement(db, 'u', LIGHT)).status, 'active');
    }));

  it('Decision 1 consumes included first, then purchased grants chronologically', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', LIGHT, 'l');
      await upgrade(db, 'u', 'up', await (async () => { const id = await report(db, 'u', LIGHT, 'l'); await relink(db, 'u', id); return id; })());
      await consumeN(db, 'u', 2);
      const g = await db.query(
        `SELECT g.event_type FROM reply_wallet_ledgers c JOIN reply_wallet_ledgers g ON g.id=c.grant_ledger_id
         WHERE c.event_type='reply_consume' ORDER BY c.created_at, c.id`);
      assert.deepEqual(g.rows.map((x) => x.event_type), ['included_grant', 'purchase_grant']);
    }));

  it('an independent second wallet of the same user is unaffected by a refund', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', FULL, 's1');
      const names = await db.query(
        `SELECT conname n FROM pg_constraint WHERE conrelid='reply_ticket_wallets'::regclass AND contype='u'`);
      for (const { n } of names.rows) await db.query(`ALTER TABLE reply_ticket_wallets DROP CONSTRAINT "${n}"`);
      const second = (await db.query(
        `INSERT INTO reply_ticket_wallets (user_id, initial_included_count, purchased_count, consumed_count, available_count, status)
         VALUES ('u',0,2,0,2,'active') RETURNING id`)).rows[0].id;
      await db.query(
        `INSERT INTO reply_wallet_ledgers (user_id, wallet_id, delta, balance_after, event_type, source_of_grant,
           stripe_checkout_session_id, stripe_payment_intent_id, product_key)
         VALUES ('u','${second}',2,2,'purchase_grant','PURCHASE','other','pi_other','additional_reply_ticket')`);
      assert.equal((await refund(db, 'u', FULL, 's1')).outcome, 'succeeded');
      assert.equal(await call(db, 'm55_dtr_wallet_spendable_count_v1', [second]), 2);
      assert.equal(await spendable(db, 'u'), 2);
    }));

  it('live counts ignore refunded history when a cheaper report is bought afterwards', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', FULL, 'f');
      await consumeN(db, 'u', 5);
      await refund(db, 'u', FULL, 'f');
      await fulfill(db, 'u', LIGHT, 'l');
      const w = await wallet(db, 'u');
      assert.deepEqual([w.initial_included_count, w.purchased_count], [2, 4], 'lifetime counters keep history');
      assert.deepEqual(await call(db, 'm55_dtr_wallet_live_counts_v1', [w.id]), { included: 1, purchased: 0 });
      assert.equal(await spendable(db, 'u'), 1);
    }));

  it('another user’s wallet is never affected', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', FULL, 's1');
      await fulfill(db, 'v', FULL, 's2');
      await refund(db, 'u', FULL, 's1');
      assert.equal(await spendable(db, 'u'), 0);
      assert.equal(await spendable(db, 'v'), 5);
    }));

  // ── Purchase-specific rights, both orders ──
  for (const order of [[LIGHT, FULL], [FULL, LIGHT]] as const) {
    it(`both family purchases refunded (${order[0]} first) leaves nothing spendable`, () =>
      withDb('after', async (db) => {
        await fulfill(db, 'u', LIGHT, `s_${LIGHT}`);
        await fulfill(db, 'u', FULL, `s_${FULL}`);
        assert.equal(await spendable(db, 'u'), 5, 'concurrently valid purchases share the 1+4 benefit');
        assert.equal((await refund(db, 'u', order[0], `s_${order[0]}`)).outcome, 'succeeded');
        assert.equal(await spendable(db, 'u'), order[0] === LIGHT ? 5 : 1);
        assert.equal((await entitlement(db, 'u', order[1])).status, 'active');
        assert.equal((await refund(db, 'u', order[1], `s_${order[1]}`)).outcome, 'succeeded');
        assert.equal(await spendable(db, 'u'), 0);
        const rights = await db.query(`SELECT count(*)::int n FROM entitlement_rights WHERE user_id='u'`);
        assert.equal(rights.rows[0].n, 0);
      }));
  }

  it('four shared consumes then LIGHT refund leaves 1 spendable unit (no replenishment)', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', LIGHT, 'l');
      await fulfill(db, 'u', FULL, 'f');
      await consumeN(db, 'u', 4);
      assert.equal(await spendable(db, 'u'), 1);
      assert.equal((await refund(db, 'u', LIGHT, 'l')).outcome, 'succeeded');
      assert.equal(await spendable(db, 'u'), 1);
      assert.equal((await entitlement(db, 'u', FULL)).status, 'active');
    }));

  it('legacy entitlement revoke without refund evidence blocks spendable rights (old runtime on new schema)', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', FULL, 's1');
      assert.equal(await spendable(db, 'u'), 5);
      await db.query(`UPDATE entitlements SET status='revoked' WHERE user_id='u' AND product_id=$1`, [FULL]);
      assert.equal(await spendable(db, 'u'), 0);
    }));

  it('LIGHT refund never leaves a unit that originates from the refunded session spendable', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', LIGHT, 'l');
      await fulfill(db, 'u', FULL, 'f');
      await refund(db, 'u', LIGHT, 'l');
      const g = await db.query(
        `SELECT checkout_session_id s, remaining, state FROM m55_dtr_wallet_grants_v1((SELECT id FROM reply_ticket_wallets)) WHERE remaining>0`);
      assert.ok(g.rows.every((x) => x.s === 'f' && x.state === 'valid'));
    }));

  it('LIGHT refund preserves an independently purchased upgrade', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', LIGHT, 'l');
      const id = await report(db, 'u', LIGHT, 'l');
      await relink(db, 'u', id);
      assert.equal((await upgrade(db, 'u', 'up', id)).status, 'processed');
      await refund(db, 'u', LIGHT, 'l');
      assert.equal(await spendable(db, 'u'), 4);
    }));

  // ── Repurchase benefit matrix, both refund orders ──
  for (const [product, used, expected] of [
    [LIGHT, 0, 1], [LIGHT, 1, 1], [FULL, 0, 5], [FULL, 1, 5], [FULL, 3, 5], [FULL, 5, 5],
  ] as const) {
    for (const refundFirst of [true, false]) {
      it(`${product} used ${used}: repurchase yields ${expected} (${refundFirst ? 'refund first' : 'repurchase first'})`, () =>
        withDb('after', async (db) => {
          await fulfill(db, 'u', product, 'old');
          await consumeN(db, 'u', used);
          if (refundFirst) {
            await refund(db, 'u', product, 'old');
            assert.equal(await spendable(db, 'u'), 0);
          }
          assert.equal((await fulfill(db, 'u', product, 'new')).ok, true);
          if (!refundFirst) assert.equal((await refund(db, 'u', product, 'old')).outcome, 'succeeded');
          assert.equal(await spendable(db, 'u'), expected);
          assert.deepEqual(await entitlement(db, 'u', product), { status: 'active', stripe_session_id: 'new' });
          const w = await wallet(db, 'u');
          assert.equal(w.consumed_count, used, 'historical consumption preserved');
          await fulfill(db, 'u', product, 'new');
          await fulfill(db, 'u', product, 'new');
          assert.equal(await spendable(db, 'u'), expected, 'duplicate fulfillment adds nothing');
          await consumeN(db, 'u', expected, 'after');
          assert.equal((await consume(db, 'u', 'over')).ok, false);
        }));
    }
  }

  it('repurchase after an unresolved legacy refund still receives the full benefit', () =>
    withDb('after', async (db) => {
      await legacyPurchase(db, { user: 'u', product: LIGHT, session: 'l', included: 0, purchased: 0, daysAgo: 30 });
      await legacyPurchase(db, { user: 'u', product: FULL, session: 'f', included: 1, purchased: 4, daysAgo: 29 });
      await refund(db, 'u', FULL, 'f');
      await fulfill(db, 'u', FULL, 'f2');
      assert.ok((await spendable(db, 'u')) >= 4);
      const w = await wallet(db, 'u');
      assert.equal(w.available_count, 5);
    }));

  // ── Entitlement, stale URL and refund-first ──
  it('old success URL cannot restore refunded rights or replace a newer purchase', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', FULL, 'old');
      await refund(db, 'u', FULL, 'old');
      assert.equal((await fulfill(db, 'u', FULL, 'old')).reason, 'purchase_refunded');
      await fulfill(db, 'u', FULL, 'new');
      assert.equal((await fulfill(db, 'u', FULL, 'old')).reason, 'purchase_refunded');
      assert.deepEqual(await entitlement(db, 'u', FULL), { status: 'active', stripe_session_id: 'new' });
      assert.equal(await spendable(db, 'u'), 5);
    }));

  it('old URL of a purchase revoked before this contract does not reactivate it', () =>
    withDb('after', async (db) => {
      await legacyPurchase(db, { user: 'u', product: FULL, session: 'old', included: 1, purchased: 4, daysAgo: 30 });
      await db.query(`UPDATE entitlements SET status='revoked'`);
      assert.equal((await fulfill(db, 'u', FULL, 'old')).reason, 'purchase_revoked');
      assert.equal((await entitlement(db, 'u', FULL)).status, 'revoked');
    }));

  it('refund of the newer purchase falls back to an older valid purchase of the same product', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', LIGHT, 'a');
      await fulfill(db, 'u', LIGHT, 'b');
      assert.equal((await refund(db, 'u', LIGHT, 'b')).entitlement_disposition, 'rebound_to_independent_purchase');
      assert.deepEqual(await entitlement(db, 'u', LIGHT), { status: 'active', stripe_session_id: 'a' });
      assert.equal(await spendable(db, 'u'), 1);
    }));

  it('refund before fulfillment is durable, succeeds, and blocks later fulfillment', () =>
    withDb('after', async (db) => {
      const r = await refund(db, 'u', FULL, 's1');
      assert.equal(r.outcome, 'succeeded');
      assert.equal(r.entitlement_disposition, 'refund_before_fulfillment');
      assert.equal((await fulfill(db, 'u', FULL, 's1')).reason, 'purchase_refunded');
      assert.equal(await entitlement(db, 'u', FULL), undefined);
      assert.equal(await wallet(db, 'u'), undefined);
      assert.equal((await fulfill(db, 'u', FULL, 's2')).ok, true);
      assert.equal(await spendable(db, 'u'), 5);
    }));

  it('evidence without a provable owner blocks fulfillment and invents no identity', () =>
    withDb('after', async (db) => {
      assert.equal((await observe(db, null, null, 's1')).ok, true);
      assert.equal((await fulfill(db, 'u', FULL, 's1')).reason, 'purchase_refunded');
      const o = await db.query(`SELECT user_id, product_id FROM m55_dtr_full_refund_charge_observations_v1`);
      assert.deepEqual(o.rows, [{ user_id: null, product_id: null }]);
      assert.equal((await observe(db, 'u', FULL, 's1')).ok, true);
      assert.equal((await reconcile(db, 'u', FULL, 's1')).outcome, 'succeeded');
    }));

  it('duplicate refund events are idempotent; missing evidence, partial refund and wrong identity are rejected', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', FULL, 's1');
      await assert.rejects(reconcile(db, 'u', FULL, 's1'), /M55_DTR_FULL_REFUND_EVIDENCE_MISSING/);
      const partial = await call(db, 'm55_dtr_record_full_refund_charge_observation_v1', [pi('s1'), 's1', 'u', FULL, 1480, 740, 'e']);
      assert.equal(partial.reason, 'invalid_observation');
      assert.equal(await spendable(db, 'u'), 5);
      assert.equal((await observe(db, 'other', FULL, 's1')).ok, false);
      await refund(db, 'u', FULL, 's1');
      await assert.rejects(reconcile(db, 'u', LIGHT, 's1'), /IDENTITY_MISMATCH/);
      assert.equal((await refund(db, 'u', FULL, 's1')).outcome, 'already_reconciled');
      const n = await db.query(`SELECT COALESCE(sum(delta),0)::int n FROM reply_wallet_ledgers WHERE event_type='recovery_adjust'`);
      assert.equal(n.rows[0].n, -5);
    }));

  it('a failure inside reconciliation or fulfillment persists nothing and can be retried', () =>
    withDb('after', async (db) => {
      await db.query(`CREATE FUNCTION boom() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'boom'; END $$;
        CREATE TRIGGER z_boom BEFORE INSERT ON reply_wallet_ledgers FOR EACH ROW EXECUTE FUNCTION boom()`);
      await assert.rejects(fulfill(db, 'u', FULL, 's1'), /boom/);
      assert.equal(await entitlement(db, 'u', FULL), undefined);
      assert.equal((await db.query(`SELECT count(*)::int n FROM one_time_fulfillments`)).rows[0].n, 0);
      await db.query(`DROP TRIGGER z_boom ON reply_wallet_ledgers`);
      await fulfill(db, 'u', FULL, 's1');
      await observe(db, 'u', FULL, 's1');
      await db.query(`CREATE TRIGGER z_boom BEFORE INSERT ON reply_wallet_ledgers FOR EACH ROW EXECUTE FUNCTION boom()`);
      await assert.rejects(reconcile(db, 'u', FULL, 's1'), /boom/);
      assert.equal((await entitlement(db, 'u', FULL)).status, 'active');
      await db.query(`DROP TRIGGER z_boom ON reply_wallet_ledgers`);
      assert.equal((await reconcile(db, 'u', FULL, 's1')).outcome, 'succeeded');
    }));

  // ── Concurrency on independent connections ──
  for (const first of ['refund', 'repurchase'] as const) {
    it(`refund versus repurchase serializes and keeps the new benefit (${first} holds the lock first)`, () =>
      withDb('after', async (a, open) => {
        const b = await open();
        await fulfill(a, 'u', FULL, 'old');
        await consumeN(a, 'u', 3);
        await observe(a, 'u', FULL, 'old');
        const ops = {
          refund: (c: Client) => reconcile(c, 'u', FULL, 'old'),
          repurchase: (c: Client) => fulfill(c, 'u', FULL, 'new'),
        };
        await a.query('BEGIN');
        await ops[first](a);
        const second = ops[first === 'refund' ? 'repurchase' : 'refund'](b);
        assert.equal(await isBlocked(second), true);
        await a.query('COMMIT');
        assert.equal((await second).ok, true);
        assert.equal(await spendable(a, 'u'), 5);
        assert.deepEqual(await entitlement(a, 'u', FULL), { status: 'active', stripe_session_id: 'new' });
      }));
  }

  for (const first of ['refund', 'consume'] as const) {
    it(`refund versus consume never over-consumes or over-revokes (${first} first)`, () =>
      withDb('after', async (a, open) => {
        const b = await open();
        await fulfill(a, 'u', FULL, 's1');
        await consumeN(a, 'u', 1);
        if (first === 'consume') {
          await a.query('BEGIN');
          assert.equal((await consume(a, 'u', 'race')).ok, true);
          await observe(b, 'u', FULL, 's1');
          const r = reconcile(b, 'u', FULL, 's1');
          assert.equal(await isBlocked(r), true);
          await a.query('COMMIT');
          assert.equal((await r).outcome, 'succeeded');
        } else {
          await observe(a, 'u', FULL, 's1');
          await a.query('BEGIN');
          await reconcile(a, 'u', FULL, 's1');
          const c = consume(b, 'u', 'race');
          assert.equal(await isBlocked(c), true);
          await a.query('COMMIT');
          assert.equal((await c).ok, false);
        }
        const w = await wallet(a, 'u');
        const used = first === 'consume' ? 2 : 1;
        assert.deepEqual([w.consumed_count, w.available_count, w.initial_included_count + w.purchased_count], [used, 0, used]);
      }));
  }

  it('concurrent first fulfillment creates one wallet and one benefit; concurrent refunds revoke once', () =>
    withDb('after', async (a, open) => {
      const b = await open();
      const r = await Promise.all([fulfill(a, 'u', FULL, 's1'), fulfill(b, 'u', FULL, 's1')]);
      assert.equal(r.filter((x) => x.fulfillment_newly_created).length, 1);
      assert.equal((await a.query(`SELECT count(*)::int n FROM reply_ticket_wallets`)).rows[0].n, 1);
      assert.equal(await spendable(a, 'u'), 5);
      await observe(a, 'u', FULL, 's1');
      const q = await Promise.all([reconcile(a, 'u', FULL, 's1'), reconcile(b, 'u', FULL, 's1')]);
      assert.deepEqual(q.map((x) => x.outcome).sort(), ['already_reconciled', 'succeeded']);
    }));

  // ── Reports ──
  it('R7 surviving LIGHT report can consume after FULL refund', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', LIGHT, 'l');
      const light = await report(db, 'u', LIGHT, 'l');
      await relink(db, 'u', light);
      await fulfill(db, 'u', FULL, 'f');
      const full = await report(db, 'u', FULL, 'f');
      await relink(db, 'u', full);
      assert.equal((await wallet(db, 'u')).report_instance_id, full);
      await refund(db, 'u', FULL, 'f');
      assert.equal((await wallet(db, 'u')).report_instance_id, light);
      assert.equal((await consume(db, 'u', 'light', light)).ok, true);
      assert.equal((await consume(db, 'u', 'full', full)).error_code, 'WALLET_NOT_FOUND');
    }));

  it('R4 repurchase uses the retained snapshot without rewriting its history', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', LIGHT, 'old');
      const id = await report(db, 'u', LIGHT, 'old');
      await relink(db, 'u', id);
      await consumeN(db, 'u', 1);
      await refund(db, 'u', LIGHT, 'old');
      assert.equal((await relink(db, 'u', id)).reason, 'report_not_paid');
      await fulfill(db, 'u', LIGHT, 'new');
      assert.equal((await relink(db, 'u', id)).ok, true);
      assert.equal((await consume(db, 'u', 'again', id)).ok, true);
      const s = await db.query(`SELECT checkout_session_id FROM dtr_report_snapshots`);
      assert.deepEqual(s.rows, [{ checkout_session_id: 'old' }]);
    }));

  it('relink rejects another user’s report', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', LIGHT, 'l');
      await fulfill(db, 'v', LIGHT, 'm');
      assert.equal((await relink(db, 'u', await report(db, 'v', LIGHT, 'm'))).reason, 'report_not_owned');
    }));

  // ── Ticket and upgrade lane ──
  it('upgrade fulfillment ignores refunded history in the cap, is idempotent per purchase, and respects refund-first', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', FULL, 'f');
      await consumeN(db, 'u', 5);
      await refund(db, 'u', FULL, 'f');
      await fulfill(db, 'u', LIGHT, 'l');
      const id = await report(db, 'u', LIGHT, 'l');
      await relink(db, 'u', id);
      assert.equal((await upgrade(db, 'u', 'up', id)).status, 'processed');
      assert.equal(await spendable(db, 'u'), 5);
      const again = await call(db, 'm55_reply_ticket_fulfill_checkout_event', ['evt_2', 'up', pi('up'), UPGRADE, id, 'u', null, 1]);
      assert.equal(again.status, 'duplicate_noop');
      await refund(db, 'u', UPGRADE, 'up');
      await observe(db, 'u', UPGRADE, 'up2');
      assert.equal((await upgrade(db, 'u', 'up2', id)).reason, 'purchase_refunded');
      assert.equal(await spendable(db, 'u'), 1);
    }));

  it('generate commit attributes consumption and stops at the spendable balance', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', LIGHT, 'l');
      for (const [key, ok] of [['a', true], ['b', false]] as const) {
        const s = (await db.query(
          `INSERT INTO reply_sessions (user_id, theme, input_mode, selected_subquestions_json, idempotency_key, status)
           VALUES ('u','core','free','[]',$1,'accepted') RETURNING id`, [`gen-${key}`])).rows[0].id;
        const r = await call(db, 'm55_reply_generate_commit', ['u', s, { theme: 'core', version: '1.1' }, 'core', null]);
        assert.equal(r.ok, ok, JSON.stringify(r));
      }
      const c = await db.query(`SELECT count(grant_ledger_id)::int n FROM reply_wallet_ledgers WHERE event_type='reply_consume'`);
      assert.equal(c.rows[0].n, 1);
    }));

  // ── Authorization ──
  it('API roles cannot execute any rights function or read evidence; service_role can run the full lifecycle', () =>
    withDb('after', async (db) => {
      const fns = (await db.query(
        `SELECT p.oid::regprocedure::text f, p.pronargs n FROM pg_proc p WHERE p.pronamespace='public'::regnamespace
         AND p.prorettype <> 'trigger'::regtype
         AND (p.proname LIKE 'm55\\_dtr\\_%' OR p.proname IN ('m55_consult_reply_commit','m55_reply_generate_commit',
           'm55_reply_ticket_fulfill_checkout_event','m55_account_deletion_process_v1','m55_account_deletion_process_dtr_prev_v1'))`)).rows;
      assert.ok(fns.length > 25);
      for (const role of ['anon', 'authenticated']) {
        await db.query(`SET ROLE ${role}`);
        for (const { f } of fns) {
          const types = f.slice(f.indexOf('(') + 1, -1);
          const args = types ? types.split(',').map((t: string) => `NULL::${t}`).join(',') : '';
          await assert.rejects(db.query(`SELECT * FROM ${f.slice(0, f.indexOf('('))}(${args})`), /permission denied for function/, `${role} ${f}`);
        }
        for (const t of ['m55_dtr_wallet_runtime_v1', 'm55_dtr_full_refund_charge_observations_v1',
          'm55_dtr_full_refund_rights_reconciliations_v1', 'm55_dtr_full_refund_grant_revocations_v1']) {
          await assert.rejects(db.query(`SELECT * FROM ${t}`), /permission denied/);
        }
        await db.query('RESET ROLE');
      }
      const definer = await db.query(
        `SELECT p.proname FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname LIKE 'm55\\_dtr\\_%'
         AND NOT COALESCE(array_to_string(p.proconfig,',') LIKE '%search_path=public, pg_temp%', false)`);
      assert.deepEqual(definer.rows, []);
      await db.query('SET ROLE service_role');
      for (const internal of [`m55_dtr_begin_wallet_rpc_v1()`, `m55_dtr_issue_contracted_grant_v1('u','${FULL}','s','p','included')`]) {
        await assert.rejects(db.query(`SELECT ${internal}`), /permission denied/);
      }
      await assert.rejects(db.query(`UPDATE m55_dtr_wallet_runtime_v1 SET value='false'`), /permission denied/);
      await fulfill(db, 'u', FULL, 's1');
      await consumeN(db, 'u', 1);
      assert.equal(await spendable(db, 'u'), 4);
      assert.equal((await refund(db, 'u', FULL, 's1')).outcome, 'succeeded');
      assert.equal((await fulfill(db, 'u', FULL, 's2')).ok, true);
      assert.equal(await spendable(db, 'u'), 5);
      await db.query('RESET ROLE');
    }));

  // ── Account deletion ──
  it('account deletion pseudonymizes retained refund evidence with the canonical subject', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'user_raw', FULL, 's1');
      await consumeN(db, 'user_raw', 1);
      await refund(db, 'user_raw', FULL, 's1');
      await db.query('SET ROLE service_role');
      const del = () => call(db, 'm55_account_deletion_process_v1', ['svix_1', 'user.deleted', 'user_raw', '0123456789abcdef']);
      const first = await del();
      assert.equal(first.status, 'succeeded', JSON.stringify(first));
      assert.equal((await del()).status, 'succeeded');
      await db.query('RESET ROLE');
      const subject = (await db.query(`SELECT deletion_subject_id s FROM clerk_webhook_events`)).rows[0].s;
      assert.match(subject, /^m55-del:[0-9a-f]{32}$/);
      for (const t of ['m55_dtr_full_refund_charge_observations_v1', 'm55_dtr_full_refund_rights_reconciliations_v1', 'one_time_fulfillments']) {
        assert.deepEqual((await db.query(`SELECT user_id FROM ${t}`)).rows, [{ user_id: subject }], t);
      }
      const tables = await db.query(
        `SELECT table_name t, column_name c FROM information_schema.columns WHERE table_schema='public' AND data_type IN ('text','jsonb')`);
      for (const { t, c } of tables.rows) {
        const hit = await db.query(`SELECT 1 FROM "${t}" WHERE "${c}"::text LIKE '%user_raw%' LIMIT 1`);
        assert.equal(hit.rowCount, 0, `raw user id remains in ${t}.${c}`);
      }
    }));

  // ── R6 economic evidence ──
  it('R6 succeeded-refund evidence is honoured without a charge observation and is not modified', () =>
    withDb('after', async (db) => {
      await fulfill(db, 'u', FULL, 's1');
      await db.query(`SET session_replication_role = replica;
        INSERT INTO m55_r6_purchase_money_evidence (purchase_money_evidence_id, canonical_payment_evidence_id, gross_customer_paid_jpy,
          currency, authoritative_tax_amount_present, discount_amount_jpy, discount_state, source_capture_version)
        VALUES ('00000000-0000-4000-8000-0000000000aa', gen_random_uuid(), 1480, 'jpy', false, 0,
          (SELECT (regexp_match(pg_get_constraintdef(oid), '''([^'']+)'''))[1] FROM pg_constraint
            WHERE conrelid='m55_r6_purchase_money_evidence'::regclass AND pg_get_constraintdef(oid) LIKE '%discount_state%' LIMIT 1),
          (SELECT COALESCE((SELECT (regexp_match(pg_get_constraintdef(oid), '''([^'']+)'''))[1] FROM pg_constraint
            WHERE conrelid='m55_r6_purchase_money_evidence'::regclass AND pg_get_constraintdef(oid) LIKE '%source_capture_version%' LIMIT 1), 'v1')))`);
      const add = (id: string, amount: number) => db.query(
        `INSERT INTO m55_r6_refund_economic_evidence (purchase_money_evidence_id, stripe_event_id, stripe_event_type,
           stripe_event_created_at_ms, provider_refund_id, provider_refund_created_at_ms, payment_intent_id, amount_jpy, currency,
           refund_status, source_capture_version)
         VALUES ('00000000-0000-4000-8000-0000000000aa', $1,
           (SELECT COALESCE((SELECT (regexp_match(pg_get_constraintdef(oid), '''([^'']+)'''))[1] FROM pg_constraint
             WHERE conrelid='m55_r6_refund_economic_evidence'::regclass AND pg_get_constraintdef(oid) LIKE '%stripe_event_type%' LIMIT 1),'refund.updated')),
           1, $2, 1, 'pi_s1', $3, 'jpy', 'succeeded',
           (SELECT COALESCE((SELECT (regexp_match(pg_get_constraintdef(oid), '''([^'']+)'''))[1] FROM pg_constraint
             WHERE conrelid='m55_r6_refund_economic_evidence'::regclass AND pg_get_constraintdef(oid) LIKE '%source_capture_version%' LIMIT 1),'v1')))`,
        [`evt_${id}`, `re_${id}`, amount]);
      const dupRefundId = 're_dup_same';
      await db.query(
        `INSERT INTO m55_r6_refund_economic_evidence (purchase_money_evidence_id, stripe_event_id, stripe_event_type,
           stripe_event_created_at_ms, provider_refund_id, provider_refund_created_at_ms, payment_intent_id, amount_jpy, currency,
           refund_status, source_capture_version)
         VALUES ('00000000-0000-4000-8000-0000000000aa', 'evt_created', 'refund.created', 1, $1, 1, 'pi_s1', 740, 'jpy', 'succeeded',
           (SELECT COALESCE((SELECT (regexp_match(pg_get_constraintdef(oid), '''([^'']+)'''))[1] FROM pg_constraint
             WHERE conrelid='m55_r6_refund_economic_evidence'::regclass AND pg_get_constraintdef(oid) LIKE '%source_capture_version%' LIMIT 1),'v1')))`,
        [dupRefundId],
      );
      await db.query(
        `INSERT INTO m55_r6_refund_economic_evidence (purchase_money_evidence_id, stripe_event_id, stripe_event_type,
           stripe_event_created_at_ms, provider_refund_id, provider_refund_created_at_ms, payment_intent_id, amount_jpy, currency,
           refund_status, source_capture_version)
         VALUES ('00000000-0000-4000-8000-0000000000aa', 'evt_updated', 'refund.updated', 2, $1, 2, 'pi_s1', 740, 'jpy', 'succeeded',
           (SELECT COALESCE((SELECT (regexp_match(pg_get_constraintdef(oid), '''([^'']+)'''))[1] FROM pg_constraint
             WHERE conrelid='m55_r6_refund_economic_evidence'::regclass AND pg_get_constraintdef(oid) LIKE '%source_capture_version%' LIMIT 1),'v1')))`,
        [dupRefundId],
      );
      await assert.rejects(reconcile(db, 'u', FULL, 's1'), /EVIDENCE_MISSING/);
      assert.equal(await spendable(db, 'u'), 5, 'partial refund keeps rights (latest-per-refund-id, not summed events)');
      const failedAfter = async () => db.query(
        `INSERT INTO m55_r6_refund_economic_evidence (purchase_money_evidence_id, stripe_event_id, stripe_event_type,
           stripe_event_created_at_ms, provider_refund_id, provider_refund_created_at_ms, payment_intent_id, amount_jpy, currency,
           refund_status, source_capture_version)
         VALUES ('00000000-0000-4000-8000-0000000000aa', 'evt_failed', 'refund.updated', 3, $1, 3, 'pi_s1', 740, 'jpy', 'failed',
           (SELECT COALESCE((SELECT (regexp_match(pg_get_constraintdef(oid), '''([^'']+)'''))[1] FROM pg_constraint
             WHERE conrelid='m55_r6_refund_economic_evidence'::regclass AND pg_get_constraintdef(oid) LIKE '%source_capture_version%' LIMIT 1),'v1')))`,
        [dupRefundId],
      );
      await failedAfter();
      assert.equal(
        (await db.query(`SELECT public.m55_dtr_r6_full_refund_evidence_v1('pi_s1') v`)).rows[0].v,
        false,
        'failed canonical status supersedes earlier succeeded row',
      );
      await add('a', 740);
      await add('b', 740);
      await db.query(`SET session_replication_role = DEFAULT`);
      assert.equal((await reconcile(db, 'u', FULL, 's1')).outcome, 'succeeded');
      assert.equal(await spendable(db, 'u'), 0);
      assert.equal(
        Number((await db.query(`SELECT public.m55_dtr_r6_effective_refund_total_jpy_v1('pi_s1') s`)).rows[0].s),
        1480,
      );
    }));

  // ── Application helpers on the real schema ──
  it('application helpers fulfil, link, display, refund and repurchase consistently', () =>
    withDb('after', async (db) => {
      const app = appDb(db);
      const buy = (session: string) => fulfillSavedReportPurchaseV1(app, {
        userId: 'u', productId: FULL, checkoutSessionId: session, paymentIntentId: pi(session), eventId: `evt_${session}`,
      });
      const identity = { productId: FULL, checkoutSessionId: 's1', paymentIntentId: pi('s1') };
      assert.deepEqual(await buy('s1'), { ok: true, fulfillmentNewlyCreated: true });
      assert.deepEqual(await grantInitialIncludedReplyIfNeeded(app, 'u', identity), { applied: false, reason: 'already_granted' });
      assert.equal((await grantPurchasedTopUpToFullEquivalentIfNeeded(app, 'u', identity)).applied, false);
      const id = await report(db, 'u', FULL, 's1');
      assert.equal((await relinkSavedReportWalletV1(app, 'u', id)).ok, true);
      const w = await wallet(db, 'u');
      const same = async (n: number) => {
        assert.equal(await readWalletSpendableCountV1(app, w.id), n);
        assert.equal((await readReplyWalletProbe(app, 'u', id)).availableCount, n);
        assert.equal(await spendable(db, 'u'), n);
      };
      await same(5);
      assert.equal((await resolveSavedReportProductPaidStateV1(app, 'u', FULL)).kind, 'paid');

      const refundIt = () => applyFullRefundSavedReportAccessRevocationV1({
        db: app, userId: 'u', productId: FULL, checkoutSessionId: 's1', paymentIntentId: pi('s1'),
      });
      assert.equal((await refundIt()).ok, false, 'no evidence yet');
      assert.deepEqual(await recordFullRefundChargeObservationV1({
        db: app, paymentIntentId: pi('s1'), checkoutSessionId: 's1', userId: null, productId: null,
        amountJpy: 1480, amountRefundedJpy: 1480, stripeEventId: 'evt_r',
      }), { ok: true });
      assert.deepEqual(await refundIt(), { ok: true, outcome: 'succeeded' });
      assert.deepEqual(await refundIt(), { ok: true, outcome: 'already_reconciled' });
      await same(0);
      assert.equal((await resolveSavedReportProductPaidStateV1(app, 'u', FULL)).kind, 'unpaid');
      assert.equal(await readPurchaseRefundGateV1(app, 's1', pi('s1')), 'refunded');
      assert.deepEqual(await buy('s1'), { ok: false, reason: 'purchase_refunded' });

      assert.equal((await buy('s2')).ok, true);
      await same(5);
      assert.deepEqual(await readWalletLiveCountsV1(app, w.id), { included: 1, purchased: 4 });
      assert.equal((await resolveSavedReportProductPaidStateV1(app, 'u', FULL)).kind, 'paid');
    }));

  it('new application on the current schema keeps owners working and writes nothing for a new purchase', () =>
    withDb('before', async (db) => {
      const app = appDb(db);
      await legacyWrite(db, 'u');
      const w = await wallet(db, 'u');
      assert.equal(await readWalletSpendableCountV1(app, w.id), 5);
      assert.deepEqual(await readWalletLiveCountsV1(app, w.id), { included: 1, purchased: 4 });
      assert.equal((await resolveSavedReportProductPaidStateV1(app, 'u', FULL)).kind, 'paid');
      const buy = () => fulfillSavedReportPurchaseV1(app, {
        userId: 'v', productId: FULL, checkoutSessionId: 's', paymentIntentId: 'pi_s', eventId: 'e',
      });
      assert.deepEqual(await buy(), { ok: false, reason: 'db_error', detail: 'rights_contract_absent' });
      for (const t of ['one_time_fulfillments', 'entitlements', 'reply_ticket_wallets']) {
        assert.equal((await db.query(`SELECT 1 FROM ${t} WHERE user_id='v'`)).rowCount, 0, t);
      }
      await db.query(readFileSync(join(MIGRATIONS, TARGET), 'utf8'));
      assert.equal((await buy()).ok, true, 'the retried event completes after the migration');
      assert.equal(await spendable(db, 'v'), 5);
    }));

  // ── Release transition ──
  it('old runtime keeps working on the new schema with the fence off, even after new-runtime grants', () =>
    withDb('after', async (db) => {
      await db.query(`SET ROLE service_role`);
      await legacyWrite(db, 'a');
      await fulfill(db, 'b', FULL, 'sb');
      await legacyWrite(db, 'c');
      await db.query(`RESET ROLE`);
      assert.equal(await spendable(db, 'a'), 5);
      assert.equal(await spendable(db, 'c'), 5);
      await consumeN(db, 'a', 1);
    }));

  it('old runtime cannot revive a refunded purchase or displace a newer one', () =>
    withDb('after', async (db) => {
      await refund(db, 'u', FULL, 's_u');
      await legacyWrite(db, 'u');
      assert.equal((await entitlement(db, 'u', FULL)).status, 'revoked');
      assert.equal(await spendable(db, 'u'), 0);
      await fulfill(db, 'u', FULL, 'new');
      await db.query(`INSERT INTO entitlements (user_id, product_id, grant_type, source, status, stripe_session_id)
        VALUES ('u','${FULL}','one_time','stripe_checkout','active','s_u')
        ON CONFLICT (user_id, product_id) DO UPDATE SET status='active', stripe_session_id=EXCLUDED.stripe_session_id`);
      assert.deepEqual(await entitlement(db, 'u', FULL), { status: 'active', stripe_session_id: 'new' });
      assert.equal(await spendable(db, 'u'), 5);
    }));

  it('activation waits for in-flight writers, refuses while legacy writes are recent, then fences and can be reversed', () =>
    withDb('after', async (a, open) => {
      const b = await open();
      const activate = (c: Client) => c.query(`SELECT m55_dtr_activate_wallet_write_fence_v1()`);
      await assert.rejects(a.query(`SELECT m55_dtr_activate_wallet_write_fence_v1(interval '1 second')`), /QUIET_PERIOD_TOO_SHORT/);
      await b.query('BEGIN');
      await legacyWrite(b, 'inflight');
      const pending = activate(a);
      const settled = pending.then(() => 'ok', (e: Error) => e.message);
      assert.equal(await isBlocked(settled), true);
      await b.query('COMMIT');
      assert.match(await settled, /LEGACY_WRITERS_NOT_DRAINED/);
      await b.query(`UPDATE reply_wallet_ledgers SET created_at = created_at - interval '2 hours'`);
      await activate(a);
      await assert.rejects(legacyWrite(b, 'late'), /M55_DTR_WALLET_WRITE_FENCE/);
      assert.equal(await spendable(a, 'inflight'), 5);
      await consumeN(a, 'inflight', 1);
      // The paid purchase that the fence interrupted completes on retry through the new runtime.
      assert.equal((await fulfill(a, 'late', FULL, 's_late')).ok, true);
      assert.equal(await spendable(a, 'late'), 5);
      await a.query(`SELECT m55_dtr_deactivate_wallet_write_fence_v1()`);
      await legacyWrite(b, 'rollback');
      assert.equal(await spendable(a, 'rollback'), 5);
    }));

  it('an old-runtime fulfillment interrupted halfway is completed once by the new runtime', () =>
    withDb('after', async (db) => {
      await db.query(`INSERT INTO one_time_fulfillments (checkout_session_id, payment_intent_id, event_id, user_id, product_id)
          VALUES ('s1','pi_s1','e','u','${FULL}');
        INSERT INTO reply_ticket_wallets (user_id, initial_included_count, purchased_count, consumed_count, available_count, status)
          VALUES ('u',1,0,0,1,'active')`);
      await fulfill(db, 'u', FULL, 's1');
      assert.equal(await spendable(db, 'u'), 5);
    }));

  it('a failed migration leaves the current schema and customer data unchanged', () =>
    withDb('before', async (db) => {
      await legacyWrite(db, 'u');
      const before = JSON.stringify((await db.query(`SELECT * FROM reply_ticket_wallets`)).rows);
      const sql = readFileSync(join(MIGRATIONS, TARGET), 'utf8');
      await assert.rejects(db.query(`BEGIN; ${sql}; SELECT 1/0; COMMIT`), /division by zero/);
      await db.query('ROLLBACK');
      assert.equal(JSON.stringify((await db.query(`SELECT * FROM reply_ticket_wallets`)).rows), before);
      assert.equal((await db.query(`SELECT to_regclass('m55_dtr_wallet_runtime_v1') t`)).rows[0].t, null);
      await db.query(sql);
      assert.equal(await spendable(db, 'u'), 5);
    }));
});

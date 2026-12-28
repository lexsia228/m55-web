-- M55 PR #298 DTR apply (Human-operated) m55.pr298.dtr.packet.v1
-- version=20261227170000 name=m55_dtr_full_refund_rights_reconciliation_v1 statements=66
-- wave_lock=m55_pr298_dtr_full_refund_rights_v1 sha256=ff83169c028fd34a5a97754df3cdc62e83c9e75e94ca65f0bdee161234185711
\set ON_ERROR_STOP on
SELECT set_config('m55.pr298.dtr.sha256_expected', :'m55_pr298_dtr_sha256_expected', false);

SELECT set_config('m55.r8.provider.apply_go', :'m55_r8_provider_apply_go', false);
SELECT set_config('m55.r8.provider.execution.binding_gate', :'m55_r8_provider_binding_gate', false);
SELECT set_config('m55.r8.provider.binding_evidence_ref', :'m55_r8_provider_binding_evidence_ref', false);
SELECT set_config('m55.r8.provider.target_ref', :'m55_r8_provider_target_ref', false);
DO $$
BEGIN
  IF current_setting('m55.r8.provider.execution.binding_gate', true) IS DISTINCT FROM 'RESOLVED' THEN
    RAISE EXCEPTION 'HOLD_BINDING_GATE_UNPROVEN';
  END IF;
  IF current_setting('m55.r8.provider.binding_evidence_ref', true) IS NULL
     OR length(btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) = 0 THEN
    RAISE EXCEPTION 'HOLD_BINDING_EVIDENCE_REF_UNSET';
  END IF;
  IF position('<' IN btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) > 0
     OR position('>' IN btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) > 0 THEN
    RAISE EXCEPTION 'HOLD_BINDING_EVIDENCE_PLACEHOLDER_UNSUBSTITUTED';
  END IF;
  IF btrim(current_setting('m55.r8.provider.binding_evidence_ref', true)) IN (
       'RESOLVED', 'UNKNOWN', 'YES', 'TRUE', '1'
     )
     OR btrim(current_setting('m55.r8.provider.binding_evidence_ref', true)) LIKE 'LOCAL_%'
     OR length(btrim(current_setting('m55.r8.provider.binding_evidence_ref', true))) < 16 THEN
    RAISE EXCEPTION 'HOLD_BINDING_EVIDENCE_REF_NOT_INDEPENDENT_CITATION';
  END IF;
  IF current_setting('m55.r8.provider.target_ref', true) IS DISTINCT FROM 'hsdxixvoijuujhpyxgdo' THEN
    RAISE EXCEPTION 'HOLD_TARGET_REF_MISMATCH';
  END IF;
  IF current_setting('m55.r8.provider.apply_go', true) IS DISTINCT FROM 'DTR_FULL_REFUND_RIGHTS_V1' THEN
    RAISE EXCEPTION 'HOLD_APPLY_GO_MISSING_OR_MISMATCH';
  END IF;
END $$;
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '1800s';

SELECT pg_advisory_xact_lock(hashtext('m55_pr298_dtr_full_refund_rights_v1'));
LOCK TABLE supabase_migrations.schema_migrations IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261227170000') THEN
    RAISE EXCEPTION 'HOLD_VERSION_ALREADY_APPLIED';
  END IF;
END $$;
DO $$
BEGIN
  IF current_database() <> 'postgres' OR current_user <> 'postgres' THEN
    RAISE EXCEPTION 'HOLD_PRIMARY_IDENTITY_MISMATCH';
  END IF;
  IF pg_is_in_recovery() THEN
    RAISE EXCEPTION 'HOLD_NOT_PRIMARY_WRITABLE';
  END IF;
END $$;
DO $$
DECLARE
  cols text[];
BEGIN
  SELECT array_agg(a.attname ORDER BY a.attnum)
    INTO cols
    FROM pg_attribute a
   WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass
     AND a.attnum > 0 AND NOT a.attisdropped;
  IF cols IS DISTINCT FROM ARRAY['version','statements','name','created_by','idempotency_key','rollback']::text[] THEN
    RAISE EXCEPTION 'HOLD_HISTORY_SCHEMA_MISMATCH: %', cols;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass AND a.attname = 'version' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_COLUMN_VERSION'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass AND a.attname = 'statements' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull AND format_type(a.atttypid, a.atttypmod) = 'text[]'
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_COLUMN_STATEMENTS'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass AND a.attname = 'name' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_COLUMN_NAME'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass AND a.attname = 'created_by' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_COLUMN_CREATED_BY'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass AND a.attname = 'idempotency_key' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_COLUMN_IDEMPOTENCY_KEY'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass AND a.attname = 'rollback' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull AND format_type(a.atttypid, a.atttypmod) = 'text[]'
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_COLUMN_ROLLBACK'; END IF;
  IF EXISTS (
    SELECT 1 FROM pg_attrdef d
      JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
     WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass AND a.attnum > 0 AND NOT a.attisdropped
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_COLUMN_DEFAULT_PRESENT'; END IF;
  IF EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'supabase_migrations.schema_migrations'::regclass AND a.attnum > 0 AND NOT a.attisdropped
       AND ((a.attidentity IS NOT NULL AND a.attidentity <> '') OR (a.attgenerated IS NOT NULL AND a.attgenerated <> ''))
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_COLUMN_IDENTITY_OR_GENERATED'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND c.contype = 'p' AND c.conname = 'schema_migrations_pkey'
       AND NOT c.condeferrable AND NOT c.condeferred AND c.convalidated
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_PK_VERSION'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND c.contype = 'u' AND c.conname = 'schema_migrations_idempotency_key_key'
       AND NOT c.condeferrable AND NOT c.condeferred AND c.convalidated
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_UNIQUE_IDEMPOTENCY_KEY'; END IF;
  IF (SELECT count(*)::int FROM pg_constraint c WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass) <> 2 THEN
    RAISE EXCEPTION 'HOLD_HISTORY_CONSTRAINT_COUNT';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND NOT c.convalidated
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_CONSTRAINT_NOT_VALIDATED'; END IF;
  IF (
    SELECT array_agg(a.attname::text ORDER BY u.ord)
      FROM pg_constraint c
      JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS u(attnum, ord) ON true
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = u.attnum AND NOT a.attisdropped
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND c.contype = 'p' AND c.conname = 'schema_migrations_pkey'
  ) IS DISTINCT FROM ARRAY['version']::text[] THEN
    RAISE EXCEPTION 'HOLD_HISTORY_PK_COLUMN_KEYS';
  END IF;
  IF (
    SELECT array_agg(a.attname::text ORDER BY u.ord)
      FROM pg_constraint c
      JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS u(attnum, ord) ON true
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = u.attnum AND NOT a.attisdropped
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND c.contype = 'u' AND c.conname = 'schema_migrations_idempotency_key_key'
  ) IS DISTINCT FROM ARRAY['idempotency_key']::text[] THEN
    RAISE EXCEPTION 'HOLD_HISTORY_UNIQUE_COLUMN_KEYS';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_index i ON i.indexrelid = c.conindid
      JOIN pg_class ic ON ic.oid = i.indexrelid
      JOIN pg_am am ON am.oid = ic.relam
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND c.conname = 'schema_migrations_pkey'
       AND i.indisunique AND i.indisprimary AND i.indisvalid AND i.indisready AND i.indislive
       AND i.indpred IS NULL AND am.amname = 'btree'
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_PK_INDEX_LIVE'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_index i ON i.indexrelid = c.conindid
      JOIN pg_class ic ON ic.oid = i.indexrelid
      JOIN pg_am am ON am.oid = ic.relam
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND c.conname = 'schema_migrations_idempotency_key_key'
       AND i.indisunique AND NOT i.indisprimary AND i.indisvalid AND i.indisready AND i.indislive
       AND i.indpred IS NULL AND NOT i.indnullsnotdistinct AND am.amname = 'btree'
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_UNIQUE_INDEX_LIVE'; END IF;
  IF (
    SELECT array_agg(a.attname::text ORDER BY u.n)
      FROM pg_constraint c
      JOIN pg_index i ON i.indexrelid = c.conindid
      CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS u(attnum, n)
      JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = u.attnum AND u.attnum > 0
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND c.conname = 'schema_migrations_pkey'
  ) IS DISTINCT FROM ARRAY['version']::text[] THEN
    RAISE EXCEPTION 'HOLD_HISTORY_PK_INDEX_KEYS';
  END IF;
  IF (
    SELECT array_agg(a.attname::text ORDER BY u.n)
      FROM pg_constraint c
      JOIN pg_index i ON i.indexrelid = c.conindid
      CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS u(attnum, n)
      JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = u.attnum AND u.attnum > 0
     WHERE c.conrelid = 'supabase_migrations.schema_migrations'::regclass AND c.conname = 'schema_migrations_idempotency_key_key'
  ) IS DISTINCT FROM ARRAY['idempotency_key']::text[] THEN
    RAISE EXCEPTION 'HOLD_HISTORY_UNIQUE_INDEX_KEYS';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_index i WHERE i.indrelid = 'supabase_migrations.schema_migrations'::regclass AND i.indpred IS NOT NULL
  ) THEN RAISE EXCEPTION 'HOLD_HISTORY_PARTIAL_INDEX'; END IF;
  IF (SELECT count(*)::int FROM pg_index i WHERE i.indrelid = 'supabase_migrations.schema_migrations'::regclass AND i.indpred IS NULL) <> 2 THEN
    RAISE EXCEPTION 'HOLD_HISTORY_INDEX_COUNT';
  END IF;
  IF (SELECT count(*) FROM pg_index i
        JOIN pg_class t ON t.oid = i.indrelid
        JOIN pg_class ic ON ic.oid = i.indexrelid
        JOIN pg_am am ON am.oid = ic.relam
       WHERE t.oid = 'supabase_migrations.schema_migrations'::regclass AND i.indisprimary AND i.indisunique AND i.indisvalid AND i.indisready AND i.indislive
         AND i.indpred IS NULL AND am.amname = 'btree') <> 1 THEN
    RAISE EXCEPTION 'HOLD_HISTORY_PRIMARY_BTREE_INDEX';
  END IF;
  IF (SELECT count(*) FROM pg_index i
        JOIN pg_class t ON t.oid = i.indrelid
        JOIN pg_class ic ON ic.oid = i.indexrelid
        JOIN pg_am am ON am.oid = ic.relam
        JOIN pg_constraint c ON c.conindid = i.indexrelid AND c.contype = 'u'
       WHERE t.oid = 'supabase_migrations.schema_migrations'::regclass AND NOT i.indisprimary AND i.indisunique AND i.indisvalid AND i.indisready AND i.indislive
         AND i.indpred IS NULL AND NOT i.indnullsnotdistinct
         AND c.conname = 'schema_migrations_idempotency_key_key' AND am.amname = 'btree') <> 1 THEN
    RAISE EXCEPTION 'HOLD_HISTORY_IDEMPOTENCY_BTREE_INDEX';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261218193000'
  ) THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_SETTLEMENT_MISSING';
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261227170000') THEN
    RAISE EXCEPTION 'HOLD_DTR_HISTORY_PRESENT';
  END IF;
  IF to_regclass('public.m55_dtr_full_refund_charge_observations_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_PRESENT: m55_dtr_full_refund_charge_observations_v1';
  END IF;
  IF to_regclass('public.m55_dtr_full_refund_rights_reconciliations_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_PRESENT: m55_dtr_full_refund_rights_reconciliations_v1';
  END IF;
  IF to_regclass('public.m55_dtr_full_refund_grant_revocations_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_PRESENT: m55_dtr_full_refund_grant_revocations_v1';
  END IF;
  IF to_regclass('public.m55_dtr_wallet_runtime_v1') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_PRESENT: m55_dtr_wallet_runtime_v1';
  END IF;
  IF (SELECT count(*)::int FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname LIKE 'm55_dtr_%') <> 0 THEN
    RAISE EXCEPTION 'HOLD_DTR_FUNCTIONS_PRESENT_BEFORE_APPLY';
  END IF;
END $$;

DO $$
BEGIN
  IF current_setting('m55.pr298.dtr.sha256_expected', true) IS DISTINCT FROM 'ff83169c028fd34a5a97754df3cdc62e83c9e75e94ca65f0bdee161234185711' THEN
    RAISE EXCEPTION 'HOLD_DTR_SHA_PIN_MISMATCH';
  END IF;
END $$;
-- statement 1 sha256 cd7b2d4842897f8108ec6ef8aedc23e3ec27d3e450ddc9e9a8819445223ba023
-- M55 DTR full-refund rights reconciliation v1
-- Production apply: Human-operated packet m55.pr298.dtr.packet.v1 only (scripts/sql/production/pr298/).
-- Requires: binding_gate=RESOLVED, target_ref=hsdxixvoijuujhpyxgdo, apply_go=DTR_FULL_REFUND_RIGHTS_V1, SHA-256 pin in apply SQL.
-- Preview/disposable/CLI bypass without matching gates is forbidden.
-- Decisions 1 and 2 (2026-12-27): included-first future allocation; durable unresolved remainder.

-- ── Schema: attribution, observations, reconciliation ─────────────────────────

ALTER TABLE public.reply_ticket_wallets
  ADD COLUMN IF NOT EXISTS report_instance_id uuid;
-- statement 2 sha256 4538989f6f68afa9dabd1a3616308ba77475cab964ab9e7d0e6c9f4adccc7bd1
ALTER TABLE public.reply_wallet_ledgers
  ADD COLUMN IF NOT EXISTS report_instance_id uuid,
  ADD COLUMN IF NOT EXISTS stripe_event_id text,
  ADD COLUMN IF NOT EXISTS stripe_checkout_session_id text,
  ADD COLUMN IF NOT EXISTS stripe_payment_intent_id text,
  ADD COLUMN IF NOT EXISTS product_key text,
  ADD COLUMN IF NOT EXISTS grant_ledger_id uuid;
-- statement 3 sha256 bc44aff6ff4db7daff51fc5713d2dd246424053ce759ca16a2da15a6de2ccbba
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reply_wallet_ledgers_grant_ledger_id_fkey'
  ) THEN
    ALTER TABLE public.reply_wallet_ledgers
      ADD CONSTRAINT reply_wallet_ledgers_grant_ledger_id_fkey
      FOREIGN KEY (grant_ledger_id)
      REFERENCES public.reply_wallet_ledgers (id)
      ON DELETE SET NULL;
  END IF;
END $$;
-- statement 4 sha256 83dcf67ce76637b1dabfd73f8452c35a0a05c580609430fcfe8495d23eeb8d34
CREATE INDEX IF NOT EXISTS idx_reply_wallet_ledgers_grant_ledger_id
  ON public.reply_wallet_ledgers (grant_ledger_id)
  WHERE grant_ledger_id IS NOT NULL;
-- statement 5 sha256 e40cd26e31c2e2eb5a4409faf613a8c92e41f00d56ec1320ea75e16c7b55272e
CREATE INDEX IF NOT EXISTS idx_reply_wallet_ledgers_checkout_session
  ON public.reply_wallet_ledgers (stripe_checkout_session_id)
  WHERE stripe_checkout_session_id IS NOT NULL;
-- statement 6 sha256 0a67fb16f627850a5a5b52acf5273b16de6f8a911310dca3b73f5ba72e052ef7
CREATE UNIQUE INDEX IF NOT EXISTS reply_wallet_ledgers_grant_purchase_uidx
  ON public.reply_wallet_ledgers (wallet_id, stripe_checkout_session_id, event_type, COALESCE(product_key, ''))
  WHERE event_type IN ('included_grant', 'purchase_grant')
    AND stripe_checkout_session_id IS NOT NULL;
-- statement 7 sha256 295cf86f6ec12e10c94c5e35f51e737c6f5a632a233a903961b0535fb2e06c7f
CREATE TABLE IF NOT EXISTS public.m55_dtr_full_refund_charge_observations_v1 (
  payment_intent_id text PRIMARY KEY
    CHECK (length(btrim(payment_intent_id)) > 0),
  checkout_session_id text NOT NULL UNIQUE
    CHECK (length(btrim(checkout_session_id)) > 0),
  user_id text
    CHECK (user_id IS NULL OR length(btrim(user_id)) > 0),
  product_id text
    CHECK (product_id IS NULL OR length(btrim(product_id)) > 0),
  amount_jpy bigint NOT NULL
    CHECK (amount_jpy > 0),
  amount_refunded_jpy bigint NOT NULL
    CHECK (amount_refunded_jpy >= amount_jpy),
  stripe_event_id text NOT NULL
    CHECK (length(btrim(stripe_event_id)) > 0),
  recorded_at timestamptz NOT NULL DEFAULT now()
);
-- statement 8 sha256 af2ec9cc356a955365c87fd09f1bdb4c3ea05e62c02b350779c0698bf4f518a6
CREATE TABLE IF NOT EXISTS public.m55_dtr_full_refund_rights_reconciliations_v1 (
  reconciliation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_intent_id text NOT NULL
    CHECK (length(btrim(payment_intent_id)) > 0),
  checkout_session_id text NOT NULL
    CHECK (length(btrim(checkout_session_id)) > 0),
  user_id text NOT NULL
    CHECK (length(btrim(user_id)) > 0),
  product_id text NOT NULL
    CHECK (length(btrim(product_id)) > 0),
  status text NOT NULL
    CHECK (status IN ('succeeded', 'unresolved')),
  unresolved_reason text,
  entitlement_disposition text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (payment_intent_id)
);
-- statement 9 sha256 ed710b19fed0c0901994a90bcfccd1aef2ce7b6ca9a79f01cd4acaaeba373151
CREATE TABLE IF NOT EXISTS public.m55_dtr_full_refund_grant_revocations_v1 (
  revocation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reconciliation_id uuid NOT NULL
    REFERENCES public.m55_dtr_full_refund_rights_reconciliations_v1 (reconciliation_id)
    ON DELETE CASCADE,
  wallet_id uuid NOT NULL
    REFERENCES public.reply_ticket_wallets (id)
    ON DELETE CASCADE,
  grant_ledger_id uuid
    REFERENCES public.reply_wallet_ledgers (id)
    ON DELETE SET NULL,
  revoked_qty integer NOT NULL
    CHECK (revoked_qty > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reconciliation_id, grant_ledger_id)
);
-- statement 10 sha256 648ecb0124fc92d21c8008c0afccf3a9b6d8096cd83d8a3d6f5a0222f882d6fd
CREATE INDEX IF NOT EXISTS idx_m55_dtr_refund_recon_user
  ON public.m55_dtr_full_refund_rights_reconciliations_v1 (user_id, checkout_session_id);
-- statement 11 sha256 e5bb9c677c062a245531ac45218ae40b9177a953195690ff1ca1cfc077c8f8e9
ALTER TABLE public.m55_dtr_full_refund_charge_observations_v1 ENABLE ROW LEVEL SECURITY;
-- statement 12 sha256 771dccf83664ec64c17907a13a37f209aef5b45da7489f4a295150946397b92c
ALTER TABLE public.m55_dtr_full_refund_rights_reconciliations_v1 ENABLE ROW LEVEL SECURITY;
-- statement 13 sha256 77a6603fd3041bfa07966d8be3b3b61ed047fe4290a55a1feba87ebc481afccd
ALTER TABLE public.m55_dtr_full_refund_grant_revocations_v1 ENABLE ROW LEVEL SECURITY;
-- statement 14 sha256 925581ccd2df55c2a22c3a19cd2c6cd073d4f9bd96f6f17313f319ce2aa34b0e
REVOKE ALL ON TABLE public.m55_dtr_full_refund_charge_observations_v1 FROM PUBLIC;
-- statement 15 sha256 ebe21d2e4889a69be3bdd36f83e56a4b7e4e2807641eb70f4a794e996234a50d
REVOKE ALL ON TABLE public.m55_dtr_full_refund_rights_reconciliations_v1 FROM PUBLIC;
-- statement 16 sha256 28e197235300932026a5ff5713ea1592f812a81202b492143e4e6d5b2919bd9a
REVOKE ALL ON TABLE public.m55_dtr_full_refund_grant_revocations_v1 FROM PUBLIC;
-- statement 17 sha256 7a7edb8fe5656b5a4df643f0accf4b28cdd0d271db7204b04c003b328254642f
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.m55_dtr_full_refund_charge_observations_v1 FROM anon;
    REVOKE ALL ON TABLE public.m55_dtr_full_refund_rights_reconciliations_v1 FROM anon;
    REVOKE ALL ON TABLE public.m55_dtr_full_refund_grant_revocations_v1 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.m55_dtr_full_refund_charge_observations_v1 FROM authenticated;
    REVOKE ALL ON TABLE public.m55_dtr_full_refund_rights_reconciliations_v1 FROM authenticated;
    REVOKE ALL ON TABLE public.m55_dtr_full_refund_grant_revocations_v1 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE public.m55_dtr_full_refund_charge_observations_v1 TO service_role;
    GRANT SELECT, INSERT, UPDATE ON TABLE public.m55_dtr_full_refund_rights_reconciliations_v1 TO service_role;
    GRANT SELECT, INSERT ON TABLE public.m55_dtr_full_refund_grant_revocations_v1 TO service_role;
  END IF;
END $$;
-- statement 18 sha256 f32b274fdae953108a825011ce867978f43f3ee7bad928b244219d535a90fefc
-- ── Release compatibility: global write fence, OFF until explicitly activated ──

CREATE TABLE IF NOT EXISTS public.m55_dtr_wallet_runtime_v1 (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- statement 19 sha256 2408ec72e0595efe3a2d1590305f439558c7e71cdfe1c29795acc6abec1d7ebf
INSERT INTO public.m55_dtr_wallet_runtime_v1 (key, value)
VALUES ('write_fence_enforced', 'false'), ('rights_installed_at', now()::text)
ON CONFLICT (key) DO NOTHING;
-- statement 20 sha256 2f491e9cda78aba444beb064a52455b567c669c00d958ac61d95d38bee2bf367
ALTER TABLE public.m55_dtr_wallet_runtime_v1 ENABLE ROW LEVEL SECURITY;
-- statement 21 sha256 d1476bd769d711705429e7571e53d0b26fdd6d4cf2686a184aab9fe1d31c016b
CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_write_fence_enforced_v1()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT value = 'true' FROM public.m55_dtr_wallet_runtime_v1 WHERE key = 'write_fence_enforced'),
    false
  );
$$;
-- statement 22 sha256 f5aca27a8197aa2f9e8a2413a78baa80fc4a96fd7cc1af1dcd5948f4917c4cac
-- Affects every wallet. Refuses to activate while legacy direct writers are still observed.
CREATE OR REPLACE FUNCTION public.m55_dtr_activate_wallet_write_fence_v1(
  p_quiet_period interval DEFAULT interval '1 hour'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_quiet_period IS NULL OR p_quiet_period < interval '5 minutes' THEN
    RAISE EXCEPTION 'M55_DTR_FENCE_QUIET_PERIOD_TOO_SHORT';
  END IF;
  -- Drains in-flight direct writers before the flag flips.
  LOCK TABLE public.reply_ticket_wallets, public.reply_wallet_ledgers IN SHARE ROW EXCLUSIVE MODE;
  IF EXISTS (
    SELECT 1
    FROM public.reply_wallet_ledgers l
    WHERE l.created_at > clock_timestamp() - p_quiet_period
      AND (
        (l.event_type IN ('included_grant', 'purchase_grant')
          AND l.stripe_checkout_session_id IS NULL
          AND l.source_of_grant IS DISTINCT FROM 'ADMIN_ADJUST')
        OR (l.event_type = 'reply_consume' AND l.grant_ledger_id IS NULL)
      )
  ) THEN
    RAISE EXCEPTION 'M55_DTR_LEGACY_WRITERS_NOT_DRAINED';
  END IF;
  UPDATE public.m55_dtr_wallet_runtime_v1
  SET value = 'true', updated_at = now()
  WHERE key = 'write_fence_enforced';
END;
$$;
-- statement 23 sha256 746be6fb151102a61a7c7c3b3ef5322c63e478eb1f8e3e118675dad5d4f1b122
-- Recovery path when a source deployment is rolled back after activation.
CREATE OR REPLACE FUNCTION public.m55_dtr_deactivate_wallet_write_fence_v1()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE public.m55_dtr_wallet_runtime_v1
  SET value = 'false', updated_at = now()
  WHERE key = 'write_fence_enforced';
$$;
-- statement 24 sha256 832c653fb137c77e2a10c9861678fd6413f74eb828269a809964a95fc32927bc
CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_write_fence_trg()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_setting('m55.dtr_wallet_rpc', true) IS DISTINCT FROM '1'
     AND public.m55_dtr_wallet_write_fence_enforced_v1() THEN
    RAISE EXCEPTION 'M55_DTR_WALLET_WRITE_FENCE';
  END IF;
  RETURN NEW;
END;
$$;
-- statement 25 sha256 69ee1c7a054017e24ed6240b808688aa1efe1c8e9be6218b9fbecc0ef3673cde
DROP TRIGGER IF EXISTS m55_dtr_wallet_write_fence ON public.reply_ticket_wallets;
-- statement 26 sha256 63d230463d5a9ff180e8c4f17dd38bb817d51135654b473227b8470ce60b21ef
CREATE TRIGGER m55_dtr_wallet_write_fence
  BEFORE INSERT OR UPDATE ON public.reply_ticket_wallets
  FOR EACH ROW
  EXECUTE FUNCTION public.m55_dtr_wallet_write_fence_trg();
-- statement 27 sha256 50808cce979ee25596aee2dbe103aeb21349cad19574f8d0cc509b5a97123edb
CREATE OR REPLACE FUNCTION public.m55_dtr_ledger_write_fence_trg()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.m55_dtr_wallet_write_fence_enforced_v1() THEN
    RETURN NEW;
  END IF;
  IF current_setting('m55.dtr_wallet_rpc', true) IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'M55_DTR_LEDGER_WRITE_FENCE';
  END IF;
  IF NEW.event_type IN ('included_grant', 'purchase_grant')
     AND NEW.source_of_grant IS DISTINCT FROM 'ADMIN_ADJUST'
     AND (length(btrim(COALESCE(NEW.stripe_checkout_session_id, ''))) = 0
       OR length(btrim(COALESCE(NEW.product_key, ''))) = 0) THEN
    RAISE EXCEPTION 'M55_DTR_GRANT_PROVENANCE_REQUIRED';
  END IF;
  IF NEW.event_type = 'reply_consume' AND NEW.grant_ledger_id IS NULL THEN
    RAISE EXCEPTION 'M55_DTR_CONSUME_GRANT_ATTRIBUTION_REQUIRED';
  END IF;
  RETURN NEW;
END;
$$;
-- statement 28 sha256 e46740df5dd0b413495f699cf14c536d9a109076143bad05ccbf20f9e64ee09f
DROP TRIGGER IF EXISTS m55_dtr_ledger_write_fence ON public.reply_wallet_ledgers;
-- statement 29 sha256 07a574ee3fd67edb7815385e94161ab9ee21c26e8f66a842883ab84cdcd3939a
CREATE TRIGGER m55_dtr_ledger_write_fence
  BEFORE INSERT ON public.reply_wallet_ledgers
  FOR EACH ROW
  EXECUTE FUNCTION public.m55_dtr_ledger_write_fence_trg();
-- statement 30 sha256 e4c827e8206ab824da61ee255553f70b284d828941e79a40c65d32567b2261be
CREATE OR REPLACE FUNCTION public.m55_dtr_begin_wallet_rpc_v1()
RETURNS void
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM set_config('m55.dtr_wallet_rpc', '1', true);
END;
$$;
-- statement 31 sha256 b802e714ecf6d1fb7b770c13ce5daf15b021f5c55146d94102134f01e3f0a591
CREATE OR REPLACE FUNCTION public.m55_dtr_lock_user_wallets_v1(p_user_id text)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('m55_dtr_wallet:' || p_user_id, 0));
END;
$$;
-- statement 32 sha256 f8dc93d8d4446924e4e3e89a9d1c6d1af58b4f0bfeac5973c670cbe6b005921f
-- ── Purchase refund evidence ─────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.m55_dtr_is_saved_report_product_v1(p_product_id text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(p_product_id IN ('dtr_core_full_v1', 'dtr_core_light_v1', 'DTR_CORE_STATIC_V1'), false);
$$;
-- statement 33 sha256 27449901dec6984ec980ed59fddda083db25ea517195c932be1f0f63e7113d0d
-- Latest authority per provider_refund_id (same ordering as R6 commission ledger).
CREATE OR REPLACE FUNCTION public.m55_dtr_r6_effective_refund_total_jpy_v1(p_payment_intent_id text)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH latest_refunds AS (
    SELECT DISTINCT ON (r.provider_refund_id)
      r.provider_refund_id,
      r.refund_status,
      r.amount_jpy
    FROM public.m55_r6_refund_economic_evidence r
    WHERE r.payment_intent_id = p_payment_intent_id
    ORDER BY
      r.provider_refund_id,
      r.stripe_event_created_at_ms DESC,
      r.stripe_event_id DESC
  )
  SELECT COALESCE(sum(amount_jpy) FILTER (WHERE refund_status = 'succeeded'), 0)::bigint
  FROM latest_refunds;
$$;
-- statement 34 sha256 e5533ce31a1c039875605ce4c0d87a271dacfdc88b97f41b528412716f3d8a1b
CREATE OR REPLACE FUNCTION public.m55_dtr_r6_full_refund_evidence_v1(p_payment_intent_id text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_paid bigint;
  v_refunded bigint;
BEGIN
  SELECT max(pme.gross_customer_paid_jpy) INTO v_paid
  FROM public.m55_r6_purchase_money_evidence pme
  JOIN public.m55_r6_refund_economic_evidence ree
    ON ree.purchase_money_evidence_id = pme.purchase_money_evidence_id
  WHERE ree.payment_intent_id = p_payment_intent_id;
  v_refunded := public.m55_dtr_r6_effective_refund_total_jpy_v1(p_payment_intent_id);
  RETURN COALESCE(v_paid > 0 AND v_refunded >= v_paid, false);
EXCEPTION
  WHEN undefined_table OR undefined_function THEN
    RETURN false;
END;
$$;
-- statement 35 sha256 7ff03a101e8de5a0d1459c7910b92c200761ea213230b0d88d925776542ff5c3
-- True when the exact purchase has durable full-refund evidence.
CREATE OR REPLACE FUNCTION public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(
  p_checkout_session_id text,
  p_payment_intent_id text
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_session text := NULLIF(btrim(COALESCE(p_checkout_session_id, '')), '');
  v_pi text := NULLIF(btrim(COALESCE(p_payment_intent_id, '')), '');
BEGIN
  IF v_pi IS NULL AND v_session IS NOT NULL THEN
    SELECT NULLIF(btrim(COALESCE(payment_intent_id, '')), '') INTO v_pi
    FROM public.one_time_fulfillments
    WHERE checkout_session_id = v_session;
  END IF;
  RETURN EXISTS (
      SELECT 1 FROM public.m55_dtr_full_refund_charge_observations_v1 o
      WHERE o.payment_intent_id = v_pi OR o.checkout_session_id = v_session
    )
    OR EXISTS (
      SELECT 1 FROM public.m55_dtr_full_refund_rights_reconciliations_v1 r
      WHERE r.payment_intent_id = v_pi OR r.checkout_session_id = v_session
    )
    OR (v_pi IS NOT NULL AND public.m55_dtr_r6_full_refund_evidence_v1(v_pi));
END;
$$;
-- statement 36 sha256 67426bc98757f101f4e01161dbea7576f004bf202cd66bca000d38c738d32225
-- A refunded purchase cannot become or replace an active entitlement, from any runtime version.
CREATE OR REPLACE FUNCTION public.m55_dtr_entitlement_refund_guard_trg()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM 'active'
     OR NEW.stripe_session_id IS NULL
     OR NOT public.m55_dtr_is_saved_report_product_v1(NEW.product_id)
     OR NOT public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(NEW.stripe_session_id, NULL) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE'
     AND OLD.status = 'active'
     AND OLD.stripe_session_id IS DISTINCT FROM NEW.stripe_session_id
     AND NOT public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(OLD.stripe_session_id, NULL) THEN
    RETURN OLD;
  END IF;
  NEW.status := 'revoked';
  RETURN NEW;
END;
$$;
-- statement 37 sha256 4c1547f629cc560441d8de418db18abf02623717636d4f9c3ce06a764a4bd5a9
DROP TRIGGER IF EXISTS m55_dtr_entitlement_refund_guard ON public.entitlements;
-- statement 38 sha256 c7485456e9bbe45a6c310a776216ce894a122bdf4cf03f10c012faa0ab353902
CREATE TRIGGER m55_dtr_entitlement_refund_guard
  BEFORE INSERT OR UPDATE ON public.entitlements
  FOR EACH ROW
  EXECUTE FUNCTION public.m55_dtr_entitlement_refund_guard_trg();
-- statement 39 sha256 30ea5ab9e705ceb1d71c13af769e36145adbe5d9170d34636c442e46b86cd29d
-- ── Shared grant validity, attribution and remainder contract ────────────────
-- state: valid | refunded | ambiguous.
-- A grant without recorded provenance is resolved only against the purchases that could have
-- produced it. grant_id is NULL for wallet units that have no ledger grant row.

CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_grants_v1(p_wallet_id uuid)
RETURNS TABLE (
  grant_id uuid,
  event_type text,
  product_key text,
  checkout_session_id text,
  payment_intent_id text,
  created_at timestamptz,
  net_qty integer,
  remaining integer,
  state text,
  candidate_sessions text[]
)
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  WITH w AS (
    SELECT * FROM public.reply_ticket_wallets WHERE id = p_wallet_id
  ),
  ledgered AS (
    SELECT g.id, g.event_type, g.product_key,
      NULLIF(btrim(COALESCE(g.stripe_checkout_session_id, '')), '') AS session_id,
      NULLIF(btrim(COALESCE(g.stripe_payment_intent_id, '')), '') AS pi,
      g.created_at,
      g.source_of_grant IS NOT DISTINCT FROM 'ADMIN_ADJUST' AS undated,
      g.delta - COALESCE((
        SELECT sum(r.revoked_qty) FROM public.m55_dtr_full_refund_grant_revocations_v1 r
        WHERE r.grant_ledger_id = g.id), 0)::integer AS net_qty,
      COALESCE((
        SELECT sum(-c.delta) FROM public.reply_wallet_ledgers c
        WHERE c.grant_ledger_id = g.id AND c.event_type = 'reply_consume'), 0)::integer AS consumed
    FROM public.reply_wallet_ledgers g
    WHERE g.wallet_id = p_wallet_id
      AND g.event_type IN ('included_grant', 'purchase_grant')
      AND g.delta > 0
  ),
  all_grants AS (
    SELECT id, event_type, product_key, session_id, pi, created_at, undated, net_qty,
      GREATEST(0, net_qty - consumed) AS remaining
    FROM ledgered
    UNION ALL
    SELECT NULL, k.event_type, NULL, NULL, NULL, w.created_at, true, k.surplus, k.surplus
    FROM w
    CROSS JOIN LATERAL (VALUES
      ('included_grant', w.initial_included_count
        - COALESCE((SELECT sum(l.net_qty) FROM ledgered l WHERE l.event_type = 'included_grant'), 0)::integer),
      ('purchase_grant', w.purchased_count
        - COALESCE((SELECT sum(l.net_qty) FROM ledgered l WHERE l.event_type = 'purchase_grant'), 0)::integer)
    ) AS k(event_type, surplus)
    WHERE k.surplus > 0
  )
  SELECT a.id, a.event_type, a.product_key, a.session_id, a.pi, a.created_at, a.net_qty, a.remaining,
    CASE
      WHEN a.session_id IS NOT NULL OR a.pi IS NOT NULL THEN
        CASE
          WHEN public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(a.session_id, a.pi) THEN 'refunded'
          WHEN a.session_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.entitlements e
            WHERE e.user_id = (SELECT user_id FROM w LIMIT 1)
              AND e.stripe_session_id = a.session_id
              AND e.status = 'revoked'
              AND public.m55_dtr_is_saved_report_product_v1(e.product_id)
          ) THEN 'refunded'
          ELSE 'valid'
        END
      WHEN COALESCE(c.refunded, 0) = 0 THEN 'valid'
      WHEN c.refunded = c.total THEN 'refunded'
      ELSE 'ambiguous'
    END,
    CASE WHEN a.session_id IS NOT NULL THEN ARRAY[a.session_id] ELSE c.sessions END
  FROM all_grants a
  LEFT JOIN LATERAL (
    SELECT count(*) AS total,
      count(*) FILTER (
        WHERE public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(f.checkout_session_id, f.payment_intent_id)
      ) AS refunded,
      array_agg(f.checkout_session_id) AS sessions
    FROM w
    JOIN public.one_time_fulfillments f ON f.user_id = w.user_id
    WHERE a.session_id IS NULL AND a.pi IS NULL
      AND public.m55_dtr_is_saved_report_product_v1(f.product_id)
      AND (a.event_type = 'included_grant' OR f.product_id = 'dtr_core_full_v1')
      -- A purchase cannot have produced a grant that already existed. Allows app/DB clock skew.
      AND f.checkout_session_id IS DISTINCT FROM NULLIF(current_setting('m55.dtr_new_purchase_session', true), '')
      AND (a.undated OR f.fulfilled_at <= a.created_at + interval '2 minutes')
      AND NOT EXISTS (
        SELECT 1 FROM public.reply_wallet_ledgers p
        WHERE p.user_id = w.user_id
          AND p.event_type = a.event_type
          AND p.stripe_checkout_session_id = f.checkout_session_id
      )
  ) c ON true;
$$;
-- statement 40 sha256 4ef637c7cce922907d90719d3b00002d1a498a609505104d6762c513af1c2bd9
-- Largest number of historical unattributed consumptions the given grants could have supplied.
-- A consumption can only come from a grant that existed at that time.
CREATE OR REPLACE FUNCTION public.m55_dtr_absorbable_v1(
  p_created timestamptz[],
  p_remaining integer[],
  p_consumed_at timestamptz[]
)
RETURNS integer
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_at timestamptz;
  v_capacity integer;
  v_matched integer := 0;
BEGIN
  FOR v_at IN SELECT x FROM unnest(p_consumed_at) AS x ORDER BY x LOOP
    SELECT COALESCE(sum(r), 0) INTO v_capacity
    FROM unnest(p_created, p_remaining) AS g(c, r)
    WHERE c <= v_at;
    IF v_capacity > v_matched THEN
      v_matched := v_matched + 1;
    END IF;
  END LOOP;
  RETURN v_matched;
END;
$$;
-- statement 41 sha256 615dbf08a46cc24d3357add4f6c105dd9741e6fec401f6276b590d69c158c06b
CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_unattributed_consumes_v1(p_wallet_id uuid)
RETURNS timestamptz[]
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(array_agg(t.at), ARRAY[]::timestamptz[])
  FROM (
    SELECT c.created_at AS at
    FROM public.reply_wallet_ledgers c
    WHERE c.wallet_id = p_wallet_id
      AND c.event_type = 'reply_consume'
      AND c.grant_ledger_id IS NULL
    UNION ALL
    -- Counted consumption without a ledger row predates this contract; its exact time is unknown.
    SELECT (SELECT value::timestamptz FROM public.m55_dtr_wallet_runtime_v1 WHERE key = 'rights_installed_at')
    FROM public.reply_ticket_wallets w
    CROSS JOIN LATERAL generate_series(1, w.consumed_count - (
      SELECT count(*)::integer FROM public.reply_wallet_ledgers c
      WHERE c.wallet_id = w.id AND c.event_type = 'reply_consume')) AS n
    WHERE w.id = p_wallet_id
  ) t;
$$;
-- statement 42 sha256 cf47b3e0a282c0186f8db9e770a324c86bc7bb8a5621121a97e9b98e538ccdab
-- spendable: units valid under every possible historical attribution.
-- ambiguous: units whose validity depends on unknown history; restricted, never confiscated.
CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_rights_v1(p_wallet_id uuid)
RETURNS TABLE (spendable integer, ambiguous integer, next_grant_id uuid)
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_used timestamptz[] := public.m55_dtr_wallet_unattributed_consumes_v1(p_wallet_id);
  v_ids uuid[];
  v_created timestamptz[];
  v_rem integer[];
  v_other_created timestamptz[];
  v_other_rem integer[];
  v_unknown integer;
  v_absorb integer;
  v_forced integer;
  v_try integer[];
  v_available integer;
BEGIN
  SELECT
    array_agg(g.grant_id ORDER BY g.event_type, g.created_at, g.grant_id) FILTER (WHERE g.state = 'valid'),
    array_agg(g.created_at ORDER BY g.event_type, g.created_at, g.grant_id) FILTER (WHERE g.state = 'valid'),
    array_agg(g.remaining ORDER BY g.event_type, g.created_at, g.grant_id) FILTER (WHERE g.state = 'valid'),
    array_agg(g.created_at) FILTER (WHERE g.state <> 'valid'),
    array_agg(g.remaining) FILTER (WHERE g.state <> 'valid'),
    COALESCE(sum(g.remaining) FILTER (WHERE g.state = 'ambiguous'), 0)::integer
  INTO v_ids, v_created, v_rem, v_other_created, v_other_rem, v_unknown
  FROM public.m55_dtr_wallet_grants_v1(p_wallet_id) g
  WHERE g.remaining > 0;

  v_absorb := public.m55_dtr_absorbable_v1(v_created, v_rem, v_used);
  v_forced := public.m55_dtr_absorbable_v1(v_created || v_other_created, v_rem || v_other_rem, v_used)
    - public.m55_dtr_absorbable_v1(v_other_created, v_other_rem, v_used);

  SELECT available_count INTO v_available FROM public.reply_ticket_wallets WHERE id = p_wallet_id;
  spendable := GREATEST(0, LEAST(
    COALESCE((SELECT sum(x) FROM unnest(v_rem) x), 0)::integer - v_absorb,
    COALESCE(v_available, 0)));
  ambiguous := GREATEST(0, v_absorb - v_forced) + v_unknown;
  next_grant_id := NULL;

  IF spendable > 0 THEN
    -- Included first, then chronological (array order). Prefer a grant that certainly has a unit left.
    FOR i IN 1 .. cardinality(v_rem) LOOP
      IF v_rem[i] > public.m55_dtr_absorbable_v1(v_created[i:i], v_rem[i:i], v_used) THEN
        next_grant_id := v_ids[i];
        RETURN NEXT;
        RETURN;
      END IF;
    END LOOP;
    FOR i IN 1 .. cardinality(v_rem) LOOP
      v_try := v_rem;
      v_try[i] := v_try[i] - 1;
      IF public.m55_dtr_absorbable_v1(v_created, v_try, v_used) = v_absorb THEN
        next_grant_id := v_ids[i];
        EXIT;
      END IF;
    END LOOP;
  END IF;
  RETURN NEXT;
END;
$$;
-- statement 43 sha256 b70863066aa113e05b2bb1c0d827c76334275d0b693069c41445e1a1ac6d5ac9
CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_spendable_count_v1(p_wallet_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE((SELECT r.spendable FROM public.m55_dtr_wallet_rights_v1(p_wallet_id) r), 0);
$$;
-- statement 44 sha256 af9357e88b87933aba0b9f350a3471118e6f866aef0f5d23754edb6cbc2020d6
-- Units contracted by purchases that are not refunded. Lifetime counters keep refunded history.
CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_live_counts_v1(p_wallet_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'included', COALESCE(sum(g.net_qty) FILTER (WHERE g.event_type = 'included_grant'), 0),
    'purchased', COALESCE(sum(g.net_qty) FILTER (WHERE g.event_type = 'purchase_grant'), 0)
  )
  FROM public.m55_dtr_wallet_grants_v1(p_wallet_id) g
  WHERE g.state <> 'refunded';
$$;
-- statement 45 sha256 ee500132858d1e261dcea5f200fabfd7a16ffe56d52912615d6c4714268500fc
-- Active LIGHT/FULL saved-report entitlements determine the shared family cap.
CREATE OR REPLACE FUNCTION public.m55_dtr_family_benefit_cap_v1(p_user_id text)
RETURNS integer
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM public.entitlements e
      WHERE e.user_id = p_user_id AND e.status = 'active' AND e.product_id = 'dtr_core_full_v1'
        AND NOT public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(e.stripe_session_id, NULL::text)
    ) THEN 5
    WHEN EXISTS (
      SELECT 1 FROM public.entitlements e
      WHERE e.user_id = p_user_id AND e.status = 'active'
        AND e.product_id IN ('dtr_core_light_v1', 'DTR_CORE_STATIC_V1')
        AND NOT public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(e.stripe_session_id, NULL::text)
    ) THEN 1
    ELSE 0
  END;
$$;
-- statement 46 sha256 04a019fc1a820a075cee5cb8d0bc86f84a915e0f8f44b253cdd1895e067d2a0a
CREATE OR REPLACE FUNCTION public.m55_dtr_family_total_live_units_v1(p_user_id text)
RETURNS integer
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(sum(
    COALESCE((public.m55_dtr_wallet_live_counts_v1(w.id) ->> 'included')::integer, 0)
    + COALESCE((public.m55_dtr_wallet_live_counts_v1(w.id) ->> 'purchased')::integer, 0)
  ), 0)::integer
  FROM public.reply_ticket_wallets w
  WHERE w.user_id = p_user_id;
$$;
-- statement 47 sha256 755791abfa35a13c1cccd77b692ee9c780cd44aa3852c7c5959e360bb9d206fe
-- Gives wallet units that lack a ledger grant a row to attribute to. Records no purchase and
-- changes no balance.
CREATE OR REPLACE FUNCTION public.m55_dtr_materialize_unledgered_grants_v1(p_wallet_id uuid)
RETURNS void
LANGUAGE sql
SET search_path = public, pg_temp
AS $$
  INSERT INTO public.reply_wallet_ledgers (
    user_id, wallet_id, delta, balance_after, event_type, source_of_grant, created_at
  )
  SELECT w.user_id, w.id, g.net_qty, w.available_count, g.event_type, 'ADMIN_ADJUST', g.created_at
  FROM public.m55_dtr_wallet_grants_v1(p_wallet_id) g
  JOIN public.reply_ticket_wallets w ON w.id = p_wallet_id
  WHERE g.grant_id IS NULL;
$$;
-- statement 48 sha256 3b1abe5be39dc29b59817d29eb1b39a08313f4c0cbf2d3b68cfe3888ae670500
CREATE OR REPLACE FUNCTION public.m55_dtr_allocate_consume_grant_v1(p_wallet_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.m55_dtr_materialize_unledgered_grants_v1(p_wallet_id);
  RETURN (SELECT r.next_grant_id FROM public.m55_dtr_wallet_rights_v1(p_wallet_id) r);
END;
$$;
-- statement 49 sha256 f3771be1a750b3b1728f6dcde7b9a508d3414bddcd24033488b1936b61d0b104
-- ── Contracted benefit issuance ──────────────────────────────────────────────
-- Caller holds the user lock and has verified the purchase is not refunded.
-- Units are shared only between purchases that are both currently valid (total 1+4).

CREATE OR REPLACE FUNCTION public.m55_dtr_issue_contracted_grant_v1(
  p_user_id text,
  p_product_id text,
  p_checkout_session_id text,
  p_payment_intent_id text,
  p_grant_kind text
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_wallet public.reply_ticket_wallets%ROWTYPE;
  v_event text := CASE WHEN p_grant_kind = 'included' THEN 'included_grant' ELSE 'purchase_grant' END;
  v_live integer;
  v_delta integer;
  v_ledger_id uuid;
BEGIN
  SELECT l.id INTO v_ledger_id
  FROM public.reply_wallet_ledgers l
  WHERE l.user_id = p_user_id
    AND l.stripe_checkout_session_id = p_checkout_session_id
    AND l.event_type = v_event
  LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object('ok', true, 'applied', false, 'reason', 'already_granted', 'ledger_id', v_ledger_id);
  END IF;

  SELECT * INTO v_wallet
  FROM public.reply_ticket_wallets
  WHERE user_id = p_user_id
  ORDER BY created_at, id
  LIMIT 1
  FOR UPDATE;
  IF NOT FOUND THEN
    IF p_grant_kind <> 'included' THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'wallet_not_found');
    END IF;
    INSERT INTO public.reply_ticket_wallets (
      user_id, initial_included_count, purchased_count, consumed_count, available_count, status
    )
    VALUES (p_user_id, 0, 0, 0, 0, 'active')
    RETURNING * INTO v_wallet;
  END IF;

  IF p_grant_kind = 'included' AND EXISTS (
    SELECT 1
    FROM public.reply_wallet_ledgers l
    JOIN public.m55_dtr_wallet_grants_v1(l.wallet_id) g ON g.grant_id = l.id
    JOIN public.entitlements e
      ON e.user_id = p_user_id
      AND e.status = 'active'
      AND e.stripe_session_id = l.stripe_checkout_session_id
      AND public.m55_dtr_is_saved_report_product_v1(e.product_id)
    WHERE l.user_id = p_user_id
      AND l.event_type = 'included_grant'
      AND g.state = 'valid'
      AND l.stripe_checkout_session_id IS DISTINCT FROM p_checkout_session_id
  ) THEN
    RETURN jsonb_build_object(
      'ok', true, 'applied', false, 'wallet_id', v_wallet.id, 'reason', 'family_included_already_satisfied'
    );
  END IF;

  SELECT public.m55_dtr_family_benefit_cap_v1(p_user_id) - public.m55_dtr_family_total_live_units_v1(p_user_id)
  INTO v_delta;
  v_delta := GREATEST(0, LEAST(v_delta, CASE WHEN p_grant_kind = 'included' THEN 1 ELSE 4 END));
  IF v_delta = 0 THEN
    RETURN jsonb_build_object(
      'ok', true, 'applied', false, 'wallet_id', v_wallet.id,
      'reason', CASE WHEN p_grant_kind = 'included' THEN 'already_granted' ELSE 'already_full_equivalent' END
    );
  END IF;

  UPDATE public.reply_ticket_wallets
  SET initial_included_count = initial_included_count + CASE WHEN p_grant_kind = 'included' THEN v_delta ELSE 0 END,
      purchased_count = purchased_count + CASE WHEN p_grant_kind = 'included' THEN 0 ELSE v_delta END,
      available_count = available_count + v_delta,
      updated_at = now()
  WHERE id = v_wallet.id
  RETURNING * INTO v_wallet;

  INSERT INTO public.reply_wallet_ledgers (
    user_id, wallet_id, delta, balance_after, event_type, source_of_grant,
    stripe_checkout_session_id, stripe_payment_intent_id, product_key
  )
  VALUES (
    p_user_id, v_wallet.id, v_delta, v_wallet.available_count, v_event,
    CASE WHEN p_grant_kind = 'included' THEN 'INCLUDED' ELSE 'PURCHASE' END,
    p_checkout_session_id, p_payment_intent_id, p_product_id
  )
  RETURNING id INTO v_ledger_id;

  RETURN jsonb_build_object(
    'ok', true, 'applied', true, 'wallet_id', v_wallet.id, 'ledger_id', v_ledger_id,
    'available_after', v_wallet.available_count, 'purchased_delta', v_delta
  );
END;
$$;
-- statement 50 sha256 3f8eefc2b6b7b6fc7dc63d679ce1f7cefeb80eb52b48a6099716ef90bc805041
CREATE OR REPLACE FUNCTION public.m55_dtr_saved_report_wallet_grant_v1(
  p_user_id text,
  p_product_id text,
  p_checkout_session_id text,
  p_payment_intent_id text,
  p_grant_kind text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user text := NULLIF(btrim(COALESCE(p_user_id, '')), '');
  v_product text := NULLIF(btrim(COALESCE(p_product_id, '')), '');
  v_session text := NULLIF(btrim(COALESCE(p_checkout_session_id, '')), '');
  v_pi text := NULLIF(btrim(COALESCE(p_payment_intent_id, '')), '');
BEGIN
  IF v_user IS NULL OR v_session IS NULL OR NOT public.m55_dtr_is_saved_report_product_v1(v_product) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_grant_identity');
  END IF;
  IF p_grant_kind = 'included' OR (p_grant_kind = 'full_topup' AND v_product = 'dtr_core_full_v1') THEN
    PERFORM public.m55_dtr_begin_wallet_rpc_v1();
    PERFORM public.m55_dtr_lock_user_wallets_v1(v_user);
    IF public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(v_session, v_pi) THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'purchase_refunded');
    END IF;
    RETURN public.m55_dtr_issue_contracted_grant_v1(v_user, v_product, v_session, v_pi, p_grant_kind);
  END IF;
  RETURN jsonb_build_object('ok', false, 'reason', 'invalid_grant_kind');
END;
$$;
-- statement 51 sha256 12ba0041a978d3a0994c5062e532f132ee8f74320a67ef348a626f7adda319a1
-- ── Atomic purchase fulfillment: fulfillment, entitlement, right and grants ──

CREATE OR REPLACE FUNCTION public.m55_dtr_saved_report_fulfill_v1(
  p_user_id text,
  p_product_id text,
  p_checkout_session_id text,
  p_payment_intent_id text,
  p_event_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user text := NULLIF(btrim(COALESCE(p_user_id, '')), '');
  v_product text := NULLIF(btrim(COALESCE(p_product_id, '')), '');
  v_session text := NULLIF(btrim(COALESCE(p_checkout_session_id, '')), '');
  v_pi text := NULLIF(btrim(COALESCE(p_payment_intent_id, '')), '');
  v_new boolean;
  v_fulfillment public.one_time_fulfillments%ROWTYPE;
  v_ent record;
  v_included jsonb;
  v_topup jsonb;
BEGIN
  IF v_user IS NULL OR v_session IS NULL OR NULLIF(btrim(COALESCE(p_event_id, '')), '') IS NULL
     OR NOT public.m55_dtr_is_saved_report_product_v1(v_product) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_fulfillment_identity');
  END IF;

  PERFORM public.m55_dtr_begin_wallet_rpc_v1();
  PERFORM public.m55_dtr_lock_user_wallets_v1(v_user);

  IF public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(v_session, v_pi) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'purchase_refunded');
  END IF;

  INSERT INTO public.one_time_fulfillments (
    checkout_session_id, payment_intent_id, event_id, user_id, product_id, fulfilled_at
  )
  VALUES (v_session, v_pi, btrim(p_event_id), v_user, v_product, now())
  ON CONFLICT (checkout_session_id) DO NOTHING;
  v_new := FOUND;
  -- A purchase created by this call cannot have produced any grant that already exists.
  PERFORM set_config('m55.dtr_new_purchase_session', CASE WHEN v_new THEN v_session ELSE '' END, true);

  SELECT * INTO v_fulfillment FROM public.one_time_fulfillments WHERE checkout_session_id = v_session;
  IF v_fulfillment.user_id IS DISTINCT FROM v_user OR v_fulfillment.product_id IS DISTINCT FROM v_product THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'fulfillment_identity_mismatch');
  END IF;

  SELECT e.id, e.status, e.stripe_session_id INTO v_ent
  FROM public.entitlements e
  WHERE e.user_id = v_user AND e.product_id = v_product
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.entitlements (user_id, product_id, grant_type, source, status, stripe_session_id)
    VALUES (v_user, v_product, 'one_time', 'stripe_checkout', 'active', v_session);
  ELSIF NOT v_new AND v_ent.status IS DISTINCT FROM 'active'
        AND (v_ent.stripe_session_id IS NULL OR v_ent.stripe_session_id = v_session) THEN
    -- Revoked before refund evidence was recorded by this contract. Reopening the old URL is not a purchase.
    RETURN jsonb_build_object('ok', false, 'reason', 'purchase_revoked');
  ELSIF v_new
        OR v_ent.status IS DISTINCT FROM 'active'
        OR v_ent.stripe_session_id IS NULL
        OR public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(v_ent.stripe_session_id, NULL) THEN
    UPDATE public.entitlements
    SET status = 'active', stripe_session_id = v_session, grant_type = 'one_time', source = 'stripe_checkout'
    WHERE id = v_ent.id;
  END IF;

  INSERT INTO public.entitlement_rights (user_id, right_key, right_value)
  VALUES (v_user, 'm55_p:core_origin', '1')
  ON CONFLICT (user_id, right_key) DO UPDATE SET right_value = EXCLUDED.right_value;

  v_included := public.m55_dtr_issue_contracted_grant_v1(v_user, v_product, v_session, v_pi, 'included');
  IF v_product = 'dtr_core_full_v1' THEN
    v_topup := public.m55_dtr_issue_contracted_grant_v1(v_user, v_product, v_session, v_pi, 'full_topup');
  END IF;

  PERFORM set_config('m55.dtr_new_purchase_session', '', true);

  RETURN jsonb_build_object(
    'ok', true, 'fulfillment_newly_created', v_new, 'included', v_included, 'full_topup', v_topup
  );
END;
$$;
-- statement 52 sha256 f660997808f47ea8accf2adb1d84c6981ae0d29c020b5ead5139e88ee9ad9602
-- ── Report association ───────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.m55_dtr_product_currently_paid_v1(p_user_id text, p_product_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.entitlements WHERE user_id = p_user_id AND product_id = p_product_id) THEN
      EXISTS (
        SELECT 1 FROM public.entitlements e
        WHERE e.user_id = p_user_id AND e.product_id = p_product_id AND e.status = 'active'
          AND (e.stripe_session_id IS NULL
            OR NOT public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(e.stripe_session_id, NULL))
      )
    ELSE EXISTS (
      SELECT 1 FROM public.one_time_fulfillments f
      WHERE f.user_id = p_user_id AND f.product_id = p_product_id
        AND NOT public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(f.checkout_session_id, f.payment_intent_id)
    )
  END;
$$;
-- statement 53 sha256 e4941f92ebeabb4db7c16cd69dd0dd6c75ef5de50c9554a21c3c64e2b4128378
-- Same precedence as the application reader: FULL, LIGHT, legacy static; visible and currently paid.
CREATE OR REPLACE FUNCTION public.m55_dtr_current_report_instance_v1(p_user_id text)
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT s.id
  FROM public.dtr_report_snapshots s
  WHERE s.user_id = p_user_id
    AND s.user_hidden_at IS NULL
    AND public.m55_dtr_is_saved_report_product_v1(s.product_id)
    AND public.m55_dtr_product_currently_paid_v1(p_user_id, s.product_id)
  ORDER BY array_position(
    ARRAY['dtr_core_full_v1', 'dtr_core_light_v1', 'DTR_CORE_STATIC_V1'], s.product_id), s.created_at DESC, s.id
  LIMIT 1;
$$;
-- statement 54 sha256 a2a18d0b3b35f1776096b3f951f77dbf9d53c3f46d3509226657b70511abb170
-- Moves a wallet only when its present report is absent or no longer backed by a valid purchase,
-- or when the target is the report the application currently resolves for this user.
CREATE OR REPLACE FUNCTION public.m55_dtr_link_wallet_report_v1(p_user_id text, p_report_instance_id uuid)
RETURNS integer
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_wallet_id uuid;
BEGIN
  IF p_report_instance_id IS NULL OR EXISTS (
    SELECT 1 FROM public.reply_ticket_wallets w
    WHERE w.user_id = p_user_id AND w.report_instance_id = p_report_instance_id
  ) THEN
    RETURN 0;
  END IF;

  SELECT w.id INTO v_wallet_id
  FROM public.reply_ticket_wallets w
  LEFT JOIN public.dtr_report_snapshots s ON s.id = w.report_instance_id AND s.user_id = w.user_id
  WHERE w.user_id = p_user_id
    AND w.status = 'active'
    AND (
      w.report_instance_id IS NULL
      OR s.id IS NULL
      OR s.user_hidden_at IS NOT NULL
      OR NOT public.m55_dtr_product_currently_paid_v1(p_user_id, s.product_id)
      OR (
        p_report_instance_id = public.m55_dtr_current_report_instance_v1(p_user_id)
        AND (SELECT count(*) FROM public.reply_ticket_wallets o WHERE o.user_id = p_user_id) = 1
      )
    )
  ORDER BY public.m55_dtr_wallet_spendable_count_v1(w.id) DESC, w.created_at, w.id
  LIMIT 1;
  IF v_wallet_id IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE public.reply_ticket_wallets
  SET report_instance_id = p_report_instance_id, updated_at = now()
  WHERE id = v_wallet_id;
  RETURN 1;
END;
$$;
-- statement 55 sha256 f97e54caea4b99472e88aaa05c1ec794b0ebbe4e357bb5dca9a2a7988e342666
CREATE OR REPLACE FUNCTION public.m55_dtr_relink_wallet_report_v1(
  p_user_id text,
  p_report_instance_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user text := NULLIF(btrim(COALESCE(p_user_id, '')), '');
  v_product text;
BEGIN
  IF v_user IS NULL OR p_report_instance_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_relink_identity');
  END IF;
  PERFORM public.m55_dtr_begin_wallet_rpc_v1();
  PERFORM public.m55_dtr_lock_user_wallets_v1(v_user);

  SELECT s.product_id INTO v_product
  FROM public.dtr_report_snapshots s
  WHERE s.id = p_report_instance_id AND s.user_id = v_user AND s.user_hidden_at IS NULL;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'report_not_owned');
  END IF;
  IF NOT public.m55_dtr_product_currently_paid_v1(v_user, v_product) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'report_not_paid');
  END IF;
  RETURN jsonb_build_object(
    'ok', true, 'rows_updated', public.m55_dtr_link_wallet_report_v1(v_user, p_report_instance_id)
  );
END;
$$;
-- statement 56 sha256 c76cf26bd71f7da537561f200173489b55a21d9571ec21895b2fa9f9564e9c25
-- ── Durable full-refund evidence ─────────────────────────────────────────────
-- Accepts evidence before fulfillment. User and product stay NULL when not provable.

CREATE OR REPLACE FUNCTION public.m55_dtr_record_full_refund_charge_observation_v1(
  p_payment_intent_id text,
  p_checkout_session_id text,
  p_user_id text,
  p_product_id text,
  p_amount_jpy bigint,
  p_amount_refunded_jpy bigint,
  p_stripe_event_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_pi text := NULLIF(btrim(COALESCE(p_payment_intent_id, '')), '');
  v_session text := NULLIF(btrim(COALESCE(p_checkout_session_id, '')), '');
  v_user text := NULLIF(btrim(COALESCE(p_user_id, '')), '');
  v_product text := NULLIF(btrim(COALESCE(p_product_id, '')), '');
  v_event text := NULLIF(btrim(COALESCE(p_stripe_event_id, '')), '');
BEGIN
  IF v_pi IS NULL OR v_session IS NULL OR v_event IS NULL
     OR p_amount_jpy IS NULL OR p_amount_jpy <= 0
     OR p_amount_refunded_jpy IS NULL OR p_amount_refunded_jpy < p_amount_jpy THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_observation');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.one_time_fulfillments f
    WHERE (f.payment_intent_id = v_pi OR f.checkout_session_id = v_session)
      AND (f.checkout_session_id IS DISTINCT FROM v_session
        OR COALESCE(f.payment_intent_id, v_pi) IS DISTINCT FROM v_pi
        OR (v_user IS NOT NULL AND f.user_id IS DISTINCT FROM v_user)
        OR (v_product IS NOT NULL AND f.product_id IS DISTINCT FROM v_product))
  ) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'fulfillment_identity_mismatch');
  END IF;

  INSERT INTO public.m55_dtr_full_refund_charge_observations_v1 AS o (
    payment_intent_id, checkout_session_id, user_id, product_id,
    amount_jpy, amount_refunded_jpy, stripe_event_id
  )
  VALUES (v_pi, v_session, v_user, v_product, p_amount_jpy, p_amount_refunded_jpy, v_event)
  ON CONFLICT (payment_intent_id) DO UPDATE
    SET amount_refunded_jpy = GREATEST(o.amount_refunded_jpy, EXCLUDED.amount_refunded_jpy),
        user_id = COALESCE(o.user_id, EXCLUDED.user_id),
        product_id = COALESCE(o.product_id, EXCLUDED.product_id)
    WHERE o.checkout_session_id = EXCLUDED.checkout_session_id
      AND o.amount_jpy = EXCLUDED.amount_jpy
      AND COALESCE(o.user_id, EXCLUDED.user_id) IS NOT DISTINCT FROM COALESCE(EXCLUDED.user_id, o.user_id)
      AND COALESCE(o.product_id, EXCLUDED.product_id) IS NOT DISTINCT FROM COALESCE(EXCLUDED.product_id, o.product_id);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'observation_identity_mismatch');
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;
-- statement 57 sha256 60b0fd35efbe7f4a49528cc0d70c557e8652b118e10ebacc0c62442732e4c40f
-- ── Full-refund rights reconciliation ────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.m55_dtr_reconcile_refunded_purchase_v1(
  p_payment_intent_id text,
  p_checkout_session_id text,
  p_user_id text,
  p_product_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing public.m55_dtr_full_refund_rights_reconciliations_v1%ROWTYPE;
  v_known boolean := false;
  v_ent record;
  v_other text;
  v_disposition text := 'no_entitlement';
  v_reason text;
  v_recon_id uuid;
  v_wallet public.reply_ticket_wallets%ROWTYPE;
  v_used timestamptz[];
  v_ids uuid[];
  v_events text[];
  v_keys text[];
  v_created timestamptz[];
  v_rem integer[];
  v_try integer[];
  v_qty integer[];
  v_absorb integer;
  v_total integer;
  v_included integer;
  v_purchase record;
  v_survivor_has_grants boolean;
BEGIN
  SELECT * INTO v_existing
  FROM public.m55_dtr_full_refund_rights_reconciliations_v1
  WHERE payment_intent_id = p_payment_intent_id
  FOR UPDATE;
  IF FOUND THEN
    IF v_existing.checkout_session_id IS DISTINCT FROM p_checkout_session_id
       OR v_existing.user_id IS DISTINCT FROM p_user_id
       OR v_existing.product_id IS DISTINCT FROM p_product_id THEN
      RAISE EXCEPTION 'M55_DTR_REFUND_PURCHASE_IDENTITY_MISMATCH';
    END IF;
    IF v_existing.status = 'succeeded' THEN
      RETURN jsonb_build_object(
        'ok', true, 'outcome', 'already_reconciled', 'reconciliation_id', v_existing.reconciliation_id);
    END IF;
  END IF;

  -- Any purchase record that shares an identifier must match on every identifier.
  IF EXISTS (
    SELECT 1 FROM public.one_time_fulfillments f
    WHERE (f.payment_intent_id = p_payment_intent_id OR f.checkout_session_id = p_checkout_session_id)
      AND (f.checkout_session_id IS DISTINCT FROM p_checkout_session_id
        OR COALESCE(f.payment_intent_id, p_payment_intent_id) IS DISTINCT FROM p_payment_intent_id
        OR f.user_id IS DISTINCT FROM p_user_id
        OR f.product_id IS DISTINCT FROM p_product_id)
  ) OR EXISTS (
    SELECT 1 FROM public.reply_wallet_ledgers l
    WHERE l.event_type IN ('included_grant', 'purchase_grant')
      AND (l.stripe_payment_intent_id = p_payment_intent_id OR l.stripe_checkout_session_id = p_checkout_session_id)
      AND (l.user_id IS DISTINCT FROM p_user_id
        OR l.stripe_checkout_session_id IS DISTINCT FROM p_checkout_session_id
        OR lower(COALESCE(l.product_key, p_product_id)) IS DISTINCT FROM lower(p_product_id))
  ) OR EXISTS (
    SELECT 1 FROM public.m55_dtr_full_refund_charge_observations_v1 o
    WHERE (o.payment_intent_id = p_payment_intent_id OR o.checkout_session_id = p_checkout_session_id)
      AND (o.payment_intent_id IS DISTINCT FROM p_payment_intent_id
        OR o.checkout_session_id IS DISTINCT FROM p_checkout_session_id
        OR COALESCE(o.user_id, p_user_id) IS DISTINCT FROM p_user_id
        OR COALESCE(o.product_id, p_product_id) IS DISTINCT FROM p_product_id)
  ) THEN
    RAISE EXCEPTION 'M55_DTR_REFUND_PURCHASE_IDENTITY_MISMATCH';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.m55_dtr_full_refund_charge_observations_v1 o
    WHERE o.payment_intent_id = p_payment_intent_id
  ) AND NOT public.m55_dtr_r6_full_refund_evidence_v1(p_payment_intent_id) THEN
    RAISE EXCEPTION 'M55_DTR_FULL_REFUND_EVIDENCE_MISSING';
  END IF;

  INSERT INTO public.m55_dtr_full_refund_rights_reconciliations_v1 (
    payment_intent_id, checkout_session_id, user_id, product_id,
    status, unresolved_reason, entitlement_disposition
  )
  VALUES (
    p_payment_intent_id, p_checkout_session_id, p_user_id, p_product_id,
    'unresolved', 'in_progress', 'pending'
  )
  ON CONFLICT (payment_intent_id) DO UPDATE SET updated_at = now()
  RETURNING reconciliation_id INTO v_recon_id;

  -- Entitlement: revoke this purchase, or fall back to another valid purchase of the same product.
  IF public.m55_dtr_is_saved_report_product_v1(p_product_id) THEN
    SELECT EXISTS (
      SELECT 1 FROM public.one_time_fulfillments WHERE checkout_session_id = p_checkout_session_id
    ) INTO v_known;
    SELECT e.id, e.status, e.stripe_session_id INTO v_ent
    FROM public.entitlements e
    WHERE e.user_id = p_user_id AND e.product_id = p_product_id
    FOR UPDATE;
    IF FOUND THEN
      IF v_ent.stripe_session_id IS NOT NULL AND v_ent.stripe_session_id <> p_checkout_session_id THEN
        v_disposition := 'later_valid_entitlement_preserved';
      ELSIF v_ent.stripe_session_id IS NULL AND NOT v_known THEN
        v_disposition := 'refund_before_fulfillment';
      ELSE
        SELECT f.checkout_session_id INTO v_other
        FROM public.one_time_fulfillments f
        WHERE f.user_id = p_user_id
          AND f.product_id = p_product_id
          AND f.checkout_session_id <> p_checkout_session_id
          AND v_ent.status = 'active'
          AND NOT public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(f.checkout_session_id, f.payment_intent_id)
        ORDER BY f.fulfilled_at DESC, f.checkout_session_id
        LIMIT 1;
        IF v_other IS NOT NULL THEN
          UPDATE public.entitlements SET stripe_session_id = v_other WHERE id = v_ent.id;
          v_disposition := 'rebound_to_independent_purchase';
        ELSIF v_ent.status = 'revoked' THEN
          v_disposition := 'already_revoked';
        ELSE
          UPDATE public.entitlements SET status = 'revoked' WHERE id = v_ent.id;
          v_disposition := 'exact_matching_entitlement_revoked';
        END IF;
      END IF;
    ELSIF NOT v_known THEN
      v_disposition := 'refund_before_fulfillment';
    END IF;

    IF NOT public.m55_dtr_product_currently_paid_v1(p_user_id, 'dtr_core_full_v1')
       AND NOT public.m55_dtr_product_currently_paid_v1(p_user_id, 'dtr_core_light_v1')
       AND NOT public.m55_dtr_product_currently_paid_v1(p_user_id, 'DTR_CORE_STATIC_V1') THEN
      DELETE FROM public.entitlement_rights
      WHERE user_id = p_user_id AND right_key = 'm55_p:core_origin';
    END IF;
  END IF;

  FOR v_wallet IN
    SELECT * FROM public.reply_ticket_wallets WHERE user_id = p_user_id ORDER BY id FOR UPDATE
  LOOP
    PERFORM public.m55_dtr_materialize_unledgered_grants_v1(v_wallet.id);
    v_used := public.m55_dtr_wallet_unattributed_consumes_v1(v_wallet.id);

    SELECT array_agg(g.grant_id ORDER BY g.event_type, g.created_at, g.grant_id),
      array_agg(g.event_type ORDER BY g.event_type, g.created_at, g.grant_id),
      array_agg(g.product_key ORDER BY g.event_type, g.created_at, g.grant_id),
      array_agg(g.created_at ORDER BY g.event_type, g.created_at, g.grant_id),
      array_agg(g.remaining ORDER BY g.event_type, g.created_at, g.grant_id)
    INTO v_ids, v_events, v_keys, v_created, v_rem
    FROM public.m55_dtr_wallet_grants_v1(v_wallet.id) g
    WHERE g.state = 'refunded'
      AND g.remaining > 0
      AND (g.checkout_session_id = p_checkout_session_id
        OR g.payment_intent_id = p_payment_intent_id
        OR p_checkout_session_id = ANY (g.candidate_sessions));

    IF EXISTS (
      SELECT 1 FROM public.m55_dtr_wallet_grants_v1(v_wallet.id) g
      WHERE g.state = 'ambiguous' AND g.remaining > 0 AND p_checkout_session_id = ANY (g.candidate_sessions)
    ) THEN
      v_reason := 'grant_provenance_missing';
    END IF;

    IF v_ids IS NULL THEN
      CONTINUE;
    END IF;

    -- Revoke every unit that is certainly unused. Units history may already have used stay recorded.
    v_absorb := public.m55_dtr_absorbable_v1(v_created, v_rem, v_used);
    v_qty := array_fill(0, ARRAY[cardinality(v_rem)]);
    FOR i IN REVERSE cardinality(v_rem) .. 1 LOOP
      LOOP
        EXIT WHEN v_rem[i] = 0;
        v_try := v_rem;
        v_try[i] := v_try[i] - 1;
        EXIT WHEN public.m55_dtr_absorbable_v1(v_created, v_try, v_used) < v_absorb;
        v_rem := v_try;
        v_qty[i] := v_qty[i] + 1;
      END LOOP;
    END LOOP;

    SELECT COALESCE(sum(q), 0), COALESCE(sum(q) FILTER (WHERE e = 'included_grant'), 0)
    INTO v_total, v_included
    FROM unnest(v_qty, v_events) AS t(q, e);

    IF v_total > v_wallet.available_count
       OR v_included > v_wallet.initial_included_count
       OR v_total - v_included > v_wallet.purchased_count THEN
      v_reason := 'wallet_ledger_inconsistent';
      CONTINUE;
    END IF;

    FOR i IN 1 .. cardinality(v_qty) LOOP
      CONTINUE WHEN v_qty[i] = 0;
      v_wallet.available_count := v_wallet.available_count - v_qty[i];
      INSERT INTO public.m55_dtr_full_refund_grant_revocations_v1 AS r (
        reconciliation_id, wallet_id, grant_ledger_id, revoked_qty
      )
      VALUES (v_recon_id, v_wallet.id, v_ids[i], v_qty[i])
      ON CONFLICT (reconciliation_id, grant_ledger_id) DO UPDATE
        SET revoked_qty = r.revoked_qty + EXCLUDED.revoked_qty;
      INSERT INTO public.reply_wallet_ledgers (
        user_id, wallet_id, delta, balance_after, event_type, source_of_grant,
        grant_ledger_id, stripe_checkout_session_id, stripe_payment_intent_id, product_key
      )
      VALUES (
        p_user_id, v_wallet.id, -v_qty[i], v_wallet.available_count, 'recovery_adjust', 'RECOVERY',
        v_ids[i], p_checkout_session_id, p_payment_intent_id, COALESCE(v_keys[i], p_product_id)
      );
    END LOOP;

    UPDATE public.reply_ticket_wallets
    SET initial_included_count = initial_included_count - v_included,
        purchased_count = purchased_count - (v_total - v_included),
        available_count = v_wallet.available_count,
        updated_at = now()
    WHERE id = v_wallet.id AND v_total > 0;

    IF v_absorb > 0 AND (SELECT r.ambiguous FROM public.m55_dtr_wallet_rights_v1(v_wallet.id) r) > 0 THEN
      v_reason := COALESCE(v_reason, 'historical_consumption_unattributed');
    END IF;
  END LOOP;

  -- A surviving purchase that shared units with this one now receives its own contracted units.
  FOR v_purchase IN
    SELECT f.*, w.id AS wallet_id, w.consumed_count
    FROM public.entitlements e
    JOIN public.one_time_fulfillments f
      ON f.checkout_session_id = e.stripe_session_id AND f.user_id = e.user_id AND f.product_id = e.product_id
    JOIN public.reply_ticket_wallets w ON w.user_id = e.user_id
    WHERE e.user_id = p_user_id
      AND e.status = 'active'
      AND public.m55_dtr_is_saved_report_product_v1(e.product_id)
      AND NOT public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(f.checkout_session_id, f.payment_intent_id)
    ORDER BY f.fulfilled_at, f.checkout_session_id
    LIMIT 1
  LOOP
  SELECT EXISTS (
    SELECT 1
    FROM public.reply_wallet_ledgers l
    JOIN public.m55_dtr_wallet_grants_v1(l.wallet_id) g ON g.grant_id = l.id
    WHERE l.user_id = p_user_id
      AND l.stripe_checkout_session_id = v_purchase.checkout_session_id
      AND g.state = 'valid'
      AND g.net_qty > 0
  ) INTO v_survivor_has_grants;
  IF v_survivor_has_grants
     AND public.m55_dtr_wallet_spendable_count_v1(v_purchase.wallet_id)
         >= GREATEST(
           0,
           public.m55_dtr_family_benefit_cap_v1(p_user_id) - COALESCE(v_purchase.consumed_count, 0)
         ) THEN
    CONTINUE;
  END IF;
    PERFORM public.m55_dtr_issue_contracted_grant_v1(
      p_user_id, v_purchase.product_id, v_purchase.checkout_session_id, v_purchase.payment_intent_id, 'included');
    IF v_purchase.product_id = 'dtr_core_full_v1' THEN
      PERFORM public.m55_dtr_issue_contracted_grant_v1(
        p_user_id, v_purchase.product_id, v_purchase.checkout_session_id, v_purchase.payment_intent_id, 'full_topup');
    END IF;
  END LOOP;

  PERFORM public.m55_dtr_link_wallet_report_v1(p_user_id, public.m55_dtr_current_report_instance_v1(p_user_id));

  UPDATE public.m55_dtr_full_refund_rights_reconciliations_v1
  SET status = CASE WHEN v_reason IS NULL THEN 'succeeded' ELSE 'unresolved' END,
      unresolved_reason = v_reason,
      entitlement_disposition = CASE
        WHEN v_existing.reconciliation_id IS NOT NULL THEN v_existing.entitlement_disposition
        ELSE v_disposition END,
      updated_at = now()
  WHERE reconciliation_id = v_recon_id;

  RETURN jsonb_build_object(
    'ok', v_reason IS NULL,
    'outcome', CASE WHEN v_reason IS NULL THEN 'succeeded' ELSE 'durable_unresolved' END,
    'reason', v_reason,
    'reconciliation_id', v_recon_id,
    'entitlement_disposition', v_disposition
  );
END;
$$;
-- statement 58 sha256 7b3ce046a43914f35a12ec76ab94d85b9d9db3a75b5e430c5a154756232d3ff4
CREATE OR REPLACE FUNCTION public.m55_dtr_full_refund_rights_reconcile_v1(
  p_payment_intent_id text,
  p_checkout_session_id text,
  p_user_id text,
  p_product_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_pi text := NULLIF(btrim(COALESCE(p_payment_intent_id, '')), '');
  v_session text := NULLIF(btrim(COALESCE(p_checkout_session_id, '')), '');
  v_user text := NULLIF(btrim(COALESCE(p_user_id, '')), '');
  v_product text := NULLIF(btrim(COALESCE(p_product_id, '')), '');
  v_result jsonb;
  v_pending record;
BEGIN
  IF v_pi IS NULL OR v_session IS NULL OR v_user IS NULL OR v_product IS NULL THEN
    RAISE EXCEPTION 'M55_DTR_REFUND_IDENTITY_REQUIRED';
  END IF;
  PERFORM public.m55_dtr_begin_wallet_rpc_v1();
  PERFORM public.m55_dtr_lock_user_wallets_v1(v_user);

  v_result := public.m55_dtr_reconcile_refunded_purchase_v1(v_pi, v_session, v_user, v_product);

  -- This refund can remove the ambiguity that kept an earlier one unresolved.
  FOR v_pending IN
    SELECT payment_intent_id, checkout_session_id, product_id
    FROM public.m55_dtr_full_refund_rights_reconciliations_v1
    WHERE user_id = v_user AND status = 'unresolved' AND payment_intent_id <> v_pi
    ORDER BY created_at, payment_intent_id
  LOOP
    PERFORM public.m55_dtr_reconcile_refunded_purchase_v1(
      v_pending.payment_intent_id, v_pending.checkout_session_id, v_user, v_pending.product_id);
  END LOOP;
  RETURN v_result;
END;
$$;
-- statement 59 sha256 29b41cdca9c85ab0289d2837b75afceb667a275c76352a6edcb5a3726a562d58
-- ── Consume RPC replacements ─────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.m55_consult_reply_commit(
  p_user_id text,
  p_report_instance_id uuid,
  p_consult_thread_id uuid,
  p_idempotency_key text,
  p_user_message text,
  p_assistant_message text,
  p_message_created_at timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_fingerprint text;
  v_commit_id uuid;
  v_commit_status text;
  v_commit_fingerprint text;
  v_commit_user_msg_id uuid;
  v_commit_asst_msg_id uuid;
  v_thread_user text;
  v_wallet_id uuid;
  v_wallet_status text;
  v_wallet_report_instance_id uuid;
  v_avail_before int;
  v_avail_after int;
  v_consumed_before int;
  v_initial int;
  v_purchased int;
  v_user_msg_id uuid;
  v_asst_msg_id uuid;
  v_thread_credits_total int;
  v_thread_credits_remaining int;
  v_thread_state text;
  v_assistant_content text;
  v_cap constant int := 5;
  v_spendable int;
  v_grant_id uuid;
BEGIN
  PERFORM public.m55_dtr_begin_wallet_rpc_v1();

  IF p_user_id IS NULL OR length(btrim(p_user_id)) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'INVALID_ARGUMENT', 'message', 'user_id required');
  END IF;
  IF p_report_instance_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'INVALID_ARGUMENT', 'message', 'report_instance_id required');
  END IF;
  IF p_consult_thread_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'INVALID_ARGUMENT', 'message', 'consult_thread_id required');
  END IF;
  IF p_idempotency_key IS NULL OR length(btrim(p_idempotency_key)) < 8 OR length(btrim(p_idempotency_key)) > 128 THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'INVALID_ARGUMENT', 'message', 'idempotency_key length must be 8-128');
  END IF;
  IF p_user_message IS NULL OR length(btrim(p_user_message)) < 10 OR length(p_user_message) > 500 THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'INVALID_ARGUMENT', 'message', 'user_message length must be 10-500');
  END IF;
  IF p_assistant_message IS NULL OR length(btrim(p_assistant_message)) < 1 OR length(p_assistant_message) > 2800 THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'INVALID_ARGUMENT', 'message', 'assistant_message length must be 1-2800');
  END IF;

  v_fingerprint := md5(concat_ws('|', p_user_message, p_assistant_message));

  SELECT id, status, payload_fingerprint, user_message_id, assistant_message_id, wallet_after
  INTO v_commit_id, v_commit_status, v_commit_fingerprint, v_commit_user_msg_id, v_commit_asst_msg_id, v_avail_after
  FROM consult_send_commits
  WHERE user_id = p_user_id
    AND report_instance_id = p_report_instance_id
    AND idempotency_key = p_idempotency_key
  FOR UPDATE;

  IF FOUND THEN
    IF v_commit_status = 'succeeded' THEN
      IF v_commit_fingerprint IS DISTINCT FROM v_fingerprint THEN
        RETURN jsonb_build_object('ok', false, 'error_code', 'IDEMPOTENCY_CONFLICT', 'message', 'idempotency key reused with different payload');
      END IF;
      IF v_commit_asst_msg_id IS NOT NULL THEN
        SELECT content INTO v_assistant_content FROM consult_messages WHERE id = v_commit_asst_msg_id;
      END IF;
      SELECT credits_total, credits_remaining, state
      INTO v_thread_credits_total, v_thread_credits_remaining, v_thread_state
      FROM consult_threads WHERE id = p_consult_thread_id;
      RETURN jsonb_build_object(
        'ok', true, 'mode', 'replay', 'consumption_applied', false,
        'wallet_before', COALESCE(v_avail_after, 0), 'wallet_after', COALESCE(v_avail_after, 0),
        'thread_state', COALESCE(v_thread_state, 'read_only'),
        'thread_credits_remaining', COALESCE(v_thread_credits_remaining, 0),
        'thread_credits_total', COALESCE(v_thread_credits_total, 0),
        'assistant_content', COALESCE(v_assistant_content, p_assistant_message)
      );
    END IF;
    IF v_commit_status = 'pending' THEN
      RETURN jsonb_build_object('ok', false, 'error_code', 'COMMIT_IN_PROGRESS', 'message', 'commit already in progress for this idempotency key');
    END IF;
  ELSE
    INSERT INTO consult_send_commits (
      user_id, report_instance_id, idempotency_key, payload_fingerprint, consult_thread_id, status
    )
    VALUES (
      p_user_id, p_report_instance_id, p_idempotency_key, v_fingerprint, p_consult_thread_id, 'pending'
    )
    RETURNING id INTO v_commit_id;
  END IF;

  SELECT user_id INTO v_thread_user
  FROM consult_threads
  WHERE id = p_consult_thread_id
  FOR UPDATE;

  IF NOT FOUND THEN
    UPDATE consult_send_commits SET status = 'failed', updated_at = now() WHERE id = v_commit_id;
    RETURN jsonb_build_object('ok', false, 'error_code', 'THREAD_NOT_FOUND', 'message', 'consult thread not found');
  END IF;
  IF v_thread_user IS DISTINCT FROM p_user_id THEN
    UPDATE consult_send_commits SET status = 'failed', updated_at = now() WHERE id = v_commit_id;
    RETURN jsonb_build_object('ok', false, 'error_code', 'THREAD_USER_MISMATCH', 'message', 'consult thread user mismatch');
  END IF;

  PERFORM public.m55_dtr_lock_user_wallets_v1(p_user_id);

  SELECT w.id, w.status, w.report_instance_id, w.available_count, w.consumed_count, w.initial_included_count, w.purchased_count
  INTO v_wallet_id, v_wallet_status, v_wallet_report_instance_id, v_avail_before, v_consumed_before, v_initial, v_purchased
  FROM reply_ticket_wallets w
  WHERE w.user_id = p_user_id
    AND w.report_instance_id = p_report_instance_id
  FOR UPDATE;

  IF NOT FOUND THEN
    UPDATE consult_send_commits SET status = 'failed', updated_at = now() WHERE id = v_commit_id;
    RETURN jsonb_build_object('ok', false, 'error_code', 'WALLET_NOT_FOUND', 'message', 'scoped wallet not found');
  END IF;
  IF v_wallet_report_instance_id IS NULL THEN
    UPDATE consult_send_commits SET status = 'failed', updated_at = now() WHERE id = v_commit_id;
    RETURN jsonb_build_object('ok', false, 'error_code', 'FORBIDDEN_NULL_SCOPE', 'message', 'null-scope wallet forbidden');
  END IF;
  IF v_wallet_status <> 'active' THEN
    UPDATE consult_send_commits SET status = 'failed', updated_at = now() WHERE id = v_commit_id;
    RETURN jsonb_build_object('ok', false, 'error_code', 'WALLET_NOT_ACTIVE', 'message', 'wallet not active');
  END IF;

  v_spendable := public.m55_dtr_wallet_spendable_count_v1(v_wallet_id);
  IF v_spendable <= 0 THEN
    UPDATE consult_send_commits SET status = 'failed', updated_at = now() WHERE id = v_commit_id;
    RETURN jsonb_build_object('ok', false, 'error_code', 'WALLET_NO_BALANCE', 'message', 'no available balance');
  END IF;

  v_grant_id := public.m55_dtr_allocate_consume_grant_v1(v_wallet_id);
  IF v_grant_id IS NULL THEN
    UPDATE consult_send_commits SET status = 'failed', updated_at = now() WHERE id = v_commit_id;
    RETURN jsonb_build_object('ok', false, 'error_code', 'WALLET_NO_BALANCE', 'message', 'no attributable grant');
  END IF;

  INSERT INTO consult_messages (thread_id, role, content, created_at)
  VALUES (p_consult_thread_id, 'user', p_user_message, p_message_created_at)
  RETURNING id INTO v_user_msg_id;

  INSERT INTO consult_messages (thread_id, role, content, created_at)
  VALUES (p_consult_thread_id, 'assistant', p_assistant_message, p_message_created_at)
  RETURNING id INTO v_asst_msg_id;

  UPDATE reply_ticket_wallets
  SET consumed_count = consumed_count + 1,
      available_count = available_count - 1,
      updated_at = now()
  WHERE id = v_wallet_id
  RETURNING available_count INTO v_avail_after;

  INSERT INTO reply_wallet_ledgers (
    user_id, wallet_id, reply_session_id, consult_commit_id, delta, balance_after,
    event_type, source_of_grant, grant_ledger_id, report_instance_id
  )
  VALUES (
    p_user_id, v_wallet_id, NULL, v_commit_id, -1, v_avail_after,
    'reply_consume', NULL, v_grant_id, p_report_instance_id
  );

  v_thread_credits_remaining := GREATEST(0, public.m55_dtr_wallet_spendable_count_v1(v_wallet_id));
  v_thread_state := CASE WHEN v_thread_credits_remaining <= 0 THEN 'read_only' ELSE 'writable' END;
  v_thread_credits_total := LEAST(
    v_cap,
    GREATEST(
      (SELECT credits_total FROM consult_threads WHERE id = p_consult_thread_id),
      COALESCE(v_initial, 0) + COALESCE(v_purchased, 0)
    )
  );

  UPDATE consult_threads
  SET credits_remaining = v_thread_credits_remaining,
      credits_total = v_thread_credits_total,
      state = v_thread_state,
      updated_at = now()
  WHERE id = p_consult_thread_id;

  UPDATE consult_send_commits
  SET status = 'succeeded',
      user_message_id = v_user_msg_id,
      assistant_message_id = v_asst_msg_id,
      wallet_id = v_wallet_id,
      wallet_before = v_avail_before,
      wallet_after = v_avail_after,
      updated_at = now()
  WHERE id = v_commit_id;

  RETURN jsonb_build_object(
    'ok', true, 'mode', 'consumed', 'consumption_applied', true,
    'wallet_before', v_avail_before, 'wallet_after', v_avail_after,
    'thread_state', v_thread_state,
    'thread_credits_remaining', v_thread_credits_remaining,
    'thread_credits_total', v_thread_credits_total,
    'assistant_content', p_assistant_message
  );
EXCEPTION
  WHEN OTHERS THEN
    IF v_commit_id IS NOT NULL THEN
      UPDATE consult_send_commits
      SET status = 'failed', updated_at = now()
      WHERE id = v_commit_id AND status = 'pending';
    END IF;
    RAISE;
END;
$$;
-- statement 60 sha256 d3420b9c0741357b20be64deeee69ebf1ab4a01650d0a099f75dc33c7b155384
CREATE OR REPLACE FUNCTION public.m55_reply_generate_commit(
  p_user_id text,
  p_reply_session_id uuid,
  p_payload_json jsonb,
  p_theme text,
  p_generator_version text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_wallet_id uuid;
  v_avail_before int;
  v_avail_after int;
  v_wstatus text;
  v_sess_user text;
  v_sess_status text;
  v_sess_theme text;
  v_doc_id uuid;
  v_wallet_count int;
  v_spendable int;
  v_grant_id uuid;
BEGIN
  PERFORM public.m55_dtr_begin_wallet_rpc_v1();

  IF p_user_id IS NULL OR length(trim(p_user_id)) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'INVALID_ARGUMENT', 'message', 'user_id required');
  END IF;
  IF p_reply_session_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'INVALID_ARGUMENT', 'message', 'reply_session_id required');
  END IF;
  IF p_theme IS NULL OR length(trim(p_theme)) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'INVALID_ARGUMENT', 'message', 'theme required');
  END IF;
  IF p_payload_json IS NULL OR jsonb_typeof(p_payload_json) <> 'object' THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'INVALID_ARGUMENT', 'message', 'payload_json must be object');
  END IF;
  IF (p_payload_json->>'theme') IS DISTINCT FROM p_theme THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'PAYLOAD_THEME_MISMATCH', 'message', 'payload_json.theme must match p_theme');
  END IF;

  SELECT user_id, status, theme
  INTO v_sess_user, v_sess_status, v_sess_theme
  FROM reply_sessions
  WHERE id = p_reply_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'SESSION_NOT_FOUND', 'message', 'Session not found');
  END IF;
  IF v_sess_user IS DISTINCT FROM p_user_id THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'SESSION_USER_MISMATCH', 'message', 'Session user mismatch');
  END IF;
  IF v_sess_theme IS DISTINCT FROM p_theme THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'THEME_MISMATCH', 'message', 'theme does not match session');
  END IF;

  PERFORM public.m55_dtr_lock_user_wallets_v1(p_user_id);

  SELECT count(*) INTO v_wallet_count
  FROM reply_ticket_wallets
  WHERE user_id = p_user_id;

  SELECT id INTO v_doc_id
  FROM reply_documents
  WHERE reply_session_id = p_reply_session_id;

  IF FOUND THEN
    IF v_wallet_count = 1 THEN
      SELECT id, available_count, status
      INTO v_wallet_id, v_avail_before, v_wstatus
      FROM reply_ticket_wallets
      WHERE user_id = p_user_id;
    END IF;
    RETURN jsonb_build_object(
      'ok', true, 'mode', 'replay', 'reply_document_id', v_doc_id,
      'wallet_before', COALESCE(v_avail_before, 0),
      'wallet_after', COALESCE(v_avail_before, 0),
      'consumption_applied', false
    );
  END IF;

  IF v_wallet_count <> 1 THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'FORBIDDEN', 'message', 'Wallet scope ambiguous');
  END IF;

  SELECT id, available_count, status
  INTO v_wallet_id, v_avail_before, v_wstatus
  FROM reply_ticket_wallets
  WHERE user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'FORBIDDEN', 'message', 'Wallet not found');
  END IF;
  IF v_wstatus <> 'active' THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'FORBIDDEN', 'message', 'Wallet not active');
  END IF;

  v_spendable := public.m55_dtr_wallet_spendable_count_v1(v_wallet_id);
  IF v_spendable <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'FORBIDDEN', 'message', 'No available replies');
  END IF;

  IF v_sess_status NOT IN ('accepted', 'generating', 'failed') THEN
    IF v_sess_status = 'cancelled' THEN
      RETURN jsonb_build_object('ok', false, 'error_code', 'FORBIDDEN', 'message', 'Session cancelled');
    END IF;
    RETURN jsonb_build_object('ok', false, 'error_code', 'SESSION_NOT_CONSUMABLE', 'message', 'Session status does not allow consume');
  END IF;

  v_grant_id := public.m55_dtr_allocate_consume_grant_v1(v_wallet_id);
  IF v_grant_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'FORBIDDEN', 'message', 'No attributable grant');
  END IF;

  v_avail_after := v_avail_before - 1;

  INSERT INTO reply_documents (
    reply_session_id, user_id, theme, payload_json, version, generator_version
  )
  VALUES (
    p_reply_session_id, p_user_id, p_theme, p_payload_json, '1.1', p_generator_version
  )
  ON CONFLICT (reply_session_id) DO NOTHING
  RETURNING id INTO v_doc_id;

  IF v_doc_id IS NULL THEN
    SELECT id INTO v_doc_id FROM reply_documents WHERE reply_session_id = p_reply_session_id;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'error_code', 'INTERNAL_RACE', 'message', 'Document insert race failed');
    END IF;
    SELECT available_count INTO v_avail_before FROM reply_ticket_wallets WHERE id = v_wallet_id;
    RETURN jsonb_build_object(
      'ok', true, 'mode', 'replay', 'reply_document_id', v_doc_id,
      'wallet_before', v_avail_before, 'wallet_after', v_avail_before, 'consumption_applied', false
    );
  END IF;

  UPDATE reply_ticket_wallets
  SET consumed_count = consumed_count + 1,
      available_count = available_count - 1,
      updated_at = now()
  WHERE id = v_wallet_id;

  INSERT INTO reply_wallet_ledgers (
    user_id, wallet_id, reply_session_id, delta, balance_after, event_type, source_of_grant, grant_ledger_id
  )
  VALUES (
    p_user_id, v_wallet_id, p_reply_session_id, -1, v_avail_after, 'reply_consume', NULL, v_grant_id
  );

  UPDATE reply_sessions
  SET status = 'succeeded', updated_at = now()
  WHERE id = p_reply_session_id;

  RETURN jsonb_build_object(
    'ok', true, 'mode', 'consumed', 'reply_document_id', v_doc_id,
    'wallet_before', v_avail_before, 'wallet_after', v_avail_after, 'consumption_applied', true
  );
END;
$$;
-- statement 61 sha256 9e17fa8c1c6eccd687dcc17ec652d491164b005aa6e468ba669ae74c512612bf
-- Ticket fulfillment: preserve existing contract and add user advisory lock.
CREATE OR REPLACE FUNCTION public.m55_reply_ticket_fulfill_checkout_event (
  p_stripe_event_id text,
  p_checkout_session_id text,
  p_payment_intent_id text DEFAULT NULL,
  p_product_key text DEFAULT NULL::text,
  p_report_instance_id uuid DEFAULT NULL::uuid,
  p_wallet_scope_user_id text DEFAULT NULL::text,
  p_user_ref_hash text DEFAULT NULL,
  p_quantity integer DEFAULT 1
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_legacy_sku CONSTANT text := 'additional_reply_ticket';
  v_upgrade_sku CONSTANT text := 'dtr_core_light_to_full_upgrade_v1';
  v_product_key text;
  v_is_legacy boolean;
  v_is_upgrade boolean;
  v_own boolean;
  r_wallet reply_ticket_wallets%ROWTYPE;
  v_ledger_id uuid;
  v_new_purchased int;
  v_new_avail int;
  v_purchased_delta int;
  v_ledger_delta int;
  v_full_max_purchased CONSTANT int := 4;
  v_total_cap CONSTANT int := 5;
  v_dup_wallet_id uuid;
  v_dup_ledger_id uuid;
  v_live jsonb;
  v_live_included int;
  v_live_purchased int;
BEGIN
  PERFORM public.m55_dtr_begin_wallet_rpc_v1();

  IF p_stripe_event_id IS NULL OR length(btrim(p_stripe_event_id)) = 0 THEN
    RETURN jsonb_build_object('status', 'rejected_invalid_product', 'wallet_id', NULL, 'ledger_id', NULL, 'available_count', NULL, 'purchased_count', NULL, 'reason', 'missing_stripe_event_id');
  END IF;
  IF p_checkout_session_id IS NULL OR length(btrim(p_checkout_session_id)) = 0 THEN
    RETURN jsonb_build_object('status', 'rejected_invalid_product', 'wallet_id', NULL, 'ledger_id', NULL, 'available_count', NULL, 'purchased_count', NULL, 'reason', 'missing_checkout_session_id');
  END IF;
  IF p_quantity IS DISTINCT FROM 1 THEN
    RETURN jsonb_build_object('status', 'rejected_invalid_product', 'wallet_id', NULL, 'ledger_id', NULL, 'available_count', NULL, 'purchased_count', NULL, 'reason', 'quantity_must_be_one');
  END IF;

  v_product_key := lower(btrim(COALESCE(p_product_key, '')));
  v_is_legacy := (v_product_key = lower(v_legacy_sku));
  v_is_upgrade := (v_product_key = lower(v_upgrade_sku));
  IF NOT (v_is_legacy OR v_is_upgrade) THEN
    RETURN jsonb_build_object('status', 'rejected_invalid_product', 'wallet_id', NULL, 'ledger_id', NULL, 'available_count', NULL, 'purchased_count', NULL, 'reason', 'product_key_mismatch');
  END IF;
  IF p_report_instance_id IS NULL THEN
    RETURN jsonb_build_object('status', 'rejected_invalid_product', 'wallet_id', NULL, 'ledger_id', NULL, 'available_count', NULL, 'purchased_count', NULL, 'reason', 'missing_report_instance_id');
  END IF;
  IF p_wallet_scope_user_id IS NULL OR length(btrim(p_wallet_scope_user_id)) = 0 THEN
    RETURN jsonb_build_object('status', 'rejected_invalid_product', 'wallet_id', NULL, 'ledger_id', NULL, 'available_count', NULL, 'purchased_count', NULL, 'reason', 'missing_wallet_scope_user_id');
  END IF;

  BEGIN
    INSERT INTO public.stripe_processed_events (
      stripe_event_id, checkout_session_id, payment_intent_id, product_key,
      report_instance_id, user_ref_hash, status, processed_at, updated_at
    )
    VALUES (
      btrim(p_stripe_event_id), btrim(p_checkout_session_id),
      NULLIF(btrim(COALESCE(p_payment_intent_id, '')), ''), btrim(p_product_key),
      p_report_instance_id,
      CASE WHEN p_user_ref_hash IS NULL THEN NULL WHEN length(btrim(p_user_ref_hash)) = 0 THEN NULL ELSE btrim(p_user_ref_hash) END,
      'received', NULL, now()
    );
  EXCEPTION
    WHEN unique_violation THEN
      SELECT l.wallet_id, l.id INTO v_dup_wallet_id, v_dup_ledger_id
      FROM public.reply_wallet_ledgers l
      WHERE l.stripe_event_id = btrim(p_stripe_event_id)
      ORDER BY l.id DESC
      LIMIT 1;
      IF v_dup_wallet_id IS NOT NULL AND v_dup_ledger_id IS NOT NULL THEN
        RETURN jsonb_build_object('status', 'duplicate_noop', 'wallet_id', v_dup_wallet_id, 'ledger_id', v_dup_ledger_id, 'available_count', NULL, 'purchased_count', NULL, 'reason', NULL);
      END IF;
      RETURN jsonb_build_object('status', 'duplicate_noop', 'wallet_id', NULL, 'ledger_id', NULL, 'available_count', NULL, 'purchased_count', NULL, 'reason', 'duplicate_without_ledger_grant');
  END;

  SELECT EXISTS (
    SELECT 1 FROM public.dtr_report_snapshots s
    WHERE s.id = p_report_instance_id AND s.user_id = btrim(p_wallet_scope_user_id)
  ) INTO v_own;

  IF NOT COALESCE(v_own, FALSE) THEN
    UPDATE public.stripe_processed_events e
    SET status = 'rejected_not_owner', updated_at = now()
    WHERE e.stripe_event_id = btrim(p_stripe_event_id);
    RETURN jsonb_build_object('status', 'rejected_not_owner', 'wallet_id', NULL, 'ledger_id', NULL, 'available_count', NULL, 'purchased_count', NULL, 'reason', 'snapshot_ownership_failed');
  END IF;

  PERFORM public.m55_dtr_lock_user_wallets_v1(btrim(p_wallet_scope_user_id));

  IF public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(p_checkout_session_id, p_payment_intent_id) THEN
    UPDATE public.stripe_processed_events e
    SET status = 'rejected_invalid_product', updated_at = now()
    WHERE e.stripe_event_id = btrim(p_stripe_event_id);
    RETURN jsonb_build_object('status', 'rejected_invalid_product', 'wallet_id', NULL, 'ledger_id', NULL, 'available_count', NULL, 'purchased_count', NULL, 'reason', 'purchase_refunded');
  END IF;

  SELECT l.wallet_id, l.id INTO v_dup_wallet_id, v_dup_ledger_id
  FROM public.reply_wallet_ledgers l
  WHERE l.user_id = btrim(p_wallet_scope_user_id)
    AND l.stripe_checkout_session_id = btrim(p_checkout_session_id)
    AND l.event_type = 'purchase_grant'
  LIMIT 1;
  IF FOUND THEN
    UPDATE public.stripe_processed_events e
    SET status = 'processed', processed_at = now(), updated_at = now()
    WHERE e.stripe_event_id = btrim(p_stripe_event_id);
    RETURN jsonb_build_object('status', 'duplicate_noop', 'wallet_id', v_dup_wallet_id, 'ledger_id', v_dup_ledger_id, 'available_count', NULL, 'purchased_count', NULL, 'reason', NULL);
  END IF;

  SELECT * INTO r_wallet
  FROM public.reply_ticket_wallets w
  WHERE w.user_id = btrim(p_wallet_scope_user_id)
    AND w.report_instance_id = p_report_instance_id
  FOR UPDATE;

  IF NOT FOUND THEN
    UPDATE public.stripe_processed_events e
    SET status = 'rejected_not_owner', updated_at = now()
    WHERE e.stripe_event_id = btrim(p_stripe_event_id);
    RETURN jsonb_build_object('status', 'rejected_not_owner', 'wallet_id', NULL, 'ledger_id', NULL, 'available_count', NULL, 'purchased_count', NULL, 'reason', 'wallet_not_found_for_report');
  END IF;

  IF r_wallet.status IS DISTINCT FROM 'active' THEN
    UPDATE public.stripe_processed_events e
    SET status = 'rejected_wallet_inactive', updated_at = now()
    WHERE e.stripe_event_id = btrim(p_stripe_event_id);
    RETURN jsonb_build_object('status', 'rejected_wallet_inactive', 'wallet_id', NULL, 'ledger_id', NULL, 'available_count', NULL, 'purchased_count', NULL, 'reason', 'wallet_not_active');
  END IF;

  -- Refunded purchases do not count toward the cap.
  v_live := public.m55_dtr_wallet_live_counts_v1(r_wallet.id);
  v_live_included := (v_live ->> 'included')::integer;
  v_live_purchased := (v_live ->> 'purchased')::integer;
  IF (v_live_included + v_live_purchased >= v_total_cap)
     OR (v_live_purchased >= v_full_max_purchased) THEN
    UPDATE public.stripe_processed_events e
    SET status = 'skipped_cap', updated_at = now()
    WHERE e.stripe_event_id = btrim(p_stripe_event_id);
    RETURN jsonb_build_object('status', 'skipped_cap', 'wallet_id', NULL, 'ledger_id', NULL, 'available_count', NULL, 'purchased_count', NULL, 'reason', 'cap_reached');
  END IF;

  IF v_is_legacy THEN
    v_new_purchased := r_wallet.purchased_count + 1;
    v_new_avail := r_wallet.available_count + 1;
    v_ledger_delta := 1;
    UPDATE public.reply_ticket_wallets w
    SET purchased_count = v_new_purchased, available_count = v_new_avail, updated_at = now()
    WHERE w.id = r_wallet.id;
    INSERT INTO public.reply_wallet_ledgers (
      user_id, wallet_id, reply_session_id, report_instance_id,
      delta, balance_after, event_type, source_of_grant,
      stripe_event_id, stripe_checkout_session_id, stripe_payment_intent_id, product_key
    )
    VALUES (
      btrim(p_wallet_scope_user_id), r_wallet.id, NULL, p_report_instance_id,
      v_ledger_delta, v_new_avail, 'purchase_grant', 'PURCHASE',
      btrim(p_stripe_event_id), btrim(p_checkout_session_id),
      NULLIF(btrim(COALESCE(p_payment_intent_id, '')), ''), btrim(p_product_key)
    )
    RETURNING id INTO v_ledger_id;
  ELSIF v_is_upgrade THEN
    v_purchased_delta := GREATEST(0, v_full_max_purchased - v_live_purchased);
    IF v_purchased_delta = 0 THEN
      UPDATE public.stripe_processed_events e
      SET status = 'skipped_cap', updated_at = now()
      WHERE e.stripe_event_id = btrim(p_stripe_event_id);
      RETURN jsonb_build_object('status', 'skipped_cap', 'wallet_id', NULL, 'ledger_id', NULL, 'available_count', NULL, 'purchased_count', NULL, 'reason', 'upgrade_no_delta');
    END IF;
    v_new_purchased := r_wallet.purchased_count + v_purchased_delta;
    v_new_avail := r_wallet.available_count + v_purchased_delta;
    v_ledger_delta := v_purchased_delta;
    UPDATE public.reply_ticket_wallets w
    SET purchased_count = v_new_purchased, available_count = v_new_avail, updated_at = now()
    WHERE w.id = r_wallet.id;
    INSERT INTO public.reply_wallet_ledgers (
      user_id, wallet_id, reply_session_id, report_instance_id,
      delta, balance_after, event_type, source_of_grant,
      stripe_event_id, stripe_checkout_session_id, stripe_payment_intent_id, product_key
    )
    VALUES (
      btrim(p_wallet_scope_user_id), r_wallet.id, NULL, p_report_instance_id,
      v_ledger_delta, v_new_avail, 'purchase_grant', 'PURCHASE',
      btrim(p_stripe_event_id), btrim(p_checkout_session_id),
      NULLIF(btrim(COALESCE(p_payment_intent_id, '')), ''), btrim(p_product_key)
    )
    RETURNING id INTO v_ledger_id;
  END IF;

  UPDATE public.stripe_processed_events e
  SET status = 'processed', processed_at = now(), updated_at = now()
  WHERE e.stripe_event_id = btrim(p_stripe_event_id);

  RETURN jsonb_build_object(
    'status', 'processed',
    'wallet_id', r_wallet.id,
    'ledger_id', v_ledger_id,
    'available_count', v_new_avail,
    'purchased_count', v_new_purchased,
    'reason', NULL
  );
END;
$$;
-- statement 62 sha256 7a5d7d093eb542c03a8ae13bf1fa57317f2b2b8e80fdd4d5d17ffe7ba38b3f65
-- ── Account deletion: pseudonymize retained full-refund evidence ─────────────
-- Uses the canonical random deletion subject recorded by the existing deletion ledger.

ALTER FUNCTION public.m55_account_deletion_process_v1(text, text, text, text)
  RENAME TO m55_account_deletion_process_dtr_prev_v1;
-- statement 63 sha256 9ea545a39f23006f6633d945aa3294b73bd216636f6756ee1f9353e67e99090a
CREATE FUNCTION public.m55_account_deletion_process_v1(
  p_svix_id text,
  p_event_type text,
  p_clerk_user_id text,
  p_user_ref_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_base_result jsonb;
  v_subject text;
BEGIN
  -- The base function deletes consult_send_commits before the ledger rows that must reference them,
  -- which violates reply_wallet_ledgers_reply_consume_ref_check. Remove those rows first, and keep
  -- them when the base function does not succeed.
  BEGIN
    DELETE FROM public.reply_wallet_ledgers
    WHERE user_id = p_clerk_user_id AND consult_commit_id IS NOT NULL;
    v_base_result := public.m55_account_deletion_process_dtr_prev_v1(
      p_svix_id, p_event_type, p_clerk_user_id, p_user_ref_hash
    );
    IF v_base_result ->> 'status' IS DISTINCT FROM 'succeeded' THEN
      RAISE EXCEPTION USING ERRCODE = 'M5501', MESSAGE = 'deletion_not_succeeded';
    END IF;
  EXCEPTION
    WHEN SQLSTATE 'M5501' THEN
      v_base_result := public.m55_account_deletion_process_dtr_prev_v1(
        p_svix_id, p_event_type, p_clerk_user_id, p_user_ref_hash
      );
  END;
  IF COALESCE((v_base_result ->> 'ok')::boolean, false) IS NOT TRUE
    OR v_base_result ->> 'status' IS DISTINCT FROM 'succeeded'
  THEN
    RETURN v_base_result;
  END IF;

  -- Waits for an in-flight refund of the same user so its evidence is pseudonymized too.
  PERFORM public.m55_dtr_lock_user_wallets_v1(p_clerk_user_id);

  IF EXISTS (SELECT 1 FROM public.m55_dtr_full_refund_charge_observations_v1 WHERE user_id = p_clerk_user_id)
     OR EXISTS (SELECT 1 FROM public.m55_dtr_full_refund_rights_reconciliations_v1 WHERE user_id = p_clerk_user_id)
  THEN
    SELECT deletion_subject_id INTO v_subject
    FROM public.clerk_webhook_events
    WHERE svix_id = p_svix_id;
    IF v_subject IS NULL THEN
      RAISE EXCEPTION 'dtr refund evidence deletion subject missing';
    END IF;
    UPDATE public.m55_dtr_full_refund_charge_observations_v1
    SET user_id = v_subject WHERE user_id = p_clerk_user_id;
    UPDATE public.m55_dtr_full_refund_rights_reconciliations_v1
    SET user_id = v_subject WHERE user_id = p_clerk_user_id;
  END IF;
  RETURN v_base_result;
END;
$$;
-- statement 64 sha256 1bb41b647d8cab4b171ba691ce7ebc2061586cbc3218888d466f4942270d321f
-- ── Privileges ───────────────────────────────────────────────────────────────
-- Platform default privileges grant EXECUTE to API roles, so revoke from each role explicitly.

DO $$
DECLARE
  v_role text;
  v_fn regprocedure;
BEGIN
  FOR v_role IN
    SELECT 'PUBLIC' UNION ALL
    SELECT rolname::text FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
  LOOP
    FOR v_fn IN
      SELECT p.oid::regprocedure
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND (p.proname LIKE 'm55\_dtr\_%'
          OR p.proname IN (
            'm55_consult_reply_commit', 'm55_reply_generate_commit',
            'm55_reply_ticket_fulfill_checkout_event',
            'm55_account_deletion_process_v1', 'm55_account_deletion_process_dtr_prev_v1'))
    LOOP
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %s', v_fn,
        CASE WHEN v_role = 'PUBLIC' THEN 'PUBLIC' ELSE quote_ident(v_role) END);
    END LOOP;
    EXECUTE format('REVOKE ALL ON TABLE public.m55_dtr_wallet_runtime_v1 FROM %s',
      CASE WHEN v_role = 'PUBLIC' THEN 'PUBLIC' ELSE quote_ident(v_role) END);
  END LOOP;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION
      public.m55_dtr_activate_wallet_write_fence_v1(interval),
      public.m55_dtr_deactivate_wallet_write_fence_v1(),
      public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(text, text),
      public.m55_dtr_wallet_spendable_count_v1(uuid),
      public.m55_dtr_wallet_live_counts_v1(uuid),
      public.m55_dtr_saved_report_wallet_grant_v1(text, text, text, text, text),
      public.m55_dtr_saved_report_fulfill_v1(text, text, text, text, text),
      public.m55_dtr_relink_wallet_report_v1(text, uuid),
      public.m55_dtr_record_full_refund_charge_observation_v1(text, text, text, text, bigint, bigint, text),
      public.m55_dtr_full_refund_rights_reconcile_v1(text, text, text, text),
      public.m55_consult_reply_commit(text, uuid, uuid, text, text, text, timestamptz),
      public.m55_reply_generate_commit(text, uuid, jsonb, text, text),
      public.m55_reply_ticket_fulfill_checkout_event(text, text, text, text, uuid, text, text, integer),
      public.m55_account_deletion_process_v1(text, text, text, text)
    TO service_role;
  END IF;
END $$;
-- statement 65 sha256 434ee74fb8db95045b8622dd9664155df4c3777beeee3e08a3ad63fa23418203
COMMENT ON FUNCTION public.m55_dtr_full_refund_rights_reconcile_v1 IS
  'Atomically reconciles unused rights derived from a fully refunded purchase. Requires durable full-refund evidence. Irreducible historical ambiguity is persisted as unresolved and is not success.';
-- statement 66 sha256 f76bab06a710e371d8f42a9307e0cc442a631023edec26310a5370ec5f43d713
NOTIFY pgrst, 'reload schema';

INSERT INTO supabase_migrations.schema_migrations (version, statements, name)
VALUES (
  '20261227170000',
  ARRAY[
    '-- M55 DTR full-refund rights reconciliation v1
-- Production apply: Human-operated packet m55.pr298.dtr.packet.v1 only (scripts/sql/production/pr298/).
-- Requires: binding_gate=RESOLVED, target_ref=hsdxixvoijuujhpyxgdo, apply_go=DTR_FULL_REFUND_RIGHTS_V1, SHA-256 pin in apply SQL.
-- Preview/disposable/CLI bypass without matching gates is forbidden.
-- Decisions 1 and 2 (2026-12-27): included-first future allocation; durable unresolved remainder.

-- ── Schema: attribution, observations, reconciliation ─────────────────────────

ALTER TABLE public.reply_ticket_wallets
  ADD COLUMN IF NOT EXISTS report_instance_id uuid'::text,
    'ALTER TABLE public.reply_wallet_ledgers
  ADD COLUMN IF NOT EXISTS report_instance_id uuid,
  ADD COLUMN IF NOT EXISTS stripe_event_id text,
  ADD COLUMN IF NOT EXISTS stripe_checkout_session_id text,
  ADD COLUMN IF NOT EXISTS stripe_payment_intent_id text,
  ADD COLUMN IF NOT EXISTS product_key text,
  ADD COLUMN IF NOT EXISTS grant_ledger_id uuid'::text,
    'DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = ''reply_wallet_ledgers_grant_ledger_id_fkey''
  ) THEN
    ALTER TABLE public.reply_wallet_ledgers
      ADD CONSTRAINT reply_wallet_ledgers_grant_ledger_id_fkey
      FOREIGN KEY (grant_ledger_id)
      REFERENCES public.reply_wallet_ledgers (id)
      ON DELETE SET NULL;
  END IF;
END $$'::text,
    'CREATE INDEX IF NOT EXISTS idx_reply_wallet_ledgers_grant_ledger_id
  ON public.reply_wallet_ledgers (grant_ledger_id)
  WHERE grant_ledger_id IS NOT NULL'::text,
    'CREATE INDEX IF NOT EXISTS idx_reply_wallet_ledgers_checkout_session
  ON public.reply_wallet_ledgers (stripe_checkout_session_id)
  WHERE stripe_checkout_session_id IS NOT NULL'::text,
    'CREATE UNIQUE INDEX IF NOT EXISTS reply_wallet_ledgers_grant_purchase_uidx
  ON public.reply_wallet_ledgers (wallet_id, stripe_checkout_session_id, event_type, COALESCE(product_key, ''''))
  WHERE event_type IN (''included_grant'', ''purchase_grant'')
    AND stripe_checkout_session_id IS NOT NULL'::text,
    'CREATE TABLE IF NOT EXISTS public.m55_dtr_full_refund_charge_observations_v1 (
  payment_intent_id text PRIMARY KEY
    CHECK (length(btrim(payment_intent_id)) > 0),
  checkout_session_id text NOT NULL UNIQUE
    CHECK (length(btrim(checkout_session_id)) > 0),
  user_id text
    CHECK (user_id IS NULL OR length(btrim(user_id)) > 0),
  product_id text
    CHECK (product_id IS NULL OR length(btrim(product_id)) > 0),
  amount_jpy bigint NOT NULL
    CHECK (amount_jpy > 0),
  amount_refunded_jpy bigint NOT NULL
    CHECK (amount_refunded_jpy >= amount_jpy),
  stripe_event_id text NOT NULL
    CHECK (length(btrim(stripe_event_id)) > 0),
  recorded_at timestamptz NOT NULL DEFAULT now()
)'::text,
    'CREATE TABLE IF NOT EXISTS public.m55_dtr_full_refund_rights_reconciliations_v1 (
  reconciliation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_intent_id text NOT NULL
    CHECK (length(btrim(payment_intent_id)) > 0),
  checkout_session_id text NOT NULL
    CHECK (length(btrim(checkout_session_id)) > 0),
  user_id text NOT NULL
    CHECK (length(btrim(user_id)) > 0),
  product_id text NOT NULL
    CHECK (length(btrim(product_id)) > 0),
  status text NOT NULL
    CHECK (status IN (''succeeded'', ''unresolved'')),
  unresolved_reason text,
  entitlement_disposition text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (payment_intent_id)
)'::text,
    'CREATE TABLE IF NOT EXISTS public.m55_dtr_full_refund_grant_revocations_v1 (
  revocation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reconciliation_id uuid NOT NULL
    REFERENCES public.m55_dtr_full_refund_rights_reconciliations_v1 (reconciliation_id)
    ON DELETE CASCADE,
  wallet_id uuid NOT NULL
    REFERENCES public.reply_ticket_wallets (id)
    ON DELETE CASCADE,
  grant_ledger_id uuid
    REFERENCES public.reply_wallet_ledgers (id)
    ON DELETE SET NULL,
  revoked_qty integer NOT NULL
    CHECK (revoked_qty > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reconciliation_id, grant_ledger_id)
)'::text,
    'CREATE INDEX IF NOT EXISTS idx_m55_dtr_refund_recon_user
  ON public.m55_dtr_full_refund_rights_reconciliations_v1 (user_id, checkout_session_id)'::text,
    'ALTER TABLE public.m55_dtr_full_refund_charge_observations_v1 ENABLE ROW LEVEL SECURITY'::text,
    'ALTER TABLE public.m55_dtr_full_refund_rights_reconciliations_v1 ENABLE ROW LEVEL SECURITY'::text,
    'ALTER TABLE public.m55_dtr_full_refund_grant_revocations_v1 ENABLE ROW LEVEL SECURITY'::text,
    'REVOKE ALL ON TABLE public.m55_dtr_full_refund_charge_observations_v1 FROM PUBLIC'::text,
    'REVOKE ALL ON TABLE public.m55_dtr_full_refund_rights_reconciliations_v1 FROM PUBLIC'::text,
    'REVOKE ALL ON TABLE public.m55_dtr_full_refund_grant_revocations_v1 FROM PUBLIC'::text,
    'DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = ''anon'') THEN
    REVOKE ALL ON TABLE public.m55_dtr_full_refund_charge_observations_v1 FROM anon;
    REVOKE ALL ON TABLE public.m55_dtr_full_refund_rights_reconciliations_v1 FROM anon;
    REVOKE ALL ON TABLE public.m55_dtr_full_refund_grant_revocations_v1 FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = ''authenticated'') THEN
    REVOKE ALL ON TABLE public.m55_dtr_full_refund_charge_observations_v1 FROM authenticated;
    REVOKE ALL ON TABLE public.m55_dtr_full_refund_rights_reconciliations_v1 FROM authenticated;
    REVOKE ALL ON TABLE public.m55_dtr_full_refund_grant_revocations_v1 FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = ''service_role'') THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE public.m55_dtr_full_refund_charge_observations_v1 TO service_role;
    GRANT SELECT, INSERT, UPDATE ON TABLE public.m55_dtr_full_refund_rights_reconciliations_v1 TO service_role;
    GRANT SELECT, INSERT ON TABLE public.m55_dtr_full_refund_grant_revocations_v1 TO service_role;
  END IF;
END $$'::text,
    '-- ── Release compatibility: global write fence, OFF until explicitly activated ──

CREATE TABLE IF NOT EXISTS public.m55_dtr_wallet_runtime_v1 (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
)'::text,
    'INSERT INTO public.m55_dtr_wallet_runtime_v1 (key, value)
VALUES (''write_fence_enforced'', ''false''), (''rights_installed_at'', now()::text)
ON CONFLICT (key) DO NOTHING'::text,
    'ALTER TABLE public.m55_dtr_wallet_runtime_v1 ENABLE ROW LEVEL SECURITY'::text,
    'CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_write_fence_enforced_v1()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    (SELECT value = ''true'' FROM public.m55_dtr_wallet_runtime_v1 WHERE key = ''write_fence_enforced''),
    false
  );
$$'::text,
    '-- Affects every wallet. Refuses to activate while legacy direct writers are still observed.
CREATE OR REPLACE FUNCTION public.m55_dtr_activate_wallet_write_fence_v1(
  p_quiet_period interval DEFAULT interval ''1 hour''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_quiet_period IS NULL OR p_quiet_period < interval ''5 minutes'' THEN
    RAISE EXCEPTION ''M55_DTR_FENCE_QUIET_PERIOD_TOO_SHORT'';
  END IF;
  -- Drains in-flight direct writers before the flag flips.
  LOCK TABLE public.reply_ticket_wallets, public.reply_wallet_ledgers IN SHARE ROW EXCLUSIVE MODE;
  IF EXISTS (
    SELECT 1
    FROM public.reply_wallet_ledgers l
    WHERE l.created_at > clock_timestamp() - p_quiet_period
      AND (
        (l.event_type IN (''included_grant'', ''purchase_grant'')
          AND l.stripe_checkout_session_id IS NULL
          AND l.source_of_grant IS DISTINCT FROM ''ADMIN_ADJUST'')
        OR (l.event_type = ''reply_consume'' AND l.grant_ledger_id IS NULL)
      )
  ) THEN
    RAISE EXCEPTION ''M55_DTR_LEGACY_WRITERS_NOT_DRAINED'';
  END IF;
  UPDATE public.m55_dtr_wallet_runtime_v1
  SET value = ''true'', updated_at = now()
  WHERE key = ''write_fence_enforced'';
END;
$$'::text,
    '-- Recovery path when a source deployment is rolled back after activation.
CREATE OR REPLACE FUNCTION public.m55_dtr_deactivate_wallet_write_fence_v1()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE public.m55_dtr_wallet_runtime_v1
  SET value = ''false'', updated_at = now()
  WHERE key = ''write_fence_enforced'';
$$'::text,
    'CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_write_fence_trg()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_setting(''m55.dtr_wallet_rpc'', true) IS DISTINCT FROM ''1''
     AND public.m55_dtr_wallet_write_fence_enforced_v1() THEN
    RAISE EXCEPTION ''M55_DTR_WALLET_WRITE_FENCE'';
  END IF;
  RETURN NEW;
END;
$$'::text,
    'DROP TRIGGER IF EXISTS m55_dtr_wallet_write_fence ON public.reply_ticket_wallets'::text,
    'CREATE TRIGGER m55_dtr_wallet_write_fence
  BEFORE INSERT OR UPDATE ON public.reply_ticket_wallets
  FOR EACH ROW
  EXECUTE FUNCTION public.m55_dtr_wallet_write_fence_trg()'::text,
    'CREATE OR REPLACE FUNCTION public.m55_dtr_ledger_write_fence_trg()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.m55_dtr_wallet_write_fence_enforced_v1() THEN
    RETURN NEW;
  END IF;
  IF current_setting(''m55.dtr_wallet_rpc'', true) IS DISTINCT FROM ''1'' THEN
    RAISE EXCEPTION ''M55_DTR_LEDGER_WRITE_FENCE'';
  END IF;
  IF NEW.event_type IN (''included_grant'', ''purchase_grant'')
     AND NEW.source_of_grant IS DISTINCT FROM ''ADMIN_ADJUST''
     AND (length(btrim(COALESCE(NEW.stripe_checkout_session_id, ''''))) = 0
       OR length(btrim(COALESCE(NEW.product_key, ''''))) = 0) THEN
    RAISE EXCEPTION ''M55_DTR_GRANT_PROVENANCE_REQUIRED'';
  END IF;
  IF NEW.event_type = ''reply_consume'' AND NEW.grant_ledger_id IS NULL THEN
    RAISE EXCEPTION ''M55_DTR_CONSUME_GRANT_ATTRIBUTION_REQUIRED'';
  END IF;
  RETURN NEW;
END;
$$'::text,
    'DROP TRIGGER IF EXISTS m55_dtr_ledger_write_fence ON public.reply_wallet_ledgers'::text,
    'CREATE TRIGGER m55_dtr_ledger_write_fence
  BEFORE INSERT ON public.reply_wallet_ledgers
  FOR EACH ROW
  EXECUTE FUNCTION public.m55_dtr_ledger_write_fence_trg()'::text,
    'CREATE OR REPLACE FUNCTION public.m55_dtr_begin_wallet_rpc_v1()
RETURNS void
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM set_config(''m55.dtr_wallet_rpc'', ''1'', true);
END;
$$'::text,
    'CREATE OR REPLACE FUNCTION public.m55_dtr_lock_user_wallets_v1(p_user_id text)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(''m55_dtr_wallet:'' || p_user_id, 0));
END;
$$'::text,
    '-- ── Purchase refund evidence ─────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.m55_dtr_is_saved_report_product_v1(p_product_id text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(p_product_id IN (''dtr_core_full_v1'', ''dtr_core_light_v1'', ''DTR_CORE_STATIC_V1''), false);
$$'::text,
    '-- Latest authority per provider_refund_id (same ordering as R6 commission ledger).
CREATE OR REPLACE FUNCTION public.m55_dtr_r6_effective_refund_total_jpy_v1(p_payment_intent_id text)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH latest_refunds AS (
    SELECT DISTINCT ON (r.provider_refund_id)
      r.provider_refund_id,
      r.refund_status,
      r.amount_jpy
    FROM public.m55_r6_refund_economic_evidence r
    WHERE r.payment_intent_id = p_payment_intent_id
    ORDER BY
      r.provider_refund_id,
      r.stripe_event_created_at_ms DESC,
      r.stripe_event_id DESC
  )
  SELECT COALESCE(sum(amount_jpy) FILTER (WHERE refund_status = ''succeeded''), 0)::bigint
  FROM latest_refunds;
$$'::text,
    'CREATE OR REPLACE FUNCTION public.m55_dtr_r6_full_refund_evidence_v1(p_payment_intent_id text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_paid bigint;
  v_refunded bigint;
BEGIN
  SELECT max(pme.gross_customer_paid_jpy) INTO v_paid
  FROM public.m55_r6_purchase_money_evidence pme
  JOIN public.m55_r6_refund_economic_evidence ree
    ON ree.purchase_money_evidence_id = pme.purchase_money_evidence_id
  WHERE ree.payment_intent_id = p_payment_intent_id;
  v_refunded := public.m55_dtr_r6_effective_refund_total_jpy_v1(p_payment_intent_id);
  RETURN COALESCE(v_paid > 0 AND v_refunded >= v_paid, false);
EXCEPTION
  WHEN undefined_table OR undefined_function THEN
    RETURN false;
END;
$$'::text,
    '-- True when the exact purchase has durable full-refund evidence.
CREATE OR REPLACE FUNCTION public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(
  p_checkout_session_id text,
  p_payment_intent_id text
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_session text := NULLIF(btrim(COALESCE(p_checkout_session_id, '''')), '''');
  v_pi text := NULLIF(btrim(COALESCE(p_payment_intent_id, '''')), '''');
BEGIN
  IF v_pi IS NULL AND v_session IS NOT NULL THEN
    SELECT NULLIF(btrim(COALESCE(payment_intent_id, '''')), '''') INTO v_pi
    FROM public.one_time_fulfillments
    WHERE checkout_session_id = v_session;
  END IF;
  RETURN EXISTS (
      SELECT 1 FROM public.m55_dtr_full_refund_charge_observations_v1 o
      WHERE o.payment_intent_id = v_pi OR o.checkout_session_id = v_session
    )
    OR EXISTS (
      SELECT 1 FROM public.m55_dtr_full_refund_rights_reconciliations_v1 r
      WHERE r.payment_intent_id = v_pi OR r.checkout_session_id = v_session
    )
    OR (v_pi IS NOT NULL AND public.m55_dtr_r6_full_refund_evidence_v1(v_pi));
END;
$$'::text,
    '-- A refunded purchase cannot become or replace an active entitlement, from any runtime version.
CREATE OR REPLACE FUNCTION public.m55_dtr_entitlement_refund_guard_trg()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM ''active''
     OR NEW.stripe_session_id IS NULL
     OR NOT public.m55_dtr_is_saved_report_product_v1(NEW.product_id)
     OR NOT public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(NEW.stripe_session_id, NULL) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = ''UPDATE''
     AND OLD.status = ''active''
     AND OLD.stripe_session_id IS DISTINCT FROM NEW.stripe_session_id
     AND NOT public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(OLD.stripe_session_id, NULL) THEN
    RETURN OLD;
  END IF;
  NEW.status := ''revoked'';
  RETURN NEW;
END;
$$'::text,
    'DROP TRIGGER IF EXISTS m55_dtr_entitlement_refund_guard ON public.entitlements'::text,
    'CREATE TRIGGER m55_dtr_entitlement_refund_guard
  BEFORE INSERT OR UPDATE ON public.entitlements
  FOR EACH ROW
  EXECUTE FUNCTION public.m55_dtr_entitlement_refund_guard_trg()'::text,
    '-- ── Shared grant validity, attribution and remainder contract ────────────────
-- state: valid | refunded | ambiguous.
-- A grant without recorded provenance is resolved only against the purchases that could have
-- produced it. grant_id is NULL for wallet units that have no ledger grant row.

CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_grants_v1(p_wallet_id uuid)
RETURNS TABLE (
  grant_id uuid,
  event_type text,
  product_key text,
  checkout_session_id text,
  payment_intent_id text,
  created_at timestamptz,
  net_qty integer,
  remaining integer,
  state text,
  candidate_sessions text[]
)
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  WITH w AS (
    SELECT * FROM public.reply_ticket_wallets WHERE id = p_wallet_id
  ),
  ledgered AS (
    SELECT g.id, g.event_type, g.product_key,
      NULLIF(btrim(COALESCE(g.stripe_checkout_session_id, '''')), '''') AS session_id,
      NULLIF(btrim(COALESCE(g.stripe_payment_intent_id, '''')), '''') AS pi,
      g.created_at,
      g.source_of_grant IS NOT DISTINCT FROM ''ADMIN_ADJUST'' AS undated,
      g.delta - COALESCE((
        SELECT sum(r.revoked_qty) FROM public.m55_dtr_full_refund_grant_revocations_v1 r
        WHERE r.grant_ledger_id = g.id), 0)::integer AS net_qty,
      COALESCE((
        SELECT sum(-c.delta) FROM public.reply_wallet_ledgers c
        WHERE c.grant_ledger_id = g.id AND c.event_type = ''reply_consume''), 0)::integer AS consumed
    FROM public.reply_wallet_ledgers g
    WHERE g.wallet_id = p_wallet_id
      AND g.event_type IN (''included_grant'', ''purchase_grant'')
      AND g.delta > 0
  ),
  all_grants AS (
    SELECT id, event_type, product_key, session_id, pi, created_at, undated, net_qty,
      GREATEST(0, net_qty - consumed) AS remaining
    FROM ledgered
    UNION ALL
    SELECT NULL, k.event_type, NULL, NULL, NULL, w.created_at, true, k.surplus, k.surplus
    FROM w
    CROSS JOIN LATERAL (VALUES
      (''included_grant'', w.initial_included_count
        - COALESCE((SELECT sum(l.net_qty) FROM ledgered l WHERE l.event_type = ''included_grant''), 0)::integer),
      (''purchase_grant'', w.purchased_count
        - COALESCE((SELECT sum(l.net_qty) FROM ledgered l WHERE l.event_type = ''purchase_grant''), 0)::integer)
    ) AS k(event_type, surplus)
    WHERE k.surplus > 0
  )
  SELECT a.id, a.event_type, a.product_key, a.session_id, a.pi, a.created_at, a.net_qty, a.remaining,
    CASE
      WHEN a.session_id IS NOT NULL OR a.pi IS NOT NULL THEN
        CASE
          WHEN public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(a.session_id, a.pi) THEN ''refunded''
          WHEN a.session_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.entitlements e
            WHERE e.user_id = (SELECT user_id FROM w LIMIT 1)
              AND e.stripe_session_id = a.session_id
              AND e.status = ''revoked''
              AND public.m55_dtr_is_saved_report_product_v1(e.product_id)
          ) THEN ''refunded''
          ELSE ''valid''
        END
      WHEN COALESCE(c.refunded, 0) = 0 THEN ''valid''
      WHEN c.refunded = c.total THEN ''refunded''
      ELSE ''ambiguous''
    END,
    CASE WHEN a.session_id IS NOT NULL THEN ARRAY[a.session_id] ELSE c.sessions END
  FROM all_grants a
  LEFT JOIN LATERAL (
    SELECT count(*) AS total,
      count(*) FILTER (
        WHERE public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(f.checkout_session_id, f.payment_intent_id)
      ) AS refunded,
      array_agg(f.checkout_session_id) AS sessions
    FROM w
    JOIN public.one_time_fulfillments f ON f.user_id = w.user_id
    WHERE a.session_id IS NULL AND a.pi IS NULL
      AND public.m55_dtr_is_saved_report_product_v1(f.product_id)
      AND (a.event_type = ''included_grant'' OR f.product_id = ''dtr_core_full_v1'')
      -- A purchase cannot have produced a grant that already existed. Allows app/DB clock skew.
      AND f.checkout_session_id IS DISTINCT FROM NULLIF(current_setting(''m55.dtr_new_purchase_session'', true), '''')
      AND (a.undated OR f.fulfilled_at <= a.created_at + interval ''2 minutes'')
      AND NOT EXISTS (
        SELECT 1 FROM public.reply_wallet_ledgers p
        WHERE p.user_id = w.user_id
          AND p.event_type = a.event_type
          AND p.stripe_checkout_session_id = f.checkout_session_id
      )
  ) c ON true;
$$'::text,
    '-- Largest number of historical unattributed consumptions the given grants could have supplied.
-- A consumption can only come from a grant that existed at that time.
CREATE OR REPLACE FUNCTION public.m55_dtr_absorbable_v1(
  p_created timestamptz[],
  p_remaining integer[],
  p_consumed_at timestamptz[]
)
RETURNS integer
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_at timestamptz;
  v_capacity integer;
  v_matched integer := 0;
BEGIN
  FOR v_at IN SELECT x FROM unnest(p_consumed_at) AS x ORDER BY x LOOP
    SELECT COALESCE(sum(r), 0) INTO v_capacity
    FROM unnest(p_created, p_remaining) AS g(c, r)
    WHERE c <= v_at;
    IF v_capacity > v_matched THEN
      v_matched := v_matched + 1;
    END IF;
  END LOOP;
  RETURN v_matched;
END;
$$'::text,
    'CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_unattributed_consumes_v1(p_wallet_id uuid)
RETURNS timestamptz[]
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(array_agg(t.at), ARRAY[]::timestamptz[])
  FROM (
    SELECT c.created_at AS at
    FROM public.reply_wallet_ledgers c
    WHERE c.wallet_id = p_wallet_id
      AND c.event_type = ''reply_consume''
      AND c.grant_ledger_id IS NULL
    UNION ALL
    -- Counted consumption without a ledger row predates this contract; its exact time is unknown.
    SELECT (SELECT value::timestamptz FROM public.m55_dtr_wallet_runtime_v1 WHERE key = ''rights_installed_at'')
    FROM public.reply_ticket_wallets w
    CROSS JOIN LATERAL generate_series(1, w.consumed_count - (
      SELECT count(*)::integer FROM public.reply_wallet_ledgers c
      WHERE c.wallet_id = w.id AND c.event_type = ''reply_consume'')) AS n
    WHERE w.id = p_wallet_id
  ) t;
$$'::text,
    '-- spendable: units valid under every possible historical attribution.
-- ambiguous: units whose validity depends on unknown history; restricted, never confiscated.
CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_rights_v1(p_wallet_id uuid)
RETURNS TABLE (spendable integer, ambiguous integer, next_grant_id uuid)
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_used timestamptz[] := public.m55_dtr_wallet_unattributed_consumes_v1(p_wallet_id);
  v_ids uuid[];
  v_created timestamptz[];
  v_rem integer[];
  v_other_created timestamptz[];
  v_other_rem integer[];
  v_unknown integer;
  v_absorb integer;
  v_forced integer;
  v_try integer[];
  v_available integer;
BEGIN
  SELECT
    array_agg(g.grant_id ORDER BY g.event_type, g.created_at, g.grant_id) FILTER (WHERE g.state = ''valid''),
    array_agg(g.created_at ORDER BY g.event_type, g.created_at, g.grant_id) FILTER (WHERE g.state = ''valid''),
    array_agg(g.remaining ORDER BY g.event_type, g.created_at, g.grant_id) FILTER (WHERE g.state = ''valid''),
    array_agg(g.created_at) FILTER (WHERE g.state <> ''valid''),
    array_agg(g.remaining) FILTER (WHERE g.state <> ''valid''),
    COALESCE(sum(g.remaining) FILTER (WHERE g.state = ''ambiguous''), 0)::integer
  INTO v_ids, v_created, v_rem, v_other_created, v_other_rem, v_unknown
  FROM public.m55_dtr_wallet_grants_v1(p_wallet_id) g
  WHERE g.remaining > 0;

  v_absorb := public.m55_dtr_absorbable_v1(v_created, v_rem, v_used);
  v_forced := public.m55_dtr_absorbable_v1(v_created || v_other_created, v_rem || v_other_rem, v_used)
    - public.m55_dtr_absorbable_v1(v_other_created, v_other_rem, v_used);

  SELECT available_count INTO v_available FROM public.reply_ticket_wallets WHERE id = p_wallet_id;
  spendable := GREATEST(0, LEAST(
    COALESCE((SELECT sum(x) FROM unnest(v_rem) x), 0)::integer - v_absorb,
    COALESCE(v_available, 0)));
  ambiguous := GREATEST(0, v_absorb - v_forced) + v_unknown;
  next_grant_id := NULL;

  IF spendable > 0 THEN
    -- Included first, then chronological (array order). Prefer a grant that certainly has a unit left.
    FOR i IN 1 .. cardinality(v_rem) LOOP
      IF v_rem[i] > public.m55_dtr_absorbable_v1(v_created[i:i], v_rem[i:i], v_used) THEN
        next_grant_id := v_ids[i];
        RETURN NEXT;
        RETURN;
      END IF;
    END LOOP;
    FOR i IN 1 .. cardinality(v_rem) LOOP
      v_try := v_rem;
      v_try[i] := v_try[i] - 1;
      IF public.m55_dtr_absorbable_v1(v_created, v_try, v_used) = v_absorb THEN
        next_grant_id := v_ids[i];
        EXIT;
      END IF;
    END LOOP;
  END IF;
  RETURN NEXT;
END;
$$'::text,
    'CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_spendable_count_v1(p_wallet_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE((SELECT r.spendable FROM public.m55_dtr_wallet_rights_v1(p_wallet_id) r), 0);
$$'::text,
    '-- Units contracted by purchases that are not refunded. Lifetime counters keep refunded history.
CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_live_counts_v1(p_wallet_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    ''included'', COALESCE(sum(g.net_qty) FILTER (WHERE g.event_type = ''included_grant''), 0),
    ''purchased'', COALESCE(sum(g.net_qty) FILTER (WHERE g.event_type = ''purchase_grant''), 0)
  )
  FROM public.m55_dtr_wallet_grants_v1(p_wallet_id) g
  WHERE g.state <> ''refunded'';
$$'::text,
    '-- Active LIGHT/FULL saved-report entitlements determine the shared family cap.
CREATE OR REPLACE FUNCTION public.m55_dtr_family_benefit_cap_v1(p_user_id text)
RETURNS integer
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM public.entitlements e
      WHERE e.user_id = p_user_id AND e.status = ''active'' AND e.product_id = ''dtr_core_full_v1''
        AND NOT public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(e.stripe_session_id, NULL::text)
    ) THEN 5
    WHEN EXISTS (
      SELECT 1 FROM public.entitlements e
      WHERE e.user_id = p_user_id AND e.status = ''active''
        AND e.product_id IN (''dtr_core_light_v1'', ''DTR_CORE_STATIC_V1'')
        AND NOT public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(e.stripe_session_id, NULL::text)
    ) THEN 1
    ELSE 0
  END;
$$'::text,
    'CREATE OR REPLACE FUNCTION public.m55_dtr_family_total_live_units_v1(p_user_id text)
RETURNS integer
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(sum(
    COALESCE((public.m55_dtr_wallet_live_counts_v1(w.id) ->> ''included'')::integer, 0)
    + COALESCE((public.m55_dtr_wallet_live_counts_v1(w.id) ->> ''purchased'')::integer, 0)
  ), 0)::integer
  FROM public.reply_ticket_wallets w
  WHERE w.user_id = p_user_id;
$$'::text,
    '-- Gives wallet units that lack a ledger grant a row to attribute to. Records no purchase and
-- changes no balance.
CREATE OR REPLACE FUNCTION public.m55_dtr_materialize_unledgered_grants_v1(p_wallet_id uuid)
RETURNS void
LANGUAGE sql
SET search_path = public, pg_temp
AS $$
  INSERT INTO public.reply_wallet_ledgers (
    user_id, wallet_id, delta, balance_after, event_type, source_of_grant, created_at
  )
  SELECT w.user_id, w.id, g.net_qty, w.available_count, g.event_type, ''ADMIN_ADJUST'', g.created_at
  FROM public.m55_dtr_wallet_grants_v1(p_wallet_id) g
  JOIN public.reply_ticket_wallets w ON w.id = p_wallet_id
  WHERE g.grant_id IS NULL;
$$'::text,
    'CREATE OR REPLACE FUNCTION public.m55_dtr_allocate_consume_grant_v1(p_wallet_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.m55_dtr_materialize_unledgered_grants_v1(p_wallet_id);
  RETURN (SELECT r.next_grant_id FROM public.m55_dtr_wallet_rights_v1(p_wallet_id) r);
END;
$$'::text,
    '-- ── Contracted benefit issuance ──────────────────────────────────────────────
-- Caller holds the user lock and has verified the purchase is not refunded.
-- Units are shared only between purchases that are both currently valid (total 1+4).

CREATE OR REPLACE FUNCTION public.m55_dtr_issue_contracted_grant_v1(
  p_user_id text,
  p_product_id text,
  p_checkout_session_id text,
  p_payment_intent_id text,
  p_grant_kind text
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_wallet public.reply_ticket_wallets%ROWTYPE;
  v_event text := CASE WHEN p_grant_kind = ''included'' THEN ''included_grant'' ELSE ''purchase_grant'' END;
  v_live integer;
  v_delta integer;
  v_ledger_id uuid;
BEGIN
  SELECT l.id INTO v_ledger_id
  FROM public.reply_wallet_ledgers l
  WHERE l.user_id = p_user_id
    AND l.stripe_checkout_session_id = p_checkout_session_id
    AND l.event_type = v_event
  LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object(''ok'', true, ''applied'', false, ''reason'', ''already_granted'', ''ledger_id'', v_ledger_id);
  END IF;

  SELECT * INTO v_wallet
  FROM public.reply_ticket_wallets
  WHERE user_id = p_user_id
  ORDER BY created_at, id
  LIMIT 1
  FOR UPDATE;
  IF NOT FOUND THEN
    IF p_grant_kind <> ''included'' THEN
      RETURN jsonb_build_object(''ok'', false, ''reason'', ''wallet_not_found'');
    END IF;
    INSERT INTO public.reply_ticket_wallets (
      user_id, initial_included_count, purchased_count, consumed_count, available_count, status
    )
    VALUES (p_user_id, 0, 0, 0, 0, ''active'')
    RETURNING * INTO v_wallet;
  END IF;

  IF p_grant_kind = ''included'' AND EXISTS (
    SELECT 1
    FROM public.reply_wallet_ledgers l
    JOIN public.m55_dtr_wallet_grants_v1(l.wallet_id) g ON g.grant_id = l.id
    JOIN public.entitlements e
      ON e.user_id = p_user_id
      AND e.status = ''active''
      AND e.stripe_session_id = l.stripe_checkout_session_id
      AND public.m55_dtr_is_saved_report_product_v1(e.product_id)
    WHERE l.user_id = p_user_id
      AND l.event_type = ''included_grant''
      AND g.state = ''valid''
      AND l.stripe_checkout_session_id IS DISTINCT FROM p_checkout_session_id
  ) THEN
    RETURN jsonb_build_object(
      ''ok'', true, ''applied'', false, ''wallet_id'', v_wallet.id, ''reason'', ''family_included_already_satisfied''
    );
  END IF;

  SELECT public.m55_dtr_family_benefit_cap_v1(p_user_id) - public.m55_dtr_family_total_live_units_v1(p_user_id)
  INTO v_delta;
  v_delta := GREATEST(0, LEAST(v_delta, CASE WHEN p_grant_kind = ''included'' THEN 1 ELSE 4 END));
  IF v_delta = 0 THEN
    RETURN jsonb_build_object(
      ''ok'', true, ''applied'', false, ''wallet_id'', v_wallet.id,
      ''reason'', CASE WHEN p_grant_kind = ''included'' THEN ''already_granted'' ELSE ''already_full_equivalent'' END
    );
  END IF;

  UPDATE public.reply_ticket_wallets
  SET initial_included_count = initial_included_count + CASE WHEN p_grant_kind = ''included'' THEN v_delta ELSE 0 END,
      purchased_count = purchased_count + CASE WHEN p_grant_kind = ''included'' THEN 0 ELSE v_delta END,
      available_count = available_count + v_delta,
      updated_at = now()
  WHERE id = v_wallet.id
  RETURNING * INTO v_wallet;

  INSERT INTO public.reply_wallet_ledgers (
    user_id, wallet_id, delta, balance_after, event_type, source_of_grant,
    stripe_checkout_session_id, stripe_payment_intent_id, product_key
  )
  VALUES (
    p_user_id, v_wallet.id, v_delta, v_wallet.available_count, v_event,
    CASE WHEN p_grant_kind = ''included'' THEN ''INCLUDED'' ELSE ''PURCHASE'' END,
    p_checkout_session_id, p_payment_intent_id, p_product_id
  )
  RETURNING id INTO v_ledger_id;

  RETURN jsonb_build_object(
    ''ok'', true, ''applied'', true, ''wallet_id'', v_wallet.id, ''ledger_id'', v_ledger_id,
    ''available_after'', v_wallet.available_count, ''purchased_delta'', v_delta
  );
END;
$$'::text,
    'CREATE OR REPLACE FUNCTION public.m55_dtr_saved_report_wallet_grant_v1(
  p_user_id text,
  p_product_id text,
  p_checkout_session_id text,
  p_payment_intent_id text,
  p_grant_kind text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user text := NULLIF(btrim(COALESCE(p_user_id, '''')), '''');
  v_product text := NULLIF(btrim(COALESCE(p_product_id, '''')), '''');
  v_session text := NULLIF(btrim(COALESCE(p_checkout_session_id, '''')), '''');
  v_pi text := NULLIF(btrim(COALESCE(p_payment_intent_id, '''')), '''');
BEGIN
  IF v_user IS NULL OR v_session IS NULL OR NOT public.m55_dtr_is_saved_report_product_v1(v_product) THEN
    RETURN jsonb_build_object(''ok'', false, ''reason'', ''invalid_grant_identity'');
  END IF;
  IF p_grant_kind = ''included'' OR (p_grant_kind = ''full_topup'' AND v_product = ''dtr_core_full_v1'') THEN
    PERFORM public.m55_dtr_begin_wallet_rpc_v1();
    PERFORM public.m55_dtr_lock_user_wallets_v1(v_user);
    IF public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(v_session, v_pi) THEN
      RETURN jsonb_build_object(''ok'', false, ''reason'', ''purchase_refunded'');
    END IF;
    RETURN public.m55_dtr_issue_contracted_grant_v1(v_user, v_product, v_session, v_pi, p_grant_kind);
  END IF;
  RETURN jsonb_build_object(''ok'', false, ''reason'', ''invalid_grant_kind'');
END;
$$'::text,
    '-- ── Atomic purchase fulfillment: fulfillment, entitlement, right and grants ──

CREATE OR REPLACE FUNCTION public.m55_dtr_saved_report_fulfill_v1(
  p_user_id text,
  p_product_id text,
  p_checkout_session_id text,
  p_payment_intent_id text,
  p_event_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user text := NULLIF(btrim(COALESCE(p_user_id, '''')), '''');
  v_product text := NULLIF(btrim(COALESCE(p_product_id, '''')), '''');
  v_session text := NULLIF(btrim(COALESCE(p_checkout_session_id, '''')), '''');
  v_pi text := NULLIF(btrim(COALESCE(p_payment_intent_id, '''')), '''');
  v_new boolean;
  v_fulfillment public.one_time_fulfillments%ROWTYPE;
  v_ent record;
  v_included jsonb;
  v_topup jsonb;
BEGIN
  IF v_user IS NULL OR v_session IS NULL OR NULLIF(btrim(COALESCE(p_event_id, '''')), '''') IS NULL
     OR NOT public.m55_dtr_is_saved_report_product_v1(v_product) THEN
    RETURN jsonb_build_object(''ok'', false, ''reason'', ''invalid_fulfillment_identity'');
  END IF;

  PERFORM public.m55_dtr_begin_wallet_rpc_v1();
  PERFORM public.m55_dtr_lock_user_wallets_v1(v_user);

  IF public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(v_session, v_pi) THEN
    RETURN jsonb_build_object(''ok'', false, ''reason'', ''purchase_refunded'');
  END IF;

  INSERT INTO public.one_time_fulfillments (
    checkout_session_id, payment_intent_id, event_id, user_id, product_id, fulfilled_at
  )
  VALUES (v_session, v_pi, btrim(p_event_id), v_user, v_product, now())
  ON CONFLICT (checkout_session_id) DO NOTHING;
  v_new := FOUND;
  -- A purchase created by this call cannot have produced any grant that already exists.
  PERFORM set_config(''m55.dtr_new_purchase_session'', CASE WHEN v_new THEN v_session ELSE '''' END, true);

  SELECT * INTO v_fulfillment FROM public.one_time_fulfillments WHERE checkout_session_id = v_session;
  IF v_fulfillment.user_id IS DISTINCT FROM v_user OR v_fulfillment.product_id IS DISTINCT FROM v_product THEN
    RETURN jsonb_build_object(''ok'', false, ''reason'', ''fulfillment_identity_mismatch'');
  END IF;

  SELECT e.id, e.status, e.stripe_session_id INTO v_ent
  FROM public.entitlements e
  WHERE e.user_id = v_user AND e.product_id = v_product
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.entitlements (user_id, product_id, grant_type, source, status, stripe_session_id)
    VALUES (v_user, v_product, ''one_time'', ''stripe_checkout'', ''active'', v_session);
  ELSIF NOT v_new AND v_ent.status IS DISTINCT FROM ''active''
        AND (v_ent.stripe_session_id IS NULL OR v_ent.stripe_session_id = v_session) THEN
    -- Revoked before refund evidence was recorded by this contract. Reopening the old URL is not a purchase.
    RETURN jsonb_build_object(''ok'', false, ''reason'', ''purchase_revoked'');
  ELSIF v_new
        OR v_ent.status IS DISTINCT FROM ''active''
        OR v_ent.stripe_session_id IS NULL
        OR public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(v_ent.stripe_session_id, NULL) THEN
    UPDATE public.entitlements
    SET status = ''active'', stripe_session_id = v_session, grant_type = ''one_time'', source = ''stripe_checkout''
    WHERE id = v_ent.id;
  END IF;

  INSERT INTO public.entitlement_rights (user_id, right_key, right_value)
  VALUES (v_user, ''m55_p:core_origin'', ''1'')
  ON CONFLICT (user_id, right_key) DO UPDATE SET right_value = EXCLUDED.right_value;

  v_included := public.m55_dtr_issue_contracted_grant_v1(v_user, v_product, v_session, v_pi, ''included'');
  IF v_product = ''dtr_core_full_v1'' THEN
    v_topup := public.m55_dtr_issue_contracted_grant_v1(v_user, v_product, v_session, v_pi, ''full_topup'');
  END IF;

  PERFORM set_config(''m55.dtr_new_purchase_session'', '''', true);

  RETURN jsonb_build_object(
    ''ok'', true, ''fulfillment_newly_created'', v_new, ''included'', v_included, ''full_topup'', v_topup
  );
END;
$$'::text,
    '-- ── Report association ───────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.m55_dtr_product_currently_paid_v1(p_user_id text, p_product_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.entitlements WHERE user_id = p_user_id AND product_id = p_product_id) THEN
      EXISTS (
        SELECT 1 FROM public.entitlements e
        WHERE e.user_id = p_user_id AND e.product_id = p_product_id AND e.status = ''active''
          AND (e.stripe_session_id IS NULL
            OR NOT public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(e.stripe_session_id, NULL))
      )
    ELSE EXISTS (
      SELECT 1 FROM public.one_time_fulfillments f
      WHERE f.user_id = p_user_id AND f.product_id = p_product_id
        AND NOT public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(f.checkout_session_id, f.payment_intent_id)
    )
  END;
$$'::text,
    '-- Same precedence as the application reader: FULL, LIGHT, legacy static; visible and currently paid.
CREATE OR REPLACE FUNCTION public.m55_dtr_current_report_instance_v1(p_user_id text)
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT s.id
  FROM public.dtr_report_snapshots s
  WHERE s.user_id = p_user_id
    AND s.user_hidden_at IS NULL
    AND public.m55_dtr_is_saved_report_product_v1(s.product_id)
    AND public.m55_dtr_product_currently_paid_v1(p_user_id, s.product_id)
  ORDER BY array_position(
    ARRAY[''dtr_core_full_v1'', ''dtr_core_light_v1'', ''DTR_CORE_STATIC_V1''], s.product_id), s.created_at DESC, s.id
  LIMIT 1;
$$'::text,
    '-- Moves a wallet only when its present report is absent or no longer backed by a valid purchase,
-- or when the target is the report the application currently resolves for this user.
CREATE OR REPLACE FUNCTION public.m55_dtr_link_wallet_report_v1(p_user_id text, p_report_instance_id uuid)
RETURNS integer
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_wallet_id uuid;
BEGIN
  IF p_report_instance_id IS NULL OR EXISTS (
    SELECT 1 FROM public.reply_ticket_wallets w
    WHERE w.user_id = p_user_id AND w.report_instance_id = p_report_instance_id
  ) THEN
    RETURN 0;
  END IF;

  SELECT w.id INTO v_wallet_id
  FROM public.reply_ticket_wallets w
  LEFT JOIN public.dtr_report_snapshots s ON s.id = w.report_instance_id AND s.user_id = w.user_id
  WHERE w.user_id = p_user_id
    AND w.status = ''active''
    AND (
      w.report_instance_id IS NULL
      OR s.id IS NULL
      OR s.user_hidden_at IS NOT NULL
      OR NOT public.m55_dtr_product_currently_paid_v1(p_user_id, s.product_id)
      OR (
        p_report_instance_id = public.m55_dtr_current_report_instance_v1(p_user_id)
        AND (SELECT count(*) FROM public.reply_ticket_wallets o WHERE o.user_id = p_user_id) = 1
      )
    )
  ORDER BY public.m55_dtr_wallet_spendable_count_v1(w.id) DESC, w.created_at, w.id
  LIMIT 1;
  IF v_wallet_id IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE public.reply_ticket_wallets
  SET report_instance_id = p_report_instance_id, updated_at = now()
  WHERE id = v_wallet_id;
  RETURN 1;
END;
$$'::text,
    'CREATE OR REPLACE FUNCTION public.m55_dtr_relink_wallet_report_v1(
  p_user_id text,
  p_report_instance_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user text := NULLIF(btrim(COALESCE(p_user_id, '''')), '''');
  v_product text;
BEGIN
  IF v_user IS NULL OR p_report_instance_id IS NULL THEN
    RETURN jsonb_build_object(''ok'', false, ''reason'', ''invalid_relink_identity'');
  END IF;
  PERFORM public.m55_dtr_begin_wallet_rpc_v1();
  PERFORM public.m55_dtr_lock_user_wallets_v1(v_user);

  SELECT s.product_id INTO v_product
  FROM public.dtr_report_snapshots s
  WHERE s.id = p_report_instance_id AND s.user_id = v_user AND s.user_hidden_at IS NULL;
  IF NOT FOUND THEN
    RETURN jsonb_build_object(''ok'', false, ''reason'', ''report_not_owned'');
  END IF;
  IF NOT public.m55_dtr_product_currently_paid_v1(v_user, v_product) THEN
    RETURN jsonb_build_object(''ok'', false, ''reason'', ''report_not_paid'');
  END IF;
  RETURN jsonb_build_object(
    ''ok'', true, ''rows_updated'', public.m55_dtr_link_wallet_report_v1(v_user, p_report_instance_id)
  );
END;
$$'::text,
    '-- ── Durable full-refund evidence ─────────────────────────────────────────────
-- Accepts evidence before fulfillment. User and product stay NULL when not provable.

CREATE OR REPLACE FUNCTION public.m55_dtr_record_full_refund_charge_observation_v1(
  p_payment_intent_id text,
  p_checkout_session_id text,
  p_user_id text,
  p_product_id text,
  p_amount_jpy bigint,
  p_amount_refunded_jpy bigint,
  p_stripe_event_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_pi text := NULLIF(btrim(COALESCE(p_payment_intent_id, '''')), '''');
  v_session text := NULLIF(btrim(COALESCE(p_checkout_session_id, '''')), '''');
  v_user text := NULLIF(btrim(COALESCE(p_user_id, '''')), '''');
  v_product text := NULLIF(btrim(COALESCE(p_product_id, '''')), '''');
  v_event text := NULLIF(btrim(COALESCE(p_stripe_event_id, '''')), '''');
BEGIN
  IF v_pi IS NULL OR v_session IS NULL OR v_event IS NULL
     OR p_amount_jpy IS NULL OR p_amount_jpy <= 0
     OR p_amount_refunded_jpy IS NULL OR p_amount_refunded_jpy < p_amount_jpy THEN
    RETURN jsonb_build_object(''ok'', false, ''reason'', ''invalid_observation'');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.one_time_fulfillments f
    WHERE (f.payment_intent_id = v_pi OR f.checkout_session_id = v_session)
      AND (f.checkout_session_id IS DISTINCT FROM v_session
        OR COALESCE(f.payment_intent_id, v_pi) IS DISTINCT FROM v_pi
        OR (v_user IS NOT NULL AND f.user_id IS DISTINCT FROM v_user)
        OR (v_product IS NOT NULL AND f.product_id IS DISTINCT FROM v_product))
  ) THEN
    RETURN jsonb_build_object(''ok'', false, ''reason'', ''fulfillment_identity_mismatch'');
  END IF;

  INSERT INTO public.m55_dtr_full_refund_charge_observations_v1 AS o (
    payment_intent_id, checkout_session_id, user_id, product_id,
    amount_jpy, amount_refunded_jpy, stripe_event_id
  )
  VALUES (v_pi, v_session, v_user, v_product, p_amount_jpy, p_amount_refunded_jpy, v_event)
  ON CONFLICT (payment_intent_id) DO UPDATE
    SET amount_refunded_jpy = GREATEST(o.amount_refunded_jpy, EXCLUDED.amount_refunded_jpy),
        user_id = COALESCE(o.user_id, EXCLUDED.user_id),
        product_id = COALESCE(o.product_id, EXCLUDED.product_id)
    WHERE o.checkout_session_id = EXCLUDED.checkout_session_id
      AND o.amount_jpy = EXCLUDED.amount_jpy
      AND COALESCE(o.user_id, EXCLUDED.user_id) IS NOT DISTINCT FROM COALESCE(EXCLUDED.user_id, o.user_id)
      AND COALESCE(o.product_id, EXCLUDED.product_id) IS NOT DISTINCT FROM COALESCE(EXCLUDED.product_id, o.product_id);
  IF NOT FOUND THEN
    RETURN jsonb_build_object(''ok'', false, ''reason'', ''observation_identity_mismatch'');
  END IF;
  RETURN jsonb_build_object(''ok'', true);
END;
$$'::text,
    '-- ── Full-refund rights reconciliation ────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.m55_dtr_reconcile_refunded_purchase_v1(
  p_payment_intent_id text,
  p_checkout_session_id text,
  p_user_id text,
  p_product_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing public.m55_dtr_full_refund_rights_reconciliations_v1%ROWTYPE;
  v_known boolean := false;
  v_ent record;
  v_other text;
  v_disposition text := ''no_entitlement'';
  v_reason text;
  v_recon_id uuid;
  v_wallet public.reply_ticket_wallets%ROWTYPE;
  v_used timestamptz[];
  v_ids uuid[];
  v_events text[];
  v_keys text[];
  v_created timestamptz[];
  v_rem integer[];
  v_try integer[];
  v_qty integer[];
  v_absorb integer;
  v_total integer;
  v_included integer;
  v_purchase record;
  v_survivor_has_grants boolean;
BEGIN
  SELECT * INTO v_existing
  FROM public.m55_dtr_full_refund_rights_reconciliations_v1
  WHERE payment_intent_id = p_payment_intent_id
  FOR UPDATE;
  IF FOUND THEN
    IF v_existing.checkout_session_id IS DISTINCT FROM p_checkout_session_id
       OR v_existing.user_id IS DISTINCT FROM p_user_id
       OR v_existing.product_id IS DISTINCT FROM p_product_id THEN
      RAISE EXCEPTION ''M55_DTR_REFUND_PURCHASE_IDENTITY_MISMATCH'';
    END IF;
    IF v_existing.status = ''succeeded'' THEN
      RETURN jsonb_build_object(
        ''ok'', true, ''outcome'', ''already_reconciled'', ''reconciliation_id'', v_existing.reconciliation_id);
    END IF;
  END IF;

  -- Any purchase record that shares an identifier must match on every identifier.
  IF EXISTS (
    SELECT 1 FROM public.one_time_fulfillments f
    WHERE (f.payment_intent_id = p_payment_intent_id OR f.checkout_session_id = p_checkout_session_id)
      AND (f.checkout_session_id IS DISTINCT FROM p_checkout_session_id
        OR COALESCE(f.payment_intent_id, p_payment_intent_id) IS DISTINCT FROM p_payment_intent_id
        OR f.user_id IS DISTINCT FROM p_user_id
        OR f.product_id IS DISTINCT FROM p_product_id)
  ) OR EXISTS (
    SELECT 1 FROM public.reply_wallet_ledgers l
    WHERE l.event_type IN (''included_grant'', ''purchase_grant'')
      AND (l.stripe_payment_intent_id = p_payment_intent_id OR l.stripe_checkout_session_id = p_checkout_session_id)
      AND (l.user_id IS DISTINCT FROM p_user_id
        OR l.stripe_checkout_session_id IS DISTINCT FROM p_checkout_session_id
        OR lower(COALESCE(l.product_key, p_product_id)) IS DISTINCT FROM lower(p_product_id))
  ) OR EXISTS (
    SELECT 1 FROM public.m55_dtr_full_refund_charge_observations_v1 o
    WHERE (o.payment_intent_id = p_payment_intent_id OR o.checkout_session_id = p_checkout_session_id)
      AND (o.payment_intent_id IS DISTINCT FROM p_payment_intent_id
        OR o.checkout_session_id IS DISTINCT FROM p_checkout_session_id
        OR COALESCE(o.user_id, p_user_id) IS DISTINCT FROM p_user_id
        OR COALESCE(o.product_id, p_product_id) IS DISTINCT FROM p_product_id)
  ) THEN
    RAISE EXCEPTION ''M55_DTR_REFUND_PURCHASE_IDENTITY_MISMATCH'';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.m55_dtr_full_refund_charge_observations_v1 o
    WHERE o.payment_intent_id = p_payment_intent_id
  ) AND NOT public.m55_dtr_r6_full_refund_evidence_v1(p_payment_intent_id) THEN
    RAISE EXCEPTION ''M55_DTR_FULL_REFUND_EVIDENCE_MISSING'';
  END IF;

  INSERT INTO public.m55_dtr_full_refund_rights_reconciliations_v1 (
    payment_intent_id, checkout_session_id, user_id, product_id,
    status, unresolved_reason, entitlement_disposition
  )
  VALUES (
    p_payment_intent_id, p_checkout_session_id, p_user_id, p_product_id,
    ''unresolved'', ''in_progress'', ''pending''
  )
  ON CONFLICT (payment_intent_id) DO UPDATE SET updated_at = now()
  RETURNING reconciliation_id INTO v_recon_id;

  -- Entitlement: revoke this purchase, or fall back to another valid purchase of the same product.
  IF public.m55_dtr_is_saved_report_product_v1(p_product_id) THEN
    SELECT EXISTS (
      SELECT 1 FROM public.one_time_fulfillments WHERE checkout_session_id = p_checkout_session_id
    ) INTO v_known;
    SELECT e.id, e.status, e.stripe_session_id INTO v_ent
    FROM public.entitlements e
    WHERE e.user_id = p_user_id AND e.product_id = p_product_id
    FOR UPDATE;
    IF FOUND THEN
      IF v_ent.stripe_session_id IS NOT NULL AND v_ent.stripe_session_id <> p_checkout_session_id THEN
        v_disposition := ''later_valid_entitlement_preserved'';
      ELSIF v_ent.stripe_session_id IS NULL AND NOT v_known THEN
        v_disposition := ''refund_before_fulfillment'';
      ELSE
        SELECT f.checkout_session_id INTO v_other
        FROM public.one_time_fulfillments f
        WHERE f.user_id = p_user_id
          AND f.product_id = p_product_id
          AND f.checkout_session_id <> p_checkout_session_id
          AND v_ent.status = ''active''
          AND NOT public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(f.checkout_session_id, f.payment_intent_id)
        ORDER BY f.fulfilled_at DESC, f.checkout_session_id
        LIMIT 1;
        IF v_other IS NOT NULL THEN
          UPDATE public.entitlements SET stripe_session_id = v_other WHERE id = v_ent.id;
          v_disposition := ''rebound_to_independent_purchase'';
        ELSIF v_ent.status = ''revoked'' THEN
          v_disposition := ''already_revoked'';
        ELSE
          UPDATE public.entitlements SET status = ''revoked'' WHERE id = v_ent.id;
          v_disposition := ''exact_matching_entitlement_revoked'';
        END IF;
      END IF;
    ELSIF NOT v_known THEN
      v_disposition := ''refund_before_fulfillment'';
    END IF;

    IF NOT public.m55_dtr_product_currently_paid_v1(p_user_id, ''dtr_core_full_v1'')
       AND NOT public.m55_dtr_product_currently_paid_v1(p_user_id, ''dtr_core_light_v1'')
       AND NOT public.m55_dtr_product_currently_paid_v1(p_user_id, ''DTR_CORE_STATIC_V1'') THEN
      DELETE FROM public.entitlement_rights
      WHERE user_id = p_user_id AND right_key = ''m55_p:core_origin'';
    END IF;
  END IF;

  FOR v_wallet IN
    SELECT * FROM public.reply_ticket_wallets WHERE user_id = p_user_id ORDER BY id FOR UPDATE
  LOOP
    PERFORM public.m55_dtr_materialize_unledgered_grants_v1(v_wallet.id);
    v_used := public.m55_dtr_wallet_unattributed_consumes_v1(v_wallet.id);

    SELECT array_agg(g.grant_id ORDER BY g.event_type, g.created_at, g.grant_id),
      array_agg(g.event_type ORDER BY g.event_type, g.created_at, g.grant_id),
      array_agg(g.product_key ORDER BY g.event_type, g.created_at, g.grant_id),
      array_agg(g.created_at ORDER BY g.event_type, g.created_at, g.grant_id),
      array_agg(g.remaining ORDER BY g.event_type, g.created_at, g.grant_id)
    INTO v_ids, v_events, v_keys, v_created, v_rem
    FROM public.m55_dtr_wallet_grants_v1(v_wallet.id) g
    WHERE g.state = ''refunded''
      AND g.remaining > 0
      AND (g.checkout_session_id = p_checkout_session_id
        OR g.payment_intent_id = p_payment_intent_id
        OR p_checkout_session_id = ANY (g.candidate_sessions));

    IF EXISTS (
      SELECT 1 FROM public.m55_dtr_wallet_grants_v1(v_wallet.id) g
      WHERE g.state = ''ambiguous'' AND g.remaining > 0 AND p_checkout_session_id = ANY (g.candidate_sessions)
    ) THEN
      v_reason := ''grant_provenance_missing'';
    END IF;

    IF v_ids IS NULL THEN
      CONTINUE;
    END IF;

    -- Revoke every unit that is certainly unused. Units history may already have used stay recorded.
    v_absorb := public.m55_dtr_absorbable_v1(v_created, v_rem, v_used);
    v_qty := array_fill(0, ARRAY[cardinality(v_rem)]);
    FOR i IN REVERSE cardinality(v_rem) .. 1 LOOP
      LOOP
        EXIT WHEN v_rem[i] = 0;
        v_try := v_rem;
        v_try[i] := v_try[i] - 1;
        EXIT WHEN public.m55_dtr_absorbable_v1(v_created, v_try, v_used) < v_absorb;
        v_rem := v_try;
        v_qty[i] := v_qty[i] + 1;
      END LOOP;
    END LOOP;

    SELECT COALESCE(sum(q), 0), COALESCE(sum(q) FILTER (WHERE e = ''included_grant''), 0)
    INTO v_total, v_included
    FROM unnest(v_qty, v_events) AS t(q, e);

    IF v_total > v_wallet.available_count
       OR v_included > v_wallet.initial_included_count
       OR v_total - v_included > v_wallet.purchased_count THEN
      v_reason := ''wallet_ledger_inconsistent'';
      CONTINUE;
    END IF;

    FOR i IN 1 .. cardinality(v_qty) LOOP
      CONTINUE WHEN v_qty[i] = 0;
      v_wallet.available_count := v_wallet.available_count - v_qty[i];
      INSERT INTO public.m55_dtr_full_refund_grant_revocations_v1 AS r (
        reconciliation_id, wallet_id, grant_ledger_id, revoked_qty
      )
      VALUES (v_recon_id, v_wallet.id, v_ids[i], v_qty[i])
      ON CONFLICT (reconciliation_id, grant_ledger_id) DO UPDATE
        SET revoked_qty = r.revoked_qty + EXCLUDED.revoked_qty;
      INSERT INTO public.reply_wallet_ledgers (
        user_id, wallet_id, delta, balance_after, event_type, source_of_grant,
        grant_ledger_id, stripe_checkout_session_id, stripe_payment_intent_id, product_key
      )
      VALUES (
        p_user_id, v_wallet.id, -v_qty[i], v_wallet.available_count, ''recovery_adjust'', ''RECOVERY'',
        v_ids[i], p_checkout_session_id, p_payment_intent_id, COALESCE(v_keys[i], p_product_id)
      );
    END LOOP;

    UPDATE public.reply_ticket_wallets
    SET initial_included_count = initial_included_count - v_included,
        purchased_count = purchased_count - (v_total - v_included),
        available_count = v_wallet.available_count,
        updated_at = now()
    WHERE id = v_wallet.id AND v_total > 0;

    IF v_absorb > 0 AND (SELECT r.ambiguous FROM public.m55_dtr_wallet_rights_v1(v_wallet.id) r) > 0 THEN
      v_reason := COALESCE(v_reason, ''historical_consumption_unattributed'');
    END IF;
  END LOOP;

  -- A surviving purchase that shared units with this one now receives its own contracted units.
  FOR v_purchase IN
    SELECT f.*, w.id AS wallet_id, w.consumed_count
    FROM public.entitlements e
    JOIN public.one_time_fulfillments f
      ON f.checkout_session_id = e.stripe_session_id AND f.user_id = e.user_id AND f.product_id = e.product_id
    JOIN public.reply_ticket_wallets w ON w.user_id = e.user_id
    WHERE e.user_id = p_user_id
      AND e.status = ''active''
      AND public.m55_dtr_is_saved_report_product_v1(e.product_id)
      AND NOT public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(f.checkout_session_id, f.payment_intent_id)
    ORDER BY f.fulfilled_at, f.checkout_session_id
    LIMIT 1
  LOOP
  SELECT EXISTS (
    SELECT 1
    FROM public.reply_wallet_ledgers l
    JOIN public.m55_dtr_wallet_grants_v1(l.wallet_id) g ON g.grant_id = l.id
    WHERE l.user_id = p_user_id
      AND l.stripe_checkout_session_id = v_purchase.checkout_session_id
      AND g.state = ''valid''
      AND g.net_qty > 0
  ) INTO v_survivor_has_grants;
  IF v_survivor_has_grants
     AND public.m55_dtr_wallet_spendable_count_v1(v_purchase.wallet_id)
         >= GREATEST(
           0,
           public.m55_dtr_family_benefit_cap_v1(p_user_id) - COALESCE(v_purchase.consumed_count, 0)
         ) THEN
    CONTINUE;
  END IF;
    PERFORM public.m55_dtr_issue_contracted_grant_v1(
      p_user_id, v_purchase.product_id, v_purchase.checkout_session_id, v_purchase.payment_intent_id, ''included'');
    IF v_purchase.product_id = ''dtr_core_full_v1'' THEN
      PERFORM public.m55_dtr_issue_contracted_grant_v1(
        p_user_id, v_purchase.product_id, v_purchase.checkout_session_id, v_purchase.payment_intent_id, ''full_topup'');
    END IF;
  END LOOP;

  PERFORM public.m55_dtr_link_wallet_report_v1(p_user_id, public.m55_dtr_current_report_instance_v1(p_user_id));

  UPDATE public.m55_dtr_full_refund_rights_reconciliations_v1
  SET status = CASE WHEN v_reason IS NULL THEN ''succeeded'' ELSE ''unresolved'' END,
      unresolved_reason = v_reason,
      entitlement_disposition = CASE
        WHEN v_existing.reconciliation_id IS NOT NULL THEN v_existing.entitlement_disposition
        ELSE v_disposition END,
      updated_at = now()
  WHERE reconciliation_id = v_recon_id;

  RETURN jsonb_build_object(
    ''ok'', v_reason IS NULL,
    ''outcome'', CASE WHEN v_reason IS NULL THEN ''succeeded'' ELSE ''durable_unresolved'' END,
    ''reason'', v_reason,
    ''reconciliation_id'', v_recon_id,
    ''entitlement_disposition'', v_disposition
  );
END;
$$'::text,
    'CREATE OR REPLACE FUNCTION public.m55_dtr_full_refund_rights_reconcile_v1(
  p_payment_intent_id text,
  p_checkout_session_id text,
  p_user_id text,
  p_product_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_pi text := NULLIF(btrim(COALESCE(p_payment_intent_id, '''')), '''');
  v_session text := NULLIF(btrim(COALESCE(p_checkout_session_id, '''')), '''');
  v_user text := NULLIF(btrim(COALESCE(p_user_id, '''')), '''');
  v_product text := NULLIF(btrim(COALESCE(p_product_id, '''')), '''');
  v_result jsonb;
  v_pending record;
BEGIN
  IF v_pi IS NULL OR v_session IS NULL OR v_user IS NULL OR v_product IS NULL THEN
    RAISE EXCEPTION ''M55_DTR_REFUND_IDENTITY_REQUIRED'';
  END IF;
  PERFORM public.m55_dtr_begin_wallet_rpc_v1();
  PERFORM public.m55_dtr_lock_user_wallets_v1(v_user);

  v_result := public.m55_dtr_reconcile_refunded_purchase_v1(v_pi, v_session, v_user, v_product);

  -- This refund can remove the ambiguity that kept an earlier one unresolved.
  FOR v_pending IN
    SELECT payment_intent_id, checkout_session_id, product_id
    FROM public.m55_dtr_full_refund_rights_reconciliations_v1
    WHERE user_id = v_user AND status = ''unresolved'' AND payment_intent_id <> v_pi
    ORDER BY created_at, payment_intent_id
  LOOP
    PERFORM public.m55_dtr_reconcile_refunded_purchase_v1(
      v_pending.payment_intent_id, v_pending.checkout_session_id, v_user, v_pending.product_id);
  END LOOP;
  RETURN v_result;
END;
$$'::text,
    '-- ── Consume RPC replacements ─────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.m55_consult_reply_commit(
  p_user_id text,
  p_report_instance_id uuid,
  p_consult_thread_id uuid,
  p_idempotency_key text,
  p_user_message text,
  p_assistant_message text,
  p_message_created_at timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_fingerprint text;
  v_commit_id uuid;
  v_commit_status text;
  v_commit_fingerprint text;
  v_commit_user_msg_id uuid;
  v_commit_asst_msg_id uuid;
  v_thread_user text;
  v_wallet_id uuid;
  v_wallet_status text;
  v_wallet_report_instance_id uuid;
  v_avail_before int;
  v_avail_after int;
  v_consumed_before int;
  v_initial int;
  v_purchased int;
  v_user_msg_id uuid;
  v_asst_msg_id uuid;
  v_thread_credits_total int;
  v_thread_credits_remaining int;
  v_thread_state text;
  v_assistant_content text;
  v_cap constant int := 5;
  v_spendable int;
  v_grant_id uuid;
BEGIN
  PERFORM public.m55_dtr_begin_wallet_rpc_v1();

  IF p_user_id IS NULL OR length(btrim(p_user_id)) = 0 THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''INVALID_ARGUMENT'', ''message'', ''user_id required'');
  END IF;
  IF p_report_instance_id IS NULL THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''INVALID_ARGUMENT'', ''message'', ''report_instance_id required'');
  END IF;
  IF p_consult_thread_id IS NULL THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''INVALID_ARGUMENT'', ''message'', ''consult_thread_id required'');
  END IF;
  IF p_idempotency_key IS NULL OR length(btrim(p_idempotency_key)) < 8 OR length(btrim(p_idempotency_key)) > 128 THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''INVALID_ARGUMENT'', ''message'', ''idempotency_key length must be 8-128'');
  END IF;
  IF p_user_message IS NULL OR length(btrim(p_user_message)) < 10 OR length(p_user_message) > 500 THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''INVALID_ARGUMENT'', ''message'', ''user_message length must be 10-500'');
  END IF;
  IF p_assistant_message IS NULL OR length(btrim(p_assistant_message)) < 1 OR length(p_assistant_message) > 2800 THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''INVALID_ARGUMENT'', ''message'', ''assistant_message length must be 1-2800'');
  END IF;

  v_fingerprint := md5(concat_ws(''|'', p_user_message, p_assistant_message));

  SELECT id, status, payload_fingerprint, user_message_id, assistant_message_id, wallet_after
  INTO v_commit_id, v_commit_status, v_commit_fingerprint, v_commit_user_msg_id, v_commit_asst_msg_id, v_avail_after
  FROM consult_send_commits
  WHERE user_id = p_user_id
    AND report_instance_id = p_report_instance_id
    AND idempotency_key = p_idempotency_key
  FOR UPDATE;

  IF FOUND THEN
    IF v_commit_status = ''succeeded'' THEN
      IF v_commit_fingerprint IS DISTINCT FROM v_fingerprint THEN
        RETURN jsonb_build_object(''ok'', false, ''error_code'', ''IDEMPOTENCY_CONFLICT'', ''message'', ''idempotency key reused with different payload'');
      END IF;
      IF v_commit_asst_msg_id IS NOT NULL THEN
        SELECT content INTO v_assistant_content FROM consult_messages WHERE id = v_commit_asst_msg_id;
      END IF;
      SELECT credits_total, credits_remaining, state
      INTO v_thread_credits_total, v_thread_credits_remaining, v_thread_state
      FROM consult_threads WHERE id = p_consult_thread_id;
      RETURN jsonb_build_object(
        ''ok'', true, ''mode'', ''replay'', ''consumption_applied'', false,
        ''wallet_before'', COALESCE(v_avail_after, 0), ''wallet_after'', COALESCE(v_avail_after, 0),
        ''thread_state'', COALESCE(v_thread_state, ''read_only''),
        ''thread_credits_remaining'', COALESCE(v_thread_credits_remaining, 0),
        ''thread_credits_total'', COALESCE(v_thread_credits_total, 0),
        ''assistant_content'', COALESCE(v_assistant_content, p_assistant_message)
      );
    END IF;
    IF v_commit_status = ''pending'' THEN
      RETURN jsonb_build_object(''ok'', false, ''error_code'', ''COMMIT_IN_PROGRESS'', ''message'', ''commit already in progress for this idempotency key'');
    END IF;
  ELSE
    INSERT INTO consult_send_commits (
      user_id, report_instance_id, idempotency_key, payload_fingerprint, consult_thread_id, status
    )
    VALUES (
      p_user_id, p_report_instance_id, p_idempotency_key, v_fingerprint, p_consult_thread_id, ''pending''
    )
    RETURNING id INTO v_commit_id;
  END IF;

  SELECT user_id INTO v_thread_user
  FROM consult_threads
  WHERE id = p_consult_thread_id
  FOR UPDATE;

  IF NOT FOUND THEN
    UPDATE consult_send_commits SET status = ''failed'', updated_at = now() WHERE id = v_commit_id;
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''THREAD_NOT_FOUND'', ''message'', ''consult thread not found'');
  END IF;
  IF v_thread_user IS DISTINCT FROM p_user_id THEN
    UPDATE consult_send_commits SET status = ''failed'', updated_at = now() WHERE id = v_commit_id;
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''THREAD_USER_MISMATCH'', ''message'', ''consult thread user mismatch'');
  END IF;

  PERFORM public.m55_dtr_lock_user_wallets_v1(p_user_id);

  SELECT w.id, w.status, w.report_instance_id, w.available_count, w.consumed_count, w.initial_included_count, w.purchased_count
  INTO v_wallet_id, v_wallet_status, v_wallet_report_instance_id, v_avail_before, v_consumed_before, v_initial, v_purchased
  FROM reply_ticket_wallets w
  WHERE w.user_id = p_user_id
    AND w.report_instance_id = p_report_instance_id
  FOR UPDATE;

  IF NOT FOUND THEN
    UPDATE consult_send_commits SET status = ''failed'', updated_at = now() WHERE id = v_commit_id;
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''WALLET_NOT_FOUND'', ''message'', ''scoped wallet not found'');
  END IF;
  IF v_wallet_report_instance_id IS NULL THEN
    UPDATE consult_send_commits SET status = ''failed'', updated_at = now() WHERE id = v_commit_id;
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''FORBIDDEN_NULL_SCOPE'', ''message'', ''null-scope wallet forbidden'');
  END IF;
  IF v_wallet_status <> ''active'' THEN
    UPDATE consult_send_commits SET status = ''failed'', updated_at = now() WHERE id = v_commit_id;
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''WALLET_NOT_ACTIVE'', ''message'', ''wallet not active'');
  END IF;

  v_spendable := public.m55_dtr_wallet_spendable_count_v1(v_wallet_id);
  IF v_spendable <= 0 THEN
    UPDATE consult_send_commits SET status = ''failed'', updated_at = now() WHERE id = v_commit_id;
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''WALLET_NO_BALANCE'', ''message'', ''no available balance'');
  END IF;

  v_grant_id := public.m55_dtr_allocate_consume_grant_v1(v_wallet_id);
  IF v_grant_id IS NULL THEN
    UPDATE consult_send_commits SET status = ''failed'', updated_at = now() WHERE id = v_commit_id;
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''WALLET_NO_BALANCE'', ''message'', ''no attributable grant'');
  END IF;

  INSERT INTO consult_messages (thread_id, role, content, created_at)
  VALUES (p_consult_thread_id, ''user'', p_user_message, p_message_created_at)
  RETURNING id INTO v_user_msg_id;

  INSERT INTO consult_messages (thread_id, role, content, created_at)
  VALUES (p_consult_thread_id, ''assistant'', p_assistant_message, p_message_created_at)
  RETURNING id INTO v_asst_msg_id;

  UPDATE reply_ticket_wallets
  SET consumed_count = consumed_count + 1,
      available_count = available_count - 1,
      updated_at = now()
  WHERE id = v_wallet_id
  RETURNING available_count INTO v_avail_after;

  INSERT INTO reply_wallet_ledgers (
    user_id, wallet_id, reply_session_id, consult_commit_id, delta, balance_after,
    event_type, source_of_grant, grant_ledger_id, report_instance_id
  )
  VALUES (
    p_user_id, v_wallet_id, NULL, v_commit_id, -1, v_avail_after,
    ''reply_consume'', NULL, v_grant_id, p_report_instance_id
  );

  v_thread_credits_remaining := GREATEST(0, public.m55_dtr_wallet_spendable_count_v1(v_wallet_id));
  v_thread_state := CASE WHEN v_thread_credits_remaining <= 0 THEN ''read_only'' ELSE ''writable'' END;
  v_thread_credits_total := LEAST(
    v_cap,
    GREATEST(
      (SELECT credits_total FROM consult_threads WHERE id = p_consult_thread_id),
      COALESCE(v_initial, 0) + COALESCE(v_purchased, 0)
    )
  );

  UPDATE consult_threads
  SET credits_remaining = v_thread_credits_remaining,
      credits_total = v_thread_credits_total,
      state = v_thread_state,
      updated_at = now()
  WHERE id = p_consult_thread_id;

  UPDATE consult_send_commits
  SET status = ''succeeded'',
      user_message_id = v_user_msg_id,
      assistant_message_id = v_asst_msg_id,
      wallet_id = v_wallet_id,
      wallet_before = v_avail_before,
      wallet_after = v_avail_after,
      updated_at = now()
  WHERE id = v_commit_id;

  RETURN jsonb_build_object(
    ''ok'', true, ''mode'', ''consumed'', ''consumption_applied'', true,
    ''wallet_before'', v_avail_before, ''wallet_after'', v_avail_after,
    ''thread_state'', v_thread_state,
    ''thread_credits_remaining'', v_thread_credits_remaining,
    ''thread_credits_total'', v_thread_credits_total,
    ''assistant_content'', p_assistant_message
  );
EXCEPTION
  WHEN OTHERS THEN
    IF v_commit_id IS NOT NULL THEN
      UPDATE consult_send_commits
      SET status = ''failed'', updated_at = now()
      WHERE id = v_commit_id AND status = ''pending'';
    END IF;
    RAISE;
END;
$$'::text,
    'CREATE OR REPLACE FUNCTION public.m55_reply_generate_commit(
  p_user_id text,
  p_reply_session_id uuid,
  p_payload_json jsonb,
  p_theme text,
  p_generator_version text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_wallet_id uuid;
  v_avail_before int;
  v_avail_after int;
  v_wstatus text;
  v_sess_user text;
  v_sess_status text;
  v_sess_theme text;
  v_doc_id uuid;
  v_wallet_count int;
  v_spendable int;
  v_grant_id uuid;
BEGIN
  PERFORM public.m55_dtr_begin_wallet_rpc_v1();

  IF p_user_id IS NULL OR length(trim(p_user_id)) = 0 THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''INVALID_ARGUMENT'', ''message'', ''user_id required'');
  END IF;
  IF p_reply_session_id IS NULL THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''INVALID_ARGUMENT'', ''message'', ''reply_session_id required'');
  END IF;
  IF p_theme IS NULL OR length(trim(p_theme)) = 0 THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''INVALID_ARGUMENT'', ''message'', ''theme required'');
  END IF;
  IF p_payload_json IS NULL OR jsonb_typeof(p_payload_json) <> ''object'' THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''INVALID_ARGUMENT'', ''message'', ''payload_json must be object'');
  END IF;
  IF (p_payload_json->>''theme'') IS DISTINCT FROM p_theme THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''PAYLOAD_THEME_MISMATCH'', ''message'', ''payload_json.theme must match p_theme'');
  END IF;

  SELECT user_id, status, theme
  INTO v_sess_user, v_sess_status, v_sess_theme
  FROM reply_sessions
  WHERE id = p_reply_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''SESSION_NOT_FOUND'', ''message'', ''Session not found'');
  END IF;
  IF v_sess_user IS DISTINCT FROM p_user_id THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''SESSION_USER_MISMATCH'', ''message'', ''Session user mismatch'');
  END IF;
  IF v_sess_theme IS DISTINCT FROM p_theme THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''THEME_MISMATCH'', ''message'', ''theme does not match session'');
  END IF;

  PERFORM public.m55_dtr_lock_user_wallets_v1(p_user_id);

  SELECT count(*) INTO v_wallet_count
  FROM reply_ticket_wallets
  WHERE user_id = p_user_id;

  SELECT id INTO v_doc_id
  FROM reply_documents
  WHERE reply_session_id = p_reply_session_id;

  IF FOUND THEN
    IF v_wallet_count = 1 THEN
      SELECT id, available_count, status
      INTO v_wallet_id, v_avail_before, v_wstatus
      FROM reply_ticket_wallets
      WHERE user_id = p_user_id;
    END IF;
    RETURN jsonb_build_object(
      ''ok'', true, ''mode'', ''replay'', ''reply_document_id'', v_doc_id,
      ''wallet_before'', COALESCE(v_avail_before, 0),
      ''wallet_after'', COALESCE(v_avail_before, 0),
      ''consumption_applied'', false
    );
  END IF;

  IF v_wallet_count <> 1 THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''FORBIDDEN'', ''message'', ''Wallet scope ambiguous'');
  END IF;

  SELECT id, available_count, status
  INTO v_wallet_id, v_avail_before, v_wstatus
  FROM reply_ticket_wallets
  WHERE user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''FORBIDDEN'', ''message'', ''Wallet not found'');
  END IF;
  IF v_wstatus <> ''active'' THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''FORBIDDEN'', ''message'', ''Wallet not active'');
  END IF;

  v_spendable := public.m55_dtr_wallet_spendable_count_v1(v_wallet_id);
  IF v_spendable <= 0 THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''FORBIDDEN'', ''message'', ''No available replies'');
  END IF;

  IF v_sess_status NOT IN (''accepted'', ''generating'', ''failed'') THEN
    IF v_sess_status = ''cancelled'' THEN
      RETURN jsonb_build_object(''ok'', false, ''error_code'', ''FORBIDDEN'', ''message'', ''Session cancelled'');
    END IF;
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''SESSION_NOT_CONSUMABLE'', ''message'', ''Session status does not allow consume'');
  END IF;

  v_grant_id := public.m55_dtr_allocate_consume_grant_v1(v_wallet_id);
  IF v_grant_id IS NULL THEN
    RETURN jsonb_build_object(''ok'', false, ''error_code'', ''FORBIDDEN'', ''message'', ''No attributable grant'');
  END IF;

  v_avail_after := v_avail_before - 1;

  INSERT INTO reply_documents (
    reply_session_id, user_id, theme, payload_json, version, generator_version
  )
  VALUES (
    p_reply_session_id, p_user_id, p_theme, p_payload_json, ''1.1'', p_generator_version
  )
  ON CONFLICT (reply_session_id) DO NOTHING
  RETURNING id INTO v_doc_id;

  IF v_doc_id IS NULL THEN
    SELECT id INTO v_doc_id FROM reply_documents WHERE reply_session_id = p_reply_session_id;
    IF NOT FOUND THEN
      RETURN jsonb_build_object(''ok'', false, ''error_code'', ''INTERNAL_RACE'', ''message'', ''Document insert race failed'');
    END IF;
    SELECT available_count INTO v_avail_before FROM reply_ticket_wallets WHERE id = v_wallet_id;
    RETURN jsonb_build_object(
      ''ok'', true, ''mode'', ''replay'', ''reply_document_id'', v_doc_id,
      ''wallet_before'', v_avail_before, ''wallet_after'', v_avail_before, ''consumption_applied'', false
    );
  END IF;

  UPDATE reply_ticket_wallets
  SET consumed_count = consumed_count + 1,
      available_count = available_count - 1,
      updated_at = now()
  WHERE id = v_wallet_id;

  INSERT INTO reply_wallet_ledgers (
    user_id, wallet_id, reply_session_id, delta, balance_after, event_type, source_of_grant, grant_ledger_id
  )
  VALUES (
    p_user_id, v_wallet_id, p_reply_session_id, -1, v_avail_after, ''reply_consume'', NULL, v_grant_id
  );

  UPDATE reply_sessions
  SET status = ''succeeded'', updated_at = now()
  WHERE id = p_reply_session_id;

  RETURN jsonb_build_object(
    ''ok'', true, ''mode'', ''consumed'', ''reply_document_id'', v_doc_id,
    ''wallet_before'', v_avail_before, ''wallet_after'', v_avail_after, ''consumption_applied'', true
  );
END;
$$'::text,
    '-- Ticket fulfillment: preserve existing contract and add user advisory lock.
CREATE OR REPLACE FUNCTION public.m55_reply_ticket_fulfill_checkout_event (
  p_stripe_event_id text,
  p_checkout_session_id text,
  p_payment_intent_id text DEFAULT NULL,
  p_product_key text DEFAULT NULL::text,
  p_report_instance_id uuid DEFAULT NULL::uuid,
  p_wallet_scope_user_id text DEFAULT NULL::text,
  p_user_ref_hash text DEFAULT NULL,
  p_quantity integer DEFAULT 1
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_legacy_sku CONSTANT text := ''additional_reply_ticket'';
  v_upgrade_sku CONSTANT text := ''dtr_core_light_to_full_upgrade_v1'';
  v_product_key text;
  v_is_legacy boolean;
  v_is_upgrade boolean;
  v_own boolean;
  r_wallet reply_ticket_wallets%ROWTYPE;
  v_ledger_id uuid;
  v_new_purchased int;
  v_new_avail int;
  v_purchased_delta int;
  v_ledger_delta int;
  v_full_max_purchased CONSTANT int := 4;
  v_total_cap CONSTANT int := 5;
  v_dup_wallet_id uuid;
  v_dup_ledger_id uuid;
  v_live jsonb;
  v_live_included int;
  v_live_purchased int;
BEGIN
  PERFORM public.m55_dtr_begin_wallet_rpc_v1();

  IF p_stripe_event_id IS NULL OR length(btrim(p_stripe_event_id)) = 0 THEN
    RETURN jsonb_build_object(''status'', ''rejected_invalid_product'', ''wallet_id'', NULL, ''ledger_id'', NULL, ''available_count'', NULL, ''purchased_count'', NULL, ''reason'', ''missing_stripe_event_id'');
  END IF;
  IF p_checkout_session_id IS NULL OR length(btrim(p_checkout_session_id)) = 0 THEN
    RETURN jsonb_build_object(''status'', ''rejected_invalid_product'', ''wallet_id'', NULL, ''ledger_id'', NULL, ''available_count'', NULL, ''purchased_count'', NULL, ''reason'', ''missing_checkout_session_id'');
  END IF;
  IF p_quantity IS DISTINCT FROM 1 THEN
    RETURN jsonb_build_object(''status'', ''rejected_invalid_product'', ''wallet_id'', NULL, ''ledger_id'', NULL, ''available_count'', NULL, ''purchased_count'', NULL, ''reason'', ''quantity_must_be_one'');
  END IF;

  v_product_key := lower(btrim(COALESCE(p_product_key, '''')));
  v_is_legacy := (v_product_key = lower(v_legacy_sku));
  v_is_upgrade := (v_product_key = lower(v_upgrade_sku));
  IF NOT (v_is_legacy OR v_is_upgrade) THEN
    RETURN jsonb_build_object(''status'', ''rejected_invalid_product'', ''wallet_id'', NULL, ''ledger_id'', NULL, ''available_count'', NULL, ''purchased_count'', NULL, ''reason'', ''product_key_mismatch'');
  END IF;
  IF p_report_instance_id IS NULL THEN
    RETURN jsonb_build_object(''status'', ''rejected_invalid_product'', ''wallet_id'', NULL, ''ledger_id'', NULL, ''available_count'', NULL, ''purchased_count'', NULL, ''reason'', ''missing_report_instance_id'');
  END IF;
  IF p_wallet_scope_user_id IS NULL OR length(btrim(p_wallet_scope_user_id)) = 0 THEN
    RETURN jsonb_build_object(''status'', ''rejected_invalid_product'', ''wallet_id'', NULL, ''ledger_id'', NULL, ''available_count'', NULL, ''purchased_count'', NULL, ''reason'', ''missing_wallet_scope_user_id'');
  END IF;

  BEGIN
    INSERT INTO public.stripe_processed_events (
      stripe_event_id, checkout_session_id, payment_intent_id, product_key,
      report_instance_id, user_ref_hash, status, processed_at, updated_at
    )
    VALUES (
      btrim(p_stripe_event_id), btrim(p_checkout_session_id),
      NULLIF(btrim(COALESCE(p_payment_intent_id, '''')), ''''), btrim(p_product_key),
      p_report_instance_id,
      CASE WHEN p_user_ref_hash IS NULL THEN NULL WHEN length(btrim(p_user_ref_hash)) = 0 THEN NULL ELSE btrim(p_user_ref_hash) END,
      ''received'', NULL, now()
    );
  EXCEPTION
    WHEN unique_violation THEN
      SELECT l.wallet_id, l.id INTO v_dup_wallet_id, v_dup_ledger_id
      FROM public.reply_wallet_ledgers l
      WHERE l.stripe_event_id = btrim(p_stripe_event_id)
      ORDER BY l.id DESC
      LIMIT 1;
      IF v_dup_wallet_id IS NOT NULL AND v_dup_ledger_id IS NOT NULL THEN
        RETURN jsonb_build_object(''status'', ''duplicate_noop'', ''wallet_id'', v_dup_wallet_id, ''ledger_id'', v_dup_ledger_id, ''available_count'', NULL, ''purchased_count'', NULL, ''reason'', NULL);
      END IF;
      RETURN jsonb_build_object(''status'', ''duplicate_noop'', ''wallet_id'', NULL, ''ledger_id'', NULL, ''available_count'', NULL, ''purchased_count'', NULL, ''reason'', ''duplicate_without_ledger_grant'');
  END;

  SELECT EXISTS (
    SELECT 1 FROM public.dtr_report_snapshots s
    WHERE s.id = p_report_instance_id AND s.user_id = btrim(p_wallet_scope_user_id)
  ) INTO v_own;

  IF NOT COALESCE(v_own, FALSE) THEN
    UPDATE public.stripe_processed_events e
    SET status = ''rejected_not_owner'', updated_at = now()
    WHERE e.stripe_event_id = btrim(p_stripe_event_id);
    RETURN jsonb_build_object(''status'', ''rejected_not_owner'', ''wallet_id'', NULL, ''ledger_id'', NULL, ''available_count'', NULL, ''purchased_count'', NULL, ''reason'', ''snapshot_ownership_failed'');
  END IF;

  PERFORM public.m55_dtr_lock_user_wallets_v1(btrim(p_wallet_scope_user_id));

  IF public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(p_checkout_session_id, p_payment_intent_id) THEN
    UPDATE public.stripe_processed_events e
    SET status = ''rejected_invalid_product'', updated_at = now()
    WHERE e.stripe_event_id = btrim(p_stripe_event_id);
    RETURN jsonb_build_object(''status'', ''rejected_invalid_product'', ''wallet_id'', NULL, ''ledger_id'', NULL, ''available_count'', NULL, ''purchased_count'', NULL, ''reason'', ''purchase_refunded'');
  END IF;

  SELECT l.wallet_id, l.id INTO v_dup_wallet_id, v_dup_ledger_id
  FROM public.reply_wallet_ledgers l
  WHERE l.user_id = btrim(p_wallet_scope_user_id)
    AND l.stripe_checkout_session_id = btrim(p_checkout_session_id)
    AND l.event_type = ''purchase_grant''
  LIMIT 1;
  IF FOUND THEN
    UPDATE public.stripe_processed_events e
    SET status = ''processed'', processed_at = now(), updated_at = now()
    WHERE e.stripe_event_id = btrim(p_stripe_event_id);
    RETURN jsonb_build_object(''status'', ''duplicate_noop'', ''wallet_id'', v_dup_wallet_id, ''ledger_id'', v_dup_ledger_id, ''available_count'', NULL, ''purchased_count'', NULL, ''reason'', NULL);
  END IF;

  SELECT * INTO r_wallet
  FROM public.reply_ticket_wallets w
  WHERE w.user_id = btrim(p_wallet_scope_user_id)
    AND w.report_instance_id = p_report_instance_id
  FOR UPDATE;

  IF NOT FOUND THEN
    UPDATE public.stripe_processed_events e
    SET status = ''rejected_not_owner'', updated_at = now()
    WHERE e.stripe_event_id = btrim(p_stripe_event_id);
    RETURN jsonb_build_object(''status'', ''rejected_not_owner'', ''wallet_id'', NULL, ''ledger_id'', NULL, ''available_count'', NULL, ''purchased_count'', NULL, ''reason'', ''wallet_not_found_for_report'');
  END IF;

  IF r_wallet.status IS DISTINCT FROM ''active'' THEN
    UPDATE public.stripe_processed_events e
    SET status = ''rejected_wallet_inactive'', updated_at = now()
    WHERE e.stripe_event_id = btrim(p_stripe_event_id);
    RETURN jsonb_build_object(''status'', ''rejected_wallet_inactive'', ''wallet_id'', NULL, ''ledger_id'', NULL, ''available_count'', NULL, ''purchased_count'', NULL, ''reason'', ''wallet_not_active'');
  END IF;

  -- Refunded purchases do not count toward the cap.
  v_live := public.m55_dtr_wallet_live_counts_v1(r_wallet.id);
  v_live_included := (v_live ->> ''included'')::integer;
  v_live_purchased := (v_live ->> ''purchased'')::integer;
  IF (v_live_included + v_live_purchased >= v_total_cap)
     OR (v_live_purchased >= v_full_max_purchased) THEN
    UPDATE public.stripe_processed_events e
    SET status = ''skipped_cap'', updated_at = now()
    WHERE e.stripe_event_id = btrim(p_stripe_event_id);
    RETURN jsonb_build_object(''status'', ''skipped_cap'', ''wallet_id'', NULL, ''ledger_id'', NULL, ''available_count'', NULL, ''purchased_count'', NULL, ''reason'', ''cap_reached'');
  END IF;

  IF v_is_legacy THEN
    v_new_purchased := r_wallet.purchased_count + 1;
    v_new_avail := r_wallet.available_count + 1;
    v_ledger_delta := 1;
    UPDATE public.reply_ticket_wallets w
    SET purchased_count = v_new_purchased, available_count = v_new_avail, updated_at = now()
    WHERE w.id = r_wallet.id;
    INSERT INTO public.reply_wallet_ledgers (
      user_id, wallet_id, reply_session_id, report_instance_id,
      delta, balance_after, event_type, source_of_grant,
      stripe_event_id, stripe_checkout_session_id, stripe_payment_intent_id, product_key
    )
    VALUES (
      btrim(p_wallet_scope_user_id), r_wallet.id, NULL, p_report_instance_id,
      v_ledger_delta, v_new_avail, ''purchase_grant'', ''PURCHASE'',
      btrim(p_stripe_event_id), btrim(p_checkout_session_id),
      NULLIF(btrim(COALESCE(p_payment_intent_id, '''')), ''''), btrim(p_product_key)
    )
    RETURNING id INTO v_ledger_id;
  ELSIF v_is_upgrade THEN
    v_purchased_delta := GREATEST(0, v_full_max_purchased - v_live_purchased);
    IF v_purchased_delta = 0 THEN
      UPDATE public.stripe_processed_events e
      SET status = ''skipped_cap'', updated_at = now()
      WHERE e.stripe_event_id = btrim(p_stripe_event_id);
      RETURN jsonb_build_object(''status'', ''skipped_cap'', ''wallet_id'', NULL, ''ledger_id'', NULL, ''available_count'', NULL, ''purchased_count'', NULL, ''reason'', ''upgrade_no_delta'');
    END IF;
    v_new_purchased := r_wallet.purchased_count + v_purchased_delta;
    v_new_avail := r_wallet.available_count + v_purchased_delta;
    v_ledger_delta := v_purchased_delta;
    UPDATE public.reply_ticket_wallets w
    SET purchased_count = v_new_purchased, available_count = v_new_avail, updated_at = now()
    WHERE w.id = r_wallet.id;
    INSERT INTO public.reply_wallet_ledgers (
      user_id, wallet_id, reply_session_id, report_instance_id,
      delta, balance_after, event_type, source_of_grant,
      stripe_event_id, stripe_checkout_session_id, stripe_payment_intent_id, product_key
    )
    VALUES (
      btrim(p_wallet_scope_user_id), r_wallet.id, NULL, p_report_instance_id,
      v_ledger_delta, v_new_avail, ''purchase_grant'', ''PURCHASE'',
      btrim(p_stripe_event_id), btrim(p_checkout_session_id),
      NULLIF(btrim(COALESCE(p_payment_intent_id, '''')), ''''), btrim(p_product_key)
    )
    RETURNING id INTO v_ledger_id;
  END IF;

  UPDATE public.stripe_processed_events e
  SET status = ''processed'', processed_at = now(), updated_at = now()
  WHERE e.stripe_event_id = btrim(p_stripe_event_id);

  RETURN jsonb_build_object(
    ''status'', ''processed'',
    ''wallet_id'', r_wallet.id,
    ''ledger_id'', v_ledger_id,
    ''available_count'', v_new_avail,
    ''purchased_count'', v_new_purchased,
    ''reason'', NULL
  );
END;
$$'::text,
    '-- ── Account deletion: pseudonymize retained full-refund evidence ─────────────
-- Uses the canonical random deletion subject recorded by the existing deletion ledger.

ALTER FUNCTION public.m55_account_deletion_process_v1(text, text, text, text)
  RENAME TO m55_account_deletion_process_dtr_prev_v1'::text,
    'CREATE FUNCTION public.m55_account_deletion_process_v1(
  p_svix_id text,
  p_event_type text,
  p_clerk_user_id text,
  p_user_ref_hash text
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_base_result jsonb;
  v_subject text;
BEGIN
  -- The base function deletes consult_send_commits before the ledger rows that must reference them,
  -- which violates reply_wallet_ledgers_reply_consume_ref_check. Remove those rows first, and keep
  -- them when the base function does not succeed.
  BEGIN
    DELETE FROM public.reply_wallet_ledgers
    WHERE user_id = p_clerk_user_id AND consult_commit_id IS NOT NULL;
    v_base_result := public.m55_account_deletion_process_dtr_prev_v1(
      p_svix_id, p_event_type, p_clerk_user_id, p_user_ref_hash
    );
    IF v_base_result ->> ''status'' IS DISTINCT FROM ''succeeded'' THEN
      RAISE EXCEPTION USING ERRCODE = ''M5501'', MESSAGE = ''deletion_not_succeeded'';
    END IF;
  EXCEPTION
    WHEN SQLSTATE ''M5501'' THEN
      v_base_result := public.m55_account_deletion_process_dtr_prev_v1(
        p_svix_id, p_event_type, p_clerk_user_id, p_user_ref_hash
      );
  END;
  IF COALESCE((v_base_result ->> ''ok'')::boolean, false) IS NOT TRUE
    OR v_base_result ->> ''status'' IS DISTINCT FROM ''succeeded''
  THEN
    RETURN v_base_result;
  END IF;

  -- Waits for an in-flight refund of the same user so its evidence is pseudonymized too.
  PERFORM public.m55_dtr_lock_user_wallets_v1(p_clerk_user_id);

  IF EXISTS (SELECT 1 FROM public.m55_dtr_full_refund_charge_observations_v1 WHERE user_id = p_clerk_user_id)
     OR EXISTS (SELECT 1 FROM public.m55_dtr_full_refund_rights_reconciliations_v1 WHERE user_id = p_clerk_user_id)
  THEN
    SELECT deletion_subject_id INTO v_subject
    FROM public.clerk_webhook_events
    WHERE svix_id = p_svix_id;
    IF v_subject IS NULL THEN
      RAISE EXCEPTION ''dtr refund evidence deletion subject missing'';
    END IF;
    UPDATE public.m55_dtr_full_refund_charge_observations_v1
    SET user_id = v_subject WHERE user_id = p_clerk_user_id;
    UPDATE public.m55_dtr_full_refund_rights_reconciliations_v1
    SET user_id = v_subject WHERE user_id = p_clerk_user_id;
  END IF;
  RETURN v_base_result;
END;
$$'::text,
    '-- ── Privileges ───────────────────────────────────────────────────────────────
-- Platform default privileges grant EXECUTE to API roles, so revoke from each role explicitly.

DO $$
DECLARE
  v_role text;
  v_fn regprocedure;
BEGIN
  FOR v_role IN
    SELECT ''PUBLIC'' UNION ALL
    SELECT rolname::text FROM pg_roles WHERE rolname IN (''anon'', ''authenticated'', ''service_role'')
  LOOP
    FOR v_fn IN
      SELECT p.oid::regprocedure
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = ''public''
        AND (p.proname LIKE ''m55\_dtr\_%''
          OR p.proname IN (
            ''m55_consult_reply_commit'', ''m55_reply_generate_commit'',
            ''m55_reply_ticket_fulfill_checkout_event'',
            ''m55_account_deletion_process_v1'', ''m55_account_deletion_process_dtr_prev_v1''))
    LOOP
      EXECUTE format(''REVOKE ALL ON FUNCTION %s FROM %s'', v_fn,
        CASE WHEN v_role = ''PUBLIC'' THEN ''PUBLIC'' ELSE quote_ident(v_role) END);
    END LOOP;
    EXECUTE format(''REVOKE ALL ON TABLE public.m55_dtr_wallet_runtime_v1 FROM %s'',
      CASE WHEN v_role = ''PUBLIC'' THEN ''PUBLIC'' ELSE quote_ident(v_role) END);
  END LOOP;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = ''service_role'') THEN
    GRANT EXECUTE ON FUNCTION
      public.m55_dtr_activate_wallet_write_fence_v1(interval),
      public.m55_dtr_deactivate_wallet_write_fence_v1(),
      public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(text, text),
      public.m55_dtr_wallet_spendable_count_v1(uuid),
      public.m55_dtr_wallet_live_counts_v1(uuid),
      public.m55_dtr_saved_report_wallet_grant_v1(text, text, text, text, text),
      public.m55_dtr_saved_report_fulfill_v1(text, text, text, text, text),
      public.m55_dtr_relink_wallet_report_v1(text, uuid),
      public.m55_dtr_record_full_refund_charge_observation_v1(text, text, text, text, bigint, bigint, text),
      public.m55_dtr_full_refund_rights_reconcile_v1(text, text, text, text),
      public.m55_consult_reply_commit(text, uuid, uuid, text, text, text, timestamptz),
      public.m55_reply_generate_commit(text, uuid, jsonb, text, text),
      public.m55_reply_ticket_fulfill_checkout_event(text, text, text, text, uuid, text, text, integer),
      public.m55_account_deletion_process_v1(text, text, text, text)
    TO service_role;
  END IF;
END $$'::text,
    'COMMENT ON FUNCTION public.m55_dtr_full_refund_rights_reconcile_v1 IS
  ''Atomically reconciles unused rights derived from a fully refunded purchase. Requires durable full-refund evidence. Irreducible historical ambiguity is persisted as unresolved and is not success.'''::text,
    'NOTIFY pgrst, ''reload schema'''::text
  ]::text[],
  'm55_dtr_full_refund_rights_reconciliation_v1'
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261227170000') THEN
    RAISE EXCEPTION 'HOLD_DTR_HISTORY_MISSING';
  END IF;
  IF to_regclass('public.m55_dtr_full_refund_charge_observations_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_MISSING: m55_dtr_full_refund_charge_observations_v1';
  END IF;
  IF to_regclass('public.m55_dtr_full_refund_rights_reconciliations_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_MISSING: m55_dtr_full_refund_rights_reconciliations_v1';
  END IF;
  IF to_regclass('public.m55_dtr_full_refund_grant_revocations_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_MISSING: m55_dtr_full_refund_grant_revocations_v1';
  END IF;
  IF to_regclass('public.m55_dtr_wallet_runtime_v1') IS NULL THEN
    RAISE EXCEPTION 'HOLD_DTR_TABLE_MISSING: m55_dtr_wallet_runtime_v1';
  END IF;
  IF to_regprocedure('public.m55_dtr_saved_report_fulfill_v1(text,text,text,text,text)') IS NULL THEN RAISE EXCEPTION 'HOLD_DTR_RPC_MISSING: public.m55_dtr_saved_report_fulfill_v1(text,text,text,text,text)'; END IF;
  IF to_regprocedure('public.m55_dtr_wallet_spendable_count_v1(uuid)') IS NULL THEN RAISE EXCEPTION 'HOLD_DTR_RPC_MISSING: public.m55_dtr_wallet_spendable_count_v1(uuid)'; END IF;
  IF to_regprocedure('public.m55_dtr_full_refund_rights_reconcile_v1(text,text,text,text)') IS NULL THEN RAISE EXCEPTION 'HOLD_DTR_RPC_MISSING: public.m55_dtr_full_refund_rights_reconcile_v1(text,text,text,text)'; END IF;
  IF to_regprocedure('public.m55_dtr_saved_report_wallet_grant_v1(uuid,text,text,text,text,text)') IS NULL THEN RAISE EXCEPTION 'HOLD_DTR_RPC_MISSING: public.m55_dtr_saved_report_wallet_grant_v1(uuid,text,text,text,text,text)'; END IF;
  IF to_regprocedure('public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(text,text)') IS NULL THEN RAISE EXCEPTION 'HOLD_DTR_RPC_MISSING: public.m55_dtr_purchase_fulfillment_blocked_by_refund_v1(text,text)'; END IF;
  IF to_regprocedure('public.m55_dtr_activate_wallet_write_fence_v1(interval)') IS NULL THEN RAISE EXCEPTION 'HOLD_DTR_RPC_MISSING: public.m55_dtr_activate_wallet_write_fence_v1(interval)'; END IF;
  IF to_regprocedure('public.m55_dtr_deactivate_wallet_write_fence_v1()') IS NULL THEN RAISE EXCEPTION 'HOLD_DTR_RPC_MISSING: public.m55_dtr_deactivate_wallet_write_fence_v1()'; END IF;
  IF (SELECT count(*)::int FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname LIKE 'm55_dtr_%') < 10 THEN
    RAISE EXCEPTION 'HOLD_DTR_FUNCTION_COUNT_LOW';
  END IF;
END $$;

DO $$
DECLARE
  v text;
BEGIN
  SELECT value INTO v FROM public.m55_dtr_wallet_runtime_v1 WHERE key = 'write_fence_enforced';
  IF v IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'HOLD_WRITE_FENCE_NOT_OFF: %', coalesce(v, '<null>');
  END IF;
END $$;
COMMIT;

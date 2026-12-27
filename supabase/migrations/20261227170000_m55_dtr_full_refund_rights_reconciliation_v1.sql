-- M55 DTR full-refund rights reconciliation v1
-- Local migration only. Do not apply to Production, Preview, or existing isolated databases.
-- Decisions 1 and 2 (2026-12-27): included-first future allocation; durable unresolved remainder.

-- ── Schema: attribution, observations, reconciliation ─────────────────────────

ALTER TABLE public.reply_ticket_wallets
  ADD COLUMN IF NOT EXISTS report_instance_id uuid;

ALTER TABLE public.reply_wallet_ledgers
  ADD COLUMN IF NOT EXISTS report_instance_id uuid,
  ADD COLUMN IF NOT EXISTS stripe_event_id text,
  ADD COLUMN IF NOT EXISTS stripe_checkout_session_id text,
  ADD COLUMN IF NOT EXISTS stripe_payment_intent_id text,
  ADD COLUMN IF NOT EXISTS product_key text,
  ADD COLUMN IF NOT EXISTS grant_ledger_id uuid;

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

CREATE INDEX IF NOT EXISTS idx_reply_wallet_ledgers_grant_ledger_id
  ON public.reply_wallet_ledgers (grant_ledger_id)
  WHERE grant_ledger_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_reply_wallet_ledgers_checkout_session
  ON public.reply_wallet_ledgers (stripe_checkout_session_id)
  WHERE stripe_checkout_session_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS reply_wallet_ledgers_grant_purchase_uidx
  ON public.reply_wallet_ledgers (wallet_id, stripe_checkout_session_id, event_type, COALESCE(product_key, ''))
  WHERE event_type IN ('included_grant', 'purchase_grant')
    AND stripe_checkout_session_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.m55_dtr_full_refund_charge_observations_v1 (
  payment_intent_id text PRIMARY KEY
    CHECK (length(btrim(payment_intent_id)) > 0),
  checkout_session_id text NOT NULL
    CHECK (length(btrim(checkout_session_id)) > 0),
  user_id text NOT NULL
    CHECK (length(btrim(user_id)) > 0),
  product_id text NOT NULL
    CHECK (length(btrim(product_id)) > 0),
  amount_jpy bigint NOT NULL
    CHECK (amount_jpy > 0),
  amount_refunded_jpy bigint NOT NULL
    CHECK (amount_refunded_jpy >= amount_jpy),
  stripe_event_id text NOT NULL
    CHECK (length(btrim(stripe_event_id)) > 0),
  recorded_at timestamptz NOT NULL DEFAULT now()
);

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

CREATE INDEX IF NOT EXISTS idx_m55_dtr_refund_recon_user
  ON public.m55_dtr_full_refund_rights_reconciliations_v1 (user_id, checkout_session_id);

ALTER TABLE public.m55_dtr_full_refund_charge_observations_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.m55_dtr_full_refund_rights_reconciliations_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.m55_dtr_full_refund_grant_revocations_v1 ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.m55_dtr_full_refund_charge_observations_v1 FROM PUBLIC;
REVOKE ALL ON TABLE public.m55_dtr_full_refund_rights_reconciliations_v1 FROM PUBLIC;
REVOKE ALL ON TABLE public.m55_dtr_full_refund_grant_revocations_v1 FROM PUBLIC;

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

-- ── C7 write fence ───────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_write_fence_trg()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  IF current_setting('m55.dtr_wallet_rpc', true) IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'M55_DTR_WALLET_WRITE_FENCE';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS m55_dtr_wallet_write_fence ON public.reply_ticket_wallets;
CREATE TRIGGER m55_dtr_wallet_write_fence
  BEFORE INSERT OR UPDATE ON public.reply_ticket_wallets
  FOR EACH ROW
  EXECUTE FUNCTION public.m55_dtr_wallet_write_fence_trg();

CREATE OR REPLACE FUNCTION public.m55_dtr_ledger_write_fence_trg()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.event_type IN ('included_grant', 'purchase_grant') THEN
    IF NEW.stripe_checkout_session_id IS NULL OR length(btrim(NEW.stripe_checkout_session_id)) = 0
       OR NEW.product_key IS NULL OR length(btrim(NEW.product_key)) = 0 THEN
      RAISE EXCEPTION 'M55_DTR_GRANT_PROVENANCE_REQUIRED';
    END IF;
  END IF;

  IF NEW.event_type = 'reply_consume' THEN
    IF NEW.grant_ledger_id IS NULL THEN
      RAISE EXCEPTION 'M55_DTR_CONSUME_GRANT_ATTRIBUTION_REQUIRED';
    END IF;
  END IF;

  IF NEW.event_type = 'recovery_adjust'
     AND NEW.source_of_grant = 'RECOVERY'
     AND NEW.delta < 0 THEN
    IF NEW.grant_ledger_id IS NULL
       OR NEW.stripe_payment_intent_id IS NULL
       OR length(btrim(NEW.stripe_payment_intent_id)) = 0 THEN
      RAISE EXCEPTION 'M55_DTR_REFUND_REVOCATION_PROVENANCE_REQUIRED';
    END IF;
  END IF;

  IF current_setting('m55.dtr_wallet_rpc', true) IS DISTINCT FROM '1'
     AND NEW.event_type IN ('included_grant', 'purchase_grant', 'reply_consume', 'recovery_adjust') THEN
    RAISE EXCEPTION 'M55_DTR_LEDGER_WRITE_FENCE';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS m55_dtr_ledger_write_fence ON public.reply_wallet_ledgers;
CREATE TRIGGER m55_dtr_ledger_write_fence
  BEFORE INSERT ON public.reply_wallet_ledgers
  FOR EACH ROW
  EXECUTE FUNCTION public.m55_dtr_ledger_write_fence_trg();

CREATE OR REPLACE FUNCTION public.m55_dtr_begin_wallet_rpc_v1()
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  PERFORM set_config('m55.dtr_wallet_rpc', '1', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.m55_dtr_lock_user_wallets_v1(p_user_id text)
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('m55_dtr_wallet:' || p_user_id, 0));
END;
$$;

-- ── Grant remainder / allocation / spendable ─────────────────────────────────

CREATE OR REPLACE FUNCTION public.m55_dtr_grant_revoked_qty_v1(p_grant_ledger_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(SUM(revoked_qty), 0)::integer
  FROM public.m55_dtr_full_refund_grant_revocations_v1
  WHERE grant_ledger_id = p_grant_ledger_id;
$$;

CREATE OR REPLACE FUNCTION public.m55_dtr_grant_consumed_qty_v1(p_grant_ledger_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(SUM(ABS(delta)), 0)::integer
  FROM public.reply_wallet_ledgers
  WHERE grant_ledger_id = p_grant_ledger_id
    AND event_type = 'reply_consume';
$$;

CREATE OR REPLACE FUNCTION public.m55_dtr_grant_remaining_qty_v1(p_grant_ledger_id uuid)
RETURNS integer
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_delta integer;
BEGIN
  SELECT delta INTO v_delta
  FROM public.reply_wallet_ledgers
  WHERE id = p_grant_ledger_id
    AND event_type IN ('included_grant', 'purchase_grant')
    AND delta > 0;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;
  RETURN GREATEST(
    0,
    v_delta
      - public.m55_dtr_grant_consumed_qty_v1(p_grant_ledger_id)
      - public.m55_dtr_grant_revoked_qty_v1(p_grant_ledger_id)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_has_unresolved_v1(p_wallet_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.m55_dtr_full_refund_rights_reconciliations_v1 r
    JOIN public.reply_ticket_wallets w ON w.user_id = r.user_id
    WHERE w.id = p_wallet_id
      AND r.status = 'unresolved'
  );
$$;

CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_has_unattributed_consume_v1(p_wallet_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.reply_wallet_ledgers
    WHERE wallet_id = p_wallet_id
      AND event_type = 'reply_consume'
      AND grant_ledger_id IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION public.m55_dtr_grant_is_independent_v1(
  p_grant_ledger_id uuid,
  p_refunded_payment_intent_id text
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_grant public.reply_wallet_ledgers%ROWTYPE;
BEGIN
  SELECT * INTO v_grant
  FROM public.reply_wallet_ledgers
  WHERE id = p_grant_ledger_id;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_grant.event_type = 'purchase_grant'
     AND COALESCE(v_grant.product_key, '') IN (
       'additional_reply_ticket',
       'dtr_core_light_to_full_upgrade_v1'
     )
     AND (
       p_refunded_payment_intent_id IS NULL
       OR v_grant.stripe_payment_intent_id IS DISTINCT FROM p_refunded_payment_intent_id
     ) THEN
    RETURN true;
  END IF;

  IF v_grant.stripe_payment_intent_id IS NOT NULL
     AND p_refunded_payment_intent_id IS NOT NULL
     AND v_grant.stripe_payment_intent_id IS DISTINCT FROM p_refunded_payment_intent_id THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.m55_dtr_wallet_spendable_count_v1(p_wallet_id uuid)
RETURNS integer
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_available integer;
  v_unresolved boolean;
  v_unattributed boolean;
  v_last_unattr_at timestamptz;
  v_last_unattr_id uuid;
  v_spendable integer := 0;
  r record;
BEGIN
  SELECT available_count INTO v_available
  FROM public.reply_ticket_wallets
  WHERE id = p_wallet_id;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  v_unresolved := public.m55_dtr_wallet_has_unresolved_v1(p_wallet_id);
  v_unattributed := public.m55_dtr_wallet_has_unattributed_consume_v1(p_wallet_id);

  IF NOT v_unresolved THEN
    RETURN GREATEST(0, COALESCE(v_available, 0));
  END IF;

  SELECT created_at, id
  INTO v_last_unattr_at, v_last_unattr_id
  FROM public.reply_wallet_ledgers
  WHERE wallet_id = p_wallet_id
    AND event_type = 'reply_consume'
    AND grant_ledger_id IS NULL
  ORDER BY created_at DESC, id DESC
  LIMIT 1;

  FOR r IN
    SELECT *
    FROM public.reply_wallet_ledgers
    WHERE wallet_id = p_wallet_id
      AND event_type IN ('included_grant', 'purchase_grant')
      AND delta > 0
    ORDER BY created_at, id
  LOOP
    IF public.m55_dtr_grant_remaining_qty_v1(r.id) <= 0 THEN
      CONTINUE;
    END IF;
    IF v_unattributed THEN
      IF r.created_at > v_last_unattr_at
         OR (r.created_at = v_last_unattr_at AND r.id > v_last_unattr_id) THEN
        IF r.stripe_checkout_session_id IS NOT NULL THEN
          v_spendable := v_spendable + public.m55_dtr_grant_remaining_qty_v1(r.id);
        END IF;
      END IF;
    ELSE
      IF r.stripe_payment_intent_id IS NULL
         OR NOT EXISTS (
           SELECT 1
           FROM public.m55_dtr_full_refund_rights_reconciliations_v1 rec
           WHERE rec.payment_intent_id = r.stripe_payment_intent_id
             AND rec.status IN ('succeeded', 'unresolved')
         ) THEN
        v_spendable := v_spendable + public.m55_dtr_grant_remaining_qty_v1(r.id);
      END IF;
    END IF;
  END LOOP;

  RETURN GREATEST(0, v_spendable);
END;
$$;

CREATE OR REPLACE FUNCTION public.m55_dtr_allocate_consume_grant_v1(p_wallet_id uuid)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_unresolved boolean;
  v_unattributed boolean;
  v_last_unattr_at timestamptz;
  v_last_unattr_id uuid;
  v_grant_id uuid;
  v_any_remaining boolean := false;
BEGIN
  v_unresolved := public.m55_dtr_wallet_has_unresolved_v1(p_wallet_id);
  v_unattributed := public.m55_dtr_wallet_has_unattributed_consume_v1(p_wallet_id);

  SELECT created_at, id
  INTO v_last_unattr_at, v_last_unattr_id
  FROM public.reply_wallet_ledgers
  WHERE wallet_id = p_wallet_id
    AND event_type = 'reply_consume'
    AND grant_ledger_id IS NULL
  ORDER BY created_at DESC, id DESC
  LIMIT 1;

  SELECT id INTO v_grant_id
  FROM public.reply_wallet_ledgers g
  WHERE g.wallet_id = p_wallet_id
    AND g.event_type IN ('included_grant', 'purchase_grant')
    AND g.delta > 0
    AND public.m55_dtr_grant_remaining_qty_v1(g.id) > 0
    AND (
      NOT v_unresolved
      OR (
        v_unattributed
        AND g.stripe_checkout_session_id IS NOT NULL
        AND (
          g.created_at > v_last_unattr_at
          OR (g.created_at = v_last_unattr_at AND g.id > v_last_unattr_id)
        )
      )
      OR (
        NOT v_unattributed
        AND (
          g.stripe_payment_intent_id IS NULL
          OR NOT EXISTS (
            SELECT 1
            FROM public.m55_dtr_full_refund_rights_reconciliations_v1 rec
            WHERE rec.payment_intent_id = g.stripe_payment_intent_id
              AND rec.status IN ('succeeded', 'unresolved')
          )
        )
      )
    )
  ORDER BY
    CASE WHEN g.event_type = 'included_grant' THEN 0 ELSE 1 END,
    g.created_at,
    g.id
  LIMIT 1;

  IF v_grant_id IS NOT NULL THEN
    RETURN v_grant_id;
  END IF;

  IF v_unresolved THEN
    RETURN NULL;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.reply_wallet_ledgers g
    WHERE g.wallet_id = p_wallet_id
      AND g.event_type IN ('included_grant', 'purchase_grant')
      AND public.m55_dtr_grant_remaining_qty_v1(g.id) > 0
  ) INTO v_any_remaining;

  IF v_any_remaining THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_grant_id
  FROM public.reply_wallet_ledgers g
  WHERE g.wallet_id = p_wallet_id
    AND g.event_type IN ('included_grant', 'purchase_grant')
    AND g.delta > 0
    AND public.m55_dtr_grant_revoked_qty_v1(g.id) < g.delta
  ORDER BY
    CASE WHEN g.event_type = 'included_grant' THEN 0 ELSE 1 END,
    g.created_at,
    g.id
  LIMIT 1;

  RETURN v_grant_id;
END;
$$;

-- ── Observation + grant + relink RPCs ────────────────────────────────────────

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
SET search_path = public
AS $$
DECLARE
  v_fulfillment public.one_time_fulfillments%ROWTYPE;
BEGIN
  IF p_payment_intent_id IS NULL OR length(btrim(p_payment_intent_id)) = 0
     OR p_checkout_session_id IS NULL OR length(btrim(p_checkout_session_id)) = 0
     OR p_user_id IS NULL OR length(btrim(p_user_id)) = 0
     OR p_product_id IS NULL OR length(btrim(p_product_id)) = 0
     OR p_stripe_event_id IS NULL OR length(btrim(p_stripe_event_id)) = 0
     OR p_amount_jpy IS NULL OR p_amount_jpy <= 0
     OR p_amount_refunded_jpy IS NULL OR p_amount_refunded_jpy < p_amount_jpy THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_observation');
  END IF;

  SELECT * INTO v_fulfillment
  FROM public.one_time_fulfillments
  WHERE payment_intent_id = btrim(p_payment_intent_id);

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'fulfillment_not_found');
  END IF;

  IF v_fulfillment.checkout_session_id IS DISTINCT FROM btrim(p_checkout_session_id)
     OR v_fulfillment.user_id IS DISTINCT FROM btrim(p_user_id)
     OR v_fulfillment.product_id IS DISTINCT FROM btrim(p_product_id) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'fulfillment_identity_mismatch');
  END IF;

  INSERT INTO public.m55_dtr_full_refund_charge_observations_v1 (
    payment_intent_id,
    checkout_session_id,
    user_id,
    product_id,
    amount_jpy,
    amount_refunded_jpy,
    stripe_event_id
  )
  VALUES (
    btrim(p_payment_intent_id),
    btrim(p_checkout_session_id),
    btrim(p_user_id),
    btrim(p_product_id),
    p_amount_jpy,
    p_amount_refunded_jpy,
    btrim(p_stripe_event_id)
  )
  ON CONFLICT (payment_intent_id) DO UPDATE
    SET amount_refunded_jpy = GREATEST(
          public.m55_dtr_full_refund_charge_observations_v1.amount_refunded_jpy,
          EXCLUDED.amount_refunded_jpy
        ),
        stripe_event_id = EXCLUDED.stripe_event_id,
        recorded_at = now()
    WHERE public.m55_dtr_full_refund_charge_observations_v1.checkout_session_id = EXCLUDED.checkout_session_id
      AND public.m55_dtr_full_refund_charge_observations_v1.user_id = EXCLUDED.user_id
      AND public.m55_dtr_full_refund_charge_observations_v1.product_id = EXCLUDED.product_id
      AND public.m55_dtr_full_refund_charge_observations_v1.amount_jpy = EXCLUDED.amount_jpy;

  RETURN jsonb_build_object('ok', true);
END;
$$;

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
SET search_path = public
AS $$
DECLARE
  v_wallet public.reply_ticket_wallets%ROWTYPE;
  v_existing uuid;
  v_delta integer;
  v_event text;
  v_source text;
  v_purchased_delta integer;
  v_next_purchased integer;
  v_next_available integer;
  v_available_grant integer;
BEGIN
  PERFORM public.m55_dtr_begin_wallet_rpc_v1();

  IF p_user_id IS NULL OR length(btrim(p_user_id)) = 0
     OR p_product_id IS NULL OR length(btrim(p_product_id)) = 0
     OR p_checkout_session_id IS NULL OR length(btrim(p_checkout_session_id)) = 0
     OR p_grant_kind IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_grant_identity');
  END IF;

  IF p_grant_kind NOT IN ('included', 'full_topup') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_grant_kind');
  END IF;

  PERFORM public.m55_dtr_lock_user_wallets_v1(btrim(p_user_id));

  SELECT id INTO v_existing
  FROM public.reply_wallet_ledgers
  WHERE user_id = btrim(p_user_id)
    AND stripe_checkout_session_id = btrim(p_checkout_session_id)
    AND event_type = CASE WHEN p_grant_kind = 'included' THEN 'included_grant' ELSE 'purchase_grant' END
    AND COALESCE(product_key, '') = btrim(p_product_id)
  LIMIT 1;

  IF v_existing IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'applied', false, 'reason', 'already_granted', 'ledger_id', v_existing);
  END IF;

  SELECT * INTO v_wallet
  FROM public.reply_ticket_wallets
  WHERE user_id = btrim(p_user_id)
  ORDER BY created_at, id
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    IF p_grant_kind = 'full_topup' THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'wallet_not_found');
    END IF;

    INSERT INTO public.reply_ticket_wallets (
      user_id, initial_included_count, purchased_count, consumed_count, available_count, status
    )
    VALUES (btrim(p_user_id), 1, 0, 0, 1, 'active')
    RETURNING * INTO v_wallet;

    INSERT INTO public.reply_wallet_ledgers (
      user_id, wallet_id, delta, balance_after, event_type, source_of_grant,
      stripe_checkout_session_id, stripe_payment_intent_id, product_key
    )
    VALUES (
      btrim(p_user_id), v_wallet.id, 1, v_wallet.available_count, 'included_grant', 'INCLUDED',
      btrim(p_checkout_session_id), NULLIF(btrim(COALESCE(p_payment_intent_id, '')), ''), btrim(p_product_id)
    )
    RETURNING id INTO v_existing;

    RETURN jsonb_build_object(
      'ok', true, 'applied', true, 'wallet_id', v_wallet.id,
      'available_after', v_wallet.available_count, 'ledger_id', v_existing
    );
  END IF;

  IF p_grant_kind = 'included' THEN
    IF v_wallet.initial_included_count > 0 THEN
      RETURN jsonb_build_object('ok', true, 'applied', false, 'reason', 'already_granted', 'wallet_id', v_wallet.id);
    END IF;

    UPDATE public.reply_ticket_wallets
    SET initial_included_count = initial_included_count + 1,
        available_count = available_count + 1,
        updated_at = now()
    WHERE id = v_wallet.id
      AND initial_included_count = 0
    RETURNING * INTO v_wallet;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'wallet_conflict');
    END IF;

    INSERT INTO public.reply_wallet_ledgers (
      user_id, wallet_id, delta, balance_after, event_type, source_of_grant,
      stripe_checkout_session_id, stripe_payment_intent_id, product_key
    )
    VALUES (
      btrim(p_user_id), v_wallet.id, 1, v_wallet.available_count, 'included_grant', 'INCLUDED',
      btrim(p_checkout_session_id), NULLIF(btrim(COALESCE(p_payment_intent_id, '')), ''), btrim(p_product_id)
    )
    RETURNING id INTO v_existing;

    RETURN jsonb_build_object(
      'ok', true, 'applied', true, 'wallet_id', v_wallet.id,
      'available_after', v_wallet.available_count, 'ledger_id', v_existing
    );
  END IF;

  IF v_wallet.initial_included_count + v_wallet.purchased_count >= 5
     AND v_wallet.purchased_count >= 4 THEN
    RETURN jsonb_build_object('ok', true, 'applied', false, 'reason', 'already_full_equivalent', 'wallet_id', v_wallet.id);
  END IF;

  v_purchased_delta := GREATEST(0, 4 - v_wallet.purchased_count);
  IF v_purchased_delta <= 0 THEN
    RETURN jsonb_build_object('ok', true, 'applied', false, 'reason', 'no_delta', 'wallet_id', v_wallet.id);
  END IF;

  v_next_purchased := v_wallet.purchased_count + v_purchased_delta;
  v_next_available := LEAST(5, v_wallet.initial_included_count + v_next_purchased - v_wallet.consumed_count);
  v_available_grant := GREATEST(0, v_next_available - v_wallet.available_count);

  UPDATE public.reply_ticket_wallets
  SET purchased_count = v_next_purchased,
      available_count = v_next_available,
      updated_at = now()
  WHERE id = v_wallet.id
    AND purchased_count = v_wallet.purchased_count
    AND consumed_count = v_wallet.consumed_count
    AND available_count = v_wallet.available_count
  RETURNING * INTO v_wallet;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'wallet_conflict');
  END IF;

  IF v_available_grant > 0 THEN
    INSERT INTO public.reply_wallet_ledgers (
      user_id, wallet_id, delta, balance_after, event_type, source_of_grant,
      stripe_checkout_session_id, stripe_payment_intent_id, product_key
    )
    VALUES (
      btrim(p_user_id), v_wallet.id, v_available_grant, v_wallet.available_count, 'purchase_grant', 'PURCHASE',
      btrim(p_checkout_session_id), NULLIF(btrim(COALESCE(p_payment_intent_id, '')), ''), btrim(p_product_id)
    )
    RETURNING id INTO v_existing;
  END IF;

  RETURN jsonb_build_object(
    'ok', true, 'applied', true, 'wallet_id', v_wallet.id,
    'available_after', v_wallet.available_count, 'purchased_delta', v_purchased_delta,
    'ledger_id', v_existing
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.m55_dtr_relink_wallet_report_v1(
  p_user_id text,
  p_report_instance_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  PERFORM public.m55_dtr_begin_wallet_rpc_v1();
  IF p_user_id IS NULL OR length(btrim(p_user_id)) = 0 OR p_report_instance_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_relink_identity');
  END IF;

  PERFORM public.m55_dtr_lock_user_wallets_v1(btrim(p_user_id));

  UPDATE public.reply_ticket_wallets
  SET report_instance_id = p_report_instance_id,
      updated_at = now()
  WHERE user_id = btrim(p_user_id)
    AND status = 'active';

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('ok', true, 'rows_updated', v_count);
END;
$$;

-- ── Full-refund rights reconciliation RPC ────────────────────────────────────

CREATE OR REPLACE FUNCTION public.m55_dtr_full_refund_rights_reconcile_v1(
  p_payment_intent_id text,
  p_checkout_session_id text,
  p_user_id text,
  p_product_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fulfillment public.one_time_fulfillments%ROWTYPE;
  v_observation public.m55_dtr_full_refund_charge_observations_v1%ROWTYPE;
  v_existing public.m55_dtr_full_refund_rights_reconciliations_v1%ROWTYPE;
  v_entitlement_id uuid;
  v_entitlement_status text;
  v_entitlement_session text;
  v_entitlement_disposition text := 'missing_identity';
  v_other_paid boolean := false;
  v_recon_id uuid;
  v_wallet record;
  v_grant record;
  v_remaining integer;
  v_revoke integer;
  v_unresolved boolean := false;
  v_unresolved_reason text;
  v_included_revoke integer := 0;
  v_purchased_revoke integer := 0;
  v_available_revoke integer := 0;
  v_r6_paid bigint;
  v_r6_refunded bigint;
BEGIN
  PERFORM public.m55_dtr_begin_wallet_rpc_v1();

  IF p_payment_intent_id IS NULL OR length(btrim(p_payment_intent_id)) = 0
     OR p_checkout_session_id IS NULL OR length(btrim(p_checkout_session_id)) = 0
     OR p_user_id IS NULL OR length(btrim(p_user_id)) = 0
     OR p_product_id IS NULL OR length(btrim(p_product_id)) = 0 THEN
    RAISE EXCEPTION 'M55_DTR_REFUND_IDENTITY_REQUIRED';
  END IF;

  PERFORM public.m55_dtr_lock_user_wallets_v1(btrim(p_user_id));

  SELECT * INTO v_existing
  FROM public.m55_dtr_full_refund_rights_reconciliations_v1
  WHERE payment_intent_id = btrim(p_payment_intent_id)
  FOR UPDATE;

  IF FOUND AND v_existing.status = 'succeeded' THEN
    RETURN jsonb_build_object(
      'ok', true,
      'outcome', 'already_reconciled',
      'reconciliation_id', v_existing.reconciliation_id
    );
  END IF;

  SELECT * INTO v_fulfillment
  FROM public.one_time_fulfillments
  WHERE payment_intent_id = btrim(p_payment_intent_id)
  FOR UPDATE;

  IF NOT FOUND
     OR v_fulfillment.checkout_session_id IS DISTINCT FROM btrim(p_checkout_session_id)
     OR v_fulfillment.user_id IS DISTINCT FROM btrim(p_user_id)
     OR v_fulfillment.product_id IS DISTINCT FROM btrim(p_product_id) THEN
    RAISE EXCEPTION 'M55_DTR_REFUND_PURCHASE_IDENTITY_MISMATCH';
  END IF;

  SELECT * INTO v_observation
  FROM public.m55_dtr_full_refund_charge_observations_v1
  WHERE payment_intent_id = btrim(p_payment_intent_id);

  IF FOUND THEN
    IF v_observation.checkout_session_id IS DISTINCT FROM btrim(p_checkout_session_id)
       OR v_observation.user_id IS DISTINCT FROM btrim(p_user_id)
       OR v_observation.product_id IS DISTINCT FROM btrim(p_product_id)
       OR v_observation.amount_refunded_jpy < v_observation.amount_jpy THEN
      RAISE EXCEPTION 'M55_DTR_REFUND_OBSERVATION_MISMATCH';
    END IF;
  ELSE
    BEGIN
      SELECT pme.gross_customer_paid_jpy
      INTO v_r6_paid
      FROM public.m55_r6_refund_economic_evidence ree
      JOIN public.m55_r6_purchase_money_evidence pme
        ON pme.purchase_money_evidence_id = ree.purchase_money_evidence_id
      WHERE ree.payment_intent_id = btrim(p_payment_intent_id)
      LIMIT 1;

      SELECT COALESCE(SUM(amount_jpy), 0)
      INTO v_r6_refunded
      FROM public.m55_r6_refund_economic_evidence
      WHERE payment_intent_id = btrim(p_payment_intent_id)
        AND refund_status = 'succeeded';
    EXCEPTION
      WHEN undefined_table THEN
        v_r6_paid := NULL;
        v_r6_refunded := NULL;
    END;

    IF v_r6_paid IS NULL OR v_r6_refunded IS NULL OR v_r6_refunded < v_r6_paid THEN
      RAISE EXCEPTION 'M55_DTR_FULL_REFUND_EVIDENCE_MISSING';
    END IF;
  END IF;

  IF v_observation.payment_intent_id IS NOT NULL
     AND v_r6_paid IS NULL THEN
    BEGIN
      SELECT COALESCE(SUM(amount_jpy), 0)
      INTO v_r6_refunded
      FROM public.m55_r6_refund_economic_evidence
      WHERE payment_intent_id = btrim(p_payment_intent_id)
        AND refund_status = 'succeeded';
      IF v_r6_refunded > 0 AND v_r6_refunded < v_observation.amount_jpy THEN
        RAISE EXCEPTION 'M55_DTR_REFUND_EVIDENCE_CONFLICT';
      END IF;
    EXCEPTION
      WHEN undefined_table THEN
        NULL;
    END;
  END IF;

  SELECT id, status, stripe_session_id
  INTO v_entitlement_id, v_entitlement_status, v_entitlement_session
  FROM public.entitlements
  WHERE user_id = btrim(p_user_id)
    AND product_id = btrim(p_product_id)
  FOR UPDATE;

  IF FOUND THEN
    IF v_entitlement_session IS NOT NULL
       AND v_entitlement_session IS DISTINCT FROM btrim(p_checkout_session_id) THEN
      v_entitlement_disposition := 'later_valid_entitlement_preserved';
    ELSIF v_entitlement_status = 'revoked'
          AND (
            v_entitlement_session IS NULL
            OR v_entitlement_session = btrim(p_checkout_session_id)
          ) THEN
      v_entitlement_disposition := 'already_revoked';
    ELSE
      UPDATE public.entitlements
      SET status = 'revoked'
      WHERE id = v_entitlement_id
        AND user_id = btrim(p_user_id)
        AND product_id = btrim(p_product_id)
        AND (
          stripe_session_id IS NULL
          OR stripe_session_id = btrim(p_checkout_session_id)
        );
      IF NOT FOUND THEN
        RAISE EXCEPTION 'M55_DTR_ENTITLEMENT_REVOKE_ZERO_ROW';
      END IF;
      v_entitlement_disposition := 'exact_matching_entitlement_revoked';
    END IF;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.entitlements
    WHERE user_id = btrim(p_user_id)
      AND product_id IN ('dtr_core_full_v1', 'dtr_core_light_v1', 'DTR_CORE_STATIC_V1')
      AND status = 'active'
  ) INTO v_other_paid;

  IF NOT v_other_paid THEN
    DELETE FROM public.entitlement_rights
    WHERE user_id = btrim(p_user_id)
      AND right_key = 'm55_p:core_origin';
  END IF;

  FOR v_wallet IN
    SELECT *
    FROM public.reply_ticket_wallets
    WHERE user_id = btrim(p_user_id)
    ORDER BY id
    FOR UPDATE
  LOOP
    IF public.m55_dtr_wallet_has_unattributed_consume_v1(v_wallet.id)
       AND v_wallet.consumed_count > 0 THEN
      v_unresolved := true;
      v_unresolved_reason := 'historical_consumption_unattributed';
      CONTINUE;
    END IF;

    v_included_revoke := 0;
    v_purchased_revoke := 0;
    v_available_revoke := 0;

    FOR v_grant IN
      SELECT *
      FROM public.reply_wallet_ledgers
      WHERE wallet_id = v_wallet.id
        AND event_type IN ('included_grant', 'purchase_grant')
        AND delta > 0
      ORDER BY created_at, id
    LOOP
      v_remaining := public.m55_dtr_grant_remaining_qty_v1(v_grant.id);
      IF v_remaining <= 0 THEN
        CONTINUE;
      END IF;

      IF v_grant.stripe_checkout_session_id IS NULL
         AND v_grant.stripe_payment_intent_id IS NULL THEN
        v_unresolved := true;
        v_unresolved_reason := 'grant_provenance_missing';
        CONTINUE;
      END IF;

      IF v_grant.event_type = 'included_grant' THEN
        IF v_other_paid THEN
          CONTINUE;
        END IF;
        IF v_grant.stripe_checkout_session_id IS DISTINCT FROM btrim(p_checkout_session_id)
           AND v_grant.stripe_payment_intent_id IS DISTINCT FROM btrim(p_payment_intent_id) THEN
          CONTINUE;
        END IF;
      ELSE
        IF public.m55_dtr_grant_is_independent_v1(v_grant.id, btrim(p_payment_intent_id)) THEN
          CONTINUE;
        END IF;
        IF v_grant.stripe_payment_intent_id IS DISTINCT FROM btrim(p_payment_intent_id)
           AND v_grant.stripe_checkout_session_id IS DISTINCT FROM btrim(p_checkout_session_id) THEN
          CONTINUE;
        END IF;
      END IF;

      v_revoke := v_remaining;
      v_available_revoke := v_available_revoke + v_revoke;
      IF v_grant.event_type = 'included_grant' THEN
        v_included_revoke := v_included_revoke + v_revoke;
      ELSE
        v_purchased_revoke := v_purchased_revoke + v_revoke;
      END IF;

      IF v_existing.reconciliation_id IS NOT NULL THEN
        v_recon_id := v_existing.reconciliation_id;
      END IF;
    END LOOP;
  END LOOP;

  IF v_unresolved THEN
    INSERT INTO public.m55_dtr_full_refund_rights_reconciliations_v1 (
      payment_intent_id, checkout_session_id, user_id, product_id,
      status, unresolved_reason, entitlement_disposition
    )
    VALUES (
      btrim(p_payment_intent_id), btrim(p_checkout_session_id), btrim(p_user_id), btrim(p_product_id),
      'unresolved', v_unresolved_reason, v_entitlement_disposition
    )
    ON CONFLICT (payment_intent_id) DO UPDATE
      SET status = 'unresolved',
          unresolved_reason = EXCLUDED.unresolved_reason,
          entitlement_disposition = EXCLUDED.entitlement_disposition,
          updated_at = now()
      WHERE public.m55_dtr_full_refund_rights_reconciliations_v1.status IS DISTINCT FROM 'succeeded';

    RETURN jsonb_build_object(
      'ok', false,
      'outcome', 'durable_unresolved',
      'reason', v_unresolved_reason,
      'entitlement_disposition', v_entitlement_disposition
    );
  END IF;

  INSERT INTO public.m55_dtr_full_refund_rights_reconciliations_v1 (
    payment_intent_id, checkout_session_id, user_id, product_id,
    status, unresolved_reason, entitlement_disposition
  )
  VALUES (
    btrim(p_payment_intent_id), btrim(p_checkout_session_id), btrim(p_user_id), btrim(p_product_id),
    'succeeded', NULL, v_entitlement_disposition
  )
  ON CONFLICT (payment_intent_id) DO UPDATE
    SET status = 'succeeded',
        unresolved_reason = NULL,
        entitlement_disposition = EXCLUDED.entitlement_disposition,
        updated_at = now()
  RETURNING reconciliation_id INTO v_recon_id;

  FOR v_wallet IN
    SELECT *
    FROM public.reply_ticket_wallets
    WHERE user_id = btrim(p_user_id)
    ORDER BY id
    FOR UPDATE
  LOOP
    v_included_revoke := 0;
    v_purchased_revoke := 0;
    v_available_revoke := 0;

    FOR v_grant IN
      SELECT *
      FROM public.reply_wallet_ledgers
      WHERE wallet_id = v_wallet.id
        AND event_type IN ('included_grant', 'purchase_grant')
        AND delta > 0
      ORDER BY created_at, id
    LOOP
      v_remaining := public.m55_dtr_grant_remaining_qty_v1(v_grant.id);
      IF v_remaining <= 0 THEN
        CONTINUE;
      END IF;

      IF v_grant.event_type = 'included_grant' THEN
        IF v_other_paid THEN
          CONTINUE;
        END IF;
        IF v_grant.stripe_checkout_session_id IS DISTINCT FROM btrim(p_checkout_session_id)
           AND v_grant.stripe_payment_intent_id IS DISTINCT FROM btrim(p_payment_intent_id) THEN
          CONTINUE;
        END IF;
      ELSE
        IF public.m55_dtr_grant_is_independent_v1(v_grant.id, btrim(p_payment_intent_id)) THEN
          CONTINUE;
        END IF;
        IF v_grant.stripe_payment_intent_id IS DISTINCT FROM btrim(p_payment_intent_id)
           AND v_grant.stripe_checkout_session_id IS DISTINCT FROM btrim(p_checkout_session_id) THEN
          CONTINUE;
        END IF;
      END IF;

      INSERT INTO public.m55_dtr_full_refund_grant_revocations_v1 (
        reconciliation_id, wallet_id, grant_ledger_id, revoked_qty
      )
      VALUES (v_recon_id, v_wallet.id, v_grant.id, v_remaining)
      ON CONFLICT (reconciliation_id, grant_ledger_id) DO NOTHING;

      IF EXISTS (
        SELECT 1
        FROM public.reply_wallet_ledgers
        WHERE grant_ledger_id = v_grant.id
          AND event_type = 'recovery_adjust'
          AND stripe_payment_intent_id = btrim(p_payment_intent_id)
      ) THEN
        CONTINUE;
      END IF;

      INSERT INTO public.reply_wallet_ledgers (
        user_id, wallet_id, delta, balance_after, event_type, source_of_grant,
        grant_ledger_id, stripe_checkout_session_id, stripe_payment_intent_id, product_key
      )
      VALUES (
        btrim(p_user_id),
        v_wallet.id,
        -v_remaining,
        GREATEST(0, v_wallet.available_count - v_available_revoke - v_remaining),
        'recovery_adjust',
        'RECOVERY',
        v_grant.id,
        btrim(p_checkout_session_id),
        btrim(p_payment_intent_id),
        v_grant.product_key
      );

      v_available_revoke := v_available_revoke + v_remaining;
      IF v_grant.event_type = 'included_grant' THEN
        v_included_revoke := v_included_revoke + v_remaining;
      ELSE
        v_purchased_revoke := v_purchased_revoke + v_remaining;
      END IF;
    END LOOP;

    IF v_available_revoke > 0 THEN
      UPDATE public.reply_ticket_wallets
      SET initial_included_count = GREATEST(0, initial_included_count - v_included_revoke),
          purchased_count = GREATEST(0, purchased_count - v_purchased_revoke),
          available_count = GREATEST(0, available_count - v_available_revoke),
          updated_at = now()
      WHERE id = v_wallet.id
        AND consumed_count = v_wallet.consumed_count;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'M55_DTR_WALLET_REVOKE_ZERO_ROW';
      END IF;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'outcome', 'succeeded',
    'reconciliation_id', v_recon_id,
    'entitlement_disposition', v_entitlement_disposition
  );
END;
$$;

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
SET search_path = public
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

  SELECT id, status, report_instance_id, available_count, consumed_count, initial_included_count, purchased_count
  INTO v_wallet_id, v_wallet_status, v_wallet_report_instance_id, v_avail_before, v_consumed_before, v_initial, v_purchased
  FROM reply_ticket_wallets
  WHERE user_id = p_user_id
    AND report_instance_id = p_report_instance_id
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

  v_avail_after := v_avail_before - 1;

  INSERT INTO consult_messages (thread_id, role, content, created_at)
  VALUES (p_consult_thread_id, 'user', p_user_message, p_message_created_at)
  RETURNING id INTO v_user_msg_id;

  INSERT INTO consult_messages (thread_id, role, content, created_at)
  VALUES (p_consult_thread_id, 'assistant', p_assistant_message, p_message_created_at)
  RETURNING id INTO v_asst_msg_id;

  UPDATE reply_ticket_wallets
  SET available_count = v_avail_after,
      consumed_count = v_consumed_before + 1,
      updated_at = now()
  WHERE id = v_wallet_id;

  INSERT INTO reply_wallet_ledgers (
    user_id, wallet_id, reply_session_id, consult_commit_id, delta, balance_after,
    event_type, source_of_grant, grant_ledger_id, report_instance_id
  )
  VALUES (
    p_user_id, v_wallet_id, NULL, v_commit_id, -1, v_avail_after,
    'reply_consume', NULL, v_grant_id, p_report_instance_id
  );

  v_thread_credits_remaining := GREATEST(0, v_avail_after);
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
SET search_path = public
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
SET search_path = public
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

  IF (r_wallet.initial_included_count + r_wallet.purchased_count >= v_total_cap)
     OR (r_wallet.purchased_count >= v_full_max_purchased) THEN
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
    v_purchased_delta := GREATEST(0, v_full_max_purchased - r_wallet.purchased_count);
    IF v_purchased_delta = 0 THEN
      UPDATE public.stripe_processed_events e
      SET status = 'skipped_cap', updated_at = now()
      WHERE e.stripe_event_id = btrim(p_stripe_event_id);
      RETURN jsonb_build_object('status', 'skipped_cap', 'wallet_id', NULL, 'ledger_id', NULL, 'available_count', NULL, 'purchased_count', NULL, 'reason', 'upgrade_no_delta');
    END IF;
    v_new_purchased := r_wallet.purchased_count + v_purchased_delta;
    v_new_avail := LEAST(v_total_cap, r_wallet.initial_included_count + v_new_purchased - r_wallet.consumed_count);
    v_ledger_delta := GREATEST(0, v_new_avail - r_wallet.available_count);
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

-- ── Privileges ───────────────────────────────────────────────────────────────

REVOKE ALL ON FUNCTION public.m55_dtr_record_full_refund_charge_observation_v1(text, text, text, text, bigint, bigint, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.m55_dtr_saved_report_wallet_grant_v1(text, text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.m55_dtr_relink_wallet_report_v1(text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.m55_dtr_full_refund_rights_reconcile_v1(text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.m55_consult_reply_commit(text, uuid, uuid, text, text, text, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.m55_reply_generate_commit(text, uuid, jsonb, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.m55_reply_ticket_fulfill_checkout_event(text, text, text, text, uuid, text, text, integer) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.m55_dtr_record_full_refund_charge_observation_v1(text, text, text, text, bigint, bigint, text) FROM anon;
    REVOKE ALL ON FUNCTION public.m55_dtr_saved_report_wallet_grant_v1(text, text, text, text, text) FROM anon;
    REVOKE ALL ON FUNCTION public.m55_dtr_relink_wallet_report_v1(text, uuid) FROM anon;
    REVOKE ALL ON FUNCTION public.m55_dtr_full_refund_rights_reconcile_v1(text, text, text, text) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.m55_dtr_record_full_refund_charge_observation_v1(text, text, text, text, bigint, bigint, text) FROM authenticated;
    REVOKE ALL ON FUNCTION public.m55_dtr_saved_report_wallet_grant_v1(text, text, text, text, text) FROM authenticated;
    REVOKE ALL ON FUNCTION public.m55_dtr_relink_wallet_report_v1(text, uuid) FROM authenticated;
    REVOKE ALL ON FUNCTION public.m55_dtr_full_refund_rights_reconcile_v1(text, text, text, text) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.m55_dtr_record_full_refund_charge_observation_v1(text, text, text, text, bigint, bigint, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.m55_dtr_saved_report_wallet_grant_v1(text, text, text, text, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.m55_dtr_relink_wallet_report_v1(text, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.m55_dtr_full_refund_rights_reconcile_v1(text, text, text, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.m55_consult_reply_commit(text, uuid, uuid, text, text, text, timestamptz) TO service_role;
    GRANT EXECUTE ON FUNCTION public.m55_reply_generate_commit(text, uuid, jsonb, text, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.m55_reply_ticket_fulfill_checkout_event(text, text, text, text, uuid, text, text, integer) TO service_role;
  END IF;
END $$;

COMMENT ON FUNCTION public.m55_dtr_full_refund_rights_reconcile_v1 IS
  'Atomically reconciles unused rights derived from a fully refunded DTR purchase. Success requires durable full-refund evidence. Unresolved historical ambiguity is persisted and is not success.';

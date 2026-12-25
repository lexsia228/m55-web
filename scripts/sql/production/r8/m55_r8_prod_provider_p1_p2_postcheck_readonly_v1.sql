-- READ ONLY postcheck P1/P2 provider plane m55.r8.provider-p1-p2.packet.final
-- Invoke: psql -v m55_r8_provider_postcheck_phase=AFTER_P1|AFTER_P2 -f ...
\set ON_ERROR_STOP on
SELECT set_config('m55.r8.provider.postcheck.phase', :'m55_r8_provider_postcheck_phase', false);
BEGIN READ ONLY;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_present text[];
BEGIN
  IF v_phase IS NULL OR length(trim(v_phase)) = 0 THEN
    RAISE EXCEPTION 'HOLD_POSTCHECK_PHASE_UNSET';
  END IF;
  IF v_phase NOT IN ('AFTER_P1', 'AFTER_P2') THEN
    RAISE EXCEPTION 'HOLD_POSTCHECK_PHASE_INVALID: %', v_phase;
  END IF;
  IF EXISTS (
    SELECT 1 FROM supabase_migrations.schema_migrations m
     WHERE m.version = '20261120181000'
  ) THEN
    RAISE EXCEPTION 'HOLD_P3_HISTORY_PRESENT';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'm55_r8_provider_referral_readiness_met_v1'
  ) THEN
    RAISE EXCEPTION 'HOLD_P3_READINESS_RPC_PRESENT';
  END IF;
  IF v_phase = 'AFTER_P1' THEN
    IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261029000000') THEN
      RAISE EXCEPTION 'HOLD_P1_HISTORY_MISSING';
    END IF;
    IF EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261120180000') THEN
      RAISE EXCEPTION 'HOLD_P2_HISTORY_UNEXPECTED_AFTER_P1_ONLY';
    END IF;
    IF (SELECT count(*)::bigint FROM public.m55_r8_stripe_connected_accounts_v1) <> 0 THEN
      RAISE EXCEPTION 'HOLD_STRIPE_CONNECTED_ACCOUNTS_NOT_EMPTY_AFTER_P1';
    END IF;
    IF (SELECT count(*)::bigint FROM public.m55_r8_provider_onboarding_events_v1) <> 0 THEN
      RAISE EXCEPTION 'HOLD_PROVIDER_ONBOARDING_EVENTS_NOT_EMPTY_AFTER_P1';
    END IF;
  ELSIF v_phase = 'AFTER_P2' THEN
    IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261029000000') THEN
      RAISE EXCEPTION 'HOLD_P1_HISTORY_MISSING';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261120180000') THEN
      RAISE EXCEPTION 'HOLD_P2_HISTORY_MISSING';
    END IF;
    IF to_regprocedure('public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)') IS NULL THEN
      RAISE EXCEPTION 'HOLD_P2_SYNC_RESERVE_MISSING';
    END IF;
  END IF;
END $$;


DO $$
DECLARE
  v_name text;
  v_len int;
BEGIN

  IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261029000000') THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_MISSING: 20261029000000';
  END IF;
  SELECT m.name, coalesce(array_length(m.statements, 1), 0)
    INTO v_name, v_len
    FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000';
  IF v_name IS DISTINCT FROM 'm55_r8_a_creator_provider_onboarding_v1' THEN RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_NAME'; END IF;
  IF v_len IS DISTINCT FROM 19 THEN RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT_COUNT'; END IF;
  IF md5(coalesce((SELECT m.statements[1] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'cd12a50e59b0e9d4e730a01621b0516b' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT1_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[2] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'f06ab294860b3a136203e7ff95af3aed' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT2_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[3] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '24c5fce54ad6d79bc06069e88be21566' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT3_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[4] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'b61930edcf8c696e823fbcd4510d0e55' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT4_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[5] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '011c1a43dfa7d42d82f4bbd2063fdff3' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT5_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[6] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '4e6a408ecb0c6a03feffcbd4c20187b4' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT6_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[7] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'c501babafdc4b27123c7a5c69adce74e' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT7_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[8] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '2076bb76f0e69d359013b503f8cac24a' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT8_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[9] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'cbb3c592f8f340139c9a102acf476dcf' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT9_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[10] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'ab25622beb04b0f7e555c31486fc9147' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT10_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[11] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'd0eb09f91782c42e2b5a47781016da12' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT11_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[12] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'bf6a029aa306a6666301b04f4e71e48f' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT12_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[13] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '40c9354f07441772f54c09e9193f1da8' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT13_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[14] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '3f22ced95e6e250848f3502d38b290be' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT14_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[15] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'f808fdebbb8a002a2cc02d744f105f22' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT15_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[16] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     'ce9df01ce6abedc50f480f7263c59437' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT16_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[17] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '0ce229e9e689e2ce2f9cb895be0c73e5' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT17_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[18] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '2a03c523f7d9d2780ad573c6246b730a' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT18_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[19] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261029000000'), '')) IS DISTINCT FROM
     '8fe3703d262296cc448354fbac9e9e7c' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT19_MD5';
  END IF;
END $$;

DO $$
DECLARE
  v_name text;
  v_len int;
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;

  IF NOT EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations WHERE version = '20261120180000') THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_MISSING: 20261120180000';
  END IF;
  SELECT m.name, coalesce(array_length(m.statements, 1), 0)
    INTO v_name, v_len
    FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000';
  IF v_name IS DISTINCT FROM 'm55_r8_provider_atomic_sync_v1' THEN RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_NAME'; END IF;
  IF v_len IS DISTINCT FROM 41 THEN RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT_COUNT'; END IF;
  IF md5(coalesce((SELECT m.statements[1] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'd083b2df213f5d41db624760fd6e38c9' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT1_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[2] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'c36eb2fa5e9ab864be885bff511a2530' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT2_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[3] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '07373a4aa1a8bbd47859cd2ab79494bf' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT3_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[4] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '908f9516c08f5adcc3fd352c9d62eb0d' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT4_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[5] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'd16bbb4082de6788f84e09b220fdae72' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT5_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[6] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '3aebaf83b0a801db9c9556b98687062b' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT6_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[7] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'faaca9ad5bdf614cfa6c622a48b444fc' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT7_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[8] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '0ed49284ab814ca8991e399f6b5b3fc7' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT8_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[9] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'e60b053c9903a24ff6ad5c50ba3d1ba1' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT9_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[10] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '5b7ca3a6b573f3ba78abba6d70c5e08e' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT10_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[11] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'c82e67b2bd790bd3ac134b3d998c6371' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT11_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[12] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'e26e7a1fa419f7c938dc03c2fcbab5e3' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT12_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[13] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '3dd88e68b600955acd556df6ac7745ab' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT13_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[14] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '2abe8c65d22b7e6e7fca528b09cd5f37' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT14_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[15] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'f9a8bc5a1e9d64b2b16d41edcf8f39f4' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT15_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[16] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '3d8afbc73e3c86d2c752a05d2c9d8032' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT16_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[17] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'b643b7e9bde703a75e2c3f3e2f3fc5d6' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT17_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[18] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '89941a59c64a27495b6e29cf0d3fa0b7' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT18_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[19] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '4daf55fb9cea4d31566d30af39776dc6' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT19_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[20] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'b9afdced506b9fdb5011e19b7e1934b0' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT20_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[21] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '3695c31e1c764afb143c37e73e543311' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT21_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[22] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '167103451abdf4730908d50aceb4c0e1' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT22_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[23] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'f62d014379bba800223cb7bc6ca89ef8' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT23_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[24] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '100bd84fd93327078511f4ee39ae5a0c' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT24_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[25] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'b5999cefda78ba92e341c7a5c548e4c3' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT25_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[26] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '83dbd8da8d8873fe425f502f8dd02bc4' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT26_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[27] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '803fb1fb5b6af8407fe71e0044f60b85' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT27_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[28] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'd857278154250dcbc5d9a10f905086a3' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT28_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[29] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '53bbfafc96656c4ea84305e073db78df' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT29_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[30] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '3b2d2c88cd1abb096f7e1e4d7b17c178' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT30_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[31] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'b342de2fe295c801ed9894b3daea9d54' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT31_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[32] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '69434eac1ef026b409e0abf64ec2705c' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT32_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[33] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '6ccf7071c10987ccf66d00c6540d2f20' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT33_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[34] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'f4f64fbfe65e344e7cefd86ace190ad5' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT34_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[35] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '7b9b781cf5052c368071e3f885fdd6f7' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT35_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[36] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'c73e5ecdfb82b9e3e0b555d9d1cd336d' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT36_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[37] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '510e458e90437b9a99b9a631fd128b2f' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT37_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[38] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'ace0700c0e2a591fbf4c9e41758c5c7a' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT38_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[39] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'ecf928c94205c6492ce3eb8d026a50f7' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT39_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[40] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     'cdbc38c74fedf9910eefcecef958c1c9' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT40_MD5';
  END IF;
  IF md5(coalesce((SELECT m.statements[41] FROM supabase_migrations.schema_migrations m WHERE m.version = '20261120180000'), '')) IS DISTINCT FROM
     '7bfbd5f4da5c79b5480cb25011c6bfbf' THEN
    RAISE EXCEPTION 'HOLD_PREDECESSOR_HISTORY_STMT41_MD5';
  END IF;
END $$;


DO $$
DECLARE v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
BEGIN
  IF v_phase NOT IN ('AFTER_P1', 'AFTER_P2') THEN RETURN; END IF;

  IF to_regclass('public.m55_r8_creator_tax_profiles_v1') IS NULL THEN RAISE EXCEPTION 'HOLD_P1_TABLE_MISSING: public.m55_r8_creator_tax_profiles_v1'; END IF;
  IF NOT (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.m55_r8_creator_tax_profiles_v1'::regclass) THEN
    RAISE EXCEPTION 'HOLD_P1_RLS_DISABLED: public.m55_r8_creator_tax_profiles_v1';
  END IF;

  IF has_table_privilege('public', 'public.m55_r8_creator_tax_profiles_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=public priv=SELECT';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_creator_tax_profiles_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=public priv=INSERT';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_creator_tax_profiles_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=public priv=UPDATE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_creator_tax_profiles_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=public priv=DELETE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_creator_tax_profiles_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=public priv=TRUNCATE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_creator_tax_profiles_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=public priv=REFERENCES';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_creator_tax_profiles_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=public priv=TRIGGER';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_creator_tax_profiles_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=anon priv=SELECT';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_creator_tax_profiles_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=anon priv=INSERT';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_creator_tax_profiles_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=anon priv=UPDATE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_creator_tax_profiles_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=anon priv=DELETE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_creator_tax_profiles_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=anon priv=TRUNCATE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_creator_tax_profiles_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=anon priv=REFERENCES';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_creator_tax_profiles_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=anon priv=TRIGGER';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_creator_tax_profiles_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=authenticated priv=SELECT';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_creator_tax_profiles_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=authenticated priv=INSERT';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_creator_tax_profiles_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=authenticated priv=UPDATE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_creator_tax_profiles_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=authenticated priv=DELETE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_creator_tax_profiles_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=authenticated priv=TRUNCATE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_creator_tax_profiles_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=authenticated priv=REFERENCES';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_creator_tax_profiles_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_creator_tax_profiles_v1 role=authenticated priv=TRIGGER';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM pg_class c
      CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
     WHERE c.oid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
       AND (
         a.grantee = 0
         OR a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'anon')
         OR a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'authenticated')
       )
  ) THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_ACL_ROW: public.m55_r8_creator_tax_profiles_v1';
  END IF;
  IF NOT (has_table_privilege('service_role', 'public.m55_r8_creator_tax_profiles_v1', 'SELECT') AND has_table_privilege('service_role', 'public.m55_r8_creator_tax_profiles_v1', 'INSERT') AND has_table_privilege('service_role', 'public.m55_r8_creator_tax_profiles_v1', 'UPDATE') AND has_table_privilege('service_role', 'public.m55_r8_creator_tax_profiles_v1', 'DELETE') AND has_table_privilege('service_role', 'public.m55_r8_creator_tax_profiles_v1', 'TRUNCATE') AND has_table_privilege('service_role', 'public.m55_r8_creator_tax_profiles_v1', 'REFERENCES') AND has_table_privilege('service_role', 'public.m55_r8_creator_tax_profiles_v1', 'TRIGGER')) THEN
    RAISE EXCEPTION 'HOLD_TABLE_SERVICE_ROLE_GRANT_ALL_INCOMPLETE: public.m55_r8_creator_tax_profiles_v1';
  END IF;
  IF (
    SELECT count(*) FROM pg_class c
      CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
     WHERE c.oid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
       AND a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'service_role')
       AND a.privilege_type = ANY (ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']::text[])
  ) < 7 THEN
    RAISE EXCEPTION 'HOLD_TABLE_SERVICE_ROLE_ACL_GRANT_ALL_ROWS: public.m55_r8_creator_tax_profiles_v1';
  END IF;
  IF to_regclass('public.m55_r8_stripe_connected_accounts_v1') IS NULL THEN RAISE EXCEPTION 'HOLD_P1_TABLE_MISSING: public.m55_r8_stripe_connected_accounts_v1'; END IF;
  IF NOT (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass) THEN
    RAISE EXCEPTION 'HOLD_P1_RLS_DISABLED: public.m55_r8_stripe_connected_accounts_v1';
  END IF;

  IF has_table_privilege('public', 'public.m55_r8_stripe_connected_accounts_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=public priv=SELECT';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_stripe_connected_accounts_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=public priv=INSERT';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_stripe_connected_accounts_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=public priv=UPDATE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_stripe_connected_accounts_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=public priv=DELETE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_stripe_connected_accounts_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=public priv=TRUNCATE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_stripe_connected_accounts_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=public priv=REFERENCES';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_stripe_connected_accounts_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=public priv=TRIGGER';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_stripe_connected_accounts_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=anon priv=SELECT';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_stripe_connected_accounts_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=anon priv=INSERT';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_stripe_connected_accounts_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=anon priv=UPDATE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_stripe_connected_accounts_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=anon priv=DELETE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_stripe_connected_accounts_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=anon priv=TRUNCATE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_stripe_connected_accounts_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=anon priv=REFERENCES';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_stripe_connected_accounts_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=anon priv=TRIGGER';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_stripe_connected_accounts_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=authenticated priv=SELECT';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_stripe_connected_accounts_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=authenticated priv=INSERT';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_stripe_connected_accounts_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=authenticated priv=UPDATE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_stripe_connected_accounts_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=authenticated priv=DELETE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_stripe_connected_accounts_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=authenticated priv=TRUNCATE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_stripe_connected_accounts_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=authenticated priv=REFERENCES';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_stripe_connected_accounts_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=authenticated priv=TRIGGER';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM pg_class c
      CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
     WHERE c.oid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND (
         a.grantee = 0
         OR a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'anon')
         OR a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'authenticated')
       )
  ) THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_ACL_ROW: public.m55_r8_stripe_connected_accounts_v1';
  END IF;
  IF NOT (has_table_privilege('service_role', 'public.m55_r8_stripe_connected_accounts_v1', 'SELECT') AND has_table_privilege('service_role', 'public.m55_r8_stripe_connected_accounts_v1', 'INSERT') AND has_table_privilege('service_role', 'public.m55_r8_stripe_connected_accounts_v1', 'UPDATE') AND has_table_privilege('service_role', 'public.m55_r8_stripe_connected_accounts_v1', 'DELETE') AND has_table_privilege('service_role', 'public.m55_r8_stripe_connected_accounts_v1', 'TRUNCATE') AND has_table_privilege('service_role', 'public.m55_r8_stripe_connected_accounts_v1', 'REFERENCES') AND has_table_privilege('service_role', 'public.m55_r8_stripe_connected_accounts_v1', 'TRIGGER')) THEN
    RAISE EXCEPTION 'HOLD_TABLE_SERVICE_ROLE_GRANT_ALL_INCOMPLETE: public.m55_r8_stripe_connected_accounts_v1';
  END IF;
  IF (
    SELECT count(*) FROM pg_class c
      CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
     WHERE c.oid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'service_role')
       AND a.privilege_type = ANY (ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']::text[])
  ) < 7 THEN
    RAISE EXCEPTION 'HOLD_TABLE_SERVICE_ROLE_ACL_GRANT_ALL_ROWS: public.m55_r8_stripe_connected_accounts_v1';
  END IF;
  IF to_regclass('public.m55_r8_provider_onboarding_sessions_v1') IS NULL THEN RAISE EXCEPTION 'HOLD_P1_TABLE_MISSING: public.m55_r8_provider_onboarding_sessions_v1'; END IF;
  IF NOT (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass) THEN
    RAISE EXCEPTION 'HOLD_P1_RLS_DISABLED: public.m55_r8_provider_onboarding_sessions_v1';
  END IF;

  IF has_table_privilege('public', 'public.m55_r8_provider_onboarding_sessions_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=public priv=SELECT';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_onboarding_sessions_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=public priv=INSERT';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_onboarding_sessions_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=public priv=UPDATE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_onboarding_sessions_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=public priv=DELETE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_onboarding_sessions_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=public priv=TRUNCATE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_onboarding_sessions_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=public priv=REFERENCES';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_onboarding_sessions_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=public priv=TRIGGER';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_onboarding_sessions_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=anon priv=SELECT';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_onboarding_sessions_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=anon priv=INSERT';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_onboarding_sessions_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=anon priv=UPDATE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_onboarding_sessions_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=anon priv=DELETE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_onboarding_sessions_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=anon priv=TRUNCATE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_onboarding_sessions_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=anon priv=REFERENCES';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_onboarding_sessions_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=anon priv=TRIGGER';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_onboarding_sessions_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=authenticated priv=SELECT';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_onboarding_sessions_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=authenticated priv=INSERT';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_onboarding_sessions_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=authenticated priv=UPDATE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_onboarding_sessions_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=authenticated priv=DELETE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_onboarding_sessions_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=authenticated priv=TRUNCATE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_onboarding_sessions_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=authenticated priv=REFERENCES';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_onboarding_sessions_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_sessions_v1 role=authenticated priv=TRIGGER';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM pg_class c
      CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
     WHERE c.oid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass
       AND (
         a.grantee = 0
         OR a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'anon')
         OR a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'authenticated')
       )
  ) THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_ACL_ROW: public.m55_r8_provider_onboarding_sessions_v1';
  END IF;
  IF NOT (has_table_privilege('service_role', 'public.m55_r8_provider_onboarding_sessions_v1', 'SELECT') AND has_table_privilege('service_role', 'public.m55_r8_provider_onboarding_sessions_v1', 'INSERT') AND has_table_privilege('service_role', 'public.m55_r8_provider_onboarding_sessions_v1', 'UPDATE') AND has_table_privilege('service_role', 'public.m55_r8_provider_onboarding_sessions_v1', 'DELETE') AND has_table_privilege('service_role', 'public.m55_r8_provider_onboarding_sessions_v1', 'TRUNCATE') AND has_table_privilege('service_role', 'public.m55_r8_provider_onboarding_sessions_v1', 'REFERENCES') AND has_table_privilege('service_role', 'public.m55_r8_provider_onboarding_sessions_v1', 'TRIGGER')) THEN
    RAISE EXCEPTION 'HOLD_TABLE_SERVICE_ROLE_GRANT_ALL_INCOMPLETE: public.m55_r8_provider_onboarding_sessions_v1';
  END IF;
  IF (
    SELECT count(*) FROM pg_class c
      CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
     WHERE c.oid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass
       AND a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'service_role')
       AND a.privilege_type = ANY (ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']::text[])
  ) < 7 THEN
    RAISE EXCEPTION 'HOLD_TABLE_SERVICE_ROLE_ACL_GRANT_ALL_ROWS: public.m55_r8_provider_onboarding_sessions_v1';
  END IF;
  IF to_regclass('public.m55_r8_provider_onboarding_events_v1') IS NULL THEN RAISE EXCEPTION 'HOLD_P1_TABLE_MISSING: public.m55_r8_provider_onboarding_events_v1'; END IF;
  IF NOT (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.m55_r8_provider_onboarding_events_v1'::regclass) THEN
    RAISE EXCEPTION 'HOLD_P1_RLS_DISABLED: public.m55_r8_provider_onboarding_events_v1';
  END IF;

  IF has_table_privilege('public', 'public.m55_r8_provider_onboarding_events_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=public priv=SELECT';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_onboarding_events_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=public priv=INSERT';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_onboarding_events_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=public priv=UPDATE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_onboarding_events_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=public priv=DELETE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_onboarding_events_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=public priv=TRUNCATE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_onboarding_events_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=public priv=REFERENCES';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_onboarding_events_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=public priv=TRIGGER';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_onboarding_events_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=anon priv=SELECT';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_onboarding_events_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=anon priv=INSERT';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_onboarding_events_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=anon priv=UPDATE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_onboarding_events_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=anon priv=DELETE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_onboarding_events_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=anon priv=TRUNCATE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_onboarding_events_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=anon priv=REFERENCES';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_onboarding_events_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=anon priv=TRIGGER';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_onboarding_events_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=authenticated priv=SELECT';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_onboarding_events_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=authenticated priv=INSERT';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_onboarding_events_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=authenticated priv=UPDATE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_onboarding_events_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=authenticated priv=DELETE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_onboarding_events_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=authenticated priv=TRUNCATE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_onboarding_events_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=authenticated priv=REFERENCES';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_onboarding_events_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_onboarding_events_v1 role=authenticated priv=TRIGGER';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM pg_class c
      CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
     WHERE c.oid = 'public.m55_r8_provider_onboarding_events_v1'::regclass
       AND (
         a.grantee = 0
         OR a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'anon')
         OR a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'authenticated')
       )
  ) THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_ACL_ROW: public.m55_r8_provider_onboarding_events_v1';
  END IF;
  IF NOT (has_table_privilege('service_role', 'public.m55_r8_provider_onboarding_events_v1', 'SELECT') AND has_table_privilege('service_role', 'public.m55_r8_provider_onboarding_events_v1', 'INSERT') AND has_table_privilege('service_role', 'public.m55_r8_provider_onboarding_events_v1', 'UPDATE') AND has_table_privilege('service_role', 'public.m55_r8_provider_onboarding_events_v1', 'DELETE') AND has_table_privilege('service_role', 'public.m55_r8_provider_onboarding_events_v1', 'TRUNCATE') AND has_table_privilege('service_role', 'public.m55_r8_provider_onboarding_events_v1', 'REFERENCES') AND has_table_privilege('service_role', 'public.m55_r8_provider_onboarding_events_v1', 'TRIGGER')) THEN
    RAISE EXCEPTION 'HOLD_TABLE_SERVICE_ROLE_GRANT_ALL_INCOMPLETE: public.m55_r8_provider_onboarding_events_v1';
  END IF;
  IF (
    SELECT count(*) FROM pg_class c
      CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
     WHERE c.oid = 'public.m55_r8_provider_onboarding_events_v1'::regclass
       AND a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'service_role')
       AND a.privilege_type = ANY (ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']::text[])
  ) < 7 THEN
    RAISE EXCEPTION 'HOLD_TABLE_SERVICE_ROLE_ACL_GRANT_ALL_ROWS: public.m55_r8_provider_onboarding_events_v1';
  END IF;

  IF (SELECT count(*) FROM pg_attribute a
       WHERE a.attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND a.attnum > 0 AND NOT a.attisdropped) <> 12 THEN
    RAISE EXCEPTION 'HOLD_P1_TAX_COLUMN_COUNT: public.m55_r8_creator_tax_profiles_v1';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
       AND a.attname = 'creator_economic_identity_id' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'uuid'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_creator_tax_profiles_v1.creator_economic_identity_id'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
       AND a.attname = 'schema_version' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_creator_tax_profiles_v1.schema_version'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
       AND a.attname = 'tax_residency' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_creator_tax_profiles_v1.tax_residency'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
       AND a.attname = 'payee_type' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_creator_tax_profiles_v1.payee_type'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
       AND a.attname = 'invoice_registration_status' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_creator_tax_profiles_v1.invoice_registration_status'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
       AND a.attname = 'invoice_registration_number' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_creator_tax_profiles_v1.invoice_registration_number'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
       AND a.attname = 'withholding_classification' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_creator_tax_profiles_v1.withholding_classification'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
       AND a.attname = 'tax_profile_effective_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_creator_tax_profiles_v1.tax_profile_effective_at'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
       AND a.attname = 'v1_japan_resident_attested' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'boolean'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_creator_tax_profiles_v1.v1_japan_resident_attested'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
       AND a.attname = 'v1_age_18_plus_attested' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'boolean'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_creator_tax_profiles_v1.v1_age_18_plus_attested'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
       AND a.attname = 'created_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_creator_tax_profiles_v1.created_at'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
       AND a.attname = 'updated_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_creator_tax_profiles_v1.updated_at'; END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND attname = 'schema_version')) IS DISTINCT FROM '''2026-10-29-v1''::text' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_creator_tax_profiles_v1.schema_version';
  END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND attname = 'v1_japan_resident_attested')) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_creator_tax_profiles_v1.v1_japan_resident_attested';
  END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND attname = 'v1_age_18_plus_attested')) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_creator_tax_profiles_v1.v1_age_18_plus_attested';
  END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND attname = 'created_at')) IS DISTINCT FROM 'now()' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_creator_tax_profiles_v1.created_at';
  END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND attname = 'updated_at')) IS DISTINCT FROM 'now()' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_creator_tax_profiles_v1.updated_at';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_attrdef d
      JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
     WHERE a.attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND a.attname = 'creator_economic_identity_id'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_UNEXPECTED: public.m55_r8_creator_tax_profiles_v1.creator_economic_identity_id'; END IF;

  IF EXISTS (
    SELECT 1 FROM pg_attrdef d
      JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
     WHERE a.attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND a.attname = 'tax_residency'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_UNEXPECTED: public.m55_r8_creator_tax_profiles_v1.tax_residency'; END IF;

  IF EXISTS (
    SELECT 1 FROM pg_attrdef d
      JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
     WHERE a.attrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND a.attname = 'invoice_registration_number'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_UNEXPECTED: public.m55_r8_creator_tax_profiles_v1.invoice_registration_number'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND c.contype = 'p'
       AND pg_get_constraintdef(c.oid) LIKE '%PRIMARY KEY (creator_economic_identity_id)%'
  ) THEN RAISE EXCEPTION 'HOLD_P1_TAX_PK'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND c.contype = 'f'
       AND c.confrelid = 'public.m55_creator_profiles'::regclass
       AND c.confdeltype = 'r'
       AND pg_get_constraintdef(c.oid) LIKE '%(creator_economic_identity_id)%'
       AND pg_get_constraintdef(c.oid) LIKE '%economic_identity_id%'
  ) THEN RAISE EXCEPTION 'HOLD_P1_TAX_FK'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND c.contype = 'c'
       AND btrim(regexp_replace(pg_get_constraintdef(c.oid), '\s+', ' ', 'g')) = 'CHECK ((schema_version = ''2026-10-29-v1''::text))'
  ) THEN RAISE EXCEPTION 'HOLD_P1_TAX_CHECK_CONTRACT'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND c.contype = 'c'
       AND btrim(regexp_replace(pg_get_constraintdef(c.oid), '\s+', ' ', 'g')) = 'CHECK ((tax_residency = ''JAPAN_RESIDENT''::text))'
  ) THEN RAISE EXCEPTION 'HOLD_P1_TAX_CHECK_CONTRACT'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND c.contype = 'c'
       AND btrim(regexp_replace(pg_get_constraintdef(c.oid), '\s+', ' ', 'g')) = 'CHECK ((payee_type = ANY (ARRAY[''INDIVIDUAL''::text, ''CORPORATION''::text])))'
  ) THEN RAISE EXCEPTION 'HOLD_P1_TAX_CHECK_CONTRACT'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND c.contype = 'c'
       AND btrim(regexp_replace(pg_get_constraintdef(c.oid), '\s+', ' ', 'g')) = 'CHECK ((invoice_registration_status = ANY (ARRAY[''NOT_REGISTERED''::text, ''REGISTERED''::text, ''NOT_APPLICABLE''::text])))'
  ) THEN RAISE EXCEPTION 'HOLD_P1_TAX_CHECK_CONTRACT'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND c.contype = 'c'
       AND btrim(regexp_replace(pg_get_constraintdef(c.oid), '\s+', ' ', 'g')) = 'CHECK ((withholding_classification = ''ORDINARY_JP_AFFILIATE_V1_ZERO''::text))'
  ) THEN RAISE EXCEPTION 'HOLD_P1_TAX_CHECK_CONTRACT'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND c.contype = 'c'
       AND btrim(regexp_replace(pg_get_constraintdef(c.oid), '\s+', ' ', 'g')) = 'CHECK ((((invoice_registration_status = ''REGISTERED''::text) AND (invoice_registration_number IS NOT NULL)) OR ((invoice_registration_status <> ''REGISTERED''::text) AND (invoice_registration_number IS NULL))))'
  ) THEN RAISE EXCEPTION 'HOLD_P1_TAX_CHECK_CONTRACT'; END IF;
  IF (SELECT count(*) FROM pg_constraint c
       WHERE c.conrelid = 'public.m55_r8_creator_tax_profiles_v1'::regclass AND c.contype = 'c') <> 6 THEN
    RAISE EXCEPTION 'HOLD_P1_TAX_CHECK_CONTRACT';
  END IF;
  IF v_phase = 'AFTER_P1' THEN

  IF (SELECT count(*) FROM pg_attribute a
       WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND a.attnum > 0 AND NOT a.attisdropped) <> 12 THEN
    RAISE EXCEPTION 'HOLD_P1_STRIPE_COLUMN_COUNT: public.m55_r8_stripe_connected_accounts_v1';
  END IF;
  ELSE

  IF (SELECT count(*) FROM pg_attribute a
       WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND a.attnum > 0 AND NOT a.attisdropped) <> 15 THEN
    RAISE EXCEPTION 'HOLD_P2_STRIPE_COLUMN_COUNT: public.m55_r8_stripe_connected_accounts_v1';
  END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.attname = 'id' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'uuid'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.id'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.attname = 'creator_economic_identity_id' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'uuid'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.creator_economic_identity_id'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.attname = 'stripe_account_id' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.stripe_account_id'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.attname = 'link_state' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.link_state'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.attname = 'create_idempotency_key' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.create_idempotency_key'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.attname = 'last_onboarding_session_id' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'uuid'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.last_onboarding_session_id'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.attname = 'last_onboarding_url_issued_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.last_onboarding_url_issued_at'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.attname = 'last_provider_snapshot' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'jsonb'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.last_provider_snapshot'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.attname = 'last_synced_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.last_synced_at'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.attname = 'last_error_code' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.last_error_code'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.attname = 'created_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.created_at'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.attname = 'updated_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.updated_at'; END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND attname = 'id')) IS DISTINCT FROM 'gen_random_uuid()' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.id';
  END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND attname = 'link_state')) IS DISTINCT FROM '''NOT_STARTED''::text' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.link_state';
  END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND attname = 'created_at')) IS DISTINCT FROM 'now()' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.created_at';
  END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND attname = 'updated_at')) IS DISTINCT FROM 'now()' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.updated_at';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_attrdef d
      JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND a.attname = 'creator_economic_identity_id'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_UNEXPECTED: public.m55_r8_stripe_connected_accounts_v1.creator_economic_identity_id'; END IF;

  IF EXISTS (
    SELECT 1 FROM pg_attrdef d
      JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND a.attname = 'stripe_account_id'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_UNEXPECTED: public.m55_r8_stripe_connected_accounts_v1.stripe_account_id'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND c.contype = 'p'
       AND pg_get_constraintdef(c.oid) LIKE '%PRIMARY KEY (id)%'
  ) THEN RAISE EXCEPTION 'HOLD_P1_STRIPE_PK'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND c.contype = 'f'
       AND c.confrelid = 'public.m55_creator_profiles'::regclass
       AND c.confdeltype = 'r'
       AND pg_get_constraintdef(c.oid) LIKE '%(creator_economic_identity_id)%'
       AND pg_get_constraintdef(c.oid) LIKE '%economic_identity_id%'
  ) THEN RAISE EXCEPTION 'HOLD_P1_STRIPE_FK'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND c.contype = 'u'
       AND c.conname = 'm55_r8_stripe_create_idempotency_unique'
       AND pg_get_constraintdef(c.oid) LIKE '%UNIQUE (create_idempotency_key)%'
  ) THEN RAISE EXCEPTION 'HOLD_P1_STRIPE_CREATE_IDEMPOTENCY_UNIQUE'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND c.contype = 'u'
       
       AND pg_get_constraintdef(c.oid) LIKE '%UNIQUE (creator_economic_identity_id)%'
  ) THEN RAISE EXCEPTION 'HOLD_P1_STRIPE_ECONOMIC_UNIQUE'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND c.contype = 'u'
       
       AND pg_get_constraintdef(c.oid) LIKE '%UNIQUE (stripe_account_id)%'
  ) THEN RAISE EXCEPTION 'HOLD_P1_STRIPE_ACCOUNT_ID_UNIQUE'; END IF;
  IF v_phase = 'AFTER_P1' THEN

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND c.contype = 'c'
       AND btrim(regexp_replace(pg_get_constraintdef(c.oid), '\s+', ' ', 'g')) = 'CHECK ((link_state = ANY (ARRAY[''NOT_STARTED''::text, ''ACCOUNT_STUB''::text, ''ONBOARDING_LINK_ISSUED''::text, ''PROVIDER_DETAILS_SUBMITTED''::text, ''PAYOUTS_CAPABILITY_ACTIVE''::text, ''BLOCKED''::text, ''ERROR''::text])))'
  ) THEN RAISE EXCEPTION 'HOLD_P1_STRIPE_LINK_STATE_CHECK'; END IF;
  IF (SELECT count(*) FROM pg_constraint c
       WHERE c.conrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND c.contype = 'c') <> 1 THEN
    RAISE EXCEPTION 'HOLD_P1_STRIPE_LINK_STATE_CHECK';
  END IF;
  ELSE

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND c.contype = 'c'
       AND btrim(regexp_replace(pg_get_constraintdef(c.oid), '\s+', ' ', 'g')) = 'CHECK ((link_state = ANY (ARRAY[''NOT_STARTED''::text, ''ACCOUNT_STUB''::text, ''ONBOARDING_LINK_ISSUED''::text, ''PROVIDER_DETAILS_SUBMITTED''::text, ''PAYOUTS_CAPABILITY_ACTIVE''::text, ''BLOCKED''::text, ''ERROR''::text])))'
  ) THEN RAISE EXCEPTION 'HOLD_P2_STRIPE_CHECK_CONTRACT'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND c.contype = 'c'
       AND btrim(regexp_replace(pg_get_constraintdef(c.oid), '\s+', ' ', 'g')) = 'CHECK ((provider_sync_fence_generation >= 0))'
  ) THEN RAISE EXCEPTION 'HOLD_P2_STRIPE_CHECK_CONTRACT'; END IF;
  IF (SELECT count(*) FROM pg_constraint c
       WHERE c.conrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND c.contype = 'c') <> 2 THEN
    RAISE EXCEPTION 'HOLD_P2_STRIPE_CHECK_CONTRACT';
  END IF;
  END IF;

  IF (SELECT count(*) FROM pg_attribute a
       WHERE a.attrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass AND a.attnum > 0 AND NOT a.attisdropped) <> 8 THEN
    RAISE EXCEPTION 'HOLD_P1_SESSION_COLUMN_COUNT: public.m55_r8_provider_onboarding_sessions_v1';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass
       AND a.attname = 'id' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'uuid'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_onboarding_sessions_v1.id'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass
       AND a.attname = 'creator_economic_identity_id' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'uuid'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_onboarding_sessions_v1.creator_economic_identity_id'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass
       AND a.attname = 'client_idempotency_key' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_onboarding_sessions_v1.client_idempotency_key'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass
       AND a.attname = 'status' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_onboarding_sessions_v1.status'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass
       AND a.attname = 'return_path' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_onboarding_sessions_v1.return_path'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass
       AND a.attname = 'expires_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_onboarding_sessions_v1.expires_at'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass
       AND a.attname = 'completed_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_onboarding_sessions_v1.completed_at'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass
       AND a.attname = 'created_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_onboarding_sessions_v1.created_at'; END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass AND attname = 'id')) IS DISTINCT FROM 'gen_random_uuid()' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_provider_onboarding_sessions_v1.id';
  END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass AND attname = 'status')) IS DISTINCT FROM '''PENDING''::text' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_provider_onboarding_sessions_v1.status';
  END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass AND attname = 'created_at')) IS DISTINCT FROM 'now()' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_provider_onboarding_sessions_v1.created_at';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_attrdef d
      JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
     WHERE a.attrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass AND a.attname = 'client_idempotency_key'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_UNEXPECTED: public.m55_r8_provider_onboarding_sessions_v1.client_idempotency_key'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass AND c.contype = 'p'
       AND pg_get_constraintdef(c.oid) LIKE '%PRIMARY KEY (id)%'
  ) THEN RAISE EXCEPTION 'HOLD_P1_SESSION_PK'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass AND c.contype = 'f'
       AND c.confrelid = 'public.m55_creator_profiles'::regclass
       AND c.confdeltype = 'r'
       AND pg_get_constraintdef(c.oid) LIKE '%(creator_economic_identity_id)%'
       AND pg_get_constraintdef(c.oid) LIKE '%economic_identity_id%'
  ) THEN RAISE EXCEPTION 'HOLD_P1_SESSION_FK'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass AND c.contype = 'u'
       AND c.conname = 'm55_r8_onboarding_session_idempotency'
       AND pg_get_constraintdef(c.oid) LIKE '%UNIQUE (creator_economic_identity_id, client_idempotency_key)%'
  ) THEN RAISE EXCEPTION 'HOLD_P1_SESSION_SCOPED_UNIQUE'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass AND c.contype = 'c'
       AND btrim(regexp_replace(pg_get_constraintdef(c.oid), '\s+', ' ', 'g')) = 'CHECK ((status = ANY (ARRAY[''PENDING''::text, ''COMPLETED''::text, ''EXPIRED''::text, ''FAILED''::text])))'
  ) THEN RAISE EXCEPTION 'HOLD_P1_SESSION_STATUS_CHECK'; END IF;
  IF (SELECT count(*) FROM pg_constraint c
       WHERE c.conrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass AND c.contype = 'c') <> 1 THEN
    RAISE EXCEPTION 'HOLD_P1_SESSION_STATUS_CHECK';
  END IF;

  IF (SELECT count(*) FROM pg_constraint c
       WHERE c.conrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass AND c.contype = 'c') <> 0 THEN
    RAISE EXCEPTION 'HOLD_P1_EVENTS_CHECK_CONTRACT';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM pg_class ic
      JOIN pg_namespace n ON n.oid = ic.relnamespace
      JOIN pg_index i ON i.indexrelid = ic.oid
     WHERE n.nspname = 'public'
       AND ic.relname = 'm55_r8_onboarding_sessions_economic_idx'
       AND i.indrelid = 'public.m55_r8_provider_onboarding_sessions_v1'::regclass
       AND i.indisunique = false
       AND i.indnkeyatts = 2
       AND pg_get_indexdef(i.indexrelid, 1, true) = 'creator_economic_identity_id' AND ((i.indoption[0] & 1) = 0)
       AND pg_get_indexdef(i.indexrelid, 2, true) = 'created_at' AND ((i.indoption[1] & 1) = 1)
       AND i.indpred IS NULL
  ) THEN RAISE EXCEPTION 'HOLD_P1_SESSIONS_ECONOMIC_IDX'; END IF;

  IF (SELECT count(*) FROM pg_attribute a
       WHERE a.attrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass AND a.attnum > 0 AND NOT a.attisdropped) <> 6 THEN
    RAISE EXCEPTION 'HOLD_P1_EVENTS_COLUMN_COUNT: public.m55_r8_provider_onboarding_events_v1';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass
       AND a.attname = 'id' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'uuid'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_onboarding_events_v1.id'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass
       AND a.attname = 'creator_economic_identity_id' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'uuid'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_onboarding_events_v1.creator_economic_identity_id'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass
       AND a.attname = 'event_type' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_onboarding_events_v1.event_type'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass
       AND a.attname = 'idempotency_key' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_onboarding_events_v1.idempotency_key'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass
       AND a.attname = 'payload_redacted' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'jsonb'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_onboarding_events_v1.payload_redacted'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass
       AND a.attname = 'created_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_onboarding_events_v1.created_at'; END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass AND attname = 'id')) IS DISTINCT FROM 'gen_random_uuid()' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_provider_onboarding_events_v1.id';
  END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass AND attname = 'payload_redacted')) IS DISTINCT FROM '''{}''::jsonb' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_provider_onboarding_events_v1.payload_redacted';
  END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass AND attname = 'created_at')) IS DISTINCT FROM 'now()' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_provider_onboarding_events_v1.created_at';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass AND c.contype = 'p'
       AND pg_get_constraintdef(c.oid) LIKE '%PRIMARY KEY (id)%'
  ) THEN RAISE EXCEPTION 'HOLD_P1_EVENTS_PK'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass AND c.contype = 'f'
       AND c.confrelid = 'public.m55_creator_profiles'::regclass
       AND c.confdeltype = 'r'
       AND pg_get_constraintdef(c.oid) LIKE '%(creator_economic_identity_id)%'
       AND pg_get_constraintdef(c.oid) LIKE '%economic_identity_id%'
  ) THEN RAISE EXCEPTION 'HOLD_P1_EVENTS_FK'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_provider_onboarding_events_v1'::regclass AND c.contype = 'u'
       
       AND pg_get_constraintdef(c.oid) LIKE '%UNIQUE (idempotency_key)%'
  ) THEN RAISE EXCEPTION 'HOLD_P1_EVENTS_IDEMPOTENCY_UNIQUE'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname = 'm55_r8_reject_provider_onboarding_event_mutation_v1'
       AND pg_get_function_result(p.oid) = 'trigger'
  ) THEN RAISE EXCEPTION 'HOLD_P1_APPEND_ONLY_FUNCTION'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname = 'm55_r8_provider_onboarding_events_v1'
       AND t.tgname = 'm55_r8_provider_onboarding_events_immutable'
       AND NOT t.tgisinternal
       AND t.tgenabled = 'O'
       AND t.tgtype = 27
       AND (t.tgtype::int & 1) = 1
       AND (t.tgtype::int & 2) = 2
       AND (t.tgtype::int & 4) = 0
       AND (t.tgtype::int & 8) = 8
       AND (t.tgtype::int & 16) = 16
       AND (t.tgtype::int & 32) = 0
       AND t.tgfoid = to_regprocedure('public.m55_r8_reject_provider_onboarding_event_mutation_v1()')
  ) THEN RAISE EXCEPTION 'HOLD_P1_APPEND_ONLY_TRIGGER_BINDING'; END IF;
END $$;

DO $$
DECLARE v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF to_regclass('public.m55_r8_provider_snapshot_sync_operations_v1') IS NULL THEN RAISE EXCEPTION 'HOLD_P2_OPERATIONS_TABLE_MISSING'; END IF;
  IF NOT (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass) THEN
    RAISE EXCEPTION 'HOLD_P2_OPERATIONS_RLS_DISABLED';
  END IF;

  IF has_table_privilege('public', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=public priv=SELECT';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=public priv=INSERT';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=public priv=UPDATE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=public priv=DELETE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=public priv=TRUNCATE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=public priv=REFERENCES';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=public priv=TRIGGER';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=anon priv=SELECT';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=anon priv=INSERT';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=anon priv=UPDATE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=anon priv=DELETE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=anon priv=TRUNCATE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=anon priv=REFERENCES';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=anon priv=TRIGGER';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=authenticated priv=SELECT';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=authenticated priv=INSERT';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=authenticated priv=UPDATE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=authenticated priv=DELETE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=authenticated priv=TRUNCATE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=authenticated priv=REFERENCES';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_provider_snapshot_sync_operations_v1 role=authenticated priv=TRIGGER';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM pg_class c
      CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
     WHERE c.oid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND (
         a.grantee = 0
         OR a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'anon')
         OR a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'authenticated')
       )
  ) THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_ACL_ROW: public.m55_r8_provider_snapshot_sync_operations_v1';
  END IF;
  IF NOT (has_table_privilege('service_role', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'SELECT') AND has_table_privilege('service_role', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'INSERT') AND has_table_privilege('service_role', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'UPDATE') AND has_table_privilege('service_role', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'DELETE') AND has_table_privilege('service_role', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'TRUNCATE') AND has_table_privilege('service_role', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'REFERENCES') AND has_table_privilege('service_role', 'public.m55_r8_provider_snapshot_sync_operations_v1', 'TRIGGER')) THEN
    RAISE EXCEPTION 'HOLD_TABLE_SERVICE_ROLE_GRANT_ALL_INCOMPLETE: public.m55_r8_provider_snapshot_sync_operations_v1';
  END IF;
  IF (
    SELECT count(*) FROM pg_class c
      CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
     WHERE c.oid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'service_role')
       AND a.privilege_type = ANY (ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']::text[])
  ) < 7 THEN
    RAISE EXCEPTION 'HOLD_TABLE_SERVICE_ROLE_ACL_GRANT_ALL_ROWS: public.m55_r8_provider_snapshot_sync_operations_v1';
  END IF;

  IF (SELECT count(*) FROM pg_attribute a
       WHERE a.attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass AND a.attnum > 0 AND NOT a.attisdropped) <> 14 THEN
    RAISE EXCEPTION 'HOLD_P2_OPERATIONS_COLUMN_COUNT: public.m55_r8_provider_snapshot_sync_operations_v1';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND a.attname = 'id' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'uuid'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.id'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND a.attname = 'creator_economic_identity_id' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'uuid'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.creator_economic_identity_id'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND a.attname = 'stripe_account_id' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.stripe_account_id'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND a.attname = 'operation_kind' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.operation_kind'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND a.attname = 'idempotency_digest' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.idempotency_digest'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND a.attname = 'operation_generation' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'bigint'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.operation_generation'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND a.attname = 'status' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.status'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND a.attname = 'lease_expires_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.lease_expires_at'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND a.attname = 'reserved_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.reserved_at'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND a.attname = 'completed_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.completed_at'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND a.attname = 'outcome' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.outcome'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND a.attname = 'error_code' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'text'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.error_code'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND a.attname = 'observation_started_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.observation_started_at'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND a.attname = 'observation_completed_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.observation_completed_at'; END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass AND attname = 'id')) IS DISTINCT FROM 'gen_random_uuid()' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.id';
  END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass AND attname = 'status')) IS DISTINCT FROM '''PENDING''::text' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.status';
  END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass AND attname = 'reserved_at')) IS DISTINCT FROM 'now()' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_provider_snapshot_sync_operations_v1.reserved_at';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_attrdef d
      JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
     WHERE a.attrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass AND a.attname = 'operation_generation'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_UNEXPECTED: public.m55_r8_provider_snapshot_sync_operations_v1.operation_generation'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass AND c.contype = 'p'
       AND pg_get_constraintdef(c.oid) LIKE '%PRIMARY KEY (id)%'
  ) THEN RAISE EXCEPTION 'HOLD_P2_OPERATIONS_PK'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass AND c.contype = 'f'
       AND c.confrelid = 'public.m55_creator_profiles'::regclass
       AND c.confdeltype = 'r'
       AND pg_get_constraintdef(c.oid) LIKE '%(creator_economic_identity_id)%'
       AND pg_get_constraintdef(c.oid) LIKE '%economic_identity_id%'
  ) THEN RAISE EXCEPTION 'HOLD_P2_OPERATIONS_FK'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass AND c.contype = 'u'
       AND c.conname = 'm55_r8_provider_sync_scoped_idempotency'
       AND pg_get_constraintdef(c.oid) LIKE '%UNIQUE (creator_economic_identity_id, idempotency_digest)%'
  ) THEN RAISE EXCEPTION 'HOLD_P2_OPERATIONS_SCOPED_UNIQUE'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass AND c.contype = 'c'
       AND btrim(regexp_replace(pg_get_constraintdef(c.oid), '\s+', ' ', 'g')) = 'CHECK ((operation_kind = ANY (ARRAY[''CREATOR_POST''::text, ''WEBHOOK''::text, ''SESSION_RETURN''::text, ''CAPABILITY_DOWNGRADE''::text])))'
  ) THEN RAISE EXCEPTION 'HOLD_P2_OPERATIONS_CHECK_CONTRACT'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass AND c.contype = 'c'
       AND btrim(regexp_replace(pg_get_constraintdef(c.oid), '\s+', ' ', 'g')) = 'CHECK ((operation_generation > 0))'
  ) THEN RAISE EXCEPTION 'HOLD_P2_OPERATIONS_CHECK_CONTRACT'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass AND c.contype = 'c'
       AND btrim(regexp_replace(pg_get_constraintdef(c.oid), '\s+', ' ', 'g')) = 'CHECK ((status = ANY (ARRAY[''PENDING''::text, ''COMPLETED''::text, ''FAILED''::text])))'
  ) THEN RAISE EXCEPTION 'HOLD_P2_OPERATIONS_CHECK_CONTRACT'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass AND c.contype = 'c'
       AND btrim(regexp_replace(pg_get_constraintdef(c.oid), '\s+', ' ', 'g')) = 'CHECK (((outcome IS NULL) OR (outcome = ANY (ARRAY[''SYNCED''::text, ''NOOP_UNCHANGED''::text]))))'
  ) THEN RAISE EXCEPTION 'HOLD_P2_OPERATIONS_CHECK_CONTRACT'; END IF;
  IF (SELECT count(*) FROM pg_constraint c
       WHERE c.conrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass AND c.contype = 'c') <> 4 THEN
    RAISE EXCEPTION 'HOLD_P2_OPERATIONS_CHECK_CONTRACT';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM pg_class ic
      JOIN pg_namespace n ON n.oid = ic.relnamespace
      JOIN pg_index i ON i.indexrelid = ic.oid
     WHERE n.nspname = 'public'
       AND ic.relname = 'm55_r8_provider_sync_ops_economic_reserved_idx'
       AND i.indrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND i.indisunique = false
       AND i.indnkeyatts = 2
       AND pg_get_indexdef(i.indexrelid, 1, true) = 'creator_economic_identity_id' AND ((i.indoption[0] & 1) = 0)
       AND pg_get_indexdef(i.indexrelid, 2, true) = 'reserved_at' AND ((i.indoption[1] & 1) = 1)
       AND i.indpred IS NULL
  ) THEN RAISE EXCEPTION 'HOLD_P2_OPERATIONS_RESERVED_IDX'; END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM pg_class ic
      JOIN pg_namespace n ON n.oid = ic.relnamespace
      JOIN pg_index i ON i.indexrelid = ic.oid
     WHERE n.nspname = 'public'
       AND ic.relname = 'm55_r8_provider_sync_ops_economic_status_idx'
       AND i.indrelid = 'public.m55_r8_provider_snapshot_sync_operations_v1'::regclass
       AND i.indisunique = false
       AND i.indnkeyatts = 2
       AND pg_get_indexdef(i.indexrelid, 1, true) = 'creator_economic_identity_id' AND ((i.indoption[0] & 1) = 0)
       AND pg_get_indexdef(i.indexrelid, 2, true) = 'status' AND ((i.indoption[1] & 1) = 0)
       AND btrim(regexp_replace(pg_get_expr(i.indpred, i.indrelid), '\s+', ' ', 'g')) = '(status = ''PENDING''::text)'
       AND btrim(regexp_replace(pg_get_expr(i.indpred, i.indrelid), '\s+', ' ', 'g')) IS DISTINCT FROM '(status <> ''PENDING''::text)'
  ) THEN RAISE EXCEPTION 'HOLD_P2_OPERATIONS_ECONOMIC_STATUS_IDX'; END IF;

  IF has_table_privilege('public', 'public.m55_r8_stripe_connected_accounts_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=public priv=SELECT';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_stripe_connected_accounts_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=public priv=INSERT';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_stripe_connected_accounts_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=public priv=UPDATE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_stripe_connected_accounts_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=public priv=DELETE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_stripe_connected_accounts_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=public priv=TRUNCATE';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_stripe_connected_accounts_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=public priv=REFERENCES';
  END IF;
  IF has_table_privilege('public', 'public.m55_r8_stripe_connected_accounts_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=public priv=TRIGGER';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_stripe_connected_accounts_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=anon priv=SELECT';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_stripe_connected_accounts_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=anon priv=INSERT';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_stripe_connected_accounts_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=anon priv=UPDATE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_stripe_connected_accounts_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=anon priv=DELETE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_stripe_connected_accounts_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=anon priv=TRUNCATE';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_stripe_connected_accounts_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=anon priv=REFERENCES';
  END IF;
  IF has_table_privilege('anon', 'public.m55_r8_stripe_connected_accounts_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=anon priv=TRIGGER';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_stripe_connected_accounts_v1', 'SELECT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=authenticated priv=SELECT';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_stripe_connected_accounts_v1', 'INSERT') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=authenticated priv=INSERT';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_stripe_connected_accounts_v1', 'UPDATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=authenticated priv=UPDATE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_stripe_connected_accounts_v1', 'DELETE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=authenticated priv=DELETE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_stripe_connected_accounts_v1', 'TRUNCATE') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=authenticated priv=TRUNCATE';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_stripe_connected_accounts_v1', 'REFERENCES') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=authenticated priv=REFERENCES';
  END IF;
  IF has_table_privilege('authenticated', 'public.m55_r8_stripe_connected_accounts_v1', 'TRIGGER') THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_PRIV: public.m55_r8_stripe_connected_accounts_v1 role=authenticated priv=TRIGGER';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM pg_class c
      CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
     WHERE c.oid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND (
         a.grantee = 0
         OR a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'anon')
         OR a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'authenticated')
       )
  ) THEN
    RAISE EXCEPTION 'HOLD_TABLE_FORBIDDEN_ACL_ROW: public.m55_r8_stripe_connected_accounts_v1';
  END IF;
  IF NOT (has_table_privilege('service_role', 'public.m55_r8_stripe_connected_accounts_v1', 'SELECT') AND has_table_privilege('service_role', 'public.m55_r8_stripe_connected_accounts_v1', 'INSERT') AND has_table_privilege('service_role', 'public.m55_r8_stripe_connected_accounts_v1', 'UPDATE') AND has_table_privilege('service_role', 'public.m55_r8_stripe_connected_accounts_v1', 'DELETE') AND has_table_privilege('service_role', 'public.m55_r8_stripe_connected_accounts_v1', 'TRUNCATE') AND has_table_privilege('service_role', 'public.m55_r8_stripe_connected_accounts_v1', 'REFERENCES') AND has_table_privilege('service_role', 'public.m55_r8_stripe_connected_accounts_v1', 'TRIGGER')) THEN
    RAISE EXCEPTION 'HOLD_TABLE_SERVICE_ROLE_GRANT_ALL_INCOMPLETE: public.m55_r8_stripe_connected_accounts_v1';
  END IF;
  IF (
    SELECT count(*) FROM pg_class c
      CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
     WHERE c.oid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.grantee = (SELECT oid FROM pg_roles WHERE rolname = 'service_role')
       AND a.privilege_type = ANY (ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']::text[])
  ) < 7 THEN
    RAISE EXCEPTION 'HOLD_TABLE_SERVICE_ROLE_ACL_GRANT_ALL_ROWS: public.m55_r8_stripe_connected_accounts_v1';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.attname = 'provider_sync_fence_generation' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'bigint'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.provider_sync_fence_generation'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.attname = 'provider_capability_downgrade_active' AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'boolean'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.provider_capability_downgrade_active'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute a
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
       AND a.attname = 'provider_capability_transition_observed_at' AND a.attnum > 0 AND NOT a.attisdropped
       AND NOT a.attnotnull
       AND format_type(a.atttypid, a.atttypmod) = 'timestamp with time zone'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.provider_capability_transition_observed_at'; END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND attname = 'provider_sync_fence_generation')) IS DISTINCT FROM '0' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.provider_sync_fence_generation';
  END IF;

  IF (SELECT pg_get_expr(adbin, adrelid) FROM pg_attrdef
       WHERE adrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass
         AND adnum = (SELECT attnum FROM pg_attribute
           WHERE attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND attname = 'provider_capability_downgrade_active')) IS DISTINCT FROM 'false' THEN
    RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_MISMATCH: public.m55_r8_stripe_connected_accounts_v1.provider_capability_downgrade_active';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_attrdef d
      JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
     WHERE a.attrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND a.attname = 'provider_capability_transition_observed_at'
  ) THEN RAISE EXCEPTION 'HOLD_COLUMN_DEFAULT_UNEXPECTED: public.m55_r8_stripe_connected_accounts_v1.provider_capability_transition_observed_at'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
     WHERE c.conrelid = 'public.m55_r8_stripe_connected_accounts_v1'::regclass AND c.contype = 'c'
       AND btrim(regexp_replace(pg_get_constraintdef(c.oid), '\s+', ' ', 'g')) = 'CHECK ((provider_sync_fence_generation >= 0))'
  ) THEN RAISE EXCEPTION 'HOLD_P2_STRIPE_FENCE_CHECK'; END IF;
  IF to_regprocedure('public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text)') IS NOT NULL THEN
    RAISE EXCEPTION 'HOLD_LEGACY_WEBHOOK_SIGNATURE_PRESENT';
  END IF;
  IF to_regprocedure('extensions.digest(bytea, text)') IS NULL THEN
    RAISE EXCEPTION 'HOLD_EXTENSIONS_DIGEST_MISSING';
  END IF;
  IF NOT has_function_privilege('service_role', to_regprocedure('extensions.digest(bytea, text)'), 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_EXTENSIONS_DIGEST_SERVICE_ROLE_DENIED';
  END IF;
END $$;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := to_regprocedure('public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)');
  v_lang text;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)'; END IF;
  IF (SELECT prosecdef FROM pg_proc WHERE oid = v_oid) THEN RAISE EXCEPTION 'HOLD_UNEXPECTED_SECURITY_DEFINER: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)'; END IF;
  IF pg_get_function_result(v_oid) IS DISTINCT FROM 'text' THEN
    RAISE EXCEPTION 'HOLD_RESULT_MISMATCH: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)';
  END IF;
  IF (SELECT provolatile FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM 'i' THEN
    RAISE EXCEPTION 'HOLD_VOLATILITY_MISMATCH: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)';
  END IF;
  SELECT l.lanname INTO v_lang
    FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
   WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'sql' THEN
    RAISE EXCEPTION 'HOLD_LANGUAGE_MISMATCH: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)';
  END IF;
  IF (SELECT proconfig FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM ARRAY['search_path=""']::text[] THEN
    RAISE EXCEPTION 'HOLD_SEARCH_PATH_MISMATCH: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)';
  END IF;
  IF pg_get_function_identity_arguments(v_oid) IS DISTINCT FROM 'p_creator_economic_identity_id uuid, p_stripe_account_id text, p_operation_kind text, p_idempotency_key text' THEN
    RAISE EXCEPTION 'HOLD_IDENTITY_ARGS_MISMATCH: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)';
  END IF;
  IF NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_DENIED: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)';
  END IF;
  IF has_function_privilege('anon', v_oid, 'EXECUTE')
     OR has_function_privilege('authenticated', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_ANON_OR_AUTHENTICATED_EXECUTE: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)';
  END IF;
END $$;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := to_regprocedure('public.m55_r8_snapshot_well_formed_v1(jsonb)');
  v_lang text;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING: public.m55_r8_snapshot_well_formed_v1(jsonb)'; END IF;
  IF (SELECT prosecdef FROM pg_proc WHERE oid = v_oid) THEN RAISE EXCEPTION 'HOLD_UNEXPECTED_SECURITY_DEFINER: public.m55_r8_snapshot_well_formed_v1(jsonb)'; END IF;
  IF pg_get_function_result(v_oid) IS DISTINCT FROM 'boolean' THEN
    RAISE EXCEPTION 'HOLD_RESULT_MISMATCH: public.m55_r8_snapshot_well_formed_v1(jsonb)';
  END IF;
  IF (SELECT provolatile FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM 'i' THEN
    RAISE EXCEPTION 'HOLD_VOLATILITY_MISMATCH: public.m55_r8_snapshot_well_formed_v1(jsonb)';
  END IF;
  SELECT l.lanname INTO v_lang
    FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
   WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'plpgsql' THEN
    RAISE EXCEPTION 'HOLD_LANGUAGE_MISMATCH: public.m55_r8_snapshot_well_formed_v1(jsonb)';
  END IF;
  IF (SELECT proconfig FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM ARRAY['search_path=""']::text[] THEN
    RAISE EXCEPTION 'HOLD_SEARCH_PATH_MISMATCH: public.m55_r8_snapshot_well_formed_v1(jsonb)';
  END IF;
  IF pg_get_function_identity_arguments(v_oid) IS DISTINCT FROM 'p_snapshot jsonb' THEN
    RAISE EXCEPTION 'HOLD_IDENTITY_ARGS_MISMATCH: public.m55_r8_snapshot_well_formed_v1(jsonb)';
  END IF;
  IF NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_DENIED: public.m55_r8_snapshot_well_formed_v1(jsonb)';
  END IF;
  IF has_function_privilege('anon', v_oid, 'EXECUTE')
     OR has_function_privilege('authenticated', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_ANON_OR_AUTHENTICATED_EXECUTE: public.m55_r8_snapshot_well_formed_v1(jsonb)';
  END IF;
END $$;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := to_regprocedure('public.m55_r8_snapshot_fields_green_v1(jsonb)');
  v_lang text;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING: public.m55_r8_snapshot_fields_green_v1(jsonb)'; END IF;
  IF (SELECT prosecdef FROM pg_proc WHERE oid = v_oid) THEN RAISE EXCEPTION 'HOLD_UNEXPECTED_SECURITY_DEFINER: public.m55_r8_snapshot_fields_green_v1(jsonb)'; END IF;
  IF pg_get_function_result(v_oid) IS DISTINCT FROM 'boolean' THEN
    RAISE EXCEPTION 'HOLD_RESULT_MISMATCH: public.m55_r8_snapshot_fields_green_v1(jsonb)';
  END IF;
  IF (SELECT provolatile FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM 'i' THEN
    RAISE EXCEPTION 'HOLD_VOLATILITY_MISMATCH: public.m55_r8_snapshot_fields_green_v1(jsonb)';
  END IF;
  SELECT l.lanname INTO v_lang
    FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
   WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'plpgsql' THEN
    RAISE EXCEPTION 'HOLD_LANGUAGE_MISMATCH: public.m55_r8_snapshot_fields_green_v1(jsonb)';
  END IF;
  IF (SELECT proconfig FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM ARRAY['search_path=""']::text[] THEN
    RAISE EXCEPTION 'HOLD_SEARCH_PATH_MISMATCH: public.m55_r8_snapshot_fields_green_v1(jsonb)';
  END IF;
  IF pg_get_function_identity_arguments(v_oid) IS DISTINCT FROM 'p_snapshot jsonb' THEN
    RAISE EXCEPTION 'HOLD_IDENTITY_ARGS_MISMATCH: public.m55_r8_snapshot_fields_green_v1(jsonb)';
  END IF;
  IF NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_DENIED: public.m55_r8_snapshot_fields_green_v1(jsonb)';
  END IF;
  IF has_function_privilege('anon', v_oid, 'EXECUTE')
     OR has_function_privilege('authenticated', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_ANON_OR_AUTHENTICATED_EXECUTE: public.m55_r8_snapshot_fields_green_v1(jsonb)';
  END IF;
END $$;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := to_regprocedure('public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)');
  v_lang text;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)'; END IF;
  IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = v_oid) THEN RAISE EXCEPTION 'HOLD_NOT_SECURITY_DEFINER: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)'; END IF;
  IF pg_get_function_result(v_oid) IS DISTINCT FROM 'void' THEN
    RAISE EXCEPTION 'HOLD_RESULT_MISMATCH: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)';
  END IF;
  IF (SELECT provolatile FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM 'v' THEN
    RAISE EXCEPTION 'HOLD_VOLATILITY_MISMATCH: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)';
  END IF;
  SELECT l.lanname INTO v_lang
    FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
   WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'plpgsql' THEN
    RAISE EXCEPTION 'HOLD_LANGUAGE_MISMATCH: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)';
  END IF;
  IF (SELECT proconfig FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM ARRAY['search_path=""']::text[] THEN
    RAISE EXCEPTION 'HOLD_SEARCH_PATH_MISMATCH: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)';
  END IF;
  IF pg_get_function_identity_arguments(v_oid) IS DISTINCT FROM 'p_creator_economic_identity_id uuid' THEN
    RAISE EXCEPTION 'HOLD_IDENTITY_ARGS_MISMATCH: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)';
  END IF;
  IF NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_DENIED: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)';
  END IF;
  IF has_function_privilege('anon', v_oid, 'EXECUTE')
     OR has_function_privilege('authenticated', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_ANON_OR_AUTHENTICATED_EXECUTE: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)';
  END IF;
END $$;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := to_regprocedure('public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)');
  v_lang text;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)'; END IF;
  IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = v_oid) THEN RAISE EXCEPTION 'HOLD_NOT_SECURITY_DEFINER: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)'; END IF;
  IF pg_get_function_result(v_oid) IS DISTINCT FROM 'jsonb' THEN
    RAISE EXCEPTION 'HOLD_RESULT_MISMATCH: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)';
  END IF;
  IF (SELECT provolatile FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM 'v' THEN
    RAISE EXCEPTION 'HOLD_VOLATILITY_MISMATCH: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)';
  END IF;
  SELECT l.lanname INTO v_lang
    FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
   WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'plpgsql' THEN
    RAISE EXCEPTION 'HOLD_LANGUAGE_MISMATCH: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)';
  END IF;
  IF (SELECT proconfig FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM ARRAY['search_path=""']::text[] THEN
    RAISE EXCEPTION 'HOLD_SEARCH_PATH_MISMATCH: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)';
  END IF;
  IF pg_get_function_identity_arguments(v_oid) IS DISTINCT FROM 'p_creator_economic_identity_id uuid, p_stripe_account_id text, p_operation_kind text, p_idempotency_key text, p_bypass_identity_rate_limit boolean' THEN
    RAISE EXCEPTION 'HOLD_IDENTITY_ARGS_MISMATCH: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)';
  END IF;
  IF NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_DENIED: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)';
  END IF;
  IF has_function_privilege('anon', v_oid, 'EXECUTE')
     OR has_function_privilege('authenticated', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_ANON_OR_AUTHENTICATED_EXECUTE: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)';
  END IF;
END $$;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := to_regprocedure('public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)');
  v_lang text;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)'; END IF;
  IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = v_oid) THEN RAISE EXCEPTION 'HOLD_NOT_SECURITY_DEFINER: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)'; END IF;
  IF pg_get_function_result(v_oid) IS DISTINCT FROM 'jsonb' THEN
    RAISE EXCEPTION 'HOLD_RESULT_MISMATCH: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)';
  END IF;
  IF (SELECT provolatile FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM 'v' THEN
    RAISE EXCEPTION 'HOLD_VOLATILITY_MISMATCH: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)';
  END IF;
  SELECT l.lanname INTO v_lang
    FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
   WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'plpgsql' THEN
    RAISE EXCEPTION 'HOLD_LANGUAGE_MISMATCH: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)';
  END IF;
  IF (SELECT proconfig FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM ARRAY['search_path=""']::text[] THEN
    RAISE EXCEPTION 'HOLD_SEARCH_PATH_MISMATCH: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)';
  END IF;
  IF pg_get_function_identity_arguments(v_oid) IS DISTINCT FROM 'p_operation_id uuid, p_operation_generation bigint, p_link_state text, p_snapshot jsonb, p_observation_started_at timestamp with time zone, p_observation_completed_at timestamp with time zone' THEN
    RAISE EXCEPTION 'HOLD_IDENTITY_ARGS_MISMATCH: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)';
  END IF;
  IF NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_DENIED: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)';
  END IF;
  IF has_function_privilege('anon', v_oid, 'EXECUTE')
     OR has_function_privilege('authenticated', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_ANON_OR_AUTHENTICATED_EXECUTE: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)';
  END IF;
END $$;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := to_regprocedure('public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)');
  v_lang text;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)'; END IF;
  IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = v_oid) THEN RAISE EXCEPTION 'HOLD_NOT_SECURITY_DEFINER: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)'; END IF;
  IF pg_get_function_result(v_oid) IS DISTINCT FROM 'void' THEN
    RAISE EXCEPTION 'HOLD_RESULT_MISMATCH: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)';
  END IF;
  IF (SELECT provolatile FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM 'v' THEN
    RAISE EXCEPTION 'HOLD_VOLATILITY_MISMATCH: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)';
  END IF;
  SELECT l.lanname INTO v_lang
    FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
   WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'plpgsql' THEN
    RAISE EXCEPTION 'HOLD_LANGUAGE_MISMATCH: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)';
  END IF;
  IF (SELECT proconfig FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM ARRAY['search_path=""']::text[] THEN
    RAISE EXCEPTION 'HOLD_SEARCH_PATH_MISMATCH: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)';
  END IF;
  IF pg_get_function_identity_arguments(v_oid) IS DISTINCT FROM 'p_operation_id uuid, p_operation_generation bigint, p_error_code text' THEN
    RAISE EXCEPTION 'HOLD_IDENTITY_ARGS_MISMATCH: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)';
  END IF;
  IF NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_DENIED: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)';
  END IF;
  IF has_function_privilege('anon', v_oid, 'EXECUTE')
     OR has_function_privilege('authenticated', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_ANON_OR_AUTHENTICATED_EXECUTE: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)';
  END IF;
END $$;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := to_regprocedure('public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)');
  v_lang text;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)'; END IF;
  IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = v_oid) THEN RAISE EXCEPTION 'HOLD_NOT_SECURITY_DEFINER: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)'; END IF;
  IF pg_get_function_result(v_oid) IS DISTINCT FROM 'jsonb' THEN
    RAISE EXCEPTION 'HOLD_RESULT_MISMATCH: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)';
  END IF;
  IF (SELECT provolatile FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM 'v' THEN
    RAISE EXCEPTION 'HOLD_VOLATILITY_MISMATCH: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)';
  END IF;
  SELECT l.lanname INTO v_lang
    FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
   WHERE p.oid = v_oid;
  IF v_lang IS DISTINCT FROM 'plpgsql' THEN
    RAISE EXCEPTION 'HOLD_LANGUAGE_MISMATCH: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)';
  END IF;
  IF (SELECT proconfig FROM pg_proc WHERE oid = v_oid) IS DISTINCT FROM ARRAY['search_path=""']::text[] THEN
    RAISE EXCEPTION 'HOLD_SEARCH_PATH_MISMATCH: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)';
  END IF;
  IF pg_get_function_identity_arguments(v_oid) IS DISTINCT FROM 'p_creator_economic_identity_id uuid, p_stripe_account_id text, p_receipt_idempotency_key text, p_receipt_payload jsonb, p_record_downgrade boolean, p_downgrade_idempotency_key text, p_downgrade_observed_at timestamp with time zone, p_event_type text, p_stripe_event_id text, p_event_created_at timestamp with time zone' THEN
    RAISE EXCEPTION 'HOLD_IDENTITY_ARGS_MISMATCH: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)';
  END IF;
  IF NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_DENIED: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)';
  END IF;
  IF has_function_privilege('anon', v_oid, 'EXECUTE')
     OR has_function_privilege('authenticated', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_ANON_OR_AUTHENTICATED_EXECUTE: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)';
  END IF;
END $$;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := to_regprocedure('public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)');
  v_owner_oid oid;
  v_service_role oid;
  v_postgres oid;
  v_acl record;
  v_service_execute_grants int;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING_ACL: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)'; END IF;
  v_owner_oid := (SELECT proowner FROM pg_proc WHERE oid = v_oid);
  v_service_role := (SELECT oid FROM pg_roles WHERE rolname = 'service_role');
  v_postgres := (SELECT oid FROM pg_roles WHERE rolname = 'postgres');
  IF pg_get_userbyid(v_owner_oid) IS DISTINCT FROM 'postgres' THEN
    RAISE EXCEPTION 'HOLD_RPC_OWNER_NOT_POSTGRES: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)';
  END IF;
  IF has_function_privilege('public', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_EFFECTIVE: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)';
  END IF;
  v_service_execute_grants := 0;
  FOR v_acl IN
    SELECT a.grantor, a.grantee, a.privilege_type, a.is_grantable
      FROM aclexplode(
        coalesce(
          (SELECT proacl FROM pg_proc WHERE oid = v_oid),
          acldefault('f', v_owner_oid)
        )
      ) a
     WHERE a.privilege_type = 'EXECUTE'
  LOOP
    IF v_acl.grantee = 0 THEN RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_ACL_ROW: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)'; END IF;
    IF v_acl.grantee = v_owner_oid THEN
      IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_OWNER_EXECUTE_GRANTABLE: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)'; END IF;
      CONTINUE;
    END IF;
    IF v_acl.grantee IS DISTINCT FROM v_service_role THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTEE: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text) grantee=%', v_acl.grantee::regrole;
    END IF;
    IF v_acl.grantor IS DISTINCT FROM v_postgres THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTOR: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text) grantor=%', v_acl.grantor::regrole;
    END IF;
    IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_EXECUTE_MUST_NOT_BE_GRANTABLE: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text)'; END IF;
    v_service_execute_grants := v_service_execute_grants + 1;
  END LOOP;
  IF v_service_execute_grants <> 1 THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_GRANT_COUNT: public.m55_r8_provider_sync_idempotency_digest_v1(uuid,text,text,text) count=%', v_service_execute_grants;
  END IF;
END $$;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := to_regprocedure('public.m55_r8_snapshot_well_formed_v1(jsonb)');
  v_owner_oid oid;
  v_service_role oid;
  v_postgres oid;
  v_acl record;
  v_service_execute_grants int;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING_ACL: public.m55_r8_snapshot_well_formed_v1(jsonb)'; END IF;
  v_owner_oid := (SELECT proowner FROM pg_proc WHERE oid = v_oid);
  v_service_role := (SELECT oid FROM pg_roles WHERE rolname = 'service_role');
  v_postgres := (SELECT oid FROM pg_roles WHERE rolname = 'postgres');
  IF pg_get_userbyid(v_owner_oid) IS DISTINCT FROM 'postgres' THEN
    RAISE EXCEPTION 'HOLD_RPC_OWNER_NOT_POSTGRES: public.m55_r8_snapshot_well_formed_v1(jsonb)';
  END IF;
  IF has_function_privilege('public', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_EFFECTIVE: public.m55_r8_snapshot_well_formed_v1(jsonb)';
  END IF;
  v_service_execute_grants := 0;
  FOR v_acl IN
    SELECT a.grantor, a.grantee, a.privilege_type, a.is_grantable
      FROM aclexplode(
        coalesce(
          (SELECT proacl FROM pg_proc WHERE oid = v_oid),
          acldefault('f', v_owner_oid)
        )
      ) a
     WHERE a.privilege_type = 'EXECUTE'
  LOOP
    IF v_acl.grantee = 0 THEN RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_ACL_ROW: public.m55_r8_snapshot_well_formed_v1(jsonb)'; END IF;
    IF v_acl.grantee = v_owner_oid THEN
      IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_OWNER_EXECUTE_GRANTABLE: public.m55_r8_snapshot_well_formed_v1(jsonb)'; END IF;
      CONTINUE;
    END IF;
    IF v_acl.grantee IS DISTINCT FROM v_service_role THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTEE: public.m55_r8_snapshot_well_formed_v1(jsonb) grantee=%', v_acl.grantee::regrole;
    END IF;
    IF v_acl.grantor IS DISTINCT FROM v_postgres THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTOR: public.m55_r8_snapshot_well_formed_v1(jsonb) grantor=%', v_acl.grantor::regrole;
    END IF;
    IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_EXECUTE_MUST_NOT_BE_GRANTABLE: public.m55_r8_snapshot_well_formed_v1(jsonb)'; END IF;
    v_service_execute_grants := v_service_execute_grants + 1;
  END LOOP;
  IF v_service_execute_grants <> 1 THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_GRANT_COUNT: public.m55_r8_snapshot_well_formed_v1(jsonb) count=%', v_service_execute_grants;
  END IF;
END $$;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := to_regprocedure('public.m55_r8_snapshot_fields_green_v1(jsonb)');
  v_owner_oid oid;
  v_service_role oid;
  v_postgres oid;
  v_acl record;
  v_service_execute_grants int;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING_ACL: public.m55_r8_snapshot_fields_green_v1(jsonb)'; END IF;
  v_owner_oid := (SELECT proowner FROM pg_proc WHERE oid = v_oid);
  v_service_role := (SELECT oid FROM pg_roles WHERE rolname = 'service_role');
  v_postgres := (SELECT oid FROM pg_roles WHERE rolname = 'postgres');
  IF pg_get_userbyid(v_owner_oid) IS DISTINCT FROM 'postgres' THEN
    RAISE EXCEPTION 'HOLD_RPC_OWNER_NOT_POSTGRES: public.m55_r8_snapshot_fields_green_v1(jsonb)';
  END IF;
  IF has_function_privilege('public', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_EFFECTIVE: public.m55_r8_snapshot_fields_green_v1(jsonb)';
  END IF;
  v_service_execute_grants := 0;
  FOR v_acl IN
    SELECT a.grantor, a.grantee, a.privilege_type, a.is_grantable
      FROM aclexplode(
        coalesce(
          (SELECT proacl FROM pg_proc WHERE oid = v_oid),
          acldefault('f', v_owner_oid)
        )
      ) a
     WHERE a.privilege_type = 'EXECUTE'
  LOOP
    IF v_acl.grantee = 0 THEN RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_ACL_ROW: public.m55_r8_snapshot_fields_green_v1(jsonb)'; END IF;
    IF v_acl.grantee = v_owner_oid THEN
      IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_OWNER_EXECUTE_GRANTABLE: public.m55_r8_snapshot_fields_green_v1(jsonb)'; END IF;
      CONTINUE;
    END IF;
    IF v_acl.grantee IS DISTINCT FROM v_service_role THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTEE: public.m55_r8_snapshot_fields_green_v1(jsonb) grantee=%', v_acl.grantee::regrole;
    END IF;
    IF v_acl.grantor IS DISTINCT FROM v_postgres THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTOR: public.m55_r8_snapshot_fields_green_v1(jsonb) grantor=%', v_acl.grantor::regrole;
    END IF;
    IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_EXECUTE_MUST_NOT_BE_GRANTABLE: public.m55_r8_snapshot_fields_green_v1(jsonb)'; END IF;
    v_service_execute_grants := v_service_execute_grants + 1;
  END LOOP;
  IF v_service_execute_grants <> 1 THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_GRANT_COUNT: public.m55_r8_snapshot_fields_green_v1(jsonb) count=%', v_service_execute_grants;
  END IF;
END $$;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := to_regprocedure('public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)');
  v_owner_oid oid;
  v_service_role oid;
  v_postgres oid;
  v_acl record;
  v_service_execute_grants int;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING_ACL: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)'; END IF;
  v_owner_oid := (SELECT proowner FROM pg_proc WHERE oid = v_oid);
  v_service_role := (SELECT oid FROM pg_roles WHERE rolname = 'service_role');
  v_postgres := (SELECT oid FROM pg_roles WHERE rolname = 'postgres');
  IF pg_get_userbyid(v_owner_oid) IS DISTINCT FROM 'postgres' THEN
    RAISE EXCEPTION 'HOLD_RPC_OWNER_NOT_POSTGRES: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)';
  END IF;
  IF has_function_privilege('public', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_EFFECTIVE: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)';
  END IF;
  v_service_execute_grants := 0;
  FOR v_acl IN
    SELECT a.grantor, a.grantee, a.privilege_type, a.is_grantable
      FROM aclexplode(
        coalesce(
          (SELECT proacl FROM pg_proc WHERE oid = v_oid),
          acldefault('f', v_owner_oid)
        )
      ) a
     WHERE a.privilege_type = 'EXECUTE'
  LOOP
    IF v_acl.grantee = 0 THEN RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_ACL_ROW: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)'; END IF;
    IF v_acl.grantee = v_owner_oid THEN
      IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_OWNER_EXECUTE_GRANTABLE: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)'; END IF;
      CONTINUE;
    END IF;
    IF v_acl.grantee IS DISTINCT FROM v_service_role THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTEE: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid) grantee=%', v_acl.grantee::regrole;
    END IF;
    IF v_acl.grantor IS DISTINCT FROM v_postgres THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTOR: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid) grantor=%', v_acl.grantor::regrole;
    END IF;
    IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_EXECUTE_MUST_NOT_BE_GRANTABLE: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid)'; END IF;
    v_service_execute_grants := v_service_execute_grants + 1;
  END LOOP;
  IF v_service_execute_grants <> 1 THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_GRANT_COUNT: public.m55_r8_lock_profile_row_before_provider_account_v1(uuid) count=%', v_service_execute_grants;
  END IF;
END $$;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := to_regprocedure('public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)');
  v_owner_oid oid;
  v_service_role oid;
  v_postgres oid;
  v_acl record;
  v_service_execute_grants int;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING_ACL: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)'; END IF;
  v_owner_oid := (SELECT proowner FROM pg_proc WHERE oid = v_oid);
  v_service_role := (SELECT oid FROM pg_roles WHERE rolname = 'service_role');
  v_postgres := (SELECT oid FROM pg_roles WHERE rolname = 'postgres');
  IF pg_get_userbyid(v_owner_oid) IS DISTINCT FROM 'postgres' THEN
    RAISE EXCEPTION 'HOLD_RPC_OWNER_NOT_POSTGRES: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)';
  END IF;
  IF has_function_privilege('public', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_EFFECTIVE: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)';
  END IF;
  v_service_execute_grants := 0;
  FOR v_acl IN
    SELECT a.grantor, a.grantee, a.privilege_type, a.is_grantable
      FROM aclexplode(
        coalesce(
          (SELECT proacl FROM pg_proc WHERE oid = v_oid),
          acldefault('f', v_owner_oid)
        )
      ) a
     WHERE a.privilege_type = 'EXECUTE'
  LOOP
    IF v_acl.grantee = 0 THEN RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_ACL_ROW: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)'; END IF;
    IF v_acl.grantee = v_owner_oid THEN
      IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_OWNER_EXECUTE_GRANTABLE: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)'; END IF;
      CONTINUE;
    END IF;
    IF v_acl.grantee IS DISTINCT FROM v_service_role THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTEE: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean) grantee=%', v_acl.grantee::regrole;
    END IF;
    IF v_acl.grantor IS DISTINCT FROM v_postgres THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTOR: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean) grantor=%', v_acl.grantor::regrole;
    END IF;
    IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_EXECUTE_MUST_NOT_BE_GRANTABLE: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean)'; END IF;
    v_service_execute_grants := v_service_execute_grants + 1;
  END LOOP;
  IF v_service_execute_grants <> 1 THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_GRANT_COUNT: public.m55_r8_provider_sync_reserve_v1(uuid,text,text,text,boolean) count=%', v_service_execute_grants;
  END IF;
END $$;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := to_regprocedure('public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)');
  v_owner_oid oid;
  v_service_role oid;
  v_postgres oid;
  v_acl record;
  v_service_execute_grants int;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING_ACL: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)'; END IF;
  v_owner_oid := (SELECT proowner FROM pg_proc WHERE oid = v_oid);
  v_service_role := (SELECT oid FROM pg_roles WHERE rolname = 'service_role');
  v_postgres := (SELECT oid FROM pg_roles WHERE rolname = 'postgres');
  IF pg_get_userbyid(v_owner_oid) IS DISTINCT FROM 'postgres' THEN
    RAISE EXCEPTION 'HOLD_RPC_OWNER_NOT_POSTGRES: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)';
  END IF;
  IF has_function_privilege('public', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_EFFECTIVE: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)';
  END IF;
  v_service_execute_grants := 0;
  FOR v_acl IN
    SELECT a.grantor, a.grantee, a.privilege_type, a.is_grantable
      FROM aclexplode(
        coalesce(
          (SELECT proacl FROM pg_proc WHERE oid = v_oid),
          acldefault('f', v_owner_oid)
        )
      ) a
     WHERE a.privilege_type = 'EXECUTE'
  LOOP
    IF v_acl.grantee = 0 THEN RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_ACL_ROW: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)'; END IF;
    IF v_acl.grantee = v_owner_oid THEN
      IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_OWNER_EXECUTE_GRANTABLE: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)'; END IF;
      CONTINUE;
    END IF;
    IF v_acl.grantee IS DISTINCT FROM v_service_role THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTEE: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz) grantee=%', v_acl.grantee::regrole;
    END IF;
    IF v_acl.grantor IS DISTINCT FROM v_postgres THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTOR: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz) grantor=%', v_acl.grantor::regrole;
    END IF;
    IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_EXECUTE_MUST_NOT_BE_GRANTABLE: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz)'; END IF;
    v_service_execute_grants := v_service_execute_grants + 1;
  END LOOP;
  IF v_service_execute_grants <> 1 THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_GRANT_COUNT: public.m55_r8_provider_sync_finalize_v1(uuid,bigint,text,jsonb,timestamptz,timestamptz) count=%', v_service_execute_grants;
  END IF;
END $$;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := to_regprocedure('public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)');
  v_owner_oid oid;
  v_service_role oid;
  v_postgres oid;
  v_acl record;
  v_service_execute_grants int;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING_ACL: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)'; END IF;
  v_owner_oid := (SELECT proowner FROM pg_proc WHERE oid = v_oid);
  v_service_role := (SELECT oid FROM pg_roles WHERE rolname = 'service_role');
  v_postgres := (SELECT oid FROM pg_roles WHERE rolname = 'postgres');
  IF pg_get_userbyid(v_owner_oid) IS DISTINCT FROM 'postgres' THEN
    RAISE EXCEPTION 'HOLD_RPC_OWNER_NOT_POSTGRES: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)';
  END IF;
  IF has_function_privilege('public', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_EFFECTIVE: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)';
  END IF;
  v_service_execute_grants := 0;
  FOR v_acl IN
    SELECT a.grantor, a.grantee, a.privilege_type, a.is_grantable
      FROM aclexplode(
        coalesce(
          (SELECT proacl FROM pg_proc WHERE oid = v_oid),
          acldefault('f', v_owner_oid)
        )
      ) a
     WHERE a.privilege_type = 'EXECUTE'
  LOOP
    IF v_acl.grantee = 0 THEN RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_ACL_ROW: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)'; END IF;
    IF v_acl.grantee = v_owner_oid THEN
      IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_OWNER_EXECUTE_GRANTABLE: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)'; END IF;
      CONTINUE;
    END IF;
    IF v_acl.grantee IS DISTINCT FROM v_service_role THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTEE: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text) grantee=%', v_acl.grantee::regrole;
    END IF;
    IF v_acl.grantor IS DISTINCT FROM v_postgres THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTOR: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text) grantor=%', v_acl.grantor::regrole;
    END IF;
    IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_EXECUTE_MUST_NOT_BE_GRANTABLE: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text)'; END IF;
    v_service_execute_grants := v_service_execute_grants + 1;
  END LOOP;
  IF v_service_execute_grants <> 1 THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_GRANT_COUNT: public.m55_r8_provider_sync_fail_v1(uuid,bigint,text) count=%', v_service_execute_grants;
  END IF;
END $$;

DO $$
DECLARE
  v_phase text := current_setting('m55.r8.provider.postcheck.phase', true);
  v_oid oid := to_regprocedure('public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)');
  v_owner_oid oid;
  v_service_role oid;
  v_postgres oid;
  v_acl record;
  v_service_execute_grants int;
BEGIN
  IF v_phase IS DISTINCT FROM 'AFTER_P2' THEN RETURN; END IF;
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_PROVIDER_RPC_MISSING_ACL: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)'; END IF;
  v_owner_oid := (SELECT proowner FROM pg_proc WHERE oid = v_oid);
  v_service_role := (SELECT oid FROM pg_roles WHERE rolname = 'service_role');
  v_postgres := (SELECT oid FROM pg_roles WHERE rolname = 'postgres');
  IF pg_get_userbyid(v_owner_oid) IS DISTINCT FROM 'postgres' THEN
    RAISE EXCEPTION 'HOLD_RPC_OWNER_NOT_POSTGRES: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)';
  END IF;
  IF has_function_privilege('public', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_EFFECTIVE: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)';
  END IF;
  v_service_execute_grants := 0;
  FOR v_acl IN
    SELECT a.grantor, a.grantee, a.privilege_type, a.is_grantable
      FROM aclexplode(
        coalesce(
          (SELECT proacl FROM pg_proc WHERE oid = v_oid),
          acldefault('f', v_owner_oid)
        )
      ) a
     WHERE a.privilege_type = 'EXECUTE'
  LOOP
    IF v_acl.grantee = 0 THEN RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_ACL_ROW: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)'; END IF;
    IF v_acl.grantee = v_owner_oid THEN
      IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_OWNER_EXECUTE_GRANTABLE: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)'; END IF;
      CONTINUE;
    END IF;
    IF v_acl.grantee IS DISTINCT FROM v_service_role THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTEE: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz) grantee=%', v_acl.grantee::regrole;
    END IF;
    IF v_acl.grantor IS DISTINCT FROM v_postgres THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTOR: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz) grantor=%', v_acl.grantor::regrole;
    END IF;
    IF v_acl.is_grantable THEN RAISE EXCEPTION 'HOLD_EXECUTE_MUST_NOT_BE_GRANTABLE: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz)'; END IF;
    v_service_execute_grants := v_service_execute_grants + 1;
  END LOOP;
  IF v_service_execute_grants <> 1 THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_GRANT_COUNT: public.m55_r8_provider_webhook_persist_v1(uuid,text,text,jsonb,boolean,text,timestamptz,text,text,timestamptz) count=%', v_service_execute_grants;
  END IF;
END $$;


DO $$
DECLARE
  v_oid oid;
  v_ident text;
  v_args text;
  v_res text;
  v_cfg text[];
  v_owner name;
  v_service_role oid;
  v_postgres oid;
  v_owner_oid oid;
  v_acl record;
  v_service_execute_grants int;
BEGIN
  v_oid := to_regprocedure('public.m55_r7_creator_referral_issue_or_get_v1(uuid,uuid,uuid,text)');
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_R7_ISSUE_MISSING'; END IF;
  v_ident := pg_get_function_identity_arguments(v_oid);
  v_args := pg_get_function_arguments(v_oid);
  v_res := pg_get_function_result(v_oid);
  v_cfg := (SELECT proconfig FROM pg_proc WHERE oid = v_oid);
  v_owner := pg_get_userbyid((SELECT proowner FROM pg_proc WHERE oid = v_oid));
  IF v_ident <> 'p_creator_profile_id uuid, p_creator_economic_identity_id uuid, p_link_id uuid, p_token_digest text' THEN RAISE EXCEPTION 'HOLD_R7_ISSUE_IDENTITY_MISMATCH'; END IF;
  IF v_args <> 'p_creator_profile_id uuid, p_creator_economic_identity_id uuid, p_link_id uuid, p_token_digest text' THEN RAISE EXCEPTION 'HOLD_R7_ISSUE_ARGS_MISMATCH'; END IF;
  IF v_res <> 'uuid' THEN RAISE EXCEPTION 'HOLD_R7_ISSUE_RESULT_MISMATCH'; END IF;
  IF (SELECT prosrc FROM pg_proc WHERE oid = v_oid) <> $m55r7issuepro$
declare
  v_existing uuid;
  v_profile_locked uuid;
begin
  if p_creator_profile_id is null
     or p_creator_economic_identity_id is null
     or p_link_id is null
     or p_token_digest is null
     or p_token_digest !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_INPUT';
  end if;

  select p.id
  into v_profile_locked
  from public.m55_creator_profiles as p
  where p.id = p_creator_profile_id
    and p.economic_identity_id = p_creator_economic_identity_id
    and p.status = 'ACTIVE'
  for update;

  if v_profile_locked is null then
    raise exception 'CREATOR_REFERRAL_NOT_PERMITTED';
  end if;

  if exists (
    select 1
    from public.m55_r5_compliance_cases as c
    where c.creator_economic_identity_id = p_creator_economic_identity_id
      and c.status in ('OPEN', 'HOLD')
      and coalesce(c.decision, 'KEEP_HOLD') in (
        'KEEP_HOLD', 'REQUEST_CORRECTION', 'PAUSE_CREATOR', 'TERMINATE_PARTNERSHIP'
      )
  ) then
    raise exception 'CREATOR_REFERRAL_NOT_PERMITTED';
  end if;

  select l.id
  into v_existing
  from public.m55_creator_referral_links as l
  where l.creator_economic_identity_id = p_creator_economic_identity_id
    and l.ingest_state = 'ACTIVE'
  limit 1
  for update;

  if v_existing is not null then
    return v_existing;
  end if;

  insert into public.m55_creator_referral_links (
    id,
    creator_profile_id,
    creator_economic_identity_id,
    token_version,
    token_digest,
    ingest_state
  ) values (
    p_link_id,
    p_creator_profile_id,
    p_creator_economic_identity_id,
    'v1',
    p_token_digest,
    'ACTIVE'
  );

  return p_link_id;
end
$m55r7issuepro$ THEN
    RAISE EXCEPTION 'HOLD_R7_ISSUE_PROSRC_MISMATCH';
  END IF;
  IF v_cfg IS DISTINCT FROM ARRAY['search_path=""']::text[] THEN
    RAISE EXCEPTION 'HOLD_R7_ISSUE_PROCONFIG_MISMATCH';
  END IF;
  IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = v_oid) THEN RAISE EXCEPTION 'HOLD_R7_ISSUE_NOT_SECURITY_DEFINER'; END IF;
  IF v_owner <> 'postgres' THEN RAISE EXCEPTION 'HOLD_R7_ISSUE_OWNER_MISMATCH'; END IF;
  
  v_owner_oid := (SELECT proowner FROM pg_proc WHERE oid = v_oid);
  v_service_role := (SELECT oid FROM pg_roles WHERE rolname = 'service_role');
  v_postgres := (SELECT oid FROM pg_roles WHERE rolname = 'postgres');
  v_service_execute_grants := 0;
  IF pg_get_userbyid(v_owner_oid) IS DISTINCT FROM 'postgres' THEN
    RAISE EXCEPTION 'HOLD_OWNER_NOT_POSTGRES';
  END IF;
  IF NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_DENIED';
  END IF;
  IF has_function_privilege('anon', v_oid, 'EXECUTE')
     OR has_function_privilege('authenticated', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_ANON_OR_AUTHENTICATED_EXECUTE';
  END IF;
  IF has_function_privilege('public', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_EFFECTIVE';
  END IF;
  FOR v_acl IN
    SELECT a.grantor, a.grantee, a.privilege_type, a.is_grantable
      FROM aclexplode(
        coalesce(
          (SELECT proacl FROM pg_proc WHERE oid = v_oid),
          acldefault('f', (SELECT proowner FROM pg_proc WHERE oid = v_oid))
        )
      ) a
     WHERE a.privilege_type = 'EXECUTE'
  LOOP
    IF v_acl.grantee = 0 THEN
      RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_ACL_ROW';
    END IF;
    IF v_acl.grantee = v_owner_oid THEN
      IF v_acl.grantor IS DISTINCT FROM v_owner_oid AND v_acl.grantor IS DISTINCT FROM v_postgres THEN
        RAISE EXCEPTION 'HOLD_OWNER_EXECUTE_GRANTOR';
      END IF;
      IF v_acl.is_grantable THEN
        RAISE EXCEPTION 'HOLD_OWNER_EXECUTE_GRANTABLE';
      END IF;
      CONTINUE;
    END IF;
    IF v_acl.grantee IS DISTINCT FROM v_service_role THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTEE: %', v_acl.grantee::regrole;
    END IF;
    IF v_acl.grantor IS DISTINCT FROM v_postgres THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTOR: %', v_acl.grantor::regrole;
    END IF;
    IF v_acl.is_grantable THEN
      RAISE EXCEPTION 'HOLD_EXECUTE_MUST_NOT_BE_GRANTABLE';
    END IF;
    v_service_execute_grants := v_service_execute_grants + 1;
  END LOOP;
  IF v_service_execute_grants <> 1 THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_GRANT_COUNT: %', v_service_execute_grants;
  END IF;
  PERFORM set_config('m55.r8.wave.r7_issue_def_md5', md5(pg_get_functiondef(v_oid)), true);

  v_oid := to_regprocedure('public.m55_r7_creator_referral_rotate_v1(uuid,uuid,uuid,uuid,text)');
  IF v_oid IS NULL THEN RAISE EXCEPTION 'HOLD_R7_ROTATE_MISSING'; END IF;
  v_ident := pg_get_function_identity_arguments(v_oid);
  v_args := pg_get_function_arguments(v_oid);
  v_res := pg_get_function_result(v_oid);
  v_cfg := (SELECT proconfig FROM pg_proc WHERE oid = v_oid);
  v_owner := pg_get_userbyid((SELECT proowner FROM pg_proc WHERE oid = v_oid));
  IF v_ident <> 'p_creator_profile_id uuid, p_creator_economic_identity_id uuid, p_expected_active_link_id uuid, p_new_link_id uuid, p_new_token_digest text' THEN RAISE EXCEPTION 'HOLD_R7_ROTATE_IDENTITY_MISMATCH'; END IF;
  IF v_args <> 'p_creator_profile_id uuid, p_creator_economic_identity_id uuid, p_expected_active_link_id uuid, p_new_link_id uuid, p_new_token_digest text' THEN RAISE EXCEPTION 'HOLD_R7_ROTATE_ARGS_MISMATCH'; END IF;
  IF v_res <> 'uuid' THEN RAISE EXCEPTION 'HOLD_R7_ROTATE_RESULT_MISMATCH'; END IF;
  IF (SELECT prosrc FROM pg_proc WHERE oid = v_oid) <> $m55r7rotatepro$
declare
  v_updated uuid;
  v_profile_locked uuid;
begin
  if p_creator_profile_id is null
     or p_creator_economic_identity_id is null
     or p_expected_active_link_id is null
     or p_new_link_id is null
     or p_new_token_digest is null
     or p_new_token_digest !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_INPUT';
  end if;

  select p.id
  into v_profile_locked
  from public.m55_creator_profiles as p
  where p.id = p_creator_profile_id
    and p.economic_identity_id = p_creator_economic_identity_id
    and p.status = 'ACTIVE'
  for update;

  if v_profile_locked is null then
    raise exception 'CREATOR_REFERRAL_NOT_PERMITTED';
  end if;

  if exists (
    select 1
    from public.m55_r5_compliance_cases as c
    where c.creator_economic_identity_id = p_creator_economic_identity_id
      and c.status in ('OPEN', 'HOLD')
      and coalesce(c.decision, 'KEEP_HOLD') in (
        'KEEP_HOLD', 'REQUEST_CORRECTION', 'PAUSE_CREATOR', 'TERMINATE_PARTNERSHIP'
      )
  ) then
    raise exception 'CREATOR_REFERRAL_NOT_PERMITTED';
  end if;

  update public.m55_creator_referral_links as l
  set
    ingest_state = 'RETIRED_OR_REVOKED',
    retired_at = now()
  where l.id = p_expected_active_link_id
    and l.creator_economic_identity_id = p_creator_economic_identity_id
    and l.ingest_state = 'ACTIVE'
  returning l.id into v_updated;

  if v_updated is null then
    raise exception 'STALE_ACTIVE_LINK';
  end if;

  insert into public.m55_creator_referral_links (
    id,
    creator_profile_id,
    creator_economic_identity_id,
    token_version,
    token_digest,
    ingest_state
  ) values (
    p_new_link_id,
    p_creator_profile_id,
    p_creator_economic_identity_id,
    'v1',
    p_new_token_digest,
    'ACTIVE'
  );

  return p_new_link_id;
end
$m55r7rotatepro$ THEN
    RAISE EXCEPTION 'HOLD_R7_ROTATE_PROSRC_MISMATCH';
  END IF;
  IF v_cfg IS DISTINCT FROM ARRAY['search_path=""']::text[] THEN
    RAISE EXCEPTION 'HOLD_R7_ROTATE_PROCONFIG_MISMATCH';
  END IF;
  IF NOT (SELECT prosecdef FROM pg_proc WHERE oid = v_oid) THEN RAISE EXCEPTION 'HOLD_R7_ROTATE_NOT_SECURITY_DEFINER'; END IF;
  IF v_owner <> 'postgres' THEN RAISE EXCEPTION 'HOLD_R7_ROTATE_OWNER_MISMATCH'; END IF;
  
  v_owner_oid := (SELECT proowner FROM pg_proc WHERE oid = v_oid);
  v_service_role := (SELECT oid FROM pg_roles WHERE rolname = 'service_role');
  v_postgres := (SELECT oid FROM pg_roles WHERE rolname = 'postgres');
  v_service_execute_grants := 0;
  IF pg_get_userbyid(v_owner_oid) IS DISTINCT FROM 'postgres' THEN
    RAISE EXCEPTION 'HOLD_OWNER_NOT_POSTGRES';
  END IF;
  IF NOT has_function_privilege('service_role', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_DENIED';
  END IF;
  IF has_function_privilege('anon', v_oid, 'EXECUTE')
     OR has_function_privilege('authenticated', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_ANON_OR_AUTHENTICATED_EXECUTE';
  END IF;
  IF has_function_privilege('public', v_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_EFFECTIVE';
  END IF;
  FOR v_acl IN
    SELECT a.grantor, a.grantee, a.privilege_type, a.is_grantable
      FROM aclexplode(
        coalesce(
          (SELECT proacl FROM pg_proc WHERE oid = v_oid),
          acldefault('f', (SELECT proowner FROM pg_proc WHERE oid = v_oid))
        )
      ) a
     WHERE a.privilege_type = 'EXECUTE'
  LOOP
    IF v_acl.grantee = 0 THEN
      RAISE EXCEPTION 'HOLD_PUBLIC_EXECUTE_ACL_ROW';
    END IF;
    IF v_acl.grantee = v_owner_oid THEN
      IF v_acl.grantor IS DISTINCT FROM v_owner_oid AND v_acl.grantor IS DISTINCT FROM v_postgres THEN
        RAISE EXCEPTION 'HOLD_OWNER_EXECUTE_GRANTOR';
      END IF;
      IF v_acl.is_grantable THEN
        RAISE EXCEPTION 'HOLD_OWNER_EXECUTE_GRANTABLE';
      END IF;
      CONTINUE;
    END IF;
    IF v_acl.grantee IS DISTINCT FROM v_service_role THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTEE: %', v_acl.grantee::regrole;
    END IF;
    IF v_acl.grantor IS DISTINCT FROM v_postgres THEN
      RAISE EXCEPTION 'HOLD_UNEXPECTED_EXECUTE_GRANTOR: %', v_acl.grantor::regrole;
    END IF;
    IF v_acl.is_grantable THEN
      RAISE EXCEPTION 'HOLD_EXECUTE_MUST_NOT_BE_GRANTABLE';
    END IF;
    v_service_execute_grants := v_service_execute_grants + 1;
  END LOOP;
  IF v_service_execute_grants <> 1 THEN
    RAISE EXCEPTION 'HOLD_SERVICE_ROLE_EXECUTE_GRANT_COUNT: %', v_service_execute_grants;
  END IF;
  PERFORM set_config('m55.r8.wave.r7_rotate_def_md5', md5(pg_get_functiondef(v_oid)), true);
END $$;
DO $$
BEGIN
  RAISE NOTICE 'M55_R8_POSTCHECK_VERDICT: PASS phase=%', current_setting('m55.r8.provider.postcheck.phase', true);
END $$;
ROLLBACK;

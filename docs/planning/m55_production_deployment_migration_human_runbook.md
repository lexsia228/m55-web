# M55 Production Deployment + Migration — Human Runbook

**Status:** execution-ready planning artifact (no credentials)  
**Branch authority:** `feat/m55-paid-lp-canonical-wave1`  
**Commit placeholder:** `APPROVED_MAIN_COMMIT_SHA`  
**Authority validator:** `scripts/production/m55_production_deployment_migration_authority.ts`  
**Preflight SQL:** `scripts/sql/production/m55_production_migration_preflight.sql`  
**Postcheck SQL:** `scripts/sql/production/m55_production_migration_postcheck.sql`

## Purpose

Freeze Human-only Production deployment discovery and one-version-at-a-time migration apply after successful main integration. This runbook does **not** authorize execution by itself.

## Prerequisites (all required)

1. Preview DNS remediation GREEN
2. One new separately authorized Preview deletion smoke GREEN
3. Final integrated RC CLOSED GREEN
4. Main integration completed with exact merge commit
5. Human approval for Production deployment/migration wave
6. Valid `ProductionDeploymentMigrationAuthority` object (validator GREEN)
7. Clerk Production live instance identity confirmed as `EXACT_MATCH` (never `UNKNOWN`)
8. DNS blocker resolved (`dns_blocker_resolved=true`)

## Production identity contract (exact)

| Layer | Identity |
|---|---|
| Vercel project | `m55-official/m55-webv2` |
| Vercel environment | `Production` |
| Supabase organization | `m55-soul` |
| Supabase project | `m55-soul-core` |
| Supabase branch | `main` |
| Supabase environment badge | `PRODUCTION` |
| Supabase Source | `Primary Database` |
| Supabase Role | `postgres` |
| Database | `postgres` |

## Canonical migration chain (not an unconditional execution list)

P1–P7 are the **canonical chain**, not an unconditional execution list.

- Preflight computes the exact `required_apply_versions` set from live Production state.
- Human approval binds to that exact computed set only.
- Runtime executor rejects any migration version not present in `approved_required_apply_versions`.
- After each applied version, fresh preflight/postcheck must recompute remaining versions.
- No automatic continuation from stale preflight evidence.

Per-version planning classifies each P1–P7 as exactly one of:

- `APPLIED_EXACT`
- `REQUIRED_APPLY`
- `BLOCKED_BY_PREDECESSOR`
- `HISTORY_SCHEMA_CONFLICT`
- `OBJECT_STATE_PARTIAL`
- `UNKNOWN`

## Pair P5 production migration program (bounded appendix)

Status: **planning-only / not an execution authorization**
Program: `M55_PAIR_P5_PRODUCTION_MIGRATION_PROGRAM_v1` on branch `feat/m55-pair-p5-owned-state-identity-v1` (PR #251)
Authority surface: `scripts/production/m55_production_deployment_migration_authority.ts` Pair validators only

### Human-approved cutover sequence (does not inherit across gates)

1. Keep **current Production app** on `origin/main` until compatibility and per-version migration evidence are complete.
2. Run **read-only** preflight/postcheck; bind Human approval to exact `required_apply_versions` from live observation.
3. From the **five-version canonical allowlist**, apply on Production (`m55-soul-core`) **only** versions that a **fresh** read-only preflight marks `REQUIRED_APPLY`, each **one version per transaction**, with definitive COMMIT ACK and fresh postcheck after each (never blind-apply all five):
   - Allowlist order: `20261009000000` → `20261010000000` → `20261013110000` → `20261030180000` → `20261115175500`
   - Human approval must bind to that preflight’s exact `required_apply_versions` (subset may be empty when all five are already `APPLIED_EXACT`).
   - Exclude Preview-only `20261008200000` forever on Production.
4. **Separate Human GO** required for PR #251 merge to `main`. **Fresh confirmation required:** whether merge triggers an automatic Vercel Production deploy is **not asserted here**—confirm current project settings before merge.
5. **Separate Human GO** for post-merge Production deploy verification and bounded runtime smoke.
6. Purchase, webhook replay, live checkout, and deletion smoke remain blocked until explicitly authorized elsewhere.

### Provisional Pair P5 compatibility (static vs operational)

| Field | Value | Meaning |
|---|---|---|
| `provisional_rollout_order` | `MIGRATE_THEN_DEPLOY` | Human-approved **direction** only |
| `static_old_app_new_schema` | `CANDIDATE_UNPROVEN` | Catalog/signature alone never elevates operational GREEN |
| `operational_old_app_new_schema` | from LOCAL disposable evidence via `assessPairOperationalCompatibilityFromEvidence` (`PROVEN` / `CANDIDATE_UNPROVEN` / `INCOMPATIBLE`) | Production app @ `96077400` path proof only; not Production apply auth |
| `static_new_app_old_schema_incompatible` | negation of `pair_history_object_contract_green` (five `APPLIED_EXACT` **and** `ledger_count = 0` **and** `pred_count = 1`) | Static fail-closed signal; not operational GREEN |
| `compatibility_classification` | `HOLD_COMPATIBILITY_UNPROVEN` until trusted Production binding + apply GO | No executable Production promotion from LOCAL synthetic alone |
| `production_authorization` | `HOLD_RUNTIME_CATALOG_UNBOUND` | SQL preflight cannot authorize apply without trusted runtime binding |
| `runtime_catalog_binding` | `UNWIRED` | Observation-to-approval wiring not complete in this lane |

### Safety conditions called out in Pair authority

- **P3 / P4** replace `m55_fulfill_compatibility_report_v1`; path-scoped control is `DRAIN_STRIPE_FULFILL_DURING_P3_P4_BODY_REPLACE_ONLY` (not blanket Stripe webhook disable when fulfill OLD_APP path is PROVEN_SAFE).
- **P4→P5**: consult `thread_id` FK remains `ON DELETE RESTRICT` until P5; path-scoped control is `HOLD_CLERK_USER_DELETED_DURING_P4_P5_WINDOW_ONLY` (not default full Clerk disable when final deletion path is compatible).
- **Proven-safe checkout / fulfill routes** do not require pause-new-checkout or full Stripe webhook disable.
- **Draft PR app holds** cannot protect live Production @ `PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT`.
- **Main merge** may trigger Vercel Production deployment depending on live project settings—**confirm fresh before merge**; **DB apply GO does not authorize merge** and **merge GO does not authorize DB apply**.

### Pair P5 STOP (in addition to matrix below)

- `HOLD_PAIR_RUNTIME_CATALOG_UNBOUND` or `HOLD_PAIR_RUNTIME_CATALOG_BINDING_UNPROVEN` or `HOLD_PAIR_RUNTIME_CATALOG_LOCAL_SYNTHETIC_ONLY`
- `HOLD_PAIR_PRODUCTION_APPLY_NOT_HUMAN_AUTHORIZED` (trusted binding ≠ migration apply GO)
- `HOLD_PAIR_STALE_PREFLIGHT` / `HOLD_PAIR_SQL_IDENTITY_MISMATCH`
- `HOLD_PAIR_PREVIEW_LEDGER_INCLUDED`
- Any fabricated approval object without matching SQL preflight identity
- Claiming `TRUSTED_PRODUCTION_BOUND` without a separately authorized binding gate

Pair P5 SQL outputs are **SELECT-only**; they document readiness labels only. **This appendix does not authorize Production apply.**

### Pair P5 Production migration apply closure record (2026-12-18 — historical; no replay)

**Status:** All five canonical Production migrations **CLOSED GREEN** on live `m55-soul-core` (Human Terminal executor). **Permanent no-replay** on versions `20261009000000` through `20261115175500`.

| Ver | Ordinal | Apply artifact SHA-256 (ART) |
|-----|---------|------------------------------|
| `20261009000000` | P1 | `5c26f66924e727397eb628d44c065de84daac3f4ec9b024bcc2d1d16dad456a3` |
| `20261010000000` | P2 | `125d5cc53f30dfb7b1451ed011c896157eb154c53a1e5254a0820a3e2332f0a0` |
| `20261013110000` | P3 | `d794ae5902fd1d816a49d3b2bacd3b51df49b96150700f6286c0ed17e745a1e8` |
| `20261030180000` | P4 | `3fe958b96dec2fa587cd4e4d532c1749a63bbb1d118c6f74c12dc0f37d25c9bf` |
| `20261115175500` | P5 | `29b835e434e65383ca0fb4140dc0001ce037d2a5be18ff1fdb9a5c3a9adc0fe2` |

Each: `commit_ack_class=DEFINITIVE_COMMIT_ACK`, `post_commit_verification=PASS`. Evidence root: `/private/tmp/m55-p5-production-signed.jK09Ko`. Coordination: GitHub Issue **#263**, Draft PR **#251** (`feat/m55-pair-p5-owned-state-identity-v1` @ `64a5e536…`).

**Vercel firewall steady state (contract):** `M55-Pair-P5-Stripe-Hold` and `M55-Pair-P5-Clerk-Hold` both **OFF** after P5 Human visual ack. Recovery: webhook POSTs must **not** satisfy edge-deny contract; provider endpoints stay enabled.

**Migration apply closure (2026-12-18) did not authorize:** `main` merge, Production deploy, or purchase smoke — those completed later under **separate Human BATCH GO** (integration closure below).

**Provider event triage (read-only checklist):** Human reviews Stripe/Clerk dashboards for failed deliveries during hold windows; whether redelivery/replay is needed is a **separate** decision (no automatic replay).

### Pair P5 Production integration closure record (2026-12-19 — historical; no replay)

**Scope distinction:** **Production integration** (code on `main` + deploy + read-only smoke) is **CLOSED GREEN**. **Pair Revenue Ready** / **public sales release** are **not** closed here.

| Gate | Verdict |
|------|---------|
| P5 development (PR #251 lane) | **CLOSED GREEN** |
| P5 Production integration | **CLOSED GREEN** |
| Pair P1–P5 DB migrations | **CLOSED GREEN** (no replay) |
| Pair Revenue Ready | **HOLD** |
| Public sales release | **Human decision pending** |

| Field | Value |
|-------|--------|
| PR | **#251** **MERGED** @ `2026-12-19T07:02:26Z` |
| Merge commit (`main`) | `c51a04b4eb9223cc53b2c8c423f59d394f5f5e5b` |
| Feature head at merge | `7ad979b76c87fcc5cc0c7c5865b593415c0c5b7b` |
| Observed Production app commit (GitHub deployment pin post-merge) | `c51a04b4eb9223cc53b2c8c423f59d394f5f5e5b` @ `2026-12-19T07:04:45Z` |
| `main` post-merge CI (required checks on merge commit) | **8/8 SUCCESS** (encoding_guard, m55-git-first-preflight, ssot-audit, m55-audit-gate, mojibake-guard, M55 Guard, guard-clerk-await, m55-guardrails) |
| Ruleset `22868284` | **ACTIVE** — all five rules restored (Human attested post-integration) |
| Firewall steady state | `M55-Pair-P5-Stripe-Hold` / `M55-Pair-P5-Clerk-Hold` **OFF** (Human ack retained) |
| Provider hold-window residual events | **CLOSED** by Human dashboard triage (no automatic replay performed) |
| Production read-only smoke | **Human attested PASS** post-deploy (read-only; not checkout/payment mutation) |

**Historical payment E2E (retain; no replay):** `docs/ssot/M55_PAIR_P5_PRODUCTION_PAYMENT_E2E_CLOSEOUT_2026-10-07.md` — **2026-10-07** controlled live payment **CLOSED GREEN** at historical merge/runtime pins. **Do not** treat that proof as **latest-version** sell-path evidence after PR #251 integration.

**Latest-version payment / fulfillment E2E:** **NOT YET PROVEN** — owned by lane **M55 — PAIR FINAL REVENUE READINESS** (free→paid funnel, owned-report revisit, duplicate-pair suppression, alternate-partner purchase, one controlled new-version live payment, webhook/entitlement/fulfillment, six-chapter + consult + My Page).

**Not authorized by this record:** commerce activation / `NOT_LIVE` registry reconciliation, PUBLIC SALES RELEASE, price or product contract changes, `M55_EXECUTION_STATE.json` mutation, or re-running P1–P5 migrations.

**Coordination:** Issue **#263** · next owner: Pair Final Revenue Readiness GPT (cold-start handoff in closure comment).

### Pair P5 Production observation SQL (byte-bound @ feature HEAD)

| Role | Path | SHA256 (bind at Human approval) | Bytes |
|---|---|---|---|
| Read-only preflight | `scripts/sql/production/m55_production_migration_preflight.sql` | `b3700aaabf434347eb10457938311c38ba3c524e3d15ed9ed895c81b1f17a5bb` | 73998 |
| Read-only postcheck | `scripts/sql/production/m55_production_migration_postcheck.sql` | `a6ca1aa77c1de50e54e1b2f2c9300ba1c9781ad1158fbf8a2ac4734df0525fa4` | 65635 |

Machine manifest: `buildPairProductionObservationSqlManifest()` in `m55_production_deployment_migration_authority.ts`. Session prefix: `PAIR_PRODUCTION_OBSERVATION_SESSION_SQL` (Human GUC labels + disposable PG planner guards). **Independent identities:** `observed_production_app_commit` (current Vercel Production runtime @ review baseline `PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT` = `96077400756aa13dd1d910cad761aaa6bf4e93cb`) and `approved_feature_head` / `observed_feature_head` (Pair migration feature SHA — e.g. PR #251 HEAD). CSV offline path: `serializePairProductionObservationCsvV1` / `reconcilePairObservationCsvOffline`.

### Runtime catalog binding evidence (evaluator-owned)

Caller **`claimed_runtime_catalog_binding`** is ignored; use `runtime_catalog_binding_evidence` only.

| Provenance | `derived_runtime_catalog_binding` | Production apply |
|---|---|---|
| `LOCAL_DISPOSABLE_SYNTHETIC` | `UNWIRED` (`HOLD_PAIR_RUNTIME_CATALOG_LOCAL_SYNTHETIC_ONLY`) | **Forbidden** |
| `PRODUCTION_HUMAN_READ_ONLY_SESSION` + full evidence checks | `TRUSTED_PRODUCTION_BOUND` when evaluator flags empty | Still **`HOLD_PAIR_PRODUCTION_APPLY_NOT_HUMAN_AUTHORIZED`** until explicit `human_production_migration_apply_authorized` |

Required for `PRODUCTION_HUMAN_READ_ONLY_SESSION`: exact UI identity (`observed_ui_identity_exact=true`), org/project/environment labels, shaped `observed_production_app_commit` **and** matching Pair `approved_feature_head`/`observed_feature_head` (need not equal each other), a session-executed `observation_acquisition_bundle` (`LOCAL_DISPOSABLE_SESSION_SQL` is not Production trust; `CALLER_SUPPLIED` / CSV cannot elevate; `PRODUCTION_READ_ONLY_SESSION_SQL` is not minted by this module — `HOLD_PAIR_PRODUCTION_SESSION_SEAL_NOT_ISSUED_BY_EXECUTOR`), approved connection mechanism, `PAIR_CA_PIN_IDENTITY_MARKER`, registry SHA, SQL/TS reconciliation (validator), definitive/non-ambiguous commit ACK class for apply phases. Checkout / fulfillment / deletion route holds apply only **after** `pair_history_object_contract_green` (`POST_COMPLETE`). They are not pre-migration start conditions. LOCAL synthetic apply uses `human_local_synthetic_migration_apply_authorized` and `decidePairLocalSyntheticMigrationStep`; that flag never sets Production `ok`. Production Session pooler pin: project ref `hsdxixvoijuujhpyxgdo` (`m55-soul-core`), host `PAIR_PRODUCTION_SESSION_POOLER_HOST`, user `postgres.hsdxixvoijuujhpyxgdo`, host fingerprint + CA `PAIR_CA_PIN_IDENTITY_MARKER`. Preview `sbogwyzldjxxouhqtpnq` and loopback are rejected. Live path (implemented, not opened in this lane): `planPairProductionReadOnlyConnect` → `sealPairProductionObservationViaLiveTransport` (`createDefaultExecutionPgClient` + observation SQL rows only) → `decidePairProductionMigrationStep` → `executePairProductionOneVersionViaLiveTransport` (registry migration statements + `schema_migrations` history insert in one transaction, then postcheck). Mock seals and caller callbacks cannot elevate Production trust. `PAIR_PRODUCTION_LIVE_CONNECT_PERMITTED` remains false until a separate Human GO — that is the only wait; LIVE code is not a stub. Protected cutover: Draft PR holds cannot protect live Production @ `PAIR_P5_REVIEW_BASELINE_PRODUCTION_APP_COMMIT`. Webhook disable alone is insufficient. Path-scoped controls from `derivePairProtectedCutoverControls`: when OLD_APP paths are PROVEN_SAFE, require only `DRAIN_STRIPE_FULFILL_DURING_P3_P4_BODY_REPLACE_ONLY`, `HOLD_CLERK_USER_DELETED_DURING_P4_P5_WINDOW_ONLY`, and failed-fulfillment recovery hold—not blanket Stripe/Clerk disable or checkout pause.

## Conditional rollout order (compatibility-bound)

Rollout order is selected only after compatibility audit GREEN. Deploy-before-compatibility-audit is forbidden.

### Common prefix (all orders)

| Step | Action |
|---|---|
| C0 | Final RC CLOSED GREEN |
| C1 | Preview deletion smoke CLOSED GREEN |
| C2 | Final future main commit frozen and approved |
| C3 | Production current deployment identity read-only confirmed |
| C4 | Production migration preflight executed read-only |
| C5 | Exact current schema/version state frozen |
| C6 | Old/new app × old/new schema compatibility audit GREEN |
| C7 | Exact rollout order selected from compatibility matrix |
| C8 | Human approves exact order and exact `required_apply_versions` |

### Provisional compatibility evidence (must be revalidated)

Repository/static evidence currently indicates:

| Direction | Provisional value |
|---|---|
| OLD_APP_NEW_SCHEMA | true |
| NEW_APP_OLD_SCHEMA | false |

Provisional classification: **`MIGRATE_THEN_DEPLOY_REQUIRED`**

This provisional order may only be frozen if actual repository/static evidence and current Production preflight independently confirm both compatibility directions. If either input changes, new Human approval is required.

Compatibility classifications:

- `BOTH_CROSS_COMPATIBLE`
- `MIGRATE_THEN_DEPLOY_REQUIRED`
- `DEPLOY_THEN_MIGRATE_ALLOWED`
- `STAGED_PROTECTED_CUTOVER_REQUIRED`
- `HOLD_COMPATIBILITY_UNPROVEN`

### MIGRATE_THEN_DEPLOY_REQUIRED path

When OLD_APP_NEW_SCHEMA=true and NEW_APP_OLD_SCHEMA=false:

| Step | Action |
|---|---|
| M1 | Keep current Production app active |
| M2 | Apply only exact required migration version, one at a time |
| M3 | Fresh postcheck after each version |
| M4 | Production chain GREEN |
| M5 | Deploy exact approved main commit |
| M6 | Verify Production deployment READY/binding/alias |
| M7 | Final integrated app+schema verification |
| M8 | STOP before purchase smoke |

### DEPLOY_THEN_MIGRATE_ALLOWED path

When OLD_APP_NEW_SCHEMA=false and NEW_APP_OLD_SCHEMA=true (only when proven):

| Step | Action |
|---|---|
| D1 | Deploy exact approved main commit |
| D2 | Verify candidate safely operates on old schema |
| D3 | Block mutation flows until migration GREEN |
| D4 | Apply only exact required versions |
| D5 | Fresh postcheck |
| D6 | Unblock only after chain GREEN |

### STAGED_PROTECTED_CUTOVER_REQUIRED

No execution under this runbook. Separate Human-approved plan required.

### STOP predicates (compatibility / apply-set)

- `HOLD_COMPATIBILITY_UNPROVEN`
- `HOLD_REQUIRED_APPLY_SET_AMBIGUOUS`
- `HOLD_APPLY_SET_CHANGED_AFTER_APPROVAL`
- `HOLD_UNAPPROVED_VERSION_REQUESTED`
- `HOLD_DEPLOY_BEFORE_COMPATIBILITY_AUDIT`

## Traffic safety boundary (fail-closed)

Between deployment READY and `PRODUCTION_CHAIN_GREEN`:

- **No Production purchase**
- **No Production controlled deletion**
- **No webhook Replay**
- **No fifth Preview deletion webhook**
- **No manually triggered business checkout**
- Clerk `user.deleted` Production endpoint must **not** be routed until migration GREEN
- New schema routes (`/api/clerk/webhook`, deletion RPC paths) must receive **no real traffic** until postcheck GREEN

Policy class: **B — no real traffic path invokes new schema before migration GREEN**

Protected cutover is **path-scoped** via `derivePairProtectedCutoverControls`. Live Production has **no in-app gates** for the three remaining controls; selected solution `VERCEL_PRODUCTION_CUSTOM_RULES_V1` (see **Vercel Production Firewall Hold registry** below). Executor requires traffic-evidence JSON with edge deny proof (headers + body shape; status alone insufficient). `traffic_controls_confirmed_usable=false` until rules are active and machine-verified (Human attestation alone ≠ GREEN). Draft PR cannot protect live Production.

### Vercel Production Firewall Hold registry (Pair P5 — durable operations)

**Normative machine contract:** `scripts/production/m55_production_deployment_migration_authority.ts` (`PAIR_SELECTED_CUTOVER_SOLUTION`, `PAIR_VERCEL_CUTOVER_*_RULE_NAME`, `PAIR_PRODUCTION_*_WEBHOOK_URL`, `pairProductionTrafficProtectionRequiredForVersion`).

**Team / project (Vercel):** `m55-official` / `m55-webv2` · **Environment scope:** `Production` only.

**Duplicate creation:** **PROHIBITED.** Maintain exactly **one** enabled-or-disabled rule per name below; toggle **Enabled** only—do not clone, rename, or add parallel rules.

#### Contract expected state (steady operations)

| Rule name | Steady (between migration windows) |
|---|---|
| `M55-Pair-P5-Stripe-Hold` | **OFF** (disabled) |
| `M55-Pair-P5-Clerk-Hold` | **OFF** (disabled) |

Stripe/Clerk **provider endpoints remain enabled**; protection is Vercel edge Deny only (`--no-provider-endpoint-disable-attested`).

#### Live operational state (Human dashboard — not machine SSOT)

Record toggle state only from **Human Vercel Production → Firewall / Custom Rules** observation at execution time. Cursor/agents **do not** mutate provider rules. **Do not** infer ON/OFF from chat or executor JSON alone.

#### Rule definitions (four predicates — **all AND**, action **Deny**)

| Field | `M55-Pair-P5-Stripe-Hold` | `M55-Pair-P5-Clerk-Hold` |
|---|---|---|
| **Environment** | `Production` | `Production` |
| **Hostname** | `m55-webv2.vercel.app` | `m-55.jp` |
| **Path** | `/api/stripe/webhook` | `/api/clerk/webhook` |
| **Method** | `POST` | `POST` |
| **Action** | Deny | Deny |
| **Probe URL (executor)** | `https://m55-webv2.vercel.app/api/stripe/webhook` | `https://m-55.jp/api/clerk/webhook` |

#### Creation purpose

Deny provider webhook `POST`s at the **Vercel edge** during bounded Production migration apply windows so **new-schema webhook handlers do not receive live deliveries** before that version’s postcheck PASS. Complements in-app lack of purchase/deletion/replay gates on Production during the Pair P5 program.

#### Applicable migrations (canonical versions)

| Version | Stripe hold required | Clerk hold required |
|---|---|---|
| `20261013110000` (P3) | yes | no |
| `20261030180000` (P4) | yes | yes |
| `20261115175500` (P5) | no | yes |
| P1 / P2 / between windows | no | no |

#### ON / OFF conditions (minimize blocking time)

1. **Default / between windows:** both rules **OFF**.
2. **P3:** enable **Stripe** immediately before Human orchestrator `20261013110000`; **OFF** after P3 postcheck PASS (no replay).
3. **P4:** enable **Stripe + Clerk** immediately before orchestrator `20261030180000`; after P4 postcheck PASS **disable Stripe**, **keep Clerk ON** through P5 postcheck.
4. **P5:** **Clerk ON** (Stripe OFF) for orchestrator `20261115175500`; **disable Clerk** after P5 postcheck PASS.
5. Orchestrator: Step **2c** `preflight-traffic-hold-probes`, Step **5** `traffic-probe` + `assemble-traffic-evidence` (see `run-p5-remaining-migration.zsh`).

#### Machine verification (hold ON — edge deny required)

Affirmative edge evidence only (generic 403 ≠ GREEN): e.g. `x-vercel-mitigated: deny`, forbidden body shapes documented in authority (`pairProductionVercelDenyProbeIndicatesEdgeFirewallDeny`), **no** app route `x-matched-path` on deny probes. Hold **OFF** recovery: probes must **not** satisfy edge-deny contract (Stripe hold off → app-layer response such as missing-signature path, not edge deny).

#### Reuse conditions

- Reuse **existing** rule names and predicate set; **no** new rules for P4/P5.
- Re-enable only inside the version window above; fresh observe / sign / nonce / session per orchestrator cycle (no `M55_P5_RESUME_STEP5_ONLY`).
- After lane completion (P5 CLOSED GREEN), both rules **OFF** unless a **new** Human-authorized migration window says otherwise.

## Required Production env key names (values forbidden in evidence)

- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY`
- `CLERK_WEBHOOK_SIGNING_SECRET`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_PRICE_DTR_CORE_LIGHT_V1`
- `STRIPE_PRICE_DTR_CORE_FULL_V1`
- `STRIPE_PRICE_DTR_CORE_LIGHT_TO_FULL_UPGRADE_V1`

Human records binding probes as `EXACT_MATCH` or `MISMATCH` only.

## D0 — Main push ACK verified

**Human/machine:**

1. Confirm non-force push to `main` ACK is definitive (or confirmed by remote SHA if ambiguous)
2. Record remote `origin/main` SHA equals approved merge commit
3. STOP if remote main changed unexpectedly

**Safe evidence:** `D0_MAIN_PUSH_ACK_GREEN`

## D1 — Discover auto-deployment (after compatibility audit for migrate-then-deploy)

**Human/machine:**

1. Discover exact Production deployment (current or candidate per selected rollout order)
2. Record safe deployment identity only (no secrets)
3. STOP if deployment not found, building beyond bound, failed, or ACK ambiguous
4. STOP if `HOLD_DEPLOY_BEFORE_COMPATIBILITY_AUDIT` — compatibility audit (C6) must precede deploy mutation

**Outcome classes:** `DEPLOYMENT_READY_EXACT` | `DEPLOYMENT_NOT_FOUND` | `DEPLOYMENT_BUILDING` | `DEPLOYMENT_FAILED` | `DEPLOYMENT_COMMIT_MISMATCH` | `DEPLOYMENT_BINDING_MISMATCH` | `DEPLOYMENT_ALIAS_MISMATCH` | `DEPLOYMENT_ACK_AMBIGUOUS`

## D2 — Verify Vercel project

Confirm project identity equals `m55-official/m55-webv2`. STOP on mismatch.

## D3 — Verify Production environment

Confirm target/environment equals `Production`. STOP on Preview binding.

## D4 — Verify branch and commit

Confirm branch=`main` and deployment commit equals approved main commit exactly.

## D5 — Verify Production alias

Confirm Production alias/domain points to exact deployment. STOP on alias mismatch.

## D6 — Verify build READY

Confirm build status READY. STOP on BUILDING/FAILED.

## D7 — Verify framework/runtime identity

Confirm framework/runtime matches repository expectation (read-only metadata).

## D8 — Verify required env key names

Confirm required Production env key **names** exist in Production scope. Record presence only.

## D9 — Verify no Preview binding

Confirm no Preview-scoped Supabase/Clerk/Stripe binding is active on Production deployment.

## D10 — Human exact-match bindings

Human verifies without pasting values:

- Production Supabase binding → `EXACT_MATCH` or `MISMATCH`
- Clerk live instance binding → `EXACT_MATCH` or `MISMATCH` (**UNKNOWN forbidden**)
- Stripe live binding → `EXACT_MATCH` or `MISMATCH`

STOP on any `MISMATCH` or `UNKNOWN`.

## D11 — Safe base-route checks

Allowed:

- Homepage/status route HTTP check (no payment)
- Non-mutating health/diagnostics route if safe

Forbidden:

- Payment/checkout
- Deletion webhook POST
- DB mutation

## D12 — STOP before migration apply or post-deploy verification

Only proceed per selected rollout order after C8 Human approval. No manual redeploy. No retry under ambiguous deployment ACK. Compatibility audit must precede deploy mutation.

---

## M0 — Human approval

Separate Human approval phrase required. Record approval hash only.

## M1 — Authority validator GREEN

```bash
# Machine-readable Pair registry + validator-shaped authority_draft (deterministic fields from live PairApplyObservation JSON only).
# Requires --pair-apply-observation-json (read-only preflight observation material — not historical pins). Missing observation => HOLD.
# JSON output: preparation_ready, failed_flags, pair_apply_plan, pair_registry_sha256, human_must_supply, authority_draft (per-version plan, required/already-applied/blocked from observation).
# Authority preparation input: m55_pair_apply_observation_envelope_v1 JSON from observe (read-only SQL + catalog acquisition). Bare PairApplyObservation JSON is rejected.
# prepare-authority-fields rejects envelopes with emit_pair_apply_observation_only, preparation_ready=false, nonempty acquisition failed_flags, or preflight identity mismatch vs computed observation.
# Supply current feature HEAD and the independently observed Production deployment commit. Both must match the Production envelope. Supply the observed main commit separately.
# The CLI verifies an exact reviewed main commit and its baseline-relative Git delta.
# All live observe/apply entry points require the independently observed Production deployment commit to match that main.
# First authorized observation, when no execution authority document exists.
# Confirm the live Production commit matches fresh origin/main and use a new private output path.
# This read-only session cannot authorize apply-one.
node --experimental-strip-types scripts/production/m55_pair_production_human_executor.ts observe \
  --initial-read-only-observation \
  --human-production-read-only-session-authorized \
  --password-source macos-clipboard \
  --observed-production-deployment-commit "<40-hex-live-production-app-commit>" \
  --approved-feature-head "$(git rev-parse HEAD)" \
  --pair-apply-observation-output /private/path/to/new-observation-envelope.json

# Subsequent observation with existing execution authority.
# Production observe writes validated read-only evidence to a new file before re-binding execution authority.
# A failed re-bind returns HOLD. The retained envelope can be used for Human review and replacement authority preparation.
node --experimental-strip-types scripts/production/m55_pair_production_human_executor.ts observe \
  --human-production-read-only-session-authorized \
  --password-source macos-clipboard \
  --authority-json /path/to/authority.json \
  --observed-production-deployment-commit "<40-hex-live-production-app-commit>" \
  --executor-session-id "<session-uuid>" \
  --approved-feature-head "$(git rev-parse HEAD)" \
  --pair-apply-observation-output /tmp/m55-pair-p5-pair-apply-observation-envelope.json

# Local synthetic harness only (not Production trust):
node --experimental-strip-types scripts/production/m55_pair_production_human_executor.ts observe \
  --emit-pair-apply-observation-only \
  --human-production-read-only-session-authorized \
  --approved-feature-head "$(git rev-parse HEAD)" \
  --pair-apply-observation-output /tmp/m55-pair-p5-pair-apply-observation-envelope.json

node --experimental-strip-types scripts/production/m55_pair_production_human_executor.ts prepare-authority-fields \
  --pair-apply-observation-json /tmp/m55-pair-p5-pair-apply-observation-envelope.json \
  --output /tmp/m55-pair-p5-authority-prep.json \
  --approved-feature-head "$(git rev-parse HEAD)" \
  --observed-main-commit "<40-hex-approved-main>" \
  --observed-production-deployment-commit "<40-hex-live-production-app-commit>" \
  --observed-preflight-identity "<32-hex-must-match-computed-observation-preflight>"

# After completing the unsigned draft from exact evidence and actual Human approval:
# Use a private local directory and mode 0600. Run signing in the Human Mac Terminal.
node --experimental-strip-types scripts/production/m55_pair_production_human_executor.ts sign-authority \
  --human-production-authority-signing-authorized \
  --unsigned-authority-json /private/path/to/authority-unsigned.json \
  --pair-apply-observation-json /private/path/to/observation.json \
  --observed-production-deployment-commit "<40-hex-live-production-app-commit>" \
  --output /private/path/to/authority.json

node --experimental-strip-types scripts/production/m55_pair_production_human_executor.ts validate-authority /path/to/authority.json \
  --observed-main-commit "<40-hex-approved-main>" \
  --observed-production-deployment-commit "<40-hex-live-production-app-commit>" \
  --observed-preflight-identity "<32-hex-from-live-preflight-or-authority>" \
  --observed-schema-identity "<same-32-hex>" \
  --observed-required-apply-versions "20261009000000,20261010000000,20261013110000,20261030180000,20261115175500" \
  --approved-feature-head "$(git rev-parse HEAD)"
```

Authority JSON must use gate title **`CATEGORY-1-M55-PAIR-P5-PRODUCTION-MIGRATION-EXECUTION`**, **32-hex** `approved_preflight_identity`, and the **five-entry Pair registry** (`sha256` fields must equal Pair `sha256_pin` values). Do not reuse legacy P1–P7 authority templates. Observed registry SHA for validate / observe / post-seal binding is **`computePairRegistrySha256(buildPairMigrationRegistryFromFiles())`** — not the legacy seven-version `computeRegistrySha256`.

Human signs the completed Production draft through `sign-authority` in a local Mac Terminal with the existing Pair P5 vault mounted. The command matches the vault key to the registered ACTIVE Ed25519 public key, signs all authority fields under `m55-pair-p5-production-migration-authority:v1`, self-verifies, and exclusively creates the signed envelope with mode 0600. Keep the unsigned candidate, signed envelope and signing key in their existing private custody. The first READ-ONLY observation still uses the initial observation flow. Validation, subsequent binding, recovery and apply take the signed envelope. The executor rejects unsigned, invalid, cross-domain and expired envelopes before Production credential acquisition.

The mutation transport exclusively claims the signed execution nonce in the Git common directory before opening the mutation connection. Linked worktrees share that nonce record. A claimed nonce remains spent after a failed attempt. Existing live re-binding, advisory lock, fresh DDL-boundary checks and the execution latch still apply. P1/P2 require fresh version/session traffic evidence with the no-provider-disable attestation and no Deny probe.

Pair P5 Production observation with re-binding and one-version apply require **`--authority-json`** on the signed Human authority document (not CLI flags alone). Use one **`--password-source macos-clipboard`** (or stdin once) per command — the executor reuses the cached config for plan / seal / apply within the same process. **`production_evidence_class`** in JSON output is `PRODUCTION_HUMAN_AUTHORITY` for live Human runs (never mix with synthetic proof).

Production runs use a **pre-seal authority gate** (signed material + Human-supplied live deployment SHA only), then **re-bind** Human authority against the **live sealed observation bundle**, **`--observed-production-deployment-commit`** (must match authority `current_production_deployment_commit`; **not** the static review baseline `96077400…`), and **independently observed** `verifyPairProductionAppIdentityAgainstMain` main commit before decide/apply. Pair authority gate title is **`CATEGORY-1-M55-PAIR-P5-PRODUCTION-MIGRATION-EXECUTION`** with **32-hex** preflight identity and the **five-version Pair registry**; `validate-authority` must pass the same observed fields as observe (no empty `{}` ctx). **Execution latch v2** durably persists at **`.m55/pair_production_execution_latch_v2.json`** under the repo root (mode `0600`, atomic write), keyed by **production target fingerprint** (Vercel + Supabase + pooler + program id)—independent of authority filename or nonce. `COMMIT_ATTEMPT_PENDING` is written **before** COMMIT; definitive COMMIT ACK becomes **`COMMIT_ACK_CONFIRMED_UNVERIFIED`** until **postcheck PASS** (latch is **not** cleared on ACK alone); ambiguous outcomes become `COMMIT_ACK_STOP`. Legacy authority-adjacent sidecar is read only when the fixed record is absent. Corrupt/unreadable latch JSON is fail-closed (`HOLD_PAIR_EXECUTION_LATCH_CORRUPT`). Read-only reconciliation of pending/ambiguous/unverified states requires `--human-pair-production-execution-recovery-approved` (apply remains blocked until new Human authority and required reconciliation).

```bash
# Acquire Vercel Firewall deny probes (POST, exact URL; affirmative firewall headers required)
node --experimental-strip-types scripts/production/m55_pair_production_human_executor.ts traffic-probe \
  --executor-session-id "<same-session-uuid>" \
  --target stripe \
  --output /tmp/m55-pair-p5-traffic-stripe-probe.json
node --experimental-strip-types scripts/production/m55_pair_production_human_executor.ts traffic-probe \
  --executor-session-id "<same-session-uuid>" \
  --target clerk \
  --output /tmp/m55-pair-p5-traffic-clerk-probe.json

# Assemble traffic evidence JSON from probe outputs + attest flags (no hand-built JSON)
node --experimental-strip-types scripts/production/m55_pair_production_human_executor.ts assemble-traffic-evidence \
  --executor-session-id "<same-session-uuid>" \
  --traffic-exact-version "<next-canonical-version-from-observation>" \
  --stripe-probe-json /tmp/m55-pair-p5-traffic-stripe-probe.json \
  --clerk-probe-json /tmp/m55-pair-p5-traffic-clerk-probe.json \
  --no-provider-endpoint-disable-attested \
  --stripe-hold-active-attested \
  --stripe-recent-delivery-count-zero-attested \
  --stripe-in-flight-webhook-processing-quiesced-attested \
  --stripe-unprocessed-events-preservation-acknowledged \
  --failed-fulfillment-recovery-hold-acknowledged \
  --in-flight-checkout-sessions-zero-attested \
  --clerk-in-flight-webhook-processing-quiesced-attested \
  --output /tmp/m55-pair-p5-traffic-evidence.json

# Read-only observation (`--approved-feature-head` required; must equal `git rev-parse HEAD`)
node --experimental-strip-types scripts/production/m55_pair_production_human_executor.ts observe \
  --human-production-read-only-session-authorized \
  --password-source macos-clipboard \
  --authority-json /path/to/authority.json \
  --observed-production-deployment-commit "<40-hex-live-production-app-commit>" \
  --executor-session-id "<same-session-uuid>" \
  --approved-feature-head "$(git rev-parse HEAD)"

# Read-only reconciliation only (does NOT authorize apply): pending / ambiguous ACK / COMMIT_ACK_CONFIRMED_UNVERIFIED
node --experimental-strip-types scripts/production/m55_pair_production_human_executor.ts observe \
  --human-production-read-only-session-authorized \
  --human-pair-production-execution-recovery-approved \
  --password-source macos-clipboard \
  --authority-json /path/to/authority.json \
  --observed-production-deployment-commit "<40-hex-live-production-app-commit>" \
  --executor-session-id "<same-session-uuid>" \
  --approved-feature-head "$(git rev-parse HEAD)"

# Latch release after unresolved commit recovery: command validates reconciliation inputs but remains FAIL-CLOSED (HOLD_PAIR_EXECUTION_LATCH_RECONCILE_RELEASE_FAIL_CLOSED) until full evidence-bound recovery exists — pending/ambiguous/unverified latch = STOP for separate Human reconciliation.
node --experimental-strip-types scripts/production/m55_pair_production_human_executor.ts reconcile-execution-latch \
  --authority-json /path/to/new-authority.json \
  --human-pair-production-execution-recovery-approved \
  --human-pair-production-execution-latch-release-approved \
  --reconciliation-preflight-identity "<32-hex-from-read-only-reconcile-preflight>" \
  --reconciliation-observed-at-ms "<epoch-ms-when-reconcile-observation-was-taken>" \
  --reconciliation-latch-version "<latched-version>" \
  --reconciliation-latch-state "COMMIT_ACK_STOP|COMMIT_ACK_CONFIRMED_UNVERIFIED|COMMIT_ATTEMPT_PENDING" \
  --reconciliation-latch-material-sha256 "<64-hex-old-authority-material>" \
  --reconciliation-latch-execution-nonce-hash "<old-authority-execution-nonce-hash>" \
  --reconciliation-commit-disposition "COMMIT_ACK_AMBIGUOUS|COMMIT_ACK_CONFIRMED_UNVERIFIED|COMMIT_ATTEMPT_PENDING"

# One version apply (apply-one reads --traffic-evidence-json as assembled by assemble-traffic-evidence — no re-merge of session, timestamps, or attestations; CLI attest flags only cross-check the file). DDL validation uses wall clock AFTER advisory lock immediately before first DDL; ambiguous COMMIT ACK or postcheck FAIL leaves latch STOP / UNVERIFIED.
node --experimental-strip-types scripts/production/m55_pair_production_human_executor.ts apply-one \
  --human-production-migration-apply-authorized \
  --password-source macos-clipboard \
  --authority-json /path/to/authority.json \
  --observed-production-deployment-commit "<40-hex-live-production-app-commit>" \
  --executor-session-id "<same-session-uuid>" \
  --approved-feature-head "$(git rev-parse HEAD)" \
  --approved-preflight-identity "<32-hex-from-observe>" \
  --approved-required-apply-versions "20261009000000,20261010000000,20261013110000,20261030180000,20261115175500" \
  --traffic-evidence-json /tmp/m55-pair-p5-traffic-evidence.json \
  --no-provider-endpoint-disable-attested \
  --stripe-hold-active-attested \
  --stripe-recent-delivery-count-zero-attested \
  --stripe-in-flight-webhook-processing-quiesced-attested \
  --stripe-unprocessed-events-preservation-acknowledged \
  --failed-fulfillment-recovery-hold-acknowledged \
  --in-flight-checkout-sessions-zero-attested \
  --clerk-in-flight-webhook-processing-quiesced-attested
```

Traffic evidence freshness is evaluated at **mutation decision** and again immediately before **one-version apply** (not at CLI start). Stripe delivery count zero alone is not in-flight processing proof; quiescence and event-preservation / failed-fulfillment recovery holds must be explicitly attested.

STOP if `ready=false`.

## M2 — Production UI identity re-confirmed

Human confirms Supabase Dashboard: org/project/environment/source/role/database exact.

## M3 — Approved connection mechanism

Use exactly one approved mechanism:

- `SECURE_STDIN_CONNECTION_CONFIG_v1`
- `TEMP_PGPASSFILE_0600_v1`

No raw DB URL. No ambient env credentials.

## M4 — Pinned CA identity verified

Confirm CA pin identity marker matches approved authority. Human marker: `SUPABASE_ROOT_2021_CANONICAL_DER_SHA256_MATCH`.

## M5 — Preflight classification and apply-set approved

Run preflight SQL (SELECT-only). Review computed outputs:

- `required_apply_versions` — exact apply set (may be empty)
- `already_applied_versions`
- `blocked_versions`, `conflicting_versions`, `unknown_versions`
- `per_version_plan`
- `unconditional_apply_forbidden=true`

Accept only:

- `GREENFIELD_READY` with non-empty `required_apply_versions` → apply only that exact set
- `ALREADY_APPLIED` with empty `required_apply_versions` → skip apply, proceed to postcheck

STOP on:

- `PARTIAL_STATE_RECONCILIATION_REQUIRED`
- `HISTORY_ONLY_DRIFT`
- `SCHEMA_ONLY_DRIFT`
- `HOLD_UNKNOWN`
- `HOLD_REQUIRED_APPLY_SET_AMBIGUOUS`
- `HOLD_APPLY_SET_CHANGED_AFTER_APPROVAL`

## M6 — Select one approved migration version

Apply **one version at a time** from `approved_required_apply_versions` only. Preflight determines first required version; do not assume P1→P7 wholesale apply.

## M7 — Open connection

Fresh connection only. Fail closed on identity mismatch.

## M8 — BEGIN

Executor-owned transaction.

## M9 — Execute exact migration statements

Use exact canonical file bytes. No manual SQL edits.

## M10 — Insert exact history row (same transaction)

History insert atomic with migration statements.

## M11 — COMMIT send

Single COMMIT. Classify ACK. **No automatic retry after COMMIT send.**

## M12 — Classify ACK

ACK classes:

- `DEFINITIVE_COMMIT_ACK`
- `DEFINITIVE_ROLLBACK`
- `TRANSPORT_FAILED_BEFORE_BEGIN`
- `TRANSPORT_FAILED_BEFORE_COMMIT`
- `TRANSPORT_FAILED_AFTER_COMMIT_SEND`
- `COMMIT_ACK_AMBIGUOUS`
- `UNKNOWN`

`COMMIT_ACK` and post-commit verification are independent. A definitive COMMIT followed by postcheck failure is **not** reclassified as uncommitted/ambiguous. Ambiguous ACK forbids retry.

One-version apply holds `pg_advisory_xact_lock` from fresh preflight through COMMIT. Pre-COMMIT requires history row **and** schema/object contract `APPLIED_EXACT`. Post-COMMIT requires `APPLIED_EXACT`, `stop=false`, exact history prefix, and exact remaining apply set (removal from required alone is not PASS). Issued decision bindings freeze seal identity, registry, and exact version.

## M13 — Close connection

Retire mutation connection before read-only verification.

## M14 — Fresh reconnect

New read-only connection for post-version verification.

## M15 — Read-only version postcheck

Fresh read-only checks for applied version only. Classify as `post_commit_verification` (`PASS`/`FAIL`/`NOT_RUN`) separately from COMMIT ACK.

## M16 — STOP for Human review

Do not continue to next version until Human review GREEN. No batch multi-version apply unless separate authority exists.

---

## Integrated post-migration verification

After all **required** versions from `approved_required_apply_versions` are applied (or when `ALREADY_APPLIED`), run:

`scripts/sql/production/m55_production_migration_postcheck.sql`

Postcheck distinguishes:

- `previously_applied_versions` — exact prior state before this execution
- `newly_applied_in_authority_set` — versions applied under current authority
- `approved_set_respected` — no version outside approved set was newly applied

Only exact `PRODUCTION_CHAIN_GREEN` permits advancing to purchase wave planning. No purchase/deletion before final integrated GREEN.

Postcheck classifications:

- `PRODUCTION_CHAIN_GREEN`
- `PRODUCTION_CHAIN_HOLD_HISTORY_DRIFT`
- `PRODUCTION_CHAIN_HOLD_OBJECT_MISMATCH`
- `PRODUCTION_CHAIN_HOLD_PRIVILEGE_MISMATCH`
- `PRODUCTION_CHAIN_HOLD_PURCHASE_CONTRACT`
- `PRODUCTION_CHAIN_HOLD_DELETION_CONTRACT`
- `PRODUCTION_CHAIN_HOLD_SCHEMA_CACHE`
- `PRODUCTION_CHAIN_UNKNOWN`

---

## Rollback / STOP matrix

<!-- ROLLBACK-STOP-MATRIX-BEGIN -->

| Row | Phase | First predicate | Immediate STOP | Retry | Recovery | Human approval | Release | Next gate |
|---|---|---|---|---|---|---|---|---|
| ROLLBACK-STOP-ROW-1 | main_push | HOLD_MAIN_PUSH_ACK_AMBIGUOUS | yes | no | read_only_classify | yes | BLOCKED | MAIN-INTEGRATION-RECOVERY |
| ROLLBACK-STOP-ROW-2 | deployment | DEPLOYMENT_NOT_FOUND | yes | no | read_only_classify | yes | BLOCKED | PRODUCTION-DEPLOYMENT-VERIFICATION |
| ROLLBACK-STOP-ROW-3 | deployment | DEPLOYMENT_BUILDING | yes | no | read_only_classify | no | BLOCKED | PRODUCTION-DEPLOYMENT-VERIFICATION |
| ROLLBACK-STOP-ROW-4 | deployment | DEPLOYMENT_FAILED | yes | no | forward_fix | yes | BLOCKED | PRODUCTION-DEPLOY-FORWARD-FIX |
| ROLLBACK-STOP-ROW-5 | deployment | DEPLOYMENT_COMMIT_MISMATCH | yes | no | read_only_classify | yes | BLOCKED | PRODUCTION-DEPLOYMENT-VERIFICATION |
| ROLLBACK-STOP-ROW-6 | deployment | DEPLOYMENT_BINDING_MISMATCH | yes | no | read_only_classify | yes | BLOCKED | PRODUCTION-DEPLOYMENT-VERIFICATION |
| ROLLBACK-STOP-ROW-7 | preflight | HOLD_PREFLIGHT_MISMATCH | yes | no | read_only_classify | yes | BLOCKED | PRODUCTION-MIGRATION-PREFLIGHT-REVIEW |
| ROLLBACK-STOP-ROW-8 | migration_apply | TRANSPORT_FAILED_BEFORE_BEGIN | yes | no | read_only_classify | yes | BLOCKED | PRODUCTION-MIGRATION-RECOVERY |
| ROLLBACK-STOP-ROW-9 | migration_apply | SQL_FAILURE_BEFORE_COMMIT | yes | no | read_only_classify | yes | BLOCKED | PRODUCTION-MIGRATION-RECOVERY |
| ROLLBACK-STOP-ROW-10 | migration_apply | TRANSPORT_FAILED_AFTER_COMMIT_SEND | yes | no | read_only_classify | yes | BLOCKED | PRODUCTION-MIGRATION-RECOVERY |
| ROLLBACK-STOP-ROW-11 | migration_apply | DEFINITIVE_ROLLBACK | yes | no | read_only_classify | yes | BLOCKED | PRODUCTION-MIGRATION-RECOVERY |
| ROLLBACK-STOP-ROW-12 | postcheck | HISTORY_SCHEMA_DISAGREEMENT | yes | no | read_only_classify | yes | BLOCKED | PRODUCTION-MIGRATION-RECOVERY |
| ROLLBACK-STOP-ROW-13 | postcheck | PRODUCTION_CHAIN_HOLD_OBJECT_MISMATCH | yes | no | read_only_classify | yes | BLOCKED | PRODUCTION-MIGRATION-RECOVERY |
| ROLLBACK-STOP-ROW-14 | postcheck | PRODUCTION_CHAIN_HOLD_SCHEMA_CACHE | yes | no | read_only_classify | yes | BLOCKED | PRODUCTION-MIGRATION-RECOVERY |
| ROLLBACK-STOP-ROW-15 | runtime | UNEXPECTED_LIVE_TRAFFIC_INCIDENT | yes | no | forward_fix | yes | BLOCKED | PRODUCTION-INCIDENT-RECOVERY |
| ROLLBACK-STOP-ROW-16 | compatibility | HOLD_COMPATIBILITY_UNPROVEN | yes | no | read_only_classify | yes | BLOCKED | PRODUCTION-COMPATIBILITY-AUDIT-REVIEW |
| ROLLBACK-STOP-ROW-17 | preflight | HOLD_REQUIRED_APPLY_SET_AMBIGUOUS | yes | no | read_only_classify | yes | BLOCKED | PRODUCTION-MIGRATION-PREFLIGHT-REVIEW |
| ROLLBACK-STOP-ROW-18 | migration_apply | HOLD_APPLY_SET_CHANGED_AFTER_APPROVAL | yes | no | read_only_classify | yes | BLOCKED | PRODUCTION-MIGRATION-PREFLIGHT-REVIEW |
| ROLLBACK-STOP-ROW-19 | migration_apply | HOLD_UNAPPROVED_VERSION_REQUESTED | yes | no | read_only_classify | yes | BLOCKED | PRODUCTION-MIGRATION-APPLY-AUTHORITY-REVIEW |
| ROLLBACK-STOP-ROW-20 | deployment | HOLD_DEPLOY_BEFORE_COMPATIBILITY_AUDIT | yes | no | read_only_classify | yes | BLOCKED | PRODUCTION-COMPATIBILITY-AUDIT-REVIEW |

<!-- ROLLBACK-STOP-MATRIX-END -->

Rules:

- Ambiguous main push: **no retry**
- Ambiguous deploy: **no retry / no manual redeploy**
- Ambiguous COMMIT: **no retry**
- Automatic rollback: **forbidden**
- After main push: history rewrite **forbidden**
- Post-push fixes: forward-fix/revert only with separate Human approval

---

## Separate gates (not combined)

| Action | Allowed in this runbook? |
|---|---|
| Production purchase smoke | No (after `PRODUCTION_CHAIN_GREEN`) |
| Production controlled deletion | No (after purchase wave) |
| Webhook Replay | No |
| Manual DB cleanup | No |
| Automatic migration retry after COMMIT send | No |

## Final handoff

Next gate after commit/push of these artifacts:

`CATEGORY-1-M55-PRODUCTION-DEPLOYMENT-MIGRATION-RUNBOOK-COMMIT-AND-PUSH-PLANNING`

Production execution requires separate Human approval with signed authority object bound to exact main commit and migration registry SHA.

**Production execution authorized now: false**

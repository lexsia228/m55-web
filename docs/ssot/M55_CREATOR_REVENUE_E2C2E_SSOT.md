# M55 Creator Revenue / E2C2E SSOT

Status: **ACTIVE / HUMAN-APPROVED ROADMAP CONTRACT**

**IMPLEMENTATION STATUS:** CREATOR CASH INFRASTRUCTURE **NOT IMPLEMENTED**

Sole executable CURRENT/NEXT authority remains `docs/ssot/M55_EXECUTION_STATE.json`. This document is the durable planning contract for the Creator Revenue program.

Machine-first compliance / payout architecture annex: `docs/ssot/M55_CREATOR_COMPLIANCE_AND_PAYOUT_AUTOMATION_SSOT.md`

Affiliate-first Stripe / payout / Japan tax-legal annex: `docs/ssot/M55_CREATOR_AFFILIATE_STRIPE_TAX_LEGAL_SSOT.md`

Human-frozen Creator Affiliate operating-model delta: `docs/ssot/M55_CREATOR_AFFILIATE_OPERATING_MODEL_SSOT.md` (Rev4 FINAL)

Commercial/legal/tax evidence pack: `docs/evidence/M55_CREATOR_REVENUE_COMMERCIAL_LEGAL_TAX_EVIDENCE_2026-09-09.md`

Benchmark-independence / Creator-acceptance evidence: `docs/evidence/M55_CREATOR_AFFILIATE_BENCHMARK_INDEPENDENCE_AND_CREATOR_ACCEPTANCE_EVIDENCE_2026-09-09.md`

Frozen affiliate benchmark / target architecture annex: `docs/ssot/M55_CREATOR_AFFILIATE_BENCHMARK_TARGET_ARCHITECTURE_SSOT.md`

Parallel multi-agent operating model: `docs/ssot/M55_MULTI_AGENT_PARALLEL_OPERATING_MODEL_SSOT.md` — mandatory process reference whenever Creator Revenue runs concurrently with UIUX or other AI lanes; does not change R1→R8 order or implementation authority.

**Trust / ledger / payout control detail lives in the annex.** This parent SSOT retains economics, lane contracts, and roadmap authority only.

`CREATOR_EARNINGS_TRANSPARENCY = REQUIRED`

`CREATOR_COMMISSION_LEDGER_APPEND_ONLY = TRUE`

`STRIPE_HOSTED_PAYOUT_ONBOARDING_PREFERRED = TRUE`

`SELF_REFERRAL_AND_CIRCULAR_ABUSE_MACHINE_BLOCK = REQUIRED`

`CREATOR_PAYOUT_BLOCK_REASON_MUST_BE_ACTIONABLE = TRUE`

`FOUNDING_CREATOR_EXCEPTION_REVIEW_MUST_BE_HIGH_TRUST = TRUE`

`EARNINGS_TRANSPARENCY_IS_A_CREATOR_ACQUISITION_ASSET = TRUE`

`CREATOR_PROGRAM_V1 = AFFILIATE_FIRST`

`AFFILIATE_V1_MANDATORY_DELIVERABLE = NONE`

`AFFILIATE_V1_MANDATORY_POSTING_SCHEDULE = NONE`

`STRIPE_CONNECT_CHARGE_THEN_TRANSFER = REQUIRED`

`STRIPE_CONNECT = REQUIRED`

`STRIPE_ACCOUNTS_MODEL = ACCOUNTS_V2`

`CONNECTED_ACCOUNT_DASHBOARD = EXPRESS`

`CHARGE_MODEL = SEPARATE_CHARGES_AND_TRANSFERS`

`PAYOUT_BATCHING_REQUIRED = TRUE`

`LEGAL_PAYMENT_DEADLINE_OVERRIDES_ECONOMIC_THRESHOLD = TRUE_IF_APPLICABLE`

`M55_PAYOUT_COST_PASS_THROUGH_OBJECTIVE = HUMAN_APPROVED`

`STANDARD_PAYOUT_COST_ECONOMIC_BEARER = CREATOR`

`PAYOUT_FEE_IS_SEPARATE_M55_SERVICE_CONSIDERATION = TRUE`

`CREATOR_AUTHORIZES_DISCLOSED_CONTRACTUAL_SETOFF_AT_PAYOUT = TRUE`

`AFFILIATE_BENCHMARK_SHORTLIST_V1 = FROZEN_SIX`

`TARGET_AFFILIATE_ARCHITECTURE = M55_NATIVE_CONTROL_PLANE_PLUS_STRIPE_MONEY_RAIL`

`THIRD_PARTY_AFFILIATE_SAAS_RUNTIME_DEPENDENCY_V1 = NONE_BY_DEFAULT`

Zero-omission traceability matrix and canonical development order: `docs/ssot/M55_ROADMAP.md`

---

## A-00. Rev4 operating-model reconciliation (Human-frozen 2026-09-13)

This parent SSOT remains the Creator Revenue program/roadmap contract. Frozen operating-model values below are owned by `docs/ssot/M55_CREATOR_AFFILIATE_OPERATING_MODEL_SSOT.md`. R1 Four Surface Creator Readiness remains **CLOSED GREEN**. R2 is **CLOSED GREEN** — Human final R2 acceptance 2026-09-13. R3 is **CLOSED GREEN** — PR #204 merged, Human Preview visual GREEN, and Production READY at `e8d9773cd7a04830f4cdb1208fbe2aa811027114`. R4 `M55-CREATOR-DISTRIBUTION-FOUNDATION` is **CLOSED GREEN** — PR #210 **MERGED** at `a23ce3188cf874521d6cfc750072cd95d34e60d0`, feature head `5b3d3689232f64af2c1136979872bfc7b9fbe7df`, Human visual **GREEN**, Production **READY** at exact merge SHA, Creator production routes **3/3 HTTP 200**. R5 `ATTRIBUTION_AND_COMPLIANCE` is **CLOSED GREEN**. R6 `COMMISSION_LEDGER` is **CLOSED GREEN**. R7 `CREATOR_DASHBOARD` is **CLOSED GREEN** on Production — main merge `20744bfca0ec6d00f211910680285ade6fc22106` (`feat/m55-r7-creator-dashboard-v1`). Executable CURRENT/NEXT is R8 `PAYOUT_AND_SETTLEMENT` (**SELECTED** — not Production-complete). R8 source exists locally on `feat/m55-r8-a-provider-onboarding-v1` (**LOCAL IMPLEMENTED** on isolated feature branch only); formal isolated E2E GREEN, PR/CI merge, Production settlement, and provider runtime activation remain **NOT** done. Creator cash remains **NOT IMPLEMENTED**. `PRODUCTION_CASH_ACTIVATION = FALSE`. Provider executable status remains `UNSELECTED`; provider runtime is not activated. Stripe Connect remains target architecture only.

Executable provider status remains `stripePayoutProviderStatus = UNSELECTED` in `docs/ssot/M55_EXECUTION_STATE.json` until the separate provider/runtime activation gate updates executable state. This does not reopen or weaken the frozen target architecture `STRIPE_CONNECT = REQUIRED`.

Current operator branch:

```text
M55_OPERATOR_FORM = SOLE_PROPRIETOR
M55_EMPLOYEE_COUNT = 0
M55_IS_SALARY_PAYER = FALSE
JFTC_PRECLEARANCE_REQUIRED = FALSE
NTA_PRECLEARANCE_REQUIRED = FALSE
LEGAL_COUNSEL_PRECLEARANCE_REQUIRED = FALSE
TAX_ACCOUNTANT_PRECLEARANCE_REQUIRED = FALSE
OPTIONAL_PROFESSIONAL_REVIEW = RISK_REDUCTION_ONLY
```

Creator Program v1:

```text
CREATOR_PROGRAM_V1 = AFFILIATE_FIRST
CREATOR_PROGRAM_MODEL = URL_ONLY_VOLUNTARY_REFERRAL
MANDATORY_POSTING = FALSE
MANDATORY_DELIVERABLE = FALSE
POSTING_QUOTA = FALSE
EXCLUSIVITY = FALSE
CREATOR_RECRUITMENT_COMMISSION = PROHIBITED
FOUNDING_CREATOR_COHORT_TARGET = 20
```

Commission rate schedule uses exact half-open boundaries against `FIRST_FINAL_CREATOR_APPROVED_AT` and `ELIGIBLE_CUSTOMER_PAYMENT_SUCCEEDED_AT`:

```text
50%: [FIRST_FINAL_CREATOR_APPROVED_AT, +180d)
40%: [+180d, +365d)
30%: [+365d, infinity)
```

50% is once per Creator economic identity. Reapplication, new account, email, social handle, referral token, Stripe account, deactivation, or reactivation must not reset the founding rate.

Canonical payment-success / rate timestamp:

```text
ELIGIBLE_CUSTOMER_PAYMENT_SUCCEEDED_AT =
  Event.created of the first accepted canonical payment_intent.succeeded
  for the Stripe PaymentIntent
```

Forbidden as rate authority: `PaymentIntent.created`, `webhook_received_at`, M55 processing timestamps.

Launch Affiliate product allowlist:

```text
AFFILIATE_ELIGIBLE_PRODUCTS_V1 = M55_PREMIUM_REPORT_LIGHT + M55_PREMIUM_REPORT_FULL
ADDITIONAL_INTERPRETATION_COMMISSION_ELIGIBLE_V1 = FALSE
```

Attribution:

```text
ATTRIBUTION_WINDOW_DAYS = 30
ATTRIBUTION_METHOD = LAST_QUALIFIED_DIRECT_CREATOR_TOUCH
MAX_CREATORS_PER_PURCHASE = 1
RETROACTIVE_ATTRIBUTION = PROHIBITED
```

Existing free users may be commissionable for the first eligible paid conversion. Prior paid revenue is not retroactively commissionable. Upgrade commission uses actual incremental collected revenue only.

```text
REFERRAL_CUSTOMER_DISCOUNT_AT_LAUNCH = OFF
COMMISSION_REVIEW_WINDOW_DAYS = 30
CREATOR_COMMISSION_QUOTED_AMOUNT = TAX_INCLUSIVE_TOTAL_CONTRACTUAL_CONSIDERATION
AUTOMATIC_PLUS_10_PERCENT_CLAIM = PROHIBITED
DEFAULT_WITHHOLDING_RATE = 0
```

Commissionable revenue is deterministic: do not double-subtract discounts; refunds/disputes are append-only recomputes. Payable balance is a derived projection. Mutable wallet financial authority is prohibited.

Payout policy:

```text
STANDARD_PAYOUT_THRESHOLD_JPY = 20_000
STANDARD_PAYOUT_CADENCE = MONTHLY
STANDARD_PAYOUT_DAY_OF_MONTH = 15
STANDARD_PAYOUT_BATCH_CUTOFF = PRIOR_CALENDAR_MONTH_END_23_59_59_JST
PAYOUT_APPLICATION_REQUIRED = FALSE
BELOW_THRESHOLD_TREATMENT = CARRY_OVER_NO_FORFEITURE
TAIL_SETTLEMENT_TRIGGER_AGE_DAYS = 180
TAIL_AGE_ANCHOR = OLDEST_UNSETTLED_PAYABLE_AT
PAYOUT_DUE_AT = earliest applicable of STANDARD_PAYOUT_DUE_AT / TAIL_DUE_AT / APPLICABLE_LEGAL_DUE_AT
```

Founding 180-day rate window and tail-settlement 180-day age are separately named and must not be conflated.

Payout fee:

```text
STANDARD_PAYOUT_FEE_BASE_JPY = 770
STANDARD_PAYOUT_FEE_BASE_PAYABLE_JPY = 20_000
STANDARD_PAYOUT_FEE_INCREMENT_BPS = 55
excess_jpy = MAX(SETTLEMENT_PAYABLE_JPY - 20_000, 0)
increment_tens = (excess_jpy * 55 + 99_999) // 100_000
STANDARD_PAYOUT_PROCESSING_FEE_JPY = 770 + 10 * increment_tens
TAIL_EFFECTIVE_PAYOUT_FEE_JPY = MIN(standard fee, FLOOR(SETTLEMENT_PAYABLE_JPY * 0.25))
STANDARD_PAYOUT_COST_ECONOMIC_BEARER = CREATOR
M55_STANDARD_PAYOUT_SUBSIDY = PROHIBITED_BY_DEFAULT
```

One fee per economic instruction/retry chain. No negative payout. No fee-caused forfeiture. Customer card-processing fee remains M55 cost. Account Debit default OFF. JP Instant Payout v1 OFF.

Stripe rail:

```text
CONNECTED_ACCOUNT_PAYOUT_SCHEDULE_V1 = MANUAL
CONNECTED_ACCOUNT_MANUAL_HOLD_MAX_DAYS_JP = 90
NO_STRIPE_TRANSFER_BEFORE_PAYOUT_BATCH_LOCK = TRUE
CREATOR_PAYABLE_CASH_COVERAGE_RATIO = 100%
```

Launch scope: Japan resident / JPY / JP bank / 18+. Nonresident cash blocked. My Number collection OFF for ordinary v1.

Actual Stripe account pricing/tax invoice must be verified before Production cash activation. No external professional approval token is required.

Late refund/chargeback waterfall is owned by Operating Model §26. Canonical persisted commission/payout state names remain the existing repo vocabulary.

---

## A-00A. Completed capability / no-replay registry

This section is normative for implementation reuse.

### General no-replay rule

- R4/R5/R6 are **CLOSED GREEN**.
- Their completed capabilities **MUST** be reused by R7/R8.
- Do not recreate, replace, or independently redesign these capabilities merely because a later stage needs them.
- A new chat, missing conversational memory, reassurance request, or stale subordinate comment is **NOT** an invalidator.
- Reopening requires an actual changed dependency, discovered production defect, changed policy/contract, or explicit Human authorization.
- **CLOSED_GREEN** does **NOT** mean Creator payout/cash is active.
- R7 is **CLOSED GREEN** on Production; do not reimplement R7 dashboard/referral read models.
- R8 **SELECTED** does **NOT** mean Production payout/settlement is complete; `payoutSettlementStatus = NOT_IMPLEMENTED` remains authoritative for executable Production settlement.
- R8 **Production DB introduction** (`productionDbIntroductionStatus`) may be **CLOSED GREEN** on Production while `payoutSettlementStatus` remains **NOT_IMPLEMENTED** — schema/history/postcheck only; not provider runtime, not cash, not Revenue Ready.

### R4 — `M55-CREATOR-DISTRIBUTION-FOUNDATION`

**Status:** **CLOSED_GREEN / NO_REIMPLEMENT**

**Completed/reusable substrate:**

- Creator application submission
- current Creator terms-version acceptance binding
- review / approval evidence flow
- application status lifecycle
- Creator profile status lifecycle: `APPROVED_PENDING_ACTIVATION`, `ACTIVE`, `SUSPENDED`, `REVOKED`
- Creator portal application/profile status read model
- existing Creator entry surfaces/routes already closed under R4

**Representative source owners:**

- `lib/m55/creatorDistribution/contract.ts`
- `lib/m55/creatorDistribution/repository.ts`
- `lib/m55/creatorDistribution/review.ts`

**Explicitly NOT claimed as R4-complete:**

- Creator-facing referral URL issuance/management
- Creator visit/click/conversion analytics
- Creator earnings dashboard
- payout execution

### R5 — `ATTRIBUTION_AND_COMPLIANCE`

**Status:** **CLOSED_GREEN / NO_REIMPLEMENT**

**Completed/reusable substrate:**

- opaque Creator tracking token wire/digest model
- `m55_creator_referral_links` registry resolution
- ACTIVE link validation
- Creator profile identity / ACTIVE eligibility validation
- Creator touch ingest
- authenticated direct Creator-link qualification path
- pre-authentication continuation path
- continuation cookie / qualified-touch admission
- self-referral fail-closed behavior
- 30-day attribution window
- `LAST_QUALIFIED_DIRECT_CREATOR_TOUCH` policy
- max one Creator per eligible purchase
- retroactive attribution prohibited
- purchase-attempt attribution lock
- checkout-session binding
- purchase-attempt terminalization / canonical purchase attribution machinery

**Representative runtime/source owners:**

- `lib/m55/attribution/r5CreatorTrackingToken.ts`
- `app/api/m55/attribution/creator-touch/route.ts`
- `app/m55/attribution/creator-touch/continue/page.tsx`
- `lib/m55/attribution/r5TouchIngestContract.ts`
- `lib/m55/attribution/r5PurchaseAttemptContract.ts`
- accepted R5 migrations/RPC contracts

**Important semantic guard:**

`creatorReferralStatus = NOT_IMPLEMENTED` **MUST NOT** be interpreted as: "R5 referral/attribution backend does not exist."

Its current meaning is: the Creator-facing referral product surface for R7 is not yet complete.

The existing R5 tracking/attribution substrate remains **CLOSED_GREEN** and reusable.

Historical/subordinate comments such as `R5A_SEMANTICS_FROZEN_RUNTIME_NOT_IMPLEMENTED` or prose claiming R5-B/R5-C are still unimplemented **must NOT** override current executable state plus accepted R5 runtime closure.

Do **NOT** modify those TypeScript files in this docs-only gate.

### R6 — `COMMISSION_LEDGER`

**Status:** **CLOSED_GREEN / NO_REIMPLEMENT**

**Completed/reusable substrate:**

- purchase money evidence
- refund economic evidence
- dispute/chargeback economic evidence
- commission calculation/version bindings
- rate-schedule/version bindings
- eligible-product policy/version bindings
- canonical commission states: `COMMISSION_PENDING_COMPLIANCE_REVIEW`, `COMMISSION_HOLD`, `COMMISSION_PAYABLE`, `COMMISSION_REVERSED`, `COMMISSION_ADJUSTED`
- original commission recording
- commission reconciliation
- due-commission reconciliation contract
- immutable/append-only economic correction model
- Stripe webhook wiring into the R6 commission-ledger pipeline

**Representative runtime/source owners:**

- `lib/m55/commission/r6PurchaseMoneyEvidenceContract.ts`
- `lib/m55/commission/r6EconomicEventEvidenceContract.ts`
- `lib/m55/commission/r6CommissionLedgerContract.ts`
- `app/api/stripe/webhook/route.ts`
- `supabase/migrations/20260927200000_m55_r6_commission_ledger_v1.sql`

**Explicitly NOT claimed as R6-complete:**

- payout execution
- Stripe Connect onboarding
- KYC provider mutation
- payout batches
- transfers
- bank payout lifecycle
- returned/failed payout recovery
- real-money activation

### R7 implementation boundary

R7 must consume the completed R4/R5/R6 substrate.

R7 owns only the still-missing Creator-facing/read-model product surface, including as applicable:

- Creator referral/link presentation/management
- source-backed performance/conversion exposure; qualified Creator touches must not be relabelled as raw visits/clicks, and unsupported metrics remain explicitly unavailable
- earnings/commission state visibility
- commission explainability
- rate/policy visibility
- payout readiness/block reason/expectation display
- privacy-safe event/purchase references
- export
- compliance/appeal surface integration

Do not turn this docs patch into an implementation specification beyond the already-frozen R7 scope.

### R8 boundary

R8 **payout/settlement execution** remains **NOT_IMPLEMENTED** (`payoutSettlementStatus = NOT_IMPLEMENTED`). Production **DB schema introduction** (P3 + Settlement migration APPLY + AFTER_BATCH_B POSTCHECK) is **CLOSED GREEN** — see `r8ProductionDbIntroductionClosureTransition` in `docs/ssot/M55_EXECUTION_STATE.json`.

Preserve:

- `PRODUCTION_CASH_ACTIVATION = FALSE`
- `stripePayoutProviderStatus = UNSELECTED`
- `payoutSettlementStatus = NOT_IMPLEMENTED` until a separate Human-authorized payout/provider program closure

Post-R8 sequence remains unchanged.

---

## A-00B. R7 implementation-plan freeze / no-replay registry (Human-approved 2026-10-08)

This section is the durable implementation-plan authority for R7 `CREATOR_DASHBOARD`. It freezes the completed read-only planning/Codex/Human decisions so a new chat or implementer does **not** repeat the planning audit.

**Plan status:** `FROZEN_GREEN`  
**Independent audit:** `R7_IMPLEMENTATION_PLAN_CODEX_GREEN_READY_FOR_HUMAN_FREEZE` · P0 = 0 · P1 = 0  
**Human decisions required:** `NONE`  
**Runtime status:** R7 is **CLOSED GREEN** on Production. R8 remains **SELECTED** with **LOCAL IMPLEMENTED** source only on the isolated feature branch; this freeze does **not** claim Production settlement, provider activation, payout/cash, or formal isolated E2E GREEN.

### Human-frozen R7 v1 decisions

```text
R7_V1_REFERRAL_CARDINALITY = ONE_CANONICAL_ACTIVE_URL_PER_CREATOR
R7_V1_POST_TOUCH_DESTINATION = /home
R7_V1_PERFORMANCE_METRIC_POLICY = NO_SYNTHETIC_OR_RELABELLED_METRICS
R7_V1_EXPORT_REQUIRED_FOR_R7_CLOSURE = TRUE
R7_DISPLAY_REFERENCE_DECISION = NO_HMAC_DISPLAY_REFERENCE_NEEDED
R7_MIGRATION_CLASSIFICATION = R7_MINIMAL_SCHEMA_GUARD_MIGRATION_REQUIRED
M55_CREATOR_REFERRAL_TOKEN_HMAC_SECRET_V1 = IMMUTABLE_FOR_TOKEN_VERSION_V1
```

### No-replay / ownership boundary

- R4/R5/R6 remain **CLOSED_GREEN / NO_REIMPLEMENT** and must be reused.
- R7 dashboard ownership is `/creator/dashboard`; do **not** expand R4 `/creator/portal` into the R7 dashboard. R4 may receive only a narrow handoff link and stale-notice correction.
- Dashboard/compliance historical reads remain available to the authenticated owner for owned `ACTIVE`, `SUSPENDED`, or `REVOKED` Creator profiles.
- Referral issue/rotate requires an `ACTIVE` Creator whose referral capability is currently permitted.
- R8 remains **NOT_IMPLEMENTED**. `PRODUCTION_CASH_ACTIVATION = FALSE` and `stripePayoutProviderStatus = UNSELECTED`.

### Referral invariant / migration boundary

The durable referral owner is `creator_economic_identity_id`.

R7 requires one new forward-only migration. Historical R5/R6 migrations must not be edited. Permitted migration scope is only:

1. fail-closed duplicate-ACTIVE precondition;
2. partial unique guard enforcing at most one `ACTIVE` referral row per `creator_economic_identity_id`;
3. transactional issue-or-get RPC;
4. transactional rotate RPC with `expectedActiveLinkId` stale-request guard;
5. service-role-only RPC execution;
6. the proven Creator-oriented read indexes required by the frozen bounded queries.

The migration must stop if duplicate ACTIVE rows already exist; it must not silently choose or retire a winner.

### Canonical referral token / public flow

Canonical Creator share form:

`https://<canonical-host>/m55/r#<token>`

Token v1 remains compatible with the existing R5 wire/digest contract:

- wire prefix `m55ct1.`;
- token body = unpadded base64url HMAC-SHA256 over the frozen purpose namespace + separator + canonical lowercase server-generated link UUID;
- the server generates the candidate link UUID **before** deriving the token/digest and invoking the RPC;
- `digestCreatorTrackingTokenV1()` remains unchanged;
- the RPC receives UUID + digest only;
- raw token is not persisted or explicitly logged;
- `token_digest` is never returned;
- only the owning Creator may receive the current share URL.

`M55_CREATOR_REFERRAL_TOKEN_HMAC_SECRET_V1` is server-only, high-entropy, fail-closed, and immutable for token version v1. Silent replacement is prohibited. Compromise recovery requires separately authorized token/key version advancement plus explicit rotation/reissue. Do not reuse Stripe, Clerk, or Supabase secrets.

Public entry `/m55/r` must capture/remove the URL fragment before its first network request, then delegate to the existing R5 `POST /api/m55/attribution/creator-touch` and existing continuation flow. No GET-side attribution mutation, client-provided redirect, or open redirect. After successful continuation, navigate to the fixed internal destination `/home`. The capture surface uses `Referrer-Policy: no-referrer` and `Cache-Control: private, no-store, max-age=0` and must not load third-party analytics/resources before fragment removal.

### R7 metric truth contract

Source-backed R7 v1 metrics may expose:

- qualified Creator touches;
- attributed conversions;
- eligible paid conversions;
- attributed sales;
- R6 commission activity;
- current commission entitlement by lifecycle;
- commissionable revenue and applicable existing rate/policy versions.

The following are explicitly unavailable until a separately authorized Creator-attributable upstream source exists:

```text
unique_tracked_visits = UNAVAILABLE
valid_Free_completions = UNAVAILABLE
visit_based_conversion_rate = UNAVAILABLE
```

`UNAVAILABLE` is a typed truth state: not numeric zero, not derived from qualified touches, not included in totals/denominators, and accompanied by a stable public explanation. Qualified touches must never be relabelled as visits/clicks/raw clicks/unique visitors.

### Commission / privacy / compliance boundary

- No second ledger.
- Current entitlement = latest `entitlement_after_event_jpy` once per normalized commission origin, grouped by `lifecycle_state_after_event`.
- `commission_delta_jpy` is activity only.
- `release_at_ms` is a review/release eligibility boundary, never a payout date.
- Public reason mapping uses a finite allowlist; unknown/internal reasons fall back to a safe generic public label.
- Every R7 private request independently binds Clerk session → own Creator profile → own `creator_economic_identity_id`; client-supplied Creator identity has no authority.
- Never expose purchaser PII, Stripe/payment/provider identifiers, token digests, buyer/touch digests or fingerprints, fraud/device/IP clusters, reviewer/internal evidence, bank/KYC/My Number data, raw internal economic IDs, or another Creator's data.
- Creator compliance adds only an owned, public-safe case/history GET; reviewer/private APIs are not reused directly.
- Display references use a versioned purpose-prefixed SHA-256 derivation from an existing random immutable UUID; no referral HMAC secret is required for display references.

### R7 export / performance bounds

R7 reconciliation export is mandatory for R7 closure:

- explicit UTC `from` / `to`;
- maximum range 366 days;
- maximum 10,000 rows;
- internal keyset pages max 500 rows;
- detect a 10,001st row and return a bounded-range error rather than silently truncate;
- privacy-safe fields only;
- CSV formula-injection defense for `=`, `+`, `-`, `@`, tab, and carriage-return prefixes;
- embedded CR/LF normalization plus ordinary CSV quoting.

All dashboard/history reads use bounded time ranges and keyset cursors. No materialized aggregate, second ledger, speculative index, or unbounded reviewer-style query is permitted.

### Frozen implementation allowlist

**NEW**

- `app/creator/dashboard/page.tsx`
- `app/creator/dashboard/CreatorDashboardClient.tsx`
- `app/creator/dashboard/dashboard.module.css`
- `app/api/creator/referrals/current/route.ts`
- `app/api/creator/referrals/issue/route.ts`
- `app/api/creator/referrals/rotate/route.ts`
- `app/api/creator/dashboard/route.ts`
- `app/api/creator/dashboard/export/route.ts`
- `app/api/creator/compliance/cases/route.ts`
- `app/m55/r/page.tsx`
- `app/m55/r/ReferralEntryClient.tsx`
- `lib/m55/creatorDashboard/creatorContext.ts`
- `lib/m55/creatorDashboard/referralToken.ts`
- `lib/m55/creatorDashboard/referralLifecycle.ts`
- `lib/m55/creatorDashboard/dashboardReadModel.ts`
- `lib/m55/creatorDashboard/publicReasonMap.ts`
- `lib/m55/creatorDashboard/displayReference.ts`
- `lib/m55/creatorDashboard/reconciliationExport.ts`

**MODIFY**

- `app/creator/_components/CreatorPortalPanel.tsx` — handoff link / stale-notice correction only
- `app/m55/attribution/creator-touch/continue/page.tsx` — fixed `/home` success navigation only
- `lib/m55/authRouting/routeAccessContract.ts`
- `lib/m55/authRouting/routeAccessContract.test.ts`
- `middleware.ts`

**MIGRATION**

- `supabase/migrations/20261008000000_m55_r7_creator_dashboard_v1.sql`

**TEST**

- `lib/m55/creatorDashboard/referralToken.test.ts`
- `lib/m55/creatorDashboard/referralLifecycle.local.test.ts`
- `lib/m55/creatorDashboard/dashboardReadModel.local.test.ts`
- `lib/m55/creatorDashboard/publicReasonMap.test.ts`
- `lib/m55/creatorDashboard/displayReference.test.ts`
- `lib/m55/creatorDashboard/reconciliationExport.test.ts`
- `lib/m55/creatorDashboard/referralLanding.test.ts`
- `lib/m55/creatorDashboard/creatorDashboardSurface.test.ts`

**ENV CONTRACT**

- `M55_CREATOR_REFERRAL_TOKEN_HMAC_SECRET_V1`

`app/creator/portal/page.tsx` is not required by the frozen plan. Anything outside this allowlist requires new diff-scoped justification and Human authorization.

### Validation / next-action rule

- R7 validation is R7-only plus narrow dependency tests for actually touched R4/R5/R6 boundaries.
- Do **not** replay complete R4/R5/R6 suites absent a real invalidator.
- This plan freeze is not implementation GO.
- Local source implementation, migration apply, env mutation, commit/push, PR/merge, Preview, Production, provider, and cash operations remain distinct authorization gates where applicable.
- Executable CURRENT/NEXT is owned solely by `docs/ssot/M55_EXECUTION_STATE.json`. Any wording that executable CURRENT/NEXT `remains CREATOR_DASHBOARD` reflects the **2026-10-08 plan-freeze historical snapshot only**; it is not the live CURRENT/NEXT after R7 Production CLOSED GREEN and the R8 `PAYOUT_AND_SETTLEMENT` control-plane advance (see execution state).

---

## A-0. Revenue decision no-regression policy (Human-approved 2026-09-06)

`M55_REVENUE_DECISION_NO_REGRESSION = TRUE`

Human-approved/frozen revenue decisions must **not** be re-opened, re-optimized, replaced, or reverted merely because:

- a new chat starts
- a new agent prefers another design
- reassurance is requested
- a previously reviewed competitor remains different
- implementation begins

A frozen decision may be reopened only by a real invalidator such as:

- applicable law/regulation conflict
- Stripe/provider incompatibility
- security/fraud defect
- actual measured negative unit economics
- material product-truth conflict
- Human explicitly changes the decision

**New chat/session is NOT an invalidator.**

---

## A. E2C2E term

- `E2C2E` is a Human shorthand.
- Do **not** invent or freeze an acronym expansion unless Human later defines it.
- Its normative meaning is the state-machine creator acquisition / attribution / purchase / commission / payout / re-sharing loop defined in this SSOT.

---

## B. Safe distribution loop

Normative conceptual flow uses the frozen §U **two-field orthogonal state model**:

`SHARE_READY`
→ `DIRECT_ATTRIBUTION_RECORDED`
→ `ELIGIBLE_PURCHASE_CONFIRMED`
→ commission state `COMMISSION_PENDING_COMPLIANCE_REVIEW`
→ optional commission state `COMMISSION_HOLD`
→ commission state `COMMISSION_PAYABLE`

Payout readiness is a **separate dimension**, not a continuation of the commission state machine. Once a commission is `COMMISSION_PAYABLE`, payout state may independently move through `PAYOUT_NOT_READY` / an applicable `PAYOUT_BLOCKED_*` state → `PAYOUT_QUEUED` → `PAYOUT_PROCESSING` → `PAYOUT_POSTED`.

Exceptional paths:

- `PURCHASE_REFUNDED` → canonical commission transition to `COMMISSION_REVERSED` or an append-only `COMMISSION_ADJUSTED` record as contract permits
- `CHARGEBACK` → `COMMISSION_REVERSED` or `COMMISSION_ADJUSTED` as contract permits
- `FRAUD_FLAG` → `COMMISSION_HOLD` → review → `COMMISSION_PAYABLE` / `COMMISSION_REVERSED` / `COMMISSION_ADJUSTED` as policy permits
- `PAYOUT_FAILED` / `PAYOUT_RETURNED` → payout reconciliation, not silent success

Non-canonical synonyms such as `COMMISSION_HOLD_REVIEW`, `PAYOUT_REQUESTED`, `VESTED`, `CANCELED`, and `PAID` must not be persisted as M55 state values.

---

## C. Anti-MLM / creator safety

Hard requirements:

- single-tier **DIRECT** referral only
- one eligible purchase can credit at most one directly attributed creator
- no upline/downline override commission
- no commission for merely recruiting creators
- no recursive compensation
- no joining fee
- no required purchase or inventory to qualify
- purchaser status is **not** required merely to be an eligible promoter
- Free user may become an approved promoter
- self-referral prevention
- circular-referral prevention
- duplicate identity/payment abuse detection
- fraud flag/hold/review lifecycle
- refund/chargeback commission reversal
- severe abuse may immediately disable referral capability
- forfeiture/partnership termination requires documented policy and Human review unless an already-approved safety rule mandates immediate stop
- no deceptive earnings promises
- no "easy money" / guaranteed-income claims
- creator must use approved M55 claims/disclosure assets

---

## D. Creator trust surface

Before creator revenue launch, creator must be able to understand:

- what M55 is
- exact product being recommended
- current public price/billing type
- what user receives
- refund/cancellation conditions
- support/contact route
- post-purchase recovery/revisit route
- how attribution works
- when a commission is merely pending
- why it may be held/reversed
- payout prerequisites
- payout timing/threshold once finalized
- disclosure requirements
- privacy/data boundary
- dispute/support route

Creator must **not** need to handle customer card details or recipient banking secrets directly when Stripe-hosted collection is available.

### D-b. Creator trust UX principles (Human-approved 2026-09-06)

External audit findings are **supporting evidence only**. Absorbed principles:

| Principle | Meaning |
|---|---|
| `CREATOR_PAYOUT_BLOCK_REASON_MUST_BE_ACTIONABLE` | blocked payout UX must explain commission validity, block reason, Creator next action, automatic system next action, expected review/retry, and appeal route |
| `FOUNDING_CREATOR_EXCEPTION_REVIEW_MUST_BE_HIGH_TRUST` | founding cohort risk signals → `AUTO_HOLD` → evidence → correction → machine re-scan → Human only if unresolved/material — no silent rejection |
| `EARNINGS_TRANSPARENCY_IS_A_CREATOR_ACQUISITION_ASSET` | factual launch messaging may emphasize explainable performance/earnings — does **not** change economics or permit guarantee claims |

**Rejected external overclaims (do not adopt):** 完全勝利 · 絶対的な信頼 · リスクを完全に潰す · "money safely stored" · escrow-like wording · exploitative competitor framing · Human-less = zero operational risk.

Product Truth / no-guarantee / no-escrow boundaries remain mandatory.

Detail: `docs/ssot/M55_CREATOR_COMPLIANCE_AND_PAYOUT_AUTOMATION_SSOT.md` §AU–§AX.

---

## E. Internal commission ledger — required architecture

M55 owns commission eligibility/accounting state.

`CREATOR_COMMISSION_LEDGER_APPEND_ONLY = TRUE`

Do **not** rewrite historical commission facts. Corrections use immutable adjustment entries (refund, chargeback, payout correction) referencing the originating commission/event.

At eligible Stripe-confirmed purchase:

- create idempotent internal commission event
- canonical `commission_state` initially `COMMISSION_PENDING_COMPLIANCE_REVIEW`

A creator-facing label such as “pending” does **not** create a second persisted state and does **not** mean money has been paid or irrevocably earned.

Only after:

- required refund/cancellation window
- fraud checks
- eligibility checks
- attribution checks
- chargeback state as defined by policy

may the canonical commission state become `COMMISSION_PAYABLE`. A creator-facing “PAYABLE” label may describe that state, but `VESTED` is not a canonical persisted state.

Only records with `commission_state = COMMISSION_PAYABLE` may enter payout execution.

Do **not** call this:

- Stripe escrow
- Connect escrow
- escrow

unless Stripe/legal authority explicitly approves an actual escrow product.

Exact duration, payout threshold, payout cadence, and final commission calculation base remain future gate decisions.

`TARGET_COMMISSION_RATE = 50%` remains:

- **HUMAN TARGET ONLY**
- **NOT** provider-approved
- **NOT** legal/tax-approved
- **NOT** final accounting basis
- **NOT** the permanent standard rate

Normative meaning after Human freeze (2026-09-06): `TARGET_COMMISSION_RATE = 50%` names the Human-approved **Founding Creator introductory acquisition rate** (`FOUNDING_CREATOR_INITIAL_RATE`).

It is:

- **not** the permanent standard rate
- **not** provider approval
- **not** legal/tax approval
- **not** payout-provider selection
- **not** authorization to activate creator cash infrastructure

---

## H. Two-lane reward architecture (Human-approved)

### General User lane

- cash payout = **PROHIBITED**
- cash-equivalent transferable balance = **PROHIBITED**
- open MLM / referral-income language = **PROHIBITED**
- Premium purchase must **not** automatically be a prerequisite for the ability to share/refer unless later legal review explicitly authorizes the exact mechanic

**Launch MVP frozen (2026-09-06):**

`GENERAL_USER_PRIMARY_V1 = FREE_COMPLETION_DIGITAL_UNLOCK`

Flow:

1. direct invite
2. distinct referred account
3. valid meaningful **Self Free** or **Pair Free** completion
4. abuse checks
5. bounded non-cash M55 digital unlock to referrer

Constraints:

- no purchase required
- no cash
- no transferable balance
- no generic points wallet
- no Premium chapter/content leakage
- no fixed 10% discount

Exact unlock content remains a later minimal product-boundary micro-spec.

`PAIR_INVITE_MUTUAL_ARTIFACT` / Shared Relationship Artifact = **`FUTURE_OPTIMIZATION_CANDIDATE`**

Do **not** make mutual Pair collaboration semantics a v1 requirement. Do **not** reopen CLOSED GREEN Pair architecture merely to implement v1 referral.

General User motivation principle: ordinary users should want to share because M55 creates self-expression, curiosity, relationship utility, reciprocity, useful/private personal insight, and polished shareable artifacts — **not** because they are promised cash income.

### Approved Creator lane

Cash commission requires all of:

- application
- M55 approval
- direct single-tier attribution
- compliant disclosure
- Product Truth / claims compliance
- refund/fraud/chargeback eligibility review

No open cash-affiliate lane without approval.

---

## I. Canonical creator rate schedule (Human-approved 2026-09-06)

**Supersession notice:** The earlier same-day provisional schedule (50% until 10 conversions / 90 days → 40% until 50 conversions / 180 days → 35% Founding Legacy → 30% Standard) is **SUPERSEDED BEFORE REMOTE PUBLICATION**. It must not be treated as a current active rule. Historical Decision Log entries may reference it only when clearly marked **SUPERSEDED**.

Preserve the literal verifier-required tokens above. Canonical active schedule:

| Rate name | Percent | Period |
|---|---|---|
| **FOUNDING_CREATOR_INITIAL_RATE** | **50%** | Day **0** through day **180** after creator approval |
| **FOUNDING_CREATOR_TRANSITION_RATE** | **40%** | Day **181** through day **365** after creator approval |
| **STANDARD_APPROVED_CREATOR_RATE** | **30%** | Day **366** onward unless a separately Human-approved Strategic Creator agreement applies |

Removed from active rules:

- first-10-conversion rate downgrade
- 50-conversion rate downgrade
- 90-day 50% end condition
- automatic **35%** Founding Legacy tier

Hard rules:

- **no** conversion-count-triggered rate downgrade
- **no** automatic MLM / downstream / volume-tree rates
- **no** retroactive reduction of already **PAYABLE** commission
- **PENDING** commission remains reversible according to refund, chargeback, fraud and eligibility rules
- Recording the frozen Creator commission schedule in this SSOT does not activate cash payouts by itself. Production cash activation still requires required runtime/provider/accounting implementation gates, actual Stripe account pricing/tax-invoice verification, actual operator tax/admin facts required by the accounting branch, and explicit Human Production GO. No external professional / JFTC / NTA preclearance token is required under the current frozen operator facts.

**Founding cohort (frozen 2026-09-06):** initial cohort = **20** manually approved creators.

Do **not** freeze an invented absolute program cash-exposure cap. Future absolute cash-exposure cap requires actual Human launch-budget authority. Performance-based Creator commission is itself acquisition cost; a successful positive-contribution Creator must **not** be automatically stopped merely because cumulative sales become large.

**Launch cash bonus:** `BONUS_NOT_NEEDED_AT_LAUNCH` — 50% for six months is already the headline acquisition economics.

---

## I-b. Rate determination rule (Human-approved 2026-09-06)

Creator tenure begins at **`CREATOR_APPROVED_AT`**.

For each eligible purchase, the commission percentage is determined by the creator tenure at the **eligible purchase event** — use the Stripe-confirmed eligible purchase event / authoritative internal purchase event time once implemented, **not** the later payout date.

A commission may remain **PENDING** during refund/fraud review. The rate must **not** decrease merely because the creator crosses day 180 or day 365 while that existing commission is **PENDING**.

**PENDING** may still be reversed, canceled, held, or declined for refund, chargeback, fraud, attribution, or eligibility reasons.

Once a commission is **PAYABLE**: **NO RETROACTIVE RATE REDUCTION**.

---

## I-c. Strategic Creator exception (Human-approved 2026-09-06)

After the first **365** days, a creator may receive a separately Human-approved **Strategic Creator** agreement.

Target range: **35%–40%**.

This is **NOT**:

- automatic
- guaranteed
- lifetime
- based on number of recruited creators
- based on downline sales
- MLM hierarchy

Possible future Human review inputs: incremental eligible sales, conversion quality, refund rate, chargeback rate, fraud history, claims/disclosure compliance, audience-product fit, brand safety, creator collaboration quality.

Recruitment / downline / network-tree activity must **never** improve rate.

Default after day 365 remains: **30%**.

---

## J. COMMISSIONABLE_REVENUE (commission base)

**COMMISSIONABLE_REVENUE** means the eligible customer amount actually collected after discounts, excluding consumption tax, excluding refunded amounts, excluding charged-back amounts, and excluding reversed or otherwise ineligible amounts.

Creator percentage is calculated against **COMMISSIONABLE_REVENUE**.

M55 bears ordinary payment-processing fees. Do **not** silently deduct Stripe processing fees from the advertised creator percentage base.

Any legally required withholding/tax treatment on creator payout is a separate payout/tax obligation and does **not** redefine the commercial percentage.

Do **not** invent tax certainty in this SSOT.

---

## K. Payout economic rule

- never payout once per purchase
- payout execution must aggregate creator commission by period/threshold
- exact payout threshold, cadence, due-date, and fee formula are **frozen by Rev4 Operating Model** — see §A-00
- internal `PENDING` is **not** escrow
- only `COMMISSION_PAYABLE` may enter payout execution
- `NO_STRIPE_TRANSFER_BEFORE_PAYOUT_BATCH_LOCK = TRUE`

Stripe target money rail: **REQUIRED** Connect · Accounts v2 · Express · Separate Charges and Transfers.

Runtime/provider mutation and Production cash activation remain unauthorized. Creator cash infrastructure remains: **NOT_IMPLEMENTED**

---

## L. Program stop-loss (Human-approved 2026-09-06, corrected)

M55 must **not** solve an uneconomic cohort by retroactively cutting the promised rate window for already approved compliant creators.

If economics become unsafe, M55 may:

- stop admitting **new** Founding Creators
- close a future cohort
- pause future campaigns
- change terms for **future** approvals
- reduce future cohort rates after Human approval

Existing creator commissions remain subject to fraud, self-referral, circular referral, refund, chargeback, eligibility, claims/disclosure violations, and partnership suspension rules. Those are safety/enforcement rules — **not** arbitrary retroactive rate cuts.

### Corrected stop-loss principles (not arbitrary percentage matrix)

| Event | Action |
|---|---|
| `CONFIRMED_SELF_REFERRAL` | objective rejection |
| `CONFIRMED_CIRCULAR_REFERRAL` | objective rejection / creator pause as policy permits |
| `CONFIRMED_DUPLICATE_COMMISSION` | objective cancellation |
| refund/chargeback on related transaction | reversal/cancellation per state/policy |
| Stripe/provider risk warning | immediate automated payout/referral **PAUSE** + review |
| **first observed chargeback** in small launch cohort | **HUMAN REVIEW** — do not wait for 2% threshold |
| creator concentration > **35%** | diversification/dependency **REVIEW** only |
| creator-attributed contribution margin ≤ **0** after required variable costs | program economic **HARD STOP** |
| positive but materially deteriorating contribution | **HUMAN REVIEW** / future cohort admission pause |

High concentration alone is **not** misconduct. A creator producing >50% of attributable revenue must **not** be automatically stopped when fraud is absent, claims compliance is GREEN, refund/dispute quality is acceptable, and contribution remains positive.

Still externally/open operationally before activation:

- actual Human absolute cash-exposure budget if desired
- provider payout costs
- legal/tax deadlines
- provider supportability
- refund/fraud reserve assumptions
- payout threshold/cadence
- exact statistically meaningful rate thresholds (after sufficient volume)

Therefore **50%** must **NOT** become live merely because this SSOT records it.

**R2-B2 Japan current-operator legal/tax design is frozen for present facts.** External professional/JFTC/NTA preclearance is **not** required. Actual tax/admin facts and Stripe account pricing/tax invoice remain activation evidence inputs, not business-design blockers. Core Stripe feasibility is **CONFIRMED**; Connect is the **REQUIRED** target money rail. R2 remains **ACTIVE** until repo/Terms/reconciliation closure. This docs gate does **not** close R2 or advance CURRENT/NEXT.

---

## L-b. Solo-builder economic advantage (Human-approved 2026-09-06)

M55 is solo-built / extremely low payroll-overhead compared with a conventional organization. This is a legitimate structural advantage.

M55 should use it to:

- keep fixed acquisition overhead low
- allocate more contribution margin to performance-based Creator CAC
- maintain unusually strong Creator economics during launch
- invest in UI/UX and creator-safe share assets
- iterate quickly
- stop bad experiments quickly
- concentrate spend on proven incremental acquisition

This does **NOT** mean: infinite free money, permanent uneconomic subsidy, reckless discounting, lowering product quality, or misleading earnings claims.

Strategic objective: **RAPID LEGITIMATE MARKET-SHARE ACQUISITION WITH CAPPED DOWNSIDE AND REVERSIBLE EXPERIMENTS.**

---

## L-c. Why six months at 50% (Human-approved 2026-09-06)

A one-time 2026-09-05/06 market benchmark found current major affiliate programs using aggressive introductory / first-year economics, including high first-month/first-period rates and a current 50% first-year SaaS example.

These external program rates are **DATED RESEARCH EVIDENCE** — **NOT** timeless SSOT facts.

M55 chooses six months at 50% because:

- 50% is commercially conspicuous enough for launch
- M55 has low fixed payroll overhead
- M55 current paid products are relatively low-priced one-time digital purchases rather than high-LTV recurring SaaS
- six months gives strong creator incentive without committing an unvalidated first-year 50% subsidy
- successful creators should not be punished by conversion-count rate cliffs
- months 7–12 at 40% retain strong economics while providing an evidence-based normalization path
- year 2 default 30% creates a sustainable standard program baseline

---

## L-d. Creator product experience principle (Human-approved 2026-09-06)

Creator acquisition must **not** compete on percentage alone.

M55's creator advantage should combine:

- strong launch economics
- believable product conversion
- reliable attribution
- transparent PENDING / PAYABLE / reversal state
- polished Japanese share assets
- compliant claims templates
- clear disclosure guidance
- high-quality UI/UX
- rapid founder feedback / iteration

The long-term moat is **not** merely "a bigger percentage".

---

## M. External claim boundary

Allowed future commercial direction (only with final public terms):

> Founding Creators: eligible purchases may earn up to 50% commission

Final public terms must clearly disclose:

- limited eligibility
- approval requirement
- time/tenure limits (not conversion-count cliffs)
- commission base
- pending/reversal rules

Prohibited claims:

- guaranteed income
- easy money
- unlimited income
- passive-income guarantee
- recruitment reward
- MLM wording

---

## N. R2 sub-gates (planning contract — updated 2026-09-06)

| Sub-gate | Scope | Status |
|---|---|---|
| **R2-A** `COMPETITIVE_REWARD_BENCHMARK` | one-time Japan/competitor research input | **CLOSED / REUSE** — do not repeat absent invalidator |
| **R2-B1** `JAPAN_LEGAL_STRIPE_PREFLIGHT` | official-source issue mapping and STOP conditions | **INTERNAL PREFLIGHT / ISSUE MAPPING COMPLETE** — current-operator legal/tax operating branch frozen by Rev4 for present facts |
| **R2-C** `M55_TWO_LANE_REWARD_CONTRACT` | General User non-cash / Approved Creator cash split | **INTERNAL TWO-LANE CONTRACT FROZEN** |
| **R2-D** `FOUNDING_CREATOR_ECONOMICS` | 50% / 40% / 30% exact half-open schedule — see Creator Affiliate Operating Model SSOT · no conversion cliffs · cohort **20** · no extra launch cash bonus · machine-first compliance architecture · 30-day review model · corrected stop-loss principles | **INTERNAL ECONOMICS FROZEN** — actual Human absolute cash-exposure budget / provider costs / legal deadlines remain external |
| **R2-E** `GENERAL_USER_VIRAL_VALUE_DESIGN` | `GENERAL_USER_PRIMARY_V1 = FREE_COMPLETION_DIGITAL_UNLOCK` · Pair mutual artifact deferred | **INTERNAL LAUNCH MVP FROZEN** |
| **R2-B2** `EXTERNAL_SUPPORTABILITY_CONFIRMATION` | account-specific Stripe/provider + Japan legal/tax confirmation | **DESIGN FROZEN FOR PRESENT FACTS / R2 STILL ACTIVE** — **STRIPE A/B/D CLOSED** · **STRIPE C NON-BLOCKING FOLLOWUP** · **JAPAN LEGAL/TAX FROZEN FOR PRESENT FACTS** · professional preclearance **NOT REQUIRED** · PR **#189 MERGED** · P0-1 `GREEN_WITH_CONDITION` · P0-2 `GREEN` · P0-3 `GREEN` · this docs gate does **not** close R2 |

Machine-first compliance / payout detail: `docs/ssot/M55_CREATOR_COMPLIANCE_AND_PAYOUT_AUTOMATION_SSOT.md`

### R2 implementation order (no skipping)

1. R2 durable SSOT freeze — complete
2. R2-B2 supportability confirmation packet — Stripe A/B/D closed; current-operator legal/tax branch frozen by Rev4
3. Stripe Connect required-architecture recorded (Accounts v2 + Express + Separate Charges and Transfers) — runtime/provider mutation still unauthorized
4. current-operator Japan legal/tax operating branch frozen for present facts — professional preclearance not required; actual tax/admin and Stripe account pricing/tax invoice remain activation evidence
5. close R2 / explicit Human acceptance after repo/Terms/reconciliation closure — **not** this docs gate
6. R3 launch-readiness audit per canonical roadmap
7. R4 Creator Distribution Foundation
8. R5 Attribution + Compliance implementation
9. R6 Commission Ledger
10. R7 Creator Dashboard / exception queue
11. R8 Payout + Settlement automation
12. independent Creator infra audit
13. invite-only beta
14. revenue-ready
15. controlled scale

Do **not** implement payout before attribution/compliance/ledger. Do **not** implement a Human-per-payout workflow as interim architecture.

Human-approved clarification after official-source tax review (2026-09-09):

- the frozen 50% / 40% / 30% rate applies to `COMMISSIONABLE_REVENUE` to produce **gross Creator commission before payer-side statutory withholding**;
- M55 does **not** promise a tax-net or after-withholding take-home percentage;
- ordinary M55 payment-processing fees remain outside the advertised commission base as already frozen;
- refund/chargeback/ineligible amounts remain governed by `COMMISSIONABLE_REVENUE` and append-only adjustments;
- any legally required withholding is a separate payout/tax layer and does not redefine the commercial rate;
- Creator-borne standard payout-processing fee is frozen by Rev4 as a separate disclosed M55 service consideration with contractual payout setoff; the integer formula, one-fee-per-instruction, retry inheritance, and forced-tail cap are operating-model authority.

### R2-B2 Stripe P0 evidence (Human-approved 2026-09-06)

Dated external evidence from Stripe support — do not paraphrase into stronger approval than received.

| Classification | Status | Meaning |
|---|---|---|
| `R2_B2_STRIPE_P0_1_BUSINESS_CLASSIFICATION` | **GREEN_WITH_CONDITION** | Described business does not appear to fall under Japan prohibited "Psychic services and fortune tellers"; `M55_ACCOUNT_FINAL_STRIPE_APPROVAL = NOT_YET_CONFIRMED` pending specialist account review |
| `R2_B2_STRIPE_P0_2_JP_CREATOR_COMMISSION` | **GREEN** | Japan platform → Japan resident Creator connected account → affiliate commission as part of product sales supported in principle |
| `R2_B2_STRIPE_P0_3_30_DAY_TRANSFER_MODEL` | **GREEN** | Purchase → ~30-day internal review → commission PAYABLE → later Creator transfer allowed for Japan platform + Japan connected account |
| `R2_B2_CORE_STRIPE_ARCHITECTURE_FEASIBLE` | **TRUE** | Core Stripe Connect affiliate architecture is feasible as leading candidate |
| `STRIPE_CONNECT` | **REQUIRED TARGET MONEY RAIL** | Accounts v2 + Express + Separate Charges and Transfers; runtime/provider mutation still unauthorized |
| `SEPARATE_CHARGES_AND_TRANSFERS` | **CONFIRMED_M55_CONNECT_FLOW** | Stripe support confirmed M55 uses Separate Charges and Transfers |
| Stripe target architecture | **FROZEN / REQUIRED** | Production cash inactive; actual account pricing/tax invoice verification remains an activation evidence input |

### R2-B2 Stripe A/B/D evidence (2026-09-08)

Primary evidence: `docs/evidence/M55_R2_B2_STRIPE_SUPPORT_EVIDENCE_2026-09-08.md`

| Classification | Status | Meaning |
|---|---|---|
| `R2_B2_STRIPE_A_ACCOUNT_CONFIGURATION` | **CLOSED_GREEN** | Accounts v2 · Express Dashboard · fees payer = application · losses.payments = application · semantic only — not frozen API syntax |
| `STRIPE_ACCOUNT_API` | **ACCOUNTS_V2** | New Connect implementation should use Accounts v2 |
| `STRIPE_CONNECTED_ACCOUNT_DASHBOARD` | **EXPRESS** | Express Dashboard for connected accounts |
| `STRIPE_FEES_RESPONSIBILITY` | **APPLICATION** | Platform bears Connect fees |
| `STRIPE_LOSSES_RESPONSIBILITY` | **APPLICATION** | Platform bears payment losses |
| `R2_B2_STRIPE_B_NEGATIVE_BALANCE_RESPONSIBILITY` | **CLOSED_GREEN_PLATFORM_RESPONSIBLE** | M55 platform bears connected-account negative balances |
| `R2_B2_STRIPE_C_ACCOUNT_SUPPORTABILITY` | **NON_BLOCKING_STRIPE_SUPPORT_FOLLOWUP** | Support-side follow-up may still arrive; `STRIPE_SUPPORT_FOLLOWUP = COMPLETED_NO_ACTION_REQUIRED` · `M55_ACTION_REQUIRED_FOR_STRIPE_FOLLOWUP = FALSE` · `DEVELOPMENT_BLOCKED_BY_STRIPE_SUPPORT_FOLLOWUP = FALSE` · `M55_ACCOUNT_FINAL_STRIPE_APPROVAL = NOT_YET_CONFIRMED` (informational only) |
| `R2_B2_STRIPE_D_PRICING_MODEL` | **CLOSED_FOR_PRICING_MODEL** | Platform-managed pricing · ¥200/mo active account · 0.25%+¥250 payout · charges debited from platform balance |
| `STRIPE_CONNECT_PRICING_OWNER` | **PLATFORM** | Platform-managed Connect pricing model |
| `R8_ACTUAL_BILLING_RECONCILIATION_REQUIRED` | **TRUE** | Reconcile Dashboard/contract/invoice at R8 before payout activation — no invented unit-cost formula |

**Residual Stripe confirmation (`R2_B2_STRIPE_RESIDUAL_CONFIRMATION`):**

- **C only — non-blocking.** Stripe support-side follow-up may still arrive; no final approval certificate received; not a development wait gate
- `R2_B2_STRIPE_RESIDUAL_CONFIRMATION = C_ONLY_NON_BLOCKING`
- `NO_ADDITIONAL_STRIPE_QUESTION_NOW = TRUE`
- A/B/D are **CLOSED** — do not reopen Stripe support questioning for A/B/D

**30-day review separation:**

- `STRIPE_30_DAY_REVIEW_COMPATIBILITY = GREEN` (provider compatibility only)
- `JAPAN_LEGAL_30_DAY_PAYMENT_COMPATIBILITY = FROZEN_FOR_PRESENT_OPERATOR_FACTS` — current branch is not `特定業務委託事業者`; Article-3-ready disclosure still required if covered delegation; 30-day commission review remains frozen
- `STANDARD_COMPLIANCE_REVIEW_WINDOW_DAYS = 30` remains frozen design; if later operator/law facts create direct incompatibility → `REAL_INVALIDATOR` → Human architecture review

**R2-B2 vs R6/R8 ownership:**

| Topic | R2-B2 owns | R6/R8 owns |
|---|---|---|
| `NEGATIVE_BALANCE` | Japan/provider recovery-model classification | R8: runtime handling / reconciliation implementation |
| `TAX_WITHHOLDING` | Japan legal/tax classification sufficient for R2 closure | R8: payout/tax operational implementation |
| `ROUNDING` | — | R6: deterministic financial calculation rule |

Principle: **R2-B2 CLASSIFIES · R6/R8 IMPLEMENT** — do not implement R6/R8 early.

### Parallel non-Stripe quality lane (Human-approved 2026-09-06)

`PARALLEL_NON_STRIPE_QUALITY_LANE = SELF_PREMIUM_PUBLICATION_QUALITY_CLOSURE`

| Sub-item | Status |
|---|---|
| Q1 Self Premium editorial depth | **CLOSED / NO REPLAY** |
| Q2-A chapter identity | **IMPLEMENTATION GREEN / LOCAL** |
| Q2-B Promise → Delivery | **IMPLEMENTATION GREEN / LOCAL** |
| Final visual evidence | Cursor/STP candidate **GREEN** |
| Remaining before user-visible closure | independent artifact verification · Human commercial visual acceptance · feature publication/push authorization |

Does **not** change Creator Revenue CURRENT/NEXT · does **not** authorize Stripe/provider mutation · does **not** reorder R2→R8 · does **not** reopen Q1.

### Pair Premium semantic guard (Human-approved 2026-09-06)

| Token | Status |
|---|---|
| `PAIR_PREMIUM_COMMERCE_SWITCH` | **ACTIVATED** |
| `PAIR_PREMIUM_CONTROL_PLANE_DECISION` | **CLOSED GREEN** |
| `PAIR_PREMIUM_PRODUCT_FULLY_LIVE` | **≠ implied by ACTIVATED** |
| `REAL_PAYMENT_E2E` | **PAUSED_BEFORE_PAYMENT / NOT GREEN** |
| `FULFILLMENT + OWNED REPORT REVISIT E2E` | **NOT GREEN** unless separately proven |

---

## N-b. Japan mature-market operational precedent freeze (Human-approved 2026-09-07)

This is a **durable operating baseline** built from dated public evidence. It is **not** a legal safe harbor and does not mean another company's operation legally binds Stripe, tax authorities, JFTC, or M55. Its purpose is to prevent M55 from treating standard affiliate / multi-party payout mechanics as a new invention and repeatedly reopening broad research.

Frozen classifications:

`JAPAN_MATURE_AFFILIATE_OPERATIONAL_PRECEDENT = GREEN`

`JAPAN_STRIPE_CONNECT_PLATFORM_PRECEDENT = GREEN`

`DEVELOPMENT_BLOCKED_BY_GENERAL_LEGAL_TAX_RESEARCH = FALSE`

`PAID_PROFESSIONAL_CONSULTATION_REQUIRED_NOW = FALSE`

`NO_BROAD_DOMESTIC_AFFILIATE_RESEARCH_REPLAY = TRUE`

`NO_BROAD_LEGAL_TAX_RESEARCH_REPLAY = TRUE`

Dated evidence baseline used for this freeze:

- Stripe official Japan/customer material shows Connect in live Japanese multi-party businesses including Adastria / dot-C, INFORICH / ShareSPOT, Kurashi no Market, and Toyota / Mechacomi. The common reusable pattern is platform-controlled multi-party funds flow, seller/partner onboarding/KYC, revenue splitting or payout, refund/cancellation handling, and provider-managed payment infrastructure.
- A8.net publicly documents `未確定` affiliate results that are later confirmed or cancelled by the advertiser; confirmed rewards are paid on a later aggregated schedule. A8.net also publicly states that its affiliate performance rewards are not subject to withholding by A8.
- MoshiMo Affiliate publicly documents per-result approval, in principle within 30 days, followed by confirmed reward handling and later aggregated payment.
- JFTC official guidance remains the mandatory-law boundary: if the Freelance Act applies to the actual M55 relationship, transaction terms and a specific payment due date must be disclosed and payment must meet the applicable statutory deadline.
- Current Stripe Connect documentation recommends modern controller/property or Accounts v2-style configuration rather than relying on legacy Standard/Express/Custom labels alone; exact M55 account configuration remains an account-specific A item.

Reusable M55 operating baseline:

- approved Creator lane, direct single-tier attribution only
- purchase/result first enters internal pending/review state
- objective eligibility / refund / chargeback / self-referral / circular-referral / fraud checks precede `PAYABLE`
- monthly/periodic aggregation rather than one payout per purchase
- append-only commission/accounting history with explicit adjustments
- Creator-visible status and reason codes
- provider-hosted/embedded onboarding preferred; M55 does not store full bank details
- no recruitment commission, no MLM tree, no guaranteed-income claims

**External-wait boundary:** Stripe C non-blocking support follow-up (A/B/D closed 2026-09-08) and any bounded mandatory-law/tax implementation check may change provider configuration, liability handling, fee parameters, payout controls, or activation conditions. They do **not** reopen the frozen Creator acquisition/economics/anti-MLM/state-machine architecture unless they produce a direct invalidator.

**Development policy:** waiting for Stripe or other external responses is **not** a reason to stop provider-independent Creator Revenue development. Actual cash activation, live connected-account creation, live payout, and unresolved tax withholding execution remain fail-closed until their exact owning gate is satisfied.

## F. Stripe boundary

Existing customer purchase rail remains existing Stripe checkout/webhook authority.

Creator payout preference: **STRIPE-NATIVE**.

Target money rail is **REQUIRED**: Stripe Connect · Accounts v2 · Express · Separate Charges and Transfers.

Runtime/provider mutation, live connected-account creation, live payout, and Production cash activation remain unauthorized.

Do **not** assert:

- Stripe Connect is already live / Production-activated
- Global Payouts is available to the current Japan M55 account
- Global Payouts is Production-ready
- Stripe has approved M55 creator payouts
- Stripe provides M55 "escrow"
- M55WEB is fully approved
- Creator payout is activated
- final Accounts v2 API field syntax is frozen (semantic configuration classified 2026-09-08; implementation-time schema mapping remains R8)
- final unit-cost pricing formula is frozen (pricing model classified 2026-09-08; actual billing reconciliation remains R8; actual account pricing/tax invoice must be verified before Production cash activation)

Current external evidence as of 2026-09-08 (Stripe support A/B/D response — primary evidence: `docs/evidence/M55_R2_B2_STRIPE_SUPPORT_EVIDENCE_2026-09-08.md`):

- `R2_B2_STRIPE_A_ACCOUNT_CONFIGURATION = CLOSED_GREEN` — Accounts v2 · Express Dashboard · fees/losses = application
- `R2_B2_STRIPE_B_NEGATIVE_BALANCE_RESPONSIBILITY = CLOSED_GREEN_PLATFORM_RESPONSIBLE`
- `R2_B2_STRIPE_C_ACCOUNT_SUPPORTABILITY = NON_BLOCKING_STRIPE_SUPPORT_FOLLOWUP` · `STRIPE_SUPPORT_FOLLOWUP = COMPLETED_NO_ACTION_REQUIRED` · `M55_ACCOUNT_FINAL_STRIPE_APPROVAL = NOT_YET_CONFIRMED` (informational only; not a development blocker)
- `R2_B2_STRIPE_D_PRICING_MODEL = CLOSED_FOR_PRICING_MODEL` · `STRIPE_CONNECT_PRICING_OWNER = PLATFORM` · `R8_ACTUAL_BILLING_RECONCILIATION_REQUIRED = TRUE`
- `SEPARATE_CHARGES_AND_TRANSFERS = CONFIRMED_M55_CONNECT_FLOW`
- `R2_B2_STRIPE_RESIDUAL_CONFIRMATION = C_ONLY_NON_BLOCKING` · `NO_ADDITIONAL_STRIPE_QUESTION_NOW = TRUE` · `DEVELOPMENT_BLOCKED_BY_STRIPE_SUPPORT_FOLLOWUP = FALSE`

Current external evidence as of 2026-09-06 (Stripe support P0 response — still applicable):

- `R2_B2_STRIPE_P0_1_BUSINESS_CLASSIFICATION = GREEN_WITH_CONDITION` — described business does not appear to fall under Japan prohibited "Psychic services and fortune tellers"; `M55_ACCOUNT_FINAL_STRIPE_APPROVAL = NOT_YET_CONFIRMED`
- `R2_B2_STRIPE_P0_2_JP_CREATOR_COMMISSION = GREEN` — Japan platform → Japan resident Creator connected account → affiliate commission supported in principle
- `R2_B2_STRIPE_P0_3_30_DAY_TRANSFER_MODEL = GREEN` — ~30-day review → PAYABLE → later transfer allowed for Japan platform + Japan connected account
- `R2_B2_CORE_STRIPE_ARCHITECTURE_FEASIBLE = TRUE` · `STRIPE_CONNECT = REQUIRED`
- Stripe target architecture frozen; Production cash inactive

Prior external evidence as of 2026-09-05 (still applicable where not superseded):

- Stripe prohibits pyramid / multi-level commission or recruitment-based sales structures.
- Escrow services are restricted and cannot be casually represented as a Connect feature.
- Stripe Global Payouts is currently Public Preview.
- Stripe documentation explicitly describes affiliate payouts and creator/influencer payouts as Global Payouts use cases.
- Connect payouts and Global Payouts have different fund-flow, compliance and availability models.
- exact M55 account/country/business-model support must therefore be freshly reverified before payout implementation/activation.

Hard provider gate:

If no Stripe-native product is currently approved/supported for M55's actual Japan account/business model: **STOP**. Do not invent a pass-through, escrow or money-transmission workaround.

---

## G. Automation boundary

Allowed future automation after its roadmap gates:

- referral/share link generation
- approved share asset generation
- direct attribution recording
- Stripe purchase-event ingestion
- idempotent commission-event creation
- pending/hold/payable state transitions
- fraud/reversal workflows
- dashboard visibility
- Stripe-native payout creation after approval
- payout status/reconciliation events

**NOT** allowed:

- unauthorized automated posting to social accounts
- spam
- fake engagement
- recruitment-only reward
- hidden referral disclosure
- recursive MLM reward graph

A referred customer may later become an approved promoter, which can create another **DIRECT** referral edge. That does **not** create an upline commission. Each purchase remains single-tier/direct.

---

## Canonical staged roadmap (R1→R8+)

| Stage | Gate | Status |
|---|---|---|
| R1 | `FOUR_SURFACE_CREATOR_READINESS` | **CLOSED GREEN** |
| R2 | `REVENUE_SAFETY_E2E` | **CLOSED GREEN** — Human final R2 acceptance 2026-09-13 |
| R3 | `M55-INFLUENCER-PRODUCT-LAUNCH-READINESS-CODEX-AUDIT` | **CLOSED GREEN** — PR #204 merged · Human Preview visual GREEN · Production READY at merge SHA |
| R4 | `M55-CREATOR-DISTRIBUTION-FOUNDATION` | **CLOSED GREEN** — PR #210 **MERGED** · see R4 closure checkpoint below |
| R5 | `ATTRIBUTION_AND_COMPLIANCE` | **CLOSED GREEN** |
| R6 | `COMMISSION_LEDGER` | **CLOSED GREEN** |
| R7 | `CREATOR_DASHBOARD` | **CLOSED GREEN** — Production @ `20744bfc…` |
| R8 | `PAYOUT_AND_SETTLEMENT` | **SELECTED** — Production **DB introduction CLOSED GREEN** (`productionDbIntroductionStatus`); **payout/provider/cash NOT complete** (`payoutSettlementStatus = NOT_IMPLEMENTED`) |
| — | `M55-CODEX-CREATOR-INFRA-AUDIT` | future |
| — | `M55_CREATOR_REVENUE_READY` | future — **precedes** invite-only beta (Human decision 2026-09-16) |
| — | `INVITE_ONLY_CREATOR_BETA` | future — **after** revenue readiness |
| — | `CONTROLLED_SCALE` | future |

### R8 Production DB introduction closure checkpoint (2026-12-25)

**Status:** **CLOSED GREEN / NO REPLAY** — Human terminal confirmation; machine registry: `docs/ssot/M55_EXECUTION_STATE.json` → `r8ProductionDbIntroductionClosureTransition`.

| Field | Value |
|---|---|
| Scope | Production Supabase schema/history only — Step 0 · P1 · P2 · P3 · Settlement PREAPPLY/APPLY · AFTER_BATCH_B POSTCHECK |
| Main @ postcheck | `c856971bcca5e26f957ca122594bf45d63c38efa` |
| Production deployment | `dpl_5UtuEcKy5PonxjXLT42yfeAs9jbv` |
| P3 migration | `20261120181000` |
| Settlement migration | `20261218193000` · SHA `47dfa7d3…` |
| Postcheck SQL | SHA `408f4e54…` · blob `eba81ebb…` · PR **#293** |
| APPLY COMMIT_ACK | `2026-12-24T18:15:37Z` |
| Postcheck verdict | `M55_R8_SETTLEMENT_BATCH_B_POSTCHECK_VERDICT: PASS` · `phase=AFTER_BATCH_B` · `M55_R8_CLEANUP_DISPOSITION=OK` |
| Primary evidence | Human actual terminal execution (psql step log not repo-persisted) |
| Off-repo waves | `~/.m55/r8-step0-preapply-20261216` (no secrets in Git) |

**Explicit non-promotion:** this checkpoint does **not** close `PAYOUT_AND_SETTLEMENT` program execution, provider runtime activation, `M55_CREATOR_REVENUE_READY`, or `PRODUCTION_CASH_ACTIVATION`.

### Post-R8 activation sequence (Human-approved 2026-09-16)

`M55_CREATOR_REVENUE_READY` **must precede** `INVITE_ONLY_CREATOR_BETA`. Do **not** weaken this order to satisfy a legacy control-plane verifier.

```
R8 PAYOUT_AND_SETTLEMENT
→ M55-CODEX-CREATOR-INFRA-AUDIT   (historical name; Codex currently PAUSED — do not execute now)
→ STRIPE_SANDBOX_COMMERCIAL_E2E
→ HUMAN_DESIGNATED_CREATOR_ACCOUNT_REHEARSAL
→ PRODUCTION_ZERO_MONEY_READONLY_SMOKE
→ SEPARATE_HUMAN_GO_FOR_REAL_MONEY
→ PRODUCTION_MINIMAL_REAL_MONEY_CONTROLLED_SMOKE
→ M55_CREATOR_REVENUE_READY
→ INVITE_ONLY_CREATOR_BETA
→ CONTROLLED_SCALE
```

### R4 closure checkpoint — Creator distribution foundation (updated 2026-09-18 — post-merge Production closure)

R4 `M55-CREATOR-DISTRIBUTION-FOUNDATION` is **CLOSED GREEN**. PR **#210** is **MERGED**. Canonical entry is R5 `ATTRIBUTION_AND_COMPLIANCE`; R5 implementation is **not** started by this reconciliation.

| Field | Value |
|---|---|
| Feature head | `5b3d3689232f64af2c1136979872bfc7b9fbe7df` |
| Merge commit | `a23ce3188cf874521d6cfc750072cd95d34e60d0` |
| Human visual | **GREEN** |
| Production | **READY** at exact merge SHA |
| Creator production routes | `/creator` **200** · `/creator/apply` **200** · `/creator/portal` **200** |
| Real unresolved R4 product defects | **NONE** |
| R5 attribution/compliance | **NOT YET IMPLEMENTED** — separate Human GO required |

### R4 boundary — Creator distribution foundation (updated 2026-09-16 — post-commit SSOT temporal reconciliation)

Historical pre-merge R4 boundary. **Superseded for R4 status** by the 2026-09-18 R4 closure checkpoint above. Retained as dated evidence.

| Field | Value |
|---|---|
| Worktree / branch | `/Users/lexsia/Documents/M55_WORKTREE-r4-internal-review-ui-polish-v1` · `feat/m55-r4-internal-review-ui-polish-v1` |
| Atomic payload commit | `c73a23e7e4c1e17ebfb3185cd0f0dceb4093ca72` — gate `M55-R4-BOUNDED-14-PATH-EXACT-STAGE-AND-ATOMIC-COMMIT` **CLOSED GREEN** |
| PR #210 | **OPEN** — historical pre-merge observation |
| Internal reviewer UI | committed at `5fcfc00f7849af59a0e5caf7a48bfefbb6cc69dd` |
| Creator public shell/copy work | **COMMITTED_LOCAL** · **ACTUAL_DIFF_GREEN** |
| Creator portal status + CTA | **COMMITTED_LOCAL** · **ACTUAL_DIFF_GREEN** · focused Creator distribution suite **16/16 PASS** · pending-activation duplicate copy Patch-1 **RESOLVED_COMMITTED_LOCAL** |
| Explicitly **not** proven | historical pre-merge negatives — superseded by accepted merge/Production evidence |
| External audit disposition | **R4_AUDIT_GREEN_WITH_BOUNDED_PATCHES** — `PublicShell`, forbidden human-review wording, apply expectation wording, non-activation 報酬発生 wording, portal public labels, and landing CTA hierarchy committed locally |
| Real unresolved R4 product defects | **NONE** — portal raw enum exposure **RESOLVED_COMMITTED_LOCAL** · landing CTA hierarchy **RESOLVED_COMMITTED_LOCAL** |
| Executable NEXT SINGLE ACTION | historical bounded sub-gate — superseded |

R4 portal still owns **application/profile status + clear next action only**. Internal enum values remain **unchanged**. Public UI uses concise Japanese status labels. **No R7 analytics/dashboard implementation in R4.**

R4 CTA: existing M55 CTA/button/link assets — primary **Creatorとして申請する**, secondary **申請状況を見る**, Terms subordinate. No new design system; no broad CSS architecture.

### Commercial readiness failure matrix (Human-approved 2026-09-16)

Mandatory before Founding Creator external operation. **Happy path alone is insufficient.**

1. creator application and approval
2. duplicate economic identity
3. attribution expiry
4. Creator A → B last-qualified-direct-touch
5. self-referral
6. circular abuse
7. duplicate webhook
8. out-of-order webhook
9. payment retry/idempotency
10. full refund
11. partial refund
12. late chargeback/dispute
13. review → PAYABLE
14. Stripe transfer failure
15. insufficient available platform balance
16. payout disabled
17. bank payout failure
18. Stripe verification/requirements change
19. Terms reaccept
20. Creator suspension/revocation
21. transfer/payout retry without double transfer

### Dashboard phase boundary (Human-approved 2026-09-16)

R4 portal exposes **application/profile status + clear next action only**. R7 dashboard lives on its own `/creator/dashboard` surface and owns referral/link state · source-backed performance/conversion metrics · commission/earnings state and explainability · actionable hold/block reason · provider-neutral unavailable payout presentation while R8 is absent · Creator-safe compliance reads · reconciliation export. `unique_tracked_visits`, `valid_Free_completions`, and visit-based conversion rate remain explicitly **UNAVAILABLE** until a separately authorized Creator-attributable source exists. Payout execution/KYC/provider state/payout history/dates remain R8. **Do not implement R7 in R4.**

### Stripe architecture — unchanged (2026-09-16)

`TARGET_AFFILIATE_ARCHITECTURE = M55_NATIVE_CONTROL_PLANE_PLUS_STRIPE_MONEY_RAIL` · `STRIPE_CONNECT = REQUIRED` · `STRIPE_ACCOUNTS_MODEL = ACCOUNTS_V2` · `CONNECTED_ACCOUNT_DASHBOARD = EXPRESS` · `CHARGE_MODEL = SEPARATE_CHARGES_AND_TRANSFERS` · `CONNECTED_ACCOUNT_PAYOUT_SCHEDULE_V1 = MANUAL` · `PAYOUT_BATCHING_REQUIRED = TRUE` · `NO_STRIPE_TRANSFER_BEFORE_PAYOUT_BATCH_LOCK = TRUE` · `CREATOR_PAYABLE_CASH_COVERAGE_RATIO = 100%`

Current runtime remains **CREATOR CASH INFRASTRUCTURE NOT IMPLEMENTED** — `CREATOR_CASH_INFRASTRUCTURE = NOT_IMPLEMENTED` · `PRODUCTION_CASH_ACTIVATION = FALSE`.

### No-rework / progress contract (Human-approved 2026-09-16)

`PLAN_GREEN` · `LOCAL_GREEN` · `ACTUAL_DIFF_GREEN` · `HUMAN_VISUAL_GREEN` · `REMOTE_GREEN` · `MERGED` · `PRODUCTION_GREEN` are **distinct** evidence levels where applicable. Never infer `MERGED` / `PRODUCTION_GREEN` from LOCAL evidence. Use delta-only validation, read-only mapping before mutation, and do not replay CLOSED GREEN absent actual invalidation.

### Control-plane verifier incompatibility (2026-09-16 — reported at mapping checkpoint; later committed locally)

Historical report at the mapping checkpoint: `CONTROL_PLANE_VERIFIER_INCOMPATIBILITY`. The verifier was **not** modified **in that SSOT checkpoint**.

Current state: **RESOLVED_COMMITTED_LOCAL** · **ACTUAL_DIFF_GREEN** on `scripts/verify-m55-control-tower.mjs` and `scripts/m55-control-tower-semantic.mjs` — committed in payload commit `c73a23e7e4c1e17ebfb3185cd0f0dceb4093ca72` · remote **NOT_PUSHED**. Historical CPVI-01 / CPVI-02 findings remain in `docs/ssot/M55_EXECUTION_STATE.json` `creatorRevenueRoadmapAuthority.controlPlaneVerifierIncompatibility`.

### R2 boundary — `REVENUE_SAFETY_E2E`

Evidence/mapping-first. Must:

- reuse prior CLOSED GREEN payment/checkout/webhook/fulfillment evidence unless an invalidating dependency changed
- validate product description, price, billing type, deliverable, refund conditions, support/contact and post-purchase recovery
- validate current Stripe revenue path / entitlement continuity
- **NOT** implement creator payout infrastructure
- **NOT** rerun a real payment merely because this is a new lane/chat
- require separate Human GO for any real payment when truly necessary

### R3 boundary — influencer launch-readiness

R3 `M55-INFLUENCER-PRODUCT-LAUNCH-READINESS-CODEX-AUDIT` validates Creator-facing trust UX and Product Truth **before** cash infrastructure. R3 does **not** build R7 Dashboard.

Must validate:

- Creator onboarding comprehension
- Creator-facing Product Truth
- commission explanation and 50/40/30 explanation
- `PENDING` / `HOLD` / `PAYABLE` comprehension
- KYC/payout block explanation (actionable, not confiscation framing)
- PR/disclosure clarity
- prohibited claims and no misleading earnings language
- refund/reversal explanation
- Creator support/dispute route
- earnings transparency positioning without guarantees
- Founder/Founding Creator narrative
- approved recommendation/claim language
- disclosure material
- product/refund/support clarity
- privacy
- safe share assets
- no recruitment framing
- no unsupported product/relationship/fortune certainty claims

Creator cash infrastructure remains prohibited until the relevant readiness gates close.

### R5 boundary — attribution and compliance

Owns attribution evidence, one-purchase/one-Creator rule, conflict precedence, General invite vs Creator attribution, signed tracking IDs, eligibility lock, self/circular fraud, content registry/snapshots/re-scan, disclosure/claims checks, `AUTO_PASS` / `AUTO_CANCEL_OBJECTIVE` / `AUTO_HOLD`, Human exception routing, correction/appeal intake. **No payout execution in R5.**

### R6 boundary — commission ledger

Owns append-only ledger, immutable adjustments, calculation/policy versioning, `COMMISSIONABLE_REVENUE`, integer/exact money, rounding contract, purchase-event rate lock, `release_at`, commission states, post-`PAYABLE` adjustments, idempotent commission creation, financial replay safety. **Must not silently choose unresolved rounding/tax semantics.**

### R7 boundary — creator dashboard

Owns Creator trust/control UX: performance, earnings, per-commission explainability, actionable payout-block UX, compliance visibility, export. Customer PII hidden. **Trust surface — not cosmetic analytics.**

### R8 boundary — payout and settlement

Owns Stripe/provider integration, hosted onboarding, KYC readiness, payout batching/threshold/cadence, idempotency, provider lifecycle, destination-change security hold, account-takeover controls, webhook/dead-letter/replay, negative-balance handling, post-payout reconciliation, payout statements. **No full bank details stored by M55 unless later unavoidable and explicitly approved.**

### R8-A isolated LOCAL formal E2E — credential checkpoint (non-secret, 2026-11-12)

**SSOT owner:** this document (Creator Revenue E2E program). **Implementation/runbook owner:** `docs/planning/M55_R8_STRIPE_CONNECT_V2_ISOLATED_TEST_E2E_RUNBOOK_2026-10-30.md`, feature branch `feat/m55-r8-a-provider-onboarding-v1`, PR **#257 (Draft)**. **Executable mutation gate owner:** `lib/m55/creatorProvider/r8IsolatedSupabaseAlignment.ts` (`LOCAL_STACK_MUTATION_PROBE`, `projectRefIdentity=UNVERIFIED` preserved).

**Human-declared checkpoint (2026-11-12 — not runtime proof):**

| Item | Declared state |
|------|----------------|
| Env single source | `.env.m55-r8-isolated.local`; worktree `.env.local` is symlink to same file |
| Stripe | Sandbox **TEST** secret saved under `M55_STRIPE_CONNECT_SECRET_KEY` (or equivalent test-only key name) |
| Clerk | **M55-core Development** instance; `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` + `CLERK_SECRET_KEY` saved in isolated env; Human also stored Clerk secret in Mac Passwords (out of repo) |
| Production cash | `PRODUCTION_CASH_ACTIVATION = FALSE`; `formalIsolatedE2EGreen = false` |

**Cursor runtime validation (2026-11-12 — separate from Human declare):**

| Check | Result |
|-------|--------|
| Isolated file mode / gitignore | `600`, gitignored; `.env.local` → symlink OK |
| Supabase URLs | Loopback API **54321** + Postgres **54322** |
| Stripe key classification | **TEST** (`sk_test_*` prefix); `M55_STRIPE_CONNECT_TESTMODE_ENABLED=true` |
| Clerk key classification | **TEST** (`pk_test_*` / `sk_test_*`) |
| `LOCAL_STACK_MUTATION_PROBE` | **GREEN**; `projectRefIdentity=UNVERIFIED` |
| Stripe HTTP (API smoke script) | **HOLD** — Stripe API `non_connect_platform_accounts_v2_access_blocked` (platform Accounts v2 / Connect setup on test merchant; no secret or account id recorded here) |
| `M55_R8_ISOLATED_E2E_CLERK_USER_ID` | **unset** — Creator seed not applied |
| Webhook signing secret env | **unset** — isolated webhook lane not armed |
| Creator DB rows | `m55_creator_profiles` / `m55_creator_applications` count **0** |

Replay of closed R4→R8-A migration, CI, or unrelated GREEN gates remains **prohibited** for this lane.

### R8 Stripe TEST platform governance（2026-11-30 — explicit Human approval）

**Human approval:** explicit authorization in gate **M55 R8 — STRIPE ENVIRONMENT GOVERNANCE CORRECTION & ATOMIC DURABILITY**（2026-11-30）.

**Integrated R8 isolated TEST canonical platform:** Stripe TEST suffix **GUK14O**（Human-observed Dashboard display **M55-R8-INTEGRATED-TEST** 2026-12-02）— retains existing Creator, Connect, webhook, qualified-touch, and isolated DB assets.

**Preserved commerce TEST environment:** suffix **K2DCT5**（M55WEB テスト環境）— retains existing product/price catalog and historical commerce verification assets; **not** the R8 integrated canonical platform.

**Rejected:** commerce-only purchase on **K2DCT5** as an R8 integrated workaround; new sandbox creation; deletion or rename of either environment.

**Same-platform integration rule:** under **Separate Charges and Transfers**, checkout charges and Connect connected accounts must share one Stripe **platform** identity. Canonical registry: `docs/ssot/M55_ENVIRONMENT_IDENTITY_REGISTRY_2026-05-18.md` §1d.

**Integrated checkout fixture contract（platform GUK14O — frozen semantics; runtime bind pending）:**

| Field | Contract |
|---|---|
| Product public name | M55 プレミアムレポート フル（`lib/m55/contracts/m55CommercialFunnelContract.ts` · `selfPremiumFull`） |
| SKU / `product_key` | `dtr_core_full_v1` |
| Currency / amount | JPY **1480** · one_time · **inclusive** tax（Human Dashboard create 2026-12-02） |
| Checkout route | `POST /api/purchase/checkout` with `productId` + session `metadata.productId`（`lib/oneTimeCheckout.ts` env `STRIPE_PRICE_DTR_CORE_FULL_V1`） |
| Webhook lane | `checkout.session.completed` + `payment_intent.succeeded` on `POST /api/stripe/webhook` with **buyer** `STRIPE_WEBHOOK_SECRET`（separate from Connect signing secret） |
| Commerce credential | **UNKNOWN** whether same-platform buyer `STRIPE_SECRET_KEY` on **GUK14O** is authorized; Connect credential does **not** auto-authorize buyer checkout |
| Dependencies | Supabase isolated stack · qualified-touch evidence · separate Connect vs buyer webhook lanes |

**External asset state delta（2026-12-02 — do not conflate gates）:**

| Gate | Record |
|---|---|
| Human Stripe Product/Price **create** GO | **2026-12-02** — Dashboard objects created; Human visual **GREEN**; **re-create prohibited**; **no purchase** |
| Registry / SSOT documentation | **R8 — EXTERNAL ASSET REGISTRY CORRECTION & ATOMIC DURABILITY** — metadata only; not vault/API/env bind |
| Dashboard display（observed） | **M55-R8-INTEGRATED-TEST**（suffix **GUK14O**） |
| Default Price / lookup key（input） | yes · `m55_r8_test_dtr_core_full_v1_jpy1480` · API readback **pending** |
| Stripe Price metadata | none · product category unset |
| Registry row | `STRIPE_PRICE_DTR_CORE_FULL_V1_R8_CANONICAL_TEST` — `human_verified` remains **false** until API/readback gate |
| Full Price / Product ids | **PRIVATE_EVIDENCE_VAULT_ONLY** — storage path **UNKNOWN** |

**Future approvals（separate gates）:** Stripe API GET parity · same-platform commerce credential binding · buyer webhook secret · env Price id bind · one Human TEST purchase.

### R8-A isolated LOCAL provider readiness checkpoint (2026-11-15)

**Scope:** isolated LOCAL only (`m55_r8_isolated_stack_20261105`). **Does not** assert Production provider runtime, merged PR state, or `PRODUCTION_CASH_ACTIVATION`.

| Evidence | SHA-256 (Downloads) |
|---|---|
| Successful authenticated `refreshProvider=1` sync | `e8dbf87a14bffecbfaa7de865708f70259485bdef264c7d690cb4781f8416a2a` |
| Remaining delta mapping | `f5fb66ab5d2c0c860f2050cbe96e2f2e3bef75281fe02cb1d18c1e47588bbf00` |

**LOCAL outcomes (Human + DB, 2026-11-15):** `PAYOUTS_CAPABILITY_ACTIVE` · persisted snapshot `detailsSubmitted=true` · `providerPayoutReadinessGreen=true` · `operatingModelReferralGateMet=true` · `PROVIDER_SNAPSHOT_SYNCED` 2→3 · `last_synced_at=2026-11-15T12:58:46.14Z` · same bound TEST account · EXPIRED onboarding session retained (not force-COMPLETED).

**HTTP sync attempts (3 total, each GO consumed):** (1) headless 404 Clerk dev-browser-missing — **no provider DB mutation** · (2) wrong identity 403 `CREATOR_PROFILE_REQUIRED` — **no provider DB mutation** · (3) correct Creator **HTTP 200** — **provider DB persistence GREEN**. **Further refresh prohibited** without new Human GO (success attempt consumed).

**Evidence levels:** Human browser outcome · Cursor runtime · Downloads JSON artifacts — distinct; LOCAL readiness GREEN here is **not** durable Production provider readiness.

**Quality follow-up (deferred):** `compatibilityNote` / `nextActions` mojibake observed by Human on **API JSON display**; Creator portal UI rendering impact **unconfirmed**.

**CLOSED GREEN (no replay):** recipient mapper 15/15 (patch `80293372…`) · webhook route 34/34 + LOCAL signed replay/idempotency (patch `632e9388…`) · clearance RPC isolated migration · Hosted onboarding (Human). **Not proven:** Stripe **TEST** environment direct webhook forward delivery (distinct from Production live) · webhook-driven snapshot auto-sync · settlement schema on isolated DB · formal full Creator E2E · cash payout. Residual delta artifact `f5fb66ab…` remains authoritative for open settlement/sync gaps.

### R8 provider snapshot sync contract (frozen 2026-12-03 — explicit Human approval)

**Canonical creator-initiated freshness (isolated LOCAL + feature branch hardening):**

| Item | Contract |
|------|----------|
| Endpoint | `POST /api/creator/provider/sync-snapshot` — JSON `idempotencyKey` · browser `Origin` must match `M55_PUBLIC_ORIGIN` |
| Portal UX | Creator portal **受取状態を再確認** → POST only |
| Service | `syncCreatorProviderSnapshotForSessionV1` → `attemptProviderSnapshotSyncV1` (reserve / finalize / fail · `CREATOR_POST`) |
| Status GET | `GET /api/creator/provider/status` — read bundle · optional owned `?session=` return poll only |
| **Deprecated on hardened runtime** | `?refreshProvider=1` without owned pending session → `LEGACY_REFRESH_REJECTED` (do **not** restore inline GET poll) |
| Historical evidence | 2026-11-15 `refreshProvider=1` success row above remains **history only** — not authorization to revert |

**Human GO (2026-12-03):** adopt POST + atomic sync as current provider sync contract; durability commit on `feat/m55-r8-a-provider-onboarding-v1` / PR **#257**; **no** GET revival · **no** Production activation.

### Stage exit criteria (frozen 2026-09-06)

| Stage | Exits only when |
|---|---|
| **R2-B2** | (1) M55 Stripe account supportability classified · (2) current Connect account/configuration model classified · (3) negative-balance/loss responsibility classified · (4) applicable Connect pricing model classified · (5) Japan legal/payment-deadline issues classified for present operator facts · (6) Japan tax/withholding issues classified for present operator facts · (7) no invented financial semantics · (8) no unsupported escrow claim · (9) Stripe Connect required-architecture packet recorded — **not** Production cash activation |
| **R2 final** | explicit Human acceptance after repo/Terms/reconciliation closure under existing executable authority; this docs gate does **not** close R2 |
| **R3** | Creator-facing Product Truth and trust UX are safe/comprehensible |
| **R4** | approved Creator identity/terms/distribution foundation exists |
| **R5** | attribution/compliance/fraud/appeal machine contract is executable |
| **R6** | every commission is deterministic, reproducible, and adjustment-safe |
| **R7** | Creator can independently reconcile earnings/status without normal Human help |
| **R8** | provider onboarding and payout lifecycle are automated/reconciled/fail-closed |
| **Creator Infra Audit** | cross-stage invariants and failure modes pass independent review |
| **Revenue Ready** | explicit Human GO — after the frozen post-R8 activation sequence and **before** invite-only beta (Human decision 2026-09-16) |
| **Invite-only beta** | real controlled Creator operations expose no blocking safety/accounting defects — entered **only after** Revenue Ready |

Do **not** reorder stages without a real dependency invalidator + Human approval.


### Production Creator application/review bounded Human smoke checkpoint — 2026-09-21

Durable evidence authority:

`docs/evidence/M55_CREATOR_APPLICATION_PRODUCTION_E2E_SMOKE_2026-09-21.md`

Fresh Production source/deployment authority for this checkpoint:

```text
PRODUCTION_SOURCE_COMMIT = e898f2969649077175a9c8bcba499c545bd74cd6
VERCEL_DEPLOYMENT = dpl_CsooHq5jFvpLxnyLZMPKhA2MY86D
VERCEL_STATE = READY
M55_CREATOR_APPLICATION_PRODUCTION_E2E_SMOKE_2026_09_21 =
  CLOSED_GREEN_BOUNDED_WITH_FINDINGS
```

Human Production E2E proved the bounded Creator distribution/application workflow:

```text
PUBLIC_APPLICATION submit
→ SUBMITTED
→ Creator Portal reflects submitted
→ Internal review queue receives same application
→ START_REVIEW
→ UNDER_REVIEW
→ Creator Portal reflects 審査中
→ NEED_MORE_INFO
→ Creator Portal reflects 追加情報が必要です
→ MEDIA_CHALLENGE (first attempt edge-middleware 404; reload + single retry succeeded)
→ UNDER_REVIEW resumed
→ Creator Portal reflects media action required
→ MEDIA_VERIFIED
→ Creator Portal returns to normal 審査中
→ REJECT
→ REJECTED
→ internal review queue returns to 0
→ Creator Portal reflects rejection + reapply date
```

Exactly two Production SQL diagnostics were used in addition to the initial required-object existence preflight. All SQL was read-only. Exact SQL and observed results are frozen in the evidence document.

The following bounded steps are now CLOSED GREEN and must **not** be replayed absent a concrete invalidator:

```text
PUBLIC_APPLICATION_SUBMIT
PORTAL_SUBMITTED
INTERNAL_QUEUE_RECEIPT
START_REVIEW
PORTAL_UNDER_REVIEW
NEED_MORE_INFO
PORTAL_NEED_MORE_INFO
MEDIA_CHALLENGE_AFTER_SINGLE_RETRY
MEDIA_ACTION_REQUIRED_VISIBILITY_WHEN_UNDER_REVIEW
MEDIA_VERIFIED
REJECTED_CLEANUP
REVIEW_QUEUE_ZERO
PORTAL_REJECTED
```

`DO_NOT_RERUN_PASSED_CREATOR_APPLICATION_SMOKE_STEPS_WITHOUT_INVALIDATOR = TRUE`

Concrete invalidators include a relevant change to Creator application/portal/review code, auth/middleware routing, Creator-distribution DB migration/RPC, reviewer authorization/environment contract, a contradictory Production incident, or an approved remediation that intentionally changes the tested state/UX contract.

This checkpoint does **not** prove or authorize:

- `APPROVE` / `APPROVED_PENDING_ACTIVATION`;
- Creator profile creation;
- six-dimension all-PASS approval;
- terms reacceptance;
- `BLOCKED` / `MEDIA_FAILED`;
- scout invite lifecycle;
- simultaneous multi-applicant behavior;
- R5 attribution;
- R6 commission ledger;
- R7 earnings dashboard;
- R8 Stripe/KYC/payout;
- Production cash activation.

Concrete Production findings captured for follow-up remediation:

```text
UX-01 no pre-submit application confirmation screen
UX-02 review-card applicant identity weak for multi-applicant Human review
UX-03 reason code entered through raw window.prompt enum text
UX-04 media verification method entered through raw window.prompt enum text
UX-05 NEED_MORE_INFO does not expose the requested information to the applicant
UX-06 NEED_MORE_INFO masks concurrent media-action-required guidance
UX-07 one transient MEDIA_CHALLENGE edge-middleware 404; fail-closed; reload + single retry succeeded
UX-08 rejected reapply-date sentence contains unnatural Japanese full stop
UX-09 reapply link is visible before the displayed reapply date
```

The evidence file is authoritative for exact SQL, exact bounded observations, privacy exclusions, and the delta-only retest rule. This checkpoint must not be used to infer Creator cash readiness.


---

## Implementation status summary

| Capability | Status |
|---|---|
| Creator referral (R7 product surface; R5 tracking substrate reused) | **CLOSED GREEN** — Production R7 dashboard/link UX; not a claim that R5 backend was absent |
| Attribution | **CLOSED GREEN** |
| Commission ledger | **CLOSED GREEN** |
| Creator dashboard | **CLOSED GREEN** — Production R7 merge |
| Payout/settlement | **SELECTED** — LOCAL IMPLEMENTED on feature branch; formal isolated E2E / Production settlement / Revenue Ready **NOT** complete |
| Stripe payout provider runtime | **NOT_IMPLEMENTED** · `PRODUCTION_CASH_ACTIVATION = FALSE` |

---

## Creator Revenue evidence-first financial governance (Human-approved 2026-09-09)

`CREATOR_REVENUE_EVIDENCE_FIRST_FREEZE = REQUIRED`

For commercial terms, money movement, Creator percentage, Creator earnings transparency, tax, invoice, withholding, consumer-sale disclosures, payout fees, payment deadlines, accounting evidence, or material operating duties:

```
official / primary evidence
-> bounded mature-market precedent
-> M55 applicability analysis
-> explicit unresolved list
-> independent read-only red-team where useful
-> Control-Tower adjudication
-> Human approval
-> SSOT freeze
-> implementation
-> independent code review for money/state/idempotency
-> runtime evidence
```

No implementation may silently convert an inference, competitor practice, stale provider price, or tax assumption into financial behavior.

`COMMISSION_RATE_IS_GROSS_COMMERCIAL_RATE = TRUE`

`NET_OF_TAX_COMMISSION_GUARANTEE = PROHIBITED`

`STATUTORY_WITHHOLDING_DOES_NOT_REDEFINE_COMMISSION_RATE = TRUE`

`NO_SILENT_CREATOR_DEDUCTION = TRUE`

`TAX_POLICY_MUST_BE_EFFECTIVE_DATED = TRUE`

`UNKNOWN_TAX_CLASSIFICATION_MUST_FAIL_CLOSED_BEFORE_LIVE_PAYOUT = TRUE`

The Creator's final personal/corporate income-tax filing remains the Creator's responsibility, while M55 must separately satisfy any payer-side withholding/remittance duty that actually applies to the classified payment. M55 must not assume either universal zero withholding or universal withholding.

Invoice-registration status may change M55's own consumption-tax/input-tax-credit economics. It must not silently retroactively reduce an already-earned Creator commission rate.

---

## Benchmark independence / Creator trust top-level freeze (Human-approved 2026-09-09)

`BENCHMARK_PATTERN_ADOPTION_NOT_EXPRESSION_COPYING = TRUE`

`M55_IMPLEMENTATION_MUST_BE_INDEPENDENTLY_AUTHORED = TRUE`

`CREATOR_PROGRAM_TRUTH_REQUIRED_BEFORE_FIRST_AFFILIATE_LINK = TRUE`

`CREATOR_EARNINGS_EXPLAINABILITY_REQUIRED = TRUE`

`BENCHMARK_TO_M55_PROVENANCE_REQUIRED = TRUE`

Public competitor/vendor patterns may inform M55 requirements; competitor code, terms text, branding, distinctive UI expression, and non-public implementation are not implementation sources.

## M55 operator facts / R2-B2 payer-form freeze — Human-approved 2026-09-10

These are durable M55 operating facts and must not be guessed from generic "company" language.

`M55_OPERATOR_FORM = SOLE_PROPRIETOR`

`M55_BUILD_MODEL = SOLO_BUILD`

`M55_EMPLOYEES = NONE`

`M55_PAYS_SALARY_OR_WAGES = FALSE`

`M55_IS_SALARY_PAYER_FOR_WITHHOLDING = FALSE`

Human clarification: M55 is not a corporation and does not currently employ workers or pay salary/wages.

### Current R2-B2 consequence

Under current JFTC public guidance, a sole-proprietor ordering business that does **not** use employees is not a `特定業務委託事業者`. If a Creator affiliate relationship is a covered `業務委託`, M55 still must satisfy the Article 3 transaction-condition disclosure requirement, but the additional duties imposed on `特定業務委託事業者` — including the statutory payment-deadline framework — are not the current M55 payer branch.

`FREELANCE_ACT_M55_ORDERER_ROLE_IF_AFFILIATE_IS_COVERED_DELEGATION = BUSINESS_COMMISSIONER_NOT_SPECIFIED_COMMISSIONER_CURRENT_FACTS`

`FREELANCE_ACT_ARTICLE_3_DISCLOSURE = REQUIRED_IF_COVERED_TRANSACTION`

`FREELANCE_ACT_60_DAY_PAYMENT_DEADLINE = NOT_APPLICABLE_TO_CURRENT_M55_IF_AFFILIATE_IS_COVERED_DELEGATION`

Under NTA No.2793, when the payer is an individual who is not a payer of salaries, source withholding on remuneration/fees is generally not required except specified cases such as hostess remuneration.

`M55_PAYER_SIDE_SOURCE_WITHHOLDING_FOR_JP_RESIDENT_ORDINARY_AFFILIATE_COMMISSION = NOT_REQUIRED_UNDER_CURRENT_PAYER_FACTS`

The unresolved academic question of whether ordinary web-affiliate commission could fall inside a category such as `外交員等` does not control M55's current Japan-resident ordinary Affiliate payer obligation while the individual/no-salary-payer exception applies. Nonresident/foreign-recipient payouts remain a separate tax/treaty branch.

### Invalidation

Re-open the relevant legal/tax branch before cash payout if any of these change:

- M55 begins using employees under the then-current JFTC definition;
- M55 begins paying salary/wages, including a tax treatment that makes M55 a salary payer;
- M55 changes from sole proprietor to corporation or another entity form;
- Creator relationship changes from Affiliate-first to sponsored/commissioned deliverables;
- law or official guidance materially changes.

`M55_EMPLOYEE_OR_PAYROLL_STATUS_CHANGE = R2_B2_LEGAL_TAX_INVALIDATOR`

This fact freeze does not authorize payout runtime. R2-B2 closure still requires independent review of the public-evidence mapping and explicit Human R2 final acceptance.

## Operator-status cross-reference — Human-approved 2026-09-10

Normative operator/business-state authority: `docs/ssot/M55_OPERATOR_BUSINESS_STATUS_SSOT.md`.

Current frozen facts:
- sole proprietor;
- solo build;
- zero employees;
- zero salary/wage payments;
- pre-revenue / zero M55 business revenue;
- development phase.

Creator Revenue must consume those facts rather than re-infer them.

`CREATOR_REVENUE_OPERATOR_FACTS_REFERENCE = M55_OPERATOR_BUSINESS_STATUS_SSOT`

First employee, first salary, entity conversion, invoice-status change, first revenue, sponsored-Creator conversion, nonresident payout or material legal change reopens only the affected Creator legal/tax branch.

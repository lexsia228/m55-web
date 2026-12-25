# M55 High-Cost Evidence Ledger

Status: **ACTIVE** (control-tower reference)
Last updated: **2026-08-28** (Global commercial Japanese comprehension authority reconciliation)
Protocol: `docs/ssot/M55_EVIDENCE_REGISTRY_PROTOCOL_2026-05-16.md`
Operations map: `docs/ssot/M55_CONTROL_TOWER_OPERATIONS_MAP.md`

## Permanent rerun rule

**HIGH-COST CLOSED GREEN TESTS MUST NOT BE RERUN UNLESS AN INVALIDATING DEPENDENCY CHANGED.**

`GATE_LOCAL_UNPROVEN != HISTORICALLY_UNPROVEN`

Before requesting any high-cost test, search: current SSOT · Git history · prior gate reports · evidence artifacts · Human-approved proof · Preview/Production proof records.

**UNKNOWN** in this ledger means inventory/search gap only. It does **not** authorize rerunning the test.

## Phase-B payment-evidence preservation (2026-08-22)

Current Pair Wave 0 Phase-B local diff does **not** change:

- commercial pricing / product contract
- checkout routes
- Stripe fulfillment / webhook handlers
- wallet grant / consume logic
- ConsultRoom business logic
- `/api/room/core` send logic
- DB consume RPC / migrations

The dev-fixture default defect was **QA presentation only** and is now covered by `lib/m55/paidResult/paidSkuCapabilityInvariant.test.ts`.

**Therefore:** prior real-payment / fulfillment / consult evidence remains **valid**.
**Policy:** `REAL_PAYMENT_RERUN_PROHIBITED` for Phase-B commit path unless a future diff touches the paths above.

---

## Ledger entries

| GATE / CAPABILITY | STATUS | EVIDENCE LOCATION | COMMIT / ENV (if known) | HUMAN APPROVAL | INVALIDATING DEPENDENCIES | RERUN POLICY |
|---|---|---|---|---|---|---|
| Historical Stripe payments (inventory) | **CLOSED_WITH_LIMITATION** | `docs/ssot/M55_PHASE5_6H_5Q_A_HISTORICAL_STRIPE_PAYMENT_EVIDENCE_INVENTORY_2026-05-15.md` | pre–Product-Truth era · ¥1,000 JPY observation | Human screenshot (redacted) | Product-Truth price/SKU contract change · Stripe account migration | **No rerun** — historical inventory only |
| Evidence registry protocol | **CLOSED_GREEN** | `docs/ssot/M55_EVIDENCE_REGISTRY_PROTOCOL_2026-05-16.md` · `M55_PHASE5_6H_5Z_A0_EVIDENCE_REGISTRY_PROTOCOL_CHECKPOINT_2026-05-16.md` | docs @ 2026-05-16 | Protocol adoption | Protocol schema break | **No rerun** |
| Auth namespace / fresh checkout canary | **CLOSED_GREEN** | `docs/ssot/M55_AUTH_NAMESPACE_FRESH_CHECKOUT_CANARY_FREEZE_R_2026-05-23.md` · `M55-EVID-20260523-AUTH-NAMESPACE-FRESH-CHECKOUT-CANARY-FREEZE-R-001` | Production · `M55-core-Development` · `launch-cohort-primary` | Human namespace observation | Clerk app split change · checkout entry rewrite | **No rerun** unless checkout/auth dependency changes |
| DTR ¥1,000 fresh checkout + fulfillment | **CLOSED_GREEN** | `docs/ssot/M55_BACKEND_COMMERCE_CONTRACT_C_FRESH_LANE_COMPOSITE_CLOSE_R_2026-05-25.md` · `M55_SYSTEM_SSOT.md` (2026-05-25 composite) · `M55-EVID-20260525-BACKEND-COMMERCE-CONTRACT-C-FRESH-LANE-COMPOSITE-CLOSE-R-001` | Production · `launch-cohort-primary` · one live payment | `FRESH-CHECKOUT-D-EXEC go` | checkout · webhook · fulfillment · wallet grant path change | **No rerun** — composite close |
| Included reply consume (first send) | **CLOSED_GREEN** | `docs/ssot/M55_FRESH_INCLUDED_REPLY_CONSUME_SQL_R_2026-05-24.md` · composite close §B step 5 | Production · `/api/room/core/send` 200 | Human send attestation | send RPC · wallet consume logic change | **No rerun** |
| ¥500 additional-reply purchase smoke | **CLOSED_GREEN** | `docs/ssot/M55_FRESH_ADDITIONAL_REPLY_500_PAYMENT_SMOKE_R_2026-05-25.md` · `M55-EVID-20260525-FRESH-ADDITIONAL-REPLY-500-PAYMENT-SMOKE-R-001` | Production · legacy ¥500 lane | Human one payment | Stripe product lane retirement without replacement proof | **No rerun** |
| Purchased-ticket consume | **CLOSED_GREEN** | `docs/ssot/M55_FRESH_ADDITIONAL_REPLY_PURCHASED_TICKET_CONSUME_R_2026-05-25.md` · `M55-EVID-20260525-FRESH-ADDITIONAL-REPLY-PURCHASED-TICKET-CONSUME-R-001` | Production · post-¥500 wallet | Human one send | consume RPC / send route change | **No rerun** |
| Fresh lane composite (pay + webhook + unlock + consumes) | **CLOSED_GREEN** | `docs/ssot/M55_BACKEND_COMMERCE_CONTRACT_C_FRESH_LANE_COMPOSITE_CLOSE_R_2026-05-25.md` | Production · Contract-C fresh lane | Composite close gate | Any row above dependency change | **No rerun** |
| ¥600 Light→Full upgrade recovery | **CLOSED_GREEN** | `docs/ssot/M55_CURRENT_STATE.md` § LIVE LIGHT→FULL UPGRADE RECOVERY · RPC v2 migration `20260813000000_*` | Production repair runner | `M55_CONFIRM_ONE_SHOT_LIGHT_TO_FULL_UPGRADE_REPAIR_20260813` | upgrade RPC / fulfillment rewrite | **No rerun** |
| Preview / Production environment separation | **CLOSED_GREEN** | `lib/m55/previewRemoteApply/remoteConnectionAuthority.ts` · `docs/planning/m55_preview_post_remediation_deletion_smoke_human_runbook.md` · preview deletion smoke scripts | Preview: `m55-preview` / `m55-soul-preview` · Production forbidden: `m55-soul-core` | Human separation evidence + authority pins | Supabase project rebinding · Clerk prod/dev swap | **No rerun** unless env binding changes |
| Preview post-remediation deletion smoke | **CLOSED_WITH_LIMITATION** | `docs/planning/m55_preview_post_remediation_deletion_smoke_human_runbook.md` · `scripts/preview/m55_preview_post_remediation_deletion_smoke.ts` | Preview-only human runbook | Separate Human GO per runbook | deletion RPC / auth model change | **No rerun** without new Human GO |
| Pair P5 dedicated Preview deletion smoke (2026-12-12) | **CLOSED_GREEN / PREVIEW / NO_REPLAY** | [Pair P5 runbook closeout](../planning/m55_preview_post_remediation_deletion_smoke_human_runbook.md#2026-12-12-pair-p5-closeout) | One consumed synthetic fixture and natural signed user.deleted event at historical candidate `693c21eb` | Human accepted final classifier | Clerk or endpoint/signature binding, Preview target, deletion RPC/cascade, fixture ownership or evidence-linkage change | **NO REPLAY** of consumed episode |
| Production public smoke (logged-out) | **CLOSED_GREEN** | `docs/ssot/M55_PHASE5_6H_5I_PRODUCTION_POST_DEPLOY_PUBLIC_SMOKE_EVIDENCE_CHECKPOINT_2026-05-15.md` | Production deploy checkpoints | Human/ops observation | public route architecture break | **No rerun** for Phase-B |
| Checkout creation (Stripe page reach) | **CLOSED_WITH_LIMITATION** | `docs/ssot/M55_PHASE5_6H_5U_L_A_CHECKOUT_CREATION_CONTROLLED_RETRY_GREEN_EVIDENCE_2026-05-15.md` | Production · checkout.stripe.com reach | Human attestation | Stripe env / price binding change | **No rerun** unless checkout binding changes |
| SKU capability regression (automated) | **CLOSED_GREEN** | `lib/m55/paidResult/paidSkuCapabilityInvariant.test.ts` · gate report 2026-08-22 | local @ `3e65076…` feature HEAD | Human authorization (regression patch gate) | commercial contract · fulfillment math · fixture default change | **No rerun** unless those files change again |
| Preview Light+Full capability runtime smoke (pair funnel) | **NOT_EXECUTED** (blocked) · **SUPERSEDED** by Human authority | Prior gate attempt · Human 2026-08-22: real payment history already complete | Preview @ `3e65076…` binding proven · no purchase executed | Human: do not rerun payment smoke | N/A — explicitly prohibited | **PROHIBITED** — use historical + automated invariants |
| Product Truth Light=1 / Full=5 dedicated Preview purchase matrix | **UNKNOWN** (no single named closure doc) | Partial: composite close (legacy ¥1k static product era) · machine contract @ HEAD · Human attestation of 16 historical test payments (conversation authority, not repo-enumerated) | Mixed legacy + current price points | Human extensive payment testing (out-of-band) | Explicit Product-Truth checkout/fulfillment code change | **No rerun** for Phase-B — Human authority + SKU invariants suffice until dependency changes |
| Idempotency replay (consult send) | **CLOSED_WITH_LIMITATION** | `docs/ssot/M55_PHASE5_BACKEND_COMMERCE_CONTRACT_C_FRESH_VALIDATION_PATH_PLANNING_2026-05-23.md` · composite lane | Production fresh lane | Planned/observed in Contract-C chain | idempotency RPC change | **No rerun** for Phase-B |
| Webhook mutation / DB migration runtime smokes | **CLOSED_WITH_LIMITATION** | Various Phase-5 docs · RPC v2 migration evidence in CURRENT_STATE | Production migrations applied | Human GO per migration | new migration touching same RPC | **No rerun** unless new migration invalidates |
| Pair Wave-A source / public-boundary closure | **CLOSED_GREEN** | `docs/ssot/M55_EXECUTION_STATE.json` · `pairWaveAClosureTransition` · product commit `9c7245b1ee0c98a3418520e3160885a80cc1c62a` · client-boundary commit `81a341210a9cbb70776626b5b55ba6a7c6f1dbb1` · reviewed diff SHA-256 `64f9d5b68446da7718a0b5ada5d0947e86ec8bbb45983116bff48876505f931c` · Codex GREEN P0/P1/P2=0 · 354 focused tests · Preview `dpl_GpmUfdbJReqD74RpRcCQ1GQJqYUC` READY @ `81a3412` · remote CI completed/no failures | feature `feat/m55-pair-relation-stage-v1` · PR #165 MERGED | Independent Codex source review GREEN | `CompatibilityGuestExperience.tsx` · `pairReadingGuestClientSafe.ts` · `pairReadingGuestResult.ts` · `pairReadingGuestContract.ts` · `currentContextContract.v2.ts` · `topFreeEntryPublicCopy.ts` · `pairFreeInsightSpecV2.ts` · `pairReadingRenderer.ts` | **NO RERUN** absent actual invalidation — dependency-scoped only |
| Pair Wave-A user-visible commercial closure | **USER_VISIBLE_CLOSED_GREEN** | `docs/ssot/M55_EXECUTION_STATE.json` · `pairWaveAUserVisibleClosureTransition` · source SHA `81a341210a9cbb70776626b5b55ba6a7c6f1dbb1` · Preview `dpl_GpmUfdbJReqD74RpRcCQ1GQJqYUC` · Safari STP 250 / Safari 27.0 / WebKit 21626.1.2.19.2 · Codex auditor · Cursor implementer · independence PASS · browser GREEN P0/P1/P2=0/0/1 · Human APPROVED · accepted P2 `P2-A11Y-RESULT-HEADING-LEVEL` · PR #165 merge `3a87ee84129086a261c4f34a074e8b63fd735b99` · Production `dpl_8incbWrtaJunn7T3G8wGzozTQG8E` READY @ `3a87ee8` · 10 screenshot SHA-256 hashes in transition | PR #165 MERGED @ `2026-08-27T03:32:05Z` | Human commercial approval APPROVED | same product dependencies as source closure + browser-evidence invalidators in transition | **NO RERUN** absent dependency invalidation — Pair Premium sales-funnel validation is **NOT** part of this CLOSED GREEN |
| Pair Premium Production commerce switch | **CLOSED_GREEN** | `docs/ssot/M55_EXECUTION_STATE.json` · `pairPremiumActivationTransition` · Production Pair DB delivery contract **CLOSED GREEN / NO-REPLAY** · Stripe live Product/Price/webhook **CLOSED GREEN / NO-REPLAY** | Human authority 2026-08-28 | Human accepted activation | comprehension-quality remediation lane · Pair real-payment E2E resume authorization | **NO RERUN** for Production commerce switch / DB delivery / Stripe live wiring |
| Pair real-payment E2E | **CLOSED_GREEN / PRODUCTION / NO_REPLAY** | `docs/ssot/M55_PAIR_P5_PRODUCTION_PAYMENT_E2E_CLOSEOUT_2026-10-07.md` · `M55-EVID-20261007-PAIR-P5-VERCEL-DEPLOYMENT-001` · `M55-EVID-20261007-PAIR-P5-STRIPE-PAYMENT-001` · `M55-EVID-20261007-PAIR-P5-STRIPE-EVENT-001` · `M55-EVID-20261007-PAIR-P5-SUPABASE-FULFILLMENT-001` · `M55-EVID-20261007-PAIR-P5-M55-UI-001` · Production merge SHA `2f3c5a7c5a5b732d527ff498d48951a5ddab970d` · deployment `dpl_****t5WE` · Clerk email prefill → live Checkout ¥1,480 → `complete`/`paid` → `checkout.session.completed` → fulfillment → owned report → `/my` card → `/synastry/report/[reportId]` six-chapter revisit · `M55_EXECUTION_STATE.json` Pair E2E substate **stale / reconciliation-required** (not edited here) | 2026-10-07 Human GO · controlled live payment | Human Production runtime proof | Pair checkout route / Checkout Session construction · product/price/product-key binding · Stripe live account or webhook endpoint/event binding · shared webhook dispatch branch for Pair · compatibility validation/fulfillment code · `m55_fulfill_compatibility_report_v1` · compatibility purchase-context/owned-report DB schema or ownership contract · owned-report retrieval/auth ownership · My Page Pair-library API (if library delivery/revisit revalidated) · Production env binding changing Stripe/Supabase/Clerk identity | **NO RERUN** for this exact E2E proof path unless an invalidator above changes. A legitimate new Pair purchase for a **different partner** is normal commerce and is **not** forbidden by QA no-replay. Never charge the same already-paid context again just to re-prove idempotency. |
| `public.entitlements_current` Security Definer View | **REAL_SECURITY_DEBT** | recorded in `globalCommercialJapaneseComprehensionTransition.deferredSecurityDebt` | deferred | remediation **DEFERRED SEPARATE SECURITY LANE** | Pair activation relevance **NONBLOCKING** | **NO REMEDIATION** in global-comprehension gate |
| Four-Surface Creator Readiness (R1) | **CLOSED_GREEN** | `docs/ssot/M55_EXECUTION_STATE.json` · `fourSurfaceCreatorReadinessTransition` · commit `4aafc4a3eeb37c1ab72e948b1b02bb3b22242c60` · 38-path candidate · exact Playwright `Pair R1 and R3 relation grammar 390/430` **1/1 PASS** · semantic safety **259/259 PASS** · global TSC **RED_PREEXISTING_101_DIAGNOSTICS** (TSC PASS not claimed) · tracked patch SHA-256 `3d81a317ae48759729bdf11e9f9d67c1c9625a867271b2809eedfbea3fb7f120` · complete archive SHA-256 `46db362742e417d5f0742a9c5378a1bb2e8c551dee9dacd114e42992d9a0ca48` · machine evidence SHA-256 `8a949b2d7ea51a0908edc65373dcc20c3274e5d26b671e0a1da93f510122f1c0` | feature `feat/m55-four-surface-creator-readiness-v1` · local commit only | Human approved local commit 2026-09-05 | relevant R1 source/contract changes only — new chat, missing screenshot, reassurance request **NOT** invalidation | **NO RERUN** absent dependency invalidation |
| R8 isolated provider mapper (15/15) + authenticated refresh sync (LOCAL) | **CLOSED_GREEN** | Downloads `m55_r8_successful_authenticated_provider_sync_2026-11-15.json` SHA `e8dbf87a14bffecbfaa7de865708f70259485bdef264c7d690cb4781f8416a2a` · mapper patch SHA `80293372f8daad35b0d1529871be648ff7cb9b55fe0778cfe87c371aa336971f` · feature `feat/m55-r8-a-provider-onboarding-v1` @ `dbfac439` · isolated stack only | Human GO 2026-11-15 | Mapper logic change · Stripe account rebinding · isolated DB reset | **No rerun** |
| R8 Connect webhook LOCAL signed replay + idempotency | **CLOSED_GREEN** | Downloads webhook e2e delta + route patch SHA `632e9388b5e4ef58520e0cd35324dde5feb10416a2a8b65197691fc1d579956a` · 34/34 route tests · isolated **TEST** stack only | Human GO 2026-11-14 | Webhook ingress allowlist change · middleware matcher change | **No rerun** — Stripe **TEST** direct forward delivery **not proven** (not Production live webhook proof) |
| R8 Production DB introduction (P3 + Settlement APPLY + AFTER_BATCH_B POSTCHECK) | **CLOSED_GREEN / NO_REPLAY** | `docs/ssot/M55_EXECUTION_STATE.json` · `r8ProductionDbIntroductionClosureTransition` · main @ postcheck `c856971bcca5e26f957ca122594bf45d63c38efa` · Production `dpl_5UtuEcKy5PonxjXLT42yfeAs9jbv` · P3 migration `20261120181000` · Settlement migration `20261218193000` SHA `47dfa7d39a8e02a3d31b9e6b2970465b82593560546ad37c8ac6d3f7b002e2c3` · postcheck SQL SHA `408f4e54bdd8fd359401e9477d687927b4413f9cb8f75c64d028c432dc5303e5` · PR **#293** postcheck contract · APPLY COMMIT_ACK `2026-12-24T18:15:37Z` · Human terminal PASS `M55_R8_SETTLEMENT_BATCH_B_POSTCHECK_VERDICT: PASS` `phase=AFTER_BATCH_B` · off-repo prep `~/.m55/r8-step0-preapply-20261216` · postcheck psql log **not** repo-persisted | Human GO 2026-12-25 · Production SQL lanes closed | Settlement migration re-apply · postcheck SQL oracle replacement · P3 replay · provider/cash activation | **NO RERUN** for APPLY/POSTCHECK lanes absent invalidation — **does not** prove payout/provider/cash/Revenue Ready |

---

## HOME Commercial Visual / SEO handoff — reuse registry (2026-11-15)

**Purpose:** Record Human-attested completed evidence for HOME Wave 1 planning. This section is **handoff / no-replay authority only**. It does **not** grant `USER_VISIBLE_CLOSED_GREEN`, Production GREEN, Revenue Ready, or HOME implementation closure.

| Evidence item | Status | Durable reference (repo or Human bundle) | Confirmed scope | Rerun policy | Resume / invalidation |
|---|---|---|---|---|---|
| Codex originality / Eastern-methods / AI-technology / commercial-moat audits | **CLOSED_GREEN / NO_REPLAY** | Human-attested audit completion (2026-11-15 handoff); supporting artifacts may live outside Git — **do not fabricate repo paths or SHAs** | Claim-boundary for public differentiation only — not product runtime proof | **NO RERUN** unless Product Truth, copy claims, or method authority materially changes | New unsupported moat copy in user-visible surfaces |
| Cursor HOME commercial visual bounded mapping (READ-ONLY) | **COMPLETE / NO_REPLAY** | Session work unit `M55-WORKTREE-seo-ai-discovery-v1` · baseline observation `b71577dd3401539177c7d451e949d23205a44179` · mapping output 2026-11-15 | Delta-only HOME improvement candidates; Wave 1 path allowlist `HomePanel.tsx` / `HomePanel.module.css` | **NO RERUN** for gate convenience | Material change to frozen poster, product order, or prices |
| Human actual-screen review (10 captures) | **HUMAN_ATTESTED / NOT_REPO_ENUMERATED** | Human confirmation 2026-11-15 — screenshot set **not** stored in this repository | Commercial visual direction approval for Wave 1 planning — **not** closure | **NO RERUN** as a substitute for post-implementation diff review | Post-Wave-1 material HOME diff |
| Durable handoff bundle | **HUMAN_CANONICAL_HANDOFF** | `~/Downloads/M55_COMMERCIAL_VISUAL_SEO_HANDOFF_20261115.zip` (Human-named bundle; verify presence locally — absent file is **not** evidence failure for SSOT registration) | Cross-session continuity for SEO + HOME commercial lane | **NO_REPLAY** of bundle creation | Superseding Human handoff with conflicting scope |

**Explicit non-promotion:** WT-060 Registry registration and this ledger section **record** Human GO (2026-11-15) and reuse/no-replay evidence. They **do not** grant new implementation authorization, new product scope, or closure status by themselves. **LOCAL HOME Wave 1 approval authority remains the Human GO** named in `M55_DECISION_LOG.md` § 2026-11-15 — not the Registry row or ledger table. This section does **not** supersede `M55_EXECUTION_STATE.json` CURRENT / NEXT (`PAYOUT_AND_SETTLEMENT` at handoff time).

---

## Human-attested payment volume (non-repo-enumerated)

Human authority (2026-08-22): **16 successful test payment transactions** across M55 commercial development history, including current/legacy paid price points.

This ledger **does not enumerate** individual PaymentIntent rows (redaction policy). Durable repo evidence for the **fresh Production lane** is the Contract-C composite close and child `M55-EVID-*` records above.

---

## Related active closures preserved by Phase-B

| Area | Status | Notes |
|---|---|---|
| Luminous TOC / Phase-B visual (Human) | **CLOSED_GREEN** | Do not reopen in precommit |
| SKU regression prevention patch | **CLOSED_GREEN** | `SKU_CAPABILITY_REGRESSION_PREVENTION_GREEN` |
| Real payment rerun | **PROHIBITED** | `REAL_PAYMENT_RERUN_PROHIBITED` |

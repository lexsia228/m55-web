# M55 Multi-Agent Parallel Operating Model SSOT

Status: **ACTIVE / HUMAN-APPROVED OPERATING MODEL**
Version: **1.2.1**
Human approval date: **2026-09-09** (Merge Manager batch authorization: **2026-12-05**; Fresh-chat §K1 index: **2026-12-05**)

This file is the durable operating contract for running multiple AI agents, ChatGPT conversations, Cursor/Codex sessions, and Grok Bots in parallel without losing lane ownership, evidence provenance, or M55 Control Tower authority.

It is an **operating-model SSOT**, not a new product roadmap stage and not an executable gate owner.

The sole executable authority for `CURRENT EXECUTION GATE` and `NEXT SINGLE ACTION` remains:

`docs/ssot/M55_EXECUTION_STATE.json`

This operating model is subordinate to `AGENTS.md`, the Product Authority Pack, `M55_EXECUTION_STATE.json`, and lane-specific normative SSOTs.

---

## A. Frozen operating principles

`M55_MULTI_AGENT_METHOD_VERSION = 1.2.1`

`ONE_LANE_ONE_MUTATION_OWNER = TRUE`

`ONE_BOT_ONE_CONTROLLER = TRUE`

`READ_ONLY_AUDITOR_DOES_NOT_IMPLEMENT = TRUE`

`PARALLELISM_DOES_NOT_REORDER_ROADMAP = TRUE`

`SEPARATE_WORKSPACE_REQUIRED_FOR_PARALLEL_MUTATION = TRUE`

`DYNAMIC_GIT_FACTS_REQUIRE_FRESH_OBSERVATION = TRUE`

`LOCAL_ONLY_BRANCH_NOT_VISIBLE_TO_CLOUD = TRUE`

`AUDIT_OUTPUT_IS_SUPPORTING_EVIDENCE_ONLY = TRUE`

`HUMAN_FINAL_ACCEPTANCE_REMAINS_REQUIRED_WHERE_CONTRACT_REQUIRES = TRUE`

A new chat, new model, new Bot, or missing prior conversation is **not** an invalidator and does **not** authorize replaying CLOSED GREEN work.

---

## B. Authority and role topology

### B1. Human

Human owns:

- final product/commercial acceptance where required
- explicit approval for consequential mutation when the active gate requires it
- architecture/economics changes
- real provider / Production / payment activation decisions
- adjudication when independent agents materially disagree and evidence alone does not resolve the dispute

No AI role may silently replace Human approval requirements.

### B2. Control-Tower ChatGPT

The Control-Tower ChatGPT owns:

- cross-lane coordination
- executable-state reconstruction
- dynamic Git/PR/main reconciliation
- conflict detection between lanes
- Creator Revenue / provider / legal-tax control when that lane is assigned to it
- acceptance/rejection/defer disposition of external audit findings
- deciding when a finding is a true invalidator versus supporting evidence
- ensuring one lane cannot silently reorder another

The Control-Tower ChatGPT is the **integration coordinator**, not automatically the implementer.

### B3. Lane-owner ChatGPT

A specialized ChatGPT conversation may own one bounded lane such as UIUX.

A lane-owner ChatGPT:

- controls only its assigned lane
- may coordinate Cursor/Codex/Grok for that lane
- must not advance global `CURRENT` / `NEXT`
- must not mutate another lane's financial/provider/SSOT semantics
- must hand cross-lane conflicts back to the Control-Tower ChatGPT

A lane-owner ChatGPT is **not** a peer global execution-state authority.

### B4. Cursor

Cursor is the default mutation/implementation agent when implementation is authorized.

Cursor must use the exact registered/dedicated worktree or branch for its lane.

Cursor must not self-promote implementation to merged/Production state.

### B5. Codex Sol / independent high-cost reviewer

Codex Sol is used for:

- high-cost product/layout/design reasoning
- exact-diff review
- actual-browser or evidence-heavy independent judgment when applicable
- adversarial review that should remain independent from the implementer

An implementer must not self-certify an independent review when the lane contract requires independent evidence.

### B6. Grok Bot

Grok Bot is primarily a **long-running read-only auditor / red-team / repository mapper**.

By default it does **not** mutate repository or GitHub state. A **bounded Merge Manager** role exists only under explicit Human **batch authorization** frozen per §Q.

Preferred uses:

- repo-wide static audits
- adversarial test-matrix generation
- missing-contract / reuse mapping
- state-drift detection
- independent UIUX screenshot critique
- post-push exact-diff / PR red-team
- long-running evidence collection that does not require mutation
- cross-PR integration monitoring, CI/conflict/dependency triage, and **Human-authorized** sequential merge execution per §Q

Grok must **not** become a second implementation writer for the same lane merely because unused usage is available.

Grok must **not** perform any PR close, Ready-for-review, merge, branch update, or other GitHub mutation outside a frozen Human batch authorization packet.

---

## C. One lane, one mutation owner

At any moment, a lane may have many readers/reviewers but only one mutation owner.

Examples:

- UIUX lane: Cursor may implement; Codex and Grok may review read-only.
- Creator Revenue lane: a future authorized implementation agent may mutate; Revenue Grok remains read-only.

If two agents would edit the same source family concurrently:

**STOP / MUTATION_OWNERSHIP_CONFLICT**

Resolve ownership before either continues.

Parallel work is allowed only when:

- lanes are scope-separated, or
- workspaces are isolated, and
- file ownership does not conflict, and
- merge order is explicitly reconciled against fresh `origin/main`.

---

## D. One Bot, one controller

Each Grok Bot has exactly one controlling ChatGPT/lane owner for the duration of a task.

Do not send competing instructions from multiple ChatGPT conversations to the same Bot.

Example topology:

- `M55 Revenue Auditor` → controlled by Control-Tower / Creator Revenue lane.
- `M55 UIUX Auditor` → controlled by UIUX lane-owner ChatGPT.

If responsibility changes, explicitly hand the Bot over before issuing new instructions.

**STOP / BOT_CONTROLLER_CONFLICT** if two controllers issue materially different instructions.

---

## E. Workspace isolation

### E1. Local mutation worktrees

Concurrent implementation agents must use separate Git worktrees/branches.

Never solve concurrency by sharing one dirty worktree.

Before mutation, establish:

- `pwd`
- branch
- HEAD
- `git status --porcelain`
- registered ownership
- fresh `origin/main`

### E2. Grok cloud workspaces

Grok Bots may share the same underlying cloud computer. Therefore each Bot must use a distinct clone/directory.

Example only:

```text
/workspace/m55-revenue-audit
/workspace/m55-uiux-audit
```

Do not rely on folder names as authority; verify remote, branch/ref, HEAD, and clean state.

### E3. Local-only branch visibility

A cloud Bot cannot inspect an unpushed local-only branch.

When a candidate is local-only:

- cloud repo/main = repository authority/context
- screenshots/patches/artifacts = current local-candidate evidence
- do not claim main contains the local candidate
- do not infer local CSS/source from remote main
- after push, re-pin the exact remote branch SHA for exact-diff review

---

## F. Evidence classes must stay separate

Every multi-agent report must distinguish:

1. **Durable authority** — SSOT, machine contracts, frozen policies.
2. **Fresh remote facts** — GitHub main, PR, branch, CI, deployment identity.
3. **Fresh local facts** — local worktree branch/HEAD/dirty state when actually observable.
4. **Candidate artifacts** — screenshots, patches, reports, exported evidence.
5. **External-provider evidence** — Stripe/support/legal/tax/provider communications.
6. **Agent inference/opinion** — not authority until accepted and recorded.

Never promote an agent statement into runtime truth merely because another agent repeats it.

---

## G. Standard Grok workflow

Use this sequence for a Grok task:

### G1. SAFE SETUP

Verify:

- Grok cloud computer, not local machine
- correct repository remote
- dedicated workspace
- exact pinned branch/ref/HEAD where available
- clean `git status --porcelain`
- applicable `AGENTS.md` / SSOT read
- mutation prohibition

Stop after setup and return a READY token.

### G2. READ-ONLY AUDIT

Run the bounded audit only.

Do not:

- edit
- install merely to make tests run
- commit/push/PR
- mutate provider/DB/env
- spawn a second implementation agent

### G3. REPORT

The report must identify:

- pinned authority
- evidence boundary
- commands executed
- commands not executed
- exact findings
- confidence/limitations
- final classification
- final clean-state proof

### G4. PRIMARY ADJUDICATION

The controlling ChatGPT classifies every material finding as exactly one:

- `ACCEPT_FOR_IMPLEMENTATION`
- `REJECT_FALSE_POSITIVE`
- `DEFER_TO_OWNING_GATE`
- `NEEDS_FRESH_EVIDENCE`
- `REAL_INVALIDATOR`

Audit output alone does not authorize mutation.

### G5. IMPLEMENTATION

Only accepted findings enter the authorized implementation agent's contract.

### G6. POST-PUSH RED-TEAM

After a candidate branch is pushed, Grok may independently inspect the exact remote branch/diff and verify whether accepted findings were actually closed.

---

## H. UIUX parallel pattern

Preferred UIUX topology:

```text
Human
  ↓
UIUX lane-owner ChatGPT
  ├─ Cursor = implementation
  ├─ Codex Sol = high-cost product/layout review
  └─ Grok UIUX Auditor = independent read-only red-team
```

The UIUX lane may proceed in parallel with Creator Revenue when:

- it uses a separate worktree/branch
- it does not alter Creator Revenue financial/provider semantics
- Creator Revenue does not alter the active UIUX candidate files
- both refresh `origin/main` before PR/merge
- any overlapping file is escalated before mutation

For a local-only UIUX branch, Grok should review current visual appearance from screenshots/artifacts and use remote main only for stable authority/benchmark context.

After push, Grok may switch to exact branch/diff red-team.

---

## I. Creator Revenue parallel pattern

Preferred Creator Revenue topology:

```text
Human
  ↓
Control-Tower ChatGPT / Creator Revenue lane owner
  ├─ authorized implementation agent = future bounded mutation
  └─ M55 Revenue Auditor (Grok) = long-running read-only audit/red-team
```

Revenue Grok findings are supporting evidence.

They must not:

- select a payout provider
- activate Connect
- invent legal/tax rules
- implement R3–R8 early
- reorder the Creator Revenue roadmap
- reopen frozen economics absent a real invalidator

Provider-independent work may continue when external follow-up is non-blocking, but cash activation remains fail-closed to the owning gates.

---

## J. Cross-lane sync block

When two ChatGPT lanes run concurrently, exchange a compact sync block rather than copying whole chat histories.

Template:

```text
M55 CROSS-LANE SYNC BLOCK

REMOTE MAIN:
<FRESH_SHA>

SOLE EXECUTABLE AUTHORITY:
docs/ssot/M55_EXECUTION_STATE.json

CURRENT:
<FRESH_CURRENT>

NEXT:
<FRESH_NEXT>

LANE A:
owner=<controller>
mutation_owner=<agent or NONE>
branch/worktree=<fresh fact or UNKNOWN>
scope=<bounded scope>

LANE B:
owner=<controller>
mutation_owner=<agent or NONE>
branch/worktree=<fresh fact or UNKNOWN>
scope=<bounded scope>

SHARED RULES:
- separate workspaces
- one lane one mutation owner
- one Bot one controller
- no roadmap reorder
- no CLOSED GREEN replay absent invalidator
- no cross-lane semantic mutation
- refresh origin/main before push/PR/merge
- STOP on overlapping mutation ownership
```

Do not freeze a SHA from this template into timeless authority. Dynamic facts must be freshly observed.

---

## K. Fresh-chat recovery protocol

When the current ChatGPT conversation becomes unavailable, a completely new conversation must not require the Human to re-explain this operating method.

Recovery sequence:

1. Read `AGENTS.md`.
2. Read `docs/ssot/M55_EXECUTION_STATE.json`.
3. Read `docs/ssot/README.md`.
4. From the SSOT index, read this file:
   `docs/ssot/M55_MULTI_AGENT_PARALLEL_OPERATING_MODEL_SSOT.md`.
5. Read the active lane SSOT(s), including Creator Revenue SSOT while active.
6. Reobserve fresh `origin/main`, open PRs, branch HEAD SHAs, and CI from GitHub (or `npm run m55:context` / `npm run m55:handoff` when local runtime exists). Do not treat stale local main or prior chat as authority.
7. If local runtime is unavailable, explicitly report `LOCAL_RUNTIME_UNAVAILABLE`; do not invent worktree state.
8. Reconstruct current parallel topology from fresh evidence and dated decision records.
9. Return a compact recovery report before proposing mutation.

### K1. Control Tower chat-swap anchors (references only)

These pointers **index** existing contracts. They do not create new approval, weaken gates, or change boot semantics in `AGENTS.md` or `docs/ssot/M55_GPT_COLD_START_ACCEPTANCE.md`.

**Git-first and lane continuation**

- Read `docs/ssot/M55_GIT_FIRST_ENTRYPOINT.md` and `docs/ssot/M55_GIT_PREFLIGHT_MANIFEST.json`.
- Reconstruct `CONTINUATION_HANDOFF` with all manifest `continuationHandoff.requiredFields`: `lane`, `owner`, `workspaceOrRef`, `authorizedTask`, `candidateSha`, `mutablePaths`, `observedAt`.
- When every required field is freshly verified and no hard trigger or semantic expansion entered scope, the new session may use `CONTINUATION_FAST_PATH` per the entrypoint. Missing, stale, or contradictory handoff → default `FULL_REPO_PREFLIGHT`.
- A new chat must **not** infer new Human GO, merge authority, or expanded mutation scope from chat memory.

**Cross-lane observation index (non-authoritative)**

- `ops/M55_DEVOPS_SIDE_LANE_CONNECTOR.md` links [GitHub Issue `#263`](https://github.com/lexsia228/m55-web/issues/263) as a **shared observation / delta index only**.
- Issue `#263` is not executable authority, not a substitute for `CONTINUATION_HANDOFF`, and not permission to publish private or local-only evidence.

**Assigned PR / exact HEAD / mutation owner**

- Pin remote review and recovery facts from GitHub: `PR`, `BRANCH`, `HEAD_SHA`, `BASE_SHA` (see §O7 cross-device handoff packet).
- Mutation owner and mutable paths come from lane ownership, manifest handoff, and `docs/ssot/M55_WORKTREE_REGISTRY.md` with fresh Git identity — not from folder names or chat recall.
- Restored **Human GO** means only what is frozen in durable evidence: `CONTINUATION_HANDOFF`, an explicit lane gate, a §Q batch authorization packet, or a separately recorded Human decision that the recovery report cites by reference (PR comment, gate record). Silence or prior-chat summary is not GO.

**Derived local handoff (optional)**

- When local runtime exists, `npm run m55:handoff` (`scripts/m55-control-tower-handoff.mjs`) may supply derived Git + execution-state observations. It is **not** authority; `docs/ssot/M55_EXECUTION_STATE.json` remains sole executable NEXT owner.

**Grok Merge Manager**

- For Human batch-authorized PR sequencing/merges, read **§Q** in this file. Grok remains read-only by default; §Q applies only under an explicit frozen batch packet.

**Cold-start acceptance vs ordinary chat swap**

- `docs/ssot/M55_GPT_COLD_START_ACCEPTANCE.md` is the zero-memory **acceptance regression** contract. Run it only when `docs/ssot/M55_EXECUTION_STATE.json` `acceptance.revalidationRequired=true` or a real handoff-mechanism invalidator applies. Ordinary Control Tower chat replacement uses this §K recovery path and does **not** by itself require cold-start rerun (`NEW_CHAT_ALONE_IS_NOT_INVALIDATION`).

Required recovery report:

```text
M55_MULTI_AGENT_RECOVERY_REPORT

EXECUTABLE_AUTHORITY=
CURRENT=
NEXT=
REMOTE_MAIN=
PREFLIGHT_PROFILE=                    # CONTINUATION_FAST_PATH | FULL_REPO_PREFLIGHT | PINNED_REVIEW_PREFLIGHT | UNKNOWN

CONTINUATION_HANDOFF=                 # RECONSTRUCTED | MISSING | STALE | N/A
ACTIVE_LANES=
LANE_OWNERS=
MUTATION_OWNERS=
REMOTE_PR_PINS=                       # PR | HEAD_SHA | BRANCH per assigned item, or UNKNOWN
HUMAN_GO_BOUNDARY=                    # frozen scope cited from durable evidence, or UNKNOWN
READ_ONLY_AUDITORS=
KNOWN_WORKSPACES=
LOCAL_ONLY_CANDIDATES=
PENDING_HANDOFFS=
AUTHORITY_CONFLICTS=
SAFE_NEXT_ACTIONS=
```

If any required role/ownership fact cannot be established, report `UNKNOWN` rather than guessing.

A new chat must **not** rerun completed audits merely to reconstruct the topology.

---

## L. Dated first-adoption snapshot — 2026-09-08

This is historical context, not timeless dynamic Git authority.

The first Human-approved M55 use of this operating model used:

- Control-Tower ChatGPT for cross-lane coordination and Creator Revenue
- separate UIUX ChatGPT for the UIUX lane
- Cursor as UIUX implementer
- Codex Sol for high-cost UIUX judgment/review
- `M55 Revenue Auditor` Grok Bot as Creator Revenue read-only auditor
- planned `M55 UIUX Auditor` Grok Bot as UIUX read-only red-team
- Human as final commercial/architecture approval authority

The key lesson frozen from first adoption:

**Do not add more agents as more writers. Add them as independent readers/reviewers unless a lane explicitly assigns mutation ownership.**

---

## M. Conflict and stop conditions

STOP and escalate when any of these occur:

- `MUTATION_OWNERSHIP_CONFLICT`
- `BOT_CONTROLLER_CONFLICT`
- execution-state contradiction
- unexpected dirty workspace
- wrong repository/remote
- local-only evidence represented as remote fact
- stale branch represented as current candidate
- two lanes need the same file family concurrently
- audit agent attempts mutation
- provider/Production/DB/Stripe action without explicit owning-gate authority
- a review tries to reopen CLOSED GREEN work without an invalidating dependency

No reset, clean, stash, rebase, force push, history rewrite, or destructive conflict resolution merely to make parallel work fit.

---

## N. Persistence rule

This operating model must be changed only by explicit Human decision.

Ordinary lane progress, branch changes, merged PRs, or new Bot instances do **not** require rewriting this SSOT.

Only update this SSOT when the operating topology/rules themselves change.

Dynamic branch/HEAD/worktree/PR facts belong in fresh observations, lane state, or decision records — not in timeless operating rules.

---

## O. Cross-device control / audit topology — Human-approved 2026-09-09

This section freezes the **role separation**, not a permanent hardware requirement. The Human may later move a role to another device without changing the semantic model, provided the authority and handoff rules remain intact.

### O1. Current approved operating topology

Dated current topology:

```text
Human
├─ Mac local plane
│  ├─ Cursor = authorized implementation / mutation when a gate permits it
│  ├─ registered Git worktrees = local candidate state
│  └─ Codex desktop/local session = local exact-diff / evidence-heavy independent review where useful
│
├─ Windows control / remote-audit plane
│  ├─ Control-Tower ChatGPT = cross-lane integration and adjudication
│  ├─ additional bounded ChatGPT task(s) = lane-specific work only
│  ├─ M55 Revenue Auditor / other Grok Bot = long-running read-only red-team
│  └─ ordinary Codex task = independent remote PR/exact-diff review; Codex Replay only for supported imported historical-thread replay/comparison
│
└─ GitHub
   └─ shared cross-device authority for pushed branch / PR / exact SHA / CI / durable evidence
```

`GITHUB_IS_CROSS_DEVICE_HANDOFF_AUTHORITY = TRUE`

`LOCAL_MUTATION_PLANE_AND_REMOTE_AUDIT_PLANE_MUST_NOT_BE_CONFUSED = TRUE`

`REMOTE_AUDIT_REQUIRES_PUSHED_SHA_OR_EXPLICIT_ARTIFACT = TRUE`

`LOCAL_UNPUSHED_DIFF_IS_NOT_REMOTE_FACT = TRUE`

The current Human practice is Mac for local mutation/Codex review and Windows for Control Tower/Grok. Codex Replay was evaluated on both platforms on 2026-09-09: Windows lacked required controller/runtime; Mac controller opened but only exposed imported historical-thread replay. This is a dated capability observation, not a timeless platform prohibition. The durable rule is the local-vs-remote authority boundary and ordinary Codex as the direct PR reviewer.

### O2. Mac local plane

The Mac local plane is currently the default place for:

- Cursor implementation;
- registered worktree mutation;
- local test execution;
- local Git facts;
- local screenshots/artifacts;
- Codex review that genuinely has access to the local candidate.

A local reviewer may reason about an unpushed candidate only when it actually has that local worktree/artifact.

Do not represent a Mac-local candidate as GitHub/remote truth before push.

### O3. Windows control / remote-audit plane

The Windows plane is currently the default place for:

- Control-Tower ChatGPT;
- parallel bounded ChatGPT tasks;
- Grok Bot operations;
- ordinary Codex remote review tasks when available;
- Codex Replay only when a supported imported historical thread exists;
- GitHub/PR/remote evidence review.

Windows/cloud reviewers must not assume access to Mac filesystem/worktrees.

For exact remote audit, pin:

- repository;
- PR number or branch;
- exact HEAD SHA;
- base SHA when material;
- review contract/prompt;
- mutation prohibition when reviewer is read-only.

### O4. Ordinary Codex vs Codex Replay

These are different tools and must not be conflated.

**Ordinary Codex task**
- is the primary direct independent reviewer for PR / exact-diff / local candidate review;
- may inspect a local worktree only when that task genuinely has access to it;
- for remote PR review, must freshly observe GitHub PR HEAD / current main and treat the local branch as context only;
- does not implement when the review contract is read-only.

**Codex Replay**
- is a historical-thread replay/comparison controller;
- observed Mac controller v1.0.128 exposes `Choose imported Claude threads` and does not provide a direct PR-review prompt submission surface when `Imported threads = 0`;
- observed Windows tasks lacked the required controller tool / Python runtime;
- therefore is **not** a required PR-review path and must not block M55 work;
- may be used later when a supported imported historical thread exists and replay comparison is materially useful.

`ORDINARY_CODEX_IS_PRIMARY_DIRECT_PR_REVIEWER = TRUE`

`CODEX_REPLAY_DIRECT_PR_REVIEW = NOT_SUPPORTED_BY_OBSERVED_WORKFLOW`

`CODEX_REPLAY_IS_OPTIONAL_COMPARATIVE_AUDIT_TOOL = TRUE`

`CODEX_REPLAY_UNAVAILABLE_MUST_NOT_BLOCK_OWNING_GATE = TRUE`

`CODEX_REPLAY_IS_NOT_FINANCIAL_RUNTIME = TRUE`

### O5. Grok Bot current use

Recent approved addition:

- `M55 Revenue Auditor` Grok Bot on the Windows/control side;
- long-running read-only repository mapping, adversarial audit, benchmark/legal/tax review, state-drift review, and post-push red-team;
- controlled by exactly one ChatGPT/lane owner per task.
- **`M55 Merge Manager` (Grok Bot)** on the Windows/control side when Human batch authorization explicitly delegates PR operations per §Q; GPT remains overall command tower.

Grok results remain supporting evidence until Control-Tower adjudication.

Auditor findings do **not** by themselves authorize merge. Merge Manager execution requires a separate frozen Human batch packet per §Q.

`GROK_BOT_IS_READ_ONLY_BY_DEFAULT = TRUE`

`GROK_BOT_MERGE_MANAGER_IS_LIMITED_DELEGATION_ONLY = TRUE`

`GROK_BOT_UNAPPROVED_MUTATION_PROHIBITED = TRUE`

`GROK_BOT_IS_NOT_FINANCIAL_RUNTIME = TRUE`

### O6. Capability discovery before manual workaround

An AI session must not state that a useful external capability is unavailable merely because it was not used previously.

When the task materially benefits from an external reviewer/integration and the current environment supports capability/plugin discovery:

1. inspect currently available/connected capabilities;
2. prefer an already connected appropriate tool;
3. if unavailable, preserve a repo-local replay/review prompt;
4. never claim a review ran unless actual output/evidence exists.

`TOOL_CAPABILITY_DISCOVERY_BEFORE_UNAVAILABLE_CLAIM = REQUIRED_WHEN_SUPPORTED`

`REVIEW_PROMPT_PERSISTENCE_REQUIRED_WHEN_REVIEW_CANNOT_RUN_INLINE = TRUE`

### O7. Cross-device handoff packet

For a pushed candidate, the minimum cross-device review packet is:

```text
REPOSITORY=
PR=
BRANCH=
HEAD_SHA=
BASE_SHA=
SCOPE=
REVIEW_CONTRACT=
MUTATION_ALLOWED=NO|YES
KNOWN_OPEN_ITEMS=
EXPECTED_OUTPUT_TOKEN=
```

For an unpushed candidate, replace remote HEAD authority with explicit local evidence and state:

`LOCAL_CANDIDATE_NOT_REMOTE_AUTHORITY`.

---

## P. Risk-weighted audit depth

`AUDIT_DEPTH_IS_RISK_WEIGHTED = TRUE`

`RUNNING_ALL_AGENTS_ON_EVERY_CHANGE = PROHIBITED_AS_DEFAULT`

The goal is high assurance without wasting Human/AI time.

### P1. LOW — docs/editorial / no semantic money or runtime change

Default:
- required CI/static guards;
- Control-Tower or lane-owner review;
- no mandatory Grok + Codex duplication unless the doc itself changes legal/tax/money authority.

### P2. MEDIUM — user-visible/product behavior, non-money

Default:
- required CI/tests;
- lane-required actual-browser/Human visual evidence when applicable;
- at least one genuinely independent reviewer where the lane contract calls for it (Codex or Grok chosen by task fit).

### P3. HIGH — money / tax / provider / security / ledger / idempotency / payout

Default review stack before merge/activation:

```text
primary evidence / SSOT
+ implementation-owner validation
+ GitHub CI
+ Grok read-only adversarial review when materially useful
+ Codex independent exact-diff/state review
+ Control-Tower cross-review adjudication
+ Human approval where required
```

Examples:
- commission formula;
- rate locking;
- refund/reversal;
- tax withholding/remittance;
- invoice/tax profile;
- payout batching;
- Stripe Connect transfer;
- webhook idempotency/order;
- payout destination/security;
- append-only ledger;
- reconciliation.

No reviewer may silently substitute for deterministic tests or for Human approval required by the owning contract.

### P4. Financial runtime boundary

`AI_REVIEWERS_DO_NOT_HOLD_FINANCIAL_AUTHORITY = TRUE`

`PRODUCTION_MONEY_EXECUTION_REMAINS_DETERMINISTIC_GATED_CODE = TRUE`

Grok/Codex/ChatGPT may monitor, explain, investigate, classify, and recommend. They do not become the financial ledger, tax calculator of record, or direct unrestricted payout executor.

Future automated operations should be exception-driven:

- deterministic code owns calculation/state/idempotent actions;
- AI helps with anomaly/compliance triage and explanation;
- uncertain/high-risk cases fail closed or escalate;
- Human handles bounded exceptions rather than routine per-payout approval.

---

## Q. Grok Bot Merge Manager — batch authorization and continuous execution

Status: **ACTIVE / HUMAN-APPROVED (2026-12-05)**

Purpose: reduce per-PR Human relay while preserving Git-first safety, lane ownership, required reviews, Human visual/product judgment, host enforcement, and executable state authority.

This section is **operating delegation only**. It does **not** change `docs/ssot/M55_EXECUTION_STATE.json` CURRENT/NEXT, reopen CLOSED GREEN, weaken `docs/ssot/M55_GIT_FIRST_HOST_ENFORCEMENT_SSOT.md`, or permit governance auto-merge.

Coordination reference (non-authoritative): GitHub Issue `#263` on `lexsia228/m55-web`.

### Q1. Role split

| Role | Responsibility |
|---|---|
| GPT / Control Tower | overall command tower, adjudication, product/visual gates where required |
| Cursor / Codex | existing bounded implementation and direct independent PR review |
| Grok Merge Manager | read-only mapping/monitoring by default; **Human batch-authorized** PR/CI/conflict/dependency sequencing and merge execution only within a frozen packet |
| Human | batch GO that freezes scope; merge of governance/operating-model PRs; exceptions and global STOP |

`PARALLELISM_DOES_NOT_REORDER_ROADMAP = TRUE` — Merge Manager does not advance executable NEXT.

### Q2. Frozen constants

`GROK_MERGE_MANAGER_BATCH_AUTHORIZATION_REQUIRED = TRUE`

`GROK_MERGE_MANAGER_CONTINUOUS_EXECUTION_WITHIN_BATCH_ONLY = TRUE`

`GROK_MERGE_MANAGER_SEQUENTIAL_MAIN_MERGE_ONLY = TRUE`

`GROK_MERGE_MANAGER_POST_MERGE_FRESH_VERIFICATION_REQUIRED = TRUE`

`GROK_MERGE_MANAGER_SKIP_BLOCKED_CONTINUE_SAFE = TRUE`

`GROK_MERGE_MANAGER_EXCEPTION_ONLY_HUMAN_REPORTING = TRUE`

`GROK_MERGE_MANAGER_DELTA_ONLY_RECONFIRMATION = TRUE`

`GROK_MERGE_MANAGER_DELTA_RECONFIRMATION_IS_NOT_MUTATION_AUTHORIZATION = TRUE`

`GROK_MERGE_MANAGER_HEAD_DRIFT_SUSPENDS_ALL_ITEM_MUTATIONS = TRUE`

`GROK_MERGE_MANAGER_SELF_REAPPROVAL_PROHIBITED = TRUE`

`GROK_MERGE_MANAGER_ITEM_OPERATION_ALLOWLIST_REQUIRED = TRUE`

`GROK_MERGE_MANAGER_COMPLETE_FIRST = TRUE`

`AUTOMATED_GOVERNANCE_MERGE_PROHIBITED` remains **TRUE** per Host Enforcement SSOT.

`AUTOMATED_PR_APPROVAL_PROHIBITED` remains **TRUE**.

Merge Manager **never** bypasses branch protection, required checks (`verify-git-first-preflight`), enforcement-critical re-audit rules, or lane-required independent review.

### Q3. Human batch authorization packet (required before PR mutation)

Before Grok executes any GitHub PR mutation, Human must issue one batch GO that freezes at minimum:

```text
BATCH_ID=
HUMAN_APPROVED_AT=
CONTROLLING_CHATGPT_OR_LANE=
GROK_BOT_INSTANCE=
ALLOWED_OPERATIONS=                    # batch ceiling only; subset e.g. close | ready | update_branch | merge
PINNED_ITEMS=                          # one line per item: PR_NUMBER | HEAD_SHA | BASE_SHA | BRANCH | ITEM_ALLOWED_OPERATIONS
INTEGRATION_ORDER=                       # explicit merge sequence for dependent PRs
ACCEPTANCE_PER_ITEM=                   # required CI, review state, checks, Human visual when applicable
DEPENDENCIES=                          # item → prerequisite PR/SHA/gate
STOP_CONDITIONS=                         # global STOP triggers for the batch
EXPLICIT_EXCLUSIONS=                   # PRs/ops NOT in batch
EXECUTION_STATE_MUTATION=NO            # must remain NO unless separate Human gate authorizes
PROHIBITED=                            # force-push, main direct push, DB/Stripe/Clerk/Vercel prod, price/product contract
```

Absent or ambiguous fields → **STOP** (fail-closed).

**Per-item operation allowlist:** `ALLOWED_OPERATIONS` is the batch-wide **ceiling**. Each `PINNED_ITEMS` line must declare `ITEM_ALLOWED_OPERATIONS` as a subset of that ceiling. The **effective** permission for an item is the intersection: an operation must appear in **both** `ALLOWED_OPERATIONS` and that item's `ITEM_ALLOWED_OPERATIONS`. Unlisted, ambiguous, mismatched, or ceiling-violating operations → **STOP** for that item. This applies to all PR mutations including `merge`, `ready`, `close`, and `update_branch`.

A batch GO for operating-model documentation does **not** include merge of that documentation PR or closure/merge of unrelated open PRs unless each is explicitly listed in `PINNED_ITEMS` with matching `ITEM_ALLOWED_OPERATIONS`.

### Q4. Continuous execution inside the batch

Within an active frozen batch, Grok may:

- run read-only investigations and monitoring without additional per-step Human approval;
- at each **mutation boundary**, freshly confirm repo identity, exact pinned `HEAD_SHA`, the intended operation against batch ceiling **and** item `ITEM_ALLOWED_OPERATIONS`, diff delta, CI, dependencies, and lane ownership;
- proceed to the next authorized operation without asking Human for routine success steps **only** while the item remains authorized under §Q3 and §Q7.

Grok must **not** treat delta reconfirmation or review evidence as substituted Human authorization.

Human reporting target inside the batch:

- batch completion summary;
- material judgment calls;
- per-item BLOCKED retention;
- global STOP.

Routine per-PR success narration is **not** required.

### Q5. Sequential safe merge to `main`

For each item where `merge` is in the effective allowlist (§Q3):

1. confirm observed PR `HEAD_SHA` **exactly equals** the pinned `HEAD_SHA` for that item; any drift → **suspend all mutations** for that item per §Q7 (do not merge on a new HEAD under the old pin);
2. confirm required checks and owning-contract review gates for the pinned HEAD;
3. perform **one** `merge` operation only if still within item effective allowlist;
4. fetch fresh `origin/main` and record resulting merge SHA;
5. re-validate downstream pinned items against new main (conflicts, required checks, stale HEAD);
6. continue only with items still valid under the frozen batch packet and §Q7.

If an authorized `update_branch` or other mutation changes a pinned item's HEAD, **all further mutations on that item suspend** until Human issues an amended batch packet with the new exact HEAD and `ITEM_ALLOWED_OPERATIONS`.

Merge order is **sequential**, never parallel merges to `main`.

Non-fast-forward or force-push → **STOP** for that item and dependents.

### Q6. Skip blocked / continue safe

When one pinned item becomes BLOCKED (CI failure, review failure, **HEAD drift / HEAD_SHA mismatch**, operation not in effective allowlist, conflict, missing approval, acceptance mismatch):

- **retain** that item and any dependents that require it;
- **continue** unrelated pinned items that remain valid and independent;
- record BLOCKED reason with PR + HEAD observed.

Global **STOP entire batch** when any of:

- `main` abnormal or unexpected protection/check regression;
- shared safety/governance plane contradiction;
- Authority conflict among SSOT, execution state, or pinned acceptance;
- common dependency graph becomes ambiguous;
- attempted operation would violate `AUTOMATED_GOVERNANCE_MERGE_PROHIBITED` or enforcement-critical adoption rules.

### Q7. Exact HEAD authorization and CLOSED GREEN

`HEAD_CHANGE_INVALIDATES_ONLY_AFFECTED_REVIEW_DELTA = TRUE`

`HEAD_DRIFT_SUSPENDS_ALL_ITEM_PR_MUTATIONS = TRUE`

If a pinned item's observed `HEAD_SHA` differs from the frozen `PINNED_ITEMS` value **for any reason** (including an authorized `update_branch` that advanced the branch):

- **suspend all mutation authorization** for that item: `merge`, `ready`, `close`, `update_branch`, and any other PR mutation;
- **resume is prohibited** until Human approves an **amended batch packet** naming the new exact `HEAD_SHA` and explicit `ITEM_ALLOWED_OPERATIONS` (and amended `ALLOWED_OPERATIONS` ceiling when needed);
- delta-only reconfirmation may inform Human re-approval but is **not** mutation authorization; Grok must **not** self-re-approve or restart mutations from review evidence alone;
- unaffected independent items may continue when still valid under the unchanged batch packet.

CLOSED GREEN areas are **not** reopened for full rerun; delta work supports re-approval judgment only on the changed HEAD/diff/dependency surface.

### Q8. Prohibited even under batch GO

- silent or implicit batch scope expansion;
- any PR mutation without listed PR + exact pinned `HEAD_SHA` **and** effective per-item operation allowlist match;
- mutations on a new HEAD under an old pin without amended Human batch packet;
- Grok self-re-approval or treating delta reconfirmation / audit output as authorization;
- operations absent from `ITEM_ALLOWED_OPERATIONS`, absent from batch ceiling, or ambiguous between the two;
- weakening host rules or required checks;
- auto-approving reviews;
- mutating Production provider/DB/env/Stripe/Clerk/Vercel settings;
- product/pricing/entitlement contract changes;
- editing `docs/ssot/M55_EXECUTION_STATE.json` unless a **separate** Human executable-state gate authorizes it;
- implementing source in lanes owned by another mutation owner.

### Q9. Relationship to Draft-PR-first and Codex

Draft-PR-first handoff remains the default implementation boundary (`docs/ssot/M55_DRAFT_PR_FIRST_REVIEW_MODEL_SSOT.md`).

Ordinary Codex remains the primary **direct independent exact-diff reviewer**; Grok Merge Manager does not replace Codex review contracts.

`ready`, `merge`, `close`, `update_branch`, and other PR mutations each require explicit listing in **both** batch `ALLOWED_OPERATIONS` (ceiling) and that item's `ITEM_ALLOWED_OPERATIONS`, plus exact `HEAD_SHA` match at the mutation boundary. Review evidence and delta reconfirmation do not replace Human amended batch authorization after HEAD drift.


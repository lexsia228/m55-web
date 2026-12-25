# M55 Draft-PR-First Review Model SSOT

Status: **ACTIVE / HUMAN-APPROVED / FROZEN OPERATING MODEL**  
Version: **1.0.0**  
Human approval date: **2026-09-13**

This file freezes the default M55 handoff model for moving an implementation candidate from the mutation plane to independent review with the same assurance and less transfer latency.

It is a **cross-lane operating SSOT**. It is intentionally reusable outside UIUX when the owning lane permits the same review boundary.

It does **not** authorize a lane, mutation, merge, deploy, provider action, database action, or Production action by itself.

Authority precedence remains:

1. `AGENTS.md`
2. `docs/ssot/M55_EXECUTION_STATE.json` for executable CURRENT/NEXT
3. task-class / lane-specific normative SSOT
4. `docs/ssot/M55_MULTI_AGENT_PARALLEL_OPERATING_MODEL_SSOT.md`
5. this file for the review-handoff method

If an owning gate or higher authority explicitly requires pre-commit or pre-push review, that stricter requirement wins.

---

## A. Frozen method constants

`M55_DRAFT_PR_FIRST_REVIEW_MODEL_VERSION = 1.0.0`

`DRAFT_PR_FIRST_REVIEW_IS_DEFAULT_WHEN_ELIGIBLE = TRUE`

`GITHUB_PUSHED_EXACT_SHA_IS_REMOTE_REVIEW_HANDOFF_AUTHORITY = TRUE`

`LOCAL_PATCH_MANUAL_RELAY_NOT_REQUIRED_WHEN_DRAFT_PUSH_IS_AUTHORIZED = TRUE`

`IMPLEMENTER_SUMMARY_IS_NOT_A_SUBSTITUTE_FOR_EXACT_DIFF = TRUE`

`INDEPENDENT_REVIEW_PINS_EXACT_PR_HEAD_SHA = TRUE`

`HEAD_CHANGE_INVALIDATES_ONLY_AFFECTED_REVIEW_DELTA = TRUE`

`MAIN_DIRECT_PUSH_PROHIBITED = TRUE`

`FORCE_PUSH_PROHIBITED = TRUE`

`READY_FOR_REVIEW_AND_MERGE_REMAIN_SEPARATE_GATES = TRUE`

`PRODUCTION_DEPLOY_OR_PROVIDER_MUTATION_REMAINS_SEPARATE_HUMAN_GO = TRUE`

`HUMAN_FINAL_ACCEPTANCE_REMAINS_REQUIRED_WHERE_OWNING_CONTRACT_REQUIRES = TRUE`

The assurance model is changed at the **handoff boundary**, not weakened.

---

## B. Problem this SSOT solves

A local-only or Cursor Cloud candidate cannot be directly inspected by a remote Control Tower, Codex task, Grok Bot, or another device unless the candidate is:

- pushed to a remote branch / Draft PR, or
- manually exported as a patch/artifact.

Manual patch export remains valid, but it adds transfer latency and Human relay work without increasing assurance when a safe Draft PR push is already permitted.

Therefore, for eligible work, M55 uses the pushed Draft PR exact SHA as the canonical independent-review handoff artifact.

---

## C. Default eligible workflow

The default high-assurance flow is:

```text
FRESH PREFLIGHT
→ BOUNDED LOCAL IMPLEMENTATION
→ FOCUSED LOCAL VALIDATION
→ COMMIT TO DEDICATED FEATURE BRANCH
→ NON-FORCE PUSH TO THE SAME DRAFT PR BRANCH
→ REMOTE CI ON THE EXACT HEAD
→ INDEPENDENT EXACT-DIFF REVIEW
→ PREVIEW / ACTUAL-BROWSER / HUMAN VISUAL WHEN REQUIRED
→ HUMAN READY-FOR-REVIEW / MERGE DECISION
→ NORMAL MERGE
→ POST-MERGE FRESH MAIN VERIFICATION
```

For an eligible gate, the implementation authorization may bundle:

```text
LOCAL IMPLEMENTATION
+ REQUIRED FOCUSED VALIDATION
+ ATOMIC COMMIT
+ NON-FORCE PUSH TO DRAFT PR
```

provided the gate explicitly freezes:

- repository / branch ownership;
- mutable path allowlist;
- required tests/checks;
- commit scope;
- non-force push destination;
- explicit prohibition on Ready-for-review, merge, Production deploy, provider/DB/env mutation, and force/history rewrite.

This avoids a separate Human relay step solely to transport an uncommitted diff to the remote reviewer.

---

## D. Quality-equivalence invariants

Moving independent review to the pushed Draft PR boundary MUST NOT reduce quality.

Before commit/push, the mutation owner must still prove all gate-required local invariants, including as applicable:

- correct repo / branch / worktree / HEAD;
- no unrelated dirty or staged work;
- exact mutable-path allowlist;
- focused tests;
- typecheck / lint / build when selected by the gate;
- `git diff --check`;
- secret/sensitive-data scan where relevant;
- no prohibited runtime/provider/DB/env mutation;
- exact commit scope.

After push, the independent reviewer MUST inspect remote evidence for the exact PR head rather than relying on the implementer's narrative report.

The minimum remote review packet is:

```text
REPOSITORY=
PR=
BASE_SHA=
HEAD_SHA=
CHANGED_PATHS=
EXACT_DIFF=
CI_STATUS=
REVIEW_CONTRACT=
KNOWN_LIMITATIONS=
```

If the PR head changes after review, the reviewer re-pins the new exact head and performs delta-only re-review of the affected change. Previously accepted unaffected evidence is not replayed without an invalidator.

---

## E. Draft PR semantics

A pushed Draft PR candidate is:

- **REMOTE DURABLE CANDIDATE EVIDENCE**;
- inspectable by GitHub-connected reviewers;
- not merged;
- not `main`;
- not Production;
- not user-visible merely because it is pushed;
- not authorization for deployment, provider mutation, or runtime activation.

Do not conflate:

`PUSHED_TO_DRAFT_PR`

with:

`REVIEW_GREEN`, `READY_FOR_REVIEW`, `MERGED`, `PRODUCTION_GREEN`, or `CLOSED_GREEN`.

---

## F. Risk-weighted application

This model is reusable across M55 tasks, but eligibility is risk-weighted.

### F1. LOW — docs / editorial / bounded non-runtime changes

Default:

- local validation;
- commit + non-force push to Draft PR;
- normal CI;
- Control-Tower or lane-owner exact-diff review;
- no duplicated independent reviewer unless the owning contract requires one.

### F2. MEDIUM — user-visible / product behavior / non-money runtime code

Default:

- local validation;
- commit + non-force Draft push;
- exact-head CI;
- at least one independent exact-diff reviewer when required by the lane;
- Preview/runtime evidence when behavior depends on deployment/runtime;
- Human visual/product approval when the owning quality contract requires it.

### F3. HIGH — security / auth / money / tax / provider / ledger / idempotency / payout

Draft-PR-first handoff MAY still be used, but it does not reduce the audit stack.

Default before merge/activation:

```text
implementation-owner validation
+ pushed exact SHA
+ GitHub CI
+ independent exact-diff/security review
+ runtime/Preview evidence when material
+ Control-Tower adjudication
+ Human approval where required
```

If the owning gate says `NO_COMMIT`, `NO_PUSH`, or requires pre-push independent review, this SSOT does not override it.

---

## G. Ineligible / exception cases

Do NOT use automatic Draft-PR-first push when any of the following applies:

- the active gate explicitly prohibits commit or push;
- the candidate may contain secrets, credentials, private customer data, protected legal evidence, or other content that must not be placed on GitHub;
- the correct branch/worktree ownership is unresolved;
- unrelated dirty/staged work cannot be separated safely;
- the mutation scope is not frozen;
- the branch destination is ambiguous;
- the requested operation would require force push, rebase, reset, stash, history rewrite, or destructive cleanup without explicit Human authorization;
- the candidate changes Production/provider/DB/env state rather than only repository content;
- an incident-response or security rule requires local-only containment;
- a higher-authority lane contract requires another evidence boundary.

In these cases, fail closed to explicit artifact/local review or the stricter owning-gate process.

---

## H. Mutation-owner contract

When Draft-PR-first is authorized, Cursor or another mutation owner may proceed automatically only through the bounded remote-candidate boundary.

Allowed when explicitly authorized by the gate:

- edit allowlisted files;
- run selected local validation;
- stage only allowlisted files;
- create the atomic candidate commit;
- fetch/revalidate remote divergence;
- perform a non-force push to the dedicated feature/Draft PR branch;
- update Draft PR description with validation evidence when the workflow allows it.

Still prohibited unless separately authorized:

- direct push to `main`;
- force push;
- rebase/history rewrite;
- mark Ready for review;
- merge;
- Production deploy;
- provider/DB/env/Stripe/Clerk/Supabase mutation;
- broad scope expansion;
- changing another lane's files or semantics.

---

## I. Independent reviewer contract

After Draft push, the reviewer should retrieve evidence directly from GitHub whenever possible:

- fresh PR metadata;
- exact base/head SHA;
- changed paths;
- complete actual diff;
- exact-head CI/status checks;
- deployment identity/runtime evidence when relevant.

Manual patch transfer is a fallback, not the default, when GitHub remote evidence already contains the exact candidate.

Independent reviewers remain read-only unless a separate mutation gate assigns ownership.

Implementer self-review may support evidence but does not satisfy an independent-review requirement.

---

## J. Human-interaction target

For a well-bounded eligible task, the target Human interaction is approximately:

```text
GO
→ CONFIRM / REVIEW RESULT
→ MERGE GO
```

Human time should be spent on authorization, product/visual judgment, exceptions, and merge/Production decisions — not on transporting patch files between tools when GitHub can provide the same exact evidence automatically.

This is a latency optimization, not a relaxation of controls.

### J1. M55 HIGH-SPEED DEVELOPMENT — Human運用方針

Human-approved: 2026-12-04 (JST). This subsection reinforces the existing eligible workflow and does not replace sections A–J or K–N, the risk-weighted review requirements, or the owning gate's explicit authorization boundary.

今後、開発速度と収益化を優先する。

既存AGENTS.md・SSOT・Draft PR First Review Model・CONTINUATION_FAST_PATH・Issue #263を最大限再利用し、新規管理制度を作らない。

通常開発は高速モードを原則とする。

- UIUX・通常機能・バグ修正・SEO・非規範的docsは、機能または画面単位でまとめる。
- 適格な作業はHuman一括GOを取得し、Fresh確認・bounded実装・affected validation・actual diff・stage・atomic commit・non-force push・Draft PRまで、途中承認なしで連続実行する。
- Human承認は原則、実装からDraft PRまでの一括GOと、必要な受入・merge GOの2回に集約する。
- 各mutation boundaryの必要確認は内部で行う。
- GitHub上の証拠は直接取得し、HumanへのTXT・ZIP転送要求を最小化する。
- Codex・Grokの重複監査、全SSOT再読込、CLOSED GREEN再検証、不要な計画・報告・artifact生成を禁止する。
- Humanへの報告は完成、重要判断、例外、STOPを中心とする。
- 必須でない管理ドキュメント整理はまとめて行う。
- 新規Skills・Hooks・自動化開発を目的化しない。

DB・決済・認証・Security・Entitlement・Legal・provider・Production・規範SSOT・GLOBAL・商品契約変更は厳格モードとし、現行Authorityと必須安全gateを維持する。

既存の個別承認制限を勝手に解除しない。必須レビュー・Human Visual・商品判断・Merge承認を省略しない。

今回の方針は開発速度の改善であり、品質低下・先祖返り・無承認mutationを許可するものではない。

既存GREENを維持し、現在の担当laneから直ちに本来の開発へ戻ること。

COMPLETE → SELL → GROW → THEN DECIDE

#### J1 補強 — 完了優先・過剰細分化防止（2026-12-15 Human-approved persistence）

以下は §J1 の継続適用規範。§F3（HIGH RISK review requirements）、§J2（Grok Merge Manager batch authorization）、§M（Persistence / change rule）、および `docs/ssot/M55_MULTI_AGENT_PARALLEL_OPERATING_MODEL_SSOT.md` §K1（引継ぎ・Authority 復元契約）は変更・弱体化しない。同義規範の重複新設はしない。

| 定数 | 規範 |
|---|---|
| `COMPLETION_FIRST` | 正式な lane 完了条件を先に確定する。個別 GREEN 取得を目的化しない。現在の完了に必要な残存阻害を、許可された機能単位で一括処理する。 |
| `NO_UNNECESSARY_MICRO_GATES` | 必須でない確認項目・コマンド・個別欠陥ごとの独立 gate 新設を禁止する。必須確認は省略せず、可能な範囲で既存 gate 内部の確認として実行する。 |
| `NO_REDUNDANT_APPROVALS` | 既存 Human GO で明示承認済みの操作について、理由なく再承認を要求しない。GO の scope・operation・identity・期限・失効条件は維持する。承認を次の未承認工程へ自動継承しない。 |
| `CONSOLIDATED_REMEDIATION` | 関連する残存欠陥を一括整理し、承認範囲内でまとめて修正する。同じ問題の修正・レビューが繰り返される場合、根本原因と未解決の完了条件を整理し、個別の対症療法を反復しない。実在する新規の重大欠陥は無視しない。 |
| `RISK_WEIGHTED_DELTA_REVIEW` | 必要な独立レビューは完成候補単位に集約する。HEAD 変更時は新しい exact HEAD を確認し、変更依存と影響を受ける契約のみ再レビューする（§D・§F3 と整合）。具体的な invalidator がない限り、過去 GREEN の全面再監査を行わない。 |
| `REUSE_FIRST_COMPLETION` | 既存認証経路、Authority 発行機構、実装、validator、証拠、テスト、引継ぎ機構を優先再利用する。新規機構を作ること自体を目的化しない。 |
| `COMPLETION_BLOCKER_DISCIPLINE` | 正式完了を妨げる真正な阻害と、後続の改善候補を区別する。現行契約上必須でない改善を理由に完了を無期限に遅延させない。未解決の必須安全条件、セキュリティ欠陥、資金・DB・provider リスクを非阻害として扱わない。 |
| `HANDOFF_CONTINUITY` | チャット引継ぎ時は Git-first recovery と受理済み `CONTINUATION_HANDOFF` を利用する（§K1）。正式完了条件・受理済み証拠・残存阻害・既存承認範囲を引き継ぐ。新規チャットであること自体を再監査・再計画・gate 再開の理由にしない。不足・矛盾・失効のある Authority は推測せず、現行 STOP 条件に従う。 |
| `HUMAN_INTERACTION_COMPRESSION` | Human への報告を完成候補・必要な承認境界・重要な商品判断・真正な STOP に集約する。必要な Human 承認は省略しない。本来の開発を進めず、計画・報告・監査だけを繰り返すことを禁止する。 |

厳格モード（DB・決済・認証・Security・Entitlement・Legal・provider・Production・規範 SSOT・GLOBAL・商品契約）と過剰細分化は別問題である。§J1 段落の厳格モード要件および §F3 の HIGH RISK review stack は維持する。新規の自動承認・自動 merge 権限は作らない。本補強は特定 PR の mutation authorization ではない。

### J2. Grok Merge Manager — multi-PR batch (cross-reference)

When multiple **already pushed** PRs are in scope, Human may freeze one **batch authorization packet** (pinned PR/HEAD, allowed operations, merge order, acceptance, dependencies, STOP conditions) and delegate continuous execution to Grok Bot Merge Manager per `docs/ssot/M55_MULTI_AGENT_PARALLEL_OPERATING_MODEL_SSOT.md` §Q.

This extends J1's Human-interaction compression to pinned multi-PR packets. It does **not** authorize governance auto-merge, execution-state mutation, or operations on PRs omitted from the packet.

---

## K. Bot / agent reuse

This model is intentionally reusable for UIUX, editorial, code-quality, bounded auth/security remediation, and other repository-contained work.

A lane-owner Bot may use:

```text
SCAN
→ CLASSIFY
→ BOUNDED IMPLEMENT
→ VALIDATE
→ COMMIT
→ NON-FORCE DRAFT PUSH
→ STOP FOR INDEPENDENT REVIEW
```

only when that lane has explicitly authorized mutation ownership and Draft-PR-first eligibility.

Read-only Grok/Codex auditors do not become writers merely because the handoff is automated.

---

## L. Stop conditions

STOP and report when:

- exact branch/head ownership is not established;
- remote branch moved unexpectedly;
- non-fast-forward push would be required;
- changed paths exceed the allowlist;
- a required local check fails;
- CI fails on the exact pushed head;
- independent review finds a blocking issue;
- Preview/runtime evidence contradicts local assumptions;
- Human actual-use evidence reveals a regression;
- a higher-authority contract requires a stricter boundary.

No control is bypassed merely to preserve speed.

---

## M. Persistence / change rule

This operating model is frozen by explicit Human approval.

Ordinary task progress does not rewrite it.

Change this SSOT only when the Human explicitly changes the handoff/review operating model or a higher-authority security/governance requirement invalidates it.

Dynamic PR numbers, branch names, HEAD SHAs, and current lane facts must not be frozen here.

---

## N. GitHub Actions event-metadata freshness

Some GitHub Actions checks evaluate `pull_request` event payload fields such as the PR body. Re-running an existing workflow job can replay the original event payload rather than freshly reading later PR metadata edits.

Therefore, when a required PR-body marker or other event metadata is corrected after a failed run and the verifier still sees the stale value, trigger a fresh PR `synchronize` event with a bounded non-force commit on the same Draft PR branch instead of treating the rerun as authoritative fresh metadata.

The retrigger commit must not broaden the product/runtime diff. The subsequent review pins the new exact HEAD SHA and remains delta-only.

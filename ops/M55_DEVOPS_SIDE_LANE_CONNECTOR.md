# M55 DEVOPS side-lane connector

## Document role

This file connects existing M55 owners. It is a pointer and operations map, not an independent registry, not a dashboard, and not GLOBAL execution authority.

`docs/ssot/M55_EXECUTION_STATE.json` remains the sole executable owner of current execution gate and `nextSingleAction`. This connector does not replace or advance that owner.

Durable sections below are ongoing operational contract. The **Historical observations** section holds dated records only. Do not treat a historical observation as the current live state.

---

## Durable operational contract

### Authority ownership

| Concern | Owner | Connector role |
|---|---|---|
| Git-first identity and profile | `AGENTS.md`, `docs/ssot/M55_GIT_FIRST_ENTRYPOINT.md`, `docs/ssot/M55_GIT_PREFLIGHT_MANIFEST.json`, `docs/ssot/M55_SCOPE_AWARE_REPO_PREFLIGHT_SSOT.md` | Pointer only. No second identity procedure |
| Executable gate / NEXT | `docs/ssot/M55_EXECUTION_STATE.json` | Never rewritten from this lane |
| Worktree ownership | `docs/ssot/M55_WORKTREE_REGISTRY.md` | Not edited from DEVOPS allowlist phases unless Human reopens scope |
| Secret metadata | `ops/registries/secret_registry.json`, `docs/ops/control-plane/SECRET_METADATA_POLICY.md` | Registry-level declaration lives in JSON; policy governs item fields |
| Price-config metadata | `ops/registries/config_id_registry.json` | Registry-level declaration lives in JSON |
| Evidence levels and vault shape | `docs/ops/control-plane/ARCHITECTURE.md`, `docs/ops/control-plane/EVIDENCE_MODEL.md` | Reuse only |
| Derived handoff | `npm run m55:handoff` (`scripts/m55-control-tower-handoff.mjs`) | Reuse; script declares it is not authority |
| Derived context | `npm run m55:context` | Reuse |
| Checksums | `scripts/ops/hash_evidence.py` | Reuse on sanitized bundles; no wrapper |
| Secret pattern scan | `scripts/ops/secret_scan.py` | Reuse; no wrapper |
| JSON parse check | `scripts/ops/validate_json.py` | Parse only; not schema validation |
| Application identity constraints | `docs/ssot/M55_ENVIRONMENT_IDENTITY_REGISTRY_2026-05-18.md` on **merged main** | Cite; do not re-decide Clerk winner |
| Pricing / product / checkout | Existing product and funnel contracts | Unchanged from this lane |
| Cursor rules | `AGENTS.md`, `.cursor/rules/` | Reuse |

### Application / environment / credential management

**Application / service identity (metadata only)**

| Service | Registry presence | Binding | Notes |
|---|---|---|---|
| Stripe secrets | `secret_registry.json` items | UNVERIFIED | Six existing items; purposes unchanged |
| Supabase service role | item in secret registry | UNVERIFIED | Same |
| Clerk server secret | item in secret registry | UNVERIFIED | Clerk app choice stays with identity registry lane |
| OpenAI / prototype token | items in secret registry | UNVERIFIED | Same |
| Resend | OUT_OF_REGISTRY | UNKNOWN | No new credential item without Human GO |
| Preview Supabase | OUT_OF_REGISTRY | UNKNOWN | Same |
| Extra Clerk labels | OUT_OF_REGISTRY | UNKNOWN | Do not infer from secret env names |

**Application creation purpose:** UNKNOWN. Past app names are not proof of creation purpose.

**Environment binding:** UNVERIFIED. Item field `environment: production` is metadata text, not a verified Production binding.

**Credential and price-config declarations**

Authoritative machine copy:

- `credential_storage_declaration` in `ops/registries/secret_registry.json`
- `price_config_storage_declaration` in `ops/registries/config_id_registry.json`

Separated semantics (registry-wide, not per-item proof):

- General declared storage method: `APPLE_PASSWORDS_AND_KEYCHAIN` (Human declaration; does not prove each credential)
- Individual existence, storage location, recovery, verification: UNVERIFIED or UNKNOWN as declared in JSON
- Store inspection: NOT_PERFORMED until Phase 2 Human GO
- `vault_ref` values containing `M55-REL-PLACEHOLDER` are placeholder schema strings, not verified storage paths
- `verification_level` remains `L0`; do not promote without Human L2+ evidence
- No credential values, price IDs, suffixes, or fingerprints in Git

### Clerk constraints (main authority vs draft observation)

**Merged main authority:** `docs/ssot/M55_ENVIRONMENT_IDENTITY_REGISTRY_2026-05-18.md` on the branch you are executing against.

Preserve on main without weakening:

- `ai_action_policy` rows `ask_human` and `do_not_touch` (for example CK-11, HQ-01, UT-02, watchlist W-02 / W-10 / W-11)
- Application binding UNVERIFIED; creation purpose UNKNOWN
- No Clerk provider access, env reads, or binding re-investigation from this lane

**`STOP_USE` on main:** The literal token `STOP_USE` does **not** appear in the current merged copy of `M55_ENVIRONMENT_IDENTITY_REGISTRY_2026-05-18.md`. Effective stop behavior on main is expressed through `do_not_touch`, `ask_human`, `prohibited` deletion policy, and related watchlist rows—not through a `STOP_USE` label on main.

**Draft PR #260** (`docs/m55-clerk-registry-main-bridge-20261127`): OPEN draft as of historical observation 2026-11-29. It is **not** merged authority. Its body references a historical §11 observation that mentions `STOP_USE` alongside existing `do_not_touch` / `ask_human` constraints. Do not treat PR #260 as overriding main. Do not edit or merge it from DEVOPS. If it merges later, re-read main at merge SHA; do not backport draft text into this connector.

### Lane / mutation ownership

- Lane owner label: M55 DEVOPS
- Mutation owner: one authorized DEVOPS work unit at a time
- Profile for consequential DEVOPS integration: `FULL_REPO_PREFLIGHT`
- Exact path allowlist is defined per Human work order; default Phase 1 integration used five paths under `ops/`
- Cross-lane collision check: open PRs and worktree registry before edit
- GLOBAL gate and NEXT are read from `M55_EXECUTION_STATE.json` only

### Worktree lifecycle

- Classification authority: `docs/ssot/M55_WORKTREE_REGISTRY.md`
- Total `git worktree list` lines ≠ ACTIVE worktree count
- Do not delete, reset, or edit foreign worktrees from DEVOPS without explicit Human GO
- Registry edit is a hard-trigger `docs/ssot/**` change; hold unless explicitly authorized

### Mac storage lifecycle

**Durable rules**

- Distinguish worktree total from ACTIVE lifecycle count
- Distinguish generated cache deletion from worktree deletion
- Protect source trees, dirty worktrees, uncommitted work, un-pushed commits, and open PR branches
- Candidate identification is not deletion permission
- Before any deletion: fresh identity, exact paths, Human GO
- No gratuitous `npm install` or product builds for capacity mapping
- Current free space requires a **fresh observation**; historical waves do not prove today's capacity

**Closed waves (historical record — see also Historical observations)**

| Wave | Operation class | Status | Re-run policy |
|---|---|---|---|
| WAVE 1 | Removal of **27** generated cache directories (not worktrees) | CLOSED GREEN | Separate Human GO required to repeat or extend |
| WAVE 2A | Removal of npm `_cacache` and `_npx` (not worktrees) | CLOSED GREEN | Separate Human GO required to repeat or extend |

Provenance for the table: Phase 0 DEVOPS existing-capability mapping (Human CLOSED GREEN, **2026-11-27** Mac storage mapping report). **Evidence level:** L1 narrative reuse—Phase 0 session outcome—not L2 artifact replay. This workspace has **no** confirmable on-disk artifact path or SHA for the original mapping report at connector authorship time. Do not invent paths, counts beyond the closed wave record above, or deletion command transcripts.

### Evidence / handoff

| Durability | Meaning |
|---|---|
| Local uncommitted | Working tree only |
| Local committed | Git object on clone; not cross-device until push |
| Remote durable | On remote branch after push |

Reuse:

- `npm run m55:context`
- `npm run m55:handoff`
- `python3 scripts/ops/hash_evidence.py` on sanitized bundles
- `python3 scripts/ops/secret_scan.py`

Credential recovery confirmation is Phase 2 and requires a separate Human GO. Checksums do not replace commit or push.

#### Cross-lane coordination reference

- Shared observation and handoff index: [GitHub Issue #263](https://github.com/lexsia228/m55-web/issues/263).
- Evidence transport: [HANDOFF TRANSPORT V1](https://github.com/lexsia228/m55-web/issues/263#issuecomment-7271066355).
- Material delta sharing and artifact-sprawl prevention: [BIDIRECTIONAL DELTA HANDOFF](https://github.com/lexsia228/m55-web/issues/263#issuecomment-7282848515).

Reuse these references for relevant cross-lane coordination and continuation recovery. Retrieve current issue comments and exact remote evidence directly; dated observations must not override fresh Git facts or repository authority.

Issue #263 is an observation index, not executable authority, Human GO, or a replacement for required CONTINUATION_HANDOFF fields. Preserve exact local/private evidence requirements. Publication remains limited to explicitly authorized, public-safe lane deltas.

Do not create duplicate reports, registries, SSOTs, or commits solely for evidence transport.

### Cross-lane isolation

- Stay inside Human-authorized allowlist
- No pricing, checkout, entitlements, provider, or DB mutation
- No Clerk binding re-investigation
- Do not edit GLOBAL execution state or foreign lanes

### Human authorization boundaries

Blocked without explicit Human GO:

- Stage, commit, push, PR create/merge, deploy
- Credential value access, Apple Passwords / Keychain inspection
- Cache or worktree deletion
- Phase 2 recovery and verification promotion
- Worktree Registry or SSOT hard-trigger edits

### DEVOPS phase roadmap and completion criteria

| Phase | Intent | Close condition |
|---|---|---|
| 0 | Existing capability mapping | CLOSED GREEN — no redo without invalidator |
| 1 | Registry integration | Registries, checklists, connector connected on main or approved branch |
| 2 | Credential storage / recovery | Not substitutable; separate Human GO |
| 3 | Evidence / handoff coordination | Reuse `m55:handoff`; reduce manual TXT/ZIP |
| 4 | Skills / hooks / isolation | Reuse Cursor + Git-first |
| 5 | Integrated operational verification | Human closes DEVOPS lane |

No dedicated DB, dashboard, or SaaS is required.

### Checklist pointers

`ops/checklists/PREFLIGHT.md` and `ops/checklists/POSTFLIGHT.md` add DEVOPS registry boxes only. Git-first identity and `m55:handoff` remain the primary procedures.

### Registry root declaration compatibility (durable reference)

Phase 1 added root objects `credential_storage_declaration` and `price_config_storage_declaration`. Compatibility evidence is maintained in **Historical observations → Phase 1D compatibility evidence**. JSON parse success does not imply schema validation. No formal JSON Schema file governs these registries in-repo.

---

## Historical observations

Records below are **time-stamped**. They are not current state.

### 2026-11-29 — Phase 1C registry integration (local)

| Field | Observed value |
|---|---|
| Workspace | `/Users/lexsia/Documents/M55_WORKTREE-devops-side-lane-v1` |
| Branch | `docs/m55-devops-side-lane-v1` |
| HEAD | `b71577dd3401539177c7d451e949d23205a44179` |
| `origin/main` | Same SHA (0/0 divergence) |
| Mutation owner | Only worktree on `docs/m55-devops-side-lane-v1` |
| Allowlist (5 paths) | `secret_registry.json`, `config_id_registry.json`, `PREFLIGHT.md`, `POSTFLIGHT.md`, this connector |
| `git worktree list` line count | 66 (includes main, detached, prunable, nested artifact; **not** ACTIVE count) |
| Open PR allowlist overlap | None on checked open PRs; PR #257 touches execution state only |
| Draft PR #260 | OPEN draft; no allowlist overlap; not edited |
| GLOBAL gate / NEXT observed | `PAYOUT_AND_SETTLEMENT` |
| `M55_EXECUTION_STATE.json` SHA256 | `16d0680c352de90266a56a2ed224c1baabea16741cd31ce0b174a4918aa5a01e` (unchanged) |
| Implementation durability | Local uncommitted; index empty; no commit/push |
| Phase 1C tracked diff SHA256 | `1b9bd2657b5b6438d29ab72f120fd02564d60f93a735652da2520c6eb5680584` |

### 2026-11-29 — Phase 1D connector correction (local)

| Field | Observed value |
|---|---|
| Editable path this phase | This file only |
| Phase 1C four paths | Frozen; tracked diff SHA256 unchanged |
| Correction applied | Durable vs historical separation; Mac wave history; compatibility evidence block; Clerk main vs PR #260 distinction |
| Durability | Local uncommitted; index empty |

### 2026-11-27 — Mac storage mapping (Phase 0 reuse)

| Record | Value |
|---|---|
| WAVE 1 outcome | 27 generated cache directories removed (not worktrees) — CLOSED GREEN |
| WAVE 2A outcome | npm `_cacache` and `_npx` removed (not worktrees) — CLOSED GREEN |
| Evidence | Phase 0 mapping report (Human session); **not** re-verified by filesystem artifact in repo |
| Direct artifact | NOT_CONFIRMED in workspace |

### Phase 1D compatibility evidence (read-only validation, 2026-11-29)

**A. Formal schema**

| Question | Finding | Source |
|---|---|---|
| JSON Schema for registries? | **None found** | Repo search: only `schema_version` string field in `ops/registries/*.json`; no `*.schema.json` |
| Root additionalProperties constraint? | **Not defined** | No schema file |
| Required root keys? | **Undocumented formally** | Conventional roots: `schema_version`, `public_repo_mode`, `policy`, `items` |

**B. Item field policy (`git_allowed_fields`)**

| Registry | Policy file | Lines | Applies to |
|---|---|---|---|
| Secrets | `docs/ops/control-plane/SECRET_METADATA_POLICY.md` | 7–13 | **Per-item** fields only |
| Config IDs | Same file | 19–25 | **Per-item** fields only |

Root declarations are **outside** `git_allowed_fields` by design. They must not add forbidden fields (`full_value`, `full_price_id`, etc.).

**C. Consumers / CI**

| Consumer | Reads registry? | Evidence |
|---|---|---|
| `scripts/ops/validate_json.py` | Any `ops/**/*.json` if invoked | L1–34: `json.loads` only |
| `scripts/ops/secret_scan.py` | Whole repo walk | No registry-specific loader |
| `.github/workflows/*` | No match | `rg secret_registry\|config_id_registry` → empty |
| Application/runtime code | No import of registry JSON | `rg secret_registry.json` → docs + ops only |

**Conclusion:** No in-repo consumer parses registry JSON with a closed root key set. Adding sibling root objects does not break discovered scripts. **Formal schema compatibility:** NOT_APPLICABLE (no schema). **Practical consumer compatibility:** PASS on static inspection.

**D. Product Authority `secret-scan.mjs`**

| Item | Finding |
|---|---|
| Path | `scripts/product-authority/secret-scan.mjs` |
| npm script | **None** (not in `package.json`) |
| Role | Exported `scanForSecrets` / `scanObjectForSecrets` for Product Authority pack |
| Phase 1D applicability | **NOT_APPLICABLE** to `ops/` markdown/JSON DEVOPS delta (different pipeline; no CLI scan of arbitrary paths) |

**E. FULL_REPO_PREFLIGHT checks executed this phase (incremental only)**

| Check | Result |
|---|---|
| `git fetch origin main` + identity | PASS (HEAD = `origin/main` = `b71577dd3401539177c7d451e949d23205a44179`) |
| `node scripts/verify-m55-git-first-preflight.mjs` | PASS (exit 0) |
| `node scripts/verify-m55-git-first-hardening.mjs` | PASS (exit 0) |
| `npm run m55:context` | PASS (`m55:context:PASS`) |
| `python3 scripts/ops/secret_scan.py` on connector | PASS (exit 0) |
| `scanForSecrets` on connector (`secret-scan.mjs` export) | PASS (`ok: true`) |
| Phase 1C JSON/item preservation | NOT_RERUN (frozen paths; tracked diff SHA256 unchanged) |

---

## Unknown / blocked (durable classification)

- Individual credential and price-config proof: Phase 2
- Apple Passwords / Keychain: not accessed
- Application binding and creation purpose: UNVERIFIED / UNKNOWN
- OUT_OF_REGISTRY services: UNKNOWN
- Worktree Registry live reconciliation: held
- Commit / push / PR: blocked until Human GO
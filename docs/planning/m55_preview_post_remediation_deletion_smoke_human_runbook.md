# M55 Preview Post-Remediation Deletion Smoke — Human Runbook

**Status:** post-P7 correlation remediation runbook (local artifacts only)
**Branch authority:** `feat/m55-paid-lp-canonical-wave1`
**Base HEAD:** `c5cae11010c29fe9f8207bc5891338a723a51a3b`
**Existing subject:** `M55_PREVIEW_DELETE_POST_REMEDIATION_01` was already created exactly once and must not be recreated.
**Preview execution authorized now:** false

## Single SSOT

This file is the only live runbook for the Preview deletion smoke. Do not create a parallel runbook. Production is unauthorized.

## Exact 18-Step Sequence

1. Local implementation and review of the seven allowed paths only.
2. One atomic commit with normal hooks.
3. One non-force feature push to `feat/m55-paid-lp-canonical-wave1`.
4. Discover the exact fresh/current Preview deployment for the final pushed HEAD.
5. Human applies the Preview migration in `m55-preview / m55-soul-preview` only.
6. Run post-apply SELECT-only catalog/function verification.
7. Refreeze bindings to final HEAD, deployment, migration, catalog, Clerk Development, and Supabase Preview.
8. Generate the precheck SQL package from one local raw Clerk Development user ID input.
9. Human executes the precheck SELECT exactly once.
10. Validate and canonicalize the precheck result locally; compute `precheck_evidence_sha256`.
11. Generate a non-repository single-use deletion authority bound to `precheck_evidence_sha256`.
12. Present the irreversible summary. No deletion authority exists before this point.
13. Human performs exactly one Clerk Development delete of the existing labeled subject.
14. Observe exactly one natural signed webhook. No Replay and no Send Example.
15. Generate postcheck SQL from the bound precheck evidence artifact.
16. Human executes the postcheck SELECT exactly once.
17. Final classification is computed from bound evidence and postcheck result.
18. Integrated RC remains separate.

## Subject Rules

- Existing subject only: `M55_PREVIEW_DELETE_POST_REMEDIATION_01`.
- No second create. No subject recreation. No real user.
- Evidence may contain only the safe label and `precreated=true`.
- Raw Clerk ID, email, Svix ID, payload, headers, secrets, tokens, and the derived user_ref_hash must never be copied into evidence artifacts or final reports.

## Evidence Chain

The local helper derives `user_ref_hash` from one raw local input with the same algorithm as the route: SHA-256 over UTF-8, lowercase hex, first 16 characters. Humans never author or edit the hash.

The precheck returns one canonical safe JSON object. The local validator rejects missing, extra, reordered, tampered, or mismatched fields; recomputes UUID bundle digests and unrelated-surface digests; then stores only the safe artifact and its SHA-256.

The deletion authority is external to the repository, single-use, expiring, and bound to the final pushed HEAD, exact Preview deployment, applied migration SHA, post-apply catalog identity, binding confirmations, safe subject label, and `precheck_evidence_sha256`.

## Stops

STOP on any HOLD. No Replay, no Send Example, no synthetic POST, no manual RPC, no manual DB repair, no redeploy, no env/runtime/region change, no Production action, no second subject, no force push.

## Commit/Push Boundary

Commit subject: `feat: add deletion smoke correlation evidence chain`.

The commit contains exactly seven paths. After push, fresh deployment discovery, Preview migration apply, post-apply catalog verification, binding refreeze, corrected precheck, and external authority are all separate boundaries. Smoke execution is not authorized by this runbook alone.

## Pair P5 dedicated Preview subject

This scope is separate from the historical smoke. Preserve
`M55_PREVIEW_DELETE_POST_REMEDIATION_01` as `CLOSED_WITH_LIMITATION / NO_REPLAY`.
The new label is `M55_PAIR_P5_PREVIEW_DELETE_01`. The historical CLI remains a
dry run and issues no live evidence. Preserve HQ-01. This section authorizes
neither credentials nor provider or database operations.

1. Pin the freshly reviewed feature HEAD, READY deployment, and current Pair
   branch alias. Confirm `m55-soul-preview` / `sbogwyzldjxxouhqtpnq` and reuse
   the accepted catalog record, including correlation migration
   `20260617000001` and the Pair send-commit cascade. Freeze the catalog record
   SHA-256. Independently verify the approved M55-core Development instance,
   exact endpoint ID, Preview-only signing secret and Supabase bindings, and
   exactly one natural `user.deleted` destination. Endpoint reassignment and
   any changed configuration require separate Human authorization.
2. After separate Human approval, create the dedicated non-production Clerk
   subject once. Compare its ID to the independently observed Development
   subject locally. Issue a separate expiring, single-use **FIXTURE_SEED**
   approval bound to the observed deployment binding digest, verified subject
   SHA-256 and dedicated label. Consume the approval on the Human operations
   record before invocation. Preserve the private one-shot receipt for that
   subject. The independent Human issuer uses the registered Pair P5 Ed25519
   trust anchor. The approval envelope carries the canonical approval SHA-256
   and a signature over canonical JSON with domain
   `m55-pair-p5-preview-deletion:approval:v1` and the exact approval payload.
   A matching digest or a caller-generated key alone grants no authority.
   There is no retry on uncertain or failed execution.
3. With that future approval only, a Human-local caller supplies the validated
   binding, separate observed binding, approval, two privately obtained subject
   identities, and existing secure STDIN connection-config bytes to
   `seedAuthorizedPairP5Fixture`. The helper checks the exact Preview session
   pooler, project-qualified username, pinned TLS, database and database role
   before BEGIN. The parameterized seed creates one synthetic graph across all
   six Pair tables without Stripe IDs, external calls or manual RPC. Exact
   results, ownership and relationship counts, and unchanged unrelated Pair
   fingerprints are required before a definitive COMMIT ACK and a fresh
   read-back over a separate verified connection. An existing graph,
   previous correlated deletion, duplicate receipt, mismatch or uncertain ACK
   is HOLD. Never delete a partial fixture to retry. These synthetic rows prove
   deletion coverage only.
4. Use `generatePairP5DeletionSqlPackage` to prepare the private SELECT-only
   precheck. Bind the case to the canonical legacy precheck digest and the
   Pair observation for the same owner, catalog and deployment. Require one
   row of each type and one exact graph before any deletion authority. Keep
   raw local input, payloads, endpoint secrets and correlation tokens out of
   saved evidence. Use the validated Pair precheck SHA-256 for the separate
   single-use **DELETE** approval.
5. With separate Human GO only, delete the dedicated subject once. Observe one
   natural signed delivery to the verified Preview endpoint. Run the bound
   integrated postcheck once using the precheck evidence. Require the existing
   correlation and unrelated-data predicates plus zero remaining Pair rows and
   identical unrelated Pair fingerprints. Preserve the canonical legacy
   precheck artifact and verify the postcheck's legacy segment registry, scope
   digest, event watermark and exact failed-fulfillment ID counts. Record the
   one-shot DELETE consumption before the Human action. The independent Human
   issuer then signs the consumed receipt over the exact approval digest,
   consumption and observation times, postcheck digest and outcome digest
   under `m55-pair-p5-preview-deletion:consumption:v1`. An unconsumed
   approval cannot attest completion. Accept only
   `PAIR_P5_PREVIEW_DELETION_GREEN` from that evidence. Stop on ambiguous
   acknowledgement, identity mismatch, residual data or unexpected mutation.
   No manual retry, replay, Send Example, synthetic POST or manual repair.

### Pair P5 private runtime binding — separate one-time Human execution gate

After separate execution approval, use the independently verified READY deployment ID,
full commit and immutable hostname for the Pair branch. Confirm the branch alias points
to that deployment. Use a private Mac terminal with recording, tracing, clipboard
history and remote sharing disabled. Use the existing mounted signing vault. In the
reviewed checkout, replace only the three public placeholders below.

```sh
node --import tsx scripts/preview/m55_pair_p5_runtime_binding_proof.ts --human-approved-once DEPLOYMENT_ID COMMIT_SHA IMMUTABLE_HOSTNAME
```

Only at the hidden terminal prompt, enter the existing legacy service_role credential
from the independently verified m55-preview / m55-soul-preview dashboard. Clear the
clipboard immediately if used. Never supply it through arguments, files, environment,
chat or recorded input. Keep request bodies and both signatures out of logs and artifacts.
The client checks the vault key against the registered ACTIVE anchor, signs a
credential-bound message locally, then signs the complete challenge and proof in a
separate domain. Only the challenge and signatures travel over HTTPS. No redirects
or retries. The immutable deployment checks its own Vercel identity before comparing
the effective Supabase URL and service credential. A nonce and 60-second lifetime
limit reuse. There is no durable nonce consumption or database access.

Retain only the returned deployment and commit and three booleans. Require the exact
approved identities and all three true before recording supabase_preview_runtime_exact.
Missing system variables, access protection, mismatches or ambiguous results mean HOLD.
The result proves configuration equality only. Database access, credential validity,
endpoint cutover, delivery, fixture and deletion permissions remain separate gates.

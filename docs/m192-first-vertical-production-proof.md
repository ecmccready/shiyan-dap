# M192 — First-Vertical End-to-End Production Integration Proof & Read-Only Evidence Surface

Contract: `aethel.first-vertical-production-proof/1`

M192 closes the first-vertical (Compute/Silicon) production sequence by running one
real, deterministic `CPU_LIVE` integration cycle across the closed ecosystem and
sealing the result in a SHA-256 evidence bundle, plus a read-only evidence card on
`/workbench/proof` and `/workbench/acceptance`.

## What is integrated

| Milestone | Module | Exercised live in M192 |
| --- | --- | --- |
| M188 | `src/lib/inter-workbench-coordination` | Yes — 4 Workbenches coordinated by Workspace A, 8-stage loop `DISCOVER -> DELEGATE -> EXCHANGE -> EXECUTE -> VERIFY -> MEASURE -> LEARN -> RECURSE`, 5/5 `CPU_LIVE` families over 2 rounds, `wb-silicon-architecture` advisory stays `SIMULATION_ONLY` evidence-only |
| M189 | `src/lib/external-workbench-onboarding` | Yes — signed manifest registration, Agent B isolated `CPU_LIVE` sandbox, admission blocked without human approval, faulty candidates contained, terminal `REVOKED` |
| M190 | `src/lib/acquisition-intelligence` | Yes — Agent A discovery with sealed provenance, Agent B `CPU_LIVE` validation, Workspace A decision, recursive prior reordering, fail-closed outreach gate (`executed: false`) |
| M191 | `src/lib/commercial-progression` | Live M191 service when the module is present on the branch; otherwise contract invariant verification of the 7-stage pipeline (`Commercial Entry -> Workspace A -> Workbench B -> Proof -> Acceptance -> Paid Conversion -> Return to Workspace A`) and human-approval commitment gate. While PR #199 is unmerged, M192 does not add or import M191 files, so there is no merge conflict. |

Core metric: **Verified useful outcomes / Total compute cost** (`outcomes/s`), reconciled
across the M188 and M190 `CPU_LIVE` portfolios (plus M191 when live).

## Files

- `src/lib/first-vertical-production-proof/contract.ts` — schema, typed bundle, honest substrate block, browser-safe SHA-256.
- `src/lib/first-vertical-production-proof/runner.ts` — `runFirstVerticalProductionProof()`; uses private temp stores that are removed afterwards; no network calls.
- `src/lib/first-vertical-production-proof/snapshot.ts` — static read-only snapshot recorded from one controlled integration run.
- `src/lib/first-vertical-production-proof/index.ts` — exports.
- `src/components/FirstVerticalEvidenceCard.tsx` — client card, route-gated with `usePathname()` to `/workbench/proof` and `/workbench/acceptance` only, three `CalmDisclosure` drawers closed by default.
- `src/app/layout.tsx` — one import and one mount line (only existing file touched).
- `scripts/check-m192-first-vertical-production-proof.ts` — `V1`–`V8` verification suite.

## Verification

```bash
npx tsx scripts/check-m192-first-vertical-production-proof.ts
npx tsx scripts/check-m192-first-vertical-production-proof.ts
npx tsc --noEmit
npm run typecheck
npm run lint
npm run build
npx tsx scripts/check-acv-2-7-scp.ts
npx tsx scripts/check-acv-2-8-predictive.ts
```

## Honest scope limits

- CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".
- All evidence comes from controlled internal `CPU_LIVE` integration runs on the local host; it is not customer production telemetry.
- Timing-derived values (CPU ms, outcomes/s) vary by host load; structural results (bit-exact commits, containment, approval gates, tamper rejection) are deterministic and re-verified on every run.
- External Workbench candidates are signed declared sandbox profiles running real `CPU_LIVE` kernels; no arbitrary third-party code and no outbound calls are executed.
- Human approvals are recorded authorizations sealed by the platform; nothing is sent, committed or billed.
- Persistence is local atomic files in temporary directories; multi-instance cloud persistence for this proof is not established.
- No savings or hardware performance claims are made.

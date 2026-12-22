# M196 - Proof/Acceptance Multiscale Virtual Silicon Evidence Surface & Unified M188-M195 Regression Gate

Contract: `aethel.first-vertical-ci-and-ui/1`

## What this adds

- `src/lib/first-vertical-ci-and-ui/contract.ts`, `snapshot.ts`, `index.ts`: browser-safe read-only
  snapshot grounded in controlled M194 (multiscale CELL -> CLUSTER -> GLOBAL differentiation over real
  CPU_LIVE baselines) and M193 (multi-instance cloud persistence handoff for M188-M191) verification
  outputs, sealed with a canonical SHA-256.
- `src/components/MultiscaleVirtualChipEvidenceCard.tsx`: calm, read-only client card, strictly
  route-gated via `usePathname()` to `/workbench/proof` and `/workbench/acceptance`. Three
  `CalmDisclosure` drawers, all closed by default:
  1. Multiscale Differentiation (CELL -> CLUSTER -> GLOBAL, SIMULATION_ONLY)
  2. Cloud Persistence & Hardware Pathway Readiness (M193 + M194)
  3. Honest Substrate & Scope Boundaries
- `src/app/layout.tsx`: one import line and one mount line.
- `scripts/check-m196-first-vertical-ci-and-ui.ts`: unified first-vertical regression suite R1-R8.

## Regression gates

| Gate | Check |
| --- | --- |
| R1 | Live M188 4-Workbench 8-stage CPU_LIVE coordination |
| R2 | Live M189 external candidate CPU_LIVE sandbox, human-approval admission, faulty containment |
| R3 | Live M190 Agent A -> Agent B -> Workspace A recursive priors, fail-closed outreach gate |
| R4 | Live M191 7-stage Compute Optimization pipeline, commitment gate (executed: false), live M194 SIMULATION_ONLY annex attached in PROOF_EVIDENCE |
| R5 | Live M193 Instance A -> Instance B cloud handoff for M188-M191, optimistic epoch fencing, 1-byte tamper rejection |
| R6 | Live M194 CELL -> CLUSTER -> GLOBAL determinism, 1-byte report tamper rejection, snapshot rows match live model |
| R7 | Snapshot seal integrity, card route gating, 3 closed drawers, banned-term scan |
| R8 | Sealed-path (0 edits), banned terms (0), TS any (0), honest-scope self-check |

M195 (`src/lib/commercial-proof-dossier/`, PR #204) was not on `main` when this was built, so the gate
imports only M188-M194 and records M195 as `PENDING_PR_204_MERGE`. R6 reports whether the M195 module is
present so the dossier check can be added after #204 merges.

## Verification commands

```bash
npx tsx scripts/check-m196-first-vertical-ci-and-ui.ts
npx tsc --noEmit
npm run typecheck
npm run lint
npm run build
npx tsx scripts/check-acv-2-7-scp.ts   # expected exit 1, NOT MET
npx tsx scripts/check-acv-2-8-predictive.ts   # expected exit 0, MET
```

## Honest scope limits

- CPU_LIVE is the sole live customer execution substrate. GPU/TPU NOT_AVAILABLE.
- Virtual Silicon SIMULATION_ONLY: all CELL / CLUSTER / GLOBAL modeled scaling factors are
  SIMULATION_ONLY model values (evidenceOnly: true, NOT_A_PHYSICAL_CHIP_BENCHMARK). Topology
  parameters are explicit modeling assumptions, not silicon measurements. At default problem sizes the
  modeled GLOBAL tier sits below CLUSTER for all 5 families because of coordination overhead.
- 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5).
- Physical board remains "needs real board"; RTL synthesis, timing closure and board bring-up are NOT_ESTABLISHED.
- M193 cloud handoff is verified against the deterministic in-memory transactional SQL executor; the
  additive DDL is not auto-applied and live Neon Postgres awaits the founder walkthrough.
- Runs are controlled internal host runs, not customer production telemetry. No savings or hardware
  performance claims are made. Zero external communications or billing writes.

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

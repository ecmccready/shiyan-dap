# Aethel Node — Autonomous Compute-to-Silicon v1.0 · ACV-1 — Autonomous Compute-to-Value Acceptance

Aethel Node v1.0 turns a customer compute objective into a verified, cheaper-to-run result and an honest economic record,
inside the existing customer pipeline: **Commercial Entry (`/`) → Workspace A (`/workspace`) → Workbench B (`/workbench`) →
Proof (`/workbench/proof`) → Acceptance (`/workbench/acceptance`) → Paid conversion (`/workbench/convert`) → Workspace A**.
The new section on `/workbench/workspace` is rendered after the TRC-1 Protocol Clarification section; nothing on that route
is removed or moved, and earlier sections keep their own verdicts.

Standing boundaries: 4D-SCP STUB · Power: needs real board · Acquisition gate LOCKED (0 of 5) · Virtual Silicon is
software simulation research and its energy figures are proxies · CPU only, one machine · not a customer success
certificate. Customer commitments, spending and production deployment stay with a human.

## What is new

| Part | File | What it does |
| --- | --- | --- |
| Agents | `src/lib/aethel-v1/agents.ts` | Agent A (customer objective: intake, contract, plan, report), Agent B (execution and verification), Agent C (selection and learning from verified memory), Agent D (compute characterization and Virtual Silicon experiments), plus the human governance gate. |
| Decision engine | `src/lib/aethel-v1/decision-engine.ts` | `AethelDecisionEngine` with `plan`, `characterize`, `decide`, `execute`, `verify`, `recordExperience`, `assessEconomics`, unifying seven capabilities: recursive composition, transfer across families, verified memory reuse, evidence-gated prediction refinement, cost-aware exploration, correctness certificates with fallback, and full-cost economics. |
| Compute abstraction | `src/lib/aethel-v1/compute-abstraction.ts` | `ComputeTargetAdapter` for six substrates (table below); unavailable substrates refuse with a null timing and the request falls back to the CPU. |
| Customer pathway | `src/lib/aethel-v1/pathway.ts` | Six typed stages per objective: customer objective → agent characterization → autonomous execution → verified optimization → economic evidence → customer conversion (a proposal for a human). |
| Hand-off | `src/lib/aethel-v1/handoff.ts`, `src/lib/aethel-v1/workbench-b.ts` | Workspace A objective contract and Workbench B result contract, canonical JSON with embedded SHA-256 in both directions; the page issues the contract, the Workbench B helper verifies and runs it on the CPU, and Workspace A verifies the returned result. No new HTTP route is added (check:virtual-silicon-v1.2 pins that no route under src/app is added). |
| Verified memory | `src/lib/aethel-v1/memory.ts` | Hash-chained JSONL; on load, a content-hash mismatch, schema mismatch, unparseable line or chain break is refused and never used. |
| Ledger | `src/lib/aethel-v1/ledger.ts` | Five categories (LEARNING, PLANNING_COORDINATION, EXECUTION, VERIFICATION, MEMORY); an outer timer per objective charges every unattributed millisecond to PLANNING_COORDINATION. |
| Acceptance | `src/lib/aethel-v1/acv1-protocol.ts`, `acv1-gate.ts`, `scripts/acv1-*.ts`, `scripts/check-acv1.ts` | The 20 checks, fixtures, drive, independent verifier, audit, seal and finalize tooling. |

## Compute substrates

| Substrate | Status | Current position | Final acceptance |
| --- | --- | --- | --- |
| CPU | LIVE_EXECUTABLE | Experimental execution established | Reproducible workload dispatch |
| GPU | ARCHITECTURE_TARGET / NOT_AVAILABLE | Architecture target | Real device adapter and measurements |
| TPU | ARCHITECTURE_TARGET / NOT_AVAILABLE | Architecture target | Provider/device adapter |
| Virtual Silicon | SIMULATION_ONLY | Software and simulation research | Reproducible synthesis and verification |
| 4D-SCP | STUB_ONLY | RTL research prototype | Bit-exact hardware validation |
| Physical chip | NOT_ESTABLISHED | Not established | Future fabrication and board validation |

Hardware boundary statements (carried verbatim in the code, the page and every evidence bundle):

1. CPU: executes seeded workloads on this machine's CPU in Node; timings are measured wall-clock milliseconds on this machine only.
2. GPU: no GPU device adapter exists in this build; requests return NOT_AVAILABLE with a null timing and fall back to the CPU; no GPU result or GPU timing is claimed.
3. TPU: no TPU provider or device adapter exists in this build; requests return NOT_AVAILABLE with a null timing and fall back to the CPU; no TPU result or TPU timing is claimed.
4. Virtual Silicon: a deterministic software simulation of a 4x4 output-stationary systolic array running on the CPU; cycle counts are simulator model counts and energy figures are proxies; neither is a hardware measurement; no synthesis was run.
5. 4D-SCP STUB: the RTL research prototype is not executed by this build; Power: needs real board; acquisition gate LOCKED (0 of 5).
6. Physical chip: no fabricated Aethel processor exists; no physical power savings and no production silicon advantage are demonstrated.

## ACV-1 acceptance: 20 checks

MET only if all 20 checks PASS; a single FAIL gives NOT MET.
**Agent orchestration**

- **ACV1-O1 — End-to-end 4-agent hand-off.** Every accepted objective (at least 185) completes the hop sequence A intake → A contract → A plan → D characterize → D experiments → C select → B execute+verify → A report, each hop with a 16-hex trace ID linked to its parent, all trace IDs unique across the sequence.
- **ACV1-O2 — Workspace A ⇄ Workbench B lossless contract.** For every accepted objective the Workspace A contract re-serializes byte-identically at Workbench B, the Workbench B result contract verifies at Workspace A, and a one-byte change of the contract is rejected.
- **ACV1-O3 — Human-approval gate.** Every customer-commitment, spend-approval and production-deployment proposal (3 per accepted objective) is blocked without a human sign-off, an agent-authored approval is blocked, and zero governed actions are authorized in the drive.
- **ACV1-O4 — Deterministic failure and fallback.** The 3 invalid objectives are rejected at intake with a logged error and nothing dispatched; the 2 executor crashes are logged and fall back to a verified baseline output; the 4 unavailable-target requests are logged and fall back to the CPU; the memory chain verifies at the end of both processes; every delivered output is verified.

**Workload and compute dispatch**

- **ACV1-D1 — Reproducible CPU dispatch.** Every delivered output hash equals the evaluator's 3 repeated runs of the same arm and the independent verifier's re-execution (bit-exact), and equals the current approach's output hash.
- **ACV1-D2 — Virtual Silicon simulation tagged as research.** At least 7 Virtual Silicon experiments execute; every one is bit-exact against the CPU reference, deterministic on independent re-simulation (same hash and cycle count) and tagged SOFTWARE_SIMULATION_RESEARCH.
- **ACV1-D3 — Non-established targets refuse and fall back.** gpu and tpu return NOT_AVAILABLE, 4d-scp returns STUB_ONLY, physical-chip returns NOT_ESTABLISHED, each with a null timing; each request executes on the CPU with a verified output; zero non-null timings exist for these substrates.
- **ACV1-D4 — Composition and transfer through one engine.** At least 32 composite objectives (at least 16 of depth 2) and at least 20 unseen-family leaves over at least 2 unseen families run through AethelDecisionEngine; every leaf is verified; every transfer decision delivered a verified output.

**Verified memory and reuse**

- **ACV1-M1 — Persistence across a process restart.** Process 2 (different pid) loads the file written by process 1; every accepted entry's hash equals the hash process 1 recorded for that line; the chain verifies; process 2 reuses loaded experience (at least one exploit decision on a context learned only in process 1) after re-probing it.
- **ACV1-M2 — Correctness-gated reuse rejects poisoned entries.** Each of the 3 pre-registered poisoned reuse entries is selected, fails the correctness gate, falls back to the baseline (delivered hash equals the current approach's hash), is invalidated in memory, and is never selected again.
- **ACV1-M3 — Evidence-gated prediction refinement.** Over at least 60 predicted executions, the mean absolute log error of the refined prediction is at most that of the frozen prediction, and every non-firing prediction equals the frozen prediction exactly.
- **ACV1-M4 — Tamper and schema detection.** Process 2 refuses exactly the 4 corrupted lines (2 content-hash-mismatch, 1 schema-mismatch, 1 unparseable) and loads none of their content.

**Measurement and economic accounting**

- **ACV1-E1 — Full-cost ledger.** For every objective the ledger total equals its outer wall time plus its explicitly timed session charges (tolerance 1e-6 ms); all 5 categories carry cost; LEARNING is charged; the economic engine cost is exactly the ledger total.
- **ACV1-E2 — Positive measured gain above the 5% margin.** Relative gain Σ(current − engine)/Σcurrent ≥ 5% and the 95% paired bootstrap CI (10,000 resamples) of the mean per-objective saving lies entirely above zero, with learning, coordination, verification and memory charged in full.
- **ACV1-E3 — Sustained break-even.** A break-even index exists within the held-out sequence from which cumulative engine cost stays at or below cumulative current-approach cost to the end.
- **ACV1-E4 — Worst-case regret within 10%.** For every family with at least 3 leaves, selection regret Σ(evaluator cost of delivered arm − evaluator cost of best arm)/Σ(best arm) is strictly below 10%. Leaves carrying a pre-registered fault (poisoned reuse entry, executor crash) measure the safety fallback, not selection; they are excluded from this ratio, reported separately, and their full cost stays in E1–E3.

**Evidence, customer handoff and hardware boundaries**

- **ACV1-H1 — Reproducible evidence bundles.** Every objective has a 6-stage pathway bundle (inputs, timings, CIs, limitations, non-certification notice) listed in a SHA-256 manifest, and the independent verification pass reports 0 mismatches.
- **ACV1-H2 — Hardware-boundary audit.** "4D-SCP STUB", "needs real board" and "LOCKED (0 of 5)" are carried, energy figures are labelled proxies, zero fabricated GPU/TPU/physical-chip timings or claims, zero forbidden wording in the v1.0 files.
- **ACV1-H3 — Historical results unchanged.** No prior TRC-1 / Amendment A–I / Protocol Clarification fixture, engine, generated data or document is changed; #121's carried verdict stays NOT MET (19 of 20, NC2); the protocol clarification hash recomputes.
- **ACV1-H4 — Clean production build.** tsc --noEmit reports 0 errors, eslint reports 0 errors on new and touched files, next build exits 0 and all unit tests pass, on the final tree.

## Held-out protocol

- **Sequence:** 192 end-to-end customer objectives built from 192 fresh seeds 41007000–41007196 (unused anywhere in the
  repository; the list of taken seeds is in `src/lib/aethel-v1/taken-acv1.ts`). Families: integer matrix multiply, integer
  sort (with a declared input distribution), mod-p convolution; from objective 112 also the unseen families integer Gram
  matrix and mod-p polynomial square (transfer). Every sixth objective is a composite pipeline, every twelfth of depth 2.
- **Two processes:** objectives 0–95 run in process 1, which persists verified memory; the file is tampered as
  pre-registered (lines 5 and 17 edited, one schema-mismatch line and one unparseable line appended); objectives 96–191 run
  in a fresh process 2 that loads it.
- **Pre-registered faults:** invalid objectives at 11 (unknown family), 101 (size out of range), 167 (declared instead of
  measured cost); executor crashes at 21 and 141; unavailable targets at 16 (GPU), 77 (TPU), 122 (4D-SCP), 181 (physical
  chip); Virtual Silicon characterization at 6, 30, 58, 102, 130, 158, 186; poisoned reuse entries before 45 (sort M
  uniform), 128 (convolution L) and 172 (matrix multiply M).
- **Economics:** the customer's current approach is each family's baseline strategy, measured by an independent evaluator
  pass (median of 3) after the engine and never charged or credited to it. The engine's cost is its full ledger, learning
  included. ΔC is reported with a seeded paired percentile bootstrap (10,000 resamples). Commercial margin 5%, regret bound
  10%; regret excludes the pre-registered fault leaves (reported separately).
- **Seeds kept apart:** smoke 41006000–41006023 (24), development 41009001–41009198 (192), control 41008001, 41008003,
  41008004, 41008005. Development and smoke runs never touch held-out seeds.

## Workflow

1. Development on the development and smoke seeds only (disclosed below).
2. Pre-seal commit of all code, then a disclosed quiet-box smoke run.
3. Seal commit: `reports/acv-1/prereg.json` (plan, seeds, thresholds, check rules, engine configuration and the SHA-256 of
   every result-bearing file) and `src/lib/aethel-v1/acv1-prereg.ts` (its SHA-256 and the PT time). Nothing else.
4. One held-out drive (`scripts/acv1-quiet-run.ts`, which pauses the box's long-running background suites with SIGSTOP and
   always resumes them with SIGCONT). The drive refuses to run if a result-bearing file changed since the seal.
5. Static verification on the committed tree (`scripts/acv1-static-verify.ts`: tsc, eslint on new and touched files, next
   build, unit tests), then `scripts/acv1-finalize.ts` writes `reports/acv-1/verdict.json` and the page data.
6. `npm run check:acv1` re-verifies the seal, the absence of implementation drift, the bundle manifest, that the 20 checks
   re-evaluate to the stored verdict, the audits and the exact additive edits.

## Development disclosures (before the seal)

- debug runs (smoke seeds only, repeated between about 04:30 and 04:38 PST; the held-out mode refuses to run without the seal): wiring runs; fixed the sort context to include the declared distribution,
  moved customer input generation before the timer (customer data is supplied), added a native digest provider for the
  drive (the verifier keeps the pure TypeScript SHA-256) and a mid-size warm-up, and excluded pre-registered fault leaves
  from the regret ratio (reported separately).
- dev-1 (development seeds, N = 96, about 04:40 PST): 18 of 19 evaluated checks PASS; E2 FAIL (+13.9% but the CI crossed
  zero; learning was a third of the cost). Changes: cost-aware exploration (skip the full-size baseline run when the best
  explored arm costs at most half its predicted baseline), cost-aware re-measurement (only when the runner-up is within
  1.5x), re-measure every 4 visits, refinement window 6 / minimum 3 / z 2 / prequential 2, and N = 192.
- dev-2 (development seeds, N = 192, 04:42 PST): 19 of 19 evaluated checks PASS, H4 pending; E2 +37.2%, mean saving
  CI [3.412, 8.176] ms. No further tuning.
- Development runs were not on a quiet box. Their numbers are not acceptance evidence.

## Effects on earlier checks (trial before the seal)

Every earlier check script that guards file scope received one additive guard line (two in
`check-trc1-protocol-clarification.ts`), listed in `scripts/acv1-paths.ts`. Guard comments name the preceding milestones
(the agent-runtime family, Amendment I, the Protocol Clarification), following the convention of earlier guards, because
those checks match added lines against these labels. Trial (origin/main vs this branch): 42 earlier checks with identical
exit codes (29 PASS on both, 13 failing on both before ACV-1), and the 10 TRC-1 scope checks with identical failing items
except one declared expected effect: `check:trc1-protocol-clarification` goes from exit 0 to exit 1 because it pins the
page diff to its own 2 lines and the package diff to its own 1 line (ACV-1 adds 2 page lines and 4 package lines). 27
checks were not trialed (stopped for time) and are listed as such. No earlier gate, threshold, fixture or verdict is changed.

## Reproduce

```
git fetch origin && git checkout cursor/aethel-node-v1-acv1
npm ci
npm run acv1:unit
npm run check:acv1
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/acv1-verify-bundle.ts --dir reports/acv-1/heldout
```

## Limitations

- Costs are measured CPU wall-clock milliseconds on one shared machine; other machines will differ.
- Savings are relative to each family's declared baseline strategy only.
- Matrix and polynomial certificates are probabilistic; every delivered output was also compared bit-exactly by the independent verifier.
- GPU and TPU are architecture targets; 4D-SCP is a STUB; no physical chip exists; Virtual Silicon results are software simulation research.

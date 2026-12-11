# ACV-2 — Autonomous Computational Advantage

**Governing scope (frozen).** Aethel Node is an autonomous computational advantage engine, with Shiyan DAP as its operating environment and proof interface. Value creation is the first objective; customer acquisition is a subsequent consequence. The physical silicon ambition remains on the roadmap but must be earned through hardware evidence.

| Part | Role | Status |
| --- | --- | --- |
| A — Workspace | Intelligence, orchestration, objectives, oversight | Core |
| B — Workbench | Execution, experiments, verification | Core |
| C — Learning | Reusable verified strategy memory | Core |
| D — Characterization | Workload, substrate and cost understanding | Core |
| Economic engine | Measurable compute advantage | Core |
| Shiyan DAP | Operating environment, proof interface | Core |

Workspace governs; Workbench executes. Neither requires an external customer to operate. A human remains responsible for every commitment, spend and production deployment (the engine raises governed proposals and cannot approve them itself).

## What ACV-2 tests

ACV-1 (PR #124, 20 of 20 MET) showed the engine on five integer kernels. ACV-2 asks whether the advantage generalizes, without manual tuning, across ten independent workload families in six domains:

| Family | Domain | Frozen reference strategy | Alternatives | Seen before the held-out drive |
| --- | --- | --- | --- | --- |
| matmul, gram, conv, poly-sq | numerical | ACV-1 baselines | ACV-1 strategies | yes |
| sort | ordering | ACV-1 baseline | ACV-1 strategies | yes |
| linear-solve | numerical | dense LU | Jacobi, Gauss-Seidel, conjugate gradient (iterative, verified residual) | yes |
| spmv (y = A³x) | sparse | dense product | CSR, COO | **no (unseen)** |
| fft (number-theoretic transform mod 7340033) | spectral | direct O(n²) transform | iterative and recursive radix-2 NTT | **no (unseen)** |
| graph-sp (single-source shortest paths) | graph | Bellman-Ford | Dijkstra with binary heap, Dijkstra with array scan | **no (unseen)** |
| pattern-match | string | naive scan | KMP, Boyer-Moore-Horspool | **no (unseen)** |

The engine (`src/lib/acv2/engine.ts`) contains no family name and no per-family constant (audited). It decides from declared asymptotic work models, measured cost per unit of work and verified memory: cache reuse (re-certified), exploit (with periodic runner-up re-measurement until a context converges), family size transfer, a cross-family strategy-trait prior, and cold probes on a small instance checked against the reference. Every delivered output carries a certificate; a strategy not yet verified in the process must reproduce the reference on a minimal instance first (correctness-gated reuse); failures fall back to the reference and invalidate the strategy family-wide.

Iterative solvers stop on a verified relative residual ≤ 1e-10 (checked every 4 iterations, budget 400), detect divergence and stagnation, never report a non-converged result, and a non-converged full run continues with the direct solver with its wasted cost recorded.

## Full-cost accounting

Every millisecond inside an objective is charged to one of six ledger categories — EXECUTION, LEARNING, PLANNING_COORDINATION, VERIFICATION, CONVERGENCE_CHECK, MEMORY — and the ledger total equals the outer timer (unattributed time is charged to coordination; memory load and persist are charged to the first and last objective of a process). The baseline is the evaluator's median of three runs of the frozen reference strategy on the same input. The evaluator itself is harness cost, reported separately and never counted as engine savings. Savings are CPU milliseconds on one machine, not dollars and not customer results.

## Protocol

1. Build, unit tests (`npm run acv2:unit`) and validation on disjoint smoke/development seeds (51009xxx), seen families only.
2. Seal (`scripts/acv2-seal.ts`): `reports/acv-2/prereg.json` with scope, plan, seeds, thresholds, engine configuration, the 24 check rules and the SHA-256 of every result-bearing file; committed alone as the seal commit.
3. Held-out drive once on fresh seeds 51007xxx (`scripts/acv2-quiet-run.ts --mode heldout`), in separate processes: phase 1 (objectives 0–119), phase 2 (120–239, reloading tampered memory), an independent rerun, a pure-TypeScript bundle verifier, and the wording/history audit. No tuning after the drive.
4. Finalize, static verification (tsc, eslint, next build, unit tests) and `npm run check:acv2`.

The 24 checks (G1–G4 generalization, O1–O4 autonomous optimization, C1–C4 convergence, E1–E4 economics, R1–R4 reproducibility, P1–P4 compute portability) are listed with their exact rules in `src/lib/acv2/protocol.ts` and on the Workspace page. MET requires all 24.

## Hardware boundary

| Substrate | Status |
| --- | --- |
| CPU | live; every timing in ACV-2 is CPU |
| GPU | NOT_AVAILABLE architecture target; requests refuse with no timing and fall back to certified CPU |
| TPU | NOT_AVAILABLE architecture target; same |
| Virtual Silicon | SOFTWARE_SIMULATION_RESEARCH (systolic simulation, n ≤ 32), bit-exact against CPU; energy figures are proxies |
| 4D-SCP | 4D-SCP STUB; Power: needs real board |
| Physical chip | NOT_ESTABLISHED; acquisition gate LOCKED (0 of 5) |

## Preserved history

ACV-1 (#124, MET 20 of 20) and every TRC-1 milestone (#112–#123) are unchanged: their files, fixtures, data, scripts and verdicts are audited by `check:acv2`. ACV-2 edits existing files only additively: two lines in the Workspace page (import and render of the ACV-2 section after ACV-1's), four package scripts, one guard line in each of 24 earlier check scripts and five guard lines in `check-acv1.ts`.

## Results (sealed held-out drive, run once)

Seal `bfdc28cfa050954e7df3e4aa4a68d7975947f61f0e4b736a3abf492cefa38802` (2026-12-11 11:15:19 PST, seal commit c7ec4a01). Drive 11:15:32–11:16:07 PST on 240 fresh seeds (51007xxx). Verdict and the per-check metrics are in `reports/acv-2/verdict.json` and on `/workbench/workspace`.

**Verdict: NOT MET** — every check passes except **E3 (breadth across families)**.

| | Frozen reference | Engine (full cost) | Net saving | 95% CI of mean saving per objective |
| --- | --- | --- | --- | --- |
| All 237 accepted objectives | 4845.7 ms | 1729.9 ms | 3115.9 ms (64.3%) | [10.10, 16.42] ms; relative [56.7%, 70.9%] |
| 80 unseen-family objectives | 1738.9 ms | 148.3 ms | 1590.6 ms (91.5%) | [13.74, 26.51] ms |

Per family (single-family objectives): sort 85.2%, conv 40.8%, poly-sq 26.5%, linear-solve 35.5%, spmv 91.0%, fft 96.3%, pattern-match 75.7%; negative: matmul −41.8%, gram −46.5%, graph-sp −15.7%. Break-even at objective 1. Worst-family selection regret: fft 262% (the engine kept the recursive radix-2 transform after a noisy 512-point probe and never re-measured the faster iterative one; see the disclosures in `reports/acv-2/disclosures.json`).

E3 fails on both of its conditions (7 of 10 families positive where 8 are required; worst regret above 10%). Nothing was tuned after the drive.

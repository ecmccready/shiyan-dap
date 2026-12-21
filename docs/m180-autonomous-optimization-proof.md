# M180 - Autonomous Optimization Proof (`aethel.autonomous-optimization-proof/1`)

> CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

## Source-level audit of M172-M179 (on main `f413c115`)

| Milestone | Genuinely implemented | Substrate | Gap on the commercial proof path |
| --- | --- | --- | --- |
| M172 `aethel.execution/1` | Nine-stage protocol, Workspace A policy learned from verified receipts, Round 1 cold vs Round 2 recursed selection, independent CPU oracles | CPU_LIVE kernels for 5 families; virtual research providers SIMULATION_ONLY | CPU "total compute cost" is a declared operation-count model, not measured CPU time; Round 1 exploration cost is not charged to Round 1; no customer-readable artifact |
| M173 persistence / operator bridge | Atomic receipt + policy persistence, separated ledgers, resource budgets, operator bridge | CPU_LIVE + SIMULATION_ONLY partitions | Persistence of protocol state, not a measured Run 1 -> Run 2 economic comparison |
| M174 unified evidence | Read-only Proof & Acceptance evidence card | Displays CPU_LIVE and simulation separately | Presentation of sealed snapshots; no new measured optimization proof |
| M175 generalization v2 | Frozen zero-shot transfer model, independent oracles, real host CPU calibration telemetry | CPU_LIVE measurement (telemetry, outside certification hash) | Measures transfer vs baseline; does not show persisted per-signature experience making Run 2 cheaper, and no ablation |
| M176 foundry network | Workload-defined virtual chip synthesis, arena, design registry | SIMULATION_ONLY | Recursive improvement is in modeled cycles, not live CPU |
| M177 unified evidence v2 | Adds M175/M176 evidence to Proof & Acceptance | Mixed display, separated labels | Presentation only |
| M178 warp geometry + Postgres adapters | Dynamic metric engine; injectable Postgres adapters | SIMULATION_ONLY geometry; adapters are persistence | Not on the CPU_LIVE customer economics path |
| M179 multiscale geometry | Five-scale geometry, learned metric controller, physical-board guard | SIMULATION_ONLY; Scale 5 NEEDS_REAL_BOARD | Not on the CPU_LIVE customer economics path |

Customer Execution v1 (sealed) separately does measured CPU arm selection (`aethel.arm-select/2`) from stored tenant events, but no single artifact tied Workspace A experience reuse to measured CPU_LIVE Run 1 vs Run 2 economics with an ablation and a customer-readable report.

## What M180 adds

Additive library `src/lib/autonomous-optimization-proof/` and check `scripts/check-m180-autonomous-optimization-proof.ts`. No UI, API, migration, or sealed-path change.

- **Run 1 (cold):** Workspace A has no experience for the signature (family x size). It executes the baseline and every candidate strategy on the real host CPU, verifies each against the independent M172 reference oracle, delivers the verified best (lowest median CPU time), and commits that verified knowledge to a bounded, hash-chained experience ledger.
- **Run 2 (warm):** a new input (different seed) in the same family and size. The ledger is serialized and cold-restarted; Workspace A selects the verified strategy from persisted experience and Workbench B executes only that strategy.
- **Cost:** total compute cost = measured host CPU time of all strategy executions in the run (characterization included) plus all independent verifications.
- **Economics:** Verified useful outcomes / Total compute cost, measured, at the configured rate, CPU_LIVE.
- **Ablation:** clearing the ledger, or disabling experience lookup, returns Run 2 to cold characterization cost.
- **Evidence:** sealed JSON bundle plus an executive Markdown report with the verbatim boundary strip.

## Honest scope

The Run 1 vs Run 2 improvement measures the cost of autonomous strategy selection with and without persisted verified experience. It is not a claim that the chosen kernel is faster than a customer baseline on any specific customer workload, and it is a measurement on generated inputs on one host.

## Run

```bash
npx tsx scripts/check-m180-autonomous-optimization-proof.ts
```

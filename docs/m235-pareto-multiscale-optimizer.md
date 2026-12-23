# M235 — Constrained Multi-Objective Pareto Optimizer (Latency / Energy Proxy / Cost / Throughput / Verification)

Pass 1, PR 3 of the Recursive Residual Virtual Chip sequence (M233–M237).
Contract: `aethel.pareto-multiscale-optimizer/1`.

The multiscale virtual chip is treated strictly as a recursively optimized compute
architecture with a tetrahedron-warped **geometric** reference. Every quantity in this
milestone is a deterministic **SIMULATION_ONLY** modeled value. It makes **no** measured
GPU, TPU, FPGA, ASIC, Blackwell or physical-silicon advantage claim.

## Files (strictly additive, zero edits to existing files)

- `src/lib/multiscale-virtual-chip/pareto-multiscale-optimizer.ts` — optimizer engine
- `scripts/check-m235-pareto-multiscale-optimizer.ts` — Q1–Q10 verification suite
- `docs/m235-pareto-multiscale-optimizer.md` — this specification

M235 is built directly off `origin/main` and imports only modules already present there,
so it has zero file overlap with the open M233 (PR #251) and M234 (PR #252) branches.

## Composition (read-only imports)

- **M232** `recursive-self-optimizer.ts`: `STATE_AXES` (11 axes), `WorkloadState`,
  `ChipScale`, `TetrahedralTopology`, `selfOptimizeVirtualChip`. M232 keeps its
  per-candidate cost model module-private, so M235 mirrors it exactly
  (`m232MirrorComponents`) and the checker proves parity against M232's exported
  `self()` selection (0 mismatches over 37 states).
- **M194** `contract.ts` / `evaluator.ts`: `evaluateScaleModel`, `workloadStructure`,
  `defaultSizeFor`, `SCALE_TIERS`, `VALID_CPU_FAMILIES`, `CORE_VALUE_METRIC`,
  `HONEST_BOUNDARIES`, `hashOf`. The M194 modeled parallel efficiency for the scale
  tier feeds the throughput objective.
- **Tetrahedral fabric** `tetrahedral-fabric/topology.ts`: `getTetrahedralTopology`
  supplies link count, hop diameter and the fabric topology digest for K1/K2/K4/K8;
  `TETRA_FABRIC_PHYSICAL_BOARD_NOTE` supplies the board note.

## 1. Candidate space

`z = (scale, topology)` with `scale ∈ {CELL, CLUSTER, GLOBAL}` and
`topology ∈ {K1, K2, K4, K8}` — 12 candidates — evaluated at an 11-dimensional
workload state `x ∈ [0,1]^11`.

## 2. Five-objective evaluation vector F(z, x)

| # | Objective | Direction | Modeled definition (SIMULATION_ONLY) |
|---|-----------|-----------|--------------------------------------|
| 1 | `latency` | minimize | M232 critical-path latency + tetrahedral hop latency `diameter · 0.02 · (0.5 + communicationIntensity)` + `0.25 · synchronization` |
| 2 | `energyProxy` | minimize | compute · (1 + 0.15·log2 scaleFactor) + 1.1·memory movement + 1.2·interconnect·(1 + 0.05·links/nodes) + 0.6·synchronization |
| 3 | `computeCost` | minimize | exactly M232's unified modeled cost `J = modeledTotalCost + 0.25·modeledLatency` |
| 4 | `throughput` | maximize | modeled useful work / latency; useful work = parallelism gain (scale, topology, M194 parallel efficiency) · arithmetic intensity · batching · dependency · sparsity factors |
| 5 | `verificationOverhead` | minimize | `0.05 + 0.8·M232 verification + 0.01·log2(nodes) + 0.015·faultTolerance` |

Throughput is stored raw (maximize) and as the minimization coordinate
`inverseThroughput = 1 / throughput`, so all five dominance coordinates are minimized.
The commercial proxy `usefulOutcomePerCost = throughput / computeCost` is also recorded.

**Non-bypassable verification floor.** The constant `VERIFICATION_OVERHEAD_FLOOR = 0.05`
guarantees modeled verification overhead is never traded down to zero, even when the
workload's verification state is zero. Modeled verification coverage is
`min(1, verificationOverhead / 0.5)`, so coverage is always at least the hard floor
`VERIFICATION_COVERAGE_HARD_FLOOR = 0.1`.

## 3. Fail-closed feasibility constraints

Constraint profile: `maxLatency`, `maxEnergyProxy`, `maxComputeCost`,
`minThroughput`, `minVerificationCoverage`.

Violation codes: `LATENCY_BOUND_EXCEEDED`, `ENERGY_PROXY_BOUND_EXCEEDED`,
`COMPUTE_COST_BOUND_EXCEEDED`, `THROUGHPUT_FLOOR_NOT_MET`,
`VERIFICATION_COVERAGE_FLOOR_NOT_MET`.

- Infeasible candidates are tagged with their violation codes and excluded **before**
  dominance sorting.
- If no candidate is feasible, the report status is `FEASIBLE_FRONT_EMPTY`, the front
  is empty, knee and commercial selections are `null`, and the union of violation
  codes is reported in `failClosedReasons`.
- A caller-supplied `minVerificationCoverage` below the hard floor is raised to the
  hard floor and recorded as `VERIFICATION_COVERAGE_REQUIREMENT_RAISED_TO_HARD_FLOOR`.
- Invalid constraint numbers (negative, zero bounds, non-finite) and out-of-domain
  workload states throw.

Default profile: maxLatency 2.6, maxEnergyProxy 2.6, maxComputeCost 2.8,
minThroughput 0.4, minVerificationCoverage 0.1.

## 4. Exact non-dominated sorting and crowding distance

- `a` dominates `b` iff `a ≤ b` on every minimization coordinate and `a < b` on at
  least one (strict; no point dominates itself).
- Exact NSGA-II style non-dominated sorting assigns rank 1 (Pareto front), rank 2, …
- Exact NSGA-II crowding distance: boundary points on a given objective receive
  `+Infinity` (serialized as `"INFINITE"`), interior points accumulate normalized
  neighbour gaps.

## 5. Knee-point selection and commercial scalarizer

- **Knee point**: on the rank-1 front, each minimization objective is normalized to
  [0, 1] over the front's range; the knee is the point with the smallest Euclidean
  distance to the normalized utopia (0, …, 0). Ties break by candidate id.
- **Commercial scalarizer**: selects the feasible candidate maximizing
  `usefulOutcomePerCost = throughput / computeCost`, aligned with
  `"Verified useful outcomes / Total compute cost"` strictly as SIMULATION_ONLY
  modeled evidence.

## 6. Deterministic hypervolume proxy

Normalized dominated hypervolume of the rank-1 front relative to the fixed nadir
`[4, 4, 4, 4, 2]` (ideal `[0, 0, 0, 0, 0]`), computed exactly as the union of
axis-aligned boxes `[p, nadir]` by inclusion-exclusion. Points beyond the nadir on
a coordinate contribute nothing. The result lies in [0, 1], never decreases when a
point is added, and strictly increases when an improving or front-extending point is
added, so downstream milestones (M236/M237) can measure Pareto-front expansion.

## 7. Honesty envelope and digest

Every candidate, report and sweep payload carries:

- `substrateMode: "SIMULATION_ONLY"`, `evidenceOnly: true`
- `cpuSoleLiveCustomerSubstrate: true`
- `measuredHardwareAdvantageClaimed: false`
- `physicalChipStatus: "NOT_ESTABLISHED"`
- `physicalBoardStatus: "needs real board"`
- `acquisitionGate: "LOCKED (0 of 5)"`
- `gpuTpu: "NOT_AVAILABLE"`, `scp4d: "STUB_ONLY"`, `modelLabel: "SIMULATION_ONLY_MODEL"`

Reports are sealed with a deterministic SHA-256 `reportSha256` (`hashOf`); sweeps
carry `sweepSha256`.

## 8. Reference results (default workload, default constraints)

- Feasible 6 of 12 candidates
- Rank-1 front: `CLUSTER/K1`, `GLOBAL/K1`
- Knee point: `CLUSTER/K1`; commercial selection: `CLUSTER/K1`
- Rank-1 hypervolume proxy: `0.1251026647`
- Sweep: 5 of 6 workloads `PARETO_FRONT_READY`; `serial-small` fails closed with
  `FEASIBLE_FRONT_EMPTY` (throughput below the 0.4 floor)

Observation: in the mirrored M232 model, larger tetrahedral topologies add latency,
energy, cost and verification overhead without a compensating throughput gain for most
workloads, so K1 candidates dominate the front. Workload-aware topology warping (M234)
and residual calibration (M233) are the planned levers for richer fronts.

## 9. Verification

```
npx tsx scripts/check-m235-pareto-multiscale-optimizer.ts
```

- Q1: 5-objective evaluation across 12 candidates and the workload sweep; fail-closed input validation
- Q2: M232 mirror parity, M194 wiring, tetrahedral-fabric wiring
- Q3: fail-closed constraints with violation codes; exclusion before sorting
- Q4: zero dominated points on rank-1; rank-1 dominates all other feasible points
- Q5: every rank-(k+1) point strictly dominated by some rank-k point
- Q6: non-bypassable verification floor; `FEASIBLE_FRONT_EMPTY`
- Q7: crowding distance, knee point, commercial scalarizer
- Q8: hypervolume monotonicity
- Q9: determinism and digest recomputation
- Q10: honesty envelope

## Boundaries

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE ·
Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED ·
Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

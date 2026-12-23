# M236 — Recursive Experiment Selection (Bounded `self()` Active Learning via Information Gain)

Contract: `aethel.recursive-experiment-selection/1`

## Purpose

M236 is Pass 1, PR 4 of the Recursive Residual Virtual Chip sequence
(M233 residual calibration → M234 tetrahedral topology warping → M235 Pareto
optimization → **M236 recursive experiment selection** → M237 independent
held-out validation).

M233 learns a residual correction from observations. M236 decides **which
experiments are worth running next**: it maintains a Bayesian linear-Gaussian
posterior over residual-model parameters and lets a bounded recursive `self()`
loop pick the (11D workload state, scale, tetrahedral topology) experiment with
the highest net utility

`netUtility = optimizationGain + wInfo · informationGain − learningCost`.

Implementation (strictly additive, three new files):

- `src/lib/multiscale-virtual-chip/recursive-experiment-selector.ts`
- `scripts/check-m236-recursive-experiment-selector.ts`
- `docs/m236-recursive-experiment-selection.md`

No existing file is modified. M236 imports and composes M232, M233, M234, M194
and the replicated tetrahedral fabric. It does not import M235.

## Connection points

| Source | Used for |
| --- | --- |
| M232 `recursive-self-optimizer.ts` | `STATE_AXES` (11 axes), `WorkloadState`, `ChipScale`, `TetrahedralTopology`; `selfOptimizeVirtualChip` supplies the incumbent unified cost J |
| M233 `residual-calibration.ts` | `featureMap` Φ(x, z) (21 features), `m232ReferenceComponents` unified J(z, x), `CHIP_SCALES`, `TETRAHEDRAL_TOPOLOGIES` |
| M234 `tetrahedral-topology-warping.ts` | `buildWarpedTopologyGraph` workload-aware warped diameter per experiment |
| M194 `contract.ts` / `evaluator.ts` | `SCALE_TIERS`, `VALID_CPU_FAMILIES`, `evaluateScaleModel`, `HONEST_BOUNDARIES`, `hashOf` |
| Tetrahedral fabric `topology.ts` | `getTetrahedralTopology` (chip count, topology seal), `SUPPORTED_CHIP_COUNTS`, board note |

## 1. Bayesian linear-Gaussian posterior

Over the explicit feature map Φ(x, z) spanning the 11D workload state and the
12 candidates CELL/CLUSTER/GLOBAL × K1/K2/K4/K8:

`Σ_t = (Λ₀ + σ_noise⁻² Σ_{i=1..t} φ_i φ_iᵀ)⁻¹`, with `Λ₀ = priorPrecision · I`.

After each accepted experiment the covariance is updated by the exact rank-1
Sherman–Morrison formula

`Σ_{t+1} = Σ_t − Σ_t φ φᵀ Σ_t / (σ_noise² + φᵀ Σ_t φ)`.

The precision is accumulated independently, so the checker can confirm the
Sherman–Morrison covariance against a direct inversion of the precision
(max absolute difference ≈ 1.7e-13 over 24 updates). Symmetry is enforced
explicitly and positive-definiteness is checked by Cholesky at every step.

Because Φ contains a bias term and warped-topology features, φ ≠ 0, so
`tr(Σ_{t+1}) < tr(Σ_t)` and `ln det(Σ_{t+1}) < ln det(Σ_t)` hold strictly on
every accepted experiment.

## 2. Acquisition and net utility

For each candidate experiment e = (x, z):

- `informationGain = ½ ln(1 + φ(e)ᵀ Σ_t φ(e) / σ_noise²)` (nats), exactly equal to
  `½ (ln det Σ_t − ln det Σ_{t+1})` (checked to ≈ 4e-13).
- `optimizationGain = max(0, J_incumbent − J(z, x))`, where J is the M232-aligned
  unified cost and the incumbent is the M232 `self()` selection.
- `learningCost` = base + per-chip · (chips − 1) + scale-tier cost +
  verification weight · max(verification floor, verificationOverhead).
- `netUtility = optimizationGain + wInfo · informationGain − learningCost`.

## 3. Bounded recursive `self()` loop

Options: `maxSteps`, `maxTotalLearningCost`, `minNetUtilityThreshold`,
`minInfoGainThreshold`, `informationWeight`, posterior and cost-model settings.

At each step the active policy scores every not-yet-selected candidate and picks
the maximum net utility (ties broken by experiment ID). A candidate is accepted
only if it fits the remaining learning-cost budget, meets the information-gain
floor, and has strictly positive net utility at or above the threshold.
Otherwise the loop halts with a machine-readable reason:

`BUDGET_EXHAUSTED | NET_UTILITY_NON_POSITIVE | INFORMATION_EXHAUSTED | CANDIDATE_POOL_EXHAUSTED | MAX_STEPS_REACHED`.

Duplicate experiment IDs in the pool, duplicate observations, and invalid
states, scales, topologies or options are rejected fail-closed.

### Active vs sequential baseline

The sequential baseline walks the same candidate pool in catalog order under
identical acceptance rules, capped at exactly the number of experiments the
active policy accepted. On the default 72-experiment pool (6 workloads × 12):

| Steps | Active cumulative info (nats) | Baseline cumulative info (nats) |
| --- | --- | --- |
| 4 | 12.282 | 8.469 |
| 8 | 21.986 | 12.917 |
| 12 | 27.947 | 17.326 |
| 16 | 30.308 | 21.822 |
| 24 | 33.022 | 25.090 |

At 16 steps the trace reduction ratio is 0.5715 (active) vs 0.3964 (baseline).
These are posterior-model quantities on a synthetic catalog, not measurements.

## 4. Verification

`npx tsx scripts/check-m236-recursive-experiment-selector.ts` runs gates X1–X10:

- X1 prior and wiring to M232/M233/M234/M194/tetrahedral fabric
- X2 Sherman–Morrison exactness vs direct inversion; PD and symmetry
- X3 strict trace/log-det monotonicity and the information-gain identity
- X4 net-utility decomposition and learning-cost model
- X5 bounded loop invariants
- X6 active beats sequential baseline
- X7 fail-closed stopping rules
- X8 fail-closed invalid inputs
- X9 determinism and SHA-256 digest stability
- X10 honesty envelope

## Honesty envelope

Every payload carries `substrateMode: "SIMULATION_ONLY"`, `evidenceOnly: true`,
`cpuSoleLiveCustomerSubstrate: true`, `measuredHardwareAdvantageClaimed: false`,
`measuredHardwareAdvantageEstablished: false`,
`physicalChipStatus: "NOT_ESTABLISHED"`, `physicalBoardStatus: "needs real board"`,
`acquisitionGate: "LOCKED (0 of 5)"`, `gpuTpu: "NOT_AVAILABLE"`,
`virtualSilicon: "SIMULATION_ONLY"`, `scp4d: "STUB_ONLY"`, and
`experimentOutcomeSource: "POSTERIOR_MODEL_ONLY_NO_MEASUREMENT"`, plus a
deterministic SHA-256 digest.

M236 selects experiments in a model; it does not execute hardware experiments
and makes no measured hardware-advantage claim. CPU remains the sole live
customer execution substrate. Physical board remains "needs real board".

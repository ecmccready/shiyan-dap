# M233 — Residual Calibration Engine (Recursive Residual Virtual Chip Framework)

Contract: `aethel.residual-calibration-engine/1`

## Purpose

M233 advances M232 (recursive multiscale virtual-chip optimizer) from a purely
modeled objective to a **residual-calibrated** objective. It learns the gap
between the analytical reference prediction and observed execution, quantifies
epistemic uncertainty, folds both into the unified objective used by `self()`,
and admits a calibrated model only through a fail-closed **held-out benchmark
gate**.

Implementation (strictly additive, three new files):

- `src/lib/multiscale-virtual-chip/residual-calibration.ts`
- `scripts/check-m233-residual-calibration.ts`
- `docs/m233-residual-calibration-engine.md`

No M232, M194, tetrahedral-fabric or sealed file is modified. M233 imports and
composes them.

## Connection points

| Source | Used for |
| --- | --- |
| M232 `recursive-self-optimizer.ts` | Canonical 11 axes `STATE_AXES`, `WorkloadState`, `ChipScale`, `TetrahedralTopology`; `selfOptimizeVirtualChip` for objective parity |
| M194 `contract.ts` / `evaluator.ts` | `SCALE_TIERS`, `MULTISCALE_TOPOLOGY`, `VALID_CPU_FAMILIES`, `workloadStructure`, `evaluateScaleModel` (scale modulation and interconnect feature), `HONEST_BOUNDARIES`, `hashOf` |
| Tetrahedral fabric `topology.ts` | `getTetrahedralTopology` (vertices, links, hop matrix, diameter, topology seal), `SUPPORTED_CHIP_COUNTS`, board note |

M232 keeps its per-candidate cost model module-private. M233 mirrors that formula
exactly and the checker verifies parity: over 37 workload states the minimum
mirrored objective across the 12 candidates equals the objective of the
candidate that M232's exported `self()` selects (0 mismatches).

## 1. Eleven-dimensional workload state

`x ∈ [0,1]^11` uses the M232 axes: arithmetic intensity, parallelism,
working-set pressure, dependency density, memory locality, communication
intensity, batching, precision pressure, sparsity, fault tolerance and
verification overhead. `assertWorkloadState` fails closed on non-finite or
out-of-range coordinates, matching M232's own rejection.

## 2. Tetrahedron-warped topology G = (V, E, W)

For each replicated tetrahedral topology (K1, K2, K4, K8) the vertices and edges
come from the tetrahedral fabric. Edge weights are warped by workload and scale:

`w_e = stretch(scale) · (1 + communicationIntensity · b_e) · (1 + 0.5 · dependencyDensity) · (1 − 0.3 · batching)`

with `stretch` = 1 / 1.5 / 2.25 for CELL / CLUSTER / GLOBAL and `b_e` = 1.6 on
inter-tetrahedron bridges. Floyd–Warshall gives weighted shortest-path
distances; the engine reports weighted diameter, mean weighted distance, hop
diameter, a congestion proxy (maximum shortest-path edge load divided by
|V|(|V|−1)), a spectral proxy (normalized Laplacian trace per vertex, 2|E|/|V|)
and a warp factor (weighted diameter divided by the unwarped stretched hop
diameter). All values are deterministic.

## 3. Analytical reference and residual correction

The reference is `referenceClass: "BLACKWELL_CLASS_ANALYTICAL_REFERENCE"`. It is
an analytical reference class only; no Blackwell device numbers are embedded.

`y_ref(x, z) = J_M232(x, scale, topology) / modeledRelativeScalingFactor_M194(scale)`

Feature map `Φ(x, z) ∈ ℝ^21`: bias, the 11 workload coordinates, scale
indicators (CLUSTER, GLOBAL), log2(topology)/3, weighted diameter, mean weighted
distance, congestion proxy, warp factor, spectral proxy, and the M194 modeled
interconnect overhead ratio.

- Prediction: `ŷ = f_θ(x, z) = y_ref(x, z) + Φ(x, z)ᵀ θ`
- Residual: `r = y_measured − ŷ`, carrying provenance
  `"SIMULATION_SYNTHETIC_HARNESS" | "CPU_LIVE_MEASURED"`. Unknown provenance is
  rejected; the two kinds are counted separately and never conflated.
- Ridge update from `θ₀ = 0`: `(ΦᵀΦ + λI) Δθ = Φᵀ r₀`, `λ > 0`, solved by
  deterministic Gauss–Jordan elimination with partial pivoting.

The fit returns `θ`, residual vectors before/after, RMSE and MAE before/after,
the ridge penalty `λ‖θ‖²`, a condition estimate, `σ_noise`, and the posterior
covariance `Σ = σ_noise² (ΦᵀΦ + λI)⁻¹`.

Epistemic predictive uncertainty:

`σ(x, z) = √(σ_noise² + Φᵀ (ΦᵀΦ + λI)⁻¹ Φ)`

## 4. Unified multi-objective J(z, x) with constraints

`J(z, x) = ŷ_θ(x, z) + κ σ(x, z)`

`ŷ_θ` is the M232/M194 reference plus the calibrated residual bias correction.
Constraints fail closed: memory ceiling, thermal/power envelope proxy, latency
bound and uncertainty cap. Any violation marks the candidate infeasible
(`J = +∞`) with machine-readable reasons (`MEMORY_CEILING_EXCEEDED`,
`POWER_ENVELOPE_EXCEEDED`, `LATENCY_BOUND_EXCEEDED`,
`UNCERTAINTY_CAP_EXCEEDED`).

## 5. Recursive self()

`self()` proposes bounded ±0.04 changes to each of the 11 workload coordinates
and alternative (scale, topology) choices, scoring each with

`ΔU_self = optimizationGain + w_I · informationGain − learningCost`

- `optimizationGain` = expected reduction in unified `J(z, x)`
- `informationGain` = `½ ln(1 + Φᵀ Σ Φ / σ_noise²)` (Bayesian linear-Gaussian
  mutual information)
- `learningCost` = evaluation / re-calibration overhead

A proposal is accepted only if it is feasible, `ΔU_self > 0`, and strictly lowers
`J`. Otherwise it is rejected and the loop stops. An infeasible starting point
throws `NO_FEASIBLE_INITIAL_CANDIDATE`.

## 6. Held-out benchmark gate and risk-adjusted relative advantage A

The calibrated model is evaluated only on held-out workloads whose IDs are
disjoint from the training IDs. Per held-out point
`d_i = e_ref,i² − e_cal,i²` and

`A = mean(d) / √(Var(d) + ε)`

A is a Sharpe-like, risk-adjusted measure of **model calibration accuracy** on
held-out workloads (`MODEL_CALIBRATION_ACCURACY_ON_HELD_OUT_SIMULATION_ONLY`).
It is not a hardware, throughput or cost advantage.

The gate returns `PASS | FAIL` with reasons and fails closed on:

- `UNCALIBRATED_MODEL`
- `TRAIN_HELD_OUT_LEAKAGE:<ids>`
- `DUPLICATE_HELD_OUT_WORKLOAD_IDS`
- `HELD_OUT_SET_TOO_SMALL`, `EMPTY_TRAIN_SET`
- `HELD_OUT_RMSE_NOT_IMPROVED` (improvement below 10%)
- `UNCERTAINTY_COVERAGE_BELOW_THRESHOLD` (95% interval coverage below 0.8)
- `HELD_OUT_DEGRADATION` (non-degradation rate below 0.75)
- `RISK_ADJUSTED_ADVANTAGE_BELOW_THRESHOLD` (A below 0.5)
- `OVERFIT_GENERALIZATION_GAP` (held-out RMSE above `3 · train RMSE + 0.01`)

## Synthetic harness

`generateSyntheticObservations` is a seeded deterministic harness
(`SIMULATION_SYNTHETIC_HARNESS`) that adds a declared linear residual structure
plus small Gaussian noise to the reference. It exists only to exercise the
calibration mathematics. It is not a measurement of hardware.

## Verification

```bash
npx tsx scripts/check-m232-recursive-self-optimizer.ts
npx tsx scripts/check-m233-residual-calibration.ts
npx tsc --noEmit
npm run build
```

The M233 suite runs gates R1–R10: shared 11D space, weighted graph, M232/M194
wiring, ridge improvement, uncertainty reduction, constraints, recursive
`self()`, held-out PASS, fail-closed rejection of leaky / uncalibrated /
degraded / duplicate / overfit inputs, and honesty plus determinism.

## Honest boundaries

Every output payload carries:

- `substrateMode: "SIMULATION_ONLY"`, `evidenceOnly: true`
- `cpuSoleLiveCustomerSubstrate: true`
- `measuredHardwareAdvantageClaimed: false`, `measuredHardwareAdvantageEstablished: false`
- `physicalChipStatus: "NOT_ESTABLISHED"`
- `physicalBoardStatus: "needs real board"`
- `acquisitionGate: "LOCKED (0 of 5)"`

No measured hardware advantage is established. Moving beyond simulation requires
ingesting real `CPU_LIVE_MEASURED` observations (and, later, independently
reproducible accelerator profiles) with provenance retained, then passing the
held-out gate on those measurements.

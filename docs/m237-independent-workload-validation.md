# M237 — Independent Workload Validation (Disjoint Held-Out Suite & Risk-Adjusted Relative Advantage A)

Pass 1, PR 5 of the Recursive Residual Virtual Chip sequence (M233–M237). Strictly additive:
three new files, zero edits to existing files.

- src/lib/multiscale-virtual-chip/independent-workload-validation.ts
- scripts/check-m237-independent-workload-validation.ts
- docs/m237-independent-workload-validation.md

Builds on modules already on main: M232 (recursive-self-optimizer.ts), M233
(residual-calibration.ts), M234 (tetrahedral-topology-warping.ts), the M194 multiscale
virtual-chip contract/evaluator, and the tetrahedral fabric. M235 and M236 were still open
(unmerged) when this branch was cut, so nothing is imported from them.

## 1. Independent held-out workload families

Six families in the shared 11D M232 WorkloadState space (each coordinate in [0, 1]):

| Family | Characteristic regime |
| --- | --- |
| COMM_HEAVY_ALLREDUCE | high communication intensity and parallelism |
| SPARSE_IRREGULAR_GRAPH | high sparsity, low memory locality, dense dependencies |
| HIGH_PRECISION_VERIFIED | high precision pressure and verification overhead |
| MEMORY_BOUND_STREAMING | low arithmetic intensity, high working-set pressure |
| MIXED_MULTISCALE_BURST | balanced mid/high values across axes |
| LATENCY_SENSITIVE_INTERACTIVE | low batching, low parallelism, dense dependencies |

Default suite: 6 deterministic records per family (36 total, seed 237237), with
(scale, topology) cycling through all 12 candidates. Workload IDs use the m237-indep- prefix.
Measured values come from the declared synthetic residual law shared with the M233 harness
(SIMULATION_SYNTHETIC_HARNESS); they are not hardware measurements.

## 2. Strict disjointness (fail closed)

Training set: the M233 default calibration set (72 synthetic observations, seed 233233, prefix train).

- Workload-ID level: no held-out ID may appear in the supplied training IDs or in the
  model's recorded trainWorkloadIds.
- Coordinate-signature level: the 11D state, quantized to 6 decimals, may not match any
  training state, even under a different ID.
- Duplicate held-out IDs or duplicate held-out coordinate signatures are also rejected.

Any overlap yields verdict FAIL with reason DATA_LEAKAGE_DETECTED:ids=N,signatures=M.

## 3. Risk-adjusted relative advantage and tail stability

For every held-out record i:

    d_i = |r_ref,i| - |r_cal,i|,  r_ref = y_measured - y_ref,  r_cal = y_measured - y_hat
    A   = E[d] / sqrt(Var(d) + eps)

A is computed per family and in aggregate.

Cost-selection advantage A_J: for every independent workload, all 12 scale x topology
candidates are evaluated against the declared synthetic true cost
y_true = y_ref + Phi^T theta_true. d_J = |y_true - y_ref| - |y_true - y_hat|, and
A_J = E[d_J] / sqrt(Var(d_J) + eps). The same statistic is also reported for the risk-aware
unified estimate y_hat + kappa * sigma (kappa = 0.5).

Selection comparison (policy M233_CALIBRATED_ARGMIN_YHAT_VS_UNCALIBRATED_REFERENCE_ARGMIN_YREF):
reference choice = argmin y_ref; calibrated choice = argmin y_hat; M234 warped ranking winner
and oracle choice are reported alongside. selectionDeltaJ = trueCost(reference) - trueCost(calibrated).
A counterfactual feasibleRestrictedChoice (calibrated argmin inside the M233 unified J(z, x)
feasible set) is reported but not gated, because the default M233 uncertainty cap can exclude
low-cost candidates; on the default suite its mean delta is negative, which is recorded honestly.

Worst-case tail stability (per family and aggregate): p10Delta, minDelta, nonDegradationRate,
maxCalibrationRegret = max(0, -minDelta). The worst family by A is surfaced explicitly, and a
per-family 95% coverage floor prevents one catastrophic family from hiding behind a good mean.

95% epistemic coverage: fraction of records with |y_measured - y_hat| <= 1.95996 * sigma,
required to lie inside the band [0.8, 1.0]; under-coverage is reported as
UNCERTAINTY_COVERAGE_BELOW_BAND_OVERCONFIDENT.

## 4. Provenance separation

The report keeps SIMULATION_SYNTHETIC_HARNESS and CPU_LIVE_MEASURED partitions separate
(count, RMSE before/after, A, coverage). Mixed provenance inside the held-out set fails with
PROVENANCE_MIXED; unknown provenance fails with INVALID_PROVENANCE.

competenceStage:
- HELD_OUT_INDEPENDENT_VALIDATED_SIMULATION_ONLY: PASS on an all-synthetic held-out set
  (liveCpuValidationCount = 0).
- HELD_OUT_INDEPENDENT_VALIDATED_CPU_LIVE: PASS and every held-out record declares
  CPU_LIVE_MEASURED. Provenance is caller-declared and recorded, not independently audited
  hardware; physicalChipStatus stays NOT_ESTABLISHED and physicalBoardStatus stays
  "needs real board".
- HELD_OUT_INDEPENDENT_VALIDATION_NOT_PASSED: whenever a gate fails.

## 5. Fail-closed gate

PASS requires all of: calibrated model, non-empty sets, zero leakage, no duplicates, all six
families present, each family meeting RMSE-reduction, non-degradation, tail-regret and coverage
floors, aggregate A >= 0.5, A_J >= 0.5, selection non-degradation >= 0.9, aggregate coverage in
band, aggregate tail regret <= 0.05, held-out calibrated RMSE within the generalization-gap
limit (overfit guard), and a single valid provenance. Otherwise FAIL with machine-readable reasons.

## 6. Default results (SIMULATION_ONLY, synthetic harness)

- Verdict PASS; stage HELD_OUT_INDEPENDENT_VALIDATED_SIMULATION_ONLY.
- Aggregate RMSE 0.5652881308 (reference) -> 0.0086119813 (calibrated), reduction 0.9848.
- Aggregate A = 4.2481063505; worst family COMM_HEAVY_ALLREDUCE A = 3.7459052155.
- A_J = 4.309613335; unified-estimate advantage 1.9775620935; selection non-degradation 1.
- Tail: p10Delta 0.3877947142, minDelta 0.3172017588, nonDegradationRate 1, maxCalibrationRegret 0.
- 95% coverage 1.0.
- Disjoint: 72 training IDs vs 36 held-out IDs, zero ID overlap, zero signature overlap.

These figures measure model calibration and selection accuracy on independent synthetic
held-out workloads. They are not measured hardware advantage.

## 7. Honesty envelope

Every payload carries substrateMode SIMULATION_ONLY, evidenceOnly true,
cpuSoleLiveCustomerSubstrate true, measuredHardwareAdvantageClaimed false,
measuredHardwareAdvantageEstablished false, physicalChipStatus NOT_ESTABLISHED,
physicalBoardStatus "needs real board", acquisitionGate "LOCKED (0 of 5)", GPU/TPU
NOT_AVAILABLE, 4D-SCP STUB_ONLY, and a deterministic SHA-256 reportSha256 via hashOf.

## Verification

    npx tsx scripts/check-m237-independent-workload-validation.ts

Runs gates V1–V12: families and determinism, disjointness and leakage rejection, per-family
metrics, aggregate A and A_J, tail stability, coverage band, provenance separation, fail-closed
rejection of uncalibrated/degraded/overfit/duplicate/empty/missing-family inputs, wiring to
M232/M233/M234/M194/tetrahedral fabric, honesty, digest determinism, default PASS.

Physical board remains "needs real board".

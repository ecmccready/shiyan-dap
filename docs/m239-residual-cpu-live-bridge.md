# M239 — CPU_LIVE <-> SIMULATION_ONLY Residual Evidence-Bridge Engine

Pass 2, PR 7 of 10 of the Recursive Residual Virtual Chip sequence. Additive only: three new files, no edits to existing files.

- `src/lib/multiscale-virtual-chip/residual-cpu-live-bridge.ts`
- `scripts/check-m239-residual-cpu-live-bridge.ts`
- `docs/m239-residual-cpu-live-bridge.md`

## Purpose

M233–M236 produced SIMULATION_ONLY residual-calibration, topology-warping, Pareto and experiment-selection evidence. M239 connects that evidence to the commercial pipeline

`Commercial Entry -> Workspace A -> Workbench B -> Proof -> Acceptance -> Paid Conversion -> Workspace A`

as **added evidence only**, and never lets Virtual Silicon simulation numbers enter the CPU_LIVE commercial metric.

## Dual-lane packet (`DualLaneResidualEvidencePacket`)

### Lane 1 — `cpuLiveCommercialEvidence` (`substrateMode: "CPU_LIVE"`, `provenance: "CPU_LIVE_MEASURED"`)

A genuine paired micro-benchmark executed on the live host CPU using the real deterministic M172 CPU kernels (`src/lib/execution-protocol/cpu-kernels.ts`), with independent verification by the M172 reference oracle:

| Family | Baseline | Optimized |
| --- | --- | --- |
| int-sort (n=20000) | baseline_scalar (insertion sort) | partitioned_radix |
| int-matmul (n=128) | baseline_scalar | blocked_cache_tiled |
| int-gram (n=128) | baseline_scalar | transpose_contiguous |
| modp-convolution (n=512) | baseline_scalar | partitioned_karatsuba64 |

- Wall-clock latency is timed with `performance.now()`; repeats alternate execution order and the median is taken.
- Parity: baseline output, optimized output and the independent oracle output must be bit-exact (element comparison and SHA-256 digest).
- Six-component cost accounting per pair: `computeTimeMs`, `memoryOverheadMs`, `verificationParityCostMs`, `orchestrationOverheadMs`, `serializationOverheadMs`, `retryFailureCostMs`. The total is their sum, converted to cost units at the declared configured CPU rate (1 unit per CPU second; not a price or savings claim).
- Commercial core metric: **Verified useful outcomes / Total compute cost**, computed strictly from Lane 1 measured observations.
- `digest`: canonical SHA-256 over the Lane 1 payload only.

Because Lane 1 contains real wall-clock samples, its digest and metric vary between runs. The invariant that matters is cross-lane: for one measured Lane 1, no Lane 2 change alters them.

### Lane 2 — `simulationOnlyResidualAnnex` (`substrateMode: "SIMULATION_ONLY"`, `evidenceOnly: true`, `mixedIntoCpuLiveMetrics: false`)

- M233 residual calibration: held-out gate verdict, held-out RMSE before/after, improvement ratio, 95% coverage, risk-adjusted relative advantage A (scope: model calibration accuracy on held-out SIMULATION_ONLY data), report digest.
- M234 tetrahedral topology warping: selected and best-connected candidates, candidate count, report digest.
- M235 constrained Pareto optimizer: status, Pareto front, knee point, modeled commercial selection, hypervolume, report digest.
- M236 recursive experiment selection: active vs sequential cumulative information gain, report digest.
- Multiscale hierarchy `CELL -> CLUSTER -> GLOBAL` with per-scale warped candidates and Pareto membership, as added evidence only.

M237 (PR #255) and M238 (PR #256) were not on `origin/main` when this branch was cut, so M239 does not import them.

## Fail-closed guards

- `PROVENANCE_CONTAMINATION_REJECTED`: Lane 1 declares any provenance other than `CPU_LIVE_MEASURED`, or supplied Lane 1 records carry non-CPU_LIVE provenance or substrate, or simulation markers.
- `CPU_LIVE_PARITY_FAILED`: any pair fails bit-exact parity (a test-only fault injection proves the guard).
- `NON_MIXING_INVARIANT_VIOLATED`: `assertNonMixingInvariant` recomputes the Lane 1 digest from Lane 1 only, the annex digest from Lane 2 only, and `bridgeSha256`; rejects Lane 2 keys inside Lane 1; checks the commercial metric equals Lane 1 verified outcomes divided by Lane 1 cost; and checks the verdict is consistent with the CPU_LIVE gate.

## Non-mixing and gate non-override

- Perturbing Lane 2 parameters (M234 warping workload, M235 Pareto workload) changes the annex digest and `bridgeSha256` but leaves `cpuLiveCommercialEvidence.digest`, the full Lane 1 payload and `usefulOutcomesPerComputeCost` bit-for-bit unchanged.
- `commercialVerdictFor` depends only on the CPU_LIVE gate. With a failing CPU_LIVE gate and a passing simulation annex, the verdict is `CPU_LIVE_GATE_FAILED_NOT_OVERRIDABLE_BY_SIMULATION`; `gateNonOverrideInvariant: true`.

## Verification (`B1–B12`)

Contract and digest recompute; live paired execution with 100% bit-exact parity; six-component cost sums and metric derivation; M233/M234/M235/M236 wiring and hierarchy; Lane 1 invariance under Lane 2 perturbations; provenance contamination rejection (7 cases); parity failure rejection; gate non-override; Lane 2 determinism; tamper detection (5 tampers); honesty envelope; invalid option rejection.

## Honesty envelope

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

No measured GPU/TPU/FPGA/ASIC hardware advantage and no customer savings are claimed. Lane 1 timings are host-CPU wall-clock measurements of the M172 kernels on the machine that runs the check.

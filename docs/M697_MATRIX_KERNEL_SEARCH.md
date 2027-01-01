# M697 matrix-kernel structural search

**CPU_LIVE. Internal benchmark, not a customer result.**
**Primary: MEASURED_NO_WIN (0/4). Strict, including OPTUNA_LEVER_PARITY: MEASURED_NO_WIN (0/4).** Every one of the four workloads is MEASURED_NO_WIN under all three cost rules.

Costs below cover 100 jobs. Delta is (Shiyan total / free total − 1); a positive delta means M697_REUSE costs more. The confirmation CI is a paired 95% bootstrap interval for per-job execution only, excluding one-time costs; negative means Shiyan executes a job more cheaply.

M697 adds size-specialized AVX-512 microkernels, analytic pruning, multi-fidelity measurement, and experience reuse for two batched GEMM workloads and two fused GEMM + bias + ReLU workloads.

Final freeze: `81d48c84e56fad1a3e49cdb70844755b1af614c5`, committed 2026-12-31 18:32:03 PST (2027-01-01T02:32:03Z).
Decision seed: `459839259`, originally drawn at 2026-12-31 17:37:55 PST after freeze `4e0fcb68`.
Sealed receipt: `src/lib/optimization-intelligence-plane/receipts/m697-heldout-receipt.json`, SHA-256 `1e402388fbd1795052abb1f4e4b10c7bd24de901a0e9cca653b79487e44b1355`.

## Reproduce

Use a quiet machine and a clean checkout of the final freeze, which does not yet contain the final receipt:

```bash
git checkout 81d48c84e56fad1a3e49cdb70844755b1af614c5
PATH="/tmp/m695-py/bin:$PATH" npx tsx --tsconfig ./tsconfig.json scripts/run-m697-heldout.ts --seed 459839259
npx tsx scripts/check-m697-benchmark.ts
```

The runner requires a clean committed freeze that differs from main and accepts only the pre-registered decision seed. Python must be able to import Optuna (4.6.0 was used here); if Optuna is installed elsewhere, adjust or omit the `PATH` prefix. The host needs a C compiler, OpenBLAS, and LIBXSMM. Binaries are rebuilt as needed; `bash hw/m686-intelligence-plane/build-m697.sh` builds them explicitly. Timings vary between runs, so a rerun will not produce an identical receipt hash. A rerun overwrites the receipt path, so preserve any existing receipt first.

To verify the committed receipt without rerunning the benchmark:

```bash
npx tsx scripts/check-m697-benchmark.ts
```

Development dry run (writes only outside `src/`, and its receipt is not decision-grade):

```bash
PATH="/tmp/m695-py/bin:$PATH" npx tsx --tsconfig ./tsconfig.json scripts/run-m697-heldout.ts --dry-run --seed 69700998 --out /tmp/m697-dryrun-69700998-receipt.json
npx tsx scripts/check-m697-benchmark.ts --dry-run --receipt /tmp/m697-dryrun-69700998-receipt.json
```

## Results

The strict comparison, which adds `OPTUNA_LEVER_PARITY`, produced identical results to the primary free set under every cost rule. `FULLY_CHARGED_INCLUDING_HISTORICAL` equals `FULLY_CHARGED_LIVE` in this milestone because no historical receipts were admitted into the M697 matrix store. Unlike M695, M697 therefore adds no historical experience cost.

### PRIMARY_M693_FREE_SET — AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS

| Workload | M697_REUSE core-ms | Best free arm | Free core-ms | Delta | Confirmation median [95% CI] | Confirmation | Verdict |
|---|---:|---|---:|---:|---|---|---|
| heldout-gemm-a | 1226.2 | LIBXSMM_OR_OPENBLAS | 1200.0 | +2.2% | -31.5% [-34.4%, +2.1%] | NO_CLEAR_DIFFERENCE | MEASURED_NO_WIN |
| heldout-gemm-b | 2199.4 | LIBXSMM_OR_OPENBLAS | 1799.6 | +22.2% | -10.8% [-28.5%, +4.9%] | NO_CLEAR_DIFFERENCE | MEASURED_NO_WIN |
| heldout-fused-a | 2120.7 | EXPERT_SETUP | 1802.6 | +17.6% | -17.4% [-44.0%, -2.2%] | NO_CLEAR_DIFFERENCE | MEASURED_NO_WIN |
| heldout-fused-b | 2732.8 | LIBXSMM_OR_OPENBLAS | 2518.8 | +8.5% | -13.3% [-28.1%, +1.1%] | NO_CLEAR_DIFFERENCE | MEASURED_NO_WIN |

### PRIMARY_M693_FREE_SET — FULLY_CHARGED_LIVE

| Workload | M697_REUSE core-ms | Best free arm | Free core-ms | Delta | Confirmation median [95% CI] | Confirmation | Verdict |
|---|---:|---|---:|---:|---|---|---|
| heldout-gemm-a | 1931.5 | LIBXSMM_OR_OPENBLAS | 1200.0 | +61.0% | -31.5% [-34.4%, +2.1%] | NO_CLEAR_DIFFERENCE | MEASURED_NO_WIN |
| heldout-gemm-b | 2904.7 | LIBXSMM_OR_OPENBLAS | 1799.6 | +61.4% | -10.8% [-28.5%, +4.9%] | NO_CLEAR_DIFFERENCE | MEASURED_NO_WIN |
| heldout-fused-a | 2826.0 | EXPERT_SETUP | 1802.6 | +56.8% | -17.4% [-44.0%, -2.2%] | NO_CLEAR_DIFFERENCE | MEASURED_NO_WIN |
| heldout-fused-b | 3438.1 | LIBXSMM_OR_OPENBLAS | 2518.8 | +36.5% | -13.3% [-28.1%, +1.1%] | NO_CLEAR_DIFFERENCE | MEASURED_NO_WIN |

### A/A

| Workload | Shape | OK | Noise floor (%) | Clean pairs / attempts |
|---|---|---|---:|---|
| heldout-gemm-a | 6×6×5, batch 6000 | true | 13.29 | 8/12 |
| heldout-gemm-b | 13×20×15, batch 1500 | true | 3.00 | 8/8 |
| heldout-fused-a | 9×7×8, batch 6000 | true | 4.59 | 8/8 |
| heldout-fused-b | 20×18×17, batch 1500 | true | 11.44 | 8/9 |

### Time breakdown (primary rule, 100 jobs, core-ms)

| Workload | Arm | 100-job execution | Per job | Search | Confirmation | Experience | Total |
|---|---|---:|---:|---:|---:|---:|---:|
| heldout-gemm-a | M697_REUSE | 799.0 | 7.99 | 13.0 | 179.0 | 235.1 | 1226.2 |
| heldout-gemm-a | LIBXSMM_OR_OPENBLAS | 1168.6 | 11.69 | 31.4 | 0.0 | 0.0 | 1200.0 |
| heldout-gemm-b | M697_REUSE | 1570.1 | 15.70 | 59.1 | 335.1 | 235.1 | 2199.4 |
| heldout-gemm-b | LIBXSMM_OR_OPENBLAS | 1750.6 | 17.51 | 49.0 | 0.0 | 0.0 | 1799.6 |
| heldout-fused-a | M697_REUSE | 1513.0 | 15.13 | 57.9 | 314.7 | 235.1 | 2120.7 |
| heldout-fused-a | EXPERT_SETUP | 1780.4 | 17.80 | 22.2 | 0.0 | 0.0 | 1802.6 |
| heldout-fused-b | M697_REUSE | 2066.4 | 20.66 | 25.3 | 406.0 | 235.1 | 2732.8 |
| heldout-fused-b | LIBXSMM_OR_OPENBLAS | 2451.5 | 24.51 | 67.3 | 0.0 | 0.0 | 2518.8 |

## Seed history

The decision seed is 459839259 because it was the seed of the first completed run. Only the confirmation and related bugs were fixed before rerunning that same seed.

| Seed | Freeze commit | What happened |
|---|---|---|
| 835147231 | `ca5e8cce` | Crashed right after A/A on the Optuna engine call signature, before any arm results. Fixed and re-frozen in `74779677`. |
| 910718528 | `74779677` | Crashed right after A/A because the Optuna engine context lacked `history: []`, before any arm results. Fixed and re-frozen in `761eb513`. |
| 262400540 | `761eb513` | Crashed right after A/A on incorrect `OPTUNA_LEVER_PARITY` arguments, before any arm results. Fixed and re-frozen in `4e0fcb68`. |
| 459839259 | `4e0fcb68` | Completed and sealed a receipt reporting `INCONCLUSIVE` (0/4) for both primary and strict comparisons: SHA-256 `3140b7a9cf03597ed8697b13536d93f1d4d60a164bc09787b1595260329a07e7`. The confirmation function read a nonexistent field, `cmp.deltaPctCi`, which forced every verdict. The untracked receipt was then deleted and the fix was committed in `85c0a222`, which also excluded this seed. |
| 262437587 | `85c0a222` | New seed drawn after the completed result had been observed. The run was killed early before any arm results, because changing seeds at that point would be seed-shopping. Drawn and abandoned; permanently excluded. |
| 459839259 (rerun) | `81d48c84` | Final freeze at 2026-12-31 18:32:03 PST. Pre-registered the same seed and history, after a complete dry run on development seed 69700998. Completed and sealed: `MEASURED_NO_WIN` (0/4) primary and strict. |

## Audit of 4e0fcb68..85c0a222

The audit of `git diff 4e0fcb68 85c0a222` found genuine fixes to the confirmation arithmetic and verdicts (aligned with M693), stronger answer checks, type fixes, and the `randomMatrixCandidate` argument, plus the seed-exclusion change, which was reverted. No change altered Shiyan's levers, budgets, pruning thresholds, kernel set, or cost rules. The `randomMatrixCandidate` change does **not** alter which matrix kernels `RANDOM_SEARCH` or `FREE_PORTFOLIO` draw: the third argument is only stored as the `engineId` label, and the sampled genome depends only on the workload and the random number generator. It now records `RANDOM_SEARCH` instead of a numeric loop index.

## Limits

- One seed, one Intel Xeon host (8 CPUs, AVX-512), and four small matrix workloads. M695 used different workloads, so the smaller gaps are not a paired comparison.
- The decision seed had already been observed before this rerun. It was retained deliberately to avoid selecting a new seed after seeing results, but this is not a fresh unseen holdout.
- Timing was noisy: A/A noise floors were 13.29% on gemm-a and 11.44% on fused-b. All four A/A checks passed.
- The separate proxy-versus-full audit is a research measurement and is not billed to any arm or used for selection.
- ECP5 board readiness remains 0/5. The physical board needs a real board. GPU/TPU: NOT_AVAILABLE. Virtual Silicon: SIMULATION_ONLY.

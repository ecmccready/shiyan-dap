# M698 matrix-kernel one-time-cost reduction

**CPU_LIVE. Internal benchmark, not a customer result.**
**Primary: MEASURED_NO_WIN (0/4). Strict, including OPTUNA_LEVER_PARITY: MEASURED_NO_WIN (0/4).** Every one of the four workloads is MEASURED_NO_WIN under all three cost rules.

Costs below cover 100 jobs. Delta is `(Shiyan total / free total − 1)`; a positive delta means `M698_REUSE` costs more. The confirmation CI is a paired 95% bootstrap interval for per-job execution only, excluding one-time costs; negative means Shiyan executes a job more cheaply.

M698 keeps every baseline, strict `OPTUNA_LEVER_PARITY` arm, 100-job horizon, cost rule, answer gate, A/A noise calibration, and clean per-backend binary policy unchanged from M695/M697, and targets Shiyan's one-time cost honestly:
1. Compact pure-GCC-vector AVX-512 microkernels (`hw/m686-intelligence-plane/shiyan_m698_kernels.c`, zero `<immintrin.h>` header parse, shared tail helpers) cutting full host compile time from 841.4 ms (M697) to 562.3 ms (100% measured and billed).
2. FLOP-scaled analytic cost model fitted strictly from the pre-freeze training receipt (`69800101`) plus a one-sided slowness drift guard (>25% slower than predicted), eliminating M697's false flat-search fallbacks when Shiyan ran faster than predicted.
3. Two-stage sequential paired confirmation (Stage 1: 5 consecutive pairs; stops early only when the 95% bootstrap CI is strictly `< -noiseFloorPct` or `> +noiseFloorPct`; otherwise Stage 2 adds 3 pairs up to 8 total), with every executed attempt 100% billed into `verificationCoreMs`.

Freeze commit: `6cb4333f0e75f860740b4fb475607fae601bd0c6`, committed 2026-12-31 20:08:29 PST (`2027-01-01T04:08:29.000Z`).
Held-out seed: `199315609`, drawn strictly after freeze at 2026-12-31 20:08:42 PST (`2027-01-01T04:08:42.184Z`).
Sealed receipt: `src/lib/optimization-intelligence-plane/receipts/m698-heldout-receipt.json`, SHA-256 `40d6174b20f4ba4d71eb73e2d5d9d80556c466de0c72122904976af80d291c9b`.

## Reproduce

Use a quiet machine and a clean checkout of the freeze commit (which does not yet contain the held-out receipt):

```bash
git checkout 6cb4333f0e75f860740b4fb475607fae601bd0c6
PATH="/tmp/m695-py/bin:$PATH" npx tsx --tsconfig ./tsconfig.json scripts/run-m698-heldout.ts --seed 199315609
npx tsx scripts/check-m698-benchmark.ts
```

To verify the committed receipt without rerunning the benchmark:

```bash
npx tsx scripts/check-m698-benchmark.ts
```

Development dry run (non-decision-grade, writes only outside `src/`):

```bash
PATH="/tmp/m695-py/bin:$PATH" npx tsx --tsconfig ./tsconfig.json scripts/run-m698-heldout.ts --dry-run --seed 69800999 --out /tmp/m698-dryrun-69800999-receipt.json
npx tsx scripts/check-m698-benchmark.ts --dry-run --receipt /tmp/m698-dryrun-69800999-receipt.json
```

## One-time cost breakdown: M697 vs M698 (primary amortized rule, core-ms)

Note: M697 (`seed 459839259`) and M698 (`seed 199315609`) draw different random held-out matrix shapes, so this is a cross-round comparison rather than a paired comparison on identical shapes.

| Workload slot | M697 one-time (search + confirm + exp) | M698 one-time (search + confirm + exp) | Change |
|---|---:|---:|---:|
| gemm-a | 427.2 (13.0 + 179.0 + 235.1) | 432.4 (12.8 + 252.1 + 167.5) | +1.2% |
| gemm-b | 629.3 (59.1 + 335.1 + 235.1) | 392.7 (15.5 + 209.7 + 167.5) | -37.6% |
| fused-a | 607.7 (57.9 + 314.7 + 235.1) | 373.4 (11.0 + 194.9 + 167.5) | -38.6% |
| fused-b | 666.4 (25.3 + 406.0 + 235.1) | 475.7 (12.3 + 295.9 + 167.5) | -28.6% |
| **Mean across 4 workloads** | **582.7** | **418.6** | **-28.2%** |

## Results

The strict comparison (adding `OPTUNA_LEVER_PARITY`) produced identical results to the primary free set under every cost rule. `FULLY_CHARGED_INCLUDING_HISTORICAL` equals `FULLY_CHARGED_LIVE` because no historical receipts were admitted into the M698 matrix store.

### PRIMARY_M693_FREE_SET and STRICT_WITH_LEVER_PARITY — AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS

| Workload | M698_REUSE core-ms | Best free arm | Free core-ms | Delta | Confirmation median [95% CI] | Pairs | Confirmation | Verdict |
|---|---:|---|---:|---:|---|---:|---|---|
| heldout-gemm-a (8×6×9, b=6000) | 1734.4 | LIBXSMM_OR_OPENBLAS | 1500.5 | +15.6% | -21.9% [-29.9%, +10.6%] | 8/9 | NO_CLEAR_DIFFERENCE | MEASURED_NO_WIN |
| heldout-gemm-b (13×20×18, b=1500) | 2301.6 | LIBXSMM_OR_OPENBLAS | 1711.3 | +34.5% | +14.1% [+9.4%, +17.7%] | 5/5 | WORSE | MEASURED_NO_WIN |
| heldout-fused-a (7×5×9, b=6000) | 1512.9 | EXPERT_SETUP | 1335.2 | +13.3% | -13.5% [-37.7%, +3.8%] | 8/8 | NO_CLEAR_DIFFERENCE | MEASURED_NO_WIN |
| heldout-fused-b (14×13×16, b=1500) | 1930.7 | LIBXSMM_OR_OPENBLAS | 1470.4 | +31.3% | +5.0% [-26.9%, +14.6%] | 8/10 | NO_CLEAR_DIFFERENCE | MEASURED_NO_WIN |

### PRIMARY_M693_FREE_SET and STRICT_WITH_LEVER_PARITY — FULLY_CHARGED_LIVE (= FULLY_CHARGED_INCLUDING_HISTORICAL)

| Workload | M698_REUSE core-ms | Best free arm | Free core-ms | Delta | Confirmation median [95% CI] | Confirmation | Verdict |
|---|---:|---|---:|---:|---|---|---|
| heldout-gemm-a | 2236.7 | LIBXSMM_OR_OPENBLAS | 1500.5 | +49.1% | -21.9% [-29.9%, +10.6%] | NO_CLEAR_DIFFERENCE | MEASURED_NO_WIN |
| heldout-gemm-b | 2804.0 | LIBXSMM_OR_OPENBLAS | 1711.3 | +63.9% | +14.1% [+9.4%, +17.7%] | WORSE | MEASURED_NO_WIN |
| heldout-fused-a | 2015.3 | EXPERT_SETUP | 1335.2 | +50.9% | -13.5% [-37.7%, +3.8%] | NO_CLEAR_DIFFERENCE | MEASURED_NO_WIN |
| heldout-fused-b | 2433.1 | LIBXSMM_OR_OPENBLAS | 1470.4 | +65.5% | +5.0% [-26.9%, +14.6%] | NO_CLEAR_DIFFERENCE | MEASURED_NO_WIN |

### A/A calibration

| Workload | Shape | OK | Noise floor (%) | Clean pairs / attempts |
|---|---|---|---:|---|
| heldout-gemm-a | 8×6×9, batch 6000 | true | 6.37 | 8/8 |
| heldout-gemm-b | 13×20×18, batch 1500 | true | 5.96 | 8/8 |
| heldout-fused-a | 7×5×9, batch 6000 | true | 4.97 | 8/8 |
| heldout-fused-b | 14×13×16, batch 1500 | true | 5.09 | 8/10 |

## Seed history

| Seed | Freeze commit | Status | Detail |
|---|---|---|---|
| 69800101 | pre-freeze | training | Pre-freeze training experience seed (disjoint from all prior/dev/held-out seeds). |
| 69800998 | pre-freeze | dev dry run | Pre-freeze end-to-end dry run #1 (non-decision-grade, permanently excluded). |
| 69800999 | pre-freeze | dev dry run | Pre-freeze end-to-end dry run #2 (non-decision-grade, permanently excluded). |
| 199315609 | `6cb4333f` | drawn_and_completed | Drawn strictly after freeze `6cb4333f` (`2027-01-01T04:08:29.000Z`) at `2027-01-01T04:08:42.184Z`. Completed and sealed on first run: `MEASURED_NO_WIN` (0/4 primary, 0/4 strict). |

## Limits

- One fresh held-out seed, one Intel Xeon host (8 CPUs, AVX-512), and four small matrix workloads.
- One-time cost dropped 28.2% on average (582.7 -> 418.6 core-ms), with search at 11.0–15.5 ms and amortized experience at 167.5 ms, but confirmation jitter on small workloads still prevented early stopping on 3 of 4 workloads, and `sy_m698_mr4` regressed against OpenBLAS on the medium shapes (`13×20×18` and `14×13×16`).
- Internal benchmark only, not a customer result.
- ECP5 board readiness remains 0/5. The physical board needs a real board. GPU/TPU: NOT_AVAILABLE. Virtual Silicon: SIMULATION_ONLY.

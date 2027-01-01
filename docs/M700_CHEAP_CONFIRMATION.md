# M700 cheaper-confirmation and FMA compute-matrix slice

**CPU_LIVE. Internal benchmark, not a customer result. ECP5 board readiness 0/5. Physical board "needs real board".**

**Primary (N=100, amortized, M693 free set): MEASURED_NO_WIN (0/4). Strict (adding OPTUNA_LEVER_PARITY): MEASURED_NO_WIN (0/4).**

Delta is `(Shiyan total / best free total − 1)`; positive means `M700_REUSE` costs more.

## What was frozen

Freeze commit `a2e61b2fb6437da66dd1bf3bde0b27a394805675`, committed 2026-12-31 23:58:24 PST.
Held-out seed `137541270`, drawn after the freeze at 2026-12-31 23:58:24.836 PST. One seed, completed on the first run, no reruns.
Sealed receipt: `src/lib/optimization-intelligence-plane/receipts/m700-heldout-receipt.json`, receipt seal `eb8b1c94bf983a6bd9143bab454ff4b19d998d4bf5c0f02d646be9509f2e7eae`.

Baselines, the strict lever-parity arm, the 100-job primary horizon, the three cost rules, the answer gate, A/A calibration and the clean per-backend binary policy are unchanged from M698. Experience cost is charged exactly as before (live host profile + kernel compile + training, amortized over the 4 consuming workloads under the primary rule, fully charged under the other two).

Pre-declared levers:
1. Three-stage group-sequential paired confirmation. Looks at 3, 5 and 8 clean pairs with Bonferroni alphas 0.015, 0.015 and 0.020 (sum 0.05). Stops early as BETTER when the stage CI upper bound is below −noiseFloor (at 3 pairs also requires median below −1.5× noiseFloor), as WORSE when the lower bound is above +noiseFloor, or for futility when even the optimistic CI bound cannot pay back the non-confirmation one-time cost plus confirmation spent so far over 100 jobs. Every attempt is billed.
2. Payback gate before confirmation, using Shiyan's own search measurement and a baseline FLOP model fitted only on training seed 70000101. It never reads held-out free-arm timings. If it fires, Shiyan falls back to DEFAULTS with zero confirmation cost and the workload cannot be a win. It did not fire on any workload in the dry run or the held-out run.
3. FMA-enabled AVX-512 microkernels: `shiyan_m700_kernels.c` compiled with `-ffp-contract=fast` (196 vfmadd instructions; M698's `-std=c11` build emitted none).

Secondary reporting only: a 1,000-job customer horizon, declared before the freeze. It never replaces the 100-job primary rule.

## Results, M700_REUSE, 100 jobs

| Workload | Free set | Best free | Shiyan | Free | Delta | Label | Confirmation |
|---|---|---|---:|---:|---:|---|---|
| gemm-a | primary | LIBXSMM_OR_OPENBLAS | 1044.9 | 1104.2 | −5.37% | MEASURED_NO_WIN | BETTER, 3/4 pairs, CI [−32.28, −32.14, −29.83] |
| gemm-a | strict | LIBXSMM_OR_OPENBLAS | 1044.9 | 1104.2 | −5.37% | MEASURED_NO_WIN | same |
| gemm-b | primary = strict | LIBXSMM_OR_OPENBLAS | 1930.1 | 1732.0 | +11.44% | MEASURED_NO_WIN | NO_CLEAR_DIFFERENCE, 8/9, CI [−30.12, −28.43, +8.17] |
| fused-a | primary = strict | EXPERT_SETUP | 1750.7 | 1393.0 | +25.68% | MEASURED_NO_WIN | NO_CLEAR_DIFFERENCE, 8/10, CI [−28.96, −5.65, −2.29] |
| fused-b | primary = strict | LIBXSMM_OR_OPENBLAS | 1716.1 | 1637.0 | +4.83% | MEASURED_NO_WIN | NO_CLEAR_DIFFERENCE, 5/6, futility stop, CI [−21.61, −18.55, +13.22] |

gemm-a is cheaper than the best free arm at 100 jobs and confirmation says BETTER, but the total-cost bootstrap intervals overlap (Shiyan [1043.5, 1045.4], free [1038.1, 1176.5]), so the disjointness requirement fails and the label is MEASURED_NO_WIN.

Fully charged rules at 100 jobs (primary and strict identical): gemm-a +43.98%, gemm-b +42.90%, fused-a +64.80%, fused-b +38.12%.

Secondary 1,000-job horizon, amortized: primary free set 1/4 (gemm-a MEASURED_WIN, −25.55%); strict set 3/4, overall MEASURED_WIN (gemm-a −21.29%, gemm-b −5.60%, fused-b −11.75% vs OPTUNA_LEVER_PARITY; fused-a +6.32%). This is secondary only and is not a primary win.

## One-time cost, amortized primary rule (core-ms)

| Workload | Search | Confirmation | Experience | Per-job Shiyan | Per-job free (confirmation) |
|---|---:|---:|---:|---:|---:|
| gemm-a | 8.7 | 75.6 | 181.6 | 7.79 | 11.48 |
| gemm-b | 14.6 | 306.3 | 181.6 | 14.28 | 18.26 |
| fused-a | 10.4 | 264.7 | 181.6 | 12.94 | 13.79 |
| fused-b | 13.7 | 181.2 | 181.6 | 13.40 | 15.98 |

Experience total: host profile 5.451 + kernel compile 573.196 + training 147.941 = 726.6 core-ms, 181.6 per workload.

A/A passed on all four workloads: noise floors 4.24%, 3.00%, 3.00%, 8.79%.

## Development dry run before the freeze

Dev seed 70000998 (non-decision-grade): primary 0/4, strict 0/4. Deltas +22.18%, +21.07%, +6.84%, +4.70%. Confirmation stopped at 3 pairs on fused-a and 5 pairs on fused-b. The payback gate did not fire. check-m700 passed on the dry-run receipt.

## Fairness notes

- FMA: OpenBLAS 0.3.29 (Cooperlake build) contains AVX-512 FMA instructions, and EXPERT_SETUP and LIBXSMM_OR_OPENBLAS call it. LIBXSMM generates kernels at runtime, so static disassembly cannot show its instruction mix. OPTUNA_LEVER_PARITY searches the same `sy_m700_*` kernels, so it has exactly the same FMA code as Shiyan. The harness `matrix_trial.c` is compiled at −O3 for every backend. The FMA change therefore does not give Shiyan an instruction the free libraries lack, but on the strict set the lever-parity arm shares Shiyan's kernels and its per-job cost.
- Sequential rule: the stages, alphas, stopping conditions and futility rule were committed in the freeze commit before the seed was drawn.
- Limits: one held-out seed, one host, internal benchmark. Confirmation CIs are wide because paired core-ms on these short jobs is noisy, and the total-cost intervals overlap on every workload at 100 jobs.

## Reproduce

```bash
git checkout a2e61b2fb6437da66dd1bf3bde0b27a394805675
PATH="/tmp/m695-py/bin:$PATH" npx tsx --tsconfig ./tsconfig.json scripts/run-m700-heldout.ts --seed 137541270
npx tsx scripts/check-m700-benchmark.ts
```

Verify the committed receipt without rerunning:

```bash
npx tsx scripts/check-m700-benchmark.ts
```

Development dry run:

```bash
PATH="/tmp/m695-py/bin:$PATH" npx tsx --tsconfig ./tsconfig.json scripts/run-m700-heldout.ts --dry-run --seed 70000998 --out /tmp/m700-dryrun-70000998-receipt.json
npx tsx scripts/check-m700-benchmark.ts --dry-run --receipt /tmp/m700-dryrun-70000998-receipt.json
```

# M701 lower experience cost and fused-kernel matrix slice

**CPU_LIVE. Internal benchmark, not a customer result. ECP5 board readiness 0/5. Physical board "needs real board".**

Primary (N=100, amortized, M693 free set): **MEASURED_NO_WIN (2/4)**. Strict (adding OPTUNA_LEVER_PARITY): **MEASURED_NO_WIN (2/4)**. Secondary 1,000-job horizon: **MEASURED_NO_WIN (2/4)** on the primary free set and **MEASURED_NO_WIN (1/4)** on the strict set. An overall win requires at least 70% of workloads.

Sign convention: delta = (Shiyan total − best free total) / best free total. Negative means M701_REUSE is cheaper; positive means it costs more. All costs are core-ms.

## Freeze and seed history

- Branch `feat/m701-matrix-win`, created in a fresh clone from `origin/feat/m700-cheap-confirmation` at `7fa1bdf6`, because PR #715 (M700) was unmerged. That branch already contained the then-current `origin/main`.
- Freeze commit `d7069945d8c8abea406b9335f4630b6fa0017c00`, committed 2027-01-01 1:24:37 AM PST (2027-01-01T09:24:37Z).
- Training seed 70100101. Development dry-run seed 70100998.
- Held-out seed **738558272**, drawn once at 2027-01-01 1:24:45.550 AM PST (2027-01-01T09:24:45.550Z), after the freeze. Status `drawn_and_completed`. No crash, no rerun, no redraw, and no tuning after the held-out run.
- Protocol SHA-256 `979cd1329f3652f02b1cc98efcc6e51b1ce86dbd00234fa08d7e2e56a0319cad`.
- Held-out receipt: `src/lib/optimization-intelligence-plane/receipts/m701-heldout-receipt.json`, seal `7ac49ed5154c4749bd764c7208962f78beaf5ec862d642f25732f16b3f70b55e`.
- Host: Intel Xeon, 8 CPUs, AVX-512, OpenBLAS 0.3.29, LIBXSMM 1.17, Optuna 4.6.0.

## What was frozen

Same M693 free set, strict OPTUNA_LEVER_PARITY arm, 100-job primary horizon and three full-cost rules as M700. The 1,000-job horizon was pre-declared as secondary only.

1. **Less experience work.** The compact MR=4 AVX-512 kernel set reduced kernel compilation from 573.196 to 433.017 core-ms. Training used two workloads (gemm small and fused medium) with cross-family reuse of tile geometry, reducing training from 147.941 to 70.798 core-ms. Host profiling went from 5.451 to 5.084 core-ms. The accounting formula did not change.
2. **Symmetric paired intervals.** One symmetric warmup pair runs before confirmation. Both sides are billed, and the warmup is excluded from the statistical pairs. Free arms that execute the same binary and backend as a confirmed baseline share that baseline's paired median. If a different backend becomes the cheapest free arm at 100 jobs, Shiyan also confirms against it and pays for that confirmation.
3. **Fused and tail kernels.** Fused kernels preload the bias into the accumulators, eliminating the separate bias addition before ReLU. The 2-row and 1-row tail tiles are K-unrolled. OPTUNA_LEVER_PARITY has the same `sy_m701_*` kernels.
4. The payback gate and three-stage sequential confirmation were retained: looks at 3, 5 and 8 clean pairs, alphas 0.015, 0.015 and 0.020. The payback gate passed on all four held-out workloads.

A workload win requires confirmation BETTER (with an allowance for NO_CLEAR_DIFFERENCE against search baselines), a saving of at least max(3%, A/A noise floor), all answer checks passing, and the Shiyan total-cost interval entirely below the free one.

## Experience accounting

Live experience = 5.084 host profiling + 433.017 kernel compilation + 70.798 training = **508.899 core-ms**, down from M700's 726.588.

- `AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS`: 508.899 / 4 = **127.22475 core-ms** per workload. Summed over the four workloads, this is the full 508.899.
- `FULLY_CHARGED_LIVE` charges the entire 508.899 to every workload, as for a single workload or customer that carries the whole build cost.
- `FULLY_CHARGED_INCLUDING_HISTORICAL` is the same 508.899 because no historical entries were admitted into the M701 store.

This is the same implementation as M697, M698 and M700, and the same principle as M695 (introduced there for mixed matrix and LLM workloads) and M699. M693 itself had zero offline experience-build cost and billed each live cost directly to its workload. The M701 protocol JSON, committed in the freeze, names all three rules; the arithmetic is in `experienceCharge()` in `scripts/run-m701-heldout.ts`, committed in the same freeze. The protocol JSON does not spell out the division by four in prose. Amortization assumes one group of four workloads consumes the experience; a customer with only one workload should be compared using the fully charged rules.

## Results, M701_REUSE

### 100 jobs — AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS

| Workload | Shape (m×n×k, batch) | Shiyan [CI] | Best free [CI] | Delta | Shiyan upper < free lower | Label |
|---|---|---:|---:|---:|---|---|
| gemm-a | 5×5×6, 6000 | 1066.9 [1066.5, 1067.6] | EXPERT_SETUP 1169.1 [1168.6, 1169.8] | −8.74% | yes | MEASURED_WIN |
| gemm-b | 19×14×16, 1500 | 1803.8 [1803.2, 1804.3] | EXPERT_SETUP 1625.8 [1624.8, 1626.1] | +10.95% | no | MEASURED_NO_WIN |
| fused-a | 8×6×8, 6000 | 1508.5 [1507.9, 1509.8] | EXPERT_SETUP 1602.2 [1601.8, 1603.0] | −5.85% | yes | MEASURED_WIN |
| fused-b | 13×16×18, 1500 | 2073.5 [2073.1, 2074.6] | DEFAULTS 1522.2 [1521.8, 1522.8] | +36.21% | no | MEASURED_NO_WIN |

Strict lever-parity results for this rule are identical to the primary free-set results above.

### 100 jobs — FULLY_CHARGED_LIVE

| Workload | Shape (m×n×k, batch) | Shiyan [CI] | Best free [CI] | Delta | Shiyan upper < free lower | Label |
|---|---|---:|---:|---:|---|---|
| gemm-a | 5×5×6, 6000 | 1448.6 [1448.2, 1449.3] | EXPERT_SETUP 1169.1 [1168.6, 1169.8] | +23.90% | no | MEASURED_NO_WIN |
| gemm-b | 19×14×16, 1500 | 2185.5 [2184.8, 2186.0] | EXPERT_SETUP 1625.8 [1624.8, 1626.1] | +34.43% | no | MEASURED_NO_WIN |
| fused-a | 8×6×8, 6000 | 1890.1 [1889.6, 1891.5] | EXPERT_SETUP 1602.2 [1601.8, 1603.0] | +17.97% | no | MEASURED_NO_WIN |
| fused-b | 13×16×18, 1500 | 2455.2 [2454.7, 2456.2] | DEFAULTS 1522.2 [1521.8, 1522.8] | +61.29% | no | MEASURED_NO_WIN |

Strict lever-parity results for this rule are identical to the primary free-set results above.

### 100 jobs — FULLY_CHARGED_INCLUDING_HISTORICAL

| Workload | Shape (m×n×k, batch) | Shiyan [CI] | Best free [CI] | Delta | Shiyan upper < free lower | Label |
|---|---|---:|---:|---:|---|---|
| gemm-a | 5×5×6, 6000 | 1448.6 [1448.2, 1449.3] | EXPERT_SETUP 1169.1 [1168.6, 1169.8] | +23.90% | no | MEASURED_NO_WIN |
| gemm-b | 19×14×16, 1500 | 2185.5 [2184.8, 2186.0] | EXPERT_SETUP 1625.8 [1624.8, 1626.1] | +34.43% | no | MEASURED_NO_WIN |
| fused-a | 8×6×8, 6000 | 1890.1 [1889.6, 1891.5] | EXPERT_SETUP 1602.2 [1601.8, 1603.0] | +17.97% | no | MEASURED_NO_WIN |
| fused-b | 13×16×18, 1500 | 2455.2 [2454.7, 2456.2] | DEFAULTS 1522.2 [1521.8, 1522.8] | +61.29% | no | MEASURED_NO_WIN |

Strict lever-parity results for this rule are identical to the primary free-set results above.


## Secondary 1,000-job horizon

### 1,000 jobs — PRIMARY_M693_FREE_SET — AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS

| Workload | Shiyan | Best free | Delta | Label |
|---|---:|---:|---:|---|
| gemm-a | 7841.0 | EXPERT_SETUP 11600.8 | −32.41% | MEASURED_WIN |
| gemm-b | 14367.8 | EXPERT_SETUP 16119.3 | −10.87% | MEASURED_NO_WIN |
| fused-a | 11697.6 | EXPERT_SETUP 15891.7 | −26.39% | MEASURED_WIN |
| fused-b | 14445.6 | DEFAULTS 15083.1 | −4.23% | MEASURED_NO_WIN |

### 1,000 jobs — PRIMARY_M693_FREE_SET — FULLY_CHARGED_LIVE

| Workload | Shiyan | Best free | Delta | Label |
|---|---:|---:|---:|---|
| gemm-a | 8222.7 | EXPERT_SETUP 11600.8 | −29.12% | MEASURED_WIN |
| gemm-b | 14749.5 | EXPERT_SETUP 16119.3 | −8.50% | MEASURED_NO_WIN |
| fused-a | 12079.3 | EXPERT_SETUP 15891.7 | −23.99% | MEASURED_WIN |
| fused-b | 14827.3 | DEFAULTS 15083.1 | −1.70% | MEASURED_NO_WIN |

### 1,000 jobs — STRICT_WITH_LEVER_PARITY — AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS

| Workload | Shiyan | Best free | Delta | Label |
|---|---:|---:|---:|---|
| gemm-a | 7841.0 | OPTUNA_LEVER_PARITY 8841.5 | −11.32% | MEASURED_WIN |
| gemm-b | 14367.8 | OPTUNA_LEVER_PARITY 14272.2 | +0.67% | MEASURED_NO_WIN |
| fused-a | 11697.6 | OPTUNA_LEVER_PARITY 12324.9 | −5.09% | MEASURED_NO_WIN |
| fused-b | 14445.6 | OPTUNA_LEVER_PARITY 13491.1 | +7.08% | MEASURED_NO_WIN |

### 1,000 jobs — STRICT_WITH_LEVER_PARITY — FULLY_CHARGED_LIVE

| Workload | Shiyan | Best free | Delta | Label |
|---|---:|---:|---:|---|
| gemm-a | 8222.7 | OPTUNA_LEVER_PARITY 8841.5 | −7.00% | MEASURED_WIN |
| gemm-b | 14749.5 | OPTUNA_LEVER_PARITY 14272.2 | +3.34% | MEASURED_NO_WIN |
| fused-a | 12079.3 | OPTUNA_LEVER_PARITY 12324.9 | −1.99% | MEASURED_NO_WIN |
| fused-b | 14827.3 | OPTUNA_LEVER_PARITY 13491.1 | +9.90% | MEASURED_NO_WIN |


`FULLY_CHARGED_INCLUDING_HISTORICAL` equals `FULLY_CHARGED_LIVE` at this horizon as well.

## Confirmation and A/A

All four A/A checks passed. On gemm-a, two A/A pairs were excluded under the existing interference thresholds (CPU pressure and external CPU).

| Workload | A/A noise floor (clean/attempts) | Final confirmation baseline | Verdict | Clean pairs / attempts (stages, alpha) | Paired delta median and stage CI | Shiyan / free core-ms per job |
|---|---|---|---|---|---|---|
| gemm-a | 3.00% (8/10) | EXPERT_SETUP (expert_openblas) | BETTER, BETTER | 3/5 (1, 0.015) | median −35.06%, [−36.53%, −33.25%] | 7.527 / 11.591 |
| gemm-b | 3.67% (8/8) | EXPERT_SETUP (expert_openblas) | NO_CLEAR_DIFFERENCE, FINAL_STAGE | 8/8 (3, 0.02) | median −13.14%, [−32.35%, +8.34%] | 13.960 / 16.104 |
| fused-a | 3.00% (8/8) | LIBXSMM_OR_OPENBLAS (openblas_dgemm) | BETTER, FINAL_STAGE | 8/8 (3, 0.02) | median −27.17%, [−32.05%, −6.61%] | 11.321 / 15.877 |
| fused-b | 15.89% (8/8) | DEFAULTS (defaults_naive) | NO_CLEAR_DIFFERENCE, FUTILITY_CANNOT_PAY_BACK | 5/6 (2, 0.015) | median −5.04%, [−43.33%, −0.23%] | 13.747 / 15.068 |

When a second confirmation ran, the receipt retains only the final confirmation's pair count, CI and warmup. Its verification cost includes both confirmations. Temporary run directories show two confirmations on gemm-a (first DEFAULTS, then EXPERT_SETUP) and on fused-b (first LIBXSMM_OR_OPENBLAS, then DEFAULTS). The split of cost between those confirmations was not stored.

## One-time cost breakdown

| Workload | Search | Separate startup | Experience amortized / full | Confirmation (includes warmup) | One-time amortized | One-time full |
|---|---:|---:|---:|---:|---:|---:|
| gemm-a | 7.47 | 0.00 | 127.22 / 508.90 | 179.52 (15.95 recorded warmup) | 314.21 | 695.89 |
| gemm-b | 13.38 | 0.00 | 127.22 / 508.90 | 267.18 (23.17 recorded warmup) | 407.78 | 789.46 |
| fused-a | 11.54 | 0.00 | 127.22 / 508.90 | 237.58 (20.86 recorded warmup) | 376.34 | 758.01 |
| fused-b | 12.02 | 0.00 | 127.22 / 508.90 | 559.57 (23.25 recorded warmup) | 698.81 | 1080.49 |

One-time cost = median search + confirmation + experience. The runner adds no separate startup charge. Each measured process execution includes its own process startup, which is therefore inside the search, confirmation and per-job measurements.

## Comparison and fairness notes

### fused-a versus M700

M700 fused-a was +25.68% (Shiyan 1750.7 vs EXPERT_SETUP 1393.0). M701 fused-a is −5.85% (1508.5 vs 1602.2).

- The shapes differ because each held-out seed generates new dimensions within the same four workload groups: M700 8×7×5, M701 8×6×8, both with batch 6000. M701 has 37.1% more matrix FLOPs (4.608M vs 3.360M). A larger computation gives a faster kernel more absolute saving per job.
- EXPERT_SETUP used the same `expert_openblas` backend in both runs. The shared `matrix_trial.c`, baseline runtime, workload generator and answer oracle were not changed in M701.
- All 200/200 arm records in each receipt passed their answer checks. The remaining M701 confirmation outputs for fused-a matched OpenBLAS to within 1.33e-15.
- M701 one-time cost fell from 456.7 to 376.3 core-ms: experience 181.6 to 127.2 and confirmation 264.7 to 237.6. Per-job savings rose from 13.790 − 12.940 = 0.850 core-ms to 15.877 − 11.321 = 4.556 core-ms.
- Sensitivity: EXPERT_SETUP's paired confirmation median was 15.877 core-ms, higher than its earlier search median of 14.464. Substituting that earlier median, with Shiyan unchanged, gives 1460.9 for EXPERT_SETUP and would put Shiyan at **+3.25%**. Restoring M700's amortized experience charge to the M701 result gives **−2.45%**, which is cheaper but below the 3% win threshold. These are post-hoc sensitivity calculations, not changes to the frozen result. The flip therefore cannot be attributed solely to the new kernel.
- fused-a confirmation was against LIBXSMM_OR_OPENBLAS (`openblas_dgemm`), which executes the same OpenBLAS binary and backend as EXPERT_SETUP.

### fused-b

Shiyan executed faster per job during the final confirmation (13.747 vs 15.068 core-ms for DEFAULTS), saving 132.1 core-ms over 100 jobs. That did not recover its one-time cost of 698.8. The median paired saving was only 5.04%, while the A/A noise floor set a 15.89% threshold. The high noise floor made a BETTER verdict harder to reach. Confirmation stopped for futility after 5 clean pairs (6 attempts) of the final comparison, and both confirmations were billed. The payback gate had allowed confirmation because its search-time measurement projected a 571.4 core-ms saving.

### Secondary 1,000-job strict result

At 100 jobs, OPTUNA_LEVER_PARITY's search cost keeps it behind EXPERT_SETUP on fused-a (parity search 1287.0 core-ms; 2390.8 total at 100 jobs). At 1,000 jobs that search cost is spread out, and parity becomes the best strict free arm for fused-a: 12324.9 core-ms, compared with Shiyan's 11697.6. Parity actually executes slightly faster (11.038 vs 11.321 core-ms per job). Shiyan remains 5.09% cheaper only because its one-time cost is lower. The reconstructed 1,000-job intervals overlap: Shiyan [11697.1, 11699.0], parity [12154.8, 12565.5]. Therefore fused-a is not a strict win at 1,000 jobs. Only gemm-a remains a strict win there.

### Other limits

- The total-cost bootstrap intervals resample the five search records while holding the confirmed execution median fixed. They are consequently very narrow (around 1–3 core-ms at 100 jobs for paired arms) and do not include the wider execution variance shown by the confirmation CIs. The `disjointIntervals=false` field means only that Shiyan's upper bound is not below the free arm's lower bound; a losing workload can have non-overlapping intervals in the opposite direction.
- The runner performs at most one additional confirmation, based on the 100-job best free arm.
- M701_FLAT, which does not use the experience store, also won gemm-a and fused-a. At 100 jobs its costs were 1065.3 on gemm-a and 1511.1 on fused-a, essentially the same as M701_REUSE. The wins therefore do not demonstrate a distinct benefit from stored experience; they mostly reflect the custom kernels and their selection.
- One held-out seed, one CPU host, four synthetic workloads. No customer savings were measured.

## Development dry run before the freeze

Dev seed 70100998, non-decision-grade. The dry-run checker passed. Primary and strict were both 1/4 at 100 jobs: gemm-b (20×19×16) cost 1876.4 vs 2304.7, −18.58%, with disjoint intervals and BETTER after 3/3 pairs. The others were gemm-a +13.87% (NO_CLEAR_DIFFERENCE, 8/10), fused-a +32.98% (futility stop, 3/3), and fused-b +10.86% (NO_CLEAR_DIFFERENCE, 8/8). The payback gate and sequential confirmation were retained.

## Reproduce

Verify the committed receipt without rerunning:

```bash
npx tsx scripts/check-m701-benchmark.ts
NODE_OPTIONS="--max-old-space-size=4096" npx tsc --noEmit
npx eslint src/lib/optimization-intelligence-plane/m701-protocol.ts src/lib/optimization-intelligence-plane/m701-levers.ts src/lib/optimization-intelligence-plane/m701-engine.ts scripts/freeze-m701-protocol.ts scripts/build-m701-experience.ts scripts/run-m701-heldout.ts scripts/check-m701-benchmark.ts
```

To reproduce the measurement, use a separate clean checkout so the sealed receipt is preserved, and avoid concurrent CPU work during timing:

```bash
git worktree add --detach /tmp/m701-reproduce d7069945d8c8abea406b9335f4630b6fa0017c00
cd /tmp/m701-reproduce
npm ci
PATH="/tmp/m695-py/bin:$PATH" npx tsx --tsconfig ./tsconfig.json scripts/run-m701-heldout.ts --seed 738558272
npx tsx scripts/check-m701-benchmark.ts
```

The runner builds the per-backend binaries with `hw/m686-intelligence-plane/build-m701.sh` if they are absent. Rebuilding experience would change the training receipt and is not part of reproducing this run.

Development dry run:

```bash
PATH="/tmp/m695-py/bin:$PATH" npx tsx --tsconfig ./tsconfig.json scripts/run-m701-heldout.ts --dry-run --seed 70100998 --out /tmp/m701-dryrun-70100998-receipt.json
npx tsx scripts/check-m701-benchmark.ts --dry-run --receipt /tmp/m701-dryrun-70100998-receipt.json
```

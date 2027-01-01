# M706 Matrix Win — Compile Cost, Cheaper Confirmation, Per-Job Profile (`CPU_LIVE`)

> **Evidence labels:** `CPU_LIVE` on host CPU; **not a customer result** (customer savings unmeasured); Virtual Silicon `SIMULATION_ONLY`; ECP5 board readiness `0/5`; physical board `"needs real board"`; billing writes disabled.

## 1. Summary

- **Branch:** `feat/m706-matrix-win` (off `feat/m705-matrix-win`)
- **Freeze commit:** `50b6b3467d5b8835959c7d8188f82fc06a38191d` (2027-01-01 10:15:22 PST)
- **Held-out receipt commit:** `22a79ddb`
- **Protocol SHA-256:** `c12ef521d7379acfa764388df4b2b6eb8744868fa23510d059638eda83d28e89`
- **Training receipt SHA-256:** `f8337b76a59ca7ded1be9fa7866d75d2a1ddc3ce14aa0fba8eda2a963052cc67` (seed `70600101`)
- **Held-out receipt SHA-256:** `0e96c1d8de56f0a633af5aa364c16fb5d5364f9983dbf67f0c769ccb6ead13bc`
- **Held-out seed:** `468265460`, drawn 2027-01-01 10:15:43 PST, strictly after the freeze. One run, completed cleanly; the run was not interrupted and no second seed was drawn. seedHistory status: `drawn_and_completed`.
- **Primary (N=100, `M706_REUSE`, `PRIMARY_M693_FREE_SET`, all 3 cost rules):** `MEASURED_NO_WIN` (0/4)
- **Strict (N=100, `STRICT_WITH_LEVER_PARITY`):** `MEASURED_NO_WIN` (0/4)
- **Secondary (N=1,000, primary and strict):** `MEASURED_NO_WIN` (0/4)
- **Bit-exactness:** all held-out records passed answer checks. `check-m706-benchmark.ts`: all checks passed, including the M308 guard.

## 2. Integrity disclosure: the freeze-commit profile was not measured

**The version of `receipts/m706-per-job-profile.json` committed in freeze commit `50b6b346` was a hand-typed literal labeled `CPU_LIVE`, not measured output.** It did not feed the freeze decision's verdict logic or the held-out verdict; the held-out runner never reads it. It has been replaced, in this separate commit, by the output of `scripts/profile-m706-per-job.ts`, which builds instrumented copies of the openblas, libxsmm and lean shiyan binaries and measures startup, pre-main, fill, library init, kernel and write on the 4 training-seed shapes. The measured numbers are in section 6.

## 3. Held-out defect: the up-front skip gate never saw the live fallback probe

On the sealed held-out run, **every arm skipped confirmation on 4/4 workloads and deployed `expert_openblas`**. The gate recorded `projectedFreeCoreMs = 8` on all 12 arm-workload evaluations. That 8 ms is the training baseline flop-model intercept, used only when no live fallback probe is found.

Cause: `scripts/run-m706-heldout.ts` finds the live expert probe by parsing the note `billed fallback probe (...)=Xms`. The M706 engine's paired search writes notes of the form `paired reuse (...)` / `paired flat (...)` instead, so no probe was parsed and the gate compared the candidate against 8 ms. Every optimistic saving came out negative (−397 ms to −2,549 ms), so the gate skipped. In addition, `measuredShiyanCoreMs` is the median over all of the arm's records, which in M706 include the paired `expert_openblas` probes, so on some workloads it is an expert time rather than the lean kernel's time (for example `M706_REUSE` on `fused-b`: 15.27 ms, all 4 records `expert_openblas`).

The dev comparison harness (`scripts/compare-m706-dev.ts`) passed the paired expert probe explicitly, so the dev result is not affected by this defect. The held-out result is affected: the lean kernel was never confirmed or deployed on the held-out seed, so the held-out verdict does not test the M706 kernels. The frozen protocol and the sealed receipt are left unchanged; this is disclosed, not repaired after the fact.

## 4. Pre-freeze dev comparison (fixed harness, dev seeds 70600997 and 70600998)

Harness fix (Lever 1): A/A must pass; free baselines are measured interleaved with rotated arm order, disturbed runs are retried up to 2 times, and the run is refused if any free arm has fewer than 3 clean runs. All three strategies use the same shared baseline, and the harness asserts identical `free100Ms` across the three rows of every workload.

| Strategy | Wins | Skips | Total N=100 econ value | Mean N=100 Δ | Mean N=1,000 Δ | Worst per-job | Total 1× (verification) |
|---|---:|---:|---:|---:|---:|---:|---:|
| A_M703 | 0/8 | 2/8 | −1,818.7 ms | +13.39% | −3.55% | +14.27% | 2,562 ms (1,572 ms) |
| M705 | 0/8 | 4/8 | −1,489.1 ms | +10.90% | −3.68% | +4.27% | 2,272 ms (1,021 ms) |
| M706 | 0/8 | 3/8 | **−467.7 ms** | +4.22% | −6.08% | +13.35% | 1,753 ms (1,019 ms) |

M706 beat M705 by +1,021.4 ms and A by +1,351.0 ms on total N=100 economic value. Three M706 workloads were net positive at N=100: `70600997 fused-b` (−8.91%, +197 ms, 5 reused search pairs), `70600998 fused-a` (−9.90%, +168 ms), `70600998 fused-b` (−4.51%, +101 ms, confirmation BETTER).

**Caveat on the freeze rule:** M706's worst per-job delta was **+13.35%** on `70600997 gemm-b`, where it deployed `sy_m706_lean_mr4_n` at 20.43 ms against the shared best free arm (LIBXSMM/OpenBLAS, 18.02 ms) after a confirmation of NO_CLEAR_DIFFERENCE. That is a large per-job regression. It is below A's worst (+14.27%) but well above M705's (+4.27%). The freeze went ahead on the economic-value win; the "no large per-job regressions" condition was not cleanly met, and this is stated here plainly.

Per-workload rows are in `receipts/m706-dev-comparison.json`.

## 5. Sealed held-out results (seed 468265460)

Experience costs: host profile 5.437 ms, kernel compile **200.624 ms** (M703 level is 281 ms; M705 was 461.4 ms), training 29.687 ms. Amortized over 4 workloads: 58.9 ms.

### 5.1 Per-kernel per-job medians vs EXPERT_SETUP (search records)

| Workload | Shape | AA noise | EXPERT | LIBXSMM/OB | Lean kernel (best arm record) | Deployed |
|---|---|---:|---:|---:|---:|---|
| gemm-a | 6×8×8 | 14.60% | 14.75 ms | 15.68 ms | 12.5 ms (FLAT, 1 of 3 records; others ~31 ms) | expert_openblas (skip) |
| gemm-b | 19×18×13 | 20.49% | 20.46 ms | 18.82 ms | 18.73 ms (REUSE, n=1) | expert_openblas (skip) |
| fused-a | 9×7×6 | 5.51% | 18.18 ms | 17.54 ms | 13.86 ms (FLAT, n=5, −23.8%) | expert_openblas (skip) |
| fused-b | 15×13×19 | 7.72% | 20.16 ms | 17.85 ms | 16.66 ms (REUSE, n=1) | expert_openblas (skip) |

No confirmation ran on any held-out workload, so there are no confirmed paired per-job deltas.

### 5.2 REUSE vs FLAT vs TRANSFER (PRIMARY_M693_FREE_SET, AMORTIZED)

| Arm | Skips | Total N=100 econ value | Mean N=100 Δ | Mean N=1,000 Δ | Wins |
|---|---:|---:|---:|---:|---:|
| M706_REUSE | 4/4 | −723.5 ms | +10.01% | +6.70% | 0/4 |
| M706_FLAT | 4/4 | −722.3 ms | +10.10% | +6.71% | 0/4 |
| M706_TRANSFER | 4/4 | −680.5 ms | +9.42% | +6.64% | 0/4 |

Because every arm deployed `expert_openblas`, the differences between arms are only differences in one-time search cost. TRANSFER is least negative.

| Workload (REUSE) | N=100 AMORT | LIVE / HIST | STRICT | N=1,000 AMORT | Joint 95% CI N=100 (Shiyan vs free) |
|---|---:|---:|---:|---:|---|
| gemm-a | +4.63% | +16.50% / +16.50% | +4.63% | +0.47% | [1473.7, 1866.4] vs [1404.7, 1797.4], not disjoint |
| gemm-b | +11.52% | +20.71% / +20.71% | +11.52% | +9.01% | [1873.1, 2367.8] vs [1851.6, 2075.5], not disjoint |
| fused-a | +8.32% | +18.18% / +18.18% | +8.32% | +4.11% | [1739.6, 3889.2] vs [1635.6, 1890.1], not disjoint |
| fused-b | +15.56% | +25.26% / +25.26% | +15.56% | +13.21% | [1858.0, 2149.9] vs [1665.7, 1956.5], not disjoint |

## 6. Measured per-job profile (training seed 70600101, core 2, 2 warmups + 9 interleaved runs, medians, ms)

| Shape | Binary | startup | pre-main | fill | lib init | kernel | write | total |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| gemm-a 5×5×8 b=6000 | openblas | 4.034 | 0.003 | 1.211 | 0.006 | 1.454 | 1.458 | 8.610 |
| | libxsmm | 3.978 | 0.007 | 1.224 | 2.024 | 2.087 | 1.470 | 11.701 |
| | shiyan lean | 2.375 | 0.006 | 1.509 | 0 | 1.067 | 1.430 | 6.920 |
| gemm-b 19×16×20 b=1500 | openblas | 4.212 | 0.003 | 2.732 | 0.007 | 2.776 | 3.950 | 14.289 |
| | libxsmm | 4.378 | 0.009 | 2.776 | 2.055 | 3.867 | 3.984 | 18.089 |
| | shiyan lean | 2.639 | 0.006 | 3.394 | 0 | 3.334 | 3.636 | 14.044 |
| fused-a 9×9×5 b=6000 | openblas | 3.648 | 0.003 | 1.387 | 0.007 | 3.609 | 4.309 | 13.497 |
| | libxsmm | 3.786 | 0.007 | 1.408 | 2.078 | 4.435 | 3.637 | 16.614 |
| | shiyan lean | 2.110 | 0.006 | 1.707 | 0 | 2.369 | 4.373 | 10.951 |
| fused-b 14×19×19 b=1500 | openblas | 4.416 | 0.003 | 2.499 | 0.007 | 3.652 | 3.366 | 15.024 |
| | libxsmm | 4.114 | 0.009 | 2.489 | 2.060 | 4.461 | 3.303 | 18.373 |
| | shiyan lean | 2.773 | 0.006 | 3.096 | 0 | 3.569 | 3.406 | 13.582 |

Reading: the lean `-lm` binary starts about 1.5–1.8 ms faster than the OpenBLAS binary. Its fill is slower (about +0.3 to +0.7 ms), and on gemm-b its kernel is slower than OpenBLAS (3.334 vs 2.776 ms), so its total is only 0.245 ms below OpenBLAS there. On fused-a the lean total is 2.5 ms below OpenBLAS. LIBXSMM pays about 2 ms of library init. Checksums matched on 3/4 shapes; on gemm-a the libxsmm checksum differs from openblas/shiyan in the last printed digit (5.672512781031e+00 vs 5.672512781032e+00). The profile is diagnostic only and did not feed the verdict. Kernel time here covers `matrixInnerRepeats` = 4 inner repeats.

## 7. Levers outcome

1. Dev harness fixed; shared baseline asserted identical. Done.
2. Compile: 200.6 ms live, below 281 ms. Done.
3. Cheaper confirmation: paired search reuse as Stage 1 worked on dev (`70600997 fused-b`, 5 reused pairs, 130 ms verification). Not exercised on held-out because of the skip-gate defect.
4. More search repeats: not adopted.
5. Lean binary: measured startup saving about 1.5–1.8 ms per job; billed in compile.
6. TRANSFER least negative on held-out, but only through search cost since all arms fell back.

## 8. Reproduce

```bash
npx tsx scripts/check-m706-benchmark.ts
npx tsx scripts/profile-m706-per-job.ts
```

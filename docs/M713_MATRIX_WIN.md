# M713 — Lean Engine + Symmetric Probe + Best-Free Fallback (Sealed Held-Out Evaluation)

## 1. Architecture & Calibration Reuse
- **Stack:** M711's lean kernels (`matrix_trial_shiyan_m711`, `73.1 ms` amortized experience, zero M712 archive build overhead on the billed path) + M712's `bestFreeCandidate` fallback (probes against and falls back to the actual fastest measured free arm, including `DEFAULTS` and `LIBXSMM_OR_OPENBLAS`) + symmetric `waitForQuiet: false` on both halves of the paired search probe (`runM713SymmetricPairedSearchProbe`, verified by regression test in `scripts/check-m713-one-path.ts`).
- **Verified-Experience Store:** Retains all `8` prior sealed receipts (M699–M707) plus M712's verified archive & `4` discarded merges (`m712-archive-receipt.json`, SHA-256 `3efae3a8a7abebf66ca6a520efca4630554c348870d59ba8c90f53dc6ab8eb97`) at `0 ms` extra billed cost.
- **Calibration Status (Protocol v2.1 Reused):**
  - `src/lib/optimization-intelligence-plane/m711-engine.ts` is **byte-identical** (SHA-256 `3c89518ec4b1b8d0d33a1bb1577c970fc2040a634f80bfa69f60b908be4b27c9`).
  - Reused M711 calibration receipt `m711-v21-aa-calibration.json` (SHA-256 `3ca6ed94f023bfe1fecd72a0e22807d8896bea6dd67efccab55e6c9823628812`): **`2/48` (4.17% <= 5%, Clopper-Pearson 95% upper bound 12.54%)**, `SHIYAN_VS_SHIYAN`: **`0/24` (0.00% <= 5%)**, 0 inconclusive, 48/48 answer checks PASS.
  - **Explicit Statement on `waitForQuiet` Fix:** Fixing the asymmetric `waitForQuiet` in `runM713SymmetricPairedSearchProbe` touches **only the search probe** (`m713-decision-core.ts`), **NOT** the calibrated Protocol v2.1 measurement engine (`measureM711InterleavedPairs` + `exactWilcoxonHodgesLehmannCiV21` in byte-identical `m711-engine.ts`). Therefore, the calibrated v2.1 measurement path is completely unchanged and M711's calibration is validly reused without rerunning A/A.

## 2. Pre-Freeze Dev Comparison (Attempt 1, Fresh Seeds `71300997` & `71300998`, 8 Workloads)
Receipt: `src/lib/optimization-intelligence-plane/receipts/m713-dev-comparison.json` (SHA-256 `98baed29a9c94cefc4e36ac352a8aec0cb741343d832bad0f1249815e7eb7458`).
Identical shared free baseline per workload across all 5 strategies. **Freeze Gate: PASS** (`{"v21N100WinsPass":true,"worstPerJobPass":true,"beatsM706AsIntendedPass":true,"sharedBaselineIdenticalPass":true,"calibrationReusedPass":true,"allAnswersPass":true}`).

### 5-Strategy Summary
| Strategy | v2.1 N=100 | v1 N=100 | v2.1 N=1,000 | v1 N=1,000 | Paired/Legacy Econ@100 | Worst Per-Job | Mean 1x Cost |
|---|---:|---:|---:|---:|---:|---:|---:|
| M705 | 0/8 | 0/8 | 0/8 | 0/8 | -1428.9 ms | +10.6% | 154.5 ms |
| M706_AS_INTENDED | 0/8 | 0/8 | 2/8 | 0/8 | -978.5 ms | +6.32% | 241.7 ms |
| M711 | 2/8 | 2/8 | 3/8 | 3/8 | 94.7 ms | 0% | 145.3 ms |
| M712 | 1/8 | 1/8 | 4/8 | 2/8 | -298.4 ms | 0% | 194.8 ms |
| **M713** | **5/8** | **3/8** | **5/8** | **4/8** | **+373.4 ms** | **0%** | **135.6 ms** |

### M713 Per-Workload Dev Table
| Seed | Workload | Shape | Best Free Arm | Action | 1x Cost | Per-Job | v2.1 Z100 | v2.1 CI100 | Guard100 | v2.1@100 | v1@100 | v2.1@1k | v1@1k |
|---:|---|---|---|---|---:|---:|---:|---|---:|---|---|---|---|
| 71300997 | heldout-gemm-71300997-a | 5x7x9 | LIBXSMM_OR_OPENBLAS (14.58 ms) | DIRECT_DEPLOY | 94.7 ms | -40.86% | 150.4 ms | [113.8, 211.9] | 103.4 ms | WIN | WIN | WIN | WIN |
| 71300997 | heldout-gemm-71300997-b | 14x20x18 | LIBXSMM_OR_OPENBLAS (18.41 ms) | REG_GUARD_BEST_FREE | 406.8 ms | +0% | -382.4 ms | [-441.9, -310.1] | 172.6 ms | NO | NO | NO | NO |
| 71300997 | heldout-fused-71300997-a | 5x5x6 | DEFAULTS (11.2 ms) | DIRECT_DEPLOY | 90.8 ms | -29.16% | 220 ms | [172.5, 292.1] | 43.9 ms | WIN | WIN | WIN | WIN |
| 71300997 | heldout-fused-71300997-b | 13x18x15 | LIBXSMM_OR_OPENBLAS (16.27 ms) | DIRECT_DEPLOY | 96.8 ms | -42.36% | 193 ms | [155.1, 259.1] | 92.7 ms | WIN | NO | WIN | WIN |
| 71300998 | heldout-gemm-71300998-a | 5x6x7 | LIBXSMM_OR_OPENBLAS (12.36 ms) | SKIP_TO_BEST_FREE | 93.3 ms | +0% | -88.8 ms | [-188.5, -53.9] | 66.4 ms | NO | NO | NO | NO |
| 71300998 | heldout-gemm-71300998-b | 20x18x19 | EXPERT_SETUP (20.92 ms) | SKIP_TO_BEST_FREE | 107.5 ms | +0% | -132.4 ms | [-186, -48.8] | 154.1 ms | NO | NO | NO | NO |
| 71300998 | heldout-fused-71300998-a | 5x9x7 | EXPERT_SETUP (13.98 ms) | DIRECT_DEPLOY | 96.4 ms | -31.47% | 192.5 ms | [137.3, 253.8] | 48.3 ms | WIN | WIN | WIN | WIN |
| 71300998 | heldout-fused-71300998-b | 20x13x13 | EXPERT_SETUP (15.85 ms) | DIRECT_DEPLOY | 98.3 ms | -29.82% | 221.1 ms | [165.7, 266.2] | 96 ms | WIN | NO | WIN | NO |

## 3. Freeze & Sealed Held-Out Result (Seed `71390531`, Drawn Strictly Post-Freeze)
- **Freeze Commit:** `f26838369b989ea845d6701d22b11bce11057349`
- **Frozen Protocol SHA-256:** `3c0573a9fc2c1e43fb340b6984b16778e98df1fd9247e9d2f90e18327e993d41`
- **Sealed Held-Out Receipt:** `src/lib/optimization-intelligence-plane/receipts/m713-sealed-heldout.json` (SHA-256 `2c69b93211612beb33a053867ea9885b03f8680e6b86437649a9a6b2107e3400`)
- **Primary Result:** **`0/4` v2.1 N=100 wins** (`0` inconclusive, `4/4` answer checks PASS), **`1/4` v2.1 N=1,000 wins** (`totalPairedZ1000 = +2581.2 ms`), **`0/4` v1 N=100**, **`1/4` v1 N=1,000**, **`0%` worst per-job regression**, `totalPairedZ100 = -585.3 ms`.
- **Repeat Held-Out:** Not run (per protocol, a second fresh held-out seed is drawn only when primary v2.1 N=100 wins >= 3/4). Zero post-held-out tuning or code changes were performed.

| Workload | Shape | Best Free Arm | Action | 1x Cost | Per-Job | v2.1 Z100 | v2.1 CI100 | Guard100 | v2.1@100 | v1@100 | v2.1 Z1000 | v2.1@1k | v1@1k |
|---|---|---|---|---:|---:|---:|---|---:|---|---|---:|---|---|
| heldout-gemm-71390531-a | 5x9x8 | DEFAULTS (14.29 ms) | SKIP_TO_BEST_FREE | 96.5 ms | +0% | -60.2 ms | [-94, -28.8] | 48.9 ms | NO | NO | 137.7 ms | NO | NO |
| heldout-gemm-71390531-b | 13x15x13 | LIBXSMM_OR_OPENBLAS (13.64 ms) | REG_GUARD_BEST_FREE | 421.3 ms | +0% | -378.4 ms | [-423.6, -306.8] | 64 ms | NO | NO | -274.7 ms | NO | NO |
| heldout-fused-71390531-a | 9x8x8 | LIBXSMM_OR_OPENBLAS (17.36 ms) | DIRECT_DEPLOY | 100.4 ms | -32.55% | 51.8 ms | [12.9, 112.4] | 54.8 ms | NO | NO | 1072.6 ms | WIN | WIN |
| heldout-fused-71390531-b | 15x18x13 | EXPERT_SETUP (16.05 ms) | CONFIRM_AND_DEPLOY | 419.4 ms | -20.01% | -198.5 ms | [-257.3, -138.5] | 150.7 ms | NO | NO | 1645.6 ms | NO | NO |

## 4. Honest Root-Cause Diagnosis for Next Round (M714)
1. **`~320 ms` Confirmation-Stage Tax:** On both `13x15x13` (`REG_GUARD_BEST_FREE`, `1x = 421.3 ms`) and `15x18x13` (`CONFIRM_AND_DEPLOY`, `1x = 419.4 ms`, where the kernel was `-20.01%` faster per job!), entering the multi-pair confirmation stage consumed `~320 ms` of one-time overhead — erasing all N=100 gains (`Z100 = -198.5 ms`).
2. **Tight N=100 Headroom on `9x8x8`:** `DIRECT_DEPLOY` succeeded (`perJob = -32.55%`, `1x = 100.4 ms`, `v21@1k = WIN`), and the 32-pair CI was strictly positive (`[+12.9, +112.4] ms`), missing the `54.8 ms` noise-floor guard only because `73.1 ms` amortized experience + `27.3 ms` search probe consumed `100.4 ms` of the `~152 ms` gross N=100 savings.
3. **Key Takeaway:** M713 proved `0.00%` worst-case regression across all 12 fresh workloads (8 dev + 4 held-out) and strong dev generalization (`5/8` v2.1 wins), while exposing the exact remaining bottleneck for M714: eliminating the `~320 ms` confirmation tax (or raising the direct-deploy / skip boundary so confirmation is never entered unless projected net payback clears `+320 ms`) and reducing per-workload amortized + probe overhead below `~50 ms`.

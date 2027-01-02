# M720: Full-Build-Cost Frontier Test (CPU_LIVE)

CPU_LIVE on this host, not a customer result. Virtual Silicon SIMULATION_ONLY. ECP5 0/5. Physical board: needs real board.

Primary verdict = FULL-BUILD billing (each workload charged its full artifact build cost). Amortized billing (build/100 per class) reported alongside.

## Prebuilt artifacts (training seeds 72000101..72000108, M718 admission rule)

| class | variant | profile | build ms |
|---|---|---|---|
| small_gemm | sy_m720_gemm_fullm_lean | O1_FAST | 73.817 |
| medium_gemm | sy_m720_gemm_mr6_nv23_lean | O2_LEAN | 129.919 |
| fused | sy_m711_lean_fused_f | O2_TRIM | 102.632 |

Total build ms: 306.368 vs M718 368.758 (reduction 62.39 ms, 16.92%).

## GEMM fallback LOSO (training seeds)

| regime | n | positive advantage | M718 deployed | M718 false fallback | M718 false deploy | M720 deployed | M720 false fallback | M720 false deploy |
|---|---|---|---|---|---|---|---|---|
| small_gemm | 8 | 8 | 8 | 0 | 0 | 8 | 0 | 0 |
| medium_gemm | 8 | 8 | 8 | 0 | 0 | 8 | 0 | 0 |

## Dev freeze gate, attempt 1 (full-build primary)

freezeGatePassed: true

| pair | seeds | strategy | full-build wins/8 | amortized wins/8 | gemm full wins | fused full wins | full econ ms | amortized econ ms | worst % |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 72000997/72000998 | M706_AS_INTENDED | 0 | 0 | 0 | 0 | -425.7 | -425.7 | 9.44 |
| 0 | 72000997/72000998 | M718 | 4 | 5 | 2 | 2 | 344.9 | 1339.2 | 0 |
| 0 | 72000997/72000998 | M720 | 6 | 7 | 3 | 3 | 956.8 | 1766.6 | 0 |
| 1 | 72000993/72000994 | M706_AS_INTENDED | 0 | 0 | 0 | 0 | -726.8 | -726.8 | 14.56 |
| 1 | 72000993/72000994 | M718 | 5 | 6 | 2 | 3 | 455.9 | 1450.3 | 0 |
| 1 | 72000993/72000994 | M720 | 6 | 6 | 2 | 4 | 889.6 | 1699.5 | 0 |

Gate checks: {"pair1Min3FullBuildWins":true,"pair2Min3FullBuildWins":true,"worstRegressionLe5Pct":true,"beatsM718FullBuildPairedEcon":true,"zeroInconclusive":true,"allAnswerPasses":true,"identicalSharedBaseline":true,"baselineMismatchCount":0,"calibrationPassed":true}

Full-build paired econ by strategy (16 workloads): {"M706_AS_INTENDED":-1152.5,"M718":800.8,"M720":1846.4}

## Sealed runs

### Primary held-out (seed 72084960)

| workload | regime | action | per-job delta % | full Z [CI] guard | full win | amort Z [CI] | amort win |
|---|---|---|---|---|---|---|---|
| heldout-gemm-72084960-a | small_gemm | DIRECT_DEPLOY | -23.99 | 106.2 [74, 131.6] 52.2 | true | 179.2 [147.1, 204.7] | true |
| heldout-gemm-72084960-b | medium_gemm | DIRECT_DEPLOY | -37.97 | 117.2 [76.3, 152] 46.3 | true | 245.8 [204.9, 280.6] | true |
| heldout-fused-72084960-a | small_fused | SKIP_TO_BEST_FREE | 0 | -94.8 [-126.2, -63.5] 60.3 | false | 6.8 [-24.5, 38.1] | false |
| heldout-fused-72084960-b | medium_fused | DIRECT_DEPLOY | -32.89 | 175.4 [134.3, 213.1] 44.5 | true | 277 [235.9, 314.7] | true |

Summary: full-build 3/4, amortized 3/4, gemm full 2/2, fused full 1/2, worst 0%, full econ 304 ms, FRONTIER_WIN_3_OF_4_FULL_BUILD.

### Repeat held-out (seed 72043576)

| workload | regime | action | per-job delta % | full Z [CI] guard | full win | amort Z [CI] | amort win |
|---|---|---|---|---|---|---|---|
| heldout-gemm-72043576-a | small_gemm | DIRECT_DEPLOY | -45.21 | 155.1 [139.1, 171.7] 40.8 | true | 228.2 [212.1, 244.8] | true |
| heldout-gemm-72043576-b | medium_gemm | DIRECT_DEPLOY | -38.42 | 84.5 [57.3, 194.9] 55.7 | true | 213.1 [185.9, 323.5] | true |
| heldout-fused-72043576-a | small_fused | DIRECT_DEPLOY | -28.01 | 157.4 [115.7, 328.7] 36.1 | true | 259 [217.3, 430.3] | true |
| heldout-fused-72043576-b | medium_fused | DIRECT_DEPLOY | -20.66 | 138.9 [111.6, 166.4] 47.1 | true | 240.6 [213.2, 268] | true |

Summary: full-build 4/4, amortized 4/4, gemm full 2/2, fused full 2/2, worst -20.66%, full econ 535.9 ms, FRONTIER_WIN_3_OF_4_FULL_BUILD.

### Replication seed 1 (seed 72014864)

| workload | regime | action | per-job delta % | full Z [CI] guard | full win | amort Z [CI] | amort win |
|---|---|---|---|---|---|---|---|
| heldout-gemm-72014864-a | small_gemm | DIRECT_DEPLOY | -39.77 | 135.7 [100, 182.8] 77.4 | true | 208.8 [173.1, 255.8] | true |
| heldout-gemm-72014864-b | medium_gemm | DIRECT_DEPLOY | -36.99 | 109.5 [86.3, 159.2] 55.6 | true | 238.1 [214.9, 287.8] | true |
| heldout-fused-72014864-a | small_fused | DIRECT_DEPLOY | -32.09 | 144.9 [128.9, 161.9] 42.5 | true | 246.5 [230.6, 263.5] | true |
| heldout-fused-72014864-b | medium_fused | DIRECT_DEPLOY | -21.02 | 156.7 [128.5, 185.9] 94.2 | true | 258.3 [230.1, 287.5] | true |

Summary: full-build 4/4, amortized 4/4, gemm full 2/2, fused full 2/2, worst -21.02%, full econ 546.8 ms, FRONTIER_WIN_3_OF_4_FULL_BUILD.

### Replication seed 2 (seed 72042666)

| workload | regime | action | per-job delta % | full Z [CI] guard | full win | amort Z [CI] | amort win |
|---|---|---|---|---|---|---|---|
| heldout-gemm-72042666-a | small_gemm | DIRECT_DEPLOY | -39.38 | 147.4 [136.5, 157.7] 46.2 | true | 220.5 [209.6, 230.8] | true |
| heldout-gemm-72042666-b | medium_gemm | SKIP_TO_BEST_FREE | 0 | -115 [-154.5, -79.1] 78.3 | false | 13.6 [-25.9, 49.5] | false |
| heldout-fused-72042666-a | small_fused | DIRECT_DEPLOY | -37.49 | 168.7 [135, 209.1] 44.6 | true | 270.3 [236.6, 310.7] | true |
| heldout-fused-72042666-b | medium_fused | SKIP_TO_BEST_FREE | 0 | -105.4 [-142.4, -69.6] 81.6 | false | -3.8 [-40.8, 32] | false |

Summary: full-build 2/4, amortized 2/4, gemm full 1/2, fused full 1/2, worst 0%, full econ 95.7 ms, BELOW_3_OF_4_FULL_BUILD.

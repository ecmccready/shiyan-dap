# M718 — Confirmatory replication of frozen M717, then medium-gemm cheap probe

Labels: CPU_LIVE on this host, not a customer result. Virtual Silicon SIMULATION_ONLY. ECP5 0/5. Physical board: needs real board.

## Part A — confirmatory replication of frozen M717 (ac04175b)

Pre-registration sha256: fb0f97c7637c157fc0b7af2d4c5cc3987cc75417b15c3aeda5ac5c87ad0f915e. Success criterion: >=3/4 v2.1 N=100 under pre-registered billing on BOTH fresh seeds.

### Seed 71859736 — primary 1/4, full-build 1/4

| workload | regime | action | per-job Δ% | primary Z100 [CI] guard win | full-build Z100 [CI] win |
|---|---|---|---|---|---|
| heldout-gemm-71859736-a | small_gemm | SKIP_TO_BEST_FREE | 0 | -15.1 [-38.7, 11.3] 90.4 false | -146.1 [-169.6, -119.6] false |
| heldout-gemm-71859736-b | medium_gemm | PRE_PROBE_SKIP | 0 | 35.7 [22.1, 65.2] 78 false | 35.7 [22.1, 65.2] false |
| heldout-fused-71859736-a | small_fused | DIRECT_DEPLOY | -27.88 | 227.3 [203, 258.7] 50.6 true | 91.6 [67.3, 123] true |
| heldout-fused-71859736-b | medium_fused | SKIP_TO_BEST_FREE | 0 | 28 [-36, 60.1] 61.6 false | -107.7 [-171.7, -75.6] false |

### Seed 71822150 — primary 1/4, full-build 0/4

| workload | regime | action | per-job Δ% | primary Z100 [CI] guard win | full-build Z100 [CI] win |
|---|---|---|---|---|---|
| heldout-gemm-71822150-a | small_gemm | PRE_PROBE_SKIP | 0 | 17.6 [-7.9, 41] 71.8 false | 17.6 [-7.9, 41] false |
| heldout-gemm-71822150-b | medium_gemm | PRE_PROBE_SKIP | 0 | 14.2 [-11.4, 34.1] 53.3 false | 14.2 [-11.4, 34.1] false |
| heldout-fused-71822150-a | small_fused | DIRECT_DEPLOY | -37.58 | 231.5 [203.6, 255.1] 68.9 true | 95.8 [67.9, 119.4] false |
| heldout-fused-71822150-b | medium_fused | DIRECT_DEPLOY | -35.29 | 185.1 [136.6, 216.4] 157 false | 49.4 [0.9, 80.7] false |

Part A verdict: FAIL. Frozen M717 did not replicate its sealed 3/4 + 3/4.

## Part B

Engine m711-engine.ts remains byte-identical (SHA-256 3c89518ec4b1b8d0d33a1bb1577c970fc2040a634f80bfa69f60b908be4b27c9). Calibration reused.

Prebuilt total buildMs 368.758 vs M717 427.664 (reduction 13.8%). Amortization denominator 100.

LOSO folds 8: M718 clear-no-advantage skips 0, cheap probes 16, medium-gemm cheap probes 8.

### Dev attempt 1 (gate false)

| pair | strategy | v2.1 N=100 | gemm | fused | econ100 ms | worst % | full-build wins |
|---|---|---|---|---|---|---|---|
| 1 (71800997/71800998) | M706_AS_INTENDED | 0/8 | 0/4 | 0/4 | -385.6 | 2.11 | — |
| 1 (71800997/71800998) | M716 | 6/8 | 3/4 | 3/4 | 1357.3 | 0 | — |
| 1 (71800997/71800998) | M717 | 5/8 | 1/4 | 4/4 | 1550.7 | 0 | 4 |
| 1 (71800997/71800998) | M718 | 7/8 | 3/4 | 4/4 | 1677.3 | 0 | 4 |
| 2 (71800993/71800994) | M706_AS_INTENDED | 1/8 | 0/4 | 1/4 | -957.3 | 5.43 | — |
| 2 (71800993/71800994) | M716 | 6/8 | 3/4 | 3/4 | 1650.2 | 1.39 | — |
| 2 (71800993/71800994) | M717 | 7/8 | 3/4 | 4/4 | 1841.2 | 0 | 4 |
| 2 (71800993/71800994) | M718 | 6/8 | 3/4 | 3/4 | 1450.7 | 0 | 5 |

Gate checks: {"pair1Min3Wins":true,"pair2Min3Wins":true,"worstRegressionLe5Pct":true,"beatsM717PairedEcon":false,"beatsM716PairedEcon":true,"beatsM706PairedEcon":true,"zeroInconclusive":true,"allAnswerPasses":true,"identicalSharedBaseline":true,"baselineMismatchCount":0,"calibrationPassed":true}

### Dev attempt 2 (gate true)

| pair | strategy | v2.1 N=100 | gemm | fused | econ100 ms | worst % | full-build wins |
|---|---|---|---|---|---|---|---|
| 1 (71800995/71800996) | M706_AS_INTENDED | 1/8 | 1/4 | 0/4 | -443.4 | 2.51 | — |
| 1 (71800995/71800996) | M716 | 6/8 | 2/4 | 4/4 | 1217.8 | 0 | — |
| 1 (71800995/71800996) | M717 | 5/8 | 1/4 | 4/4 | 1336.6 | 0 | 4 |
| 1 (71800995/71800996) | M718 | 7/8 | 3/4 | 4/4 | 1820.9 | 0 | 6 |
| 2 (71800991/71800992) | M706_AS_INTENDED | 1/8 | 0/4 | 1/4 | -1063.6 | 8.14 | — |
| 2 (71800991/71800992) | M716 | 4/8 | 2/4 | 2/4 | 678.6 | 0 | — |
| 2 (71800991/71800992) | M717 | 4/8 | 0/4 | 4/4 | 1174.3 | 0 | 3 |
| 2 (71800991/71800992) | M718 | 5/8 | 1/4 | 4/4 | 1483.9 | 0 | 5 |

Gate checks: {"pair1Min3Wins":true,"pair2Min3Wins":true,"worstRegressionLe5Pct":true,"beatsM717PairedEcon":true,"beatsM716PairedEcon":true,"beatsM706PairedEcon":true,"zeroInconclusive":true,"allAnswerPasses":true,"identicalSharedBaseline":true,"baselineMismatchCount":0,"calibrationPassed":true}

Frozen protocol sha256: 6444e9ff595e9faae73f1d00185579af9b04a775f8ea5679119015cf0746fca1.

### Held-out primary seed 71856001 — primary 4/4, full-build 3/4

| workload | regime | action | per-job Δ% | primary Z100 [CI] guard win | full-build Z100 [CI] win |
|---|---|---|---|---|---|
| heldout-gemm-71856001-a | small_gemm | DIRECT_DEPLOY | -37.26 | 240.5 [220.3, 431.8] 70 true | 159.1 [138.9, 350.4] true |
| heldout-gemm-71856001-b | medium_gemm | DIRECT_DEPLOY | -21.48 | 224.5 [132.2, 271.9] 79 true | 72.9 [-19.4, 120.3] false |
| heldout-fused-71856001-a | small_fused | DIRECT_DEPLOY | -29.86 | 286.9 [258, 327.5] 44.8 true | 154.8 [125.9, 195.4] true |
| heldout-fused-71856001-b | medium_fused | DIRECT_DEPLOY | -28.41 | 259.4 [232.5, 295.6] 45.5 true | 127.3 [100.5, 163.5] true |

### Held-out repeat seed 71872938 — primary 3/4, full-build 2/4

| workload | regime | action | per-job Δ% | primary Z100 [CI] guard win | full-build Z100 [CI] win |
|---|---|---|---|---|---|
| heldout-gemm-71872938-a | small_gemm | DIRECT_DEPLOY | -31.31 | 195.9 [147.5, 206.9] 37 true | 114.5 [66.1, 125.5] true |
| heldout-gemm-71872938-b | medium_gemm | DIRECT_DEPLOY | -26.47 | 236.5 [196.5, 269.4] 47.6 true | 84.9 [44.9, 117.7] false |
| heldout-fused-71872938-a | small_fused | SKIP_TO_BEST_FREE | 0 | -0.3 [-12, 18.2] 41.7 false | -132.3 [-144.1, -113.8] false |
| heldout-fused-71872938-b | medium_fused | DIRECT_DEPLOY | -36.95 | 283.8 [265.4, 324.7] 45.1 true | 151.7 [133.3, 192.6] true |

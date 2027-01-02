# M717 — Billed Prebuilt Specialist Artifacts + Decide-Before-Compile

Evidence: CPU_LIVE on this host. Virtual Silicon SIMULATION_ONLY. ECP5 0/5. Physical board: needs real board. Not a customer result.

## Calibration
- m711-engine.ts sha256 3c89518ec4b1b8d0d33a1bb1577c970fc2040a634f80bfa69f60b908be4b27c9 (byte-identical). M711 A/A reused: 2/48 = 4.17%, CP95 12.54%, SHIYAN 0/24. Measurement path unchanged, A/A not rerun.

## Prebuilt artifacts (training seeds 71700101, 71700102, 71700103, 71700104, 71700105, 71700106, 71700107, 71700108)
| class | variant | build ms | amortized ms/workload |
|---|---|---|---|
| small_gemm | sy_m715_gemm_fullm_zmm | 132.244 | 1.322 |
| medium_gemm | sy_m715_gemm_mr8_nv23 | 158.333 | 1.583 |
| fused | sy_m711_lean_fused_f | 137.087 | 1.371 |

Total build 427.664 ms. Amortization denominator: 100 workloads per class. Each admitted specialist binary is compiled once per host CPU profile during training (717001xx), matching free baselines (LIBXSMM/OpenBLAS/DEFAULTS) which are prebuilt libraries. We conservatively amortize each class build cost over 100 workloads of that class (10,000 jobs at N=100) and add live-measured per-use load/SHA-256 verification cost. Full unamortized build cost is reported in parallel as sensitivity.

Like-for-like: the free baselines (LIBXSMM/OpenBLAS/DEFAULTS) are also prebuilt libraries compiled once per host, so charging Shiyan a per-run cold compile while the baselines pay none was not like-for-like. The full-build-cost sensitivity below charges 100% of the class build to each held-out workload anyway.

## Dev gate (attempt 1, seeds [[71700997,71700998],[71700993,71700994]])
| strategy | pair1 v2.1@100 | pair2 v2.1@100 | total v2.1@100 | gemm | fused | econ100 ms | worst % |
|---|---|---|---|---|---|---|---|
| M706_AS_INTENDED | 1/8 | 2/8 | 3/16 | 2/8 | 1/8 | -425 | 8.67 |
| M711 | 3/8 | 2/8 | 5/16 | 2/8 | 3/8 | 204.6 | 8.67 |
| M714 | 5/8 | 5/8 | 10/16 | 4/8 | 6/8 | 2482.5 | 0 |
| M715 | 7/8 | 6/8 | 13/16 | 5/8 | 8/8 | 2783.1 | 0 |
| M716 | 4/8 | 7/8 | 11/16 | 5/8 | 6/8 | 3084.5 | 0 |
| M717 | 5/8 | 5/8 | 10/16 | 3/8 | 7/8 | 3108.9 | 0 |

Recorded gate checks: {"pair1Min3Wins":true,"pair2Min3Wins":true,"worstRegressionLe5Pct":true,"beatsM716PairedEcon":false,"beatsM714PairedEcon":true,"beatsM706PairedEcon":true,"zeroInconclusive":true,"allAnswerPasses":true,"identicalSharedBaseline":true,"baselineMismatchCount":0,"calibrationPassed":true} -> recorded freezeGatePassed=false.

Disclosure: compare-m717-dev.ts bound m16 = overall["M717"], so beatsM716PairedEcon compared M717 with itself and was recorded false. Fixed in code after the run; gate recomputed from the unchanged attempt-1 rows. No rerun.

Re-evaluated gate checks: {"pair1Min3Wins":true,"pair2Min3Wins":true,"worstRegressionLe5Pct":true,"beatsM716PairedEcon":true,"beatsM714PairedEcon":true,"beatsM706PairedEcon":true,"zeroInconclusive":true,"allAnswerPasses":true,"identicalSharedBaseline":true,"baselineMismatchCount":0,"calibrationPassed":true} -> freezeGatePassed=true. Re-evaluation receipt sha 48c19f045f19617f274f238661c5e0e38cdd4b2e278870499db7bec600fb13e1.

## Freeze and held-out
Protocol sha 7f709e78b0f156e41bb39a9c8076709d86e6e686bcf4fadf5bab312c0c3c9925. Primary seed 71724593, repeat seed 71714623.

### Primary held-out 71724593

| workload | regime | best free | action | per-job % | amortized Z100 [CI] guard | win | full-build Z100 [CI] | full-build win |
|---|---|---|---|---|---|---|---|---|
| heldout-gemm-71724593-a | small_gemm | EXPERT_SETUP | DIRECT_DEPLOY | -32.55 | 207.8 [169.7, 247.2] 40.1 | true | 76.9 [38.8, 116.3] | false |
| heldout-gemm-71724593-b | medium_gemm | EXPERT_SETUP | PRE_PROBE_SKIP | 0 | 18 [-8.2, 42.5] 96.3 | false | 18 [-8.2, 42.5] | false |
| heldout-fused-71724593-a | small_fused | DEFAULTS | DIRECT_DEPLOY | -36.05 | 130.2 [111.1, 151.1] 40.9 | true | -5.5 [-24.6, 15.4] | false |
| heldout-fused-71724593-b | medium_fused | EXPERT_SETUP | DIRECT_DEPLOY | -34.97 | 210.8 [143.8, 264.1] 118.5 | true | 75.1 [8, 128.4] | false |

Pre-registered billing: 3/4 v2.1@100 (gemm 1/2, fused 2/2), 3/4 @1k, worst 0%, Z100 566.8 ms. Full-build sensitivity: 0/4 @100, 3/4 @1k, Z100 164.5 ms.

### Repeat held-out 71714623

| workload | regime | best free | action | per-job % | amortized Z100 [CI] guard | win | full-build Z100 [CI] | full-build win |
|---|---|---|---|---|---|---|---|---|
| heldout-gemm-71714623-a | small_gemm | LIBXSMM_OR_OPENBLAS | DIRECT_DEPLOY | -37.06 | 260.2 [232.9, 284.1] 51.7 | true | 129.2 [102, 153.1] | true |
| heldout-gemm-71714623-b | medium_gemm | LIBXSMM_OR_OPENBLAS | PRE_PROBE_SKIP | 0 | 24.6 [-26, 63.3] 74 | false | 24.6 [-26, 63.3] | false |
| heldout-fused-71714623-a | small_fused | EXPERT_SETUP | DIRECT_DEPLOY | -29.48 | 269 [253.9, 285.6] 45 | true | 133.3 [118.2, 149.9] | true |
| heldout-fused-71714623-b | medium_fused | EXPERT_SETUP | DIRECT_DEPLOY | -37.29 | 210 [172.3, 257.1] 67.3 | true | 74.3 [36.6, 121.4] | false |

Pre-registered billing: 3/4 v2.1@100 (gemm 1/2, fused 2/2), 3/4 @1k, worst 0%, Z100 763.8 ms. Full-build sensitivity: 2/4 @100, 3/4 @1k, Z100 361.4 ms.


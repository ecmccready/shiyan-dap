# M714 — Payback-aware confirmation, cheap regression guard, lean fixed overhead

Evidence label: **CPU_LIVE** on this host. Not a customer result. Virtual Silicon remains **SIMULATION_ONLY**. ECP5 remains **0/5**. Physical board: **needs real board**.

## Motivation (disclosed)

Fixes 1–3 were motivated by M713's sealed held-out diagnosis (seed 71390531: 0/4 v2.1 at N=100, 1/4 at N=1,000, worst regression 0%). That diagnosis found the bottleneck was one-time proof overhead, not kernel speed: gemm-b REG_GUARD spent 421.3 ms one-time, fused-b CONFIRM_AND_DEPLOY spent 419.4 ms one-time (~320 ms confirm tax), and fused-a DIRECT_DEPLOY spent 100.4 ms one-time and missed the noise-floor guard. M714 is evaluated only on never-seen 714xxxxx seeds.

## Changes vs M713

1. Payback-aware confirmation: enter the cheap confirm stage only when projected N=100 payback (probe per-job delta × 100, minus probe lower uncertainty) exceeds sunk one-time + estimated confirm cost + the guard. Otherwise DIRECT_DEPLOY if the probe is clearly faster than the noise floor, else fall back to best-free.
2. Cheap regression guard: if the candidate is not clearly faster than the noise floor, skip to best-free early at 0 ms confirm cost. If confirm is entered, reuse the 5 symmetric probe pairs against the actual best free arm and run at most 2 extra symmetric pairs.
3. Cut fixed overhead without changing the calibrated v2.1 measurement engine. m711-engine.ts stays byte-identical (SHA-256 3c89518ec4b1b8d0d33a1bb1577c970fc2040a634f80bfa69f60b908be4b27c9), so the M711 A/A calibration is reused: 2/48 = 4.17%, CP95 12.54%, SHIYAN_VS_SHIYAN 0/24. Lean experience measured live: host profile 6.775 ms + kernel compile+link 154.532 ms = 161.307 ms, amortized over 4 workloads = 40.327 ms.

Decisions use only pre-decision probe samples, amortized experience, and the A/A noise floor. They do not read the v2.1 evaluation pairs.

## Dev attempts

Attempt 1 only, on fresh seed pairs 71400997/71400998 and 71400993/71400994. No iteration after seeing dev results.

### Pair 1 (71400997/71400998)

| Strategy | v2.1 N=100 | v2.1 N=1,000 | v1 N=100 | v1 N=1,000 | paired econ N=100 (ms) | worst per-job | mean one-time (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| M706_AS_INTENDED | 0/8 | 4/8 | 0/8 | 1/8 | -512.2 | 5.18% | 226 |
| M711 | 2/8 | 4/8 | 0/8 | 2/8 | 321.9 | 1.53% | 114.7 |
| M713 | 0/8 | 1/8 | 0/8 | 0/8 | -831.2 | 0% | 169.7 |
| M714 | 3/8 | 4/8 | 2/8 | 2/8 | 998.2 | 0% | 64.1 |

| Workload | Regime | Best free | AA noise | Action | One-time (ms) | Per-job | v2.1 Z100 | CI | Guard | v2.1@100 | v1@100 | v2.1 Z1k | v2.1@1k | v1@1k |
|---|---|---|---:|---|---:|---:|---:|---|---:|---|---|---:|---|---|
| heldout-gemm-71400997-a | small_gemm | EXPERT_SETUP 12.05 ms | 4.91% | SKIP_TO_BEST_FREE | 59.6 | 0% | -42.4 | [-78, -13] | 68 | NO | NO | 4.1 | NO | NO |
| heldout-gemm-71400997-b | medium_gemm | EXPERT_SETUP 14.72 ms | 5.93% | DIRECT_DEPLOY | 67.8 | -21.83% | 69.8 | [30.9, 136] | 93.2 | NO | NO | 1175.6 | NO | NO |
| heldout-fused-71400997-a | small_fused | LIBXSMM_OR_OPENBLAS 14.89 ms | 3.44% | DIRECT_DEPLOY | 63.1 | -37.2% | 245.7 | [213.6, 282.7] | 56.7 | WIN | WIN | 2713.4 | WIN | WIN |
| heldout-fused-71400997-b | medium_fused | EXPERT_SETUP 15.19 ms | 9.38% | DIRECT_DEPLOY | 66.4 | -27.81% | 255.2 | [177.4, 336] | 167.5 | WIN | NO | 3012.2 | WIN | NO |
| heldout-gemm-71400998-a | small_gemm | DEFAULTS 11.73 ms | 6.81% | SKIP_TO_BEST_FREE | 61.3 | 0% | -28.7 | [-87.4, 56] | 95 | NO | NO | 159.1 | NO | NO |
| heldout-gemm-71400998-b | medium_gemm | LIBXSMM_OR_OPENBLAS 15.08 ms | 3% | DIRECT_DEPLOY | 65.1 | -20.73% | 179.9 | [125.4, 241.8] | 50.8 | WIN | NO | 2057.2 | WIN | NO |
| heldout-fused-71400998-a | small_fused | EXPERT_SETUP 14.73 ms | 4.8% | DIRECT_DEPLOY | 64.3 | -23.84% | 160.5 | [17.2, 225.9] | 72.6 | NO | WIN | 2051.1 | NO | WIN |
| heldout-fused-71400998-b | medium_fused | EXPERT_SETUP 15.97 ms | 9% | DIRECT_DEPLOY | 64.8 | -31.11% | 158.2 | [122.1, 194.6] | 152.1 | NO | NO | 2020.8 | WIN | NO |

### Pair 2 (71400993/71400994)

| Strategy | v2.1 N=100 | v2.1 N=1,000 | v1 N=100 | v1 N=1,000 | paired econ N=100 (ms) | worst per-job | mean one-time (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| M706_AS_INTENDED | 1/8 | 2/8 | 1/8 | 2/8 | -937.9 | 15.01% | 194.3 |
| M711 | 1/8 | 3/8 | 1/8 | 2/8 | -303.1 | 3.83% | 131.3 |
| M713 | 4/8 | 4/8 | 1/8 | 2/8 | 165.6 | 0% | 134.5 |
| M714 | 5/8 | 6/8 | 3/8 | 4/8 | 1486.7 | 0% | 65.5 |

| Workload | Regime | Best free | AA noise | Action | One-time (ms) | Per-job | v2.1 Z100 | CI | Guard | v2.1@100 | v1@100 | v2.1 Z1k | v2.1@1k | v1@1k |
|---|---|---|---:|---|---:|---:|---:|---|---:|---|---|---:|---|---|
| heldout-gemm-71400993-a | small_gemm | EXPERT_SETUP 17.73 ms | 3.73% | DIRECT_DEPLOY | 68.3 | -38.33% | 236.4 | [167.9, 323.2] | 77.3 | WIN | NO | 2818.6 | WIN | NO |
| heldout-gemm-71400993-b | medium_gemm | EXPERT_SETUP 15.53 ms | 11.08% | DIRECT_DEPLOY | 64.8 | -26.07% | 174.2 | [133.3, 272.5] | 195.6 | NO | NO | 2186.3 | NO | NO |
| heldout-fused-71400993-a | small_fused | EXPERT_SETUP 12.22 ms | 3% | DIRECT_DEPLOY | 58 | -36.16% | 194.8 | [154.2, 242.5] | 36.3 | WIN | WIN | 2359.8 | WIN | WIN |
| heldout-fused-71400993-b | medium_fused | LIBXSMM_OR_OPENBLAS 17.87 ms | 3% | DIRECT_DEPLOY | 69.1 | -29.3% | 339.5 | [303.1, 398.3] | 58.9 | WIN | WIN | 3659.5 | WIN | WIN |
| heldout-gemm-71400994-a | small_gemm | DEFAULTS 11.38 ms | 5.41% | SKIP_TO_BEST_FREE | 58.8 | 0% | -39.1 | [-80.3, -1.2] | 73.9 | NO | NO | 35.9 | NO | NO |
| heldout-gemm-71400994-b | medium_gemm | LIBXSMM_OR_OPENBLAS 18.24 ms | 3.51% | DIRECT_DEPLOY | 73 | -20.58% | 151.1 | [78.3, 200.1] | 79.1 | NO | NO | 1814.6 | WIN | NO |
| heldout-fused-71400994-a | small_fused | EXPERT_SETUP 13.74 ms | 3% | DIRECT_DEPLOY | 64.6 | -32% | 190.4 | [150.1, 220.7] | 44.1 | WIN | WIN | 2361.4 | WIN | WIN |
| heldout-fused-71400994-b | medium_fused | EXPERT_SETUP 16.24 ms | 3.01% | DIRECT_DEPLOY | 67.1 | -32.18% | 239.4 | [84, 281.8] | 55.2 | WIN | NO | 2851.3 | WIN | WIN |

### Overall (16 workloads)

| Strategy | v2.1 N=100 | v2.1 N=1,000 | v1 N=100 | v1 N=1,000 | paired econ N=100 (ms) | worst per-job | mean one-time (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| M706_AS_INTENDED | 1/16 | 6/16 | 1/16 | 3/16 | -1450.1 | 15.01% | 210.1 |
| M711 | 3/16 | 7/16 | 1/16 | 4/16 | 18.8 | 3.83% | 123 |
| M713 | 4/16 | 5/16 | 1/16 | 2/16 | -665.6 | 0% | 152.1 |
| M714 | 8/16 | 10/16 | 5/16 | 6/16 | 2484.9 | 0% | 64.8 |

Freeze gate: **PASS**. Checks: {"pair1Min3Wins":true,"pair2Min3Wins":true,"worstPerJobLe5Pct":true,"beatsM713PairedEcon":true,"beatsM706PairedEcon":true,"identicalSharedBaseline":true,"zeroInconclusive":true,"allAnswerPasses":true,"calibrationPassed":true}.

## Sealed held-out

Freeze commit de8ac252c072fb35bca2f88893bb6d7ef47bfb0c. Protocol receipt SHA-256 2494fbd3050bf698d5944b77878a3f0de9c23a3b65afc5c5e538d263189f2922.

Seed **71426638**. v2.1 N=100: **2/4**. v2.1 N=1,000: **2/4**. v1 N=100: 0/4. v1 N=1,000: 0/4. Total paired Z100 337.7 ms. Worst per-job 0%.

| Workload | Regime | Action | Best free | One-time (ms) | Per-job | v2.1 Z100 | CI | Guard | v2.1@100 | v1@100 | v2.1 Z1k | CI 1k | Guard 1k | v2.1@1k | v1@1k |
|---|---|---|---|---:|---:|---:|---|---:|---|---|---:|---|---:|---|---|
| heldout-gemm-71426638-a | small_gemm | SKIP_TO_BEST_FREE | EXPERT_SETUP 13.53 ms | 60.9 | 0% | -22.9 | [-72.6, 14.8] | 68.6 | NO | NO | 198.1 | [-276.9, 550.7] | 680.3 | NO | NO |
| heldout-gemm-71426638-b | medium_gemm | SKIP_TO_BEST_FREE | EXPERT_SETUP 16.84 ms | 68.4 | 0% | -86.7 | [-136.2, -50.8] | 80.1 | NO | NO | -403.1 | [-883.9, -58.7] | 795.3 | NO | NO |
| heldout-fused-71426638-a | small_fused | DIRECT_DEPLOY | EXPERT_SETUP 15.83 ms | 66.7 | -37.08% | 214.3 | [156.5, 273.3] | 101.6 | WIN | NO | 2601 | [2067.5, 3166] | 1007.6 | WIN | NO |
| heldout-fused-71426638-b | medium_fused | DIRECT_DEPLOY | EXPERT_SETUP 16.82 ms | 65.8 | -36.03% | 233 | [172.8, 324.4] | 86.7 | WIN | NO | 2771.4 | [2235.9, 3607.9] | 860.5 | WIN | NO |

No second held-out seed was drawn, because v2.1 N=100 was 2/4, below the 3/4 repeat threshold.

## Interruption disclosure

The run was interrupted after the 2-pair dev freeze gate passed, while the freeze was being committed. On resume, /tmp/m714-heldout-71426638 showed a partial held-out run of seed 71426638: gemm-a and gemm-b had reached v2.1 measurement, and fused-a was still in free-arm search. No sealed receipt was written, and no per-workload verdict from that partial run was recorded or used. The freeze protocol receipt existed (frozenAtUtc 2027-01-02T01:15:25.223Z) but was only staged, not committed. The freeze was then committed as de8ac252 with the staged files unchanged. The SAME seed 71426638 was rerun on that frozen system. No new held-out seed was drawn. The partial artifacts were preserved at /tmp/m714-heldout-71426638-interrupted-partial and were not used as results.

Receipt SHA-256 before the disclosure annotation: 9d0170fceb97349e9ed6339eefc42bdef357e01eab5973fabf1dfb24c88286f6. After annotation: c4dc1f51d77e7649ad918519448764af37af92b488f2fbe8f3138c310af95d71.

## Diagnosis for the next round

The confirm tax is gone on this held-out: every workload had confirm cost 0. Both fused workloads direct-deployed and won v2.1 at N=100 and N=1,000, with one-time cost about 66 ms. Both gemm workloads skipped to best-free because the probe was not clearly faster than the noise floor (gemm-a probe saving 1.13% vs noise 4.74%; gemm-b probe saving -0.52% vs noise 4.08%). Those skips kept per-job regression at 0%, but the skip still bills amortized experience plus the probe (about 61–68 ms one-time), so Z100 is negative (-22.9 and -86.7). The remaining gap to 3/4 is gemm kernel advantage versus the best free arm, plus the billed cost of deciding to fall back. Mean held-out one-time cost is still above the 50 ms target because the probe itself is about 21–28 ms on top of the 40.3 ms amortized experience.

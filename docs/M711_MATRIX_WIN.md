# M711 — Pre-Registered Protocol v2.1 Calibrated Paired Method (A/A PASS, Dev Freeze Gate Blocked → NO-FREEZE)

**Evidence Label:** `CPU_LIVE` (zero mocked/simulated timings; zero held-out seed drawn)
**Outcome:**
- **Protocol v2.1 A/A Calibration:** **PASS** on the first and only run (`2/48 = 4.17% <= 5.0%`, Clopper-Pearson 95% upper `12.54%`; `SHIYAN_VS_SHIYAN` `0/24 = 0.00% <= 5.0%`, CP95 upper `11.73%`).
- **Dev Freeze Gate (`71100997` & `71100998`):** **BLOCKED (NO-FREEZE)** — Protocol v2.1 achieved `3/8` N=100 wins (`5/8` N=1,000 wins), passing `v21MeetsGate`, but the unchanged M710 stack failed `beatsM706AsIntended` (`+376.3 ms` paired / `+571.5 ms` unpaired vs M706 `+787.7 ms`) and `regressionWithinBound` (worst per-job `+8.27% > +5.0%` on tiny `b=6000` GEMMs where `DEFAULTS` beat `expert_openblas`).

---

## 1. Pre-Registered Protocol v2.1 Specification

- **Experimental design:** `16` exact 50/50 counterbalanced `(AB,BA)/(BA,AB)` blocks (`32` true interleaved pairs) per workload, symmetric `waitForQuiet=true` on both halves, `inconclusive` if `< 12/16` clean blocks.
- **Exact distribution-free CI:** Exact Wilcoxon signed-rank Hodges-Lehmann CI over all `M = 16*17/2 = 136` Walsh averages `W_{ij} = (d_i + d_j)/2`, with exact DP critical index `k = 28` (`exactAlphaOneSided = 0.0193 <= 0.02`, zero bootstrap approximation).
- **Full cost `Z = C_free - C_Shiyan`:**
  - Point estimate: `Z_point = N * HL(d_blocks) + median(freeSearch) - (median(shiyanSearch) + fixedShiyanOneTimeMs)`
  - Conservative lower bound: `Z_ciLow = N * Walsh[28] + min(freeSearch) - max(shiyanSearch) - fixedShiyanOneTimeMs`
- **M675 noise-floor guard:** `Z_ciLow > 0 && Z_ciLow > (max(3.0, aaNoiseFloorPct) / 100) * freeTotalN`.

---

## 2. Pre-Freeze A/A Calibration — **PASS (1st & Only Run)**

Receipt: `src/lib/optimization-intelligence-plane/receipts/m711-v21-aa-calibration.json`
SHA-256: `3ca6ed94f023bfe1fecd72a0e22807d8896bea6dd67efccab55e6c9823628812`
Fresh dev seeds: `71100901, 71100902, 71100903, 71100904, 71100905, 71100906` (48 checks, 0 inconclusive, 48/48 answer checks PASS).

| Metric | False Wins | Rate | Clopper-Pearson 95% Upper | Criterion | Status |
|---|---:|---:|---:|---|---|
| **Overall v2.1 (Wilcoxon + M675 guard)** | **`2 / 48`** | **`4.17%`** | **`12.54%`** | `<= 5.0%` | **PASS** |
| **`SHIYAN_VS_SHIYAN` (v2.1)** | **`0 / 24`** | **`0.00%`** | **`11.73%`** | `<= 5.0%` | **PASS** |
| `EXPERT_VS_EXPERT` (v2.1) | `2 / 24` | `8.33%` | `23.95%` | (included in overall) | — |
| Raw Wilcoxon without M675 guard (transparency) | `8 / 48` | `16.67%` | `28.07%` | diagnostic only | Confirms M675 guard is load-bearing |

---

## 3. Root Cause & Fix of the M710 `econ100` vs `Z` Discrepancy

In M710, `heldout-fused-71000998-b` showed `econ100 = +911.3 ms` while paired `v2 Z100 = +166.8 ms`.
- **Root cause (confirmed in code):** M710's `compare-m710-dev.ts` computed `econValue100Ms = sharedFree100 - (dOneTime + 100 * dFreshS)` from **unpaired** timings taken minutes apart (`sharedFree.exec = 20.93 ms` from step-0 baseline arm vs `dFreshS = 11.01 ms` from step-3 search probe), so shared-host turbo/load drift created an artificial `+9.92 ms/job` (`+911.3 ms`) mirage, whereas true back-to-back counterbalanced pairs measured the real `+2.473 ms/job` (`+166.8 ms`) speedup.
- **Fix in M711:** `compare-m711-dev.ts` now uses the **paired Hodges-Lehmann `v21Z100.median`** as M711's primary `econValue100Ms` and records `unpairedLegacyEcon100Ms` alongside for apples-to-apples comparison against M705 and M706.

---

## 4. Dev Comparison (Fresh Seeds `71100997` & `71100998`, 8 Workloads)

Shared baseline verified identical across `M705`, `M706_AS_INTENDED`, and `M711` on all 8 workloads.

### Strategy Totals (`N = 100`)
| Strategy | Primary Econ100 | Unpaired Legacy Econ100 | v1 `N=100` Wins | v2.1 `N=100` Wins | Worst Per-Job Reg |
|---|---:|---:|---:|---:|---:|
| `M705` | `-1,875.4 ms` | `-1,875.4 ms` | `0/8` | — | `+10.60%` |
| `M706_AS_INTENDED` | `+787.7 ms` | `+787.7 ms` | `1/8` | — | `+10.60%` |
| **`M711`** | **`+376.3 ms`** (paired) | **`+571.5 ms`** | **`1/8`** | **`3/8`** | **`+8.27%`** |

### Per-Workload M711 Table (v1 vs v2.1 at `N=100` and `N=1,000`)
| Workload | Shape | Best Free | Gate | Paired `Z_100` [CI] | Guard | v2.1 (100/1000) | v1 (100/1000) | Per-Job | Right |
|---|---|---|---|---|---:|---|---|---:|---:|
| `heldout-gemm-71100997-a` | `9x8x6 b=6000 gemm` | `DEFAULTS` | `SKIP` | `-124.2 [-221.6, -17.6]` | `80.6` | `false / false` | `false / false` | `+8.27%` | `false` |
| `heldout-gemm-71100997-b` | `14x13x15 b=1500 gemm` | `EXPERT` | `CONFIRM` | `+11.9 [-13.9, +46.2]` | `101.0` | `false / true` | `false / true` | `-21.35%` | `true` |
| `heldout-fused-71100997-a` | `6x6x5 b=6000 fused` | `EXPERT` | `DIRECT` | `+206.4 [+134.5, +256.2]` | `64.2` | **`true / true`** | `false / true` | `-19.10%` | `true` |
| `heldout-fused-71100997-b` | `16x17x18 b=1500 fused` | `EXPERT` | `DIRECT` | `+150.5 [+27.4, +191.4]` | `71.1` | `false / true` | `false / false` | `-17.56%` | `true` |
| `heldout-gemm-71100998-a` | `7x8x7 b=6000 gemm` | `DEFAULTS` | `SKIP` | `-144.8 [-223.3, -101.7]` | `46.8` | `false / false` | `false / false` | `+5.75%` | `false` |
| `heldout-gemm-71100998-b` | `14x13x20 b=1500 gemm` | `EXPERT` | `DIRECT` | `+99.7 [+69.8, +128.1]` | `68.5` | **`true / true`** | **`true / true`** | `-25.66%` | `true` |
| `heldout-fused-71100998-a` | `7x5x5 b=6000 fused` | `EXPERT` | `DIRECT` | `+233.2 [+204.5, +322.2]` | `140.5` | **`true / true`** | `false / true` | `-22.72%` | `true` |
| `heldout-fused-71100998-b` | `15x13x17 b=1500 fused` | `EXPERT` | `SKIP` | `-56.4 [-128.7, +9.5]` | `68.4` | `false / false` | `false / false` | `0.00%` | `false` |

- **Hindsight decision quality:** `5/8` (`62.5%`).
- **Held-out run:** **NOT RUN** (hard-blocked in `scripts/run-m711-heldout.ts` by `M711_FREEZE_GATE_FAILED`).

---

## 5. Clear Path to Sealed Win in M712 (Protocol v2.1 Now Calibrated!)

Protocol v2.1 is now calibrated and passing (`2/48 = 4.17%`, `SHIYAN = 0/24 = 0%`, `3/8` dev N=100 wins). Two focused stack fixes in M712 close the remaining two freeze-gate items:
1. **Tiny-GEMM fallback/probe fix:** On tiny `b=6000` GEMMs where `DEFAULTS` beats `expert_openblas` (`+8.27%` / `+5.75%`), probe and deploy against the measured best free arm so Shiyan deploys `sy_m712_mr42_n` (or falls back to the actual best free arm), eliminating the `+8.27%` regression.
2. **Include M706's fast `lean_mr4` microkernel in the M712 lever space** (and trim compile overhead), restoring `M712 > M706_AS_INTENDED` on both paired and unpaired `econ100`.

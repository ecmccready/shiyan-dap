# M710 — Protocol v2 Paired-Difference Bootstrap & A/A Calibration (NO-FREEZE)

**Evidence Label:** `CPU_LIVE` (0 mocked/simulated timings; zero held-out seed drawn)
**Outcome:** **NO-FREEZE** — Pre-freeze A/A calibration honestly failed (`3/48 = 6.25% > 5.0%`, Clopper-Pearson 95% upper bound `15.37%`). Per pre-registered protocol, M710 did **not** freeze and did **not** draw a held-out seed.

---

## 1. Pre-Freeze Protocol v2 A/A Calibration

Protocol v2 evaluates $Z = C_{\text{free}} - C_{\text{Shiyan}}$ at $N=100$ (full cost) via paired bootstrap ($B=2000, \alpha=0.05$) on back-to-back interleaved pair differences $d_i = \text{free\_exec}_i - \text{shiyan\_exec}_i$, with a workload winning iff `ciLow > 0 && answerPassed && !inconclusive`.

### Complete Calibration Attempt History (All Recorded in Receipt)

Receipt: `src/lib/optimization-intelligence-plane/receipts/m710-v2-aa-calibration.json`
SHA-256: `9b43dc71a3202ce16dfd23d89359b3167bde285ba6492594c102c15117542c74`

| Attempt | Seeds | Design | Checks | False Wins | Rate | CP 95% Upper | Status | Root Cause / Diagnosis |
|---:|---|---|---:|---:|---:|---:|---|---|
| 1 | `71000997, 71000998` | Unbalanced coin-flip AB/BA (`pairs=8`, no warmup) | 16 | 1 | 6.25% | 26.40% | FAIL | Unbalanced AB/BA draws interact with post-idle C-state wakeup (+3 ms on first run). |
| 2 | `71000997, 71000998` | Unbalanced coin-flip AB/BA (`pairs=10`, 1 warmup) | 16 | 3 | 18.75% | 41.72% | FAIL | Confirmed systematic +3 ms bias on unbalanced AB/BA draws (all 3 false wins +285..+308 ms). |
| 3 | `71000997, 71000998` | Exact 50/50 counterbalanced (AB,BA)/(BA,AB) blocks (`6 blocks`, no inconclusive gate) | 16 | 1 | 6.25% | 26.40% | FAIL | Bias eliminated (0/10 clean checks false-won); sole false win occurred on a 0/36 disturbed check. |
| 4 | `71000997, 71000998` | Exact 50/50 blocks (`8 blocks`), inconclusive gate, `waitForQuiet` on `seq[0]` only | 16 | 1 | 6.25% | 26.40% | FAIL | Asymmetric `waitForQuiet` reintroduced C-state wakeup bias on first half of each block. |
| 5 | `71000997, 71000998` | Exact 50/50 blocks (`8 blocks`), inconclusive gate, symmetric `waitForQuiet=true` | 16 | 1 | 6.25% | 26.40% | FAIL | Harness symmetric; `n=16` discrete resolution (0% or 6.25%). Escalated to pre-declared `n=48` on fresh seeds. |
| **6 (Final)** | **`71000901..71000906` (6 fresh dev seeds)** | **Pre-declared 48-check fresh-seed calibration (`8` symmetric counterbalanced blocks = `16` pairs/check)** | **48** | **3** | **6.25%** | **15.37%** | **FAIL** | **Method is genuinely mildly lenient on fast Shiyan kernels (`SHIYAN_VS_SHIYAN` 3/24 one-sided, 5/24 two-sided; `EXPERT_VS_EXPERT` 0/24).** |

---

## 2. Principled Diagnosis of Protocol v2 Leniency & M711 Proposal (Protocol v2.1)

### Why Protocol v2 Produced `3/48 (6.25%)` False Wins
1. **Small-sample anti-conservatism of percentile bootstrap on the median ($n = 8$ blocks):** The sample median of $n = 8$ observations is supported on only 8 order statistics. Naive percentile bootstrap ($\alpha = 0.05$) of a sample median at $n = 8$ is well-known to undercover (actual two-sided non-coverage $\approx 10\text{--}15\%$, matching our observed `5/24 = 20.8%` two-sided rate on `SHIYAN_VS_SHIYAN`).
2. **Serial correlation & sub-millisecond thermal/turbo drift on fast kernels:** The 3 false wins occurred exclusively on fast `SHIYAN_VS_SHIYAN` kernels ($10\text{--}20\text{ ms}$), with tiny lower CI bounds of `+0.018`, `+0.070`, and `+0.121 ms/job` (`+1.8`, `+7.0`, `+12.1 ms` at $N=100$) — well below a 1% noise floor.
3. **Zero one-time search variance in pure A/A:** Setting `freeSearch = shiyanSearch = [0]` removes one-time cost variance, exposing pure exec-median CI undercoverage.

### Proposed Fix for M711 (Pre-Registered Protocol v2.1)
1. **Replace naive percentile median bootstrap at $n=8$ with an exact distribution-free CI or BCa/Studentized bootstrap on $n = 16$ counterbalanced blocks ($32$ interleaved pairs):**
   - Using the **exact order-statistic / Wilcoxon signed-rank confidence interval** (or BCa bootstrap) on $n = 16$ blocks eliminates small-sample median undercoverage by construction.
2. **Tighten per-workload alpha to $\alpha = 0.02$ (1% one-sided, or Holm-Bonferroni across 4 workloads) AND enforce a minimum practical noise-floor margin (e.g., `ciLow > 0` plus M675 A/A noise-floor guard or block-level bootstrap):**
   - **Expected A/A false-win rate under M711 v2.1:** $\le 1.0\%$ per workload (expected `0/48` or `1/48 = 2.08%`, Clopper-Pearson 95% upper bound $\le 6.05\%$ at `0/48` or $\le 9.55\%$ at `1/48`), while preserving full power on real `+116..+278 ms` Shiyan wins.
   - **No further A/A attempts in M710**; M711 will pre-register v2.1 and run a single fresh-seed calibration on brand-new `71100xxx` seeds.

---

## 3. Informative Dev Comparison (Seeds `71000997` & `71000998`, 8 Workloads)

*Informative only — freeze gate blocked by `aaCalibrationPassed = false`.*
Shared baseline verified identical across `M705`, `M706_AS_INTENDED`, and `M710` on all 8 workloads.

### Strategy Totals ($N = 100$)
| Strategy | Total Econ Value ($N=100$) | v1 $N=100$ Wins | v2 $N=100$ Wins | Worst Per-Job Regression |
|---|---:|---:|---:|---:|
| `M705` | `-1,883.4 ms` | `0/8` | — | `+12.50%` |
| `M706_AS_INTENDED` | `+29.4 ms` | `0/8` | — | `+12.50%` |
| **`M710`** | **`+1,762.1 ms`** | **`0/8`** | **`3/8`** (informative) | **`0.00%`** |

### Per-Workload M710 Table (v1 vs v2 at $N=100$ and $N=1,000$)
| Workload | Shape | Gate | Econ100 | v1 (100/1000) | v2 $Z_{100}$ [95% CI] | v2 Win (100/1000) | Right in Hindsight |
|---|---|---|---:|---|---|---|---:|
| `heldout-gemm-71000997-a` | `5x9x5 b=6000 gemm` | `DIRECT_DEPLOY` | `+249.0 ms` | `false / true` | `+277.9 ms [+146.9, +754.0]` | `true / true` | `true` |
| `heldout-gemm-71000997-b` | `18x20x18 b=1500 gemm` | `SKIP` | `-67.8 ms` | `false / false` | `-21.3 ms [-103.4, +6.3]` | `false / false` | `false` |
| `heldout-fused-71000997-a` | `7x7x7 b=6000 fused` | `DIRECT_DEPLOY` | `+539.9 ms` | `false / true` | `+195.3 ms [+116.0, +266.0]` | `true / true` | `true` |
| `heldout-fused-71000997-b` | `14x18x15 b=1500 fused` | `SKIP` | `-82.9 ms` | `false / false` | `-79.5 ms [-125.1, -22.2]` | `false / false` | `false` |
| `heldout-gemm-71000998-a` | `8x9x8 b=6000 gemm` | `DIRECT_DEPLOY` | `+337.0 ms` | `false / false` | `+119.4 ms [-53.1, +255.0]` | `false / true` | `true` |
| `heldout-gemm-71000998-b` | `13x14x20 b=1500 gemm` | `SKIP` | `-59.9 ms` | `false / false` | `-54.5 ms [-110.8, -9.8]` | `false / false` | `false` |
| `heldout-fused-71000998-a` | `9x9x7 b=6000 fused` | `SKIP` | `-64.5 ms` | `false / false` | `-79.9 ms [-159.6, +191.9]` | `false / false` | `false` |
| `heldout-fused-71000998-b` | `15x19x17 b=1500 fused` | `DIRECT_DEPLOY` | `+911.3 ms` | `false / true` | `+166.8 ms [+117.0, +312.1]` | `true / true` | `true` |

- **Hindsight decision quality:** `4/8` (`50.0%`; `4/4` `DIRECT_DEPLOY` right, `0` regressions).
- **Kernel cache:** cold miss `254.392 ms`, warm hit `0 ms` (`WARM_HIT`).
- **Held-out run:** **NOT RUN** (blocked in code by `M710_AA_CALIBRATION_GATE_FAILED`).

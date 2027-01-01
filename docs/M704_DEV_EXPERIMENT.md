# M704 Pre-Freeze Dev Experiment: A (M703) vs B (M704 P(win)) vs C (M704 V_safe + Up-Front Skip)

**Status:** **NOT FROZEN — NO HELD-OUT SEED DRAWN.** Per the pre-freeze rule (freeze C and draw a fresh held-out seed only if C beats A and B on dev), C did not beat A or B on total economic value across dev seeds `70400997` and `70400998`, so M704 stopped here for founder review.

**Evidence label:** `CPU_LIVE` (dev seeds `70400997` & `70400998` only) · **Not a customer result** · **Customer savings:** unmeasured · **Virtual Silicon:** `SIMULATION_ONLY` · **ECP5:** `0/5` · **Physical board:** `"needs real board"` · **Billing writes:** disabled

## Aggregate Summary (8 Dev Workloads: `70400997` + `70400998`, Identical Live Baselines)

| Strategy | N=100 Wins | Total Econ Value (N=100, 8 workloads) | Mean N=100 Δ% (neg=better) | Mean N=1,000 Δ% | Worst Per-Job Reg | Total 1× Overhead | Up-Front Skips (Spend Saved) |
|---|---:|---:|---:|---:|---:|---:|---:|
| **A (`M703`)** | `0 / 8` | **`−1,549.6 ms`** | **`+10.90%`** | `−0.73%` | `+12.53%` | **`2,225 ms`** | `0` (`0 ms`) |
| **B (`M704 P(win)`)** | `0 / 8` | `−2,231.4 ms` | `+16.82%` | **`−1.77%`** | `+22.46%` | `3,284 ms` | `0` (`0 ms`) |
| **C (`M704 V_safe`)** | `0 / 8` | `−2,838.4 ms` | `+19.50%` | `−0.45%` | **`+5.33%`** | `3,634 ms` | `0` (`0 ms`) |

## Per-Workload Side-by-Side (Identical Baseline Conditions)

| Seed | Workload (Shape, AA) | Strat | Searched → Deployed | Per-Job S/F (Δ%) | 1× (ms) | N=100 Δ% | Econ Val (N=100) | N=1,000 Δ% | Conf / Gate |
|---|---|---|---|---|---:|---:|---:|---:|---|
| `70400997` | `gemm-a` (`7x8x7 b=6000`, `10.53%`) | A | `mr6_n` → `mr6_n` | `14.53/12.97` (`+12.0%`) | `220` | `+27.68%` | `−363 ms` | `+13.62%` | `NO_CLEAR_DIFF` |
| `70400997` | `gemm-a` | B | `mr6_n` → `mr6_n` | `16.32/13.32` (`+22.5%`) | `271` | `+41.43%` | `−557 ms` | `+24.38%` | `NO_CLEAR_DIFF` |
| `70400997` | `gemm-a` | C | `mr6_n` → `expert` | `14.03/13.32` (`+5.3%`) | `283` | `+25.31%` | `−341 ms` | `+7.35%` | `V_safe=−299.3` |
| `70400997` | `gemm-b` (`19x19x20 b=1500`, `6.48%`) | A | `expert` → `expert` | `21.47/21.47` (`0.0%`) | `194` | `+7.95%` | `−173 ms` | `+0.80%` | `SKIPPED_GATE` |
| `70400997` | `gemm-b` | B | `mr4_n` → `expert` | `21.47/21.47` (`0.0%`) | `172` | `+6.95%` | `−151 ms` | `+0.70%` | `SKIPPED_PWIN(3.8%)` |
| `70400997` | `gemm-b` | C | `mr4_n` → `expert` | `25.22/25.22` (`0.0%`) | `371` | `+13.76%` | `−350 ms` | `+1.39%` | `WORSE|V_safe=−480.7` |
| `70400997` | `fused-a` (`9x5x7 b=6000`, `4.99%`) | A | `mr6_f` → `mr6_f` | `13.84/18.88` (`−26.7%`) | `233` | **`−15.04%`** | **`+286 ms`** | **`−25.51%`** | `BETTER` |
| `70400997` | `fused-a` | B | `mr4_f` → `mr4_f` | `12.89/13.87` (`−7.1%`) | `402` | `+20.60%` | `−289 ms` | `−4.28%` | `NO_CLEAR_DIFF` |
| `70400997` | `fused-a` | C | `mr6_f` → `expert` | `14.79/14.79` (`0.0%`) | `441` | `+28.49%` | `−426 ms` | `+2.88%` | `V_safe=−18.1` |
| `70400997` | `fused-b` (`15x18x17 b=1500`, `3.00%`) | A | `expert` → `expert` | `18.85/18.85` (`0.0%`) | `171` | `+7.98%` | `−152 ms` | `+0.81%` | `SKIPPED_GATE` |
| `70400997` | `fused-b` | B | `mr4_f` → `mr4_f` | `18.85/21.18` (`−11.0%`) | `520` | `+12.57%` | `−268 ms` | `−8.62%` | `NO_CLEAR_DIFF` |
| `70400997` | `fused-b` | C | `mr4_f` → `expert` | `21.18/21.18` (`0.0%`) | `526` | `+23.72%` | `−507 ms` | `+2.39%` | `V_safe=−58.4` |
| `70400998` | `gemm-a` (`7x9x7 b=6000`, `6.80%`) | A | `mr6_n` → `mr6_n` | `18.44/17.00` (`+8.4%`) | `248` | `+20.36%` | `−354 ms` | `+9.65%` | `WORSE` |
| `70400998` | `gemm-a` | B | `mr4_n` → `mr4_n` | `18.90/17.57` (`+7.6%`) | `325` | `+23.43%` | `−421 ms` | `+9.17%` | `WORSE` |
| `70400998` | `gemm-a` | C | `mr4_n` → `expert` | `17.74/17.57` (`+1.0%`) | `336` | `+17.59%` | `−316 ms` | `+2.67%` | `WORSE|V_safe=−2525.5` |
| `70400998` | `gemm-b` (`18x19x15 b=1500`, `6.04%`) | A | `mr4_n` → `mr4_n` | `22.41/25.71` (`−12.8%`) | `347` | **`−0.12%`** | **`+3 ms`** | **`−11.55%`** | `BETTER` |
| `70400998` | `gemm-b` | B | `mr4_n` → `mr4_n` | `20.44/21.06` (`−2.9%`) | `536` | `+21.34%` | `−454 ms` | `−0.49%` | `NO_CLEAR_DIFF` |
| `70400998` | `gemm-b` | C | `expert` → `expert` | `22.10/22.10` (`0.0%`) | `582` | `+25.17%` | `−561 ms` | `+2.54%` | `V_safe=−177.8` |
| `70400998` | `fused-a` (`9x9x8 b=6000`, `7.20%`) | A | `mr4_f` → `expert` | `22.78/20.25` (`+12.5%`) | `183` | `+18.94%` | `−392 ms` | `+13.18%` | `SKIPPED_GATE` |
| `70400998` | `fused-a` | B | `mr4_f` → `mr4_f` | `17.92/24.84` (`−27.9%`) | `570` | **`−6.59%`** | **`+167 ms`** | **`−25.69%`** | `NO_CLEAR_DIFF` |
| `70400998` | `fused-a` | C | `mr4_f` → `mr4_f` | `17.92/24.84` (`−27.9%`) | `590` | **`−5.81%`** | **`+147 ms`** | **`−25.61%`** | `V_safe=+402.4` |
| `70400998` | `fused-b` (`14x16x17 b=1500`, `6.70%`) | A | `mr4_f` → `mr4_f` | `18.69/20.72` (`−9.8%`) | `629` | `+19.40%` | `−406 ms` | `−6.86%` | `NO_CLEAR_DIFF` |
| `70400998` | `fused-b` | B | `mr4_f` → `mr4_f` | `15.17/17.25` (`−12.1%`) | `487` | `+14.81%` | `−258 ms` | `−9.34%` | `NO_CLEAR_DIFF` |
| `70400998` | `fused-b` | C | `mr4_f` → `expert` | `17.25/17.25` (`0.0%`) | `505` | `+27.81%` | `−485 ms` | `+2.81%` | `V_safe=−136.5` |

## Key Takeaways for Next Step
1. **C eliminated large per-job regressions** (`+5.33%` worst vs `+22.46%` B and `+12.53%` A).
2. **Why C lost to A on total economic value (`−2,838 ms` vs `−1,550 ms`):** (a) M704's multi-NV compile cost was `+41 ms`/workload higher amortized (`126.6` vs `85.6 ms`); (b) C's up-front skip threshold (`0.50×` min opt spend) fired `0/8` times (`0 ms` saved) and Stage 2 admitted any `search < probe` (`0 ms` margin), so C paid `371–590 ms` of confirmation on 7/8 workloads before falling back at Stage 3 (`V_safe <= 0`), paying confirmation cost without keeping the per-job saving.
3. **Artifact:** Full raw JSON in `src/lib/optimization-intelligence-plane/receipts/m704-dev-abc-comparison.json`.

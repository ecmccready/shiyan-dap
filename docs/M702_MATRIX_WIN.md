# M702 Matrix Win Slice — Honest Joint Intervals & Single Confirmation (`CPU_LIVE`)

**Evidence label:** `CPU_LIVE` · **Not a customer result** · **Customer savings:** unmeasured · **Virtual Silicon:** `SIMULATION_ONLY` (non-evidence) · **ECP5 board readiness:** `0/5` · **Physical board:** `"needs real board"` · **Billing writes:** disabled

## Executive Summary

- **Freeze commit:** `5be6497cdeb76fe1f250f06907758992be266872` (`2027-01-01 03:35:11 AM PST` / `2027-01-01T11:35:11Z`)
- **Protocol SHA-256:** `7077f2d07284b1acc8e5fa1ce95497a00bbe235cc122247d08261dabcbcbd762`
- **Training receipt SHA-256 (seed `70200101`):** `b93bdb054ac859f1ed03401b16b208a6b448e1b8f83a55a27b102bb72e4dc659`
- **Held-out seed (single draw, strictly after freeze):** `843910602` (drawn `2027-01-01 03:35:20 AM PST` / `2027-01-01T11:35:20.341Z`)
- **Held-out receipt SHA-256:** `d27e919320633553f2cbdc03d6f5d04b01e001a7325fe4af65b48e27a5672bb6`
- **Sign convention:** `costDeltaPct = ((shiyanTotal - bestFreeTotal) / bestFreeTotal) * 100`. **Negative is better** (Shiyan costs less than the best free arm); **positive is worse**.

| Comparison (N=100 Primary Horizon unless noted) | Cost Rule | Wins | Overall Verdict |
|---|---|---:|---|
| `M702_REUSE` vs Primary M693 Free Set (N=100) | `AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS` | **0 / 4** | `MEASURED_NO_WIN` |
| `M702_REUSE` vs Strict Free Set incl. `OPTUNA_LEVER_PARITY` (N=100) | `AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS` | **0 / 4** | `MEASURED_NO_WIN` |
| `M702_REUSE` vs Primary Free Set (N=100) | `FULLY_CHARGED_LIVE` | **0 / 4** | `MEASURED_NO_WIN` |
| `M702_REUSE` vs Primary Free Set (N=100) | `FULLY_CHARGED_INCLUDING_HISTORICAL` | **0 / 4** | `MEASURED_NO_WIN` |
| `M702_FLAT` vs Primary Free Set (N=100) | `AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS` | **0 / 4** | `MEASURED_NO_WIN` |
| `M702_TRANSFER` vs Primary Free Set (N=100) | `AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS` | **0 / 4** | `MEASURED_NO_WIN` |
| `M702_REUSE` vs Primary Free Set (**Secondary N=1,000 only**) | `AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS` | **1 / 4** | `MEASURED_NO_WIN` (`fused-a` **−22.01%**) |
| `M702_REUSE` vs Strict Free Set (**Secondary N=1,000 only**) | `AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS` | **0 / 4** | `MEASURED_NO_WIN` |

## 1. Required Integrity Fix: Honest Joint Search + Execution Bootstrap Intervals

M701 held confirmed per-job execution medians fixed inside its total-cost bootstrap, resampling only search costs and producing artificially narrow 1–2 core-ms intervals. M702 fixes this identically for every arm (both Shiyan and free arms): `honestTotalCostBootstrapCi` (`B = 2000`, `alpha = 0.05`) jointly resamples **both** search costs **and** per-job execution samples (paired confirmation samples for Shiyan and same-backend confirmed free arms; 5-repeat search execution samples for unpaired free arms). A workload counts as `MEASURED_WIN` only if `confirmation.verdict === "BETTER"`, `shiyanCi.ciHigh < freeCi.ciLow`, `savingPct >= max(3%, noiseFloorPct)`, and all answer checks pass.

### Post-Hoc M701 Honest-Interval Comparison (Illustrative Only — Not a Verdict)

To test whether M701's 2/4 N=100 wins on seed `738558272` were sensitive to fixed execution medians, we re-evaluated M701's `gemm-a` and `fused-a` post-hoc under joint search+execution resampling (using M701's 5-repeat search execution dispersion shifted to its confirmed medians, since M701 did not persist raw confirmation pair arrays):

| M701 Workload (`738558272`) | M701 Original CIs (Fixed Exec) | Post-Hoc Joint CIs (Shiyan vs Free) | Disjoint Under Honest Method? |
|---|---|---|---|
| `heldout-gemm-738558272-a` | `[1066.5, 1067.6]` vs `[1168.6, 1169.8]` | `[1030.4, 1128.6]` vs `[1116.8, 1233.0]` | **No (overlapping)** |
| `heldout-fused-738558272-a` | `[1507.9, 1509.8]` vs `[1601.8, 1603.0]` | `[1449.1, 1645.0]` vs `[1567.5, 1680.2]` | **No (overlapping)** |

Both M701 N=100 wins would have overlapped under joint execution+search resampling, confirming that M702's integrity fix materially changes interval width (from ~1–2 core-ms to ~100–350 core-ms at N=100).

## 2. Pre-Freeze Dev Diagnosis (Dev Seed `70200998`)

Two pre-freeze dev dry runs on `70200998` (excluded from held-out draws) guided pre-freeze engineering without weakening any threshold, interval, baseline, or cost rule:

1. **Dev dry run #1 (compact single-fn `MR=8+4+2+1` `-O2`, 1-trial baseline training, `0.75/0.65` payback gate):**
   - **A/A:** 4/4 passed (`3.01%`, `4.61%`, `5.96%`, `5.25%`).
   - **Experience cost:** `hostProfile=4.90 + compile=268.43 + train=46.41 = 319.74 ms` (**`79.9 ms` amortized**, down 37% from M701's `127.2 ms`).
   - **Single confirmation:** Cut `fused-a` verification to `134.1 ms` (5/6 pairs, `BETTER`) vs M701's `179.5–559.6 ms`.
   - **Why 0/4:** On 3/4 workloads (`gemm-a`, `gemm-b`, `fused-b`), the payback gate misfired because the 2-point single-trial `baselineFlopModel` under-predicted OpenBLAS by `1.4–1.7 ms`, forcing fallback to `DEFAULTS` (`+10.97%` to `+19.38%`). On `fused-a`, Shiyan confirmed `BETTER` (`8.96` vs `10.67 ms`, `172 ms` 100-job saving), but one-time cost (`222.6 ms`) exceeded the saving (`+3.70%`) and honest CIs overlapped (`[986, 1222]` vs `[984, 1109]`).
2. **Dev dry run #2 (inner-`NV` `MR=6/MR=4` `pf0` `-O3` kernel, median-of-3 baseline training, `0.85/0.50` payback gate):**
   - **A/A:** 4/4 passed (`3.63%`, `4.37%`, clean on all 4). All 4 workloads cleared the payback gate (0 misfires).
   - **Experience cost:** `hostProfile=6.48 + compile=481.14 + train=108.53 = 596.16 ms` (**`149.04 ms` amortized**).
   - **Result:** 0/4 at N=100 (`gemm-a` `+2.40%`, `gemm-b` `+28.82%`, `fused-a` `+18.08%`, `fused-b` `+13.43%`; honest CIs 264–518 ms wide overlapped on all 4). At N=1,000, raw savings were positive on 3/4 (`gemm-a` `−19.69%`, `fused-b` `−10.23%`, `fused-a` `−6.08%`). Passed all `check-m702-benchmark.ts --dry-run`, `tsc`, and `eslint` gates, so protocol was frozen cleanly at `5be6497c`.

## 3. Held-Out Results (Seed `843910602`, Single Draw After Freeze)

### A/A Calibration & Measurement Hygiene (Core 2 Pinning, 12 Pairs, 2 Warmups)

| Workload | Shape | A/A Passed | Clean / Attempts | Noise Floor |
|---|---|---:|---:|---:|
| `heldout-gemm-843910602-a` | `batched_gemm 8x9x6 b=6000` | Yes | 12 / 13 | `3.00%` |
| `heldout-gemm-843910602-b` | `batched_gemm 20x18x13 b=1500` | Yes | 12 / 13 | `3.00%` |
| `heldout-fused-843910602-a` | `fused_gemm_bias_relu 6x9x6 b=6000` | Yes | 12 / 12 | `3.38%` |
| `heldout-fused-843910602-b` | `fused_gemm_bias_relu 18x16x16 b=1500` | Yes | 12 / 13 | `6.54%` |

### Primary (N=100, `AMORTIZED`) — `M702_REUSE` vs Best Free Arm

| Workload | Selected Cand | Best Free Arm | Shiyan Total (core-ms) | Best Free Total (core-ms) | Cost Δ% (neg=better) | Shiyan 95% Honest CI | Free 95% Honest CI | Disjoint? | Confirmation | Verdict |
|---|---|---|---:|---:|---:|---|---|---:|---|---|
| `gemm-a` | `defaults_naive` (gate) | `EXPERT_SETUP` | `1,779.2` | `1,455.1` | `+22.27%` | `[1759.5, 2222.4]` | `[1439.8, 1472.0]` | No | Skipped (gate, 0/0) | `MEASURED_NO_WIN` |
| `gemm-b` | `defaults_naive` (gate) | `EXPERT_SETUP` | `2,301.4` | `1,697.9` | `+35.55%` | `[2028.5, 2331.2]` | `[1614.9, 1989.1]` | No | Skipped (gate, 0/0) | `MEASURED_NO_WIN` |
| `fused-a` | `sy_m702_mr6_pf0_f` | `DEFAULTS` | `1,530.3` | `1,492.6` | `+2.52%` | `[1440.2, 1692.4]` | `[1453.8, 1632.9]` | No | `BETTER` (8/9, `[−35.6%, −14.8%]`) | `MEASURED_NO_WIN` |
| `fused-b` | `defaults_naive` (gate) | `EXPERT_SETUP` | `2,066.8` | `1,658.9` | `+24.59%` | `[1942.7, 2553.1]` | `[1614.6, 1743.3]` | No | Skipped (gate, 0/0) | `MEASURED_NO_WIN` |

### One-Time Cost Breakdown & Secondary Horizons / Cost Rules (`M702_REUSE`)

| Workload | Search (ms) | Exp Amort (ms) | Verif (ms) | Total 1× (ms) | Fresh S vs F (ms/job) | Strict N=100 Δ% | Fully Charged Live/Hist Δ% | Secondary N=1,000 Primary Δ% (Label) | Secondary N=1,000 Strict Δ% |
|---|---:|---:|---:|---:|---|---:|---:|---|---:|
| `gemm-a` | `13.02` | `149.04` | `0.00` | `162.06` | `16.17` (fallback) | `+22.27%` | `+53.00%` | `+13.26%` (`MEASURED_NO_WIN`) | `+27.53%` |
| `gemm-b` | `14.96` | `149.04` | `0.00` | `164.00` | `21.37` (fallback) | `+35.55%` | `+61.88%` | `+27.99%` (`MEASURED_NO_WIN`) | `+38.33%` |
| `fused-a` | `10.90` | `149.04` | `258.54` | `418.48` | `11.12` vs `14.87` (`−3.75`) | `+2.52%` | `+32.48%` | **`−22.01%` (`MEASURED_WIN`)** | `−1.56%` |
| `fused-b` | `13.95` | `149.04` | `0.00` | `162.99` | `19.04` (fallback) | `+24.59%` | `+51.55%` | `+16.79%` (`MEASURED_NO_WIN`) | `+25.73%` |

### Ablation: Did Stored Experience (`M702_REUSE`) Beat `M702_FLAT`?

| Workload | `M702_FLAT` Total (Δ%) | `M702_REUSE` Total (Δ%) | `M702_TRANSFER` Total (Δ%) |
|---|---:|---:|---:|
| `gemm-a` | `1,854.9` (`+27.74%`, verif `252.4`) | `1,779.2` (`+22.27%`, verif `0.0`) | `1,778.7` (`+22.24%`, verif `0.0`) |
| `gemm-b` | `2,297.4` (`+35.31%`, verif `0.0`) | `2,301.4` (`+35.55%`, verif `0.0`) | `2,301.1` (`+35.52%`, verif `0.0`) |
| `fused-a` | `1,524.1` (`+2.11%`, verif `258.5`) | `1,530.3` (`+2.52%`, verif `258.5`) | `1,530.4` (`+2.53%`, verif `258.5`) |
| `fused-b` | `2,067.0` (`+24.60%`, verif `0.0`) | `2,066.8` (`+24.59%`, verif `0.0`) | `2,067.3` (`+24.62%`, verif `0.0`) |

`M702_REUSE` beat `M702_FLAT` on `gemm-a` by `75.7 ms` (avoiding confirmation on a marginal shape) and tied within `0.4%` on the other 3 workloads; neither arm achieved a win at N=100.

## 4. Key Engineering Findings & Limits

1. **Honest intervals expose the true N=100 signal-to-noise bar:** At N=100 on ~10–15 ms jobs, joint search+execution bootstrap intervals are `200–350 ms` wide. Even on `fused-a`, where `sy_m702_mr6_pf0_f` beat `EXPERT_SETUP` by **`3.75 ms/job` (`−25.2%` per job, `375.4 ms` over 100 jobs)** and won cleanly at **N=1,000 (`−22.01%`, `MEASURED_WIN`)**, total one-time overhead (`418.48 ms`) exceeded the 100-job saving by `43 ms`.
2. **Payback gate fallback target bug (structural finding for M703):** Falling back to `DEFAULTS` (`naive` C loop, `16–21 ms/job`) when the payback gate triggers causes `+22%` to `+35%` regressions against `EXPERT_SETUP` (`openblas`, `14.5–17.0 ms/job`). Falling back to `EXPERT_SETUP` instead of `DEFAULTS` would bound downside to one-time overhead only.
3. **Compile cost vs kernel speed tradeoff:** Moving from single-function `-O2` (`268.4 ms` compile, `79.9 ms` amortized) to 3-function inner-`NV` `-O3` (`481.1 ms` compile, `149.0 ms` amortized) boosted `fused-a` per-job saving to `3.75 ms/job`, but added `+69 ms` of amortized experience cost per workload.
4. **Scope & hardware boundaries:** CPU-only (`Intel Xeon`, AVX-512F, Linux 6.12.115+, OpenBLAS `0.3.29+ds-3`, LIBXSMM `1.17-4`, Optuna `4.6.0`); not a customer workload; Virtual Silicon remains `SIMULATION_ONLY`; ECP5 board readiness remains `0/5`; physical board remains `"needs real board"`.


## 5. Held-Out Regression Diagnosis (receipt numbers only; no rerun)

Sign convention here: `savingPct` in the receipt is positive when Shiyan is cheaper. Cost delta below is `-savingPct`, so positive means Shiyan cost more.

M701 and M702 held-out shapes differ (M701 seed `738558272`, M702 seed `843910602`), so absolute per-job times are not the same workload. Compare each run against its own free arms.

### Selected candidate and per-job core-ms

| Workload | M701 selected | M701 Shiyan fresh / search | M701 best-free per-job | M702 search candidate | M702 REUSE search median | M702 deployed | M702 deployed per-job | M702 best free | M702 free per-job |
|---|---|---|---|---|---|---|---:|---|---:|
| gemm-a | `sy_m701_mr4_pf0_n` | fresh `7.53`, search `7.40` | EXPERT `10.05` search / `11.59` fresh | `sy_m702_mr6_pf0_n` | `12.90` | `defaults_naive` (gate) | `16.17` | EXPERT `14.41` | `14.41` |
| gemm-b | `sy_m701_mr4_pf0_n` | fresh `13.96`, search `13.34` | EXPERT `15.37` | `sy_m702_mr6_pf0_n` | `14.93` | `defaults_naive` (gate) | `21.37` | EXPERT `16.81` | `16.81` |
| fused-a | `sy_m701_mr4_pf0_f` | fresh `11.32`, search `11.50` | EXPERT `14.46` search; confirm free `15.88` | `sy_m702_mr6_pf0_f` | `10.85` | `sy_m702_mr6_pf0_f` | `11.12` | DEFAULTS `14.78` | `14.78` |
| fused-b | `sy_m701_mr4_pf0_f` | fresh `13.75`, search `11.98` | DEFAULTS `15.48` | `sy_m702_mr6_pf0_f` | `13.91` | `defaults_naive` (gate) | `19.04` | EXPERT `16.42` | `16.42` |

The frozen lever space kept one surviving Shiyan candidate per workload (`sy_m702_mr6_pf0_*`) and hard-pruned the standalone MR4 family (`sy_m702_mr4_only_*`). M701's winning kernels `sy_m701_mr4_pf0_n` and `sy_m701_mr4_pf0_f` were therefore not candidates. That replacement is not shown by these receipts to be slower than the free baselines: on every M702 workload the searched M702 kernel's search median was faster than EXPERT_SETUP (gemm-a `12.90` vs `14.41`, gemm-b `14.93` vs `16.81`, fused-a `10.85` vs `13.78`, fused-b `13.91` vs `16.42`). OPTUNA_LEVER_PARITY also selected the same M702 kernel and measured it faster than EXPERT (gemm-a `11.88`, gemm-b `14.60`, fused-a `10.92`, fused-b `14.28`).

The deployed per-job regression is the payback-gate fallback. When the gate triggered, the runner replaced the searched candidate with `defaults_naive` and used the DEFAULTS execution median:

- gemm-a deployed `16.17` vs EXPERT `14.41` (**+12.2% per job**)
- gemm-b deployed `21.37` vs EXPERT `16.81` (**+27.1% per job**)
- fused-b deployed `19.04` vs EXPERT `16.42` (**+15.9% per job**)

That per-job penalty remains at 1,000 jobs: gemm-a cost delta `+13.26%`, gemm-b `+27.99%`, fused-b `+16.79%` (primary amortized). So those three losses are not only one-time cost.

fused-a passed the gate and deployed `sy_m702_mr6_pf0_f` at confirmed `11.12` ms/job vs DEFAULTS `14.78` and vs the confirmation baseline EXPERT `14.87`. Confirmation was `BETTER` (8/9 clean pairs, delta CI `[-35.57%, -14.76%]`). At N=100 the one-time charge `418.48` ms (search `10.90` + amortized experience `149.04` + verification `258.54`) exceeded the per-job saving, leaving cost delta `+2.52%` vs DEFAULTS, and the honest intervals overlapped (`[1440.2, 1692.4]` vs `[1453.8, 1632.9]`). At N=1,000 primary it is `MEASURED_WIN` at `−22.01%` cost delta; strict N=1,000 is `−1.56%` vs OPTUNA_LEVER_PARITY and `MEASURED_NO_WIN`.

### One-time breakdown (M702_REUSE, amortized)

| Workload | Search | Experience amortized | Confirmation / verification | Extra samples billed only for honest intervals | Total one-time |
|---|---:|---:|---:|---:|---:|
| gemm-a | `13.02` | `149.04` | `0` (gate skip) | `0` | `162.06` |
| gemm-b | `14.96` | `149.04` | `0` (gate skip) | `0` | `164.00` |
| fused-a | `10.90` | `149.04` | `258.54` (8/9 pairs, warmup `23.26`) | `0` | `418.48` |
| fused-b | `13.95` | `149.04` | `0` (gate skip) | `0` | `162.99` |

Live experience was `hostProfile 6.483 + kernelCompile 481.144 + matrixTraining 108.533 = 596.160` ms, `149.04` ms amortized over 4 workloads. M701 live experience was `5.084 + 433.017 + 70.798 = 508.899` ms, `127.22` ms amortized. The frozen inner-NV `-O3` build plus median-of-3 baseline training made experience more expensive than M701, and more expensive than the earlier dev `-O2` compile (`268.425` ms). Honest intervals resample the already billed search repeats and confirmation samples; they do not add a separate execution-sample bill.

M701_REUSE confirmation costs were gemm-a `179.5` (3/5), gemm-b `267.2` (8/8), fused-a `237.6` (8/8), fused-b `559.6` (5/6). Single confirmation did not reduce held-out fused-a verification below M701 fused-a.

### Payback gate

The gate fired on gemm-a, gemm-b, and fused-b for `M702_REUSE`, and the fallback target is `DEFAULTS`. Gate arithmetic uses discount `0.85` and required ratio `0.50` of projected overhead; the reason string still prints the stale label `0.75x`. Example gemm-a: projected free `13.825`, measured Shiyan `12.898`, projected 100-job saving `92.77`, conservative saving `78.85` (= `0.85 × 92.77`), required `161.2` (= `0.50 × 322.4`). The searched kernel looked only modestly faster than the projected baseline, confirmation overhead was large, and the gate then deployed a slower baseline than EXPERT_SETUP.

Illustrative counterfactual, not a verdict: if the searched kernel had been deployed at its REUSE search median and confirmation cost were omitted, N=100 cost deltas would have been about gemm-a `−0.23%`, gemm-b `−2.39%`, fused-b `−6.30%`, and N=1,000 about `−9.44%`, `−10.28%`, `−14.38%`. Confirmation would still be billed if the gate had allowed it, so this does not prove an N=100 win. It does show the gate fallback, not a slower kernel, produced the large deployed regressions.

### Stored experience vs FLAT

`M702_REUSE` beat `M702_FLAT` on gemm-a only: total `1,779.2` vs `1,854.9`. FLAT kept `sy_m702_mr6_pf0_n`, confirmed `NO_CLEAR_DIFFERENCE` (8/8), and paid verification `252.4`. REUSE skipped confirmation and deployed DEFAULTS, so the lower REUSE total is not evidence that stored experience found a better kernel. On fused-a, FLAT was slightly cheaper (`1,524.1` vs `1,530.3`) because FLAT does not pay matrix training (`121.91` vs `149.04` amortized). gemm-b and fused-b were ties within `0.4%`, both on DEFAULTS. Neither arm won at N=100.

### What M703 should keep, revert, or change

- **Keep** the honest joint search+execution intervals, the win thresholds, the free baselines, the three cost rules, single confirmation accounting, and the one-freeze / one-held-out rule.
- **Revert** the hard prune of M701's MR4 kernels. Offer `sy_m701_mr4_*` alongside the inner-NV candidates and let the engine choose by measured per-job cost.
- **Change** the payback-gate fallback from `DEFAULTS` to `EXPERT_SETUP`, or keep the searched Shiyan candidate when its measured search cost is already below DEFAULTS. A gate that declines confirmation should not deploy a slower implementation.
- **Change** experience cost back toward the cheaper compile if the faster `-O3` kernel does not pay for the extra compile, and bill any extra confirmation pairs identically.
- Do **not** narrow the honest intervals to recover M701's 2/4. The post-hoc check above shows those two M701 wins overlap once execution samples are resampled.

## 6. Reproduction

```bash
# 1. Verify sealed protocol, training receipt, and held-out receipt
npx tsx scripts/check-m702-benchmark.ts

# 2. Typecheck & lint
NODE_OPTIONS=--max-old-space-size=4096 npx tsc --noEmit
npx eslint src/lib/optimization-intelligence-plane/m702-*.ts scripts/*m702*.ts
```

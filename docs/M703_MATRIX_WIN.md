# M703 Matrix Win Slice — Gate Fallback Fix, Restored MR=4+MR=6, Cheap Compile & Honest Joint Intervals (`CPU_LIVE`)

**Evidence label:** `CPU_LIVE` · **Not a customer result** · **Customer savings:** unmeasured · **Virtual Silicon:** `SIMULATION_ONLY` (non-evidence) · **ECP5 board readiness:** `0/5` · **Physical board:** `"needs real board"` · **Billing writes:** disabled

## Executive Summary

- **Branch base:** Branched `feat/m703-matrix-win` from `origin/feat/m702-matrix-win` (`3d6c351e`) because PR #717 is still `OPEN`.
- **Freeze commit:** `fdb7ebafdc73c0a8f6fe08920dbc6d09d7a97d88` (`2027-01-01 05:26:05 AM PST` / `2027-01-01T13:26:05Z`)
- **Protocol SHA-256:** `b591c567db18e9a52482738dc8dd8b51f0fc2aecf0a42b40c32b674b43b78ebc`
- **Training receipt SHA-256 (seed `70300101`):** `7eace60a563b622eb33d9493edb010b07a18704408f2151e649c72af2d5fdb2c` (`342.4 ms` live, **`85.6 ms` amortized**, down 42.6% from M702's `149.0 ms`)
- **Held-out seed (single draw, strictly after freeze):** `124042315` (drawn `2027-01-01 05:26:18 AM PST` / `2027-01-01T13:26:18.397Z`)
- **Held-out receipt SHA-256:** `d0fa74e182e9db86ebc065221d3dcad3d76e1e7af87f5c39cc304dad916c5e70`
- **Sign convention:** `costDeltaPct = ((shiyanTotal - bestFreeTotal) / bestFreeTotal) * 100`. **Negative is better** (Shiyan costs less than the best free arm); **positive is worse**.

| Comparison (N=100 Primary Horizon unless noted) | Cost Rule | Wins | Overall Verdict |
|---|---|---:|---|
| `M703_REUSE` vs Primary M693 Free Set (N=100) | `AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS` | **1 / 4** | `MEASURED_NO_WIN` (`gemm-b` **−8.80%**, honest CIs disjoint) |
| `M703_REUSE` vs Strict Free Set incl. `OPTUNA_LEVER_PARITY` (N=100) | `AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS` | **1 / 4** | `MEASURED_NO_WIN` (`gemm-b` **−8.80%**, honest CIs disjoint) |
| `M703_REUSE` vs Primary Free Set (N=100) | `FULLY_CHARGED_LIVE` | **0 / 4** | `MEASURED_NO_WIN` |
| `M703_REUSE` vs Primary Free Set (N=100) | `FULLY_CHARGED_INCLUDING_HISTORICAL` | **0 / 4** | `MEASURED_NO_WIN` |
| `M703_FLAT` vs Primary Free Set (N=100) | `AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS` | **1 / 4** | `MEASURED_NO_WIN` (`gemm-b` **−8.93%**) |
| `M703_TRANSFER` vs Primary Free Set (N=100) | `AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS` | **1 / 4** | `MEASURED_NO_WIN` (`gemm-b` **−8.75%**) |
| `M703_REUSE` vs Primary Free Set (**Secondary N=1,000 only**) | `AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS` | **1 / 4** | `MEASURED_NO_WIN` (`gemm-b` **−20.03%**) |
| `M703_REUSE` vs Strict Free Set (**Secondary N=1,000 only**) | `AMORTIZED_OVER_CONSUMING_HELDOUT_WORKLOADS` | **0 / 4** | `MEASURED_NO_WIN` (`gemm-b` `−1.84%` vs `OPTUNA_LEVER_PARITY`) |

## 1. Pre-Declared M703 Fixes (Honest Joint Intervals Unchanged)

1. **Payback-gate fallback (`EXPERT_SETUP`, never `DEFAULTS`):** When the gate skips confirmation, Shiyan deploys `expert_openblas` (the documented zero-search `EXPERT_SETUP` configuration for `small_matrix_kernel`, chosen from the declared family rule, never from held-out measurements). A fallback can at best tie and sets `choseZeroSearchFree = true`.
2. **Recalibrated payback gate with live billed fallback probe (`0.90 / 0.40`):** Each Shiyan arm measures 1 billed trial of its own fallback (`expert_openblas`, 100% billed to `oneTimeSearchCoreMs`, zero peeking at held-out free arms), eliminating stale training-time FLOP-model drift.
3. **Lower real experience cost (`342.4 ms` live, `85.6 ms` amortized):** Single-function `-O2` AVX-512 kernel (`281.1 ms` compile) + trimmed training (`50.1 ms`, dropping 4 stale baseline training trials) + `hostProfile` (`11.2 ms`) cut experience cost by **42.6% vs M702** (`596.2 ms` / `149.0 ms`) and **32.7% vs M701** (`508.9 ms` / `127.2 ms`).
4. **Restored M701 `MR=4` alongside `MR=6`:** Both `sy_m703_mr4_pf0_{n,f}` (M701 winner) and `sy_m703_mr6_pf0_{n,f}` (M702) survive for `nv <= 2` (`n <= 16`); `mr6` is analytically pruned for `nv === 3` (`n > 16`) due to ZMM register pressure. Measured search cost chooses.
5. **Earlier valid sequential confirmation (`[3, 5, 8]`, Bonferroni alphas `[0.015, 0.015, 0.020]`, FWER ≤ 0.05):** Same single-confirmation rule, 1 billed warmup pair, futility early stop, and unchanged M702 honest joint search+execution bootstrap intervals (`B = 2000`, `alpha = 0.05`).

## 2. Pre-Freeze Dev Calibration (Two Dev Seeds: `70300998` & `70300997`)

- **Dev seed `70300998` (pre-live-probe, `97.4 ms` amortized):** Primary 0/4. Demonstrated that `EXPERT_SETUP` fallback bounded gated downside to `+5.86%` to `+7.75%` at N=100 (`+0.59%` to `+0.78%` at N=1,000), vs M702's `+22%` to `+35%`. However, stale `baselineFlopModel` still under-predicted `EXPERT_SETUP` by `2.6–4.1 ms` on `gemm-a` (`11.06` vs `14.12 ms`) and `fused-a` (`13.55` vs `17.14 ms`), falsely gating both. On `gemm-b` (`19x15x18`), `sy_m703_mr4_pf0_n` beat `EXPERT_SETUP` in search (`17.12` vs `18.82 ms`), passed the gate, and hit heavy confirmation jitter across 8/8 pairs (`cleanCand` median `20.18 ms` vs `cleanBase` `18.85 ms`, CI `[−20.8%, +20.5%]`, `NO_CLEAR_DIFFERENCE`) plus `460.0 ms` one-time (`17.2` search + `97.4` exp + `345.4` verif), causing a `+30.16%` N=100 loss (`+9.39%` at N=1,000).
- **Dev seed `70300997` (after switching to live billed fallback probe + `85.6 ms` amortized):** Primary 0/4, Strict 0/4, **zero false skips**. All 3 workloads where the searched kernel beat `EXPERT_SETUP` passed the gate (`gemm-a` `10.66` vs `13.71`, `fused-a` `12.39` vs `14.66`, `fused-b` `18.47` vs `20.84`); `gemm-b` (`18.73` vs `19.29`) cleanly fell back to `expert_openblas` (`+7.89%` at N=100, `+0.80%` at N=1,000). `gemm-a` (`sy_m703_mr6_pf0_n`) achieved **−4.37% net saving at N=100** (`freshS = 9.83` vs `freshF = 13.94`, **−26.99% at N=1,000**), missing `MEASURED_WIN` only because honest CIs overlapped (`[1244, 1488]` vs `[1238, 1459]`) and `aa.noiseFloorPct = 6.76%`. Passed all checker, `tsc`, and `eslint` gates prior to freeze `fdb7ebaf`.

## 3. Sealed Held-Out Results (Seed `124042315`, Single Draw After Freeze)

### A/A Calibration (Core 2 Pinning, 12 Pairs, 2 Warmups)

| Workload | Shape | A/A Passed | Clean / Attempts | Noise Floor |
|---|---|---:|---:|---:|
| `heldout-gemm-124042315-a` | `batched_gemm 5x8x5 b=6000` | Yes | 12 / 14 | `7.35%` |
| `heldout-gemm-124042315-b` | `batched_gemm 14x13x14 b=1500` | Yes | 12 / 14 | `5.98%` |
| `heldout-fused-124042315-a` | `fused_gemm_bias_relu 5x9x9 b=6000` | Yes | 12 / 12 | `5.10%` |
| `heldout-fused-124042315-b` | `fused_gemm_bias_relu 18x20x14 b=1500` | Yes | 12 / 12 | `8.34%` |

### Primary (N=100, `AMORTIZED`) — `M703_REUSE` Searched vs Deployed, Gate, Honest CIs & Verdict

| Workload | Searched Cand | Deployed Cand | Gate | Best Free | Shiyan Total | Free Total | Cost Δ% (neg=better) | Shiyan 95% Honest CI | Free 95% Honest CI | Disjoint? | Confirmation | Verdict |
|---|---|---|---|---|---:|---:|---:|---|---|---:|---|---|
| `gemm-a` | `sy_m703_mr6_pf0_n` | `sy_m703_mr6_pf0_n` | Pass | `DEFAULTS` | `1,477.6` | `1,118.9` | `+32.06%` | `[1375.7, 1559.1]` | `[1032.3, 1192.5]` | No | `NO_CLEAR_DIFFERENCE` (8/9) | `MEASURED_NO_WIN` |
| `gemm-b` | `sy_m703_mr4_pf0_n` | `sy_m703_mr4_pf0_n` | Pass | `DEFAULTS` | `1,489.8` | `1,633.5` | **−8.80%** | **`[1108.7, 1517.6]`** | **`[1537.5, 1739.0]`** | **Yes** | **`BETTER` (3/3, `[−34.2%, −22.2%]`)** | **`MEASURED_WIN`** |
| `fused-a` | `sy_m703_mr4_pf0_f` | `sy_m703_mr4_pf0_f` | Pass | `EXPERT_SETUP` | `1,998.4` | `1,617.1` | `+23.58%` | `[1802.0, 2342.8]` | `[1313.8, 2040.2]` | No | `NO_CLEAR_DIFFERENCE` (5/7) | `MEASURED_NO_WIN` |
| `fused-b` | `sy_m703_mr4_pf0_f` | `expert_openblas` | **Skip** | `EXPERT_SETUP` | `2,015.9` | `1,910.8` | `+5.50%` | `[1978.9, 2333.2]` | `[1873.9, 2228.1]` | No | Skipped (gate, 0/0) | `MEASURED_NO_WIN` |

### Per-Job Execution, One-Time Breakdown & Secondary Rules/Horizons (`M703_REUSE`)

| Workload | Search S vs BestF (ms/job) | Fresh S vs F (ms/job) | Search 1× | Exp Amort | Verif 1× | Total 1× | Strict N=100 Δ% | Live/Hist N=100 Δ% | Secondary N=1,000 Primary Δ% (Label) | Secondary N=1,000 Strict Δ% |
|---|---|---|---:|---:|---:|---:|---:|---:|---|---:|
| `gemm-a` | `9.95` vs `10.34` | `11.53` vs `11.09` | `22.84` | `85.60` | `216.22` | `324.66` | `+32.06%` | `+55.01%` | `+6.83%` (`MEASURED_NO_WIN`) | `+6.83%` |
| `gemm-b` | `12.19` vs `16.17` | **`12.73` vs `16.37`** | `26.26` | `85.60` | **`104.97`** | `216.83` | **−8.80%** (`WIN`) | `+6.92%` | **−20.03% (`MEASURED_WIN`)** | `−1.84%` |
| `fused-a` | `13.73` vs `16.09` | `15.83` vs `16.01` | `68.53` | `85.60` | `260.91` | `415.04` | `+23.58%` | `+39.46%` | `+1.39%` (`MEASURED_NO_WIN`) | `+9.54%` |
| `fused-b` | `18.71` vs `18.92` | `18.92` (fallback) | `38.39` | `85.60` | `0.00` | `123.98` | `+5.50%` | `+18.94%` | `+0.55%` (`MEASURED_NO_WIN`) | `+0.55%` |

### Ablation: `M703_FLAT` vs `M703_REUSE` vs `M703_TRANSFER` (Primary N=100, `AMORTIZED`)

| Workload | `M703_FLAT` Total (Δ%, Verif, Label) | `M703_REUSE` Total (Δ%, Verif, Label) | `M703_TRANSFER` Total (Δ%, Verif, Label) |
|---|---|---|---|
| `gemm-a` | `1,674.8` (`+38.89%`, `225.0`, `NO_WIN`) | **`1,477.6`** (`+32.06%`, `216.2`, `NO_WIN`) | `1,680.7` (`+39.38%`, `225.0`, `NO_WIN`) |
| `gemm-b` | `1,487.6` (**−8.93%**, `105.0`, **`WIN`**) | `1,489.8` (**−8.80%**, `105.0`, **`WIN`**) | `1,490.5` (**−8.75%**, `105.0`, **`WIN`**) |
| `fused-a` | `1,955.8` (`+20.94%`, `260.9`, `NO_WIN`) | `1,998.4` (`+23.58%`, `260.9`, `NO_WIN`) | `1,888.1` (`+14.22%`, `280.7`, `NO_WIN`) |
| `fused-b` | `2,012.0` (`+5.30%`, `0.0`, `NO_WIN`) | `2,015.9` (`+5.50%`, `0.0`, `NO_WIN`) | `2,015.0` (`+5.45%`, `0.0`, `NO_WIN`) |

`M703_REUSE` beat `M703_FLAT` on `gemm-a` by `197.2 ms` (picking `sy_m703_mr6_pf0_n` vs `mr4`), tied within `2.2 ms` on `gemm-b` (both `MEASURED_WIN`!) and `3.9 ms` on `fused-b` (both gated to `expert_openblas`), and trailed by `42.6 ms` on `fused-a` due to higher search cost (`68.5` ms).

## 4. Limits & Next Direction

1. **First honest-interval N=100 win achieved (1/4 Primary and 1/4 Strict):** Restoring `sy_m703_mr4_pf0_n`, cutting experience to `85.6 ms` amortized, and enabling valid 3-pair stage-1 Bonferroni early stopping (`105.0 ms` verif) produced a clean disjoint-interval `MEASURED_WIN` on `gemm-b` (`−8.80%` at N=100, `−20.03%` at N=1,000).
2. **Gate fallback fix verified:** Gating `fused-b` to `expert_openblas` bounded downside to `+5.50%` at N=100 and `+0.55%` at N=1,000 (down from M702's `+22%` to `+35%`).
3. **Remaining gap to 3/4:** On `gemm-a` (`5x8x5`) and `fused-a` (`5x9x9`), `sy_m703` beat `EXPERT_SETUP` in search (`9.95` vs `12.28`, `13.73` vs `16.57`), but during paired confirmation host jitter erased the margin (`11.53` vs `11.09` against `DEFAULTS`, `15.83` vs `16.01` against `EXPERT_SETUP`), and `NV=2`/`NV=3` shapes still reload `A` per vector column in the single-function `v` loop.
4. **Hardware & scope boundaries:** CPU-only (`Intel Xeon`, AVX-512F, Linux 6.12.115+, OpenBLAS `0.3.29+ds-3`, LIBXSMM `1.17-4`, Optuna `4.6.0`); not a customer workload; Virtual Silicon remains `SIMULATION_ONLY`; ECP5 board readiness remains `0/5`; physical board remains `"needs real board"`.

## 5. Reproduction

```bash
npx tsx scripts/check-m703-benchmark.ts
NODE_OPTIONS=--max-old-space-size=4096 npx tsc --noEmit
npx eslint src/lib/optimization-intelligence-plane/m703-*.ts scripts/*m703*.ts
```

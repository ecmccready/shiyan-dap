# M705 Matrix Win — Large Per-Job Kernels & Up-Front Confirmation Skip (`CPU_LIVE`)

> **Evidence Labels (Unchanged):** `CPU_LIVE` on host CPU; **not a customer result** (customer savings unmeasured); Virtual Silicon `SIMULATION_ONLY`; ECP5 board readiness `0/5`; physical board status `"needs real board"`; billing writes disabled.

## 1. Executive Summary & Sealed Verdict

- **Branch:** `feat/m705-matrix-win` (branched from `feat/m704-matrix-win` `e33e6f57`)
- **Freeze Commit:** `31a31b818ac70885f5833182149c2d121194aa87` (`2027-01-01 09:03:25 PST` / `2027-01-01T17:03:25Z`)
- **Protocol SHA-256:** `835029194cd8425300c81ccae24770efdcac82e51a64a3d9678b88ff555b8e35`
- **Training Receipt SHA-256:** `21b83cddb1d69c4f8f83529c1081ed13617d52f61928cd495ab0759fd242f87a` (seed `70500101`)
- **Held-Out Receipt SHA-256:** `51c4676d0003a72d24934644e53ebfd45bcea28510383ef83007f4147a485a83`
- **Held-Out Seed:** `661660087` (drawn strictly after freeze at `2027-01-01 09:11:19 PST`; note: the first process on `661660087` was aborted mid-workload-2 before writing any receipt, and the run was completed cleanly on the same seed `661660087`)
- **Primary Verdict (N=100, `M705_REUSE`, `PRIMARY_M693_FREE_SET`, all 3 cost rules):** **`MEASURED_NO_WIN` (`0/4`)**
- **Strict Verdict (N=100, `STRICT_WITH_LEVER_PARITY`, all 3 cost rules):** **`MEASURED_NO_WIN` (`0/4`)**
- **Secondary Verdict (N=1,000, Primary & Strict, all 3 cost rules):** **`MEASURED_NO_WIN` (`0/4`)**
- **Bit-Exactness:** **100% PASS** across all 4 held-out workloads and all arms.
- **M308 Guard & Benchmark Checker (`check-m705-benchmark.ts`):** **ALL PASS**.

### What Actually Worked vs What Still Blocked a Win
1. **Large Per-Job Kernels (Levers 3a & 3b) Worked:** The new compact `MR=4+1` outer-batch simultaneous `NV={1,2,3}` AVX-512 microkernels (`sy_m705_mr42_pf0_n` and `sy_m705_mr42_pf0_f`) beat `EXPERT_SETUP` per job on **all 4/4 held-out shapes** during search (`−8.5%` to `−22.9%`), and in paired confirmation achieved **`−32.85%` per job** on small-`m` GEMM (`5×5×9`, `8.73 ms` vs `13.00 ms` in `M705_TRANSFER`, **net economically positive at N=100: `−4.04%` / `+53.1 ms`** and `−29.94%` at N=1,000) and **`−22.72%` per job** on `fused_gemm_bias_relu` (`9×6×7`, `12.83 ms` vs `16.61 ms`, `−20.21%` at N=1,000).
2. **Up-Front Confirmation Skip (Lever 2) Worked on Held-Out:** `M705_REUSE` skipped **3/4** workloads up front (saving `390.3 ms` estimated minimum confirmation, avoiding `~750–900 ms` of 8-pair confirmation), `M705_FLAT` skipped **3/4** (`395.7 ms` est. min confirm saved), and `M705_TRANSFER` skipped **2/4** (`304.8 ms` est. min confirm saved). Zero large per-job regressions occurred.
3. **Why `0/4` Wins (Two Concrete Gaps):**
   - **Compile Cost (Lever 3c NOT met):** `shiyan_m705_kernels.c` compiled in `461.4 ms` (`124.8 ms` amortized over 4 workloads vs M703's `281 ms` / `85.6 ms` — `+39.2 ms`/workload higher). On `heldout-fused-661660087-a`, `M705_REUSE` missed N=100 breakeven by only `35.4 ms` (`+2.11%`).
   - **Honest Joint Bootstrap Interval Overlap:** Even on `M705_TRANSFER` `heldout-gemm-661660087-a` (`−4.04%` at N=100, `−29.94%` at N=1,000), the joint search+execution 95% bootstrap intervals overlapped (`[1225.7, 1463.8]` vs `[1110.7, 1478.4]` at N=100; `[8774.1, 11154.3]` vs `[10984.2, 14665.8]` at N=1,000 — overlapping by just `170 ms` due to 8.65% A/A noise floor and 5-repeat search variance).

---

## 2. Plain Audit of the Pre-Freeze Dev Comparison (`m705-dev-comparison.json` — **INVALID**)

**Plain statement: the pre-freeze dev comparison (`src/lib/optimization-intelligence-plane/receipts/m705-dev-comparison.json`) is INVALID as an identical-baseline comparison of M705 against M703 (A).**

### Root Cause of `free100Ms` Divergence (e.g., `70500997 gemm-a`: `1648.9 ms` vs `3879.5 ms`)
- **Harness bug in `scripts/compare-m705-dev-vs-m703.ts` (lines 120 & 166) compounded by transient host CPU load:**
  - During the initial `FREE_ARMS` loop at the start of `70500997`, host CPU was transiently loaded, producing inflated baseline medians (`comparedFree.exec` = `38.41 ms` on `gemm-a`, `71.40 ms` on `gemm-b`, `57.83 ms` on `fused-a`, `54.89 ms` on `fused-b`, `57.05 ms` on `70500998 gemm-a`).
  - Line 120 set `aFreshF = aConf?.medianBaselineCoreMs ?? comparedFree.exec`. Because `A_M703` ran paired confirmation on **8/8** workloads after the CPU spike subsided, `A_M703` received freshly measured quiet-CPU baselines (`16.10 ms`, `20.14 ms`, `18.07 ms`, `14.46 ms`, `19.61 ms`), yielding `free100Ms = 1648.9 ms` on `70500997 gemm-a`.
  - Line 166 set `bFreshF = bConf?.medianBaselineCoreMs ?? comparedFree.exec`. Because `M705` skipped confirmation (`bConf === null`) on **8/8** workloads, `M705` fell back to the **stale, CPU-spike-inflated** `comparedFree.exec` (`38.41 ms` on `70500997 gemm-a`, yielding `free100Ms = 3879.5 ms`, and `71.40 ms` / `free100Ms = 7211.6 ms` on `gemm-b`).

### Impact on the Freeze Decision
1. **Economic value direction vs validity:** Re-evaluating `M705`'s 8/8 skip on `A_M703`'s quiet `freshFreeMs` (assuming `expert_openblas` ties `EXPERT_SETUP`) still yields `−1,181.6 ms` total N=100 economic value vs `A_M703`'s `−3,131.8 ms` (`+1,950.2 ms` better) solely because `A_M703` spent `2,877 ms` on unrecovered confirmation.
2. **Why the freeze gate was still compromised:** The stale inflated baseline also inflated `M705`'s `estimatedMinConfirmCoreMs` (`363–557 ms`), pushing `M705` to skip **8/8** dev workloads so the new M705 kernels were never live-confirmed during the dev comparison, while dividing by 2–3.5× inflated `free100Ms` denominators artificially compressed `M705`'s reported mean Δ100 to `+5.53%`.
3. **Fix required before any future dev comparison:** Always compare strategies against the exact same freshly-measured quiet baseline (e.g., use a shared fresh paired baseline measurement or reject baseline measurements when host load exceeds M675 thresholds, rather than mixing `aConf.medianBaselineCoreMs` with stale `comparedFree.exec`).

---

## 3. Sealed Held-Out Results (Seed `661660087`, `CPU_LIVE`)

### 3.1 Per-Kernel Per-Job Medians vs `EXPERT_SETUP` (Search Records, All 4 Shapes)

| Workload | Shape | AA Noise | `EXPERT_SETUP` | `DEFAULTS` | `LIBXSMM/OB` | `M705_REUSE` (Search) | `M705_TRANSFER` (Search) | Confirmed Paired (`Cand / Free`) | Bit-Exact |
|---|---|---:|---:|---:|---:|---:|---:|---:|:---:|
| `heldout-gemm-661660087-a` | `5×5×9` | `8.65%` (12/13) | `13.39 ms` | `14.64 ms` | `12.95 ms` | `11.28 ms` (`−15.8%`) | `10.76 ms` (`−19.6%`) | `8.73 / 13.00 ms` (**`−32.85%`**, TRANSFER) | PASS |
| `heldout-gemm-661660087-b` | `13×19×13` | `4.26%` (12/12) | `17.70 ms` | `20.13 ms` | `20.61 ms` | `15.32 ms` (`−13.4%`) | `16.31 ms` (`−7.9%`) | Skipped up front (all 3 arms) | PASS |
| `heldout-fused-661660087-a` | `9×6×7` | `4.43%` (12/12) | `17.54 ms` | `20.16 ms` | `20.76 ms` | `13.53 ms` (`−22.9%`) | `14.87 ms` (`−15.2%`) | `12.83 / 16.61 ms` (**`−22.72%`**, all 3 arms) | PASS |
| `heldout-fused-661660087-b` | `16×17×20` | `3.91%` (12/12) | `20.61 ms` | `28.42 ms` | `20.97 ms` | `18.86 ms` (`−8.5%`) | `20.68 ms` (`+0.3%`) | Skipped up front (all 3 arms) | PASS |

### 3.2 Up-Front Skip Decisions, 3 Cost Rules, Honest Joint 95% Intervals & `REUSE` vs `FLAT` vs `TRANSFER`

Experience costs charged: host profile `6.869 ms`, kernel compile `461.429 ms`, matrix training `31.039 ms` (total `499.337 ms`; amortized over 4 workloads = `124.834 ms`/workload).

#### Arm Comparison Summary (`PRIMARY_M693_FREE_SET`, `AMORTIZED`)

| Arm | Skips | Est. Min Confirm Saved | Total N=100 Econ Value | Mean N=100 Δ% | Mean N=1,000 Δ% | Wins (N=100 / N=1,000) |
|---|---:|---:|---:|---:|---:|---:|
| `M705_REUSE` (Primary) | `3/4` | `390.3 ms` | `−483.3 ms` | `+7.29%` | `−3.60%` | `0/4` / `0/4` |
| `M705_FLAT` | `3/4` | `395.7 ms` | `−488.8 ms` | `+7.36%` | `−3.59%` | `0/4` / `0/4` |
| `M705_TRANSFER` | `2/4` | `304.8 ms` | `−274.0 ms` | `+3.31%` | `−12.16%` | `0/4` / `0/4` |

#### Per-Workload Breakdown (`M705_REUSE`, Primary & Strict)

| Workload | Deployed | Skip? (Est. Saved) | Verif (ms) | N=100 AMORT | N=100 LIVE / HIST | N=100 STRICT | N=1,000 AMORT / STRICT | Joint 95% CI N=100 (`Shiyan` vs `Free`, Disjoint?) |
|---|---|---|---:|---:|---:|---:|---:|---|
| `gemm-a` (`5×5×9`) | `expert_openblas` | YES (`98.3 ms`) | `0.0` | `+12.18%` (`−161.6 ms`) | `+40.40%` / `+40.40%` | `+12.18%` | `+4.32%` / `+16.99%` | `[1335.4, 1547.9]` vs `[1183.7, 2369.0]` (no) |
| `gemm-b` (`13×19×13`) | `expert_openblas` | YES (`133.5 ms`) | `0.0` | `+7.91%` (`−141.5 ms`) | `+28.86%` / `+28.86%` | `+7.91%` | `+0.80%` / `+0.80%` | `[1781.4, 2205.4]` vs `[1639.9, 2063.9]` (no) |
| `fused-a` (`9×6×7`) | `sy_m705_mr42_pf0_f` | NO | `274.9` (8p) | `+2.11%` (`−35.4 ms`) | `+24.43%` / `+24.43%` | `+2.11%` | `−20.21%` / `−19.95%` | `[1658.4, 2064.1]` vs `[1632.9, 1741.0]` (no) |
| `fused-b` (`16×17×20`) | `expert_openblas` | YES (`158.6 ms`) | `0.0` | `+6.95%` (`−144.7 ms`) | `+24.94%` / `+24.94%` | `+6.95%` | `+0.70%` / `+0.70%` | `[2134.2, 2665.6]` vs `[1989.5, 2520.9]` (no) |

#### Notable `M705_TRANSFER` Result on `gemm-a` (`5×5×9`)
- `M705_TRANSFER` did **not** skip `gemm-a`, confirmed `sy_m705_mr42_pf0_n` at `8.73 ms` vs `13.00 ms` (`−32.85%` per job, `237.5 ms` verif, 8 pairs), achieving **`−4.04%` (`+53.1 ms` net economic saving) at N=100 AMORT** (`+24.47%` LIVE/HIST, `−4.04%` STRICT) and **`−29.94%` at N=1,000 AMORT** (`−21.24%` STRICT), with joint 95% CIs `[1225.7, 1463.8]` vs `[1110.7, 1478.4]` (N=100, non-disjoint) and `[8774.1, 11154.3]` vs `[10984.2, 14665.8]` (N=1,000, non-disjoint).

## 4. Reproduce

```bash
npx tsx scripts/check-m705-benchmark.ts
```

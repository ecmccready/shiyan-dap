# M709 — Probe-to-Deploy Matrix Optimization & Feasibility Analysis (NO-FREEZE Dev Report)

**Freeze decision:** **NO-FREEZE** (held-out seed NOT drawn). M709 Probe-to-Deploy passed **4 of 5** freeze-gate conditions with a massive economic breakthrough (**`+1,329.6 ms`** N=100 economic value across 8 dev workloads, **`0.00%`** worst per-job regression, beating both M705 `-1,486.3 ms` and M706-as-intended `-9.3 ms`), and failed ONLY on `disjointN100Wins = 0/8` (gate requires `>= 3/8`).

**Evidence status:** `CPU_LIVE` on this host (`x86_64`, AVX2+FMA, no AVX-512). Not a customer result; Virtual Silicon `SIMULATION_ONLY`; ECP5 `0/5`; physical board `needs real board`; billing writes disabled.

## 1. Lever 0 — Feasibility Analysis (`scripts/m709-feasibility.ts` -> `docs/m709-feasibility.json`)
Predicted from M708 dev measurements (`docs/m708-dev-comparison.json`):
- Feasible with paid confirmation: **`0/8`**
- Feasible under Probe-to-Deploy (`confirm = 0 ms`): **`1/8`** (`fused-70800997-b`: `+24.5%`, `gross100 = 376 ms`, `netP2D = +272.3 ms > CI_req = 117.8 ms`)
- Feasible even at theoretical zero one-time cost (`search = compile = confirm = 0 ms`): **`3/8`** (`5/8` workloads had `gross100SavingMs <= CI_half_sum`!)

### Predicted vs Actual Feasibility
- **Predicted:** Eliminating paid confirmation via Probe-to-Deploy would flip net N=100 economic value strongly positive, while marginal 95% CI half-width sums (`350–850 ms` on `n = 5` samples under `5–9%` shared-host noise) would still exceed N=100 net savings on most workloads.
- **Actual on M709 dev seeds (`70900997` & `70900998`):** Confirmed to the letter — M709 delivered **`+1,329.6 ms`** net N=100 economic value (`6/8` workloads positive, up to `-33.27%` / `+314.1 ms` on `fused-a` and `-27.48%` / `+449.7 ms` on `fused-b`), yet `0/8` achieved disjoint marginal N=100 intervals because `n = 5` marginal CI half-width sums were `353.7–850.4 ms`.

## 2. Pre-Freeze Dev Comparison (Dev Seeds `70900997` & `70900998`, 8 Workloads, `docs/m709-dev-comparison.json`)
| System | Total N=100 Econ Value | Worst Deployed Per-Job Reg | Disjoint N=100 Wins | Shared Baseline Identical |
|---|---:|---:|---:|---|
| M705 | `-1,486.3 ms` | `+4.68%` | `0/8` | Yes |
| M706-as-intended (live paired probe) | `-9.3 ms` | `+2.03%` | `0/8` | Yes |
| **M709 (Probe-to-Deploy)** | **`+1,329.6 ms`** | **`0.00%`** | `0/8` | Yes |

### Per-Workload M709 Results (Shared Interleaved Quiet Baseline)
| Seed / Workload | Shape | Action | Deployed | Per-Job Delta | Confirm Cost | N=100 Econ | Pred P | Shiyan CI Width | Free CI Width | Right in Hindsight |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---|
| `70900997-gemm-a` | `6x5x7 b=6000` | `DIRECT_DEPLOY` | `sy_m709_mr42_n` | `-22.91%` | `0.0 ms` | `+203.9 ms` | `0.937` | `328.2 ms` | `379.1 ms` | Yes |
| `70900997-gemm-b` | `15x20x13 b=1500` | `DIRECT_DEPLOY` | `sy_m709_mr4_nv_n` | `-16.08%` | `0.0 ms` | `+191.8 ms` | `0.865` | `673.9 ms` | `1026.9 ms` | Yes |
| `70900997-fused-a` | `5x5x5 b=6000` | `DIRECT_DEPLOY` | `sy_m709_lean_fused_f` | `-33.27%` | `0.0 ms` | `+314.1 ms` | `0.922` | `553.3 ms` | `372.8 ms` | Yes |
| `70900997-fused-b` | `17x20x14 b=1500` | `CONFIRM` | `sy_m709_lean_fused_f` | `-18.26%` | `148.3 ms` | `+128.8 ms` | `0.719` | `720.8 ms` | `755.9 ms` | Yes |
| `70900998-gemm-a` | `8x8x6 b=6000` | `DIRECT_DEPLOY` | `sy_m709_mr42_n` | `-19.92%` | `0.0 ms` | `+208.2 ms` | `0.926` | `506.3 ms` | `397.1 ms` | Yes |
| `70900998-gemm-b` | `17x19x19 b=1500` | `SKIP` | `expert_openblas` | `0.00%` | `0.0 ms` | `-96.0 ms` | `0.494` | `244.4 ms` | `244.4 ms` | No |
| `70900998-fused-a` | `7x5x7 b=6000` | `SKIP` | `openblas_dgemm` | `0.00%` | `0.0 ms` | `-70.9 ms` | `0.782` | `132.5 ms` | `132.5 ms` | No |
| `70900998-fused-b` | `16x18x19 b=1500` | `DIRECT_DEPLOY` | `sy_m709_lean_fused_f` | `-27.48%` | `0.0 ms` | `+449.7 ms` | `0.876` | `446.0 ms` | `686.6 ms` | Yes |

- **Decision quality:** `6/8` (`75.0%`) right in hindsight (`5` direct deploys, `1` confirm, `2` skips; `0` regressions).
- **Calibration:** Mean predicted `P = 0.82` vs realized beat-free rate `1.00`, **Brier score = `0.05`**.
- **Kernel cache:** Cold-miss compile = `277.781 ms` (always billed; hostProfile `6.013 ms`, train `35.937 ms`, total `319.7 ms`, amortized/4 = `79.9 ms`), warm hit = `0 ms` (bit-exact revalidated).
- **Verification:** `34/34` assertions passed in `scripts/check-m709-one-path.ts` (wired into CI, including forced direct-deploy, forced confirm-deploy, forced non-naive fallback, 12/12 `arm × workload` regressions, and M699–M707 Verified-Experience Store provenance); 1-workload end-to-end dry run on dev seed `70900997` passed (`exit 0`).

## 3. Real Remaining Structural Barrier
Probe-to-Deploy solved the one-time cost and conservatism barriers (`+1,329.6 ms` net N=100 value, `0.00%` worst regression). The **sole remaining barrier** to `>= 3/8` disjoint N=100 intervals is **host noise + marginal `n = 5` bootstrap CI width** (`requiredMargin = 354–850 ms` on this shared multi-tenant VM with `5–9%` AA noise, vs `+192..+450 ms` N=100 net savings). Clearing disjointness requires either:
1. **Dedicated low-noise CPU host** (`AA <= 2%`, shrinking CI half-width sum from `~450 ms` to `~120 ms`, where 5/8 M709 workloads are immediately disjoint),
2. **Paired-difference CI** (`CI(Shiyan - Free) < 0` on the interleaved pairs, canceling common-mode host drift rather than comparing two wide unpaired marginal CIs), or
3. **Larger job horizon (`N >= 250–1,000`)**, where per-job savings scale linearly above the fixed noise floor.

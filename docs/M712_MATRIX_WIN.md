# M712 — Frontier Convergence: GEPA Pareto Specialist Archive & Best-Free Fallback (NO-FREEZE)

**Evidence Label:** `CPU_LIVE` (zero mocked/simulated timings; zero held-out seed drawn)
**Outcome:** **NO-FREEZE** — M712's best-free-arm fallback completely eliminated worst-case regression (**`0.00%`** vs M711's `+11.27%` and M706's `+13.80%`), and Protocol v2.1 calibration was reused byte-identically from M711 (`2/48 = 4.17%`, `SHIYAN = 0/24 = 0%`, CP95 upper `12.54%`). However, on fresh dev seeds `71200995` & `71200996`, M712 achieved `1/8` v2.1 N=100 wins and `-1,067.2 ms` paired econ (failing `v21MeetsGate` and `beatsM706AsIntended`), while M711 achieved **`3/8` v2.1 N=100 wins and `+404.2 ms` paired econ** on the same seeds. Per protocol, M712 did **not** freeze and did **not** draw a held-out seed.

---

## 1. Protocol v2.1 Calibration Reuse (Byte-Identical Engine Verified)

- **Measurement engine:** `src/lib/optimization-intelligence-plane/m711-engine.ts` imported directly with zero edits.
  - Verified SHA-256: `3c89518ec4b1b8d0d33a1bb1577c970fc2040a634f80bfa69f60b908be4b27c9` (byte-identical to M711 commit `c64a8070`).
- **Reused calibration receipt:** `src/lib/optimization-intelligence-plane/receipts/m711-v21-aa-calibration.json` (`sha256: 3ca6ed94f023bfe1fecd72a0e22807d8896bea6dd67efccab55e6c9823628812`).
  - Overall v2.1 false wins: `2/48` (**`4.17%`** <= `5.0%`, Clopper-Pearson 95% upper **`12.54%`**).
  - `SHIYAN_VS_SHIYAN` false wins: `0/24` (**`0.00%`** <= `5.0%`, CP95 upper **`11.73%`**).
  - Protocol v2.1 unchanged: exact Wilcoxon signed-rank Hodges-Lehmann CI, `16` counterbalanced blocks (`32` pairs), `alpha = 0.02` one-sided (`k = 28`, `exactAlpha = 0.0193`), M675 noise-floor guard.

---

## 2. GEPA-Style Pareto Specialist Archive & Paired Merge Evaluation (Training Seed `71200101`, `REPEATS = 5`)

Receipt: `src/lib/optimization-intelligence-plane/receipts/m712-archive-receipt.json` (`sha256: 3efae3a8a7abebf66ca6a520efca4630554c348870d59ba8c90f53dc6ab8eb97`).
Free baselines in archive: `DEFAULTS`, `EXPERT_SETUP`, `LIBXSMM_OR_OPENBLAS` (deployable fallback = actual best measured free arm).

### Merge Admission Gate (True Counterbalanced Pairs, Required `> 3.0%` Over BOTH Parents)
| Regime | Merged Child | Parents | Gain vs A | Gain vs B | Verdict |
|---|---|---|---:|---:|---|
| `small_gemm` | `sy_m712_merge_mr42_lean_n` | `mr42_n`, `lean_mr4_n` | `+0.95%` | `-4.10%` | **DISCARDED** (recorded experience) |
| `medium_gemm` | `sy_m712_merge_mr42_lean_n` | `mr42_n`, `lean_mr4_n` | `-2.95%` | `-0.55%` | **DISCARDED** (recorded experience) |
| **`medium_gemm`** | **`sy_m712_merge_nv_k2_lean_n`** | **`mr4_nv_n`, `lean_mr4_n`** | **`+3.17%`** | **`+3.81%`** | **ADMITTED** |
| `small_fused` | `sy_m712_merge_fused_mr4_lean_f` | `lean_fused_f`, `lean_mr4_f` | `+1.82%` | `+0.11%` | **DISCARDED** (recorded experience) |
| `medium_fused` | `sy_m712_merge_fused_mr4_lean_f` | `lean_fused_f`, `lean_mr4_f` | `-0.02%` | `+2.54%` | **DISCARDED** (recorded experience) |

### Learned Selector Picks (Trained on `71200101` ONLY, Never Held-Out)
- `small_gemm`: `sy_m712_mr42_n` (proven M711 small-shape specialist within 2.38% noise floor of `lean_mr4_n`)
- `medium_gemm`: `sy_m712_mr42_n` (`12.017 ms` training median)
- `small_fused`: `sy_m712_lean_mr4_f` (`11.078 ms` training median)
- `medium_fused`: `sy_m712_lean_mr4_f` (`17.546 ms` training median)

---

## 3. Complete Dev Comparison History (Both Attempts Recorded)

### Attempt 1 — Dev Seeds `71200997` & `71200998` (FAIL → NO-FREEZE)
- **M712:** paired econ `-943.1 ms`, v2.1 N=100 `0/8` (N=1,000 `2/8`), v1 N=100 `2/8`, worst per-job regression **`0.00%`** (vs M711 `+19.43%`).
- **M711:** paired econ `-321.7 ms`, v2.1 N=100 `2/8`, worst per-job `+19.43%`.
- **Disclosure:** On Attempt 1, the `M706_AS_INTENDED` column ran the wrong binary (`matrix_trial_shiyan_m711` instead of `matrix_trial_shiyan_m706`), yielding an invalid `+658.9 ms` econ with `allAnswerPassed = false`. Fixed before Attempt 2.

### Attempt 2 (Fresh-Seed Freeze Gate) — Dev Seeds `71200995` & `71200996` (FAIL → NO-FREEZE)
Shared baseline verified identical across all 4 strategies on all 8 workloads.

#### Strategy Totals (`N = 100`)
| Strategy | Paired Econ100 | v2.1 `N=100` Wins | v1 `N=100` Wins | Worst Per-Job Reg |
|---|---:|---:|---:|---:|
| `M705` | `-1,258.2 ms` (legacy) | — | `0/8` | `+3.30%` |
| `M706_AS_INTENDED` (real binary fixed) | `-916.6 ms` | `0/8` | `0/8` | `+13.80%` |
| **`M711`** | **`+404.2 ms`** | **`3/8`** | — | `+11.27%` |
| `M712` | `-1,067.2 ms` | `1/8` | `1/8` | **`0.00%`** |

#### Per-Workload M712 Table (`71200995` & `71200996`)
| Workload | Regime | Best Free | Pick | Deployed | Paired `Z_100` [CI] | Guard | v2.1 (100/1000) | Per-Job |
|---|---|---|---|---|---|---:|---|---:|
| `heldout-gemm-71200995-a` | `small_gemm` | `LIBXSMM/BLAS` | `mr42_n` | `openblas_dgemm` | `-468.2 [-503.7, -418.7]` | `153.9` | `false / false` | `0.00%` |
| `heldout-gemm-71200995-b` | `medium_gemm` | `LIBXSMM/BLAS` | `mr42_n` | `openblas_dgemm` | `-93.9 [-201.4, +484.4]` | `75.1` | `false / false` | `0.00%` |
| `heldout-fused-71200995-a` | `small_fused` | `EXPERT` | `lean_mr4_f` | `sy_m712_lean_mr4_f` | `+141.7 [+95.6, +200.1]` | `70.1` | **`true / true`** | `-14.79%` |
| `heldout-fused-71200995-b` | `medium_fused` | `EXPERT` | `lean_mr4_f` | `expert_openblas` | `-357.7 [-428.7, -282.0]` | `62.6` | `false / false` | `0.00%` |
| `heldout-gemm-71200996-a` | `small_gemm` | `DEFAULTS` | `mr42_n` | `defaults_naive` | `-134.8 [-199.0, -58.6]` | `68.4` | `false / false` | `0.00%` |
| `heldout-gemm-71200996-b` | `medium_gemm` | `EXPERT` | `mr42_n` | `expert_openblas` | `-111.5 [-158.6, -81.1]` | `111.1` | `false / false` | `0.00%` |
| `heldout-fused-71200996-a` | `small_fused` | `DEFAULTS` | `lean_mr4_f` | `defaults_naive` | `-157.4 [-267.3, -122.5]` | `80.8` | `false / false` | `0.00%` |
| `heldout-fused-71200996-b` | `medium_fused` | `EXPERT` | `lean_mr4_f` | `sy_m712_lean_mr4_f` | `+114.6 [+48.3, +211.1]` | `369.7` | `false / false` | `-11.54%` |

- **Held-out run:** **NOT RUN** (`scripts/run-m712-heldout.ts` enforces `M712_FREEZE_GATE_FAILED` in code).

---

## 4. Exact Diagnosis & Surgical M713 Convergence Plan

The 4-strategy side-by-side comparison isolates the exact win condition:
- **M711 already achieved `3/8` calibrated v2.1 N=100 wins and `+404.2 ms` paired econ** (beating M706 by `+1,320.8 ms`), failing ONLY on worst per-job regression (`+11.27%`).
- **M712 achieved `0.00%` worst per-job regression**, failing ONLY because:
  1. Higher amortized compile+archive overhead (`121.1 ms` vs M711's `73.1 ms`, `+48 ms` tax on every workload), and
  2. Asymmetric `waitForQuiet: true` on `t1` in `runM712PairedSearchProbe` (which penalized `cand` by `+3 ms` C-state wakeup whenever `candFirst = true`, triggering false `SKIP` / `REG_GUARD` on workloads where M711 got `DIRECT_DEPLOY`!).
- **M713 plan:** Combine **M711's exact fast lean binary & search probe (`exp = 73 ms`, `3/8` v2.1 wins, `+404 ms` paired econ)** with **ONLY M712's `bestFreeCandidate` fallback (`0.00%` worst regression)**, reusing M711's calibrated Protocol v2.1 engine byte-for-byte.

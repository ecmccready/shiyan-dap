# M708 — Predictive Gate, Workload-Aware K* Policy, Validated Cache, Verified-Experience Store (NO-FREEZE Dev Report)

**Freeze decision:** **NO-FREEZE** (held-out seed NOT drawn). The in-code M708 freeze gate failed on `disjointN100Wins = 0/8` (gate requires `>= 3/8`), `beatsM706AsIntended = false` (`-1,932.0 ms` vs `-343.6 ms`), and `worstPerJobRegPct = +8.05%` (gate requires `<= +5.0%`).

**Evidence status:** `CPU_LIVE` on this host (`x86_64`, AVX2+FMA, no AVX-512). Not a customer result; Virtual Silicon `SIMULATION_ONLY`; ECP5 `0/5`; physical board `needs real board`; billing writes disabled.

## 1. M707 Held-Out Diagnosis
- **(a) `gemm-b` (`defaults_naive` bug & slower-than-probe confirm):** In M707, `check-m707-one-path.ts` passed `expert_openblas` as `baselineCandidate`, whereas `run-m707-heldout.ts` passed `comparedCand` = `defaults_naive` when `DEFAULTS` won `bestPre`, deploying `defaults_naive` on fallback. M708 fixes all three structurally: `resolveNonNaiveFallback` guarantees fallback is ALWAYS the best non-naive free config (`expert_openblas` / `openblas_dgemm`), `evaluateM708PaybackController` refuses to confirm whenever candidate is slower than live expert probe by `> noiseFloorPct`, and `defaults_naive` is excluded from the search pool.
- **(b) `fused-a` & `fused-b` Interval-Width Decomposition:** In M707, `confirmM707PairedWithSearchReuse` checked `baseline.candidateId === "expert_openblas"` rather than execution key, disabling Stage-1 reuse when `LIBXSMM_OR_OPENBLAS` (`openblas_dgemm`) was the baseline. That left only `n = 4` confirmation samples, where the 95% median bootstrap CI equals `[min, max]`: one spike (`25.17 ms` on `fused-b`) added `+582 ms` to `shiyanCi100` (`[2239.8, 2822.0]`), and one spike (`42.47 ms` on `fused-a`) inflated `freeCi100` upper to `4,264.2 ms` (width `2,484.7 ms`). M708 matches reuse by `m708ExecutionKey` and runs fixed-length confirmation (`n = 9` with reuse, `n = 8` fresh, `alpha = 0.05`), shrinking CI widths down to `118–315 ms` on quiet workloads.
- **(c) `gemm-a` & `gemm-b` Kernel Check:** Direct core-2 benchmarks confirm `sy_m707_mr42_n` is `-31.5%` faster than OpenBLAS on `6x9x8 b=6000` (`9.26 ms` vs `13.52 ms`) and `-13.9%` faster on `15x16x15 b=1500` (`9.81 ms` vs `11.39 ms`). M707's `gemm-a` skip overhead (`-3.25%`, `65.3 ms` sunk) reflects the honest search + amortized compile cost when live probes saw noise.

## 2. M708 Architecture Implemented (Pillars A, B, C, D)
- **A. Structural Predictive Gate (`m708-decision-core.ts`):** Separate typed records (`M708CandidateExecRecord` vs `M708FallbackProbeRecord`), typed probe field (never parsed from notes), rejects missing/NaN/non-positive/`8 ms` fallback constant, estimates `P(candidate beats best free tool)` from paired probe differences blended with the verified-experience prior.
  - **Dev calibration:** Mean predicted `P = 0.85`, realized beat-free rate `1.00` (`8/8` Shiyan candidates beat free in median execution), **Brier score = `0.02`**.
- **B. Workload-Aware `K*` Policy (`m708-policy.ts`):** Evaluates `K* = argmin_K (T_compile + T_search + T_confirm + N * T_exec(K))` over candidates including best free config per shape class.
- **C. Shape-Class Validated Kernel Cache (`m708-cache.ts`):** Keyed by `sha256(hostSignature + kernelSourceSha256 + shapeClass)` with explicit invalidation tracking and live bit-exact checksum revalidation on hit.
  - **Cold miss (`COLD_MISS`, always billed):** `272.44 ms` (host profile `6.345 ms`, train `32.825 ms`, total `311.6 ms`, amortized/4 = `77.9 ms`).
  - **Warm hit (`WARM_HIT`, bit-exact revalidated):** `0 ms`.
- **D. Verified-Experience Store (`m708-experience-store.ts`):** Built from 8 committed sealed held-out receipts (`M699–M707`, 28 matrix observations, all SHA-256 verified and recorded):

| Shape Class | Obs | N=100 Wins | N=1000 Wins | Confirmed BETTER | Regressed | Empirical P(BETTER) | Mean N=100 Saving | Confidence | Learned Strategy Prior |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `small_gemm` | 7 | 1 | 2 | 2 | 3 | `0.600` | `-8.61%` | `0.778` | `CONFIRM_CANDIDATE` (`sy_m708_mr42_n`) |
| `large_gemm` | 7 | 1 | 1 | 1 | 6 | `0.333` | `-12.77%` | `0.778` | `SKIP_TO_BEST_FREE` |
| `small_fused` | 7 | 1 | 3 | 3 | 3 | `0.500` | `-7.45%` | `0.778` | `CONFIRM_CANDIDATE` (`sy_m708_lean_fused_f`) |
| `large_fused` | 7 | 0 | 1 | 1 | 5 | `0.400` | `-10.93%` | `0.778` | `CONFIRM_CANDIDATE` (`sy_m708_lean_fused_f`) |

## 3. Pre-Freeze Verification Checks
- **`scripts/check-m708-one-path.ts` (wired into CI):** **32/32 PASS** (missing/malformed/`8 ms` fail-loud, separate typed records, slower-than-probe skip, `defaults_naive` absent from pool, 12/12 `arm × workload` regressions, shape-class cache bit-exact revalidation, Verified-Experience Store provenance, forced-deploy bit-exact with billed costs, forced-fallback to `expert_openblas` even when `defaults_naive` passed as baseline).
- **1-workload end-to-end dry run (`run-m708-heldout.ts --dry-run --max-workloads 1 --seed 70800997`):** Passed cleanly (`exit 0`, zero crashes).

## 4. Dev Comparison Table (Seeds `70800997` & `70800998`, 8 Workloads, `docs/m708-dev-comparison.json`)
| System | Total N=100 Econ Value | Worst Deployed Per-Job Reg | Disjoint N=100 Wins | Shared Baseline Identical |
|---|---:|---:|---:|---|
| M705 | `-2,084.8 ms` | `+11.70%` | `0/8` | Yes |
| M706-as-intended | `-343.6 ms` | `+3.85%` | `0/8` | Yes |
| **M708 (A/B/C/D)** | `-1,932.0 ms` | `+8.05%` | **`0/8`** | Yes |

- **Hindsight decision quality (M708):** `5/8` (`62.5%`).
- **Why NO-FREEZE:** Strict `verdict === "BETTER"` against `AA = 4–9%` noise floor caused all 6 confirmed workloads to fall back to `expert_openblas` (paying `~250 ms` one-time cost with `0` Shiyan deployments), and even when deployed in v1 (`-985.3 ms`, beating M705 and M706-as-intended), N=100 joint bootstrap CI widths (`118–727 ms`) exceeded the post-overhead N=100 net saving (`0/8` disjoint). No held-out seed was drawn.

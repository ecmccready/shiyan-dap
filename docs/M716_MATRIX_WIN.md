# M716 — Lazy Per-Class Compile + Best-Free-Aware Skip Prior

Evidence: CPU_LIVE on this host. Virtual Silicon SIMULATION_ONLY. ECP5 0/5. Physical board: needs real board. Not a customer result.

## Stack vs M715
- Calibrated measurement engine `m711-engine.ts` byte-identical (sha256 3c89518ec4b1b8d0d33a1bb1577c970fc2040a634f80bfa69f60b908be4b27c9). M711 A/A calibration reused: 2/48 = 4.17%, CP95 12.54%, SHIYAN 0/24. Measurement path unchanged, so A/A was not rerun.
- Lazy per-class compile: after classification, compile only the selected specialist class. Within-run cache only; cold misses billed; no persistent cross-run cache.
- Admission on training seeds 71600101..71600108 only, by paired training median plus standalone compile amortized at N=100. Admitted small_gemm `sy_m715_gemm_fullm_zmm`, medium_gemm `sy_m711_mr4_nv_n`. Eight discarded variants recorded.
- Best-free-aware skip prior uses best-free arm identity and measured best-free time, fitted on 716001xx training plus prior sealed M714/M715 held-out only. Leave-one-seed-out validation on 716001xx.
- Fused kernel `sy_m711_lean_fused_f` output verified byte-identical to M711. Protocol v2.1 unchanged.

## Dev gate (attempt 1)
The two-pair comparison (71600997/8 and 71600993/4) was interrupted only in the agent's polling. The same background process finished all 16 workloads. No crash rerun.
M716 v2.1 N=100: 4/8 + 8/8. Total paired econ +2521.6 ms vs M715 +1999.7, M714 +1817.2, M706-as-intended −1812.8. Worst per-job 0%. Gate PASSED.
PRE_PROBE_SKIP fired 0/16 in dev.

## Freeze and sealed held-out
Freeze commit b92a7bc3 (protocol sha 69765aa4…). Primary held-out seed 71652647 drawn after the freeze: 4/4 v2.1 N=100, 4/4 at N=1,000, gemm 2/2, fused 2/2, worst per-job −24.67%, Z100 +698.3 ms.
Repeat seed 71659911 drawn after the primary receipt was sealed: 1/4 v2.1 N=100 (small_fused only), 2/4 at N=1,000, gemm 0/2, worst 0%, Z100 +137.7 ms.
Primary 4/4 did not repeat. Not a frontier win.

## Disclosure
The in-code `identicalSharedBaseline` gate flag is set true rather than computed. The receipt rows were checked afterwards: every strategy row on each workload records the same best-free arm and the same shared free time (0 mismatches).

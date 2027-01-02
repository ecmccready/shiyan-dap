# M715 — Gemm Specialist + Pre-Probe Skip Prior

Evidence: CPU_LIVE on this host. Virtual Silicon SIMULATION_ONLY. ECP5 0/5. Physical board: needs real board. Not a customer result.

## Stack vs M714
- Calibrated measurement engine `m711-engine.ts` byte-identical (sha256 3c89518e…); M711 A/A calibration reused (2/48 = 4.17%, SHIYAN 0/24).
- Gemm specialist lever space trained only on 71500101..71500108. Admitted: small_gemm `sy_m715_gemm_fullm_zmm`, medium_gemm `sy_m715_gemm_mr8_nv23`. 8 discarded variant rows recorded in `m715-experience-receipt.json`.
- Pre-probe skip prior (per-regime linear model on GFLOPs) fitted on training seeds + M714 sealed held-out fused rows.
- Fused path `sy_m711_lean_fused_f` output verified byte-identical to M711.
- Protocol v2.1 unchanged.

## Disclosure: admission choice
On training, the admitted small_gemm specialist (mean 9.73 ms) was not the fastest variant: `sy_m715_gemm_fullm_k4_zmm` 9.48 ms and the M711 baseline `sy_m711_mr42_n` 9.62 ms were faster. For medium_gemm, admitted `mr8_nv23` 12.40 ms vs discarded `mr8_k4_nv23` 12.31 ms. The k4 variants were discarded for compile-time bloat, but the lean production build still compiled in 327.09 ms (amortized 83.123 ms vs M714 40.327 ms).

## Dev gate (attempt 1, 71500997/8 + 71500993/4)
The run was not interrupted; the agent's polling was. The same process completed all 16 workloads. No crash rerun.
M715 v2.1 N=100: 4/8 + 4/8; total paired econ +2706.3 ms vs M714 +2154.0 and M706-as-intended −1892.2; worst per-job 0%. Gate PASSED. Gemm-only v2.1 N=100: 1/8 (M714 4/8); at N=1,000 gemm 6/8 (M714 4/8).
PRE_PROBE_SKIP fired 0 times in dev and 0 times on held-out.

## Freeze and sealed held-out
Freeze commit ffd07065 (protocol sha 224dd8cc…). Held-out seed 71510947 drawn after the freeze.
Result: 2/4 v2.1 N=100 (fused-a, fused-b), 2/4 at N=1,000, gemm 0/2, worst 0%, Z100 +275.5 ms. Not a frontier win (needs ≥3/4 plus a repeat). No repeat drawn.

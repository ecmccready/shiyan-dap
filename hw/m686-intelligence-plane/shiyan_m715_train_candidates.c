/*
 * M715 Shiyan Gemm-Specialist + Fused Kernels (CPU_LIVE):
 *  - Fused path: sy_m711_lean_fused_f (BYTE-IDENTICAL in behavior to M711/M714)
 *  - Gemm specialist lever space (trained strictly on 715001xx seeds):
 *      1) sy_m715_gemm_fullm_zmm:    Full-M register-blocked AVX-512 microkernel for small_gemm (m<=10), single pass over B, k-unroll 2
 *      2) sy_m715_gemm_fullm_k4_zmm: Full-M register-blocked AVX-512 microkernel for small_gemm (m<=10), k-unroll 4, scalar-9th for n=9
 *      3) sy_m715_gemm_mr8_nv23:     Branchless split nv=2 (MR=8) / nv=3 (MR=6) AVX-512 microkernel with multi-row tails (4/2/1), k-unroll 2
 *      4) sy_m715_gemm_mr8_k4_nv23:  Branchless split nv=2 (MR=8) / nv=3 (MR=8) AVX-512 microkernel with multi-row tails (6/4/2/1), k-unroll 4
 *      5) sy_m715_gemm_avx2_mr6:     256-bit AVX2 YMM microkernel (tests avoiding AVX-512 frequency downclocking)
 *      6) sy_m715_gemm_packb_mr6:    B-packing into 64B-aligned scratchpad + MR=6 AVX-512 (tests packing vs packing-skip)
 *      7) sy_m711_mr42_n / sy_m711_mr4_nv_n: retained baseline variants for direct A/B comparison
 */
#define _POSIX_C_SOURCE 200809L
#pragma STDC FP_CONTRACT ON
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

static inline double now_ns_d(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return (double)t.tv_sec * 1e9 + (double)t.tv_nsec;
}

#if defined(__AVX512F__)
typedef double v8d __attribute__((vector_size(64)));
typedef double v8du __attribute__((vector_size(64), aligned(1)));
typedef uint8_t mask8_t;

static inline v8d v8_zero(void) { return (v8d){0, 0, 0, 0, 0, 0, 0, 0}; }
static inline v8d v8_bcast(double x) { return (v8d){x, x, x, x, x, x, x, x}; }
static inline v8d v8_loadu(const double *p) { return *(const v8du *)p; }
static inline void v8_storeu(double *p, v8d v) { *(v8du *)p = v; }
static inline v8d v8_maskz_loadu(mask8_t m, const double *p) { return __builtin_ia32_loadupd512_mask(p, v8_zero(), m); }
static inline void v8_mask_storeu(double *p, mask8_t m, v8d v) { __builtin_ia32_storeupd512_mask(p, v, m); }
static inline v8d v8_max(v8d a, v8d b) { return __builtin_ia32_maxpd512_mask(a, b, v8_zero(), (mask8_t)0xff, 4); }
static inline mask8_t make_mask(int rem) { return rem >= 8 ? (mask8_t)0xff : (rem <= 0 ? (mask8_t)0x00 : (mask8_t)((1u << rem) - 1u)); }

/* ===== BYTE-IDENTICAL M711 FUSED & BASELINE KERNELS ===== */
__attribute__((noinline))
static void sy_m711_nv1(const double * __restrict A, const double * __restrict B,
                        double * __restrict C, const double * __restrict bias,
                        int batch, int m, int n, int k, int fused) {
  const mask8_t m0 = make_mask(n);
  const v8d bv0 = fused ? v8_maskz_loadu(m0, bias) : v8_zero();
  const v8d z0 = v8_zero();
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 4 <= m; i0 += 4) {
      v8d c0 = bv0, c1 = bv0, c2 = bv0, c3 = bv0;
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k;
      for (int kk = 0; kk < k; kk++) {
        const v8d bv = v8_maskz_loadu(m0, Bb + (size_t)kk * n);
        c0 += v8_bcast(a0[kk]) * bv; c1 += v8_bcast(a1[kk]) * bv;
        c2 += v8_bcast(a2[kk]) * bv; c3 += v8_bcast(a3[kk]) * bv;
      }
      if (fused) { c0 = v8_max(c0, z0); c1 = v8_max(c1, z0); c2 = v8_max(c2, z0); c3 = v8_max(c3, z0); }
      v8_mask_storeu(Cb + (size_t)i0 * n, m0, c0);
      v8_mask_storeu(Cb + (size_t)(i0 + 1) * n, m0, c1);
      v8_mask_storeu(Cb + (size_t)(i0 + 2) * n, m0, c2);
      v8_mask_storeu(Cb + (size_t)(i0 + 3) * n, m0, c3);
    }
    for (; i0 < m; i0++) {
      v8d c0 = bv0;
      const double *a0 = Ab + (size_t)i0 * k;
      for (int kk = 0; kk < k; kk++) c0 += v8_bcast(a0[kk]) * v8_maskz_loadu(m0, Bb + (size_t)kk * n);
      if (fused) c0 = v8_max(c0, z0);
      v8_mask_storeu(Cb + (size_t)i0 * n, m0, c0);
    }
  }
}

__attribute__((noinline))
static void sy_m711_nv23(const double * __restrict A, const double * __restrict B,
                         double * __restrict C, const double * __restrict bias,
                         int batch, int m, int n, int k, int fused) {
  const int nv = (n + 7) >> 3;
  const mask8_t m1 = make_mask(n - 8);
  const mask8_t m2 = nv >= 3 ? make_mask(n - 16) : (mask8_t)0;
  const v8d bv0 = fused ? v8_loadu(bias) : v8_zero();
  const v8d bv1 = fused ? v8_maskz_loadu(m1, bias + 8) : v8_zero();
  const v8d bv2 = (fused && nv >= 3) ? v8_maskz_loadu(m2, bias + 16) : v8_zero();
  const v8d z0 = v8_zero();
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 4 <= m; i0 += 4) {
      v8d c00 = bv0, c10 = bv0, c20 = bv0, c30 = bv0;
      v8d c01 = bv1, c11 = bv1, c21 = bv1, c31 = bv1;
      v8d c02 = bv2, c12 = bv2, c22 = bv2, c32 = bv2;
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k;
      for (int kk = 0; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d b0 = v8_loadu(Bk), b1 = v8_maskz_loadu(m1, Bk + 8);
        const v8d va0 = v8_bcast(a0[kk]), va1 = v8_bcast(a1[kk]), va2 = v8_bcast(a2[kk]), va3 = v8_bcast(a3[kk]);
        c00 += va0 * b0; c10 += va1 * b0; c20 += va2 * b0; c30 += va3 * b0;
        c01 += va0 * b1; c11 += va1 * b1; c21 += va2 * b1; c31 += va3 * b1;
        if (nv >= 3) {
          const v8d b2 = v8_maskz_loadu(m2, Bk + 16);
          c02 += va0 * b2; c12 += va1 * b2; c22 += va2 * b2; c32 += va3 * b2;
        }
      }
      if (fused) {
        c00 = v8_max(c00, z0); c10 = v8_max(c10, z0); c20 = v8_max(c20, z0); c30 = v8_max(c30, z0);
        c01 = v8_max(c01, z0); c11 = v8_max(c11, z0); c21 = v8_max(c21, z0); c31 = v8_max(c31, z0);
        if (nv >= 3) { c02 = v8_max(c02, z0); c12 = v8_max(c12, z0); c22 = v8_max(c22, z0); c32 = v8_max(c32, z0); }
      }
      v8_storeu(Cb + (size_t)i0 * n, c00); v8_mask_storeu(Cb + (size_t)i0 * n + 8, m1, c01);
      v8_storeu(Cb + (size_t)(i0 + 1) * n, c10); v8_mask_storeu(Cb + (size_t)(i0 + 1) * n + 8, m1, c11);
      v8_storeu(Cb + (size_t)(i0 + 2) * n, c20); v8_mask_storeu(Cb + (size_t)(i0 + 2) * n + 8, m1, c21);
      v8_storeu(Cb + (size_t)(i0 + 3) * n, c30); v8_mask_storeu(Cb + (size_t)(i0 + 3) * n + 8, m1, c31);
      if (nv >= 3) {
        v8_mask_storeu(Cb + (size_t)i0 * n + 16, m2, c02);
        v8_mask_storeu(Cb + (size_t)(i0 + 1) * n + 16, m2, c12);
        v8_mask_storeu(Cb + (size_t)(i0 + 2) * n + 16, m2, c22);
        v8_mask_storeu(Cb + (size_t)(i0 + 3) * n + 16, m2, c32);
      }
    }
    for (; i0 < m; i0++) {
      v8d c0 = bv0, c1 = bv1, c2 = bv2;
      const double *a0 = Ab + (size_t)i0 * k;
      for (int kk = 0; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d va = v8_bcast(a0[kk]);
        c0 += va * v8_loadu(Bk); c1 += va * v8_maskz_loadu(m1, Bk + 8);
        if (nv >= 3) c2 += va * v8_maskz_loadu(m2, Bk + 16);
      }
      if (fused) { c0 = v8_max(c0, z0); c1 = v8_max(c1, z0); if (nv >= 3) c2 = v8_max(c2, z0); }
      v8_storeu(Cb + (size_t)i0 * n, c0); v8_mask_storeu(Cb + (size_t)i0 * n + 8, m1, c1);
      if (nv >= 3) v8_mask_storeu(Cb + (size_t)i0 * n + 16, m2, c2);
    }
  }
}

/* ===== M715 GEMM SPECIALIST 1 & 2: FULL-M REGISTER-BLOCKED SMALL GEMM (m in [5..9], n in [5..9]) ===== */
#define FULLM_NV1_STEP(kk_idx, Bptr, M_CONST) do { \
  const v8d bv = (n == 8) ? v8_loadu((Bptr)) : v8_maskz_loadu(m0, (Bptr)); \
  c0 += v8_bcast(a0[(kk_idx)]) * bv; \
  c1 += v8_bcast(a1[(kk_idx)]) * bv; \
  c2 += v8_bcast(a2[(kk_idx)]) * bv; \
  c3 += v8_bcast(a3[(kk_idx)]) * bv; \
  c4 += v8_bcast(a4[(kk_idx)]) * bv; \
  if (M_CONST >= 6) c5 += v8_bcast(a5[(kk_idx)]) * bv; \
  if (M_CONST >= 7) c6 += v8_bcast(a6[(kk_idx)]) * bv; \
  if (M_CONST >= 8) c7 += v8_bcast(a7[(kk_idx)]) * bv; \
  if (M_CONST >= 9) c8 += v8_bcast(a8[(kk_idx)]) * bv; \
} while (0)

#define DEFINE_FULLM_NV1(M_CONST, KUNROLL) \
__attribute__((noinline)) \
static void sy_m715_fullm_m##M_CONST##_u##KUNROLL(const double * __restrict A, const double * __restrict B, \
                                                  double * __restrict C, int batch, int n, int k) { \
  const mask8_t m0 = make_mask(n); \
  const size_t sA = (size_t)(M_CONST) * k, sB = (size_t)k * n, sC = (size_t)(M_CONST) * n; \
  for (int b = 0; b < batch; b++) { \
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB; \
    double *Cb = C + (size_t)b * sC; \
    const double *a0 = Ab, *a1 = Ab + k, *a2 = Ab + 2 * k, *a3 = Ab + 3 * k, *a4 = Ab + 4 * k; \
    const double *a5 = (M_CONST >= 6) ? Ab + 5 * k : Ab; \
    const double *a6 = (M_CONST >= 7) ? Ab + 6 * k : Ab; \
    const double *a7 = (M_CONST >= 8) ? Ab + 7 * k : Ab; \
    const double *a8 = (M_CONST >= 9) ? Ab + 8 * k : Ab; \
    v8d c0 = v8_zero(), c1 = v8_zero(), c2 = v8_zero(), c3 = v8_zero(), c4 = v8_zero(); \
    v8d c5 = v8_zero(), c6 = v8_zero(), c7 = v8_zero(), c8 = v8_zero(); \
    int kk = 0; \
    if (KUNROLL == 4) { \
      for (; kk + 4 <= k; kk += 4) { \
        const double *Bk = Bb + (size_t)kk * n; \
        FULLM_NV1_STEP(kk, Bk, M_CONST); \
        FULLM_NV1_STEP(kk + 1, Bk + n, M_CONST); \
        FULLM_NV1_STEP(kk + 2, Bk + 2 * n, M_CONST); \
        FULLM_NV1_STEP(kk + 3, Bk + 3 * n, M_CONST); \
      } \
    } else { \
      for (; kk + 2 <= k; kk += 2) { \
        const double *Bk = Bb + (size_t)kk * n; \
        FULLM_NV1_STEP(kk, Bk, M_CONST); \
        FULLM_NV1_STEP(kk + 1, Bk + n, M_CONST); \
      } \
    } \
    for (; kk < k; kk++) { \
      FULLM_NV1_STEP(kk, Bb + (size_t)kk * n, M_CONST); \
    } \
    if (n == 8) { \
      v8_storeu(Cb, c0); v8_storeu(Cb + n, c1); v8_storeu(Cb + 2 * n, c2); v8_storeu(Cb + 3 * n, c3); v8_storeu(Cb + 4 * n, c4); \
      if (M_CONST >= 6) v8_storeu(Cb + 5 * n, c5); \
      if (M_CONST >= 7) v8_storeu(Cb + 6 * n, c6); \
      if (M_CONST >= 8) v8_storeu(Cb + 7 * n, c7); \
      if (M_CONST >= 9) v8_storeu(Cb + 8 * n, c8); \
    } else { \
      v8_mask_storeu(Cb, m0, c0); v8_mask_storeu(Cb + n, m0, c1); v8_mask_storeu(Cb + 2 * n, m0, c2); \
      v8_mask_storeu(Cb + 3 * n, m0, c3); v8_mask_storeu(Cb + 4 * n, m0, c4); \
      if (M_CONST >= 6) v8_mask_storeu(Cb + 5 * n, m0, c5); \
      if (M_CONST >= 7) v8_mask_storeu(Cb + 6 * n, m0, c6); \
      if (M_CONST >= 8) v8_mask_storeu(Cb + 7 * n, m0, c7); \
      if (M_CONST >= 9) v8_mask_storeu(Cb + 8 * n, m0, c8); \
    } \
  } \
}

DEFINE_FULLM_NV1(5, 2)
DEFINE_FULLM_NV1(6, 2)
DEFINE_FULLM_NV1(7, 2)
DEFINE_FULLM_NV1(8, 2)
DEFINE_FULLM_NV1(9, 2)
DEFINE_FULLM_NV1(5, 4)
DEFINE_FULLM_NV1(6, 4)
DEFINE_FULLM_NV1(7, 4)
DEFINE_FULLM_NV1(8, 4)
DEFINE_FULLM_NV1(9, 4)

/* Special fast path for small_gemm with n == 9: 8-wide unmasked ZMM + 9th scalar column, full-M in registers! */
__attribute__((noinline))
static void sy_m715_fullm_n9(const double * __restrict A, const double * __restrict B,
                             double * __restrict C, int batch, int m, int k) {
  const size_t sA = (size_t)m * k, sB = (size_t)k * 9, sC = (size_t)m * 9;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    v8d c0 = v8_zero(), c1 = v8_zero(), c2 = v8_zero(), c3 = v8_zero(), c4 = v8_zero();
    v8d c5 = v8_zero(), c6 = v8_zero(), c7 = v8_zero(), c8 = v8_zero();
    double s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, s5 = 0, s6 = 0, s7 = 0, s8 = 0;
    const double *a0 = Ab, *a1 = Ab + k, *a2 = Ab + 2 * k, *a3 = Ab + 3 * k, *a4 = Ab + 4 * k;
    const double *a5 = m >= 6 ? Ab + 5 * k : Ab, *a6 = m >= 7 ? Ab + 6 * k : Ab;
    const double *a7 = m >= 8 ? Ab + 7 * k : Ab, *a8 = m >= 9 ? Ab + 8 * k : Ab;
    for (int kk = 0; kk < k; kk++) {
      const double *Bk = Bb + (size_t)kk * 9;
      const v8d bv = v8_loadu(Bk);
      const double b8 = Bk[8];
      double v;
      v = a0[kk]; c0 += v8_bcast(v) * bv; s0 += v * b8;
      v = a1[kk]; c1 += v8_bcast(v) * bv; s1 += v * b8;
      v = a2[kk]; c2 += v8_bcast(v) * bv; s2 += v * b8;
      v = a3[kk]; c3 += v8_bcast(v) * bv; s3 += v * b8;
      v = a4[kk]; c4 += v8_bcast(v) * bv; s4 += v * b8;
      if (m >= 6) { v = a5[kk]; c5 += v8_bcast(v) * bv; s5 += v * b8; }
      if (m >= 7) { v = a6[kk]; c6 += v8_bcast(v) * bv; s6 += v * b8; }
      if (m >= 8) { v = a7[kk]; c7 += v8_bcast(v) * bv; s7 += v * b8; }
      if (m >= 9) { v = a8[kk]; c8 += v8_bcast(v) * bv; s8 += v * b8; }
    }
    v8_storeu(Cb, c0); Cb[8] = s0;
    v8_storeu(Cb + 9, c1); Cb[17] = s1;
    v8_storeu(Cb + 18, c2); Cb[26] = s2;
    v8_storeu(Cb + 27, c3); Cb[35] = s3;
    v8_storeu(Cb + 36, c4); Cb[44] = s4;
    if (m >= 6) { v8_storeu(Cb + 45, c5); Cb[53] = s5; }
    if (m >= 7) { v8_storeu(Cb + 54, c6); Cb[62] = s6; }
    if (m >= 8) { v8_storeu(Cb + 63, c7); Cb[71] = s7; }
    if (m >= 9) { v8_storeu(Cb + 72, c8); Cb[80] = s8; }
  }
}

/* ===== M715 GEMM SPECIALIST 3 & 4: BRANCHLESS SPLIT NV=2 (MR=8) AND NV=3 (MR=6 / MR=8) WITH MULTI-ROW TAILS ===== */
#define NV2_ROW_STEP(kk_idx, Bptr, MR_N) do { \
  const v8d b0 = v8_loadu((Bptr)); \
  const v8d b1 = (n == 16) ? v8_loadu((Bptr) + 8) : v8_maskz_loadu(m1, (Bptr) + 8); \
  v8d va; \
  va = v8_bcast(a0[(kk_idx)]); c00 += va * b0; c01 += va * b1; \
  if (MR_N >= 2) { va = v8_bcast(a1[(kk_idx)]); c10 += va * b0; c11 += va * b1; } \
  if (MR_N >= 3) { va = v8_bcast(a2[(kk_idx)]); c20 += va * b0; c21 += va * b1; } \
  if (MR_N >= 4) { va = v8_bcast(a3[(kk_idx)]); c30 += va * b0; c31 += va * b1; } \
  if (MR_N >= 5) { va = v8_bcast(a4[(kk_idx)]); c40 += va * b0; c41 += va * b1; } \
  if (MR_N >= 6) { va = v8_bcast(a5[(kk_idx)]); c50 += va * b0; c51 += va * b1; } \
  if (MR_N >= 7) { va = v8_bcast(a6[(kk_idx)]); c60 += va * b0; c61 += va * b1; } \
  if (MR_N >= 8) { va = v8_bcast(a7[(kk_idx)]); c70 += va * b0; c71 += va * b1; } \
} while (0)

#define RUN_NV2_BLOCK(MR_N, KUNROLL) do { \
  const double *a0 = Ab + (size_t)i0 * k; \
  const double *a1 = a0 + k, *a2 = a0 + 2 * k, *a3 = a0 + 3 * k; \
  const double *a4 = a0 + 4 * k, *a5 = a0 + 5 * k, *a6 = a0 + 6 * k, *a7 = a0 + 7 * k; \
  v8d c00 = v8_zero(), c01 = v8_zero(), c10 = v8_zero(), c11 = v8_zero(); \
  v8d c20 = v8_zero(), c21 = v8_zero(), c30 = v8_zero(), c31 = v8_zero(); \
  v8d c40 = v8_zero(), c41 = v8_zero(), c50 = v8_zero(), c51 = v8_zero(); \
  v8d c60 = v8_zero(), c61 = v8_zero(), c70 = v8_zero(), c71 = v8_zero(); \
  int kk = 0; \
  if (KUNROLL == 4) { \
    for (; kk + 4 <= k; kk += 4) { \
      const double *Bk = Bb + (size_t)kk * n; \
      NV2_ROW_STEP(kk, Bk, MR_N); NV2_ROW_STEP(kk + 1, Bk + n, MR_N); \
      NV2_ROW_STEP(kk + 2, Bk + 2 * n, MR_N); NV2_ROW_STEP(kk + 3, Bk + 3 * n, MR_N); \
    } \
  } else { \
    for (; kk + 2 <= k; kk += 2) { \
      const double *Bk = Bb + (size_t)kk * n; \
      NV2_ROW_STEP(kk, Bk, MR_N); NV2_ROW_STEP(kk + 1, Bk + n, MR_N); \
    } \
  } \
  for (; kk < k; kk++) NV2_ROW_STEP(kk, Bb + (size_t)kk * n, MR_N); \
  double *C0 = Cb + (size_t)i0 * n; \
  v8_storeu(C0, c00); v8_mask_storeu(C0 + 8, m1, c01); \
  if (MR_N >= 2) { v8_storeu(C0 + n, c10); v8_mask_storeu(C0 + n + 8, m1, c11); } \
  if (MR_N >= 3) { v8_storeu(C0 + 2 * n, c20); v8_mask_storeu(C0 + 2 * n + 8, m1, c21); } \
  if (MR_N >= 4) { v8_storeu(C0 + 3 * n, c30); v8_mask_storeu(C0 + 3 * n + 8, m1, c31); } \
  if (MR_N >= 5) { v8_storeu(C0 + 4 * n, c40); v8_mask_storeu(C0 + 4 * n + 8, m1, c41); } \
  if (MR_N >= 6) { v8_storeu(C0 + 5 * n, c50); v8_mask_storeu(C0 + 5 * n + 8, m1, c51); } \
  if (MR_N >= 7) { v8_storeu(C0 + 6 * n, c60); v8_mask_storeu(C0 + 6 * n + 8, m1, c61); } \
  if (MR_N >= 8) { v8_storeu(C0 + 7 * n, c70); v8_mask_storeu(C0 + 7 * n + 8, m1, c71); } \
  i0 += (MR_N); \
} while (0)

__attribute__((noinline))
static void sy_m715_nv2_mr8_u2(const double * __restrict A, const double * __restrict B,
                               double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m1 = make_mask(n - 8);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    while (i0 + 8 <= m) RUN_NV2_BLOCK(8, 2);
    if (i0 + 6 <= m) RUN_NV2_BLOCK(6, 2);
    if (i0 + 4 <= m) RUN_NV2_BLOCK(4, 2);
    if (i0 + 2 <= m) RUN_NV2_BLOCK(2, 2);
    if (i0 < m) RUN_NV2_BLOCK(1, 2);
  }
}

__attribute__((noinline))
static void sy_m715_nv2_mr8_u4(const double * __restrict A, const double * __restrict B,
                               double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m1 = make_mask(n - 8);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    while (i0 + 8 <= m) RUN_NV2_BLOCK(8, 4);
    if (i0 + 6 <= m) RUN_NV2_BLOCK(6, 4);
    if (i0 + 4 <= m) RUN_NV2_BLOCK(4, 4);
    if (i0 + 2 <= m) RUN_NV2_BLOCK(2, 4);
    if (i0 < m) RUN_NV2_BLOCK(1, 4);
  }
}

#define NV3_ROW_STEP(kk_idx, Bptr, MR_N) do { \
  const v8d b0 = v8_loadu((Bptr)); \
  const v8d b1 = v8_loadu((Bptr) + 8); \
  const v8d b2 = v8_maskz_loadu(m2, (Bptr) + 16); \
  v8d va; \
  va = v8_bcast(a0[(kk_idx)]); c00 += va * b0; c01 += va * b1; c02 += va * b2; \
  if (MR_N >= 2) { va = v8_bcast(a1[(kk_idx)]); c10 += va * b0; c11 += va * b1; c12 += va * b2; } \
  if (MR_N >= 3) { va = v8_bcast(a2[(kk_idx)]); c20 += va * b0; c21 += va * b1; c22 += va * b2; } \
  if (MR_N >= 4) { va = v8_bcast(a3[(kk_idx)]); c30 += va * b0; c31 += va * b1; c32 += va * b2; } \
  if (MR_N >= 5) { va = v8_bcast(a4[(kk_idx)]); c40 += va * b0; c41 += va * b1; c42 += va * b2; } \
  if (MR_N >= 6) { va = v8_bcast(a5[(kk_idx)]); c50 += va * b0; c51 += va * b1; c52 += va * b2; } \
  if (MR_N >= 7) { va = v8_bcast(a6[(kk_idx)]); c60 += va * b0; c61 += va * b1; c62 += va * b2; } \
  if (MR_N >= 8) { va = v8_bcast(a7[(kk_idx)]); c70 += va * b0; c71 += va * b1; c72 += va * b2; } \
} while (0)

#define RUN_NV3_BLOCK(MR_N, KUNROLL) do { \
  const double *a0 = Ab + (size_t)i0 * k; \
  const double *a1 = a0 + k, *a2 = a0 + 2 * k, *a3 = a0 + 3 * k; \
  const double *a4 = a0 + 4 * k, *a5 = a0 + 5 * k, *a6 = a0 + 6 * k, *a7 = a0 + 7 * k; \
  v8d c00 = v8_zero(), c01 = v8_zero(), c02 = v8_zero(); \
  v8d c10 = v8_zero(), c11 = v8_zero(), c12 = v8_zero(); \
  v8d c20 = v8_zero(), c21 = v8_zero(), c22 = v8_zero(); \
  v8d c30 = v8_zero(), c31 = v8_zero(), c32 = v8_zero(); \
  v8d c40 = v8_zero(), c41 = v8_zero(), c42 = v8_zero(); \
  v8d c50 = v8_zero(), c51 = v8_zero(), c52 = v8_zero(); \
  v8d c60 = v8_zero(), c61 = v8_zero(), c62 = v8_zero(); \
  v8d c70 = v8_zero(), c71 = v8_zero(), c72 = v8_zero(); \
  int kk = 0; \
  if (KUNROLL == 4) { \
    for (; kk + 4 <= k; kk += 4) { \
      const double *Bk = Bb + (size_t)kk * n; \
      NV3_ROW_STEP(kk, Bk, MR_N); NV3_ROW_STEP(kk + 1, Bk + n, MR_N); \
      NV3_ROW_STEP(kk + 2, Bk + 2 * n, MR_N); NV3_ROW_STEP(kk + 3, Bk + 3 * n, MR_N); \
    } \
  } else { \
    for (; kk + 2 <= k; kk += 2) { \
      const double *Bk = Bb + (size_t)kk * n; \
      NV3_ROW_STEP(kk, Bk, MR_N); NV3_ROW_STEP(kk + 1, Bk + n, MR_N); \
    } \
  } \
  for (; kk < k; kk++) NV3_ROW_STEP(kk, Bb + (size_t)kk * n, MR_N); \
  double *C0 = Cb + (size_t)i0 * n; \
  v8_storeu(C0, c00); v8_storeu(C0 + 8, c01); v8_mask_storeu(C0 + 16, m2, c02); \
  if (MR_N >= 2) { v8_storeu(C0 + n, c10); v8_storeu(C0 + n + 8, c11); v8_mask_storeu(C0 + n + 16, m2, c12); } \
  if (MR_N >= 3) { v8_storeu(C0 + 2 * n, c20); v8_storeu(C0 + 2 * n + 8, c21); v8_mask_storeu(C0 + 2 * n + 16, m2, c22); } \
  if (MR_N >= 4) { v8_storeu(C0 + 3 * n, c30); v8_storeu(C0 + 3 * n + 8, c31); v8_mask_storeu(C0 + 3 * n + 16, m2, c32); } \
  if (MR_N >= 5) { v8_storeu(C0 + 4 * n, c40); v8_storeu(C0 + 4 * n + 8, c41); v8_mask_storeu(C0 + 4 * n + 16, m2, c42); } \
  if (MR_N >= 6) { v8_storeu(C0 + 5 * n, c50); v8_storeu(C0 + 5 * n + 8, c51); v8_mask_storeu(C0 + 5 * n + 16, m2, c52); } \
  if (MR_N >= 7) { v8_storeu(C0 + 6 * n, c60); v8_storeu(C0 + 6 * n + 8, c61); v8_mask_storeu(C0 + 6 * n + 16, m2, c62); } \
  if (MR_N >= 8) { v8_storeu(C0 + 7 * n, c70); v8_storeu(C0 + 7 * n + 8, c71); v8_mask_storeu(C0 + 7 * n + 16, m2, c72); } \
  i0 += (MR_N); \
} while (0)

__attribute__((noinline))
static void sy_m715_nv3_mr6_u2(const double * __restrict A, const double * __restrict B,
                               double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m2 = make_mask(n - 16);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    while (i0 + 6 <= m) RUN_NV3_BLOCK(6, 2);
    if (i0 + 4 <= m) RUN_NV3_BLOCK(4, 2);
    if (i0 + 2 <= m) RUN_NV3_BLOCK(2, 2);
    if (i0 < m) RUN_NV3_BLOCK(1, 2);
  }
}

__attribute__((noinline))
static void sy_m715_nv3_mr8_u4(const double * __restrict A, const double * __restrict B,
                               double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m2 = make_mask(n - 16);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    while (i0 + 8 <= m) RUN_NV3_BLOCK(8, 4);
    if (i0 + 6 <= m) RUN_NV3_BLOCK(6, 4);
    if (i0 + 4 <= m) RUN_NV3_BLOCK(4, 4);
    if (i0 + 2 <= m) RUN_NV3_BLOCK(2, 4);
    if (i0 < m) RUN_NV3_BLOCK(1, 4);
  }
}

/* ===== M715 GEMM SPECIALIST 6: PACK-B + MR=6 (tests packing vs packing-skip) ===== */
__attribute__((noinline))
static void sy_m715_packb_mr6(const double * __restrict A, const double * __restrict B,
                              double * __restrict C, int batch, int m, int n, int k) {
  const int nv = (n + 7) >> 3;
  const int npad = nv * 8;
  double bp[32 * 24] __attribute__((aligned(64)));
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  const mask8_t mlast = make_mask(n - (nv - 1) * 8);
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    for (int kk = 0; kk < k; kk++) {
      memcpy(bp + (size_t)kk * npad, Bb + (size_t)kk * n, (size_t)n * sizeof(double));
      for (int j = n; j < npad; j++) bp[(size_t)kk * npad + j] = 0.0;
    }
    int i0 = 0;
    for (; i0 + 6 <= m; i0 += 6) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k, *a4 = a3 + k, *a5 = a4 + k;
      for (int v = 0; v < nv; v++) {
        v8d c0 = v8_zero(), c1 = v8_zero(), c2 = v8_zero(), c3 = v8_zero(), c4 = v8_zero(), c5 = v8_zero();
        for (int kk = 0; kk < k; kk++) {
          const v8d bv = v8_loadu(bp + (size_t)kk * npad + v * 8);
          c0 += v8_bcast(a0[kk]) * bv; c1 += v8_bcast(a1[kk]) * bv; c2 += v8_bcast(a2[kk]) * bv;
          c3 += v8_bcast(a3[kk]) * bv; c4 += v8_bcast(a4[kk]) * bv; c5 += v8_bcast(a5[kk]) * bv;
        }
        double *C0 = Cb + (size_t)i0 * n + v * 8;
        if (v + 1 < nv) {
          v8_storeu(C0, c0); v8_storeu(C0 + n, c1); v8_storeu(C0 + 2 * n, c2);
          v8_storeu(C0 + 3 * n, c3); v8_storeu(C0 + 4 * n, c4); v8_storeu(C0 + 5 * n, c5);
        } else {
          v8_mask_storeu(C0, mlast, c0); v8_mask_storeu(C0 + n, mlast, c1); v8_mask_storeu(C0 + 2 * n, mlast, c2);
          v8_mask_storeu(C0 + 3 * n, mlast, c3); v8_mask_storeu(C0 + 4 * n, mlast, c4); v8_mask_storeu(C0 + 5 * n, mlast, c5);
        }
      }
    }
    for (; i0 < m; i0++) {
      const double *a0 = Ab + (size_t)i0 * k;
      for (int v = 0; v < nv; v++) {
        v8d c0 = v8_zero();
        for (int kk = 0; kk < k; kk++) c0 += v8_bcast(a0[kk]) * v8_loadu(bp + (size_t)kk * npad + v * 8);
        if (v + 1 < nv) v8_storeu(Cb + (size_t)i0 * n + v * 8, c0);
        else v8_mask_storeu(Cb + (size_t)i0 * n + v * 8, mlast, c0);
      }
    }
  }
}
#endif

#if defined(__AVX2__)
typedef double v4d __attribute__((vector_size(32)));
typedef double v4du __attribute__((vector_size(32), aligned(1)));
static inline v4d v4_zero(void) { return (v4d){0, 0, 0, 0}; }
static inline v4d v4_bcast(double x) { return (v4d){x, x, x, x}; }
static inline v4d v4_loadu(const double *p) { return *(const v4du *)p; }
static inline void v4_storeu(double *p, v4d v) { *(v4du *)p = v; }

/* ===== M715 GEMM SPECIALIST 5: 256-bit AVX2 YMM MICROKERNEL (avoids AVX-512 freq downclock) ===== */
__attribute__((noinline))
static void sy_m715_avx2_mr6(const double * __restrict A, const double * __restrict B,
                             double * __restrict C, int batch, int m, int n, int k) {
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int j = 0;
    for (; j + 4 <= n; j += 4) {
      int i = 0;
      for (; i + 6 <= m; i += 6) {
        v4d c0 = v4_zero(), c1 = v4_zero(), c2 = v4_zero(), c3 = v4_zero(), c4 = v4_zero(), c5 = v4_zero();
        const double *a0 = Ab + (size_t)i * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k, *a4 = a3 + k, *a5 = a4 + k;
        for (int kk = 0; kk < k; kk++) {
          const v4d bv = v4_loadu(Bb + (size_t)kk * n + j);
          c0 += v4_bcast(a0[kk]) * bv; c1 += v4_bcast(a1[kk]) * bv; c2 += v4_bcast(a2[kk]) * bv;
          c3 += v4_bcast(a3[kk]) * bv; c4 += v4_bcast(a4[kk]) * bv; c5 += v4_bcast(a5[kk]) * bv;
        }
        v4_storeu(Cb + (size_t)i * n + j, c0); v4_storeu(Cb + (size_t)(i + 1) * n + j, c1);
        v4_storeu(Cb + (size_t)(i + 2) * n + j, c2); v4_storeu(Cb + (size_t)(i + 3) * n + j, c3);
        v4_storeu(Cb + (size_t)(i + 4) * n + j, c4); v4_storeu(Cb + (size_t)(i + 5) * n + j, c5);
      }
      for (; i < m; i++) {
        v4d c0 = v4_zero();
        const double *a0 = Ab + (size_t)i * k;
        for (int kk = 0; kk < k; kk++) c0 += v4_bcast(a0[kk]) * v4_loadu(Bb + (size_t)kk * n + j);
        v4_storeu(Cb + (size_t)i * n + j, c0);
      }
    }
    if (j < n) {
      for (int i = 0; i < m; i++) {
        const double *a0 = Ab + (size_t)i * k;
        for (int jj = j; jj < n; jj++) {
          double acc = 0.0;
          for (int kk = 0; kk < k; kk++) acc += a0[kk] * Bb[(size_t)kk * n + jj];
          Cb[(size_t)i * n + jj] = acc;
        }
      }
    }
  }
}
#endif

static void sy_m715_scalar(const double *A, const double *B, double *C, const double *bias,
                           int batch, int m, int n, int k, int fused) {
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * m * k, *Bb = B + (size_t)b * k * n;
    double *Cb = C + (size_t)b * m * n;
    for (int i = 0; i < m; i++) {
      for (int j = 0; j < n; j++) Cb[i * n + j] = fused ? bias[j] : 0.0;
      for (int kk = 0; kk < k; kk++) {
        double a = Ab[i * k + kk];
        for (int j = 0; j < n; j++) Cb[i * n + j] += a * Bb[kk * n + j];
      }
      if (fused) for (int j = 0; j < n; j++) if (Cb[i * n + j] < 0.0) Cb[i * n + j] = 0.0;
    }
  }
}

int shiyan_struct_gemm(const char *variant_id, const double *A, const double *B, double *C, const double *bias,
                       int batch, int m, int n, int k, int fused_family) {
  /* 1) Fused path: byte-identical behavior to M711/M714 */
  if (strcmp(variant_id, "sy_m711_lean_fused_f") == 0) {
    int fused = fused_family ? 1 : 0;
#if defined(__AVX512F__)
    if (n <= 8) { sy_m711_nv1(A, B, C, bias, batch, m, n, k, fused); return 1; }
    if (n <= 24) { sy_m711_nv23(A, B, C, bias, batch, m, n, k, fused); return 1; }
#endif
    sy_m715_scalar(A, B, C, bias, batch, m, n, k, fused);
    return 1;
  }

  /* 2) Retained M711 baselines */
  if (strcmp(variant_id, "sy_m711_mr42_n") == 0 || strcmp(variant_id, "sy_m711_mr4_nv_n") == 0) {
#if defined(__AVX512F__)
    if (n <= 8) { sy_m711_nv1(A, B, C, bias, batch, m, n, k, 0); return 1; }
    if (n <= 24) { sy_m711_nv23(A, B, C, bias, batch, m, n, k, 0); return 1; }
#endif
    sy_m715_scalar(A, B, C, bias, batch, m, n, k, 0);
    return 1;
  }

  /* 3) M715 Gemm Specialist Lever Space (non-fused batched_gemm only) */
  if (fused_family) return 0;

#if defined(__AVX512F__)
  if (strcmp(variant_id, "sy_m715_gemm_fullm_zmm") == 0) {
    if (n <= 8 && m >= 5 && m <= 9) {
      switch (m) {
        case 5: sy_m715_fullm_m5_u2(A, B, C, batch, n, k); return 1;
        case 6: sy_m715_fullm_m6_u2(A, B, C, batch, n, k); return 1;
        case 7: sy_m715_fullm_m7_u2(A, B, C, batch, n, k); return 1;
        case 8: sy_m715_fullm_m8_u2(A, B, C, batch, n, k); return 1;
        case 9: sy_m715_fullm_m9_u2(A, B, C, batch, n, k); return 1;
      }
    }
    if (n == 9 && m >= 5 && m <= 9) { sy_m715_fullm_n9(A, B, C, batch, m, k); return 1; }
    if (n <= 16) { sy_m715_nv2_mr8_u2(A, B, C, batch, m, n, k); return 1; }
    if (n <= 24) { sy_m715_nv3_mr6_u2(A, B, C, batch, m, n, k); return 1; }
    sy_m715_scalar(A, B, C, bias, batch, m, n, k, 0);
    return 1;
  }

  if (strcmp(variant_id, "sy_m715_gemm_fullm_k4_zmm") == 0) {
    if (n <= 8 && m >= 5 && m <= 9) {
      switch (m) {
        case 5: sy_m715_fullm_m5_u4(A, B, C, batch, n, k); return 1;
        case 6: sy_m715_fullm_m6_u4(A, B, C, batch, n, k); return 1;
        case 7: sy_m715_fullm_m7_u4(A, B, C, batch, n, k); return 1;
        case 8: sy_m715_fullm_m8_u4(A, B, C, batch, n, k); return 1;
        case 9: sy_m715_fullm_m9_u4(A, B, C, batch, n, k); return 1;
      }
    }
    if (n == 9 && m >= 5 && m <= 9) { sy_m715_fullm_n9(A, B, C, batch, m, k); return 1; }
    if (n <= 16) { sy_m715_nv2_mr8_u4(A, B, C, batch, m, n, k); return 1; }
    if (n <= 24) { sy_m715_nv3_mr8_u4(A, B, C, batch, m, n, k); return 1; }
    sy_m715_scalar(A, B, C, bias, batch, m, n, k, 0);
    return 1;
  }

  if (strcmp(variant_id, "sy_m715_gemm_mr8_nv23") == 0) {
    if (n <= 8) { sy_m711_nv1(A, B, C, bias, batch, m, n, k, 0); return 1; }
    if (n <= 16) { sy_m715_nv2_mr8_u2(A, B, C, batch, m, n, k); return 1; }
    if (n <= 24) { sy_m715_nv3_mr6_u2(A, B, C, batch, m, n, k); return 1; }
    sy_m715_scalar(A, B, C, bias, batch, m, n, k, 0);
    return 1;
  }

  if (strcmp(variant_id, "sy_m715_gemm_mr8_k4_nv23") == 0) {
    if (n <= 8) { sy_m711_nv1(A, B, C, bias, batch, m, n, k, 0); return 1; }
    if (n <= 16) { sy_m715_nv2_mr8_u4(A, B, C, batch, m, n, k); return 1; }
    if (n <= 24) { sy_m715_nv3_mr8_u4(A, B, C, batch, m, n, k); return 1; }
    sy_m715_scalar(A, B, C, bias, batch, m, n, k, 0);
    return 1;
  }

  if (strcmp(variant_id, "sy_m715_gemm_packb_mr6") == 0) {
    if (n <= 24 && k <= 32) { sy_m715_packb_mr6(A, B, C, batch, m, n, k); return 1; }
    sy_m715_scalar(A, B, C, bias, batch, m, n, k, 0);
    return 1;
  }
#endif

#if defined(__AVX2__)
  if (strcmp(variant_id, "sy_m715_gemm_avx2_mr6") == 0) {
    sy_m715_avx2_mr6(A, B, C, batch, m, n, k);
    return 1;
  }
#endif

  return 0;
}

int shiyan_struct_probe(const char *csv_variants, const double *A, const double *B, double *C, const double *bias,
                        int batch, int m, int n, int k, int fused_family, int slice) {
  if (slice <= 0 || slice > batch) slice = batch;
  char buf[512];
  snprintf(buf, sizeof(buf), "%s", csv_variants);
  char *save = NULL;
  for (char *tok = strtok_r(buf, ",", &save); tok != NULL; tok = strtok_r(NULL, ",", &save)) {
    double t0 = now_ns_d();
    int ok = shiyan_struct_gemm(tok, A, B, C, bias, slice, m, n, k, fused_family);
    double t1 = now_ns_d();
    printf("PROBE %s %lld %s\n", tok, (long long)(t1 - t0), ok ? "OK" : "ERR");
  }
  return 1;
}

void shiyan_generated_kernel(const double *A, const double *B, double *C, const double *bias, int batch) {
  (void)A; (void)B; (void)C; (void)bias; (void)batch;
}

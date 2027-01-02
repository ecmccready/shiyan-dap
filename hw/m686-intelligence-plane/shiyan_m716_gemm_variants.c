/*
 * M716 Lazy Per-Class Gemm Specialist Variants (CPU_LIVE):
 * Compiled with -DM716_VARIANT_<ID> so ONLY the single selected specialist is compiled!
 * Variants:
 *   M716_VARIANT_SY_M711_MR42_N             -> sy_m711_mr42_n (M711 small_gemm MR=4+1 AVX-512, nv<=2)
 *   M716_VARIANT_SY_M715_GEMM_FULLM_ZMM     -> sy_m715_gemm_fullm_zmm (small_gemm MR=5+4+2+1 AVX-512, nv<=2)
 *   M716_VARIANT_SY_M715_GEMM_FULLM_K4_ZMM  -> sy_m715_gemm_fullm_k4_zmm (small_gemm MR=5+4+2+1 k-unroll 4, nv<=2)
 *   M716_VARIANT_SY_M711_MR4_NV_N           -> sy_m711_mr4_nv_n (M711 medium_gemm MR=4+1 shared nv23)
 *   M716_VARIANT_SY_M715_GEMM_MR8_NV23      -> sy_m715_gemm_mr8_nv23 (medium_gemm split nv=2 MR=8 / nv=3 MR=6)
 *   M716_VARIANT_SY_M715_GEMM_MR8_K4_NV23   -> sy_m715_gemm_mr8_k4_nv23 (medium_gemm split nv=2/3 MR=8 k-unroll 4)
 *   M716_VARIANT_SY_M715_GEMM_PACKB_MR6     -> sy_m715_gemm_packb_mr6 (B-pack scratchpad + MR=6)
 *   M716_VARIANT_SY_M715_GEMM_AVX2_MR6      -> sy_m715_gemm_avx2_mr6 (256-bit AVX2 MR=6)
 */
#define _POSIX_C_SOURCE 200809L
#include <stddef.h>
#include <stdint.h>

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
static inline mask8_t make_mask(int rem) { return rem >= 8 ? (mask8_t)0xff : (rem <= 0 ? (mask8_t)0x00 : (mask8_t)((1u << rem) - 1u)); }
#endif

static void sy_m716_scalar_g(const double *A, const double *B, double *C, int batch, int m, int n, int k) {
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * m * k, *Bb = B + (size_t)b * k * n;
    double *Cb = C + (size_t)b * m * n;
    for (int i = 0; i < m; i++) {
      for (int j = 0; j < n; j++) Cb[i * n + j] = 0.0;
      for (int kk = 0; kk < k; kk++) {
        double a = Ab[i * k + kk];
        for (int j = 0; j < n; j++) Cb[i * n + j] += a * Bb[kk * n + j];
      }
    }
  }
}

#if defined(__AVX512F__) && defined(M716_VARIANT_SY_M711_MR42_N)
__attribute__((noinline))
static void sy_nv1_mr4(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m0 = make_mask(n);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 4 <= m; i0 += 4) {
      v8d c0 = v8_zero(), c1 = v8_zero(), c2 = v8_zero(), c3 = v8_zero();
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k;
      for (int kk = 0; kk < k; kk++) {
        const v8d bv = v8_maskz_loadu(m0, Bb + (size_t)kk * n);
        c0 += v8_bcast(a0[kk]) * bv; c1 += v8_bcast(a1[kk]) * bv;
        c2 += v8_bcast(a2[kk]) * bv; c3 += v8_bcast(a3[kk]) * bv;
      }
      v8_mask_storeu(Cb + (size_t)i0 * n, m0, c0);
      v8_mask_storeu(Cb + (size_t)(i0 + 1) * n, m0, c1);
      v8_mask_storeu(Cb + (size_t)(i0 + 2) * n, m0, c2);
      v8_mask_storeu(Cb + (size_t)(i0 + 3) * n, m0, c3);
    }
    for (; i0 < m; i0++) {
      v8d c0 = v8_zero();
      const double *a0 = Ab + (size_t)i0 * k;
      for (int kk = 0; kk < k; kk++) c0 += v8_bcast(a0[kk]) * v8_maskz_loadu(m0, Bb + (size_t)kk * n);
      v8_mask_storeu(Cb + (size_t)i0 * n, m0, c0);
    }
  }
}

__attribute__((noinline))
static void sy_nv2_mr4(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m1 = make_mask(n - 8);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 4 <= m; i0 += 4) {
      v8d c00 = v8_zero(), c10 = v8_zero(), c20 = v8_zero(), c30 = v8_zero();
      v8d c01 = v8_zero(), c11 = v8_zero(), c21 = v8_zero(), c31 = v8_zero();
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k;
      for (int kk = 0; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d b0 = v8_loadu(Bk), b1 = v8_maskz_loadu(m1, Bk + 8);
        const v8d va0 = v8_bcast(a0[kk]), va1 = v8_bcast(a1[kk]), va2 = v8_bcast(a2[kk]), va3 = v8_bcast(a3[kk]);
        c00 += va0 * b0; c10 += va1 * b0; c20 += va2 * b0; c30 += va3 * b0;
        c01 += va0 * b1; c11 += va1 * b1; c21 += va2 * b1; c31 += va3 * b1;
      }
      v8_storeu(Cb + (size_t)i0 * n, c00); v8_mask_storeu(Cb + (size_t)i0 * n + 8, m1, c01);
      v8_storeu(Cb + (size_t)(i0 + 1) * n, c10); v8_mask_storeu(Cb + (size_t)(i0 + 1) * n + 8, m1, c11);
      v8_storeu(Cb + (size_t)(i0 + 2) * n, c20); v8_mask_storeu(Cb + (size_t)(i0 + 2) * n + 8, m1, c21);
      v8_storeu(Cb + (size_t)(i0 + 3) * n, c30); v8_mask_storeu(Cb + (size_t)(i0 + 3) * n + 8, m1, c31);
    }
    for (; i0 < m; i0++) {
      v8d c0 = v8_zero(), c1 = v8_zero();
      const double *a0 = Ab + (size_t)i0 * k;
      for (int kk = 0; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d va = v8_bcast(a0[kk]);
        c0 += va * v8_loadu(Bk); c1 += va * v8_maskz_loadu(m1, Bk + 8);
      }
      v8_storeu(Cb + (size_t)i0 * n, c0); v8_mask_storeu(Cb + (size_t)i0 * n + 8, m1, c1);
    }
  }
}
#endif

#if defined(__AVX512F__) && defined(M716_VARIANT_SY_M711_MR4_NV_N)
__attribute__((noinline))
static void sy_nv23_mr4(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const int nv = (n + 7) >> 3;
  const mask8_t m1 = make_mask(n - 8);
  const mask8_t m2 = nv >= 3 ? make_mask(n - 16) : (mask8_t)0;
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 4 <= m; i0 += 4) {
      v8d c00 = v8_zero(), c10 = v8_zero(), c20 = v8_zero(), c30 = v8_zero();
      v8d c01 = v8_zero(), c11 = v8_zero(), c21 = v8_zero(), c31 = v8_zero();
      v8d c02 = v8_zero(), c12 = v8_zero(), c22 = v8_zero(), c32 = v8_zero();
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
      v8d c0 = v8_zero(), c1 = v8_zero(), c2 = v8_zero();
      const double *a0 = Ab + (size_t)i0 * k;
      for (int kk = 0; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d va = v8_bcast(a0[kk]);
        c0 += va * v8_loadu(Bk); c1 += va * v8_maskz_loadu(m1, Bk + 8);
        if (nv >= 3) c2 += va * v8_maskz_loadu(m2, Bk + 16);
      }
      v8_storeu(Cb + (size_t)i0 * n, c0); v8_mask_storeu(Cb + (size_t)i0 * n + 8, m1, c1);
      if (nv >= 3) v8_mask_storeu(Cb + (size_t)i0 * n + 16, m2, c2);
    }
  }
}
#endif

#if defined(__AVX512F__) && (defined(M716_VARIANT_SY_M715_GEMM_FULLM_ZMM) || defined(M716_VARIANT_SY_M715_GEMM_FULLM_K4_ZMM))
__attribute__((noinline))
static void sy_small_nv1(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m0 = make_mask(n);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 5 <= m; i0 += 5) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a0 + 2 * k, *a3 = a0 + 3 * k, *a4 = a0 + 4 * k;
      v8d c0 = v8_zero(), c1 = v8_zero(), c2 = v8_zero(), c3 = v8_zero(), c4 = v8_zero();
      int kk = 0;
#ifdef M716_VARIANT_SY_M715_GEMM_FULLM_K4_ZMM
      for (; kk + 4 <= k; kk += 4) {
        for (int u = 0; u < 4; u++) {
          const v8d bv = v8_maskz_loadu(m0, Bb + (size_t)(kk + u) * n);
          c0 += v8_bcast(a0[kk + u]) * bv; c1 += v8_bcast(a1[kk + u]) * bv;
          c2 += v8_bcast(a2[kk + u]) * bv; c3 += v8_bcast(a3[kk + u]) * bv; c4 += v8_bcast(a4[kk + u]) * bv;
        }
      }
#endif
      for (; kk < k; kk++) {
        const v8d bv = v8_maskz_loadu(m0, Bb + (size_t)kk * n);
        c0 += v8_bcast(a0[kk]) * bv; c1 += v8_bcast(a1[kk]) * bv;
        c2 += v8_bcast(a2[kk]) * bv; c3 += v8_bcast(a3[kk]) * bv; c4 += v8_bcast(a4[kk]) * bv;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_mask_storeu(C0, m0, c0); v8_mask_storeu(C0 + n, m0, c1);
      v8_mask_storeu(C0 + 2 * n, m0, c2); v8_mask_storeu(C0 + 3 * n, m0, c3); v8_mask_storeu(C0 + 4 * n, m0, c4);
    }
    if (i0 + 4 <= m) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a0 + 2 * k, *a3 = a0 + 3 * k;
      v8d c0 = v8_zero(), c1 = v8_zero(), c2 = v8_zero(), c3 = v8_zero();
      for (int kk = 0; kk < k; kk++) {
        const v8d bv = v8_maskz_loadu(m0, Bb + (size_t)kk * n);
        c0 += v8_bcast(a0[kk]) * bv; c1 += v8_bcast(a1[kk]) * bv;
        c2 += v8_bcast(a2[kk]) * bv; c3 += v8_bcast(a3[kk]) * bv;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_mask_storeu(C0, m0, c0); v8_mask_storeu(C0 + n, m0, c1);
      v8_mask_storeu(C0 + 2 * n, m0, c2); v8_mask_storeu(C0 + 3 * n, m0, c3);
      i0 += 4;
    }
    if (i0 + 2 <= m) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k;
      v8d c0 = v8_zero(), c1 = v8_zero();
      for (int kk = 0; kk < k; kk++) {
        const v8d bv = v8_maskz_loadu(m0, Bb + (size_t)kk * n);
        c0 += v8_bcast(a0[kk]) * bv; c1 += v8_bcast(a1[kk]) * bv;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_mask_storeu(C0, m0, c0); v8_mask_storeu(C0 + n, m0, c1);
      i0 += 2;
    }
    if (i0 < m) {
      const double *a0 = Ab + (size_t)i0 * k;
      v8d c0 = v8_zero();
      for (int kk = 0; kk < k; kk++) c0 += v8_bcast(a0[kk]) * v8_maskz_loadu(m0, Bb + (size_t)kk * n);
      v8_mask_storeu(Cb + (size_t)i0 * n, m0, c0);
    }
  }
}

__attribute__((noinline))
static void sy_small_nv2(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m1 = make_mask(n - 8);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 4 <= m; i0 += 4) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a0 + 2 * k, *a3 = a0 + 3 * k;
      v8d c00 = v8_zero(), c01 = v8_zero(), c10 = v8_zero(), c11 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c30 = v8_zero(), c31 = v8_zero();
      for (int kk = 0; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d b0 = v8_loadu(Bk), b1 = v8_maskz_loadu(m1, Bk + 8);
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c00); v8_mask_storeu(C0 + 8, m1, c01);
      v8_storeu(C0 + n, c10); v8_mask_storeu(C0 + n + 8, m1, c11);
      v8_storeu(C0 + 2 * n, c20); v8_mask_storeu(C0 + 2 * n + 8, m1, c21);
      v8_storeu(C0 + 3 * n, c30); v8_mask_storeu(C0 + 3 * n + 8, m1, c31);
    }
    for (; i0 < m; i0++) {
      const double *a0 = Ab + (size_t)i0 * k;
      v8d c0 = v8_zero(), c1 = v8_zero();
      for (int kk = 0; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d va = v8_bcast(a0[kk]);
        c0 += va * v8_loadu(Bk); c1 += va * v8_maskz_loadu(m1, Bk + 8);
      }
      v8_storeu(Cb + (size_t)i0 * n, c0); v8_mask_storeu(Cb + (size_t)i0 * n + 8, m1, c1);
    }
  }
}
#endif

#if defined(__AVX512F__) && (defined(M716_VARIANT_SY_M715_GEMM_MR8_NV23) || defined(M716_VARIANT_SY_M715_GEMM_MR8_K4_NV23))
__attribute__((noinline))
static void sy_nv2_mr8(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m1 = make_mask(n - 8);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 8 <= m; i0 += 8) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a0 + 2 * k, *a3 = a0 + 3 * k;
      const double *a4 = a0 + 4 * k, *a5 = a0 + 5 * k, *a6 = a0 + 6 * k, *a7 = a0 + 7 * k;
      v8d c00 = v8_zero(), c01 = v8_zero(), c10 = v8_zero(), c11 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c30 = v8_zero(), c31 = v8_zero();
      v8d c40 = v8_zero(), c41 = v8_zero(), c50 = v8_zero(), c51 = v8_zero();
      v8d c60 = v8_zero(), c61 = v8_zero(), c70 = v8_zero(), c71 = v8_zero();
      int kk = 0;
#ifdef M716_VARIANT_SY_M715_GEMM_MR8_K4_NV23
      for (; kk + 4 <= k; kk += 4) {
        for (int u = 0; u < 4; u++) {
          const double *Bk = Bb + (size_t)(kk + u) * n;
          const v8d b0 = v8_loadu(Bk), b1 = v8_maskz_loadu(m1, Bk + 8);
          v8d va;
          va = v8_bcast(a0[kk+u]); c00 += va * b0; c01 += va * b1;
          va = v8_bcast(a1[kk+u]); c10 += va * b0; c11 += va * b1;
          va = v8_bcast(a2[kk+u]); c20 += va * b0; c21 += va * b1;
          va = v8_bcast(a3[kk+u]); c30 += va * b0; c31 += va * b1;
          va = v8_bcast(a4[kk+u]); c40 += va * b0; c41 += va * b1;
          va = v8_bcast(a5[kk+u]); c50 += va * b0; c51 += va * b1;
          va = v8_bcast(a6[kk+u]); c60 += va * b0; c61 += va * b1;
          va = v8_bcast(a7[kk+u]); c70 += va * b0; c71 += va * b1;
        }
      }
#endif
      for (; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d b0 = v8_loadu(Bk), b1 = v8_maskz_loadu(m1, Bk + 8);
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1;
        va = v8_bcast(a4[kk]); c40 += va * b0; c41 += va * b1;
        va = v8_bcast(a5[kk]); c50 += va * b0; c51 += va * b1;
        va = v8_bcast(a6[kk]); c60 += va * b0; c61 += va * b1;
        va = v8_bcast(a7[kk]); c70 += va * b0; c71 += va * b1;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c00); v8_mask_storeu(C0 + 8, m1, c01);
      v8_storeu(C0 + n, c10); v8_mask_storeu(C0 + n + 8, m1, c11);
      v8_storeu(C0 + 2 * n, c20); v8_mask_storeu(C0 + 2 * n + 8, m1, c21);
      v8_storeu(C0 + 3 * n, c30); v8_mask_storeu(C0 + 3 * n + 8, m1, c31);
      v8_storeu(C0 + 4 * n, c40); v8_mask_storeu(C0 + 4 * n + 8, m1, c41);
      v8_storeu(C0 + 5 * n, c50); v8_mask_storeu(C0 + 5 * n + 8, m1, c51);
      v8_storeu(C0 + 6 * n, c60); v8_mask_storeu(C0 + 6 * n + 8, m1, c61);
      v8_storeu(C0 + 7 * n, c70); v8_mask_storeu(C0 + 7 * n + 8, m1, c71);
    }
    for (; i0 + 4 <= m; i0 += 4) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a0 + 2 * k, *a3 = a0 + 3 * k;
      v8d c00 = v8_zero(), c01 = v8_zero(), c10 = v8_zero(), c11 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c30 = v8_zero(), c31 = v8_zero();
      for (int kk = 0; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d b0 = v8_loadu(Bk), b1 = v8_maskz_loadu(m1, Bk + 8);
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c00); v8_mask_storeu(C0 + 8, m1, c01);
      v8_storeu(C0 + n, c10); v8_mask_storeu(C0 + n + 8, m1, c11);
      v8_storeu(C0 + 2 * n, c20); v8_mask_storeu(C0 + 2 * n + 8, m1, c21);
      v8_storeu(C0 + 3 * n, c30); v8_mask_storeu(C0 + 3 * n + 8, m1, c31);
    }
    for (; i0 < m; i0++) {
      const double *a0 = Ab + (size_t)i0 * k;
      v8d c0 = v8_zero(), c1 = v8_zero();
      for (int kk = 0; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d va = v8_bcast(a0[kk]);
        c0 += va * v8_loadu(Bk); c1 += va * v8_maskz_loadu(m1, Bk + 8);
      }
      v8_storeu(Cb + (size_t)i0 * n, c0); v8_mask_storeu(Cb + (size_t)i0 * n + 8, m1, c1);
    }
  }
}

__attribute__((noinline))
static void sy_nv3_mr6(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m2 = make_mask(n - 16);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 6 <= m; i0 += 6) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a0 + 2 * k;
      const double *a3 = a0 + 3 * k, *a4 = a0 + 4 * k, *a5 = a0 + 5 * k;
      v8d c00 = v8_zero(), c01 = v8_zero(), c02 = v8_zero();
      v8d c10 = v8_zero(), c11 = v8_zero(), c12 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c22 = v8_zero();
      v8d c30 = v8_zero(), c31 = v8_zero(), c32 = v8_zero();
      v8d c40 = v8_zero(), c41 = v8_zero(), c42 = v8_zero();
      v8d c50 = v8_zero(), c51 = v8_zero(), c52 = v8_zero();
      int kk = 0;
#ifdef M716_VARIANT_SY_M715_GEMM_MR8_K4_NV23
      for (; kk + 4 <= k; kk += 4) {
        for (int u = 0; u < 4; u++) {
          const double *Bk = Bb + (size_t)(kk + u) * n;
          const v8d b0 = v8_loadu(Bk), b1 = v8_loadu(Bk + 8), b2 = v8_maskz_loadu(m2, Bk + 16);
          v8d va;
          va = v8_bcast(a0[kk+u]); c00 += va * b0; c01 += va * b1; c02 += va * b2;
          va = v8_bcast(a1[kk+u]); c10 += va * b0; c11 += va * b1; c12 += va * b2;
          va = v8_bcast(a2[kk+u]); c20 += va * b0; c21 += va * b1; c22 += va * b2;
          va = v8_bcast(a3[kk+u]); c30 += va * b0; c31 += va * b1; c32 += va * b2;
          va = v8_bcast(a4[kk+u]); c40 += va * b0; c41 += va * b1; c42 += va * b2;
          va = v8_bcast(a5[kk+u]); c50 += va * b0; c51 += va * b1; c52 += va * b2;
        }
      }
#endif
      for (; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d b0 = v8_loadu(Bk), b1 = v8_loadu(Bk + 8), b2 = v8_maskz_loadu(m2, Bk + 16);
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1; c02 += va * b2;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1; c12 += va * b2;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1; c22 += va * b2;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1; c32 += va * b2;
        va = v8_bcast(a4[kk]); c40 += va * b0; c41 += va * b1; c42 += va * b2;
        va = v8_bcast(a5[kk]); c50 += va * b0; c51 += va * b1; c52 += va * b2;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c00); v8_storeu(C0 + 8, c01); v8_mask_storeu(C0 + 16, m2, c02);
      v8_storeu(C0 + n, c10); v8_storeu(C0 + n + 8, c11); v8_mask_storeu(C0 + n + 16, m2, c12);
      v8_storeu(C0 + 2 * n, c20); v8_storeu(C0 + 2 * n + 8, c21); v8_mask_storeu(C0 + 2 * n + 16, m2, c22);
      v8_storeu(C0 + 3 * n, c30); v8_storeu(C0 + 3 * n + 8, c31); v8_mask_storeu(C0 + 3 * n + 16, m2, c32);
      v8_storeu(C0 + 4 * n, c40); v8_storeu(C0 + 4 * n + 8, c41); v8_mask_storeu(C0 + 4 * n + 16, m2, c42);
      v8_storeu(C0 + 5 * n, c50); v8_storeu(C0 + 5 * n + 8, c51); v8_mask_storeu(C0 + 5 * n + 16, m2, c52);
    }
    for (; i0 < m; i0++) {
      const double *a0 = Ab + (size_t)i0 * k;
      v8d c0 = v8_zero(), c1 = v8_zero(), c2 = v8_zero();
      for (int kk = 0; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d va = v8_bcast(a0[kk]);
        c0 += va * v8_loadu(Bk); c1 += va * v8_loadu(Bk + 8); c2 += va * v8_maskz_loadu(m2, Bk + 16);
      }
      v8_storeu(Cb + (size_t)i0 * n, c0); v8_storeu(Cb + (size_t)i0 * n + 8, c1); v8_mask_storeu(Cb + (size_t)i0 * n + 16, m2, c2);
    }
  }
}
#endif

#if defined(__AVX512F__) && defined(M716_VARIANT_SY_M715_GEMM_PACKB_MR6)
__attribute__((noinline))
static void sy_packb_mr6(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const int nv = (n + 7) >> 3;
  const mask8_t mlast = make_mask(n - (nv - 1) * 8);
  double Bp[32 * 24] __attribute__((aligned(64)));
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    for (int kk = 0; kk < k; kk++) {
      const double *Bk = Bb + (size_t)kk * n;
      for (int j = 0; j < n; j++) Bp[kk * 24 + j] = Bk[j];
      for (int j = n; j < nv * 8; j++) Bp[kk * 24 + j] = 0.0;
    }
    for (int i = 0; i < m; i++) {
      const double *ai = Ab + (size_t)i * k;
      v8d c0 = v8_zero(), c1 = v8_zero(), c2 = v8_zero();
      for (int kk = 0; kk < k; kk++) {
        const v8d va = v8_bcast(ai[kk]);
        const double *pk = Bp + kk * 24;
        c0 += va * (*(const v8d *)(pk));
        if (nv >= 2) c1 += va * (*(const v8d *)(pk + 8));
        if (nv >= 3) c2 += va * (*(const v8d *)(pk + 16));
      }
      double *ci = Cb + (size_t)i * n;
      if (nv == 1) { v8_mask_storeu(ci, mlast, c0); }
      else if (nv == 2) { v8_storeu(ci, c0); v8_mask_storeu(ci + 8, mlast, c1); }
      else { v8_storeu(ci, c0); v8_storeu(ci + 8, c1); v8_mask_storeu(ci + 16, mlast, c2); }
    }
  }
}
#endif

#if defined(__AVX2__) && defined(M716_VARIANT_SY_M715_GEMM_AVX2_MR6)
typedef double v4d __attribute__((vector_size(32)));
typedef double v4du __attribute__((vector_size(32), aligned(1)));
static inline v4d v4_zero(void) { return (v4d){0, 0, 0, 0}; }
static inline v4d v4_bcast(double x) { return (v4d){x, x, x, x}; }
static inline v4d v4_loadu(const double *p) { return *(const v4du *)p; }
static inline void v4_storeu(double *p, v4d v) { *(v4du *)p = v; }
__attribute__((noinline))
static void sy_avx2_mr6(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    for (int i = 0; i < m; i++) {
      const double *ai = Ab + (size_t)i * k;
      double *ci = Cb + (size_t)i * n;
      int j = 0;
      for (; j + 4 <= n; j += 4) {
        v4d c0 = v4_zero();
        for (int kk = 0; kk < k; kk++) c0 += v4_bcast(ai[kk]) * v4_loadu(Bb + (size_t)kk * n + j);
        v4_storeu(ci + j, c0);
      }
      for (; j < n; j++) {
        double s = 0.0;
        for (int kk = 0; kk < k; kk++) s += ai[kk] * Bb[(size_t)kk * n + j];
        ci[j] = s;
      }
    }
  }
}
#endif

int shiyan_struct_gemm(const char *variant_id, const double *A, const double *B, double *C, const double *bias,
                       int batch, int m, int n, int k, int fused_family) {
  (void)variant_id; (void)bias; (void)fused_family;
#if defined(__AVX512F__) && defined(M716_VARIANT_SY_M711_MR42_N)
  if (n <= 8) { sy_nv1_mr4(A, B, C, batch, m, n, k); return 1; }
  if (n <= 16) { sy_nv2_mr4(A, B, C, batch, m, n, k); return 1; }
#elif defined(__AVX512F__) && defined(M716_VARIANT_SY_M711_MR4_NV_N)
  if (n > 8 && n <= 24) { sy_nv23_mr4(A, B, C, batch, m, n, k); return 1; }
#elif defined(__AVX512F__) && (defined(M716_VARIANT_SY_M715_GEMM_FULLM_ZMM) || defined(M716_VARIANT_SY_M715_GEMM_FULLM_K4_ZMM))
  if (n <= 8) { sy_small_nv1(A, B, C, batch, m, n, k); return 1; }
  if (n <= 16) { sy_small_nv2(A, B, C, batch, m, n, k); return 1; }
#elif defined(__AVX512F__) && (defined(M716_VARIANT_SY_M715_GEMM_MR8_NV23) || defined(M716_VARIANT_SY_M715_GEMM_MR8_K4_NV23))
  if (n > 8 && n <= 16) { sy_nv2_mr8(A, B, C, batch, m, n, k); return 1; }
  if (n > 16 && n <= 24) { sy_nv3_mr6(A, B, C, batch, m, n, k); return 1; }
#elif defined(__AVX512F__) && defined(M716_VARIANT_SY_M715_GEMM_PACKB_MR6)
  if (n <= 24 && k <= 32) { sy_packb_mr6(A, B, C, batch, m, n, k); return 1; }
#elif defined(__AVX2__) && defined(M716_VARIANT_SY_M715_GEMM_AVX2_MR6)
  sy_avx2_mr6(A, B, C, batch, m, n, k); return 1;
#endif
  sy_m716_scalar_g(A, B, C, batch, m, n, k);
  return 1;
}

int shiyan_struct_probe(const char *csv_variants, const double *A, const double *B, double *C, const double *bias,
                        int batch, int m, int n, int k, int fused_family, int slice) {
  (void)csv_variants; (void)A; (void)B; (void)C; (void)bias; (void)batch; (void)m; (void)n; (void)k; (void)fused_family; (void)slice;
  return 1;
}

void shiyan_generated_kernel(const double *A, const double *B, double *C, const double *bias, int batch) {
  (void)A; (void)B; (void)C; (void)bias; (void)batch;
}

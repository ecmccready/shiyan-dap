/*
 * M720 Lean Single-Class GEMM Specialist Variants (CPU_LIVE):
 *  - Zero <stddef.h>/<stdint.h> preprocessor overhead.
 *  - Cold scalar fallback and dispatch wrappers compiled at -O0 so GCC optimizes ONLY the hot kernel.
 *  - Compiled with -DM720_VARIANT_<ID> so ONLY the single selected specialist is compiled.
 */
typedef __SIZE_TYPE__ size_t;
typedef unsigned char uint8_t;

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

__attribute__((optimize("O0"), noinline))
static void sy_m720_scalar_g(const double *A, const double *B, double *C, int batch, int m, int n, int k) {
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

#if defined(__AVX512F__) && defined(M720_VARIANT_SY_M715_GEMM_FULLM_ZMM)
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
      for (int kk = 0; kk < k; kk++) {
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
    for (; i0 + 5 <= m; i0 += 5) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a0 + 2 * k, *a3 = a0 + 3 * k, *a4 = a0 + 4 * k;
      v8d c00 = v8_zero(), c01 = v8_zero(), c10 = v8_zero(), c11 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c30 = v8_zero(), c31 = v8_zero();
      v8d c40 = v8_zero(), c41 = v8_zero();
      for (int kk = 0; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d b0 = v8_loadu(Bk), b1 = v8_maskz_loadu(m1, Bk + 8);
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1;
        va = v8_bcast(a4[kk]); c40 += va * b0; c41 += va * b1;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c00); v8_mask_storeu(C0 + 8, m1, c01);
      v8_storeu(C0 + n, c10); v8_mask_storeu(C0 + n + 8, m1, c11);
      v8_storeu(C0 + 2 * n, c20); v8_mask_storeu(C0 + 2 * n + 8, m1, c21);
      v8_storeu(C0 + 3 * n, c30); v8_mask_storeu(C0 + 3 * n + 8, m1, c31);
      v8_storeu(C0 + 4 * n, c40); v8_mask_storeu(C0 + 4 * n + 8, m1, c41);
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

#if defined(__AVX512F__) && defined(M720_VARIANT_SY_M720_GEMM_FULLM_LEAN)
__attribute__((noinline))
static void sy_small_nv1_lean(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m0 = make_mask(n);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 5 <= m; i0 += 5) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a0 + 2 * k, *a3 = a0 + 3 * k, *a4 = a0 + 4 * k;
      v8d c0 = v8_zero(), c1 = v8_zero(), c2 = v8_zero(), c3 = v8_zero(), c4 = v8_zero();
      for (int kk = 0; kk < k; kk++) {
        const v8d bv = v8_maskz_loadu(m0, Bb + (size_t)kk * n);
        c0 += v8_bcast(a0[kk]) * bv; c1 += v8_bcast(a1[kk]) * bv;
        c2 += v8_bcast(a2[kk]) * bv; c3 += v8_bcast(a3[kk]) * bv; c4 += v8_bcast(a4[kk]) * bv;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_mask_storeu(C0, m0, c0); v8_mask_storeu(C0 + n, m0, c1);
      v8_mask_storeu(C0 + 2 * n, m0, c2); v8_mask_storeu(C0 + 3 * n, m0, c3); v8_mask_storeu(C0 + 4 * n, m0, c4);
    }
    for (; i0 < m; i0++) {
      const double *a0 = Ab + (size_t)i0 * k;
      v8d c0 = v8_zero();
      for (int kk = 0; kk < k; kk++) c0 += v8_bcast(a0[kk]) * v8_maskz_loadu(m0, Bb + (size_t)kk * n);
      v8_mask_storeu(Cb + (size_t)i0 * n, m0, c0);
    }
  }
}

__attribute__((noinline))
static void sy_small_nv2_lean(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m1 = make_mask(n - 8);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 5 <= m; i0 += 5) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a0 + 2 * k, *a3 = a0 + 3 * k, *a4 = a0 + 4 * k;
      v8d c00 = v8_zero(), c01 = v8_zero(), c10 = v8_zero(), c11 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c30 = v8_zero(), c31 = v8_zero();
      v8d c40 = v8_zero(), c41 = v8_zero();
      for (int kk = 0; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d b0 = v8_loadu(Bk), b1 = v8_maskz_loadu(m1, Bk + 8);
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1;
        va = v8_bcast(a4[kk]); c40 += va * b0; c41 += va * b1;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c00); v8_mask_storeu(C0 + 8, m1, c01);
      v8_storeu(C0 + n, c10); v8_mask_storeu(C0 + n + 8, m1, c11);
      v8_storeu(C0 + 2 * n, c20); v8_mask_storeu(C0 + 2 * n + 8, m1, c21);
      v8_storeu(C0 + 3 * n, c30); v8_mask_storeu(C0 + 3 * n + 8, m1, c31);
      v8_storeu(C0 + 4 * n, c40); v8_mask_storeu(C0 + 4 * n + 8, m1, c41);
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

#if defined(__AVX512F__) && (defined(M720_VARIANT_SY_M715_GEMM_MR8_NV23) || defined(M720_VARIANT_SY_M720_GEMM_MR8_NV23_LEAN))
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
      for (int kk = 0; kk < k; kk++) {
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
#ifdef M720_VARIANT_SY_M715_GEMM_MR8_NV23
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
#endif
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

#if defined(__AVX512F__) && defined(M720_VARIANT_SY_M720_GEMM_MR6_NV23_LEAN)
__attribute__((noinline))
static void sy_nv2_mr6(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m1 = make_mask(n - 8);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 6 <= m; i0 += 6) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a0 + 2 * k;
      const double *a3 = a0 + 3 * k, *a4 = a0 + 4 * k, *a5 = a0 + 5 * k;
      v8d c00 = v8_zero(), c01 = v8_zero(), c10 = v8_zero(), c11 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c30 = v8_zero(), c31 = v8_zero();
      v8d c40 = v8_zero(), c41 = v8_zero(), c50 = v8_zero(), c51 = v8_zero();
      for (int kk = 0; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d b0 = v8_loadu(Bk), b1 = v8_maskz_loadu(m1, Bk + 8);
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1;
        va = v8_bcast(a4[kk]); c40 += va * b0; c41 += va * b1;
        va = v8_bcast(a5[kk]); c50 += va * b0; c51 += va * b1;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c00); v8_mask_storeu(C0 + 8, m1, c01);
      v8_storeu(C0 + n, c10); v8_mask_storeu(C0 + n + 8, m1, c11);
      v8_storeu(C0 + 2 * n, c20); v8_mask_storeu(C0 + 2 * n + 8, m1, c21);
      v8_storeu(C0 + 3 * n, c30); v8_mask_storeu(C0 + 3 * n + 8, m1, c31);
      v8_storeu(C0 + 4 * n, c40); v8_mask_storeu(C0 + 4 * n + 8, m1, c41);
      v8_storeu(C0 + 5 * n, c50); v8_mask_storeu(C0 + 5 * n + 8, m1, c51);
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

#if defined(__AVX512F__) && (defined(M720_VARIANT_SY_M715_GEMM_MR8_NV23) || defined(M720_VARIANT_SY_M720_GEMM_MR8_NV23_LEAN) || defined(M720_VARIANT_SY_M720_GEMM_MR6_NV23_LEAN))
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
      for (int kk = 0; kk < k; kk++) {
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

__attribute__((optimize("O0")))
int shiyan_struct_gemm(const char *variant_id, const double *A, const double *B, double *C, const double *bias,
                       int batch, int m, int n, int k, int fused_family) {
  (void)variant_id; (void)bias; (void)fused_family;
  const int nv = (n + 7) >> 3;
#if defined(__AVX512F__) && defined(M720_VARIANT_SY_M715_GEMM_FULLM_ZMM)
  if (nv == 1) { sy_small_nv1(A, B, C, batch, m, n, k); return 1; }
  if (nv == 2) { sy_small_nv2(A, B, C, batch, m, n, k); return 1; }
#elif defined(__AVX512F__) && defined(M720_VARIANT_SY_M720_GEMM_FULLM_LEAN)
  if (nv == 1) { sy_small_nv1_lean(A, B, C, batch, m, n, k); return 1; }
  if (nv == 2) { sy_small_nv2_lean(A, B, C, batch, m, n, k); return 1; }
#elif defined(__AVX512F__) && (defined(M720_VARIANT_SY_M715_GEMM_MR8_NV23) || defined(M720_VARIANT_SY_M720_GEMM_MR8_NV23_LEAN))
  if (nv == 2) { sy_nv2_mr8(A, B, C, batch, m, n, k); return 1; }
  if (nv == 3) { sy_nv3_mr6(A, B, C, batch, m, n, k); return 1; }
#elif defined(__AVX512F__) && defined(M720_VARIANT_SY_M720_GEMM_MR6_NV23_LEAN)
  if (nv == 2) { sy_nv2_mr6(A, B, C, batch, m, n, k); return 1; }
  if (nv == 3) { sy_nv3_mr6(A, B, C, batch, m, n, k); return 1; }
#endif
  sy_m720_scalar_g(A, B, C, batch, m, n, k);
  return 1;
}

__attribute__((optimize("O0")))
int shiyan_struct_probe(const char *csv_variants, const double *A, const double *B, double *C, const double *bias,
                        int batch, int m, int n, int k, int fused_family, int slice) {
  int sub = slice > 0 && slice < batch ? slice : batch;
  return shiyan_struct_gemm(csv_variants, A, B, C, bias, sub, m, n, k, fused_family);
}

__attribute__((optimize("O0")))
void shiyan_generated_kernel(const double *A, const double *B, double *C, const double *bias, int batch) {
  (void)A; (void)B; (void)C; (void)bias; (void)batch;
}

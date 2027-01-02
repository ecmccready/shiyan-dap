/*
 * M723 Medium-GEMM Specialist Kernel Discovery Suite (CPU_LIVE):
 *  - Zero libc headers; single-class TU for medium_gemm (m, n, k in [13, 20], nv in {2, 3}).
 *  - Covers blocking/tiling (MR=4,5,6; NR=16,24), k-unrolling (KU=1,2), L1 B-packing (PACKB),
 *    and vector width (AVX-512 8-wide v8d vs AVX2 4-wide v4d).
 *  - Cold scalar fallback and dispatch wrappers compiled at -O0.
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

#if defined(__AVX2__)
typedef double v4d __attribute__((vector_size(32)));
typedef double v4du __attribute__((vector_size(32), aligned(1)));
static inline v4d v4_zero(void) { return (v4d){0, 0, 0, 0}; }
static inline v4d v4_bcast(double x) { return (v4d){x, x, x, x}; }
static inline v4d v4_loadu(const double *p) { return *(const v4du *)p; }
static inline void v4_storeu(double *p, v4d v) { *(v4du *)p = v; }
#endif

__attribute__((optimize("O0"), noinline))
static void sy_m723_scalar_g(const double *A, const double *B, double *C, int batch, int m, int n, int k) {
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

/* --- 1) AVX-512 MR=4, KU=1 --- */
#if defined(__AVX512F__) && defined(M723_VARIANT_MR4_NV23_KU1)
__attribute__((noinline))
static void sy_nv2_mr4(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m1 = make_mask(n - 8);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 4 <= m; i0 += 4) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k, *Bk = Bb;
      v8d c00 = v8_zero(), c01 = v8_zero(), c10 = v8_zero(), c11 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c30 = v8_zero(), c31 = v8_zero();
      for (int kk = 0; kk < k; kk++, Bk += n) {
        const v8d b0 = v8_loadu(Bk), b1 = v8_maskz_loadu(m1, Bk + 8);
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c00); v8_mask_storeu(C0 + 8, m1, c01); C0 += n;
      v8_storeu(C0, c10); v8_mask_storeu(C0 + 8, m1, c11); C0 += n;
      v8_storeu(C0, c20); v8_mask_storeu(C0 + 8, m1, c21); C0 += n;
      v8_storeu(C0, c30); v8_mask_storeu(C0 + 8, m1, c31);
    }
    for (; i0 < m; i0++) {
      const double *a0 = Ab + (size_t)i0 * k, *Bk = Bb;
      v8d c0 = v8_zero(), c1 = v8_zero();
      for (int kk = 0; kk < k; kk++, Bk += n) {
        const v8d va = v8_bcast(a0[kk]);
        c0 += va * v8_loadu(Bk); c1 += va * v8_maskz_loadu(m1, Bk + 8);
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c0); v8_mask_storeu(C0 + 8, m1, c1);
    }
  }
}
__attribute__((noinline))
static void sy_nv3_mr4(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m2 = make_mask(n - 16);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 4 <= m; i0 += 4) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k, *Bk = Bb;
      v8d c00 = v8_zero(), c01 = v8_zero(), c02 = v8_zero();
      v8d c10 = v8_zero(), c11 = v8_zero(), c12 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c22 = v8_zero();
      v8d c30 = v8_zero(), c31 = v8_zero(), c32 = v8_zero();
      for (int kk = 0; kk < k; kk++, Bk += n) {
        const v8d b0 = v8_loadu(Bk), b1 = v8_loadu(Bk + 8), b2 = v8_maskz_loadu(m2, Bk + 16);
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1; c02 += va * b2;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1; c12 += va * b2;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1; c22 += va * b2;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1; c32 += va * b2;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c00); v8_storeu(C0 + 8, c01); v8_mask_storeu(C0 + 16, m2, c02); C0 += n;
      v8_storeu(C0, c10); v8_storeu(C0 + 8, c11); v8_mask_storeu(C0 + 16, m2, c12); C0 += n;
      v8_storeu(C0, c20); v8_storeu(C0 + 8, c21); v8_mask_storeu(C0 + 16, m2, c22); C0 += n;
      v8_storeu(C0, c30); v8_storeu(C0 + 8, c31); v8_mask_storeu(C0 + 16, m2, c32);
    }
    for (; i0 < m; i0++) {
      const double *a0 = Ab + (size_t)i0 * k, *Bk = Bb;
      v8d c0 = v8_zero(), c1 = v8_zero(), c2 = v8_zero();
      for (int kk = 0; kk < k; kk++, Bk += n) {
        const v8d va = v8_bcast(a0[kk]);
        c0 += va * v8_loadu(Bk); c1 += va * v8_loadu(Bk + 8); c2 += va * v8_maskz_loadu(m2, Bk + 16);
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c0); v8_storeu(C0 + 8, c1); v8_mask_storeu(C0 + 16, m2, c2);
    }
  }
}
#endif

/* --- 2) AVX-512 MR=4, KU=2 (2x k-unrolled) --- */
#if defined(__AVX512F__) && defined(M723_VARIANT_MR4_NV23_KU2)
__attribute__((noinline))
static void sy_nv2_mr4_ku2(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m1 = make_mask(n - 8);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 4 <= m; i0 += 4) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k, *Bk = Bb;
      v8d c00 = v8_zero(), c01 = v8_zero(), c10 = v8_zero(), c11 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c30 = v8_zero(), c31 = v8_zero();
      int kk = 0;
      for (; kk + 2 <= k; kk += 2, Bk += 2 * n) {
        const v8d b0 = v8_loadu(Bk), b1 = v8_maskz_loadu(m1, Bk + 8);
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1;
        const v8d b0b = v8_loadu(Bk + n), b1b = v8_maskz_loadu(m1, Bk + n + 8);
        va = v8_bcast(a0[kk + 1]); c00 += va * b0b; c01 += va * b1b;
        va = v8_bcast(a1[kk + 1]); c10 += va * b0b; c11 += va * b1b;
        va = v8_bcast(a2[kk + 1]); c20 += va * b0b; c21 += va * b1b;
        va = v8_bcast(a3[kk + 1]); c30 += va * b0b; c31 += va * b1b;
      }
      if (kk < k) {
        const v8d b0 = v8_loadu(Bk), b1 = v8_maskz_loadu(m1, Bk + 8);
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c00); v8_mask_storeu(C0 + 8, m1, c01); C0 += n;
      v8_storeu(C0, c10); v8_mask_storeu(C0 + 8, m1, c11); C0 += n;
      v8_storeu(C0, c20); v8_mask_storeu(C0 + 8, m1, c21); C0 += n;
      v8_storeu(C0, c30); v8_mask_storeu(C0 + 8, m1, c31);
    }
    for (; i0 < m; i0++) {
      const double *a0 = Ab + (size_t)i0 * k, *Bk = Bb;
      v8d c0 = v8_zero(), c1 = v8_zero();
      for (int kk = 0; kk < k; kk++, Bk += n) {
        const v8d va = v8_bcast(a0[kk]);
        c0 += va * v8_loadu(Bk); c1 += va * v8_maskz_loadu(m1, Bk + 8);
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c0); v8_mask_storeu(C0 + 8, m1, c1);
    }
  }
}
__attribute__((noinline))
static void sy_nv3_mr4_ku2(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m2 = make_mask(n - 16);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 4 <= m; i0 += 4) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k, *Bk = Bb;
      v8d c00 = v8_zero(), c01 = v8_zero(), c02 = v8_zero();
      v8d c10 = v8_zero(), c11 = v8_zero(), c12 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c22 = v8_zero();
      v8d c30 = v8_zero(), c31 = v8_zero(), c32 = v8_zero();
      int kk = 0;
      for (; kk + 2 <= k; kk += 2, Bk += 2 * n) {
        const v8d b0 = v8_loadu(Bk), b1 = v8_loadu(Bk + 8), b2 = v8_maskz_loadu(m2, Bk + 16);
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1; c02 += va * b2;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1; c12 += va * b2;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1; c22 += va * b2;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1; c32 += va * b2;
        const v8d b0b = v8_loadu(Bk + n), b1b = v8_loadu(Bk + n + 8), b2b = v8_maskz_loadu(m2, Bk + n + 16);
        va = v8_bcast(a0[kk + 1]); c00 += va * b0b; c01 += va * b1b; c02 += va * b2b;
        va = v8_bcast(a1[kk + 1]); c10 += va * b0b; c11 += va * b1b; c12 += va * b2b;
        va = v8_bcast(a2[kk + 1]); c20 += va * b0b; c21 += va * b1b; c22 += va * b2b;
        va = v8_bcast(a3[kk + 1]); c30 += va * b0b; c31 += va * b1b; c32 += va * b2b;
      }
      if (kk < k) {
        const v8d b0 = v8_loadu(Bk), b1 = v8_loadu(Bk + 8), b2 = v8_maskz_loadu(m2, Bk + 16);
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1; c02 += va * b2;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1; c12 += va * b2;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1; c22 += va * b2;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1; c32 += va * b2;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c00); v8_storeu(C0 + 8, c01); v8_mask_storeu(C0 + 16, m2, c02); C0 += n;
      v8_storeu(C0, c10); v8_storeu(C0 + 8, c11); v8_mask_storeu(C0 + 16, m2, c12); C0 += n;
      v8_storeu(C0, c20); v8_storeu(C0 + 8, c21); v8_mask_storeu(C0 + 16, m2, c22); C0 += n;
      v8_storeu(C0, c30); v8_storeu(C0 + 8, c31); v8_mask_storeu(C0 + 16, m2, c32);
    }
    for (; i0 < m; i0++) {
      const double *a0 = Ab + (size_t)i0 * k, *Bk = Bb;
      v8d c0 = v8_zero(), c1 = v8_zero(), c2 = v8_zero();
      for (int kk = 0; kk < k; kk++, Bk += n) {
        const v8d va = v8_bcast(a0[kk]);
        c0 += va * v8_loadu(Bk); c1 += va * v8_loadu(Bk + 8); c2 += va * v8_maskz_loadu(m2, Bk + 16);
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c0); v8_storeu(C0 + 8, c1); v8_mask_storeu(C0 + 16, m2, c2);
    }
  }
}
#endif

/* --- 3) AVX-512 MR=5, KU=1 --- */
#if defined(__AVX512F__) && defined(M723_VARIANT_MR5_NV23_KU1)
__attribute__((noinline))
static void sy_nv2_mr5(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m1 = make_mask(n - 8);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 5 <= m; i0 += 5) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k, *a4 = a3 + k, *Bk = Bb;
      v8d c00 = v8_zero(), c01 = v8_zero(), c10 = v8_zero(), c11 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c30 = v8_zero(), c31 = v8_zero(), c40 = v8_zero(), c41 = v8_zero();
      for (int kk = 0; kk < k; kk++, Bk += n) {
        const v8d b0 = v8_loadu(Bk), b1 = v8_maskz_loadu(m1, Bk + 8);
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1;
        va = v8_bcast(a4[kk]); c40 += va * b0; c41 += va * b1;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c00); v8_mask_storeu(C0 + 8, m1, c01); C0 += n;
      v8_storeu(C0, c10); v8_mask_storeu(C0 + 8, m1, c11); C0 += n;
      v8_storeu(C0, c20); v8_mask_storeu(C0 + 8, m1, c21); C0 += n;
      v8_storeu(C0, c30); v8_mask_storeu(C0 + 8, m1, c31); C0 += n;
      v8_storeu(C0, c40); v8_mask_storeu(C0 + 8, m1, c41);
    }
    for (; i0 < m; i0++) {
      const double *a0 = Ab + (size_t)i0 * k, *Bk = Bb;
      v8d c0 = v8_zero(), c1 = v8_zero();
      for (int kk = 0; kk < k; kk++, Bk += n) {
        const v8d va = v8_bcast(a0[kk]);
        c0 += va * v8_loadu(Bk); c1 += va * v8_maskz_loadu(m1, Bk + 8);
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c0); v8_mask_storeu(C0 + 8, m1, c1);
    }
  }
}
__attribute__((noinline))
static void sy_nv3_mr5(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m2 = make_mask(n - 16);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 5 <= m; i0 += 5) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k, *a4 = a3 + k, *Bk = Bb;
      v8d c00 = v8_zero(), c01 = v8_zero(), c02 = v8_zero();
      v8d c10 = v8_zero(), c11 = v8_zero(), c12 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c22 = v8_zero();
      v8d c30 = v8_zero(), c31 = v8_zero(), c32 = v8_zero();
      v8d c40 = v8_zero(), c41 = v8_zero(), c42 = v8_zero();
      for (int kk = 0; kk < k; kk++, Bk += n) {
        const v8d b0 = v8_loadu(Bk), b1 = v8_loadu(Bk + 8), b2 = v8_maskz_loadu(m2, Bk + 16);
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1; c02 += va * b2;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1; c12 += va * b2;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1; c22 += va * b2;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1; c32 += va * b2;
        va = v8_bcast(a4[kk]); c40 += va * b0; c41 += va * b1; c42 += va * b2;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c00); v8_storeu(C0 + 8, c01); v8_mask_storeu(C0 + 16, m2, c02); C0 += n;
      v8_storeu(C0, c10); v8_storeu(C0 + 8, c11); v8_mask_storeu(C0 + 16, m2, c12); C0 += n;
      v8_storeu(C0, c20); v8_storeu(C0 + 8, c21); v8_mask_storeu(C0 + 16, m2, c22); C0 += n;
      v8_storeu(C0, c30); v8_storeu(C0 + 8, c31); v8_mask_storeu(C0 + 16, m2, c32); C0 += n;
      v8_storeu(C0, c40); v8_storeu(C0 + 8, c41); v8_mask_storeu(C0 + 16, m2, c42);
    }
    for (; i0 < m; i0++) {
      const double *a0 = Ab + (size_t)i0 * k, *Bk = Bb;
      v8d c0 = v8_zero(), c1 = v8_zero(), c2 = v8_zero();
      for (int kk = 0; kk < k; kk++, Bk += n) {
        const v8d va = v8_bcast(a0[kk]);
        c0 += va * v8_loadu(Bk); c1 += va * v8_loadu(Bk + 8); c2 += va * v8_maskz_loadu(m2, Bk + 16);
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c0); v8_storeu(C0 + 8, c1); v8_mask_storeu(C0 + 16, m2, c2);
    }
  }
}
#endif

/* --- 4) AVX-512 MR=6, KU=1 (pointer-stepped) --- */
#if defined(__AVX512F__) && defined(M723_VARIANT_MR6_NV23_KU1)
__attribute__((noinline))
static void sy_nv2_mr6(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m1 = make_mask(n - 8);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 6 <= m; i0 += 6) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k, *a4 = a3 + k, *a5 = a4 + k, *Bk = Bb;
      v8d c00 = v8_zero(), c01 = v8_zero(), c10 = v8_zero(), c11 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c30 = v8_zero(), c31 = v8_zero();
      v8d c40 = v8_zero(), c41 = v8_zero(), c50 = v8_zero(), c51 = v8_zero();
      for (int kk = 0; kk < k; kk++, Bk += n) {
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
      v8_storeu(C0, c00); v8_mask_storeu(C0 + 8, m1, c01); C0 += n;
      v8_storeu(C0, c10); v8_mask_storeu(C0 + 8, m1, c11); C0 += n;
      v8_storeu(C0, c20); v8_mask_storeu(C0 + 8, m1, c21); C0 += n;
      v8_storeu(C0, c30); v8_mask_storeu(C0 + 8, m1, c31); C0 += n;
      v8_storeu(C0, c40); v8_mask_storeu(C0 + 8, m1, c41); C0 += n;
      v8_storeu(C0, c50); v8_mask_storeu(C0 + 8, m1, c51);
    }
    for (; i0 < m; i0++) {
      const double *a0 = Ab + (size_t)i0 * k, *Bk = Bb;
      v8d c0 = v8_zero(), c1 = v8_zero();
      for (int kk = 0; kk < k; kk++, Bk += n) {
        const v8d va = v8_bcast(a0[kk]);
        c0 += va * v8_loadu(Bk); c1 += va * v8_maskz_loadu(m1, Bk + 8);
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c0); v8_mask_storeu(C0 + 8, m1, c1);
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
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k, *a4 = a3 + k, *a5 = a4 + k, *Bk = Bb;
      v8d c00 = v8_zero(), c01 = v8_zero(), c02 = v8_zero();
      v8d c10 = v8_zero(), c11 = v8_zero(), c12 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c22 = v8_zero();
      v8d c30 = v8_zero(), c31 = v8_zero(), c32 = v8_zero();
      v8d c40 = v8_zero(), c41 = v8_zero(), c42 = v8_zero();
      v8d c50 = v8_zero(), c51 = v8_zero(), c52 = v8_zero();
      for (int kk = 0; kk < k; kk++, Bk += n) {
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
      v8_storeu(C0, c00); v8_storeu(C0 + 8, c01); v8_mask_storeu(C0 + 16, m2, c02); C0 += n;
      v8_storeu(C0, c10); v8_storeu(C0 + 8, c11); v8_mask_storeu(C0 + 16, m2, c12); C0 += n;
      v8_storeu(C0, c20); v8_storeu(C0 + 8, c21); v8_mask_storeu(C0 + 16, m2, c22); C0 += n;
      v8_storeu(C0, c30); v8_storeu(C0 + 8, c31); v8_mask_storeu(C0 + 16, m2, c32); C0 += n;
      v8_storeu(C0, c40); v8_storeu(C0 + 8, c41); v8_mask_storeu(C0 + 16, m2, c42); C0 += n;
      v8_storeu(C0, c50); v8_storeu(C0 + 8, c51); v8_mask_storeu(C0 + 16, m2, c52);
    }
    for (; i0 < m; i0++) {
      const double *a0 = Ab + (size_t)i0 * k, *Bk = Bb;
      v8d c0 = v8_zero(), c1 = v8_zero(), c2 = v8_zero();
      for (int kk = 0; kk < k; kk++, Bk += n) {
        const v8d va = v8_bcast(a0[kk]);
        c0 += va * v8_loadu(Bk); c1 += va * v8_loadu(Bk + 8); c2 += va * v8_maskz_loadu(m2, Bk + 16);
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c0); v8_storeu(C0 + 8, c1); v8_mask_storeu(C0 + 16, m2, c2);
    }
  }
}
#endif

/* --- 5) AVX-512 MR=6, PACKB (aligned L1 B-tile, zero masked loads in inner loop) --- */
#if defined(__AVX512F__) && defined(M723_VARIANT_MR6_NV23_PACKB)
__attribute__((noinline))
static void sy_nv2_mr6_packb(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m1 = make_mask(n - 8);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  v8d Bp[32 * 2] __attribute__((aligned(64)));
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    const double *Bk = Bb;
    for (int kk = 0; kk < k; kk++, Bk += n) {
      Bp[2 * kk] = v8_loadu(Bk);
      Bp[2 * kk + 1] = v8_maskz_loadu(m1, Bk + 8);
    }
    int i0 = 0;
    for (; i0 + 6 <= m; i0 += 6) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k, *a4 = a3 + k, *a5 = a4 + k;
      v8d c00 = v8_zero(), c01 = v8_zero(), c10 = v8_zero(), c11 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c30 = v8_zero(), c31 = v8_zero();
      v8d c40 = v8_zero(), c41 = v8_zero(), c50 = v8_zero(), c51 = v8_zero();
      for (int kk = 0; kk < k; kk++) {
        const v8d b0 = Bp[2 * kk], b1 = Bp[2 * kk + 1];
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1;
        va = v8_bcast(a4[kk]); c40 += va * b0; c41 += va * b1;
        va = v8_bcast(a5[kk]); c50 += va * b0; c51 += va * b1;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c00); v8_mask_storeu(C0 + 8, m1, c01); C0 += n;
      v8_storeu(C0, c10); v8_mask_storeu(C0 + 8, m1, c11); C0 += n;
      v8_storeu(C0, c20); v8_mask_storeu(C0 + 8, m1, c21); C0 += n;
      v8_storeu(C0, c30); v8_mask_storeu(C0 + 8, m1, c31); C0 += n;
      v8_storeu(C0, c40); v8_mask_storeu(C0 + 8, m1, c41); C0 += n;
      v8_storeu(C0, c50); v8_mask_storeu(C0 + 8, m1, c51);
    }
    for (; i0 < m; i0++) {
      const double *a0 = Ab + (size_t)i0 * k;
      v8d c0 = v8_zero(), c1 = v8_zero();
      for (int kk = 0; kk < k; kk++) {
        const v8d va = v8_bcast(a0[kk]);
        c0 += va * Bp[2 * kk]; c1 += va * Bp[2 * kk + 1];
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c0); v8_mask_storeu(C0 + 8, m1, c1);
    }
  }
}
__attribute__((noinline))
static void sy_nv3_mr6_packb(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m2 = make_mask(n - 16);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  v8d Bp[32 * 3] __attribute__((aligned(64)));
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    const double *Bk = Bb;
    for (int kk = 0; kk < k; kk++, Bk += n) {
      Bp[3 * kk] = v8_loadu(Bk);
      Bp[3 * kk + 1] = v8_loadu(Bk + 8);
      Bp[3 * kk + 2] = v8_maskz_loadu(m2, Bk + 16);
    }
    int i0 = 0;
    for (; i0 + 6 <= m; i0 += 6) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k, *a4 = a3 + k, *a5 = a4 + k;
      v8d c00 = v8_zero(), c01 = v8_zero(), c02 = v8_zero();
      v8d c10 = v8_zero(), c11 = v8_zero(), c12 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c22 = v8_zero();
      v8d c30 = v8_zero(), c31 = v8_zero(), c32 = v8_zero();
      v8d c40 = v8_zero(), c41 = v8_zero(), c42 = v8_zero();
      v8d c50 = v8_zero(), c51 = v8_zero(), c52 = v8_zero();
      for (int kk = 0; kk < k; kk++) {
        const v8d b0 = Bp[3 * kk], b1 = Bp[3 * kk + 1], b2 = Bp[3 * kk + 2];
        v8d va;
        va = v8_bcast(a0[kk]); c00 += va * b0; c01 += va * b1; c02 += va * b2;
        va = v8_bcast(a1[kk]); c10 += va * b0; c11 += va * b1; c12 += va * b2;
        va = v8_bcast(a2[kk]); c20 += va * b0; c21 += va * b1; c22 += va * b2;
        va = v8_bcast(a3[kk]); c30 += va * b0; c31 += va * b1; c32 += va * b2;
        va = v8_bcast(a4[kk]); c40 += va * b0; c41 += va * b1; c42 += va * b2;
        va = v8_bcast(a5[kk]); c50 += va * b0; c51 += va * b1; c52 += va * b2;
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c00); v8_storeu(C0 + 8, c01); v8_mask_storeu(C0 + 16, m2, c02); C0 += n;
      v8_storeu(C0, c10); v8_storeu(C0 + 8, c11); v8_mask_storeu(C0 + 16, m2, c12); C0 += n;
      v8_storeu(C0, c20); v8_storeu(C0 + 8, c21); v8_mask_storeu(C0 + 16, m2, c22); C0 += n;
      v8_storeu(C0, c30); v8_storeu(C0 + 8, c31); v8_mask_storeu(C0 + 16, m2, c32); C0 += n;
      v8_storeu(C0, c40); v8_storeu(C0 + 8, c41); v8_mask_storeu(C0 + 16, m2, c42); C0 += n;
      v8_storeu(C0, c50); v8_storeu(C0 + 8, c51); v8_mask_storeu(C0 + 16, m2, c52);
    }
    for (; i0 < m; i0++) {
      const double *a0 = Ab + (size_t)i0 * k;
      v8d c0 = v8_zero(), c1 = v8_zero(), c2 = v8_zero();
      for (int kk = 0; kk < k; kk++) {
        const v8d va = v8_bcast(a0[kk]);
        c0 += va * Bp[3 * kk]; c1 += va * Bp[3 * kk + 1]; c2 += va * Bp[3 * kk + 2];
      }
      double *C0 = Cb + (size_t)i0 * n;
      v8_storeu(C0, c0); v8_storeu(C0 + 8, c1); v8_mask_storeu(C0 + 16, m2, c2);
    }
  }
}
#endif

/* --- 6) AVX2 256-bit (4-wide) MR=4, NR=8 --- */
#if defined(__AVX2__) && defined(M723_VARIANT_AVX2_MR4)
__attribute__((noinline))
static void sy_avx2_mr4(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 4 <= m; i0 += 4) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k;
      int j0 = 0;
      for (; j0 + 8 <= n; j0 += 8) {
        const double *Bk = Bb + j0;
        v4d c00 = v4_zero(), c01 = v4_zero(), c10 = v4_zero(), c11 = v4_zero();
        v4d c20 = v4_zero(), c21 = v4_zero(), c30 = v4_zero(), c31 = v4_zero();
        for (int kk = 0; kk < k; kk++, Bk += n) {
          const v4d b0 = v4_loadu(Bk), b1 = v4_loadu(Bk + 4);
          v4d va;
          va = v4_bcast(a0[kk]); c00 += va * b0; c01 += va * b1;
          va = v4_bcast(a1[kk]); c10 += va * b0; c11 += va * b1;
          va = v4_bcast(a2[kk]); c20 += va * b0; c21 += va * b1;
          va = v4_bcast(a3[kk]); c30 += va * b0; c31 += va * b1;
        }
        double *C0 = Cb + (size_t)i0 * n + j0;
        v4_storeu(C0, c00); v4_storeu(C0 + 4, c01); C0 += n;
        v4_storeu(C0, c10); v4_storeu(C0 + 4, c11); C0 += n;
        v4_storeu(C0, c20); v4_storeu(C0 + 4, c21); C0 += n;
        v4_storeu(C0, c30); v4_storeu(C0 + 4, c31);
      }
      for (; j0 < n; j0++) {
        double s0 = 0, s1 = 0, s2 = 0, s3 = 0;
        for (int kk = 0; kk < k; kk++) {
          double bv = Bb[(size_t)kk * n + j0];
          s0 += a0[kk] * bv; s1 += a1[kk] * bv; s2 += a2[kk] * bv; s3 += a3[kk] * bv;
        }
        Cb[(size_t)i0 * n + j0] = s0; Cb[(size_t)(i0 + 1) * n + j0] = s1;
        Cb[(size_t)(i0 + 2) * n + j0] = s2; Cb[(size_t)(i0 + 3) * n + j0] = s3;
      }
    }
    for (; i0 < m; i0++) {
      for (int j = 0; j < n; j++) {
        double s = 0;
        for (int kk = 0; kk < k; kk++) s += Ab[(size_t)i0 * k + kk] * Bb[(size_t)kk * n + j];
        Cb[(size_t)i0 * n + j] = s;
      }
    }
  }
}
#endif

__attribute__((optimize("O0")))
int shiyan_struct_gemm(const char *variant_id, const double *A, const double *B, double *C, const double *bias,
                       int batch, int m, int n, int k, int fused_family) {
  (void)variant_id; (void)bias; (void)fused_family;
  const int nv = (n + 7) >> 3;
#if defined(__AVX512F__) && defined(M723_VARIANT_MR4_NV23_KU1)
  if (nv == 2) { sy_nv2_mr4(A, B, C, batch, m, n, k); return 1; }
  if (nv == 3) { sy_nv3_mr4(A, B, C, batch, m, n, k); return 1; }
#elif defined(__AVX512F__) && defined(M723_VARIANT_MR4_NV23_KU2)
  if (nv == 2) { sy_nv2_mr4_ku2(A, B, C, batch, m, n, k); return 1; }
  if (nv == 3) { sy_nv3_mr4_ku2(A, B, C, batch, m, n, k); return 1; }
#elif defined(__AVX512F__) && defined(M723_VARIANT_MR5_NV23_KU1)
  if (nv == 2) { sy_nv2_mr5(A, B, C, batch, m, n, k); return 1; }
  if (nv == 3) { sy_nv3_mr5(A, B, C, batch, m, n, k); return 1; }
#elif defined(__AVX512F__) && defined(M723_VARIANT_MR6_NV23_KU1)
  if (nv == 2) { sy_nv2_mr6(A, B, C, batch, m, n, k); return 1; }
  if (nv == 3) { sy_nv3_mr6(A, B, C, batch, m, n, k); return 1; }
#elif defined(__AVX512F__) && defined(M723_VARIANT_MR6_NV23_PACKB)
  if (nv == 2 && k <= 32) { sy_nv2_mr6_packb(A, B, C, batch, m, n, k); return 1; }
  if (nv == 3 && k <= 32) { sy_nv3_mr6_packb(A, B, C, batch, m, n, k); return 1; }
#elif defined(__AVX2__) && defined(M723_VARIANT_AVX2_MR4)
  sy_avx2_mr4(A, B, C, batch, m, n, k); return 1;
#endif
  sy_m723_scalar_g(A, B, C, batch, m, n, k);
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

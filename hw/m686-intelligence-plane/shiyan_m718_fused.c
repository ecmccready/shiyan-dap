/*
 * M718 Lean Single-Class Fused Specialist (CPU_LIVE):
 *  - sy_m711_lean_fused_f: BIT-EXACT output to M711/M714/M716 fused path.
 *  - Zero dead non-fused branches, zero <string.h> overhead, optional per-regime
 *    single-kernel compilation (-DM718_FUSED_NV1_ONLY or -DM718_FUSED_NV23_ONLY)
 *    to minimize artifact build cost.
 */
#include <stddef.h>
#include <stdint.h>

static inline int m718_streq(const char *a, const char *b) {
  while (*a && (*a == *b)) { a++; b++; }
  return *a == *b;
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

#if !defined(M718_FUSED_NV23_ONLY)
__attribute__((noinline))
static void sy_m718_nv1_fused(const double * __restrict A, const double * __restrict B,
                              double * __restrict C, const double * __restrict bias,
                              int batch, int m, int n, int k) {
  const mask8_t m0 = make_mask(n);
  const v8d bv0 = v8_maskz_loadu(m0, bias);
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
      v8_mask_storeu(Cb + (size_t)i0 * n, m0, v8_max(c0, z0));
      v8_mask_storeu(Cb + (size_t)(i0 + 1) * n, m0, v8_max(c1, z0));
      v8_mask_storeu(Cb + (size_t)(i0 + 2) * n, m0, v8_max(c2, z0));
      v8_mask_storeu(Cb + (size_t)(i0 + 3) * n, m0, v8_max(c3, z0));
    }
    for (; i0 < m; i0++) {
      v8d c0 = bv0;
      const double *a0 = Ab + (size_t)i0 * k;
      for (int kk = 0; kk < k; kk++) c0 += v8_bcast(a0[kk]) * v8_maskz_loadu(m0, Bb + (size_t)kk * n);
      v8_mask_storeu(Cb + (size_t)i0 * n, m0, v8_max(c0, z0));
    }
  }
}
#endif

#if !defined(M718_FUSED_NV1_ONLY)
__attribute__((noinline))
static void sy_m718_nv23_fused(const double * __restrict A, const double * __restrict B,
                               double * __restrict C, const double * __restrict bias,
                               int batch, int m, int n, int k) {
  const int nv = (n + 7) >> 3;
  const mask8_t m1 = make_mask(n - 8);
  const mask8_t m2 = nv >= 3 ? make_mask(n - 16) : (mask8_t)0;
  const v8d bv0 = v8_loadu(bias);
  const v8d bv1 = v8_maskz_loadu(m1, bias + 8);
  const v8d bv2 = nv >= 3 ? v8_maskz_loadu(m2, bias + 16) : v8_zero();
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
      v8_storeu(Cb + (size_t)i0 * n, v8_max(c00, z0)); v8_mask_storeu(Cb + (size_t)i0 * n + 8, m1, v8_max(c01, z0));
      v8_storeu(Cb + (size_t)(i0 + 1) * n, v8_max(c10, z0)); v8_mask_storeu(Cb + (size_t)(i0 + 1) * n + 8, m1, v8_max(c11, z0));
      v8_storeu(Cb + (size_t)(i0 + 2) * n, v8_max(c20, z0)); v8_mask_storeu(Cb + (size_t)(i0 + 2) * n + 8, m1, v8_max(c21, z0));
      v8_storeu(Cb + (size_t)(i0 + 3) * n, v8_max(c30, z0)); v8_mask_storeu(Cb + (size_t)(i0 + 3) * n + 8, m1, v8_max(c31, z0));
      if (nv >= 3) {
        v8_mask_storeu(Cb + (size_t)i0 * n + 16, m2, v8_max(c02, z0));
        v8_mask_storeu(Cb + (size_t)(i0 + 1) * n + 16, m2, v8_max(c12, z0));
        v8_mask_storeu(Cb + (size_t)(i0 + 2) * n + 16, m2, v8_max(c22, z0));
        v8_mask_storeu(Cb + (size_t)(i0 + 3) * n + 16, m2, v8_max(c32, z0));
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
      v8_storeu(Cb + (size_t)i0 * n, v8_max(c0, z0)); v8_mask_storeu(Cb + (size_t)i0 * n + 8, m1, v8_max(c1, z0));
      if (nv >= 3) v8_mask_storeu(Cb + (size_t)i0 * n + 16, m2, v8_max(c2, z0));
    }
  }
}
#endif
#endif

static void sy_m718_scalar_f(const double *A, const double *B, double *C, const double *bias,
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
  if (!m718_streq(variant_id, "sy_m711_lean_fused_f")) return 0;
  int fused = fused_family ? 1 : 0;
#if defined(__AVX512F__)
  if (fused) {
#if !defined(M718_FUSED_NV23_ONLY)
    if (n <= 8) { sy_m718_nv1_fused(A, B, C, bias, batch, m, n, k); return 1; }
#endif
#if !defined(M718_FUSED_NV1_ONLY)
    if (n > 8 && n <= 24) { sy_m718_nv23_fused(A, B, C, bias, batch, m, n, k); return 1; }
#endif
  }
#endif
  sy_m718_scalar_f(A, B, C, bias, batch, m, n, k, fused);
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

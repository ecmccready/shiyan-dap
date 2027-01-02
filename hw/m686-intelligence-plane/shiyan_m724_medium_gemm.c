/*
 * M724 Minimal Standalone Medium-GEMM Specialist TU (CPU_LIVE):
 *  - Zero libc headers; ONLY the winning AVX-512 MR=4 KU=1 microkernel (nv in {2, 3}, m,n,k in [13,20]).
 *  - Supports M724_PRAGMA_O1 (compile TU at -O0/-Og, hot microkernels at targeted O1) to cut build ms.
 *  - Cold scalar fallback and dispatch wrappers always compiled at -O0.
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

#if defined(M724_PRAGMA_O1)
#define M724_HOT_ATTR __attribute__((noinline, optimize("O1", "strict-aliasing", "no-ivopts", "no-tree-vrp", "no-tree-dominator-opts")))
#else
#define M724_HOT_ATTR __attribute__((noinline))
#endif

__attribute__((optimize("O0"), noinline))
static void sy_m724_scalar_g(const double *A, const double *B, double *C, int batch, int m, int n, int k) {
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

#if defined(__AVX512F__)
M724_HOT_ATTR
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

M724_HOT_ATTR
static void sy_nv3_mr4(const double * __restrict A, const double * __restrict B, double * __restrict C, int batch, int m, int n, int k) {
  const mask8_t m2 = make_mask(n - 16);
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 4 <= m; i0 += 4) {
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k, *Bk = Bb;
      v8d c00 = v8_zero(), c01 = v8_zero(), c02 = v8_zero(), c10 = v8_zero(), c11 = v8_zero(), c12 = v8_zero();
      v8d c20 = v8_zero(), c21 = v8_zero(), c22 = v8_zero(), c30 = v8_zero(), c31 = v8_zero(), c32 = v8_zero();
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

__attribute__((optimize("O0")))
int shiyan_struct_gemm(const char *variant_id, const double *A, const double *B, double *C, const double *bias,
                       int batch, int m, int n, int k, int fused_family) {
  (void)variant_id; (void)bias; (void)fused_family;
  const int nv = (n + 7) >> 3;
#if defined(__AVX512F__)
  if (nv == 2) { sy_nv2_mr4(A, B, C, batch, m, n, k); return 1; }
  if (nv == 3) { sy_nv3_mr4(A, B, C, batch, m, n, k); return 1; }
#endif
  sy_m724_scalar_g(A, B, C, batch, m, n, k);
  return 1;
}

__attribute__((optimize("O0")))
int shiyan_struct_probe(const char *variant_id) { (void)variant_id; return 1; }

__attribute__((optimize("O0")))
int shiyan_generated_kernel(const char *variant_id, const double *A, const double *B, double *C, const double *bias,
                            int batch, int m, int n, int k, int fused_family) {
  return shiyan_struct_gemm(variant_id, A, B, C, bias, batch, m, n, k, fused_family);
}

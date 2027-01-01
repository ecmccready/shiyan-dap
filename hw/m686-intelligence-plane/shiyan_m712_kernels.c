/*
 * M712 Shiyan Frontier Convergence Compact Pareto Specialist & Merged Microkernels (CPU_LIVE).
 * Single compact TU compiled at -O2 -march=native (-lm only, zero libopenblas.so init, ~220ms live compile).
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

/* Parent: M706 compact MR=4+1 AVX-512 kernel (general N) */
static void sy_m712_lean_mr4(const double * __restrict A, const double * __restrict B,
                             double * __restrict C, const double * __restrict bias,
                             int batch, int m, int n, int k, int fused) {
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  const v8d z0 = v8_zero();
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    for (int j0 = 0; j0 < n; j0 += 8) {
      const mask8_t mj = make_mask(n - j0);
      const v8d bv = (fused && bias) ? v8_maskz_loadu(mj, bias + j0) : z0;
      int i0 = 0;
      for (; i0 + 4 <= m; i0 += 4) {
        v8d c0 = bv, c1 = bv, c2 = bv, c3 = bv;
        const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k;
        for (int kk = 0; kk < k; kk++) {
          const v8d b0 = v8_maskz_loadu(mj, Bb + (size_t)kk * n + j0);
          c0 += v8_bcast(a0[kk]) * b0; c1 += v8_bcast(a1[kk]) * b0;
          c2 += v8_bcast(a2[kk]) * b0; c3 += v8_bcast(a3[kk]) * b0;
        }
        if (fused) { c0 = v8_max(c0, z0); c1 = v8_max(c1, z0); c2 = v8_max(c2, z0); c3 = v8_max(c3, z0); }
        v8_mask_storeu(Cb + (size_t)i0 * n + j0, mj, c0);
        v8_mask_storeu(Cb + (size_t)(i0 + 1) * n + j0, mj, c1);
        v8_mask_storeu(Cb + (size_t)(i0 + 2) * n + j0, mj, c2);
        v8_mask_storeu(Cb + (size_t)(i0 + 3) * n + j0, mj, c3);
      }
      for (; i0 < m; i0++) {
        v8d c0 = bv;
        const double *a0 = Ab + (size_t)i0 * k;
        for (int kk = 0; kk < k; kk++) c0 += v8_bcast(a0[kk]) * v8_maskz_loadu(mj, Bb + (size_t)kk * n + j0);
        if (fused) c0 = v8_max(c0, z0);
        v8_mask_storeu(Cb + (size_t)i0 * n + j0, mj, c0);
      }
    }
  }
}

/* Hoisted nv1 (n<=8) & nv23 (n<=24) specialists (M703/M707/M708+ parents & lean hoisted merges) */
static void sy_m712_nv1(const double * __restrict A, const double * __restrict B,
                        double * __restrict C, const double * __restrict bias,
                        int batch, int m, int n, int k, int fused, int mr2_tail) {
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  const mask8_t m0 = make_mask(n);
  const v8d z0 = v8_zero(), bv0 = (fused && bias) ? v8_maskz_loadu(m0, bias) : z0;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA, *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 4 <= m; i0 += 4) {
      v8d c0 = bv0, c1 = bv0, c2 = bv0, c3 = bv0;
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k;
      for (int kk = 0; kk < k; kk++) {
        const v8d b0 = v8_maskz_loadu(m0, Bb + (size_t)kk * n);
        c0 += v8_bcast(a0[kk]) * b0; c1 += v8_bcast(a1[kk]) * b0;
        c2 += v8_bcast(a2[kk]) * b0; c3 += v8_bcast(a3[kk]) * b0;
      }
      if (fused) { c0 = v8_max(c0, z0); c1 = v8_max(c1, z0); c2 = v8_max(c2, z0); c3 = v8_max(c3, z0); }
      v8_mask_storeu(Cb + (size_t)i0 * n, m0, c0);
      v8_mask_storeu(Cb + (size_t)(i0 + 1) * n, m0, c1);
      v8_mask_storeu(Cb + (size_t)(i0 + 2) * n, m0, c2);
      v8_mask_storeu(Cb + (size_t)(i0 + 3) * n, m0, c3);
    }
    if (mr2_tail && i0 + 2 <= m) {
      v8d c0 = bv0, c1 = bv0;
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k;
      for (int kk = 0; kk < k; kk++) {
        const v8d b0 = v8_maskz_loadu(m0, Bb + (size_t)kk * n);
        c0 += v8_bcast(a0[kk]) * b0; c1 += v8_bcast(a1[kk]) * b0;
      }
      if (fused) { c0 = v8_max(c0, z0); c1 = v8_max(c1, z0); }
      v8_mask_storeu(Cb + (size_t)i0 * n, m0, c0);
      v8_mask_storeu(Cb + (size_t)(i0 + 1) * n, m0, c1);
      i0 += 2;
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

static void sy_m712_nv23(const double * __restrict A, const double * __restrict B,
                         double * __restrict C, const double * __restrict bias,
                         int batch, int m, int n, int k, int fused, int mr2_tail) {
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  const int nv = (n + 7) >> 3;
  const mask8_t m1 = make_mask(n - 8), m2 = make_mask(n - 16);
  const v8d z0 = v8_zero();
  const v8d bv0 = (fused && bias) ? v8_loadu(bias) : z0;
  const v8d bv1 = (fused && bias) ? v8_maskz_loadu(m1, bias + 8) : z0;
  const v8d bv2 = (fused && bias && nv >= 3) ? v8_maskz_loadu(m2, bias + 16) : z0;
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
    if (mr2_tail && i0 + 2 <= m) {
      v8d c00 = bv0, c10 = bv0, c01 = bv1, c11 = bv1, c02 = bv2, c12 = bv2;
      const double *a0 = Ab + (size_t)i0 * k, *a1 = a0 + k;
      for (int kk = 0; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d b0 = v8_loadu(Bk), b1 = v8_maskz_loadu(m1, Bk + 8);
        const v8d va0 = v8_bcast(a0[kk]), va1 = v8_bcast(a1[kk]);
        c00 += va0 * b0; c10 += va1 * b0; c01 += va0 * b1; c11 += va1 * b1;
        if (nv >= 3) { const v8d b2 = v8_maskz_loadu(m2, Bk + 16); c02 += va0 * b2; c12 += va1 * b2; }
      }
      if (fused) {
        c00 = v8_max(c00, z0); c10 = v8_max(c10, z0); c01 = v8_max(c01, z0); c11 = v8_max(c11, z0);
        if (nv >= 3) { c02 = v8_max(c02, z0); c12 = v8_max(c12, z0); }
      }
      v8_storeu(Cb + (size_t)i0 * n, c00); v8_mask_storeu(Cb + (size_t)i0 * n + 8, m1, c01);
      v8_storeu(Cb + (size_t)(i0 + 1) * n, c10); v8_mask_storeu(Cb + (size_t)(i0 + 1) * n + 8, m1, c11);
      if (nv >= 3) { v8_mask_storeu(Cb + (size_t)i0 * n + 16, m2, c02); v8_mask_storeu(Cb + (size_t)(i0 + 1) * n + 16, m2, c12); }
      i0 += 2;
    }
    for (; i0 < m; i0++) {
      v8d c00 = bv0, c01 = bv1, c02 = bv2;
      const double *a0 = Ab + (size_t)i0 * k;
      for (int kk = 0; kk < k; kk++) {
        const double *Bk = Bb + (size_t)kk * n;
        const v8d va0 = v8_bcast(a0[kk]);
        c00 += va0 * v8_loadu(Bk); c01 += va0 * v8_maskz_loadu(m1, Bk + 8);
        if (nv >= 3) c02 += va0 * v8_maskz_loadu(m2, Bk + 16);
      }
      if (fused) { c00 = v8_max(c00, z0); c01 = v8_max(c01, z0); if (nv >= 3) c02 = v8_max(c02, z0); }
      v8_storeu(Cb + (size_t)i0 * n, c00); v8_mask_storeu(Cb + (size_t)i0 * n + 8, m1, c01);
      if (nv >= 3) v8_mask_storeu(Cb + (size_t)i0 * n + 16, m2, c02);
    }
  }
}
#endif

static void sy_m712_scalar(const double *A, const double *B, double *C, const double *bias,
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

int shiyan_struct_gemm(const char *v, const double *A, const double *B, double *C, const double *bias,
                       int batch, int m, int n, int k, int fused_family) {
  int is_f = (strcmp(v, "sy_m712_lean_mr4_f") == 0 || strcmp(v, "sy_m712_lean_fused_f") == 0 || strcmp(v, "sy_m712_merge_fused_mr4_lean_f") == 0);
  int is_g = (strcmp(v, "sy_m712_lean_mr4_n") == 0 || strcmp(v, "sy_m712_mr4_nv_n") == 0 || strcmp(v, "sy_m712_mr42_n") == 0 || strcmp(v, "sy_m712_merge_mr42_lean_n") == 0 || strcmp(v, "sy_m712_merge_nv_k2_lean_n") == 0);
  if (!is_f && !is_g) return 0;
  int fused = is_f && fused_family;
#if defined(__AVX512F__)
  if (strcmp(v, "sy_m712_lean_mr4_n") == 0 || strcmp(v, "sy_m712_lean_mr4_f") == 0) {
    sy_m712_lean_mr4(A, B, C, bias, batch, m, n, k, fused); return 1;
  }
  int mr2 = (strcmp(v, "sy_m712_mr42_n") == 0 || strcmp(v, "sy_m712_lean_fused_f") == 0 || strcmp(v, "sy_m712_merge_mr42_lean_n") == 0 || strcmp(v, "sy_m712_merge_fused_mr4_lean_f") == 0);
  if (n <= 8) { sy_m712_nv1(A, B, C, bias, batch, m, n, k, fused, mr2); return 1; }
  if (n <= 24) { sy_m712_nv23(A, B, C, bias, batch, m, n, k, fused, mr2); return 1; }
  sy_m712_lean_mr4(A, B, C, bias, batch, m, n, k, fused); return 1;
#endif
  sy_m712_scalar(A, B, C, bias, batch, m, n, k, fused);
  return 1;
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

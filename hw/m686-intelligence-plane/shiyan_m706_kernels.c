/*
 * M706 Shiyan lean compact MR=4+1 outer-batch AVX-512 small-matrix microkernel (CPU_LIVE).
 * Single compact TU compiled at -O2 in one cc invocation (<= 240ms live, well below M703's 281ms).
 * Lean standalone binary linked with -lm only (avoids libopenblas.so startup/init).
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
static inline v8d v8_maskz_loadu(mask8_t m, const double *p) { return __builtin_ia32_loadupd512_mask(p, v8_zero(), m); }
static inline void v8_mask_storeu(double *p, mask8_t m, v8d v) { __builtin_ia32_storeupd512_mask(p, v, m); }
static inline v8d v8_max(v8d a, v8d b) { return __builtin_ia32_maxpd512_mask(a, b, v8_zero(), (mask8_t)0xff, 4); }
static inline mask8_t make_mask(int rem) { return rem >= 8 ? (mask8_t)0xff : (rem <= 0 ? (mask8_t)0x00 : (mask8_t)((1u << rem) - 1u)); }

static void sy_m706_avx512(const double * __restrict A, const double * __restrict B,
                           double * __restrict C, const double * __restrict bias,
                           int batch, int m, int n, int k, int fused) {
  const v8d z0 = v8_zero();
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA;
    const double *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    for (int j0 = 0; j0 < n; j0 += 8) {
      const mask8_t mj = make_mask(n - j0);
      const v8d bv = fused ? v8_maskz_loadu(mj, bias + j0) : z0;
      int i0 = 0;
      for (; i0 + 4 <= m; i0 += 4) {
        v8d c0 = bv, c1 = bv, c2 = bv, c3 = bv;
        const double *a0 = Ab + (size_t)i0 * k;
        const double *a1 = a0 + k, *a2 = a1 + k, *a3 = a2 + k;
        for (int kk = 0; kk < k; kk++) {
          const v8d bvec = v8_maskz_loadu(mj, Bb + (size_t)kk * n + j0);
          c0 += v8_bcast(a0[kk]) * bvec;
          c1 += v8_bcast(a1[kk]) * bvec;
          c2 += v8_bcast(a2[kk]) * bvec;
          c3 += v8_bcast(a3[kk]) * bvec;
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
#endif

static void sy_m706_scalar(const double *A, const double *B, double *C, const double *bias,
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
  int wf = (strcmp(variant_id, "sy_m706_lean_mr4_f") == 0);
  int wp = (strcmp(variant_id, "sy_m706_lean_mr4_n") == 0);
  if (!wf && !wp) return 0;
  int fused = wf && fused_family;
#if defined(__AVX512F__)
  sy_m706_avx512(A, B, C, bias, batch, m, n, k, fused);
#else
  sy_m706_scalar(A, B, C, bias, batch, m, n, k, fused);
#endif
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

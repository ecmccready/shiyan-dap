/*
 * M703 Shiyan compact single-function AVX-512 small-matrix microkernels (CPU_LIVE).
 *
 * Unifies M701's winning MR=4+1 kernel (sy_m703_mr4_pf0_{n,f}) and M702's
 * MR=6+4+1 kernel (sy_m703_mr6_pf0_{n,f}) in ONE compact function (NV in {1,2,3})
 * compiled at -O2 to minimize real host compile work while preserving AVX-512 throughput.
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
static inline v8d v8_maskz_loadu(mask8_t m, const double *p) {
  return __builtin_ia32_loadupd512_mask(p, v8_zero(), m);
}
static inline void v8_mask_storeu(double *p, mask8_t m, v8d v) {
  __builtin_ia32_storeupd512_mask(p, v, m);
}
static inline v8d v8_max(v8d a, v8d b) {
  return __builtin_ia32_maxpd512_mask(a, b, v8_zero(), (mask8_t)0xff, 4);
}
static inline mask8_t make_mask(int rem) {
  return rem >= 8 ? (mask8_t)0xff : (rem <= 0 ? (mask8_t)0x00 : (mask8_t)((1u << rem) - 1u));
}

#define M703_TILE(MR) do { \
  v8d acc[MR]; \
  for (int r = 0; r < (MR); r++) acc[r] = bv; \
  int kk = 0; \
  for (; kk + 1 < k; kk += 2) { \
    const double *Bk0 = Bb + (size_t)kk * n + col; \
    const v8d b0 = v8_maskz_loadu(vmask, Bk0); \
    const v8d b1 = v8_maskz_loadu(vmask, Bk0 + n); \
    for (int r = 0; r < (MR); r++) { \
      const double *Ar = Ab + (size_t)(i0 + r) * k + kk; \
      acc[r] += v8_bcast(Ar[0]) * b0 + v8_bcast(Ar[1]) * b1; \
    } \
  } \
  if (kk < k) { \
    const double *Bk0 = Bb + (size_t)kk * n + col; \
    const v8d b0 = v8_maskz_loadu(vmask, Bk0); \
    for (int r = 0; r < (MR); r++) acc[r] += v8_bcast(Ab[(size_t)(i0 + r) * k + kk]) * b0; \
  } \
  for (int r = 0; r < (MR); r++) { \
    double *Cr = Cb + (size_t)(i0 + r) * n + col; \
    v8_mask_storeu(Cr, vmask, fuse ? v8_max(acc[r], zero) : acc[r]); \
  } \
} while (0)

static void sy_m703_avx512(const double * __restrict__ A, const double * __restrict__ B,
                           double * __restrict__ C, const double * __restrict__ bias,
                           int batch, int m, int n, int k, int fuse, int use_mr6) {
  const int nv = (n + 7) / 8;
  const v8d zero = v8_zero();
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int v = 0; v < nv; v++) {
    const int col = 8 * v;
    const mask8_t vmask = (v == nv - 1) ? make_mask(n - col) : (mask8_t)0xff;
    const v8d bv = fuse ? v8_maskz_loadu(vmask, bias + col) : zero;
    for (int b = 0; b < batch; b++) {
      const double *Ab = A + (size_t)b * sA;
      const double *Bb = B + (size_t)b * sB;
      double *Cb = C + (size_t)b * sC;
      int i0 = 0;
      if (use_mr6) { for (; i0 + 6 <= m; i0 += 6) { M703_TILE(6); } }
      for (; i0 + 4 <= m; i0 += 4) { M703_TILE(4); }
      for (; i0 < m; i0++) { M703_TILE(1); }
    }
  }
}
#endif

int shiyan_struct_gemm(
    const char *variant_id,
    const double *A,
    const double *B,
    double *C,
    const double *bias,
    int batch,
    int m,
    int n,
    int k,
    int fused_family) {
#if defined(__AVX512F__)
  int nv = (n + 7) / 8;
  int use_mr6 = (variant_id && strstr(variant_id, "_mr6_") != NULL) ? 1 : 0;
  if (nv >= 1 && nv <= 3) {
    sy_m703_avx512(A, B, C, bias, batch, m, n, k, fused_family, use_mr6);
    return 1;
  }
#endif
  (void)variant_id;
  return 0;
}

int shiyan_struct_probe(
    const char *variant_csv,
    const double *A,
    const double *B,
    double *C,
    const double *bias,
    int batch,
    int m,
    int n,
    int k,
    int fused_family,
    int slice_batch) {
  int sub = slice_batch > 0 && slice_batch < batch ? slice_batch : batch;
  char buf[512];
  strncpy(buf, variant_csv, sizeof(buf) - 1);
  buf[sizeof(buf) - 1] = '\0';
  char *tok = strtok(buf, ",");
  while (tok) {
    double t0 = now_ns_d();
    int ok = shiyan_struct_gemm(tok, A, B, C, bias, sub, m, n, k, fused_family);
    double dt = now_ns_d() - t0;
    printf("PROBE %s %.0f %s\n", tok, dt, ok ? "OK" : "FAIL");
    tok = strtok(NULL, ",");
  }
  return 1;
}

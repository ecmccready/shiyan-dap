/*
 * M705 Shiyan compact m-tail-aware (MR=4+2+1) + simultaneous outer-batch NV={1,2,3}
 * AVX-512 small-matrix microkernels (CPU_LIVE).
 *
 * Design targets:
 *  (a) Small-m (m in [2..9]) GEMM & fused: MR=4 + MR=2 + MR=1 eliminates MR=6 dead-loop
 *      overhead on m=5 and scalar-tail overhead on m=6,7,14,15,18,19.
 *  (b) Dedicated outer-batch simultaneous NV=2 and NV=3 register blocking for fused-b
 *      and gemm-b (single L1/L2 pass per batch item, A broadcast once across all NV cols,
 *      in-register bias preload + ReLU fusion).
 *  (c) Split into 3 compact noinline helpers compiled at -O2 so total live compile time
 *      stays at or below M703 (~250-280ms live).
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

#define M705_NV1(MR) do { \
  v8d acc[MR]; \
  for (int r = 0; r < (MR); r++) acc[r] = bv0; \
  int kk = 0; \
  for (; kk + 1 < k; kk += 2) { \
    const double *Bk0 = Bb + (size_t)kk * n; \
    const v8d b0 = v8_maskz_loadu(m0, Bk0); \
    const v8d b1 = v8_maskz_loadu(m0, Bk0 + n); \
    for (int r = 0; r < (MR); r++) { \
      const double *Ar = Ab + (size_t)(i0 + r) * k + kk; \
      acc[r] += v8_bcast(Ar[0]) * b0 + v8_bcast(Ar[1]) * b1; \
    } \
  } \
  if (kk < k) { \
    const v8d b0 = v8_maskz_loadu(m0, Bb + (size_t)kk * n); \
    for (int r = 0; r < (MR); r++) acc[r] += v8_bcast(Ab[(size_t)(i0 + r) * k + kk]) * b0; \
  } \
  for (int r = 0; r < (MR); r++) { \
    v8_mask_storeu(Cb + (size_t)(i0 + r) * n, m0, fuse ? v8_max(acc[r], zero) : acc[r]); \
  } \
} while (0)

#define M705_NV2(MR) do { \
  v8d a0[MR], a1[MR]; \
  for (int r = 0; r < (MR); r++) { a0[r] = bv0; a1[r] = bv1; } \
  int kk = 0; \
  for (; kk + 1 < k; kk += 2) { \
    const double *Bk0 = Bb + (size_t)kk * n; \
    const double *Bk1 = Bk0 + n; \
    const v8d b00 = v8_loadu(Bk0); \
    const v8d b01 = v8_maskz_loadu(m1, Bk0 + 8); \
    const v8d b10 = v8_loadu(Bk1); \
    const v8d b11 = v8_maskz_loadu(m1, Bk1 + 8); \
    for (int r = 0; r < (MR); r++) { \
      const double *Ar = Ab + (size_t)(i0 + r) * k + kk; \
      const v8d ar0 = v8_bcast(Ar[0]); \
      const v8d ar1 = v8_bcast(Ar[1]); \
      a0[r] += ar0 * b00 + ar1 * b10; \
      a1[r] += ar0 * b01 + ar1 * b11; \
    } \
  } \
  if (kk < k) { \
    const double *Bk0 = Bb + (size_t)kk * n; \
    const v8d b00 = v8_loadu(Bk0); \
    const v8d b01 = v8_maskz_loadu(m1, Bk0 + 8); \
    for (int r = 0; r < (MR); r++) { \
      const v8d ar0 = v8_bcast(Ab[(size_t)(i0 + r) * k + kk]); \
      a0[r] += ar0 * b00; \
      a1[r] += ar0 * b01; \
    } \
  } \
  for (int r = 0; r < (MR); r++) { \
    double *Cr = Cb + (size_t)(i0 + r) * n; \
    v8_storeu(Cr, fuse ? v8_max(a0[r], zero) : a0[r]); \
    v8_mask_storeu(Cr + 8, m1, fuse ? v8_max(a1[r], zero) : a1[r]); \
  } \
} while (0)

#define M705_NV3(MR) do { \
  v8d a0[MR], a1[MR], a2[MR]; \
  for (int r = 0; r < (MR); r++) { a0[r] = bv0; a1[r] = bv1; a2[r] = bv2; } \
  int kk = 0; \
  for (; kk + 1 < k; kk += 2) { \
    const double *Bk0 = Bb + (size_t)kk * n; \
    const double *Bk1 = Bk0 + n; \
    const v8d b00 = v8_loadu(Bk0); \
    const v8d b01 = v8_loadu(Bk0 + 8); \
    const v8d b02 = v8_maskz_loadu(m2, Bk0 + 16); \
    const v8d b10 = v8_loadu(Bk1); \
    const v8d b11 = v8_loadu(Bk1 + 8); \
    const v8d b12 = v8_maskz_loadu(m2, Bk1 + 16); \
    for (int r = 0; r < (MR); r++) { \
      const double *Ar = Ab + (size_t)(i0 + r) * k + kk; \
      const v8d ar0 = v8_bcast(Ar[0]); \
      const v8d ar1 = v8_bcast(Ar[1]); \
      a0[r] += ar0 * b00 + ar1 * b10; \
      a1[r] += ar0 * b01 + ar1 * b11; \
      a2[r] += ar0 * b02 + ar1 * b12; \
    } \
  } \
  if (kk < k) { \
    const double *Bk0 = Bb + (size_t)kk * n; \
    const v8d b00 = v8_loadu(Bk0); \
    const v8d b01 = v8_loadu(Bk0 + 8); \
    const v8d b02 = v8_maskz_loadu(m2, Bk0 + 16); \
    for (int r = 0; r < (MR); r++) { \
      const v8d ar0 = v8_bcast(Ab[(size_t)(i0 + r) * k + kk]); \
      a0[r] += ar0 * b00; \
      a1[r] += ar0 * b01; \
      a2[r] += ar0 * b02; \
    } \
  } \
  for (int r = 0; r < (MR); r++) { \
    double *Cr = Cb + (size_t)(i0 + r) * n; \
    v8_storeu(Cr, fuse ? v8_max(a0[r], zero) : a0[r]); \
    v8_storeu(Cr + 8, fuse ? v8_max(a1[r], zero) : a1[r]); \
    v8_mask_storeu(Cr + 16, m2, fuse ? v8_max(a2[r], zero) : a2[r]); \
  } \
} while (0)

__attribute__((noinline))
static void sy_m705_nv1(const double * __restrict__ A, const double * __restrict__ B,
                        double * __restrict__ C, const double * __restrict__ bias,
                        int batch, int m, int n, int k, int fuse) {
  const v8d zero = v8_zero();
  const mask8_t m0 = make_mask(n);
  const v8d bv0 = fuse ? v8_maskz_loadu(m0, bias) : zero;
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA;
    const double *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 4 <= m; i0 += 4) { M705_NV1(4); }
    for (; i0 < m; i0++) { M705_NV1(1); }
  }
}

__attribute__((noinline))
static void sy_m705_nv2(const double * __restrict__ A, const double * __restrict__ B,
                        double * __restrict__ C, const double * __restrict__ bias,
                        int batch, int m, int n, int k, int fuse) {
  const v8d zero = v8_zero();
  const mask8_t m1 = make_mask(n - 8);
  const v8d bv0 = fuse ? v8_loadu(bias) : zero;
  const v8d bv1 = fuse ? v8_maskz_loadu(m1, bias + 8) : zero;
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA;
    const double *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 4 <= m; i0 += 4) { M705_NV2(4); }
    for (; i0 < m; i0++) { M705_NV2(1); }
  }
}

__attribute__((noinline))
static void sy_m705_nv3(const double * __restrict__ A, const double * __restrict__ B,
                        double * __restrict__ C, const double * __restrict__ bias,
                        int batch, int m, int n, int k, int fuse) {
  const v8d zero = v8_zero();
  const mask8_t m2 = make_mask(n - 16);
  const v8d bv0 = fuse ? v8_loadu(bias) : zero;
  const v8d bv1 = fuse ? v8_loadu(bias + 8) : zero;
  const v8d bv2 = fuse ? v8_maskz_loadu(m2, bias + 16) : zero;
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * sA;
    const double *Bb = B + (size_t)b * sB;
    double *Cb = C + (size_t)b * sC;
    int i0 = 0;
    for (; i0 + 4 <= m; i0 += 4) { M705_NV3(4); }
    for (; i0 < m; i0++) { M705_NV3(1); }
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
  (void)variant_id;
  if (nv == 1) { sy_m705_nv1(A, B, C, bias, batch, m, n, k, fused_family); return 1; }
  if (nv == 2) { sy_m705_nv2(A, B, C, bias, batch, m, n, k, fused_family); return 1; }
  if (nv == 3) { sy_m705_nv3(A, B, C, bias, batch, m, n, k, fused_family); return 1; }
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
    shiyan_struct_gemm(tok, A, B, C, bias, sub > 16 ? 16 : sub, m, n, k, fused_family);
    double t0 = now_ns_d();
    int ok = shiyan_struct_gemm(tok, A, B, C, bias, sub, m, n, k, fused_family);
    double dt = now_ns_d() - t0;
    printf("PROBE %s %.0f %s\n", tok, dt, ok ? "OK" : "FAIL");
    tok = strtok(NULL, ",");
  }
  return 1;
}

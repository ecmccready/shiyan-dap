/*
 * M704 Shiyan simultaneous multi-vector AVX-512 small-matrix microkernels (CPU_LIVE).
 *
 * Key structural fix over M703:
 * - Batch loop b is OUTER (single L1/L2 pass per matrix instead of nv full L3 sweeps).
 * - Simultaneous NV in {1, 2, 3} vector-column register blocking inside each tile:
 *     NV=1: MR*1 accumulators (1 masked B load per k-step)
 *     NV=2: MR*2 accumulators (1 full + 1 masked B load; A broadcast ONCE into 2 cols)
 *     NV=3: MR*3 accumulators (2 full + 1 masked B load; A broadcast ONCE into 3 cols;
 *           for MR=4: 12 acc + 3 B + 1 A = 16 ZMMs out of 32, zero spills, 3x fewer A loads!)
 * - In-register bias preload + ReLU fusion before a single contiguous store of C.
 * - Supports both sy_m704_mr4_pf0_{n,f} (MR=4+1) and sy_m704_mr6_pf0_{n,f} (MR=6+4+1)
 *   compiled at -O2 in one compact translation unit for low real compile cost.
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

#define M704_TILE_NV1(MR) do { \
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

#define M704_TILE_NV2(MR) do { \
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

#define M704_TILE_NV3(MR) do { \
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

static void sy_m704_avx512(const double * __restrict__ A, const double * __restrict__ B,
                           double * __restrict__ C, const double * __restrict__ bias,
                           int batch, int m, int n, int k, int fuse, int use_mr6) {
  const int nv = (n + 7) / 8;
  const v8d zero = v8_zero();
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;
  if (nv == 1) {
    const mask8_t m0 = make_mask(n);
    const v8d bv0 = fuse ? v8_maskz_loadu(m0, bias) : zero;
    for (int b = 0; b < batch; b++) {
      const double *Ab = A + (size_t)b * sA;
      const double *Bb = B + (size_t)b * sB;
      double *Cb = C + (size_t)b * sC;
      int i0 = 0;
      if (use_mr6) { for (; i0 + 6 <= m; i0 += 6) { M704_TILE_NV1(6); } }
      for (; i0 + 4 <= m; i0 += 4) { M704_TILE_NV1(4); }
      for (; i0 < m; i0++) { M704_TILE_NV1(1); }
    }
  } else if (nv == 2) {
    const mask8_t m1 = make_mask(n - 8);
    const v8d bv0 = fuse ? v8_loadu(bias) : zero;
    const v8d bv1 = fuse ? v8_maskz_loadu(m1, bias + 8) : zero;
    for (int b = 0; b < batch; b++) {
      const double *Ab = A + (size_t)b * sA;
      const double *Bb = B + (size_t)b * sB;
      double *Cb = C + (size_t)b * sC;
      int i0 = 0;
      if (use_mr6) { for (; i0 + 6 <= m; i0 += 6) { M704_TILE_NV2(6); } }
      for (; i0 + 4 <= m; i0 += 4) { M704_TILE_NV2(4); }
      for (; i0 < m; i0++) { M704_TILE_NV2(1); }
    }
  } else if (nv == 3) {
    const mask8_t m2 = make_mask(n - 16);
    const v8d bv0 = fuse ? v8_loadu(bias) : zero;
    const v8d bv1 = fuse ? v8_loadu(bias + 8) : zero;
    const v8d bv2 = fuse ? v8_maskz_loadu(m2, bias + 16) : zero;
    for (int b = 0; b < batch; b++) {
      const double *Ab = A + (size_t)b * sA;
      const double *Bb = B + (size_t)b * sB;
      double *Cb = C + (size_t)b * sC;
      int i0 = 0;
      for (; i0 + 4 <= m; i0 += 4) { M704_TILE_NV3(4); }
      for (; i0 < m; i0++) { M704_TILE_NV3(1); }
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
    sy_m704_avx512(A, B, C, bias, batch, m, n, k, fused_family, use_mr6);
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
    shiyan_struct_gemm(tok, A, B, C, bias, sub > 16 ? 16 : sub, m, n, k, fused_family);
    double t0 = now_ns_d();
    int ok = shiyan_struct_gemm(tok, A, B, C, bias, sub, m, n, k, fused_family);
    double dt = now_ns_d() - t0;
    printf("PROBE %s %.0f %s\n", tok, dt, ok ? "OK" : "FAIL");
    tok = strtok(NULL, ",");
  }
  return 1;
}

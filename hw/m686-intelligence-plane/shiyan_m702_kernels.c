/*
 * M702 Shiyan compact inner-NV AVX-512 small-matrix microkernel (CPU_LIVE).
 *
 * Keeps A broadcast ONCE across all NV=1/2/3 vector columns in registers, uses
 * MR=6 (NV=1,2) and MR=4 (NV=3) register-blocked tiles with MR=4/2/1 tail cascade,
 * 2x K-unrolling, and accumulator bias preload (zero separate epilogue pass).
 * Single-pass pf0 (no software prefetch bloat) keeps compile cost low while
 * maximizing throughput on both small (m,n,k<=10) and medium (13..20) shapes.
 */
#define _POSIX_C_SOURCE 200809L
#pragma STDC FP_CONTRACT ON
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#if defined(__AVX512F__)
typedef double v8d __attribute__((vector_size(64)));
typedef uint8_t mask8_t;

static inline v8d v8_zero(void) { return (v8d){0, 0, 0, 0, 0, 0, 0, 0}; }
static inline v8d v8_bcast(double x) { return (v8d){x, x, x, x, x, x, x, x}; }
static inline v8d v8_loadu(const double *p) { v8d v; memcpy(&v, p, 64); return v; }
static inline void v8_storeu(double *p, v8d v) { memcpy(p, &v, 64); }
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
  return rem >= 8 ? (mask8_t)0xff : (mask8_t)((1u << rem) - 1u);
}

#define LD(v, NV, p, tm) ((v) < (NV) - 1 ? v8_loadu(p) : v8_maskz_loadu((tm), (p)))
#define ST(v, NV, p, tm, x) do { if ((v) < (NV) - 1) v8_storeu((p), (x)); else v8_mask_storeu((p), (tm), (x)); } while (0)

#define M702_TILE(MR, NV) do { \
  v8d acc[MR][NV]; \
  for (int r = 0; r < (MR); r++) for (int v = 0; v < (NV); v++) acc[r][v] = bv[v]; \
  int kk = 0; \
  for (; kk + 1 < k; kk += 2) { \
    const double *Bk0 = Bb + (size_t)kk * n; \
    const double *Bk1 = Bk0 + n; \
    v8d b0[NV], b1[NV]; \
    for (int v = 0; v < (NV); v++) { \
      b0[v] = LD(v, NV, Bk0 + 8 * v, tmask); \
      b1[v] = LD(v, NV, Bk1 + 8 * v, tmask); \
    } \
    for (int r = 0; r < (MR); r++) { \
      const double *Ar = Ab + (size_t)(i0 + r) * k + kk; \
      v8d a0 = v8_bcast(Ar[0]); \
      v8d a1 = v8_bcast(Ar[1]); \
      for (int v = 0; v < (NV); v++) acc[r][v] += a0 * b0[v] + a1 * b1[v]; \
    } \
  } \
  if (kk < k) { \
    const double *Bk0 = Bb + (size_t)kk * n; \
    v8d b0[NV]; \
    for (int v = 0; v < (NV); v++) b0[v] = LD(v, NV, Bk0 + 8 * v, tmask); \
    for (int r = 0; r < (MR); r++) { \
      v8d a0 = v8_bcast(Ab[(size_t)(i0 + r) * k + kk]); \
      for (int v = 0; v < (NV); v++) acc[r][v] += a0 * b0[v]; \
    } \
  } \
  for (int r = 0; r < (MR); r++) { \
    double *Cr = Cb + (size_t)(i0 + r) * n; \
    for (int v = 0; v < (NV); v++) { \
      v8d out = fuse ? v8_max(acc[r][v], zero) : acc[r][v]; \
      ST(v, NV, Cr + 8 * v, tmask, out); \
    } \
  } \
} while (0)

#define DEF_M702_NV(NV, MR_MAIN) \
static void sy_m702_nv##NV(const double * __restrict__ A, const double * __restrict__ B, \
                           double * __restrict__ C, const double * __restrict__ bias, \
                           int batch, int m, int n, int k, int fuse) { \
  const mask8_t tmask = make_mask(n - 8 * ((NV) - 1)); \
  const v8d zero = v8_zero(); \
  v8d bv[NV]; \
  for (int v = 0; v < (NV); v++) bv[v] = fuse ? LD(v, NV, bias + 8 * v, tmask) : zero; \
  const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n; \
  for (int b = 0; b < batch; b++) { \
    const double *Ab = A + (size_t)b * sA; \
    const double *Bb = B + (size_t)b * sB; \
    double *Cb = C + (size_t)b * sC; \
    int i0 = 0; \
    for (; i0 + (MR_MAIN) <= m; i0 += (MR_MAIN)) { M702_TILE(MR_MAIN, NV); } \
    if ((MR_MAIN) > 4 && i0 + 4 <= m) { M702_TILE(4, NV); i0 += 4; } \
    if (i0 + 2 <= m) { M702_TILE(2, NV); i0 += 2; } \
    if (i0 < m) { M702_TILE(1, NV); } \
  } \
}

DEF_M702_NV(1, 6)
DEF_M702_NV(2, 6)
DEF_M702_NV(3, 4)

typedef void (*m702_fn)(const double *, const double *, double *, const double *, int, int, int, int, int);
static const m702_fn M702_TBL[3] = { sy_m702_nv1, sy_m702_nv2, sy_m702_nv3 };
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
  (void)variant_id;
#if defined(__AVX512F__)
  int nv = (n + 7) / 8;
  if (nv >= 1 && nv <= 3) {
    M702_TBL[nv - 1](A, B, C, bias, batch, m, n, k, fused_family);
    return 1;
  }
#endif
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
  return shiyan_struct_gemm(variant_csv, A, B, C, bias, sub, m, n, k, fused_family);
}

/* M700 Shiyan AVX-512 small-GEMM structural microkernels (CPU_LIVE).
 * Compact pure-GCC-vector AVX-512 implementation (zero <immintrin.h> header bloat),
 * compiled with -O3 -fno-tree-vectorize -std=c11 -ffp-contract=fast -march=native so
 * every multiply-accumulate emits native AVX-512 vfmadd231pd instructions (fixing M698's
 * -std=c11 FMA contraction disable), 2x K-unrolled register-blocked main tiles (MR in {4, 6}),
 * compact shared tail helpers, hoisted bias+ReLU fusion, and optional batch-ahead L1 prefetch.
 * Compiled once per host into standalone matrix_trial_shiyan_m700 (-lm only);
 * full compile cost is measured and billed honestly in m700-training-experience-receipt.json.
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
typedef unsigned char mask8_t;

static inline mask8_t make_mask(int rem) {
  return rem >= 8 ? (mask8_t)0xFFu : (rem <= 0 ? (mask8_t)0x00u : (mask8_t)((1u << rem) - 1u));
}

static inline v8d v8_zero(void) { const v8d z = {0,0,0,0,0,0,0,0}; return z; }
static inline v8d v8_bcast(double x) { const v8d v = {x,x,x,x,x,x,x,x}; return v; }
static inline v8d v8_loadu(const double *p) { return *(const v8du *)p; }
static inline void v8_storeu(double *p, v8d x) { *(v8du *)p = x; }
static inline v8d v8_maskz_loadu(mask8_t m, const double *p) { return __builtin_ia32_loadupd512_mask(p, v8_zero(), m); }
static inline void v8_mask_storeu(double *p, mask8_t m, v8d x) { __builtin_ia32_storeupd512_mask(p, x, m); }
static inline v8d v8_max(v8d a, v8d b) { return __builtin_ia32_maxpd512_mask(a, b, v8_zero(), (mask8_t)0xFFu, 4); }

#define SY_LD(v, NV, p, tm) ((v) < (NV) - 1 ? v8_loadu(p) : v8_maskz_loadu((tm), (p)))
#define SY_ST(v, NV, p, tm, x) do { if ((v) < (NV) - 1) v8_storeu((p), (x)); else v8_mask_storeu((p), (tm), (x)); } while (0)

#define SY_TILE_KU2(MR, NV) do { \
  v8d acc[MR][NV]; \
  for (int r = 0; r < (MR); r++) for (int v = 0; v < (NV); v++) acc[r][v] = zero; \
  int kk = 0; \
  for (; kk + 1 < k; kk += 2) { \
    const double *Bk0 = Bb + (size_t)kk * n; \
    const double *Bk1 = Bk0 + n; \
    v8d b0[NV], b1[NV]; \
    for (int v = 0; v < (NV); v++) { \
      b0[v] = SY_LD(v, NV, Bk0 + 8 * v, tmask); \
      b1[v] = SY_LD(v, NV, Bk1 + 8 * v, tmask); \
    } \
    for (int r = 0; r < (MR); r++) { \
      const double *Ar = Ab + (size_t)(i0 + r) * k + kk; \
      const v8d a0 = v8_bcast(Ar[0]); \
      const v8d a1 = v8_bcast(Ar[1]); \
      for (int v = 0; v < (NV); v++) { \
        acc[r][v] += a0 * b0[v]; \
        acc[r][v] += a1 * b1[v]; \
      } \
    } \
  } \
  if (kk < k) { \
    const double *Bk0 = Bb + (size_t)kk * n; \
    v8d b0[NV]; \
    for (int v = 0; v < (NV); v++) b0[v] = SY_LD(v, NV, Bk0 + 8 * v, tmask); \
    for (int r = 0; r < (MR); r++) { \
      const v8d a0 = v8_bcast(Ab[(size_t)(i0 + r) * k + kk]); \
      for (int v = 0; v < (NV); v++) acc[r][v] += a0 * b0[v]; \
    } \
  } \
  for (int r = 0; r < (MR); r++) { \
    double *Cr = Cb + (size_t)(i0 + r) * n; \
    for (int v = 0; v < (NV); v++) { \
      v8d x = fuse ? v8_max(acc[r][v] + bv[v], zero) : acc[r][v]; \
      SY_ST(v, NV, Cr + 8 * v, tmask, x); \
    } \
  } \
} while (0)

#define DEF_SY_TAIL(NV) \
static inline void sy_tail_nv##NV(const double * __restrict__ Ab, const double * __restrict__ Bb, \
    double * __restrict__ Cb, const v8d *bv, int i0, int m, int n, int k, int fuse, mask8_t tmask) { \
  const v8d zero = v8_zero(); \
  for (; i0 < m; i0++) { \
    v8d acc[NV]; \
    for (int v = 0; v < (NV); v++) acc[v] = zero; \
    for (int kk = 0; kk < k; kk++) { \
      const double *Bk = Bb + (size_t)kk * n; \
      const v8d a0 = v8_bcast(Ab[(size_t)i0 * k + kk]); \
      for (int v = 0; v < (NV); v++) acc[v] += a0 * SY_LD(v, NV, Bk + 8 * v, tmask); \
    } \
    double *Cr = Cb + (size_t)i0 * n; \
    for (int v = 0; v < (NV); v++) SY_ST(v, NV, Cr + 8 * v, tmask, fuse ? v8_max(acc[v] + bv[v], zero) : acc[v]); \
  } \
}

DEF_SY_TAIL(1)
DEF_SY_TAIL(2)
DEF_SY_TAIL(3)

#define DEF_SY_KERNEL(NV, MR) \
static void sy_k_nv##NV##_mr##MR(const double * __restrict__ A, const double * __restrict__ B, \
                                 double * __restrict__ C, const double * __restrict__ bias, \
                                 int batch, int m, int n, int k, int fuse, int pf) { \
  const mask8_t tmask = make_mask(n - 8 * ((NV) - 1)); \
  const v8d zero = v8_zero(); \
  v8d bv[NV]; \
  if (fuse) { for (int v = 0; v < (NV); v++) bv[v] = SY_LD(v, NV, bias + 8 * v, tmask); } \
  else { for (int v = 0; v < (NV); v++) bv[v] = zero; } \
  const size_t sA = (size_t)m * (size_t)k; \
  const size_t sB = (size_t)k * (size_t)n; \
  const size_t sC = (size_t)m * (size_t)n; \
  for (int b = 0; b < batch; b++) { \
    const double *Ab = A + (size_t)b * sA; \
    const double *Bb = B + (size_t)b * sB; \
    double *Cb = C + (size_t)b * sC; \
    if (pf && b + 1 < batch) { \
      __builtin_prefetch(Ab + sA, 0, 1); \
      __builtin_prefetch(Bb + sB, 0, 1); \
      __builtin_prefetch(Cb + sC, 1, 1); \
    } \
    int i0 = 0; \
    for (; i0 + (MR) <= m; i0 += (MR)) { SY_TILE_KU2(MR, NV); } \
    if (i0 < m) sy_tail_nv##NV(Ab, Bb, Cb, bv, i0, m, n, k, fuse, tmask); \
  } \
}

DEF_SY_KERNEL(1, 4)
DEF_SY_KERNEL(1, 6)
DEF_SY_KERNEL(2, 4)
DEF_SY_KERNEL(2, 6)
DEF_SY_KERNEL(3, 4)
DEF_SY_KERNEL(3, 6)

typedef void (*sy_k_fn)(const double *, const double *, double *, const double *, int, int, int, int, int, int);
static const sy_k_fn SY_TBL[3][2] = {
  {sy_k_nv1_mr4, sy_k_nv1_mr6},
  {sy_k_nv2_mr4, sy_k_nv2_mr6},
  {sy_k_nv3_mr4, sy_k_nv3_mr6},
};
#endif

static int parse_variant(const char *id, int *mi_out, int *pf_out, int *fuse_out) {
  char tile[16], pf[8], fz[8];
  if (sscanf(id, "sy_m700_%15[^_]_%7[^_]_%7s", tile, pf, fz) != 3) return 0;
  if (strcmp(tile, "mr4") == 0) *mi_out = 0;
  else if (strcmp(tile, "mr6") == 0) *mi_out = 1;
  else return 0;
  if (strcmp(pf, "pf1") == 0) *pf_out = 1;
  else if (strcmp(pf, "pf0") == 0) *pf_out = 0;
  else return 0;
  if (strcmp(fz, "f") == 0) *fuse_out = 1;
  else if (strcmp(fz, "n") == 0) *fuse_out = 0;
  else return 0;
  return 1;
}

int shiyan_struct_gemm(const char *variant_id, const double *A, const double *B, double *C, const double *bias,
                       int batch, int m, int n, int k, int fused_family) {
#if !defined(__AVX512F__)
  (void)variant_id; (void)A; (void)B; (void)C; (void)bias;
  (void)batch; (void)m; (void)n; (void)k; (void)fused_family;
  return 0;
#else
  int mi = 0, pf = 0, fuse = 0;
  if (!parse_variant(variant_id, &mi, &pf, &fuse)) return 0;
  if (fused_family != fuse) return 0;
  int nv = (n + 7) / 8;
  if (nv < 1 || nv > 3) return 0;
  SY_TBL[nv - 1][mi](A, B, C, bias, batch, m, n, k, fuse, pf);
  return 1;
#endif
}

int shiyan_struct_probe(const char *csv_variants, const double *A, const double *B, double *C, const double *bias,
                        int batch, int m, int n, int k, int fused_family, int slice) {
  int sub = slice > 0 && slice < batch ? slice : batch;
  char buf[1024];
  strncpy(buf, csv_variants, sizeof(buf) - 1);
  buf[sizeof(buf) - 1] = '\0';
  for (char *tok = strtok(buf, ","); tok; tok = strtok(NULL, ",")) {
    double t0 = now_ns_d();
    int ok = shiyan_struct_gemm(tok, A, B, C, bias, sub, m, n, k, fused_family);
    printf("PROBE %s %.0f %s\n", tok, now_ns_d() - t0, ok ? "OK" : "FAIL");
  }
  return 1;
}

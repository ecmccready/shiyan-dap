/* M697 Shiyan AVX-512 small-GEMM structural microkernels (CPU_LIVE).
 * Structural levers:
 *   - Register blocking MR in {4, 6} (exact compile-time __m512d acc[MR][NV], zero stack spills)
 *   - K-loop unrolling by 2 with unmasked full-vector loads/stores for v < NV-1
 *   - Hoisted bias+ReLU in-register fusion (f vs n)
 *   - Batch-ahead L1 software prefetching (pf0 vs pf1)
 * Compiled once per host into standalone matrix_trial_shiyan (-lm only); compile cost is billed honestly.
 */
#define _POSIX_C_SOURCE 200809L
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#if defined(__AVX512F__)
#include <immintrin.h>
#endif

static inline double now_ns_d(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return (double)t.tv_sec * 1e9 + (double)t.tv_nsec;
}

#if defined(__AVX512F__)
static inline __mmask8 make_mask(int rem) {
  return rem >= 8 ? (__mmask8)0xFFu : (rem <= 0 ? (__mmask8)0x00u : (__mmask8)((1u << rem) - 1u));
}

#define SY_LD(v, NV, p, tm) ((v) < (NV) - 1 ? _mm512_loadu_pd(p) : _mm512_maskz_loadu_pd((tm), (p)))
#define SY_ST(v, NV, p, tm, x) do {   if ((v) < (NV) - 1) _mm512_storeu_pd((p), (x));   else _mm512_mask_storeu_pd((p), (tm), (x)); } while (0)

#define SY_TILE_KU2(MR, NV)                                                                         do {                                                                                                __m512d acc[MR][NV];                                                                              for (int r = 0; r < (MR); r++)                                                                      for (int v = 0; v < (NV); v++) acc[r][v] = zero;                                                int kk = 0;                                                                                       for (; kk + 1 < k; kk += 2) {                                                                       const double *Bk0 = Bb + (size_t)kk * n;                                                          const double *Bk1 = Bk0 + n;                                                                      __m512d b0[NV], b1[NV];                                                                           for (int v = 0; v < (NV); v++) {                                                                    b0[v] = SY_LD(v, NV, Bk0 + 8 * v, tmask);                                                         b1[v] = SY_LD(v, NV, Bk1 + 8 * v, tmask);                                                       }                                                                                                 for (int r = 0; r < (MR); r++) {                                                                    const double *Ar = Ab + (size_t)(i0 + r) * k + kk;                                                const __m512d a0 = _mm512_set1_pd(Ar[0]);                                                         const __m512d a1 = _mm512_set1_pd(Ar[1]);                                                         for (int v = 0; v < (NV); v++) {                                                                    acc[r][v] = _mm512_fmadd_pd(a0, b0[v], acc[r][v]);                                                acc[r][v] = _mm512_fmadd_pd(a1, b1[v], acc[r][v]);                                              }                                                                                               }                                                                                               }                                                                                                 if (kk < k) {                                                                                       const double *Bk0 = Bb + (size_t)kk * n;                                                          __m512d b0[NV];                                                                                   for (int v = 0; v < (NV); v++) b0[v] = SY_LD(v, NV, Bk0 + 8 * v, tmask);                          for (int r = 0; r < (MR); r++) {                                                                    const __m512d a0 = _mm512_set1_pd(Ab[(size_t)(i0 + r) * k + kk]);                                 for (int v = 0; v < (NV); v++) acc[r][v] = _mm512_fmadd_pd(a0, b0[v], acc[r][v]);               }                                                                                               }                                                                                                 for (int r = 0; r < (MR); r++) {                                                                    double *Cr = Cb + (size_t)(i0 + r) * n;                                                           for (int v = 0; v < (NV); v++) {                                                                    __m512d x = fused ? _mm512_max_pd(_mm512_add_pd(acc[r][v], bv[v]), zero) : acc[r][v];             SY_ST(v, NV, Cr + 8 * v, tmask, x);                                                             }                                                                                               }                                                                                               } while (0)

#define SY_TAIL1(NV)                                                                                do {                                                                                                __m512d acc[NV];                                                                                  for (int v = 0; v < (NV); v++) acc[v] = zero;                                                     const double *Ar = Ab + (size_t)i0 * k;                                                           for (int kk = 0; kk < k; kk++) {                                                                    const double *Bk0 = Bb + (size_t)kk * n;                                                          const __m512d a0 = _mm512_set1_pd(Ar[kk]);                                                        for (int v = 0; v < (NV); v++)                                                                      acc[v] = _mm512_fmadd_pd(a0, SY_LD(v, NV, Bk0 + 8 * v, tmask), acc[v]);                       }                                                                                                 double *Cr = Cb + (size_t)i0 * n;                                                                 for (int v = 0; v < (NV); v++) {                                                                    __m512d x = fused ? _mm512_max_pd(_mm512_add_pd(acc[v], bv[v]), zero) : acc[v];                   SY_ST(v, NV, Cr + 8 * v, tmask, x);                                                             }                                                                                               } while (0)

#define DEF_KERNEL(NV, MR)                                                                          static void sy_k_nv##NV##_mr##MR(const double *restrict A, const double *restrict B,                                               double *restrict C, const double *restrict bias,                                                  int batch, int m, int n, int k, int fused, int pf) {               const __mmask8 tmask = make_mask(n - 8 * ((NV) - 1));                                             const __m512d zero = _mm512_setzero_pd();                                                         __m512d bv[NV];                                                                                   for (int v = 0; v < (NV); v++)                                                                      bv[v] = fused ? SY_LD(v, NV, bias + 8 * v, tmask) : zero;                                       const size_t sA = (size_t)m * k, sB = (size_t)k * n, sC = (size_t)m * n;                          for (int b = 0; b < batch; b++) {                                                                   if (pf && b + 2 < batch) {                                                                          _mm_prefetch((const char *)(A + (size_t)(b + 2) * sA), _MM_HINT_T0);                              _mm_prefetch((const char *)(B + (size_t)(b + 2) * sB), _MM_HINT_T0);                            }                                                                                                 const double *Ab = A + (size_t)b * sA;                                                            const double *Bb = B + (size_t)b * sB;                                                            double *Cb = C + (size_t)b * sC;                                                                  int i0 = 0;                                                                                       for (; i0 + (MR) <= m; i0 += (MR)) { SY_TILE_KU2(MR, NV); }                                       for (; i0 < m; i0++) { SY_TAIL1(NV); }                                                          }                                                                                               }

DEF_KERNEL(1, 4) DEF_KERNEL(1, 6)
DEF_KERNEL(2, 4) DEF_KERNEL(2, 6)
DEF_KERNEL(3, 4) DEF_KERNEL(3, 6)

typedef void (*sy_k_fn)(const double *, const double *, double *, const double *, int, int, int, int, int, int);
static const sy_k_fn SY_TBL[3][2] = {
  {sy_k_nv1_mr4, sy_k_nv1_mr6},
  {sy_k_nv2_mr4, sy_k_nv2_mr6},
  {sy_k_nv3_mr4, sy_k_nv3_mr6},
};
#endif

static int parse_variant(const char *id, int *mi_out, int *pf_out, int *fuse_out) {
  /* Format: sy_m697_<mr4|mr6>_<pf0|pf1>_<f|n> */
  char tile[16], pf[8], fz[8];
  if (sscanf(id, "sy_m697_%15[^_]_%7[^_]_%7s", tile, pf, fz) != 3) return 0;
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

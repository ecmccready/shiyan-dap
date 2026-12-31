/* M695 Shiyan structural small-GEMM kernels (CPU_LIVE).
 * Structural levers (not compiler flags): loop order, memory layout (row-major vs packed B panel),
 * register blocking (MR rows x NV vectors), and operator fusion (bias+ReLU epilogue fused into the store).
 * Compiled ONCE per host into the shared matrix_trial binary (-DHAVE_SHIYAN_STRUCT); the compile cost is
 * measured by the M695 runner and billed as experience/setup cost. No per-candidate compilation.
 * Variant ids: sy_<order>_<layout>_mr<MR>_<fuse>
 *   order  : reg (512-bit register-blocked micro-kernel) | vec (packed register tile, compiler-chosen vector width)
 *            | ikj (C-row streaming, auto-vectorized)
 *   layout : rm (row-major B, masked loads) | pk (B packed into a zero-padded 8-aligned panel)
 *   MR     : 1 | 2 | 4 rows of C per micro-tile (reg only)
 *   fuse   : f (bias+ReLU fused in registers) | s (separate epilogue pass) | n (no epilogue family)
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

static void sy_sep_epilogue(double *C, const double *bias, int m, int n) {
  for (int i = 0; i < m; i++) {
    for (int j = 0; j < n; j++) {
      double v = C[i * n + j] + bias[j];
      C[i * n + j] = v > 0.0 ? v : 0.0;
    }
  }
}

static void sy_ikj(const double *A, const double *B, double *C, const double *bias,
                   int m, int n, int k, int fuse) {
  for (int i = 0; i < m; i++) {
    double *Ci = C + (size_t)i * n;
    for (int j = 0; j < n; j++) Ci[j] = 0.0;
    for (int kk = 0; kk < k; kk++) {
      const double a = A[(size_t)i * k + kk];
      const double *Bk = B + (size_t)kk * n;
      for (int j = 0; j < n; j++) Ci[j] += a * Bk[j];
    }
    if (fuse == 1) {
      for (int j = 0; j < n; j++) {
        double v = Ci[j] + bias[j];
        Ci[j] = v > 0.0 ? v : 0.0;
      }
    }
  }
  if (fuse == 2) sy_sep_epilogue(C, bias, m, n);
}

#if defined(__AVX512F__)
static inline __attribute__((always_inline)) void sy_reg_tile(
    const double *A, const double *Bsrc, int ldb, int packed, double *C, const double *bias,
    int i0, int rows, int n, int k, int fuse, const int NV, const int MR, const __mmask8 *mask) {
  __m512d acc[4][3];
  for (int r = 0; r < MR; r++)
    for (int v = 0; v < NV; v++) acc[r][v] = _mm512_setzero_pd();
  for (int kk = 0; kk < k; kk++) {
    __m512d b[3];
    for (int v = 0; v < NV; v++) {
      b[v] = packed ? _mm512_load_pd(Bsrc + (size_t)kk * ldb + 8 * v)
                    : _mm512_maskz_loadu_pd(mask[v], Bsrc + (size_t)kk * ldb + 8 * v);
    }
    for (int r = 0; r < MR; r++) {
      if (r < rows) {
        const __m512d a = _mm512_set1_pd(A[(size_t)(i0 + r) * k + kk]);
        for (int v = 0; v < NV; v++) acc[r][v] = _mm512_fmadd_pd(a, b[v], acc[r][v]);
      }
    }
  }
  const __m512d zero = _mm512_setzero_pd();
  for (int r = 0; r < MR; r++) {
    if (r < rows) {
      for (int v = 0; v < NV; v++) {
        __m512d x = acc[r][v];
        if (fuse == 1) {
          const __m512d bv = _mm512_maskz_loadu_pd(mask[v], bias + 8 * v);
          x = _mm512_max_pd(_mm512_add_pd(x, bv), zero);
        }
        _mm512_mask_storeu_pd(C + (size_t)(i0 + r) * n + 8 * v, mask[v], x);
      }
    }
  }
}

#define SY_DEF_REG(NVV, MRR)                                                                       \
  static void sy_reg_nv##NVV##_mr##MRR(const double *A, const double *Bsrc, int ldb, int packed,      \
                                       double *C, const double *bias, int m, int n, int k, int fuse,  \
                                       const __mmask8 *mask) {                                         \
    int i0 = 0;                                                                                        \
    for (; i0 + MRR <= m; i0 += MRR)                                                                   \
      sy_reg_tile(A, Bsrc, ldb, packed, C, bias, i0, MRR, n, k, fuse, NVV, MRR, mask);                \
    for (; i0 < m; i0++) sy_reg_tile(A, Bsrc, ldb, packed, C, bias, i0, 1, n, k, fuse, NVV, 1, mask); \
  }
SY_DEF_REG(1, 1) SY_DEF_REG(1, 2) SY_DEF_REG(1, 4)
SY_DEF_REG(2, 1) SY_DEF_REG(2, 2) SY_DEF_REG(2, 4)
SY_DEF_REG(3, 1) SY_DEF_REG(3, 2) SY_DEF_REG(3, 4)

typedef void (*sy_reg_fn)(const double *, const double *, int, int, double *, const double *, int, int, int, int,
                          const __mmask8 *);
static sy_reg_fn sy_pick_reg(int nv, int mr) {
  static const sy_reg_fn table[3][3] = {
      {sy_reg_nv1_mr1, sy_reg_nv1_mr2, sy_reg_nv1_mr4},
      {sy_reg_nv2_mr1, sy_reg_nv2_mr2, sy_reg_nv2_mr4},
      {sy_reg_nv3_mr1, sy_reg_nv3_mr2, sy_reg_nv3_mr4},
  };
  int mi = mr == 1 ? 0 : mr == 2 ? 1 : mr == 4 ? 2 : -1;
  if (nv < 1 || nv > 3 || mi < 0) return NULL;
  return table[nv - 1][mi];
}
#endif


/* Auto-vectorized (compiler-chosen width, GCC prefers 256-bit on this ISA) packed register-tile kernel.
 * Layout lever: always packs B into an NP-wide zero-padded panel; NP in {8,16,24}. */
#define SY_DEF_VEC(NP, MRR)                                                                           \
  static void sy_vec_np##NP##_mr##MRR(const double *A, const double *Bp, double *C, const double *bias,  \
                                       int m, int n, int k, int inreg) {                                \
    int i0 = 0;                                                                                         \
    for (; i0 < m; i0 += MRR) {                                                                         \
      const int rows = (m - i0) < MRR ? (m - i0) : MRR;                                                 \
      double acc[MRR][NP];                                                                              \
      for (int r = 0; r < MRR; r++)                                                                     \
        for (int j = 0; j < NP; j++) acc[r][j] = 0.0;                                                   \
      for (int kk = 0; kk < k; kk++) {                                                                  \
        const double *bk = Bp + (size_t)kk * NP;                                                        \
        for (int r = 0; r < MRR; r++) {                                                                 \
          const double a = r < rows ? A[(size_t)(i0 + r) * k + kk] : 0.0;                               \
          for (int j = 0; j < NP; j++) acc[r][j] += a * bk[j];                                          \
        }                                                                                               \
      }                                                                                                 \
      for (int r = 0; r < rows; r++) {                                                                  \
        double *Ci = C + (size_t)(i0 + r) * n;                                                          \
        if (inreg) {                                                                                    \
          for (int j = 0; j < n; j++) {                                                                 \
            double v = acc[r][j] + bias[j];                                                             \
            Ci[j] = v > 0.0 ? v : 0.0;                                                                  \
          }                                                                                             \
        } else {                                                                                        \
          for (int j = 0; j < n; j++) Ci[j] = acc[r][j];                                                \
        }                                                                                               \
      }                                                                                                 \
    }                                                                                                   \
  }
SY_DEF_VEC(8, 1) SY_DEF_VEC(8, 2) SY_DEF_VEC(8, 4)
SY_DEF_VEC(16, 1) SY_DEF_VEC(16, 2) SY_DEF_VEC(16, 4)
SY_DEF_VEC(24, 1) SY_DEF_VEC(24, 2) SY_DEF_VEC(24, 4)
typedef void (*sy_vec_fn)(const double *, const double *, double *, const double *, int, int, int, int);
static sy_vec_fn sy_pick_vec(int np, int mr) {
  static const sy_vec_fn table[3][3] = {
      {sy_vec_np8_mr1, sy_vec_np8_mr2, sy_vec_np8_mr4},
      {sy_vec_np16_mr1, sy_vec_np16_mr2, sy_vec_np16_mr4},
      {sy_vec_np24_mr1, sy_vec_np24_mr2, sy_vec_np24_mr4},
  };
  int mi = mr == 1 ? 0 : mr == 2 ? 1 : mr == 4 ? 2 : -1;
  int ni = np == 8 ? 0 : np == 16 ? 1 : np == 24 ? 2 : -1;
  if (mi < 0 || ni < 0) return NULL;
  return table[ni][mi];
}

static int sy_run_vec(int mr, const double *A, const double *B, double *C, const double *bias,
                      int batch, int m, int n, int k, int fuse) {
  const int np = ((n + 7) / 8) * 8;
  sy_vec_fn fn = sy_pick_vec(np, mr);
  if (!fn) return 0;
  double *panel = (double *)aligned_alloc(64, ((size_t)k * np * sizeof(double) + 63) / 64 * 64);
  if (!panel) return 0;
  for (int b = 0; b < batch; b++) {
    const double *Bb = B + (size_t)b * k * n;
    for (int kk = 0; kk < k; kk++) {
      double *dst = panel + (size_t)kk * np;
      memcpy(dst, Bb + (size_t)kk * n, (size_t)n * sizeof(double));
      for (int j = n; j < np; j++) dst[j] = 0.0;
    }
    double *Cb = C + (size_t)b * m * n;
    fn(A + (size_t)b * m * k, panel, Cb, bias, m, n, k, fuse == 1);
    if (fuse == 2) sy_sep_epilogue(Cb, bias, m, n);
  }
  free(panel);
  return 1;
}

typedef struct {
  int order; /* 0 = reg (512-bit intrinsics), 1 = ikj, 2 = vec (compiler-width packed tile) */
  int packed;
  int mr;
  int fuse; /* 0 none, 1 fused, 2 separate */
} sy_variant;

static int sy_parse(const char *id, sy_variant *out) {
  char order[8] = {0}, layout[8] = {0}, fuse = 0;
  int mr = 0;
  if (sscanf(id, "sy_%3[a-z]_%2[a-z]_mr%d_%c", order, layout, &mr, &fuse) != 4) return 0;
  if (strcmp(order, "reg") == 0) out->order = 0;
  else if (strcmp(order, "ikj") == 0) out->order = 1;
  else if (strcmp(order, "vec") == 0) out->order = 2;
  else return 0;
  if (strcmp(layout, "rm") == 0) out->packed = 0;
  else if (strcmp(layout, "pk") == 0) out->packed = 1;
  else return 0;
  out->mr = mr;
  out->fuse = fuse == 'f' ? 1 : fuse == 's' ? 2 : fuse == 'n' ? 0 : -1;
  return out->fuse >= 0;
}

/* Returns 1 on success, 0 when the variant is unsupported on this host/shape (caller must reject). */
int shiyan_struct_gemm(const char *variant_id, const double *A, const double *B, double *C, const double *bias,
                       int batch, int m, int n, int k, int fused_family) {
  sy_variant v;
  if (!sy_parse(variant_id, &v)) return 0;
  const int fuse = fused_family ? (v.fuse == 0 ? 2 : v.fuse) : 0;
  if (v.order == 2) return sy_run_vec(v.mr, A, B, C, bias, batch, m, n, k, fuse);
  if (v.order == 1) {
    for (int b = 0; b < batch; b++) {
      sy_ikj(A + (size_t)b * m * k, B + (size_t)b * k * n, C + (size_t)b * m * n, bias, m, n, k, fuse);
    }
    return 1;
  }
#if defined(__AVX512F__)
  const int nv = (n + 7) / 8;
  sy_reg_fn fn = sy_pick_reg(nv, v.mr);
  if (!fn) return 0;
  __mmask8 mask[3];
  for (int i = 0; i < 3; i++) {
    int rem = n - 8 * i;
    mask[i] = rem >= 8 ? (__mmask8)0xFF : rem <= 0 ? (__mmask8)0 : (__mmask8)((1u << rem) - 1u);
  }
  const int inreg = fuse == 1 ? 1 : 0;
  double *panel = NULL;
  const int ldp = nv * 8;
  if (v.packed) {
    panel = (double *)aligned_alloc(64, ((size_t)k * ldp * sizeof(double) + 63) / 64 * 64);
    if (!panel) return 0;
  }
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * m * k;
    const double *Bb = B + (size_t)b * k * n;
    double *Cb = C + (size_t)b * m * n;
    if (v.packed) {
      for (int kk = 0; kk < k; kk++) {
        double *dst = panel + (size_t)kk * ldp;
        memcpy(dst, Bb + (size_t)kk * n, (size_t)n * sizeof(double));
        for (int j = n; j < ldp; j++) dst[j] = 0.0;
      }
      fn(Ab, panel, ldp, 1, Cb, bias, m, n, k, inreg, mask);
    } else {
      fn(Ab, Bb, n, 0, Cb, bias, m, n, k, inreg, mask);
    }
    if (fuse == 2) sy_sep_epilogue(Cb, bias, m, n);
  }
  free(panel);
  return 1;
#else
  return 0;
#endif
}

static double sy_now_ns(void) {
  struct timespec ts;
  clock_gettime(CLOCK_MONOTONIC, &ts);
  return (double)ts.tv_sec * 1e9 + (double)ts.tv_nsec;
}

/* Multi-fidelity proxy: one process, one pass per variant over a slice of the batch, with a
 * correctness-drift early kill against a scalar reference. Prints one PROBE line per variant. */
int shiyan_struct_probe(const char *csv_variants, const double *A, const double *B, double *C, const double *bias,
                        int batch, int m, int n, int k, int fused_family, int slice) {
  if (slice <= 0 || slice > batch) slice = batch;
  size_t nC = (size_t)slice * m * n;
  double *ref = (double *)malloc(nC * sizeof(double));
  if (!ref) return 0;
  for (int b = 0; b < slice; b++) {
    sy_ikj(A + (size_t)b * m * k, B + (size_t)b * k * n, ref + (size_t)b * m * n, bias, m, n, k, fused_family ? 1 : 0);
  }
  char buf[4096];
  strncpy(buf, csv_variants, sizeof(buf) - 1);
  buf[sizeof(buf) - 1] = 0;
  for (char *tok = strtok(buf, ","); tok; tok = strtok(NULL, ",")) {
    memset(C, 0, nC * sizeof(double));
    double t0 = sy_now_ns();
    int ok = shiyan_struct_gemm(tok, A, B, C, bias, slice, m, n, k, fused_family);
    double t1 = sy_now_ns();
    double maxdiff = 0.0;
    if (ok) {
      for (size_t i = 0; i < nC; i++) {
        double d = C[i] - ref[i];
        if (d < 0) d = -d;
        double s = ref[i] < 0 ? -ref[i] : ref[i];
        double rel = d / (s > 1.0 ? s : 1.0);
        if (rel > maxdiff) maxdiff = rel;
      }
    }
    const char *status = !ok ? "UNSUPPORTED" : maxdiff > 1e-9 ? "DRIFT_KILLED" : "OK";
    printf("PROBE %s %.1f %.3e %s\n", tok, t1 - t0, maxdiff, status);
  }
  free(ref);
  return 1;
}

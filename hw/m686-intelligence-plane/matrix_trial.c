/* M686 matrix trial runner. Executes one backend on a seeded small-matrix workload
 * and writes the output tensor. Timing is done by the M675 measurement core, not here.
 */
#define _POSIX_C_SOURCE 200809L
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef HAVE_OPENBLAS
#include <cblas.h>
#endif
#ifdef HAVE_LIBXSMM
#include <libxsmm.h>
#endif

static uint64_t splitmix64(uint64_t *state) {
  uint64_t z = (*state += 0x9e3779b97f4a7c15ULL);
  z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9ULL;
  z = (z ^ (z >> 27)) * 0x94d049bb133111ebULL;
  return z ^ (z >> 31);
}

static double next_unit(uint64_t *state) {
  return ((splitmix64(state) >> 11) * (1.0 / 9007199254740992.0)) * 2.0 - 1.0;
}

static void fill_inputs(double *A, double *B, double *bias, int batch, int m, int n, int k, uint64_t seed) {
  uint64_t state = seed ? seed : 1;
  size_t nA = (size_t)batch * (size_t)m * (size_t)k;
  size_t nB = (size_t)batch * (size_t)k * (size_t)n;
  for (size_t i = 0; i < nA; i++) A[i] = next_unit(&state);
  for (size_t i = 0; i < nB; i++) B[i] = next_unit(&state);
  for (int j = 0; j < n; j++) bias[j] = next_unit(&state);
}

static void apply_epilogue(double *C, const double *bias, int batch, int m, int n, int fused) {
  if (!fused) return;
  for (int b = 0; b < batch; b++) {
    double *Cb = C + (size_t)b * (size_t)m * (size_t)n;
    for (int i = 0; i < m; i++) {
      for (int j = 0; j < n; j++) {
        double v = Cb[i * n + j] + bias[j];
        Cb[i * n + j] = v > 0.0 ? v : 0.0;
      }
    }
  }
}

static void naive_gemm(const double *A, const double *B, double *C, const double *bias,
                       int batch, int m, int n, int k, int fused) {
  for (int b = 0; b < batch; b++) {
    const double *Ab = A + (size_t)b * (size_t)m * (size_t)k;
    const double *Bb = B + (size_t)b * (size_t)k * (size_t)n;
    double *Cb = C + (size_t)b * (size_t)m * (size_t)n;
    for (int i = 0; i < m; i++) {
      for (int j = 0; j < n; j++) Cb[i * n + j] = 0.0;
      for (int kk = 0; kk < k; kk++) {
        double aik = Ab[i * k + kk];
        for (int j = 0; j < n; j++) Cb[i * n + j] += aik * Bb[kk * n + j];
      }
    }
  }
  apply_epilogue(C, bias, batch, m, n, fused);
}

#ifdef HAVE_OPENBLAS
static void openblas_gemm(const double *A, const double *B, double *C, const double *bias,
                          int batch, int m, int n, int k, int fused) {
  openblas_set_num_threads(1);
  for (int b = 0; b < batch; b++) {
    cblas_dgemm(CblasRowMajor, CblasNoTrans, CblasNoTrans, m, n, k, 1.0,
                A + (size_t)b * (size_t)m * (size_t)k, k,
                B + (size_t)b * (size_t)k * (size_t)n, n, 0.0,
                C + (size_t)b * (size_t)m * (size_t)n, n);
  }
  apply_epilogue(C, bias, batch, m, n, fused);
}
#endif

#ifdef HAVE_LIBXSMM
static int libxsmm_gemm(const double *A, const double *B, double *C, const double *bias,
                        int batch, int m, int n, int k, int fused) {
  libxsmm_init();
  double alpha = 1.0, beta = 0.0;
  int flags = LIBXSMM_GEMM_FLAG_NONE;
  int prefetch = 0;
  /* LIBXSMM is column-major: C(n x m) = B(n x k) * A(k x m) matches row-major C = A * B. */
  libxsmm_dmmfunction fn = libxsmm_dmmdispatch(n, m, k, NULL, NULL, NULL, &alpha, &beta, &flags, &prefetch);
  if (!fn) {
    libxsmm_finalize();
    return 0;
  }
  for (int b = 0; b < batch; b++) {
    fn(B + (size_t)b * (size_t)k * (size_t)n,
       A + (size_t)b * (size_t)m * (size_t)k,
       C + (size_t)b * (size_t)m * (size_t)n);
  }
  apply_epilogue(C, bias, batch, m, n, fused);
  libxsmm_finalize();
  return 1;
}
#endif

extern void shiyan_generated_kernel(const double *A, const double *B, double *C, const double *bias, int batch);
#ifdef HAVE_SHIYAN_STRUCT
extern int shiyan_struct_gemm(const char *variant_id, const double *A, const double *B, double *C, const double *bias,
                              int batch, int m, int n, int k, int fused_family);
extern int shiyan_struct_probe(const char *csv_variants, const double *A, const double *B, double *C, const double *bias,
                               int batch, int m, int n, int k, int fused_family, int slice);
#endif

int main(int argc, char **argv) {
  if (argc < 10) {
    fprintf(stderr, "usage: %s backend family m n k batch seed repeats out.bin\n", argv[0]);
    return 2;
  }
  const char *backend = argv[1];
  const char *family = argv[2];
  int m = atoi(argv[3]);
  int n = atoi(argv[4]);
  int k = atoi(argv[5]);
  int batch = atoi(argv[6]);
  uint64_t seed = (uint64_t)strtoull(argv[7], NULL, 10);
  int repeats = atoi(argv[8]);
  const char *out_path = argv[9];
  int fused = strcmp(family, "fused_gemm_bias_relu") == 0;
  if (m <= 0 || n <= 0 || k <= 0 || batch <= 0 || repeats <= 0) return 2;

  size_t nA = (size_t)batch * (size_t)m * (size_t)k;
  size_t nB = (size_t)batch * (size_t)k * (size_t)n;
  size_t nC = (size_t)batch * (size_t)m * (size_t)n;
  double *A = (double *)aligned_alloc(64, ((nA * sizeof(double) + 63) / 64) * 64);
  double *B = (double *)aligned_alloc(64, ((nB * sizeof(double) + 63) / 64) * 64);
  double *bias = (double *)aligned_alloc(64, (((size_t)n * sizeof(double) + 63) / 64) * 64);
  double *C = (double *)aligned_alloc(64, ((nC * sizeof(double) + 63) / 64) * 64);
  if (!A || !B || !bias || !C) return 3;
  fill_inputs(A, B, bias, batch, m, n, k, seed);

#ifdef HAVE_SHIYAN_STRUCT
  /* M695 multi-fidelity proxy: backend "probe:<v1,v2,...>"; repeats is the batch slice size. */
  if (strncmp(backend, "probe:", 6) == 0) {
    if (!freopen(out_path, "w", stdout)) return 6;
    int ok = shiyan_struct_probe(backend + 6, A, B, C, bias, batch, m, n, k, fused, repeats);
    free(A); free(B); free(bias); free(C);
    return ok ? 0 : 9;
  }
#endif
  for (int r = 0; r < repeats; r++) {
#ifdef HAVE_SHIYAN_STRUCT
    if (strncmp(backend, "sy_", 3) == 0) {
      if (!shiyan_struct_gemm(backend, A, B, C, bias, batch, m, n, k, fused)) {
        fprintf(stderr, "shiyan struct variant unsupported\n");
        return 8;
      }
      continue;
    }
#endif
    if (strcmp(backend, "naive") == 0 || strcmp(backend, "expert") == 0) {
      naive_gemm(A, B, C, bias, batch, m, n, k, fused);
    } else if (strcmp(backend, "openblas") == 0) {
#ifdef HAVE_OPENBLAS
      openblas_gemm(A, B, C, bias, batch, m, n, k, fused);
#else
      fprintf(stderr, "openblas unavailable\n");
      return 4;
#endif
    } else if (strcmp(backend, "libxsmm") == 0) {
#ifdef HAVE_LIBXSMM
      if (!libxsmm_gemm(A, B, C, bias, batch, m, n, k, fused)) {
        fprintf(stderr, "libxsmm dispatch failed\n");
        return 5;
      }
#else
      fprintf(stderr, "libxsmm unavailable\n");
      return 4;
#endif
    } else if (strcmp(backend, "kernel") == 0) {
      shiyan_generated_kernel(A, B, C, bias, batch);
    } else {
      fprintf(stderr, "unknown backend\n");
      return 2;
    }
  }

  FILE *fo = fopen(out_path, "wb");
  if (!fo) return 6;
  if (fwrite(C, sizeof(double), nC, fo) != nC) return 7;
  fclose(fo);

  double checksum = 0.0;
  for (size_t i = 0; i < nC; i++) checksum += C[i];
  printf("CHECKSUM %.12e N %zu\n", checksum, nC);
  free(A); free(B); free(bias); free(C);
  return 0;
}

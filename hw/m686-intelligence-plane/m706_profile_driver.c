/* M706 per-job stage profiler driver. Instrumented copy of the matrix_trial.c flow.
 * Prints STAGE lines with CLOCK_MONOTONIC timestamps. Startup is computed by the parent
 * from its pre-spawn timestamp to the MAIN_ENTER timestamp.
 * usage: prof_driver backend family m n k batch seed repeats out.bin
 */
#define _POSIX_C_SOURCE 200809L
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#ifdef HAVE_OPENBLAS
#include <cblas.h>
#endif
#ifdef HAVE_LIBXSMM
#include <libxsmm.h>
#endif
#ifdef HAVE_SHIYAN_STRUCT
extern int shiyan_struct_gemm(const char *variant_id, const double *A, const double *B, double *C, const double *bias,
                              int batch, int m, int n, int k, int fused_family);
#endif

static double now_ms(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return (double)t.tv_sec * 1e3 + (double)t.tv_nsec * 1e-6;
}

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
    for (int i = 0; i < m; i++)
      for (int j = 0; j < n; j++) {
        double v = Cb[i * n + j] + bias[j];
        Cb[i * n + j] = v > 0.0 ? v : 0.0;
      }
  }
}

int main(int argc, char **argv) {
  double t_main = now_ms();
  if (argc < 10) return 2;
  const char *backend = argv[1];
  const char *family = argv[2];
  int m = atoi(argv[3]), n = atoi(argv[4]), k = atoi(argv[5]), batch = atoi(argv[6]);
  uint64_t seed = (uint64_t)strtoull(argv[7], NULL, 10);
  int repeats = atoi(argv[8]);
  const char *out_path = argv[9];
  int fused = strcmp(family, "fused_gemm_bias_relu") == 0;

  double t_alloc0 = now_ms();
  size_t nA = (size_t)batch * (size_t)m * (size_t)k;
  size_t nB = (size_t)batch * (size_t)k * (size_t)n;
  size_t nC = (size_t)batch * (size_t)m * (size_t)n;
  double *A = (double *)aligned_alloc(64, ((nA * sizeof(double) + 63) / 64) * 64);
  double *B = (double *)aligned_alloc(64, ((nB * sizeof(double) + 63) / 64) * 64);
  double *bias = (double *)aligned_alloc(64, (((size_t)n * sizeof(double) + 63) / 64) * 64);
  double *C = (double *)aligned_alloc(64, ((nC * sizeof(double) + 63) / 64) * 64);
  if (!A || !B || !bias || !C) return 3;
  fill_inputs(A, B, bias, batch, m, n, k, seed);
  double t_fill1 = now_ms();

  double lib_init_ms = 0.0;
  double kernel_ms = 0.0;
  for (int r = 0; r < repeats; r++) {
    double t_lib0 = now_ms();
#ifdef HAVE_OPENBLAS
    if (strcmp(backend, "openblas") == 0) openblas_set_num_threads(1);
#endif
#ifdef HAVE_LIBXSMM
    libxsmm_dmmfunction fn = NULL;
    if (strcmp(backend, "libxsmm") == 0) {
      libxsmm_init();
      double alpha = 1.0, beta = 0.0;
      int flags = LIBXSMM_GEMM_FLAG_NONE, prefetch = 0;
      fn = libxsmm_dmmdispatch(n, m, k, NULL, NULL, NULL, &alpha, &beta, &flags, &prefetch);
      if (!fn) return 5;
    }
#endif
    double t_lib1 = now_ms();
    lib_init_ms += t_lib1 - t_lib0;

    if (strcmp(backend, "openblas") == 0) {
#ifdef HAVE_OPENBLAS
      for (int b = 0; b < batch; b++) {
        cblas_dgemm(CblasRowMajor, CblasNoTrans, CblasNoTrans, m, n, k, 1.0,
                    A + (size_t)b * (size_t)m * (size_t)k, k,
                    B + (size_t)b * (size_t)k * (size_t)n, n, 0.0,
                    C + (size_t)b * (size_t)m * (size_t)n, n);
      }
      apply_epilogue(C, bias, batch, m, n, fused);
#endif
    } else if (strcmp(backend, "libxsmm") == 0) {
#ifdef HAVE_LIBXSMM
      for (int b = 0; b < batch; b++) {
        fn(B + (size_t)b * (size_t)k * (size_t)n,
           A + (size_t)b * (size_t)m * (size_t)k,
           C + (size_t)b * (size_t)m * (size_t)n);
      }
      apply_epilogue(C, bias, batch, m, n, fused);
      libxsmm_finalize();
#endif
    } else {
#ifdef HAVE_SHIYAN_STRUCT
      if (!shiyan_struct_gemm(backend, A, B, C, bias, batch, m, n, k, fused)) return 8;
#endif
    }
    double t_k1 = now_ms();
    kernel_ms += t_k1 - t_lib1;
  }

  double t_w0 = now_ms();
  FILE *fo = fopen(out_path, "wb");
  if (!fo) return 6;
  if (fwrite(C, sizeof(double), nC, fo) != nC) return 7;
  fclose(fo);
  double checksum = 0.0;
  for (size_t i = 0; i < nC; i++) checksum += C[i];
  printf("CHECKSUM %.12e N %zu\n", checksum, nC);
  double t_w1 = now_ms();

  printf("STAGE main_enter_ms %.6f\n", t_main);
  printf("STAGE pre_main_ms %.6f\n", t_alloc0 - t_main);
  printf("STAGE fill_ms %.6f\n", t_fill1 - t_alloc0);
  printf("STAGE lib_init_ms %.6f\n", lib_init_ms);
  printf("STAGE kernel_ms %.6f\n", kernel_ms);
  printf("STAGE write_ms %.6f\n", t_w1 - t_w0);
  printf("STAGE exit_ms %.6f\n", t_w1);
  free(A); free(B); free(bias); free(C);
  return 0;
}

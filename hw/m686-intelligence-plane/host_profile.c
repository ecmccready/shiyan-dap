/* M695 host profile microbenchmark (CPU_LIVE). Measures single-core peak FP64 FMA throughput and
 * single-core streaming bandwidth once per host, for the Roofline-style pruning preferences.
 * Its compile + run cost is billed by the M695 runner as experience/setup cost. */
#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

typedef double v8d __attribute__((vector_size(64)));

static double now_s(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return (double)t.tv_sec + (double)t.tv_nsec * 1e-9;
}

int main(void) {
  v8d acc[12];
  for (int i = 0; i < 12; i++) acc[i] = (v8d){1e-9 * i, 1, 2, 3, 4, 5, 6, 7};
  const v8d mul = (v8d){0.999999, 0.999999, 0.999999, 0.999999, 0.999999, 0.999999, 0.999999, 0.999999};
  const v8d add = (v8d){1e-7, 1e-7, 1e-7, 1e-7, 1e-7, 1e-7, 1e-7, 1e-7};
  const long iters = 2000000;
  double t0 = now_s();
  for (long it = 0; it < iters; it++) {
    for (int i = 0; i < 12; i++) acc[i] = acc[i] * mul + add;
  }
  double t1 = now_s();
  double sink = 0;
  for (int i = 0; i < 12; i++) for (int j = 0; j < 8; j++) sink += acc[i][j];
  const double flops = (double)iters * 12.0 * 8.0 * 2.0;
  const double gflops = flops / (t1 - t0) / 1e9;

  const size_t n = (size_t)2 << 20; /* 2M doubles = 16 MiB per array */
  double *a = malloc(n * sizeof(double)), *b = malloc(n * sizeof(double)), *c = malloc(n * sizeof(double));
  if (!a || !b || !c) return 3;
  for (size_t i = 0; i < n; i++) { a[i] = 0; b[i] = (double)i; c[i] = 1.0; }
  double best = 1e9;
  for (int pass = 0; pass < 3; pass++) {
    double s0 = now_s();
    for (size_t i = 0; i < n; i++) a[i] = b[i] + 1.5 * c[i];
    double s1 = now_s();
    if (s1 - s0 < best) best = s1 - s0;
    sink += a[pass];
  }
  const double gbs = (3.0 * n * sizeof(double)) / best / 1e9;
  printf("{\"peakFp64GflopsSingleCore\":%.3f,\"streamTriadGBsSingleCore\":%.3f,\"sink\":%.3e}\n", gflops, gbs, sink);
  free(a); free(b); free(c);
  return 0;
}

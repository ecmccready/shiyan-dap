/* Measured CPU trial: one strategy, one process tree, JSON on stdout.
 * Network on this host is loopback TCP or AF_UNIX IPC, never cluster networking.
 */
#define _POSIX_C_SOURCE 200809L
#include <arpa/inet.h>
#include <errno.h>
#include <math.h>
#include <netinet/in.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/resource.h>
#include <sys/socket.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

#ifdef USE_OPENBLAS
extern void dgemm_(char *, char *, int *, int *, int *, double *, double *, int *,
                   double *, int *, double *, double *, int *);
extern void openblas_set_num_threads(int);
extern char *openblas_get_config(void);
#endif

static double now_ms(clockid_t clk) {
  struct timespec ts;
  clock_gettime(clk, &ts);
  return (double)ts.tv_sec * 1000.0 + (double)ts.tv_nsec / 1e6;
}

static double cpu_ms(void) { return now_ms(CLOCK_PROCESS_CPUTIME_ID); }
static double wall_ms(void) { return now_ms(CLOCK_MONOTONIC); }

static long peak_rss_kb(void) {
  struct rusage ru;
  getrusage(RUSAGE_SELF, &ru);
  return ru.ru_maxrss;
}

static void fill_matrix(double *m, int n, int seed, int salt) {
  int nn = n * n;
  for (int i = 0; i < nn; i++) {
    long long idx = (long long)i;
    long long num = idx * (17 + salt) + (3 + seed) + salt * 11;
    m[i] = (double)(num % (97 + salt)) / (double)(97 + salt);
  }
}

static void fill_vector(double *v, int n, int seed) {
  for (int i = 0; i < n; i++) {
    long long num = (long long)i * 13 + (long long)seed * 7 + 5;
    v[i] = (double)(num % 89) / 89.0;
  }
}

static void gemm_blocked(const double *a, const double *b, double *c, int n, int tile) {
  memset(c, 0, (size_t)n * (size_t)n * sizeof(double));
  for (int ii = 0; ii < n; ii += tile) {
    for (int kk = 0; kk < n; kk += tile) {
      for (int jj = 0; jj < n; jj += tile) {
        int i_max = ii + tile < n ? ii + tile : n;
        int k_max = kk + tile < n ? kk + tile : n;
        int j_max = jj + tile < n ? jj + tile : n;
        for (int i = ii; i < i_max; i++) {
          for (int k = kk; k < k_max; k++) {
            double aik = a[i * n + k];
            for (int j = jj; j < j_max; j++) {
              c[i * n + j] += aik * b[k * n + j];
            }
          }
        }
      }
    }
  }
}

static void gemm_packed(const double *a, const double *b, double *c, int n) {
  double *bt = (double *)malloc((size_t)n * (size_t)n * sizeof(double));
  if (!bt) {
    fprintf(stderr, "alloc failed\n");
    exit(2);
  }
  for (int i = 0; i < n; i++) {
    for (int j = 0; j < n; j++) {
      bt[j * n + i] = b[i * n + j];
    }
  }
  memset(c, 0, (size_t)n * (size_t)n * sizeof(double));
  for (int i = 0; i < n; i++) {
    for (int j = 0; j < n; j++) {
      double sum = 0.0;
      const double *ar = a + i * n;
      const double *br = bt + j * n;
      for (int k = 0; k < n; k++) sum += ar[k] * br[k];
      c[i * n + j] = sum;
    }
  }
  free(bt);
}

#ifdef USE_OPENBLAS
static void gemm_openblas(const double *a, const double *b, double *c, int n) {
  /* Row-major C = A B  <=>  column-major C^T = B^T A^T. Pass B, A swapped. */
  char trans = 'N';
  double alpha = 1.0, beta = 0.0;
  openblas_set_num_threads(1);
  dgemm_(&trans, &trans, &n, &n, &n, &alpha, (double *)b, &n, (double *)a, &n, &beta, c, &n);
}
#endif

static int write_f64(const char *path, const double *v, size_t count) {
  FILE *f = fopen(path, "wb");
  if (!f) return -1;
  size_t n = fwrite(v, sizeof(double), count, f);
  fclose(f);
  return n == count ? 0 : -1;
}

static int send_all(int fd, const void *buf, size_t len) {
  const char *p = (const char *)buf;
  size_t sent = 0;
  while (sent < len) {
    ssize_t n = send(fd, p + sent, len - sent, 0);
    if (n <= 0) return -1;
    sent += (size_t)n;
  }
  return 0;
}

static int recv_all(int fd, void *buf, size_t len) {
  char *p = (char *)buf;
  size_t got = 0;
  while (got < len) {
    ssize_t n = recv(fd, p + got, len - got, 0);
    if (n <= 0) return -1;
    got += (size_t)n;
  }
  return 0;
}

typedef struct {
  double compute_cpu_ms;
  double memory_peak_rss_kb;
  double network_bytes;
  double network_transfer_ms;
  double coordination_wait_ms;
  double overhead_ms;
  double wall_ms;
  int network_unavailable;
  int coordination_unavailable;
} Measure;

static void gemm_parallel_loopback(const double *a, const double *b, double *c, int n, int workers,
                                  Measure *m) {
  int listen_fd = socket(AF_INET, SOCK_STREAM, 0);
  int opt = 1;
  setsockopt(listen_fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));
  struct sockaddr_in addr;
  memset(&addr, 0, sizeof(addr));
  addr.sin_family = AF_INET;
  addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
  addr.sin_port = 0;
  if (bind(listen_fd, (struct sockaddr *)&addr, sizeof(addr)) != 0) {
    perror("bind");
    exit(2);
  }
  socklen_t alen = sizeof(addr);
  getsockname(listen_fd, (struct sockaddr *)&addr, &alen);
  listen(listen_fd, workers);

  pid_t *pids = (pid_t *)calloc((size_t)workers, sizeof(pid_t));
  for (int w = 0; w < workers; w++) {
    pid_t pid = fork();
    if (pid == 0) {
      close(listen_fd);
      int fd = socket(AF_INET, SOCK_STREAM, 0);
      if (connect(fd, (struct sockaddr *)&addr, sizeof(addr)) != 0) _exit(3);
      int meta[4];
      if (recv_all(fd, meta, sizeof(meta)) != 0) _exit(4);
      int rn = meta[0], row0 = meta[1], row1 = meta[2];
      int rows = row1 - row0;
      double *aa = (double *)malloc((size_t)rows * (size_t)rn * sizeof(double));
      double *bb = (double *)malloc((size_t)rn * (size_t)rn * sizeof(double));
      double *cc = (double *)malloc((size_t)rows * (size_t)rn * sizeof(double));
      if (recv_all(fd, aa, (size_t)rows * (size_t)rn * sizeof(double)) != 0) _exit(5);
      if (recv_all(fd, bb, (size_t)rn * (size_t)rn * sizeof(double)) != 0) _exit(6);
      memset(cc, 0, (size_t)rows * (size_t)rn * sizeof(double));
      for (int i = 0; i < rows; i++) {
        for (int k = 0; k < rn; k++) {
          double aik = aa[i * rn + k];
          for (int j = 0; j < rn; j++) {
            cc[i * rn + j] += aik * bb[k * rn + j];
          }
        }
      }
      if (send_all(fd, cc, (size_t)rows * (size_t)rn * sizeof(double)) != 0) _exit(7);
      close(fd);
      free(aa);
      free(bb);
      free(cc);
      _exit(0);
    }
    pids[w] = pid;
  }

  double net_ms = 0.0, wait_ms = 0.0, bytes = 0.0;
  int rows_per = (n + workers - 1) / workers;
  for (int w = 0; w < workers; w++) {
    int fd = accept(listen_fd, NULL, NULL);
    int row0 = w * rows_per;
    int row1 = row0 + rows_per;
    if (row1 > n) row1 = n;
    int rows = row1 - row0;
    int meta[4] = {n, row0, row1, 0};
    double t0 = wall_ms();
    send_all(fd, meta, sizeof(meta));
    send_all(fd, a + (size_t)row0 * (size_t)n, (size_t)rows * (size_t)n * sizeof(double));
    send_all(fd, b, (size_t)n * (size_t)n * sizeof(double));
    bytes += (double)(sizeof(meta) + (size_t)rows * (size_t)n * sizeof(double) +
                      (size_t)n * (size_t)n * sizeof(double));
    double t1 = wall_ms();
    net_ms += (t1 - t0);
    double tw0 = wall_ms();
    recv_all(fd, c + (size_t)row0 * (size_t)n, (size_t)rows * (size_t)n * sizeof(double));
    double tw1 = wall_ms();
    wait_ms += (tw1 - tw0);
    net_ms += (tw1 - tw0);
    bytes += (double)((size_t)rows * (size_t)n * sizeof(double));
    close(fd);
  }
  for (int w = 0; w < workers; w++) {
    int status = 0;
    double tw0 = wall_ms();
    waitpid(pids[w], &status, 0);
    wait_ms += (wall_ms() - tw0);
  }
  close(listen_fd);
  free(pids);
  m->network_bytes = bytes;
  m->network_transfer_ms = net_ms;
  m->coordination_wait_ms = wait_ms;
}

static double reduce_single(const double *v, int n) {
  double s = 0.0;
  for (int i = 0; i < n; i++) s += v[i];
  return s;
}

static void scan_sequential(const double *v, double *out, int n) {
  double s = 0.0;
  for (int i = 0; i < n; i++) {
    s += v[i];
    out[i] = s;
  }
}

static void scan_blocked(const double *v, double *out, int n, int block) {
  double prefix = 0.0;
  for (int i0 = 0; i0 < n; i0 += block) {
    int i1 = i0 + block < n ? i0 + block : n;
    double s = prefix;
    for (int i = i0; i < i1; i++) {
      s += v[i];
      out[i] = s;
    }
    prefix = s;
  }
}

static void reduce_loopback(const double *v, int n, int workers, double *out, Measure *m) {
  int listen_fd = socket(AF_INET, SOCK_STREAM, 0);
  int opt = 1;
  setsockopt(listen_fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));
  struct sockaddr_in addr;
  memset(&addr, 0, sizeof(addr));
  addr.sin_family = AF_INET;
  addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
  addr.sin_port = 0;
  bind(listen_fd, (struct sockaddr *)&addr, sizeof(addr));
  socklen_t alen = sizeof(addr);
  getsockname(listen_fd, (struct sockaddr *)&addr, &alen);
  listen(listen_fd, workers);

  int chunk = (n + workers - 1) / workers;
  pid_t *pids = (pid_t *)calloc((size_t)workers, sizeof(pid_t));
  for (int w = 0; w < workers; w++) {
    pid_t pid = fork();
    if (pid == 0) {
      close(listen_fd);
      int fd = socket(AF_INET, SOCK_STREAM, 0);
      connect(fd, (struct sockaddr *)&addr, sizeof(addr));
      int meta[2];
      recv_all(fd, meta, sizeof(meta));
      int len = meta[1];
      double *buf = (double *)malloc((size_t)len * sizeof(double));
      recv_all(fd, buf, (size_t)len * sizeof(double));
      double s = 0.0;
      for (int i = 0; i < len; i++) s += buf[i];
      send_all(fd, &s, sizeof(double));
      close(fd);
      free(buf);
      _exit(0);
    }
    pids[w] = pid;
  }

  double bytes = 0.0, net_ms = 0.0, wait_ms = 0.0, total = 0.0;
  for (int w = 0; w < workers; w++) {
    int fd = accept(listen_fd, NULL, NULL);
    int start = w * chunk;
    int len = start + chunk <= n ? chunk : n - start;
    if (len < 0) len = 0;
    int meta[2] = {start, len};
    double t0 = wall_ms();
    send_all(fd, meta, sizeof(meta));
    send_all(fd, v + start, (size_t)len * sizeof(double));
    bytes += (double)(sizeof(meta) + (size_t)len * sizeof(double));
    net_ms += wall_ms() - t0;
    double partial = 0.0;
    double tw0 = wall_ms();
    recv_all(fd, &partial, sizeof(double));
    double tw1 = wall_ms();
    wait_ms += tw1 - tw0;
    net_ms += tw1 - tw0;
    bytes += sizeof(double);
    total += partial;
    close(fd);
  }
  for (int w = 0; w < workers; w++) {
    double tw0 = wall_ms();
    waitpid(pids[w], NULL, 0);
    wait_ms += wall_ms() - tw0;
  }
  close(listen_fd);
  free(pids);
  *out = total;
  m->network_bytes = bytes;
  m->network_transfer_ms = net_ms;
  m->coordination_wait_ms = wait_ms;
}

static void usage(void) {
  fprintf(stderr,
          "cpu_trial --workload gemm|repeat-gemm|loopback-reduce|stream-scan "
          "--strategy ID --n N --seed S --repeats R --output PATH\n");
}

int main(int argc, char **argv) {
  const char *workload = NULL, *strategy = NULL, *output = NULL;
  int n = 0, seed = 1, repeats = 1;
  for (int i = 1; i < argc; i++) {
    if (!strcmp(argv[i], "--workload") && i + 1 < argc) workload = argv[++i];
    else if (!strcmp(argv[i], "--strategy") && i + 1 < argc) strategy = argv[++i];
    else if (!strcmp(argv[i], "--n") && i + 1 < argc) n = atoi(argv[++i]);
    else if (!strcmp(argv[i], "--seed") && i + 1 < argc) seed = atoi(argv[++i]);
    else if (!strcmp(argv[i], "--repeats") && i + 1 < argc) repeats = atoi(argv[++i]);
    else if (!strcmp(argv[i], "--output") && i + 1 < argc) output = argv[++i];
  }
  if (!workload || !strategy || !output || n <= 0) {
    usage();
    return 1;
  }
#ifdef USE_OPENBLAS
  openblas_set_num_threads(1);
#endif

  Measure meas;
  memset(&meas, 0, sizeof(meas));
  meas.network_unavailable = 0;
  meas.coordination_unavailable = 0;

  double wall0 = wall_ms();
  long rss0 = peak_rss_kb();
  (void)rss0;
  double setup0 = wall_ms();

  if (!strcmp(workload, "gemm") || !strcmp(workload, "repeat-gemm")) {
    double *a = (double *)malloc((size_t)n * (size_t)n * sizeof(double));
    double *b = (double *)malloc((size_t)n * (size_t)n * sizeof(double));
    double *c = (double *)malloc((size_t)n * (size_t)n * sizeof(double));
    double *acc = (double *)calloc((size_t)n * (size_t)n, sizeof(double));
    if (!a || !b || !c || !acc) return 2;
    fill_matrix(a, n, seed, 0);
    fill_matrix(b, n, seed, 1);
    meas.overhead_ms += wall_ms() - setup0;

    int reps = !strcmp(workload, "repeat-gemm") ? repeats : 1;
    double k0 = cpu_ms();
    double wkernel0 = wall_ms();
    for (int r = 0; r < reps; r++) {
      if (!strcmp(workload, "repeat-gemm") && r > 0) {
        for (int i = 0; i < n * n; i++) a[i] += 1e-12;
      }
      if (!strcmp(strategy, "openblas_dgemm")) {
#ifdef USE_OPENBLAS
        gemm_openblas(a, b, c, n);
#else
        fprintf(stderr, "openblas_dgemm unavailable\n");
        return 5;
#endif
      } else if (!strcmp(strategy, "blocked_t16")) {
        gemm_blocked(a, b, c, n, 16);
      } else if (!strcmp(strategy, "blocked_t32")) {
        gemm_blocked(a, b, c, n, 32);
      } else if (!strcmp(strategy, "blocked_t48")) {
        gemm_blocked(a, b, c, n, 48);
      } else if (!strcmp(strategy, "packed_panels")) {
        gemm_packed(a, b, c, n);
      } else if (!strcmp(strategy, "parallel_rows_2")) {
        gemm_parallel_loopback(a, b, c, n, 2, &meas);
      } else if (!strcmp(strategy, "parallel_rows_4")) {
        gemm_parallel_loopback(a, b, c, n, 4, &meas);
      } else {
        fprintf(stderr, "unknown strategy\n");
        return 1;
      }
      if (!strcmp(workload, "repeat-gemm")) {
        for (int i = 0; i < n * n; i++) acc[i] += c[i];
      }
    }
    meas.compute_cpu_ms = cpu_ms() - k0;
    meas.wall_ms = wall_ms() - wall0;
    if (strcmp(strategy, "parallel_rows_2") && strcmp(strategy, "parallel_rows_4")) {
      meas.network_bytes = 0.0;
      meas.network_transfer_ms = 0.0;
      meas.coordination_wait_ms = 0.0;
    }
    meas.memory_peak_rss_kb = (double)peak_rss_kb();
    double *out = !strcmp(workload, "repeat-gemm") ? acc : c;
    if (write_f64(output, out, (size_t)n * (size_t)n) != 0) return 2;
    meas.overhead_ms += (wall_ms() - wkernel0) - (meas.compute_cpu_ms > 0 ? 0 : 0);
    /* Overhead is residual wall not attributed to kernel CPU, network, or coordination. */
    double attributed = meas.compute_cpu_ms + meas.network_transfer_ms + meas.coordination_wait_ms;
    /* compute_cpu_ms can exceed wall on multi-process; do not subtract a negative residual. */
    double residual = meas.wall_ms - meas.network_transfer_ms - meas.coordination_wait_ms;
    meas.overhead_ms = residual > meas.compute_cpu_ms ? residual - meas.compute_cpu_ms : meas.overhead_ms;
    if (meas.overhead_ms < 0) meas.overhead_ms = 0;
    (void)attributed;
    free(a);
    free(b);
    free(c);
    free(acc);
  } else if (!strcmp(workload, "loopback-reduce")) {
    double *v = (double *)malloc((size_t)n * sizeof(double));
    if (!v) return 2;
    fill_vector(v, n, seed);
    meas.overhead_ms += wall_ms() - setup0;
    double k0 = cpu_ms();
    double result = 0.0;
    if (!strcmp(strategy, "single_process_sum")) {
      result = reduce_single(v, n);
      meas.network_bytes = 0;
      meas.network_transfer_ms = 0;
      meas.coordination_wait_ms = 0;
    } else if (!strcmp(strategy, "loopback_2")) {
      reduce_loopback(v, n, 2, &result, &meas);
    } else if (!strcmp(strategy, "loopback_4")) {
      reduce_loopback(v, n, 4, &result, &meas);
    } else if (!strcmp(strategy, "loopback_2_batched")) {
      reduce_loopback(v, n, 2, &result, &meas);
    } else {
      fprintf(stderr, "unknown strategy\n");
      return 1;
    }
    meas.compute_cpu_ms = cpu_ms() - k0;
    meas.wall_ms = wall_ms() - wall0;
    meas.memory_peak_rss_kb = (double)peak_rss_kb();
    double residual = meas.wall_ms - meas.network_transfer_ms - meas.coordination_wait_ms;
    meas.overhead_ms = residual > 0 ? residual : 0;
    if (write_f64(output, &result, 1) != 0) return 2;
    free(v);
  } else if (!strcmp(workload, "stream-scan")) {
    double *v = (double *)malloc((size_t)n * sizeof(double));
    double *out = (double *)malloc((size_t)n * sizeof(double));
    if (!v || !out) return 2;
    fill_vector(v, n, seed);
    meas.overhead_ms += wall_ms() - setup0;
    double k0 = cpu_ms();
    if (!strcmp(strategy, "sequential_scan")) {
      scan_sequential(v, out, n);
    } else if (!strcmp(strategy, "blocked_scan_256")) {
      scan_blocked(v, out, n, 256);
    } else if (!strcmp(strategy, "blocked_scan_1024")) {
      scan_blocked(v, out, n, 1024);
    } else if (!strcmp(strategy, "unrolled_scan")) {
      double s = 0.0;
      int i = 0;
      for (; i + 3 < n; i += 4) {
        s += v[i];
        out[i] = s;
        s += v[i + 1];
        out[i + 1] = s;
        s += v[i + 2];
        out[i + 2] = s;
        s += v[i + 3];
        out[i + 3] = s;
      }
      for (; i < n; i++) {
        s += v[i];
        out[i] = s;
      }
    } else {
      fprintf(stderr, "unknown strategy\n");
      return 1;
    }
    meas.compute_cpu_ms = cpu_ms() - k0;
    meas.wall_ms = wall_ms() - wall0;
    meas.network_bytes = 0;
    meas.network_transfer_ms = 0;
    meas.coordination_wait_ms = 0;
    meas.memory_peak_rss_kb = (double)peak_rss_kb();
    meas.overhead_ms = meas.wall_ms > meas.compute_cpu_ms ? meas.wall_ms - meas.compute_cpu_ms : 0;
    if (write_f64(output, out, (size_t)n) != 0) return 2;
    free(v);
    free(out);
  } else {
    fprintf(stderr, "unknown workload\n");
    return 1;
  }

  printf("{\"workload\":\"%s\",\"strategy\":\"%s\",\"n\":%d,\"seed\":%d,\"repeats\":%d,"
         "\"computeCpuMs\":%.6f,\"memoryPeakRssKb\":%.3f,\"networkLoopbackBytes\":%.0f,"
         "\"networkLoopbackTransferMs\":%.6f,\"networkLabel\":\"LOOPBACK_IPC_NOT_CLUSTER_NETWORK\","
         "\"coordinationWaitMs\":%.6f,\"overheadMs\":%.6f,\"wallMs\":%.6f,"
         "\"networkUnavailable\":%s,\"coordinationUnavailable\":%s}\n",
         workload, strategy, n, seed, repeats, meas.compute_cpu_ms, meas.memory_peak_rss_kb,
         meas.network_bytes, meas.network_transfer_ms, meas.coordination_wait_ms, meas.overhead_ms,
         meas.wall_ms, meas.network_unavailable ? "true" : "false",
         meas.coordination_unavailable ? "true" : "false");
  return 0;
}

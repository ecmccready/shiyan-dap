/* Native trial runner for the M488 best-baseline rerun.
 * Reads a serialized input, runs one strategy, writes the Int32 output,
 * and prints JSON timings. One thread. No committed binary.
 */
#include <algorithm>
#include <chrono>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <stdexcept>
#include <string>
#include <sys/resource.h>
#include <unistd.h>
#include <vector>

#ifdef USE_OPENBLAS
extern "C" {
void dgemm_(char *, char *, int *, int *, int *, double *, double *, int *, double *, int *, double *, double *, int *);
void openblas_set_num_threads(int);
}
#endif

#ifdef USE_FLINT
#include <flint/flint.h>
#include <flint/nmod_poly.h>
#endif

#ifdef USE_NTL
#include <NTL/ZZ.h>
#include <NTL/ZZ_p.h>
#include <NTL/ZZ_pX.h>
#include <NTL/lzz_p.h>
#include <NTL/lzz_pX.h>
#endif

static const int MOD_P = 16777213;

static double cpu_ms() {
  timespec ts;
  clock_gettime(CLOCK_PROCESS_CPUTIME_ID, &ts);
  return (double)ts.tv_sec * 1000.0 + (double)ts.tv_nsec / 1e6;
}

static long peak_rss_kb() {
  rusage ru;
  getrusage(RUSAGE_SELF, &ru);
  return ru.ru_maxrss;
}

struct Input {
  uint32_t family;
  uint32_t n;
  std::vector<int32_t> a;
  std::vector<int32_t> b;
};

static Input read_input(const char *path) {
  FILE *f = fopen(path, "rb");
  if (!f) throw std::runtime_error("cannot open input");
  char magic[8];
  if (fread(magic, 1, 8, f) != 8 || memcmp(magic, "M488IN01", 8) != 0) throw std::runtime_error("bad input magic");
  Input in;
  if (fread(&in.family, 4, 1, f) != 1 || fread(&in.n, 4, 1, f) != 1) throw std::runtime_error("bad header");
  auto read_vec = [&](size_t count) {
    std::vector<int32_t> v(count);
    if (count && fread(v.data(), 4, count, f) != count) throw std::runtime_error("short input");
    return v;
  };
  if (in.family == 0) {
    in.a = read_vec(in.n);
  } else if (in.family == 1) {
    in.a = read_vec((size_t)in.n * in.n);
    in.b = read_vec((size_t)in.n * in.n);
  } else if (in.family == 2) {
    in.a = read_vec((size_t)in.n * in.n);
  } else if (in.family == 3) {
    in.a = read_vec(in.n);
    in.b = read_vec(in.n);
  } else if (in.family == 4) {
    in.a = read_vec(in.n);
    in.b = in.a;
  } else {
    throw std::runtime_error("unknown family");
  }
  fclose(f);
  return in;
}

static void write_output(const char *path, const std::vector<int32_t> &out) {
  FILE *f = fopen(path, "wb");
  if (!f) throw std::runtime_error("cannot open output");
  fwrite("M488OUT1", 1, 8, f);
  uint32_t len = (uint32_t)out.size();
  fwrite(&len, 4, 1, f);
  if (!out.empty()) fwrite(out.data(), 4, out.size(), f);
  fclose(f);
}

static int32_t wrap_i64(long long x) {
  uint32_t u = (uint32_t)x;
  return (int32_t)u;
}

static std::vector<int32_t> sort_std(const std::vector<int32_t> &a) {
  std::vector<int32_t> out = a;
  std::sort(out.begin(), out.end());
  return out;
}

static int qsort_cmp(const void *x, const void *y) {
  int32_t a = *(const int32_t *)x;
  int32_t b = *(const int32_t *)y;
  return (a > b) - (a < b);
}

static std::vector<int32_t> sort_qsort(const std::vector<int32_t> &a) {
  std::vector<int32_t> out = a;
  qsort(out.data(), out.size(), sizeof(int32_t), qsort_cmp);
  return out;
}

static std::vector<int32_t> sort_radix(const std::vector<int32_t> &a) {
  size_t n = a.size();
  std::vector<uint32_t> src(n), dst(n);
  for (size_t i = 0; i < n; i++) src[i] = ((uint32_t)a[i]) ^ 0x80000000u;
  uint32_t count[256];
  for (int shift = 0; shift < 32; shift += 8) {
    memset(count, 0, sizeof(count));
    for (size_t i = 0; i < n; i++) count[(src[i] >> shift) & 255]++;
    uint32_t sum = 0;
    for (int d = 0; d < 256; d++) {
      uint32_t cc = count[d];
      count[d] = sum;
      sum += cc;
    }
    for (size_t i = 0; i < n; i++) {
      uint32_t v = src[i];
      uint32_t d = (v >> shift) & 255;
      dst[count[d]++] = v;
    }
    src.swap(dst);
  }
  std::vector<int32_t> out(n);
  for (size_t i = 0; i < n; i++) out[i] = (int32_t)(src[i] ^ 0x80000000u);
  return out;
}

static std::vector<int32_t> gemm_blocked(int n, const std::vector<int32_t> &a, const std::vector<int32_t> &b) {
  std::vector<int32_t> c((size_t)n * n, 0);
  const int tile = 32;
  for (int ii = 0; ii < n; ii += tile) {
    int iMax = std::min(ii + tile, n);
    for (int kk = 0; kk < n; kk += tile) {
      int kMax = std::min(kk + tile, n);
      for (int jj = 0; jj < n; jj += tile) {
        int jMax = std::min(jj + tile, n);
        for (int i = ii; i < iMax; i++) {
          for (int k = kk; k < kMax; k++) {
            int32_t aik = a[(size_t)i * n + k];
            for (int j = jj; j < jMax; j++) {
              int idx = i * n + j;
              c[idx] = wrap_i64((long long)c[idx] + (long long)aik * (long long)b[(size_t)k * n + j]);
            }
          }
        }
      }
    }
  }
  return c;
}

static std::vector<int32_t> transpose(int n, const std::vector<int32_t> &m) {
  std::vector<int32_t> t((size_t)n * n);
  for (int i = 0; i < n; i++)
    for (int j = 0; j < n; j++) t[(size_t)j * n + i] = m[(size_t)i * n + j];
  return t;
}

#ifdef USE_OPENBLAS
static std::vector<int32_t> gemm_openblas_exact(int n, const std::vector<int32_t> &a, const std::vector<int32_t> &b) {
  openblas_set_num_threads(1);
  std::vector<double> da((size_t)n * n), db((size_t)n * n), dc((size_t)n * n);
  for (size_t i = 0; i < da.size(); i++) {
    da[i] = (double)a[i];
    db[i] = (double)b[i];
  }
  char trans = 'N';
  int N = n;
  double alpha = 1.0, beta = 0.0;
  /* Fortran column-major: C = B^T-layout equivalent of row-major A*B is dgemm(B,A). */
  dgemm_(&trans, &trans, &N, &N, &N, &alpha, db.data(), &N, da.data(), &N, &beta, dc.data(), &N);
  std::vector<int32_t> c((size_t)n * n);
  const double bound = 9007199254740991.0; /* 2^53-1 */
  for (size_t i = 0; i < c.size(); i++) {
    double v = dc[i];
    if (v > bound || v < -bound) throw std::runtime_error("float64 sum exceeded exact integer range");
    long long iv = (long long)v;
    if ((double)iv != v) throw std::runtime_error("dgemm result was not an exact integer");
    c[i] = wrap_i64(iv);
  }
  return c;
}
#endif

#ifdef USE_FLINT
static std::vector<int32_t> flint_mul(const std::vector<int32_t> &a, const std::vector<int32_t> &b) {
  flint_set_num_threads(1);
  nmod_poly_t pa, pb, pc;
  nmod_poly_init(pa, MOD_P);
  nmod_poly_init(pb, MOD_P);
  nmod_poly_init(pc, MOD_P);
  for (size_t i = 0; i < a.size(); i++) nmod_poly_set_coeff_ui(pa, i, (unsigned long)a[i]);
  for (size_t i = 0; i < b.size(); i++) nmod_poly_set_coeff_ui(pb, i, (unsigned long)b[i]);
  nmod_poly_mul(pc, pa, pb);
  size_t len = a.size() + b.size() - 1;
  std::vector<int32_t> out(len);
  for (size_t i = 0; i < len; i++) out[i] = (int32_t)nmod_poly_get_coeff_ui(pc, i);
  nmod_poly_clear(pa);
  nmod_poly_clear(pb);
  nmod_poly_clear(pc);
  return out;
}
#endif

#ifdef USE_NTL
static std::vector<int32_t> ntl_mul(const std::vector<int32_t> &a, const std::vector<int32_t> &b) {
  NTL::ZZ_p::init(NTL::ZZ(MOD_P));
  NTL::ZZ_pX pa, pb, pc;
  for (size_t i = 0; i < a.size(); i++) NTL::SetCoeff(pa, (long)i, a[i]);
  for (size_t i = 0; i < b.size(); i++) NTL::SetCoeff(pb, (long)i, b[i]);
  NTL::mul(pc, pa, pb);
  size_t len = a.size() + b.size() - 1;
  std::vector<int32_t> out(len);
  for (size_t i = 0; i < len; i++) {
    long v = NTL::IsZero(NTL::coeff(pc, (long)i)) ? 0 : NTL::conv<long>(NTL::rep(NTL::coeff(pc, (long)i)));
    out[i] = (int32_t)v;
  }
  return out;
}
#endif

static std::vector<int32_t> run_strategy(const Input &in, const std::string &strategy) {
  if (in.family == 0) {
    if (strategy == "native_std_sort") return sort_std(in.a);
    if (strategy == "native_qsort") return sort_qsort(in.a);
    if (strategy == "native_radix") return sort_radix(in.a);
  }
  if (in.family == 1 || in.family == 2) {
    std::vector<int32_t> left = in.a;
    std::vector<int32_t> right = in.family == 1 ? in.b : in.a;
    if (in.family == 2) left = transpose((int)in.n, in.a);
    if (strategy == "native_blocked_int32") return gemm_blocked((int)in.n, left, right);
#ifdef USE_OPENBLAS
    if (strategy == "openblas_dgemm_exact") return gemm_openblas_exact((int)in.n, left, right);
#endif
  }
  if (in.family == 3 || in.family == 4) {
#ifdef USE_FLINT
    if (strategy == "flint_nmod_poly_mul") return flint_mul(in.a, in.b);
#endif
#ifdef USE_NTL
    if (strategy == "ntl_zz_pX_mul") return ntl_mul(in.a, in.b);
#endif
  }
  throw std::runtime_error("unknown native strategy " + strategy);
}

int main(int argc, char **argv) {
  std::string inputPath, outputPath, strategy;
  int warmup = 2;
  for (int i = 1; i < argc; i++) {
    std::string arg = argv[i];
    if (arg == "--input" && i + 1 < argc) inputPath = argv[++i];
    else if (arg == "--output" && i + 1 < argc) outputPath = argv[++i];
    else if (arg == "--strategy" && i + 1 < argc) strategy = argv[++i];
    else if (arg == "--warmup" && i + 1 < argc) warmup = atoi(argv[++i]);
  }
  if (inputPath.empty() || outputPath.empty() || strategy.empty()) {
    fprintf(stderr, "usage: trial --input PATH --output PATH --strategy ID [--warmup N]\n");
    return 2;
  }
  try {
    Input in = read_input(inputPath.c_str());
    for (int w = 0; w < warmup; w++) {
      auto ignored = run_strategy(in, strategy);
      (void)ignored;
    }
    double c0 = cpu_ms();
    std::vector<int32_t> out = run_strategy(in, strategy);
    double compute = cpu_ms() - c0;
    write_output(outputPath.c_str(), out);
    printf("{\"pid\":%d,\"computeCpuMs\":%.6f,\"memoryPeakRssKb\":%ld,\"outputLen\":%zu}\n", (int)getpid(), compute,
           peak_rss_kb(), out.size());
    return 0;
  } catch (const std::exception &ex) {
    fprintf(stderr, "%s\n", ex.what());
    return 1;
  }
}

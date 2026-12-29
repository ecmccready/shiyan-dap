/* Owner-run GPU kernels. Strategy is selected by argv.
 * Timing uses cudaEvent after warmup, with cudaDeviceSynchronize around the timed region.
 */
#include <cublas_v2.h>
#include <cuda_runtime.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

__global__ void naive_sgemm(const float *a, const float *b, float *c, int n) {
  int row = blockIdx.y * blockDim.y + threadIdx.y;
  int col = blockIdx.x * blockDim.x + threadIdx.x;
  if (row < n && col < n) {
    float sum = 0.0f;
    for (int k = 0; k < n; k++) sum += a[row * n + k] * b[k * n + col];
    c[row * n + col] = sum;
  }
}

template <int TILE>
__global__ void tiled_sgemm(const float *a, const float *b, float *c, int n) {
  __shared__ float as[TILE][TILE];
  __shared__ float bs[TILE][TILE];
  int row = blockIdx.y * TILE + threadIdx.y;
  int col = blockIdx.x * TILE + threadIdx.x;
  float sum = 0.0f;
  for (int t = 0; t < (n + TILE - 1) / TILE; t++) {
    int a_col = t * TILE + threadIdx.x;
    int b_row = t * TILE + threadIdx.y;
    as[threadIdx.y][threadIdx.x] = (row < n && a_col < n) ? a[row * n + a_col] : 0.0f;
    bs[threadIdx.y][threadIdx.x] = (b_row < n && col < n) ? b[b_row * n + col] : 0.0f;
    __syncthreads();
    for (int k = 0; k < TILE; k++) sum += as[threadIdx.y][k] * bs[k][threadIdx.x];
    __syncthreads();
  }
  if (row < n && col < n) c[row * n + col] = sum;
}

static void fill(float *m, int n, int seed, int salt) {
  int nn = n * n;
  for (int i = 0; i < nn; i++) {
    m[i] = (float)(((i * (17 + salt) + (3 + seed) + salt * 11) % (97 + salt))) /
           (float)(97 + salt);
  }
}

static void launch_strategy(const char *strategy, const float *da, const float *db, float *dc, int n,
                            cublasHandle_t handle) {
  if (!strcmp(strategy, "cublas")) {
    const float alpha = 1.0f, beta = 0.0f;
    cublasSgemm(handle, CUBLAS_OP_N, CUBLAS_OP_N, n, n, n, &alpha, db, n, da, n, &beta, dc, n);
    return;
  }
  if (!strcmp(strategy, "naive_sgemm")) {
    dim3 block(16, 16);
    dim3 grid((n + 15) / 16, (n + 15) / 16);
    naive_sgemm<<<grid, block>>>(da, db, dc, n);
    return;
  }
  if (!strcmp(strategy, "tiled_t8")) {
    dim3 block(8, 8);
    dim3 grid((n + 7) / 8, (n + 7) / 8);
    tiled_sgemm<8><<<grid, block>>>(da, db, dc, n);
    return;
  }
  if (!strcmp(strategy, "tiled_t16")) {
    dim3 block(16, 16);
    dim3 grid((n + 15) / 16, (n + 15) / 16);
    tiled_sgemm<16><<<grid, block>>>(da, db, dc, n);
    return;
  }
  if (!strcmp(strategy, "tiled_t32")) {
    dim3 block(32, 32);
    dim3 grid((n + 31) / 32, (n + 31) / 32);
    tiled_sgemm<32><<<grid, block>>>(da, db, dc, n);
    return;
  }
  fprintf(stderr, "unknown strategy\n");
  exit(2);
}

int main(int argc, char **argv) {
  if (argc < 5) {
    fprintf(stderr, "gemm_compare STRATEGY N SEED OUTBIN\n");
    return 1;
  }
  const char *strategy = argv[1];
  int n = atoi(argv[2]);
  int seed = atoi(argv[3]);
  const char *out_path = argv[4];

  cudaSetDevice(0);
  cudaDeviceProp prop;
  cudaGetDeviceProperties(&prop, 0);

  size_t bytes = (size_t)n * (size_t)n * sizeof(float);
  float *ha = (float *)malloc(bytes);
  float *hb = (float *)malloc(bytes);
  float *hc = (float *)malloc(bytes);
  fill(ha, n, seed, 0);
  fill(hb, n, seed, 1);

  float *da, *db, *dc;
  cudaMalloc(&da, bytes);
  cudaMalloc(&db, bytes);
  cudaMalloc(&dc, bytes);

  cudaEvent_t h2d0, h2d1, k0, k1, d2h0, d2h1;
  cudaEventCreate(&h2d0);
  cudaEventCreate(&h2d1);
  cudaEventCreate(&k0);
  cudaEventCreate(&k1);
  cudaEventCreate(&d2h0);
  cudaEventCreate(&d2h1);

  cudaEventRecord(h2d0);
  cudaMemcpy(da, ha, bytes, cudaMemcpyHostToDevice);
  cudaMemcpy(db, hb, bytes, cudaMemcpyHostToDevice);
  cudaEventRecord(h2d1);
  cudaEventSynchronize(h2d1);
  float h2d_ms = 0;
  cudaEventElapsedTime(&h2d_ms, h2d0, h2d1);

  cublasHandle_t handle;
  cublasCreate(&handle);
  launch_strategy(strategy, da, db, dc, n, handle);
  cudaDeviceSynchronize();

  cudaEventRecord(k0);
  launch_strategy(strategy, da, db, dc, n, handle);
  cudaEventRecord(k1);
  cudaEventSynchronize(k1);
  float kernel_ms = 0;
  cudaEventElapsedTime(&kernel_ms, k0, k1);

  cudaEventRecord(d2h0);
  cudaMemcpy(hc, dc, bytes, cudaMemcpyDeviceToHost);
  cudaEventRecord(d2h1);
  cudaEventSynchronize(d2h1);
  float d2h_ms = 0;
  cudaEventElapsedTime(&d2h_ms, d2h0, d2h1);

  printf("{\"deviceName\":\"%s\",\"strategy\":\"%s\",\"n\":%d,\"seed\":%d,\"h2dMs\":%.6f,\"d2hMs\":%.6f,"
         "\"kernelMs\":%.6f}\n",
         prop.name, strategy, n, seed, h2d_ms, d2h_ms, kernel_ms);

  FILE *f = fopen(out_path, "wb");
  fwrite(hc, 1, bytes, f);
  fclose(f);

  cublasDestroy(handle);
  cudaFree(da);
  cudaFree(db);
  cudaFree(dc);
  free(ha);
  free(hb);
  free(hc);
  return 0;
}

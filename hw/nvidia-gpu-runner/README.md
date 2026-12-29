# NVIDIA GPU runner

One command on Linux:

```bash
bash hw/nvidia-gpu-runner/run.sh
```

## Minimum requirements

- Linux x86_64 or aarch64
- NVIDIA GPU visible to `nvidia-smi`
- NVIDIA driver that provides `nvidia-smi`
- CUDA toolkit with `nvcc` and cuBLAS, for a measured comparison
- Python 3 with NumPy, for independent output verification
- Optional: NVML (`libnvidia-ml.so.1`) for power samples

If `nvidia-smi` is missing or reports no device, the runner prints `NOT_AVAILABLE` and exits 0. It does not invent GPU timings.

## What it compares

Identical float32 inputs go through three arms with the same search budget:

1. NVIDIA cuBLAS `cublasSgemm` (best available NVIDIA baseline for dense GEMM)
2. Shiyan cold start: catalog-order search over `naive_sgemm`, `tiled_t8`, `tiled_t16`, `tiled_t32`
3. Shiyan with GPU-measured Material Z memory: the same catalog and budget, ranked by earlier GPU tuning runs

CPU-learned memory is not treated as GPU-learned memory. A CPU-to-GPU transfer, if requested later, must be labelled cross-device and reported separately.

Outputs are checked by a NumPy reference, not by the CUDA kernels. Float32 tolerance is fixed in advance: `atol=1e-3`, `rtol=1e-4`.

Timing uses CUDA events and `cudaDeviceSynchronize`. Host-to-device and device-to-host copies are recorded separately. Power is recorded when NVML exposes it; otherwise the power term is `UNAVAILABLE`.

## Receipt honesty

The receipt is hash-sealed. Hashing shows integrity, not that the hardware was genuine. An owner-run receipt is not independent validation.

Fixtures under `fixtures/` are labelled `FIXTURE_NOT_HARDWARE`. The importer refuses them as real evidence.

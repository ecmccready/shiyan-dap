#!/usr/bin/env bash
# M702: build cleanly separated matrix_trial binaries so EVERY backend links ONLY the libraries it calls.
# All four binaries compile matrix_trial.c at identical -O3 optimization for fairness.
# - matrix_trial_naive       : -lm only (DEFAULTS)
# - matrix_trial_openblas    : -lopenblas -lm only (EXPERT_SETUP / openblas_dgemm)
# - matrix_trial_libxsmm     : -lxsmm -lopenblas -lm only (libxsmm_jit)
# - matrix_trial_shiyan_m702 : -lm only + shiyan_m702_kernels.o (inner-NV MR=6/MR=4 AVX-512, -O3)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
OUT="$ROOT/.cache"
mkdir -p "$OUT"
if [ "${1:-}" = "--shiyan-only" ]; then
  cc -O3 -fno-tree-vectorize -std=c11 -ffp-contract=fast -march=native -c "$ROOT/shiyan_m702_kernels.c" -o "$OUT/shiyan_m702_kernels.o"
  cc -O3 -std=c11 -march=native -DHAVE_SHIYAN_STRUCT \
    "$ROOT/matrix_trial.c" "$ROOT/kernel_stub.c" "$OUT/shiyan_m702_kernels.o" \
    -lm -o "$OUT/matrix_trial_shiyan_m702"
  echo "BUILD_SHIYAN_M702_OK $OUT/matrix_trial_shiyan_m702"
  exit 0
fi
cc -O3 -std=c11 -march=native "$ROOT/matrix_trial.c" "$ROOT/kernel_stub.c" -lm -o "$OUT/matrix_trial_naive"
cc -O3 -std=c11 -march=native -DHAVE_OPENBLAS "$ROOT/matrix_trial.c" "$ROOT/kernel_stub.c" \
  -I/usr/include/x86_64-linux-gnu -L/usr/lib -lopenblas -lm -o "$OUT/matrix_trial_openblas"
cc -O3 -std=c11 -march=native -DHAVE_LIBXSMM "$ROOT/matrix_trial.c" "$ROOT/kernel_stub.c" \
  -I/usr/include/x86_64-linux-gnu -L/usr/lib -lxsmm -lopenblas -lm -o "$OUT/matrix_trial_libxsmm"
cc -O3 -fno-tree-vectorize -std=c11 -ffp-contract=fast -march=native -c "$ROOT/shiyan_m702_kernels.c" -o "$OUT/shiyan_m702_kernels.o"
cc -O3 -std=c11 -march=native -DHAVE_SHIYAN_STRUCT \
  "$ROOT/matrix_trial.c" "$ROOT/kernel_stub.c" "$OUT/shiyan_m702_kernels.o" \
  -lm -o "$OUT/matrix_trial_shiyan_m702"
echo "BUILD_M702_OK $OUT"

#!/usr/bin/env bash
# M695: build the shared matrix_trial harness (used by EVERY arm, free and Shiyan) with Shiyan structural kernels compiled in.
# Baseline backends (naive/openblas/libxsmm) are byte-for-byte the same C code paths as M693.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
OUT="$ROOT/.cache"
mkdir -p "$OUT"
# Step 1 (billed by the M695 runner as experience/setup cost): compile the structural kernel library once per host.
if [ "${1:-}" != "--link-only" ]; then
  cc -O3 -std=c11 -march=native -c "$ROOT/shiyan_struct_kernels.c" -o "$OUT/shiyan_struct_kernels.o"
fi
# Step 2: link the shared harness (same harness for every arm, free or Shiyan).
cc -O3 -std=c11 -march=native -DHAVE_OPENBLAS -DHAVE_LIBXSMM -DHAVE_SHIYAN_STRUCT \
  "$ROOT/matrix_trial.c" "$ROOT/kernel_stub.c" "$OUT/shiyan_struct_kernels.o" \
  -I/usr/include/x86_64-linux-gnu -L/usr/lib \
  -lopenblas -lxsmm -lm -o "$OUT/matrix_trial"
echo "BUILD_OK $OUT/matrix_trial"

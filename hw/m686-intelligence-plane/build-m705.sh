#!/usr/bin/env bash
# M705: build cleanly separated matrix_trial binaries so EVERY backend links ONLY the libraries it calls.
# All four binaries compile matrix_trial.c at identical -O3 optimization for fairness.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
OUT="$ROOT/.cache"
mkdir -p "$OUT"
if [ "${1:-}" = "--shiyan-only" ]; then
  cc -O2 -fno-tree-vectorize -std=c11 -ffp-contract=fast -march=native -c "$ROOT/shiyan_m705_kernels.c" -o "$OUT/shiyan_m705_kernels.o"
  cc -O3 -std=c11 -march=native -DHAVE_SHIYAN_STRUCT \
    "$ROOT/matrix_trial.c" "$ROOT/kernel_stub.c" "$OUT/shiyan_m705_kernels.o" \
    -lm -o "$OUT/matrix_trial_shiyan_m705"
  echo "BUILD_SHIYAN_M705_OK $OUT/matrix_trial_shiyan_m705"
  exit 0
fi
cc -O3 -std=c11 -march=native "$ROOT/matrix_trial.c" "$ROOT/kernel_stub.c" -lm -o "$OUT/matrix_trial_naive"
cc -O3 -std=c11 -march=native -DHAVE_OPENBLAS "$ROOT/matrix_trial.c" "$ROOT/kernel_stub.c" \
  -I/usr/include/x86_64-linux-gnu -L/usr/lib -lopenblas -lm -o "$OUT/matrix_trial_openblas"
cc -O3 -std=c11 -march=native -DHAVE_LIBXSMM "$ROOT/matrix_trial.c" "$ROOT/kernel_stub.c" \
  -I/usr/include/x86_64-linux-gnu -L/usr/lib -lxsmm -lopenblas -lm -o "$OUT/matrix_trial_libxsmm"
cc -O2 -fno-tree-vectorize -std=c11 -ffp-contract=fast -march=native -c "$ROOT/shiyan_m705_kernels.c" -o "$OUT/shiyan_m705_kernels.o"
cc -O3 -std=c11 -march=native -DHAVE_SHIYAN_STRUCT \
  "$ROOT/matrix_trial.c" "$ROOT/kernel_stub.c" "$OUT/shiyan_m705_kernels.o" \
  -lm -o "$OUT/matrix_trial_shiyan_m705"
echo "BUILD_M705_OK $OUT"

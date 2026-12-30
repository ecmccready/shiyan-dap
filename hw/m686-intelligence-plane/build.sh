#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
OUT="$ROOT/.cache"
mkdir -p "$OUT"
cc -O3 -std=c11 -march=native -DHAVE_OPENBLAS -DHAVE_LIBXSMM \
  "$ROOT/matrix_trial.c" "$ROOT/kernel_stub.c" \
  -I/usr/include/x86_64-linux-gnu -L/usr/lib \
  -lopenblas -lxsmm -lm -o "$OUT/matrix_trial"
echo "BUILD_OK $OUT/matrix_trial"

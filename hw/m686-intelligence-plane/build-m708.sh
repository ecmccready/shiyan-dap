#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
OUT="$ROOT/.cache"
mkdir -p "$OUT"
if [ "${1:-}" = "--shiyan-only" ]; then
  TARGET="${2:-$OUT/matrix_trial_shiyan_m708}"
  cc -O2 -std=c11 -ffp-contract=fast -march=native -DHAVE_SHIYAN_STRUCT \
    "$ROOT/matrix_trial.c" "$ROOT/shiyan_m708_kernels.c" \
    -lm -o "$TARGET"
  echo "BUILD_SHIYAN_M708_OK $TARGET"
  exit 0
fi
cc -O3 -std=c11 -march=native "$ROOT/matrix_trial.c" "$ROOT/kernel_stub.c" -lm -o "$OUT/matrix_trial_naive"
cc -O3 -std=c11 -march=native -DHAVE_OPENBLAS "$ROOT/matrix_trial.c" "$ROOT/kernel_stub.c" \
  -I/usr/include/x86_64-linux-gnu -L/usr/lib -lopenblas -lm -o "$OUT/matrix_trial_openblas"
cc -O3 -std=c11 -march=native -DHAVE_LIBXSMM "$ROOT/matrix_trial.c" "$ROOT/kernel_stub.c" \
  -I/usr/include/x86_64-linux-gnu -L/usr/lib -lxsmm -lopenblas -lm -o "$OUT/matrix_trial_libxsmm"
cc -O2 -std=c11 -ffp-contract=fast -march=native -DHAVE_SHIYAN_STRUCT \
  "$ROOT/matrix_trial.c" "$ROOT/shiyan_m708_kernels.c" \
  -lm -o "$OUT/matrix_trial_shiyan_m708"
echo "BUILD_M708_OK $OUT"

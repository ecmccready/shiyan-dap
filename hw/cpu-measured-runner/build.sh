#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
OUT="${1:-$ROOT/cpu_trial}"
OPENBLAS_SO=""
for cand in \
  /usr/lib/x86_64-linux-gnu/libopenblas.so.0 \
  /usr/lib/x86_64-linux-gnu/openblas-pthread/libopenblas.so.0 \
  /usr/lib/aarch64-linux-gnu/libopenblas.so.0 \
  /usr/lib/libopenblas.so.0; do
  if [ -e "$cand" ]; then
    OPENBLAS_SO="$cand"
    break
  fi
done
CFLAGS="-O3 -std=c11 -Wall -Wextra -D_POSIX_C_SOURCE=200809L"
if [ -n "$OPENBLAS_SO" ]; then
  gcc $CFLAGS -DUSE_OPENBLAS "$ROOT/cpu_trial.c" -o "$OUT" "$OPENBLAS_SO" -lm
else
  gcc $CFLAGS "$ROOT/cpu_trial.c" -o "$OUT" -lm
fi
echo "built $OUT openblas=${OPENBLAS_SO:-none}"

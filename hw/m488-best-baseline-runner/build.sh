#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
OUT="${1:-/tmp/m488-best-baseline-trial}"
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
CXXFLAGS="-O3 -std=c++17 -Wall -Wextra -D_POSIX_C_SOURCE=200809L"
LIBS="-lm -lgmp -lgmpxx"
if [ -e /usr/include/flint/nmod_poly.h ]; then
  CXXFLAGS="$CXXFLAGS -DUSE_FLINT"
  LIBS="$LIBS -lflint"
fi
if [ -e /usr/include/NTL/ZZ.h ]; then
  CXXFLAGS="$CXXFLAGS -DUSE_NTL"
  LIBS="$LIBS -lntl"
fi
if [ -n "$OPENBLAS_SO" ]; then
  g++ $CXXFLAGS -DUSE_OPENBLAS "$ROOT/trial.cpp" -o "$OUT" "$OPENBLAS_SO" $LIBS
else
  g++ $CXXFLAGS "$ROOT/trial.cpp" -o "$OUT" -lblas $LIBS
fi
echo "built $OUT openblas=${OPENBLAS_SO:-libblas} flint=$( [ -e /usr/include/flint/nmod_poly.h ] && echo yes || echo no) ntl=$( [ -e /usr/include/NTL/ZZ.h ] && echo yes || echo no)"

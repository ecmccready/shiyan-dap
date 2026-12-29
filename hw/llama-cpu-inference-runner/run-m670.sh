#!/usr/bin/env bash
# One-command buyer rerun for the M670 fair CPU LLM-inference tuning test.
# Fetches pinned llama.cpp b13735 and Apache-2.0 GGUF models, verifies SHA-256,
# builds llama-server, runs the frozen M670 protocol, and seals the receipt.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$ROOT/hw/llama-cpu-inference-runner"
VENV="$HERE/.cache/venv"

bash "$HERE/fetch-and-build.sh"

PY="python3"
if [ -x "$VENV/bin/python" ]; then
  PY="$VENV/bin/python"
elif ! python3 -c "import optuna" >/dev/null 2>&1; then
  if command -v uv >/dev/null 2>&1; then
    uv venv "$VENV" --python python3
    uv pip install --python "$VENV/bin/python" optuna==4.6.0
    PY="$VENV/bin/python"
  else
    python3 -m pip install --user optuna==4.6.0
  fi
fi

"$PY" "$HERE/m670_experiment.py" --root "$ROOT"
npx tsx "$ROOT/scripts/seal-m670-fair-tuning-receipt.ts"

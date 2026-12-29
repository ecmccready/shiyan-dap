#!/usr/bin/env bash
# Buyer rerun command for the CPU LLM-inference advantage test.
# Linux, Python 3, CMake, a C++ compiler, Node.js. Fetches pinned llama.cpp and models.
# CI and request handlers must not call this script.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
bash "$HERE/fetch-and-build.sh"
python3 -c "import optuna" 2>/dev/null || python3 -m pip install --user 'optuna==4.6.0'
python3 "$HERE/experiment.py" --root "$ROOT" --out "$HERE/.cache/m660-body.json"
npx tsx "$ROOT/scripts/seal-m660-llm-inference-receipt.ts" "$HERE/.cache/m660-body.json"
echo "RERUN_OK"

#!/usr/bin/env bash
# Reproduce the M691 v2 decisive held-out test. CI never runs this script.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
bash hw/m686-intelligence-plane/build.sh
if [ ! -x hw/llama-cpu-inference-runner/.cache/bin/llama-cli ]; then
  bash hw/llama-cpu-inference-runner/fetch-and-build.sh
fi
python3 -c "import optuna" >/dev/null 2>&1 || python3 -m pip install --user 'optuna==4.6.0'
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/run-m691-v2-controls.ts
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/run-m691-v2-heldout.ts
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m691-v2-benchmark.ts

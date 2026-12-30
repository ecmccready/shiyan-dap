#!/usr/bin/env bash
# Reproduce the M693 held-out CPU_LIVE experiment. CI never runs this script.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
bash hw/m686-intelligence-plane/build.sh
if [ ! -x hw/llama-cpu-inference-runner/.cache/bin/llama-cli ]; then
  bash hw/llama-cpu-inference-runner/fetch-and-build.sh
fi
python3 -c "import optuna" >/dev/null 2>&1 || python3 -m pip install --user 'optuna==4.6.0'
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/run-m693-heldout.ts
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m693-benchmark.ts

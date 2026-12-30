#!/usr/bin/env bash
# Reproduce the M691 held-out intelligence-plane test on this Linux CPU host.
# CI never runs this script.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
bash hw/m686-intelligence-plane/build.sh
if [ ! -x hw/llama-cpu-inference-runner/.cache/bin/llama-cli ]; then
  bash hw/llama-cpu-inference-runner/fetch-and-build.sh
fi
python3 -c "import optuna" >/dev/null 2>&1 || python3 -m pip install --user 'optuna==4.6.0'
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/freeze-m691-protocol.ts
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/run-m691-heldout-plane.ts
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m686-intelligence-plane.ts

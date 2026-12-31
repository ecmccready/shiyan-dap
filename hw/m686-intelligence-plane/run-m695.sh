#!/usr/bin/env bash
# Reproduce the M695 shared verified experience held-out CPU_LIVE experiment. CI never runs this script.
# The protocol and training experience receipt must already be committed (freeze) before the runner draws a seed.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
bash hw/m686-intelligence-plane/build.sh
bash hw/m686-intelligence-plane/build-m695.sh
if [ ! -x hw/llama-cpu-inference-runner/.cache/bin/llama-cli ]; then
  bash hw/llama-cpu-inference-runner/fetch-and-build.sh
fi
python3 -c "import optuna" >/dev/null 2>&1 || python3 -m pip install --user 'optuna==4.6.0'
if [ ! -f src/lib/optimization-intelligence-plane/receipts/m695-training-experience-receipt.json ]; then
  npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/build-m695-experience.ts
  echo "Training experience built; commit protocol + training receipt (freeze), then re-run." >&2
  exit 2
fi
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/run-m695-heldout.ts
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m695-benchmark.ts

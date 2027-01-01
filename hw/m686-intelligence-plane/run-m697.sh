#!/usr/bin/env bash
# Reproduce the M697 matrix-kernel structural search held-out CPU_LIVE experiment. CI never runs this script.
# The protocol and training experience receipt must already be committed (freeze) before the runner draws a seed.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
bash hw/m686-intelligence-plane/build-m697.sh
python3 -c "import optuna" >/dev/null 2>&1 || python3 -m pip install --user 'optuna==4.6.0'
if [ ! -f src/lib/optimization-intelligence-plane/receipts/m697-training-experience-receipt.json ]; then
  npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/build-m697-experience.ts
  echo "Training experience built; commit protocol + training receipt (freeze), then re-run." >&2
  exit 2
fi
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/run-m697-heldout.ts
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m697-benchmark.ts

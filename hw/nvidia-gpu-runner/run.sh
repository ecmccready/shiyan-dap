#!/usr/bin/env bash
# One-command NVIDIA GPU runner.
#   bash hw/nvidia-gpu-runner/run.sh
# Minimum: Linux, NVIDIA GPU, driver that provides nvidia-smi, CUDA toolkit with nvcc and cuBLAS.
# If no GPU is present the runner prints NOT_AVAILABLE and exits 0.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
OUT_DIR="${SHIYAN_GPU_RECEIPT_DIR:-$ROOT/out}"
mkdir -p "$OUT_DIR"

if ! command -v nvidia-smi >/dev/null 2>&1; then
  python3 - "$OUT_DIR" <<'PY'
import json, hashlib, os, sys, datetime
out_dir = sys.argv[1]
body = {
  "receiptKind": "GPU_NOT_AVAILABLE",
  "evidenceClass": "NO_GPU_IN_ENVIRONMENT",
  "status": "NOT_AVAILABLE",
  "independentValidation": False,
  "hashingShowsIntegrityOnly": True,
  "arms": {
    "BASELINE": "NOT_AVAILABLE",
    "SHIYAN_COLD_START": "NOT_AVAILABLE",
    "SHIYAN_MATERIAL_Z_MEMORY": "NOT_AVAILABLE",
  },
  "note": "nvidia-smi was not found. No GPU timing is reported.",
  "dateIso": datetime.datetime.utcnow().isoformat() + "Z",
}
canonical = json.dumps(body, sort_keys=True, separators=(",", ":"))
body["receiptSha256"] = hashlib.sha256(canonical.encode()).hexdigest()
path = os.path.join(out_dir, "gpu-receipt.json")
with open(path, "w") as fh:
    json.dump(body, fh, indent=2)
    fh.write("\n")
print("NOT_AVAILABLE")
print("receipt", path)
PY
  exit 0
fi

if ! nvidia-smi -L >/dev/null 2>&1; then
  echo "NOT_AVAILABLE"
  echo "nvidia-smi exists but reported no usable device. No GPU timing is reported."
  exit 0
fi

python3 "$ROOT/run_gpu.py" --out-dir "$OUT_DIR"

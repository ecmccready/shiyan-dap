#!/usr/bin/env python3
"""Execute the GPU three-way comparison on a real NVIDIA device.

Arms:
  1. BASELINE: NVIDIA cuBLAS SGEMM
  2. SHIYAN_COLD_START: catalog-order search over distinct Shiyan kernels
  3. SHIYAN_MATERIAL_Z_MEMORY: same catalog and search budget, ranked by GPU-measured memory

CPU-learned memory is not used as GPU-learned memory. If a CPU memory file is supplied,
that arm is labelled CROSS_DEVICE_TRANSFER and reported separately.

Hashing shows integrity, not that the hardware was genuine. An owner-run receipt is
not independent validation.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import random
import shutil
import subprocess
import sys
from datetime import datetime, timezone

ATOL = 1e-3
RTOL = 1e-4
SEARCH_BUDGET_K = 2
CATALOG = ["naive_sgemm", "tiled_t8", "tiled_t16", "tiled_t32"]
BASELINE = "cublas"


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def canonical_sha256(obj: object) -> str:
    payload = json.dumps(obj, sort_keys=True, separators=(",", ":")).encode()
    return hashlib.sha256(payload).hexdigest()


def detect() -> dict:
    q = subprocess.check_output(
        [
            "nvidia-smi",
            "--query-gpu=name,uuid,driver_version,memory.total",
            "--format=csv,noheader",
        ],
        text=True,
    ).strip()
    name, uuid, driver, mem = [x.strip() for x in q.split(",")]
    cuda = "UNAVAILABLE"
    try:
        smi = subprocess.check_output(["nvidia-smi"], text=True)
        for line in smi.splitlines():
            if "CUDA Version" in line:
                cuda = line.split("CUDA Version:")[-1].strip().split()[0]
    except Exception:
        cuda = "UNAVAILABLE"
    cublas = "UNAVAILABLE"
    try:
        nvcc = subprocess.check_output(["nvcc", "--version"], text=True)
        cublas = nvcc.strip().splitlines()[-1]
    except Exception:
        cublas = "UNAVAILABLE"
    return {
        "model": name,
        "uuidSha256": sha256_bytes(uuid.encode()),
        "driverVersion": driver,
        "cudaVersion": cuda,
        "nvccVersionLine": cublas,
        "memoryTotal": mem,
        "uuidPrivacy": "raw UUID is hashed; the raw value is not stored",
    }


def nvml_sample() -> dict:
    try:
        import ctypes

        nvml = ctypes.CDLL("libnvidia-ml.so.1")
        nvml.nvmlInit_v2()
        handle = ctypes.c_void_p()
        nvml.nvmlDeviceGetHandleByIndex_v2(0, ctypes.byref(handle))
        power = ctypes.c_uint()
        mem = ctypes.c_ulonglong()
        rc_p = nvml.nvmlDeviceGetPowerUsage(handle, ctypes.byref(power))
        rc_m = nvml.nvmlDeviceGetMemoryInfo(handle, ctypes.byref(mem))
        nvml.nvmlShutdown()
        return {
            "power": {"status": "MEASURED" if rc_p == 0 else "UNAVAILABLE", "milliwatts": int(power.value) if rc_p == 0 else None},
            "memory": {"status": "UNAVAILABLE" if rc_m != 0 else "MEASURED"},
        }
    except Exception:
        return {
            "power": {"status": "UNAVAILABLE", "milliwatts": None},
            "memory": {"status": "UNAVAILABLE"},
        }


def verify_one(n: int, seed: int, path: str) -> dict:
    import numpy as np

    def fill(salt: int):
        idx = np.arange(n * n, dtype=np.int64)
        vals = ((idx * (17 + salt) + (3 + seed) + salt * 11) % (97 + salt)) / float(97 + salt)
        return vals.astype(np.float32).reshape(n, n)

    ref = fill(0) @ fill(1)
    got = np.fromfile(path, dtype=np.float32).reshape(n, n)
    ok = bool(np.allclose(got, ref, rtol=RTOL, atol=ATOL))
    return {"matched": ok, "maxAbsErr": float(np.max(np.abs(got - ref)))}


def run_kernel(binary: str, strategy: str, n: int, seed: int, out_dir: str) -> dict:
    out_bin = os.path.join(out_dir, f"{strategy}-{n}-{seed}.bin")
    run = subprocess.run([binary, strategy, str(n), str(seed), out_bin], capture_output=True, text=True)
    if run.returncode != 0:
        raise RuntimeError(run.stderr)
    timing = json.loads(run.stdout.strip().splitlines()[-1])
    verified = verify_one(n, seed, out_bin)
    timing["oracleMatched"] = verified["matched"]
    timing["maxAbsErr"] = verified["maxAbsErr"]
    return timing


def median(values: list[float]) -> float:
    s = sorted(values)
    mid = len(s) // 2
    return s[mid] if len(s) % 2 else 0.5 * (s[mid - 1] + s[mid])


def measure_strategy(binary: str, strategy: str, n: int, seed: int, out_dir: str, trials: int = 7) -> dict:
    run_kernel(binary, strategy, n, seed, out_dir)  # warmup
    samples = [run_kernel(binary, strategy, n, seed, out_dir) for _ in range(trials)]
    kernels = [s["kernelMs"] for s in samples]
    return {
        "strategy": strategy,
        "kernelMsMedian": median(kernels),
        "h2dMsMedian": median([s["h2dMs"] for s in samples]),
        "d2hMsMedian": median([s["d2hMs"] for s in samples]),
        "oracleMatched": all(s["oracleMatched"] for s in samples),
        "trials": trials,
    }


def select_arm(binary: str, ranked: list[str], n: int, seed: int, out_dir: str, baseline: dict) -> dict:
    explored = []
    for strategy in ranked[:SEARCH_BUDGET_K]:
        explored.append(measure_strategy(binary, strategy, n, seed, out_dir))
    verified = [e for e in explored if e["oracleMatched"]]
    verified.sort(key=lambda e: e["kernelMsMedian"])
    selected = baseline
    selected_id = BASELINE
    if verified and verified[0]["kernelMsMedian"] < baseline["kernelMsMedian"]:
        selected = verified[0]
        selected_id = verified[0]["strategy"]
    return {
        "explore": ranked[:SEARCH_BUDGET_K],
        "searchBudgetK": SEARCH_BUDGET_K,
        "selectedStrategyId": selected_id,
        "selected": selected,
        "explored": explored,
    }


def write_not_available(out_dir: str, body: dict) -> None:
    body["receiptSha256"] = canonical_sha256({k: v for k, v in body.items() if k != "receiptSha256"})
    path = os.path.join(out_dir, "gpu-receipt.json")
    with open(path, "w") as fh:
        json.dump(body, fh, indent=2)
        fh.write("\n")
    print("NOT_AVAILABLE")
    print("receipt", path)


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--out-dir", required=True)
    args = p.parse_args()
    os.makedirs(args.out_dir, exist_ok=True)

    device = detect()
    nvcc = shutil.which("nvcc")
    if nvcc is None:
        write_not_available(
            args.out_dir,
            {
                "receiptKind": "GPU_TOOLKIT_UNAVAILABLE",
                "evidenceClass": "GPU_DETECTED_TOOLKIT_MISSING",
                "status": "NOT_AVAILABLE",
                "device": device,
                "independentValidation": False,
                "hashingShowsIntegrityOnly": True,
                "arms": {
                    "BASELINE": "NOT_AVAILABLE",
                    "SHIYAN_COLD_START": "NOT_AVAILABLE",
                    "SHIYAN_MATERIAL_Z_MEMORY": "NOT_AVAILABLE",
                },
                "note": "A GPU was detected but nvcc is missing. No GPU timing is reported.",
            },
        )
        return 0

    root = os.path.dirname(os.path.abspath(__file__))
    binary = os.path.join(args.out_dir, "gemm_compare")
    compile = subprocess.run(
        [nvcc, "-O3", os.path.join(root, "gemm_compare.cu"), "-lcublas", "-o", binary],
        capture_output=True,
        text=True,
    )
    if compile.returncode != 0:
        print(compile.stderr)
        return 2

    policy = {
        "catalog": CATALOG,
        "baseline": BASELINE,
        "searchBudgetK": SEARCH_BUDGET_K,
        "coldOrder": CATALOG,
        "tolerance": {"atol": ATOL, "rtol": RTOL, "dtype": "float32"},
    }
    policy_sha = canonical_sha256(policy)

    tune_n, tune_seed = 384, 11
    tune_rows = [measure_strategy(binary, s, tune_n, tune_seed, args.out_dir, trials=3) for s in CATALOG]
    memory = {
        "source": "MEASURED_GPU_TUNING_RUNS",
        "deviceClass": "GPU",
        "priors": [
            {"strategyId": r["strategy"], "medianKernelMs": r["kernelMsMedian"], "oracleMatched": r["oracleMatched"]}
            for r in tune_rows
        ],
        "policySha256": policy_sha,
    }
    memory_sha = canonical_sha256(memory)
    freeze_order = [
        {"step": 1, "event": "POLICY_HASHED", "detail": policy_sha},
        {"step": 2, "event": "GPU_MEMORY_HASHED", "detail": memory_sha},
    ]
    held_seed = random.SystemRandom().randint(1, 1_000_000_000)
    freeze_order.append({"step": 3, "event": "HELD_OUT_SEED_DRAWN", "detail": str(held_seed)})
    held_n = 448 + (held_seed % 65)
    freeze_order.append({"step": 4, "event": "HELD_OUT_WORKLOAD_GENERATED", "detail": f"sgemm-n{held_n}-seed{held_seed}"})

    baseline = measure_strategy(binary, BASELINE, held_n, held_seed, args.out_dir)
    cold = select_arm(binary, CATALOG, held_n, held_seed, args.out_dir, baseline)
    ranked = [p["strategyId"] for p in sorted(memory["priors"], key=lambda p: p["medianKernelMs"])]
    mem = select_arm(binary, ranked, held_n, held_seed, args.out_dir, baseline)
    power = nvml_sample()

    body = {
        "receiptKind": "MEASURED_GPU_HARDWARE",
        "evidenceClass": "OWNER_RUN_GPU_MEASUREMENT",
        "status": "MEASURED",
        "independentValidation": False,
        "ownerRunIsNotIndependentValidation": True,
        "hashingShowsIntegrityOnly": True,
        "device": device,
        "policy": policy,
        "policySha256": policy_sha,
        "gpuLearnedMemory": memory,
        "gpuLearnedMemorySha256": memory_sha,
        "cpuLearnedMemoryOnGpu": "NOT_USED_IN_THIS_RUN",
        "crossDeviceTransfer": False,
        "freezeOrder": freeze_order,
        "heldOut": {"n": held_n, "seed": held_seed, "dtype": "float32"},
        "arms": {
            "BASELINE": {"library": "cuBLAS cublasSgemm", **baseline},
            "SHIYAN_COLD_START": cold,
            "SHIYAN_MATERIAL_Z_MEMORY": mem,
        },
        "power": power,
        "tolerance": policy["tolerance"],
        "dateIso": datetime.now(timezone.utc).isoformat(),
        "note": "Hashing shows integrity, not that the hardware was genuine. This owner-run receipt is not independent validation.",
    }
    body["receiptSha256"] = canonical_sha256({k: v for k, v in body.items() if k != "receiptSha256"})
    path = os.path.join(args.out_dir, "gpu-receipt.json")
    with open(path, "w") as fh:
        json.dump(body, fh, indent=2)
        fh.write("\n")
    print("MEASURED")
    print("receipt", path)
    return 0


if __name__ == "__main__":
    sys.exit(main())

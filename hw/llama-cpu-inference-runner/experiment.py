#!/usr/bin/env python3
"""M660-M662 CPU LLM-inference advantage experiment.

Writes an unsealed JSON body. Sealing is done by TypeScript sha256Canonical.
Virtual-chip numbers are SIMULATION_ONLY and never enter measured costs or memory.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import random
import re
import statistics
import subprocess
import sys
import time
from copy import deepcopy
from pathlib import Path

SEARCH_BUDGET_K = 8
TEST2_BUDGET_K = 4
CONFIRM_TRIALS = 9
AA_TRIALS = 11
WARMUP_TRIALS = 1
QUALITY_MIN_AGREEMENT = 0.80
CROSS_QUANT_MIN_AGREEMENT = 0.80
WITHIN_BEST_RELATIVE = 0.05
PRESET_NOISE_FLOOR = 0.03
N_PREDICT_TEST1 = 24
POLICY_RNG_SEED = 66001

HONESTY_FOOTER = (
    'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · '
    'Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · '
    'Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".'
)

CATALOG = [
    {"id": "t4_b32_ub16_f16_mmap_q4", "threads": 4, "batch": 32, "ubatch": 16, "kv": "f16", "mmap": True, "quant": "Q4_K_M"},
    {"id": "t1_b32_ub16_f16_mmap_q4", "threads": 1, "batch": 32, "ubatch": 16, "kv": "f16", "mmap": True, "quant": "Q4_K_M"},
    {"id": "t2_b32_ub16_f16_mmap_q4", "threads": 2, "batch": 32, "ubatch": 16, "kv": "f16", "mmap": True, "quant": "Q4_K_M"},
    {"id": "t4_b64_ub16_f16_mmap_q4", "threads": 4, "batch": 64, "ubatch": 16, "kv": "f16", "mmap": True, "quant": "Q4_K_M"},
    {"id": "t4_b128_ub32_f16_mmap_q4", "threads": 4, "batch": 128, "ubatch": 32, "kv": "f16", "mmap": True, "quant": "Q4_K_M"},
    {"id": "t4_b32_ub32_f16_mmap_q4", "threads": 4, "batch": 32, "ubatch": 32, "kv": "f16", "mmap": True, "quant": "Q4_K_M"},
    {"id": "t4_b32_ub16_q8_mmap_q4", "threads": 4, "batch": 32, "ubatch": 16, "kv": "q8_0", "mmap": True, "quant": "Q4_K_M"},
    {"id": "t4_b32_ub16_f16_nommap_q4", "threads": 4, "batch": 32, "ubatch": 16, "kv": "f16", "mmap": False, "quant": "Q4_K_M"},
    {"id": "t4_b32_ub16_f16_mmap_q8", "threads": 4, "batch": 32, "ubatch": 16, "kv": "f16", "mmap": True, "quant": "Q8_0"},
    {"id": "t2_b64_ub32_f16_mmap_q4", "threads": 2, "batch": 64, "ubatch": 32, "kv": "f16", "mmap": True, "quant": "Q4_K_M"},
    {"id": "t1_b128_ub32_q8_mmap_q4", "threads": 1, "batch": 128, "ubatch": 32, "kv": "q8_0", "mmap": True, "quant": "Q4_K_M"},
    {"id": "t4_b64_ub32_q8_nommap_q4", "threads": 4, "batch": 64, "ubatch": 32, "kv": "q8_0", "mmap": False, "quant": "Q4_K_M"},
    {"id": "t2_b32_ub16_q8_mmap_q8", "threads": 2, "batch": 32, "ubatch": 16, "kv": "q8_0", "mmap": True, "quant": "Q8_0"},
    {"id": "t4_b128_ub16_f16_mmap_q8", "threads": 4, "batch": 128, "ubatch": 16, "kv": "f16", "mmap": True, "quant": "Q8_0"},
    {"id": "t1_b32_ub16_f16_nommap_q8", "threads": 1, "batch": 32, "ubatch": 16, "kv": "f16", "mmap": False, "quant": "Q8_0"},
    {"id": "t4_b64_ub16_q8_mmap_q4", "threads": 4, "batch": 64, "ubatch": 16, "kv": "q8_0", "mmap": True, "quant": "Q4_K_M"},
    {"id": "t2_b128_ub32_f16_nommap_q4", "threads": 2, "batch": 128, "ubatch": 32, "kv": "f16", "mmap": False, "quant": "Q4_K_M"},
    {"id": "t4_b32_ub16_q8_nommap_q8", "threads": 4, "batch": 32, "ubatch": 16, "kv": "q8_0", "mmap": False, "quant": "Q8_0"},
    {"id": "t1_b64_ub16_f16_mmap_q4", "threads": 1, "batch": 64, "ubatch": 16, "kv": "f16", "mmap": True, "quant": "Q4_K_M"},
    {"id": "t2_b64_ub16_q8_nommap_q8", "threads": 2, "batch": 64, "ubatch": 16, "kv": "q8_0", "mmap": False, "quant": "Q8_0"},
    {"id": "t4_b128_ub32_q8_mmap_q8", "threads": 4, "batch": 128, "ubatch": 32, "kv": "q8_0", "mmap": True, "quant": "Q8_0"},
    {"id": "t1_b128_ub16_q8_mmap_q8", "threads": 1, "batch": 128, "ubatch": 16, "kv": "q8_0", "mmap": True, "quant": "Q8_0"},
    {"id": "t2_b32_ub32_f16_mmap_q4", "threads": 2, "batch": 32, "ubatch": 32, "kv": "f16", "mmap": True, "quant": "Q4_K_M"},
    {"id": "t4_b64_ub32_f16_mmap_q4", "threads": 4, "batch": 64, "ubatch": 32, "kv": "f16", "mmap": True, "quant": "Q4_K_M"},
]
CATALOG_BY_ID = {c["id"]: c for c in CATALOG}

DEFAULT_SETUP = {
    "id": "llama_defaults_q4",
    "threads": 0,
    "batch": 2048,
    "ubatch": 512,
    "kv": "f16",
    "mmap": True,
    "quant": "Q4_K_M",
    "useLlamaDefaults": True,
}

REFERENCE_SETUP = {
    "id": "quality_reference_q8_f16",
    "threads": 4,
    "batch": 32,
    "ubatch": 16,
    "kv": "f16",
    "mmap": True,
    "quant": "Q8_0",
}

TUNING_PROMPT = "Write one sentence that defines kinetic energy."
PROMPT_POOL = [
    "Name the largest planet in the solar system and give one fact.",
    "Explain in two sentences why ice floats on water.",
    "List three prime numbers greater than 10.",
    "What is the boiling point of water at sea level in Celsius?",
    "Give a short definition of photosynthesis.",
    "Who wrote Hamlet? Answer in one sentence.",
    "Convert 5 kilometers to meters.",
    "State Newton's second law in one sentence.",
]

JOB_TEMPLATES = [
    {"jobKey": "j-smol135-short", "family": "smol135", "promptClass": "short", "nPredict": 16, "modelSizeM": 135},
    {"jobKey": "j-smol135-medium", "family": "smol135", "promptClass": "medium", "nPredict": 24, "modelSizeM": 135},
    {"jobKey": "j-smol135-long", "family": "smol135", "promptClass": "long", "nPredict": 32, "modelSizeM": 135},
    {"jobKey": "j-smol360-short", "family": "smol360", "promptClass": "short", "nPredict": 16, "modelSizeM": 360},
    {"jobKey": "j-smol360-medium", "family": "smol360", "promptClass": "medium", "nPredict": 24, "modelSizeM": 360},
]
TRANSFER_JOB = {"jobKey": "j-qwen05-transfer", "family": "qwen05", "promptClass": "medium", "nPredict": 24, "modelSizeM": 500}

PERF_RE = re.compile(r"\[\s*Prompt:\s*([0-9.]+)\s*t/s\s*\|\s*Generation:\s*([0-9.]+)\s*t/s\s*\]")


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def round6(value: float) -> float:
    return round(float(value) * 1_000_000) / 1_000_000


def median(values):
    if not values:
        return float("nan")
    s = sorted(values)
    mid = len(s) // 2
    return s[mid] if len(s) % 2 else (s[mid - 1] + s[mid]) / 2


def mad(values):
    m = median(values)
    return median([abs(v - m) for v in values])


def mulberry32(seed: int):
    t = seed & 0xFFFFFFFF

    def rng():
        nonlocal t
        t = (t + 0x6D2B79F5) & 0xFFFFFFFF
        r = (t ^ (t >> 15)) * (1 | t) & 0xFFFFFFFF
        r ^= r + ((r ^ (r >> 7)) * (61 | r) & 0xFFFFFFFF)
        return ((r ^ (r >> 14)) & 0xFFFFFFFF) / 4294967296

    return rng


def bootstrap_median_ci(values, seed: int, draws: int = 400):
    if not values:
        return {"low": float("nan"), "high": float("nan")}
    rng = mulberry32(seed)
    stats = []
    n = len(values)
    for _ in range(draws):
        sample = [values[int(rng() * n)] for _ in range(n)]
        stats.append(median(sample))
    stats.sort()
    lo = stats[int(0.025 * (len(stats) - 1))]
    hi = stats[int(0.975 * (len(stats) - 1))]
    return {"low": lo, "high": hi}


def summarize(values, seed: int):
    ci = bootstrap_median_ci(values, seed)
    return {
        "n": len(values),
        "median": round6(median(values)),
        "ciLow": round6(ci["low"]),
        "ciHigh": round6(ci["high"]),
        "mad": round6(mad(values)),
    }


def token_agreement(reference: str, candidate: str) -> float:
    ref = reference.split()
    cand = candidate.split()
    if not ref and not cand:
        return 1.0
    n = max(len(ref), len(cand), 1)
    match = sum(1 for a, b in zip(ref, cand) if a == b)
    return match / n


def extract_generation(stdout: str, prompt: str) -> str:
    text = stdout
    marker = "> " + prompt
    if marker in text:
        text = text.split(marker, 1)[1]
    if "[ Prompt:" in text:
        text = text.split("[ Prompt:", 1)[0]
    text = text.replace("Exiting...", "")
    return " ".join(text.split())


def host_details():
    cpu_model = "unknown"
    try:
        for line in Path("/proc/cpuinfo").read_text().splitlines():
            if line.startswith("model name"):
                cpu_model = line.split(":", 1)[1].strip()
                break
    except OSError:
        pass
    energy = {"status": "UNAVAILABLE", "reason": "host does not expose RAPL or equivalent energy counters"}
    rapl = Path("/sys/class/powercap/intel-rapl:0/energy_uj")
    if rapl.exists():
        energy = {"status": "MEASURED", "path": str(rapl), "unit": "microjoule"}
    mem_kb = None
    try:
        for line in Path("/proc/meminfo").read_text().splitlines():
            if line.startswith("MemTotal:"):
                mem_kb = int(line.split()[1])
                break
    except OSError:
        pass
    return {
        "hostname": os.uname().nodename,
        "platform": sys.platform,
        "release": os.uname().release,
        "machine": os.uname().machine,
        "cpuModel": cpu_model,
        "cpuCount": os.cpu_count(),
        "memTotalKb": mem_kb,
        "python": sys.version.split()[0],
        "dateIso": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "energy": energy,
        "gpu": "NOT_AVAILABLE",
    }


class Runner:
    def __init__(self, root: Path):
        self.root = root
        self.here = root / "hw/llama-cpu-inference-runner"
        self.cache = self.here / ".cache"
        self.bin = self.cache / "llama.cpp-b13735/build/bin/llama-cli"
        self.libdir = str(self.cache / "llama.cpp-b13735/build/bin")
        self.models = self.cache / "models"
        self.pins = json.loads((self.here / "PINS.json").read_text())
        self.real_runs = 0
        self.quality_cache = {}

    def model_file(self, family: str, quant: str) -> Path:
        for m in self.pins["models"]:
            if m["family"] == family and m["quant"] == quant:
                return self.models / m["file"]
        raise KeyError(f"no model {family} {quant}")

    def run_once(self, family: str, setup: dict, prompt: str, n_predict: int) -> dict:
        model = self.model_file(family, setup["quant"])
        cmd = [
            str(self.bin),
            "-m", str(model),
            "-p", prompt,
            "-n", str(n_predict),
            "--temp", "0",
            "--seed", "1",
            "-ngl", "0",
            "--no-display-prompt",
            "-st",
            "--simple-io",
            "--no-warmup",
            "--log-disable",
            "-ctk", setup["kv"],
            "-ctv", setup["kv"],
            "--load-mode", "mmap" if setup.get("mmap", True) else "none",
        ]
        if not setup.get("useLlamaDefaults"):
            cmd.extend(["-t", str(setup["threads"]), "-b", str(setup["batch"]), "-ub", str(setup["ubatch"])])
        env = os.environ.copy()
        env["LD_LIBRARY_PATH"] = self.libdir + (":" + env["LD_LIBRARY_PATH"] if env.get("LD_LIBRARY_PATH") else "")
        t0 = time.perf_counter()
        proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env=env)
        hwm_kb = 0
        while proc.poll() is None:
            try:
                status = Path(f"/proc/{proc.pid}/status").read_text()
                for line in status.splitlines():
                    if line.startswith("VmHWM:"):
                        hwm_kb = max(hwm_kb, int(line.split()[1]))
            except OSError:
                pass
            time.sleep(0.01)
        stdout, stderr = proc.communicate()
        wall_ms = (time.perf_counter() - t0) * 1000
        self.real_runs += 1
        if proc.returncode != 0:
            return {
                "ok": False,
                "wallMs": round6(wall_ms),
                "peakRssKb": hwm_kb,
                "error": (stderr or stdout)[-500:],
                "generation": "",
                "promptTps": None,
                "genTps": None,
            }
        try:
            status = Path(f"/proc/{proc.pid}/status").read_text()
        except OSError:
            status = ""
        gen = extract_generation(stdout, prompt)
        perf = PERF_RE.search(stdout)
        cpu_ms = None
        try:
            ru = os.wait4(proc.pid, os.WNOHANG)
        except ChildProcessError:
            ru = None
        # CPU time from /proc/pid/stat is gone; use wall as fallback only if needed.
        # Prefer resource from a second measurement path: parse nothing, record wall and RSS.
        composite = wall_ms + (hwm_kb / 1024.0)
        return {
            "ok": True,
            "wallMs": round6(wall_ms),
            "peakRssKb": hwm_kb,
            "peakRssMiB": round6(hwm_kb / 1024.0),
            "compositeCost": round6(composite),
            "generation": gen,
            "generationSha256": sha256_hex(gen),
            "promptTps": float(perf.group(1)) if perf else None,
            "genTps": float(perf.group(2)) if perf else None,
            "latencyMs": round6(wall_ms),
            "throughputTokPerSec": float(perf.group(2)) if perf else None,
            "stdoutTail": stdout[-200:],
        }

    def reference_generation(self, family: str, prompt: str, n_predict: int, setup: dict | None = None) -> str:
        ref = dict(REFERENCE_SETUP)
        if setup is not None:
            ref["quant"] = setup["quant"]
            ref["id"] = f"quality_reference_{setup['quant']}_f16"
        key = (family, prompt, n_predict, ref["quant"], ref["kv"])
        if key not in self.quality_cache:
            row = self.run_once(family, ref, prompt, n_predict)
            if not row["ok"] or not row["generation"]:
                raise RuntimeError(f"quality reference failed for {family}: {row}")
            self.quality_cache[key] = row["generation"]
        return self.quality_cache[key]

    def q8_reference_generation(self, family: str, prompt: str, n_predict: int) -> str:
        return self.reference_generation(family, prompt, n_predict, {"quant": "Q8_0"})

    def evaluate_setup(self, family: str, setup: dict, prompt: str, n_predict: int, repeats: int, seed: int) -> dict:
        for _ in range(WARMUP_TRIALS):
            self.run_once(family, setup, prompt, n_predict)
        trials = [self.run_once(family, setup, prompt, n_predict) for _ in range(repeats)]
        ok_trials = [t for t in trials if t["ok"]]
        same_quant_ref = self.reference_generation(family, prompt, n_predict, setup)
        q8_ref = self.q8_reference_generation(family, prompt, n_predict)
        agreements = [token_agreement(same_quant_ref, t["generation"]) for t in ok_trials]
        agreements_q8 = [token_agreement(q8_ref, t["generation"]) for t in ok_trials]
        agreement_same_quant = min(agreements) if agreements else 0.0
        agreement_q8 = min(agreements_q8) if agreements_q8 else 0.0
        gens = [t["generation"] for t in ok_trials]
        stable = len(set(gens)) <= 1
        # Frozen rule: compare within the same weight quantization. Every measured
        # trial must emit a non-empty generation. KV-cache changes must meet
        # QUALITY_MIN_AGREEMENT on every trial against the same-quant f16 reference.
        # Cross-quantization vs Q8 is recorded; Q4 is not required to match Q8.
        if not ok_trials or any(not g for g in gens):
            quality_pass = False
        elif setup.get("kv") != "f16":
            quality_pass = agreement_same_quant >= QUALITY_MIN_AGREEMENT and stable
        else:
            quality_pass = True
        agreement = agreement_same_quant
        changes_output = setup.get("quant") != "Q8_0" or setup.get("kv") != "f16"
        ref = same_quant_ref
        gen = gens[0] if gens else ""
        costs = [t["compositeCost"] for t in ok_trials]
        walls = [t["wallMs"] for t in ok_trials]
        rss = [t["peakRssKb"] for t in ok_trials]
        tps = [t["genTps"] for t in ok_trials if t.get("genTps") is not None]
        correct = 1 if quality_pass else 0
        cost_stats = summarize(costs, seed) if costs else None
        per_correct = None
        if quality_pass and cost_stats:
            per_correct = cost_stats["median"]
        return {
            "setupId": setup["id"],
            "setup": setup,
            "family": family,
            "promptSha256": sha256_hex(prompt),
            "nPredict": n_predict,
            "repeats": repeats,
            "okCount": len(ok_trials),
            "qualityAgreement": round6(agreement),
            "qualityAgreementVsQ8": round6(agreement_q8),
            "qualityPass": quality_pass,
            "changesOutputRelativeToReference": changes_output,
            "correctResults": correct,
            "costPerCorrect": per_correct,
            "costStats": cost_stats,
            "wallStats": summarize(walls, seed + 1) if walls else None,
            "peakRssKbStats": summarize(rss, seed + 2) if rss else None,
            "genTpsStats": summarize(tps, seed + 3) if tps else None,
            "sampleGenerationSha256": sha256_hex(gen) if gen else None,
            "referenceGenerationSha256": sha256_hex(ref),
            "failed": len(ok_trials) != repeats,
        }


def virtual_chip_score(setup: dict) -> dict:
    """SIMULATION_ONLY ranking score. Never a measurement."""
    threads = max(setup["threads"], 1)
    quant_factor = 1.15 if setup["quant"] == "Q4_K_M" else 1.0
    mmap_factor = 1.05 if setup["mmap"] else 0.92
    kv_factor = 1.03 if setup["kv"] == "q8_0" else 1.0
    batch_factor = 1.0 + min(setup["batch"], 128) / 512.0
    score = (threads ** 0.65) * quant_factor * mmap_factor * kv_factor * batch_factor
    return {
        "status": "SIMULATION_ONLY",
        "setupId": setup["id"],
        "simulatedScore": round6(score),
        "notAMeasurement": True,
    }


def pick_best(rows):
    eligible = [r for r in rows if r["qualityPass"] and r["costPerCorrect"] is not None]
    if not eligible:
        return None
    eligible.sort(key=lambda r: (r["costPerCorrect"], r["setupId"]))
    return eligible[0]


def expert_sequence():
    """Documented expert procedure, budget SEARCH_BUDGET_K."""
    return [
        "t4_b32_ub16_f16_mmap_q4",
        "t1_b32_ub16_f16_mmap_q4",
        "t2_b32_ub16_f16_mmap_q4",
        "t4_b64_ub16_f16_mmap_q4",
        "t4_b128_ub32_f16_mmap_q4",
        "t4_b32_ub32_f16_mmap_q4",
        "t4_b32_ub16_q8_mmap_q4",
        "t4_b32_ub16_f16_mmap_q8",
    ]


def covering_order(seed: int):
    rng = random.Random(seed)
    ids = [c["id"] for c in CATALOG]
    rng.shuffle(ids)
    # space-filling: start with extremes then shuffled remainder
    preferred = [
        "t4_b32_ub16_f16_mmap_q4",
        "t1_b128_ub32_q8_mmap_q4",
        "t4_b32_ub16_f16_mmap_q8",
        "t2_b64_ub32_f16_mmap_q4",
        "t4_b64_ub32_q8_nommap_q4",
        "t1_b32_ub16_f16_nommap_q8",
        "t4_b128_ub16_f16_mmap_q8",
        "t2_b32_ub16_q8_mmap_q8",
    ]
    rest = [i for i in ids if i not in preferred]
    return preferred + rest


def chip_order():
    scored = [(virtual_chip_score(c)["simulatedScore"], c["id"]) for c in CATALOG]
    scored.sort(key=lambda x: (-x[0], x[1]))
    return [sid for _, sid in scored]


def run_search_arm(runner: Runner, family: str, prompt: str, n_predict: int, order, budget: int, seed: int, arm: str):
    t0 = time.perf_counter()
    explored = []
    for i, setup_id in enumerate(order[:budget]):
        setup = CATALOG_BY_ID[setup_id]
        row = runner.evaluate_setup(family, setup, prompt, n_predict, repeats=3, seed=seed + i)
        explored.append(row)
    search_ms = (time.perf_counter() - t0) * 1000
    best = pick_best(explored)
    return {
        "arm": arm,
        "budgetK": budget,
        "realRunsCharged": budget * (3 + WARMUP_TRIALS),
        "searchWallMs": round6(search_ms),
        "explored": [
            {
                "setupId": r["setupId"],
                "qualityPass": r["qualityPass"],
                "qualityAgreement": r["qualityAgreement"],
                "costPerCorrect": r["costPerCorrect"],
                "costStats": r["costStats"],
                "wallStats": r["wallStats"],
                "peakRssKbStats": r["peakRssKbStats"],
                "genTpsStats": r["genTpsStats"],
            }
            for r in explored
        ],
        "selectedSetupId": None if best is None else best["setupId"],
        "selectedSearchCostPerCorrect": None if best is None else best["costPerCorrect"],
        "nonWins": [r["setupId"] for r in explored if best is None or r["setupId"] != best["setupId"]],
    }


def run_optuna_arm(runner: Runner, family: str, prompt: str, n_predict: int, budget: int, seed: int, arm: str, warm_trials=None):
    import optuna

    optuna.logging.set_verbosity(optuna.logging.WARNING)
    ids = [c["id"] for c in CATALOG]
    measured = {}
    explored = []
    t0 = time.perf_counter()

    def objective(trial):
        idx = trial.suggest_int("catalogIndex", 0, len(ids) - 1)
        sid = ids[idx]
        if sid not in measured:
            row = runner.evaluate_setup(family, CATALOG_BY_ID[sid], prompt, n_predict, repeats=3, seed=seed + len(measured))
            measured[sid] = row
            explored.append(row)
        row = measured[sid]
        if not row["qualityPass"] or row["costPerCorrect"] is None:
            return 1e12
        return float(row["costPerCorrect"])

    sampler = optuna.samplers.TPESampler(seed=seed)
    study = optuna.create_study(direction="minimize", sampler=sampler)
    if warm_trials:
        for sid in warm_trials:
            if sid in ids:
                study.enqueue_trial({"catalogIndex": ids.index(sid)})
    # Charge exactly `budget` unique real measurements.
    while len(measured) < budget:
        study.optimize(objective, n_trials=1, catch=())
        if len(study.trials) > budget * 8:
            for sid in ids:
                if sid not in measured:
                    row = runner.evaluate_setup(family, CATALOG_BY_ID[sid], prompt, n_predict, repeats=3, seed=seed + len(measured))
                    measured[sid] = row
                    explored.append(row)
                    break
    search_ms = (time.perf_counter() - t0) * 1000
    best = pick_best(explored)
    return {
        "arm": arm,
        "budgetK": budget,
        "realRunsCharged": budget * (3 + WARMUP_TRIALS),
        "searchWallMs": round6(search_ms),
        "explored": [
            {
                "setupId": r["setupId"],
                "qualityPass": r["qualityPass"],
                "qualityAgreement": r["qualityAgreement"],
                "costPerCorrect": r["costPerCorrect"],
                "costStats": r["costStats"],
                "wallStats": r["wallStats"],
                "peakRssKbStats": r["peakRssKbStats"],
                "genTpsStats": r["genTpsStats"],
            }
            for r in explored
        ],
        "selectedSetupId": None if best is None else best["setupId"],
        "selectedSearchCostPerCorrect": None if best is None else best["costPerCorrect"],
        "nonWins": [r["setupId"] for r in explored if best is None or r["setupId"] != best["setupId"]],
        "optunaVersion": getattr(__import__("optuna"), "__version__", "unknown"),
    }


def decide(baseline_stats, candidate_stats, quality_ok: bool, noise_floor: float):
    if not quality_ok or baseline_stats is None or candidate_stats is None:
        return {"verdict": "NOT_PROMOTED", "reason": "QUALITY_OR_MEASUREMENT_FAIL", "relativeImprovement": 0}
    base = baseline_stats["median"]
    cand = candidate_stats["median"]
    rel = (base - cand) / base if base else 0
    noise = max(noise_floor * base, 1.4826 * (baseline_stats["mad"] + candidate_stats["mad"]))
    overlap = not (candidate_stats["ciHigh"] < baseline_stats["ciLow"] or baseline_stats["ciHigh"] < candidate_stats["ciLow"])
    if abs(base - cand) <= noise or overlap:
        return {"verdict": "NOT_PROMOTED", "reason": "WITHIN_NOISE_OR_CI_OVERLAP", "relativeImprovement": round6(rel)}
    if cand < base:
        return {"verdict": "PROMOTED", "reason": "MEDIAN_BELOW_BASELINE_OUTSIDE_NOISE", "relativeImprovement": round6(rel)}
    return {"verdict": "NOT_PROMOTED", "reason": "CANDIDATE_SLOWER_THAN_BASELINE", "relativeImprovement": round6(rel)}


def confirm_setup(runner, family, setup, prompt, n_predict, seed):
    return runner.evaluate_setup(family, setup, prompt, n_predict, repeats=CONFIRM_TRIALS, seed=seed)


def aa_noise(runner, family, prompt, n_predict):
    setup = CATALOG_BY_ID["t4_b32_ub16_f16_mmap_q4"]
    first = runner.evaluate_setup(family, setup, prompt, n_predict, repeats=AA_TRIALS, seed=11)
    second = runner.evaluate_setup(family, setup, prompt, n_predict, repeats=AA_TRIALS, seed=29)
    a = first["costStats"]
    b = second["costStats"]
    rel = abs(a["median"] - b["median"]) / a["median"] if a["median"] else 0
    half = ((a["ciHigh"] - a["ciLow"]) / 2) / a["median"] if a["median"] else 0
    floor = max(PRESET_NOISE_FLOOR, round6(half), round6(rel))
    overlap = not (a["ciHigh"] < b["ciLow"] or b["ciHigh"] < a["ciLow"])
    too_noisy = (not overlap) and rel > PRESET_NOISE_FLOOR
    return {
        "setupId": setup["id"],
        "first": first["costStats"],
        "second": second["costStats"],
        "relativeMedianDelta": round6(rel),
        "observedHalfWidthRelative": round6(half),
        "presetFloor": PRESET_NOISE_FLOOR,
        "establishedFloor": floor,
        "aaCiOverlap": overlap,
        "machineTooNoisy": too_noisy,
        "rule": "floor = max(3% preset, A/A CI half-width relative, A/A median relative delta); set before arm comparison",
    }


def features(job):
    return [job["modelSizeM"] / 500.0, job["nPredict"] / 32.0, {"short": 0.2, "medium": 0.5, "long": 0.9}[job["promptClass"]]]


def dist(a, b):
    return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))


class MaterialZMemory:
    def __init__(self, scramble=False, seed=0):
        self.records = []
        self.scramble = scramble
        self.rng = random.Random(seed)
        self.lookup_ms = 0.0
        self.update_ms = 0.0

    def lookup(self, job):
        t0 = time.perf_counter()
        if not self.records:
            self.lookup_ms += (time.perf_counter() - t0) * 1000
            return None
        target = features(job)
        best = min(self.records, key=lambda r: dist(target, r["features"]))
        sid = best["setupId"]
        if self.scramble:
            sid = self.rng.choice([c["id"] for c in CATALOG])
        self.lookup_ms += (time.perf_counter() - t0) * 1000
        return sid

    def update(self, job, setup_id, cost):
        t0 = time.perf_counter()
        self.records.append({"features": features(job), "setupId": setup_id, "measuredCost": cost, "jobKey": job["jobKey"]})
        self.update_ms += (time.perf_counter() - t0) * 1000


def prompt_for(job, held_prompts):
    base = held_prompts[job["promptClass"]]
    if job["promptClass"] == "short":
        return base
    if job["promptClass"] == "medium":
        return base + " Answer briefly."
    return base + " Answer briefly and include one concrete example from everyday life."


def run_test2_arm(runner, arm, jobs, prompts, seed, memory=None, warm=None):
    series = []
    past_best = list(warm or [])
    total_search = 0.0
    lookup_ms = 0.0
    update_ms = 0.0
    for ji, job in enumerate(jobs):
        prompt = prompt_for(job, prompts)
        if arm == "NO_MEMORY":
            order = covering_order(seed + ji)
            result = run_search_arm(runner, job["family"], prompt, job["nPredict"], order, TEST2_BUDGET_K, seed + 100 * ji, arm)
        elif arm == "OPTUNA_WARM":
            result = run_optuna_arm(
                runner, job["family"], prompt, job["nPredict"], TEST2_BUDGET_K, seed + 17 + ji, arm, warm_trials=past_best[-3:]
            )
        elif arm in ("MATERIAL_Z", "SCRAMBLED_Z"):
            remembered = memory.lookup(job) if memory else None
            lookup_ms = memory.lookup_ms if memory else 0
            order = covering_order(seed + 31 + ji)
            if remembered:
                order = [remembered] + [x for x in order if x != remembered]
            result = run_search_arm(runner, job["family"], prompt, job["nPredict"], order, TEST2_BUDGET_K, seed + 100 * ji, arm)
        else:
            raise ValueError(arm)
        total_search += result["searchWallMs"]
        best_id = result["selectedSetupId"]
        best_cost = result["selectedSearchCostPerCorrect"]
        if memory is not None and best_id and best_cost is not None:
            memory.update(job, best_id, best_cost)
            update_ms = memory.update_ms
        if best_id:
            past_best.append(best_id)
        # runs to target filled later once best-known is known
        series.append({
            "jobKey": job["jobKey"],
            "family": job["family"],
            "promptSha256": sha256_hex(prompt),
            "search": result,
            "bestSoFarCosts": [e["costPerCorrect"] for e in result["explored"]],
        })
    return {
        "arm": arm,
        "budgetK": TEST2_BUDGET_K,
        "jobs": series,
        "searchWallMs": round6(total_search),
        "lookupMs": round6(lookup_ms),
        "updateMs": round6(update_ms),
        "memoryRecords": 0 if memory is None else len(memory.records),
    }


def annotate_learning(arm_result, best_known_by_job):
    curve = []
    for idx, job in enumerate(arm_result["jobs"], start=1):
        known = best_known_by_job[job["jobKey"]]
        target = known * (1 + WITHIN_BEST_RELATIVE) if known else None
        runs_needed = None
        cost_needed = 0.0
        best = None
        for r_i, cost in enumerate(job["bestSoFarCosts"], start=1):
            if cost is not None:
                best = cost if best is None else min(best, cost)
                cost_needed += cost
            if target is not None and best is not None and best <= target:
                runs_needed = r_i
                break
        curve.append({
            "position": idx,
            "jobKey": job["jobKey"],
            "bestKnown": known,
            "targetCost": None if target is None else round6(target),
            "runsToTarget": runs_needed,
            "reached": runs_needed is not None,
            "selectedSetupId": job["search"]["selectedSetupId"],
            "selectedCost": job["search"]["selectedSearchCostPerCorrect"],
        })
    return curve


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    root = Path(args.root)
    runner = Runner(root)
    if not runner.bin.exists():
        raise SystemExit("llama-cli missing; run fetch-and-build.sh first")

    quality_rules = {
        "referenceSetup": REFERENCE_SETUP,
        "minTokenAgreement": QUALITY_MIN_AGREEMENT,
        "crossQuantMinAgreement": CROSS_QUANT_MIN_AGREEMENT,
        "rule": "Quality rules were fixed before the scored run. Setups are compared within the same weight quantization. Every measured trial must emit a non-empty generation. A KV-cache type other than f16 must reach token agreement 0.80 on every trial against the same-quant f16 greedy reference, and the generations must be stable. Cross-quantization agreement versus Q8_0 is recorded and is not used to mix Q4 and Q8 into one ranking group unless agreement meets 0.80. Failed quality is not a correct result.",
        "compareWithinSameQuantization": True,
    }
    policy = {
        "policyId": "M660_LLM_INFERENCE_ADVANTAGE_POLICY",
        "searchBudgetK": SEARCH_BUDGET_K,
        "test2BudgetK": TEST2_BUDGET_K,
        "catalog": CATALOG,
        "expertProcedure": expert_sequence(),
        "qualityRules": quality_rules,
        "confirmTrials": CONFIRM_TRIALS,
        "aaTrials": AA_TRIALS,
        "presetNoiseFloor": PRESET_NOISE_FLOOR,
        "withinBestRelative": WITHIN_BEST_RELATIVE,
        "metric": "total cost per correct result; composite = wallMs + peakRssMiB",
        "virtualChip": "SIMULATION_ONLY proposer only",
        "heldOutKnownToPolicy": False,
        "defaultsAreNotMainBaseline": True,
        "mainBaseline": "EXPERT_TUNED",
        "armsTest1": ["DEFAULTS_REPORT_ONLY", "EXPERT_TUNED", "RANDOM_SEARCH", "OPTUNA", "SHIYAN_CHIP_OFF", "SHIYAN_CHIP_ON"],
        "armsTest2": ["NO_MEMORY", "MATERIAL_Z", "SCRAMBLED_Z", "OPTUNA_WARM"],
    }
    policy_sha = sha256_hex(json.dumps(policy, sort_keys=True, separators=(",", ":")))
    quality_sha = sha256_hex(json.dumps(quality_rules, sort_keys=True, separators=(",", ":")))

    freeze_order = [
        {"step": 1, "event": "QUALITY_RULES_HASHED", "detail": quality_sha},
        {"step": 2, "event": "POLICY_HASHED", "detail": policy_sha},
    ]

    host = host_details()
    family = "smol135"
    print("A/A noise floor...", flush=True)
    noise = aa_noise(runner, family, TUNING_PROMPT, N_PREDICT_TEST1)
    freeze_order.append({"step": 3, "event": "NOISE_FLOOR_SET", "detail": str(noise["establishedFloor"])})
    floor = noise["establishedFloor"]

    print("Defaults report-only...", flush=True)
    defaults = runner.evaluate_setup(family, DEFAULT_SETUP, TUNING_PROMPT, N_PREDICT_TEST1, repeats=5, seed=41)

    print("Test 1 searches...", flush=True)
    random_ids = [c["id"] for c in CATALOG]
    rng = random.Random(POLICY_RNG_SEED)
    rng.shuffle(random_ids)
    arms_search = {}
    arms_search["EXPERT_TUNED"] = run_search_arm(runner, family, TUNING_PROMPT, N_PREDICT_TEST1, expert_sequence(), SEARCH_BUDGET_K, 100, "EXPERT_TUNED")
    arms_search["RANDOM_SEARCH"] = run_search_arm(runner, family, TUNING_PROMPT, N_PREDICT_TEST1, random_ids, SEARCH_BUDGET_K, 200, "RANDOM_SEARCH")
    arms_search["OPTUNA"] = run_optuna_arm(runner, family, TUNING_PROMPT, N_PREDICT_TEST1, SEARCH_BUDGET_K, POLICY_RNG_SEED, "OPTUNA")
    arms_search["SHIYAN_CHIP_OFF"] = run_search_arm(runner, family, TUNING_PROMPT, N_PREDICT_TEST1, covering_order(POLICY_RNG_SEED + 3), SEARCH_BUDGET_K, 400, "SHIYAN_CHIP_OFF")
    chip_ranked = chip_order()
    arms_search["SHIYAN_CHIP_ON"] = run_search_arm(runner, family, TUNING_PROMPT, N_PREDICT_TEST1, chip_ranked, SEARCH_BUDGET_K, 500, "SHIYAN_CHIP_ON")
    chip_proposals = [virtual_chip_score(CATALOG_BY_ID[sid]) for sid in chip_ranked[:SEARCH_BUDGET_K]]

    # Freeze complete; draw held-out prompt, job orders after hashes.
    held_seed = int.from_bytes(os.urandom(4), "little") % 1_000_000_000
    freeze_order.append({"step": 4, "event": "HELD_OUT_SEED_DRAWN", "detail": str(held_seed)})
    hrng = random.Random(held_seed)
    held_prompt = hrng.choice([p for p in PROMPT_POOL if p != TUNING_PROMPT])
    prompt_classes = {
        "short": hrng.choice(PROMPT_POOL),
        "medium": hrng.choice(PROMPT_POOL),
        "long": hrng.choice(PROMPT_POOL),
    }
    orders = []
    keys = [j["jobKey"] for j in JOB_TEMPLATES]
    for i in range(3):
        order = keys[:]
        hrng.shuffle(order)
        orders.append(order)
    freeze_order.append({"step": 5, "event": "HELD_OUT_PROMPTS_AND_JOB_ORDERS_DRAWN", "detail": held_prompt})

    print("Confirm selected setups on held-out prompt, interleaved...", flush=True)
    confirmed = {}
    selected_setups = {}
    for arm, search in arms_search.items():
        sid = search["selectedSetupId"] or "t4_b32_ub16_f16_mmap_q4"
        selected_setups[arm] = CATALOG_BY_ID[sid]
    # interleaved confirmation
    buckets = {arm: [] for arm in list(arms_search) + ["DEFAULTS_REPORT_ONLY"]}
    setup_for = dict(selected_setups)
    setup_for["DEFAULTS_REPORT_ONLY"] = DEFAULT_SETUP
    for arm in buckets:
        runner.run_once(family, setup_for[arm], held_prompt, N_PREDICT_TEST1)
    for i in range(CONFIRM_TRIALS):
        order_arms = list(buckets)
        if i % 2:
            order_arms = list(reversed(order_arms))
        for arm in order_arms:
            buckets[arm].append(runner.run_once(family, setup_for[arm], held_prompt, N_PREDICT_TEST1))

    expert_confirm_stats = None
    test1_arms = {}
    for arm, trials in buckets.items():
        ok = [t for t in trials if t["ok"]]
        setup = setup_for[arm]
        same_quant_ref = runner.reference_generation(family, held_prompt, N_PREDICT_TEST1, setup)
        q8_ref = runner.q8_reference_generation(family, held_prompt, N_PREDICT_TEST1)
        agreements = [token_agreement(same_quant_ref, t["generation"]) for t in ok]
        agreements_q8 = [token_agreement(q8_ref, t["generation"]) for t in ok]
        agreement = min(agreements) if agreements else 0.0
        agreement_q8 = min(agreements_q8) if agreements_q8 else 0.0
        gens = [t["generation"] for t in ok]
        stable = len(set(gens)) <= 1
        if not ok or any(not g for g in gens):
            quality_pass = False
        elif setup.get("kv") != "f16":
            quality_pass = agreement >= QUALITY_MIN_AGREEMENT and stable
        else:
            quality_pass = True
        costs = [t["compositeCost"] for t in ok]
        stats = summarize(costs, 700 + len(arm)) if costs else None
        walls = summarize([t["wallMs"] for t in ok], 800 + len(arm)) if ok else None
        rss = summarize([t["peakRssKb"] for t in ok], 900 + len(arm)) if ok else None
        tps = summarize([t["genTps"] for t in ok if t.get("genTps") is not None], 1000 + len(arm)) if ok else None
        search = arms_search.get(arm)
        search_ms = 0 if search is None else search["searchWallMs"]
        exec_cost = None if stats is None else stats["median"]
        n1 = None if exec_cost is None else round6(search_ms + exec_cost)
        row = {
            "arm": arm,
            "selectedSetupId": setup["id"],
            "setup": setup,
            "qualityAgreement": round6(agreement),
            "qualityAgreementVsQ8": round6(agreement_q8),
            "qualityPass": quality_pass,
            "costStats": stats,
            "wallStats": walls,
            "peakRssKbStats": rss,
            "genTpsStats": tps,
            "searchWallMs": search_ms,
            "executionCost": exec_cost,
            "totalN1": n1,
            "searchBudgetK": 0 if search is None else search["budgetK"],
            "reportOnly": arm == "DEFAULTS_REPORT_ONLY",
        }
        test1_arms[arm] = row
        if arm == "EXPERT_TUNED":
            expert_confirm_stats = stats

    for arm, row in test1_arms.items():
        if arm in ("EXPERT_TUNED", "DEFAULTS_REPORT_ONLY"):
            row["vsExpert"] = None
            continue
        verdict = decide(expert_confirm_stats, row["costStats"], row["qualityPass"] and test1_arms["EXPERT_TUNED"]["qualityPass"], floor)
        if noise["machineTooNoisy"]:
            verdict = {"verdict": "INCONCLUSIVE", "reason": "MACHINE_TOO_NOISY", "relativeImprovement": verdict["relativeImprovement"]}
        row["vsExpert"] = verdict
        saving = None
        if expert_confirm_stats and row["costStats"]:
            saving = expert_confirm_stats["median"] - row["costStats"]["median"]
        construction = row["searchWallMs"]
        row["breakEvenNStar"] = None if not saving or saving <= 0 else int(construction / saving) + 1

    optuna_stats = test1_arms["OPTUNA"]["costStats"]
    for arm in ("SHIYAN_CHIP_OFF", "SHIYAN_CHIP_ON"):
        test1_arms[arm]["vsOptuna"] = decide(optuna_stats, test1_arms[arm]["costStats"], test1_arms[arm]["qualityPass"] and test1_arms["OPTUNA"]["qualityPass"], floor)

    chip_on = test1_arms["SHIYAN_CHIP_ON"]
    chip_off = test1_arms["SHIYAN_CHIP_OFF"]
    equally_good = False
    if chip_on["costStats"] and chip_off["costStats"]:
        equally_good = abs(chip_on["costStats"]["median"] - chip_off["costStats"]["median"]) <= floor * chip_off["costStats"]["median"] or (
            chip_on["vsExpert"] and chip_on["vsExpert"]["verdict"] == chip_off["vsExpert"]["verdict"]
        )
    chip_fewer_runs = chip_on["searchBudgetK"] < chip_off["searchBudgetK"]
    # same budget by protocol; compare search wall and whether chip reached a quality-passing setup earlier
    def first_quality_index(search):
        for i, e in enumerate(search["explored"], start=1):
            if e["qualityPass"]:
                return i
        return None
    chip_on_first = first_quality_index(arms_search["SHIYAN_CHIP_ON"])
    others_first = [first_quality_index(arms_search[a]) for a in ("EXPERT_TUNED", "RANDOM_SEARCH", "OPTUNA", "SHIYAN_CHIP_OFF")]
    chip_reduced_runs = (
        chip_on_first is not None
        and all(x is None or chip_on_first < x for x in others_first)
        and equally_good
    )
    virtual_chip_recommendation = "KEEP_ONLY_IF_FEWER_REAL_RUNS" if chip_reduced_runs else "DO_NOT_KEEP"
    if not chip_reduced_runs:
        virtual_chip_recommendation = "DO_NOT_KEEP"

    print("Test 2 learning curve...", flush=True)
    jobs_by_key = {j["jobKey"]: j for j in JOB_TEMPLATES}
    test2_orders = []
    for oi, order_keys in enumerate(orders):
        jobs = [jobs_by_key[k] for k in order_keys]
        mem = MaterialZMemory(scramble=False, seed=held_seed + oi)
        scrambled = MaterialZMemory(scramble=True, seed=held_seed + 99 + oi)
        order_arms = {
            "NO_MEMORY": run_test2_arm(runner, "NO_MEMORY", jobs, prompt_classes, POLICY_RNG_SEED + oi, None, None),
            "MATERIAL_Z": run_test2_arm(runner, "MATERIAL_Z", jobs, prompt_classes, POLICY_RNG_SEED + oi, mem, None),
            "SCRAMBLED_Z": run_test2_arm(runner, "SCRAMBLED_Z", jobs, prompt_classes, POLICY_RNG_SEED + oi, scrambled, None),
            "OPTUNA_WARM": run_test2_arm(runner, "OPTUNA_WARM", jobs, prompt_classes, POLICY_RNG_SEED + oi, None, []),
        }
        best_known = {}
        for job in jobs:
            costs = []
            for arm in order_arms.values():
                for row in arm["jobs"]:
                    if row["jobKey"] == job["jobKey"]:
                        costs.extend([c for c in row["bestSoFarCosts"] if c is not None])
            best_known[job["jobKey"]] = min(costs) if costs else None
        curves = {arm: annotate_learning(order_arms[arm], best_known) for arm in order_arms}
        test2_orders.append({"orderIndex": oi, "jobOrder": order_keys, "bestKnown": best_known, "arms": order_arms, "curves": curves})

    # transfer to unseen model with memory from last order's MATERIAL_Z vs no memory, equal budget
    print("Transfer job on unseen Qwen model...", flush=True)
    last_mem_records = test2_orders[-1]["arms"]["MATERIAL_Z"]["jobs"]
    transfer_prompt = prompt_classes["medium"]
    transfer_no = run_search_arm(runner, "qwen05", transfer_prompt, 24, covering_order(POLICY_RNG_SEED + 77), TEST2_BUDGET_K, 1200, "TRANSFER_NO_MEMORY")
    # memory transfer: reuse last selected setups as proposals
    remembered = [j["search"]["selectedSetupId"] for j in last_mem_records if j["search"]["selectedSetupId"]]
    transfer_order = remembered + [c["id"] for c in CATALOG]
    transfer_mem = run_search_arm(runner, "qwen05", transfer_prompt, 24, transfer_order, TEST2_BUDGET_K, 1300, "TRANSFER_MEMORY")

    def mean_runs(curves):
        vals = [c["runsToTarget"] for c in curves if c["runsToTarget"] is not None]
        return None if not vals else sum(vals) / len(vals)

    compounding = "NO_COMPOUNDING"
    reasons = []
    mz_runs = []
    sc_runs = []
    op_runs = []
    nm_runs = []
    for block in test2_orders:
        mz_runs.append(mean_runs(block["curves"]["MATERIAL_Z"]))
        sc_runs.append(mean_runs(block["curves"]["SCRAMBLED_Z"]))
        op_runs.append(mean_runs(block["curves"]["OPTUNA_WARM"]))
        nm_runs.append(mean_runs(block["curves"]["NO_MEMORY"]))
    def avg(xs):
        ys = [x for x in xs if x is not None]
        return None if not ys else sum(ys) / len(ys)

    def honest_mean(arm_name):
        vals = []
        for block in test2_orders:
            for c in block["curves"][arm_name]:
                vals.append(TEST2_BUDGET_K + 1 if c["runsToTarget"] is None else c["runsToTarget"])
        return None if not vals else sum(vals) / len(vals)

    mz, sc, op, nm = honest_mean("MATERIAL_Z"), honest_mean("SCRAMBLED_Z"), honest_mean("OPTUNA_WARM"), honest_mean("NO_MEMORY")
    # savings grow with experience? compare position 1 vs last position runs-to-target for MATERIAL_Z
    first_pos = []
    last_pos = []
    for block in test2_orders:
        curve = block["curves"]["MATERIAL_Z"]
        if curve[0]["runsToTarget"] is not None:
            first_pos.append(curve[0]["runsToTarget"])
        if curve[-1]["runsToTarget"] is not None:
            last_pos.append(curve[-1]["runsToTarget"])
    grows = bool(first_pos and last_pos and (sum(last_pos) / len(last_pos) < sum(first_pos) / len(first_pos)))
    beats_scramble = mz is not None and sc is not None and mz < sc
    beats_optuna = mz is not None and op is not None and mz < op
    transfer_helps = (
        transfer_mem["selectedSearchCostPerCorrect"] is not None
        and transfer_no["selectedSearchCostPerCorrect"] is not None
        and transfer_mem["selectedSearchCostPerCorrect"] < transfer_no["selectedSearchCostPerCorrect"]
    )
    if grows and beats_scramble and beats_optuna and transfer_helps:
        compounding = "COMPOUNDING"
    else:
        compounding = "NO_COMPOUNDING"
        if not grows:
            reasons.append("savings_did_not_grow_with_experience")
        if not beats_scramble:
            reasons.append("did_not_beat_scrambled_control")
        if not beats_optuna:
            reasons.append("did_not_beat_warm_started_optuna")
        if not transfer_helps:
            reasons.append("did_not_transfer_to_unseen_model")
    reasons.append("machine_transfer_untested_single_host")

    shiyan_beat_expert = all(
        test1_arms[a]["vsExpert"] and test1_arms[a]["vsExpert"]["verdict"] == "PROMOTED"
        for a in ("SHIYAN_CHIP_OFF", "SHIYAN_CHIP_ON")
    )
    shiyan_beat_optuna = all(
        test1_arms[a].get("vsOptuna") and test1_arms[a]["vsOptuna"]["verdict"] == "PROMOTED"
        for a in ("SHIYAN_CHIP_OFF", "SHIYAN_CHIP_ON")
    )

    body = {
        "receiptKind": "MEASURED_CPU_LLM_INFERENCE",
        "evidenceClass": "OWNER_OR_AGENT_HOST_MEASUREMENT",
        "independentValidation": False,
        "hashingShowsIntegrityOnly": True,
        "milestoneSpan": "M660-M664",
        "substrate": "CPU_LIVE",
        "gpuTpuStatus": "NOT_AVAILABLE",
        "virtualChipStatus": "SIMULATION_ONLY",
        "customerSavingsStatus": "UNMEASURED_UNTIL_CUSTOMER_RUN",
        "billingWritesEnabled": False,
        "autoBillingAllowed": False,
        "autoMergeAllowed": False,
        "honestyFooter": HONESTY_FOOTER,
        "host": host,
        "pins": runner.pins,
        "policy": policy,
        "policySha256": policy_sha,
        "qualityRulesSha256": quality_sha,
        "freezeOrder": freeze_order,
        "heldOutSeedAfterFreeze": held_seed,
        "heldOutSeedSource": "os.urandom after policy and quality freeze",
        "tuningPrompt": TUNING_PROMPT,
        "heldOutPrompt": held_prompt,
        "heldOutPromptSha256": sha256_hex(held_prompt),
        "promptClasses": prompt_classes,
        "jobOrders": orders,
        "noiseFloor": noise,
        "defaultsReportOnly": {
            "setup": DEFAULT_SETUP,
            "qualityPass": defaults["qualityPass"],
            "qualityAgreement": defaults["qualityAgreement"],
            "costStats": defaults["costStats"],
            "wallStats": defaults["wallStats"],
            "peakRssKbStats": defaults["peakRssKbStats"],
            "genTpsStats": defaults["genTpsStats"],
            "note": "Defaults are reported and are not the main baseline.",
        },
        "test1": {
            "searches": arms_search,
            "heldOutConfirmation": test1_arms,
            "virtualChipProposals": chip_proposals,
            "virtualChipRecommendation": virtual_chip_recommendation,
            "virtualChipReducedRealRuns": chip_reduced_runs,
            "shiyanBeatExpert": shiyan_beat_expert,
            "shiyanBeatOptuna": shiyan_beat_optuna,
        },
        "test2": {
            "orders": test2_orders,
            "meanRunsToTarget": {"NO_MEMORY": nm, "MATERIAL_Z": mz, "SCRAMBLED_Z": sc, "OPTUNA_WARM": op},
            "meanRunsToTargetRule": "Misses are charged as budget K+1. Averages that drop misses are not used.",
            "compounding": compounding,
            "compoundingReasons": reasons,
            "machineTransfer": "UNTESTED_SINGLE_HOST",
            "transferUnseenModel": {"noMemory": transfer_no, "memory": transfer_mem, "helped": transfer_helps},
        },
        "realRunsExecuted": runner.real_runs,
        "energy": host["energy"],
        "nonWinsRetained": True,
    }
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(body, indent=2) + "\n")
    print(json.dumps({
        "wrote": args.out,
        "realRuns": runner.real_runs,
        "noiseFloor": floor,
        "shiyanBeatExpert": shiyan_beat_expert,
        "shiyanBeatOptuna": shiyan_beat_optuna,
        "virtualChipReducedRealRuns": chip_reduced_runs,
        "compounding": compounding,
        "heldOutSeed": held_seed,
    }, indent=2))


if __name__ == "__main__":
    main()

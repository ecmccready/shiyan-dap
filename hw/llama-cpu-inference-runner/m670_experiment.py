#!/usr/bin/env python3
"""M670 fair CPU LLM-inference tuning test runner.

Measures llama-server b13735 on CPU_LIVE across 3 PINS.json models and 4 traffic
patterns with a stable deterministic fixed-answer quality grader, separated load
time / serving wall time / CPU time / peak memory, equal early-stopping budgets,
and full trial-level search logging for offline adaptive-K* replay.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import random
import re
import secrets
import socket
import statistics
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any

import optuna

optuna.logging.set_verbosity(optuna.logging.WARNING)

CLK_TCK = os.sysconf(os.sysconf_names["SC_CLK_TCK"])

HONESTY_FOOTER = (
    'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · '
    'Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · '
    'Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".'
)

# Non-held-out tuning & quality-stability task (one clear extractive question)
TUNING_TASK = {
    "id": "tune_atlas_deploy",
    "trafficPattern": "medium_extract",
    "prompt": (
        "Read the deployment report and answer the question in one or two short sentences.\n\n"
        "Report: On Tuesday morning, Service Atlas deployed build 7412 to region us-west-2 "
        "across 16 worker nodes. Steady-state memory remained at 640 MiB and p99 request "
        "latency dropped from 84 ms to 52 ms after the cache warm-up completed. The on-call "
        "engineer overseeing the rollout was Priya Nair.\n\n"
        "Question: What build number was deployed and who was the on-call engineer?"
    ),
    "maxTokens": 80,
    "requiredSubstrings": ["7412", "priya nair"],
}

# Held-out prompt pools: 4 traffic patterns, 3 unseen variants each (selected via post-freeze seed)
HELDOUT_POOLS: dict[str, list[dict[str, Any]]] = {
    "short_qa": [
        {
            "id": "short_qa_v0",
            "prompt": (
                "Record: Flight Meridian 418 departs Gate C14 at 09:20 for Denver.\n"
                "Question: Which gate does Flight Meridian 418 depart from? Answer in one short sentence."
            ),
            "maxTokens": 48,
            "requiredSubstrings": ["c14"],
        },
        {
            "id": "short_qa_v1",
            "prompt": (
                "Record: Server rack R29 in Hall East runs firmware version 6.4.2.\n"
                "Question: What firmware version does rack R29 run? Answer in one short sentence."
            ),
            "maxTokens": 48,
            "requiredSubstrings": ["6.4.2"],
        },
        {
            "id": "short_qa_v2",
            "prompt": (
                "Record: Order ticket 5839 was assigned to courier Lena Ortiz for morning delivery.\n"
                "Question: Who was assigned to order ticket 5839? Answer in one short sentence."
            ),
            "maxTokens": 48,
            "requiredSubstrings": ["lena ortiz"],
        },
    ],
    "medium_extract": [
        {
            "id": "medium_extract_v0",
            "prompt": (
                "Read the incident summary and answer the question in two short sentences.\n\n"
                "Summary: On Thursday at 14:05 UTC, the billing queue in eu-central-1 experienced a "
                "brief backlog after a TLS certificate rotation on gateway node GW-09. Traffic was "
                "shifted to standby cluster Beacon-3 within four minutes, reducing queue depth from "
                "1,420 messages back to zero. Incident commander David Okafor closed ticket INC-6194 "
                "after verifying that all retry workers were healthy and no invoices were duplicated.\n\n"
                "Question: Who was the incident commander and what was the ticket number?"
            ),
            "maxTokens": 96,
            "requiredSubstrings": ["david okafor", "inc-6194"],
        },
        {
            "id": "medium_extract_v1",
            "prompt": (
                "Read the lab transfer note and answer the question in two short sentences.\n\n"
                "Note: On Monday morning, the robotics testing bay moved prototype chassis MK-44 "
                "from Bench 2 to the thermal chamber for a six-hour soak at 45 degrees Celsius. "
                "Lead engineer Hannah Cho logged calibration batch CAL-8821 before sealing the "
                "chamber door. All twelve optical encoders stayed within tolerance throughout the "
                "run and power draw averaged 118 watts.\n\n"
                "Question: Who was the lead engineer and what calibration batch was logged?"
            ),
            "maxTokens": 96,
            "requiredSubstrings": ["hannah cho", "cal-8821"],
        },
        {
            "id": "medium_extract_v2",
            "prompt": (
                "Read the supply notice and answer the question in two short sentences.\n\n"
                "Notice: Regional hub Portland-West received container manifest MAN-3307 on Wednesday "
                "evening containing 240 fiber transceivers and 60 redundant power shelves. Receiving "
                "supervisor Carlos Mendez verified the tamper seals at Dock 5 and cleared the pallet "
                "for aisle storage. No damaged cartons were reported during inspection.\n\n"
                "Question: Who was the receiving supervisor and what was the manifest number?"
            ),
            "maxTokens": 96,
            "requiredSubstrings": ["carlos mendez", "man-3307"],
        },
    ],
    "long_context_short_ans": [
        {
            "id": "long_ctx_v0",
            "prompt": (
                "Read the full quarterly operations log and answer the question concisely.\n\n"
                "Section 1 - Storage Tier: During Q3, the archive cluster migrated 18 terabytes of "
                "telemetry parquet files from legacy spinning arrays onto NVMe pool Pool-South. "
                "Compaction jobs ran nightly at 02:00 UTC with a steady throughput of 1.8 GB/s and "
                "zero checksum mismatches across 94,000 verified objects.\n\n"
                "Section 2 - Compute Fleet: The inference pool upgraded its kernel to Linux 6.12 "
                "and standardized container images on base digest sha256:9f31a. Canary nodes ran "
                "synthetic traffic for 48 hours before production rollout began across zones A, B, "
                "and C. Average CPU utilization held near 58 percent during peak business hours.\n\n"
                "Section 3 - Security Audit: External reviewer Nadia Al-Mansoor completed the "
                "annual access control review under audit reference AUD-7740. Every service account "
                "rotated its signing key on schedule, and unused staging tokens were revoked within "
                "two hours of discovery. No high-severity findings remained open at quarter close.\n\n"
                "Question: What is the audit reference number from Section 3? Answer in one sentence."
            ),
            "maxTokens": 64,
            "requiredSubstrings": ["aud-7740"],
        },
        {
            "id": "long_ctx_v1",
            "prompt": (
                "Read the full quarterly operations log and answer the question concisely.\n\n"
                "Section 1 - Network Fabric: Core switches in Dallas-2 completed a firmware refresh "
                "over two Sunday maintenance windows. Optical link budgets on all 100G uplinks "
                "remained above margin, and BGP route convergence settled in under 1.2 seconds "
                "during simulated failover drills.\n\n"
                "Section 2 - Batch Pipelines: Nightly ETL workers processed 4.6 million sensor "
                "records per hour with median job duration of 19 minutes. Schema validation caught "
                "three malformed vendor CSV uploads before they reached the warehouse tables, "
                "preventing downstream reporting delays.\n\n"
                "Section 3 - Release Signoff: Release manager Victor Lindholm approved production "
                "release tag REL-5092 after full regression checks passed on CPU workers. Artifact "
                "signatures were mirrored to both primary and standby registries with retention set "
                "to 365 days.\n\n"
                "Question: What production release tag was approved in Section 3? Answer in one sentence."
            ),
            "maxTokens": 64,
            "requiredSubstrings": ["rel-5092"],
        },
        {
            "id": "long_ctx_v2",
            "prompt": (
                "Read the full quarterly operations log and answer the question concisely.\n\n"
                "Section 1 - Power and Cooling: Sub-station meters at the Phoenix annex recorded a "
                "monthly PUE of 1.24 despite afternoon ambient peaks of 41 degrees Celsius. Chilled "
                "water valves were rebalanced on row four to eliminate hot spots near top-of-rack "
                "exhaust fans.\n\n"
                "Section 2 - Observability: Trace sampling was adjusted from 5 percent to 10 percent "
                "for checkout endpoints while keeping log retention at 30 days. Alert noise fell by "
                "38 percent after duplicate threshold rules were consolidated.\n\n"
                "Section 3 - Compliance Filing: Compliance officer Mei-Ling Zhou submitted annual "
                "certificate CERT-2915 to the regional registry ahead of the October deadline. All "
                "encrypted backup drills restored cleanly within the 45-minute target window.\n\n"
                "Question: What certificate number was submitted in Section 3? Answer in one sentence."
            ),
            "maxTokens": 64,
            "requiredSubstrings": ["cert-2915"],
        },
    ],
    "multi_step_medium": [
        {
            "id": "multi_step_v0",
            "prompt": (
                "Read the maintenance brief and write a short 3-sentence status update covering the "
                "site name, the scheduled window, and the project code.\n\n"
                "Brief: Site Harbor-7 will undergo a planned switch replacement on Saturday from "
                "03:00 to 05:00 UTC under project code PRJ-8410. Redundant uplinks will carry live "
                "traffic while Rack 12 is patched. Engineer Omar Farooq will post hourly updates "
                "until verification tests complete.\n\n"
                "Write the 3-sentence status update now."
            ),
            "maxTokens": 128,
            "requiredSubstrings": ["harbor-7", "prj-8410"],
        },
        {
            "id": "multi_step_v1",
            "prompt": (
                "Read the maintenance brief and write a short 3-sentence status update covering the "
                "site name, the scheduled window, and the project code.\n\n"
                "Brief: Site Summit-4 will run a planned storage firmware update on Sunday from "
                "01:00 to 04:00 UTC under project code PRJ-6275. Read-only snapshots will remain "
                "available while Pool B restarts. Engineer Rachel Kim will confirm checksum health "
                "before reopening writes.\n\n"
                "Write the 3-sentence status update now."
            ),
            "maxTokens": 128,
            "requiredSubstrings": ["summit-4", "prj-6275"],
        },
        {
            "id": "multi_step_v2",
            "prompt": (
                "Read the maintenance brief and write a short 3-sentence status update covering the "
                "site name, the scheduled window, and the project code.\n\n"
                "Brief: Site Cedar-9 will perform a planned UPS battery swap on Friday from "
                "22:00 to 23:30 UTC under project code PRJ-3198. Feed B will carry the full load "
                "during the transfer. Engineer Tomasz Nowak will verify voltage stability before "
                "closing the maintenance window.\n\n"
                "Write the 3-sentence status update now."
            ),
            "maxTokens": 128,
            "requiredSubstrings": ["cedar-9", "prj-3198"],
        },
    ],
}


def round6(v: float) -> float:
    return round(float(v), 6)


def canonical_json(obj: Any) -> str:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"))


def sha256_hex(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def median(values: list[float]) -> float:
    return float(statistics.median(values))


def mad(values: list[float]) -> float:
    m = median(values)
    return float(statistics.median([abs(x - m) for x in values]))


def bootstrap_ci(values: list[float], seed: int, b: int = 2000) -> dict[str, float]:
    rng = random.Random(seed)
    n = len(values)
    if n == 0:
        return {"low": 0.0, "high": 0.0}
    if n == 1:
        return {"low": round6(values[0]), "high": round6(values[0])}
    meds = []
    for _ in range(b):
        sample = [values[rng.randrange(n)] for _ in range(n)]
        meds.append(median(sample))
    meds.sort()
    lo = meds[int(0.025 * b)]
    hi = meds[min(b - 1, int(0.975 * b))]
    return {"low": round6(lo), "high": round6(hi)}


def summarize(values: list[float], seed: int) -> dict[str, Any]:
    ci = bootstrap_ci(values, seed)
    return {
        "n": len(values),
        "median": round6(median(values)),
        "ciLow": ci["low"],
        "ciHigh": ci["high"],
        "mad": round6(mad(values)),
    }


def setup_id(setup: dict[str, Any]) -> str:
    if setup.get("useDefaults"):
        return "llama_defaults"
    tb = setup["threads_batch"]
    tb_s = f"tb{tb}" if tb != "same" else "tbsame"
    mm = "mmap" if setup["mmap"] else "nommap"
    pin = "pin" if setup["pinning"] == "strict_0_to_t" else "nopin"
    return f"t{setup['threads']}_{tb_s}_b{setup['batch']}_ub{setup['ubatch']}_{setup['kv']}_{mm}_fa{setup['flash_attn']}_{pin}"


def build_valid_space(proto: dict[str, Any]) -> list[dict[str, Any]]:
    sp = proto["searchSpace"]
    valid: list[dict[str, Any]] = []
    for t in sp["threads"]:
        for tb in sp["threads_batch"]:
            for b in sp["batch"]:
                for ub in sp["ubatch"]:
                    if ub > b:
                        continue
                    for kv in sp["kv"]:
                        for mm in sp["mmap"]:
                            for fa in sp["flash_attn"]:
                                if kv != "f16" and fa == "off":
                                    continue
                                for pin in sp["pinning"]:
                                    s = {
                                        "threads": t,
                                        "threads_batch": tb,
                                        "batch": b,
                                        "ubatch": ub,
                                        "kv": kv,
                                        "mmap": mm,
                                        "flash_attn": fa,
                                        "pinning": pin,
                                    }
                                    s["id"] = setup_id(s)
                                    valid.append(s)
    return valid


def map_ai_advice_to_setup(advice: dict[str, Any]) -> dict[str, Any]:
    p = advice["primary"]["params"]
    t = int(p["threads"])
    tb_raw = int(p["threads_batch"])
    tb: Any = "same" if tb_raw == t else tb_raw
    pin = "strict_0_to_t" if p.get("thread_pinning", {}).get("enabled") else "none"
    s = {
        "threads": t,
        "threads_batch": tb,
        "batch": int(p["batch_size"]),
        "ubatch": int(p["ubatch_size"]),
        "kv": str(p["cache_type_k"]),
        "mmap": str(p["model_loading"]) == "mmap",
        "flash_attn": str(p["flash_attention"]),
        "pinning": pin,
    }
    s["id"] = setup_id(s)
    return s


def setup_to_cli_flags(setup: dict[str, Any]) -> list[str]:
    if setup.get("useDefaults"):
        return []
    t = int(setup["threads"])
    tb = t if setup["threads_batch"] == "same" else int(setup["threads_batch"])
    flags = [
        "-t", str(t),
        "-tb", str(tb),
        "-b", str(setup["batch"]),
        "-ub", str(setup["ubatch"]),
        "-ctk", str(setup["kv"]),
        "-ctv", str(setup["kv"]),
        "--load-mode", "mmap" if setup["mmap"] else "none",
        "-fa", str(setup["flash_attn"]),
    ]
    if setup["pinning"] == "strict_0_to_t":
        flags.extend(["--cpu-strict", "1", "-Cr", f"0-{t - 1}"])
    else:
        flags.extend(["--cpu-strict", "0"])
    return flags


def grade_task(text: str, required_substrings: list[str]) -> bool:
    norm = " ".join(text.lower().split())
    if not norm:
        return False
    return all(req.lower() in norm for req in required_substrings)


def read_load1() -> float:
    try:
        return float(Path("/proc/loadavg").read_text().split()[0])
    except OSError:
        return 0.0


def _sample_proc_ticks() -> dict[int, tuple[int, str]]:
    out: dict[int, tuple[int, str]] = {}
    for entry in os.listdir("/proc"):
        if not entry.isdigit():
            continue
        pid = int(entry)
        try:
            stat = Path(f"/proc/{pid}/stat").read_text()
            lpar = stat.find("(")
            rpar = stat.rfind(")")
            comm = stat[lpar + 1:rpar]
            parts = stat[rpar + 2:].split()
            ticks = int(parts[11]) + int(parts[12])
            out[pid] = (ticks, comm)
        except OSError:
            continue
    return out


def external_heavy_processes(ignore_pids: set[int], threshold_pct: float = 25.0) -> list[dict[str, Any]]:
    """Measure instantaneous CPU% over a 0.25s window via /proc/<pid>/stat."""
    s0 = _sample_proc_ticks()
    t0 = time.perf_counter()
    time.sleep(0.25)
    s1 = _sample_proc_ticks()
    dt = max(time.perf_counter() - t0, 1e-6)
    heavy: list[dict[str, Any]] = []
    for pid, (ticks1, comm) in s1.items():
        if pid in ignore_pids or pid == os.getpid() or pid not in s0:
            continue
        if comm == "ps":
            continue
        dticks = ticks1 - s0[pid][0]
        pcpu = (dticks / CLK_TCK) / dt * 100.0
        if pcpu > threshold_pct:
            try:
                args = Path(f"/proc/{pid}/cmdline").read_text().replace("\x00", " ").strip()
            except OSError:
                args = comm
            heavy.append({"pid": pid, "pcpu": round(pcpu, 2), "comm": comm, "args": args[:120]})
    return heavy


def wait_until_idle(max_load1: float, max_ext_cpu: float, max_wait_s: int = 300) -> dict[str, Any]:
    t0 = time.perf_counter()
    waited = 0.0
    while True:
        load1 = read_load1()
        heavy = external_heavy_processes(set(), max_ext_cpu)
        if load1 <= max_load1 and not heavy:
            return {"load1": load1, "waitedSec": round6(waited), "heavy": []}
        waited = time.perf_counter() - t0
        if waited >= max_wait_s:
            return {"load1": load1, "waitedSec": round6(waited), "heavy": heavy, "timedOut": True}
        time.sleep(2.0)


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def proc_cpu_ms(pid: int) -> float:
    try:
        parts = Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()
        return (int(parts[11]) + int(parts[12])) * 1000.0 / CLK_TCK
    except OSError:
        return 0.0


def proc_hwm_kb(pid: int) -> int:
    try:
        for line in Path(f"/proc/{pid}/status").read_text().splitlines():
            if line.startswith("VmHWM:"):
                return int(line.split()[1])
    except OSError:
        pass
    return 0


def host_details() -> dict[str, Any]:
    cpu_model = "unknown"
    try:
        for line in Path("/proc/cpuinfo").read_text().splitlines():
            if line.startswith("model name"):
                cpu_model = line.split(":", 1)[1].strip()
                break
    except OSError:
        pass
    mem_kb = None
    try:
        for line in Path("/proc/meminfo").read_text().splitlines():
            if line.startswith("MemTotal:"):
                mem_kb = int(line.split()[1])
                break
    except OSError:
        pass
    lscpu_e = subprocess.run(["lscpu", "-e"], capture_output=True, text=True, check=False).stdout.strip()
    lscpu_s = subprocess.run(["lscpu"], capture_output=True, text=True, check=False).stdout
    threads_per_core = None
    cores_per_socket = None
    for line in lscpu_s.splitlines():
        if line.startswith("Thread(s) per core:"):
            threads_per_core = int(line.split(":")[1].strip())
        elif line.startswith("Core(s) per socket:"):
            cores_per_socket = int(line.split(":")[1].strip())
    energy = {"status": "UNAVAILABLE", "reason": "host does not expose RAPL"}
    rapl = Path("/sys/class/powercap/intel-rapl:0/energy_uj")
    if rapl.exists():
        energy = {"status": "MEASURED", "path": str(rapl), "unit": "microjoule"}
    return {
        "hostname": os.uname().nodename,
        "platform": sys.platform,
        "release": os.uname().release,
        "machine": os.uname().machine,
        "cpuModel": cpu_model,
        "cpuCount": os.cpu_count(),
        "threadsPerCore": threads_per_core,
        "coresPerSocket": cores_per_socket,
        "cpus0to3SeparatePhysicalCores": threads_per_core == 1 and (cores_per_socket or 0) >= 4,
        "lscpuTable": lscpu_e,
        "memTotalKb": mem_kb,
        "python": sys.version.split()[0],
        "optunaVersion": optuna.__version__,
        "dateIso": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "energy": energy,
        "gpu": "NOT_AVAILABLE",
    }


class ServerRunner:
    def __init__(self, root: Path):
        self.root = root
        self.here = root / "hw/llama-cpu-inference-runner"
        self.cache = self.here / ".cache"
        self.srv_bin = self.cache / "bin/llama-server"
        self.libdir = str(self.cache / "llama.cpp-b13735/build/bin")
        self.models_dir = self.cache / "models"
        self.pins = json.loads((self.here / "PINS.json").read_text())
        self.model_map = {m["id"]: self.models_dir / m["file"] for m in self.pins["models"]}
        self.env = os.environ.copy()
        self.env["LD_LIBRARY_PATH"] = self.libdir + (
            ":" + self.env["LD_LIBRARY_PATH"] if self.env.get("LD_LIBRARY_PATH") else ""
        )
        self.total_requests = 0

    def start(self, model_id: str, setup: dict[str, Any]) -> tuple[subprocess.Popen[str], int, float]:
        model_path = self.model_map[model_id]
        port = free_port()
        cmd = [
            str(self.srv_bin),
            "-m", str(model_path),
            "--host", "127.0.0.1",
            "--port", str(port),
            "-ngl", "0",
            "-c", "2048",
            "--no-warmup",
            "--log-disable",
        ] + setup_to_cli_flags(setup)
        t0 = time.perf_counter()
        proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True, env=self.env)
        url = f"http://127.0.0.1:{port}/health"
        while True:
            if proc.poll() is not None:
                err = proc.stderr.read() if proc.stderr else ""
                raise RuntimeError(f"llama-server exited rc={proc.returncode}: {err[-300:]}")
            try:
                with urllib.request.urlopen(url, timeout=0.5) as resp:
                    if resp.status == 200:
                        load_ms = (time.perf_counter() - t0) * 1000.0
                        return proc, port, load_ms
            except Exception:
                pass
            if time.perf_counter() - t0 > 45.0:
                proc.terminate()
                raise RuntimeError("llama-server health timeout")
            time.sleep(0.01)

    def stop(self, proc: subprocess.Popen[str]) -> None:
        try:
            proc.terminate()
            proc.wait(timeout=5)
        except Exception:
            try:
                proc.kill()
                proc.wait(timeout=2)
            except Exception:
                pass

    def request_once(self, proc: subprocess.Popen[str], port: int, task: dict[str, Any]) -> dict[str, Any]:
        payload = json.dumps({
            "messages": [{"role": "user", "content": task["prompt"]}],
            "temperature": 0.0,
            "seed": 1,
            "max_tokens": int(task["maxTokens"]),
        }).encode("utf-8")
        req = urllib.request.Request(
            f"http://127.0.0.1:{port}/v1/chat/completions",
            data=payload,
            headers={"Content-Type": "application/json"},
        )
        c0 = proc_cpu_ms(proc.pid)
        t0 = time.perf_counter()
        with urllib.request.urlopen(req, timeout=90) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        wall_ms = (time.perf_counter() - t0) * 1000.0
        cpu_ms = max(0.0, proc_cpu_ms(proc.pid) - c0)
        self.total_requests += 1
        content = data["choices"][0]["message"]["content"]
        timings = data.get("timings", {})
        ok = grade_task(content, task["requiredSubstrings"])
        rss_kb = proc_hwm_kb(proc.pid)
        return {
            "ok": True,
            "qualityPass": ok,
            "servingWallMs": round6(wall_ms),
            "servingCpuMs": round6(cpu_ms),
            "promptMs": round6(timings.get("prompt_ms", 0.0)),
            "predictedMs": round6(timings.get("predicted_ms", 0.0)),
            "promptTokens": timings.get("prompt_n"),
            "predictedTokens": timings.get("predicted_n"),
            "peakRssKb": rss_kb,
            "generationSha256": sha256_hex(content),
        }

    def eval_setup_on_task(
        self, model_id: str, setup: dict[str, Any], task: dict[str, Any], repeats: int
    ) -> dict[str, Any]:
        t_start = time.perf_counter()
        try:
            proc, port, load_ms = self.start(model_id, setup)
        except Exception as exc:
            return {
                "ok": False,
                "error": str(exc)[:300],
                "loadMs": round6((time.perf_counter() - t_start) * 1000.0),
                "runs": [],
                "qualityPass": False,
                "servingWallMedian": None,
                "servingCpuMedian": None,
                "peakRssKb": 0,
            }
        runs: list[dict[str, Any]] = []
        try:
            for _ in range(repeats):
                runs.append(self.request_once(proc, port, task))
        finally:
            self.stop(proc)
        all_pass = all(r["qualityPass"] for r in runs) and len(runs) == repeats
        walls = [r["servingWallMs"] for r in runs]
        cpus = [r["servingCpuMs"] for r in runs]
        rss = max((r["peakRssKb"] for r in runs), default=0)
        return {
            "ok": True,
            "loadMs": round6(load_ms),
            "runs": runs,
            "qualityPass": all_pass,
            "servingWallMedian": round6(median(walls)) if walls else None,
            "servingCpuMedian": round6(median(cpus)) if cpus else None,
            "peakRssKb": rss,
        }


def run_quality_stability_proof(runner: ServerRunner, ai_setup: dict[str, Any], models: list[str]) -> dict[str, Any]:
    probe_setups = [
        {"threads": 1, "threads_batch": "same", "batch": 256, "ubatch": 128, "kv": "f16", "mmap": True, "flash_attn": "auto", "pinning": "none"},
        {"threads": 4, "threads_batch": "same", "batch": 256, "ubatch": 128, "kv": "f16", "mmap": True, "flash_attn": "off", "pinning": "none"},
        {"threads": 8, "threads_batch": "same", "batch": 256, "ubatch": 128, "kv": "f16", "mmap": True, "flash_attn": "on", "pinning": "none"},
        {"threads": 4, "threads_batch": "same", "batch": 256, "ubatch": 128, "kv": "q8_0", "mmap": True, "flash_attn": "on", "pinning": "none"},
        {"threads": 4, "threads_batch": "same", "batch": 256, "ubatch": 128, "kv": "q4_0", "mmap": True, "flash_attn": "on", "pinning": "none"},
        ai_setup,
    ]
    for s in probe_setups:
        s["id"] = setup_id(s)

    records = []
    disagreements = 0
    total_pairs = 0
    total_evals = 0
    flips = 0
    for mid in models:
        for s in probe_setups:
            verdicts: list[bool] = []
            for _ in range(5):
                ev = runner.eval_setup_on_task(mid, s, TUNING_TASK, repeats=1)
                verdicts.append(bool(ev["qualityPass"]))
            total_pairs += 1
            total_evals += len(verdicts)
            consistent = len(set(verdicts)) == 1
            if not consistent:
                disagreements += 1
                majority = verdicts.count(True) >= verdicts.count(False)
                flips += sum(1 for v in verdicts if v != majority)
            records.append({
                "modelId": mid,
                "setupId": s["id"],
                "kv": s["kv"],
                "verdicts": verdicts,
                "consistent": consistent,
            })
    pair_rate = disagreements / max(total_pairs, 1)
    flip_rate = flips / max(total_evals, 1)
    return {
        "totalModelSetupPairs": total_pairs,
        "totalRepeatedEvaluations": total_evals,
        "disagreeingPairs": disagreements,
        "pairDisagreementRate": round6(pair_rate),
        "trialFlipRate": round6(flip_rate),
        "passed": pair_rate == 0.0,
        "records": records,
    }


def run_aa_noise_floor(runner: ServerRunner, seed: int) -> dict[str, Any]:
    setup = {"useDefaults": True, "id": "llama_defaults"}
    proc, port, load_ms = runner.start("smol360-q4", setup)
    a_vals: list[float] = []
    b_vals: list[float] = []
    try:
        for i in range(7):
            r_a = runner.request_once(proc, port, TUNING_TASK)
            r_b = runner.request_once(proc, port, TUNING_TASK)
            a_vals.append(r_a["servingWallMs"])
            b_vals.append(r_b["servingWallMs"])
    finally:
        runner.stop(proc)
    sa = summarize(a_vals, seed + 1)
    sb = summarize(b_vals, seed + 2)
    rel_diff = abs(sa["median"] - sb["median"]) / max(min(sa["median"], sb["median"]), 1e-9)
    floor = max(0.03, rel_diff)
    return {
        "modelId": "smol360-q4",
        "setupId": "llama_defaults",
        "loadMs": round6(load_ms),
        "blockA": sa,
        "blockB": sb,
        "rawA": a_vals,
        "rawB": b_vals,
        "aaRelativeDiff": round6(rel_diff),
        "establishedFloor": round6(floor),
        "machineTooNoisy": floor > 0.15,
    }


def search_arm_for_model(
    runner: ServerRunner,
    arm: str,
    model_id: str,
    valid_space: list[dict[str, Any]],
    seed: int,
    trial_log: list[dict[str, Any]],
) -> dict[str, Any]:
    """Run one active search arm on one model under the exact 24-run (15x1 + 3x3) budget."""
    t_arm0 = time.perf_counter()
    order_counter = 0
    runs_used = 0
    by_id = {s["id"]: s for s in valid_space}
    stage1_results: list[tuple[dict[str, Any], float | None, bool]] = []
    seen_ids: set[str] = set()

    def eval_and_log(setup: dict[str, Any], stage: str, repeats: int) -> dict[str, Any]:
        nonlocal order_counter, runs_used
        ev = runner.eval_setup_on_task(model_id, setup, TUNING_TASK, repeats=repeats)
        elapsed_ms = (time.perf_counter() - t_arm0) * 1000.0
        for r in ev["runs"]:
            order_counter += 1
            runs_used += 1
            trial_log.append({
                "arm": arm,
                "modelId": model_id,
                "stage": stage,
                "order": order_counter,
                "setupId": setup["id"],
                "setup": {k: v for k, v in setup.items() if k != "id"},
                "trafficPattern": TUNING_TASK["trafficPattern"],
                "wallMs": round6(ev["loadMs"] + r["servingWallMs"]),
                "servingWallMs": r["servingWallMs"],
                "cpuMs": r["servingCpuMs"],
                "loadMs": ev["loadMs"],
                "peakRssKb": r["peakRssKb"],
                "qualityPass": r["qualityPass"],
                "correctCount": 1 if r["qualityPass"] else 0,
                "taskCount": 1,
                "elapsedSearchMs": round6(elapsed_ms),
            })
        if not ev["runs"]:
            order_counter += 1
            runs_used += 1
            trial_log.append({
                "arm": arm,
                "modelId": model_id,
                "stage": stage,
                "order": order_counter,
                "setupId": setup["id"],
                "setup": {k: v for k, v in setup.items() if k != "id"},
                "trafficPattern": TUNING_TASK["trafficPattern"],
                "wallMs": ev["loadMs"],
                "servingWallMs": None,
                "cpuMs": None,
                "loadMs": ev["loadMs"],
                "peakRssKb": 0,
                "qualityPass": False,
                "correctCount": 0,
                "taskCount": 1,
                "elapsedSearchMs": round6(elapsed_ms),
            })
        return ev

    rng = random.Random(seed)

    if arm == "EXPERT_SCRIPTED":
        # Deterministic 1-factor-at-a-time coordinate sweep capped at 15 Stage-1 setups
        cur = {
            "threads": 4, "threads_batch": "same", "batch": 512, "ubatch": 256,
            "kv": "f16", "mmap": True, "flash_attn": "auto", "pinning": "none",
        }
        cur["id"] = setup_id(cur)
        best_cost = float("inf")
        best_setup = dict(cur)

        def try_cand(cand: dict[str, Any]) -> None:
            nonlocal best_cost, best_setup
            if len(stage1_results) >= 15:
                return
            cand["id"] = setup_id(cand)
            if cand["id"] not in by_id or cand["id"] in seen_ids:
                return
            seen_ids.add(cand["id"])
            ev = eval_and_log(by_id[cand["id"]], "stage1_screen", 1)
            cost = ev["servingWallMedian"] if ev["qualityPass"] else None
            stage1_results.append((by_id[cand["id"]], cost, ev["qualityPass"]))
            if cost is not None and cost < best_cost:
                best_cost = cost
                best_setup = dict(by_id[cand["id"]])

        # Step 1: threads sweep
        for t in [4, 2, 6, 8, 1]:
            c = dict(best_setup, threads=t)
            try_cand(c)
        # Step 2: batch/ubatch sweep around best threads
        for b, ub in [(512, 512), (256, 256), (256, 128), (128, 64)]:
            c = dict(best_setup, batch=b, ubatch=ub)
            try_cand(c)
        # Step 3: flash_attn sweep
        for fa in ["on", "off", "auto"]:
            c = dict(best_setup, flash_attn=fa)
            try_cand(c)
        # Step 4: kv sweep (requires fa != off)
        for kv in ["q8_0", "q4_0"]:
            fa = "on" if best_setup["flash_attn"] == "off" else best_setup["flash_attn"]
            c = dict(best_setup, kv=kv, flash_attn=fa)
            try_cand(c)
        # Step 5: pinning and mmap
        for pin in ["strict_0_to_t", "none"]:
            try_cand(dict(best_setup, pinning=pin))
        for mm in [False, True]:
            try_cand(dict(best_setup, mmap=mm))
        # Step 6: threads_batch
        for tb in [4, 8]:
            try_cand(dict(best_setup, threads_batch=tb))

    elif arm == "RANDOM_SEARCH":
        picks = rng.sample(valid_space, 15)
        for s in picks:
            seen_ids.add(s["id"])
            ev = eval_and_log(s, "stage1_screen", 1)
            cost = ev["servingWallMedian"] if ev["qualityPass"] else None
            stage1_results.append((s, cost, ev["qualityPass"]))

    elif arm == "OPTUNA":
        sampler = optuna.samplers.TPESampler(seed=seed, n_startup_trials=6)
        study = optuna.create_study(direction="minimize", sampler=sampler)
        attempts = 0
        while len(stage1_results) < 15 and attempts < 60:
            attempts += 1
            trial = study.ask()
            t = trial.suggest_categorical("threads", [1, 2, 4, 6, 8])
            tb = trial.suggest_categorical("threads_batch", ["same", 4, 8])
            b = trial.suggest_categorical("batch", [64, 128, 256, 512])
            ub_choices = [u for u in [32, 64, 128, 256, 512] if u <= b]
            ub = trial.suggest_categorical(f"ubatch_le_{b}", ub_choices)
            kv = trial.suggest_categorical("kv", ["f16", "q8_0", "q4_0"])
            fa_choices = ["off", "auto", "on"] if kv == "f16" else ["auto", "on"]
            fa = trial.suggest_categorical(f"fa_{kv}", fa_choices)
            mm = trial.suggest_categorical("mmap", [True, False])
            pin = trial.suggest_categorical("pinning", ["none", "strict_0_to_t"])
            cand = {
                "threads": t, "threads_batch": tb, "batch": b, "ubatch": ub,
                "kv": kv, "mmap": mm, "flash_attn": fa, "pinning": pin,
            }
            sid = setup_id(cand)
            if sid in seen_ids or sid not in by_id:
                study.tell(trial, 1e9)
                continue
            seen_ids.add(sid)
            s = by_id[sid]
            ev = eval_and_log(s, "stage1_screen", 1)
            cost = ev["servingWallMedian"] if ev["qualityPass"] else None
            stage1_results.append((s, cost, ev["qualityPass"]))
            study.tell(trial, cost if cost is not None else 1e9)

    elif arm == "SHIYAN_EARLY_STOP":
        # Honest standard 2-stage successive halving:
        # 10 stratified space-filling probes + 5 local neighborhood probes around top-2 -> top-3 x 3 confirm
        stratified_specs = [
            (1, "same", 256, 128, "f16", True, "auto", "none"),
            (2, "same", 256, 256, "f16", True, "on", "strict_0_to_t"),
            (4, "same", 512, 512, "f16", True, "auto", "none"),
            (4, "same", 512, 256, "q8_0", True, "on", "strict_0_to_t"),
            (4, 8, 256, 128, "f16", False, "off", "none"),
            (6, "same", 512, 256, "f16", True, "on", "strict_0_to_t"),
            (6, "same", 256, 128, "q8_0", False, "auto", "none"),
            (8, "same", 512, 512, "f16", True, "on", "strict_0_to_t"),
            (8, "same", 256, 256, "q8_0", True, "auto", "none"),
            (8, "same", 512, 256, "f16", False, "off", "strict_0_to_t"),
        ]
        for t, tb, b, ub, kv, mm, fa, pin in stratified_specs:
            cand = {
                "threads": t, "threads_batch": tb, "batch": b, "ubatch": ub,
                "kv": kv, "mmap": mm, "flash_attn": fa, "pinning": pin,
            }
            sid = setup_id(cand)
            if sid in by_id and sid not in seen_ids:
                seen_ids.add(sid)
                ev = eval_and_log(by_id[sid], "stage1_screen", 1)
                cost = ev["servingWallMedian"] if ev["qualityPass"] else None
                stage1_results.append((by_id[sid], cost, ev["qualityPass"]))

        # Local coordinate refinement around top-2 passing setups (5 more Stage-1 probes)
        passing = sorted(
            [(s, c) for s, c, ok in stage1_results if ok and c is not None],
            key=lambda x: x[1],
        )
        neighbors: list[dict[str, Any]] = []
        for top_s, _ in passing[:2]:
            for mod in [
                {"pinning": "strict_0_to_t" if top_s["pinning"] == "none" else "none"},
                {"mmap": not top_s["mmap"]},
                {"flash_attn": "on" if top_s["flash_attn"] != "on" else "off"},
                {"kv": "q8_0" if top_s["kv"] == "f16" else "f16", "flash_attn": "on"},
                {"batch": 512, "ubatch": 512},
                {"threads_batch": 8 if top_s["threads_batch"] != 8 else "same"},
            ]:
                nc = dict(top_s)
                nc.update(mod)
                nc["id"] = setup_id(nc)
                if nc["id"] in by_id and nc["id"] not in seen_ids:
                    neighbors.append(by_id[nc["id"]])
        for ns in neighbors:
            if len(stage1_results) >= 15:
                break
            if ns["id"] in seen_ids:
                continue
            seen_ids.add(ns["id"])
            ev = eval_and_log(ns, "stage1_refine", 1)
            cost = ev["servingWallMedian"] if ev["qualityPass"] else None
            stage1_results.append((ns, cost, ev["qualityPass"]))
        while len(stage1_results) < 15:
            cand = rng.choice(valid_space)
            if cand["id"] in seen_ids:
                continue
            seen_ids.add(cand["id"])
            ev = eval_and_log(cand, "stage1_refine", 1)
            cost = ev["servingWallMedian"] if ev["qualityPass"] else None
            stage1_results.append((cand, cost, ev["qualityPass"]))

    # Stage 2: promote top-3 passing setups for 3 confirmation repeats each (9 runs)
    passing_stage1 = sorted(
        [(s, c) for s, c, ok in stage1_results if ok and c is not None],
        key=lambda x: x[1],
    )
    top3 = [s for s, _ in passing_stage1[:3]]
    stage2_results: list[tuple[dict[str, Any], float | None, bool]] = []
    for s in top3:
        ev = eval_and_log(s, "stage2_confirm", 3)
        cost = ev["servingWallMedian"] if ev["qualityPass"] else None
        stage2_results.append((s, cost, ev["qualityPass"]))

    passing_stage2 = sorted(
        [(s, c) for s, c, ok in stage2_results if ok and c is not None],
        key=lambda x: x[1],
    )
    if passing_stage2:
        selected, sel_cost = passing_stage2[0]
    elif passing_stage1:
        selected, sel_cost = passing_stage1[0]
    else:
        selected = {"useDefaults": True, "id": "llama_defaults"}
        sel_cost = None

    search_wall_ms = (time.perf_counter() - t_arm0) * 1000.0
    return {
        "arm": arm,
        "modelId": model_id,
        "runsCharged": runs_used,
        "searchWallMs": round6(search_wall_ms),
        "stage1SetupsCount": len(stage1_results),
        "stage2SetupsCount": len(stage2_results),
        "selectedSetupId": selected["id"],
        "selectedSetup": selected,
        "selectedStage2MedianServingWallMs": round6(sel_cost) if sel_cost is not None else None,
    }


def compare_arms(
    cand_vals: list[float],
    base_vals: list[float],
    cand_pass: bool,
    base_pass: bool,
    floor: float,
    seed: int,
    cand_half2: list[float],
    base_half2: list[float],
) -> dict[str, Any]:
    if not cand_pass:
        return {"verdict": "NOT_PROMOTED", "reason": "CANDIDATE_QUALITY_FAIL", "relativeReduction": None}
    if not base_pass:
        return {"verdict": "PROMOTED", "reason": "BASELINE_QUALITY_FAIL", "relativeReduction": None}
    sc = summarize(cand_vals, seed + 11)
    sb = summarize(base_vals, seed + 17)
    rel = (sb["median"] - sc["median"]) / max(sb["median"], 1e-9)
    ci_no_overlap = sc["ciHigh"] < sb["ciLow"]
    h2_c = median(cand_half2)
    h2_b = median(base_half2)
    h2_rel = (h2_b - h2_c) / max(h2_b, 1e-9)
    h2_confirmed = h2_rel >= floor
    promoted = (rel >= floor) and ci_no_overlap and h2_confirmed
    return {
        "verdict": "PROMOTED" if promoted else "NOT_PROMOTED",
        "relativeReduction": round6(rel),
        "half2RelativeReduction": round6(h2_rel),
        "ciNonOverlapping": ci_no_overlap,
        "half2Confirmed": h2_confirmed,
        "meetsFloor": rel >= floor,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", required=True)
    parser.add_argument("--rerun-invalid-blocks", action="store_true")
    args = parser.parse_args()
    if args.rerun_invalid_blocks:
        rerun_invalid_blocks_once(Path(args.root).resolve())
        return
    root = Path(args.root).resolve()
    here = root / "hw/llama-cpu-inference-runner"
    proto_path = here / "m670_protocol.json"
    advice_path = here / "m670_ai_advice.json"

    proto = json.loads(proto_path.read_text())
    advice = json.loads(advice_path.read_text())
    advice_sha = sha256_file(advice_path)
    if advice_sha != proto["aiAdviceDisclosure"]["sha256"]:
        raise SystemExit(f"AI advice sha256 mismatch: {advice_sha}")

    protocol_sha = sha256_hex(canonical_json(proto))
    freeze_commit = subprocess.run(
        ["git", "-C", str(root), "rev-parse", "HEAD"], capture_output=True, text=True, check=True
    ).stdout.strip()

    valid_space = build_valid_space(proto)
    ai_setup = map_ai_advice_to_setup(advice)
    valid_ids = {s["id"] for s in valid_space}
    if ai_setup["id"] not in valid_ids:
        raise SystemExit(f"AI advice primary setup {ai_setup['id']} not in valid space!")

    runner = ServerRunner(root)
    host = host_details()
    contaminated_blocks: list[dict[str, Any]] = []
    max_load1 = float(proto["contaminationRule"]["maxPreBlockLoad1"])
    max_ext_cpu = float(proto["contaminationRule"]["maxExternalProcessCpuPct"])

    print(f"[M670] Waiting for idle host (load1 <= {max_load1}, ext_cpu <= {max_ext_cpu}%)...", flush=True)
    idle_info = wait_until_idle(max_load1, max_ext_cpu)
    print(f"[M670] Host state: {idle_info}", flush=True)

    # Phase 1: Quality stability proof (pre-held-out)
    print("[M670] Phase 1: Quality stability proof (3 models x 6 setups x 5 repeats)...", flush=True)
    qual_proof = run_quality_stability_proof(runner, ai_setup, proto["models"])
    print(
        f"[M670] Quality proof: pairDisagreementRate={qual_proof['pairDisagreementRate']} "
        f"trialFlipRate={qual_proof['trialFlipRate']} passed={qual_proof['passed']}",
        flush=True,
    )
    if not qual_proof["passed"]:
        out_path = root / "src/lib/autonomous-heterogeneous-compute/receipts/m670-quality-abort.json"
        out_path.write_text(json.dumps({"aborted": True, "qualityStabilityProof": qual_proof}, indent=2))
        raise SystemExit("ABORT: Quality check unstable before held-out run!")

    # Phase 2: A/A noise floor
    print("[M670] Phase 2: A/A noise floor...", flush=True)
    wait_until_idle(max_load1, max_ext_cpu)
    aa_noise = run_aa_noise_floor(runner, seed=67001)
    floor = aa_noise["establishedFloor"]
    print(f"[M670] Noise floor: {floor:.4f} (aaRelDiff={aa_noise['aaRelativeDiff']:.4f})", flush=True)

    # Draw held-out seed AFTER protocol hash and freeze commit
    held_out_seed = secrets.randbelow(2**31 - 1) + 1
    rng_ho = random.Random(held_out_seed)
    held_out_tasks: dict[str, dict[str, Any]] = {}
    for pat_id, variants in HELDOUT_POOLS.items():
        held_out_tasks[pat_id] = rng_ho.choice(variants)
    held_out_prompts_sha = sha256_hex(canonical_json(held_out_tasks))
    print(f"[M670] Held-out seed drawn after freeze: {held_out_seed} promptsSha={held_out_prompts_sha[:12]}", flush=True)

    # Phase 3: Search phase (3 models x 4 active arms, trial-level logging)
    print("[M670] Phase 3: Fair tuning search (3 models x 4 active arms x 24 runs)...", flush=True)
    search_trials: list[dict[str, Any]] = []
    search_summaries: dict[str, dict[str, Any]] = {}
    selected_setups: dict[str, dict[str, dict[str, Any]]] = {}

    for m_idx, mid in enumerate(proto["models"]):
        selected_setups[mid] = {
            "DEFAULTS": {"useDefaults": True, "id": "llama_defaults"},
            "AI_ADVICE": ai_setup,
        }
        search_summaries[mid] = {
            "DEFAULTS": {"arm": "DEFAULTS", "modelId": mid, "runsCharged": 0, "searchWallMs": 0.0, "selectedSetupId": "llama_defaults"},
            "AI_ADVICE": {"arm": "AI_ADVICE", "modelId": mid, "runsCharged": 0, "searchWallMs": 0.0, "selectedSetupId": ai_setup["id"]},
        }
        for a_idx, arm in enumerate(["EXPERT_SCRIPTED", "OPTUNA", "RANDOM_SEARCH", "SHIYAN_EARLY_STOP"]):
            wait_until_idle(max_load1, max_ext_cpu)
            print(f"  [search] model={mid} arm={arm}...", flush=True)
            s_res = search_arm_for_model(
                runner,
                arm,
                mid,
                valid_space,
                seed=670100 + m_idx * 100 + a_idx * 10,
                trial_log=search_trials,
            )
            search_summaries[mid][arm] = s_res
            selected_setups[mid][arm] = s_res["selectedSetup"]
            print(
                f"    -> selected={s_res['selectedSetupId']} runs={s_res['runsCharged']} "
                f"searchMs={s_res['searchWallMs']:.1f} stage2Med={s_res['selectedStage2MedianServingWallMs']}",
                flush=True,
            )

    # Phase 4: Held-out evaluation (3 models x 4 traffic patterns, 2 interleaved halves x 3 repeats = 6 repeats/case)
    print("[M670] Phase 4: Interleaved held-out evaluation (12 cases x 6 arms x 6 repeats)...", flush=True)
    arm_ids = [a["id"] for a in proto["arms"]]
    pattern_ids = [p["id"] for p in proto["trafficPatterns"]]
    held_out_raw: dict[str, dict[str, dict[str, Any]]] = {}

    for mid in proto["models"]:
        held_out_raw[mid] = {
            pat: {arm: {"half1": [], "half2": [], "loadMs": [], "cpuMs": [], "rssKb": [], "passes": []} for arm in arm_ids}
            for pat in pattern_ids
        }
        for half_idx in [0, 1]:
            half_key = "half1" if half_idx == 0 else "half2"
            arm_order = list(arm_ids)
            rng_ho.shuffle(arm_order)
            clean_committed = False
            for attempt in range(1, 5):
                idle_st = wait_until_idle(max_load1, max_ext_cpu)
                if idle_st.get("timedOut"):
                    contaminated_blocks.append({
                        "modelId": mid,
                        "half": half_key,
                        "attempt": attempt,
                        "load1After": idle_st["load1"],
                        "offenders": idle_st.get("heavy", []),
                        "reason": "IDLE_WAIT_TIMEOUT",
                        "timestampUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                    })
                    continue
                block_data: dict[str, dict[str, Any]] = {}
                contaminated = False
                offenders: list[dict[str, Any]] = []
                for arm in arm_order:
                    setup = selected_setups[mid][arm]
                    proc, port, load_ms = runner.start(mid, setup)
                    arm_pids = {proc.pid}
                    block_data[arm] = {"loadMs": round6(load_ms), "patterns": {}}
                    try:
                        for pat in pattern_ids:
                            task = held_out_tasks[pat]
                            reps = [runner.request_once(proc, port, task) for _ in range(3)]
                            block_data[arm]["patterns"][pat] = reps
                    finally:
                        runner.stop(proc)
                    ext = external_heavy_processes(arm_pids, max_ext_cpu)
                    if ext:
                        contaminated = True
                        offenders.extend(ext)
                if contaminated:
                    contaminated_blocks.append({
                        "modelId": mid,
                        "half": half_key,
                        "attempt": attempt,
                        "load1After": read_load1(),
                        "offenders": offenders,
                        "timestampUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                    })
                    print(f"  [contaminated] discarded {mid} {half_key} attempt={attempt}", flush=True)
                    continue
                # Commit clean block data (only reached when uncontaminated and not timed out)
                clean_committed = True
                for arm in arm_ids:
                    b_arm = block_data[arm]
                    for pat in pattern_ids:
                        cell = held_out_raw[mid][pat][arm]
                        cell["loadMs"].append(b_arm["loadMs"])
                        for r in b_arm["patterns"][pat]:
                            cell[half_key].append(r["servingWallMs"])
                            cell["cpuMs"].append(r["servingCpuMs"])
                            cell["rssKb"].append(r["peakRssKb"])
                            cell["passes"].append(r["qualityPass"])
                break
        print(f"  [held-out] completed model={mid}", flush=True)

    # Phase 5: Summarize cases, aggregate across 12 cases, compute amortization and thresholds
    cases: list[dict[str, Any]] = []
    case_seed = 670500
    for mid in proto["models"]:
        for pat in pattern_ids:
            case_seed += 20
            arm_rows: dict[str, Any] = {}
            for arm in arm_ids:
                cell = held_out_raw[mid][pat][arm]
                walls = cell["half1"] + cell["half2"]
                cpus = cell["cpuMs"]
                rss = cell["rssKb"]
                loads = cell["loadMs"]
                q_pass = all(cell["passes"]) and len(cell["passes"]) == 6
                arm_rows[arm] = {
                    "setupId": selected_setups[mid][arm]["id"],
                    "qualityPass": q_pass,
                    "passCount": sum(1 for p in cell["passes"] if p),
                    "totalTrials": len(cell["passes"]),
                    "servingWallStats": summarize(walls, case_seed + 1),
                    "servingCpuStats": summarize(cpus, case_seed + 2),
                    "loadMsMedian": round6(median(loads)),
                    "totalWallMedian": round6(median(loads) + median(walls)),
                    "peakRssKbMedian": round6(median(rss)),
                    "rawHalf1": cell["half1"],
                    "rawHalf2": cell["half2"],
                }
            # Compare SHIYAN_EARLY_STOP vs DEFAULTS and vs each free alternative on this case
            sh_cell = held_out_raw[mid][pat]["SHIYAN_EARLY_STOP"]
            sh_walls = sh_cell["half1"] + sh_cell["half2"]
            sh_pass = arm_rows["SHIYAN_EARLY_STOP"]["qualityPass"]
            comparisons: dict[str, Any] = {}
            for other in ["DEFAULTS", "AI_ADVICE", "EXPERT_SCRIPTED", "OPTUNA", "RANDOM_SEARCH"]:
                o_cell = held_out_raw[mid][pat][other]
                comparisons[f"vs_{other}"] = compare_arms(
                    sh_walls,
                    o_cell["half1"] + o_cell["half2"],
                    sh_pass,
                    arm_rows[other]["qualityPass"],
                    floor,
                    case_seed + 3,
                    sh_cell["half2"],
                    o_cell["half2"],
                )
            # Determine best free alternative on this case (lowest passing serving wall median)
            passing_free = [
                (a, arm_rows[a]["servingWallStats"]["median"])
                for a in ["AI_ADVICE", "EXPERT_SCRIPTED", "OPTUNA", "RANDOM_SEARCH"]
                if arm_rows[a]["qualityPass"]
            ]
            best_free_arm = min(passing_free, key=lambda x: x[1])[0] if passing_free else None
            vs_best_free = comparisons[f"vs_{best_free_arm}"] if best_free_arm else None
            cases.append({
                "caseId": f"{mid}__{pat}",
                "modelId": mid,
                "trafficPattern": pat,
                "promptId": held_out_tasks[pat]["id"],
                "arms": arm_rows,
                "bestFreeAlternative": best_free_arm,
                "shiyanComparisons": comparisons,
                "shiyanBeatBestFree": bool(vs_best_free and vs_best_free["verdict"] == "PROMOTED"),
                "shiyanBeatDefaults": comparisons["vs_DEFAULTS"]["verdict"] == "PROMOTED",
            })

    # Aggregate across all 12 cases per arm
    aggregate_arms: dict[str, Any] = {}
    for arm in arm_ids:
        case_wall_meds = [c["arms"][arm]["servingWallStats"]["median"] for c in cases]
        case_cpu_meds = [c["arms"][arm]["servingCpuStats"]["median"] for c in cases]
        case_rss_meds = [c["arms"][arm]["peakRssKbMedian"] for c in cases]
        case_load_meds = [c["arms"][arm]["loadMsMedian"] for c in cases]
        q_fails = sum(1 for c in cases if not c["arms"][arm]["qualityPass"])
        total_search_runs = sum(search_summaries[m][arm]["runsCharged"] for m in proto["models"])
        total_search_ms = sum(search_summaries[m][arm]["searchWallMs"] for m in proto["models"])
        mean_search_ms_per_model = total_search_ms / len(proto["models"])
        med_wall = median(case_wall_meds)
        amortized = {
            str(n): round6(med_wall + (mean_search_ms_per_model / n))
            for n in proto["plannedJobCounts"]
        }
        aggregate_arms[arm] = {
            "totalSearchRuns": total_search_runs,
            "totalSearchWallMs": round6(total_search_ms),
            "meanSearchWallMsPerModel": round6(mean_search_ms_per_model),
            "heldOutQualityFailures": q_fails,
            "servingWallAcross12Cases": summarize(case_wall_meds, 670900),
            "servingCpuAcross12Cases": summarize(case_cpu_meds, 670901),
            "loadMsAcross12Cases": summarize(case_load_meds, 670902),
            "peakRssKbAcross12Cases": summarize(case_rss_meds, 670903),
            "amortizedPrimaryMsByJobs": amortized,
        }

    # Evaluate the 4 frozen success thresholds
    def_med = aggregate_arms["DEFAULTS"]["servingWallAcross12Cases"]["median"]
    sh_agg = aggregate_arms["SHIYAN_EARLY_STOP"]
    sh_med = sh_agg["servingWallAcross12Cases"]["median"]

    reduction_vs_defaults_by_n: dict[str, float] = {}
    for n in proto["plannedJobCounts"]:
        ns = str(n)
        sh_am = sh_agg["amortizedPrimaryMsByJobs"][ns]
        reduction_vs_defaults_by_n[ns] = round6((def_med - sh_am) / max(def_med, 1e-9))

    # Break-even vs DEFAULTS
    saving_vs_def = def_med - sh_med
    breakeven_vs_defaults = (
        math.ceil(sh_agg["meanSearchWallMsPerModel"] / saving_vs_def)
        if saving_vs_def > 0
        else None
    )

    # Best free alternative on aggregate median primary cost (with 0 quality failures)
    free_candidates = [
        (a, aggregate_arms[a]["servingWallAcross12Cases"]["median"])
        for a in ["AI_ADVICE", "EXPERT_SCRIPTED", "OPTUNA", "RANDOM_SEARCH"]
        if aggregate_arms[a]["heldOutQualityFailures"] == 0
    ]
    best_free_overall = min(free_candidates, key=lambda x: x[1])[0] if free_candidates else "EXPERT_SCRIPTED"
    best_free_med = aggregate_arms[best_free_overall]["servingWallAcross12Cases"]["median"]
    rel_vs_best_free = round6((best_free_med - sh_med) / max(best_free_med, 1e-9))
    sh_ci = sh_agg["servingWallAcross12Cases"]
    bf_ci = aggregate_arms[best_free_overall]["servingWallAcross12Cases"]
    ci_no_overlap_best_free = sh_ci["ciHigh"] < bf_ci["ciLow"]
    saving_vs_bf = best_free_med - sh_med
    extra_search_vs_bf = sh_agg["meanSearchWallMsPerModel"] - aggregate_arms[best_free_overall]["meanSearchWallMsPerModel"]
    if saving_vs_bf > 0:
        breakeven_vs_best_free = 1 if extra_search_vs_bf <= 0 else math.ceil(extra_search_vs_bf / saving_vs_bf)
    else:
        breakeven_vs_best_free = None

    wins_vs_defaults = sum(1 for c in cases if c["shiyanBeatDefaults"])
    wins_vs_best_free = sum(1 for c in cases if c["shiyanBeatBestFree"])
    win_rate_vs_best_free = round6(wins_vs_best_free / len(cases))
    win_rate_vs_defaults = round6(wins_vs_defaults / len(cases))

    t1_pass = all(v >= 0.10 for v in reduction_vs_defaults_by_n.values())
    t2_pass = (rel_vs_best_free >= max(0.03, floor)) and ci_no_overlap_best_free
    t3_pass = win_rate_vs_best_free >= 0.70
    t4_pass = sh_agg["heldOutQualityFailures"] == 0

    overall_verdict = "WIN" if (t1_pass and t2_pass and t3_pass and t4_pass) else "NO_WIN"

    receipt_body: dict[str, Any] = {
        "receiptKind": "M670_FAIR_CPU_LLM_TUNING_RECEIPT",
        "evidenceClass": "CPU_LIVE_MEASURED_LLAMA_SERVER",
        "hashingShowsIntegrityOnly": True,
        "milestone": "M670",
        "substrate": "CPU_LIVE",
        "gpuTpuStatus": "NOT_AVAILABLE",
        "virtualChipStatus": "OFF_FOR_M670",
        "memoryStatus": "OFF_FOR_M670",
        "customerSavingsStatus": "UNMEASURED_UNTIL_CUSTOMER_RUN",
        "machineTransfer": "UNTESTED_SINGLE_HOST",
        "m671ThreeMachineGoalMet": False,
        "billingWritesEnabled": False,
        "autoBillingAllowed": False,
        "autoMergeAllowed": False,
        "honestyFooter": HONESTY_FOOTER,
        "host": host,
        "pins": runner.pins,
        "protocol": proto,
        "protocolSha256": protocol_sha,
        "freezeCommit": freeze_commit,
        "heldOutSeedAfterFreeze": held_out_seed,
        "heldOutPromptsSha256": held_out_prompts_sha,
        "heldOutTasks": held_out_tasks,
        "aiAdvice": {
            "sha256": advice_sha,
            "primarySetup": ai_setup,
            "alternativesSwappedIn": False,
            "topologyInspectionDisclosure": proto["aiAdviceDisclosure"]["topologyNote"],
        },
        "qualityStabilityProof": qual_proof,
        "noiseFloor": aa_noise,
        "contaminatedBlocks": contaminated_blocks,
        "searchSummaries": search_summaries,
        "searchTrials": search_trials,
        "heldOutCases": cases,
        "aggregateArms": aggregate_arms,
        "thresholds": {
            "overallVerdict": overall_verdict,
            "reductionVsDefaultsByJobs": reduction_vs_defaults_by_n,
            "threshold1_10pctVsDefaultsAllJobCounts": t1_pass,
            "bestFreeAlternativeOverall": best_free_overall,
            "relativeReductionVsBestFree": rel_vs_best_free,
            "ciNonOverlappingVsBestFree": ci_no_overlap_best_free,
            "threshold2_3pctVsBestFreeOutsideNoise": t2_pass,
            "heldOutWinsVsBestFree": wins_vs_best_free,
            "heldOutWinsVsDefaults": wins_vs_defaults,
            "heldOutCasesTotal": len(cases),
            "heldOutWinRateVsBestFree": win_rate_vs_best_free,
            "heldOutWinRateVsDefaults": win_rate_vs_defaults,
            "threshold3_70pctHeldOutWinRate": t3_pass,
            "shiyanQualityFailures": sh_agg["heldOutQualityFailures"],
            "threshold4_zeroQualityFailures": t4_pass,
            "breakevenJobsVsDefaults": breakeven_vs_defaults,
            "breakevenJobsVsBestFree": breakeven_vs_best_free,
        },
        "totalRealServerRequests": runner.total_requests,
        "nonWinsRetained": True,
    }
    receipt_sha = sha256_hex(canonical_json(receipt_body))
    receipt = dict(receipt_body)
    receipt["receiptSha256"] = receipt_sha

    out_path = root / "src/lib/autonomous-heterogeneous-compute/receipts/m670-fair-tuning-receipt.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(receipt, indent=2) + "\n")
    print(f"[M670] DONE verdict={overall_verdict} receiptSha256={receipt_sha[:12]} requests={runner.total_requests}", flush=True)



def rerun_invalid_blocks_once(root: Path) -> None:
    """Rerun ONLY blocks that had no clean attempt (attempt 3 contaminated) once more (attempt 4)
    using the exact frozen setups, held-out prompts, and arm order, preserving original raw data."""
    receipt_path = root / "src/lib/autonomous-heterogeneous-compute/receipts/m670-fair-tuning-receipt.json"
    receipt = json.loads(receipt_path.read_text())
    proto = receipt["protocol"]
    runner = ServerRunner(root)
    max_load1 = float(proto["contaminationRule"]["maxPreBlockLoad1"])
    max_ext_cpu = float(proto["contaminationRule"]["maxExternalProcessCpuPct"])

    # Identify invalid blocks purely from contamination log (attempt == 3 contaminated)
    invalid_set = {
        (c["modelId"], c["half"])
        for c in receipt["contaminatedBlocks"]
        if c.get("attempt") == 3
    }
    if not invalid_set:
        print("[M670-RERUN] No invalid blocks found.")
        return
    print(f"[M670-RERUN] Invalid blocks to rerun once (attempt 4): {sorted(invalid_set)}", flush=True)

    # Preserve original raw data before modifying anything
    if "originalPreRerunHeldOutCases" not in receipt:
        receipt["originalPreRerunHeldOutCases"] = json.loads(json.dumps(receipt["heldOutCases"]))
        receipt["originalPreRerunAggregateArms"] = json.loads(json.dumps(receipt["aggregateArms"]))
        receipt["originalPreRerunThresholds"] = json.loads(json.dumps(receipt["thresholds"]))

    # Reconstruct exact frozen arm order from heldOutSeedAfterFreeze
    rng_ho = random.Random(int(receipt["heldOutSeedAfterFreeze"]))
    for pat_id in HELDOUT_POOLS:
        rng_ho.choice(HELDOUT_POOLS[pat_id])  # advance RNG identically to Phase 2->4
    arm_ids = [a["id"] for a in proto["arms"]]
    pattern_ids = [p["id"] for p in proto["trafficPatterns"]]
    held_out_tasks = receipt["heldOutTasks"]
    selected_setups: dict[str, dict[str, dict[str, Any]]] = {}
    for mid in proto["models"]:
        selected_setups[mid] = {
            "DEFAULTS": {"useDefaults": True, "id": "llama_defaults"},
            "AI_ADVICE": receipt["aiAdvice"]["primarySetup"],
        }
        for arm in ["EXPERT_SCRIPTED", "OPTUNA", "RANDOM_SEARCH", "SHIYAN_EARLY_STOP"]:
            selected_setups[mid][arm] = receipt["searchSummaries"][mid][arm]["selectedSetup"]

    # Map existing case data back into held_out_raw structure
    case_by_id = {c["caseId"]: c for c in receipt["heldOutCases"]}
    rerun_records: list[dict[str, Any]] = []
    inconclusive_blocks: set[tuple[str, str]] = set()

    for mid in proto["models"]:
        for half_idx in [0, 1]:
            half_key = "half1" if half_idx == 0 else "half2"
            arm_order = list(arm_ids)
            rng_ho.shuffle(arm_order)
            if (mid, half_key) not in invalid_set:
                continue
            print(f"[M670-RERUN] Waiting for idle host for {mid} {half_key} (attempt 4)...", flush=True)
            idle_st = wait_until_idle(max_load1, max_ext_cpu, max_wait_s=600)
            if idle_st.get("timedOut"):
                inconclusive_blocks.add((mid, half_key))
                rerun_records.append({
                    "modelId": mid, "half": half_key, "attempt": 4,
                    "status": "INCONCLUSIVE_IDLE_TIMEOUT", "idleState": idle_st,
                    "armOrder": arm_order,
                    "timestampUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                })
                continue
            block_data: dict[str, dict[str, Any]] = {}
            contaminated = False
            offenders: list[dict[str, Any]] = []
            for arm in arm_order:
                setup = selected_setups[mid][arm]
                proc, port, load_ms = runner.start(mid, setup)
                arm_pids = {proc.pid}
                block_data[arm] = {"loadMs": round6(load_ms), "patterns": {}}
                try:
                    for pat in pattern_ids:
                        task = held_out_tasks[pat]
                        reps = [runner.request_once(proc, port, task) for _ in range(3)]
                        block_data[arm]["patterns"][pat] = reps
                finally:
                    runner.stop(proc)
                ext = external_heavy_processes(arm_pids, max_ext_cpu)
                if ext:
                    contaminated = True
                    offenders.extend(ext)
            if contaminated:
                inconclusive_blocks.add((mid, half_key))
                rerun_records.append({
                    "modelId": mid, "half": half_key, "attempt": 4,
                    "status": "INCONCLUSIVE_CONTAMINATED", "load1After": read_load1(),
                    "offenders": offenders, "armOrder": arm_order,
                    "timestampUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                })
                continue
            # Clean attempt 4! Update rawHalf1 or rawHalf2 and recompute stats for this model's 4 patterns
            rerun_records.append({
                "modelId": mid, "half": half_key, "attempt": 4,
                "status": "CLEAN_COMMITTED", "idleState": idle_st,
                "load1After": read_load1(), "armOrder": arm_order,
                "timestampUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            })
            for pat in pattern_ids:
                c = case_by_id[f"{mid}__{pat}"]
                for arm in arm_ids:
                    row = c["arms"][arm]
                    reps = block_data[arm]["patterns"][pat]
                    raw_key = "rawHalf1" if half_key == "half1" else "rawHalf2"
                    row[raw_key] = [r["servingWallMs"] for r in reps]
                    row[f"_{half_key}_cpus"] = [r["servingCpuMs"] for r in reps]
                    row[f"_{half_key}_rss"] = [r["peakRssKb"] for r in reps]
                    row[f"_{half_key}_load"] = block_data[arm]["loadMs"]
                    row[f"_{half_key}_passes"] = [r["qualityPass"] for r in reps]
            print(f"  [M670-RERUN] CLEAN_COMMITTED {mid} {half_key}", flush=True)

    # Recompute stats, comparisons, aggregateArms, and thresholds from updated cases
    floor = receipt["noiseFloor"]["establishedFloor"]
    case_seed = 670500
    for c in receipt["heldOutCases"]:
        case_seed += 20
        mid = c["modelId"]
        is_inconclusive = ((mid, "half1") in inconclusive_blocks) or ((mid, "half2") in inconclusive_blocks)
        c["inconclusive"] = is_inconclusive
        for arm in arm_ids:
            row = c["arms"][arm]
            walls = row["rawHalf1"] + row["rawHalf2"]
            row["servingWallStats"] = summarize(walls, case_seed + 1)
            # Update CPU, RSS, load, passes if rerun populated them
            cpus_new = row.pop("_half1_cpus", None)
            cpus_new2 = row.pop("_half2_cpus", None)
            if cpus_new is not None and cpus_new2 is not None:
                row["servingCpuStats"] = summarize(cpus_new + cpus_new2, case_seed + 2)
            elif cpus_new is not None or cpus_new2 is not None:
                sub = cpus_new if cpus_new is not None else cpus_new2
                row["servingCpuStats"] = summarize(sub, case_seed + 2)
            rss1 = row.pop("_half1_rss", None)
            rss2 = row.pop("_half2_rss", None)
            if rss1 is not None or rss2 is not None:
                row["peakRssKbMedian"] = round6(median((rss1 or []) + (rss2 or [])))
            l1 = row.pop("_half1_load", None)
            l2 = row.pop("_half2_load", None)
            if l1 is not None or l2 is not None:
                loads = [x for x in [l1, l2] if x is not None]
                row["loadMsMedian"] = round6(median(loads))
                row["totalWallMedian"] = round6(row["loadMsMedian"] + row["servingWallStats"]["median"])
            p1 = row.pop("_half1_passes", None)
            p2 = row.pop("_half2_passes", None)
            if p1 is not None and p2 is not None:
                all_p = p1 + p2
                row["passCount"] = sum(1 for x in all_p if x)
                row["qualityPass"] = all(all_p) and len(all_p) == 6
            elif p1 is not None:
                # half2 kept from clean original
                if not all(p1):
                    row["qualityPass"] = False
            elif p2 is not None:
                if not all(p2):
                    row["qualityPass"] = False

        sh_row = c["arms"]["SHIYAN_EARLY_STOP"]
        sh_walls = sh_row["rawHalf1"] + sh_row["rawHalf2"]
        comparisons: dict[str, Any] = {}
        for other in ["DEFAULTS", "AI_ADVICE", "EXPERT_SCRIPTED", "OPTUNA", "RANDOM_SEARCH"]:
            o_row = c["arms"][other]
            if is_inconclusive:
                comparisons[f"vs_{other}"] = {"verdict": "INCONCLUSIVE", "reason": "CONTAMINATED_BLOCK", "relativeReduction": None}
            else:
                comparisons[f"vs_{other}"] = compare_arms(
                    sh_walls, o_row["rawHalf1"] + o_row["rawHalf2"],
                    sh_row["qualityPass"], o_row["qualityPass"],
                    floor, case_seed + 3, sh_row["rawHalf2"], o_row["rawHalf2"],
                )
        passing_free = [
            (a, c["arms"][a]["servingWallStats"]["median"])
            for a in ["AI_ADVICE", "EXPERT_SCRIPTED", "OPTUNA", "RANDOM_SEARCH"]
            if c["arms"][a]["qualityPass"]
        ]
        best_free = min(passing_free, key=lambda x: x[1])[0] if passing_free else None
        c["bestFreeAlternative"] = best_free
        c["shiyanComparisons"] = comparisons
        c["shiyanBeatBestFree"] = (not is_inconclusive) and bool(best_free and comparisons[f"vs_{best_free}"]["verdict"] == "PROMOTED")
        c["shiyanBeatDefaults"] = (not is_inconclusive) and (comparisons["vs_DEFAULTS"]["verdict"] == "PROMOTED")

    # Recompute aggregateArms and thresholds
    cases = receipt["heldOutCases"]
    clean_cases = [c for c in cases if not c.get("inconclusive")]
    for arm in arm_ids:
        case_wall_meds = [c["arms"][arm]["servingWallStats"]["median"] for c in clean_cases]
        case_cpu_meds = [c["arms"][arm]["servingCpuStats"]["median"] for c in clean_cases]
        case_rss_meds = [c["arms"][arm]["peakRssKbMedian"] for c in clean_cases]
        case_load_meds = [c["arms"][arm]["loadMsMedian"] for c in clean_cases]
        q_fails = sum(1 for c in clean_cases if not c["arms"][arm]["qualityPass"])
        agg = receipt["aggregateArms"][arm]
        agg["heldOutQualityFailures"] = q_fails
        agg["servingWallAcross12Cases"] = summarize(case_wall_meds, 670900)
        agg["servingCpuAcross12Cases"] = summarize(case_cpu_meds, 670901)
        agg["loadMsAcross12Cases"] = summarize(case_load_meds, 670902)
        agg["peakRssKbAcross12Cases"] = summarize(case_rss_meds, 670903)
        med_wall = median(case_wall_meds)
        agg["amortizedPrimaryMsByJobs"] = {
            str(n): round6(med_wall + (agg["meanSearchWallMsPerModel"] / n))
            for n in proto["plannedJobCounts"]
        }

    def_med = receipt["aggregateArms"]["DEFAULTS"]["servingWallAcross12Cases"]["median"]
    sh_agg = receipt["aggregateArms"]["SHIYAN_EARLY_STOP"]
    sh_med = sh_agg["servingWallAcross12Cases"]["median"]
    red_by_n = {
        str(n): round6((def_med - sh_agg["amortizedPrimaryMsByJobs"][str(n)]) / max(def_med, 1e-9))
        for n in proto["plannedJobCounts"]
    }
    saving_vs_def = def_med - sh_med
    be_def = math.ceil(sh_agg["meanSearchWallMsPerModel"] / saving_vs_def) if saving_vs_def > 0 else None
    free_cands = [
        (a, receipt["aggregateArms"][a]["servingWallAcross12Cases"]["median"])
        for a in ["AI_ADVICE", "EXPERT_SCRIPTED", "OPTUNA", "RANDOM_SEARCH"]
        if receipt["aggregateArms"][a]["heldOutQualityFailures"] == 0
    ]
    bf_arm = min(free_cands, key=lambda x: x[1])[0] if free_cands else "EXPERT_SCRIPTED"
    bf_med = receipt["aggregateArms"][bf_arm]["servingWallAcross12Cases"]["median"]
    rel_bf = round6((bf_med - sh_med) / max(bf_med, 1e-9))
    ci_no_ov = sh_agg["servingWallAcross12Cases"]["ciHigh"] < receipt["aggregateArms"][bf_arm]["servingWallAcross12Cases"]["ciLow"]
    saving_bf = bf_med - sh_med
    extra_bf = sh_agg["meanSearchWallMsPerModel"] - receipt["aggregateArms"][bf_arm]["meanSearchWallMsPerModel"]
    be_bf = (1 if extra_bf <= 0 else math.ceil(extra_bf / saving_bf)) if saving_bf > 0 else None
    wins_def = sum(1 for c in clean_cases if c["shiyanBeatDefaults"])
    wins_bf = sum(1 for c in clean_cases if c["shiyanBeatBestFree"])
    t1 = (len(inconclusive_blocks) == 0) and all(v >= 0.10 for v in red_by_n.values())
    t2 = (len(inconclusive_blocks) == 0) and (rel_bf >= max(0.03, floor)) and ci_no_ov
    t3 = (len(inconclusive_blocks) == 0) and (wins_bf / max(len(cases), 1) >= 0.70)
    t4 = sh_agg["heldOutQualityFailures"] == 0
    verdict = "INCONCLUSIVE" if inconclusive_blocks else ("WIN" if (t1 and t2 and t3 and t4) else "NO_WIN")

    receipt["thresholds"] = {
        "overallVerdict": verdict,
        "reductionVsDefaultsByJobs": red_by_n,
        "threshold1_10pctVsDefaultsAllJobCounts": t1,
        "bestFreeAlternativeOverall": bf_arm,
        "relativeReductionVsBestFree": rel_bf,
        "ciNonOverlappingVsBestFree": ci_no_ov,
        "threshold2_3pctVsBestFreeOutsideNoise": t2,
        "heldOutWinsVsBestFree": wins_bf,
        "heldOutWinsVsDefaults": wins_def,
        "heldOutCasesTotal": len(cases),
        "heldOutInconclusiveCases": len(cases) - len(clean_cases),
        "heldOutWinRateVsBestFree": round6(wins_bf / max(len(cases), 1)),
        "heldOutWinRateVsDefaults": round6(wins_def / max(len(cases), 1)),
        "threshold3_70pctHeldOutWinRate": t3,
        "shiyanQualityFailures": sh_agg["heldOutQualityFailures"],
        "threshold4_zeroQualityFailures": t4,
        "breakevenJobsVsDefaults": be_def,
        "breakevenJobsVsBestFree": be_bf,
    }
    receipt["runnerDefectAndRerunDisclosure"] = {
        "defect": "In the frozen runner commit d3314edb, Phase 4 ran range(1, 4) (3 attempts) instead of 4 (1 initial + maxRetriesPerBlock=3), fell through and committed attempt 3 even when contaminated, and wait_until_idle returned after 300s with timedOut=True without aborting or recording per-block timeout status. Additionally, the initial run used ps -eo pcpu (process lifetime average), so contamination detection was approximate and flagged decaying lifetime CPU of sand-host/host-main.cjs and ps itself.",
        "invalidBlocksIdentifiedBeforeViewingScores": sorted([f"{m}:{h}" for m, h in invalid_set]),
        "attempt4RerunUnderFlock": rerun_records,
        "inconclusiveBlocksAfterAttempt4": sorted([f"{m}:{h}" for m, h in inconclusive_blocks]),
        "originalRawDataPreserved": True,
        "instantaneousProcStatUsedForAttempt4": True,
        "initialRunPerBlockIdleTimeoutRecorded": False,
    }
    receipt["totalRealServerRequests"] = int(receipt["totalRealServerRequests"]) + runner.total_requests
    body = {k: v for k, v in receipt.items() if k != "receiptSha256"}
    receipt["receiptSha256"] = sha256_hex(canonical_json(body))
    receipt_path.write_text(json.dumps(receipt, indent=2) + "\n")
    print(f"[M670-RERUN] DONE verdict={verdict} inconclusive={len(inconclusive_blocks)} receiptSha256={receipt['receiptSha256'][:12]}", flush=True)


if __name__ == "__main__":
    main()

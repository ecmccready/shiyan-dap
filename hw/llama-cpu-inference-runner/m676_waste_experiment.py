#!/usr/bin/env python3
"""M676 multiscale CPU_LIVE waste measurement runner.

Reuses pinned llama-server b13735 and Apache-2.0 GGUF models from PINS.json.
Runs Part A (first-repeat 2.02x isolation) and Part B (multiscale fit + held-out
CPU_LIVE phase measurements across cell, cluster, and single-host multi-process
global scales) strictly following the frozen m676-waste-model-protocol.json.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
import socket
import statistics
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path
from typing import Any

CLK_TCK = os.sysconf(os.sysconf_names["SC_CLK_TCK"])

TASKS: dict[str, dict[str, Any]] = {
    "short_qa": {
        "id": "m676_short_qa",
        "prompt": (
            "Record: Flight Meridian 418 departs Gate C14 at 09:20 for Denver.\n"
            "Question: Which gate does Flight Meridian 418 depart from? Answer in one short sentence."
        ),
        "maxTokens": 32,
        "requiredSubstrings": ["c14"],
    },
    "medium_extract": {
        "id": "m676_medium_extract",
        "prompt": (
            "Read the deployment report and answer the question in one or two short sentences.\n\n"
            "Report: On Tuesday morning, Service Atlas deployed build 7412 to region us-west-2 "
            "across 16 worker nodes. Steady-state memory remained at 640 MiB and p99 request "
            "latency dropped from 84 ms to 52 ms after the cache warm-up completed. The on-call "
            "engineer overseeing the rollout was Priya Nair.\n\n"
            "Question: What build number was deployed and who was the on-call engineer?"
        ),
        "maxTokens": 48,
        "requiredSubstrings": ["7412", "priya nair"],
    },
    "long_context_short_ans": {
        "id": "m676_long_context",
        "prompt": (
            "Read the three operations sections and answer the final question in one sentence.\n\n"
            "Section 1 - Cooling & Power: Facility West-3 maintained supply air temperature at 21.4 C "
            "across aisles A through F during the Tuesday maintenance window. Chilled water valves were "
            "rebalanced on row four to eliminate hot spots near top-of-rack exhaust fans. Backup generator "
            "transfer switches completed quarterly self-checks with zero voltage sags across feeds A and B.\n\n"
            "Section 2 - Observability: Trace sampling was adjusted from 5 percent to 10 percent for "
            "checkout endpoints while keeping log retention at 30 days. Alert noise fell by 38 percent "
            "after duplicate threshold rules were consolidated across the telemetry pipeline. Synthetic "
            "probes confirmed sub-25 ms median response times across all regional gateways.\n\n"
            "Section 3 - Compliance Filing: Compliance officer Mei-Ling Zhou submitted annual certificate "
            "CERT-2915 to the regional registry ahead of the October deadline. All encrypted backup drills "
            "restored cleanly within the 45-minute target window and passed checksum audits.\n\n"
            "Question: What certificate number was submitted in Section 3? Answer in one sentence."
        ),
        "maxTokens": 36,
        "requiredSubstrings": ["cert-2915"],
    },
}


def r6(v: float) -> float:
    return round(float(v), 6)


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
            comm = stat[lpar + 1 : rpar]
            parts = stat[rpar + 2 :].split()
            ticks = int(parts[11]) + int(parts[12])
            out[pid] = (ticks, comm)
        except OSError:
            continue
    return out


def measure_external_cpu(ignore_pids: set[int]) -> dict[str, Any]:
    """Measure total external CPU% over a 0.25s window via /proc/<pid>/stat."""
    s0 = _sample_proc_ticks()
    t0 = time.perf_counter()
    time.sleep(0.25)
    s1 = _sample_proc_ticks()
    dt = max(time.perf_counter() - t0, 1e-6)
    total_ext = 0.0
    heavy: list[dict[str, Any]] = []
    for pid, (ticks1, comm) in s1.items():
        if pid in ignore_pids or pid == os.getpid() or pid not in s0:
            continue
        if comm in ("ps", "llama-server"):
            continue
        dticks = ticks1 - s0[pid][0]
        pcpu = (dticks / CLK_TCK) / dt * 100.0
        if pcpu > 0.0:
            total_ext += pcpu
        if pcpu >= 25.0:
            heavy.append({"pid": pid, "comm": comm, "pcpu": round(pcpu, 2)})
    heavy.sort(key=lambda x: x["pcpu"], reverse=True)
    return {
        "externalCpuPct": round(total_ext, 2),
        "heavyExternalProcesses": heavy[:5],
    }


def wait_for_noise_gate(noise_rule: dict[str, Any], ignore_pids: set[int]) -> dict[str, Any]:
    t0 = time.perf_counter()
    max_wait = float(noise_rule["preTrialMaxWaitSec"])
    max_load = float(noise_rule["preTrialWaitIfLoad1Above"])
    max_ext = float(noise_rule["preTrialWaitIfExtCpuPctAbove"])
    while True:
        load1 = read_load1()
        ext = measure_external_cpu(ignore_pids)
        waited = time.perf_counter() - t0
        if (load1 <= max_load and ext["externalCpuPct"] <= max_ext) or waited >= max_wait:
            return {
                "load1": round(load1, 3),
                "externalCpuPct": ext["externalCpuPct"],
                "heavyExternalProcesses": ext["heavyExternalProcesses"],
                "waitedSec": round(waited, 2),
            }
        time.sleep(1.5)


def proc_counters(pid: int) -> dict[str, int]:
    try:
        st = Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()
        status = Path(f"/proc/{pid}/status").read_text()
        vcsw = nvsw = hwm = 0
        for ln in status.splitlines():
            if ln.startswith("voluntary_ctxt_switches:"):
                vcsw = int(ln.split()[1])
            elif ln.startswith("nonvoluntary_ctxt_switches:"):
                nvsw = int(ln.split()[1])
            elif ln.startswith("VmHWM:"):
                hwm = int(ln.split()[1])
        return {
            "minflt": int(st[7]),
            "majflt": int(st[9]),
            "utimeTicks": int(st[11]),
            "stimeTicks": int(st[12]),
            "vcsw": vcsw,
            "nvsw": nvsw,
            "hwmKb": hwm,
        }
    except OSError:
        return {"minflt": 0, "majflt": 0, "utimeTicks": 0, "stimeTicks": 0, "vcsw": 0, "nvsw": 0, "hwmKb": 0}


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def grade_task(text: str, required: list[str]) -> bool:
    low = text.lower()
    return all(sub.lower() in low for sub in required)


def host_metadata() -> dict[str, Any]:
    cpu_model = "unknown"
    try:
        for ln in Path("/proc/cpuinfo").read_text().splitlines():
            if ln.startswith("model name"):
                cpu_model = ln.split(":", 1)[1].strip()
                break
    except OSError:
        pass
    mem_kb = 0
    try:
        for ln in Path("/proc/meminfo").read_text().splitlines():
            if ln.startswith("MemTotal:"):
                mem_kb = int(ln.split()[1])
                break
    except OSError:
        pass
    perf_paranoid = None
    try:
        perf_paranoid = int(Path("/proc/sys/kernel/perf_event_paranoid").read_text().strip())
    except OSError:
        pass
    perf_bin = subprocess.run(["which", "perf"], capture_output=True, text=True, check=False).stdout.strip()
    return {
        "hostname": os.uname().nodename,
        "platform": sys.platform,
        "release": os.uname().release,
        "machine": os.uname().machine,
        "cpuModel": cpu_model,
        "cpuCount": os.cpu_count() or 8,
        "memTotalKb": mem_kb,
        "perfBinaryAvailable": bool(perf_bin),
        "perfEventParanoid": perf_paranoid,
        "hardwareCountersAvailable": False,
        "raplAvailable": Path("/sys/class/powercap/intel-rapl:0/energy_uj").exists(),
        "gpu": "NOT_AVAILABLE",
        "dateIso": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }


class LlamaServerPool:
    def __init__(self, root: Path):
        self.here = root / "hw/llama-cpu-inference-runner"
        self.cache = self.here / ".cache"
        self.bin = self.cache / "bin/llama-server"
        self.libdir = str(self.cache / "llama.cpp-b13735/build/bin")
        self.models_dir = self.cache / "models"
        pins = json.loads((self.here / "PINS.json").read_text())
        self.model_map = {m["id"]: self.models_dir / m["file"] for m in pins["models"]}
        self.model_bytes = {mid: p.stat().st_size for mid, p in self.model_map.items() if p.exists()}
        self.env = os.environ.copy()
        self.env["LD_LIBRARY_PATH"] = self.libdir + (
            ":" + self.env["LD_LIBRARY_PATH"] if self.env.get("LD_LIBRARY_PATH") else ""
        )

    def start_one(
        self,
        model_id: str,
        threads: int,
        batch: int,
        ubatch: int,
        warmup: bool,
        mmap: bool,
        cache_prompt: bool,
    ) -> dict[str, Any]:
        port = free_port()
        cmd = [
            str(self.bin),
            "-m", str(self.model_map[model_id]),
            "--host", "127.0.0.1",
            "--port", str(port),
            "-ngl", "0",
            "-c", "2048",
            "--log-disable",
            "-t", str(threads),
            "-tb", str(threads),
            "-b", str(batch),
            "-ub", str(ubatch),
            "-fa", "auto",
            "-np", "1",
        ]
        if not warmup:
            cmd.append("--no-warmup")
        cmd.extend(["--load-mode", "mmap" if mmap else "none"])
        if not cache_prompt:
            cmd.append("--no-cache-prompt")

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
                        post_load = proc_counters(proc.pid)
                        return {"proc": proc, "port": port, "loadMs": load_ms, "postLoad": post_load}
            except Exception:
                pass
            if time.perf_counter() - t0 > 60.0:
                proc.terminate()
                raise RuntimeError("llama-server health timeout")
            time.sleep(0.01)

    def stop_one(self, proc: subprocess.Popen[str]) -> None:
        try:
            proc.terminate()
            proc.wait(timeout=5)
        except Exception:
            try:
                proc.kill()
                proc.wait(timeout=2)
            except Exception:
                pass

    def send_request(self, handle: dict[str, Any], task: dict[str, Any], barrier: threading.Barrier | None = None) -> dict[str, Any]:
        proc = handle["proc"]
        port = handle["port"]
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
        if barrier is not None:
            barrier.wait()
        c0 = proc_counters(proc.pid)
        t0 = time.perf_counter()
        with urllib.request.urlopen(req, timeout=120) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        wall_ms = (time.perf_counter() - t0) * 1000.0
        c1 = proc_counters(proc.pid)
        timings = data.get("timings", {})
        content = data["choices"][0]["message"]["content"]
        prompt_ms = float(timings.get("prompt_ms", 0.0))
        gen_ms = float(timings.get("predicted_ms", 0.0))
        http_sync_ms = max(0.0, wall_ms - prompt_ms - gen_ms)
        user_ms = max(0.0, (c1["utimeTicks"] - c0["utimeTicks"]) * 1000.0 / CLK_TCK)
        sys_ms = max(0.0, (c1["stimeTicks"] - c0["stimeTicks"]) * 1000.0 / CLK_TCK)
        return {
            "wallMs": r6(wall_ms),
            "promptMs": r6(prompt_ms),
            "generationMs": r6(gen_ms),
            "httpQueueSyncMs": r6(http_sync_ms),
            "cacheTokens": int(timings.get("cache_n", 0)),
            "promptTokens": int(timings.get("prompt_n", 0)),
            "genTokens": int(timings.get("predicted_n", 0)),
            "cpuUserMs": r6(user_ms),
            "cpuSysMs": r6(sys_ms),
            "totalCpuMs": r6(user_ms + sys_ms),
            "minflt": max(0, c1["minflt"] - c0["minflt"]),
            "majflt": max(0, c1["majflt"] - c0["majflt"]),
            "voluntaryCtxtSwitches": max(0, c1["vcsw"] - c0["vcsw"]),
            "nonvoluntaryCtxtSwitches": max(0, c1["nvsw"] - c0["nvsw"]),
            "peakRssKb": c1["hwmKb"],
            "qualityPass": grade_task(content, task["requiredSubstrings"]),
        }


def check_exclusion(noise_rule: dict[str, Any], load1_after: float, ext_cpu_pct: float, error_msg: str | None) -> tuple[bool, str | None]:
    if error_msg:
        return True, f"RUNTIME_ERROR: {error_msg}"
    if load1_after > float(noise_rule["excludeIfLoad1AfterAbove"]):
        return True, f"LOAD1_AFTER_EXCEEDED ({load1_after:.2f} > {noise_rule['excludeIfLoad1AfterAbove']})"
    if ext_cpu_pct > float(noise_rule["excludeIfExtCpuPctAbove"]):
        return True, f"EXTERNAL_CPU_EXCEEDED ({ext_cpu_pct:.1f}% > {noise_rule['excludeIfExtCpuPctAbove']}%)"
    return False, None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default="/workspace/shiyan-dap-m676")
    ap.add_argument("--out", default="/tmp/m676-raw-measurements.json")
    args = ap.parse_args()

    root = Path(args.root)
    proto = json.loads((root / "src/lib/autonomous-heterogeneous-compute/receipts/m676-waste-model-protocol.json").read_text())
    noise_rule = proto["noiseRule"]
    budget_sec = float(proto["budgetAndStopRule"]["maxMeasurementWallMinutes"]) * 60.0
    t_start = time.perf_counter()

    pool = LlamaServerPool(root)
    host = host_metadata()

    # =========================================================================
    # PART A: First-repeat 2.02x anomaly isolation
    # =========================================================================
    part_a_cfg = proto["partAFirstRepeatProbe"]
    part_a_task = TASKS[part_a_cfg["task"]]
    setup = part_a_cfg["setup"]
    part_a_trials: list[dict[str, Any]] = []

    print("=== PART A: First-repeat 2.02x isolation ===", flush=True)
    for model_id in part_a_cfg["models"]:
        for arm in part_a_cfg["arms"]:
            if time.perf_counter() - t_start > budget_sec:
                raise RuntimeError("Budget exceeded during Part A")
            handle = None
            if not arm["freshProcessPerRepeat"]:
                handle = pool.start_one(
                    model_id, setup["threads"], setup["batch"], setup["ubatch"],
                    warmup=arm["warmup"], mmap=arm["mmap"], cache_prompt=arm["cachePrompt"]
                )
            try:
                for rep in range(1, int(part_a_cfg["repeatsPerArm"]) + 1):
                    if arm["freshProcessPerRepeat"]:
                        handle = pool.start_one(
                            model_id, setup["threads"], setup["batch"], setup["ubatch"],
                            warmup=arm["warmup"], mmap=arm["mmap"], cache_prompt=arm["cachePrompt"]
                        )
                    assert handle is not None
                    ignore = {handle["proc"].pid}
                    gate = wait_for_noise_gate(noise_rule, ignore)
                    err_msg = None
                    req_res: dict[str, Any] = {}
                    try:
                        req_res = pool.send_request(handle, part_a_task)
                    except Exception as exc:
                        err_msg = str(exc)
                    load_after = read_load1()
                    ext_after = measure_external_cpu(ignore)
                    excluded, reason = check_exclusion(noise_rule, load_after, max(gate["externalCpuPct"], ext_after["externalCpuPct"]), err_msg)
                    row = {
                        "modelId": model_id,
                        "armId": arm["id"],
                        "repeatIndex": rep,
                        "warmup": arm["warmup"],
                        "mmap": arm["mmap"],
                        "cachePrompt": arm["cachePrompt"],
                        "freshProcessPerRepeat": arm["freshProcessPerRepeat"],
                        "startupLoadMs": r6(handle["loadMs"]),
                        "postLoadMinflt": handle["postLoad"]["minflt"],
                        "postLoadMajflt": handle["postLoad"]["majflt"],
                        **req_res,
                        "load1Before": gate["load1"],
                        "load1After": round(load_after, 3),
                        "externalCpuPctBefore": gate["externalCpuPct"],
                        "externalCpuPctAfter": ext_after["externalCpuPct"],
                        "heavyExternalProcesses": ext_after["heavyExternalProcesses"],
                        "excluded": excluded,
                        "exclusionReason": reason,
                    }
                    part_a_trials.append(row)
                    print(
                        f"  [PartA] {model_id} {arm['id']} rep={rep}: wall={row.get('wallMs')}ms "
                        f"prompt={row.get('promptMs')}ms gen={row.get('generationMs')}ms "
                        f"cache_n={row.get('cacheTokens')} minflt={row.get('minflt')} "
                        f"load={load_after:.2f} excl={excluded}",
                        flush=True,
                    )
                    if arm["freshProcessPerRepeat"]:
                        pool.stop_one(handle["proc"])
                        handle = None
            finally:
                if handle is not None:
                    pool.stop_one(handle["proc"])

    # =========================================================================
    # PART B: Multiscale CPU_LIVE fit + held-out measurements
    # =========================================================================
    part_b_cfg = proto["partBMultiscaleSplit"]
    part_b_trials: list[dict[str, Any]] = []

    def run_config_set(split_name: str, configs: list[dict[str, Any]]) -> None:
        print(f"=== PART B ({split_name}): {len(configs)} configs x {part_b_cfg['repeatsPerConfig']} repeats ===", flush=True)
        for cfg in configs:
            if time.perf_counter() - t_start > budget_sec:
                raise RuntimeError(f"Budget exceeded during Part B ({split_name})")
            w = int(cfg["workers"])
            t = int(cfg["threads"])
            task = TASKS[cfg["task"]]
            handles: list[dict[str, Any]] = []
            try:
                # Start w worker processes
                for _ in range(w):
                    h = pool.start_one(
                        cfg["modelId"], t, int(cfg["batch"]), int(cfg["ubatch"]),
                        warmup=bool(part_b_cfg["warmup"]),
                        mmap=bool(part_b_cfg["mmap"]),
                        cache_prompt=bool(part_b_cfg["cachePrompt"]),
                    )
                    handles.append(h)
                pids = {h["proc"].pid for h in handles}
                mean_load_ms = statistics.mean(h["loadMs"] for h in handles)
                max_load_ms = max(h["loadMs"] for h in handles)

                for rep in range(1, int(part_b_cfg["repeatsPerConfig"]) + 1):
                    gate = wait_for_noise_gate(noise_rule, pids)
                    err_msg = None
                    worker_results: list[dict[str, Any]] = []
                    try:
                        if w == 1:
                            worker_results = [pool.send_request(handles[0], task)]
                        else:
                            barrier = threading.Barrier(w)
                            with concurrent.futures.ThreadPoolExecutor(max_workers=w) as ex:
                                futs = [ex.submit(pool.send_request, h, task, barrier) for h in handles]
                                worker_results = [f.result() for f in futs]
                    except Exception as exc:
                        err_msg = str(exc)

                    load_after = read_load1()
                    ext_after = measure_external_cpu(pids)
                    excluded, reason = check_exclusion(noise_rule, load_after, max(gate["externalCpuPct"], ext_after["externalCpuPct"]), err_msg)

                    if worker_results:
                        mean_wall = statistics.mean(r["wallMs"] for r in worker_results)
                        max_wall = max(r["wallMs"] for r in worker_results)
                        mean_prompt = statistics.mean(r["promptMs"] for r in worker_results)
                        mean_gen = statistics.mean(r["generationMs"] for r in worker_results)
                        mean_sync = statistics.mean(r["httpQueueSyncMs"] for r in worker_results)
                        sum_user_cpu = sum(r["cpuUserMs"] for r in worker_results)
                        sum_sys_cpu = sum(r["cpuSysMs"] for r in worker_results)
                        sum_cpu = sum(r["totalCpuMs"] for r in worker_results)
                        alloc_core_ms = w * t * mean_wall
                        idle_core_ms = max(0.0, alloc_core_ms - sum_cpu)
                        idle_share = idle_core_ms / alloc_core_ms if alloc_core_ms > 0 else 0.0
                        agg = {
                            "wallMs": r6(mean_wall),
                            "maxWorkerWallMs": r6(max_wall),
                            "promptMs": r6(mean_prompt),
                            "generationMs": r6(mean_gen),
                            "coordinationSyncMs": r6(mean_sync),
                            "promptTokens": worker_results[0]["promptTokens"],
                            "genTokens": round(statistics.mean(r["genTokens"] for r in worker_results), 2),
                            "cacheTokens": worker_results[0]["cacheTokens"],
                            "cpuUserMs": r6(sum_user_cpu),
                            "cpuSysMs": r6(sum_sys_cpu),
                            "totalCpuMs": r6(sum_cpu),
                            "allocatedCoreMs": r6(alloc_core_ms),
                            "idleStarvedCoreMs": r6(idle_core_ms),
                            "idleCoreShare": r6(idle_share),
                            "minflt": sum(r["minflt"] for r in worker_results),
                            "majflt": sum(r["majflt"] for r in worker_results),
                            "voluntaryCtxtSwitches": sum(r["voluntaryCtxtSwitches"] for r in worker_results),
                            "nonvoluntaryCtxtSwitches": sum(r["nonvoluntaryCtxtSwitches"] for r in worker_results),
                            "peakRssKbTotal": sum(r["peakRssKb"] for r in worker_results),
                            "qualityPassAllWorkers": all(r["qualityPass"] for r in worker_results),
                        }
                    else:
                        agg = {}

                    row = {
                        "split": split_name,
                        "configId": cfg["id"],
                        "modelId": cfg["modelId"],
                        "modelBytes": pool.model_bytes[cfg["modelId"]],
                        "task": cfg["task"],
                        "threads": t,
                        "batch": int(cfg["batch"]),
                        "ubatch": int(cfg["ubatch"]),
                        "workers": w,
                        "concurrency": int(cfg["concurrency"]),
                        "repeatIndex": rep,
                        "startupLoadMsMean": r6(mean_load_ms),
                        "startupLoadMsMax": r6(max_load_ms),
                        **agg,
                        "load1Before": gate["load1"],
                        "load1After": round(load_after, 3),
                        "externalCpuPctBefore": gate["externalCpuPct"],
                        "externalCpuPctAfter": ext_after["externalCpuPct"],
                        "heavyExternalProcesses": ext_after["heavyExternalProcesses"],
                        "excluded": excluded,
                        "exclusionReason": reason,
                    }
                    part_b_trials.append(row)
                    print(
                        f"  [{split_name}] {cfg['id']} rep={rep}: wall={row.get('wallMs')}ms "
                        f"p={row.get('promptMs')}ms g={row.get('generationMs')}ms "
                        f"idle={round(row.get('idleCoreShare', 0)*100, 1)}% "
                        f"load={load_after:.2f} excl={excluded}",
                        flush=True,
                    )
            finally:
                for h in handles:
                    pool.stop_one(h["proc"])

    run_config_set("fit", part_b_cfg["fitConfigs"])
    run_config_set("held_out", part_b_cfg["heldOutConfigs"])

    elapsed_sec = time.perf_counter() - t_start
    out_obj = {
        "host": host,
        "modelBytesExact": pool.model_bytes,
        "elapsedMeasurementSec": r6(elapsed_sec),
        "partATrials": part_a_trials,
        "partBTrials": part_b_trials,
    }
    Path(args.out).write_text(json.dumps(out_obj, indent=2) + "\n")
    print(f"DONE in {elapsed_sec:.1f}s -> {args.out}", flush=True)


if __name__ == "__main__":
    main()

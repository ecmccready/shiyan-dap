#!/usr/bin/env python3
"""Persistent llama-server CPU LLM inference trial with continuous batching.

Starts llama-server on an ephemeral localhost port, waits for /health, runs
np concurrent independent /v1/chat/completions requests with cache_prompt=false
(fresh prompt processing on every job), verifies every response against the
required substrings (if provided), shuts down llama-server cleanly, and writes
JSON timing + answer telemetry.
"""
from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path


def pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def send_one(port: int, prompt: str, max_tokens: int, timeout_s: float) -> tuple[bool, str]:
    body = json.dumps({
        "messages": [{"role": "user", "content": prompt}],
        "max_tokens": max_tokens,
        "temperature": 0.0,
        "seed": 1,
        "cache_prompt": False,
    }).encode("utf-8")
    req = urllib.request.Request(
        f"http://127.0.0.1:{port}/v1/chat/completions",
        data=body,
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout_s) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    content = str(data["choices"][0]["message"]["content"])
    return True, content


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--server", required=True)
    p.add_argument("--model", required=True)
    p.add_argument("--prompt", required=True)
    p.add_argument("--max-tokens", type=int, required=True)
    p.add_argument("--threads", type=int, default=1)
    p.add_argument("--np", type=int, default=1)
    p.add_argument("--batch", type=int, default=512)
    p.add_argument("--ubatch", type=int, default=256)
    p.add_argument("--kv", default="q8_0")
    p.add_argument("--flash-attn", default="on")
    p.add_argument("--ctx-per-slot", type=int, default=256)
    p.add_argument("--repack", type=int, default=1)
    p.add_argument("--required-substrings", default="[]")
    p.add_argument("--out", default="")
    p.add_argument("--log", default="")
    args = p.parse_args()

    req_subs: list[str] = [str(s).lower() for s in json.loads(args.required_substrings)]
    port = pick_free_port()
    total_ctx = args.ctx_per_slot * args.np if args.ctx_per_slot > 0 else 0

    cmd = [
        args.server,
        "-m", args.model,
        "--host", "127.0.0.1",
        "--port", str(port),
        "-t", str(args.threads),
        "-tb", str(args.threads),
        "-np", str(args.np),
        "-b", str(args.batch),
        "-ub", str(args.ubatch),
        "-ctk", args.kv,
        "-ctv", args.kv,
        "-fa", args.flash_attn,
        "-ngl", "0",
        "--no-warmup",
        "--cont-batching",
    ]
    if total_ctx > 0:
        cmd += ["-c", str(total_ctx)]
    if args.repack == 0:
        cmd += ["-nr"]

    t_total0 = time.perf_counter()
    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        env=os.environ.copy(),
    )
    startup_ms = 0.0
    batch_ms = 0.0
    answers: list[str] = []
    ok = False
    err_msg = ""

    try:
        ready = False
        deadline = time.perf_counter() + 30.0
        while time.perf_counter() < deadline:
            if proc.poll() is not None:
                err_msg = f"server exited early rc={proc.returncode}"
                break
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=0.3) as r:
                    if r.status == 200:
                        ready = True
                        break
            except Exception:
                time.sleep(0.015)
        startup_ms = (time.perf_counter() - t_total0) * 1000.0
        if not ready:
            raise RuntimeError(err_msg or "server health timeout")

        t_b0 = time.perf_counter()
        if args.np == 1:
            _, txt = send_one(port, args.prompt, args.max_tokens, 90.0)
            answers = [txt]
        else:
            with concurrent.futures.ThreadPoolExecutor(max_workers=args.np) as ex:
                futs = [ex.submit(send_one, port, args.prompt, args.max_tokens, 90.0) for _ in range(args.np)]
                answers = [f.result()[1] for f in futs]
        batch_ms = (time.perf_counter() - t_b0) * 1000.0
        all_nonempty = len(answers) == args.np and all(len(a.strip()) > 0 for a in answers)
        if req_subs:
            ok = all_nonempty and all(all(s in a.lower() for s in req_subs) for a in answers)
        else:
            ok = all_nonempty
    except Exception as exc:
        err_msg = str(exc)
        ok = False
    finally:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=3.0)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=3.0)

    total_ms = (time.perf_counter() - t_total0) * 1000.0
    per_job_ms = batch_ms / max(1, args.np) if batch_ms > 0 else total_ms
    payload = {
        "exitCode": 0 if (batch_ms > 0 and not err_msg) else 1,
        "mode": "server",
        "np": args.np,
        "threads": args.threads,
        "startupWallMs": round(startup_ms, 4),
        "batchWallMs": round(batch_ms, 4),
        "perJobWallMs": round(per_job_ms, 4),
        "wallMsInternal": round(total_ms, 4),
        "allAnswersPassed": bool(ok),
        "stdout": answers[0] if answers else "",
        "error": err_msg,
    }
    blob = json.dumps(payload)
    if args.out:
        Path(args.out).write_text(blob, encoding="utf-8")
    if args.log:
        with open(args.log, "a", encoding="utf-8") as lf:
            lf.write(blob + "\n")
    print(blob)
    return 0 if payload["exitCode"] == 0 else 1


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""One CPU LLM inference trial via llama-cli. Prints JSON with answer text."""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--cli", required=True)
    p.add_argument("--model", required=True)
    p.add_argument("--prompt", required=True)
    p.add_argument("--max-tokens", type=int, required=True)
    p.add_argument("--threads", type=int, default=0)
    p.add_argument("--batch", type=int, default=0)
    p.add_argument("--ubatch", type=int, default=0)
    p.add_argument("--kv", default="")
    p.add_argument("--mmap", default="")
    p.add_argument("--flash-attn", default="")
    p.add_argument("--ctx", type=int, default=0, help="M695 structural lever: KV context size (0 = model default)")
    p.add_argument("--defaults", action="store_true")
    p.add_argument("--out", default="")
    args = p.parse_args()

    cmd = [
        args.cli,
        "-m", args.model,
        "-p", args.prompt,
        "-n", str(args.max_tokens),
        "--temp", "0",
        "--seed", "1",
        "--no-display-prompt",
        "-st",
        "--simple-io",
        "--log-disable",
        "--no-warmup",
        "-ngl", "0",
    ]
    if not args.defaults:
        if args.threads > 0:
            cmd += ["-t", str(args.threads), "-tb", str(args.threads)]
        if args.batch > 0:
            cmd += ["-b", str(args.batch)]
        if args.ubatch > 0:
            cmd += ["-ub", str(args.ubatch)]
        if args.kv:
            cmd += ["-ctk", args.kv, "-ctv", args.kv]
        if args.mmap == "0":
            cmd += ["--no-mmap"]
        if args.flash_attn:
            cmd += ["-fa", args.flash_attn]
        if args.ctx > 0:
            cmd += ["-c", str(args.ctx)]

    t0 = time.perf_counter()
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env=os.environ.copy())
    wall_ms = (time.perf_counter() - t0) * 1000.0
    text = (proc.stdout or "") + "\n" + (proc.stderr or "")
    payload = {
        "exitCode": proc.returncode,
        "wallMsInternal": round(wall_ms, 4),
        "stdout": proc.stdout,
        "stderrTail": (proc.stderr or "")[-500:],
        "combined": text,
    }
    blob = json.dumps(payload)
    if args.out:
        Path(args.out).write_text(blob, encoding="utf8")
    print(blob)
    return 0 if proc.returncode == 0 else 1


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""M694 internal stand-in workload: nightly CPU LLM batch extraction via llama-cli.

Runs a fixed batch of deterministic extraction/short-QA records through llama-cli
with greedy decoding (--temp 0 --seed 1) and writes structured JSON to stdout for
the deterministic command answer checker.
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

DEFAULT_CLI_CANDIDATES = [
    os.environ.get("M694_LLAMA_CLI", ""),
    "hw/llama-cpu-inference-runner/.cache/llama.cpp-b13735/build/bin/llama-cli",
    "hw/llama-cpu-inference-runner/.cache/bin/llama-cli",
    "/workspace/shiyan-dap-m676/hw/llama-cpu-inference-runner/.cache/llama.cpp-b13735/build/bin/llama-cli",
]

DEFAULT_MODEL_CANDIDATES = [
    os.environ.get("M694_LLAMA_MODEL", ""),
    "hw/llama-cpu-inference-runner/.cache/models/SmolLM2-360M-Instruct-Q4_K_M.gguf",
    "/workspace/shiyan-dap-m676/hw/llama-cpu-inference-runner/.cache/models/SmolLM2-360M-Instruct-Q4_K_M.gguf",
]


def resolve_path(explicit: str, candidates: list[str], label: str) -> str:
    if explicit:
        p = Path(explicit)
        if p.exists():
            return str(p.resolve())
        raise FileNotFoundError(f"{label} not found: {explicit}")
    for c in candidates:
        if c and Path(c).exists():
            return str(Path(c).resolve())
    raise FileNotFoundError(f"Could not locate {label}; set env or pass flag.")


def extract_reply(raw_stdout: str, prompt: str) -> str:
    text = raw_stdout or ""
    # Strip banner/prompt echo if present; keep generated text before timing footer.
    first_line = prompt.splitlines()[0]
    idx = text.find(first_line)
    if idx != -1:
        end_prompt = text.find(prompt.splitlines()[-1], idx)
        if end_prompt != -1:
            text = text[end_prompt + len(prompt.splitlines()[-1]):]
        else:
            text = text[idx + len(first_line):]
    footer = text.find("[ Prompt:")
    if footer != -1:
        text = text[:footer]
    return text.strip()


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--records", default=str(Path(__file__).with_name("batch_records.json")))
    p.add_argument("--cli", default="")
    p.add_argument("--model", default="")
    p.add_argument("--defaults", action="store_true")
    p.add_argument("--threads", type=int, default=0)
    p.add_argument("--batch", type=int, default=0)
    p.add_argument("--ubatch", type=int, default=0)
    p.add_argument("--flash-attn", default="")
    p.add_argument("--kv", default="")
    p.add_argument("--no-mmap", action="store_true")
    args = p.parse_args()

    cli_path = resolve_path(args.cli, DEFAULT_CLI_CANDIDATES, "llama-cli")
    model_path = resolve_path(args.model, DEFAULT_MODEL_CANDIDATES, "GGUF model")
    records = json.loads(Path(args.records).read_text(encoding="utf8"))

    env = os.environ.copy()
    lib_dir = str(Path(cli_path).parent)
    prev_ld = env.get("LD_LIBRARY_PATH", "")
    env["LD_LIBRARY_PATH"] = f"{lib_dir}:{prev_ld}" if prev_ld else lib_dir

    results = []
    for rec in records:
        cmd = [
            cli_path,
            "-m", model_path,
            "-p", rec["prompt"],
            "-n", str(rec["maxTokens"]),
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
            if args.flash_attn:
                cmd += ["-fa", args.flash_attn]
            if args.kv:
                cmd += ["-ctk", args.kv, "-ctv", args.kv]
            if args.no_mmap:
                cmd += ["--no-mmap"]

        proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env=env)
        if proc.returncode != 0:
            sys.stderr.write(f"llama-cli failed for {rec['id']}: rc={proc.returncode}\n{proc.stderr[-300:]}\n")
            return 1
        results.append({
            "id": rec["id"],
            "reply": extract_reply(proc.stdout, rec["prompt"]),
        })

    print(json.dumps({"batchCount": len(results), "results": results}, ensure_ascii=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())

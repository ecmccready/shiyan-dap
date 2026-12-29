# CPU LLM-inference advantage runner

This directory runs the M660–M664 measured test: llama.cpp CPU inference tuning, virtual-chip candidate proposal (`SIMULATION_ONLY`), and Material Z memory learning.

Buyer rerun on Linux:

```bash
bash hw/llama-cpu-inference-runner/run.sh
```

Requirements: Linux, Python 3, CMake, GCC or Clang with libstdc++, Node.js, curl. Optional: Optuna 4.6.0 (the rerun script installs it with pip if missing). No GPU is required. Energy is recorded only if the host exposes RAPL.

The script fetches llama.cpp tag `b13735` (commit `fd36a77cf9f29abaabf0ab43dbd0667110077e15`) and Apache-2.0 GGUF files, verifies SHA-256 pins in `PINS.json`, builds CPU binaries, runs the frozen protocol, and seals a receipt. Weights and binaries stay in `.cache/` and are not committed.

Request handlers do not run this benchmark. Checks verify seals, freeze order, equal budgets, and adversarial rejection rules. They do not require a win.

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

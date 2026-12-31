# M696: ECP5 Fmax search, Shiyan vs Optuna vs random

Toolchain timing estimate only. Every Fmax below is the max frequency nextpnr-ecp5 reports after routing. Nothing was measured on silicon or on a board. This is simulation and toolchain output, not CPU_LIVE. ECP5 board readiness stays 0 of 5. The physical board remains needs real board.

## What runs

- Design: `wrap_uart_versa` (`hw/scp4d/rtl/scp4d_uart_versa.v` plus its four sibling RTL files), the existing Versa board image.
- Part: LFE5UM-45F, `--um-45k`, package CABGA381, constraints `hw/scp4d/constraints/ecp5-versa-uart.lpf`.
- Toolchain: OSS CAD Suite 20261118 (Yosys 0.71+50 git sha1 583f380c6, nextpnr-ecp5 0.11.1-103-ge811ba48, Icarus Verilog 14.0). The runner refuses any other version.
- Search space (2048 configs): synth in {default, -noflatten, -dff, -noflatten -dff}; placer in {heap, sa}; router in {router1, router2}; `--freq` in {25, 50, 100, 150}; 16 nextpnr seeds derived from the evaluation seed.
- Correctness gate: a trial counts only if nextpnr exits 0 and reports a positive post-route Fmax. `--timing-allow-fail` is always set. Before the search, the existing Icarus check `scripts/check-scp-v0131.ts` must pass. It simulates `wrap_uart_ff_pipe`, the UART core inside `wrap_uart_versa`.
- Arms: RANDOM, OPTUNA (TPE, optuna 4.6) and SHIYAN (two expert seeds, a placement-only `--no-route` proxy over 24 synth/seed pairs, promotion of the best pairs to full P&R, and up to 2 SA trials).
- Budget: equal full-cost wall time, 540 s per arm per repetition, over 3 repetitions. An arm starts a new toolchain step only while its charged wall time is below 540 s, and the step that crosses 540 s is finished and charged. Trial counts are not equal, because SA trials took about 66-112 s and heap trials about 11-21 s in the development dry run. That dry run (seed 123, repetition 0 only) took about 620 s for SHIYAN, 500 s for OPTUNA and 625 s for RANDOM at 12 trials each, which puts 3 x 3 x 540 s at about 90 minutes.
- Full cost: every yosys, proxy and P&R process the arm starts, including failures, in wall and core seconds.

The frozen protocol is `fixtures/scp/m696-ecp5-fmax/m696-protocol.json`. It was committed before the evaluation seed was drawn.

## Reproduce

```text
# toolchain (once)
mkdir -p /workspace/tools && cd /workspace/tools
curl -L -o oss-cad-suite-linux-x64-20261118.tgz https://github.com/YosysHQ/oss-cad-suite-build/releases/download/2026-11-18/oss-cad-suite-linux-x64-20261118.tgz
tar -xzf oss-cad-suite-linux-x64-20261118.tgz

# optuna 4.6 in a venv (once)
python3 -m venv /tmp/m696-py && /tmp/m696-py/bin/pip install optuna==4.6.0

# check the sealed receipt (no toolchain needed)
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-m696-ecp5-fmax.ts

# development run on a chosen seed; writes /tmp/m696-dry/dry-receipt.json and never the receipt
OSS_CAD_SUITE=/workspace/tools/oss-cad-suite M696_PYTHON=/tmp/m696-py/bin/python \
  npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/run-m696-ecp5-fmax.ts --dry-run --seed=123
```

The evaluation run itself refuses to start unless the tree is clean and the freeze is committed, draws its own seed, and refuses to overwrite an existing receipt. Re-running the evaluation would draw a new seed, so it would not reproduce the sealed numbers exactly.

## Result

RESULT_PLACEHOLDER

# M696: ECP5 Fmax search, Shiyan vs Optuna vs random

Toolchain timing estimate only. Every Fmax below is the max frequency nextpnr-ecp5 reports after routing. Nothing was measured on silicon or on a board. This is simulation and toolchain output, not CPU_LIVE. ECP5 board readiness stays 0 of 5. The physical board remains needs real board.

## What runs

- Design: `wrap_uart_versa` (`hw/scp4d/rtl/scp4d_uart_versa.v` plus its five accompanying RTL files), the existing Versa board image.
- Part: LFE5UM-45F, `--um-45k`, package CABGA381, constraints `hw/scp4d/constraints/ecp5-versa-uart.lpf`.
- Toolchain: OSS CAD Suite 20261118 (Yosys 0.71+50 git sha1 583f380c6, nextpnr-ecp5 0.11.1-103-ge811ba48, Icarus Verilog 14.0). The runner refuses any other version.
- Search space (2048 configs): synth in {default, -noflatten, -dff, -noflatten -dff}; placer in {heap, sa}; router in {router1, router2}; `--freq` in {25, 50, 100, 150}; 16 nextpnr seeds derived from the evaluation seed.
- Correctness gate: a trial counts only if nextpnr exits 0 and reports a positive post-route Fmax. `--timing-allow-fail` is always set. Before the search, the existing Icarus check `scripts/check-scp-v0131.ts` must pass. It simulates `wrap_uart_ff_pipe`, the UART core inside `wrap_uart_versa`.
- Arms: RANDOM, OPTUNA (TPE, optuna 4.6) and SHIYAN (two expert seeds, a placement-only `--no-route` proxy over 24 synth/seed pairs, promotion of the best pairs to full P&R, and up to 2 SA trials).
- Budget: equal full-cost wall time, 540 s per arm per repetition, over 3 repetitions. An arm starts a new toolchain step only while its charged wall time is below 540 s, and the step that crosses 540 s is finished and charged. Trial counts are not equal, because SA trials took about 66-112 s and heap trials about 11-21 s in the development dry run. That dry run (seed 123, repetition 0 only) took about 620 s for SHIYAN, 500 s for OPTUNA and 625 s for RANDOM at 12 trials each, which puts 3 x 3 x 540 s at about 90 minutes.
- Full cost: every yosys, proxy and P&R process the arm starts, including failures, in wall and core seconds.

The frozen protocol is `src/lib/ecp5-fmax-search/receipts/m696-protocol.json`. It was committed before the evaluation seed was drawn.

Relocation: after the evaluation, the protocol and the receipt were moved unchanged from `fixtures/scp/m696-ecp5-fmax/` to `src/lib/ecp5-fmax-search/receipts/`, because `fixtures/` is a protected path under the fail-closed acceptance gate. The protocol sha256 is still `9a27dd57b673561eec4122c79a3283b3233f5ca683c7687759fd39df1dbd7116` and the receipt sha256 is still `e446c60aa7b67bf91d6fc7983fc76f93413212c2b5f6cf873570200788eaf70a`. The check reads the protocol from its original path in freeze commit `664666c4` and asserts that it matches the relocated file.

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

The full evaluation command, run once from the clean freeze commit, was:

```text
OSS_CAD_SUITE=/workspace/tools/oss-cad-suite M696_PYTHON=/tmp/m695-py/bin/python npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/run-m696-ecp5-fmax.ts
```

The evaluation run itself refuses to start unless the tree is clean and the freeze is committed, draws its own seed, and refuses to overwrite an existing receipt. Re-running the evaluation would draw a new seed, so it would not reproduce the sealed numbers exactly.

## Result

Verdict: **INCONCLUSIVE**. SHIYAN found a higher Fmax than both free arms in repetitions 0 and 1; OPTUNA found the higher Fmax in repetition 2. The frozen rule requires SHIYAN to be higher in all 3 repetitions for a win.

Freeze commit `664666c46d5e84dd7be505c4b74dff463f44fb6f`, 2026-12-31 15:56:34 PT. Evaluation seed **542416489**, drawn 2026-12-31 15:56:37 PT. The run took about 85 minutes (15:56 to 17:22 PT). Sealed receipt: `src/lib/ecp5-fmax-search/receipts/m696-receipt.json` (sha256 `e446c60aa7b67bf91d6fc7983fc76f93413212c2b5f6cf873570200788eaf70a`).

| Rep | Arm | Best Fmax (MHz) | Full trials | Trials to best | Full wall cost (s) | Full core cost (s) | Best config |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | --- |
| 0 | RANDOM | 57.14 | 14 | 4 | 581.2 | 592.2 | `noflatten_dff|sa|router1|f25|s87425` |
| 0 | OPTUNA | 57.12 | 10 | 4 | 600.3 | 607.4 | `noflatten_dff|heap|router1|f25|s30677` |
| 0 | SHIYAN | 59.61 | 15 | 6 | 581.4 | 610.5 | `noflatten_dff|heap|router1|f100|s35406` |
| 1 | RANDOM | 57.08 | 12 | 9 | 547.2 | 557.4 | `noflatten|heap|router1|f25|s24409` |
| 1 | OPTUNA | 56.37 | 8 | 8 | 586.1 | 588.3 | `default|sa|router2|f100|s38596` |
| 1 | SHIYAN | 58.42 | 15 | 8 | 548.5 | 579.0 | `default|heap|router1|f100|s52783` |
| 2 | RANDOM | 56.11 | 12 | 1 | 567.5 | 574.7 | `default|sa|router1|f50|s93805` |
| 2 | OPTUNA | 60.41 | 12 | 1 | 555.1 | 563.6 | `default|heap|router1|f150|s70160` |
| 2 | SHIYAN | 56.53 | 16 | 1 | 545.2 | 578.4 | `default|heap|router2|f100|s32328` |

Totals across 3 repetitions:

| Arm | Full trials | Proxy runs | Full wall cost (s) | Full core cost (s) |
| --- | ---: | ---: | ---: | ---: |
| RANDOM | 38 | 0 | 1695.9 | 1724.3 |
| OPTUNA | 30 | 0 | 1741.5 | 1759.3 |
| SHIYAN | 46 | 72 | 1675.1 | 1767.9 |

All 114 full trials routed, and all 72 SHIYAN proxy runs completed. The Icarus design gate passed. The Spearman correlation between the placement-only proxy and routed Fmax was 0.410 over 25 matched pairs, a weak-to-moderate agreement.

## Limits

- Fmax is a nextpnr-ecp5 timing estimate (TOOLCHAIN_TIMING_ESTIMATE, SIMULATION_ONLY). No bitstream was generated or flashed. ECP5 board readiness remains 0 of 5, and the physical board remains needs real board.
- One design, one part and package, one evaluation seed, three repetitions. No conclusion about other designs follows.
- The Icarus gate ran once on the RTL core inside `wrap_uart_versa`. There was no post-synthesis or post-route equivalence check.
- The budget is checked before each step starts, so every arm overshoots 540 s by its final step. Wall and core time depend on the shared host.
- All reported Fmax values are above the design's 20 MHz logic clock, and all are below the 100 MHz constraint used by the Versa runbook.
- Pre-freeze exploration data from two development dry runs (seeds 123 and 321) is excluded from the result.

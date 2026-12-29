# M675: Shiyan Measurement Integrity Core & M676 Single Retest

- **Milestone:** M675
- **Frozen protocol commit:** `cae047a4eed356289c29f285204ebde2f795d789`
- **Protocol SHA-256:** `b1b6e48c1a6c84da3a087564af9649b0e0a68beeefcf1396a8414b56d11ad7f0`
- **Receipt SHA-256:** `5e2d2f74ba443f16db44e92ad5d8f299ef7cb5cea7c4c68325c1b818a34233e6`
- **Substrate:** `CPU_LIVE` (8-core Intel Xeon, Linux without root)
- **Customer savings status:** `UNMEASURED_UNTIL_CUSTOMER_RUN`

## 1. Purpose

M670 lost 8 of 12 held-out cases to host noise and mixed cached prompts with new prompts. M676 kept a 10x slow trial (5289 ms vs 533 ms) because it checked only 1-minute load average and a single post-trial sample.

M675 establishes a reusable, workload-agnostic measurement integrity core (`src/lib/autonomous-heterogeneous-compute/m675-measurement-integrity.ts`) that M683 (Customer Proof Kit) and future benchmarks call directly on any plain Linux host without root.

## 2. Core Guarantees & M683 API

- **Continuous during-trial sampling (75 ms):** reads external CPU% outside the trial's full descendant process tree (`/proc/<pid>/stat`), `/proc/stat` steal%, `/proc/pressure/cpu` some/full pressure, and trial context switches (`/proc/<pid>/status`), degrading honestly to `null` ("not available") when a source is absent and reporting the sampler's own CPU overhead.
- **Core reservation without touching external processes:** `planCoreReservation` reserves fixed trial cores (`0-5` on 8-core host) via `taskset -c` and pins only the harness's own PID to `6-7`. `waitForQuietHost` enforces a bounded pre-trial quiet wait (30 s).
- **Paired, interleaved, seeded-random A/B execution:** `runPairedCommandComparison(specA, specB, options)` executes interleaved AB/BA pairs, reruns disturbed PAIRS (never one side) up to `maxRerunsPerPair`, and logs and charges every attempt to full cost.
- **Interference-only exclusion:** `evaluateInterference` excludes strictly on interference signals (`maxExternalCpuPct > 150%`, `meanExternalCpuPct > 80%`, `maxStealPct > 10%`, `maxPsiCpuSomePct > 25%`), never on measured `wallMs`. `flagUnexplainedSlowOutliers` flags clean trials > 2.5x median while keeping them in the dataset.
- **Strict cache-state and lifecycle separation:** `computePairedVerdict` throws `M675_PROTOCOL_VIOLATION` if `NEW_INPUT` and `REPEATED_INPUT` or `STARTUP`, `FIRST_RUN`, and `STEADY_STATE` are ever pooled.
- **Bootstrap verdict & separate channels:** `BETTER` requires the entire 95% bootstrap CI of median paired difference to clear `-noiseFloorPct` AND every output check to pass. Latency, CPU time, peak RSS memory (KB), and full cost (search + clean trials + excluded reruns) stay separate.
- **Running arbitrary customer commands (M683):** pass `ArbitraryCommandSpec` to `runArbitraryCommandTrial` or `runPairedCommandComparison` with `outputChecker`: `{ type: "exit_zero" }`, `{ type: "stdout_contains", substrings }`, `{ type: "command", command, args }` (customer's own checker executable receiving stdout on stdin), or `{ type: "custom_fn", check }`.

## 3. Part 1 Validation Results (All Frozen Thresholds Passed)

| Check | Measured Result | Frozen Threshold | Pass |
| --- | --- | --- | --- |
| A/A calibrated noise floor | 2.0% (CI half-width 1.1663%) | >= 2.0% floor | PASS |
| A/A false-win rate (10 comparisons x 8 pairs) | 0.0% (0 / 10) | <= 10.0% | PASS |
| A/A clean survival rate | 100.0% (10 / 10) | >= 80.0% | PASS |
| Injected +15% slowdown detection (5 comparisons x 8 pairs) | 100.0% (5 / 5 `WORSE`) | 100.0% | PASS |
| Injected -15% speedup control (8 pairs) | `BETTER` | `BETTER` | PASS |
| Injected background load flagging (6 trials) | 100.0% (6 / 6 flagged) | >= 83.0% | PASS |
| Clean control false-flag rate (6 trials) | 16.67% (1 / 6) | <= 17.0% | PASS |
| Median sampler CPU overhead | 3.6047% (p95 5.14%) | <= 5.0% | PASS |

## 4. Part 2 Single Retest of M676 Waste Model (No Refit, No Second Retest)

- **Model & parameters:** M676's exact unchanged code (`evaluateBaselinesAndModel`) and frozen fitted parameters from `m676-waste-model-receipt.json` (no refit).
- **Held-out setups:** 8 new held-out configs across `smol135-q4`, `smol360-q4`, and `qwen05-q4` that M676 never ran, with `--no-cache-prompt` (`NEW_INPUT`), warmup separated (`STEADY_STATE`), pinned to cores `0-5`.
- **Clean survival:** 8 / 8 configs (100%), 0 excluded attempts, 0 reruns.

| Threshold | Measured Result | Frozen Threshold | Pass |
| --- | --- | --- | --- |
| Clean config survival | 100.0% (8 / 8) | >= 75.0% | PASS |
| Held-out wall MAPE | 12.8262% | <= 20.0% | PASS |
| Lead over plain roofline (20.0994% MAPE) | +7.2732 pct pts | >= 5.0 pct pts | PASS |
| Lead over constant share (18.1998% MAPE) | +5.3736 pct pts | >= 5.0 pct pts | PASS |
| Held-out phase mean MAPE | 118,357.8479% | <= 25.0% | FAIL |
| Dominant phase accuracy | 87.5% (7 / 8) | >= 75.0% | PASS |

- **Overall verdict:** `NOT_VALIDATED_DROP_TO_PLAIN_ROOFLINE`
- **Consequence enforced:** Drop the complex M676 multiscale model; `PLAIN_ROOFLINE` becomes the default for M677. No second retest was run.
- **Transparent defect disclosure:** The runner sent raw prompts to `/completion` rather than chat-formatted messages to `/v1/chat/completions`. As a result, `SmolLM2-360M-Instruct` emitted a single EOS token (`genTokens = 1`, `predicted_ms = 0.001 ms`) on two configs (`rt_smol360_t6_b512_w1_med` and `rt_smol360_t3_b256_w2_long`), causing generation percentage error to explode to 674,010% and 1,219,520% and causing `qualityPassAllClean = false` on 4 of 8 configs. Under the single-retest freeze rule, this counts as a miss without a second retest.

## 5. Offline Re-analysis of M670 & M676 (Recorded Data Only)

- **M670:** 12 held-out cases, 12 contaminated blocks recorded, 8 of 12 cases marked inconclusive in M670's receipt, and all 12 cases pooled repeat 0 (`NEW_INPUT`) with repeats 1–2 (`REPEATED_INPUT`), which M675's protocol rejects unconditionally. Continuous during-trial external CPU, steal, and PSI were not recorded in M670.
- **M676:** 66 raw Part B trials, 1 originally excluded. Applying M675's 150% external CPU threshold to M676's recorded before/after snapshots flags 1 additional trial (`ho_qwen05_t8_b512_w1_med#r3`, `before=240.14%`). M676's 5289 ms trial (`ho_qwen05_t8_b512_w1_med#r1`) had no during-trial samples recorded and therefore cannot be retroactively proven external from recorded data alone.

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

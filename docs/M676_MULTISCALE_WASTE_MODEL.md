# M676 Multiscale Compute Waste Model ("Find the Waste")

**Verdict: `NOT_VALIDATED_MISS` (4 of 6 pre-registered thresholds passed; primary held-out wall MAPE `22.77%` missed the `<= 20.0%` gate and beat `PLAIN_ROOFLINE` by `2.71` percentage points rather than `>= 5.0`). Because the CPU_LIVE check did not pass, the method is NOT validated and we do NOT lean on the Blackwell B200 `SIMULATION_ONLY` figures.**

## Protocol & Integrity Metadata

- **Frozen protocol commit (before any held-out timing):** `1ac937238b4247b05d05d2c40d4d419e845b2b0b`
- **Protocol SHA-256:** `2182cb86f8a369ef4cae379c2384ed554bb21527bdefbf3088bd2195b5e496c9` (unchanged after freeze)
- **Sealed receipt:** `src/lib/autonomous-heterogeneous-compute/receipts/m676-waste-model-receipt.json`
- **Reproduce offline (no timed runs in CI):** `npx tsx scripts/check-m676-waste-model.ts`
- **Host:** Intel Xeon, 8 physical cores (`Thread(s) per core: 1`), 16 GiB RAM, Linux `6.12.115+`.
- **Hardware counters disclosure:** Linux `perf` is not installed and `perf_event_paranoid = 2`. No hardware cache-miss counters exist on this VM; cache misses are never inferred as if measured. Only `llama-server` internal timings and `/proc/<pid>/stat` + `/proc/<pid>/status` counters (`utime`, `stime`, `minflt`, `majflt`, `VmHWM`, voluntary/nonvoluntary context switches) are used.
- **Global scale disclosure:** Single-host measurement only. "Global" scale in `CPU_LIVE` means multi-process concurrent serving (2 or 4 independent `llama-server` processes on one machine), not a multi-node network.
- **Pilot & pre-Part-B crash disclosure:** One 3-request pre-freeze pilot on `qwen05-q4` verified CLI flags and `/proc` counters and is excluded from all fit/held-out data. An initial Part A run exited on arm `A4` because `llama-server b13735` rejects `--no-mmap` (expects `--load-mode none`, matching `m670_experiment.py`). Part B had not started; only that CLI flag in `m676_waste_experiment.py` was corrected, with zero changes to the frozen protocol.

## 1. Cause of M670's ~2.02x Slow First Repeat (Solved by Data)

Factorial isolation across 5 arms x 3 repeats on both `smol360-q4` and `qwen05-q4` under M670's exact flags (`-t 4 -tb 4 -b 512 -ub 256 -ngl 0 -c 2048 --no-warmup --load-mode mmap -fa auto`) proves the cause:

| Model | Arm | Startup Load | Rep 1 Wall (Prompt / Gen) | Rep 2–3 Mean Wall (Prompt) | Rep1 / Rep2–3 | Cache Tokens (R1 -> R2–3) | Minflt (R1 -> R2–3) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `smol360-q4` | `A1_M670_EXACT` (default `--cache-prompt`) | 250.7 ms | 661.0 ms (364.0 / 294.8) | 441.2 ms (15.6) | **1.50x** (2.00x pre-fix) | 0 -> **147** | 2277 -> 19.5 |
| `smol360-q4` | `A2_NO_PROMPT_CACHE` (`--no-cache-prompt`) | 609.4 ms | 1139.7 ms (565.7 / 569.8) | 933.7 ms (523.7) | 1.22x | 0 -> **0** | 2185 -> 21.0 |
| `smol360-q4` | `A4_NO_MMAP_NO_CACHE` (`--load-mode none`) | 387.0 ms | 644.7 ms (371.0 / 271.3) | 681.2 ms (358.4) | 0.95x | 0 -> **0** | 2274 -> 18.0 |
| `smol360-q4` | `A5_FRESH_PROCESS_PER_REQ` | 265.3 ms | 680.1 ms (378.2 / 299.3) | 728.0 ms (382.2) | 0.93x | 0 -> **0** | 2213 -> 2248.5 |
| `qwen05-q4` | `A1_M670_EXACT` (default `--cache-prompt`) | 1523.3 ms | 803.4 ms (393.5 / 407.3) | 432.8 ms (17.6) | **1.86x** | 0 -> **135** | 1893 -> 18.0 |
| `qwen05-q4` | `A2_NO_PROMPT_CACHE` (`--no-cache-prompt`) | 484.7 ms | 822.9 ms (403.5 / 416.8) | 840.2 ms (389.0) | **0.98x** | 0 -> **0** | 1890 -> 18.0 |
| `qwen05-q4` | `A3_WITH_WARMUP_NO_CACHE` | 552.5 ms | 948.0 ms (508.0 / 437.1) | 849.6 ms (426.5) | 1.12x | 0 -> **0** | 1907 -> 18.0 |
| `qwen05-q4` | `A4_NO_MMAP_NO_CACHE` (`--load-mode none`) | 1153.9 ms | 794.5 ms (379.6 / 412.1) | 864.7 ms (394.1) | **0.92x** | 0 -> **0** | 1904 -> 172.5 |
| `qwen05-q4` | `A5_FRESH_PROCESS_PER_REQ` | 463.7 ms | 776.2 ms (367.7 / 406.0) | 770.7 ms (359.9) | **1.01x** | 0 -> **0** | 1902 -> 1913.5 |

- **Primary cause:** `llama-server` enables `--cache-prompt` by default. Repeat 1 processed the full prompt (`cache_n = 0`, 364–394 ms); repeats 2 and 3 of the identical prompt hit the slot KV prefix cache (`cache_n = 135–147`), collapsing prompt time by **22–23x** down to 14–18 ms.
- **Ruled out as primary causes:** Process start/model load was already excluded from `servingWallMs`. Major page faults (`majflt`) were **0** across all 30 trials. First-request minor faults (~1,900–2,277) occurred identically under `--load-mode none` and `--warmup` (slot scratch buffer first-touch, negligible latency share).

### Disclosed Limitation for M670 (Sealed Receipt Unchanged)

`hw/llama-cpu-inference-runner/m670_experiment.py` did not pass `--no-cache-prompt`:
- **Stage-1 tuning (`repeats=1`):** 100% uncached (`cache_n = 0`).
- **Stage-2 confirmation (`repeats=3` on one server):** mixed 1 uncached + 2 prompt-cached repeats; its median reflected prompt-cached serving.
- **Held-out evaluation (2 halves x 3 identical repeats per prompt on one server):** mixed 2 uncached + 4 prompt-cached repeats per case; its median also reflected prompt-cached serving.
- **Arm symmetry & verdict impact:** Every M670 arm ran the identical code path (structurally symmetric). M670's `INCONCLUSIVE` / `0-of-4` verdict was also independently driven by host contamination on `smol135-q4` and `smol360-q4` and stays sealed and unchanged. Future tuning benchmarks must pass `--no-cache-prompt` or separate cached vs cold-prompt regimes explicitly.

## 2. Where Time Went on CPU_LIVE (Cell, Cluster, Single-Host Global)

Measured across 14 fit configs + 8 held-out configs (66 trials, `--no-cache-prompt`, `--warmup`, 202.3 s total runtime). Latency, CPU time, peak RSS, and allocated core-time are kept strictly separate.

- **Cell scale (1 thread, 1 worker):** Prompt processing + generation consume `> 99.3%` of serving wall time; HTTP/queue sync is `2.1–2.5 ms` (`< 0.8%`) and idle core share is `< 0.6%`.
- **Cluster scale (threads `t = 1..8`, 1 worker):** `qwen05-q4` scales `3.63x` from `t=1` (`2883.1 ms`) to `t=4` (`794.7 ms`) with `0.6%` idle core share. At `t=6..8` on this 8-core host (where the assistant's own host process uses ~1.5 cores), normal idle core share rises to `3.0–7.7%`, and `t=8` (`ho_qwen05_t8_b512_w1_med`) triggers severe barrier/scheduling convoy spikes (`5289.4 ms` on rep 3, `28.5%` idle core share, 10x slower than rep 1's `532.7 ms`).
- **Global scale (single-host multi-process, `w = 2..4`):** Concurrent 2-worker serving (`w=2, t=2`) adds ~8–9% per-request latency while doubling throughput. At `w=4, t=2` (8 cores allocated), `smol360-q4` stays at `1291.6 ms` (vs `1277.9 ms` at `w=1, t=2`) with `1.7%` idle core share, while aggregate peak RSS scales linearly (`498 MiB -> 2001 MiB`).

## 3. Held-Out Prediction Errors vs Baselines & Noise-Rule Gap

- **Excluded trials (frozen rule: `load1After > 4.5` or `externalCpuPct > 300%`):** 1 of 66 Part B trials (`ho_qwen05_t8_b512_w1_med` rep 2: `externalCpuPctAfter = 337.6%`).
- **Disclosed noise-rule gap:** `ho_qwen05_t8_b512_w1_med` rep 3 spiked 10x to `5289.4 ms` (`idleCoreShare = 28.5%`) but passed the frozen rule (`load1After = 4.10 <= 4.5`, post-trial 0.25s external CPU `<= 300%`) because `load1` is a 1-minute moving average and post-trial sampling misses mid-trial spikes. Per protocol, rep 3 stays in the **primary** result; the outlier-excluded figure is reported strictly as a **sensitivity**.

| Model | Primary Held-Out Wall MAPE (8/8) | Primary Phase Mean MAPE | Primary Dominant-Phase Acc | Sensitivity Excl. Disturbed `t=8` (7/8) Wall MAPE |
| --- | --- | --- | --- | --- |
| **`M676_MULTISCALE_WASTE_MODEL`** | **22.77%** (MISS `<= 20%`) | **22.46%** (PASS `<= 25%`) | **87.5%** 7/8 (PASS `>= 75%`) | 14.31% (phase 14.59%, dom 85.7%) |
| `CONSTANT_SHARE` baseline | 30.80% | 36.27% | 50.0% (4/8) | 23.09% |
| `PLAIN_ROOFLINE` baseline | 25.48% | 27.39% | 87.5% (7/8) | 17.10% |

On `ho_qwen05_t8_b512_w1_med` rep 1 alone (`532.7 ms`), the multiscale model predicted `523.1 ms` (`1.81%` error). However, even in the 7/8 sensitivity, the multiscale model only beat `PLAIN_ROOFLINE` by `2.80` percentage points (short of the frozen `5.0` pct pt threshold): below full-host saturation on one 8-core Xeon, a plain roofline captures most of the scaling, while the true multiscale failure mode (full-host barrier convoy at `t=8`) is a sharp regime cliff rather than a smooth linear `alpha_sync` penalty.

## 4. Blackwell B200 Application (`SIMULATION_ONLY` — UNVALIDATED)

> **Reliance warning:** Because the CPU_LIVE validation gate returned `NOT_VALIDATED_MISS`, all Blackwell B200 figures below are **unvalidated `SIMULATION_ONLY` hypotheses** (`evidenceOnly: true`, `canOverrideCpuGate: false`, `liveHardwareMeasured: false`, zero advantage claimed over NVIDIA). Do not lean on them until validated.

Published specifications checked 2026-12-29:
- NVIDIA DGX B200 (`https://www.nvidia.com/en-us/data-center/dgx-b200/`): 8x B200, 1,440 GB HBM3e total (180 GB/GPU), 64 TB/s HBM3e bandwidth (8.0 TB/s/GPU), FP4 72 PFLOPS dense / 144 PFLOPS sparse (9.0 / 18.0 PFLOPS per GPU), FP8 36 PFLOPS dense / 72 PFLOPS sparse (4.5 / 9.0 PFLOPS per GPU), 14.4 TB/s NVLink aggregate (1.8 TB/s bidirectional/GPU), ~14.3 kW max system power.
- NVIDIA Blackwell Architecture (`https://www.nvidia.com/en-us/data-center/technologies/blackwell-architecture/`): 10 TB/s die-to-die interconnect, 5th-gen NVLink 1.8 TB/s per GPU.
- NVIDIA TensorRT-LLM Disaggregated Serving (`https://nvidia.github.io/TensorRT-LLM/1.2.0/features/disagg-serving.html`): aggregated in-flight batching (IFB) vs disaggregated context/generation pools with NIXL/UCX/NVLink KV-cache exchange.

Uncertainty bands span achievable hardware efficiency: HBM bandwidth `35–65%`, Tensor Core MFU `25–55%`, NVLink efficiency `50–80%`.

- **Single-user interactive (70B FP8, 1x B200, batch=1, ISL=2048, OSL=256):** TTFT `116–256 ms`, TPOT `13.7–25.5 ms/tok` (mid `17.9 ms/tok`), `38–71 tok/s/GPU`; dominant waste is **starved compute during HBM-bound decode** (`94.8–95.5%` of wall time).
- **Batched aggregated IFB (70B FP8, 1x B200 batch=32 & 8x B200 TP8 batch=128):** TPOT `21.9–42.1 ms/tok` (`432–879 tok/s/GPU`) on 1x GPU and `7.9–14.5 ms/tok` (`345–715 tok/s/GPU`) on 8x TP8; dominant waste shifts to **HBM streaming (`23–49%`) + prefill/decode interference (`4.5–12.1%`) + TP8 NVLink collective/sync (`2.2–3.9%` of total wall)**.
- **Disaggregated prefill/decode (2P+6D on 8x B200, 70B FP8 & 120B FP4, batch=128, ISL=4096):** TTFT `931–2044 ms` (70B FP8) / `799–1754 ms` (120B FP4), TPOT `7.9–14.7 ms/tok` / `8.9–16.5 ms/tok`, `670–1315` / `648–1259 tok/s/GPU`; removes prefill/decode interference, leaving **HBM weight/KV streaming (`61–69%`) + pool-balance bubble (`4.8–5.5%`)**, with NIXL/NVLink KV transfer `< 1%` of total wall time.

### Exact Falsifiable Predictions for M678 (Rented GPU Test)

1. **`M678_FP1` (Single-user 70B FP8, 1x B200, batch=1):** TPOT `13.7–25.5 ms/tok` (mid `17.9 ms/tok`) and decode Tensor Core active utilization `< 15%`. Falsified if TPOT `< 10.5 ms/tok` or `> 32 ms/tok`, or SM Tensor Core utilization `> 15%`.
2. **`M678_FP2` (Aggregated IFB 70B FP8, 1x B200, batch=32):** TPOT `21.9–42.1 ms/tok` (mid `28.8 ms/tok`), with concurrent ISL=2048 prefill arrivals adding `11–12%` of total request wall time. Falsified if chunked-prefill IFB adds `< 4%` or `> 45%` to TPOT.
3. **`M678_FP3` (8x B200 TP8 aggregated vs 2P+6D disaggregated, 70B FP8, batch=128, ISL=4096):** TP8 NVLink all-reduce/sync accounts for `2.2–3.9%` of total request wall time, while disaggregated 2P+6D NIXL/NVLink KV transfer stays `< 1%` of total request wall time and cuts TTFT ~4x. Falsified if TP8 collective share `< 1%` or `> 15%` of total wall time, or disaggregated KV transfer exceeds `5%`.

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

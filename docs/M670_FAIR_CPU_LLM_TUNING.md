# M670 Fair CPU LLM-Inference Tuning Test

**Verdict: `INCONCLUSIVE` (0 of 4 frozen thresholds passed; `NO_WIN` on both the 4 clean `qwen05-q4` cases and the original 12-case run before contamination invalidation).**

Shiyan's early-stopping tuner (`SHIYAN_EARLY_STOP`, honestly disclosed as standard 2-stage successive halving with stratified screening plus local coordinate refinement, memory OFF, virtual chip OFF) did **not** beat `DEFAULTS`, `EXPERT_SCRIPTED`, `OPTUNA`, `RANDOM_SEARCH`, or blind `AI_ADVICE` on any held-out case (`0 / 4` clean cases; `0 / 12` in the pre-invalidation run).

## Protocol & Integrity Metadata

- **Freeze commit (pushed before held-out seed):** `d3314edb7781d46d64ac55c37894c97483301357`
- **Sealed receipt:** `src/lib/autonomous-heterogeneous-compute/receipts/m670-fair-tuning-receipt.json` (`42b1aabf7c13…`)
- **Held-out seed (drawn after freeze):** `210862645` (`heldOutPromptsSha256`: `4174e44d8bee…`)
- **Host:** Intel Xeon, 8 CPUs (`Thread(s) per core: 1`, `Core(s) per socket: 8`, `Socket(s): 1`), Linux. Verified via `lscpu -e` that **CPUs 0–3 are 4 separate physical cores**.
- **Single-host disclosure:** Machine transfer is `UNTESTED_SINGLE_HOST` and M671's 3-machine goal is `NOT_MET`.
- **Total real `llama-server` requests:** `1688` (including `288` trial-level search runs logged for offline adaptive-`K*` replay without new real runs).
- **Primary metric (frozen):** `serving_wall_ms_per_correct` (HTTP serving wall time excluding one-time model load). CPU time (`/proc/<pid>/stat`), load time, and peak RSS (`VmHWM`) are reported separately and never summed.

## Stable Deterministic Quality Check

- **Method:** Fixed-answer extractive grader applied identically to every setup including `f16`, `q8_0`, and `q4_0` (hard pass/fail constraint, zero exemptions).
- **Pre-held-out stability proof:** 3 models × 6 diverse setups × 5 repeats = **90 evaluations**.
  - **Pair disagreement rate:** `0.0000` (`0 / 18`)
  - **Trial flip rate:** `0.0000` (`0 / 90`)
- **A/A noise floor:** `3.89%` (`aaRelativeDiff = 0.03892`, above the `3.0%` minimum floor; block A median `198.69 ms` [`172.70`, `264.83`], block B median `191.24 ms` [`183.72`, `213.72`]).

## Blind AI Advice Arm Disclosure

- Copied unchanged to `hw/llama-cpu-inference-runner/m670_ai_advice.json` (SHA-256 `0c36dcc889b3d793138a42ab797023cf8ee78313a7949dacb923bf7433c09b7a`).
- Primary setup (`-t 4 -tb 4 -b 512 -ub 512 -ctk f16 -ctv f16 --load-mode mmap -fa auto --cpu-strict 1 -Cr 0-3`) was used directly as the arm and is contained inside the common search space for all tuners. Alternatives were never swapped in.
- **Disclosure:** The blind writer appears to have inspected host CPU topology via `lscpu`, and reported no benchmarks or prior results.

## Runner Defect, Contamination & Attempt-4 Rerun Disclosure

- **Defect in frozen commit `d3314edb`:** Phase 4 executed `range(1, 4)` (3 attempts) instead of 4 (1 initial + `maxRetriesPerBlock: 3`), fell through on attempt 3 even when contaminated, and `wait_until_idle` returned after 300 s with `timedOut: True` without aborting or recording per-block timeout status. Additionally, the initial run used `ps -eo pcpu` (a process lifetime average), so contamination detection was approximate and flagged decaying lifetime CPU of `sand-host/host-main.cjs` and `ps` itself.
- **Invalidation before viewing scores:** Before reading any arm results, 4 blocks with no clean attempt were marked invalid: `smol135-q4:half2`, `smol360-q4:half1`, `smol360-q4:half2`, and `qwen05-q4:half1`.
- **Attempt-4 rerun under `flock /tmp/shiyan-quiet.lock`:** After fixing `m670_experiment.py` to measure instantaneous `/proc/<pid>/stat` CPU delta and refuse committing contaminated/timed-out blocks, those 4 blocks were rerun once (attempt 4) with the exact frozen setups, prompts, and arm order:
  - `qwen05-q4:half1`: **`CLEAN_COMMITTED`** (giving 4/4 clean `qwen05-q4` held-out cases).
  - `smol135-q4:half2`, `smol360-q4:half1`, `smol360-q4:half2`: **`INCONCLUSIVE_CONTAMINATED`** (host daemon `sand-host/host-main.cjs` spiked to `145–154%` instantaneous CPU). All 8 `smol135-q4` and `smol360-q4` cases are marked `INCONCLUSIVE` and cannot count as wins or losses.
- Both the original pre-rerun raw data and the post-rerun data are preserved in the sealed receipt.

## Per-Arm Measured Results

### Clean `qwen05-q4` Held-Out Cases (4 clean cases; 8 `smol` cases `INCONCLUSIVE`)

| Arm | Search runs (3 models) | Total search ms | Quality fails (of 4) | Serving wall median ms [95% CI] | Serving CPU median ms | Peak RSS KiB | Amortized @1k jobs (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `DEFAULTS` | `0` | `0` | `1` | `378.2` [`268.3`, `981.6`] | `2405.0` | `790532` | `378.2` |
| `AI_ADVICE` | `0` | `0` | `0` | `486.8` [`420.2`, `1452.2`] | `1990.0` | `790452` | `486.8` |
| `EXPERT_SCRIPTED` | `72` | `65155` | `1` | `395.9` [`346.0`, `1106.4`] | `1935.0` | `790756` | `417.6` |
| `OPTUNA` | `72` | `74608` | `1` | `395.2` [`362.3`, `1021.0`] | `2520.0` | `790500` | `420.1` |
| `RANDOM_SEARCH` | `72` | `101277` | `1` | `490.0` [`419.7`, `1552.6`] | `2000.0` | `790640` | `523.7` |
| `SHIYAN_EARLY_STOP` | `72` | `65386` | `1` | `316.9` [`296.9`, `1084.3`] | `2615.0` | `790428` | `338.7` |

### Original Pre-Invalidation Run (all 12 cases, contaminated blocks included; verdict `NO_WIN`)

| Arm | Quality fails (of 12) | Serving wall median ms [95% CI] | Serving CPU median ms | Peak RSS KiB | Amortized @1k jobs (ms) |
| --- | --- | --- | --- | --- | --- |
| `DEFAULTS` | `2` | `513.2` [`195.5`, `884.1`] | `3485.0` | `520912` | `513.2` |
| `AI_ADVICE` | `2` | `418.4` [`199.5`, `492.3`] | `1670.0` | `520751` | `418.4` |
| `EXPERT_SCRIPTED` | `1` | `395.9` [`254.4`, `662.3`] | `2377.5` | `520963` | `417.6` |
| `OPTUNA` | `2` | `329.7` [`193.3`, `517.8`] | `1922.5` | `423508` | `354.6` |
| `RANDOM_SEARCH` | `4` | `372.4` [`152.6`, `458.5`] | `1687.5` | `396096` | `406.2` |
| `SHIYAN_EARLY_STOP` | `2` | `375.7` [`222.9`, `934.4`] | `2932.5` | `462765` | `397.5` |

## Frozen Success Thresholds

| Threshold | Post-rerun status | Evidence |
| --- | --- | --- |
| 1. `>= 10%` lower median primary cost vs `DEFAULTS` at `1k`, `10k`, `100k` jobs | **FAIL** (`INCONCLUSIVE`) | `+10.45%` / `+15.64%` / `+16.16%` on 4 clean cases (break-even `356` jobs), blocked by 8 inconclusive cases |
| 2. `>= 3%` better than best free alternative outside noise / non-overlapping CIs | **FAIL** | Overlapping 95% CIs vs `AI_ADVICE` (only 0-fail free arm on clean cases; break-even `129` jobs); on pre-rerun 12 cases `OPTUNA` (`329.7 ms`) beat Shiyan (`375.7 ms`) |
| 3. Wins on `>= 70%` of held-out cases | **FAIL** | `0 / 12` (`0.0%`) vs best free alternative and `0 / 12` vs `DEFAULTS` |
| 4. Zero quality failures | **FAIL** | `1` failure on 4 clean cases (`qwen05-q4__multi_step_medium`); `2` failures in original 12-case run |

## Reproduce

```bash
bash hw/llama-cpu-inference-runner/run-m670.sh
```

CI validates the sealed receipt via `npx tsx scripts/check-m670-fair-tuning.ts` and never runs benchmarks.

Customer savings remain `UNMEASURED_UNTIL_CUSTOMER_RUN`. `billingWritesEnabled: false`, `autoBillingAllowed: false`, `autoMergeAllowed: false`.

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

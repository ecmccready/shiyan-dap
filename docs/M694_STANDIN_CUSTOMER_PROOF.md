# M694 Internal Stand-In Customer Proof (Nightly CPU LLM Batch Extraction)

**Evidence boundary:** `CPU_LIVE` · **Workload provenance:** `INTERNAL_STAND_IN` (not a customer, not customer production savings) · **Customer savings status:** `UNMEASURED_UNTIL_CUSTOMER_RUN` · **Physical board:** `needs real board` · **GPU/TPU:** `NOT_AVAILABLE` · **Virtual Silicon:** `SIMULATION_ONLY`.

This run demonstrates the merged M683/M692 Customer Proof Kit end-to-end on a realistic B2B CPU workload chosen as an internal stand-in. It is **not** customer evidence and **does not** claim Shiyan beats free tools.

## Workload and Current Setup

- **Stand-in job:** Nightly CPU LLM batch extraction (`src/lib/autonomous-heterogeneous-compute/m694-standin/batch_extract.py`).
- **Model & runtime:** `SmolLM2-360M-Instruct-Q4_K_M.gguf` executed via `llama-cli` (`llama.cpp` build `b13735`), greedy decoding (`--temp 0 --seed 1`), 4 fixed business-document extraction / short-QA records (`batch_records.json`).
- **Current setup (`current-defaults`):** Out-of-the-box `llama-cli` defaults (no `-t`/`-tb`, default `-b`/`-ub`, default `-fa`, default KV/mmap).
- **Deterministic answer checker (`answerCheck.type = "command"`):** `check_batch_extract.py` parses JSON stdout from stdin and exits 0 only if all 4 record IDs appear in exact order and every required ground-truth field is present in each record's generated reply. Weak `exit_zero` checking is not used.

## Candidates and Free-Tool Arm

| Candidate ID | Source | Source tool | Flags | Search median diff vs current (3 clean pairs) | Search answer failures |
| --- | --- | --- | --- | --- | --- |
| `shiyan-t4-b256-fa-on` | `shiyan` | Shiyan CPU runtime profile | `-t 4 -tb 4 -b 256 -ub 128 -fa on` | `-21.08%` | 0 |
| `shiyan-t6-b256-fa-on` | `shiyan` | Shiyan CPU runtime profile | `-t 6 -tb 6 -b 256 -ub 128 -fa on` | `-30.51%` | 0 |
| `free-tool-expert-t4` | `free_tool` | llama.cpp hand-tuned CLI flags | `-t 4 -tb 4` | `-15.12%` | 0 |
| `free-tool-expert-t6-b512` | `free_tool` | llama.cpp hand-tuned CLI flags | `-t 6 -tb 6 -b 512 -ub 256` | `-37.20%` | 0 |

## Sealed Confirmation Result

- **Proof file:** `src/lib/autonomous-heterogeneous-compute/receipts/m694-standin-llm-batch-proof.json`
- **SHA-256 seal:** `000ff355e7f778ac98a1818118e73d10bd68213e026ea380dbb03ed05f00ba72`
- **Verdict:** `BETTER` · **Recommendation:** `CONSIDER_CANDIDATE`
- **Proven alternative:** `free-tool-expert-t6-b512` (`Free tool (hand-tuned llama.cpp): -t 6 -tb 6 -b 512 -ub 256`)
- **Confirmation pairs:** 8 clean pairs (1 disturbed attempt excluded and rerun; rerun cost included in full cost)
- **Wall time:** `6,010.6 ms` → `4,044.1 ms` (**`-33.55%`** median paired diff; 95% bootstrap CI `[-41.88%, -25.00%]`, entirely below the `-2.0%` noise floor)
- **CPU time:** `14,380 ms` → `11,095 ms` (**`-22.59%`**)
- **Peak memory:** `770,894 KB` → `770,534 KB` (`-0.04%`)
- **Answer failures:** **0** (current: 0, candidate: 0 across precheck, search, and confirmation)

### Free-Tool Disclosure

- **Status:** `FREE_TOOL_SUPPLIED_PROVEN_ALTERNATIVE`
- **Disclosure:** A free tool (`llama.cpp hand-tuned CLI flags`) supplied the proven alternative. Beating the default setup is **not** beating free tools; in this run, the best free-tool CLI flags beat both defaults and the Shiyan profiles tested. The Workbench proof viewer (`/workbench/proof`) displays this disclosure directly in the "Vs the best free option tested" section.

## Full Cost Accounting, Repeat Horizon, and Break-Even

All costs are in `core-ms` (`wall_ms × 6 reserved trial cores`):

- **Current median cost per job:** `36,063.64 core-ms`
- **Chosen median cost per job:** `24,264.63 core-ms`
- **Gross savings per job:** `11,799.01 core-ms` (`32.72%`)
- **Full one-time proof cost:** **`1,433,281.89 core-ms`**
  - Answer precheck: `38,151.40 core-ms`
  - Search (all 4 candidates, including 2 reruns): `863,187.65 core-ms` (`0` failed-answer search cost)
  - Confirmation (8 clean pairs + 1 rerun): `531,942.84 core-ms`
  - Extra free-tool comparison cost: `0 core-ms` (winning candidate was already the best free option)
  - Disturbed & rerun attempts (included in above): `181,579.41 core-ms`
- **Break-even:** **122 future jobs** (`ceil(1,433,281.89 / 11,799.01) = 122`).

| Repeat horizon (nightly batch) | Current total (`core-ms`) | Chosen + full proof cost (`core-ms`) | Net savings (`core-ms`) | Net savings (%) | Paid back? |
| --- | --- | --- | --- | --- | --- |
| 90 nightly jobs (1 quarter) | 3,245,727.7 | 3,617,098.9 | -371,371.2 | -11.44% | No (success fee = $0) |
| 180 nightly jobs (6 months) | 6,491,455.5 | 5,800,915.9 | +690,539.5 | +10.64% | Yes |
| 365 nightly jobs (1 year) | 13,163,229.1 | 10,289,873.2 | +2,873,356.0 | +21.83% | Yes |

## Host and Limits

- **Host:** Shared 8-vCPU `Intel(R) Xeon(R) Processor` KVM Linux VM (`taskset` pinned: trial cores `0,1,2,3,4,5`, harness cores `6,7`).
- **Recorded host load:** Before run `2026-12-30T04:15:33-08:00` load average `0.93, 0.70, 0.76` (CPU PSI `some avg10=0.79`); after run `2026-12-30T04:19:54-08:00` load average `3.04, 2.24, 1.39` (CPU PSI `some avg10=5.20`).
- **Limits:**
  - Internal stand-in workload only (`demonstration: true`); does not establish real customer production savings (`UNMEASURED_UNTIL_CUSTOMER_RUN`).
  - Run on a shared cloud VM rather than dedicated bare metal.
  - Answer checker runtime is not included in M683's `fullCost` (per M683 kit design).
  - Applies only to this model, prompt batch, binary, and machine.

## Reproduce and Verify

```bash
# Check host support
npx tsx scripts/run-m683-customer-proof.ts --check-host

# Run the stand-in proof (set M694_LLAMA_CLI and M694_LLAMA_MODEL if not in default cache paths)
npx tsx scripts/run-m683-customer-proof.ts \
  --config src/lib/autonomous-heterogeneous-compute/m694-standin/m694-standin-llm-batch.config.json \
  --out src/lib/autonomous-heterogeneous-compute/receipts/m694-standin-llm-batch-proof.json

# Verify the SHA-256 seal
npx tsx scripts/run-m683-customer-proof.ts \
  --verify src/lib/autonomous-heterogeneous-compute/receipts/m694-standin-llm-batch-proof.json

# Run the offline M694 verification check (seal, Workbench view model, pricing & honesty checks)
npx tsx --tsconfig ./tsconfig.json scripts/check-m694-standin-proof.ts
```

Open `/workbench/proof` in the Workbench and load `src/lib/autonomous-heterogeneous-compute/receipts/m694-standin-llm-batch-proof.json` to inspect the buyer view directly.

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

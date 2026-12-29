# Shiyan DAP — Open Research Tracks & Known Limits

This page documents every open weakness and unproven area on the fringes of Shiyan's Compute/Silicon stack. Each track states **what we know today**, **why it does not block the commercial core**, and **what measured evidence would promote it**.

For the single-source classification of every published result, see [`src/lib/autonomous-heterogeneous-compute/m679-results-protocol.ts`](../src/lib/autonomous-heterogeneous-compute/m679-results-protocol.ts) or the "What we've proven" view on `/workbench` and `/launch`.

---

## 1. Generated CPU kernels vs LIBXSMM (M668)

- **What we know:** On 4 unseen small-matrix CPU workloads (batched GEMM and fused GEMM+bias+ReLU), evolutionary C kernel search achieved **0 of 4** promoted wins against the strongest native baseline. LIBXSMM JIT was faster in 3 of 4 workloads and within the 3% noise floor in 1. Break-even runs were `NEVER` on all 4.
- **Why it does not block the commercial core:** The commercial Workbench does not require beating hand-tuned assembly libraries like LIBXSMM or OpenBLAS on small dense matrices; it evaluates candidate configurations and fails closed to the customer's baseline whenever no verified improvement exists.
- **What evidence would promote it:** A sealed held-out CPU receipt showing statistically significant, repeatable speedups outside the noise floor against LIBXSMM, OpenBLAS, and GCC `-O3 -march=native` with search and compilation costs included.

## 2. Memory cost and experience reuse (M656, M660)

- **What we know:** Reusing prior optimization memory did not pay for itself in live CPU tests. In M656, memory had higher total first-run cost than cold start on all 4 held-out workloads (`DID_NOT_HELP`). In M660 Test 2, cold-start search averaged 2.87 runs to target versus 3.67 with memory (`NO_COMPOUNDING`).
- **Why it does not block the commercial core:** Cold-start workload evaluation, verification, and proof packaging work without relying on memory reuse. Memory is never allowed to override a live baseline check.
- **What evidence would promote it:** Held-out multi-workload CPU or GPU runs where memory-guided search beats cold start, scrambled memory, and warm-started Optuna on total cost (including memory build, lookup, and update costs).

## 3. GPU and TPU live hardware evidence (M657)

- **What we know:** No GPU or TPU hardware has been measured yet. `GPU/TPU` remains `NOT_AVAILABLE`, and CPU is the sole live execution substrate today.
- **Why it does not block the commercial core:** CPU workloads can be baselined, verified, and packaged today, and Shiyan makes zero GPU performance claims.
- **What evidence would promote it:** Sealed live GPU receipts from real GPU hardware (such as cuBLAS/vLLM/TensorRT baselines vs Shiyan candidates) with full search cost and reproducibility checks, run only after explicit approval of hardware rental.

## 4. Virtual chip / Virtual Silicon (`SIMULATION_ONLY`)

- **What we know:** Virtual Silicon and equivalent-linear models are strictly `SIMULATION_ONLY` added evidence (`evidenceOnly: true`, `canOverrideCpuGate: false`, `liveHardwareMeasured: false`). In M660, virtual-chip guidance did not reduce real runs and was marked `DO_NOT_KEEP`.
- **Why it does not block the commercial core:** Virtual Silicon never gates or overrides live CPU proof or customer acceptance.
- **What evidence would promote it:** Held-out live hardware runs demonstrating that virtual-chip proposals reduce total real-run search cost compared with virtual-chip-off search on the same budget.

## 5. 4D-SCP adaptive selector (`STUB_ONLY` / simulated)

- **What we know:** The retained 4D-SCP v0.3 adaptive selector result (+37.98% / 606.88 microseconds vs always-hybrid, 12/12 bit-exact) was measured in **Icarus Verilog 12.0 simulation** (`fixtures/capability/adaptive-compute-v03.json`). 4D-SCP remains unwired from all production routes (`STUB_ONLY`).
- **Why it does not block the commercial core:** Production routes do not import 4D-SCP; the commercial software core runs independently on standard CPUs.
- **What evidence would promote it:** Physical hardware execution on a real FPGA or silicon board with measured wall-clock time, bit-exact verification, and measured power.

## 6. Physical board validation ("needs real board")

- **What we know:** Physical chip status is `NOT_ESTABLISHED`, the acquisition gate is `LOCKED (0 of 5)`, and physical board power and timing remain **"needs real board"**.
- **Why it does not block the commercial core:** Shiyan launches first as software that measures and verifies workloads on hardware customers already own.
- **What evidence would promote it:** Running the committed bitstream on a physical board with independent power and timing instrumentation, only under an approved pilot or hardware program.

## 7. Modeled economics and synthetic suites (M595, M596, M610, M627, M629, M631, M641, M645–M651)

- **What we know:** Earlier headline figures — including M595's +866% transfer figure, M627's operation-count amortization, M631's synthetic benchmark suite, and M641's full-system economics sheet — were computed from synthetic cost units, operation counters, or analytical formulas with no hardware wall clock or RSS measurement. All are classified as **Modeled** in M679.
- **Why it does not block the commercial core:** They are quarantined out of measured-win claims and kept only as internal design checks and framing models.
- **What evidence would promote it:** Replacing synthetic cost counters with sealed live hardware receipts under the M655/M668/M670 measurement rules.

## 8. Customer production cost savings

- **What we know:** External customer savings are unmeasured (`UNMEASURED_UNTIL_CUSTOMER_RUN`). No external customer production runs, revenue, or achieved savings are claimed.
- **Why it does not block the commercial core:** The commercial model is proof-first: a customer runs their own workload, inspects the verified receipt, and pays only after verified value.
- **What evidence would promote it:** Completed customer-run proof and acceptance receipts on a real customer workload.

## 9. Customer network effects (verified experience reuse)

- **What we know:** Reusing verified optimization records across workloads is the intended compounding mechanism, but there is **no measured customer network effect yet**, and internal memory-reuse tests (M656 and M660) did not yet pay for themselves.
- **Why it does not block the commercial core:** Each single customer run stands on its own verified baseline-vs-candidate receipt without needing a network effect to deliver value.
- **What evidence would promote it:** Measured cross-workload and cross-deployment reductions in total search-plus-execution cost on held-out workloads, beating cold start and warm-started open-source tuners.

---

## 10. Fair tuning test and noisy host timing (M670)

- **What we know:** The fair held-out tuning test across three small models is finished, and the overall result is **inconclusive, with no win**. 8 of 12 held-out cases had unusable timings because other software on the test machine loaded the CPU. On the 4 cases with clean timings, Shiyan won 0 against default settings and 0 against the best free alternative, and the setup Shiyan chose failed 1 quality case. The test program also had a defect that kept a noisy third attempt; the affected blocks were invalidated before scoring. See [`docs/M670_FAIR_CPU_LLM_TUNING.md`](M670_FAIR_CPU_LLM_TUNING.md) and the sealed receipt `src/lib/autonomous-heterogeneous-compute/receipts/m670-fair-tuning-receipt.json`.
- **Why it does not block the commercial core:** The Workbench measures each customer workload against its own baseline and keeps the baseline whenever no verified improvement exists, so an inconclusive internal tuning test does not change what a customer is shown.
- **What evidence would promote it:** A repeat of the held-out test on a **quiet machine** dedicated to the run, with background load checked during every timing block, clean timings for all 12 cases, and zero quality failures, scored against the same frozen thresholds.

## 11. Offline replay of tuning ideas (M671–M674)

- **What we know:** M671–M674 replayed the 288 recorded M670 search trials offline. This is a retrospective replay (`RETROSPECTIVE_REPLAY`), not a new benchmark and not held-out evidence. See [`docs/M671_M674_ADAPTIVE_REPLAY.md`](M671_M674_ADAPTIVE_REPLAY.md).
  - **Adaptive stopping (M671):** it used a median of 11.5 of 24 trials, but had no meaningful full-cost gain over a fixed 24 trials (-0.06% at 10,000 jobs), and it chose a setting worse by more than the noise floor in 5 of 12 sequences. Using fewer trials is not a win here. It is not carried forward.
  - **Cost-surface prediction (M672):** dropped, because it did not beat the nearest-setup comparison on enough models.
  - **Adaptive allocation (M673):** skipped, because neither earlier idea showed a real signal.
  - **Cross-model transfer (M674):** dropped, because it did not beat cold start or scrambled memory overall.
  - No timed follow-up test (M675) is planned for these ideas.
- **Why it does not block the commercial core:** These are internal search-strategy ideas. The customer path does not depend on them.
- **What evidence would promote it:** A new idea that shows a full-cost gain over fixed-budget search and cold start in offline replay, then a held-out timed run on a quiet machine.

## 12. Measurement integrity core and M676 waste-model retest (M675)

- **What we know:** M675 built a reusable Linux measurement core (continuous 75 ms external CPU, steal, PSI, and context-switch sampling, core pinning via `taskset`, paired seeded-random A/B trials with pair-level reruns, interference-only exclusion, explicit cache-state separation, and bootstrap intervals). It passed all frozen validation gates: 0% A/A false-win rate (0 of 10), 100% detection of an injected 15% slowdown (5 of 5), 100% flagging of injected background load (6 of 6), and 3.60% median sampler overhead. See [`docs/M675_MEASUREMENT_INTEGRITY.md`](M675_MEASUREMENT_INTEGRITY.md).
- **Single retest of the M676 waste model:** On 8 new held-out CPU configs with caching off and M676's unchanged parameters, wall-time error was 12.83% (beating plain roofline by 7.27 percentage points), but phase error failed its frozen 25% cap because the runner called `/completion` instead of chat-formatted `/v1/chat/completions`, causing one small model to stop after 1 token. Under the no-second-retest rule, this counts as a miss: the complex multiscale model is dropped and plain roofline becomes the default for M677.
- **Why it does not block the commercial core:** The validated measurement core is ready for the customer proof kit (M683), and plain roofline provides a simpler, honest baseline for M677.
- **What evidence would promote it:** Any future model replacing plain roofline must pass a fresh, pre-registered held-out test with chat-formatted prompts, zero quality failures, and all phase and wall thresholds met on a quiet machine.

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

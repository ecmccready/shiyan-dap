# V1.5: 4D-SCP Virtual Sufficiency Proof & G1-G7 Certification (`aethel.v15-virtual-sufficiency/1`)

## Core Thesis
A virtual chip replaces a physical board as the primary execution and validation environment for a defined workload class when it demonstrates equivalent functional behavior against an **independently specified computational contract**.

V1.5 does **not** attempt to reproduce a physical board, nor does it make physical-board comparison a prerequisite for acceptance. Instead, it proves that the board's necessary computational, state, I/O, feedback, persistence, and verification functions can be performed, observed, measured, and validated entirely inside the virtual environment.

- **Primary Execution Plane:** Independent Computational Contract (`evaluateScp4dOracle`) + Software Reference Model (`aethel.scp4d-sw/1`) + Software-Defined Virtual Chip (`VirtualScp4dChip`) + Live RTL Co-Simulation (`Icarus Verilog` against sealed read-only `hw/scp4d/rtl/scp4d_fsd.v` and `scp4d_ede.v`).
- **Optional External Comparator:** Physical FPGA or board (`OPTIONAL_EXTERNAL_COMPARATOR`, `NOT_REQUIRED_FOR_ACCEPTANCE`).
- **Honest Hardware Status:** CPU is the sole live customer execution substrate; GPU/TPU `NOT_AVAILABLE`; Virtual Silicon `SIMULATION_ONLY`; 4D-SCP `STUB_ONLY`; physical chip `NOT_ESTABLISHED`; physical board remains `"needs real board"`.

## 6 Functional Pillars
1. **Execution (`P1_EXECUTION`):** Virtual chip executes all 14 golden 4D-SCP workloads across `scp4d_fsd` and `scp4d_ede` (sparse, medium, dense, relational, boundary/INT32, empty/full-active, and out-of-bounds error latch).
2. **State (`P2_STATE`):** Internal state (`codes`, `decisions`, `activeFlags`, `dirtyQueue`, `frameIndex`, `totalEvals`, `totalCycles`, `err`, `errCode`, `stateSha256`) is directly observable and bit-for-bit reproducible.
3. **Input/Output (`P3_INPUT_OUTPUT`):** Identical defined inputs produce bit-exact outputs across the Independent Contract Oracle, Software Reference Model, Virtual Chip, and Live RTL Simulation.
4. **Feedback (`P4_FEEDBACK`):** Controlled state and configuration perturbations (code crossing threshold, threshold shifts, relational mode changes) produce deterministic, measurable, oracle-verified output deltas.
5. **Persistence (`P5_PERSISTENCE`):** Mid-stream virtual-chip state serializes to a canonical SHA-256-sealed JSON checkpoint (`aethel.v15-chip-checkpoint/1`), rejects tampered checkpoints deterministically, survives cold restart into a brand-new chip instance with zero shared references, and completes execution bit-for-bit identically to uninterrupted execution.
6. **Verification (`P6_VERIFICATION`):** Automated verification runner (`scripts/check-v15-virtual-sufficiency.ts`) certifies all 7 gates (`G1-G7`) and emits a deterministic SHA-256 certification bundle.

## 6 Acceptance Criteria
1. **`AC1_CONTRACT_EQUIVALENCE`:** Identical functional results against an independently defined computational contract.
2. **`AC2_ZERO_BOARD_DEPENDENCY`:** Zero dependency on physical-board inputs, outputs, drivers, device paths, or hardware environment variables at runtime.
3. **`AC3_CLEAN_ENV_REPEATABILITY`:** Repeatable execution across fresh clean environments (verified by spawning an isolated child process with a stripped minimal environment and fresh temp home/tmpdir).
4. **`AC4_FAULT_INJECTION_RECOVERY`:** Deterministic fault detection, isolation, and bit-exact recovery across mid-stream crash, dropped shard, silent corrupted decision bit, and tampered checkpoint fallback scenarios.
5. **`AC5_MEASURED_PERFORMANCE_RESOURCES`:** Measured host wall-clock latency, frame/decision throughput, heap delta, cycle-model bounds, EDE-vs-FSD sparse cycle ratio, and informational synthesis resource estimates tagged `SYNTHESIS_ESTIMATE_ONLY`.
6. **`AC6_PHYSICAL_TESTING_BOUNDARIES`:** Explicit immutable manifest detailing what virtual execution proves versus what still requires physical hardware testing.

## 7 Formal Gates (`G1-G7`)
| Gate | Name | Pass Threshold |
|---|---|---|
| **G1** | Correctness | 100% pass on all 14 golden vectors across Contract Oracle, Software Reference Model, Virtual Chip, and Live RTL Co-Sim |
| **G2** | Independence | 0 physical-board dependencies at runtime; `physicalHardwareExcludedFromAcceptance: true` |
| **G3** | Determinism | Identical `stateSha256` and output digests across repeated runs + 100% pass on 4 feedback sensitivity probes |
| **G4** | Recovery | 100% pass on cold-restart checkpoint persistence, tamper rejection, and 4 injected-fault recovery scenarios |
| **G5** | Coverage | 100% (14/14) of declared operations and state-transition classes exercised |
| **G6** | Reproducibility | Isolated clean-environment child process matches `deterministicPayloadSha256` bit-for-bit |
| **G7** | Performance | Measured virtual latency, throughput, heap delta, cycle-bound compliance, and EDE sparse ratio meet declared targets |

**Strict Gate Integrity Rule:** Any `FAIL` or `SKIPPED` gate sets `certified: false`. A skipped or failed gate is never promoted to `PASS`.

## Explicit Physical-Testing Boundaries
Virtual execution proves functional, state, I/O, feedback, persistence, fault-recovery, and cycle/host-envelope behavior. The following domains explicitly remain outside virtual certification and still require physical hardware testing (`physicalBoardStatus: "needs real board"`):
1. Electrical power draw, IR drop, and thermal dissipation
2. Physical clock-tree jitter, metastability MTBF, and PVT corners
3. Pad/pin drive strength, SerDes eye margins, and board-level setup/hold timing
4. PCB trace crosstalk, ground bounce, and EMI/EMC compliance
5. Manufacturing yield, soft-error rate, and silicon aging/reliability

## Verification Commands
```bash
npx tsx scripts/check-v15-virtual-sufficiency.ts
npx tsx scripts/check-v15-virtual-sufficiency.ts --json
```

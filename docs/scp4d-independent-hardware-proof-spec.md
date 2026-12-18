# 4D-SCP Independent Hardware Proof & Synthesis Foundation (`aethel.scp4d-hw-proof/1`)

## 1. Guiding Principle & Scope

This specification defines the intended behavior, formal properties, randomized differential verification protocol, workload-challenge comparison, and FPGA synthesis estimation framework for the 4D-SCP decision engines (`scp4d_fsd` and `scp4d_ede`).

Its architectural purpose is **proving that autonomous optimization can improve not just which workload executes, but the design of the machine executing it—advancing software-native development without making a physical board the immediate bottleneck.**

- **Zero-UI, software-native:** No UI components, no database migrations, no new API routes, and zero modifications to sealed RTL or proof paths (`hw/scp4d/**`, `src/scp/**`, `src/acv/**`, `src/lib/level4/**`, `src/lib/aethel-v1/**`).
- **Strict evidence boundary:**
  - CPU is the sole live customer execution substrate.
  - RTL simulation and synthesis estimates are labeled `SYNTHESIS_ESTIMATE_ONLY` and are strictly separate from physical silicon measurements.
  - Physical chip status remains `NOT_ESTABLISHED`; physical board status remains `needs real board`.

---

## 2. Independent Functional Specification

The 4D-SCP decision processor maintains a state vector of `cfg_D` elements indexed `0 .. cfg_D - 1`, where `1 <= cfg_D <= 2^ADDR_W` (default `ADDR_W = 8`, maximum `DEPTH = 256`).

### 2.1 State & Reset Contract
- Each element `e in [0, cfg_D - 1]` stores:
  - `code[e]`: signed 32-bit two's-complement integer (`[-2147483648, 2147483647]`), initialized to `0` on synchronous reset `rst = 1`.
  - `dec[e]`: 1-bit decision state (`0` or `1`), initialized to `0` on synchronous reset `rst = 1`.
- In `scp4d_ede`, each element additionally tracks a 1-bit `dirty[e]` flag (initialized to `0`) and an optional relational fan-out table `fan[src]` with `FAN` (default `4`) target slots and a `FAN`-bit validity mask `cfg_vld`. Note: `fan_tgt_m` and `fan_vld_m` are software-configured BRAMs written via `cfg_we` and are not cleared by `S_CLEAR`, so callers enabling `mode_relations = 1` must initialize all `0..cfg_D-1` fan entries via `cfg_we` prior to streaming.
- Asserting `rst = 1` either initially or mid-stream clears `code`, `dec`, `dirty`, the EDE FIFO queue, error latches, and `done` cleanly before returning to `S_CLEAR` and then `S_IDLE`.

### 2.2 Parameter & Input Contract
- `cfg_D` must satisfy `1 <= cfg_D <= 2^ADDR_W`. Values `cfg_D == 0` or `cfg_D > 2^ADDR_W` are illegal preconditions rejected by the independent oracle.
- `threshold` is a signed 32-bit two's-complement integer.
- Input beats arrive on a ready/valid interface (`in_valid`, `in_ready`) carrying:
  - `in_elem` (`ADDR_W`-bit unsigned index)
  - `in_code` (signed 32-bit integer)
  - `in_event` (1-bit: whether this beat updates `code[in_elem]`)
  - `in_eof` (1-bit: terminates the current frame and triggers evaluation)
  - `in_last` (1-bit: when asserted with `in_eof`, marks the final frame and latches `done = 1` upon frame completion)

### 2.3 Signed Arithmetic & Decision Semantics
- Decision function for element `e`:
  `nd(e) = (signed32(code[e]) > signed32(threshold)) ? 1 : 0`
- Note strict greater-than (`>`): when `code[e] == threshold` (including `INT32_MIN == INT32_MIN` and `INT32_MAX == INT32_MAX`), `nd(e) == 0`.
- Duplicate updates within the same frame follow **last-write-wins** semantics for `code[e]`, and each element is evaluated at most once per frame.
- At frame evaluation (`in_eof = 1`):
  - If `nd(e) != dec[e]`, the processor updates `dec[e] = nd(e)` and emits `(out_valid = 1, out_elem = e, out_decision = nd(e))`.
  - If `nd(e) == dec[e]`, no output beat is emitted.
  - Following evaluation of all required elements for the frame, `out_eof` pulses for the completed frame; if `in_last = 1` was latched, `done` asserts.

### 2.4 Error-Code Contract
| Condition | Applies To | Latched Signals | Post-Error Behavior |
|---|---|---|---|
| `in_event = 1` and `in_elem >= cfg_D` | FSD, EDE | `err = 1, err_code = 1` | Halts in `S_ERR`; `in_ready = 0`, `done = 0`, `out_valid = 0` |
| `mode_relations = 1`, active fan slot `cfg_vld[i] = 1`, and `tgt[i] >= cfg_D` | EDE | `err = 1, err_code = 2` | Halts in `S_ERR`; `in_ready = 0`, `done = 0`, `out_valid = 0` |
| `cfg_we = 1` and `cfg_src >= cfg_D` | EDE | `err = 1, err_code = 3` | Halts in `S_ERR`; `in_ready = 0`, `done = 0`, `out_valid = 0` |

A masked-off fan-out slot (`cfg_vld[i] == 0`) with an out-of-bounds target index must **not** trigger an error.

---

## 3. Formal Properties Verified Directly on RTL Signals

1. **`P1_READY_VALID_HANDSHAKE` (Safety):** Beats are consumed only when `in_valid && in_ready`; `in_ready` remains `0` during `S_CLEAR`, active evaluation, `cfg_we` (EDE), and `S_ERR`.
2. **`P2_NO_DUPLICATE_EMISSIONS` (Safety):** Within any single frame (between reset/prior `out_eof` and the next `out_eof`), no element index `e` is emitted more than once.
3. **`P3_EOF_COMPLETION` (Liveness):** Every non-error frame produces an active `out_eof` pulse and `in_last = 1` latches `done = 1` without corrupting prior emissions.
4. **`P4_BOUNDED_COMPLETION` (Liveness):** Every valid run terminates in `done = 1` or `err = 1` within the deterministic analytical upper cycle bound `maxCycleBound(cfg_D, beats, frames, mode_relations)`.
5. **`P5_ERROR_STATE_SAFETY` (Safety):** Invalid inputs enter `S_ERR` with the exact documented `err_code` (`1`, `2`, or `3`) and never assert `done = 1` or `out_valid = 1` after entering `S_ERR`.
6. **`P6_FSD_EDE_EQUIVALENCE` (Equivalence):** On every legal program within the reset-consistent equivalence domain (`threshold >= 0`, or `threshold < 0` with all `0..cfg_D-1` elements initialized on Frame 0 so reset `dec[e] = 0` is consistent with `0 > threshold`), `scp4d_fsd` and `scp4d_ede` emit identical canonical per-frame `(elem, decision)` sets and reach bit-exact final decisions. On sparse streams with `threshold < 0` and untouched elements, both designs are independently verified against their respective semantic oracles (FSD eagerly flips untouched `code = 0 > threshold` elements on Frame 0; EDE evaluates only touched elements).

---

## 4. Independent Differential Testing & EDE Workload Challenge

- **Independent Oracle:** `src/lib/scp4d-hw-proof/oracle.ts` implements the specification directly without importing `src/lib/software-models/scp4d-processor.ts`.
- **Seeded Differential Streams:** Deterministic `mulberry32` PRNG streams cover varied `cfg_D`, signed boundaries, duplicate updates, empty frames, and relational fan-out, comparing live compiled RTL (`iverilog`/`vvp`) against the oracle and preserving any failing seeds in `failingSeeds`.
- **EDE Workload-Challenge Suite:** Tests four distinct workload regimes on live RTL to challenge the EDE advantage honestly:
  1. `sparse_temporal` (~6.25% churn/frame) — EDE achieves strong eval and cycle reduction.
  2. `medium_density` (~34.4% churn/frame) — crossover regime.
  3. `dense_high_churn` (100% churn/frame) — challenges EDE honestly: EDE matches eval count but incurs higher cycle count than FSD due to per-event FSM and queue overhead.
  4. `adversarial_relational_fanout` (`mode_relations = 1`, ~40.6% direct churn with full `FAN = 4` fan-out) — measures relational propagation cost against FSD.

---

## 5. Synthesis & Implementation Estimates (`SYNTHESIS_ESTIMATE_ONLY`)

- Read-only synthesis of sealed `hw/scp4d/rtl/scp4d_fsd.v` and `hw/scp4d/rtl/scp4d_ede.v` via `yosys` (`synth_ecp5`) and place-and-route timing estimation via `nextpnr-ecp5` (`--85k --package CABGA756`) executed strictly in `os.tmpdir()`.
- Records total cells, `TRELLIS_COMB`, `TRELLIS_FF`, `DP16KD` block RAMs, longest topological path (`ltp`), critical path delay (`ns`), and estimated max clock (`Fmax` MHz).
- All synthesis metrics are tagged `SYNTHESIS_ESTIMATE_ONLY` and never conflated with physical silicon characterization.

---

## 6. Reproducible Certification Bundle (`aethel.scp4d-hw-proof/1`)

The standalone CLI verifier (`scripts/check-scp4d-hw-proof.ts --json`) emits a deeply frozen, SHA-256-sealed JSON bundle containing:
- Sealed RTL source SHA-256 hashes and exact EDA tool versions
- Explicit per-gate statuses (`PASS` | `FAIL` | `SKIPPED_TOOL_UNAVAILABLE`) with strict status algebra: **`overallStatus` is `PASS` if and only if every required gate is `PASS`; any `FAIL` or `SKIPPED_TOOL_UNAVAILABLE` never becomes `PASS`**
- Exhaustive, formal property, and seeded differential reports (with `failingSeeds`)
- `synthesisEstimates` (`SYNTHESIS_ESTIMATE_ONLY`)
- `machineDesignComparison` auditing `scp4d_fsd` vs `scp4d_ede` across correctness, workload-regime efficiency, and FPGA resource/timing trade-offs

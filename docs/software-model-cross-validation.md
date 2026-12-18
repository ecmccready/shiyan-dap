# Independent Software-Model Cross-Validation & RTL Co-Simulation (`aethel.model-xval/1`)

Turning the convergence architecture into independently testable computational technology without UI additions, database migrations, new API endpoints, or physical board prerequisites.

## Scope & Component Evolution Targets

| Component | Baseline Contract | Software-Model Target | Physical Silicon Status |
|---|---|---|---|
| Virtual Silicon | `SIMULATION_ONLY` | `SOFTWARE_EXECUTABLE` (`aethel.vs-exec/1`) | `NOT_ESTABLISHED` ("needs real board") |
| 4D-SCP | `STUB_ONLY` | `FUNCTIONAL_SOFTWARE_PROCESSOR` (`aethel.scp4d-sw/1`) | `NOT_ESTABLISHED` ("needs real board") |
| Autonomous Convergence | `aethel.convergence/1` | Cross-validated with `BarrierNode` + CPU benchmark | CPU is sole live customer substrate |

> **Strict Honesty Boundary:** `SOFTWARE_EXECUTABLE`, `FUNCTIONAL_SOFTWARE_PROCESSOR`, and compiled RTL co-simulation are independent software and RTL verification milestones. They do **not** constitute physically validated silicon. Physical chip remains `NOT_ESTABLISHED`, acquisition gate remains `LOCKED (0 of 5)`, and physical board remains `"needs real board"`.

## Architecture

1. **Executable Virtual Silicon (`src/lib/software-models/virtual-silicon-exec.ts`, `aethel.vs-exec/1`):**
   - Pure TypeScript CPU-native state machine with explicit architectural state: 16 signed 32-bit registers, program counter (`pc`), `cycleCount`, `instructionCount`, `memoryReads`, `memoryWrites`, `barrierChecks`, per-opcode accounting (`LOAD`, `STORE`, `MAC32`, `MODP_MAC`, `CMP_SWAP`, `BARRIER_COMMIT`, `HALT`), and SHA-256 state/trace digests.
   - Executes all 5 live integer workload families (`int-matmul`, `int-gram`, `int-sort`, `modp-convolution`, `modp-poly-square`) bit-for-bit against the independent `aethel-v1` CPU reference implementations.

2. **Functional Software 4D-SCP Processor (`src/lib/software-models/scp4d-processor.ts`, `aethel.scp4d-sw/1`):**
   - Cycle-exact and bit-exact software implementation grounded directly in two sealed read-only RTL modules:
     - `hw/scp4d/rtl/scp4d_fsd.v` (full-scan decision baseline, K1-ref)
     - `hw/scp4d/rtl/scp4d_ede.v` (event-driven decision engine, K1, temporal and relational fan-out modes)
   - Generates a deterministic 6-vector golden suite (`Scp4dGoldenVector[]`) with canonical SHA-256 digests covering sparse temporal frames, FSD-vs-EDE decision equivalence and work reduction, relational fan-out propagation, signed negative thresholds, and hardware bounds error codes (`err_code = 1`, `err_code = 2`).
   - Paired with an independent non-FSM semantic reference (`computeScp4dSemanticReference`) to cross-validate decision transitions independently of cycle-machine internals.

3. **Independent Cross-Validation Engine (`src/lib/software-models/cross-validator.ts`, `aethel.model-xval/1`):**
   - Connects `aethel-v1` CPU reference, `aethel.vs-exec/1`, `aethel.scp4d-sw/1`, and `aethel.convergence/1` (`BarrierNode`, unified loop, and 15-case tampered-probe suite).
   - Emits a deeply frozen, SHA-256-sealed `CrossValidationCertificate` with `recomputeCrossValidationCertificateSha256` and `serializeCrossValidationCertificate` (canonical JSON).
   - Never throws on invalid inputs; returns deeply frozen rejection objects.

4. **Standalone Verification & Live RTL Co-Simulation Harness (`scripts/check-software-model-cross-validation.ts`):**
   - Compiles generated Verilog testbenches strictly inside `os.tmpdir()` against the sealed read-only RTL files `hw/scp4d/rtl/scp4d_fsd.v` and `hw/scp4d/rtl/scp4d_ede.v` using Icarus Verilog (`iverilog` / `vvp`).
   - Verifies every emitted decision `(frameIndex, elem, decision)`, `eofCount`, `evals`, `cycles`, `done`, `err`, and `err_code` bit-for-bit and cycle-for-cycle against the software processor golden vectors, plus tampered-vector rejection.
   - If `iverilog` is absent in a minimal CI environment, reports `rtl_cosim: "SKIPPED_NO_SIMULATOR"` cleanly without faking a pass.

## Standalone Reproduction

Human-readable verification:
```bash
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-software-model-cross-validation.ts
```

Canonical JSON certificate output for independent external verification:
```bash
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-software-model-cross-validation.ts --json
```

## Seals & Non-Negotiables

- **Zero UI changes:** `src/app/**` and `src/components/**` untouched.
- **Zero sealed-path edits:** `hw/scp4d/**`, `src/scp/**`, `src/acv/**`, `src/lib/level4/**`, `src/lib/aethel-v1/**`, `src/lib/aethel-exec/**`, `src/core/**`, `reports/**`, `fixtures/**`, `db/migrations/**`, and `src/lib/customer-execution/**` remain byte-identical.
- **Boundary statement:** CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

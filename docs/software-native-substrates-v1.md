# Software-native substrate execution — v1

## Status advancement

This increment advances the **software execution model**, not the physical hardware claim.

| Capability | Software status | Executable behavior | Not claimed |
|---|---|---|---|
| Virtual Silicon | `CPU_EXECUTABLE_SIMULATOR` | Existing deterministic 4×4 systolic-array simulator runs on CPU and returns matrix output, SHA-256, cycle/MAC/tile counters. | No RTL, FPGA, ASIC, silicon, board, measured energy, or customer-workload substrate. |
| 4D-SCP software reference | `SOFTWARE_REFERENCE_EXECUTABLE` | Existing `aethel.scp-shadow/1` model runs on CPU and returns a deterministic bit-exact advisory trace. | No 4D-SCP RTL execution, FPGA, ASIC, physical processor, board power, or customer execution. |

## API

- `executeVirtualSiliconSoftware(n, a, b)` validates dimensions, executes `simulateSystolic`, and returns output, SHA-256 and simulator counters.
- `execute4dScpSoftwareReference(requestId, eventsPerFrame)` invokes `runScpShadowAdvisory` and returns its deterministic response and hash.
- Both return explicit boundary metadata. Software model execution is not reclassified as hardware execution.

## Deliberate separation

The established production substrate registry and production routing are unchanged. CPU remains the only customer-execution substrate. The physical 4D-SCP hardware availability remains `STUB_ONLY` until RTL is executed through a controlled simulator/FPGA path and independently checked against golden vectors. Virtual Silicon remains a software simulator; its new status means the simulator is callable and executable on CPU, not that physical silicon exists.

## Verification

Run `npx tsx --tsconfig ./tsconfig.json scripts/check-software-native-substrates.ts`.

The offline check covers successful model execution, output hashes, model counters, malformed inputs, bit-exact 4D-SCP reference output, and explicit hardware/customer-execution boundaries.

# ACV-2.7-SCP preregistration (a priori)

Status: PREREGISTERED. No run has been made. This file fixes the gates before a run exists, so a future sealed run can be scored MET or NOT MET against rules written first.

Executable form of these gates: `src/acv/scp-exec-contract.ts` (`evaluateGates`, `runAcvScpExec`). Harness: `scripts/check-acv-2-7-scp.ts`.

## Scope

- New a priori surface for ACV-2.7-SCP. The engine under test is `scp4d_hybrid_ff` (`hw/scp4d/rtl/scp4d_hybrid_ff.v`, v0.1.30 first-frame hybrid, percent 8, hold 1), used in software simulation and stub mode only.
- Gate meanings for C1, C2, E3 and P4 are taken from the ACV-2 protocol (`ACV2-C1`, `ACV2-C2`, `ACV2-E3`, `ACV2-P4` in `src/lib/acv2/protocol.ts`). Hybrid integrity is a new gate for this surface.
- The sealed ACV-2.7 residual (commit `20f9a8ea`, `reports/acv-2-7/residual.json`) is **not consulted** when these gates are written, is not imported by the contract, and remains untouched. Its verdict (`SEALED_RESIDUAL_MET`) and all prior ACV-1..2.6 and TRC-1 results stay immutable history.
- This surface adds evidence beside the customer pipeline. It does not change Commercial Entry, Workspace A, Workbench B, proof, acceptance or paid conversion, and it removes or relocates no commercial, Medicare, robotics or semiconductor content.

## Gates (fixed before a run)

A gate is PASS only when every one of its measured conditions holds. A condition that has not been measured is NOT_MEASURED, and a gate with a NOT_MEASURED condition is not PASS. `met` is true only when all five gates are PASS.

### C1 — Iterative early stopping saves compute within tolerance

- At least 10 delivered iterative runs converged.
- 0 tolerance violations: evaluator-recomputed residual at most 1e-10 and agreement with the full-iteration run within the declared tolerance.
- The measured full-iteration cost exceeds the early-stopped cost.
- At least 25% of the iteration budget is saved.

### C2 — Strategy-selection convergence

- At least 5 contexts converge.
- The exploration rate on leaves decided in converged contexts is at most 0.5 times the rate before convergence.
- Selection regret on converged-context leaves is at most 10%.

### E3 — Breadth across families (full-cost accounting)

- At least 8 of 10 families have a positive full-cost net saving on their single-family objectives. Full cost includes planning, verification, contract and hashing overhead. Nothing is excluded to help a family.
- Worst-family selection regret, over families with at least 3 selected leaves, is strictly below 6%. This keeps the standing regret control. It is tighter than the 10% ACV-2 rule and is not relaxed.
- The 3-observation rule before repeat certification stays in force.

### P4 — Clean production build

- `tsc --noEmit` reports 0 errors.
- `eslint` reports 0 errors on new and touched files.
- `next build` exits 0.
- All unit tests pass (0 failures).

### Hybrid integrity (`scp4d_hybrid_ff`)

- Contract boundary: the engine id is exactly `scp4d_hybrid_ff`, with FAN 4, PERCENT 8, HOLD 1, and the RTL file is not edited.
- Deterministic and bit-exact: at least 1 token is compared against the direct reference and 0 mismatches are found. Two runs on the same input give identical output hashes.
- Unwired: 0 imports of or from `src/lib/level4/**`, and no route in `src/app/api/**` calls the engine.
- Honest hardware status (must match exactly, see below). A claim of measured power, a board run, or a physical chip fails this gate.

## Hardware boundaries (unchanged)

| Substrate | Status |
| --- | --- |
| CPU | live (the only substrate timed) |
| GPU | NOT_AVAILABLE |
| TPU | NOT_AVAILABLE |
| Virtual Silicon | software simulation only |
| 4D-SCP | STUB. Power needs a real board |
| Physical chip | NOT_ESTABLISHED |
| Acquisition gate | LOCKED (0 of 5) |

Unavailable hardware remains unavailable. No hardware or silicon number is fabricated.

## Stub status

`runAcvScpExec` in this change is a stub. It reports the static boundary facts above and records every measurement as not measured, so `evaluateGates` returns `met = false` until a sealed future run supplies real measurements. The harness therefore exits 1 on this change. That is the honest result, not a failure of the contract.

## Rules for a future run

1. Seal the run protocol and seeds before the run. Do not open a held-out run to chase a gate.
2. Do not weaken the regret controls, the 3-observation rule, or full-cost accounting to force a pass.
3. Report the sealed result as MET or NOT MET against the gates above, unchanged.

# ACV-2.7-SCP preregistration (a priori)

Status: PREREGISTERED before the first dev run. The gates below are the owner's t175u gates. They replace the draft gates in commit `ab6fc6ec`, before a run existed. A future result is scored MET or NOT MET against these rules unchanged.

Executable form: `src/acv/scp-exec-contract.ts` (`GATES`, `evaluateGates`, `runAcvScpExec`). Driver: `scripts/acv-2-7-scp-drive.ts`. Seal: `scripts/acv-2-7-scp-seal.ts`. Harness: `scripts/check-acv-2-7-scp.ts`. Results: `reports/acv-2-7-scp/`.

## Sealed residual 20f9a8ea

The sealed ACV-2.7 residual (commit `20f9a8ea`, `reports/acv-2-7/residual.json`) is **not consulted**, not imported, not reopened and not rewritten. Its verdict (`SEALED_RESIDUAL_MET`) and all prior ACV-1..2.6 and TRC-1 results stay immutable history. ACV-2.7-SCP is a fresh, separate surface.

## Executable

- `scp4d_hybrid_ff` (v0.1.30, `hw/scp4d/rtl/scp4d_hybrid_ff.v`, FAN 4, PERCENT 8, HOLD 1, frozen in `fixtures/scp/v0130-freeze.json`). The RTL is read only and not edited.
- It runs in Icarus Verilog through a new testbench, `hw/scp4d/tb/scp4d_acv27_scp_tb.v`. ARM 0 is the hybrid. ARM 1 is pure K1 (`scp4d_ede_coh` alone). ARM 2 is pure N=4 full scan (`scp4d_fsd_n_coh` alone). This is software simulation, not a board.
- Isolation: nothing in `src/lib/level4/**` or `src/app/api/**` imports or calls this surface. `scripts/check-scp-boundary.ts` must stay PASS.

## Workload, seeds and cost

- D = 256 (ADDR_W 8), 24 frames per instance, 3 instances per family, 10 families: sparse-steady (1%), light-steady (5%), medium-steady (20%), half-steady (50%), dense-steady (85%), ramp-up (1% to 95%), ramp-down (95% to 1%), alternating (3% / 80%), bursty (2% with a 90% frame every 6th), phase-shift (4% then 70%).
- Dev seeds `59009100 + 10*family + rep`. Held-out seeds `59007100 + 10*family + rep`. The driver checks both sets for exact matches in the tree and at every ref tip, and refuses on a match.
- Cost unit (full-cost accounting): RTL clocks from reset release through `done`, counted by the testbench. Every engine overhead is included: clear, frame-0 buffer, selector, switches and eof. Nothing is excluded. Clocks are also shown as an estimated time at the frozen v0.1.30 45F median Fmax (39.474205017089844 MHz). That is an estimate, the same clock for every arm. Icarus wall-clock per run is recorded for information only.
- Current approach (E3): pure N=4 full scan. Regret oracle (C2): per instance, the cheaper of pure K1 and pure N=4.
- Quiet box: foreign `fullsuite.sh` process groups are paused (SIGSTOP) right before the timed simulations and resumed (SIGCONT) right after. PIDs and PT times are recorded in the result.

## Gates (t175u, fixed before a run)

A condition that has not been measured is NOT_MEASURED and is never PASS. `met` is true only when all five gates are PASS.

- **C1:** `early_stops >= 1`. An early stop is a hybrid frame that ran on the K1 engine with fewer events than D, so the frame ended without a full D scan. Counted from the RTL `sel_fsd` output on the wired path.
- **C2:** `regret <= 0.10`. Worst-family regret: (hybrid clocks − sum of per-instance best fixed engine clocks) / that sum, at most 10%.
- **E3:** `families_positive >= 7` of 10. A family is positive when its hybrid full cost is below pure N=4 full scan. All 10 families must be measured.
- **P4:** production check. 0 changed paths under `reports/acv-2-7/**`, `src/lib/level4/**`, `hw/scp4d/rtl/**`, `src/app/api/**`, `README.md`, `tsconfig.tsbuildinfo` or `package*.json`; `scripts/check-scp-boundary.ts` PASS; `tsc` 0 errors; `eslint` 0 errors on the surface TS files; P3 wording 0 hits on the surface files.
- **Hybrid integrity:** real `scp4d_hybrid_ff` execution (not a stub), RTL unchanged from `origin/main`, bit-exact decision changes and per-frame engine choice against the direct reference (`scripts/scp-v0120-ede-model.ts` with the v0.1.30 selection rule) with 0 mismatches, identical repeat-run digests, 0 Level 4 imports in the surface, 0 API routes calling the engine, and the honest hardware status below. A claim of measured power, a board run or a physical chip fails this gate.

## Hardware boundaries (unchanged)

| Substrate | Status |
| --- | --- |
| CPU | live (the only substrate timed) |
| GPU | NOT_AVAILABLE |
| TPU | NOT_AVAILABLE |
| Virtual Silicon | software simulation only |
| 4D-SCP | STUB. Physical board: needs real board |
| Physical chip | NOT_ESTABLISHED |
| Acquisition gate | LOCKED (0 of 5) |

## Decision rule (no endless optimization)

1. Run dev seeds once.
2. If dev passes all five gates: seal `reports/acv-2-7-scp/prereg.json` (SHA-256, PT time, hashes of the result-bearing files) in its own commit, run held-out seeds once, then seal `seal.json` as MET or NOT MET.
3. If dev misses a gate: stop. Held-out seeds are not opened. Seal `reports/acv-2-7-scp/residual.json` as `SEALED_RESIDUAL_NOT_MET` with the measured numbers.
4. Regret controls, the 3-observation rule of earlier ACV runs and full-cost accounting are not weakened to force a pass.

## Pipeline

This surface adds evidence beside the customer pipeline. It does not change Commercial Entry, Workspace A, Workbench B, proof, acceptance or paid conversion. It removes or relocates no commercial, Medicare, robotics or semiconductor content.

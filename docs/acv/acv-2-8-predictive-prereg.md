# ACV-2.8 Predictive Selection preregistration (a priori, frozen)

Status: FROZEN before the first dev or held-out measurement (owner turn t177u). This document, the contract, the testbench and the scripts are committed together before `reports/acv-2-8/dev/result.json` exists. Nothing below is retuned after the freeze.

Executable form: `src/acv/acv28-predictive-contract.ts` (`MECHANISMS`, `GATES`, `evaluateGates`, `runAcv28Exec`; 0 imports). Testbench: `hw/scp4d/tb/scp4d_acv28_predictive_tb.v`. Driver: `scripts/acv-2-8-predictive-drive.ts`. Seal: `scripts/acv-2-8-predictive-seal.ts`. Harness: `scripts/check-acv-2-8-predictive.ts`. Results: `reports/acv-2-8/`.

## Sealed history (untouched)

- ACV-2.7-SCP residual `SEALED_RESIDUAL_NOT_MET` (`reports/acv-2-7-scp/residual.json`, seal SHA-256 `7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2`): not consulted, not reopened, not rewritten.
- ACV-2.7 residual (commit `20f9a8ea`, `reports/acv-2-7/**`): not consulted, not reopened, not rewritten.
- All ACV-1..2.6 and TRC-1 results stay immutable history. ACV-2.8 is a fresh, separate surface.

## Executable and isolation

- Engines: the untouched v0.1.30 engine pair inside `scp4d_hybrid_ff`: `scp4d_ede_coh` (K1, event driven) and `scp4d_fsd_n_coh` (N=4 full scan), with the same coherence wiring as `scp4d_hybrid_ff` (N=4 lane rows update K1 code and decision memories; K1 decision changes write the N=4 decision memory; each event beat taken by one engine writes the other engine's code memory). No RTL file is edited.
- Selector: testbench only (ARM 0 of the new testbench). It is a behavioral selector, not synthesized hardware. ARM 1 is pure K1, ARM 2 is pure N=4, ARM 3 is `scp4d_hybrid_ff` v0.1.30 (PERCENT 8, HOLD 1) as a comparison baseline.
- Isolation: nothing in `src/lib/level4/**` or `src/app/api/**` imports or calls this surface. Level 4 production routes are not modified. `scripts/check-scp-boundary.ts` must stay PASS.

## RTL cycle analysis behind the frozen constants

Per frame with e events (read from the RTL, before a measurement): pure N=4 takes e + 66 clocks (1 beat per clock, prime, 64 row scan, eof). Pure K1 takes 5e + 2 clocks (3 per event in, 2 per queued evaluation, set and eof). Both clear 64 rows after reset. Lookahead then K1 replay takes e + (5e + 2) = 6e + 2 clocks.

## Three frozen mechanisms

1. **Lookahead.** In lookahead mode each beat streams into N=4 at its native 1 beat per clock (and writes the K1 code memory), while the first 16 beats are kept in a lookahead buffer. N=4 is not given the eof until the frame density is known. If the frame reaches `kReplay + 1 = 13` events it is committed to N=4 and costs exactly what pure N=4 costs. If the frame ends with at most 12 events its density is known exactly and the buffered beats are replayed into K1 (6e + 2 < e + 66 for e <= 12). Every lookahead and replay clock is counted.
2. **Prediction.** Each finished frame adds one class bit to the history (dense if e >= 16, the K1 versus N=4 crossover 5e + 2 vs e + 66). For each period p in 1..8 the selector measures the trailing run of frames with h[i] == h[i-p]; the longest run wins (ties go to the shorter period). Period 1 covers steady traffic, period 2 alternating traffic, period 6 bursty traffic; a phase shift breaks the run, so confidence drops at once.
3. **Fallback.** The next frame goes K1-direct (beats straight into K1, the hybrid_ff K1 path) only when the winning period is confident (run >= max(2, p)) and predicts a sparse frame. Otherwise it goes to lookahead, whose default commit is N=4, the safer engine. In K1-direct mode, once 16 events have been taken, the selector closes the K1 part with an eof beat and the rest of the frame goes to N=4; one N=4 scan covers the whole frame, so the decision changes stay exact. Every escape clock is counted. The selector eof is not counted as a frame.

The prediction is registered at the eof beat; there are always at least 5 engine-busy clocks before the next beat, and every clock from reset release through `done` is counted by the testbench whether or not it is hidden.

## Workload, seeds and cost

- Same 10 families as ACV-2.7-SCP: D = 256, 24 frames, 3 instances per family.
- Dev seeds `60009100 + 10*family + rep`. Held-out seeds `60007300 + 10*family + rep`. The held-out base moved from 60007100 to 60007300 before the freeze because 60007171 already appears in `fixtures/capability/trc1-acvr1-journal-final.jsonl`. The driver checks both blocks for exact matches in the tree and at every ref tip and refuses on a match.
- Pre-freeze functional smoke: one functional run on fixed fixture seeds 1000..1092 (outside both blocks) to confirm the testbench completes and is bit-exact. It is not a result, nothing was written under `reports/acv-2-8/`, and no constant was changed after it.
- Cost unit (full-cost accounting): testbench clocks from reset release through `done`, including clear, lookahead, replay, prediction, switches, selector eof and eof. Clocks are also shown at the frozen v0.1.30 45F median Fmax (39.474205017089844 MHz) as an estimate.
- Current approach (E3): pure N=4 full scan. Regret oracle (C2): per instance, the cheaper of pure K1 and pure N=4.
- Quiet box: foreign `fullsuite.sh` process groups are paused (SIGSTOP) right before the timed simulations and resumed (SIGCONT) right after; PIDs and PT times are recorded.

## Gates (identical to ACV-2.7-SCP, not relaxed)

A condition that has not been measured is NOT_MEASURED and is never PASS. `met` is true only when all five gates are PASS.

- **C1:** `early_stops >= 1` (frames finished on K1 with fewer events than D).
- **C2:** worst-family regret `<= 0.10`.
- **E3:** `families_positive >= 7` of 10 under full-cost accounting (predictive clocks strictly below pure N=4); all 10 measured.
- **P4:** 0 changed paths under `reports/acv-2-7/**`, `reports/acv-2-7-scp/**`, prior ACV and TRC-1 reports, `src/lib/level4/**`, `hw/scp4d/rtl/**`, `src/app/api/**`, `README.md`, `tsconfig.tsbuildinfo`, `package*.json`; `check-scp-boundary` PASS; `tsc` 0; `eslint` 0; wording scan 0 hits on the surface files.
- **Hybrid integrity:** real Icarus execution of the untouched RTL, RTL unchanged from `origin/main`, decision changes bit-exact against the direct reference (`scripts/scp-v0120-ede-model.ts`) for all four arms with 0 mismatches, RTL selector choices equal to the software selector model, identical repeat-run digests, 0 Level 4 imports, 0 contract imports, 0 API routes calling the engine, and the hardware status below. A claim of measured power, a board run or a physical chip fails this gate.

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

## Decision rule (no retuning after the freeze)

1. Run dev seeds once.
2. If dev passes all five gates: seal `reports/acv-2-8/prereg.json` in its own commit, run held-out seeds once, then seal `reports/acv-2-8/seal.json` as `SEALED_MET` or `SEALED_NOT_MET`.
3. If dev misses a gate: stop. Held-out seeds are not opened. Seal `reports/acv-2-8/residual.json` as `SEALED_RESIDUAL_NOT_MET`.
4. Regret controls and full-cost accounting are not weakened to force a pass.

## Known structural bound

On medium, half and dense steady traffic the per-frame best engine is N=4 on every frame, so the best possible result is a tie with pure N=4 (regret 0, not positive). E3 can therefore reach at most 7 of 10, and only if all seven other families are strictly positive.

## Pipeline

This surface adds evidence beside the customer pipeline. It does not change Commercial Entry, Workspace A, Workbench B, proof, acceptance or paid conversion, and removes or relocates no commercial, Medicare, robotics or semiconductor content.

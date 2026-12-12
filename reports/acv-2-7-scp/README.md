# ACV-2.7-SCP outcome: SEALED_RESIDUAL_NOT_MET (dev)

Preregistration: `docs/acv/acv-2-7-scp-prereg.md` (t175u gates, committed in `fcc89bb0` before the dev run). Sealed residual 20f9a8ea (ACV-2.7) was not consulted and is untouched.

Seal: `residual.json`, SHA-256 `7fd9f779927413e25168e3a27c1a2d9836e3b6631890948c25b24ea170988da2`, 12/12/2026 07:16:38 PST. Dev result: `dev/result.json`.

## Dev run (seeds 59009100..59009192, 30 instances, disjoint at 197 ref tips)

`scp4d_hybrid_ff` (v0.1.30, PERCENT 8, HOLD 1) ran for real in Icarus Verilog: 60 hybrid runs, 193248 tokens compared, 0 mismatches, identical repeat digests. Cost is RTL clocks, every engine overhead included.

| Gate | Rule | Measured | Status |
| --- | --- | --- | --- |
| C1 | early_stops >= 1 | 299 | PASS |
| C2 | worst-family regret <= 0.10 | 2.15741 (alternating) | FAIL |
| E3 | families_positive >= 7 of 10 | 3 of 10 | FAIL |
| P4 | production check | 0 forbidden paths, boundary PASS, tsc 0, eslint 0, wording 0 | PASS |
| Hybrid integrity | real, bit-exact, deterministic, unwired, honest hardware | all conditions met | PASS |

Totals: hybrid 147528 clocks, pure N=4 113886, pure K1 325470. Net versus the current approach (pure N=4): −29.5%.

| Family | Hybrid | Pure N=4 | Pure K1 | Net vs N=4 | Regret |
| --- | --- | --- | --- | --- | --- |
| sparse-steady | 1485 | 5160 | 1404 | +71.22% | 5.77% |
| light-steady | 4975 | 5852 | 4864 | +14.99% | 2.28% |
| medium-steady | 8702 | 8474 | 17974 | −2.69% | 2.69% |
| half-steady | 14514 | 14055 | 45879 | −3.27% | 3.27% |
| dense-steady | 21370 | 20641 | 78809 | −3.53% | 3.53% |
| ramp-up | 13706 | 13733 | 44269 | +0.20% | −0.20% |
| ramp-down | 14308 | 13700 | 44104 | −4.44% | 4.44% |
| alternating | 39796 | 12604 | 38624 | −215.74% | 215.74% |
| bursty | 15842 | 7951 | 15359 | −99.25% | 99.25% |
| phase-shift | 12830 | 11716 | 34184 | −9.51% | 9.51% |

## Why it stopped

- With HOLD 1 the selector picks the engine for frame n+1 from frame n. On alternating and bursty traffic it is one frame late every time, so it runs K1 on dense frames, which costs the most.
- On steady dense families the hybrid pays the frame-0 buffer and the switch cost over pure N=4 (about 3%), so it is not net-positive.
- Per the decision rule, held-out seeds 59007xxx were not opened, nothing was retuned, and the residual is sealed. Further optimization of this path is not pursued under this preregistration.

Quiet box: SIGSTOP on fullsuite.sh process groups 300287, 348535 and 417782 at 07:15:34 PST, SIGCONT at 07:15:49 PST (12/12/2026). Hardware: CPU live; GPU/TPU NOT_AVAILABLE; Virtual Silicon software simulation only; 4D-SCP STUB, physical board needs real board; physical chip NOT_ESTABLISHED; acquisition gate LOCKED (0 of 5).

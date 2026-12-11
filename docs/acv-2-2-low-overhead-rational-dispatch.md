# ACV-2.2 — Low-Overhead Rational Dispatch

Corrective milestone after ACV-2.1 (PR #126, 23/24 NOT MET on E3 family breadth: 7/10 net-positive; worst-family regret
already 6.3% < 10%). ACV-2.2 keeps all 24 ACV-2.1 checks and thresholds unchanged and runs a new sealed held-out drive on
fresh seeds (53007xxx) across all 10 workload families. ACV-2 (#125), ACV-2.1 (#126), ACV-1 (#124) and TRC-1 (#112–#123)
results are untouched history.

## What changed (domain-agnostic; the engine names no family)

ACV-2.1's measured shortfall came from exploration and fixed per-objective overhead outweighing execution on contexts with
little headroom. Profiling of ACV-2.1's held-out evidence showed repeated full-scale re-measurement of near-equal challengers
(LEARNING about equal to EXECUTION on several low-headroom objectives) as the dominant loss.

1. **Headroom detection on measured evidence.** A challenger already measured at full scale in the same context, on a run
   longer than the timer-noise threshold, is judged on its measured estimate. If it does not beat the incumbent by the
   headroom margin (8%), the incumbent is efficient enough and the challenger is not probed again. Short, noisy runs still
   use ACV-2.1's confidence bounds, so the noise-aware competition that fixed fft's regret is unchanged.
2. **Rational exploration cost.** The cost of exploring a challenger is its predicted run plus a fixed per-run overhead
   (certificate, hashing, recording), weighed against its lower-bound gain over the adaptive horizon.
3. **Rational dispatch across contexts.** A strategy known only from other contexts of the family that beats a context's
   own incumbent even at its upper (pessimistic) cost bound is delivered instead of repeating an inferior incumbent (for
   example a reference recorded only as a fallback); the reuse gate and certificate still apply.
4. **Regret control with headroom.** A regret-triggered re-measurement also requires the challenger to beat the incumbent's
   estimate by the headroom margin.
5. **Lightweight settled path (LEAVE_ALONE / REUSE).** Once a context holds a full scoring window for the delivered
   strategy, an exploit delivery with no exploration is not re-recorded in memory. Delivery still runs the selected strategy
   once, certifies its output, hashes it and passes through the Workspace ⇄ Workbench contracts and governance gate.

Every millisecond is still charged to the full-cost ledger (E1). Low-headroom families are not skipped or exempted.

## Boundaries

CPU is live and the only substrate timed. GPU and TPU are architecture targets only (NOT_AVAILABLE). Virtual Silicon is
software simulation research. 4D-SCP STUB (power: needs real board). The physical chip is not established; acquisition
gate LOCKED (0 of 5). Costs are measured CPU milliseconds on one shared VM; they are not customer savings. Commitments and
spending remain human decisions.

## Held-out result (sealed, run once)

NOT MET: 23 of 24 checks PASS (P4 after static verification); E3 failed on breadth (7 of 10 families net-positive; 8
required). Worst-family regret 7.4% (sort), below the 10% limit. graph-sp lost 221.8%, mainly from one exploration-debt
run of a slow strategy (59.81 ms) that the rule did not cap by cost; matmul and gram stayed negative. See
`reports/acv-2-2/disclosures.json`.

Results: `reports/acv-2-2/` (verdict, preregistration, held-out evidence). Check: `npm run check:acv22`.

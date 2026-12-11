# ACV-2.1 — Adaptive Economic Convergence

Corrective milestone after ACV-2 (PR #125, 23 of 24 checks, NOT MET on E3). ACV-2.1 keeps the 10 ACV-2 workload families, the
24 acceptance checks and every threshold unchanged, adds five domain-agnostic mechanisms to the decision engine
(`src/lib/acv21/engine.ts`), and was evaluated once on a fresh sealed held-out sequence (seeds 52007xxx).

**Verdict: NOT MET — 23 of 24 checks PASS (P4 recorded by the static verification), E3 FAIL.** The strategy-regret half of E3 is
now met (worst family graph-sp 6.3%, limit 10%; fft 0.0%, down from 262% in ACV-2); the family-breadth half is not (7 of 10
families net-positive, 8 required: graph-sp −21.3%, matmul −55.5%, gram −87.8%). ACV-2 and every earlier result stay as recorded.

## Five mechanisms (no family names in engine code or configuration)

1. **Headroom detection** — a challenger is explored only when its lower confidence bound beats the incumbent by the headroom
   margin (8%); the measured headroom 1 − best/reference is recorded on every leaf.
2. **Adaptive exploration** — one full-scale challenger run is scheduled only when (incumbent − challenger lower bound) × horizon
   exceeds the challenger's measured cost; well-measured near-equal strategies stop probing.
3. **Strategy competition** — confidence bounds widen for single observations, for runs below 1 ms (timer noise floor), for
   estimates extrapolated from probe scale or other contexts, and for evidence from inputs 2× smaller; this replaces ACV-2's fixed
   1.5× re-measure window, so one noisy small-input measurement cannot lock in an inferior strategy.
4. **Regret control** — when the delivered strategy runs slower than its upper confidence bound, a challenger predicted to beat the
   observed time by the margin is re-measured and promoted on verified evidence.
5. **Economic convergence** — every leaf is classified OPTIMIZE, REUSE or LEAVE_ALONE; all three modes are charged in full to the
   six ledger categories.

## Economic numbers (held-out, CPU wall-clock ms on one shared VM)

See `reports/acv-2-1/verdict.json` and the Workspace page section for the exact figures: baseline 3826.307 ms vs full engine cost
1873.424 ms (ΔC 1952.883 ms, 51.0%, relative CI [42.4%, 58.5%]); unseen families 926.677 vs 129.896 ms (86.0%).
These are measurements, not customer savings.

## Hardware boundaries

CPU is live and is the only substrate timed. GPU and TPU are architecture targets (NOT_AVAILABLE). Virtual Silicon is software
simulation research (SOFTWARE_SIMULATION_RESEARCH; energy figures are proxies). 4D-SCP STUB; power needs real board. Physical chip
NOT_ESTABLISHED; acquisition gate LOCKED (0 of 5).

## Why E3 still fails

matmul and gram have almost no CPU headroom over their reference, so the fixed per-objective coordination, certificate and hashing
costs exceed the execution gain; graph-sp gains on grid inputs but its random-input contexts (no headroom) and per-objective
overhead outweighed them on 15 single-family objectives. Leaving computation alone removes learning cost but not the fixed cost of
running, certifying and reporting each objective. Closing this needs a lower fixed per-objective cost, under a new seal.

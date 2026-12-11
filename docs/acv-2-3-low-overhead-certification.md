# ACV-2.3 — Capped Exploration-Debt Probes & Low-Overhead Certification

Corrective milestone after ACV-2.2 (PR #127, 23/24 NOT MET on E3 family breadth: 7/10 net-positive; worst-family regret
7.43% < 10%; overall +59.8%; break-even objective 15). ACV-2.3 keeps all 24 checks and thresholds unchanged and runs a new
sealed held-out drive once on fresh seeds (54007xxx) across all 10 workload families. ACV-2.2 (#127), ACV-2.1 (#126),
ACV-2 (#125), ACV-1 (#124) and TRC-1 (#112–#123) results are untouched history; their code and reports are protected by the
ACV-2.3 history audit.

## Measured starting point (profile of the ACV-2.2 engine on development seeds, before coding)

Per objective (237 objectives): PLANNING_COORDINATION 0.705 ms (unattributed 0.22, strategy selection 0.125, the four
contract steps about 0.19, governance gate 0.052, input characterization 0.079) and VERIFICATION 0.757 ms (full
certificate on every delivery 0.569, output digest 0.134). Every verified-memory lookup derived a SHA-256 key and several
queries scanned every memory entry. In the ACV-2.2 held-out drive one exploration-debt probe ran an untried strategy at
full scale for 59.81 ms against a reference costing about 1.1 ms, because its predicted cost was not capped.

## What changed (domain-agnostic; the engine names no family; every millisecond still charged)

1. **Capped exploration probes.** Before an exploration-debt probe, a candidate's cost is predicted pessimistically as the
   larger of its extrapolated estimate and the incumbent's observed cost scaled by declared work; a full-scale challenger
   run is judged on its upper confidence bound. Any probe above `probeCostCapRatio` (2.0) × the incumbent's predicted cost
   is refused and listed in the leaf's `probeCapRefusals`. Regret control and exploration debt within the cap are kept.
2. **Certification tiers.** `reference-structural`: the delivered output is the reference strategy's own output (LEAVE_ALONE
   or reference fallback), so it is never re-derived against itself; `settled-structural`: a strategy that passed the full
   certificate at least twice in the context and is settled (exploit, no exploration, at least 3 observations) gets an
   O(n) structural check, with the full certificate on every 8th settled delivery (`settled-spot-full`);
   `cache-structural`: a cached output already fully certified on the identical generated input. First-time, unsettled,
   explored and fallback deliveries keep the full certificate. The independent evaluator still checks every delivered
   output against the reference (G1), and every tier's time is charged to VERIFICATION.
3. **Lower planning overhead.** A read-only incremental index over verified memory answers the same queries without a
   SHA-256 key per lookup (unit-tested equal to VerifiedMemory on every query); contracts are canonicalized once and hashed
   once at issue, re-hashed once on receipt (tamper still rejected), and the round-trip check compares the body text;
   strategy candidates are computed once per decision.

## Boundaries

CPU live (the only timed substrate); GPU and TPU NOT_AVAILABLE; Virtual Silicon SOFTWARE_SIMULATION_RESEARCH, energy figures
are proxies; 4D-SCP STUB, power needs real board; physical chip NOT_ESTABLISHED; acquisition gate LOCKED (0 of 5). Costs are
measured CPU milliseconds on one shared VM, not dollars or customer savings. The human remains responsible for commitments,
spending and production deployment.

## Pipeline

The ACV-2.3 section sits on the Workspace control plane after ACV-2.2's and links back into the customer pipeline:
Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid conversion.

Results: `reports/acv-2-3/` (prereg, held-out evidence bundle, verdict). Check: `npm run check:acv23`.

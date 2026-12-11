# ACV-2.6 — Paired-Incumbent Dispatch & Ultra-Low-Overhead LEAVE_ALONE

Corrective milestone after ACV-2.5 (PR #130, 23/24 NOT MET). ACV-2.5's probe-scale calibration caught the graph-sp
full-scale blowup cleanly, but E3 failed on both halves: fft regret 49.36% (the zero-lag dispatch compared a challenger's
measured time against a noisy or extrapolated incumbent estimate) and graph-sp −86.1% (fixed per-objective overhead still
exceeded 0.33–0.92 ms random-graph baselines on LEAVE_ALONE). ACV-2.6 keeps the same 24 checks and thresholds and runs once
on fresh sealed held-out seeds (57007xxx) across all 10 workload families. ACV-2.5 (#130), ACV-2.4 (#129), ACV-2.3 (#128),
ACV-2.2 (#127), ACV-2.1 (#126), ACV-2 (#125), ACV-1 (#124) and TRC-1 (#112–#123) are unchanged.

## Changes (domain-agnostic, no family names in engine or configuration)

1. **Paired-incumbent dispatch.** When strategy competition selects a challenger, the incumbent runs first on the full
   input and the challenger runs second on the same input. The challenger is delivered only when its certified output was
   strictly faster than the incumbent's measured run on that input; otherwise the incumbent's measured output is delivered.
   Both runs are charged (delivered → EXECUTION, the other → LEARNING) and both are recorded, so a noisy or extrapolated
   estimate can never make a slower strategy beat a faster one.
2. **O(1) LEAVE_ALONE fast path.** A context settled on the reference strategy (converged, every safe rival measured or
   refused at calibration scale, no competition) skips family-wide candidate scoring, the convergence test and the
   competition scan on later visits. New evidence that makes a non-reference strategy the context's best leaves the fast path.
3. **Compact contract envelope.** Contracts are serialized in one recursive pass (byte-identical to the canonical line) and
   hashed once per side; every field is still hashed and tampered contracts are still rejected (G4).
4. **Certification tiers.** A non-reference strategy certified in full once in a context and settled there receives the
   full certificate on every 16th settled delivery (structural certification otherwise). The independent evaluator still
   checks every delivered output, and every microsecond of the engine's checks is charged to VERIFICATION.

Kept from ACV-2.5 and earlier: probe-scale calibration of untried exploration-debt strategies, the robust point-estimate
probe cap with the 0.5 ms tolerance, the exploration-debt cost cap, regret control and full-cost accounting.

## Hardware boundaries

CPU is live and the only substrate timed. GPU and TPU are NOT_AVAILABLE (0 timings). Virtual Silicon is software simulation
only (SOFTWARE_SIMULATION_RESEARCH). 4D-SCP STUB: power needs real board. Physical chip NOT_ESTABLISHED; acquisition gate
LOCKED (0 of 5). Energy figures are proxies. All economic numbers are CPU milliseconds on one shared machine, not dollars
and not customer savings; the human remains responsible for commitments and spending.

## Pipeline

The ACV-2.6 section sits on the Workspace control plane after ACV-2.5's and links back into the customer pipeline:
Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid conversion → Workspace A.

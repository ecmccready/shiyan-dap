# ACV-2.7 — Verified Low-Overhead Fast Path & Bounded First-Visit Probing

Corrective milestone after ACV-2.6 (PR #131, 23/24 NOT MET). ACV-2.6's paired-incumbent dispatch closed the regret half of
E3 (worst family poly-sq 5.71%, fft 0.00%), but family breadth stayed at 7/10: graph-sp was −20.8% because planning and
verification overhead stayed at 198.7 ms (0.785 ms per LEAVE_ALONE objective) and one first-visit probe spent 7.76 ms of
learning. ACV-2.7 keeps the same 24 checks and thresholds. The owner rule for this milestone: no seal until the overhead
reduction is measured on disjoint development seeds (58009xxx): PLANNING_COORDINATION + VERIFICATION below 90 ms and
LEAVE_ALONE fixed overhead below 0.20 ms per objective, worst-family development regret below 6%, unit tests and the P3
wording audit clean. ACV-2.6 (#131), ACV-2.5 (#130), ACV-2.4 (#129), ACV-2.3 (#128), ACV-2.2 (#127), ACV-2.1 (#126),
ACV-2 (#125), ACV-1 (#124) and TRC-1 (#112–#123) are unchanged.

## Changes (domain-agnostic, no family names in engine or configuration)

1. **Bounded first-visit probing.** A cold context probes its candidate strategies at calibration scale (reference work
   1/64 of the full instance) instead of 1/16, so a first visit cannot spend several milliseconds of probe runs on a
   small-baseline context. Measured probe costs still drive the extrapolation.
2. **Certification after the first full certificate.** A strategy fully certified once in a context receives structural
   certification on later settled exploit deliveries there, with the full certificate on every 16th settled delivery. The
   independent evaluator still checks every delivered output; every microsecond of engine checks is charged to VERIFICATION.
3. **Lean contract acceptance.** Workbench and Workspace verify a received contract with one SHA-256 over the received
   text (hash member removed in place) instead of re-canonicalizing the parsed object. Reformatted, reordered, edited or
   hash-swapped texts are rejected (G4 unchanged).

Kept unchanged from ACV-2.6: paired-incumbent dispatch, the robust point-estimate probe cap with the 0.5 ms tolerance,
probe-scale calibration of untried exploration-debt strategies, the exploration-debt cost cap, regret control, the
LEAVE_ALONE fast path and full-cost accounting.

## Hardware boundaries

CPU is live and the only substrate timed. GPU and TPU are NOT_AVAILABLE (0 timings). Virtual Silicon is software simulation
only (SOFTWARE_SIMULATION_RESEARCH). 4D-SCP STUB: power needs real board. Physical chip NOT_ESTABLISHED; acquisition gate
LOCKED (0 of 5). Energy figures are proxies. All economic numbers are CPU milliseconds on one shared machine, not dollars
and not customer savings; the human remains responsible for commitments and spending.

## Pipeline

The ACV-2.7 section sits on the Workspace control plane after ACV-2.6's and links back into the customer pipeline:
Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid conversion → Workspace A.

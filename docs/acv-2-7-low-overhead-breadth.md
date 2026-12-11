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
   small-baseline context. Measured probe costs still drive the extrapolation. In ACV-2.6, objective 57 (graph-sp, large
   grid, cold probe at size 1225 of 5041) spent 7.76 ms of LEARNING; about 2.9 ms of it were probe runs, the rest probe
   input generation and first-execution cost.
2. **Repeat certification unchanged from ACV-2.6.** A strategy receives structural repeat certification in a context only
   after three full-scale observations there and one full certificate, with the full certificate on every 16th settled
   delivery. An intermediate pre-seal variant that dropped the three-observation requirement was reverted on owner
   instruction. The independent evaluator checks every delivered output.
3. **Combined contract + governance envelope.** The Workspace raises its governed proposals and issues one hashed envelope
   (objective plus governance record). The Workbench verifies it with one SHA-256 over the received text and rejects an
   envelope whose governance record allows an action without human sign-off. The result contract is composed, issued and
   accepted in one step. Reformatted, reordered, edited, hash-swapped and governance-altered texts are rejected (G4 kept).
4. **Output digests.** Delivered outputs are already hashed as raw typed-array bytes with the native SHA-256 (no JSON
   serialization of numeric arrays); the remaining cost is proportional to output size.

Kept unchanged from ACV-2.6: paired-incumbent dispatch, the robust point-estimate probe cap with the 0.5 ms tolerance,
probe-scale calibration of untried exploration-debt strategies, the exploration-debt cost cap, regret control, the
LEAVE_ALONE fast path and full-cost accounting.

## Pre-seal gate result: not met, clean stop (known limitation)

Development drives on 58009xxx (6 seen families, 240 objectives each). Fixed overhead per LEAVE_ALONE objective counts
PLANNING_COORDINATION, VERIFICATION, MEMORY and CONVERGENCE_CHECK.

| Drive | Engine | PLAN + VERIF | LEAVE_ALONE fixed | Worst regret |
|---|---|---:|---:|---:|
| dev-0 | ACV-2.6 engine (copy) | 203.3 ms | 0.793 ms/obj | 5.69% |
| dev-2 | probes 1/64, one-certificate repeat tier, lean acceptance | 181.3 ms | 0.642 ms/obj | 4.77% |
| dev-4 | final pre-seal tree (three-observation repeat tier restored, combined envelope), quiet box | 210.6 ms | 0.760 ms/obj | 4.46% |

Gate: PLAN + VERIF below 90 ms and LEAVE_ALONE below 0.20 ms per objective. Not met, so ACV-2.7 was not sealed and no
held-out seeds (58007xxx) were drawn. dev-4 breakdown: full certificates 50.7 ms (101 calls), unattributed time inside
the objective timer 41.4 ms, objective + governance envelope 31.1 ms, output digests 27.6 ms, result envelope 13.6 ms,
strategy selection 13.4 ms, input characterization 12.9 ms, Workbench envelope check 11.2 ms. The same contract and
governance code runs in 5 to 21 µs per call in isolation but 40 to 130 µs inside the drive, between multi-megabyte
strategy and evaluator runs: most of the remaining fixed overhead on this shared VM is cache and garbage-collection
pressure, not removable serialization. Restoring the three-observation repeat-certification rule returns about 15 ms of
full certificates. Breadth therefore stays at ACV-2.6's measured 7/10 as a known limitation; the economic results of
ACV-2 (#125) through ACV-2.6 (#131) stand unchanged.

## Hardware boundaries

CPU is live and the only substrate timed. GPU and TPU are NOT_AVAILABLE (0 timings). Virtual Silicon is software simulation
only (SOFTWARE_SIMULATION_RESEARCH). 4D-SCP STUB: power needs real board. Physical chip NOT_ESTABLISHED; acquisition gate
LOCKED (0 of 5). Energy figures are proxies. All economic numbers are CPU milliseconds on one shared machine, not dollars
and not customer savings; the human remains responsible for commitments and spending.

## Pipeline

The ACV-2.7 section sits on the Workspace control plane after ACV-2.6's and links back into the customer pipeline:
Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid conversion → Workspace A.

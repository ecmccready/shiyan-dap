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

## Outcome: SEALED_RESIDUAL_MET (owner-directed residual, held-out seeds unopened)

Development drives on 58009xxx (6 seen families, 240 objectives each). Fixed overhead per LEAVE_ALONE objective counts
PLANNING_COORDINATION, VERIFICATION, MEMORY and CONVERGENCE_CHECK.

| Drive | Engine | PLAN + VERIF | LEAVE_ALONE fixed | Worst regret |
|---|---|---:|---:|---:|
| dev-0 | ACV-2.6 engine (copy) | 203.3 ms | 0.793 ms/obj | sort 5.69% |
| dev-2 | probes 1/64, one-certificate repeat tier (reverted), lean acceptance | 181.3 ms | 0.642 ms/obj | sort 4.77% |
| dev-4 | three-observation repeat tier restored, combined envelope, quiet box | 210.6 ms | 0.760 ms/obj | sort 4.46% |
| dev-5 | plus one-digest governance gate (focused hotspot pass), quiet box | 206.7 ms | 0.584 ms/obj | linear-solve 9.71% |

Quiet box: process groups 227863, 300287, 348535 and 417782 were paused (SIGSTOP) 14:55:53–14:56:34 PST for dev-4 and
15:22:30–15:23:08 PST for dev-5, then resumed (SIGCONT).

The focused hotspot pass (owner instruction: one attempt) replaced the governance gate's six canonical-JSON digests per
objective with one digest per proposal under the identical policy (unit test: same digest, decision and reason as
aethel-v1 authorize() on every case). The contract + governance envelope fell from 31.1 ms to 25.8 ms; the rest of the
dev-5 breakdown: full certificates 51.7 ms (101 calls), unattributed time inside the objective timer 40.4 ms, output
digests 27.8 ms (native SHA-256 over raw output bytes), input characterization 13.8 ms, strategy selection 13.6 ms,
result envelope 13.1 ms, Workbench envelope check 11.3 ms. The gate (below 90 ms and below 0.20 ms per objective) is not
met; dev-5's linear-solve regret of 9.71% also exceeds the 6% development target (dev-4: 0.00% with the same regret
controls). No control, threshold, certification rule or accounting category was changed to force a pass.

Per the owner's directive, ACV-2.7 is sealed as a residual outcome rather than a held-out run:

- **Economic destination (immutable ACV-2.6 sealed held-out result, #131):** +55.2% net over 237 objectives (95% CI of the
  mean saving 6.628–11.28 ms, relative 46.5–62.7%), +89.1% on the 4 unseen families, break-even at objective 31,
  worst-family regret poly-sq 5.71% (all 10 families below 6%), 23 of 24 checks PASS.
- **Not a 24/24 pass:** ACV-2.6's 24-check verdict stays NOT MET (E3 breadth 7/10); ACV-2.7's 24-check verdict is NOT RUN.
- **Known bounded limitation:** on this shared VM, fixed per-objective planning and verification overhead exceeds the
  saving on sub-millisecond LEAVE_ALONE contexts, so gram, matmul and graph-sp stay net-negative and breadth stays 7/10.
  The same contract and governance code runs 5–21 µs per call in isolation and 40–130 µs inside the drive (cache and
  garbage-collection pressure from multi-megabyte strategy and evaluator runs). Further breadth optimization is closed.
- **Held-out seeds 58007xxx are unopened;** the drive refuses held-out mode under a residual seal.

The record is reports/acv-2-7/residual.json; the seal (reports/acv-2-7/prereg.json, src/lib/acv27/acv27-prereg.ts) hashes
it with every result-bearing file, and npm run check:acv27 verifies both.

## Hardware boundaries

CPU is live and the only substrate timed. GPU and TPU are NOT_AVAILABLE (0 timings). Virtual Silicon is software simulation
only (SOFTWARE_SIMULATION_RESEARCH). 4D-SCP STUB: power needs real board. Physical chip NOT_ESTABLISHED; acquisition gate
LOCKED (0 of 5). Energy figures are proxies. All economic numbers are CPU milliseconds on one shared machine, not dollars
and not customer savings; the human remains responsible for commitments and spending.

## Pipeline

The ACV-2.7 section sits on the Workspace control plane after ACV-2.6's and links back into the customer pipeline:
Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid conversion → Workspace A.

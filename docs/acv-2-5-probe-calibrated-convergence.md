# ACV-2.5 — Probe-Scale Exploration Calibration & Zero-Lag Fast-Arm Dispatch

Corrective milestone after ACV-2.4 (PR #129, 23/24 NOT MET). ACV-2.4 solved gram (0.20%) and matmul (1.21%) regret, passed
P3 and reached break-even at objective 14, but E3 failed on both halves: 7/10 net-positive families (graph-sp −100.9%) and
worst-family regret fft 16.60%. ACV-2.5 keeps all 24 checks and thresholds unchanged and runs a new sealed held-out drive
once on fresh seeds (56007xxx) across all 10 workload families. ACV-2.4 (#129), ACV-2.3 (#128), ACV-2.2 (#127), ACV-2.1
(#126), ACV-2 (#125), ACV-1 (#124) and TRC-1 (#112–#123) results are untouched history; their code and reports are protected
by the ACV-2.5 history audit.

## Measured cause in the ACV-2.4 held-out record (read-only inspection of reports/acv-2-4)

1. **graph-sp, heldout-064.** The context graph-sp|L|random was held by the reference strategy (bellman-ford, 0.64 ms
   predicted). On its second visit the exploration-debt rule picked dijkstra-array, a strategy never measured in the family,
   priced at the incumbent's cost scaled by declared work: 0.16 ms. The reference stops early on random graphs, so its
   declared work far overstates its real cost, and the 0.16 ms prediction was about 160× too low. The cap could not see this
   and the full-scale run took 25.30 ms (LEARNING), turning graph-sp negative.
2. **fft, heldout-060 and heldout-127.** On heldout-060 (fft|L, family transfer) the recursive strategy was predicted cheaper
   from short probe runs and delivered (0.97 ms vs the iterative oracle at 0.40 ms); the competition re-measured the iterative
   strategy only after that delivery. On heldout-127 (fft|S) the iterative strategy's single first-run observation in the new
   process was 0.40 ms (evaluator 0.086 ms), so the recursive strategy became the incumbent and was delivered again before the
   competition re-measure. Together 0.75 ms of excess against a family oracle total of about 4.5 ms (16.60%).

## What changed (domain-agnostic; the engine names no family; every millisecond still charged)

1. **Probe-scale calibration of untried exploration-debt strategies.** Before an exploration-debt candidate is measured at
   full scale, it and the incumbent run on a downscaled instance of the exact input shape (same generator, seed and
   distribution; reference work `calibrationWorkFraction` = 1/64 of the full instance). Two empirical predictions are formed
   and the larger governs: the incumbent's full-scale estimate × the calibration ratio (denominator floored at the timer noise
   floor), and the candidate's measured calibration time scaled by its own work growth to the full size. When that
   prediction, or the calibration run itself, exceeds the robust cap (max of 2.0 × incumbent and incumbent + 0.5 ms), the
   full-scale run is refused and the verdict is kept, so the strategy is never tried blindly at full scale in that context.
   All calibration time is LEARNING; both calibration runs are recorded at probe scale and checked for equivalence.
2. **Zero-lag fast-arm dispatch.** When strategy competition selects a challenger (plausibly faster, within the cap), the
   challenger runs first on the full input instead of after the incumbent's delivery. If its output passes the full
   certificate and its time beats the incumbent's estimate, it is delivered (EXECUTION) and the incumbent does not run;
   otherwise its run is LEARNING and the incumbent is delivered. A strategy not yet verified in the process passes the reuse
   gate first. The faster strategy is therefore delivered on the first competing visit instead of one or two later visits.
3. **Kept from ACV-2.4.** The robust point-estimate cap with the 0.5 ms tolerance, the exploration-debt cost cap, the
   LEAVE_ALONE fast path, the verified-memory index, compact contracts, certification tiers, regret control and the full-cost
   ledger (E1).

Unit tests prove that an untried debt strategy whose declared model underpredicts by 100× is caught at probe scale and never
runs at full scale, and that a 2–3× faster strategy on sub-millisecond inputs is delivered on the first competing visit
without a full-scale leaf of the slower strategy; the 171 earlier tests still pass.

## Boundaries

CPU live (the only timed substrate); GPU and TPU NOT_AVAILABLE; Virtual Silicon SOFTWARE_SIMULATION_RESEARCH, energy figures
are proxies; 4D-SCP STUB, power needs real board; physical chip NOT_ESTABLISHED; acquisition gate LOCKED (0 of 5). Costs are
measured CPU milliseconds on one shared VM, not dollars or customer savings. The human remains responsible for commitments,
spending and production deployment.

## Pipeline

The ACV-2.5 section sits on the Workspace control plane after ACV-2.4's and links back into the customer pipeline:
Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid conversion.

Results: `reports/acv-2-5/` (prereg, held-out evidence bundle, verdict). Check: `npm run check:acv25`.

# ACV-2.4 — Robust Probe Cap & Full Economic Convergence

Corrective milestone after ACV-2.3 (PR #128, 22/24 NOT MET). ACV-2.3 reached E3 family breadth (8/10 net-positive, graph-sp
+5.1%) and lowered PLANNING_COORDINATION (114.6 ms) and VERIFICATION (77.2 ms), but E3 regret failed (fft 245.61%, gram
13.71%, matmul 11.37%) and P3 failed on one loose doc word. ACV-2.4 keeps all 24 checks and thresholds unchanged and runs a
new sealed held-out drive once on fresh seeds (55007xxx) across all 10 workload families. ACV-2.3 (#128), ACV-2.2 (#127),
ACV-2.1 (#126), ACV-2 (#125), ACV-1 (#124) and TRC-1 (#112–#123) results are untouched history; their code and reports are
protected by the ACV-2.4 history audit.

## Measured cause in the ACV-2.3 held-out record (read-only inspection of reports/acv-2-3)

The ACV-2.3 challenger cap compared a full-scale challenger's upper confidence bound against 2.0 × the incumbent. For
estimates extrapolated from short probe runs, the timer-noise term and the extrapolation penalty inflate that upper bound
well past 2× even when the point estimate is near or below the incumbent. The held-out leaves recorded 151 cap refusals:
fft-radix2-iterative (the oracle strategy) 10 refusals, which kept the fft context on the slower recursive strategy;
mm-transpose (the matmul oracle) 27 refusals, which kept matmul on mm-blocked32 (about 10% slower); gram-transpose (the gram
oracle) 13 refusals, which kept gram on gram-ikj (about 8–10% slower). All three regret failures share this one cause; none
came from settling too early.

## What changed (domain-agnostic; the engine names no family; every millisecond still charged)

1. **Robust probe cap.** A challenger probe is judged on its point estimate (median measured cost per unit of declared work
   × declared work), never on its noise-inflated upper bound. The cap is the larger of `probeCostCapRatio` (2.0) × the
   incumbent's predicted cost and the incumbent plus `probeCapToleranceMs` (0.5 ms), so timer noise on sub-millisecond
   probes cannot refuse a faster strategy. Exploration-debt candidates keep their pessimistic prediction (the larger of the
   extrapolated estimate and the incumbent scaled by declared work), so the 59.81 ms full-scale probe against a 1.1 ms
   reference seen in ACV-2.2 stays refused. Unit tests prove a noisy sub-millisecond probe cannot lock out a 2×–3× faster
   strategy, that 10×–50× blowup probes are still refused, and the ACV-2.2 anti-lock-in test is restored.
2. **Kept from ACV-2.3.** The low-overhead LEAVE_ALONE fast path, the verified-memory index, compact single-canonicalization
   contracts, certification tiers (`reference-structural`, `settled-structural`, `cache-structural`, a full certificate on
   every 8th settled delivery), regret control and exploration debt. The ledger still charges every category (E1).

## Boundaries

CPU live (the only timed substrate); GPU and TPU NOT_AVAILABLE; Virtual Silicon SOFTWARE_SIMULATION_RESEARCH, energy figures
are proxies; 4D-SCP STUB, power needs real board; physical chip NOT_ESTABLISHED; acquisition gate LOCKED (0 of 5). Costs are
measured CPU milliseconds on one shared VM, not dollars or customer savings. The human remains responsible for commitments,
spending and production deployment.

## Pipeline

The ACV-2.4 section sits on the Workspace control plane after ACV-2.3's and links back into the customer pipeline:
Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid conversion.

Results: `reports/acv-2-4/` (prereg, held-out evidence bundle, verdict). Check: `npm run check:acv24`.

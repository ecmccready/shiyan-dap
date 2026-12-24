# Shiyan — Powered by Aethel Node

**Bring your workload. Design your chip. Prove your architecture. Improve it recursively. Share or commercialize what you create.**

**Compute / Silicon** is Shiyan's first commercial vertical and customer front door. The customer brings a workload and an outcome requirement; Shiyan's agent-led workflow coordinates characterization, topology selection, verified execution, full-cost measurement, and evidence delivery. The customer-facing bottleneck is reduced by moving the operational work into the agent system, while acceptance remains grounded in independently verified results. The governing measure is **Verified useful outcomes / Total compute cost**.

Behind it is **Aethel Node**, our proprietary, recursively improving engine for execution, verification, and computational-geometry optimization. One engine, compounding across every vertical we enter.

**Live product:** https://shiyan-dap.vercel.app
**Repository:** https://github.com/ecmccready/shiyan-dap

## The thesis: compute cost is a structural problem

Most compute is optimized one silo at a time. The workload is tuned without regard to how it is scheduled. Scheduling is tuned without regard to the architecture that will run it. And silicon architecture is designed years in advance, for an average workload that no real customer actually runs. Each silo can be locally sensible, yet the losses between them compound: work is routed across topologies that were never shaped for it, strategies are chosen from static heuristics, and improvements discovered in one run rarely survive into the next.

Shiyan takes the opposite position. It treats the workload, the execution strategy, and the computational geometry as one continuous system that can declare, compete, verify, remember, and improve itself. Every step is held to independent verification, and every claim is anchored to a single measurable commercial metric:

> **Verified useful outcomes / Total compute cost**

An outcome counts only when it is useful and verified. A cost counts in full. The ratio rewards results that are correct, reproducible, and cheaper to obtain — and it refuses to reward anything that cannot be independently checked.

## Three reinforcing capabilities, one platform

### 1. Compute Optimization Platform

Enterprises run real `CPU_LIVE` workloads through **Workspace A** (recursive intelligence) and **Workbench B** (verified execution). Both are carried by one canonical protocol, `aethel.execution/1` (M172), through nine stages:

`DECLARE → CHARACTERIZE → SELECT → EXECUTE → VERIFY → MEASURE → COMMIT → GENERALIZE → RECURSE`

- **Declare and characterize.** A workload arrives with its correctness requirements and is normalized into a canonical profile.
- **Select and execute.** Workspace A chooses a strategy — cold baseline, generalized prior, or a recursed policy learned from verified receipts — and Workbench B runs it.
- **Verify and measure.** Results are compared bit-exact against an independent oracle, and verified useful outcomes and total compute cost are recorded against a declared baseline.
- **Commit, generalize, recurse.** A cryptographically sealed receipt is committed, cross-workload priors are extracted, and Workspace A updates its policy from verified receipts only.

Each run returns a sealed receipt that customers and reviewers can audit on the unified Proof & Acceptance surfaces, [`/workbench/proof`](https://shiyan-dap.vercel.app/workbench/proof) and [`/workbench/acceptance`](https://shiyan-dap.vercel.app/workbench/acceptance). Outcomes are evidence-driven: only reproducible results that meet agreed criteria support a commercial claim.

**Cross-family generalization (M175).** A SHA-256-sealed transfer model, trained only on disjoint training families and frozen before evaluation, transfers strategy selections zero-shot to unseen held-out families and shapes. Every held-out execution is checked bit-for-bit against independent, textbook brute-force reference oracles, and real host CPU timing is measured and reported separately from the deterministic, reproducible certification payload.

**P0 unified Workspace A.** M188 coordination, M189 external Workbench onboarding, and M190 acquisition intelligence share one canonical identity model and the M185 persistence adapter, so later commercial proofs read the same tenant, workbench, and receipt identities.

**Durable learning and serverless control state (M202–M204).** Verified feedback and decisions persist in a hash-chained M202 ledger. M203 predictive control and M204 serverless-durable control state carry that learning across independent requests and cold starts, with fail-closed tamper detection.

**Full-cost net benchmarking (M203, M205, M206).** Candidate cost includes generation, execution, independent oracle verification, durable-store I/O, selection/control overhead, and coordination. A candidate is kept only when the fully charged result beats the baseline; otherwise the baseline is retained.

**Multi-family repeatable proof (M209).** The same paired `CPU_LIVE` proof now runs across repeatable families (`int-sort`, `int-matmul`, `int-gram`, with `modp-convolution` and `modp-poly-square` also supported), with a 7-point pilot-conversion readiness gate and honest per-family retention.

**Predictive topology selection and verified customer value (M210).** Workspace A scores `LINEAR_BASELINE_TOPOLOGY` against `MIRROR_PREDICTIVE_LOCALITY_TOPOLOGY` before execution, then selects the predictive topology only when bit-exact parity holds **and** the fully charged customer result improves median ratio, median outcomes per second, median full cost, and total full cost. Otherwise the baseline is retained and customer cost is unchanged.

**Verified experience reuse and cross-tenant anonymized prior compounding (M211).** Only M172 bit-exact, full-cost-verified runs may enter a durable anonymized pool. A brand-new tenant can warm-start from those structural priors on real host `CPU_LIVE`, while a zero-leakage guard and cross-tenant 403 checks keep tenant identity, secrets, and tokens out of the shared pool. Unverified or parity-failed experience is rejected fail-closed.

### 2. Virtual Silicon Foundry

Anyone can declare a workload and let it define the architecture that should run it.

- **Workload-defined synthesis (M176).** A declared workload deterministically synthesizes competing virtual chip architectures, spanning a flat mesh baseline, tetrahedral clusters, recursive Sierpiński tetrix variants (`vertex_bridged`, `cavity_hubbed`), and hybrid hierarchical tetrix topologies.
- **Competing Architecture Arena (M176).** Candidates execute partitioned `Int32` workloads across their topology graphs, modeling compute cycles, interconnect hop and congestion cost, cache partition mismatch, and single-fault rerouting recovery. Across generations (`gen 0 → gen 3`), champions evolve strictly by **Verified useful outcomes / Total compute cost**, with elitist, non-regressing progression.
- **Dynamic computational geometry (M178).** A warp-metric engine reshapes a discrete tetrahedral/tetrix computational metric, `g_ij(x, t)`, around live phase traffic. The metric stays symmetric, bounded, and Cholesky-certified positive-definite, with exact global metric-volume conservation, and execution measurements feed back into the next phase so bottlenecks trigger recalculation.
- **Five-scale multiscale geometry with learned metric control (M179).** Geometry is coupled across four virtual scales — operation, processing unit, interconnect/memory, and whole chip — and a deterministic, seeded learned metric controller, trained on a training suite, frozen, and evaluated zero-shot on a disjoint held-out suite, proposes metrics that are always projected back onto the bounded, positive-definite, volume-conserved manifold. A fifth scale, physical-board calibration, exists today only as a schema and fail-closed guard.

Every winning architecture is certified against an independent reference oracle for bit-exactness, connectivity, fault recovery, resource-budget compliance, and substrate-boundary integrity.

**No physical board prerequisite. No manufacturing prerequisite.**

### 3. Reusable Design Network

Verified virtual chip architectures become cryptographically addressed, forkable, commercially licensable assets (M176). Designs are published with licensing metadata (`SHIYAN-COMMERCIAL-ROYALTY-1.0` / `SHIYAN-OPEN-EVAL-1.0`) and a cryptographic fork-lineage DAG, so every improvement can be traced back to its origin. Persistence is atomic, survives cold restart, and rejects tampering fail-closed.

**How the three reinforce each other:** the Compute Optimization Platform generates verified execution experience; the Virtual Silicon Foundry turns workloads into architectures that compete and improve; the Reusable Design Network preserves the best verified designs so others can fork, license, and improve them again.

**Closed-loop compute-to-foundry-to-design-network flywheel (M212).** One cryptographically traceable Compute / Silicon pipeline now joins those three capabilities: Pillar 1 runs real host `CPU_LIVE` predictive topology selection with 6-component full-cost accounting; Pillar 2 feeds that verified anchor into a `SIMULATION_ONLY` multiscale foundry arena (`CELL → CLUSTER → GLOBAL`); Pillar 3 publishes a licensed design asset whose fork lineage persists across cold restart. Foundry and design-network results stay evidence-only and are never mixed into live customer metrics.

**Hugging Face archive reference and root topological anchor (M213).** The same Compute / Silicon path now binds a read-only `shiyan-dap/founder-z` archive root (`33a3efb3…`) as the Memory / Model / Marketplace topological anchor. Live Hub probes are informational; the certified path is the deterministic archive snapshot, with unauthenticated writes refused.

**Global recursive `self()` prediction, advancement, and proof (M214).** Workspace A now runs chained `CPU_LIVE` cycles in which cycle 2 predictions compound Memory and the prior cycle. Calibration error is measured from real host outcomes and reported honestly as improved, bounded-converged, or bounded-not-improved. Families that fail to amortize full cost stay `BASELINE_RETAINED_FAIL_CLOSED`.

**Generalized Workbench runtime wire and Compute / Silicon commercial utilization (M215).** The 7-stage Workspace A ↔ Workbench B pipeline is wired as the first-vertical commercial utilization path, with vertical separation, a 7-point acceptance gate, M206 governance envelope attachment, M211 zero-leakage pool binding, and M212 design provenance.

**Live commercial proof and recursive `self()` Workbench UI surface (M216).** `/workbench` now mounts a read-only recursive `self()` panel over the M210–M215 manifests, with honest 404 fallback and the existing M208 Proof & Acceptance sections preserved.

**Comprehensive trajectory audit and production readiness gate (M217).** A 10-point trajectory readiness certificate consolidates the M202–M213 stack: HF anchor, zero-leakage reuse, `CPU_LIVE` parity and full cost, flywheel provenance, and governance. A passed gate is verified evidence, not a claim of physical silicon, paid conversion, or customer acceptance.

**Portable Grok/Hy4 topological recursive `self()` reference and endogenous ANT (M218).** The default portable model reference is `grok_bot`, with drop-in `grok_fast` and `hy4_deep` namers that keep the same reference digest. The endogenous Actor Network Theory graph informs Workspace A and never overrides M172 bit-exact parity or fail-closed acceptance gates.

**Grok-bot orchestra for Global Clinical Error Reduction (M219).** A separated `CLINICAL_ERROR_REDUCTION` vertical runs Know → Know How → Show → Do as evidence packs only. Compute / Silicon remains the front-page vertical. The path is non-medical advice, requires clinician sign-off, executes no clinical orders, and handles no PHI.

**`/loop` Grok-bot orchestra, portable Grok/Hy4 ANT, and `/marketplace` handoff (M220).** The `/loop` surface mounts a display-only orchestra panel with read-only GET fetches, honest 404 fallback, and return navigation to `/marketplace`. Loop plant wiring stays in place.

**`/marketplace` orchestra evidence packs, portable Grok/Hy4 registry, and ANT (M221).** The `/marketplace` surface mounts a display-only panel over five read-only orchestrator manifests. Existing marketplace copy stays in place. Compute / Silicon remains the commercial first vertical; clinical error-reduction evidence stays separated, non-medical, and clinician-signed.

**Cross-surface topological lineage integrity (M222).** M213, M214, M218, and M219 stay bound to one `CPU_LIVE` lineage certificate, with fail-closed vertical separation, cold-restart durability, and tamper rejection.

**Portable Grok/Hy4 drop-in namer parity (M223).** `grok_bot`, `grok_fast`, and `hy4_deep` keep one portable model reference digest on live `CPU_LIVE`, and calibration drift is rejected fail-closed.

**Orchestra-to-marketplace evidence bridge (M224).** The M219 Know → Know How → Show → Do path signs a Marketplace evidence pack while Compute / Silicon stays the front-page vertical and clinical evidence stays non-medical.

**Emergent recursive `self()` sum-of-the-whole composer (M225).** Five stack pillars compose into one `CPU_LIVE` certificate with cross-pillar links, portable namer parity, and a coordination framing that does not override acceptance gates.

**Workbench network-effect and endogenous ANT infusion (M226).** The 5-actor ANT graph infuses verified edges into Workspace A while M172 bit-exact parity and fail-closed acceptance stay in force.

**Workbench network, control, graph, chain, acceptance, and cockpit surfaces (M227–M231).** Display-only panels mount on `/workbench/network`, `/workbench/control`, `/workbench/graph`, `/workbench/chain`, `/workbench/acceptance`, and `/workbench`, with read-only GET fetches and honest 404 fallback.

**Recursive residual virtual-chip stack (M232–M237).** A deterministic `self()` optimizer, residual calibration, tetrahedral topology warping, constrained Pareto search, Bayesian experiment selection, and independent held-out validation run as `SIMULATION_ONLY` evidence. No measured hardware advantage is claimed.

**Residual virtual-chip APIs, CPU_LIVE bridge, and Workbench infusion (M238–M242).** Read-only manifests, a dual-lane `CPU_LIVE` / `SIMULATION_ONLY` evidence bridge, Workbench network infusion, and residual telemetry on `/workbench/network` and `/workbench/acceptance` keep live customer metrics separate from simulation annexes.

**Residual stack audit, commercial opportunity engine, and drift guardrail (M243–M248).** Cross-module invariance, Compute / Silicon unit economics, a read-only commercial route, multi-workload drift fail-closed fallback, a read-only drift route, and a `/workbench` commercial cockpit banner keep acquisition `LOCKED (0 of 5)` and physical board `"needs real board"`.

**Proof, acceptance, `/loop`, and `/marketplace` commercial surfaces (M249–M252).** Display-only panels mount dual-lane proof and live drift telemetry on `/workbench/proof`, a conversion-readiness card on `/workbench/acceptance`, residual active-learning telemetry on `/loop`, and a Compute / Silicon opportunity shelf on `/marketplace`. Lane 1 stays `UNMEASURED_UNTIL_CUSTOMER_RUN` until a customer run.

## Systemic architecture: one continuous advance, no disconnection

The stack is designed so that each milestone builds directly on the sealed results of the last, without reopening or disconnecting from it.

| Stage of the loop | What happens | Shipped in |
| --- | --- | --- |
| **Prove virtual sufficiency** | A virtual chip is shown to execute, hold state, handle I/O, respond to feedback, persist across cold restart, and pass verification — with physical-only domains explicitly left outside virtual certification | V1.5 |
| **Declare and recurse** | One nine-stage protocol carries live CPU and virtual research providers through the same sealed receipt format; Workspace A learns from verified receipts only | M172 |
| **Persist and account** | Sealed receipts and versioned policy snapshots persist atomically and are re-verified on read; `CPU_LIVE` and virtual research ledgers are kept strictly separate; resource budgets reject oversized work before it can mutate state | M173 |
| **Show the evidence** | Unified, read-only Proof & Acceptance evidence keeps live customer execution visibly separate from simulation research evidence | M174, M177 |
| **Generalize** | Frozen, sealed strategy transfer to unseen families, verified by independent oracles and calibrated on real host CPU | M175 |
| **Synthesize, compete, and reuse** | Workloads become competing virtual chips; champions evolve recursively; verified designs are published, forked, and licensed | M176 |
| **Reshape geometry and scale persistence** | Dynamic warp-metric geometry adapts topology to workload phase; injectable Postgres adapters carry sealed execution receipts and the design network registry | M178 |
| **Learn across scales** | Five-scale multiscale geometry and a learned metric controller extend dynamic geometry, with physical-board calibration explicitly gated | M179 |
| **Unify Workspace A** | Coordination, onboarding, and acquisition intelligence share one identity and persistence model | P0 |
| **Commercialize the proof path** | Progression stages, a live commercial proof dossier, and Proof & Acceptance UI keep customer evidence auditable | M191, M195, M208 |
| **Learn durably and charge full cost** | Durable feedback, serverless control state, 8-axis recursive control, and full-cost net benchmarking keep later runs honest | M202–M206 |
| **Prove across families, then select topology** | Multi-family repeatable proof, then predictive topology selection that reduces customer workload cost only when the fully charged result wins | M209, M210 |
| **Reuse verified experience** | Anonymized, parity-verified priors compound into a new tenant's warm start without leaking tenant identity | M211 |
| **Close the three-capability loop** | Live CPU proof, simulated foundry competition, and licensed design publication travel as one hash-chained flywheel | M212 |
| **Anchor Memory, Model, and Marketplace** | A read-only Hugging Face archive root binds the three pillars as one topological reference | M213 |
| **Advance recursive `self()`** | Chained `CPU_LIVE` cycles compound Memory and prior-cycle outcomes, with honest calibration reporting | M214 |
| **Utilize the first vertical** | The 7-stage Workspace A ↔ Workbench B pipeline carries Compute / Silicon commercial utilization | M215 |
| **Show the recursive Workbench surface** | Read-only M210–M215 manifests appear on the commercial Proof & Acceptance Workbench UI | M216 |
| **Audit trajectory readiness** | A 10-point certificate consolidates the verified stack without claiming physical silicon or paid conversion | M217 |
| **Keep the model reference portable** | Grok/Hy4 namers share one digest; endogenous ANT informs Workspace A and never overrides acceptance gates | M218 |
| **Separate clinical error-reduction evidence** | Know → Know How → Show → Do evidence packs stay isolated from the Compute / Silicon front door | M219 |
| **Wire `/loop` to the orchestra** | Display-only orchestra, portable model, and ANT panels hand off to `/marketplace` | M220 |
| **Publish marketplace evidence packs** | Display-only `/marketplace` registry shows orchestra packs, portable model reference, and ANT topology | M221 |
| **Harden cross-surface lineage** | M213–M219 anchors stay bound to one `CPU_LIVE` lineage certificate | M222 |
| **Keep namers portable** | Grok/Hy4 drop-in namers share one digest on live `CPU_LIVE` | M223 |
| **Bridge orchestra evidence to Marketplace** | Signed evidence packs stay vertically separated from Compute / Silicon | M224 |
| **Compose emergent recursive `self()`** | Five pillars form one sum-of-the-whole `CPU_LIVE` certificate | M225 |
| **Infuse the Workbench network effect** | Endogenous ANT edges inform Workspace A and never override acceptance | M226 |
| **Show Workbench evidence surfaces** | Display-only network, control, graph, chain, acceptance, and cockpit panels | M227–M231 |
| **Optimize residual virtual chips** | Recursive `self()`, residual calibration, warping, Pareto, experiment selection, and held-out validation | M232–M237 |
| **Publish residual evidence APIs and UI** | Read-only manifests, dual-lane `CPU_LIVE` bridge, and residual Workbench panels | M238–M242 |
| **Audit, commercialize, and guard drift** | Stack audit, unit economics, commercial and drift routes, and `/workbench` cockpit banner | M243–M248 |
| **Show proof, conversion, loop, and marketplace commercial surfaces** | Display-only dual-lane proof, conversion readiness, residual telemetry, and opportunity shelf | M249–M252 |

**Retention is proof-bounded.** Experience is retained and reused only when it has been verified and committed. Tampered receipts, snapshots, checkpoints, or registry rows are rejected, and a virtual research result can never enter the live customer ledger.

## Verified M210 demonstration: predictive selection consistency reduces customer workload cost

The M210 gate (`npx tsx scripts/check-m210-predictive-topology-value.ts`) was run repeatedly on real host `CPU_LIVE` across the default repeatable portfolio. Each candidate charge includes all six cost components: workload generation, execution, independent oracle verification, durable-store I/O, topology-selection overhead, and coordination. Five consecutive gate runs all passed `T1–T9`.

**T2 cold-start portfolio, five consecutive gate runs.** `int-sort` selected `MIRROR_PREDICTIVE_LOCALITY_TOPOLOGY` on every run. `int-matmul` and `int-gram` retained `LINEAR_BASELINE_TOPOLOGY` on every T2 run, so selected customer cost stayed equal to baseline cost.

| Gate run | Family | Verdict | Median ratio | Baseline total cost | Selected total cost | Cost reduction | Baseline → selected |
| --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| 1 | `int-sort` | `TOPOLOGY_VALUE_VERIFIED` | 7.066x | 60.295 ms | 9.245 ms | 51.050 ms | 298.3 → 2107.5 out/s |
| 2 | `int-sort` | `TOPOLOGY_VALUE_VERIFIED` | 7.109x | 60.340 ms | 7.664 ms | 52.676 ms | 299.8 → 2131.4 out/s |
| 3 | `int-sort` | `TOPOLOGY_VALUE_VERIFIED` | 9.629x | 64.771 ms | 7.547 ms | 57.224 ms | 328.0 → 2136.8 out/s |
| 4 | `int-sort` | `TOPOLOGY_VALUE_VERIFIED` | 6.792x | 61.275 ms | 7.961 ms | 53.314 ms | 294.3 → 2006.7 out/s |
| 5 | `int-sort` | `TOPOLOGY_VALUE_VERIFIED` | 8.829x | 56.735 ms | 6.910 ms | 49.825 ms | 333.0 → 2528.4 out/s |
| 1 | `int-matmul` | `BASELINE_RETAINED_FAIL_CLOSED` | 0.829x | 4.209 ms | 4.209 ms | 0.000 ms | 2844.9 → 2844.9 out/s |
| 1 | `int-gram` | `BASELINE_RETAINED_FAIL_CLOSED` | 0.705x | 2.666 ms | 2.666 ms | 0.000 ms | 4926.1 → 4926.1 out/s |

**T9 cross-run consistency, three independent portfolios inside each gate run.** `int-sort` was consistently predictive-selected in all five gate runs (15 independent portfolios). Across those T9 portfolios, selected `int-sort` total cost stayed between 3.842 ms and 6.791 ms against baseline totals between 50.835 ms and 89.899 ms, with measured reductions from 46.209 ms to 83.108 ms. `int-matmul` was consistently baseline-retained in gate runs 1, 2, 4, and 5. `int-gram` was mixed in runs 1–3 and consistently retained in runs 4–5. Whenever a near-boundary family was retained, selected cost equalled baseline cost. Whenever it was verified, selected cost was lower after full overhead: for example gate run 3 `int-gram` r1 moved 1.801 ms → 1.633 ms (0.168 ms reduction) and `int-matmul` r1 moved 3.113 ms → 3.022 ms (0.091 ms reduction). Gate run 5 `int-gram` r2 recorded a 1.020x median ratio and still retained baseline, because the fully charged customer-cost gate did not clear.

**Calibration.** After the first durable epoch, prediction source became `M202_CALIBRATED_MIRROR_SELF`. In gate run 1, `int-sort` moved from a cold prediction of 4.520x to a calibrated prediction of 11.888x against a durable prior of 13.729x, and the selected topology stayed predictive. For `int-matmul` and `int-gram`, calibrated predictions moved toward the durable prior (1.249x → 1.003x and 1.222x → 1.010x) while fail-closed selection retained baseline when the realized full-cost result did not win.

These figures are controlled internal `CPU_LIVE` measurements from this repository's verification gates. They are not a guarantee of customer savings, and they are not a physical-hardware benchmark.

M209 was likewise re-run across consecutive independent gate executions. Representative P2 results: `int-sort` `NET_IMPROVEMENT_VERIFIED` at 8.540x, 9.549x, and 9.242x median, with `int-matmul` and `int-gram` retained fail-closed on those same runs.

## Verified M211 demonstration: anonymized priors warm-start a new tenant without leakage

The M211 gate (`npx tsx scripts/check-m211-verified-experience-reuse.ts`) was run five consecutive times on current `main`. Every run passed `X1–X8`. Tenant A extracted 3 anonymized fingerprints with 100% M172 parity and 6-component full cost. The zero-leakage guard inspected 22 tokens and found 0 leaks. Cross-tenant access stayed 403. Cold restart preserved pool and tenant digests (`poolEpoch 2→3`, Tenant B epoch `1→2`).

**X4 Tenant B cold-start vs anonymized-pool warm-start, five consecutive gate runs.** Warm-start mean calibration error stayed below cold-start mean error on every run. `int-sort` was `TOPOLOGY_VALUE_VERIFIED` on every run. `int-matmul` and `int-gram` retained `LINEAR_BASELINE_TOPOLOGY` fail-closed on every run.

| Gate run | Cold mean error | Warm mean error | Error reduction | `int-sort` | `int-matmul` | `int-gram` |
| --- | ---: | ---: | ---: | --- | --- | --- |
| 1 | 3.517674 | 0.24247 | 3.275204 | 11.433211x `TOPOLOGY_VALUE_VERIFIED` | 0.914591x `BASELINE_RETAINED_FAIL_CLOSED` | 0.965599x `BASELINE_RETAINED_FAIL_CLOSED` |
| 2 | 3.566171 | 0.736722 | 2.829449 | 11.657969x `TOPOLOGY_VALUE_VERIFIED` | 0.973742x `BASELINE_RETAINED_FAIL_CLOSED` | 0.985714x `BASELINE_RETAINED_FAIL_CLOSED` |
| 3 | 4.041404 | 1.17102 | 2.870384 | 13.055639x `TOPOLOGY_VALUE_VERIFIED` | 0.93837x `BASELINE_RETAINED_FAIL_CLOSED` | 0.993056x `BASELINE_RETAINED_FAIL_CLOSED` |
| 4 | 4.022964 | 1.39726 | 2.625704 | 13.01127x `TOPOLOGY_VALUE_VERIFIED` | 0.965368x `BASELINE_RETAINED_FAIL_CLOSED` | 0.977011x `BASELINE_RETAINED_FAIL_CLOSED` |
| 5 | 3.629013 | 0.083567 | 3.545446 | 11.824259x `TOPOLOGY_VALUE_VERIFIED` | 0.963043x `BASELINE_RETAINED_FAIL_CLOSED` | 0.974178x `BASELINE_RETAINED_FAIL_CLOSED` |

These figures are controlled internal `CPU_LIVE` measurements from this repository's verification gates. They are not a guarantee of customer savings, and they are not a physical-hardware benchmark.

## Verified M212 demonstration: live CPU proof, simulated foundry, and licensed design reuse in one flywheel

The M212 gate (`npx tsx scripts/check-m212-compute-foundry-design-flywheel.ts`) was run five consecutive times on current `main`. Every run passed `F1–F8`. Pillar 1's best verified `CPU_LIVE` family was `int-sort` on every run. Pillar 2's foundry winner was `MULTISCALE_LOCALITY_FABRIC_VIRTUAL` with arena score `0.635244` on every run. Pillar 3 published a root design and, after cold restart, forked it at `forkDepth=1`. Tenant B isolation stayed 403. Foundry and design-network evidence remained `SIMULATION_ONLY`.

| Gate run | Pillar 1 best family | Best median net ratio | Foundry winner | Arena score | Root design | Fork child |
| --- | --- | ---: | --- | ---: | --- | --- |
| 1 | `int-sort` | 8.86182x | `MULTISCALE_LOCALITY_FABRIC_VIRTUAL` | 0.635244 | `ee4bfc41c7c2` | `6d9d4f9c73a3` |
| 2 | `int-sort` | 9.565264x | `MULTISCALE_LOCALITY_FABRIC_VIRTUAL` | 0.635244 | `7005d93a8b22` | `5a25056a6c01` |
| 3 | `int-sort` | 9.221358x | `MULTISCALE_LOCALITY_FABRIC_VIRTUAL` | 0.635244 | `414c963b5f11` | `44ad4a89ad4d` |
| 4 | `int-sort` | 9.533189x | `MULTISCALE_LOCALITY_FABRIC_VIRTUAL` | 0.635244 | `bc2ae8cbc990` | `37abb9ca5c71` |
| 5 | `int-sort` | 9.211058x | `MULTISCALE_LOCALITY_FABRIC_VIRTUAL` | 0.635244 | `fc7fa789c3bd` | `45097ba522cc` |

These figures are controlled internal measurements from this repository's verification gates. Pillar 1 is live `CPU_LIVE` evidence. Pillar 2 and Pillar 3 foundry/design figures are simulation evidence, not physical-hardware measurements, and they are not a guarantee of customer savings.

## Verified M213 demonstration: read-only Hugging Face archive root anchors CPU_LIVE proof

The M213 gate (`npx tsx scripts/check-m213-hf-topological-anchor.ts`) was run five consecutive times on current `main`. Every run passed `H1–H8`. The certified archive root stayed `33a3efb3e6239311` in `DETERMINISTIC_ARCHIVE_SNAPSHOT` mode, with `readOnly=true` and unauthenticated writes refused. Every run recorded `CPU_LIVE` parity `9/9` and 6-component full cost. `int-sort` was `TOPOLOGY_VALUE_VERIFIED` on every run. Cold restart preserved archive-root continuity (`anchorSeq 1→2`, epoch `2→4`). An informational live Hub probe reported `LIVE_HUB_VERIFIED` on every run (`datasetSha=c77c5bbe74378681378ad2905a54f063fe84426b`, 30 files, snapshot match true). The H2 certificate path still recorded an honest unreachable-probe fallback for the isolated live fetch used inside that check.

| Gate run | `int-sort` | Verdict | Parity | Archive root |
| --- | ---: | --- | --- | --- |
| 1 | 8.561858x | `TOPOLOGY_VALUE_VERIFIED` | 9/9 | `33a3efb3e6239311` |
| 2 | 9.928419x | `TOPOLOGY_VALUE_VERIFIED` | 9/9 | `33a3efb3e6239311` |
| 3 | 9.79638x | `TOPOLOGY_VALUE_VERIFIED` | 9/9 | `33a3efb3e6239311` |
| 4 | 10.58693x | `TOPOLOGY_VALUE_VERIFIED` | 9/9 | `33a3efb3e6239311` |
| 5 | 9.489236x | `TOPOLOGY_VALUE_VERIFIED` | 9/9 | `33a3efb3e6239311` |

These figures are controlled internal `CPU_LIVE` measurements from this repository's verification gates. They are not a guarantee of customer savings, and they are not a physical-hardware benchmark.

## Verified M214 demonstration: recursive self() cycles compound Memory and prior-cycle outcomes

The M214 gate (`npx tsx scripts/check-m214-recursive-self-global-proof.ts`) was run five consecutive times on current `main`. Every run passed `R1–R8`. Every run used 2 `CPU_LIVE` cycles, M172 parity `18/18`, 6-component full cost, and 3 M211 pool fingerprints. `int-sort` was `TOPOLOGY_VALUE_VERIFIED` on every run. Cycle 2 prediction sources were `MEMORY_AND_PRIOR_CYCLE_COMPOUNDED` for `int-sort`, `int-matmul`, and `int-gram`. Instance A calibration was `IMPROVED_COLD_TO_WARM` on every run. `int-matmul` and `int-gram` stayed `BASELINE_RETAINED_FAIL_CLOSED` (4 retained outcomes across the two cycles). After cold restart, Instance B reported `BOUNDED_NOT_IMPROVED` on runs 1, 2, 4, and 5, and `IMPROVED_COLD_TO_WARM` on run 3 (`0.352134 → 0.110702`); those results are recorded as measured.

| Gate run | `int-sort` | Cold mean error | Final mean error | Error reduction | Instance A trajectory |
| --- | ---: | ---: | ---: | ---: | --- |
| 1 | 10.942618x | 1.321619 | 0.444958 | 0.876661 | `IMPROVED_COLD_TO_WARM` |
| 2 | 10.828645x | 1.547251 | 0.295368 | 1.251883 | `IMPROVED_COLD_TO_WARM` |
| 3 | 11.112186x | 1.46647 | 0.428349 | 1.038121 | `IMPROVED_COLD_TO_WARM` |
| 4 | 10.967857x | 1.400204 | 0.446322 | 0.953882 | `IMPROVED_COLD_TO_WARM` |
| 5 | 11.217705x | 1.57011 | 0.489164 | 1.080946 | `IMPROVED_COLD_TO_WARM` |

These figures are controlled internal `CPU_LIVE` measurements from this repository's verification gates. They are not a guarantee of customer savings, and they are not a physical-hardware benchmark.

## Verified M215 demonstration: first-vertical CPU_LIVE commercial utilization

The M215 gate (`npx tsx scripts/check-m215-workbench-commercial-utilization.ts`) was run five consecutive times on current `main`. Every run passed `W1–W8`. Every run completed the 7-stage handoff, `CPU_LIVE` parity `9/9`, 6-component full cost, 7/7 `COMMERCIAL_UTILIZATION_ACCEPTED`, M211 zero-leakage with 20 tokens inspected, and M212 provenance at `forkDepth=0`. `int-sort` was `TOPOLOGY_VALUE_VERIFIED` on every run. `int-matmul` and `int-gram` retained `LINEAR_BASELINE_TOPOLOGY` fail-closed on every run.

| Gate run | `int-sort` | `int-matmul` | `int-gram` | Aggregate verified useful outcomes / total compute cost |
| --- | ---: | ---: | ---: | ---: |
| 1 | 10.973935x `TOPOLOGY_VALUE_VERIFIED` | 0.927419x `BASELINE_RETAINED_FAIL_CLOSED` | 0.859375x `BASELINE_RETAINED_FAIL_CLOSED` | 9270651.399753 |
| 2 | 10.666076x `TOPOLOGY_VALUE_VERIFIED` | 0.91291x `BASELINE_RETAINED_FAIL_CLOSED` | 0.876333x `BASELINE_RETAINED_FAIL_CLOSED` | 9489642.069213 |
| 3 | 11.173052x `TOPOLOGY_VALUE_VERIFIED` | 0.911765x `BASELINE_RETAINED_FAIL_CLOSED` | 0.807763x `BASELINE_RETAINED_FAIL_CLOSED` | 9371681.344769 |
| 4 | 11.215305x `TOPOLOGY_VALUE_VERIFIED` | 0.951745x `BASELINE_RETAINED_FAIL_CLOSED` | 0.915064x `BASELINE_RETAINED_FAIL_CLOSED` | 8899627.520412 |
| 5 | 11.537534x `TOPOLOGY_VALUE_VERIFIED` | 0.926471x `BASELINE_RETAINED_FAIL_CLOSED` | 0.868263x `BASELINE_RETAINED_FAIL_CLOSED` | 9746202.077428 |

These figures are controlled internal `CPU_LIVE` measurements from this repository's verification gates. They are not a guarantee of customer savings, and they are not a physical-hardware benchmark.

## Verified M216 demonstration: Workbench UI surface stays read-only and additive

The M216 gate (`npx tsx scripts/check-m216-workbench-ui-surface.ts`) was run five consecutive times on current `main`. Every run passed `U1–U8`. The recursive `self()` panel remained a client component exporting the six M210–M215 read-only GET manifests, with honest 404 fallback and no secrets. `CommercialProofAcceptancePanel` mounted the new panel once, M208 sections stayed intact, and host deletions versus `origin/main` stayed 0. After merge, the same gate's single-PR file allowlist would reject later unrelated diffs; CI therefore runs it with `AETHEL_MILESTONE_REGRESSION=1`, which skips only that historical PR-scope allowlist and still enforces the functional UI, honesty, and frozen-file checks.

## Verified M217 demonstration: 10-point trajectory readiness gate

The M217 gate (`npx tsx scripts/check-m217-trajectory-readiness-gate.ts`) was run five consecutive times on current `main`. Every run passed `Q1–Q8`. Every run passed the 10/10 trajectory readiness gate, M211 zero-leakage with 20 tokens inspected and 0 leaked, `CPU_LIVE` parity `9/9`, M212 provenance, and M206 governance with `repeatableVerified=true`. `int-sort` was `TOPOLOGY_VALUE_VERIFIED` on every run. `int-matmul` and `int-gram` stayed `BASELINE_RETAINED_FAIL_CLOSED`. Cold restart preserved audit lineage (`auditSeq 1→2`, epoch `7→14`). Operator preflight remained boolean-only (`CODE_READY_PENDING_OPERATOR_AUTH_SECRET`) with no secret exposure.

| Gate run | `int-sort` | Gate | Families |
| --- | ---: | --- | --- |
| 1 | 9.968167x | 10/10 `TRAJECTORY_READINESS_GATE_PASSED` | `int-sort` verified; `int-matmul` and `int-gram` retained fail-closed |
| 2 | 10.519472x | 10/10 `TRAJECTORY_READINESS_GATE_PASSED` | `int-sort` verified; `int-matmul` and `int-gram` retained fail-closed |
| 3 | 11.6067x | 10/10 `TRAJECTORY_READINESS_GATE_PASSED` | `int-sort` verified; `int-matmul` and `int-gram` retained fail-closed |
| 4 | 11.532145x | 10/10 `TRAJECTORY_READINESS_GATE_PASSED` | `int-sort` verified; `int-matmul` and `int-gram` retained fail-closed |
| 5 | 11.320891x | 10/10 `TRAJECTORY_READINESS_GATE_PASSED` | `int-sort` verified; `int-matmul` and `int-gram` retained fail-closed |

These figures are controlled internal `CPU_LIVE` measurements from this repository's verification gates. They are not a guarantee of customer savings, and they are not a physical-hardware benchmark.

## Verified M218 demonstration: portable Grok/Hy4 reference and endogenous ANT graph

The M218 gate (`npx tsx scripts/check-m218-portable-grok-hy4-ant.ts`) was run five consecutive times on current `main`. Every run passed `A1–A8`. The default namer stayed `grok_bot` with portable model reference digest `8cd9f51c6a3d`. Drop-in `hy4_deep` and `grok_fast` kept that digest stable. Every run anchored to M213 archive root `33a3efb3e623`, ran 2 M214 `CPU_LIVE` cycles, recorded M172 parity `18/18` and 6-component full cost, and kept fail-closed net-regret protection. The ANT graph stayed at 5 actors, 9/10 verified edges, 2 missing-edge proposals, and density `0.45`, with `gateNonOverrideInvariant=true`. Cold restart hydrated ANT / recursive-self lineage (`runSeq 3→4`, epoch `21→28`).

| Gate run | `int-sort` | Coordination gain ratio | ANT graph |
| --- | ---: | ---: | --- |
| 1 | 11.809193x | 4.4002 | 5 actors, 9/10 verified edges, density 0.45 |
| 2 | 11.24946x | 4.246108 | 5 actors, 9/10 verified edges, density 0.45 |
| 3 | 11.529993x | 4.338875 | 5 actors, 9/10 verified edges, density 0.45 |
| 4 | 11.019685x | 4.174292 | 5 actors, 9/10 verified edges, density 0.45 |
| 5 | 11.034898x | 4.17632 | 5 actors, 9/10 verified edges, density 0.45 |

These figures are controlled internal measurements from this repository's verification gates. The `int-sort` ratios are `CPU_LIVE` evidence. They are not a guarantee of customer savings, and they are not a physical-hardware benchmark.

## Verified M219 demonstration: clinical error-reduction orchestra stays evidence-only

The M219 gate (`npx tsx scripts/check-m219-clinical-orchestra.ts`) was run five consecutive times on current `main`. Every run passed `C1–C8`. Every run completed the Know → Know How → Show → Do evidence-pack path, kept portable Grok/Hy4 namer parity, required human clinician sign-off, refused automatic clinical order execution, preserved cold-restart lineage (`run seq 5`, epoch `4→5`), and kept tenant isolation plus tamper rejection fail-closed. Compute / Silicon remained the front-page vertical. This is not a clinical product, makes no clinical claims, and handles no PHI.

## Verified M220 demonstration: /loop orchestra panel stays display-only

The M220 gate (`npx tsx scripts/check-m220-loop-orchestra-ui.ts`) was run five consecutive times on current `main`. Every run passed `L1–L8`. `LoopOrchestraAntPanel` remained a client component mounted once on `/loop`, with loop plant wiring preserved. After merge, host additions and deletions versus `origin/main` stayed 0 because the M220 mount is already on `main`. Read-only GET fetches targeted the M218, M219, M213, and M217 manifests, with honest 404 fallback and no secrets. After merge, the same gate's single-PR file allowlist would reject later unrelated diffs; CI therefore runs it with `AETHEL_MILESTONE_REGRESSION=1`, which skips only that historical PR-scope allowlist and still enforces the functional UI, honesty, front-page, and sealed-path checks.

## Verified M221 demonstration: /marketplace orchestra panel stays display-only

The M221 gate (`npx tsx scripts/check-m221-marketplace-orchestra-ui.ts`) was run five consecutive times on current `main`. Every run passed `M1–M8` under `AETHEL_MILESTONE_REGRESSION=1`. `MarketplaceOrchestraPanel` remained a client component mounted once on `/marketplace`, with existing marketplace copy preserved. After merge, host additions and deletions versus `origin/main` stayed 0 because the M221 mount is already on `main`; without regression mode the post-merge gate fails closed on that empty host diff and on the single-PR file-count check. Read-only GET fetches targeted all 5 orchestrator manifests, with honest 404 fallback and no secrets. CI therefore runs the gate with `AETHEL_MILESTONE_REGRESSION=1`, which skips only those historical PR-scope checks and still enforces the functional UI, honesty, front-page, and sealed-path checks.

## Verified M222 demonstration: cross-surface topological lineage stays bound

The M222 gate (`npx tsx scripts/check-m222-topological-lineage-integrity.ts`) was run five consecutive times. Every run passed `T1–T8`. Every run bound M213 archive root `33a3efb3` and portable model reference `8cd9f51c`, recorded M172 parity `18/18`, 6-component full cost, and net-regret protection. Cold restart preserved lineage (`runSeq 2→3`, epoch `26→35`).

| Gate run | `int-sort` | Lineage digest |
| --- | ---: | --- |
| 1 | 13.278123x | `9b67bdd314ec` |
| 2 | 10.831752x | `4c599d8569b3` |
| 3 | 10.486957x | `490349435c92` |
| 4 | 10.465241x | `f45189e45d4b` |
| 5 | 10.884467x | `113fe11b8501` |

These figures are controlled internal `CPU_LIVE` measurements from this repository's verification gates. They are not a guarantee of customer savings, and they are not a physical-hardware benchmark.

## Verified M223 demonstration: portable Grok/Hy4 namers keep one digest

The M223 gate (`npx tsx scripts/check-m223-portable-model-parity.ts`) was run five consecutive times. Every run passed `P1–P8`. Every run kept portable model reference digest `8cd9f51c6a3d`, M172 bit-exact pass rate 100% across the three namers, trials `18/18,18/18,18/18`, and `gateNonOverrideInvariant=true`.

| Gate run | `grok_bot` | `grok_fast` | `hy4_deep` | Calibration spread |
| --- | ---: | ---: | ---: | ---: |
| 1 | 11.46477x | 10.40317x | 7.620387x | 0.272028 |
| 2 | 10.279729x | 6.382842x | 6.74359x | 1.185014 |
| 3 | 11.331043x | 8.272206x | 6.834403x | 0.130419 |
| 4 | 11.496483x | 9.740024x | 7.29323x | 0.071346 |
| 5 | 10.698597x | 8.387538x | 6.747604x | 0.326234 |

These figures are controlled internal `CPU_LIVE` measurements from this repository's verification gates. They are not a guarantee of customer savings, and they are not a physical-hardware benchmark.

## Verified M224 demonstration: orchestra evidence packs stay signed and separated

The M224 gate (`npx tsx scripts/check-m224-orchestra-marketplace-bridge.ts`) was run five consecutive times. Every run passed `B1–B8`. Every run completed Know → Know How → Show → Do, signed Marketplace evidence pack `22e6cabbe3ef`, kept portable model reference `8cd9f51c` and M213 archive root `33a3efb3`, required clinician sign-off, stored zero PHI, and refused automatic clinical order execution.

## Verified M225 demonstration: five pillars compose one emergent recursive self()

The M225 gate (`npx tsx scripts/check-m225-emergent-recursive-self.ts`) was run five consecutive times. Every run passed `E1–E8`. Every run composed pillars `5/5`, cross-pillar links `10/10`, M172 parity model `18/18` and workbench `9/9`, and kept `gateNonOverrideInvariant=true`.

| Gate run | Model `int-sort` | Workbench `int-sort` | Coordination gain |
| --- | ---: | ---: | ---: |
| 1 | 6.904204x | 9.820912x | 2.735991 |
| 2 | 8.776992x | 8.94029x | 3.395644 |
| 3 | 8.289499x | 9.349864x | 3.21305 |
| 4 | 7.871828x | 9.290236x | 3.099503 |
| 5 | 8.396486x | 9.345425x | 3.270614 |

These figures are controlled internal `CPU_LIVE` measurements from this repository's verification gates. They are not a guarantee of customer savings, and they are not a physical-hardware benchmark.

## Verified M226 demonstration: Workbench network-effect infusion stays gate-bound

The M226 gate (`npx tsx scripts/check-m226-workbench-network-effect.ts`) was run five consecutive times. Every run passed `N1–N8`. Every run used 5 actors, 11 verified directed edges (2 infused), 2 missing-edge proposals (1 closed, 1 open), density `0.55`, and M172 parity `9/9`.

| Gate run | `int-sort` | Coordination gain | Compounding |
| --- | ---: | ---: | ---: |
| 1 | 11.850734x | 4.167474 | 2.292111 |
| 2 | 9.667925x | 4.184055 | 2.30123 |
| 3 | 9.069155x | 4.050739 | 2.227906 |
| 4 | 9.695406x | 3.240065 | 1.782036 |
| 5 | 9.457048x | 4.467114 | 2.456913 |

These figures are controlled internal `CPU_LIVE` measurements from this repository's verification gates. They are not a guarantee of customer savings, and they are not a physical-hardware benchmark.

## Verified M227–M231 demonstration: Workbench evidence surfaces stay display-only

The M227–M231 gates were each run five consecutive times under `AETHEL_MILESTONE_REGRESSION=1`. Every run passed `8/8`. After merge, host additions and deletions versus `origin/main` stayed 0 because those mounts are already on `main`. M229 `G3` looks for `surface="graph"` and `surface="chain"` on the host pages; after merge those strings disappear from the empty host diff, so regression mode now reads the current host pages and still requires both mounts. Without regression mode the post-merge M229 gate fails closed on that empty host diff, on the empty host-added mount check, and on the single-PR file-count check.

## Verified M232–M237 demonstration: residual virtual-chip stack stays deterministic

The M232–M237 gates were each run five consecutive times. Every run passed. Figures below were identical on all five runs of each gate.

| Gate | Measured result |
| --- | --- |
| M232 | 12 iterations; selected `GLOBAL/K1`; modeled cost `1.13971134` |
| M233 | held-out RMSE `0.5165832446 → 0.0106126934`; `A=2.1709720117`; coverage95 `1` |
| M234 | 12 ranked candidates; top3 `CELL/K1=1.3000 CLUSTER/K1=1.3000 GLOBAL/K1=1.3000`; K8 lambda2 `0.346029010874` |
| M235 | `PARETO_FRONT_READY`; feasible `6/12`; front `[CLUSTER/K1, GLOBAL/K1]`; knee `CLUSTER/K1`; HV `0.1251026647` |
| M236 | 16 steps; cumulative info `30.3075` nats; cost `0.12350`; active>baseline at 16 steps `30.308>21.822` |
| M237 | `A=4.2481063505`; RMSE `0.5652881308 → 0.0086119813`; verdict `PASS`; stage `HELD_OUT_INDEPENDENT_VALIDATED_SIMULATION_ONLY` |

These figures are controlled internal `SIMULATION_ONLY` measurements from this repository's verification gates. They are not a physical-hardware benchmark, and they do not claim a measured hardware advantage.

## Verified M238–M242 demonstration: residual APIs, CPU_LIVE bridge, and Workbench infusion

The M238–M242 gates were each run five consecutive times. Every run passed. M238 kept manifest `afa18f33...`, M233 `A=2.1709720117`, M234 top `CELL/K1`, and M235 HV `0.1251026647` on every run. M240 kept infusion digest `aa8e649786d3`, info-gain ratio `1.389785938`, calibration-gain ratio `48.6759793324`, and hypervolume `0.1251026647` on every run. M241 and M242 passed `8/8` under `AETHEL_MILESTONE_REGRESSION=1` on every run.

| Gate run | M239 total cost | M239 useful outcomes / compute cost |
| --- | ---: | ---: |
| 1 | 289.672 ms | 13.808722 |
| 2 | 291.653 ms | 13.714928 |
| 3 | 290.302 ms | 13.778755 |
| 4 | 302.007 ms | 13.244726 |
| 5 | 291.503 ms | 13.721986 |

M239 Lane 1 figures are controlled internal `CPU_LIVE` measurements. Residual virtual-chip annex figures remain `SIMULATION_ONLY`. They are not a guarantee of customer savings, and they are not a physical-hardware benchmark.

## Verified M243–M248 demonstration: stack audit, commercial engine, drift guardrail, and cockpit banner

The M243–M248 gates were each run five consecutive times. Every run passed. M243 kept audit digest `13aa585860cd4c4ab170bafc34a815f3fba03cf5e474e5dabf6036df130f7d6d`, scanned `17020` finite values, and recorded M233 `A=2.1710` and M237 `A=4.2481` on every run. M244 kept commercial manifest `780ab05460a4e84462b3afb4c50fe0c6ae9b3f8bed7d1371def8fba4aab92d8d`; Lane 1 stayed `UNMEASURED_UNTIL_CUSTOMER_RUN` until a customer run, and the fixture Lane 1 metric was `12` with gate `PASS`. M245 kept API manifest `61a1943dbf5ea6ef337be9fcef783b07f7f398ed6a4a3f443c5c6bcd776bd1a5` and mirrored M244 digest `780ab054` plus M243 digest `13aa5858` on every run. M246 kept drift-guardrail digest `8b46a91170b4c8a3b52d7ef6e0b451d3a2180f3b63aa85380143fd80d8177d86`; nominal `default` RMSE was `0.0104` with coverage `1.000` and verdict `NOMINAL_CALIBRATED`, and severe drift fell back fail-closed on every preset. M247 kept API manifest `7398ff293de800ad060684b9780da3e18434becb40af232c6448c703d233310f` and matched M246 on all `18/18` preset × stress combinations. Warm-repeat median latency on the five M247 runs was `0.734 ms`, `0.901 ms`, `0.910 ms`, `0.750 ms`, and `0.763 ms`. M248 passed `8/8` under `AETHEL_MILESTONE_REGRESSION=1` on every run, with M238 manifest `afa18f33`, M244 digest `780ab054`, and M243 digest `13aa5858`. After merge, M248 host additions versus `origin/main` stayed 0; without regression mode the post-merge gate fails closed on that empty host diff and on the single-PR file-count check.

These figures are controlled internal measurements from this repository's verification gates. Lane 1 remains `CPU_LIVE`. Residual virtual-chip, commercial annex, and drift-guardrail figures remain `SIMULATION_ONLY`. They are not a guarantee of customer savings, and they are not a physical-hardware benchmark.

## Verified M249–M252 demonstration: proof, conversion, loop, and marketplace commercial surfaces stay display-only

The M249–M252 gates were each run five consecutive times under `AETHEL_MILESTONE_REGRESSION=1`. Every run passed `8/8`. M249 matched M246/M247 on all `18/18` preset × stress combinations, with stress 0 `NOMINAL_CALIBRATED` and stress 2 fail-closed `FALLBACK_TO_UNWARPED_BASELINE`. M250 kept Lane 1 `OPPORTUNITY_OPEN_UNMEASURED_UNTIL_CUSTOMER_RUN` on all six presets and pinned M243 audit digest `13aa5858`. M251 recorded nominal `NOMINAL_CALIBRATED`, M233 `A=2.1710`, and M236 info-gain ratio `1.3898` on the default preset. M252 kept Lane 1 `UNMEASURED_UNTIL_CUSTOMER_RUN`, `claimedAchievedSavings=false`, and M243 audit digest `13aa5858`. After merge, host additions versus `origin/main` stayed 0 on those mounts. M252 originally treated `README.md` as a frozen path even in regression mode, which would reject the required README update on this later PR; regression mode now skips only that historical README freeze and still rejects Level 4 and sealed-path edits. Without regression mode the post-merge gates fail closed on the empty host diff and on the single-PR file-count check.

## Commercial-grade prognosis

We would rather state plainly where the platform stands than overstate it.

### Ready to deploy and commercialize today

- **Live CPU workload optimization** through Workspace A and Workbench B under `aethel.execution/1`, measured in Verified useful outcomes / Total compute cost.
- **Fail-closed tenant isolation:** tenant API keys are stored only as SHA-256 hashes, missing or invalid configuration is refused, and each tenant's data is kept in its own partition.
- **Sealed receipts and persistence** with tamper detection, cold-restart recovery, and strictly separated live and research ledgers.
- **Unified Proof & Acceptance evidence** on `/workbench/proof` and `/workbench/acceptance`, with the commercial proof and acceptance panel on the Compute / Silicon front door (M208).
- **Durable learning and full-cost net benchmarking** through M202–M206, including serverless control state and fail-closed baseline retention.
- **Multi-family repeatable proof and predictive topology selection** (M209, M210), with customer cost reduced only when the fully charged predictive result wins.
- **Verified experience reuse** (M211), with anonymized priors compounding into a new tenant warm start and fail-closed rejection of unverified experience.
- **Closed-loop compute-to-foundry-to-design-network flywheel** (M212), joining live CPU proof, simulated foundry competition, and licensed design publication in one hash-chained record.
- **Hugging Face archive root, recursive `self()` proof, and first-vertical utilization** (M213–M215), binding a read-only archive anchor, chained `CPU_LIVE` cycles, and the 7-stage commercial utilization path.
- **Workbench, trajectory, portable-model, orchestra, `/loop`, and `/marketplace` surfaces** (M216–M221), keeping later evidence display-only, fail-closed, and separated by vertical.
- **Cross-surface lineage, portable namers, orchestra-to-marketplace bridge, emergent `self()`, and Workbench network effect** (M222–M226), keeping later `CPU_LIVE` certificates bound, portable, and fail-closed.
- **Workbench evidence surfaces and residual virtual-chip stack** (M227–M242), keeping display-only panels, `SIMULATION_ONLY` residual optimization, and dual-lane `CPU_LIVE` evidence separated.
- **Residual stack audit, commercial opportunity engine, drift guardrail, and `/workbench` cockpit banner** (M243–M248), keeping unit economics unmeasured until a customer run and drift fallback fail-closed.
- **Proof, acceptance, `/loop`, and `/marketplace` commercial surfaces** (M249–M252), keeping dual-lane proof, conversion readiness, residual telemetry, and the opportunity shelf display-only.
- **Virtual Silicon Foundry simulation:** workload-defined synthesis, head-to-head arenas, dynamic and multiscale computational geometry, and learned metric control — all as simulation evidence.
- **Reusable Design Network:** publication, cryptographic fork lineage, and licensing metadata for verified virtual designs.
- **Postgres production adapters** for sealed execution receipts and the design network registry (M178), verified by the M178 check.

### Explicitly gated next milestones

| Gate | Current status | What unlocks it |
| --- | --- | --- |
| Scale 5 physical-board calibration | `NEEDS_REAL_BOARD`; all four calibration slots (thermal envelope, power delivery impedance, off-chip link latency, clock skew bounds) are `UNMEASURED_NEEDS_REAL_BOARD` | Certified measurements from real physical hardware; fabricated or uncertified readings are rejected fail-closed |
| Physical chip | `NOT_ESTABLISHED` | Physical silicon establishment |
| GPU/TPU substrates | `NOT_AVAILABLE` | Substrate integration beyond CPU |
| Acquisition gate | `LOCKED (0 of 5)` | Meeting the declared acquisition criteria |

**Prognosis.** The software path — live CPU optimization, verification, sealed evidence, simulated architecture design, design reuse, durable learning, multi-family proof, predictive topology selection, verified experience reuse, the closed-loop design flywheel, Hugging Face archive anchoring, recursive `self()` proof, first-vertical utilization, trajectory readiness, portable model reference, display-only orchestra surfaces, residual virtual-chip evidence, commercial opportunity measurement, and fail-closed drift fallback — is built, sealed, and reproducibly checkable today, and it is where commercial engagement begins. The hardware path is deliberately sequenced after it: physical-board calibration, physical chip establishment, and accelerator substrates remain gated until real hardware evidence exists. This keeps every commercial claim inside what has actually been verified.

## The opportunity for others to assimilate

- **Enterprises and compute buyers.** Bring a live CPU workload, run it through verified execution, check outcomes against independent oracles, audit sealed receipts on Proof & Acceptance, and decide on verified economics rather than vendor claims.
- **Independent chip and architecture designers / IP creators.** Design workload-defined virtual chip architectures, benchmark them head-to-head, have them independently certified, then publish, fork, and license them through the Reusable Design Network — without waiting for a physical board or a foundry tape-out.
- **Researchers and protocol builders.** Fork sealed topologies, study dynamic and multiscale computational geometry and learned metric controllers, and test any improvement against the reproducible verification gates from V1.5 through M252.
- **Strategic vertical partners.** Build on Compute / Silicon first, then extend the same verified Aethel Node engine into adjacent verticals as they are developed.

### Expansion trajectory: one Aethel Node, three coordinated domains

- **Compute / Silicon — first commercial vertical:** workload optimization, predictive topology selection, verified experience reuse, virtual silicon design, reusable architecture assets, the closed-loop design flywheel, Hugging Face archive anchoring, recursive `self()` proof, and first-vertical commercial utilization.
- **Physical AI / Robotics — adjacent industry vertical:** a future application domain for workload-aware compute and verified autonomous execution; this is an expansion direction, not a claim of an already deployed robotics product.
- **Telemetry / Governance — horizontal capability:** cross-vertical observability, full-cost accounting, verification evidence, policy controls, and auditable operational governance.

The three domains are not three disconnected products. Compute / Silicon is the commercial entry point; Physical AI / Robotics is an adjacent vertical; Telemetry / Governance is the horizontal evidence and control layer. Each remains bounded by its own workload, tenant, and acceptance criteria while sharing the underlying Aethel Node engine.

## Reproducible verification

Every milestone below is backed by a committed, locally runnable check:

| Milestone | Focus | Check |
| --- | --- | --- |
| V1.5 | Virtual sufficiency proof | `npx tsx scripts/check-v15-virtual-sufficiency.ts` |
| M172 | `aethel.execution/1` recursive execution | `npx tsx scripts/check-execution-protocol-v1.ts` |
| M173 | Production persistence and operator bridge | `npx tsx scripts/check-m173-production-persistence.ts` |
| M174 | Unified Proof & Acceptance evidence | `npx tsx scripts/check-m174-unified-proof-evidence.ts` |
| M175 | Cross-family generalization v2 | `npx tsx scripts/check-m175-generalization-v2.ts` |
| M176 | Virtual Silicon Foundry & Design Network | `npx tsx scripts/check-m176-foundry-network.ts` |
| M177 | Unified Proof & Acceptance evidence v2 | `npx tsx scripts/check-m177-unified-proof-evidence-v2.ts` |
| M178 | Dynamic computational geometry and Postgres adapters | `npx tsx scripts/check-m178-warp-geometry.ts` |
| M179 | Multiscale geometry and learned metric controller | `npx tsx scripts/check-m179-multiscale-geometry.ts` |
| P0 | Unified Workspace A | `npx tsx scripts/check-p0-unified-workspace-a.ts` |
| M191 | Commercial progression | `npx tsx scripts/check-m191-commercial-progression.ts` |
| M195 | Commercial proof dossier | `npx tsx scripts/check-m195-commercial-proof-dossier.ts` |
| M202 | Durable feedback decisions | `npx tsx scripts/check-m202-durable-feedback-decisions.ts` |
| M204 | Serverless durable control state | `npx tsx scripts/check-m204-serverless-durable-control-state.ts` |
| M205 | Workspace A 8-axis recursive control | `npx tsx scripts/check-m205-workspace-a-8axis-recursive-control.ts` |
| M206 | Horizontal telemetry governance and full-cost net proof | `npx tsx scripts/check-m206-horizontal-telemetry-governance.ts` |
| M208 | Commercial proof and acceptance UI | `npx tsx scripts/check-m208-commercial-proof-acceptance-ui.ts` |
| M209 | Multi-family repeatable proof | `npx tsx scripts/check-m209-multi-family-repeatable-proof.ts` |
| M210 | Predictive topology selection and verified customer value | `npx tsx scripts/check-m210-predictive-topology-value.ts` |
| M211 | Verified experience reuse and cross-tenant anonymized prior compounding | `npx tsx scripts/check-m211-verified-experience-reuse.ts` |
| M212 | Closed-loop compute-to-foundry-to-design-network flywheel | `npx tsx scripts/check-m212-compute-foundry-design-flywheel.ts` |
| M213 | Hugging Face archive reference and root topological anchor | `npx tsx scripts/check-m213-hf-topological-anchor.ts` |
| M214 | Global recursive `self()` prediction, advancement, and proof | `npx tsx scripts/check-m214-recursive-self-global-proof.ts` |
| M215 | Generalized Workbench runtime wire and Compute / Silicon commercial utilization | `npx tsx scripts/check-m215-workbench-commercial-utilization.ts` |
| M216 | Live commercial proof and recursive `self()` Workbench UI surface | `npx tsx scripts/check-m216-workbench-ui-surface.ts` |
| M217 | Comprehensive trajectory audit and production readiness gate | `npx tsx scripts/check-m217-trajectory-readiness-gate.ts` |
| M218 | Portable Grok/Hy4 topological recursive `self()` reference and endogenous ANT | `npx tsx scripts/check-m218-portable-grok-hy4-ant.ts` |
| M219 | Grok-bot orchestra for Global Clinical Error Reduction | `npx tsx scripts/check-m219-clinical-orchestra.ts` |
| M220 | `/loop` Grok-bot orchestra, portable Grok/Hy4 ANT, and `/marketplace` handoff | `npx tsx scripts/check-m220-loop-orchestra-ui.ts` |
| M221 | `/marketplace` orchestra evidence packs, portable Grok/Hy4 registry, and ANT | `npx tsx scripts/check-m221-marketplace-orchestra-ui.ts` |
| M222 | Cross-surface topological lineage integrity hardening across M213–M219 | `npx tsx scripts/check-m222-topological-lineage-integrity.ts` |
| M223 | Portable Grok/Hy4 drop-in namer parity and fail-closed calibration harness | `npx tsx scripts/check-m223-portable-model-parity.ts` |
| M224 | Orchestra-to-marketplace signed evidence pack and governance bridge | `npx tsx scripts/check-m224-orchestra-marketplace-bridge.ts` |
| M225 | Emergent recursive `self()` sum-of-the-whole composer across 5 stack pillars | `npx tsx scripts/check-m225-emergent-recursive-self.ts` |
| M226 | Workbench network-effect and endogenous ANT infusion engine | `npx tsx scripts/check-m226-workbench-network-effect.ts` |
| M227 | `/workbench/network` emergent recursive `self()` and ANT infusion surface | `npx tsx scripts/check-m227-workbench-network-ui.ts` |
| M228 | `/workbench/control` portable Grok/Hy4 and gate-non-override surface | `npx tsx scripts/check-m228-workbench-control-ui.ts` |
| M229 | `/workbench/graph` and `/workbench/chain` topological lineage UI | `npx tsx scripts/check-m229-workbench-graph-chain-ui.ts` |
| M230 | `/workbench/acceptance` commercial proof and sum-of-the-whole acceptance UI | `npx tsx scripts/check-m230-workbench-acceptance-ui.ts` |
| M231 | `/workbench` unified end-to-end emergent cockpit UI | `npx tsx scripts/check-m231-workbench-cockpit-ui.ts` |
| M232 | Recursive multiscale virtual-chip optimizer | `npx tsx scripts/check-m232-recursive-self-optimizer.ts` |
| M233 | Residual calibration engine and held-out benchmark gate | `npx tsx scripts/check-m233-residual-calibration.ts` |
| M234 | Workload-aware tetrahedral topology warping engine | `npx tsx scripts/check-m234-tetrahedral-topology-warping.ts` |
| M235 | Constrained multi-objective Pareto optimizer for multiscale virtual chip | `npx tsx scripts/check-m235-pareto-multiscale-optimizer.ts` |
| M236 | Recursive experiment selection via Bayesian information gain | `npx tsx scripts/check-m236-recursive-experiment-selector.ts` |
| M237 | Independent held-out workload validation and risk-adjusted advantage gate | `npx tsx scripts/check-m237-independent-workload-validation.ts` |
| M238 | Read-only `/api/v1/orchestrator/residual-virtual-chip` manifest route | `npx tsx scripts/check-m238-residual-virtual-chip-api.ts` |
| M239 | Dual-lane `CPU_LIVE` and `SIMULATION_ONLY` residual evidence bridge | `npx tsx scripts/check-m239-residual-cpu-live-bridge.ts` |
| M240 | Read-only `/api/v1/orchestrator/residual-workbench-infusion` route | `npx tsx scripts/check-m240-residual-workbench-infusion.ts` |
| M241 | `/workbench/network` residual virtual-chip telemetry UI | `npx tsx scripts/check-m241-residual-virtual-chip-ui.ts` |
| M242 | `/workbench/acceptance` residual held-out advantage gate UI | `npx tsx scripts/check-m242-residual-acceptance-ui.ts` |
| M243 | Cross-module residual virtual-chip hardening and invariance audit | `npx tsx scripts/check-m243-residual-stack-audit.ts` |
| M244 | Compute/Silicon commercial opportunity and unit-economics engine | `npx tsx scripts/check-m244-compute-silicon-commercial.ts` |
| M245 | Read-only `/api/v1/orchestrator/compute-silicon-commercial` route | `npx tsx scripts/check-m245-compute-silicon-commercial-api.ts` |
| M246 | Multi-workload residual drift and fail-closed calibration guardrail | `npx tsx scripts/check-m246-residual-drift-guardrail.ts` |
| M247 | Read-only `/api/v1/orchestrator/residual-drift-guardrail` route | `npx tsx scripts/check-m247-residual-drift-guardrail-api.ts` |
| M248 | Compute/Silicon commercial cockpit banner on `/workbench` | `npx tsx scripts/check-m248-workbench-cockpit-ui.ts` |
| M249 | `/workbench/proof` dual-lane proof and live drift-guardrail panel | `npx tsx scripts/check-m249-workbench-proof-ui.ts` |
| M250 | `/workbench/acceptance` Compute/Silicon commercial conversion card | `npx tsx scripts/check-m250-acceptance-conversion-ui.ts` |
| M251 | `/loop` recursive residual active-learning telemetry panel | `npx tsx scripts/check-m251-loop-telemetry-ui.ts` |
| M252 | `/marketplace` Compute/Silicon commercial opportunity and reuse shelf | `npx tsx scripts/check-m252-marketplace-ui.ts` |

Milestone details live in [`docs/`](docs/). GitHub Actions `validate` now runs the functional M181–M252 and P0 gates on every pull request.

## Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:3000. For a production check, run `npm run lint`, `npm run typecheck`, and `npm run build`.

## Truth boundaries

```text
CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".
```

Virtual Silicon results are simulation evidence and appear only as added evidence in proof and acceptance. They are not physical-device measurements. This is not a clinical product, makes no clinical claims, and handles no PHI.

## Licensing

The source code in this repository is Source-Available for Inspection and Non-Commercial Evaluation.

Commercial use, production deployment, integration, or licensing is governed by [LICENSE](LICENSE) and any separate written agreement. No pricing or performance claim in this README should be read as a guarantee.

Copyright (c) 2026 ECMcCready. All rights reserved except as stated in [LICENSE](LICENSE).

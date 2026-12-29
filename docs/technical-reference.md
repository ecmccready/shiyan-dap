# Shiyan DAP — Technical Reference & Milestone History

This document preserves the full engineering milestone history, architecture notes, read-only Studio APIs, and verification commands moved out of the top of [`README.md`](../README.md) so the main README stays readable for everyday buyers and investors.

For the single-source evidence classification of every public claim, see [`src/lib/autonomous-heterogeneous-compute/m679-results-protocol.ts`](../src/lib/autonomous-heterogeneous-compute/m679-results-protocol.ts). For open weaknesses and promotion criteria, see [`docs/research-tracks.md`](research-tracks.md).

---

# Shiyan DAP — Powered by Aethel Node

**More verified useful computation from every unit of system cost.**

**Shiyan DAP**, powered by **Aethel Node**, is built to solve the **compute cost problem**: getting more correct, independently checked work out of the full cost a workload actually incurs. Aethel Node is our proprietary, recursively improving engine for execution, verification, and computational-geometry optimization. Every claim is anchored to one measurable commercial metric:

$$
\text{Value} = \frac{\text{Verified useful computation}}{\text{Compute} + \text{Memory} + \text{Network} + \text{Coordination} + \text{Overhead}}
$$

**Why this matters alongside raw hardware.** Faster chips raise peak throughput, but a real distributed workload also pays for moving data through memory, exchanging it across the network, waiting at barriers, and starting and coordinating workers. Those costs sit between the workload and the hardware, and they are where much of a compute budget quietly goes. Shiyan measures all five cost terms together, credits only work that an independent check confirms, and turns each verified run into reusable experience for the next workload. The result is a software path to efficiency that complements hardware investment rather than waiting on it.

**Commercial launch position (through M607 on `origin/main` `b2604d14`, with the Post-L_2 Frontiers sequence M608–M622, the M623 live Frontiers wiring, the Durable Tenant-Isolated Experience Storage & Enterprise Runtime sequence M624–M638, and the Frontier Redefinition sequence M639–M644).** Shiyan is positioned as a **vendor-neutral, verification-first optimization plane** for the **Compute/Silicon first vertical**, on a **Bootstrap → Pre-Seed** trajectory. On `main` today: the consolidated Aethel Node asset with standalone outside-repository evaluation, the Shiyan Virtual Silicon Foundry (`SIMULATION_ONLY`), the landed `/pre-seed` Bootstrap → Pre-Seed Studio, the Autonomous Successor Machine Proof at `/successor`, multi-generation unseen-workload convergence at `/convergence`, Computational Material `Z` at `/material-z`, and Material `Z` E3 Generalized Autonomous Intelligence at `/e3-intelligence`. The Post-L_2 Frontiers sequence adds recursive meta-learning `L_2 → L_3`, open-ended primitive induction, the independent external validation protocol, and the `/frontiers` Studio, and M623 wires all three live results into that Studio and its read-only API. The Enterprise Runtime sequence adds enterprise governance with tenant-isolation and SLA guardrails, the read-only `GET /api/v1/orchestrator/enterprise-runtime` API, and the `/enterprise` Studio. Every result below is controlled engineering evidence on deterministic internal suites. Customer savings remain `UNMEASURED_UNTIL_CUSTOMER_RUN`.

**Live product:** [https://shiyan-dap.vercel.app](https://shiyan-dap.vercel.app)
**Commercial Launch Studio:** [https://shiyan-dap.vercel.app/launch](https://shiyan-dap.vercel.app/launch)
**Consolidated Asset Studio:** [https://shiyan-dap.vercel.app/asset](https://shiyan-dap.vercel.app/asset)
**Portable Experience Evaluation:** [https://shiyan-dap.vercel.app/eval](https://shiyan-dap.vercel.app/eval)
**Pilot Evaluation Studio:** [https://shiyan-dap.vercel.app/evaluate](https://shiyan-dap.vercel.app/evaluate)
**Virtual Silicon Foundry Studio:** [https://shiyan-dap.vercel.app/foundry](https://shiyan-dap.vercel.app/foundry)
**Bootstrap → Pre-Seed Studio:** [https://shiyan-dap.vercel.app/pre-seed](https://shiyan-dap.vercel.app/pre-seed)
**Successor Machine Proof Studio:** [https://shiyan-dap.vercel.app/successor](https://shiyan-dap.vercel.app/successor)
**Multi-Generation Convergence Studio:** [https://shiyan-dap.vercel.app/convergence](https://shiyan-dap.vercel.app/convergence)
**Computational Material Z Studio:** [https://shiyan-dap.vercel.app/material-z](https://shiyan-dap.vercel.app/material-z)
**E3 Intelligence Studio:** [https://shiyan-dap.vercel.app/e3-intelligence](https://shiyan-dap.vercel.app/e3-intelligence)
**Post-L_2 Frontiers Studio:** [https://shiyan-dap.vercel.app/frontiers](https://shiyan-dap.vercel.app/frontiers)
**Enterprise Runtime Studio:** [https://shiyan-dap.vercel.app/enterprise](https://shiyan-dap.vercel.app/enterprise)
**Frontier Redefinition Studio:** [https://shiyan-dap.vercel.app/frontier-redefinition](https://shiyan-dap.vercel.app/frontier-redefinition)
**Compute Studio:** [https://shiyan-dap.vercel.app/workbench](https://shiyan-dap.vercel.app/workbench)
**Repository:** [https://github.com/ecmccready/shiyan-dap](https://github.com/ecmccready/shiyan-dap)

---

## Compute/Silicon first: vertical separation

**Compute/Silicon owns the front page (`/`).** The first commercial vertical is compute optimization. The promise to a buyer is deliberately specific: **demonstrate repeatable, independently verified net compute improvement on the customer's own real workload before any paid conversion.**

**Telemetry, cryptographic lineage, and fail-closed governance are horizontal from day one.** Full-cost accounting, SHA-256 sealed receipts, tamper-evident Merkle lineage, tenant isolation, and fail-closed acceptance gates ship alongside the first vertical and make every proof reviewable by a customer's own engineers.

**Physical AI / Robotics, Telematics / Governance, Medicare, and other verticals stay strictly separate reuse paths.** They remain present in their own areas (`/robotics`, `/telematics`, `/medicare`) and are never deleted, but they are kept off the Compute/Silicon front page. The first-vertical separation guard (M533) verifies this from the live route sources.

---

## Present scope (landed through M607 on `origin/main` `b2604d14`; Post-L_2 Frontiers M608–M623; Enterprise Runtime M624–M638)

### Foundations: verified execution, equivalent-linear calibration, and the agent workload loop (through M447)

- **Verified execution and cost accounting (`CPU_LIVE`).** Multi-worker execution on Node `worker_threads` + `Atomics`, a conserved five-term system Value ledger (M328), and an independent replay oracle (M351).
- **Agent-acquired workload → verified improvement loop (M328–M367).** Fail-closed agent intake, live constraint discovery, independent verification, constraint-pruned strategy selection, recursive verified `self()` improvement, compounding playbook reuse with Merkle lineage, and a commercial bridge that stops fail-closed at acceptance.
- **Equivalent-linear / tangent-modulus calibrator (M428–M447).** Treats each workload regime's cost surface as a piecewise medium with local secant and tangent slopes: held-out `CPU_LIVE` cost RMSE **`0.0149`** versus `0.1777` pure linear and `0.0587` global nonlinear (M434), held-out strategy ranking Kendall tau-b **`1.0000`** (M435), and **`38/39`** local tangent steps verified on `CPU_LIVE` (M436).

### Aethel Node asset and standalone evaluation (M448–M510)

- **Commercial launch readiness (M448–M467).** Cross-plane Merkle consistency, the out-of-distribution stress suite (M449), the Compute/Silicon value position, buyer proof brief, honest disclosure ledger, and the calm `/launch` Commercial Launch Studio.
- **Asset consolidation (M468–M487).** Core architecture and protocol manifest, canonical five-term Value engine, consolidated verified playbooks, read-only Stage 1 Compute/Silicon licensing specification (M471, `billingWritesEnabled: false`), self-contained evaluation with portable SHA-256 / Merkle receipts, and an independent auditor verifier (M476).
- **4-way compounding proof (M478, `CPU_LIVE`).** Playbook warm start cut held-out RMSE from `0.4602` to **`0.0149`** (**`-96.76%`**) and lifted top-K `CPU_LIVE` verified Value from `11.1953` to `15.6569` (**`+39.85%`**), with `7` cross-regime non-wins preserved.
- **Accumulated experience and standalone evaluation (M488–M490).** The accumulated-experience advantage proof recorded `5/5` repeatable `CPU_LIVE` wins across fresh child-process restarts (M488). The portable outside-evaluator product lives at `/eval` (M489), and `packages/aethel-experience-evaluator/` (M490) is a zero-runtime-dependency evaluator that runs outside the repository on caller-supplied raw payloads.
- **Generalization, Pilot Evaluation Kit, and `/evaluate` (M491–M510).** Out-of-range extrapolation stays honestly `NOT_PROMOTED`; the confidence-gated selector (M494) abstains on `EXTRAPOLATED_OUT_OF_RANGE` and falls back to direct `CPU_LIVE` measurement. The Pilot Evaluation Kit (M496–M500) holds the Acceptance Gate and Commercial License at `GATED_ON_VERIFIED_CUSTOMER_RUN`. Horizontal telemetry and governance (M501–M505) and the `/evaluate` Studio (M506–M510) close the sequence.

### Shiyan Virtual Silicon Foundry (M511–M530, `SIMULATION_ONLY`)

- **Strict profile separation (M511).** Profile A (`CPU_LIVE`, the sole live customer execution substrate), Profile B (virtual reference modeling, `SIMULATION_ONLY`, `canOverrideCpuGate: false`), and Profile C (physical silicon, `NOT_ESTABLISHED`).
- **Multiscale Black Energy floor (M512–M513).** Five-term Value across `CELL → CLUSTER → GLOBAL`, with the dimensionless Black Energy floor `etaBound` **`0.9437`** at CELL → **`0.9179`** at CLUSTER → **`0.8853`** at GLOBAL. "Black Energy" names the mathematical model only.
- **Dimensionless reference envelopes (M514).** `B200`-class single-node and `GB300 NVL72`-class rack envelopes are abstract bottleneck ratios (`liveHardwareMeasured: false`), with no absolute hardware figures.
- **Recursive architecture builder (M516–M520).** `A_(n+1) = A_n + ΔA_verified`. Across `A_0 → A_5`, modeled five-term Value moved from `0.6998` to `0.8217` (**`+17.4%`**, `SIMULATION_ONLY`); rejected deltas are preserved in a hash-chained learning ledger.
- **`CPU_LIVE` proxy benchmarks and lineage (M521–M523).** Deterministic proxy benchmarks promoted all 4 Compute/Silicon classes. The Foundry Merkle lineage seals root **`ddf4a79d…`** with `8/8` inclusion proofs verified.
- **Honesty and Studio (M524–M530).** `/foundry` Studio, memoized read-only `GET /api/v1/orchestrator/virtual-silicon-foundry`, and **`78/78`** adversarial and overclaim probes rejected across M511–M530.

### First-vertical hardening and Bootstrap → Pre-Seed Studio (M531–M545)

- **Cross-milestone Merkle continuity (M531).** Canonical roots `M380 → M400 → M421 → M440 → M456 → M481 → M501 → M523` verified with `8/8` Foundry inclusion proofs and `11/11` tamper probes rejected.
- **OOD abstention and `CPU_LIVE` fallback policy (M532).** `EXTRAPOLATED_OUT_OF_RANGE` stays `NOT_PROMOTED`; out-of-range or low-confidence queries abstain and route to direct `CPU_LIVE` measurement, with zero silent extrapolation.
- **Vertical separation guard (M533)** and **Studio API cache/mutation contract (M534)** across the five then-current read-only Studio APIs (`400` on bad query, `Cache-Control: no-store`, mutations rejected with `405`).
- **Bootstrap → Pre-Seed trajectory, moat dossier, IP foundation, and readiness rubric (M536–M539).** Evidence is separated into `VERIFIED_NOW`, `GATED_ON_CUSTOMER_RUN`, and `NOT_ESTABLISHED`. The rubric scores technical readiness `10/10` (`TECHNICALLY_READY_COMMERCIAL_GATES_OPEN`) while all `7` commercial gates stay open.
- **Landed `/pre-seed` route and read-only API (M540–M545).** Read-only `GET /api/v1/orchestrator/bootstrap-preseed`, the unified Compute Studio navigation bar across the Studio routes, the `/pre-seed` Studio card and static route, and the M545 convergence gate (`CONVERGED_ZERO_DRIFT`, `10/10` probes rejected).

### Autonomous Successor Machine Proof (M547–M561)

- **Live `M_0 → M_1` synthesis (`CPU_LIVE`).** A deterministic baseline machine `M_0` and its recursively constructed successor `M_1` ran live across all 4 Compute/Silicon classes, with **`4/4`** outputs exact against the independent SHA-256 oracle (M547–M550).
- **Execution cost cut `8.3x`.** Aggregate execution cost fell from `21.24M` to `2.56M` cost units.
- **Full construction-cost accounting (M549–M551).** `C_construct = 33.86M` is charged in full. The single-run case `N = 1` is honestly **`NOT_PROMOTED`** at **`-41.67%`**; break-even is **`N* = 2`**; at `N = 10` the net `Successor Advantage` is **`+257.33%`**.
- **Sealed ledger and replay (M552–M553).** An 8-entry hash-chained successor ledger with Merkle inclusion proofs, and a standalone replay verifier (`REPLAY_VERIFIED`, `14/14` checks, `6/6` tamper probes rejected).
- **Honesty, API, and Studio (M555–M561).** `/successor` Studio and read-only `GET /api/v1/orchestrator/successor-machine-proof`. **`48/48`** adversarial, tamper, and overclaim probes rejected across M551, M553, M555, and M561.

### Multi-generation unseen-workload convergence (M562–M577)

- **Cryptographically disjoint 3-generation taxonomy (M563).** Gen-1 seed → Gen-2 unseen held-out → Gen-3 deep-unseen compositional workloads, plus OOD non-win controls, with disjointness verified by input identity.
- **Sealed motif and negative-prior transfer (M564–M565).** Experience sealed from earlier generations cut unseen construction cost `C_construct` by **`49.8%`** (M562) to **`50.9%`** (M565, Gen-3 compositional: `29.37M → 14.41M`), compressed break-even `N*` from **`3 → 2`**, and lifted the `N = 10` net `Successor Advantage` to **`+624.08%`**, with lookup cost charged in full. Gen-3 `N = 1` stays honestly `NOT_PROMOTED`.
- **OOD non-win preservation (M566).** Gen-2 negative priors cut wasted OOD exploration cost by **`38.89%`**, while both OOD controls kept their baseline and stayed `NOT_PROMOTED`.
- **Ledger, replay, API, and Studio (M567–M577).** Fail-closed multi-generation promotion gate, sealed multi-generation ledger, standalone replay (`REPLAY_VERIFIED`, `21/21` checks), construction-cost decay curve, `/convergence` Studio, and read-only `GET /api/v1/orchestrator/multigen-successor`.

### Computational Material `Z` (M578–M592)

Material `Z` is strictly a **computational** constitutive plane: `X` is the workload surface, `Y` is the hardware/architecture envelope, and `Z` is the recursive, cost-accounted, cryptographically sealed plane between them. It makes zero physical-material, semiconductor, or chip claims.

- **Constitutive contract (M578).** `CONTRACT_SEALED_FAIL_CLOSED`; `12/12` physical-material and hardware overclaims rejected.
- **Live `CPU_LIVE` 5×5 tangent stiffness tensor (M579).** Measured from **44** live executions across all 4 Compute/Silicon classes: **`4/4`** oracle-exact, and **`4/4`** out-of-range requests refused as `NOT_PROMOTED`.
- **Endogenous Black Energy conservation (M580, `SIMULATION_ONLY`).** `etaBound` `0.9437 → 0.9179 → 0.8853`; **`48/48`** free-lunch breaches rejected and `72/72` legitimate deltas admitted.
- **Multiscale virtual medium (M581, `SIMULATION_ONLY`).** **`8/8`** dominant-term matches against the dimensionless `B200` and `GB300 NVL72` reference envelopes (`liveHardwareMeasured: false`); `2` cross-scale regime shifts recorded honestly.
- **Structural-memory work-hardening (M583, `CPU_LIVE`).** Sealed memory grew `10 → 20 → 27` records; Gen-3 `C_construct` fell **`-50.9%`** (stiffness **`K_Z ≈ 2.04`**), `N*` compressed `3 → 2`, `N = 1` stayed `NOT_PROMOTED`, and both OOD controls stayed `NOT_PROMOTED`.
- **Sealed ledger, replay, API, and Studio (M584–M592).** 11-entry hash-chained ledger, Merkle root **`2abf188f…`**, `18/18` inclusion proofs verified including the 7 canonical upstream roots `M380–M523`; standalone `CPU_LIVE` replay (`REPLAY_VERIFIED`, `18/18` checks, 30 constructions re-executed, `6/6` tampers rejected); read-only `GET /api/v1/orchestrator/material-z` (`payloadSha256: 15318763…`); static `/material-z` Studio; M592 gate `CONVERGED_ZERO_DRIFT`. **`62/62`** adversarial, tamper, and overclaim cases rejected across M578, M582, M585, M586, and M592.

### Material `Z` E3 Generalized Autonomous Intelligence (M593–M607)

The E3 question asks whether the system can transfer sealed learning across different problem domains, discover new strategies, and improve its own learning architecture. Sealed `ACV-2` / `AC-2` history is untouched: `ACV-2.7` stays `NOT MET` and `ACV-2.8` stays `MET`.

- **Cross-domain structural-memory transfer (M594–M595, `CPU_LIVE`).** A cryptographically disjoint suite sends sealed Material `Z` memory from Compute/Silicon kernels to graph routing, event governance, and spatio-temporal planning, plus an irreducible out-of-distribution control. Aggregate target `C_construct` fell **`-93.60%`** (`193,178,672 → 12,362,144`), break-even compressed **8x** (`N*` `16 → 2`), `N = 1` stayed honestly **`-0.85%` (`NOT_PROMOTED`)**, and `N = 10` reached **`+866.34%` (`PROMOTED`)**. The out-of-distribution control abstained (`NOT_PROMOTED`) while negative priors cut wasted exploration **`-79.51%`**.
- **Autonomous novel strategy discovery (M596, `CPU_LIVE`).** **`4`** genuinely novel, SHA-256 oracle-exact composite strategies across **`3/3`** target domains, verified by canonical signature absence from the seed catalog and distinct realized behavior. Domains B and C beat the best seed strategy; Domain D beat the incumbent but not the best seed, reported as measured. Rejected candidates are preserved.
- **Endogenous learning-architecture improvement (M598, `CPU_LIVE`).** `L_0 → L_1 → L_2` on held-out unseen families, charging full meta-construction cost `C_meta_construct`. `N = 1` stays `NOT_PROMOTED`; `N = 10` is `PROMOTED` at `N*_meta = 10`. Fail-closed rollback to `L_1` is verified for a regressed candidate learner and for an out-of-distribution overreach.
- **Sealed lineage, replay, and Studio (M599–M607).** Multiscale five-term Value projection (`SIMULATION_ONLY`); full-stack sealed E3 Merkle lineage `M380 → M523 → M562 → M584 → M600` with `e3MerkleRoot` **`5346e447…`** and `14/14` inclusion proofs; standalone replay with `6/6` tamper rejections; `24/24` adversarial rejections (M602); read-only `GET /api/v1/orchestrator/material-z-e3` (`payloadSha256` `9c64e8c6…`); static `/e3-intelligence` Studio; M607 gate `CONVERGED_ZERO_DRIFT`.

### Post-L_2 Frontiers (M608–M623)

Three frontiers follow the endogenous learner `L_2`:

1. **Recursive meta-learning.** Can `L_2` construct `L_3`, and can `L_3` improve the process that constructs `L_2`?
2. **Open-ended domain transfer.** Can the same learning architecture operate in genuinely new environments without manually defining structural primitives?
3. **Independent real-world validation.** Can outside evaluators validate the system on external workloads with economically meaningful outcomes?

- **Independent external validation protocol (M618, `CPU_LIVE`).** An outside evaluator supplies a typed workload bundle, an independent SHA-256 oracle digest per workload, and an economic unit-cost model (`usdPerMillionOps`). The kit runs a blind cold-start versus Aethel Node sealed-memory comparison with full `C_construct` accounting and seals a deterministic receipt (`externalValidationReceiptSha256`). On the internal reference bundle of `10` workloads, `10/10` outputs matched the evaluator oracle digest; `C_construct` fell **`-14.28%`** (`106,373,793 → 91,183,349`); `N = 1` stayed honestly **`-3.30%` (`NOT_PROMOTED`)**; `N = 10` reached **`+812.96%` (`PROMOTED`)**. At the evaluator's `0.42` USD per million cost units, the `N = 10` full-cost projection is `$47.21` cold versus `$40.83` with sealed memory. That dollar figure is a protocol projection, not customer billing. **`8/8`** tampered or forged receipts were rejected. Internal reference benchmarks stay labeled `INTERNAL_REFERENCE_BENCHMARK`, and customer savings stay `UNMEASURED_UNTIL_CUSTOMER_RUN`.
- **Read-only Frontiers API (M619).** `GET /api/v1/orchestrator/material-z-frontiers` (`payloadSha256` `21ef7b50…` after the M623 live wiring, `Cache-Control: no-store`, `400` on invalid queries, `405` on mutations, `billingWritesEnabled: false`). Sections: `summary`, `l3`, `open-ended`, `validation`, `ledger`, `honesty`.
- **`/frontiers` Studio (M620).** A calm dark-studio card presents the three frontiers, the `N = 1` versus `N = 10` full-cost economics, and the separation between `INTERNAL_REFERENCE_BENCHMARK` and `UNMEASURED_UNTIL_CUSTOMER_RUN`, with a `Frontiers` link in the Compute Studio navigation.
- **Convergence gate and README (M621–M622).** M621 reports `CONVERGED_ZERO_DRIFT` after checking API-to-card parity and frontier freshness against the live M612, M616, M617, and M618 digests, with stale-placeholder and missing-digest probes rejected fail-closed. This README stated the scope through M622; M623 extends it with the live wiring.

- **Recursive meta-learning `L_2 → L_3` (M608–M612, `CPU_LIVE`).** `L_2` constructed `L_3` (`L3_MOMENT_CONDITIONED_SPECIALIST`) from sealed `L_2` telemetry, charging the full meta-construction cost `C_L3_construct = 149,551`, with `100%` SHA-256 oracle exactness and all `5` rejected candidates preserved. On held-out unseen families, `L_2` built by `L_3` cut episode cost **`-76.91%`** versus the catalog-order `L_2_baseline` (`27,938 → 6,452`). `N = 1` stayed honestly **`-458.39%` (`NOT_PROMOTED`)**; break-even is **`N*_L3 = 7`**; `N = 10` reached **`+23.38%` (`PROMOTED`)**. Against the stronger telemetry-frequency `L_2` (`10,028` per episode), `L_3` is honestly `NOT_PROMOTED` at `N = 10` and breaks even only at **`N = 42`**. Both bad candidates (`L_3_bad_regressed`, `L_3_bad_ood_overreach`) rolled back fail-closed to `L_2_baseline`, and `L_4` stopped at **`RECURSION_STOP_HONEST_BOUND`**. Gates: `12/12` overclaims, `8/8` recursion and free-lunch cheats, and `10/10` tamper probes rejected (M612 `FRONTIER_L3_RECURSIVE_META_VERIFIED`).
- **Open-ended domain transfer and primitive induction (M613–M617, `CPU_LIVE`).** `3/3` genuinely new environment pairs are cryptographically disjoint, with `0` manually authored domain primitives, plus an unstructured-noise control. **`3`** structural primitives (`DELTA_RUN_LENGTH_INVARIANCE`, `DOMINANCE_INTERVAL_PRUNING`, `MONOTONE_THRESHOLD_LOCALITY`) were induced from raw execution traces, `3/3` core environments oracle exact, and `3` spurious noise primitives rejected. Aggregate `C_induction + C_construct` fell **`-51.92%`** (`6,079,120 → 2,923,008`), break-even compressed **`N*` `5 → 3`**, `N = 1` stayed honestly **`-49.85%` (`NOT_PROMOTED`)**, and `N = 10` reached **`+235.62%` (`PROMOTED`)**. The noise control abstained while wasted exploration fell **`-98.42%`**. The sealed Frontiers Merkle ledger chains `M380 → M600` (`5346e447…`) `→ M616` with `frontiersMerkleRoot` **`afd80139…`** and **`16/16`** inclusion proofs verified; the M617 gate rejected `16/16` adversarial probes (`FRONTIER_OPEN_ENDED_TRANSFER_VERIFIED`).
- **Live Frontiers wiring (M623).** The read-only Frontiers API, the `/frontiers` Studio card, and this README now read the landed M612, M616, M617, and M618 results live instead of describing recursive `L_3` construction and open-ended primitive induction as unestablished on this surface. The caveats stay visible: `N = 1` is `NOT_PROMOTED` on all three frontiers, `L_3` is `NOT_PROMOTED` at `N = 10` against the stronger telemetry-frequency `L_2`, and independent external real-world validation remains `PROTOCOL_READY_AWAITING_INDEPENDENT_EXTERNAL_RUN`. No customer run has been ingested, and customer savings stay `UNMEASURED_UNTIL_CUSTOMER_RUN`.

### Durable Tenant-Isolated Experience Storage & Enterprise Runtime (M624–M638)

This sequence makes Aethel Node production-grade for enterprise use. Its first priority is release-blocking: verified experience must survive process and instance restarts and stay isolated per tenant. The commercial product stays defined as verified compute-cost reduction for Compute/Silicon buyers.

**Five priorities.**

1. **Production-grade Aethel Node.** Durable, tenant-isolated experience storage with zero `/tmp`.
2. **Autonomous Agent Runtime.** Agent features operate through the production runtime, not as isolated demonstrations.
3. **Multiscale Virtual Silicon.** Reference modeling that stays `SIMULATION_ONLY` and can never override a live CPU result.
4. **Independent Benchmarking.** Outside evaluators check results on their own workloads.
5. **Enterprise Runtime.** Governance, SLA guardrails, a read-only evidence API, and the `/enterprise` Studio.

**The immediate weakness.** The landed experience-store resolver (`src/core/experience-store.ts`) sends experience to `/tmp/aethel-hf-memory` on Vercel when `AETHEL_HF_MEMORY_ROOT` is unset. That location is writable but ephemeral per instance, and the root is not tenant-scoped. Experience that disappears between instances cannot compound, so durable tenant-isolated storage is release-blocking.

**Four proprietary advantages.**

| | Advantage | Engineering evidence | Customer outcome |
| --- | --- | --- | --- |
| **A** | Verified accumulated experience that compounds: sealed motifs and negative priors lower the construction cost of the next unseen workload | `VERIFIED_NOW` | `GATED_ON_CUSTOMER_RUN` |
| **B** | Five-term full-cost Value accounting, including construction and lookup cost | `VERIFIED_NOW` | `GATED_ON_CUSTOMER_RUN` |
| **C** | Independently replayable sealed evidence: SHA-256 receipts, Merkle lineage, and standalone replay | `VERIFIED_NOW` | `GATED_ON_CUSTOMER_RUN` |
| **D** | Recursive fail-closed improvement with preserved non-wins and rollback | `VERIFIED_NOW` | `GATED_ON_CUSTOMER_RUN` |

**Blackwell challenge strategy.** Shiyan competes on verified system Value per unit of full cost, not on peak chip throughput. The `B200`-class and `GB300 NVL72`-class reference envelopes are dimensionless abstract ratios, evaluated `SIMULATION_ONLY` (`liveHardwareMeasured: false`). They stay research-only until measured on `CPU_LIVE`. No claim of matching or exceeding Blackwell-class hardware is made, and no GPU numbers are fabricated.

**Enterprise Runtime surface (M634–M638).** This surface is self-contained: it reads only landed `main` and its own files, and it does not import the durable-storage or agent-runtime modules of the same sequence. It therefore reports durable tenant-isolated storage and the Autonomous Agent Runtime as `NOT_ESTABLISHED_ON_THIS_SURFACE`.

- **Enterprise governance and SLA guardrails (M634).** Six guardrails cover tenant identity, tenant isolation, durable storage for experience writes, append-only audit, disabled billing writes, and customer SLAs gated on a verified customer run. A deterministic policy decided `12` reference requests as expected (`4` allowed, `8` denied fail-closed), sealed by audit digest `0a5be7c9…`. The landed resolver observation confirms `/tmp` on Vercel by default. `10/10` SLA and overclaim probes were rejected. `billingWritesEnabled: false`.
- **Read-only Enterprise Runtime API (M635).** `GET /api/v1/orchestrator/enterprise-runtime` (`payloadSha256` `1da778a8…`, `Cache-Control: no-store`, `400` on invalid queries, `405` on mutations). Sections: `summary`, `storage`, `runtime`, `blackwell`, `benchmark`, `governance`, `honesty`.
- **`/enterprise` Studio (M636).** A calm executive dark-studio card presents the five priorities, the storage observation, governance decisions, the Blackwell challenge strategy, independent benchmarking (`INTERNAL_REFERENCE_BENCHMARK`, `N = 1` `NOT_PROMOTED`), advantages A–D with `VERIFIED_NOW` and `GATED_ON_CUSTOMER_RUN` pills, the standing rules, the competitive-advantage positioning, the persistence-through-optimization rule, and the strategic trajectory, with an `Enterprise` link in the Compute Studio navigation.
- **Convergence gate (M637).** `CONVERGED_ZERO_DRIFT`, with `10/10` adversarial cases rejected, `tsc` `0` errors, `lint` `0` errors, and `npm run build` PASS.

**Positioning: competitive advantage, not competitive conformity.** Aethel Node challenges incumbent definitions of computational advantage, including NVIDIA's, through computational efficiency, recursive optimization, autonomous workload adaptation, multiscale Virtual Silicon (`SIMULATION_ONLY`), full-system economics, and verified performance improvement. It does not compete by matching the incumbent's peak-throughput framing, and it makes no claim of live GPU comparison.

**Persistence through optimization.** `A_(n+1) = A_n + Δ_frontier`: every iteration must contribute new capability, improve existing capability, or remove a constraint on the trajectory. This sequence targets the ephemeral `/tmp` storage constraint as its release-blocking first step; the self-contained `/enterprise` surface adds enterprise governance and verification and does not claim that constraint removed.

**Strategic trajectory.** `Frontier → Autonomous → Computational advantage → Proprietary infrastructure → Enterprise scale`. Compute/Silicon remains the first vertical, not the architectural limit.

**Standing development and positioning rules.**

1. Every new frontier must improve the engine, its generalization, its verification, or its economic efficiency.
2. Every new simulation must have a defined path to physical execution or remain explicitly research-only.
3. Every agent feature must operate through the production runtime, not become another isolated demonstration.
4. No new verticals until Compute/Silicon has a mature, reusable operating core.
5. AGI/SCI research remains part of the underlying architecture and research trajectory, not the commercial product definition.

Customer savings stay `UNMEASURED_UNTIL_CUSTOMER_RUN`, customer SLAs stay `GATED_ON_CUSTOMER_RUN`, and sealed `ACV-2` / `AC-2` history is untouched (`ACV-2.7` `NOT MET`, `ACV-2.8` `MET`).

### Frontier Redefinition & Durable Autonomous Experience Infrastructure (M639–M644)

Building on `origin/main` (`c7b95cf4`), the `M639–M644` sequence operationalizes the frontier redefinition loop `A_{n+1} = A_n + Δ_frontier` along `Frontier → Autonomous → Computational advantage → Proprietary infrastructure → Enterprise scale`:

- **Durable Autonomous Experience Infrastructure (M639, open PR #664).** Wires `/api/flywheel`, `src/lib/huggingface.ts`, and `src/lib/hf-outcome-adapter.ts` onto the Neon-backed experience store with fail-closed `503 STORAGE_NOT_CONFIGURED` on Vercel (production and preview) when Neon is unconfigured, with zero edits to frozen `src/core/**`.
- **Frontier Delta Engine (M640).** Programmatically enforces `A_{n+1} = A_n + Δ_frontier` (requiring a new capability, improved capability, or removed constraint), the three standing development rules, Compute/Silicon first-vertical maturity discipline, and AGI/SCI as underlying architecture and research trajectory rather than the commercial product definition. `6/6` reference iterations accepted; `12/12` adversarial probes rejected fail-closed.
- **Full-System Economics & Competitive-Advantage Challenge (M641).** Challenges incumbent peak-throughput conformity with a **modelled** (`substrate: "MODELED"`, `evidenceClass: "MODELED"`, `liveHardwareMeasured: false`, `claimStatus: "UNPROVEN"`) recursive optimization amortization schedule from fixed reference parameters (`N = 1` `MODELED_BELOW_BREAKEVEN` at `-19.5%`, modeled break-even `N* = 2`, `N = 10` `MODELED_ABOVE_BREAKEVEN` at `+29.1%`, not hardware-measured and never unqualified `PROMOTED`) paired with `SIMULATION_ONLY` multiscale full-system Value `VerifiedUsefulComputation / (Compute + Memory + Network + Coordination + Overhead)` across `CELL (1.20x) → CLUSTER (1.32x) → GLOBAL (1.41x)` (`evidenceOnly: true`, `canOverrideCpuGate: false`, `liveHardwareMeasured: false`, `customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN"`). `12/12` hardware, savings, and free-lunch overclaim probes rejected.
- **Canonical Merkle Ledger (M642).** Seals M640, M641, durability posture, and substrate honesty into a 6-leaf binary Merkle ledger (`FRONTIER_REDEFINITION_LEDGER_SEALED`, root `d0481330…` — supersedes `f6f3b162…` after M665 relabeled M641 amortization from `CPU_LIVE`/`PROMOTED` to `MODELED`/`UNPROVEN`, `6/6` inclusion proofs verified, `6/6` tamper probes rejected).
- **Read-Only API & `/frontier-redefinition` Studio (M643).** `GET /api/v1/orchestrator/frontier-redefinition` (`payloadSha256` `e62f6e35…` — supersedes `c937a387…` after M665 label correction, `Cache-Control: no-store`, `400` on invalid queries, `405` on mutations; sections `summary`, `delta`, `economics`, `ledger`, `honesty`) and the calm executive `/frontier-redefinition` Studio linked from the Compute Studio navigation.
- **Convergence Gate (M644).** `CONVERGED_ZERO_DRIFT` across `M640–M643`, static banned-term compliance, Next.js 16 export rules, and `README.md` synchronization.

### Autonomous Heterogeneous Compute Intelligence (M645–M649)

Building on `origin/main` (`853c7643`), the `M645–M649` sequence strengthens the experimental and full-system instrumentation foundation for Compute/Silicon under full-cost accounting and fail-closed gates:

- **Five-Term `CPU_LIVE` Cost Instrumentation & Vercel Storage Guard (M645).** The canonical digest uses **modelled** reference-profile cost units across `6` workloads (`67.82%` mean non-compute cost share, `10.13` mean full-system Value). Those published figures are not hardware measurements. A separate live host probe records wall, CPU, and heap samples, but its Network/IPC term is JSON serialization time and its Coordination term is a dummy dispatch loop, not inter-process transfer or a real barrier. Also records `12/12` adversarial rejections of fabricated GPU/TPU telemetry, omitted cost terms, negative costs, and ephemeral `/tmp` paths. Hardens `src/lib/commercial-progression/http-handlers.ts` so Vercel requests without a non-`/tmp` store fail closed with `503 STORAGE_NOT_CONFIGURED` while preserving off-Vercel local behavior.
- **Hardware-Measured `CPU_LIVE` Residual Prediction & Online Calibration Loop (M646).** The published MAPE figures (`22.71%` to `1.14%`, `-94.97%` error reduction) and amortization (`N = 1` `NOT_PROMOTED` at `-22.43%`, break-even `N* = 2`, `N = 10` `PROMOTED` at `+27.51%`) are **modelled** from the M645 reference-profile costs. Construction `24.0` and lookup `0.85` are constants, not measured discovery cost. A separate live residual probe exists and is kept out of the canonical digest. Also verifies `3/3` fail-closed rollbacks and rejects `12/12` adversarial overclaim probes.
- **Heterogeneous Compute Topology & Canonical Merkle Ledger (M647).** Pairs modelled M645–M646 reference profiles (`evidenceClass: "MODELED"`, `liveHardwareMeasured: false`) with `SIMULATION_ONLY` multiscale heterogeneous profiles (`CELL 1.22x → CLUSTER 1.35x → GLOBAL 1.44x`, `evidenceOnly: true`, `canOverrideCpuGate: false`, `liveHardwareMeasured: false`, `gpuTpuStatus: "NOT_AVAILABLE"`, `customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN"`) sealed into a 6-leaf binary Merkle ledger (`HETEROGENEOUS_COMPUTE_LEDGER_SEALED`, root `45eecb2b…` — supersedes `47445c6b…` after M665 label correction, `6/6` inclusion proofs verified, `6/6` tamper probes rejected).
- **Read-Only API & `/heterogeneous-compute` Studio (M648).** `GET /api/v1/orchestrator/heterogeneous-compute` (`payloadSha256` `70b606f7…` — supersedes `9cae0631…`/`1622ebff…`/`a0070b9c…`, `Cache-Control: no-store`, `400` on invalid queries, `405` on mutations; sections `summary`, `instrumentation`, `residual`, `topology`, `ledger`, `honesty`) and the calm executive `/heterogeneous-compute` Studio linked from the Compute Studio navigation.
- **Convergence Gate (M649).** `CONVERGED_ZERO_DRIFT` across `M645–M648`, static banned-term compliance, Next.js 16 export rules, and `README.md` synchronization.

### Full-System Autonomous Optimization Core (M650–M654)

Consolidating directly into `src/lib/autonomous-heterogeneous-compute/` and the existing `/heterogeneous-compute` API and Studio (standing consolidation rule: refine one core stack without side-track directories, routes, or isolated demos), the `M650–M654` sequence integrates `M645–M649` into one closed-loop decision-and-execution optimization core:

- **Unified `CPU_LIVE` Decision-and-Execution Loop (M650).** The published `+30.96%` mean Value gain, `0.51%` mean residual error, and amortization (`N = 1` `NOT_PROMOTED` at `-15.06%`, break-even `N* = 2`, `N = 10` `PROMOTED` at `+18.29%`) are **modelled**. Candidate costs are the M645 baseline multiplied by constants (`0.94/0.62/0.65/0.86/0.95` and `0.96/0.8/0.72/0.54/0.66`). Construction `16.0` and selection overhead `0.85` are constants. The live probe times three GEMM implementations, then initially sets `oracleParityMatched: true` before a checksum comparison against the same-run baseline sum. That checksum is not an independent oracle. Sealed experience log (`dab46c0a…`), `3/3` rollbacks, and `12/12` adversarial probes remain as recorded.
- **Held-Out Generalization, Asset-Utility Compounding & Blackwell-Challenge Framing (M651).** The published `+54.60%` mean Value lift and `-69.78%` wasted exploration reduction are **modelled** from hardcoded cost tables, not from executing the named held-out workloads. Disjointness is by workload identifier, not by generated input hash. OOD controls abstain by hardcoded drift scores. The Blackwell-class comparison (`1.29x / 1.36x / 1.42x`) remains `SIMULATION_ONLY` (`evidenceOnly: true`, `canOverrideCpuGate: false`, `liveHardwareMeasured: false`, `GPU/TPU NOT_AVAILABLE`, `UNMEASURED_UNTIL_CUSTOMER_RUN`).
- **Consolidated 8-Leaf Merkle Ledger (M652).** Chains `M647`'s parent root (`45eecb2b…`) with `M650–M651` modelled experience and generalization proofs into `CONSOLIDATED_CORE_LEDGER_SEALED` (root `397285cd…` — supersedes `1faec97d…` after M665 label correction, `8/8` inclusion proofs verified, `8/8` tamper probes rejected).
- **In-Place API & Studio Consolidation (M653).** Extends `GET /api/v1/orchestrator/heterogeneous-compute` (`payloadSha256` `70b606f7…`, adding optional sections `coreLoop`, `generalization`, `consolidatedLedger` while preserving full backward compatibility) and updates `/heterogeneous-compute` in-place with zero new routes or nav tabs.
- **Convergence Gate (M654).** `CONVERGED_ZERO_DRIFT` across `M645–M653`, static banned-term compliance, Next.js 16 export rules, and `README.md` synchronization.

### Measured Computational Advantage (M655–M659)

This sequence executes candidate strategies and records five-term costs from the host. It does not derive those costs from multipliers. Earlier M645–M654 published gains remain labelled modelled.

- **Measured CPU execution (M655).** Each candidate and the frozen strong baseline run a distinct implementation on the same inputs in a fresh process. The GEMM baseline is OpenBLAS `0.3.26` `dgemm`, float64, one thread. Reference Netlib BLAS is not treated as the best available CPU baseline. Compute is process CPU time (ms). Memory is peak RSS (KiB). Network is `127.0.0.1` loopback transfer, labelled `LOOPBACK_IPC_NOT_CLUSTER_NETWORK`. Coordination is wait time at accept/recv/waitpid. Overhead is residual wall time plus parent spawn. Warm-up, `9` measured trials, medians, and bootstrap 95% confidence intervals are used. The pre-set noise rule is unchanged: a difference inside the `3%` floor, the MAD band, or overlapping intervals is `NOT_PROMOTED`. A second interleaved confirmation run must agree; disagreement is `INCONCLUSIVE`.
- **Unseen workloads and Material Z memory ablation (M656).** Policy and memory are hashed first. Only then is the held-out seed drawn with `crypto.randomInt`, and the receipt records that order. This run drew seed `528677024`. Tuning and held-out input identities are disjoint. Outputs are checked by an independent NumPy oracle. Three arms share device, inputs, candidate set, search budget `K=3`, verification, and statistics: OpenBLAS or the strong scan/reduce baseline; Shiyan cold start; Shiyan with measured Material Z memory. Existing M583/M595 snapshots were not linked. Memory is populated only from earlier measured tuning runs and charged for build, store, lookup, and the shared search budget.
- **NVIDIA GPU runner (M657).** `bash hw/nvidia-gpu-runner/run.sh` detects a real device or exits `NOT_AVAILABLE`. On a real card the runner executes three arms: cuBLAS baseline, cold-start search over `naive_sgemm` / `tiled_t8` / `tiled_t16` / `tiled_t32`, and the same catalog ranked by GPU-measured memory. On this development host no GPU was present, so all three GPU arms remain `NOT_AVAILABLE`. The importer refuses labelled fixtures as real evidence. Hashing shows integrity, not that the hardware was genuine. An owner-run receipt is not independent validation.
- **API, Studio, and checks (M658–M659).** `GET /api/v1/orchestrator/heterogeneous-compute?section=measuredAdvantage` and `/heterogeneous-compute` read the committed sealed receipt. Request handlers do not run benchmarks.

Measured CPU receipt host: Intel Xeon, 4 CPUs, Linux, OpenBLAS `0.3.26` one thread, `2026-12-29T12:57:11.420Z`. Receipt `4bf75a10…`. API payload `70b606f7…` (supersedes `a0070b9c…` after M665 label correction). No held-out arm beat its baseline under the pre-set noise and repeatability rules. Material Z memory **did not help** after its own cost was charged: memory N=1 total cost was higher than cold start on every held-out workload. Non-wins are retained.

| Held-out workload | Baseline median [95% CI] | Cold execution median [95% CI] | Memory execution median [95% CI] | Cold verdict | Memory verdict |
| --- | --- | --- | --- | --- | --- |
| `heldout-gemm-n375-seed528677024` | `openblas_dgemm` `43.17` [`42.42`, `48.16`] | `openblas_dgemm` `41.88` [`41.01`, `42.47`] | `openblas_dgemm` `43.28` [`42.39`, `46.85`] | `NOT_PROMOTED` | `NOT_PROMOTED` |
| `heldout-repeat-gemm-n144-r5-seed528677024` | `openblas_dgemm` `28.97` [`27.99`, `31.20`] | `openblas_dgemm` `28.27` [`27.93`, `31.42`] | `openblas_dgemm` `31.38` [`28.40`, `31.92`] | `NOT_PROMOTED` | `NOT_PROMOTED` |
| `heldout-loopback-n1677024-seed528677024` | `single_process_sum` `45.55` [`44.40`, `45.68`] | `single_process_sum` `48.52` [`47.29`, `54.12`] | `single_process_sum` `44.01` [`43.50`, `44.53`] | `NOT_PROMOTED` | `NOT_PROMOTED` |
| `heldout-scan-n3477024-seed528677024` | `sequential_scan` `135.98` [`134.17`, `140.44`] | `sequential_scan` `138.64` [`137.60`, `150.03`] | `sequential_scan` `140.85` [`134.98`, `142.46`] | `NOT_PROMOTED` | `NOT_PROMOTED` |

N=1 total cost charges search. Cold GEMM N=1 total was `412.50`. Memory N=1 totals were about `14689` because tuning/build cost is charged in full.

Reproduce: `npx tsx scripts/run-m655-measured-cpu.ts` writes a new receipt; checks verify seals and verdict rules rather than requiring bit-identical timings. GPU command: `bash hw/nvidia-gpu-runner/run.sh`. Minimum GPU requirements: Linux, NVIDIA GPU, `nvidia-smi`, CUDA toolkit with `nvcc` and cuBLAS, Python 3 with NumPy.

### Evidence Label Correction & Measured C Kernel Search (M665–M669)

**Measured results first (separate from modelled M641 and M645–M654 figures):**

- **Evidence label correction (M665).** Relabeled modelled figures at source: M641 amortization (`-19.5%` / `N*=2` / `+29.1%`) is now `substrate: "MODELED"`, `evidenceClass: "MODELED"`, `liveHardwareMeasured: false`, `claimStatus: "UNPROVEN"` (never unqualified `PROMOTED`); M645/M646/M650/M651 canonical manifests carry `evidenceClass: "MODELED"`, `liveHardwareMeasured: false`; M646 and M650 live host timing probes now use fixed pre-execution priors independent of measured actuals. Resealed roots preserve superseded history (`M642`: `f6f3b162… → d0481330…`, `M643`: `c937a387… → e62f6e35…`, `M647`: `47445c6b… → 45eecb2b…`, `M652`: `1faec97d… → 397285cd…`, `M648`: `a0070b9c… → 70b606f7…`).
- **Composable C kernel generator (M666).** Emits new C micro-kernels from a `122,880`-genome composable space (register blocking, K-unroll, loop order, B-packing, vector width, FMA, prefetch, pointer restrict, epilogue fusion) for batched small fixed-size GEMM and fused GEMM+bias+ReLU, compiles with `gcc 14.2.0`, detects host ISA (AVX-512F/FMA), and checks every kernel against an independent NumPy float64 oracle including edge cases.
- **Measured search & strongest baselines (M667–M668).** Policy hash `656287a3…` was frozen **before** drawing held-out seed `186972103`. Each workload compared evolutionary search (`12` evals) and equal-budget random search (`12` evals) against **LIBXSMM 1.17 JIT**, **OpenBLAS 0.3.29**, and fixed-size **plain C `-O3 -march=native`** on pinned core 0 (`taskset -c 0`, `1` thread, `3` warmup + `15` interleaved trials, primary + confirmation run, A/A noise check). Receipt `a6b099b6…`. **Outcome: `0/4 PROMOTED` (`NO_PROMOTED_ADVANTAGE_OVER_STRONGEST_BASELINE`)** — LIBXSMM 1.17 JIT was the strongest baseline on all `4` held-out shapes; evolutionary search beat equal-budget random search on `2/4` shapes (`18x12x20` and `16x16x21`, where it also beat OpenBLAS and plain C and matched LIBXSMM within `+0.98%`, inside the `3%` noise floor → `NOT_PROMOTED`); A/A false positives `0/4`; full-cost break-even `NEVER` on all `4` workloads.
- **In-place API, Studio & convergence (M669).** Surfaced in existing `GET /api/v1/orchestrator/heterogeneous-compute?section=measuredKernelSearch` (`payloadSha256` `70b606f7…`) and `/heterogeneous-compute` with zero new routes or nav tabs. SHA-256 hashes prove receipt integrity after sealing, not independent external validation.

| Held-out workload | Strongest baseline [95% CI] | Evolutionary [95% CI] | Random ctrl [95% CI] | Verdict (Evo vs Base) | Evo vs Rand | Full cost / Break-even |
| --- | --- | --- | --- | --- | --- | --- |
| `heldout-batched-gemm-7x7x5-seed186972103` | `libxsmm_jit` `0.629ms` [`0.613`, `0.643`] | `1.052ms` [`1.008`, `1.118`] | `1.016ms` [`0.960`, `1.129`] | `NOT_PROMOTED` (`-67.16%`) | `NOT_PROMOTED` | `4696.8ms` / `NEVER` |
| `heldout-batched-gemm-18x12x20-seed186972103` | `libxsmm_jit` `0.953ms` [`0.942`, `0.964`] | `1.388ms` [`1.382`, `1.428`] | `2.110ms` [`2.096`, `2.129`] | `NOT_PROMOTED` (`-45.65%`) | `PROMOTED` (`+34.24%`) | `6850.8ms` / `NEVER` |
| `heldout-fused-gemm-relu-5x5x9-seed186972103` | `libxsmm_jit` `0.645ms` [`0.637`, `0.686`] | `0.962ms` [`0.933`, `0.991`] | `0.755ms` [`0.748`, `0.774`] | `NOT_PROMOTED` (`-49.21%`) | `NOT_PROMOTED` | `4385.7ms` / `NEVER` |
| `heldout-fused-gemm-relu-16x16x21-seed186972103` | `libxsmm_jit` `1.345ms` [`1.325`, `1.375`] | `1.332ms` [`1.327`, `1.382`] | `1.880ms` [`1.861`, `1.892`] | `NOT_PROMOTED` (`+0.98%`, <3% floor) | `PROMOTED` (`+29.16%`) | `7350.4ms` / `NEVER` |

Evolutionary search beat equal-budget random search on `2/4` workloads (`+34.24%` on `18x12x20`, `+29.16%` on `16x16x21`) and lost to random on the other `2/4` (`-3.55%` on `7x7x5`, `-27.40%` on `5x5x9`).

**Discrepancy disclosure (`7x7x5`):** On `heldout-batched-gemm-7x7x5-seed186972103`, the evolutionary winner's search median was `0.629ms` vs held-out primary `1.052ms` (random `0.642ms` vs `1.016ms`). That slowdown did not reproduce in the immediate confirmation run (`evo 0.673ms`, `rand 0.637ms`, `libxsmm 0.616ms`) or in three separate non-held-out repeats (`libxsmm 0.591–0.613ms`, `evo 0.649–0.682ms`, `rand 0.615–0.637ms`). The cause is **not established**: transient host contention is one possibility, though during the interleaved primary sweep `libxsmm_jit` (`0.629ms`) and the A/A arm stayed near normal while the generated kernels slowed to `~1.0ms`. The anomaly inflated the primary loss margin (`-67.16%` primary vs `-9.31%` confirmation); `libxsmm_jit` was still faster than both search arms in the confirmation run and in all three repeats. The sealed M668 receipt and its verdicts are unchanged.

Rerun command (not run in CI): `npx tsx scripts/run-m668-heldout-kernel-search.ts`.

Customer savings remain `UNMEASURED_UNTIL_CUSTOMER_RUN`. `billingWritesEnabled: false`, `autoBillingAllowed: false`, `autoMergeAllowed: false`.

### CPU LLM-inference advantage (M660–M664)

> **Correction:** The historic M661 `PROMOTED` result vs Optuna is **withdrawn**. Non-held-out runs on an 8-CPU Linux Xeon host (note: the M660 receipt host had 4 CPUs, so this is not a same-machine reproduction) showed that multi-threaded CPU execution (`threads=4`) produces nondeterministic float reductions at near-tie logits even at `--temp 0 --seed 1`; combined with positional word-match `min()`/stability gating applied only to `kv != "f16"` (while `f16` passed even at `0.25` agreement), this rejected Optuna's lowest-cost candidate (`t4_b32_ub16_q8_mmap_q4`, `921.25`) that passed for expert and Shiyan. Furthermore, `compositeCost = wallMs + peakRssMiB` mixes milliseconds and MiB: held-out wall medians (`590–611 ms`) overlap across all arms and generation speed shows no gain over defaults, so apparent ~10% gains vs defaults are **memory-only** (`283,000` vs `386,528 KiB`), not speed. The sealed receipt (`fcfd9199…`) is retained unchanged as the historical record.

This sequence asks whether Shiyan can find a cheaper llama.cpp CPU setup than a documented expert procedure or Optuna after search cost is counted, and whether Material Z memory makes later related jobs cheaper. No advantage is an acceptable result. llama.cpp is pinned at tag `b13735` commit `fd36a77cf9f29abaabf0ab43dbd0667110077e15`. Models are Apache-2.0 GGUF files fetched with SHA-256 pins. Weights and binaries are not committed.

- **Protocol, quality, and noise floor (M660).** Quality rules were frozen before the scored run. Comparison stays inside the same weight quantization. A KV-cache type other than f16 must keep token agreement `0.80` on every trial against the same-quant f16 reference, and generations must be stable. The noise floor is `max(3%, A/A spread)` and is set before arm comparison. Held-out prompts and job orders are drawn only after policy and quality hashes.
- **Tuning advantage (M661).** Equal real-run budgets compare a documented expert procedure, random search, Optuna, Shiyan with virtual-chip guidance off, and Shiyan with virtual-chip guidance on. Defaults are reported and are not the main baseline. Virtual-chip scores are `SIMULATION_ONLY` proposals and never enter measurements or Material Z memory.
- **Learning curve (M662).** Ordered related jobs run with no memory, Material Z memory, scrambled Material Z memory, and Optuna warm-started on the same past results. Lookup and update costs are charged. Compounding requires growing savings, beating the scrambled control and the warm-started tuner, and transfer to an unseen model. Machine transfer is untested on this single host. A flat curve is no compounding. Misses are charged as budget `K+1`.
- **API, Studio, and checks (M663–M664).** `GET /api/v1/orchestrator/heterogeneous-compute?section=llmInferenceAdvantage` and `/heterogeneous-compute` read the committed sealed receipt. Request handlers do not run benchmarks. CI checks seals and invariants and does not depend on winning.

Measured host: Intel Xeon, 4 CPUs, Linux, `2026-12-29T13:43:28Z`. Energy counters were unavailable. Receipt `fcfd9199…`. API payload `70b606f7…`. Held-out seed `933243411` after freeze. Held-out prompt: `List three prime numbers greater than 10.` Noise floor `3%`. A/A medians `960.90` [`953.29`, `969.84`] and `973.51` [`961.24`, `998.82`].

| Arm | Selected setup | Held-out cost median [95% CI] | Tok/s | Peak RSS KiB | Search ms | N=1 total | Vs expert |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Defaults, report only | `llama_defaults_q4` | `967.48` [`961.47`, `993.04`] | `234.2` | `386528` | `0` | `967.5` | report only |
| Expert tuned | `t4_b32_ub16_q8_mmap_q4` | `905.58` [`869.35`, `913.70`] | `214.4` | `301960` | `20293` | `21198.3` | baseline |
| Random search | `t2_b64_ub16_q8_nommap_q8` | `927.31` [`909.75`, `966.60`] | `212.9` | `333776` | `21718` | `22645.7` | `NOT_PROMOTED` |
| Optuna | `t4_b32_ub32_f16_mmap_q4` | `974.34` [`951.69`, `1005.14`] | `227.2` | `386340` | `20470` | `21444.2` | `NOT_PROMOTED` |
| Shiyan, chip off | `t4_b64_ub32_q8_nommap_q4` | `871.49` [`863.59`, `903.94`] | `224.5` | `283000` | `21026` | `21897.2` | `NOT_PROMOTED` |
| Shiyan, chip on | `t4_b32_ub16_q8_mmap_q4` | `892.44` [`869.92`, `912.80`] | `235.7` | `301924` | `18762` | `19654.2` | `NOT_PROMOTED` |

Shiyan did **not** beat the expert setup: both Shiyan arms were `NOT_PROMOTED` against expert on held-out execution cost because the intervals overlap the `3%` floor. The historic receipt marked both Shiyan arms `PROMOTED` against Optuna on held-out execution cost, **which is withdrawn above due to the unstable quality check**; and neither beat expert or Optuna on N=1 total cost for both arms together. The virtual chip did **not** reduce real runs and is not recommended. Test 2 mean runs to target, with misses charged as `K+1`: no memory `2.87`, Material Z `3.67`, scrambled `3.93`, Optuna warm-start `3.33`. Material Z did not compound. Transfer to unseen Qwen2.5-0.5B lowered search cost on that one job (`2788.06` → `2488.35`) and is not compounding. Non-wins are retained. `1258` real runs.

Reproduce: `bash hw/llama-cpu-inference-runner/run.sh`. Checks verify seals and rules rather than requiring bit-identical timings.

Customer savings remain `UNMEASURED_UNTIL_CUSTOMER_RUN`. `billingWritesEnabled: false`, `autoBillingAllowed: false`, `autoMergeAllowed: false`.

---

## The buyer journey: Assessment → Proof Pilot → Acceptance Gate → Commercial License

Shiyan is designed so a buyer decides on evidence from their own workload, not on a vendor benchmark.

| Stage | What the buyer gets | Gate |
| --- | --- | --- |
| **1. Assessment** | A scoped workload and its correctness requirements are admitted and characterized. Start at [the live product](https://shiyan-dap.vercel.app) or the [assessment surface](https://shiyan-dap.vercel.app/assess). | Ready for intake |
| **2. Proof Pilot** | Candidate strategies run on the live `CPU_LIVE` substrate (Workspace A → Workbench B). Results are checked by the independent oracle, charged for full system cost including construction and lookup cost, and sealed. Review them on [`/workbench/proof`](https://shiyan-dap.vercel.app/workbench/proof). Virtual Silicon evidence may appear only as added, clearly labeled `SIMULATION_ONLY` evidence. | Ready, with evidence boundary |
| **3. Acceptance Gate** | The customer reviews the proof against the agreed criterion on [`/workbench/acceptance`](https://shiyan-dap.vercel.app/workbench/acceptance). | `GATED_ON_CUSTOMER_RUN` |
| **4. Commercial License** | Conversion proceeds only with human commercial approval, under the terms of a pilot or license. See [`/workbench/pilot`](https://shiyan-dap.vercel.app/workbench/pilot) and [`/workbench/offer`](https://shiyan-dap.vercel.app/workbench/offer). Accepted, verified results return to Workspace A and compound as experience for the next workload. | `GATED_ON_CUSTOMER_RUN` |

**Core acceptance criterion:** demonstrate repeatable, independently verified net compute improvement on the customer's own real workload before any paid conversion.

---

## Bootstrap → Pre-Seed commercial trajectory

**Bootstrap** is what is verified now on `main`: a consolidated, self-contained, independently checkable technology asset. **Pre-Seed** is the next commercial gate: the first independently verified net compute improvement on a customer's own real workload. Engineering progress through bootstrap does not depend on customer acquisition.

| Evidence | State |
| --- | --- |
| Aethel Node asset consolidation, standalone outside evaluator, `CPU_LIVE` compounding proofs | `VERIFIED_NOW` |
| Virtual Silicon Foundry reference modeling | `VERIFIED_NOW` (`SIMULATION_ONLY`) |
| Merkle lineage `M380 → M523`, extended by the successor, multi-generation, and Material `Z` sealed ledgers | `VERIFIED_NOW` |
| Successor machine, multi-generation transfer, Material `Z` structural memory, and E3 cross-domain transfer on deterministic internal suites | `VERIFIED_NOW` (engineering evidence, not customer results) |
| Independent external validation protocol for outside evaluators | `VERIFIED_NOW` (protocol ready; no external customer run ingested) |
| Recursive meta-learning `L_2 → L_3` and open-ended primitive induction on deterministic internal suites | `VERIFIED_NOW` (engineering evidence, not customer results; `N = 1` `NOT_PROMOTED`) |
| Enterprise governance, SLA guardrails, read-only Enterprise Runtime API, and `/enterprise` Studio | `VERIFIED_NOW` (governance contract; `billingWritesEnabled: false`) |
| Durable tenant-isolated experience storage with zero `/tmp` | Release-blocking; `NOT_ESTABLISHED` on the self-contained `/enterprise` surface |
| First independently verified net compute improvement on a customer workload | `GATED_ON_CUSTOMER_RUN` |
| Stage-1 paid conversion | `GATED_ON_CUSTOMER_RUN` |
| Physical chip, GPU/TPU live execution, physical board | `NOT_ESTABLISHED` |

**Stage-1 IP and licensing foundation.** The M471 and M538 Stage 1 Compute/Silicon licensing foundation inventories the proprietary assets (core protocol, five-term Value engine, equivalent-linear calibrator, Merkle verifier, recursive Foundry loop), each bound to the SHA-256 of its source. It is read-only (`billingWritesEnabled: false`), and conversion requires a verified customer run and human commercial approval (`autoBillingAllowed: false`, `autoMergeAllowed: false`).

---

## Strategic and acquisition opportunity (gate-controlled)

Aethel Node is packaged as a **self-contained, cryptographically auditable technology asset** designed for **independent technical diligence, including agent-led or automated buyer and acquirer evaluation**:

- **Standalone outside-repository evaluator.** `packages/aethel-experience-evaluator/` (M490) can be packed, unpacked into an isolated directory, and run on caller-supplied raw payloads without our environment.
- **Deterministic sealed Merkle ledgers.** Portable SHA-256 receipts, the Foundry lineage (`ddf4a79d…`), and the successor, multi-generation, Material `Z` (`2abf188f…`), and E3 (`5346e447…`) ledgers, plus the M618 external validation receipt, can be recomputed and replayed by a third party, with tamper probes rejected fail-closed.
- **Read-only Studio APIs.** Deterministic `payloadSha256` digests let a reviewer or diligence agent fetch and compare evidence without write access.

This opportunity is **gated on demonstrated technical and commercial value**. Today **`Acquisition gate LOCKED (0 of 5)`**, `customerSavingsStatus: UNMEASURED_UNTIL_CUSTOMER_RUN`, and any commercial or strategic step requires human founder and commercial approval. This README makes no claim of active deals, offers, or achieved customer savings.

---

## Competitive positioning: system Value, not peak chip throughput alone

| | Pure physical-compute upgrades | Shiyan DAP / Aethel Node |
| --- | --- | --- |
| **What is optimized** | Peak throughput of the chip | All five cost terms: compute, memory, network, coordination, and overhead |
| **Where efficiency comes from** | New hardware generations and capacity | Execution strategy chosen for the workload's measured constraints, verified on the live substrate |
| **How claims are supported** | Vendor benchmarks | Independent SHA-256 replay oracle, full construction-cost accounting, and sealed, tamper-evident lineage |
| **What compounds over time** | Installed hardware | Sealed verified motifs and negative priors that lower the construction cost of the next unseen workload |
| **Relationship to hardware** | Replaces or adds capacity | Vendor-neutral; complements existing CPU capacity with no fabrication or capital-equipment lock-in |

- **Full construction-cost honesty.** Build, search, and lookup overhead are charged upfront, and a successor is never promoted when net Value is not positive.
- **Compounding transfer to unseen workloads.** Sealed experience lowered unseen construction cost by about half across generations on controlled `CPU_LIVE` suites.
- **Fail-closed honesty as defensibility.** Unverified results receive no credit, simulation can never override a live CPU result (`canOverrideCpuGate: false`), and every non-win stays visible as `NOT_PROMOTED`.

---

## Current live surfaces and read-only Studio APIs

Surfaces below are landed on `origin/main` `b2604d14`, except `/frontiers`, which is added by the Post-L_2 Frontiers sequence.

| Surface | Purpose |
| --- | --- |
| [`/`](https://shiyan-dap.vercel.app) | Compute/Silicon front page and commercial entry |
| [`/launch`](https://shiyan-dap.vercel.app/launch) | Commercial Launch Studio: four-stage value flow, verified value position, honest boundaries |
| [`/asset`](https://shiyan-dap.vercel.app/asset) | Consolidated Aethel Node Asset Studio |
| [`/eval`](https://shiyan-dap.vercel.app/eval) | Portable accumulated-experience evaluation with SHA-256 receipt verification |
| [`/evaluate`](https://shiyan-dap.vercel.app/evaluate) | Pilot Evaluation Studio: self-contained `CPU_LIVE` evaluation, honest out-of-range disclosure |
| [`/foundry`](https://shiyan-dap.vercel.app/foundry) | Virtual Silicon Foundry Studio (`SIMULATION_ONLY` reference modeling) |
| [`/pre-seed`](https://shiyan-dap.vercel.app/pre-seed) | Bootstrap → Pre-Seed Studio: `VERIFIED_NOW` vs `GATED_ON_CUSTOMER_RUN` trajectory |
| [`/successor`](https://shiyan-dap.vercel.app/successor) | Autonomous Successor Machine Proof: `M_0 → M_1`, full construction cost, sealed ledger replay |
| [`/convergence`](https://shiyan-dap.vercel.app/convergence) | Multi-generation unseen-workload convergence and transfer ledger |
| [`/material-z`](https://shiyan-dap.vercel.app/material-z) | Computational Material `Z`: `X / Y / Z` constitutive view, structural memory, sealed ledger |
| [`/e3-intelligence`](https://shiyan-dap.vercel.app/e3-intelligence) | Material `Z` E3: cross-domain transfer, strategy discovery, endogenous learner `L_0 → L_1 → L_2` |
| [`/frontiers`](https://shiyan-dap.vercel.app/frontiers) | Post-L_2 Frontiers: recursive meta-learning, open-ended primitive induction, independent external validation protocol |
| [`/workbench`](https://shiyan-dap.vercel.app/workbench) | Compute Studio with the four-stage commercial flow |

Read-only Studio APIs (all `GET`-only, `Cache-Control: no-store`, `400` on invalid queries and `405` on mutations, deterministic `payloadSha256`):

- [`/api/v1/orchestrator/commercial-launch-dossier`](https://shiyan-dap.vercel.app/api/v1/orchestrator/commercial-launch-dossier) (M457)
- [`/api/v1/orchestrator/aethel-asset`](https://shiyan-dap.vercel.app/api/v1/orchestrator/aethel-asset) (M482)
- [`/api/v1/orchestrator/pilot-evaluation-kit`](https://shiyan-dap.vercel.app/api/v1/orchestrator/pilot-evaluation-kit) (M500)
- [`/api/v1/orchestrator/launch-telemetry`](https://shiyan-dap.vercel.app/api/v1/orchestrator/launch-telemetry) (M505)
- [`/api/v1/orchestrator/virtual-silicon-foundry`](https://shiyan-dap.vercel.app/api/v1/orchestrator/virtual-silicon-foundry) (M525)
- [`/api/v1/orchestrator/bootstrap-preseed`](https://shiyan-dap.vercel.app/api/v1/orchestrator/bootstrap-preseed) (M540)
- [`/api/v1/orchestrator/successor-machine-proof`](https://shiyan-dap.vercel.app/api/v1/orchestrator/successor-machine-proof) (M556)
- [`/api/v1/orchestrator/multigen-successor`](https://shiyan-dap.vercel.app/api/v1/orchestrator/multigen-successor) (M572)
- [`/api/v1/orchestrator/material-z`](https://shiyan-dap.vercel.app/api/v1/orchestrator/material-z) (M587)
- [`/api/v1/orchestrator/material-z-e3`](https://shiyan-dap.vercel.app/api/v1/orchestrator/material-z-e3) (M603)
- [`/api/v1/orchestrator/material-z-frontiers`](https://shiyan-dap.vercel.app/api/v1/orchestrator/material-z-frontiers) (M619)

---

## Evidence boundaries

We would rather state plainly where the platform stands than overstate it.

| Boundary | Current status |
| --- | --- |
| Live customer execution substrate | `CPU_LIVE` is the sole live substrate (Node `worker_threads` + `Atomics`) |
| GPU / TPU | `NOT_AVAILABLE` |
| Virtual Silicon Foundry and Material `Z` Profile B modeling | Strictly `SIMULATION_ONLY` (`evidenceOnly: true`, `canOverrideCpuGate: false`); added evidence only |
| Computational Material `Z` | Computational constitutive model only; no physical-material or chip claim |
| 4D-SCP | `STUB_ONLY` |
| Physical chip | `NOT_ESTABLISHED` |
| Acquisition gate | `LOCKED (0 of 5)` |
| Customer savings | `UNMEASURED_UNTIL_CUSTOMER_RUN` |
| Physical board | `"needs real board"` |

**Preserved non-wins.** Out-of-range extrapolation (M449 `0.3109`, M479 `0.3028`, M492 `0.3025`) stays `NOT_PROMOTED`. Single-run successor results (`N = 1`) stay `NOT_PROMOTED` once construction cost is charged. OOD controls keep their baselines and stay `NOT_PROMOTED`. The `1/39` tangent step rolled back by the `CPU_LIVE` verifier (M436) is preserved as learning evidence.

Internal verification-gate measurements in this repository are controlled engineering evidence. They are not customer results, not a guarantee of customer savings, and not a physical-hardware benchmark.

```text
CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".
```

---

## Start with a scoped assessment

**For compute and infrastructure teams.** Bring one real workload and the outcome you care about. We scope an assessment, run it through verified `CPU_LIVE` execution, and hand you a sealed proof pack you can audit before deciding on a pilot or license.

**For agent-ecosystem partners and diligence reviewers.** Submit distributed workloads through the agent intake path, or evaluate the asset independently through the standalone evaluator, sealed ledgers, and read-only Studio APIs, with every boundary above kept intact.

- Explore the live product: [https://shiyan-dap.vercel.app](https://shiyan-dap.vercel.app)
- See the commercial launch flow: [`/launch`](https://shiyan-dap.vercel.app/launch)
- Review the Bootstrap → Pre-Seed trajectory: [`/pre-seed`](https://shiyan-dap.vercel.app/pre-seed)
- Inspect the successor and convergence proofs: [`/successor`](https://shiyan-dap.vercel.app/successor) · [`/convergence`](https://shiyan-dap.vercel.app/convergence)
- Inspect Computational Material `Z`: [`/material-z`](https://shiyan-dap.vercel.app/material-z)
- Inspect E3 intelligence and the post-L_2 frontiers: [`/e3-intelligence`](https://shiyan-dap.vercel.app/e3-intelligence) · [`/frontiers`](https://shiyan-dap.vercel.app/frontiers)
- Open the Compute Studio: [https://shiyan-dap.vercel.app/workbench](https://shiyan-dap.vercel.app/workbench)

Commercial use, pilots, and licensing are governed by [LICENSE](LICENSE).

---

## Technical reference and developer quickstart

### Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:3000. For a production check, run `npm run lint`, `npm run typecheck`, and `npm run build`.

### Reproduce the latest evidence

| Sequence | Milestone | Check |
| --- | --- | --- |
| Equivalent-linear calibration | M434 three-way accuracy benchmark | `npx tsx scripts/check-m434-three-way-accuracy-benchmark.ts` |
| Aethel Node asset | M478 4-way compounding proof | `npx tsx scripts/check-m478-four-way-compounding.ts` |
| Standalone evaluator | M490 standalone outside-repository evaluator | `npx tsx scripts/check-m490-standalone-portable-evaluator.ts` |
| Virtual Silicon Foundry | M523 Foundry Merkle lineage | `npx tsx scripts/check-m523-foundry-merkle.ts` |
| Virtual Silicon Foundry | M530 Foundry convergence gate | `npx tsx scripts/check-m530-foundry-convergence.ts` |
| First-vertical hardening | M531 Merkle continuity audit | `npx tsx scripts/check-m531-first-vertical-integrity-audit.ts` |
| Bootstrap → Pre-Seed | M540 Bootstrap → Pre-Seed API | `npx tsx scripts/check-m540-bootstrap-preseed-api.ts` |
| Bootstrap → Pre-Seed | M545 `/pre-seed` convergence gate | `npx tsx scripts/check-m545-preseed-convergence-gate.ts` |
| Successor machine proof | M550 `M_1` execution, oracle, and Successor Advantage | `npx tsx scripts/check-m550-m1-execution-and-oracle.ts` |
| Successor machine proof | M553 independent replay verifier | `npx tsx scripts/check-m553-independent-replay-verifier.ts` |
| Successor machine proof | M561 successor convergence gate | `npx tsx scripts/check-m561-successor-convergence-gate.ts` |
| Multi-generation convergence | M565 Gen-3 compositional successor | `npx tsx scripts/check-m565-gen3-compositional-successor.ts` |
| Multi-generation convergence | M566 OOD non-win preservation audit | `npx tsx scripts/check-m566-ood-nonwin-preservation-audit.ts` |
| Multi-generation convergence | M577 multi-generation convergence gate | `npx tsx scripts/check-m577-multigen-convergence-gate.ts` |
| Computational Material `Z` | M579 `CPU_LIVE` tangent stiffness tensor | `npx tsx scripts/check-m579-tangent-stiffness-tensor.ts` |
| Computational Material `Z` | M583 structural-memory work-hardening | `npx tsx scripts/check-m583-structural-memory.ts` |
| Computational Material `Z` | M585 Material `Z` replay verifier | `npx tsx scripts/check-m585-material-z-replay.ts` |
| Computational Material `Z` | M592 Material `Z` convergence gate | `npx tsx scripts/check-m592-material-z-convergence-gate.ts` |
| Material `Z` E3 | M595 cross-domain memory transfer | `npx tsx scripts/check-m595-cross-domain-memory-transfer.ts` |
| Material `Z` E3 | M596 autonomous strategy discovery | `npx tsx scripts/check-m596-autonomous-strategy-discovery.ts` |
| Material `Z` E3 | M598 endogenous learning architecture | `npx tsx scripts/check-m598-endogenous-learning-architecture.ts` |
| Material `Z` E3 | M600 sealed E3 Merkle ledger | `npx tsx scripts/check-m600-e3-sealed-merkle-ledger.ts` |
| Material `Z` E3 | M607 E3 convergence gate | `npx tsx scripts/check-m607-e3-convergence-gate.ts` |
| Post-L_2 Frontiers | M618 independent external validation kit | `npx tsx scripts/check-m618-independent-external-validation-kit.ts` |
| Post-L_2 Frontiers | M619 Frontiers API | `npx tsx scripts/check-m619-frontiers-api.ts` |
| Post-L_2 Frontiers | M620 `/frontiers` Studio | `npx tsx scripts/check-m620-frontiers-studio.ts` |
| Post-L_2 Frontiers | M621 Frontiers convergence gate | `npx tsx scripts/check-m621-frontiers-convergence-gate.ts` |
| Post-L_2 Frontiers | M623 live Frontiers wiring | `npx tsx scripts/check-m623-frontiers-live-wiring.ts` |
| Enterprise Runtime | M634 enterprise governance and SLA guardrails | `npx tsx scripts/check-m634-enterprise-governance-sla.ts` |
| Enterprise Runtime | M635 Enterprise Runtime API | `npx tsx scripts/check-m635-enterprise-runtime-api.ts` |
| Enterprise Runtime | M636 `/enterprise` Studio | `npx tsx scripts/check-m636-enterprise-studio.ts` |
| Enterprise Runtime | M637 Enterprise Runtime convergence gate | `npx tsx scripts/check-m637-enterprise-convergence-gate.ts` |
| Frontier Redefinition | M640 Frontier Delta Engine & standing rules | `npx tsx scripts/check-m640-frontier-delta-engine.ts` |
| Frontier Redefinition | M641 Full-System Economics Challenge | `npx tsx scripts/check-m641-full-system-economics-challenge.ts` |
| Frontier Redefinition | M642 Frontier Redefinition Merkle ledger | `npx tsx scripts/check-m642-frontier-redefinition-ledger.ts` |
| Frontier Redefinition | M643 Frontier Redefinition API & `/frontier-redefinition` Studio | `npx tsx scripts/check-m643-frontier-redefinition-api-ui.ts` |
| Frontier Redefinition | M644 Frontier Redefinition convergence gate | `npx tsx scripts/check-m644-frontier-redefinition-convergence.ts` |
| Measured advantage | M655 measured CPU execution | `npx tsx scripts/check-m655-measured-cpu-execution.ts` |
| Measured advantage | M656 unseen memory ablation | `npx tsx scripts/check-m656-unseen-memory-ablation.ts` |
| Measured advantage | M657 NVIDIA GPU receipt importer | `npx tsx scripts/check-m657-nvidia-gpu-receipt.ts` |
| Measured advantage | M658 measured advantage API and Studio | `npx tsx scripts/check-m658-measured-advantage-api-ui.ts` |
| Measured advantage | M659 measured advantage convergence | `npx tsx scripts/check-m659-measured-advantage-convergence.ts` |
| LLM inference advantage | M660 LLM inference protocol | `npx tsx scripts/check-m660-llm-inference-protocol.ts` |
| LLM inference advantage | M661 LLM tuning advantage | `npx tsx scripts/check-m661-llm-tuning-advantage.ts` |
| LLM inference advantage | M662 LLM learning curve | `npx tsx scripts/check-m662-llm-learning-curve.ts` |
| LLM inference advantage | M663 LLM inference API and Studio | `npx tsx scripts/check-m663-llm-inference-api-ui.ts` |
| LLM inference advantage | M664 LLM inference convergence | `npx tsx scripts/check-m664-llm-inference-convergence.ts` |

Every milestone check lives in [`scripts/`](scripts/), and earlier foundations are documented in [`docs/`](docs/).

---

## Licensing

The source code in this repository is Source-Available for Inspection and Non-Commercial Evaluation.

Prospective enterprise customers, hardware partners, and investors are welcome to inspect the codebase, run the local verification scripts, and evaluate the architecture.

Production deployment, commercial integration, and IP licensing of the Aethel Node engine require a paid pilot agreement or commercial license. To initiate a 30-day Proof-to-Pilot or request an enterprise evaluation license, contact https://github.com/ecmccready or visit /workbench/pilot.


# Shiyan DAP — Powered by Aethel Node

**More verified useful computation from every unit of system cost.**

**Shiyan DAP** is a verifiable compute-optimization and distributed-execution control plane for enterprise compute buyers, silicon and infrastructure teams, and agent-ecosystem partners. It is built to solve the **compute cost problem**: getting more correct, independently checked work out of the full cost a workload actually incurs.

Behind it is **Aethel Node**, our proprietary, recursively improving engine for execution, verification, and computational-geometry optimization. Every claim Shiyan makes is anchored to one measurable commercial metric:

$$
\text{Value} = \frac{\text{Verified useful computation}}{\text{Compute} + \text{Memory} + \text{Network} + \text{Coordination} + \text{Overhead}}
$$

**Why this matters alongside raw hardware.** Faster chips raise peak throughput, but a real distributed workload also pays for moving data through memory, exchanging it across the network, waiting at barriers, and starting and coordinating workers. Those costs sit between the workload and the hardware, and they are where much of a compute budget quietly goes. Shiyan measures all five cost terms together, credits only work that an independent check confirms, and turns each verified run into a reusable execution strategy. The result is a software path to efficiency that complements hardware investment rather than waiting on it.

**Commercial launch position (through M530 on `origin/main` `39228a1e`).** Shiyan is positioned as a **vendor-neutral, verification-first optimization plane** for the Compute/Silicon first vertical. The Aethel Node technology asset (core architecture and protocol, verification, five-term Value accounting, verified playbooks, benchmarks, and a read-only licensing specification) is consolidated behind calm commercial surfaces and read-only Studio APIs. M488 adds a fail-closed accumulated-experience `CPU_LIVE` advantage proof. M489 turns that proof into a portable outside-evaluator product at [`/eval`](https://shiyan-dap.vercel.app/eval). M490, landed on `main` (PR [#511](https://github.com/ecmccready/shiyan-dap/pull/511)), packages a genuinely standalone evaluator that runs outside the repository. M491–M510 add generalization and out-of-distribution closure with honest abstention and fallback to direct `CPU_LIVE` measurement on `EXTRAPOLATED_OUT_OF_RANGE`, the Pilot Evaluation Kit, horizontal telemetry and governance, and the [`/evaluate`](https://shiyan-dap.vercel.app/evaluate) Studio. M511–M530 add the **Shiyan Virtual Silicon Foundry — Blackwell Reference Architecture & Recursive Architecture Builder** at [`/foundry`](https://shiyan-dap.vercel.app/foundry): Profile A/B/C separation, multiscale `CELL → CLUSTER → GLOBAL` five-term Value, the Black Energy computational boundary, dimensionless `B200` / `GB300 NVL72` reference envelopes strictly `SIMULATION_ONLY`, the `A_0 → A_5` recursive architecture loop with a hash-chained learning ledger, `CPU_LIVE` proxy benchmarks across all 4 Compute/Silicon classes, Foundry Merkle root `ddf4a79d…`, `78/78` adversarial and overclaim probes rejected, and the memoized read-only `GET /api/v1/orchestrator/virtual-silicon-foundry`. Customer savings remain `UNMEASURED_UNTIL_CUSTOMER_RUN`.

**Live product:** [https://shiyan-dap.vercel.app](https://shiyan-dap.vercel.app)
**Commercial Launch Studio:** [https://shiyan-dap.vercel.app/launch](https://shiyan-dap.vercel.app/launch)
**Consolidated Asset Studio:** [https://shiyan-dap.vercel.app/asset](https://shiyan-dap.vercel.app/asset)
**Portable Experience Evaluation:** [https://shiyan-dap.vercel.app/eval](https://shiyan-dap.vercel.app/eval)
**Pilot Evaluation Studio:** [https://shiyan-dap.vercel.app/evaluate](https://shiyan-dap.vercel.app/evaluate)
**Virtual Silicon Foundry Studio:** [https://shiyan-dap.vercel.app/foundry](https://shiyan-dap.vercel.app/foundry)
**Bootstrap → Pre-Seed Studio:** [planned `/pre-seed` route](https://shiyan-dap.vercel.app/pre-seed) (ships with the Bootstrap → Pre-Seed sequence; not yet on `main`)
**Compute Studio:** [https://shiyan-dap.vercel.app/workbench](https://shiyan-dap.vercel.app/workbench)
**Repository:** [https://github.com/ecmccready/shiyan-dap](https://github.com/ecmccready/shiyan-dap)

---

## Compute/Silicon first: a three-stage commercial sequence

**Stage 1 — Compute & Silicon (front-page core).** The first commercial vertical is compute optimization. The promise to a buyer is deliberately specific: **demonstrate repeatable, independently verified net compute improvement on the customer's own real workload before any paid conversion.** The customer brings a workload and an outcome requirement. Shiyan characterizes it, selects and runs execution strategies on the live CPU substrate, checks every result against an independent oracle, accounts for the full system cost, and delivers sealed evidence the customer can audit.

**Stage 2 — Telemetry, cryptographic lineage, and fail-closed governance (horizontal from day one).** Full-cost accounting, SHA-256 sealed receipts, tamper-evident Merkle lineage, tenant isolation, and fail-closed acceptance gates ship alongside the first vertical. They are what make a proof reviewable by a customer's own engineers, and they are reusable by every later vertical.

**Stage 3 — Physical AI / Robotics and other adjacent verticals (separate reuse paths).** The same verified engine can extend into Physical AI / Robotics and other domains as distinct vertical areas. They stay separate from the Compute/Silicon front page and are expansion directions, not claims of deployed products.

---

## The buyer journey: Assessment → Proof Pilot → Acceptance Gate → Commercial License

Shiyan is designed so a buyer decides on evidence from their own workload, not on a vendor benchmark. The commercial launch surfaces present one calm four-stage flow:

| Stage | What the buyer gets | Gate |
| --- | --- | --- |
| **1. Assessment** | A scoped workload and its correctness requirements are admitted and characterized. Start at [the live product](https://shiyan-dap.vercel.app) or the [assessment surface](https://shiyan-dap.vercel.app/assess). | Ready for Stage 1 intake |
| **2. Proof Pilot** | Candidate strategies run on the live `CPU_LIVE` substrate (Workspace A → Workbench B). Results are checked by the independent oracle, charged for full system cost, and sealed. Review them on [`/workbench/proof`](https://shiyan-dap.vercel.app/workbench/proof). Virtual evidence may appear here only as added, clearly labeled `SIMULATION_ONLY` evidence. | Ready, with evidence boundary |
| **3. Acceptance Gate** | The customer reviews the proof against the agreed criterion (repeatable, independently verified net compute improvement) on [`/workbench/acceptance`](https://shiyan-dap.vercel.app/workbench/acceptance). | Gated on a verified customer run |
| **4. Commercial License** | Conversion proceeds only with human commercial approval, under the terms of a pilot or license. See [`/workbench/pilot`](https://shiyan-dap.vercel.app/workbench/pilot) and [`/workbench/offer`](https://shiyan-dap.vercel.app/workbench/offer). Accepted, verified results return to Workspace A, where they compound into playbooks and priors for the next workload. | Gated on a verified customer run |

**Honest status.** No live customer run has completed yet, so customer savings remain `UNMEASURED_UNTIL_CUSTOMER_RUN`. Automated billing and automated merge are disabled (`autoBillingAllowed: false`, `autoMergeAllowed: false`, `billingWritesEnabled: false`), and human commercial approval governs conversion. The acquisition gate remains `LOCKED (0 of 5)`. Customer acquisition is a commercial step, not a blocker on engineering progress.

---

## Scope of acquisition from bootstrap / pre-seed status

Shiyan DAP / Aethel Node is still a bootstrap / pre-seed technical asset. The commercial progression is to connect the core algorithm to a diligence-ready artifact a reviewer can inspect without waiting on a first customer:

- **Portable outside-the-repository evaluator.** M489 ships the in-product evaluation path (`/eval`, `/api/v1/orchestrator/experience-evaluation`, `scripts/eval-m489-portable-experience.ts`). M490, merged on `main` (PR #511), adds `packages/aethel-experience-evaluator/`, a zero-runtime-dependency Node.js package that can be packed, unpacked into an isolated directory, and run on caller-supplied raw payloads.
- **Replayable SHA-256 / Merkle receipts.** Each verified run seals a receipt a third party can recompute. M475 already shipped portable SHA-256 and Merkle proof receipts; M488–M490 extend that pattern to accumulated-experience evaluation.
- **Full five-term Value accounting.** Every comparison charges Compute + Memory + Network + Coordination + Overhead. Arm B pays fingerprint, lookup, selection, verification, reload, and coordination cost in full.
- **Honest non-win registry.** Out-of-distribution and other non-win workloads retain the baseline fail-closed and stay visible. A retained baseline is reported as a non-win, not rewritten as a saving.
- **M471 read-only licensing specification.** Stage 1 Compute/Silicon entitlements remain a read-only specification (`billingWritesEnabled: false`). Conversion still requires a verified customer run and human commercial approval.

This is a credible step toward **pre-seed technical diligence**. It is **not** a claim of customer-proven savings. Customer production workloads remain `UNMEASURED_UNTIL_CUSTOMER_RUN`. The acquisition gate remains `LOCKED (0 of 5)`. `billingWritesEnabled: false`, `autoBillingAllowed: false`, and `autoMergeAllowed: false`. Engineering progress on the evaluator, receipts, and accounting does not require customer acquisition as a prerequisite.

---

## Bootstrap → Pre-Seed Commercial Trajectory

The commercial trajectory for the Compute/Silicon first vertical runs from **bootstrap** to **pre-seed**. Bootstrap is what is verified now on `main`: a consolidated, self-contained, independently checkable technology asset. Pre-seed is the next commercial gate: the first independently verified net compute improvement on a customer's own real workload. Engineering progress through bootstrap does not depend on customer acquisition.

### Bootstrap: verified now on `main`

- **Aethel Node asset consolidation.** The core architecture and protocol, verification, five-term Value accounting, verified playbooks, benchmarks, and licensing specification are consolidated into one technology asset (M468–M487), sealed by the Aethel Asset Merkle lineage (M481).
- **Self-contained evaluation.** A reviewer can run the evaluation without us: the portable evaluation product at [`/eval`](https://shiyan-dap.vercel.app/eval) (M489), the standalone outside-the-repository package `packages/aethel-experience-evaluator/` (M490), and the Pilot Evaluation Studio at [`/evaluate`](https://shiyan-dap.vercel.app/evaluate) (M496–M500, M506–M508).
- **Repeatable `CPU_LIVE` compounding proof.** The 4-way compounding proof (M478), the accumulated-experience advantage proof with 5/5 repeatable `CPU_LIVE` wins on the landing run (M488), and the deterministic `CPU_LIVE` proxy benchmarks for virtual architectures across all 4 Compute/Silicon classes (M521) are controlled engineering measurements, not customer results.
- **Virtual Silicon Foundry (`SIMULATION_ONLY`).** Reference modeling of virtual accelerator architectures at [`/foundry`](https://shiyan-dap.vercel.app/foundry) (M511–M530), including the recursive architecture builder `A_(n+1) = A_n + ΔA_verified`. It is added evidence only and never overrides a live `CPU_LIVE` result (`canOverrideCpuGate: false`).
- **Tamper-evident Merkle lineage (`M380 → M523`).** Canonical plane roots M380, M400, M421, M440, M456, and M481 carry forward through the cross-plane continuity auditor (M501) to the Foundry Merkle root `ddf4a79d…` (M523), so a third party can recompute and check the lineage.
- **Read-only Stage-1 IP and licensing foundation.** The M471 Stage 1 Compute/Silicon licensing entitlement specification is read-only (`billingWritesEnabled: false`). No automated billing or automated conversion is enabled.

### Pre-Seed: next commercial gate

- **First independently verified customer improvement.** Demonstrate repeatable, independently verified net compute improvement on a customer's own real workload through **Assessment → Proof Pilot → Acceptance Gate → Commercial License**. The Acceptance Gate and Commercial License stay `GATED_ON_VERIFIED_CUSTOMER_RUN` (M496).
- **Human-approved Stage-1 license conversion.** Conversion to a Stage 1 Compute/Silicon license proceeds only with human commercial approval (`autoBillingAllowed: false`, `autoMergeAllowed: false`).
- **Disciplined first-vertical expansion.** Expand Compute/Silicon pilots one verified workload at a time, keep Telemetry/Governance horizontal across the pipeline, and keep Physical AI / Robotics and other verticals cleanly separated in their own areas.

### Still gated or not established

| Item | Status |
| --- | --- |
| Customer savings | `customerSavingsStatus: UNMEASURED_UNTIL_CUSTOMER_RUN` |
| Acquisition gate | `Acquisition gate LOCKED (0 of 5)` |
| GPU / TPU | `GPU/TPU NOT_AVAILABLE` |
| 4D-SCP | `4D-SCP STUB_ONLY` |
| Physical chip | `Physical chip NOT_ESTABLISHED` |
| Physical board | Physical board remains "needs real board" |

---

## The consolidated Aethel Node stack through M530

### Piecewise Equivalent-Linear & Tangent-Modulus Virtual Material (M368–M447)

The equivalent-linear engine models each workload regime as a piecewise material whose local secant and tangent moduli are calibrated on live `CPU_LIVE` probes, then tested on held-out probes.

| Held-out `CPU_LIVE` result | Equivalent-linear | Pure linear | Global nonlinear | Verdict |
| --- | --- | --- | --- | --- |
| Overall cost RMSE (M434, 20 held-out probes) | **`0.0149`** | `0.1777` | `0.0587` | `PROMOTED` |
| Reduction vs. baseline | — | `-91.6%` | `-74.6%` | — |
| `memory-hierarchy` cost RMSE (M434) | **`1e-12`** (sealed) | `0.0345` | `0.0728` | `PROMOTED` |
| Held-out strategy ranking, Kendall tau-b (M435) | **`1.0000`** (`0/28` inversions) | `0.7857` (`3/28`) | `0.9286` (`1/28`) | `PROMOTED` |
| Local tangent steps verified on `CPU_LIVE` (M436) | **`38/39` accepted**, 1 rolled back | — | — | Verified |

The M442 Studio API returns the canonical M440 Merkle root, and M448 verifies `5/5` cross-plane lineage links across M380, M400, M421, and M440.

### Virtual GPU Bottleneck & Economics Plane (M408–M427)

This plane adds bottleneck and economics evidence that is anchored to live `CPU_LIVE` measurements: a virtual roofline mapper (M414), a 54-cell virtual KV-cache decode-pressure grid (M415), and a 30-cell virtual collective-fabric saturation grid (M416). Across the compounding recursive `self()` trajectory `V_0 → V_5` (M418), top-3 `CPU_LIVE` verified Value moved from `11.1953` to `15.6569`. The M417 falsification gate rejected `31/31` overclaim and rejection probes.

All of this evidence is strictly `SIMULATION_ONLY` (`evidenceOnly: true`, `canOverrideCpuGate: false`). It describes modeled bottleneck pressure, not measured accelerator behavior, and it appears only as added evidence in proof and acceptance.

### Commercial Launch Readiness (M448–M467)

This sequence fixed the M442/M440 Merkle root consistency, added an out-of-distribution stress suite (M449), synthesized the canonical Compute/Silicon value position (M450), modeled four-stage pipeline readiness (M451), packaged a buyer proof brief (M453), an honest disclosure ledger (M454), and an agent acquisition handoff bundle (M455), and shipped the calm `/launch` Commercial Launch Studio with polished `/`, `/workbench`, and `/workbench/equivalent-linear` surfaces.

### Aethel Node Asset Consolidation & Computational Advantage (M468–M487)

**Consolidated technology asset.** A core architecture and verification protocol manifest unifies `5/5` planes (M468). A canonical five-term Value accounting engine (M469), a consolidated verified playbook and regime catalog (M470), and a read-only Stage 1 Compute/Silicon licensing entitlement specification (M471, `billingWritesEnabled: false`) complete the asset. The Pass 1 asset gate (M472) rejected `10/10` tamper and overclaim probes.

**Self-contained evaluation capability.** A deterministic evaluation specification and workload input pack (M473) feeds a deterministic `CPU_LIVE` evaluation runner (M474), which reproduces held-out RMSE `0.0149`, Kendall tau-b `1.0000`, and a five-term Value score of `18.3601`. Portable SHA-256 and Merkle proof receipts with a replay verifier (M475, `exactReplayMatch: true`) and an independent auditor and acquisition-agent verifier (M476, `VERIFIED_AUDIT_PASS`, `5/5`) let a third party check the result without trusting our presentation. The evaluation tamper and overclaim gate (M477) rejected `14/14` adversarial probes.

**4-way compounding proof (M478, `CPU_LIVE`).**

| Arm | Held-out RMSE | Top-K `CPU_LIVE` verified Value | Result |
| --- | --- | --- | --- |
| `COLD_START` | `0.4602` | `11.1953` | Baseline |
| `PLAYBOOK_WARM_START` | **`0.0149`** (`-96.76%` vs. cold start) | **`15.6569`** (`+39.85%`) | `PROMOTED`, Kendall tau-b `1.0000` |
| `RECURSIVE_SELF` | `0.0149` | `15.6569` | `PROMOTED`, `38/39` tangent steps accepted |
| `CROSS_REGIME_TRANSFER` | `0.0063` mean over promoted transfers | `15.6569` | `PROMOTED`, `9/12` warm starts promoted; 7 non-wins preserved |

**Bounded extrapolation guard (M479).** Tested against the M449 out-of-range gap, the guard reduced out-of-range RMSE from `0.3109` to `0.3028` (`-2.63%`), removed the one negative prediction, and cut `memory-hierarchy` out-of-range RMSE by `34.57%` with exactly zero drift on interior held-out probes. It still does not beat both baselines, so it remains honestly `NOT_PROMOTED` and is kept as learning evidence.

The consolidated Computational Advantage scoreboard and non-win registry (M480), the Aethel Asset Merkle lineage (M481), and the full-stack convergence gate (M487) close the sequence.

### Accumulated-experience advantage, portable evaluation, and standalone evaluator (M488–M490)

**M488 — accumulated-experience computable advantage (merged, PR [#509](https://github.com/ecmccready/shiyan-dap/pull/509)).** Reproduce with `npm run check:m488-accumulated-experience-advantage`. Arm A is cold-start / zero experience. Arm B reloads persisted verified experience across a fresh child-process restart and pays full overhead. The M488 landing run on `main` recorded **5/5 repeatable `CPU_LIVE` wins** across 5 fresh child-process restarts, with 100% bit-exact parity:

| Workload | Mean net full-cost reduction | Mean speedup | Wins |
| --- | --- | --- | --- |
| `int-sort` | **70.42%** | **3.38x** | 5/5 |
| `modp-convolution` | **53.66%** | **2.16x** | 5/5 |
| `modp-poly-square` | **50.25%** | **2.01x** | 5/5 |
| `int-matmul` | **17.12%** | **1.21x** | 5/5 |
| `int-gram` | **8.47%** | **1.09x** | 5/5 |

The honest OOD holdout retained the baseline on **0/5** wins. The landing-run deterministic proof SHA-256 is `da42c7287ff035aa7ced71d546c064c5b290ce5abb7e22058199d8891d64de95`. Five adversarial probes (tampered seal, unknown strategy, parity mismatch, overclaim of a non-win, uncounted overhead) were rejected fail-closed, and the honest control artifact was accepted. These are controlled `CPU_LIVE` diligence measurements. Wall-clock percentages can vary by machine; later `main` CI reruns have reproduced the 5/5 win / 0/5 OOD verdicts with different live timings. They are not customer results.

**M489 — portable accumulated-experience evaluation product (merged, PR [#510](https://github.com/ecmccready/shiyan-dap/pull/510)).** Surfaces: [`/eval`](https://shiyan-dap.vercel.app/eval), [`/api/v1/orchestrator/experience-evaluation`](https://shiyan-dap.vercel.app/api/v1/orchestrator/experience-evaluation), and `scripts/eval-m489-portable-experience.ts`. An outside evaluator can supply a validated `CPU_LIVE` workload, run Cold Start versus Persisted Experience, inspect full cost accounting and honest non-win drawers, and verify a SHA-256 receipt. Customer acquisition is not required to run the evaluation.

**M490 — standalone outside-the-repository evaluator (merged, PR [#511](https://github.com/ecmccready/shiyan-dap/pull/511)).** Package: `packages/aethel-experience-evaluator/`. Integration guide: `docs/portable-evaluator-integration.md`. The package is a genuinely standalone, zero-runtime-dependency Node.js evaluator. On PR #511 it was verified in an isolated `/tmp` unpack outside the repository on caller-supplied raw payloads:

| Workload | Arm A full cost | Arm B full cost | Verdict |
| --- | --- | --- | --- |
| `raw-int-sort-win` | 40.91 ms | 3.12 ms | `EXPERIENCE_ADVANTAGE_VERIFIED` |
| `raw-modp-convolution-win` | 11.02 ms | 6.84 ms | `EXPERIENCE_ADVANTAGE_VERIFIED` |
| `raw-ood-matmul-nonwin` | baseline retained | baseline retained | `BASELINE_RETAINED_FAIL_CLOSED` |

Receipts were independently verified with `node:crypto` canonical SHA-256 recomputation. These isolated-unpack timings are diligence measurements from that PR #511 run. GitHub Actions on the same PR reproduced the win / non-win verdicts with different live timings. M490 is now merged on `main`.

### Generalization and OOD closure, Pilot Evaluation Kit, and `/evaluate` (M491–M510)

**Generalization and out-of-distribution closure (M491–M495).** A physics-bounded log-log asymptotic tail estimator with a regime uncertainty envelope (M491) keeps exact `0.0` drift on the interior held-out probes. On the exact M449 `EXTRAPOLATED_OUT_OF_RANGE` probes, the 3-way benchmark (M492) measured log-tail RMSE `0.3025`, which improves on the unguarded `0.3109` and the M479 guard `0.3028` but does not beat Pure Linear (`0.1360`) or Global Nonlinear (`0.0354`). Out-of-range extrapolation therefore stays honestly `NOT_PROMOTED` and is preserved as learning evidence. A deterministic multi-tenant noisy-CPU and unseen-workload-mix stress suite (M493) promoted both the contention regime (RMSE `0.0254`) and unseen mixes (RMSE `0.0087`) on synthetic deterministic stress inputs. The confidence-gated selector (M494) uses Equivalent-Linear inside the high-confidence interior, the log-tail model in moderate extrapolation, and **honest abstention with fallback to direct `CPU_LIVE` measurement** when uncertainty exceeds the fail-closed threshold (`12` of `74` queries abstained). The Pass 1 gate (M495) rejected `16/16` adversarial tamper and overclaim probes.

**Pilot Evaluation Kit (M496–M500).** A customer pilot onboarding and acceptance decision engine (M496) ties the licensing specification and the M488–M490 evaluators into the four-stage flow, with the Acceptance Gate and Commercial License held at `GATED_ON_VERIFIED_CUSTOMER_RUN`. A portable buyer evaluation package (M497) and an acquisition-agent executive proof pack (M498, `13` non-win disclosures) package the evidence for review. The pilot kit gate (M499) rejected `18/18` adversarial probes, and the read-only `GET /api/v1/orchestrator/pilot-evaluation-kit` (M500) serves the kit.

**Horizontal telemetry and governance (M501–M505).** A cross-plane Merkle continuity auditor (M501, `14/14` mismatch probes detected), an evaluation latency, memory, and reproducibility budget verifier (M502), and a drift-detection and regression alarm engine (M503) feed a horizontal telemetry and governance readiness manifest (M504, `GOVERNANCE_POSTURE_READY_EVIDENCE_ONLY`, `10/10` probes rejected), served by the read-only `GET /api/v1/orchestrator/launch-telemetry` (M505).

**Calm `/evaluate` Studio (M506–M510).** A Pilot Evaluation Studio card (M506) and a generalization and telemetry panel (M507) compose the dedicated [`/evaluate`](https://shiyan-dap.vercel.app/evaluate) route (M508). The end-to-end audit (M509) and the production convergence gate (M510, `CONVERGED_ZERO_DRIFT`, `10/10` probes rejected) close the sequence.

### Shiyan Virtual Silicon Foundry — Blackwell Reference Architecture & Recursive Architecture Builder (M511–M530)

**Profile A/B/C separation and mathematical foundation (M511–M515).** The canonical profile contract (M511) separates Profile A (`CPU_LIVE`, the sole live customer execution substrate), Profile B (virtual reference modeling, `SIMULATION_ONLY`, `canOverrideCpuGate: false`), and Profile C (physical silicon, `NOT_ESTABLISHED`), and rejected `13/13` probes that tried to promote Profile B or C to live execution. The multiscale metric (M512) models five-term Value across `CELL → CLUSTER → GLOBAL` for all 4 Compute/Silicon classes, calibrated from `CPU_LIVE` anchors. The Black Energy computational boundary (M513) is a dimensionless mathematical floor model, `etaBound = reducibleCost / (reducibleCost + blackEnergyResidual)`, with mean `etaBound` `0.9437` at CELL, `0.9179` at CLUSTER, and `0.8853` at GLOBAL; "Black Energy" and "Planck-inspired" name the mathematical model only and make no physical quantum or hardware claim. The `B200`-class single-node and `GB300 NVL72`-class rack reference envelopes (M514) are abstract dimensionless bottleneck ratios (`REFERENCE_ENVELOPE_SIMULATION_ONLY`, `liveHardwareMeasured: false`) with no absolute hardware figures. The Pass 1 gate (M515) rejected `18/18` adversarial probes.

**Recursive Architecture Builder (M516–M520).** A typed, SHA-256-sealed virtual architecture genome `A_n` (M516), a tangent-guided delta proposer (M517), and a fail-closed `CPU_LIVE`-calibrated verifier (M518) implement `A_(n+1) = A_n + ΔA_verified`: a candidate is promoted only when every invariant passes, including strictly higher five-term Value and proxy accuracy within the `CPU_LIVE` accuracy bound. Across the `A_0 → A_5` loop (M519), modeled five-term Value moved from `0.6998` to `0.8217` in `SIMULATION_ONLY`; `5` of `20` proposed deltas were promoted and `15` rejected deltas are preserved in a hash-chained learning ledger. The builder tamper gate (M520) rejected `15/15` adversarial probes.

**`CPU_LIVE` proxy benchmarks, bottleneck stability, lineage, and honesty (M521–M525).** The deterministic `CPU_LIVE` proxy benchmark suite (M521) promoted all 4 Compute/Silicon classes for both architecture lift and held-out equivalent-linear accuracy: `matrix-mult` `0.0021` RMSE, `memory-hierarchy` `1e-12` RMSE, `interconnect-network` `0.0291` RMSE, and `llm-inference-runtime` `0.0130` RMSE. The reference-envelope bottleneck matrix (M522) found the dominant bottleneck term unchanged between the single-node and rack-scale envelopes for all 4 classes (`compute` for `matrix-mult` and `llm-inference-runtime`, `memory` for `memory-hierarchy`, `network` for `interconnect-network`). The Foundry Merkle lineage (M523) seals root `ddf4a79d5eb94e2180292ac1b7f017c0ccdeb8906c3a319cf4b2e09890564410` with `8/8` inclusion proofs verified and all 6 upstream canonical roots matched. The anti-overclaim and hardware-honesty suite (M524) rejected `22/22` adversarial probes. The memoized read-only `GET /api/v1/orchestrator/virtual-silicon-foundry` (M525) serves this evidence.

**Calm `/foundry` Studio (M526–M530).** A Profile A/B/C boundary card (M526) and a recursive architecture explorer (M527) compose the dedicated [`/foundry`](https://shiyan-dap.vercel.app/foundry) route (M528). The end-to-end audit (M529, `9/9`) and the convergence gate (M530, `CONVERGED_ZERO_DRIFT`, `10/10` probes rejected) close the sequence. Across M511–M530, `78/78` adversarial, tamper, and overclaim probes were rejected (`13/13` M511, `18/18` M515, `15/15` M520, `22/22` M524, `10/10` M530).

### Live commercial surfaces and read-only Studio APIs

| Surface | Purpose |
| --- | --- |
| [`/`](https://shiyan-dap.vercel.app) | Compute/Silicon front page and commercial entry (other verticals preserved in their own areas) |
| [`/launch`](https://shiyan-dap.vercel.app/launch) | Commercial Launch Studio: four-stage value flow, verified value position, collapsed virtual bottleneck evidence, honest boundaries and agent dossier |
| [`/asset`](https://shiyan-dap.vercel.app/asset) | Consolidated Aethel Node Asset Studio: five-term Value, core asset overview, compounding and evaluation panel |
| [`/eval`](https://shiyan-dap.vercel.app/eval) | Portable accumulated-experience evaluation: outside-evaluator workload intake, full cost accounting, non-win drawers, SHA-256 receipt verification |
| [`/evaluate`](https://shiyan-dap.vercel.app/evaluate) | Pilot Evaluation Studio: self-contained `CPU_LIVE` evaluation path, verified within-family accuracy, honest out-of-range extrapolation disclosure, telemetry and governance posture |
| [`/foundry`](https://shiyan-dap.vercel.app/foundry) | Virtual Silicon Foundry Studio: Profile A/B/C boundary card, multiscale five-term Value, recursive architecture explorer (`SIMULATION_ONLY` reference modeling) |
| [`/pre-seed`](https://shiyan-dap.vercel.app/pre-seed) | Bootstrap → Pre-Seed Studio for the Compute/Silicon trajectory (planned in the Bootstrap → Pre-Seed sequence; not yet on `main`) |
| [`/workbench`](https://shiyan-dap.vercel.app/workbench) | Compute Studio with the four-stage commercial flow and cross-links to `/`, `/launch`, and `/asset` |
| [`/workbench/equivalent-linear`](https://shiyan-dap.vercel.app/workbench/equivalent-linear) | Equivalent-linear material studio with progressive-disclosure benchmark tables |

The Studio APIs below are served with `Cache-Control: no-store`. All except the M489 experience-evaluation API are read-only `GET` endpoints. The M489 experience-evaluation API accepts `GET` for the catalog and `POST` for an evaluation run:

- [`/api/v1/orchestrator/virtual-gpu-trajectory`](https://shiyan-dap.vercel.app/api/v1/orchestrator/virtual-gpu-trajectory) (M422)
- [`/api/v1/orchestrator/equivalent-linear-material`](https://shiyan-dap.vercel.app/api/v1/orchestrator/equivalent-linear-material) (M442, canonical M440 root since M448)
- [`/api/v1/orchestrator/commercial-launch-dossier`](https://shiyan-dap.vercel.app/api/v1/orchestrator/commercial-launch-dossier) (M457)
- [`/api/v1/orchestrator/aethel-asset`](https://shiyan-dap.vercel.app/api/v1/orchestrator/aethel-asset) (M482)
- [`/api/v1/orchestrator/experience-evaluation`](https://shiyan-dap.vercel.app/api/v1/orchestrator/experience-evaluation) (M489; `GET` catalog and `POST` evaluate)
- [`/api/v1/orchestrator/pilot-evaluation-kit`](https://shiyan-dap.vercel.app/api/v1/orchestrator/pilot-evaluation-kit) (M500)
- [`/api/v1/orchestrator/launch-telemetry`](https://shiyan-dap.vercel.app/api/v1/orchestrator/launch-telemetry) (M505)
- [`/api/v1/orchestrator/virtual-silicon-foundry`](https://shiyan-dap.vercel.app/api/v1/orchestrator/virtual-silicon-foundry) (M525; memoized read-only `GET`)

---

## The agent-acquired workload → verified improvement loop

Two earlier sequences on `main` connect distributed execution to the agent-acquisition growth model: the **Distributed Compute Fabric (M328–M347)** and the **Agent-Acquired Distributed Workload Loop (M348–M367)**. Together they let an agent-submitted distributed workload be admitted, understood, executed well, and improved from verified results.

```text
Agent Intake
  → Live CPU_LIVE Constraint Discovery
  → Independent Verification Oracle
  → Constraint-Pruned Strategy Selection & Counterfactual Ranking
  → Recursive Verified self() Improvement
  → Compounding Playbook Reuse & Merkle Lineage
  → Commercial Pipeline
```

| Step | What happens | Milestones |
| --- | --- | --- |
| **Agent intake** | An agent-acquired distributed workload is admitted through a fail-closed intake contract; malformed or unsupported requests are rejected. | M341, M348 |
| **Live constraint discovery** | Real multi-worker `CPU_LIVE` probes measure compute, memory movement, communication and barrier cost, and worker spawn overhead, then build a constraint graph and classify the bottleneck. | M329, M330, M349, M350 |
| **Independent verification** | An independent oracle replays results for exact SHA-256 parity and checks conserved 5-term Value accounting (`residual = 0`). Unverified runs earn zero useful-computation credit. | M328, M351, M352 |
| **Strategy selection & counterfactual ranking** | The constraint graph prunes the legal `CPU_LIVE` strategy space. The Virtual Silicon Foundry ranks candidates as `SIMULATION_ONLY` counterfactual evidence; the live `CPU_LIVE` run selects the governing winner, and a falsification audit reports sim-to-real rank drift honestly. | M353–M357 |
| **Recursive verified improvement** | `self()` promotes only strictly verified Value gains, rolls back regressions and unverified mutations fail-closed, and records unexplored neighborhoods (`noExternalCeilingAssumed: true`). | M338, M358 |
| **Compounding playbooks & lineage** | Verified strategies enter a content-addressed playbook registry that can warm-start later workloads, always with target `CPU_LIVE` re-verification, and are sealed in a tamper-evident SHA-256 Merkle chain. | M339, M340, M356, M359, M360 |
| **Commercial pipeline** | Verified outcomes feed the agent-acquisition growth bridge into the commercial pipeline, which stops fail-closed at the acceptance gate until a real customer run and human approval exist. | M332, M361 |

**See it in the product.** The [`/workbench` Compute Studio](https://shiyan-dap.vercel.app/workbench) mounts calm, read-only panels for the fabric and the workload loop (M343–M346, M363–M366). Two read-only Studio APIs expose the same evidence with `Cache-Control: no-store`:

- [`/api/v1/orchestrator/distributed-fabric-studio`](https://shiyan-dap.vercel.app/api/v1/orchestrator/distributed-fabric-studio) (M342)
- [`/api/v1/orchestrator/agent-workload-loop`](https://shiyan-dap.vercel.app/api/v1/orchestrator/agent-workload-loop) (M362)

Full-stack convergence gates (M347, M367) audit both sequences end to end.

---

## Competitive positioning: system Value, not peak chip throughput alone

| | Pure physical-compute upgrades | Shiyan DAP / Aethel Node |
| --- | --- | --- |
| **What is optimized** | Peak throughput of the chip | All five conserved cost terms: compute, memory, network, coordination, and overhead |
| **Where efficiency comes from** | New hardware generations and capacity | Execution strategy chosen for the workload's measured constraints, verified on the live substrate |
| **How claims are supported** | Vendor benchmarks | Independent replay oracle, zero-residual cost accounting, and SHA-256 sealed, tamper-evident lineage |
| **What compounds over time** | Installed hardware | A content-addressed registry of verified playbooks that warm-starts later workloads |
| **Relationship to hardware** | Replaces or adds capacity | Vendor-neutral; complements existing CPU capacity with no fabrication or capital-equipment lock-in |

- **System-level Value.** Distributed jobs lose cost to spawn overhead, barriers, memory movement, and communication. Optimizing the whole denominator captures structural efficiency that a hardware upgrade alone does not address.
- **A compounding software asset.** Every verified workload can add a reusable prior to the playbook registry, lowering the search cost for the next one, with re-verification on the target workload required before reuse counts. The 4-way compounding proof shows the measured difference between cold start, playbook warm start, recursive `self()`, and cross-regime transfer on controlled `CPU_LIVE` benchmarks.
- **An agent-ready, independently auditable asset.** Self-contained evaluation, portable proof receipts, and an independent auditor verifier let partner agents and reviewers reproduce and check the evidence themselves.
- **Fail-closed honesty as defensibility.** Unverified results receive no credit, simulation can never override a live CPU result (`canOverrideCpuGate: false`), and sim-to-real disagreement is reported rather than hidden. Enterprise reviewers can audit the evidence themselves.
- **Open-ended recursive improvement.** The recursive `self()` search treats any current result as a starting point for the next verified improvement, not a fixed ceiling (`noExternalCeilingAssumed: true`).

---

## Connectivity reference architecture

Shiyan’s five-term Value accounting explicitly prices **Compute + Memory + Network + Coordination + Overhead**. Fail-closed cryptographic receipts and portable out-of-repo verification are designed so a reviewer can check a result without trusting the presenting environment. That combination is a **connectivity reference architecture** for distributed, bandwidth-constrained, latency-sensitive, or intermittent-link compute-and-connectivity environments.

**Illustrative architectural target.** SpaceX / Starlink-class orbital-edge, aerospace, and telecom-grade networks are used here only as an applicability reference for high-stakes distributed connectivity: scarce bandwidth, variable latency, intermittent links, and a high cost of unverified or unaccounted work. This README does **not** claim or imply any partnership, contract, endorsement, deployment, or customer relationship with SpaceX.

What transfers from the current `CPU_LIVE` evidence to that reference architecture:

- **Network and coordination are first-class costs.** A strategy that looks faster on raw compute can still lose Value once data movement, barriers, and worker coordination are charged.
- **Receipts survive a disconnected reviewer.** SHA-256 sealed receipts, independent `node:crypto` recomputation, and the M490 isolated unpack path let an outside party verify a result after the fact.
- **Fail-closed non-wins stay visible.** When a fingerprint does not match, the baseline is retained. That is the conservative behavior a high-stakes link needs: no silent substitution, no fabricated saving.
- **Live substrate remains CPU.** GPU/TPU remain `NOT_AVAILABLE`. Virtual Silicon remains `SIMULATION_ONLY`. Nothing in this section is a flight, orbital, or telecom deployment claim.

---

## Evidence boundaries

We would rather state plainly where the platform stands than overstate it.

| Boundary | Current status |
| --- | --- |
| Live customer execution substrate | `CPU_LIVE` is the sole live substrate (Node `worker_threads` + `Atomics`) |
| GPU / TPU / FPGA / ASIC / HBM / RDMA | `NOT_AVAILABLE` |
| Virtual Silicon Foundry (`CELL → CLUSTER → GLOBAL`) | Strictly `SIMULATION_ONLY` (`evidenceOnly: true`, `canOverrideCpuGate: false`); appears only as added evidence in proof and acceptance |
| Virtual GPU bottleneck & economics metrics | Strictly `SIMULATION_ONLY` (`evidenceOnly: true`, `canOverrideCpuGate: false`) |
| 4D-SCP | `STUB_ONLY` |
| Physical chip | `NOT_ESTABLISHED` |
| Acquisition gate | `LOCKED (0 of 5)` |
| Customer savings | `UNMEASURED_UNTIL_CUSTOMER_RUN` |
| Physical board | `"needs real board"` |

**Scientific boundaries and preserved non-wins.**

- **Within-family interpolation.** The held-out M434 and M435 results prove within-family interpolation on deterministic M254 curves. They do not yet prove accuracy on unseen customer workloads.
- **Out-of-distribution stress (M449, 84 probes).** `SHIFTED_WORKLOAD_MIX` was `PROMOTED` (`0.0103` RMSE) and `BOUNDED_CPU_JITTER` was `PROMOTED` (`0.0181` RMSE). `EXTRAPOLATED_OUT_OF_RANGE` was `NOT_PROMOTED` (`0.3109` RMSE), and the overall suite was `NOT_PROMOTED`.
- **Out-of-range extrapolation (M479).** The bounded guard improved on the unguarded model (`0.3109 → 0.3028`) but remains `NOT_PROMOTED` because it does not beat both baselines.
- **Known rollbacks and non-wins.** The M431 asymptotic regime blender overshoot on non-monotonic knees, the M436 tangent step rolled back by the `CPU_LIVE` verifier (`1/39`), and the M438 tangent-accelerated `self()` epoch rollbacks are preserved as learning evidence in the honest disclosure ledger (M454) and the non-win registry (M480).

```text
CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".
```

Internal verification-gate measurements in this repository are controlled engineering evidence. They are not customer results, not a guarantee of customer savings, and not a physical-hardware benchmark. This is not a clinical product, makes no clinical claims, and handles no PHI.

---

## Start with a scoped assessment

**For compute and infrastructure teams.** Bring one real workload and the outcome you care about. We scope an assessment, run it through verified `CPU_LIVE` execution, and hand you a sealed proof pack you can audit before deciding on a pilot or license.

**For agent-ecosystem partners.** Submit distributed workloads through the agent intake path and follow each one from constraint discovery to verified strategy and proof, with every boundary above kept intact. The consolidated asset and its portable proof receipts are packaged so an agent can verify them independently.

- Explore the live product: [https://shiyan-dap.vercel.app](https://shiyan-dap.vercel.app)
- See the commercial launch flow: [`/launch`](https://shiyan-dap.vercel.app/launch)
- Inspect the consolidated asset: [`/asset`](https://shiyan-dap.vercel.app/asset)
- Run a portable experience evaluation: [`/eval`](https://shiyan-dap.vercel.app/eval)
- Open the Compute Studio: [https://shiyan-dap.vercel.app/workbench](https://shiyan-dap.vercel.app/workbench)
- Review proof and acceptance: [`/workbench/proof`](https://shiyan-dap.vercel.app/workbench/proof) · [`/workbench/acceptance`](https://shiyan-dap.vercel.app/workbench/acceptance)
- Pilot path: [`/workbench/pilot`](https://shiyan-dap.vercel.app/workbench/pilot)

Commercial use, pilots, and licensing are governed by [LICENSE](LICENSE).

---

## Technical reference and developer quickstart

### Architecture at a glance

- **Verified execution and cost accounting (`CPU_LIVE`).** Multi-worker execution adapters, a conserved 5-term system Value ledger (M328), and an independent replay oracle (M351), with regime-aware calibration across 12 `CPU_LIVE` workload classes (M310, M311, M331).
- **Virtual Silicon Foundry (`SIMULATION_ONLY`).** Multiscale topology, collective congestion, memory-hierarchy, and coordination fault-envelope simulators (M333–M336, M354), with sim-to-real falsification (M337, M357).
- **Equivalent-linear virtual material and virtual bottleneck evidence.** Piecewise secant and tangent moduli calibrated on `CPU_LIVE` (M428–M447), and the virtual GPU bottleneck and economics plane (M408–M427, `SIMULATION_ONLY`).
- **Consolidated Aethel Node asset (`src/lib/aethel-asset/`).** Core protocol manifest, five-term Value engine, consolidated playbook, licensing specification, self-contained evaluation, portable receipts, auditor verifier, and 4-way compounding proof (M468–M487). M488 adds the accumulated-experience `CPU_LIVE` advantage proof. M489 adds the portable evaluation product (`/eval`, experience-evaluation API, `scripts/eval-m489-portable-experience.ts`). M490 adds the standalone package `packages/aethel-experience-evaluator/`. M491–M510 add generalization and out-of-distribution closure, the Pilot Evaluation Kit, horizontal telemetry, and `/evaluate` (`src/lib/production-launch/`). M511–M530 add the Virtual Silicon Foundry Blackwell reference architecture and recursive architecture builder (`src/lib/virtual-silicon-foundry/m511-*` through `m530-*`, `/foundry`).
- **Recursive optimization and lineage.** Monotone verified `self()` discovery (M338, M358), strategy memory and playbooks (M339, M356, M359), and Merkle lineage (M340, M360, M440, M456, M481).
- **Commercial pipeline.** Workspace A and Workbench B under the canonical `aethel.execution/1` protocol (M172), unified Proof & Acceptance surfaces (M174, M177), the agent-acquisition conversion bridge (M361), and the commercial launch surfaces (M448–M467).
- **Earlier foundations.** Verified execution, persistence, generalization, the Virtual Silicon Foundry and Reusable Design Network, durable learning, and commercial evidence surfaces (V1.5 through M327) are documented in [`docs/`](docs/).

### Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:3000. For a production check, run `npm run lint`, `npm run typecheck`, and `npm run build`.

### Reproduce the latest evidence

| Sequence | Milestone | Check |
| --- | --- | --- |
| Distributed Compute Fabric | M328 system Value ledger | `npx tsx scripts/check-m328-system-value-ledger.ts` |
| Distributed Compute Fabric | M329 `CPU_LIVE` partitioned adapter | `npx tsx scripts/check-m329-cpu-live-partitioned-adapter.ts` |
| Distributed Compute Fabric | M332 distributed acceptance gate | `npx tsx scripts/check-m332-distributed-acceptance-gate.ts` |
| Distributed Compute Fabric | M340 fabric Merkle lineage | `npx tsx scripts/check-m340-fabric-merkle-lineage.ts` |
| Distributed Compute Fabric | M342 distributed fabric Studio API | `npx tsx scripts/check-m342-distributed-fabric-studio-api.ts` |
| Distributed Compute Fabric | M347 fabric convergence gate | `npx tsx scripts/check-m347-fabric-convergence-gate.ts` |
| Agent-Acquired Workload Loop | M348 agent workload intake | `npx tsx scripts/check-m348-agent-workload-intake.ts` |
| Agent-Acquired Workload Loop | M349 `CPU_LIVE` constraint discovery probe | `npx tsx scripts/check-m349-constraint-discovery-probe.ts` |
| Agent-Acquired Workload Loop | M351 workload verification oracle | `npx tsx scripts/check-m351-workload-verification-oracle.ts` |
| Agent-Acquired Workload Loop | M355 `CPU_LIVE` strategy runner | `npx tsx scripts/check-m355-cpu-live-strategy-runner.ts` |
| Agent-Acquired Workload Loop | M358 recursive strategy improver | `npx tsx scripts/check-m358-recursive-strategy-improver.ts` |
| Agent-Acquired Workload Loop | M361 agent growth conversion bridge | `npx tsx scripts/check-m361-agent-growth-conversion-bridge.ts` |
| Agent-Acquired Workload Loop | M362 workload loop Studio API | `npx tsx scripts/check-m362-workload-loop-studio-api.ts` |
| Agent-Acquired Workload Loop | M366 `/workbench` workload loop mount | `npx tsx scripts/check-m366-workbench-workload-loop-mount.ts` |
| Agent-Acquired Workload Loop | M367 workload loop convergence gate | `npx tsx scripts/check-m367-workload-loop-convergence-gate.ts` |
| Virtual GPU Bottleneck Plane | M417 virtual metrics falsification gate | `npx tsx scripts/check-m417-virtual-gpu-metrics-falsification-gate.ts` |
| Equivalent-Linear Material | M434 three-way accuracy benchmark | `npx tsx scripts/check-m434-three-way-accuracy-benchmark.ts` |
| Equivalent-Linear Material | M435 secant-modulus rank benchmark | `npx tsx scripts/check-m435-secant-modulus-rank-benchmark.ts` |
| Equivalent-Linear Material | M436 tangent-step `CPU_LIVE` verifier | `npx tsx scripts/check-m436-tangent-step-cpu-live-verifier.ts` |
| Commercial Launch Readiness | M449 out-of-distribution generalization suite | `npx tsx scripts/check-m449-ood-generalization.ts` |
| Commercial Launch Readiness | M454 honest disclosure ledger | `npx tsx scripts/check-m454-honest-disclosure-ledger.ts` |
| Commercial Launch Readiness | M467 launch convergence gate | `npx tsx scripts/check-m467-launch-convergence.ts` |
| Aethel Asset Consolidation | M471 read-only licensing entitlement spec | `npx tsx scripts/check-m471-licensing-spec.ts` |
| Aethel Asset Consolidation | M474 self-contained evaluation runner | `npx tsx scripts/check-m474-eval-runner.ts` |
| Aethel Asset Consolidation | M476 independent auditor verifier | `npx tsx scripts/check-m476-auditor-verifier.ts` |
| Aethel Asset Consolidation | M477 evaluation tamper and overclaim gate | `npx tsx scripts/check-m477-eval-gate.ts` |
| Aethel Asset Consolidation | M478 4-way compounding proof | `npx tsx scripts/check-m478-four-way-compounding.ts` |
| Aethel Asset Consolidation | M479 bounded extrapolation guard | `npx tsx scripts/check-m479-extrapolation-guard.ts` |
| Aethel Asset Consolidation | M487 asset convergence gate | `npx tsx scripts/check-m487-asset-convergence.ts` |
| Accumulated-experience advantage | M488 accumulated-experience advantage | `npm run check:m488-accumulated-experience-advantage` |
| Portable experience evaluation | M489 portable experience evaluation | `npx tsx scripts/check-m489-portable-experience-eval.ts` |
| Portable experience evaluation | M489 outside-evaluator CLI | `npx tsx scripts/eval-m489-portable-experience.ts` |
| Standalone evaluator | M490 standalone outside-the-repository evaluator | `npx tsx scripts/check-m490-standalone-portable-evaluator.ts` |
| Generalization and OOD closure | M492 3-way out-of-range extrapolation benchmark | `npx tsx scripts/check-m492-ood-extrapolation-benchmark.ts` |
| Generalization and OOD closure | M494 confidence-gated selector with honest abstention | `npx tsx scripts/check-m494-confidence-gated-selector.ts` |
| Pilot Evaluation Kit | M496 pilot acceptance decision engine | `npx tsx scripts/check-m496-pilot-acceptance-engine.ts` |
| Pilot Evaluation Kit | M500 pilot evaluation kit API | `npx tsx scripts/check-m500-pilot-evaluation-kit-api.ts` |
| Horizontal telemetry and governance | M501 cross-plane Merkle continuity auditor | `npx tsx scripts/check-m501-merkle-continuity-auditor.ts` |
| Production launch | M510 production convergence gate | `npx tsx scripts/check-m510-production-convergence.ts` |
| Virtual Silicon Foundry | M511 Profile A/B/C separation contract | `npx tsx scripts/check-m511-profile-contract.ts` |
| Virtual Silicon Foundry | M519 recursive foundry loop `A_0 → A_5` | `npx tsx scripts/check-m519-recursive-foundry-loop.ts` |
| Virtual Silicon Foundry | M521 `CPU_LIVE` proxy architecture benchmarks | `npx tsx scripts/check-m521-cpu-arch-benchmarks.ts` |
| Virtual Silicon Foundry | M523 Foundry Merkle lineage | `npx tsx scripts/check-m523-foundry-merkle.ts` |
| Virtual Silicon Foundry | M524 anti-overclaim and hardware-honesty suite | `npx tsx scripts/check-m524-anti-overclaim-gate.ts` |
| Virtual Silicon Foundry | M525 Virtual Silicon Foundry API | `npx tsx scripts/check-m525-virtual-silicon-foundry-api.ts` |
| Virtual Silicon Foundry | M530 Foundry convergence gate | `npx tsx scripts/check-m530-foundry-convergence.ts` |

M490’s standalone evaluator gate (`scripts/check-m490-standalone-portable-evaluator.ts`) is on `main`.

Every milestone check lives in [`scripts/`](scripts/), and milestone notes live in [`docs/`](docs/). GitHub Actions `validate` runs lint, type checking, the functional M181–M252, M307–M309, and P0 gates, and the M488 and M489 gates on every pull request.

---

## Trajectory

**Next-phase trajectory (Bootstrap → Pre-Seed):**

1. **Asset consolidation (M468–M487) — complete.** Core architecture and protocol, verification, five-term Value, playbooks, benchmarks, and licensing specification consolidated; self-contained evaluation and 4-way compounding proof shipped; calm `/launch` and `/asset` surfaces live.
2. **Accumulated-experience proof and portable evaluation (M488–M490) — complete.** M488 landing proof, M489 `/eval` product, and the M490 standalone outside-the-repository evaluator are merged on `main`. These are diligence artifacts. Customer savings remain `UNMEASURED_UNTIL_CUSTOMER_RUN`.
3. **Generalization closure, Pilot Evaluation Kit, and Virtual Silicon Foundry (M491–M530) — complete on `main`.** Out-of-range extrapolation (M449 `0.3109`, M479 `0.3028`, M492 `0.3025`) stays honestly `NOT_PROMOTED`, and the confidence-gated selector abstains and falls back to direct `CPU_LIVE` measurement outside the trusted range. The Pilot Evaluation Kit, horizontal telemetry, `/evaluate`, and the `/foundry` Virtual Silicon Foundry (`SIMULATION_ONLY`) are landed.
4. **First live customer `CPU_LIVE` proof runs.** Move customer savings from `UNMEASURED_UNTIL_CUSTOMER_RUN` to measured, independently verified customer evidence through Assessment → Proof Pilot → Acceptance Gate.
5. **Pre-seed and commercial scale readiness.** Package the consolidated, agent-ready asset, reproducible evaluation, portable receipts, and customer proof into a diligence-ready commercial position, then scale the Compute/Silicon license path. Acquisition gate remains `LOCKED (0 of 5)` until that customer evidence exists.

Software: Level 4 plant + M1–M5 4D state-compression engine remain the production core. Commercial surfaces (compute-proof, offer, journey, pilot, launch, asset) convert after measured proof. Payment follows verified improvement.

Chip / board path: 4D-SCP (including the v0.1.30 hybrid and the v0.1.31 Versa bitstream) stays unwired and synthetic-only until a paid pilot or commercial license is in place. Physical board runs and power measurement remain "needs real board". The virtual-chip evidence ledger (fixtures/virtual-chip/ledger.json) is the reproducible baseline for any future hardware engagement. Not yet physically validated.

Boundaries unchanged: no PHI, no clinical claims, Level 4 plant untouched, 4D-SCP not imported by any production route.

---

## Licensing

The source code in this repository is Source-Available for Inspection and Non-Commercial Evaluation.

Prospective enterprise customers, hardware partners, and investors are welcome to inspect the codebase, run the local verification scripts (scripts/check-scp-all.ts), and evaluate the architecture.

Commercial Use & Pilots:

Production deployment, commercial integration, and IP licensing of the Aethel Node engine, 4D State Compression (M1–M5), and 4D-SCP RTL/models require a paid pilot agreement or commercial license. To initiate a 30-day Proof-to-Pilot or request an enterprise evaluation license, contact https://github.com/ecmccready or visit /workbench/pilot.

Commercial use, production deployment, integration, or licensing is governed by [LICENSE](LICENSE) and any separate written agreement. No pricing or performance claim in this README should be read as a guarantee.

Copyright (c) 2026 ECMcCready. All rights reserved except as stated in [LICENSE](LICENSE).

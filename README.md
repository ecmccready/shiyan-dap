
## Superintelligence

Aethel Node is the capacity of an autonomous computational system to accumulate verified experience, recognize when previous computation is no longer necessary, reuse proven knowledge across appropriate scales, and continuously improve its ability to achieve measurable outcomes while preserving correctness.

Aethel Node is not simply computing faster or knowing more. It is knowing when computation is unnecessary because the system has already established sufficient evidence to resolve the problem.

# Aethel Node / Shiyan DAP

Aethel Node is a persistent optimization and evidence system: it turns a declared goal into a bounded run, measures the result against a baseline, and retains verified experience for possible reuse. Shiyan DAP is the product and demonstration environment in this repository.

The commercial focus is **measurable computational improvement**. A customer brings a workload and correctness requirements; the system establishes a baseline, evaluates candidate strategies, and packages reproducible results for review. The intended path is assessment → characterization → optimization → proof → pilot or license. Commercial outcomes—including savings, retention, and willingness to pay—remain hypotheses until demonstrated with external customers.

**Live product:** https://shiyan-dap.vercel.app  
**Repository:** https://github.com/ecmccready/shiyan-dap

## Research thesis: bounded experience reuse

*Updated 2026-12-02 from merge commit [`be5061e`](https://github.com/ecmccready/shiyan-dap/commit/be5061e3d634a3a53ca394aa49f0aa202c70878d), “Merge pull request #69 from ecmccready/docs/readme-commercial-focus.”*

Aethel Node’s strongest evidence is that experience can be retained and reused to improve subsequent execution. Its second proposition is more consequential:

> An explicit mathematical convergence condition can govern when previously verified experience is allowed to replace repeated computation.

Under that principle, computation should not be repeated when a bounded condition and existing evidence establish that the previous result remains reusable. This is an experimental design principle, not yet a universal theorem of autonomous performance:

- **Reuse may occur only when the workload, conditions, and correctness checks match.**
- **The reuse condition must be explicit, tested, and bounded.**
- **A result outside its proof boundary must trigger recomputation rather than reuse.**
- **Measured outcomes must remain traceable to committed fixtures and reproducible checks.**

```text
Aethel Node intelligence
Goal selection · strategy selection · verification · experience reuse

                         ↕

Multiscale execution fabric
CPU — general-purpose      GPU — parallel compute      TPU — tensor compute

                         ↕

Verified memory + bounded convergence
Reuse evidence when workload, conditions, and correctness checks match.

                         ↕

4D-SCP / virtual-chip hardware substrate
State representation · specialized execution · hardware verification
```

### What changed on 2026-12-02

The 2026-12-02 merge records the isolated **BarrierNode v1** result: a finite 1-to-0 contracting-barrier comparison between Arm C (untouched Adaptive v4) and Arm E (Adaptive v4 plus the barrier) on fresh seeds. The pre-registered run was **MET** at a leverage ratio of **2.749997738927528**. Every barrier-loop cost remained inside Arm E’s sequential total.

This moves the project from a general verified-memory proposition toward an experimentally bounded mechanism for reducing repeated computation. It is promising evidence of a reuse mechanism, but it does not establish broad or universal compounding. The claims remain constrained to the specified workload, fixture, correctness criteria, and run protocol.

**Verdict: MET** — BarrierNode v1 produced a 2.75× leverage ratio over Adaptive v4 (Arm C vs Arm E), with the comparison and proof pages preserved in the repository.

> This result is software and simulation evidence. It does not by itself demonstrate a fabricated or programmed physical circuit, a measured hardware device, or customer production savings.

## Product scope

- **Aethel Node:** the optimization, bounded-execution, and evidence-retention engine.
- **Shiyan DAP:** the user-facing product and demonstration environment.
- **Compute / Silicon:** the first commercial proof area, focused on workload characterization and semiconductor/FPGA research.
- **4D state compression (M1–M5):** a software capability used by the production experience and proof pipeline for configured tenants.
- **4D-SCP:** an isolated research track exploring compressed-state computation in software models and Verilog RTL. It is not connected to production routes.

The customer journey is available through [assessment](https://shiyan-dap.vercel.app/assess), [characterization](https://shiyan-dap.vercel.app/journey/characterize), [optimization](https://shiyan-dap.vercel.app/journey/optimize), [proof](https://shiyan-dap.vercel.app/journey/prove), and [deployment or handoff](https://shiyan-dap.vercel.app/journey/deploy). The [Computational Improvement Proof](https://shiyan-dap.vercel.app/workbench/compute-proof) presents evidence and its limits.

Any pricing shown in the product is a **proposed test hypothesis**, not an established rate. Paid pilots or commercial licenses require a separate agreement; see [LICENSE](LICENSE).

## Evidence and boundaries

The project distinguishes implemented production capabilities from research prototypes and simulated results. Claims should be traceable to committed fixtures, reports, and reproducible checks. A successful simulation or synthesis estimate is not a physical-device measurement or a customer outcome.

- The Level 4 plant remains the authoritative execution and verification path; commercial and research surfaces do not modify it.
- Production records, proofs, and anchors are tenant-scoped.
- Workbench and customer-facing proof surfaces are inspect-only or human-in-the-loop.
- Demonstration and benchmark data may be synthetic or fixture-based; it is labeled as such.
- This is not a clinical product, makes no clinical claims, and handles no PHI.

## Aethel Virtual Silicon

**Architecture status:** The integrated Aethel Virtual Silicon stack remains a proposed architecture, not yet implemented as hardware. The repository records software-simulation milestones through V1.4. V1.4 is the current software milestone, and V1.5 hardware correspondence remains proposed.

Live page: [Aethel Virtual Silicon](https://shiyan-dap.vercel.app/workbench/virtual-silicon) (route [/workbench/virtual-silicon](/workbench/virtual-silicon)).

| Component | Correct current status |
|-----------|------------------------|
| V1.0 | Recorded |
| V1.1–V1.3 | Recorded, including amendments |
| V1.4 | Current software milestone |
| V1.5 | Hardware correspondence proposed |
| 4D-SCP | Research prototype |
| Physical board power | Unmeasured |
| Acquisition gate | Locked, 0 of 5 |

### Scope

- **Topology:** Each simulated cell has four vertices and six declared edges.
- **Execution:** The software experiments combine bounded computation, multiscale state processing, and verified-memory policies. Aethel Node provides the proposed orchestration.
- **Hardware boundary:** The 4D-SCP path remains a labeled stub in these experiments. The repository has not built or benchmarked the integrated hardware stack, and it has not measured board power.
- **System boundary:** The proposed Level 4 on this page is Aethel Node orchestration. It does not replace or write to the Level 4 plant.

### Build and evidence record

| Milestone | Engineering scope | Status |
| --- | --- | --- |
| V0-V0.6 | Simulate one cell, then test coupling, skip-and-recovery, miss-rate bins, declared-edge multi-cell work, edge nodes, and adaptive execution. | Recorded software experiments. |
| V0.7-V0.8 | Test cell composition and a two-level supercluster with 16 cells. | Recorded software composition experiments. |
| V0.9-V1.0 | Test adaptive execution and persistent, recursively verified memory on the simulated supercluster. | Recorded software experiments; V1.0 is recorded. |
| V1.1-V1.3 | Calibrate candidate strategies and select by verified proxy cost (V1.1), choose actions from a learned, verification-gated cost table (V1.2), and test the hierarchy against the optimized Level 0 baseline (V1.3). | Recorded, including amendments. The original V1.1, V1.2, and V1.3 results remain NOT MET; each amendment is recorded separately. |
| V1.4 | Scale the Level 1 advantage and test Level 2 composites on pre-declared workloads, chosen by a frozen expected-cost policy. | Current software-simulation milestone. |
| V1.5 | Establish hardware correspondence. | Proposed; not implemented. |

**Latest evidence:** V1.4, the current software milestone, is recorded on the live page with its sealed preregistration, fixture, and replay command. The original V1.1, V1.2, and V1.3 results remain **NOT MET** as history, and their amendments are recorded separately. Costs are proxy operation counts, not market prices. None of these software results demonstrates a hardware speedup or customer savings.

> This is a proposed architecture, not an established performance theorem.

NVIDIA Blackwell is an architectural reference for organizational principles only: dual-die coordination, specialized engines, high-speed interconnect, and reliability. This proposal is not a copy of the physical layout. It is not a physical chip. It does not compete with or replace NVIDIA Blackwell or Google's TPU.

The acquisition gate remains LOCKED, 0 of 5. The experiments make no clinical claims and handle no PHI. Existing Adaptive v4, BarrierNode v1, and 4D-SCP RTL simulation results remain separate software-simulation evidence; they are not results of this proposed Virtual Silicon stack.

## 4D-SCP: readable research summary

**Status: research prototype; unwired from production.** 4D-SCP (Four-Dimensional State Compression Processor) investigates whether changing state representation can be encoded, decoded, and processed efficiently. The work includes an integer software reference model, golden test vectors, Verilog implementations, simulation checks, and FPGA synthesis/place-and-route studies.

The version history is a progression of engineering experiments, not a claim that every version is a production-ready processor:

- **Reference model and initial decoder (v0.1–v0.1.12):** established integer-based encoding/decoding behavior and checked it against golden vectors. Early decoder variants covered temporal data and declared relations, with unsupported formats rejected rather than silently misread.
- **Wider interfaces and encoding (v0.1.13–v0.1.16):** explored processing multiple bytes or values per cycle and added encoder variants, including pipelined designs. Results compare cycle counts and tool estimates across tested configurations; they do not establish energy savings.
- **Decoder scheduling (v0.1.17):** shortened the decoder issue path and checked it against the earlier implementation. Recorded FPGA figures are synthesis/place-and-route estimates, not measurements from a programmed board.

The checks use synthetic or hand-authored fixtures. Bit-exact means the simulated RTL output matches the reference model for the tested vectors; it does not mean the design has been validated in deployed hardware. FPGA resource and timing numbers are tool-dependent estimates. **Power has not been measured on a physical board, and 4D-SCP is not wired into production routes.**

For technical detail and reproducibility, see the [4D-SCP architecture](docs/design/4d-scp-architecture.md), the [RTL guide](hw/scp4d/README.md), and run `npx tsx scripts/check-scp4d-all.ts` from a local checkout.

### Later 4D-SCP experiments

Later work tests event-driven and full-scan strategies, hybrid selection, and a Verisa UART bitstream. Some fixture suites report bit-exact results and improved simulated wall-clock time against specified baselines. These results remain workload- and fixture-specific; they do not establish general performance, power efficiency, or physical validation. The bitstream is awaiting a real-board run. See the [virtual-chip evidence](docs/virtual-chip.md) and the versioned reports under `fixtures/scp`.

## Production state-compression capability

The production software state-compression engine is distinct from 4D-SCP RTL. Its M1–M5 work covers a lossless core, per-tenant reading, bounded windows, append-only persistence, and an optional proof-export field with chain-head anchoring. The feature is opt-in and its writes use explicit commands; consult [the design notes](docs/design/4d-state-compression.md) before operating it. 4D-SCP is not imported by the production path.

## Verification and development

Install dependencies with `npm ci`. Useful checks include:

```bash
npm run lint
npm run typecheck
npm run build
npx tsx scripts/check-scp4d-all.ts
npm run check:universal-improvement
npm run check:isaaclab-robotics
npm run check:virtual-silicon
```

Pull requests and pushes to `main` run lint, type checking, and a production build in GitHub Actions.

The SCP suite runs the committed checks and reports failures or drift. A simulator and FPGA tools are needed to reproduce the corresponding hardware-track measurements; without them, checks may validate committed reports rather than rerun hardware simulation or place-and-route.

## Commercial evaluation

Prospective customers and hardware partners can inspect the code, review the evidence, and discuss a scoped workload assessment or pilot. A credible pilot should define the workload, baseline, correctness criteria, measurement procedure, and acceptance threshold before optimization begins. Only reproducible results that meet the agreed criteria should support a commercial claim.

Commercial use, production deployment, integration, or licensing is governed by [LICENSE](LICENSE) and any separate written agreement. No pricing or performance claim in this README should be read as a guarantee.

## External context

The bounded-convergence and experience-reuse principles align with broader research on bounded recursive self-improvement and evidence-aware autonomous operation:

- [Recursive Self-Improvement in AI: From Bounded Self-Refinement to Verification Hierarchies](https://arxiv.org/abs/2607.07663)
- [Behavioral self-monitoring for autonomous Earth-observation agents](https://arxiv.org/abs/2610.18548)
- [Toward Self-Improving Robotic Agents: From Interaction Experience to Reusable Manipulation Capabilities](https://preprints.org/manuscript/202610.3088/v1)
- [NASA: Model-Based Software Engineering for Autonomous Systems with Reuse](https://ntrs.nasa.gov/api/citations/20205000437/downloads/20205000437.pdf)
- [IEEE P2817: Autonomous Systems verification draft](https://standards.ieee.org/ieee/p2817/11141/)

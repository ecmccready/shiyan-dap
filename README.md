# Shiyan DAP — Powered by Aethel Node

**More verified useful computation from every unit of system cost.**

**Shiyan DAP** is a verifiable compute-optimization and distributed-execution control plane for enterprise compute buyers, silicon and infrastructure teams, and agent-ecosystem partners. It is built to solve the **compute cost problem**: getting more correct, independently checked work out of the full cost a workload actually incurs.

Behind it is **Aethel Node**, our proprietary, recursively improving engine for execution, verification, and computational-geometry optimization. Every claim Shiyan makes is anchored to one measurable commercial metric:

$$
\text{Value} = \frac{\text{Verified useful computation}}{\text{Compute} + \text{Memory} + \text{Network} + \text{Coordination} + \text{Overhead}}
$$

**Why this matters alongside raw hardware.** Faster chips raise peak throughput, but a real distributed workload also pays for moving data through memory, exchanging it across the network, waiting at barriers, and starting and coordinating workers. Those costs sit between the workload and the hardware, and they are where much of a compute budget quietly goes. Shiyan measures all five cost terms together, credits only work that an independent check confirms, and turns each verified run into a reusable execution strategy. The result is a software path to efficiency that complements hardware investment rather than waiting on it.

**Live product:** [https://shiyan-dap.vercel.app](https://shiyan-dap.vercel.app)
**Compute Studio:** [https://shiyan-dap.vercel.app/workbench](https://shiyan-dap.vercel.app/workbench)
**Repository:** [https://github.com/ecmccready/shiyan-dap](https://github.com/ecmccready/shiyan-dap)

---

## Compute/Silicon first: a three-stage commercial sequence

**Stage 1 — Compute & Silicon (front-page core).** The first commercial vertical is compute optimization. The promise to a buyer is deliberately specific: **demonstrate repeatable, independently verified net compute improvement on the customer's own real workload before any paid conversion.** The customer brings a workload and an outcome requirement. Shiyan characterizes it, selects and runs execution strategies on the live CPU substrate, checks every result against an independent oracle, accounts for the full system cost, and delivers sealed evidence the customer can audit.

**Stage 2 — Telemetry, cryptographic lineage, and fail-closed governance (horizontal from day one).** Full-cost accounting, SHA-256 sealed receipts, tamper-evident Merkle lineage, tenant isolation, and fail-closed acceptance gates ship alongside the first vertical. They are what make a proof reviewable by a customer's own engineers, and they are reusable by every later vertical.

**Stage 3 — Physical AI / Robotics and other adjacent verticals (separate reuse paths).** The same verified engine can extend into Physical AI / Robotics and other domains as distinct vertical areas. They stay separate from the Compute/Silicon front page and are expansion directions, not claims of deployed products.

---

## The agent-acquired workload → verified improvement loop

Two consecutive sequences on `main` connect distributed execution to the agent-acquisition growth model: the **Distributed Compute Fabric (M328–M347)** and the **Agent-Acquired Distributed Workload Loop (M348–M367)**. Together they let an agent-submitted distributed workload be admitted, understood, executed well, and improved from verified results.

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

## The commercial path: assessment → proof → pilot / license

Shiyan is designed so a buyer decides on evidence from their own workload, not on a vendor benchmark.

1. **Commercial entry / agent intake.** A compute or infrastructure team, or a partner agent, brings a scoped workload and its correctness requirements. Start at [the live product](https://shiyan-dap.vercel.app) or the [assessment surface](https://shiyan-dap.vercel.app/assess).
2. **Workspace A.** The workload is provisioned, characterized, and matched with candidate strategies, including verified priors from earlier workloads.
3. **Workbench B.** Candidate strategies run on the live `CPU_LIVE` substrate and constraints are discovered from real measurements.
4. **Verified proof pack.** Results are checked by the independent oracle, charged for full system cost, and sealed. Review them on [`/workbench/proof`](https://shiyan-dap.vercel.app/workbench/proof).
5. **Acceptance gate.** The customer reviews the proof against agreed criteria on [`/workbench/acceptance`](https://shiyan-dap.vercel.app/workbench/acceptance).
6. **Pilot / paid license.** Conversion proceeds only with human commercial approval, under the terms of a pilot or license. See [`/workbench/pilot`](https://shiyan-dap.vercel.app/workbench/pilot) and [`/workbench/offer`](https://shiyan-dap.vercel.app/workbench/offer).
7. **Back to Workspace A.** Accepted, verified results return to Workspace A, where they compound into playbooks and priors for the next workload.

**Honest status.** No live customer run has completed yet, so customer savings remain `UNMEASURED_UNTIL_CUSTOMER_RUN`. Automated billing and automated merge are disabled (`autoBillingAllowed: false`, `autoMergeAllowed: false`), and human commercial approval governs conversion. The acquisition gate remains `LOCKED (0 of 5)`.

---

## Competitive positioning: system Value, not peak chip throughput alone

| | Pure physical-compute upgrades | Shiyan DAP / Aethel Node |
| --- | --- | --- |
| **What is optimized** | Peak throughput of the chip | All five conserved cost terms: compute, memory, network, coordination, and overhead |
| **Where efficiency comes from** | New hardware generations and capacity | Execution strategy chosen for the workload's measured constraints, verified on the live substrate |
| **How claims are supported** | Vendor benchmarks | Independent replay oracle, zero-residual cost accounting, and SHA-256 sealed, tamper-evident lineage |
| **What compounds over time** | Installed hardware | A content-addressed registry of verified playbooks that warm-starts later workloads |
| **Relationship to hardware** | Replaces or adds capacity | Complements existing CPU capacity; no fabrication or capital-equipment lock-in |

- **System-level Value.** Distributed jobs lose cost to spawn overhead, barriers, memory movement, and communication. Optimizing the whole denominator captures structural efficiency that a hardware upgrade alone does not address.
- **A compounding software asset.** Every verified workload can add a reusable prior to the playbook registry, lowering the search cost for the next one, with re-verification on the target workload required before reuse counts.
- **Fail-closed honesty as defensibility.** Unverified results receive no credit, simulation can never override a live CPU result (`canOverrideCpuGate: false`), and sim-to-real disagreement is reported rather than hidden. Enterprise reviewers can audit the evidence themselves.
- **Open-ended recursive improvement.** The recursive `self()` search treats any current result as a starting point for the next verified improvement, not a fixed ceiling (`noExternalCeilingAssumed: true`).

---

## Evidence boundaries

We would rather state plainly where the platform stands than overstate it.

| Boundary | Current status |
| --- | --- |
| Live customer execution substrate | `CPU_LIVE` is the sole live substrate (Node `worker_threads` + `Atomics`) |
| GPU / TPU / FPGA / ASIC / HBM / RDMA | `NOT_AVAILABLE` |
| Virtual Silicon Foundry (`CELL → CLUSTER → GLOBAL`) | Strictly `SIMULATION_ONLY` (`evidenceOnly: true`, `canOverrideCpuGate: false`); appears only as added evidence in proof and acceptance |
| 4D-SCP | `STUB_ONLY` |
| Physical chip | `NOT_ESTABLISHED` |
| Acquisition gate | `LOCKED (0 of 5)` |
| Customer savings | `UNMEASURED_UNTIL_CUSTOMER_RUN` |
| Physical board | `"needs real board"` |

```text
CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".
```

Internal verification-gate measurements in this repository are controlled engineering evidence. They are not customer results, not a guarantee of customer savings, and not a physical-hardware benchmark. This is not a clinical product, makes no clinical claims, and handles no PHI.

---

## Start with a scoped assessment

**For compute and infrastructure teams.** Bring one real workload and the outcome you care about. We scope an assessment, run it through verified `CPU_LIVE` execution, and hand you a sealed proof pack you can audit before deciding on a pilot or license.

**For agent-ecosystem partners.** Submit distributed workloads through the agent intake path and follow each one from constraint discovery to verified strategy and proof, with every boundary above kept intact.

- Explore the live product: [https://shiyan-dap.vercel.app](https://shiyan-dap.vercel.app)
- Open the Compute Studio: [https://shiyan-dap.vercel.app/workbench](https://shiyan-dap.vercel.app/workbench)
- Review proof and acceptance: [`/workbench/proof`](https://shiyan-dap.vercel.app/workbench/proof) · [`/workbench/acceptance`](https://shiyan-dap.vercel.app/workbench/acceptance)
- Pilot path: [`/workbench/pilot`](https://shiyan-dap.vercel.app/workbench/pilot)

Commercial use, pilots, and licensing are governed by [LICENSE](LICENSE).

---

## Technical reference and developer quickstart

### Architecture at a glance

- **Verified execution and cost accounting (`CPU_LIVE`).** Multi-worker execution adapters, a conserved 5-term system Value ledger (M328), and an independent replay oracle (M351), with regime-aware calibration across 12 `CPU_LIVE` workload classes (M310, M311, M331).
- **Virtual Silicon Foundry (`SIMULATION_ONLY`).** Multiscale topology, collective congestion, memory-hierarchy, and coordination fault-envelope simulators (M333–M336, M354), with sim-to-real falsification (M337, M357).
- **Recursive optimization and lineage.** Monotone verified `self()` discovery (M338, M358), strategy memory and playbooks (M339, M356, M359), and Merkle lineage (M340, M360).
- **Commercial pipeline.** Workspace A and Workbench B under the canonical `aethel.execution/1` protocol (M172), unified Proof & Acceptance surfaces (M174, M177), and the agent-acquisition conversion bridge (M361).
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

Every milestone check lives in [`scripts/`](scripts/), and milestone notes live in [`docs/`](docs/). GitHub Actions `validate` runs lint, type checking, and the functional M181–M252, M307–M309, and P0 gates on every pull request.

---

## Trajectory

Software: Level 4 plant + M1–M5 4D state-compression engine remain the production core. Commercial surfaces (compute-proof, offer, journey, pilot) convert after measured proof. Payment follows verified improvement.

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

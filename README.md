# Shiyan — Powered by Aethel Node

**Bring your workload. Design your chip. Prove your architecture. Improve it recursively. Share or commercialize what you create.**

**Compute / Silicon** is Shiyan's first commercial product and front door. It is built around one problem — the compute cost problem — and one measure: **Verified useful outcomes / Total compute cost**.

Behind it is **Aethel Node**, our proprietary, recursively improving engine for execution, verification, and computational-geometry optimization. One engine, compounding across every vertical we enter.

**Live product:** https://shiyan-dap.vercel.app
**Repository:** https://github.com/ecmccready/shiyan-dap

## Three capabilities, one platform

### 1. Compute Optimization Platform

Enterprises run real `CPU_LIVE` workloads through **Workspace A** (recursive intelligence) and **Workbench B** (verified execution). Each run returns a cryptographically sealed receipt and a measured result in **Verified useful outcomes / Total compute cost**, checked against a declared baseline and correctness criteria. Outcomes are evidence-driven: only reproducible results that meet agreed criteria support a commercial claim.

### 2. Virtual Silicon Foundry

Anyone can declare a workload, synthesize competing virtual chip architectures — tetrahedral, recursive Sierpiński tetrix, and dynamic multiscale computational geometry — evolve them recursively head-to-head, and certify the winners against independent reference oracles.

**No physical board prerequisite. No manufacturing prerequisite.**

### 3. Reusable Design Network

Verified virtual chip architectures become cryptographically addressed, forkable, commercially licensable assets. Publish a design, let others fork and improve it, and keep a verifiable lineage from every improvement back to its origin.

## How it improves recursively

1. A workload is declared with its correctness requirements.
2. Candidate strategies and architectures compete and are measured.
3. Independent oracles certify the result, and a sealed receipt records it.
4. Verified experience is retained and reused only within its proof boundary.
5. The next generation starts from the best verified design — and improves it again.

## Expansion trajectory: one Aethel Node, cleanly separated verticals

**Compute / Silicon** (front door and multi-domain generalizer) → **Physical AI / Robotics** → **Telematics / Governance**

Each vertical stays cleanly separated in its own area, while every vertical compounds the same underlying Aethel Node.

## Depth of opportunity for others

- **Enterprises and compute buyers:** Submit live CPU workloads, verify outcomes against independent oracles, audit sealed receipts on [`/workbench/proof`](https://shiyan-dap.vercel.app/workbench/proof) and [`/workbench/acceptance`](https://shiyan-dap.vercel.app/workbench/acceptance), and convert on verified economics.
- **Independent chip and architecture designers:** Design, benchmark, independently certify, publish, fork, and license workload-defined virtual chip architectures — without waiting for a physical board or a foundry tape-out.
- **Researchers and builders:** Fork sealed topologies, test multiscale computational geometry and learned metric controllers against reproducible verification gates (V1.5, M172–M179), and contribute verifiable improvements.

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

Milestone details live in [`docs/`](docs/).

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

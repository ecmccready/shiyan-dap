# Software-Native Autonomous Convergence Foundation (`aethel.convergence/1`)

## Purpose & Architectural Positioning

Physical silicon is not the immediate ceiling for Shiyan DAP's commercial execution stack. Both live CPU execution paths—Shiyan-hosted CPU (Customer Execution v1 Phases 1–8) and customer-hosted outbound BYOB CPU (Phase 9)—are verified end-to-end on Production across all five deterministic integer workload families (`int-matmul`, `int-gram`, `int-sort`, `modp-convolution`, `modp-poly-square`).

This foundation establishes the software-native autonomous convergence stack that compounds verified CPU throughput and auditability directly in software without requiring external hardware, new API routes, or database schema changes.

- **Contract version:** `aethel.convergence/1`
- **Scope of this PR:** Pure TypeScript library (`src/lib/autonomous-convergence/`), reproducible CPU-native benchmark & acceptance script (`scripts/benchmark-cpu-convergence.ts`), and this phased roadmap.
- **Zero new API endpoints, zero DB migrations, zero edits to sealed paths.**
- **Zero hardware or savings claims:** All measurements come from real local CPU execution; no silicon, GPU, TPU, FPGA, ASIC, or achieved-savings claims are made.

---

## Five Software-Native Autonomy Pillars

### 1. Unified Execution Loop (`src/lib/autonomous-convergence/loop.ts`)
A single deterministic execution pipeline operates identically across `cpu-hosted` and `cpu-byob` provenance tags:
1. **Generate / bind input:** Deterministically materialize the workload input from `aethel-v1/workloads` and compute its canonical `inputSha256`.
2. **Select execution arm:** Query the autonomous decision engine for the arm and canonical decision provenance hash.
3. **Execute on live CPU:** Run the selected arm on real CPU and measure real execution time in milliseconds.
4. **Verify via BarrierNode:** Confirm exact output length, structural invariants, correctness certificate, bit-for-bit integer equality against the baseline reference, and SHA-256 match.
5. **Update cross-workload memory:** Record verified/rejected outcome and measured CPU cost into tenant-scoped memory.
6. **Emit immutable trace:** Chain each step's canonical hash with `prevTraceHash` to produce an auditable execution ledger trace.

### 2. BarrierNode Generalization (`src/lib/autonomous-convergence/barrier-node.ts`)
Generalizes exact integer verification across all five live CPU workload families:
- `int-matmul`: exact `n * n` length, Freivalds certificate, bit-for-bit reference equality, SHA-256 match.
- `int-gram`: exact `n * n` length, symmetry invariant over Z/2^32, certificate, bit-for-bit reference equality, SHA-256 match.
- `int-sort`: exact `n` length, monotonic non-decreasing invariant, multiset fingerprint certificate, bit-for-bit reference equality, SHA-256 match.
- `modp-convolution` & `modp-poly-square`: exact `2n - 1` length, all coefficients strictly in `[0, MOD_P - 1]`, Horner evaluation certificate, bit-for-bit reference equality, SHA-256 match.

No candidate output is ever marked `verified: true` on trust or hash-only self-attestation. Every unsafe arm, single-bit tamper, and length truncation is deterministically rejected.

### 3. Autonomous Decision Engine (`src/lib/autonomous-convergence/decision-engine.ts`)
Deterministically optimizes the primary software-native objective:

```text
Objective = Verified useful outcomes / Total compute cost (CPU ms)
```

Key safety and audit properties:
- **Zero randomness:** No `Math.random()` or non-deterministic tie-breaking; ties break deterministically by candidate arm declaration order.
- **Bounded exploration:** Every non-quarantined safe arm is evaluated `minObservationsPerArm` times before exploitation, with periodic deterministic runner-up re-probes (`reprobeInterval`).
- **Quarantine & fallback safety:** Any arm that triggers a BarrierNode rejection (`rejectedCount >= maxRejectionsBeforeQuarantine`) is immediately quarantined; if no candidate remains eligible, execution falls back to the family's declared `baselineArm`.
- **Canonical provenance:** Every selection emits a SHA-256 `decisionHash` over the full candidate score snapshot and selection reason.

### 4. Cross-Workload Memory (`src/lib/autonomous-convergence/memory.ts`)
Pure, deterministic, tenant-scoped memory indexed by:
```text
(tenantId, family, sizeBucket, structuralSignature)
```
- **Strict tenant isolation:** Queries, exports, snapshot hashes, and cross-family transfer priors never cross `tenantId` boundaries.
- **Same-tenant cross-family transfer:** Uses each family's declared `transferSource` (`int-matmul -> int-gram`, `modp-convolution -> modp-poly-square`) to prioritize verified high-efficiency arms on cold-start contexts within the same tenant.
- **Zero persistence coupling:** Operates purely in memory in Phase 1; zero DB writes and zero Level 4 coupling.

### 5. Reproducible CPU-Native Benchmarks (`scripts/benchmark-cpu-convergence.ts`)
Offline acceptance harness executing real CPU workloads across all five families, reporting:
- Static baseline vs. unified convergence loop real measured CPU milliseconds and `Verified useful outcomes / Total compute cost`.
- 100% verified outcome rate across all convergence runs.
- 100% rejection across 15 tampered probes (3 per family: unsafe arm, single-bit flip, length truncation).
- Deterministic replay hash equality (`decisionHash`, `memorySnapshotHash`, `finalTraceHash`) and strict tenant isolation assertions.

---

## Phased Roadmap & Explicit Approval Gates

| Phase | Scope | Endpoints / Migrations | Approval Gate |
| --- | --- | --- | --- |
| **Phase 1 (This PR)** | Pure `src/lib/autonomous-convergence/` library, architecture doc, and reproducible CPU-native benchmark harness | **0 endpoints, 0 migrations** | Standard PR review + CI + offline acceptance checks |
| **Phase 2 (Future)** | Read-only Workbench B & Proof integration surfacing convergence trace summaries beside verified CPU runs | **0 migrations**; optional read-only route only if approved | Explicit owner approval before adding any UI route or API surface |
| **Phase 3 (Future)** | Append-only PostgreSQL persistence for tenant-scoped convergence memory snapshots and trace chains | New additive Neon migration + RLS/tenant-scoped endpoints | Explicit owner approval + pre-flight DB review + zero mutation triggers |
| **Phase 4 (Future)** | Multi-runner BYOB + hosted CPU policy routing under explicit tenant SLA budgets | Additive scheduler integration | Explicit owner approval + multi-tenant isolation & billing boundary audit |

---

## Sealed Boundaries & Claim Discipline

- Sealed paths remain completely untouched (`src/lib/level4/**`, `hw/scp4d/**`, `src/scp/**`, `src/lib/aethel-v1/**`, `src/lib/aethel-exec/**`, `src/core/**`, `reports/**`, `src/acv/**`, `fixtures/**`, `db/migrations/**`, `src/lib/customer-execution/**`).
- Virtual Silicon results remain simulation-only evidence and never gate live CPU execution or autonomous arm selection.
- 4D-SCP remains stub-only until real physical hardware and preregistered co-simulation gates are met.

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

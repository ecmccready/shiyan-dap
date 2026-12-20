# M177 — Unified Proof & Acceptance Evidence v2 (`aethel.unified-proof-evidence/2`)

## Overview
M177 adds a strictly read-only, browser-safe Proof & Acceptance evidence card (`<UnifiedProofEvidenceV2Card />`) mounted beside M174's `<UnifiedProofEvidenceCard />` and route-gated **strictly** to `/workbench/proof` and `/workbench/acceptance`.

It surfaces sealed **M175** (Cross-Family Generalization v2 + host CPU calibration reference) and sealed **M176** (Virtual Silicon Foundry & Reusable Design Network) while preserving M172–M176, V1.5, Tetrix, and PR #169 100% intact with zero sealed-path edits, zero DB migrations, and zero new API routes.

## Two Strictly Separated Panes
1. **Pane 1 — `CPU_LIVE` (`liveCustomerEligible: true`) — M175 Cross-Family Generalization v2:**
   - Sealed bundle SHA-256: `613737f1fcd67d62b768eeff242b591d21a75f6d68291676be53d67effd6a074`
   - Frozen transfer model SHA-256: `bec06b566d59c4846c346d6043b9f4cf5e248ff30736a7227b3f6f14f8552806`
   - `4` disjoint train families vs `4` unseen held-out families (`8` unseen shapes), `8/8` oracle-best hits, `8/8` exact Int32 + SHA-256 matches via `independent-reference-oracle/1`, mean improvement `97.883277x` (min `4.629145x`, max regret `0`).
   - Sealed host CPU calibration reference (`66.136 ms` baseline vs `6.481 ms` zero-shot, `10.205x` wall / `11.047x` CPU speedup, Spearman `0.861765`, pairwise concordance `0.858333`, `8/8` beating/matching baseline), explicitly labelled as live CPU execution calibration evidence only (never achieved customer savings).
2. **Pane 2 — `VIRTUAL_SILICON_SIMULATION_ONLY` (`liveCustomerEligible: false`, `physicalBoardRequired: false`) — M176 Virtual Silicon Foundry & Reusable Design Network:**
   - Labelled *Research & Added Evidence Only · Zero Physical-Board Prerequisite*.
   - Sealed bundle SHA-256: `7633239a662eeca136a772aa37da69321d228cc50f23d075edb7130407fbf2eb`
   - Registry manifest SHA-256: `6f99403dbdda7468bcb239200f87274fd536dc51a73b7fabf9e011b01156453e`
   - `5` published sealed design assets, `5/5` certified via `independent-foundry-oracle/1`, `3/3` tamper and `3/3` unbounded-workload rejections, `0` `CPU_LIVE` ledger contamination.
   - **Compute / Silicon primary arena champions** (vs `flat_mesh_baseline`): `5.15x` (`compute-sparse-tensor-v1`), `6.48x` (`compute-relational-graph-v1`), `7.38x` (`compute-sparse-tensor-scaled-v2`, verified cryptographic fork lineage `shiyan-chip-compute-sparse-v1 -> shiyan-chip-compute-sparse-scaled-v2`).
   - **Cleanly separated vertical descriptors**: `physical_ai_robotics` (`2.96x`), `telematics_governance` (`4.14x`).

## Cross-Milestone Seal Continuity Index
Links the complete sealed chain on one read-only surface: M172 (`8ba70d98…`), M173 (`f0705078…`), M174 (`ec0101a5…`), M175 (`613737f1…`), M176 (`7633239a…`), V1.5 (`1568b0c7…`), Tetrix (`0f25c0bd…`), and PR #169 (`822f611f…`).

## Verification
```bash
npx tsx scripts/check-m177-unified-proof-evidence-v2.ts
npx tsx scripts/check-m177-unified-proof-evidence-v2.ts --json
```

## Immutable Boundary Strip
CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

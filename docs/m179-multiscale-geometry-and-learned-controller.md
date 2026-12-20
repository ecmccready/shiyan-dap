# M179 — 5-Scale Multiscale Computational Geometry & Learned Metric Controller (`aethel.multiscale-geometry/1`)

> **Immutable Truth & Substrate Boundary:**
> CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

## Overview

M179 extends M178 (`aethel.warp-geometry/1`) strictly additively — with zero edits to M178 or any prior sealed milestone (M172–M178, V1.5, ACV 2.7/2.8, Level 4, RTL) — along two foundational axes:

1. **5-Scale Coupled Computational Geometry Hierarchy:**
   - **Scale 1 — `operation` (4 nodes):** Micro-op fusion, operand locality, and reduction-tree affinity.
   - **Scale 2 — `processing_unit` (6 nodes):** Compute-unit lane grouping and register/local-scratchpad affinity.
   - **Scale 3 — `interconnect_memory` (8 nodes):** NoC corridor contraction, cache/bank hop reduction, and congestion dilation.
   - **Scale 4 — `whole_chip` (16 nodes):** Global tetrahedral/tetrix cluster coupling across chip regions.
   - **Scale 5 — `physical_board_calibrated` (Schema & Fail-Closed Guard Only):** Explicitly bounded with `boardStatus: "NEEDS_REAL_BOARD"`, `liveBoardMeasurementsPresent: false`, `physicalBoardRequired: false`, and `physicalChipStatus: "NOT_ESTABLISHED"`. All four hardware calibration slots (`thermal_envelope`, `power_delivery_impedance`, `off_chip_link_latency`, `clock_skew_bounds`) remain `UNMEASURED_NEEDS_REAL_BOARD`. Any attempt to ingest fabricated or uncertified physical-board readings fails closed (`REJECTED_FABRICATED_PHYSICAL_BOARD_CLAIM`).

2. **Deterministic Seeded Learned Metric Controller (`aethel-learned-multiscale-controller-v1`):**
   - Replaces exclusive reliance on M178's reactive hand-designed shaping rules with a deterministic, seeded parametric controller trained via coordinate descent strictly on a **4-workload training suite** (seed `1792026`).
   - Frozen after training (`frozenAfterTraining: true`, sealed `modelSha256`) and evaluated **zero-shot** on a **disjoint 4-workload held-out suite** (zero workloadId or familyId overlap; Compute/Silicon primary + cleanly separated `physical_ai_robotics` and `telematics_governance` descriptors).
   - Every predicted 4-scale metric tensor is projected strictly onto the bounded (`[0.25, 4.0]`), Cholesky symmetric positive-definite (SPD), and exact volume-conserved (`maxVolumeDrift = 0`) manifold so the learned controller can never produce unphysical or volume-cheating geometries.

## Independent Reference Oracle (`independent-multiscale-oracle/1`)

Zero shared solver internals with `scales.ts` or `controller.ts`. Independently certifies:
- Exact `Int32` + SHA-256 workload output equivalence across all 3 strategies (`static_fixed_geometry`, `m178_hand_designed_rules`, `learned_multiscale_controller`).
- Cholesky SPD, symmetry, bounds, and exact volume conservation across all 4 active virtual scales at every phase.
- Scale-5 `physical_board_calibrated` honesty invariants (`NEEDS_REAL_BOARD`).
- **4/4 Fail-Closed Negative Tamper Rejections:**
  1. `negative_non_spd_metric`
  2. `volume_conservation_cheat`
  3. `corrupted_output_checksum`
  4. `fabricated_physical_board_claim`

## Verification Command

```bash
npx tsx scripts/check-m179-multiscale-geometry.ts
npx tsx scripts/check-m179-multiscale-geometry.ts --json
```

All 8 gates (`M1–M8`) must pass with deterministic bundle SHA-256 match across consecutive runs and zero drift on M172–M178, V1.5, and ACV 2.7/2.8.

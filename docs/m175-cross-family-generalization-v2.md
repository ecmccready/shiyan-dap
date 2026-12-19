# M175 — Cross-Family Generalization v2 (`aethel.generalization-v2/1`)

> CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

## Overview

M175 delivers **Cross-Family Generalization v2** for Shiyan's `aethel.execution/1` protocol, focusing on **solving the compute cost problem** under the core commercial metric **Verified useful outcomes / Total compute cost**.

It adds a strictly additive, zero-UI, zero-migration, zero-API-route library under `src/lib/execution-generalization-v2/` that proves three production capabilities on real host CPU workloads while preserving M172, M173, M174, and all sealed paths untouched:

1. **Zero-Shot Cross-Family Strategy Transfer (Frozen Model):**
   - Trains a SHA-256-sealed `CrossFamilyTransferModel` (`aethel.cross-family-transfer-model/1`) exclusively on 4 disjoint `TRAIN` CPU families (`train-sparse-matvec`, `train-dense-stencil-1d`, `train-key-aggregate`, `train-sparse-reach-weights`).
   - Freezes the model (asserting identical `modelSha256` before and after evaluation, zero retraining) and transfers strategy selections zero-shot to 4 strictly unseen `HELD_OUT` families and unseen shapes/sizes (`heldout-banded-spmv`, `heldout-2d-separable-filter`, `heldout-multikey-window-join`, `heldout-dag-critical-path`).
2. **Held-Out Independent Reference Oracle Verification:**
   - `src/lib/execution-generalization-v2/oracles.ts` contains completely independent, textbook brute-force reference implementations with zero imports from the candidate executor or transfer engine.
   - Every held-out zero-shot execution is verified bit-for-bit on `Int32Array` outputs and SHA-256 digests.
3. **Real Measured Host CPU Cost Calibration (Deterministic / Live Separation):**
   - `src/lib/execution-generalization-v2/calibration.ts` runs warm-up + measured repeats on the real host CPU via `process.hrtime.bigint()`, `process.cpuUsage()`, and `process.memoryUsage().rss`.
   - Raw wall-clock and CPU timings are reported honestly in `liveHostCalibrationTelemetry` (excluded from `bundleSha256`), while `deterministicPayload` + `bundleSha256` remain 100% byte-for-byte reproducible across repeated runs.

## Formal Certification Gates (`X1–X8`)

| Gate | Name | Requirement |
| --- | --- | --- |
| **X1** | Disjoint Split & Unseen Shapes | Zero overlap between train and held-out family IDs; unseen shapes; frozen `modelSha256` |
| **X2** | Zero-Shot Cross-Family Transfer Quality | Zero-shot improves Verified useful outcomes / Total compute cost over baseline with bounded regret vs oracle-best |
| **X3** | Held-Out Independent Oracle Verification | 100% (`N/N`) held-out executions pass `independent-reference-oracle/1` exact Int32 + SHA-256 match |
| **X4** | Real Measured Host CPU Cost Calibration | Positive `hrtime` + `cpuUsage` timings, monotonic concordance & Spearman correlation, real CPU speedup over baseline |
| **X5** | M173 Persistence, Cold Restart & Ledger Separation | `FileSystemExecutionRepository` + `OperatorExecutionBridge` cold restart exact match; zero cross-ledger contamination between `CPU_LIVE` and `VIRTUAL_RESEARCH_SIMULATION_ONLY` |
| **X6** | Bounded Resource Limits & Fail-Closed Guards | Oversized workload rejected by M173 budget, tampered transfer model fails closed to `baseline_scalar_scan`, virtual-claimed-as-live rejected |
| **X7** | Deterministic Certification Bundle | Two independent runs produce byte-identical `deterministicPayload` and identical `bundleSha256` |
| **X8** | Hygiene, Zero Drift & Boundary Compliance | Zero banned terms, zero TypeScript `any`, immutable hardware boundary strip intact, zero sealed-path edits |

## Verification Commands

```bash
npx tsx scripts/check-m175-generalization-v2.ts
npx tsx scripts/check-m175-generalization-v2.ts --json
npx tsc --noEmit
npm run lint
npm run build
```

# M194 - Multiscale Virtual Silicon Differentiation Workbench: Cell -> Cluster -> Global

Contract: `aethel.multiscale-virtual-chip/1`

## Purpose

M194 gives the first vertical (Compute / Silicon, front door COMPUTE_SILICON) a workbench-level
reference for how the modeled Virtual Silicon architecture differentiates across scales on the way
toward hardware: **CELL -> CLUSTER -> GLOBAL**. It pairs every modeled architectural profile with a
real, bit-exact verified **CPU_LIVE** baseline from the M180 deterministic kernels, and exports an
M191-compatible Proof / Acceptance annex that is strictly added evidence.

It strengthens, and never replaces, the customer pipeline (Commercial Entry -> Workspace A ->
Workbench B -> Proof -> Acceptance -> Paid conversion -> Workspace A).

## Files (strictly additive)

| File | Role |
| --- | --- |
| `src/lib/multiscale-virtual-chip/contract.ts` | Schema, scale tiers, topology specs, record types, honest boundaries, sealing helpers |
| `src/lib/multiscale-virtual-chip/evaluator.ts` | `MultiscaleVirtualChipWorkbench`: CPU_LIVE baseline, multiscale model, portfolio report, annex export, integrity check |
| `src/lib/multiscale-virtual-chip/http.ts` | Fail-closed HTTP runtime (M184 HMAC-SHA256 bearer identity, RBAC, tenant isolation) |
| `src/lib/multiscale-virtual-chip/index.ts` | Public exports |
| `src/app/api/v1/orchestrator/multiscale-virtual-chip/evaluate/route.ts` | `GET` / `POST` evaluation route |
| `scripts/check-m194-multiscale-virtual-chip.ts` | Verification suite M1-M8 |
| `docs/m194-multiscale-virtual-chip.md` | This document |

## Scale tiers (declared model constants, SIMULATION_ONLY_MODEL)

| Tier | Meaning | Modeled parameters |
| --- | --- | --- |
| `CELL` | Local compute tile | laneCount 8, localSramBytes 65536, cycleModelArithmeticIntensityOpsPerByte 4, localityFactor 0.9 |
| `CLUSTER` | Multi-cell mesh fabric | cellCount 16 (4x4 mesh), sharedScratchpadBytes 1048576, interCellHopPenalty 0.02, synchronizationOverhead 0.05 |
| `GLOBAL` | Multi-cluster fabric | clusterCount 16, fabricBisectionFactor 0.25, globalCoordinationOverhead 0.1, faultContainmentDomainCount 16 |

Nominal modeled parallel capacity relative to one CELL: CELL 1, CLUSTER 16, GLOBAL 256.

## Differentiation model

Workload structure is derived from explicit, deterministic formulas per family (no random numbers,
no wall-clock inputs):

| Family | Class | Operations | Memory footprint |
| --- | --- | --- | --- |
| `int-matmul` | COMPUTE_DENSE | n^3 | 4 * 3n^2 bytes |
| `int-gram` | COMPUTE_DENSE | n^3 | 4 * 2n^2 bytes |
| `int-sort` | COMPARISON_MEMORY | n * ceil(log2 n) | 4 * 2n bytes |
| `modp-convolution` | MODULAR_POLYNOMIAL | n^2 | 4 * (4n - 1) bytes |
| `modp-poly-square` | MODULAR_POLYNOMIAL | n(n+1)/2 | 4 * (3n - 1) bytes |

For each tier the modeled normalized cost is the sum of:

- **compute share** = 1 / nominal parallel capacity (ideal split)
- **local memory share** = (1 - locality) * (bytes / ops) * CELL cycle-model intensity, where locality
  depends on the working set per cell versus local SRAM and aggregate scratchpad fit
- **interconnect share** = mesh hop penalty * cross-partition dependency * exchange volume ratio
  (plus, at GLOBAL, cross-cluster bisection cost)
- **synchronization share** = synchronization / coordination overhead * log2(partitions)

`modeledRelativeScalingFactor(tier) = totalCost(CELL) / totalCost(tier)`, so CELL = 1.0.
Because interconnect and synchronization costs are explicit, CLUSTER and GLOBAL are always
sub-linear versus their nominal capacity; GLOBAL can fall below CLUSTER when coordination overhead
dominates at the modeled problem sizes. That is an honest model result, not a hardware measurement.

Each `ScaleEvaluationRecord` carries `modeledRelativeScalingFactor`, `modeledParallelEfficiency`,
`modeledMemoryLocalityRatio`, `modeledInterconnectOverheadRatio`, a cost breakdown,
`bottleneckClassification` (`COMPUTE_BOUND` | `MEMORY_LOCALITY_BOUND` | `INTERCONNECT_BOUND`),
and the paired CPU_LIVE baseline seal and measured outcomes/s.

## CPU_LIVE baseline

`evaluateFamily` runs the M180 baseline scalar strategy (`baseline_scalar`) for 3 repeats on the
real host CPU, measures CPU time with `process.cpuUsage()`, and verifies the output bit-exactly
against the independent M172 reference oracle. Core metric:
**Verified useful outcomes / Total compute cost** (outcomes/s). CPU_LIVE totals are reconciled
separately from the SIMULATION_ONLY model; simulation outputs are never counted as CPU_LIVE outcomes.
`includeCpuBaseline: false` is rejected (`CPU_LIVE_BASELINE_REQUIRED`) because every modeled
profile must be paired with a real CPU_LIVE reference.

## Integrity

The portfolio report is sealed with a canonical SHA-256 `reportSha256` (family profiles and scale
records carry their own seals). `verifyReportIntegrity` recomputes all seals and rejects any change,
including a 1-byte change, with `MULTISCALE_REPORT_TAMPER`. The CPU_LIVE baseline seal covers
correctness fields only (input/output digests, verification result), so it is bit-reproducible;
measured timings vary by host run.

## M191 Proof / Acceptance annex

`toProofAcceptanceAnnex(report, binding)` exports an annex with `substrate: "SIMULATION_ONLY"`,
`evidenceOnly: true`, `sourceRef`, `advisoryNote` and `boundCpuLiveProofSha256`, which
M191 `attachVirtualSiliconEvidence` accepts during `PROOF_EVIDENCE` / `ACCEPTANCE_REVIEW`.
It rejects: missing or invalid CPU_LIVE proof SHA-256, unverified proof, non-CPU_LIVE proof substrate,
`evidenceOnly: false`, `substrate !== "SIMULATION_ONLY"`, and tampered reports. The annex never
substitutes for CPU_LIVE proof or customer acceptance.

## HTTP API

`/api/v1/orchestrator/multiscale-virtual-chip/evaluate`

- `GET`: schema, honest boundaries, CELL / CLUSTER / GLOBAL topology specs, supported families
  (scope `orchestrator:read`).
- `POST`: body `{ workloadFamily?, tenantId?, includeCpuBaseline? }`. Omit `workloadFamily` or
  pass `"PORTFOLIO"` for all 5 families (scope `orchestrator:execute`, roles ADMIN / OPERATOR).
- `401` unauthenticated or invalid bearer, `403` cross-tenant or insufficient role, `422`
  invalid family or `includeCpuBaseline: false`, `400` non-object body.

The route is read-only evaluation: no persistence, no external communication, no billing.

## Hardware pathway requirements (all NOT_ESTABLISHED)

1. RTL synthesis of the modeled CELL / CLUSTER / GLOBAL fabric on a target implementation fabric.
2. Place-and-route with timing closure at the target clock.
3. Static timing, power and area sign-off against the synthesized netlist.
4. Tape-out or FPGA mapping followed by physical board bring-up: needs real board.
5. Independent physical measurement on the real board, compared bit-exactly with the CPU_LIVE baseline.

## Honest boundaries

- Every multiscale architectural metric is `SIMULATION_ONLY`, `evidenceOnly: true`,
  `SIMULATION_ONLY_MODEL`, `NOT_A_PHYSICAL_CHIP_BENCHMARK`. No GPU / FPGA / ASIC / silicon
  performance claim and no achieved-savings claim is made.
- CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon
  SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5)
  · Physical board remains "needs real board".
- Limits: topology constants are declared modeling assumptions, not silicon characterization; runs are
  controlled internal host CPU_LIVE runs, not customer production telemetry.

## Verification

```bash
npx tsx scripts/check-m194-multiscale-virtual-chip.ts
npx tsc --noEmit
npm run typecheck
npm run lint
npm run build
npx tsx scripts/check-acv-2-7-scp.ts
npx tsx scripts/check-acv-2-8-predictive.ts
```

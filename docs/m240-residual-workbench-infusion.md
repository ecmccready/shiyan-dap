# M240 - Workbench Network-Effect Residual Infusion Route

Contract: `aethel.residual-workbench-infusion/1`
Route: `GET /api/v1/orchestrator/residual-workbench-infusion` (read-only)

## Purpose

M240 infuses the Recursive Residual Virtual Chip evidence (M232-M236) into the
M225/M226 5-actor Endogenous ANT Workbench network-effect model as strictly
isolated `SIMULATION_ONLY` added evidence. It is purely additive: four new
files, zero edits to existing files, and the M226 ANT graph itself is unchanged.

## Actor infusion map

| ANT actor | Infusion role | Residual source |
| --- | --- | --- |
| Memory Archive M | Memory archive anchor (canonical root `33a3efb3...`) | M232 recursive self() optimizer |
| Control A | Recursive self() actor (portable model `8cd9f51c...`, grok_bot / grok_fast / hy4_deep) | M236 Bayesian active experiment selection |
| Actor Network N | Topological coordination | M234 workload-aware tetrahedral topology warping (K1/K2/K4/K8) |
| Workbench B | Commercial decision | M235 constrained 5-objective Pareto front |
| Marketplace Registry K | Proof / acceptance evidence | M233 residual calibration + held-out gate; M237 independent held-out workload validation |

M237 (independent held-out workload validation, PR #255) was merged into
`origin/main` (`b0daca43`) while M240 was being built, so the M240 branch was
rebased onto it and M237 is wired directly: verdict, disjointness, aggregate RMSE
reduction, risk-adjusted relative advantage A, worst family, 95% coverage and tail
stability are infused into Marketplace Registry K beside M233.

## Infusion edges

Five directed infusion edges close a coordination cycle:
Memory Archive M -> Control A (M232) -> Actor Network N (M236) -> Workbench B (M234)
-> Marketplace Registry K (M235) -> Memory Archive M (M233).

Each edge carries status `INFUSED_SIMULATION_EVIDENCE_NOT_CPU_LIVE_VERIFIED` and
`countedAsVerifiedCpuLiveAntEdge: false`. `verifiedAntEdges` counts infusion
edges whose carried source digest is a reproducible SHA-256; it is never a count
of verified CPU_LIVE ANT edges.

## Compounding coordination telemetry

- `activeResidualPillars`: 5 (M233, M234, M235, M236, M237)
- `informationGainRatio` = activeInfoGainNats / baselineInfoGainNats (M236 active vs sequential)
- `calibrationGainRatio` = held-out RMSE (reference) / held-out RMSE (calibrated) (M233)
- `paretoHypervolume`: M235 exact 5-objective hypervolume of the feasible rank-1 front (0 when the front fails closed, e.g. `serial-small`)
- `compoundingCoordinationFactor` = (activeResidualPillars / 5) x informationGainRatio x calibrationGainRatio x paretoHypervolume (SIMULATION_ONLY)
- `gateNonOverrideInvariant: true`
- `coordinationFraming: "COORDINATION_ARCHITECTURE_NOT_UNVERIFIED_SUPERINTELLIGENCE_CLAIM"`

M233 epistemic uncertainty is recomputed on the same 24 held-out synthetic
observations as the M233 engine (seed 233999): prior vs posterior predictive
sigma, mean shrinkage ratio and count of points whose uncertainty shrank.

## Determinism

`infusionSha256` is `hashOf` over the manifest payload without the digest.
Identical inputs yield identical digests; `verifyInfusionIntegrity` detects tampering.

## HTTP behaviour

- `GET` only; `dynamic = "force-dynamic"`.
- Headers: `Cache-Control: no-store`, `X-Shiyan-Substrate: SIMULATION_ONLY`,
  `X-Shiyan-Evidence-Only: true`, `X-Shiyan-Gate-Non-Override: true`.
- Optional `?workload=` allowlist: `default`, `compute-dense`, `memory-heavy`,
  `communication-heavy`, `verification-heavy`, `serial-small` (same as M235).
- Unknown preset, unknown/extra parameters, duplicate or empty `workload`: HTTP 400 (fail closed).
- Mutation methods are not exported (405).
- Zero writes, zero database calls, zero secrets.

## Commercial framing

Compute/Silicon (`COMPUTE_SILICON`) remains the first commercial vertical. Core
metric: `Verified useful outcomes / Total compute cost`. Pipeline: Commercial
Entry -> Workspace A -> Workbench B -> proof -> acceptance -> paid conversion ->
back to Workspace A. Virtual Silicon appears only as added evidence in proof and
acceptance (`evidenceOnly: true`, `mixedIntoCpuLiveMetrics: false`).

## Honesty envelope

CPU is the sole live customer execution substrate (CPU_LIVE). GPU/TPU
NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY. 4D-SCP STUB_ONLY. Physical chip
NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5). Physical board remains
"needs real board". No measured hardware advantage is claimed; all residual
virtual-chip values are synthetic-harness SIMULATION_ONLY evidence.

## Verification

```
npx tsx scripts/check-m240-residual-workbench-infusion.ts
```

Suite I1-I10: 5-actor infusion composition, canonical anchors, M233-M237 live
telemetry wiring, gate non-override and compounding
telemetry, coordination framing, digest determinism and tamper detection, GET
200 + headers, fail-closed 400, no mutation handlers, honesty flags and
banned-term scan.

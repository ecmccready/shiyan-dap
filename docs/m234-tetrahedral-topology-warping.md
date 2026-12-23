# M234 — Tetrahedral Topology Warping (Workload-Aware Edge Weights G = (V, E, W))

Pass 1, PR 2 of the Recursive Residual Virtual Chip sequence (M233–M237).
Contract: `aethel.tetrahedral-topology-warping/1`.

The multiscale virtual chip is treated strictly as a recursively optimized compute
architecture with a tetrahedron-warped **geometric** reference. "Warping" here means
measurable graph mechanisms: workload-dependent edge weights, weighted geodesics,
congestion and spectral connectivity. It is **not** physical M-theory and makes **no**
physical-silicon claim.

## Files (strictly additive, zero edits to existing files)

- `src/lib/multiscale-virtual-chip/tetrahedral-topology-warping.ts` — engine
- `scripts/check-m234-tetrahedral-topology-warping.ts` — W1–W8 verification suite
- `docs/m234-tetrahedral-topology-warping.md` — this specification

## Composition (read-only imports)

- **M232** `recursive-self-optimizer.ts`: `STATE_AXES` (11 axes), `WorkloadState`,
  `ChipScale`, `TetrahedralTopology`; the checker feeds the M232 `self()` final state
  into the warping engine.
- **M194** `contract.ts` / `evaluator.ts`: `SCALE_TIERS`, `MULTISCALE_TOPOLOGY`
  (scale stretch and bridge premium constants), `HONEST_BOUNDARIES`, `hashOf`,
  `evaluateScaleModel`, `workloadStructure`.
- **Tetrahedral fabric** `tetrahedral-fabric/topology.ts`: `getTetrahedralTopology`
  (vertices, links with roles, hop matrix), `SUPPORTED_CHIP_COUNTS`.

## 1. Workload state

`x ∈ [0,1]^11` over the canonical M232 axes: arithmeticIntensity, parallelism,
workingSetPressure, dependencyDensity, memoryLocality, communicationIntensity,
batching, precisionPressure, sparsity, faultTolerance, verificationOverhead.

## 2. Edge weight function w_uv(x, s)

For every fabric link (u, v) on K1, K2, K4, K8 (K1 has no links) and scale s:

```
pressure = 0.90·comm·(bridge ? 1.7 : 1) + 0.45·workingSet·(1 − 0.7·locality)
         + 0.35·dependency + 0.20·faultTolerance + 0.12·verification
         + 0.10·precision + 0.08·parallelism
relief   = 0.20·batching + 0.16·sparsity + 0.12·locality + 0.08·intensity      (≤ 0.56)
role     = bridge ? 1 + 0.35·(1 + premium(s)) : 1
w_uv     = stretch(s) · (1 + pressure) · (1 − relief) · role
```

- `stretch(CELL) = 1`
- `stretch(CLUSTER) = 1 + interCellHopPenalty · meshSide` (M194)
- `stretch(GLOBAL) = stretch(CLUSTER) + globalCoordinationOverhead + (1 − fabricBisectionFactor)·0.5` (M194)
- `premium(CELL) = 0`, `premium(CLUSTER) = synchronizationOverhead`,
  `premium(GLOBAL) = 1 − fabricBisectionFactor`

Because relief ≤ 0.56, every weight is strictly positive; weights are also bounded to
`[1e-6, 16]`. Bridge links (`inter_tetrahedron_bridge` on K8) are always heavier than
intra-tetrahedron links, and the premium grows from CELL to GLOBAL.

## 3. Exact weighted graph metrics

- **All-pairs weighted distances** `D_W` by Floyd–Warshall. Verified invariants:
  symmetry, zero diagonal, triangle inequality, connectivity.
- **Warped diameter** `diam_W(G) = max D_W`.
- **Average weighted path length** `mean_W` over unordered pairs.
- **Warp expansion ratio** `ρ_W = mean_W / mean_hop`; defined as `1.0` for K1.
- **Congestion proxy**: normalized edge betweenness computed by Brandes accumulation
  on the shortest-path DAG induced by `D_W` (ties split proportionally, undirected
  halving, normalized by the number of unordered pairs). Reported: max, mean,
  bottleneck edge, bridge share of betweenness, and traffic-weighted load
  `maxBetweenness · comm · (0.5 + 0.5·dependency)`. Checks: K2 = 1, K4 = 1/6, and on K8
  the four bridges are the bottleneck.
- **Spectral bottleneck proxy**: weighted normalized Laplacian with conductance
  `1/w`, eigenvalues from a deterministic cyclic Jacobi solver (|V| ≤ 8). Reported:
  full spectrum, algebraic connectivity `λ2` (Fiedler value), `λ_max`, gap ratio,
  spectral headroom `λ2/2`, bottleneck proxy `1/(1+λ2)`. Checks: P3 spectrum
  {0, 1, 2}, K2 `λ2 = 2`, K4 `λ2 = 4/3`, trace identity, spectrum in [0, 2].

## 4. Eleven-axis warp sensitivity and topology selector

- Finite differences with step `h = 0.01`: central inside (0, 1), one-sided at the
  boundary. Reported per axis: `∂diam_W/∂x_i`, `∂mean_W/∂x_i`,
  `∂congestion/∂x_i`, `∂λ2/∂x_i`, plus axes ranked by mean-path sensitivity
  (`bottleneckAxes`). Downstream M235/M236 can read which coordinates relieve
  topological bottlenecks (negative sensitivity: batching, sparsity, locality).
- Deterministic ranking over the 12 (scale × topology) candidates:

```
score = 1.0·(comm·mean_W + 0.25·dependency·diam_W)
      + 0.5·trafficWeightedLoad
      + 0.5·(K > 1 ? 1/(1+λ2) : 1)
      + 1.0·parallelism·(1 − log2(K)/3)
```

The parallelism-shortfall term stops an isolated single cell from being trivially
preferred for parallel workloads; with zero parallelism a single cell is legitimately
communication-free and ranks first. The report also exposes `bestConnected` (best
candidate with |V| > 1) and its sensitivity. Ties break by score, then K, then scale
order. This is a SIMULATION_ONLY ranking and overrides no acceptance or acquisition gate.

## 5. Fail-closed validation

Rejected with explicit errors: workload coordinates outside [0, 1], `NaN`, `±Infinity`,
missing state, unknown scales, unknown topologies/chip counts, unknown link roles,
non-positive or non-finite edge weights, non-symmetric or non-finite matrices, invalid
sensitivity step, negative selection weights.

## 6. Honesty envelope (every payload)

`substrateMode: "SIMULATION_ONLY"`, `evidenceOnly: true`,
`cpuSoleLiveCustomerSubstrate: true`, `measuredHardwareAdvantageClaimed: false`,
`physicalChipStatus: "NOT_ESTABLISHED"`, `physicalBoardStatus: "needs real board"`,
`acquisitionGate: "LOCKED (0 of 5)"`, `gpuTpu: "NOT_AVAILABLE"`, `scp4d: "STUB_ONLY"`,
plus a deterministic `hashOf` SHA-256 digest.

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE ·
Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED ·
Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

## Verification

```
npx tsx scripts/check-m234-tetrahedral-topology-warping.ts
```

| Gate | Scope |
| --- | --- |
| W1 | Graph construction on K1/K2/K4/K8 × CELL/CLUSTER/GLOBAL; positive bounded workload- and role-aware weights |
| W2 | Floyd–Warshall symmetry, zero diagonal, triangle inequality; warp expansion ratio |
| W3 | Jacobi normalized-Laplacian eigenvalues vs analytic spectra; spectral bottleneck proxy |
| W4 | Congestion proxy (normalized edge betweenness, bridge share) |
| W5 | Eleven-axis warp sensitivity and directional signs |
| W6 | Deterministic 12-candidate ranking |
| W7 | Fail-closed rejection of invalid inputs |
| W8 | Determinism, M232/M194/fabric integration, honesty envelope |

## Next

M235 consumes the warped metrics and sensitivity for constrained Pareto optimization
(latency, energy proxy, cost, throughput, verification).

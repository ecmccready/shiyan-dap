# Recursive Sierpinski Tetrix Compute Fabric (`aethel.tetrix-fabric/1`)

Zero-UI, zero-DB, additive library built on the verified `aethel.tetra-fabric/1` primitives
(`VirtualChipNode` executing `aethel.scp4d-sw/1`) and the independent semantic oracle
`evaluateScp4dOracle`. Virtual Silicon is SIMULATION_ONLY; physical chip NOT_ESTABLISHED;
physical board remains "needs real board". All cycle figures are deterministic software-model
accounting units, not physical-hardware measurements.

Run: `npx tsx scripts/check-sierpinski-tetrix-fabric.ts` (add `--json` for the sealed bundle).

## Recursive construction

At each subdivision level every tetrahedron is replaced by 4 self-similar sub-tetrahedra indexed by
a base-4 vertex address `(v_1, ..., v_d)` in `{0,1,2,3}^d`; the central octahedral cavity is removed.
Depth `d = 0, 1, 2, 3` therefore holds `N = 4^d = 1, 4, 16, 64` compute chips. Chip id equals the
base-4 value of its address.

- **`vertex_bridged`** (pure Sierpinski tetrix): base `K4` tetrahedra at the leaves; sibling
  sub-tetrahedra are joined only by corner-vertex bridges `(p, a, b, b, ...) — (p, b, a, a, ...)`.
  Cavities stay empty. Chip degree is bounded by 4; diameter is `2^d - 1` (0, 1, 3, 7).
- **`cavity_hubbed`**: the same vertex-bridged links plus one coordination/reduction router hub in
  every removed cavity: `(4^d - 1)/3` hubs (1, 5, 21). Each hub connects to its 4 children (child
  hubs, or chips at the lowest level). Hub reduction/broadcast depth is `d`. Hubs pay an operating
  cost (per-hub per-frame activation plus per routed message).

Bisection cut width is the canonical cut between chips whose first address digit is in `{0,1}` and
those in `{2,3}` (root hub placed on the side minimising the cut).

## Partitioning, routing, accounting

- D = 256 (full `aethel.scp4d-sw/1` depth), 8 frames, four regimes with the same churn fractions as
  `aethel.tetra-fabric/1`. At d = 3 every chip owns exactly 4 elements.
- Relational halo messages are routed on deterministic shortest paths (BFS) of the architecture graph.
- Total compute cost = sum of chip cycles + dispatch cost + result-reduction cost + halo transfer
  (base + hops) + link contention (queued messages beyond the first per link per frame) + cavity-hub
  operating cost + recovery overhead.
- Critical-path latency = max chip cycles + dispatch latency + reduction latency (route depth from the
  coordination root) + halo latency (worst route per frame plus busiest-link queue) + hub activation
  latency.

## Verification

All 64 `(architecture, engine, regime, depth)` points are checked bit-exact against both the d = 0
(1-chip) reference and `evaluateScp4dOracle`. Fault scenarios at d = 2 and d = 3 cover `crash`,
`drop_shard`, silent `corrupt_decision_bit`, and `cavity_hub_fault` with fallback over the underlying
vertex-bridged links; recovery reassigns within the local base `K4` cell and sibling sub-tetrahedra
keep identical `privateStateSha256`.

## Workspace A

Workspace A selects the verified `(architecture, engine, depth)` per regime under
`verified_outcomes_per_total_compute_cost` and under `min_critical_path_latency`. The results are
added evidence only; they do not change the customer pipeline.

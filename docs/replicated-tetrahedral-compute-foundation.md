# Replicated Tetrahedral Virtual-Chip Compute & Interconnect Foundation (`aethel.tetra-fabric/1`)

> **Status & Boundary Statement**
> CPU is the sole live customer execution substrate · GPU/TPU `NOT_AVAILABLE` · Virtual Silicon `SIMULATION_ONLY` · 4D-SCP `STUB_ONLY` · Physical chip `NOT_ESTABLISHED` · Acquisition gate `LOCKED (0 of 5)` · Physical board remains `"needs real board"`.

## 1. Purpose

This specification defines **`aethel.tetra-fabric/1`** — a zero-UI, software-native replicated tetrahedral multi-chip compute and interconnect foundation built directly on top of the verified 4D-SCP software processor (`aethel.scp4d-sw/1`, `scp4d_fsd` and `scp4d_ede`) and independently cross-checked against the first-principles semantic oracle (`src/lib/scp4d-hw-proof/oracle.ts`).

Rather than merely duplicating code or processes, this foundation replicates the **computational architecture** itself into composable, recursively structured virtual-chip topologies with explicit interconnect links, hop distances, private per-chip memory boundaries, cross-chip verification, failure isolation, deterministic recovery, and Workspace A verified configuration selection.

---

## 2. Composable Recursive Tetrahedral Topologies

`src/lib/tetrahedral-fabric/topology.ts` defines four supported virtual-chip configurations (`ChipCount = 1 | 2 | 4 | 8`):

| Chips (`k`) | Hierarchy Kind | Recursive Composition | Links | Diameter (Hops) | Average Degree |
|---:|---|---|---:|---:|---:|
| **1** | `cell_1` | Single virtual chip (`chip-0`) | 0 | 0 | 0.0 |
| **2** | `pair_2` | 2 `cell_1` children (`0—1`) | 1 | 1 | 1.0 |
| **4** | `tetrahedron_4` | Complete $K_4$ tetrahedron composing 2 `pair_2` sub-clusters | 6 | 1 | 3.0 |
| **8** | `dual_tetrahedron_octad_8` | Two $K_4$ tetrahedra `{0,1,2,3}` & `{4,5,6,7}` bridged by 4 links `(0,4),(1,5),(2,6),(3,7)` | 16 | 2 | 4.0 |

Each topology carries a canonical `topologySha256` and a deterministic `InterconnectCostModel` accounting for:
- **Dispatch overhead** (frame dispatch setup + beat routing across `k > 1` chips; `0` at `k = 1`).
- **Cross-chip relational halo overhead** (when `modeRelations = true`, every fanout edge crossing shard boundaries pays base message cycles + per-hop cycles using the topology's exact shortest-path hop matrix).
- **Per-frame aggregation barrier overhead** (deterministic barrier sync across all `k` chips; `0` at `k = 1`).
- **Failure recovery reassignment overhead** (explicit migration + hop + re-execution cycles when a faulted chip is quarantined and its shard is reassigned).

---

## 3. Private State & Memory Boundaries

Each `VirtualChipNode` (`src/lib/tetrahedral-fabric/chip-node.ts`) owns strictly private state:
- Private code shadow (`Int32Array`), private decision shadow (`Uint8Array`), private memory byte accounting (`codeM`, `decM`, plus `dirtyM`, `queue`, `fanTgtM`, `fanVldM` for `EDE`), independent cycle/eval counters, and a quarantine flag.
- No mutable state is shared across chips. Every node emits a canonical `privateStateSha256` snapshot before and after execution so isolation is cryptographically auditable.

---

## 4. Deterministic Partitioning, Relational Halos & Aggregation

`src/lib/tetrahedral-fabric/partitioner.ts` partitions global dimension space `0 .. cfgD - 1` into disjoint contiguous shards `[startElem, endElem)` owned by each chip:
- Every input beat routes deterministically to its unique owner chip with local index `elem - startElem`.
- Frames are sealed identically across all `k` chips (chips with zero beats in a frame receive a pure non-mutating `event: false, eof: true` sentinel beat).
- Local relational fanout edges stay inside the chip's `localFanoutRules`. Cross-chip relational fanout edges emit explicit `HaloExchangeMessage` records with exact hop distance and trigger dirty evaluation on the target chip without mutating its stored code.
- `aggregateChipDecisions` remaps every chip's local `(frameIndex, localElem, decision)` to global indices and sorts canonically by `(frameIndex ASC, elem ASC)`, ensuring aggregation order is invariant to `k`.

---

## 5. Cross-Chip Verification, Failure Isolation & Deterministic Recovery

`src/lib/tetrahedral-fabric/coordinator.ts` enforces two independent correctness checks on every execution:
1. **Single-Chip Reference Check:** Bit-exact equality of aggregated decisions against the `k = 1` single-chip run.
2. **Independent Semantic Oracle Check:** Bit-exact equality against `evaluateScp4dOracle` (`src/lib/scp4d-hw-proof/oracle.ts`).

When a chip experiences a fault (`crash`, `drop_shard`, or silent `corrupt_decision_bit`):
1. All healthy chips' `privateStateSha256` snapshots are recorded before recovery.
2. The faulted chip is quarantined (`quarantined = true`).
3. Its shard is deterministically reassigned to the next healthy chip `(failedChipId + step) % k` and executed in an isolated recovery context so the healthy neighbor's primary shard state is never modified.
4. Healthy chips' post-recovery `privateStateSha256` hashes are verified 100% unchanged (proving zero cross-chip state contamination).
5. The recovered aggregated output is re-verified bit-for-bit against both the `k = 1` reference and the independent semantic oracle, with all recovery overhead cycles recorded transparently.

---

## 6. Honest FSD vs. EDE 4-Regime Scaling & Workspace A Selection

`src/lib/tetrahedral-fabric/workspace-a-selector.ts` benchmarks **FSD and EDE separately** across all four canonical regimes (`sparse`, `medium`, `dense`, `relational`) and all four topologies (`k = 1, 2, 4, 8`) — a **32-point verified matrix**.

We explicitly do **not** assume adding more chips always improves performance:
- **Critical-Path Latency (`maxChipCycles + interconnectCycles`):** Parallelizing large scans (e.g., `FSD` on `dense` or `medium`) reduces per-chip compute cycles by `~1/k`, yielding real critical-path speedup up to the point where dispatch/barrier/halo interconnect overhead dominates.
- **Total Compute Cost (`sumChipCycles + interconnectCycles`):** Because multi-chip execution adds interconnect cycles on top of total silicon compute work, `k = 1` frequently wins on `verified_outcomes_per_total_compute_cost`!
- **Relational Fanout (`modeRelations = true`):** Cross-shard fanout edges generate heavy halo traffic across interconnect links (especially at `k = 4` and `k = 8`), where communication overhead can exceed parallel compute savings.
- **Workspace A Selection:** Only `verified === true` configurations are eligible. Workspace A deterministically selects the best verified `(engine, chipCount)` pair for each regime and objective (`verified_outcomes_per_total_compute_cost` vs `min_critical_path_latency`) and seals each decision with a canonical `selectionSha256`.

---

## 7. Standalone Verification Harness

Run the standalone CLI verifier (supports `--json` for canonical SHA-256-sealed certification bundle output):

```bash
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-tetrahedral-compute-fabric.ts
npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-tetrahedral-compute-fabric.ts --json
```

All measurements are `SOFTWARE_EXECUTABLE_MULTI_CHIP_FABRIC` software-native execution results on CPU — strictly distinct from physically validated silicon (`NOT_ESTABLISHED`, physical board remains `"needs real board"`).

# M178 — Dynamic Computational Geometry (Warp-Metric Virtual Silicon Engine) & Injectable Postgres Production Adapters

> **Immutable Boundary Strip:**
> CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

## Overview
M178 delivers two strictly additive, zero-migration, production-oriented capabilities off `main` (`51ed46b3`):

1. **Dynamic Computational Geometry / Warp-Metric Virtual Silicon Engine (`aethel.warp-geometry/1`):**
   - Adapts the Alcubierre warp shaping formalism to a discrete 16-node tetrahedral/tetrix computational metric:
     - `dTau^2 = g_ij(x, t) dx^i dx^j`
     - Smooth bounded shaping envelope `f(r_s; sigma, R)` in `[0, 1]`
     - Strict symmetry (`g_ij = g_ji`), bounded contraction/dilation (`g_ij` in `[0.25, 4.0]`), Cholesky-certified positive-definiteness of the induced Riemannian tensor, and **exact global metric-volume conservation** (`|sum_{i<j} g_ij(t) - V_0| <= 1e-6`).
   - Executes a 5-stage closed loop across 5 multi-phase workloads (3 Compute/Silicon primary + 2 cleanly separated Physical AI/Robotics and Telematics/Governance vertical descriptors):
     1. Workspace A identifies the computational objective and active phase traffic tensor.
     2. Intelligence planner identifies high-demand operations, parallel regions, and active bottlenecks.
     3. Computational Warp Field reshapes `g_ij(x, t)` under strict global metric-volume conservation.
     4. Workbench B executes the phase over the reshaped topology with exact `Int32` payload checksums.
     5. Execution measurements feed back into `g_ij(x, t+1)` to trigger bypass recalculation after bottleneck injection.
   - Independently verified by `independent-warp-oracle/1` (zero shared solver internals) with 3 fail-closed negative tamper tests (negative metric, volume-cheat metric, tampered `Int32` output).

2. **Injectable Postgres Production Repository Adapters (`aethel.postgres-adapters/1`):**
   - `SqlQueryExecutor` interface compatible with `@neondatabase/serverless` and `pg`, plus a read-only `POSTGRES_PRODUCTION_DDL_REFERENCE` specification (never auto-executed; zero `db/migrations` edits).
   - `PostgresExecutionRepository` implementing M173's `ExecutionProtocolRepository` interface with SHA-256 receipt & policy seal verification, cold-restart reload, tamper rejection, and strict `CPU_LIVE` vs `VIRTUAL_RESEARCH_SIMULATION_ONLY` ledger isolation.
   - `PostgresDesignNetworkRegistry` implementing M176's design network persistence operations with `VIRTUAL_SILICON_SIMULATION_ONLY` enforcement, fork lineage DAG verification, cold-restart manifest SHA-256 matching, and row tamper rejection.

## Verification Command
```bash
npx tsx scripts/check-m178-warp-geometry.ts
npx tsx scripts/check-m178-warp-geometry.ts --json
```

## Gate Matrix (`W1–W8`)
- **W1:** Metric positivity, symmetry, bounds `[0.25, 4.0]`, Cholesky SPD, and global metric-volume conservation.
- **W2:** Measurable warp-field locality & **Verified useful outcomes / Total compute cost** gain vs both `static_fixed_geometry` and `conventional_static_scheduler` across all 5 workloads.
- **W3:** Mid-run bottleneck recalculation and closed-loop feedback adaptation.
- **W4:** Independent reference oracle (`5/5` exact `Int32` + SHA-256) and `3/3` fail-closed negative tamper rejections.
- **W5:** Injectable `PostgresExecutionRepository` (M173 interface) round-trip, cold-restart, tamper rejection, and `0` cross-ledger contamination.
- **W6:** Injectable `PostgresDesignNetworkRegistry` (M176 interface) round-trip, forked warp-metric virtual chip lineage DAG, cold-restart manifest match, and row tamper rejection.
- **W7:** Deterministic certification bundle (`bundleSha256` byte-identical across repeated runs).
- **W8:** Hygiene (`0` banned terms, `0` untyped escapes), vertical separation, and immutable boundary compliance.

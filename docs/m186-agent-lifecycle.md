# M186: Agent & Workbench Lifecycle (`aethel.agent-lifecycle/1`)

## Overview

M186 adds managed Workbench lifecycle control on top of M183 (universal failure containment), M184 (fail-closed scoped agent identity and additive orchestrator HTTP routes), and M185 (multi-instance cloud persistence). Operators and authorized agents can provision, activate, pause, resume, drain, quarantine, fail over, recover, and retire isolated tenant-scoped Workbenches through additive Next.js App Router endpoints while keeping lifecycle state and `CPU_LIVE` experience snapshots coherent across independent runtime instances.

## Additive Endpoints

- `GET /api/v1/orchestrator/lifecycle` — Tenant-scoped lifecycle inventory, state counts, hash-chained audit trail, reconciled `Verified useful outcomes / Total compute cost` portfolio metric, and SHA-256-sealed lifecycle evidence bundle.
- `POST /api/v1/orchestrator/lifecycle/provision` — Explicitly provisions a tenant-scoped Workbench (`ADMIN` or `OPERATOR` only).
- `POST /api/v1/orchestrator/lifecycle/[workbenchId]/transition` — Executes strict lifecycle transitions (`ACTIVATE`, `PAUSE`, `RESUME`, `DRAIN`, `QUARANTINE`, `FAILOVER`, `RECOVER`, `RETIRE`). `RECOVER` requires `RECOVERY_OPERATOR` or `ADMIN`.
- `POST /api/v1/orchestrator/lifecycle/intents` — Lifecycle-aware `CPU_LIVE` intent execution that enforces `ACTIVE`-only routing, refuses `PAUSED`/`DRAINING`/`QUARANTINED`/`RETIRED` targets (`503 LIFECYCLE_NO_ACTIVE_WORKBENCH`, `0` CPU work) unless failover is enabled, and persists outcomes across instances.

## Lifecycle State Machine & Guards

- **States:** `PROVISIONED`, `ACTIVE`, `PAUSED`, `DRAINING`, `QUARANTINED`, `RETIRED`.
- **Drain-Before-Retire Guard:** `RETIRE` is only permitted from `DRAINING` and is rejected with `409 LIFECYCLE_DRAIN_IN_FLIGHT` while `inFlightCount > 0`.
- **Terminal Immutability:** `RETIRED` is strictly terminal; any subsequent transition attempt is rejected with `409 LIFECYCLE_TERMINAL_STATE`.
- **Failover:** `FAILOVER` provisions an isolated `ACTIVE` replacement Workbench for the same tenant and families, links `replacedByWorkbenchId`, and marks the predecessor `DRAINING` or `QUARANTINED`.
- **Tamper Detection:** Every Workbench record, tenant snapshot, and lifecycle audit entry is SHA-256 sealed and hash-chained; any 1-byte mutation is rejected with `503 PERSISTENCE_COMMITTED_TAMPER`.

## Verification (`L1–L8`)

Run the deterministic multi-instance verification suite:

```bash
npx tsx scripts/check-m186-agent-lifecycle.ts
```

## Honest Scope Limits

- **CPU_LIVE only:** CPU is the sole live customer execution substrate; GPU/TPU remain `NOT_AVAILABLE`.
- **Controlled workloads:** Verification runs deterministic M180/M172 benchmark families across distinct in-process instances, not external customer production traffic.
- **Honest speedup attribution:** Instance B Run 2 CPU reductions reflect hydrating persisted verified strategy selections from the shared store to skip cold search, not beating an external hand-tuned baseline.
- **Non-live substrates & gate:** Virtual Silicon remains `SIMULATION_ONLY`, 4D-SCP remains `STUB_ONLY`, physical silicon remains `NOT_ESTABLISHED`, and the commercial acquisition gate remains `LOCKED (0 of 5)`. No achieved savings are claimed.

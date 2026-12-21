# M185 — Cloud Persistence with Neon Postgres (`aethel.cloud-persistence-neon/1`)

## Overview
M185 advances the Shiyan DAP / Aethel Node orchestrator from single-host filesystem persistence (M183/M184) to multi-instance transactional Postgres cloud persistence. Independent server instances share committed M183 epochs, hash-chained ledger entries, SHA-256-sealed Workbench experience snapshots, live token revocations, and API audit entries without modifying M180–M184 or any sealed path.

## Additive SQL Schema & Placement Rationale
- **Path:** `src/lib/cloud-persistence-neon/schema/001_m185_orchestrator_cloud_persistence.sql`
- **Placement rationale:** `db/migrations/` is listed in M177's `SEALED_PROTECTED_PREFIXES`. Placing the idempotent DDL under `src/lib/cloud-persistence-neon/schema/` preserves zero sealed-path edits (`sealedTouches=0`) while keeping the full operator-ready migration versioned in git.
- **Tables (all `CREATE TABLE IF NOT EXISTS`):**
  1. `aethel_m185_tenant_metadata` — per-tenant committed epoch, ledger head SHA-256, and sealed metadata JSONB
  2. `aethel_m185_ledger_entries` — append-only hash-chained ledger entries per tenant
  3. `aethel_m185_workbench_snapshots` — epoch-versioned SHA-256-sealed Workbench state snapshots
  4. `aethel_m185_revoked_tokens` — cross-instance revoked agent tokens with canonical SHA-256 seal
  5. `aethel_m185_api_audit_entries` — append-only per-tenant API audit chain
- **Operator application:** Never auto-applied to production Neon; operators apply explicitly once reviewed.

## Architecture & Guarantees
- **`NeonPostgresExecutor`:** Uses existing `pg` (`Pool` / `PoolClient`) with `checkDatabaseUrl` from `src/core/neon-db.ts` (mandatory TLS verification, fail-closed if `DATABASE_URL` is unset or invalid, connection string never logged), parameterized queries (`$1, $2, ...`), `SELECT ... FOR UPDATE`, and real `BEGIN` / `COMMIT` / `ROLLBACK`.
- **`InMemoryTransactionalSqlExecutor`:** Implements the exact `SqlQueryExecutor` interface with transactional rollback, optimistic epoch fencing (`WHERE tenant_id = $1 AND committed_epoch = $2`), and tamper/fault injection so CI verifies `P1–P8` deterministically without live production credentials.
- **`PostgresOrchestratorCloudStore` & `CloudOrchestratorInstance`:**
  - Multi-instance `CPU_LIVE` handoff: Instance A executes cold Run 1 and commits to Postgres; Instance B boots from Postgres and executes warm Run 2 with bit-exact independent oracle verification.
  - Optimistic epoch fencing rejects concurrent stale-epoch commits with `409 CONCURRENCY_EPOCH_CONFLICT` and zero partial writes.
  - Transactional rollback on DB write failure leaves committed epoch, metadata, ledger, and snapshots untouched.
  - Any 1-byte mutation to committed cloud metadata, ledger, or snapshot rows is rejected as `503 PERSISTENCE_COMMITTED_TAMPER`.
  - Token revocations on Instance A propagate immediately to Instance B (`401 AUTH_TOKEN_REVOKED`, zero CPU execution).

## Verification (`P1–P8`)
```bash
npx tsx scripts/check-m185-cloud-persistence-neon.ts
```

## Honest Scope Limits
- Execution substrate is real host CPU only (`CPU_LIVE`); GPU and TPU remain `NOT_AVAILABLE`.
- Workloads are controlled, deterministic M180/M172 benchmark families across distinct in-process instances, not external customer production traffic.
- Instance B Run 2 cost reductions come from hydrating persisted verified strategies from the cloud store and skipping cold search, not from beating an externally hand-tuned baseline.
- CI verifies `P1–P8` against `InMemoryTransactionalSqlExecutor`; the additive SQL migration is committed ready for operator-approved Neon deployment and is not auto-applied.
- Virtual Silicon remains `SIMULATION_ONLY`, 4D-SCP remains `STUB_ONLY`, physical silicon remains `NOT_ESTABLISHED`, and the commercial acquisition gate remains `LOCKED (0 of 5)`.
- No achieved, projected, or guaranteed customer savings are claimed.

# M193 - Multi-Instance Cloud Persistence for M188-M191

Contract: `aethel.first-vertical-cloud-persistence/1`

M188-M191 each persist to a sealed local JSON store file on a single host. On
serverless hosting (Vercel) every instance has its own ephemeral filesystem, so a
cold start or a second instance cannot see the coordination, onboarding,
acquisition, or progression state written by another instance. M193 adds a
transactional cloud persistence bridge so the **existing, untouched** M188, M189,
M190 and M191 services can checkpoint their real sealed store files on Instance A
and hydrate them into a fresh directory on Instance B, with full cryptographic
verification.

## Files (strictly additive)

| Path | Purpose |
| --- | --- |
| `src/lib/first-vertical-cloud-persistence/schema/001_m193_first_vertical_cloud_persistence.sql` | Idempotent Postgres DDL (`CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS`) |
| `src/lib/first-vertical-cloud-persistence/contract.ts` | Typed contract, subsystems, envelopes, results, error classes, health report |
| `src/lib/first-vertical-cloud-persistence/store.ts` | `FirstVerticalCloudStore`, `FirstVerticalInMemorySqlExecutor`, local-file bridge |
| `src/lib/first-vertical-cloud-persistence/http.ts` | Read-only health runtime with M184 HMAC-SHA256 bearer auth and tenant isolation |
| `src/lib/first-vertical-cloud-persistence/index.ts` | Public exports |
| `src/app/api/v1/orchestrator/cloud-state/route.ts` | `GET /api/v1/orchestrator/cloud-state` |
| `scripts/check-m193-first-vertical-cloud-persistence.ts` | Verification suite K1-K8 |
| `docs/m193-first-vertical-cloud-persistence.md` | This document |

Zero edits to existing files, sealed paths, M180-M192, or `db/migrations/`.

## Data model

Two tables, both scoped by `(tenant_id, subsystem)` where `subsystem` is one of
`M188_COORDINATION`, `M189_ONBOARDING`, `M190_ACQUISITION`, `M191_PROGRESSION`:

- `aethel_m193_sealed_states`: latest sealed snapshot. Columns include `epoch`
  (optimistic fence), `state_json` (sealed envelope), `state_sha256` (canonical
  SHA-256 of `state_json`), `prev_audit_sha256` (cloud audit head),
  `audit_entry_count`, source provenance (`source_store_sha256`,
  `source_audit_head_sha256`, `source_audit_entry_count`),
  `updated_by_instance`, `updated_at`.
- `aethel_m193_audit_entries`: append-only hash-chained cloud audit log
  (`seq`, `epoch`, `prev_sha256`, `entry_sha256`, `entry_json`, `instance_id`).

The envelope stored in `state_json` records the source store schema, the source
store seal, the source epoch, and the source audit head/count, plus the exact
sealed store file contents of the M188-M191 service.

## Store API

`FirstVerticalCloudStore` accepts any M185 `SqlQueryExecutor`:

- `NeonPostgresExecutor` (M185, unchanged) for production Neon Postgres with TLS
  validation and fail-closed startup.
- `FirstVerticalInMemorySqlExecutor` (new, M193) for deterministic CI/local
  verification. M185's in-memory executor only recognizes M185/M186/P0 tables, so
  M193 provides its own executor implementing the same `SqlQueryExecutor`
  contract with transactional isolation and rollback.

Methods:

- `bootstrapSchema()`: executes the idempotent M193 DDL. Never called by the
  HTTP route or at runtime startup.
- `commitSealedState({ tenantId, subsystem, expectedEpoch, instanceId, statePayload, auditEntries })`:
  one SQL transaction. Locks the current row (`FOR UPDATE`), verifies existing
  cloud integrity, enforces `expectedEpoch === currentEpoch` (otherwise
  `OPTIMISTIC_EPOCH_CONFLICT` and full rollback), computes the canonical
  `stateSha256`, appends hash-chained audit entries, and writes state + audit
  atomically. The `UPDATE` is additionally guarded by `WHERE epoch = <current>`.
- `loadSealedState({ tenantId, subsystem })`: loads snapshot + audit chain and
  verifies the state seal, envelope scope, audit entry digests, chain continuity,
  audit head, audit count, epoch binding, and source provenance. Any 1-byte change
  fails closed with `CLOUD_PERSISTENCE_TAMPER`.
- `syncFromLocalFileToCloud(...)`: reads the real sealed local store file of the
  untouched M188/M189/M190/M191 service (`coordination-state.json`,
  `onboarding-store.json`, `acquisition-store.json`, `progression-store.json`),
  verifies its store seal and audit chain with that service's own exported
  verifiers, refuses tampered files and multi-tenant store files, then commits it.
- `hydrateLocalFileFromCloud(...)`: loads and verifies cloud state, atomically
  writes the store file into the target directory, re-verifies the written file's
  seal and provenance, and returns a `CloudHandoffVerification`.
- `listTenantSubsystems(tenantId)`, `verifyAllIntegrity(tenantId)`,
  `getCloudEpoch(tenantId, subsystem)`.

## HTTP

`GET /api/v1/orchestrator/cloud-state[?tenantId=...]`

- 401 without/with invalid bearer; 503 when `AETHEL_AGENT_TOKEN_SECRET` is not
  configured; 403 for cross-tenant `tenantId` or missing `orchestrator:read`.
- Returns the authenticated tenant's four subsystem epochs, integrity status, and
  `mode`: `NEON_POSTGRES` when `DATABASE_URL` is configured,
  `IN_MEMORY_HARNESS` when a CI/local harness store is registered, otherwise
  `UNCONFIGURED_FAIL_CLOSED`.
- Read-only: never bootstraps DDL, never writes, never prints credentials,
  connection strings, or secrets. If the M193 tables are not applied yet, the
  report returns `SCHEMA_NOT_APPLIED_OR_UNREACHABLE` without error details.

## Neon migration readiness (NOT auto-applied)

The DDL lives outside `db/migrations/` (matching the M185 pattern) and is
**intentionally NOT auto-applied** to production Neon. It awaits the founder's
migration walkthrough. After review, an operator may apply it explicitly, e.g.:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f src/lib/first-vertical-cloud-persistence/schema/001_m193_first_vertical_cloud_persistence.sql
```

The DDL is additive and idempotent, creates only `aethel_m193_*` objects, and
contains no `DROP`, `TRUNCATE`, or `DELETE`.

## Verification

```bash
npx tsx scripts/check-m193-first-vertical-cloud-persistence.ts
npx tsc --noEmit
npm run typecheck
npm run lint
npm run build
npx tsx scripts/check-acv-2-7-scp.ts
npx tsx scripts/check-acv-2-8-predictive.ts
```

| Gate | Check |
| --- | --- |
| K1 | Idempotent DDL bootstrap twice, tenant isolation, fail-closed route auth |
| K2 | M188 Instance A -> Instance B handoff, CPU_LIVE bit-exact warm speedup, audit continuity |
| K3 | M189 handoff, ADMITTED_ACTIVE preserved, terminal REVOKED enforced and propagated |
| K4 | M190 handoff, learned #1 ranking preserved, Acquisition gate LOCKED (0 of 5) |
| K5 | M191 handoff, WORKSPACE_A_ACTIVE_LOOP preserved, VS SIMULATION_ONLY evidence preserved, recursive cycle |
| K6 | Optimistic epoch fencing and transactional rollback with 0 partial writes |
| K7 | 1-byte cloud tamper detection in state and audit across all 4 subsystems |
| K8 | Sealed-path / banned-term / TS any / honest-scope self-check |

## Honest scope limits

- CPU_LIVE is the sole live customer execution substrate; GPU/TPU NOT_AVAILABLE.
- Virtual Silicon SIMULATION_ONLY (evidence only); 4D-SCP STUB_ONLY; Physical chip NOT_ESTABLISHED.
- Acquisition gate LOCKED (0 of 5). No external communication, commitment, or billing.
- Verification runs on the deterministic in-memory transactional SQL executor.
  Real Neon Postgres was not contacted, and the M193 DDL was not applied.
- The Neon path reuses M185's `NeonPostgresExecutor`; it has not been exercised
  against a live database in this PR.
- The bridge checkpoints whole sealed store files. A store file that contains
  more than one tenant is refused, so each tenant checkpoint stays isolated.
- Multi-instance concurrency is protected by optimistic epoch fencing; writers
  must re-read and retry after `OPTIMISTIC_EPOCH_CONFLICT`. Wiring automatic
  checkpoint/hydrate hooks into the M188-M191 runtime routes is future work.
- Workloads are controlled internal CPU_LIVE runs, not customer production telemetry.
- No GPU, FPGA, ASIC, or silicon performance claims and no achieved savings claims.
- Physical board remains "needs real board".

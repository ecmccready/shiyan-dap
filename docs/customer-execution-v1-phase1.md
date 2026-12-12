# Customer Execution v1 — Phase 1: workload submission + retrieval (aethel.workload/1)

Status: Phase 1 (additive). Base: origin/main c3361100 (#139).

**Workspace A owns the intelligence. Workbench B owns the execution. The client owns the workload and receives
independently inspectable evidence of the outcome.**

Implementation order for v1: workload submission API → workload lifecycle → predictive selection → Workbench execution →
verification → telemetry. Phase 1 delivers the first step (submission + retrieval) with the lifecycle state, evidence
commitments and telemetry schema in place for the later phases. Phase 1 executes nothing.

## Endpoints

All three require `Authorization: Bearer <tenant API key>` (the existing `AETHEL_TENANT_KEYS` tenant auth,
`src/core/tenant-auth.ts`). The tenant is derived on the server; authentication runs before storage resolution and
before the body is read. Responses are `Cache-Control: private, no-store`, `Vary: Authorization`.

| Method | Route | Result |
|---|---|---|
| POST | `/api/v1/workloads` | 201 `{ contract_version, ok: true, workload_id, record_sha256, workload }` |
| GET | `/api/v1/workloads?limit=1..100` | 200 `{ contract_version, ok: true, tenant_id, count, total, workloads: Summary[], boundary }` (this tenant only, newest first, default 50) |
| GET | `/api/v1/workloads/{workload_id}` | 200 same body as POST; another tenant's id → 404, identical to an unknown id |

## Request

~~~json
{
  "contract_version": "aethel.workload/1",
  "client_request_id": "acme-001",
  "workload": { "family": "int-matmul", "size": 128, "seed": 7 },
  "label": "nightly batch"
}
~~~

- `client_request_id`: `^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$`. `workload_id = "wl-" + sha256("aethel.workload/1\n" + tenant + "\n" + client_request_id)[0..32)`,
  so resubmitting returns 409 `DUPLICATE_WORKLOAD` (idempotent, append-only).
- `workload.family`: `int-matmul | int-gram | int-sort | modp-convolution | modp-poly-square` (the existing Aethel Node
  families, `src/lib/aethel-v1/workloads.ts`); `size` within the existing `SIZE_LIMITS`; `seed` integer 0..2^32−1;
  `distribution` (`uniform | few-unique | nearly-sorted`) for `int-sort` only.
- `label`: optional, ≤ 120 printable characters, or null. Body ≤ 16 KiB.
- Unknown fields are rejected, including caller-supplied tenant, verdicts, timings, costs, hashes, outputs or substrates.

## Record

- `lifecycle`: `state` (`SUBMITTED` in Phase 1; reserved: `SELECTED, EXECUTING, EXECUTED, VERIFIED, FAILED, REJECTED`),
  `history[]`, `next_step: "predictive-selection"`.
- `ownership`: `{ intelligence: "workspace-a", execution: "workbench-b", workload_owner: "client" }`.
- `evidence` (independently recomputable by the client from the public seeded generator):
  - `input_part_sha256[i]`: SHA-256 of the little-endian Int32 bytes of each generated input array;
  - `input_sha256 = hashOf({ input_kind, input_part_sha256 })`, `spec_sha256 = hashOf(workload spec)`;
  - `record_sha256 = hashOf(workload record)`; `hashOf` = SHA-256 of canonical JSON (sorted keys, 2-space indent, trailing newline).
- `telemetry` — the four customer pillars, honest by construction (null until measured on a real CPU execution; never estimated):
  - `latency`: `execution_ms, baseline_ms, improvement_ms, improvement_ratio, timing_kind` — all null, `status: "not_measured"`;
  - `cost`: `cost_per_workload, currency, metered_cpu_ms, rate_basis` — all null, `status: "not_measured"`;
  - `accuracy`: `status: "pending"`, `input_committed: true`, `output_sha256 / certificate_passed / verified` null, family certificate note;
  - `learning`: `cohort_key` (family | size class [| distribution]), `cohort_index` (1-based position among this tenant's
    workloads of the cohort at submission), `prior_workload_id`, `delta_latency_ms / delta_cost` null until two measured runs exist.
    `cohort_index` is computed at submission and is advisory under concurrent submissions.
- `boundary`: `execution_substrate: "cpu"`, `live_customer_substrate: "cpu"`, `executed: false`, `scp4d: "STUB_ONLY"`,
  `scp4d_power` / `physical_board: "needs real board"`, `acquisition_gate: "LOCKED (0 of 5)"`, `shadow_runner_exposed: false`,
  `hardware_execution_api: false`.

## Errors

All errors are flat `{ contract_version, ok: false, code, error, problems?, workload_id? }` with no stack traces or secrets.

| Status | Codes |
|---|---|
| 400 | `INVALID_JSON`, `PAYLOAD_TOO_LARGE`, `INVALID_SUBMISSION` (with `problems[]`), `INVALID_ID`, `INVALID_QUERY` |
| 401 | `UNAUTHENTICATED` |
| 404 | `NOT_FOUND` |
| 409 | `DUPLICATE_WORKLOAD` |
| 422 | `INTEGRITY_FAILED` (stored record fails SHA-256 / tenant / schema read-back) |
| 503 | `AUTH_NOT_CONFIGURED`, `STORAGE_NOT_CONFIGURED`, `STORE_UNAVAILABLE` |

## Storage (reused selection, new table)

Backend selection reuses `resolveStorageBackend` (`SHIYAN_STORAGE_BACKEND`): no silent fallback.

- `filesystem` (local / non-production): `<store root>/tenants/<tenant>/customer-workloads/<workload_id>.json`, exclusive create.
- `neon`: `shiyan.customer_workloads` via the existing storage pool. Migration
  `db/migrations/008_shiyan_customer_workloads.sql` is **UNAPPLIED**; until the owner applies it, the neon backend answers
  503 `STORE_UNAVAILABLE`. The table is append-only (UPDATE/DELETE/TRUNCATE rejected by trigger; app role SELECT + INSERT).

## Boundaries (unchanged)

- CPU remains the sole live customer execution substrate. The 4D-SCP shadow runner (`aethel.scp-shadow/1`) and engine stub
  (`aethel.scp-stub/1`) are not imported or exposed; this is not a hardware execution API. 4D-SCP remains STUB_ONLY;
  physical board remains "needs real board"; acquisition gate remains LOCKED (0 of 5).
- No edits to `aethel.run/1`, `aethel.exec/1`, `src/lib/aethel-v1/**`, `src/lib/aethel-exec/**`, `src/core/**`, Level 4,
  RTL, `src/scp/**`, `src/acv/**`, `reports/**` or `fixtures/**`. ACV-2.7-SCP stays sealed NOT MET; ACV-2.8 stays sealed MET.
- Phase 1 makes no performance, cost or accuracy claim.

## Check

`npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-execution-v1.ts`

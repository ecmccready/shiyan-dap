# Customer Execution v1 — Phase 2: measured CPU execution with verification (aethel.workload/1)

Status: Phase 2 (additive). Base: origin/main fff4b928 (#141, Phase 1 verified live on production 2026-12-14).

**Workspace A owns the intelligence. Workbench B owns the execution. The client owns the workload and receives
independently inspectable evidence of the outcome.**

Phase 1 records a workload (`SUBMITTED`) and its evidence commitments. Phase 2 runs it: the stored workload is executed
on the server CPU, measured, checked with the family correctness certificate, and each step is appended to a new
hash-chained events table. The Phase 1 record and its `record_sha256` are never modified.

## Endpoint

`POST /api/v1/workloads/{workload_id}/execute` — `Authorization: Bearer <tenant API key>` (existing
`AETHEL_TENANT_KEYS` tenant auth). Order: authentication → storage resolution (workloads + events) → body → lookup.
Responses are `Cache-Control: private, no-store`, `Vary: Authorization`. Route config: `runtime = "nodejs"`,
`maxDuration = 60`.

Body is optional: empty, `{}` or `{ "contract_version": "aethel.workload/1" }` (≤ 1 KiB). Any other field
(substrate, arm, timings, verdicts, …) is rejected with 400 `INVALID_REQUEST`.

~~~bash
curl -sS -i -X POST -H "Authorization: Bearer $TENANT_API_KEY" \
  "https://shiyan-dap.vercel.app/api/v1/workloads/<workload_id>/execute"
~~~

201 body: `{ contract_version, ok: true, workload_id, record_sha256, run, execution, boundary }` where `run` is the
new run (selection, measured execution, telemetry, its event hashes) and `execution` is the derived view below.

`GET /api/v1/workloads/{workload_id}` (Phase 1) now also returns `execution` (derived, read-only) next to the unchanged
`workload` record and `record_sha256`:
`{ available: true, state, run_count, verified_runs, latest_run, chain: { length, head_event_sha256, verified }, events[], boundary }`.
`state` is `SUBMITTED` until the first run. If event storage is unavailable (for example migration 009 not yet
applied on Neon) GET still serves the record, with `execution: { available: false, code: "STORE_UNAVAILABLE", reason }`.
A broken event chain fails closed with 422 `INTEGRITY_FAILED`.

## What one execute does

1. **Selection (recorded, no routing change).** `substrate: "cpu"` — the only `LIVE_EXECUTABLE` substrate in the
   existing substrate table (`SUBSTRATES`, `EXEC_HARDWARE_STATUS`); every other substrate is listed with its status and
   `selectable: false`. The family **reference arm** (`FAMILIES[family].baselineArm`) runs; predictive arm selection is
   a later phase. `routing_changed: false`. The 4D-SCP shadow runner and engine stub are never imported or called.
2. **Integrity.** Inputs are regenerated from the stored spec with the existing seeded generators and must reproduce the
   stored `input_sha256`, `input_part_sha256[]`, `input_kind` and `spec_sha256`. A mismatch records
   `SELECTED → FAILED` (`failure_code: "INTEGRITY_FAILED"`), executes nothing and answers 422 `INTEGRITY_FAILED`.
   Stored size is re-checked against `SIZE_LIMITS`.
3. **Execution (measured).** The reference arm runs on this server's CPU in Node. `execution_ms` = `performance.now()`
   around the computation only (`timing_kind: "server-wall-clock"`); `metered_cpu_ms` = `process.cpuUsage()` delta
   (user + system) over the same span. Both are rounded to 0.001 ms. Process CPU time can exceed wall time when runtime
   helper threads (e.g. garbage collection) run in parallel.
4. **Verification.** The existing family certificate (Freivalds for matmul/gram, order + multiset fingerprints for
   sort, Schwartz–Zippel for the polynomial families) runs on the full output with a recorded, deterministic
   `certificate_seed`. Pass → `VERIFIED`; fail → `FAILED` (`failure_code: "CERTIFICATE_FAILED"`, still 201 because
   the run executed).

## Lifecycle and events

Per run: `SELECTED → EXECUTED → VERIFIED`, `SELECTED → EXECUTED → FAILED` (certificate), or `SELECTED → FAILED`
(integrity). Phase 1's reserved `EXECUTING` state is not emitted (execution is synchronous within the request).

Each event: `{ contract_version, kind: "workload-event", tenant_id, workload_id, record_sha256, cohort_key, event_seq,
run_index, at, prev_event_sha256, state, selection | execution | outcome }`.
`event_sha256 = hashOf(event)` (canonical JSON SHA-256, same as `record_sha256`). `event_seq` is contiguous from 1 per
workload; `prev_event_sha256` is the previous event's `event_sha256` (null for event 1), so a workload's whole history
is one chain bound to its Phase 1 `record_sha256`. Every read re-verifies identity, hashes, links and state order.
All three events of a run are written after the computation, so a concurrent execute that loses the race writes nothing
and gets 409 `EXECUTION_CONFLICT`.

## Re-run policy

Every execute call **appends a new run** (`run_index` 1, 2, …). Earlier runs are never replaced or rewritten. Limit:
50 runs (150 events) per workload; the next call gets 409 `RUN_LIMIT_REACHED`. Re-running a `VERIFIED` workload is
allowed and produces a fresh measurement on identical input (same `output_sha256`).

## Telemetry (measured only, never estimated)

- **latency**: `status: "measured"`, `execution_ms`, `timing_kind: "server-wall-clock"`. `baseline_ms` /
  `baseline_run_index` = the first verified run of the **same workload** (identical input), when one exists;
  `improvement_ms = baseline_ms − execution_ms`, `improvement_ratio = baseline_ms / execution_ms`. All null on run 1.
  These are run-to-run measurements on the same server, not an optimization claim.
- **cost**: `metered_cpu_ms` measured. `cost_per_workload`, `currency` and `rate_basis` stay **null**: no price per
  CPU-millisecond is configured, and none is invented (`note: "no rate configured …"`).
- **accuracy**: `input_match`, `output_sha256` (SHA-256 of the Int32 output bytes), `certificate_passed`,
  `certificate_seed`, `verified`, `certificate_note`.
- **learning**: `delta_latency_ms` / `delta_cost` (`delta_cost_unit: "metered_cpu_ms"`) = this run minus the tenant's
  most recent **verified** run in the same `cohort_key` (family | size class [| distribution]), any workload;
  `prior_workload_id`, `prior_run_index`. Null on the first measured run in a cohort.

## Errors

Flat `{ contract_version, ok: false, code, error, problems?, workload_id? }`, no stack traces or secrets.

| Status | Codes |
|---|---|
| 400 | `INVALID_ID`, `INVALID_JSON`, `INVALID_REQUEST` (with `problems[]`), `PAYLOAD_TOO_LARGE` |
| 401 | `UNAUTHENTICATED` |
| 404 | `NOT_FOUND` (unknown id and another tenant's id are identical) |
| 409 | `EXECUTION_CONFLICT`, `RUN_LIMIT_REACHED` |
| 422 | `INTEGRITY_FAILED` (input commitment mismatch — run recorded as FAILED; or stored record/events fail verification) |
| 503 | `AUTH_NOT_CONFIGURED`, `STORAGE_NOT_CONFIGURED`, `STORE_UNAVAILABLE` |

## Storage

Same explicit backend selection as Phase 1 (`resolveStorageBackend`, no silent fallback).

- `filesystem`: `<store root>/tenants/<tenant>/customer-workload-events/<workload_id>/<event_seq:000000>.json`,
  exclusive create (`wx`), never overwritten.
- `neon`: `shiyan.customer_workload_events` via the existing storage pool. Until migration 009 is applied, execute
  answers 503 `STORE_UNAVAILABLE` and GET serves the record with `execution.available: false`.

### Migration 009 (UNAPPLIED — the owner applies it)

`db/migrations/009_shiyan_customer_workload_events.sql` creates one new table and does not ALTER anything (008 and
`shiyan.customer_workloads` untouched). PK `(tenant_id, workload_id, event_seq)`; FK to
`shiyan.customer_workloads (tenant_id, workload_id)`; CHECKs for id formats, ranges, state, size, `content_sha256` =
SHA-256 of the stored bytes, and JSON ↔ column match for tenant, workload id, event_seq, run_index, state and
prev_event_sha256; chain start (`event_seq = 1` ⇔ `prev_event_sha256 IS NULL`). Append-only via
`shiyan.reject_mutation()` triggers (UPDATE/DELETE, TRUNCATE); `REVOKE ALL FROM PUBLIC`; `shiyan_app` gets
`SELECT, INSERT` only.

Apply (WSL, same steps as 008; the owner URL is read without echo and never pasted into chat):

~~~bash
cd ~/src/shiyan-dap && git pull
read -rsp "SHIYAN_STORAGE_OWNER_URL: " SHIYAN_STORAGE_OWNER_URL; echo; export SHIYAN_STORAGE_OWNER_URL
psql "$SHIYAN_STORAGE_OWNER_URL" -v ON_ERROR_STOP=1 -f db/migrations/009_shiyan_customer_workload_events.sql
~~~

Verify:

~~~bash
psql "$SHIYAN_STORAGE_OWNER_URL" -c "\d shiyan.customer_workload_events"
psql "$SHIYAN_STORAGE_OWNER_URL" -At -c "SELECT tgname FROM pg_trigger WHERE tgrelid = 'shiyan.customer_workload_events'::regclass AND NOT tgisinternal ORDER BY 1"
#   expect: customer_workload_events_no_truncate, customer_workload_events_no_update_delete
psql "$SHIYAN_STORAGE_OWNER_URL" -At -c "SELECT privilege_type FROM information_schema.role_table_grants WHERE table_schema = 'shiyan' AND table_name = 'customer_workload_events' AND grantee = 'shiyan_app' ORDER BY 1"
#   expect: INSERT, SELECT
unset SHIYAN_STORAGE_OWNER_URL
~~~

Then: `POST /api/v1/workloads/<id>/execute` → 201, `GET /api/v1/workloads/<id>` → `execution.state: "VERIFIED"`.

Rollback (only before any customer events exist; the triggers block row deletes, dropping the table removes it):

~~~bash
psql "$SHIYAN_STORAGE_OWNER_URL" -v ON_ERROR_STOP=1 -c "BEGIN; DROP TABLE IF EXISTS shiyan.customer_workload_events; COMMIT;"
~~~

After rollback, execute answers 503 `STORE_UNAVAILABLE` again and Phase 1 is unaffected.

## Boundaries (unchanged)

- Every response carries the Phase 1 boundary block: `execution_substrate` / `live_customer_substrate: "cpu"`,
  `scp4d: "STUB_ONLY"`, `scp4d_power` / `physical_board: "needs real board"`, `acquisition_gate: "LOCKED (0 of 5)"`,
  `shadow_runner_exposed: false`, `hardware_execution_api: false`. `executed: true` only when a run actually executed
  on the CPU (an integrity-failed run reports `executed: false`).
- CPU remains the sole live customer execution substrate. This is not a hardware execution API. No routing change. No
  performance claim for any substrate other than the measured server CPU timings of each run.
- No edits to `aethel.run/1`, `aethel.exec/1`, `src/lib/aethel-v1/**`, `src/lib/aethel-exec/**`, `src/core/**`, Level 4,
  RTL, `src/scp/**`, `src/acv/**`, `reports/**`, `fixtures/**` or migration 008. ACV-2.7-SCP stays sealed NOT MET
  (`7fd9f779…`); ACV-2.8 stays sealed MET (`902f03ad…`).

## Check

`npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-execution-v1-phase2.ts`
(Phase 1: `scripts/check-customer-execution-v1.ts`, unchanged checks; its file-scope allowlist now also names the Phase 2 files.)

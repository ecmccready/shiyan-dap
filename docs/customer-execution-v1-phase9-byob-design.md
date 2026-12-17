# Customer Execution v1 — Phase 9: Bring Your Own Box (BYOB) Runner Design

> **STATUS: PROPOSAL / DESIGN DOCUMENT ONLY — NOT IMPLEMENTED**
>
> Base commit: `45f66da2` (`main`, after UI/UX PR #158).
> This PR adds **documentation only**: zero application code, zero new HTTP endpoints, zero database migrations, zero new secrets, and zero billing writes. No frozen path is modified.

---

## 1. Status & Explicit Approval Gate

Phase 9 introduces an optional **Bring Your Own Box (BYOB)** execution mode in which an external customer runs a lightweight, outbound-only CPU runner on their own machine to execute checked deterministic Shiyan workloads, while Shiyan's server deterministically rechecks every exact integer output before accepting any run as verified.

**No Phase 9 code may be written or merged until the owner explicitly approves all five gates below:**

| # | Approval Gate | Scope Requiring Explicit Owner Sign-Off |
|---|---|---|
| 1 | **New HTTP Endpoints** | Adding `/api/v1/byob/**` routes for runner lifecycle, job dispatch, and outbound lease/heartbeat/submit/abort operations (Section 6). |
| 2 | **Additive Database Migration** | Adding unapplied migration `db/migrations/010_shiyan_customer_byob_runners.sql` with four new tables under schema `shiyan` (Section 7). Applied only by the database owner, never by an agent. |
| 3 | **Per-Tenant Credential Lifecycle** | Issuing per-tenant, per-runner 256-bit opaque bearer tokens stored only as SHA-256 hashes, shown once at creation, and immediately rotatable/revocable (Section 4). |
| 4 | **Operator Console Controls** | Adding a read-only BYOB runner/mismatch summary section to `/ops/customer-execution` under the existing `LEDGER_ADMIN_SECRET` gate, plus optional owner approval for an operator-initiated runner revoke action (Section 6 & Section 8). |
| 5 | **Provenance & Honesty Contract** | Enforcing deterministic server-side integer recheck on every BYOB submission and tagging all verified BYOB runs with the mandatory provenance label `'output verified, timing customer-reported'`, kept strictly separate from Shiyan-hosted CPU metering (Section 5). |

---

## 2. Commercial & Product Framing

Phase 9 strengthens the existing commercial pipeline without altering any pinned customer path:

- **Commercial pipeline:** Commercial Entry (`/`) → Workspace A (`/workspace`) → Workbench B (`/workbench`) → Proof (`/workbench/customer-proof`) → Acceptance (`/workbench/acceptance`) → Paid conversion (`/workbench/convert`) → back to Workspace A (`/workspace`).
- **Core metric:** **Verified useful outcomes / Total compute cost**, framed strictly around **solving the compute cost problem** — a problem being actively worked on, never presented as realized results. Savings, retention, and willingness to pay remain hypotheses until demonstrated with external customers.
- **Commercial purpose of BYOB:** External customers with data-residency policies or existing CPU fleets can execute deterministic workloads on their own CPU hardware while still using Shiyan Workspace A for workload intelligence, Workbench B for execution orchestration, and Shiyan's deterministic server-side verification for inspectable Proof and Acceptance artifacts.
- **Virtual Silicon boundary:** Virtual Silicon remains `SIMULATION_ONLY` and appears solely as added evidence in Proof and Acceptance. BYOB executes only on customer-hosted CPU and never routes to Virtual Silicon or 4D-SCP.
- **Vertical separation:** Compute/Silicon owns the front page (`/`). Physical AI/Robotics (`/robotics`), Telematics/Governance (`/telematics`), and Medicare (`/medicare`) remain in their own separate vertical hubs and are never deleted or merged into BYOB flows.

---

## 3. Outbound-Only Runner Architecture

### 3.1 Network & Trust Model

- **Outbound HTTPS only:** The customer-hosted runner initiates all communication via outbound HTTPS (TLS 1.2+) to Shiyan API endpoints.
- **Zero inbound footprint:** No inbound ports opened on customer machines, no SSH access, no VPN, and no VPC peering.
- **Frozen boundary preservation:** `src/lib/customer-execution/**` remains 100% frozen and byte-identical. All Phase 9 runtime code will live in new modules outside frozen paths:
  - `src/lib/customer-execution-byob/` — runner registry, token hashing, lease state machine, deterministic server recheck, and HTTP adapters.
  - `src/lib/customer-execution-operator/` — additive read-only BYOB operator summary helpers.
  - Read-only imports only from `src/lib/aethel-v1/workloads.ts`, `src/lib/aethel-v1/decision-engine.ts`, `src/lib/aethel-v1/sha256.ts`, `src/core/tenant-auth.ts`, and `src/lib/customer-execution/contract.ts`.

### 3.2 Job & Lease Lifecycle

1. **Workload submission (unchanged):** Tenant submits a workload via existing `POST /api/v1/workloads` (`aethel.workload/1`), receiving a `workload_id` (`wl-[0-9a-f]{32}`) and immutable `record_sha256` + `input_sha256`.
2. **BYOB job dispatch:** Tenant enqueues a BYOB job referencing that `workload_id` via `POST /api/v1/byob/jobs` (with `Idempotency-Key`). The server validates that the workload belongs to the authenticated tenant and that its family and size fall within deterministic server-recheck bounds (`SIZE_LIMITS`).
3. **Poll & claim:** The customer runner polls `POST /api/v1/byob/leases/claim` with exponential backoff and jitter (recommended 2 s base, 30 s cap when idle). If a `QUEUED` job exists for that tenant (and matches `target_runner_id` if set), the server atomically transitions the job to `LEASED` and returns:
   - `lease_id`, `job_id`, `workload_id`, `attempt_number`
   - single-use `lease_token` (stored hashed on the server)
   - `expires_at` (default TTL: **60 s**, configurable 30–120 s)
   - deterministic workload spec (`family`, `size`, `seed`, optional `distribution`, expected `input_sha256`, and selected CPU `arm`).
4. **Local deterministic CPU execution:** The runner regenerates the input locally from `(family, size, seed, distribution)`, verifies `sha256(input) === input_sha256` before running, executes the selected CPU arm locally, and captures customer-reported wall-clock and CPU timings.
5. **Heartbeat:** For longer runs, the runner sends `POST /api/v1/byob/leases/{lease_id}/heartbeat` every 15 s. Each valid heartbeat extends `expires_at` by 60 s up to a hard ceiling of **300 s** total lease duration.
6. **Submit & synchronous server recheck:** The runner posts the exact integer output (`Int32Array` encoded as base64 little-endian bytes), `output_sha256`, and customer-reported timing metadata to `POST /api/v1/byob/leases/{lease_id}/submit` with `Idempotency-Key` and `lease_token`. The server deterministically rechecks the output before finalizing the job as `VERIFIED` or `FAILED` (Section 5).
7. **Lease expiration, bounded retries, and abort handling:**
   - **Expiration:** If `now() > expires_at` without heartbeat or submission, a sweeper (or opportunistic claim check) marks the lease `EXPIRED`. If `attempt_count < max_attempts` (default **3**, hard cap 5), the job returns to `QUEUED`; otherwise the job transitions to terminal `FAILED` (`LEASE_EXHAUSTED`).
   - **Explicit abort:** The runner may call `POST /api/v1/byob/leases/{lease_id}/abort` with a structured reason (`INPUT_MISMATCH`, `LOCAL_OOM`, `RUNNER_SHUTDOWN`, `UNSUPPORTED_FAMILY`). Transient aborts (`RUNNER_SHUTDOWN`) requeue if attempts remain; deterministic failures (`INPUT_MISMATCH`, `UNSUPPORTED_FAMILY`) finalize the job as `FAILED`.
   - **Late or duplicate submissions:** Any submit or heartbeat against an `EXPIRED`, `ABORTED`, `REVOKED`, or already-`SUBMITTED` lease returns `409` (or replays the cached idempotent response when the same `Idempotency-Key` is retried for an already-completed submission).

---

## 4. Per-Tenant Runner Credentials & Security

### 4.1 Token Design & Lifecycle

- **Scope:** Every credential is strictly scoped to a single `(tenant_id, runner_id)` pair. A runner token can only call `/api/v1/byob/leases/**`; it cannot call `/api/v1/workloads`, manage other runners, or access `/ops/customer-execution`.
- **Format & entropy:** 32 bytes from `crypto.randomBytes(32)`, base64url-encoded with a recognizable non-secret prefix (e.g., `shiyan_byob_<8-char-prefix>_<secret>`).
- **Hashed at rest:** Only `token_sha256` (hex SHA-256) and the non-secret 8-character `token_prefix` are stored in Postgres. Plaintext tokens are never persisted, never logged, and never included in telemetry or error messages.
- **Shown once on creation:** Returned solely in the `201 Created` response of `POST /api/v1/byob/runners` or `200 OK` response of `POST /api/v1/byob/runners/{runner_id}/rotate`, with `Cache-Control: private, no-store, max-age=0`, `Vary: Authorization`, and `X-Content-Type-Options: nosniff`.
- **Immediate rotation & revocation:**
  - Tenant rotation atomically replaces `token_sha256` and `token_prefix` and records `rotated_at`; the old token fails immediately on the next request.
  - Tenant (or approved operator) revocation sets `status = 'REVOKED'`, records `revoked_at`, clears/invalidates `token_sha256` matching, and marks all `ACTIVE` leases for that runner as `REVOKED`.
  - Token comparison uses SHA-256 digest lookup plus constant-time `crypto.timingSafeEqual`.

### 4.2 Tenant Isolation, Non-Leakage & Abuse Controls

- **Strict tenant isolation:** Every SQL query predicates on `tenant_id` derived from the authenticated credential. Cross-tenant `runner_id`, `job_id`, or `lease_id` references return `404` without revealing existence.
- **Zero credential leakage:** Runner tokens and tenant keys are never returned in list, proof, acceptance, convert, operator, or CSV payloads, and are never accepted or placed in URLs or query parameters (`Authorization: Bearer <runner-token>` header only).
- **Rate limits (per server instance, fail-closed on burst):**
  - `/leases/claim`: max 60 requests/min per runner, 300 requests/min per tenant.
  - `/leases/{id}/heartbeat`: max 12 requests/min per lease.
  - `/runners` registration/rotation: max 10 requests/min per tenant.
- **Payload caps:**
  - Control bodies (`claim`, `heartbeat`, `abort`, `runners`, `jobs`): max **16 KiB** (matching `WORKLOAD_LIMITS.maxBodyBytes`).
  - `submit` body: bounded per family by the exact byte length of the expected `Int32Array` (4 bytes × element count) encoded in base64 plus a 4 KiB metadata envelope, with a hard ceiling of **16 MiB**. Oversized bodies fail immediately with `413 PAYLOAD_TOO_LARGE`.
- **Replay protection:** `Idempotency-Key` (matching `/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/`) scoped to `(tenant_id, runner_id, lease_id, action)`, combined with single-use `lease_token` verification and a monotonic lease state machine.

---

## 5. Verification & Honesty Model

### 5.1 Deterministic Server-Side Integer Recheck

All five checked workload families in `src/lib/aethel-v1/workloads.ts` (`int-matmul`, `int-gram`, `int-sort`, `modp-convolution`, `modp-poly-square`) are deterministic integer kernels whose arms produce bit-identical `Int32Array` outputs for any given `(family, size, seed, distribution)`.

Before accepting **any** BYOB submission as `VERIFIED`, the Shiyan server must:
1. Load the immutable `aethel.workload/1` record for `(tenant_id, workload_id)` and verify its `record_sha256`.
2. Regenerate the input deterministically from the stored spec and assert `sha256(input) === record.input_sha256`.
3. Decode the runner's submitted little-endian `Int32Array`, verify exact element length, and verify `sha256(submitted_bytes) === submitted_output_sha256`.
4. Run the family's correctness certificate AND compute the deterministic reference `Int32Array` on Shiyan CPU.
5. Assert **bit-for-bit exact integer equality** across every element (`submitted[i] === expected[i]` for all `i`) and `submitted_output_sha256 === expected_output_sha256`.

No BYOB run is ever marked `VERIFIED` on trust or by hash-only self-attestation. Any workload whose size exceeds the server's bounded synchronous recheck budget is rejected at dispatch time (`422 RECHECK_BUDGET_EXCEEDED`).

### 5.2 Mandatory Provenance Label

Every verified BYOB run must carry and display the exact provenance label:

> **`'output verified, timing customer-reported'`**

alongside explicit machine-readable fields:
- `execution_origin: "byob-cpu"`
- `timing_kind: "customer-reported"`
- `provenance_label: "output verified, timing customer-reported"`
- `customer_reported_execution_ms` and `customer_reported_cpu_ms` (informational, never mixed with server-measured fields)
- `server_recheck_ms` (measured on Shiyan server during verification, recorded for operational visibility)

Shiyan-hosted CPU runs continue to report `timing_kind: "server-wall-clock"` with server-measured `metered_cpu_ms`.

### 5.3 Proof, Acceptance, Metering & Mismatch Handling

- **Proof & Acceptance separation:** `/workbench/customer-proof` and `/workbench/acceptance` display the `'output verified, timing customer-reported'` label on every BYOB run and present BYOB customer-reported timings in a separate section/column from Shiyan-hosted server-measured CPU timings.
- **Usage statements & metering:** BYOB runs record `0` Shiyan-hosted metered CPU milliseconds and are **excluded** from hosted CPU cost totals in the Phase 8 operator CSV (`Usage statement (measured, at the configured rate). Not an invoice.`).
- **Arm selection isolation:** Customer-reported timing never enters Shiyan-hosted `aethel.arm-select/2` cohorts; BYOB arm cohorts are keyed separately by `(tenant_id, runner_id, family, size_class)`.
- **Output-mismatch rejection & audit handling:**
  - If the family certificate fails or even one integer element differs from the server reference output, the server writes an immutable `FAILED` row to `shiyan.customer_byob_results` with `failure_code` (`BYOB_OUTPUT_MISMATCH` or `BYOB_CERTIFICATE_FAILED`), `submitted_output_sha256`, and `expected_output_sha256`.
  - The runner's `mismatch_count` is incremented atomically. Reaching 3 consecutive mismatches transitions the runner to `QUARANTINED` (blocking further lease claims until the tenant rotates/re-enables or an operator reviews).
  - Mismatched runs never produce a `VERIFIED` Proof or Acceptance artifact.

---

## 6. Proposed New Endpoints (Approval Required)

All endpoints below are **proposed only** and do not exist in this PR. All responses include `Cache-Control: private, no-store, max-age=0`, `Vary: Authorization`, and `X-Content-Type-Options: nosniff`.

### 6.1 Tenant Control Endpoints (Auth: `Authorization: Bearer <tenant-key>` via existing `authenticateTenant`)

| Method | Path | Purpose | Idempotency | Status Codes |
|---|---|---|---|---|
| `POST` | `/api/v1/byob/runners` | Register a runner; returns `runner_id` + one-time `runner_token` | Optional `Idempotency-Key` | `201`, `400`, `401`, `429`, `503` |
| `GET` | `/api/v1/byob/runners` | List tenant runners (`runner_id`, `label`, `status`, `token_prefix`, `mismatch_count`, `last_seen_at`; never tokens) | Read-only | `200`, `401`, `503` |
| `POST` | `/api/v1/byob/runners/{runner_id}/rotate` | Rotate runner token; invalidates prior hash immediately; returns one-time token | Optional `Idempotency-Key` | `200`, `401`, `404`, `409`, `429`, `503` |
| `POST` | `/api/v1/byob/runners/{runner_id}/revoke` | Revoke runner and expire all its active leases | Idempotent (already revoked → `200`) | `200`, `401`, `404`, `503` |
| `POST` | `/api/v1/byob/jobs` | Enqueue a BYOB job for an existing tenant-owned `workload_id` | Required `Idempotency-Key` | `201`, `200` (replay), `400`, `401`, `404`, `422`, `503` |
| `GET` | `/api/v1/byob/jobs/{job_id}` | Retrieve job status, attempts, provenance label, and verification result | Read-only | `200`, `401`, `404`, `503` |

### 6.2 Runner Outbound Protocol Endpoints (Auth: `Authorization: Bearer <runner-token>` scoped to `(tenant_id, runner_id)`)

| Method | Path | Purpose | Idempotency | Status Codes |
|---|---|---|---|---|
| `POST` | `/api/v1/byob/leases/claim` | Claim next queued job for this tenant/runner | Optional `Idempotency-Key` | `200` (lease), `204` (empty), `401`, `403` (quarantined), `429`, `503` |
| `POST` | `/api/v1/byob/leases/{lease_id}/heartbeat` | Extend active lease TTL by 60 s (up to 300 s max) | Idempotent per `lease_token` | `200`, `401`, `404`, `409` (`LEASE_EXPIRED`), `429`, `503` |
| `POST` | `/api/v1/byob/leases/{lease_id}/submit` | Submit exact `Int32Array` output + customer-reported timing; runs deterministic server recheck | Required `Idempotency-Key` + `lease_token` | `200` (`VERIFIED` or recorded `FAILED`), `400`, `401`, `404`, `409`, `413`, `503` |
| `POST` | `/api/v1/byob/leases/{lease_id}/abort` | Voluntarily release/abort lease with structured reason code | Required `Idempotency-Key` + `lease_token` | `200`, `400`, `401`, `404`, `409`, `503` |

### 6.3 Example Submit Request & Response Schemas

```json
// POST /api/v1/byob/leases/{lease_id}/submit
{
  "lease_token": "<single-use-lease-token>",
  "output_encoding": "int32le-base64",
  "output_base64": "<base64-encoded-Int32Array>",
  "output_length": 4096,
  "output_sha256": "<64-hex-sha256>",
  "customer_reported_execution_ms": 14.2,
  "customer_reported_cpu_ms": 13.8,
  "runner_version": "shiyan-byob-runner/0.1.0"
}
```

```json
// 200 OK (verified)
{
  "job_id": "bj-0123456789abcdef0123456789abcdef",
  "workload_id": "wl-0123456789abcdef0123456789abcdef",
  "attempt_number": 1,
  "outcome": "VERIFIED",
  "execution_origin": "byob-cpu",
  "timing_kind": "customer-reported",
  "provenance_label": "output verified, timing customer-reported",
  "output_sha256": "<64-hex-sha256>",
  "customer_reported_execution_ms": 14.2,
  "customer_reported_cpu_ms": 13.8,
  "server_recheck_ms": 18.6,
  "metered_cpu_ms": 0
}
```

### 6.4 Operator Inspection (Existing `/ops/customer-execution` Server Action)

- No new public operator API route.
- Uses the existing `LEDGER_ADMIN_SECRET` gate (fails closed with 404 when unset).
- Displays per-tenant BYOB runner counts (active, quarantined, revoked), total verified BYOB runs, and total output mismatches — never tokens and never raw outputs.
- Optional operator-initiated runner revoke server action requires explicit owner approval under Gate #4.

---

## 7. Proposed Additive Database Migration (Approval Required)

> **UNAPPLIED — NOT CREATED OR RUN AGAINST ANY DATABASE IN THIS PR.**

Proposed file path upon approval: `db/migrations/010_shiyan_customer_byob_runners.sql`.
It does **not** `ALTER` or touch `shiyan.customer_workloads` (`008`), `shiyan.customer_workload_events` (`009`), or any existing table. Until applied, BYOB routes return `503 STORE_UNAVAILABLE` (never a silent fallback).

### 7.1 Proposed Schema (4 Additive Tables under `shiyan`)

```sql
-- PROPOSED ONLY — NOT APPLIED
BEGIN;

CREATE TABLE IF NOT EXISTS shiyan.customer_byob_runners (
  tenant_id      text        NOT NULL CHECK (tenant_id ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  runner_id      text        NOT NULL CHECK (runner_id ~ '^br-[0-9a-f]{32}$'),
  label          text        NOT NULL CHECK (char_length(label) BETWEEN 1 AND 120),
  status         text        NOT NULL CHECK (status IN ('ACTIVE', 'QUARANTINED', 'REVOKED')),
  token_sha256   text        NOT NULL CHECK (token_sha256 ~ '^[0-9a-f]{64}$'),
  token_prefix   text        NOT NULL CHECK (char_length(token_prefix) BETWEEN 4 AND 16),
  mismatch_count integer     NOT NULL DEFAULT 0 CHECK (mismatch_count >= 0),
  created_at     timestamptz NOT NULL DEFAULT now(),
  rotated_at     timestamptz,
  revoked_at     timestamptz,
  last_seen_at   timestamptz,
  PRIMARY KEY (tenant_id, runner_id),
  CONSTRAINT customer_byob_runners_token_unique UNIQUE (token_sha256)
);

CREATE TABLE IF NOT EXISTS shiyan.customer_byob_jobs (
  tenant_id        text        NOT NULL CHECK (tenant_id ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  job_id           text        NOT NULL CHECK (job_id ~ '^bj-[0-9a-f]{32}$'),
  workload_id      text        NOT NULL CHECK (workload_id ~ '^wl-[0-9a-f]{32}$'),
  target_runner_id text                 CHECK (target_runner_id IS NULL OR target_runner_id ~ '^br-[0-9a-f]{32}$'),
  status           text        NOT NULL CHECK (status IN ('QUEUED', 'LEASED', 'VERIFIED', 'FAILED')),
  attempt_count    integer     NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts     integer     NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 5),
  idempotency_key  text        NOT NULL CHECK (idempotency_key ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$'),
  created_at       timestamptz NOT NULL DEFAULT now(),
  finalized_at     timestamptz,
  PRIMARY KEY (tenant_id, job_id),
  CONSTRAINT customer_byob_jobs_workload_fk
    FOREIGN KEY (tenant_id, workload_id) REFERENCES shiyan.customer_workloads (tenant_id, workload_id),
  CONSTRAINT customer_byob_jobs_runner_fk
    FOREIGN KEY (tenant_id, target_runner_id) REFERENCES shiyan.customer_byob_runners (tenant_id, runner_id),
  CONSTRAINT customer_byob_jobs_idem_unique UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS shiyan.customer_byob_leases (
  tenant_id          text        NOT NULL CHECK (tenant_id ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  lease_id           text        NOT NULL CHECK (lease_id ~ '^bl-[0-9a-f]{32}$'),
  job_id             text        NOT NULL CHECK (job_id ~ '^bj-[0-9a-f]{32}$'),
  runner_id          text        NOT NULL CHECK (runner_id ~ '^br-[0-9a-f]{32}$'),
  attempt_number     integer     NOT NULL CHECK (attempt_number >= 1),
  lease_token_sha256 text        NOT NULL CHECK (lease_token_sha256 ~ '^[0-9a-f]{64}$'),
  state              text        NOT NULL CHECK (state IN ('ACTIVE', 'SUBMITTED', 'EXPIRED', 'ABORTED', 'REVOKED')),
  leased_at          timestamptz NOT NULL DEFAULT now(),
  heartbeat_at       timestamptz NOT NULL DEFAULT now(),
  expires_at         timestamptz NOT NULL,
  finalized_at       timestamptz,
  PRIMARY KEY (tenant_id, lease_id),
  CONSTRAINT customer_byob_leases_job_fk
    FOREIGN KEY (tenant_id, job_id) REFERENCES shiyan.customer_byob_jobs (tenant_id, job_id),
  CONSTRAINT customer_byob_leases_runner_fk
    FOREIGN KEY (tenant_id, runner_id) REFERENCES shiyan.customer_byob_runners (tenant_id, runner_id),
  CONSTRAINT customer_byob_leases_attempt_unique UNIQUE (tenant_id, job_id, attempt_number)
);

-- Append-only verification and mismatch audit trail (matches 008/009 immutability triggers)
CREATE TABLE IF NOT EXISTS shiyan.customer_byob_results (
  tenant_id                      text        NOT NULL CHECK (tenant_id ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  job_id                         text        NOT NULL CHECK (job_id ~ '^bj-[0-9a-f]{32}$'),
  attempt_number                 integer     NOT NULL CHECK (attempt_number >= 1),
  runner_id                      text        NOT NULL CHECK (runner_id ~ '^br-[0-9a-f]{32}$'),
  lease_id                       text        NOT NULL CHECK (lease_id ~ '^bl-[0-9a-f]{32}$'),
  outcome                        text        NOT NULL CHECK (outcome IN ('VERIFIED', 'FAILED')),
  failure_code                   text,
  provenance_label               text        NOT NULL CHECK (provenance_label = 'output verified, timing customer-reported'),
  timing_kind                    text        NOT NULL CHECK (timing_kind = 'customer-reported'),
  expected_output_sha256         text        NOT NULL CHECK (expected_output_sha256 ~ '^[0-9a-f]{64}$'),
  submitted_output_sha256        text        NOT NULL CHECK (submitted_output_sha256 ~ '^[0-9a-f]{64}$'),
  customer_reported_execution_ms numeric     NOT NULL CHECK (customer_reported_execution_ms >= 0),
  customer_reported_cpu_ms       numeric     NOT NULL CHECK (customer_reported_cpu_ms >= 0),
  server_recheck_ms              numeric     NOT NULL CHECK (server_recheck_ms >= 0),
  result_json                    text        NOT NULL CHECK (octet_length(result_json) <= 262144),
  content_sha256                 text        NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  created_at                     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, job_id, attempt_number),
  CONSTRAINT customer_byob_results_lease_fk
    FOREIGN KEY (tenant_id, lease_id) REFERENCES shiyan.customer_byob_leases (tenant_id, lease_id),
  CONSTRAINT customer_byob_results_bytes_match
    CHECK (content_sha256 = encode(sha256(convert_to(result_json, 'UTF8')), 'hex'))
);

CREATE INDEX IF NOT EXISTS customer_byob_jobs_claim_idx
  ON shiyan.customer_byob_jobs (tenant_id, status, created_at);
CREATE INDEX IF NOT EXISTS customer_byob_leases_expiry_idx
  ON shiyan.customer_byob_leases (state, expires_at);

CREATE OR REPLACE TRIGGER customer_byob_results_no_update_delete
  BEFORE UPDATE OR DELETE ON shiyan.customer_byob_results
  FOR EACH ROW EXECUTE FUNCTION shiyan.reject_mutation();
CREATE OR REPLACE TRIGGER customer_byob_results_no_truncate
  BEFORE TRUNCATE ON shiyan.customer_byob_results
  FOR EACH STATEMENT EXECUTE FUNCTION shiyan.reject_mutation();

REVOKE ALL ON shiyan.customer_byob_runners, shiyan.customer_byob_jobs,
  shiyan.customer_byob_leases, shiyan.customer_byob_results FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON shiyan.customer_byob_runners, shiyan.customer_byob_jobs,
  shiyan.customer_byob_leases TO shiyan_app;
GRANT SELECT, INSERT ON shiyan.customer_byob_results TO shiyan_app;

COMMIT;
```

### 7.2 Rollback Safety

Because all four tables are purely additive and no existing table references them, rollback consists of disabling the `/api/v1/byob/**` routes and dropping `customer_byob_results`, `customer_byob_leases`, `customer_byob_jobs`, and `customer_byob_runners` in reverse dependency order without affecting `shiyan.customer_workloads` or `shiyan.customer_workload_events`.

---

## 8. UI/UX Integration & Non-Goals

### 8.1 Additive UI/UX Integration

- **Workspace A (`/workspace`):** Optional BYOB runner management & dispatch card for authenticated tenants. Shiyan-hosted CPU remains the primary default path.
- **Workbench B (`/workbench`):** Shows BYOB job queue/lease state alongside hosted runs, tagged `BYOB CPU (customer-hosted)`.
- **Proof (`/workbench/customer-proof`) & Acceptance (`/workbench/acceptance`):** Displays the mandatory `'output verified, timing customer-reported'` badge on every verified BYOB run, separates customer-reported timing from server-measured CPU timing, and preserves Virtual Silicon as separate `SIMULATION_ONLY` added evidence.
- **Paid conversion (`/workbench/convert`):** Existing commercial conversion flow remains unchanged; BYOB runs do not trigger automatic billing writes.
- **Operator console (`/ops/customer-execution`):** Adds a read-only BYOB summary panel under the existing `LEDGER_ADMIN_SECRET` gate without mixing customer-reported timings into the Phase 8 hosted CSV usage statement.

### 8.2 Explicit Non-Goals

- **No GPU/TPU/FPGA/ASIC or physical board execution:** Customer-hosted execution is CPU-only. GPU/TPU remains `NOT_AVAILABLE`, 4D-SCP remains `STUB_ONLY`, physical chip remains `NOT_ESTABLISHED`, and physical board remains `"needs real board"`.
- **No inbound customer access:** Never requires opening firewall ports, SSH keys, VPN tunnels, or VPC peering.
- **No arbitrary untrusted code execution on Shiyan servers:** Only the five checked deterministic integer families in `src/lib/aethel-v1/workloads.ts` are supported.
- **No trust-on-submit:** No BYOB result is accepted without full server-side deterministic integer recheck.
- **No automatic billing writes or invoicing:** No Stripe writes, no automated invoices, and no payment collection changes.
- **No edits to frozen paths:** `src/lib/customer-execution/**`, `src/lib/level4/**`, `hw/scp4d/**`, `src/scp/**`, `/api/v1/runs`, `/api/v1/exec/**`, `src/lib/aethel-v1/**`, `src/lib/aethel-exec/**`, `src/core/**`, `reports/**`, `src/acv/**`, `fixtures/**`, `README.md`, `package*.json`, `next.config.ts`, and existing migrations `001..009` remain untouched.

---

## 9. Verification & Rollout Plan (Post-Approval)

After explicit owner approval of Gates 1–5, Phase 9 implementation will ship with an offline acceptance script (`scripts/check-customer-execution-v1-phase9.ts`) verifying:

1. **Credential & lifecycle safety:** Registration returns token once; storage holds only `token_sha256` and `token_prefix`; rotation immediately invalidates the prior token; revocation immediately blocks claims/heartbeats/submits and revokes active leases; no token ever appears in logs, list responses, or URLs.
2. **Tenant isolation:** Runner tokens for Tenant A receive `404`/`403` on every Tenant B runner, job, and lease path.
3. **Lease state machine:** Claim atomicity, heartbeat extension up to 300 s, TTL expiration + requeue up to `max_attempts = 3`, `LEASE_EXHAUSTED` terminal transition, explicit abort handling, and `Idempotency-Key` replay safety.
4. **Deterministic output recheck & mismatch rejection:** All five families verify bit-identical `Int32Array` submissions as `VERIFIED` with `'output verified, timing customer-reported'`; mutating a single integer produces `FAILED` (`BYOB_OUTPUT_MISMATCH`), records both expected and submitted SHA-256 hashes in the append-only audit table, increments `mismatch_count`, and quarantines after 3 consecutive mismatches.
5. **Metering & arm-selection isolation:** BYOB runs contribute `0` to Shiyan-hosted `metered_cpu_ms`, do not alter Phase 8 CSV hosted totals, and do not pollute Shiyan-hosted `aethel.arm-select/2` cohorts.
6. **Backward compatibility & pins:** `src/lib/customer-execution/**` byte-identical; all Customer Execution Phase 1–8 checks, UI/UX PR 1–6 checks, `check-scp-boundary`, sealed ACV-2.7 / ACV-2.8 checks, `tsc --noEmit` (0 errors), `eslint`, and `next build --webpack` pass cleanly.

**Rollout sequence (post-approval):**
1. Owner reviews and approves this design document (Gates 1–5).
2. Implementation PR opens with offline checks and unapplied `db/migrations/010_shiyan_customer_byob_runners.sql`.
3. After PR merge, database owner applies migration `010` to Neon directly.
4. Single-tenant pilot runner validates end-to-end outbound claim/heartbeat/submit/recheck before onboarding external customers.

---

## 10. Boundary Strip

- CPU is the sole live customer execution substrate.
- GPU/TPU NOT_AVAILABLE.
- Virtual Silicon SIMULATION_ONLY.
- 4D-SCP STUB_ONLY.
- Physical chip NOT_ESTABLISHED.
- Acquisition gate LOCKED (0 of 5).
- Physical board remains "needs real board".

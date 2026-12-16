# Customer Execution v1 — Phase 8: usage statement (CSV) on the operator page

Base: main `8b89865c` (after Phase 7, PR #151). Page: the existing read-only operator page (Phase 7). Check: `scripts/check-customer-execution-v1-phase8.ts`.

Label on the page and in the file: **Usage statement (measured, at the configured rate). Not an invoice.**

## What it does

Below the Phase 7 workload view, a "Usage statement (CSV)" section lets the operator pick a tenant (blank = all tenants; the
unlocked view's tenant ids are offered as suggestions) and a date range in UTC (from and to, both inclusive; default the
current month to date; at most 366 days), paste the existing operator credential and press **Preview and download CSV**.
The page shows a short preview of the totals (verified runs charged, unverified runs excluded, measured CPU, cost at the
configured rate, workloads charged, per tenant when more than one) and the browser saves the CSV. "Download again" saves the
same text without another request.

## Where the numbers come from

- Tenant ids: the existing `AETHEL_TENANT_KEYS` map (ids only; the hashes are never read out).
- Per tenant: the existing `store.list()` (every record integrity-checked), then per workload `events.listFor(id)`,
  `verifyChain()` and `runsOf()` — the same chain verification and verified-run derivation behind
  `GET /api/v1/workloads/{id}` and the Phase 4–7 panels. A run is **verified** when its last event is `VERIFIED`
  (certificate and reference gate passed). A workload whose chain fails verification is not charged at all and is reported.
- Run timestamp: the `at` of the run's last event (the `VERIFIED` event for a verified run). It is written by the server
  clock when the run is recorded and is covered by the event's SHA-256 and the hash chain, so it cannot be changed without
  breaking verification. A run is in range when that timestamp falls in [from 00:00:00.000Z, day after to 00:00:00.000Z).
- Metered CPU: `execution.metered_cpu_ms` of the run's `EXECUTED` event (process user + system CPU time of the run).
- Cost: `metered_cpu_ms / 1000 × rate` (the cost.ts formula) with the rate from `AETHEL_CPU_RATE_USD_PER_CPU_SECOND`,
  computed in exact decimal arithmetic, so every subtotal and total equals the sum of its rows and no exponent notation
  appears. Without a configured rate, cost cells say `no rate configured` and CPU ms is still listed.
- Unverified runs (FAILED or incomplete) in range are never charged; their count is reported per workload, tenant and statement.

Over the same full period, the statement's verified runs, measured CPU and cost equal the Phase 7 operator view (asserted by the check).

## CSV format (one file, summary rows marked by `record_type`)

One file keeps the rows and their totals together and opens in any spreadsheet. RFC 4180: comma separated, CRLF line ends,
cells quoted when they hold a comma, quote or line break (quotes doubled). Any cell starting with `=` `+` `-` `@`, tab or CR
gets a leading `'` and is quoted (formula-injection guard). Every row has the same 13 columns:

`record_type, tenant, workload_id, family, size, run_index, run_at_utc, metered_cpu_ms, rate_usd_per_cpu_second, cost_usd, verified_runs, unverified_runs_excluded, note`

| record_type | Meaning |
|---|---|
| `statement` | First data row: scope (tenant or "all tenants") and, in `note`, the label, the period (UTC, inclusive) and the generation time |
| `run` | One per VERIFIED run in range: tenant, workload, family, size, run index, run timestamp (UTC ISO), metered CPU ms, rate, cost |
| `workload_subtotal` | Per workload with any run in range: summed CPU ms and cost, verified count, unverified count excluded |
| `tenant_total` | Per tenant in scope (also when zero): sums and counts; notes unavailable storage or excluded workloads |
| `statement_total` | Last row: sums and counts over every tenant in scope |

Order: header, `statement`, then for each tenant its `run` rows, `workload_subtotal` rows and `tenant_total`, then `statement_total`.
Filename: `usage-statement_<tenant|all-tenants>_<from>_to_<to>.csv`. The rate is on every row. The file holds no
credential, key, hash, env name or tenant key map, and no boundary or status lines (those are on the page and in this doc).

## Access and safety

- Same gate as Phase 7: the existing `LEDGER_ADMIN_SECRET`. Unset: the page is a 404 and the action stays locked (fails closed).
- New server action `prepareUsageStatement` in `src/app/ops/customer-execution/statement-action.ts` (POST to the same page;
  not an API route). On every call it re-checks, in order, the configured gate, the shared in-memory attempt limiter and the
  credential (sha256 + `timingSafeEqual`), then validates the request, then reads. It returns the CSV text and the preview;
  the browser builds a Blob and saves it. No data goes in a URL.
- The credential input is a password field (autocomplete off, no name attribute) held in React state only and wiped before the
  action is awaited. Nothing goes to the URL, storage, cookies or the console. Reloading clears everything.
- Bad input fails cleanly with a message: impossible dates, wrong format, reversed range, over 366 days, a tenant id that does
  not match the tenant pattern, or an unknown tenant (after the credential is accepted).
- No new API route, no new secret, no new env value, no migration, no writes of any kind, no billing, payment or invoice record.

## Pipeline

Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid conversion → Workspace A stays primary and unchanged.
No customer page or panel is edited, `src/lib/customer-execution/` is byte-identical, and nothing commercial, Medicare,
robotics or semiconductor is removed or moved.

## Files

- `src/lib/customer-execution-operator/usage-statement.ts` — pure model: request validation, exact decimals, statement, CSV, preview.
- `src/lib/customer-execution-operator/statement-read.ts` — server-side read-only usage read.
- `src/app/ops/customer-execution/statement-action.ts` — the server action.
- `src/components/customer-execution/OperatorUsageStatementPanel.tsx` — the statement section (client).
- `src/app/ops/customer-execution/page.tsx` (+1 import, +1 prop) and `OperatorWorkloadsPanel.tsx` (mounts the section).
- Phase 1–7 checks: file-scope allowlist lines for these files only (Phase 7's scope and allowlist test also read the later-phase list).

## Boundaries

- CPU is the sole live customer execution substrate.
- GPU/TPU NOT_AVAILABLE.
- Virtual Silicon SIMULATION_ONLY.
- 4D-SCP STUB_ONLY.
- Physical chip NOT_ESTABLISHED.
- Acquisition gate LOCKED (0 of 5).
- Physical board remains "needs real board".

# Customer Execution v1, Phase 5: measured cost on the Paid conversion step

Phase 5 shows what a customer's own verified CPU runs cost, measured, at the configured rate, on the existing Paid conversion step of the customer pipeline:

Commercial Entry (/) → Workspace A (/workspace) → Workbench B (/workbench) → Proof (/workbench/proof) → Acceptance (/workbench/acceptance) → Paid conversion (/workbench/convert) → back to Workspace A (/workspace).

The pipeline stays primary. The cost panel is added evidence only. Nothing on any page is removed, moved or reordered, and the panel links back into the pipeline. Conversion stays a human decision: Phase 5 creates no payment, no invoice, no billing record and no database write.

## Where the panel is

| Page | Component | Placement |
| --- | --- | --- |
| /workbench/convert (Paid conversion step) | `MeasuredCostEvidencePanel` (section id `measured-cost-evidence`) | Mounted by a new route layout, `src/app/workbench/convert/layout.tsx`, which renders the unchanged page and then the panel. `page.tsx` is byte-identical to the Phase 5 base `9fcb0460` (the check enforces it). |

The panel links to the full measured evidence on the proof step (`/workbench/proof?workload=…#measured-execution-evidence`), states that conversion is a human decision, and names the next step: back to Workspace A.

## The rate: one server env var

| Variable | Meaning | Default |
| --- | --- | --- |
| `AETHEL_CPU_RATE_USD_PER_CPU_SECOND` | Price of one second of measured CPU time (`metered_cpu_ms`), in USD. Server-side only (not `NEXT_PUBLIC_`). | Unset. No value is hard-coded or suggested anywhere in the repo. |

- Validation: the trimmed value must be a plain decimal (optional exponent, e.g. `0.5` or `5e-1` style) that parses to a finite number greater than zero. Signs, hex, `Infinity`, `NaN`, separators, currency symbols and units are rejected.
- Unset or blank: `cost_rate.status = "unset"`. The panel says **no rate configured** and shows no cost (measured CPU milliseconds are still listed).
- Invalid: `cost_rate.status = "invalid"`, treated exactly like unset. The raw invalid text is never echoed in any response.
- The operator sets it in Vercel (Project → Settings → Environment Variables) and redeploys. Phase 5 does not set it anywhere.

## What the GET now carries (additive, read-time only)

`GET /api/v1/workloads/{id}` (same `authenticateTenant` Bearer check, same 401/404/503 behaviour) gains two fields on 200 responses. No stored record or event changes; `record_sha256` and the event chain are identical with and without a rate.

- `cost_rate` (contract `aethel.cost-rate/1`): `status` (configured / unset / invalid), `configured`, `usd_per_cpu_second` (number or null), `currency` ("USD" or null), `unit` ("USD per CPU-second"), `source` ("server config"), `env_var`, `basis`, `billing: "none"`, `note`.
- `execution.measured_cpu`: `verified_runs_metered`, `metered_cpu_ms_total` (sum of `metered_cpu_ms` over this workload's VERIFIED runs only; FAILED and incomplete runs are excluded), `unit: "metered_cpu_ms"`, `basis`. It also appears on the execute response, which uses the same derived view.

No new endpoint and no migration. The stored telemetry fields `cost_per_workload` and `rate_basis` stay null inside the hash-chained events, as recorded.

## The math (src/lib/customer-execution/cost.ts, pure)

All of it is measured, at the configured rate. `rate` is USD per CPU-second.

| Figure | Formula | Source fields |
| --- | --- | --- |
| Latest run cost | `metered_cpu_ms / 1000 × rate`, only if the latest run is VERIFIED; otherwise shown as excluded | `execution.latest_run.execution.metered_cpu_ms` |
| Per-arm median cost | `median_metered_cpu_ms / 1000 × rate`, only for arms with ≥ 1 verified sample | `execution.arm_comparison.arms[]` (verified samples of the arm cohort: same tenant, family, exact size) |
| Best vs reference | `(best median − reference median) / 1000 × rate`, the measured difference of two verified medians | `best_arm`, `reference_arm` (`mm-ijk-baseline` for int-matmul), `best_arm_status` |
| Total measured cost | `metered_cpu_ms_total / 1000 × rate` | `execution.measured_cpu` |

- The best arm is chosen by the policy on median execution time; its status (provisional / settled, or "not recorded" for policy /1 data) is shown next to it. The cost difference can be positive or negative and is stated as measured, lower or higher, never as a forecast or a savings claim.
- Phase 2-style data (no arm comparison) shows the latest run and the total only. Zero verified runs show no latest run and a total of $0 when a rate is set.
- Formatting: 4 significant digits in USD, no exponent notation.

## Security model for the tenant key

Same as Phase 4. The rate itself is not tenant data, but it is served only on the authenticated GET, next to the tenant's own workload.

- The customer types the tenant API key into an `<input type="password" autoComplete="off">` with no `name` attribute. The form handler calls `preventDefault()`, so the key is never serialised into a URL or a form post.
- The key is held only in React component state. It is never written to localStorage, sessionStorage, cookies, the URL, the console, logs or analytics. Clear wipes it.
- The only network call is one same-origin `fetch("/api/v1/workloads/{id}")` with `Authorization: Bearer <key>`, `cache: "no-store"` and `credentials: "omit"`.
- `?workload=wl-…` in the page URL prefills the workload id only, never the key.
- Paste the raw tenant key, not its SHA-256 hash; the hash lives only in `AETHEL_TENANT_KEYS`.

## Error table

| Condition | What the panel shows |
| --- | --- |
| Bad workload id format (checked before any request) | "Enter a workload id like wl- followed by 32 lowercase hex characters." |
| Key missing or malformed (checked before any request) | "Enter your tenant API key (16–256 characters: letters, digits, . _ ~ -)." |
| 401 | "401 Unauthorized: the tenant API key was not accepted. Check that you pasted the raw key (not its SHA-256 hash)." |
| 404 | "404 Not found: no workload with this id exists for this tenant." |
| 400 | "400 Bad request: the workload id is not in the expected format …" |
| 422 | "422 Integrity check failed: the stored workload or its events did not verify." |
| 503 | "503 Service unavailable: workload storage or tenant authentication is not configured or not reachable right now." |
| Network failure | "Network error: the request did not reach the server …" |
| 200 but not a workload body | "The response is not a workload record." |
| Rate unset / invalid / not served by an older deploy | "no rate configured" and no cost; measured CPU milliseconds still listed |
| Latest run not verified | Latest run cost shown as "run not verified: excluded from cost" |

## Verification

`npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/check-customer-execution-v1-phase5.ts` covers the rate parser (unset, invalid, valid), the cost math on the captured real responses of every shape (Phase 1 no runs, Phase 2, policy /1, policy /2) plus provisional, unverified and best-equals-reference cases, a fresh filesystem-backend run with a throwaway test tenant and a TEST rate (rate set, unset, invalid; 401; 404; chain unchanged by the rate), the panel's key-handling rules, the byte-identical convert page, no billing writes, the rate not being set anywhere in the repo, banned terms and file scope (pinned to base `9fcb0460`).

## Boundaries

- CPU is the sole live customer execution substrate.
- GPU/TPU NOT_AVAILABLE.
- Virtual Silicon SIMULATION_ONLY.
- 4D-SCP STUB_ONLY (shadow advisory only).
- Physical chip NOT_ESTABLISHED.
- Physical board "needs real board".
- Acquisition gate LOCKED (0 of 5).

Phase 5 makes no hardware performance claim. Costs are measured CPU time at a rate the operator configures; nothing is projected or forecast.

# Customer Execution v1, Phase 6: submit and run your own workload from Workbench B

Until Phase 6, a customer could create and execute a workload only with curl. Phase 6 adds a **Run your workload** panel to Workbench B (`/workbench`). It uses the existing endpoints only.

Commercial Entry (/) → Workspace A (/workspace) → **Workbench B (/workbench)** → Proof (/workbench/proof) → Acceptance (/workbench/acceptance) → Paid conversion (/workbench/convert) → back to Workspace A (/workspace).

The pipeline stays primary. The panel is added evidence only: it is appended as the last block of the existing page, and nothing is removed, moved or reordered. After a run it links on to Proof, Acceptance and Paid conversion with the workload id. Conversion stays a human decision. There is no payment, no invoice and no billing write.

## Where the panel is and why

| Page | Component | Placement |
| --- | --- | --- |
| /workbench (Workbench B) | `CustomerWorkloadRunner` (server wrapper) → `CustomerWorkloadRunnerPanel` (client), section id `run-your-workload` | `src/app/workbench/page.tsx` gets +2 lines: one import and one `<CustomerWorkloadRunner />` as the last child of `<main>`. Every original line is kept, in order, and the check compares against base `4c312053`. |

- **Why not a layout.** `src/app/workbench/layout.tsx` already exists and wraps every `/workbench/*` route (proof, acceptance, convert and every other step page), so mounting there would put the panel on every page. It is unchanged.
- **Why the page itself.** No check byte-compares the page. The existing gates are content checks (ISAACLAB_FIXTURE_LABEL, the acquisition gate markers), and those still hold. So the additive page edit is the narrowest mount that affects `/workbench` only.
- **Why a server wrapper.** It reads the accepted families, size ranges, int-sort distributions and seed range from the existing contract code (`FAMILY_IDS`, `SIZE_LIMITS`, `SORT_DISTRIBUTIONS`, `WORKLOAD_LIMITS.maxSeed`) and passes them as plain props. The client bundle never imports the workload engine.

## What a customer can submit (read from the server's code, not invented)

| Family | Size (inclusive) | Extra |
| --- | --- | --- |
| int-matmul | 8–320 | |
| int-gram | 8–320 | |
| int-sort | 16–400000 | distribution: uniform, few-unique or nearly-sorted (optional) |
| modp-convolution | 8–4096 | |
| modp-poly-square | 8–4096 | |

- The seed is a whole number from 0 to 4294967295.
- The request id (`client_request_id`) defaults to a readable id derived from the spec, such as `wb-int-matmul-n64-s7`, and can be edited.
- The same tenant and request id always map to the same workload.
- The client validates first, mirroring `validateWorkloadSubmission`. The server stays authoritative.

## Flow

1. Paste the raw tenant API key into the panel's password field. Use the raw key, not its SHA-256 hash.
2. **Submit workload** sends `POST /api/v1/workloads`.
   - **201**: the new workload id is shown and filled in.
   - **409 DUPLICATE_WORKLOAD**: the response carries the existing `workload_id`, so the panel says the workload already exists and uses that id. Nothing new is recorded.
3. **Run once / Run N times** sends `POST /api/v1/workloads/{id}/execute`, one measured, verified CPU run per call.
   - N is 1–5 per click (hard client cap). Runs go strictly one after another.
   - A batch stops on the first error or the first run that is not VERIFIED.
   - Buttons are disabled while a request is in flight, and a ref guard blocks double clicks.
   - Each run shows its state, arm, mode, execution ms, metered CPU ms and short output_sha256.
4. After each click, one `GET /api/v1/workloads/{id}` refreshes the result. It shows verified runs, chain status and length, the best arm so far with its status, and the cost at the configured rate (Phase 5's `cost_rate`): latest run cost and total measured cost of verified runs, or "no rate configured".
5. Links go to Proof (`/workbench/proof?workload=<id>#measured-execution-evidence`), Acceptance (`/workbench/acceptance?workload=<id>`) and Paid conversion (`/workbench/convert?workload=<id>`). They carry the id only.

## Server limits (unchanged; no server-side edit in Phase 6)

- 50 runs per workload (`EXECUTION_LIMITS.maxRunsPerWorkload`). Beyond that, execute returns 409 RUN_LIMIT_REACHED, and the panel says to submit a new workload.
- Bodies are capped at 16 KiB for submit and 1 KiB for execute.
- There is no per-tenant or per-time limit and no 429 today. The panel still maps a 429 should one be added.
- With the client cap, one click does at most 5 runs, and the server's 50-run cap bounds every workload.

## Security model for the tenant key (same as Phases 4 and 5)

- The key goes in an `<input type="password" autoComplete="off">` with no `name` attribute. Forms call `preventDefault()`, so nothing is ever serialised into a URL.
- The key is held in React component state only. It is never written to localStorage, sessionStorage, cookies, the URL, the console, logs or analytics. **Clear** wipes it.
- Requests go only to the existing same-origin endpoints, with `Authorization: Bearer <key>`, `cache: "no-store"` and `credentials: "omit"`. There is no middleware and no CORS concern: `authenticateTenant` reads only the Authorization header.
- `?workload=wl-…` prefills the workload id only. Links to the next steps carry the id only; the customer pastes the key again there.

## Error table

| Condition | What the panel shows |
| --- | --- |
| Key missing or malformed (before any request) | "Enter your tenant API key (16–256 characters …). Paste the raw key, not its SHA-256 hash." |
| Form invalid (before any request) | The specific problem (family, size range, seed range, distribution, request id) |
| 400 INVALID_SUBMISSION / INVALID_REQUEST | "400 Bad request: " plus the server's problem list |
| 400 other (e.g. INVALID_ID) | "400 Bad request: the workload id is not in the expected format …" |
| 401 | "401 Unauthorized: the tenant API key was not accepted. Check that you pasted the raw key (not its SHA-256 hash)." |
| 404 | "404 Not found: no workload with this id exists for this tenant." |
| 409 DUPLICATE_WORKLOAD with id | Not an error: "409 Already exists … its existing id … is used." |
| 409 DUPLICATE_WORKLOAD without id | Explains it and asks for a different request id or the existing id |
| 409 RUN_LIMIT_REACHED | "409 Run limit reached … Submit a new workload (new request id) to keep measuring." |
| 409 EXECUTION_CONFLICT | "409 Conflict: another run of this workload was being recorded at the same moment. Nothing was overwritten; run again." |
| 422 | "422 Integrity check failed: the stored workload or its events did not verify." |
| 429 (not served today) | "429 Too many requests: the server asked to slow down …" |
| 503 | "503 Service unavailable: workload storage or tenant authentication is not configured or not reachable right now." |
| Network failure | "Network error: the request did not reach the server …" |
| Run not VERIFIED | The batch stops: "Run N is FAILED (not verified); stopped." |

## Files

- `src/lib/customer-execution/runner-view.ts`: pure view model (options, validation, request builders, outcomes, error table, cap, sequential runner, stage links). It reuses `evidence-view.ts` and `cost.ts` rather than duplicating them.
- `src/components/customer-execution/CustomerWorkloadRunner.tsx` (server) and `CustomerWorkloadRunnerPanel.tsx` (client).
- `src/app/workbench/page.tsx`: +2 lines.
- `scripts/check-customer-execution-v1-phase6.ts`: pinned to base `4c312053`.
  - Unit cases: client/server validation agreement over a grid of forms, the request builders, submit outcomes, the error table, the cap, the sequential runner and the links.
  - End-to-end through the real route handlers with a throwaway test tenant: submit 201, duplicate 409, run once, run 5, cost via GET, 401, 404, 400 and the 50-run limit.
  - The additive page edit, key handling, zero server edits and file scope.
- The Phase 1–5 checks gain Phase 6 allowlist entries.

## Boundaries

- CPU is the sole live customer execution substrate.
- GPU/TPU NOT_AVAILABLE.
- Virtual Silicon SIMULATION_ONLY.
- 4D-SCP STUB_ONLY (shadow advisory only).
- Physical chip NOT_ESTABLISHED.
- Physical board "needs real board".
- Acquisition gate LOCKED (0 of 5).

Phase 6 makes no hardware performance claim. Every number shown is a measured CPU run of the customer's own workload.

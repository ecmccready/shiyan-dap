# Customer Execution v1, Phase 4: measured evidence in the proof and acceptance steps

Phase 4 shows a customer's own measured, verified CPU runs inside the existing customer pipeline:

Commercial Entry (/) → Workspace A (/workspace) → Workbench B (/workbench) → Proof (/workbench/proof) → Acceptance (/workbench/acceptance) → Paid conversion (/workbench/convert) → back to Workspace A (/workspace).

The pipeline stays primary. The new panels are added evidence only. No existing section of any page is removed, moved or reordered, and every panel links back into the pipeline.

## Where the panels are

| Page | Component | Placement |
| --- | --- | --- |
| /workbench/proof (Proof step) | `MeasuredExecutionEvidencePanel` (section id `measured-execution-evidence`) | Appended after the last existing block in each of the page's three render states (error, loading, loaded), so the panel stays usable even if `/api/metamorphic` fails. |
| /workbench/acceptance (Acceptance step) | `MeasuredExecutionEvidenceSummary` | Mounted by a new route layout, `src/app/workbench/acceptance/layout.tsx`, which renders the unchanged page and then the summary. The summary therefore appears after the existing `VirtualSiliconEvidenceEntry` block at the end of the page, while `page.tsx` stays byte-identical, as the existing evidence-entry checks require. It links to the full panel on the proof step and then names the next step: Paid conversion (a human decision), then back to Workspace A. |

Page edits are additive only. The proof page gains +4 lines (1 import, 3 mounts), and the check script compares every original line, in order, against the Phase 4 base `6664b3c0`. The acceptance page is byte-identical to that base.

## Security model for the tenant key

Workload evidence is tenant-scoped behind the existing `authenticateTenant` check of `GET /api/v1/workloads/{id}`. Phase 4 adds no endpoint, no server-side fetch and no stored key, and tenant data never becomes public.

- The customer types the tenant API key into an `<input type="password" autoComplete="off">` with no `name` attribute. The form handler calls `preventDefault()`, so the key is never serialised into a URL or a form post.
- The key is held only in React component state (`useState`). It is never written to localStorage, sessionStorage, cookies, the URL, the console, logs or analytics. The check script enforces this by scanning the source.
- The only network call is a single same-origin `fetch("/api/v1/workloads/<id>")` with `Authorization: Bearer <key>`, `cache: "no-store"` and `credentials: "omit"`.
- **Clear** sets the key to the empty string and drops the loaded view and any error.
- `?workload=wl-…` may prefill the workload id only, and only when it matches `^wl-[0-9a-f]{32}$`. The key is never read from the URL.
- Inputs are checked on the client before any request: the workload id must match the pattern above, and the key must match `^[A-Za-z0-9._~-]{16,256}$`.

This design was chosen because there is no existing customer session on these pages, and the owner's rules forbid inventing one or adding a proxy endpoint.

## Fields shown (all taken from the GET response only)

- Workload id; spec (family, size, seed); `run_count` and `verified_runs`.
- Latest run: index, state, selection mode, arm, `execution_ms`, `metered_cpu_ms`, and `output_sha256` in short form with a copy-full button. Cost reads "no rate configured" when `cost_per_workload` is null.
- Arm comparison table: verified samples, plus median, min and max for execution ms and metered CPU ms, and `overlaps_best`. Values missing from older records show as "not recorded".
- `best_arm` with a status badge (none, provisional or settled), the policy, and `next_selection`.
- Chain verified flag and length, and `record_sha256`.
- The label "Measured on server CPU (Vercel serverless)" and the recorded host.
- A boundary strip: CPU is the sole live customer execution substrate. 4D-SCP STUB_ONLY (shadow advisory only, not used in these runs). Physical board: "needs real board". Acquisition gate: LOCKED (0 of 5).
- "How to verify independently": a curl template that uses the `$TENANT_API_KEY` placeholder (the page never fills in a key), and a note on how `event_sha256` / `prev_event_sha256` link the chain.

The view model in `src/lib/customer-execution/evidence-view.ts` is a pure module. It accepts all recorded response shapes: Phase 1 with no runs, Phase 2 with no arm comparison, Phase 3 policy `aethel.arm-select/1` with no spread, and Phase 3.1 policy `aethel.arm-select/2`, plus responses where execution is unavailable.

## Error states

| Status | Message (from `errorMessage`) |
| --- | --- |
| 401 | Unauthorized: the tenant API key was not accepted (check the raw key, not its SHA-256 hash). |
| 404 | Not found: no workload with this id exists for this tenant. |
| 503 | Service unavailable: workload storage or tenant authentication is not configured or not reachable. |
| 400 | Bad request: the workload id is not in the expected format. |
| 422 | Integrity check failed: the stored workload or its events did not verify. |
| network | Network error: the request did not reach the server. |
| other | Unexpected response (HTTP status). |

## Boundaries (unchanged)

CPU is the sole live customer execution substrate. GPU/TPU NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY. 4D-SCP STUB_ONLY. Physical board "needs real board". Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5). The panels make no accelerator performance claims.

## Verification

`npx tsx scripts/check-customer-execution-v1-phase4.ts` covers:

- view mapping for each recorded response shape (`scripts/customer-execution-v1-phase4-responses.json`, captured locally with a test tenant and no keys);
- a fresh request through the real route using the panel's exact request;
- key handling;
- additive-only page edits and pipeline links;
- banned terms;
- protected paths and file scope.

# Customer Execution v1, Phase 6.1: keep the workload id after a reload, and explain a disabled Run button

Phase 6 added **Run your workload** to Workbench B (`/workbench`). In production a customer submitted a workload, reloaded the page, and found the workload id field empty and the **Run** button disabled, with nothing saying why. The reload cleared the panel's React state (the tenant key is kept in React state only, by design, so it is cleared too), and Run is disabled while the id is not valid (`disabled={busy || !idOk}`). The workload itself was never lost on the server.

Phase 6.1 is a small client-only fix. Base: main at `852a2f2b` (after PR #149).

Commercial Entry (/) → Workspace A (/workspace) → **Workbench B (/workbench)** → Proof (/workbench/proof) → Acceptance (/workbench/acceptance) → Paid conversion (/workbench/convert) → back to Workspace A (/workspace).

The pipeline stays primary. Nothing is added to, removed from or moved on any page: `src/app/workbench/page.tsx` is byte-identical to the base. Only the existing panel changes.

## What changes

1. **The address bar carries the workload id.**
   - After a successful submit (201 created, or 409 duplicate, which returns the existing id), and whenever the customer types in the workload id field, the panel updates the address bar with `window.history.replaceState` so it carries `?workload=<id>`.
   - A reload then fills the id again through the existing `?workload=` prefill, and Run is enabled (the key has to be pasted again, as before).
   - If the id is cleared or becomes invalid, `workload` is removed from the address bar.
   - Only the id is written. The tenant key is never put in the URL.
   - Other query parameters and the hash are kept.
   - `replaceState` adds no history entry and does not go through the Next.js router, so there is no navigation and no refetch. The existing `history.state` is passed through unchanged.
   - The URL is written only from event handlers (submit result, typing). It is still read only through the existing `useSyncExternalStore` hook, whose server snapshot is empty, so there is no hydration mismatch. The write happens only when the URL would change, so nothing loops.
   - A typed id still overrides `?workload=`, as in Phase 6. Because the address bar follows the typed value, the two agree after a reload.
2. **A hint when Run is disabled.**
   - While the id is not valid, a visible hint appears next to the buttons: "Enter or submit a workload id (wl- followed by 32 hex characters) to run." The Run button refers to it with `aria-describedby`.
   - While a request is in flight the button keeps its "Working…" label.
   - If the id is valid but the key field is empty, a softer hint says the key is needed. Run stays enabled, and the existing key check and 401 handling are unchanged.
3. **Unchanged:** the key input (password, `autoComplete="off"`, no `name` attribute, React state only, never in the URL, storage or cookies), **Clear** (wipes the key and results, keeps the id), `data-run-count`, the run cap, the requests and the stage links.

## Files

- `src/lib/customer-execution/runner-view.ts`: two pure helpers.
  - `urlWithWorkloadId(href, id)` builds the address-bar URL with or without `workload`.
  - `runHintOf(idOk, keyEntered)` chooses the hint text.
- `src/components/customer-execution/CustomerWorkloadRunnerPanel.tsx`: syncs the address bar and shows the hint.
- `scripts/check-customer-execution-v1-phase6-1.ts`: pinned to base `852a2f2b`.
- `scripts/check-customer-execution-v1-phase6.ts`:
  - P4 is narrowed. It still forbids browser storage, cookies, console, `pushState` and `location.href` writes, and now allows at most one `replaceState`, which must be the id-only one.
  - Its file scope gains the two Phase 6.1 files.
- The Phase 1–5 checks gain Phase 6.1 allowlist entries (file scope only).

## Boundaries

- CPU is the sole live customer execution substrate.
- GPU/TPU NOT_AVAILABLE.
- Virtual Silicon SIMULATION_ONLY.
- 4D-SCP STUB_ONLY (shadow advisory only).
- Physical chip NOT_ESTABLISHED.
- Physical board "needs real board".
- Acquisition gate LOCKED (0 of 5).

Phase 6.1 makes no hardware performance claim and no server-side change.

# Customer Execution v1 — Phase 7: read-only operator page

Base: main `442b2215` (after Phase 6.1, PR #150). Route: `/ops/customer-execution`. Check: `scripts/check-customer-execution-v1-phase7.ts`.

## What it shows

One place to watch real customer usage across every tenant, read-only:

- per workload: id, family and size (and distribution for int-sort), run count and verified count, the 50-run cap with runs left
  (flagged **near cap** at 10 or fewer left and **at cap** at 0), chain status and length, best arm with its provisional or settled
  status, total measured CPU ms of verified runs, and cost at the configured rate;
- per tenant: workloads, runs, verified runs, measured CPU, cost, near-cap and at-cap counts, chain or read problems;
- overall totals across tenants.

Figures come from the existing read path, so they match what each customer sees on proof, acceptance and convert:
tenant ids from the existing `AETHEL_TENANT_KEYS` map (ids only, never the hashes), then per tenant `store.list()`,
`getWorkload()` and `attachExecution()` (chain verification, arm comparison, measured CPU). Cost is
`metered_cpu_ms / 1000 × rate` with the rate from `AETHEL_CPU_RATE_USD_PER_CPU_SECOND` via `costRateConfig`; only the
formatted rate is shown. Display only: no payment, invoice or billing record.

## Access: fails closed, existing credential only

- The gate is the existing operator credential `LEDGER_ADMIN_SECRET` (already used by the ledger admin gate). No new secret,
  no new env value, no new API route, no migration.
- `LEDGER_ADMIN_SECRET` unset or empty: the route returns **404** and renders nothing (the page fails closed). The server action
  also stays locked.
- Set: the server HTML contains only a locked form and the boundary strip, never tenant data.
- The operator pastes the credential into a password input (autocomplete off, no name attribute, React state only). It is sent
  once as the argument of the page's server action (POST body to the same page, not an API route), compared as sha256 digests
  with `timingSafeEqual`, and wiped from state before the result arrives. A best-effort in-memory limiter allows 20 attempts per
  15 minutes per client address per server instance (no store, cookie or Redis write).
- Wrong, empty or rate-limited: locked, nothing tenant-related returned. Correct: the read-only view, held in React state only.
  Nothing goes to the URL, storage or cookies; reloading locks the page again. Clear wipes the credential and the view.
- The page is dynamic (`force-dynamic`, `connection()`, `force-no-store`) and `noindex, nofollow`. It is not linked from any
  customer-facing navigation.

Production setup: nothing new. `LEDGER_ADMIN_SECRET` is already configured; the operator needs its value to unlock.

## Pipeline

Commercial Entry → Workspace A → Workbench B → Proof → Acceptance → Paid conversion → Workspace A stays primary and unchanged.
No customer page, panel or existing customer-execution module is edited; nothing commercial, Medicare, robotics or
semiconductor is removed or moved.

## Files

- `src/lib/customer-execution-operator/operator-view.ts` — pure view helpers (rows, cap state, totals, formatting).
- `src/lib/customer-execution-operator/operator-read.ts` — server-side gate and read-only cross-tenant read.
- `src/app/ops/customer-execution/page.tsx`, `actions.ts` — the page and its single server action.
- `src/components/customer-execution/OperatorWorkloadsPanel.tsx` — the client panel.
- Phase 1–6.1 checks: file-scope allowlist lines for these files only.

The two library files live in their own folder beside `src/lib/customer-execution/`, so that folder stays byte-identical:
the Phase 6 and 6.1 checks forbid any change inside it, and their assertions are kept unchanged.

## Boundaries

- CPU is the sole live customer execution substrate.
- GPU/TPU NOT_AVAILABLE.
- Virtual Silicon SIMULATION_ONLY.
- 4D-SCP STUB_ONLY.
- Physical chip NOT_ESTABLISHED.
- Acquisition gate LOCKED (0 of 5).
- Physical board remains "needs real board".

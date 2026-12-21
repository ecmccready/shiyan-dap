# M187: Live Commercial Evidence (`aethel.live-commercial-evidence/1`)

Read-only, presentation-only commercial orchestration evidence mounted on `/workbench/proof` and `/workbench/acceptance`.

## What It Surfaces
- **Compact Summary Strip:** Displays the verified M181–M186 commercial orchestration stack (`6` stages, `48/48` gates), the `9` additive `/api/v1/orchestrator/**` routes, containment integrity (`0` unverified admissions, `0` bad charges), the core metric (`Verified useful outcomes / Total compute cost`), and the acquisition gate status (`Acquisition gate LOCKED (0 of 5)`).
- **3 Default-Closed `CalmDisclosure` Drawers:**
  1. `Verified Orchestration Stack (M181–M186)` — milestone table with contract IDs, gate counts, and verified `CPU_LIVE` capabilities.
  2. `Additive Agent & Lifecycle API Surface (9 routes)` — read-only inventory of M184 and M186 endpoints plus fail-closed auth/RBAC rules, noting sealed `/api/v1/runs` and `/api/v1/exec/**` remain untouched.
  3. `Honest Scope Limits & Substrate Boundaries` — explicit scope limits and boundary strip.

## Files
- `src/lib/enterprise-orchestration-evidence/view-model.ts` (pure browser-safe view model)
- `src/components/EnterpriseOrchestrationEvidenceCard.tsx` (route-gated client component)
- `src/app/layout.tsx` (2-line additive mount)
- `scripts/check-m187-live-commercial-evidence.ts` (offline gates `E1–E6`)

## Verification
```bash
npx tsx scripts/check-m187-live-commercial-evidence.ts
```

## Honest Scope Limits & Boundaries
- Controlled, generated `CPU_LIVE` benchmark workloads on one host; Run 2 cost reductions come from reusing persisted verified strategies to skip cold strategy search, not claiming to beat a customer's tuned baseline.
- M185 Neon Postgres DDL is committed ready for operator-approved deployment rather than auto-applied.
- Strictly read-only UI evidence: zero network fetches, zero DB writes, zero new API endpoints, zero achieved-savings claims.
- CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

# P0 — Unified Workspace A (`aethel.unified-workspace-a/1`)

## Purpose

P0 consolidates M188 coordination, M189 external Workbench onboarding, and M190 acquisition intelligence onto one canonical Workspace A identity model and the existing M185 Neon Postgres persistence adapter.

## What is unified

- Canonical tenant, workspace, workbench, opportunity, and execution-run identities.
- Shared transactional event/evidence ledger with SHA-256 hash chaining.
- M188/M189/M190 module stores committed through the M185 `SqlQueryExecutor` contract.
- Direct M189 admission into the M188 coordination fabric.
- Production HTTP routes for M184, M186, M189, and M190 use the shared store instead of isolated OS temp directories.

## Persistence

- Production/shared mode: `DATABASE_URL` → M185 `NeonPostgresExecutor`.
- Offline CI: deterministic disk-backed SQL snapshot under `.aethel/workspace-a/` when `DATABASE_URL` is absent.
- Additive schema: `src/lib/cloud-persistence-neon/schema/002_p0_unified_workspace_a.sql`.

## Verification

```bash
AETHEL_MILESTONE_REGRESSION=1 npx tsx scripts/check-p0-unified-workspace-a.ts
```

## Honest scope limits

- CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".
- Controlled internal CPU_LIVE workloads only; no achieved customer savings are claimed.

# M182 — Autonomous Multi-Workbench Orchestrator (`aethel.autonomous-workbench-orchestrator/1`)

**Boundary strip:** CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5)

## Why M182 Compounds M180 + M181

M180 proved real `CPU_LIVE` recursive strategy selection with bit-exact independent oracle verification and bounded experience. M181 proved that Workspace A can oversee multiple isolated Workbenches with atomic transactions, RBAC/tenant enforcement, idempotency, hash-chained auditing, and in-memory cold-restart snapshots.

M182 (`aethel.autonomous-workbench-orchestrator/1`) combines both into an autonomous enterprise orchestration plane that is genuinely greater than the sum of its parts:

1. **Intent-Driven Autonomous Routing & On-Demand Provisioning:** Callers submit a `WorkloadIntent` (`familyId`, `size`, `seed`, `tenantId`, `idempotencyKey`, optional `maxCostMs`) **without** specifying a `workbenchId`. Workspace A enforces RBAC and tenant boundaries first (zero CPU work on refusal), then either routes to an active specialized Workbench covering that family/size or autonomously provisions a new isolated Workbench on demand.
2. **Append-Only On-Disk Hash-Chained Ledger & True Crash-Recovery Replay:** Every provisioning, commit, rollback, quarantine, failover, re-admission, and experience-clear event is appended to an on-disk hash-chained JSONL file (`ledger.jsonl`) alongside SHA-256-sealed per-Workbench snapshot files (`snapshots/<workbenchId>.json`) and sealed metadata (`orchestrator-meta.json`). Destroying the in-memory orchestrator and calling `AutonomousWorkbenchOrchestrator.recoverFromDisk(storageDir)` verifies the entire on-disk hash chain and every snapshot seal, detects even a 1-byte mutation deterministically, and restores all Workbenches, budgets, idempotency caches, quarantine states, and persisted experience stores.
3. **Portfolio & Per-Workbench Core Commercial Metric:** Computes and reconciles `Verified useful outcomes / Total compute cost` across every Workbench and the full portfolio using exact integer-microsecond accounting, plus cold Run 1 vs post-crash warm Run 2 portfolio efficiency ratios.
4. **Autonomous Circuit-Breaker Quarantine, Hot-Spare Failover & Audited Recovery:** Repeated oracle verification mismatches (rolled back with zero charge and zero admitted experience) automatically quarantine the affected Workbench. The next intent for that family automatically fails over by provisioning a fresh isolated replacement Workbench and committing bit-exact. Unauthorized recovery attempts are refused and audited; privileged `RECOVERY_OPERATOR` re-admission restores the quarantined Workbench to `ACTIVE` so it can execute bit-exact again.
5. **Sealed Executive Evidence Bundle:** Emits a deterministic SHA-256-sealed evidence payload carrying the verbatim truth boundaries, reconciliation proof, Run 1 vs post-crash Run 2 table, and explicit scope limits.

## Files Added (Strictly Additive)

- `src/lib/autonomous-workbench-orchestrator/contract.ts` — contracts, types, specialization domain catalog, honest scope limits
- `src/lib/autonomous-workbench-orchestrator/durable-ledger.ts` — append-only hash-chained on-disk JSONL ledger, per-Workbench snapshot persistence, fail-closed verification
- `src/lib/autonomous-workbench-orchestrator/orchestrator.ts` — `AutonomousWorkbenchOrchestrator`, crash-recovery replay, circuit-breaker quarantine/failover/re-admission, portfolio metrics, sealed executive evidence
- `src/lib/autonomous-workbench-orchestrator/index.ts` — public barrel exports
- `scripts/check-m182-autonomous-workbench-orchestrator.ts` — offline verification gates `O1–O8`
- `docs/m182-autonomous-workbench-orchestrator.md` — architecture and verification documentation

## Verification Gates (`O1–O8`)

Run:

```bash
npx tsx scripts/check-m182-autonomous-workbench-orchestrator.ts
```

- **O1:** Autonomous on-demand provisioning & routing across all 5 families without `workbenchId` + RBAC/tenant/budget refusals with zero CPU work.
- **O2:** Durable on-disk JSONL ledger + per-Workbench snapshot persistence + true crash-restart replay reconstructing exact Workbenches, budgets, and experience partitions.
- **O3:** On-disk 1-byte tamper detection on both `ledger.jsonl` and `snapshots/<workbenchId>.json`.
- **O4:** Post-crash idempotency (exact committed receipt replay with zero re-execution and zero second charge; conflicting payload rejected).
- **O5:** Post-crash warm `CPU_LIVE` Run 2 across all 5/5 families (5/5 bit-exact oracle matches, 5/5 measured cost reductions vs cold Run 1) + causal ablation on `wb-linear-algebra-01` leaving peer Workbenches warm.
- **O6:** Autonomous circuit-breaker quarantine on injected verification mismatches, automatic isolated failover provisioning + bit-exact commit on `wb-ordering-02`, unprivileged recovery refusal, and privileged re-admission + bit-exact commit on `wb-ordering-01`.
- **O7:** Exact portfolio & per-Workbench `Verified useful outcomes / Total compute cost` reconciliation + sealed SHA-256 executive evidence bundle.
- **O8:** Repo hygiene & honesty check (zero sealed-path edits, zero deletions, zero banned terms, zero TypeScript `any`).

## Honest Scope Limits

- Execution substrate is real host CPU only (`CPU_LIVE`); GPU and TPU are `NOT_AVAILABLE`.
- Workloads are controlled, deterministic M180/M172 benchmark families on a single host, not external customer production traffic.
- Run 2 cost reductions come from reusing persisted verified strategy selections after crash-restart and skipping cold candidate characterization, not from outperforming an externally hand-tuned baseline.
- Workbench isolation is enforced in-process per tenant/Workbench state partition and on-disk per-Workbench snapshot file, not via hardware virtualization or separate OS containers.
- Virtual Silicon remains `SIMULATION_ONLY`, 4D-SCP remains `STUB_ONLY`, physical silicon remains `NOT_ESTABLISHED`, and the commercial acquisition gate remains `LOCKED (0 of 5)`.
- Library and offline verification suite only: no new HTTP API routes, database migrations, billing writes, or UI wiring.
- No achieved, projected, or guaranteed savings are claimed.

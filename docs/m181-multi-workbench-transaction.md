# M181 - Production-Grade Transactional Multi-Workbench Control Plane

Contract: `aethel.multi-workbench-transaction/1`

## Why M181

The commercial front door in `README.md` is **Compute / Silicon**, measured by **Verified useful outcomes / Total compute cost**. M180 proved, on real `CPU_LIVE` workloads, that one Workspace A / Workbench B loop improves Run 2 because of verified knowledge persisted by Run 1.

M181 takes the next step toward a general-purpose autonomous enterprise compute platform without waiting for an external customer workload: it shows that **Workspace A can repeatedly create, isolate, oversee, operate, measure, recover, and recursively improve multiple specialized Workbenches** on controlled, real `CPU_LIVE` workloads, with production-grade transaction semantics.

## What M181 adds

Additive library `src/lib/multi-workbench-transaction/`, offline check `scripts/check-m181-multi-workbench-transaction.ts`, and this note. No UI, API, migration, secret, billing, or sealed-path change. M180 is reused read-only (bounded experience ledger, measured CPU execution, independent reference oracle, hashing helpers).

| Enterprise capability | How M181 implements and proves it |
| --- | --- |
| Workbench isolation | Workspace A provisions `wb-linear-algebra` (`int-matmul`, `int-gram`), `wb-ordering` (`int-sort`), and `wb-modular-poly` (`modp-convolution`, `modp-poly-square`). Each has its own tenant/workbench identity, bounded experience partition, budget, idempotency receipt cache, and failure domain. A Workbench rejects families or sizes it does not own, and each partition retains only its own signatures. |
| Workspace oversight | Before any transaction begins, Workspace A checks principal identity, tenant identity, role permissions (`provision`, `execute`, `audit`, `recover`), Workbench scope, family ownership, and idempotency. Denials are recorded in the audit ledger and execute no CPU work. |
| Closed-loop optimization | Each Workbench runs Run 1 (cold characterization of every candidate on the host CPU) -> independent bit-exact verification -> commit -> Run 2 (warm, new input, after a cold restart of the whole Workspace state). Cost is measured host CPU time of every strategy execution plus every independent verification, expressed at the configured rate. |
| Proprietary learning | Verified knowledge is admitted to the Workbench's bounded, hash-chained M180 experience partition only at COMMIT. Cold restart re-verifies partitions, receipts, audit, and the snapshot seal. Clearing one Workbench's experience returns only that Workbench to cold cost; sibling Workbenches stay warm. |
| Enterprise foundation | Atomic lifecycle `PREPARE -> AUTHORIZE -> EXECUTE -> VERIFY -> ACCOUNT -> COMMIT \| ROLLBACK`, idempotency keys, rollback on verification mismatch or budget exhaustion, tamper-evident hash-chained audit ledger, structured observability spans per transaction, and per-Workbench plus Workspace cost accounting. |

## Transaction semantics

- A committed idempotency key replayed with the same request returns the exact committed receipt (`IDEMPOTENT_REPLAY`) without re-executing or charging again. The same key with a different request is rejected as `REJECTED_IDEMPOTENCY_CONFLICT`.
- On rollback, the Workbench restores its exact pre-transaction experience partition, so no unverified experience is admitted and no committed cost is charged. Incurred CPU work is still recorded separately.
- Controlled fault injection (a corrupted copy of the delivered output checked by the real independent oracle, or budget exhaustion) exists only for offline failure-recovery verification and never changes oracle truth.

## Honest scope

- Controlled, generated `CPU_LIVE` workloads on one host; not an external customer workload.
- The Run 2 cost reduction comes from reusing the Workbench's verified persisted strategy and skipping cold strategy search. It does not claim the chosen kernel beats a customer's own tuned baseline.
- Workbench isolation is in-process (separate identity, partition, budget, receipt cache, and failure domain per Workbench), not OS-process or hardware isolation.
- Pure library plus offline verification harness; not yet wired to HTTP endpoints, database migrations, or the live Proof and Acceptance pages.
- No achieved, projected, or guaranteed savings are claimed.

CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".

## Run

```bash
npx tsx scripts/check-m181-multi-workbench-transaction.ts
```

# M183 — Universal Failure Containment Protocol (`aethel.universal-failure-protocol/1`)

## Why M183 Was Built

After M182 established autonomous multi-Workbench provisioning, durable disk replay, and verification-mismatch quarantine, a clear reliability gap remained: **failure detection was not yet equivalent to universal failure containment**. An unexpected runtime exception during execution, Workbench provisioning, or durable persistence could escape the normal failure-handling path, and only `ROLLBACK_VERIFICATION_MISMATCH` triggered quarantine.

M183 resolves this weakness with a strictly additive universal failure containment protocol built read-only on top of M180, M181, and M182 (zero edits to any existing or sealed path).

## Six Capabilities Delivered

1. **Universal Fault Catch & Classification (`FailureClass`):** Every execution, provisioning, and persistence boundary is wrapped so zero unexpected exceptions escape uncaught. Faults are classified into deterministic typed classes (`EXECUTION_UNEXPECTED_EXCEPTION`, `EXECUTION_VERIFICATION_MISMATCH`, `EXECUTION_BUDGET_EXHAUSTED`, `PROVISIONING_UNEXPECTED_EXCEPTION`, `PROVISIONING_POLICY_DENIED`, `PERSISTENCE_WRITE_FAILURE`, `PERSISTENCE_PARTIAL_WRITE_RECOVERED`, `PERSISTENCE_COMMITTED_TAMPER`) with SHA-256-sealed incident records.
2. **Guaranteed Recoverable Terminal State:** Every submitted intent follows a strict lifecycle (`SUBMITTED` -> `IN_FLIGHT` -> `COMMITTED` | `ROLLED_BACK` | `FAILED_CONTAINED` | `FAILED_OVER_AND_COMMITTED` | `RECOVERED_ABORTED_IN_FLIGHT`) backed by a write-ahead `intent-journal.jsonl`. Every call to `submitContainedIntent` returns a SHA-256-sealed `ContainedTransactionReceipt`, and any uncommitted `IN_FLIGHT` entry left by a crash is reconciled on restart to `RECOVERED_ABORTED_IN_FLIGHT` with zero charge and zero experience admission.
3. **Idempotency Across Committed, Interrupted, and Failed Transactions:** Replaying a committed `idempotencyKey` returns the exact committed receipt with zero re-execution and zero second charge. Replaying an interrupted (`RECOVERED_ABORTED_IN_FLIGHT`) or contained-failure key with the same payload retries cleanly to a single commit. Reusing any key with a conflicting payload is rejected as `REJECTED_IDEMPOTENCY_CONFLICT`.
4. **Atomic Write-Ahead Epoch Persistence (`atomic-store.ts`):** Coordinates `ledger.jsonl`, `snapshots/<workbenchId>.json`, `snapshots/.committed-prev/<workbenchId>.json`, `metadata.json`, and `intent-journal.jsonl` around a single atomic `metadata.json` rename commit point. Startup recovery rolls back orphaned `.tmp` files, torn trailing ledger lines beyond `metadata.ledgerLength`, and uncommitted snapshot renames (`PERSISTENCE_PARTIAL_WRITE_RECOVERED`), while strictly rejecting 1-byte tampering of committed ledger, snapshot, or metadata records (`PERSISTENCE_COMMITTED_TAMPER`).
5. **Universal Quarantine & Safe Automatic Failover:** Quarantines unhealthy Workbenches on unexpected execution exceptions, persistence write failures, and verification mismatch thresholds. Automatically provisions an isolated replacement Workbench and commits bit-exact when safe (authorized, within tenant budget, within failover limit), and refuses unsafe failover cleanly with `FAILED_CONTAINED`, zero charge, and zero admission. Privileged `RECOVERY_OPERATOR` can re-admit quarantined Workbenches; unprivileged attempts are refused.
6. **Zero Bad Charges, Zero Unverified Admissions & Core Metric Reconciliation:** Enforces `unverifiedAdmissions === 0`, `nonCommittedChargeMs === 0`, and exact portfolio reconciliation of `Verified useful outcomes / Total compute cost` alongside a SHA-256-sealed executive evidence bundle.

## Verification Gates (`F1-F8`)

Run `npx tsx scripts/check-m183-universal-failure-protocol.ts`:

- **F1:** Unexpected execution exception caught, classified (`EXECUTION_UNEXPECTED_EXCEPTION`), Workbench quarantined, isolated failover commits bit-exact with zero bad charge on the faulted Workbench.
- **F2:** Provisioning exception caught (`PROVISIONING_UNEXPECTED_EXCEPTION`), zero dangling Workbench, subsequent retry provisions cleanly and commits bit-exact.
- **F3:** Persistence write failure contained (`PERSISTENCE_WRITE_FAILURE`) + simulated torn trailing ledger line, orphaned `.tmp` file, and uncommitted snapshot rename rolled back cleanly on restart (`PERSISTENCE_PARTIAL_WRITE_RECOVERED`) with zero lost committed transactions.
- **F4:** Committed 1-byte tamper detection on `ledger.jsonl`, committed snapshot, and `metadata.json` deterministically rejected (`PERSISTENCE_COMMITTED_TAMPER`).
- **F5:** Interrupted `IN_FLIGHT` intent reconciled on restart to `RECOVERED_ABORTED_IN_FLIGHT` (zero charge, zero admission), safe retry commits once, committed replay returns exact receipt with zero re-execution, and conflicting payload rejected (`REJECTED_IDEMPOTENCY_CONFLICT`).
- **F6:** Unsafe failover refused when tenant budget is exhausted (`FAILOVER_REFUSED_TENANT_BUDGET_EXHAUSTED`), unprivileged recovery refused, and privileged `RECOVERY_OPERATOR` re-admission restores the Workbench to active bit-exact commits.
- **F7:** Real `CPU_LIVE` Run 1 -> crash-restart -> Run 2 warm continuity across all 5/5 families (`int-matmul`, `int-gram`, `int-sort`, `modp-convolution`, `modp-poly-square`) with 5/5 bit-exact oracle matches, 5/5 lower Run 2 CPU time, exact portfolio reconciliation, and sealed evidence bundle.
- **F8:** Repo hygiene & honesty check (zero sealed-path edits, zero deletions, zero banned terms, zero TypeScript `any`).

## Honest Scope Limits

- Execution substrate is real host CPU only (`CPU_LIVE`); GPU and TPU remain `NOT_AVAILABLE`.
- Workloads are controlled, deterministic M180/M172 benchmark families on a single host, not external customer production traffic.
- Run 2 cost reductions come from reusing persisted verified strategy selections across crash-restarts and skipping cold candidate search, not from beating an externally hand-tuned baseline.
- Durable persistence uses local filesystem atomic write-ahead epochs, not a distributed multi-node consensus database.
- Workbench isolation is enforced in-process per Workbench state partition and on-disk per-Workbench snapshot file, not via hardware virtualization or separate OS containers.
- Virtual Silicon remains `SIMULATION_ONLY`, 4D-SCP remains `STUB_ONLY`, physical silicon remains `NOT_ESTABLISHED`, and the commercial acquisition gate remains `LOCKED (0 of 5)`.
- Library and offline verification suite only: no new HTTP API routes, database migrations, billing writes, or UI wiring.
- No achieved, projected, or guaranteed customer savings are claimed.

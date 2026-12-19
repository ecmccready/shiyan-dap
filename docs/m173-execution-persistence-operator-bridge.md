# M173 - Production persistence, accounting, and operator protocol integration

Contract: `aethel.execution-store/1` (Option A: zero UI, zero DB migrations, zero new API routes, zero sealed-path edits).

M173 makes the merged M172 `aethel.execution/1` protocol operationally production-grade without changing it.
It composes on top of M172's verified primitives (`runExecutionProtocol`, `ExecutionReceipt`,
`WorkspaceASelfEngine`, `serializePolicyState`, `deserializePolicyState`) by import only.

## Files

| Path | Role |
| --- | --- |
| `src/lib/execution-protocol-store/repository.ts` | `ExecutionProtocolRepository` async contract (Postgres-ready), `InMemoryExecutionRepository`, `FileSystemExecutionRepository` |
| `src/lib/execution-protocol-store/accounting.ts` | Strictly separated `CPU_LIVE` and `VIRTUAL_RESEARCH_SIMULATION_ONLY` ledger certifications |
| `src/lib/execution-protocol-store/limits.ts` | `ResourceBudget` contract, defaults, `enforceResourceBudget()` typed guards |
| `src/lib/customer-execution-operator/execution-protocol-bridge.ts` | Additive `OperatorExecutionBridge` |
| `scripts/check-m173-production-persistence.ts` | Standalone verification CLI, gates P1-P7 |
| `docs/m173-execution-persistence-operator-bridge.md` | This spec |

## Repository contract

- `appendReceipt(receipt, { expectedPartition? })` verifies the SHA-256 receipt seal and substrate tags before
  writing, routes the receipt into the `CPU_LIVE` or `VIRTUAL_RESEARCH_SIMULATION_ONLY` partition, returns
  `IDEMPOTENT_DUPLICATE` for an identical repeated `receiptId`, and rejects a conflicting duplicate
  `receiptId` or a partition mismatch.
- `listReceipts({ providerClass?, familyId?, verified?, limit? })` re-verifies every stored seal on read.
- `savePolicySnapshot(serializedPolicy)` verifies the Workspace A policy seal and writes an atomic, versioned
  snapshot with a monotonic sequence number.
- `loadLatestPolicySnapshot()` re-verifies the snapshot seal and the full snapshot chain on load and raises
  the typed `ExecutionStoreError` on corrupted or tampered storage.
- `getLedgerSummary(providerClass)` returns the strictly separated accounting summary.
- `commitReceiptAndPolicy(receipt, serializedPolicy | null)` commits a sealed receipt and the updated policy
  snapshot atomically.

The interface is async so a future Neon Postgres adapter (separate migration approval required) can sit behind
the same contract without changing callers.

### Filesystem layout

```
<root>/cpu-live-receipts.jsonl
<root>/virtual-research-receipts.jsonl
<root>/policy-snapshots/policy-00000001.json ...
<root>/commit-journal.json   (only during an in-flight atomic commit)
```

Writes use write-temp, fsync, rename. An atomic commit first writes a sealed write-ahead journal holding the
receipt and the next policy snapshot; the receipt log and snapshot are then applied and the journal removed.
A crash mid-commit is completed on the next open.

## Accounting

- `CPU_LIVE` customer ledger: verified runs, rejected/unverified runs, total verified useful outcomes, total
  deterministic operation cost, aggregate `verifiedUsefulOutcomesPerTotalComputeCost`, per-family breakdown for
  `int-matmul`, `int-gram`, `int-sort`, `modp-convolution`, `modp-poly-square`, and a SHA-256
  `ledgerSha256` seal. Wall-clock telemetry is summarized separately and excluded from the seal.
- `VIRTUAL_RESEARCH_SIMULATION_ONLY` research ledger: separate verified counts and cycle-cost summaries across
  `scp4d_fsd`, `scp4d_ede`, `tetrix_vertex_bridged`, `tetrix_cavity_hubbed`, tagged
  `liveCustomerEligible: false`, `physicalHardwareExcludedFromAcceptance: true`,
  `physicalBoardStatus: "needs real board"`, with its own SHA-256 seal.
- A virtual research receipt can never enter the CPU ledger and vice versa.

## Resource limits

`ResourceBudget`: `maxProblemSize`, `maxBatchWorkloads`, `maxReceiptBytes`, `maxPolicyBytes`,
`maxWallClockMs`, `maxStoredReceiptsPerLedger`. `enforceResourceBudget()` runs before execution and before
persistence and returns typed rejections: `REJECTED_PROBLEM_SIZE_EXCEEDED`, `REJECTED_BATCH_LIMIT_EXCEEDED`,
`REJECTED_PAYLOAD_BYTES_EXCEEDED`, `REJECTED_LEDGER_CAPACITY_EXCEEDED`, `REJECTED_WALL_CLOCK_EXCEEDED`.
Rejected runs never mutate persisted state or the in-memory policy.

## Operator bridge

- `executeCustomerWorkload(input)`: only `CPU_LIVE`; resource-bounded; runs the full 9-stage loop
  `DECLARE -> CHARACTERIZE -> SELECT -> EXECUTE -> VERIFY -> MEASURE -> COMMIT -> GENERALIZE -> RECURSE`;
  persists the sealed receipt and updated policy atomically; returns the receipt and ledger summary.
- `executeVirtualResearchWorkload(input)`: only `VIRTUAL_RESEARCH_SIMULATION_ONLY`; persisted separately.
- `exploreAndCommit(input, partition)`: cold baseline plus every candidate strategy, then
  COMMIT -> GENERALIZE -> RECURSE of verified exploration receipts and a persisted policy snapshot.
- `OperatorExecutionBridge.coldRestartFromRepository(repo, budget)`: hydrates a brand-new bridge and engine
  exclusively from persisted storage.
- `getOperationalSnapshot()`: `cpuLiveCert`, `virtualResearchCert`, `policySha256`, boundary metadata.

## Verification gates

| Gate | Check |
| --- | --- |
| P1 | Filesystem persistence across a real isolated child-process restart; policy bit-exact; Round 2 warm `self()` improves all 5 CPU families |
| P2 | Disk tampering of receipt logs and policy snapshots detected and rejected; untampered control loads |
| P3 | Strict ledger separation, separate seals, cross-partition appends and cross-entry-point runs rejected |
| P4 | Typed resource-limit rejections with persisted state unchanged |
| P5 | Operator bridge end-to-end across 5 CPU/BYOB families and 4 virtual regimes; in-memory/filesystem parity |
| P6 | Cross-run determinism of `certificationBundleSha256` |
| P7 | Zero regression of M172, V1.5, Tetrix, PR #169 hashes and hardware-boundary metadata |

Run: `npx tsx scripts/check-m173-production-persistence.ts` (add `--json` for the bundle).

## Boundaries

CPU is the sole live customer execution substrate. GPU/TPU NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY.
4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Physical board remains "needs real board".

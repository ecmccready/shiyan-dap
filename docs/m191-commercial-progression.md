# M191: Commercial Progression Stages & Human-Approval Commitment Gate (`aethel.commercial-progression/1`)

## Overview

M191 makes the customer pipeline stages explicit and enforces a fail-closed human-approval gate for external commitments. The front door is Compute Optimization (`COMPUTE_SILICON`); the other verticals (`PHYSICAL_AI_ROBOTICS`, `TELEMATICS_GOVERNANCE`, `MEDICARE`) stay separate and are never deleted or conflated with front-page Compute.

Strict pipeline:

`COMMERCIAL_ENTRY -> WORKSPACE_A_INTAKE -> WORKBENCH_B_EXECUTION -> PROOF_EVIDENCE -> ACCEPTANCE_REVIEW -> PAID_CONVERSION_APPROVAL -> WORKSPACE_A_ACTIVE_LOOP`

`WORKSPACE_A_ACTIVE_LOOP` returns to Workspace A and may re-delegate to Workbench B for recursive optimization. `CLOSED_DECLINED` is the terminal exit from `ACCEPTANCE_REVIEW`. Stage skipping is rejected with `INVALID_TRANSITION` (HTTP 422), and every rejected transition is written to the hash-chained audit trail.

Strictly additive: new files only, with read-only imports from M180 (`autonomous-optimization-proof`) and M184 (`agent-orchestrator-api`).

## Records

- `CommercialEngagementRecord`: `engagementId`, `tenantId`, `vertical`, `workloadKind` (`CONTROLLED_INTERNAL` | `EXTERNAL_CUSTOMER`), `stage`, optional `opportunityId` (M190 provenance link), `declaredComputeScope`, `workbenchExecutionProof`, `virtualSiliconAdvisory`, `acceptanceRecord`, `humanCommitmentApprovals`, `commitmentDecisions`, `recursiveOptimizationCycles`, `stageHistory`.
- `WorkbenchExecutionProof`: real `CPU_LIVE` execution, independent M172 oracle verdict, `verifiedOutcomes`, `totalComputeCostCpuMs`, `outcomesPerSec`, `bitExact`, `proofSha256`, HMAC-SHA256 `signature`.
- `VirtualSiliconEvidence`: `substrate: "SIMULATION_ONLY"`, `evidenceOnly: true`, bound to the `CPU_LIVE` `proofSha256`; only attachable in `PROOF_EVIDENCE` or `ACCEPTANCE_REVIEW`.
- `HumanCommitmentApproval`: `approvedBy`, `approvedAt`, `scope` (`EXTERNAL_COMMUNICATION`, `COMMERCIAL_PROPOSAL`, `ACCEPTANCE_COMMITMENT`, `PAID_CONVERSION`), `dealId` (= `engagementId`), `proofBundleSha256`, HMAC-SHA256 `signature`.
- `AcquisitionGateSummary`: `gateState`, `verifiedExternalCustomerProofs`, `requiredExternalCustomerProofs: 5`, `controlledInternalProofs`, `note`.
- Hash-chained `ProgressionAuditEntry` trail and one atomic (write-temp, fsync, rename) JSON store sealed with a store-wide SHA-256; every record is sealed individually.

## Measured metric

Core metric: `Verified useful outcomes / Total compute cost` (`outcomes/s`). Workbench B characterizes every candidate M172 strategy, delivers the fastest bit-exact strategy again for `repeats` measured runs, and verifies the delivered output bit-exactly against the independent M172 reference oracle. A corrupted output, execution fault, or budget overrun leaves the engagement at `WORKBENCH_B_EXECUTION` with 0 verified outcomes.

## Rejection rules (fail-closed)

| Condition | Code | HTTP |
| --- | --- | --- |
| Malformed engagement / identifiers | `INVALID_ENGAGEMENT` | 422 |
| Unknown vertical / vertical differs from engagement | `INVALID_VERTICAL` / `VERTICAL_MISMATCH` | 422 |
| `GPU_LIVE`, `SILICON_LIVE`, `SIMULATION_ONLY` entry substrate claims | `UNSUPPORTED_SUBSTRATE` | 422 |
| Tenant differs from caller tenant | `TENANT_MISMATCH` | 403 |
| Missing / conflicting `Idempotency-Key` | `IDEMPOTENCY_KEY_REQUIRED` / `IDEMPOTENCY_CONFLICT` | 422 / 409 |
| Stage skipping or wrong-stage action | `INVALID_TRANSITION` | 422 |
| Acceptance without verified bit-exact `CPU_LIVE` proof | `CPU_LIVE_PROOF_REQUIRED` | 422 |
| Virtual Silicon outside allowed stages, not `evidenceOnly`, or not `SIMULATION_ONLY` | `VIRTUAL_SILICON_EVIDENCE_REJECTED` | 422 |
| Commitment / conversion without approval | `HUMAN_APPROVAL_REQUIRED` | 403 |
| Forged, unrecorded, wrong-scope, wrong-deal, mismatched-proof or cross-engagement approval | `INVALID_APPROVAL` | 403 |
| Store or audit tamper | `PERSISTENCE_COMMITTED_TAMPER` | 503 |

## Human-approval commitment gate

Only an `ADMIN` principal may record a `HumanCommitmentApproval`, and only when `proofBundleSha256` matches the engagement's verified `CPU_LIVE` proof. A commitment or paid conversion is authorized only by a signed, recorded approval bound to the same tenant, engagement, deal, proof and scope. Authorized decisions are recorded with `executed: false`; this module performs no outbound messages, billing writes or Stripe calls.

## Acquisition gate

Controlled internal engagements never increment `verifiedExternalCustomerProofs`. An `EXTERNAL_CUSTOMER` engagement counts only after it reaches `WORKSPACE_A_ACTIVE_LOOP` with verified `CPU_LIVE` proof and an `ADMIN` records an explicit human attestation. The gate stays `LOCKED` until 5 such proofs exist; in this milestone it remains `LOCKED (0 of 5)`.

## Additive HTTP routes

All routes use M184 fail-closed HMAC-SHA256 bearer auth and tenant isolation.

- `POST /api/v1/orchestrator/progression/engagements`: create engagement (`ADMIN`/`OPERATOR`, `Idempotency-Key` required).
- `GET /api/v1/orchestrator/progression/engagements`: tenant engagements (optional `?vertical=`, `?engagementId=`) + `AcquisitionGateSummary`.
- `POST /api/v1/orchestrator/progression/advance`: `action` = `WORKSPACE_A_INTAKE`, `WORKBENCH_B_EXECUTION` (optional `Idempotency-Key`), `ATTACH_VIRTUAL_SILICON`, `SUBMIT_ACCEPTANCE`, `DECLINE`.
- `POST /api/v1/orchestrator/progression/commit`: `action` = `REQUEST_COMMITMENT` (default), `RECORD_APPROVAL` (`ADMIN`), `APPROVE_PAID_CONVERSION`, `ATTEST_EXTERNAL_PROOF` (`ADMIN`).

## Verification (`G1`–`G8`)

```bash
npx tsx scripts/check-m191-commercial-progression.ts
npx tsc --noEmit
npm run typecheck
npm run lint
npm run build
```

## Honest scope limits

- `CPU_LIVE` is the sole live customer execution substrate; GPU/TPU `NOT_AVAILABLE`.
- Engagements, approvals and attestations are controlled internal records; no external customer has been contacted, quoted or billed by this module.
- Human approvals are HMAC-SHA256 sealed by the platform approval authority keyed by `AETHEL_AGENT_TOKEN_SECRET`; they record authorization, not a cryptographic identity of the human approver.
- Virtual Silicon evidence is declared advisory content (`SIMULATION_ONLY`, `evidenceOnly: true`); M191 does not run a Virtual Silicon model.
- The persisted store is a local atomic file (default under the OS temp dir, overridable with `AETHEL_PROGRESSION_STORE_DIR`); multi-instance cloud persistence is not established in M191.
- Virtual Silicon remains `SIMULATION_ONLY`, 4D-SCP remains `STUB_ONLY`, physical silicon remains `NOT_ESTABLISHED`, and the physical board remains "needs real board".
- No achieved savings or hardware performance claims are made.

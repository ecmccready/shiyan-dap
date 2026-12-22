# M190: Persistent Acquisition Intelligence, Opportunity Registry & Feedback Loop (`aethel.acquisition-intelligence/1`)

## Overview

M190 makes acquisition intelligence persistent for the first vertical (Compute / Silicon). Agent A discovers an opportunity and registers it in a tenant-scoped, provenance-bound opportunity registry. Agent B validates it on real deterministic `CPU_LIVE` workloads in an isolated Workbench. Workspace A promotes or rejects it, and only verified Agent B `CPU_LIVE` outcomes update the learned per-family discovery priors, so the next discovery ranking reflects measured `outcomes/s`.

Loop: `Agent A discover -> registry (provenance) -> Agent B isolated CPU_LIVE validate -> Workspace A decide -> feedback prior update -> next rankDiscoveryQueue`.

Strictly additive: new files only, with read-only imports from M180 (`autonomous-optimization-proof`) and M184 (`agent-orchestrator-api`).

## Opportunity lifecycle

`DISCOVERED` -> `QUEUED_FOR_VALIDATION` -> `VALIDATING` -> `VALIDATED_PROMOTED` | `VALIDATED_REJECTED`

`VALIDATED_PROMOTED` -> `AWAITING_HUMAN_OUTREACH_APPROVAL` (when outreach is requested without a valid approval). Any non-validating status may move to `ARCHIVED`.

## Records

- `OpportunityRecord`: `opportunityId`, `tenantId`, `discoveredByAgentId` (Agent A), `sourceProvenance` (`sourceKind`, `sourceRef`, `observedAt`, `evidenceSha256`, `substrateClaim`: `CPU_LIVE` | `SIMULATION_ONLY`), `provenanceSha256`, `targetFamily` (one of the five M180 `CPU_LIVE` families), `hypothesis` (structured, sealed), `status`, `statusHistory`, `priorScoreAtDiscovery`, `priorRankAtDiscovery`, `validationResult`, `workspaceDecision`, timestamps. Each record carries a `recordSha256` seal.
- `AcquisitionGateStatus`: `gateState: "LOCKED"`, `verifiedCustomerProofs: 0`, `requiredCustomerProofs: 5`, `note: "Acquisition gate LOCKED (0 of 5)"`. Controlled internal validations never change it.
- `DiscoveryPriorRecord`: per tenant and family `outcomesPerSec`, `validationPassRate`, `sampleCount`, `verifiedOutcomeCount`, `rejectedValidationCount`, `lastUpdatedAt`, `priorRank`. `outcomesPerSec` changes only from verified Agent B `CPU_LIVE` outcomes; rejected and `SIMULATION_ONLY` validations never raise it.
- `ValidationResult`: SHA-256 sealed and HMAC-SHA256 signed Agent B report (characterization of every candidate strategy, delivered strategy, bit-exact independent oracle verdict, measured CPU cost, `outcomesPerSec`).
- `WorkspaceDecision`, `AcquisitionFeedbackEvent`, `HumanOutreachApprovalRecord`, `OutreachDecision`, and a hash-chained `AcquisitionAuditEntry` trail.
- One atomic (write-temp, fsync, rename) JSON store sealed with a store-wide SHA-256; every record is sealed individually.

## Measured metric

Core metric: `Verified useful outcomes / Total compute cost` (`outcomes/s`).

Agent B characterizes every candidate M172 strategy for the family, selects the fastest bit-exact strategy, delivers it again for `repeats` measured runs, and verifies the delivered output bit-exactly against the independent M172 reference oracle. `outcomesPerSec = repeats * 1000 / (delivered CPU ms + independent verifier CPU ms)`. Characterization cost is recorded separately as `characterizationCpuMs`. Only bit-exact delivered outcomes are counted, and only they are charged (`committedChargeMs`).

## Rejection rules (fail-closed)

| Condition | Code | HTTP |
| --- | --- | --- |
| Malformed discovery / provenance | `INVALID_DISCOVERY` | 422 |
| `evidenceSha256` does not match supplied evidence | `PROVENANCE_DIGEST_MISMATCH` | 422 |
| `GPU_LIVE`, `SILICON_LIVE` or other substrate claims | `UNSUPPORTED_SUBSTRATE` | 422 |
| Unknown target family | `UNSUPPORTED_FAMILY` | 422 |
| Tenant differs from caller tenant | `TENANT_MISMATCH` | 403 |
| Missing / conflicting `Idempotency-Key` | `IDEMPOTENCY_KEY_REQUIRED` / `IDEMPOTENCY_CONFLICT` | 422 / 409 |
| Corrupted output, execution fault | `VALIDATED_REJECTED` (`ORACLE_MISMATCH`, `EXECUTION_FAULT`), 0 prior inflation, 0 unverified admissions, 0 bad charges | 200 |
| `SIMULATION_ONLY` opportunity | recorded `evidenceOnly`, `VALIDATED_REJECTED` / `RECORDED_EVIDENCE_ONLY`, priors unchanged | 200 |
| Outreach without approval | `HUMAN_APPROVAL_REQUIRED` | 403 |
| Forged, unknown, mismatched or wrong-opportunity approval | `INVALID_APPROVAL` | 403 |
| Store or audit tamper | `PERSISTENCE_COMMITTED_TAMPER` | 503 |

## Human outreach approval gate

`HumanOutreachApprovalRecord` binds `opportunityId`, `evidenceSha256`, `provenanceSha256`, scope and approver, and is HMAC-SHA256 signed by the platform approval authority. Only an `ADMIN` principal may record one, and only for a promoted opportunity. `requestExternalOutreach` authorizes only when a recorded, signature-valid approval matches the opportunity and its provenance digest. Even then the decision is `AUTHORIZED_RECORDED_NOT_EXECUTED`: `executed: false`, `outboundNetworkCalls: 0`. Default policy: `externalCommunicationAllowed: false`, `externalCommitmentAllowed: false`, `requiresExplicitHumanApproval: true`.

## Additive HTTP routes

All routes use M184 fail-closed HMAC-SHA256 bearer auth and tenant isolation.

- `POST /api/v1/orchestrator/acquisition/opportunities`: Agent A discovery registration (`ADMIN`/`OPERATOR`, `Idempotency-Key` required).
- `GET /api/v1/orchestrator/acquisition/opportunities`: tenant registry, ranked queue, learned family priors, feedback events, `AcquisitionGateStatus`.
- `POST /api/v1/orchestrator/acquisition/validate`: Agent B isolated `CPU_LIVE` validation, Workspace A decision and feedback update (optional `Idempotency-Key`).
- `POST /api/v1/orchestrator/acquisition/outreach`: `action` = `REQUEST_OUTREACH` (default) or `RECORD_APPROVAL` (`ADMIN` only).

## Verification (`Q1`–`Q8`)

```bash
npx tsx scripts/check-m190-acquisition-intelligence.ts
npx tsc --noEmit
npm run typecheck
npm run lint
npm run build
```

## Honest scope limits

- `CPU_LIVE` is the sole live customer execution substrate; GPU/TPU `NOT_AVAILABLE`.
- Discovery is internal: opportunities come from declared internal sources with a provenance digest. No external crawling, scraping or outreach is performed.
- Measured `outcomes/s` are local host CPU measurements of controlled internal workloads; they are not customer proofs and do not unlock the acquisition gate, which remains `LOCKED (0 of 5)`.
- `SIMULATION_ONLY` opportunities are `evidenceOnly` and never update discovery priors.
- The persisted store is a local atomic file; multi-instance cloud persistence for acquisition intelligence is not established in M190.
- Virtual Silicon remains `SIMULATION_ONLY`, 4D-SCP remains `STUB_ONLY`, physical silicon remains `NOT_ESTABLISHED`, and the physical board remains "needs real board".
- No achieved savings or hardware performance claims are made.

# M189: External Workbench Registration & Controlled Sandboxed Onboarding (`aethel.external-workbench-onboarding/1`)

## Overview

M189 adds the foundation for onboarding externally provided Workbenches into the first-vertical Workspace A ecosystem. Agent A discovers a candidate capability; the candidate registers with a signed manifest; Agent B validates it inside an isolated sandbox on real deterministic `CPU_LIVE` workloads; Workspace A decides admission only when the sandbox passed **and** an explicit human approval record is bound to the manifest; suspension and terminal revocation fail closed.

Strictly additive: new files only, read-only imports from M180 (`autonomous-optimization-proof`) and M184 (`agent-orchestrator-api`).

## Lifecycle

`REGISTERED` -> `SANDBOX_VALIDATING` -> `SANDBOX_PASSED` / `SANDBOX_FAILED` -> `AWAITING_HUMAN_APPROVAL` -> `ADMITTED_ACTIVE` | `SUSPENDED` | `REVOKED`

- `REVOKED` is terminal: admission, re-validation, suspension, new approvals and new delegations are rejected (`409 WORKBENCH_REVOKED`).
- Delegations are accepted only while `ADMITTED_ACTIVE`.

## Registration manifest (`ExternalWorkbenchManifest`)

Signed fields: `workbenchId`, `providerOrg`, `tenantId`, `declaredSubstrateClass` (`CPU_LIVE` | `SIMULATION_ONLY`), `supportedFamilies`, `evidenceOnly`, `candidateProfile`, `resourceLimits` (`maxCpuMs`, `maxMemoryMb`, `networkEgress: "DENIED"`), plus `manifestSha256` and an HMAC-SHA256 `signature`.

Rejected fail-closed:

| Condition | Code | HTTP |
| --- | --- | --- |
| Bad schema / fields | `INVALID_MANIFEST` | 422 |
| Digest or HMAC mismatch | `INVALID_MANIFEST_SIGNATURE` | 422 |
| `GPU_LIVE`, `SILICON_LIVE` or other claims | `UNSUPPORTED_SUBSTRATE` | 422 |
| `SIMULATION_ONLY` without `evidenceOnly: true` | `EVIDENCE_ONLY_REQUIRED` | 422 |
| `networkEgress` not `DENIED` | `EGRESS_NOT_DENIED` | 422 |
| Manifest tenant differs from caller tenant | `TENANT_MISMATCH` | 403 |
| Missing / conflicting `Idempotency-Key` | `IDEMPOTENCY_KEY_REQUIRED` / `IDEMPOTENCY_CONFLICT` | 422 / 409 |

## Agent B isolated sandbox

Each declared family runs twice inside fresh worker threads with a memory ceiling and a wall-clock timeout (a runaway candidate is terminated). The honest profile executes the real deterministic M172 baseline CPU kernel; Agent B verifies every output bit-exactly against the independent M172 reference oracle, checks determinism across the two runs, measures wall-clock and CPU cost, and checks for egress or external-commitment attempts (always blocked, `networkEgress: "DENIED"`). The result is a `SandboxValidationReport` sealed with SHA-256 and HMAC-SHA256.

Corrupted output, thrown faults, egress attempts, commitment attempts and resource exhaustion all yield `SANDBOX_FAILED` with `0` unverified admissions and `0` bad charges; a failed candidate cannot be admitted even with human approval. `SIMULATION_ONLY` candidates may pass only as `evidenceOnly` and are `INELIGIBLE_EVIDENCE_ONLY_SIMULATION`.

## Human approval and Workspace A decision

`HumanApprovalRecord` carries `approvalId`, `approvedBy`, `approvedAt`, `reason`, `scope` (`EXTERNAL_WORKBENCH_ADMISSION` | `EXTERNAL_COMMITMENT` | `EXTERNAL_COMMUNICATION`), `scopeHash`, `targetWorkbenchId`, `manifestSha256` and an HMAC-SHA256 signature. `decideAdmission` admits to `ADMITTED_ACTIVE` only if `SANDBOX_PASSED`, the signed report verifies, the substrate is `CPU_LIVE`, a valid approval for `EXTERNAL_WORKBENCH_ADMISSION` matches `manifestSha256`, the tenant matches and the Workbench is not suspended or revoked. Otherwise it records a rejection decision (`HUMAN_APPROVAL_REQUIRED`, `INVALID_APPROVAL`, ...).

Default external interaction policy: `externalCommunicationAllowed: false`, `externalCommitmentAllowed: false`, `requiresExplicitHumanApproval: true`. Even an authorized external commitment is only recorded; this module performs no outbound communication.

## Persistence and audit

One atomic (write-temp, fsync, rename) JSON store holds records, approvals, decisions, idempotency entries and a hash-chained `OnboardingAuditEntry` trail, sealed with a store-wide SHA-256. Every record, report, approval and decision is individually sealed. Any 1-byte change is rejected with `503 PERSISTENCE_COMMITTED_TAMPER`. A restarted process hydrates the same sealed state.

## Additive HTTP routes

All routes use M184 fail-closed HMAC-SHA256 bearer auth and tenant isolation.

- `POST /api/v1/orchestrator/onboarding/register`: register a candidate (`ADMIN`/`OPERATOR`, `Idempotency-Key` required).
- `GET /api/v1/orchestrator/onboarding/register`: list the tenant's candidates.
- `POST /api/v1/orchestrator/onboarding/validate`: run Agent B sandbox validation.
- `POST /api/v1/orchestrator/onboarding/admit` (`ADMIN`): `action` = `REQUEST_APPROVAL`, `RECORD_APPROVAL`, `DECIDE_ADMISSION`, `AUTHORIZE_EXTERNAL_INTERACTION`, `SUSPEND`, `REVOKE`.
- `PATCH /api/v1/orchestrator/onboarding/admit`: suspend. `DELETE /api/v1/orchestrator/onboarding/admit`: revoke.

## Verification (`X1`–`X8`)

```bash
npx tsx scripts/check-m189-external-workbench-onboarding.ts
npx tsc --noEmit
npm run typecheck
npm run lint
npm run build
```

## Honest scope limits

- `CPU_LIVE` is the sole live customer execution substrate; GPU/TPU `NOT_AVAILABLE`.
- External candidate behaviour is modelled by declared, signed sandbox candidate profiles executed against real deterministic M180/M172 `CPU_LIVE` kernels in isolated worker threads. No third-party code is downloaded or executed and no outbound network call is made.
- The sandbox worker relies on the TypeScript loader already present in the parent process (as under `npx tsx`); if a worker cannot load, the candidate fails closed with `SANDBOX_WORKER_FAILURE`.
- The persisted store is a local atomic file; multi-instance cloud persistence for onboarding is not established in M189.
- Virtual Silicon remains `SIMULATION_ONLY`, 4D-SCP remains `STUB_ONLY`, physical silicon remains `NOT_ESTABLISHED`, the acquisition gate remains `LOCKED (0 of 5)`, and the physical board remains "needs real board".
- Core metric: `Verified useful outcomes / Total compute cost` (`outcomes/s`). No achieved savings or hardware performance claims are made.

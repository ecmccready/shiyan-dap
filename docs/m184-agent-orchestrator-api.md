# M184: Agent-Facing Orchestrator API & Scoped Agent Identity (`aethel.agent-orchestrator-api/1`)

## Purpose
M184 exposes M183's universal failure containment orchestrator over additive Next.js App Router HTTP endpoints with fail-closed HMAC-SHA256 scoped agent bearer tokens, per-tenant isolation, HTTP `Idempotency-Key` semantics, RBAC-gated Workbench recovery, live token revocation, and a clean `OrchestratorRuntimeStore` adapter boundary ready for M185 cloud persistence.

## Additive Endpoints (`export const runtime = "nodejs";`)
All routes live strictly under `src/app/api/v1/orchestrator/**` and leave all sealed endpoints (`/api/v1/runs`, `/api/v1/exec/**`) untouched:

| Method | Path | Required Scope / Role | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/v1/orchestrator/intents` | `orchestrator:execute` | Execute a real `CPU_LIVE` contained intent with mandatory `Idempotency-Key` header (`200`, `400`, `401`, `403`, `409`, `422`, `503`) and `X-Idempotency-Replayed` header. |
| `GET` | `/api/v1/orchestrator/workbenches` | `orchestrator:read` | List strictly tenant-scoped Workbenches, statuses, budgets, experience counts, fault counts, and per-Workbench `Verified useful outcomes / Total compute cost` metrics. |
| `GET` | `/api/v1/orchestrator/evidence` | `orchestrator:evidence` | Return the SHA-256-sealed portfolio evidence bundle with reconciled core metrics and honest status boundaries. |
| `POST` | `/api/v1/orchestrator/workbenches/[workbenchId]/recover` | `orchestrator:recover` + `RECOVERY_OPERATOR` or `ADMIN` | Audited M183 recovery and re-admission of a quarantined Workbench. |
| `POST` | `/api/v1/orchestrator/identities/revoke` | `orchestrator:identity:manage` + `ADMIN` | Immediately revoke a target agent `tokenId` (persisted across restarts). |

## Identity & Permission Model
- **Token format:** `aethel_ag_v1.<payload_b64url>.<sig_b64url>` signed with HMAC-SHA256 and verified using `crypto.timingSafeEqual`.
- **Fail-closed configuration:** When `AETHEL_AGENT_TOKEN_SECRET` is unset (or shorter than 16 characters), all endpoints refuse requests with `503 AUTH_NOT_CONFIGURED` and perform zero CPU work. No hardcoded production secrets exist.
- **Scoped claims:** `tokenId`, `agentId`, `tenantId`, `role` (`ADMIN`, `OPERATOR`, `EXECUTOR`, `AUDITOR`, `RECOVERY_OPERATOR`), `scopes`, optional `allowedFamilies`, optional `allowedWorkbenches`, `maxCostMsPerIntent`, `issuedAt`, and `expiresAt`.
- **Zero CPU work on refusal:** Every `401` or `403` refusal is recorded in the hash-chained API audit trail before touching the M183 execution engine.

## Storage Boundary (Prepared for M185)
`AgentOrchestratorApiRuntime` depends only on the `OrchestratorRuntimeStore` interface. M184 provides `FilesystemOrchestratorRuntimeStore`, which isolates each tenant into its own M183 atomic epoch directory and persists token revocations atomically. M185 will implement a Neon Postgres `OrchestratorRuntimeStore` behind the same interface without altering any HTTP route or identity contract.

## Verification (`scripts/check-m184-agent-orchestrator-api.ts`)
- **A1:** Fail-closed authentication (`401` on missing, malformed, tampered, expired, and revoked tokens; `503` when secret is unconfigured; zero CPU execution).
- **A2:** Scoped permissions & tenant isolation (`403` on missing scope, cross-tenant request, disallowed family, budget cap exceeded; zero CPU execution).
- **A3:** Live HTTP `CPU_LIVE` Run 1 -> crash-restart runtime reload -> Run 2 across all 5/5 families (5/5 bit-exact oracle matches, 5/5 lower Run 2 CPU time) + zero cross-tenant Workbench leakage.
- **A4:** HTTP `Idempotency-Key` enforcement (`400` missing, `200` + `X-Idempotency-Replayed: true` post-crash replay with zero re-execution, `409` conflict).
- **A5:** Failure containment over HTTP (injected execution exception -> quarantine + isolated failover -> bit-exact commit) and RBAC-gated recovery (`403` for `EXECUTOR`, `200` for `RECOVERY_OPERATOR`).
- **A6:** Live `POST /identities/revoke` (`403` for non-admin, `200` for admin, immediate and post-restart `401 AUTH_TOKEN_REVOKED`).
- **A7:** `GET /evidence` returns reconciled `Verified useful outcomes / Total compute cost`, valid SHA-256 seal, and explicit honest status tags.
- **A8:** Repo hygiene & honesty (0 sealed/prior edits, 0 deletions, 0 banned terms, 0 TS wildcards).

## Honest Scope Limits
- Execution substrate is real host CPU only (`CPU_LIVE`); GPU and TPU remain `NOT_AVAILABLE`.
- Workloads are controlled, deterministic M180/M172 benchmark families on a single host, not external customer production traffic.
- Run 2 cost reductions come from reusing persisted verified strategy selections across restarts and skipping cold strategy search, not from beating an externally hand-tuned baseline.
- Persistence uses M183 local filesystem atomic epoch stores behind `OrchestratorRuntimeStore`; multi-instance Neon Postgres persistence is scheduled for M185.
- Virtual Silicon remains `SIMULATION_ONLY`, 4D-SCP remains `STUB_ONLY`, physical chip remains `NOT_ESTABLISHED`, and the acquisition gate remains `LOCKED (0 of 5)`.
- No achieved, projected, or guaranteed customer savings are claimed.

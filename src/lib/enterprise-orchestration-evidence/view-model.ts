/**
 * Pure, browser-safe, read-only view model for M187 Live Commercial Evidence
 * (aethel.live-commercial-evidence/1) mounted on /workbench/proof and /workbench/acceptance.
 *
 * Strictly static presentation data: zero node: imports, zero network calls, zero mutations.
 */

export const LIVE_COMMERCIAL_EVIDENCE_CONTRACT = "aethel.live-commercial-evidence/1" as const;

export const ALLOWED_ENTERPRISE_EVIDENCE_ROUTES = [
  "/workbench/proof",
  "/workbench/acceptance",
] as const;

export type EnterpriseEvidenceRoute = (typeof ALLOWED_ENTERPRISE_EVIDENCE_ROUTES)[number];

export function isEnterpriseEvidenceRoute(pathname: string): boolean {
  return (ALLOWED_ENTERPRISE_EVIDENCE_ROUTES as readonly string[]).includes(pathname);
}

export interface VerifiedMilestoneRow {
  readonly milestoneId: string;
  readonly title: string;
  readonly contractId: string;
  readonly gateRange: string;
  readonly gatesPassed: number;
  readonly gatesTotal: number;
  readonly substrate: "CPU_LIVE";
  readonly capabilities: string;
}

export interface AdditiveApiRouteRow {
  readonly milestoneId: "M184" | "M186";
  readonly method: "GET" | "POST";
  readonly path: string;
  readonly authPolicy: string;
  readonly purpose: string;
}

export interface EnterpriseOrchestrationEvidenceView {
  readonly contractId: typeof LIVE_COMMERCIAL_EVIDENCE_CONTRACT;
  readonly coreMetric: string;
  readonly substrateBadge: "CPU_LIVE";
  readonly modeBadge: "Read-only";
  readonly totalStages: number;
  readonly totalGatesPassed: number;
  readonly totalGates: number;
  readonly totalAdditiveRoutes: number;
  readonly unverifiedAdmissions: number;
  readonly nonCommittedChargeMs: number;
  readonly acquisitionGateStatus: string;
  readonly sealedRoutesNotice: string;
  readonly milestones: readonly VerifiedMilestoneRow[];
  readonly additiveRoutes: readonly AdditiveApiRouteRow[];
  readonly authRules: readonly string[];
  readonly scopeLimits: readonly string[];
  readonly boundaryStrip: string;
}

export const ENTERPRISE_ORCHESTRATION_BOUNDARY_STRIP =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

export const ENTERPRISE_ORCHESTRATION_EVIDENCE_VIEW: EnterpriseOrchestrationEvidenceView = {
  contractId: LIVE_COMMERCIAL_EVIDENCE_CONTRACT,
  coreMetric: "Verified useful outcomes / Total compute cost",
  substrateBadge: "CPU_LIVE",
  modeBadge: "Read-only",
  totalStages: 6,
  totalGatesPassed: 48,
  totalGates: 48,
  totalAdditiveRoutes: 9,
  unverifiedAdmissions: 0,
  nonCommittedChargeMs: 0,
  acquisitionGateStatus: "Acquisition gate LOCKED (0 of 5)",
  sealedRoutesNotice:
    "All 9 orchestrator endpoints are strictly additive under /api/v1/orchestrator/**. Existing sealed routes /api/v1/runs and /api/v1/exec/** remain untouched.",
  milestones: [
    {
      milestoneId: "M181",
      title: "Multi-Workbench Transaction Control Plane",
      contractId: "aethel.multi-workbench-transaction/1",
      gateRange: "T1–T8",
      gatesPassed: 8,
      gatesTotal: 8,
      substrate: "CPU_LIVE",
      capabilities:
        "Per-Workbench isolation, RBAC enforcement, idempotency keys, atomic rollback on verification mismatch, tamper-evident audit trail, and exact cost reconciliation.",
    },
    {
      milestoneId: "M182",
      title: "Autonomous Orchestrator & Durable Ledger",
      contractId: "aethel.autonomous-workbench-orchestrator/1",
      gateRange: "O1–O8",
      gatesPassed: 8,
      gatesTotal: 8,
      substrate: "CPU_LIVE",
      capabilities:
        "Intent-level routing without caller-supplied workbenchId, on-demand Workbench provisioning, cold crash-recovery replay, 1-byte tamper rejection, and circuit-breaker failover.",
    },
    {
      milestoneId: "M183",
      title: "Universal Failure Containment Protocol",
      contractId: "aethel.universal-failure-protocol/1",
      gateRange: "F1–F8",
      gatesPassed: 8,
      gatesTotal: 8,
      substrate: "CPU_LIVE",
      capabilities:
        "Execution, provisioning, and persistence fault containment, atomic write-ahead epochs, torn-tail recovery, zero unverified experience admission, and zero charge for non-committed work.",
    },
    {
      milestoneId: "M184",
      title: "Agent-Facing API & Scoped Identity",
      contractId: "aethel.agent-orchestrator-api/1",
      gateRange: "A1–A8",
      gatesPassed: 8,
      gatesTotal: 8,
      substrate: "CPU_LIVE",
      capabilities:
        "5 additive /api/v1/orchestrator/** routes, fail-closed HMAC-SHA256 scoped bearer tokens, tenant isolation, HTTP Idempotency-Key replay/conflict guards, and live token revocation.",
    },
    {
      milestoneId: "M185",
      title: "Multi-Instance Neon Postgres Cloud Persistence",
      contractId: "aethel.cloud-persistence-neon/1",
      gateRange: "P1–P8",
      gatesPassed: 8,
      gatesTotal: 8,
      substrate: "CPU_LIVE",
      capabilities:
        "5-table idempotent Postgres DDL, Instance A to Instance B CPU_LIVE warm handoff, optimistic epoch fencing (409 on stale epoch), transactional rollback, and cross-instance revocation sync.",
    },
    {
      milestoneId: "M186",
      title: "Managed Agent & Workbench Lifecycle",
      contractId: "aethel.agent-lifecycle/1",
      gateRange: "L1–L8",
      gatesPassed: 8,
      gatesTotal: 8,
      substrate: "CPU_LIVE",
      capabilities:
        "4 additive /api/v1/orchestrator/lifecycle/** routes, PROVISIONED/ACTIVE/PAUSED/DRAINING/QUARANTINED/RETIRED transition guards, terminal immutability, and multi-instance lifecycle synchronization.",
    },
  ],
  additiveRoutes: [
    {
      milestoneId: "M184",
      method: "POST",
      path: "/api/v1/orchestrator/intents",
      authPolicy: "Scoped bearer token (intents:execute) + Idempotency-Key",
      purpose: "Submit intent-level CPU_LIVE workload through M183 contained orchestrator.",
    },
    {
      milestoneId: "M184",
      method: "GET",
      path: "/api/v1/orchestrator/workbenches",
      authPolicy: "Scoped bearer token (workbenches:read) + tenant isolation",
      purpose: "List tenant-scoped provisioned Workbenches and health state.",
    },
    {
      milestoneId: "M184",
      method: "GET",
      path: "/api/v1/orchestrator/evidence",
      authPolicy: "Scoped bearer token (evidence:read)",
      purpose: "Read SHA-256-sealed portfolio evidence bundle and reconciled core metric.",
    },
    {
      milestoneId: "M184",
      method: "POST",
      path: "/api/v1/orchestrator/workbenches/[workbenchId]/recover",
      authPolicy: "RECOVERY_OPERATOR role required (403 for EXECUTOR)",
      purpose: "Privileged re-admission of a quarantined Workbench after audit review.",
    },
    {
      milestoneId: "M184",
      method: "POST",
      path: "/api/v1/orchestrator/identities/revoke",
      authPolicy: "ADMIN role required",
      purpose: "Persistently revoke a scoped agent token across restarts and instances.",
    },
    {
      milestoneId: "M186",
      method: "GET",
      path: "/api/v1/orchestrator/lifecycle",
      authPolicy: "Scoped bearer token (lifecycle:read) + tenant isolation",
      purpose: "Inspect managed Workbench lifecycle states and transition audit history.",
    },
    {
      milestoneId: "M186",
      method: "POST",
      path: "/api/v1/orchestrator/lifecycle/provision",
      authPolicy: "OPERATOR/ADMIN lifecycle:manage scope + Idempotency-Key",
      purpose: "Provision a managed Workbench in PROVISIONED state under tenant quotas.",
    },
    {
      milestoneId: "M186",
      method: "POST",
      path: "/api/v1/orchestrator/lifecycle/[workbenchId]/transition",
      authPolicy: "Role-gated lifecycle transition guard (PROVISIONED/ACTIVE/PAUSED/DRAINING/QUARANTINED/RETIRED)",
      purpose: "Apply validated state transitions with terminal RETIRED immutability.",
    },
    {
      milestoneId: "M186",
      method: "POST",
      path: "/api/v1/orchestrator/lifecycle/intents",
      authPolicy: "Scoped bearer token (intents:execute) + lifecycle admission guard",
      purpose: "Route CPU_LIVE intents only to ACTIVE Workbenches with automatic failover around PAUSED/DRAINING/QUARANTINED/RETIRED targets.",
    },
  ],
  authRules: [
    "Fail-closed authentication: missing, malformed, tampered, expired, or revoked tokens return 401; unset AETHEL_AGENT_TOKEN_SECRET returns 503 AUTH_NOT_CONFIGURED.",
    "Strict tenant isolation and least-privilege RBAC: cross-tenant requests, disallowed workload families, and over-budget caps return 403 with zero CPU execution.",
    "HTTP Idempotency-Key enforcement: committed replays return 200 with X-Idempotency-Replayed: true and zero double-charge; conflicting payloads return 409.",
  ],
  scopeLimits: [
    "CPU is the sole live customer execution substrate: all M181–M186 verification runs execute controlled, generated CPU_LIVE benchmark workloads on one host rather than external production customer traffic.",
    "Measured Run 2 cost reductions come from reusing persisted verified strategies to skip cold strategy search, not from claiming to outperform an external customer's own hand-tuned baseline.",
    "M185 Neon Postgres DDL (5 tables + indexes) is committed ready for operator-approved deployment rather than auto-applied to production; CI verifies P1–P8 against an exact transactional SQL contract executor while NeonPostgresExecutor is wired for TLS DATABASE_URL.",
    "This evidence card is strictly read-only and presentation-only: it performs zero network fetches, zero database writes, and makes zero claims of achieved customer cost reductions.",
    "Virtual Silicon remains SIMULATION_ONLY, 4D-SCP remains STUB_ONLY, GPU/TPU is NOT_AVAILABLE, physical chip is NOT_ESTABLISHED, acquisition gate is LOCKED (0 of 5), and physical board remains \"needs real board\".",
  ],
  boundaryStrip: ENTERPRISE_ORCHESTRATION_BOUNDARY_STRIP,
};

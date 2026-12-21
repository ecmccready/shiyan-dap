/**
 * M184 - Agent-Facing Orchestrator API & Scoped Identity Contract
 * (aethel.agent-orchestrator-api/1).
 *
 * Exposes M183's universal failure containment orchestrator over additive
 * Next.js HTTP endpoints with HMAC-SHA256 scoped agent bearer tokens,
 * fail-closed authentication, per-tenant isolation, HTTP Idempotency-Key
 * semantics, and a storage adapter boundary prepared for M185 cloud persistence.
 *
 * Strictly additive: imports read-only from M183 without editing any sealed
 * or prior-milestone path.
 */
import {
  BOUNDARY_STRIP as M183_BOUNDARY_STRIP,
  NO_ACHIEVED_SAVINGS_CLAIM as M183_NO_ACHIEVED_SAVINGS_CLAIM,
  TRUTH_BOUNDARIES as M183_TRUTH_BOUNDARIES,
  type ContainedTransactionReceipt,
  type CpuFamilyId,
  type PortfolioMetricSummary,
  type Principal,
  type ProtocolEvidenceBundle,
  type ProtocolFaultInjection,
  type ProtocolWorkbenchRecord,
  type Role as ProtocolRole,
  type TerminalIntentState,
  type UniversalFailureProtocolController,
  type WorkbenchPortfolioRow,
  type WorkbenchRecoveryResult,
} from "../universal-failure-protocol";

export const AGENT_ORCHESTRATOR_API_CONTRACT = "aethel.agent-orchestrator-api/1" as const;
export const AGENT_TOKEN_PREFIX = "aethel_ag_v1" as const;
export const AGENT_API_EVIDENCE_SCHEMA = "aethel.agent-orchestrator-api-evidence/1" as const;
export const AGENT_API_AUDIT_SCHEMA = "aethel.agent-orchestrator-api-audit/1" as const;

export const BOUNDARY_STRIP = M183_BOUNDARY_STRIP;
export const TRUTH_BOUNDARIES = M183_TRUTH_BOUNDARIES;
export const NO_ACHIEVED_SAVINGS_CLAIM = M183_NO_ACHIEVED_SAVINGS_CLAIM;

export type {
  ContainedTransactionReceipt,
  CpuFamilyId,
  PortfolioMetricSummary,
  Principal,
  ProtocolEvidenceBundle,
  ProtocolFaultInjection,
  ProtocolRole,
  ProtocolWorkbenchRecord,
  TerminalIntentState,
  UniversalFailureProtocolController,
  WorkbenchPortfolioRow,
  WorkbenchRecoveryResult,
};

export const VALID_CPU_FAMILIES: readonly CpuFamilyId[] = Object.freeze([
  "int-matmul",
  "int-gram",
  "int-sort",
  "modp-convolution",
  "modp-poly-square",
]);

export const VALID_PROTOCOL_FAULTS: readonly ProtocolFaultInjection[] = Object.freeze([
  "NONE",
  "EXECUTION_UNEXPECTED_THROW",
  "EXECUTION_VERIFICATION_MISMATCH",
  "EXECUTION_BUDGET_EXHAUSTED",
  "PROVISIONING_UNEXPECTED_THROW",
  "PROVISIONING_REPLACEMENT_THROW",
  "PERSISTENCE_WRITE_ERROR",
]);

export type AgentRole =
  | "ADMIN"
  | "OPERATOR"
  | "EXECUTOR"
  | "AUDITOR"
  | "RECOVERY_OPERATOR";

export type AgentScope =
  | "orchestrator:execute"
  | "orchestrator:read"
  | "orchestrator:evidence"
  | "orchestrator:recover"
  | "orchestrator:identity:manage";

export const ALL_AGENT_SCOPES: readonly AgentScope[] = Object.freeze([
  "orchestrator:execute",
  "orchestrator:read",
  "orchestrator:evidence",
  "orchestrator:recover",
  "orchestrator:identity:manage",
]);

export const DEFAULT_ROLE_SCOPES: Readonly<Record<AgentRole, readonly AgentScope[]>> = Object.freeze({
  ADMIN: Object.freeze([
    "orchestrator:execute",
    "orchestrator:read",
    "orchestrator:evidence",
    "orchestrator:recover",
    "orchestrator:identity:manage",
  ] as AgentScope[]),
  OPERATOR: Object.freeze([
    "orchestrator:execute",
    "orchestrator:read",
    "orchestrator:evidence",
    "orchestrator:recover",
  ] as AgentScope[]),
  EXECUTOR: Object.freeze(["orchestrator:execute", "orchestrator:read"] as AgentScope[]),
  AUDITOR: Object.freeze(["orchestrator:read", "orchestrator:evidence"] as AgentScope[]),
  RECOVERY_OPERATOR: Object.freeze([
    "orchestrator:read",
    "orchestrator:recover",
  ] as AgentScope[]),
});

export interface AgentPrincipal {
  readonly tokenId: string;
  readonly agentId: string;
  readonly tenantId: string;
  readonly role: AgentRole;
  readonly scopes: readonly AgentScope[];
  readonly allowedFamilies: readonly CpuFamilyId[] | null;
  readonly allowedWorkbenches: readonly string[] | null;
  readonly maxCostMsPerIntent: number | null;
  readonly issuedAt: string;
  readonly expiresAt: string;
  readonly revoked: boolean;
}

export interface IssueAgentTokenInput {
  readonly tokenId?: string;
  readonly agentId: string;
  readonly tenantId: string;
  readonly role: AgentRole;
  readonly scopes?: readonly AgentScope[];
  readonly allowedFamilies?: readonly CpuFamilyId[] | null;
  readonly allowedWorkbenches?: readonly string[] | null;
  readonly maxCostMsPerIntent?: number | null;
  readonly ttlSeconds?: number;
}

export interface IssuedAgentToken {
  readonly token: string;
  readonly principal: AgentPrincipal;
}

export type AuthErrorCode =
  | "AUTH_NOT_CONFIGURED"
  | "AUTH_REQUIRED"
  | "AUTH_INVALID_TOKEN"
  | "AUTH_TOKEN_EXPIRED"
  | "AUTH_TOKEN_REVOKED";

export type PermissionErrorCode =
  | "PERMISSION_DENIED_SCOPE"
  | "PERMISSION_DENIED_ROLE"
  | "PERMISSION_DENIED_TENANT"
  | "PERMISSION_DENIED_FAMILY"
  | "PERMISSION_DENIED_WORKBENCH"
  | "PERMISSION_DENIED_BUDGET_CAP";

export type ApiErrorCode =
  | AuthErrorCode
  | PermissionErrorCode
  | "BAD_REQUEST"
  | "IDEMPOTENCY_KEY_REQUIRED"
  | "IDEMPOTENCY_CONFLICT"
  | "WORKBENCH_NOT_FOUND"
  | "CONTAINED_FAILURE"
  | "STORE_INTEGRITY_ERROR";

export interface ApiErrorEnvelope {
  readonly ok: false;
  readonly contract: typeof AGENT_ORCHESTRATOR_API_CONTRACT;
  readonly error: {
    readonly code: ApiErrorCode;
    readonly message: string;
    readonly detail?: Readonly<Record<string, string | number | boolean | null>>;
  };
  readonly receipt?: ContainedTransactionReceipt;
}

export type ApiAuditOutcome =
  | "AUTH_REFUSED"
  | "PERMISSION_REFUSED"
  | "INTENT_COMMITTED"
  | "INTENT_FAILED_OVER_AND_COMMITTED"
  | "INTENT_REPLAYED"
  | "INTENT_CONFLICT"
  | "INTENT_CONTAINED_FAILURE"
  | "WORKBENCHES_READ"
  | "EVIDENCE_READ"
  | "WORKBENCH_RECOVERED"
  | "WORKBENCH_RECOVERY_REJECTED"
  | "IDENTITY_REVOKED";

export interface ApiAuditEntryPayload {
  readonly schema: typeof AGENT_API_AUDIT_SCHEMA;
  readonly sequence: number;
  readonly timestampIso: string;
  readonly prevSha256: string;
  readonly method: string;
  readonly route: string;
  readonly tenantId: string | null;
  readonly agentId: string | null;
  readonly tokenId: string | null;
  readonly httpStatus: number;
  readonly outcome: ApiAuditOutcome;
  readonly errorCode: ApiErrorCode | null;
  readonly cpuExecuted: boolean;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;
}

export interface ApiAuditEntry extends ApiAuditEntryPayload {
  readonly entrySha256: string;
}

export interface WorkbenchListItem {
  readonly workbenchId: string;
  readonly tenantId: string;
  readonly domainId: string;
  readonly specialization: string;
  readonly status: ProtocolWorkbenchRecord["status"];
  readonly budgetCostUnits: number;
  readonly experienceCapacity: number;
  readonly experienceRecordCount: number;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCostMs: number;
  readonly totalCommittedCostUnits: number;
  readonly outcomesPerComputeSecond: number;
  readonly consecutiveFaults: number;
  readonly totalFaults: number;
  readonly quarantineReason: string | null;
  readonly quarantinedByFailureClass: ProtocolWorkbenchRecord["quarantinedByFailureClass"];
  readonly replacedByWorkbenchId: string | null;
  readonly recoveredAtIso: string | null;
  readonly recoveredByPrincipalId: string | null;
}

export interface ApiEvidenceBundlePayload {
  readonly schema: typeof AGENT_API_EVIDENCE_SCHEMA;
  readonly contract: typeof AGENT_ORCHESTRATOR_API_CONTRACT;
  readonly tenantId: string;
  readonly substrate: "CPU_LIVE";
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly truthBoundaries: typeof TRUTH_BOUNDARIES;
  readonly noAchievedSavingsClaim: typeof NO_ACHIEVED_SAVINGS_CLAIM;
  readonly honestStatusTags: Readonly<{
    readonly liveExecutionSubstrate: "CPU_LIVE";
    readonly gpuTpu: "NOT_AVAILABLE";
    readonly virtualSilicon: "SIMULATION_ONLY";
    readonly scp4d: "STUB_ONLY";
    readonly physicalChip: "NOT_ESTABLISHED";
    readonly acquisitionGate: "LOCKED (0 of 5)";
  }>;
  readonly protocolEvidence: ProtocolEvidenceBundle;
  readonly apiAuditCount: number;
  readonly apiAuditHeadSha256: string;
  readonly honestScopeLimits: readonly string[];
}

export interface ApiEvidenceBundle extends ApiEvidenceBundlePayload {
  readonly bundleSha256: string;
}

export interface OrchestratorRuntimeStore {
  readonly kind: "filesystem-atomic" | "cloud-postgres";
  hasTenant(tenantId: string): boolean;
  getOrCreateTenantController(tenantId: string): UniversalFailureProtocolController;
  getExistingTenantController(tenantId: string): UniversalFailureProtocolController | null;
  syncPrincipal(tenantId: string, principal: AgentPrincipal): void;
  listRevokedTokenIds(): readonly string[];
  persistRevokedTokenId(tokenId: string, revokedAtIso: string, revokedByAgentId: string, reason: string): void;
}

export const HONEST_STATUS_TAGS = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpu: "NOT_AVAILABLE" as const,
  virtualSilicon: "SIMULATION_ONLY" as const,
  scp4d: "STUB_ONLY" as const,
  physicalChip: "NOT_ESTABLISHED" as const,
  acquisitionGate: "LOCKED (0 of 5)" as const,
});

export const AGENT_API_HONEST_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "Execution substrate is real host CPU only (CPU_LIVE); GPU and TPU remain NOT_AVAILABLE.",
  "Workloads are controlled, deterministic M180/M172 benchmark families on a single host, not external customer production traffic.",
  "Run 2 cost reductions come from reusing persisted verified strategy selections across runtime restarts and skipping cold candidate search, not from beating an externally hand-tuned baseline.",
  "Persistence is currently backed by M183 local filesystem atomic epoch stores behind the OrchestratorRuntimeStore adapter; multi-instance Neon Postgres cloud persistence is scheduled for M185.",
  "Workbench isolation is enforced in-process per tenant and per Workbench state partition with isolated on-disk directories, not via separate OS containers or hardware virtualization.",
  "Virtual Silicon remains SIMULATION_ONLY, 4D-SCP remains STUB_ONLY, physical silicon remains NOT_ESTABLISHED, and the commercial acquisition gate remains LOCKED (0 of 5).",
  "No achieved, projected, or guaranteed customer savings are claimed.",
]);

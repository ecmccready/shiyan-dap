/**
 * M186 - Managed Agent & Workbench Lifecycle Contract
 * (aethel.agent-lifecycle/1).
 *
 * Provides explicit lifecycle state management (PROVISIONED, ACTIVE, PAUSED,
 * DRAINING, QUARANTINED, RETIRED), RBAC-enforced transitions, drain-before-retire
 * guards, automated failover, lifecycle-aware CPU_LIVE routing, hash-chained
 * lifecycle audit logs, and multi-instance cloud persistence alongside M185.
 *
 * Strictly additive: imports read-only from M183-M185 with zero edits to any
 * sealed or prior-milestone path.
 */
import {
  BOUNDARY_STRIP as M184_BOUNDARY_STRIP,
  HONEST_STATUS_TAGS as M184_HONEST_STATUS_TAGS,
  NO_ACHIEVED_SAVINGS_CLAIM as M184_NO_ACHIEVED_SAVINGS_CLAIM,
  TRUTH_BOUNDARIES as M184_TRUTH_BOUNDARIES,
  VALID_CPU_FAMILIES as M184_VALID_CPU_FAMILIES,
  type AgentPrincipal,
  type AgentRole,
  type AgentScope,
  type ContainedTransactionReceipt,
  type CpuFamilyId,
  type PortfolioMetricSummary,
} from "../agent-orchestrator-api";
import type { SqlQueryExecutor } from "../cloud-persistence-neon";

export const AGENT_LIFECYCLE_CONTRACT = "aethel.agent-lifecycle/1" as const;
export const AGENT_LIFECYCLE_EVIDENCE_SCHEMA = "aethel.agent-lifecycle-evidence/1" as const;
export const AGENT_LIFECYCLE_AUDIT_SCHEMA = "aethel.agent-lifecycle-audit/1" as const;
export const LIFECYCLE_AUDIT_GENESIS = "LIFECYCLE_AUDIT_GENESIS_V1" as const;

export const BOUNDARY_STRIP = M184_BOUNDARY_STRIP;
export const TRUTH_BOUNDARIES = M184_TRUTH_BOUNDARIES;
export const NO_ACHIEVED_SAVINGS_CLAIM = M184_NO_ACHIEVED_SAVINGS_CLAIM;
export const HONEST_STATUS_TAGS = M184_HONEST_STATUS_TAGS;
export const VALID_CPU_FAMILIES = M184_VALID_CPU_FAMILIES;

export type {
  AgentPrincipal,
  AgentRole,
  AgentScope,
  ContainedTransactionReceipt,
  CpuFamilyId,
  PortfolioMetricSummary,
  SqlQueryExecutor,
};

export type WorkbenchLifecycleState =
  | "PROVISIONED"
  | "ACTIVE"
  | "PAUSED"
  | "DRAINING"
  | "QUARANTINED"
  | "RETIRED";

export const ALL_LIFECYCLE_STATES: readonly WorkbenchLifecycleState[] = Object.freeze([
  "PROVISIONED",
  "ACTIVE",
  "PAUSED",
  "DRAINING",
  "QUARANTINED",
  "RETIRED",
]);

export type WorkbenchLifecycleAction =
  | "ACTIVATE"
  | "PAUSE"
  | "RESUME"
  | "DRAIN"
  | "QUARANTINE"
  | "FAILOVER"
  | "RECOVER"
  | "RETIRE";

export const ALL_LIFECYCLE_ACTIONS: readonly WorkbenchLifecycleAction[] = Object.freeze([
  "ACTIVATE",
  "PAUSE",
  "RESUME",
  "DRAIN",
  "QUARANTINE",
  "FAILOVER",
  "RECOVER",
  "RETIRE",
]);

export type LifecycleErrorCode =
  | "LIFECYCLE_TERMINAL_STATE"
  | "LIFECYCLE_DRAIN_IN_FLIGHT"
  | "LIFECYCLE_INVALID_TRANSITION"
  | "LIFECYCLE_NO_ACTIVE_WORKBENCH"
  | "LIFECYCLE_WORKBENCH_EXISTS"
  | "LIFECYCLE_WORKBENCH_NOT_FOUND"
  | "PERSISTENCE_COMMITTED_TAMPER"
  | "CONCURRENCY_EPOCH_CONFLICT";

export const LIFECYCLE_ERROR_HTTP_STATUS: Readonly<Record<LifecycleErrorCode, number>> = Object.freeze({
  LIFECYCLE_TERMINAL_STATE: 409,
  LIFECYCLE_DRAIN_IN_FLIGHT: 409,
  LIFECYCLE_INVALID_TRANSITION: 409,
  LIFECYCLE_WORKBENCH_EXISTS: 409,
  CONCURRENCY_EPOCH_CONFLICT: 409,
  LIFECYCLE_WORKBENCH_NOT_FOUND: 404,
  LIFECYCLE_NO_ACTIVE_WORKBENCH: 503,
  PERSISTENCE_COMMITTED_TAMPER: 503,
});

export class LifecycleError extends Error {
  readonly code: LifecycleErrorCode;
  readonly httpStatus: number;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;

  constructor(
    code: LifecycleErrorCode,
    message: string,
    detail: Readonly<Record<string, string | number | boolean | null>> = {}
  ) {
    super(message);
    this.name = "LifecycleError";
    this.code = code;
    this.httpStatus = LIFECYCLE_ERROR_HTTP_STATUS[code];
    this.detail = Object.freeze({ ...detail });
  }
}

export interface ManagedWorkbenchPayload {
  readonly workbenchId: string;
  readonly tenantId: string;
  readonly familyIds: readonly CpuFamilyId[];
  readonly state: WorkbenchLifecycleState;
  readonly inFlightCount: number;
  readonly activeInFlightMarkers: readonly string[];
  readonly replacedByWorkbenchId: string | null;
  readonly replacesWorkbenchId: string | null;
  readonly provisionedAt: string;
  readonly updatedAt: string;
  readonly lastTransitionReason: string;
  readonly lastTransitionBy: string;
  readonly executedIntents: number;
  readonly verifiedOutcomes: number;
  readonly totalComputeMs: number;
}

export interface ManagedWorkbenchRecord extends ManagedWorkbenchPayload {
  readonly stateSha256: string;
}

export type LifecycleAuditEventKind =
  | "PROVISION"
  | WorkbenchLifecycleAction
  | "INTENT_ROUTED"
  | "IN_FLIGHT_START"
  | "IN_FLIGHT_COMPLETE";

export interface LifecycleAuditEntryPayload {
  readonly schema: typeof AGENT_LIFECYCLE_AUDIT_SCHEMA;
  readonly seq: number;
  readonly epoch: number;
  readonly tenantId: string;
  readonly workbenchId: string;
  readonly eventKind: LifecycleAuditEventKind;
  readonly fromState: WorkbenchLifecycleState | null;
  readonly toState: WorkbenchLifecycleState;
  readonly actorAgentId: string;
  readonly actorRole: AgentRole;
  readonly reason: string;
  readonly replacementWorkbenchId: string | null;
  readonly recordedAt: string;
  readonly prevSha256: string;
}

export interface LifecycleAuditEntry extends LifecycleAuditEntryPayload {
  readonly entrySha256: string;
}

export interface TenantLifecycleSnapshotPayload {
  readonly tenantId: string;
  readonly lifecycleEpoch: number;
  readonly auditHeadSha256: string;
  readonly updatedAt: string;
  readonly workbenches: readonly ManagedWorkbenchRecord[];
}

export interface TenantLifecycleSnapshot extends TenantLifecycleSnapshotPayload {
  readonly snapshotSha256: string;
}

export interface HydratedTenantLifecycleState {
  readonly tenantId: string;
  readonly exists: boolean;
  readonly lifecycleEpoch: number;
  readonly workbenches: readonly ManagedWorkbenchRecord[];
  readonly auditEntries: readonly LifecycleAuditEntry[];
  readonly auditHeadSha256: string;
  readonly updatedAt: string | null;
}

export interface LifecycleStateCounts {
  readonly PROVISIONED: number;
  readonly ACTIVE: number;
  readonly PAUSED: number;
  readonly DRAINING: number;
  readonly QUARANTINED: number;
  readonly RETIRED: number;
}

export interface LifecycleEvidencePayload {
  readonly schema: typeof AGENT_LIFECYCLE_EVIDENCE_SCHEMA;
  readonly contract: typeof AGENT_LIFECYCLE_CONTRACT;
  readonly tenantId: string;
  readonly instanceId: string;
  readonly backendKind: "neon-postgres" | "in-memory-transactional-sql" | "atomic-filesystem";
  readonly substrate: "CPU_LIVE";
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly truthBoundaries: typeof TRUTH_BOUNDARIES;
  readonly noAchievedSavingsClaim: typeof NO_ACHIEVED_SAVINGS_CLAIM;
  readonly honestStatusTags: typeof HONEST_STATUS_TAGS;
  readonly lifecycleEpoch: number;
  readonly workbenchCount: number;
  readonly countsByState: LifecycleStateCounts;
  readonly auditEntryCount: number;
  readonly auditHeadSha256: string;
  readonly auditChainVerified: boolean;
  readonly portfolioMetrics: PortfolioMetricSummary;
  readonly honestScopeLimits: readonly string[];
}

export interface LifecycleEvidenceBundle extends LifecycleEvidencePayload {
  readonly bundleSha256: string;
}

export const AGENT_LIFECYCLE_HONEST_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "Execution substrate is real host CPU only (CPU_LIVE); GPU and TPU remain NOT_AVAILABLE.",
  "Workloads are controlled, deterministic M180/M172 benchmark families routed through managed Workbenches, not external customer production traffic.",
  "Warm Run 2 CPU time reductions across independent instances come from hydrating persisted verified strategy selections from the shared cloud store and skipping cold candidate search, not from beating an external hand-tuned baseline.",
  "CI verification (L1-L8) executes deterministically against InMemoryLifecycleSqlExecutor and M185 InMemoryTransactionalSqlExecutor implementing SqlQueryExecutor with transaction isolation, optimistic epoch fencing, and tamper detection; production routes support Postgres via SqlQueryExecutor or fail-closed local atomic files.",
  "Virtual Silicon remains SIMULATION_ONLY, 4D-SCP remains STUB_ONLY, physical silicon remains NOT_ESTABLISHED, and the commercial acquisition gate remains LOCKED (0 of 5).",
  "No achieved, projected, or guaranteed customer savings are claimed.",
]);

export function isCpuFamilyId(value: unknown): value is CpuFamilyId {
  return typeof value === "string" && (VALID_CPU_FAMILIES as readonly string[]).includes(value);
}

export function isLifecycleAction(value: unknown): value is WorkbenchLifecycleAction {
  return (
    typeof value === "string" &&
    (ALL_LIFECYCLE_ACTIONS as readonly string[]).includes(value)
  );
}

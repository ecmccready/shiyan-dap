/**
 * M182 - Autonomous Multi-Workbench Orchestrator (aethel.autonomous-workbench-orchestrator/1).
 *
 * Compounds M180 (CPU_LIVE verified recursive execution & bounded experience) and M181
 * (transactional multi-Workbench control plane) into an autonomous enterprise orchestration plane:
 *   - Intent-driven autonomous routing & on-demand Workbench provisioning (no caller-supplied workbenchId)
 *   - Append-only hash-chained on-disk JSONL ledger + per-Workbench persisted experience snapshots
 *   - True crash-recovery replay from disk with tamper detection and post-crash idempotency
 *   - Autonomous circuit-breaker fault quarantine, isolated hot-spare failover, and audited recovery
 *   - Portfolio & per-Workbench Verified useful outcomes / Total compute cost reconciliation
 *
 * Strictly additive: imports read-only from M180 and M181 without modifying either subsystem.
 */
import {
  BOUNDARY_STRIP as M181_BOUNDARY_STRIP,
  CONFIGURED_CPU_RATE as M181_CONFIGURED_CPU_RATE,
  NO_ACHIEVED_SAVINGS_CLAIM as M181_NO_ACHIEVED_SAVINGS_CLAIM,
  PERMISSIONS as M181_PERMISSIONS,
  ROLE_PERMISSIONS as M181_ROLE_PERMISSIONS,
  TRUTH_BOUNDARIES as M181_TRUTH_BOUNDARIES,
  type CpuFamilyId,
  type FaultInjection,
  type Permission,
  type Principal,
  type RejectionReason,
  type Role,
  type TransactionReceipt,
  type WorkbenchSpec,
} from "../multi-workbench-transaction";

export const AUTONOMOUS_ORCHESTRATOR_CONTRACT = "aethel.autonomous-workbench-orchestrator/1" as const;
export const DURABLE_LEDGER_SCHEMA = "aethel.autonomous-orchestrator-ledger/1" as const;
export const WORKBENCH_SNAPSHOT_FILE_SCHEMA = "aethel.autonomous-orchestrator-wb-snapshot/1" as const;
export const ORCHESTRATOR_META_SCHEMA = "aethel.autonomous-orchestrator-meta/1" as const;
export const ORCHESTRATOR_EVIDENCE_SCHEMA = "aethel.autonomous-orchestrator-evidence/1" as const;

export const BOUNDARY_STRIP = M181_BOUNDARY_STRIP;
export const TRUTH_BOUNDARIES = M181_TRUTH_BOUNDARIES;
export const CONFIGURED_CPU_RATE = M181_CONFIGURED_CPU_RATE;
export const NO_ACHIEVED_SAVINGS_CLAIM = M181_NO_ACHIEVED_SAVINGS_CLAIM;
export const PERMISSIONS = M181_PERMISSIONS;
export const ROLE_PERMISSIONS = M181_ROLE_PERMISSIONS;

export type {
  CpuFamilyId,
  FaultInjection,
  Permission,
  Principal,
  RejectionReason,
  Role,
  TransactionReceipt,
  WorkbenchSpec,
};

export interface SpecializationDomain {
  readonly domainId: string;
  readonly specialization: string;
  readonly defaultFamilies: readonly { readonly familyId: CpuFamilyId; readonly size: number }[];
}

export const SPECIALIZATION_DOMAINS: readonly SpecializationDomain[] = Object.freeze([
  Object.freeze({
    domainId: "linear-algebra",
    specialization: "dense integer linear algebra",
    defaultFamilies: Object.freeze([
      Object.freeze({ familyId: "int-matmul" as CpuFamilyId, size: 192 }),
      Object.freeze({ familyId: "int-gram" as CpuFamilyId, size: 192 }),
    ]),
  }),
  Object.freeze({
    domainId: "ordering",
    specialization: "integer ordering",
    defaultFamilies: Object.freeze([
      Object.freeze({ familyId: "int-sort" as CpuFamilyId, size: 20000 }),
    ]),
  }),
  Object.freeze({
    domainId: "modular-poly",
    specialization: "modular polynomial arithmetic",
    defaultFamilies: Object.freeze([
      Object.freeze({ familyId: "modp-convolution" as CpuFamilyId, size: 1024 }),
      Object.freeze({ familyId: "modp-poly-square" as CpuFamilyId, size: 1024 }),
    ]),
  }),
]);

export function domainForFamily(familyId: CpuFamilyId): SpecializationDomain {
  const found = SPECIALIZATION_DOMAINS.find((d) =>
    d.defaultFamilies.some((f) => f.familyId === familyId)
  );
  if (!found) {
    throw new Error("unsupported cpu family: " + String(familyId));
  }
  return found;
}

/**
 * Caller workload intent. Note the deliberate absence of workbenchId:
 * Workspace A autonomously selects an existing healthy Workbench or provisions one on demand.
 */
export interface WorkloadIntent {
  readonly principalId: string;
  readonly tenantId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly idempotencyKey: string;
  readonly maxCostMs?: number;
  readonly phaseLabel?: string;
  readonly experienceEnabled?: boolean;
  readonly faultInjection?: FaultInjection;
}

export type WorkbenchHealthState = "ACTIVE" | "QUARANTINED";

export type RoutingAction =
  | "ROUTED_EXISTING"
  | "PROVISIONED_ON_DEMAND"
  | "FAILOVER_PROVISIONED"
  | "FAILOVER_PEER"
  | "IDEMPOTENT_REPLAY"
  | "REJECTED";

export type OrchestratorRejectionReason =
  | RejectionReason
  | "REJECTED_MAX_COST_CAP"
  | "REJECTED_RECOVERY_NOT_QUARANTINED";

export interface OrchestrationDecision {
  readonly contract: typeof AUTONOMOUS_ORCHESTRATOR_CONTRACT;
  readonly intentSha256: string;
  readonly tenantId: string;
  readonly principalId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly idempotencyKey: string;
  readonly routingAction: RoutingAction;
  readonly selectedWorkbenchId: string | null;
  readonly provisionedNewWorkbench: boolean;
  readonly failoverFromWorkbenchId: string | null;
  readonly quarantinedWorkbenchId: string | null;
  readonly receipt: TransactionReceipt;
  readonly ledgerSequence: number;
  readonly ledgerEntrySha256: string;
  readonly decisionSha256: string;
}

export interface RecoveryResult {
  readonly ok: boolean;
  readonly workbenchId: string;
  readonly principalId: string;
  readonly previousState: WorkbenchHealthState | null;
  readonly newState: WorkbenchHealthState | null;
  readonly reason: OrchestratorRejectionReason | null;
  readonly ledgerSequence: number;
  readonly ledgerEntrySha256: string;
}

export interface WorkbenchRuntimeRecord {
  readonly workbenchId: string;
  readonly tenantId: string;
  readonly domainId: string;
  readonly specialization: string;
  readonly healthState: WorkbenchHealthState;
  readonly consecutiveFaults: number;
  readonly provisionedOrder: number;
  readonly replacedWorkbenchId: string | null;
}

export interface WorkbenchPortfolioMetric {
  readonly workbenchId: string;
  readonly tenantId: string;
  readonly specialization: string;
  readonly families: readonly { readonly familyId: CpuFamilyId; readonly size: number }[];
  readonly healthState: WorkbenchHealthState;
  readonly consecutiveFaults: number;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCostMs: number;
  readonly totalComputeCostUnits: number;
  readonly outcomesPerComputeSecond: number;
  readonly committedTransactions: number;
  readonly rolledBackTransactions: number;
  readonly rejectedTransactions: number;
  readonly idempotentReplays: number;
  readonly experienceRecordCount: number;
  readonly experienceHeadSha256: string;
}

export interface PortfolioMetrics {
  readonly substrate: "CPU_LIVE";
  readonly configuredRateId: string;
  readonly perWorkbench: readonly WorkbenchPortfolioMetric[];
  readonly portfolioVerifiedUsefulOutcomes: number;
  readonly portfolioTotalComputeCostMs: number;
  readonly portfolioTotalComputeCostUnits: number;
  readonly portfolioOutcomesPerComputeSecond: number;
  readonly sumOfWorkbenchOutcomes: number;
  readonly sumOfWorkbenchComputeCostMs: number;
  readonly sumOfWorkbenchComputeCostUnits: number;
  readonly reconciliationExact: boolean;
  readonly coldRun1TotalComputeCostMs: number;
  readonly warmRun2TotalComputeCostMs: number;
  readonly coldOutcomesPerComputeSecond: number;
  readonly warmOutcomesPerComputeSecond: number;
  readonly warmOverColdEfficiencyRatio: number;
  readonly note: typeof NO_ACHIEVED_SAVINGS_CLAIM;
}

export interface OrchestratorFamilyComparison {
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly workbenchId: string;
  readonly run1RoutingAction: RoutingAction;
  readonly run2RoutingAction: RoutingAction;
  readonly run1SelectionSource: string;
  readonly run2SelectionSource: string;
  readonly run1ComputeCostMs: number;
  readonly run2ComputeCostMs: number;
  readonly run2CostReductionFactor: number;
  readonly run1BitExact: boolean;
  readonly run2BitExact: boolean;
  readonly run2Improved: boolean;
}

export type OrchestratorLedgerEventType =
  | "ORCHESTRATOR_INIT"
  | "PRINCIPAL_REGISTERED"
  | "WORKBENCH_PROVISIONED"
  | "TRANSACTION_COMMITTED"
  | "TRANSACTION_ROLLED_BACK"
  | "TRANSACTION_REJECTED"
  | "TRANSACTION_IDEMPOTENT_REPLAY"
  | "WORKBENCH_QUARANTINED"
  | "WORKBENCH_FAILOVER"
  | "WORKBENCH_READMITTED"
  | "WORKBENCH_RECOVERY_DENIED"
  | "WORKBENCH_EXPERIENCE_CLEARED";

export interface DurableLedgerEntryPayload {
  readonly schema: typeof DURABLE_LEDGER_SCHEMA;
  readonly sequence: number;
  readonly eventType: OrchestratorLedgerEventType;
  readonly tenantId: string;
  readonly workbenchId: string | null;
  readonly principalId: string | null;
  readonly idempotencyKey: string | null;
  readonly outcome: string;
  readonly experienceSnapshotSha256: string | null;
  readonly detail: Readonly<Record<string, string | number | boolean | null>>;
  readonly prevSha256: string;
}

export interface DurableLedgerEntry extends DurableLedgerEntryPayload {
  readonly entrySha256: string;
}

export const HONEST_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "Execution substrate is real host CPU only (CPU_LIVE); GPU and TPU are NOT_AVAILABLE.",
  "Workloads are controlled, deterministic M180/M172 benchmark families on a single host, not external customer production traffic.",
  "Run 2 cost reductions come from reusing persisted verified strategy selections after crash-restart and skipping cold candidate characterization, not from outperforming an externally hand-tuned baseline.",
  "Workbench isolation is enforced in-process per tenant/Workbench state partition and on-disk per-Workbench snapshot file, not via hardware virtualization or separate OS containers.",
  "Virtual Silicon remains SIMULATION_ONLY, 4D-SCP remains STUB_ONLY, physical silicon remains NOT_ESTABLISHED, and the commercial acquisition gate remains LOCKED (0 of 5).",
  "Library and offline verification suite only: no new HTTP API routes, database migrations, billing writes, or UI wiring.",
]);

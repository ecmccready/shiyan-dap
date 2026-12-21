/**
 * M181 - Production-Grade Transactional Multi-Workbench Control Plane (aethel.multi-workbench-transaction/1).
 *
 * Workspace A provisions multiple specialized Workbenches, each with its own tenant/workbench identity,
 * bounded experience partition, compute-cost budget, idempotency receipt cache, and failure domain.
 * Every Workbench transaction moves through an atomic lifecycle:
 *
 *   PREPARE -> AUTHORIZE -> EXECUTE -> VERIFY -> ACCOUNT -> COMMIT | ROLLBACK
 *
 * Execution is real CPU_LIVE host CPU work on the M180 / M172 kernels, verified bit-exact against the
 * independent M172 reference oracle. Additive only: imports read-only from M180.
 */
import {
  BOUNDARY_STRIP as M180_BOUNDARY_STRIP,
  TRUTH_BOUNDARIES as M180_TRUTH_BOUNDARIES,
  CONFIGURED_CPU_RATE as M180_CONFIGURED_CPU_RATE,
  type CpuFamilyId,
} from "../autonomous-optimization-proof/contract";

export const MULTI_WORKBENCH_TRANSACTION_CONTRACT = "aethel.multi-workbench-transaction/1" as const;
export const AUDIT_LEDGER_SCHEMA = "aethel.multi-workbench-audit-ledger/1" as const;
export const WORKSPACE_SNAPSHOT_SCHEMA = "aethel.multi-workbench-snapshot/1" as const;
export const EXECUTIVE_EVIDENCE_SCHEMA = "aethel.multi-workbench-executive-evidence/1" as const;

/** Verbatim truth boundary strip, identical to M180 and README.md. */
export const BOUNDARY_STRIP: typeof M180_BOUNDARY_STRIP = M180_BOUNDARY_STRIP;
export const TRUTH_BOUNDARIES = M180_TRUTH_BOUNDARIES;
export const CONFIGURED_CPU_RATE = M180_CONFIGURED_CPU_RATE;

export type { CpuFamilyId };

export type Permission = "provision" | "execute" | "audit" | "recover";
export const PERMISSIONS: readonly Permission[] = Object.freeze(["provision", "execute", "audit", "recover"]);

export type Role = "WORKSPACE_OPERATOR" | "WORKBENCH_EXECUTOR" | "AUDITOR" | "RECOVERY_OPERATOR" | "UNPRIVILEGED";

export const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = Object.freeze({
  WORKSPACE_OPERATOR: Object.freeze(["provision", "execute", "audit", "recover"] as Permission[]),
  WORKBENCH_EXECUTOR: Object.freeze(["execute"] as Permission[]),
  AUDITOR: Object.freeze(["audit"] as Permission[]),
  RECOVERY_OPERATOR: Object.freeze(["recover"] as Permission[]),
  UNPRIVILEGED: Object.freeze([] as Permission[]),
});

export interface Principal {
  readonly principalId: string;
  readonly tenantId: string;
  readonly role: Role;
}

export type TransactionMode = "NORMAL" | "RECOVERY";

export type TransactionStage = "PREPARE" | "AUTHORIZE" | "EXECUTE" | "VERIFY" | "ACCOUNT" | "COMMIT" | "ROLLBACK";

export const TRANSACTION_LIFECYCLE: readonly TransactionStage[] = Object.freeze([
  "PREPARE",
  "AUTHORIZE",
  "EXECUTE",
  "VERIFY",
  "ACCOUNT",
  "COMMIT",
  "ROLLBACK",
]);

export type SelectionSourceLabel = "COLD_CHARACTERIZATION" | "PERSISTED_BOUNDED_EXPERIENCE";

export interface StageTrace {
  readonly stage: TransactionStage;
  readonly durationMs: number;
  readonly outcome: string;
}

export type TransactionStatus = "COMMITTED" | "ROLLED_BACK" | "REJECTED" | "IDEMPOTENT_REPLAY";

export type RejectionReason =
  | "REJECTED_UNKNOWN_WORKBENCH"
  | "REJECTED_UNKNOWN_PRINCIPAL"
  | "REJECTED_TENANT_MISMATCH"
  | "REJECTED_PERMISSION_DENIED"
  | "REJECTED_WORKBENCH_SCOPE"
  | "REJECTED_FAMILY_NOT_OWNED"
  | "REJECTED_INVALID_SIZE"
  | "REJECTED_IDEMPOTENCY_CONFLICT"
  | "REJECTED_BUDGET_CAP";

export type RollbackReason =
  | "ROLLBACK_VERIFICATION_MISMATCH"
  | "ROLLBACK_BUDGET_EXHAUSTED"
  | "ROLLBACK_EXECUTION_ERROR";

/** Controlled fault injection for offline failure-recovery verification only. Never mutates oracle truth. */
export type FaultInjection = "NONE" | "OUTPUT_CORRUPTION" | "BUDGET_EXHAUSTION";

export interface WorkbenchSpec {
  readonly workbenchId: string;
  readonly tenantId: string;
  readonly specialization: string;
  readonly families: readonly { readonly familyId: CpuFamilyId; readonly size: number }[];
  readonly experienceCapacity: number;
  /** Budget in configured-rate cost units over measured CPU_LIVE time. */
  readonly budgetCostUnits: number;
}

export interface TransactionRequest {
  readonly workbenchId: string;
  readonly principalId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly seed: number;
  readonly idempotencyKey: string;
  readonly mode?: TransactionMode;
  readonly phaseLabel?: string;
  readonly experienceEnabled?: boolean;
  readonly faultInjection?: FaultInjection;
}

export interface WorkbenchFamilyMetric {
  readonly workbenchId: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly run1TransactionId: string;
  readonly run2TransactionId: string;
  readonly run1SelectionSource: string;
  readonly run2SelectionSource: string;
  readonly run1TotalComputeCostCpuMs: number;
  readonly run2TotalComputeCostCpuMs: number;
  readonly run1Metric: number;
  readonly run2Metric: number;
  readonly run2CostReductionFactor: number;
  readonly run2Improved: boolean;
  readonly run1BitExact: boolean;
  readonly run2BitExact: boolean;
  readonly run2ExperienceRecordSha256: string | null;
}

export interface AblationRecord {
  readonly ablatedWorkbenchId: string;
  readonly familyId: CpuFamilyId;
  readonly ablatedSelectionSource: string;
  readonly ablatedTotalComputeCostCpuMs: number;
  readonly warmRun2TotalComputeCostCpuMs: number;
  readonly ablatedReturnedToCold: boolean;
  readonly siblings: readonly {
    readonly workbenchId: string;
    readonly familyId: CpuFamilyId;
    readonly selectionSource: string;
    readonly stayedWarm: boolean;
  }[];
}

export const NO_ACHIEVED_SAVINGS_CLAIM =
  "No achieved, projected, or guaranteed savings are claimed. Costs are measured host CPU time expressed at the configured rate (CPU_LIVE)." as const;

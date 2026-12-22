/**
 * M199 - Closed-Loop Post-Acceptance Tenant Operations & Continuous Value
 * Verification (aethel.closed-loop-tenant-ops/1).
 *
 * Pure types, constants, honest-boundary definitions, and deterministic
 * ledger / receipt helpers for Stage 7 (WORKSPACE_A_ACTIVE_LOOP) recurring
 * Compute / Silicon tenant operations.
 *
 * Core value metric: Verified useful outcomes / Total compute cost.
 * All live execution is CPU_LIVE; Virtual Silicon is strictly SIMULATION_ONLY
 * and evidenceOnly: true, attached only in PROOF_EVIDENCE and ACCEPTANCE_REVIEW.
 */
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import type { ProofAcceptanceAnnex } from "../multiscale-virtual-chip/contract";
import {
  ACQUISITION_GATE_NOTE,
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  PILOT_ACQUISITION_GATE,
  PILOT_VALID_FAMILIES,
  PILOT_WORKLOAD_CATALOG,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  outcomesPerComputeSecond,
  round3,
  round6,
  sha256Hex,
  timingSafeHexEqual,
  type CustomerPilotAcceptanceCertificate,
  type FamilyExecutionComparison,
  type HonestBoundaries,
  type PilotAcquisitionGate,
  type PilotFamilyCatalogEntry,
} from "../customer-pilot-acceptance/contract";

export {
  ACQUISITION_GATE_NOTE,
  BOUNDARY_STRIP,
  CORE_VALUE_METRIC,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  PILOT_ACQUISITION_GATE,
  PILOT_VALID_FAMILIES,
  PILOT_WORKLOAD_CATALOG,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  outcomesPerComputeSecond,
  round3,
  round6,
  sha256Hex,
  timingSafeHexEqual,
  type CustomerPilotAcceptanceCertificate,
  type FamilyExecutionComparison,
  type HonestBoundaries,
  type PilotAcquisitionGate,
  type PilotFamilyCatalogEntry,
};

export const CLOSED_LOOP_TENANT_OPS_CONTRACT = "aethel.closed-loop-tenant-ops/1" as const;
export const CLOSED_LOOP_TENANT_OPS_RECEIPT_SCHEMA = "aethel.closed-loop-tenant-ops-receipt/1" as const;
export const MIN_OPS_CYCLES = 1 as const;
export const MAX_OPS_CYCLES = 5 as const;
export const DEFAULT_OPS_CYCLES = 2 as const;
export const MIN_REPEATS_PER_CYCLE = 1 as const;
export const MAX_REPEATS_PER_CYCLE = 5 as const;
export const DEFAULT_REPEATS_PER_CYCLE = 2 as const;
export const DEFAULT_MIN_OPTIMIZED_VS_BASELINE_RATIO = 0.85 as const;

export type TenantOpsHealthStatus =
  | "HEALTHY"
  | "SLA_DRIFT_ALERT"
  | "PARITY_BREACH_HALT";

export interface TenantOpsEnrollmentInput {
  readonly acceptanceCertificate: CustomerPilotAcceptanceCertificate;
  readonly vertical?: unknown;
  readonly cycles?: number;
  readonly repeatsPerCycle?: number;
  readonly seedBase?: number;
  readonly workloadFamilies?: readonly unknown[];
  readonly minOptimizedVsBaselineRatio?: number;
  readonly requireBitExactParity?: boolean;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly signingSecret: string | null;
}

export interface ValidatedTenantOpsEnrollment {
  readonly tenantId: string;
  readonly organizationHandle: string;
  readonly vertical: "COMPUTE_SILICON";
  readonly acceptancePilotId: string;
  readonly acceptanceCertificateSha256: string;
  readonly acceptanceProofBundleSha256: string;
  readonly cycles: number;
  readonly repeatsPerCycle: number;
  readonly seedBase: number;
  readonly workloadFamilies: readonly CpuFamilyId[];
  readonly minOptimizedVsBaselineRatio: number;
  readonly requireBitExactParity: true;
  readonly includeVirtualSiliconAnnex: boolean;
}

export interface TenantOpsCycleRecord {
  readonly cycleIndex: number;
  readonly cycleSeed: number;
  readonly substrate: "CPU_LIVE";
  readonly executedAt: string;
  readonly familyComparisons: readonly FamilyExecutionComparison[];
  readonly allFamiliesVerifiedBitExact: boolean;
  readonly allFamiliesOutputParity: boolean;
  readonly totalBaselineVerifiedOutcomes: number;
  readonly totalBaselineComputeCostCpuMs: number;
  readonly baselineOutcomesPerSec: number;
  readonly totalOptimizedVerifiedOutcomes: number;
  readonly totalOptimizedComputeCostCpuMs: number;
  readonly optimizedOutcomesPerSec: number;
  readonly measuredEfficiencyRatio: number;
  readonly driftStatus: TenantOpsHealthStatus;
  readonly driftReason: string;
  readonly prevCycleDigest: string;
  readonly cycleDigest: string;
}

export interface CumulativeOpsTelemetry {
  readonly metricName: typeof CORE_VALUE_METRIC;
  readonly unit: "outcomes/s";
  readonly substrate: "CPU_LIVE";
  readonly cyclesRequested: number;
  readonly cyclesExecuted: number;
  readonly haltedEarlyOnParityBreach: boolean;
  readonly allCyclesVerifiedBitExact: boolean;
  readonly allCyclesOutputParity: boolean;
  readonly totalBaselineVerifiedOutcomes: number;
  readonly totalBaselineComputeCostCpuMs: number;
  readonly cumulativeBaselineOutcomesPerSec: number;
  readonly totalOptimizedVerifiedOutcomes: number;
  readonly totalOptimizedComputeCostCpuMs: number;
  readonly cumulativeOptimizedOutcomesPerSec: number;
  readonly cumulativeEfficiencyRatio: number;
  readonly minCycleEfficiencyRatio: number;
  readonly maxCycleEfficiencyRatio: number;
  readonly minOptimizedVsBaselineRatioThreshold: number;
  readonly overallHealth: TenantOpsHealthStatus;
  readonly allCyclesHealthy: boolean;
  readonly ledgerGenesisDigest: string;
  readonly ledgerHeadDigest: string;
  readonly ledgerChainValid: boolean;
}

export interface WorkspaceAFamilyPrior {
  readonly priorityRank: number;
  readonly familyId: CpuFamilyId;
  readonly substrate: "CPU_LIVE";
  readonly recommendedStrategyId: string;
  readonly cyclesObserved: number;
  readonly totalBaselineVerifiedOutcomes: number;
  readonly totalBaselineComputeCostCpuMs: number;
  readonly baselineOutcomesPerSec: number;
  readonly totalOptimizedVerifiedOutcomes: number;
  readonly totalOptimizedComputeCostCpuMs: number;
  readonly optimizedOutcomesPerSec: number;
  readonly observedEfficiencyRatio: number;
  readonly bitExactRate: number;
}

export interface WorkspaceAPriorFeedbackSummary {
  readonly targetStage: "WORKSPACE_A_ACTIVE_LOOP";
  readonly rankedFamilies: readonly WorkspaceAFamilyPrior[];
  readonly outboundExecuted: false;
  readonly externalCommsSent: 0;
  readonly invoicesIssued: 0;
  readonly billingWrites: 0;
  readonly stripeCalls: 0;
  readonly feedbackDigest: string;
}

export interface TenantOpsVirtualSiliconAnnex {
  readonly included: boolean;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly attachedOnlyIn: readonly ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"];
  readonly gatesCpuLiveCycleHealth: false;
  readonly gatesDriftEvaluation: false;
  readonly substitutesForCpuLiveProof: false;
  readonly annex: ProofAcceptanceAnnex | null;
}

export interface ClosedLoopTenantOpsReceiptPayload {
  readonly schemaVersion: typeof CLOSED_LOOP_TENANT_OPS_CONTRACT;
  readonly schema: typeof CLOSED_LOOP_TENANT_OPS_RECEIPT_SCHEMA;
  readonly loopRunId: string;
  readonly generatedAt: string;
  readonly stage: "WORKSPACE_A_ACTIVE_LOOP";
  readonly enrollment: ValidatedTenantOpsEnrollment;
  readonly cycles: readonly TenantOpsCycleRecord[];
  readonly cumulative: CumulativeOpsTelemetry;
  readonly workspaceAPriorFeedback: WorkspaceAPriorFeedbackSummary;
  readonly virtualSiliconAnnex: TenantOpsVirtualSiliconAnnex;
  readonly acquisitionGate: PilotAcquisitionGate;
  readonly honestBoundaries: HonestBoundaries;
  readonly honestScopeLimits: readonly string[];
}

export interface ClosedLoopTenantOpsReceipt extends ClosedLoopTenantOpsReceiptPayload {
  readonly receiptSha256: string;
  readonly signature: string;
}

export type ReceiptVerificationCode =
  | "VERIFIED"
  | "RECEIPT_TAMPER_DETECTED"
  | "INVALID_RECEIPT_SIGNATURE"
  | "LEDGER_CHAIN_INVALID"
  | "BOUNDARY_VIOLATION"
  | "SIGNING_NOT_CONFIGURED";

export interface ReceiptVerificationResult {
  readonly valid: boolean;
  readonly code: ReceiptVerificationCode;
  readonly recomputedReceiptSha256: string;
  readonly detail: string;
}

export const TENANT_OPS_HONEST_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "All recurring verification cycles execute live on the host CPU (CPU_LIVE) and are verified bit-exactly against the M172 independent reference oracle.",
  "Core value metric is strictly Verified useful outcomes / Total compute cost computed from real measured CPU durations across cycles; zero fabricated or hardcoded gains.",
  "Drift and parity checks are fail-closed; a parity mismatch halts immediately with PARITY_BREACH_HALT, and any efficiency drop below threshold raises SLA_DRIFT_ALERT.",
  "Recursive Workspace A prior feedback ranks families strictly from observed CPU_LIVE telemetry with outboundExecuted: false and zero external comms or billing mutations.",
  "Optional Virtual Silicon annex is SIMULATION_ONLY and evidenceOnly: true, attached only in PROOF_EVIDENCE and ACCEPTANCE_REVIEW, never gating CPU_LIVE cycle health.",
  'GPU/TPU NOT_AVAILABLE · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".',
]);

export function computeLedgerGenesisDigest(acceptanceCertificateSha256: string): string {
  return digestOf({
    genesis: "m199-closed-loop-ledger",
    contract: CLOSED_LOOP_TENANT_OPS_CONTRACT,
    acceptanceCertificateSha256,
  });
}

export function computeCycleDigest(cycle: {
  readonly prevCycleDigest: string;
  readonly cycleIndex: number;
  readonly cycleSeed: number;
  readonly familyComparisons: readonly FamilyExecutionComparison[];
  readonly measuredEfficiencyRatio: number;
  readonly driftStatus: TenantOpsHealthStatus;
}): string {
  return digestOf({
    prevCycleDigest: cycle.prevCycleDigest,
    cycleIndex: cycle.cycleIndex,
    cycleSeed: cycle.cycleSeed,
    familyComparisons: cycle.familyComparisons,
    measuredEfficiencyRatio: cycle.measuredEfficiencyRatio,
    driftStatus: cycle.driftStatus,
  });
}

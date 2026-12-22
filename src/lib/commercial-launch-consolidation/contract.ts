/**
 * M207 - Commercial Launch Pipeline Consolidation Engine
 * Contract: aethel.commercial-launch-consolidation/1
 *
 * Consolidates M200-M206 into one production-grade, end-to-end commercial
 * pipeline execution and acceptance gate for the Compute/Silicon first vertical:
 *   Stage 1: Commercial Entry & Tenant Admission (COMPUTE_SILICON isolation +
 *            M184 fail-closed bearer authentication)
 *   Stage 2: Workspace A -> Workbench B Execution + Horizontal Governance
 *            (M205 8-axis recursive control + M202 DurableFeedbackDecisionStore +
 *            M172 independent bit-exact oracle + M206 HorizontalTelemetryGovernance
 *            + RepeatableNetImprovementProof)
 *   Stage 3: Commercial Proof & Acceptance Gate + Paid-Conversion Handoff
 *            Readiness (8-point fail-closed checklist + optional SIMULATION_ONLY
 *            Virtual Silicon annex in Proof/Acceptance only)
 *   Stage 4: Signed, Hash-Chained Dossier + Deterministic Markdown + Loop-Back
 *            Durability to Workspace A across cold restarts
 *
 * Strict truth boundaries:
 *   - CPU_LIVE is the sole live customer execution substrate.
 *   - GPU/TPU NOT_AVAILABLE.
 *   - Virtual Silicon SIMULATION_ONLY (evidenceOnly: true, CELL -> CLUSTER -> GLOBAL).
 *   - 4D-SCP STUB_ONLY.
 *   - Physical chip NOT_ESTABLISHED.
 *   - Acquisition gate LOCKED (0 of 5).
 *   - Physical board remains "needs real board".
 *   - billingMutationExecuted: false; outboundExecuted: false.
 */
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import type { CommercialVertical } from "../commercial-progression/contract";
import {
  ACQUISITION_GATE_NOTE,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
  DEFAULT_CONVERGENCE_THRESHOLD,
  DEFAULT_MIN_AMORTIZATION_THRESHOLD,
  DEFAULT_MIN_CONFIDENCE_THRESHOLD,
  DEFAULT_MIN_REGRET_VELOCITY_SCORE,
  DEFAULT_NET_IMPROVEMENT_FAMILY,
  DEFAULT_NET_IMPROVEMENT_REPEATS,
  DEFAULT_NET_IMPROVEMENT_SIZE,
  DEFAULT_NET_IMPROVEMENT_TRIALS,
  DEFAULT_RECURSION_DEPTH,
  DEFAULT_REPEATS_PER_PASS,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MAX_NET_IMPROVEMENT_TRIALS,
  MAX_RECURSION_DEPTH,
  MAX_REPEATS_PER_PASS,
  MIN_NET_IMPROVEMENT_TRIALS,
  MIN_RECURSION_DEPTH,
  MIN_REPEATS_PER_PASS,
  MULTISCALE_HIERARCHY_ORDER,
  PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  RECURSIVE_CONTROL_8AXIS_CONTRACT,
  REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  round3,
  round6,
  timingSafeHexEqual,
  type AdjacentReuseContract,
  type CommercialArchitectureManifest,
  type EightAxisControlVector,
  type GovernanceRuntimeProvenance,
  type RecursiveControlVirtualSiliconAnnex,
  type RepeatableNetImprovementProof,
} from "../horizontal-telemetry-governance/contract";

export {
  ACQUISITION_GATE_NOTE,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
  DEFAULT_CONVERGENCE_THRESHOLD,
  DEFAULT_MIN_AMORTIZATION_THRESHOLD,
  DEFAULT_MIN_CONFIDENCE_THRESHOLD,
  DEFAULT_MIN_REGRET_VELOCITY_SCORE,
  DEFAULT_NET_IMPROVEMENT_FAMILY,
  DEFAULT_NET_IMPROVEMENT_REPEATS,
  DEFAULT_NET_IMPROVEMENT_SIZE,
  DEFAULT_NET_IMPROVEMENT_TRIALS,
  DEFAULT_RECURSION_DEPTH,
  DEFAULT_REPEATS_PER_PASS,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MAX_NET_IMPROVEMENT_TRIALS,
  MAX_RECURSION_DEPTH,
  MAX_REPEATS_PER_PASS,
  MIN_NET_IMPROVEMENT_TRIALS,
  MIN_RECURSION_DEPTH,
  MIN_REPEATS_PER_PASS,
  MULTISCALE_HIERARCHY_ORDER,
  PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  RECURSIVE_CONTROL_8AXIS_CONTRACT,
  REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  round3,
  round6,
  timingSafeHexEqual,
  type AdjacentReuseContract,
  type CommercialArchitectureManifest,
  type EightAxisControlVector,
  type GovernanceRuntimeProvenance,
  type RecursiveControlVirtualSiliconAnnex,
  type RepeatableNetImprovementProof,
};

export const COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT =
  "aethel.commercial-launch-consolidation/1" as const;

export const COMMERCIAL_LAUNCH_CONSOLIDATION_SCHEMA =
  "aethel.commercial-launch-consolidation.dossier/1" as const;

export const DOSSIER_GENESIS_DIGEST = "GENESIS" as const;

export const ACQUISITION_GATE_LOCKED_LABEL = "LOCKED (0 of 5)" as const;

export type CommercialPipelineStageId =
  | "COMMERCIAL_ENTRY"
  | "WORKSPACE_A_TO_WORKBENCH_B"
  | "PROOF_AND_ACCEPTANCE_GATE"
  | "PAID_CONVERSION_HANDOFF_AND_LOOP_BACK";

export interface CommercialPipelineStageDescriptor {
  readonly order: 1 | 2 | 3 | 4;
  readonly stageId: CommercialPipelineStageId;
  readonly title: string;
  readonly composedContracts: readonly string[];
  readonly summary: string;
}

export const COMMERCIAL_PIPELINE_STAGES: readonly CommercialPipelineStageDescriptor[] = deepFreeze([
  {
    order: 1,
    stageId: "COMMERCIAL_ENTRY",
    title: "Commercial Entry & Tenant Admission",
    composedContracts: ["aethel.agent-orchestrator-api/1", COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT],
    summary:
      "Enforces COMPUTE_SILICON vertical isolation (400 VERTICAL_SEPARATION_VIOLATION on non-compute verticals) and M184 fail-closed bearer authentication (503 AUTH_NOT_CONFIGURED when secret unset, 401, 403).",
  },
  {
    order: 2,
    stageId: "WORKSPACE_A_TO_WORKBENCH_B",
    title: "Workspace A -> Workbench B Execution + Horizontal Governance",
    composedContracts: [
      RECURSIVE_CONTROL_8AXIS_CONTRACT,
      "aethel.durable-feedback-decisions/1",
      HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
      REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
    ],
    summary:
      "Executes M205 8-axis recursive control backed by M202 durable SQL state and M206 horizontal telemetry/governance with independent M172 bit-exact oracle verification, full non-undercounted cost accounting, and paired seeded CPU_LIVE repeatable net improvement proof.",
  },
  {
    order: 3,
    stageId: "PROOF_AND_ACCEPTANCE_GATE",
    title: "Commercial Proof & Acceptance Gate",
    composedContracts: [
      COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
      "aethel.multiscale-virtual-chip/1",
    ],
    summary:
      "Evaluates the 8-point fail-closed Commercial Acceptance Checklist (READY_FOR_CUSTOMER_ACCEPTANCE vs BLOCKED) and optionally attaches a SIMULATION_ONLY Virtual Silicon annex restricted to PROOF_EVIDENCE / ACCEPTANCE_REVIEW.",
  },
  {
    order: 4,
    stageId: "PAID_CONVERSION_HANDOFF_AND_LOOP_BACK",
    title: "Paid-Conversion Handoff Readiness & Loop-Back to Workspace A",
    composedContracts: [
      COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
      "aethel.durable-feedback-decisions/1",
    ],
    summary:
      "Emits a signed, hash-chained CommercialLaunchConsolidationDossier and persists durable M202 epoch state back to Workspace A across cold restarts with zero unapproved billing or outbound actions.",
  },
]);

export type CommercialAcceptanceCheckId =
  | "COMPUTE_SILICON_VERTICAL_ISOLATED"
  | "CPU_LIVE_SUBSTRATE_HONESTY"
  | "M172_BIT_EXACT_PARITY_VERIFIED"
  | "FULL_COST_NON_UNDERCOUNTED"
  | "REPEATABLE_NET_IMPROVEMENT_VERIFIED"
  | "DURABLE_STATE_PERSISTED_BACK_TO_WORKSPACE_A"
  | "HORIZONTAL_GOVERNANCE_ENVELOPE_VERIFIED"
  | "NO_UNAPPROVED_BILLING_OR_OUTBOUND";

export const COMMERCIAL_ACCEPTANCE_CHECK_IDS: readonly CommercialAcceptanceCheckId[] = deepFreeze([
  "COMPUTE_SILICON_VERTICAL_ISOLATED",
  "CPU_LIVE_SUBSTRATE_HONESTY",
  "M172_BIT_EXACT_PARITY_VERIFIED",
  "FULL_COST_NON_UNDERCOUNTED",
  "REPEATABLE_NET_IMPROVEMENT_VERIFIED",
  "DURABLE_STATE_PERSISTED_BACK_TO_WORKSPACE_A",
  "HORIZONTAL_GOVERNANCE_ENVELOPE_VERIFIED",
  "NO_UNAPPROVED_BILLING_OR_OUTBOUND",
]);

export type CommercialAcceptanceStatus = "READY_FOR_CUSTOMER_ACCEPTANCE" | "BLOCKED";

export interface CommercialAcceptanceCheckItem {
  readonly id: CommercialAcceptanceCheckId;
  readonly passed: boolean;
  readonly evidence: string;
}

export interface ConsolidatedCostBreakdown {
  readonly executionWallMs: number;
  readonly oracleVerificationWallMs: number;
  readonly durableStoreIoWallMs: number;
  readonly controlSelectionWallMs: number;
  readonly coordinationWallMs: number;
  readonly totalComputeCostMs: number;
}

export interface ConsolidatedRepeatableNetImprovementSummary {
  readonly proofIncluded: boolean;
  readonly proofContract: typeof REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT;
  readonly executionSubstrate: "CPU_LIVE";
  readonly verifier: "m172-independent-reference-oracle";
  readonly trialCount: number;
  readonly trialsPassingParity: number;
  readonly trialsWithNetImprovement: number;
  readonly allBitExactParity: boolean;
  readonly minNetImprovementRatio: number;
  readonly medianNetImprovementRatio: number;
  readonly maxNetImprovementRatio: number;
  readonly medianBaselineNetOutPerSec: number;
  readonly medianSelectedNetOutPerSec: number;
  readonly repeatableVerified: boolean;
  readonly proof: RepeatableNetImprovementProof | null;
}

export interface Stage1AdmissionRecord {
  readonly stageId: "COMMERCIAL_ENTRY";
  readonly tenantId: string;
  readonly verticalId: "COMPUTE_SILICON";
  readonly verticalIsolated: true;
  readonly authScheme: "m184-hmac-sha256-bearer-fail-closed";
  readonly instanceId: string;
}

export interface Stage2ExecutionRecord {
  readonly stageId: "WORKSPACE_A_TO_WORKBENCH_B";
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly executionSubstrate: "CPU_LIVE";
  readonly horizontalContract: typeof HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT;
  readonly horizontalEnvelopeId: string;
  readonly horizontalEnvelopeDigest: string;
  readonly horizontalPayloadSha256: string;
  readonly horizontalEnvelopeVerified: boolean;
  readonly workspaceACertificateId: string;
  readonly workspaceACertificateSha256: string;
  readonly verifiedUsefulOutcomes: number;
  readonly costBreakdown: ConsolidatedCostBreakdown;
  readonly aggregateBaselineOutcomesPerSec: number;
  readonly aggregateGrossSelectedOutcomesPerSec: number;
  readonly aggregateNetSelectedOutcomesPerTotalComputeSecond: number;
  readonly aggregateNetSelectionRatio: number;
  readonly bitExactParity: boolean;
  readonly workloadFamilies: readonly CpuFamilyId[];
  readonly seedBase: number;
  readonly eightAxisVectorSnapshot: EightAxisControlVector;
  readonly runtimeProvenance: GovernanceRuntimeProvenance;
  readonly repeatableNetImprovement: ConsolidatedRepeatableNetImprovementSummary;
}

export interface PaidConversionHandoffReadiness {
  readonly readyForCustomerAcceptance: boolean;
  readonly nextCommercialAction:
    | "CUSTOMER_ACCEPTANCE_REVIEW"
    | "RESOLVE_BLOCKERS_BEFORE_ACCEPTANCE";
  readonly billingMutationExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalRequiredForPaidConversion: true;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
}

export interface Stage3AcceptanceRecord {
  readonly stageId: "PROOF_AND_ACCEPTANCE_GATE";
  readonly acceptanceStatus: CommercialAcceptanceStatus;
  readonly passedCount: number;
  readonly totalChecks: number;
  readonly blockerCodes: readonly CommercialAcceptanceCheckId[];
  readonly checks: readonly CommercialAcceptanceCheckItem[];
  readonly paidConversionHandoff: PaidConversionHandoffReadiness;
  readonly virtualSiliconAnnex: RecursiveControlVirtualSiliconAnnex | null;
  readonly virtualSiliconAllowedStages: typeof VIRTUAL_SILICON_ALLOWED_STAGES;
  readonly virtualSiliconMixedIntoCpuLiveMetrics: false;
}

export interface Stage4LoopBackRecord {
  readonly stageId: "PAID_CONVERSION_HANDOFF_AND_LOOP_BACK";
  readonly durableStoreContract: "aethel.durable-feedback-decisions/1";
  readonly backendKind: "neon-postgres" | "in-memory-transactional-sql";
  readonly m202PriorEpoch: number;
  readonly m202Epoch: number;
  readonly m202FeedbackDigest: string;
  readonly m202DecisionDigest: string;
  readonly m202LoadedFeedbackHeadDigest: string;
  readonly m202LoadedDecisionHeadDigest: string;
  readonly priorsApplied: boolean;
  readonly informedByPriorInstances: readonly string[];
  readonly prevDossierDigest: string;
  readonly dossierDigest: string;
  readonly loopedBackToWorkspaceA: boolean;
  readonly oneByteTamperFailClosed: true;
}

export interface CommercialLaunchScopeLimits {
  readonly cpuLiveSoleExecutionSubstrate: true;
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconHierarchyOrder: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly scp4dHardwareStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardNote: 'Physical board remains "needs real board".';
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
  readonly acquisitionGateNote: typeof ACQUISITION_GATE_NOTE;
  readonly billingMutationExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly sealedHistoryUntouched: true;
}

export const COMMERCIAL_LAUNCH_SCOPE_LIMITS: CommercialLaunchScopeLimits = deepFreeze({
  cpuLiveSoleExecutionSubstrate: true,
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconHierarchyOrder: MULTISCALE_HIERARCHY_ORDER,
  scp4dHardwareStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalBoardNote: 'Physical board remains "needs real board".',
  acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
  acquisitionGateNote: ACQUISITION_GATE_NOTE,
  billingMutationExecuted: false,
  outboundExecuted: false,
  humanApprovalExecuted: false,
  sealedHistoryUntouched: true,
});

export interface CommercialLaunchConsolidationRunInput {
  readonly tenantId: string;
  readonly instanceId?: string;
  readonly verticalId?: unknown;
  readonly vertical?: unknown;
  readonly workloadFamilies?: readonly unknown[];
  readonly maxRecursionDepth?: number;
  readonly repeatsPerPass?: number;
  readonly seedBase?: number;
  readonly minConfidenceThreshold?: number;
  readonly minAmortizationThreshold?: number;
  readonly minRegretVelocityScore?: number;
  readonly convergenceThreshold?: number;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly includeNetImprovementProof?: boolean;
  readonly netImprovementTrials?: number;
  readonly signingSecret: string;
}

export interface CommercialLaunchConsolidationDossierPayload {
  readonly contract: typeof COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT;
  readonly schema: typeof COMMERCIAL_LAUNCH_CONSOLIDATION_SCHEMA;
  readonly dossierId: string;
  readonly issuedAtIso: string;
  readonly tenantId: string;
  readonly verticalId: CommercialVertical;
  readonly dossierSequence: number;
  readonly prevDossierDigest: string;
  readonly dossierDigest: string;
  readonly pipelineStages: readonly CommercialPipelineStageDescriptor[];
  readonly stage1Admission: Stage1AdmissionRecord;
  readonly stage2Execution: Stage2ExecutionRecord;
  readonly stage3Acceptance: Stage3AcceptanceRecord;
  readonly stage4LoopBack: Stage4LoopBackRecord;
  readonly commercialArchitecture: CommercialArchitectureManifest;
  readonly adjacentReuseContract: AdjacentReuseContract;
  readonly workbenchNetworkScope: typeof WORKBENCH_NETWORK_SCOPE_MANIFEST;
  readonly acquisitionGate: typeof PREDICTIVE_CONTROL_ACQUISITION_GATE;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly scopeLimits: CommercialLaunchScopeLimits;
}

export interface CommercialLaunchConsolidationDossier
  extends CommercialLaunchConsolidationDossierPayload {
  readonly payloadDigest: string;
  readonly signature: string;
}

export interface CommercialLaunchDossierVerificationResult {
  readonly valid: boolean;
  readonly payloadDigestValid: boolean;
  readonly signatureValid: boolean;
  readonly dossierDigestValid: boolean;
  readonly costAccountingValid: boolean;
  readonly acceptanceConsistencyValid: boolean;
  readonly virtualSiliconBoundaryValid: boolean;
  readonly truthBoundariesValid: boolean;
  readonly reasons: readonly string[];
}

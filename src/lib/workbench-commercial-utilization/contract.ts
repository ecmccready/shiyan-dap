/**
 * M215 - Generalized Workbench Runtime Wire & Compute/Silicon First-Vertical
 * Commercial Utilization Contract
 * Contract: aethel.workbench-commercial-utilization/1
 *
 * Defines a clean, reusable, vertical-agnostic Workspace A <-> Workbench B
 * utilization adapter contract (WorkbenchAdapterProfile,
 * WorkspaceWorkbenchHandoff, WorkbenchStageRecord) covering the exact
 * commercial pipeline:
 *   COMMERCIAL_ENTRY -> WORKSPACE_A_ORCHESTRATION -> WORKBENCH_B_EXECUTION ->
 *   PROOF_VERIFICATION -> COMMERCIAL_ACCEPTANCE -> PAID_CONVERSION_READY ->
 *   WORKSPACE_A_RETURN
 *
 * A vertical registry keeps verticals cleanly separated:
 *   COMPUTE_SILICON       ACTIVE_FIRST_VERTICAL
 *   TELEMETRY_GOVERNANCE  HORIZONTAL_DAY_ONE (attached to every Workbench run)
 *   PHYSICAL_AI_ROBOTICS  ADJACENT_REUSE_PATH_ISOLATED (declared, never executed
 *                         on the Compute/Silicon front door)
 *
 * Compute/Silicon demonstrates first-vertical commercial utilization on
 * CPU_LIVE, anchored to the M213 read-only Hugging Face archive root
 * (shiyan-dap/founder-z), the M211 anonymized experience pool, M210 CPU_LIVE
 * predictive topology selection, M212 Design Network provenance, and the M206
 * horizontal Telemetry/Governance envelope, sealed in a tamper-evident
 * HMAC-SHA256 WorkbenchCommercialUtilizationCertificate with M202 SQL
 * utilization lineage across cold restarts.
 *
 * Additive only; zero edits to frozen/sealed paths; zero billing, outbound, or
 * Hugging Face write mutations.
 */
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  CORE_VALUE_METRIC,
  DEFAULT_DESIGN_LICENSE,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_TRIALS_PER_FAMILY,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_SNAPSHOT_DATASET_SHA,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MAX_PORTFOLIO_FAMILIES,
  MAX_TRIALS_PER_FAMILY,
  MIN_PORTFOLIO_FAMILIES,
  MIN_TRIALS_PER_FAMILY,
  MULTISCALE_HIERARCHY_ORDER,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  VALID_DESIGN_LICENSES,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  round3,
  round6,
  timingSafeHexEqual,
  type CpuLiveTopologyId,
  type FamilyTopologyValueVerdict,
  type FlywheelDesignLicenseId,
  type HfAnchorCpuLiveFamilySummary,
  type HfArchiveResolutionMode,
  type HfVirtualSiliconAnnex,
} from "../hf-topological-anchor/contract";

export {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
  CORE_VALUE_METRIC,
  DEFAULT_DESIGN_LICENSE,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_TRIALS_PER_FAMILY,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
  HF_SNAPSHOT_DATASET_SHA,
  HF_TOPOLOGICAL_ANCHOR_CONTRACT,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MAX_PORTFOLIO_FAMILIES,
  MAX_TRIALS_PER_FAMILY,
  MIN_PORTFOLIO_FAMILIES,
  MIN_TRIALS_PER_FAMILY,
  MULTISCALE_HIERARCHY_ORDER,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  VALID_DESIGN_LICENSES,
  VERIFIED_EXPERIENCE_REUSE_CONTRACT,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  round3,
  round6,
  timingSafeHexEqual,
};
export type {
  CpuFamilyId,
  CpuLiveTopologyId,
  FamilyTopologyValueVerdict,
  FlywheelDesignLicenseId,
  HfAnchorCpuLiveFamilySummary,
  HfArchiveResolutionMode,
  HfVirtualSiliconAnnex,
};

export const WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT =
  "aethel.workbench-commercial-utilization/1" as const;

export const WORKBENCH_COMMERCIAL_UTILIZATION_CERTIFICATE_SCHEMA =
  "aethel.workbench-commercial-utilization.certificate/1" as const;

export const WORKBENCH_ADAPTER_PROFILE_SCHEMA =
  "aethel.workbench-commercial-utilization.adapter-profile/1" as const;

export const WORKSPACE_WORKBENCH_HANDOFF_SCHEMA =
  "aethel.workbench-commercial-utilization.handoff/1" as const;

export const UTILIZATION_GENESIS_DIGEST = "0".repeat(64);

export type WorkbenchPipelineStageId =
  | "COMMERCIAL_ENTRY"
  | "WORKSPACE_A_ORCHESTRATION"
  | "WORKBENCH_B_EXECUTION"
  | "PROOF_VERIFICATION"
  | "COMMERCIAL_ACCEPTANCE"
  | "PAID_CONVERSION_READY"
  | "WORKSPACE_A_RETURN";

export const WORKBENCH_PIPELINE_STAGES: readonly WorkbenchPipelineStageId[] = Object.freeze([
  "COMMERCIAL_ENTRY",
  "WORKSPACE_A_ORCHESTRATION",
  "WORKBENCH_B_EXECUTION",
  "PROOF_VERIFICATION",
  "COMMERCIAL_ACCEPTANCE",
  "PAID_CONVERSION_READY",
  "WORKSPACE_A_RETURN",
]);

export type WorkbenchSurface = "COMMERCIAL_ENTRY" | "WORKSPACE_A" | "WORKBENCH_B" | "PROOF" | "ACCEPTANCE";

export const WORKBENCH_STAGE_SURFACES: Readonly<Record<WorkbenchPipelineStageId, WorkbenchSurface>> =
  Object.freeze({
    COMMERCIAL_ENTRY: "COMMERCIAL_ENTRY",
    WORKSPACE_A_ORCHESTRATION: "WORKSPACE_A",
    WORKBENCH_B_EXECUTION: "WORKBENCH_B",
    PROOF_VERIFICATION: "PROOF",
    COMMERCIAL_ACCEPTANCE: "ACCEPTANCE",
    PAID_CONVERSION_READY: "ACCEPTANCE",
    WORKSPACE_A_RETURN: "WORKSPACE_A",
  });

export type WorkbenchStageStatus = "COMPLETED" | "HELD_FAIL_CLOSED";

export type WorkbenchVerticalId = "COMPUTE_SILICON" | "TELEMETRY_GOVERNANCE" | "PHYSICAL_AI_ROBOTICS";

export type WorkbenchVerticalStatus =
  | "ACTIVE_FIRST_VERTICAL"
  | "HORIZONTAL_DAY_ONE"
  | "ADJACENT_REUSE_PATH_ISOLATED";

export interface WorkbenchVerticalRegistryEntry {
  readonly verticalId: WorkbenchVerticalId;
  readonly status: WorkbenchVerticalStatus;
  readonly frontDoorExecutionAllowed: boolean;
  readonly horizontalFromDayOne: boolean;
  readonly verticalIsolated: boolean;
  readonly frontDoorRejectionCode: "VERTICAL_SEPARATION_VIOLATION" | null;
  readonly description: string;
}

export const WORKBENCH_VERTICAL_REGISTRY: readonly WorkbenchVerticalRegistryEntry[] = deepFreeze([
  {
    verticalId: "COMPUTE_SILICON",
    status: "ACTIVE_FIRST_VERTICAL",
    frontDoorExecutionAllowed: true,
    horizontalFromDayOne: false,
    verticalIsolated: false,
    frontDoorRejectionCode: null,
    description:
      "Demonstrating first vertical: live CPU_LIVE commercial utilization through Workspace A <-> Workbench B on the Compute/Silicon front page.",
  },
  {
    verticalId: "TELEMETRY_GOVERNANCE",
    status: "HORIZONTAL_DAY_ONE",
    frontDoorExecutionAllowed: false,
    horizontalFromDayOne: true,
    verticalIsolated: false,
    frontDoorRejectionCode: "VERTICAL_SEPARATION_VIOLATION",
    description:
      "Always-on cross-cutting governance and provenance envelope attached to every Workbench run; never postponed and never a separate front-door execution vertical.",
  },
  {
    verticalId: "PHYSICAL_AI_ROBOTICS",
    status: "ADJACENT_REUSE_PATH_ISOLATED",
    frontDoorExecutionAllowed: false,
    horizontalFromDayOne: false,
    verticalIsolated: true,
    frontDoorRejectionCode: "VERTICAL_SEPARATION_VIOLATION",
    description:
      "Contract-declared adjacent reuse path kept in its own vertical area; strictly rejected on Compute/Silicon front-door execution so verticals never bleed together.",
  },
]);

export interface WorkbenchAdapterProfile {
  readonly schema: typeof WORKBENCH_ADAPTER_PROFILE_SCHEMA;
  readonly profileId: string;
  readonly verticalAgnostic: true;
  readonly workspaceA: typeof COMMERCIAL_ARCHITECTURE_MANIFEST.workspaceA;
  readonly workbenchB: typeof COMMERCIAL_ARCHITECTURE_MANIFEST.workbenchB;
  readonly pipelineStages: readonly WorkbenchPipelineStageId[];
  readonly verticalRegistry: readonly WorkbenchVerticalRegistryEntry[];
  readonly horizontalGovernanceContract: typeof HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT;
  readonly horizontalGovernanceAttachedToEveryRun: true;
  readonly customerPipelinePreserved: true;
  readonly profileDigest: string;
}

export interface WorkbenchStageRecord {
  readonly stageIndex: number;
  readonly stageId: WorkbenchPipelineStageId;
  readonly surface: WorkbenchSurface;
  readonly status: WorkbenchStageStatus;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly evidenceSources: readonly string[];
  readonly evidenceDigest: string;
  readonly horizontalGovernanceAttached: true;
  readonly prevStageDigest: string;
  readonly stageDigest: string;
}

export type WorkbenchStageSealFields = Omit<WorkbenchStageRecord, "stageDigest">;

export interface WorkspaceWorkbenchHandoff {
  readonly schema: typeof WORKSPACE_WORKBENCH_HANDOFF_SCHEMA;
  readonly handoffId: string;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly adapterProfileDigest: string;
  readonly stageCount: number;
  readonly stages: readonly WorkbenchStageRecord[];
  readonly stageChainHeadDigest: string;
  readonly allStagesCompleted: boolean;
  readonly returnedToWorkspaceA: boolean;
  readonly handoffDigest: string;
}

export interface UtilizationCpuLiveFamilySummary extends HfAnchorCpuLiveFamilySummary {
  readonly verifiedUsefulOutcomesPerTotalComputeCost: number;
}

export interface UtilizationCpuLiveProof {
  readonly substrate: "CPU_LIVE";
  readonly sourceContract: typeof HF_TOPOLOGICAL_ANCHOR_CONTRACT;
  readonly selectorContract: typeof PREDICTIVE_TOPOLOGY_VALUE_CONTRACT;
  readonly cpuLiveDossierDigest: string;
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly evaluatedFamilies: readonly CpuFamilyId[];
  readonly verifiedValueFamilies: readonly CpuFamilyId[];
  readonly baselineRetainedFamilies: readonly CpuFamilyId[];
  readonly totalPairedTrials: number;
  readonly totalTrialsPassingParity: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly netRegretProtectionEnforced: boolean;
  readonly repeatableNetImprovementVerified: boolean;
  readonly intSortMedianNetImprovementRatio: number | null;
  readonly bestVerifiedFamilyId: CpuFamilyId | null;
  readonly bestVerifiedMedianNetRatio: number;
  readonly aggregateVerifiedUsefulOutcomesPerTotalComputeCost: number;
  readonly familySummaries: readonly UtilizationCpuLiveFamilySummary[];
}

export interface UtilizationHfRootAnchor {
  readonly sourceContract: typeof HF_TOPOLOGICAL_ANCHOR_CONTRACT;
  readonly hubProfileUrl: typeof HF_HUB_PROFILE_URL;
  readonly datasetRepo: typeof HF_DATASET_REPO;
  readonly resolutionMode: HfArchiveResolutionMode;
  readonly datasetSha: string;
  readonly archiveRootDigest: string;
  readonly readOnly: true;
  readonly huggingFaceWritesExecuted: false;
  readonly m213CertificateDigest: string;
  readonly m213AnchorSeq: number;
  readonly m213CertificateVerified: boolean;
  readonly triAnchorDigest: string;
  readonly recursiveSelfRootDigest: string;
  readonly bindingDigest: string;
}

export interface UtilizationExperiencePoolBinding {
  readonly sourceContract: typeof VERIFIED_EXPERIENCE_REUSE_CONTRACT;
  readonly m211CertificateDigest: string;
  readonly m211CertificateVerified: boolean;
  readonly poolPartitionKey: string;
  readonly poolEpoch: number;
  readonly poolHeadDigest: string;
  readonly totalFingerprints: number;
  readonly totalVerifiedSamples: number;
  readonly zeroTenantLeakagePassed: boolean;
  readonly inspectedTokenCount: number;
  readonly coldStartMeanCalibError: number;
  readonly warmStartMeanCalibError: number;
  readonly calibrationErrorReduction: number;
  readonly bindingDigest: string;
}

export interface UtilizationDesignNetworkProvenance {
  readonly sourceContract: typeof COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT;
  readonly m212RecordDigest: string;
  readonly m212RecordVerified: boolean;
  readonly flywheelSeq: number;
  readonly designDigest: string;
  readonly parentDesignDigest: string;
  readonly forkDepth: number;
  readonly lineageValid: boolean;
  readonly provenanceUnbroken: boolean;
  readonly licenseId: FlywheelDesignLicenseId;
  readonly commercialReuseAllowed: boolean;
  readonly foundryArenaSubstrate: "SIMULATION_ONLY";
  readonly foundryArenaEvidenceOnly: true;
  readonly foundryArenaMixedIntoCpuLiveMetrics: false;
  readonly billingMutationExecuted: false;
  readonly stripeWritesExecuted: false;
  readonly bindingDigest: string;
}

export interface UtilizationGovernanceEnvelopeBinding {
  readonly sourceContract: typeof HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT;
  readonly envelopeId: string;
  readonly envelopeDigest: string;
  readonly envelopeSignature: string;
  readonly envelopeVerified: boolean;
  readonly envelopeSequence: number;
  readonly horizontalFromDayOne: true;
  readonly attachedToEveryStage: true;
  readonly bitExactParity: boolean;
  readonly observabilityCoreValueMetric: typeof CORE_VALUE_METRIC;
  readonly bindingDigest: string;
}

export type UtilizationGateCheckId =
  | "BIT_EXACT_PARITY"
  | "FULL_COST_ACCOUNTING"
  | "NET_REGRET_PROTECTION"
  | "REPEATABLE_CPU_LIVE_NET_IMPROVEMENT"
  | "HF_ROOT_ANCHOR_INTEGRITY"
  | "HORIZONTAL_TELEMETRY_GOVERNANCE_ENVELOPE_ATTACHED"
  | "ZERO_BILLING_OUTBOUND_MUTATIONS";

export const UTILIZATION_GATE_CHECK_IDS: readonly UtilizationGateCheckId[] = Object.freeze([
  "BIT_EXACT_PARITY",
  "FULL_COST_ACCOUNTING",
  "NET_REGRET_PROTECTION",
  "REPEATABLE_CPU_LIVE_NET_IMPROVEMENT",
  "HF_ROOT_ANCHOR_INTEGRITY",
  "HORIZONTAL_TELEMETRY_GOVERNANCE_ENVELOPE_ATTACHED",
  "ZERO_BILLING_OUTBOUND_MUTATIONS",
]);

export interface UtilizationGateCheck {
  readonly checkId: UtilizationGateCheckId;
  readonly passed: boolean;
  readonly detail: string;
}

export interface CommercialUtilizationAcceptanceGate {
  readonly gateId: "SEVEN_POINT_COMMERCIAL_UTILIZATION_ACCEPTANCE_GATE";
  readonly failClosed: true;
  readonly checks: readonly UtilizationGateCheck[];
  readonly passedCount: number;
  readonly totalChecks: 7;
  readonly passed: boolean;
  readonly verdict: "COMMERCIAL_UTILIZATION_ACCEPTED" | "COMMERCIAL_UTILIZATION_HELD_FAIL_CLOSED";
  readonly gateDigest: string;
}

export interface UtilizationDurableContinuity {
  readonly durableContract: typeof DURABLE_FEEDBACK_DECISIONS_CONTRACT;
  readonly m202PriorEpoch: number;
  readonly m202PersistedEpoch: number;
  readonly m202FeedbackHeadDigestBeforeAppend: string;
  readonly m202DecisionHeadDigestBeforeAppend: string;
  readonly priorUtilizationCount: number;
  readonly priorCertificateDigests: readonly string[];
  readonly priorUtilizationLineageDigest: string;
  readonly utilizationLineageDigest: string;
  readonly coldRestartHydrated: boolean;
  readonly lineageContinuous: boolean;
}

export type UtilizationVirtualSiliconAnnex = HfVirtualSiliconAnnex;

export interface UtilizationCommercialSafety {
  readonly billingMutationExecuted: false;
  readonly stripeWritesExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly paidConversionExecuted: false;
  readonly huggingFaceWritesExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
}

export interface WorkbenchCommercialUtilizationCertificatePayload {
  readonly schema: typeof WORKBENCH_COMMERCIAL_UTILIZATION_CERTIFICATE_SCHEMA;
  readonly contract: typeof WORKBENCH_COMMERCIAL_UTILIZATION_CONTRACT;
  readonly certificateId: string;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly instanceId: string;
  readonly utilizationSeq: number;
  readonly prevCertificateDigest: string;
  readonly issuedAt: string;
  readonly adapterProfile: WorkbenchAdapterProfile;
  readonly verticalRegistry: readonly WorkbenchVerticalRegistryEntry[];
  readonly handoff: WorkspaceWorkbenchHandoff;
  readonly cpuLiveUtilization: UtilizationCpuLiveProof;
  readonly hfRootAnchor: UtilizationHfRootAnchor;
  readonly experiencePoolBinding: UtilizationExperiencePoolBinding;
  readonly designNetworkProvenance: UtilizationDesignNetworkProvenance;
  readonly governanceEnvelope: UtilizationGovernanceEnvelopeBinding;
  readonly acceptanceGate: CommercialUtilizationAcceptanceGate;
  readonly durableContinuity: UtilizationDurableContinuity;
  readonly virtualSiliconAnnex: UtilizationVirtualSiliconAnnex | null;
  readonly commercialSafety: UtilizationCommercialSafety;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export interface WorkbenchCommercialUtilizationCertificate {
  readonly payload: WorkbenchCommercialUtilizationCertificatePayload;
  readonly payloadDigest: string;
  readonly signature: string;
}

export interface UtilizationVerificationResult {
  readonly valid: boolean;
  readonly payloadDigestMatch: boolean;
  readonly signatureMatch: boolean;
  readonly adapterProfileValid: boolean;
  readonly stageChainValid: boolean;
  readonly gateDigestValid: boolean;
  readonly anchorBindingsValid: boolean;
  readonly cpuLiveUtilizationValid: boolean;
  readonly annexIsolationValid: boolean;
  readonly truthBoundariesValid: boolean;
  readonly errors: readonly string[];
}

export const WORKBENCH_COMMERCIAL_UTILIZATION_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "The generalized Workspace A <-> Workbench B adapter is vertical-agnostic by contract; front-door execution is demonstrated only for COMPUTE_SILICON, the active first vertical.",
  "PHYSICAL_AI_ROBOTICS is a contract-declared adjacent reuse path and is rejected with 400 VERTICAL_SEPARATION_VIOLATION on Compute/Silicon front-door execution.",
  "TELEMETRY_GOVERNANCE is horizontal from day one and is attached as a provenance envelope to every Workbench stage; it is never a separate front-door execution vertical.",
  "PAID_CONVERSION_READY is a readiness state only; zero paid conversion, billing, Stripe, outbound, or Hugging Face write mutations are executed.",
  "CPU_LIVE utilization is verified bit-exactly by the independent M172 oracle with 6-component full-cost accounting and fail-closed net-regret protection.",
  "The optional Virtual Silicon annex is strictly SIMULATION_ONLY, evidenceOnly: true, NOT_A_PHYSICAL_CHIP_BENCHMARK, and never mixed into CPU_LIVE metrics.",
  "Physical board remains 'needs real board'; Physical chip is NOT_ESTABLISHED; GPU/TPU NOT_AVAILABLE; 4D-SCP STUB_ONLY; Acquisition gate LOCKED (0 of 5).",
]);

export function stageSealFields(stage: WorkbenchStageRecord): WorkbenchStageSealFields {
  return {
    stageIndex: stage.stageIndex,
    stageId: stage.stageId,
    surface: stage.surface,
    status: stage.status,
    verticalId: stage.verticalId,
    evidenceSources: stage.evidenceSources,
    evidenceDigest: stage.evidenceDigest,
    horizontalGovernanceAttached: stage.horizontalGovernanceAttached,
    prevStageDigest: stage.prevStageDigest,
  };
}

export function buildWorkbenchAdapterProfile(): WorkbenchAdapterProfile {
  const seal = {
    schema: WORKBENCH_ADAPTER_PROFILE_SCHEMA,
    profileId: "aethel-generalized-workspace-a-workbench-b-adapter",
    verticalAgnostic: true as const,
    workspaceA: COMMERCIAL_ARCHITECTURE_MANIFEST.workspaceA,
    workbenchB: COMMERCIAL_ARCHITECTURE_MANIFEST.workbenchB,
    pipelineStages: WORKBENCH_PIPELINE_STAGES,
    verticalRegistry: WORKBENCH_VERTICAL_REGISTRY,
    horizontalGovernanceContract: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
    horizontalGovernanceAttachedToEveryRun: true as const,
    customerPipelinePreserved: true as const,
  };
  return deepFreeze({ ...seal, profileDigest: digestOf(seal) });
}

export function omitDigestKey<T extends object>(obj: T, key: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k !== key) out[k] = v;
  }
  return out;
}

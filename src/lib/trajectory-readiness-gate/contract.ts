/**
 * M217 - Comprehensive Trajectory Audit, Polish & Production Readiness Gate Contract
 * Contract: aethel.trajectory-readiness-gate/1
 *
 * Consolidates the Compute/Silicon commercial stack already on main into one
 * fail-closed, tamper-evident 10-point Trajectory Readiness Gate:
 *   M213 Hugging Face archive root anchor (read-only shiyan-dap/founder-z)
 *   M211 verified experience reuse & zero-leakage anonymized prior pool
 *   M210 predictive topology selection & verified customer value (CPU_LIVE)
 *   M212 compute-to-foundry-to-design-network flywheel provenance
 *   M206 horizontal Telemetry/Governance envelope
 *   M202 durable SQL ledger continuity across cold restarts
 *
 * Adds a boolean-only operator preflight summary (never reads, logs, or returns
 * any secret value, URL, host, user, or password) and seals a signed
 * HMAC-SHA256 TrajectoryReadinessCertificate.
 *
 * Additive only; zero edits to frozen/sealed paths; zero billing or outbound
 * mutations; zero writes to the Hugging Face Hub.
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
  type HfArchiveResolutionMode,
  type HfArchiveResolutionRequest,
  type TheoreticalVirtualSiliconTopologyAnnex,
} from "../hf-topological-anchor/contract";
import { COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT } from "../commercial-launch-consolidation/contract";
import { MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT } from "../multi-family-repeatable-proof/contract";

export {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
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
  MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT,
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
  HfArchiveResolutionMode,
  HfArchiveResolutionRequest,
  TheoreticalVirtualSiliconTopologyAnnex,
};

export const TRAJECTORY_READINESS_GATE_CONTRACT = "aethel.trajectory-readiness-gate/1" as const;

export const TRAJECTORY_READINESS_CERTIFICATE_SCHEMA =
  "aethel.trajectory-readiness.certificate/1" as const;

export const TRAJECTORY_READINESS_GATE_REPORT_SCHEMA =
  "aethel.trajectory-readiness.gate-report/1" as const;

export const TRAJECTORY_GENESIS_DIGEST = "0".repeat(64);

export type TrajectoryGateId =
  | "G1_HF_ARCHIVE_ROOT_VERIFIED"
  | "G2_M172_BIT_EXACT_PARITY_100"
  | "G3_FULL_COST_ACCOUNTING_VERIFIED"
  | "G4_REPEATABLE_CPU_LIVE_NET_IMPROVEMENT"
  | "G5_NET_REGRET_FAIL_CLOSED_PROTECTED"
  | "G6_ZERO_LEAKAGE_EXPERIENCE_REUSE"
  | "G7_DESIGN_NETWORK_PROVENANCE_SEALED"
  | "G8_HORIZONTAL_TELEMETRY_GOVERNANCE_ATTACHED"
  | "G9_VERTICAL_SEPARATION_COMPUTE_SILICON_ONLY"
  | "G10_HONESTY_BOUNDARIES_AND_ZERO_MUTATIONS";

export const TRAJECTORY_GATE_IDS: readonly TrajectoryGateId[] = Object.freeze([
  "G1_HF_ARCHIVE_ROOT_VERIFIED",
  "G2_M172_BIT_EXACT_PARITY_100",
  "G3_FULL_COST_ACCOUNTING_VERIFIED",
  "G4_REPEATABLE_CPU_LIVE_NET_IMPROVEMENT",
  "G5_NET_REGRET_FAIL_CLOSED_PROTECTED",
  "G6_ZERO_LEAKAGE_EXPERIENCE_REUSE",
  "G7_DESIGN_NETWORK_PROVENANCE_SEALED",
  "G8_HORIZONTAL_TELEMETRY_GOVERNANCE_ATTACHED",
  "G9_VERTICAL_SEPARATION_COMPUTE_SILICON_ONLY",
  "G10_HONESTY_BOUNDARIES_AND_ZERO_MUTATIONS",
]);

export const TRAJECTORY_GATE_DESCRIPTIONS: Readonly<Record<TrajectoryGateId, string>> =
  Object.freeze({
    G1_HF_ARCHIVE_ROOT_VERIFIED:
      "M213 read-only Hugging Face archive reference (shiyan-dap/founder-z) resolves with a verified archiveRootDigest and zero unauthenticated writes.",
    G2_M172_BIT_EXACT_PARITY_100:
      "Every CPU_LIVE paired trial across M213/M210, M211, and M212 passes the independent M172 bit-exact oracle.",
    G3_FULL_COST_ACCOUNTING_VERIFIED:
      "Every CPU_LIVE paired trial is accounted with the 6-component full cost.",
    G4_REPEATABLE_CPU_LIVE_NET_IMPROVEMENT:
      "int-sort shows a verified median net improvement ratio above 1.0x on CPU_LIVE and the M206 repeatable net improvement proof is present.",
    G5_NET_REGRET_FAIL_CLOSED_PROTECTED:
      "Every family is net-regret protected: verified improvement or BASELINE_RETAINED_FAIL_CLOSED; the M211 compounding summary is net-regret protected.",
    G6_ZERO_LEAKAGE_EXPERIENCE_REUSE:
      "M211 anonymized cross-tenant prior pool passes the zero-leakage privacy guard with zero leaked sensitive tokens.",
    G7_DESIGN_NETWORK_PROVENANCE_SEALED:
      "M212 3-pillar provenance chain is unbroken, the design lineage is valid, and the flywheel record verifies.",
    G8_HORIZONTAL_TELEMETRY_GOVERNANCE_ATTACHED:
      "M206 horizontal Telemetry/Governance envelope is attached, verifies, and carries the repeatable net improvement proof.",
    G9_VERTICAL_SEPARATION_COMPUTE_SILICON_ONLY:
      "Every composed artifact is bound to the COMPUTE_SILICON first vertical; other verticals are rejected fail-closed.",
    G10_HONESTY_BOUNDARIES_AND_ZERO_MUTATIONS:
      "Honesty boundaries intact and zero billing, Stripe, outbound, human-approval, or Hugging Face write mutations across all components.",
  });

export interface TrajectoryStackInventoryEntry {
  readonly milestone: string;
  readonly contract: string;
  readonly role: string;
  readonly onMain: true;
}

export const TRAJECTORY_STACK_INVENTORY: readonly TrajectoryStackInventoryEntry[] = deepFreeze([
  {
    milestone: "M202",
    contract: DURABLE_FEEDBACK_DECISIONS_CONTRACT,
    role: "Durable SQL ledger continuity across cold restarts (Instance A -> SQL -> Instance B)",
    onMain: true,
  },
  {
    milestone: "M206",
    contract: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
    role: "Horizontal Telemetry/Governance envelope and repeatable net improvement proof",
    onMain: true,
  },
  {
    milestone: "M207",
    contract: COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
    role: "Commercial launch consolidation (Compute/Silicon first vertical)",
    onMain: true,
  },
  {
    milestone: "M209",
    contract: MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT,
    role: "Multi-family repeatable CPU_LIVE proof",
    onMain: true,
  },
  {
    milestone: "M210",
    contract: PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
    role: "Predictive topology selection and verified customer value on CPU_LIVE",
    onMain: true,
  },
  {
    milestone: "M211",
    contract: VERIFIED_EXPERIENCE_REUSE_CONTRACT,
    role: "Verified experience reuse and zero-leakage anonymized prior pool",
    onMain: true,
  },
  {
    milestone: "M212",
    contract: COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT,
    role: "Compute-to-foundry-to-design-network flywheel with sealed provenance",
    onMain: true,
  },
  {
    milestone: "M213",
    contract: HF_TOPOLOGICAL_ANCHOR_CONTRACT,
    role: "Hugging Face archive reference and root topological anchor (memory/model/marketplace)",
    onMain: true,
  },
]);

export interface TrajectoryGateCheck {
  readonly gateId: TrajectoryGateId;
  readonly description: string;
  readonly passed: boolean;
  readonly evidence: string;
}

export type TrajectoryReadinessVerdict =
  | "TRAJECTORY_READINESS_GATE_PASSED"
  | "TRAJECTORY_READINESS_GATE_FAILED_CLOSED";

export interface TrajectoryReadinessGateReport {
  readonly schema: typeof TRAJECTORY_READINESS_GATE_REPORT_SCHEMA;
  readonly checks: readonly TrajectoryGateCheck[];
  readonly totalChecks: 10;
  readonly passedChecks: number;
  readonly allPassed: boolean;
  readonly verdict: TrajectoryReadinessVerdict;
  readonly failClosed: true;
  readonly gateDigest: string;
}

export type OperatorRuntimeReadiness =
  | "OPERATOR_RUNTIME_READY"
  | "CODE_READY_PENDING_OPERATOR_AUTH_SECRET";

/** Boolean-only operator preflight. Never carries secret values, URLs, hosts, users, or passwords. */
export interface OperatorPreflightSummary {
  readonly authSecretConfigured: boolean;
  readonly postgresConfigured: boolean;
  readonly failClosedWhenUnconfigured: true;
  readonly operatorRuntimeReadiness: OperatorRuntimeReadiness;
  readonly secretValuesExposed: false;
  readonly note: string;
}

export interface TrajectoryHfAnchorComponent {
  readonly milestone: "M213";
  readonly contract: typeof HF_TOPOLOGICAL_ANCHOR_CONTRACT;
  readonly certificateDigest: string;
  readonly certificateSignatureValid: boolean;
  readonly datasetRepo: typeof HF_DATASET_REPO;
  readonly datasetSha: string;
  readonly archiveRootDigest: string;
  readonly resolutionMode: HfArchiveResolutionMode;
  readonly matchesVerifiedSnapshot: boolean;
  readonly readOnly: true;
  readonly unauthenticatedWritesPermitted: false;
  readonly anchorSeq: number;
  readonly triAnchorDigest: string;
  readonly recursiveSelfRootDigest: string;
  readonly huggingFaceWritesExecuted: false;
}

export interface TrajectoryCpuLiveFamilySummary {
  readonly familyId: CpuFamilyId;
  readonly selectedTopology: CpuLiveTopologyId;
  readonly verdict: FamilyTopologyValueVerdict;
  readonly medianNetImprovementRatio: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly netRegretProtected: boolean;
}

export interface TrajectoryCpuLiveComponent {
  readonly milestone: "M210";
  readonly contract: typeof PREDICTIVE_TOPOLOGY_VALUE_CONTRACT;
  readonly substrate: "CPU_LIVE";
  readonly cpuLiveDossierDigest: string;
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly evaluatedFamilies: readonly CpuFamilyId[];
  readonly verifiedValueFamilies: readonly CpuFamilyId[];
  readonly baselineRetainedFamilies: readonly CpuFamilyId[];
  readonly totalPairedTrials: number;
  readonly totalTrialsPassingParity: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly customerValueGatePassed: boolean;
  readonly intSortMedianNetImprovementRatio: number | null;
  readonly intSortVerdict: FamilyTopologyValueVerdict | null;
  readonly allFamiliesNetRegretProtected: boolean;
  readonly familySummaries: readonly TrajectoryCpuLiveFamilySummary[];
}

export interface TrajectoryExperienceReuseComponent {
  readonly milestone: "M211";
  readonly contract: typeof VERIFIED_EXPERIENCE_REUSE_CONTRACT;
  readonly certificateDigest: string;
  readonly certificateSignatureValid: boolean;
  readonly mode: string;
  readonly zeroLeakagePassed: boolean;
  readonly inspectedTokenCount: number;
  readonly leakedTokenCount: number;
  readonly poolEntryCount: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly netRegretProtected: boolean;
  readonly repeatableNetImprovementVerified: boolean;
  readonly warmStartBenefitVerified: boolean;
  readonly calibrationErrorReduction: number;
  readonly billingMutationExecuted: false;
  readonly outboundExecuted: false;
}

export interface TrajectoryFlywheelComponent {
  readonly milestone: "M212";
  readonly contract: typeof COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT;
  readonly recordDigest: string;
  readonly recordSignatureValid: boolean;
  readonly licenseId: FlywheelDesignLicenseId;
  readonly flywheelSeq: number;
  readonly pillar1AllBitExactParity: boolean;
  readonly pillar1AllTrialsFullCostVerified: boolean;
  readonly pillar2Substrate: "SIMULATION_ONLY";
  readonly pillar2MixedIntoCpuLiveMetrics: false;
  readonly pillar3LineageValid: boolean;
  readonly pillar3ForkDepth: number;
  readonly provenanceUnbroken: boolean;
  readonly designDigest: string;
  readonly billingMutationExecuted: false;
  readonly outboundExecuted: false;
}

export interface TrajectoryGovernanceComponent {
  readonly milestone: "M206";
  readonly contract: typeof HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT;
  readonly envelopeDigest: string;
  readonly envelopeSignatureValid: boolean;
  readonly envelopeSequence: number;
  readonly repeatableProofAttached: boolean;
  readonly repeatableNetImprovementVerified: boolean;
  readonly repeatableProofMedianNetImprovementRatio: number | null;
  readonly repeatableProofTrialCount: number;
}

export interface TrajectoryDurableContinuity {
  readonly milestone: "M202";
  readonly contract: typeof DURABLE_FEEDBACK_DECISIONS_CONTRACT;
  readonly m202EpochBeforeAudit: number;
  readonly m202EpochAfterAudit: number;
  readonly epochIncremented: boolean;
  readonly feedbackHeadDigest: string;
  readonly decisionHeadDigest: string;
  readonly priorAuditCount: number;
  readonly priorAuditCertificateDigests: readonly string[];
  readonly coldRestartHydrated: boolean;
  readonly auditLineageContinuous: boolean;
  readonly trajectoryAuditLineageDigest: string;
}

export interface TrajectoryVirtualSiliconAnnex {
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly hardwareReadiness: "NOT_ESTABLISHED";
  readonly mixedIntoCpuLiveMetrics: false;
  readonly hierarchyOrder: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly physicalBoardStatus: "needs real board";
  readonly sourceAnnex: TheoreticalVirtualSiliconTopologyAnnex;
  readonly annexDigest: string;
}

export interface TrajectoryCommercialSafety {
  readonly billingMutationExecuted: false;
  readonly stripeWritesExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly huggingFaceWritesExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
}

export interface TrajectoryReadinessCertificatePayload {
  readonly schema: typeof TRAJECTORY_READINESS_CERTIFICATE_SCHEMA;
  readonly contract: typeof TRAJECTORY_READINESS_GATE_CONTRACT;
  readonly certificateId: string;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly instanceId: string;
  readonly auditSeq: number;
  readonly prevCertificateDigest: string;
  readonly issuedAt: string;
  readonly stackInventory: readonly TrajectoryStackInventoryEntry[];
  readonly hfAnchor: TrajectoryHfAnchorComponent;
  readonly cpuLive: TrajectoryCpuLiveComponent;
  readonly experienceReuse: TrajectoryExperienceReuseComponent;
  readonly flywheel: TrajectoryFlywheelComponent;
  readonly governance: TrajectoryGovernanceComponent;
  readonly durableContinuity: TrajectoryDurableContinuity;
  readonly readinessGate: TrajectoryReadinessGateReport;
  readonly operatorPreflight: OperatorPreflightSummary;
  readonly virtualSiliconAnnex: TrajectoryVirtualSiliconAnnex | null;
  readonly commercialSafety: TrajectoryCommercialSafety;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export interface TrajectoryReadinessCertificate {
  readonly payload: TrajectoryReadinessCertificatePayload;
  readonly payloadDigest: string;
  readonly signature: string;
}

export interface TrajectoryReadinessVerificationResult {
  readonly valid: boolean;
  readonly payloadDigestMatch: boolean;
  readonly signatureMatch: boolean;
  readonly gateDigestMatch: boolean;
  readonly gateConsistent: boolean;
  readonly componentBindingsValid: boolean;
  readonly durableContinuityValid: boolean;
  readonly operatorPreflightBooleanOnly: boolean;
  readonly annexIsolationValid: boolean;
  readonly truthBoundariesValid: boolean;
  readonly errors: readonly string[];
}

export const TRAJECTORY_READINESS_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "The Hugging Face archive shiyan-dap/founder-z is referenced strictly read-only; zero writes and zero unauthenticated writes are performed.",
  "Code readiness is not operator runtime readiness: the operator preflight reports boolean presence of runtime prerequisites only and never exposes secret values.",
  "A passed Trajectory Readiness Gate certifies verified CPU_LIVE evidence and provenance integrity; it is not a claim of physical silicon, paid conversion, or customer acceptance.",
  "CPU_LIVE predictive topology selection is verified bit-exactly by the independent M172 oracle with 6-component full-cost accounting.",
  "The optional Virtual Silicon annex is strictly SIMULATION_ONLY, evidenceOnly: true, NOT_A_PHYSICAL_CHIP_BENCHMARK, and never mixed into CPU_LIVE metrics.",
  "Physical board remains 'needs real board'; Physical chip is NOT_ESTABLISHED; GPU/TPU NOT_AVAILABLE; 4D-SCP STUB_ONLY; Acquisition gate LOCKED (0 of 5).",
  "Zero unapproved billing mutations, zero Stripe writes, and zero outbound side effects are executed.",
]);

export function computeGateDigest(
  checks: readonly TrajectoryGateCheck[],
  passedChecks: number,
  allPassed: boolean
): string {
  return digestOf({
    schema: TRAJECTORY_READINESS_GATE_REPORT_SCHEMA,
    checks: checks.map((c) => ({ gateId: c.gateId, passed: c.passed, evidence: c.evidence })),
    passedChecks,
    allPassed,
  });
}

export function buildOperatorPreflight(
  authSecretConfigured: boolean,
  postgresConfigured: boolean
): OperatorPreflightSummary {
  return {
    authSecretConfigured,
    postgresConfigured,
    failClosedWhenUnconfigured: true,
    operatorRuntimeReadiness: authSecretConfigured
      ? "OPERATOR_RUNTIME_READY"
      : "CODE_READY_PENDING_OPERATOR_AUTH_SECRET",
    secretValuesExposed: false,
    note: postgresConfigured
      ? "Boolean presence only; no secret values, URLs, hosts, users, or passwords are read into this summary."
      : "Boolean presence only; no persistent SQL configured, so the runtime falls back to in-process SQL (non-durable across serverless instances).",
  };
}

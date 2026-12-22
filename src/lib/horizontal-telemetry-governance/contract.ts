/**
 * M206 - Horizontal Telemetry & Governance Contract across Workspace A <-> Workbench B
 * Contract: aethel.horizontal-telemetry-governance/1
 *
 * Formalizes the commercial architecture and day-one horizontal Telemetry/Governance
 * plane across Workspace A (autonomous intelligence and orchestration) and
 * Workbench B (execution, experimentation, and evidence):
 *   1. Compute/Silicon (Stage 1, active first vertical): prove measurable optimization
 *      and economic value (Verified useful outcomes / Total compute cost).
 *   2. Telemetry/Governance (Stage 2, active horizontal foundation from day one):
 *      make every result observable, reproducible, and auditable across every
 *      vertical from the beginning—never postponed.
 *   3. Physical AI/Robotics (Stage 3, adjacent reuse path): reuse optimization,
 *      verification, and horizontal Telemetry/Governance infrastructure in physical
 *      systems without mixing Compute/Silicon boundaries.
 *   - Medicare Intelligence: preserved separately in its own vertical area, never
 *     deleted or mixed into Compute/Silicon.
 *
 * Includes Repeatable Net Compute Improvement Proof (aethel.repeatable-net-improvement-proof/1):
 * paired independent A/B net-costed trials on real host CPU_LIVE with independent
 * M172 bit-exact oracle verification and 100% full-cost accounting (execution +
 * M172 oracle + M202 durable SQL I/O + control selection + coordination overhead).
 *
 * Strict truth boundaries:
 *   - CPU_LIVE is the sole live customer execution substrate.
 *   - GPU/TPU NOT_AVAILABLE.
 *   - Virtual Silicon is strictly SIMULATION_ONLY (evidenceOnly: true) in
 *     PROOF_EVIDENCE and ACCEPTANCE_REVIEW only (CELL -> CLUSTER -> GLOBAL).
 *   - 4D-SCP hardware remains STUB_ONLY (zero imports from src/scp/**, hw/scp4d/**,
 *     src/acv/**, or reports/**).
 *   - Physical chip NOT_ESTABLISHED; Physical board remains "needs real board".
 *   - Acquisition gate LOCKED (0 of 5); outboundExecuted: false;
 *     humanApprovalExecuted: false.
 */
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import type { CommercialVertical } from "../commercial-progression/contract";
import {
  ACQUISITION_GATE_NOTE,
  BOUNDARY_STRIP,
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
  DEFAULT_CONVERGENCE_THRESHOLD,
  DEFAULT_MIN_AMORTIZATION_THRESHOLD,
  DEFAULT_MIN_CONFIDENCE_THRESHOLD,
  DEFAULT_MIN_REGRET_VELOCITY_SCORE,
  DEFAULT_RECURSION_DEPTH,
  DEFAULT_REPEATS_PER_PASS,
  EIGHT_AXIS_COUNT,
  EIGHT_AXIS_NAMES,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  MAX_RECURSION_DEPTH,
  MAX_REPEATS_PER_PASS,
  MIN_RECURSION_DEPTH,
  MIN_REPEATS_PER_PASS,
  MULTISCALE_HIERARCHY_ORDER,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  RECURSIVE_CONTROL_8AXIS_CONTRACT,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  outcomesPerComputeSecond,
  round3,
  round6,
  timingSafeHexEqual,
  type EightAxisControlVector,
  type RecursiveControlVirtualSiliconAnnex,
} from "../workspace-a-recursive-control/contract";

export {
  ACQUISITION_GATE_NOTE,
  BOUNDARY_STRIP,
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
  DEFAULT_CONVERGENCE_THRESHOLD,
  DEFAULT_MIN_AMORTIZATION_THRESHOLD,
  DEFAULT_MIN_CONFIDENCE_THRESHOLD,
  DEFAULT_MIN_REGRET_VELOCITY_SCORE,
  DEFAULT_RECURSION_DEPTH,
  DEFAULT_REPEATS_PER_PASS,
  EIGHT_AXIS_COUNT,
  EIGHT_AXIS_NAMES,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  MAX_RECURSION_DEPTH,
  MAX_REPEATS_PER_PASS,
  MIN_RECURSION_DEPTH,
  MIN_REPEATS_PER_PASS,
  MULTISCALE_HIERARCHY_ORDER,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  RECURSIVE_CONTROL_8AXIS_CONTRACT,
  VIRTUAL_SILICON_ALLOWED_STAGES,
  WORKBENCH_NETWORK_SCOPE_MANIFEST,
  canonicalJson,
  deepFreeze,
  digestOf,
  hmacSha256Hex,
  outcomesPerComputeSecond,
  round3,
  round6,
  timingSafeHexEqual,
  type EightAxisControlVector,
  type RecursiveControlVirtualSiliconAnnex,
};

export const HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT =
  "aethel.horizontal-telemetry-governance/1" as const;
export const HORIZONTAL_TELEMETRY_GOVERNANCE_SCHEMA =
  "aethel.horizontal-telemetry-governance-envelope/1" as const;
export const REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT =
  "aethel.repeatable-net-improvement-proof/1" as const;
export const ENVELOPE_GENESIS_DIGEST = "GENESIS" as const;

export const DEFAULT_NET_IMPROVEMENT_FAMILY: CpuFamilyId = "int-sort";
export const DEFAULT_NET_IMPROVEMENT_SIZE = 2048 as const;
export const DEFAULT_NET_IMPROVEMENT_REPEATS = 6 as const;
export const DEFAULT_NET_IMPROVEMENT_TRIALS = 3 as const;
export const MIN_NET_IMPROVEMENT_TRIALS = 3 as const;
export const MAX_NET_IMPROVEMENT_TRIALS = 9 as const;

export interface CommercialSequencingStage {
  readonly stage: 1 | 2 | 3;
  readonly vertical: "COMPUTE_SILICON" | "TELEMETRY_GOVERNANCE" | "PHYSICAL_AI_ROBOTICS";
  readonly status:
    | "ACTIVE_FIRST_VERTICAL"
    | "ACTIVE_HORIZONTAL_FROM_DAY_ONE"
    | "ADJACENT_REUSE_PATH";
  readonly horizontalFromDayOne?: true;
  readonly verticalIsolated?: true;
  readonly objective: string;
}

export interface CommercialArchitectureManifest {
  readonly workspaceA: {
    readonly role: "AUTONOMOUS_INTELLIGENCE_AND_ORCHESTRATION";
    readonly capabilities: readonly [
      "opportunity_discovery",
      "prediction",
      "optimization",
      "agent_coordination",
      "verification",
    ];
  };
  readonly workbenchB: {
    readonly role: "EXECUTION_EXPERIMENTATION_AND_EVIDENCE";
    readonly capabilities: readonly [
      "compute_workloads",
      "benchmarks",
      "simulations",
      "telemetry",
      "operational_actions",
    ];
  };
  readonly commercialSequencing: readonly [
    CommercialSequencingStage & {
      readonly stage: 1;
      readonly vertical: "COMPUTE_SILICON";
      readonly status: "ACTIVE_FIRST_VERTICAL";
    },
    CommercialSequencingStage & {
      readonly stage: 2;
      readonly vertical: "TELEMETRY_GOVERNANCE";
      readonly status: "ACTIVE_HORIZONTAL_FROM_DAY_ONE";
      readonly horizontalFromDayOne: true;
    },
    CommercialSequencingStage & {
      readonly stage: 3;
      readonly vertical: "PHYSICAL_AI_ROBOTICS";
      readonly status: "ADJACENT_REUSE_PATH";
      readonly verticalIsolated: true;
    },
  ];
  readonly medicareIntelligencePreservation: {
    readonly vertical: "MEDICARE_INTELLIGENCE";
    readonly status: "SEPARATE_VERTICAL_PRESERVED";
    readonly neverDeleted: true;
    readonly isolatedFromComputeSilicon: true;
    readonly note: string;
  };
  readonly governanceRule: string;
}

export const COMMERCIAL_ARCHITECTURE_MANIFEST: CommercialArchitectureManifest = deepFreeze({
  workspaceA: {
    role: "AUTONOMOUS_INTELLIGENCE_AND_ORCHESTRATION",
    capabilities: [
      "opportunity_discovery",
      "prediction",
      "optimization",
      "agent_coordination",
      "verification",
    ],
  },
  workbenchB: {
    role: "EXECUTION_EXPERIMENTATION_AND_EVIDENCE",
    capabilities: [
      "compute_workloads",
      "benchmarks",
      "simulations",
      "telemetry",
      "operational_actions",
    ],
  },
  commercialSequencing: [
    {
      stage: 1,
      vertical: "COMPUTE_SILICON",
      status: "ACTIVE_FIRST_VERTICAL",
      objective:
        "Prove measurable optimization and economic value (Verified useful outcomes / Total compute cost)",
    },
    {
      stage: 2,
      vertical: "TELEMETRY_GOVERNANCE",
      status: "ACTIVE_HORIZONTAL_FROM_DAY_ONE",
      horizontalFromDayOne: true,
      objective:
        "Make every result observable, reproducible, and auditable across every vertical from the beginning—never postponed",
    },
    {
      stage: 3,
      vertical: "PHYSICAL_AI_ROBOTICS",
      status: "ADJACENT_REUSE_PATH",
      verticalIsolated: true,
      objective:
        "Reuse optimization, verification, and horizontal Telemetry/Governance infrastructure in physical systems without mixing Compute/Silicon boundaries",
    },
  ],
  medicareIntelligencePreservation: {
    vertical: "MEDICARE_INTELLIGENCE",
    status: "SEPARATE_VERTICAL_PRESERVED",
    neverDeleted: true,
    isolatedFromComputeSilicon: true,
    note: "Medicare Intelligence remains preserved in its own separate vertical area; never deleted or mixed into Compute/Silicon.",
  },
  governanceRule:
    "Telemetry/Governance is horizontal from day one across Workspace A <-> Workbench B and is never postponed until a later vertical launch.",
});

export type ReusableHorizontalInvariantId =
  | "hash_chained_audit_ledger"
  | "signed_envelope_verification"
  | "full_cost_telemetry_accounting"
  | "fail_closed_m184_auth"
  | "deterministic_seed_replay";

export interface ReusableHorizontalInvariantDescriptor {
  readonly id: ReusableHorizontalInvariantId;
  readonly sourceContract: string;
  readonly horizontalFromDayOne: true;
  readonly description: string;
}

export interface AdjacentReuseContract {
  readonly targetVertical: "PHYSICAL_AI_ROBOTICS";
  readonly stage: 3;
  readonly status: "ADJACENT_REUSE_PATH";
  readonly computeVerticalIsolationPreserved: true;
  readonly liveComputeDataShared: false;
  readonly reusableHorizontalInvariants: readonly ReusableHorizontalInvariantDescriptor[];
  readonly boundaryGuarantee: string;
}

export const PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT: AdjacentReuseContract = deepFreeze({
  targetVertical: "PHYSICAL_AI_ROBOTICS",
  stage: 3,
  status: "ADJACENT_REUSE_PATH",
  computeVerticalIsolationPreserved: true,
  liveComputeDataShared: false,
  reusableHorizontalInvariants: [
    {
      id: "hash_chained_audit_ledger",
      sourceContract: "aethel.durable-feedback-decisions/1",
      horizontalFromDayOne: true,
      description:
        "Tenant-keyed, epoch-fenced, hash-chained durable SQL audit ledger with 1-byte tamper fail-closed rejection (409 LEDGER_TAMPER_DETECTED).",
    },
    {
      id: "signed_envelope_verification",
      sourceContract: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
      horizontalFromDayOne: true,
      description:
        "Canonical JSON SHA-256 payload digest and HMAC-SHA256 envelope signing with constant-time verification and 1-byte tamper rejection.",
    },
    {
      id: "full_cost_telemetry_accounting",
      sourceContract: RECURSIVE_CONTROL_8AXIS_CONTRACT,
      horizontalFromDayOne: true,
      description:
        "Monotonic wall-clock accounting across workload execution, oracle verification, durable store I/O, control selection, and coordination overhead with zero undercounting.",
    },
    {
      id: "fail_closed_m184_auth",
      sourceContract: "aethel.agent-orchestrator-api/1",
      horizontalFromDayOne: true,
      description:
        "HMAC-SHA256 bearer authentication and tenant-scoped authorization failing closed with 503 AUTH_NOT_CONFIGURED when AETHEL_AGENT_TOKEN_SECRET is unset.",
    },
    {
      id: "deterministic_seed_replay",
      sourceContract: HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
      horizontalFromDayOne: true,
      description:
        "Deterministic workload seed capture, canonical input/output SHA-256 digests, and independent bit-exact oracle parity verification.",
    },
  ],
  boundaryGuarantee:
    "Physical AI/Robotics reuses horizontal Telemetry/Governance invariants in its own isolated vertical area; zero live Compute/Silicon tenant data or execution records are shared.",
});

export interface HorizontalGovernanceScopeLimits {
  readonly cpuLiveSoleExecutionSubstrate: true;
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconHierarchyOrder: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly scp4dHardwareStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardNote: 'Physical board remains "needs real board".';
  readonly acquisitionGateNote: typeof ACQUISITION_GATE_NOTE;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly horizontalFromDayOne: true;
  readonly sealedHistoryUntouched: true;
}

export const HORIZONTAL_GOVERNANCE_SCOPE_LIMITS: HorizontalGovernanceScopeLimits = deepFreeze({
  cpuLiveSoleExecutionSubstrate: true,
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconHierarchyOrder: MULTISCALE_HIERARCHY_ORDER,
  scp4dHardwareStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalBoardNote: 'Physical board remains "needs real board".',
  acquisitionGateNote: ACQUISITION_GATE_NOTE,
  outboundExecuted: false,
  humanApprovalExecuted: false,
  horizontalFromDayOne: true,
  sealedHistoryUntouched: true,
});

export interface GovernanceCostBreakdown {
  readonly executedWorkloadWallMs: number;
  readonly oracleVerificationWallMs: number;
  readonly durableStoreIoWallMs: number;
  readonly controlSelectionOverheadMs: number;
  readonly recursiveCoordinationOverheadMs: number;
  readonly totalComputeCostMs: number;
}

export interface GovernanceRuntimeProvenance {
  readonly instanceId: string;
  readonly vercelRegion: string;
  readonly vercelDeploymentId: string;
  readonly nodeVersion: string;
}

export interface GovernanceObservabilitySection {
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly executionSubstrate: "CPU_LIVE";
  readonly verifiedUsefulOutcomes: number;
  readonly costBreakdown: GovernanceCostBreakdown;
  readonly aggregateBaselineOutcomesPerSec: number;
  readonly aggregateGrossSelectedOutcomesPerSec: number;
  readonly aggregateNetSelectedOutcomesPerTotalComputeSecond: number;
  readonly aggregateGrossSelectionRatio: number;
  readonly aggregateNetSelectionRatio: number;
  readonly aggregateAmortizationRatio: number;
  readonly honestVerdict: string;
  readonly runtimeProvenance: GovernanceRuntimeProvenance;
}

export interface GovernanceReproducibilitySection {
  readonly seedBase: number;
  readonly passSeeds: readonly number[];
  readonly workloadFamilies: readonly CpuFamilyId[];
  readonly maxRecursionDepth: number;
  readonly maxDepthReached: number;
  readonly repeatsPerPass: number;
  readonly bitExactParity: boolean;
  readonly eightAxisVectorSnapshot: EightAxisControlVector;
  readonly inputCanonicalSha256: string;
  readonly outputCanonicalSha256: string;
  readonly passChainHeadDigest: string;
}

export interface GovernanceAuditabilitySection {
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
  readonly prevEnvelopeDigest: string;
  readonly envelopeDigest: string;
  readonly oneByteTamperFailClosed: true;
}

export interface PairedTrialBaselineArm {
  readonly strategyId: string;
  readonly verifiedOutcomes: number;
  readonly executionWallMs: number;
  readonly oracleVerificationWallMs: number;
  readonly totalComputeCostMs: number;
  readonly netOutcomesPerTotalComputeSecond: number;
  readonly outputSha256: string;
  readonly bitExactParity: boolean;
}

export interface PairedTrialSelectedArm {
  readonly strategyId: string;
  readonly verifiedOutcomes: number;
  readonly executionWallMs: number;
  readonly oracleVerificationWallMs: number;
  readonly durableStoreIoWallMs: number;
  readonly controlSelectionOverheadMs: number;
  readonly coordinationOverheadMs: number;
  readonly totalComputeCostMs: number;
  readonly netOutcomesPerTotalComputeSecond: number;
  readonly outputSha256: string;
  readonly bitExactParity: boolean;
}

export interface PairedNetImprovementTrial {
  readonly trialIndex: number;
  readonly seed: number;
  readonly workloadFamily: CpuFamilyId;
  readonly workloadSize: number;
  readonly repeats: number;
  readonly inputSha256: string;
  readonly baselineArm: PairedTrialBaselineArm;
  readonly selectedArm: PairedTrialSelectedArm;
  readonly outputsMatchBitExact: boolean;
  readonly bitExactParity: boolean;
  readonly grossImprovementRatio: number;
  readonly netImprovementRatio: number;
  readonly netImprovementAchieved: boolean;
  readonly m202EpochAfterTrial: number;
  readonly m202DecisionDigest: string;
}

export interface RepeatableNetImprovementProof {
  readonly proofContract: typeof REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT;
  readonly executionSubstrate: "CPU_LIVE";
  readonly verifier: "m172-independent-reference-oracle";
  readonly workloadFamily: CpuFamilyId;
  readonly workloadSize: number;
  readonly repeatsPerTrial: number;
  readonly baselineStrategyId: string;
  readonly selectedStrategyId: string;
  readonly trialCount: number;
  readonly trialsPassingParity: number;
  readonly trialsWithNetImprovement: number;
  readonly minNetImprovementRatio: number;
  readonly medianNetImprovementRatio: number;
  readonly maxNetImprovementRatio: number;
  readonly medianBaselineNetOutPerSec: number;
  readonly medianSelectedNetOutPerSec: number;
  readonly repeatableNetImprovementVerified: boolean;
  readonly trials: readonly PairedNetImprovementTrial[];
  readonly honestNote: string;
}

export interface RepeatableNetImprovementBenchmarkInput {
  readonly tenantId: string;
  readonly instanceId?: string;
  readonly workloadFamily?: CpuFamilyId;
  readonly workloadSize?: number;
  readonly repeatsPerTrial?: number;
  readonly trials?: number;
  readonly seedBase?: number;
}

export interface HorizontalGovernanceRunInput {
  readonly tenantId: string;
  readonly instanceId?: string;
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

export interface HorizontalGovernanceEnvelopePayload {
  readonly contract: typeof HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT;
  readonly schema: typeof HORIZONTAL_TELEMETRY_GOVERNANCE_SCHEMA;
  readonly envelopeId: string;
  readonly issuedAtIso: string;
  readonly tenantId: string;
  readonly vertical: CommercialVertical;
  readonly envelopeSequence: number;
  readonly prevEnvelopeDigest: string;
  readonly envelopeDigest: string;
  readonly workspaceACertificateId: string;
  readonly workspaceACertificateSha256: string;
  readonly commercialArchitecture: CommercialArchitectureManifest;
  readonly observability: GovernanceObservabilitySection;
  readonly reproducibility: GovernanceReproducibilitySection;
  readonly auditability: GovernanceAuditabilitySection;
  readonly repeatableNetImprovementProof: RepeatableNetImprovementProof | null;
  readonly adjacentReuseContract: AdjacentReuseContract;
  readonly virtualSiliconAnnex: RecursiveControlVirtualSiliconAnnex | null;
  readonly workbenchNetworkScope: typeof WORKBENCH_NETWORK_SCOPE_MANIFEST;
  readonly acquisitionGate: typeof PREDICTIVE_CONTROL_ACQUISITION_GATE;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly scopeLimits: HorizontalGovernanceScopeLimits;
}

export interface HorizontalGovernanceEnvelope extends HorizontalGovernanceEnvelopePayload {
  readonly payloadSha256: string;
  readonly signatureHmacSha256: string;
}

export interface HorizontalGovernanceVerificationResult {
  readonly valid: boolean;
  readonly payloadSha256Valid: boolean;
  readonly signatureValid: boolean;
  readonly envelopeDigestValid: boolean;
  readonly costAccountingValid: boolean;
  readonly horizontalInvariantsValid: boolean;
  readonly adjacentReuseValid: boolean;
  readonly virtualSiliconBoundaryValid: boolean;
  readonly repeatableNetImprovementValid: boolean;
  readonly reasons: readonly string[];
}

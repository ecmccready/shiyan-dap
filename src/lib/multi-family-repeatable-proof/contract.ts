/**
 * M209 - Multi-Family Repeatable Proof & Pilot Conversion Readiness Contract
 * Contract: aethel.multi-family-repeatable-proof/1
 *
 * Expands paired CPU_LIVE repeatable net compute improvement proof across
 * multiple real M172 workload families with 100% 6-component full-cost
 * accounting, honest per-family fail-closed baseline retention whenever
 * full-cost amortization is not met, durable Workspace A loopback via M202,
 * optional SIMULATION_ONLY Virtual Silicon multiscale annex (Proof/Acceptance
 * only), and a deterministic 7-point Pilot-to-Paid Conversion Readiness Gate.
 *
 * Additive only; zero edits to frozen/sealed paths; zero unapproved billing
 * or outbound mutations.
 */
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import { DURABLE_FEEDBACK_DECISIONS_CONTRACT } from "../durable-feedback-decisions";
import { outcomesPerComputeSecond } from "../workspace-a-predictive-control/contract";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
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
} from "../commercial-launch-consolidation/contract";

export {
  ACQUISITION_GATE_LOCKED_LABEL,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
  CONTROL_WORKLOAD_CATALOG,
  CORE_VALUE_METRIC,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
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
  outcomesPerComputeSecond,
  round3,
  round6,
  timingSafeHexEqual,
};

export const MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT =
  "aethel.multi-family-repeatable-proof/1" as const;

export const MULTI_FAMILY_PILOT_BUNDLE_SCHEMA =
  "aethel.multi-family-pilot-proof-bundle/1" as const;

export const BUNDLE_GENESIS_DIGEST = "GENESIS" as const;

export const DEFAULT_MULTI_FAMILY_PORTFOLIO: readonly CpuFamilyId[] = Object.freeze([
  "int-sort",
  "int-matmul",
  "int-gram",
]);

export const ALL_SUPPORTED_CPU_LIVE_FAMILIES: readonly CpuFamilyId[] = Object.freeze([
  "int-sort",
  "int-matmul",
  "int-gram",
  "modp-convolution",
  "modp-poly-square",
]);

export const MIN_PORTFOLIO_FAMILIES = 3 as const;
export const MAX_PORTFOLIO_FAMILIES = 5 as const;
export const DEFAULT_TRIALS_PER_FAMILY = 3 as const;
export const MIN_TRIALS_PER_FAMILY = 3 as const;
export const MAX_TRIALS_PER_FAMILY = 9 as const;

export interface FamilyBenchmarkSpec {
  readonly familyId: CpuFamilyId;
  readonly defaultSize: number;
  readonly defaultRepeats: number;
  readonly label: string;
}

export const MULTI_FAMILY_BENCHMARK_SPECS: Readonly<Record<CpuFamilyId, FamilyBenchmarkSpec>> =
  deepFreeze({
    "int-sort": {
      familyId: "int-sort",
      defaultSize: 2048,
      defaultRepeats: 6,
      label: "Deterministic Integer Sort (CPU_LIVE)",
    },
    "int-matmul": {
      familyId: "int-matmul",
      defaultSize: 28,
      defaultRepeats: 4,
      label: "Integer Matrix Multiply (CPU_LIVE)",
    },
    "int-gram": {
      familyId: "int-gram",
      defaultSize: 28,
      defaultRepeats: 4,
      label: "Integer Gram Matrix (CPU_LIVE)",
    },
    "modp-convolution": {
      familyId: "modp-convolution",
      defaultSize: 192,
      defaultRepeats: 4,
      label: "Modular Prime Convolution (CPU_LIVE)",
    },
    "modp-poly-square": {
      familyId: "modp-poly-square",
      defaultSize: 192,
      defaultRepeats: 4,
      label: "Modular Prime Polynomial Square (CPU_LIVE)",
    },
  });

export type FamilyNetImprovementVerdict =
  | "NET_IMPROVEMENT_VERIFIED"
  | "BASELINE_RETAINED_FAIL_CLOSED"
  | "PARITY_BLOCKED";

export type FamilyExecutionMode = "OPTIMIZED_CANDIDATE" | "BASELINE_SAFE_FALLBACK";

export type PilotConversionCheckId =
  | "COMPUTE_SILICON_VERTICAL_ISOLATED"
  | "MULTI_FAMILY_PARITY_100_PERCENT"
  | "REPEATABLE_NET_IMPROVEMENT_PROVEN"
  | "FAIL_CLOSED_FALLBACK_DISCIPLINE"
  | "FULL_COST_ACCOUNTING_VERIFIED"
  | "DURABLE_WORKSPACE_A_LOOPBACK"
  | "ZERO_UNAPPROVED_BILLING_OR_OUTBOUND";

export const PILOT_CONVERSION_CHECK_IDS: readonly PilotConversionCheckId[] = Object.freeze([
  "COMPUTE_SILICON_VERTICAL_ISOLATED",
  "MULTI_FAMILY_PARITY_100_PERCENT",
  "REPEATABLE_NET_IMPROVEMENT_PROVEN",
  "FAIL_CLOSED_FALLBACK_DISCIPLINE",
  "FULL_COST_ACCOUNTING_VERIFIED",
  "DURABLE_WORKSPACE_A_LOOPBACK",
  "ZERO_UNAPPROVED_BILLING_OR_OUTBOUND",
]);

export type PilotConversionReadinessStatus =
  | "READY_FOR_PILOT_CONVERSION_REVIEW"
  | "BLOCKED";

export interface FullCostSixComponentBreakdown {
  readonly workloadGenerationWallMs: number;
  readonly executionWallMs: number;
  readonly oracleVerificationWallMs: number;
  readonly durableStoreIoWallMs: number;
  readonly controlSelectionOverheadMs: number;
  readonly coordinationOverheadMs: number;
  readonly totalComputeCostMs: number;
  readonly componentSumMs: number;
  readonly exactAccountingVerified: boolean;
}

export interface MultiFamilyPairedTrial {
  readonly trialIndex: number;
  readonly seed: number;
  readonly workloadId: string;
  readonly inputSha256: string;
  readonly familyId: CpuFamilyId;
  readonly size: number;
  readonly repeats: number;
  readonly baselineStrategyId: string;
  readonly candidateStrategyId: string;
  readonly selectionSource: "PERSISTED_M202_PRIOR" | "WORKSPACE_A_CATALOG_PRIOR";
  readonly baselineOutputSha256: string;
  readonly candidateOutputSha256: string;
  readonly baselineOracleVerified: boolean;
  readonly candidateOracleVerified: boolean;
  readonly outputsMatchBitExact: boolean;
  readonly bitExactParity: boolean;
  readonly baselineWorkloadGenWallMs: number;
  readonly baselineExecutionWallMs: number;
  readonly baselineOracleWallMs: number;
  readonly baselineTotalComputeCostMs: number;
  readonly baselineNetOutcomesPerSec: number;
  readonly candidateCostBreakdown: FullCostSixComponentBreakdown;
  readonly candidateNetOutcomesPerSec: number;
  readonly netImprovementRatio: number;
  readonly m202Epoch: number;
  readonly m202FeedbackDigest: string;
  readonly m202DecisionDigest: string;
}

export interface FamilyRepeatableProofResult {
  readonly familyId: CpuFamilyId;
  readonly label: string;
  readonly executionSubstrate: "CPU_LIVE";
  readonly verifier: "m172-independent-reference-oracle";
  readonly size: number;
  readonly repeatsPerTrial: number;
  readonly trialCount: number;
  readonly baselineStrategyId: string;
  readonly candidateStrategyId: string;
  readonly trialsPassingParity: number;
  readonly allBitExactParity: boolean;
  readonly trialsWithNetImprovement: number;
  readonly minNetImprovementRatio: number;
  readonly medianNetImprovementRatio: number;
  readonly maxNetImprovementRatio: number;
  readonly medianBaselineNetOutcomesPerSec: number;
  readonly medianCandidateNetOutcomesPerSec: number;
  readonly medianFullCostMs: number;
  readonly allTrialsFullCostVerified: boolean;
  readonly familyVerdict: FamilyNetImprovementVerdict;
  readonly selectedExecutionMode: FamilyExecutionMode;
  readonly netRegretProtected: boolean;
  readonly honestVerdictNote: string;
  readonly trials: readonly MultiFamilyPairedTrial[];
}

export interface MultiFamilyPortfolioRollup {
  readonly evaluatedFamilyCount: number;
  readonly verifiedImprovedFamilyCount: number;
  readonly baselineRetainedFamilyCount: number;
  readonly parityBlockedFamilyCount: number;
  readonly totalPairedTrials: number;
  readonly totalTrialsPassingParity: number;
  readonly portfolioAllBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly verifiedImprovedFamilies: readonly CpuFamilyId[];
  readonly baselineRetainedFamilies: readonly CpuFamilyId[];
  readonly parityBlockedFamilies: readonly CpuFamilyId[];
  readonly bestVerifiedFamilyId: CpuFamilyId | null;
  readonly bestVerifiedMedianNetRatio: number;
  readonly repeatablePortfolioProofPassed: boolean;
}

export interface PilotConversionCheckItem {
  readonly id: PilotConversionCheckId;
  readonly passed: boolean;
  readonly evidence: string;
}

export interface PilotConversionReadinessGate {
  readonly conversionReadinessStatus: PilotConversionReadinessStatus;
  readonly passedCount: number;
  readonly totalCount: number;
  readonly checks: readonly PilotConversionCheckItem[];
  readonly billingMutationExecuted: false;
  readonly stripeWriteExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
}

export interface MultiFamilyVirtualSiliconAnnexEntry {
  readonly familyId: CpuFamilyId;
  readonly substrateStatus: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly hierarchyOrder: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly cellScore: number;
  readonly clusterScore: number;
  readonly globalScore: number;
  readonly scalingAdvantageRatio: number;
  readonly profileDigest: string;
}

export interface MultiFamilyVirtualSiliconAnnex {
  readonly included: true;
  readonly substrateStatus: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly allowedStages: typeof VIRTUAL_SILICON_ALLOWED_STAGES;
  readonly mixedIntoCpuLiveMetrics: false;
  readonly hierarchyOrder: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly entries: readonly MultiFamilyVirtualSiliconAnnexEntry[];
  readonly disclaimer: string;
}

export interface MultiFamilyDurableLoopbackSummary {
  readonly storeContract: typeof DURABLE_FEEDBACK_DECISIONS_CONTRACT;
  readonly instanceId: string;
  readonly priorEpoch: number;
  readonly currentEpoch: number;
  readonly priorDecisionHeadDigest: string;
  readonly latestFeedbackDigest: string;
  readonly latestDecisionDigest: string;
  readonly priorInstancesObserved: readonly string[];
  readonly coldRestartHydrated: boolean;
}

export interface MultiFamilyProofScopeLimits {
  readonly cpuLiveSoleExecutionSubstrate: true;
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly scp4dHardwareStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly billingMutationExecuted: false;
  readonly stripeWriteExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
  readonly zeroUndercounting: true;
}

export const MULTI_FAMILY_PROOF_SCOPE_LIMITS: MultiFamilyProofScopeLimits = deepFreeze({
  cpuLiveSoleExecutionSubstrate: true,
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  scp4dHardwareStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalBoardStatus: "needs real board",
  billingMutationExecuted: false,
  stripeWriteExecuted: false,
  outboundExecuted: false,
  humanApprovalExecuted: false,
  acquisitionGate: ACQUISITION_GATE_LOCKED_LABEL,
  zeroUndercounting: true,
});

export interface MultiFamilyPilotProofBundlePayload {
  readonly schema: typeof MULTI_FAMILY_PILOT_BUNDLE_SCHEMA;
  readonly contract: typeof MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly executionSubstrate: "CPU_LIVE";
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly bundleSequence: number;
  readonly prevBundleDigest: string;
  readonly issuedAt: string;
  readonly portfolio: MultiFamilyPortfolioRollup;
  readonly familyResults: readonly FamilyRepeatableProofResult[];
  readonly readinessGate: PilotConversionReadinessGate;
  readonly durableLoopback: MultiFamilyDurableLoopbackSummary;
  readonly virtualSiliconAnnex: MultiFamilyVirtualSiliconAnnex | null;
  readonly scopeLimits: MultiFamilyProofScopeLimits;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export interface MultiFamilyPilotProofBundle {
  readonly payload: MultiFamilyPilotProofBundlePayload;
  readonly payloadDigest: string;
  readonly signature: string;
  readonly prevBundleDigest: string;
}

export interface MultiFamilyBundleVerificationResult {
  readonly valid: boolean;
  readonly digestValid: boolean;
  readonly signatureValid: boolean;
  readonly chainFieldValid: boolean;
  readonly reasons: readonly string[];
}

export interface MultiFamilyRepeatableProofRunInput {
  readonly tenantId: string;
  readonly vertical?: string;
  readonly verticalId?: string;
  readonly instanceId?: string;
  readonly workloadFamilies?: readonly CpuFamilyId[];
  readonly trialsPerFamily?: number;
  readonly repeatsOverride?: number;
  readonly seedBase?: number;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly signingSecret: string;
}

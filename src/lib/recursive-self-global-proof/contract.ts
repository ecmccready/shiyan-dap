/**
 * M214 - Global Recursive self() Prediction, Advancement & Proof Engine Contract
 * Contract: aethel.recursive-self-global-proof/1
 *
 * Composes three real, verified pillars already on main into a multi-cycle
 * recursive self() advancement proof:
 *   Memory      - M213 Hugging Face archive root anchor (shiyan-dap/founder-z,
 *                 archiveRootDigest, read-only) + M211 anonymized verified
 *                 experience pool + M202 SQL durable ledger continuity.
 *   Model       - M210 CPU_LIVE predictive topology selection
 *                 (LINEAR_BASELINE_TOPOLOGY vs MIRROR_PREDICTIVE_LOCALITY_TOPOLOGY)
 *                 with endogenous mirror self() shadow calibration across
 *                 Compute/Silicon workload families (int-sort, int-matmul,
 *                 int-gram), 100% M172 bit-exact parity, 6-component full cost.
 *   Marketplace - M212 Reusable Design Network artifact publication and
 *                 cryptographic fork-lineage provenance (zero billing writes).
 *
 * Each recursive cycle predicts per-family net compute efficiency from prior
 * Memory + Model state, executes paired CPU_LIVE trials, and advances the
 * hash-chained recursive self() state (prevRecursiveSelfDigest ->
 * recursiveSelfDigest) anchored to archiveRootDigest and the Marketplace
 * design provenance digest. The signed RecursiveSelfGlobalCertificate is
 * tamper-evident (HMAC-SHA256) and verifiable offline.
 *
 * Additive only; zero edits to frozen/sealed paths; zero billing, outbound,
 * or Hugging Face write mutations.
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
  DESIGN_GENESIS_DIGEST,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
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
  type HfArchiveReference,
  type HfArchiveResolutionMode,
  type HfArchiveResolutionRequest,
  type TheoreticalVirtualSiliconTopologyAnnex,
} from "../hf-topological-anchor/contract";
import type { TopologyPredictionSource } from "../predictive-topology-value/contract";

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
  DESIGN_GENESIS_DIGEST,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HF_DATASET_REPO,
  HF_HUB_PROFILE_URL,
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
  HfArchiveReference,
  HfArchiveResolutionMode,
  HfArchiveResolutionRequest,
  TheoreticalVirtualSiliconTopologyAnnex,
  TopologyPredictionSource,
};

export const RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT =
  "aethel.recursive-self-global-proof/1" as const;

export const RECURSIVE_SELF_GLOBAL_CERTIFICATE_SCHEMA =
  "aethel.recursive-self-global.certificate/1" as const;

export const RECURSIVE_SELF_CYCLE_SCHEMA = "aethel.recursive-self-global.cycle/1" as const;

export const RECURSIVE_SELF_GENESIS_DIGEST = "0".repeat(64);

export const DEFAULT_RECURSIVE_CYCLES = 2 as const;
export const MIN_RECURSIVE_CYCLES = 2 as const;
export const MAX_RECURSIVE_CYCLES = 4 as const;

/** Memory prior blend: weight given to the M211 anonymized verified pool EMA. */
export const MEMORY_POOL_PRIOR_WEIGHT = 0.5 as const;

export type RecursivePredictionSource =
  | "COLD_START_MODEL_MIRROR_SELF"
  | "MEMORY_POOL_WARM_START"
  | "PRIOR_CYCLE_MODEL_CALIBRATED"
  | "MEMORY_AND_PRIOR_CYCLE_COMPOUNDED";

export type CalibrationTrajectoryStatus =
  | "IMPROVED_COLD_TO_WARM"
  | "BOUNDED_CONVERGED"
  | "BOUNDED_NOT_IMPROVED";

export interface RecursiveSelfFamilyPrediction {
  readonly familyId: CpuFamilyId;
  readonly recursivePredictionSource: RecursivePredictionSource;
  readonly modelPredictedNetRatio: number;
  readonly modelPredictionSource: TopologyPredictionSource;
  readonly memoryPoolPriorNetRatio: number | null;
  readonly priorCycleObservedNetRatio: number | null;
  readonly predictedNetImprovementRatio: number;
  readonly predictedTopology: CpuLiveTopologyId;
  readonly observedMedianNetImprovementRatio: number;
  readonly calibrationError: number;
  readonly coldModelCalibrationError: number;
}

export interface RecursiveSelfFamilyOutcome {
  readonly familyId: CpuFamilyId;
  readonly selectedTopology: CpuLiveTopologyId;
  readonly verdict: FamilyTopologyValueVerdict;
  readonly baselineMedianOutPerSec: number;
  readonly selectedMedianOutPerSec: number;
  readonly medianNetImprovementRatio: number;
  readonly baselineMedianFullCostMs: number;
  readonly selectedMedianFullCostMs: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly netRegretProtected: boolean;
}

export interface RecursiveSelfCycleSealFields {
  readonly schema: typeof RECURSIVE_SELF_CYCLE_SCHEMA;
  readonly runSeq: number;
  readonly cycleIndex: number;
  readonly globalCycleIndex: number;
  readonly instanceId: string;
  readonly prevRecursiveSelfDigest: string;
  readonly archiveRootDigest: string;
  readonly marketplaceDesignProvenanceDigest: string;
  readonly memoryPoolHeadDigest: string;
  readonly modelCpuLiveDossierDigest: string;
  readonly m202EpochBefore: number;
  readonly m202EpochAfter: number;
  readonly predictions: readonly RecursiveSelfFamilyPrediction[];
  readonly outcomes: readonly RecursiveSelfFamilyOutcome[];
  readonly meanCalibrationError: number;
  readonly meanColdModelCalibrationError: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly netRegretProtected: boolean;
}

export interface RecursiveSelfCycle extends RecursiveSelfCycleSealFields {
  readonly substrate: "CPU_LIVE";
  readonly totalPairedTrials: number;
  readonly totalTrialsPassingParity: number;
  readonly recursiveSelfDigest: string;
}

export interface RecursiveSelfMemoryPillar {
  readonly pillarKind: "MEMORY";
  readonly hfAnchorContract: typeof HF_TOPOLOGICAL_ANCHOR_CONTRACT;
  readonly hubProfileUrl: typeof HF_HUB_PROFILE_URL;
  readonly datasetRepo: typeof HF_DATASET_REPO;
  readonly datasetSha: string;
  readonly archiveRootDigest: string;
  readonly resolutionMode: HfArchiveResolutionMode;
  readonly archiveReadOnly: true;
  readonly experienceReuseContract: typeof VERIFIED_EXPERIENCE_REUSE_CONTRACT;
  readonly m211CertificateDigest: string;
  readonly m211ZeroTenantLeakagePassed: boolean;
  readonly anonymizedPoolEpoch: number;
  readonly anonymizedPoolHeadDigest: string;
  readonly anonymizedPoolFingerprints: number;
  readonly anonymizedPoolVerifiedSamples: number;
  readonly durableContract: typeof DURABLE_FEEDBACK_DECISIONS_CONTRACT;
  readonly m202PriorEpoch: number;
  readonly m202PersistedEpoch: number;
  readonly m202FeedbackHeadDigest: string;
  readonly m202DecisionHeadDigest: string;
  readonly priorRunCount: number;
  readonly priorRunCertificateDigests: readonly string[];
  readonly coldRestartHydrated: boolean;
  readonly lineageContinuous: boolean;
  readonly memoryPillarDigest: string;
}

export interface RecursiveSelfModelPillar {
  readonly pillarKind: "MODEL";
  readonly substrate: "CPU_LIVE";
  readonly selectorContract: typeof PREDICTIVE_TOPOLOGY_VALUE_CONTRACT;
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly evaluatedFamilies: readonly CpuFamilyId[];
  readonly cycleDossierDigests: readonly string[];
  readonly cycleCount: number;
  readonly totalPairedTrials: number;
  readonly totalTrialsPassingParity: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly finalCycleFamilyOutcomes: readonly RecursiveSelfFamilyOutcome[];
  readonly verifiedValueFamilies: readonly CpuFamilyId[];
  readonly baselineRetainedFamilies: readonly CpuFamilyId[];
  readonly intSortFinalMedianNetImprovementRatio: number | null;
  readonly endogenousMirrorSelfCalibrationDigest: string;
  readonly modelPillarDigest: string;
}

export interface RecursiveSelfMarketplacePillar {
  readonly pillarKind: "MARKETPLACE";
  readonly designNetworkContract: typeof COMPUTE_FOUNDRY_DESIGN_FLYWHEEL_CONTRACT;
  readonly licenseId: FlywheelDesignLicenseId;
  readonly licensePolicy: typeof VALID_DESIGN_LICENSES;
  readonly commercialReuseAllowed: boolean;
  readonly m212RecordDigest: string;
  readonly designId: string;
  readonly designDigest: string;
  readonly parentDesignDigest: string;
  readonly forkDepth: number;
  readonly lineageDigests: readonly string[];
  readonly lineageValid: boolean;
  readonly designProvenanceDigest: string;
  readonly billingMutationExecuted: false;
  readonly stripeWritesExecuted: false;
  readonly outboundExecuted: false;
  readonly marketplacePillarDigest: string;
}

export interface RecursiveSelfTriPillarBinding {
  readonly memoryPillarDigest: string;
  readonly modelPillarDigest: string;
  readonly marketplacePillarDigest: string;
  readonly triPillarDigest: string;
}

export interface RecursiveSelfCalibrationTrajectory {
  readonly coldStartMeanCalibrationError: number;
  readonly finalMeanCalibrationError: number;
  readonly calibrationErrorReduction: number;
  readonly perCycleMeanCalibrationError: readonly number[];
  readonly maxCycleMeanCalibrationError: number;
  readonly allErrorsFiniteAndNonNegative: boolean;
  readonly improvedFromColdToWarm: boolean;
  readonly bounded: boolean;
  readonly status: CalibrationTrajectoryStatus;
}

export interface RecursiveSelfChainSummary {
  readonly runSeq: number;
  readonly prevRunCertificateDigest: string;
  readonly runStartRecursiveSelfDigest: string;
  readonly finalRecursiveSelfDigest: string;
  readonly cycleCount: number;
  readonly cycleDigests: readonly string[];
  readonly chainContinuous: boolean;
  readonly advancedBeyondStart: boolean;
}

export interface RecursiveSelfVirtualSiliconAnnex {
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly claimScope: "MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM";
  readonly benchmarkClass: "NOT_A_PHYSICAL_CHIP_BENCHMARK";
  readonly hardwareReadiness: "NOT_ESTABLISHED";
  readonly mixedIntoCpuLiveMetrics: false;
  readonly hierarchyOrder: readonly ["CELL", "CLUSTER", "GLOBAL"];
  readonly physicalBoardStatus: "needs real board";
  readonly sourceAnnex: TheoreticalVirtualSiliconTopologyAnnex;
  readonly annexDigest: string;
}

export interface RecursiveSelfCommercialSafety {
  readonly billingMutationExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly huggingFaceWritesExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
}

export interface RecursiveSelfGlobalCertificatePayload {
  readonly schema: typeof RECURSIVE_SELF_GLOBAL_CERTIFICATE_SCHEMA;
  readonly contract: typeof RECURSIVE_SELF_GLOBAL_PROOF_CONTRACT;
  readonly certificateId: string;
  readonly tenantId: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly instanceId: string;
  readonly runSeq: number;
  readonly prevRunCertificateDigest: string;
  readonly issuedAt: string;
  readonly archiveReference: HfArchiveReference;
  readonly archiveRootDigest: string;
  readonly memoryPillar: RecursiveSelfMemoryPillar;
  readonly modelPillar: RecursiveSelfModelPillar;
  readonly marketplacePillar: RecursiveSelfMarketplacePillar;
  readonly triPillarBinding: RecursiveSelfTriPillarBinding;
  readonly cycles: readonly RecursiveSelfCycle[];
  readonly chainSummary: RecursiveSelfChainSummary;
  readonly calibrationTrajectory: RecursiveSelfCalibrationTrajectory;
  readonly netRegretProtectedAcrossCycles: boolean;
  readonly virtualSiliconAnnex: RecursiveSelfVirtualSiliconAnnex | null;
  readonly commercialSafety: RecursiveSelfCommercialSafety;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export interface RecursiveSelfGlobalCertificate {
  readonly payload: RecursiveSelfGlobalCertificatePayload;
  readonly payloadDigest: string;
  readonly signature: string;
}

export interface RecursiveSelfVerificationResult {
  readonly valid: boolean;
  readonly payloadDigestMatch: boolean;
  readonly signatureMatch: boolean;
  readonly archiveRootDigestMatch: boolean;
  readonly recursiveChainMatch: boolean;
  readonly triPillarMatch: boolean;
  readonly cpuLiveBindingValid: boolean;
  readonly annexIsolationValid: boolean;
  readonly truthBoundariesValid: boolean;
  readonly errors: readonly string[];
}

export const RECURSIVE_SELF_GLOBAL_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "CPU is the sole live customer execution substrate (CPU_LIVE); GPU/TPU NOT_AVAILABLE.",
  "The Hugging Face archive shiyan-dap/founder-z is referenced strictly read-only; zero writes to the Hub are performed.",
  "Every recursive cycle is verified bit-exactly by the independent M172 oracle with 6-component full-cost accounting; families that fail to amortize full cost retain LINEAR_BASELINE_TOPOLOGY fail-closed.",
  "Calibration trajectory is measured from real host CPU_LIVE outcomes and reported honestly as improved, bounded-converged, or bounded-not-improved.",
  "The optional Virtual Silicon annex is strictly SIMULATION_ONLY, evidenceOnly: true, MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM, NOT_A_PHYSICAL_CHIP_BENCHMARK, and never mixed into CPU_LIVE metrics.",
  "Physical board remains 'needs real board'; Physical chip is NOT_ESTABLISHED; 4D-SCP STUB_ONLY; Acquisition gate LOCKED (0 of 5).",
  "Zero unapproved billing mutations, zero Stripe writes, and zero outbound side effects are executed.",
]);

export function cycleSealFields(cycle: RecursiveSelfCycleSealFields): RecursiveSelfCycleSealFields {
  return {
    schema: cycle.schema,
    runSeq: cycle.runSeq,
    cycleIndex: cycle.cycleIndex,
    globalCycleIndex: cycle.globalCycleIndex,
    instanceId: cycle.instanceId,
    prevRecursiveSelfDigest: cycle.prevRecursiveSelfDigest,
    archiveRootDigest: cycle.archiveRootDigest,
    marketplaceDesignProvenanceDigest: cycle.marketplaceDesignProvenanceDigest,
    memoryPoolHeadDigest: cycle.memoryPoolHeadDigest,
    modelCpuLiveDossierDigest: cycle.modelCpuLiveDossierDigest,
    m202EpochBefore: cycle.m202EpochBefore,
    m202EpochAfter: cycle.m202EpochAfter,
    predictions: cycle.predictions,
    outcomes: cycle.outcomes,
    meanCalibrationError: cycle.meanCalibrationError,
    meanColdModelCalibrationError: cycle.meanColdModelCalibrationError,
    allBitExactParity: cycle.allBitExactParity,
    allTrialsFullCostVerified: cycle.allTrialsFullCostVerified,
    netRegretProtected: cycle.netRegretProtected,
  };
}

export function omitField(
  obj: Readonly<Record<string, unknown>>,
  key: string
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(obj)) {
    if (k !== key) out[k] = obj[k];
  }
  return out;
}

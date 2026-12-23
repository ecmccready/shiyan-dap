/**
 * M211 - Verified Experience Reuse & Cross-Tenant Anonymized Prior Compounding
 * Contract: aethel.verified-experience-reuse/1
 *
 * Composes M210 (Predictive Topology Selection & Verified Customer Value),
 * M202 (Durable Feedback & Decision-Making Ledger), and M172 (CPU_LIVE kernels
 * + independent bit-exact oracle) to extract strictly anonymized, parity-verified
 * structural priors into a durable shared pool and prove cold-start vs warm-start
 * compounding on real host CPU_LIVE with zero cross-tenant data leakage.
 *
 * Optional multiscale Virtual Silicon annex (CELL -> CLUSTER -> GLOBAL) is
 * strictly SIMULATION_ONLY, evidenceOnly: true, MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM,
 * never mixed into CPU_LIVE metrics, and allowed only in Proof/Acceptance surfaces.
 *
 * Additive only; zero edits to frozen/sealed paths; zero unapproved billing
 * or outbound mutations.
 */
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
  CORE_VALUE_METRIC,
  CPU_LIVE_TOPOLOGY_CANDIDATES,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_TRIALS_PER_FAMILY,
  DOSSIER_GENESIS_DIGEST,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MAX_PORTFOLIO_FAMILIES,
  MAX_TRIALS_PER_FAMILY,
  MIN_PORTFOLIO_FAMILIES,
  MIN_TRIALS_PER_FAMILY,
  MULTISCALE_HIERARCHY_ORDER,
  MULTI_FAMILY_BENCHMARK_SPECS,
  MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT,
  PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  RECURSIVE_CONTROL_8AXIS_CONTRACT,
  REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  THEORETICAL_ANNEX_ALLOWED_SURFACES,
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
  type CpuLiveTopologyId,
  type FamilyTopologyValueResult,
  type FamilyTopologyValueVerdict,
  type TheoreticalVirtualSiliconTopologyAnnex,
  type TopologyFullCostBreakdown,
} from "../predictive-topology-value/contract";

export {
  ACQUISITION_GATE_LOCKED_LABEL,
  ALL_SUPPORTED_CPU_LIVE_FAMILIES,
  BOUNDARY_STRIP,
  COMMERCIAL_ARCHITECTURE_MANIFEST,
  COMMERCIAL_LAUNCH_CONSOLIDATION_CONTRACT,
  CORE_VALUE_METRIC,
  CPU_LIVE_TOPOLOGY_CANDIDATES,
  DEFAULT_MULTI_FAMILY_PORTFOLIO,
  DEFAULT_TRIALS_PER_FAMILY,
  DOSSIER_GENESIS_DIGEST,
  DURABLE_FEEDBACK_DECISIONS_CONTRACT,
  FRONT_DOOR_VERTICAL,
  HONEST_BOUNDARIES,
  HORIZONTAL_TELEMETRY_GOVERNANCE_CONTRACT,
  MAX_PORTFOLIO_FAMILIES,
  MAX_TRIALS_PER_FAMILY,
  MIN_PORTFOLIO_FAMILIES,
  MIN_TRIALS_PER_FAMILY,
  MULTISCALE_HIERARCHY_ORDER,
  MULTI_FAMILY_BENCHMARK_SPECS,
  MULTI_FAMILY_REPEATABLE_PROOF_CONTRACT,
  PHYSICAL_AI_ROBOTICS_ADJACENT_REUSE_CONTRACT,
  PREDICTIVE_CONTROL_ACQUISITION_GATE,
  PREDICTIVE_TOPOLOGY_VALUE_CONTRACT,
  RECURSIVE_CONTROL_8AXIS_CONTRACT,
  REPEATABLE_NET_IMPROVEMENT_PROOF_CONTRACT,
  THEORETICAL_ANNEX_ALLOWED_SURFACES,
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
  type CpuLiveTopologyId,
  type FamilyTopologyValueResult,
  type FamilyTopologyValueVerdict,
  type TheoreticalVirtualSiliconTopologyAnnex,
  type TopologyFullCostBreakdown,
};

export const VERIFIED_EXPERIENCE_REUSE_CONTRACT =
  "aethel.verified-experience-reuse/1" as const;

export const VERIFIED_EXPERIENCE_REUSE_CERTIFICATE_SCHEMA =
  "aethel.verified-experience-reuse-certificate/1" as const;

export const ANONYMIZED_VERIFIED_POOL_PARTITION_KEY =
  "__aethel_anonymized_verified_pool__" as const;

export const POOL_GENESIS_DIGEST =
  "0000000000000000000000000000000000000000000000000000000000000211" as const;

export const CERTIFICATE_GENESIS_DIGEST = "GENESIS" as const;

export const DEFAULT_POOL_EMA_ALPHA = 0.5 as const;

export type ExperienceReuseMode =
  | "CONTRIBUTE_AND_EXTRACT"
  | "WARM_START_EVALUATION";

export type SizeBucket =
  | "XS_LE_512"
  | "S_513_TO_2048"
  | "M_2049_TO_8192"
  | "L_8193_PLUS";

export type ArithmeticIntensityBucket =
  | "AI_MEMORY_BOUND"
  | "AI_BALANCED"
  | "AI_COMPUTE_DENSE";

export interface FullCostBreakdownRatio {
  readonly workloadGenerationShare: number;
  readonly executionShare: number;
  readonly oracleVerificationShare: number;
  readonly durableStoreIoShare: number;
  readonly topologySelectionShare: number;
  readonly coordinationShare: number;
  readonly totalShareSum: number;
}

/**
 * Strictly anonymized verified-experience entry. Contains zero tenant IDs,
 * zero raw seeds, zero raw workload IDs, zero input hashes, and zero secrets.
 */
export interface AnonymizedExperienceFingerprint {
  readonly fingerprintId: string;
  readonly workloadFamily: CpuFamilyId;
  readonly sizeBucket: SizeBucket;
  readonly arithmeticIntensityBucket: ArithmeticIntensityBucket;
  readonly winningTopologyId: CpuLiveTopologyId;
  readonly observedNetImprovementRatio: number;
  readonly fullCostBreakdownRatio: FullCostBreakdownRatio;
  readonly sampleCount: number;
  readonly emaNetImprovementRatio: number;
  readonly prevPoolEntryDigest: string;
  readonly poolEntryDigest: string;
}

export interface AnonymizedExperiencePoolSnapshot {
  readonly partitionKey: typeof ANONYMIZED_VERIFIED_POOL_PARTITION_KEY;
  readonly poolEpoch: number;
  readonly poolHeadDigest: string;
  readonly totalFingerprints: number;
  readonly totalVerifiedSamples: number;
  readonly fingerprints: readonly AnonymizedExperienceFingerprint[];
}

export interface ZeroTenantLeakageReport {
  readonly passed: boolean;
  readonly inspectedTokenCount: number;
  readonly leakedTokensFound: readonly string[];
  readonly serializedPoolBytes: number;
  readonly poolPartitionKey: typeof ANONYMIZED_VERIFIED_POOL_PARTITION_KEY;
}

export interface FamilyWarmVsColdComparison {
  readonly familyId: CpuFamilyId;
  readonly sizeBucket: SizeBucket;
  readonly arithmeticIntensityBucket: ArithmeticIntensityBucket;
  readonly fingerprintId: string;
  readonly poolPriorHydrated: boolean;
  readonly poolSampleCount: number;
  readonly poolEmaNetImprovementRatio: number | null;
  readonly coldStartPredictedRatio: number;
  readonly coldStartPredictedTopology: CpuLiveTopologyId;
  readonly warmStartPredictedRatio: number;
  readonly warmStartPredictedTopology: CpuLiveTopologyId;
  readonly observedMedianNetImprovementRatio: number;
  readonly coldStartCalibError: number;
  readonly warmStartCalibError: number;
  readonly calibrationErrorReduction: number;
  readonly baselineMedianOutPerSec: number;
  readonly selectedMedianOutPerSec: number;
  readonly baselineMedianFullCostMs: number;
  readonly selectedMedianFullCostMs: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly selectedTopology: CpuLiveTopologyId;
  readonly verdict: FamilyTopologyValueVerdict;
  readonly netRegretProtected: boolean;
}

export interface WarmStartCompoundingSummary {
  readonly mode: ExperienceReuseMode;
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly evaluatedFamilyCount: number;
  readonly familiesHydratedFromPool: number;
  readonly verifiedValueFamilyCount: number;
  readonly baselineRetainedFamilyCount: number;
  readonly parityBlockedFamilyCount: number;
  readonly allBitExactParity: boolean;
  readonly allTrialsFullCostVerified: boolean;
  readonly coldStartMeanCalibError: number;
  readonly warmStartMeanCalibError: number;
  readonly calibrationErrorReduction: number;
  readonly warmStartBenefitVerified: boolean;
  readonly repeatableNetImprovementVerified: boolean;
  readonly netRegretProtected: boolean;
  readonly familyComparisons: readonly FamilyWarmVsColdComparison[];
}

export interface ExperienceReuseDurableContinuity {
  readonly durableContract: typeof DURABLE_FEEDBACK_DECISIONS_CONTRACT;
  readonly tenantId: string;
  readonly tenantPriorEpoch: number;
  readonly tenantNewEpoch: number;
  readonly tenantFeedbackHeadDigest: string;
  readonly tenantDecisionHeadDigest: string;
  readonly poolPartitionKey: typeof ANONYMIZED_VERIFIED_POOL_PARTITION_KEY;
  readonly poolPriorEpoch: number;
  readonly poolNewEpoch: number;
  readonly poolHeadDigest: string;
  readonly instanceId: string;
}

export interface VerifiedExperienceReuseCertificatePayload {
  readonly schema: typeof VERIFIED_EXPERIENCE_REUSE_CERTIFICATE_SCHEMA;
  readonly contract: typeof VERIFIED_EXPERIENCE_REUSE_CONTRACT;
  readonly certificateId: string;
  readonly prevCertificateDigest: string;
  readonly issuedAt: string;
  readonly verticalId: typeof FRONT_DOOR_VERTICAL;
  readonly substrate: "CPU_LIVE";
  readonly tenantId: string;
  readonly mode: ExperienceReuseMode;
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly extractedFingerprints: readonly AnonymizedExperienceFingerprint[];
  readonly poolSnapshot: AnonymizedExperiencePoolSnapshot;
  readonly zeroLeakageReport: ZeroTenantLeakageReport;
  readonly compoundingSummary: WarmStartCompoundingSummary;
  readonly durableContinuity: ExperienceReuseDurableContinuity;
  readonly theoreticalVirtualSiliconAnnex: TheoreticalVirtualSiliconTopologyAnnex | null;
  readonly billingMutationExecuted: false;
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
  readonly acquisitionGate: typeof ACQUISITION_GATE_LOCKED_LABEL;
  readonly honestBoundaries: typeof HONEST_BOUNDARIES;
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
}

export interface VerifiedExperienceReuseCertificate {
  readonly payload: VerifiedExperienceReuseCertificatePayload;
  readonly payloadDigest: string;
  readonly signature: string;
}

export interface CertificateVerificationResult {
  readonly valid: boolean;
  readonly reasons: readonly string[];
  readonly recomputedPayloadDigest: string;
  readonly signatureValid: boolean;
}

export interface UnverifiedExperienceCandidate {
  readonly familyId: CpuFamilyId;
  readonly workloadSize: number;
  readonly allBitExactParity: boolean;
  readonly observedNetImprovementRatio: number;
  readonly winningTopologyId: CpuLiveTopologyId;
  readonly fullCostBreakdownRatio: FullCostBreakdownRatio;
}

export interface VerifiedExperienceReuseRunInput {
  readonly tenantId: string;
  readonly verticalId: string;
  readonly mode?: ExperienceReuseMode;
  readonly families?: readonly CpuFamilyId[];
  readonly trialsPerFamily?: number;
  readonly repeatsOverride?: number;
  readonly seedBase?: number;
  readonly includeTheoreticalVirtualSiliconAnnex?: boolean;
  readonly sensitiveTokensToGuard?: readonly string[];
  readonly signingSecret: string;
}

export const VERIFIED_EXPERIENCE_REUSE_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "CPU is the sole live customer execution substrate (CPU_LIVE); GPU/TPU NOT_AVAILABLE.",
  "Only M172 bit-exact parity-verified runs may enter the anonymized experience pool; unverified or parity-failed runs are rejected fail-closed.",
  "Anonymized pool entries store structural buckets and aggregate ratios only; zero tenant IDs, raw seeds, payloads, tokens, or secrets are stored.",
  "Cross-tenant raw partition reads fail closed with 403; tenants only share anonymized verified priors.",
  "Warm-start benefit is measured honestly against real host CPU_LIVE outcomes and never fabricated; unamortized families retain LINEAR_BASELINE_TOPOLOGY fail-closed.",
  "Optional Virtual Silicon annex (CELL -> CLUSTER -> GLOBAL) is strictly SIMULATION_ONLY, evidenceOnly: true, MATHEMATICAL_MODEL_NOT_PHYSICAL_CLAIM, and isolated to Proof/Acceptance.",
  "Zero billing mutations, zero outbound executions, zero human-approval bypasses; Acquisition gate remains LOCKED (0 of 5).",
  "Physical board remains 'needs real board'; physical chip remains NOT_ESTABLISHED.",
]);

export function classifySizeBucket(workloadSize: number): SizeBucket {
  if (workloadSize <= 512) return "XS_LE_512";
  if (workloadSize <= 2048) return "S_513_TO_2048";
  if (workloadSize <= 8192) return "M_2049_TO_8192";
  return "L_8193_PLUS";
}

export function classifyArithmeticIntensityBucket(
  opsPerByte: number
): ArithmeticIntensityBucket {
  if (opsPerByte < 1.0) return "AI_MEMORY_BOUND";
  if (opsPerByte < 8.0) return "AI_BALANCED";
  return "AI_COMPUTE_DENSE";
}

export function computeFingerprintId(
  workloadFamily: CpuFamilyId,
  sizeBucket: SizeBucket,
  arithmeticIntensityBucket: ArithmeticIntensityBucket
): string {
  return digestOf({
    schema: "aethel.m211.structural-fingerprint-key/1",
    workloadFamily,
    sizeBucket,
    arithmeticIntensityBucket,
  });
}

export function computeFullCostBreakdownRatio(
  breakdown: TopologyFullCostBreakdown
): FullCostBreakdownRatio {
  const denom = breakdown.totalComputeCostMs > 0 ? breakdown.totalComputeCostMs : 1;
  const workloadGenerationShare = round6(breakdown.workloadGenerationWallMs / denom);
  const executionShare = round6(breakdown.executionWallMs / denom);
  const oracleVerificationShare = round6(breakdown.oracleVerificationWallMs / denom);
  const durableStoreIoShare = round6(breakdown.durableStoreIoWallMs / denom);
  const topologySelectionShare = round6(breakdown.topologySelectionOverheadMs / denom);
  const coordinationShare = round6(breakdown.coordinationOverheadMs / denom);
  const totalShareSum = round6(
    workloadGenerationShare +
      executionShare +
      oracleVerificationShare +
      durableStoreIoShare +
      topologySelectionShare +
      coordinationShare
  );
  return {
    workloadGenerationShare,
    executionShare,
    oracleVerificationShare,
    durableStoreIoShare,
    topologySelectionShare,
    coordinationShare,
    totalShareSum,
  };
}

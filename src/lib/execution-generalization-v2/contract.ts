/**
 * aethel.generalization-v2/1 — Cross-Family Generalization v2 contract, schema, and boundaries (M175).
 *
 * Pure TypeScript contract defining:
 *   - Disjoint training vs held-out CPU workload families and unseen shape enforcement.
 *   - Structural feature descriptors for zero-shot cross-family strategy transfer.
 *   - Sealed CrossFamilyTransferModel (frozen during held-out evaluation).
 *   - Independent reference oracle verification verdicts.
 *   - Real measured host CPU cost calibration (strictly separated from deterministic certification hash).
 *   - Strict substrate boundary enforcement (CPU_LIVE vs VIRTUAL_RESEARCH_SIMULATION_ONLY).
 */
import {
  CORE_COMMERCIAL_METRIC,
  HARDWARE_BOUNDARY,
  deepFreeze,
  hashOf,
  type HardwareBoundary,
  type ProviderClass,
} from "../execution-protocol/contract";

export const GENERALIZATION_V2_SCHEMA = "aethel.generalization-v2/1" as const;
export const TRANSFER_MODEL_SCHEMA = "aethel.cross-family-transfer-model/1" as const;
export const GENERALIZATION_V2_METRIC = CORE_COMMERCIAL_METRIC;

export const GENERALIZATION_V2_BOUNDARY_STRIP =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export type SplitRole = "TRAIN" | "HELD_OUT";

export type DensityClass = "sparse" | "medium" | "dense" | "relational";

export type CouplingStructure =
  | "linear_reduction"
  | "spatial_stencil"
  | "associative_key"
  | "graph_frontier";

export type WorkingSetScale = "small" | "medium" | "large";

export type StrategyArchetype =
  | "baseline_scalar_scan"
  | "sparse_compressed_index"
  | "cache_tiled_blocked"
  | "partitioned_streaming_chunk";

export const STRATEGY_ARCHETYPES: readonly StrategyArchetype[] = Object.freeze([
  "baseline_scalar_scan",
  "sparse_compressed_index",
  "cache_tiled_blocked",
  "partitioned_streaming_chunk",
]);

export type TrainFamilyId =
  | "train-sparse-matvec"
  | "train-dense-stencil-1d"
  | "train-key-aggregate"
  | "train-sparse-reach-weights";

export type HeldOutFamilyId =
  | "heldout-banded-spmv"
  | "heldout-2d-separable-filter"
  | "heldout-multikey-window-join"
  | "heldout-dag-critical-path";

export type GeneralizationFamilyId = TrainFamilyId | HeldOutFamilyId;

export const TRAIN_FAMILY_IDS: readonly TrainFamilyId[] = Object.freeze([
  "train-sparse-matvec",
  "train-dense-stencil-1d",
  "train-key-aggregate",
  "train-sparse-reach-weights",
]);

export const HELD_OUT_FAMILY_IDS: readonly HeldOutFamilyId[] = Object.freeze([
  "heldout-banded-spmv",
  "heldout-2d-separable-filter",
  "heldout-multikey-window-join",
  "heldout-dag-critical-path",
]);

export interface WorkloadStructuralSignature {
  readonly densityClass: DensityClass;
  readonly sparsityRatio: number;
  readonly localityScore: number;
  readonly couplingStructure: CouplingStructure;
  readonly workingSetScale: WorkingSetScale;
  readonly branchIrregularity: number;
  readonly workingSetBytes: number;
}

export interface WorkloadShapeDescriptor {
  readonly shapeTag: string;
  readonly primaryDimension: number;
  readonly secondaryDimension: number;
}

export interface TrainFamilySpec {
  readonly familyId: TrainFamilyId;
  readonly split: "TRAIN";
  readonly providerClass: "CPU_LIVE";
  readonly description: string;
  readonly shapes: readonly WorkloadShapeDescriptor[];
}

export interface HeldOutFamilySpec {
  readonly familyId: HeldOutFamilyId;
  readonly split: "HELD_OUT";
  readonly providerClass: "CPU_LIVE";
  readonly description: string;
  readonly shapes: readonly WorkloadShapeDescriptor[];
}

export interface WorkloadInstance {
  readonly instanceId: string;
  readonly familyId: GeneralizationFamilyId;
  readonly split: SplitRole;
  readonly providerClass: "CPU_LIVE";
  readonly shape: WorkloadShapeDescriptor;
  readonly determinismSeed: number;
  readonly structuralSignature: WorkloadStructuralSignature;
}

export interface StrategyExecutionOutcome {
  readonly strategy: StrategyArchetype;
  readonly output: Int32Array;
  readonly outputSha256: string;
  readonly verifiedUsefulOutcomes: number;
  readonly totalComputeCost: number;
  readonly outcomesPerComputeCost: number;
}

export interface StrategyPrototype {
  readonly strategy: StrategyArchetype;
  readonly sampleCount: number;
  readonly meanSparsityRatio: number;
  readonly meanLocalityScore: number;
  readonly meanBranchIrregularity: number;
  readonly couplingAffinities: Readonly<Record<CouplingStructure, number>>;
  readonly meanEfficiencyRatioVsBaseline: number;
}

export interface CrossFamilyTransferModel {
  readonly schema: typeof TRANSFER_MODEL_SCHEMA;
  readonly trainedOnFamilyIds: readonly TrainFamilyId[];
  readonly trainedOnShapeTags: readonly string[];
  readonly trainingInstanceCount: number;
  readonly fallbackStrategy: "baseline_scalar_scan";
  readonly minConfidenceThreshold: number;
  readonly prototypes: readonly StrategyPrototype[];
  readonly modelSha256: string;
}

export interface TransferSimilarityEntry {
  readonly strategy: StrategyArchetype;
  readonly similarityScore: number;
  readonly couplingAffinity: number;
  readonly efficiencyPrior: number;
  readonly combinedScore: number;
}

export interface TransferPrediction {
  readonly predictedStrategy: StrategyArchetype;
  readonly confidence: number;
  readonly usedFallback: boolean;
  readonly fallbackReason: string | null;
  readonly modelSha256: string;
  readonly decomposition: readonly TransferSimilarityEntry[];
}

export interface IndependentOracleVerdict {
  readonly instanceId: string;
  readonly familyId: GeneralizationFamilyId;
  readonly strategy: StrategyArchetype;
  readonly passed: boolean;
  readonly expectedOutputSha256: string;
  readonly actualOutputSha256: string;
  readonly elementCount: number;
  readonly mismatchCount: number;
  readonly oracleSource: "independent-reference-oracle/1";
}

export interface HeldOutEvaluationRecord {
  readonly instanceId: string;
  readonly familyId: HeldOutFamilyId;
  readonly shapeTag: string;
  readonly structuralSignature: WorkloadStructuralSignature;
  readonly prediction: TransferPrediction;
  readonly baselineStrategy: "baseline_scalar_scan";
  readonly zeroShotStrategy: StrategyArchetype;
  readonly oracleBestStrategy: StrategyArchetype;
  readonly baselineOutcomesPerCost: number;
  readonly zeroShotOutcomesPerCost: number;
  readonly oracleBestOutcomesPerCost: number;
  readonly baselineComputeCost: number;
  readonly zeroShotComputeCost: number;
  readonly oracleBestComputeCost: number;
  readonly improvementRatioVsBaseline: number;
  readonly regretVsOracleBest: number;
  readonly oracleVerdict: IndependentOracleVerdict;
  readonly allCandidateStrategiesVerified: boolean;
}

export interface HostCpuCalibrationRun {
  readonly instanceId: string;
  readonly familyId: HeldOutFamilyId;
  readonly strategy: StrategyArchetype;
  readonly role: "BASELINE" | "ZERO_SHOT";
  readonly measuredRepeats: number;
  readonly deterministicComputeCost: number;
  readonly verifiedUsefulOutcomes: number;
  readonly wallTimeMs: number;
  readonly cpuUserUs: number;
  readonly cpuSystemUs: number;
  readonly cpuTotalUs: number;
  readonly rssDeltaBytes: number;
  readonly verifiedOutcomesPerCpuMs: number;
  readonly usPerModelCostUnit: number;
}

export interface HostCpuCalibrationSummary {
  readonly measuredRuns: readonly HostCpuCalibrationRun[];
  readonly totalMeasuredWallMs: number;
  readonly totalMeasuredCpuUs: number;
  readonly medianUsPerModelCostUnit: number;
  readonly spearmanRankCorrelation: number;
  readonly pairwiseMonotonicConcordance: number;
  readonly baselineTotalWallMs: number;
  readonly zeroShotTotalWallMs: number;
  readonly baselineTotalCpuUs: number;
  readonly zeroShotTotalCpuUs: number;
  readonly realWallSpeedupRatio: number;
  readonly realCpuSpeedupRatio: number;
  readonly zeroShotBeatsOrMatchesBaselineCount: number;
  readonly totalHeldOutInstances: number;
  readonly hostRuntimeNote: string;
}

export interface CalibrationInvariantVerdict {
  readonly allTimingsPositive: boolean;
  readonly pairwiseConcordanceAtLeastFloor: boolean;
  readonly spearmanCorrelationAtLeastFloor: boolean;
  readonly zeroShotRealCpuAdvantageConfirmed: boolean;
  readonly zeroShotBeatsOrMatchesMajority: boolean;
  readonly passed: boolean;
}

export interface PersistenceAuditSummary {
  readonly cpuLiveReceiptCount: number;
  readonly virtualResearchReceiptCount: number;
  readonly cpuLiveLedgerSha256: string;
  readonly virtualResearchLedgerSha256: string;
  readonly policySha256BeforeRestart: string;
  readonly policySha256AfterRestart: string;
  readonly coldRestartExactMatch: boolean;
  readonly ledgersStrictlySeparated: boolean;
  readonly crossLedgerContaminationCount: number;
  readonly ledgerProviderClasses: readonly ProviderClass[];
}

export interface GuardAuditSummary {
  readonly oversizedWorkloadRejected: boolean;
  readonly oversizedRejectionCode: string | null;
  readonly tamperedTransferModelRejected: boolean;
  readonly tamperedModelFallbackReason: string | null;
  readonly virtualClaimedAsLiveRejected: boolean;
  readonly virtualRejectionCode: string | null;
}

export type GeneralizationGateId = "X1" | "X2" | "X3" | "X4" | "X5" | "X6" | "X7" | "X8";

export interface GeneralizationV2Gate {
  readonly id: GeneralizationGateId;
  readonly name: string;
  readonly passed: boolean;
  readonly summary: string;
}

export interface GeneralizationV2DeterministicPayload {
  readonly schema: typeof GENERALIZATION_V2_SCHEMA;
  readonly coreMetric: typeof GENERALIZATION_V2_METRIC;
  readonly boundaryStrip: typeof GENERALIZATION_V2_BOUNDARY_STRIP;
  readonly hardwareBoundary: HardwareBoundary;
  readonly trainFamilyIds: readonly TrainFamilyId[];
  readonly heldOutFamilyIds: readonly HeldOutFamilyId[];
  readonly disjointFamiliesVerified: boolean;
  readonly unseenShapesVerified: boolean;
  readonly transferModel: CrossFamilyTransferModel;
  readonly modelSha256FrozenAcrossHeldOut: boolean;
  readonly heldOutEvaluations: readonly HeldOutEvaluationRecord[];
  readonly meanImprovementRatioVsBaseline: number;
  readonly minImprovementRatioVsBaseline: number;
  readonly maxRegretVsOracleBest: number;
  readonly oracleBestHitCount: number;
  readonly independentOraclePassCount: number;
  readonly independentOracleTotalCount: number;
  readonly calibrationInvariants: CalibrationInvariantVerdict;
  readonly persistenceAudit: PersistenceAuditSummary;
  readonly guardAudit: GuardAuditSummary;
  readonly gates: readonly GeneralizationV2Gate[];
  readonly certified: boolean;
}

export interface GeneralizationV2Certification {
  readonly deterministicPayload: GeneralizationV2DeterministicPayload;
  readonly bundleSha256: string;
  readonly liveHostCalibrationTelemetry: HostCpuCalibrationSummary;
}

export function computeTransferModelSha256(
  model: Omit<CrossFamilyTransferModel, "modelSha256">,
): string {
  return hashOf({
    schema: model.schema,
    trainedOnFamilyIds: model.trainedOnFamilyIds,
    trainedOnShapeTags: model.trainedOnShapeTags,
    trainingInstanceCount: model.trainingInstanceCount,
    fallbackStrategy: model.fallbackStrategy,
    minConfidenceThreshold: model.minConfidenceThreshold,
    prototypes: model.prototypes,
  });
}

export function verifyTransferModelSeal(model: CrossFamilyTransferModel): boolean {
  const expected = computeTransferModelSha256({
    schema: model.schema,
    trainedOnFamilyIds: model.trainedOnFamilyIds,
    trainedOnShapeTags: model.trainedOnShapeTags,
    trainingInstanceCount: model.trainingInstanceCount,
    fallbackStrategy: model.fallbackStrategy,
    minConfidenceThreshold: model.minConfidenceThreshold,
    prototypes: model.prototypes,
  });
  return expected === model.modelSha256;
}

export function sealTransferModel(
  model: Omit<CrossFamilyTransferModel, "modelSha256">,
): CrossFamilyTransferModel {
  const modelSha256 = computeTransferModelSha256(model);
  return deepFreeze({ ...model, modelSha256 });
}

export { HARDWARE_BOUNDARY, deepFreeze, hashOf };

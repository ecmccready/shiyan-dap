/**
 * M203 - Workspace A Predictive Control Engine
 * (4D-SCP Regime Forecasting x Multiscale Optimization Bridge,
 *  Cross-Request Predictor Learning & Net-Costed Selection Benchmark)
 * Contract: aethel.workspace-a-predictive-control/1
 *
 * Explicitly operationalizes Workspace A as the Predictive Control Engine:
 * before each live CPU_LIVE execution cycle, Workspace A evaluates a 4-axis
 * software 4D-SCP regime vector bridged with M194 deterministic multiscale
 * coordination overhead profiles (CELL -> CLUSTER -> GLOBAL) and tenant-scoped
 * cross-request learned priors to select the execution mode and advisory scale
 * tier ahead of compute, with deterministic fail-closed fallback to verified
 * baseline CPU_LIVE execution whenever confidence, bit-exact M172 parity, or
 * realized regret budget drops.
 *
 * Every selection is benchmarked as a net-costed process:
 *   totalComputeCostMs = selectedExecutionWallMs + hindsightEvaluationWallMs + oracleVerificationWallMs + durableStoreIoWallMs + predictorSelectionOverheadMs + coordinationOverheadMs
 *   netVerifiedOutcomesPerTotalComputeSecond = verifiedOutcomes / (totalComputeCostMs / 1000)
 *
 * Strict truth boundaries:
 *   - CPU_LIVE is the sole live customer execution substrate.
 *   - GPU/TPU NOT_AVAILABLE.
 *   - Virtual Silicon is strictly SIMULATION_ONLY (evidenceOnly: true) in
 *     PROOF_EVIDENCE and ACCEPTANCE_REVIEW only (never gates CPU_LIVE).
 *   - 4D-SCP hardware remains STUB_ONLY (software regime forecasting only;
 *     zero imports from src/scp/**, hw/scp4d/**, src/acv/**, or reports/**).
 *   - Physical chip NOT_ESTABLISHED; Physical board remains "needs real board".
 *   - Acquisition gate LOCKED (0 of 5); outboundExecuted: false;
 *     humanApprovalExecuted: false.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { sha256Hex as isomorphicSha256Hex } from "../aethel-v1/sha256";
import type { CpuFamilyId } from "../autonomous-optimization-proof/contract";
import { VALID_CPU_FAMILIES, type CommercialVertical } from "../commercial-progression/contract";
import type {
  BottleneckClassification,
  ProofAcceptanceAnnex,
  ScaleTier,
} from "../multiscale-virtual-chip/contract";

export const PREDICTIVE_CONTROL_CONTRACT = "aethel.workspace-a-predictive-control/1" as const;
export const PREDICTIVE_CONTROL_SCHEMA = "aethel.workspace-a-predictive-control-certificate/1" as const;
export const PREDICTOR_PRIOR_STATE_SCHEMA = "aethel.workspace-a-predictor-prior-state/1" as const;
export const WORKSPACE_A_ROLE = "PREDICTIVE_CONTROL_ENGINE" as const;
export const CORE_VALUE_METRIC = "Verified useful outcomes / Total compute cost" as const;
export const FRONT_DOOR_VERTICAL: CommercialVertical = "COMPUTE_SILICON";
export const ACQUISITION_GATE_NOTE = "Acquisition gate LOCKED (0 of 5)" as const;

export const BOUNDARY_STRIP =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const CONTROL_VALID_FAMILIES: readonly CpuFamilyId[] = VALID_CPU_FAMILIES;
export const VIRTUAL_SILICON_ALLOWED_STAGES: readonly ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"] = Object.freeze([
  "PROOF_EVIDENCE",
  "ACCEPTANCE_REVIEW",
]);

export const MIN_CONTROL_CYCLES = 2 as const;
export const MAX_CONTROL_CYCLES = 5 as const;
export const DEFAULT_CONTROL_CYCLES = 3 as const;

export const MIN_REPEATS_PER_CYCLE = 2 as const;
export const MAX_REPEATS_PER_CYCLE = 8 as const;
export const DEFAULT_REPEATS_PER_CYCLE = 3 as const;

export const DEFAULT_MIN_CONFIDENCE_THRESHOLD = 0.65 as const;
export const DEFAULT_MAX_REGRET_BUDGET = 0.35 as const;

export interface ControlFamilyCatalogEntry {
  readonly familyId: CpuFamilyId;
  readonly label: string;
  readonly defaultSize: number;
  readonly substrate: "CPU_LIVE";
  readonly verifier: "m172-independent-reference-oracle";
}

export const CONTROL_WORKLOAD_CATALOG: readonly ControlFamilyCatalogEntry[] = Object.freeze([
  {
    familyId: "int-matmul",
    label: "Integer Matrix Multiply (CPU_LIVE)",
    defaultSize: 28,
    substrate: "CPU_LIVE",
    verifier: "m172-independent-reference-oracle",
  },
  {
    familyId: "int-gram",
    label: "Integer Gram Matrix (CPU_LIVE)",
    defaultSize: 28,
    substrate: "CPU_LIVE",
    verifier: "m172-independent-reference-oracle",
  },
  {
    familyId: "int-sort",
    label: "Deterministic Integer Sort (CPU_LIVE)",
    defaultSize: 2048,
    substrate: "CPU_LIVE",
    verifier: "m172-independent-reference-oracle",
  },
  {
    familyId: "modp-convolution",
    label: "Modular Prime Convolution (CPU_LIVE)",
    defaultSize: 192,
    substrate: "CPU_LIVE",
    verifier: "m172-independent-reference-oracle",
  },
  {
    familyId: "modp-poly-square",
    label: "Modular Prime Polynomial Square (CPU_LIVE)",
    defaultSize: 192,
    substrate: "CPU_LIVE",
    verifier: "m172-independent-reference-oracle",
  },
]);

export type WorkbenchScopeStatus =
  | "ACTIVE_FIRST_VERTICAL"
  | "SEPARATE_VERTICAL_SCOPE"
  | "EXTENSIBLE_WORKBENCH_NETWORK";

export interface WorkbenchNetworkScopeEntry {
  readonly scopeId: string;
  readonly vertical: string;
  readonly group: "TRIO" | "MEDICARE_INTELLIGENCE" | "EXTENSIBLE_WORKBENCH_NETWORK";
  readonly status: WorkbenchScopeStatus;
  readonly admittedOnFrontDoorRoute: boolean;
  readonly sharedWorkspaceAControlEngine: boolean;
  readonly note: string;
}

export const WORKBENCH_NETWORK_SCOPE_MANIFEST: readonly WorkbenchNetworkScopeEntry[] = Object.freeze([
  {
    scopeId: "wb-compute-silicon",
    vertical: "COMPUTE_SILICON",
    group: "TRIO",
    status: "ACTIVE_FIRST_VERTICAL",
    admittedOnFrontDoorRoute: true,
    sharedWorkspaceAControlEngine: true,
    note: "First commercial vertical owning the front page; executes live CPU_LIVE workloads with bit-exact M172 parity.",
  },
  {
    scopeId: "wb-physical-ai-robotics",
    vertical: "PHYSICAL_AI_ROBOTICS",
    group: "TRIO",
    status: "SEPARATE_VERTICAL_SCOPE",
    admittedOnFrontDoorRoute: false,
    sharedWorkspaceAControlEngine: true,
    note: "Separate Trio vertical; never mixed into Compute/Silicon front-door execution.",
  },
  {
    scopeId: "wb-telematics-governance",
    vertical: "TELEMATICS_GOVERNANCE",
    group: "TRIO",
    status: "SEPARATE_VERTICAL_SCOPE",
    admittedOnFrontDoorRoute: false,
    sharedWorkspaceAControlEngine: true,
    note: "Separate Trio vertical; isolated governance and telematics workbench scope.",
  },
  {
    scopeId: "wb-medicare-intelligence",
    vertical: "MEDICARE_INTELLIGENCE",
    group: "MEDICARE_INTELLIGENCE",
    status: "SEPARATE_VERTICAL_SCOPE",
    admittedOnFrontDoorRoute: false,
    sharedWorkspaceAControlEngine: true,
    note: "Separate Medicare Intelligence vertical; isolated workbench scope compounding through shared verification standards.",
  },
  {
    scopeId: "wb-m189-partner-network",
    vertical: "PARTNER_WORKBENCHES_M189",
    group: "EXTENSIBLE_WORKBENCH_NETWORK",
    status: "EXTENSIBLE_WORKBENCH_NETWORK",
    admittedOnFrontDoorRoute: false,
    sharedWorkspaceAControlEngine: true,
    note: "Extensible M189 partner workbench network compounding through Workspace A predictive control without violating vertical separation.",
  },
]);

export interface HonestBoundaries {
  readonly boundaryStrip: typeof BOUNDARY_STRIP;
  readonly liveCustomerExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSilicon: "SIMULATION_ONLY";
  readonly scp4d: "STUB_ONLY";
  readonly physicalChip: "NOT_ESTABLISHED";
  readonly physicalBoard: "needs real board";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly outboundExecuted: false;
  readonly humanApprovalExecuted: false;
}

export const HONEST_BOUNDARIES: HonestBoundaries = Object.freeze({
  boundaryStrip: BOUNDARY_STRIP,
  liveCustomerExecutionSubstrate: "CPU_LIVE",
  gpuTpu: "NOT_AVAILABLE",
  virtualSilicon: "SIMULATION_ONLY",
  scp4d: "STUB_ONLY",
  physicalChip: "NOT_ESTABLISHED",
  physicalBoard: "needs real board",
  acquisitionGate: "LOCKED (0 of 5)",
  outboundExecuted: false,
  humanApprovalExecuted: false,
});

export const PREDICTIVE_CONTROL_ACQUISITION_GATE = Object.freeze({
  status: "LOCKED" as const,
  establishedCount: 0 as const,
  requiredCount: 5 as const,
  note: ACQUISITION_GATE_NOTE,
});

export const PREDICTIVE_CONTROL_SCOPE_LIMITS: readonly string[] = Object.freeze([
  "Workspace A operates as the software Predictive Control Engine over real CPU_LIVE execution only.",
  "4D-SCP hardware remains STUB_ONLY; the 4-axis regime vector is software-side forecasting with zero imports from src/scp/**, hw/scp4d/**, src/acv/**, or reports/**.",
  "Multiscale Virtual Silicon (CELL -> CLUSTER -> GLOBAL) is strictly SIMULATION_ONLY (evidenceOnly: true) and never gates CPU_LIVE execution or claims physical silicon speedup.",
  "At default workload sizes, GLOBAL coordination overhead exceeds CLUSTER overhead in the deterministic M194 model and is reported honestly.",
  "Net-costed selection benchmarks explicitly include predictor selection and coordination overhead in totalComputeCostMs and report real measured CPU_LIVE numbers without claiming achieved customer savings.",
  "GPU/TPU are NOT_AVAILABLE; Physical chip is NOT_ESTABLISHED; Physical board remains \"needs real board\".",
  "No external emails, billing writes, invoices, or acquisition commitments are executed (outboundExecuted: false, humanApprovalExecuted: false).",
]);

// ---------------------------------------------------------------------------
// 4D-SCP Software Regime Vector & Multiscale Coordination Overhead
// ---------------------------------------------------------------------------

export interface MultiscaleCoordinationOverhead {
  readonly modelLabel: "SIMULATION_ONLY_MODEL";
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly cellOverheadRatio: number;
  readonly clusterOverheadRatio: number;
  readonly globalOverheadRatio: number;
  readonly clusterOverCellModeledFactor: number;
  readonly globalOverClusterModeledFactor: number;
  readonly globalExceedsClusterOverhead: boolean;
  readonly bottleneckByTier: Readonly<Record<ScaleTier, BottleneckClassification>>;
  readonly advisoryNote: string;
}

export interface Scp4dRegimeVector {
  readonly scpHardwareStatus: "STUB_ONLY";
  readonly regimeSource: "SOFTWARE_PREDICTIVE_FORECAST_ONLY";
  readonly workloadFamily: CpuFamilyId;
  readonly sparsityDensityScore: number;
  readonly temporalStabilityScore: number;
  readonly spatialLocalityScore: number;
  readonly multiscaleCoordinationOverhead: MultiscaleCoordinationOverhead;
}

export type ControlExecutionMode = "OPTIMIZED_CANDIDATE" | "BASELINE_SAFE_FALLBACK";

export type ControlFallbackReason =
  | "NONE"
  | "LOW_CONFIDENCE"
  | "PRIOR_PARITY_BREACH"
  | "REGRET_BUDGET_EXCEEDED";

// ---------------------------------------------------------------------------
// Cross-Request Predictor Learning State (Tenant-Scoped, Hash-Chained)
// ---------------------------------------------------------------------------

export interface FamilyPredictorPrior {
  readonly familyId: CpuFamilyId;
  readonly observations: number;
  readonly emaNetSelectedOutcomesPerSec: number;
  readonly emaNetBaselineOutcomesPerSec: number;
  readonly emaNetSelectionRatio: number;
  readonly emaRealizedNetRegret: number;
  readonly confidenceCalibrationBias: number;
  readonly preferredMode: ControlExecutionMode;
  readonly lastUpdatedRequestSequence: number;
}

export interface TenantPredictorPriorState {
  readonly schema: typeof PREDICTOR_PRIOR_STATE_SCHEMA;
  readonly tenantId: string;
  readonly requestSequence: number;
  readonly prevPriorStateDigest: string;
  readonly familyPriors: Readonly<Record<string, FamilyPredictorPrior>>;
  readonly priorStateDigest: string;
}

export interface PredictiveControlPriorStore {
  get(tenantId: string): TenantPredictorPriorState | null;
  set(tenantId: string, state: TenantPredictorPriorState): void;
  clear(tenantId?: string): void;
}

export interface FamilyLearningDelta {
  readonly familyId: CpuFamilyId;
  readonly priorObservations: number;
  readonly updatedObservations: number;
  readonly priorEmaNetSelectionRatio: number | null;
  readonly updatedEmaNetSelectionRatio: number;
  readonly priorConfidenceCalibrationBias: number;
  readonly updatedConfidenceCalibrationBias: number;
}

export interface DurableLearningStoreRecord {
  readonly backedBy: "M202_DURABLE_FEEDBACK_DECISION_STORE";
  readonly backendKind: "neon-postgres" | "in-memory-transactional-sql";
  readonly instanceId: string;
  readonly priorInstanceIds: readonly string[];
  readonly priorM202Epoch: number;
  readonly m202Epoch: number;
  readonly m202FeedbackDigest: string;
  readonly m202DecisionDigest: string;
  readonly survivedColdRestart: boolean;
}

export interface CrossRequestLearningRecord {
  readonly durableStoreBackedBy: "M202_DURABLE_FEEDBACK_DECISION_STORE";
  readonly priorRequestCount: number;
  readonly requestSequence: number;
  readonly loadedPriorStateDigest: string;
  readonly updatedPriorStateDigest: string;
  readonly priorsApplied: boolean;
  readonly learningDelta: readonly FamilyLearningDelta[];
  readonly tenantIsolationNote: string;
}

// ---------------------------------------------------------------------------
// Net-Costed Selection Process Benchmark
// ---------------------------------------------------------------------------

export interface CycleNetCostedMetrics {
  readonly selectedExecutionWallMs: number;
  readonly hindsightEvaluationWallMs: number;
  readonly oracleVerificationWallMs: number;
  readonly durableStoreIoWallMs: number;
  readonly predictorSelectionOverheadMs: number;
  readonly coordinationOverheadMs: number;
  readonly executionWallMs: number;
  readonly grossComputeCostMs: number;
  readonly actualCycleEndToEndWallMs: number;
  readonly totalComputeCostMs: number;
  readonly netSelectedOutcomesPerTotalComputeSecond: number;
  readonly netBaselineOutcomesPerTotalComputeSecond: number;
  readonly netCandidateOutcomesPerTotalComputeSecond: number;
  readonly netSelectionRatio: number;
  readonly netCostedAdvantage: number;
  readonly netRegret: number;
}

export interface NetCostedBenchmarkSummary {
  readonly totalSelectedExecutionWallMs: number;
  readonly totalHindsightEvaluationWallMs: number;
  readonly totalOracleVerificationWallMs: number;
  readonly totalDurableStoreReloadWallMs: number;
  readonly totalDurableStorePersistWallMs: number;
  readonly totalDurableStoreIoWallMs: number;
  readonly totalPredictorSelectionOverheadMs: number;
  readonly totalCoordinationOverheadMs: number;
  readonly totalGrossExecutionWallMs: number;
  readonly totalComputeCostMs: number;
  readonly overheadShareOfTotalCost: number;
  readonly netSelectedOutcomesPerTotalComputeSecond: number;
  readonly netBaselineOutcomesPerTotalComputeSecond: number;
  readonly netSelectionRatio: number;
  readonly netCostedAdvantage: number;
  readonly cumulativeNetRegret: number;
  readonly meanNetRegret: number;
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly note: string;
}

export interface PreCycleControlDecision {
  readonly selectedExecutionMode: ControlExecutionMode;
  readonly selectedStrategyId: string;
  readonly baselineStrategyId: string;
  readonly candidateStrategyId: string;
  readonly recommendedScaleTier: ScaleTier;
  readonly scaleTierAdvisoryLabel: "SIMULATION_ONLY_ADVISORY";
  readonly confidence: number;
  readonly priorConfidenceBiasApplied: number;
  readonly minConfidenceThreshold: number;
  readonly fallbackTriggered: boolean;
  readonly fallbackReason: ControlFallbackReason;
  readonly controlReason: string;
}

export interface CpuLiveStrategySample {
  readonly strategyId: string;
  readonly substrate: "CPU_LIVE";
  readonly repeats: number;
  readonly verifiedOutcomes: number;
  readonly totalComputeCostCpuMs: number;
  readonly medianCpuMs: number;
  readonly outcomesPerSec: number;
  readonly verifier: "m172-independent-reference-oracle";
  readonly bitExact: boolean;
  readonly digestMatch: boolean;
  readonly verified: boolean;
  readonly expectedSha256: string;
  readonly actualSha256: string;
}

export interface PredictiveControlCycleRecord {
  readonly cycleIndex: number;
  readonly seed: number;
  readonly workloadFamily: CpuFamilyId;
  readonly workloadSize: number;
  readonly inputSha256: string;
  readonly regimeVector: Scp4dRegimeVector;
  readonly decision: PreCycleControlDecision;
  readonly baselineSample: CpuLiveStrategySample;
  readonly candidateSample: CpuLiveStrategySample;
  readonly executedSample: CpuLiveStrategySample;
  readonly netCosted: CycleNetCostedMetrics;
  readonly hindsightBestStrategyId: string;
  readonly hindsightBestOutcomesPerSec: number;
  readonly realizedRegret: number;
  readonly cumulativeRealizedRegret: number;
  readonly observedEfficiencyRatioVsBaseline: number;
  readonly prevControlDigest: string;
  readonly controlDigest: string;
}

export interface PredictiveControlSummary {
  readonly totalCycles: number;
  readonly optimizedModeCycles: number;
  readonly safeFallbackCycles: number;
  readonly bitExactVerifiedCycles: number;
  readonly allCyclesBitExact: boolean;
  readonly totalVerifiedOutcomes: number;
  readonly totalBaselineComputeCostCpuMs: number;
  readonly totalExecutedComputeCostCpuMs: number;
  readonly baselineAggregateOutcomesPerSec: number;
  readonly executedAggregateOutcomesPerSec: number;
  readonly aggregateEfficiencyRatioVsBaseline: number;
  readonly cumulativeRealizedRegret: number;
  readonly meanRealizedRegret: number;
  readonly maxRealizedRegret: number;
  readonly regretBudgetExceeded: boolean;
  readonly coreValueMetric: typeof CORE_VALUE_METRIC;
  readonly netCostedBenchmark: NetCostedBenchmarkSummary;
  readonly dominantRecommendedScaleTier: ScaleTier;
  readonly finalControlDigest: string;
}

export interface PredictiveControlVirtualSiliconAnnex {
  readonly included: boolean;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly attachedOnlyIn: readonly ["PROOF_EVIDENCE", "ACCEPTANCE_REVIEW"];
  readonly gatesCpuLiveControlExecution: false;
  readonly boundCpuLiveControlDigest: string;
  readonly annex: ProofAcceptanceAnnex | null;
  readonly note: string;
}

export interface PredictiveControlRunInput {
  readonly tenantId: string;
  readonly vertical?: unknown;
  readonly workloadFamilies?: readonly unknown[];
  readonly cycles?: number;
  readonly repeatsPerCycle?: number;
  readonly seedBase?: number;
  readonly minConfidenceThreshold?: number;
  readonly maxRegretBudget?: number;
  readonly includeVirtualSiliconAnnex?: boolean;
  readonly signingSecret: string;
}

export interface ValidatedPredictiveControlInput {
  readonly tenantId: string;
  readonly vertical: "COMPUTE_SILICON";
  readonly workloadFamilies: readonly CpuFamilyId[];
  readonly cycles: number;
  readonly repeatsPerCycle: number;
  readonly seedBase: number;
  readonly minConfidenceThreshold: number;
  readonly maxRegretBudget: number;
  readonly includeVirtualSiliconAnnex: boolean;
  readonly signingSecret: string;
}

export interface PredictiveControlCertificatePayload {
  readonly schema: typeof PREDICTIVE_CONTROL_SCHEMA;
  readonly contract: typeof PREDICTIVE_CONTROL_CONTRACT;
  readonly workspaceARole: typeof WORKSPACE_A_ROLE;
  readonly certificateId: string;
  readonly issuedAtIso: string;
  readonly tenantId: string;
  readonly vertical: "COMPUTE_SILICON";
  readonly config: {
    readonly workloadFamilies: readonly CpuFamilyId[];
    readonly cycles: number;
    readonly repeatsPerCycle: number;
    readonly seedBase: number;
    readonly minConfidenceThreshold: number;
    readonly maxRegretBudget: number;
    readonly includeVirtualSiliconAnnex: boolean;
  };
  readonly workbenchNetworkScope: readonly WorkbenchNetworkScopeEntry[];
  readonly durableLearningStore: DurableLearningStoreRecord;
  readonly crossRequestLearning: CrossRequestLearningRecord;
  readonly cycles: readonly PredictiveControlCycleRecord[];
  readonly summary: PredictiveControlSummary;
  readonly virtualSiliconAnnex: PredictiveControlVirtualSiliconAnnex;
  readonly acquisitionGate: typeof PREDICTIVE_CONTROL_ACQUISITION_GATE;
  readonly honestBoundaries: HonestBoundaries;
  readonly honestScopeLimits: readonly string[];
}

export interface PredictiveControlCertificate extends PredictiveControlCertificatePayload {
  readonly payloadSha256: string;
  readonly signatureHmacSha256: string;
}

export interface ControlCertificateVerificationResult {
  readonly valid: boolean;
  readonly code:
    | "OK"
    | "MALFORMED_CERTIFICATE"
    | "CHAIN_INTEGRITY_MISMATCH"
    | "PAYLOAD_SHA256_MISMATCH"
    | "SIGNATURE_MISMATCH";
  readonly detail: string;
  readonly expectedPayloadSha256: string | null;
  readonly actualPayloadSha256: string | null;
}

// ---------------------------------------------------------------------------
// Deterministic canonical JSON, hashing, HMAC, and rounding helpers
// ---------------------------------------------------------------------------

export function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function round6(n: number): number {
  return Math.round(n * 1_000_000) / 1_000_000;
}

export function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  if (n < 0) return 0;
  if (n > 1) return 1;
  return round6(n);
}

export function clampRange(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  if (n < min) return min;
  if (n > max) return max;
  return round6(n);
}

export function outcomesPerComputeSecond(verifiedOutcomes: number, totalComputeCostCpuMs: number): number {
  if (verifiedOutcomes <= 0 || totalComputeCostCpuMs <= 0) return 0;
  return round6((verifiedOutcomes / totalComputeCostCpuMs) * 1000);
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value !== null && typeof value === "object") {
    const rec = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(rec).sort()) {
      const v = rec[key];
      if (v !== undefined) {
        out[key] = sortKeysDeep(v);
      }
    }
    return out;
  }
  return value;
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeysDeep(value));
}

export function digestOf(value: unknown): string {
  return isomorphicSha256Hex(canonicalJson(value));
}

export function hmacSha256Hex(secret: string, message: string): string {
  return createHmac("sha256", secret).update(message, "utf8").digest("hex");
}

export function timingSafeHexEqual(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length || a.length === 0) return false;
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    for (const item of value) deepFreeze(item);
  } else {
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return Object.freeze(value);
}

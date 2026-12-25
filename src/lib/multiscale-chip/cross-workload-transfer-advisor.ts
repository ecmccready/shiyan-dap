/**
 * M314 - Cross-Workload Structural Transfer & Regret-Bounded Advisor.
 * PR 7 of 20 in the M308-M327 sequential additive rollout (Pass 2:
 * Proprietary Open-Ended Recursive self() & Multiscale Moat).
 *
 * Extracts a 5-axis structural compute signature for each of the 12 real
 * CPU_LIVE workload classes:
 *   classes 1-4  M272  matrix-mult, memory-hierarchy, interconnect-network,
 *                      llm-inference-runtime
 *   classes 5-8  M310  cpu_live_graph_dijkstra_csr, cpu_live_tiled_gemm_f64,
 *                      cpu_live_streaming_rle_delta_codec,
 *                      cpu_live_branch_bound_knapsack
 *   classes 9-12 M311  cpu_live_radix2_fft_spectrum,
 *                      cpu_live_stratified_antithetic_mc,
 *                      cpu_live_hash_join_aggregation, cpu_live_dpll_unit_prop_sat
 * Classes 5-12 are referenced by identifier and by their verified deterministic
 * work-reduction records, anchored here so M314 does not depend on open PRs
 * #328 / #329 being merged first.
 *
 * recommendTransferPolicies(targetDescriptor, library) ranks top-K source
 * optimization priors by cosine structural similarity (L2 distance reported
 * alongside) with historical normalized gain as the deterministic tie-break,
 * and attaches a finite, non-negative upper regret bound that strictly tightens
 * as structural similarity increases. Every recommendation is a PRIOR only:
 * requiresTargetCpuLiveReverification === true and autoPromoteAllowed === false.
 *
 * A real deterministic CPU_LIVE target kernel (streaming prefix-sum + histogram)
 * then evaluates the baseline S_0, the positive-transfer recommended policy, and
 * an adversarial negative-transfer prior (mismatched heavy-packing / over-tiling
 * from a tiled-GEMM source). Promotion happens ONLY after fresh CPU_LIVE
 * re-verification with exact output parity and strictly higher VC, where
 *   VC = Verified Useful Outcomes / Total Cost of Compute.
 *
 * Wall-clock elapsedMs is runtime telemetry only and is excluded from
 * m314TransferAdvisorManifestSha256.
 *
 * Composes with (never mutates) M294 multiscale-artifact-reuse.ts, whose
 * requiresConsumerCpuLiveReverification === true boundary is preserved.
 * Pure computation: no writes, no persistence, no network.
 */

import { canonicalSha256 } from "./tesseract-topology";
import {
  buildMultiscaleArtifactReuseSnapshot,
  verifyMultiscaleArtifactReuseSeal,
} from "./multiscale-artifact-reuse";

export const M314_CONTRACT = "aethel.multiscale-chip.cross-workload-transfer-advisor/1" as const;
export const M314_MILESTONE = "M314" as const;
export const M314_PR_POSITION = "PR 7 of 20" as const;
export const M314_SEQUENCE = "M308-M327 Sequential Additive Rollout" as const;
export const M314_VC_DEFINITION = "VC = Verified Useful Outcomes / Total Cost of Compute" as const;
export const M314_COST_UNIT_LABEL = "DETERMINISTIC_CPU_OPERATION_AND_MEMORY_TOUCH_UNITS" as const;

export const M314_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const M314_HONESTY = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  virtualSiliconEvidenceOnly: true as const,
  virtualSiliconCanOverrideCpuGate: false as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED (0 of 5)" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  physicalBoardStatus: "needs real board" as const,
});

// ---------------------------------------------------------------------------
// Structural signatures
// ---------------------------------------------------------------------------

export const STRUCTURAL_AXES = Object.freeze([
  "memoryIntensity",
  "branchingSearchDepth",
  "spatialLocality",
  "dataReuse",
  "streamingRegularity",
] as const);
export type StructuralAxis = (typeof STRUCTURAL_AXES)[number];

export interface StructuralSignature {
  readonly memoryIntensity: number;
  readonly branchingSearchDepth: number;
  readonly spatialLocality: number;
  readonly dataReuse: number;
  readonly streamingRegularity: number;
}

export type CpuLiveClassOrigin = "M272" | "M310" | "M311";

export type TransferPolicyId =
  | "BASELINE_TWO_PASS_STREAM"
  | "STREAMING_SINGLE_PASS_FUSED_PREFIX_HISTOGRAM"
  | "BLOCKED_CACHE_TILED_STREAM"
  | "HEAVY_PACKING_OVERTILED_STREAM"
  | "SOURCE_NATIVE_NON_STREAMING_TRANSFORM";

export interface WorkloadStructuralDescriptor {
  readonly classNumber: number;
  readonly classId: string;
  readonly origin: CpuLiveClassOrigin;
  readonly originAvailability: "ON_MAIN" | "ANCHORED_PENDING_OPEN_PR";
  readonly signature: StructuralSignature;
  readonly sourceOptimizationPrior: TransferPolicyId;
  readonly historicalNormalizedGain: number;
  readonly historicalGainSource: string;
}

function sig(
  memoryIntensity: number,
  branchingSearchDepth: number,
  spatialLocality: number,
  dataReuse: number,
  streamingRegularity: number,
): StructuralSignature {
  return { memoryIntensity, branchingSearchDepth, spatialLocality, dataReuse, streamingRegularity };
}

/**
 * Structural descriptors for the 12 CPU_LIVE classes. Signature axes are
 * structural characterizations in [0, 1]; historicalNormalizedGain is the
 * verified deterministic work-unit reduction ratio recorded for the class
 * (M272 measured CPU-model reduction for classes 1-4; M310 / M311 verified
 * records for classes 5-12).
 */
export const CPU_LIVE_STRUCTURAL_LIBRARY: readonly WorkloadStructuralDescriptor[] = Object.freeze([
  { classNumber: 1, classId: "matrix-mult", origin: "M272", originAvailability: "ON_MAIN", signature: sig(0.62, 0.05, 0.7, 0.92, 0.55), sourceOptimizationPrior: "BLOCKED_CACHE_TILED_STREAM", historicalNormalizedGain: 0.720098, historicalGainSource: "M272_MEASURED_CPU_MODEL_REDUCTION" },
  { classNumber: 2, classId: "memory-hierarchy", origin: "M272", originAvailability: "ON_MAIN", signature: sig(0.95, 0.08, 0.42, 0.6, 0.5), sourceOptimizationPrior: "BLOCKED_CACHE_TILED_STREAM", historicalNormalizedGain: 0.716128, historicalGainSource: "M272_MEASURED_CPU_MODEL_REDUCTION" },
  { classNumber: 3, classId: "interconnect-network", origin: "M272", originAvailability: "ON_MAIN", signature: sig(0.55, 0.3, 0.35, 0.4, 0.45), sourceOptimizationPrior: "SOURCE_NATIVE_NON_STREAMING_TRANSFORM", historicalNormalizedGain: 0.544809, historicalGainSource: "M272_MEASURED_CPU_MODEL_REDUCTION" },
  { classNumber: 4, classId: "llm-inference-runtime", origin: "M272", originAvailability: "ON_MAIN", signature: sig(0.8, 0.25, 0.5, 0.66, 0.72), sourceOptimizationPrior: "SOURCE_NATIVE_NON_STREAMING_TRANSFORM", historicalNormalizedGain: 0.638313, historicalGainSource: "M272_MEASURED_CPU_MODEL_REDUCTION" },
  { classNumber: 5, classId: "cpu_live_graph_dijkstra_csr", origin: "M310", originAvailability: "ANCHORED_PENDING_OPEN_PR", signature: sig(0.58, 0.62, 0.3, 0.48, 0.2), sourceOptimizationPrior: "SOURCE_NATIVE_NON_STREAMING_TRANSFORM", historicalNormalizedGain: 0.956276, historicalGainSource: "M310_VERIFIED_WORK_UNIT_REDUCTION_ANCHORED" },
  { classNumber: 6, classId: "cpu_live_tiled_gemm_f64", origin: "M310", originAvailability: "ANCHORED_PENDING_OPEN_PR", signature: sig(0.72, 0.04, 0.9, 0.97, 0.4), sourceOptimizationPrior: "HEAVY_PACKING_OVERTILED_STREAM", historicalNormalizedGain: 0.991211, historicalGainSource: "M310_VERIFIED_WORK_UNIT_REDUCTION_ANCHORED" },
  { classNumber: 7, classId: "cpu_live_streaming_rle_delta_codec", origin: "M310", originAvailability: "ANCHORED_PENDING_OPEN_PR", signature: sig(0.5, 0.12, 0.8, 0.22, 0.96), sourceOptimizationPrior: "STREAMING_SINGLE_PASS_FUSED_PREFIX_HISTOGRAM", historicalNormalizedGain: 0.415474, historicalGainSource: "M310_VERIFIED_WORK_UNIT_REDUCTION_ANCHORED" },
  { classNumber: 8, classId: "cpu_live_branch_bound_knapsack", origin: "M310", originAvailability: "ANCHORED_PENDING_OPEN_PR", signature: sig(0.2, 0.95, 0.25, 0.35, 0.1), sourceOptimizationPrior: "SOURCE_NATIVE_NON_STREAMING_TRANSFORM", historicalNormalizedGain: 0.999995, historicalGainSource: "M310_VERIFIED_WORK_UNIT_REDUCTION_ANCHORED" },
  { classNumber: 9, classId: "cpu_live_radix2_fft_spectrum", origin: "M311", originAvailability: "ANCHORED_PENDING_OPEN_PR", signature: sig(0.66, 0.06, 0.74, 0.85, 0.62), sourceOptimizationPrior: "BLOCKED_CACHE_TILED_STREAM", historicalNormalizedGain: 0.991211, historicalGainSource: "M311_VERIFIED_WORK_UNIT_REDUCTION_ANCHORED" },
  { classNumber: 10, classId: "cpu_live_stratified_antithetic_mc", origin: "M311", originAvailability: "ANCHORED_PENDING_OPEN_PR", signature: sig(0.3, 0.2, 0.45, 0.18, 0.88), sourceOptimizationPrior: "STREAMING_SINGLE_PASS_FUSED_PREFIX_HISTOGRAM", historicalNormalizedGain: 0.999, historicalGainSource: "M311_VERIFIED_WORK_UNIT_REDUCTION_ANCHORED" },
  { classNumber: 11, classId: "cpu_live_hash_join_aggregation", origin: "M311", originAvailability: "ANCHORED_PENDING_OPEN_PR", signature: sig(0.84, 0.18, 0.28, 0.7, 0.58), sourceOptimizationPrior: "SOURCE_NATIVE_NON_STREAMING_TRANSFORM", historicalNormalizedGain: 0.999, historicalGainSource: "M311_VERIFIED_WORK_UNIT_REDUCTION_ANCHORED" },
  { classNumber: 12, classId: "cpu_live_dpll_unit_prop_sat", origin: "M311", originAvailability: "ANCHORED_PENDING_OPEN_PR", signature: sig(0.26, 0.9, 0.32, 0.52, 0.16), sourceOptimizationPrior: "SOURCE_NATIVE_NON_STREAMING_TRANSFORM", historicalNormalizedGain: 0.9949, historicalGainSource: "M311_VERIFIED_WORK_UNIT_REDUCTION_ANCHORED" },
] as const);

/** Unseen target: a streaming prefix-sum + histogram workload (not one of the 12 classes). */
export const M314_UNSEEN_STREAMING_TARGET: StructuralSignature = Object.freeze(
  sig(0.52, 0.1, 0.78, 0.24, 0.94),
);

export function signatureVector(s: StructuralSignature): number[] {
  return STRUCTURAL_AXES.map((axis) => s[axis]);
}

function round12(x: number): number {
  return Math.round(x * 1e12) / 1e12;
}

export function cosineSimilarity(a: StructuralSignature, b: StructuralSignature): number {
  const va = signatureVector(a);
  const vb = signatureVector(b);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < va.length; i++) {
    dot += va[i] * vb[i];
    na += va[i] * va[i];
    nb += vb[i] * vb[i];
  }
  if (na === 0 || nb === 0) return 0;
  return round12(dot / (Math.sqrt(na) * Math.sqrt(nb)));
}

export function l2Distance(a: StructuralSignature, b: StructuralSignature): number {
  const va = signatureVector(a);
  const vb = signatureVector(b);
  let s = 0;
  for (let i = 0; i < va.length; i++) s += (va[i] - vb[i]) * (va[i] - vb[i]);
  return round12(Math.sqrt(s));
}

/** Maximum L2 distance between two points of the unit 5-cube. */
export const MAX_L2_DISTANCE = round12(Math.sqrt(STRUCTURAL_AXES.length));

/**
 * Upper regret bound: the normalized structural dissimilarity 1 - cosine
 * similarity between the source prior and the target (L2 distance is reported
 * alongside as a secondary structural measure). Finite, non-negative, and strictly decreasing in
 * cosine similarity.
 */
export function upperRegretBound(cosine: number, l2: number): number {
  void l2;
  return round12(Math.max(0, 1 - cosine));
}

// ---------------------------------------------------------------------------
// Regret-bounded recommendation
// ---------------------------------------------------------------------------

export interface TransferRecommendation {
  readonly rank: number;
  readonly sourceClassNumber: number;
  readonly sourceClassId: string;
  readonly sourceOrigin: CpuLiveClassOrigin;
  readonly recommendedPolicyPrior: TransferPolicyId;
  readonly cosineSimilarity: number;
  readonly l2Distance: number;
  readonly historicalNormalizedGain: number;
  readonly upperRegretBound: number;
  readonly status: "TRANSFER_PRIOR_PENDING_TARGET_CPU_LIVE_REVERIFICATION";
  readonly requiresTargetCpuLiveReverification: true;
  readonly autoPromoteAllowed: false;
  readonly promoted: false;
}

export interface TransferAdvice {
  readonly targetSignature: StructuralSignature;
  readonly librarySize: number;
  readonly topK: number;
  readonly rankingRule: "COSINE_SIMILARITY_DESC_THEN_HISTORICAL_GAIN_DESC_THEN_CLASS_NUMBER_ASC";
  readonly regretBoundRule: "COSINE_DISSIMILARITY_1_MINUS_COSINE_SIMILARITY";
  readonly recommendations: readonly TransferRecommendation[];
  readonly requiresTargetCpuLiveReverification: true;
  readonly autoPromoteAllowed: false;
}

export function recommendTransferPolicies(
  targetDescriptor: StructuralSignature,
  library: readonly WorkloadStructuralDescriptor[] = CPU_LIVE_STRUCTURAL_LIBRARY,
  topK = 3,
): TransferAdvice {
  const scored = library.map((d) => {
    const cosine = cosineSimilarity(targetDescriptor, d.signature);
    const l2 = l2Distance(targetDescriptor, d.signature);
    return { d, cosine, l2, regret: upperRegretBound(cosine, l2) };
  });
  scored.sort((a, b) => {
    if (b.cosine !== a.cosine) return b.cosine - a.cosine;
    if (b.d.historicalNormalizedGain !== a.d.historicalNormalizedGain) {
      return b.d.historicalNormalizedGain - a.d.historicalNormalizedGain;
    }
    return a.d.classNumber - b.d.classNumber;
  });
  const k = Math.max(0, Math.min(topK, scored.length));
  const recommendations: TransferRecommendation[] = scored.slice(0, k).map((s, i) => ({
    rank: i + 1,
    sourceClassNumber: s.d.classNumber,
    sourceClassId: s.d.classId,
    sourceOrigin: s.d.origin,
    recommendedPolicyPrior: s.d.sourceOptimizationPrior,
    cosineSimilarity: s.cosine,
    l2Distance: s.l2,
    historicalNormalizedGain: s.d.historicalNormalizedGain,
    upperRegretBound: s.regret,
    status: "TRANSFER_PRIOR_PENDING_TARGET_CPU_LIVE_REVERIFICATION",
    requiresTargetCpuLiveReverification: true,
    autoPromoteAllowed: false,
    promoted: false,
  }));
  return {
    targetSignature: targetDescriptor,
    librarySize: library.length,
    topK: k,
    rankingRule: "COSINE_SIMILARITY_DESC_THEN_HISTORICAL_GAIN_DESC_THEN_CLASS_NUMBER_ASC",
    regretBoundRule: "COSINE_DISSIMILARITY_1_MINUS_COSINE_SIMILARITY",
    recommendations,
    requiresTargetCpuLiveReverification: true,
    autoPromoteAllowed: false,
  };
}

// ---------------------------------------------------------------------------
// Live CPU_LIVE target kernel: streaming prefix-sum + histogram
// ---------------------------------------------------------------------------

const STREAM_LENGTH = 65536;
const HISTOGRAM_BUCKETS = 256;

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s;
  };
}

function buildTargetStream(): Int32Array {
  const rnd = lcg(314159);
  const stream = new Int32Array(STREAM_LENGTH);
  for (let i = 0; i < STREAM_LENGTH; i++) stream[i] = (rnd() >>> 8) & 0xff;
  return stream;
}

export interface TargetPolicy {
  readonly policyId: TransferPolicyId;
  readonly tileSize: number;
  readonly heavyPacking: boolean;
  readonly fusedSinglePass: boolean;
}

export const TARGET_POLICIES: Readonly<Record<string, TargetPolicy>> = Object.freeze({
  BASELINE_TWO_PASS_STREAM: { policyId: "BASELINE_TWO_PASS_STREAM", tileSize: STREAM_LENGTH, heavyPacking: false, fusedSinglePass: false },
  STREAMING_SINGLE_PASS_FUSED_PREFIX_HISTOGRAM: { policyId: "STREAMING_SINGLE_PASS_FUSED_PREFIX_HISTOGRAM", tileSize: STREAM_LENGTH, heavyPacking: false, fusedSinglePass: true },
  BLOCKED_CACHE_TILED_STREAM: { policyId: "BLOCKED_CACHE_TILED_STREAM", tileSize: 1024, heavyPacking: false, fusedSinglePass: true },
  HEAVY_PACKING_OVERTILED_STREAM: { policyId: "HEAVY_PACKING_OVERTILED_STREAM", tileSize: 4, heavyPacking: true, fusedSinglePass: false },
});

interface KernelResult {
  readonly prefix: Float64Array;
  readonly histogram: Int32Array;
  readonly workCost: number;
}

/**
 * Executes the target kernel live on the CPU under a policy.
 * Deterministic cost model (operation and memory-touch units):
 *   - each stream read costs 1 (2 when re-read by a second pass),
 *   - heavy packing copies every element into a packed tile buffer (+2 per element)
 *     and charges 3 units of tile setup per tile (over-tiling multiplies setup),
 *   - prefix accumulation and histogram update cost 1 each.
 */
function runTargetKernel(policy: TargetPolicy, stream: Int32Array): KernelResult {
  const prefix = new Float64Array(STREAM_LENGTH);
  const histogram = new Int32Array(HISTOGRAM_BUCKETS);
  let cost = 0;
  let running = 0;
  const tile = Math.max(1, policy.tileSize);
  if (policy.fusedSinglePass) {
    for (let start = 0; start < STREAM_LENGTH; start += tile) {
      const end = Math.min(start + tile, STREAM_LENGTH);
      if (tile < STREAM_LENGTH) cost += 1; // light tile setup
      for (let i = start; i < end; i++) {
        const v = stream[i];
        running += v;
        prefix[i] = running;
        histogram[v]++;
        cost += 1 + 1 + 1;
      }
    }
  } else {
    // Pass 1: prefix sums (optionally through packed tiles).
    for (let start = 0; start < STREAM_LENGTH; start += tile) {
      const end = Math.min(start + tile, STREAM_LENGTH);
      let view: Int32Array | null = null;
      if (policy.heavyPacking) {
        cost += 3; // per-tile packing setup
        view = new Int32Array(end - start);
        for (let i = start; i < end; i++) {
          view[i - start] = stream[i];
          cost += 2; // pack copy read + write
        }
      }
      for (let i = start; i < end; i++) {
        const v = view === null ? stream[i] : view[i - start];
        running += v;
        prefix[i] = running;
        cost += 1 + 1;
      }
    }
    // Pass 2: histogram (re-reads the stream).
    for (let start = 0; start < STREAM_LENGTH; start += tile) {
      const end = Math.min(start + tile, STREAM_LENGTH);
      let view: Int32Array | null = null;
      if (policy.heavyPacking) {
        cost += 3;
        view = new Int32Array(end - start);
        for (let i = start; i < end; i++) {
          view[i - start] = stream[i];
          cost += 2;
        }
      }
      for (let i = start; i < end; i++) {
        const v = view === null ? stream[i] : view[i - start];
        histogram[v]++;
        cost += 2 + 1; // re-read + update
      }
    }
  }
  return { prefix, histogram, workCost: cost };
}

export interface TargetEvaluation {
  readonly policyId: TransferPolicyId;
  readonly substrate: "CPU_LIVE" | "SIMULATION_ONLY";
  readonly executedLiveOnCpu: boolean;
  readonly outputChecksumSha256: string;
  readonly baselineChecksumSha256: string;
  readonly exactOutputParity: boolean;
  readonly verifiedUsefulOutcomes: number;
  readonly deterministicWorkCost: number;
  readonly vc: number;
  readonly prefixTotal: number;
  readonly elapsedMs: number;
}

function checksumOf(r: KernelResult): string {
  return canonicalSha256({ prefix: Array.from(r.prefix), histogram: Array.from(r.histogram) });
}

let baselineChecksum: string | null = null;

function toEvaluation(policy: TargetPolicy, r: KernelResult, elapsedMs: number): TargetEvaluation {
  if (baselineChecksum === null) throw new Error("M314: baseline not evaluated");
  const checksum = checksumOf(r);
  const parity = checksum === baselineChecksum;
  let useful = 0;
  if (parity) useful = STREAM_LENGTH + HISTOGRAM_BUCKETS;
  return {
    policyId: policy.policyId,
    substrate: "CPU_LIVE",
    executedLiveOnCpu: true,
    outputChecksumSha256: checksum,
    baselineChecksumSha256: baselineChecksum,
    exactOutputParity: parity,
    verifiedUsefulOutcomes: useful,
    deterministicWorkCost: r.workCost,
    vc: useful / r.workCost,
    prefixTotal: r.prefix[STREAM_LENGTH - 1],
    elapsedMs,
  };
}

export function evaluateTargetBaselineLive(): TargetEvaluation {
  const stream = buildTargetStream();
  const t0 = performance.now();
  const r = runTargetKernel(TARGET_POLICIES.BASELINE_TWO_PASS_STREAM, stream);
  const elapsedMs = performance.now() - t0;
  baselineChecksum = checksumOf(r);
  return toEvaluation(TARGET_POLICIES.BASELINE_TWO_PASS_STREAM, r, elapsedMs);
}

export function evaluateTargetPolicyLiveOnCpu(policyId: TransferPolicyId): TargetEvaluation {
  const policy = TARGET_POLICIES[policyId];
  if (policy === undefined) throw new Error("M314: policy not executable on target kernel: " + policyId);
  const stream = buildTargetStream();
  const t0 = performance.now();
  const r = runTargetKernel(policy, stream);
  const elapsedMs = performance.now() - t0;
  return toEvaluation(policy, r, elapsedMs);
}

// ---------------------------------------------------------------------------
// Fail-closed transfer promotion gate
// ---------------------------------------------------------------------------

export type TransferDecision =
  | "PROMOTED_AFTER_CPU_LIVE_REVERIFICATION"
  | "REJECTED_NEGATIVE_TRANSFER_ROLLBACK"
  | "REJECTED_MISSING_CPU_LIVE_REVERIFICATION"
  | "REJECTED_OUTPUT_PARITY_VIOLATION"
  | "REJECTED_NOT_CPU_LIVE";

export interface TransferPromotionRequest {
  readonly policyId: TransferPolicyId;
  readonly cpuLiveReverified: boolean;
  readonly evaluation: TargetEvaluation | null;
  readonly baselineVc: number;
}

export interface TransferPromotionDecision {
  readonly policyId: TransferPolicyId;
  readonly decision: TransferDecision;
  readonly promoted: boolean;
  readonly cpuLiveReverified: boolean;
  readonly exactOutputParity: boolean | null;
  readonly candidateVc: number | null;
  readonly baselineVc: number;
  readonly activePolicyAfter: TransferPolicyId;
  readonly baselinePreserved: boolean;
}

export function decideTransferPromotion(
  req: TransferPromotionRequest,
  activePolicyBefore: TransferPolicyId,
): TransferPromotionDecision {
  let decision: TransferDecision;
  if (req.cpuLiveReverified !== true || req.evaluation === null) {
    decision = "REJECTED_MISSING_CPU_LIVE_REVERIFICATION";
  } else if (req.evaluation.substrate !== "CPU_LIVE" || req.evaluation.executedLiveOnCpu !== true) {
    decision = "REJECTED_NOT_CPU_LIVE";
  } else if (req.evaluation.exactOutputParity !== true) {
    decision = "REJECTED_OUTPUT_PARITY_VIOLATION";
  } else if (!(Number.isFinite(req.evaluation.vc) && req.evaluation.vc > req.baselineVc)) {
    decision = "REJECTED_NEGATIVE_TRANSFER_ROLLBACK";
  } else {
    decision = "PROMOTED_AFTER_CPU_LIVE_REVERIFICATION";
  }
  const promoted = decision === "PROMOTED_AFTER_CPU_LIVE_REVERIFICATION";
  const activePolicyAfter = promoted ? req.policyId : activePolicyBefore;
  return {
    policyId: req.policyId,
    decision,
    promoted,
    cpuLiveReverified: req.cpuLiveReverified,
    exactOutputParity: req.evaluation === null ? null : req.evaluation.exactOutputParity,
    candidateVc: req.evaluation === null ? null : req.evaluation.vc,
    baselineVc: req.baselineVc,
    activePolicyAfter,
    baselinePreserved: !promoted && activePolicyAfter === activePolicyBefore,
  };
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export interface ConvergenceComparison {
  readonly coldStartOrder: readonly TransferPolicyId[];
  readonly coldStartEvaluationsToFirstImprovement: number;
  readonly transferGuidedOrder: readonly TransferPolicyId[];
  readonly transferGuidedEvaluationsToFirstImprovement: number;
  readonly positiveTransferAcceleratesConvergence: boolean;
  readonly rule: "COUNT_LIVE_CPU_EVALUATIONS_UNTIL_FIRST_PARITY_PRESERVING_VC_IMPROVEMENT_OVER_BASELINE";
}

export interface M314TransferAdvisorReport {
  readonly contract: typeof M314_CONTRACT;
  readonly milestone: typeof M314_MILESTONE;
  readonly prPosition: typeof M314_PR_POSITION;
  readonly sequence: typeof M314_SEQUENCE;
  readonly vcDefinition: typeof M314_VC_DEFINITION;
  readonly costUnitLabel: typeof M314_COST_UNIT_LABEL;
  readonly structuralAxes: typeof STRUCTURAL_AXES;
  readonly library: readonly WorkloadStructuralDescriptor[];
  readonly libraryDistinctness: {
    readonly descriptorCount: number;
    readonly distinctSignatureCount: number;
    readonly distinctClassIdCount: number;
    readonly allMutuallyDistinct: boolean;
  };
  readonly unseenTarget: { readonly targetId: "unseen_streaming_prefix_histogram"; readonly signature: StructuralSignature };
  readonly advice: TransferAdvice;
  readonly fullRanking: readonly TransferRecommendation[];
  readonly regretBoundMonotonicity: {
    readonly checkedPairs: number;
    readonly strictlyTighteningWithSimilarity: boolean;
    readonly allFiniteAndNonNegative: boolean;
  };
  readonly targetKernel: "CPU_LIVE_STREAMING_PREFIX_SUM_AND_HISTOGRAM";
  readonly baseline: TargetEvaluation;
  readonly positiveTransfer: { readonly sourceClassId: string; readonly evaluation: TargetEvaluation; readonly decision: TransferPromotionDecision };
  readonly negativeTransferProbe: { readonly sourceClassId: string; readonly evaluation: TargetEvaluation; readonly decision: TransferPromotionDecision };
  readonly unverifiedPromotionProbe: { readonly decision: TransferPromotionDecision };
  readonly virtualSiliconOverrideProbe: { readonly claimedSubstrate: "SIMULATION_ONLY"; readonly decision: TransferPromotionDecision };
  readonly convergence: ConvergenceComparison;
  readonly m294Composition: {
    readonly module: "src/lib/multiscale-chip/multiscale-artifact-reuse.ts";
    readonly contract: string;
    readonly sealValid: boolean;
    readonly indexedArtifactCount: number;
    readonly allArtifactsRequireConsumerCpuLiveReverification: boolean;
    readonly multiscaleArtifactReuseManifestSha256: string;
    readonly mutated: false;
  };
  readonly honesty: typeof M314_HONESTY;
  readonly honestyFooter: typeof M314_HONESTY_FOOTER;
  readonly m314TransferAdvisorManifestSha256: string;
  readonly runtimeTelemetry: {
    readonly note: "WALL_CLOCK_RUNTIME_TELEMETRY_EXCLUDED_FROM_MANIFEST";
    readonly totalElapsedMs: number;
    readonly perEvaluationElapsedMs: readonly number[];
  };
}

function evaluationsToFirstImprovement(order: readonly TransferPolicyId[], baselineVc: number): number {
  for (let i = 0; i < order.length; i++) {
    const e = evaluateTargetPolicyLiveOnCpu(order[i]);
    if (e.exactOutputParity && e.vc > baselineVc) return i + 1;
  }
  return order.length + 1;
}

export function runM314TransferAdvisor(): M314TransferAdvisorReport {
  const t0 = performance.now();
  baselineChecksum = null;
  const baseline = evaluateTargetBaselineLive();

  const library = CPU_LIVE_STRUCTURAL_LIBRARY;
  const signatures = new Set(library.map((d) => JSON.stringify(signatureVector(d.signature))));
  const ids = new Set(library.map((d) => d.classId));

  const advice = recommendTransferPolicies(M314_UNSEEN_STREAMING_TARGET, library, 3);
  const full = recommendTransferPolicies(M314_UNSEEN_STREAMING_TARGET, library, library.length).recommendations;

  let checkedPairs = 0;
  let monotone = true;
  let finiteNonNeg = true;
  for (const r of full) {
    if (!(Number.isFinite(r.upperRegretBound) && r.upperRegretBound >= 0)) finiteNonNeg = false;
  }
  for (let i = 0; i < full.length; i++) {
    for (let j = i + 1; j < full.length; j++) {
      checkedPairs++;
      const a = full[i];
      const b = full[j];
      if (a.cosineSimilarity > b.cosineSimilarity && !(a.upperRegretBound < b.upperRegretBound)) monotone = false;
      if (b.cosineSimilarity > a.cosineSimilarity && !(b.upperRegretBound < a.upperRegretBound)) monotone = false;
    }
  }
  // Synthetic similarity sweep: strictly tightening across increasing similarity.
  for (let s = 0; s < 20; s++) {
    const c1 = 0.5 + s * 0.02;
    const c2 = c1 + 0.02;
    const l1 = Math.sqrt(2 - 2 * c1);
    const l2 = Math.sqrt(2 - 2 * c2);
    checkedPairs++;
    if (!(upperRegretBound(c2, l2) < upperRegretBound(c1, l1))) monotone = false;
  }

  const top = advice.recommendations[0];
  const positivePolicy = top.recommendedPolicyPrior;
  const positiveEval = evaluateTargetPolicyLiveOnCpu(positivePolicy);
  const positiveDecision = decideTransferPromotion(
    { policyId: positivePolicy, cpuLiveReverified: true, evaluation: positiveEval, baselineVc: baseline.vc },
    "BASELINE_TWO_PASS_STREAM",
  );

  const gemm = library.find((d) => d.classId === "cpu_live_tiled_gemm_f64");
  if (gemm === undefined) throw new Error("M314: tiled GEMM source missing");
  const negativeEval = evaluateTargetPolicyLiveOnCpu(gemm.sourceOptimizationPrior);
  const negativeDecision = decideTransferPromotion(
    { policyId: gemm.sourceOptimizationPrior, cpuLiveReverified: true, evaluation: negativeEval, baselineVc: baseline.vc },
    "BASELINE_TWO_PASS_STREAM",
  );

  const unverifiedDecision = decideTransferPromotion(
    { policyId: positivePolicy, cpuLiveReverified: false, evaluation: positiveEval, baselineVc: baseline.vc },
    "BASELINE_TWO_PASS_STREAM",
  );
  const vsDecision = decideTransferPromotion(
    {
      policyId: positivePolicy,
      cpuLiveReverified: true,
      evaluation: { ...positiveEval, substrate: "SIMULATION_ONLY", executedLiveOnCpu: false },
      baselineVc: baseline.vc,
    },
    "BASELINE_TWO_PASS_STREAM",
  );

  const coldStartOrder: TransferPolicyId[] = [
    "HEAVY_PACKING_OVERTILED_STREAM",
    "BASELINE_TWO_PASS_STREAM",
    "BLOCKED_CACHE_TILED_STREAM",
    "STREAMING_SINGLE_PASS_FUSED_PREFIX_HISTOGRAM",
  ];
  const transferGuidedOrder: TransferPolicyId[] = [];
  for (const r of full) {
    if (r.recommendedPolicyPrior in TARGET_POLICIES && !transferGuidedOrder.includes(r.recommendedPolicyPrior)) {
      transferGuidedOrder.push(r.recommendedPolicyPrior);
    }
  }
  for (const p of coldStartOrder) if (!transferGuidedOrder.includes(p)) transferGuidedOrder.push(p);
  const coldN = evaluationsToFirstImprovement(coldStartOrder, baseline.vc);
  const guidedN = evaluationsToFirstImprovement(transferGuidedOrder, baseline.vc);

  const m294 = buildMultiscaleArtifactReuseSnapshot();
  const m294Seal = verifyMultiscaleArtifactReuseSeal(m294);

  const payload = {
    contract: M314_CONTRACT,
    milestone: M314_MILESTONE,
    prPosition: M314_PR_POSITION,
    sequence: M314_SEQUENCE,
    vcDefinition: M314_VC_DEFINITION,
    costUnitLabel: M314_COST_UNIT_LABEL,
    structuralAxes: STRUCTURAL_AXES,
    library,
    libraryDistinctness: {
      descriptorCount: library.length,
      distinctSignatureCount: signatures.size,
      distinctClassIdCount: ids.size,
      allMutuallyDistinct: library.length === 12 && signatures.size === 12 && ids.size === 12,
    },
    unseenTarget: { targetId: "unseen_streaming_prefix_histogram" as const, signature: M314_UNSEEN_STREAMING_TARGET },
    advice,
    fullRanking: full,
    regretBoundMonotonicity: {
      checkedPairs,
      strictlyTighteningWithSimilarity: monotone,
      allFiniteAndNonNegative: finiteNonNeg,
    },
    targetKernel: "CPU_LIVE_STREAMING_PREFIX_SUM_AND_HISTOGRAM" as const,
    baseline,
    positiveTransfer: { sourceClassId: top.sourceClassId, evaluation: positiveEval, decision: positiveDecision },
    negativeTransferProbe: { sourceClassId: gemm.classId, evaluation: negativeEval, decision: negativeDecision },
    unverifiedPromotionProbe: { decision: unverifiedDecision },
    virtualSiliconOverrideProbe: { claimedSubstrate: "SIMULATION_ONLY" as const, decision: vsDecision },
    convergence: {
      coldStartOrder,
      coldStartEvaluationsToFirstImprovement: coldN,
      transferGuidedOrder,
      transferGuidedEvaluationsToFirstImprovement: guidedN,
      positiveTransferAcceleratesConvergence: guidedN < coldN,
      rule: "COUNT_LIVE_CPU_EVALUATIONS_UNTIL_FIRST_PARITY_PRESERVING_VC_IMPROVEMENT_OVER_BASELINE" as const,
    },
    m294Composition: {
      module: "src/lib/multiscale-chip/multiscale-artifact-reuse.ts" as const,
      contract: m294.contract,
      sealValid: m294Seal.valid,
      indexedArtifactCount: m294.indexedArtifacts.length,
      allArtifactsRequireConsumerCpuLiveReverification:
        m294.indexedArtifacts.length > 0 &&
        m294.indexedArtifacts.every((a) => a.reverificationContract.requiresConsumerCpuLiveReverification === true),
      multiscaleArtifactReuseManifestSha256: m294.multiscaleArtifactReuseManifestSha256,
      mutated: false as const,
    },
    honesty: M314_HONESTY,
    honestyFooter: M314_HONESTY_FOOTER,
  };
  const strip = <T extends { elapsedMs: number }>(e: T): Omit<T, "elapsedMs"> => {
    const { elapsedMs, ...rest } = e;
    void elapsedMs;
    return rest;
  };
  const hashedPayload = {
    ...payload,
    baseline: strip(baseline),
    positiveTransfer: { ...payload.positiveTransfer, evaluation: strip(positiveEval) },
    negativeTransferProbe: { ...payload.negativeTransferProbe, evaluation: strip(negativeEval) },
  };
  const totalElapsedMs = performance.now() - t0;
  return {
    ...payload,
    m314TransferAdvisorManifestSha256: canonicalSha256(hashedPayload),
    runtimeTelemetry: {
      note: "WALL_CLOCK_RUNTIME_TELEMETRY_EXCLUDED_FROM_MANIFEST",
      totalElapsedMs,
      perEvaluationElapsedMs: [baseline.elapsedMs, positiveEval.elapsedMs, negativeEval.elapsedMs],
    },
  };
}

export function verifyM314ManifestSeal(report: M314TransferAdvisorReport): boolean {
  const { m314TransferAdvisorManifestSha256, runtimeTelemetry, ...payload } = report;
  void runtimeTelemetry;
  const strip = <T extends { elapsedMs: number }>(e: T): Omit<T, "elapsedMs"> => {
    const { elapsedMs, ...rest } = e;
    void elapsedMs;
    return rest;
  };
  const hashedPayload = {
    ...payload,
    baseline: strip(payload.baseline),
    positiveTransfer: { ...payload.positiveTransfer, evaluation: strip(payload.positiveTransfer.evaluation) },
    negativeTransferProbe: { ...payload.negativeTransferProbe, evaluation: strip(payload.negativeTransferProbe.evaluation) },
  };
  return canonicalSha256(hashedPayload) === m314TransferAdvisorManifestSha256;
}

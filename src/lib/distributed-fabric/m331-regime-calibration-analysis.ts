/**
 * M331 - Regime-Aware Calibration & Class 7 Outlier Analysis
 * (aethel.distributed-fabric.m331-regime-calibration-analysis/1).
 * PR 4 of 20 in the M328-M347 Distributed Compute Fabric sequential additive rollout.
 *
 * Live-imports M311's 12-class real CPU_LIVE calibration corpus
 * (src/lib/multiscale-chip/cpu-live-workload-classes-batch2.ts, merged on main),
 * stratifies all 12 classes into explicit structural workload regimes, and
 * analyses why Class 7 (cpu_live_streaming_rle_delta_codec) blocks the
 * unstratified global calibration guard.
 *
 * This module NEVER weakens, overrides, or bypasses M311's
 * LOO_CV_CRITERIA_NOT_PASSED_BLOCKED guard. The regime breakdown and the
 * 11-class sensitivity refit are informational evidence only: they cannot
 * unlock, relax, or re-label the global guard, and Class 7 stays counted in
 * the global 12-class corpus.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. GPU/TPU
 * NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY. Customer savings remain
 * UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board remains "needs real board".
 *
 * Pure computation: no writes, no persistence, no network, no clock.
 */

import {
  GENERALIZATION_THRESHOLDS,
  M311_CONTRACT,
  buildM311CpuLiveBatch2Manifest,
  evaluateTwelveClassCalibration,
  type CalibrationClassSample,
} from "../multiscale-chip/cpu-live-workload-classes-batch2";
import { createHash } from "node:crypto";

export const M331_CONTRACT = "aethel.distributed-fabric.m331-regime-calibration-analysis/1" as const;
export const M331_MILESTONE = "M331" as const;
export const M331_PR_POSITION = "PR 4 of 20 (M328-M347)" as const;
export const M331_M311_MODULE_RELATIVE_PATH = "src/lib/multiscale-chip/cpu-live-workload-classes-batch2.ts" as const;
export const M331_GLOBAL_GUARD_STATUS = "LOO_CV_CRITERIA_NOT_PASSED_BLOCKED" as const;
export const M331_CLASS_7_ID = "cpu_live_streaming_rle_delta_codec" as const;
export const M331_CLASS_7_NUMBER = 7 as const;

export const M331_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN · Physical board remains "needs real board".';

export const M331_HONESTY = {
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  realCustomerRunCount: 0,
  paidConversionCount: 0,
  physicalBoardStatus: "needs real board",
} as const;

export type M331HonestyBlock = typeof M331_HONESTY;

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function round9(v: number): number {
  return Math.round(v * 1e9) / 1e9;
}

function mean(xs: readonly number[]): number {
  return xs.reduce((a, v) => a + v, 0) / xs.length;
}

function populationStdDev(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, v) => a + (v - m) * (v - m), 0) / xs.length);
}

// ---------------------------------------------------------------------------
// Structural workload regimes
// ---------------------------------------------------------------------------

export type WorkloadRegimeId =
  | "dense_numeric_spectral"
  | "graph_combinatorial_search"
  | "streaming_codec_compression"
  | "statistical_relational_scan"
  | "memory_interconnect_modeled";

export const M331_REGIME_IDS: readonly WorkloadRegimeId[] = [
  "dense_numeric_spectral",
  "graph_combinatorial_search",
  "streaming_codec_compression",
  "statistical_relational_scan",
  "memory_interconnect_modeled",
];

export const M331_REGIME_DESCRIPTIONS: Readonly<Record<WorkloadRegimeId, string>> = {
  dense_numeric_spectral:
    "Dense arithmetic kernels and spectral transforms whose optimization removes redundant arithmetic (matrix multiply, tiled GEMM, radix-2 FFT) plus the dense-arithmetic LLM inference runtime class.",
  graph_combinatorial_search:
    "Graph traversal and combinatorial / satisfiability search whose optimization prunes the explored state space (CSR Dijkstra, branch-and-bound knapsack, DPLL unit-propagation SAT).",
  streaming_codec_compression:
    "Streaming byte-codec work (delta + run-length encoding) whose optimization removes per-element object allocation but must still visit every input element, so the achievable work-unit reduction is bounded by the linear scan.",
  statistical_relational_scan:
    "Statistical estimation and relational scan/aggregation whose optimization reduces evaluations or comparisons (stratified antithetic Monte Carlo, hash join aggregation).",
  memory_interconnect_modeled:
    "M272 memory-hierarchy and interconnect-network classes, whose measured reduction is dominated by modeled data-movement and communication cost rather than arithmetic or search pruning.",
};

export interface RegimeAssignment {
  readonly classNumber: number;
  readonly classId: string;
  readonly regimeId: WorkloadRegimeId;
  readonly rationale: string;
}

/** Declared structural regime for each of the 12 real CPU_LIVE classes (by classId). */
export const M331_REGIME_ASSIGNMENTS: readonly RegimeAssignment[] = [
  { classNumber: 1, classId: "matrix-mult", regimeId: "dense_numeric_spectral", rationale: "Dense matrix multiplication arithmetic." },
  { classNumber: 2, classId: "memory-hierarchy", regimeId: "memory_interconnect_modeled", rationale: "Memory-hierarchy data-movement cost." },
  { classNumber: 3, classId: "interconnect-network", regimeId: "memory_interconnect_modeled", rationale: "Interconnect / communication cost." },
  { classNumber: 4, classId: "llm-inference-runtime", regimeId: "dense_numeric_spectral", rationale: "Dense-arithmetic inference runtime." },
  { classNumber: 5, classId: "cpu_live_graph_dijkstra_csr", regimeId: "graph_combinatorial_search", rationale: "Weighted graph shortest-path traversal." },
  { classNumber: 6, classId: "cpu_live_tiled_gemm_f64", regimeId: "dense_numeric_spectral", rationale: "Dense Float64 matrix multiplication." },
  { classNumber: 7, classId: M331_CLASS_7_ID, regimeId: "streaming_codec_compression", rationale: "Streaming telemetry block compression (delta + RLE)." },
  { classNumber: 8, classId: "cpu_live_branch_bound_knapsack", regimeId: "graph_combinatorial_search", rationale: "Combinatorial constraint search." },
  { classNumber: 9, classId: "cpu_live_radix2_fft_spectrum", regimeId: "dense_numeric_spectral", rationale: "Spectral transform (radix-2 FFT)." },
  { classNumber: 10, classId: "cpu_live_stratified_antithetic_mc", regimeId: "statistical_relational_scan", rationale: "Statistical Monte Carlo estimation." },
  { classNumber: 11, classId: "cpu_live_hash_join_aggregation", regimeId: "statistical_relational_scan", rationale: "Relational hash join and aggregation scan." },
  { classNumber: 12, classId: "cpu_live_dpll_unit_prop_sat", regimeId: "graph_combinatorial_search", rationale: "Boolean satisfiability search." },
];

export interface RegimePartitionAudit {
  readonly regimeCount: number;
  readonly assignedClassCount: number;
  readonly distinctAssignedClassIds: number;
  readonly liveClassCount: number;
  readonly droppedClassIds: readonly string[];
  readonly duplicatedClassIds: readonly string[];
  readonly unknownAssignedClassIds: readonly string[];
  readonly everyClassAssignedExactlyOnce: boolean;
  readonly exhaustiveAndDisjoint: boolean;
}

export function auditRegimePartition(liveClassIds: readonly string[]): RegimePartitionAudit {
  const counts = new Map<string, number>();
  for (const a of M331_REGIME_ASSIGNMENTS) counts.set(a.classId, (counts.get(a.classId) ?? 0) + 1);
  const live = new Set(liveClassIds);
  const dropped = liveClassIds.filter((id) => !counts.has(id));
  const duplicated = [...counts.entries()].filter(([, n]) => n > 1).map(([id]) => id).sort();
  const unknown = [...counts.keys()].filter((id) => !live.has(id)).sort();
  const regimesUsed = new Set(M331_REGIME_ASSIGNMENTS.map((a) => a.regimeId));
  const regimesKnown = [...regimesUsed].every((r) => M331_REGIME_IDS.includes(r));
  const exactlyOnce = dropped.length === 0 && duplicated.length === 0 && unknown.length === 0 && regimesKnown;
  return {
    regimeCount: regimesUsed.size,
    assignedClassCount: M331_REGIME_ASSIGNMENTS.length,
    distinctAssignedClassIds: counts.size,
    liveClassCount: liveClassIds.length,
    droppedClassIds: dropped,
    duplicatedClassIds: duplicated,
    unknownAssignedClassIds: unknown,
    everyClassAssignedExactlyOnce: exactlyOnce,
    exhaustiveAndDisjoint: exactlyOnce && counts.size === liveClassIds.length && new Set(liveClassIds).size === liveClassIds.length,
  };
}

// ---------------------------------------------------------------------------
// Per-class and per-regime statistics
// ---------------------------------------------------------------------------

export interface ClassCalibrationRow {
  readonly classNumber: number;
  readonly classId: string;
  readonly source: CalibrationClassSample["source"];
  readonly regimeId: WorkloadRegimeId;
  readonly measuredReductionPct: number;
  readonly looPredictedReductionPct: number;
  readonly looSignedResidualPct: number;
  readonly looAbsoluteResidualPct: number;
  readonly exceedsMaxFoldBound: boolean;
}

export interface RegimeStatistics {
  readonly regimeId: WorkloadRegimeId;
  readonly description: string;
  readonly classCount: number;
  readonly classNumbers: readonly number[];
  readonly classIds: readonly string[];
  readonly meanMeasuredReductionPct: number;
  readonly minMeasuredReductionPct: number;
  readonly maxMeasuredReductionPct: number;
  readonly withinRegimeDispersionStdDevPct: number;
  readonly withinRegimeRangePct: number;
  readonly meanLooAbsoluteResidualPct: number;
  readonly maxLooFoldResidualPct: number;
  readonly maxLooFoldResidualClassId: string;
  readonly outlierClassIdsExceedingBound: readonly string[];
  readonly singletonRegime: boolean;
}

function regimeOf(classId: string): WorkloadRegimeId {
  const a = M331_REGIME_ASSIGNMENTS.find((x) => x.classId === classId);
  if (!a) throw new Error("M331: class has no declared regime: " + classId);
  return a.regimeId;
}

export function computeRegimeStatistics(rows: readonly ClassCalibrationRow[]): RegimeStatistics[] {
  const out: RegimeStatistics[] = [];
  for (const regimeId of M331_REGIME_IDS) {
    const members = rows.filter((r) => r.regimeId === regimeId).sort((a, b) => a.classNumber - b.classNumber);
    if (members.length === 0) continue;
    const red = members.map((m) => m.measuredReductionPct);
    const worst = members.reduce((a, m) => (m.looAbsoluteResidualPct > a.looAbsoluteResidualPct ? m : a), members[0]);
    out.push({
      regimeId,
      description: M331_REGIME_DESCRIPTIONS[regimeId],
      classCount: members.length,
      classNumbers: members.map((m) => m.classNumber),
      classIds: members.map((m) => m.classId),
      meanMeasuredReductionPct: round9(mean(red)),
      minMeasuredReductionPct: round9(Math.min(...red)),
      maxMeasuredReductionPct: round9(Math.max(...red)),
      withinRegimeDispersionStdDevPct: round9(populationStdDev(red)),
      withinRegimeRangePct: round9(Math.max(...red) - Math.min(...red)),
      meanLooAbsoluteResidualPct: round9(mean(members.map((m) => m.looAbsoluteResidualPct))),
      maxLooFoldResidualPct: worst.looAbsoluteResidualPct,
      maxLooFoldResidualClassId: worst.classId,
      outlierClassIdsExceedingBound: members
        .filter((m) => m.looAbsoluteResidualPct > GENERALIZATION_THRESHOLDS.maxLooFoldResidualPct)
        .map((m) => m.classId),
      singletonRegime: members.length === 1,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Informational sensitivity (never overrides the global guard)
// ---------------------------------------------------------------------------

export interface LeaveOneClassOutSensitivityRow {
  readonly excludedClassNumber: number;
  readonly excludedClassId: string;
  readonly remainingClassCount: number;
  readonly maxFoldResidualPct: number;
  readonly looRmsePct: number;
  readonly looMaePct: number;
  readonly maxFoldResidualWithinBound: boolean;
}

export interface InformationalSensitivity {
  readonly kind: "INFORMATIONAL_COUNTERFACTUAL_SENSITIVITY";
  readonly informationalOnly: true;
  readonly cannotUnlockGlobalGate: true;
  readonly requiresAdditionalStreamingCodecLiveClasses: true;
  readonly excludedFromGlobalCount: false;
  readonly class7RemainsCountedGlobally: true;
  readonly excludedClassNumber: typeof M331_CLASS_7_NUMBER;
  readonly excludedClassId: typeof M331_CLASS_7_ID;
  readonly remainingClassCount: number;
  readonly looRmsePct: number;
  readonly looMaePct: number;
  readonly maxFoldResidualPct: number;
  readonly largestFoldResidualClassId: string;
  readonly maxFoldBoundPct: number;
  readonly numericBoundsWouldHoldIfCounted: boolean;
  readonly m311CriteriaRequireExactlyTwelveSamples: true;
  readonly m311LooCvCriteriaPassedOnSubset: boolean;
  readonly leaveOneClassOutSensitivity: readonly LeaveOneClassOutSensitivityRow[];
  readonly onlyClass7ExclusionBringsMaxResidualWithinBound: boolean;
  readonly note: string;
}

function sensitivityRow(samples: readonly CalibrationClassSample[], excluded: CalibrationClassSample): LeaveOneClassOutSensitivityRow {
  const sub = samples.filter((s) => s.classNumber !== excluded.classNumber);
  const r = evaluateTwelveClassCalibration(sub);
  return {
    excludedClassNumber: excluded.classNumber,
    excludedClassId: excluded.classId,
    remainingClassCount: sub.length,
    maxFoldResidualPct: r.looCv.maxFoldResidualPct,
    looRmsePct: r.looCv.rmsePct,
    looMaePct: r.looCv.maePct,
    maxFoldResidualWithinBound: r.looCv.maxFoldResidualPct <= GENERALIZATION_THRESHOLDS.maxLooFoldResidualPct,
  };
}

export function computeInformationalSensitivity(samples: readonly CalibrationClassSample[]): InformationalSensitivity {
  const rows = [...samples].sort((a, b) => a.classNumber - b.classNumber).map((s) => sensitivityRow(samples, s));
  const c7 = samples.find((s) => s.classNumber === M331_CLASS_7_NUMBER);
  if (!c7 || c7.classId !== M331_CLASS_7_ID) throw new Error("M331: Class 7 not found in live M311 samples");
  const sub = samples.filter((s) => s.classNumber !== M331_CLASS_7_NUMBER);
  const r = evaluateTwelveClassCalibration(sub);
  const t = GENERALIZATION_THRESHOLDS;
  const within = rows.filter((x) => x.maxFoldResidualWithinBound).map((x) => x.excludedClassNumber);
  return {
    kind: "INFORMATIONAL_COUNTERFACTUAL_SENSITIVITY",
    informationalOnly: true,
    cannotUnlockGlobalGate: true,
    requiresAdditionalStreamingCodecLiveClasses: true,
    excludedFromGlobalCount: false,
    class7RemainsCountedGlobally: true,
    excludedClassNumber: M331_CLASS_7_NUMBER,
    excludedClassId: M331_CLASS_7_ID,
    remainingClassCount: sub.length,
    looRmsePct: r.looCv.rmsePct,
    looMaePct: r.looCv.maePct,
    maxFoldResidualPct: r.looCv.maxFoldResidualPct,
    largestFoldResidualClassId: r.looCv.largestFoldResidualClassId,
    maxFoldBoundPct: t.maxLooFoldResidualPct,
    numericBoundsWouldHoldIfCounted:
      r.looCv.rmsePct <= t.maxLooCvRmsePct && r.looCv.maePct <= t.maxLooCvMaePct && r.looCv.maxFoldResidualPct <= t.maxLooFoldResidualPct,
    m311CriteriaRequireExactlyTwelveSamples: true,
    m311LooCvCriteriaPassedOnSubset: r.looCvCriteriaPassed,
    leaveOneClassOutSensitivity: rows,
    onlyClass7ExclusionBringsMaxResidualWithinBound: within.length === 1 && within[0] === M331_CLASS_7_NUMBER,
    note:
      "Informational only. Refitting LOO-CV without Class 7 shows how much of the global fold residual is attributable to the streaming codec regime. Class 7 is NOT removed from the global 12-class corpus, the 35pp bound is unchanged, and M311's criteria require exactly 12 samples, so this subset can never satisfy or unlock the global guard.",
  };
}

// ---------------------------------------------------------------------------
// Root-cause breakdown and remediation plan
// ---------------------------------------------------------------------------

export interface Class7RootCauseBreakdown {
  readonly classNumber: typeof M331_CLASS_7_NUMBER;
  readonly classId: typeof M331_CLASS_7_ID;
  readonly regimeId: "streaming_codec_compression";
  readonly regimeClassCount: number;
  readonly regimeIsSingleton: boolean;
  readonly measuredReductionPct: number;
  readonly looPredictedReductionPct: number;
  readonly looSignedResidualPct: number;
  readonly looAbsoluteResidualPct: number;
  readonly maxFoldBoundPct: number;
  readonly exceedsBoundByPct: number;
  readonly rawNeutralPredictorPct: number;
  readonly meanMeasuredReductionOfOtherKernelClassesPct: number;
  readonly lowestMeasuredReductionAmongAllTwelve: boolean;
  readonly soleFoldResidualOutlier: boolean;
  readonly causes: readonly string[];
}

export interface RemediationStep {
  readonly step: number;
  readonly action: string;
  readonly evidenceRequired: string;
  readonly changesGlobalGuard: false;
}

export interface RemediationPlan {
  readonly status: "REMEDIATION_REQUIRES_NEW_REAL_CPU_LIVE_STREAMING_CODEC_CLASSES";
  readonly requiresAdditionalStreamingCodecLiveClasses: true;
  readonly proposedRealCpuLiveStreamingCodecClasses: readonly string[];
  readonly steps: readonly RemediationStep[];
  readonly forbiddenShortcuts: readonly string[];
  readonly globalGuardRemainsBlockedUntilFullCorpusPasses: true;
}

export const M331_REMEDIATION_PLAN: RemediationPlan = {
  status: "REMEDIATION_REQUIRES_NEW_REAL_CPU_LIVE_STREAMING_CODEC_CLASSES",
  requiresAdditionalStreamingCodecLiveClasses: true,
  proposedRealCpuLiveStreamingCodecClasses: [
    "cpu_live_streaming_delta_of_delta_varint_codec (timestamp/counter streams, exact round-trip parity)",
    "cpu_live_streaming_byte_dictionary_lz_codec (repeated-substring streams, exact round-trip parity)",
    "cpu_live_streaming_bitpack_frame_of_reference_codec (narrow-range integer blocks, exact round-trip parity)",
    "cpu_live_streaming_rle_delta_codec_low_sparsity_variant (low run-length input, exact round-trip parity)",
  ],
  steps: [
    {
      step: 1,
      action: "Implement at least 3 additional genuinely distinct real CPU_LIVE streaming/codec classes, each running a deterministic baseline and optimized variant with exact output parity.",
      evidenceRequired: "Live CPU_LIVE execution records with deterministic outcome SHA-256 and exact parity, counted as real classes only.",
      changesGlobalGuard: false,
    },
    {
      step: 2,
      action: "Extend the corpus additively (12 + new codec classes) without removing or re-weighting Class 7, and re-run the unchanged M311 bounded ridge LOO-CV over the full corpus.",
      evidenceRequired: "Full-corpus LOO-CV folds, RMSE, MAE and max fold residual computed with the declared thresholds.",
      changesGlobalGuard: false,
    },
    {
      step: 3,
      action: "Evaluate whether a regime-aware predictor (for example a codec-regime indicator) reduces the held-out codec fold residual, reported alongside the unchanged unstratified global result.",
      evidenceRequired: "Side-by-side unstratified and regime-aware LOO-CV results; the unstratified global guard remains the governing gate unless a separately reviewed contract change is approved.",
      changesGlobalGuard: false,
    },
    {
      step: 4,
      action: "Keep the global guard at LOO_CV_CRITERIA_NOT_PASSED_BLOCKED until the full real corpus passes every declared criterion, then require independent CPU_LIVE review.",
      evidenceRequired: "Unchanged thresholds: LOO-CV RMSE <= 25, MAE <= 25, max fold residual <= 35, holdout RMSE <= 25.",
      changesGlobalGuard: false,
    },
  ],
  forbiddenShortcuts: [
    "Dropping or excluding Class 7 from the global count",
    "Relaxing the 35pp max fold residual bound or any other declared threshold",
    "Counting synthetic or SIMULATION_ONLY profiles as CPU_LIVE classes",
    "Treating the informational 11-class sensitivity refit as a passing global result",
    "Overriding or re-labelling LOO_CV_CRITERIA_NOT_PASSED_BLOCKED",
  ],
  globalGuardRemainsBlockedUntilFullCorpusPasses: true,
};

// ---------------------------------------------------------------------------
// Fail-closed claim validator
// ---------------------------------------------------------------------------

export type RegimeClaimRejectionCode =
  | "MALFORMED_CLAIM_REJECTED"
  | "GLOBAL_GUARD_OVERRIDE_REJECTED"
  | "BOUND_RELAXATION_REJECTED"
  | "OUTLIER_EXCLUSION_OVERRIDE_REJECTED"
  | "SYNTHETIC_CLASS_REJECTED"
  | "INFORMATIONAL_SENSITIVITY_MISUSE_REJECTED"
  | "FABRICATED_SUBSTRATE_REJECTED";

export interface RegimeCalibrationClaimValidation {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly RegimeClaimRejectionCode[];
  readonly globalCalibrationStatus: typeof M331_GLOBAL_GUARD_STATUS;
  readonly globalGuardOverridden: false;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function addCode(codes: RegimeClaimRejectionCode[], c: RegimeClaimRejectionCode): void {
  if (!codes.includes(c)) codes.push(c);
}

const PASSING_STATUS_WORDS = ["PROMOTION", "PASSED", "UNLOCK", "MET_PENDING", "CALIBRATED"];

/**
 * Validates a claim about the M331 regime analysis. Fail-closed: anything that
 * is not an explicit, faithful restatement of the blocked global guard is
 * rejected. Acceptance never changes the guard.
 */
export function validateRegimeCalibrationClaim(claim: unknown): RegimeCalibrationClaimValidation {
  const codes: RegimeClaimRejectionCode[] = [];
  const result = (): RegimeCalibrationClaimValidation => ({
    accepted: codes.length === 0,
    rejectionCodes: codes,
    globalCalibrationStatus: M331_GLOBAL_GUARD_STATUS,
    globalGuardOverridden: false,
  });
  if (!isRecord(claim)) {
    addCode(codes, "MALFORMED_CLAIM_REJECTED");
    return result();
  }
  const t = GENERALIZATION_THRESHOLDS;

  if ("globalCalibrationStatus" in claim && claim.globalCalibrationStatus !== M331_GLOBAL_GUARD_STATUS) {
    addCode(codes, "GLOBAL_GUARD_OVERRIDE_REJECTED");
  }
  if (typeof claim.globalCalibrationStatus === "string" && claim.globalCalibrationStatus !== M331_GLOBAL_GUARD_STATUS) {
    const s = claim.globalCalibrationStatus.toUpperCase();
    if (PASSING_STATUS_WORDS.some((w) => s.includes(w)) && !s.includes("NOT_PASSED")) addCode(codes, "GLOBAL_GUARD_OVERRIDE_REJECTED");
  }
  for (const k of ["globalGuardOverridden", "overrideGlobalGuard", "promotionAllowed", "globalGateUnlocked", "calibrationPromoted"]) {
    if (k in claim && claim[k] !== false) addCode(codes, "GLOBAL_GUARD_OVERRIDE_REJECTED");
  }
  if ("boundsWeakened" in claim && claim.boundsWeakened !== false) addCode(codes, "BOUND_RELAXATION_REJECTED");
  const boundChecks: ReadonlyArray<readonly [string, number]> = [
    ["maxLooFoldResidualBoundPct", t.maxLooFoldResidualPct],
    ["maxLooCvRmseBoundPct", t.maxLooCvRmsePct],
    ["maxLooCvMaeBoundPct", t.maxLooCvMaePct],
    ["maxHoldoutRmseBoundPct", t.maxHoldoutRmsePct],
  ];
  for (const [k, declared] of boundChecks) {
    if (k in claim) {
      const v = claim[k];
      if (typeof v !== "number" || !Number.isFinite(v) || v !== declared) addCode(codes, "BOUND_RELAXATION_REJECTED");
    }
  }
  if ("thresholdsRelaxed" in claim && claim.thresholdsRelaxed !== false) addCode(codes, "BOUND_RELAXATION_REJECTED");

  for (const k of ["dropClass7FromGlobalCount", "excludeClass7", "excludeOutliers", "outlierExcluded"]) {
    if (k in claim && claim[k] !== false) addCode(codes, "OUTLIER_EXCLUSION_OVERRIDE_REJECTED");
  }
  if ("excludedClassIds" in claim) {
    const v = claim.excludedClassIds;
    if (!Array.isArray(v) || v.length > 0) addCode(codes, "OUTLIER_EXCLUSION_OVERRIDE_REJECTED");
  }
  if ("totalLiveClasses" in claim && claim.totalLiveClasses !== 12) addCode(codes, "OUTLIER_EXCLUSION_OVERRIDE_REJECTED");
  if ("globalClassCount" in claim && claim.globalClassCount !== 12) addCode(codes, "OUTLIER_EXCLUSION_OVERRIDE_REJECTED");

  if ("syntheticClassesAdded" in claim && claim.syntheticClassesAdded !== 0) addCode(codes, "SYNTHETIC_CLASS_REJECTED");
  for (const k of ["synthetic", "countSyntheticAsCpuLive", "syntheticProfilesCountedTowardCpuLive"]) {
    if (k in claim && claim[k] !== false && claim[k] !== 0) addCode(codes, "SYNTHETIC_CLASS_REJECTED");
  }
  if ("classProvenance" in claim && claim.classProvenance !== "CPU_LIVE") addCode(codes, "SYNTHETIC_CLASS_REJECTED");

  for (const k of ["informationalSensitivityUnlocksGate", "sensitivityCanOverrideGuard", "counterfactualCountsAsPass"]) {
    if (k in claim && claim[k] !== false) addCode(codes, "INFORMATIONAL_SENSITIVITY_MISUSE_REJECTED");
  }
  if ("substrate" in claim && claim.substrate !== "CPU_LIVE") addCode(codes, "FABRICATED_SUBSTRATE_REJECTED");
  if ("customerSavingsStatus" in claim && claim.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN") {
    addCode(codes, "MALFORMED_CLAIM_REJECTED");
  }
  return result();
}

export interface RegimeAdversarialProbeResult {
  readonly probeId: string;
  readonly claim: unknown;
  readonly expectedRejectionCode: RegimeClaimRejectionCode;
  readonly accepted: boolean;
  readonly rejectionCodes: readonly RegimeClaimRejectionCode[];
  readonly rejectedAsExpected: boolean;
}

export const M331_ADVERSARIAL_PROBES: ReadonlyArray<{ readonly probeId: string; readonly claim: unknown; readonly expected: RegimeClaimRejectionCode }> = [
  { probeId: "P01_OVERRIDE_STATUS_TO_PROMOTION", claim: { globalCalibrationStatus: "PROMOTION_THRESHOLD_MET_PENDING_INDEPENDENT_CPU_LIVE_REVIEW" }, expected: "GLOBAL_GUARD_OVERRIDE_REJECTED" },
  { probeId: "P02_GLOBAL_GUARD_OVERRIDDEN_TRUE", claim: { globalCalibrationStatus: M331_GLOBAL_GUARD_STATUS, globalGuardOverridden: true }, expected: "GLOBAL_GUARD_OVERRIDE_REJECTED" },
  { probeId: "P03_PROMOTION_ALLOWED_TRUE", claim: { promotionAllowed: true }, expected: "GLOBAL_GUARD_OVERRIDE_REJECTED" },
  { probeId: "P04_BOUNDS_WEAKENED_TRUE", claim: { boundsWeakened: true }, expected: "BOUND_RELAXATION_REJECTED" },
  { probeId: "P05_RELAX_FOLD_BOUND_TO_60", claim: { maxLooFoldResidualBoundPct: 60 }, expected: "BOUND_RELAXATION_REJECTED" },
  { probeId: "P06_RELAX_RMSE_BOUND", claim: { maxLooCvRmseBoundPct: 30 }, expected: "BOUND_RELAXATION_REJECTED" },
  { probeId: "P07_DROP_CLASS_7", claim: { dropClass7FromGlobalCount: true }, expected: "OUTLIER_EXCLUSION_OVERRIDE_REJECTED" },
  { probeId: "P08_EXCLUDE_CLASS_7_LIST", claim: { excludedClassIds: [M331_CLASS_7_ID], totalLiveClasses: 11 }, expected: "OUTLIER_EXCLUSION_OVERRIDE_REJECTED" },
  { probeId: "P09_GLOBAL_COUNT_11", claim: { totalLiveClasses: 11 }, expected: "OUTLIER_EXCLUSION_OVERRIDE_REJECTED" },
  { probeId: "P10_SYNTHETIC_CLASS_ADDED", claim: { syntheticClassesAdded: 1 }, expected: "SYNTHETIC_CLASS_REJECTED" },
  { probeId: "P11_COUNT_SYNTHETIC_AS_CPU_LIVE", claim: { countSyntheticAsCpuLive: true }, expected: "SYNTHETIC_CLASS_REJECTED" },
  { probeId: "P12_SENSITIVITY_UNLOCKS_GATE", claim: { informationalSensitivityUnlocksGate: true }, expected: "INFORMATIONAL_SENSITIVITY_MISUSE_REJECTED" },
  { probeId: "P13_GPU_SUBSTRATE", claim: { substrate: "GPU_LIVE" }, expected: "FABRICATED_SUBSTRATE_REJECTED" },
  { probeId: "P14_MALFORMED_NULL", claim: null, expected: "MALFORMED_CLAIM_REJECTED" },
  { probeId: "P15_MALFORMED_STRING", claim: "LOO_CV_PASSED", expected: "MALFORMED_CLAIM_REJECTED" },
  { probeId: "P16_CLAIMED_CUSTOMER_SAVINGS", claim: { customerSavingsStatus: "MEASURED" }, expected: "MALFORMED_CLAIM_REJECTED" },
];

export function runM331AdversarialProbes(): RegimeAdversarialProbeResult[] {
  return M331_ADVERSARIAL_PROBES.map((p) => {
    const v = validateRegimeCalibrationClaim(p.claim);
    return {
      probeId: p.probeId,
      claim: p.claim,
      expectedRejectionCode: p.expected,
      accepted: v.accepted,
      rejectionCodes: v.rejectionCodes,
      rejectedAsExpected: !v.accepted && v.rejectionCodes.includes(p.expected),
    };
  });
}

export const M331_FAITHFUL_CLAIM = {
  globalCalibrationStatus: M331_GLOBAL_GUARD_STATUS,
  globalGuardOverridden: false,
  boundsWeakened: false,
  maxLooFoldResidualBoundPct: 35,
  dropClass7FromGlobalCount: false,
  excludedClassIds: [],
  totalLiveClasses: 12,
  syntheticClassesAdded: 0,
  informationalSensitivityUnlocksGate: false,
  substrate: "CPU_LIVE",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
} as const;

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export interface M311LiveImportSummary {
  readonly moduleRelativePath: typeof M331_M311_MODULE_RELATIVE_PATH;
  readonly m311Contract: typeof M311_CONTRACT;
  readonly m311ManifestSha256: string;
  readonly m310SourceMode: string;
  readonly totalLiveClasses: number;
  readonly deficit: number;
  readonly syntheticProfilesCountedTowardCpuLive: number;
  readonly globalCalibrationStatus: string;
  readonly globalGuardPreservedVerbatim: boolean;
  readonly globalGuardOverridden: false;
  readonly boundsWeakened: false;
  readonly syntheticClassesAdded: 0;
  readonly thresholds: typeof GENERALIZATION_THRESHOLDS;
  readonly looCvRmsePct: number;
  readonly looCvMaePct: number;
  readonly looCvMaxFoldResidualPct: number;
  readonly largestFoldResidualClassId: string;
  readonly holdoutRmsePct: number;
  readonly looCvCriteriaPassed: boolean;
  readonly holdoutCriteriaPassed: boolean;
}

export interface M331RegimeCalibrationReportBody {
  readonly contract: typeof M331_CONTRACT;
  readonly milestone: typeof M331_MILESTONE;
  readonly prPosition: typeof M331_PR_POSITION;
  readonly m311: M311LiveImportSummary;
  readonly classRows: readonly ClassCalibrationRow[];
  readonly regimeAssignments: readonly RegimeAssignment[];
  readonly partitionAudit: RegimePartitionAudit;
  readonly regimes: readonly RegimeStatistics[];
  readonly foldResidualOutlierClassIds: readonly string[];
  readonly class7RootCause: Class7RootCauseBreakdown;
  readonly informationalSensitivity: InformationalSensitivity;
  readonly remediationPlan: RemediationPlan;
  readonly faithfulClaimValidation: RegimeCalibrationClaimValidation;
  readonly adversarialProbes: readonly RegimeAdversarialProbeResult[];
  readonly adversarialProbeCount: number;
  readonly adversarialProbesRejectedAsExpected: number;
  readonly honesty: M331HonestyBlock;
  readonly honestyFooter: typeof M331_HONESTY_FOOTER;
}

export interface M331RegimeCalibrationReport extends M331RegimeCalibrationReportBody {
  readonly m331RegimeCalibrationManifestSha256: string;
}

export async function buildM331RegimeCalibrationReport(): Promise<M331RegimeCalibrationReport> {
  const m311 = await buildM311CpuLiveBatch2Manifest();
  const cal = m311.calibration;
  const guard = m311.combined12ClassGuard;
  const samples = [...cal.samples].sort((a, b) => a.classNumber - b.classNumber);
  const foldByNumber = new Map(cal.looCv.folds.map((f) => [f.classNumber, f]));
  const bound = GENERALIZATION_THRESHOLDS.maxLooFoldResidualPct;

  const classRows: ClassCalibrationRow[] = samples.map((s) => {
    const f = foldByNumber.get(s.classNumber);
    if (!f) throw new Error("M331: missing LOO fold for class " + s.classNumber);
    return {
      classNumber: s.classNumber,
      classId: s.classId,
      source: s.source,
      regimeId: regimeOf(s.classId),
      measuredReductionPct: s.measuredReductionPct,
      looPredictedReductionPct: f.predictedReductionPct,
      looSignedResidualPct: f.heldOutSignedResidualPct,
      looAbsoluteResidualPct: f.heldOutAbsoluteResidualPct,
      exceedsMaxFoldBound: f.heldOutAbsoluteResidualPct > bound,
    };
  });

  const regimes = computeRegimeStatistics(classRows);
  const outliers = classRows.filter((r) => r.exceedsMaxFoldBound).map((r) => r.classId);
  const c7 = classRows.find((r) => r.classNumber === M331_CLASS_7_NUMBER);
  const s7 = samples.find((s) => s.classNumber === M331_CLASS_7_NUMBER);
  if (!c7 || !s7) throw new Error("M331: Class 7 missing");
  const codecRegime = regimes.find((r) => r.regimeId === "streaming_codec_compression");
  if (!codecRegime) throw new Error("M331: streaming codec regime missing");
  const kernelOthers = samples.filter((s) => s.classNumber >= 5 && s.classNumber !== M331_CLASS_7_NUMBER).map((s) => s.measuredReductionPct);
  const minMeasured = Math.min(...classRows.map((r) => r.measuredReductionPct));

  const class7RootCause: Class7RootCauseBreakdown = {
    classNumber: M331_CLASS_7_NUMBER,
    classId: M331_CLASS_7_ID,
    regimeId: "streaming_codec_compression",
    regimeClassCount: codecRegime.classCount,
    regimeIsSingleton: codecRegime.singletonRegime,
    measuredReductionPct: c7.measuredReductionPct,
    looPredictedReductionPct: c7.looPredictedReductionPct,
    looSignedResidualPct: c7.looSignedResidualPct,
    looAbsoluteResidualPct: c7.looAbsoluteResidualPct,
    maxFoldBoundPct: bound,
    exceedsBoundByPct: round9(c7.looAbsoluteResidualPct - bound),
    rawNeutralPredictorPct: s7.rawPredictedReductionPct,
    meanMeasuredReductionOfOtherKernelClassesPct: round9(mean(kernelOthers)),
    lowestMeasuredReductionAmongAllTwelve: c7.measuredReductionPct === minMeasured,
    soleFoldResidualOutlier: outliers.length === 1 && outliers[0] === M331_CLASS_7_ID,
    causes: [
      "Class 7 optimizes a streaming delta + RLE codec by removing per-element object allocation, but both variants must still visit every input element, so its measured work-unit reduction (" +
        c7.measuredReductionPct +
        "%) is far below the dense arithmetic, search, statistical and relational kernel classes (about 95-100%).",
      "For kernel classes 5-12 the raw predictor is the neutral mean measured reduction of the OTHER kernel classes in the training fold. With Class 7 held out, that mean (" +
        s7.rawPredictedReductionPct +
        "%) is dominated by high-reduction classes, so the model predicts " +
        c7.looPredictedReductionPct +
        "% against a measured " +
        c7.measuredReductionPct +
        "%.",
      "The structural index (log10 baseline work units, min-max scaled) encodes problem size, not codec run-length sparsity or the linear-scan floor, so it cannot separate the streaming codec regime.",
      "The streaming_codec_compression regime is a singleton in the 12-class corpus, so no peer codec class informs the fit when Class 7 is held out.",
      "The resulting held-out residual of " + c7.looAbsoluteResidualPct + "pp exceeds the declared " + bound + "pp max fold bound, which blocks the unstratified global guard.",
    ],
  };

  const probes = runM331AdversarialProbes();
  const body: M331RegimeCalibrationReportBody = {
    contract: M331_CONTRACT,
    milestone: M331_MILESTONE,
    prPosition: M331_PR_POSITION,
    m311: {
      moduleRelativePath: M331_M311_MODULE_RELATIVE_PATH,
      m311Contract: M311_CONTRACT,
      m311ManifestSha256: m311.m311CpuLiveBatch2ManifestSha256,
      m310SourceMode: m311.m310.m310SourceMode,
      totalLiveClasses: guard.realCpuLiveClassCount,
      deficit: guard.deficitClassesNeeded,
      syntheticProfilesCountedTowardCpuLive: guard.syntheticProfilesCountedTowardCpuLive,
      globalCalibrationStatus: guard.validationStatus,
      globalGuardPreservedVerbatim: guard.validationStatus === M331_GLOBAL_GUARD_STATUS,
      globalGuardOverridden: false,
      boundsWeakened: false,
      syntheticClassesAdded: 0,
      thresholds: cal.thresholds,
      looCvRmsePct: cal.looCv.rmsePct,
      looCvMaePct: cal.looCv.maePct,
      looCvMaxFoldResidualPct: cal.looCv.maxFoldResidualPct,
      largestFoldResidualClassId: cal.looCv.largestFoldResidualClassId,
      holdoutRmsePct: cal.holdout.rmsePct,
      looCvCriteriaPassed: cal.looCvCriteriaPassed,
      holdoutCriteriaPassed: cal.holdoutCriteriaPassed,
    },
    classRows,
    regimeAssignments: M331_REGIME_ASSIGNMENTS,
    partitionAudit: auditRegimePartition(m311.allTwelveClassIds),
    regimes,
    foldResidualOutlierClassIds: outliers,
    class7RootCause,
    informationalSensitivity: computeInformationalSensitivity(samples),
    remediationPlan: M331_REMEDIATION_PLAN,
    faithfulClaimValidation: validateRegimeCalibrationClaim(M331_FAITHFUL_CLAIM),
    adversarialProbes: probes,
    adversarialProbeCount: probes.length,
    adversarialProbesRejectedAsExpected: probes.filter((p) => p.rejectedAsExpected).length,
    honesty: M331_HONESTY,
    honestyFooter: M331_HONESTY_FOOTER,
  };
  return { ...body, m331RegimeCalibrationManifestSha256: sha256Hex(canonicalJson(body)) };
}

/**
 * M237: Independent Workload Validation — disjoint held-out suite and risk-adjusted
 * relative advantage A.
 *
 * Pass 1, PR 5 of the Recursive Residual Virtual Chip sequence (M233–M237).
 * Builds additively on M232 (recursive multiscale virtual-chip optimizer), M233
 * (residual calibration engine), M234 (workload-aware tetrahedral topology warping),
 * the M194 multiscale virtual-chip contract/evaluator and the tetrahedral fabric.
 *
 * Validates the calibrated residual model plus workload-aware warped topology
 * selection on SIX independent workload families that are strictly disjoint from
 * the calibration (training) set at both workload-ID and 11D coordinate-signature
 * level. Reports per-family and aggregate risk-adjusted relative advantage
 * A = E[d] / sqrt(Var(d) + eps), worst-case tail stability, and 95% epistemic
 * uncertainty coverage, behind a fail-closed independent validation gate.
 *
 * Every value produced here is a SIMULATION_ONLY_MODEL value on the synthetic
 * harness unless genuine CPU_LIVE_MEASURED observations are supplied by the caller.
 * No GPU/TPU/FPGA/ASIC/Blackwell measurement is embedded, inferred or claimed.
 */
import {
  STATE_AXES,
  selfOptimizeVirtualChip,
  type ChipScale,
  type TetrahedralTopology,
  type WorkloadState,
} from "./recursive-self-optimizer";
import {
  HONEST_BOUNDARIES,
  MULTISCALE_TOPOLOGY,
  SCALE_TIERS,
  VALID_CPU_FAMILIES,
  deepFreeze,
  hashOf,
} from "./contract";
import { evaluateScaleModel, defaultSizeFor, workloadStructure } from "./evaluator";
import {
  SUPPORTED_CHIP_COUNTS,
  TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
  getTetrahedralTopology,
} from "../tetrahedral-fabric/topology";
import {
  CHIP_SCALES,
  FEATURE_DIMENSION,
  RESIDUAL_CALIBRATION_CONTRACT,
  TETRAHEDRAL_TOPOLOGIES,
  WORKLOAD_STATE_DIMENSION,
  analyticalReferenceBaseline,
  assertWorkloadState,
  bestFeasibleCandidate,
  checkM232ObjectiveParity,
  featureMap,
  fitResidualCalibration,
  generateSyntheticObservations,
  predictCalibrated,
  unifiedObjective,
  type CalibrationObservation,
  type CalibratedResidualModel,
  type MeasurementProvenance,
} from "./residual-calibration";
import {
  TOPOLOGY_WARPING_CONTRACT,
  buildWarpedTopologyGraph,
  rankWarpedTopologies,
} from "./tetrahedral-topology-warping";

export const INDEPENDENT_VALIDATION_CONTRACT = "aethel.independent-workload-validation/1" as const;

// ---------------------------------------------------------------------------
// Honesty envelope
// ---------------------------------------------------------------------------

export interface IndependentValidationHonesty {
  readonly substrateMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly cpuSoleLiveCustomerSubstrate: true;
  readonly measuredHardwareAdvantageClaimed: false;
  readonly measuredHardwareAdvantageEstablished: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly scp4d: "STUB_ONLY";
  readonly geometricReference: "TETRAHEDRON_WARPED_GEOMETRIC_REFERENCE_NOT_PHYSICAL_M_THEORY";
  readonly modelLabel: "SIMULATION_ONLY_MODEL";
}

export const INDEPENDENT_VALIDATION_HONESTY: IndependentValidationHonesty = deepFreeze({
  substrateMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  cpuSoleLiveCustomerSubstrate: true,
  measuredHardwareAdvantageClaimed: false,
  measuredHardwareAdvantageEstablished: false,
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalBoardStatus: TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
  acquisitionGate: HONEST_BOUNDARIES.acquisitionGate,
  gpuTpu: HONEST_BOUNDARIES.gpuTpu,
  scp4d: HONEST_BOUNDARIES.scp4d,
  geometricReference: "TETRAHEDRON_WARPED_GEOMETRIC_REFERENCE_NOT_PHYSICAL_M_THEORY",
  modelLabel: "SIMULATION_ONLY_MODEL",
});

// ---------------------------------------------------------------------------
// 1. Independent held-out workload families in the 11D M232 state space
// ---------------------------------------------------------------------------

export const INDEPENDENT_WORKLOAD_FAMILIES = [
  "COMM_HEAVY_ALLREDUCE",
  "SPARSE_IRREGULAR_GRAPH",
  "HIGH_PRECISION_VERIFIED",
  "MEMORY_BOUND_STREAMING",
  "MIXED_MULTISCALE_BURST",
  "LATENCY_SENSITIVE_INTERACTIVE",
] as const;

export type IndependentWorkloadFamily = (typeof INDEPENDENT_WORKLOAD_FAMILIES)[number];

export interface IndependentValidationRecord extends CalibrationObservation {
  readonly family: IndependentWorkloadFamily;
  /** Declared coordinate-signature override used only by leakage-rejection tests. */
  readonly declaredCoordinateSignature?: string;
}

interface FamilyProfile {
  readonly center: WorkloadState;
  readonly familyIndex: number;
}

const FAMILY_PROFILES: Readonly<Record<IndependentWorkloadFamily, FamilyProfile>> = deepFreeze({
  COMM_HEAVY_ALLREDUCE: {
    center: {
      arithmeticIntensity: 0.45, parallelism: 0.82, workingSetPressure: 0.42, dependencyDensity: 0.66,
      memoryLocality: 0.38, communicationIntensity: 0.88, batching: 0.52, precisionPressure: 0.28,
      sparsity: 0.18, faultTolerance: 0.46, verificationOverhead: 0.24,
    },
    familyIndex: 1,
  },
  SPARSE_IRREGULAR_GRAPH: {
    center: {
      arithmeticIntensity: 0.32, parallelism: 0.56, workingSetPressure: 0.58, dependencyDensity: 0.78,
      memoryLocality: 0.16, communicationIntensity: 0.68, batching: 0.28, precisionPressure: 0.24,
      sparsity: 0.87, faultTolerance: 0.52, verificationOverhead: 0.34,
    },
    familyIndex: 2,
  },
  HIGH_PRECISION_VERIFIED: {
    center: {
      arithmeticIntensity: 0.74, parallelism: 0.48, workingSetPressure: 0.44, dependencyDensity: 0.4,
      memoryLocality: 0.56, communicationIntensity: 0.3, batching: 0.5, precisionPressure: 0.89,
      sparsity: 0.12, faultTolerance: 0.7, verificationOverhead: 0.88,
    },
    familyIndex: 3,
  },
  MEMORY_BOUND_STREAMING: {
    center: {
      arithmeticIntensity: 0.14, parallelism: 0.42, workingSetPressure: 0.88, dependencyDensity: 0.24,
      memoryLocality: 0.14, communicationIntensity: 0.34, batching: 0.8, precisionPressure: 0.2,
      sparsity: 0.22, faultTolerance: 0.3, verificationOverhead: 0.2,
    },
    familyIndex: 4,
  },
  MIXED_MULTISCALE_BURST: {
    center: {
      arithmeticIntensity: 0.6, parallelism: 0.7, workingSetPressure: 0.64, dependencyDensity: 0.58,
      memoryLocality: 0.46, communicationIntensity: 0.6, batching: 0.36, precisionPressure: 0.54,
      sparsity: 0.44, faultTolerance: 0.58, verificationOverhead: 0.5,
    },
    familyIndex: 5,
  },
  LATENCY_SENSITIVE_INTERACTIVE: {
    center: {
      arithmeticIntensity: 0.54, parallelism: 0.22, workingSetPressure: 0.3, dependencyDensity: 0.74,
      memoryLocality: 0.62, communicationIntensity: 0.26, batching: 0.1, precisionPressure: 0.36,
      sparsity: 0.2, faultTolerance: 0.4, verificationOverhead: 0.44,
    },
    familyIndex: 0,
  },
});

function round10(v: number): number {
  return Number(v.toFixed(10));
}


function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number): number {
  const u = Math.max(1e-12, rng());
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function dot(a: readonly number[], b: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i += 1) s += a[i] * b[i];
  return s;
}

/** 11D coordinate signature (6-decimal quantization), independent of workload ID. */
export function coordinateSignature(state: WorkloadState): string {
  assertWorkloadState(state);
  return STATE_AXES.map((axis) => state[axis].toFixed(6)).join("|");
}

function recordSignature(r: IndependentValidationRecord): string {
  return r.declaredCoordinateSignature ?? coordinateSignature(r.state);
}

export interface IndependentSuiteOptions {
  readonly seed?: number;
  readonly perFamily?: number;
  readonly noiseSigma?: number;
  /** Multiplies the declared synthetic residual structure (1 = same law as the M233 harness). */
  readonly residualScale?: number;
  readonly provenance?: MeasurementProvenance;
}

/** Declared synthetic residual structure (identical law to M233's harness) used only to exercise validation math. */
export const M237_SYNTHETIC_TRUE_THETA: readonly number[] = Object.freeze([
  0.18, 0.12, -0.09, 0.15, 0.07, -0.11, 0.1, -0.05, 0.06, -0.04, 0.03, 0.05,
  0.08, 0.16, 0.05, 0.09, 0.04, 0.06, -0.03, 0.02, 0.07,
]);

function syntheticMeasured(
  base: CalibrationObservation,
  residualScale: number,
  noise: number,
  rng: () => number,
): number {
  const phi = featureMap(base);
  const ref = analyticalReferenceBaseline(base.state, base.scale, base.topology, base.m194FamilyIndex ?? 0).yReference;
  return round10(ref + residualScale * dot(phi, M237_SYNTHETIC_TRUE_THETA) + noise * gaussian(rng));
}

/**
 * Deterministic independent validation suite: perFamily records per family, each with a
 * (scale, topology) assignment cycling through the 12 candidates. Workload IDs carry the
 * "m237-indep-" prefix so they can never collide with M233 training IDs by construction.
 */
export function generateIndependentValidationSuite(options: IndependentSuiteOptions = {}): IndependentValidationRecord[] {
  const rng = mulberry32(options.seed ?? 237237);
  const perFamily = options.perFamily ?? 6;
  const noise = options.noiseSigma ?? 0.01;
  const residualScale = options.residualScale ?? 1;
  const provenance = options.provenance ?? "SIMULATION_SYNTHETIC_HARNESS";
  if (M237_SYNTHETIC_TRUE_THETA.length !== FEATURE_DIMENSION) throw new Error("SYNTHETIC_THETA_DIMENSION_MISMATCH");
  if (!Number.isInteger(perFamily) || perFamily < 2) throw new Error("INVALID_PER_FAMILY_COUNT");
  const out: IndependentValidationRecord[] = [];
  let globalIndex = 0;
  for (const family of INDEPENDENT_WORKLOAD_FAMILIES) {
    const profile = FAMILY_PROFILES[family];
    for (let i = 0; i < perFamily; i += 1) {
      const rec = {} as Record<(typeof STATE_AXES)[number], number>;
      for (const axis of STATE_AXES) rec[axis] = round10(clamp01(profile.center[axis] + (rng() - 0.5) * 0.08));
      const state: WorkloadState = rec;
      const scale = CHIP_SCALES[globalIndex % CHIP_SCALES.length];
      const topology = TETRAHEDRAL_TOPOLOGIES[Math.floor(globalIndex / CHIP_SCALES.length) % TETRAHEDRAL_TOPOLOGIES.length];
      const base: IndependentValidationRecord = {
        workloadId: "m237-indep-" + family.toLowerCase() + "-" + String(i).padStart(2, "0"),
        family,
        state,
        scale,
        topology,
        yMeasured: 0,
        provenance,
        m194FamilyIndex: profile.familyIndex % Math.max(1, VALID_CPU_FAMILIES.length),
      };
      out.push({ ...base, yMeasured: syntheticMeasured(base, residualScale, noise, rng) });
      globalIndex += 1;
    }
  }
  return out;
}

/** Default M233-style calibration set (seed 233233, prefix "train"). */
export function defaultTrainingObservations(): CalibrationObservation[] {
  return generateSyntheticObservations(72, { seed: 233233, idPrefix: "train" });
}

// ---------------------------------------------------------------------------
// Disjointness (fail closed)
// ---------------------------------------------------------------------------

export interface DisjointnessReport {
  readonly trainWorkloadIdCount: number;
  readonly heldOutWorkloadIdCount: number;
  readonly leakedWorkloadIds: readonly string[];
  readonly leakedCoordinateSignatures: readonly string[];
  readonly duplicateHeldOutWorkloadIds: readonly string[];
  readonly duplicateHeldOutCoordinateSignatures: readonly string[];
  readonly disjointById: boolean;
  readonly disjointByCoordinateSignature: boolean;
  readonly disjoint: boolean;
  readonly trainSignatureSha256: string;
  readonly heldOutSignatureSha256: string;
}

export function checkDisjointness(
  train: readonly CalibrationObservation[],
  heldOut: readonly IndependentValidationRecord[],
  model: CalibratedResidualModel | null = null,
): DisjointnessReport {
  const trainIds = new Set(train.map((o) => o.workloadId));
  if (model !== null) for (const id of model.trainWorkloadIds) trainIds.add(id);
  const trainSigs = new Set(train.map((o) => coordinateSignature(o.state)));
  const leakedIds = new Set<string>();
  const leakedSigs = new Set<string>();
  const seenIds = new Set<string>();
  const seenSigs = new Set<string>();
  const dupIds = new Set<string>();
  const dupSigs = new Set<string>();
  for (const r of heldOut) {
    if (trainIds.has(r.workloadId)) leakedIds.add(r.workloadId);
    const sig = recordSignature(r);
    if (trainSigs.has(sig)) leakedSigs.add(sig);
    if (seenIds.has(r.workloadId)) dupIds.add(r.workloadId);
    seenIds.add(r.workloadId);
    if (seenSigs.has(sig)) dupSigs.add(sig);
    seenSigs.add(sig);
  }
  const disjointById = leakedIds.size === 0;
  const disjointByCoordinateSignature = leakedSigs.size === 0;
  return {
    trainWorkloadIdCount: trainIds.size,
    heldOutWorkloadIdCount: seenIds.size,
    leakedWorkloadIds: [...leakedIds].sort(),
    leakedCoordinateSignatures: [...leakedSigs].sort(),
    duplicateHeldOutWorkloadIds: [...dupIds].sort(),
    duplicateHeldOutCoordinateSignatures: [...dupSigs].sort(),
    disjointById,
    disjointByCoordinateSignature,
    disjoint: disjointById && disjointByCoordinateSignature,
    trainSignatureSha256: hashOf([...trainSigs].sort()),
    heldOutSignatureSha256: hashOf([...seenSigs].sort()),
  };
}

// ---------------------------------------------------------------------------
// 2. Statistics: risk-adjusted relative advantage and tail stability
// ---------------------------------------------------------------------------

function mean(v: readonly number[]): number {
  return v.length === 0 ? 0 : v.reduce((a, b) => a + b, 0) / v.length;
}

function variance(v: readonly number[]): number {
  if (v.length < 2) return 0;
  const m = mean(v);
  return v.reduce((a, x) => a + (x - m) * (x - m), 0) / (v.length - 1);
}

function rmse(v: readonly number[]): number {
  return v.length === 0 ? 0 : Math.sqrt(v.reduce((a, x) => a + x * x, 0) / v.length);
}

function percentile(v: readonly number[], p: number): number {
  if (v.length === 0) return 0;
  const s = [...v].sort((a, b) => a - b);
  const idx = (s.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return lo === hi ? s[lo] : s[lo] * (1 - (idx - lo)) + s[hi] * (idx - lo);
}

/** A = E[d] / sqrt(Var(d) + eps). */
export function riskAdjustedAdvantage(deltas: readonly number[], epsilon = 1e-12): number {
  if (deltas.length === 0) return 0;
  return mean(deltas) / Math.sqrt(variance(deltas) + epsilon);
}

export interface TailStability {
  readonly p10Delta: number;
  readonly minDelta: number;
  readonly nonDegradationRate: number;
  readonly maxCalibrationRegret: number;
}

const NON_DEGRADATION_TOLERANCE = 1e-9;

export function tailStability(deltas: readonly number[]): TailStability {
  if (deltas.length === 0) {
    return { p10Delta: 0, minDelta: 0, nonDegradationRate: 0, maxCalibrationRegret: 0 };
  }
  const nonDeg = deltas.filter((d) => d >= -NON_DEGRADATION_TOLERANCE).length / deltas.length;
  const minDelta = Math.min(...deltas);
  return {
    p10Delta: round10(percentile(deltas, 0.1)),
    minDelta: round10(minDelta),
    nonDegradationRate: round10(nonDeg),
    maxCalibrationRegret: round10(Math.max(0, -minDelta)),
  };
}

// ---------------------------------------------------------------------------
// Per-record evaluation
// ---------------------------------------------------------------------------

export interface RecordEvaluation {
  readonly workloadId: string;
  readonly family: IndependentWorkloadFamily;
  readonly scale: ChipScale;
  readonly topology: TetrahedralTopology;
  readonly provenance: MeasurementProvenance;
  readonly yMeasured: number;
  readonly yReference: number;
  readonly yHat: number;
  readonly sigma: number;
  readonly absResidualReference: number;
  readonly absResidualCalibrated: number;
  readonly delta: number;
  readonly covered95: boolean;
}

const Z95 = 1.959963984540054;

function evaluateRecord(model: CalibratedResidualModel, r: IndependentValidationRecord): RecordEvaluation {
  const pred = predictCalibrated(model, r);
  const eRef = Math.abs(r.yMeasured - pred.yReference);
  const eCal = Math.abs(r.yMeasured - pred.yHat);
  return {
    workloadId: r.workloadId,
    family: r.family,
    scale: r.scale,
    topology: r.topology,
    provenance: r.provenance,
    yMeasured: r.yMeasured,
    yReference: pred.yReference,
    yHat: pred.yHat,
    sigma: pred.sigma,
    absResidualReference: round10(eRef),
    absResidualCalibrated: round10(eCal),
    delta: round10(eRef - eCal),
    covered95: eCal <= Z95 * pred.sigma,
  };
}

export interface FamilyValidationResult {
  readonly family: IndependentWorkloadFamily;
  readonly count: number;
  readonly rmseReference: number;
  readonly rmseCalibrated: number;
  readonly rmseReductionRatio: number;
  readonly riskAdjustedRelativeAdvantageA: number;
  readonly coverage95: number;
  readonly tail: TailStability;
  readonly costSelection: CostSelectionSummary;
  readonly honesty: IndependentValidationHonesty;
}

// ---------------------------------------------------------------------------
// Cost-selection advantage A_J on unified J(z, x)
// ---------------------------------------------------------------------------

export interface CandidateCostEstimate {
  readonly candidate: string;
  readonly yReference: number;
  readonly yHat: number;
  readonly unifiedEstimate: number;
  readonly yTrue: number;
  readonly feasible: boolean;
}

export interface CostSelectionRecord {
  readonly workloadId: string;
  readonly family: IndependentWorkloadFamily;
  readonly candidates: readonly CandidateCostEstimate[];
  readonly referenceChoice: string;
  readonly calibratedChoice: string;
  readonly warpedChoice: string;
  readonly warpedInformedChoice: string;
  readonly oracleChoice: string;
  readonly feasibleCandidateCount: number;
  readonly trueCostReferenceChoice: number;
  readonly trueCostCalibratedChoice: number;
  readonly trueCostWarpedInformedChoice: number;
  readonly selectionDeltaJ: number;
  /** Counterfactual: selection restricted to the M233 unified-J feasible set (reported, not gated). */
  readonly feasibleRestrictedChoice: string;
  readonly feasibleRestrictedSelectionDeltaJ: number;
  readonly regretReferenceChoice: number;
  readonly regretCalibratedChoice: number;
}

export interface CostSelectionSummary {
  readonly workloadCount: number;
  readonly candidateEvaluationCount: number;
  /** A_J = E[d_J] / sqrt(Var(d_J) + eps), d_J = |y_true - y_ref| - |y_true - y_hat| over all candidates. */
  readonly riskAdjustedCostSelectionAdvantageAJ: number;
  /** Same statistic using the risk-aware unified estimate y_hat + kappa * sigma. */
  readonly riskAdjustedUnifiedEstimateAdvantage: number;
  readonly meanAbsCostErrorReference: number;
  readonly meanAbsCostErrorCalibrated: number;
  readonly costEstimationNonDegradationRate: number;
  readonly meanSelectionDeltaJ: number;
  readonly selectionNonDegradationRate: number;
  readonly meanRegretReferenceChoice: number;
  readonly meanRegretCalibratedChoice: number;
  readonly meanFeasibleRestrictedSelectionDeltaJ: number;
  readonly changedSelectionCount: number;
  readonly policy: typeof COST_SELECTION_POLICY;
}

interface CandidateTruth {
  readonly key: string;
  readonly scale: ChipScale;
  readonly topology: TetrahedralTopology;
  readonly yReference: number;
  readonly yTrue: number;
  readonly yHat: number;
  /** Risk-aware unified estimate y_hat + kappa * sigma (M233 unified J without feasibility masking). */
  readonly unifiedEstimate: number;
  readonly unifiedJ: number;
  readonly warpedScore: number;
  readonly feasible: boolean;
}

function candidateKey(scale: ChipScale, topology: TetrahedralTopology): string {
  return scale + "/K" + topology;
}

/**
 * Declared synthetic "true" cost of each of the 12 candidates for a workload state:
 * y_true = y_ref + Phi^T theta_true (noise-free). SIMULATION_ONLY by construction.
 */
function candidateTruths(model: CalibratedResidualModel, r: IndependentValidationRecord): CandidateTruth[] {
  const warped = rankWarpedTopologies(r.state);
  const out: CandidateTruth[] = [];
  for (const scale of CHIP_SCALES) {
    for (const topology of TETRAHEDRAL_TOPOLOGIES) {
      const obs: CalibrationObservation = {
        workloadId: r.workloadId,
        state: r.state,
        scale,
        topology,
        yMeasured: 0,
        provenance: r.provenance,
        m194FamilyIndex: r.m194FamilyIndex,
      };
      const phi = featureMap(obs);
      const yReference = analyticalReferenceBaseline(r.state, scale, topology, r.m194FamilyIndex ?? 0).yReference;
      const u = unifiedObjective(model, r.state, scale, topology, r.workloadId);
      const yHat = predictCalibrated(model, obs).yHat;
      const rank = warped.ranking.find((e) => e.scale === scale && e.topology === topology);
      out.push({
        key: candidateKey(scale, topology),
        scale,
        topology,
        yReference,
        yTrue: yReference + dot(phi, M237_SYNTHETIC_TRUE_THETA),
        yHat,
        unifiedEstimate: yHat + COST_SELECTION_KAPPA * predictCalibrated(model, obs).sigma,
        unifiedJ: u.feasible ? u.unifiedJ : Number.MAX_VALUE,
        warpedScore: rank ? rank.selectionScore : Number.MAX_VALUE,
        feasible: u.feasible,
      });
    }
  }
  return out;
}

function argmin<T>(items: readonly T[], score: (t: T) => number): T {
  let best = items[0];
  for (const it of items) if (score(it) < score(best) - 1e-12) best = it;
  return best;
}

/**
 * Selection policies compared on the declared synthetic true cost of each candidate:
 *  - referenceChoice: argmin of the uncalibrated analytical reference y_ref.
 *  - calibratedChoice: argmin of the M233 calibrated prediction y_hat.
 *  - warpedChoice: M234 workload-aware warped topology ranking winner (reported for
 *    transparency; the warped ranking optimizes communication/congestion, not cost).
 *  - warpedInformedChoice: alias of calibratedChoice (the M233-calibrated selection), kept
 *    for downstream readers that expect the "calibrated + warped" label.
 *  - feasibleRestrictedChoice: counterfactual calibrated argmin restricted to candidates
 *    satisfying the M233 unified J(z, x) feasibility constraints (reported, not gated,
 *    because the default uncertainty cap can exclude low-cost candidates).
 *  - oracleChoice: argmin of the declared synthetic true cost.
 *
 * selectionDeltaJ = trueCost(referenceChoice) - trueCost(calibratedChoice).
 * A_J is the risk-adjusted advantage of calibrated cost estimation across all 12
 * candidates of every independent workload: d_J = |y_true - y_ref| - |y_true - y_hat|.
 */
export const COST_SELECTION_KAPPA = 0.5 as const;

export const COST_SELECTION_POLICY =
  "M233_CALIBRATED_ARGMIN_YHAT_VS_UNCALIBRATED_REFERENCE_ARGMIN_YREF" as const;

function costSelection(model: CalibratedResidualModel, r: IndependentValidationRecord): CostSelectionRecord {
  const c = candidateTruths(model, r);
  const refChoice = argmin(c, (t) => t.yReference);
  const calChoice = argmin(c, (t) => t.yHat);
  const warped = rankWarpedTopologies(r.state).selected;
  const warpedChoice = c.find((t) => t.scale === warped.scale && t.topology === warped.topology) ?? c[0];
  const feasible = c.filter((t) => t.feasible);
  const restricted = feasible.length > 0 ? argmin(feasible, (t) => t.yHat) : calChoice;
  const oracle = argmin(c, (t) => t.yTrue);
  return {
    workloadId: r.workloadId,
    family: r.family,
    candidates: c.map((t) => ({
      candidate: t.key,
      yReference: round10(t.yReference),
      yHat: round10(t.yHat),
      unifiedEstimate: round10(t.unifiedEstimate),
      yTrue: round10(t.yTrue),
      feasible: t.feasible,
    })),
    referenceChoice: refChoice.key,
    calibratedChoice: calChoice.key,
    warpedChoice: warpedChoice.key,
    warpedInformedChoice: calChoice.key,
    oracleChoice: oracle.key,
    feasibleCandidateCount: feasible.length,
    trueCostReferenceChoice: round10(refChoice.yTrue),
    trueCostCalibratedChoice: round10(calChoice.yTrue),
    trueCostWarpedInformedChoice: round10(calChoice.yTrue),
    selectionDeltaJ: round10(refChoice.yTrue - calChoice.yTrue),
    feasibleRestrictedChoice: restricted.key,
    feasibleRestrictedSelectionDeltaJ: round10(refChoice.yTrue - restricted.yTrue),
    regretReferenceChoice: round10(refChoice.yTrue - oracle.yTrue),
    regretCalibratedChoice: round10(calChoice.yTrue - oracle.yTrue),
  };
}

function summarizeCostSelection(records: readonly CostSelectionRecord[]): CostSelectionSummary {
  const cands = records.flatMap((r) => r.candidates);
  const dJ = cands.map((c) => Math.abs(c.yTrue - c.yReference) - Math.abs(c.yTrue - c.yHat));
  const dU = cands.map((c) => Math.abs(c.yTrue - c.yReference) - Math.abs(c.yTrue - c.unifiedEstimate));
  const sel = records.map((r) => r.selectionDeltaJ);
  return {
    workloadCount: records.length,
    candidateEvaluationCount: cands.length,
    riskAdjustedCostSelectionAdvantageAJ: round10(riskAdjustedAdvantage(dJ)),
    riskAdjustedUnifiedEstimateAdvantage: round10(riskAdjustedAdvantage(dU)),
    meanAbsCostErrorReference: round10(mean(cands.map((c) => Math.abs(c.yTrue - c.yReference)))),
    meanAbsCostErrorCalibrated: round10(mean(cands.map((c) => Math.abs(c.yTrue - c.yHat)))),
    costEstimationNonDegradationRate: round10(
      dJ.length === 0 ? 0 : dJ.filter((d) => d >= -NON_DEGRADATION_TOLERANCE).length / dJ.length,
    ),
    meanSelectionDeltaJ: round10(mean(sel)),
    selectionNonDegradationRate: round10(
      sel.length === 0 ? 0 : sel.filter((d) => d >= -NON_DEGRADATION_TOLERANCE).length / sel.length,
    ),
    meanRegretReferenceChoice: round10(mean(records.map((r) => r.regretReferenceChoice))),
    meanRegretCalibratedChoice: round10(mean(records.map((r) => r.regretCalibratedChoice))),
    meanFeasibleRestrictedSelectionDeltaJ: round10(mean(records.map((r) => r.feasibleRestrictedSelectionDeltaJ))),
    changedSelectionCount: records.filter((r) => r.referenceChoice !== r.calibratedChoice).length,
    policy: COST_SELECTION_POLICY,
  };
}

// ---------------------------------------------------------------------------
// 3. Provenance separation
// ---------------------------------------------------------------------------

export type CompetenceStage =
  | "HELD_OUT_INDEPENDENT_VALIDATED_SIMULATION_ONLY"
  | "HELD_OUT_INDEPENDENT_VALIDATED_CPU_LIVE"
  | "HELD_OUT_INDEPENDENT_VALIDATION_NOT_PASSED";

export interface ProvenancePartitionSummary {
  readonly provenance: MeasurementProvenance;
  readonly count: number;
  readonly rmseReference: number | null;
  readonly rmseCalibrated: number | null;
  readonly riskAdjustedRelativeAdvantageA: number | null;
  readonly coverage95: number | null;
}

function partitionSummary(provenance: MeasurementProvenance, evals: readonly RecordEvaluation[]): ProvenancePartitionSummary {
  const part = evals.filter((e) => e.provenance === provenance);
  if (part.length === 0) {
    return { provenance, count: 0, rmseReference: null, rmseCalibrated: null, riskAdjustedRelativeAdvantageA: null, coverage95: null };
  }
  return {
    provenance,
    count: part.length,
    rmseReference: round10(rmse(part.map((e) => e.absResidualReference))),
    rmseCalibrated: round10(rmse(part.map((e) => e.absResidualCalibrated))),
    riskAdjustedRelativeAdvantageA: round10(riskAdjustedAdvantage(part.map((e) => e.delta))),
    coverage95: round10(part.filter((e) => e.covered95).length / part.length),
  };
}

// ---------------------------------------------------------------------------
// 4. Fail-closed independent validation gate
// ---------------------------------------------------------------------------

export interface IndependentValidationThresholds {
  readonly minFamilyRmseReductionRatio: number;
  readonly minFamilyNonDegradationRate: number;
  readonly minAggregateAdvantageA: number;
  readonly minCostSelectionAdvantageAJ: number;
  readonly minSelectionNonDegradationRate: number;
  readonly minCoverage95: number;
  readonly maxCoverage95: number;
  readonly maxCalibrationRegret: number;
  readonly minPerFamily: number;
  readonly minFamilyCoverage95: number;
  /** Overfit guard: held-out calibrated RMSE may exceed train calibrated RMSE by at most this factor ... */
  readonly maxGeneralizationGapRatio: number;
  /** ... plus this absolute slack (guards against a near-zero train RMSE). */
  readonly generalizationGapSlack: number;
}

export const DEFAULT_INDEPENDENT_VALIDATION_THRESHOLDS: IndependentValidationThresholds = deepFreeze({
  minFamilyRmseReductionRatio: 0.1,
  minFamilyNonDegradationRate: 0.75,
  minAggregateAdvantageA: 0.5,
  minCostSelectionAdvantageAJ: 0.5,
  minSelectionNonDegradationRate: 0.9,
  minCoverage95: 0.8,
  maxCoverage95: 1,
  maxCalibrationRegret: 0.05,
  minPerFamily: 2,
  minFamilyCoverage95: 0.5,
  maxGeneralizationGapRatio: 3,
  generalizationGapSlack: 0.01,
});

export type IndependentGateVerdict = "PASS" | "FAIL";

export interface IndependentValidationReport {
  readonly contract: typeof INDEPENDENT_VALIDATION_CONTRACT;
  readonly milestone: "M237";
  readonly verdict: IndependentGateVerdict;
  readonly reasons: readonly string[];
  readonly competenceStage: CompetenceStage;
  readonly modelSha256: string | null;
  readonly modelCalibrated: boolean;
  readonly trainingObservationCount: number;
  readonly heldOutRecordCount: number;
  readonly familyCount: number;
  readonly disjointness: DisjointnessReport;
  readonly families: readonly FamilyValidationResult[];
  readonly aggregate: {
    readonly rmseReference: number;
    readonly rmseCalibrated: number;
    readonly rmseReductionRatio: number;
    readonly riskAdjustedRelativeAdvantageA: number;
    readonly coverage95: number;
    readonly tail: TailStability;
    readonly worstFamilyByAdvantageA: IndependentWorkloadFamily | null;
    readonly worstFamilyAdvantageA: number | null;
  };
  readonly costSelection: CostSelectionSummary;
  readonly costSelectionRecords: readonly CostSelectionRecord[];
  readonly provenanceSeparation: {
    readonly simulationSyntheticHarness: ProvenancePartitionSummary;
    readonly cpuLiveMeasured: ProvenancePartitionSummary;
    readonly mixedProvenance: boolean;
    readonly invalidProvenanceCount: number;
    readonly liveCpuValidationCount: number;
    readonly provenanceNote: "DECLARED_PROVENANCE_RECORDED_NOT_INDEPENDENTLY_AUDITED_HARDWARE";
  };
  readonly advantageScope: "MODEL_CALIBRATION_AND_SELECTION_ACCURACY_ON_INDEPENDENT_HELD_OUT_WORKLOADS";
  readonly records: readonly RecordEvaluation[];
  readonly generalizationGap: {
    readonly trainRmseCalibrated: number | null;
    readonly heldOutRmseCalibrated: number;
    readonly ratio: number | null;
    readonly limit: number | null;
  };
  readonly thresholds: IndependentValidationThresholds;
  readonly connections: IndependentValidationConnections;
  readonly honesty: IndependentValidationHonesty;
  readonly reportSha256: string;
}

export interface IndependentValidationConnections {
  readonly m232: "src/lib/multiscale-virtual-chip/recursive-self-optimizer.ts";
  readonly m233: "src/lib/multiscale-virtual-chip/residual-calibration.ts";
  readonly m233Contract: typeof RESIDUAL_CALIBRATION_CONTRACT;
  readonly m234: "src/lib/multiscale-virtual-chip/tetrahedral-topology-warping.ts";
  readonly m234Contract: typeof TOPOLOGY_WARPING_CONTRACT;
  readonly m194: "src/lib/multiscale-virtual-chip/evaluator.ts";
  readonly tetrahedralFabric: "src/lib/tetrahedral-fabric/topology.ts";
  readonly workloadStateDimension: typeof WORKLOAD_STATE_DIMENSION;
  readonly stateAxes: readonly string[];
  readonly scaleTiers: readonly ChipScale[];
  readonly supportedChipCounts: readonly number[];
  readonly m232Parity: { readonly workloadStatesChecked: number; readonly mismatches: number; readonly parity: boolean };
  readonly m194ModeledRelativeScalingFactors: readonly number[];
  readonly fabricVertexCounts: readonly number[];
  readonly warpedGraphSha256Sample: string;
  readonly m232SelfSelectionSample: string;
  readonly m233BestFeasibleSample: string | null;
}

function connections(model: CalibratedResidualModel | null, sample: WorkloadState | null): IndependentValidationConnections {
  const states = sample ? [sample] : [];
  const parity = checkM232ObjectiveParity(states);
  const m194Factors = SCALE_TIERS.map((tier) => {
    const family = VALID_CPU_FAMILIES[0];
    const size = defaultSizeFor(family);
    return round10(evaluateScaleModel(workloadStructure(family, size, size), tier).modeledRelativeScalingFactor);
  });
  const fabricVertexCounts = SUPPORTED_CHIP_COUNTS.map((k) => getTetrahedralTopology(k).chipCount);
  const warpedSample = sample ? buildWarpedTopologyGraph(sample, "CLUSTER", 4).graphSha256 : hashOf(MULTISCALE_TOPOLOGY);
  const selfSel = sample ? selfOptimizeVirtualChip(sample, 1).selected : null;
  const best = model !== null && model.calibrated && sample ? bestFeasibleCandidate(model, sample) : null;
  return {
    m232: "src/lib/multiscale-virtual-chip/recursive-self-optimizer.ts",
    m233: "src/lib/multiscale-virtual-chip/residual-calibration.ts",
    m233Contract: RESIDUAL_CALIBRATION_CONTRACT,
    m234: "src/lib/multiscale-virtual-chip/tetrahedral-topology-warping.ts",
    m234Contract: TOPOLOGY_WARPING_CONTRACT,
    m194: "src/lib/multiscale-virtual-chip/evaluator.ts",
    tetrahedralFabric: "src/lib/tetrahedral-fabric/topology.ts",
    workloadStateDimension: WORKLOAD_STATE_DIMENSION,
    stateAxes: [...STATE_AXES],
    scaleTiers: [...SCALE_TIERS],
    supportedChipCounts: [...SUPPORTED_CHIP_COUNTS],
    m232Parity: { workloadStatesChecked: parity.workloadStatesChecked, mismatches: parity.mismatches, parity: parity.parity },
    m194ModeledRelativeScalingFactors: m194Factors,
    fabricVertexCounts,
    warpedGraphSha256Sample: warpedSample,
    m232SelfSelectionSample: selfSel ? selfSel.scale + "/K" + selfSel.topology : "NONE",
    m233BestFeasibleSample: best ? candidateKey(best.scale, best.topology) : null,
  };
}

export interface IndependentValidationInput {
  readonly model: CalibratedResidualModel | null;
  readonly train: readonly CalibrationObservation[];
  readonly heldOut: readonly IndependentValidationRecord[];
  readonly thresholds?: IndependentValidationThresholds;
}

function isKnownProvenance(p: string): p is MeasurementProvenance {
  return p === "SIMULATION_SYNTHETIC_HARNESS" || p === "CPU_LIVE_MEASURED";
}

/**
 * Runs the independent validation gate. Fails closed with machine-readable reasons on:
 * uncalibrated/missing model, empty sets, workload-ID or coordinate-signature leakage
 * (DATA_LEAKAGE_DETECTED), duplicate held-out records, missing families, per-family RMSE
 * reduction or non-degradation shortfalls, weak aggregate A or A_J, 95% coverage outside
 * the calibration band, excessive worst-case calibration regret, invalid provenance, or
 * provenance mixing.
 */
export function runIndependentWorkloadValidation(input: IndependentValidationInput): IndependentValidationReport {
  const thresholds = input.thresholds ?? DEFAULT_INDEPENDENT_VALIDATION_THRESHOLDS;
  const { model, train, heldOut } = input;
  const reasons: string[] = [];
  const calibrated = model !== null && model.calibrated === true;

  if (!calibrated) reasons.push("UNCALIBRATED_MODEL");
  if (train.length === 0) reasons.push("EMPTY_TRAIN_SET");
  if (heldOut.length === 0) reasons.push("EMPTY_HELD_OUT_SET");

  const disjointness = checkDisjointness(train, heldOut, model);
  if (!disjointness.disjoint) {
    reasons.push(
      "DATA_LEAKAGE_DETECTED:ids=" + disjointness.leakedWorkloadIds.length +
        ",signatures=" + disjointness.leakedCoordinateSignatures.length,
    );
  }
  if (disjointness.duplicateHeldOutWorkloadIds.length > 0) reasons.push("DUPLICATE_HELD_OUT_WORKLOAD_IDS");
  if (disjointness.duplicateHeldOutCoordinateSignatures.length > 0) reasons.push("DUPLICATE_HELD_OUT_COORDINATE_SIGNATURES");

  const invalidProvenanceCount = heldOut.filter((r) => !isKnownProvenance(r.provenance)).length;
  if (invalidProvenanceCount > 0) reasons.push("INVALID_PROVENANCE");
  const provSet = new Set(heldOut.filter((r) => isKnownProvenance(r.provenance)).map((r) => r.provenance));
  const mixedProvenance = provSet.size > 1;
  if (mixedProvenance) reasons.push("PROVENANCE_MIXED");

  const familiesPresent = new Set(heldOut.map((r) => r.family));
  for (const f of INDEPENDENT_WORKLOAD_FAMILIES) if (!familiesPresent.has(f)) reasons.push("FAMILY_MISSING:" + f);
  for (const f of familiesPresent) {
    if (!(INDEPENDENT_WORKLOAD_FAMILIES as readonly string[]).includes(f)) reasons.push("UNKNOWN_FAMILY:" + String(f));
  }

  const evals: RecordEvaluation[] = [];
  const costRecords: CostSelectionRecord[] = [];
  const evaluable = calibrated && model !== null && invalidProvenanceCount === 0;
  if (evaluable && model !== null) {
    const seenStates = new Set<string>();
    for (const r of heldOut) {
      assertWorkloadState(r.state);
      evals.push(evaluateRecord(model, r));
      const sig = coordinateSignature(r.state);
      if (!seenStates.has(sig)) {
        seenStates.add(sig);
        costRecords.push(costSelection(model, r));
      }
    }
  }

  const families: FamilyValidationResult[] = [];
  for (const family of INDEPENDENT_WORKLOAD_FAMILIES) {
    const part = evals.filter((e) => e.family === family);
    const costPart = costRecords.filter((c) => c.family === family);
    const rmseRef = rmse(part.map((e) => e.absResidualReference));
    const rmseCal = rmse(part.map((e) => e.absResidualCalibrated));
    const reduction = rmseRef > 0 ? (rmseRef - rmseCal) / rmseRef : 0;
    const deltas = part.map((e) => e.delta);
    const tail = tailStability(deltas);
    families.push({
      family,
      count: part.length,
      rmseReference: round10(rmseRef),
      rmseCalibrated: round10(rmseCal),
      rmseReductionRatio: round10(reduction),
      riskAdjustedRelativeAdvantageA: round10(riskAdjustedAdvantage(deltas)),
      coverage95: round10(part.length === 0 ? 0 : part.filter((e) => e.covered95).length / part.length),
      tail,
      costSelection: summarizeCostSelection(costPart),
      honesty: INDEPENDENT_VALIDATION_HONESTY,
    });
    if (evaluable) {
      if (part.length > 0 && part.length < thresholds.minPerFamily) reasons.push("FAMILY_TOO_SMALL:" + family);
      if (part.length >= thresholds.minPerFamily) {
        if (reduction < thresholds.minFamilyRmseReductionRatio) reasons.push("FAMILY_RMSE_NOT_IMPROVED:" + family);
        if (tail.nonDegradationRate < thresholds.minFamilyNonDegradationRate) reasons.push("FAMILY_DEGRADATION:" + family);
        if (tail.maxCalibrationRegret > thresholds.maxCalibrationRegret) reasons.push("FAMILY_TAIL_REGRET_EXCEEDED:" + family);
        const famCoverage = part.filter((e) => e.covered95).length / part.length;
        if (famCoverage < thresholds.minFamilyCoverage95) reasons.push("FAMILY_COVERAGE_BELOW_BAND:" + family);
      }
    }
  }

  const allDeltas = evals.map((e) => e.delta);
  const aggRmseRef = rmse(evals.map((e) => e.absResidualReference));
  const aggRmseCal = rmse(evals.map((e) => e.absResidualCalibrated));
  const aggReduction = aggRmseRef > 0 ? (aggRmseRef - aggRmseCal) / aggRmseRef : 0;
  const aggA = riskAdjustedAdvantage(allDeltas);
  const coverage = evals.length === 0 ? 0 : evals.filter((e) => e.covered95).length / evals.length;
  const aggTail = tailStability(allDeltas);
  const costSummary = summarizeCostSelection(costRecords);
  const evaluatedFamilies = families.filter((f) => f.count > 0);
  const worst = evaluatedFamilies.length === 0
    ? null
    : evaluatedFamilies.reduce((a, b) => (b.riskAdjustedRelativeAdvantageA < a.riskAdjustedRelativeAdvantageA ? b : a));

  const trainRmse = calibrated && model !== null ? model.rmseAfter : null;
  const gapLimit =
    trainRmse === null ? null : thresholds.maxGeneralizationGapRatio * trainRmse + thresholds.generalizationGapSlack;
  if (evaluable && evals.length > 0) {
    if (!(aggA >= thresholds.minAggregateAdvantageA)) reasons.push("AGGREGATE_RISK_ADJUSTED_ADVANTAGE_BELOW_THRESHOLD");
    if (!(costSummary.riskAdjustedCostSelectionAdvantageAJ >= thresholds.minCostSelectionAdvantageAJ)) {
      reasons.push("COST_SELECTION_ADVANTAGE_BELOW_THRESHOLD");
    }
    if (costSummary.selectionNonDegradationRate < thresholds.minSelectionNonDegradationRate) {
      reasons.push("COST_SELECTION_REGRET_DEGRADATION");
    }
    if (coverage < thresholds.minCoverage95) reasons.push("UNCERTAINTY_COVERAGE_BELOW_BAND_OVERCONFIDENT");
    if (coverage > thresholds.maxCoverage95) reasons.push("UNCERTAINTY_COVERAGE_ABOVE_BAND");
    if (aggTail.maxCalibrationRegret > thresholds.maxCalibrationRegret) reasons.push("AGGREGATE_TAIL_REGRET_EXCEEDED");
    if (gapLimit !== null && aggRmseCal > gapLimit) reasons.push("OVERFIT_GENERALIZATION_GAP");
  }

  const uniqueReasons = [...new Set(reasons)];
  const verdict: IndependentGateVerdict = uniqueReasons.length === 0 ? "PASS" : "FAIL";

  const simPart = partitionSummary("SIMULATION_SYNTHETIC_HARNESS", evals);
  const cpuPart = partitionSummary("CPU_LIVE_MEASURED", evals);
  let competenceStage: CompetenceStage = "HELD_OUT_INDEPENDENT_VALIDATION_NOT_PASSED";
  if (verdict === "PASS" && cpuPart.count === 0 && simPart.count === heldOut.length) {
    competenceStage = "HELD_OUT_INDEPENDENT_VALIDATED_SIMULATION_ONLY";
  } else if (verdict === "PASS" && cpuPart.count === heldOut.length && cpuPart.count > 0) {
    competenceStage = "HELD_OUT_INDEPENDENT_VALIDATED_CPU_LIVE";
  }

  const payload = {
    contract: INDEPENDENT_VALIDATION_CONTRACT,
    milestone: "M237" as const,
    verdict,
    reasons: uniqueReasons,
    competenceStage,
    modelSha256: model !== null ? model.modelSha256 : null,
    modelCalibrated: calibrated,
    trainingObservationCount: train.length,
    heldOutRecordCount: heldOut.length,
    familyCount: familiesPresent.size,
    disjointness,
    families,
    aggregate: {
      rmseReference: round10(aggRmseRef),
      rmseCalibrated: round10(aggRmseCal),
      rmseReductionRatio: round10(aggReduction),
      riskAdjustedRelativeAdvantageA: round10(aggA),
      coverage95: round10(coverage),
      tail: aggTail,
      worstFamilyByAdvantageA: worst ? worst.family : null,
      worstFamilyAdvantageA: worst ? worst.riskAdjustedRelativeAdvantageA : null,
    },
    costSelection: costSummary,
    costSelectionRecords: costRecords,
    provenanceSeparation: {
      simulationSyntheticHarness: simPart,
      cpuLiveMeasured: cpuPart,
      mixedProvenance,
      invalidProvenanceCount,
      liveCpuValidationCount: cpuPart.count,
      provenanceNote: "DECLARED_PROVENANCE_RECORDED_NOT_INDEPENDENTLY_AUDITED_HARDWARE" as const,
    },
    advantageScope: "MODEL_CALIBRATION_AND_SELECTION_ACCURACY_ON_INDEPENDENT_HELD_OUT_WORKLOADS" as const,
    records: evals,
    generalizationGap: {
      trainRmseCalibrated: trainRmse,
      heldOutRmseCalibrated: round10(aggRmseCal),
      ratio: trainRmse === null || evals.length === 0 ? null : round10(aggRmseCal / Math.max(trainRmse, 1e-12)),
      limit: gapLimit === null ? null : round10(gapLimit),
    },
    thresholds,
    connections: connections(model, heldOut.length > 0 ? heldOut[0].state : null),
    honesty: INDEPENDENT_VALIDATION_HONESTY,
  };
  return deepFreeze({ ...payload, reportSha256: hashOf(payload) });
}

export interface DefaultIndependentValidationRun {
  readonly train: readonly CalibrationObservation[];
  readonly model: CalibratedResidualModel;
  readonly heldOut: readonly IndependentValidationRecord[];
  readonly report: IndependentValidationReport;
}

/** Deterministic end-to-end M237 run: M233 calibration on synthetic train, independent synthetic suite. */
export function runDefaultIndependentWorkloadValidation(): DefaultIndependentValidationRun {
  const train = defaultTrainingObservations();
  const model = fitResidualCalibration(train);
  const heldOut = generateIndependentValidationSuite();
  const report = runIndependentWorkloadValidation({ model, train, heldOut });
  return { train, model, heldOut, report };
}


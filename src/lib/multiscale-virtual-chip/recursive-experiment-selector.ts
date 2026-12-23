/**
 * M236: Recursive Experiment Selection — bounded self() active learning via
 * Bayesian information gain, for the Recursive Residual Virtual Chip framework.
 *
 * Builds additively on M232 (recursive multiscale virtual-chip optimizer),
 * M233 (residual calibration engine, feature map Φ(x, z)), M234 (tetrahedral
 * topology warping) and the M194 / replicated tetrahedral-fabric evaluators.
 *
 * Mathematical model only. Candidate "experiment outcomes" are never measured
 * here: the selector maintains a Bayesian linear-Gaussian posterior over the
 * residual-model parameters and chooses which (workload, scale, topology)
 * experiments would be most valuable to run. Every number is SIMULATION_ONLY.
 * No GPU, TPU, FPGA, ASIC, Blackwell or physical-silicon measurement is
 * embedded, inferred or claimed.
 */
import {
  selfOptimizeVirtualChip,
  type ChipScale,
  type TetrahedralTopology,
  type WorkloadState,
} from "./recursive-self-optimizer";
import {
  HONEST_BOUNDARIES,
  SCALE_TIERS,
  VALID_CPU_FAMILIES,
  deepFreeze,
  hashOf,
  type ScaleTier,
} from "./contract";
import { defaultSizeFor, evaluateScaleModel, workloadStructure } from "./evaluator";
import {
  SUPPORTED_CHIP_COUNTS,
  TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
  getTetrahedralTopology,
} from "../tetrahedral-fabric/topology";
import {
  CHIP_SCALES,
  FEATURE_DIMENSION,
  FEATURE_NAMES,
  TETRAHEDRAL_TOPOLOGIES,
  WORKLOAD_STATE_DIMENSION,
  assertWorkloadState,
  featureMap,
  m232ReferenceComponents,
} from "./residual-calibration";
import { buildWarpedTopologyGraph } from "./tetrahedral-topology-warping";

export const EXPERIMENT_SELECTION_CONTRACT = "aethel.recursive-experiment-selection/1" as const;

// ---------------------------------------------------------------------------
// Honesty envelope
// ---------------------------------------------------------------------------

export interface ExperimentSelectionHonestyEnvelope {
  readonly substrateMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly cpuSoleLiveCustomerSubstrate: true;
  readonly measuredHardwareAdvantageClaimed: false;
  readonly measuredHardwareAdvantageEstablished: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly virtualSilicon: "SIMULATION_ONLY";
  readonly scp4d: "STUB_ONLY";
  readonly experimentOutcomeSource: "POSTERIOR_MODEL_ONLY_NO_MEASUREMENT";
}

export const EXPERIMENT_SELECTION_HONESTY: ExperimentSelectionHonestyEnvelope = deepFreeze({
  substrateMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  cpuSoleLiveCustomerSubstrate: true,
  measuredHardwareAdvantageClaimed: false,
  measuredHardwareAdvantageEstablished: false,
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalBoardStatus: TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
  acquisitionGate: HONEST_BOUNDARIES.acquisitionGate,
  gpuTpu: HONEST_BOUNDARIES.gpuTpu,
  virtualSilicon: HONEST_BOUNDARIES.virtualSilicon,
  scp4d: HONEST_BOUNDARIES.scp4d,
  experimentOutcomeSource: "POSTERIOR_MODEL_ONLY_NO_MEASUREMENT",
});

// ---------------------------------------------------------------------------
// Deterministic dense linear algebra
// ---------------------------------------------------------------------------

export type Matrix = number[][];

function identity(p: number, scale = 1): Matrix {
  return Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => (i === j ? scale : 0)));
}

function cloneMatrix(a: readonly (readonly number[])[]): Matrix {
  return a.map((row) => [...row]);
}

function matVec(a: readonly (readonly number[])[], v: readonly number[]): number[] {
  return a.map((row) => {
    let s = 0;
    for (let j = 0; j < row.length; j += 1) s += row[j] * v[j];
    return s;
  });
}

function dot(a: readonly number[], b: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i += 1) s += a[i] * b[i];
  return s;
}

export function matrixTrace(a: readonly (readonly number[])[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i += 1) s += a[i][i];
  return s;
}

/** ln det(A) for a symmetric positive-definite A via Cholesky; throws otherwise. */
export function logDeterminant(a: readonly (readonly number[])[]): number {
  const p = a.length;
  const l: Matrix = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  let logDet = 0;
  for (let i = 0; i < p; i += 1) {
    for (let j = 0; j <= i; j += 1) {
      let s = a[i][j];
      for (let k = 0; k < j; k += 1) s -= l[i][k] * l[j][k];
      if (i === j) {
        if (!(s > 0) || !Number.isFinite(s)) throw new Error("MATRIX_NOT_POSITIVE_DEFINITE");
        l[i][i] = Math.sqrt(s);
        logDet += 2 * Math.log(l[i][i]);
      } else {
        l[i][j] = s / l[j][j];
      }
    }
  }
  return logDet;
}

/** Gauss–Jordan inversion with partial pivoting; deterministic. */
export function invertMatrix(a: readonly (readonly number[])[]): Matrix {
  const p = a.length;
  const m = a.map((row, i) => [...row, ...identity(p)[i]]);
  for (let col = 0; col < p; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < p; r += 1) {
      if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    }
    if (!(Math.abs(m[pivot][col]) > 1e-300)) throw new Error("SINGULAR_MATRIX");
    if (pivot !== col) {
      const tmp = m[pivot];
      m[pivot] = m[col];
      m[col] = tmp;
    }
    const pv = m[col][col];
    for (let c = 0; c < 2 * p; c += 1) m[col][c] /= pv;
    for (let r = 0; r < p; r += 1) {
      if (r === col) continue;
      const f = m[r][col];
      if (f === 0) continue;
      for (let c = 0; c < 2 * p; c += 1) m[r][c] -= f * m[col][c];
    }
  }
  return m.map((row) => row.slice(p));
}

export interface CovarianceHealth {
  readonly symmetric: boolean;
  readonly positiveDefinite: boolean;
  readonly minDiagonal: number;
  readonly maxAsymmetry: number;
}

export function covarianceHealth(a: readonly (readonly number[])[], tolerance = 1e-9): CovarianceHealth {
  let maxAsym = 0;
  let minDiag = Number.POSITIVE_INFINITY;
  for (let i = 0; i < a.length; i += 1) {
    minDiag = Math.min(minDiag, a[i][i]);
    for (let j = 0; j < a.length; j += 1) maxAsym = Math.max(maxAsym, Math.abs(a[i][j] - a[j][i]));
  }
  let pd = false;
  try {
    pd = Number.isFinite(logDeterminant(a));
  } catch {
    pd = false;
  }
  return { symmetric: maxAsym <= tolerance, positiveDefinite: pd, minDiagonal: minDiag, maxAsymmetry: maxAsym };
}

export function maxAbsDifference(a: readonly (readonly number[])[], b: readonly (readonly number[])[]): number {
  let m = 0;
  for (let i = 0; i < a.length; i += 1) {
    for (let j = 0; j < a[i].length; j += 1) m = Math.max(m, Math.abs(a[i][j] - b[i][j]));
  }
  return m;
}

// ---------------------------------------------------------------------------
// Bayesian linear-Gaussian posterior
// ---------------------------------------------------------------------------

export interface PosteriorConfig {
  /** Prior precision scale: Λ₀ = priorPrecision · I (p × p). */
  readonly priorPrecision: number;
  /** Observation noise standard deviation σ_noise. */
  readonly sigmaNoise: number;
}

export const DEFAULT_POSTERIOR_CONFIG: PosteriorConfig = deepFreeze({ priorPrecision: 1, sigmaNoise: 0.1 });

export interface BayesianPosterior {
  readonly contract: typeof EXPERIMENT_SELECTION_CONTRACT;
  readonly honesty: ExperimentSelectionHonestyEnvelope;
  readonly featureDimension: number;
  readonly featureNames: readonly string[];
  readonly priorPrecision: number;
  readonly sigmaNoise: number;
  /** Σ_t = (Λ₀ + σ_noise⁻² Σ_i φ_i φ_iᵀ)⁻¹ */
  readonly covariance: readonly (readonly number[])[];
  /** Precision Λ_t, maintained independently for direct-inversion cross-checks. */
  readonly precision: readonly (readonly number[])[];
  readonly observedExperimentIds: readonly string[];
  readonly trace: number;
  readonly logDet: number;
  readonly posteriorSha256: string;
}

function validatePosteriorConfig(config: PosteriorConfig): void {
  if (!Number.isFinite(config.priorPrecision) || config.priorPrecision <= 0) throw new Error("INVALID_PRIOR_PRECISION");
  if (!Number.isFinite(config.sigmaNoise) || config.sigmaNoise <= 0) throw new Error("INVALID_SIGMA_NOISE");
}

function sealPosterior(
  covariance: Matrix,
  precision: Matrix,
  ids: readonly string[],
  config: PosteriorConfig,
): BayesianPosterior {
  const core = {
    contract: EXPERIMENT_SELECTION_CONTRACT,
    honesty: EXPERIMENT_SELECTION_HONESTY,
    featureDimension: FEATURE_DIMENSION,
    featureNames: FEATURE_NAMES as readonly string[],
    priorPrecision: config.priorPrecision,
    sigmaNoise: config.sigmaNoise,
    covariance,
    precision,
    observedExperimentIds: [...ids],
    trace: matrixTrace(covariance),
    logDet: logDeterminant(covariance),
  };
  return { ...core, posteriorSha256: hashOf(core) };
}

export function createPriorPosterior(config: PosteriorConfig = DEFAULT_POSTERIOR_CONFIG): BayesianPosterior {
  validatePosteriorConfig(config);
  return sealPosterior(
    identity(FEATURE_DIMENSION, 1 / config.priorPrecision),
    identity(FEATURE_DIMENSION, config.priorPrecision),
    [],
    config,
  );
}

function assertFeature(phi: readonly number[]): void {
  if (phi.length !== FEATURE_DIMENSION) throw new Error("INVALID_FEATURE_DIMENSION");
  for (const v of phi) if (!Number.isFinite(v)) throw new Error("INVALID_FEATURE_VALUE");
}

/** Exact rank-1 Sherman–Morrison update: Σ' = Σ − ΣφφᵀΣ / (σ² + φᵀΣφ). */
export function shermanMorrisonUpdate(covariance: readonly (readonly number[])[], phi: readonly number[], sigmaNoise: number): Matrix {
  assertFeature(phi);
  if (!Number.isFinite(sigmaNoise) || sigmaNoise <= 0) throw new Error("INVALID_SIGMA_NOISE");
  const v = matVec(covariance, phi);
  const denom = sigmaNoise * sigmaNoise + dot(phi, v);
  if (!(denom > 0)) throw new Error("INVALID_SHERMAN_MORRISON_DENOMINATOR");
  const p = covariance.length;
  const out: Matrix = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  for (let i = 0; i < p; i += 1) {
    for (let j = 0; j < p; j += 1) {
      // Symmetrize explicitly so the result stays exactly symmetric.
      const corr = (v[i] * v[j]) / denom;
      out[i][j] = 0.5 * (covariance[i][j] + covariance[j][i]) - corr;
    }
  }
  return out;
}

export function observeExperiment(posterior: BayesianPosterior, experimentId: string, phi: readonly number[]): BayesianPosterior {
  assertFeature(phi);
  if (posterior.observedExperimentIds.includes(experimentId)) throw new Error("DUPLICATE_EXPERIMENT_ID:" + experimentId);
  const config = { priorPrecision: posterior.priorPrecision, sigmaNoise: posterior.sigmaNoise };
  const covariance = shermanMorrisonUpdate(posterior.covariance, phi, posterior.sigmaNoise);
  const inv = 1 / (posterior.sigmaNoise * posterior.sigmaNoise);
  const precision = cloneMatrix(posterior.precision);
  for (let i = 0; i < FEATURE_DIMENSION; i += 1) {
    for (let j = 0; j < FEATURE_DIMENSION; j += 1) precision[i][j] += inv * phi[i] * phi[j];
  }
  return sealPosterior(covariance, precision, [...posterior.observedExperimentIds, experimentId], config);
}

/** Direct covariance from the accumulated precision (independent of Sherman–Morrison). */
export function covarianceFromPrecision(posterior: BayesianPosterior): Matrix {
  return invertMatrix(posterior.precision);
}

/** Exact Gaussian mutual information I(θ; y_e | D_t) = ½ ln(1 + φᵀΣφ / σ²), in nats. */
export function mutualInformationGain(
  covariance: readonly (readonly number[])[],
  phi: readonly number[],
  sigmaNoise: number,
): number {
  assertFeature(phi);
  const v = matVec(covariance, phi);
  const q = Math.max(0, dot(phi, v)) / (sigmaNoise * sigmaNoise);
  return 0.5 * Math.log(1 + q);
}

// ---------------------------------------------------------------------------
// Candidate experiments e = (x, z)
// ---------------------------------------------------------------------------

export interface ExperimentCandidate {
  readonly experimentId: string;
  readonly workloadId: string;
  readonly state: WorkloadState;
  readonly scale: ChipScale;
  readonly topology: TetrahedralTopology;
  readonly m194FamilyIndex?: number;
}

export interface ExperimentFeatures {
  readonly experimentId: string;
  readonly phi: readonly number[];
  readonly unifiedJ: number;
  readonly learningCost: number;
  readonly warpedWeightedDiameter: number;
  readonly fabricTopologySha256: string;
  readonly m194ModeledInterconnectOverheadRatio: number;
}

export interface LearningCostModel {
  readonly baseCost: number;
  readonly perChipCost: number;
  readonly scaleCost: Readonly<Record<ChipScale, number>>;
  readonly verificationFloor: number;
  readonly verificationWeight: number;
}

export const DEFAULT_LEARNING_COST_MODEL: LearningCostModel = deepFreeze({
  baseCost: 0.002,
  perChipCost: 0.0005,
  scaleCost: { CELL: 0, CLUSTER: 0.001, GLOBAL: 0.003 },
  verificationFloor: 0.05,
  verificationWeight: 0.01,
});

function assertCandidate(c: ExperimentCandidate): void {
  if (typeof c.experimentId !== "string" || c.experimentId.length === 0) throw new Error("INVALID_EXPERIMENT_ID");
  assertWorkloadState(c.state);
  if (!CHIP_SCALES.includes(c.scale) || !SCALE_TIERS.includes(c.scale as ScaleTier)) throw new Error("INVALID_CHIP_SCALE");
  if (!TETRAHEDRAL_TOPOLOGIES.includes(c.topology) || !SUPPORTED_CHIP_COUNTS.includes(c.topology)) {
    throw new Error("INVALID_TETRAHEDRAL_TOPOLOGY");
  }
}

function validateCostModel(m: LearningCostModel): void {
  const vals = [m.baseCost, m.perChipCost, m.scaleCost.CELL, m.scaleCost.CLUSTER, m.scaleCost.GLOBAL, m.verificationFloor, m.verificationWeight];
  for (const v of vals) if (!Number.isFinite(v) || v < 0) throw new Error("INVALID_LEARNING_COST_MODEL");
}

/**
 * Deterministic evaluation + verification cost of running an experiment:
 * scales with tetrahedral chip count, M194 scale tier and the verification floor.
 */
export function experimentLearningCost(c: ExperimentCandidate, model: LearningCostModel = DEFAULT_LEARNING_COST_MODEL): number {
  assertCandidate(c);
  validateCostModel(model);
  const fabric = getTetrahedralTopology(c.topology);
  const chips = fabric.chipCount;
  const verification = Math.max(model.verificationFloor, c.state.verificationOverhead);
  return (
    model.baseCost +
    model.perChipCost * Math.max(0, chips - 1) +
    model.scaleCost[c.scale] +
    model.verificationWeight * verification
  );
}

/** φ(x, z) from the M233 feature map, plus M232 J(z, x), M234 warped graph and M194/fabric wiring. */
export function describeExperiment(c: ExperimentCandidate, costModel: LearningCostModel = DEFAULT_LEARNING_COST_MODEL): ExperimentFeatures {
  assertCandidate(c);
  const familyIndex = c.m194FamilyIndex ?? 0;
  if (!Number.isInteger(familyIndex) || familyIndex < 0) throw new Error("INVALID_M194_FAMILY_INDEX");
  const phi = featureMap({
    workloadId: c.workloadId,
    state: c.state,
    scale: c.scale,
    topology: c.topology,
    yMeasured: 0,
    provenance: "SIMULATION_SYNTHETIC_HARNESS",
    m194FamilyIndex: familyIndex,
  });
  const family = VALID_CPU_FAMILIES[familyIndex % VALID_CPU_FAMILIES.length];
  const size = defaultSizeFor(family);
  const m194 = evaluateScaleModel(workloadStructure(family, size, size), c.scale);
  const warped = buildWarpedTopologyGraph(c.state, c.scale, c.topology);
  return {
    experimentId: c.experimentId,
    phi,
    unifiedJ: m232ReferenceComponents(c.state, c.scale, c.topology).objectiveJ,
    learningCost: experimentLearningCost(c, costModel),
    warpedWeightedDiameter: warped.weightedDiameter,
    fabricTopologySha256: getTetrahedralTopology(c.topology).topologySha256,
    m194ModeledInterconnectOverheadRatio: m194.modeledInterconnectOverheadRatio,
  };
}

/** Deterministic candidate pool: every workload × 3 scales × 4 tetrahedral topologies. */
export function buildExperimentPool(
  workloads: readonly { readonly workloadId: string; readonly state: WorkloadState; readonly m194FamilyIndex?: number }[],
): ExperimentCandidate[] {
  const pool: ExperimentCandidate[] = [];
  const seen = new Set<string>();
  for (const w of workloads) {
    if (seen.has(w.workloadId)) throw new Error("DUPLICATE_WORKLOAD_ID:" + w.workloadId);
    seen.add(w.workloadId);
    assertWorkloadState(w.state);
    for (const scale of CHIP_SCALES) {
      for (const topology of TETRAHEDRAL_TOPOLOGIES) {
        pool.push({
          experimentId: w.workloadId + "|" + scale + "|K" + topology,
          workloadId: w.workloadId,
          state: { ...w.state },
          scale,
          topology,
          m194FamilyIndex: w.m194FamilyIndex ?? 0,
        });
      }
    }
  }
  return pool;
}

function validatePool(pool: readonly ExperimentCandidate[]): void {
  if (pool.length === 0) throw new Error("EMPTY_CANDIDATE_POOL");
  const ids = new Set<string>();
  for (const c of pool) {
    assertCandidate(c);
    if (ids.has(c.experimentId)) throw new Error("DUPLICATE_EXPERIMENT_ID:" + c.experimentId);
    ids.add(c.experimentId);
  }
}

// ---------------------------------------------------------------------------
// Acquisition: net utility = optimizationGain + wInfo · informationGain − learningCost
// ---------------------------------------------------------------------------

export interface AcquisitionScore {
  readonly experimentId: string;
  readonly informationGain: number;
  readonly optimizationGain: number;
  readonly learningCost: number;
  readonly netUtility: number;
  readonly unifiedJ: number;
  readonly incumbentJ: number;
}

export function scoreExperiment(
  posterior: BayesianPosterior,
  features: ExperimentFeatures,
  incumbentJ: number,
  informationWeight: number,
): AcquisitionScore {
  const ig = mutualInformationGain(posterior.covariance, features.phi, posterior.sigmaNoise);
  const og = Math.max(0, incumbentJ - features.unifiedJ);
  return {
    experimentId: features.experimentId,
    informationGain: ig,
    optimizationGain: og,
    learningCost: features.learningCost,
    netUtility: og + informationWeight * ig - features.learningCost,
    unifiedJ: features.unifiedJ,
    incumbentJ,
  };
}

// ---------------------------------------------------------------------------
// Bounded recursive self() experiment loop
// ---------------------------------------------------------------------------

export type ExperimentStopReason =
  | "BUDGET_EXHAUSTED"
  | "NET_UTILITY_NON_POSITIVE"
  | "INFORMATION_EXHAUSTED"
  | "CANDIDATE_POOL_EXHAUSTED"
  | "MAX_STEPS_REACHED";

export type SelectionPolicy = "ACTIVE_NET_UTILITY" | "SEQUENTIAL_BASELINE";

export interface ExperimentLoopOptions {
  readonly maxSteps?: number;
  readonly maxTotalLearningCost?: number;
  readonly minNetUtilityThreshold?: number;
  readonly minInfoGainThreshold?: number;
  readonly informationWeight?: number;
  readonly posteriorConfig?: PosteriorConfig;
  readonly learningCostModel?: LearningCostModel;
  readonly incumbentWorkload?: WorkloadState;
}

export interface ResolvedLoopOptions {
  readonly maxSteps: number;
  readonly maxTotalLearningCost: number;
  readonly minNetUtilityThreshold: number;
  readonly minInfoGainThreshold: number;
  readonly informationWeight: number;
  readonly posteriorConfig: PosteriorConfig;
  readonly learningCostModel: LearningCostModel;
}

export interface ExperimentStep {
  readonly step: number;
  readonly experimentId: string;
  readonly scale: ChipScale;
  readonly topology: TetrahedralTopology;
  readonly informationGain: number;
  readonly logDetInformationGain: number;
  readonly optimizationGain: number;
  readonly learningCost: number;
  readonly netUtility: number;
  readonly cumulativeLearningCost: number;
  readonly cumulativeInfoGain: number;
  readonly incumbentJBefore: number;
  readonly incumbentJAfter: number;
  readonly traceBefore: number;
  readonly traceAfter: number;
  readonly logDetBefore: number;
  readonly logDetAfter: number;
  readonly covariancePositiveDefinite: boolean;
  readonly covarianceSymmetric: boolean;
}

export interface ExperimentLoopReport {
  readonly contract: typeof EXPERIMENT_SELECTION_CONTRACT;
  readonly honesty: ExperimentSelectionHonestyEnvelope;
  readonly policy: SelectionPolicy;
  readonly options: ResolvedLoopOptions;
  readonly candidatePoolSize: number;
  readonly initialIncumbentJ: number;
  readonly finalIncumbentJ: number;
  readonly incumbentSource: "M232_SELF_OPTIMIZER";
  readonly steps: readonly ExperimentStep[];
  readonly selectedExperimentIds: readonly string[];
  readonly stopReason: ExperimentStopReason;
  readonly acceptedCount: number;
  readonly totalLearningCost: number;
  readonly cumulativeInfoGain: number;
  readonly initialTrace: number;
  readonly finalTrace: number;
  readonly traceReductionRatio: number;
  readonly initialLogDet: number;
  readonly finalLogDet: number;
  readonly strictMonotonicity: boolean;
  readonly noDuplicateSelections: boolean;
  readonly finalPosteriorSha256: string;
  readonly reportSha256: string;
}

export const DEFAULT_LOOP_OPTIONS: ResolvedLoopOptions = deepFreeze({
  maxSteps: 16,
  maxTotalLearningCost: 1,
  minNetUtilityThreshold: 0,
  minInfoGainThreshold: 1e-6,
  informationWeight: 0.05,
  posteriorConfig: DEFAULT_POSTERIOR_CONFIG,
  learningCostModel: DEFAULT_LEARNING_COST_MODEL,
});

function resolveOptions(o: ExperimentLoopOptions): ResolvedLoopOptions {
  const r: ResolvedLoopOptions = {
    maxSteps: o.maxSteps ?? DEFAULT_LOOP_OPTIONS.maxSteps,
    maxTotalLearningCost: o.maxTotalLearningCost ?? DEFAULT_LOOP_OPTIONS.maxTotalLearningCost,
    minNetUtilityThreshold: o.minNetUtilityThreshold ?? DEFAULT_LOOP_OPTIONS.minNetUtilityThreshold,
    minInfoGainThreshold: o.minInfoGainThreshold ?? DEFAULT_LOOP_OPTIONS.minInfoGainThreshold,
    informationWeight: o.informationWeight ?? DEFAULT_LOOP_OPTIONS.informationWeight,
    posteriorConfig: o.posteriorConfig ?? DEFAULT_LOOP_OPTIONS.posteriorConfig,
    learningCostModel: o.learningCostModel ?? DEFAULT_LOOP_OPTIONS.learningCostModel,
  };
  if (!Number.isInteger(r.maxSteps) || r.maxSteps < 0 || r.maxSteps > 4096) throw new Error("INVALID_MAX_STEPS");
  if (!Number.isFinite(r.maxTotalLearningCost) || r.maxTotalLearningCost < 0) throw new Error("INVALID_LEARNING_COST_BUDGET");
  if (!Number.isFinite(r.minNetUtilityThreshold)) throw new Error("INVALID_NET_UTILITY_THRESHOLD");
  if (!Number.isFinite(r.minInfoGainThreshold) || r.minInfoGainThreshold < 0) throw new Error("INVALID_INFO_GAIN_THRESHOLD");
  if (!Number.isFinite(r.informationWeight) || r.informationWeight < 0) throw new Error("INVALID_INFORMATION_WEIGHT");
  validatePosteriorConfig(r.posteriorConfig);
  validateCostModel(r.learningCostModel);
  return r;
}

function initialIncumbent(pool: readonly ExperimentCandidate[], incumbentWorkload?: WorkloadState): number {
  if (incumbentWorkload) {
    assertWorkloadState(incumbentWorkload);
    const rep = selfOptimizeVirtualChip(incumbentWorkload, 1);
    return rep.selected.modeledTotalCost + rep.selected.modeledLatency * 0.25;
  }
  let best = Number.POSITIVE_INFINITY;
  const workloads = new Map<string, WorkloadState>();
  for (const c of pool) workloads.set(c.workloadId, c.state);
  for (const state of workloads.values()) {
    const rep = selfOptimizeVirtualChip(state, 1);
    best = Math.min(best, rep.selected.modeledTotalCost + rep.selected.modeledLatency * 0.25);
  }
  return best;
}

/**
 * Bounded recursive self() experiment loop.
 *
 * ACTIVE_NET_UTILITY: at each step score every not-yet-selected candidate and
 * pick the maximum net utility (deterministic tie-break by experimentId).
 * SEQUENTIAL_BASELINE: walk the pool in its given order.
 * Both policies share the same acceptance rules and fail-closed stop reasons.
 */
export function runExperimentSelectionLoop(
  pool: readonly ExperimentCandidate[],
  policy: SelectionPolicy,
  options: ExperimentLoopOptions = {},
): ExperimentLoopReport {
  validatePool(pool);
  const opts = resolveOptions(options);
  const features = pool.map((c) => describeExperiment(c, opts.learningCostModel));
  let posterior = createPriorPosterior(opts.posteriorConfig);
  const initialTrace = posterior.trace;
  const initialLogDet = posterior.logDet;
  const initialIncumbentJ = initialIncumbent(pool, options.incumbentWorkload);
  let incumbentJ = initialIncumbentJ;
  const selected = new Set<string>();
  const steps: ExperimentStep[] = [];
  let spent = 0;
  let cumulativeInfo = 0;
  let strictMonotonicity = true;
  let stopReason: ExperimentStopReason | null = null;
  let sequentialCursor = 0;

  while (stopReason === null) {
    if (steps.length >= opts.maxSteps) {
      stopReason = "MAX_STEPS_REACHED";
      break;
    }
    const remaining = features.map((_, i) => i).filter((i) => !selected.has(pool[i].experimentId));
    if (remaining.length === 0) {
      stopReason = "CANDIDATE_POOL_EXHAUSTED";
      break;
    }
    let chosen: number;
    let chosenScore: AcquisitionScore;
    if (policy === "ACTIVE_NET_UTILITY") {
      const scored = remaining
        .map((i) => ({ i, s: scoreExperiment(posterior, features[i], incumbentJ, opts.informationWeight) }))
        .sort((a, b) => b.s.netUtility - a.s.netUtility || (a.s.experimentId < b.s.experimentId ? -1 : a.s.experimentId > b.s.experimentId ? 1 : 0));
      chosen = scored[0].i;
      chosenScore = scored[0].s;
    } else {
      while (sequentialCursor < pool.length && selected.has(pool[sequentialCursor].experimentId)) sequentialCursor += 1;
      if (sequentialCursor >= pool.length) {
        stopReason = "CANDIDATE_POOL_EXHAUSTED";
        break;
      }
      chosen = sequentialCursor;
      chosenScore = scoreExperiment(posterior, features[chosen], incumbentJ, opts.informationWeight);
      sequentialCursor += 1;
    }
    // Fail-closed acceptance: budget, information, net utility.
    if (spent + chosenScore.learningCost > opts.maxTotalLearningCost + 1e-15) {
      stopReason = "BUDGET_EXHAUSTED";
      break;
    }
    if (chosenScore.informationGain < opts.minInfoGainThreshold) {
      stopReason = "INFORMATION_EXHAUSTED";
      break;
    }
    if (chosenScore.netUtility <= 0 || chosenScore.netUtility < opts.minNetUtilityThreshold) {
      stopReason = "NET_UTILITY_NON_POSITIVE";
      break;
    }
    const id = pool[chosen].experimentId;
    if (selected.has(id)) throw new Error("DUPLICATE_SELECTION_INVARIANT");
    const before = posterior;
    posterior = observeExperiment(posterior, id, features[chosen].phi);
    const health = covarianceHealth(posterior.covariance);
    const mono = posterior.trace < before.trace && posterior.logDet < before.logDet;
    strictMonotonicity = strictMonotonicity && mono && health.positiveDefinite && health.symmetric;
    selected.add(id);
    spent += chosenScore.learningCost;
    cumulativeInfo += chosenScore.informationGain;
    const incumbentBefore = incumbentJ;
    incumbentJ = Math.min(incumbentJ, features[chosen].unifiedJ);
    steps.push({
      step: steps.length + 1,
      experimentId: id,
      scale: pool[chosen].scale,
      topology: pool[chosen].topology,
      informationGain: chosenScore.informationGain,
      logDetInformationGain: 0.5 * (before.logDet - posterior.logDet),
      optimizationGain: chosenScore.optimizationGain,
      learningCost: chosenScore.learningCost,
      netUtility: chosenScore.netUtility,
      cumulativeLearningCost: spent,
      cumulativeInfoGain: cumulativeInfo,
      incumbentJBefore: incumbentBefore,
      incumbentJAfter: incumbentJ,
      traceBefore: before.trace,
      traceAfter: posterior.trace,
      logDetBefore: before.logDet,
      logDetAfter: posterior.logDet,
      covariancePositiveDefinite: health.positiveDefinite,
      covarianceSymmetric: health.symmetric,
    });
  }

  const ids = steps.map((s) => s.experimentId);
  const core = {
    contract: EXPERIMENT_SELECTION_CONTRACT,
    honesty: EXPERIMENT_SELECTION_HONESTY,
    policy,
    options: opts,
    candidatePoolSize: pool.length,
    initialIncumbentJ,
    finalIncumbentJ: incumbentJ,
    incumbentSource: "M232_SELF_OPTIMIZER" as const,
    steps,
    selectedExperimentIds: ids,
    stopReason,
    acceptedCount: steps.length,
    totalLearningCost: spent,
    cumulativeInfoGain: cumulativeInfo,
    initialTrace,
    finalTrace: posterior.trace,
    traceReductionRatio: (initialTrace - posterior.trace) / initialTrace,
    initialLogDet,
    finalLogDet: posterior.logDet,
    strictMonotonicity,
    noDuplicateSelections: new Set(ids).size === ids.length,
    finalPosteriorSha256: posterior.posteriorSha256,
  };
  return { ...core, reportSha256: hashOf(core) };
}

// ---------------------------------------------------------------------------
// Active vs sequential baseline comparison
// ---------------------------------------------------------------------------

export interface PolicyComparison {
  readonly contract: typeof EXPERIMENT_SELECTION_CONTRACT;
  readonly honesty: ExperimentSelectionHonestyEnvelope;
  readonly comparedSteps: number;
  readonly active: ExperimentLoopReport;
  readonly baseline: ExperimentLoopReport;
  readonly activeCumulativeInfoGain: number;
  readonly baselineCumulativeInfoGain: number;
  readonly activeTraceReductionRatio: number;
  readonly baselineTraceReductionRatio: number;
  readonly infoGainAdvantage: number;
  readonly traceReductionAdvantage: number;
  readonly activeShrinksUncertaintyFaster: boolean;
  readonly comparisonSha256: string;
}

function posteriorAfter(pool: readonly ExperimentCandidate[], ids: readonly string[], config: PosteriorConfig, costModel: LearningCostModel): BayesianPosterior {
  let p = createPriorPosterior(config);
  for (const id of ids) {
    const c = pool.find((x) => x.experimentId === id);
    if (!c) throw new Error("UNKNOWN_EXPERIMENT_ID:" + id);
    p = observeExperiment(p, id, describeExperiment(c, costModel).phi);
  }
  return p;
}

/**
 * Runs the active selector, then replays the sequential baseline for exactly the
 * same number of accepted experiments (baseline step cap = active accepted count),
 * on the identical candidate pool, and compares posterior uncertainty shrinkage.
 */
export function compareActiveVsSequential(
  pool: readonly ExperimentCandidate[],
  options: ExperimentLoopOptions = {},
): PolicyComparison {
  const active = runExperimentSelectionLoop(pool, "ACTIVE_NET_UTILITY", options);
  const baseline = runExperimentSelectionLoop(pool, "SEQUENTIAL_BASELINE", { ...options, maxSteps: active.acceptedCount });
  const opts = resolveOptions(options);
  const pa = posteriorAfter(pool, active.selectedExperimentIds, opts.posteriorConfig, opts.learningCostModel);
  const pb = posteriorAfter(pool, baseline.selectedExperimentIds, opts.posteriorConfig, opts.learningCostModel);
  const aTrace = (active.initialTrace - pa.trace) / active.initialTrace;
  const bTrace = (baseline.initialTrace - pb.trace) / baseline.initialTrace;
  const aInfo = 0.5 * (active.initialLogDet - pa.logDet);
  const bInfo = 0.5 * (baseline.initialLogDet - pb.logDet);
  const core = {
    contract: EXPERIMENT_SELECTION_CONTRACT,
    honesty: EXPERIMENT_SELECTION_HONESTY,
    comparedSteps: active.acceptedCount,
    active,
    baseline,
    activeCumulativeInfoGain: aInfo,
    baselineCumulativeInfoGain: bInfo,
    activeTraceReductionRatio: aTrace,
    baselineTraceReductionRatio: bTrace,
    infoGainAdvantage: aInfo - bInfo,
    traceReductionAdvantage: aTrace - bTrace,
    activeShrinksUncertaintyFaster: aInfo > bInfo && aTrace > bTrace && baseline.acceptedCount === active.acceptedCount,
  };
  return { ...core, comparisonSha256: hashOf(core) };
}

// ---------------------------------------------------------------------------
// Deterministic default workload catalog & end-to-end report
// ---------------------------------------------------------------------------

export const M236_WORKLOAD_CATALOG: readonly { readonly workloadId: string; readonly state: WorkloadState; readonly m194FamilyIndex: number }[] =
  deepFreeze([
    {
      workloadId: "w-dense-matmul",
      m194FamilyIndex: 0,
      state: { arithmeticIntensity: 0.85, parallelism: 0.8, workingSetPressure: 0.55, dependencyDensity: 0.3, memoryLocality: 0.6, communicationIntensity: 0.35, batching: 0.6, precisionPressure: 0.4, sparsity: 0.1, faultTolerance: 0.4, verificationOverhead: 0.3 },
    },
    {
      workloadId: "w-comm-heavy",
      m194FamilyIndex: 1,
      state: { arithmeticIntensity: 0.3, parallelism: 0.7, workingSetPressure: 0.6, dependencyDensity: 0.8, memoryLocality: 0.3, communicationIntensity: 0.9, batching: 0.2, precisionPressure: 0.3, sparsity: 0.2, faultTolerance: 0.6, verificationOverhead: 0.4 },
    },
    {
      workloadId: "w-memory-bound",
      m194FamilyIndex: 2,
      state: { arithmeticIntensity: 0.15, parallelism: 0.4, workingSetPressure: 0.95, dependencyDensity: 0.4, memoryLocality: 0.15, communicationIntensity: 0.5, batching: 0.3, precisionPressure: 0.6, sparsity: 0.05, faultTolerance: 0.3, verificationOverhead: 0.2 },
    },
    {
      workloadId: "w-sparse-local",
      m194FamilyIndex: 3,
      state: { arithmeticIntensity: 0.5, parallelism: 0.5, workingSetPressure: 0.3, dependencyDensity: 0.2, memoryLocality: 0.9, communicationIntensity: 0.15, batching: 0.8, precisionPressure: 0.2, sparsity: 0.85, faultTolerance: 0.2, verificationOverhead: 0.1 },
    },
    {
      workloadId: "w-verify-heavy",
      m194FamilyIndex: 4,
      state: { arithmeticIntensity: 0.6, parallelism: 0.6, workingSetPressure: 0.5, dependencyDensity: 0.5, memoryLocality: 0.5, communicationIntensity: 0.45, batching: 0.5, precisionPressure: 0.9, sparsity: 0.3, faultTolerance: 0.9, verificationOverhead: 0.95 },
    },
    {
      workloadId: "w-balanced",
      m194FamilyIndex: 5,
      state: { arithmeticIntensity: 0.5, parallelism: 0.5, workingSetPressure: 0.5, dependencyDensity: 0.5, memoryLocality: 0.5, communicationIntensity: 0.5, batching: 0.5, precisionPressure: 0.5, sparsity: 0.5, faultTolerance: 0.5, verificationOverhead: 0.5 },
    },
  ]);

export interface ExperimentSelectionEngineReport {
  readonly contract: typeof EXPERIMENT_SELECTION_CONTRACT;
  readonly honesty: ExperimentSelectionHonestyEnvelope;
  readonly workloadStateDimension: number;
  readonly featureDimension: number;
  readonly scaleTopologyCandidates: number;
  readonly comparison: PolicyComparison;
  readonly competenceLevel: "RECURSIVE_EXPERIMENT_SELECTION_SIMULATION_ONLY";
  readonly reportSha256: string;
}

export function runRecursiveExperimentSelection(
  options: ExperimentLoopOptions = {},
  workloads: readonly { readonly workloadId: string; readonly state: WorkloadState; readonly m194FamilyIndex?: number }[] = M236_WORKLOAD_CATALOG,
): ExperimentSelectionEngineReport {
  const pool = buildExperimentPool(workloads);
  const comparison = compareActiveVsSequential(pool, options);
  const core = {
    contract: EXPERIMENT_SELECTION_CONTRACT,
    honesty: EXPERIMENT_SELECTION_HONESTY,
    workloadStateDimension: WORKLOAD_STATE_DIMENSION,
    featureDimension: FEATURE_DIMENSION,
    scaleTopologyCandidates: CHIP_SCALES.length * TETRAHEDRAL_TOPOLOGIES.length,
    comparison,
    competenceLevel: "RECURSIVE_EXPERIMENT_SELECTION_SIMULATION_ONLY" as const,
  };
  return { ...core, reportSha256: hashOf(core) };
}

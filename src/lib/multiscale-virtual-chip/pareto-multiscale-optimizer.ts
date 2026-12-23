/**
 * M235: Constrained Multi-Objective Pareto Optimizer for the Multiscale Virtual Chip.
 *
 * Pass 1, PR 3 of the Recursive Residual Virtual Chip sequence (M233-M237).
 * Builds strictly additively on M232 (recursive multiscale virtual-chip optimizer),
 * the M194 multiscale virtual-chip evaluator and the replicated tetrahedral fabric.
 *
 * Every objective here is a deterministic SIMULATION_ONLY modeled quantity. No GPU,
 * TPU, FPGA, ASIC, Blackwell or physical-silicon measurement is embedded, inferred
 * or claimed. The Pareto front is modeled evidence only.
 */
import {
  STATE_AXES,
  selfOptimizeVirtualChip,
  type ChipScale,
  type TetrahedralTopology,
  type WorkloadState,
} from "./recursive-self-optimizer";
import {
  CORE_VALUE_METRIC,
  HONEST_BOUNDARIES,
  SCALE_TIERS,
  VALID_CPU_FAMILIES,
  hashOf,
  type CpuFamilyId,
} from "./contract";
import { defaultSizeFor, evaluateScaleModel, workloadStructure } from "./evaluator";
import {
  SUPPORTED_CHIP_COUNTS,
  TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
  getTetrahedralTopology,
} from "../tetrahedral-fabric/topology";

export const PARETO_OPTIMIZER_CONTRACT = "aethel.pareto-multiscale-optimizer/1" as const;

export const CHIP_SCALES: readonly ChipScale[] = Object.freeze(["CELL", "CLUSTER", "GLOBAL"]);
export const TETRAHEDRAL_TOPOLOGIES: readonly TetrahedralTopology[] = Object.freeze([1, 2, 4, 8]);
export const CANDIDATE_COUNT = CHIP_SCALES.length * TETRAHEDRAL_TOPOLOGIES.length;

// ---------------------------------------------------------------------------
// Honesty envelope (attached to every output payload)
// ---------------------------------------------------------------------------

export interface ParetoHonestyBoundary {
  readonly substrateMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly cpuSoleLiveCustomerSubstrate: true;
  readonly measuredHardwareAdvantageClaimed: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly scp4d: "STUB_ONLY";
  readonly modelLabel: "SIMULATION_ONLY_MODEL";
}

export const PARETO_HONESTY: ParetoHonestyBoundary = Object.freeze({
  substrateMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  cpuSoleLiveCustomerSubstrate: true,
  measuredHardwareAdvantageClaimed: false,
  physicalChipStatus: HONEST_BOUNDARIES.physicalChip,
  physicalBoardStatus: TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
  acquisitionGate: HONEST_BOUNDARIES.acquisitionGate,
  gpuTpu: HONEST_BOUNDARIES.gpuTpu,
  scp4d: HONEST_BOUNDARIES.scp4d,
  modelLabel: "SIMULATION_ONLY_MODEL",
});

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function round10(x: number): number {
  return Math.round(x * 1e10) / 1e10;
}

/** Validates x in [0,1]^11 over the canonical M232 axis ordering; fails closed. */
export function assertWorkloadState(state: WorkloadState): void {
  if (STATE_AXES.length !== 11) throw new Error("WORKLOAD_STATE_DIMENSION_MISMATCH");
  for (const axis of STATE_AXES) {
    const v = state[axis];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1) {
      throw new Error("INVALID_WORKLOAD_STATE:" + axis);
    }
  }
}

export const M235_DEFAULT_WORKLOAD: WorkloadState = Object.freeze({
  arithmeticIntensity: 0.7,
  parallelism: 0.8,
  workingSetPressure: 0.75,
  dependencyDensity: 0.55,
  memoryLocality: 0.35,
  communicationIntensity: 0.65,
  batching: 0.6,
  precisionPressure: 0.4,
  sparsity: 0.25,
  faultTolerance: 0.5,
  verificationOverhead: 0.3,
});

export function candidateId(scale: ChipScale, topology: TetrahedralTopology): string {
  return scale + "/K" + topology;
}

// ---------------------------------------------------------------------------
// 1. M232 cost-model mirror (M232 keeps its per-candidate model module-private)
// ---------------------------------------------------------------------------

const M232_TOPOLOGY: Record<TetrahedralTopology, { links: number; diameter: number; degree: number }> = {
  1: { links: 0, diameter: 0, degree: 0 },
  2: { links: 1, diameter: 1, degree: 1 },
  4: { links: 6, diameter: 1, degree: 3 },
  8: { links: 16, diameter: 2, degree: 4 },
};

const M232_WEIGHTS = { compute: 1, memory: 1.25, communication: 1.1, synchronization: 0.65, verification: 0.8 } as const;

export interface M232MirrorComponents {
  readonly compute: number;
  readonly memory: number;
  readonly communication: number;
  readonly synchronization: number;
  readonly verification: number;
  readonly modeledTotalCost: number;
  readonly modeledLatency: number;
  /** Unified M232 modeled cost J = modeledTotalCost + 0.25 * modeledLatency. */
  readonly objectiveJ: number;
}

/** Exact mirror of the M232 per-candidate cost model. */
export function m232MirrorComponents(
  state: WorkloadState,
  scale: ChipScale,
  topology: TetrahedralTopology,
): M232MirrorComponents {
  assertWorkloadState(state);
  const nodes = topology;
  const graph = M232_TOPOLOGY[nodes];
  const scaleFactor = scale === "CELL" ? 1 : scale === "CLUSTER" ? 4 : 16;
  const compute =
    ((1 + state.arithmeticIntensity * 0.4) * (1 + state.precisionPressure * 0.18) *
      (1 - 0.68 * state.parallelism * (1 - 1 / scaleFactor))) /
    (1 + state.batching * 0.22);
  const memory =
    state.workingSetPressure *
    (1.15 - 0.7 * state.memoryLocality) *
    (1 + 0.12 * Math.log2(nodes)) *
    (1 + state.precisionPressure * 0.08) *
    (1 - state.sparsity * 0.12);
  const communication =
    (state.communicationIntensity * graph.diameter * 0.09) / (1 + state.batching * 0.12) +
    ((state.dependencyDensity * graph.links) / Math.max(1, nodes * nodes)) * 0.8;
  const synchronization =
    (nodes <= 1 ? 0 : Math.log2(nodes) * 0.035) + state.faultTolerance * (nodes > 1 ? 0.025 * graph.degree : 0);
  const verification = state.verificationOverhead * (1 + 0.1 * Math.log2(nodes));
  const w = M232_WEIGHTS;
  const total =
    compute * w.compute +
    memory * w.memory +
    communication * w.communication +
    synchronization * w.synchronization +
    verification * w.verification;
  const modeledLatency = compute + memory * 0.65 + communication + synchronization + verification * 0.5;
  const totalR = Number(total.toFixed(8));
  const latencyR = Number(modeledLatency.toFixed(8));
  return {
    compute,
    memory,
    communication,
    synchronization,
    verification,
    modeledTotalCost: totalR,
    modeledLatency: latencyR,
    objectiveJ: Number((totalR + latencyR * 0.25).toFixed(8)),
  };
}

export interface M232ParityResult {
  readonly workloadStatesChecked: number;
  readonly mismatches: number;
  readonly parity: boolean;
  readonly selections: readonly string[];
}

/** The minimum mirrored J over the 12 candidates must equal J of M232 self()'s selection. */
export function checkM232ObjectiveParity(states: readonly WorkloadState[]): M232ParityResult {
  let mismatches = 0;
  const selections: string[] = [];
  for (const state of states) {
    const report = selfOptimizeVirtualChip(state, 1);
    const selectedFor = report.finalState;
    let best = Number.POSITIVE_INFINITY;
    for (const scale of CHIP_SCALES) {
      for (const topology of TETRAHEDRAL_TOPOLOGIES) {
        best = Math.min(best, m232MirrorComponents(selectedFor, scale, topology).objectiveJ);
      }
    }
    const selectedJ = Number((report.selected.modeledTotalCost + report.selected.modeledLatency * 0.25).toFixed(8));
    if (Math.abs(best - selectedJ) > 1e-7) mismatches += 1;
    selections.push(report.selected.scale + "/K" + report.selected.topology);
  }
  return { workloadStatesChecked: states.length, mismatches, parity: mismatches === 0, selections };
}

// ---------------------------------------------------------------------------
// 2. Five-objective constrained evaluation vector F(z, x)
// ---------------------------------------------------------------------------

/**
 * Non-bypassable verification floor: every candidate pays at least this modeled
 * parity/checksum/proof overhead, so verification can never be traded down to zero.
 */
export const VERIFICATION_OVERHEAD_FLOOR = 0.05 as const;
/** Modeled verification coverage saturates at this overhead. */
export const VERIFICATION_COVERAGE_SATURATION = 0.5 as const;
/**
 * Hard minimum verification coverage. A caller-supplied constraint may raise the
 * coverage requirement but can never lower it below this floor.
 */
export const VERIFICATION_COVERAGE_HARD_FLOOR = round10(VERIFICATION_OVERHEAD_FLOOR / VERIFICATION_COVERAGE_SATURATION);

export const OBJECTIVE_NAMES = [
  "latency",
  "energyProxy",
  "computeCost",
  "inverseThroughput",
  "verificationOverhead",
] as const;
export type ObjectiveName = (typeof OBJECTIVE_NAMES)[number];
export const OBJECTIVE_DIMENSION = OBJECTIVE_NAMES.length;

/** All five coordinates expressed as minimization coordinates. */
export type MinimizationVector = readonly [number, number, number, number, number];

export interface ObjectiveVector {
  readonly latency: number;
  readonly energyProxy: number;
  readonly computeCost: number;
  readonly throughput: number;
  readonly inverseThroughput: number;
  readonly verificationOverhead: number;
  readonly verificationCoverage: number;
  readonly usefulOutcomePerCost: number;
}

export interface CandidateEvaluation {
  readonly candidateId: string;
  readonly scale: ChipScale;
  readonly topology: TetrahedralTopology;
  readonly objectives: ObjectiveVector;
  readonly minimizationVector: MinimizationVector;
  readonly m232ObjectiveJ: number;
  readonly fabricLinks: number;
  readonly fabricDiameterHops: number;
  readonly fabricTopologySha256: string;
  readonly m194ModeledRelativeScalingFactor: number;
  readonly m194ModeledParallelEfficiency: number;
  readonly feasible: boolean;
  readonly violations: readonly ViolationCode[];
  readonly honesty: ParetoHonestyBoundary;
}

export type ViolationCode =
  | "LATENCY_BOUND_EXCEEDED"
  | "ENERGY_PROXY_BOUND_EXCEEDED"
  | "COMPUTE_COST_BOUND_EXCEEDED"
  | "THROUGHPUT_FLOOR_NOT_MET"
  | "VERIFICATION_COVERAGE_FLOOR_NOT_MET";

export interface FabricLinkSummary {
  readonly topology: TetrahedralTopology;
  readonly links: number;
  readonly diameterHops: number;
  readonly averageDegree: number;
  readonly topologySha256: string;
}

function fabricSummary(topology: TetrahedralTopology): FabricLinkSummary {
  const t = getTetrahedralTopology(topology);
  return {
    topology,
    links: t.links.length,
    diameterHops: t.diameterHops,
    averageDegree: t.averageDegree,
    topologySha256: t.topologySha256,
  };
}

export interface M194ScaleSummary {
  readonly scale: ChipScale;
  readonly modeledRelativeScalingFactor: number;
  readonly modeledParallelEfficiency: number;
  readonly modeledInterconnectOverheadRatio: number;
}

function familyForState(state: WorkloadState): CpuFamilyId {
  // Deterministic mapping from workload structure to an M194 proof family.
  if (state.sparsity >= 0.6) return "int-sort";
  if (state.arithmeticIntensity >= 0.6) return "int-matmul";
  if (state.precisionPressure >= 0.6) return "modp-convolution";
  return "int-gram";
}

function m194Summary(state: WorkloadState, scale: ChipScale): M194ScaleSummary {
  const family = familyForState(state);
  if (!VALID_CPU_FAMILIES.includes(family)) throw new Error("UNKNOWN_CPU_FAMILY");
  if (!SCALE_TIERS.includes(scale)) throw new Error("UNKNOWN_SCALE_TIER");
  const size = defaultSizeFor(family);
  const structure = workloadStructure(family, size, size * size);
  const m = evaluateScaleModel(structure, scale);
  return {
    scale,
    modeledRelativeScalingFactor: m.modeledRelativeScalingFactor,
    modeledParallelEfficiency: m.modeledParallelEfficiency,
    modeledInterconnectOverheadRatio: m.modeledInterconnectOverheadRatio,
  };
}

/**
 * F(z, x): five deterministic SIMULATION_ONLY modeled objectives for candidate
 * z = (scale, topology) at workload state x.
 */
export function evaluateCandidateObjectives(
  state: WorkloadState,
  scale: ChipScale,
  topology: TetrahedralTopology,
): Omit<CandidateEvaluation, "feasible" | "violations"> {
  assertWorkloadState(state);
  if (!SUPPORTED_CHIP_COUNTS.includes(topology)) throw new Error("UNSUPPORTED_TOPOLOGY");
  const c = m232MirrorComponents(state, scale, topology);
  const fabric = fabricSummary(topology);
  const m194 = m194Summary(state, scale);
  const nodes = topology;
  const scaleFactor = scale === "CELL" ? 1 : scale === "CLUSTER" ? 4 : 16;

  // 1. latency (minimize): M232 critical path + tetrahedral hop + synchronization latency.
  const hopLatency = fabric.diameterHops * 0.02 * (0.5 + state.communicationIntensity);
  const latency = c.modeledLatency + hopLatency + c.synchronization * 0.25;

  // 2. energyProxy (minimize): compute + memory movement + interconnect + sync energy proxy.
  const energyProxy =
    c.compute * (1 + 0.15 * Math.log2(scaleFactor)) +
    c.memory * 1.1 +
    c.communication * 1.2 * (1 + 0.05 * fabric.links / Math.max(1, nodes)) +
    c.synchronization * 0.6;

  // 3. computeCost (minimize): exactly M232's unified modeled cost J.
  const computeCost = c.objectiveJ;

  // 4. throughput (maximize): modeled useful-work rate per unit modeled time.
  const parallelismGain =
    1 + state.parallelism * (scaleFactor - 1) * m194.modeledParallelEfficiency * (nodes / 8 * 0.5 + 0.5);
  const usefulWork =
    parallelismGain *
    (0.5 + 0.5 * state.arithmeticIntensity) *
    (1 + 0.2 * state.batching) *
    (1 - 0.2 * state.dependencyDensity) *
    (1 + 0.1 * state.sparsity);
  const throughput = usefulWork / Math.max(latency, 1e-9);

  // 5. verificationOverhead (minimize) with a non-bypassable floor.
  const verificationOverhead =
    VERIFICATION_OVERHEAD_FLOOR +
    c.verification * M232_WEIGHTS.verification +
    0.01 * Math.log2(nodes) +
    0.015 * state.faultTolerance;
  const verificationCoverage = Math.min(1, verificationOverhead / VERIFICATION_COVERAGE_SATURATION);

  const objectives: ObjectiveVector = {
    latency: round10(latency),
    energyProxy: round10(energyProxy),
    computeCost: round10(computeCost),
    throughput: round10(throughput),
    inverseThroughput: round10(1 / throughput),
    verificationOverhead: round10(verificationOverhead),
    verificationCoverage: round10(verificationCoverage),
    usefulOutcomePerCost: round10(throughput / computeCost),
  };
  return {
    candidateId: candidateId(scale, topology),
    scale,
    topology,
    objectives,
    minimizationVector: [
      objectives.latency,
      objectives.energyProxy,
      objectives.computeCost,
      objectives.inverseThroughput,
      objectives.verificationOverhead,
    ],
    m232ObjectiveJ: c.objectiveJ,
    fabricLinks: fabric.links,
    fabricDiameterHops: fabric.diameterHops,
    fabricTopologySha256: fabric.topologySha256,
    m194ModeledRelativeScalingFactor: m194.modeledRelativeScalingFactor,
    m194ModeledParallelEfficiency: m194.modeledParallelEfficiency,
    honesty: PARETO_HONESTY,
  };
}

// ---------------------------------------------------------------------------
// 3. Fail-closed feasibility constraints
// ---------------------------------------------------------------------------

export interface ParetoConstraintProfile {
  readonly maxLatency: number;
  readonly maxEnergyProxy: number;
  readonly maxComputeCost: number;
  readonly minThroughput: number;
  readonly minVerificationCoverage: number;
}

export const DEFAULT_PARETO_CONSTRAINTS: ParetoConstraintProfile = Object.freeze({
  maxLatency: 2.6,
  maxEnergyProxy: 2.6,
  maxComputeCost: 2.8,
  minThroughput: 0.4,
  minVerificationCoverage: VERIFICATION_COVERAGE_HARD_FLOOR,
});

export interface EffectiveConstraints extends ParetoConstraintProfile {
  readonly requestedMinVerificationCoverage: number;
  readonly verificationFloorRaised: boolean;
}

function assertConstraintNumber(value: number, name: string, allowZero: boolean): void {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || (!allowZero && value === 0)) {
    throw new Error("INVALID_CONSTRAINT_PROFILE:" + name);
  }
}

/**
 * Validates the constraint profile. The verification coverage requirement is
 * raised to the hard floor when a caller supplies a weaker value (non-negotiable).
 */
export function effectiveConstraints(profile: ParetoConstraintProfile = DEFAULT_PARETO_CONSTRAINTS): EffectiveConstraints {
  assertConstraintNumber(profile.maxLatency, "maxLatency", false);
  assertConstraintNumber(profile.maxEnergyProxy, "maxEnergyProxy", false);
  assertConstraintNumber(profile.maxComputeCost, "maxComputeCost", false);
  assertConstraintNumber(profile.minThroughput, "minThroughput", true);
  assertConstraintNumber(profile.minVerificationCoverage, "minVerificationCoverage", true);
  const minVerificationCoverage = Math.max(profile.minVerificationCoverage, VERIFICATION_COVERAGE_HARD_FLOOR);
  return {
    maxLatency: profile.maxLatency,
    maxEnergyProxy: profile.maxEnergyProxy,
    maxComputeCost: profile.maxComputeCost,
    minThroughput: profile.minThroughput,
    minVerificationCoverage,
    requestedMinVerificationCoverage: profile.minVerificationCoverage,
    verificationFloorRaised: minVerificationCoverage > profile.minVerificationCoverage,
  };
}

export function constraintViolations(
  objectives: ObjectiveVector,
  constraints: EffectiveConstraints,
): ViolationCode[] {
  const v: ViolationCode[] = [];
  if (objectives.latency > constraints.maxLatency) v.push("LATENCY_BOUND_EXCEEDED");
  if (objectives.energyProxy > constraints.maxEnergyProxy) v.push("ENERGY_PROXY_BOUND_EXCEEDED");
  if (objectives.computeCost > constraints.maxComputeCost) v.push("COMPUTE_COST_BOUND_EXCEEDED");
  if (objectives.throughput < constraints.minThroughput) v.push("THROUGHPUT_FLOOR_NOT_MET");
  if (
    objectives.verificationCoverage < constraints.minVerificationCoverage ||
    objectives.verificationOverhead < VERIFICATION_OVERHEAD_FLOOR
  ) {
    v.push("VERIFICATION_COVERAGE_FLOOR_NOT_MET");
  }
  return v;
}

/** Evaluates all 12 scale x topology candidates with fail-closed constraint tagging. */
export function evaluateCandidateSet(
  state: WorkloadState,
  profile: ParetoConstraintProfile = DEFAULT_PARETO_CONSTRAINTS,
): CandidateEvaluation[] {
  const constraints = effectiveConstraints(profile);
  const out: CandidateEvaluation[] = [];
  for (const scale of CHIP_SCALES) {
    for (const topology of TETRAHEDRAL_TOPOLOGIES) {
      const base = evaluateCandidateObjectives(state, scale, topology);
      const violations = constraintViolations(base.objectives, constraints);
      out.push({ ...base, feasible: violations.length === 0, violations });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 4. Exact non-dominated sorting and crowding distance
// ---------------------------------------------------------------------------

export interface DominancePoint {
  readonly id: string;
  readonly vector: MinimizationVector;
}

const DOM_EPS = 1e-12;

/** a dominates b iff a <= b on every minimization coordinate and a < b on at least one. */
export function dominates(a: MinimizationVector, b: MinimizationVector): boolean {
  let strictlyBetter = false;
  for (let i = 0; i < OBJECTIVE_DIMENSION; i += 1) {
    if (a[i] > b[i] + DOM_EPS) return false;
    if (a[i] < b[i] - DOM_EPS) strictlyBetter = true;
  }
  return strictlyBetter;
}

export interface RankedPoint extends DominancePoint {
  readonly rank: number;
  readonly crowdingDistance: number;
}

function byId(a: { id: string }, b: { id: string }): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Exact NSGA-II style non-dominated sorting (rank 1 = non-dominated front). */
export function nonDominatedSort(points: readonly DominancePoint[]): RankedPoint[][] {
  const n = points.length;
  const dominatedBy = new Array<number>(n).fill(0);
  const dominatesList: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      if (i === j) continue;
      if (dominates(points[i].vector, points[j].vector)) dominatesList[i].push(j);
      else if (dominates(points[j].vector, points[i].vector)) dominatedBy[i] += 1;
    }
  }
  const fronts: RankedPoint[][] = [];
  let current: number[] = [];
  for (let i = 0; i < n; i += 1) if (dominatedBy[i] === 0) current.push(i);
  let rank = 1;
  const remaining = dominatedBy.slice();
  while (current.length > 0) {
    const frontPoints = current.map((i) => points[i]);
    const crowding = crowdingDistance(frontPoints);
    const front: RankedPoint[] = frontPoints
      .map((p) => ({ ...p, rank, crowdingDistance: crowding.get(p.id) ?? 0 }))
      .sort(byId);
    fronts.push(front);
    const next: number[] = [];
    for (const i of current) {
      for (const j of dominatesList[i]) {
        remaining[j] -= 1;
        if (remaining[j] === 0) next.push(j);
      }
    }
    current = next;
    rank += 1;
  }
  return fronts;
}

/**
 * Exact NSGA-II crowding distance. Boundary points (min/max on a given objective) get
 * +Infinity; interior points accumulate normalized neighbour gaps per objective.
 */
export function crowdingDistance(points: readonly DominancePoint[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const p of points) out.set(p.id, 0);
  if (points.length === 0) return out;
  if (points.length <= 2) {
    for (const p of points) out.set(p.id, Number.POSITIVE_INFINITY);
    return out;
  }
  for (let m = 0; m < OBJECTIVE_DIMENSION; m += 1) {
    const sorted = points.slice().sort((a, b) => a.vector[m] - b.vector[m] || byId(a, b));
    const lo = sorted[0].vector[m];
    const hi = sorted[sorted.length - 1].vector[m];
    const span = hi - lo;
    out.set(sorted[0].id, Number.POSITIVE_INFINITY);
    out.set(sorted[sorted.length - 1].id, Number.POSITIVE_INFINITY);
    for (let i = 1; i < sorted.length - 1; i += 1) {
      const prev = out.get(sorted[i].id) ?? 0;
      if (prev === Number.POSITIVE_INFINITY) continue;
      const gap = span > 0 ? (sorted[i + 1].vector[m] - sorted[i - 1].vector[m]) / span : 0;
      out.set(sorted[i].id, round10(prev + gap));
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 5. Knee-point selection and commercial scalarizer
// ---------------------------------------------------------------------------

export interface KneePointResult {
  readonly candidateId: string;
  readonly utopiaDistance: number;
  readonly normalizedVector: MinimizationVector;
  readonly distances: readonly { readonly candidateId: string; readonly utopiaDistance: number }[];
  readonly method: "NORMALIZED_UTOPIA_DISTANCE";
}

/**
 * Deterministic knee-point selector: on the rank-1 front, normalize each
 * minimization objective to [0,1] over the front's own range, then choose the
 * point with the smallest Euclidean distance to the normalized utopia (0,...,0).
 * Ties break by candidate id.
 */
export function selectKneePoint(front: readonly DominancePoint[]): KneePointResult | null {
  if (front.length === 0) return null;
  const mins: number[] = [];
  const maxs: number[] = [];
  for (let m = 0; m < OBJECTIVE_DIMENSION; m += 1) {
    mins.push(Math.min(...front.map((p) => p.vector[m])));
    maxs.push(Math.max(...front.map((p) => p.vector[m])));
  }
  const distances = front
    .map((p) => {
      const norm = p.vector.map((v, m) => (maxs[m] > mins[m] ? (v - mins[m]) / (maxs[m] - mins[m]) : 0));
      const d = Math.sqrt(norm.reduce((s, v) => s + v * v, 0));
      return {
        candidateId: p.id,
        utopiaDistance: round10(d),
        normalizedVector: norm.map(round10) as unknown as MinimizationVector,
      };
    })
    .sort((a, b) => a.utopiaDistance - b.utopiaDistance || (a.candidateId < b.candidateId ? -1 : a.candidateId > b.candidateId ? 1 : 0));
  const best = distances[0];
  return {
    candidateId: best.candidateId,
    utopiaDistance: best.utopiaDistance,
    normalizedVector: best.normalizedVector,
    distances: distances.map((d) => ({ candidateId: d.candidateId, utopiaDistance: d.utopiaDistance })),
    method: "NORMALIZED_UTOPIA_DISTANCE",
  };
}

export interface CommercialScalarizerResult {
  readonly metric: typeof CORE_VALUE_METRIC;
  readonly modeledProxy: "SIMULATION_ONLY_MODELED_THROUGHPUT_PER_COMPUTE_COST";
  readonly candidateId: string;
  readonly usefulOutcomePerCost: number;
  readonly ranking: readonly { readonly candidateId: string; readonly usefulOutcomePerCost: number }[];
}

/**
 * Commercial-metric scalarizer aligned with "Verified useful outcomes / Total
 * compute cost", strictly as SIMULATION_ONLY modeled evidence: modeled throughput
 * stands in for verified useful outcomes and M232's unified J for compute cost.
 */
export function commercialScalarizer(feasible: readonly CandidateEvaluation[]): CommercialScalarizerResult | null {
  if (feasible.length === 0) return null;
  const ranking = feasible
    .map((c) => ({ candidateId: c.candidateId, usefulOutcomePerCost: c.objectives.usefulOutcomePerCost }))
    .sort((a, b) => b.usefulOutcomePerCost - a.usefulOutcomePerCost || (a.candidateId < b.candidateId ? -1 : a.candidateId > b.candidateId ? 1 : 0));
  return {
    metric: CORE_VALUE_METRIC,
    modeledProxy: "SIMULATION_ONLY_MODELED_THROUGHPUT_PER_COMPUTE_COST",
    candidateId: ranking[0].candidateId,
    usefulOutcomePerCost: ranking[0].usefulOutcomePerCost,
    ranking,
  };
}

// ---------------------------------------------------------------------------
// 6. Deterministic hypervolume proxy
// ---------------------------------------------------------------------------

/**
 * Fixed reference points in minimization coordinates
 * [latency, energyProxy, computeCost, inverseThroughput, verificationOverhead].
 * The ideal is a lower bound used only for normalization; the nadir is the
 * reference point against which dominated volume is measured.
 */
export const HYPERVOLUME_IDEAL: MinimizationVector = Object.freeze([0, 0, 0, 0, 0]) as unknown as MinimizationVector;
export const HYPERVOLUME_NADIR: MinimizationVector = Object.freeze([4, 4, 4, 4, 2]) as unknown as MinimizationVector;

function normalizeForHypervolume(v: MinimizationVector): number[] {
  return v.map((x, m) => {
    const span = HYPERVOLUME_NADIR[m] - HYPERVOLUME_IDEAL[m];
    return Math.max(0, Math.min(1, (x - HYPERVOLUME_IDEAL[m]) / span));
  });
}

export interface HypervolumeResult {
  readonly hypervolume: number;
  readonly pointsConsidered: number;
  readonly pointsOutsideReference: number;
  readonly nadir: MinimizationVector;
  readonly ideal: MinimizationVector;
  readonly method: "EXACT_UNION_OF_DOMINATED_BOXES_INCLUSION_EXCLUSION";
}

/**
 * Normalized dominated hypervolume of a minimization point set relative to the
 * fixed nadir, computed exactly as the union of axis-aligned boxes [p, nadir]
 * via inclusion-exclusion. Points beyond the nadir on a coordinate contribute
 * nothing. Result is in [0, 1].
 */
export function hypervolumeProxy(points: readonly MinimizationVector[]): HypervolumeResult {
  const norm = points.map(normalizeForHypervolume);
  const inside = norm.filter((p) => p.every((x) => x < 1));
  const n = inside.length;
  let volume = 0;
  if (n > 0 && n <= 20) {
    const subsets = 1 << n;
    for (let mask = 1; mask < subsets; mask += 1) {
      const upper = [0, 0, 0, 0, 0];
      let bits = 0;
      for (let i = 0; i < n; i += 1) {
        if ((mask & (1 << i)) === 0) continue;
        bits += 1;
        for (let m = 0; m < OBJECTIVE_DIMENSION; m += 1) upper[m] = Math.max(upper[m], inside[i][m]);
      }
      let box = 1;
      for (let m = 0; m < OBJECTIVE_DIMENSION; m += 1) box *= Math.max(0, 1 - upper[m]);
      volume += bits % 2 === 1 ? box : -box;
    }
  } else if (n > 20) {
    throw new Error("HYPERVOLUME_POINT_LIMIT_EXCEEDED");
  }
  return {
    hypervolume: round10(Math.max(0, Math.min(1, volume))),
    pointsConsidered: points.length,
    pointsOutsideReference: points.length - inside.length,
    nadir: HYPERVOLUME_NADIR,
    ideal: HYPERVOLUME_IDEAL,
    method: "EXACT_UNION_OF_DOMINATED_BOXES_INCLUSION_EXCLUSION",
  };
}

// ---------------------------------------------------------------------------
// 7. Constrained Pareto optimization report
// ---------------------------------------------------------------------------

export type ParetoStatus = "PARETO_FRONT_READY" | "FEASIBLE_FRONT_EMPTY";

export interface FrontSummary {
  readonly rank: number;
  readonly members: readonly {
    readonly candidateId: string;
    readonly crowdingDistance: number | "INFINITE";
  }[];
}

export interface ParetoOptimizationReport {
  readonly contract: typeof PARETO_OPTIMIZER_CONTRACT;
  readonly status: ParetoStatus;
  readonly workloadState: WorkloadState;
  readonly constraints: EffectiveConstraints;
  readonly candidates: readonly CandidateEvaluation[];
  readonly feasibleCount: number;
  readonly infeasibleCount: number;
  readonly fronts: readonly FrontSummary[];
  readonly paretoFront: readonly string[];
  readonly kneePoint: KneePointResult | null;
  readonly commercialSelection: CommercialScalarizerResult | null;
  readonly hypervolume: HypervolumeResult;
  readonly failClosedReasons: readonly string[];
  readonly honesty: ParetoHonestyBoundary;
  readonly reportSha256: string;
}

function frontSummaries(fronts: readonly RankedPoint[][]): FrontSummary[] {
  return fronts.map((front, idx) => ({
    rank: idx + 1,
    members: front.map((p) => ({
      candidateId: p.id,
      crowdingDistance: p.crowdingDistance === Number.POSITIVE_INFINITY ? ("INFINITE" as const) : p.crowdingDistance,
    })),
  }));
}

/**
 * Constrained multi-objective Pareto optimization over the 12 scale x topology
 * candidates for one 11D workload state. Infeasible candidates are excluded
 * before dominance sorting; an empty feasible set fails closed.
 */
export function optimizeParetoFront(
  state: WorkloadState = M235_DEFAULT_WORKLOAD,
  profile: ParetoConstraintProfile = DEFAULT_PARETO_CONSTRAINTS,
): ParetoOptimizationReport {
  assertWorkloadState(state);
  const constraints = effectiveConstraints(profile);
  const candidates = evaluateCandidateSet(state, profile);
  const feasible = candidates.filter((c) => c.feasible);
  const fronts = nonDominatedSort(feasible.map((c) => ({ id: c.candidateId, vector: c.minimizationVector })));
  const rank1 = fronts.length > 0 ? fronts[0] : [];
  const status: ParetoStatus = feasible.length === 0 ? "FEASIBLE_FRONT_EMPTY" : "PARETO_FRONT_READY";
  const failClosedReasons: string[] = [];
  if (status === "FEASIBLE_FRONT_EMPTY") {
    failClosedReasons.push("FEASIBLE_FRONT_EMPTY");
    const codes = new Set<ViolationCode>();
    for (const c of candidates) for (const v of c.violations) codes.add(v);
    for (const code of Array.from(codes).sort()) failClosedReasons.push(code);
  }
  if (constraints.verificationFloorRaised) failClosedReasons.push("VERIFICATION_COVERAGE_REQUIREMENT_RAISED_TO_HARD_FLOOR");
  const payload = {
    contract: PARETO_OPTIMIZER_CONTRACT,
    status,
    workloadState: { ...state },
    constraints,
    candidates,
    feasibleCount: feasible.length,
    infeasibleCount: candidates.length - feasible.length,
    fronts: frontSummaries(fronts),
    paretoFront: rank1.map((p) => p.id),
    kneePoint: selectKneePoint(rank1),
    commercialSelection: commercialScalarizer(feasible),
    hypervolume: hypervolumeProxy(rank1.map((p) => p.vector)),
    failClosedReasons,
    honesty: PARETO_HONESTY,
  };
  return { ...payload, reportSha256: hashOf(payload) };
}

// ---------------------------------------------------------------------------
// 8. Workload sweep
// ---------------------------------------------------------------------------

export interface WorkloadSweepEntry {
  readonly workloadId: string;
  readonly status: ParetoStatus;
  readonly paretoFront: readonly string[];
  readonly kneePointId: string | null;
  readonly commercialSelectionId: string | null;
  readonly hypervolume: number;
  readonly reportSha256: string;
}

export interface WorkloadSweepReport {
  readonly contract: typeof PARETO_OPTIMIZER_CONTRACT;
  readonly entries: readonly WorkloadSweepEntry[];
  readonly frontReadyCount: number;
  readonly emptyFrontCount: number;
  readonly distinctFrontCount: number;
  readonly honesty: ParetoHonestyBoundary;
  readonly sweepSha256: string;
}

/** Deterministic workload sweep: runs the constrained Pareto optimizer per workload. */
export function sweepWorkloads(
  workloads: readonly { readonly workloadId: string; readonly state: WorkloadState }[],
  profile: ParetoConstraintProfile = DEFAULT_PARETO_CONSTRAINTS,
): WorkloadSweepReport {
  const entries: WorkloadSweepEntry[] = workloads.map((w) => {
    const r = optimizeParetoFront(w.state, profile);
    return {
      workloadId: w.workloadId,
      status: r.status,
      paretoFront: r.paretoFront,
      kneePointId: r.kneePoint ? r.kneePoint.candidateId : null,
      commercialSelectionId: r.commercialSelection ? r.commercialSelection.candidateId : null,
      hypervolume: r.hypervolume.hypervolume,
      reportSha256: r.reportSha256,
    };
  });
  const payload = {
    contract: PARETO_OPTIMIZER_CONTRACT,
    entries,
    frontReadyCount: entries.filter((e) => e.status === "PARETO_FRONT_READY").length,
    emptyFrontCount: entries.filter((e) => e.status === "FEASIBLE_FRONT_EMPTY").length,
    distinctFrontCount: new Set(entries.map((e) => e.paretoFront.join(","))).size,
    honesty: PARETO_HONESTY,
  };
  return { ...payload, sweepSha256: hashOf(payload) };
}

/** Deterministic sweep workloads spanning compute-, memory-, communication- and verification-heavy regimes. */
export const M235_SWEEP_WORKLOADS: readonly { readonly workloadId: string; readonly state: WorkloadState }[] = Object.freeze([
  { workloadId: "default", state: M235_DEFAULT_WORKLOAD },
  {
    workloadId: "compute-dense",
    state: { ...M235_DEFAULT_WORKLOAD, arithmeticIntensity: 0.95, parallelism: 0.95, communicationIntensity: 0.2, dependencyDensity: 0.2 },
  },
  {
    workloadId: "memory-heavy",
    state: { ...M235_DEFAULT_WORKLOAD, workingSetPressure: 0.95, memoryLocality: 0.1, arithmeticIntensity: 0.3 },
  },
  {
    workloadId: "communication-heavy",
    state: { ...M235_DEFAULT_WORKLOAD, communicationIntensity: 0.95, dependencyDensity: 0.9, batching: 0.2 },
  },
  {
    workloadId: "verification-heavy",
    state: { ...M235_DEFAULT_WORKLOAD, verificationOverhead: 0.95, faultTolerance: 0.9 },
  },
  {
    workloadId: "serial-small",
    state: { ...M235_DEFAULT_WORKLOAD, parallelism: 0.05, batching: 0.1, arithmeticIntensity: 0.4 },
  },
]);

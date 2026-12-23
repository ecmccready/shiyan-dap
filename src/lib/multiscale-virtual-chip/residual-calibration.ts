/**
 * M233: Residual Calibration Engine — Recursive Residual Virtual Chip Framework.
 *
 * Builds additively on M232 (recursive multiscale virtual-chip optimizer) and the
 * M194 multiscale virtual-chip / replicated tetrahedral fabric evaluators.
 *
 * Mathematical model and calibration harness only. Every observation used here is
 * produced by a deterministic SIMULATION_SYNTHETIC_HARNESS; no GPU, TPU, FPGA,
 * ASIC, Blackwell or physical-silicon measurement is embedded, inferred or claimed.
 * The engine is structured so that future CPU_LIVE_MEASURED observations can be
 * ingested with their provenance kept strictly separate from synthetic ones.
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
  hashOf,
  type ScaleTier,
} from "./contract";
import { defaultSizeFor, evaluateScaleModel, workloadStructure } from "./evaluator";
import {
  SUPPORTED_CHIP_COUNTS,
  TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
  getTetrahedralTopology,
} from "../tetrahedral-fabric/topology";

export const RESIDUAL_CALIBRATION_CONTRACT = "aethel.residual-calibration-engine/1" as const;

export type MeasurementProvenance = "SIMULATION_SYNTHETIC_HARNESS" | "CPU_LIVE_MEASURED";
export type HeldOutGateVerdict = "PASS" | "FAIL";

// ---------------------------------------------------------------------------
// Honesty boundary (attached to every output payload)
// ---------------------------------------------------------------------------

export interface ResidualHonestyBoundary {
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
}

export const RESIDUAL_HONESTY: ResidualHonestyBoundary = Object.freeze({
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
});

// ---------------------------------------------------------------------------
// 1. Eleven-dimensional workload state (canonical M232 coordinate space)
// ---------------------------------------------------------------------------

export const WORKLOAD_STATE_DIMENSION = 11 as const;
export { STATE_AXES };
export type { ChipScale, TetrahedralTopology, WorkloadState };

export const CHIP_SCALES: readonly ChipScale[] = Object.freeze(["CELL", "CLUSTER", "GLOBAL"]);
export const TETRAHEDRAL_TOPOLOGIES: readonly TetrahedralTopology[] = Object.freeze([1, 2, 4, 8]);

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/** Validates x ∈ [0,1]^11 over the canonical M232 axis ordering; fails closed. */
export function assertWorkloadState(state: WorkloadState): void {
  if (STATE_AXES.length !== WORKLOAD_STATE_DIMENSION) throw new Error("WORKLOAD_STATE_DIMENSION_MISMATCH");
  for (const axis of STATE_AXES) {
    const v = state[axis];
    if (!Number.isFinite(v) || v < 0 || v > 1) throw new Error("INVALID_WORKLOAD_STATE:" + axis);
  }
}

export function clampWorkloadState(state: WorkloadState): WorkloadState {
  const out = {} as Record<(typeof STATE_AXES)[number], number>;
  for (const axis of STATE_AXES) out[axis] = clamp01(Number.isFinite(state[axis]) ? state[axis] : 0);
  return out;
}

export function workloadStateVector(state: WorkloadState): number[] {
  assertWorkloadState(state);
  return STATE_AXES.map((axis) => state[axis]);
}

// ---------------------------------------------------------------------------
// 2. Tetrahedron-warped topology G = (V, E, W)
// ---------------------------------------------------------------------------

export interface WeightedTopologyEdge {
  readonly from: number;
  readonly to: number;
  readonly kind: string;
  readonly weight: number;
}

export interface WeightedTopologyGraph {
  readonly topology: TetrahedralTopology;
  readonly scale: ChipScale;
  readonly scaleTier: ScaleTier;
  readonly vertices: readonly number[];
  readonly edges: readonly WeightedTopologyEdge[];
  readonly weightedDistanceMatrix: readonly (readonly number[])[];
  readonly hopDistanceMatrix: readonly (readonly number[])[];
  readonly weightedDiameter: number;
  readonly meanWeightedDistance: number;
  readonly hopDiameter: number;
  readonly congestionProxy: number;
  readonly spectralProxy: number;
  readonly warpFactor: number;
  readonly fabricTopologySha256: string;
  readonly modelLabel: "SIMULATION_ONLY_MODEL";
}

const SCALE_LINK_STRETCH: Record<ChipScale, number> = { CELL: 1, CLUSTER: 1.5, GLOBAL: 2.25 };

/**
 * Explicit weighted graph G = (V, E, W) over a replicated tetrahedral topology.
 * Vertices and edges come from the tetrahedral-fabric topology (K1/K2/K4/K8);
 * edge weights are warped by the 11D workload state and the M194 scale tier:
 *   w_e = stretch(scale) * (1 + communicationIntensity * (bridge ? 1.6 : 1))
 *         * (1 + 0.5 * dependencyDensity) * (1 - 0.3 * batching)
 * Shortest weighted paths are solved with Floyd–Warshall. The congestion proxy is
 * the maximum number of shortest paths crossing one edge divided by |V|(|V|-1);
 * the spectral proxy is the normalized Laplacian trace per vertex (2|E|/|V|).
 */
export function buildWeightedTopologyGraph(
  state: WorkloadState,
  scale: ChipScale,
  topology: TetrahedralTopology,
): WeightedTopologyGraph {
  assertWorkloadState(state);
  if (!CHIP_SCALES.includes(scale)) throw new Error("INVALID_CHIP_SCALE");
  if (!SUPPORTED_CHIP_COUNTS.includes(topology)) throw new Error("INVALID_TETRAHEDRAL_TOPOLOGY");
  const fabric = getTetrahedralTopology(topology);
  const n = topology;
  const stretch = SCALE_LINK_STRETCH[scale];
  const edges: WeightedTopologyEdge[] = fabric.links.map((link) => {
    const bridge = link.kind === "inter_tetrahedron_bridge" ? 1.6 : 1;
    const weight =
      stretch *
      (1 + state.communicationIntensity * bridge) *
      (1 + 0.5 * state.dependencyDensity) *
      (1 - 0.3 * state.batching);
    return { from: link.from, to: link.to, kind: link.kind, weight: round10(Math.max(1e-6, weight)) };
  });

  const INF = Number.POSITIVE_INFINITY;
  const dist: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : INF)),
  );
  for (const e of edges) {
    dist[e.from][e.to] = Math.min(dist[e.from][e.to], e.weight);
    dist[e.to][e.from] = Math.min(dist[e.to][e.from], e.weight);
  }
  for (let k = 0; k < n; k += 1) {
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        if (dist[i][k] + dist[k][j] < dist[i][j]) dist[i][j] = dist[i][k] + dist[k][j];
      }
    }
  }

  let weightedDiameter = 0;
  let distanceSum = 0;
  let pairs = 0;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const d = dist[i][j];
      if (Number.isFinite(d)) {
        weightedDiameter = Math.max(weightedDiameter, d);
        distanceSum += d;
        pairs += 1;
      }
    }
  }

  // Congestion proxy: count, per edge, ordered pairs whose shortest path uses it.
  const load = edges.map(() => 0);
  for (let s = 0; s < n; s += 1) {
    for (let t = 0; t < n; t += 1) {
      if (s === t) continue;
      // Walk greedily from t back toward s along a shortest-path predecessor.
      let current = t;
      let guard = 0;
      while (current !== s && guard < n + 2) {
        guard += 1;
        let moved = false;
        for (let idx = 0; idx < edges.length; idx += 1) {
          const e = edges[idx];
          const other = e.from === current ? e.to : e.to === current ? e.from : -1;
          if (other < 0) continue;
          if (Math.abs(dist[s][other] + e.weight - dist[s][current]) < 1e-9) {
            load[idx] += 1;
            current = other;
            moved = true;
            break;
          }
        }
        if (!moved) break;
      }
    }
  }
  const maxLoad = load.length > 0 ? Math.max(...load) : 0;
  const congestionProxy = n > 1 ? maxLoad / (n * (n - 1)) : 0;
  const spectralProxy = n > 0 ? (2 * edges.length) / n : 0;
  const hopDiameter = fabric.diameterHops;
  const unwarped = stretch * Math.max(hopDiameter, n > 1 ? 1 : 0);
  const warpFactor = unwarped > 0 ? weightedDiameter / unwarped : 1;

  return {
    topology,
    scale,
    scaleTier: scale,
    vertices: Array.from({ length: n }, (_, i) => i),
    edges,
    weightedDistanceMatrix: dist.map((row) => row.map((d) => (Number.isFinite(d) ? round10(d) : -1))),
    hopDistanceMatrix: fabric.hopDistanceMatrix.map((row) => [...row]),
    weightedDiameter: round10(weightedDiameter),
    meanWeightedDistance: round10(pairs > 0 ? distanceSum / pairs : 0),
    hopDiameter,
    congestionProxy: round10(congestionProxy),
    spectralProxy: round10(spectralProxy),
    warpFactor: round10(warpFactor),
    fabricTopologySha256: fabric.topologySha256,
    modelLabel: "SIMULATION_ONLY_MODEL",
  };
}

// ---------------------------------------------------------------------------
// 3. M232 reference objective J = wc*C + wm*M + wn*N + ws*S + wv*V + 0.25*L
// ---------------------------------------------------------------------------

const M232_TOPOLOGY: Record<TetrahedralTopology, { links: number; diameter: number; degree: number }> = {
  1: { links: 0, diameter: 0, degree: 0 },
  2: { links: 1, diameter: 1, degree: 1 },
  4: { links: 6, diameter: 1, degree: 3 },
  8: { links: 16, diameter: 2, degree: 4 },
};

const M232_WEIGHTS = { compute: 1, memory: 1.25, communication: 1.1, synchronization: 0.65, verification: 0.8 } as const;

export interface ReferenceCandidateComponents {
  readonly compute: number;
  readonly memory: number;
  readonly communication: number;
  readonly synchronization: number;
  readonly verification: number;
  readonly modeledTotalCost: number;
  readonly modeledLatency: number;
  readonly objectiveJ: number;
}

/**
 * Exact mirror of the M232 per-candidate cost model (M232 keeps it module-private).
 * The checker verifies parity: the minimum mirrored objective over the 12 candidates
 * must equal the objective of the candidate M232's exported self() selects.
 */
export function m232ReferenceComponents(
  state: WorkloadState,
  scale: ChipScale,
  topology: TetrahedralTopology,
): ReferenceCandidateComponents {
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
  return {
    compute,
    memory,
    communication,
    synchronization,
    verification,
    modeledTotalCost: Number(total.toFixed(8)),
    modeledLatency: Number(modeledLatency.toFixed(8)),
    objectiveJ: Number((Number(total.toFixed(8)) + Number(modeledLatency.toFixed(8)) * 0.25).toFixed(8)),
  };
}

export interface M232ParityResult {
  readonly workloadStatesChecked: number;
  readonly mismatches: number;
  readonly parity: boolean;
  readonly selections: readonly string[];
}

/** Checks the mirrored M232 objective against M232's exported self() selection. */
export function checkM232ObjectiveParity(states: readonly WorkloadState[]): M232ParityResult {
  let mismatches = 0;
  const selections: string[] = [];
  for (const state of states) {
    // self() may move the state within its iteration; compare against the state it selected for.
    const report = selfOptimizeVirtualChip(state, 1);
    const selected = report.selected;
    const selectedFor = report.finalState;
    let best = Number.POSITIVE_INFINITY;
    for (const scale of CHIP_SCALES) {
      for (const topology of TETRAHEDRAL_TOPOLOGIES) {
        best = Math.min(best, m232ReferenceComponents(selectedFor, scale, topology).objectiveJ);
      }
    }
    const selectedJ = Number((selected.modeledTotalCost + selected.modeledLatency * 0.25).toFixed(8));
    if (Math.abs(best - selectedJ) > 1e-7) mismatches += 1;
    selections.push(selected.scale + "/K" + selected.topology);
  }
  return { workloadStatesChecked: states.length, mismatches, parity: mismatches === 0, selections };
}

// ---------------------------------------------------------------------------
// 3b. Analytical Blackwell-class reference baseline
// ---------------------------------------------------------------------------

export interface AnalyticalReferenceBaseline {
  readonly referenceClass: "BLACKWELL_CLASS_ANALYTICAL_REFERENCE";
  readonly substrateMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly measuredHardwareAdvantageEstablished: false;
  readonly physicalBoardStatus: "needs real board";
  readonly referenceComponents: ReferenceCandidateComponents;
  readonly m194ModeledRelativeScalingFactor: number;
  readonly m194ModeledInterconnectOverheadRatio: number;
  readonly yReference: number;
}

/**
 * y_ref(x, z): M232 objective for (scale, topology), modulated by the M194
 * multiscale evaluator's modeled relative scaling factor for the same scale tier.
 * This is an analytical reference class, not a Blackwell device measurement.
 */
export function analyticalReferenceBaseline(
  state: WorkloadState,
  scale: ChipScale,
  topology: TetrahedralTopology,
  m194FamilyIndex = 0,
): AnalyticalReferenceBaseline {
  const components = m232ReferenceComponents(state, scale, topology);
  const family = VALID_CPU_FAMILIES[m194FamilyIndex % VALID_CPU_FAMILIES.length];
  const size = defaultSizeFor(family);
  const structure = workloadStructure(family, size, size);
  const m194 = evaluateScaleModel(structure, scale);
  const modulation = 1 / Math.max(1e-6, m194.modeledRelativeScalingFactor);
  return {
    referenceClass: "BLACKWELL_CLASS_ANALYTICAL_REFERENCE",
    substrateMode: "SIMULATION_ONLY",
    evidenceOnly: true,
    measuredHardwareAdvantageEstablished: false,
    physicalBoardStatus: "needs real board",
    referenceComponents: components,
    m194ModeledRelativeScalingFactor: m194.modeledRelativeScalingFactor,
    m194ModeledInterconnectOverheadRatio: m194.modeledInterconnectOverheadRatio,
    yReference: round10(components.objectiveJ * modulation),
  };
}

// ---------------------------------------------------------------------------
// Observations & feature map Φ(x, z)
// ---------------------------------------------------------------------------

export interface CalibrationObservation {
  readonly workloadId: string;
  readonly state: WorkloadState;
  readonly scale: ChipScale;
  readonly topology: TetrahedralTopology;
  readonly yMeasured: number;
  readonly provenance: MeasurementProvenance;
  readonly m194FamilyIndex?: number;
}

export const FEATURE_NAMES = [
  "bias",
  ...STATE_AXES.map((axis) => "x." + axis),
  "z.scaleCluster",
  "z.scaleGlobal",
  "z.log2Topology",
  "g.weightedDiameter",
  "g.meanWeightedDistance",
  "g.congestionProxy",
  "g.warpFactor",
  "g.spectralProxy",
  "m194.interconnectOverhead",
] as const;

export const FEATURE_DIMENSION = FEATURE_NAMES.length;

export function featureMap(observation: CalibrationObservation): number[] {
  const { state, scale, topology } = observation;
  assertWorkloadState(state);
  const g = buildWeightedTopologyGraph(state, scale, topology);
  const ref = analyticalReferenceBaseline(state, scale, topology, observation.m194FamilyIndex ?? 0);
  return [
    1,
    ...STATE_AXES.map((axis) => state[axis]),
    scale === "CLUSTER" ? 1 : 0,
    scale === "GLOBAL" ? 1 : 0,
    Math.log2(topology) / 3,
    g.weightedDiameter / 8,
    g.meanWeightedDistance / 8,
    g.congestionProxy,
    g.warpFactor / 4,
    g.spectralProxy / 4,
    ref.m194ModeledInterconnectOverheadRatio,
  ];
}

// ---------------------------------------------------------------------------
// Deterministic linear algebra (Gauss–Jordan with partial pivoting)
// ---------------------------------------------------------------------------

type Matrix = number[][];

function identity(p: number): Matrix {
  return Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => (i === j ? 1 : 0)));
}

/** Solves A X = B for square A; returns X. Deterministic; throws on singular A. */
function solveLinearSystem(a: Matrix, b: Matrix): Matrix {
  const p = a.length;
  const cols = b[0]?.length ?? 0;
  const m: number[][] = a.map((row, i) => [...row, ...b[i]]);
  for (let col = 0; col < p; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < p; r += 1) {
      if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    }
    if (!(Math.abs(m[pivot][col]) > 1e-14)) throw new Error("SINGULAR_RIDGE_SYSTEM");
    if (pivot !== col) {
      const tmp = m[pivot];
      m[pivot] = m[col];
      m[col] = tmp;
    }
    const pv = m[col][col];
    for (let c = col; c < p + cols; c += 1) m[col][c] /= pv;
    for (let r = 0; r < p; r += 1) {
      if (r === col) continue;
      const f = m[r][col];
      if (f === 0) continue;
      for (let c = col; c < p + cols; c += 1) m[r][c] -= f * m[col][c];
    }
  }
  return m.map((row) => row.slice(p));
}

function matVec(a: Matrix, v: readonly number[]): number[] {
  return a.map((row) => row.reduce((acc, x, j) => acc + x * v[j], 0));
}

function dot(a: readonly number[], b: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i += 1) s += a[i] * b[i];
  return s;
}

function round10(v: number): number {
  return Number(v.toFixed(10));
}

function rmse(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return Math.sqrt(values.reduce((acc, v) => acc + v * v, 0) / values.length);
}

function mae(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((acc, v) => acc + Math.abs(v), 0) / values.length;
}

function mean(values: readonly number[]): number {
  return values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length;
}

function variance(values: readonly number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  return values.reduce((acc, v) => acc + (v - m) * (v - m), 0) / (values.length - 1);
}

// ---------------------------------------------------------------------------
// 3c. Regularized least squares (ridge) residual calibration
// ---------------------------------------------------------------------------

export interface CalibratedResidualModel {
  readonly contract: typeof RESIDUAL_CALIBRATION_CONTRACT;
  readonly referenceClass: "BLACKWELL_CLASS_ANALYTICAL_REFERENCE";
  readonly theta: readonly number[];
  readonly lambda: number;
  readonly featureNames: readonly string[];
  readonly trainWorkloadIds: readonly string[];
  readonly trainObservationCount: number;
  readonly provenanceCounts: Readonly<Record<MeasurementProvenance, number>>;
  readonly residualsBefore: readonly number[];
  readonly residualsAfter: readonly number[];
  readonly rmseBefore: number;
  readonly rmseAfter: number;
  readonly maeBefore: number;
  readonly maeAfter: number;
  readonly sigmaNoise: number;
  readonly priorSigmaNoise: number;
  readonly ridgePenalty: number;
  readonly conditionNumberEstimate: number;
  readonly posteriorCovariance: readonly (readonly number[])[];
  readonly normalMatrix: readonly (readonly number[])[];
  readonly calibrated: boolean;
  readonly modelSha256: string;
  readonly honesty: ResidualHonestyBoundary;
}

export interface RidgeOptions {
  readonly lambda?: number;
  readonly priorSigmaNoise?: number;
}

function assertProvenance(p: MeasurementProvenance): void {
  if (p !== "SIMULATION_SYNTHETIC_HARNESS" && p !== "CPU_LIVE_MEASURED") {
    throw new Error("INVALID_MEASUREMENT_PROVENANCE");
  }
}

function designMatrix(observations: readonly CalibrationObservation[]): { phi: Matrix; yRef: number[]; y: number[] } {
  const phi: Matrix = [];
  const yRef: number[] = [];
  const y: number[] = [];
  for (const o of observations) {
    assertProvenance(o.provenance);
    if (!Number.isFinite(o.yMeasured)) throw new Error("INVALID_MEASURED_VALUE");
    phi.push(featureMap(o));
    yRef.push(analyticalReferenceBaseline(o.state, o.scale, o.topology, o.m194FamilyIndex ?? 0).yReference);
    y.push(o.yMeasured);
  }
  return { phi, yRef, y };
}

/**
 * Ridge update: (ΦᵀΦ + λI) Δθ = Φᵀ r₀ with r₀ = y_measured − y_ref (θ₀ = 0).
 * Posterior covariance Σ = σ_noise² (ΦᵀΦ + λI)⁻¹.
 */
export function fitResidualCalibration(
  observations: readonly CalibrationObservation[],
  options: RidgeOptions = {},
): CalibratedResidualModel {
  const lambda = options.lambda ?? 0.05;
  if (!(lambda > 0) || !Number.isFinite(lambda)) throw new Error("INVALID_RIDGE_LAMBDA");
  if (observations.length === 0) throw new Error("EMPTY_CALIBRATION_SET");
  const p = FEATURE_DIMENSION;
  const { phi, yRef, y } = designMatrix(observations);
  const r0 = y.map((v, i) => v - yRef[i]);

  const normal: Matrix = identity(p).map((row) => row.map((v) => v * lambda));
  const rhs: number[] = new Array<number>(p).fill(0);
  for (let i = 0; i < phi.length; i += 1) {
    for (let a = 0; a < p; a += 1) {
      rhs[a] += phi[i][a] * r0[i];
      for (let b = 0; b < p; b += 1) normal[a][b] += phi[i][a] * phi[i][b];
    }
  }
  const theta = solveLinearSystem(normal, rhs.map((v) => [v])).map((row) => row[0]);
  const inverse = solveLinearSystem(normal, identity(p));

  const residualsAfter = r0.map((r, i) => r - dot(phi[i], theta));
  const dof = Math.max(1, observations.length - p);
  const sigmaNoise = Math.sqrt(residualsAfter.reduce((acc, r) => acc + r * r, 0) / dof);
  const priorDof = Math.max(1, observations.length - 1);
  const priorSigmaNoise = Math.sqrt(r0.reduce((acc, r) => acc + r * r, 0) / priorDof);
  const posterior = inverse.map((row) => row.map((v) => v * sigmaNoise * sigmaNoise));

  // Condition-number estimate: (trace/p) / λ bounds κ from below for SPD ridge matrices.
  const trace = normal.reduce((acc, row, i) => acc + row[i], 0);
  const conditionNumberEstimate = trace / p / lambda;
  const ridgePenalty = lambda * dot(theta, theta);

  const provenanceCounts: Record<MeasurementProvenance, number> = {
    SIMULATION_SYNTHETIC_HARNESS: 0,
    CPU_LIVE_MEASURED: 0,
  };
  for (const o of observations) provenanceCounts[o.provenance] += 1;

  const core = {
    theta: theta.map(round10),
    lambda,
    trainWorkloadIds: [...new Set(observations.map((o) => o.workloadId))].sort(),
    trainObservationCount: observations.length,
  };
  return {
    contract: RESIDUAL_CALIBRATION_CONTRACT,
    referenceClass: "BLACKWELL_CLASS_ANALYTICAL_REFERENCE",
    theta: theta.map(round10),
    lambda,
    featureNames: FEATURE_NAMES,
    trainWorkloadIds: core.trainWorkloadIds,
    trainObservationCount: observations.length,
    provenanceCounts,
    residualsBefore: r0.map(round10),
    residualsAfter: residualsAfter.map(round10),
    rmseBefore: round10(rmse(r0)),
    rmseAfter: round10(rmse(residualsAfter)),
    maeBefore: round10(mae(r0)),
    maeAfter: round10(mae(residualsAfter)),
    sigmaNoise: round10(sigmaNoise),
    priorSigmaNoise: round10(priorSigmaNoise),
    ridgePenalty: round10(ridgePenalty),
    conditionNumberEstimate: round10(conditionNumberEstimate),
    posteriorCovariance: posterior.map((row) => row.map(round10)),
    normalMatrix: normal.map((row) => row.map(round10)),
    calibrated: true,
    modelSha256: hashOf(core),
    honesty: RESIDUAL_HONESTY,
  };
}

export interface PredictionResult {
  readonly yReference: number;
  readonly residualCorrection: number;
  readonly yHat: number;
  readonly sigma: number;
  readonly honesty: ResidualHonestyBoundary;
}

/** ŷ = f_θ(x, z) = y_ref(x, z) + Φ(x, z)ᵀ θ, with σ(x, z) = √(σ_noise² + Φᵀ Σ Φ / σ_noise² · σ_noise²). */
export function predictCalibrated(model: CalibratedResidualModel, observation: CalibrationObservation): PredictionResult {
  const phi = featureMap(observation);
  const ref = analyticalReferenceBaseline(
    observation.state,
    observation.scale,
    observation.topology,
    observation.m194FamilyIndex ?? 0,
  );
  const correction = dot(phi, model.theta);
  return {
    yReference: ref.yReference,
    residualCorrection: round10(correction),
    yHat: round10(ref.yReference + correction),
    sigma: round10(predictiveUncertainty(model, phi)),
    honesty: RESIDUAL_HONESTY,
  };
}

/** σ(x, z) = √(σ_noise² + Φᵀ (ΦᵀΦ + λI)⁻¹ Φ) = √(σ_noise² + Φᵀ Σ Φ / σ_noise²). */
export function predictiveUncertainty(model: CalibratedResidualModel, phi: readonly number[]): number {
  const inv = solveLinearSystem(
    model.normalMatrix.map((row) => [...row]),
    identity(model.normalMatrix.length),
  );
  const v = matVec(inv, phi);
  return Math.sqrt(Math.max(0, model.sigmaNoise * model.sigmaNoise + dot(phi, v)));
}

/** Prior (uncalibrated) uncertainty using Σ₀ = σ₀² (λI)⁻¹. */
export function priorPredictiveUncertainty(lambda: number, priorSigmaNoise: number, phi: readonly number[]): number {
  return Math.sqrt(priorSigmaNoise * priorSigmaNoise + dot(phi, phi) / lambda);
}

/** Residual r = y_measured − ŷ with its provenance preserved. */
export function residualOf(
  model: CalibratedResidualModel,
  observation: CalibrationObservation,
): { readonly residual: number; readonly provenance: MeasurementProvenance } {
  assertProvenance(observation.provenance);
  const pred = predictCalibrated(model, observation);
  return { residual: round10(observation.yMeasured - pred.yHat), provenance: observation.provenance };
}

// ---------------------------------------------------------------------------
// 4. Unified multi-objective J(z, x) with fail-closed constraints
// ---------------------------------------------------------------------------

export interface FeasibilityConstraints {
  readonly memoryCeiling: number;
  readonly powerEnvelopeProxy: number;
  readonly latencyBound: number;
  readonly uncertaintyCap: number;
}

export const DEFAULT_CONSTRAINTS: FeasibilityConstraints = Object.freeze({
  memoryCeiling: 1.6,
  powerEnvelopeProxy: 2.4,
  latencyBound: 3.2,
  uncertaintyCap: 0.6,
});

export interface UnifiedObjectiveResult {
  readonly scale: ChipScale;
  readonly topology: TetrahedralTopology;
  readonly m232ObjectiveJ: number;
  readonly calibratedPrediction: number;
  readonly residualBiasCorrection: number;
  readonly uncertainty: number;
  readonly riskPenalty: number;
  readonly unifiedJ: number;
  readonly feasible: boolean;
  readonly violations: readonly string[];
  readonly honesty: ResidualHonestyBoundary;
}

/**
 * J(z, x) = ŷ_θ(x, z) + κ σ(x, z), where ŷ includes the calibrated residual bias
 * correction of the M232/M194 reference. Constraints fail closed: each violation
 * marks the candidate infeasible (unifiedJ = +∞) with machine-readable reasons.
 */
export function unifiedObjective(
  model: CalibratedResidualModel,
  state: WorkloadState,
  scale: ChipScale,
  topology: TetrahedralTopology,
  workloadId = "objective-probe",
  kappa = 0.5,
  constraints: FeasibilityConstraints = DEFAULT_CONSTRAINTS,
): UnifiedObjectiveResult {
  const obs: CalibrationObservation = {
    workloadId,
    state,
    scale,
    topology,
    yMeasured: 0,
    provenance: "SIMULATION_SYNTHETIC_HARNESS",
  };
  const pred = predictCalibrated(model, obs);
  const c = m232ReferenceComponents(state, scale, topology);
  const g = buildWeightedTopologyGraph(state, scale, topology);
  const memoryProxy = c.memory * M232_WEIGHTS.memory + 0.1 * state.workingSetPressure;
  const powerProxy = c.compute + 0.5 * g.spectralProxy * state.parallelism + 0.2 * state.precisionPressure;
  const violations: string[] = [];
  if (memoryProxy > constraints.memoryCeiling) violations.push("MEMORY_CEILING_EXCEEDED");
  if (powerProxy > constraints.powerEnvelopeProxy) violations.push("POWER_ENVELOPE_EXCEEDED");
  if (c.modeledLatency > constraints.latencyBound) violations.push("LATENCY_BOUND_EXCEEDED");
  if (pred.sigma > constraints.uncertaintyCap) violations.push("UNCERTAINTY_CAP_EXCEEDED");
  const riskPenalty = kappa * pred.sigma;
  const feasible = violations.length === 0;
  return {
    scale,
    topology,
    m232ObjectiveJ: c.objectiveJ,
    calibratedPrediction: pred.yHat,
    residualBiasCorrection: pred.residualCorrection,
    uncertainty: pred.sigma,
    riskPenalty: round10(riskPenalty),
    unifiedJ: feasible ? round10(pred.yHat + riskPenalty) : Number.POSITIVE_INFINITY,
    feasible,
    violations,
    honesty: RESIDUAL_HONESTY,
  };
}

export function bestFeasibleCandidate(
  model: CalibratedResidualModel,
  state: WorkloadState,
  workloadId = "objective-probe",
  kappa = 0.5,
  constraints: FeasibilityConstraints = DEFAULT_CONSTRAINTS,
): UnifiedObjectiveResult | null {
  let best: UnifiedObjectiveResult | null = null;
  for (const scale of CHIP_SCALES) {
    for (const topology of TETRAHEDRAL_TOPOLOGIES) {
      const r = unifiedObjective(model, state, scale, topology, workloadId, kappa, constraints);
      if (!r.feasible) continue;
      if (best === null || r.unifiedJ < best.unifiedJ - 1e-12) best = r;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// 5. Recursive self(): optimization gain + information gain − learning cost
// ---------------------------------------------------------------------------

export interface SelfProposalRecord {
  readonly step: number;
  readonly proposal: string;
  readonly optimizationGain: number;
  readonly informationGain: number;
  readonly learningCost: number;
  readonly netUtility: number;
  readonly feasible: boolean;
  readonly accepted: boolean;
  readonly reason: string;
  readonly unifiedJAfter: number | null;
}

export interface RecursiveSelfCalibrationReport {
  readonly contract: typeof RESIDUAL_CALIBRATION_CONTRACT;
  readonly initialUnifiedJ: number;
  readonly finalUnifiedJ: number;
  readonly finalState: WorkloadState;
  readonly finalScale: ChipScale;
  readonly finalTopology: TetrahedralTopology;
  readonly steps: readonly SelfProposalRecord[];
  readonly acceptedCount: number;
  readonly monotonicNonIncreasing: boolean;
  readonly honesty: ResidualHonestyBoundary;
}

/** Bayesian linear-Gaussian mutual information: ½ ln(1 + Φᵀ Σ Φ / σ_noise²). */
export function informationGain(model: CalibratedResidualModel, phi: readonly number[]): number {
  const cov = model.posteriorCovariance.map((row) => [...row]);
  const v = matVec(cov, phi);
  const sn2 = Math.max(1e-18, model.sigmaNoise * model.sigmaNoise);
  return 0.5 * Math.log(1 + Math.max(0, dot(phi, v)) / sn2);
}

export interface RecursiveSelfOptions {
  readonly maxSteps?: number;
  readonly learningCost?: number;
  readonly informationWeight?: number;
  readonly kappa?: number;
  readonly constraints?: FeasibilityConstraints;
}

/**
 * Recursive self(): proposes bounded changes to the 11 workload coordinates and to
 * the (scale, topology) choice, and accepts a proposal only when it is feasible and
 * ΔU_self = optimizationGain + informationGain − learningCost > 0 with a strictly
 * lower unified objective. Otherwise the proposal is rejected (fail closed).
 */
export function recursiveSelfCalibratedOptimize(
  model: CalibratedResidualModel,
  initialState: WorkloadState,
  options: RecursiveSelfOptions = {},
): RecursiveSelfCalibrationReport {
  assertWorkloadState(initialState);
  const maxSteps = options.maxSteps ?? 8;
  if (!Number.isInteger(maxSteps) || maxSteps < 1 || maxSteps > 64) throw new Error("INVALID_STEP_LIMIT");
  const learningCost = options.learningCost ?? 0.002;
  const infoWeight = options.informationWeight ?? 0.01;
  const kappa = options.kappa ?? 0.5;
  const constraints = options.constraints ?? DEFAULT_CONSTRAINTS;

  let state: WorkloadState = { ...initialState };
  let current = bestFeasibleCandidate(model, state, "self", kappa, constraints);
  if (current === null) throw new Error("NO_FEASIBLE_INITIAL_CANDIDATE");
  const initialJ = current.unifiedJ;
  const steps: SelfProposalRecord[] = [];
  let acceptedCount = 0;
  let monotonic = true;

  for (let step = 1; step <= maxSteps; step += 1) {
    type Proposal = { label: string; state: WorkloadState; scale?: ChipScale; topology?: TetrahedralTopology };
    const proposals: Proposal[] = [];
    for (let j = 0; j < STATE_AXES.length; j += 1) {
      const axis = STATE_AXES[(step + j) % STATE_AXES.length];
      const delta = axis === "memoryLocality" || axis === "sparsity" || axis === "batching" ? 0.04 : -0.04;
      proposals.push({ label: "x." + axis + (delta > 0 ? "+" : "-") + "0.04", state: { ...state, [axis]: clamp01(state[axis] + delta) } });
    }
    for (const scale of CHIP_SCALES) {
      for (const topology of TETRAHEDRAL_TOPOLOGIES) {
        if (scale === current.scale && topology === current.topology) continue;
        proposals.push({ label: "z." + scale + "/K" + topology, state, scale, topology });
      }
    }

    let bestProposal: { p: Proposal; result: UnifiedObjectiveResult; net: number; opt: number; info: number } | null = null;
    const evaluations: { p: Proposal; result: UnifiedObjectiveResult | null; net: number; opt: number; info: number }[] = [];
    for (const p of proposals) {
      let result: UnifiedObjectiveResult | null;
      if (p.scale !== undefined && p.topology !== undefined) {
        const r = unifiedObjective(model, p.state, p.scale, p.topology, "self", kappa, constraints);
        result = r.feasible ? r : null;
      } else {
        result = bestFeasibleCandidate(model, p.state, "self", kappa, constraints);
      }
      if (result === null) {
        evaluations.push({ p, result: null, net: Number.NEGATIVE_INFINITY, opt: 0, info: 0 });
        continue;
      }
      const opt: number = current.unifiedJ - result.unifiedJ;
      const phi = featureMap({
        workloadId: "self",
        state: p.state,
        scale: result.scale,
        topology: result.topology,
        yMeasured: 0,
        provenance: "SIMULATION_SYNTHETIC_HARNESS",
      });
      const info = infoWeight * informationGain(model, phi);
      const net: number = opt + info - learningCost;
      evaluations.push({ p, result, net, opt, info });
      const improves = result.unifiedJ < current.unifiedJ - 1e-12;
      if (net > 0 && improves && (bestProposal === null || net > bestProposal.net + 1e-15)) {
        bestProposal = { p, result, net, opt, info };
      }
    }

    if (bestProposal === null) {
      const top = evaluations.filter((e) => e.result !== null).sort((a, b) => b.net - a.net)[0];
      steps.push({
        step,
        proposal: top ? top.p.label : "none",
        optimizationGain: top ? round10(top.opt) : 0,
        informationGain: top ? round10(top.info) : 0,
        learningCost,
        netUtility: top ? round10(top.net) : 0,
        feasible: top !== undefined,
        accepted: false,
        reason: "NO_PROPOSAL_WITH_POSITIVE_NET_UTILITY_AND_STRICT_IMPROVEMENT",
        unifiedJAfter: current.unifiedJ,
      });
      break;
    }
    const before = current.unifiedJ;
    state = bestProposal.p.state;
    current = bestProposal.result;
    acceptedCount += 1;
    if (current.unifiedJ > before + 1e-12) monotonic = false;
    steps.push({
      step,
      proposal: bestProposal.p.label,
      optimizationGain: round10(bestProposal.opt),
      informationGain: round10(bestProposal.info),
      learningCost,
      netUtility: round10(bestProposal.net),
      feasible: true,
      accepted: true,
      reason: "POSITIVE_NET_UTILITY_AND_FEASIBLE",
      unifiedJAfter: current.unifiedJ,
    });
  }

  return {
    contract: RESIDUAL_CALIBRATION_CONTRACT,
    initialUnifiedJ: initialJ,
    finalUnifiedJ: current.unifiedJ,
    finalState: state,
    finalScale: current.scale,
    finalTopology: current.topology,
    steps,
    acceptedCount,
    monotonicNonIncreasing: monotonic,
    honesty: RESIDUAL_HONESTY,
  };
}

// ---------------------------------------------------------------------------
// 6. Held-out benchmark gate & risk-adjusted relative advantage A
// ---------------------------------------------------------------------------

export interface HeldOutGateThresholds {
  readonly minRmseImprovementRatio: number;
  readonly minCoverage95: number;
  readonly minNonDegradationRate: number;
  readonly minAdvantageA: number;
  /** Overfit guard: held-out calibrated RMSE may exceed train RMSE by at most this factor ... */
  readonly maxGeneralizationGapRatio: number;
  /** ... plus this absolute slack (guards against a near-zero train RMSE). */
  readonly generalizationGapSlack: number;
  readonly epsilon: number;
}

export const DEFAULT_HELD_OUT_THRESHOLDS: HeldOutGateThresholds = Object.freeze({
  minRmseImprovementRatio: 0.1,
  minCoverage95: 0.8,
  minNonDegradationRate: 0.75,
  minAdvantageA: 0.5,
  maxGeneralizationGapRatio: 3,
  generalizationGapSlack: 0.01,
  epsilon: 1e-12,
});

export interface HeldOutGateReport {
  readonly contract: typeof RESIDUAL_CALIBRATION_CONTRACT;
  readonly verdict: HeldOutGateVerdict;
  readonly reasons: readonly string[];
  readonly trainWorkloadIds: readonly string[];
  readonly heldOutWorkloadIds: readonly string[];
  readonly leakedWorkloadIds: readonly string[];
  readonly disjoint: boolean;
  readonly heldOutCount: number;
  readonly heldOutRmseReference: number;
  readonly heldOutRmseCalibrated: number;
  readonly heldOutRmseImprovementRatio: number;
  readonly coverage95: number;
  readonly nonDegradationRate: number;
  readonly riskAdjustedRelativeAdvantageA: number;
  readonly trainRmseCalibrated: number | null;
  readonly generalizationGapRatio: number | null;
  readonly heldOutProvenanceCounts: Readonly<Record<MeasurementProvenance, number>>;
  readonly advantageScope: "MODEL_CALIBRATION_ACCURACY_ON_HELD_OUT_SIMULATION_ONLY";
  readonly honesty: ResidualHonestyBoundary;
}

/**
 * Evaluates a calibrated model strictly on held-out workloads. Fails closed on:
 * uncalibrated model, overfit models (held-out error far above train error), empty sets, train/held-out ID leakage, duplicate held-out IDs,
 * degraded held-out error, poor 95% interval coverage, degradation, or weak A.
 */
export function heldOutBenchmarkGate(
  model: CalibratedResidualModel | null,
  trainObservations: readonly CalibrationObservation[],
  heldOut: readonly CalibrationObservation[],
  thresholds: HeldOutGateThresholds = DEFAULT_HELD_OUT_THRESHOLDS,
): HeldOutGateReport {
  const reasons: string[] = [];
  const trainIds = [...new Set(trainObservations.map((o) => o.workloadId))].sort();
  const heldIds = heldOut.map((o) => o.workloadId);
  const heldUnique = [...new Set(heldIds)].sort();
  const leaked = heldUnique.filter((id) => trainIds.includes(id));
  if (model !== null && model.trainWorkloadIds.some((id) => heldUnique.includes(id))) {
    for (const id of model.trainWorkloadIds) if (heldUnique.includes(id) && !leaked.includes(id)) leaked.push(id);
  }
  leaked.sort();
  const provenanceCounts: Record<MeasurementProvenance, number> = { SIMULATION_SYNTHETIC_HARNESS: 0, CPU_LIVE_MEASURED: 0 };

  if (model === null || !model.calibrated) reasons.push("UNCALIBRATED_MODEL");
  if (heldOut.length < 2) reasons.push("HELD_OUT_SET_TOO_SMALL");
  if (trainIds.length === 0) reasons.push("EMPTY_TRAIN_SET");
  if (leaked.length > 0) reasons.push("TRAIN_HELD_OUT_LEAKAGE:" + leaked.join(","));
  if (heldUnique.length !== heldIds.length) reasons.push("DUPLICATE_HELD_OUT_WORKLOAD_IDS");

  let refErrors: number[] = [];
  let calErrors: number[] = [];
  let coverage = 0;
  let nonDeg = 0;
  let advantage = 0;
  if (model !== null && model.calibrated && heldOut.length > 0) {
    let covered = 0;
    let nonDegraded = 0;
    const deltas: number[] = [];
    for (const o of heldOut) {
      assertProvenance(o.provenance);
      provenanceCounts[o.provenance] += 1;
      const pred = predictCalibrated(model, o);
      const eRef = o.yMeasured - pred.yReference;
      const eCal = o.yMeasured - pred.yHat;
      refErrors.push(eRef);
      calErrors.push(eCal);
      if (Math.abs(eCal) <= 1.959963984540054 * pred.sigma) covered += 1;
      if (Math.abs(eCal) <= Math.abs(eRef) + 1e-12) nonDegraded += 1;
      deltas.push(eRef * eRef - eCal * eCal);
    }
    coverage = covered / heldOut.length;
    nonDeg = nonDegraded / heldOut.length;
    advantage = mean(deltas) / Math.sqrt(variance(deltas) + thresholds.epsilon);
  } else {
    refErrors = [];
    calErrors = [];
  }
  const rmseRef = rmse(refErrors);
  const rmseCal = rmse(calErrors);
  const improvement = rmseRef > 0 ? (rmseRef - rmseCal) / rmseRef : 0;

  if (model !== null && model.calibrated && heldOut.length >= 2) {
    if (improvement < thresholds.minRmseImprovementRatio) reasons.push("HELD_OUT_RMSE_NOT_IMPROVED");
    if (coverage < thresholds.minCoverage95) reasons.push("UNCERTAINTY_COVERAGE_BELOW_THRESHOLD");
    if (nonDeg < thresholds.minNonDegradationRate) reasons.push("HELD_OUT_DEGRADATION");
    if (!(advantage >= thresholds.minAdvantageA)) reasons.push("RISK_ADJUSTED_ADVANTAGE_BELOW_THRESHOLD");
    const gapLimit =
      thresholds.maxGeneralizationGapRatio * model.rmseAfter + thresholds.generalizationGapSlack;
    if (rmseCal > gapLimit) reasons.push("OVERFIT_GENERALIZATION_GAP");
  }

  return {
    contract: RESIDUAL_CALIBRATION_CONTRACT,
    verdict: reasons.length === 0 ? "PASS" : "FAIL",
    reasons,
    trainWorkloadIds: trainIds,
    heldOutWorkloadIds: heldUnique,
    leakedWorkloadIds: leaked,
    disjoint: leaked.length === 0,
    heldOutCount: heldOut.length,
    heldOutRmseReference: round10(rmseRef),
    heldOutRmseCalibrated: round10(rmseCal),
    heldOutRmseImprovementRatio: round10(improvement),
    coverage95: round10(coverage),
    nonDegradationRate: round10(nonDeg),
    riskAdjustedRelativeAdvantageA: round10(advantage),
    trainRmseCalibrated: model !== null && model.calibrated ? model.rmseAfter : null,
    generalizationGapRatio:
      model !== null && model.calibrated && heldOut.length > 0
        ? round10(rmseCal / Math.max(model.rmseAfter, thresholds.epsilon))
        : null,
    heldOutProvenanceCounts: provenanceCounts,
    advantageScope: "MODEL_CALIBRATION_ACCURACY_ON_HELD_OUT_SIMULATION_ONLY",
    honesty: RESIDUAL_HONESTY,
  };
}

// ---------------------------------------------------------------------------
// Deterministic SIMULATION_SYNTHETIC_HARNESS (explicitly not hardware measurement)
// ---------------------------------------------------------------------------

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

/** Declared synthetic residual structure used only to exercise the calibration math. */
export const SYNTHETIC_TRUE_THETA: readonly number[] = Object.freeze([
  0.18, 0.12, -0.09, 0.15, 0.07, -0.11, 0.1, -0.05, 0.06, -0.04, 0.03, 0.05,
  0.08, 0.16, 0.05, 0.09, 0.04, 0.06, -0.03, 0.02, 0.07,
]);

export interface SyntheticHarnessOptions {
  readonly seed?: number;
  readonly noiseSigma?: number;
  readonly idPrefix?: string;
  readonly residualScale?: number;
}

export function generateSyntheticObservations(count: number, options: SyntheticHarnessOptions = {}): CalibrationObservation[] {
  const rng = mulberry32(options.seed ?? 233233);
  const noise = options.noiseSigma ?? 0.01;
  const prefix = options.idPrefix ?? "syn";
  const scale = options.residualScale ?? 1;
  if (SYNTHETIC_TRUE_THETA.length !== FEATURE_DIMENSION) throw new Error("SYNTHETIC_THETA_DIMENSION_MISMATCH");
  const out: CalibrationObservation[] = [];
  for (let i = 0; i < count; i += 1) {
    const rec = {} as Record<(typeof STATE_AXES)[number], number>;
    for (const axis of STATE_AXES) rec[axis] = round10(0.1 + 0.8 * rng());
    const state: WorkloadState = rec;
    const chipScale = CHIP_SCALES[Math.floor(rng() * CHIP_SCALES.length)];
    const topology = TETRAHEDRAL_TOPOLOGIES[Math.floor(rng() * TETRAHEDRAL_TOPOLOGIES.length)];
    const familyIndex = Math.floor(rng() * VALID_CPU_FAMILIES.length);
    const base: CalibrationObservation = {
      workloadId: prefix + "-" + String(i).padStart(3, "0"),
      state,
      scale: chipScale,
      topology,
      yMeasured: 0,
      provenance: "SIMULATION_SYNTHETIC_HARNESS",
      m194FamilyIndex: familyIndex,
    };
    const phi = featureMap(base);
    const ref = analyticalReferenceBaseline(state, chipScale, topology, familyIndex).yReference;
    const yMeasured = ref + scale * dot(phi, SYNTHETIC_TRUE_THETA) + noise * gaussian(rng);
    out.push({ ...base, yMeasured: round10(yMeasured) });
  }
  return out;
}

export const M233_DEFAULT_WORKLOAD: WorkloadState = Object.freeze({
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

export interface ResidualCalibrationEngineReport {
  readonly contract: typeof RESIDUAL_CALIBRATION_CONTRACT;
  readonly milestone: "M233";
  readonly model: CalibratedResidualModel;
  readonly heldOutGate: HeldOutGateReport;
  readonly recursiveSelf: RecursiveSelfCalibrationReport;
  readonly m232Parity: M232ParityResult;
  readonly connections: {
    readonly m232: "src/lib/multiscale-virtual-chip/recursive-self-optimizer.ts";
    readonly m194: "src/lib/multiscale-virtual-chip/evaluator.ts";
    readonly tetrahedralFabric: "src/lib/tetrahedral-fabric/topology.ts";
    readonly scaleTiers: readonly ScaleTier[];
    readonly supportedChipCounts: readonly number[];
    readonly m194Topology: typeof MULTISCALE_TOPOLOGY;
  };
  readonly competenceLevel: "RESIDUAL_CALIBRATION_SIMULATION_ONLY_HELD_OUT_GATED";
  readonly reportSha256: string;
  readonly honesty: ResidualHonestyBoundary;
}

/** End-to-end deterministic M233 engine run on the synthetic harness. */
export function runResidualCalibrationEngine(): ResidualCalibrationEngineReport {
  const train = generateSyntheticObservations(72, { seed: 233233, idPrefix: "train" });
  const heldOut = generateSyntheticObservations(24, { seed: 233999, idPrefix: "heldout" });
  const model = fitResidualCalibration(train);
  const heldOutGate = heldOutBenchmarkGate(model, train, heldOut);
  const recursiveSelf = recursiveSelfCalibratedOptimize(model, M233_DEFAULT_WORKLOAD, { maxSteps: 12 });
  const m232Parity = checkM232ObjectiveParity([M233_DEFAULT_WORKLOAD, train[0].state, heldOut[0].state]);
  const payload = {
    contract: RESIDUAL_CALIBRATION_CONTRACT,
    milestone: "M233" as const,
    model,
    heldOutGate,
    recursiveSelf,
    m232Parity,
    connections: {
      m232: "src/lib/multiscale-virtual-chip/recursive-self-optimizer.ts" as const,
      m194: "src/lib/multiscale-virtual-chip/evaluator.ts" as const,
      tetrahedralFabric: "src/lib/tetrahedral-fabric/topology.ts" as const,
      scaleTiers: SCALE_TIERS,
      supportedChipCounts: SUPPORTED_CHIP_COUNTS,
      m194Topology: MULTISCALE_TOPOLOGY,
    },
    competenceLevel: "RESIDUAL_CALIBRATION_SIMULATION_ONLY_HELD_OUT_GATED" as const,
    honesty: RESIDUAL_HONESTY,
  };
  return { ...payload, reportSha256: hashOf(payload) };
}

/**
 * M234: Tetrahedral Topology Warping — workload-aware edge weights G = (V, E, W).
 *
 * Pass 1, PR 2 of the Recursive Residual Virtual Chip sequence (M233–M237).
 * Builds additively on M232 (recursive multiscale virtual-chip optimizer), the M194
 * multiscale virtual-chip contract/evaluator and the replicated tetrahedral fabric.
 *
 * The multiscale virtual chip is treated strictly as a recursively optimized compute
 * architecture with a tetrahedron-warped GEOMETRIC reference: measurable graph
 * mechanisms (edge weights, weighted geodesics, congestion, spectral connectivity).
 * This is NOT physical M-theory and NOT a physical-silicon claim. Every metric is a
 * SIMULATION_ONLY_MODEL value; no GPU/TPU/FPGA/ASIC/Blackwell measurement is embedded,
 * inferred or claimed.
 */
import {
  STATE_AXES,
  type ChipScale,
  type StateAxis,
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
import { defaultSizeFor, evaluateScaleModel, workloadStructure } from "./evaluator";
import {
  SUPPORTED_CHIP_COUNTS,
  TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
  getTetrahedralTopology,
  isSupportedChipCount,
  type InterconnectLink,
} from "../tetrahedral-fabric/topology";

export const TOPOLOGY_WARPING_CONTRACT = "aethel.tetrahedral-topology-warping/1" as const;
export const WORKLOAD_STATE_DIMENSION = 11 as const;

export const CHIP_SCALES: readonly ChipScale[] = SCALE_TIERS;
export const TETRAHEDRAL_TOPOLOGIES: readonly TetrahedralTopology[] = SUPPORTED_CHIP_COUNTS;

export type LinkRole = InterconnectLink["kind"];

// ---------------------------------------------------------------------------
// Honesty envelope (attached to every payload)
// ---------------------------------------------------------------------------

export interface WarpingHonestyEnvelope {
  readonly substrateMode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly cpuSoleLiveCustomerSubstrate: true;
  readonly measuredHardwareAdvantageClaimed: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly physicalBoardStatus: "needs real board";
  readonly acquisitionGate: "LOCKED (0 of 5)";
  readonly gpuTpu: "NOT_AVAILABLE";
  readonly scp4d: "STUB_ONLY";
  readonly geometricReference: "TETRAHEDRON_WARPED_GEOMETRIC_REFERENCE_NOT_PHYSICAL_M_THEORY";
  readonly modelLabel: "SIMULATION_ONLY_MODEL";
}

export const WARPING_HONESTY: WarpingHonestyEnvelope = deepFreeze({
  substrateMode: "SIMULATION_ONLY",
  evidenceOnly: true,
  cpuSoleLiveCustomerSubstrate: true,
  measuredHardwareAdvantageClaimed: false,
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalBoardStatus: TETRA_FABRIC_PHYSICAL_BOARD_NOTE,
  acquisitionGate: HONEST_BOUNDARIES.acquisitionGate,
  gpuTpu: HONEST_BOUNDARIES.gpuTpu,
  scp4d: HONEST_BOUNDARIES.scp4d,
  geometricReference: "TETRAHEDRON_WARPED_GEOMETRIC_REFERENCE_NOT_PHYSICAL_M_THEORY",
  modelLabel: "SIMULATION_ONLY_MODEL",
});

// ---------------------------------------------------------------------------
// Validation (fail closed)
// ---------------------------------------------------------------------------

export function assertWorkloadState(state: WorkloadState): void {
  if (state === null || typeof state !== "object") throw new Error("INVALID_WORKLOAD_STATE:missing");
  if (STATE_AXES.length !== WORKLOAD_STATE_DIMENSION) throw new Error("WORKLOAD_STATE_DIMENSION_MISMATCH");
  for (const axis of STATE_AXES) {
    const v = state[axis];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1) {
      throw new Error("INVALID_WORKLOAD_STATE:" + axis);
    }
  }
}

export function assertChipScale(scale: string): asserts scale is ChipScale {
  if (!(CHIP_SCALES as readonly string[]).includes(scale)) throw new Error("INVALID_CHIP_SCALE:" + String(scale));
}

export function assertTetrahedralTopology(topology: number): asserts topology is TetrahedralTopology {
  if (!isSupportedChipCount(topology)) throw new Error("INVALID_TETRAHEDRAL_TOPOLOGY:" + String(topology));
}

function round12(value: number): number {
  return Number(value.toFixed(12));
}

// ---------------------------------------------------------------------------
// 1. Eleven-dimensional workload-aware edge weight function w_uv(x, s)
// ---------------------------------------------------------------------------

export interface EdgeWeightCoefficients {
  readonly communication: number;
  readonly bridgeCommunicationBoost: number;
  readonly memoryBandwidth: number;
  readonly dependency: number;
  readonly synchronization: number;
  readonly verification: number;
  readonly precision: number;
  readonly parallelism: number;
  readonly batchingRelief: number;
  readonly sparsityRelief: number;
  readonly localityRelief: number;
  readonly intensityRelief: number;
  readonly bridgePenalty: number;
}

/** Declared model constants (SIMULATION_ONLY_MODEL), not measured link characteristics. */
export const EDGE_WEIGHT_COEFFICIENTS: EdgeWeightCoefficients = deepFreeze({
  communication: 0.9,
  bridgeCommunicationBoost: 0.7,
  memoryBandwidth: 0.45,
  dependency: 0.35,
  synchronization: 0.2,
  verification: 0.12,
  precision: 0.1,
  parallelism: 0.08,
  batchingRelief: 0.2,
  sparsityRelief: 0.16,
  localityRelief: 0.12,
  intensityRelief: 0.08,
  bridgePenalty: 0.35,
});

export const MIN_EDGE_WEIGHT = 1e-6 as const;
export const MAX_EDGE_WEIGHT = 16 as const;

export interface ScaleStretchFactors {
  readonly CELL: number;
  readonly CLUSTER: number;
  readonly GLOBAL: number;
}

/**
 * Scale stretch derived from the M194 modeled topology parameters:
 *   CELL    = 1
 *   CLUSTER = 1 + interCellHopPenalty * meshSide
 *   GLOBAL  = CLUSTER + globalCoordinationOverhead + (1 - fabricBisectionFactor) * 0.5
 */
export function scaleStretchFactors(): ScaleStretchFactors {
  const cluster = 1 + MULTISCALE_TOPOLOGY.CLUSTER.interCellHopPenalty * MULTISCALE_TOPOLOGY.CLUSTER.meshSide;
  const global =
    cluster +
    MULTISCALE_TOPOLOGY.GLOBAL.globalCoordinationOverhead +
    (1 - MULTISCALE_TOPOLOGY.GLOBAL.fabricBisectionFactor) * 0.5;
  return deepFreeze({ CELL: 1, CLUSTER: round12(cluster), GLOBAL: round12(global) });
}

export interface EdgeWeightBreakdown {
  readonly scaleStretch: number;
  readonly pressure: number;
  readonly relief: number;
  readonly roleFactor: number;
  readonly weight: number;
}

/**
 * Workload-aware edge weight:
 *   pressure = c_comm * comm * (bridge ? 1 + boost : 1) + c_mem * ws * (1 - 0.7 * loc)
 *              + c_dep * dep + c_sync * fault + c_ver * ver + c_prec * prec + c_par * par
 *   relief   = c_batch * batch + c_sparse * sparse + c_loc * loc + c_int * intensity
 *   role     = bridge ? 1 + bridgePenalty * (1 + crossClusterPremium(scale)) : 1
 *   w_uv     = stretch(scale) * (1 + pressure) * (1 - relief) * role
 * relief <= 0.56 so (1 - relief) >= 0.44; the weight is strictly positive and bounded.
 */
export function edgeWeight(
  state: WorkloadState,
  scale: ChipScale,
  role: LinkRole,
  coefficients: EdgeWeightCoefficients = EDGE_WEIGHT_COEFFICIENTS,
): EdgeWeightBreakdown {
  assertWorkloadState(state);
  assertChipScale(scale);
  if (role !== "intra_pair" && role !== "intra_tetrahedron" && role !== "inter_tetrahedron_bridge") {
    throw new Error("INVALID_LINK_ROLE:" + String(role));
  }
  const c = coefficients;
  const bridge = role === "inter_tetrahedron_bridge";
  const pressure =
    c.communication * state.communicationIntensity * (bridge ? 1 + c.bridgeCommunicationBoost : 1) +
    c.memoryBandwidth * state.workingSetPressure * (1 - 0.7 * state.memoryLocality) +
    c.dependency * state.dependencyDensity +
    c.synchronization * state.faultTolerance +
    c.verification * state.verificationOverhead +
    c.precision * state.precisionPressure +
    c.parallelism * state.parallelism;
  const relief =
    c.batchingRelief * state.batching +
    c.sparsityRelief * state.sparsity +
    c.localityRelief * state.memoryLocality +
    c.intensityRelief * state.arithmeticIntensity;
  const crossClusterPremium =
    scale === "GLOBAL"
      ? 1 - MULTISCALE_TOPOLOGY.GLOBAL.fabricBisectionFactor
      : scale === "CLUSTER"
        ? MULTISCALE_TOPOLOGY.CLUSTER.synchronizationOverhead
        : 0;
  const roleFactor = bridge ? 1 + c.bridgePenalty * (1 + crossClusterPremium) : 1;
  const stretch = scaleStretchFactors()[scale];
  const weight = stretch * (1 + pressure) * (1 - relief) * roleFactor;
  if (!Number.isFinite(weight) || weight <= 0) throw new Error("NON_POSITIVE_EDGE_WEIGHT");
  if (weight < MIN_EDGE_WEIGHT || weight > MAX_EDGE_WEIGHT) throw new Error("EDGE_WEIGHT_OUT_OF_BOUNDS");
  return {
    scaleStretch: stretch,
    pressure: round12(pressure),
    relief: round12(relief),
    roleFactor: round12(roleFactor),
    weight: round12(weight),
  };
}

// ---------------------------------------------------------------------------
// 2. Exact weighted graph metrics on G = (V, E, W)
// ---------------------------------------------------------------------------

export interface WarpedEdge {
  readonly index: number;
  readonly from: number;
  readonly to: number;
  readonly role: LinkRole;
  readonly weight: number;
  readonly conductance: number;
  readonly normalizedBetweenness: number;
}

export type Matrix = readonly (readonly number[])[];

export interface MetricInvariants {
  readonly symmetric: boolean;
  readonly zeroDiagonal: boolean;
  readonly triangleInequality: boolean;
  readonly connected: boolean;
  readonly allWeightsPositive: boolean;
}

export interface SpectralProfile {
  readonly laplacianEigenvalues: readonly number[];
  readonly algebraicConnectivity: number;
  readonly largestEigenvalue: number;
  readonly spectralGapRatio: number;
  readonly spectralHeadroom: number;
  readonly spectralBottleneckProxy: number;
  readonly jacobiSweeps: number;
  readonly offDiagonalResidual: number;
}

export interface CongestionProfile {
  readonly maxNormalizedEdgeBetweenness: number;
  readonly meanNormalizedEdgeBetweenness: number;
  readonly trafficWeightedLoad: number;
  readonly bottleneckEdgeIndex: number;
  readonly bridgeShareOfBetweenness: number;
}

export interface WarpedTopologyGraph {
  readonly contract: typeof TOPOLOGY_WARPING_CONTRACT;
  readonly scale: ChipScale;
  readonly topology: TetrahedralTopology;
  readonly hierarchyKind: string;
  readonly vertices: readonly number[];
  readonly edges: readonly WarpedEdge[];
  readonly adjacencyWeights: Matrix;
  readonly weightedDistanceMatrix: Matrix;
  readonly hopDistanceMatrix: Matrix;
  readonly weightedDiameter: number;
  readonly meanWeightedPathLength: number;
  readonly hopDiameter: number;
  readonly meanHopPathLength: number;
  readonly warpExpansionRatio: number;
  readonly congestion: CongestionProfile;
  readonly spectral: SpectralProfile;
  readonly invariants: MetricInvariants;
  readonly m194ModeledInterconnectOverheadRatio: number;
  readonly m194ModeledRelativeScalingFactor: number;
  readonly fabricTopologySha256: string;
  readonly honesty: WarpingHonestyEnvelope;
  readonly graphSha256: string;
}

const EPS = 1e-9;

/** Exact Floyd–Warshall all-pairs shortest paths on non-negative edge weights. */
export function floydWarshall(n: number, edges: readonly { from: number; to: number; weight: number }[]): number[][] {
  if (!Number.isInteger(n) || n < 1) throw new Error("INVALID_VERTEX_COUNT");
  const INF = Number.POSITIVE_INFINITY;
  const dist: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : INF)),
  );
  for (const e of edges) {
    if (!Number.isFinite(e.weight) || e.weight <= 0) throw new Error("NON_POSITIVE_EDGE_WEIGHT");
    if (e.from < 0 || e.to < 0 || e.from >= n || e.to >= n) throw new Error("EDGE_ENDPOINT_OUT_OF_RANGE");
    dist[e.from][e.to] = Math.min(dist[e.from][e.to], e.weight);
    dist[e.to][e.from] = Math.min(dist[e.to][e.from], e.weight);
  }
  for (let k = 0; k < n; k += 1) {
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        const via = dist[i][k] + dist[k][j];
        if (via < dist[i][j]) dist[i][j] = via;
      }
    }
  }
  return dist;
}

export function checkMetricInvariants(dist: Matrix, tolerance = 1e-9): MetricInvariants {
  const n = dist.length;
  let symmetric = true;
  let zeroDiagonal = true;
  let triangle = true;
  let connected = true;
  for (let i = 0; i < n; i += 1) {
    if (Math.abs(dist[i][i]) > tolerance) zeroDiagonal = false;
    for (let j = 0; j < n; j += 1) {
      if (Math.abs(dist[i][j] - dist[j][i]) > tolerance) symmetric = false;
      if (!Number.isFinite(dist[i][j])) connected = false;
      if (dist[i][j] < -tolerance) triangle = false;
      for (let k = 0; k < n; k += 1) {
        if (dist[i][j] > dist[i][k] + dist[k][j] + tolerance) triangle = false;
      }
    }
  }
  return {
    symmetric,
    zeroDiagonal,
    triangleInequality: triangle,
    connected,
    allWeightsPositive: true,
  };
}

/**
 * Cyclic Jacobi eigenvalue algorithm for small symmetric matrices (|V| <= 8).
 * Deterministic: fixed pivot scan order, fixed tolerance and sweep cap.
 */
export function jacobiEigenvalues(
  matrix: Matrix,
  tolerance = 1e-13,
  maxSweeps = 100,
): { eigenvalues: number[]; sweeps: number; offDiagonalResidual: number } {
  const n = matrix.length;
  const a: number[][] = matrix.map((row) => {
    if (row.length !== n) throw new Error("NON_SQUARE_MATRIX");
    return row.map((v) => {
      if (!Number.isFinite(v)) throw new Error("NON_FINITE_MATRIX_ENTRY");
      return v;
    });
  });
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      if (Math.abs(a[i][j] - a[j][i]) > 1e-12) throw new Error("NON_SYMMETRIC_MATRIX");
    }
  }
  const offNorm = (): number => {
    let s = 0;
    for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) s += a[i][j] * a[i][j];
    return Math.sqrt(2 * s);
  };
  let sweeps = 0;
  while (sweeps < maxSweeps && offNorm() > tolerance) {
    sweeps += 1;
    for (let p = 0; p < n - 1; p += 1) {
      for (let q = p + 1; q < n; q += 1) {
        const apq = a[p][q];
        if (Math.abs(apq) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * apq);
        const sign = theta >= 0 ? 1 : -1;
        const t = sign / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k += 1) {
          if (k === p || k === q) continue;
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[p][k] = a[k][p];
          a[k][q] = s * akp + c * akq;
          a[q][k] = a[k][q];
        }
        const app = a[p][p];
        const aqq = a[q][q];
        a[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
        a[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
        a[p][q] = 0;
        a[q][p] = 0;
      }
    }
  }
  const eigenvalues = a.map((row, i) => round12(row[i])).sort((x, y) => x - y);
  return { eigenvalues, sweeps, offDiagonalResidual: round12(offNorm()) };
}

/** Weighted normalized Laplacian with conductance = 1 / weight. */
export function normalizedLaplacian(
  n: number,
  edges: readonly { from: number; to: number; weight: number }[],
): number[][] {
  const conductance: number[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
  for (const e of edges) {
    if (!Number.isFinite(e.weight) || e.weight <= 0) throw new Error("NON_POSITIVE_EDGE_WEIGHT");
    conductance[e.from][e.to] += 1 / e.weight;
    conductance[e.to][e.from] += 1 / e.weight;
  }
  const degree = conductance.map((row) => row.reduce((s, v) => s + v, 0));
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      if (i === j) return degree[i] > 0 ? 1 : 0;
      if (degree[i] <= 0 || degree[j] <= 0) return 0;
      return -conductance[i][j] / Math.sqrt(degree[i] * degree[j]);
    }),
  );
}

/**
 * Edge betweenness via Brandes accumulation on the shortest-path DAG induced by the
 * exact Floyd–Warshall distances (ties split proportionally). Undirected, so the
 * accumulated dependency is halved. Returns normalized values in pair units.
 */
export function edgeBetweenness(
  n: number,
  edges: readonly { from: number; to: number; weight: number }[],
  dist: Matrix,
): number[] {
  const between = edges.map(() => 0);
  const adjacency: { other: number; edge: number }[][] = Array.from({ length: n }, () => []);
  edges.forEach((e, idx) => {
    adjacency[e.from].push({ other: e.to, edge: idx });
    adjacency[e.to].push({ other: e.from, edge: idx });
  });
  for (const list of adjacency) list.sort((a, b) => a.other - b.other || a.edge - b.edge);
  for (let s = 0; s < n; s += 1) {
    const order = Array.from({ length: n }, (_, i) => i)
      .filter((v) => Number.isFinite(dist[s][v]))
      .sort((a, b) => dist[s][a] - dist[s][b] || a - b);
    const sigma = Array.from({ length: n }, () => 0);
    const preds: { pred: number; edge: number }[][] = Array.from({ length: n }, () => []);
    sigma[s] = 1;
    for (const v of order) {
      if (v === s) continue;
      for (const { other: u, edge } of adjacency[v]) {
        if (Math.abs(dist[s][u] + edges[edge].weight - dist[s][v]) <= EPS * (1 + dist[s][v])) {
          sigma[v] += sigma[u];
          preds[v].push({ pred: u, edge });
        }
      }
    }
    const delta = Array.from({ length: n }, () => 0);
    for (let oi = order.length - 1; oi >= 0; oi -= 1) {
      const w = order[oi];
      for (const { pred: v, edge } of preds[w]) {
        if (sigma[w] <= 0) continue;
        const c = (sigma[v] / sigma[w]) * (1 + delta[w]);
        between[edge] += c;
        delta[v] += c;
      }
    }
  }
  const pairs = (n * (n - 1)) / 2;
  return between.map((b) => (pairs > 0 ? b / 2 / pairs : 0));
}

function pairMeans(dist: Matrix, hops: Matrix): { meanWeighted: number; meanHop: number; diameter: number; hopDiameter: number } {
  const n = dist.length;
  let sumW = 0;
  let sumH = 0;
  let pairs = 0;
  let diameter = 0;
  let hopDiameter = 0;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      sumW += dist[i][j];
      sumH += hops[i][j];
      diameter = Math.max(diameter, dist[i][j]);
      hopDiameter = Math.max(hopDiameter, hops[i][j]);
      pairs += 1;
    }
  }
  return {
    meanWeighted: pairs > 0 ? sumW / pairs : 0,
    meanHop: pairs > 0 ? sumH / pairs : 0,
    diameter,
    hopDiameter,
  };
}

function m194ScaleModel(state: WorkloadState, scale: ChipScale): { interconnect: number; scaling: number } {
  const family = VALID_CPU_FAMILIES[0];
  const size = defaultSizeFor(family);
  const base = workloadStructure(family, size, size * size);
  const structure = {
    ...base,
    crossPartitionDependency: state.dependencyDensity,
    arithmeticIntensityOpsPerByte: base.arithmeticIntensityOpsPerByte * (0.5 + state.arithmeticIntensity),
  };
  const m = evaluateScaleModel(structure, scale);
  return { interconnect: m.modeledInterconnectOverheadRatio, scaling: m.modeledRelativeScalingFactor };
}

/** Builds the workload-warped graph G = (V, E, W) and all exact metrics. */
export function buildWarpedTopologyGraph(
  state: WorkloadState,
  scale: ChipScale,
  topology: TetrahedralTopology,
): WarpedTopologyGraph {
  assertWorkloadState(state);
  assertChipScale(scale);
  assertTetrahedralTopology(topology);
  const fabric = getTetrahedralTopology(topology);
  const n = topology;
  const rawEdges = fabric.links.map((link, index) => {
    const breakdown = edgeWeight(state, scale, link.kind);
    return { index, from: link.from, to: link.to, role: link.kind, weight: breakdown.weight };
  });
  const dist = floydWarshall(n, rawEdges);
  const baseInvariants = checkMetricInvariants(dist);
  const invariants: MetricInvariants = {
    ...baseInvariants,
    allWeightsPositive: rawEdges.every((e) => Number.isFinite(e.weight) && e.weight > 0),
  };
  if (!invariants.allWeightsPositive) throw new Error("NON_POSITIVE_EDGE_WEIGHT");
  if (!invariants.symmetric || !invariants.zeroDiagonal || !invariants.triangleInequality || !invariants.connected) {
    throw new Error("WEIGHTED_METRIC_INVARIANT_VIOLATION");
  }

  const means = pairMeans(dist, fabric.hopDistanceMatrix);
  const warpExpansionRatio = n > 1 && means.meanHop > 0 ? means.meanWeighted / means.meanHop : 1;

  const between = edgeBetweenness(n, rawEdges, dist);
  const edges: WarpedEdge[] = rawEdges.map((e) => ({
    ...e,
    conductance: round12(1 / e.weight),
    normalizedBetweenness: round12(between[e.index]),
  }));
  let bottleneckEdgeIndex = -1;
  let maxBetween = 0;
  edges.forEach((e) => {
    if (e.normalizedBetweenness > maxBetween + 1e-12) {
      maxBetween = e.normalizedBetweenness;
      bottleneckEdgeIndex = e.index;
    }
  });
  const meanBetween = edges.length > 0 ? between.reduce((s, v) => s + v, 0) / edges.length : 0;
  const totalBetween = between.reduce((s, v) => s + v, 0);
  const bridgeBetween = edges
    .filter((e) => e.role === "inter_tetrahedron_bridge")
    .reduce((s, e) => s + e.normalizedBetweenness, 0);
  const congestion: CongestionProfile = {
    maxNormalizedEdgeBetweenness: round12(maxBetween),
    meanNormalizedEdgeBetweenness: round12(meanBetween),
    trafficWeightedLoad: round12(maxBetween * state.communicationIntensity * (0.5 + 0.5 * state.dependencyDensity)),
    bottleneckEdgeIndex,
    bridgeShareOfBetweenness: round12(totalBetween > 0 ? bridgeBetween / totalBetween : 0),
  };

  const lap = normalizedLaplacian(n, rawEdges);
  const eig = jacobiEigenvalues(lap);
  const lambda2 = n > 1 ? Math.max(0, eig.eigenvalues[1]) : 0;
  const lambdaMax = eig.eigenvalues[n - 1];
  const spectral: SpectralProfile = {
    laplacianEigenvalues: eig.eigenvalues,
    algebraicConnectivity: round12(lambda2),
    largestEigenvalue: round12(lambdaMax),
    spectralGapRatio: round12(lambdaMax > 0 ? lambda2 / lambdaMax : 0),
    spectralHeadroom: round12(Math.min(1, lambda2 / 2)),
    spectralBottleneckProxy: round12(1 / (1 + lambda2)),
    jacobiSweeps: eig.sweeps,
    offDiagonalResidual: eig.offDiagonalResidual,
  };

  const m194 = m194ScaleModel(state, scale);
  const payload = {
    contract: TOPOLOGY_WARPING_CONTRACT,
    scale,
    topology,
    hierarchyKind: fabric.hierarchyKind,
    vertices: Array.from({ length: n }, (_, i) => i),
    edges,
    adjacencyWeights: (() => {
      const adj = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
      for (const e of rawEdges) {
        adj[e.from][e.to] = e.weight;
        adj[e.to][e.from] = e.weight;
      }
      return adj;
    })(),
    weightedDistanceMatrix: dist.map((row) => row.map(round12)),
    hopDistanceMatrix: fabric.hopDistanceMatrix.map((row) => [...row]),
    weightedDiameter: round12(means.diameter),
    meanWeightedPathLength: round12(means.meanWeighted),
    hopDiameter: means.hopDiameter,
    meanHopPathLength: round12(means.meanHop),
    warpExpansionRatio: round12(warpExpansionRatio),
    congestion,
    spectral,
    invariants,
    m194ModeledInterconnectOverheadRatio: m194.interconnect,
    m194ModeledRelativeScalingFactor: m194.scaling,
    fabricTopologySha256: fabric.topologySha256,
    honesty: WARPING_HONESTY,
  };
  return deepFreeze({ ...payload, graphSha256: hashOf(payload) });
}

// ---------------------------------------------------------------------------
// 3. Eleven-axis warp sensitivity and topology selector
// ---------------------------------------------------------------------------

export const SENSITIVITY_STEP = 0.01 as const;

export interface AxisSensitivity {
  readonly axis: StateAxis;
  readonly diameterSensitivity: number;
  readonly meanPathSensitivity: number;
  readonly congestionSensitivity: number;
  readonly algebraicConnectivitySensitivity: number;
}

export interface WarpSensitivityReport {
  readonly contract: typeof TOPOLOGY_WARPING_CONTRACT;
  readonly scale: ChipScale;
  readonly topology: TetrahedralTopology;
  readonly step: number;
  readonly axes: readonly AxisSensitivity[];
  /** Axes sorted by mean-path sensitivity descending: most positive = most relieves when lowered. */
  readonly bottleneckAxes: readonly StateAxis[];
  readonly honesty: WarpingHonestyEnvelope;
  readonly reportSha256: string;
}

function perturb(state: WorkloadState, axis: StateAxis, delta: number): { state: WorkloadState; value: number } {
  const value = Math.max(0, Math.min(1, state[axis] + delta));
  return { state: { ...state, [axis]: value }, value };
}

/** Central (or one-sided at the [0,1] boundary) finite-difference warp sensitivity. */
export function warpSensitivity(
  state: WorkloadState,
  scale: ChipScale,
  topology: TetrahedralTopology,
  step: number = SENSITIVITY_STEP,
): WarpSensitivityReport {
  assertWorkloadState(state);
  if (!Number.isFinite(step) || step <= 0 || step > 0.5) throw new Error("INVALID_SENSITIVITY_STEP");
  const axes: AxisSensitivity[] = STATE_AXES.map((axis) => {
    const plus = perturb(state, axis, step);
    const minus = perturb(state, axis, -step);
    const span = plus.value - minus.value;
    if (span <= 0) throw new Error("DEGENERATE_SENSITIVITY_SPAN");
    const gp = buildWarpedTopologyGraph(plus.state, scale, topology);
    const gm = buildWarpedTopologyGraph(minus.state, scale, topology);
    return {
      axis,
      diameterSensitivity: round12((gp.weightedDiameter - gm.weightedDiameter) / span),
      meanPathSensitivity: round12((gp.meanWeightedPathLength - gm.meanWeightedPathLength) / span),
      congestionSensitivity: round12(
        (gp.congestion.maxNormalizedEdgeBetweenness - gm.congestion.maxNormalizedEdgeBetweenness) / span,
      ),
      algebraicConnectivitySensitivity: round12(
        (gp.spectral.algebraicConnectivity - gm.spectral.algebraicConnectivity) / span,
      ),
    };
  });
  const order = STATE_AXES.slice();
  const bottleneckAxes = axes
    .slice()
    .sort((a, b) => b.meanPathSensitivity - a.meanPathSensitivity || order.indexOf(a.axis) - order.indexOf(b.axis))
    .map((a) => a.axis);
  const payload = {
    contract: TOPOLOGY_WARPING_CONTRACT,
    scale,
    topology,
    step,
    axes,
    bottleneckAxes,
    honesty: WARPING_HONESTY,
  };
  return deepFreeze({ ...payload, reportSha256: hashOf(payload) });
}

export interface TopologyRankingEntry {
  readonly rank: number;
  readonly scale: ChipScale;
  readonly topology: TetrahedralTopology;
  readonly warpedCommunicationCost: number;
  readonly congestion: number;
  readonly spectralHeadroom: number;
  readonly warpExpansionRatio: number;
  readonly algebraicConnectivity: number;
  readonly parallelismShortfall: number;
  readonly selectionScore: number;
  readonly graphSha256: string;
}

export interface TopologyWarpingReport {
  readonly contract: typeof TOPOLOGY_WARPING_CONTRACT;
  readonly workloadState: WorkloadState;
  readonly candidateCount: number;
  readonly ranking: readonly TopologyRankingEntry[];
  readonly selected: TopologyRankingEntry;
  readonly selectedSensitivity: WarpSensitivityReport;
  /** Best-ranked candidate with |V| > 1, so interconnect-bearing topologies are always inspectable. */
  readonly bestConnected: TopologyRankingEntry;
  readonly bestConnectedSensitivity: WarpSensitivityReport;
  readonly scaleStretch: ScaleStretchFactors;
  readonly honesty: WarpingHonestyEnvelope;
  readonly reportSha256: string;
}

export interface SelectionWeights {
  readonly communication: number;
  readonly congestion: number;
  readonly spectralBottleneck: number;
  readonly parallelismShortfall: number;
}

export const DEFAULT_SELECTION_WEIGHTS: SelectionWeights = deepFreeze({
  communication: 1,
  congestion: 0.5,
  spectralBottleneck: 0.5,
  parallelismShortfall: 1,
});

/**
 * Modeled share of workload parallelism a K-chip topology cannot host:
 * parallelism * (1 - log2(K) / log2(8)). K1 = full shortfall, K8 = none.
 */
export function parallelismShortfall(state: WorkloadState, topology: TetrahedralTopology): number {
  assertWorkloadState(state);
  assertTetrahedralTopology(topology);
  return round12(state.parallelism * (1 - Math.log2(topology) / 3));
}

/**
 * Deterministic ranking across the 12 (scale × topology) candidates by warped
 * communication cost, congestion, spectral bottleneck and parallelism shortfall
 * (so a single isolated cell is not trivially preferred for parallel workloads). SIMULATION_ONLY ranking;
 * it overrides no acceptance or acquisition gate.
 */
export function rankWarpedTopologies(
  state: WorkloadState,
  weights: SelectionWeights = DEFAULT_SELECTION_WEIGHTS,
): TopologyWarpingReport {
  assertWorkloadState(state);
  for (const v of [weights.communication, weights.congestion, weights.spectralBottleneck, weights.parallelismShortfall]) {
    if (!Number.isFinite(v) || v < 0) throw new Error("INVALID_SELECTION_WEIGHTS");
  }
  const rows: Omit<TopologyRankingEntry, "rank">[] = [];
  for (const scale of CHIP_SCALES) {
    for (const topology of TETRAHEDRAL_TOPOLOGIES) {
      const g = buildWarpedTopologyGraph(state, scale, topology);
      const warpedCommunicationCost = round12(
        state.communicationIntensity * g.meanWeightedPathLength + 0.25 * state.dependencyDensity * g.weightedDiameter,
      );
      const selectionScore = round12(
        weights.communication * warpedCommunicationCost +
          weights.congestion * g.congestion.trafficWeightedLoad +
          weights.spectralBottleneck * (topology > 1 ? g.spectral.spectralBottleneckProxy : 1) +
          weights.parallelismShortfall * parallelismShortfall(state, topology),
      );
      rows.push({
        scale,
        topology,
        warpedCommunicationCost,
        congestion: g.congestion.maxNormalizedEdgeBetweenness,
        spectralHeadroom: g.spectral.spectralHeadroom,
        warpExpansionRatio: g.warpExpansionRatio,
        algebraicConnectivity: g.spectral.algebraicConnectivity,
        parallelismShortfall: parallelismShortfall(state, topology),
        selectionScore,
        graphSha256: g.graphSha256,
      });
    }
  }
  const scaleOrder = (s: ChipScale): number => CHIP_SCALES.indexOf(s);
  rows.sort(
    (a, b) =>
      a.selectionScore - b.selectionScore ||
      a.topology - b.topology ||
      scaleOrder(a.scale) - scaleOrder(b.scale),
  );
  const ranking: TopologyRankingEntry[] = rows.map((r, i) => ({ rank: i + 1, ...r }));
  const selected = ranking[0];
  const bestConnected = ranking.find((r) => r.topology > 1);
  if (!bestConnected) throw new Error("NO_CONNECTED_CANDIDATE");
  const payload = {
    contract: TOPOLOGY_WARPING_CONTRACT,
    workloadState: { ...state },
    candidateCount: ranking.length,
    ranking,
    selected,
    selectedSensitivity: warpSensitivity(state, selected.scale, selected.topology),
    bestConnected,
    bestConnectedSensitivity: warpSensitivity(state, bestConnected.scale, bestConnected.topology),
    scaleStretch: scaleStretchFactors(),
    honesty: WARPING_HONESTY,
  };
  return deepFreeze({ ...payload, reportSha256: hashOf(payload) });
}

export const M234_DEFAULT_WORKLOAD: WorkloadState = deepFreeze({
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

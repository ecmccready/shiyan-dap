/**
 * M293 - Cross-Axis Bottleneck Coupling & Tesseract Congestion Simulator
 * (Multiscale Virtual Chip, PR 6 of 20 in the M288-M307 sequence).
 *
 * Imports the landed M288 tesseract topology, M289 cost-conserving projection
 * and M290 latent opportunity field builders directly and derives:
 *
 * 1. A 4x4 cross-axis bottleneck coupling matrix K over the orthogonal
 *    tesseract axes (compute, memory, communication, synchronization),
 *    symmetric, positive-semidefinite, unit diagonal, off-diagonal in [0, 0.5],
 *    derived from normalized axis co-pressure of the M289 baseline 6-term
 *    workload vectors. Applied per workload class to produce coupled axis
 *    pressure and non-negative spillover amplification.
 *
 * 2. A 32-edge tesseract congestion simulation of deterministic synthetic
 *    antipodal traffic demands proportional to the M289 16-cell baseline cost
 *    weights, routed under dimension-ordered (e-cube) routing and under
 *    antipodal disjoint balanced routing (even split across the 4 internally
 *    vertex-disjoint shortest paths).
 *
 * Honesty boundaries:
 * - Every coupling and congestion quantity here is SIMULATION_ONLY structural
 *   modeling on a virtual topology. It is not a physical interconnect,
 *   silicon or customer measurement.
 * - CPU_LIVE is the sole live customer execution substrate.
 * - evidenceOnly: true, canOverrideCpuGate: false,
 *   customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN".
 */

import {
  TESSERACT_AXES,
  TESSERACT_EDGE_COUNT,
  TESSERACT_VERTEX_COUNT,
  buildTesseractEdges,
  buildTesseractTopologySnapshot,
  canonicalSha256,
  enumerateAntipodalDisjointPaths,
  hammingDistance4D,
  routeTesseractDimensionOrder,
  verifyTesseractTopologySeal,
  type TesseractAxis,
  type TesseractEdge,
} from "./tesseract-topology";
import {
  buildCostConservingProjectionSnapshot,
  verifyCostProjectionSeal,
} from "./cost-conserving-projection";
import {
  buildLatentOpportunityFieldSnapshot,
  verifyOpportunityFieldSeal,
} from "./latent-opportunity-field";

export const M293_CONTRACT = "aethel.multiscale-chip.bottleneck-coupling/1" as const;
export const M293_MILESTONE = "M293" as const;
export const M293_PR_POSITION = "PR 6 of 20" as const;
export const M293_SEQUENCE = "M288-M307 Convergent Multiscale Virtual Chip" as const;

export const M293_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const M288_EXPECTED_TOPOLOGY_SHA256 =
  "7a78e3f13b5acfcbfd659523e011cc7929bc0a843ee9cd5a7b6b221649e0ec91" as const;
export const M289_EXPECTED_PROJECTION_SHA256 =
  "b6b10d0146f44c699932e7e8621228cd253656e91c1dbafa1f6b029351d02328" as const;
export const M290_EXPECTED_OPPORTUNITY_FIELD_SHA256 =
  "05643cf23301b87472b463cfa07706e1962707b1e8be2009527514ce727b82ca" as const;

export const COUPLING_TOLERANCE = 1e-9 as const;
export const SYMMETRY_TOLERANCE = 1e-12 as const;
export const OFF_DIAGONAL_MAX = 0.5 as const;
export const HOT_EDGE_COUNT = 5 as const;

export const COUPLING_MODEL_NOTE =
  "SIMULATION_ONLY structural coupling model: K = (1 - lambda) I + lambda C, where C is the cosine co-pressure matrix of the normalized 4-axis baseline pressure vectors across the 4 M289 workload classes and lambda = 0.5. Not a measured hardware interaction.";

export const CONGESTION_MODEL_NOTE =
  "SIMULATION_ONLY synthetic antipodal traffic on the M288 virtual tesseract: each of the 16 vertices sends a demand equal to the sum of its M289 baseline cell cost weights across the 4 workload classes to its antipode. Loads are virtual edge traversals, never physical link utilization.";

export type AxisVector = readonly [number, number, number, number];
export type CouplingMatrix = readonly [AxisVector, AxisVector, AxisVector, AxisVector];

const AXIS_TERMS = ["cCompute", "cMemory", "cCommunication", "cSynchronization"] as const;

function round12(x: number): number {
  return Math.round(x * 1e12) / 1e12;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

function asAxisVector(values: readonly number[]): AxisVector {
  if (values.length !== 4) throw new Error("M293: axis vector must have 4 entries");
  return [values[0], values[1], values[2], values[3]];
}

// ---------------------------------------------------------------------------
// Coupling matrix
// ---------------------------------------------------------------------------

export interface CouplingMatrixModel {
  readonly model: "SIMULATION_ONLY_STRUCTURAL_COUPLING";
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly axes: typeof TESSERACT_AXES;
  readonly derivation: "K = (1 - lambda) * I + lambda * C; C_ij = <p_i, p_j> / (||p_i|| * ||p_j||) over per-class normalized baseline axis pressures";
  readonly lambda: typeof OFF_DIAGONAL_MAX;
  readonly pressureSource: "M289_BASELINE_SIX_TERM_AXIS_TERMS";
  readonly classAxisPressures: readonly {
    readonly classId: string;
    readonly axisTerms: AxisVector;
    readonly normalized: AxisVector;
  }[];
  readonly coPressureCosine: CouplingMatrix;
  readonly matrix: CouplingMatrix;
  readonly symmetric: boolean;
  readonly maxAsymmetry: number;
  readonly unitDiagonal: boolean;
  readonly offDiagonalWithinBounds: boolean;
  readonly minOffDiagonal: number;
  readonly maxOffDiagonal: number;
  readonly leadingPrincipalMinors: readonly number[];
  readonly positiveSemidefinite: boolean;
  readonly note: typeof COUPLING_MODEL_NOTE;
}

function leadingPrincipalMinors4(m: CouplingMatrix): number[] {
  const det = (idx: readonly number[]): number => {
    const n = idx.length;
    const a = idx.map((i) => idx.map((j) => m[i][j]));
    if (n === 1) return a[0][0];
    if (n === 2) return a[0][0] * a[1][1] - a[0][1] * a[1][0];
    let d = 0;
    for (let c = 0; c < n; c++) {
      const sub: number[][] = [];
      for (let r = 1; r < n; r++) sub.push(a[r].filter((_, j) => j !== c));
      const subDet =
        n - 1 === 2
          ? sub[0][0] * sub[1][1] - sub[0][1] * sub[1][0]
          : sub[0][0] * (sub[1][1] * sub[2][2] - sub[1][2] * sub[2][1]) -
            sub[0][1] * (sub[1][0] * sub[2][2] - sub[1][2] * sub[2][0]) +
            sub[0][2] * (sub[1][0] * sub[2][1] - sub[1][1] * sub[2][0]);
      d += (c % 2 === 0 ? 1 : -1) * a[0][c] * subDet;
    }
    return d;
  };
  const minors: number[] = [];
  for (let size = 1; size <= 4; size++) {
    // All principal minors of each size (Sylvester criterion for PSD).
    const combos: number[][] = [];
    const pick = (start: number, acc: number[]): void => {
      if (acc.length === size) {
        combos.push([...acc]);
        return;
      }
      for (let i = start; i < 4; i++) pick(i + 1, [...acc, i]);
    };
    pick(0, []);
    for (const combo of combos) minors.push(round12(det(combo)));
  }
  return minors;
}

function buildCouplingMatrix(
  classes: readonly { classId: string; axisTerms: AxisVector }[],
): CouplingMatrixModel {
  const classAxisPressures = classes.map((c) => {
    const sum = c.axisTerms.reduce((a, b) => a + b, 0);
    if (!(sum > 0)) throw new Error("M293: non-positive axis pressure sum for " + c.classId);
    return {
      classId: c.classId,
      axisTerms: c.axisTerms,
      normalized: asAxisVector(c.axisTerms.map((x) => round12(x / sum))),
    };
  });
  const col = (i: number): number[] => classAxisPressures.map((c) => c.normalized[i]);
  const dot = (a: readonly number[], b: readonly number[]): number => a.reduce((s, x, k) => s + x * b[k], 0);
  const cosine: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const row: number[] = [];
    for (let j = 0; j < 4; j++) {
      const ci = col(i);
      const cj = col(j);
      const denom = Math.sqrt(dot(ci, ci)) * Math.sqrt(dot(cj, cj));
      row.push(denom > 0 ? dot(ci, cj) / denom : 0);
    }
    cosine.push(row);
  }
  const lambda = OFF_DIAGONAL_MAX;
  const k: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const row: number[] = [];
    for (let j = 0; j < 4; j++) {
      if (i === j) row.push(1);
      else {
        const c = Math.min(1, Math.max(0, (cosine[i][j] + cosine[j][i]) / 2));
        row.push(round12(lambda * c));
      }
    }
    k.push(row);
  }
  const matrix: CouplingMatrix = [
    asAxisVector(k[0]),
    asAxisVector(k[1]),
    asAxisVector(k[2]),
    asAxisVector(k[3]),
  ];
  const coPressureCosine: CouplingMatrix = [
    asAxisVector(cosine[0].map(round12)),
    asAxisVector(cosine[1].map(round12)),
    asAxisVector(cosine[2].map(round12)),
    asAxisVector(cosine[3].map(round12)),
  ];
  let maxAsymmetry = 0;
  let minOff = Number.POSITIVE_INFINITY;
  let maxOff = Number.NEGATIVE_INFINITY;
  let unitDiagonal = true;
  for (let i = 0; i < 4; i++) {
    if (matrix[i][i] !== 1) unitDiagonal = false;
    for (let j = 0; j < 4; j++) {
      maxAsymmetry = Math.max(maxAsymmetry, Math.abs(matrix[i][j] - matrix[j][i]));
      if (i !== j) {
        minOff = Math.min(minOff, matrix[i][j]);
        maxOff = Math.max(maxOff, matrix[i][j]);
      }
    }
  }
  const minors = leadingPrincipalMinors4(matrix);
  return {
    model: "SIMULATION_ONLY_STRUCTURAL_COUPLING",
    executionSubstrate: "SIMULATION_ONLY",
    axes: TESSERACT_AXES,
    derivation:
      "K = (1 - lambda) * I + lambda * C; C_ij = <p_i, p_j> / (||p_i|| * ||p_j||) over per-class normalized baseline axis pressures",
    lambda,
    pressureSource: "M289_BASELINE_SIX_TERM_AXIS_TERMS",
    classAxisPressures,
    coPressureCosine,
    matrix,
    symmetric: maxAsymmetry <= SYMMETRY_TOLERANCE,
    maxAsymmetry,
    unitDiagonal,
    offDiagonalWithinBounds: minOff >= 0 && maxOff <= OFF_DIAGONAL_MAX,
    minOffDiagonal: minOff,
    maxOffDiagonal: maxOff,
    leadingPrincipalMinors: minors,
    positiveSemidefinite: minors.every((m) => m >= -SYMMETRY_TOLERANCE),
    note: COUPLING_MODEL_NOTE,
  };
}

export interface WorkloadCoupling {
  readonly classId: string;
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly pressurePhase: "BASELINE";
  readonly axes: typeof TESSERACT_AXES;
  readonly unCoupledAxisPressure: AxisVector;
  readonly unCoupledSum: number;
  readonly coupledAxisPressure: AxisVector;
  readonly spilloverAmplification: AxisVector;
  readonly spilloverNonNegative: boolean;
  readonly dominantUncoupledAxis: TesseractAxis;
  readonly dominantCoupledAxis: TesseractAxis;
  readonly totalSpillover: number;
  readonly couplingSpilloverRatio: number;
  readonly spilloverInterpretation: string;
}

function argmaxAxis(v: AxisVector): TesseractAxis {
  let best = 0;
  for (let i = 1; i < 4; i++) if (v[i] > v[best]) best = i;
  return TESSERACT_AXES[best];
}

function buildWorkloadCoupling(classId: string, axisTerms: AxisVector, k: CouplingMatrix): WorkloadCoupling {
  const sum = axisTerms.reduce((a, b) => a + b, 0);
  const un = asAxisVector(axisTerms.map((x) => x / sum));
  const coupled = asAxisVector(
    [0, 1, 2, 3].map((i) => [0, 1, 2, 3].reduce((s, j) => s + k[i][j] * un[j], 0)),
  );
  const spill = asAxisVector([0, 1, 2, 3].map((i) => coupled[i] - un[i]));
  const unSum = un.reduce((a, b) => a + b, 0);
  const totalSpillover = spill.reduce((a, b) => a + b, 0);
  const dominantCoupledAxis = argmaxAxis(coupled);
  const receivers = [0, 1, 2, 3]
    .filter((i) => spill[i] > 0)
    .sort((a, b) => spill[b] - spill[a] || a - b)
    .map((i) => TESSERACT_AXES[i]);
  return {
    classId,
    executionSubstrate: "SIMULATION_ONLY",
    pressurePhase: "BASELINE",
    axes: TESSERACT_AXES,
    unCoupledAxisPressure: asAxisVector(un.map(round12)),
    unCoupledSum: round12(unSum),
    coupledAxisPressure: asAxisVector(coupled.map(round12)),
    spilloverAmplification: asAxisVector(spill.map(round12)),
    spilloverNonNegative: spill.every((x) => x >= -COUPLING_TOLERANCE),
    dominantUncoupledAxis: argmaxAxis(un),
    dominantCoupledAxis,
    totalSpillover: round12(totalSpillover),
    couplingSpilloverRatio: round12(totalSpillover / unSum),
    spilloverInterpretation:
      "SIMULATION_ONLY: pressure on co-loaded axes amplifies " +
      receivers.join(", ") +
      " (for example memory pressure spilling into compute stalls and communication queuing); dominant coupled axis " +
      dominantCoupledAxis +
      ".",
  };
}

// ---------------------------------------------------------------------------
// Congestion simulator
// ---------------------------------------------------------------------------

export type RoutingPolicy = "dimension_ordered" | "antipodal_disjoint_balanced";

export interface EdgeLoad {
  readonly edgeId: string;
  readonly u: number;
  readonly v: number;
  readonly axis: TesseractAxis;
  readonly load: number;
}

export interface PolicyCongestion {
  readonly policy: RoutingPolicy;
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly edgeLoads: readonly EdgeLoad[];
  readonly edgeCount: number;
  readonly allLoadsNonNegative: boolean;
  readonly totalRoutedHopLoad: number;
  readonly expectedHopLoad: number;
  readonly hopConservationResidual: number;
  readonly flowConserved: boolean;
  readonly maxEdgeLoad: number;
  readonly meanEdgeLoad: number;
  readonly minEdgeLoad: number;
  readonly peakToMeanCongestionRatio: number;
  readonly hotEdges: readonly EdgeLoad[];
  readonly loadedEdgeCount: number;
}

export interface AntipodalDemand {
  readonly src: number;
  readonly antipode: number;
  readonly demand: number;
  readonly hammingDistance: number;
  readonly dimensionOrderedPath: readonly number[];
  readonly disjointPaths: readonly (readonly number[])[];
}

export interface CongestionComparison {
  readonly model: "SIMULATION_ONLY_ANTIPODAL_TRAFFIC";
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly trafficPattern: "ANTIPODAL_ALL_16_SOURCES";
  readonly demandSource: "SUM_OF_M289_BASELINE_CELL_COST_WEIGHTS_ACROSS_4_WORKLOAD_CLASSES";
  readonly demands: readonly AntipodalDemand[];
  readonly totalDemand: number;
  readonly dimensionOrdered: PolicyCongestion;
  readonly antipodalDisjointBalanced: PolicyCongestion;
  readonly peakToMeanDelta: number;
  readonly maxEdgeLoadDelta: number;
  readonly balancedReducesOrEqualsPeakToMean: boolean;
  readonly balancedReducesOrEqualsMaxEdgeLoad: boolean;
  readonly note: typeof CONGESTION_MODEL_NOTE;
}

function edgeKey(a: number, b: number): string {
  return Math.min(a, b) + "-" + Math.max(a, b);
}

function simulatePolicy(
  policy: RoutingPolicy,
  edges: readonly TesseractEdge[],
  demands: readonly AntipodalDemand[],
  routesFor: (d: AntipodalDemand) => readonly { vertices: readonly number[]; share: number }[],
): PolicyCongestion {
  const index = new Map<string, number>();
  edges.forEach((e, i) => index.set(edgeKey(e.u, e.v), i));
  const loads = new Array<number>(edges.length).fill(0);
  let expectedHopLoad = 0;
  for (const d of demands) {
    expectedHopLoad += d.demand * d.hammingDistance;
    for (const route of routesFor(d)) {
      const flow = d.demand * route.share;
      for (let h = 0; h + 1 < route.vertices.length; h++) {
        const key = edgeKey(route.vertices[h], route.vertices[h + 1]);
        const idx = index.get(key);
        if (idx === undefined) throw new Error("M293: route traversed a non-edge " + key);
        loads[idx] += flow;
      }
    }
  }
  const edgeLoads: EdgeLoad[] = edges.map((e, i) => ({
    edgeId: e.id,
    u: e.u,
    v: e.v,
    axis: e.axis,
    load: round12(loads[i]),
  }));
  const totalRoutedHopLoad = loads.reduce((a, b) => a + b, 0);
  const maxEdgeLoad = Math.max(...loads);
  const minEdgeLoad = Math.min(...loads);
  const meanEdgeLoad = totalRoutedHopLoad / edges.length;
  const hotEdges = [...edgeLoads]
    .sort((a, b) => b.load - a.load || (a.edgeId < b.edgeId ? -1 : a.edgeId > b.edgeId ? 1 : 0))
    .slice(0, HOT_EDGE_COUNT);
  const residual = Math.abs(totalRoutedHopLoad - expectedHopLoad);
  return {
    policy,
    executionSubstrate: "SIMULATION_ONLY",
    edgeLoads,
    edgeCount: edgeLoads.length,
    allLoadsNonNegative: loads.every((x) => Number.isFinite(x) && x >= 0),
    totalRoutedHopLoad: round12(totalRoutedHopLoad),
    expectedHopLoad: round12(expectedHopLoad),
    hopConservationResidual: residual,
    flowConserved: residual <= COUPLING_TOLERANCE,
    maxEdgeLoad: round12(maxEdgeLoad),
    meanEdgeLoad: round12(meanEdgeLoad),
    minEdgeLoad: round12(minEdgeLoad),
    peakToMeanCongestionRatio: round12(maxEdgeLoad / meanEdgeLoad),
    hotEdges,
    loadedEdgeCount: loads.filter((x) => x > 0).length,
  };
}

// ---------------------------------------------------------------------------
// Snapshot
// ---------------------------------------------------------------------------

export interface BottleneckCouplingSnapshot {
  readonly contract: typeof M293_CONTRACT;
  readonly milestone: "M293";
  readonly prPosition: typeof M293_PR_POSITION;
  readonly sequence: typeof M293_SEQUENCE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly m288TopologyDigest: string;
  readonly m289ProjectionDigest: string;
  readonly m290OpportunityFieldDigest: string;
  readonly upstreamSealsValid: boolean;
  readonly upstreamDigestsMatchExpected: boolean;
  readonly upstreamImportMode: "DIRECT_IMPORT_OF_LANDED_M288_M289_M290_ON_ORIGIN_MAIN";
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly liveCustomerSubstrate: "CPU_LIVE";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly couplingMatrix: CouplingMatrixModel;
  readonly workloadCouplings: readonly WorkloadCoupling[];
  readonly congestionComparison: CongestionComparison;
  readonly honestyFooter: typeof M293_HONESTY_FOOTER;
  readonly bottleneckCouplingManifestSha256: string;
}

function buildSnapshotUncached(): BottleneckCouplingSnapshot {
  const topology = buildTesseractTopologySnapshot();
  const projection = buildCostConservingProjectionSnapshot();
  const field = buildLatentOpportunityFieldSnapshot();

  const m288TopologyDigest = topology.tesseractTopologyManifestSha256;
  const m289ProjectionDigest = projection.costProjectionManifestSha256;
  const m290OpportunityFieldDigest = field.opportunityFieldManifestSha256;
  const upstreamSealsValid =
    verifyTesseractTopologySeal(topology).valid &&
    verifyCostProjectionSeal(projection).valid &&
    verifyOpportunityFieldSeal(field).valid;
  const upstreamDigestsMatchExpected =
    m288TopologyDigest === M288_EXPECTED_TOPOLOGY_SHA256 &&
    m289ProjectionDigest === M289_EXPECTED_PROJECTION_SHA256 &&
    m290OpportunityFieldDigest === M290_EXPECTED_OPPORTUNITY_FIELD_SHA256;

  const classes = projection.workloadProjections.map((w) => {
    const s = w.baseline.sourceSixTerm;
    return { classId: w.classId as string, axisTerms: asAxisVector(AXIS_TERMS.map((t) => s[t])) };
  });
  const couplingMatrix = buildCouplingMatrix(classes);
  const workloadCouplings = classes.map((c) => buildWorkloadCoupling(c.classId, c.axisTerms, couplingMatrix.matrix));

  const edges = topology.edges.length === TESSERACT_EDGE_COUNT ? topology.edges : buildTesseractEdges();
  const vertexDemand = new Array<number>(TESSERACT_VERTEX_COUNT).fill(0);
  for (const w of projection.workloadProjections) {
    for (const cell of w.baseline.cells) vertexDemand[cell.vertex] += cell.weight;
  }
  const demands: AntipodalDemand[] = [];
  for (let src = 0; src < TESSERACT_VERTEX_COUNT; src++) {
    const antipode = src ^ 0b1111;
    const disjoint = enumerateAntipodalDisjointPaths(src);
    demands.push({
      src,
      antipode,
      demand: round12(vertexDemand[src]),
      hammingDistance: hammingDistance4D(src, antipode),
      dimensionOrderedPath: routeTesseractDimensionOrder(src, antipode).vertices,
      disjointPaths: disjoint.paths.map((p) => p.vertices),
    });
  }

  const dimensionOrdered = simulatePolicy("dimension_ordered", edges, demands, (d) => [
    { vertices: d.dimensionOrderedPath, share: 1 },
  ]);
  const antipodalDisjointBalanced = simulatePolicy("antipodal_disjoint_balanced", edges, demands, (d) =>
    d.disjointPaths.map((vertices) => ({ vertices, share: 1 / d.disjointPaths.length })),
  );
  const peakToMeanDelta =
    antipodalDisjointBalanced.peakToMeanCongestionRatio - dimensionOrdered.peakToMeanCongestionRatio;
  const maxEdgeLoadDelta = antipodalDisjointBalanced.maxEdgeLoad - dimensionOrdered.maxEdgeLoad;

  const congestionComparison: CongestionComparison = {
    model: "SIMULATION_ONLY_ANTIPODAL_TRAFFIC",
    executionSubstrate: "SIMULATION_ONLY",
    trafficPattern: "ANTIPODAL_ALL_16_SOURCES",
    demandSource: "SUM_OF_M289_BASELINE_CELL_COST_WEIGHTS_ACROSS_4_WORKLOAD_CLASSES",
    demands,
    totalDemand: round12(demands.reduce((s, d) => s + d.demand, 0)),
    dimensionOrdered,
    antipodalDisjointBalanced,
    peakToMeanDelta: round12(peakToMeanDelta),
    maxEdgeLoadDelta: round12(maxEdgeLoadDelta),
    balancedReducesOrEqualsPeakToMean: peakToMeanDelta <= COUPLING_TOLERANCE,
    balancedReducesOrEqualsMaxEdgeLoad: maxEdgeLoadDelta <= COUPLING_TOLERANCE,
    note: CONGESTION_MODEL_NOTE,
  };

  const payload = {
    contract: M293_CONTRACT,
    milestone: "M293" as const,
    prPosition: M293_PR_POSITION,
    sequence: M293_SEQUENCE,
    firstVertical: "COMPUTE_SILICON" as const,
    m288TopologyDigest,
    m289ProjectionDigest,
    m290OpportunityFieldDigest,
    upstreamSealsValid,
    upstreamDigestsMatchExpected,
    upstreamImportMode: "DIRECT_IMPORT_OF_LANDED_M288_M289_M290_ON_ORIGIN_MAIN" as const,
    executionSubstrate: "SIMULATION_ONLY" as const,
    liveCustomerSubstrate: "CPU_LIVE" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
    physicalChipStatus: "NOT_ESTABLISHED" as const,
    couplingMatrix,
    workloadCouplings,
    congestionComparison,
    honestyFooter: M293_HONESTY_FOOTER,
  };
  return { ...payload, bottleneckCouplingManifestSha256: canonicalSha256(payload) };
}

let memoizedSnapshot: BottleneckCouplingSnapshot | null = null;

/** Memoized, deeply frozen M293 bottleneck coupling snapshot. */
export function buildBottleneckCouplingSnapshot(): BottleneckCouplingSnapshot {
  if (memoizedSnapshot === null) memoizedSnapshot = deepFreeze(buildSnapshotUncached());
  return memoizedSnapshot;
}

export function verifyBottleneckCouplingSeal(snapshot: BottleneckCouplingSnapshot): {
  valid: boolean;
  expectedSha256: string;
  actualSha256: string;
} {
  const { bottleneckCouplingManifestSha256, ...payload } = snapshot;
  const expectedSha256 = canonicalSha256(payload);
  return {
    valid: expectedSha256 === bottleneckCouplingManifestSha256,
    expectedSha256,
    actualSha256: bottleneckCouplingManifestSha256,
  };
}

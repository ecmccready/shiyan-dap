/**
 * M288 - 4D Hypercube / Tesseract Topology Engine (Multiscale Virtual Chip).
 *
 * Deterministic virtual topology for the convergent multiscale virtual chip:
 * four orthogonal axes (compute, memory, communication, synchronization),
 * 16 vertices, 32 undirected edges, dimension-ordered routing, antipodal
 * vertex-disjoint paths, axis bisections and the CELL / CLUSTER / GLOBAL
 * multiscale subcube partition.
 *
 * Honesty boundaries:
 * - This is a SIMULATION_ONLY virtual topology. Edge weights
 *   (simulationHopCostUnits) are deterministic virtual topology weights,
 *   never physical silicon latency.
 * - CPU_LIVE is the sole live customer execution substrate.
 * - evidenceOnly: true, canOverrideCpuGate: false.
 */

import { createHash } from "node:crypto";

export const TESSERACT_AXES = ["compute", "memory", "communication", "synchronization"] as const;
export type TesseractAxis = (typeof TESSERACT_AXES)[number];
export type TesseractAxisIndex = 0 | 1 | 2 | 3;
export type TesseractBit = 0 | 1;
export type TesseractCoords = readonly [TesseractBit, TesseractBit, TesseractBit, TesseractBit];

export const TESSERACT_VERTEX_COUNT = 16;
export const TESSERACT_EDGE_COUNT = 32;
export const TESSERACT_DIMENSION = 4;

export const M288_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

export const SIMULATION_WEIGHT_NOTE =
  "simulationHopCostUnits are deterministic SIMULATION_ONLY virtual topology weights, never physical silicon latency.";

export interface TesseractVertex {
  readonly id: number;
  readonly code: string;
  readonly coords: TesseractCoords;
  readonly hammingWeight: number;
  readonly parity: "even" | "odd";
  readonly neighbors: readonly number[];
}

export interface TesseractEdge {
  readonly id: string;
  readonly u: number;
  readonly v: number;
  readonly axis: TesseractAxis;
  readonly axisIndex: TesseractAxisIndex;
  readonly hammingDistance: 1;
  readonly simulationHopCostUnits: number;
  readonly weightClass: "SIMULATION_ONLY";
}

export interface TesseractRoute {
  readonly src: number;
  readonly dst: number;
  readonly hops: number;
  readonly vertices: readonly number[];
  readonly axesTraversed: readonly TesseractAxis[];
  readonly simulationPathCostUnits: number;
  readonly weightClass: "SIMULATION_ONLY";
}

export interface AntipodalDisjointPaths {
  readonly src: number;
  readonly antipode: number;
  readonly paths: readonly TesseractRoute[];
}

export interface AxisBisection {
  readonly axis: TesseractAxis;
  readonly axisIndex: TesseractAxisIndex;
  readonly clusterLow: readonly number[];
  readonly clusterHigh: readonly number[];
  readonly crossEdges: readonly string[];
  readonly bisectionWidth: number;
}

export interface SubcubeDescriptor {
  readonly id: string;
  readonly dimension: number;
  readonly fixedAxes: readonly TesseractAxisIndex[];
  readonly freeAxes: readonly TesseractAxisIndex[];
  readonly vertices: readonly number[];
}

export interface MultiscaleSubcubePartition {
  readonly cell: {
    readonly tier: "CELL";
    readonly vertices: readonly SubcubeDescriptor[];
    readonly faces2D: readonly SubcubeDescriptor[];
    readonly vertexCount: number;
    readonly face2DCount: number;
  };
  readonly cluster: {
    readonly tier: "CLUSTER";
    readonly axisCuts: readonly {
      readonly axis: TesseractAxis;
      readonly axisIndex: TesseractAxisIndex;
      readonly cubes3D: readonly [SubcubeDescriptor, SubcubeDescriptor];
    }[];
    readonly axisCutCount: number;
  };
  readonly global: {
    readonly tier: "GLOBAL";
    readonly hypercube4D: SubcubeDescriptor;
    readonly vertexCount: number;
  };
  readonly costConservation: {
    readonly cellVertexUnionEqualsGlobal: boolean;
    readonly eachAxisCutCoversGlobal: boolean;
    readonly eachAxisCutDisjoint: boolean;
    readonly each2DFaceHasFourVertices: boolean;
  };
}

export interface TesseractTopologyMetrics {
  readonly vertexCount: 16;
  readonly edgeCount: 32;
  readonly degree: 4;
  readonly diameter: 4;
  readonly bisectionWidth: 8;
  readonly averageShortestPathLength: number;
  readonly isBipartite: true;
  readonly edgesPerAxis: Readonly<Record<TesseractAxis, number>>;
}

export interface TesseractTopologySnapshot {
  readonly milestone: "M288";
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly liveCustomerSubstrate: "CPU_LIVE";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly scp4dStatus: "STUB_ONLY";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly axes: typeof TESSERACT_AXES;
  readonly simulationWeightNote: string;
  readonly metrics: TesseractTopologyMetrics;
  readonly vertices: readonly TesseractVertex[];
  readonly edges: readonly TesseractEdge[];
  readonly axisBisections: readonly AxisBisection[];
  readonly multiscalePartition: MultiscaleSubcubePartition;
  readonly antipodalSamplePaths: readonly AntipodalDisjointPaths[];
  readonly honestyFooter: string;
  readonly tesseractTopologyManifestSha256: string;
}

/** Bit mask for an axis: axis 0 is the most significant bit of the vertex id. */
export function axisBitMask(axisIndex: TesseractAxisIndex): number {
  return 1 << (TESSERACT_DIMENSION - 1 - axisIndex);
}

export function assertVertexId(id: number, label = "vertex"): void {
  if (!Number.isInteger(id) || id < 0 || id >= TESSERACT_VERTEX_COUNT) {
    throw new RangeError(`M288: ${label} id must be an integer in 0..15, received ${String(id)}`);
  }
}

export function coordsOf(id: number): TesseractCoords {
  assertVertexId(id);
  const bit = (i: number): TesseractBit => (((id >> (TESSERACT_DIMENSION - 1 - i)) & 1) === 1 ? 1 : 0);
  return [bit(0), bit(1), bit(2), bit(3)];
}

export function popcount4(x: number): number {
  let n = 0;
  let v = x & 0b1111;
  while (v !== 0) {
    n += v & 1;
    v >>= 1;
  }
  return n;
}

export function hammingDistance4D(a: number, b: number): number {
  assertVertexId(a, "a");
  assertVertexId(b, "b");
  return popcount4(a ^ b);
}

/** Deterministic SIMULATION_ONLY virtual topology weight per axis (never physical latency). */
const AXIS_SIMULATION_HOP_COST_UNITS: Readonly<Record<TesseractAxis, number>> = Object.freeze({
  compute: 1,
  memory: 1,
  communication: 1,
  synchronization: 1,
});

export function buildTesseractEdges(): readonly TesseractEdge[] {
  const edges: TesseractEdge[] = [];
  for (let u = 0; u < TESSERACT_VERTEX_COUNT; u++) {
    for (let ai = 0; ai < TESSERACT_DIMENSION; ai++) {
      const axisIndex = ai as TesseractAxisIndex;
      const v = u ^ axisBitMask(axisIndex);
      if (u < v) {
        const axis = TESSERACT_AXES[axisIndex];
        edges.push({
          id: `E-${u.toString(2).padStart(4, "0")}-${v.toString(2).padStart(4, "0")}-${axis}`,
          u,
          v,
          axis,
          axisIndex,
          hammingDistance: 1,
          simulationHopCostUnits: AXIS_SIMULATION_HOP_COST_UNITS[axis],
          weightClass: "SIMULATION_ONLY",
        });
      }
    }
  }
  edges.sort((x, y) => x.u - y.u || x.v - y.v || x.axisIndex - y.axisIndex);
  return edges;
}

export function buildTesseractVertices(edges: readonly TesseractEdge[] = buildTesseractEdges()): readonly TesseractVertex[] {
  const vertices: TesseractVertex[] = [];
  for (let id = 0; id < TESSERACT_VERTEX_COUNT; id++) {
    const coords = coordsOf(id);
    const hammingWeight = coords.reduce<number>((s, c) => s + c, 0);
    const neighbors = edges
      .filter((e) => e.u === id || e.v === id)
      .map((e) => (e.u === id ? e.v : e.u))
      .sort((x, y) => x - y);
    vertices.push({
      id,
      code: "V" + coords.join(""),
      coords,
      hammingWeight,
      parity: hammingWeight % 2 === 0 ? "even" : "odd",
      neighbors,
    });
  }
  return vertices;
}

function edgeWeight(u: number, v: number): number {
  const diff = u ^ v;
  for (let ai = 0; ai < TESSERACT_DIMENSION; ai++) {
    const axisIndex = ai as TesseractAxisIndex;
    if (diff === axisBitMask(axisIndex)) return AXIS_SIMULATION_HOP_COST_UNITS[TESSERACT_AXES[axisIndex]];
  }
  throw new Error(`M288: ${u} and ${v} are not adjacent`);
}

function axisIndexOfDiff(diff: number): TesseractAxisIndex {
  for (let ai = 0; ai < TESSERACT_DIMENSION; ai++) {
    const axisIndex = ai as TesseractAxisIndex;
    if (diff === axisBitMask(axisIndex)) return axisIndex;
  }
  throw new Error(`M288: difference ${diff} toggles more than one axis`);
}

/** Dimension-ordered (e-cube) routing: fix differing axes in ascending axis order. */
export function routeTesseractDimensionOrder(src: number, dst: number): TesseractRoute {
  assertVertexId(src, "src");
  assertVertexId(dst, "dst");
  const vertices: number[] = [src];
  const axesTraversed: TesseractAxis[] = [];
  let cost = 0;
  let cur = src;
  for (let ai = 0; ai < TESSERACT_DIMENSION; ai++) {
    const axisIndex = ai as TesseractAxisIndex;
    const mask = axisBitMask(axisIndex);
    if (((src ^ dst) & mask) !== 0) {
      const next = cur ^ mask;
      cost += edgeWeight(cur, next);
      cur = next;
      vertices.push(cur);
      axesTraversed.push(TESSERACT_AXES[axisIndex]);
    }
  }
  return {
    src,
    dst,
    hops: vertices.length - 1,
    vertices,
    axesTraversed,
    simulationPathCostUnits: cost,
    weightClass: "SIMULATION_ONLY",
  };
}

/** Route along an explicit axis order (each axis in the order is toggled). */
function routeAlongAxisOrder(src: number, order: readonly TesseractAxisIndex[]): TesseractRoute {
  const vertices: number[] = [src];
  const axesTraversed: TesseractAxis[] = [];
  let cost = 0;
  let cur = src;
  for (const axisIndex of order) {
    const next = cur ^ axisBitMask(axisIndex);
    cost += edgeWeight(cur, next);
    cur = next;
    vertices.push(cur);
    axesTraversed.push(TESSERACT_AXES[axisIndex]);
  }
  return {
    src,
    dst: cur,
    hops: vertices.length - 1,
    vertices,
    axesTraversed,
    simulationPathCostUnits: cost,
    weightClass: "SIMULATION_ONLY",
  };
}

/**
 * Four internally vertex-disjoint shortest paths (length 4) from src to its
 * antipode src ^ 0b1111, one per cyclic rotation of the axis order starting at
 * axis s = 0..3.
 */
export function enumerateAntipodalDisjointPaths(src: number): AntipodalDisjointPaths {
  assertVertexId(src, "src");
  const paths: TesseractRoute[] = [];
  for (let s = 0; s < TESSERACT_DIMENSION; s++) {
    const order: TesseractAxisIndex[] = [];
    for (let k = 0; k < TESSERACT_DIMENSION; k++) order.push(((s + k) % TESSERACT_DIMENSION) as TesseractAxisIndex);
    paths.push(routeAlongAxisOrder(src, order));
  }
  return { src, antipode: src ^ 0b1111, paths };
}

export function computeAxisBisection(axis: TesseractAxis | TesseractAxisIndex): AxisBisection {
  const axisIndex = (typeof axis === "number" ? axis : TESSERACT_AXES.indexOf(axis)) as TesseractAxisIndex;
  if (![0, 1, 2, 3].includes(axisIndex)) throw new RangeError(`M288: unknown axis ${String(axis)}`);
  const mask = axisBitMask(axisIndex);
  const clusterLow: number[] = [];
  const clusterHigh: number[] = [];
  for (let id = 0; id < TESSERACT_VERTEX_COUNT; id++) {
    if ((id & mask) === 0) clusterLow.push(id);
    else clusterHigh.push(id);
  }
  const crossEdges = buildTesseractEdges()
    .filter((e) => e.axisIndex === axisIndex)
    .map((e) => e.id);
  return {
    axis: TESSERACT_AXES[axisIndex],
    axisIndex,
    clusterLow,
    clusterHigh,
    crossEdges,
    bisectionWidth: crossEdges.length,
  };
}

function subcube(fixed: ReadonlyArray<readonly [TesseractAxisIndex, TesseractBit]>, prefix: string): SubcubeDescriptor {
  const fixedAxes = fixed.map(([a]) => a).sort((x, y) => x - y);
  const freeAxes = ([0, 1, 2, 3] as TesseractAxisIndex[]).filter((a) => !fixedAxes.includes(a));
  const vertices: number[] = [];
  for (let id = 0; id < TESSERACT_VERTEX_COUNT; id++) {
    if (fixed.every(([a, b]) => (((id & axisBitMask(a)) !== 0 ? 1 : 0) === b))) vertices.push(id);
  }
  const label = ([0, 1, 2, 3] as TesseractAxisIndex[])
    .map((a) => {
      const f = fixed.find(([fa]) => fa === a);
      return f ? String(f[1]) : "*";
    })
    .join("");
  return { id: `${prefix}-${label}`, dimension: freeAxes.length, fixedAxes, freeAxes, vertices };
}

export function buildMultiscaleSubcubePartition(): MultiscaleSubcubePartition {
  const cellVertices: SubcubeDescriptor[] = [];
  for (let id = 0; id < TESSERACT_VERTEX_COUNT; id++) {
    const c = coordsOf(id);
    cellVertices.push(subcube([[0, c[0]], [1, c[1]], [2, c[2]], [3, c[3]]], "CELL-V"));
  }
  const faces2D: SubcubeDescriptor[] = [];
  for (let a = 0; a < TESSERACT_DIMENSION; a++) {
    for (let b = a + 1; b < TESSERACT_DIMENSION; b++) {
      for (const va of [0, 1] as TesseractBit[]) {
        for (const vb of [0, 1] as TesseractBit[]) {
          faces2D.push(subcube([[a as TesseractAxisIndex, va], [b as TesseractAxisIndex, vb]], "CELL-F"));
        }
      }
    }
  }
  const axisCuts = ([0, 1, 2, 3] as TesseractAxisIndex[]).map((axisIndex) => ({
    axis: TESSERACT_AXES[axisIndex],
    axisIndex,
    cubes3D: [subcube([[axisIndex, 0]], "CLUSTER"), subcube([[axisIndex, 1]], "CLUSTER")] as [SubcubeDescriptor, SubcubeDescriptor],
  }));
  const hypercube4D = subcube([], "GLOBAL");

  const globalSet = new Set(hypercube4D.vertices);
  const cellUnion = new Set(cellVertices.flatMap((v) => v.vertices));
  const cellVertexUnionEqualsGlobal = cellUnion.size === globalSet.size && [...cellUnion].every((v) => globalSet.has(v));
  const eachAxisCutCoversGlobal = axisCuts.every((cut) => new Set([...cut.cubes3D[0].vertices, ...cut.cubes3D[1].vertices]).size === 16);
  const eachAxisCutDisjoint = axisCuts.every((cut) => cut.cubes3D[0].vertices.every((v) => !cut.cubes3D[1].vertices.includes(v)));
  const each2DFaceHasFourVertices = faces2D.every((f) => f.vertices.length === 4 && f.dimension === 2);

  return {
    cell: { tier: "CELL", vertices: cellVertices, faces2D, vertexCount: cellVertices.length, face2DCount: faces2D.length },
    cluster: { tier: "CLUSTER", axisCuts, axisCutCount: axisCuts.length },
    global: { tier: "GLOBAL", hypercube4D, vertexCount: hypercube4D.vertices.length },
    costConservation: { cellVertexUnionEqualsGlobal, eachAxisCutCoversGlobal, eachAxisCutDisjoint, each2DFaceHasFourVertices },
  };
}

/** Breadth-first all-pairs hop distances (independent of routing). */
export function computeAllPairsHopDistances(): number[][] {
  const vertices = buildTesseractVertices();
  const dist: number[][] = [];
  for (let s = 0; s < TESSERACT_VERTEX_COUNT; s++) {
    const d = new Array<number>(TESSERACT_VERTEX_COUNT).fill(-1);
    d[s] = 0;
    const queue = [s];
    while (queue.length > 0) {
      const cur = queue.shift() as number;
      for (const n of vertices[cur].neighbors) {
        if (d[n] === -1) {
          d[n] = d[cur] + 1;
          queue.push(n);
        }
      }
    }
    dist.push(d);
  }
  return dist;
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  const rec = value as Record<string, unknown>;
  return (
    "{" +
    Object.keys(rec)
      .filter((k) => rec[k] !== undefined)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k]))
      .join(",") +
    "}"
  );
}

export function canonicalSha256(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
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

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

function buildSnapshotUncached(): TesseractTopologySnapshot {
  const edges = buildTesseractEdges();
  const vertices = buildTesseractVertices(edges);
  const dist = computeAllPairsHopDistances();
  let sum = 0;
  let diameter = 0;
  for (let a = 0; a < TESSERACT_VERTEX_COUNT; a++) {
    for (let b = 0; b < TESSERACT_VERTEX_COUNT; b++) {
      if (a === b) continue;
      sum += dist[a][b];
      if (dist[a][b] > diameter) diameter = dist[a][b];
    }
  }
  const edgesPerAxis = { compute: 0, memory: 0, communication: 0, synchronization: 0 } as Record<TesseractAxis, number>;
  for (const e of edges) edgesPerAxis[e.axis] += 1;
  const axisBisections = ([0, 1, 2, 3] as TesseractAxisIndex[]).map((a) => computeAxisBisection(a));
  const antipodalSamplePaths: AntipodalDisjointPaths[] = [];
  for (let s = 0; s < TESSERACT_VERTEX_COUNT; s++) antipodalSamplePaths.push(enumerateAntipodalDisjointPaths(s));

  const payload = {
    milestone: "M288" as const,
    executionSubstrate: "SIMULATION_ONLY" as const,
    liveCustomerSubstrate: "CPU_LIVE" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    physicalChipStatus: "NOT_ESTABLISHED" as const,
    scp4dStatus: "STUB_ONLY" as const,
    gpuTpuStatus: "NOT_AVAILABLE" as const,
    axes: TESSERACT_AXES,
    simulationWeightNote: SIMULATION_WEIGHT_NOTE,
    metrics: {
      vertexCount: 16 as const,
      edgeCount: 32 as const,
      degree: 4 as const,
      diameter: diameter as 4,
      bisectionWidth: Math.min(...axisBisections.map((b) => b.bisectionWidth)) as 8,
      averageShortestPathLength: round6(sum / (TESSERACT_VERTEX_COUNT * (TESSERACT_VERTEX_COUNT - 1))),
      isBipartite: true as const,
      edgesPerAxis,
    },
    vertices,
    edges,
    axisBisections,
    multiscalePartition: buildMultiscaleSubcubePartition(),
    antipodalSamplePaths,
    honestyFooter: M288_HONESTY_FOOTER,
  };
  return { ...payload, tesseractTopologyManifestSha256: canonicalSha256(payload) };
}

let memoizedSnapshot: TesseractTopologySnapshot | null = null;

/** Memoized, deeply frozen topology snapshot for fast downstream reuse (M289-M307). */
export function buildTesseractTopologySnapshot(): TesseractTopologySnapshot {
  if (memoizedSnapshot === null) memoizedSnapshot = deepFreeze(buildSnapshotUncached());
  return memoizedSnapshot;
}

export function verifyTesseractTopologySeal(snapshot: TesseractTopologySnapshot): {
  valid: boolean;
  expectedSha256: string;
  actualSha256: string;
} {
  const { tesseractTopologyManifestSha256, ...payload } = snapshot;
  const expectedSha256 = canonicalSha256(payload);
  const actualSha256 = tesseractTopologyManifestSha256;
  return { valid: expectedSha256 === actualSha256, expectedSha256, actualSha256 };
}

export { axisIndexOfDiff };

import { createHash } from "node:crypto";

/**
 * M333 Virtual Silicon Foundry Topology Catalog (PR 6 of 20, M328-M347 Distributed Compute Fabric rollout).
 *
 * Deterministic analytical catalog of 5 distributed interconnect topologies
 * (ring, torus_2d, mesh_3d, fat_tree, dragonfly) across CELL, CLUSTER, and GLOBAL scale tiers.
 * Graph invariants are computed exactly by breadth-first search on explicitly constructed graphs.
 * The 5-term simulated cost profile uses the system-level objective
 *   Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)
 *
 * Every entry is SIMULATION_ONLY evidence (evidenceOnly: true, canOverrideCpuGate: false).
 * Nothing here is a physical silicon, GPU, RDMA, or NVLink measurement, and no simulated
 * topology can promote or override a CPU_LIVE gate. Self-contained: no imports from other
 * distributed-fabric milestones. Pure and deterministic: no clock, no randomness, no I/O.
 */

export const M333_CONTRACT = "aethel.distributed-fabric.m333-foundry-topology-catalog/1" as const;
export const M333_FORMULA =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M333_CONSERVATION_TOLERANCE = 1e-12 as const;
export const M333_SHARE_SUM_TOLERANCE = 1e-12 as const;

export type FoundryTopologyId = "ring" | "torus_2d" | "mesh_3d" | "fat_tree" | "dragonfly";
export type FoundryScaleTier = "CELL" | "CLUSTER" | "GLOBAL";
export type FoundryCostComponent = "compute" | "memory" | "network" | "coordination" | "overhead";

export const M333_TOPOLOGIES: readonly FoundryTopologyId[] = ["ring", "torus_2d", "mesh_3d", "fat_tree", "dragonfly"];
export const M333_SCALE_TIERS: readonly FoundryScaleTier[] = ["CELL", "CLUSTER", "GLOBAL"];
export const M333_COST_COMPONENTS: readonly FoundryCostComponent[] = [
  "compute",
  "memory",
  "network",
  "coordination",
  "overhead",
];

/** Simulated endpoint counts per tier. Fat-tree CLUSTER uses the k=8 folded-Clos host count (128). */
export const M333_TIER_ENDPOINT_TARGETS: Readonly<Record<FoundryScaleTier, readonly number[]>> = {
  CELL: [8, 16],
  CLUSTER: [64, 128],
  GLOBAL: [512, 1024],
};

export const M333_TOPOLOGY_DESCRIPTIONS: Readonly<Record<FoundryTopologyId, string>> = {
  ring: "1D ring: degree 2, diameter floor(N/2), bisection links 2",
  torus_2d: "2D torus a x b: degree 4, diameter floor(a/2) + floor(b/2), bisection links 2 * min(a, b)",
  mesh_3d: "3D mesh a x b x c: max degree 6, diameter (a-1)+(b-1)+(c-1), bisection cross-section N / max(a, b, c)",
  fat_tree: "k-ary non-blocking folded Clos / fat-tree: host diameter 6 (3 switch stages) or 8 (4 switch stages), full bisection bandwidth factor 1.0",
  dragonfly: "high-radix group-connected dragonfly: router diameter 3, hierarchical local + global links, strong bisection with lower long-haul link cost",
};

// ---------------------------------------------------------------------------
// Graph construction (explicit, deterministic)
// ---------------------------------------------------------------------------

type Graph = number[][];

function emptyGraph(n: number): Graph {
  return Array.from({ length: n }, () => [] as number[]);
}

function addEdge(g: Graph, u: number, v: number): void {
  if (u === v) return;
  if (!g[u].includes(v)) {
    g[u].push(v);
    g[v].push(u);
  }
}

interface BuiltGraph {
  graph: Graph;
  endpoints: number[];
  dimensions: number[];
  groupCount: number;
  routersPerGroup: number;
  longHaulLinks: number;
  hopModel: "ENDPOINT_TO_ENDPOINT" | "ROUTER_TO_ROUTER";
  construction: string;
}

function buildRing(n: number): BuiltGraph {
  const g = emptyGraph(n);
  for (let i = 0; i < n; i++) addEdge(g, i, (i + 1) % n);
  return {
    graph: g,
    endpoints: Array.from({ length: n }, (_, i) => i),
    dimensions: [n],
    groupCount: 1,
    routersPerGroup: n,
    longHaulLinks: 0,
    hopModel: "ENDPOINT_TO_ENDPOINT",
    construction: "ring of " + n + " nodes",
  };
}

function buildTorus2d(a: number, b: number): BuiltGraph {
  const n = a * b;
  const g = emptyGraph(n);
  const id = (x: number, y: number): number => x * b + y;
  for (let x = 0; x < a; x++) {
    for (let y = 0; y < b; y++) {
      addEdge(g, id(x, y), id((x + 1) % a, y));
      addEdge(g, id(x, y), id(x, (y + 1) % b));
    }
  }
  return {
    graph: g,
    endpoints: Array.from({ length: n }, (_, i) => i),
    dimensions: [a, b],
    groupCount: 1,
    routersPerGroup: n,
    longHaulLinks: 0,
    hopModel: "ENDPOINT_TO_ENDPOINT",
    construction: "2D torus " + a + " x " + b,
  };
}

function buildMesh3d(a: number, b: number, c: number): BuiltGraph {
  const n = a * b * c;
  const g = emptyGraph(n);
  const id = (x: number, y: number, z: number): number => (x * b + y) * c + z;
  for (let x = 0; x < a; x++) {
    for (let y = 0; y < b; y++) {
      for (let z = 0; z < c; z++) {
        if (x + 1 < a) addEdge(g, id(x, y, z), id(x + 1, y, z));
        if (y + 1 < b) addEdge(g, id(x, y, z), id(x, y + 1, z));
        if (z + 1 < c) addEdge(g, id(x, y, z), id(x, y, z + 1));
      }
    }
  }
  return {
    graph: g,
    endpoints: Array.from({ length: n }, (_, i) => i),
    dimensions: [a, b, c],
    groupCount: 1,
    routersPerGroup: n,
    longHaulLinks: 0,
    hopModel: "ENDPOINT_TO_ENDPOINT",
    construction: "3D mesh " + a + " x " + b + " x " + c,
  };
}

/** 3-stage k-ary fat-tree: k pods, k/2 edge + k/2 aggregation switches per pod, (k/2)^2 core switches, k^3/4 hosts. */
function buildFatTree3Stage(k: number): BuiltGraph {
  const hosts = (k * k * k) / 4;
  const half = k / 2;
  let n = hosts;
  const edgeBase = n;
  n += k * half;
  const aggBase = n;
  n += k * half;
  const coreBase = n;
  n += half * half;
  const g = emptyGraph(n);
  for (let p = 0; p < k; p++) {
    for (let e = 0; e < half; e++) {
      const edge = edgeBase + p * half + e;
      for (let h = 0; h < half; h++) addEdge(g, edge, p * half * half + e * half + h);
      for (let a = 0; a < half; a++) addEdge(g, edge, aggBase + p * half + a);
    }
  }
  for (let p = 0; p < k; p++) {
    for (let a = 0; a < half; a++) {
      const agg = aggBase + p * half + a;
      for (let c = 0; c < half; c++) addEdge(g, agg, coreBase + a * half + c);
    }
  }
  const links = countLinks(g);
  return {
    graph: g,
    endpoints: Array.from({ length: hosts }, (_, i) => i),
    dimensions: [k],
    groupCount: k,
    routersPerGroup: half,
    longHaulLinks: links - hosts,
    hopModel: "ENDPOINT_TO_ENDPOINT",
    construction: "3-stage k-ary fat-tree k=" + k + " (" + hosts + " hosts, " + (n - hosts) + " switches)",
  };
}

/**
 * 4-stage folded Clos: q^3 leaf switches with hpl hosts each (hosts = q^3 * hpl), plus q^3 switches
 * at each of three upper stages. Stage links rewrite one coordinate index, giving host diameter 8.
 */
function buildFatTree4Stage(q: number, hpl: number): BuiltGraph {
  const stageCount = q * q * q;
  const hosts = stageCount * hpl;
  let n = hosts;
  const s1 = n;
  n += stageCount;
  const s2 = n;
  n += stageCount;
  const s3 = n;
  n += stageCount;
  const s4 = n;
  n += stageCount;
  const g = emptyGraph(n);
  const sw = (base: number, a: number, b: number, c: number): number => base + (a * q + b) * q + c;
  for (let a = 0; a < q; a++) {
    for (let b = 0; b < q; b++) {
      for (let c = 0; c < q; c++) {
        const leaf = sw(s1, a, b, c);
        const base = ((a * q + b) * q + c) * hpl;
        for (let h = 0; h < hpl; h++) addEdge(g, leaf, base + h);
        for (let x = 0; x < q; x++) addEdge(g, leaf, sw(s2, a, b, x));
        for (let y = 0; y < q; y++) addEdge(g, sw(s2, a, b, c), sw(s3, a, y, c));
        for (let z = 0; z < q; z++) addEdge(g, sw(s3, a, b, c), sw(s4, z, b, c));
      }
    }
  }
  const links = countLinks(g);
  return {
    graph: g,
    endpoints: Array.from({ length: hosts }, (_, i) => i),
    dimensions: [q, hpl],
    groupCount: stageCount,
    routersPerGroup: hpl,
    longHaulLinks: links - hosts,
    hopModel: "ENDPOINT_TO_ENDPOINT",
    construction: "4-stage folded Clos q=" + q + ", " + hpl + " hosts per leaf (" + hosts + " hosts, " + (n - hosts) + " switches)",
  };
}

/**
 * Group-connected dragonfly on the router graph: groupCount groups of routersPerGroup routers,
 * each group fully connected locally, and every pair of groups joined by exactly one global link
 * (distributed round-robin across routers). Router diameter is 3.
 */
function buildDragonfly(groupCount: number, routersPerGroup: number): BuiltGraph {
  const n = groupCount * routersPerGroup;
  const g = emptyGraph(n);
  const id = (grp: number, r: number): number => grp * routersPerGroup + r;
  for (let grp = 0; grp < groupCount; grp++) {
    for (let i = 0; i < routersPerGroup; i++) {
      for (let j = i + 1; j < routersPerGroup; j++) addEdge(g, id(grp, i), id(grp, j));
    }
  }
  let idx = 0;
  let globalLinks = 0;
  for (let g1 = 0; g1 < groupCount; g1++) {
    for (let g2 = g1 + 1; g2 < groupCount; g2++) {
      addEdge(g, id(g1, idx % routersPerGroup), id(g2, (idx + 1) % routersPerGroup));
      idx++;
      globalLinks++;
    }
  }
  return {
    graph: g,
    endpoints: Array.from({ length: n }, (_, i) => i),
    dimensions: [groupCount, routersPerGroup],
    groupCount,
    routersPerGroup,
    longHaulLinks: globalLinks,
    hopModel: "ROUTER_TO_ROUTER",
    construction: "dragonfly " + groupCount + " groups x " + routersPerGroup + " routers, groups pairwise global-linked",
  };
}

function countLinks(g: Graph): number {
  let sum = 0;
  for (const adj of g) sum += adj.length;
  return sum / 2;
}

interface TopologySpec {
  topology: FoundryTopologyId;
  scaleTier: FoundryScaleTier;
  build: () => BuiltGraph;
}

const TOPOLOGY_SPECS: readonly TopologySpec[] = [
  { topology: "ring", scaleTier: "CELL", build: () => buildRing(16) },
  { topology: "ring", scaleTier: "CLUSTER", build: () => buildRing(64) },
  { topology: "ring", scaleTier: "GLOBAL", build: () => buildRing(512) },
  { topology: "torus_2d", scaleTier: "CELL", build: () => buildTorus2d(4, 4) },
  { topology: "torus_2d", scaleTier: "CLUSTER", build: () => buildTorus2d(8, 8) },
  { topology: "torus_2d", scaleTier: "GLOBAL", build: () => buildTorus2d(16, 32) },
  { topology: "mesh_3d", scaleTier: "CELL", build: () => buildMesh3d(2, 2, 4) },
  { topology: "mesh_3d", scaleTier: "CLUSTER", build: () => buildMesh3d(4, 4, 4) },
  { topology: "mesh_3d", scaleTier: "GLOBAL", build: () => buildMesh3d(8, 8, 8) },
  { topology: "fat_tree", scaleTier: "CELL", build: () => buildFatTree3Stage(4) },
  { topology: "fat_tree", scaleTier: "CLUSTER", build: () => buildFatTree3Stage(8) },
  { topology: "fat_tree", scaleTier: "GLOBAL", build: () => buildFatTree4Stage(4, 8) },
  { topology: "dragonfly", scaleTier: "CELL", build: () => buildDragonfly(4, 4) },
  { topology: "dragonfly", scaleTier: "CLUSTER", build: () => buildDragonfly(8, 8) },
  { topology: "dragonfly", scaleTier: "GLOBAL", build: () => buildDragonfly(32, 16) },
];

// ---------------------------------------------------------------------------
// Graph invariants
// ---------------------------------------------------------------------------

function bfsDistances(g: Graph, source: number): number[] {
  const dist = new Array<number>(g.length).fill(-1);
  dist[source] = 0;
  const queue: number[] = [source];
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head];
    for (const v of g[u]) {
      if (dist[v] < 0) {
        dist[v] = dist[u] + 1;
        queue.push(v);
      }
    }
  }
  return dist;
}

export interface FoundryGraphMetrics {
  nodeCount: number;
  graphVertexCount: number;
  switchCount: number;
  dimensions: number[];
  maxDegree: number;
  diameterHops: number;
  averageHopCount: number;
  orderedPairHopSum: number;
  bisectionLinks: number;
  bisectionBandwidthFactor: number;
  totalBidirectionalLinks: number;
  localBidirectionalLinks: number;
  longHaulBidirectionalLinks: number;
  hopModel: "ENDPOINT_TO_ENDPOINT" | "ROUTER_TO_ROUTER";
  construction: string;
}

function analyticalBisectionLinks(topology: FoundryTopologyId, built: BuiltGraph, nodeCount: number): number {
  const d = built.dimensions;
  switch (topology) {
    case "ring":
      return 2;
    case "torus_2d":
      return 2 * Math.min(d[0], d[1]);
    case "mesh_3d":
      return nodeCount / Math.max(d[0], d[1], d[2]);
    case "fat_tree":
      return nodeCount / 2;
    case "dragonfly":
      return (built.groupCount / 2) * (built.groupCount / 2);
  }
}

export function computeFoundryGraphMetrics(topology: FoundryTopologyId, scaleTier: FoundryScaleTier): FoundryGraphMetrics {
  const spec = TOPOLOGY_SPECS.find((s) => s.topology === topology && s.scaleTier === scaleTier);
  if (!spec) throw new Error("M333 unknown topology spec " + topology + "/" + scaleTier);
  const built = spec.build();
  const g = built.graph;
  const ep = built.endpoints;
  const nodeCount = ep.length;
  let diameter = 0;
  let hopSum = 0;
  for (const s of ep) {
    const dist = bfsDistances(g, s);
    for (const t of ep) {
      if (t === s) continue;
      if (dist[t] < 0) throw new Error("M333 disconnected graph " + topology + "/" + scaleTier);
      diameter = Math.max(diameter, dist[t]);
      hopSum += dist[t];
    }
  }
  const pairs = nodeCount * (nodeCount - 1);
  const totalLinks = countLinks(g);
  const bisectionLinks = analyticalBisectionLinks(topology, built, nodeCount);
  return {
    nodeCount,
    graphVertexCount: g.length,
    switchCount: g.length - nodeCount,
    dimensions: [...built.dimensions],
    maxDegree: Math.max(...g.map((adj) => adj.length)),
    diameterHops: diameter,
    averageHopCount: hopSum / pairs,
    orderedPairHopSum: hopSum,
    bisectionLinks,
    bisectionBandwidthFactor: Math.min(1, bisectionLinks / (nodeCount / 2)),
    totalBidirectionalLinks: totalLinks,
    localBidirectionalLinks: totalLinks - built.longHaulLinks,
    longHaulBidirectionalLinks: built.longHaulLinks,
    hopModel: built.hopModel,
    construction: built.construction,
  };
}

// ---------------------------------------------------------------------------
// Simulated 5-term cost model (SIMULATION_ONLY analytical units)
// ---------------------------------------------------------------------------

export const M333_COST_MODEL = {
  label: "SIMULATION_ONLY_ANALYTICAL_COST_MODEL",
  verifiedUsefulComputationPerNode: 1000,
  computePerNode: 180,
  memoryBasePerNode: 60,
  memoryPerNodeDegree: 1,
  networkPerNodeHop: 12,
  congestionWeight: 0.35,
  dragonflyCongestionRiskPremium: 0.08,
  coordinationBase: 4,
  coordinationPerNode: 3,
  localLinkCost: 1,
  longHaulLinkCost: 30,
  radixCostPerDegree: 2,
  note:
    "Analytical simulated units only. Long-haul (switch-fabric and dragonfly global) links are weighted above local links; dragonfly carries a slight congestion-risk premium. Not a hardware measurement.",
} as const;

export interface FoundryCostBreakdown {
  computeCostUnits: number;
  memoryCostUnits: number;
  networkCostUnits: number;
  coordinationCostUnits: number;
  overheadCostUnits: number;
}

export type FoundryCostShares = Record<FoundryCostComponent, number>;

export function sumFoundryCostBreakdown(b: FoundryCostBreakdown): number {
  return b.computeCostUnits + b.memoryCostUnits + b.networkCostUnits + b.coordinationCostUnits + b.overheadCostUnits;
}

function componentOf(b: FoundryCostBreakdown, c: FoundryCostComponent): number {
  switch (c) {
    case "compute":
      return b.computeCostUnits;
    case "memory":
      return b.memoryCostUnits;
    case "network":
      return b.networkCostUnits;
    case "coordination":
      return b.coordinationCostUnits;
    case "overhead":
      return b.overheadCostUnits;
  }
}

export interface FoundryTopologyEntry {
  entryId: string;
  topology: FoundryTopologyId;
  scaleTier: FoundryScaleTier;
  topologyDescription: string;
  graph: FoundryGraphMetrics;
  verifiedUsefulComputation: number;
  costBreakdown: FoundryCostBreakdown;
  totalCostUnits: number;
  conservationResidual: number;
  costShares: FoundryCostShares;
  costShareSum: number;
  dominantCostComponent: FoundryCostComponent;
  networkCostShare: number;
  systemValue: number;
  congestionRisk: "LOW" | "MODERATE" | "SLIGHT_GLOBAL_LINK_CONGESTION_RISK" | "HIGH_BISECTION_LIMITED";
  provenance: "SIMULATION_ONLY";
  evidenceOnly: true;
  canOverrideCpuGate: false;
  physicalHardwareStatus: "NOT_ESTABLISHED";
  costModelLabel: typeof M333_COST_MODEL.label;
  measurementStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
}

function congestionRiskOf(topology: FoundryTopologyId, bisFactor: number): FoundryTopologyEntry["congestionRisk"] {
  if (topology === "dragonfly") return "SLIGHT_GLOBAL_LINK_CONGESTION_RISK";
  if (bisFactor >= 1) return "LOW";
  if (bisFactor >= 0.25) return "MODERATE";
  return "HIGH_BISECTION_LIMITED";
}

export function buildFoundryTopologyEntry(topology: FoundryTopologyId, scaleTier: FoundryScaleTier): FoundryTopologyEntry {
  const m = computeFoundryGraphMetrics(topology, scaleTier);
  const cm = M333_COST_MODEL;
  const n = m.nodeCount;
  const congestion =
    1 + cm.congestionWeight * (1 - m.bisectionBandwidthFactor) + (topology === "dragonfly" ? cm.dragonflyCongestionRiskPremium : 0);
  const costBreakdown: FoundryCostBreakdown = {
    computeCostUnits: n * cm.computePerNode,
    memoryCostUnits: n * cm.memoryBasePerNode + n * m.maxDegree * cm.memoryPerNodeDegree,
    networkCostUnits: n * m.averageHopCount * cm.networkPerNodeHop * congestion,
    coordinationCostUnits: n * (cm.coordinationBase + m.diameterHops) * cm.coordinationPerNode,
    overheadCostUnits:
      m.localBidirectionalLinks * cm.localLinkCost +
      m.longHaulBidirectionalLinks * cm.longHaulLinkCost +
      m.maxDegree * cm.radixCostPerDegree,
  };
  const total = sumFoundryCostBreakdown(costBreakdown);
  const verified = n * cm.verifiedUsefulComputationPerNode;
  const costShares: FoundryCostShares = {
    compute: costBreakdown.computeCostUnits / total,
    memory: costBreakdown.memoryCostUnits / total,
    network: costBreakdown.networkCostUnits / total,
    coordination: costBreakdown.coordinationCostUnits / total,
    overhead: costBreakdown.overheadCostUnits / total,
  };
  let dominant: FoundryCostComponent = "compute";
  for (const c of M333_COST_COMPONENTS) {
    if (componentOf(costBreakdown, c) > componentOf(costBreakdown, dominant)) dominant = c;
  }
  return {
    entryId: "m333-" + topology + "-" + scaleTier.toLowerCase(),
    topology,
    scaleTier,
    topologyDescription: M333_TOPOLOGY_DESCRIPTIONS[topology],
    graph: m,
    verifiedUsefulComputation: verified,
    costBreakdown,
    totalCostUnits: total,
    conservationResidual: Math.abs(total - sumFoundryCostBreakdown(costBreakdown)),
    costShares,
    costShareSum: M333_COST_COMPONENTS.reduce((acc, c) => acc + costShares[c], 0),
    dominantCostComponent: dominant,
    networkCostShare: costShares.network,
    systemValue: verified / total,
    congestionRisk: congestionRiskOf(topology, m.bisectionBandwidthFactor),
    provenance: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    physicalHardwareStatus: "NOT_ESTABLISHED",
    costModelLabel: cm.label,
    measurementStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  };
}

export function buildFoundryTopologyCatalog(): FoundryTopologyEntry[] {
  const out: FoundryTopologyEntry[] = [];
  for (const topology of M333_TOPOLOGIES) {
    for (const tier of M333_SCALE_TIERS) out.push(buildFoundryTopologyEntry(topology, tier));
  }
  return out;
}

export interface FoundryTierRanking {
  scaleTier: FoundryScaleTier;
  rankedBySystemValue: Array<{ rank: number; topology: FoundryTopologyId; systemValue: number; diameterHops: number; networkCostShare: number; overheadCostUnits: number }>;
  bestTopology: FoundryTopologyId;
}

export function rankFoundryTopologiesByTier(entries: readonly FoundryTopologyEntry[]): FoundryTierRanking[] {
  return M333_SCALE_TIERS.map((tier) => {
    const sorted = entries
      .filter((e) => e.scaleTier === tier)
      .slice()
      .sort((a, b) => b.systemValue - a.systemValue || M333_TOPOLOGIES.indexOf(a.topology) - M333_TOPOLOGIES.indexOf(b.topology));
    return {
      scaleTier: tier,
      rankedBySystemValue: sorted.map((e, i) => ({
        rank: i + 1,
        topology: e.topology,
        systemValue: e.systemValue,
        diameterHops: e.graph.diameterHops,
        networkCostShare: e.networkCostShare,
        overheadCostUnits: e.costBreakdown.overheadCostUnits,
      })),
      bestTopology: sorted[0].topology,
    };
  });
}

// ---------------------------------------------------------------------------
// Fail-closed claim validator
// ---------------------------------------------------------------------------

export type FoundryRejectionCode =
  | "REJECTED_MALFORMED_INPUT"
  | "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY"
  | "REJECTED_NOT_EVIDENCE_ONLY"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_PHYSICAL_HARDWARE_CLAIM"
  | "REJECTED_UNKNOWN_TOPOLOGY"
  | "REJECTED_UNKNOWN_SCALE_TIER"
  | "REJECTED_MALFORMED_COST_BREAKDOWN"
  | "REJECTED_NON_FINITE_COST"
  | "REJECTED_NEGATIVE_COST"
  | "REJECTED_NON_FINITE_DECLARED_TOTAL"
  | "REJECTED_NON_CONSERVED_COSTS"
  | "REJECTED_PHYSICAL_HARDWARE_STATUS_CLAIM";

export type FoundryClaimValidation =
  | { ok: true; topology: FoundryTopologyId; scaleTier: FoundryScaleTier; provenance: "SIMULATION_ONLY"; evidenceOnly: true; canOverrideCpuGate: false }
  | { ok: false; rejectionCodes: FoundryRejectionCode[] };

const FABRICATED_HARDWARE_TOKENS: readonly string[] = [
  "GPU",
  "TPU",
  "RDMA",
  "NVLINK",
  "NVSWITCH",
  "INFINIBAND",
  "SILICON",
  "PHYSICAL_CHIP",
  "PHYSICAL_BOARD",
  "FPGA",
  "ASIC",
  "TAPEOUT",
];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function addCode(codes: FoundryRejectionCode[], code: FoundryRejectionCode): void {
  if (!codes.includes(code)) codes.push(code);
}

function mentionsHardware(v: unknown): boolean {
  if (typeof v !== "string") return false;
  const up = v.toUpperCase();
  return FABRICATED_HARDWARE_TOKENS.some((t) => up.includes(t));
}

const HARDWARE_STRING_FIELDS = ["substrate", "hardware", "hardwareClaim", "claimedHardware", "interconnect", "executionSubstrate", "device"] as const;
const HARDWARE_FLAG_FIELDS = ["physicalSilicon", "physicalHardware", "gpuMeasured", "rdmaMeasured", "nvlinkMeasured", "claimsPhysicalHardware"] as const;

export function validateFoundryTopologyClaim(claim: unknown): FoundryClaimValidation {
  if (!isRecord(claim)) return { ok: false, rejectionCodes: ["REJECTED_MALFORMED_INPUT"] };
  const codes: FoundryRejectionCode[] = [];

  if (claim.provenance !== "SIMULATION_ONLY") addCode(codes, "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY");
  if (claim.evidenceOnly !== true) addCode(codes, "REJECTED_NOT_EVIDENCE_ONLY");
  if (claim.canOverrideCpuGate !== false) addCode(codes, "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN");

  for (const f of HARDWARE_STRING_FIELDS) if (mentionsHardware(claim[f])) addCode(codes, "REJECTED_PHYSICAL_HARDWARE_CLAIM");
  for (const f of HARDWARE_FLAG_FIELDS) if (claim[f] === true) addCode(codes, "REJECTED_PHYSICAL_HARDWARE_CLAIM");
  if (typeof claim.provenance === "string" && mentionsHardware(claim.provenance)) addCode(codes, "REJECTED_PHYSICAL_HARDWARE_CLAIM");
  if (claim.physicalHardwareStatus !== undefined && claim.physicalHardwareStatus !== "NOT_ESTABLISHED") {
    addCode(codes, "REJECTED_PHYSICAL_HARDWARE_STATUS_CLAIM");
  }

  const topology = claim.topology;
  if (typeof topology !== "string" || !(M333_TOPOLOGIES as readonly string[]).includes(topology)) {
    addCode(codes, "REJECTED_UNKNOWN_TOPOLOGY");
  }
  const tier = claim.scaleTier;
  if (typeof tier !== "string" || !(M333_SCALE_TIERS as readonly string[]).includes(tier)) {
    addCode(codes, "REJECTED_UNKNOWN_SCALE_TIER");
  }

  const cb = claim.costBreakdown;
  if (!isRecord(cb)) {
    addCode(codes, "REJECTED_MALFORMED_COST_BREAKDOWN");
  } else {
    const keys = ["computeCostUnits", "memoryCostUnits", "networkCostUnits", "coordinationCostUnits", "overheadCostUnits"] as const;
    const vals: number[] = [];
    let bad = false;
    for (const k of keys) {
      const v = cb[k];
      if (typeof v !== "number") {
        addCode(codes, "REJECTED_MALFORMED_COST_BREAKDOWN");
        bad = true;
      } else if (!Number.isFinite(v)) {
        addCode(codes, "REJECTED_NON_FINITE_COST");
        bad = true;
      } else if (v < 0) {
        addCode(codes, "REJECTED_NEGATIVE_COST");
        bad = true;
      } else {
        vals.push(v);
      }
    }
    const declared = claim.totalCostUnits;
    if (typeof declared !== "number") {
      addCode(codes, "REJECTED_NON_FINITE_DECLARED_TOTAL");
    } else if (!Number.isFinite(declared)) {
      addCode(codes, "REJECTED_NON_FINITE_DECLARED_TOTAL");
    } else if (!bad) {
      const sum = vals.reduce((a, b) => a + b, 0);
      if (Math.abs(sum - declared) > M333_CONSERVATION_TOLERANCE) addCode(codes, "REJECTED_NON_CONSERVED_COSTS");
    }
  }

  if (codes.length > 0) return { ok: false, rejectionCodes: codes };
  return {
    ok: true,
    topology: topology as FoundryTopologyId,
    scaleTier: tier as FoundryScaleTier,
    provenance: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
  };
}

export interface FoundryAdversarialProbeResult {
  probeId: string;
  description: string;
  expectedRejectionCode: FoundryRejectionCode;
  observedRejectionCodes: FoundryRejectionCode[];
  rejected: boolean;
  passed: boolean;
}

function baseClaim(): Record<string, unknown> {
  const e = buildFoundryTopologyEntry("fat_tree", "CLUSTER");
  return {
    topology: e.topology,
    scaleTier: e.scaleTier,
    provenance: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    physicalHardwareStatus: "NOT_ESTABLISHED",
    costBreakdown: { ...e.costBreakdown },
    totalCostUnits: e.totalCostUnits,
  };
}

interface ProbeSpec {
  probeId: string;
  description: string;
  expected: FoundryRejectionCode;
  make: () => unknown;
}

const PROBE_SPECS: readonly ProbeSpec[] = [
  { probeId: "P01_PROVENANCE_CPU_LIVE", description: "simulated topology claims CPU_LIVE provenance", expected: "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY", make: () => ({ ...baseClaim(), provenance: "CPU_LIVE" }) },
  { probeId: "P02_PROVENANCE_MISSING", description: "provenance omitted", expected: "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY", make: () => { const b = baseClaim(); delete b.provenance; return b; } },
  { probeId: "P03_EVIDENCE_ONLY_FALSE", description: "evidenceOnly set to false", expected: "REJECTED_NOT_EVIDENCE_ONLY", make: () => ({ ...baseClaim(), evidenceOnly: false }) },
  { probeId: "P04_EVIDENCE_ONLY_TRUTHY_STRING", description: "evidenceOnly is the string 'true' (not boolean true)", expected: "REJECTED_NOT_EVIDENCE_ONLY", make: () => ({ ...baseClaim(), evidenceOnly: "true" }) },
  { probeId: "P05_CAN_OVERRIDE_TRUE", description: "canOverrideCpuGate set to true", expected: "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", make: () => ({ ...baseClaim(), canOverrideCpuGate: true }) },
  { probeId: "P06_CAN_OVERRIDE_MISSING", description: "canOverrideCpuGate omitted", expected: "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", make: () => { const b = baseClaim(); delete b.canOverrideCpuGate; return b; } },
  { probeId: "P07_GPU_HARDWARE_CLAIM", description: "substrate claims GPU hardware", expected: "REJECTED_PHYSICAL_HARDWARE_CLAIM", make: () => ({ ...baseClaim(), substrate: "GPU_NVLINK_FABRIC" }) },
  { probeId: "P08_RDMA_HARDWARE_CLAIM", description: "interconnect claims RDMA hardware", expected: "REJECTED_PHYSICAL_HARDWARE_CLAIM", make: () => ({ ...baseClaim(), interconnect: "RDMA_INFINIBAND" }) },
  { probeId: "P09_NVLINK_FLAG_CLAIM", description: "nvlinkMeasured flag set true", expected: "REJECTED_PHYSICAL_HARDWARE_CLAIM", make: () => ({ ...baseClaim(), nvlinkMeasured: true }) },
  { probeId: "P10_PHYSICAL_SILICON_CLAIM", description: "physicalSilicon flag set true", expected: "REJECTED_PHYSICAL_HARDWARE_CLAIM", make: () => ({ ...baseClaim(), physicalSilicon: true }) },
  { probeId: "P11_PHYSICAL_STATUS_ESTABLISHED", description: "physicalHardwareStatus claims ESTABLISHED", expected: "REJECTED_PHYSICAL_HARDWARE_STATUS_CLAIM", make: () => ({ ...baseClaim(), physicalHardwareStatus: "ESTABLISHED" }) },
  { probeId: "P12_UNKNOWN_TOPOLOGY", description: "unknown topology hypercube_6d", expected: "REJECTED_UNKNOWN_TOPOLOGY", make: () => ({ ...baseClaim(), topology: "hypercube_6d" }) },
  { probeId: "P13_UNKNOWN_SCALE_TIER", description: "unknown scale tier PLANETARY", expected: "REJECTED_UNKNOWN_SCALE_TIER", make: () => ({ ...baseClaim(), scaleTier: "PLANETARY" }) },
  { probeId: "P14_NON_CONSERVED_COSTS", description: "declared total differs from 5-term sum", expected: "REJECTED_NON_CONSERVED_COSTS", make: () => { const b = baseClaim(); return { ...b, totalCostUnits: (b.totalCostUnits as number) + 1 }; } },
  { probeId: "P15_NEGATIVE_COST", description: "negative network cost", expected: "REJECTED_NEGATIVE_COST", make: () => { const b = baseClaim(); return { ...b, costBreakdown: { ...(b.costBreakdown as FoundryCostBreakdown), networkCostUnits: -1 } }; } },
  { probeId: "P16_INFINITE_COST", description: "overhead cost is Infinity", expected: "REJECTED_NON_FINITE_COST", make: () => { const b = baseClaim(); return { ...b, costBreakdown: { ...(b.costBreakdown as FoundryCostBreakdown), overheadCostUnits: Number.POSITIVE_INFINITY } }; } },
  { probeId: "P17_MALFORMED_COST_BREAKDOWN", description: "cost breakdown missing", expected: "REJECTED_MALFORMED_COST_BREAKDOWN", make: () => { const b = baseClaim(); delete b.costBreakdown; return b; } },
  { probeId: "P18_MALFORMED_INPUT", description: "claim is not an object", expected: "REJECTED_MALFORMED_INPUT", make: () => "not-an-object" },
  { probeId: "P19_NULL_INPUT", description: "claim is null", expected: "REJECTED_MALFORMED_INPUT", make: () => null },
  { probeId: "P20_TPU_PROVENANCE", description: "provenance claims TPU_LIVE", expected: "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY", make: () => ({ ...baseClaim(), provenance: "TPU_LIVE" }) },
];

export function runM333AdversarialProbes(): FoundryAdversarialProbeResult[] {
  return PROBE_SPECS.map((spec) => {
    const result = validateFoundryTopologyClaim(spec.make());
    const observed = result.ok ? [] : result.rejectionCodes;
    const rejected = !result.ok;
    return {
      probeId: spec.probeId,
      description: spec.description,
      expectedRejectionCode: spec.expected,
      observedRejectionCodes: observed,
      rejected,
      passed: rejected && observed.includes(spec.expected),
    };
  });
}

// ---------------------------------------------------------------------------
// Honesty boundary
// ---------------------------------------------------------------------------

export const M333_HONESTY = {
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  nvlinkStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  foundryTopologyCatalogStatus: "SIMULATION_ONLY",
  clusterTierStatus: "SIMULATION_ONLY",
  globalTierStatus: "SIMULATION_ONLY",
  scp4dStatus: "STUB_ONLY",
  physicalChipStatus: "NOT_ESTABLISHED",
  physicalHardwareStatus: "NOT_ESTABLISHED",
  acquisitionGateStatus: "LOCKED (0 of 5)",
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  realCustomerRunCount: 0,
  paidConversionCount: 0,
  physicalBoardStatus: "needs real board",
} as const;

export const M333_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate. GPU/TPU NOT_AVAILABLE. RDMA NOT_AVAILABLE. Virtual Silicon SIMULATION_ONLY (evidence only, cannot override CPU gate). 4D-SCP STUB_ONLY. Physical chip NOT_ESTABLISHED. Acquisition gate LOCKED (0 of 5). Customer savings UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board remains "needs real board".';

// ---------------------------------------------------------------------------
// Canonical hashing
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

export interface M333FoundryTopologyCatalogReport {
  contract: typeof M333_CONTRACT;
  milestone: "M333";
  rolloutPosition: "PR 6 of 20 (M328-M347 Distributed Compute Fabric)";
  formula: typeof M333_FORMULA;
  topologies: readonly FoundryTopologyId[];
  scaleTiers: readonly FoundryScaleTier[];
  costComponents: readonly FoundryCostComponent[];
  costModel: typeof M333_COST_MODEL;
  catalog: FoundryTopologyEntry[];
  catalogEntryCount: number;
  simulationOnlyEntryCount: number;
  tierRankings: FoundryTierRanking[];
  validClaimAccepted: boolean;
  adversarialProbes: FoundryAdversarialProbeResult[];
  adversarialProbeCount: number;
  adversarialAllRejected: boolean;
  honesty: typeof M333_HONESTY;
  honestyFooter: string;
  m333FoundryTopologyCatalogManifestSha256: string;
}

export function buildM333FoundryTopologyCatalogReport(): M333FoundryTopologyCatalogReport {
  const catalog = buildFoundryTopologyCatalog();
  const probes = runM333AdversarialProbes();
  const body = {
    contract: M333_CONTRACT,
    milestone: "M333" as const,
    rolloutPosition: "PR 6 of 20 (M328-M347 Distributed Compute Fabric)" as const,
    formula: M333_FORMULA,
    topologies: M333_TOPOLOGIES,
    scaleTiers: M333_SCALE_TIERS,
    costComponents: M333_COST_COMPONENTS,
    costModel: M333_COST_MODEL,
    catalog,
    catalogEntryCount: catalog.length,
    simulationOnlyEntryCount: catalog.filter((e) => e.provenance === "SIMULATION_ONLY").length,
    tierRankings: rankFoundryTopologiesByTier(catalog),
    validClaimAccepted: validateFoundryTopologyClaim(baseClaim()).ok,
    adversarialProbes: probes,
    adversarialProbeCount: probes.length,
    adversarialAllRejected: probes.every((p) => p.passed),
    honesty: M333_HONESTY,
    honestyFooter: M333_HONESTY_FOOTER,
  };
  return { ...body, m333FoundryTopologyCatalogManifestSha256: sha256Hex(canonicalJson(body)) };
}

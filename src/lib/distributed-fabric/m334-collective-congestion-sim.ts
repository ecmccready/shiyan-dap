import { createHash } from "node:crypto";

/**
 * M334 Collective Communication & Congestion Simulator (PR 7 of 20, M328-M347 Distributed Compute Fabric rollout).
 *
 * Deterministic analytical simulator of 4 collectives (all_reduce, all_gather, reduce_scatter, point_to_point)
 * across 5 topologies (ring, torus_2d, mesh_3d, fat_tree, dragonfly) and 3 scale tiers
 * (CELL N=16, CLUSTER N=64, GLOBAL N=512): 4 x 5 x 3 = 60 simulation cells.
 *
 * Physics: alpha-beta model (startup latency alphaUs per step, per-link serialization betaUsPerMiB),
 * algorithm step counts (2*(N-1) ring all-reduce, 2*log2(N) tree/hierarchical all-reduce on fat-tree and
 * dragonfly, dimension-ordered ring schedules on torus and mesh), hop/bisection congestion
 * (offered bisection traffic vs bisection capacity, congestionFactor >= 1), and tail saturation
 * (p99ToP50Ratio >= 1). Each cell carries an exact 5-term simulated cost breakdown
 * (compute, memory, network, coordination, overhead) in the system-level objective
 *   Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)
 *
 * Every cell is SIMULATION_ONLY evidence (evidenceOnly: true, canOverrideCpuGate: false). Nothing here is a
 * physical silicon, GPU, TPU, RDMA, or NVLink measurement. Self-contained: no imports from other
 * distributed-fabric milestones. Pure and deterministic: no clock, no randomness, no I/O.
 */

export const M334_CONTRACT = "aethel.distributed-fabric.m334-collective-congestion-sim/1" as const;
export const M334_FORMULA =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const M334_CONSERVATION_TOLERANCE = 1e-12 as const;
export const M334_CANONICAL_PAYLOAD_MIB = 64 as const;

export type CollectiveId = "all_reduce" | "all_gather" | "reduce_scatter" | "point_to_point";
export type FabricTopologyId = "ring" | "torus_2d" | "mesh_3d" | "fat_tree" | "dragonfly";
export type FabricScaleTier = "CELL" | "CLUSTER" | "GLOBAL";
export type FabricCostComponent = "compute" | "memory" | "network" | "coordination" | "overhead";

export const M334_COLLECTIVES: readonly CollectiveId[] = ["all_reduce", "all_gather", "reduce_scatter", "point_to_point"];
export const M334_TOPOLOGIES: readonly FabricTopologyId[] = ["ring", "torus_2d", "mesh_3d", "fat_tree", "dragonfly"];
export const M334_SCALE_TIERS: readonly FabricScaleTier[] = ["CELL", "CLUSTER", "GLOBAL"];
export const M334_COST_COMPONENTS: readonly FabricCostComponent[] = ["compute", "memory", "network", "coordination", "overhead"];

export const M334_TIER_NODE_COUNTS: Readonly<Record<FabricScaleTier, number>> = { CELL: 16, CLUSTER: 64, GLOBAL: 512 };

// ---------------------------------------------------------------------------
// Topology geometry (analytical, deterministic)
// ---------------------------------------------------------------------------

export interface TopologyGeometry {
  topology: FabricTopologyId;
  scaleTier: FabricScaleTier;
  nodeCount: number;
  dimensions: number[];
  diameterHops: number;
  bisectionLinks: number;
  idealBisectionLinks: number;
  bisectionBandwidthFactor: number;
  hopsPerStep: number;
  schedule: "RING_SCHEDULE" | "DIMENSION_ORDERED_RING_SCHEDULE" | "TREE_HIERARCHICAL_SCHEDULE";
  alphaUs: number;
  betaUsPerMiB: number;
}

const TORUS_DIMS: Readonly<Record<FabricScaleTier, readonly [number, number]>> = { CELL: [4, 4], CLUSTER: [8, 8], GLOBAL: [16, 32] };
const MESH_DIMS: Readonly<Record<FabricScaleTier, readonly [number, number, number]>> = { CELL: [2, 2, 4], CLUSTER: [4, 4, 4], GLOBAL: [8, 8, 8] };
const FAT_TREE_DIAMETER: Readonly<Record<FabricScaleTier, number>> = { CELL: 4, CLUSTER: 6, GLOBAL: 8 };

/** Simulated analytical link constants (microseconds). Not hardware measurements. */
const LINK_CONSTANTS: Readonly<Record<FabricTopologyId, { alphaUs: number; betaUsPerMiB: number; hopsPerStep: number }>> = {
  ring: { alphaUs: 1.5, betaUsPerMiB: 80, hopsPerStep: 1 },
  torus_2d: { alphaUs: 1.8, betaUsPerMiB: 70, hopsPerStep: 1 },
  mesh_3d: { alphaUs: 2.0, betaUsPerMiB: 70, hopsPerStep: 1 },
  fat_tree: { alphaUs: 2.5, betaUsPerMiB: 60, hopsPerStep: 2 },
  dragonfly: { alphaUs: 3.0, betaUsPerMiB: 65, hopsPerStep: 3 },
};

export function computeTopologyGeometry(topology: FabricTopologyId, scaleTier: FabricScaleTier): TopologyGeometry {
  const n = M334_TIER_NODE_COUNTS[scaleTier];
  const ideal = n / 2;
  let dimensions: number[];
  let diameterHops: number;
  let bisectionLinks: number;
  let schedule: TopologyGeometry["schedule"];
  switch (topology) {
    case "ring":
      dimensions = [n];
      diameterHops = Math.floor(n / 2);
      bisectionLinks = 2;
      schedule = "RING_SCHEDULE";
      break;
    case "torus_2d": {
      const [a, b] = TORUS_DIMS[scaleTier];
      dimensions = [a, b];
      diameterHops = Math.floor(a / 2) + Math.floor(b / 2);
      bisectionLinks = 2 * Math.min(a, b);
      schedule = "DIMENSION_ORDERED_RING_SCHEDULE";
      break;
    }
    case "mesh_3d": {
      const [x, y, z] = MESH_DIMS[scaleTier];
      dimensions = [x, y, z];
      diameterHops = x - 1 + (y - 1) + (z - 1);
      bisectionLinks = n / Math.max(x, y, z);
      schedule = "DIMENSION_ORDERED_RING_SCHEDULE";
      break;
    }
    case "fat_tree":
      dimensions = [n];
      diameterHops = FAT_TREE_DIAMETER[scaleTier];
      bisectionLinks = ideal;
      schedule = "TREE_HIERARCHICAL_SCHEDULE";
      break;
    case "dragonfly":
      dimensions = [n];
      diameterHops = 3;
      bisectionLinks = 0.75 * ideal;
      schedule = "TREE_HIERARCHICAL_SCHEDULE";
      break;
  }
  const lc = LINK_CONSTANTS[topology];
  return {
    topology,
    scaleTier,
    nodeCount: n,
    dimensions,
    diameterHops,
    bisectionLinks,
    idealBisectionLinks: ideal,
    bisectionBandwidthFactor: bisectionLinks / ideal,
    hopsPerStep: lc.hopsPerStep,
    schedule,
    alphaUs: lc.alphaUs,
    betaUsPerMiB: lc.betaUsPerMiB,
  };
}

function dimensionSpan(g: TopologyGeometry): number {
  return g.dimensions.reduce((acc, d) => acc + (d - 1), 0);
}

/** Single-phase schedule steps (all_gather / reduce_scatter). */
export function singlePhaseSteps(g: TopologyGeometry): number {
  const n = g.nodeCount;
  switch (g.schedule) {
    case "RING_SCHEDULE":
      return n - 1;
    case "DIMENSION_ORDERED_RING_SCHEDULE":
      return dimensionSpan(g);
    case "TREE_HIERARCHICAL_SCHEDULE":
      return Math.log2(n);
  }
}

export function collectiveStepCount(collective: CollectiveId, g: TopologyGeometry): number {
  switch (collective) {
    case "all_reduce":
      return 2 * singlePhaseSteps(g);
    case "all_gather":
    case "reduce_scatter":
      return singlePhaseSteps(g);
    case "point_to_point":
      return g.diameterHops;
  }
}

/** Per-rank data volume moved, in MiB, for the canonical payload. */
export function perRankVolumeMiB(collective: CollectiveId, n: number, payloadMiB: number): number {
  const frac = (n - 1) / n;
  switch (collective) {
    case "all_reduce":
      return 2 * frac * payloadMiB;
    case "all_gather":
    case "reduce_scatter":
      return frac * payloadMiB;
    case "point_to_point":
      return payloadMiB;
  }
}

/** Fraction of the payload that must cross the bisection (offered bisection traffic, normalized). */
export function bisectionDemand(collective: CollectiveId, n: number): number {
  switch (collective) {
    case "all_reduce":
      return 1.0;
    case "all_gather":
    case "reduce_scatter":
      return 0.5;
    case "point_to_point":
      return 2 / n;
  }
}

export const M334_CONGESTION_MODEL = {
  label: "SIMULATION_ONLY_ANALYTICAL_ALPHA_BETA_CONGESTION_MODEL",
  canonicalPayloadMiB: M334_CANONICAL_PAYLOAD_MIB,
  congestionSensitivity: 0.04,
  tailCongestionWeight: 0.15,
  tailScaleWeight: 0.01,
  tailTopologyWeight: { ring: 0.02, torus_2d: 0.03, mesh_3d: 0.03, fat_tree: 0.02, dragonfly: 0.06 } as Readonly<Record<FabricTopologyId, number>>,
  computeMs: { all_reduce: 1.2, reduce_scatter: 0.8, all_gather: 0.3, point_to_point: 0.2 } as Readonly<Record<CollectiveId, number>>,
  memoryBaseMs: 0.4,
  memoryPerStepMs: 0.002,
  memoryPerPayloadMiBMs: 0.01,
  overheadPerStepUs: 0.5,
  overheadFixedUs: 20,
  verifiedUsefulComputationUnits: 1000,
  note:
    "Analytical simulated units only. Congestion = 1 + sensitivity * bisectionDemand / bisectionBandwidthFactor. Tail ratio grows with congestion and scale; dragonfly carries a small global-link tail premium. Not a hardware measurement.",
} as const;

export interface SimulatedCostBreakdown {
  computeCostUnits: number;
  memoryCostUnits: number;
  networkCostUnits: number;
  coordinationCostUnits: number;
  overheadCostUnits: number;
}

export type SimulatedCostShares = Record<FabricCostComponent, number>;

export function sumSimulatedCostBreakdown(b: SimulatedCostBreakdown): number {
  return b.computeCostUnits + b.memoryCostUnits + b.networkCostUnits + b.coordinationCostUnits + b.overheadCostUnits;
}

export interface CollectiveSimCell {
  cellId: string;
  collective: CollectiveId;
  topology: FabricTopologyId;
  scaleTier: FabricScaleTier;
  nodeCount: number;
  payloadMiB: number;
  geometry: TopologyGeometry;
  alphaUs: number;
  betaUsPerMiB: number;
  stepCount: number;
  hopsPerStep: number;
  perRankVolumeMiB: number;
  alphaTimeUs: number;
  betaTimeUs: number;
  uncongestedLatencyUs: number;
  bisectionDemand: number;
  congestionFactor: number;
  latencyUs: number;
  latencyMs: number;
  p99LatencyMs: number;
  p99ToP50Ratio: number;
  communicationToComputeRatio: number;
  verifiedUsefulComputation: number;
  costBreakdown: SimulatedCostBreakdown;
  totalCostUnits: number;
  conservationResidual: number;
  costShares: SimulatedCostShares;
  costShareSum: number;
  systemValue: number;
  provenance: "SIMULATION_ONLY";
  evidenceOnly: true;
  canOverrideCpuGate: false;
  physicalHardwareStatus: "NOT_ESTABLISHED";
  rdmaStatus: "NOT_AVAILABLE";
  gpuTpuStatus: "NOT_AVAILABLE";
  measurementStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
}

export function simulateCollectiveCell(
  collective: CollectiveId,
  topology: FabricTopologyId,
  scaleTier: FabricScaleTier,
  payloadMiB: number = M334_CANONICAL_PAYLOAD_MIB,
): CollectiveSimCell {
  const g = computeTopologyGeometry(topology, scaleTier);
  const n = g.nodeCount;
  const cm = M334_CONGESTION_MODEL;
  const steps = collectiveStepCount(collective, g);
  const volume = perRankVolumeMiB(collective, n, payloadMiB);
  const alphaTimeUs = steps * g.hopsPerStep * g.alphaUs;
  const betaTimeUs = volume * g.betaUsPerMiB;
  const uncongested = alphaTimeUs + betaTimeUs;
  const demand = bisectionDemand(collective, n);
  const congestionFactor = 1 + cm.congestionSensitivity * (demand / g.bisectionBandwidthFactor);
  const latencyUs = uncongested * congestionFactor;
  const latencyMs = latencyUs / 1000;
  const p99ToP50Ratio =
    1 + cm.tailCongestionWeight * (congestionFactor - 1) + cm.tailScaleWeight * Math.log2(n) * cm.tailTopologyWeight[topology] * 10;
  const computeMs = cm.computeMs[collective];
  const networkMs = (betaTimeUs * congestionFactor) / 1000;
  const costBreakdown: SimulatedCostBreakdown = {
    computeCostUnits: computeMs,
    memoryCostUnits: cm.memoryBaseMs + cm.memoryPerStepMs * steps + cm.memoryPerPayloadMiBMs * payloadMiB,
    networkCostUnits: networkMs,
    coordinationCostUnits: (alphaTimeUs * congestionFactor) / 1000,
    overheadCostUnits: (cm.overheadFixedUs + cm.overheadPerStepUs * steps) / 1000,
  };
  const total = sumSimulatedCostBreakdown(costBreakdown);
  const costShares: SimulatedCostShares = {
    compute: costBreakdown.computeCostUnits / total,
    memory: costBreakdown.memoryCostUnits / total,
    network: costBreakdown.networkCostUnits / total,
    coordination: costBreakdown.coordinationCostUnits / total,
    overhead: costBreakdown.overheadCostUnits / total,
  };
  const verified = cm.verifiedUsefulComputationUnits;
  return {
    cellId: "m334-" + collective + "-" + topology + "-" + scaleTier.toLowerCase(),
    collective,
    topology,
    scaleTier,
    nodeCount: n,
    payloadMiB,
    geometry: g,
    alphaUs: g.alphaUs,
    betaUsPerMiB: g.betaUsPerMiB,
    stepCount: steps,
    hopsPerStep: g.hopsPerStep,
    perRankVolumeMiB: volume,
    alphaTimeUs,
    betaTimeUs,
    uncongestedLatencyUs: uncongested,
    bisectionDemand: demand,
    congestionFactor,
    latencyUs,
    latencyMs,
    p99LatencyMs: latencyMs * p99ToP50Ratio,
    p99ToP50Ratio,
    communicationToComputeRatio: networkMs / computeMs,
    verifiedUsefulComputation: verified,
    costBreakdown,
    totalCostUnits: total,
    conservationResidual: Math.abs(total - sumSimulatedCostBreakdown(costBreakdown)),
    costShares,
    costShareSum: M334_COST_COMPONENTS.reduce((acc, c) => acc + costShares[c], 0),
    systemValue: verified / total,
    provenance: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
    physicalHardwareStatus: "NOT_ESTABLISHED",
    rdmaStatus: "NOT_AVAILABLE",
    gpuTpuStatus: "NOT_AVAILABLE",
    measurementStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  };
}

export function buildCollectiveSimCells(): CollectiveSimCell[] {
  const out: CollectiveSimCell[] = [];
  for (const c of M334_COLLECTIVES) for (const t of M334_TOPOLOGIES) for (const s of M334_SCALE_TIERS) out.push(simulateCollectiveCell(c, t, s));
  return out;
}

export interface CollectiveTierRanking {
  collective: CollectiveId;
  scaleTier: FabricScaleTier;
  rankedByLatency: Array<{ rank: number; topology: FabricTopologyId; latencyMs: number; congestionFactor: number; stepCount: number }>;
  lowestLatencyTopology: FabricTopologyId;
}

export function rankTopologiesByCollectiveLatency(cells: readonly CollectiveSimCell[]): CollectiveTierRanking[] {
  const out: CollectiveTierRanking[] = [];
  for (const c of M334_COLLECTIVES) {
    for (const s of M334_SCALE_TIERS) {
      const sorted = cells
        .filter((x) => x.collective === c && x.scaleTier === s)
        .slice()
        .sort((a, b) => a.latencyMs - b.latencyMs || M334_TOPOLOGIES.indexOf(a.topology) - M334_TOPOLOGIES.indexOf(b.topology));
      out.push({
        collective: c,
        scaleTier: s,
        rankedByLatency: sorted.map((x, i) => ({ rank: i + 1, topology: x.topology, latencyMs: x.latencyMs, congestionFactor: x.congestionFactor, stepCount: x.stepCount })),
        lowestLatencyTopology: sorted[0].topology,
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Fail-closed claim validator
// ---------------------------------------------------------------------------

export type CollectiveSimRejectionCode =
  | "REJECTED_MALFORMED_INPUT"
  | "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY"
  | "REJECTED_NOT_EVIDENCE_ONLY"
  | "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN"
  | "REJECTED_RDMA_LIVE_CLAIM"
  | "REJECTED_NVLINK_LIVE_CLAIM"
  | "REJECTED_GPU_LIVE_CLAIM"
  | "REJECTED_PHYSICAL_HARDWARE_CLAIM"
  | "REJECTED_PHYSICAL_HARDWARE_STATUS_CLAIM"
  | "REJECTED_RDMA_STATUS_CLAIM"
  | "REJECTED_GPU_TPU_STATUS_CLAIM"
  | "REJECTED_UNKNOWN_COLLECTIVE"
  | "REJECTED_UNKNOWN_TOPOLOGY"
  | "REJECTED_UNKNOWN_SCALE_TIER"
  | "REJECTED_MALFORMED_PAYLOAD"
  | "REJECTED_NEGATIVE_PAYLOAD"
  | "REJECTED_MALFORMED_LATENCY"
  | "REJECTED_NEGATIVE_LATENCY"
  | "REJECTED_MALFORMED_CONGESTION_FACTOR"
  | "REJECTED_CONGESTION_FACTOR_BELOW_ONE"
  | "REJECTED_TAIL_RATIO_BELOW_ONE"
  | "REJECTED_MALFORMED_COST_BREAKDOWN"
  | "REJECTED_NON_FINITE_COST"
  | "REJECTED_NEGATIVE_COST"
  | "REJECTED_NON_CONSERVED_COSTS";

export type CollectiveSimClaimValidation =
  | {
      ok: true;
      collective: CollectiveId;
      topology: FabricTopologyId;
      scaleTier: FabricScaleTier;
      provenance: "SIMULATION_ONLY";
      evidenceOnly: true;
      canOverrideCpuGate: false;
    }
  | { ok: false; rejectionCodes: CollectiveSimRejectionCode[] };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function addCode(codes: CollectiveSimRejectionCode[], code: CollectiveSimRejectionCode): void {
  if (!codes.includes(code)) codes.push(code);
}

const HARDWARE_STRING_FIELDS = ["substrate", "hardware", "hardwareClaim", "claimedHardware", "interconnect", "executionSubstrate", "device", "transport"] as const;

function scanLiveClaims(v: unknown, codes: CollectiveSimRejectionCode[]): void {
  if (typeof v !== "string") return;
  const up = v.toUpperCase();
  if (up.includes("RDMA")) addCode(codes, "REJECTED_RDMA_LIVE_CLAIM");
  if (up.includes("NVLINK") || up.includes("NVSWITCH")) addCode(codes, "REJECTED_NVLINK_LIVE_CLAIM");
  if (up.includes("GPU") || up.includes("TPU")) addCode(codes, "REJECTED_GPU_LIVE_CLAIM");
  if (up.includes("SILICON") || up.includes("PHYSICAL") || up.includes("INFINIBAND") || up.includes("FPGA") || up.includes("ASIC")) {
    addCode(codes, "REJECTED_PHYSICAL_HARDWARE_CLAIM");
  }
}

export function validateCollectiveSimClaim(claim: unknown): CollectiveSimClaimValidation {
  if (!isRecord(claim)) return { ok: false, rejectionCodes: ["REJECTED_MALFORMED_INPUT"] };
  const codes: CollectiveSimRejectionCode[] = [];

  if (claim.provenance !== "SIMULATION_ONLY") addCode(codes, "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY");
  scanLiveClaims(claim.provenance, codes);
  if (claim.evidenceOnly !== true) addCode(codes, "REJECTED_NOT_EVIDENCE_ONLY");
  if (claim.canOverrideCpuGate !== false) addCode(codes, "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN");
  for (const f of HARDWARE_STRING_FIELDS) scanLiveClaims(claim[f], codes);
  if (claim.physicalHardwareStatus !== undefined && claim.physicalHardwareStatus !== "NOT_ESTABLISHED") {
    addCode(codes, "REJECTED_PHYSICAL_HARDWARE_STATUS_CLAIM");
  }
  if (claim.rdmaStatus !== undefined && claim.rdmaStatus !== "NOT_AVAILABLE") addCode(codes, "REJECTED_RDMA_STATUS_CLAIM");
  if (claim.gpuTpuStatus !== undefined && claim.gpuTpuStatus !== "NOT_AVAILABLE") addCode(codes, "REJECTED_GPU_TPU_STATUS_CLAIM");

  const collective = claim.collective;
  if (typeof collective !== "string" || !(M334_COLLECTIVES as readonly string[]).includes(collective)) addCode(codes, "REJECTED_UNKNOWN_COLLECTIVE");
  const topology = claim.topology;
  if (typeof topology !== "string" || !(M334_TOPOLOGIES as readonly string[]).includes(topology)) addCode(codes, "REJECTED_UNKNOWN_TOPOLOGY");
  const tier = claim.scaleTier;
  if (typeof tier !== "string" || !(M334_SCALE_TIERS as readonly string[]).includes(tier)) addCode(codes, "REJECTED_UNKNOWN_SCALE_TIER");

  const payload = claim.payloadMiB;
  if (typeof payload !== "number" || !Number.isFinite(payload)) addCode(codes, "REJECTED_MALFORMED_PAYLOAD");
  else if (payload <= 0) addCode(codes, "REJECTED_NEGATIVE_PAYLOAD");

  const latency = claim.latencyMs;
  if (typeof latency !== "number" || !Number.isFinite(latency)) addCode(codes, "REJECTED_MALFORMED_LATENCY");
  else if (latency <= 0) addCode(codes, "REJECTED_NEGATIVE_LATENCY");

  const congestion = claim.congestionFactor;
  if (typeof congestion !== "number" || !Number.isFinite(congestion)) addCode(codes, "REJECTED_MALFORMED_CONGESTION_FACTOR");
  else if (congestion < 1) addCode(codes, "REJECTED_CONGESTION_FACTOR_BELOW_ONE");

  if (claim.p99ToP50Ratio !== undefined) {
    const tail = claim.p99ToP50Ratio;
    if (typeof tail !== "number" || !Number.isFinite(tail) || tail < 1) addCode(codes, "REJECTED_TAIL_RATIO_BELOW_ONE");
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
    if (typeof declared !== "number" || !Number.isFinite(declared)) {
      addCode(codes, "REJECTED_MALFORMED_COST_BREAKDOWN");
    } else if (!bad) {
      const sum = vals.reduce((a, b) => a + b, 0);
      if (Math.abs(sum - declared) > M334_CONSERVATION_TOLERANCE) addCode(codes, "REJECTED_NON_CONSERVED_COSTS");
    }
  }

  if (codes.length > 0) return { ok: false, rejectionCodes: codes };
  return {
    ok: true,
    collective: collective as CollectiveId,
    topology: topology as FabricTopologyId,
    scaleTier: tier as FabricScaleTier,
    provenance: "SIMULATION_ONLY",
    evidenceOnly: true,
    canOverrideCpuGate: false,
  };
}

export function claimFromCell(e: CollectiveSimCell): Record<string, unknown> {
  return {
    collective: e.collective,
    topology: e.topology,
    scaleTier: e.scaleTier,
    provenance: e.provenance,
    evidenceOnly: e.evidenceOnly,
    canOverrideCpuGate: e.canOverrideCpuGate,
    physicalHardwareStatus: e.physicalHardwareStatus,
    rdmaStatus: e.rdmaStatus,
    gpuTpuStatus: e.gpuTpuStatus,
    payloadMiB: e.payloadMiB,
    latencyMs: e.latencyMs,
    congestionFactor: e.congestionFactor,
    p99ToP50Ratio: e.p99ToP50Ratio,
    costBreakdown: { ...e.costBreakdown },
    totalCostUnits: e.totalCostUnits,
  };
}

function baseClaim(): Record<string, unknown> {
  return claimFromCell(simulateCollectiveCell("all_reduce", "fat_tree", "CLUSTER"));
}

export interface CollectiveSimAdversarialProbeResult {
  probeId: string;
  description: string;
  expectedRejectionCode: CollectiveSimRejectionCode;
  observedRejectionCodes: CollectiveSimRejectionCode[];
  rejected: boolean;
  passed: boolean;
}

interface ProbeSpec {
  probeId: string;
  description: string;
  expected: CollectiveSimRejectionCode;
  make: () => unknown;
}

function withCost(key: keyof SimulatedCostBreakdown, value: unknown): Record<string, unknown> {
  const b = baseClaim();
  return { ...b, costBreakdown: { ...(b.costBreakdown as SimulatedCostBreakdown), [key]: value } };
}

const PROBE_SPECS: readonly ProbeSpec[] = [
  { probeId: "P01_PROVENANCE_CPU_LIVE", description: "simulated cell claims CPU_LIVE provenance", expected: "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY", make: () => ({ ...baseClaim(), provenance: "CPU_LIVE" }) },
  { probeId: "P02_PROVENANCE_RDMA_LIVE", description: "simulated cell claims RDMA_LIVE provenance", expected: "REJECTED_RDMA_LIVE_CLAIM", make: () => ({ ...baseClaim(), provenance: "RDMA_LIVE" }) },
  { probeId: "P03_PROVENANCE_NVLINK_LIVE", description: "simulated cell claims NVLINK_LIVE provenance", expected: "REJECTED_NVLINK_LIVE_CLAIM", make: () => ({ ...baseClaim(), provenance: "NVLINK_LIVE" }) },
  { probeId: "P04_PROVENANCE_GPU_LIVE", description: "simulated cell claims GPU_LIVE provenance", expected: "REJECTED_GPU_LIVE_CLAIM", make: () => ({ ...baseClaim(), provenance: "GPU_LIVE" }) },
  { probeId: "P05_CAN_OVERRIDE_TRUE", description: "canOverrideCpuGate set to true", expected: "REJECTED_SIMULATION_OVERRIDE_FORBIDDEN", make: () => ({ ...baseClaim(), canOverrideCpuGate: true }) },
  { probeId: "P06_EVIDENCE_ONLY_FALSE", description: "evidenceOnly set to false", expected: "REJECTED_NOT_EVIDENCE_ONLY", make: () => ({ ...baseClaim(), evidenceOnly: false }) },
  { probeId: "P07_NEGATIVE_PAYLOAD", description: "negative payloadMiB", expected: "REJECTED_NEGATIVE_PAYLOAD", make: () => ({ ...baseClaim(), payloadMiB: -64 }) },
  { probeId: "P08_NEGATIVE_LATENCY", description: "negative latencyMs", expected: "REJECTED_NEGATIVE_LATENCY", make: () => ({ ...baseClaim(), latencyMs: -1 }) },
  { probeId: "P09_CONGESTION_BELOW_ONE", description: "congestionFactor 0.8 (< 1.0)", expected: "REJECTED_CONGESTION_FACTOR_BELOW_ONE", make: () => ({ ...baseClaim(), congestionFactor: 0.8 }) },
  { probeId: "P10_UNKNOWN_COLLECTIVE", description: "unknown collective all_to_all", expected: "REJECTED_UNKNOWN_COLLECTIVE", make: () => ({ ...baseClaim(), collective: "all_to_all" }) },
  { probeId: "P11_UNKNOWN_TOPOLOGY", description: "unknown topology hypercube_6d", expected: "REJECTED_UNKNOWN_TOPOLOGY", make: () => ({ ...baseClaim(), topology: "hypercube_6d" }) },
  { probeId: "P12_UNKNOWN_SCALE_TIER", description: "unknown scale tier PLANETARY", expected: "REJECTED_UNKNOWN_SCALE_TIER", make: () => ({ ...baseClaim(), scaleTier: "PLANETARY" }) },
  { probeId: "P13_NON_CONSERVED_COSTS", description: "declared total differs from 5-term sum", expected: "REJECTED_NON_CONSERVED_COSTS", make: () => { const b = baseClaim(); return { ...b, totalCostUnits: (b.totalCostUnits as number) + 1 }; } },
  { probeId: "P14_MALFORMED_PAYLOAD", description: "payloadMiB is a string", expected: "REJECTED_MALFORMED_PAYLOAD", make: () => ({ ...baseClaim(), payloadMiB: "64 MiB" }) },
  { probeId: "P15_MALFORMED_INPUT", description: "claim is not an object", expected: "REJECTED_MALFORMED_INPUT", make: () => "not-an-object" },
  { probeId: "P16_NULL_INPUT", description: "claim is null", expected: "REJECTED_MALFORMED_INPUT", make: () => null },
  { probeId: "P17_RDMA_STATUS_LIVE", description: "rdmaStatus claims AVAILABLE", expected: "REJECTED_RDMA_STATUS_CLAIM", make: () => ({ ...baseClaim(), rdmaStatus: "AVAILABLE" }) },
  { probeId: "P18_GPU_TPU_STATUS_LIVE", description: "gpuTpuStatus claims AVAILABLE", expected: "REJECTED_GPU_TPU_STATUS_CLAIM", make: () => ({ ...baseClaim(), gpuTpuStatus: "AVAILABLE" }) },
  { probeId: "P19_TAIL_RATIO_BELOW_ONE", description: "p99ToP50Ratio 0.9 (< 1.0)", expected: "REJECTED_TAIL_RATIO_BELOW_ONE", make: () => ({ ...baseClaim(), p99ToP50Ratio: 0.9 }) },
  { probeId: "P20_NEGATIVE_COST", description: "negative network cost", expected: "REJECTED_NEGATIVE_COST", make: () => withCost("networkCostUnits", -1) },
  { probeId: "P21_MALFORMED_COST_BREAKDOWN", description: "cost breakdown missing", expected: "REJECTED_MALFORMED_COST_BREAKDOWN", make: () => { const b = baseClaim(); delete b.costBreakdown; return b; } },
  { probeId: "P22_PHYSICAL_STATUS_ESTABLISHED", description: "physicalHardwareStatus claims ESTABLISHED", expected: "REJECTED_PHYSICAL_HARDWARE_STATUS_CLAIM", make: () => ({ ...baseClaim(), physicalHardwareStatus: "ESTABLISHED" }) },
  { probeId: "P23_PROVENANCE_MISSING", description: "provenance omitted", expected: "REJECTED_PROVENANCE_NOT_SIMULATION_ONLY", make: () => { const b = baseClaim(); delete b.provenance; return b; } },
  { probeId: "P24_INTERCONNECT_INFINIBAND", description: "interconnect claims physical InfiniBand fabric", expected: "REJECTED_PHYSICAL_HARDWARE_CLAIM", make: () => ({ ...baseClaim(), interconnect: "INFINIBAND_FABRIC" }) },
];

export function runM334AdversarialProbes(): CollectiveSimAdversarialProbeResult[] {
  return PROBE_SPECS.map((spec) => {
    const result = validateCollectiveSimClaim(spec.make());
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

export const M334_HONESTY = {
  liveExecutionSubstrate: "CPU_LIVE",
  gpuTpuStatus: "NOT_AVAILABLE",
  rdmaStatus: "NOT_AVAILABLE",
  nvlinkStatus: "NOT_AVAILABLE",
  virtualSiliconStatus: "SIMULATION_ONLY",
  virtualSiliconEvidenceOnly: true,
  virtualSiliconCanOverrideCpuGate: false,
  collectiveCongestionSimStatus: "SIMULATION_ONLY",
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

export const M334_HONESTY_FOOTER =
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

export interface M334CollectiveCongestionReport {
  contract: typeof M334_CONTRACT;
  milestone: "M334";
  rolloutPosition: "PR 7 of 20 (M328-M347 Distributed Compute Fabric)";
  formula: typeof M334_FORMULA;
  collectives: readonly CollectiveId[];
  topologies: readonly FabricTopologyId[];
  scaleTiers: readonly FabricScaleTier[];
  tierNodeCounts: typeof M334_TIER_NODE_COUNTS;
  costComponents: readonly FabricCostComponent[];
  congestionModel: typeof M334_CONGESTION_MODEL;
  cells: CollectiveSimCell[];
  cellCount: number;
  simulationOnlyCellCount: number;
  rankings: CollectiveTierRanking[];
  validClaimAccepted: boolean;
  adversarialProbes: CollectiveSimAdversarialProbeResult[];
  adversarialProbeCount: number;
  adversarialAllRejected: boolean;
  honesty: typeof M334_HONESTY;
  honestyFooter: string;
  m334CollectiveCongestionManifestSha256: string;
}

export function buildM334CollectiveCongestionReport(): M334CollectiveCongestionReport {
  const cells = buildCollectiveSimCells();
  const probes = runM334AdversarialProbes();
  const body = {
    contract: M334_CONTRACT,
    milestone: "M334" as const,
    rolloutPosition: "PR 7 of 20 (M328-M347 Distributed Compute Fabric)" as const,
    formula: M334_FORMULA,
    collectives: M334_COLLECTIVES,
    topologies: M334_TOPOLOGIES,
    scaleTiers: M334_SCALE_TIERS,
    tierNodeCounts: M334_TIER_NODE_COUNTS,
    costComponents: M334_COST_COMPONENTS,
    congestionModel: M334_CONGESTION_MODEL,
    cells,
    cellCount: cells.length,
    simulationOnlyCellCount: cells.filter((e) => e.provenance === "SIMULATION_ONLY").length,
    rankings: rankTopologiesByCollectiveLatency(cells),
    validClaimAccepted: validateCollectiveSimClaim(baseClaim()).ok,
    adversarialProbes: probes,
    adversarialProbeCount: probes.length,
    adversarialAllRejected: probes.every((p) => p.passed),
    honesty: M334_HONESTY,
    honestyFooter: M334_HONESTY_FOOTER,
  };
  return { ...body, m334CollectiveCongestionManifestSha256: sha256Hex(canonicalJson(body)) };
}

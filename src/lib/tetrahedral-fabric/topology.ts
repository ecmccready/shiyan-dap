/**
 * aethel.tetra-fabric/1 — Replicated tetrahedral virtual-chip topologies and interconnect model.
 *
 * Pure TypeScript, zero Node-only imports, zero DB writes, zero API routes.
 * Defines composable recursive cluster hierarchies for 1, 2, 4, and 8 virtual chips:
 *   1 chip  -> single cell (cell_1)
 *   2 chips -> connected pair (pair_2)
 *   4 chips -> complete K4 tetrahedron (tetrahedron_4, 6 links, diameter 1)
 *   8 chips -> dual-tetrahedron octad (dual_tetrahedron_octad_8, 16 links, diameter 2)
 *
 * SOFTWARE_EXECUTABLE_MULTI_CHIP_FABRIC is strictly distinct from physically validated silicon;
 * physical chip remains NOT_ESTABLISHED and physical board remains "needs real board".
 */
import { hashOf } from "../aethel-v1/sha256";

export const TETRA_FABRIC_CONTRACT_VERSION = "aethel.tetra-fabric/1" as const;
export const TETRA_FABRIC_COMPONENT_STATUS = "SOFTWARE_EXECUTABLE_MULTI_CHIP_FABRIC" as const;
export const TETRA_FABRIC_PHYSICAL_STATUS = "NOT_ESTABLISHED" as const;
export const TETRA_FABRIC_PHYSICAL_BOARD_NOTE = "needs real board" as const;
export const TETRA_FABRIC_BOUNDARY_STATEMENT =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export type ChipCount = 1 | 2 | 4 | 8;

export const SUPPORTED_CHIP_COUNTS: readonly ChipCount[] = Object.freeze([1, 2, 4, 8]);

export type ClusterHierarchyKind =
  | "cell_1"
  | "pair_2"
  | "tetrahedron_4"
  | "dual_tetrahedron_octad_8";

export interface InterconnectLink {
  readonly from: number;
  readonly to: number;
  readonly kind: "intra_pair" | "intra_tetrahedron" | "inter_tetrahedron_bridge";
}

export interface RecursiveClusterNode {
  readonly clusterId: string;
  readonly kind: ClusterHierarchyKind;
  readonly depth: number;
  readonly chipIds: readonly number[];
  readonly children: readonly RecursiveClusterNode[];
}

export interface InterconnectCostModel {
  readonly dispatchBaseCyclesPerFrame: number;
  readonly dispatchCyclesPerBeat: number;
  readonly haloBaseCyclesPerMessage: number;
  readonly haloCyclesPerHop: number;
  readonly barrierBaseCyclesPerFrame: number;
  readonly barrierCyclesPerChip: number;
  readonly recoveryReassignCycles: number;
  readonly bytesPerDispatchBeat: number;
  readonly bytesPerHaloMessage: number;
  readonly bytesPerAggregationDecision: number;
  readonly bytesPerBarrierControl: number;
}

export interface TetrahedralTopology {
  readonly chipCount: ChipCount;
  readonly hierarchyKind: ClusterHierarchyKind;
  readonly label: string;
  readonly links: readonly InterconnectLink[];
  readonly hopDistanceMatrix: readonly (readonly number[])[];
  readonly diameterHops: number;
  readonly averageDegree: number;
  readonly hierarchy: RecursiveClusterNode;
  readonly costModel: InterconnectCostModel;
  readonly topologySha256: string;
}

export const DEFAULT_INTERCONNECT_COST_MODEL: InterconnectCostModel = Object.freeze({
  dispatchBaseCyclesPerFrame: 4,
  dispatchCyclesPerBeat: 2,
  haloBaseCyclesPerMessage: 6,
  haloCyclesPerHop: 4,
  barrierBaseCyclesPerFrame: 8,
  barrierCyclesPerChip: 2,
  recoveryReassignCycles: 24,
  bytesPerDispatchBeat: 16,
  bytesPerHaloMessage: 12,
  bytesPerAggregationDecision: 8,
  bytesPerBarrierControl: 16,
});

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

export function isSupportedChipCount(value: number): value is ChipCount {
  return value === 1 || value === 2 || value === 4 || value === 8;
}

function buildHierarchy(chipIds: readonly number[], depth: number, prefix: string): RecursiveClusterNode {
  const n = chipIds.length;
  if (n === 1) {
    return {
      clusterId: `${prefix}-cell-${chipIds[0]}`,
      kind: "cell_1",
      depth,
      chipIds: [...chipIds],
      children: [],
    };
  }
  if (n === 2) {
    return {
      clusterId: `${prefix}-pair-${chipIds[0]}_${chipIds[1]}`,
      kind: "pair_2",
      depth,
      chipIds: [...chipIds],
      children: [
        buildHierarchy([chipIds[0]], depth + 1, `${prefix}.L`),
        buildHierarchy([chipIds[1]], depth + 1, `${prefix}.R`),
      ],
    };
  }
  if (n === 4) {
    return {
      clusterId: `${prefix}-tetra-${chipIds[0]}_${chipIds[3]}`,
      kind: "tetrahedron_4",
      depth,
      chipIds: [...chipIds],
      children: [
        buildHierarchy(chipIds.slice(0, 2), depth + 1, `${prefix}.A`),
        buildHierarchy(chipIds.slice(2, 4), depth + 1, `${prefix}.B`),
      ],
    };
  }
  return {
    clusterId: `${prefix}-octad-${chipIds[0]}_${chipIds[n - 1]}`,
    kind: "dual_tetrahedron_octad_8",
    depth,
    chipIds: [...chipIds],
    children: [
      buildHierarchy(chipIds.slice(0, 4), depth + 1, `${prefix}.T0`),
      buildHierarchy(chipIds.slice(4, 8), depth + 1, `${prefix}.T1`),
    ],
  };
}

function buildLinks(chipCount: ChipCount): InterconnectLink[] {
  if (chipCount === 1) return [];
  if (chipCount === 2) {
    return [{ from: 0, to: 1, kind: "intra_pair" }];
  }
  if (chipCount === 4) {
    const links: InterconnectLink[] = [];
    for (let i = 0; i < 4; i += 1) {
      for (let j = i + 1; j < 4; j += 1) {
        links.push({ from: i, to: j, kind: "intra_tetrahedron" });
      }
    }
    return links;
  }
  const links: InterconnectLink[] = [];
  // Tetrahedron 0: {0, 1, 2, 3}
  for (let i = 0; i < 4; i += 1) {
    for (let j = i + 1; j < 4; j += 1) {
      links.push({ from: i, to: j, kind: "intra_tetrahedron" });
    }
  }
  // Tetrahedron 1: {4, 5, 6, 7}
  for (let i = 4; i < 8; i += 1) {
    for (let j = i + 1; j < 8; j += 1) {
      links.push({ from: i, to: j, kind: "intra_tetrahedron" });
    }
  }
  // 4 inter-tetrahedron bridges: (0,4), (1,5), (2,6), (3,7)
  for (let i = 0; i < 4; i += 1) {
    links.push({ from: i, to: i + 4, kind: "inter_tetrahedron_bridge" });
  }
  return links;
}

function computeHopMatrix(chipCount: number, links: readonly InterconnectLink[]): number[][] {
  const INF = 999999;
  const dist: number[][] = Array.from({ length: chipCount }, (_, i) =>
    Array.from({ length: chipCount }, (_, j) => (i === j ? 0 : INF))
  );
  for (const link of links) {
    dist[link.from][link.to] = 1;
    dist[link.to][link.from] = 1;
  }
  for (let k = 0; k < chipCount; k += 1) {
    for (let i = 0; i < chipCount; i += 1) {
      for (let j = 0; j < chipCount; j += 1) {
        if (dist[i][k] + dist[k][j] < dist[i][j]) {
          dist[i][j] = dist[i][k] + dist[k][j];
        }
      }
    }
  }
  return dist;
}

const TOPOLOGY_LABELS: Record<ChipCount, { kind: ClusterHierarchyKind; label: string }> = {
  1: { kind: "cell_1", label: "1-Chip Single Cell (Reference Baseline)" },
  2: { kind: "pair_2", label: "2-Chip Connected Pair (1 Link, Diameter 1)" },
  4: { kind: "tetrahedron_4", label: "4-Chip K4 Tetrahedron (6 Links, Diameter 1)" },
  8: { kind: "dual_tetrahedron_octad_8", label: "8-Chip Dual-Tetrahedron Octad (16 Links, Diameter 2)" },
};

export function getTetrahedralTopology(
  chipCount: ChipCount,
  costModel: InterconnectCostModel = DEFAULT_INTERCONNECT_COST_MODEL
): TetrahedralTopology {
  const meta = TOPOLOGY_LABELS[chipCount];
  const links = buildLinks(chipCount);
  const hopDistanceMatrix = computeHopMatrix(chipCount, links);
  let diameterHops = 0;
  for (let i = 0; i < chipCount; i += 1) {
    for (let j = 0; j < chipCount; j += 1) {
      if (hopDistanceMatrix[i][j] > diameterHops) {
        diameterHops = hopDistanceMatrix[i][j];
      }
    }
  }
  const averageDegree = chipCount === 0 ? 0 : (2 * links.length) / chipCount;
  const chipIds = Array.from({ length: chipCount }, (_, idx) => idx);
  const hierarchy = buildHierarchy(chipIds, 0, "root");
  const core = {
    chipCount,
    hierarchyKind: meta.kind,
    label: meta.label,
    links,
    hopDistanceMatrix,
    diameterHops,
    averageDegree,
    hierarchy,
    costModel,
  };
  const topologySha256 = hashOf(core);
  return deepFreeze({
    ...core,
    topologySha256,
  });
}

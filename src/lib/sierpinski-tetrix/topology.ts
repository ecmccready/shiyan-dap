/**
 * aethel.tetrix-fabric/1 — Recursive Sierpinski tetrix virtual-chip topologies.
 *
 * Recursive subdivision rule: at depth d every tetrahedron is replaced by 4 self-similar
 * sub-tetrahedra indexed by a base-4 vertex address (v_1, ..., v_d) in {0,1,2,3}^d, and the
 * central octahedral cavity is removed at each subdivision level. Depth d therefore holds
 * N = 4^d compute chips (d = 0,1,2,3 -> 1, 4, 16, 64).
 *
 * Two explicit interconnect architectures per depth:
 *   vertex_bridged — pure Sierpinski tetrix: base K4 tetrahedra joined recursively ONLY by
 *     corner-vertex bridge links (a,b,b,...)—(b,a,a,...) between sibling sub-tetrahedra.
 *   cavity_hubbed — same vertex_bridged links plus one coordination/reduction router hub in
 *     every removed octahedral cavity ((4^d - 1)/3 hubs), each hub wired to its 4 children.
 *
 * Pure TypeScript, zero Node-only imports, zero DB writes, zero API routes.
 * Virtual Silicon SIMULATION_ONLY; physical chip NOT_ESTABLISHED; physical board "needs real board".
 */
import { hashOf } from "../aethel-v1/sha256";
import { deepFreeze } from "../tetrahedral-fabric";

export const TETRIX_FABRIC_CONTRACT_VERSION = "aethel.tetrix-fabric/1" as const;
export const TETRIX_FABRIC_COMPONENT_STATUS = "SOFTWARE_EXECUTABLE_RECURSIVE_TETRIX_FABRIC" as const;
export const TETRIX_FABRIC_PHYSICAL_STATUS = "NOT_ESTABLISHED" as const;
export const TETRIX_FABRIC_PHYSICAL_BOARD_NOTE = "needs real board" as const;
export const TETRIX_FABRIC_BOUNDARY_STATEMENT =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export type TetrixDepth = 0 | 1 | 2 | 3;
export const TETRIX_DEPTHS: readonly TetrixDepth[] = Object.freeze([0, 1, 2, 3]);

export type TetrixArchitecture = "vertex_bridged" | "cavity_hubbed";
export const TETRIX_ARCHITECTURES: readonly TetrixArchitecture[] = Object.freeze([
  "vertex_bridged",
  "cavity_hubbed",
]);

export type TetrixLinkKind =
  | "intra_tetrahedron"
  | "corner_vertex_bridge"
  | "hub_to_chip"
  | "hub_to_child_hub";

export interface TetrixLink {
  readonly from: number;
  readonly to: number;
  readonly kind: TetrixLinkKind;
  /** Subdivision level (1..d) of the sub-tetrahedron / cavity this link belongs to. */
  readonly level: number;
}

export interface TetrixHub {
  readonly hubId: number;
  readonly nodeId: number;
  readonly cavityAddress: readonly number[];
  readonly level: number;
  readonly childNodeIds: readonly number[];
}

export interface TetrixCostModel {
  readonly dispatchBaseCyclesPerFrame: number;
  readonly dispatchCyclesPerHop: number;
  readonly reduceBaseCyclesPerFrame: number;
  readonly reduceCyclesPerHop: number;
  readonly haloBaseCyclesPerMessage: number;
  readonly haloCyclesPerHop: number;
  /** Extra cycles per halo message for every message beyond the first sharing one link in one frame. */
  readonly contentionCyclesPerQueuedMessage: number;
  /** Per frame, per hub: router activation. */
  readonly hubActivationCyclesPerFrame: number;
  /** Per message forwarded/combined by a hub. */
  readonly hubCyclesPerRoutedMessage: number;
  readonly recoveryReassignCycles: number;
  readonly hubFallbackRerouteCycles: number;
  readonly bytesPerDispatchBeat: number;
  readonly bytesPerHaloMessage: number;
  readonly bytesPerReductionDecision: number;
}

export const DEFAULT_TETRIX_COST_MODEL: TetrixCostModel = Object.freeze({
  dispatchBaseCyclesPerFrame: 4,
  dispatchCyclesPerHop: 2,
  reduceBaseCyclesPerFrame: 4,
  reduceCyclesPerHop: 2,
  haloBaseCyclesPerMessage: 6,
  haloCyclesPerHop: 4,
  contentionCyclesPerQueuedMessage: 2,
  hubActivationCyclesPerFrame: 2,
  hubCyclesPerRoutedMessage: 1,
  recoveryReassignCycles: 24,
  hubFallbackRerouteCycles: 12,
  bytesPerDispatchBeat: 16,
  bytesPerHaloMessage: 12,
  bytesPerReductionDecision: 8,
});

export interface TetrixTopologyProperties {
  readonly chipCount: number;
  readonly hubCount: number;
  readonly nodeCount: number;
  readonly linkCount: number;
  readonly intraTetrahedronLinks: number;
  readonly cornerBridgeLinks: number;
  readonly hubLinks: number;
  readonly maxChipDegree: number;
  readonly averageChipDegree: number;
  readonly maxNodeDegree: number;
  readonly diameterHops: number;
  readonly averageHopDistance: number;
  readonly bisectionCutWidth: number;
  readonly reductionDepthHops: number;
}

export interface TetrixTopology {
  readonly architecture: TetrixArchitecture;
  readonly depth: TetrixDepth;
  readonly label: string;
  readonly chipAddresses: readonly (readonly number[])[];
  readonly hubs: readonly TetrixHub[];
  readonly links: readonly TetrixLink[];
  /** All-pairs shortest hops over all nodes (chips first, then hubs). */
  readonly hopDistanceMatrix: readonly (readonly number[])[];
  readonly properties: TetrixTopologyProperties;
  readonly costModel: TetrixCostModel;
  readonly topologySha256: string;
}

export function isTetrixDepth(value: number): value is TetrixDepth {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

export function tetrixChipCount(depth: TetrixDepth): number {
  return 4 ** depth;
}

export function tetrixHubCount(depth: TetrixDepth): number {
  return (4 ** depth - 1) / 3;
}

export function addressOfChip(chipId: number, depth: number): number[] {
  const addr: number[] = [];
  let rest = chipId;
  for (let i = depth - 1; i >= 0; i -= 1) {
    const place = 4 ** i;
    addr.push(Math.floor(rest / place));
    rest = rest % place;
  }
  return addr;
}

export function chipOfAddress(addr: readonly number[]): number {
  let id = 0;
  for (const v of addr) id = id * 4 + v;
  return id;
}

function addressKey(addr: readonly number[]): string {
  return addr.join("");
}

/** All base-4 addresses of a given length, lexicographic (= chip id) order. */
function allAddresses(length: number): number[][] {
  const out: number[][] = [];
  const total = 4 ** length;
  for (let i = 0; i < total; i += 1) out.push(addressOfChip(i, length));
  return out;
}

function buildVertexBridgedLinks(depth: number): TetrixLink[] {
  const links: TetrixLink[] = [];
  const seen = new Set<string>();
  const add = (x: number, y: number, kind: TetrixLinkKind, level: number): void => {
    const from = Math.min(x, y);
    const to = Math.max(x, y);
    const key = `${from}-${to}`;
    if (from === to || seen.has(key)) return;
    seen.add(key);
    links.push({ from, to, kind, level });
  };
  // For every subdivision level L (1..d) and every prefix p of length L-1:
  //  - the 4 children p+a are joined as a K4 base tetrahedron when L = d,
  //  - for every level m below, corner (a, b^m) of child a bridges to corner (b, a^m) of child b.
  for (let level = 1; level <= depth; level += 1) {
    for (const prefix of allAddresses(level - 1)) {
      if (level === depth) {
        for (let a = 0; a < 4; a += 1) {
          for (let b = a + 1; b < 4; b += 1) {
            add(chipOfAddress([...prefix, a]), chipOfAddress([...prefix, b]), "intra_tetrahedron", level);
          }
        }
      }
      const below = depth - level;
      for (let m = 1; m <= below; m += 1) {
          for (let a = 0; a < 4; a += 1) {
          for (let b = a + 1; b < 4; b += 1) {
            // Extreme corner of child a facing child b: address (prefix, a, b, b, ..., b).
            const extremeA = [...prefix, a, ...Array.from({ length: m }, () => b)];
            const extremeB = [...prefix, b, ...Array.from({ length: m }, () => a)];
            add(chipOfAddress(extremeA), chipOfAddress(extremeB), "corner_vertex_bridge", level);
          }
        }
      }
    }
  }
  links.sort((x, y) => (x.from !== y.from ? x.from - y.from : x.to - y.to));
  return links;
}

function floydWarshall(nodeCount: number, links: readonly TetrixLink[]): number[][] {
  const INF = 1_000_000;
  const dist: number[][] = Array.from({ length: nodeCount }, (_, i) =>
    Array.from({ length: nodeCount }, (_, j) => (i === j ? 0 : INF))
  );
  for (const l of links) {
    dist[l.from][l.to] = 1;
    dist[l.to][l.from] = 1;
  }
  for (let k = 0; k < nodeCount; k += 1) {
    for (let i = 0; i < nodeCount; i += 1) {
      for (let j = 0; j < nodeCount; j += 1) {
        if (dist[i][k] + dist[k][j] < dist[i][j]) dist[i][j] = dist[i][k] + dist[k][j];
      }
    }
  }
  return dist;
}

/** Canonical bisection: side 0 = chips whose first address digit is 0 or 1 (plus hubs in those subtrees). */
function canonicalSide(firstDigit: number): 0 | 1 {
  return firstDigit === 0 || firstDigit === 1 ? 0 : 1;
}

export function getTetrixTopology(
  architecture: TetrixArchitecture,
  depth: TetrixDepth,
  costModel: TetrixCostModel = DEFAULT_TETRIX_COST_MODEL
): TetrixTopology {
  const chipCount = tetrixChipCount(depth);
  const chipAddresses = allAddresses(depth);
  const links = buildVertexBridgedLinks(depth);
  const hubs: TetrixHub[] = [];

  if (architecture === "cavity_hubbed" && depth >= 1) {
    let hubId = 0;
    const hubNodeByCavity = new Map<string, number>();
    // Create hubs for cavities of prefixes length 0..depth-1 (level = length + 1).
    for (let len = 0; len <= depth - 1; len += 1) {
      for (const prefix of allAddresses(len)) {
        hubNodeByCavity.set(addressKey(prefix), chipCount + hubId);
        hubs.push({
          hubId,
          nodeId: chipCount + hubId,
          cavityAddress: prefix,
          level: len + 1,
          childNodeIds: [],
        });
        hubId += 1;
      }
    }
    for (const hub of hubs) {
      const prefix = hub.cavityAddress;
      const children: number[] = [];
      for (let v = 0; v < 4; v += 1) {
        const childAddr = [...prefix, v];
        if (prefix.length === depth - 1) {
          const chip = chipOfAddress(childAddr);
          children.push(chip);
          links.push({ from: hub.nodeId, to: chip, kind: "hub_to_chip", level: hub.level });
        } else {
          const childHub = hubNodeByCavity.get(addressKey(childAddr));
          if (childHub === undefined) throw new Error("missing_child_hub");
          children.push(childHub);
          links.push({ from: hub.nodeId, to: childHub, kind: "hub_to_child_hub", level: hub.level });
        }
      }
      hubs[hub.hubId] = { ...hub, childNodeIds: children };
    }
  }

  const nodeCount = chipCount + hubs.length;
  const hopDistanceMatrix = floydWarshall(nodeCount, links);

  const degree = new Array<number>(nodeCount).fill(0);
  for (const l of links) {
    degree[l.from] += 1;
    degree[l.to] += 1;
  }
  let maxChipDegree = 0;
  let sumChipDegree = 0;
  for (let c = 0; c < chipCount; c += 1) {
    maxChipDegree = Math.max(maxChipDegree, degree[c]);
    sumChipDegree += degree[c];
  }
  const maxNodeDegree = degree.reduce((m, x) => Math.max(m, x), 0);

  let diameterHops = 0;
  let hopSum = 0;
  let hopPairs = 0;
  for (let i = 0; i < chipCount; i += 1) {
    for (let j = i + 1; j < chipCount; j += 1) {
      const h = hopDistanceMatrix[i][j];
      diameterHops = Math.max(diameterHops, h);
      hopSum += h;
      hopPairs += 1;
    }
  }

  // Canonical bisection cut: hubs are assigned to the side of their subtree; the root hub
  // (no first digit) is placed on the side that minimizes the crossing count.
  const sideOfNode = (node: number, rootSide: 0 | 1): 0 | 1 => {
    if (node < chipCount) return depth === 0 ? 0 : canonicalSide(chipAddresses[node][0]);
    const hub = hubs[node - chipCount];
    if (hub.cavityAddress.length === 0) return rootSide;
    return canonicalSide(hub.cavityAddress[0]);
  };
  const cutFor = (rootSide: 0 | 1): number =>
    chipCount <= 1 ? 0 : links.filter((l) => sideOfNode(l.from, rootSide) !== sideOfNode(l.to, rootSide)).length;
  const bisectionCutWidth = Math.min(cutFor(0), cutFor(1));

  let reductionDepthHops = 0;
  if (chipCount > 1) {
    if (architecture === "cavity_hubbed") {
      const rootHub = hubs[0];
      for (let c = 0; c < chipCount; c += 1) {
        reductionDepthHops = Math.max(reductionDepthHops, hopDistanceMatrix[rootHub.nodeId][c]);
      }
    } else {
      for (let c = 0; c < chipCount; c += 1) {
        reductionDepthHops = Math.max(reductionDepthHops, hopDistanceMatrix[0][c]);
      }
    }
  }

  const properties: TetrixTopologyProperties = {
    chipCount,
    hubCount: hubs.length,
    nodeCount,
    linkCount: links.length,
    intraTetrahedronLinks: links.filter((l) => l.kind === "intra_tetrahedron").length,
    cornerBridgeLinks: links.filter((l) => l.kind === "corner_vertex_bridge").length,
    hubLinks: links.filter((l) => l.kind === "hub_to_chip" || l.kind === "hub_to_child_hub").length,
    maxChipDegree,
    averageChipDegree: Number(((sumChipDegree / chipCount)).toFixed(4)),
    maxNodeDegree,
    diameterHops,
    averageHopDistance: hopPairs > 0 ? Number((hopSum / hopPairs).toFixed(4)) : 0,
    bisectionCutWidth,
    reductionDepthHops,
  };

  const label =
    architecture === "vertex_bridged"
      ? `Pure vertex-bridged Sierpinski tetrix d=${depth} (${chipCount} chips)`
      : `Cavity-hubbed Sierpinski tetrix d=${depth} (${chipCount} chips + ${hubs.length} cavity hubs)`;

  const core = {
    architecture,
    depth,
    label,
    chipAddresses,
    hubs,
    links,
    hopDistanceMatrix,
    properties,
    costModel,
  };
  return deepFreeze({ ...core, topologySha256: hashOf(core) });
}

export { deepFreeze };

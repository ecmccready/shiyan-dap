/**
 * Level 3 recursive tetrahedral assembly.
 * One TetrahedralLevel3Cluster is F of four Level 2 TetrahedralCluster nodes:
 * C_{n+1} = F(C_n, C_n, C_n, C_n). Each child cluster holds four TetrahedralCell
 * nodes. The outer cluster and each child use the same normalized directions
 * v1, v2, v3, and v4. Messages between clusters move along those edges and
 * stop in the child cluster inbox. They are not forwarded to grandchild cells.
 * Read-only with respect to the Level 4 plant.
 */
import { TetrahedralCell } from "./cell";
import { TetrahedralCluster, type Slot } from "./cluster";
import { NORMALIZED, PAIR_DOT_TARGET, TOLERANCE, VECTOR_IDS, type Vec3, type VectorId } from "./geometry";

export const LEVEL3_RECURSIVE_RULE = "C_{n+1} = F(C_n, C_n, C_n, C_n)";

export const LEVEL3_CELL_SPECS = [
  { slot: 0, id: "A", vector: "v1" },
  { slot: 1, id: "B", vector: "v2" },
  { slot: 2, id: "C", vector: "v3" },
  { slot: 3, id: "D", vector: "v4" },
] as const satisfies readonly { slot: Slot; id: string; vector: VectorId }[];

export const LEVEL3_CLUSTER_SPECS = [
  { slot: 0, id: "W", vector: "v1" },
  { slot: 1, id: "X", vector: "v2" },
  { slot: 2, id: "Y", vector: "v3" },
  { slot: 3, id: "Z", vector: "v4" },
] as const satisfies readonly { slot: Slot; id: string; vector: VectorId }[];

const SLOTS: readonly Slot[] = [0, 1, 2, 3];

export type Level3Assignment = {
  readonly index: number;
  readonly cluster: (typeof LEVEL3_CLUSTER_SPECS)[number]["id"];
  readonly cluster_slot: Slot;
  readonly cluster_vector: VectorId;
  readonly cell: (typeof LEVEL3_CELL_SPECS)[number]["id"];
  readonly cell_slot: Slot;
  readonly cell_vector: VectorId;
  readonly cell_id: string;
  readonly local: number;
};

/**
 * Task index i goes to Level 2 cluster i modulo 4.
 * Inside that cluster the arrival order k = floor(i / 4) goes to cell k modulo 4.
 * Twenty tasks therefore put five tasks on every cluster.
 * Cell A of every cluster receives local arrivals 0 and 4, so it holds two tasks.
 * Cells B, C, and D hold one task. Four cells hold two tasks and twelve hold one.
 */
export function level3Assignment(index: number): Level3Assignment {
  if (!Number.isInteger(index) || index < 0) throw new Error("task index must be a non-negative integer");
  const clusterSlot = (index % 4) as Slot;
  const local = Math.floor(index / 4);
  const cellSlot = (local % 4) as Slot;
  const cluster = LEVEL3_CLUSTER_SPECS[clusterSlot]!;
  const cell = LEVEL3_CELL_SPECS[cellSlot]!;
  return {
    index,
    cluster: cluster.id,
    cluster_slot: clusterSlot,
    cluster_vector: cluster.vector,
    cell: cell.id,
    cell_slot: cellSlot,
    cell_vector: cell.vector,
    cell_id: `${cluster.id}-${cell.id}`,
    local,
  };
}

export const LEVEL3_PARTITION_RULE =
  "Tasks stay in the committed v0.3 cell order. Task index i is assigned to Level 2 cluster i modulo 4, so each of the four clusters receives 5 tasks. Inside a cluster, arrival k = floor(i / 4) is assigned to cell k modulo 4. Cell A receives arrivals 0 and 4 (2 tasks). Cells B, C, and D receive 1 task each. Across 16 cells, 4 cells hold 2 tasks and 12 cells hold 1 task. The assignment is a software partition. It is not a hardware placement.";

type CellQuad = readonly [TetrahedralCell, TetrahedralCell, TetrahedralCell, TetrahedralCell];
type ClusterQuad = readonly [TetrahedralCluster, TetrahedralCluster, TetrahedralCluster, TetrahedralCluster];

export class TetrahedralLevel3Cluster {
  readonly kind = "level3" as const;
  readonly rule = LEVEL3_RECURSIVE_RULE;
  readonly cells: readonly CellQuad[];
  readonly clusters: ClusterQuad;
  readonly outer: TetrahedralCluster;

  constructor() {
    const cells = LEVEL3_CLUSTER_SPECS.map((cluster) => {
      const row = LEVEL3_CELL_SPECS.map((cell) => new TetrahedralCell(`${cluster.id}-${cell.id}`));
      return [row[0]!, row[1]!, row[2]!, row[3]!] as const;
    });
    if (cells.length !== 4) throw new Error("Level 3 holds 4 Level 2 clusters");
    this.cells = cells;
    const clusters = cells.map((row) => new TetrahedralCluster(row));
    this.clusters = [clusters[0]!, clusters[1]!, clusters[2]!, clusters[3]!];
    this.outer = new TetrahedralCluster(this.clusters);
  }

  cellAt(cluster: Slot, cell: Slot): TetrahedralCell {
    return this.cells[cluster]![cell]!;
  }
}

export type Level3AssemblyReport = {
  readonly rule: string;
  readonly clusters: number;
  readonly cells: number;
  readonly outer_positions_match: boolean;
  readonly inner_positions_match: boolean;
  readonly undirected_edges: number;
  readonly directed_edges: number;
  readonly edge_dots_within_tolerance: boolean;
  readonly nested_inbox: boolean;
  readonly grandchildren_quiet: boolean;
  readonly pass: boolean;
};

function near(value: number, target: number): boolean {
  return Math.abs(value - target) <= TOLERANCE;
}

function sameVec(at: Vec3, expected: Vec3): boolean {
  return at[0] === expected[0] && at[1] === expected[1] && at[2] === expected[2];
}

export function verifyLevel3Assembly(): Level3AssemblyReport {
  const level3 = new TetrahedralLevel3Cluster();
  const outerMatch = SLOTS.every((slot) => sameVec(level3.outer.positions[slot], NORMALIZED[VECTOR_IDS[slot]!]));
  const innerMatch = level3.clusters.every((cluster) =>
    SLOTS.every((slot) => sameVec(cluster.positions[slot], NORMALIZED[VECTOR_IDS[slot]!])),
  );
  let directed = 0;
  let dotsOk = true;
  for (const from of SLOTS) {
    for (const to of SLOTS) {
      if (from === to) continue;
      const message = level3.outer.route(from, to, `edge-${from}-${to}`);
      directed += 1;
      if (!near(message.edge_dot, PAIR_DOT_TARGET)) dotsOk = false;
    }
  }
  const nestedInbox = level3.clusters.every((cluster) => cluster.inbox.length === 3);
  const grandchildrenQuiet = level3.cells.every((row) => row.every((cell) => cell.inbox.length === 0));
  const names = new Set(level3.cells.flatMap((row) => row.map((cell) => cell.id)));
  const pass = level3.clusters.length === 4
    && names.size === 16
    && outerMatch
    && innerMatch
    && directed === 12
    && dotsOk
    && nestedInbox
    && grandchildrenQuiet;
  return {
    rule: LEVEL3_RECURSIVE_RULE,
    clusters: level3.clusters.length,
    cells: names.size,
    outer_positions_match: outerMatch,
    inner_positions_match: innerMatch,
    undirected_edges: 6,
    directed_edges: directed,
    edge_dots_within_tolerance: dotsOk,
    nested_inbox: nestedInbox,
    grandchildren_quiet: grandchildrenQuiet,
    pass,
  };
}

/**
 * Recursive tetrahedral assembly. A cluster holds four cells or four child clusters
 * at the normalized directions v1, v2, v3, and v4. Messages move along those edges.
 * Read-only with respect to the Level 4 plant.
 */
import { TetrahedralCell, type CellMessage } from "./cell";
import { NORMALIZED, PAIR_DOT_TARGET, TOLERANCE, VECTOR_IDS, type OpCounter, type Vec3, type VectorId } from "./geometry";

export type Slot = 0 | 1 | 2 | 3;

export type TetrahedralNode = TetrahedralCell | TetrahedralCluster;

const SLOTS: readonly Slot[] = [0, 1, 2, 3];

export class TetrahedralCluster {
  readonly kind = "cluster" as const;
  readonly positions: readonly [Vec3, Vec3, Vec3, Vec3];
  readonly children: readonly [TetrahedralNode, TetrahedralNode, TetrahedralNode, TetrahedralNode];
  readonly inbox: CellMessage[] = [];

  constructor(children: readonly [TetrahedralNode, TetrahedralNode, TetrahedralNode, TetrahedralNode]) {
    if (children.length !== 4) throw new Error("a tetrahedral cluster holds 4 children");
    this.children = children;
    this.positions = [
      [NORMALIZED.v1[0], NORMALIZED.v1[1], NORMALIZED.v1[2]],
      [NORMALIZED.v2[0], NORMALIZED.v2[1], NORMALIZED.v2[2]],
      [NORMALIZED.v3[0], NORMALIZED.v3[1], NORMALIZED.v3[2]],
      [NORMALIZED.v4[0], NORMALIZED.v4[1], NORMALIZED.v4[2]],
    ];
  }

  /**
   * Send along the edge from one vertex to another.
   * When `ops` is set, the distinct-vertex check, the 5-operation edge dot,
   * the child-kind check, and the delivery are coordination operations.
   * Calls without `ops` do not change the counted totals.
   */
  route(from: Slot, to: Slot, body: string, ops?: OpCounter): CellMessage {
    ops?.coordinate(1);
    if (from === to) throw new Error("a tetrahedral edge connects two distinct vertices");
    const origin = this.positions[from];
    const destination = this.positions[to];
    ops?.coordinate(5);
    const edge = origin[0] * destination[0] + origin[1] * destination[1] + origin[2] * destination[2];
    const message: CellMessage = { from, to, body, edge_dot: edge };
    ops?.coordinate(1);
    const child = this.children[to];
    if (child instanceof TetrahedralCluster) {
      ops?.coordinate(1);
      child.inbox.push(message);
    } else {
      ops?.coordinate(1);
      child.receive(message);
    }
    return message;
  }
}

export type ClusterReport = {
  readonly cells: number;
  readonly positions: readonly { readonly slot: Slot; readonly vector: VectorId; readonly at: Vec3 }[];
  readonly messages: number;
  readonly delivered: number;
  readonly edge_dot_target: number;
  readonly edge_dots_within_tolerance: boolean;
  readonly payloads_match: boolean;
  readonly nested_child_received: boolean;
  readonly nested_grandchildren_quiet: boolean;
  readonly nested_interface: boolean;
  readonly pass: boolean;
};

function near(value: number, target: number): boolean {
  return Math.abs(value - target) <= TOLERANCE;
}

export function verifyClusterAssembly(): ClusterReport {
  const cells = SLOTS.map((slot) => new TetrahedralCell(`cluster-cell-${slot}`));
  const cluster = new TetrahedralCluster([cells[0]!, cells[1]!, cells[2]!, cells[3]!]);
  const sent: CellMessage[] = [];
  for (const from of SLOTS) {
    for (const to of SLOTS) {
      if (from === to) continue;
      sent.push(cluster.route(from, to, `m-${from}-${to}`));
    }
  }
  let delivered = 0;
  let payloadsMatch = sent.length === 12;
  let dotsOk = true;
  for (const message of sent) {
    if (!near(message.edge_dot, PAIR_DOT_TARGET)) dotsOk = false;
    const inbox = cells[message.to]!.inbox.filter((item) => item.body === message.body);
    if (inbox.length === 1 && inbox[0]?.from === message.from && inbox[0].body === message.body) delivered += 1;
    else payloadsMatch = false;
  }
  for (const cell of cells) {
    if (cell.inbox.length !== 3) payloadsMatch = false;
  }
  const positions = SLOTS.map((slot) => ({
    slot,
    vector: VECTOR_IDS[slot]!,
    at: cluster.positions[slot],
  }));
  const positionsMatch = positions.every((item, index) => {
    const expected = NORMALIZED[VECTOR_IDS[index]!];
    return item.at[0] === expected[0] && item.at[1] === expected[1] && item.at[2] === expected[2];
  });

  const innerCells = SLOTS.map((slot) => new TetrahedralCell(`inner-cell-${slot}`));
  const inner = new TetrahedralCluster([innerCells[0]!, innerCells[1]!, innerCells[2]!, innerCells[3]!]);
  const outer = new TetrahedralCluster([
    inner,
    new TetrahedralCell("outer-1"),
    new TetrahedralCell("outer-2"),
    new TetrahedralCell("outer-3"),
  ]);
  outer.route(1, 0, "parent-to-child-cluster");
  const nestedChildReceived = inner.inbox.length === 1 && inner.inbox[0]?.body === "parent-to-child-cluster";
  const nestedGrandchildrenQuiet = innerCells.every((cell) => cell.inbox.length === 0);
  const nestedInterface = outer.children[0] instanceof TetrahedralCluster && nestedChildReceived && nestedGrandchildrenQuiet;

  const pass = cells.length === 4
    && sent.length === 12
    && delivered === 12
    && payloadsMatch
    && dotsOk
    && positionsMatch
    && nestedInterface;
  return {
    cells: cells.length,
    positions,
    messages: sent.length,
    delivered,
    edge_dot_target: PAIR_DOT_TARGET,
    edge_dots_within_tolerance: dotsOk,
    payloads_match: payloadsMatch,
    nested_child_received: nestedChildReceived,
    nested_grandchildren_quiet: nestedGrandchildrenQuiet,
    nested_interface: nestedInterface,
    pass,
  };
}

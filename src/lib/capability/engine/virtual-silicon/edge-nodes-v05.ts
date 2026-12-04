/**
 * Virtual Silicon V0.5 constrained edge nodes.
 * Four sites on the V0.4 4-cell tetrahedron. No new bond is created.
 * Messages reach a node only as the existing directed residue on its bond.
 * Arithmetic is integer modulo 65536. y is the BarrierNode constant 1.
 * This module does not write Level 4 and does not import a production route.
 */
import { BARRIER_Y } from "../barrier-node";
import { EDGES, MODULUS, type VertexState } from "./cell";
import {
  FOUR_CELL,
  RECEIVE_OPS,
  SEND_OPS,
  edgePayload,
  exchangeOnBonds,
  type Bond,
} from "./cluster-v04";

export const EDGE_NODE_COUNT = 4;
export const NEW_LINKS = 0;

export const INTERSECTION_LEDGER = [
  "read payload",
  "read frozen y",
  "multiply payload by y",
  "add the product to itself",
  "mask residue",
  "write residue",
] as const;

export const FIXED_POINT_LEDGER = [
  "read payload",
  "read frozen y",
  "compare payload with 0",
  "multiply payload by y",
  "add the product to itself",
  "compare doubled product with payload",
  "halve payload",
  "mask residue",
  "write residue",
] as const;

export const INTERSECTION_OPS = INTERSECTION_LEDGER.length;
export const FIXED_POINT_OPS = FIXED_POINT_LEDGER.length;

export const INTEGER_MIDPOINT = {
  scheme: "integer-midpoint",
  barycentric_weights: [1, 1] as const,
  note: "Equal integer weights. The site reads the existing edge residue (S_u + S_v) mod 65536. There is no new weight and no floating-point coordinate.",
} as const;

export const PLACEMENT_RULE =
  "The cluster tetrahedron is the V0.4 4-cell bond graph. Its vertices are cells 0, 1, 2, and 3. Its six edges are the six frozen bonds, in list order 0-1, 0-2, 0-3, 1-2, 1-3, 2-3. Cell 0 is incident to exactly three bonds. The relation y*x + y*x = z, with the BarrierNode constant y = 1, is applied at the integer midpoint of each of those three bonds. Those three sites are the intersection nodes. The barrier fixed-point node is the one remaining site. It sits on bond 2-3, the last bond in the frozen list and an edge of the face opposite cell 0. Bonds 1-2 and 1-3 carry no node. A node is not a new vertex of the bond graph and it does not add an edge.";

export const MESSAGE_RULE =
  "A node reads and writes only the directed residue already traveling on its one bond. The sender still builds (S_u + S_v) mod 65536 with the V0.4 send ledger. The node then applies its frozen map. The receiver stores that mapped residue with the V0.4 receive ledger. The cell-local edge sums used inside the outcome fold do not make a second visit to the node. No node-to-node path exists. Bonds with no node forward the raw residue.";

export const INTERSECTION_MAP_RULE =
  "On an intersection node, x is the incoming residue and y is the frozen constant 1. The map writes z = (y*x + y*x) mod 65536. With y = 1 this is (2*x) mod 65536. The multiply by y is still performed and counted. The same map runs in both directions. There is no early exit.";

export const FIXED_POINT_MAP_RULE =
  "On the fixed-point node, x is the incoming residue and y is the frozen constant 1. The map always compares x with 0, forms y*x + y*x, and compares that sum with x. That comparison is the barrier predicate 2*x*y = x. It does not choose a branch. The map then writes floor(x / 2), masked to the modulus. That is one contraction step of the BarrierNode update, not the orbit from 256 down to 0. The full orbit remains the per-task barrier loop and is counted only there. floor(x / 2) stays inside 0..65535 for every legal residue, including the unique fixed point x = 0.";

export const COST_SPLIT_RULE =
  "Each directed residue that passes through a node charges that node's ledger once, to the sending cell, in edgeNodeOps. messagesTo and messagesFrom both increment once for that same residue: from is the mapped residue leaving along the same bond, not a second operation and not a second edge. Unhosted bonds add no edgeNodeOps. A memory hit performs no exchange, so its edgeNodeOps and its node message counts are zero.";

export const IMPLEMENTATION_ORDER_RULE =
  "The runner reuses the V0.4 exchange and then applies the node map to each received residue before the received-residue fold. The raw residue and the mapped residue are both in 0..65535, and the receive mask is idempotent, so the folded value equals the value a receiver would store if the node sat strictly between send and receive.";

export type EdgeNodeRole = "intersection" | "fixed-point";

export type EdgeNodeSpec = {
  readonly id: string;
  readonly role: EdgeNodeRole;
  readonly relation: string;
  readonly bond: Bond;
  readonly anchorCell: number;
  readonly anchorEdge: number;
  readonly otherCell: number;
  readonly otherEdge: number;
  readonly opsPerDirectedMessage: number;
};

export const EDGE_NODES: readonly EdgeNodeSpec[] = [
  {
    id: "intersection-0",
    role: "intersection",
    relation: "y*x + y*x = z",
    bond: { a: 0, aEdge: 0, b: 1, bEdge: 0 },
    anchorCell: 0,
    anchorEdge: 0,
    otherCell: 1,
    otherEdge: 0,
    opsPerDirectedMessage: INTERSECTION_OPS,
  },
  {
    id: "intersection-1",
    role: "intersection",
    relation: "y*x + y*x = z",
    bond: { a: 0, aEdge: 1, b: 2, bEdge: 0 },
    anchorCell: 0,
    anchorEdge: 1,
    otherCell: 2,
    otherEdge: 0,
    opsPerDirectedMessage: INTERSECTION_OPS,
  },
  {
    id: "intersection-2",
    role: "intersection",
    relation: "y*x + y*x = z",
    bond: { a: 0, aEdge: 2, b: 3, bEdge: 0 },
    anchorCell: 0,
    anchorEdge: 2,
    otherCell: 3,
    otherEdge: 0,
    opsPerDirectedMessage: INTERSECTION_OPS,
  },
  {
    id: "fixed-point",
    role: "fixed-point",
    relation: "x*y + x*y = x",
    bond: { a: 2, aEdge: 2, b: 3, bEdge: 2 },
    anchorCell: 2,
    anchorEdge: 2,
    otherCell: 3,
    otherEdge: 2,
    opsPerDirectedMessage: FIXED_POINT_OPS,
  },
] as const;

export type NodePass = {
  readonly id: string;
  readonly role: EdgeNodeRole;
  readonly messagesTo: number;
  readonly messagesFrom: number;
  readonly ops: number;
};

export type EdgeExchange = {
  readonly received: number[][];
  readonly sendOps: readonly number[];
  readonly receiveOps: readonly number[];
  readonly directedMessages: readonly number[];
  readonly edgeNodeOpsByCell: readonly number[];
  readonly edgeNodeMessagesByCell: readonly number[];
  readonly nodes: readonly NodePass[];
};

function assertRange(payload: number, label: string): void {
  if (!Number.isInteger(payload) || payload < 0 || payload >= MODULUS) {
    throw new Error(`${label} residue is outside 0..65535`);
  }
}

export function applyIntersection(payload: number): { readonly value: number; readonly ops: number } {
  assertRange(payload, "intersection input");
  let ops = 0;
  const read = payload;
  ops += 1;
  const y = BARRIER_Y;
  ops += 1;
  if (y !== 1) throw new Error("intersection node y drifted from the BarrierNode constant 1");
  const product = Math.imul(read, y);
  ops += 1;
  const sum = product + product;
  ops += 1;
  const masked = sum & (MODULUS - 1);
  ops += 1;
  const written = masked;
  ops += 1;
  if (ops !== INTERSECTION_OPS || written !== masked) throw new Error("intersection ledger drifted");
  assertRange(written, "intersection output");
  return { value: written, ops };
}

export function applyFixedPoint(payload: number): { readonly value: number; readonly ops: number } {
  assertRange(payload, "fixed-point input");
  let ops = 0;
  const read = payload;
  ops += 1;
  const y = BARRIER_Y;
  ops += 1;
  if (y !== 1) throw new Error("fixed-point node y drifted from the BarrierNode constant 1");
  const atZero = read === 0;
  ops += 1;
  const product = Math.imul(read, y);
  ops += 1;
  const doubled = product + product;
  ops += 1;
  const predicate = doubled === read;
  ops += 1;
  const halved = Math.floor(read / 2);
  ops += 1;
  const masked = halved & (MODULUS - 1);
  ops += 1;
  const written = masked;
  ops += 1;
  const atZeroIsBoolean = atZero === true || atZero === false;
  const predicateIsBoolean = predicate === true || predicate === false;
  if (!atZeroIsBoolean || !predicateIsBoolean) throw new Error("fixed-point comparisons did not produce booleans");
  if (ops !== FIXED_POINT_OPS || written !== masked) throw new Error("fixed-point ledger drifted");
  assertRange(written, "fixed-point output");
  return { value: written, ops };
}

export function nodeOnBond(bond: Bond): EdgeNodeSpec | null {
  return EDGE_NODES.find((node) => (
    node.bond.a === bond.a
    && node.bond.b === bond.b
    && node.bond.aEdge === bond.aEdge
    && node.bond.bEdge === bond.bEdge
  )) ?? null;
}

export function edgeNodeOpsForSender(cell: number): number {
  let ops = 0;
  for (const node of EDGE_NODES) {
    if (node.bond.a === cell || node.bond.b === cell) ops += node.opsPerDirectedMessage;
  }
  return ops;
}

export function edgeNodeMessagesForSender(cell: number): number {
  let messages = 0;
  for (const node of EDGE_NODES) {
    if (node.bond.a === cell || node.bond.b === cell) messages += 1;
  }
  return messages;
}

export function assertBondListIsTheClusterTetrahedron(bonds: readonly Bond[]): void {
  if (FOUR_CELL.cells !== 4 || FOUR_CELL.bonds.length !== 6) {
    throw new Error("the V0.4 4-cell tetrahedron drifted");
  }
  if (bonds.length !== FOUR_CELL.bonds.length) throw new Error("a bond list other than the six cluster edges was supplied");
  for (let index = 0; index < bonds.length; index += 1) {
    const got = bonds[index]!;
    const expected = FOUR_CELL.bonds[index]!;
    if (got.a !== expected.a || got.b !== expected.b || got.aEdge !== expected.aEdge || got.bEdge !== expected.bEdge) {
      throw new Error("bond list order drifted from the V0.4 4-cell tetrahedron");
    }
  }
}

export function assertEdgeNodePlacement(): void {
  if (BARRIER_Y !== 1) throw new Error("BarrierNode y is not the frozen constant 1");
  if (MODULUS !== 65536) throw new Error("edge-node modulus drifted from 65536");
  if (INTERSECTION_LEDGER.length !== INTERSECTION_OPS || FIXED_POINT_LEDGER.length !== FIXED_POINT_OPS) {
    throw new Error("edge-node ledger length drifted");
  }
  if (INTERSECTION_OPS !== 6 || FIXED_POINT_OPS !== 9) throw new Error("edge-node operation counts drifted");
  if (EDGE_NODES.length !== EDGE_NODE_COUNT || NEW_LINKS !== 0) throw new Error("edge-node count drifted");
  if (INTEGER_MIDPOINT.barycentric_weights[0] !== 1 || INTEGER_MIDPOINT.barycentric_weights[1] !== 1) {
    throw new Error("integer midpoint weights drifted");
  }
  const roles = EDGE_NODES.filter((node) => node.role === "intersection");
  if (roles.length !== 3 || EDGE_NODES.filter((node) => node.role === "fixed-point").length !== 1) {
    throw new Error("the four nodes must be three intersection sites and one fixed-point site");
  }
  const seen = new Set<string>();
  for (const node of EDGE_NODES) {
    const key = `${node.bond.a}-${node.bond.b}:${node.bond.aEdge}:${node.bond.bEdge}`;
    if (seen.has(key)) throw new Error("two nodes sit on the same bond");
    seen.add(key);
    const bond = FOUR_CELL.bonds.find((item) => (
      item.a === node.bond.a && item.b === node.bond.b && item.aEdge === node.bond.aEdge && item.bEdge === node.bond.bEdge
    ));
    if (!bond) throw new Error(`${node.id} does not lie on a V0.4 bond`);
    if (node.anchorCell !== bond.a || node.anchorEdge !== bond.aEdge) throw new Error(`${node.id} anchor drifted`);
    if (node.otherCell !== bond.b || node.otherEdge !== bond.bEdge) throw new Error(`${node.id} other endpoint drifted`);
    if (node.anchorEdge < 0 || node.anchorEdge > 2 || node.otherEdge < 0 || node.otherEdge > 2) {
      throw new Error(`${node.id} uses an edge that is not a cluster bond edge`);
    }
    if (node.anchorEdge >= 3 || node.otherEdge >= 3) throw new Error(`${node.id} sits on an internal cell edge`);
    const anchor = EDGES[node.anchorEdge];
    const other = EDGES[node.otherEdge];
    if (!anchor || !other) throw new Error(`${node.id} edge index is outside the six cell edges`);
    const expectedOps = node.role === "intersection" ? INTERSECTION_OPS : FIXED_POINT_OPS;
    if (node.opsPerDirectedMessage !== expectedOps) throw new Error(`${node.id} operation cost drifted`);
  }
  const hosted = EDGE_NODES.map((node) => `${node.bond.a}-${node.bond.b}`).join(",");
  if (hosted !== "0-1,0-2,0-3,2-3") throw new Error("hosted bonds drifted from the star of cell 0 plus bond 2-3");
  const unhosted = FOUR_CELL.bonds
    .filter((bond) => !nodeOnBond(bond))
    .map((bond) => `${bond.a}-${bond.b}`)
    .join(",");
  if (unhosted !== "1-2,1-3") throw new Error("unhosted bonds drifted");
  if (edgeNodeOpsForSender(0) !== 18 || edgeNodeOpsForSender(1) !== 6 || edgeNodeOpsForSender(2) !== 15 || edgeNodeOpsForSender(3) !== 15) {
    throw new Error("per-sender edge-node cost drifted");
  }
  if (edgeNodeMessagesForSender(0) !== 3 || edgeNodeMessagesForSender(1) !== 1 || edgeNodeMessagesForSender(2) !== 2 || edgeNodeMessagesForSender(3) !== 2) {
    throw new Error("per-sender edge-node message count drifted");
  }
  const sampleIn = 9;
  const intersection = applyIntersection(sampleIn);
  const fixed = applyFixedPoint(11);
  const zero = applyFixedPoint(0);
  const wide = applyIntersection(MODULUS - 1);
  if (intersection.value !== 18 || intersection.ops !== INTERSECTION_OPS) throw new Error("intersection map drifted");
  if (fixed.value !== 5 || fixed.ops !== FIXED_POINT_OPS) throw new Error("fixed-point map drifted");
  if (zero.value !== 0) throw new Error("fixed point of the contraction drifted from 0");
  if (wide.value !== (((MODULUS - 1) * 2) & (MODULUS - 1))) throw new Error("intersection mask drifted");
}

function mapResidue(node: EdgeNodeSpec | null, payload: number): { readonly value: number; readonly ops: number } {
  if (!node) {
    assertRange(payload, "unhosted");
    return { value: payload, ops: 0 };
  }
  if (node.role === "intersection") return applyIntersection(payload);
  if (node.role === "fixed-point") return applyFixedPoint(payload);
  throw new Error("unknown edge-node role");
}

/** Reuse the six-bond exchange. Node maps rewrite residues on the four hosted bonds only. */
export function exchangeThroughEdgeNodes(states: readonly VertexState[], bonds: readonly Bond[]): EdgeExchange {
  assertEdgeNodePlacement();
  assertBondListIsTheClusterTetrahedron(bonds);
  if (states.length !== FOUR_CELL.cells) throw new Error("edge nodes require the four cluster cells");
  const raw = exchangeOnBonds(states, bonds);
  const received = raw.received.map((list) => [...list]);
  const cursor = Array.from({ length: states.length }, () => 0);
  const edgeNodeOpsByCell = Array.from({ length: states.length }, () => 0);
  const edgeNodeMessagesByCell = Array.from({ length: states.length }, () => 0);
  const nodes: Array<{ id: string; role: EdgeNodeRole; messagesTo: number; messagesFrom: number; ops: number }> = EDGE_NODES.map((node) => ({
    id: node.id,
    role: node.role,
    messagesTo: 0,
    messagesFrom: 0,
    ops: 0,
  }));
  for (const bond of bonds) {
    const node = nodeOnBond(bond);
    const indexAtB = cursor[bond.b]!;
    const indexAtA = cursor[bond.a]!;
    cursor[bond.b] = indexAtB + 1;
    cursor[bond.a] = indexAtA + 1;
    const rawAtB = received[bond.b]![indexAtB];
    const rawAtA = received[bond.a]![indexAtA];
    if (rawAtB === undefined || rawAtA === undefined) throw new Error("received residue cursor drifted from the bond list");
    const toB = mapResidue(node, rawAtB);
    const toA = mapResidue(node, rawAtA);
    received[bond.b]![indexAtB] = toB.value;
    received[bond.a]![indexAtA] = toA.value;
    if (node) {
      edgeNodeOpsByCell[bond.a] = (edgeNodeOpsByCell[bond.a] ?? 0) + toB.ops;
      edgeNodeOpsByCell[bond.b] = (edgeNodeOpsByCell[bond.b] ?? 0) + toA.ops;
      edgeNodeMessagesByCell[bond.a] = (edgeNodeMessagesByCell[bond.a] ?? 0) + 1;
      edgeNodeMessagesByCell[bond.b] = (edgeNodeMessagesByCell[bond.b] ?? 0) + 1;
      const bucket = nodes.find((item) => item.id === node.id);
      if (!bucket) throw new Error("node traffic bucket missing");
      bucket.messagesTo += 2;
      bucket.messagesFrom += 2;
      bucket.ops += toB.ops + toA.ops;
      if (toB.ops !== node.opsPerDirectedMessage || toA.ops !== node.opsPerDirectedMessage) {
        throw new Error(`${node.id} charged a different cost than its ledger`);
      }
    } else if (toB.ops !== 0 || toA.ops !== 0 || toB.value !== rawAtB || toA.value !== rawAtA) {
      throw new Error("an unhosted bond changed its residue or charged node operations");
    }
  }
  for (let cell = 0; cell < states.length; cell += 1) {
    if (cursor[cell] !== received[cell]!.length) throw new Error(`cell ${cell} residue cursor did not consume the exchange`);
    if (edgeNodeOpsByCell[cell] !== edgeNodeOpsForSender(cell)) throw new Error(`cell ${cell} edge-node cost drifted`);
    if (edgeNodeMessagesByCell[cell] !== edgeNodeMessagesForSender(cell)) throw new Error(`cell ${cell} edge-node message count drifted`);
  }
  const directed = FOUR_CELL.bonds.length * 2;
  const throughNodes = nodes.reduce((total, node) => total + node.messagesTo, 0);
  if (throughNodes !== EDGE_NODES.length * 2) throw new Error("hosted directed message count drifted");
  if (directed - throughNodes !== 4) throw new Error("unhosted directed message count drifted");
  for (const node of nodes) {
    if (node.messagesTo !== 2 || node.messagesFrom !== 2) throw new Error(`${node.id} is not one in and one out per direction`);
    if (node.ops !== node.messagesTo * (node.role === "intersection" ? INTERSECTION_OPS : FIXED_POINT_OPS)) {
      throw new Error(`${node.id} operation total drifted`);
    }
  }
  const opSum = edgeNodeOpsByCell.reduce((total, value) => total + value, 0);
  const nodeOpSum = nodes.reduce((total, node) => total + node.ops, 0);
  if (opSum !== nodeOpSum || opSum !== 54) throw new Error("edge-node operations were double-counted or dropped");
  for (let cell = 0; cell < states.length; cell += 1) {
    const degree = FOUR_CELL.bonds.filter((bond) => bond.a === cell || bond.b === cell).length;
    if (raw.sendOps[cell] !== degree * SEND_OPS || raw.receiveOps[cell] !== degree * RECEIVE_OPS) {
      throw new Error(`cell ${cell} send or receive cost drifted while nodes were applied`);
    }
  }
  return {
    received,
    sendOps: raw.sendOps,
    receiveOps: raw.receiveOps,
    directedMessages: raw.directedMessages,
    edgeNodeOpsByCell,
    edgeNodeMessagesByCell,
    nodes,
  };
}

export function assertSampleExchange(): void {
  assertEdgeNodePlacement();
  const state: VertexState = [4, 5, 6, 7];
  const states = [state, state, state, state] as const;
  const exchanged = exchangeThroughEdgeNodes(states, FOUR_CELL.bonds);
  const expectReceived: number[][] = [
    [applyIntersection(edgePayload(state, 0)).value, applyIntersection(edgePayload(state, 0)).value, applyIntersection(edgePayload(state, 0)).value],
    [applyIntersection(edgePayload(state, 0)).value, edgePayload(state, 1), edgePayload(state, 1)],
    [applyIntersection(edgePayload(state, 1)).value, edgePayload(state, 1), applyFixedPoint(edgePayload(state, 2)).value],
    [applyIntersection(edgePayload(state, 2)).value, edgePayload(state, 2), applyFixedPoint(edgePayload(state, 2)).value],
  ];
  for (let cell = 0; cell < 4; cell += 1) {
    const got = exchanged.received[cell]!;
    const expected = expectReceived[cell]!;
    if (got.length !== expected.length || got.some((value, index) => value !== expected[index])) {
      throw new Error(`sample exchange residue drifted on cell ${cell}`);
    }
  }
  if (applyIntersection(65535).value !== 65534) throw new Error("wide intersection sample drifted");
  if (applyFixedPoint(65535).value !== 32767) throw new Error("wide fixed-point sample drifted");
}

export function assertEdgeNodes(): void {
  assertEdgeNodePlacement();
  assertSampleExchange();
}

export function edgeNodeRecord() {
  assertEdgeNodePlacement();
  return EDGE_NODES.map((node) => ({
    id: node.id,
    role: node.role,
    relation: node.relation,
    cell: node.anchorCell,
    edge: node.anchorEdge,
    endpoints: [...EDGES[node.anchorEdge]!],
    other_cell: node.otherCell,
    other_edge: node.otherEdge,
    other_endpoints: [...EDGES[node.otherEdge]!],
    bond: `${node.bond.a}-${node.bond.b}`,
    position: INTEGER_MIDPOINT.scheme,
    barycentric_weights: [...INTEGER_MIDPOINT.barycentric_weights],
    ops_per_directed_message: node.opsPerDirectedMessage,
    ledger: node.role === "intersection" ? [...INTERSECTION_LEDGER] : [...FIXED_POINT_LEDGER],
  }));
}

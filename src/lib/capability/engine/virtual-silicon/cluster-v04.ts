/**
 * Virtual Silicon V0.4 multi-cell edge coupling.
 * Each cell is the V0 tetrahedron: 4 vertices, 6 edges, 4 faces, Euler characteristic 2.
 * A message between cells is one residue on one declared edge. There is no shared bus,
 * no vertex-word tuple, and no memory read across cells.
 * This module does not import the recursive tetrahedral assembly and does not write Level 4.
 */
import { EDGES, MODULUS, VERTICES, eulerCharacteristic, geometrySummary, type VertexState } from "./cell";

export const PAYLOAD_WIDTH = 1;

export const SEND_LEDGER = [
  "read endpoint 0",
  "read endpoint 1",
  "add endpoints",
  "mask payload",
  "confirm declared bond",
  "write payload",
] as const;

export const RECEIVE_LEDGER = [
  "read payload",
  "mask residue",
  "store received residue",
] as const;

export const SEND_OPS = SEND_LEDGER.length;
export const RECEIVE_OPS = RECEIVE_LEDGER.length;
export const EXCHANGE_OPS_PER_BOND_PER_CELL = SEND_OPS + RECEIVE_OPS;

export const PAYLOAD_FORMAT =
  "One residue, (S_u + S_v) mod 65536, where (u, v) are the two endpoints of the sending cell's bonded edge. The other two vertex words are not in the payload. The receiver adds that residue into its outcome. It does not solve for the sender's vertex state.";

export const EXCHANGE_ORDER =
  "Bonds run in the frozen list order. Within a bond the lower cell index sends first and the higher cell index receives; then the higher cell index sends and the lower cell index receives. A received residue is not forwarded in the same task. Received residues are folded into the receiver's outcome after the local outcome fold, in the order received.";

export const ALL_TO_ALL_RULE =
  "All-to-all communication is a channel that is not one of the six cell edges, a payload that contains the four vertex words, a shared bus, or a read of another cell's memory. Bonding an edge to one neighbor is not that pattern. The exchange function iterates the frozen bond list and no other channel.";

export type Bond = {
  readonly a: number;
  readonly aEdge: number;
  readonly b: number;
  readonly bEdge: number;
};

export type ClusterId = "two-cell" | "four-cell";

export type ClusterSpec = {
  readonly id: ClusterId;
  readonly cells: number;
  readonly bonds: readonly Bond[];
};

/** Two cells. Each of the six edges of cell 0 is bonded to the same edge index of cell 1. */
export const TWO_CELL: ClusterSpec = {
  id: "two-cell",
  cells: 2,
  bonds: [
    { a: 0, aEdge: 0, b: 1, bEdge: 0 },
    { a: 0, aEdge: 1, b: 1, bEdge: 1 },
    { a: 0, aEdge: 2, b: 1, bEdge: 2 },
    { a: 0, aEdge: 3, b: 1, bEdge: 3 },
    { a: 0, aEdge: 4, b: 1, bEdge: 4 },
    { a: 0, aEdge: 5, b: 1, bEdge: 5 },
  ],
};

/**
 * Four cells at the vertices of a tetrahedron.
 * The six bonds are the six edges of that tetrahedron.
 * Each cell uses edges 0, 1, and 2 as bonds. Edges 3, 4, and 5 stay inside the cell.
 */
export const FOUR_CELL: ClusterSpec = {
  id: "four-cell",
  cells: 4,
  bonds: [
    { a: 0, aEdge: 0, b: 1, bEdge: 0 },
    { a: 0, aEdge: 1, b: 2, bEdge: 0 },
    { a: 0, aEdge: 2, b: 3, bEdge: 0 },
    { a: 1, aEdge: 1, b: 2, bEdge: 1 },
    { a: 1, aEdge: 2, b: 3, bEdge: 1 },
    { a: 2, aEdge: 2, b: 3, bEdge: 2 },
  ],
};

export const CLUSTERS = [TWO_CELL, FOUR_CELL] as const;

export function clusterById(id: ClusterId): ClusterSpec {
  const found = CLUSTERS.find((cluster) => cluster.id === id);
  if (!found) throw new Error(`unknown cluster ${id}`);
  return found;
}

export function edgePayload(state: VertexState, edge: number): number {
  const pair = EDGES[edge];
  if (!pair) throw new Error("edge index is outside the six tetrahedral edges");
  return (state[pair[0]]! + state[pair[1]]!) & (MODULUS - 1);
}

export function degreeOf(cluster: ClusterSpec, cell: number): number {
  return cluster.bonds.filter((bond) => bond.a === cell || bond.b === cell).length;
}

export function bondedEdges(cluster: ClusterSpec, cell: number): number[] {
  const edges: number[] = [];
  for (const bond of cluster.bonds) {
    if (bond.a === cell) edges.push(bond.aEdge);
    if (bond.b === cell) edges.push(bond.bEdge);
  }
  return edges;
}

export function internalEdges(cluster: ClusterSpec, cell: number): number[] {
  const used = new Set(bondedEdges(cluster, cell));
  return EDGES.map((_, index) => index).filter((index) => !used.has(index));
}

export function declaredExchangeOps(degree: number): number {
  return degree * EXCHANGE_OPS_PER_BOND_PER_CELL;
}

export function declaredReceivedFoldOps(degree: number): number {
  return degree * 2;
}

export type ExchangeResult = {
  readonly received: readonly (readonly number[])[];
  readonly sendOps: readonly number[];
  readonly receiveOps: readonly number[];
  readonly directedMessages: readonly number[];
};

function sendPayload(state: VertexState, edge: number, bond: Bond, senderIsA: boolean): { readonly payload: number; readonly ops: number } {
  const pair = EDGES[edge];
  if (!pair) throw new Error("send edge is outside the six tetrahedral edges");
  let ops = 0;
  const left = state[pair[0]]!;
  ops += 1;
  const right = state[pair[1]]!;
  ops += 1;
  const sum = left + right;
  ops += 1;
  const payload = sum & (MODULUS - 1);
  ops += 1;
  const declaredEdge = senderIsA ? bond.aEdge : bond.bEdge;
  const confirmed = edge === declaredEdge && edge >= 0 && edge < EDGES.length && bond.a !== bond.b;
  ops += 1;
  if (!confirmed) throw new Error("declared bond confirm failed");
  const written = payload;
  ops += 1;
  if (ops !== SEND_OPS || written !== payload) throw new Error("send ledger drifted");
  return { payload: written, ops };
}

function receivePayload(payload: number): { readonly value: number; readonly ops: number } {
  let ops = 0;
  const read = payload;
  ops += 1;
  const masked = read & (MODULUS - 1);
  ops += 1;
  const stored = masked;
  ops += 1;
  if (ops !== RECEIVE_OPS || stored !== masked) throw new Error("receive ledger drifted");
  return { value: stored, ops };
}

/** Iterate the frozen bond list only. Payloads are edge residues, not vertex tuples. */
export function exchangeOnBonds(states: readonly VertexState[], bonds: readonly Bond[]): ExchangeResult {
  if (states.length < 2) throw new Error("an exchange needs at least two cells");
  const received = Array.from({ length: states.length }, () => [] as number[]);
  const sendOps = Array.from({ length: states.length }, () => 0);
  const receiveOps = Array.from({ length: states.length }, () => 0);
  const directedMessages = Array.from({ length: states.length }, () => 0);
  for (const bond of bonds) {
    if (bond.a < 0 || bond.b < 0 || bond.a >= states.length || bond.b >= states.length || bond.a >= bond.b) {
      throw new Error("bond endpoints are outside the cluster or are out of order");
    }
    const sentA = sendPayload(states[bond.a]!, bond.aEdge, bond, true);
    sendOps[bond.a] = (sendOps[bond.a] ?? 0) + sentA.ops;
    directedMessages[bond.a] = (directedMessages[bond.a] ?? 0) + 1;
    const gotB = receivePayload(sentA.payload);
    receiveOps[bond.b] = (receiveOps[bond.b] ?? 0) + gotB.ops;
    directedMessages[bond.b] = (directedMessages[bond.b] ?? 0) + 1;
    received[bond.b]!.push(gotB.value);

    const sentB = sendPayload(states[bond.b]!, bond.bEdge, bond, false);
    sendOps[bond.b] = (sendOps[bond.b] ?? 0) + sentB.ops;
    directedMessages[bond.b] = (directedMessages[bond.b] ?? 0) + 1;
    const gotA = receivePayload(sentB.payload);
    receiveOps[bond.a] = (receiveOps[bond.a] ?? 0) + gotA.ops;
    directedMessages[bond.a] = (directedMessages[bond.a] ?? 0) + 1;
    received[bond.a]!.push(gotA.value);
  }
  return { received, sendOps, receiveOps, directedMessages };
}

export function foldReceived(outcome: number, payloads: readonly number[]): { readonly outcome: number; readonly ops: number } {
  let ops = 0;
  let value = outcome;
  for (const payload of payloads) {
    if (!Number.isInteger(payload) || payload < 0 || payload >= MODULUS) throw new Error("received residue is out of range");
    value = (value + payload) & (MODULUS - 1);
    ops += 2;
  }
  return { outcome: value, ops };
}

function assertPayloadIsEdgeLocal(): void {
  const state: VertexState = [10, 20, 30, 40];
  for (let edge = 0; edge < EDGES.length; edge += 1) {
    const base = edgePayload(state, edge);
    const [left, right] = EDGES[edge]!;
    for (const vertex of VERTICES) {
      if (vertex === left || vertex === right) continue;
      const flipped: VertexState = [state[0], state[1], state[2], state[3]];
      const next = [flipped[0], flipped[1], flipped[2], flipped[3]] as [number, number, number, number];
      next[vertex] = (next[vertex] + 17) & (MODULUS - 1);
      if (edgePayload(next, edge) !== base) throw new Error("payload changed when a vertex outside the edge changed");
    }
    const moved: [number, number, number, number] = [state[0], state[1], state[2], state[3]];
    moved[left] = (moved[left] + 1) & (MODULUS - 1);
    if (edgePayload(moved, edge) === base) throw new Error("payload ignored an endpoint");
  }
}

export function assertCluster(cluster: ClusterSpec): void {
  if (eulerCharacteristic() !== 2 || EDGES.length !== 6 || geometrySummary().euler !== 2) {
    throw new Error("cell geometry drifted from 4 vertices, 6 edges, 4 faces");
  }
  if (SEND_LEDGER.length !== SEND_OPS || RECEIVE_LEDGER.length !== RECEIVE_OPS) {
    throw new Error("exchange ledger length drifted");
  }
  if (PAYLOAD_WIDTH !== 1) throw new Error("payload width must stay one residue");
  if (cluster.cells < 2 || cluster.bonds.length < 1) throw new Error("a cluster needs bonded cells");
  const seen = new Set<string>();
  for (const bond of cluster.bonds) {
    if (bond.a < 0 || bond.b <= bond.a || bond.b >= cluster.cells) throw new Error("bond endpoints are not an ordered pair inside the cluster");
    if (bond.aEdge < 0 || bond.bEdge < 0 || bond.aEdge > 5 || bond.bEdge > 5) throw new Error("a bond edge is outside the six cell edges");
    const key = `${bond.a}:${bond.aEdge}-${bond.b}:${bond.bEdge}`;
    if (seen.has(key)) throw new Error("duplicate bond");
    seen.add(key);
  }
  for (let cell = 0; cell < cluster.cells; cell += 1) {
    const edges = bondedEdges(cluster, cell);
    if (new Set(edges).size !== edges.length) throw new Error(`cell ${cell} uses one edge for two bonds`);
    if (edges.length > EDGES.length) throw new Error(`cell ${cell} has more bonds than edges`);
    if (edges.some((edge) => edge < 0 || edge > 5)) throw new Error(`cell ${cell} bond is not one of the six edges`);
    const internal = internalEdges(cluster, cell);
    if (edges.length + internal.length !== EDGES.length) throw new Error(`cell ${cell} edge partition drifted`);
  }
  const states = Array.from({ length: cluster.cells }, () => [4, 5, 6, 7] as VertexState);
  const exchanged = exchangeOnBonds(states, cluster.bonds);
  for (let cell = 0; cell < cluster.cells; cell += 1) {
    const degree = degreeOf(cluster, cell);
    if (exchanged.directedMessages[cell] !== degree * 2) throw new Error(`cell ${cell} directed message count drifted`);
    if (exchanged.sendOps[cell] !== degree * SEND_OPS) throw new Error(`cell ${cell} send cost drifted`);
    if (exchanged.receiveOps[cell] !== degree * RECEIVE_OPS) throw new Error(`cell ${cell} receive cost drifted`);
    if (exchanged.received[cell]!.length !== degree) throw new Error(`cell ${cell} received payload count drifted`);
    for (const payload of exchanged.received[cell]!) {
      if (!Number.isInteger(payload) || payload < 0 || payload >= MODULUS) throw new Error("exchange payload is not one residue");
    }
  }
  if (cluster.id === "two-cell") {
    if (cluster.cells !== 2 || cluster.bonds.length !== 6) throw new Error("the 2-cell cluster must bond all six edges");
    cluster.bonds.forEach((bond, index) => {
      if (bond.a !== 0 || bond.b !== 1 || bond.aEdge !== index || bond.bEdge !== index) {
        throw new Error("2-cell neighbor-edge map drifted");
      }
    });
    if (degreeOf(cluster, 0) !== 6 || degreeOf(cluster, 1) !== 6) throw new Error("2-cell degree drifted");
    if (internalEdges(cluster, 0).length !== 0 || internalEdges(cluster, 1).length !== 0) {
      throw new Error("2-cell internal edge set drifted");
    }
  }
  if (cluster.id === "four-cell") {
    if (cluster.cells !== 4 || cluster.bonds.length !== 6) throw new Error("the 4-cell cluster must have six tetrahedral bonds");
    const pairs = cluster.bonds.map((bond) => `${bond.a}-${bond.b}`).join(",");
    if (pairs !== "0-1,0-2,0-3,1-2,1-3,2-3") throw new Error("4-cell neighbor map drifted from the tetrahedron edges");
    for (let cell = 0; cell < 4; cell += 1) {
      const edges = bondedEdges(cluster, cell).slice().sort((left, right) => left - right);
      if (edges.join(",") !== "0,1,2") throw new Error(`4-cell interface edges drifted on cell ${cell}`);
      if (internalEdges(cluster, cell).join(",") !== "3,4,5") throw new Error(`4-cell internal edges drifted on cell ${cell}`);
    }
  }
  assertPayloadIsEdgeLocal();
}

export function assertClusters(): void {
  const ids = new Set(CLUSTERS.map((cluster) => cluster.id));
  if (ids.size !== CLUSTERS.length) throw new Error("cluster ids are not unique");
  for (const cluster of CLUSTERS) assertCluster(cluster);
}

export function topologyRecord(cluster: ClusterSpec) {
  assertCluster(cluster);
  return {
    id: cluster.id,
    cells: cluster.cells,
    vertices_per_cell: 4,
    edges_per_cell: 6,
    faces_per_cell: 4,
    euler_per_cell: 2,
    bonds: cluster.bonds.map((bond) => ({
      a: bond.a,
      aEdge: bond.aEdge,
      aEndpoints: [...EDGES[bond.aEdge]!],
      b: bond.b,
      bEdge: bond.bEdge,
      bEndpoints: [...EDGES[bond.bEdge]!],
    })),
    bond_count: cluster.bonds.length,
    per_cell: Array.from({ length: cluster.cells }, (_, cell) => ({
      cell,
      degree: degreeOf(cluster, cell),
      bonded_edges: bondedEdges(cluster, cell),
      internal_edges: internalEdges(cluster, cell),
      exchange_ops_on_a_miss: declaredExchangeOps(degreeOf(cluster, cell)),
      received_fold_ops_on_a_miss: declaredReceivedFoldOps(degreeOf(cluster, cell)),
    })),
    payload_width: PAYLOAD_WIDTH,
    payload_format: PAYLOAD_FORMAT,
    exchange_order: EXCHANGE_ORDER,
    all_to_all: false,
    all_to_all_rule: ALL_TO_ALL_RULE,
    shared_bus: false,
    cross_cell_memory_read: false,
  };
}

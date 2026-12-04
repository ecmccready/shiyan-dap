/**
 * Virtual Silicon V0.6 edge-node maps.
 * The four V0.5 sites stay on the six existing bonds. A placement mask turns sites on or off.
 * Intersection maps stay the V0.5 output equation. The fixed-point map is predicate-dependent.
 * This module does not write Level 4 and does not import a production route.
 */
import { BARRIER_Y } from "../barrier-node";
import { MODULUS, type VertexState } from "./cell";
import {
  FOUR_CELL,
  RECEIVE_OPS,
  SEND_OPS,
  edgePayload,
  exchangeOnBonds,
  type Bond,
} from "./cluster-v04";
import {
  EDGE_NODES,
  INTERSECTION_LEDGER,
  INTERSECTION_OPS,
  applyIntersection,
  assertBondListIsTheClusterTetrahedron,
} from "./edge-nodes-v05";

export const FIXED_POINT_RULE_ID = "predicate-dependent-contraction";

export const FIXED_POINT_FALSE_LEDGER = [
  "read payload",
  "read frozen y",
  "multiply payload by y",
  "add the product to itself",
  "mask residue",
  "compare masked product with payload",
  "write forwarded residue",
] as const;

export const FIXED_POINT_TRUE_LEDGER = [
  "read payload",
  "read frozen y",
  "multiply payload by y",
  "add the product to itself",
  "mask residue",
  "compare masked product with payload",
  "halve payload",
  "mask residue",
  "write contracted residue",
] as const;

export const FIXED_POINT_FALSE_OPS = FIXED_POINT_FALSE_LEDGER.length;
export const FIXED_POINT_TRUE_OPS = FIXED_POINT_TRUE_LEDGER.length;

export const FIXED_POINT_RULE =
  "V0.6 freezes predicate-dependent contraction for the fixed-point node. The relation x*y + x*y = x is a predicate, not an output equation. The node evaluates (y*x + y*x) mod 65536 === x with the frozen y = 1. It applies floor(x / 2) only when that predicate holds, then masks and writes. When the predicate fails it writes the incoming residue and does not halve. V0.5 evaluated the same predicate and then ignored it, writing floor(x / 2) on every residue. That unconditional branch is not used. The intersection nodes are unchanged: they implement the output equation y*x + y*x = z and still write (2*x) mod 65536 at 6 operations.";

export const FIXED_POINT_CONSEQUENCE =
  "At y = 1 the predicate (2*x) mod 65536 === x holds only at x = 0, which is the only residue in 0..65535. floor(0 / 2) = 0, so the contracted write equals the incoming residue. Every other residue is forwarded unchanged. The fixed-point node is therefore an identity on payloads. Its cost is 7 operations when the predicate fails and 9 when it holds. The 9-operation path is the V0.5 ledger length, and it is reached only at x = 0. The node never changes a folded outcome relative to forwarding the raw residue. Turning it on adds cost and does not change the bit pattern.";

export const PLACEMENT_SPACE_RULE =
  "A placement is a mask from 0 through 15. Bit 0 is the intersection node on bond 0-1, bit 1 is the intersection node on bond 0-2, bit 2 is the intersection node on bond 0-3, and bit 3 is the fixed-point node on bond 2-3. A set bit runs that V0.5 site. A clear bit forwards the raw residue on that bond and charges no node operations. Bonds 1-2 and 1-3 have no site. The mask does not add a bond, move a site, or invent a fifth node type.";

export type PlacementSite = {
  readonly bit: number;
  readonly id: string;
  readonly role: "intersection" | "fixed-point";
  readonly bondLabel: string;
  readonly bond: Bond;
};

export const PLACEMENT_SITES: readonly PlacementSite[] = EDGE_NODES.map((node, index) => ({
  bit: index,
  id: node.id,
  role: node.role,
  bondLabel: `${node.bond.a}-${node.bond.b}`,
  bond: node.bond,
}));

export const NO_SITES_MASK = 0;
export const ALL_SITES_MASK = (1 << PLACEMENT_SITES.length) - 1;

export type MappedResidue = {
  readonly value: number;
  readonly ops: number;
  readonly predicate: boolean;
};

function assertRange(payload: number, label: string): void {
  if (!Number.isInteger(payload) || payload < 0 || payload >= MODULUS) {
    throw new Error(`${label} residue is outside 0..65535`);
  }
}

export function fixedPointPredicate(payload: number): boolean {
  assertRange(payload, "fixed-point predicate");
  if (BARRIER_Y !== 1) throw new Error("fixed-point y drifted from 1");
  const product = Math.imul(payload, BARRIER_Y);
  const masked = (product + product) & (MODULUS - 1);
  return masked === payload;
}

/** Predicate-dependent contraction. False path is 7 ops. True path is 9 ops. The write is always charged. */
export function applyFixedPointPredicate(payload: number): MappedResidue {
  assertRange(payload, "fixed-point input");
  let ops = 0;
  const read = payload;
  ops += 1;
  const y = BARRIER_Y;
  ops += 1;
  if (y !== 1) throw new Error("fixed-point node y drifted from the BarrierNode constant 1");
  const product = Math.imul(read, y);
  ops += 1;
  const sum = product + product;
  ops += 1;
  const masked = sum & (MODULUS - 1);
  ops += 1;
  const predicate = masked === read;
  ops += 1;
  let written = read;
  if (predicate) {
    const halved = Math.floor(read / 2);
    ops += 1;
    written = halved & (MODULUS - 1);
    ops += 1;
  }
  const stored = written;
  ops += 1;
  const expected = predicate ? FIXED_POINT_TRUE_OPS : FIXED_POINT_FALSE_OPS;
  if (ops !== expected || stored !== written) throw new Error("fixed-point ledger drifted");
  assertRange(stored, "fixed-point output");
  return { value: stored, ops, predicate };
}

export type PredicateDomain = {
  readonly modulus: number;
  readonly y: 1;
  readonly residues_checked: number;
  readonly residues_where_predicate_holds: number;
  readonly only_residue: number;
  readonly identity_on_all_residues: boolean;
  readonly false_path_ops: number;
  readonly true_path_ops: number;
};

let cachedDomain: PredicateDomain | null = null;

export function proveFixedPointDomain(): PredicateDomain {
  if (cachedDomain) return cachedDomain;
  if (BARRIER_Y !== 1 || MODULUS !== 65536) throw new Error("fixed-point domain constants drifted");
  if (FIXED_POINT_FALSE_OPS !== 7 || FIXED_POINT_TRUE_OPS !== 9) throw new Error("fixed-point ledger length drifted");
  if (INTERSECTION_OPS !== 6 || INTERSECTION_LEDGER.length !== 6) throw new Error("intersection ledger drifted");
  let holds = 0;
  let only = -1;
  for (let residue = 0; residue < MODULUS; residue += 1) {
    const predicate = fixedPointPredicate(residue);
    const mapped = applyFixedPointPredicate(residue);
    const algebraic = ((residue * 2) & (MODULUS - 1)) === residue;
    if (predicate !== algebraic || mapped.predicate !== predicate) throw new Error("fixed-point predicate implementations disagree");
    if (predicate) {
      holds += 1;
      only = residue;
      if (mapped.ops !== FIXED_POINT_TRUE_OPS || mapped.value !== Math.floor(residue / 2)) {
        throw new Error("true-path contraction drifted");
      }
    } else if (mapped.ops !== FIXED_POINT_FALSE_OPS || mapped.value !== residue) {
      throw new Error("false path changed a residue or miscounted operations");
    }
    if (mapped.value !== residue) throw new Error("predicate-dependent fixed-point node is not an identity");
  }
  if (holds !== 1 || only !== 0) throw new Error("the predicate does not hold only at residue 0");
  const wide = applyIntersection(MODULUS - 1);
  if (wide.value !== 65534 || wide.ops !== INTERSECTION_OPS) throw new Error("intersection map drifted from V0.5");
  cachedDomain = {
    modulus: MODULUS,
    y: 1,
    residues_checked: MODULUS,
    residues_where_predicate_holds: holds,
    only_residue: only,
    identity_on_all_residues: true,
    false_path_ops: FIXED_POINT_FALSE_OPS,
    true_path_ops: FIXED_POINT_TRUE_OPS,
  };
  return cachedDomain;
}

export function assertMask(mask: number): void {
  if (!Number.isInteger(mask) || mask < NO_SITES_MASK || mask > ALL_SITES_MASK) {
    throw new Error("placement mask is outside 0..15");
  }
}

export function siteEnabled(mask: number, bit: number): boolean {
  assertMask(mask);
  return (mask & (1 << bit)) !== 0;
}

export function bondsForMask(mask: number): string[] {
  assertMask(mask);
  return PLACEMENT_SITES.filter((site) => siteEnabled(mask, site.bit)).map((site) => site.bondLabel);
}

export function siteForBond(bond: Bond): PlacementSite | null {
  return PLACEMENT_SITES.find((site) => (
    site.bond.a === bond.a
    && site.bond.b === bond.b
    && site.bond.aEdge === bond.aEdge
    && site.bond.bEdge === bond.bEdge
  )) ?? null;
}

export function outgoingNodeCost(state: VertexState, cell: number, mask: number): { readonly ops: number; readonly messages: number } {
  assertMask(mask);
  let ops = 0;
  let messages = 0;
  for (const site of PLACEMENT_SITES) {
    if (!siteEnabled(mask, site.bit)) continue;
    if (site.bond.a !== cell && site.bond.b !== cell) continue;
    const edge = site.bond.a === cell ? site.bond.aEdge : site.bond.bEdge;
    const payload = edgePayload(state, edge);
    const mapped = site.role === "intersection" ? applyIntersection(payload) : applyFixedPointPredicate(payload);
    ops += mapped.ops;
    messages += 1;
  }
  return { ops, messages };
}

export type NodePass = {
  readonly id: string;
  readonly role: "intersection" | "fixed-point";
  readonly enabled: boolean;
  readonly messagesTo: number;
  readonly messagesFrom: number;
  readonly ops: number;
};

export type SelectedExchange = {
  readonly received: number[][];
  readonly sendOps: readonly number[];
  readonly receiveOps: readonly number[];
  readonly directedMessages: readonly number[];
  readonly edgeNodeOpsByCell: readonly number[];
  readonly edgeNodeMessagesByCell: readonly number[];
  readonly nodes: readonly NodePass[];
};

export function exchangeSelected(states: readonly VertexState[], bonds: readonly Bond[], mask: number): SelectedExchange {
  proveFixedPointDomain();
  assertMask(mask);
  assertBondListIsTheClusterTetrahedron(bonds);
  if (states.length !== FOUR_CELL.cells) throw new Error("selected exchange requires the four cluster cells");
  const raw = exchangeOnBonds(states, bonds);
  const received = raw.received.map((list) => [...list]);
  const cursor = Array.from({ length: states.length }, () => 0);
  const edgeNodeOpsByCell = Array.from({ length: states.length }, () => 0);
  const edgeNodeMessagesByCell = Array.from({ length: states.length }, () => 0);
  const nodes = PLACEMENT_SITES.map((site) => ({
    id: site.id,
    role: site.role,
    enabled: siteEnabled(mask, site.bit),
    messagesTo: 0,
    messagesFrom: 0,
    ops: 0,
  }));
  for (const bond of bonds) {
    const site = siteForBond(bond);
    const enabled = site ? siteEnabled(mask, site.bit) : false;
    const indexAtB = cursor[bond.b]!;
    const indexAtA = cursor[bond.a]!;
    cursor[bond.b] = indexAtB + 1;
    cursor[bond.a] = indexAtA + 1;
    const rawAtB = received[bond.b]![indexAtB];
    const rawAtA = received[bond.a]![indexAtA];
    if (rawAtB === undefined || rawAtA === undefined) throw new Error("received residue cursor drifted from the bond list");
    const toB = !site || !enabled
      ? { value: rawAtB, ops: 0 }
      : site.role === "intersection"
        ? applyIntersection(rawAtB)
        : applyFixedPointPredicate(rawAtB);
    const toA = !site || !enabled
      ? { value: rawAtA, ops: 0 }
      : site.role === "intersection"
        ? applyIntersection(rawAtA)
        : applyFixedPointPredicate(rawAtA);
    received[bond.b]![indexAtB] = toB.value;
    received[bond.a]![indexAtA] = toA.value;
    if (site && enabled) {
      edgeNodeOpsByCell[bond.a] = (edgeNodeOpsByCell[bond.a] ?? 0) + toB.ops;
      edgeNodeOpsByCell[bond.b] = (edgeNodeOpsByCell[bond.b] ?? 0) + toA.ops;
      edgeNodeMessagesByCell[bond.a] = (edgeNodeMessagesByCell[bond.a] ?? 0) + 1;
      edgeNodeMessagesByCell[bond.b] = (edgeNodeMessagesByCell[bond.b] ?? 0) + 1;
      const bucket = nodes.find((item) => item.id === site.id);
      if (!bucket) throw new Error("node traffic bucket missing");
      bucket.messagesTo += 2;
      bucket.messagesFrom += 2;
      bucket.ops += toB.ops + toA.ops;
    } else if (toB.value !== rawAtB || toA.value !== rawAtA || toB.ops !== 0 || toA.ops !== 0) {
      throw new Error("a bond with no active node changed its residue or charged node operations");
    }
  }
  for (let cell = 0; cell < states.length; cell += 1) {
    if (cursor[cell] !== received[cell]!.length) throw new Error(`cell ${cell} residue cursor did not consume the exchange`);
    const expected = outgoingNodeCost(states[cell]!, cell, mask);
    if (edgeNodeOpsByCell[cell] !== expected.ops || edgeNodeMessagesByCell[cell] !== expected.messages) {
      throw new Error(`cell ${cell} edge-node cost does not match the sender ledger`);
    }
    const degree = FOUR_CELL.bonds.filter((bond) => bond.a === cell || bond.b === cell).length;
    if (raw.sendOps[cell] !== degree * SEND_OPS || raw.receiveOps[cell] !== degree * RECEIVE_OPS) {
      throw new Error(`cell ${cell} send or receive cost drifted`);
    }
  }
  const enabledCount = nodes.filter((node) => node.enabled).length;
  const through = nodes.reduce((total, node) => total + node.messagesTo, 0);
  if (through !== enabledCount * 2) throw new Error("enabled directed message count drifted");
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

/**
 * Virtual Silicon V0.8 inter-cluster routes.
 * The only channels are the six tetrahedral bonds. Any other route throws.
 * This module does not modify V0.7 and does not write Level 4.
 */
import { MODULUS } from "./cell";
import { FOUR_CELL, type Bond } from "./cluster-v04";
import { EDGE_COUNT, ROUTE_OPS, type ResidueHex } from "./tetrahedral-unit-v07";

export const INTER_CLUSTER_BOND_RULE =
  "The four Level 1 children sit on the four vertices of one tetrahedron. The six Level 2 bonds are the same index pairs as the V0.4 four-cell bonds: 0-1, 0-2, 0-3, 1-2, 1-3, and 2-3. Bond (a, b) carries child a's committed edge aEdge and child b's committed edge bEdge. Those edge indices are 0, 1, and 2. Each child's committed edges 3, 4, and 5 stay off the Level 2 bonds, which is the same incidence the V0.4 cell uses when edges 3, 4, and 5 stay inside the cell. The payload is the committed edge residue already published by commit. The parent does not read a vertex register, a face register, or any field outside the child interface. V0.7 Level 1 fold throws, so the delivered residue is accepted and counted, and it is not folded into the child outcome. The Level 2 aggregate still uses the committed edges and the committed outcome.";

export const INTER_CLUSTER_BONDS: readonly Bond[] = FOUR_CELL.bonds;

export type EdgeView = {
  readonly edges: ResidueHex;
};

export type RouteDirection = "ab" | "ba";

function sameBond(left: Bond, right: Bond): boolean {
  return left.a === right.a && left.b === right.b && left.aEdge === right.aEdge && left.bEdge === right.bEdge;
}

export function isDeclaredBond(bond: Bond): boolean {
  return INTER_CLUSTER_BONDS.some((item) => sameBond(item, bond));
}

function assertResidue(value: number): void {
  if (!Number.isInteger(value) || value < 0 || value >= MODULUS) throw new Error("inter-cluster residue is outside 0..65535");
}

/**
 * Deliver one directed message on a declared bond.
 * The four counted steps are the V0.7 route ledger: read the committed residue,
 * confirm the source edge, confirm the destination edge, and write the accept.
 * An undeclared bond throws before accept is called.
 */
export function deliverInterCluster(
  views: readonly EdgeView[],
  bond: Bond,
  direction: RouteDirection,
  accept: (edge: number, residue: number) => void,
): number {
  if (!isDeclaredBond(bond)) throw new Error(`undeclared inter-cluster route ${bond.a}-${bond.b} edges ${bond.aEdge},${bond.bEdge}`);
  const forward = direction === "ab";
  const sourceIndex = forward ? bond.a : bond.b;
  const destIndex = forward ? bond.b : bond.a;
  const sourceEdge = forward ? bond.aEdge : bond.bEdge;
  const destEdge = forward ? bond.bEdge : bond.aEdge;
  const source = views[sourceIndex];
  const destination = views[destIndex];
  if (!source || !destination) throw new Error("inter-cluster route is missing a committed child");
  let ops = 0;
  const residue = source.edges[sourceEdge]!;
  ops += 1;
  const sourceOk = sourceEdge === (forward ? bond.aEdge : bond.bEdge);
  ops += 1;
  const destOk = destEdge === (forward ? bond.bEdge : bond.aEdge) && destEdge >= 0 && destEdge < EDGE_COUNT;
  ops += 1;
  if (!sourceOk || !destOk) throw new Error("declared bond edge mismatch");
  assertResidue(residue);
  accept(destEdge, residue);
  ops += 1;
  if (ops !== ROUTE_OPS) throw new Error("inter-cluster route ledger drifted");
  return ops;
}

export function assertInterClusterBonds(): void {
  if (INTER_CLUSTER_BONDS.length !== 6) throw new Error("Level 2 has the six tetrahedral bonds");
  const pairs = INTER_CLUSTER_BONDS.map((bond) => `${bond.a}-${bond.b}:${bond.aEdge},${bond.bEdge}`).join(";");
  const expected = "0-1:0,0;0-2:1,0;0-3:2,0;1-2:1,1;1-3:2,1;2-3:2,2";
  if (pairs !== expected) throw new Error("inter-cluster bond table drifted");
  const used = new Set<string>();
  for (const bond of INTER_CLUSTER_BONDS) {
    used.add(`${bond.a}:${bond.aEdge}`);
    used.add(`${bond.b}:${bond.bEdge}`);
    if (bond.aEdge > 2 || bond.bEdge > 2) throw new Error("a Level 2 bond used edge 3, 4, or 5");
  }
  for (let child = 0; child < 4; child += 1) {
    for (let edge = 3; edge < 6; edge += 1) {
      if (used.has(`${child}:${edge}`)) throw new Error("edge 3, 4, or 5 was bonded");
    }
    const degree = [...used].filter((item) => item.startsWith(`${child}:`)).length;
    if (degree !== 3) throw new Error("each child bonds exactly three edges");
  }
}

export function assertUndeclaredRouteRejected(): { readonly rejected: true; readonly acceptCalls: 0 } {
  assertInterClusterBonds();
  let acceptCalls = 0;
  const views: EdgeView[] = [];
  let threw = false;
  try {
    deliverInterCluster(views, { a: 0, aEdge: 3, b: 1, bEdge: 3 }, "ab", () => {
      acceptCalls += 1;
    });
  } catch (error) {
    threw = error instanceof Error && error.message.startsWith("undeclared inter-cluster route");
  }
  if (!threw || acceptCalls !== 0) throw new Error("an undeclared inter-cluster route was not rejected");
  let fifth = false;
  try {
    deliverInterCluster(views, { a: 0, aEdge: 0, b: 4, bEdge: 0 }, "ab", () => {
      acceptCalls += 1;
    });
  } catch (error) {
    fifth = error instanceof Error && error.message.startsWith("undeclared inter-cluster route");
  }
  if (!fifth || acceptCalls !== 0) throw new Error("a route to a fifth child was not rejected");
  return { rejected: true, acceptCalls: 0 };
}

/**
 * TRC-1 — Tetrahedral Recursive Composition: the tetrahedron contract and its two composition operators.
 *
 * Contract. A unit has a level k (its type T_k), a value (a 4x4 matrix over Z_p: the transformation the unit applies),
 * a span (how many leaves it covers) and a provenance hash (sha256 Merkle digest of its structure). A level-0 unit is a
 * leaf (one library token). A tetrahedron has exactly four VERTICES (four units of one level k, in order) and six EDGES
 * (i, j), i < j: edge (i, j) carries the ordered partial product of vertices i..j. Three edges are materialized when the
 * unit is built (01, 23, 03); the other three (12, 02, 13) are derived on demand.
 *
 * The owner gave the operators only as notation. OUR INTERPRETATION (stated as an interpretation, fixed in the prereg):
 *  - "y,x + y,x = z" — PROMOTION (type-changing). A comma pair is an ordered pair of same-level units, i.e. one edge.
 *    Two ordered pairs, (v0, v1) and (v2, v3), together provide the four vertices of a tetrahedron; their composition is
 *    a NEW type z = T_(k+1). The result symbol z (a new letter) is read as the decisive signal: the type changes.
 *    Materialized edges: e01 = v0*v1 and e23 = v2*v3 (the two pairs), e03 = e01*e23 (the unit's value).
 *  - "x,y + x,y = x′" — CLOSURE (type-preserving). Two units of the same type x compose into a refined unit x′ of the
 *    SAME type T_k (the primed same letter is read as: same type, refined): value = a*b, span = span(a) + span(b).
 *    Closure is how a structure that stops promoting at depth d folds its level-d units (see stopping depth).
 *  The letter order inside the pairs (y,x vs x,y) is read as operand order: both operators are order-sensitive and
 *  never reorder their operands (matrix products do not commute).
 *
 * Recursion: promotion applies unchanged at every level (T0 -> T1 -> T2 -> ...); there is no four-cell or sixteen-cell
 * limit (tests go to depth 12). Software operation counts and wall-clock only; no hardware claim.
 */
import { hash } from "node:crypto";
import { LIBRARY_ID_TRC1, MOD_TRC1, OpsTRC1, generatorTRC1, identityTRC1, leafMatrixTRC1, matEqTRC1, matMulTRC1, matVecTRC1, type MatTRC1 } from "./algebra-trc1";

export const EDGES_TRC1: readonly (readonly [number, number])[] = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
export const MATERIALIZED_EDGES_TRC1 = ["01", "23", "03"] as const;
export const DERIVED_EDGES_TRC1 = ["12", "02", "13"] as const;

export type LeafTRC1 = { readonly kind: "leaf"; readonly level: 0; readonly type: "T0"; readonly token: number; readonly value: MatTRC1; readonly span: 1; readonly provenance: string };
export type TetTRC1 = {
  readonly kind: "tet"; readonly level: number; readonly type: string;
  readonly vertices: readonly [UnitTRC1, UnitTRC1, UnitTRC1, UnitTRC1];
  readonly edges: { readonly e01: MatTRC1; readonly e23: MatTRC1; readonly e03: MatTRC1 };
  readonly value: MatTRC1; readonly span: number; readonly provenance: string;
};
export type ClosedTRC1 = { readonly kind: "closed"; readonly level: number; readonly type: string; readonly parts: readonly [UnitTRC1, UnitTRC1]; readonly value: MatTRC1; readonly span: number; readonly provenance: string };
export type UnitTRC1 = LeafTRC1 | TetTRC1 | ClosedTRC1;

const sha = (s: string) => hash("sha256", s, "hex");
export const typeOfLevelTRC1 = (level: number) => `T${level}`;
export const leafProvenanceTRC1 = (token: number) => sha(`leaf|${LIBRARY_ID_TRC1}|${token}`);
export const tetProvenanceTRC1 = (level: number, children: readonly string[]) => sha(`tet|${level}|${children.join("|")}`);
export const closedProvenanceTRC1 = (level: number, a: string, b: string) => sha(`closed|${level}|${a}|${b}`);

export function leafTRC1(token: number, ops?: OpsTRC1): LeafTRC1 {
  return { kind: "leaf", level: 0, type: "T0", token, value: leafMatrixTRC1(token, ops), span: 1, provenance: leafProvenanceTRC1(token) };
}

/** The arithmetic of promotion on raw values (used by every recursive arm, so arms and the typed contract share one operator). */
export function promoteValuesTRC1(v0: MatTRC1, v1: MatTRC1, v2: MatTRC1, v3: MatTRC1, ops?: OpsTRC1): { e01: MatTRC1; e23: MatTRC1; e03: MatTRC1 } {
  const e01 = matMulTRC1(v0, v1, ops);
  const e23 = matMulTRC1(v2, v3, ops);
  const e03 = matMulTRC1(e01, e23, ops);
  if (ops) ops.coord += 5; // four child handles read, one unit handle written
  return { e01, e23, e03 };
}

/** Closure on raw values. */
export function closeValuesTRC1(a: MatTRC1, b: MatTRC1, ops?: OpsTRC1): MatTRC1 {
  if (ops) ops.coord += 3;
  return matMulTRC1(a, b, ops);
}

/** Promotion "y,x + y,x = z": two ordered pairs of level-k units -> one level-(k+1) tetrahedron. */
export function promoteTRC1(pairA: readonly [UnitTRC1, UnitTRC1], pairB: readonly [UnitTRC1, UnitTRC1], ops?: OpsTRC1): TetTRC1 {
  const v = [pairA[0], pairA[1], pairB[0], pairB[1]] as const;
  const k = v[0].level;
  if (v.some((u) => u.level !== k || u.type !== typeOfLevelTRC1(k))) throw new Error("promotion needs four vertices of one level and type");
  const { e01, e23, e03 } = promoteValuesTRC1(v[0].value, v[1].value, v[2].value, v[3].value, ops);
  return { kind: "tet", level: k + 1, type: typeOfLevelTRC1(k + 1), vertices: v, edges: { e01, e23, e03 }, value: e03, span: v.reduce((s, u) => s + u.span, 0), provenance: tetProvenanceTRC1(k + 1, v.map((u) => u.provenance)) };
}

/** Closure "x,y + x,y = x′": two units of the same type -> a refined unit of that same type. */
export function closeTRC1(a: UnitTRC1, b: UnitTRC1, ops?: OpsTRC1): ClosedTRC1 {
  if (a.level !== b.level || a.type !== b.type) throw new Error("closure needs two operands of one type");
  return { kind: "closed", level: a.level, type: a.type, parts: [a, b], value: closeValuesTRC1(a.value, b.value, ops), span: a.span + b.span, provenance: closedProvenanceTRC1(a.level, a.provenance, b.provenance) };
}

/** Edge (i, j) of a tetrahedron: the ordered partial product of vertices i..j (materialized or derived). */
export function edgeTRC1(t: TetTRC1, i: number, j: number, ops?: OpsTRC1): MatTRC1 {
  if (!(i >= 0 && i < j && j <= 3)) throw new Error("edge (i, j) needs 0 <= i < j <= 3");
  const key = `${i}${j}`;
  if (key === "01") return t.edges.e01;
  if (key === "23") return t.edges.e23;
  if (key === "03") return t.edges.e03;
  if (key === "12") return matMulTRC1(t.vertices[1].value, t.vertices[2].value, ops);
  if (key === "02") return matMulTRC1(t.edges.e01, t.vertices[2].value, ops);
  return matMulTRC1(t.vertices[1].value, t.edges.e23, ops); // 13
}

const randomVector = (rng: () => number) => Float64Array.from({ length: 4 }, () => (rng() % (MOD_TRC1 - 1)) + 1);

/**
 * Independent one-level check of a unit (a different association than the one that built it):
 *  tetrahedron: value*r == v0*(v1*(v2*(v3*r)))  (Freivalds-style; a wrong value passes with probability <= 1/p per vector)
 *  closure:     value*r == a*(b*r)
 *  leaf:        value*(G*r) == G*(value*r)      (a power of G commutes with G: a necessary condition, cheap; detects corruption)
 */
export function verifyUnitTRC1(u: UnitTRC1, rng: () => number, ops?: OpsTRC1): boolean {
  const r = randomVector(rng);
  if (u.kind === "tet") {
    let y: Float64Array<ArrayBufferLike> = r;
    for (let i = 3; i >= 0; i -= 1) y = matVecTRC1(u.vertices[i]!.value, y, ops);
    return matEqTRC1(matVecTRC1(u.value, r, ops), y);
  }
  if (u.kind === "closed") return matEqTRC1(matVecTRC1(u.value, r, ops), matVecTRC1(u.parts[0].value, matVecTRC1(u.parts[1].value, r, ops), ops));
  return verifyLeafValueTRC1(u.token, u.value, r, ops);
}

export function verifyLeafValueTRC1(token: number, value: MatTRC1, r: Float64Array, ops?: OpsTRC1): boolean {
  const g = leafGeneratorCache(token);
  return matEqTRC1(matVecTRC1(value, matVecTRC1(g, r, ops), ops), matVecTRC1(g, matVecTRC1(value, r, ops), ops));
}
const genCache = new Map<number, MatTRC1>();
function leafGeneratorCache(token: number): MatTRC1 {
  let g = genCache.get(token);
  if (!g) { g = generatorTRC1(token); genCache.set(token, g); }
  return g;
}

/**
 * Build the recursive structure of a 4^L-leaf sequence with stopping depth d (0 <= d <= L): promote level by level up to
 * level d through the same interface, then fold the level-d units left to right by closure. No reuse (every node built).
 */
export function buildTreeTRC1(tokens: ArrayLike<number>, depth: number, ops?: OpsTRC1): UnitTRC1 {
  const n = tokens.length;
  const L = Math.round(Math.log(n) / Math.log(4));
  if (4 ** L !== n) throw new Error("the sequence length must be 4^L");
  if (!(depth >= 0 && depth <= L)) throw new Error("stopping depth must be in 0..L");
  const leafCache = new Map<number, LeafTRC1>();
  let units: UnitTRC1[] = Array.from({ length: n }, (_, i) => {
    const t = tokens[i]!;
    let leaf = leafCache.get(t);
    if (!leaf) { leaf = leafTRC1(t, ops); leafCache.set(t, leaf); }
    return leaf;
  });
  for (let level = 0; level < depth; level += 1) {
    const next: UnitTRC1[] = [];
    for (let i = 0; i < units.length; i += 4) next.push(promoteTRC1([units[i]!, units[i + 1]!], [units[i + 2]!, units[i + 3]!], ops));
    units = next;
  }
  let acc = units[0]!;
  for (let i = 1; i < units.length; i += 1) acc = closeTRC1(acc, units[i]!, ops);
  return acc;
}

/** Reconstruct the leaf sequence from a structure (the structural reconstruction guarantee). */
export function expandTRC1(u: UnitTRC1): Uint8Array {
  const out: number[] = [];
  const stack: UnitTRC1[] = [u];
  while (stack.length) {
    const x = stack.pop()!;
    if (x.kind === "leaf") out.push(x.token);
    else if (x.kind === "tet") for (let i = 3; i >= 0; i -= 1) stack.push(x.vertices[i]!);
    else { stack.push(x.parts[1]); stack.push(x.parts[0]); }
  }
  return Uint8Array.from(out);
}

export const identityUnitValueTRC1 = identityTRC1;

/**
 * TRC-1 compression operator: a compact, traceable representation of a 4^L-leaf structure with a lossless reconstruction
 * guarantee. Up to the stopping depth d, every level is hash-consed: identical four-vertex tuples of the level beneath
 * share ONE unit id (a DAG of unique units). Above d the level-d unit sequence (the "top") is kept in order and is folded
 * by closure. Reconstruction expands the DAG back to the exact leaf sequence (bit-exact: lossless). Provenance: a sha256
 * Merkle digest per unique unit (from its children's digests) and a root digest over the top sequence.
 * Every level compresses the level beneath through the same step (internLevelTRC1); there is no depth limit.
 */
import { hash } from "node:crypto";
import { OpsTRC1, identityTRC1, leafMatrixTRC1, type MatTRC1 } from "./algebra-trc1";
import { closeValuesTRC1, leafProvenanceTRC1, promoteValuesTRC1, tetProvenanceTRC1 } from "./tetra-trc1";

export type CompressedTRC1 = {
  readonly n: number;
  readonly L: number;
  readonly depth: number;
  /** unique leaf tokens in first-appearance order (level-0 ids index this) */
  readonly leafTokens: Uint8Array;
  /** levels[l-1]: the four child ids (level l-1) of every unique level-l unit, flattened */
  readonly levels: Int32Array[];
  /** the level-d id sequence (length n / 4^d) */
  readonly top: Int32Array;
  /** observed duplicate ratio 1 - unique/total of each promoted level */
  readonly ratios: number[];
};

const B24 = 16777216;

/** One compression step: intern the four-tuples of a level's id sequence. Returns the next level's ids, the unique tuples and the duplicate ratio. */
export function internLevelTRC1(ids: Int32Array, ops?: OpsTRC1): { next: Int32Array; children: Int32Array; unique: number; ratio: number } {
  const T = ids.length / 4;
  const next = new Int32Array(T);
  const ch: number[] = [];
  let unique = 0;
  let K = 0;
  for (let i = 0; i < ids.length; i += 1) if (ids[i]! >= K) K = ids[i]! + 1;
  if (K * K * K * K <= Number.MAX_SAFE_INTEGER) {
    // exact single numeric key ((a*K + b)*K + c)*K + d (< 2^53)
    const map = new Map<number, number>();
    for (let i = 0; i < T; i += 1) {
      const a = ids[4 * i]!, b = ids[4 * i + 1]!, c = ids[4 * i + 2]!, d = ids[4 * i + 3]!;
      const key = ((a * K + b) * K + c) * K + d;
      let id = map.get(key);
      if (id === undefined) { id = unique; unique += 1; map.set(key, id); ch.push(a, b, c, d); }
      next[i] = id;
    }
  } else {
    const outer = new Map<number, Map<number, number>>();
    for (let i = 0; i < T; i += 1) {
      const a = ids[4 * i]!, b = ids[4 * i + 1]!, c = ids[4 * i + 2]!, d = ids[4 * i + 3]!;
      const k1 = a * B24 + b, k2 = c * B24 + d;
      let inner = outer.get(k1);
      if (!inner) { inner = new Map<number, number>(); outer.set(k1, inner); }
      let id = inner.get(k2);
      if (id === undefined) { id = unique; unique += 1; inner.set(k2, id); ch.push(a, b, c, d); }
      next[i] = id;
    }
  }
  if (ops) { ops.cmp += T; ops.coord += 5 * T; }
  return { next, children: Int32Array.from(ch), unique, ratio: T === 0 ? 0 : 1 - unique / T };
}

/** Level-0 interning: unique tokens (first appearance) and the per-position level-0 ids. */
export function internLeavesTRC1(tokens: ArrayLike<number>, ops?: OpsTRC1): { ids: Int32Array; leafTokens: Uint8Array } {
  const idOf = new Int32Array(256).fill(-1);
  const leaf: number[] = [];
  const ids = new Int32Array(tokens.length);
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i]!;
    let id = idOf[t]!;
    if (id < 0) { id = leaf.length; idOf[t] = id; leaf.push(t); }
    ids[i] = id;
  }
  if (ops) ops.cmp += tokens.length;
  return { ids, leafTokens: Uint8Array.from(leaf) };
}

export const levelsOfTRC1 = (n: number) => {
  const L = Math.round(Math.log(n) / Math.log(4));
  if (4 ** L !== n) throw new Error("the sequence length must be 4^L");
  return L;
};

/** Compress to a fixed stopping depth d. */
export function compressTRC1(tokens: ArrayLike<number>, depth: number, ops?: OpsTRC1): CompressedTRC1 {
  const L = levelsOfTRC1(tokens.length);
  if (!(depth >= 0 && depth <= L)) throw new Error("stopping depth must be in 0..L");
  const { ids, leafTokens } = internLeavesTRC1(tokens, ops);
  let cur = ids;
  const levels: Int32Array[] = [];
  const ratios: number[] = [];
  for (let l = 1; l <= depth; l += 1) {
    const s = internLevelTRC1(cur, ops);
    levels.push(s.children); ratios.push(s.ratio); cur = s.next;
  }
  return { n: tokens.length, L, depth, leafTokens, levels, top: cur, ratios };
}

/** Lossless reconstruction: expand the top sequence through every level back to the leaf tokens. */
export function reconstructTRC1(c: CompressedTRC1, ops?: OpsTRC1): Uint8Array {
  let cur = c.top;
  for (let l = c.depth; l >= 1; l -= 1) {
    const ch = c.levels[l - 1]!;
    const out = new Int32Array(cur.length * 4);
    for (let i = 0; i < cur.length; i += 1) { const id = cur[i]!; out[4 * i] = ch[4 * id]!; out[4 * i + 1] = ch[4 * id + 1]!; out[4 * i + 2] = ch[4 * id + 2]!; out[4 * i + 3] = ch[4 * id + 3]!; }
    if (ops) ops.mem += 4 * cur.length;
    cur = out;
  }
  const t = new Uint8Array(cur.length);
  for (let i = 0; i < cur.length; i += 1) t[i] = c.leafTokens[cur[i]!]!;
  if (ops) ops.mem += cur.length;
  return t;
}

/** Provenance: sha256 Merkle digest of every unique unit per level, and the root digest. */
export function provenanceTRC1(c: CompressedTRC1, ops?: OpsTRC1): { nodes: string[][]; root: string } {
  const nodes: string[][] = [Array.from(c.leafTokens, (t) => leafProvenanceTRC1(t))];
  for (let l = 1; l <= c.depth; l += 1) {
    const ch = c.levels[l - 1]!;
    const below = nodes[l - 1]!;
    const here: string[] = [];
    for (let i = 0; i < ch.length; i += 4) here.push(tetProvenanceTRC1(l, [below[ch[i]!]!, below[ch[i + 1]!]!, below[ch[i + 2]!]!, below[ch[i + 3]!]!]));
    nodes.push(here);
  }
  if (ops) ops.hash += nodes.reduce((s, x) => s + x.length, 0) + 1;
  return { nodes, root: merkleRootTRC1(c.depth, c.n, nodes[c.depth]!, c.top) };
}

/** Root digest: H(depth, n, H(the top level's unique-unit digests in id order), H(the top id sequence bytes)). */
export function merkleRootTRC1(depth: number, n: number, topUnique: readonly string[], top: Int32Array): string {
  const u = hash("sha256", topUnique.join(""), "hex");
  const t = hash("sha256", Buffer.from(top.buffer, top.byteOffset, top.byteLength), "hex");
  return hash("sha256", `root|${depth}|${n}|${u}|${t}`, "hex");
}

export function compressionRatioTRC1(c: CompressedTRC1): number {
  return c.n / (c.leafTokens.length + c.levels.reduce((s, x) => s + x.length, 0) + c.top.length);
}

/** Evaluate a compressed structure: each unique unit once (promotion), then fold the top by closure. */
export function evaluateCompressedTRC1(c: CompressedTRC1, ops?: OpsTRC1): MatTRC1 {
  let vals: MatTRC1[] = Array.from(c.leafTokens, (t) => leafMatrixTRC1(t, ops));
  for (let l = 1; l <= c.depth; l += 1) {
    const ch = c.levels[l - 1]!;
    const next: MatTRC1[] = [];
    for (let i = 0; i < ch.length; i += 4) next.push(promoteValuesTRC1(vals[ch[i]!]!, vals[ch[i + 1]!]!, vals[ch[i + 2]!]!, vals[ch[i + 3]!]!, ops).e03);
    vals = next;
  }
  let acc = c.top.length ? vals[c.top[0]!]! : identityTRC1();
  for (let i = 1; i < c.top.length; i += 1) acc = closeValuesTRC1(acc, vals[c.top[i]!]!, ops);
  return acc;
}

/**
 * TRC-1 algebra: 4x4 matrices over the prime field Z_p (p = 67108859 < 2^26, so every product of two residues is an
 * exact double below 2^52). The workload contract's arithmetic. Every primitive operation can be counted (OpsTRC1).
 * An independent BigInt implementation (different code path, different association order) serves as the correctness
 * oracle. Software operation counts and wall-clock only; no hardware claim.
 */
import { createHash } from "node:crypto";

export const MOD_TRC1 = 67108859;
export const DIM_TRC1 = 4;
export type MatTRC1 = Float64Array;

/** Counted primitive operations (each field multiply, add, reduction; coordination = child-handle moves; memory = record words moved; hash = digest calls). */
export class OpsTRC1 {
  mul = 0;
  add = 0;
  mod = 0;
  coord = 0;
  mem = 0;
  hash = 0;
  cmp = 0;
  arithmetic(): number { return this.mul + this.add + this.mod; }
  total(): number { return this.mul + this.add + this.mod + this.coord + this.mem + this.hash + this.cmp; }
  plus(o: OpsTRC1): void { this.mul += o.mul; this.add += o.add; this.mod += o.mod; this.coord += o.coord; this.mem += o.mem; this.hash += o.hash; this.cmp += o.cmp; }
  snapshot() { return { mul: this.mul, add: this.add, mod: this.mod, coord: this.coord, mem: this.mem, hash: this.hash, cmp: this.cmp, total: this.total() }; }
}
export type OpsSnapshotTRC1 = ReturnType<OpsTRC1["snapshot"]>;

export function identityTRC1(): MatTRC1 {
  const m = new Float64Array(16);
  m[0] = 1; m[5] = 1; m[10] = 1; m[15] = 1;
  return m;
}

/** c = a * b mod p. Counted: 64 multiplies, 48 adds, 80 reductions (each product is reduced so that the sum of four stays exact below 2^53, then each entry once). */
export function matMulTRC1(a: MatTRC1, b: MatTRC1, ops?: OpsTRC1): MatTRC1 {
  const c = new Float64Array(16);
  const p = MOD_TRC1;
  for (let i = 0; i < 4; i += 1) {
    const a0 = a[i * 4]!, a1 = a[i * 4 + 1]!, a2 = a[i * 4 + 2]!, a3 = a[i * 4 + 3]!;
    for (let j = 0; j < 4; j += 1) {
      c[i * 4 + j] = ((((a0 * b[j]!) % p) + ((a1 * b[4 + j]!) % p) + ((a2 * b[8 + j]!) % p) + ((a3 * b[12 + j]!) % p)) % p);
    }
  }
  if (ops) { ops.mul += 64; ops.add += 48; ops.mod += 80; }
  return c;
}

/** y = a * v mod p. Counted: 16 multiplies, 12 adds, 20 reductions. */
export function matVecTRC1(a: MatTRC1, v: Float64Array, ops?: OpsTRC1): Float64Array {
  const y = new Float64Array(4);
  const p = MOD_TRC1;
  for (let i = 0; i < 4; i += 1) y[i] = ((((a[i * 4]! * v[0]!) % p) + ((a[i * 4 + 1]! * v[1]!) % p) + ((a[i * 4 + 2]! * v[2]!) % p) + ((a[i * 4 + 3]! * v[3]!) % p)) % p);
  if (ops) { ops.mul += 16; ops.add += 12; ops.mod += 20; }
  return y;
}

export function matEqTRC1(a: ArrayLike<number>, b: ArrayLike<number>): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

export const matHashTRC1 = (m: ArrayLike<number>) => createHash("sha256").update(Array.from(m).join(",")).digest("hex");

/** splitmix32-style deterministic PRNG (uint32 stream). */
export function prngTRC1(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
  };
}

/** The declared leaf library (contract constant, not a seed): 64 generator matrices G_t and odd exponents E_t. */
export const LIBRARY_SIZE_TRC1 = 64;
export const LIBRARY_ID_TRC1 = "trc1-leaf-library-v1";
const LIBRARY_SALT = 0x7a1c0de5; // constant of the library definition
export function generatorTRC1(token: number): MatTRC1 {
  const r = prngTRC1(LIBRARY_SALT ^ Math.imul(token + 1, 0x27d4eb2d));
  const g = new Float64Array(16);
  for (let i = 0; i < 16; i += 1) g[i] = r() % MOD_TRC1;
  return g;
}
export const exponentTRC1 = (token: number) => 262145 + 14 * token; // odd, 2^18 + 1 + 14t: 18 squarings + popcount multiplies

/** Leaf kernel: G_t^E_t mod p by square-and-multiply (left-to-right). Counted. */
export function leafMatrixTRC1(token: number, ops?: OpsTRC1): MatTRC1 {
  if (!Number.isInteger(token) || token < 0 || token >= LIBRARY_SIZE_TRC1) throw new Error(`token ${token} outside the library`);
  const g = generatorTRC1(token);
  const e = exponentTRC1(token);
  let acc = identityTRC1();
  for (let bit = 31 - Math.clz32(e); bit >= 0; bit -= 1) {
    acc = matMulTRC1(acc, acc, ops);
    if ((e >>> bit) & 1) acc = matMulTRC1(acc, g, ops);
  }
  return acc;
}

// ------------------------------------------------------------------ independent BigInt oracle (different code path)
const P = BigInt(MOD_TRC1);
export function matMulBigTRC1(a: readonly bigint[], b: readonly bigint[]): bigint[] {
  const c: bigint[] = new Array<bigint>(16).fill(BigInt(0));
  for (let i = 0; i < 4; i += 1) for (let j = 0; j < 4; j += 1) {
    let s = BigInt(0);
    for (let k = 0; k < 4; k += 1) s += a[i * 4 + k]! * b[k * 4 + j]!;
    c[i * 4 + j] = s % P;
  }
  return c;
}
const identityBig = (): bigint[] => Array.from({ length: 16 }, (_, i) => BigInt(i % 5 === 0 ? 1 : 0));
/** BigInt leaf kernel by right-to-left binary exponentiation (a different association than the Number kernel). */
export function leafMatrixBigTRC1(token: number): bigint[] {
  let base = Array.from(generatorTRC1(token), (x) => BigInt(x));
  let e = exponentTRC1(token);
  let acc = identityBig();
  while (e > 0) {
    if (e & 1) acc = matMulBigTRC1(acc, base);
    base = matMulBigTRC1(base, base);
    e >>>= 1;
  }
  return acc;
}
export const bigToMatTRC1 = (m: readonly bigint[]) => Float64Array.from(m, (x) => Number(x));
/** Correctness oracle: strict left-to-right BigInt product of the expanded leaf sequence (no reuse beyond the per-token kernel). */
export function oracleProductTRC1(tokens: ArrayLike<number>): bigint[] {
  const leaves = new Map<number, bigint[]>();
  let acc = identityBig();
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i]!;
    let m = leaves.get(t);
    if (!m) { m = leafMatrixBigTRC1(t); leaves.set(t, m); }
    acc = matMulBigTRC1(acc, m);
  }
  return acc;
}

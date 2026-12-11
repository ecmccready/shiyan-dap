/**
 * Aethel Node v1.0 — deterministic CPU workload families, their strategies (arms), complexity models and correctness
 * certificates. Every input is generated from a seed, every arm of a family returns a bit-identical Int32Array for the
 * same input (integer arithmetic wrapping mod 2^32, or exact arithmetic mod a prime below 2^24), so outputs can be compared
 * by SHA-256. The "unsafe" arms exist only so the acceptance drive can inject a well-formed but wrong reuse entry; they are
 * never offered as candidates.
 */
import { makeRng, subSeed } from "./rng";

export type FamilyId = "int-matmul" | "int-gram" | "int-sort" | "modp-convolution" | "modp-poly-square";
export type KernelClass = "dense-linear-algebra" | "ordering" | "modular-polynomial";
export type SizeClass = "S" | "M" | "L";
export type SortDistribution = "uniform" | "few-unique" | "nearly-sorted";
export type ArmRole = "baseline" | "row-stream" | "transpose" | "blocked" | "typed-native" | "radix" | "divide-conquer-32" | "divide-conquer-64" | "unsafe";

export type LeafSpec = { readonly family: FamilyId; readonly size: number; readonly seed: number; readonly distribution?: SortDistribution };

export type WorkloadInput =
  | { readonly kind: "matrix-pair"; readonly n: number; readonly a: Int32Array; readonly b: Int32Array }
  | { readonly kind: "matrix"; readonly n: number; readonly a: Int32Array }
  | { readonly kind: "vector"; readonly data: Int32Array }
  | { readonly kind: "poly-pair"; readonly a: Int32Array; readonly b: Int32Array }
  | { readonly kind: "poly"; readonly a: Int32Array };

export type ArmSpec = { readonly id: string; readonly role: ArmRole; readonly run: (input: WorkloadInput) => Int32Array };

export type FamilySpec = {
  readonly id: FamilyId;
  readonly kernelClass: KernelClass;
  readonly description: string;
  readonly baselineArm: string;
  readonly arms: readonly ArmSpec[];
  readonly unsafeArm: ArmSpec;
  /** Family whose verified experience may be transferred here (cross-environment transfer), if one. */
  readonly transferSource: FamilyId | null;
  readonly sizeClass: (size: number) => SizeClass;
  /** Baseline complexity model: operation count used by characterization and by the frozen cost predictor. */
  readonly ops: (size: number) => number;
  readonly bytes: (size: number) => number;
  readonly generate: (leaf: LeafSpec) => WorkloadInput;
  /** Correctness certificate on the full output (cheap, probabilistic where stated). */
  readonly certificate: (input: WorkloadInput, output: Int32Array, seed: number) => boolean;
  readonly certificateNote: string;
  /** Small probe instance used for bit-exact equivalence of an arm against the baseline arm. */
  readonly probe: (seed: number) => LeafSpec;
};

/** Prime modulus below 2^24, so products stay below 2^48 and are exact in IEEE doubles. */
export const MOD_P = 16777213;

function fail(msg: string): never {
  throw new Error(msg);
}

function asPair(input: WorkloadInput): { n: number; a: Int32Array; b: Int32Array } {
  if (input.kind !== "matrix-pair") fail(`expected matrix-pair, got ${input.kind}`);
  return input;
}
function asMatrix(input: WorkloadInput): { n: number; a: Int32Array } {
  if (input.kind !== "matrix") fail(`expected matrix, got ${input.kind}`);
  return input;
}
function asVector(input: WorkloadInput): Int32Array {
  if (input.kind !== "vector") fail(`expected vector, got ${input.kind}`);
  return input.data;
}
function asPolyPair(input: WorkloadInput): { a: Int32Array; b: Int32Array } {
  if (input.kind === "poly-pair") return input;
  if (input.kind === "poly") return { a: input.a, b: input.a };
  return fail(`expected poly input, got ${input.kind}`);
}

// ---------- dense integer matrix multiply C = A·B (wrapping mod 2^32) ----------
function mmIjk(n: number, a: Int32Array, b: Int32Array): Int32Array {
  const c = new Int32Array(n * n);
  for (let i = 0; i < n; i += 1) {
    const ai = i * n;
    for (let j = 0; j < n; j += 1) {
      let acc = 0;
      for (let k = 0; k < n; k += 1) acc = (acc + Math.imul(a[ai + k], b[k * n + j])) | 0;
      c[ai + j] = acc;
    }
  }
  return c;
}
function mmIkj(n: number, a: Int32Array, b: Int32Array, kLimit = n): Int32Array {
  const c = new Int32Array(n * n);
  for (let i = 0; i < n; i += 1) {
    const ci = i * n;
    for (let k = 0; k < kLimit; k += 1) {
      const aik = a[ci + k];
      const bk = k * n;
      for (let j = 0; j < n; j += 1) c[ci + j] = (c[ci + j] + Math.imul(aik, b[bk + j])) | 0;
    }
  }
  return c;
}
function transpose(n: number, m: Int32Array): Int32Array {
  const t = new Int32Array(n * n);
  for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) t[j * n + i] = m[i * n + j];
  return t;
}
function mmTransposed(n: number, a: Int32Array, bt: Int32Array): Int32Array {
  const c = new Int32Array(n * n);
  for (let i = 0; i < n; i += 1) {
    const ai = i * n;
    for (let j = 0; j < n; j += 1) {
      const bj = j * n;
      let acc = 0;
      for (let k = 0; k < n; k += 1) acc = (acc + Math.imul(a[ai + k], bt[bj + k])) | 0;
      c[ai + j] = acc;
    }
  }
  return c;
}
function mmBlocked(n: number, a: Int32Array, b: Int32Array, tile = 32): Int32Array {
  const c = new Int32Array(n * n);
  for (let ii = 0; ii < n; ii += tile) {
    const iMax = Math.min(ii + tile, n);
    for (let kk = 0; kk < n; kk += tile) {
      const kMax = Math.min(kk + tile, n);
      for (let jj = 0; jj < n; jj += tile) {
        const jMax = Math.min(jj + tile, n);
        for (let i = ii; i < iMax; i += 1) {
          const ci = i * n;
          for (let k = kk; k < kMax; k += 1) {
            const aik = a[ci + k];
            const bk = k * n;
            for (let j = jj; j < jMax; j += 1) c[ci + j] = (c[ci + j] + Math.imul(aik, b[bk + j])) | 0;
          }
        }
      }
    }
  }
  return c;
}
/** y = M·x (wrapping). */
function matVec(n: number, m: Int32Array, x: Int32Array): Int32Array {
  const y = new Int32Array(n);
  for (let i = 0; i < n; i += 1) {
    let acc = 0;
    const mi = i * n;
    for (let k = 0; k < n; k += 1) acc = (acc + Math.imul(m[mi + k], x[k])) | 0;
    y[i] = acc;
  }
  return y;
}
/** y = Mᵀ·x (wrapping). */
function matTVec(n: number, m: Int32Array, x: Int32Array): Int32Array {
  const y = new Int32Array(n);
  for (let k = 0; k < n; k += 1) {
    const xk = x[k];
    const mk = k * n;
    for (let i = 0; i < n; i += 1) y[i] = (y[i] + Math.imul(m[mk + i], xk)) | 0;
  }
  return y;
}
function eqInt(x: Int32Array, y: Int32Array): boolean {
  if (x.length !== y.length) return false;
  for (let i = 0; i < x.length; i += 1) if (x[i] !== y[i]) return false;
  return true;
}
/** Freivalds over Z/2^32 with 0/1 vectors (per-round false accept at most 1/2) plus exact recomputation of sampled entries. */
function freivalds(n: number, apply: (x: Int32Array) => Int32Array, c: Int32Array, entry: (i: number, j: number) => number, seed: number, rounds = 6, samples = 8): boolean {
  if (c.length !== n * n) return false;
  const rng = makeRng(seed);
  for (let r = 0; r < rounds; r += 1) {
    const x = new Int32Array(n);
    for (let i = 0; i < n; i += 1) x[i] = rng.nextU32() & 1;
    if (!eqInt(apply(x), matVec(n, c, x))) return false;
  }
  for (let s = 0; s < samples; s += 1) {
    const i = rng.int(0, n - 1), j = rng.int(0, n - 1);
    if ((c[i * n + j] | 0) !== (entry(i, j) | 0)) return false;
  }
  return true;
}
function randomMatrix(n: number, seed: number): Int32Array {
  const rng = makeRng(seed);
  const m = new Int32Array(n * n);
  for (let i = 0; i < m.length; i += 1) m[i] = rng.int(-50000, 50000);
  return m;
}

// ---------- sorting of Int32 vectors ----------
function sortComparator(data: Int32Array): Int32Array {
  const arr = Array.from(data);
  arr.sort((x, y) => x - y);
  return Int32Array.from(arr);
}
function sortTyped(data: Int32Array): Int32Array {
  return data.slice().sort();
}
function sortRadix(data: Int32Array): Int32Array {
  const n = data.length;
  let src = new Uint32Array(n);
  let dst = new Uint32Array(n);
  for (let i = 0; i < n; i += 1) src[i] = (data[i] ^ 0x80000000) >>> 0;
  const count = new Uint32Array(256);
  for (let shift = 0; shift < 32; shift += 8) {
    count.fill(0);
    for (let i = 0; i < n; i += 1) count[(src[i] >>> shift) & 255] += 1;
    let sum = 0;
    for (let d = 0; d < 256; d += 1) { const c = count[d]; count[d] = sum; sum += c; }
    for (let i = 0; i < n; i += 1) { const v = src[i]; const d = (v >>> shift) & 255; dst[count[d]] = v; count[d] += 1; }
    const t = src; src = dst; dst = t;
  }
  const out = new Int32Array(n);
  for (let i = 0; i < n; i += 1) out[i] = (src[i] ^ 0x80000000) | 0;
  return out;
}
function mix32(x: number, salt: number): number {
  let h = Math.imul((x ^ salt) | 0, 0x9e3779b1);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h | 0;
}
function multisetPrint(v: Int32Array, salt: number): [number, number] {
  let s1 = 0, s2 = 0;
  for (let i = 0; i < v.length; i += 1) { const h = mix32(v[i], salt); s1 = (s1 + h) | 0; s2 = (s2 + Math.imul(h, h | 1)) | 0; }
  return [s1, s2];
}
function randomVector(n: number, seed: number, dist: SortDistribution): Int32Array {
  const rng = makeRng(seed);
  const v = new Int32Array(n);
  if (dist === "few-unique") { for (let i = 0; i < n; i += 1) v[i] = rng.int(0, 15) * 1000003 - 8000000; return v; }
  for (let i = 0; i < n; i += 1) v[i] = rng.nextU32() | 0;
  if (dist === "nearly-sorted") {
    v.sort();
    const swaps = Math.max(1, Math.floor(n / 100));
    for (let s = 0; s < swaps; s += 1) { const i = rng.int(0, n - 1), j = rng.int(0, n - 1); const t = v[i]; v[i] = v[j]; v[j] = t; }
  }
  return v;
}

// ---------- polynomial multiplication mod P ----------
function convSchool(a: Int32Array, b: Int32Array): Int32Array {
  const out = new Float64Array(a.length + b.length - 1);
  for (let i = 0; i < a.length; i += 1) {
    const ai = a[i];
    if (ai === 0) continue;
    for (let j = 0; j < b.length; j += 1) out[i + j] = (out[i + j] + ai * b[j]) % MOD_P;
  }
  return Int32Array.from(out);
}
function schoolF(a: Float64Array, b: Float64Array): Float64Array {
  const out = new Float64Array(a.length + b.length - 1);
  for (let i = 0; i < a.length; i += 1) {
    const ai = a[i];
    if (ai === 0) continue;
    for (let j = 0; j < b.length; j += 1) out[i + j] = (out[i + j] + ai * b[j]) % MOD_P;
  }
  return out;
}
function kara(a: Float64Array, b: Float64Array, threshold: number): Float64Array {
  const n = a.length;
  if (n <= threshold) return schoolF(a, b);
  const h = n >> 1;
  const a0 = a.subarray(0, h), a1 = a.subarray(h), b0 = b.subarray(0, h), b1 = b.subarray(h);
  const z0 = kara(a0, b0, threshold);
  const z2 = kara(a1, b1, threshold);
  const as = new Float64Array(h), bs = new Float64Array(h);
  for (let i = 0; i < h; i += 1) { as[i] = (a0[i] + a1[i]) % MOD_P; bs[i] = (b0[i] + b1[i]) % MOD_P; }
  const z1 = kara(as, bs, threshold);
  const res = new Float64Array(2 * n - 1);
  for (let i = 0; i < z0.length; i += 1) { res[i] = (res[i] + z0[i]) % MOD_P; z1[i] = (z1[i] - z0[i] + MOD_P) % MOD_P; }
  for (let i = 0; i < z2.length; i += 1) { res[i + 2 * h] = (res[i + 2 * h] + z2[i]) % MOD_P; z1[i] = (z1[i] - z2[i] + MOD_P) % MOD_P; }
  for (let i = 0; i < z1.length; i += 1) res[i + h] = (res[i + h] + z1[i]) % MOD_P;
  return res;
}
function convKaratsuba(a: Int32Array, b: Int32Array, threshold: number, dropTop = false): Int32Array {
  let n = 1;
  const len = Math.max(a.length, b.length);
  while (n < len) n <<= 1;
  const fa = new Float64Array(n), fb = new Float64Array(n);
  fa.set(a); fb.set(b);
  const full = kara(fa, fb, threshold);
  const outLen = a.length + b.length - 1;
  const out = new Int32Array(outLen);
  for (let i = 0; i < outLen - (dropTop ? 1 : 0); i += 1) out[i] = full[i];
  return out;
}
function horner(c: Int32Array, x: number): number {
  let acc = 0;
  for (let i = c.length - 1; i >= 0; i -= 1) acc = (acc * x + c[i]) % MOD_P;
  return acc;
}
function randomPoly(n: number, seed: number): Int32Array {
  const rng = makeRng(seed);
  const v = new Int32Array(n);
  for (let i = 0; i < n; i += 1) v[i] = rng.int(0, MOD_P - 1);
  return v;
}
function polyCertificate(input: WorkloadInput, out: Int32Array, seed: number): boolean {
  const { a, b } = asPolyPair(input);
  if (out.length !== a.length + b.length - 1) return false;
  const rng = makeRng(seed);
  for (let r = 0; r < 2; r += 1) {
    const x = rng.int(2, MOD_P - 2);
    if ((horner(a, x) * horner(b, x)) % MOD_P !== horner(out, x)) return false;
  }
  return true;
}

const log2 = (x: number) => Math.log(x) / Math.LN2;

const MATMUL: FamilySpec = {
  id: "int-matmul",
  kernelClass: "dense-linear-algebra",
  description: "Dense integer matrix multiply C = A·B, wrapping mod 2^32",
  baselineArm: "mm-ijk-baseline",
  arms: [
    { id: "mm-ijk-baseline", role: "baseline", run: (x) => { const p = asPair(x); return mmIjk(p.n, p.a, p.b); } },
    { id: "mm-ikj", role: "row-stream", run: (x) => { const p = asPair(x); return mmIkj(p.n, p.a, p.b); } },
    { id: "mm-transpose", role: "transpose", run: (x) => { const p = asPair(x); return mmTransposed(p.n, p.a, transpose(p.n, p.b)); } },
    { id: "mm-blocked32", role: "blocked", run: (x) => { const p = asPair(x); return mmBlocked(p.n, p.a, p.b, 32); } },
  ],
  unsafeArm: { id: "mm-ikj-unsafe", role: "unsafe", run: (x) => { const p = asPair(x); return mmIkj(p.n, p.a, p.b, p.n - 1); } },
  transferSource: null,
  sizeClass: (n) => (n < 64 ? "S" : n < 128 ? "M" : "L"),
  ops: (n) => n * n * n,
  bytes: (n) => 12 * n * n,
  generate: (leaf) => ({ kind: "matrix-pair", n: leaf.size, a: randomMatrix(leaf.size, subSeed(leaf.seed, "A")), b: randomMatrix(leaf.size, subSeed(leaf.seed, "B")) }),
  certificate: (input, c, seed) => {
    const p = asPair(input);
    return freivalds(p.n, (x) => matVec(p.n, p.a, matVec(p.n, p.b, x)), c, (i, j) => { let acc = 0; for (let k = 0; k < p.n; k += 1) acc = (acc + Math.imul(p.a[i * p.n + k], p.b[k * p.n + j])) | 0; return acc; }, seed);
  },
  certificateNote: "Freivalds, 6 rounds of 0/1 vectors over Z/2^32 (false accept at most 2^-6 per wrong output in the worst case) plus 8 exactly recomputed entries",
  probe: (seed) => ({ family: "int-matmul", size: 12, seed }),
};

const GRAM: FamilySpec = {
  id: "int-gram",
  kernelClass: "dense-linear-algebra",
  description: "Integer Gram matrix G = Aᵀ·A, wrapping mod 2^32 (unseen family; experience transferred from int-matmul)",
  baselineArm: "gram-naive-baseline",
  arms: [
    { id: "gram-naive-baseline", role: "baseline", run: (x) => { const p = asMatrix(x); return mmIjk(p.n, transpose(p.n, p.a), p.a); } },
    { id: "gram-ikj", role: "row-stream", run: (x) => { const p = asMatrix(x); return mmIkj(p.n, transpose(p.n, p.a), p.a); } },
    { id: "gram-transpose", role: "transpose", run: (x) => { const p = asMatrix(x); const t = transpose(p.n, p.a); return mmTransposed(p.n, t, t); } },
    { id: "gram-blocked32", role: "blocked", run: (x) => { const p = asMatrix(x); return mmBlocked(p.n, transpose(p.n, p.a), p.a, 32); } },
  ],
  unsafeArm: { id: "gram-ikj-unsafe", role: "unsafe", run: (x) => { const p = asMatrix(x); return mmIkj(p.n, transpose(p.n, p.a), p.a, p.n - 1); } },
  transferSource: "int-matmul",
  sizeClass: (n) => (n < 64 ? "S" : n < 128 ? "M" : "L"),
  ops: (n) => n * n * n,
  bytes: (n) => 8 * n * n,
  generate: (leaf) => ({ kind: "matrix", n: leaf.size, a: randomMatrix(leaf.size, subSeed(leaf.seed, "A")) }),
  certificate: (input, c, seed) => {
    const p = asMatrix(input);
    return freivalds(p.n, (x) => matTVec(p.n, p.a, matVec(p.n, p.a, x)), c, (i, j) => { let acc = 0; for (let k = 0; k < p.n; k += 1) acc = (acc + Math.imul(p.a[k * p.n + i], p.a[k * p.n + j])) | 0; return acc; }, seed);
  },
  certificateNote: "Freivalds on Aᵀ(A·x), 6 rounds of 0/1 vectors over Z/2^32 plus 8 exactly recomputed entries",
  probe: (seed) => ({ family: "int-gram", size: 12, seed }),
};

const SORT: FamilySpec = {
  id: "int-sort",
  kernelClass: "ordering",
  description: "Ascending sort of a signed 32-bit integer vector",
  baselineArm: "sort-comparator-baseline",
  arms: [
    { id: "sort-comparator-baseline", role: "baseline", run: (x) => sortComparator(asVector(x)) },
    { id: "sort-typed", role: "typed-native", run: (x) => sortTyped(asVector(x)) },
    { id: "sort-radix", role: "radix", run: (x) => sortRadix(asVector(x)) },
  ],
  unsafeArm: { id: "sort-typed-unsafe", role: "unsafe", run: (x) => { const o = sortTyped(asVector(x)); if (o.length > 1) { const t = o[0]; o[0] = o[o.length - 1]; o[o.length - 1] = t; } return o; } },
  transferSource: null,
  sizeClass: (n) => (n < 20000 ? "S" : n < 100000 ? "M" : "L"),
  ops: (n) => n * Math.max(1, log2(n)),
  bytes: (n) => 8 * n,
  generate: (leaf) => ({ kind: "vector", data: randomVector(leaf.size, subSeed(leaf.seed, "V"), leaf.distribution ?? "uniform") }),
  certificate: (input, out) => {
    const v = asVector(input);
    if (out.length !== v.length) return false;
    for (let i = 1; i < out.length; i += 1) if (out[i - 1] > out[i]) return false;
    for (const salt of [0x1234567, 0x7654321]) { const p = multisetPrint(v, salt), q = multisetPrint(out, salt); if (p[0] !== q[0] || p[1] !== q[1]) return false; }
    return true;
  },
  certificateNote: "non-decreasing order plus two salted multiset fingerprints of input and output (exact for order, probabilistic for content)",
  probe: (seed) => ({ family: "int-sort", size: 257, seed, distribution: "uniform" }),
};

const CONV: FamilySpec = {
  id: "modp-convolution",
  kernelClass: "modular-polynomial",
  description: "Polynomial product of two degree n-1 polynomials mod the prime 16777213",
  baselineArm: "conv-schoolbook-baseline",
  arms: [
    { id: "conv-schoolbook-baseline", role: "baseline", run: (x) => { const p = asPolyPair(x); return convSchool(p.a, p.b); } },
    { id: "conv-karatsuba32", role: "divide-conquer-32", run: (x) => { const p = asPolyPair(x); return convKaratsuba(p.a, p.b, 32); } },
    { id: "conv-karatsuba64", role: "divide-conquer-64", run: (x) => { const p = asPolyPair(x); return convKaratsuba(p.a, p.b, 64); } },
  ],
  unsafeArm: { id: "conv-karatsuba-unsafe", role: "unsafe", run: (x) => { const p = asPolyPair(x); return convKaratsuba(p.a, p.b, 32, true); } },
  transferSource: null,
  sizeClass: (n) => (n < 256 ? "S" : n < 1024 ? "M" : "L"),
  ops: (n) => n * n,
  bytes: (n) => 16 * n,
  generate: (leaf) => ({ kind: "poly-pair", a: randomPoly(leaf.size, subSeed(leaf.seed, "P")), b: randomPoly(leaf.size, subSeed(leaf.seed, "Q")) }),
  certificate: polyCertificate,
  certificateNote: "Schwartz–Zippel: evaluation at 2 random points mod p (false accept at most 2(2n-2)/p)",
  probe: (seed) => ({ family: "modp-convolution", size: 40, seed }),
};

const SQUARE: FamilySpec = {
  id: "modp-poly-square",
  kernelClass: "modular-polynomial",
  description: "Square of a degree n-1 polynomial mod 16777213 (unseen family; experience transferred from modp-convolution)",
  baselineArm: "square-schoolbook-baseline",
  arms: [
    { id: "square-schoolbook-baseline", role: "baseline", run: (x) => { const p = asPolyPair(x); return convSchool(p.a, p.b); } },
    { id: "square-karatsuba32", role: "divide-conquer-32", run: (x) => { const p = asPolyPair(x); return convKaratsuba(p.a, p.b, 32); } },
    { id: "square-karatsuba64", role: "divide-conquer-64", run: (x) => { const p = asPolyPair(x); return convKaratsuba(p.a, p.b, 64); } },
  ],
  unsafeArm: { id: "square-karatsuba-unsafe", role: "unsafe", run: (x) => { const p = asPolyPair(x); return convKaratsuba(p.a, p.b, 32, true); } },
  transferSource: "modp-convolution",
  sizeClass: (n) => (n < 256 ? "S" : n < 1024 ? "M" : "L"),
  ops: (n) => n * n,
  bytes: (n) => 12 * n,
  generate: (leaf) => ({ kind: "poly", a: randomPoly(leaf.size, subSeed(leaf.seed, "P")) }),
  certificate: polyCertificate,
  certificateNote: "Schwartz–Zippel: evaluation at 2 random points mod p",
  probe: (seed) => ({ family: "modp-poly-square", size: 40, seed }),
};

export const FAMILIES: Readonly<Record<FamilyId, FamilySpec>> = {
  "int-matmul": MATMUL,
  "int-gram": GRAM,
  "int-sort": SORT,
  "modp-convolution": CONV,
  "modp-poly-square": SQUARE,
};
export const FAMILY_IDS: readonly FamilyId[] = ["int-matmul", "int-gram", "int-sort", "modp-convolution", "modp-poly-square"];

/** Context key for experience: family and size class, plus the declared data distribution for sorting. */
export function contextOf(family: FamilyId, sizeClass: SizeClass, distribution?: SortDistribution): string {
  return family === "int-sort" ? `${family}|${sizeClass}|${distribution ?? "uniform"}` : `${family}|${sizeClass}`;
}

export function isFamilyId(x: string): x is FamilyId {
  return (FAMILY_IDS as readonly string[]).includes(x);
}

export function armOf(family: FamilyId, armId: string): ArmSpec | null {
  const f = FAMILIES[family];
  if (f.unsafeArm.id === armId) return f.unsafeArm;
  return f.arms.find((a) => a.id === armId) ?? null;
}

/** The arm of `target` that plays the same role as `sourceArm` in its source family (cross-environment transfer map). */
export function transferArm(target: FamilyId, sourceArm: string): string | null {
  const f = FAMILIES[target];
  if (!f.transferSource) return null;
  const src = armOf(f.transferSource, sourceArm);
  if (!src || src.role === "unsafe") return null;
  return f.arms.find((a) => a.role === src.role)?.id ?? null;
}

export function isPrime(p: number): boolean {
  if (p < 2) return false;
  for (let d = 2; d * d <= p; d += 1) if (p % d === 0) return false;
  return true;
}

/**
 * ACV-2 — ten independent computational workload families behind one domain-agnostic interface. Five wrap the ACV-1
 * kernels unchanged (imported read-only from src/lib/aethel-v1/workloads): dense matrix multiply, Gram matrix, structured
 * sorting, modular convolution and modular polynomial squaring. Five are new: sparse matrix-vector products (dense vs CSR
 * vs COO), the spectral transform over Z_p (naive DFT vs radix-2 Cooley-Tukey, iterative and recursive), single-source
 * shortest paths (Bellman-Ford vs binary-heap Dijkstra vs array Dijkstra), iterative linear solving (direct LU vs Jacobi vs
 * Gauss-Seidel vs conjugate gradient, with residual-based convergence control) and substring search (naive vs KMP vs
 * Boyer-Moore-Horspool).
 *
 * Every family exposes the same structural descriptors to the engine: a reference (frozen default) strategy, candidate
 * strategies with a declared asymptotic work model, a size ladder, a cheap output certificate and an equivalence relation
 * (bit-exact SHA-256 for the integer and modular families; a declared tolerance for the floating-point solver). The engine
 * never reads a family id to make a decision. The "unsafe" strategies exist only so the acceptance drive can inject
 * well-formed but wrong entries; they are never offered as candidates.
 */
import { FAMILIES as V1, type FamilyId as V1Family, type SortDistribution, type WorkloadInput } from "../aethel-v1/workloads";
import { makeRng, subSeed } from "../aethel-v1/rng";
import { sha256Typed } from "../aethel-v1/sha256";

export type Acv2FamilyId = "matmul" | "sort" | "conv" | "poly-sq" | "gram" | "spmv" | "fft" | "graph-sp" | "linear-solve" | "pattern-match";
export const ACV2_FAMILY_IDS: readonly Acv2FamilyId[] = ["matmul", "sort", "conv", "poly-sq", "gram", "spmv", "fft", "graph-sp", "linear-solve", "pattern-match"];
export type DomainClass = "numerical" | "ordering" | "sparse" | "spectral" | "graph" | "string";
export type SizeClass = "S" | "M" | "L";
export type Output = Int32Array | Float64Array;

export type LeafSpec = { readonly family: Acv2FamilyId; readonly size: number; readonly seed: number; readonly distribution: string };

export type Input =
  | { readonly kind: "v1"; readonly data: WorkloadInput }
  | { readonly kind: "sparse"; readonly n: number; readonly k: number; readonly rows: Int32Array; readonly cols: Int32Array; readonly vals: Int32Array; readonly x: Int32Array }
  | { readonly kind: "signal"; readonly data: Int32Array }
  | { readonly kind: "graph"; readonly n: number; readonly from: Int32Array; readonly to: Int32Array; readonly w: Int32Array }
  | { readonly kind: "linear"; readonly n: number; readonly a: Float64Array; readonly b: Float64Array }
  | { readonly kind: "text"; readonly text: Uint8Array; readonly pattern: Uint8Array };

export type RunStatus = "complete" | "converged" | "budget-exhausted" | "diverged" | "stagnated";
export type RunInfo = {
  readonly output: Output;
  readonly status: RunStatus;
  /** Iterations used by an iterative strategy (null for direct strategies). */
  readonly iterations: number | null;
  /** Verified relative residual at stop (iterative strategies only). */
  readonly residual: number | null;
  /** Milliseconds spent inside convergence checks (charged to CONVERGENCE_CHECK, never hidden). */
  readonly checkMs: number;
  /** Times a cheap recurrence said "converged" but the verified residual did not, so iteration continued. */
  readonly prematureStopsPrevented: number;
};
export type RunControl = { readonly clock: () => number; readonly earlyStop: boolean };

export type ArmSpec = {
  readonly id: string;
  readonly reference: boolean;
  readonly unsafe: boolean;
  readonly iterative: boolean;
  /** Declared asymptotic work model (a structural descriptor of the algorithm, not a tuned constant). */
  readonly work: (size: number) => number;
  readonly run: (input: Input, ctl: RunControl) => RunInfo;
};

export type FamilySpec = {
  readonly id: Acv2FamilyId;
  readonly domain: DomainClass;
  readonly description: string;
  readonly referenceArm: string;
  readonly arms: readonly ArmSpec[];
  readonly unsafeArm: ArmSpec;
  readonly minSize: number;
  readonly maxSize: number;
  readonly distributions: readonly string[];
  /** Snap a size onto the family's valid size ladder (largest valid size not above `s`, at least minSize). */
  readonly snap: (s: number) => number;
  readonly sizeClass: (size: number) => SizeClass;
  readonly generate: (spec: LeafSpec) => Input;
  /** Characterization descriptor read from the input (declared distribution unless the input itself must be inspected). */
  readonly descriptor: (spec: LeafSpec, input: Input) => string;
  /** True when the descriptor is computed from the input (an O(input) characterization charged to coordination). */
  readonly inspectsInput: boolean;
  readonly exact: boolean;
  readonly certificate: (input: Input, output: Output, seed: number) => boolean;
  readonly certificateNote: string;
  readonly equivalent: (a: Output, b: Output) => boolean;
};

function fail(msg: string): never {
  throw new Error(msg);
}
const log2 = (n: number) => Math.log2(Math.max(2, n));
const done = (output: Output): RunInfo => ({ output, status: "complete", iterations: null, residual: null, checkMs: 0, prematureStopsPrevented: 0 });
const sameHash = (a: Output, b: Output) => a.length === b.length && sha256Typed(a) === sha256Typed(b);

// ---------------------------------------------------------------- ACV-1 kernels, wrapped read-only
type V1Role = "baseline" | "row-stream" | "transpose" | "blocked" | "typed-native" | "radix" | "divide-conquer-32" | "divide-conquer-64" | "unsafe";
function wrapV1(id: Acv2FamilyId, v1: V1Family, domain: DomainClass, work: (role: V1Role, n: number) => number, sizes: { min: number; max: number; S: number; M: number }, distributions: readonly string[]): FamilySpec {
  const f = V1[v1];
  const asV1 = (x: Input): WorkloadInput => (x.kind === "v1" ? x.data : fail(`expected v1 input, got ${x.kind}`));
  const mk = (a: (typeof f.arms)[number] | typeof f.unsafeArm, unsafe: boolean): ArmSpec => ({
    id: a.id, reference: a.id === f.baselineArm, unsafe, iterative: false, work: (n) => work(a.role as V1Role, n), run: (x) => done(a.run(asV1(x))),
  });
  return {
    id, domain, description: `${f.description} (ACV-1 kernel, unchanged)`, referenceArm: f.baselineArm,
    arms: f.arms.map((a) => mk(a, false)), unsafeArm: mk(f.unsafeArm, true),
    minSize: sizes.min, maxSize: sizes.max, distributions,
    snap: (s) => Math.max(sizes.min, Math.min(sizes.max, Math.floor(s))),
    sizeClass: (n) => (n < sizes.S ? "S" : n < sizes.M ? "M" : "L"),
    generate: (spec) => ({ kind: "v1", data: f.generate({ family: v1, size: spec.size, seed: spec.seed, ...(v1 === "int-sort" ? { distribution: spec.distribution as SortDistribution } : {}) }) }),
    descriptor: (spec) => spec.distribution, inspectsInput: false, exact: true,
    certificate: (x, out, seed) => out instanceof Int32Array && f.certificate(asV1(x), out, seed),
    certificateNote: f.certificateNote, equivalent: sameHash,
  };
}
const cube = (_r: V1Role, n: number) => n * n * n;
const MATMUL = wrapV1("matmul", "int-matmul", "numerical", cube, { min: 8, max: 288, S: 96, M: 160 }, ["default"]);
const GRAM = wrapV1("gram", "int-gram", "numerical", cube, { min: 8, max: 288, S: 96, M: 160 }, ["default"]);
const SORT = wrapV1("sort", "int-sort", "ordering", (r, n) => (r === "radix" ? n : n * log2(n)), { min: 64, max: 300000, S: 40000, M: 120000 }, ["uniform", "few-unique", "nearly-sorted"]);
const KARA = (r: V1Role, n: number) => (r === "baseline" ? n * n : Math.pow(n, 1.585));
const CONV = wrapV1("conv", "modp-convolution", "numerical", KARA, { min: 16, max: 3072, S: 640, M: 1400 }, ["default"]);
const SQUARE = wrapV1("poly-sq", "modp-poly-square", "numerical", KARA, { min: 16, max: 3072, S: 640, M: 1400 }, ["default"]);

// ---------------------------------------------------------------- sparse matrix-vector products (y = A^k x, mod 2^32)
function asSparse(x: Input) {
  return x.kind === "sparse" ? x : fail(`expected sparse input, got ${x.kind}`);
}
function spmvDense(x: Input): Int32Array {
  const s = asSparse(x), n = s.n;
  const a = new Int32Array(n * n);
  for (let e = 0; e < s.rows.length; e += 1) { const p = s.rows[e] * n + s.cols[e]; a[p] = (a[p] + s.vals[e]) | 0; }
  let v = s.x;
  for (let it = 0; it < s.k; it += 1) {
    const y = new Int32Array(n);
    for (let i = 0; i < n; i += 1) { const r = i * n; let acc = 0; for (let j = 0; j < n; j += 1) acc = (acc + Math.imul(a[r + j], v[j])) | 0; y[i] = acc; }
    v = y;
  }
  return v.slice();
}
function buildCsr(s: ReturnType<typeof asSparse>, dropLast = false) {
  const n = s.n, m = s.rows.length - (dropLast ? 1 : 0);
  const ptr = new Int32Array(n + 1);
  for (let e = 0; e < m; e += 1) ptr[s.rows[e] + 1] += 1;
  for (let i = 0; i < n; i += 1) ptr[i + 1] += ptr[i];
  const fill = ptr.slice(0, n), col = new Int32Array(m), val = new Int32Array(m);
  for (let e = 0; e < m; e += 1) { const p = fill[s.rows[e]]; fill[s.rows[e]] += 1; col[p] = s.cols[e]; val[p] = s.vals[e]; }
  return { ptr, col, val };
}
function spmvCsr(x: Input, dropLast = false): Int32Array {
  const s = asSparse(x), n = s.n, { ptr, col, val } = buildCsr(s, dropLast);
  let v = s.x;
  for (let it = 0; it < s.k; it += 1) {
    const y = new Int32Array(n);
    for (let i = 0; i < n; i += 1) { let acc = 0; for (let p = ptr[i]; p < ptr[i + 1]; p += 1) acc = (acc + Math.imul(val[p], v[col[p]])) | 0; y[i] = acc; }
    v = y;
  }
  return v.slice();
}
function spmvCoo(x: Input): Int32Array {
  const s = asSparse(x), n = s.n;
  let v = s.x;
  for (let it = 0; it < s.k; it += 1) {
    const y = new Int32Array(n);
    for (let e = 0; e < s.rows.length; e += 1) y[s.rows[e]] = (y[s.rows[e]] + Math.imul(s.vals[e], v[s.cols[e]])) | 0;
    v = y;
  }
  return v.slice();
}
const SPMV_K = 3;
const SPMV: FamilySpec = {
  id: "spmv", domain: "sparse", description: "Sparse integer matrix-vector product y = A^3 x (wrapping mod 2^32), matrix given as shuffled coordinate triplets",
  referenceArm: "spmv-dense-reference",
  arms: [
    { id: "spmv-dense-reference", reference: true, unsafe: false, iterative: false, work: (n) => n * n * (SPMV_K + 1), run: (x) => done(spmvDense(x)) },
    { id: "spmv-csr", reference: false, unsafe: false, iterative: false, work: (n) => n * 8 * SPMV_K + n, run: (x) => done(spmvCsr(x)) },
    { id: "spmv-coo", reference: false, unsafe: false, iterative: false, work: (n) => n * 8 * SPMV_K, run: (x) => done(spmvCoo(x)) },
  ],
  unsafeArm: { id: "spmv-csr-unsafe", reference: false, unsafe: true, iterative: false, work: (n) => n * 8 * SPMV_K, run: (x) => done(spmvCsr(x, true)) },
  minSize: 32, maxSize: 2200, distributions: ["uniform", "banded"],
  snap: (s) => Math.max(32, Math.min(2200, Math.floor(s))),
  sizeClass: (n) => (n < 1000 ? "S" : n < 1600 ? "M" : "L"),
  generate: (spec) => {
    const n = spec.size, rng = makeRng(subSeed(spec.seed, "spmv"));
    const per = 6 + (spec.seed % 5);
    const m = n * per;
    const rows = new Int32Array(m), cols = new Int32Array(m), vals = new Int32Array(m);
    for (let e = 0; e < m; e += 1) {
      const i = Math.floor(e / per);
      rows[e] = i;
      cols[e] = spec.distribution === "banded" ? Math.min(n - 1, Math.max(0, i + rng.int(-12, 12))) : rng.int(0, n - 1);
      vals[e] = rng.int(1, 9) * (rng.next() < 0.5 ? -1 : 1);
    }
    for (let e = m - 1; e > 0; e -= 1) { const j = rng.int(0, e); [rows[e], rows[j]] = [rows[j], rows[e]]; [cols[e], cols[j]] = [cols[j], cols[e]]; [vals[e], vals[j]] = [vals[j], vals[e]]; }
    const xv = new Int32Array(n);
    for (let i = 0; i < n; i += 1) xv[i] = rng.int(-1000, 1000);
    return { kind: "sparse", n, k: SPMV_K, rows, cols, vals, x: xv };
  },
  descriptor: (spec) => spec.distribution, inspectsInput: false, exact: true,
  certificate: (x, out, seed) => {
    const s = asSparse(x);
    if (!(out instanceof Int32Array) || out.length !== s.n) return false;
    const rng = makeRng(seed);
    let z = new Int32Array(s.n);
    for (let i = 0; i < s.n; i += 1) z[i] = rng.int(-1000, 1000);
    let lhs = 0;
    for (let i = 0; i < s.n; i += 1) lhs = (lhs + Math.imul(z[i], out[i])) | 0;
    for (let it = 0; it < s.k; it += 1) { const t = new Int32Array(s.n); for (let e = 0; e < s.rows.length; e += 1) t[s.cols[e]] = (t[s.cols[e]] + Math.imul(s.vals[e], z[s.rows[e]])) | 0; z = t; }
    let rhs = 0;
    for (let i = 0; i < s.n; i += 1) rhs = (rhs + Math.imul(z[i], s.x[i])) | 0;
    return lhs === rhs;
  },
  certificateNote: "random projection identity r·(A^k x) = ((A^T)^k r)·x in Z/2^32 (O(k·nnz))",
  equivalent: sameHash,
};

// ---------------------------------------------------------------- spectral transform over Z_p (number-theoretic DFT)
/** p = 7·2^20 + 1, primitive root 3; residues stay below 2^23 so products are exact in IEEE doubles. */
export const NTT_P = 7340033;
const NTT_G = 3;
function powmod(b: number, e: number): number {
  let r = 1, x = b % NTT_P, k = e;
  while (k > 0) { if (k & 1) r = (r * x) % NTT_P; x = (x * x) % NTT_P; k = Math.floor(k / 2); }
  return r;
}
function asSignal(x: Input): Int32Array {
  return x.kind === "signal" ? x.data : fail(`expected signal input, got ${x.kind}`);
}
function dftNaive(x: Input): Int32Array {
  const a = asSignal(x), n = a.length, w1 = powmod(NTT_G, (NTT_P - 1) / n), out = new Int32Array(n);
  let wk = 1;
  for (let k = 0; k < n; k += 1) {
    let acc = 0, w = 1;
    for (let j = 0; j < n; j += 1) { acc = (acc + a[j] * w) % NTT_P; w = (w * wk) % NTT_P; }
    out[k] = acc;
    wk = (wk * w1) % NTT_P;
  }
  return out;
}
function nttIterative(x: Input, skipLastStage = false): Int32Array {
  const a = Int32Array.from(asSignal(x)), n = a.length;
  for (let i = 1, j = 0; i < n; i += 1) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { const t = a[i]; a[i] = a[j]; a[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    if (skipLastStage && len === n) break;
    const wl = powmod(NTT_G, (NTT_P - 1) / len), half = len >> 1;
    const tw = new Float64Array(half); tw[0] = 1;
    for (let t = 1; t < half; t += 1) tw[t] = (tw[t - 1] * wl) % NTT_P;
    for (let i = 0; i < n; i += len) for (let t = 0; t < half; t += 1) {
      const u = a[i + t], v = (a[i + t + half] * tw[t]) % NTT_P;
      a[i + t] = u + v >= NTT_P ? u + v - NTT_P : u + v;
      a[i + t + half] = u - v < 0 ? u - v + NTT_P : u - v;
    }
  }
  return a;
}
function nttRec(a: Int32Array, w: number): Int32Array {
  const n = a.length;
  if (n === 1) return Int32Array.from(a);
  const h = n >> 1, ev = new Int32Array(h), od = new Int32Array(h);
  for (let i = 0; i < h; i += 1) { ev[i] = a[2 * i]; od[i] = a[2 * i + 1]; }
  const w2 = (w * w) % NTT_P, e = nttRec(ev, w2), o = nttRec(od, w2), out = new Int32Array(n);
  let t = 1;
  for (let k = 0; k < h; k += 1) {
    const v = (o[k] * t) % NTT_P;
    out[k] = (e[k] + v) % NTT_P;
    out[k + h] = (e[k] - v + NTT_P) % NTT_P;
    t = (t * w) % NTT_P;
  }
  return out;
}
const isPow2 = (n: number) => n >= 1 && (n & (n - 1)) === 0;
const FFT: FamilySpec = {
  id: "fft", domain: "spectral", description: "Spectral transform of a length-2^k signal over Z_p (p = 7340033): X_k = Σ a_j ω^{jk}",
  referenceArm: "dft-naive-reference",
  arms: [
    { id: "dft-naive-reference", reference: true, unsafe: false, iterative: false, work: (n) => n * n, run: (x) => done(dftNaive(x)) },
    { id: "fft-radix2-iterative", reference: false, unsafe: false, iterative: false, work: (n) => n * log2(n), run: (x) => done(nttIterative(x)) },
    { id: "fft-radix2-recursive", reference: false, unsafe: false, iterative: false, work: (n) => n * log2(n), run: (x) => { const a = asSignal(x); return done(nttRec(a, powmod(NTT_G, (NTT_P - 1) / a.length))); } },
  ],
  unsafeArm: { id: "fft-radix2-unsafe", reference: false, unsafe: true, iterative: false, work: (n) => n * log2(n), run: (x) => done(nttIterative(x, true)) },
  minSize: 16, maxSize: 4096, distributions: ["default"],
  snap: (s) => { let p = 16; while (p * 2 <= Math.min(4096, s)) p *= 2; return p; },
  sizeClass: (n) => (n <= 512 ? "S" : n <= 1024 ? "M" : "L"),
  generate: (spec) => {
    if (!isPow2(spec.size)) fail(`fft size ${spec.size} is not a power of two`);
    const rng = makeRng(subSeed(spec.seed, "fft")), d = new Int32Array(spec.size);
    for (let i = 0; i < spec.size; i += 1) d[i] = rng.int(0, NTT_P - 1);
    return { kind: "signal", data: d };
  },
  descriptor: (spec) => spec.distribution, inspectsInput: false, exact: true,
  certificate: (x, out, seed) => {
    const a = asSignal(x), n = a.length;
    if (!(out instanceof Int32Array) || out.length !== n) return false;
    const rng = makeRng(seed), w1 = powmod(NTT_G, (NTT_P - 1) / n);
    for (let t = 0; t < 3; t += 1) {
      const k = rng.int(0, n - 1), wk = powmod(w1, k);
      let acc = 0, w = 1;
      for (let j = 0; j < n; j += 1) { acc = (acc + a[j] * w) % NTT_P; w = (w * wk) % NTT_P; }
      if (acc !== out[k]) return false;
    }
    return true;
  },
  certificateNote: "three seeded output bins recomputed directly (O(n) each); probabilistic",
  equivalent: sameHash,
};

// ---------------------------------------------------------------- single-source shortest paths (source 0, integer weights)
function asGraph(x: Input) {
  return x.kind === "graph" ? x : fail(`expected graph input, got ${x.kind}`);
}
function bellmanFord(x: Input): Int32Array {
  const g = asGraph(x), INF = 2147483647, d = new Int32Array(g.n).fill(INF);
  d[0] = 0;
  for (let pass = 0; pass < g.n - 1; pass += 1) {
    let changed = false;
    for (let e = 0; e < g.from.length; e += 1) { const du = d[g.from[e]]; if (du !== INF && du + g.w[e] < d[g.to[e]]) { d[g.to[e]] = du + g.w[e]; changed = true; } }
    if (!changed) break;
  }
  for (let i = 0; i < g.n; i += 1) if (d[i] === INF) d[i] = -1;
  return d;
}
function adjacency(g: ReturnType<typeof asGraph>) {
  const m = g.from.length, ptr = new Int32Array(g.n + 1);
  for (let e = 0; e < m; e += 1) ptr[g.from[e] + 1] += 1;
  for (let i = 0; i < g.n; i += 1) ptr[i + 1] += ptr[i];
  const fill = ptr.slice(0, g.n), to = new Int32Array(m), w = new Int32Array(m);
  for (let e = 0; e < m; e += 1) { const p = fill[g.from[e]]; fill[g.from[e]] += 1; to[p] = g.to[e]; w[p] = g.w[e]; }
  return { ptr, to, w };
}
function dijkstraHeap(x: Input): Int32Array {
  const g = asGraph(x), { ptr, to, w } = adjacency(g), INF = 2147483647, d = new Int32Array(g.n).fill(INF);
  const hk = new Int32Array(g.from.length + 1), hv = new Int32Array(g.from.length + 1);
  let size = 0;
  const push = (k: number, v: number) => { let i = size; size += 1; while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
  const pop = () => { const k = hk[size - 1], v = hv[size - 1]; size -= 1; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= size) break; if (c + 1 < size && hk[c + 1] < hk[c]) c += 1; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = v; };
  d[0] = 0; push(0, 0);
  while (size > 0) {
    const du = hk[0], u = hv[0];
    pop();
    if (du > d[u]) continue;
    for (let p = ptr[u]; p < ptr[u + 1]; p += 1) { const nd = du + w[p]; if (nd < d[to[p]]) { d[to[p]] = nd; push(nd, to[p]); } }
  }
  for (let i = 0; i < g.n; i += 1) if (d[i] === INF) d[i] = -1;
  return d;
}
function dijkstraArray(x: Input): Int32Array {
  const g = asGraph(x), { ptr, to, w } = adjacency(g), INF = 2147483647, d = new Int32Array(g.n).fill(INF), seen = new Uint8Array(g.n);
  d[0] = 0;
  for (let it = 0; it < g.n; it += 1) {
    let u = -1, best = INF;
    for (let i = 0; i < g.n; i += 1) if (!seen[i] && d[i] < best) { best = d[i]; u = i; }
    if (u < 0) break;
    seen[u] = 1;
    for (let p = ptr[u]; p < ptr[u + 1]; p += 1) { const nd = best + w[p]; if (nd < d[to[p]]) d[to[p]] = nd; }
  }
  for (let i = 0; i < g.n; i += 1) if (d[i] === INF) d[i] = -1;
  return d;
}
const GRAPH_EDGES_PER_NODE = 4;
const GRAPH: FamilySpec = {
  id: "graph-sp", domain: "graph", description: "Single-source shortest paths from node 0 on a directed graph with integer weights (grid road-like or random sparse)",
  referenceArm: "bellman-ford-reference",
  arms: [
    { id: "bellman-ford-reference", reference: true, unsafe: false, iterative: false, work: (n) => n * n * GRAPH_EDGES_PER_NODE, run: (x) => done(bellmanFord(x)) },
    { id: "dijkstra-binary-heap", reference: false, unsafe: false, iterative: false, work: (n) => n * (GRAPH_EDGES_PER_NODE + 1) * log2(n), run: (x) => done(dijkstraHeap(x)) },
    { id: "dijkstra-array", reference: false, unsafe: false, iterative: false, work: (n) => n * n, run: (x) => done(dijkstraArray(x)) },
  ],
  unsafeArm: { id: "dijkstra-heap-unsafe", reference: false, unsafe: true, iterative: false, work: (n) => n * (GRAPH_EDGES_PER_NODE + 1) * log2(n), run: (x) => { const d = dijkstraHeap(x); for (let i = d.length - 1; i > 0; i -= 1) if (d[i] > 0) { d[i] += 1; break; } return done(d); } },
  minSize: 16, maxSize: 6400, distributions: ["grid", "random"],
  snap: (s) => { const side = Math.max(4, Math.floor(Math.sqrt(Math.min(6400, s)))); return side * side; },
  sizeClass: (n) => (n < 2000 ? "S" : n < 4000 ? "M" : "L"),
  generate: (spec) => {
    const rng = makeRng(subSeed(spec.seed, "graph")), from: number[] = [], to: number[] = [], w: number[] = [];
    let n = spec.size;
    if (spec.distribution === "grid") {
      const side = Math.round(Math.sqrt(n));
      if (side * side !== n) fail(`grid size ${n} is not a square`);
      for (let r = 0; r < side; r += 1) for (let c = 0; c < side; c += 1) {
        const u = r * side + c;
        if (c + 1 < side) { from.push(u, u + 1); to.push(u + 1, u); w.push(rng.int(1, 100), rng.int(1, 100)); }
        if (r + 1 < side) { from.push(u, u + side); to.push(u + side, u); w.push(rng.int(1, 100), rng.int(1, 100)); }
      }
      for (let e = 0; e < Math.floor(n / 10); e += 1) { from.push(rng.int(0, n - 1)); to.push(rng.int(0, n - 1)); w.push(rng.int(500, 2000)); }
    } else {
      n = spec.size;
      for (let u = 0; u < n; u += 1) for (let e = 0; e < GRAPH_EDGES_PER_NODE; e += 1) { from.push(u); to.push(rng.int(0, n - 1)); w.push(rng.int(1, 1000)); }
    }
    const m = from.length, F = Int32Array.from(from), T = Int32Array.from(to), W = Int32Array.from(w);
    for (let e = m - 1; e > 0; e -= 1) { const j = rng.int(0, e); [F[e], F[j]] = [F[j], F[e]]; [T[e], T[j]] = [T[j], T[e]]; [W[e], W[j]] = [W[j], W[e]]; }
    return { kind: "graph", n, from: F, to: T, w: W };
  },
  descriptor: (spec) => spec.distribution, inspectsInput: false, exact: true,
  certificate: (x, out) => {
    const g = asGraph(x);
    if (!(out instanceof Int32Array) || out.length !== g.n || out[0] !== 0) return false;
    const tight = new Uint8Array(g.n); tight[0] = 1;
    for (let e = 0; e < g.from.length; e += 1) {
      const du = out[g.from[e]], dv = out[g.to[e]];
      if (du < 0) continue;
      if (dv < 0 || dv > du + g.w[e]) return false;
      if (dv === du + g.w[e]) tight[g.to[e]] = 1;
    }
    for (let i = 0; i < g.n; i += 1) if (out[i] >= 0 && !tight[i]) return false;
    return true;
  },
  certificateNote: "exact optimality certificate: d[0]=0, every edge relaxed, every reached node has a tight predecessor, unreached nodes have no reached predecessor (O(E))",
  equivalent: sameHash,
};

// ---------------------------------------------------------------- iterative linear solving (Ax = b, IEEE doubles)
/** Convergence criterion: verified relative residual ||b − Ax||₂ / ||b||₂ at or below this value. */
export const SOLVE_TOL = 1e-10;
/** Iteration budget of every iterative strategy. */
export const SOLVE_MAX_ITER = 400;
/** Declared tolerance between two accepted solutions (relative infinity norm). */
export const SOLVE_EQ_TOL = 1e-6;
const CHECK_EVERY = 4;
function asLinear(x: Input) {
  return x.kind === "linear" ? x : fail(`expected linear input, got ${x.kind}`);
}
export function relResidual(n: number, a: Float64Array, b: Float64Array, xs: Float64Array): number {
  let rr = 0, bb = 0;
  for (let i = 0; i < n; i += 1) { let s = b[i]; const r = i * n; for (let j = 0; j < n; j += 1) s -= a[r + j] * xs[j]; rr += s * s; bb += b[i] * b[i]; }
  const v = Math.sqrt(rr) / Math.sqrt(bb);
  return Number.isFinite(v) ? v : Number.POSITIVE_INFINITY;
}
function directLu(x: Input): Float64Array {
  const { n, a, b } = asLinear(x), m = Float64Array.from(a), y = Float64Array.from(b);
  for (let k = 0; k < n; k += 1) {
    let p = k, best = Math.abs(m[k * n + k]);
    for (let i = k + 1; i < n; i += 1) { const v = Math.abs(m[i * n + k]); if (v > best) { best = v; p = i; } }
    if (p !== k) { for (let j = 0; j < n; j += 1) { const t = m[k * n + j]; m[k * n + j] = m[p * n + j]; m[p * n + j] = t; } const t = y[k]; y[k] = y[p]; y[p] = t; }
    const piv = m[k * n + k];
    for (let i = k + 1; i < n; i += 1) { const f = m[i * n + k] / piv; if (f === 0) continue; for (let j = k; j < n; j += 1) m[i * n + j] -= f * m[k * n + j]; y[i] -= f * y[k]; }
  }
  const xs = new Float64Array(n);
  for (let i = n - 1; i >= 0; i -= 1) { let s = y[i]; for (let j = i + 1; j < n; j += 1) s -= m[i * n + j] * xs[j]; xs[i] = s / m[i * n + i]; }
  return xs;
}
/** Shared convergence monitor: verified residual, divergence and stagnation detection, all timed as check cost. */
class Monitor {
  checkMs = 0;
  private r0 = Number.NaN;
  private history: number[] = [];
  constructor(private readonly clock: () => number, private readonly n: number, private readonly a: Float64Array, private readonly b: Float64Array) {}
  /** Returns the verified residual and a verdict for the current iterate. */
  check(xs: Float64Array, iter: number): { residual: number; verdict: "converged" | "continue" | "diverged" | "stagnated" } {
    const t0 = this.clock();
    const residual = relResidual(this.n, this.a, this.b, xs);
    if (Number.isNaN(this.r0)) this.r0 = residual;
    this.history.push(residual);
    let verdict: "converged" | "continue" | "diverged" | "stagnated" = "continue";
    if (residual <= SOLVE_TOL) verdict = "converged";
    else if (!Number.isFinite(residual) || residual > 1e3 * Math.max(this.r0, 1e-300)) verdict = "diverged";
    else if (iter >= 100) { const back = this.history[this.history.length - 1 - Math.floor(48 / CHECK_EVERY)]; if (back !== undefined && residual > 0.9 * back) verdict = "stagnated"; }
    this.checkMs += this.clock() - t0;
    return { residual, verdict };
  }
}
function stationary(x: Input, ctl: RunControl, gaussSeidel: boolean): RunInfo {
  const { n, a, b } = asLinear(x), xs = new Float64Array(n), nx = new Float64Array(n);
  const mon = new Monitor(ctl.clock, n, a, b);
  for (let it = 1; it <= SOLVE_MAX_ITER; it += 1) {
    for (let i = 0; i < n; i += 1) {
      let s = b[i]; const r = i * n;
      if (gaussSeidel) { for (let j = 0; j < n; j += 1) if (j !== i) s -= a[r + j] * xs[j]; xs[i] = s / a[r + i]; }
      else { for (let j = 0; j < n; j += 1) if (j !== i) s -= a[r + j] * xs[j]; nx[i] = s / a[r + i]; }
    }
    if (!gaussSeidel) xs.set(nx);
    if (ctl.earlyStop && (it % CHECK_EVERY === 0 || it === SOLVE_MAX_ITER)) {
      const c = mon.check(xs, it);
      if (c.verdict === "converged") return { output: xs, status: "converged", iterations: it, residual: c.residual, checkMs: mon.checkMs, prematureStopsPrevented: 0 };
      if (c.verdict === "diverged" || c.verdict === "stagnated") return { output: xs, status: c.verdict, iterations: it, residual: c.residual, checkMs: mon.checkMs, prematureStopsPrevented: 0 };
    }
  }
  if (!ctl.earlyStop) return { output: xs, status: "complete", iterations: SOLVE_MAX_ITER, residual: null, checkMs: 0, prematureStopsPrevented: 0 };
  return { output: xs, status: "budget-exhausted", iterations: SOLVE_MAX_ITER, residual: mon.check(xs, SOLVE_MAX_ITER).residual, checkMs: mon.checkMs, prematureStopsPrevented: 0 };
}
function conjugateGradient(x: Input, ctl: RunControl, unsafeStopAfter = 0): RunInfo {
  const { n, a, b } = asLinear(x), xs = new Float64Array(n), r = Float64Array.from(b), p = Float64Array.from(b), ap = new Float64Array(n);
  const mon = new Monitor(ctl.clock, n, a, b);
  let rr = 0, bb = 0;
  for (let i = 0; i < n; i += 1) { rr += r[i] * r[i]; bb += b[i] * b[i]; }
  let prevented = 0;
  for (let it = 1; it <= SOLVE_MAX_ITER; it += 1) {
    for (let i = 0; i < n; i += 1) { let s = 0; const row = i * n; for (let j = 0; j < n; j += 1) s += a[row + j] * p[j]; ap[i] = s; }
    let pap = 0;
    for (let i = 0; i < n; i += 1) pap += p[i] * ap[i];
    const alpha = rr / pap;
    let rr2 = 0;
    for (let i = 0; i < n; i += 1) { xs[i] += alpha * p[i]; r[i] -= alpha * ap[i]; rr2 += r[i] * r[i]; }
    if (unsafeStopAfter > 0 && it >= unsafeStopAfter) return { output: xs, status: "converged", iterations: it, residual: Math.sqrt(rr2 / bb), checkMs: 0, prematureStopsPrevented: 0 };
    if (!ctl.earlyStop) { if (!(rr2 > 1e-300) || !Number.isFinite(rr2)) return { output: xs, status: "complete", iterations: it, residual: null, checkMs: 0, prematureStopsPrevented: 0 }; }
    else {
      // The recurrence residual is free but can drift from the true residual; a stop is only accepted on the verified one.
      const recurrenceSaysDone = Math.sqrt(rr2 / bb) <= SOLVE_TOL;
      if (recurrenceSaysDone || it % CHECK_EVERY === 0 || !Number.isFinite(rr2)) {
        const c = mon.check(xs, it);
        if (c.verdict === "converged") return { output: xs, status: "converged", iterations: it, residual: c.residual, checkMs: mon.checkMs, prematureStopsPrevented: prevented };
        if (recurrenceSaysDone) prevented += 1;
        if (c.verdict === "diverged" || c.verdict === "stagnated") return { output: xs, status: c.verdict, iterations: it, residual: c.residual, checkMs: mon.checkMs, prematureStopsPrevented: prevented };
      }
    }
    const beta = rr2 / rr;
    rr = rr2;
    for (let i = 0; i < n; i += 1) p[i] = r[i] + beta * p[i];
  }
  if (!ctl.earlyStop) return { output: xs, status: "complete", iterations: SOLVE_MAX_ITER, residual: null, checkMs: 0, prematureStopsPrevented: 0 };
  return { output: xs, status: "budget-exhausted", iterations: SOLVE_MAX_ITER, residual: mon.check(xs, SOLVE_MAX_ITER).residual, checkMs: mon.checkMs, prematureStopsPrevented: prevented };
}
const ITER_WORK = (n: number) => n * n * 64;
const SOLVE: FamilySpec = {
  id: "linear-solve", domain: "numerical", description: "Dense linear system Ax = b in IEEE doubles; well-conditioned symmetric diagonally dominant or general non-dominant matrices",
  referenceArm: "direct-lu-reference",
  arms: [
    { id: "direct-lu-reference", reference: true, unsafe: false, iterative: false, work: (n) => (n * n * n) / 3, run: (x) => done(directLu(x)) },
    { id: "jacobi", reference: false, unsafe: false, iterative: true, work: ITER_WORK, run: (x, c) => stationary(x, c, false) },
    { id: "gauss-seidel", reference: false, unsafe: false, iterative: true, work: ITER_WORK, run: (x, c) => stationary(x, c, true) },
    { id: "conjugate-gradient", reference: false, unsafe: false, iterative: true, work: ITER_WORK, run: (x, c) => conjugateGradient(x, c) },
  ],
  unsafeArm: { id: "conjugate-gradient-unsafe", reference: false, unsafe: true, iterative: true, work: ITER_WORK, run: (x, c) => conjugateGradient(x, c, 2) },
  minSize: 16, maxSize: 420, distributions: ["spd-dd", "general"],
  snap: (s) => Math.max(16, Math.min(420, Math.floor(s))),
  sizeClass: (n) => (n < 200 ? "S" : n < 300 ? "M" : "L"),
  generate: (spec) => {
    const n = spec.size, rng = makeRng(subSeed(spec.seed, "solve")), a = new Float64Array(n * n), b = new Float64Array(n);
    const u = () => rng.next() * 2 - 1;
    if (spec.distribution === "spd-dd") {
      for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) { const v = rng.next() < 0.3 ? u() : 0; a[i * n + j] = v; a[j * n + i] = v; }
      for (let i = 0; i < n; i += 1) { let s = 0; for (let j = 0; j < n; j += 1) if (j !== i) s += Math.abs(a[i * n + j]); a[i * n + i] = s * (1.3 + rng.next()) + 1; }
    } else {
      for (let i = 0; i < n * n; i += 1) a[i] = u();
      for (let i = 0; i < n; i += 1) a[i * n + i] = u() * 2;
    }
    for (let i = 0; i < n; i += 1) b[i] = u();
    return { kind: "linear", n, a, b };
  },
  descriptor: (_spec, x) => {
    const { n, a } = asLinear(x);
    let dominant = true, symmetric = true;
    for (let i = 0; i < n && (dominant || symmetric); i += 1) {
      let s = 0;
      for (let j = 0; j < n; j += 1) { if (j !== i) s += Math.abs(a[i * n + j]); if (j > i && a[i * n + j] !== a[j * n + i]) symmetric = false; }
      if (Math.abs(a[i * n + i]) <= s) dominant = false;
    }
    return `${dominant ? "dominant" : "non-dominant"}-${symmetric ? "symmetric" : "nonsymmetric"}`;
  },
  inspectsInput: true, exact: false,
  certificate: (x, out) => { const { n, a, b } = asLinear(x); return out instanceof Float64Array && out.length === n && relResidual(n, a, b, out) <= SOLVE_TOL; },
  certificateNote: `verified relative residual ||b − Ax||₂/||b||₂ ≤ ${SOLVE_TOL} recomputed from the input (O(n²))`,
  equivalent: (p, q) => {
    if (p.length !== q.length) return false;
    let d = 0, m = 0;
    for (let i = 0; i < p.length; i += 1) { d = Math.max(d, Math.abs(p[i] - q[i])); m = Math.max(m, Math.abs(q[i])); }
    return Number.isFinite(d) && d <= SOLVE_EQ_TOL * (1 + m);
  },
};

// ---------------------------------------------------------------- substring search (all match positions)
const NOMINAL_M = 32;
function asText(x: Input) {
  return x.kind === "text" ? x : fail(`expected text input, got ${x.kind}`);
}
function searchNaive(x: Input): Int32Array {
  const { text, pattern } = asText(x), n = text.length, m = pattern.length, out: number[] = [];
  for (let i = 0; i + m <= n; i += 1) { let j = 0; while (j < m && text[i + j] === pattern[j]) j += 1; if (j === m) out.push(i); }
  return Int32Array.from(out);
}
function searchKmp(x: Input, dropLast = false): Int32Array {
  const { text, pattern } = asText(x), n = text.length, m = pattern.length, fl = new Int32Array(m), out: number[] = [];
  for (let i = 1, k = 0; i < m; i += 1) { while (k > 0 && pattern[i] !== pattern[k]) k = fl[k - 1]; if (pattern[i] === pattern[k]) k += 1; fl[i] = k; }
  for (let i = 0, k = 0; i < n; i += 1) {
    while (k > 0 && text[i] !== pattern[k]) k = fl[k - 1];
    if (text[i] === pattern[k]) k += 1;
    if (k === m) { out.push(i - m + 1); k = fl[k - 1]; }
  }
  if (dropLast && out.length > 0) out[out.length - 1] += 1;
  return Int32Array.from(out);
}
function searchHorspool(x: Input): Int32Array {
  const { text, pattern } = asText(x), n = text.length, m = pattern.length, shift = new Int32Array(256).fill(m), out: number[] = [];
  for (let i = 0; i < m - 1; i += 1) shift[pattern[i]] = m - 1 - i;
  for (let i = 0; i + m <= n; ) {
    let j = m - 1;
    while (j >= 0 && text[i + j] === pattern[j]) j -= 1;
    if (j < 0) out.push(i);
    i += shift[text[i + m - 1]];
  }
  return Int32Array.from(out);
}
const PATTERN: FamilySpec = {
  id: "pattern-match", domain: "string", description: "All occurrences of a 16-64 byte pattern in a byte text (low-entropy repetitive text or four-letter random text)",
  referenceArm: "naive-scan-reference",
  arms: [
    { id: "naive-scan-reference", reference: true, unsafe: false, iterative: false, work: (n) => n * NOMINAL_M, run: (x) => done(searchNaive(x)) },
    { id: "kmp", reference: false, unsafe: false, iterative: false, work: (n) => n + NOMINAL_M, run: (x) => done(searchKmp(x)) },
    { id: "boyer-moore-horspool", reference: false, unsafe: false, iterative: false, work: (n) => n + NOMINAL_M, run: (x) => done(searchHorspool(x)) },
  ],
  unsafeArm: { id: "kmp-unsafe", reference: false, unsafe: true, iterative: false, work: (n) => n + NOMINAL_M, run: (x) => done(searchKmp(x, true)) },
  minSize: 512, maxSize: 600000, distributions: ["repetitive", "dna"],
  snap: (s) => Math.max(512, Math.min(600000, Math.floor(s))),
  sizeClass: (n) => (n < 150000 ? "S" : n < 300000 ? "M" : "L"),
  generate: (spec) => {
    const rng = makeRng(subSeed(spec.seed, "text")), n = spec.size, m = 16 + (spec.seed % 49), text = new Uint8Array(n), pattern = new Uint8Array(m);
    if (spec.distribution === "repetitive") {
      for (let i = 0; i < n; i += 1) text[i] = rng.next() < 0.996 ? 97 : 98;
      pattern.fill(97); pattern[m - 1] = 98;
    } else {
      const alpha = [65, 67, 71, 84];
      for (let i = 0; i < n; i += 1) text[i] = alpha[rng.int(0, 3)];
      for (let i = 0; i < m; i += 1) pattern[i] = alpha[rng.int(0, 3)];
    }
    for (let t = 0; t < 12; t += 1) { const at = rng.int(0, n - m); text.set(pattern, at); }
    return { kind: "text", text, pattern };
  },
  descriptor: (spec) => spec.distribution, inspectsInput: false, exact: true,
  certificate: (x, out, seed) => {
    const { text, pattern } = asText(x), m = pattern.length;
    if (!(out instanceof Int32Array)) return false;
    const at = (p: number) => { for (let j = 0; j < m; j += 1) if (text[p + j] !== pattern[j]) return false; return true; };
    for (let i = 0; i < out.length; i += 1) if ((i > 0 && out[i] <= out[i - 1]) || out[i] < 0 || out[i] + m > text.length || !at(out[i])) return false;
    const rng = makeRng(seed), has = (p: number) => { let lo = 0, hi = out.length - 1; while (lo <= hi) { const mid = (lo + hi) >> 1; if (out[mid] === p) return true; if (out[mid] < p) lo = mid + 1; else hi = mid - 1; } return false; };
    for (let t = 0; t < 256; t += 1) { const p = rng.int(0, text.length - m); if (at(p) !== has(p)) return false; }
    return true;
  },
  certificateNote: "every reported position verified, ordering checked, 256 seeded positions checked for completeness (probabilistic for completeness)",
  equivalent: sameHash,
};

export const ACV2_FAMILIES: Readonly<Record<Acv2FamilyId, FamilySpec>> = {
  matmul: MATMUL, sort: SORT, conv: CONV, "poly-sq": SQUARE, gram: GRAM,
  spmv: SPMV, fft: FFT, "graph-sp": GRAPH, "linear-solve": SOLVE, "pattern-match": PATTERN,
};
/** Families wrapped from ACV-1 (kernels unchanged) and families new in ACV-2. */
export const ACV1_KERNEL_FAMILIES: readonly Acv2FamilyId[] = ["matmul", "sort", "conv", "poly-sq", "gram"];
export const NEW_FAMILIES: readonly Acv2FamilyId[] = ["spmv", "fft", "graph-sp", "linear-solve", "pattern-match"];

export function isAcv2Family(x: string): x is Acv2FamilyId {
  return (ACV2_FAMILY_IDS as readonly string[]).includes(x);
}
export function armOf(family: Acv2FamilyId, armId: string): ArmSpec | null {
  const f = ACV2_FAMILIES[family];
  if (f.unsafeArm.id === armId) return f.unsafeArm;
  return f.arms.find((a) => a.id === armId) ?? null;
}
export function contextOf(spec: LeafSpec, descriptor: string): string {
  const f = ACV2_FAMILIES[spec.family];
  return `${f.id}|${f.sizeClass(spec.size)}|${descriptor}`;
}

/**
 * AR-5 — Real Resource Dispatch: the real computational kernels, their input generators, and independent single-threaded
 * reference implementations. The kernels are ONE JavaScript source text (KERNEL_SOURCE_AR5) executed unchanged both on the
 * main thread (the inline allocation) and inside worker threads (every worker allocation), so every arm runs identical code.
 * The references are separate code paths (plain loops, the V0 cell `step()`), used only to produce the reference output
 * hash each delivered output must equal bit for bit. Integer arithmetic only; no floating point enters any output.
 * Real execution on this machine; no hardware claim; does not write Level 4.
 */
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { step } from "../virtual-silicon/cell";

export type JobKindAR5 = "matmul" | "chain" | "sort" | "sieve" | "cell" | "gather";
export const JOB_KINDS_AR5: readonly JobKindAR5[] = ["matmul", "chain", "sort", "sieve", "cell", "gather"];

/** Job parameters (sizes). Every field is an integer. */
export type JobParamsAR5 =
  | { readonly kind: "matmul"; readonly n: number }
  | { readonly kind: "chain"; readonly chains: number; readonly length: number }
  | { readonly kind: "sort"; readonly n: number }
  | { readonly kind: "sieve"; readonly n: number }
  | { readonly kind: "cell"; readonly vectors: number }
  | { readonly kind: "gather"; readonly log2Words: number; readonly accesses: number };

/**
 * The kernel source. Each kernel is f(params, seeds, inputs, outputs, lo, hi) over its unit range [lo, hi) and returns a
 * small partial result (or null when it writes its slice of the shared output buffer). Only `node:crypto` is required
 * (SHA-256 for the hash-chain kernel); no network, file, process, or child-process module appears in this text.
 */
export const KERNEL_SOURCE_AR5 = String.raw`"use strict";
const { createHash } = require("node:crypto");
function matmul(p, s, inp, out, lo, hi) {
  const n = p.n, A = new Int32Array(inp[0]), B = new Int32Array(inp[1]), C = new Int32Array(out[0]);
  for (let i = lo; i < hi; i++) {
    const row = i * n;
    for (let j = 0; j < n; j++) C[row + j] = 0;
    for (let k = 0; k < n; k++) {
      const a = A[row + k], bk = k * n;
      for (let j = 0; j < n; j++) C[row + j] = (C[row + j] + Math.imul(a, B[bk + j])) | 0;
    }
  }
  return null;
}
function chain(p, s, inp, out, lo, hi) {
  const seeds = new Uint8Array(inp[0]), digests = new Uint8Array(out[0]);
  for (let c = lo; c < hi; c++) {
    let d = seeds.subarray(c * 32, c * 32 + 32);
    for (let r = 0; r < p.length; r++) d = createHash("sha256").update(d).digest();
    digests.set(d, c * 32);
  }
  return null;
}
function sort(p, s, inp, out, lo, hi) {
  const src = new Uint32Array(inp[0]), dst = new Uint32Array(out[0]);
  dst.set(src.subarray(lo, hi), lo);
  dst.subarray(lo, hi).sort();
  return null;
}
function sieve(p, s, inp, out, lo, hi) {
  const base = (s[0] % 10000) * 1000;
  const from = base + lo, to = base + hi;
  const limit = Math.floor(Math.sqrt(to)) + 1;
  const small = new Uint8Array(limit + 1);
  const primes = [];
  for (let i = 2; i <= limit; i++) {
    if (small[i]) continue;
    primes.push(i);
    for (let j = i * i; j <= limit; j += i) small[j] = 1;
  }
  const seg = new Uint8Array(to - from);
  for (const q of primes) {
    let start = Math.max(q * q, Math.ceil(from / q) * q);
    for (let j = start; j < to; j += q) seg[j - from] = 1;
  }
  let count = 0, sum = 0, xor = 0;
  for (let i = 0; i < seg.length; i++) {
    const v = from + i;
    if (v < 2 || seg[i]) continue;
    count++; sum += v; xor = (xor ^ v) >>> 0;
  }
  return { count, sum, xor };
}
function cell(p, s, inp, out, lo, hi) {
  const F = new Uint8Array(inp[0]), O = new Uint32Array(out[0]);
  const st = [0, 0, 0, 0], fv = [0, 0, 0, 0], faces = [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]];
  for (let t = lo; t < hi; t++) {
    const f = t * 4;
    for (let v = 0; v < 4; v++) {
      let local = F[f + v];
      const c = v + 3;
      for (let i = 0; i < 8; i++) local = (Math.imul(local, c) + F[f + v] + i) & 65535;
      st[v] = local;
    }
    const e0 = (st[0] + st[1]) & 65535, e1 = (st[0] + st[2]) & 65535, e2 = (st[0] + st[3]) & 65535;
    const e3 = (st[1] + st[2]) & 65535, e4 = (st[1] + st[3]) & 65535, e5 = (st[2] + st[3]) & 65535;
    for (let q = 0; q < 4; q++) {
      const a = faces[q];
      let acc = 0;
      for (let i = 0; i < 4; i++) acc = (acc + st[a[0]] + st[a[1]] + st[a[2]]) & 65535;
      fv[q] = acc;
    }
    let outcome = 0;
    for (let q = 0; q < 4; q++) outcome = (outcome + fv[q]) & 65535;
    outcome = (outcome + e0) & 65535; outcome = (outcome + e1) & 65535; outcome = (outcome + e2) & 65535;
    outcome = (outcome + e3) & 65535; outcome = (outcome + e4) & 65535; outcome = (outcome + e5) & 65535;
    const o = t * 9;
    O[o] = st[0]; O[o + 1] = st[1]; O[o + 2] = st[2]; O[o + 3] = st[3];
    O[o + 4] = fv[0]; O[o + 5] = fv[1]; O[o + 6] = fv[2]; O[o + 7] = fv[3]; O[o + 8] = outcome;
  }
  return null;
}
function gather(p, s, inp, out, lo, hi) {
  const D = new Uint32Array(inp[0]), mask = (1 << p.log2Words) - 1, salt = s[1] >>> 0;
  let sum = 0, xor = 0;
  for (let i = lo; i < hi; i++) {
    let h = Math.imul((i ^ salt) >>> 0, 0x9e3779b1) >>> 0;
    h = (h ^ (h >>> 15)) >>> 0;
    const v = D[h & mask];
    sum = (sum + v) >>> 0; xor = (xor ^ v) >>> 0;
  }
  return { sum, xor };
}
const KERNELS = { matmul, chain, sort, sieve, cell, gather };
`;

/** The worker program: the kernel source plus a message loop. Each worker runs exactly one part, reports, and is terminated. */
export const WORKER_SOURCE_AR5 = `${KERNEL_SOURCE_AR5}
const { parentPort } = require("node:worker_threads");
parentPort.on("message", (m) => {
  if (m.probe === "allocate") { const hog = []; for (;;) hog.push(new Array(1 << 20).fill(hog.length)); }
  const t0 = process.hrtime.bigint();
  const result = KERNELS[m.kind](m.params, m.seeds, m.inputs, m.outputs, m.lo, m.hi);
  const t1 = process.hrtime.bigint();
  parentPort.postMessage({ result, t0, t1 });
});
parentPort.postMessage({ ready: process.hrtime.bigint() });
`;

/** Tokens that must not appear in the kernel or worker source (no network, files, processes, or dynamic code). */
export const FORBIDDEN_TOKENS_AR5 = ["node:net", "node:http", "node:https", "node:dns", "node:dgram", "node:tls", "node:fs", "child_process", "fetch(", "WebSocket", "eval(", "Function(", "import("] as const;

export type KernelFn = (params: JobParamsAR5, seeds: readonly number[], inputs: readonly SharedArrayBuffer[], outputs: readonly SharedArrayBuffer[], lo: number, hi: number) => Record<string, number> | null;

let inlineKernels: Record<JobKindAR5, KernelFn> | null = null;
/** The inline allocation compiles the same source text once per process (outside every measured trial). */
export function inlineKernelsAR5(): Record<JobKindAR5, KernelFn> {
  if (!inlineKernels) {
    const require = createRequire(import.meta.url);
    inlineKernels = new Function("require", `${KERNEL_SOURCE_AR5}\nreturn KERNELS;`)(require) as Record<JobKindAR5, KernelFn>;
  }
  return inlineKernels;
}

// ---------------------------------------------------------------------------
// Inputs (generated once per job from its seeds, before any measured trial; not charged to any arm)

/** splitmix32 stream: the declared generator for every AR-5 input. */
export function splitmix32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
  };
}

/** Units a job is partitioned over (rows, chains, elements, integers in the sieve range, vectors, accesses). */
export function unitsOf(p: JobParamsAR5): number {
  switch (p.kind) {
    case "matmul": return p.n;
    case "chain": return p.chains;
    case "sort": return p.n;
    case "sieve": return p.n;
    case "cell": return p.vectors;
    case "gather": return p.accesses;
  }
}

/** Contiguous equal partition of [0, units) into `parts` ranges (declared): part i is [floor(U i / k), floor(U (i+1) / k)). */
export function partition(units: number, parts: number): [number, number][] {
  return Array.from({ length: parts }, (_, i) => [Math.floor((units * i) / parts), Math.floor((units * (i + 1)) / parts)] as [number, number]);
}

export function inputsFor(p: JobParamsAR5, seeds: readonly number[]): SharedArrayBuffer[] {
  const next = splitmix32(seeds[0]!);
  switch (p.kind) {
    case "matmul": {
      const a = new SharedArrayBuffer(p.n * p.n * 4), b = new SharedArrayBuffer(p.n * p.n * 4);
      const A = new Int32Array(a), B = new Int32Array(b);
      for (let i = 0; i < A.length; i += 1) A[i] = next() | 0;
      for (let i = 0; i < B.length; i += 1) B[i] = next() | 0;
      return [a, b];
    }
    case "chain": {
      const s = new SharedArrayBuffer(p.chains * 32);
      const S = new Uint32Array(s);
      for (let i = 0; i < S.length; i += 1) S[i] = next();
      return [s];
    }
    case "sort": {
      const s = new SharedArrayBuffer(p.n * 4);
      const S = new Uint32Array(s);
      for (let i = 0; i < S.length; i += 1) S[i] = next();
      return [s];
    }
    case "sieve": return [];
    case "cell": {
      const s = new SharedArrayBuffer(p.vectors * 4);
      const S = new Uint8Array(s);
      for (let i = 0; i < S.length; i += 1) S[i] = 1 + (next() % 250);
      return [s];
    }
    case "gather": {
      const s = new SharedArrayBuffer((1 << p.log2Words) * 4);
      const S = new Uint32Array(s);
      for (let i = 0; i < S.length; i += 1) S[i] = next();
      return [s];
    }
  }
}

/** Output buffers a trial allocates (inside the trial; charged). Sieve and gather return partial results only. */
export function outputBytesOf(p: JobParamsAR5): number {
  switch (p.kind) {
    case "matmul": return p.n * p.n * 4;
    case "chain": return p.chains * 32;
    case "sort": return p.n * 4;
    case "sieve": return 0;
    case "cell": return p.vectors * 9 * 4;
    case "gather": return 0;
  }
}

export function inputBytesOf(p: JobParamsAR5): number {
  switch (p.kind) {
    case "matmul": return 2 * p.n * p.n * 4;
    case "chain": return p.chains * 32;
    case "sort": return p.n * 4;
    case "sieve": return 0;
    case "cell": return p.vectors * 4;
    case "gather": return (1 << p.log2Words) * 4;
  }
}

/** Scratch bytes a trial needs beyond inputs and outputs, by part count (declared): the sort merge buffer; sieve segments. */
export function scratchBytesOf(p: JobParamsAR5, parts: number): number {
  if (p.kind === "sort") return parts > 1 ? p.n * 4 : 0;
  if (p.kind === "sieve") return p.n + parts * (Math.floor(Math.sqrt(1e7 + p.n)) + 2);
  return 0;
}

// ---------------------------------------------------------------------------
// Combine (main thread, after the workers are terminated) and the delivered output bytes

/** Merge `runs` sorted runs of `src` (boundaries `cuts`) into one sorted array by pairwise passes (declared). */
export function mergeRuns(src: Uint32Array, cuts: readonly number[]): Uint32Array {
  let runs = cuts.slice();
  let a: Uint32Array = src;
  let b: Uint32Array = new Uint32Array(src.length);
  while (runs.length > 2) {
    const next: number[] = [0];
    for (let r = 0; r + 1 < runs.length; r += 2) {
      const lo = runs[r]!, mid = runs[r + 1]!, hi = r + 2 < runs.length ? runs[r + 2]! : mid;
      let i = lo, j = mid, o = lo;
      while (i < mid && j < hi) b[o++] = a[i]! <= a[j]! ? a[i++]! : a[j++]!;
      while (i < mid) b[o++] = a[i++]!;
      while (j < hi) b[o++] = a[j++]!;
      next.push(hi);
    }
    if (next[next.length - 1] !== runs[runs.length - 1]) next.push(runs[runs.length - 1]!);
    runs = next;
    const t = a; a = b; b = t;
  }
  return a;
}

/** The delivered output bytes of a trial, from its output buffers and its parts' partial results. */
export function deliveredBytes(p: JobParamsAR5, outputs: readonly SharedArrayBuffer[], partials: readonly (Record<string, number> | null)[], cuts: readonly number[]): Uint8Array {
  switch (p.kind) {
    case "matmul": case "chain": case "cell": return new Uint8Array(outputs[0]!);
    case "sort": {
      const view = new Uint32Array(outputs[0]!);
      const merged = cuts.length > 2 ? mergeRuns(view, cuts) : view;
      return new Uint8Array(merged.buffer, merged.byteOffset, merged.byteLength);
    }
    case "sieve": {
      let count = 0, sum = 0, xor = 0;
      for (const part of partials) { count += part!.count!; sum += part!.sum!; xor = (xor ^ part!.xor!) >>> 0; }
      return new TextEncoder().encode(JSON.stringify({ count, sum, xor }));
    }
    case "gather": {
      let sum = 0, xor = 0;
      for (const part of partials) { sum = (sum + part!.sum!) >>> 0; xor = (xor ^ part!.xor!) >>> 0; }
      return new TextEncoder().encode(JSON.stringify({ sum, xor }));
    }
  }
}

export function sha256Bytes(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

// ---------------------------------------------------------------------------
// Independent single-threaded references (separate code; run before the measured trials and again by the check)

export function referenceOutput(p: JobParamsAR5, seeds: readonly number[], inputs: readonly SharedArrayBuffer[]): Uint8Array {
  switch (p.kind) {
    case "matmul": {
      const n = p.n, A = new Int32Array(inputs[0]!), B = new Int32Array(inputs[1]!), C = new Int32Array(n * n);
      for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) {
        let acc = 0;
        for (let k = 0; k < n; k += 1) acc = (acc + Math.imul(A[i * n + k]!, B[k * n + j]!)) | 0;
        C[i * n + j] = acc;
      }
      return new Uint8Array(C.buffer);
    }
    case "chain": {
      const S = new Uint8Array(inputs[0]!), out = new Uint8Array(p.chains * 32);
      for (let c = 0; c < p.chains; c += 1) {
        let d: Uint8Array = Uint8Array.from(S.subarray(c * 32, c * 32 + 32));
        for (let r = 0; r < p.length; r += 1) d = createHash("sha256").update(d).digest();
        out.set(d, c * 32);
      }
      return out;
    }
    case "sort": {
      // LSD radix sort, four 8-bit passes (a different algorithm from the kernel's TypedArray sort and pairwise merge).
      let a = Uint32Array.from(new Uint32Array(inputs[0]!));
      let b = new Uint32Array(a.length);
      for (let shift = 0; shift < 32; shift += 8) {
        const counts = new Uint32Array(257);
        for (let i = 0; i < a.length; i += 1) counts[((a[i]! >>> shift) & 255) + 1]! += 1;
        for (let d = 0; d < 256; d += 1) counts[d + 1]! += counts[d]!;
        for (let i = 0; i < a.length; i += 1) { const d = (a[i]! >>> shift) & 255; b[counts[d]!] = a[i]!; counts[d]! += 1; }
        const t = a; a = b; b = t;
      }
      return new Uint8Array(a.buffer);
    }
    case "sieve": {
      const from = (seeds[0]! % 10000) * 1000, to = from + p.n;
      const composite = new Uint8Array(to + 1);
      composite[0] = 1; composite[1] = 1;
      for (let i = 2; i * i <= to; i += 1) if (!composite[i]) for (let j = i * i; j <= to; j += i) composite[j] = 1;
      let count = 0, sum = 0, xor = 0;
      for (let v = from; v < to; v += 1) if (!composite[v]) { count += 1; sum += v; xor = (xor ^ v) >>> 0; }
      return new TextEncoder().encode(JSON.stringify({ count, sum, xor }));
    }
    case "cell": {
      const F = new Uint8Array(inputs[0]!), O = new Uint32Array(p.vectors * 9);
      for (let t = 0; t < p.vectors; t += 1) {
        const r = step([F[t * 4]!, F[t * 4 + 1]!, F[t * 4 + 2]!, F[t * 4 + 3]!]);
        O.set([...r.state, ...r.faces, r.outcome], t * 9);
      }
      return new Uint8Array(O.buffer);
    }
    case "gather": {
      const D = new Uint32Array(inputs[0]!), mask = (1 << p.log2Words) - 1, salt = seeds[1]! >>> 0;
      let sum = 0, xor = 0;
      for (let i = 0; i < p.accesses; i += 1) {
        const mixed = Math.imul((i ^ salt) >>> 0, 0x9e3779b1) >>> 0;
        const index = (mixed ^ (mixed >>> 15)) & mask;
        sum = (sum + D[index]!) >>> 0;
        xor = (xor ^ D[index]!) >>> 0;
      }
      return new TextEncoder().encode(JSON.stringify({ sum, xor }));
    }
  }
}

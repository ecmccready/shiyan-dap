/**
 * M376 - CPU_LIVE Execution Verifier and Prediction-Residual Oracle
 * (Pass 2, PR 4 of 5, M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear
 * Compute Dynamics Engine).
 *
 * Runs baseline and candidate schedules on real host CPU kernels across the
 * four M254 Blackwell-Reference benchmark classes, using the same deterministic
 * inputs (mulberry32 seeds) and the same deterministic model-unit formulas as
 * the live M254 suite:
 *
 *   matrix-mult           naive i-j-k vs cache-tiled i-k-j (tile 8, 16, 32, 64, 96)
 *   memory-hierarchy      strided vs blocked traversal (block 512, 4096, 16384, 65536)
 *   interconnect-network  pairwise all-to-all vs ring-chunk all-reduce (chunks 2, 4, 8, 16)
 *   llm-inference-runtime full-recompute decode vs KV-reuse decode, plus a
 *                         segmented KV-reuse candidate that re-projects each
 *                         segment prefix (segment 16, 32)
 *
 * The M254 baseline and structured endpoints are anchored to the live M254
 * suite: their output digests and deterministic units must match M254 exactly.
 *
 * Every candidate output is compared with the baseline output by SHA-256
 * (bit-exact, or canonical 1e-12 rounding for the LLM class). Only
 * exactness-verified candidates receive verified useful computation credit.
 *
 * Prediction-residual oracle: each executed schedule is mapped to the canonical
 * state X = [C, M, B, L, P] with a policy coordinate P derived from the
 * schedule control (0 = baseline control, 1 = the M254 structured control,
 * clipped to [0, 1]). The live deterministic model-unit cost ratio is compared
 * against the SIMULATION_ONLY linear and nonlinear (K(X) coupling) predictions
 * calibrated on the live M254 endpoints, and the exact residual error is
 * reported per schedule, including for interior controls that were never used
 * in calibration (an out-of-calibration-design check).
 *
 * Host wall-clock timings are recorded only as excluded telemetry and kept
 * strictly outside every SHA-256 digest. Nothing is measured on a GPU; the
 * interconnect class is in-process CPU emulation. CPU_LIVE governs.
 *
 * Self-contained: depends only on node:crypto, node:perf_hooks and the live M254 suite.
 */

import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import {
  BENCHMARK_CLASS_IDS,
  M254_HONESTY_FOOTER,
  runBlackwellReferenceSuite,
  type BenchmarkClassId,
  type BenchmarkClassResult,
} from "../production-execution/blackwell-reference-suite";

export const M376_CONTRACT = "aethel.nonlinear-compute-dynamics.cpu-live-residual-verifier/1" as const;
export const M376_MILESTONE = "M376" as const;
export const M376_SCHEMA_VERSION = "m376-cpu-live-residual-verifier-v1" as const;
export const M376_SEQUENCE = "M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine" as const;
export const HONESTY_FOOTER = M254_HONESTY_FOOTER;

export const RIDGE_LAMBDA_LINEAR = 0.001 as const;
export const RIDGE_LAMBDA_COUPLING = 0.1 as const;

export type StateVector = readonly [number, number, number, number, number];
export type ScheduleRole = "BASELINE" | "M254_STRUCTURED" | "CANDIDATE_VARIANT";

export class VerifierValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VerifierValidationError";
  }
}

// ---------------------------------------------------------------------------
// Deterministic helpers (identical to M254)
// ---------------------------------------------------------------------------

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map((v) => stableStringify(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k])).join(",") + "}";
}

export function sha256Json(value: unknown): string {
  return createHash("sha256").update(stableStringify(value)).digest("hex");
}

export function round12(x: number): number {
  const r = Math.round(x * 1e12) / 1e12;
  return r === 0 ? 0 : r;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function filled(count: number, seed: number): Float64Array {
  const rnd = mulberry32(seed);
  const out = new Float64Array(count);
  for (let i = 0; i < count; i++) out[i] = rnd() * 2 - 1;
  return out;
}

function sha256Bytes(buf: Float64Array): string {
  return createHash("sha256").update(Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength)).digest("hex");
}

function maxAbsDiff(a: Float64Array, b: Float64Array): number {
  if (a.length !== b.length) return Number.POSITIVE_INFINITY;
  let m = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i] - b[i]);
    if (d > m) m = d;
  }
  return m;
}

function canonicalRound12(a: Float64Array): Float64Array {
  const out = new Float64Array(a.length);
  for (let i = 0; i < a.length; i++) {
    const r = Math.round(a[i] * 1e12) / 1e12;
    out[i] = r === 0 ? 0 : r;
  }
  return out;
}

function saturate(x: number): number {
  if (!Number.isFinite(x) || x < 0) throw new VerifierValidationError("invalid state mapping input " + String(x));
  return x / (1 + x);
}

// ---------------------------------------------------------------------------
// Kernels (same algorithms as M254, parameterized by schedule control)
// ---------------------------------------------------------------------------

function matmulNaive(a: Float64Array, b: Float64Array, n: number): Float64Array {
  const c = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let k = 0; k < n; k++) s += a[i * n + k] * b[k * n + j];
      c[i * n + j] = s;
    }
  }
  return c;
}

function matmulTiled(a: Float64Array, b: Float64Array, n: number, tile: number): Float64Array {
  const c = new Float64Array(n * n);
  for (let ii = 0; ii < n; ii += tile) {
    const iMax = Math.min(ii + tile, n);
    for (let kk = 0; kk < n; kk += tile) {
      const kMax = Math.min(kk + tile, n);
      for (let jj = 0; jj < n; jj += tile) {
        const jMax = Math.min(jj + tile, n);
        for (let i = ii; i < iMax; i++) {
          for (let k = kk; k < kMax; k++) {
            const aik = a[i * n + k];
            const bRow = k * n;
            const cRow = i * n;
            for (let j = jj; j < jMax; j++) c[cRow + j] += aik * b[bRow + j];
          }
        }
      }
    }
  }
  return c;
}

function stridedTraverse(buf: Float64Array, stride: number): Float64Array {
  const n = buf.length;
  const out = new Float64Array(n);
  for (let s = 0; s < stride; s++) {
    for (let i = s; i < n; i += stride) out[i] = buf[i] * 1.5 + 0.25;
  }
  return out;
}

function blockedTraverse(buf: Float64Array, block: number): Float64Array {
  const n = buf.length;
  const out = new Float64Array(n);
  for (let bStart = 0; bStart < n; bStart += block) {
    const end = Math.min(bStart + block, n);
    for (let i = bStart; i < end; i++) out[i] = buf[i] * 1.5 + 0.25;
  }
  return out;
}

function sumRanksInOrder(ranks: readonly Float64Array[], n: number): Float64Array {
  const out = new Float64Array(n);
  for (let r = 0; r < ranks.length; r++) {
    const src = ranks[r];
    for (let i = 0; i < n; i++) out[i] += src[i];
  }
  return out;
}

function pairwiseAllReduce(ranks: readonly Float64Array[], n: number): Float64Array[] {
  const results: Float64Array[] = [];
  for (let dst = 0; dst < ranks.length; dst++) {
    const gathered: Float64Array[] = [];
    for (let src = 0; src < ranks.length; src++) gathered.push(Float64Array.from(ranks[src]));
    results.push(sumRanksInOrder(gathered, n));
  }
  return results;
}

function ringChunkAllReduce(ranks: readonly Float64Array[], n: number, chunks: number): Float64Array[] {
  const r = ranks.length;
  const chunkSize = Math.ceil(n / chunks);
  const reduced: Float64Array[] = [];
  for (let c = 0; c < chunks; c++) {
    const start = c * chunkSize;
    const end = Math.min(start + chunkSize, n);
    const len = Math.max(0, end - start);
    const acc = new Float64Array(len);
    for (let src = 0; src < r; src++) {
      const s = ranks[src];
      for (let i = 0; i < len; i++) acc[i] += s[start + i];
    }
    reduced.push(acc);
  }
  const outputs: Float64Array[] = [];
  for (let dst = 0; dst < r; dst++) {
    const out = new Float64Array(n);
    for (let c = 0; c < chunks; c++) out.set(reduced[c], c * chunkSize);
    outputs.push(out);
  }
  return outputs;
}

function project(x: Float64Array, w: Float64Array, dModel: number, dHead: number, out: Float64Array, offset: number): void {
  for (let j = 0; j < dHead; j++) {
    let s = 0;
    for (let i = 0; i < dModel; i++) s += x[i] * w[i * dHead + j];
    out[offset + j] = s;
  }
}

function attend(q: Float64Array, kCache: Float64Array, vCache: Float64Array, len: number, dHead: number, out: Float64Array, offset: number): void {
  const scores = new Float64Array(len);
  const scale = 1 / Math.sqrt(dHead);
  let maxScore = Number.NEGATIVE_INFINITY;
  for (let t = 0; t < len; t++) {
    let s = 0;
    for (let j = 0; j < dHead; j++) s += q[j] * kCache[t * dHead + j];
    scores[t] = s * scale;
    if (scores[t] > maxScore) maxScore = scores[t];
  }
  let denom = 0;
  for (let t = 0; t < len; t++) {
    scores[t] = Math.exp(scores[t] - maxScore);
    denom += scores[t];
  }
  for (let j = 0; j < dHead; j++) {
    let s = 0;
    for (let t = 0; t < len; t++) s += (scores[t] / denom) * vCache[t * dHead + j];
    out[offset + j] = s;
  }
}

interface DecodeOutcome {
  readonly outputs: Float64Array;
  readonly projections: number;
  readonly kvWrites: number;
}

function decodeFullRecompute(tokens: Float64Array, steps: number, dModel: number, dHead: number, wq: Float64Array, wk: Float64Array, wv: Float64Array): DecodeOutcome {
  const outputs = new Float64Array(steps * dHead);
  let projections = 0;
  for (let step = 1; step <= steps; step++) {
    const kCache = new Float64Array(step * dHead);
    const vCache = new Float64Array(step * dHead);
    for (let t = 0; t < step; t++) {
      const x = tokens.subarray(t * dModel, (t + 1) * dModel);
      project(x, wk, dModel, dHead, kCache, t * dHead);
      project(x, wv, dModel, dHead, vCache, t * dHead);
      projections += 2;
    }
    const q = new Float64Array(dHead);
    project(tokens.subarray((step - 1) * dModel, step * dModel), wq, dModel, dHead, q, 0);
    projections += 1;
    attend(q, kCache, vCache, step, dHead, outputs, (step - 1) * dHead);
  }
  let kvWrites = 0;
  for (let s = 1; s <= steps; s++) kvWrites += 2 * s * dHead;
  return { outputs, projections, kvWrites };
}

function decodeKvReuse(tokens: Float64Array, steps: number, dModel: number, dHead: number, wq: Float64Array, wk: Float64Array, wv: Float64Array): DecodeOutcome {
  const outputs = new Float64Array(steps * dHead);
  const kCache = new Float64Array(steps * dHead);
  const vCache = new Float64Array(steps * dHead);
  let projections = 0;
  for (let step = 1; step <= steps; step++) {
    const x = tokens.subarray((step - 1) * dModel, step * dModel);
    project(x, wk, dModel, dHead, kCache, (step - 1) * dHead);
    project(x, wv, dModel, dHead, vCache, (step - 1) * dHead);
    const q = new Float64Array(dHead);
    project(x, wq, dModel, dHead, q, 0);
    projections += 3;
    attend(q, kCache, vCache, step, dHead, outputs, (step - 1) * dHead);
  }
  return { outputs, projections, kvWrites: 2 * steps * dHead };
}

/**
 * Segmented KV reuse: at the first step of each segment the whole prefix is
 * re-projected into the cache, then the cache is extended token by token.
 * segment = 1 degenerates to full recompute; segment >= steps is full KV reuse.
 */
function decodeSegmentedKvReuse(tokens: Float64Array, steps: number, dModel: number, dHead: number, wq: Float64Array, wk: Float64Array, wv: Float64Array, segment: number): DecodeOutcome {
  if (!Number.isInteger(segment) || segment < 1) throw new VerifierValidationError("segment must be a positive integer");
  const outputs = new Float64Array(steps * dHead);
  const kCache = new Float64Array(steps * dHead);
  const vCache = new Float64Array(steps * dHead);
  let projections = 0;
  let kvWrites = 0;
  let cachedThrough = 0; // number of prefix tokens currently valid in the cache
  for (let step = 1; step <= steps; step++) {
    const segStart = Math.floor((step - 1) / segment) * segment; // 0-based index of segment start
    // At the first step of each segment the whole prefix is re-projected (cachedThrough = 0).
    if (step === segStart + 1) cachedThrough = 0;
    else if (cachedThrough < segStart) cachedThrough = segStart;
    for (let t = cachedThrough; t < step; t++) {
      const x = tokens.subarray(t * dModel, (t + 1) * dModel);
      project(x, wk, dModel, dHead, kCache, t * dHead);
      project(x, wv, dModel, dHead, vCache, t * dHead);
      projections += 2;
      kvWrites += 2 * dHead;
    }
    cachedThrough = step;
    const q = new Float64Array(dHead);
    project(tokens.subarray((step - 1) * dModel, step * dModel), wq, dModel, dHead, q, 0);
    projections += 1;
    attend(q, kCache, vCache, step, dHead, outputs, (step - 1) * dHead);
  }
  return { outputs, projections, kvWrites };
}

// ---------------------------------------------------------------------------
// Schedule execution records
// ---------------------------------------------------------------------------

interface ExecutedSchedule {
  readonly classId: BenchmarkClassId;
  readonly scheduleId: string;
  readonly role: ScheduleRole;
  readonly controlDescription: string;
  readonly policyCoordinate: number;
  readonly policyClipped: boolean;
  readonly deterministicUnits: number;
  readonly outputSha256: string;
  readonly maxAbsDifference: number;
  readonly executionMs: number;
}

interface ClassExecution {
  readonly classId: BenchmarkClassId;
  readonly baselineOutputSha256: string;
  readonly comparison: "BIT_EXACT_SHA256" | "CANONICAL_ROUNDING_1E-12_SHA256";
  readonly tolerance: number;
  readonly schedules: readonly ExecutedSchedule[];
  readonly baselineMs: number;
}

const CACHE_LINE_DOUBLES = 8;

function clipPolicy(p: number): { p: number; clipped: boolean } {
  if (p < 0) return { p: 0, clipped: true };
  if (p > 1) return { p: 1, clipped: true };
  return { p: round12(p), clipped: false };
}

function runMatrixClass(): ClassExecution {
  const n = 192;
  const a = filled(n * n, 0x254a);
  const b = filled(n * n, 0x254b);
  const t0 = performance.now();
  const ref = matmulNaive(a, b, n);
  const t1 = performance.now();
  const refSha = sha256Bytes(ref);
  const aTouches = (n * n * n) / CACHE_LINE_DOUBLES;
  const baselineUnits = n * n * n + aTouches + (n * n * n) / CACHE_LINE_DOUBLES;
  const schedules: ExecutedSchedule[] = [
    {
      classId: "matrix-mult",
      scheduleId: "naive-i-j-k",
      role: "BASELINE",
      controlDescription: "naive row-by-column (i-j-k)",
      policyCoordinate: 0,
      policyClipped: false,
      deterministicUnits: baselineUnits,
      outputSha256: refSha,
      maxAbsDifference: 0,
      executionMs: t1 - t0,
    },
  ];
  for (const tile of [8, 16, 32, 64, 96]) {
    const s0 = performance.now();
    const out = matmulTiled(a, b, n, tile);
    const s1 = performance.now();
    const tilesPerDim = Math.ceil(n / tile);
    const units =
      tilesPerDim * tilesPerDim * tilesPerDim * tile * Math.ceil(tile / CACHE_LINE_DOUBLES) + aTouches / tile + (n * n) / CACHE_LINE_DOUBLES;
    const pol = clipPolicy((tile - 1) / (32 - 1));
    schedules.push({
      classId: "matrix-mult",
      scheduleId: "tiled-i-k-j-tile-" + String(tile),
      role: tile === 32 ? "M254_STRUCTURED" : "CANDIDATE_VARIANT",
      controlDescription: "cache-tiled blocked (i-k-j, tile=" + String(tile) + ")",
      policyCoordinate: pol.p,
      policyClipped: pol.clipped,
      deterministicUnits: units,
      outputSha256: sha256Bytes(out),
      maxAbsDifference: maxAbsDiff(ref, out),
      executionMs: s1 - s0,
    });
  }
  return { classId: "matrix-mult", baselineOutputSha256: refSha, comparison: "BIT_EXACT_SHA256", tolerance: 0, schedules, baselineMs: t1 - t0 };
}

function memoryDigest(out: Float64Array): string {
  let sum = 0;
  for (let i = 0; i < out.length; i++) sum += out[i];
  return sha256Json({ buffer: sha256Bytes(out), checksum: sum });
}

function runMemoryClass(): ClassExecution {
  const n = 1 << 20;
  const stride = 4099;
  const buf = filled(n, 0x254c);
  const t0 = performance.now();
  const ref = stridedTraverse(buf, stride);
  const t1 = performance.now();
  const refSha = memoryDigest(ref);
  const schedules: ExecutedSchedule[] = [
    {
      classId: "memory-hierarchy",
      scheduleId: "strided-" + String(stride),
      role: "BASELINE",
      controlDescription: "strided cache-unfriendly traversal (stride=" + String(stride) + ")",
      policyCoordinate: 0,
      policyClipped: false,
      deterministicUnits: n + n / CACHE_LINE_DOUBLES,
      outputSha256: refSha,
      maxAbsDifference: 0,
      executionMs: t1 - t0,
    },
  ];
  for (const block of [512, 4096, 16384, 65536]) {
    const s0 = performance.now();
    const out = blockedTraverse(buf, block);
    const s1 = performance.now();
    schedules.push({
      classId: "memory-hierarchy",
      scheduleId: "blocked-" + String(block),
      role: block === 4096 ? "M254_STRUCTURED" : "CANDIDATE_VARIANT",
      controlDescription: "blocked spatial-locality traversal (block=" + String(block) + ")",
      policyCoordinate: 1,
      policyClipped: false,
      deterministicUnits: n / CACHE_LINE_DOUBLES + n / CACHE_LINE_DOUBLES,
      outputSha256: memoryDigest(out),
      maxAbsDifference: maxAbsDiff(ref, out),
      executionMs: s1 - s0,
    });
  }
  return { classId: "memory-hierarchy", baselineOutputSha256: refSha, comparison: "BIT_EXACT_SHA256", tolerance: 0, schedules, baselineMs: t1 - t0 };
}

function runInterconnectClass(): ClassExecution {
  const rankCount = 8;
  const n = 65536;
  const ranks: Float64Array[] = [];
  for (let r = 0; r < rankCount; r++) ranks.push(filled(n, 0x254d + r));
  const t0 = performance.now();
  const refAll = pairwiseAllReduce(ranks, n);
  const t1 = performance.now();
  const refSha = sha256Bytes(refAll[0]);
  const messageUnits = 4;
  const baselineMessages = rankCount * (rankCount - 1);
  const schedules: ExecutedSchedule[] = [
    {
      classId: "interconnect-network",
      scheduleId: "pairwise-all-to-all",
      role: "BASELINE",
      controlDescription: "unchunked pairwise all-to-all (in-process CPU emulation)",
      policyCoordinate: 0,
      policyClipped: false,
      deterministicUnits: baselineMessages * n + baselineMessages * messageUnits,
      outputSha256: refSha,
      maxAbsDifference: 0,
      executionMs: t1 - t0,
    },
  ];
  for (const chunks of [2, 4, 8, 16]) {
    const s0 = performance.now();
    const outAll = ringChunkAllReduce(ranks, n, chunks);
    const s1 = performance.now();
    const outSha = sha256Bytes(outAll[0]);
    let diff = 0;
    let agree = true;
    for (let r = 0; r < rankCount; r++) {
      if (sha256Bytes(refAll[r]) !== refSha || sha256Bytes(outAll[r]) !== outSha) agree = false;
      diff = Math.max(diff, maxAbsDiff(refAll[r], outAll[r]));
    }
    const ringMessages = rankCount * 2 * (rankCount - 1);
    const pol = clipPolicy(chunks / rankCount);
    schedules.push({
      classId: "interconnect-network",
      scheduleId: "ring-chunks-" + String(chunks),
      role: chunks === 8 ? "M254_STRUCTURED" : "CANDIDATE_VARIANT",
      controlDescription: "pipelined ring-chunk reduce-scatter + all-gather (chunks=" + String(chunks) + ", in-process CPU emulation)",
      policyCoordinate: pol.p,
      policyClipped: pol.clipped,
      deterministicUnits: ringMessages * Math.ceil(n / chunks) + ringMessages * messageUnits,
      outputSha256: agree ? outSha : "RANK_DISAGREEMENT",
      maxAbsDifference: diff,
      executionMs: s1 - s0,
    });
  }
  return { classId: "interconnect-network", baselineOutputSha256: refSha, comparison: "BIT_EXACT_SHA256", tolerance: 0, schedules, baselineMs: t1 - t0 };
}

function runLlmClass(): ClassExecution {
  const steps = 96;
  const dModel = 64;
  const dHead = 64;
  const tokens = filled(steps * dModel, 0x2551);
  const wq = filled(dModel * dHead, 0x2552);
  const wk = filled(dModel * dHead, 0x2553);
  const wv = filled(dModel * dHead, 0x2554);
  let attentionMacs = 0;
  for (let s = 1; s <= steps; s++) attentionMacs += 2 * s * dHead;
  const projMac = dModel * dHead;

  const t0 = performance.now();
  const ref = decodeFullRecompute(tokens, steps, dModel, dHead, wq, wk, wv);
  const t1 = performance.now();
  const refCanon = canonicalRound12(ref.outputs);
  const refSha = sha256Bytes(refCanon);
  const unitsOf = (d: DecodeOutcome): number => d.projections * projMac + attentionMacs + d.kvWrites;
  const schedules: ExecutedSchedule[] = [
    {
      classId: "llm-inference-runtime",
      scheduleId: "full-recompute",
      role: "BASELINE",
      controlDescription: "full-recompute decode",
      policyCoordinate: 0,
      policyClipped: false,
      deterministicUnits: unitsOf(ref),
      outputSha256: refSha,
      maxAbsDifference: 0,
      executionMs: t1 - t0,
    },
  ];
  const s0 = performance.now();
  const kv = decodeKvReuse(tokens, steps, dModel, dHead, wq, wk, wv);
  const s1 = performance.now();
  schedules.push({
    classId: "llm-inference-runtime",
    scheduleId: "kv-reuse",
    role: "M254_STRUCTURED",
    controlDescription: "cached KV-reuse incremental decode",
    policyCoordinate: 1,
    policyClipped: false,
    deterministicUnits: unitsOf(kv),
    outputSha256: sha256Bytes(canonicalRound12(kv.outputs)),
    maxAbsDifference: maxAbsDiff(ref.outputs, kv.outputs),
    executionMs: s1 - s0,
  });
  for (const segment of [16, 32]) {
    const c0 = performance.now();
    const seg = decodeSegmentedKvReuse(tokens, steps, dModel, dHead, wq, wk, wv, segment);
    const c1 = performance.now();
    schedules.push({
      classId: "llm-inference-runtime",
      scheduleId: "segmented-kv-reuse-" + String(segment),
      role: "CANDIDATE_VARIANT",
      controlDescription: "segmented KV-reuse decode (segment=" + String(segment) + ")",
      policyCoordinate: round12(segment / steps),
      policyClipped: false,
      deterministicUnits: unitsOf(seg),
      outputSha256: sha256Bytes(canonicalRound12(seg.outputs)),
      maxAbsDifference: maxAbsDiff(ref.outputs, seg.outputs),
      executionMs: c1 - c0,
    });
  }
  return { classId: "llm-inference-runtime", baselineOutputSha256: refSha, comparison: "CANONICAL_ROUNDING_1E-12_SHA256", tolerance: 1e-12, schedules, baselineMs: t1 - t0 };
}

// ---------------------------------------------------------------------------
// Models calibrated on live M254 endpoints
// ---------------------------------------------------------------------------

function linearFeatures(x: StateVector): number[] {
  return [1, x[0], x[1], x[2], x[3], x[4]];
}

function couplingFeatures(x: StateVector): number[] {
  const out: number[] = [];
  for (let i = 0; i < 5; i++) out.push(x[i] * x[i]);
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) out.push(x[i] * x[j]);
  return out;
}

function dot(a: readonly number[], b: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function solveLinearSystem(a: readonly (readonly number[])[], b: readonly number[]): number[] {
  const n = b.length;
  const m: number[][] = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    if (Math.abs(m[pivot][col]) < 1e-15) throw new VerifierValidationError("singular normal matrix");
    const tmp = m[col];
    m[col] = m[pivot];
    m[pivot] = tmp;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = m[r][col] / m[col][col];
      for (let k = col; k <= n; k++) m[r][k] -= factor * m[col][k];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

function ridgeFit(features: readonly (readonly number[])[], targets: readonly number[], lambda: number, hasIntercept: boolean): number[] {
  const p = features[0].length;
  const ata: number[][] = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  const aty: number[] = new Array<number>(p).fill(0);
  for (let i = 0; i < features.length; i++) {
    for (let j = 0; j < p; j++) {
      aty[j] += features[i][j] * targets[i];
      for (let k = 0; k < p; k++) ata[j][k] += features[i][j] * features[i][k];
    }
  }
  for (let j = hasIntercept ? 1 : 0; j < p; j++) ata[j][j] += lambda;
  return solveLinearSystem(ata, aty);
}

export interface CalibratedModels {
  readonly linearCoefficients: readonly number[];
  readonly couplingCoefficients: readonly number[];
}

interface CalibrationRow {
  readonly state: StateVector;
  readonly y: number;
}

function intrinsicOf(c: BenchmarkClassResult): readonly [number, number, number, number] {
  const f = c.fingerprint11D.values;
  return [
    round12(saturate(f.computeIntensityFlopsPerByte)),
    round12(Math.min(1, Math.max(0, f.cacheHierarchyPressure))),
    round12(saturate(f.communicationVolumeBytes / Math.max(1, f.memoryFootprintBytes))),
    round12(saturate(Math.max(0, f.collectiveTopologyFanout - 1) / 7)),
  ];
}

function calibrate(rows: readonly CalibrationRow[]): CalibratedModels {
  const y = rows.map((r) => r.y);
  const linearCoefficients = ridgeFit(rows.map((r) => linearFeatures(r.state)), y, RIDGE_LAMBDA_LINEAR, true);
  const residuals = rows.map((r, i) => y[i] - dot(linearCoefficients, linearFeatures(r.state)));
  const couplingCoefficients = ridgeFit(rows.map((r) => couplingFeatures(r.state)), residuals, RIDGE_LAMBDA_COUPLING, false);
  return { linearCoefficients, couplingCoefficients };
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface VerifiedScheduleRecord {
  readonly classId: BenchmarkClassId;
  readonly scheduleId: string;
  readonly role: ScheduleRole;
  readonly controlDescription: string;
  readonly substrate: "CPU_LIVE";
  readonly state: StateVector;
  readonly policyClipped: boolean;
  readonly deterministicUnits: number;
  readonly deterministicBaselineUnits: number;
  readonly liveCostRatio: number;
  readonly outputSha256: string;
  readonly baselineOutputSha256: string;
  readonly comparison: ClassExecution["comparison"];
  readonly maxAbsDifference: number;
  readonly exactnessVerified: boolean;
  readonly verifiedUsefulComputationCredited: boolean;
  readonly m254AnchorMatched: boolean | null;
  readonly linearPrediction: number;
  readonly nonlinearPrediction: number;
  readonly linearResidual: number;
  readonly nonlinearResidual: number;
  readonly nonlinearCloserThanLinear: boolean;
  readonly usedInCalibration: boolean;
  readonly recordSha256: string;
}

export interface ClassResidualSummary {
  readonly classId: BenchmarkClassId;
  readonly scheduleCount: number;
  readonly allExactnessVerified: boolean;
  readonly m254AnchorsMatched: boolean;
  readonly linearRmse: number;
  readonly nonlinearRmse: number;
  readonly interiorScheduleCount: number;
  readonly interiorLinearRmse: number | null;
  readonly interiorNonlinearRmse: number | null;
}

export interface M376VerifierManifest {
  readonly schemaVersion: typeof M376_SCHEMA_VERSION;
  readonly contract: typeof M376_CONTRACT;
  readonly milestone: typeof M376_MILESTONE;
  readonly sequence: typeof M376_SEQUENCE;
  readonly substrate: "CPU_LIVE";
  readonly predictionMode: "SIMULATION_ONLY";
  readonly source: Readonly<{ milestone: "M254"; suiteManifestSha256: string; classCount: number }>;
  readonly models: Readonly<{
    linearCoefficients: readonly number[];
    couplingCoefficients: readonly number[];
    calibrationObservationCount: number;
    coefficientsSha256: string;
  }>;
  readonly scheduleCount: number;
  readonly schedules: readonly VerifiedScheduleRecord[];
  readonly classSummaries: readonly ClassResidualSummary[];
  readonly oracle: Readonly<{
    allExactnessVerified: boolean;
    allM254AnchorsMatched: boolean;
    unverifiedSchedulesCredited: 0;
    linearRmse: number;
    nonlinearRmse: number;
    interiorLinearRmse: number;
    interiorNonlinearRmse: number;
    nonlinearReducesEndpointRmse: boolean;
    nonlinearReducesInteriorRmse: boolean;
    maxAbsNonlinearEndpointResidual: number;
  }>;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: readonly Readonly<{ classId: BenchmarkClassId; scheduleId: string; includedInDigest: false; executionMs: number }>[];
  readonly virtualSiliconEvidence: Readonly<{ mode: "SIMULATION_ONLY"; evidenceOnly: true; canOverrideCpuGate: false }>;
  readonly commercialPosture: Readonly<{ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN"; claimedAchievedSavings: false; acquisitionGate: "LOCKED (0 of 5)" }>;
  readonly hardwarePosture: Readonly<{
    gpuAvailability: "NOT_AVAILABLE";
    hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
    interconnectExecution: "IN_PROCESS_CPU_EMULATION";
    fabricatedHardwareNumbers: false;
    claimedParityOrSpeedupOverBlackwell: false;
  }>;
  readonly honestyFooter: typeof HONESTY_FOOTER;
  readonly m376VerifierManifestSha256: string;
}

function rmse(errs: readonly number[]): number {
  return errs.length === 0 ? Number.NaN : Math.sqrt(errs.reduce((s, e) => s + e * e, 0) / errs.length);
}

export function runM376ResidualVerifier(): M376VerifierManifest {
  const suite = runBlackwellReferenceSuite();
  const m254 = new Map<BenchmarkClassId, BenchmarkClassResult>();
  const calibration: CalibrationRow[] = [];
  const intrinsic = new Map<BenchmarkClassId, readonly [number, number, number, number]>();
  for (const id of BENCHMARK_CLASS_IDS) {
    const c = suite.classes.find((x) => x.classId === id);
    if (c === undefined || c.substrate !== "CPU_LIVE") throw new VerifierValidationError("M254 class missing or not CPU_LIVE: " + id);
    m254.set(id, c);
    const st = intrinsicOf(c);
    intrinsic.set(id, st);
    calibration.push({ state: [...st, 0] as StateVector, y: 1 });
    calibration.push({ state: [...st, 1] as StateVector, y: round12(c.deterministicBenchmarkUnits.structuredUnits / c.deterministicBenchmarkUnits.baselineUnits) });
  }
  const models = calibrate(calibration);

  const executions: ClassExecution[] = [runMatrixClass(), runMemoryClass(), runInterconnectClass(), runLlmClass()];
  const records: VerifiedScheduleRecord[] = [];
  const telemetry: { classId: BenchmarkClassId; scheduleId: string; includedInDigest: false; executionMs: number }[] = [];
  const classSummaries: ClassResidualSummary[] = [];

  for (const ex of executions) {
    const ref = m254.get(ex.classId);
    const st = intrinsic.get(ex.classId);
    if (ref === undefined || st === undefined) throw new VerifierValidationError("missing M254 reference for " + ex.classId);
    const baseline = ex.schedules.find((s) => s.role === "BASELINE");
    if (baseline === undefined) throw new VerifierValidationError("missing baseline for " + ex.classId);
    const baselineUnits = baseline.deterministicUnits;
    const classRecords: VerifiedScheduleRecord[] = [];
    for (const s of ex.schedules) {
      const exact =
        s.outputSha256 === ex.baselineOutputSha256 &&
        (ex.comparison === "BIT_EXACT_SHA256" ? s.maxAbsDifference === 0 : s.maxAbsDifference <= ex.tolerance);
      let anchor: boolean | null = null;
      if (s.role === "BASELINE") {
        anchor =
          s.outputSha256 === ref.exactness.referenceOutputSha256 &&
          s.deterministicUnits === ref.deterministicBenchmarkUnits.baselineUnits &&
          ex.baselineOutputSha256 === ref.exactness.referenceOutputSha256;
      } else if (s.role === "M254_STRUCTURED") {
        anchor = s.outputSha256 === ref.exactness.structuredOutputSha256 && s.deterministicUnits === ref.deterministicBenchmarkUnits.structuredUnits;
      }
      const state = Object.freeze([...st, s.policyCoordinate]) as StateVector;
      const live = round12(s.deterministicUnits / baselineUnits);
      const lin = dot(models.linearCoefficients, linearFeatures(state));
      const nl = lin + dot(models.couplingCoefficients, couplingFeatures(state));
      const body = {
        classId: s.classId,
        scheduleId: s.scheduleId,
        role: s.role,
        controlDescription: s.controlDescription,
        substrate: "CPU_LIVE" as const,
        state,
        policyClipped: s.policyClipped,
        deterministicUnits: s.deterministicUnits,
        deterministicBaselineUnits: baselineUnits,
        liveCostRatio: live,
        outputSha256: s.outputSha256,
        baselineOutputSha256: ex.baselineOutputSha256,
        comparison: ex.comparison,
        maxAbsDifference: s.maxAbsDifference,
        exactnessVerified: exact,
        verifiedUsefulComputationCredited: exact,
        m254AnchorMatched: anchor,
        linearPrediction: round12(lin),
        nonlinearPrediction: round12(nl),
        linearResidual: round12(live - lin),
        nonlinearResidual: round12(live - nl),
        nonlinearCloserThanLinear: Math.abs(live - nl) < Math.abs(live - lin),
        usedInCalibration: s.role !== "CANDIDATE_VARIANT",
      };
      const rec = Object.freeze({ ...body, recordSha256: sha256Json(body) });
      classRecords.push(rec);
      records.push(rec);
      telemetry.push({ classId: s.classId, scheduleId: s.scheduleId, includedInDigest: false, executionMs: s.executionMs });
    }
    const interior = classRecords.filter((r) => !r.usedInCalibration);
    classSummaries.push(
      Object.freeze({
        classId: ex.classId,
        scheduleCount: classRecords.length,
        allExactnessVerified: classRecords.every((r) => r.exactnessVerified),
        m254AnchorsMatched: classRecords.filter((r) => r.m254AnchorMatched !== null).every((r) => r.m254AnchorMatched === true) &&
          classRecords.filter((r) => r.m254AnchorMatched !== null).length === 2,
        linearRmse: round12(rmse(classRecords.map((r) => r.linearResidual))),
        nonlinearRmse: round12(rmse(classRecords.map((r) => r.nonlinearResidual))),
        interiorScheduleCount: interior.length,
        interiorLinearRmse: interior.length ? round12(rmse(interior.map((r) => r.linearResidual))) : null,
        interiorNonlinearRmse: interior.length ? round12(rmse(interior.map((r) => r.nonlinearResidual))) : null,
      }),
    );
  }

  const endpoints = records.filter((r) => r.usedInCalibration);
  const interior = records.filter((r) => !r.usedInCalibration);
  const linEnd = rmse(endpoints.map((r) => r.linearResidual));
  const nlEnd = rmse(endpoints.map((r) => r.nonlinearResidual));
  const linInt = rmse(interior.map((r) => r.linearResidual));
  const nlInt = rmse(interior.map((r) => r.nonlinearResidual));
  const linearCoefficients = models.linearCoefficients.map(round12);
  const couplingCoefficients = models.couplingCoefficients.map(round12);
  const body = {
    schemaVersion: M376_SCHEMA_VERSION,
    contract: M376_CONTRACT,
    milestone: M376_MILESTONE,
    sequence: M376_SEQUENCE,
    substrate: "CPU_LIVE" as const,
    predictionMode: "SIMULATION_ONLY" as const,
    source: Object.freeze({ milestone: "M254" as const, suiteManifestSha256: suite.suiteManifestSha256, classCount: suite.classCount }),
    models: Object.freeze({
      linearCoefficients: Object.freeze(linearCoefficients),
      couplingCoefficients: Object.freeze(couplingCoefficients),
      calibrationObservationCount: calibration.length,
      coefficientsSha256: sha256Json({ linearCoefficients, couplingCoefficients }),
    }),
    scheduleCount: records.length,
    schedules: Object.freeze(records),
    classSummaries: Object.freeze(classSummaries),
    oracle: Object.freeze({
      allExactnessVerified: records.every((r) => r.exactnessVerified),
      allM254AnchorsMatched: classSummaries.every((c) => c.m254AnchorsMatched),
      unverifiedSchedulesCredited: 0 as const,
      linearRmse: round12(rmse(records.map((r) => r.linearResidual))),
      nonlinearRmse: round12(rmse(records.map((r) => r.nonlinearResidual))),
      interiorLinearRmse: round12(linInt),
      interiorNonlinearRmse: round12(nlInt),
      nonlinearReducesEndpointRmse: nlEnd < linEnd,
      nonlinearReducesInteriorRmse: nlInt < linInt,
      maxAbsNonlinearEndpointResidual: round12(Math.max(...endpoints.map((r) => Math.abs(r.nonlinearResidual)))),
    }),
    wallClockExcludedFromDigest: true as const,
    virtualSiliconEvidence: Object.freeze({ mode: "SIMULATION_ONLY" as const, evidenceOnly: true as const, canOverrideCpuGate: false as const }),
    commercialPosture: Object.freeze({
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    hardwarePosture: Object.freeze({
      gpuAvailability: "NOT_AVAILABLE" as const,
      hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
      interconnectExecution: "IN_PROCESS_CPU_EMULATION" as const,
      fabricatedHardwareNumbers: false as const,
      claimedParityOrSpeedupOverBlackwell: false as const,
    }),
    honestyFooter: HONESTY_FOOTER,
  };
  return Object.freeze({
    ...body,
    excludedWallClockTelemetry: Object.freeze(telemetry.map((t) => Object.freeze(t))),
    m376VerifierManifestSha256: sha256Json(body),
  });
}

export interface ManifestVerification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

const SHA256_RE = /^[0-9a-f]{64}$/;

export function verifyM376VerifierManifest(candidate: unknown): ManifestVerification {
  const reasons: string[] = [];
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate as Record<string, unknown>;
  if (m.schemaVersion !== M376_SCHEMA_VERSION) reasons.push("schemaVersion mismatch");
  if (m.milestone !== M376_MILESTONE) reasons.push("milestone mismatch");
  if (m.substrate !== "CPU_LIVE") reasons.push("substrate must be CPU_LIVE");
  if (m.predictionMode !== "SIMULATION_ONLY") reasons.push("predictionMode must be SIMULATION_ONLY");
  if (m.wallClockExcludedFromDigest !== true) reasons.push("wall clock must be excluded");
  if (m.honestyFooter !== HONESTY_FOOTER) reasons.push("honesty footer mismatch");
  const vs = m.virtualSiliconEvidence as Record<string, unknown> | undefined;
  if (!vs || vs.mode !== "SIMULATION_ONLY" || vs.evidenceOnly !== true || vs.canOverrideCpuGate !== false) reasons.push("virtual silicon containment violated");
  const cp = m.commercialPosture as Record<string, unknown> | undefined;
  if (!cp || cp.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || cp.claimedAchievedSavings !== false) reasons.push("commercial posture violated");
  const hp = m.hardwarePosture as Record<string, unknown> | undefined;
  if (!hp || hp.fabricatedHardwareNumbers !== false) reasons.push("hardware posture violated");
  const models = m.models as Record<string, unknown> | undefined;
  if (!models || sha256Json({ linearCoefficients: models.linearCoefficients, couplingCoefficients: models.couplingCoefficients }) !== models.coefficientsSha256) {
    reasons.push("coefficient seal mismatch");
  }
  const schedules = m.schedules;
  if (!Array.isArray(schedules) || schedules.length !== m.scheduleCount || schedules.length === 0) reasons.push("schedule count mismatch");
  else {
    for (const s of schedules as Record<string, unknown>[]) {
      const { recordSha256, ...rest } = s;
      if (typeof recordSha256 !== "string" || !SHA256_RE.test(recordSha256) || sha256Json(rest) !== recordSha256) reasons.push("record seal mismatch " + String(s.scheduleId));
      if (s.substrate !== "CPU_LIVE") reasons.push("schedule substrate must be CPU_LIVE");
      const exact = s.outputSha256 === s.baselineOutputSha256;
      if (s.exactnessVerified !== exact) reasons.push("exactness flag inconsistent with output digests " + String(s.scheduleId));
      if (s.verifiedUsefulComputationCredited === true && s.exactnessVerified !== true) reasons.push("unverified schedule credited");
      if (s.m254AnchorMatched === false) reasons.push("M254 anchor mismatch " + String(s.scheduleId));
      const live = s.liveCostRatio;
      const nl = s.nonlinearPrediction;
      const lin = s.linearPrediction;
      if (typeof live !== "number" || typeof nl !== "number" || typeof lin !== "number") reasons.push("non-numeric residual inputs");
      else {
        if (Math.abs((live - nl) - Number(s.nonlinearResidual)) > 1e-9) reasons.push("nonlinear residual inconsistent " + String(s.scheduleId));
        if (Math.abs((live - lin) - Number(s.linearResidual)) > 1e-9) reasons.push("linear residual inconsistent " + String(s.scheduleId));
      }
      if ("executionMs" in s) reasons.push("wall-clock telemetry inside schedule record");
    }
  }
  const seal = m.m376VerifierManifestSha256;
  const body: Record<string, unknown> = { ...m };
  delete body.m376VerifierManifestSha256;
  delete body.excludedWallClockTelemetry;
  if (typeof seal !== "string" || !SHA256_RE.test(seal) || sha256Json(body) !== seal) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}

/**
 * M396 - Workbench B Live CPU_LIVE Strategy Validator
 * (Pass 2, PR 4 of 5, M388-M407 Multiscale Nonlinear Foundry Dynamics &
 * Virtual Material Engine).
 *
 * Workbench B validates the strategies selected by Workspace A. It recomputes
 * the Workspace A selection deterministically (same catalog, calibration and
 * selection seal as the M395 design) and checks the selection seal, then
 * executes every catalog strategy on real host CPU Float64Array kernels:
 * Workspace A's selected strategies plus comparator baselines
 * (S08-near-baseline, S09-m254-structured) and the remaining catalog
 * comparators, so the actual live execution ranking covers all strategies.
 *
 * Each strategy runs its CELL (matrix tile, memory blocked fraction), CLUSTER
 * (ring chunks, in-process CPU emulation) and GLOBAL (LLM KV segment) kernels
 * with the M254 deterministic inputs. Every class output is compared with the
 * class baseline output by SHA-256 (canonical 1e-12 rounding for the LLM
 * class). A strategy earns verified useful computation only if all four class
 * outputs agree exactly. The live ranking orders strategies by live
 * deterministic kernel units (exact strategies first).
 *
 * Host wall-clock timings are excluded telemetry outside every SHA-256 digest.
 * CPU_LIVE governs; nothing is measured on a GPU.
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
import { runM374CouplingEstimator } from "../nonlinear-compute-dynamics/m374-cpu-live-coupling-estimator";
import { runM375CounterfactualRanker } from "../nonlinear-compute-dynamics/m375-nonlinear-counterfactual-ranker";
import { runM376ResidualVerifier } from "../nonlinear-compute-dynamics/m376-cpu-live-residual-verifier";

export const M393_CONTRACT = "aethel.nonlinear-foundry.interior-calibrated-nonlinear-estimator/1" as const;
export const M393_MILESTONE = "M393" as const;
export const M393_SCHEMA_VERSION = "m393-interior-calibrated-nonlinear-estimator-v1" as const;
export const M393_SEQUENCE = "M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine" as const;
export const M393_PASS = "PASS_2_LINEAR_GAP_PREDICTION_WORKSPACE_A_WORKBENCH_B" as const;
export const HONESTY_FOOTER = M254_HONESTY_FOOTER;

export type StateVector = readonly [number, number, number, number, number];
export type ProbeSplit = "ENDPOINT" | "TRAIN" | "HELD_OUT";
export type ProbeRole = "BASELINE" | "M254_STRUCTURED" | "INTERIOR_PROBE";

export class EstimatorValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EstimatorValidationError";
  }
}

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
  if (!Number.isFinite(x) || x < 0) throw new EstimatorValidationError("invalid state mapping input " + String(x));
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
  if (!Number.isInteger(segment) || segment < 1) throw new EstimatorValidationError("segment must be a positive integer");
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
// Deterministic linear algebra
// ---------------------------------------------------------------------------

export function dot(a: readonly number[], b: readonly number[]): number {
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
    if (Math.abs(m[pivot][col]) < 1e-15) throw new EstimatorValidationError("singular normal matrix");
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

export function ridgeFit(features: readonly (readonly number[])[], targets: readonly number[], lambda: number, hasIntercept: boolean): number[] {
  if (features.length === 0 || features.length !== targets.length) throw new EstimatorValidationError("ridge fit shape mismatch");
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

export function rmse(errors: readonly number[]): number {
  if (errors.length === 0) throw new EstimatorValidationError("rmse of empty set");
  return Math.sqrt(errors.reduce((s, v) => s + v * v, 0) / errors.length);
}

export function linearFeatures(x: StateVector): number[] {
  return [1, x[0], x[1], x[2], x[3], x[4]];
}

export function couplingFeatures(x: StateVector): number[] {
  const out: number[] = [];
  for (let i = 0; i < 5; i++) out.push(x[i] * x[i]);
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) out.push(x[i] * x[j]);
  return out;
}

/** Bounded endogenous black-energy surface measurement E_s = s / (1 + s); no external ceiling. */
export function blackEnergySurface(s: number): number {
  if (!Number.isFinite(s) || s < 0) throw new EstimatorValidationError("invalid surface coordinate " + String(s));
  return s / (1 + s);
}

export function blackEnergyFeatures(x: StateVector, s: number): number[] {
  const e = blackEnergySurface(s);
  return [e, e * e, e * x[0], e * x[1], e * x[2], e * x[3], e * x[4]];
}

export function nonlinearSurfaceFeatures(x: StateVector, s: number): number[] {
  return [...linearFeatures(x), ...couplingFeatures(x), ...blackEnergyFeatures(x, s)];
}

export function linearSurfaceFeatures(x: StateVector, s: number): number[] {
  return [...linearFeatures(x), blackEnergySurface(s)];
}

// ---------------------------------------------------------------------------
// CPU_LIVE interior probes
// ---------------------------------------------------------------------------

const CACHE_LINE_DOUBLES = 8;

export interface ProbeSpec {
  readonly classId: BenchmarkClassId;
  readonly probeId: string;
  readonly role: ProbeRole;
  readonly split: ProbeSplit;
  readonly control: number;
  readonly policyCoordinate: number;
  readonly policyClipped: boolean;
  readonly surfaceCoordinate: number;
}

interface ProbeExecution {
  readonly spec: ProbeSpec;
  readonly deterministicUnits: number;
  readonly outputSha256: string;
  readonly maxAbsDifference: number;
  readonly executionMs: number;
}

interface ClassProbeExecution {
  readonly classId: BenchmarkClassId;
  readonly baselineOutputSha256: string;
  readonly baselineUnits: number;
  readonly comparison: "BIT_EXACT_SHA256" | "CANONICAL_ROUNDING_1E-12_SHA256";
  readonly tolerance: number;
  readonly probes: readonly ProbeExecution[];
}

function clip01(p: number): { p: number; clipped: boolean } {
  if (p < 0) return { p: 0, clipped: true };
  if (p > 1) return { p: 1, clipped: true };
  return { p: round12(p), clipped: false };
}

function spec(classId: BenchmarkClassId, probeId: string, role: ProbeRole, split: ProbeSplit, control: number, policy: number, surface: number): ProbeSpec {
  const c = clip01(policy);
  return { classId, probeId, role, split, control, policyCoordinate: c.p, policyClipped: c.clipped, surfaceCoordinate: round12(surface) };
}

export const MATRIX_TRAIN_TILES: readonly number[] = Object.freeze([4, 8, 16, 24, 48]);
export const MATRIX_HELD_OUT_TILES: readonly number[] = Object.freeze([6, 12, 20, 40, 64, 96]);
export const MEMORY_TRAIN_FRACTIONS: readonly number[] = Object.freeze([0.25, 0.5, 0.75]);
export const MEMORY_HELD_OUT_FRACTIONS: readonly number[] = Object.freeze([0.125, 0.375, 0.625, 0.875]);
export const INTERCONNECT_TRAIN_CHUNKS: readonly number[] = Object.freeze([2, 4, 12]);
export const INTERCONNECT_HELD_OUT_CHUNKS: readonly number[] = Object.freeze([3, 6, 16, 24]);
export const LLM_TRAIN_SEGMENTS: readonly number[] = Object.freeze([2, 4, 8, 24, 48]);
export const LLM_HELD_OUT_SEGMENTS: readonly number[] = Object.freeze([3, 6, 12, 16, 32, 64]);

type ProbePhase = "CALIBRATION" | "CANDIDATES" | "ALL";
function wants(phase: ProbePhase, split: ProbeSplit): boolean {
  if (phase === "ALL") return true;
  return phase === "CANDIDATES" ? split === "HELD_OUT" : split !== "HELD_OUT";
}

function runMatrixProbes(phase: ProbePhase): ClassProbeExecution {
  const n = 192;
  const a = filled(n * n, 0x254a);
  const b = filled(n * n, 0x254b);
  const t0 = performance.now();
  const ref = matmulNaive(a, b, n);
  const t1 = performance.now();
  const refSha = sha256Bytes(ref);
  const aTouches = (n * n * n) / CACHE_LINE_DOUBLES;
  const baselineUnits = n * n * n + aTouches + (n * n * n) / CACHE_LINE_DOUBLES;
  const probes: ProbeExecution[] = [
    { spec: spec("matrix-mult", "naive-i-j-k", "BASELINE", "ENDPOINT", 1, 0, 0), deterministicUnits: baselineUnits, outputSha256: refSha, maxAbsDifference: 0, executionMs: t1 - t0 },
  ];
  const tiles: { tile: number; split: ProbeSplit }[] = [
    ...MATRIX_TRAIN_TILES.map((tile) => ({ tile, split: "TRAIN" as ProbeSplit })),
    ...MATRIX_HELD_OUT_TILES.map((tile) => ({ tile, split: "HELD_OUT" as ProbeSplit })),
    { tile: 32, split: "ENDPOINT" as ProbeSplit },
  ].sort((p, q) => p.tile - q.tile);
  for (const { tile, split } of tiles.filter((t) => wants(phase, t.split))) {
    const s0 = performance.now();
    const out = matmulTiled(a, b, n, tile);
    const s1 = performance.now();
    const tilesPerDim = Math.ceil(n / tile);
    const units = tilesPerDim * tilesPerDim * tilesPerDim * tile * Math.ceil(tile / CACHE_LINE_DOUBLES) + aTouches / tile + (n * n) / CACHE_LINE_DOUBLES;
    probes.push({
      spec: spec("matrix-mult", "tiled-i-k-j-tile-" + String(tile), tile === 32 ? "M254_STRUCTURED" : "INTERIOR_PROBE", split, tile, (tile - 1) / 31, tile / 32),
      deterministicUnits: units,
      outputSha256: sha256Bytes(out),
      maxAbsDifference: maxAbsDiff(ref, out),
      executionMs: s1 - s0,
    });
  }
  return { classId: "matrix-mult", baselineOutputSha256: refSha, baselineUnits, comparison: "BIT_EXACT_SHA256", tolerance: 0, probes };
}

function memoryDigest(out: Float64Array): string {
  let sum = 0;
  for (let i = 0; i < out.length; i++) sum += out[i];
  return sha256Json({ buffer: sha256Bytes(out), checksum: sum });
}

/** Mixed traversal: blocked contiguous prefix of fraction f, strided suffix. Elementwise identical output. */
function mixedTraverse(buf: Float64Array, stride: number, fraction: number): Float64Array {
  const n = buf.length;
  const cut = Math.round(fraction * n);
  const out = new Float64Array(n);
  for (let i = 0; i < cut; i++) out[i] = buf[i] * 1.5 + 0.25;
  const m = n - cut;
  for (let s = 0; s < stride; s++) {
    for (let i = s; i < m; i += stride) out[cut + i] = buf[cut + i] * 1.5 + 0.25;
  }
  return out;
}

function runMemoryProbes(phase: ProbePhase): ClassProbeExecution {
  const n = 1 << 20;
  const stride = 4099;
  const buf = filled(n, 0x254c);
  const t0 = performance.now();
  const ref = stridedTraverse(buf, stride);
  const t1 = performance.now();
  const refSha = memoryDigest(ref);
  const stridedUnits = n + n / CACHE_LINE_DOUBLES;
  const blockedUnits = n / CACHE_LINE_DOUBLES + n / CACHE_LINE_DOUBLES;
  const probes: ProbeExecution[] = [
    { spec: spec("memory-hierarchy", "strided-" + String(stride), "BASELINE", "ENDPOINT", 0, 0, 0), deterministicUnits: stridedUnits, outputSha256: refSha, maxAbsDifference: 0, executionMs: t1 - t0 },
  ];
  const fracs: { f: number; split: ProbeSplit }[] = [
    ...MEMORY_TRAIN_FRACTIONS.map((f) => ({ f, split: "TRAIN" as ProbeSplit })),
    ...MEMORY_HELD_OUT_FRACTIONS.map((f) => ({ f, split: "HELD_OUT" as ProbeSplit })),
    { f: 1, split: "ENDPOINT" as ProbeSplit },
  ].sort((p, q) => p.f - q.f);
  for (const { f, split } of fracs.filter((t) => wants(phase, t.split) || (phase === "CALIBRATION" && t.f === 1))) {
    const s0 = performance.now();
    const out = f === 1 ? blockedTraverse(buf, 4096) : mixedTraverse(buf, stride, f);
    const s1 = performance.now();
    const cut = Math.round(f * n);
    const actual = cut / n;
    const units = (1 - actual) * stridedUnits + actual * blockedUnits;
    probes.push({
      spec: spec("memory-hierarchy", f === 1 ? "blocked-4096" : "mixed-blocked-fraction-" + String(f), f === 1 ? "M254_STRUCTURED" : "INTERIOR_PROBE", split, f, f, f),
      deterministicUnits: units,
      outputSha256: memoryDigest(out),
      maxAbsDifference: maxAbsDiff(ref, out),
      executionMs: s1 - s0,
    });
  }
  return { classId: "memory-hierarchy", baselineOutputSha256: refSha, baselineUnits: stridedUnits, comparison: "BIT_EXACT_SHA256", tolerance: 0, probes };
}

function runInterconnectProbes(phase: ProbePhase): ClassProbeExecution {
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
  const baselineUnits = baselineMessages * n + baselineMessages * messageUnits;
  const probes: ProbeExecution[] = [
    { spec: spec("interconnect-network", "pairwise-all-to-all", "BASELINE", "ENDPOINT", 1, 0, 0), deterministicUnits: baselineUnits, outputSha256: refSha, maxAbsDifference: 0, executionMs: t1 - t0 },
  ];
  const chunksList: { chunks: number; split: ProbeSplit }[] = [
    ...INTERCONNECT_TRAIN_CHUNKS.map((chunks) => ({ chunks, split: "TRAIN" as ProbeSplit })),
    ...INTERCONNECT_HELD_OUT_CHUNKS.map((chunks) => ({ chunks, split: "HELD_OUT" as ProbeSplit })),
    { chunks: 8, split: "ENDPOINT" as ProbeSplit },
  ].sort((p, q) => p.chunks - q.chunks);
  for (const { chunks, split } of chunksList.filter((t) => wants(phase, t.split))) {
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
    const units = ringMessages * Math.ceil(n / chunks) + ringMessages * messageUnits;
    probes.push({
      spec: spec("interconnect-network", "ring-chunks-" + String(chunks), chunks === 8 ? "M254_STRUCTURED" : "INTERIOR_PROBE", split, chunks, chunks / rankCount, chunks / rankCount),
      deterministicUnits: units,
      outputSha256: agree ? outSha : "RANK_DISAGREEMENT",
      maxAbsDifference: diff,
      executionMs: s1 - s0,
    });
  }
  return { classId: "interconnect-network", baselineOutputSha256: refSha, baselineUnits, comparison: "BIT_EXACT_SHA256", tolerance: 0, probes };
}

function runLlmProbes(phase: ProbePhase): ClassProbeExecution {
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
  const refSha = sha256Bytes(canonicalRound12(ref.outputs));
  const unitsOf = (d: DecodeOutcome): number => d.projections * projMac + attentionMacs + d.kvWrites;
  const baselineUnits = unitsOf(ref);
  const probes: ProbeExecution[] = [
    { spec: spec("llm-inference-runtime", "full-recompute", "BASELINE", "ENDPOINT", 1, 0, 0), deterministicUnits: baselineUnits, outputSha256: refSha, maxAbsDifference: 0, executionMs: t1 - t0 },
  ];
  const segs: { seg: number; split: ProbeSplit }[] = [
    ...LLM_TRAIN_SEGMENTS.map((seg) => ({ seg, split: "TRAIN" as ProbeSplit })),
    ...LLM_HELD_OUT_SEGMENTS.map((seg) => ({ seg, split: "HELD_OUT" as ProbeSplit })),
  ].sort((p, q) => p.seg - q.seg);
  for (const { seg, split } of segs.filter((t) => wants(phase, t.split))) {
    const c0 = performance.now();
    const d = decodeSegmentedKvReuse(tokens, steps, dModel, dHead, wq, wk, wv, seg);
    const c1 = performance.now();
    probes.push({
      spec: spec("llm-inference-runtime", "segmented-kv-reuse-" + String(seg), "INTERIOR_PROBE", split, seg, seg / steps, seg / steps),
      deterministicUnits: unitsOf(d),
      outputSha256: sha256Bytes(canonicalRound12(d.outputs)),
      maxAbsDifference: maxAbsDiff(ref.outputs, d.outputs),
      executionMs: c1 - c0,
    });
  }
  if (phase !== "CANDIDATES") {
  const s0 = performance.now();
  const kv = decodeKvReuse(tokens, steps, dModel, dHead, wq, wk, wv);
  const s1 = performance.now();
  probes.push({
    spec: spec("llm-inference-runtime", "kv-reuse", "M254_STRUCTURED", "ENDPOINT", steps, 1, 1),
    deterministicUnits: unitsOf(kv),
    outputSha256: sha256Bytes(canonicalRound12(kv.outputs)),
    maxAbsDifference: maxAbsDiff(ref.outputs, kv.outputs),
    executionMs: s1 - s0,
  });
  }
  return { classId: "llm-inference-runtime", baselineOutputSha256: refSha, baselineUnits, comparison: "CANONICAL_ROUNDING_1E-12_SHA256", tolerance: 1e-12, probes };
}

export function intrinsicOf(c: BenchmarkClassResult): readonly [number, number, number, number] {
  const f = c.fingerprint11D.values;
  return [
    round12(saturate(f.computeIntensityFlopsPerByte)),
    round12(Math.min(1, Math.max(0, f.cacheHierarchyPressure))),
    round12(saturate(f.communicationVolumeBytes / Math.max(1, f.memoryFootprintBytes))),
    round12(saturate(Math.max(0, f.collectiveTopologyFanout - 1) / 7)),
  ];
}

// ---------------------------------------------------------------------------
// Model fitting
// ---------------------------------------------------------------------------

export interface ModelRow {
  readonly state: StateVector;
  readonly surface: number;
  readonly y: number;
}

export interface EndpointModels {
  readonly linearCoefficients: readonly number[];
  readonly couplingCoefficients: readonly number[];
}

/** M376-regime two-stage fit: ridge linear on X, then ridge coupling on residuals. */
export function fitEndpointModels(rows: readonly ModelRow[]): EndpointModels {
  const y = rows.map((r) => r.y);
  const linearCoefficients = ridgeFit(rows.map((r) => linearFeatures(r.state)), y, 0.001, true);
  const residuals = rows.map((r, i) => y[i] - dot(linearCoefficients, linearFeatures(r.state)));
  const couplingCoefficients = ridgeFit(rows.map((r) => couplingFeatures(r.state)), residuals, 0.1, false);
  return { linearCoefficients, couplingCoefficients };
}

export const CV_FOLDS = 5 as const;
export const CV_LAMBDA_GRID: readonly number[] = Object.freeze([1e-6, 1e-5, 1e-4, 1e-3, 3e-3, 1e-2, 3e-2, 0.1, 0.3, 1, 3]);

export interface CvFit {
  readonly lambda: number;
  readonly cvMse: number;
  readonly coefficients: readonly number[];
  readonly lambdaGrid: readonly Readonly<{ lambda: number; cvMse: number }>[];
}

/**
 * Joint ridge with lambda chosen by K-fold cross-validation on the supplied
 * training rows only. CV error is measured on the cost-ratio scale.
 */
export function crossValidatedRidge(
  rows: readonly ModelRow[],
  features: (r: ModelRow) => number[],
  logTarget: boolean,
): CvFit {
  const grid: { lambda: number; cvMse: number }[] = [];
  let best = CV_LAMBDA_GRID[0];
  let bestErr = Number.POSITIVE_INFINITY;
  for (const lambda of CV_LAMBDA_GRID) {
    let se = 0;
    let n = 0;
    for (let k = 0; k < CV_FOLDS; k++) {
      const tr = rows.filter((_, i) => i % CV_FOLDS !== k);
      const va = rows.filter((_, i) => i % CV_FOLDS === k);
      const target = tr.map((r) => (logTarget ? Math.log(r.y) : r.y));
      const c = ridgeFit(tr.map(features), target, lambda, true);
      for (const v of va) {
        const raw = dot(c, features(v));
        const pred = logTarget ? Math.exp(raw) : raw;
        se += (v.y - pred) * (v.y - pred);
        n += 1;
      }
    }
    const cvMse = se / n;
    grid.push({ lambda, cvMse: round12(cvMse) });
    if (cvMse < bestErr - 1e-15) {
      bestErr = cvMse;
      best = lambda;
    }
  }
  const coefficients = ridgeFit(rows.map(features), rows.map((r) => (logTarget ? Math.log(r.y) : r.y)), best, true);
  return { lambda: best, cvMse: bestErr, coefficients, lambdaGrid: grid };
}


// ---------------------------------------------------------------------------
// Workspace A strategy catalog and selection
// ---------------------------------------------------------------------------

export const M395_SCHEMA_VERSION = "m395-workspace-a-strategy-selector-v1" as const;
export const M395_CONTRACT = "aethel.nonlinear-foundry.workspace-a-strategy-selector/1" as const;
export const M395_MILESTONE = "M395" as const;
export const M395_SEQUENCE = "M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine" as const;
export const M395_PASS = "PASS_2_LINEAR_GAP_PREDICTION_WORKSPACE_A_WORKBENCH_B" as const;
export const VALUE_FORMULA = "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const CONTENTION_KAPPA = 0.25 as const;
export const SELECTION_COUNT = 3 as const;
const PREDICTION_FLOOR = 1e-6;

export interface StrategySpec {
  readonly strategyId: string;
  readonly intent: string;
  readonly matrixTile: number;
  readonly memoryBlockedFraction: number;
  readonly interconnectChunks: number;
  readonly llmSegment: number;
}

export const STRATEGY_CATALOG: readonly StrategySpec[] = Object.freeze([
  { strategyId: "S01-cell-locality", intent: "strong cell locality, weak cluster pipelining", matrixTile: 64, memoryBlockedFraction: 0.875, interconnectChunks: 2, llmSegment: 4 },
  { strategyId: "S02-cluster-fanout", intent: "weak cell locality, strong cluster fan-out", matrixTile: 8, memoryBlockedFraction: 0.25, interconnectChunks: 24, llmSegment: 4 },
  { strategyId: "S03-global-coordination", intent: "weak cell and cluster, strong global KV coordination", matrixTile: 8, memoryBlockedFraction: 0.25, interconnectChunks: 2, llmSegment: 64 },
  { strategyId: "S04-balanced", intent: "balanced across scales", matrixTile: 24, memoryBlockedFraction: 0.5, interconnectChunks: 8, llmSegment: 24 },
  { strategyId: "S05-memory-first", intent: "memory locality first, moderate others", matrixTile: 16, memoryBlockedFraction: 0.875, interconnectChunks: 4, llmSegment: 8 },
  { strategyId: "S06-link-light", intent: "structured cell, light cluster chunking", matrixTile: 32, memoryBlockedFraction: 0.375, interconnectChunks: 3, llmSegment: 12 },
  { strategyId: "S07-coordinated", intent: "moderate cell, strong cluster and global", matrixTile: 12, memoryBlockedFraction: 0.625, interconnectChunks: 16, llmSegment: 48 },
  { strategyId: "S08-near-baseline", intent: "near-baseline controls on every scale", matrixTile: 4, memoryBlockedFraction: 0.125, interconnectChunks: 2, llmSegment: 2 },
  { strategyId: "S09-m254-structured", intent: "M254 structured control on every scale", matrixTile: 32, memoryBlockedFraction: 1, interconnectChunks: 8, llmSegment: 96 },
  { strategyId: "S10-small-tile-deep-ring", intent: "small cell tile, deep cluster ring", matrixTile: 6, memoryBlockedFraction: 0.75, interconnectChunks: 16, llmSegment: 32 },
  { strategyId: "S11-large-tile-weak-memory", intent: "large cell tile, weak memory blocking", matrixTile: 48, memoryBlockedFraction: 0.25, interconnectChunks: 6, llmSegment: 16 },
  { strategyId: "S12-global-mid", intent: "mid cell and memory, mid cluster, low global reuse", matrixTile: 20, memoryBlockedFraction: 0.625, interconnectChunks: 12, llmSegment: 6 },
  { strategyId: "S13-cell-extreme", intent: "largest cell tile, full memory blocking, minimal cluster and global", matrixTile: 96, memoryBlockedFraction: 1, interconnectChunks: 3, llmSegment: 3 },
  { strategyId: "S14-cluster-extreme", intent: "minimal cell, maximal cluster chunking, mid global", matrixTile: 4, memoryBlockedFraction: 0.375, interconnectChunks: 24, llmSegment: 12 },
  { strategyId: "S15-global-extreme", intent: "mid cell, mid memory, minimal cluster, full KV reuse", matrixTile: 16, memoryBlockedFraction: 0.5, interconnectChunks: 2, llmSegment: 96 },
  { strategyId: "S16-uniform-mid", intent: "uniform mid-range controls", matrixTile: 20, memoryBlockedFraction: 0.5, interconnectChunks: 6, llmSegment: 16 },
].map((s) => Object.freeze(s)));

export interface StrategyScore {
  readonly strategyId: string;
  readonly intent: string;
  readonly controls: Readonly<{ matrixTile: number; memoryBlockedFraction: number; interconnectChunks: number; llmSegment: number }>;
  readonly pressures: Readonly<{ memoryPressure: number; interconnectFanOut: number; coordinationOverhead: number }>;
  readonly linearPredictedClassUnits: Readonly<Record<string, number>>;
  readonly nonlinearPredictedClassUnits: Readonly<Record<string, number>>;
  readonly linearContentionOverheadUnits: number;
  readonly nonlinearContentionOverheadUnits: number;
  readonly linearPredictedCostUnits: number;
  readonly nonlinearPredictedCostUnits: number;
  readonly linearPredictedValue: number;
  readonly nonlinearPredictedValue: number;
  readonly linearRank: number;
  readonly nonlinearRank: number;
  readonly rankDeltaNonlinearMinusLinear: number;
  readonly linearPredictionFlooredClasses: readonly string[];
  readonly selectedByWorkspaceA: boolean;
  readonly recordSha256: string;
}

export interface RankFlip {
  readonly strategyA: string;
  readonly strategyB: string;
  readonly linearOrder: string;
  readonly nonlinearOrder: string;
}

export interface M395SelectorManifest {
  readonly schemaVersion: typeof M395_SCHEMA_VERSION;
  readonly contract: typeof M395_CONTRACT;
  readonly milestone: typeof M395_MILESTONE;
  readonly sequence: typeof M395_SEQUENCE;
  readonly pass: typeof M395_PASS;
  readonly substrate: "CPU_LIVE";
  readonly predictionMode: "SIMULATION_ONLY";
  readonly valueFormula: typeof VALUE_FORMULA;
  readonly sources: Readonly<{ m254SuiteManifestSha256: string; m374CouplingManifestSha256: string; m375RankerManifestSha256: string; m376VerifierManifestSha256: string }>;
  readonly calibration: Readonly<{ calibrationProbeCount: number; linearLambda: number; nonlinearLambda: number; coefficientsSha256: string; calibrationDigestSha256: string }>;
  readonly baselineUnitsByClass: Readonly<Record<string, number>>;
  readonly totalBaselineUnits: number;
  readonly contentionModel: Readonly<{ kappa: number; mode: "SIMULATION_ONLY"; linearForm: string; nonlinearForm: string }>;
  readonly strategyCount: number;
  readonly strategies: readonly StrategyScore[];
  readonly rankings: Readonly<{ linear: readonly string[]; nonlinear: readonly string[] }>;
  readonly rankComparison: Readonly<{
    pairCount: number;
    rankOrderFlips: number;
    flips: readonly RankFlip[];
    kendallTauLinearVsNonlinear: number;
    linearTopStrategyId: string;
    nonlinearTopStrategyId: string;
    topChoiceDiffers: boolean;
    nonlinearProducesRankFlipsVsLinear: boolean;
  }>;
  readonly workspaceASelection: Readonly<{
    selectionRule: "TOP_K_BY_NONLINEAR_PREDICTED_VALUE";
    selectedStrategyIds: readonly string[];
    linearTopKStrategyIds: readonly string[];
    selectionDiffersFromLinearTopK: boolean;
    selectionSealSha256: string;
    strategyKernelsExecutedByWorkspaceA: false;
  }>;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: readonly Readonly<{ classId: BenchmarkClassId; probeId: string; includedInDigest: false; executionMs: number }>[];
  readonly virtualSiliconEvidence: Readonly<{ mode: "SIMULATION_ONLY"; evidenceOnly: true; canOverrideCpuGate: false; finalWinnerAuthorized: false }>;
  readonly commercialPosture: Readonly<{ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN"; claimedAchievedSavings: false; acquisitionGate: "LOCKED (0 of 5)" }>;
  readonly hardwarePosture: Readonly<{ gpuAvailability: "NOT_AVAILABLE"; hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU"; interconnectExecution: "IN_PROCESS_CPU_EMULATION"; fabricatedHardwareNumbers: false; claimedParityOrSpeedupOverBlackwell: false }>;
  readonly honestyFooter: string;
  readonly m395SelectorManifestSha256: string;
}

function rankIds(items: readonly { id: string; score: number }[]): string[] {
  return [...items].sort((a, b) => (b.score !== a.score ? b.score - a.score : a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map((x) => x.id);
}

function competitionRanks(items: readonly { id: string; score: number }[]): Map<string, number> {
  const sorted = [...items].sort((a, b) => (b.score !== a.score ? b.score - a.score : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const ranks = new Map<string, number>();
  sorted.forEach((item, idx) => {
    if (idx > 0 && sorted[idx - 1].score === item.score) ranks.set(item.id, ranks.get(sorted[idx - 1].id) ?? idx);
    else ranks.set(item.id, idx + 1);
  });
  return ranks;
}

export function kendallTauB(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) throw new EstimatorValidationError("tau length mismatch");
  let concordant = 0;
  let discordant = 0;
  let tiesA = 0;
  let tiesB = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) {
      const da = Math.sign(a[i] - a[j]);
      const db = Math.sign(b[i] - b[j]);
      if (da === 0 && db === 0) continue;
      if (da === 0) tiesA += 1;
      else if (db === 0) tiesB += 1;
      else if (da === db) concordant += 1;
      else discordant += 1;
    }
  }
  const denom = Math.sqrt((concordant + discordant + tiesA) * (concordant + discordant + tiesB));
  return denom === 0 ? 0 : round12((concordant - discordant) / denom);
}

interface ClassPoint {
  readonly state: StateVector;
  readonly surface: number;
}

export function strategyClassPoints(s: StrategySpec, intrinsic: Map<BenchmarkClassId, readonly [number, number, number, number]>): Record<string, ClassPoint> {
  const mk = (classId: BenchmarkClassId, policy: number, surface: number): ClassPoint => {
    const st = intrinsic.get(classId);
    if (st === undefined) throw new EstimatorValidationError("missing intrinsic state " + classId);
    return { state: Object.freeze([...st, clip01(policy).p]) as StateVector, surface: round12(surface) };
  };
  return {
    "matrix-mult": mk("matrix-mult", (s.matrixTile - 1) / 31, s.matrixTile / 32),
    "memory-hierarchy": mk("memory-hierarchy", s.memoryBlockedFraction, s.memoryBlockedFraction),
    "interconnect-network": mk("interconnect-network", s.interconnectChunks / 8, s.interconnectChunks / 8),
    "llm-inference-runtime": mk("llm-inference-runtime", s.llmSegment / 96, s.llmSegment / 96),
  };
}

export function runM395WorkspaceASelector(): M395SelectorManifest {
  const suite = runBlackwellReferenceSuite();
  const m374 = runM374CouplingEstimator();
  const m375 = runM375CounterfactualRanker();
  const m376 = runM376ResidualVerifier();
  const intrinsic = new Map<BenchmarkClassId, readonly [number, number, number, number]>();
  const baselineUnits: Record<string, number> = {};
  for (const id of BENCHMARK_CLASS_IDS) {
    const c = suite.classes.find((x) => x.classId === id);
    if (c === undefined || c.substrate !== "CPU_LIVE") throw new EstimatorValidationError("M254 class missing or not CPU_LIVE: " + id);
    intrinsic.set(id, intrinsicOf(c));
    baselineUnits[id] = c.deterministicBenchmarkUnits.baselineUnits;
  }
  const totalBaselineUnits = BENCHMARK_CLASS_IDS.reduce((s, id) => s + baselineUnits[id], 0);

  const telemetry: { classId: BenchmarkClassId; probeId: string; includedInDigest: false; executionMs: number }[] = [];
  const rows: ModelRow[] = [];
  const digestRows: unknown[] = [];
  for (const ex of [runMatrixProbes("CALIBRATION"), runMemoryProbes("CALIBRATION"), runInterconnectProbes("CALIBRATION"), runLlmProbes("CALIBRATION")]) {
    const st = intrinsic.get(ex.classId);
    if (st === undefined) throw new EstimatorValidationError("missing intrinsic");
    for (const p of ex.probes) {
      if (p.spec.split === "HELD_OUT") throw new EstimatorValidationError("held-out probe in calibration");
      rows.push({ state: Object.freeze([...st, p.spec.policyCoordinate]) as StateVector, surface: p.spec.surfaceCoordinate, y: p.deterministicUnits / ex.baselineUnits });
      digestRows.push({ id: ex.classId + ":" + p.spec.probeId, units: p.deterministicUnits, outputSha256: p.outputSha256 });
      telemetry.push({ classId: ex.classId, probeId: p.spec.probeId, includedInDigest: false, executionMs: p.executionMs });
    }
  }
  const lin = crossValidatedRidge(rows, (r) => linearFeatures(r.state), false);
  const nl = crossValidatedRidge(rows, (r) => nonlinearSurfaceFeatures(r.state, r.surface), true);

  interface Draft {
    s: StrategySpec;
    linUnits: Record<string, number>;
    nlUnits: Record<string, number>;
    floored: string[];
    pressures: { memoryPressure: number; interconnectFanOut: number; coordinationOverhead: number };
    linOver: number;
    nlOver: number;
    linCost: number;
    nlCost: number;
    linValue: number;
    nlValue: number;
  }
  const drafts: Draft[] = STRATEGY_CATALOG.map((s) => {
    const pts = strategyClassPoints(s, intrinsic);
    const linUnits: Record<string, number> = {};
    const nlUnits: Record<string, number> = {};
    const floored: string[] = [];
    for (const id of BENCHMARK_CLASS_IDS) {
      const pt = pts[id];
      const linRaw = dot(lin.coefficients, linearFeatures(pt.state));
      const nlRaw = Math.exp(dot(nl.coefficients, nonlinearSurfaceFeatures(pt.state, pt.surface)));
      if (!(linRaw > PREDICTION_FLOOR)) floored.push(id);
      linUnits[id] = (linRaw > PREDICTION_FLOOR ? linRaw : PREDICTION_FLOOR) * baselineUnits[id];
      nlUnits[id] = (nlRaw > PREDICTION_FLOOR ? nlRaw : PREDICTION_FLOOR) * baselineUnits[id];
    }
    const memoryPressure = 1 - s.memoryBlockedFraction;
    const interconnectFanOut = s.interconnectChunks / 24;
    const coordinationOverhead = 1 - s.llmSegment / 96;
    const mean = (memoryPressure + interconnectFanOut + coordinationOverhead) / 3;
    const pair = (memoryPressure * interconnectFanOut + interconnectFanOut * coordinationOverhead + memoryPressure * coordinationOverhead) / 3;
    const linOver = CONTENTION_KAPPA * mean * totalBaselineUnits;
    const nlOver = CONTENTION_KAPPA * (mean + pair) * totalBaselineUnits;
    const linCost = BENCHMARK_CLASS_IDS.reduce((acc, id) => acc + linUnits[id], 0) + linOver;
    const nlCost = BENCHMARK_CLASS_IDS.reduce((acc, id) => acc + nlUnits[id], 0) + nlOver;
    return {
      s,
      linUnits,
      nlUnits,
      floored,
      pressures: { memoryPressure: round12(memoryPressure), interconnectFanOut: round12(interconnectFanOut), coordinationOverhead: round12(coordinationOverhead) },
      linOver,
      nlOver,
      linCost,
      nlCost,
      linValue: totalBaselineUnits / linCost,
      nlValue: totalBaselineUnits / nlCost,
    };
  });

  const linRanks = competitionRanks(drafts.map((d) => ({ id: d.s.strategyId, score: d.linValue })));
  const nlRanks = competitionRanks(drafts.map((d) => ({ id: d.s.strategyId, score: d.nlValue })));
  const nonlinearOrder = rankIds(drafts.map((d) => ({ id: d.s.strategyId, score: d.nlValue })));
  const linearOrder = rankIds(drafts.map((d) => ({ id: d.s.strategyId, score: d.linValue })));
  const selected = nonlinearOrder.slice(0, SELECTION_COUNT);
  const linearTopK = linearOrder.slice(0, SELECTION_COUNT);

  const strategies: StrategyScore[] = drafts.map((d) => {
    const lr = linRanks.get(d.s.strategyId) ?? 0;
    const nr = nlRanks.get(d.s.strategyId) ?? 0;
    const roundRec = (r: Record<string, number>): Record<string, number> => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, round12(v)]));
    const body = {
      strategyId: d.s.strategyId,
      intent: d.s.intent,
      controls: Object.freeze({ matrixTile: d.s.matrixTile, memoryBlockedFraction: d.s.memoryBlockedFraction, interconnectChunks: d.s.interconnectChunks, llmSegment: d.s.llmSegment }),
      pressures: Object.freeze(d.pressures),
      linearPredictedClassUnits: Object.freeze(roundRec(d.linUnits)),
      nonlinearPredictedClassUnits: Object.freeze(roundRec(d.nlUnits)),
      linearContentionOverheadUnits: round12(d.linOver),
      nonlinearContentionOverheadUnits: round12(d.nlOver),
      linearPredictedCostUnits: round12(d.linCost),
      nonlinearPredictedCostUnits: round12(d.nlCost),
      linearPredictedValue: round12(d.linValue),
      nonlinearPredictedValue: round12(d.nlValue),
      linearRank: lr,
      nonlinearRank: nr,
      rankDeltaNonlinearMinusLinear: nr - lr,
      linearPredictionFlooredClasses: Object.freeze(d.floored),
      selectedByWorkspaceA: selected.includes(d.s.strategyId),
    };
    return Object.freeze({ ...body, recordSha256: sha256Json(body) });
  });

  const flips: RankFlip[] = [];
  let pairCount = 0;
  for (let i = 0; i < drafts.length; i++) {
    for (let j = i + 1; j < drafts.length; j++) {
      pairCount += 1;
      const a = drafts[i];
      const b = drafts[j];
      const dl = Math.sign(a.linValue - b.linValue);
      const dn = Math.sign(a.nlValue - b.nlValue);
      if (dl !== 0 && dn !== 0 && dl !== dn) {
        flips.push(Object.freeze({
          strategyA: a.s.strategyId,
          strategyB: b.s.strategyId,
          linearOrder: dl > 0 ? a.s.strategyId + " > " + b.s.strategyId : b.s.strategyId + " > " + a.s.strategyId,
          nonlinearOrder: dn > 0 ? a.s.strategyId + " > " + b.s.strategyId : b.s.strategyId + " > " + a.s.strategyId,
        }));
      }
    }
  }
  const tau = kendallTauB(drafts.map((d) => d.linValue), drafts.map((d) => d.nlValue));
  const selectionSealSha256 = sha256Json({
    contract: M395_CONTRACT,
    catalog: STRATEGY_CATALOG,
    calibrationDigestSha256: sha256Json(digestRows),
    nonlinearOrder,
    selectedStrategyIds: selected,
  });

  const linearCoefficients = lin.coefficients.map(round12);
  const nonlinearCoefficients = nl.coefficients.map(round12);
  const body = {
    schemaVersion: M395_SCHEMA_VERSION,
    contract: M395_CONTRACT,
    milestone: M395_MILESTONE,
    sequence: M395_SEQUENCE,
    pass: M395_PASS,
    substrate: "CPU_LIVE" as const,
    predictionMode: "SIMULATION_ONLY" as const,
    valueFormula: VALUE_FORMULA,
    sources: Object.freeze({
      m254SuiteManifestSha256: suite.suiteManifestSha256,
      m374CouplingManifestSha256: m374.m374CouplingManifestSha256,
      m375RankerManifestSha256: m375.m375RankerManifestSha256,
      m376VerifierManifestSha256: m376.m376VerifierManifestSha256,
    }),
    calibration: Object.freeze({
      calibrationProbeCount: rows.length,
      linearLambda: lin.lambda,
      nonlinearLambda: nl.lambda,
      coefficientsSha256: sha256Json({ linearCoefficients, nonlinearCoefficients }),
      calibrationDigestSha256: sha256Json(digestRows),
    }),
    baselineUnitsByClass: Object.freeze({ ...baselineUnits }),
    totalBaselineUnits,
    contentionModel: Object.freeze({
      kappa: CONTENTION_KAPPA,
      mode: "SIMULATION_ONLY" as const,
      linearForm: "kappa * mean(memoryPressure, interconnectFanOut, coordinationOverhead) * totalBaselineUnits",
      nonlinearForm: "kappa * (mean(pressures) + mean(pairwise pressure products)) * totalBaselineUnits",
    }),
    strategyCount: strategies.length,
    strategies: Object.freeze(strategies),
    rankings: Object.freeze({ linear: Object.freeze(linearOrder), nonlinear: Object.freeze(nonlinearOrder) }),
    rankComparison: Object.freeze({
      pairCount,
      rankOrderFlips: flips.length,
      flips: Object.freeze(flips),
      kendallTauLinearVsNonlinear: tau,
      linearTopStrategyId: linearOrder[0],
      nonlinearTopStrategyId: nonlinearOrder[0],
      topChoiceDiffers: linearOrder[0] !== nonlinearOrder[0],
      nonlinearProducesRankFlipsVsLinear: flips.length > 0,
    }),
    workspaceASelection: Object.freeze({
      selectionRule: "TOP_K_BY_NONLINEAR_PREDICTED_VALUE" as const,
      selectedStrategyIds: Object.freeze(selected),
      linearTopKStrategyIds: Object.freeze(linearTopK),
      selectionDiffersFromLinearTopK: stableStringify([...selected].sort()) !== stableStringify([...linearTopK].sort()),
      selectionSealSha256,
      strategyKernelsExecutedByWorkspaceA: false as const,
    }),
    wallClockExcludedFromDigest: true as const,
    virtualSiliconEvidence: Object.freeze({ mode: "SIMULATION_ONLY" as const, evidenceOnly: true as const, canOverrideCpuGate: false as const, finalWinnerAuthorized: false as const }),
    commercialPosture: Object.freeze({ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const, claimedAchievedSavings: false as const, acquisitionGate: "LOCKED (0 of 5)" as const }),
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
    m395SelectorManifestSha256: sha256Json(body),
  });
}

// ---------------------------------------------------------------------------
// Fail-closed verification
// ---------------------------------------------------------------------------

export interface ManifestVerification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

const SHA256_RE = /^[0-9a-f]{64}$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

export function verifyM395SelectorManifest(candidate: unknown): ManifestVerification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.schemaVersion !== M395_SCHEMA_VERSION) reasons.push("schemaVersion mismatch");
  if (m.contract !== M395_CONTRACT) reasons.push("contract mismatch");
  if (m.milestone !== M395_MILESTONE) reasons.push("milestone mismatch");
  if (m.substrate !== "CPU_LIVE") reasons.push("substrate must be CPU_LIVE");
  if (m.predictionMode !== "SIMULATION_ONLY") reasons.push("predictionMode must be SIMULATION_ONLY");
  if (m.honestyFooter !== HONESTY_FOOTER) reasons.push("honesty footer mismatch");
  const vs = m.virtualSiliconEvidence;
  if (!isRecord(vs) || vs.mode !== "SIMULATION_ONLY" || vs.canOverrideCpuGate !== false || vs.finalWinnerAuthorized !== false) reasons.push("virtual silicon evidence boundary violated");
  const cp = m.commercialPosture;
  if (!isRecord(cp) || cp.claimedAchievedSavings !== false || cp.acquisitionGate !== "LOCKED (0 of 5)") reasons.push("commercial posture violated");
  const hp = m.hardwarePosture;
  if (!isRecord(hp) || hp.fabricatedHardwareNumbers !== false || hp.claimedParityOrSpeedupOverBlackwell !== false) reasons.push("hardware posture violated");

  const strategies = m.strategies;
  if (!Array.isArray(strategies) || strategies.length !== m.strategyCount || strategies.length !== STRATEGY_CATALOG.length) {
    reasons.push("strategy count mismatch");
    return { ok: false, reasons };
  }
  const rows = strategies.filter(isRecord);
  for (const s of rows) {
    const { recordSha256, ...rest } = s;
    if (typeof recordSha256 !== "string" || sha256Json(rest) !== recordSha256) reasons.push("strategy seal mismatch " + String(s.strategyId));
    const total = Number(m.totalBaselineUnits);
    if (Math.abs(Number(s.nonlinearPredictedValue) - total / Number(s.nonlinearPredictedCostUnits)) > 1e-6 * (total / Number(s.nonlinearPredictedCostUnits))) reasons.push("nonlinear value inconsistent " + String(s.strategyId));
    if (Math.abs(Number(s.linearPredictedValue) - total / Number(s.linearPredictedCostUnits)) > 1e-6 * (total / Number(s.linearPredictedCostUnits))) reasons.push("linear value inconsistent " + String(s.strategyId));
  }
  const rankings = m.rankings;
  if (!isRecord(rankings) || !Array.isArray(rankings.linear) || !Array.isArray(rankings.nonlinear)) reasons.push("rankings missing");
  else {
    const byNl = rankIds(rows.map((s) => ({ id: String(s.strategyId), score: Number(s.nonlinearPredictedValue) })));
    const byLin = rankIds(rows.map((s) => ({ id: String(s.strategyId), score: Number(s.linearPredictedValue) })));
    if (stableStringify(byNl) !== stableStringify(rankings.nonlinear)) reasons.push("nonlinear ranking inconsistent");
    if (stableStringify(byLin) !== stableStringify(rankings.linear)) reasons.push("linear ranking inconsistent");
    const rc = m.rankComparison;
    if (!isRecord(rc)) reasons.push("rank comparison missing");
    else {
      let flips = 0;
      let pairs = 0;
      for (let i = 0; i < rows.length; i++) {
        for (let j = i + 1; j < rows.length; j++) {
          pairs += 1;
          const dl = Math.sign(Number(rows[i].linearPredictedValue) - Number(rows[j].linearPredictedValue));
          const dn = Math.sign(Number(rows[i].nonlinearPredictedValue) - Number(rows[j].nonlinearPredictedValue));
          if (dl !== 0 && dn !== 0 && dl !== dn) flips += 1;
        }
      }
      if (rc.rankOrderFlips !== flips || rc.pairCount !== pairs) reasons.push("rank flip count inconsistent");
      if (!Array.isArray(rc.flips) || rc.flips.length !== flips) reasons.push("flip enumeration inconsistent");
      if (rc.nonlinearProducesRankFlipsVsLinear !== flips > 0) reasons.push("rank flip flag inconsistent");
      const tau = kendallTauB(rows.map((s) => Number(s.linearPredictedValue)), rows.map((s) => Number(s.nonlinearPredictedValue)));
      if (Math.abs(tau - Number(rc.kendallTauLinearVsNonlinear)) > 1e-9) reasons.push("kendall tau inconsistent");
    }
    const sel = m.workspaceASelection;
    if (!isRecord(sel) || !Array.isArray(sel.selectedStrategyIds)) reasons.push("selection missing");
    else {
      const expected = (rankings.nonlinear as unknown[]).slice(0, SELECTION_COUNT).map(String);
      if (stableStringify(sel.selectedStrategyIds.map(String)) !== stableStringify(expected)) reasons.push("selection is not the nonlinear top-k");
      if (sel.strategyKernelsExecutedByWorkspaceA !== false) reasons.push("workspace A must not execute strategy kernels");
      const flagged = rows.filter((s) => s.selectedByWorkspaceA === true).map((s) => String(s.strategyId)).sort();
      if (stableStringify(flagged) !== stableStringify([...expected].sort())) reasons.push("selected flags inconsistent");
      const reseal = sha256Json({
        contract: M395_CONTRACT,
        catalog: STRATEGY_CATALOG,
        calibrationDigestSha256: isRecord(m.calibration) ? m.calibration.calibrationDigestSha256 : null,
        nonlinearOrder: rankings.nonlinear,
        selectedStrategyIds: sel.selectedStrategyIds,
      });
      if (sel.selectionSealSha256 !== reseal) reasons.push("selection seal mismatch");
    }
  }
  const seal = m.m395SelectorManifestSha256;
  const body: Record<string, unknown> = { ...m };
  delete body.m395SelectorManifestSha256;
  delete body.excludedWallClockTelemetry;
  if (typeof seal !== "string" || !SHA256_RE.test(seal) || sha256Json(body) !== seal) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}

// ---------------------------------------------------------------------------
// M396 Workbench B live CPU_LIVE validation
// ---------------------------------------------------------------------------

export const M396_SCHEMA_VERSION = "m396-workbench-b-live-validator-v1" as const;
export const M396_CONTRACT = "aethel.nonlinear-foundry.workbench-b-live-validator/1" as const;
export const M396_MILESTONE = "M396" as const;
export const M396_SEQUENCE = "M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine" as const;
export const M396_PASS = "PASS_2_LINEAR_GAP_PREDICTION_WORKSPACE_A_WORKBENCH_B" as const;
export const COMPARATOR_BASELINE_STRATEGY_IDS: readonly string[] = Object.freeze(["S08-near-baseline", "S09-m254-structured"]);

export interface ClassLiveResult {
  readonly classId: BenchmarkClassId;
  readonly control: number;
  readonly deterministicUnits: number;
  readonly deterministicBaselineUnits: number;
  readonly outputSha256: string;
  readonly baselineOutputSha256: string;
  readonly maxAbsDifference: number;
  readonly exactnessVerified: boolean;
}

export interface StrategyLiveResult {
  readonly strategyId: string;
  readonly role: "SELECTED_BY_WORKSPACE_A" | "COMPARATOR_BASELINE" | "CATALOG_COMPARATOR";
  readonly substrate: "CPU_LIVE";
  readonly classes: readonly ClassLiveResult[];
  readonly liveKernelUnits: number;
  readonly totalBaselineUnits: number;
  readonly liveCostRatio: number;
  readonly allClassesExactnessVerified: boolean;
  readonly verifiedUsefulComputation: number;
  readonly liveValue: number;
  readonly liveRank: number;
  readonly recordSha256: string;
}

export interface M396ValidatorManifest {
  readonly schemaVersion: typeof M396_SCHEMA_VERSION;
  readonly contract: typeof M396_CONTRACT;
  readonly milestone: typeof M396_MILESTONE;
  readonly sequence: typeof M396_SEQUENCE;
  readonly pass: typeof M396_PASS;
  readonly substrate: "CPU_LIVE";
  readonly sources: Readonly<{ m254SuiteManifestSha256: string; m376VerifierManifestSha256: string }>;
  readonly workspaceA: Readonly<{
    selectionRule: "TOP_K_BY_NONLINEAR_PREDICTED_VALUE";
    selectedStrategyIds: readonly string[];
    selectionSealSha256: string;
    recomputedSelectionSealSha256: string;
    selectionSealMatched: boolean;
    nonlinearRanking: readonly string[];
    linearRanking: readonly string[];
  }>;
  readonly comparatorBaselineStrategyIds: readonly string[];
  readonly strategyCount: number;
  readonly results: readonly StrategyLiveResult[];
  readonly liveRanking: readonly string[];
  readonly anchors: Readonly<{ baselineStrategyId: string; structuredStrategyId: string; baselineAnchorMatched: boolean; structuredAnchorMatched: boolean }>;
  readonly validation: Readonly<{
    allStrategiesExactnessVerified: boolean;
    exactClassExecutions: number;
    totalClassExecutions: number;
    selectedBestLiveRank: number;
    selectedContainsLiveTop1: boolean;
    liveTopStrategyId: string;
  }>;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: readonly Readonly<{ strategyId: string; classId: BenchmarkClassId; includedInDigest: false; executionMs: number }>[];
  readonly cpuGate: Readonly<{ cpuLiveGoverns: true; virtualSiliconCanOverride: false }>;
  readonly commercialPosture: Readonly<{ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN"; claimedAchievedSavings: false; acquisitionGate: "LOCKED (0 of 5)" }>;
  readonly hardwarePosture: Readonly<{ gpuAvailability: "NOT_AVAILABLE"; hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU"; interconnectExecution: "IN_PROCESS_CPU_EMULATION"; fabricatedHardwareNumbers: false; claimedParityOrSpeedupOverBlackwell: false }>;
  readonly honestyFooter: string;
  readonly m396ValidatorManifestSha256: string;
}

interface RawClassRun {
  readonly result: ClassLiveResult;
  readonly executionMs: number;
}

function executeMatrix(tile: number): RawClassRun {
  const n = 192;
  const a = filled(n * n, 0x254a);
  const b = filled(n * n, 0x254b);
  const ref = matmulNaive(a, b, n);
  const refSha = sha256Bytes(ref);
  const aTouches = (n * n * n) / 8;
  const baselineUnits = n * n * n + aTouches + (n * n * n) / 8;
  const s0 = performance.now();
  const out = matmulTiled(a, b, n, tile);
  const s1 = performance.now();
  const t = Math.ceil(n / tile);
  const units = t * t * t * tile * Math.ceil(tile / 8) + aTouches / tile + (n * n) / 8;
  const sha = sha256Bytes(out);
  const diff = maxAbsDiff(ref, out);
  return { result: { classId: "matrix-mult", control: tile, deterministicUnits: units, deterministicBaselineUnits: baselineUnits, outputSha256: sha, baselineOutputSha256: refSha, maxAbsDifference: diff, exactnessVerified: sha === refSha && diff === 0 }, executionMs: s1 - s0 };
}

function executeMemory(fraction: number): RawClassRun {
  const n = 1 << 20;
  const stride = 4099;
  const buf = filled(n, 0x254c);
  const ref = stridedTraverse(buf, stride);
  const refSha = memoryDigest(ref);
  const stridedUnits = n + n / 8;
  const blockedUnits = n / 8 + n / 8;
  const s0 = performance.now();
  const out = fraction === 1 ? blockedTraverse(buf, 4096) : mixedTraverse(buf, stride, fraction);
  const s1 = performance.now();
  const actual = Math.round(fraction * n) / n;
  const units = (1 - actual) * stridedUnits + actual * blockedUnits;
  const sha = memoryDigest(out);
  const diff = maxAbsDiff(ref, out);
  return { result: { classId: "memory-hierarchy", control: fraction, deterministicUnits: units, deterministicBaselineUnits: stridedUnits, outputSha256: sha, baselineOutputSha256: refSha, maxAbsDifference: diff, exactnessVerified: sha === refSha && diff === 0 }, executionMs: s1 - s0 };
}

function executeInterconnect(chunks: number): RawClassRun {
  const rankCount = 8;
  const n = 65536;
  const ranks: Float64Array[] = [];
  for (let r = 0; r < rankCount; r++) ranks.push(filled(n, 0x254d + r));
  const refAll = pairwiseAllReduce(ranks, n);
  const refSha = sha256Bytes(refAll[0]);
  const baselineMessages = rankCount * (rankCount - 1);
  const baselineUnits = baselineMessages * n + baselineMessages * 4;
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
  const units = ringMessages * Math.ceil(n / chunks) + ringMessages * 4;
  const sha = agree ? outSha : "RANK_DISAGREEMENT";
  return { result: { classId: "interconnect-network", control: chunks, deterministicUnits: units, deterministicBaselineUnits: baselineUnits, outputSha256: sha, baselineOutputSha256: refSha, maxAbsDifference: diff, exactnessVerified: sha === refSha && diff === 0 }, executionMs: s1 - s0 };
}

function executeLlm(segment: number): RawClassRun {
  const steps = 96;
  const dModel = 64;
  const dHead = 64;
  const tokens = filled(steps * dModel, 0x2551);
  const wq = filled(dModel * dHead, 0x2552);
  const wk = filled(dModel * dHead, 0x2553);
  const wv = filled(dModel * dHead, 0x2554);
  let attentionMacs = 0;
  for (let s = 1; s <= steps; s++) attentionMacs += 2 * s * dHead;
  const unitsOf = (d: DecodeOutcome): number => d.projections * dModel * dHead + attentionMacs + d.kvWrites;
  const ref = decodeFullRecompute(tokens, steps, dModel, dHead, wq, wk, wv);
  const refSha = sha256Bytes(canonicalRound12(ref.outputs));
  const baselineUnits = unitsOf(ref);
  const s0 = performance.now();
  const d = segment >= steps ? decodeKvReuse(tokens, steps, dModel, dHead, wq, wk, wv) : decodeSegmentedKvReuse(tokens, steps, dModel, dHead, wq, wk, wv, segment);
  const s1 = performance.now();
  const sha = sha256Bytes(canonicalRound12(d.outputs));
  const diff = maxAbsDiff(ref.outputs, d.outputs);
  return { result: { classId: "llm-inference-runtime", control: segment, deterministicUnits: unitsOf(d), deterministicBaselineUnits: baselineUnits, outputSha256: sha, baselineOutputSha256: refSha, maxAbsDifference: diff, exactnessVerified: sha === refSha && diff <= 1e-12 }, executionMs: s1 - s0 };
}

function rankByAscendingCost(items: readonly { id: string; cost: number }[]): string[] {
  return [...items].sort((a, b) => (a.cost !== b.cost ? a.cost - b.cost : a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map((x) => x.id);
}

export function runM396WorkbenchBValidator(): M396ValidatorManifest {
  const suite = runBlackwellReferenceSuite();
  const m376 = runM376ResidualVerifier();
  const selector = runM395WorkspaceASelector();
  const selected = selector.workspaceASelection.selectedStrategyIds;
  const recomputedSeal = sha256Json({
    contract: M395_CONTRACT,
    catalog: STRATEGY_CATALOG,
    calibrationDigestSha256: selector.calibration.calibrationDigestSha256,
    nonlinearOrder: selector.rankings.nonlinear,
    selectedStrategyIds: selected,
  });

  const telemetry: { strategyId: string; classId: BenchmarkClassId; includedInDigest: false; executionMs: number }[] = [];
  interface Draft {
    spec: StrategySpec;
    classes: ClassLiveResult[];
    units: number;
    base: number;
    exact: boolean;
  }
  const drafts: Draft[] = STRATEGY_CATALOG.map((spec) => {
    const runs = [executeMatrix(spec.matrixTile), executeMemory(spec.memoryBlockedFraction), executeInterconnect(spec.interconnectChunks), executeLlm(spec.llmSegment)];
    for (const r of runs) telemetry.push({ strategyId: spec.strategyId, classId: r.result.classId, includedInDigest: false, executionMs: r.executionMs });
    const classes = runs.map((r) => Object.freeze(r.result));
    return {
      spec,
      classes,
      units: classes.reduce((s, c) => s + c.deterministicUnits, 0),
      base: classes.reduce((s, c) => s + c.deterministicBaselineUnits, 0),
      exact: classes.every((c) => c.exactnessVerified),
    };
  });
  const order = rankByAscendingCost(drafts.map((d) => ({ id: d.spec.strategyId, cost: d.exact ? d.units : Number.POSITIVE_INFINITY })));
  const results: StrategyLiveResult[] = drafts.map((d) => {
    const role = selected.includes(d.spec.strategyId) ? "SELECTED_BY_WORKSPACE_A" : COMPARATOR_BASELINE_STRATEGY_IDS.includes(d.spec.strategyId) ? "COMPARATOR_BASELINE" : "CATALOG_COMPARATOR";
    const idx = order.indexOf(d.spec.strategyId);
    const body = {
      strategyId: d.spec.strategyId,
      role: role as StrategyLiveResult["role"],
      substrate: "CPU_LIVE" as const,
      classes: Object.freeze(d.classes),
      liveKernelUnits: d.units,
      totalBaselineUnits: d.base,
      liveCostRatio: round12(d.units / d.base),
      allClassesExactnessVerified: d.exact,
      verifiedUsefulComputation: d.exact ? d.base : 0,
      liveValue: round12((d.exact ? d.base : 0) / d.units),
      liveRank: idx + 1,
    };
    return Object.freeze({ ...body, recordSha256: sha256Json(body) });
  });

  const anchorMatch = (strategyId: string, kind: "baseline" | "structured"): boolean => {
    const r = results.find((x) => x.strategyId === strategyId);
    if (r === undefined) return false;
    return r.classes.every((c) => {
      const ref = suite.classes.find((x) => x.classId === c.classId);
      if (ref === undefined) return false;
      return kind === "baseline"
        ? c.outputSha256 === ref.exactness.referenceOutputSha256
        : c.outputSha256 === ref.exactness.structuredOutputSha256;
    });
  };
  // S08 is near-baseline, not the baseline itself; anchors compare structured endpoints inside S09 and baseline digests recorded per class.
  const structuredAnchor = anchorMatch("S09-m254-structured", "structured");
  const baselineAnchor = results.every((r) => r.classes.every((c) => {
    const ref = suite.classes.find((x) => x.classId === c.classId);
    return ref !== undefined && c.baselineOutputSha256 === ref.exactness.referenceOutputSha256;
  }));
  const selectedRanks = results.filter((r) => r.role === "SELECTED_BY_WORKSPACE_A").map((r) => r.liveRank);
  const exactClass = results.reduce((s, r) => s + r.classes.filter((c) => c.exactnessVerified).length, 0);

  const body = {
    schemaVersion: M396_SCHEMA_VERSION,
    contract: M396_CONTRACT,
    milestone: M396_MILESTONE,
    sequence: M396_SEQUENCE,
    pass: M396_PASS,
    substrate: "CPU_LIVE" as const,
    sources: Object.freeze({ m254SuiteManifestSha256: suite.suiteManifestSha256, m376VerifierManifestSha256: m376.m376VerifierManifestSha256 }),
    workspaceA: Object.freeze({
      selectionRule: "TOP_K_BY_NONLINEAR_PREDICTED_VALUE" as const,
      selectedStrategyIds: Object.freeze([...selected]),
      selectionSealSha256: selector.workspaceASelection.selectionSealSha256,
      recomputedSelectionSealSha256: recomputedSeal,
      selectionSealMatched: recomputedSeal === selector.workspaceASelection.selectionSealSha256,
      nonlinearRanking: selector.rankings.nonlinear,
      linearRanking: selector.rankings.linear,
    }),
    comparatorBaselineStrategyIds: COMPARATOR_BASELINE_STRATEGY_IDS,
    strategyCount: results.length,
    results: Object.freeze(results),
    liveRanking: Object.freeze(order),
    anchors: Object.freeze({ baselineStrategyId: "CLASS_BASELINE_REFERENCE", structuredStrategyId: "S09-m254-structured", baselineAnchorMatched: baselineAnchor, structuredAnchorMatched: structuredAnchor }),
    validation: Object.freeze({
      allStrategiesExactnessVerified: results.every((r) => r.allClassesExactnessVerified),
      exactClassExecutions: exactClass,
      totalClassExecutions: results.length * 4,
      selectedBestLiveRank: Math.min(...selectedRanks),
      selectedContainsLiveTop1: selected.includes(order[0]),
      liveTopStrategyId: order[0],
    }),
    wallClockExcludedFromDigest: true as const,
    cpuGate: Object.freeze({ cpuLiveGoverns: true as const, virtualSiliconCanOverride: false as const }),
    commercialPosture: Object.freeze({ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const, claimedAchievedSavings: false as const, acquisitionGate: "LOCKED (0 of 5)" as const }),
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
    m396ValidatorManifestSha256: sha256Json(body),
  });
}

export interface M396Verification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

export function verifyM396ValidatorManifest(candidate: unknown): M396Verification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.schemaVersion !== M396_SCHEMA_VERSION) reasons.push("schemaVersion mismatch");
  if (m.contract !== M396_CONTRACT) reasons.push("contract mismatch");
  if (m.milestone !== M396_MILESTONE) reasons.push("milestone mismatch");
  if (m.substrate !== "CPU_LIVE") reasons.push("substrate must be CPU_LIVE");
  if (m.honestyFooter !== HONESTY_FOOTER) reasons.push("honesty footer mismatch");
  const gate = m.cpuGate;
  if (!isRecord(gate) || gate.cpuLiveGoverns !== true || gate.virtualSiliconCanOverride !== false) reasons.push("CPU gate boundary violated");
  const cp = m.commercialPosture;
  if (!isRecord(cp) || cp.claimedAchievedSavings !== false || cp.acquisitionGate !== "LOCKED (0 of 5)") reasons.push("commercial posture violated");
  const hp = m.hardwarePosture;
  if (!isRecord(hp) || hp.fabricatedHardwareNumbers !== false || hp.claimedParityOrSpeedupOverBlackwell !== false) reasons.push("hardware posture violated");
  const wa = m.workspaceA;
  if (!isRecord(wa) || wa.selectionSealMatched !== true || wa.selectionSealSha256 !== wa.recomputedSelectionSealSha256) reasons.push("Workspace A selection seal mismatch");
  const results = m.results;
  if (!Array.isArray(results) || results.length !== m.strategyCount || results.length !== STRATEGY_CATALOG.length) reasons.push("strategy count mismatch");
  else {
    const rows = results.filter(isRecord);
    for (const r of rows) {
      const { recordSha256, ...rest } = r;
      if (typeof recordSha256 !== "string" || sha256Json(rest) !== recordSha256) reasons.push("result seal mismatch " + String(r.strategyId));
      if (r.substrate !== "CPU_LIVE") reasons.push("result substrate must be CPU_LIVE");
      const classes = Array.isArray(r.classes) ? r.classes.filter(isRecord) : [];
      if (classes.length !== 4) reasons.push("class execution count mismatch " + String(r.strategyId));
      for (const c of classes) {
        const exact = c.outputSha256 === c.baselineOutputSha256;
        if (c.exactnessVerified !== exact) reasons.push("exactness flag inconsistent " + String(r.strategyId) + "/" + String(c.classId));
        if ("executionMs" in c) reasons.push("wall-clock telemetry inside class result");
      }
      const allExact = classes.every((c) => c.exactnessVerified === true);
      if (r.allClassesExactnessVerified !== allExact) reasons.push("strategy exactness inconsistent " + String(r.strategyId));
      if (r.verifiedUsefulComputation !== (allExact ? r.totalBaselineUnits : 0)) reasons.push("verified credit inconsistent " + String(r.strategyId));
      const units = classes.reduce((s, c) => s + Number(c.deterministicUnits), 0);
      if (Math.abs(units - Number(r.liveKernelUnits)) > 1e-6) reasons.push("live kernel units inconsistent " + String(r.strategyId));
    }
    const order = rankByAscendingCost(rows.map((r) => ({ id: String(r.strategyId), cost: r.allClassesExactnessVerified === true ? Number(r.liveKernelUnits) : Number.POSITIVE_INFINITY })));
    if (stableStringify(order) !== stableStringify(m.liveRanking)) reasons.push("live ranking inconsistent with live kernel units");
    for (const r of rows) if (r.liveRank !== order.indexOf(String(r.strategyId)) + 1) reasons.push("live rank inconsistent " + String(r.strategyId));
    if (isRecord(wa) && Array.isArray(wa.selectedStrategyIds)) {
      const sel = wa.selectedStrategyIds.map(String);
      for (const r of rows) {
        const expected = sel.includes(String(r.strategyId)) ? "SELECTED_BY_WORKSPACE_A" : COMPARATOR_BASELINE_STRATEGY_IDS.includes(String(r.strategyId)) ? "COMPARATOR_BASELINE" : "CATALOG_COMPARATOR";
        if (r.role !== expected) reasons.push("role inconsistent " + String(r.strategyId));
      }
    }
  }
  const anchors = m.anchors;
  if (!isRecord(anchors) || anchors.baselineAnchorMatched !== true || anchors.structuredAnchorMatched !== true) reasons.push("M254 anchors not matched");
  const seal = m.m396ValidatorManifestSha256;
  const body: Record<string, unknown> = { ...m };
  delete body.m396ValidatorManifestSha256;
  delete body.excludedWallClockTelemetry;
  if (typeof seal !== "string" || !/^[0-9a-f]{64}$/.test(seal) || sha256Json(body) !== seal) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}

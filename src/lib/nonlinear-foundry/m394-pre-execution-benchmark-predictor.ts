/**
 * M394 - Pre-Execution Benchmark Predictor with Immutable Prediction Seal
 * (Pass 2, PR 2 of 5, M388-M407 Multiscale Nonlinear Foundry Dynamics &
 * Virtual Material Engine).
 *
 * Predicts benchmark outcomes BEFORE live CPU_LIVE execution of the candidate
 * schedules and commits them to an immutable preExecutionSealSha256 so the
 * predictions cannot be retrofitted after seeing live results.
 *
 * Order of operations (enforced in code and recorded as an execution trace):
 *   1. CALIBRATION: run the live M254 endpoints and the declared TRAIN interior
 *      probes on CPU_LIVE (same probes and split as the M393 design) and fit
 *        LIN  linear on X = [C, M, B, L, P] (ridge lambda by 5-fold CV)
 *        NL   nonlinear + black-energy surface model (log cost-ratio domain,
 *             quadratic/bilinear K(X) coupling + bounded E_s = s / (1 + s),
 *             ridge lambda by 5-fold CV)
 *   2. PREDICT: for the 20 declared HELD_OUT interior candidate schedules,
 *      whose controls are known but which have NOT yet been executed, predict
 *      the deterministic model units, the cost ratio and the Value score
 *        Value = Verified useful computation
 *                / (Compute + Memory + Network + Coordination + Overhead)
 *      with predicted useful computation = class baseline units (the candidate
 *      is assumed to reproduce the baseline output; this assumption is only
 *      credited after Workbench-style SHA-256 verification), and rank the
 *      candidates under LIN and NL.
 *   3. SEAL: compute preExecutionSealSha256 over the calibration digests, model
 *      coefficients, candidate descriptors, predictions and predicted rankings.
 *   4. EXECUTE: only now run the candidate schedules on CPU_LIVE, verify exact
 *      output agreement by SHA-256 and record live units. Live candidate
 *      results are stored outside the pre-execution seal.
 *
 * The pre-execution seal is recomputed from sealed fields only; altering any
 * live candidate result leaves it unchanged, and altering any prediction breaks
 * it. Predictions are SIMULATION_ONLY with canOverrideCpuGate: false. Host
 * wall-clock timings stay outside every SHA-256 digest.
 *
 * Self-contained: depends only on node:crypto, node:perf_hooks, the live M254
 * suite and the live M374 / M375 / M376 modules.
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
// Manifest
// ---------------------------------------------------------------------------

export const VALUE_FORMULA = "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
const OVERHEAD_FLOOR = 0.01;
const PREDICTION_FLOOR = 1e-6;

export interface PredictedCandidate {
  readonly candidateId: string;
  readonly classId: BenchmarkClassId;
  readonly probeId: string;
  readonly control: number;
  readonly state: StateVector;
  readonly surfaceCoordinate: number;
  readonly blackEnergySurface: number;
  readonly deterministicBaselineUnits: number;
  readonly linearPredictedCostRatio: number;
  readonly nonlinearPredictedCostRatio: number;
  readonly linearPredictionFloored: boolean;
  readonly nonlinearPredictionFloored: boolean;
  readonly linearPredictedUnits: number;
  readonly nonlinearPredictedUnits: number;
  readonly linearPredictedValue: number;
  readonly nonlinearPredictedValue: number;
  readonly linearPredictedRank: number;
  readonly nonlinearPredictedRank: number;
  readonly assumedExactnessBeforeExecution: true;
  readonly verifiedUsefulComputationCreditedBeforeExecution: 0;
}

export interface LiveCandidateResult {
  readonly candidateId: string;
  readonly substrate: "CPU_LIVE";
  readonly deterministicUnits: number;
  readonly liveCostRatio: number;
  readonly outputSha256: string;
  readonly baselineOutputSha256: string;
  readonly exactnessVerified: boolean;
  readonly verifiedUsefulComputationCredited: boolean;
  readonly liveValue: number;
  readonly liveRank: number;
  readonly linearAbsError: number;
  readonly nonlinearAbsError: number;
  readonly recordSha256: string;
}

export interface M394PredictorManifest {
  readonly schemaVersion: typeof M394_SCHEMA_VERSION;
  readonly contract: typeof M394_CONTRACT;
  readonly milestone: typeof M394_MILESTONE;
  readonly sequence: typeof M394_SEQUENCE;
  readonly pass: typeof M394_PASS;
  readonly substrate: "CPU_LIVE";
  readonly predictionMode: "SIMULATION_ONLY";
  readonly valueFormula: typeof VALUE_FORMULA;
  readonly sources: Readonly<{
    m254SuiteManifestSha256: string;
    m374CouplingManifestSha256: string;
    m375RankerManifestSha256: string;
    m376VerifierManifestSha256: string;
  }>;
  readonly executionTrace: readonly string[];
  readonly calibration: Readonly<{
    calibrationProbeCount: number;
    calibrationProbeIds: readonly string[];
    candidateIdsInCalibration: readonly string[];
    calibrationDigestSha256: string;
    linearLambda: number;
    nonlinearLambda: number;
    linearCoefficients: readonly number[];
    nonlinearCoefficients: readonly number[];
    coefficientsSha256: string;
  }>;
  readonly candidateCount: number;
  readonly predictions: readonly PredictedCandidate[];
  readonly predictedRankings: Readonly<{ linear: readonly string[]; nonlinear: readonly string[] }>;
  readonly preExecutionSealSha256: string;
  readonly liveResults: readonly LiveCandidateResult[];
  readonly liveRanking: readonly string[];
  readonly postExecutionAudit: Readonly<{
    allCandidatesExactnessVerified: boolean;
    linearPredictionRmse: number;
    nonlinearPredictionRmse: number;
    nonlinearPredictionCloserThanLinear: boolean;
    sealRecomputedFromSealedFieldsOnly: true;
    liveResultsExcludedFromPreExecutionSeal: true;
  }>;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: readonly Readonly<{ phase: string; classId: BenchmarkClassId; probeId: string; includedInDigest: false; executionMs: number }>[];
  readonly virtualSiliconEvidence: Readonly<{ mode: "SIMULATION_ONLY"; evidenceOnly: true; canOverrideCpuGate: false }>;
  readonly commercialPosture: Readonly<{ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN"; claimedAchievedSavings: false; acquisitionGate: "LOCKED (0 of 5)" }>;
  readonly hardwarePosture: Readonly<{
    gpuAvailability: "NOT_AVAILABLE";
    hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
    interconnectExecution: "IN_PROCESS_CPU_EMULATION";
    fabricatedHardwareNumbers: false;
    claimedParityOrSpeedupOverBlackwell: false;
  }>;
  readonly honestyFooter: string;
  readonly m394PredictorManifestSha256: string;
}

export const M394_SCHEMA_VERSION = "m394-pre-execution-benchmark-predictor-v1" as const;
export const M394_CONTRACT = "aethel.nonlinear-foundry.pre-execution-benchmark-predictor/1" as const;
export const M394_MILESTONE = "M394" as const;
export const M394_SEQUENCE = "M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine" as const;
export const M394_PASS = "PASS_2_LINEAR_GAP_PREDICTION_WORKSPACE_A_WORKBENCH_B" as const;

interface CandidateDescriptor {
  readonly candidateId: string;
  readonly classId: BenchmarkClassId;
  readonly probeId: string;
  readonly control: number;
  readonly state: StateVector;
  readonly surfaceCoordinate: number;
  readonly baselineUnits: number;
  readonly verificationOverheadRatio: number;
}

function candidateDescriptors(m254: Map<BenchmarkClassId, BenchmarkClassResult>): CandidateDescriptor[] {
  const out: CandidateDescriptor[] = [];
  const push = (classId: BenchmarkClassId, probeId: string, control: number, policy: number, surface: number): void => {
    const ref = m254.get(classId);
    if (ref === undefined) throw new EstimatorValidationError("missing M254 class " + classId);
    const st = intrinsicOf(ref);
    out.push({
      candidateId: classId + ":" + probeId,
      classId,
      probeId,
      control,
      state: Object.freeze([...st, clip01(policy).p]) as StateVector,
      surfaceCoordinate: round12(surface),
      baselineUnits: ref.deterministicBenchmarkUnits.baselineUnits,
      verificationOverheadRatio: ref.fingerprint11D.values.verificationOverheadRatio,
    });
  };
  for (const tile of MATRIX_HELD_OUT_TILES) push("matrix-mult", "tiled-i-k-j-tile-" + String(tile), tile, (tile - 1) / 31, tile / 32);
  for (const f of MEMORY_HELD_OUT_FRACTIONS) push("memory-hierarchy", "mixed-blocked-fraction-" + String(f), f, f, f);
  for (const ch of INTERCONNECT_HELD_OUT_CHUNKS) push("interconnect-network", "ring-chunks-" + String(ch), ch, ch / 8, ch / 8);
  for (const seg of LLM_HELD_OUT_SEGMENTS) push("llm-inference-runtime", "segmented-kv-reuse-" + String(seg), seg, seg / 96, seg / 96);
  return out;
}

/** Predicted Value: useful = baseline units (assumed reproduced), cost = predicted units; cost partitioned conservatively only for reporting. */
function predictedValue(baselineUnits: number, predictedUnits: number): number {
  return baselineUnits / predictedUnits;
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

export function preExecutionSealBody(m: {
  sources: unknown;
  calibration: unknown;
  predictions: unknown;
  predictedRankings: unknown;
}): unknown {
  return {
    contract: M394_CONTRACT,
    sources: m.sources,
    calibration: m.calibration,
    predictions: m.predictions,
    predictedRankings: m.predictedRankings,
  };
}

export function runM394PreExecutionPredictor(): M394PredictorManifest {
  const trace: string[] = [];
  const suite = runBlackwellReferenceSuite();
  const m374 = runM374CouplingEstimator();
  const m375 = runM375CounterfactualRanker();
  const m376 = runM376ResidualVerifier();
  const m254 = new Map<BenchmarkClassId, BenchmarkClassResult>();
  for (const id of BENCHMARK_CLASS_IDS) {
    const c = suite.classes.find((x) => x.classId === id);
    if (c === undefined || c.substrate !== "CPU_LIVE") throw new EstimatorValidationError("M254 class missing or not CPU_LIVE: " + id);
    m254.set(id, c);
  }
  const telemetry: { phase: string; classId: BenchmarkClassId; probeId: string; includedInDigest: false; executionMs: number }[] = [];

  // Step 1: calibration on CPU_LIVE (endpoints + declared TRAIN interior probes only)
  const calibrationExec = [runMatrixProbes("CALIBRATION"), runMemoryProbes("CALIBRATION"), runInterconnectProbes("CALIBRATION"), runLlmProbes("CALIBRATION")];
  trace.push("1_CALIBRATION_CPU_LIVE");
  const rows: ModelRow[] = [];
  const calibrationIds: string[] = [];
  const calibrationDigestRows: unknown[] = [];
  for (const ex of calibrationExec) {
    const ref = m254.get(ex.classId);
    if (ref === undefined) throw new EstimatorValidationError("missing M254 reference");
    const st = intrinsicOf(ref);
    for (const p of ex.probes) {
      if (p.spec.split === "HELD_OUT") throw new EstimatorValidationError("held-out candidate executed during calibration");
      const exact = p.outputSha256 === ex.baselineOutputSha256 && (ex.comparison === "BIT_EXACT_SHA256" ? p.maxAbsDifference === 0 : p.maxAbsDifference <= ex.tolerance);
      if (!exact) throw new EstimatorValidationError("calibration probe not exact: " + p.spec.probeId);
      rows.push({ state: Object.freeze([...st, p.spec.policyCoordinate]) as StateVector, surface: p.spec.surfaceCoordinate, y: p.deterministicUnits / ex.baselineUnits });
      calibrationIds.push(ex.classId + ":" + p.spec.probeId);
      calibrationDigestRows.push({ id: ex.classId + ":" + p.spec.probeId, units: p.deterministicUnits, outputSha256: p.outputSha256 });
      telemetry.push({ phase: "CALIBRATION", classId: ex.classId, probeId: p.spec.probeId, includedInDigest: false, executionMs: p.executionMs });
    }
  }
  const lin = crossValidatedRidge(rows, (r) => linearFeatures(r.state), false);
  const nl = crossValidatedRidge(rows, (r) => nonlinearSurfaceFeatures(r.state, r.surface), true);

  // Step 2: predict candidates before executing them
  const descriptors = candidateDescriptors(m254);
  trace.push("2_PREDICT_CANDIDATES_BEFORE_EXECUTION");
  interface PredDraft {
    d: CandidateDescriptor;
    linRatio: number;
    nlRatio: number;
    linFloored: boolean;
    nlFloored: boolean;
    linUnits: number;
    nlUnits: number;
    linValue: number;
    nlValue: number;
  }
  const drafts: PredDraft[] = descriptors.map((d) => {
    const linRaw = dot(lin.coefficients, linearFeatures(d.state));
    const nlRaw = Math.exp(dot(nl.coefficients, nonlinearSurfaceFeatures(d.state, d.surfaceCoordinate)));
    const linFloored = !(linRaw > PREDICTION_FLOOR);
    const nlFloored = !(nlRaw > PREDICTION_FLOOR);
    const linRatio = linFloored ? PREDICTION_FLOOR : linRaw;
    const nlRatio = nlFloored ? PREDICTION_FLOOR : nlRaw;
    const linUnits = linRatio * d.baselineUnits;
    const nlUnits = nlRatio * d.baselineUnits;
    return { d, linRatio, nlRatio, linFloored, nlFloored, linUnits, nlUnits, linValue: predictedValue(d.baselineUnits, linUnits), nlValue: predictedValue(d.baselineUnits, nlUnits) };
  });
  const linRanks = competitionRanks(drafts.map((x) => ({ id: x.d.candidateId, score: x.linValue })));
  const nlRanks = competitionRanks(drafts.map((x) => ({ id: x.d.candidateId, score: x.nlValue })));
  const predictions: PredictedCandidate[] = drafts.map((x) =>
    Object.freeze({
      candidateId: x.d.candidateId,
      classId: x.d.classId,
      probeId: x.d.probeId,
      control: x.d.control,
      state: x.d.state,
      surfaceCoordinate: x.d.surfaceCoordinate,
      blackEnergySurface: round12(blackEnergySurface(x.d.surfaceCoordinate)),
      deterministicBaselineUnits: x.d.baselineUnits,
      linearPredictedCostRatio: round12(x.linRatio),
      nonlinearPredictedCostRatio: round12(x.nlRatio),
      linearPredictionFloored: x.linFloored,
      nonlinearPredictionFloored: x.nlFloored,
      linearPredictedUnits: round12(x.linUnits),
      nonlinearPredictedUnits: round12(x.nlUnits),
      linearPredictedValue: round12(x.linValue),
      nonlinearPredictedValue: round12(x.nlValue),
      linearPredictedRank: linRanks.get(x.d.candidateId) ?? 0,
      nonlinearPredictedRank: nlRanks.get(x.d.candidateId) ?? 0,
      assumedExactnessBeforeExecution: true as const,
      verifiedUsefulComputationCreditedBeforeExecution: 0 as const,
    }),
  );
  const predictedRankings = Object.freeze({
    linear: Object.freeze(rankIds(drafts.map((x) => ({ id: x.d.candidateId, score: x.linValue })))),
    nonlinear: Object.freeze(rankIds(drafts.map((x) => ({ id: x.d.candidateId, score: x.nlValue })))),
  });
  void OVERHEAD_FLOOR;

  // Step 3: seal
  const sources = Object.freeze({
    m254SuiteManifestSha256: suite.suiteManifestSha256,
    m374CouplingManifestSha256: m374.m374CouplingManifestSha256,
    m375RankerManifestSha256: m375.m375RankerManifestSha256,
    m376VerifierManifestSha256: m376.m376VerifierManifestSha256,
  });
  const linearCoefficients = lin.coefficients.map(round12);
  const nonlinearCoefficients = nl.coefficients.map(round12);
  const candidateIdSet = new Set(descriptors.map((d) => d.candidateId));
  const calibration = Object.freeze({
    calibrationProbeCount: rows.length,
    calibrationProbeIds: Object.freeze(calibrationIds),
    candidateIdsInCalibration: Object.freeze(calibrationIds.filter((id) => candidateIdSet.has(id))),
    calibrationDigestSha256: sha256Json(calibrationDigestRows),
    linearLambda: lin.lambda,
    nonlinearLambda: nl.lambda,
    linearCoefficients: Object.freeze(linearCoefficients),
    nonlinearCoefficients: Object.freeze(nonlinearCoefficients),
    coefficientsSha256: sha256Json({ linearCoefficients, nonlinearCoefficients }),
  });
  const preExecutionSealSha256 = sha256Json(preExecutionSealBody({ sources, calibration, predictions, predictedRankings }));
  trace.push("3_SEAL_PRE_EXECUTION_PREDICTIONS");

  // Step 4: execute candidates on CPU_LIVE after the seal exists
  const candidateExec = [runMatrixProbes("CANDIDATES"), runMemoryProbes("CANDIDATES"), runInterconnectProbes("CANDIDATES"), runLlmProbes("CANDIDATES")];
  trace.push("4_EXECUTE_CANDIDATES_CPU_LIVE");
  interface LiveDraft {
    candidateId: string;
    units: number;
    ratio: number;
    outputSha256: string;
    baselineOutputSha256: string;
    exact: boolean;
    value: number;
  }
  const liveDrafts: LiveDraft[] = [];
  for (const ex of candidateExec) {
    for (const p of ex.probes) {
      if (p.spec.split !== "HELD_OUT") continue; // class baseline reference run, used only for the exactness digest
      const exact = p.outputSha256 === ex.baselineOutputSha256 && (ex.comparison === "BIT_EXACT_SHA256" ? p.maxAbsDifference === 0 : p.maxAbsDifference <= ex.tolerance);
      liveDrafts.push({
        candidateId: ex.classId + ":" + p.spec.probeId,
        units: p.deterministicUnits,
        ratio: p.deterministicUnits / ex.baselineUnits,
        outputSha256: p.outputSha256,
        baselineOutputSha256: ex.baselineOutputSha256,
        exact,
        value: (exact ? ex.baselineUnits : 0) / p.deterministicUnits,
      });
      telemetry.push({ phase: "CANDIDATE_EXECUTION", classId: ex.classId, probeId: p.spec.probeId, includedInDigest: false, executionMs: p.executionMs });
    }
  }
  if (liveDrafts.length !== descriptors.length) throw new EstimatorValidationError("candidate execution count mismatch");
  const liveRanks = competitionRanks(liveDrafts.map((x) => ({ id: x.candidateId, score: x.value })));
  const predById = new Map(predictions.map((p) => [p.candidateId, p]));
  const liveResults: LiveCandidateResult[] = liveDrafts.map((x) => {
    const p = predById.get(x.candidateId);
    if (p === undefined) throw new EstimatorValidationError("executed candidate was not predicted: " + x.candidateId);
    const body = {
      candidateId: x.candidateId,
      substrate: "CPU_LIVE" as const,
      deterministicUnits: x.units,
      liveCostRatio: round12(x.ratio),
      outputSha256: x.outputSha256,
      baselineOutputSha256: x.baselineOutputSha256,
      exactnessVerified: x.exact,
      verifiedUsefulComputationCredited: x.exact,
      liveValue: round12(x.value),
      liveRank: liveRanks.get(x.candidateId) ?? 0,
      linearAbsError: round12(Math.abs(x.ratio - p.linearPredictedCostRatio)),
      nonlinearAbsError: round12(Math.abs(x.ratio - p.nonlinearPredictedCostRatio)),
    };
    return Object.freeze({ ...body, recordSha256: sha256Json(body) });
  });
  const linRmse = rmse(liveResults.map((r) => r.liveCostRatio - (predById.get(r.candidateId)?.linearPredictedCostRatio ?? 0)));
  const nlRmse = rmse(liveResults.map((r) => r.liveCostRatio - (predById.get(r.candidateId)?.nonlinearPredictedCostRatio ?? 0)));

  const body = {
    schemaVersion: M394_SCHEMA_VERSION,
    contract: M394_CONTRACT,
    milestone: M394_MILESTONE,
    sequence: M394_SEQUENCE,
    pass: M394_PASS,
    substrate: "CPU_LIVE" as const,
    predictionMode: "SIMULATION_ONLY" as const,
    valueFormula: VALUE_FORMULA,
    sources,
    executionTrace: Object.freeze(trace),
    calibration,
    candidateCount: predictions.length,
    predictions: Object.freeze(predictions),
    predictedRankings,
    preExecutionSealSha256,
    liveResults: Object.freeze(liveResults),
    liveRanking: Object.freeze(rankIds(liveDrafts.map((x) => ({ id: x.candidateId, score: x.value })))),
    postExecutionAudit: Object.freeze({
      allCandidatesExactnessVerified: liveResults.every((r) => r.exactnessVerified),
      linearPredictionRmse: round12(linRmse),
      nonlinearPredictionRmse: round12(nlRmse),
      nonlinearPredictionCloserThanLinear: nlRmse < linRmse,
      sealRecomputedFromSealedFieldsOnly: true as const,
      liveResultsExcludedFromPreExecutionSeal: true as const,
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
    m394PredictorManifestSha256: sha256Json(body),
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

export function verifyM394PredictorManifest(candidate: unknown): ManifestVerification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.schemaVersion !== M394_SCHEMA_VERSION) reasons.push("schemaVersion mismatch");
  if (m.contract !== M394_CONTRACT) reasons.push("contract mismatch");
  if (m.milestone !== M394_MILESTONE) reasons.push("milestone mismatch");
  if (m.substrate !== "CPU_LIVE") reasons.push("substrate must be CPU_LIVE");
  if (m.predictionMode !== "SIMULATION_ONLY") reasons.push("predictionMode must be SIMULATION_ONLY");
  if (m.honestyFooter !== HONESTY_FOOTER) reasons.push("honesty footer mismatch");
  const vs = m.virtualSiliconEvidence;
  if (!isRecord(vs) || vs.mode !== "SIMULATION_ONLY" || vs.evidenceOnly !== true || vs.canOverrideCpuGate !== false) reasons.push("virtual silicon evidence boundary violated");
  const cp = m.commercialPosture;
  if (!isRecord(cp) || cp.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || cp.claimedAchievedSavings !== false || cp.acquisitionGate !== "LOCKED (0 of 5)") reasons.push("commercial posture violated");
  const hp = m.hardwarePosture;
  if (!isRecord(hp) || hp.fabricatedHardwareNumbers !== false || hp.claimedParityOrSpeedupOverBlackwell !== false || hp.hardwareMeasurementStatus !== "NOT_MEASURED_ON_GPU") reasons.push("hardware posture violated");
  const trace = m.executionTrace;
  const expectedTrace = ["1_CALIBRATION_CPU_LIVE", "2_PREDICT_CANDIDATES_BEFORE_EXECUTION", "3_SEAL_PRE_EXECUTION_PREDICTIONS", "4_EXECUTE_CANDIDATES_CPU_LIVE"];
  if (!Array.isArray(trace) || stableStringify(trace) !== stableStringify(expectedTrace)) reasons.push("execution trace does not seal predictions before execution");

  const cal = m.calibration;
  if (!isRecord(cal)) reasons.push("calibration missing");
  else {
    if (!Array.isArray(cal.candidateIdsInCalibration) || cal.candidateIdsInCalibration.length !== 0) reasons.push("candidate leaked into calibration");
    if (!Array.isArray(cal.linearCoefficients) || !Array.isArray(cal.nonlinearCoefficients) || sha256Json({ linearCoefficients: cal.linearCoefficients, nonlinearCoefficients: cal.nonlinearCoefficients }) !== cal.coefficientsSha256) reasons.push("coefficient seal mismatch");
  }

  const preds = m.predictions;
  const rankings = m.predictedRankings;
  if (!Array.isArray(preds) || preds.length !== m.candidateCount || preds.length === 0) reasons.push("prediction count mismatch");
  else {
    for (const p of preds) {
      if (!isRecord(p)) {
        reasons.push("prediction is not an object");
        continue;
      }
      if (p.verifiedUsefulComputationCreditedBeforeExecution !== 0) reasons.push("verified credit granted before execution " + String(p.candidateId));
      const base = Number(p.deterministicBaselineUnits);
      if (Math.abs(Number(p.nonlinearPredictedUnits) - Number(p.nonlinearPredictedCostRatio) * base) > 1e-3 * Math.max(1, base)) reasons.push("nonlinear predicted units inconsistent " + String(p.candidateId));
      if (Math.abs(Number(p.linearPredictedUnits) - Number(p.linearPredictedCostRatio) * base) > 1e-3 * Math.max(1, base)) reasons.push("linear predicted units inconsistent " + String(p.candidateId));
      if (Math.abs(Number(p.nonlinearPredictedValue) - base / Number(p.nonlinearPredictedUnits)) > 1e-6 * Math.max(1, base / Number(p.nonlinearPredictedUnits))) reasons.push("nonlinear predicted value inconsistent " + String(p.candidateId));
      if ("liveCostRatio" in p || "outputSha256" in p) reasons.push("live result inside prediction " + String(p.candidateId));
    }
    if (!isRecord(rankings) || !Array.isArray(rankings.linear) || !Array.isArray(rankings.nonlinear)) reasons.push("predicted rankings missing");
    else {
      const ids = new Set(preds.map((p) => (isRecord(p) ? String(p.candidateId) : "")));
      for (const key of ["linear", "nonlinear"]) {
        const r = rankings[key] as unknown[];
        if (r.length !== ids.size || new Set(r.map(String)).size !== ids.size || !r.every((x) => ids.has(String(x)))) reasons.push("predicted ranking " + key + " is not a permutation of candidates");
      }
      const byNl = rankIds(preds.filter(isRecord).map((p) => ({ id: String(p.candidateId), score: Number(p.nonlinearPredictedValue) })));
      const byLin = rankIds(preds.filter(isRecord).map((p) => ({ id: String(p.candidateId), score: Number(p.linearPredictedValue) })));
      if (stableStringify(byNl) !== stableStringify(rankings.nonlinear)) reasons.push("nonlinear predicted ranking inconsistent with predicted values");
      if (stableStringify(byLin) !== stableStringify(rankings.linear)) reasons.push("linear predicted ranking inconsistent with predicted values");
    }
  }
  const seal = m.preExecutionSealSha256;
  const recomputed = sha256Json(preExecutionSealBody({ sources: m.sources, calibration: m.calibration, predictions: m.predictions, predictedRankings: m.predictedRankings }));
  if (typeof seal !== "string" || !SHA256_RE.test(seal) || seal !== recomputed) reasons.push("pre-execution seal mismatch");

  const live = m.liveResults;
  if (!Array.isArray(live) || live.length !== m.candidateCount) reasons.push("live result count mismatch");
  else {
    const predIds = new Set(Array.isArray(preds) ? preds.filter(isRecord).map((p) => String(p.candidateId)) : []);
    for (const r of live) {
      if (!isRecord(r)) {
        reasons.push("live result is not an object");
        continue;
      }
      const { recordSha256, ...rest } = r;
      if (typeof recordSha256 !== "string" || sha256Json(rest) !== recordSha256) reasons.push("live record seal mismatch " + String(r.candidateId));
      if (r.substrate !== "CPU_LIVE") reasons.push("live result substrate must be CPU_LIVE");
      if (!predIds.has(String(r.candidateId))) reasons.push("live result without sealed prediction " + String(r.candidateId));
      const exact = r.outputSha256 === r.baselineOutputSha256;
      if (r.exactnessVerified !== exact) reasons.push("exactness flag inconsistent " + String(r.candidateId));
      if (r.verifiedUsefulComputationCredited === true && r.exactnessVerified !== true) reasons.push("unverified candidate credited");
      if ("executionMs" in r) reasons.push("wall-clock telemetry inside live record");
    }
    const audit = m.postExecutionAudit;
    if (!isRecord(audit)) reasons.push("post-execution audit missing");
    else if (audit.allCandidatesExactnessVerified !== live.every((r) => isRecord(r) && r.exactnessVerified === true)) reasons.push("post-execution exactness summary inconsistent");
  }
  const mseal = m.m394PredictorManifestSha256;
  const body: Record<string, unknown> = { ...m };
  delete body.m394PredictorManifestSha256;
  delete body.excludedWallClockTelemetry;
  if (typeof mseal !== "string" || !SHA256_RE.test(mseal) || sha256Json(body) !== mseal) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}

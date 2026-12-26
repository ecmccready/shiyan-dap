/**
 * M393 - Interior-Calibrated Nonlinear + Black Energy Surface Estimator
 * (Pass 2, PR 1 of 5, M388-M407 Multiscale Nonlinear Foundry Dynamics &
 * Virtual Material Engine).
 *
 * Directly addresses the honest M376 finding: when the nonlinear K(X) model is
 * calibrated only on the 8 live M254 boundary endpoints, its uncalibrated
 * interior RMSE (0.3866) did not beat the linear model (0.3769), recorded as
 * nonlinearReducesInteriorRmse: false.
 *
 * M393 runs real CPU_LIVE interior control probes across the four M254
 * Blackwell-Reference classes, using the same deterministic inputs (mulberry32
 * seeds), kernels and deterministic model-unit formulas as M254 / M376, plus
 * interior controls that M376 did not execute:
 *
 *   matrix-mult           cache-tiled i-k-j, tile in {4,6,8,12,16,20,24,32,40,48,64,96}
 *   memory-hierarchy      mixed traversal: blocked prefix fraction f of the buffer,
 *                         strided suffix (f in {0.125,0.25,0.375,0.5,0.625,0.75,0.875});
 *                         model units interpolate the M254 strided / blocked formulas
 *   interconnect-network  ring-chunk all-reduce, chunks in {2,3,4,6,8,12,16,24}
 *                         (in-process CPU emulation)
 *   llm-inference-runtime segmented KV-reuse decode, segment in {2,3,4,6,8,12,16,24,32,48,64}
 *
 * Every probe output is compared with the class baseline output by SHA-256 and
 * the M254 baseline / structured endpoints are anchored to the live M254 suite.
 *
 * Split (declared before fitting, by control value, identical rule per class):
 *   ENDPOINT  M254 baseline + structured (training)
 *   TRAIN     interior probes used for fitting and 5-fold cross-validation
 *   HELD_OUT  interior probes never used for fitting or lambda selection
 *
 * Models compared on the strictly held-out interior split:
 *   L0  linear on X = [C, M, B, L, P], trained on the 8 endpoints (M376 regime)
 *   N0  nonlinear y_lin + K(X), trained on the 8 endpoints (M376 regime)
 *   L1  linear on X, trained on the training split (fair same-data comparator)
 *   L2  linear on X plus bounded black-energy surface coordinate, training split
 *   N1  nonlinear + black-energy surface model, training split
 *
 * Black energy (virtual material, endogenous resource, no external ceiling):
 * the surface coordinate s is the schedule control normalized by the M254
 * structured control (tile/32, blocked fraction, chunks/8, segment/96) and is
 * known before execution. The black-energy surface measurement is the bounded
 * endogenous quantity E_s = s / (1 + s) in [0, 1); no hardware ceiling or
 * silicon requirement enters the model. N1 is a joint ridge regression in the
 * log cost-ratio domain over linear X terms, quadratic/bilinear K(X) coupling
 * terms and black-energy surface terms (E_s, E_s^2, E_s * X_i), with the ridge
 * lambda selected by 5-fold cross-validation on the training split only.
 *
 * The held-out RMSE of every model is reported exactly as measured, whether or
 * not the nonlinear model beats linear. Host wall-clock timings are recorded
 * only as excluded telemetry, outside every SHA-256 digest.
 *
 * Honesty: Blackwell is a structural workload-class reference only. Nothing is
 * measured on a GPU. CPU_LIVE is the sole live substrate; predictions are
 * SIMULATION_ONLY and canOverrideCpuGate is false.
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

function runMatrixProbes(): ClassProbeExecution {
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
  for (const { tile, split } of tiles) {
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

function runMemoryProbes(): ClassProbeExecution {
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
  for (const { f, split } of fracs) {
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

function runInterconnectProbes(): ClassProbeExecution {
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
  for (const { chunks, split } of chunksList) {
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

function runLlmProbes(): ClassProbeExecution {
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
  for (const { seg, split } of segs) {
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

export type ModelId = "L0_ENDPOINT_LINEAR" | "N0_ENDPOINT_NONLINEAR" | "L1_TRAIN_SPLIT_LINEAR" | "L2_TRAIN_SPLIT_LINEAR_SURFACE" | "N1_INTERIOR_NONLINEAR_BLACK_ENERGY";
export const MODEL_IDS: readonly ModelId[] = Object.freeze([
  "L0_ENDPOINT_LINEAR",
  "N0_ENDPOINT_NONLINEAR",
  "L1_TRAIN_SPLIT_LINEAR",
  "L2_TRAIN_SPLIT_LINEAR_SURFACE",
  "N1_INTERIOR_NONLINEAR_BLACK_ENERGY",
] as const);

export interface ProbeRecord {
  readonly classId: BenchmarkClassId;
  readonly probeId: string;
  readonly role: ProbeRole;
  readonly split: ProbeSplit;
  readonly substrate: "CPU_LIVE";
  readonly control: number;
  readonly state: StateVector;
  readonly policyClipped: boolean;
  readonly surfaceCoordinate: number;
  readonly blackEnergySurface: number;
  readonly deterministicUnits: number;
  readonly deterministicBaselineUnits: number;
  readonly liveCostRatio: number;
  readonly outputSha256: string;
  readonly baselineOutputSha256: string;
  readonly comparison: ClassProbeExecution["comparison"];
  readonly maxAbsDifference: number;
  readonly exactnessVerified: boolean;
  readonly m254AnchorMatched: boolean | null;
  readonly predictions: Readonly<Record<ModelId, number>>;
  readonly recordSha256: string;
}

export interface ModelSummary {
  readonly modelId: ModelId;
  readonly description: string;
  readonly trainedOn: "M254_ENDPOINTS_ONLY" | "TRAINING_SPLIT_ENDPOINTS_PLUS_INTERIOR";
  readonly trainingRowCount: number;
  readonly ridgeLambda: number | null;
  readonly cvSelectedLambda: boolean;
  readonly coefficients: readonly number[];
  readonly coefficientsSha256: string;
  readonly heldOutRmse: number;
  readonly trainingRmse: number;
  readonly heldOutRmseByClass: Readonly<Record<string, number>>;
}

export interface M393EstimatorManifest {
  readonly schemaVersion: typeof M393_SCHEMA_VERSION;
  readonly contract: typeof M393_CONTRACT;
  readonly milestone: typeof M393_MILESTONE;
  readonly sequence: typeof M393_SEQUENCE;
  readonly pass: typeof M393_PASS;
  readonly substrate: "CPU_LIVE";
  readonly predictionMode: "SIMULATION_ONLY";
  readonly sources: Readonly<{
    m254SuiteManifestSha256: string;
    m374CouplingManifestSha256: string;
    m375RankerManifestSha256: string;
    m376VerifierManifestSha256: string;
    m376InteriorLinearRmse: number;
    m376InteriorNonlinearRmse: number;
    m376NonlinearReducesInteriorRmse: boolean;
  }>;
  readonly splitRule: string;
  readonly probeCount: number;
  readonly endpointCount: number;
  readonly trainingInteriorCount: number;
  readonly heldOutInteriorCount: number;
  readonly probes: readonly ProbeRecord[];
  readonly models: readonly ModelSummary[];
  readonly blackEnergyModel: Readonly<{
    virtualMaterialModel: true;
    endogenousResource: true;
    noExternalCeilingAssumed: true;
    physicalSiliconRequired: false;
    surfaceMeasurement: "E_s = s / (1 + s)";
    targetDomain: "LOG_COST_RATIO";
  }>;
  readonly heldOut: Readonly<{
    heldOutUsedInFitting: false;
    heldOutUsedInLambdaSelection: false;
    linearComparatorModelId: "L1_TRAIN_SPLIT_LINEAR";
    candidateModelId: "N1_INTERIOR_NONLINEAR_BLACK_ENERGY";
    heldOutLinearRmse: number;
    heldOutNonlinearRmse: number;
    heldOutEndpointLinearRmse: number;
    heldOutEndpointNonlinearRmse: number;
    nonlinearReducesHeldOutInteriorRmse: boolean;
    nonlinearReducesHeldOutInteriorRmseVsEndpointLinear: boolean;
    relativeHeldOutRmseReductionVsLinear: number;
    verdict: "NONLINEAR_BEATS_LINEAR_ON_HELD_OUT_INTERIOR" | "NONLINEAR_DOES_NOT_BEAT_LINEAR_ON_HELD_OUT_INTERIOR";
  }>;
  readonly allExactnessVerified: boolean;
  readonly allM254AnchorsMatched: boolean;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: readonly Readonly<{ classId: BenchmarkClassId; probeId: string; includedInDigest: false; executionMs: number }>[];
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
  readonly m393EstimatorManifestSha256: string;
}

export const SPLIT_RULE =
  "Per class, interior controls alternate between TRAIN and HELD_OUT by declared control lists; M254 baseline and structured endpoints are always training rows; held-out rows are never used for fitting or lambda selection." as const;

export function runM393InteriorEstimator(): M393EstimatorManifest {
  const suite = runBlackwellReferenceSuite();
  const m374 = runM374CouplingEstimator();
  const m375 = runM375CounterfactualRanker();
  const m376 = runM376ResidualVerifier();
  const m254 = new Map<BenchmarkClassId, BenchmarkClassResult>();
  const intrinsic = new Map<BenchmarkClassId, readonly [number, number, number, number]>();
  for (const id of BENCHMARK_CLASS_IDS) {
    const c = suite.classes.find((x) => x.classId === id);
    if (c === undefined || c.substrate !== "CPU_LIVE") throw new EstimatorValidationError("M254 class missing or not CPU_LIVE: " + id);
    m254.set(id, c);
    intrinsic.set(id, intrinsicOf(c));
  }

  const executions = [runMatrixProbes(), runMemoryProbes(), runInterconnectProbes(), runLlmProbes()];
  interface Draft {
    ex: ClassProbeExecution;
    p: ProbeExecution;
    state: StateVector;
    y: number;
    exact: boolean;
    anchor: boolean | null;
  }
  const drafts: Draft[] = [];
  const telemetry: { classId: BenchmarkClassId; probeId: string; includedInDigest: false; executionMs: number }[] = [];
  for (const ex of executions) {
    const ref = m254.get(ex.classId);
    const st = intrinsic.get(ex.classId);
    if (ref === undefined || st === undefined) throw new EstimatorValidationError("missing M254 reference for " + ex.classId);
    for (const p of ex.probes) {
      const exact =
        p.outputSha256 === ex.baselineOutputSha256 &&
        (ex.comparison === "BIT_EXACT_SHA256" ? p.maxAbsDifference === 0 : p.maxAbsDifference <= ex.tolerance);
      let anchor: boolean | null = null;
      if (p.spec.role === "BASELINE") {
        anchor = p.outputSha256 === ref.exactness.referenceOutputSha256 && p.deterministicUnits === ref.deterministicBenchmarkUnits.baselineUnits;
      } else if (p.spec.role === "M254_STRUCTURED") {
        anchor = p.outputSha256 === ref.exactness.structuredOutputSha256 && p.deterministicUnits === ref.deterministicBenchmarkUnits.structuredUnits;
      }
      drafts.push({
        ex,
        p,
        state: Object.freeze([...st, p.spec.policyCoordinate]) as StateVector,
        y: p.deterministicUnits / ex.baselineUnits,
        exact,
        anchor,
      });
      telemetry.push({ classId: ex.classId, probeId: p.spec.probeId, includedInDigest: false, executionMs: p.executionMs });
    }
  }

  const rowOf = (d: Draft): ModelRow => ({ state: d.state, surface: d.p.spec.surfaceCoordinate, y: d.y });
  const endpointRows = drafts.filter((d) => d.p.spec.split === "ENDPOINT").map(rowOf);
  const trainRows = drafts.filter((d) => d.p.spec.split !== "HELD_OUT").map(rowOf);
  const endpointModels = fitEndpointModels(endpointRows);
  const l1 = crossValidatedRidge(trainRows, (r) => linearFeatures(r.state), false);
  const l2 = crossValidatedRidge(trainRows, (r) => linearSurfaceFeatures(r.state, r.surface), false);
  const n1 = crossValidatedRidge(trainRows, (r) => nonlinearSurfaceFeatures(r.state, r.surface), true);

  const predict = (id: ModelId, state: StateVector, s: number): number => {
    switch (id) {
      case "L0_ENDPOINT_LINEAR":
        return dot(endpointModels.linearCoefficients, linearFeatures(state));
      case "N0_ENDPOINT_NONLINEAR":
        return dot(endpointModels.linearCoefficients, linearFeatures(state)) + dot(endpointModels.couplingCoefficients, couplingFeatures(state));
      case "L1_TRAIN_SPLIT_LINEAR":
        return dot(l1.coefficients, linearFeatures(state));
      case "L2_TRAIN_SPLIT_LINEAR_SURFACE":
        return dot(l2.coefficients, linearSurfaceFeatures(state, s));
      case "N1_INTERIOR_NONLINEAR_BLACK_ENERGY":
        return Math.exp(dot(n1.coefficients, nonlinearSurfaceFeatures(state, s)));
    }
  };

  const records: ProbeRecord[] = drafts.map((d) => {
    const preds = {} as Record<ModelId, number>;
    for (const id of MODEL_IDS) preds[id] = round12(predict(id, d.state, d.p.spec.surfaceCoordinate));
    const body = {
      classId: d.ex.classId,
      probeId: d.p.spec.probeId,
      role: d.p.spec.role,
      split: d.p.spec.split,
      substrate: "CPU_LIVE" as const,
      control: d.p.spec.control,
      state: d.state,
      policyClipped: d.p.spec.policyClipped,
      surfaceCoordinate: d.p.spec.surfaceCoordinate,
      blackEnergySurface: round12(blackEnergySurface(d.p.spec.surfaceCoordinate)),
      deterministicUnits: d.p.deterministicUnits,
      deterministicBaselineUnits: d.ex.baselineUnits,
      liveCostRatio: round12(d.y),
      outputSha256: d.p.outputSha256,
      baselineOutputSha256: d.ex.baselineOutputSha256,
      comparison: d.ex.comparison,
      maxAbsDifference: d.p.maxAbsDifference,
      exactnessVerified: d.exact,
      m254AnchorMatched: d.anchor,
      predictions: Object.freeze(preds),
    };
    return Object.freeze({ ...body, recordSha256: sha256Json(body) });
  });

  const held = records.filter((r) => r.split === "HELD_OUT");
  const train = records.filter((r) => r.split !== "HELD_OUT");
  const descriptions: Record<ModelId, string> = {
    L0_ENDPOINT_LINEAR: "Linear on X=[C,M,B,L,P], ridge lambda 0.001, trained on the 8 M254 endpoints (M376 regime)",
    N0_ENDPOINT_NONLINEAR: "Nonlinear y_lin + K(X) quadratic/bilinear coupling, trained on the 8 M254 endpoints (M376 regime)",
    L1_TRAIN_SPLIT_LINEAR: "Linear on X=[C,M,B,L,P], ridge lambda chosen by 5-fold CV on the training split",
    L2_TRAIN_SPLIT_LINEAR_SURFACE: "Linear on X plus bounded black-energy surface E_s, ridge lambda chosen by 5-fold CV on the training split",
    N1_INTERIOR_NONLINEAR_BLACK_ENERGY: "Joint ridge in log cost-ratio domain over linear X, quadratic/bilinear K(X) and black-energy surface terms, lambda chosen by 5-fold CV on the training split",
  };
  const coefficientsOf: Record<ModelId, readonly number[]> = {
    L0_ENDPOINT_LINEAR: endpointModels.linearCoefficients,
    N0_ENDPOINT_NONLINEAR: [...endpointModels.linearCoefficients, ...endpointModels.couplingCoefficients],
    L1_TRAIN_SPLIT_LINEAR: l1.coefficients,
    L2_TRAIN_SPLIT_LINEAR_SURFACE: l2.coefficients,
    N1_INTERIOR_NONLINEAR_BLACK_ENERGY: n1.coefficients,
  };
  const lambdaOf: Record<ModelId, number | null> = {
    L0_ENDPOINT_LINEAR: 0.001,
    N0_ENDPOINT_NONLINEAR: null,
    L1_TRAIN_SPLIT_LINEAR: l1.lambda,
    L2_TRAIN_SPLIT_LINEAR_SURFACE: l2.lambda,
    N1_INTERIOR_NONLINEAR_BLACK_ENERGY: n1.lambda,
  };
  const models: ModelSummary[] = MODEL_IDS.map((id) => {
    const byClass: Record<string, number> = {};
    for (const c of BENCHMARK_CLASS_IDS) {
      const rows = held.filter((r) => r.classId === c);
      byClass[c] = round12(rmse(rows.map((r) => r.liveCostRatio - r.predictions[id])));
    }
    const coefficients = coefficientsOf[id].map(round12);
    const endpointOnly = id === "L0_ENDPOINT_LINEAR" || id === "N0_ENDPOINT_NONLINEAR";
    return Object.freeze({
      modelId: id,
      description: descriptions[id],
      trainedOn: endpointOnly ? ("M254_ENDPOINTS_ONLY" as const) : ("TRAINING_SPLIT_ENDPOINTS_PLUS_INTERIOR" as const),
      trainingRowCount: endpointOnly ? endpointRows.length : trainRows.length,
      ridgeLambda: lambdaOf[id],
      cvSelectedLambda: !endpointOnly,
      coefficients: Object.freeze(coefficients),
      coefficientsSha256: sha256Json(coefficients),
      heldOutRmse: round12(rmse(held.map((r) => r.liveCostRatio - r.predictions[id]))),
      trainingRmse: round12(rmse(train.map((r) => r.liveCostRatio - r.predictions[id]))),
      heldOutRmseByClass: Object.freeze(byClass),
    });
  });
  const summary = (id: ModelId): ModelSummary => {
    const m = models.find((x) => x.modelId === id);
    if (m === undefined) throw new EstimatorValidationError("missing model " + id);
    return m;
  };
  const linHeld = summary("L1_TRAIN_SPLIT_LINEAR").heldOutRmse;
  const nlHeld = summary("N1_INTERIOR_NONLINEAR_BLACK_ENERGY").heldOutRmse;
  const l0Held = summary("L0_ENDPOINT_LINEAR").heldOutRmse;
  const n0Held = summary("N0_ENDPOINT_NONLINEAR").heldOutRmse;
  const beats = nlHeld < linHeld;

  const anchors = records.filter((r) => r.m254AnchorMatched !== null);
  const body = {
    schemaVersion: M393_SCHEMA_VERSION,
    contract: M393_CONTRACT,
    milestone: M393_MILESTONE,
    sequence: M393_SEQUENCE,
    pass: M393_PASS,
    substrate: "CPU_LIVE" as const,
    predictionMode: "SIMULATION_ONLY" as const,
    sources: Object.freeze({
      m254SuiteManifestSha256: suite.suiteManifestSha256,
      m374CouplingManifestSha256: m374.m374CouplingManifestSha256,
      m375RankerManifestSha256: m375.m375RankerManifestSha256,
      m376VerifierManifestSha256: m376.m376VerifierManifestSha256,
      m376InteriorLinearRmse: m376.oracle.interiorLinearRmse,
      m376InteriorNonlinearRmse: m376.oracle.interiorNonlinearRmse,
      m376NonlinearReducesInteriorRmse: m376.oracle.nonlinearReducesInteriorRmse,
    }),
    splitRule: SPLIT_RULE,
    probeCount: records.length,
    endpointCount: records.filter((r) => r.split === "ENDPOINT").length,
    trainingInteriorCount: records.filter((r) => r.split === "TRAIN").length,
    heldOutInteriorCount: held.length,
    probes: Object.freeze(records),
    models: Object.freeze(models),
    blackEnergyModel: Object.freeze({
      virtualMaterialModel: true as const,
      endogenousResource: true as const,
      noExternalCeilingAssumed: true as const,
      physicalSiliconRequired: false as const,
      surfaceMeasurement: "E_s = s / (1 + s)" as const,
      targetDomain: "LOG_COST_RATIO" as const,
    }),
    heldOut: Object.freeze({
      heldOutUsedInFitting: false as const,
      heldOutUsedInLambdaSelection: false as const,
      linearComparatorModelId: "L1_TRAIN_SPLIT_LINEAR" as const,
      candidateModelId: "N1_INTERIOR_NONLINEAR_BLACK_ENERGY" as const,
      heldOutLinearRmse: linHeld,
      heldOutNonlinearRmse: nlHeld,
      heldOutEndpointLinearRmse: l0Held,
      heldOutEndpointNonlinearRmse: n0Held,
      nonlinearReducesHeldOutInteriorRmse: beats,
      nonlinearReducesHeldOutInteriorRmseVsEndpointLinear: nlHeld < l0Held,
      relativeHeldOutRmseReductionVsLinear: round12((linHeld - nlHeld) / linHeld),
      verdict: beats ? ("NONLINEAR_BEATS_LINEAR_ON_HELD_OUT_INTERIOR" as const) : ("NONLINEAR_DOES_NOT_BEAT_LINEAR_ON_HELD_OUT_INTERIOR" as const),
    }),
    allExactnessVerified: records.every((r) => r.exactnessVerified),
    allM254AnchorsMatched: anchors.length === 8 && anchors.every((r) => r.m254AnchorMatched === true),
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
    m393EstimatorManifestSha256: sha256Json(body),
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

export function verifyM393EstimatorManifest(candidate: unknown): ManifestVerification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.schemaVersion !== M393_SCHEMA_VERSION) reasons.push("schemaVersion mismatch");
  if (m.contract !== M393_CONTRACT) reasons.push("contract mismatch");
  if (m.milestone !== M393_MILESTONE) reasons.push("milestone mismatch");
  if (m.substrate !== "CPU_LIVE") reasons.push("substrate must be CPU_LIVE");
  if (m.predictionMode !== "SIMULATION_ONLY") reasons.push("predictionMode must be SIMULATION_ONLY");
  if (m.honestyFooter !== HONESTY_FOOTER) reasons.push("honesty footer mismatch");
  const vs = m.virtualSiliconEvidence;
  if (!isRecord(vs) || vs.mode !== "SIMULATION_ONLY" || vs.evidenceOnly !== true || vs.canOverrideCpuGate !== false) reasons.push("virtual silicon evidence boundary violated");
  const cp = m.commercialPosture;
  if (!isRecord(cp) || cp.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || cp.claimedAchievedSavings !== false || cp.acquisitionGate !== "LOCKED (0 of 5)") reasons.push("commercial posture violated");
  const hp = m.hardwarePosture;
  if (!isRecord(hp) || hp.fabricatedHardwareNumbers !== false || hp.claimedParityOrSpeedupOverBlackwell !== false || hp.hardwareMeasurementStatus !== "NOT_MEASURED_ON_GPU") reasons.push("hardware posture violated");
  const be = m.blackEnergyModel;
  if (!isRecord(be) || be.virtualMaterialModel !== true || be.noExternalCeilingAssumed !== true || be.physicalSiliconRequired !== false) reasons.push("black energy virtual material boundary violated");

  const probes = m.probes;
  if (!Array.isArray(probes) || probes.length !== m.probeCount || probes.length === 0) {
    reasons.push("probe count mismatch");
  } else {
    let heldCount = 0;
    const heldErr: Record<string, number[]> = {};
    for (const id of MODEL_IDS) heldErr[id] = [];
    for (const raw of probes) {
      if (!isRecord(raw)) {
        reasons.push("probe is not an object");
        continue;
      }
      const { recordSha256, ...rest } = raw;
      if (typeof recordSha256 !== "string" || !SHA256_RE.test(recordSha256) || sha256Json(rest) !== recordSha256) reasons.push("probe seal mismatch " + String(raw.probeId));
      if (raw.substrate !== "CPU_LIVE") reasons.push("probe substrate must be CPU_LIVE");
      if ("executionMs" in raw) reasons.push("wall-clock telemetry inside probe record");
      const exact = raw.outputSha256 === raw.baselineOutputSha256;
      if (raw.exactnessVerified !== exact) reasons.push("exactness flag inconsistent " + String(raw.probeId));
      if (raw.m254AnchorMatched === false) reasons.push("M254 anchor mismatch " + String(raw.probeId));
      if (raw.split === "HELD_OUT") {
        heldCount += 1;
        if (raw.role !== "INTERIOR_PROBE") reasons.push("held-out row is not an interior probe " + String(raw.probeId));
      }
      const preds = raw.predictions;
      if (!isRecord(preds) || typeof raw.liveCostRatio !== "number") reasons.push("predictions missing " + String(raw.probeId));
      else if (raw.split === "HELD_OUT") {
        for (const id of MODEL_IDS) {
          const p = preds[id];
          if (typeof p !== "number") reasons.push("prediction missing " + id);
          else heldErr[id].push(raw.liveCostRatio - p);
        }
      }
    }
    if (heldCount !== m.heldOutInteriorCount) reasons.push("held-out count mismatch");
    const models = m.models;
    if (!Array.isArray(models) || models.length !== MODEL_IDS.length) reasons.push("model count mismatch");
    else {
      for (const mm of models) {
        if (!isRecord(mm)) {
          reasons.push("model summary is not an object");
          continue;
        }
        const id = String(mm.modelId);
        const errs = heldErr[id];
        if (errs === undefined || errs.length === 0) {
          reasons.push("unknown model " + id);
          continue;
        }
        if (Math.abs(rmse(errs) - Number(mm.heldOutRmse)) > 1e-9) reasons.push("held-out RMSE inconsistent for " + id);
        if (!Array.isArray(mm.coefficients) || sha256Json(mm.coefficients) !== mm.coefficientsSha256) reasons.push("coefficient seal mismatch for " + id);
      }
      const heldOut = m.heldOut;
      const lin = models.find((x) => isRecord(x) && x.modelId === "L1_TRAIN_SPLIT_LINEAR");
      const nl = models.find((x) => isRecord(x) && x.modelId === "N1_INTERIOR_NONLINEAR_BLACK_ENERGY");
      if (!isRecord(heldOut) || !isRecord(lin) || !isRecord(nl)) reasons.push("held-out summary missing");
      else {
        if (heldOut.heldOutLinearRmse !== lin.heldOutRmse || heldOut.heldOutNonlinearRmse !== nl.heldOutRmse) reasons.push("held-out summary does not match model summaries");
        const beats = Number(nl.heldOutRmse) < Number(lin.heldOutRmse);
        if (heldOut.nonlinearReducesHeldOutInteriorRmse !== beats) reasons.push("held-out verdict flag inconsistent with measured RMSE");
        const verdict = beats ? "NONLINEAR_BEATS_LINEAR_ON_HELD_OUT_INTERIOR" : "NONLINEAR_DOES_NOT_BEAT_LINEAR_ON_HELD_OUT_INTERIOR";
        if (heldOut.verdict !== verdict) reasons.push("held-out verdict inconsistent with measured RMSE");
        if (heldOut.heldOutUsedInFitting !== false || heldOut.heldOutUsedInLambdaSelection !== false) reasons.push("held-out leakage flag");
      }
    }
  }
  if (m.allExactnessVerified !== true) reasons.push("not all probes exactness-verified");
  if (m.allM254AnchorsMatched !== true) reasons.push("M254 anchors not all matched");
  const seal = m.m393EstimatorManifestSha256;
  const body: Record<string, unknown> = { ...m };
  delete body.m393EstimatorManifestSha256;
  delete body.excludedWallClockTelemetry;
  if (typeof seal !== "string" || !SHA256_RE.test(seal) || sha256Json(body) !== seal) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}

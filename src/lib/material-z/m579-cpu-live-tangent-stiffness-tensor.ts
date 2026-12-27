/**
 * M579 - Live CPU_LIVE constitutive surface measurer: 5-term local tangent stiffness / sensitivity
 * tensor (Pass 1, PR 2 of 5, M578-M592 Computational Material Z Constitutive Engine).
 *
 * Treats the live cost surface of each of the four Compute/Silicon classes as a computational
 * constitutive medium (Material Z, a computational abstraction only). At a calibrated operating
 * point each class is executed live on CPU_LIVE at the base point and at +/- one step along each of
 * five control axes (size, stride, chunk, ranks, passes). The local tangent stiffness tensor is the
 * 5 x 5 central-difference Jacobian
 *
 *     K[i][j] = d C_i / d u_j |_{u_0},   i in {Compute, Memory, Network, Coordination, Overhead}.
 *
 * Every live output is checked against an independent oracle implementation with a different loop
 * structure (SHA-256 exact, 4/4 classes). A requested operating point outside the calibrated
 * control bounds is an out-of-distribution (OOD) regime: the measurer abstains and the stiffness
 * claim is NOT_PROMOTED rather than extrapolated.
 *
 * Costs are deterministic instrumented operation counts (not wall clock), so every seal is stable.
 * Honesty: CPU_LIVE sole live substrate; Material Z computational only; no hardware claim.
 */
import {
  FIVE_TERMS,
  MATERIAL_Z_CLASS_IDS,
  MATERIAL_Z_HONESTY,
  MZ_HONESTY_FOOTER,
  MZ_SEQUENCE,
  auditHonesty,
  buildM578Manifest,
  canonicalSha256,
  deepFreeze,
  isRecord,
  round12,
  sha256Float64,
  verifyM578Manifest,
  type FiveTerm,
  type MaterialZClassId,
  type MaterialZHonestyBlock,
} from "./m578-material-z-constitutive-contract";

export const M579_CONTRACT = "aethel.material-z.m579-cpu-live-tangent-stiffness-tensor/1" as const;
export const M579_MILESTONE = "M579" as const;
export const M579_PASS = "PASS_1_CONSTITUTIVE_MATERIAL_Z_CORE" as const;
export const M579_PR_POSITION = "Pass 1, PR 2 of 5" as const;
export const M579_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/material-z/m579-cpu-live-tangent-stiffness-tensor.ts",
  "scripts/check-m579-tangent-stiffness-tensor.ts",
]);

export const M579_STIFFNESS_FORMULA = "K[i][j] = (C_i(u_0 + e_j) - C_i(u_0 - e_j)) / 2" as const;

export const CONTROL_AXES = Object.freeze(["size", "stride", "chunk", "ranks", "passes"] as const);
export type ControlAxis = (typeof CONTROL_AXES)[number];
export type ControlPoint = Readonly<Record<ControlAxis, number>>;

export const CALIBRATED_BOUNDS: Readonly<Record<ControlAxis, readonly [number, number]>> = Object.freeze({
  size: Object.freeze([8, 16] as const),
  stride: Object.freeze([1, 3] as const),
  chunk: Object.freeze([2, 8] as const),
  ranks: Object.freeze([2, 4] as const),
  passes: Object.freeze([1, 3] as const),
});

export const BASE_POINT: ControlPoint = Object.freeze({ size: 12, stride: 2, chunk: 4, ranks: 3, passes: 2 });

export interface FiveTermCounts {
  compute: number;
  memory: number;
  network: number;
  coordination: number;
  overhead: number;
}

export interface LiveRun {
  readonly output: Float64Array;
  readonly cost: Readonly<FiveTermCounts>;
}

function zeroCounts(): FiveTermCounts {
  return { compute: 0, memory: 0, network: 0, coordination: 0, overhead: 0 };
}

/** Deterministic cache-line locality model: 8 Float64 elements per line. */
class LineTracker {
  private readonly last = new Map<string, number>();
  touch(cost: FiveTermCounts, tag: string, index: number): void {
    const line = Math.floor(index / 8);
    const prev = this.last.get(tag);
    cost.memory += prev === line ? 1 : 8;
    this.last.set(tag, line);
  }
}

function lcg(seed: number): () => number {
  let st = seed >>> 0;
  return () => {
    st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
    return st >>> 8;
  };
}

function fill(n: number, seed: number): Float64Array {
  const next = lcg(seed);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = (next() % 17) - 8;
  return out;
}

const CLASS_SEED: Readonly<Record<MaterialZClassId, number>> = Object.freeze({
  "matrix-mult": 0x579a01,
  "memory-hierarchy": 0x579a02,
  "interconnect-network": 0x579a03,
  "llm-inference-runtime": 0x579a04,
});

function stepCost(cost: FiveTermCounts, p: ControlPoint): void {
  // Bookkeeping passes charged as overhead.
  cost.overhead += p.passes * 4;
}

// ---------------------------------------------------------------------------------------------
// Live CPU_LIVE kernels (instrumented five-term cost)
// ---------------------------------------------------------------------------------------------

function runMatrixMult(p: ControlPoint): LiveRun {
  const n = p.size;
  const a = fill(n * n, CLASS_SEED["matrix-mult"]);
  const b = fill(n * n, CLASS_SEED["matrix-mult"] ^ 0x55);
  const c = new Float64Array(n * n);
  const cost = zeroCounts();
  const lt = new LineTracker();
  stepCost(cost, p);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let acc = 0;
      for (let k = 0; k < n; k++) {
        lt.touch(cost, "A", i * n + k);
        lt.touch(cost, "B", k * p.stride * n + j);
        acc += a[i * n + k] * b[k * n + j];
        cost.compute += 2;
      }
      c[i * n + j] = acc;
      lt.touch(cost, "C", i * n + j);
    }
  }
  // Result rows are shipped to ranks in chunks.
  for (let r = 0; r < n; r++) {
    cost.network += n;
    if (r % p.chunk === 0) cost.coordination += p.ranks;
  }
  cost.coordination += p.ranks;
  return { output: c, cost: Object.freeze(cost) };
}

function runMemoryHierarchy(p: ControlPoint): LiveRun {
  const n = p.size;
  const x = fill(n * n, CLASS_SEED["memory-hierarchy"]);
  const out = new Float64Array(n);
  const cost = zeroCounts();
  const lt = new LineTracker();
  stepCost(cost, p);
  for (let pass = 0; pass < p.passes; pass++) {
    for (let j = 0; j < n; j++) {
      let acc = 0;
      for (let i = 0; i < n; i++) {
        lt.touch(cost, "X", i * p.stride * n + j);
        acc += x[i * n + j];
        cost.compute += 1;
      }
      if (pass === p.passes - 1) out[j] = acc;
    }
  }
  for (let j = 0; j < n; j += p.chunk) cost.network += Math.min(p.chunk, n - j);
  cost.coordination += p.ranks;
  return { output: out, cost: Object.freeze(cost) };
}

function runInterconnect(p: ControlPoint): LiveRun {
  const len = p.size * 4;
  const ranks = p.ranks;
  const seg = Math.ceil(len / ranks);
  const bufs: Float64Array[] = [];
  for (let r = 0; r < ranks; r++) bufs.push(fill(len, CLASS_SEED["interconnect-network"] + r));
  const cost = zeroCounts();
  const ltRing = new LineTracker();
  stepCost(cost, p);
  const segRange = (k: number): readonly [number, number] => [Math.min(len, k * seg), Math.min(len, (k + 1) * seg)];
  // Ring reduce-scatter: after ranks - 1 steps, rank r holds the fully reduced segment r.
  for (let step = 0; step < ranks - 1; step++) {
    const snapshot = bufs.map((b) => Float64Array.from(b));
    for (let r = 0; r < ranks; r++) {
      const from = (r - 1 + ranks) % ranks;
      const k = (r - 1 - step + 2 * ranks) % ranks;
      const [lo, hi] = segRange(k);
      for (let start = lo; start < hi; start += p.chunk) {
        const end = Math.min(hi, start + p.chunk);
        for (let i = start; i < end; i++) {
          bufs[r][i] += snapshot[from][i];
          ltRing.touch(cost, "R" + r, i * p.stride);
          cost.compute += 1;
          cost.network += 1;
        }
        cost.overhead += 1;
      }
      cost.coordination += 1;
    }
  }
  // Ring all-gather: after ranks - 1 steps, every rank holds every reduced segment.
  for (let step = 0; step < ranks - 1; step++) {
    const snapshot = bufs.map((b) => Float64Array.from(b));
    for (let r = 0; r < ranks; r++) {
      const from = (r - 1 + ranks) % ranks;
      const k = (r - step + 2 * ranks) % ranks;
      const [lo, hi] = segRange(k);
      for (let start = lo; start < hi; start += p.chunk) {
        const end = Math.min(hi, start + p.chunk);
        for (let i = start; i < end; i++) {
          bufs[r][i] = snapshot[from][i];
          ltRing.touch(cost, "R" + r, i * p.stride);
          cost.network += 1;
        }
        cost.overhead += 1;
      }
      cost.coordination += 1;
    }
  }
  return { output: bufs[0], cost: Object.freeze(cost) };
}

function runDecode(p: ControlPoint): LiveRun {
  const prefix = p.size;
  const steps = p.passes + 2;
  const dim = 8;
  const keys = fill((prefix + steps) * dim, CLASS_SEED["llm-inference-runtime"]);
  const vals = fill((prefix + steps) * dim, CLASS_SEED["llm-inference-runtime"] ^ 0x33);
  const queries = fill(steps * dim, CLASS_SEED["llm-inference-runtime"] ^ 0x77);
  const out = new Float64Array(steps * dim);
  const cost = zeroCounts();
  const lt = new LineTracker();
  stepCost(cost, p);
  for (let s = 0; s < steps; s++) {
    const ctx = prefix + s + 1;
    const scores = new Float64Array(ctx);
    let maxScore = -Infinity;
    for (let t = 0; t < ctx; t++) {
      let dot = 0;
      for (let d = 0; d < dim; d++) {
        lt.touch(cost, "K", t * p.stride * dim + d);
        dot += queries[s * dim + d] * keys[t * dim + d];
        cost.compute += 2;
      }
      scores[t] = dot / Math.sqrt(dim);
      if (scores[t] > maxScore) maxScore = scores[t];
    }
    let z = 0;
    for (let t = 0; t < ctx; t++) {
      scores[t] = Math.exp(scores[t] - maxScore);
      z += scores[t];
      cost.compute += 1;
    }
    for (let d = 0; d < dim; d++) {
      let acc = 0;
      for (let t = 0; t < ctx; t++) {
        lt.touch(cost, "V", t * p.stride * dim + d);
        acc += (scores[t] / z) * vals[t * dim + d];
        cost.compute += 2;
      }
      out[s * dim + d] = acc;
    }
    for (let t = 0; t < ctx; t += p.chunk) cost.network += Math.min(p.chunk, ctx - t);
    cost.coordination += p.ranks;
  }
  return { output: out, cost: Object.freeze(cost) };
}

export function runLiveClass(classId: MaterialZClassId, p: ControlPoint): LiveRun {
  switch (classId) {
    case "matrix-mult":
      return runMatrixMult(p);
    case "memory-hierarchy":
      return runMemoryHierarchy(p);
    case "interconnect-network":
      return runInterconnect(p);
    case "llm-inference-runtime":
      return runDecode(p);
  }
}

// ---------------------------------------------------------------------------------------------
// Independent oracles (different loop structure, no instrumentation)
// ---------------------------------------------------------------------------------------------

function oracleMatrixMult(p: ControlPoint): Float64Array {
  const n = p.size;
  const a = fill(n * n, CLASS_SEED["matrix-mult"]);
  const b = fill(n * n, CLASS_SEED["matrix-mult"] ^ 0x55);
  const c = new Float64Array(n * n);
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
    const aik = a[i * n + k];
    for (let j = 0; j < n; j++) c[i * n + j] += aik * b[k * n + j];
  }
  return c;
}

function oracleMemoryHierarchy(p: ControlPoint): Float64Array {
  const n = p.size;
  const x = fill(n * n, CLASS_SEED["memory-hierarchy"]);
  const out = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    let acc = 0;
    for (let i = n - 1; i >= 0; i--) acc += x[i * n + j];
    out[j] = acc;
  }
  return out;
}

function oracleInterconnect(p: ControlPoint): Float64Array {
  const len = p.size * 4;
  const out = new Float64Array(len);
  for (let r = 0; r < p.ranks; r++) {
    const s = fill(len, CLASS_SEED["interconnect-network"] + r);
    for (let i = 0; i < len; i++) out[i] += s[i];
  }
  return out;
}

function oracleDecode(p: ControlPoint): Float64Array {
  const prefix = p.size;
  const steps = p.passes + 2;
  const dim = 8;
  const keys = fill((prefix + steps) * dim, CLASS_SEED["llm-inference-runtime"]);
  const vals = fill((prefix + steps) * dim, CLASS_SEED["llm-inference-runtime"] ^ 0x33);
  const queries = fill(steps * dim, CLASS_SEED["llm-inference-runtime"] ^ 0x77);
  const out = new Float64Array(steps * dim);
  for (let s = 0; s < steps; s++) {
    const ctx = prefix + s + 1;
    const w: number[] = [];
    for (let t = 0; t < ctx; t++) {
      let dot = 0;
      for (let d = 0; d < dim; d++) dot += queries[s * dim + d] * keys[t * dim + d];
      w.push(dot / Math.sqrt(dim));
    }
    const mx = Math.max(...w);
    const e = w.map((v) => Math.exp(v - mx));
    let z = 0;
    for (let t = 0; t < ctx; t++) z += e[t];
    for (let d = 0; d < dim; d++) {
      let acc = 0;
      for (let t = 0; t < ctx; t++) acc += (e[t] / z) * vals[t * dim + d];
      out[s * dim + d] = acc;
    }
  }
  return out;
}

export function independentOracleOutput(classId: MaterialZClassId, p: ControlPoint): Float64Array {
  switch (classId) {
    case "matrix-mult":
      return oracleMatrixMult(p);
    case "memory-hierarchy":
      return oracleMemoryHierarchy(p);
    case "interconnect-network":
      return oracleInterconnect(p);
    case "llm-inference-runtime":
      return oracleDecode(p);
  }
}

// ---------------------------------------------------------------------------------------------
// Regime validity and tangent stiffness
// ---------------------------------------------------------------------------------------------

export type RegimeStatus = "WITHIN_CALIBRATED_BOUNDS" | "OOD_OUTSIDE_CALIBRATED_BOUNDS";

export function regimeStatus(p: ControlPoint): RegimeStatus {
  for (const axis of CONTROL_AXES) {
    const [lo, hi] = CALIBRATED_BOUNDS[axis];
    const v = p[axis];
    if (!Number.isInteger(v) || v < lo || v > hi) return "OOD_OUTSIDE_CALIBRATED_BOUNDS";
  }
  return "WITHIN_CALIBRATED_BOUNDS";
}

function shift(p: ControlPoint, axis: ControlAxis, delta: number): ControlPoint {
  return Object.freeze({ ...p, [axis]: p[axis] + delta });
}

export type StiffnessMatrix = readonly (readonly number[])[];

export interface ClassStiffnessRecord {
  readonly classId: MaterialZClassId;
  readonly substrate: "CPU_LIVE";
  readonly basePoint: ControlPoint;
  readonly baseCost: Readonly<FiveTermCounts & { total: number }>;
  readonly outputSha256: string;
  readonly oracleSha256: string;
  readonly oracleExact: boolean;
  readonly liveExecutions: number;
  readonly terms: readonly FiveTerm[];
  readonly axes: readonly ControlAxis[];
  readonly tangentStiffness: StiffnessMatrix;
  readonly termSensitivityNorm: Readonly<Record<FiveTerm, number>>;
  readonly dominantSensitiveTerm: FiveTerm;
  readonly stiffnessTrace: number;
  readonly tensorSha256: string;
  readonly recordSha256: string;
}

function withTotal(c: Readonly<FiveTermCounts>): Readonly<FiveTermCounts & { total: number }> {
  return Object.freeze({ ...c, total: FIVE_TERMS.reduce((a, t) => a + c[t], 0) });
}

export function measureClassStiffness(classId: MaterialZClassId, base: ControlPoint = BASE_POINT): ClassStiffnessRecord {
  if (regimeStatus(base) !== "WITHIN_CALIBRATED_BOUNDS") throw new Error("M579: base point outside calibrated bounds");
  let liveExecutions = 0;
  const baseRun = runLiveClass(classId, base);
  liveExecutions++;
  const rows: number[][] = FIVE_TERMS.map(() => []);
  for (const axis of CONTROL_AXES) {
    const plus = shift(base, axis, 1);
    const minus = shift(base, axis, -1);
    if (regimeStatus(plus) !== "WITHIN_CALIBRATED_BOUNDS" || regimeStatus(minus) !== "WITHIN_CALIBRATED_BOUNDS") {
      throw new Error("M579: stencil leaves calibrated bounds on axis " + axis);
    }
    const rp = runLiveClass(classId, plus);
    const rm = runLiveClass(classId, minus);
    liveExecutions += 2;
    FIVE_TERMS.forEach((t, i) => rows[i].push(round12((rp.cost[t] - rm.cost[t]) / 2)));
  }
  const tangentStiffness: StiffnessMatrix = Object.freeze(rows.map((r) => Object.freeze(r)));
  const norms = {} as Record<FiveTerm, number>;
  FIVE_TERMS.forEach((t, i) => {
    norms[t] = round12(Math.sqrt(rows[i].reduce((a, v) => a + v * v, 0)));
  });
  let dominant: FiveTerm = "compute";
  for (const t of FIVE_TERMS) if (norms[t] > norms[dominant]) dominant = t;
  const outputSha256 = sha256Float64(baseRun.output);
  const oracleSha256 = sha256Float64(independentOracleOutput(classId, base));
  const body = {
    classId,
    substrate: "CPU_LIVE" as const,
    basePoint: base,
    baseCost: withTotal(baseRun.cost),
    outputSha256,
    oracleSha256,
    oracleExact: outputSha256 === oracleSha256,
    liveExecutions,
    terms: FIVE_TERMS,
    axes: CONTROL_AXES,
    tangentStiffness,
    termSensitivityNorm: Object.freeze(norms),
    dominantSensitiveTerm: dominant,
    stiffnessTrace: round12(FIVE_TERMS.reduce((a, _t, i) => a + rows[i][i], 0)),
    tensorSha256: canonicalSha256(tangentStiffness),
  };
  return deepFreeze({ ...body, recordSha256: canonicalSha256(body) });
}

export interface RegimeRequest {
  readonly requestId: string;
  readonly classId: MaterialZClassId;
  readonly point: ControlPoint;
}

export interface RegimeDecision {
  readonly requestId: string;
  readonly classId: MaterialZClassId;
  readonly point: ControlPoint;
  readonly regime: RegimeStatus;
  readonly outOfBoundsAxes: readonly ControlAxis[];
  readonly stiffnessMeasured: boolean;
  readonly verdict: "CALIBRATED_STIFFNESS_ADMISSIBLE" | "NOT_PROMOTED";
  readonly abstained: boolean;
}

export const REGIME_REQUESTS: readonly RegimeRequest[] = Object.freeze([
  Object.freeze({ requestId: "RQ1_BASE", classId: "matrix-mult" as const, point: BASE_POINT }),
  Object.freeze({ requestId: "RQ2_EDGE_IN_BOUNDS", classId: "memory-hierarchy" as const, point: Object.freeze({ size: 16, stride: 3, chunk: 8, ranks: 4, passes: 3 }) }),
  Object.freeze({ requestId: "RQ3_OOD_SIZE", classId: "matrix-mult" as const, point: Object.freeze({ ...BASE_POINT, size: 48 }) }),
  Object.freeze({ requestId: "RQ4_OOD_STRIDE", classId: "memory-hierarchy" as const, point: Object.freeze({ ...BASE_POINT, stride: 16 }) }),
  Object.freeze({ requestId: "RQ5_OOD_RANKS", classId: "interconnect-network" as const, point: Object.freeze({ ...BASE_POINT, ranks: 32 }) }),
  Object.freeze({ requestId: "RQ6_OOD_LOW_CHUNK", classId: "llm-inference-runtime" as const, point: Object.freeze({ ...BASE_POINT, chunk: 1 }) }),
]);

export function decideRegime(req: RegimeRequest): RegimeDecision {
  const regime = regimeStatus(req.point);
  const out: ControlAxis[] = [];
  for (const axis of CONTROL_AXES) {
    const [lo, hi] = CALIBRATED_BOUNDS[axis];
    const v = req.point[axis];
    if (!Number.isInteger(v) || v < lo || v > hi) out.push(axis);
  }
  const inside = regime === "WITHIN_CALIBRATED_BOUNDS";
  return Object.freeze({
    requestId: req.requestId,
    classId: req.classId,
    point: req.point,
    regime,
    outOfBoundsAxes: Object.freeze(out),
    stiffnessMeasured: inside,
    verdict: inside ? ("CALIBRATED_STIFFNESS_ADMISSIBLE" as const) : ("NOT_PROMOTED" as const),
    abstained: !inside,
  });
}

export interface M579Manifest {
  readonly contract: typeof M579_CONTRACT;
  readonly milestone: typeof M579_MILESTONE;
  readonly sequence: typeof MZ_SEQUENCE;
  readonly pass: typeof M579_PASS;
  readonly prPosition: typeof M579_PR_POSITION;
  readonly vertical: "COMPUTE_SILICON_FIRST_VERTICAL";
  readonly newFiles: readonly string[];
  readonly sourceM578ManifestSha256: string;
  readonly upstreamContractVerified: boolean;
  readonly stiffnessFormula: typeof M579_STIFFNESS_FORMULA;
  readonly calibratedBounds: typeof CALIBRATED_BOUNDS;
  readonly basePoint: ControlPoint;
  readonly classCount: number;
  readonly records: readonly ClassStiffnessRecord[];
  readonly oracleExactCount: number;
  readonly oracleExactAll: boolean;
  readonly totalLiveExecutions: number;
  readonly regimeDecisions: readonly RegimeDecision[];
  readonly oodRequestCount: number;
  readonly oodAbstainedNotPromotedCount: number;
  readonly allOodAbstained: boolean;
  readonly inBoundsAdmissibleCount: number;
  readonly deterministicRecomputation: boolean;
  readonly measurementStatus: "CPU_LIVE_TANGENT_STIFFNESS_MEASURED" | "FAIL";
  readonly honesty: MaterialZHonestyBlock;
  readonly honestyFooter: typeof MZ_HONESTY_FOOTER;
  readonly m579ManifestSha256: string;
}

export function buildM579ManifestUncached(): M579Manifest {
  const m578 = buildM578Manifest();
  const upstreamContractVerified = verifyM578Manifest(m578).accepted;
  const records = MATERIAL_Z_CLASS_IDS.map((c) => measureClassStiffness(c));
  const again = MATERIAL_Z_CLASS_IDS.map((c) => measureClassStiffness(c));
  const deterministicRecomputation = records.every((r, i) => r.recordSha256 === again[i].recordSha256);
  const oracleExactCount = records.filter((r) => r.oracleExact).length;
  const regimeDecisions = REGIME_REQUESTS.map(decideRegime);
  const ood = regimeDecisions.filter((d) => d.regime === "OOD_OUTSIDE_CALIBRATED_BOUNDS");
  const oodOk = ood.filter((d) => d.abstained && d.verdict === "NOT_PROMOTED" && !d.stiffnessMeasured).length;
  const inBounds = regimeDecisions.filter((d) => d.regime === "WITHIN_CALIBRATED_BOUNDS" && d.verdict === "CALIBRATED_STIFFNESS_ADMISSIBLE").length;
  const ok =
    upstreamContractVerified &&
    records.length === 4 &&
    oracleExactCount === 4 &&
    deterministicRecomputation &&
    ood.length === 4 &&
    oodOk === 4 &&
    inBounds === 2;
  const body = {
    contract: M579_CONTRACT,
    milestone: M579_MILESTONE,
    sequence: MZ_SEQUENCE,
    pass: M579_PASS,
    prPosition: M579_PR_POSITION,
    vertical: "COMPUTE_SILICON_FIRST_VERTICAL" as const,
    newFiles: M579_NEW_FILES,
    sourceM578ManifestSha256: m578.m578ManifestSha256,
    upstreamContractVerified,
    stiffnessFormula: M579_STIFFNESS_FORMULA,
    calibratedBounds: CALIBRATED_BOUNDS,
    basePoint: BASE_POINT,
    classCount: records.length,
    records,
    oracleExactCount,
    oracleExactAll: oracleExactCount === records.length,
    totalLiveExecutions: records.reduce((a, r) => a + r.liveExecutions, 0),
    regimeDecisions,
    oodRequestCount: ood.length,
    oodAbstainedNotPromotedCount: oodOk,
    allOodAbstained: ood.length > 0 && oodOk === ood.length,
    inBoundsAdmissibleCount: inBounds,
    deterministicRecomputation,
    measurementStatus: ok ? ("CPU_LIVE_TANGENT_STIFFNESS_MEASURED" as const) : ("FAIL" as const),
    honesty: MATERIAL_Z_HONESTY,
    honestyFooter: MZ_HONESTY_FOOTER,
  };
  return deepFreeze({ ...body, m579ManifestSha256: canonicalSha256(body) });
}

let cached: M579Manifest | null = null;
export function buildM579Manifest(): M579Manifest {
  if (cached === null) cached = buildM579ManifestUncached();
  return cached;
}

export function verifyM579Manifest(candidate: unknown): { accepted: boolean; rejectionCodes: readonly string[] } {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["MANIFEST_NOT_OBJECT"] };
  const codes: string[] = [];
  const { m579ManifestSha256, ...rest } = candidate;
  if (typeof m579ManifestSha256 !== "string" || canonicalSha256(rest) !== m579ManifestSha256) codes.push("MANIFEST_SEAL_MISMATCH");
  if (m579ManifestSha256 !== buildM579Manifest().m579ManifestSha256) codes.push("LIVE_RECOMPUTATION_MISMATCH");
  codes.push(...auditHonesty(candidate.honesty));
  if (candidate.measurementStatus !== "CPU_LIVE_TANGENT_STIFFNESS_MEASURED") codes.push("MEASUREMENT_NOT_VERIFIED");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

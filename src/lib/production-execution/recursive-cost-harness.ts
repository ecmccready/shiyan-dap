/**
 * M253 - Production Execution & Recursive Cost-Reduction Harness
 * (aethel.production-execution.recursive-cost-harness/1). PR 1 of 10 in the M253-M262
 * production-infrastructure sequence for the Compute/Silicon first vertical.
 *
 * Formalizes the recursive cost-reduction objective
 *
 *   J(x, p) = C_execution + C_memory + C_communication + C_verification + C_orchestration
 *   J*      = min over plans p of J(x, p)
 *
 * over an 11D workload state vector x, and drives a recursive self() residual
 * update that proposes bounded candidate execution plans. Every candidate is
 * executed on the live host CPU (CPU_LIVE) with deterministic seeded inputs and
 * accepted only when BOTH hold:
 *
 *   1. exactnessVerified === true  (output SHA-256 equals an independent
 *      unoptimized reference digest computed in ascending-k order), and
 *   2. J_candidate <= J_incumbent  (monotone non-increasing invariant J_{t+1} <= J_t).
 *
 * Otherwise the harness fails closed: the candidate is rejected, the incumbent
 * plan is kept and the rejection reason is recorded.
 *
 * Two cost views are kept strictly separate:
 *   - deterministicCostUnits: 5-term J from exact measured operation counts,
 *     cache-line transfers, serialized chunk counts, hashed verification bytes
 *     and dispatch counts. Fully reproducible; the only cost view bound into
 *     SHA-256 artifact digests.
 *   - liveCpuTelemetryMs: real performance.now() wall-clock timings of each of
 *     the 5 passes on the host CPU. Reported honestly as live CPU execution
 *     data, and deliberately excluded from every digest.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. The
 * communication pass is an in-process local CPU collective emulation, not
 * hardware NVLink / InfiniBand. No Blackwell / GPU / ASIC / FPGA benchmark
 * number is produced or implied, and no achieved commercial savings are claimed.
 * Cost-unit deltas are deterministic CPU harness model units only.
 *
 * Pure computation: no writes, no persistence, no network.
 */
import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import { hashOf } from "../aethel-v1/sha256";

export const M253_CONTRACT = "aethel.production-execution.recursive-cost-harness/1" as const;
export const M253_MILESTONE = "M253" as const;
export const M253_ARTIFACT_SCHEMA = "m253-verified-optimization-artifact-v1" as const;
export const M253_FIRST_VERTICAL = "COMPUTE_SILICON" as const;

export const CANONICAL_ARCHIVE_ROOT_DIGEST =
  "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671" as const;
export const CANONICAL_PORTABLE_MODEL_REF_DIGEST =
  "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69" as const;

export const M253_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const M253_CORE_COMMERCIAL_METRIC = "Verified useful outcomes / Total compute cost" as const;

// ---------------------------------------------------------------------------
// Production infrastructure planes (six-plane roadmap manifest)
// ---------------------------------------------------------------------------

export type ProductionPlaneId =
  | "EXECUTION_PLANE"
  | "BENCHMARK_PLANE"
  | "OPTIMIZER_PLANE"
  | "ARTIFACT_REGISTRY_PLANE"
  | "SCHEDULER_TENANCY_PLANE"
  | "OBSERVABILITY_COMMERCIAL_PLANE";

export interface ProductionPlaneEntry {
  readonly plane: ProductionPlaneId;
  readonly milestones: readonly string[];
  readonly scope: string;
  readonly status: "IMPLEMENTED_CPU_LIVE" | "PLANNED";
}

export const PRODUCTION_INFRASTRUCTURE_PLANES: readonly ProductionPlaneEntry[] = Object.freeze([
  Object.freeze({
    plane: "EXECUTION_PLANE" as const,
    milestones: Object.freeze(["M253"]),
    scope: "Production execution and recursive cost-reduction harness on CPU_LIVE",
    status: "IMPLEMENTED_CPU_LIVE" as const,
  }),
  Object.freeze({
    plane: "BENCHMARK_PLANE" as const,
    milestones: Object.freeze(["M254"]),
    scope: "Blackwell-reference 4-class benchmark suite (reference specification only, no hardware numbers)",
    status: "PLANNED" as const,
  }),
  Object.freeze({
    plane: "OPTIMIZER_PLANE" as const,
    milestones: Object.freeze(["M255", "M256"]),
    scope: "Optimizer-to-execution runtime integration and verified cost-reduction ledger",
    status: "PLANNED" as const,
  }),
  Object.freeze({
    plane: "ARTIFACT_REGISTRY_PLANE" as const,
    milestones: Object.freeze(["M257", "M258"]),
    scope: "Persistent verified optimization artifact registry and cross-workbench reuse",
    status: "PLANNED" as const,
  }),
  Object.freeze({
    plane: "SCHEDULER_TENANCY_PLANE" as const,
    milestones: Object.freeze(["M259", "M260"]),
    scope: "Multi-tenant execution isolation and Workspace A production scheduler",
    status: "PLANNED" as const,
  }),
  Object.freeze({
    plane: "OBSERVABILITY_COMMERCIAL_PLANE" as const,
    milestones: Object.freeze(["M261", "M262"]),
    scope: "Production observability telemetry and commercial Compute/Silicon execution API",
    status: "PLANNED" as const,
  }),
]);

// ---------------------------------------------------------------------------
// 11D workload state vector
// ---------------------------------------------------------------------------

export type WorkloadClass =
  | "matrix-mult"
  | "memory-hierarchy"
  | "interconnect-network"
  | "llm-inference-runtime";

export const WORKLOAD_CLASSES: readonly WorkloadClass[] = Object.freeze([
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
]);

export const WORKLOAD_STATE_DIMENSIONS = [
  "computeIntensityFlopsPerByte",
  "matrixDimScale",
  "memoryFootprintBytes",
  "workingSetLocalityRatio",
  "cacheHierarchyPressure",
  "communicationVolumeBytes",
  "collectiveTopologyFanout",
  "sequenceBatchDepth",
  "verificationOverheadRatio",
  "orchestrationFanout",
  "targetCostBudgetUnits",
] as const;

export type WorkloadStateDimension = (typeof WORKLOAD_STATE_DIMENSIONS)[number];

export type WorkloadState11D = {
  readonly [K in WorkloadStateDimension]: number;
} & { readonly workloadClass: WorkloadClass };

export type NormalizedWorkloadState11D = {
  readonly [K in WorkloadStateDimension]: number;
};

interface DimensionBound {
  readonly max: number;
  readonly unitInterval: boolean;
}

export const WORKLOAD_STATE_BOUNDS: Readonly<Record<WorkloadStateDimension, DimensionBound>> = Object.freeze({
  computeIntensityFlopsPerByte: Object.freeze({ max: 1024, unitInterval: false }),
  matrixDimScale: Object.freeze({ max: 4096, unitInterval: false }),
  memoryFootprintBytes: Object.freeze({ max: 1_099_511_627_776, unitInterval: false }),
  workingSetLocalityRatio: Object.freeze({ max: 1, unitInterval: true }),
  cacheHierarchyPressure: Object.freeze({ max: 1, unitInterval: true }),
  communicationVolumeBytes: Object.freeze({ max: 1_099_511_627_776, unitInterval: false }),
  collectiveTopologyFanout: Object.freeze({ max: 1024, unitInterval: false }),
  sequenceBatchDepth: Object.freeze({ max: 1_048_576, unitInterval: false }),
  verificationOverheadRatio: Object.freeze({ max: 1, unitInterval: true }),
  orchestrationFanout: Object.freeze({ max: 1024, unitInterval: false }),
  targetCostBudgetUnits: Object.freeze({ max: 1_000_000_000, unitInterval: false }),
});

export class WorkloadStateValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WorkloadStateValidationError";
  }
}

function isWorkloadClass(value: unknown): value is WorkloadClass {
  return typeof value === "string" && (WORKLOAD_CLASSES as readonly string[]).includes(value);
}

/** Fail-closed validation: throws on missing, non-finite, negative or out-of-bound dimensions. */
export function validateWorkloadState11D(input: unknown): WorkloadState11D {
  if (typeof input !== "object" || input === null) {
    throw new WorkloadStateValidationError("workload state must be an object");
  }
  const rec = input as Record<string, unknown>;
  if (!isWorkloadClass(rec.workloadClass)) {
    throw new WorkloadStateValidationError("workloadClass must be one of the 4 canonical workload classes");
  }
  const out: Record<string, number | string> = { workloadClass: rec.workloadClass };
  for (const dim of WORKLOAD_STATE_DIMENSIONS) {
    const v = rec[dim];
    if (typeof v !== "number" || !Number.isFinite(v)) {
      throw new WorkloadStateValidationError(dim + " must be a finite number");
    }
    if (v < 0) {
      throw new WorkloadStateValidationError(dim + " must be non-negative");
    }
    if (v > WORKLOAD_STATE_BOUNDS[dim].max) {
      throw new WorkloadStateValidationError(dim + " exceeds bound " + String(WORKLOAD_STATE_BOUNDS[dim].max));
    }
    out[dim] = v;
  }
  return out as unknown as WorkloadState11D;
}

function roundTo(x: number, places: number): number {
  const f = Math.pow(10, places);
  return Math.round(x * f) / f;
}

/** Deterministic canonical normalization into [0, 1] per dimension. */
export function normalizeWorkloadState11D(state: WorkloadState11D): NormalizedWorkloadState11D {
  const valid = validateWorkloadState11D(state);
  const out: Record<string, number> = {};
  for (const dim of WORKLOAD_STATE_DIMENSIONS) {
    const bound = WORKLOAD_STATE_BOUNDS[dim];
    const raw = valid[dim];
    const n = bound.unitInterval ? raw : Math.log1p(raw) / Math.log1p(bound.max);
    out[dim] = roundTo(Math.min(1, Math.max(0, n)), 9);
  }
  return out as unknown as NormalizedWorkloadState11D;
}

export function workloadStateSignatureSha256(state: WorkloadState11D): string {
  const valid = validateWorkloadState11D(state);
  return hashOf({
    schema: "m253-workload-state-11d-v1",
    workloadClass: valid.workloadClass,
    normalized: normalizeWorkloadState11D(valid),
  });
}

export const CANONICAL_WORKLOAD_SEEDS: Readonly<Record<WorkloadClass, WorkloadState11D>> = Object.freeze({
  "matrix-mult": Object.freeze({
    workloadClass: "matrix-mult" as const,
    computeIntensityFlopsPerByte: 96,
    matrixDimScale: 512,
    memoryFootprintBytes: 67_108_864,
    workingSetLocalityRatio: 0.62,
    cacheHierarchyPressure: 0.35,
    communicationVolumeBytes: 4_194_304,
    collectiveTopologyFanout: 2,
    sequenceBatchDepth: 64,
    verificationOverheadRatio: 0.08,
    orchestrationFanout: 4,
    targetCostBudgetUnits: 250_000,
  }),
  "memory-hierarchy": Object.freeze({
    workloadClass: "memory-hierarchy" as const,
    computeIntensityFlopsPerByte: 1.5,
    matrixDimScale: 256,
    memoryFootprintBytes: 536_870_912,
    workingSetLocalityRatio: 0.28,
    cacheHierarchyPressure: 0.81,
    communicationVolumeBytes: 2_097_152,
    collectiveTopologyFanout: 2,
    sequenceBatchDepth: 32,
    verificationOverheadRatio: 0.05,
    orchestrationFanout: 3,
    targetCostBudgetUnits: 180_000,
  }),
  "interconnect-network": Object.freeze({
    workloadClass: "interconnect-network" as const,
    computeIntensityFlopsPerByte: 4,
    matrixDimScale: 192,
    memoryFootprintBytes: 134_217_728,
    workingSetLocalityRatio: 0.45,
    cacheHierarchyPressure: 0.5,
    communicationVolumeBytes: 268_435_456,
    collectiveTopologyFanout: 16,
    sequenceBatchDepth: 48,
    verificationOverheadRatio: 0.06,
    orchestrationFanout: 8,
    targetCostBudgetUnits: 220_000,
  }),
  "llm-inference-runtime": Object.freeze({
    workloadClass: "llm-inference-runtime" as const,
    computeIntensityFlopsPerByte: 32,
    matrixDimScale: 384,
    memoryFootprintBytes: 268_435_456,
    workingSetLocalityRatio: 0.5,
    cacheHierarchyPressure: 0.58,
    communicationVolumeBytes: 33_554_432,
    collectiveTopologyFanout: 8,
    sequenceBatchDepth: 2048,
    verificationOverheadRatio: 0.12,
    orchestrationFanout: 12,
    targetCostBudgetUnits: 300_000,
  }),
});

// ---------------------------------------------------------------------------
// Execution plan
// ---------------------------------------------------------------------------

export interface ExecutionPlan {
  readonly tileSize: number;
  readonly memoryStrideBlock: number;
  readonly commChunkSize: number;
  readonly verificationCadence: number;
  readonly batchGroupSize: number;
}

export type PlanParameter = keyof ExecutionPlan;

export const PLAN_PARAMETERS: readonly PlanParameter[] = Object.freeze([
  "tileSize",
  "memoryStrideBlock",
  "commChunkSize",
  "verificationCadence",
  "batchGroupSize",
]);

export const PLAN_BOUNDS: Readonly<Record<PlanParameter, { readonly min: number; readonly max: number }>> =
  Object.freeze({
    tileSize: Object.freeze({ min: 1, max: 32 }),
    memoryStrideBlock: Object.freeze({ min: 1, max: 64 }),
    commChunkSize: Object.freeze({ min: 16, max: 4096 }),
    verificationCadence: Object.freeze({ min: 1, max: 16 }),
    batchGroupSize: Object.freeze({ min: 1, max: 16 }),
  });

/** Unoptimized baseline plan: every knob at its least efficient admissible value. */
export const DEFAULT_RECURSIVE_ITERATIONS = 4 as const;

export const BASELINE_EXECUTION_PLAN: ExecutionPlan = Object.freeze({
  tileSize: 1,
  memoryStrideBlock: 1,
  commChunkSize: 16,
  verificationCadence: 1,
  batchGroupSize: 1,
});

export class ExecutionPlanValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExecutionPlanValidationError";
  }
}

export function validateExecutionPlan(plan: ExecutionPlan): ExecutionPlan {
  for (const p of PLAN_PARAMETERS) {
    const v = plan[p];
    const b = PLAN_BOUNDS[p];
    if (!Number.isInteger(v) || v < b.min || v > b.max) {
      throw new ExecutionPlanValidationError(
        p + " must be an integer in [" + String(b.min) + ", " + String(b.max) + "]",
      );
    }
  }
  return plan;
}

// ---------------------------------------------------------------------------
// Deterministic problem derivation
// ---------------------------------------------------------------------------

interface ProblemSpec {
  readonly n: number;
  readonly memElements: number;
  readonly memStride: number;
  readonly commElements: number;
  readonly commRanks: number;
  readonly dispatchSteps: number;
  readonly seed: number;
}

function seedFromSignature(sig: string): number {
  return parseInt(sig.slice(0, 8), 16) >>> 0;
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

function deriveProblem(state: WorkloadState11D, signature: string): ProblemSpec {
  const n = Math.max(32, Math.min(72, 32 + Math.round(state.matrixDimScale / 16)));
  const memElements = 65536;
  // Low locality => larger access stride (more distinct cache lines per pass).
  const memStride =
    [1, 3, 5, 7, 9, 11, 13, 15][Math.min(7, Math.floor((1 - state.workingSetLocalityRatio) * 8))];
  const commElements = 16384;
  const commRanks = Math.max(2, Math.min(16, Math.round(state.collectiveTopologyFanout)));
  const dispatchSteps = Math.max(
    8,
    Math.min(64, Math.round(state.orchestrationFanout) * 4 + Math.round(Math.log2(1 + state.sequenceBatchDepth))),
  );
  return { n, memElements, memStride, commElements, commRanks, dispatchSteps, seed: seedFromSignature(signature) };
}

function filledMatrix(count: number, seed: number): Float64Array {
  const rnd = mulberry32(seed);
  const out = new Float64Array(count);
  for (let i = 0; i < count; i++) out[i] = rnd() * 2 - 1;
  return out;
}

function sha256OfFloat64(buf: Float64Array): string {
  return createHash("sha256").update(Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength)).digest("hex");
}

// ---------------------------------------------------------------------------
// Cost model constants (deterministic CPU harness model units)
// ---------------------------------------------------------------------------

export const COST_MODEL = Object.freeze({
  label: "DETERMINISTIC_CPU_HARNESS_MODEL_UNITS",
  flopsPerUnit: 64,
  tileLaunchUnits: 0.5,
  tileBoundaryUnits: 0.25,
  elementAccessUnits: 0.02,
  cacheLineTransferUnits: 1,
  chunkSerializationUnits: 4,
  serializedElementUnits: 0.05,
  verificationFixedUnits: 8,
  verificationKibUnits: 2,
  dispatchUnits: 6,
  cacheLineBytes: 64,
});

export type CostTerm = "execution" | "memory" | "communication" | "verification" | "orchestration";

export const COST_TERMS: readonly CostTerm[] = Object.freeze([
  "execution",
  "memory",
  "communication",
  "verification",
  "orchestration",
]);

export const TERM_TO_PARAMETER: Readonly<Record<CostTerm, PlanParameter>> = Object.freeze({
  execution: "tileSize",
  memory: "memoryStrideBlock",
  communication: "commChunkSize",
  verification: "verificationCadence",
  orchestration: "batchGroupSize",
});

export interface CostBreakdown5Term {
  readonly execution: number;
  readonly memory: number;
  readonly communication: number;
  readonly verification: number;
  readonly orchestration: number;
  readonly totalJ: number;
}

export interface LiveCpuTelemetryMs {
  readonly executionMs: number;
  readonly memoryMs: number;
  readonly communicationMs: number;
  readonly verificationMs: number;
  readonly orchestrationMs: number;
  readonly totalMs: number;
}

export interface OperationCounts {
  readonly flops: number;
  readonly tileLaunches: number;
  readonly tileBoundaryCrossings: number;
  readonly elementAccesses: number;
  readonly cacheLineTransfers: number;
  readonly serializedChunks: number;
  readonly serializedElements: number;
  readonly verificationPasses: number;
  readonly verificationBytesHashed: number;
  readonly dispatches: number;
  readonly outputChecksum: number;
}

export interface VirtualSiliconEvidenceRef {
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly source: "M232_M242_RECURSIVE_RESIDUAL_VIRTUAL_CHIP";
  readonly note: string;
}

export const VIRTUAL_SILICON_EVIDENCE_REF: VirtualSiliconEvidenceRef = Object.freeze({
  mode: "SIMULATION_ONLY",
  evidenceOnly: true,
  canOverrideCpuGate: false,
  source: "M232_M242_RECURSIVE_RESIDUAL_VIRTUAL_CHIP",
  note: "Optional added evidence only; never gates, replaces or overrides CPU_LIVE execution.",
});

export interface PlanEvaluation {
  readonly workloadClass: WorkloadClass;
  readonly stateSignatureSha256: string;
  readonly plan: ExecutionPlan;
  readonly substrate: "CPU_LIVE";
  readonly localCpuCollectiveEmulation: true;
  readonly deterministicCostUnits: CostBreakdown5Term;
  readonly operationCounts: OperationCounts;
  readonly liveCpuTelemetryMs: LiveCpuTelemetryMs;
  readonly outputDigestSha256: string;
  readonly referenceDigestSha256: string;
  readonly exactnessVerified: boolean;
  readonly virtualSiliconEvidence: VirtualSiliconEvidenceRef;
}

// ---------------------------------------------------------------------------
// Reference ground truth (independent, unoptimized, ascending-k order)
// ---------------------------------------------------------------------------

const referenceCache = new Map<string, string>();

function referenceDigest(problem: ProblemSpec, signature: string): string {
  const cached = referenceCache.get(signature);
  if (cached) return cached;
  const n = problem.n;
  const a = filledMatrix(n * n, problem.seed);
  const b = filledMatrix(n * n, problem.seed ^ 0x9e3779b9);
  const c = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let k = 0; k < n; k++) s += a[i * n + k] * b[k * n + j];
      c[i * n + j] = s;
    }
  }
  const digest = sha256OfFloat64(c);
  referenceCache.set(signature, digest);
  return digest;
}

// ---------------------------------------------------------------------------
// Real live CPU passes
// ---------------------------------------------------------------------------

interface ExecutionPassResult {
  readonly output: Float64Array;
  readonly flops: number;
  readonly tileLaunches: number;
  readonly tileBoundaryCrossings: number;
  readonly checksum: number;
}

/**
 * Tiled GEMM. Each output element is fully accumulated over k = 0..n-1 in ascending
 * order inside its (i, j) tile, so the floating-point result is bit-identical to the
 * independent ascending-k reference for every tile size.
 */
function runExecutionPass(problem: ProblemSpec, plan: ExecutionPlan): ExecutionPassResult {
  const n = problem.n;
  const t = plan.tileSize;
  const a = filledMatrix(n * n, problem.seed);
  const b = filledMatrix(n * n, problem.seed ^ 0x9e3779b9);
  const c = new Float64Array(n * n);
  let flops = 0;
  let tileLaunches = 0;
  let tileBoundaryCrossings = 0;
  const tilesPerAxis = Math.ceil(n / t);
  for (let i0 = 0; i0 < n; i0 += t) {
    const iEnd = Math.min(n, i0 + t);
    for (let j0 = 0; j0 < n; j0 += t) {
      const jEnd = Math.min(n, j0 + t);
      tileLaunches += 1;
      tileBoundaryCrossings += tilesPerAxis;
      for (let i = i0; i < iEnd; i++) {
        for (let j = j0; j < jEnd; j++) {
          let s = 0;
          const ai = i * n;
          for (let k = 0; k < n; k++) {
            s += a[ai + k] * b[k * n + j];
            flops += 2;
          }
          c[i * n + j] = s;
        }
      }
    }
  }
  let checksum = 0;
  for (let i = 0; i < c.length; i++) checksum += c[i];
  return { output: c, flops, tileLaunches, tileBoundaryCrossings, checksum };
}

interface MemoryPassResult {
  readonly elementAccesses: number;
  readonly cacheLineTransfers: number;
}

/**
 * Blocked vs strided buffer pass over a column-strided logical layout (stride from
 * locality). With memoryStrideBlock = 1 the traversal walks the strided order, so
 * consecutive visits land on distant cache lines. Larger blocks traverse
 * memoryStrideBlock contiguous elements before advancing by the stride, amortizing
 * 64-byte cache-line transfers. Every element is visited exactly once (read + write).
 */
function runMemoryPass(problem: ProblemSpec, plan: ExecutionPlan): MemoryPassResult {
  const len = problem.memElements;
  const stride = problem.memStride;
  const buf = filledMatrix(len, problem.seed ^ 0x51ed270b);
  const out = new Float64Array(len);
  const block = plan.memoryStrideBlock;
  const cols = Math.ceil(len / stride);
  let cacheLineTransfers = 0;
  let elementAccesses = 0;
  let prevLine = -1;
  for (let c0 = 0; c0 < cols; c0 += block) {
    for (let r = 0; r < stride; r++) {
      for (let c = c0; c < Math.min(cols, c0 + block); c++) {
        const idx = r * cols + c;
        if (idx >= len) continue;
        const x = buf[idx];
        out[idx] = x * 1.0000001 + 0.5;
        elementAccesses += 2;
        const line = Math.floor((idx * 8) / COST_MODEL.cacheLineBytes);
        if (line !== prevLine) {
          cacheLineTransfers += 1;
          prevLine = line;
        }
      }
    }
  }
  return { elementAccesses, cacheLineTransfers };
}

interface CommPassResult {
  readonly serializedChunks: number;
  readonly serializedElements: number;
  readonly reducedChecksum: number;
}

/** In-process local CPU collective emulation: chunked ring all-reduce over typed buffers. */
function runCommunicationPass(problem: ProblemSpec, plan: ExecutionPlan): CommPassResult {
  const len = problem.commElements;
  const ranks = problem.commRanks;
  const perRank = Math.floor(len / ranks);
  const chunk = plan.commChunkSize;
  const buffers: Float64Array[] = [];
  for (let r = 0; r < ranks; r++) buffers.push(filledMatrix(perRank, problem.seed ^ (0x1000 + r)));
  const scratch = new Float64Array(chunk);
  let serializedChunks = 0;
  let serializedElements = 0;
  for (let ringStep = 0; ringStep < ranks - 1; ringStep++) {
    for (let r = 0; r < ranks; r++) {
      const src = buffers[r];
      const dst = buffers[(r + 1) % ranks];
      for (let off = 0; off < perRank; off += chunk) {
        const end = Math.min(perRank, off + chunk);
        const size = end - off;
        scratch.set(src.subarray(off, end), 0);
        serializedChunks += 1;
        serializedElements += size;
        for (let e = 0; e < size; e++) dst[off + e] = ringStep === 0 ? scratch[e] : dst[off + e] + scratch[e];
      }
    }
  }
  let reducedChecksum = 0;
  for (let r = 0; r < ranks; r++) for (let e = 0; e < perRank; e++) reducedChecksum += buffers[r][e];
  return { serializedChunks, serializedElements, reducedChecksum };
}

interface VerificationPassResult {
  readonly passes: number;
  readonly bytesHashed: number;
  readonly digest: string;
}

/**
 * Real SHA-256 verification of the output buffer. verificationCadence = 1 re-hashes the
 * output prefix after every output row; larger cadence verifies every cadence-th row.
 * The final full-buffer digest is always computed and compared with the reference.
 */
function runVerificationPass(problem: ProblemSpec, plan: ExecutionPlan, output: Float64Array): VerificationPassResult {
  const n = problem.n;
  const rowBytes = n * 8;
  let passes = 0;
  let bytesHashed = 0;
  for (let row = 0; row < n; row += plan.verificationCadence) {
    const view = Buffer.from(output.buffer, output.byteOffset, (row + 1) * rowBytes);
    createHash("sha256").update(view).digest();
    passes += 1;
    bytesHashed += view.byteLength;
  }
  const digest = sha256OfFloat64(output);
  passes += 1;
  bytesHashed += output.byteLength;
  return { passes, bytesHashed, digest };
}

interface OrchestrationPassResult {
  readonly dispatches: number;
}

/** Real dispatch / plan validation overhead: grouped step dispatch with per-dispatch plan validation. */
function runOrchestrationPass(problem: ProblemSpec, plan: ExecutionPlan): OrchestrationPassResult {
  let dispatches = 0;
  for (let step = 0; step < problem.dispatchSteps; step += plan.batchGroupSize) {
    const encoded = JSON.stringify(plan);
    const decoded = JSON.parse(encoded) as ExecutionPlan;
    validateExecutionPlan(decoded);
    createHash("sha256").update(encoded + ":" + String(step)).digest();
    dispatches += 1;
  }
  return { dispatches };
}

export function evaluateExecutionPlan(stateInput: WorkloadState11D, planInput: ExecutionPlan): PlanEvaluation {
  const state = validateWorkloadState11D(stateInput);
  const plan = Object.freeze({ ...validateExecutionPlan(planInput) });
  const signature = workloadStateSignatureSha256(state);
  const problem = deriveProblem(state, signature);

  const t0 = performance.now();
  const exec = runExecutionPass(problem, plan);
  const t1 = performance.now();
  const mem = runMemoryPass(problem, plan);
  const t2 = performance.now();
  const comm = runCommunicationPass(problem, plan);
  const t3 = performance.now();
  const ver = runVerificationPass(problem, plan, exec.output);
  const t4 = performance.now();
  const orch = runOrchestrationPass(problem, plan);
  const t5 = performance.now();

  const ref = referenceDigest(problem, signature);

  const execution =
    exec.flops / COST_MODEL.flopsPerUnit +
    exec.tileLaunches * COST_MODEL.tileLaunchUnits +
    exec.tileBoundaryCrossings * COST_MODEL.tileBoundaryUnits;
  const memory =
    mem.elementAccesses * COST_MODEL.elementAccessUnits + mem.cacheLineTransfers * COST_MODEL.cacheLineTransferUnits;
  const communication =
    comm.serializedChunks * COST_MODEL.chunkSerializationUnits +
    comm.serializedElements * COST_MODEL.serializedElementUnits;
  const verification =
    ver.passes * COST_MODEL.verificationFixedUnits + (ver.bytesHashed / 1024) * COST_MODEL.verificationKibUnits;
  const orchestration = orch.dispatches * COST_MODEL.dispatchUnits;
  const totalJ = execution + memory + communication + verification + orchestration;

  const live: LiveCpuTelemetryMs = {
    executionMs: t1 - t0,
    memoryMs: t2 - t1,
    communicationMs: t3 - t2,
    verificationMs: t4 - t3,
    orchestrationMs: t5 - t4,
    totalMs: t5 - t0,
  };

  return {
    workloadClass: state.workloadClass,
    stateSignatureSha256: signature,
    plan,
    substrate: "CPU_LIVE",
    localCpuCollectiveEmulation: true,
    deterministicCostUnits: {
      execution: roundTo(execution, 9),
      memory: roundTo(memory, 9),
      communication: roundTo(communication, 9),
      verification: roundTo(verification, 9),
      orchestration: roundTo(orchestration, 9),
      totalJ: roundTo(totalJ, 9),
    },
    operationCounts: {
      flops: exec.flops,
      tileLaunches: exec.tileLaunches,
      tileBoundaryCrossings: exec.tileBoundaryCrossings,
      elementAccesses: mem.elementAccesses,
      cacheLineTransfers: mem.cacheLineTransfers,
      serializedChunks: comm.serializedChunks,
      serializedElements: comm.serializedElements,
      verificationPasses: ver.passes,
      verificationBytesHashed: ver.bytesHashed,
      dispatches: orch.dispatches,
      outputChecksum: roundTo(exec.checksum, 9),
    },
    liveCpuTelemetryMs: live,
    outputDigestSha256: ver.digest,
    referenceDigestSha256: ref,
    exactnessVerified: ver.digest === ref,
    virtualSiliconEvidence: VIRTUAL_SILICON_EVIDENCE_REF,
  };
}

// ---------------------------------------------------------------------------
// Monotone gate
// ---------------------------------------------------------------------------

export type GateRejectionReason = "EXACTNESS_MISMATCH" | "MONOTONE_REGRESSION" | "INVALID_CANDIDATE" | null;

export interface MonotoneGateDecision {
  readonly accepted: boolean;
  readonly rejectionReason: GateRejectionReason;
  readonly incumbentJ: number;
  readonly candidateJ: number;
  readonly exactnessVerified: boolean;
}

export function evaluateMonotoneGate(
  incumbentJ: number,
  candidateJ: number,
  exactnessVerified: boolean,
): MonotoneGateDecision {
  let rejectionReason: GateRejectionReason = null;
  if (!Number.isFinite(incumbentJ) || !Number.isFinite(candidateJ)) rejectionReason = "INVALID_CANDIDATE";
  else if (exactnessVerified !== true) rejectionReason = "EXACTNESS_MISMATCH";
  else if (candidateJ > incumbentJ) rejectionReason = "MONOTONE_REGRESSION";
  return {
    accepted: rejectionReason === null,
    rejectionReason,
    incumbentJ,
    candidateJ,
    exactnessVerified,
  };
}

// ---------------------------------------------------------------------------
// self() recursive residual update
// ---------------------------------------------------------------------------

export interface ResidualRecord {
  readonly step: number;
  readonly dominantTerm: CostTerm;
  readonly residuals: Readonly<Record<CostTerm, number>>;
  readonly proposedParameter: PlanParameter | null;
}

export interface CandidateProposal {
  readonly candidatePlan: ExecutionPlan;
  readonly dominantTerm: CostTerm;
  readonly proposedParameter: PlanParameter | null;
  readonly residuals: Readonly<Record<CostTerm, number>>;
}

/**
 * self(): per-component residuals are each term's share of J. The dominant term's
 * plan knob is doubled (bounded by PLAN_BOUNDS); if that knob is saturated the next
 * largest unsaturated term is chosen.
 */
export function selfResidualUpdate(
  state: WorkloadState11D,
  incumbentPlan: ExecutionPlan,
  breakdown: CostBreakdown5Term,
  residualHistory: readonly ResidualRecord[],
  exhaustedParameters: readonly PlanParameter[] = [],
): CandidateProposal {
  validateWorkloadState11D(state);
  const total = breakdown.totalJ > 0 ? breakdown.totalJ : 1;
  const residuals: Record<CostTerm, number> = {
    execution: roundTo(breakdown.execution / total, 9),
    memory: roundTo(breakdown.memory / total, 9),
    communication: roundTo(breakdown.communication / total, 9),
    verification: roundTo(breakdown.verification / total, 9),
    orchestration: roundTo(breakdown.orchestration / total, 9),
  };
  const ranked = [...COST_TERMS].sort((x, y) => {
    const d = breakdown[y] - breakdown[x];
    if (d !== 0) return d;
    return COST_TERMS.indexOf(x) - COST_TERMS.indexOf(y);
  });
  const dominantTerm = ranked[0];
  let proposedParameter: PlanParameter | null = null;
  for (const term of ranked) {
    const p = TERM_TO_PARAMETER[term];
    if (incumbentPlan[p] < PLAN_BOUNDS[p].max && !exhaustedParameters.includes(p)) {
      proposedParameter = p;
      break;
    }
  }
  void residualHistory;
  const next: Record<PlanParameter, number> = { ...incumbentPlan };
  if (proposedParameter) {
    next[proposedParameter] = Math.min(PLAN_BOUNDS[proposedParameter].max, incumbentPlan[proposedParameter] * 2);
  }
  return {
    candidatePlan: Object.freeze(next as unknown as ExecutionPlan),
    dominantTerm,
    proposedParameter,
    residuals: Object.freeze(residuals),
  };
}

export interface StepTraceEntry {
  readonly step: number;
  readonly incumbentJBefore: number;
  readonly candidatePlan: ExecutionPlan;
  readonly candidateJ: number;
  readonly dominantTerm: CostTerm;
  readonly proposedParameter: PlanParameter | null;
  readonly residuals: Readonly<Record<CostTerm, number>>;
  readonly exactnessVerified: boolean;
  readonly accepted: boolean;
  readonly rejectionReason: GateRejectionReason;
  readonly incumbentJAfter: number;
  readonly monotoneHeld: boolean;
}

export interface CommercialPosture {
  readonly coreMetric: "Verified useful outcomes / Total compute cost";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly substrate: "CPU_LIVE";
  readonly acquisitionGate: "LOCKED (0 of 5)";
}

export const M253_COMMERCIAL_POSTURE: CommercialPosture = Object.freeze({
  coreMetric: M253_CORE_COMMERCIAL_METRIC,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
  claimedAchievedSavings: false,
  substrate: "CPU_LIVE",
  acquisitionGate: "LOCKED (0 of 5)",
});

export interface LiveCpuRunSummary {
  readonly substrate: "CPU_LIVE";
  readonly evaluations: number;
  readonly totalLiveMs: number;
  readonly note: string;
}

export interface VerifiedOptimizationArtifact {
  readonly schemaVersion: "m253-verified-optimization-artifact-v1";
  readonly milestone: "M253";
  readonly stateSignatureSha256: string;
  readonly workloadClass: WorkloadClass;
  readonly normalizedState11D: NormalizedWorkloadState11D;
  readonly baselinePlan: ExecutionPlan;
  readonly acceptedPlan: ExecutionPlan;
  readonly baselineJ: number;
  readonly finalJ: number;
  readonly baselineBreakdown: CostBreakdown5Term;
  readonly finalBreakdown: CostBreakdown5Term;
  readonly deterministicCostReductionRatio: number;
  readonly deterministicCostReductionLabel: "DETERMINISTIC_CPU_HARNESS_MODEL_UNIT_DELTA";
  readonly monotoneInvariantHeld: boolean;
  readonly exactnessVerified: boolean;
  readonly acceptedOutputDigestSha256: string;
  readonly referenceDigestSha256: string;
  readonly iterations: number;
  readonly stepTrace: readonly StepTraceEntry[];
  readonly commercialPosture: CommercialPosture;
  readonly canonicalAnchors: { readonly archiveRootDigest: string; readonly portableModelRefDigest: string };
  readonly honestyFooter: string;
  readonly artifactDigestSha256: string;
  readonly liveCpuRunSummary: LiveCpuRunSummary;
}

export interface RecursiveRunOptions {
  readonly iterations?: number;
  /** Test hook: override the proposal to exercise fail-closed rejection paths. */
  readonly proposalOverride?: (
    step: number,
    incumbentPlan: ExecutionPlan,
    proposal: CandidateProposal,
  ) => ExecutionPlan;
}

export function runRecursiveCostReduction(
  stateInput: WorkloadState11D,
  options: RecursiveRunOptions = {},
): VerifiedOptimizationArtifact {
  const state = validateWorkloadState11D(stateInput);
  const iterations = options.iterations ?? DEFAULT_RECURSIVE_ITERATIONS;
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > 32) {
    throw new RangeError("iterations must be an integer in [1, 32]");
  }
  let liveTotal = 0;
  let evaluations = 0;

  const baselinePlan = BASELINE_EXECUTION_PLAN;
  const baselineEval = evaluateExecutionPlan(state, baselinePlan);
  liveTotal += baselineEval.liveCpuTelemetryMs.totalMs;
  evaluations += 1;

  let incumbentPlan = baselinePlan;
  let incumbentEval = baselineEval;
  const history: ResidualRecord[] = [];
  const exhausted: PlanParameter[] = [];
  const trace: StepTraceEntry[] = [];
  let allExact = baselineEval.exactnessVerified;
  let monotoneHeld = true;

  for (let t = 0; t < iterations; t++) {
    const proposal = selfResidualUpdate(
        state,
        incumbentPlan,
        incumbentEval.deterministicCostUnits,
        history,
        exhausted,
      );
    const candidatePlan = options.proposalOverride
      ? options.proposalOverride(t, incumbentPlan, proposal)
      : proposal.candidatePlan;
    const before = incumbentEval.deterministicCostUnits.totalJ;
    let candidateEval: PlanEvaluation | null = null;
    let decision: MonotoneGateDecision;
    try {
      candidateEval = evaluateExecutionPlan(state, candidatePlan);
      liveTotal += candidateEval.liveCpuTelemetryMs.totalMs;
      evaluations += 1;
      decision = evaluateMonotoneGate(
        before,
        candidateEval.deterministicCostUnits.totalJ,
        candidateEval.exactnessVerified,
      );
    } catch {
      decision = {
        accepted: false,
        rejectionReason: "INVALID_CANDIDATE",
        incumbentJ: before,
        candidateJ: -1,
        exactnessVerified: false,
      };
    }
    if (decision.accepted && candidateEval) {
      incumbentPlan = candidateEval.plan;
      incumbentEval = candidateEval;
    }
    const after = incumbentEval.deterministicCostUnits.totalJ;
    // A knob that did not strictly reduce J is exhausted for this run, so self()
    // moves on to the next largest unsaturated cost term.
    if (proposal.proposedParameter && !(decision.accepted && after < before)) {
      exhausted.push(proposal.proposedParameter);
    }
    if (after > before) monotoneHeld = false;
    allExact = allExact && incumbentEval.exactnessVerified;
    history.push({
      step: t,
      dominantTerm: proposal.dominantTerm,
      residuals: proposal.residuals,
      proposedParameter: proposal.proposedParameter,
    });
    trace.push({
      step: t,
      incumbentJBefore: before,
      candidatePlan: Object.freeze({ ...candidatePlan }),
      candidateJ: candidateEval ? candidateEval.deterministicCostUnits.totalJ : -1,
      dominantTerm: proposal.dominantTerm,
      proposedParameter: proposal.proposedParameter,
      residuals: proposal.residuals,
      exactnessVerified: candidateEval ? candidateEval.exactnessVerified : false,
      accepted: decision.accepted,
      rejectionReason: decision.rejectionReason,
      incumbentJAfter: after,
      monotoneHeld: after <= before,
    });
  }

  const baselineJ = baselineEval.deterministicCostUnits.totalJ;
  const finalJ = incumbentEval.deterministicCostUnits.totalJ;
  const hashedPayload = {
    schemaVersion: M253_ARTIFACT_SCHEMA,
    milestone: M253_MILESTONE,
    stateSignatureSha256: baselineEval.stateSignatureSha256,
    workloadClass: state.workloadClass,
    normalizedState11D: normalizeWorkloadState11D(state),
    baselinePlan,
    acceptedPlan: incumbentPlan,
    baselineJ,
    finalJ,
    baselineBreakdown: baselineEval.deterministicCostUnits,
    finalBreakdown: incumbentEval.deterministicCostUnits,
    deterministicCostReductionRatio: baselineJ > 0 ? roundTo((baselineJ - finalJ) / baselineJ, 9) : 0,
    deterministicCostReductionLabel: "DETERMINISTIC_CPU_HARNESS_MODEL_UNIT_DELTA" as const,
    monotoneInvariantHeld: monotoneHeld,
    exactnessVerified: allExact,
    acceptedOutputDigestSha256: incumbentEval.outputDigestSha256,
    referenceDigestSha256: baselineEval.referenceDigestSha256,
    iterations,
    stepTrace: trace,
    commercialPosture: M253_COMMERCIAL_POSTURE,
    canonicalAnchors: {
      archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    },
    honestyFooter: M253_HONESTY_FOOTER,
  };
  return {
    ...hashedPayload,
    artifactDigestSha256: hashOf(hashedPayload),
    liveCpuRunSummary: {
      substrate: "CPU_LIVE",
      evaluations,
      totalLiveMs: liveTotal,
      note: "Live host CPU wall-clock telemetry; excluded from artifactDigestSha256.",
    },
  };
}

// ---------------------------------------------------------------------------
// Harness manifest across the 4 canonical workload classes
// ---------------------------------------------------------------------------

export interface HarnessManifest {
  readonly contract: typeof M253_CONTRACT;
  readonly milestone: "M253";
  readonly firstVertical: "COMPUTE_SILICON";
  readonly planes: readonly ProductionPlaneEntry[];
  readonly artifacts: readonly VerifiedOptimizationArtifact[];
  readonly commercialPosture: CommercialPosture;
  readonly honestyFooter: string;
  readonly harnessManifestSha256: string;
}

export function runProductionExecutionHarness(iterations = DEFAULT_RECURSIVE_ITERATIONS): HarnessManifest {
  const artifacts = WORKLOAD_CLASSES.map((cls) =>
    runRecursiveCostReduction(CANONICAL_WORKLOAD_SEEDS[cls], { iterations }),
  );
  const manifestPayload = {
    contract: M253_CONTRACT,
    milestone: M253_MILESTONE,
    planes: PRODUCTION_INFRASTRUCTURE_PLANES,
    artifactDigests: artifacts.map((a) => a.artifactDigestSha256),
    stateSignatures: artifacts.map((a) => a.stateSignatureSha256),
    honestyFooter: M253_HONESTY_FOOTER,
  };
  return {
    contract: M253_CONTRACT,
    milestone: M253_MILESTONE,
    firstVertical: M253_FIRST_VERTICAL,
    planes: PRODUCTION_INFRASTRUCTURE_PLANES,
    artifacts,
    commercialPosture: M253_COMMERCIAL_POSTURE,
    honestyFooter: M253_HONESTY_FOOTER,
    harnessManifestSha256: hashOf(manifestPayload),
  };
}

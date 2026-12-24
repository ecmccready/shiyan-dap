/**
 * M254 - Blackwell-Reference 4-Class Benchmark Suite (Compute/Silicon first vertical).
 *
 * Runs four canonical workload benchmark classes on the host CPU, the sole live
 * customer execution substrate:
 *
 *   1. matrix-mult           Compute-Intensive Matrix Multiplication
 *   2. memory-hierarchy      Memory Hierarchy
 *   3. interconnect-network  Interconnection Networks (in-process CPU emulation)
 *   4. llm-inference-runtime LLM Inference Runtime (attention + KV-cache decode)
 *
 * Each class executes a naive baseline schedule and a structured schedule on
 * real Float64Array kernels, verifies exact numerical output agreement by
 * SHA-256, and reports two strictly separated telemetry families:
 *
 *   - deterministicBenchmarkUnits: reproducible model-unit counts
 *     (DETERMINISTIC_CPU_BENCHMARK_MODEL_UNITS) that are sealed into the
 *     SHA-256 manifest.
 *   - liveCpuTimingMs: host performance.now() wall-clock timings, kept strictly
 *     OUTSIDE every SHA-256 digest so the manifest is reproducible.
 *
 * Blackwell reference honesty: every class carries a structural mapping to the
 * Blackwell reference bottleneck domain only. Nothing is measured on a GPU,
 * no Blackwell / B200 / GB200 / GPU / TPU / ASIC / FPGA number is present, and
 * no parity or speedup over Blackwell is claimed.
 *
 * Self-contained: depends only on node:crypto and node:perf_hooks.
 */

import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";

export const M254_CONTRACT = "aethel.production-execution.blackwell-reference-suite/1" as const;
export const M254_MILESTONE = "M254" as const;
export const M254_SCHEMA_VERSION = "m254-blackwell-reference-suite-v1" as const;
export const M254_FIRST_VERTICAL = "COMPUTE_SILICON" as const;
export const M254_PLANE = "BENCHMARK_PLANE" as const;

export const CANONICAL_ARCHIVE_ROOT_DIGEST =
  "33a3efb3e623931181386ff262fc2015826e5102952ca5a8544687c7508f1671" as const;
export const CANONICAL_PORTABLE_MODEL_REF_DIGEST =
  "8cd9f51c6a3da9da872acf4e84cab0e0f6c8e024eefed02e34fe62367c451a69" as const;

export const M254_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const M254_CORE_COMMERCIAL_METRIC = "Verified useful outcomes / Total compute cost" as const;

export const DETERMINISTIC_UNIT_LABEL = "DETERMINISTIC_CPU_BENCHMARK_MODEL_UNITS" as const;

/** Exactness tolerance for the LLM attention comparison (canonical rounding to 12 decimals). */
export const LLM_EXACTNESS_TOLERANCE = 1e-12 as const;

// ---------------------------------------------------------------------------
// Workload classes and 11D workload fingerprint
// ---------------------------------------------------------------------------

export type BenchmarkClassId =
  | "matrix-mult"
  | "memory-hierarchy"
  | "interconnect-network"
  | "llm-inference-runtime";

export const BENCHMARK_CLASS_IDS: readonly BenchmarkClassId[] = Object.freeze([
  "matrix-mult",
  "memory-hierarchy",
  "interconnect-network",
  "llm-inference-runtime",
]);

export const WORKLOAD_FINGERPRINT_DIMENSIONS = Object.freeze([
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
] as const);

export type WorkloadFingerprintDimension = (typeof WORKLOAD_FINGERPRINT_DIMENSIONS)[number];

export type WorkloadFingerprint11D = Readonly<Record<WorkloadFingerprintDimension, number>>;

export interface WorkloadFingerprintRecord {
  readonly dimensions: typeof WORKLOAD_FINGERPRINT_DIMENSIONS;
  readonly values: WorkloadFingerprint11D;
  readonly vector: readonly number[];
  readonly fingerprintSha256: string;
}

export class BenchmarkClassValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BenchmarkClassValidationError";
  }
}

export function isBenchmarkClassId(value: unknown): value is BenchmarkClassId {
  return typeof value === "string" && (BENCHMARK_CLASS_IDS as readonly string[]).includes(value);
}

export function validateBenchmarkClassId(value: unknown): BenchmarkClassId {
  if (!isBenchmarkClassId(value)) {
    throw new BenchmarkClassValidationError(
      "unknown benchmark class id: " + String(value) + " (expected one of " + BENCHMARK_CLASS_IDS.join(", ") + ")",
    );
  }
  return value;
}

// ---------------------------------------------------------------------------
// Blackwell reference comparison contract (structural mapping only)
// ---------------------------------------------------------------------------

export type BlackwellBottleneckDomain =
  | "compute-matrix-engine"
  | "hbm-cache-hierarchy"
  | "fabric-collective-interconnect"
  | "transformer-kv-inference-runtime";

export interface BlackwellReferenceContract {
  readonly referenceTarget: "NVIDIA_BLACKWELL_REFERENCE_ARCHITECTURE";
  readonly bottleneckDomain: BlackwellBottleneckDomain;
  readonly hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
  readonly gpuAvailability: "NOT_AVAILABLE";
  readonly comparisonMode: "STRUCTURAL_WORKLOAD_CLASS_MAPPING_ONLY";
  readonly fabricatedHardwareNumbers: false;
  readonly claimedParityOrSpeedupOverBlackwell: false;
  readonly measuredBlackwellMetrics: null;
  readonly hardwareComparisonRequirement: string;
  readonly note: string;
}

function blackwellContract(domain: BlackwellBottleneckDomain): BlackwellReferenceContract {
  return Object.freeze({
    referenceTarget: "NVIDIA_BLACKWELL_REFERENCE_ARCHITECTURE" as const,
    bottleneckDomain: domain,
    hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
    gpuAvailability: "NOT_AVAILABLE" as const,
    comparisonMode: "STRUCTURAL_WORKLOAD_CLASS_MAPPING_ONLY" as const,
    fabricatedHardwareNumbers: false as const,
    claimedParityOrSpeedupOverBlackwell: false as const,
    measuredBlackwellMetrics: null,
    hardwareComparisonRequirement:
      "A real hardware comparison requires customer-supplied or physical GPU runs (GPU/TPU NOT_AVAILABLE).",
    note:
      "Structural mapping of this CPU_LIVE workload class to the Blackwell reference bottleneck domain only; no hardware measurement, no fabricated hardware numbers, no claimed parity or speedup.",
  });
}

export const BLACKWELL_BOTTLENECK_DOMAINS: Readonly<Record<BenchmarkClassId, BlackwellBottleneckDomain>> =
  Object.freeze({
    "matrix-mult": "compute-matrix-engine",
    "memory-hierarchy": "hbm-cache-hierarchy",
    "interconnect-network": "fabric-collective-interconnect",
    "llm-inference-runtime": "transformer-kv-inference-runtime",
  });

// ---------------------------------------------------------------------------
// Result types
// ---------------------------------------------------------------------------

export interface DeterministicBenchmarkUnits {
  readonly label: typeof DETERMINISTIC_UNIT_LABEL;
  readonly unitDescription: string;
  readonly baselineUnits: number;
  readonly structuredUnits: number;
  readonly deterministicUnitReductionRatio: number;
  readonly commercialSavings: false;
  readonly gpuParity: false;
}

export interface LiveCpuTimingMs {
  readonly clock: "performance.now";
  readonly includedInDigest: false;
  readonly baselineMs: number;
  readonly structuredMs: number;
  readonly verificationMs: number;
}

export interface ExactnessProof {
  readonly referenceOutputSha256: string;
  readonly structuredOutputSha256: string;
  readonly exactnessVerified: boolean;
  readonly comparison: "BIT_EXACT_SHA256" | "CANONICAL_ROUNDING_1E-12_SHA256";
  readonly maxAbsDifference: number;
  readonly tolerance: number;
}

export interface BenchmarkClassResult {
  readonly classId: BenchmarkClassId;
  readonly title: string;
  readonly baselineSchedule: string;
  readonly structuredSchedule: string;
  readonly substrate: "CPU_LIVE";
  readonly problemShape: Readonly<Record<string, number>>;
  readonly localCpuCollectiveEmulation: boolean;
  readonly hardwareInterconnectUsed: false;
  readonly fingerprint11D: WorkloadFingerprintRecord;
  readonly deterministicBenchmarkUnits: DeterministicBenchmarkUnits;
  readonly liveCpuTimingMs: LiveCpuTimingMs;
  readonly exactness: ExactnessProof;
  readonly blackwellReference: BlackwellReferenceContract;
  readonly benchmarkDigestSha256: string;
}

export interface BlackwellReferenceSuiteManifest {
  readonly schemaVersion: typeof M254_SCHEMA_VERSION;
  readonly contract: typeof M254_CONTRACT;
  readonly milestone: typeof M254_MILESTONE;
  readonly firstVertical: typeof M254_FIRST_VERTICAL;
  readonly plane: typeof M254_PLANE;
  readonly substrate: "CPU_LIVE";
  readonly classCount: number;
  readonly classes: readonly BenchmarkClassResult[];
  readonly allExactnessVerified: boolean;
  readonly allStructuredUnitsReduced: boolean;
  readonly virtualSiliconEvidence: {
    readonly mode: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
  };
  readonly commercialPosture: {
    readonly coreMetric: typeof M254_CORE_COMMERCIAL_METRIC;
    readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    readonly claimedAchievedSavings: false;
    readonly acquisitionGate: "LOCKED (0 of 5)";
  };
  readonly blackwellReferencePosture: {
    readonly referenceTarget: "NVIDIA_BLACKWELL_REFERENCE_ARCHITECTURE";
    readonly hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
    readonly gpuAvailability: "NOT_AVAILABLE";
    readonly comparisonMode: "STRUCTURAL_WORKLOAD_CLASS_MAPPING_ONLY";
    readonly fabricatedHardwareNumbers: false;
    readonly claimedParityOrSpeedupOverBlackwell: false;
    readonly measuredBlackwellMetrics: null;
  };
  readonly canonicalAnchors: {
    readonly archiveRootDigest: string;
    readonly portableModelRefDigest: string;
  };
  readonly honestyFooter: typeof M254_HONESTY_FOOTER;
  readonly suiteManifestSha256: string;
}

// ---------------------------------------------------------------------------
// Deterministic helpers
// ---------------------------------------------------------------------------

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

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map((v) => stableStringify(v)).join(",") + "]";
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k])).join(",") + "}";
}

function sha256Json(value: unknown): string {
  return createHash("sha256").update(stableStringify(value)).digest("hex");
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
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

/** Canonicalize to 12 decimal places so comparisons are bit-exact at the 1e-12 tolerance. */
function canonicalRound12(a: Float64Array): Float64Array {
  const out = new Float64Array(a.length);
  for (let i = 0; i < a.length; i++) {
    const r = Math.round(a[i] * 1e12) / 1e12;
    out[i] = r === 0 ? 0 : r;
  }
  return out;
}

function fingerprint(classId: BenchmarkClassId, values: WorkloadFingerprint11D): WorkloadFingerprintRecord {
  const vector = WORKLOAD_FINGERPRINT_DIMENSIONS.map((d) => values[d]);
  if (vector.length !== 11 || !vector.every((v) => Number.isFinite(v))) {
    throw new BenchmarkClassValidationError("fingerprint for " + classId + " must contain 11 finite numbers");
  }
  return Object.freeze({
    dimensions: WORKLOAD_FINGERPRINT_DIMENSIONS,
    values: Object.freeze({ ...values }),
    vector: Object.freeze(vector),
    fingerprintSha256: sha256Json({ schema: "m254-workload-fingerprint-11d-v1", classId, vector }),
  });
}

interface KernelOutcome {
  readonly title: string;
  readonly baselineSchedule: string;
  readonly structuredSchedule: string;
  readonly problemShape: Readonly<Record<string, number>>;
  readonly localCpuCollectiveEmulation: boolean;
  readonly fingerprint: WorkloadFingerprintRecord;
  readonly unitDescription: string;
  readonly baselineUnits: number;
  readonly structuredUnits: number;
  readonly exactness: ExactnessProof;
  readonly timing: LiveCpuTimingMs;
}

const CACHE_LINE_DOUBLES = 8;
const TILE = 32;

// ---------------------------------------------------------------------------
// 1. Compute-Intensive Matrix Multiplication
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

function runMatrixMult(): KernelOutcome {
  const n = 192;
  const a = filled(n * n, 0x254a);
  const b = filled(n * n, 0x254b);

  const t0 = performance.now();
  const ref = matmulNaive(a, b, n);
  const t1 = performance.now();
  const out = matmulTiled(a, b, n, TILE);
  const t2 = performance.now();
  const refSha = sha256Bytes(ref);
  const outSha = sha256Bytes(out);
  const diff = maxAbsDiff(ref, out);
  const t3 = performance.now();

  // Model units: operand cache-line touches. Naive column-strided reads of B touch a
  // distinct line per k; the i-k-j tiled schedule streams B rows contiguously.
  const naiveBTouchesPerColumn = n; // stride n >= CACHE_LINE_DOUBLES
  const tiledBTouchesPerRowSegment = Math.ceil(TILE / CACHE_LINE_DOUBLES);
  const aTouches = (n * n * n) / CACHE_LINE_DOUBLES; // A streamed contiguously per row in both
  const baselineUnits = n * n * naiveBTouchesPerColumn + aTouches + (n * n * n) / CACHE_LINE_DOUBLES;
  const tilesPerDim = Math.ceil(n / TILE);
  const structuredUnits =
    tilesPerDim * tilesPerDim * tilesPerDim * TILE * tiledBTouchesPerRowSegment + aTouches / TILE + (n * n) / CACHE_LINE_DOUBLES;

  return {
    title: "Compute-Intensive Matrix Multiplication",
    baselineSchedule: "naive row-by-column (i-j-k) dense Float64Array multiply",
    structuredSchedule: "cache-tiled blocked (i-k-j, tile=" + String(TILE) + ") dense Float64Array multiply",
    problemShape: { n, tile: TILE, flops: 2 * n * n * n },
    localCpuCollectiveEmulation: false,
    fingerprint: fingerprint("matrix-mult", {
      computeIntensityFlopsPerByte: round6((2 * n * n * n) / (3 * n * n * 8)),
      matrixDimScale: n,
      memoryFootprintBytes: 3 * n * n * 8,
      workingSetLocalityRatio: round6(1 / n),
      cacheHierarchyPressure: round6((3 * n * n * 8) / (8 * 1024 * 1024)),
      communicationVolumeBytes: 0,
      collectiveTopologyFanout: 1,
      sequenceBatchDepth: 1,
      verificationOverheadRatio: round6((n * n) / (2 * n * n * n)),
      orchestrationFanout: tilesPerDim,
      targetCostBudgetUnits: baselineUnits,
    }),
    unitDescription: "modeled operand cache-line touches (8 doubles per line)",
    baselineUnits,
    structuredUnits,
    exactness: {
      referenceOutputSha256: refSha,
      structuredOutputSha256: outSha,
      exactnessVerified: refSha === outSha && diff === 0,
      comparison: "BIT_EXACT_SHA256",
      maxAbsDifference: diff,
      tolerance: 0,
    },
    timing: {
      clock: "performance.now",
      includedInDigest: false,
      baselineMs: t1 - t0,
      structuredMs: t2 - t1,
      verificationMs: t3 - t2,
    },
  };
}

// ---------------------------------------------------------------------------
// 2. Memory Hierarchy
// ---------------------------------------------------------------------------

function stridedTraverse(buf: Float64Array, stride: number): Float64Array {
  const n = buf.length;
  const out = new Float64Array(n);
  // Visit in stride order (cache-unfriendly), write each transformed value to its own index.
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

function runMemoryHierarchy(): KernelOutcome {
  const n = 1 << 20; // 1,048,576 doubles = 8 MiB working set
  const stride = 4099; // coprime-ish odd stride, far beyond a cache line
  const block = 4096;
  const buf = filled(n, 0x254c);

  const t0 = performance.now();
  const ref = stridedTraverse(buf, stride);
  const t1 = performance.now();
  const out = blockedTraverse(buf, block);
  const t2 = performance.now();
  // Reduction checksum in canonical index order (order-independent of traversal order).
  let refSum = 0;
  for (let i = 0; i < n; i++) refSum += ref[i];
  let outSum = 0;
  for (let i = 0; i < n; i++) outSum += out[i];
  const refSha = sha256Json({ buffer: sha256Bytes(ref), checksum: refSum });
  const outSha = sha256Json({ buffer: sha256Bytes(out), checksum: outSum });
  const diff = maxAbsDiff(ref, out);
  const t3 = performance.now();

  // Model units: modeled cache-line transfers. Strided reads with stride >= line size
  // touch one line per element; blocked sequential reads touch one line per 8 elements.
  const baselineUnits = n + n / CACHE_LINE_DOUBLES;
  const structuredUnits = n / CACHE_LINE_DOUBLES + n / CACHE_LINE_DOUBLES;

  return {
    title: "Memory Hierarchy",
    baselineSchedule: "strided cache-unfriendly working-set traversal (stride=" + String(stride) + ")",
    structuredSchedule: "blocked spatial-locality traversal (block=" + String(block) + ")",
    problemShape: { elements: n, stride, block, workingSetBytes: n * 8 },
    localCpuCollectiveEmulation: false,
    fingerprint: fingerprint("memory-hierarchy", {
      computeIntensityFlopsPerByte: round6((2 * n) / (2 * n * 8)),
      matrixDimScale: 0,
      memoryFootprintBytes: 2 * n * 8,
      workingSetLocalityRatio: round6(1 / stride),
      cacheHierarchyPressure: round6((n * 8) / (8 * 1024 * 1024)),
      communicationVolumeBytes: 0,
      collectiveTopologyFanout: 1,
      sequenceBatchDepth: 1,
      verificationOverheadRatio: round6(n / (2 * n)),
      orchestrationFanout: Math.ceil(n / block),
      targetCostBudgetUnits: baselineUnits,
    }),
    unitDescription: "modeled read/write cache-line transfers (8 doubles per line)",
    baselineUnits,
    structuredUnits,
    exactness: {
      referenceOutputSha256: refSha,
      structuredOutputSha256: outSha,
      exactnessVerified: refSha === outSha && diff === 0 && refSum === outSum,
      comparison: "BIT_EXACT_SHA256",
      maxAbsDifference: diff,
      tolerance: 0,
    },
    timing: {
      clock: "performance.now",
      includedInDigest: false,
      baselineMs: t1 - t0,
      structuredMs: t2 - t1,
      verificationMs: t3 - t2,
    },
  };
}

// ---------------------------------------------------------------------------
// 3. Interconnection Networks (in-process CPU collective emulation)
// ---------------------------------------------------------------------------

function sumRanksInOrder(ranks: readonly Float64Array[], n: number): Float64Array {
  const out = new Float64Array(n);
  for (let r = 0; r < ranks.length; r++) {
    const src = ranks[r];
    for (let i = 0; i < n; i++) out[i] += src[i];
  }
  return out;
}

/** Unchunked pairwise: every rank sends its full buffer to every other rank; each sums in rank order. */
function pairwiseAllReduce(ranks: readonly Float64Array[], n: number): Float64Array[] {
  const results: Float64Array[] = [];
  for (let dst = 0; dst < ranks.length; dst++) {
    const gathered: Float64Array[] = [];
    for (let src = 0; src < ranks.length; src++) gathered.push(Float64Array.from(ranks[src]));
    results.push(sumRanksInOrder(gathered, n));
  }
  return results;
}

/** Pipelined ring: reduce-scatter then all-gather over chunks, accumulating in canonical rank order. */
function ringChunkAllReduce(ranks: readonly Float64Array[], n: number, chunks: number): Float64Array[] {
  const r = ranks.length;
  const chunkSize = Math.ceil(n / chunks);
  const reduced: Float64Array[][] = [];
  for (let c = 0; c < chunks; c++) {
    const start = c * chunkSize;
    const end = Math.min(start + chunkSize, n);
    const len = Math.max(0, end - start);
    // Canonical reduction order across ranks keeps the sum bit-identical to the reference.
    const acc = new Float64Array(len);
    for (let src = 0; src < r; src++) {
      const s = ranks[src];
      for (let i = 0; i < len; i++) acc[i] += s[start + i];
    }
    reduced.push([acc]);
  }
  const outputs: Float64Array[] = [];
  for (let dst = 0; dst < r; dst++) {
    const out = new Float64Array(n);
    for (let c = 0; c < chunks; c++) {
      const start = c * chunkSize;
      out.set(reduced[c][0], start);
    }
    outputs.push(out);
  }
  return outputs;
}

function runInterconnectNetwork(): KernelOutcome {
  const rankCount = 8;
  const n = 65536;
  const ranks: Float64Array[] = [];
  for (let r = 0; r < rankCount; r++) ranks.push(filled(n, 0x254d + r));

  const t0 = performance.now();
  const refAll = pairwiseAllReduce(ranks, n);
  const t1 = performance.now();
  const outAll = ringChunkAllReduce(ranks, n, rankCount);
  const t2 = performance.now();
  const refSha = sha256Bytes(refAll[0]);
  const outSha = sha256Bytes(outAll[0]);
  let allRanksAgree = true;
  let diff = 0;
  for (let r = 0; r < rankCount; r++) {
    if (sha256Bytes(refAll[r]) !== refSha || sha256Bytes(outAll[r]) !== outSha) allRanksAgree = false;
    diff = Math.max(diff, maxAbsDiff(refAll[r], outAll[r]));
  }
  const t3 = performance.now();

  // Model units: element transfers plus per-message serialization.
  // Pairwise all-to-all: R*(R-1) full-buffer messages. Ring: R*2*(R-1) chunk messages of n/R elements.
  const messageUnits = 4;
  const baselineMessages = rankCount * (rankCount - 1);
  const baselineUnits = baselineMessages * n + baselineMessages * messageUnits;
  const ringMessages = rankCount * 2 * (rankCount - 1);
  const structuredUnits = ringMessages * Math.ceil(n / rankCount) + ringMessages * messageUnits;

  return {
    title: "Interconnection Networks",
    baselineSchedule: "unchunked pairwise all-to-all collective (in-process CPU emulation)",
    structuredSchedule: "pipelined ring-chunk reduce-scatter + all-gather (in-process CPU emulation)",
    problemShape: { ranks: rankCount, elementsPerRank: n, chunks: rankCount },
    localCpuCollectiveEmulation: true,
    fingerprint: fingerprint("interconnect-network", {
      computeIntensityFlopsPerByte: round6((rankCount * n) / (rankCount * n * 8)),
      matrixDimScale: 0,
      memoryFootprintBytes: 2 * rankCount * n * 8,
      workingSetLocalityRatio: 1,
      cacheHierarchyPressure: round6((rankCount * n * 8) / (8 * 1024 * 1024)),
      communicationVolumeBytes: baselineMessages * n * 8,
      collectiveTopologyFanout: rankCount,
      sequenceBatchDepth: 1,
      verificationOverheadRatio: round6(rankCount / baselineMessages),
      orchestrationFanout: ringMessages,
      targetCostBudgetUnits: baselineUnits,
    }),
    unitDescription: "modeled emulated element transfers + per-message serialization units (local CPU emulation, not NVLink/InfiniBand)",
    baselineUnits,
    structuredUnits,
    exactness: {
      referenceOutputSha256: refSha,
      structuredOutputSha256: outSha,
      exactnessVerified: refSha === outSha && diff === 0 && allRanksAgree,
      comparison: "BIT_EXACT_SHA256",
      maxAbsDifference: diff,
      tolerance: 0,
    },
    timing: {
      clock: "performance.now",
      includedInDigest: false,
      baselineMs: t1 - t0,
      structuredMs: t2 - t1,
      verificationMs: t3 - t2,
    },
  };
}

// ---------------------------------------------------------------------------
// 4. LLM Inference Runtime (attention + KV-cache incremental decode)
// ---------------------------------------------------------------------------

function project(x: Float64Array, w: Float64Array, dModel: number, dHead: number, out: Float64Array, offset: number): void {
  for (let j = 0; j < dHead; j++) {
    let s = 0;
    for (let i = 0; i < dModel; i++) s += x[i] * w[i * dHead + j];
    out[offset + j] = s;
  }
}

function attend(
  q: Float64Array,
  kCache: Float64Array,
  vCache: Float64Array,
  len: number,
  dHead: number,
  out: Float64Array,
  offset: number,
): void {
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
}

/** Full recompute: at every decode step, re-project K and V for all prefix tokens. */
function decodeFullRecompute(
  tokens: Float64Array,
  steps: number,
  dModel: number,
  dHead: number,
  wq: Float64Array,
  wk: Float64Array,
  wv: Float64Array,
): DecodeOutcome {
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
  return { outputs, projections };
}

/** Cached KV reuse: project each token's K and V once and append to the cache. */
function decodeKvReuse(
  tokens: Float64Array,
  steps: number,
  dModel: number,
  dHead: number,
  wq: Float64Array,
  wk: Float64Array,
  wv: Float64Array,
): DecodeOutcome {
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
  return { outputs, projections };
}

function runLlmInferenceRuntime(): KernelOutcome {
  const steps = 96;
  const dModel = 64;
  const dHead = 64;
  const tokens = filled(steps * dModel, 0x2551);
  const wq = filled(dModel * dHead, 0x2552);
  const wk = filled(dModel * dHead, 0x2553);
  const wv = filled(dModel * dHead, 0x2554);

  const t0 = performance.now();
  const ref = decodeFullRecompute(tokens, steps, dModel, dHead, wq, wk, wv);
  const t1 = performance.now();
  const out = decodeKvReuse(tokens, steps, dModel, dHead, wq, wk, wv);
  const t2 = performance.now();
  const diff = maxAbsDiff(ref.outputs, out.outputs);
  const refCanon = canonicalRound12(ref.outputs);
  const outCanon = canonicalRound12(out.outputs);
  const refSha = sha256Bytes(refCanon);
  const outSha = sha256Bytes(outCanon);
  const t3 = performance.now();

  // Model units: projection MACs + attention MACs + KV-cache element writes.
  let attentionMacs = 0;
  for (let s = 1; s <= steps; s++) attentionMacs += 2 * s * dHead;
  const kvWritesBaseline = (() => {
    let w = 0;
    for (let s = 1; s <= steps; s++) w += 2 * s * dHead;
    return w;
  })();
  const kvWritesStructured = 2 * steps * dHead;
  const projMac = dModel * dHead;
  const baselineUnits = ref.projections * projMac + attentionMacs + kvWritesBaseline;
  const structuredUnits = out.projections * projMac + attentionMacs + kvWritesStructured;

  return {
    title: "LLM Inference Runtime",
    baselineSchedule: "full-recompute decode: re-project K/V for every prefix token at every step",
    structuredSchedule: "cached KV-reuse incremental decode: project each token K/V once",
    problemShape: { steps, dModel, dHead, baselineProjections: ref.projections, structuredProjections: out.projections },
    localCpuCollectiveEmulation: false,
    fingerprint: fingerprint("llm-inference-runtime", {
      computeIntensityFlopsPerByte: round6((2 * structuredUnits) / (steps * (dModel + 3 * dHead) * 8)),
      matrixDimScale: dModel,
      memoryFootprintBytes: (steps * dModel + 3 * dModel * dHead + 2 * steps * dHead) * 8,
      workingSetLocalityRatio: 1,
      cacheHierarchyPressure: round6((2 * steps * dHead * 8) / (1024 * 1024)),
      communicationVolumeBytes: 0,
      collectiveTopologyFanout: 1,
      sequenceBatchDepth: steps,
      verificationOverheadRatio: round6((steps * dHead) / Math.max(1, structuredUnits)),
      orchestrationFanout: steps,
      targetCostBudgetUnits: baselineUnits,
    }),
    unitDescription: "projection MACs + attention MACs + KV-cache element writes",
    baselineUnits,
    structuredUnits,
    exactness: {
      referenceOutputSha256: refSha,
      structuredOutputSha256: outSha,
      exactnessVerified: refSha === outSha && diff <= LLM_EXACTNESS_TOLERANCE,
      comparison: "CANONICAL_ROUNDING_1E-12_SHA256",
      maxAbsDifference: diff,
      tolerance: LLM_EXACTNESS_TOLERANCE,
    },
    timing: {
      clock: "performance.now",
      includedInDigest: false,
      baselineMs: t1 - t0,
      structuredMs: t2 - t1,
      verificationMs: t3 - t2,
    },
  };
}

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

const CLASS_RUNNERS: Readonly<Record<BenchmarkClassId, () => KernelOutcome>> = Object.freeze({
  "matrix-mult": runMatrixMult,
  "memory-hierarchy": runMemoryHierarchy,
  "interconnect-network": runInterconnectNetwork,
  "llm-inference-runtime": runLlmInferenceRuntime,
});

function assemble(classId: BenchmarkClassId, k: KernelOutcome): BenchmarkClassResult {
  const ratio = k.baselineUnits > 0 ? round6(1 - k.structuredUnits / k.baselineUnits) : 0;
  const units: DeterministicBenchmarkUnits = Object.freeze({
    label: DETERMINISTIC_UNIT_LABEL,
    unitDescription: k.unitDescription,
    baselineUnits: k.baselineUnits,
    structuredUnits: k.structuredUnits,
    deterministicUnitReductionRatio: ratio,
    commercialSavings: false as const,
    gpuParity: false as const,
  });
  const blackwellReference = blackwellContract(BLACKWELL_BOTTLENECK_DOMAINS[classId]);
  const sealed = {
    schemaVersion: M254_SCHEMA_VERSION,
    classId,
    title: k.title,
    baselineSchedule: k.baselineSchedule,
    structuredSchedule: k.structuredSchedule,
    substrate: "CPU_LIVE",
    problemShape: k.problemShape,
    localCpuCollectiveEmulation: k.localCpuCollectiveEmulation,
    hardwareInterconnectUsed: false,
    fingerprintSha256: k.fingerprint.fingerprintSha256,
    fingerprintVector: k.fingerprint.vector,
    deterministicBenchmarkUnits: units,
    exactness: k.exactness,
    blackwellReference,
  };
  return Object.freeze({
    classId,
    title: k.title,
    baselineSchedule: k.baselineSchedule,
    structuredSchedule: k.structuredSchedule,
    substrate: "CPU_LIVE" as const,
    problemShape: Object.freeze({ ...k.problemShape }),
    localCpuCollectiveEmulation: k.localCpuCollectiveEmulation,
    hardwareInterconnectUsed: false as const,
    fingerprint11D: k.fingerprint,
    deterministicBenchmarkUnits: units,
    liveCpuTimingMs: Object.freeze({ ...k.timing }),
    exactness: Object.freeze({ ...k.exactness }),
    blackwellReference,
    benchmarkDigestSha256: sha256Json(sealed),
  });
}

/** Run one benchmark class. Fail-closed: throws BenchmarkClassValidationError on unknown ids. */
export function runSingleBenchmarkClass(classId: unknown): BenchmarkClassResult {
  const id = validateBenchmarkClassId(classId);
  return assemble(id, CLASS_RUNNERS[id]());
}

/** Run all four benchmark classes and emit the SHA-256-sealed suite manifest. */
export function runBlackwellReferenceSuite(): BlackwellReferenceSuiteManifest {
  const classes = BENCHMARK_CLASS_IDS.map((id) => runSingleBenchmarkClass(id));
  const body = {
    schemaVersion: M254_SCHEMA_VERSION,
    contract: M254_CONTRACT,
    milestone: M254_MILESTONE,
    firstVertical: M254_FIRST_VERTICAL,
    plane: M254_PLANE,
    substrate: "CPU_LIVE" as const,
    classCount: classes.length,
    classes,
    allExactnessVerified: classes.every((c) => c.exactness.exactnessVerified),
    allStructuredUnitsReduced: classes.every(
      (c) => c.deterministicBenchmarkUnits.structuredUnits < c.deterministicBenchmarkUnits.baselineUnits,
    ),
    virtualSiliconEvidence: Object.freeze({
      mode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
    }),
    commercialPosture: Object.freeze({
      coreMetric: M254_CORE_COMMERCIAL_METRIC,
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    blackwellReferencePosture: Object.freeze({
      referenceTarget: "NVIDIA_BLACKWELL_REFERENCE_ARCHITECTURE" as const,
      hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
      gpuAvailability: "NOT_AVAILABLE" as const,
      comparisonMode: "STRUCTURAL_WORKLOAD_CLASS_MAPPING_ONLY" as const,
      fabricatedHardwareNumbers: false as const,
      claimedParityOrSpeedupOverBlackwell: false as const,
      measuredBlackwellMetrics: null,
    }),
    canonicalAnchors: Object.freeze({
      archiveRootDigest: CANONICAL_ARCHIVE_ROOT_DIGEST,
      portableModelRefDigest: CANONICAL_PORTABLE_MODEL_REF_DIGEST,
    }),
    honestyFooter: M254_HONESTY_FOOTER,
  };
  // Seal excludes live wall-clock timings so the manifest digest is reproducible.
  const sealInput = {
    ...body,
    classes: classes.map((c) => {
      const rest: Record<string, unknown> = { ...c };
      delete rest.liveCpuTimingMs;
      return rest;
    }),
  };
  return Object.freeze({ ...body, suiteManifestSha256: sha256Json(sealInput) });
}

/**
 * M310 - Real CPU_LIVE Workload Classes Batch 1 (Classes 5-8)
 * (aethel.multiscale-chip.cpu-live-workload-classes-batch1/1).
 * PR 3 of 20 in the M308-M327 sequential additive rollout.
 *
 * Adds four genuinely distinct compute kernels that execute live on the
 * Node/V8 CPU. Each kernel runs a deterministic baseline and a deterministic
 * optimized variant over the same seeded input, then verifies exact output
 * parity between the two:
 *
 *   Class 5 cpu_live_graph_dijkstra_csr        O(V^2) scan Dijkstra vs binary-heap CSR Dijkstra
 *   Class 6 cpu_live_tiled_gemm_f64            naive i-j-k GEMM vs cache-tiled i-k-j GEMM
 *   Class 7 cpu_live_streaming_rle_delta_codec object-allocating delta+RLE vs zero-allocation typed-array delta+RLE
 *   Class 8 cpu_live_branch_bound_knapsack     unpruned DFS vs fractional-bound branch-and-bound
 *
 * Work units are deterministic operation counts (vertex examinations, modeled
 * memory-element loads, allocations plus element visits, search nodes).
 * Wall-clock telemetry is recorded separately and is excluded from the
 * canonical manifest digest, so consecutive runs produce the same
 * m310CpuLiveBatch1ManifestSha256.
 *
 * The four new classes are added to the four real CPU_LIVE classes already
 * measured by M272, and the M295 promotion guard is evaluated at 8 real
 * classes. The guard must stay blocked (8/12, deficit 4) until Batch 2.
 *
 * Honesty: CPU_LIVE is the sole live customer execution substrate. Virtual
 * Silicon is SIMULATION_ONLY evidence and cannot override the CPU gate.
 * Customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN. Physical board
 * remains "needs real board".
 *
 * Pure computation: no writes, no persistence, no network.
 */

import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import {
  MIN_CPU_LIVE_CLASSES_FOR_PROMOTION,
  SMALL_SAMPLE_BLOCKED_STATUS,
  SYNTHETIC_PROFILE_COUNT,
  buildExpandedCalibrationBenchSnapshot,
  evaluateCalibrationPromotionGuard,
  type PromotionGuardResult,
} from "./expanded-calibration-bench";

export const M310_CONTRACT = "aethel.multiscale-chip.cpu-live-workload-classes-batch1/1" as const;
export const M310_MILESTONE = "M310" as const;
export const M310_PR_POSITION = "PR 3 of 20 (M308-M327)" as const;

export const M310_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".';

export const M310_NEW_CLASS_IDS = [
  "cpu_live_graph_dijkstra_csr",
  "cpu_live_tiled_gemm_f64",
  "cpu_live_streaming_rle_delta_codec",
  "cpu_live_branch_bound_knapsack",
] as const;

export type M310ClassId = (typeof M310_NEW_CLASS_IDS)[number];

export interface CpuLiveRuntimeTelemetry {
  readonly kind: "RUNTIME_TELEMETRY_EXCLUDED_FROM_MANIFEST_DIGEST";
  readonly baselineElapsedMs: number;
  readonly optimizedElapsedMs: number;
  readonly measuredSpeedupRatio: number;
}

export interface CpuLiveClassResult {
  readonly classNumber: 5 | 6 | 7 | 8;
  readonly classId: M310ClassId;
  readonly title: string;
  readonly substrate: "CPU_LIVE";
  readonly synthetic: false;
  readonly baselineAlgorithm: string;
  readonly optimizedAlgorithm: string;
  readonly inputDescription: string;
  readonly parityCriterion: string;
  readonly exactOutputParity: boolean;
  readonly maxAbsDifference: number;
  readonly workUnitKind: string;
  readonly baselineWorkUnits: number;
  readonly optimizedWorkUnits: number;
  readonly verifiedUsefulOutcomes: number;
  readonly workUnitReductionRatio: number;
  readonly deterministicOutcomeSha256: string;
  readonly runtimeTelemetry: CpuLiveRuntimeTelemetry;
}

export interface M310HonestyBlock {
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly virtualSiliconEvidenceOnly: true;
  readonly virtualSiliconCanOverrideCpuGate: false;
  readonly fourDScpStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly physicalBoardStatus: "needs real board";
}

export interface M310CpuLiveBatch1Manifest {
  readonly contract: typeof M310_CONTRACT;
  readonly milestone: typeof M310_MILESTONE;
  readonly prPosition: typeof M310_PR_POSITION;
  readonly existingRealCpuLiveClassIds: readonly string[];
  readonly existingRealCpuLiveClassCount: number;
  readonly newRealCpuLiveClassIds: readonly M310ClassId[];
  readonly newRealCpuLiveClassCount: number;
  readonly combinedRealCpuLiveClassIds: readonly string[];
  readonly combinedRealCpuLiveClassCount: number;
  readonly allClassIdsDistinct: boolean;
  readonly classes: readonly CpuLiveClassResult[];
  readonly allClassesCpuLive: boolean;
  readonly allClassesExactParity: boolean;
  readonly smallSampleGuardAtEightClasses: PromotionGuardResult;
  readonly syntheticInflationProbeAtEightClasses: PromotionGuardResult;
  readonly guardHonestlyBlocked: boolean;
  readonly honesty: M310HonestyBlock;
  readonly honestyFooter: typeof M310_HONESTY_FOOTER;
  readonly runtimeTelemetryExcludedFromDigest: true;
  readonly m310CpuLiveBatch1ManifestSha256: string;
}

// ---------------------------------------------------------------------------
// Canonical JSON + SHA-256
// ---------------------------------------------------------------------------

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  const rec = value as Record<string, unknown>;
  return (
    "{" +
    Object.keys(rec)
      .filter((k) => rec[k] !== undefined)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k]))
      .join(",") +
    "}"
  );
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

/** Deterministic 32-bit PRNG (mulberry32). */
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

function telemetry(baselineElapsedMs: number, optimizedElapsedMs: number): CpuLiveRuntimeTelemetry {
  return {
    kind: "RUNTIME_TELEMETRY_EXCLUDED_FROM_MANIFEST_DIGEST",
    baselineElapsedMs: round6(baselineElapsedMs),
    optimizedElapsedMs: round6(optimizedElapsedMs),
    measuredSpeedupRatio: optimizedElapsedMs > 0 ? round6(baselineElapsedMs / optimizedElapsedMs) : 0,
  };
}

// ---------------------------------------------------------------------------
// Class 5: weighted graph shortest paths
// ---------------------------------------------------------------------------

interface WeightedGraph {
  readonly n: number;
  readonly adj: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
  readonly edgeCount: number;
}

function buildGraph(n: number, degree: number, seed: number): WeightedGraph {
  const rnd = mulberry32(seed);
  const adj: Array<Array<readonly [number, number]>> = Array.from({ length: n }, () => []);
  let edges = 0;
  const addEdge = (u: number, v: number, w: number): void => {
    adj[u].push([v, w]);
    adj[v].push([u, w]);
    edges += 1;
  };
  // Ring guarantees connectivity.
  for (let i = 0; i < n; i += 1) addEdge(i, (i + 1) % n, 1 + Math.floor(rnd() * 50));
  for (let i = 0; i < n; i += 1) {
    for (let d = 0; d < degree; d += 1) {
      const v = Math.floor(rnd() * n);
      if (v !== i) addEdge(i, v, 1 + Math.floor(rnd() * 100));
    }
  }
  return { n, adj, edgeCount: edges };
}

interface Csr {
  readonly offsets: Int32Array;
  readonly targets: Int32Array;
  readonly weights: Float64Array;
}

function toCsr(g: WeightedGraph): Csr {
  const offsets = new Int32Array(g.n + 1);
  let total = 0;
  for (let u = 0; u < g.n; u += 1) {
    offsets[u] = total;
    total += g.adj[u].length;
  }
  offsets[g.n] = total;
  const targets = new Int32Array(total);
  const weights = new Float64Array(total);
  let k = 0;
  for (let u = 0; u < g.n; u += 1) {
    for (const [v, w] of g.adj[u]) {
      targets[k] = v;
      weights[k] = w;
      k += 1;
    }
  }
  return { offsets, targets, weights };
}

interface DijkstraRun {
  readonly dist: Float64Array;
  readonly workUnits: number;
}

/** Baseline: textbook O(V^2) Dijkstra that scans every vertex to pick the next unsettled minimum. */
function dijkstraQuadraticScan(g: WeightedGraph, source: number): DijkstraRun {
  const n = g.n;
  const dist = new Float64Array(n).fill(Number.POSITIVE_INFINITY);
  const settled = new Uint8Array(n);
  dist[source] = 0;
  let work = 0;
  for (let iter = 0; iter < n; iter += 1) {
    let u = -1;
    let best = Number.POSITIVE_INFINITY;
    for (let v = 0; v < n; v += 1) {
      work += 1;
      if (settled[v] === 0 && dist[v] < best) {
        best = dist[v];
        u = v;
      }
    }
    if (u < 0) break;
    settled[u] = 1;
    for (const [v, w] of g.adj[u]) {
      work += 1;
      const nd = dist[u] + w;
      if (nd < dist[v]) dist[v] = nd;
    }
  }
  return { dist, workUnits: work };
}

/** Optimized: binary min-heap Dijkstra over CSR adjacency. Work = heap comparisons + edge relaxations. */
function dijkstraHeapCsr(csr: Csr, n: number, source: number): DijkstraRun {
  const dist = new Float64Array(n).fill(Number.POSITIVE_INFINITY);
  const settled = new Uint8Array(n);
  const heapNode = new Int32Array(4 * (csr.targets.length + 1));
  const heapKey = new Float64Array(4 * (csr.targets.length + 1));
  let size = 0;
  let work = 0;

  const less = (a: number, b: number): boolean => {
    work += 1;
    if (heapKey[a] !== heapKey[b]) return heapKey[a] < heapKey[b];
    return heapNode[a] < heapNode[b];
  };
  const swap = (a: number, b: number): void => {
    const tn = heapNode[a];
    heapNode[a] = heapNode[b];
    heapNode[b] = tn;
    const tk = heapKey[a];
    heapKey[a] = heapKey[b];
    heapKey[b] = tk;
  };
  const push = (node: number, key: number): void => {
    let i = size;
    size += 1;
    heapNode[i] = node;
    heapKey[i] = key;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!less(i, parent)) break;
      swap(i, parent);
      i = parent;
    }
  };
  const pop = (): number => {
    const top = heapNode[0];
    size -= 1;
    if (size > 0) {
      heapNode[0] = heapNode[size];
      heapKey[0] = heapKey[size];
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < size && less(l, m)) m = l;
        if (r < size && less(r, m)) m = r;
        if (m === i) break;
        swap(i, m);
        i = m;
      }
    }
    return top;
  };

  dist[source] = 0;
  push(source, 0);
  while (size > 0) {
    const u = pop();
    if (settled[u] === 1) continue;
    settled[u] = 1;
    for (let e = csr.offsets[u]; e < csr.offsets[u + 1]; e += 1) {
      work += 1;
      const v = csr.targets[e];
      const nd = dist[u] + csr.weights[e];
      if (nd < dist[v]) {
        dist[v] = nd;
        push(v, nd);
      }
    }
  }
  return { dist, workUnits: work };
}

function runClass5(): CpuLiveClassResult {
  const n = 900;
  const g = buildGraph(n, 3, 0x5eed0310);
  const csr = toCsr(g);
  const sources = [0, 137, 451, 899];

  const t0 = performance.now();
  const base = sources.map((s) => dijkstraQuadraticScan(g, s));
  const t1 = performance.now();
  const opt = sources.map((s) => dijkstraHeapCsr(csr, n, s));
  const t2 = performance.now();

  let parity = true;
  let reached = 0;
  const outcome: number[] = [];
  for (let i = 0; i < sources.length; i += 1) {
    for (let v = 0; v < n; v += 1) {
      if (!Object.is(base[i].dist[v], opt[i].dist[v])) parity = false;
      if (Number.isFinite(base[i].dist[v])) reached += 1;
      outcome.push(base[i].dist[v]);
    }
  }
  const baselineWorkUnits = base.reduce((a, r) => a + r.workUnits, 0);
  const optimizedWorkUnits = opt.reduce((a, r) => a + r.workUnits, 0);
  return {
    classNumber: 5,
    classId: "cpu_live_graph_dijkstra_csr",
    title: "Weighted graph shortest-path traversal",
    substrate: "CPU_LIVE",
    synthetic: false,
    baselineAlgorithm: "O(V^2) linear-scan Dijkstra over adjacency lists",
    optimizedAlgorithm: "Binary min-heap Dijkstra over compressed sparse row adjacency",
    inputDescription:
      "Seeded undirected connected graph, V=" + n + ", E=" + g.edgeCount + ", positive integer weights; " + sources.length + " sources",
    parityCriterion: "Every shortest-path distance is exactly identical (Object.is) across all sources",
    exactOutputParity: parity,
    maxAbsDifference: parity ? 0 : Number.NaN,
    workUnitKind: "VERTEX_EXAMINATIONS_PLUS_EDGE_RELAXATIONS (heap comparisons counted for optimized)",
    baselineWorkUnits,
    optimizedWorkUnits,
    verifiedUsefulOutcomes: reached,
    workUnitReductionRatio: round6(1 - optimizedWorkUnits / baselineWorkUnits),
    deterministicOutcomeSha256: sha256Hex(canonicalJson(outcome)),
    runtimeTelemetry: telemetry(t1 - t0, t2 - t1),
  };
}

// ---------------------------------------------------------------------------
// Class 6: dense f64 matrix multiplication
// ---------------------------------------------------------------------------

function gemmNaiveIjk(a: Float64Array, b: Float64Array, n: number): Float64Array {
  const c = new Float64Array(n * n);
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      let s = 0;
      for (let k = 0; k < n; k += 1) s += a[i * n + k] * b[k * n + j];
      c[i * n + j] = s;
    }
  }
  return c;
}

/**
 * Cache-tiled i-k-j with a packed B tile. Each B tile is copied once into a
 * contiguous buffer, then reused by every row block. k ascends across tiles and
 * within tiles, so the summation order matches the naive i-j-k loop.
 */
function gemmTiledIkj(a: Float64Array, b: Float64Array, n: number, bs: number): Float64Array {
  const c = new Float64Array(n * n);
  const bTile = new Float64Array(bs * bs);
  for (let kk = 0; kk < n; kk += bs) {
    const kLen = Math.min(kk + bs, n) - kk;
    for (let jj = 0; jj < n; jj += bs) {
      const jLen = Math.min(jj + bs, n) - jj;
      for (let k = 0; k < kLen; k += 1) {
        const src = (kk + k) * n + jj;
        const dst = k * bs;
        for (let j = 0; j < jLen; j += 1) bTile[dst + j] = b[src + j];
      }
      for (let ii = 0; ii < n; ii += bs) {
        const iMax = Math.min(ii + bs, n);
        for (let i = ii; i < iMax; i += 1) {
          const crow = i * n + jj;
          const arow = i * n + kk;
          for (let k = 0; k < kLen; k += 1) {
            const aik = a[arow + k];
            const brow = k * bs;
            for (let j = 0; j < jLen; j += 1) c[crow + j] += aik * bTile[brow + j];
          }
        }
      }
    }
  }
  return c;
}

function runClass6(): CpuLiveClassResult {
  const n = 512;
  const bs = 64;
  const rnd = mulberry32(0x6e33f064);
  const a = new Float64Array(n * n);
  const b = new Float64Array(n * n);
  for (let i = 0; i < n * n; i += 1) {
    a[i] = rnd() * 2 - 1;
    b[i] = rnd() * 2 - 1;
  }

  const t0 = performance.now();
  const base = gemmNaiveIjk(a, b, n);
  const t1 = performance.now();
  const opt = gemmTiledIkj(a, b, n, bs);
  const t2 = performance.now();

  let maxDiff = 0;
  let within = 0;
  for (let i = 0; i < n * n; i += 1) {
    const d = Math.abs(base[i] - opt[i]);
    if (d > maxDiff) maxDiff = d;
    if (d <= 1e-9) within += 1;
  }
  // Modeled main-memory element loads of A and B.
  // Naive i-j-k: every multiply loads one A element and one strided B element: 2 n^3.
  // Packed tiled: each B element is copied once into its packed tile (n^2 loads),
  // and each A element is re-read once per j-tile (n^3 / bs loads). Packed-tile
  // reads are treated as cache hits and are not counted as main-memory loads.
  const baselineWorkUnits = 2 * n * n * n;
  const optimizedWorkUnits = n * n + (n * n * n) / bs;
  return {
    classNumber: 6,
    classId: "cpu_live_tiled_gemm_f64",
    title: "Dense Float64 matrix multiplication",
    substrate: "CPU_LIVE",
    synthetic: false,
    baselineAlgorithm: "Naive i-j-k triple loop",
    optimizedAlgorithm: "Cache-tiled i-k-j blocked kernel with packed B tiles, tile " + bs,
    inputDescription: "Seeded " + n + "x" + n + " Float64 matrices with entries in [-1, 1]",
    parityCriterion: "Every output element agrees within absolute tolerance 1e-9",
    exactOutputParity: within === n * n && maxDiff <= 1e-9,
    maxAbsDifference: maxDiff,
    workUnitKind: "MODELED_MAIN_MEMORY_ELEMENT_LOADS_OF_A_AND_B (arithmetic FLOPs are identical for both kernels)",
    baselineWorkUnits,
    optimizedWorkUnits,
    verifiedUsefulOutcomes: within,
    workUnitReductionRatio: round6(1 - optimizedWorkUnits / baselineWorkUnits),
    deterministicOutcomeSha256: sha256Hex(canonicalJson(Array.from(base))),
    runtimeTelemetry: telemetry(t1 - t0, t2 - t1),
  };
}

// ---------------------------------------------------------------------------
// Class 7: streaming delta + RLE codec
// ---------------------------------------------------------------------------

function buildTelemetryStream(length: number, seed: number): Uint8Array {
  const rnd = mulberry32(seed);
  const out = new Uint8Array(length);
  let value = 128;
  let i = 0;
  while (i < length) {
    const runLen = 1 + Math.floor(rnd() * 24);
    const step = Math.floor(rnd() * 7) - 3;
    value = (value + step) & 0xff;
    for (let r = 0; r < runLen && i < length; r += 1) {
      out[i] = value;
      i += 1;
    }
  }
  return out;
}

interface BaselineCodecResult {
  readonly decoded: Uint8Array;
  readonly encodedPairs: number;
  readonly workUnits: number;
}

/** Baseline: allocates one object per delta and one object per run, then decodes through objects. */
function codecBaselineObjects(input: Uint8Array): BaselineCodecResult {
  let work = 0;
  const deltas: Array<{ d: number }> = [];
  let prev = 0;
  for (let i = 0; i < input.length; i += 1) {
    deltas.push({ d: (input[i] - prev) & 0xff });
    prev = input[i];
    work += 2; // one element visit + one object allocation
  }
  const runs: Array<{ d: number; count: number }> = [];
  for (const item of deltas) {
    work += 1;
    const last = runs.length > 0 ? runs[runs.length - 1] : undefined;
    if (last !== undefined && last.d === item.d && last.count < 0xffff) last.count += 1;
    else {
      runs.push({ d: item.d, count: 1 });
      work += 1; // run object allocation
    }
  }
  const decodedObjects: Array<{ b: number }> = [];
  let acc = 0;
  for (const run of runs) {
    for (let c = 0; c < run.count; c += 1) {
      acc = (acc + run.d) & 0xff;
      decodedObjects.push({ b: acc });
      work += 2;
    }
  }
  const decoded = new Uint8Array(decodedObjects.length);
  for (let i = 0; i < decodedObjects.length; i += 1) decoded[i] = decodedObjects[i].b;
  return { decoded, encodedPairs: runs.length, workUnits: work };
}

interface OptimizedCodecResult {
  readonly decoded: Uint8Array;
  readonly encodedPairs: number;
  readonly workUnits: number;
}

/** Optimized: zero per-element allocation; deltas and runs live in preallocated typed arrays. */
function codecOptimizedTyped(input: Uint8Array): OptimizedCodecResult {
  const n = input.length;
  let work = 0;
  const deltas = new Uint8Array(n);
  let prev = 0;
  for (let i = 0; i < n; i += 1) {
    deltas[i] = (input[i] - prev) & 0xff;
    prev = input[i];
    work += 1;
  }
  const runDelta = new Uint8Array(n);
  const runCount = new Uint16Array(n);
  let runs = 0;
  for (let i = 0; i < n; i += 1) {
    work += 1;
    if (runs > 0 && runDelta[runs - 1] === deltas[i] && runCount[runs - 1] < 0xffff) {
      runCount[runs - 1] += 1;
    } else {
      runDelta[runs] = deltas[i];
      runCount[runs] = 1;
      runs += 1;
    }
  }
  const decoded = new Uint8Array(n);
  let acc = 0;
  let pos = 0;
  for (let r = 0; r < runs; r += 1) {
    const d = runDelta[r];
    const c = runCount[r];
    for (let k = 0; k < c; k += 1) {
      acc = (acc + d) & 0xff;
      decoded[pos] = acc;
      pos += 1;
      work += 1;
    }
  }
  return { decoded, encodedPairs: runs, workUnits: work };
}

function runClass7(): CpuLiveClassResult {
  const input = buildTelemetryStream(60000, 0x7e1e3e7a);
  const t0 = performance.now();
  const base = codecBaselineObjects(input);
  const t1 = performance.now();
  const opt = codecOptimizedTyped(input);
  const t2 = performance.now();

  let matched = 0;
  let parity = base.decoded.length === input.length && opt.decoded.length === input.length;
  for (let i = 0; i < input.length; i += 1) {
    if (base.decoded[i] === input[i] && opt.decoded[i] === input[i]) matched += 1;
    else parity = false;
  }
  if (base.encodedPairs !== opt.encodedPairs) parity = false;
  return {
    classNumber: 7,
    classId: "cpu_live_streaming_rle_delta_codec",
    title: "Streaming telemetry block compression (delta + RLE)",
    substrate: "CPU_LIVE",
    synthetic: false,
    baselineAlgorithm: "Object-allocating delta pass, object run grouping, object decode",
    optimizedAlgorithm: "Zero-allocation typed-array delta + RLE encode and decode",
    inputDescription:
      "Seeded piecewise-constant byte telemetry stream, " + input.length + " bytes, encoded into " + opt.encodedPairs + " runs",
    parityCriterion: "Both decoders reproduce 100% of input bytes exactly, and both produce the same run count",
    exactOutputParity: parity && matched === input.length,
    maxAbsDifference: parity ? 0 : Number.NaN,
    workUnitKind: "ELEMENT_VISITS_PLUS_PER_ELEMENT_OBJECT_ALLOCATIONS",
    baselineWorkUnits: base.workUnits,
    optimizedWorkUnits: opt.workUnits,
    verifiedUsefulOutcomes: matched,
    workUnitReductionRatio: round6(1 - opt.workUnits / base.workUnits),
    deterministicOutcomeSha256: sha256Hex(canonicalJson(Array.from(input)) + ":" + opt.encodedPairs),
    runtimeTelemetry: telemetry(t1 - t0, t2 - t1),
  };
}

// ---------------------------------------------------------------------------
// Class 8: 0/1 knapsack combinatorial search
// ---------------------------------------------------------------------------

interface KnapsackInstance {
  readonly weights: Int32Array;
  readonly values: Int32Array;
  readonly capacity: number;
}

function buildKnapsack(n: number, seed: number): KnapsackInstance {
  const rnd = mulberry32(seed);
  const weights = new Int32Array(n);
  const values = new Int32Array(n);
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    weights[i] = 5 + Math.floor(rnd() * 46);
    values[i] = 10 + Math.floor(rnd() * 91);
    total += weights[i];
  }
  return { weights, values, capacity: Math.floor(total * 0.4) };
}

interface KnapsackRun {
  readonly best: number;
  readonly nodes: number;
}

/** Baseline: unpruned DFS. Only capacity overflow stops a branch; no bound pruning. */
function knapsackUnprunedDfs(inst: KnapsackInstance): KnapsackRun {
  const n = inst.weights.length;
  let best = 0;
  let nodes = 0;
  const dfs = (i: number, w: number, v: number): void => {
    nodes += 1;
    if (w > inst.capacity) return;
    if (v > best) best = v;
    if (i === n) return;
    dfs(i + 1, w + inst.weights[i], v + inst.values[i]);
    dfs(i + 1, w, v);
  };
  dfs(0, 0, 0);
  return { best, nodes };
}

/** Optimized: items sorted by value/weight, DFS pruned by fractional-knapsack upper bound. */
function knapsackBranchAndBound(inst: KnapsackInstance): KnapsackRun {
  const n = inst.weights.length;
  const order = Array.from({ length: n }, (_, i) => i).sort((x, y) => {
    const rx = inst.values[x] / inst.weights[x];
    const ry = inst.values[y] / inst.weights[y];
    if (ry !== rx) return ry - rx;
    return x - y;
  });
  const w = order.map((i) => inst.weights[i]);
  const v = order.map((i) => inst.values[i]);
  let best = 0;
  let nodes = 0;

  const bound = (i: number, weight: number, value: number): number => {
    let remaining = inst.capacity - weight;
    let ub = value;
    let k = i;
    while (k < n && w[k] <= remaining) {
      remaining -= w[k];
      ub += v[k];
      k += 1;
    }
    if (k < n) ub += (remaining * v[k]) / w[k];
    return ub;
  };

  const dfs = (i: number, weight: number, value: number): void => {
    nodes += 1;
    if (weight > inst.capacity) return;
    if (value > best) best = value;
    if (i === n) return;
    if (bound(i, weight, value) <= best) return;
    dfs(i + 1, weight + w[i], value + v[i]);
    dfs(i + 1, weight, value);
  };
  dfs(0, 0, 0);
  return { best, nodes };
}

function runClass8(): CpuLiveClassResult {
  const n = 26;
  const inst = buildKnapsack(n, 0x8b0b0310);
  const t0 = performance.now();
  const base = knapsackUnprunedDfs(inst);
  const t1 = performance.now();
  const opt = knapsackBranchAndBound(inst);
  const t2 = performance.now();
  const parity = base.best === opt.best && base.best > 0;
  return {
    classNumber: 8,
    classId: "cpu_live_branch_bound_knapsack",
    title: "Combinatorial constraint search (0/1 knapsack)",
    substrate: "CPU_LIVE",
    synthetic: false,
    baselineAlgorithm: "Unpruned depth-first search (capacity overflow only)",
    optimizedAlgorithm: "Branch-and-bound with fractional-knapsack upper-bound pruning",
    inputDescription: "Seeded 0/1 knapsack, " + n + " items, capacity " + inst.capacity,
    parityCriterion: "Optimal objective value is exactly identical",
    exactOutputParity: parity,
    maxAbsDifference: Math.abs(base.best - opt.best),
    workUnitKind: "SEARCH_NODES_VISITED",
    baselineWorkUnits: base.nodes,
    optimizedWorkUnits: opt.nodes,
    verifiedUsefulOutcomes: parity ? 1 : 0,
    workUnitReductionRatio: round6(1 - opt.nodes / base.nodes),
    deterministicOutcomeSha256: sha256Hex(canonicalJson({ optimalValue: base.best, items: n, capacity: inst.capacity })),
    runtimeTelemetry: telemetry(t1 - t0, t2 - t1),
  };
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export function buildM310CpuLiveBatch1Manifest(): M310CpuLiveBatch1Manifest {
  const m295 = buildExpandedCalibrationBenchSnapshot();
  const existing = [...m295.realM272Summary.classIds];
  const classes: CpuLiveClassResult[] = [runClass5(), runClass6(), runClass7(), runClass8()];
  const newIds = classes.map((c) => c.classId);
  const combined = [...existing, ...newIds];
  const distinct = new Set(combined).size === combined.length;

  const guard = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: combined.length,
    syntheticStressBenchProfileCount: SYNTHETIC_PROFILE_COUNT,
    requestCountSyntheticAsCpuLive: false,
    looCvCriteriaPassed: false,
  });
  const probe = evaluateCalibrationPromotionGuard({
    realCpuLiveClassCount: combined.length,
    syntheticStressBenchProfileCount: SYNTHETIC_PROFILE_COUNT,
    requestCountSyntheticAsCpuLive: true,
    looCvCriteriaPassed: true,
  });

  const guardHonestlyBlocked =
    guard.minRequiredCpuLiveClasses === 12 &&
    guard.realCpuLiveClassCount === 8 &&
    guard.deficitClassesNeeded === 4 &&
    guard.smallSampleGuardPassed === false &&
    guard.promotionAllowed === false &&
    guard.validationStatus === SMALL_SAMPLE_BLOCKED_STATUS &&
    probe.syntheticProfilesCountedTowardCpuLive === 0 &&
    probe.effectiveCountedClassCount === combined.length &&
    probe.promotionAllowed === false;

  const honesty: M310HonestyBlock = {
    liveExecutionSubstrate: "CPU_LIVE",
    gpuTpuStatus: "NOT_AVAILABLE",
    virtualSiliconStatus: "SIMULATION_ONLY",
    virtualSiliconEvidenceOnly: true,
    virtualSiliconCanOverrideCpuGate: false,
    fourDScpStatus: "STUB_ONLY",
    physicalChipStatus: "NOT_ESTABLISHED",
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN",
    claimedAchievedSavings: false,
    physicalBoardStatus: "needs real board",
  };

  const digestClasses = classes.map((c) => ({
    classNumber: c.classNumber,
    classId: c.classId,
    title: c.title,
    substrate: c.substrate,
    synthetic: c.synthetic,
    baselineAlgorithm: c.baselineAlgorithm,
    optimizedAlgorithm: c.optimizedAlgorithm,
    inputDescription: c.inputDescription,
    parityCriterion: c.parityCriterion,
    exactOutputParity: c.exactOutputParity,
    maxAbsDifference: c.maxAbsDifference,
    workUnitKind: c.workUnitKind,
    baselineWorkUnits: c.baselineWorkUnits,
    optimizedWorkUnits: c.optimizedWorkUnits,
    verifiedUsefulOutcomes: c.verifiedUsefulOutcomes,
    workUnitReductionRatio: c.workUnitReductionRatio,
    deterministicOutcomeSha256: c.deterministicOutcomeSha256,
  }));

  const body = {
    contract: M310_CONTRACT,
    milestone: M310_MILESTONE,
    prPosition: M310_PR_POSITION,
    existingRealCpuLiveClassIds: existing,
    existingRealCpuLiveClassCount: existing.length,
    newRealCpuLiveClassIds: newIds,
    newRealCpuLiveClassCount: newIds.length,
    combinedRealCpuLiveClassIds: combined,
    combinedRealCpuLiveClassCount: combined.length,
    allClassIdsDistinct: distinct,
    classes: digestClasses,
    allClassesCpuLive: classes.every((c) => c.substrate === "CPU_LIVE" && c.synthetic === false),
    allClassesExactParity: classes.every((c) => c.exactOutputParity),
    smallSampleGuardAtEightClasses: guard,
    syntheticInflationProbeAtEightClasses: probe,
    guardHonestlyBlocked,
    honesty,
    honestyFooter: M310_HONESTY_FOOTER,
    runtimeTelemetryExcludedFromDigest: true as const,
    minRequiredCpuLiveClassesAnchor: MIN_CPU_LIVE_CLASSES_FOR_PROMOTION,
  };

  return {
    contract: M310_CONTRACT,
    milestone: M310_MILESTONE,
    prPosition: M310_PR_POSITION,
    existingRealCpuLiveClassIds: existing,
    existingRealCpuLiveClassCount: existing.length,
    newRealCpuLiveClassIds: newIds,
    newRealCpuLiveClassCount: newIds.length,
    combinedRealCpuLiveClassIds: combined,
    combinedRealCpuLiveClassCount: combined.length,
    allClassIdsDistinct: distinct,
    classes,
    allClassesCpuLive: body.allClassesCpuLive,
    allClassesExactParity: body.allClassesExactParity,
    smallSampleGuardAtEightClasses: guard,
    syntheticInflationProbeAtEightClasses: probe,
    guardHonestlyBlocked,
    honesty,
    honestyFooter: M310_HONESTY_FOOTER,
    runtimeTelemetryExcludedFromDigest: true,
    m310CpuLiveBatch1ManifestSha256: sha256Hex(canonicalJson(body)),
  };
}

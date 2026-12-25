/**
 * M315 - Multiscale Cost-Curve Envelope & Bottleneck Sensitivity Engine.
 * PR 8 of 20 in the M308-M327 sequential additive rollout (Pass 2:
 * Proprietary Open-Ended Recursive self() & Multiscale Moat).
 *
 * CELL scale (CPU_LIVE): a deterministic integer GEMM kernel is executed LIVE
 * on the CPU at four problem scales (N = 64, 128, 256, 512), baseline
 * (naive i-j-k, column-strided B reads) vs. optimized (32x32 tiled, packed
 * B panels). Exact output parity is verified at every scale. Total Cost of
 * Compute is a deterministic count of operations and memory touches split
 * across the six cost terms (compute, memory, interconnect, synchronization,
 * verification, idle); VC = Verified Useful Outcomes / Total Cost of Compute.
 *
 * CLUSTER and GLOBAL scales (SIMULATION_ONLY, evidenceOnly, never able to
 * override the CPU gate): the measured CELL six-term vector is projected
 * read-only through M289's canonical 16-vertex tesseract simplex (CELL ->
 * CLUSTER half-hypercubes -> CLUSTER 16-vertex hypercube), M293's antipodal
 * vs. dimension-ordered congestion ratios scale the projected interconnect
 * congestion index, and GLOBAL composes several clusters plus an inter-cluster
 * exchange term. Six-term conservation is checked at every scale.
 *
 * Marginal bottleneck elasticities e_i = (dTotal / dTerm_i) * (Term_i / Total)
 * are computed by central finite differences; for a homogeneous degree-1
 * total cost they equal the cost shares and sum to 1 (Euler's theorem).
 *
 * Headroom: verifiedCpuLiveReducibleCost is anchored to M290 phiVerified
 * (CPU_LIVE); projectedMultiscaleHeadroom is anchored to M290 phiResidual /
 * phiEstimated (SIMULATION_ONLY). No external hardware benchmark is treated
 * as a ceiling.
 *
 * Wall-clock runtime telemetry is excluded from
 * m315CostCurveEnvelopeManifestSha256. Pure computation: no writes, no
 * persistence, no network.
 */

import {
  SIX_TERMS,
  TESSERACT_VERTEX_COUNT,
  addVectors,
  buildCanonicalTesseractPartition,
  buildCostConservingProjectionSnapshot,
  buildSimplexWeights,
  canonicalSha256,
  maxVectorDiff,
  verifyCostProjectionSeal,
  type SixTerm,
  type SixTermCostVector,
} from "./cost-conserving-projection";
import {
  buildLatentOpportunityFieldSnapshot,
  verifyOpportunityFieldSeal,
} from "./latent-opportunity-field";
import {
  buildBottleneckCouplingSnapshot,
  verifyBottleneckCouplingSeal,
} from "./bottleneck-coupling-simulator";

export const M315_CONTRACT = "aethel.multiscale-chip.multiscale-cost-curve-envelope/1" as const;
export const M315_MILESTONE = "M315" as const;
export const M315_PR_POSITION = "PR 8 of 20" as const;
export const M315_SEQUENCE = "M308-M327 Sequential Additive Rollout" as const;
export const M315_VC_DEFINITION = "VC = Verified Useful Outcomes / Total Cost of Compute" as const;
export const M315_COST_UNIT_LABEL = "DETERMINISTIC_CPU_OPERATION_AND_MEMORY_TOUCH_UNITS" as const;
export const M315_CELL_SCALES: readonly number[] = Object.freeze([64, 128, 256, 512]);
export const M315_TILE_SIZE = 32 as const;
export const M315_TOLERANCE = 1e-9 as const;
export const M315_ELASTICITY_STEP = 1e-6 as const;
export const M315_GLOBAL_CLUSTER_COUNT = 4 as const;

export const M315_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const M315_HONESTY_BOUNDARY = Object.freeze({
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  virtualSiliconEvidenceOnly: true as const,
  virtualSiliconCanOverrideCpuGate: false as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED (0 of 5)" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  claimedAchievedSavings: false as const,
  physicalBoardStatus: "needs real board" as const,
  noExternalHardwareCeilingAssumed: true as const,
});

/** Public six-term names mapped onto M289's canonical six-term vector keys. */
export const M315_TERM_NAMES = ["compute", "memory", "interconnect", "synchronization", "verification", "idle"] as const;
export type M315TermName = (typeof M315_TERM_NAMES)[number];
export const M315_TERM_TO_M289: Readonly<Record<M315TermName, SixTerm>> = Object.freeze({
  compute: "cCompute",
  memory: "cMemory",
  interconnect: "cCommunication",
  synchronization: "cSynchronization",
  verification: "cVerification",
  idle: "cIdle",
});

export type SixTermParts = Record<M315TermName, number>;

export interface SixTermEnvelope {
  readonly compute: number;
  readonly memory: number;
  readonly interconnect: number;
  readonly synchronization: number;
  readonly verification: number;
  readonly idle: number;
  readonly total: number;
}

function envelope(p: SixTermParts): SixTermEnvelope {
  const total = M315_TERM_NAMES.reduce((a, t) => a + p[t], 0);
  return Object.freeze({ ...p, total });
}

function partsOf(v: SixTermEnvelope): SixTermParts {
  return {
    compute: v.compute,
    memory: v.memory,
    interconnect: v.interconnect,
    synchronization: v.synchronization,
    verification: v.verification,
    idle: v.idle,
  };
}

function addEnvelopes(vs: readonly SixTermEnvelope[]): SixTermEnvelope {
  const acc: SixTermParts = { compute: 0, memory: 0, interconnect: 0, synchronization: 0, verification: 0, idle: 0 };
  for (const v of vs) for (const t of M315_TERM_NAMES) acc[t] += v[t];
  return envelope(acc);
}

function fromM289(v: SixTermCostVector): SixTermEnvelope {
  const p: SixTermParts = { compute: 0, memory: 0, interconnect: 0, synchronization: 0, verification: 0, idle: 0 };
  for (const t of M315_TERM_NAMES) p[t] = v[M315_TERM_TO_M289[t]];
  return envelope(p);
}

function toM289(v: SixTermEnvelope): SixTermCostVector {
  return Object.freeze({
    cCompute: v.compute,
    cMemory: v.memory,
    cCommunication: v.interconnect,
    cSynchronization: v.synchronization,
    cVerification: v.verification,
    cIdle: v.idle,
    total: v.total,
  });
}

// ---------------------------------------------------------------------------
// Deterministic CPU_LIVE integer GEMM kernel
// ---------------------------------------------------------------------------

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s;
  };
}

function buildMatrix(n: number, seed: number): Int32Array {
  const rnd = lcg(seed);
  const m = new Int32Array(n * n);
  for (let i = 0; i < n * n; i++) m[i] = rnd() % 7;
  return m;
}

interface KernelCounters {
  compute: number;
  memory: number;
  interconnect: number;
  synchronization: number;
}

interface KernelRun {
  readonly output: Int32Array;
  readonly counters: KernelCounters;
}

/** Baseline: naive i-j-k GEMM; every B read is column-strided (stride N). */
function runBaselineGemm(n: number, a: Int32Array, b: Int32Array): KernelRun {
  const c = new Int32Array(n * n);
  const k: KernelCounters = { compute: 0, memory: 0, interconnect: 0, synchronization: 0 };
  for (let i = 0; i < n; i++) {
    k.synchronization += 1; // row dispatch
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let kk = 0; kk < n; kk++) {
        s += a[i * n + kk] * b[kk * n + j];
        k.compute += 2; // multiply + add
        k.memory += 3; // A read + strided B read + strided penalty
        k.interconnect += 1; // strided B element crosses a row boundary
      }
      c[i * n + j] = s;
      k.memory += 1; // C write
    }
  }
  return { output: c, counters: k };
}

/** Optimized: 32x32 tiled GEMM with B panels packed contiguously per k-tile. */
function runTiledGemm(n: number, a: Int32Array, b: Int32Array, tile: number): KernelRun {
  const c = new Int32Array(n * n);
  const k: KernelCounters = { compute: 0, memory: 0, interconnect: 0, synchronization: 0 };
  const panel = new Int32Array(tile * tile);
  for (let i0 = 0; i0 < n; i0 += tile) {
    const iEnd = Math.min(i0 + tile, n);
    for (let j0 = 0; j0 < n; j0 += tile) {
      const jEnd = Math.min(j0 + tile, n);
      k.synchronization += 1; // output-tile dispatch
      for (let k0 = 0; k0 < n; k0 += tile) {
        const kEnd = Math.min(k0 + tile, n);
        // Pack the B panel so inner reads are contiguous.
        for (let kk = k0; kk < kEnd; kk++) {
          for (let j = j0; j < jEnd; j++) {
            panel[(kk - k0) * tile + (j - j0)] = b[kk * n + j];
            k.memory += 1;
            k.interconnect += 1; // one panel transfer per packed element
          }
        }
        for (let i = i0; i < iEnd; i++) {
          for (let kk = k0; kk < kEnd; kk++) {
            const av = a[i * n + kk];
            k.memory += 1;
            const base = (kk - k0) * tile;
            for (let j = j0; j < jEnd; j++) {
              c[i * n + j] += av * panel[base + (j - j0)];
              k.compute += 2;
              k.memory += 1; // contiguous packed B read
            }
          }
        }
      }
      k.memory += (iEnd - i0) * (jEnd - j0); // C tile write-back
    }
  }
  return { output: c, counters: k };
}

function checksumWords(c: Int32Array): { checksum: number; reads: number } {
  let h = 0x811c9dc5;
  for (let i = 0; i < c.length; i++) {
    h ^= c[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return { checksum: h >>> 0, reads: c.length };
}

function exactEqual(x: Int32Array, y: Int32Array): boolean {
  if (x.length !== y.length) return false;
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
}

export interface CellPhaseMeasurement {
  readonly phase: "BASELINE" | "OPTIMIZED";
  readonly substrate: "CPU_LIVE";
  readonly executedLiveOnCpu: true;
  readonly kernel: "NAIVE_IJK_STRIDED_GEMM" | "TILED_PACKED_PANEL_GEMM";
  readonly outputChecksum: number;
  readonly exactOutputParity: boolean;
  readonly sixTerm: SixTermEnvelope;
  readonly deterministicWorkCost: number;
  readonly verifiedUsefulOutcomes: number;
  readonly vc: number;
}

export interface CellScalePoint {
  readonly scale: "CELL";
  readonly n: number;
  readonly outputElements: number;
  readonly baseline: CellPhaseMeasurement;
  readonly optimized: CellPhaseMeasurement;
  readonly exactOutputParity: boolean;
  readonly optimizedVcAboveBaselineVc: boolean;
  readonly workCostReductionFraction: number;
  readonly verifiedCpuLiveReducibleCostAtScale: number;
}

export interface CellRuntimeTelemetry {
  readonly n: number;
  readonly baselineElapsedMs: number;
  readonly optimizedElapsedMs: number;
  readonly measuredWallClockSpeedup: number;
}

function measureCellScale(n: number): { point: CellScalePoint; telemetry: CellRuntimeTelemetry } {
  const a = buildMatrix(n, 0x5eed0000 + n);
  const b = buildMatrix(n, 0x0badf00d + n);

  const t0 = performance.now();
  const base = runBaselineGemm(n, a, b);
  const t1 = performance.now();
  const opt = runTiledGemm(n, a, b, M315_TILE_SIZE);
  const t2 = performance.now();

  const baseSum = checksumWords(base.output);
  const optSum = checksumWords(opt.output);
  const parity = exactEqual(base.output, opt.output) && baseSum.checksum === optSum.checksum;
  const outcomes = n * n;

  const phase = (
    name: "BASELINE" | "OPTIMIZED",
    run: KernelRun,
    sum: { checksum: number; reads: number },
  ): CellPhaseMeasurement => {
    const sixTerm = envelope({
      compute: run.counters.compute,
      memory: run.counters.memory,
      interconnect: run.counters.interconnect,
      synchronization: run.counters.synchronization,
      verification: sum.reads,
      idle: 0,
    });
    const verified = parity ? outcomes : 0;
    return Object.freeze({
      phase: name,
      substrate: "CPU_LIVE" as const,
      executedLiveOnCpu: true as const,
      kernel: name === "BASELINE" ? ("NAIVE_IJK_STRIDED_GEMM" as const) : ("TILED_PACKED_PANEL_GEMM" as const),
      outputChecksum: sum.checksum,
      exactOutputParity: parity,
      sixTerm,
      deterministicWorkCost: sixTerm.total,
      verifiedUsefulOutcomes: verified,
      vc: verified / sixTerm.total,
    });
  };

  const baseline = phase("BASELINE", base, baseSum);
  const optimized = phase("OPTIMIZED", opt, optSum);
  const baselineElapsedMs = t1 - t0;
  const optimizedElapsedMs = t2 - t1;
  return {
    point: Object.freeze({
      scale: "CELL" as const,
      n,
      outputElements: outcomes,
      baseline,
      optimized,
      exactOutputParity: parity,
      optimizedVcAboveBaselineVc: optimized.vc > baseline.vc,
      workCostReductionFraction: 1 - optimized.deterministicWorkCost / baseline.deterministicWorkCost,
      verifiedCpuLiveReducibleCostAtScale: baseline.deterministicWorkCost - optimized.deterministicWorkCost,
    }),
    telemetry: Object.freeze({
      n,
      baselineElapsedMs,
      optimizedElapsedMs,
      measuredWallClockSpeedup: baselineElapsedMs / optimizedElapsedMs,
    }),
  };
}

/** Least-squares slope of ln(cost) vs ln(N): empirical scaling exponent. */
export function empiricalScalingExponent(points: readonly { n: number; cost: number }[]): number {
  const xs = points.map((p) => Math.log(p.n));
  const ys = points.map((p) => Math.log(p.cost));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let den = 0;
  for (let i = 0; i < xs.length; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) * (xs[i] - mx);
  }
  return num / den;
}

// ---------------------------------------------------------------------------
// Marginal bottleneck elasticities (central finite differences)
// ---------------------------------------------------------------------------

export interface TermElasticity {
  readonly term: M315TermName;
  readonly termCost: number;
  readonly costShare: number;
  readonly marginalPartial: number;
  readonly elasticity: number;
}

export interface ElasticityReport {
  readonly method: "CENTRAL_FINITE_DIFFERENCE";
  readonly relativeStep: typeof M315_ELASTICITY_STEP;
  readonly terms: readonly TermElasticity[];
  readonly elasticitySum: number;
  readonly eulerIdentityResidual: number;
  readonly eulerIdentityHeld: boolean;
  readonly allNonNegative: boolean;
  readonly rankedBottlenecks: readonly M315TermName[];
  readonly dominantBottleneck: M315TermName;
}

function totalOfParts(p: SixTermParts): number {
  return M315_TERM_NAMES.reduce((a, t) => a + p[t], 0);
}

export function computeElasticities(v: SixTermEnvelope): ElasticityReport {
  const p = partsOf(v);
  const total = totalOfParts(p);
  const terms: TermElasticity[] = M315_TERM_NAMES.map((t) => {
    const h = Math.max(Math.abs(p[t]), total) * M315_ELASTICITY_STEP;
    const up = { ...p, [t]: p[t] + h };
    const down = { ...p, [t]: p[t] - h };
    const partial = (totalOfParts(up) - totalOfParts(down)) / (2 * h);
    const share = total > 0 ? p[t] / total : 0;
    return Object.freeze({
      term: t,
      termCost: p[t],
      costShare: share,
      marginalPartial: partial,
      elasticity: partial * share,
    });
  });
  const elasticitySum = terms.reduce((a, t) => a + t.elasticity, 0);
  const ranked = [...terms]
    .sort((a, b) => b.elasticity - a.elasticity || M315_TERM_NAMES.indexOf(a.term) - M315_TERM_NAMES.indexOf(b.term))
    .map((t) => t.term);
  const residual = Math.abs(elasticitySum - 1);
  return Object.freeze({
    method: "CENTRAL_FINITE_DIFFERENCE" as const,
    relativeStep: M315_ELASTICITY_STEP,
    terms: Object.freeze(terms),
    elasticitySum,
    eulerIdentityResidual: residual,
    eulerIdentityHeld: residual <= M315_TOLERANCE,
    allNonNegative: terms.every((t) => t.elasticity >= -M315_TOLERANCE && Number.isFinite(t.elasticity)),
    rankedBottlenecks: Object.freeze(ranked),
    dominantBottleneck: ranked[0],
  });
}

// ---------------------------------------------------------------------------
// CLUSTER / GLOBAL projection (SIMULATION_ONLY)
// ---------------------------------------------------------------------------

export interface ProjectedScaleEnvelope {
  readonly scale: "CLUSTER" | "GLOBAL";
  readonly n: number;
  readonly projectionSubstrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly topology: "M289_16_VERTEX_TESSERACT_HYPERCUBE" | "MULTI_CLUSTER_OF_16_VERTEX_HYPERCUBES";
  readonly clusterCount: number;
  readonly sixTerm: SixTermEnvelope;
  readonly conservationResidual: number;
  readonly conserved: boolean;
  readonly halfHypercubeClusterCosts: readonly number[];
  readonly projectedInterconnectCongestion: {
    readonly naiveDimensionOrderedIndex: number;
    readonly antipodalDisjointBalancedIndex: number;
    readonly antipodalLowerThanNaive: boolean;
  };
  readonly elasticities: ElasticityReport;
}

function projectToHypercube(source: SixTermEnvelope, classId: Parameters<typeof buildSimplexWeights>[0]): {
  cluster: SixTermEnvelope;
  halfCosts: number[];
  residual: number;
} {
  const partition = buildCanonicalTesseractPartition();
  const simplex = buildSimplexWeights(classId, "OPTIMIZED");
  const src = toM289(source);
  const cells: SixTermCostVector[] = [];
  const running: Record<SixTerm, number> = {
    cCompute: 0,
    cMemory: 0,
    cCommunication: 0,
    cSynchronization: 0,
    cVerification: 0,
    cIdle: 0,
  };
  for (let v = 0; v < TESSERACT_VERTEX_COUNT; v++) {
    const parts: Record<SixTerm, number> = { ...running };
    for (const t of SIX_TERMS) {
      parts[t] = v < TESSERACT_VERTEX_COUNT - 1 ? src[t] * simplex.weights[v] : src[t] - running[t];
      if (v < TESSERACT_VERTEX_COUNT - 1) running[t] += parts[t];
    }
    cells.push(Object.freeze({ ...parts, total: SIX_TERMS.reduce((a, t) => a + parts[t], 0) }));
  }
  const cut = partition.axisCuts.find((c) => c.axis === "compute");
  if (!cut) throw new Error("M315: primary axis cut missing");
  const low = addVectors(cut.clusterLow.map((v) => cells[v]));
  const high = addVectors(cut.clusterHigh.map((v) => cells[v]));
  const clusterVec = addVectors([low, high]);
  const cellSum = addVectors(cells);
  const residual = Math.max(maxVectorDiff(clusterVec, src), maxVectorDiff(cellSum, src));
  return { cluster: fromM289(clusterVec), halfCosts: [low.total, high.total], residual };
}

// ---------------------------------------------------------------------------
// Snapshot
// ---------------------------------------------------------------------------

export interface MultiscaleCostCurveEnvelopeSnapshot {
  readonly contract: typeof M315_CONTRACT;
  readonly milestone: typeof M315_MILESTONE;
  readonly prPosition: typeof M315_PR_POSITION;
  readonly sequence: typeof M315_SEQUENCE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly vcDefinition: typeof M315_VC_DEFINITION;
  readonly costUnitLabel: typeof M315_COST_UNIT_LABEL;
  readonly honestyBoundary: typeof M315_HONESTY_BOUNDARY;
  readonly upstream: {
    readonly importMode: "DIRECT_READ_ONLY_IMPORT_OF_LANDED_M289_M290_M293_ON_ORIGIN_MAIN";
    readonly m289Contract: string;
    readonly m289CostProjectionManifestSha256: string;
    readonly m289SealValid: boolean;
    readonly m290Contract: string;
    readonly m290OpportunityFieldManifestSha256: string;
    readonly m290SealValid: boolean;
    readonly m293Contract: string;
    readonly m293BottleneckCouplingManifestSha256: string;
    readonly m293SealValid: boolean;
    readonly allUpstreamSealsValid: boolean;
  };
  readonly cellScale: {
    readonly scale: "CELL";
    readonly substrate: "CPU_LIVE";
    readonly scales: readonly number[];
    readonly tileSize: typeof M315_TILE_SIZE;
    readonly points: readonly CellScalePoint[];
    readonly allExactOutputParity: boolean;
    readonly allOptimizedVcAboveBaselineVc: boolean;
    readonly baselineScalingExponent: number;
    readonly optimizedScalingExponent: number;
    readonly elasticitiesByScale: readonly { readonly n: number; readonly elasticities: ElasticityReport }[];
    readonly dominantBottleneckByScale: readonly { readonly n: number; readonly dominantBottleneck: M315TermName }[];
  };
  readonly clusterScale: {
    readonly scale: "CLUSTER";
    readonly projectionSubstrate: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly points: readonly ProjectedScaleEnvelope[];
    readonly dominantBottleneckByScale: readonly { readonly n: number; readonly dominantBottleneck: M315TermName }[];
  };
  readonly globalScale: {
    readonly scale: "GLOBAL";
    readonly projectionSubstrate: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly clusterCount: typeof M315_GLOBAL_CLUSTER_COUNT;
    readonly interClusterExchangeModel: "ANTIPODAL_BALANCED_ALL_TO_ALL_CLUSTER_EXCHANGE_PER_OUTPUT_ELEMENT";
    readonly points: readonly ProjectedScaleEnvelope[];
    readonly dominantBottleneckByScale: readonly { readonly n: number; readonly dominantBottleneck: M315TermName }[];
  };
  readonly conservation: {
    readonly tolerance: typeof M315_TOLERANCE;
    readonly maxConservationResidual: number;
    readonly allConserved: boolean;
  };
  readonly congestion: {
    readonly source: "M293_CONGESTION_COMPARISON";
    readonly projectionSubstrate: "SIMULATION_ONLY";
    readonly naiveDimensionOrderedPeakToMean: number;
    readonly antipodalDisjointBalancedPeakToMean: number;
    readonly naiveMaxEdgeLoad: number;
    readonly antipodalMaxEdgeLoad: number;
    readonly antipodalLowersPeakToMean: boolean;
    readonly antipodalLowersOrEqualsMaxEdgeLoad: boolean;
  };
  readonly headroom: {
    readonly verifiedCpuLiveReducibleCost: {
      readonly substrate: "CPU_LIVE";
      readonly anchor: "M290_GLOBAL_PHI_VERIFIED";
      readonly m290PhiVerified: number;
      readonly measuredCellReducibleCostByScale: readonly { readonly n: number; readonly reducibleCost: number }[];
      readonly measuredCellReducibleCostSum: number;
    };
    readonly projectedMultiscaleHeadroom: {
      readonly substrate: "SIMULATION_ONLY";
      readonly evidenceOnly: true;
      readonly canOverrideCpuGate: false;
      readonly anchor: "M290_GLOBAL_PHI_RESIDUAL_AND_PHI_ESTIMATED";
      readonly m290PhiResidual: number;
      readonly m290PhiEstimated: number;
      readonly m290CaptureRatio: number | null;
      readonly status: "UNVERIFIED_LATENT_HEADROOM";
    };
    readonly separated: true;
    readonly openEnded: true;
    readonly noExternalHardwareCeilingAssumed: true;
    readonly note: "Headroom is open-ended: further verified CPU_LIVE reductions remain discoverable by recursive self() search; no external hardware benchmark is treated as a permanent ceiling.";
  };
  readonly honestyFooter: typeof M315_HONESTY_FOOTER;
  readonly m315CostCurveEnvelopeManifestSha256: string;
}

export interface MultiscaleCostCurveEnvelopeResult {
  readonly snapshot: MultiscaleCostCurveEnvelopeSnapshot;
  readonly runtimeTelemetry: {
    readonly excludedFromManifest: true;
    readonly cell: readonly CellRuntimeTelemetry[];
    readonly totalElapsedMs: number;
  };
}

function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as Record<string, unknown>)) deepFreeze(v);
  }
  return o;
}

export function buildMultiscaleCostCurveEnvelope(): MultiscaleCostCurveEnvelopeResult {
  const t0 = performance.now();
  const m289 = buildCostConservingProjectionSnapshot();
  const m290 = buildLatentOpportunityFieldSnapshot();
  const m293 = buildBottleneckCouplingSnapshot();
  const m289Seal = verifyCostProjectionSeal(m289).valid;
  const m290Seal = verifyOpportunityFieldSeal(m290).valid;
  const m293Seal = verifyBottleneckCouplingSeal(m293).valid;

  const measured = M315_CELL_SCALES.map((n) => measureCellScale(n));
  const points = measured.map((m) => m.point);
  const classId = m289.workloadProjections[0].classId;

  const cong = m293.congestionComparison;
  const naiveRatio = cong.dimensionOrdered.peakToMeanCongestionRatio;
  const antiRatio = cong.antipodalDisjointBalanced.peakToMeanCongestionRatio;

  const clusterPoints: ProjectedScaleEnvelope[] = [];
  const globalPoints: ProjectedScaleEnvelope[] = [];
  for (const p of points) {
    const src = p.optimized.sixTerm;
    const proj = projectToHypercube(src, classId);
    const clusterResidual = Math.max(proj.residual, Math.abs(proj.cluster.total - src.total));
    clusterPoints.push(
      Object.freeze({
        scale: "CLUSTER" as const,
        n: p.n,
        projectionSubstrate: "SIMULATION_ONLY" as const,
        evidenceOnly: true as const,
        canOverrideCpuGate: false as const,
        topology: "M289_16_VERTEX_TESSERACT_HYPERCUBE" as const,
        clusterCount: 1,
        sixTerm: proj.cluster,
        conservationResidual: clusterResidual,
        conserved: clusterResidual <= M315_TOLERANCE,
        halfHypercubeClusterCosts: Object.freeze(proj.halfCosts),
        projectedInterconnectCongestion: Object.freeze({
          naiveDimensionOrderedIndex: proj.cluster.interconnect * naiveRatio,
          antipodalDisjointBalancedIndex: proj.cluster.interconnect * antiRatio,
          antipodalLowerThanNaive: proj.cluster.interconnect * antiRatio < proj.cluster.interconnect * naiveRatio,
        }),
        elasticities: computeElasticities(proj.cluster),
      }),
    );

    // GLOBAL: M315_GLOBAL_CLUSTER_COUNT hypercube clusters, each carrying an equal
    // share of the projected cluster cost, plus an inter-cluster exchange term
    // charged to interconnect (counted once, so the six terms still sum to total).
    const share = envelope({
      compute: proj.cluster.compute / M315_GLOBAL_CLUSTER_COUNT,
      memory: proj.cluster.memory / M315_GLOBAL_CLUSTER_COUNT,
      interconnect: proj.cluster.interconnect / M315_GLOBAL_CLUSTER_COUNT,
      synchronization: proj.cluster.synchronization / M315_GLOBAL_CLUSTER_COUNT,
      verification: proj.cluster.verification / M315_GLOBAL_CLUSTER_COUNT,
      idle: proj.cluster.idle / M315_GLOBAL_CLUSTER_COUNT,
    });
    const exchange = p.outputElements * (M315_GLOBAL_CLUSTER_COUNT - 1);
    const clusters: SixTermEnvelope[] = [];
    for (let c = 0; c < M315_GLOBAL_CLUSTER_COUNT; c++) {
      const parts = partsOf(share);
      if (c === 0) parts.interconnect += exchange;
      clusters.push(envelope(parts));
    }
    const globalEnv = addEnvelopes(clusters);
    const expected = envelope({ ...partsOf(proj.cluster), interconnect: proj.cluster.interconnect + exchange });
    const globalResidual = Math.max(
      Math.abs(globalEnv.total - expected.total),
      ...M315_TERM_NAMES.map((t) => Math.abs(globalEnv[t] - expected[t])),
      Math.abs(addEnvelopes(clusters.map((c) => envelope({ ...partsOf(c), interconnect: 0 }))).total + globalEnv.interconnect - globalEnv.total),
    );
    globalPoints.push(
      Object.freeze({
        scale: "GLOBAL" as const,
        n: p.n,
        projectionSubstrate: "SIMULATION_ONLY" as const,
        evidenceOnly: true as const,
        canOverrideCpuGate: false as const,
        topology: "MULTI_CLUSTER_OF_16_VERTEX_HYPERCUBES" as const,
        clusterCount: M315_GLOBAL_CLUSTER_COUNT,
        sixTerm: globalEnv,
        conservationResidual: globalResidual,
        conserved: globalResidual <= M315_TOLERANCE,
        halfHypercubeClusterCosts: Object.freeze(clusters.map((c) => c.total)),
        projectedInterconnectCongestion: Object.freeze({
          naiveDimensionOrderedIndex: globalEnv.interconnect * naiveRatio,
          antipodalDisjointBalancedIndex: globalEnv.interconnect * antiRatio,
          antipodalLowerThanNaive: antiRatio < naiveRatio,
        }),
        elasticities: computeElasticities(globalEnv),
      }),
    );
  }

  const cellElasticities = points.map((p) => ({ n: p.n, elasticities: computeElasticities(p.optimized.sixTerm) }));
  const cellResiduals = points.flatMap((p) =>
    [p.baseline.sixTerm, p.optimized.sixTerm].map((v) => Math.abs(M315_TERM_NAMES.reduce((a, t) => a + v[t], 0) - v.total)),
  );
  const maxConservationResidual = Math.max(
    ...cellResiduals,
    ...clusterPoints.map((c) => c.conservationResidual),
    ...globalPoints.map((g) => g.conservationResidual),
  );

  const g = m290.globalFieldSummary;
  const reducibleByScale = points.map((p) => ({ n: p.n, reducibleCost: p.verifiedCpuLiveReducibleCostAtScale }));

  const payload = {
    contract: M315_CONTRACT,
    milestone: M315_MILESTONE,
    prPosition: M315_PR_POSITION,
    sequence: M315_SEQUENCE,
    firstVertical: "COMPUTE_SILICON" as const,
    vcDefinition: M315_VC_DEFINITION,
    costUnitLabel: M315_COST_UNIT_LABEL,
    honestyBoundary: M315_HONESTY_BOUNDARY,
    upstream: {
      importMode: "DIRECT_READ_ONLY_IMPORT_OF_LANDED_M289_M290_M293_ON_ORIGIN_MAIN" as const,
      m289Contract: m289.contract,
      m289CostProjectionManifestSha256: m289.costProjectionManifestSha256,
      m289SealValid: m289Seal,
      m290Contract: m290.contract,
      m290OpportunityFieldManifestSha256: m290.opportunityFieldManifestSha256,
      m290SealValid: m290Seal,
      m293Contract: m293.contract,
      m293BottleneckCouplingManifestSha256: m293.bottleneckCouplingManifestSha256,
      m293SealValid: m293Seal,
      allUpstreamSealsValid: m289Seal && m290Seal && m293Seal,
    },
    cellScale: {
      scale: "CELL" as const,
      substrate: "CPU_LIVE" as const,
      scales: M315_CELL_SCALES,
      tileSize: M315_TILE_SIZE,
      points: Object.freeze(points),
      allExactOutputParity: points.every((p) => p.exactOutputParity),
      allOptimizedVcAboveBaselineVc: points.every((p) => p.optimizedVcAboveBaselineVc),
      baselineScalingExponent: empiricalScalingExponent(points.map((p) => ({ n: p.n, cost: p.baseline.deterministicWorkCost }))),
      optimizedScalingExponent: empiricalScalingExponent(points.map((p) => ({ n: p.n, cost: p.optimized.deterministicWorkCost }))),
      elasticitiesByScale: Object.freeze(cellElasticities),
      dominantBottleneckByScale: Object.freeze(cellElasticities.map((e) => ({ n: e.n, dominantBottleneck: e.elasticities.dominantBottleneck }))),
    },
    clusterScale: {
      scale: "CLUSTER" as const,
      projectionSubstrate: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      points: Object.freeze(clusterPoints),
      dominantBottleneckByScale: Object.freeze(clusterPoints.map((c) => ({ n: c.n, dominantBottleneck: c.elasticities.dominantBottleneck }))),
    },
    globalScale: {
      scale: "GLOBAL" as const,
      projectionSubstrate: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      clusterCount: M315_GLOBAL_CLUSTER_COUNT,
      interClusterExchangeModel: "ANTIPODAL_BALANCED_ALL_TO_ALL_CLUSTER_EXCHANGE_PER_OUTPUT_ELEMENT" as const,
      points: Object.freeze(globalPoints),
      dominantBottleneckByScale: Object.freeze(globalPoints.map((c) => ({ n: c.n, dominantBottleneck: c.elasticities.dominantBottleneck }))),
    },
    conservation: {
      tolerance: M315_TOLERANCE,
      maxConservationResidual,
      allConserved: maxConservationResidual <= M315_TOLERANCE,
    },
    congestion: {
      source: "M293_CONGESTION_COMPARISON" as const,
      projectionSubstrate: "SIMULATION_ONLY" as const,
      naiveDimensionOrderedPeakToMean: naiveRatio,
      antipodalDisjointBalancedPeakToMean: antiRatio,
      naiveMaxEdgeLoad: cong.dimensionOrdered.maxEdgeLoad,
      antipodalMaxEdgeLoad: cong.antipodalDisjointBalanced.maxEdgeLoad,
      antipodalLowersPeakToMean: antiRatio < naiveRatio,
      antipodalLowersOrEqualsMaxEdgeLoad: cong.antipodalDisjointBalanced.maxEdgeLoad <= cong.dimensionOrdered.maxEdgeLoad,
    },
    headroom: {
      verifiedCpuLiveReducibleCost: {
        substrate: "CPU_LIVE" as const,
        anchor: "M290_GLOBAL_PHI_VERIFIED" as const,
        m290PhiVerified: g.phiVerified,
        measuredCellReducibleCostByScale: Object.freeze(reducibleByScale),
        measuredCellReducibleCostSum: reducibleByScale.reduce((a, r) => a + r.reducibleCost, 0),
      },
      projectedMultiscaleHeadroom: {
        substrate: "SIMULATION_ONLY" as const,
        evidenceOnly: true as const,
        canOverrideCpuGate: false as const,
        anchor: "M290_GLOBAL_PHI_RESIDUAL_AND_PHI_ESTIMATED" as const,
        m290PhiResidual: g.phiResidual,
        m290PhiEstimated: g.phiEstimated,
        m290CaptureRatio: g.captureRatio,
        status: "UNVERIFIED_LATENT_HEADROOM" as const,
      },
      separated: true as const,
      openEnded: true as const,
      noExternalHardwareCeilingAssumed: true as const,
      note: "Headroom is open-ended: further verified CPU_LIVE reductions remain discoverable by recursive self() search; no external hardware benchmark is treated as a permanent ceiling." as const,
    },
    honestyFooter: M315_HONESTY_FOOTER,
  };

  const snapshot: MultiscaleCostCurveEnvelopeSnapshot = deepFreeze({
    ...payload,
    m315CostCurveEnvelopeManifestSha256: canonicalSha256(payload),
  });
  return {
    snapshot,
    runtimeTelemetry: {
      excludedFromManifest: true,
      cell: Object.freeze(measured.map((m) => m.telemetry)),
      totalElapsedMs: performance.now() - t0,
    },
  };
}

export const M315_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/multiscale-chip/multiscale-cost-curve-envelope.ts",
  "scripts/check-m315-multiscale-cost-curve-envelope.ts",
]);

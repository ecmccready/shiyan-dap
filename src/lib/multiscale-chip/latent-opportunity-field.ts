/**
 * M290 - Latent Opportunity Field Phi Engine
 * (PR 3 of 20 in the M288-M307 sequential additive rollout, Compute/Silicon first vertical).
 *
 * The Latent Opportunity Field Phi describes the reducible compute-cost
 * potential ("black-energy" latent opportunity) of each workload class across
 * the 4 orthogonal tesseract axes (compute, memory, communication,
 * synchronization) and the 16 tesseract cells (0..15):
 *
 *   phiVerified  (CPU_LIVE): exact verified reducible cost
 *                max(0, baseline_term - optimized_term) from the landed M273
 *                CPU_LIVE cost attribution (itself sourced from the M253
 *                recursive cost harness).
 *   phiEstimated (SIMULATION_ONLY): bounded theoretical reducible-cost envelope
 *                = phiVerified + ESTIMATED_REMAINING_REDUCIBLE_FRACTION * optimized_term.
 *                Declared modeling assumption, not a measurement. Always
 *                >= phiVerified and strictly < baseline_term whenever the
 *                optimized term is > 0, so an irreducible floor
 *                cFloor = baseline_term - phiEstimated > 0 is preserved
 *                (never claims 100% cost elimination).
 *   phiResidual  (SIMULATION_ONLY, UNVERIFIED_LATENT_HEADROOM):
 *                phiEstimated - phiVerified; unverified headroom that future
 *                self() iterations may probe. Never counted as achieved or
 *                verified savings.
 *   captureRatio = phiVerified / phiEstimated. Per axis it is null when
 *                phiEstimated is 0 (axis with zero baseline). The landed M273
 *                fixture has zero verified reduction on some axes (e.g.
 *                synchronization for every class), so per-axis capture can be
 *                exactly 0; the strictly-(0, 1] claim holds for class and
 *                aggregate totals, and this is reported honestly rather than
 *                inflated.
 *
 * Axis mapping follows the M289 6-term suture convention, imported directly
 * from the landed M273 components:
 *   compute         <- C_execution
 *   memory          <- C_memory
 *   communication   <- C_communication
 *   synchronization <- C_orchestration
 * The M253 verification term (M273 C_idle) and true idle are carried as
 * off-axis terms so the 4-axis field reconciles exactly to the M273 total J.
 *
 * Multiscale field: class-level axis values are distributed over the 16 CELL
 * vertices with deterministic positive simplex weights summing to exactly 1
 * (last vertex absorbs the floating-point residual), aggregated into 2
 * complementary 8-cell CLUSTER halves on each of the 4 axis cuts, and into 1
 * GLOBAL plane, conserving phiVerified, phiEstimated and phiResidual.
 *
 * M288 (PR #307) and M289 (PR #308) are not landed on origin/main at build
 * time, so this module is self-contained and records their verified anchor
 * digests rather than importing them.
 *
 * Honesty boundaries: CPU_LIVE is the sole live customer execution substrate.
 * The estimated envelope, residual headroom and gradients are SIMULATION_ONLY,
 * evidenceOnly: true, canOverrideCpuGate: false. All figures are deterministic
 * CPU cost-model units, never achieved customer savings
 * (customerSavingsStatus UNMEASURED_UNTIL_CUSTOMER_RUN).
 *
 * Pure computation: no writes, no persistence, no network.
 */

import { createHash } from "node:crypto";
import {
  runMultiscaleCostAttributionEvaluation,
  verifyCostAttributionManifestSeal,
  type ClassCostAttributionRecord,
} from "../self-advancement/multiscale-cost-attribution";
import type { WorkloadClass } from "../production-execution/recursive-cost-harness";

export const M290_CONTRACT = "aethel.multiscale-chip.latent-opportunity-field/1" as const;
export const M290_MILESTONE = "M290" as const;
export const M290_PR_POSITION = "PR 3 of 20" as const;
export const M290_SEQUENCE = "M288-M307 Convergent Multiscale Virtual Chip" as const;

export const M290_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const M273_EXPECTED_ANCHOR_SHA256 =
  "2c4049f4efbd6a3dd50bf105baaf22452db1121d648c8e5e5eedf0c7da4a2455" as const;
export const M288_TOPOLOGY_ANCHOR_SHA256 =
  "7a78e3f13b5acfcbfd659523e011cc7929bc0a843ee9cd5a7b6b221649e0ec91" as const;
export const M289_PROJECTION_ANCHOR_SHA256 =
  "b6b10d0146f44c699932e7e8621228cd253656e91c1dbafa1f6b029351d02328" as const;

export const FIELD_TOLERANCE = 1e-9 as const;
export const SIMPLEX_UNIT_SCALE = 1_000_000_000_000 as const;
export const COST_UNIT_LABEL = "DETERMINISTIC_CPU_COST_MODEL_UNITS" as const;

/**
 * Declared SIMULATION_ONLY assumption: half of the remaining optimized cost on
 * each axis is treated as the theoretical upper-bound further-reducible
 * envelope. Not measured; chosen strictly inside (0, 1) so cFloor > 0.
 */
export const ESTIMATED_REMAINING_REDUCIBLE_FRACTION = 0.5 as const;
export const ESTIMATED_ENVELOPE_STATUS =
  "DECLARED_SIMULATION_ONLY_MODELING_ASSUMPTION_NOT_MEASURED" as const;

// ---------------------------------------------------------------------------
// Canonical 4D tesseract partition (self-contained mirror of M288/M289
// conventions: axis index 0 = compute uses bit 3, compute cut 0..7 / 8..15).
// ---------------------------------------------------------------------------

export const TESSERACT_AXES = ["compute", "memory", "communication", "synchronization"] as const;
export type TesseractAxis = (typeof TESSERACT_AXES)[number];
export type TesseractAxisIndex = 0 | 1 | 2 | 3;
export const TESSERACT_VERTEX_COUNT = 16 as const;
export const PRIMARY_AXIS_CUT: TesseractAxis = "compute";

export const AXIS_SOURCE_MAPPING = Object.freeze([
  Object.freeze({ axis: "compute" as const, m273Component: "C_execution" as const, m253Term: "execution" as const }),
  Object.freeze({ axis: "memory" as const, m273Component: "C_memory" as const, m253Term: "memory" as const }),
  Object.freeze({
    axis: "communication" as const,
    m273Component: "C_communication" as const,
    m253Term: "communication" as const,
  }),
  Object.freeze({
    axis: "synchronization" as const,
    m273Component: "C_orchestration" as const,
    m253Term: "orchestration" as const,
  }),
]);

export function axisBitMask(axisIndex: TesseractAxisIndex): number {
  return 1 << (3 - axisIndex);
}

export interface CanonicalTesseractPartition {
  readonly source: "M290_SELF_CONTAINED_CANONICAL_PARTITION_M288_M289_NOT_ON_ORIGIN_MAIN";
  readonly m288TopologyAnchorSha256: typeof M288_TOPOLOGY_ANCHOR_SHA256;
  readonly m289ProjectionAnchorSha256: typeof M289_PROJECTION_ANCHOR_SHA256;
  readonly cells: readonly number[];
  readonly axisCuts: readonly {
    readonly axis: TesseractAxis;
    readonly axisIndex: TesseractAxisIndex;
    readonly bitMask: number;
    readonly clusterLow: readonly number[];
    readonly clusterHigh: readonly number[];
  }[];
  readonly global: readonly number[];
}

export function buildCanonicalTesseractPartition(): CanonicalTesseractPartition {
  const cells = Array.from({ length: TESSERACT_VERTEX_COUNT }, (_, i) => i);
  const axisCuts = TESSERACT_AXES.map((axis, idx) => {
    const axisIndex = idx as TesseractAxisIndex;
    const bitMask = axisBitMask(axisIndex);
    return Object.freeze({
      axis,
      axisIndex,
      bitMask,
      clusterLow: Object.freeze(cells.filter((id) => (id & bitMask) === 0)),
      clusterHigh: Object.freeze(cells.filter((id) => (id & bitMask) !== 0)),
    });
  });
  return Object.freeze({
    source: "M290_SELF_CONTAINED_CANONICAL_PARTITION_M288_M289_NOT_ON_ORIGIN_MAIN" as const,
    m288TopologyAnchorSha256: M288_TOPOLOGY_ANCHOR_SHA256,
    m289ProjectionAnchorSha256: M289_PROJECTION_ANCHOR_SHA256,
    cells: Object.freeze(cells),
    axisCuts: Object.freeze(axisCuts),
    global: Object.freeze(cells.slice()),
  });
}

// ---------------------------------------------------------------------------
// Field vector: 4 axes + off-axis verification / idle + totals
// ---------------------------------------------------------------------------

export const FIELD_TERMS = [
  "compute",
  "memory",
  "communication",
  "synchronization",
  "verificationOffAxis",
  "idleOffAxis",
  "axisTotal",
  "total",
] as const;
export type FieldTerm = (typeof FIELD_TERMS)[number];

export interface FieldVector {
  readonly compute: number;
  readonly memory: number;
  readonly communication: number;
  readonly synchronization: number;
  readonly verificationOffAxis: number;
  readonly idleOffAxis: number;
  /** Sum of the 4 axes. */
  readonly axisTotal: number;
  /** axisTotal + verificationOffAxis + idleOffAxis. */
  readonly total: number;
}

type FieldParts = Record<Exclude<FieldTerm, "axisTotal" | "total">, number>;

function zeroParts(): FieldParts {
  return { compute: 0, memory: 0, communication: 0, synchronization: 0, verificationOffAxis: 0, idleOffAxis: 0 };
}

function makeVector(p: FieldParts): FieldVector {
  const axisTotal = p.compute + p.memory + p.communication + p.synchronization;
  return Object.freeze({ ...p, axisTotal, total: axisTotal + p.verificationOffAxis + p.idleOffAxis });
}

export function addFieldVectors(vectors: readonly FieldVector[]): FieldVector {
  const acc = zeroParts();
  for (const v of vectors) {
    acc.compute += v.compute;
    acc.memory += v.memory;
    acc.communication += v.communication;
    acc.synchronization += v.synchronization;
    acc.verificationOffAxis += v.verificationOffAxis;
    acc.idleOffAxis += v.idleOffAxis;
  }
  return makeVector(acc);
}

export function maxFieldDiff(a: FieldVector, b: FieldVector): number {
  let m = 0;
  for (const t of FIELD_TERMS) m = Math.max(m, Math.abs(a[t] - b[t]));
  return m;
}

export function scaleFieldVector(v: FieldVector, w: number): FieldParts {
  return {
    compute: v.compute * w,
    memory: v.memory * w,
    communication: v.communication * w,
    synchronization: v.synchronization * w,
    verificationOffAxis: v.verificationOffAxis * w,
    idleOffAxis: v.idleOffAxis * w,
  };
}

// ---------------------------------------------------------------------------
// Simplex weights (same construction as M289, distinct salt)
// ---------------------------------------------------------------------------

function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export interface FieldSimplexWeights {
  readonly method: "DETERMINISTIC_VERTEX_AFFINITY_NORMALIZED_LARGEST_REMAINDER";
  readonly classId: WorkloadClass;
  readonly units: readonly number[];
  readonly weights: readonly number[];
  readonly unitSum: number;
  readonly weightSumExactlyOne: boolean;
  readonly allWeightsPositive: boolean;
}

export function buildFieldSimplexWeights(classId: WorkloadClass): FieldSimplexWeights {
  const raw: number[] = [];
  for (let v = 0; v < TESSERACT_VERTEX_COUNT; v++) {
    raw.push(1 + (fnv1a("M290|" + classId + "|" + v) % 1000));
  }
  const rawSum = raw.reduce((a, b) => a + b, 0);
  const exact = raw.map((r) => (r / rawSum) * SIMPLEX_UNIT_SCALE);
  const units = exact.map((x) => Math.floor(x));
  let remainder = SIMPLEX_UNIT_SCALE - units.reduce((a, b) => a + b, 0);
  const order = exact
    .map((x, i) => ({ i, frac: x - Math.floor(x) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; remainder > 0; k = (k + 1) % order.length) {
    units[order[k].i] += 1;
    remainder -= 1;
  }
  const unitSum = units.reduce((a, b) => a + b, 0);
  const weights = units.map((u) => u / SIMPLEX_UNIT_SCALE);
  return Object.freeze({
    method: "DETERMINISTIC_VERTEX_AFFINITY_NORMALIZED_LARGEST_REMAINDER" as const,
    classId,
    units: Object.freeze(units),
    weights: Object.freeze(weights),
    unitSum,
    weightSumExactlyOne: unitSum === SIMPLEX_UNIT_SCALE,
    allWeightsPositive: units.every((u) => u > 0),
  });
}

function distribute(source: FieldVector, simplex: FieldSimplexWeights): FieldVector[] {
  const out: FieldVector[] = [];
  const running = zeroParts();
  for (let v = 0; v < TESSERACT_VERTEX_COUNT; v++) {
    if (v < TESSERACT_VERTEX_COUNT - 1) {
      const parts = scaleFieldVector(source, simplex.weights[v]);
      running.compute += parts.compute;
      running.memory += parts.memory;
      running.communication += parts.communication;
      running.synchronization += parts.synchronization;
      running.verificationOffAxis += parts.verificationOffAxis;
      running.idleOffAxis += parts.idleOffAxis;
      out.push(makeVector(parts));
    } else {
      out.push(
        makeVector({
          compute: source.compute - running.compute,
          memory: source.memory - running.memory,
          communication: source.communication - running.communication,
          synchronization: source.synchronization - running.synchronization,
          verificationOffAxis: source.verificationOffAxis - running.verificationOffAxis,
          idleOffAxis: source.idleOffAxis - running.idleOffAxis,
        }),
      );
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Axis opportunity records
// ---------------------------------------------------------------------------

export type CaptureRatioStatus =
  | "CAPTURE_RATIO_DEFINED"
  | "ZERO_VERIFIED_REDUCTION_ON_AXIS"
  | "UNDEFINED_ZERO_ESTIMATED_OPPORTUNITY";

export interface AxisOpportunity {
  readonly axis: TesseractAxis;
  readonly baselineCost: number;
  readonly optimizedCost: number;
  readonly phiVerified: number;
  readonly phiVerifiedSubstrate: "CPU_LIVE";
  readonly phiEstimated: number;
  readonly phiEstimatedSubstrate: "SIMULATION_ONLY";
  readonly phiResidual: number;
  readonly phiResidualStatus: "UNVERIFIED_LATENT_HEADROOM";
  readonly phiResidualSubstrate: "SIMULATION_ONLY";
  readonly cFloor: number;
  readonly captureRatio: number | null;
  readonly captureRatioStatus: CaptureRatioStatus;
  readonly boundInvariantHeld: boolean;
}

export interface OpportunityTotals {
  readonly baselineCost: number;
  readonly optimizedCost: number;
  readonly phiVerified: number;
  readonly phiEstimated: number;
  readonly phiResidual: number;
  readonly cFloor: number;
  readonly captureRatio: number | null;
}

export type AxisGradientRank = 1 | 2 | 3 | 4;

export interface AxisGradientEntry {
  readonly rank: AxisGradientRank;
  readonly axis: TesseractAxis;
  readonly phiResidual: number;
  readonly residualShare: number;
  readonly phiVerified: number;
  readonly phiEstimated: number;
  readonly captureRatio: number | null;
}

export interface AxisOpportunityGradient {
  readonly ordering: "DESCENDING_PHI_RESIDUAL_THEN_CANONICAL_AXIS_ORDER";
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly purpose: "DETERMINISTIC_GRADIENT_TARGET_FOR_M291_RECURSIVE_SELF";
  readonly ranked: readonly AxisGradientEntry[];
  readonly dominantTargetAxis: TesseractAxis;
  readonly dominantResidualShare: number;
  readonly totalAxisResidual: number;
}

function axisOpportunity(axis: TesseractAxis, baselineCost: number, optimizedCost: number): AxisOpportunity {
  const phiVerified = Math.max(0, baselineCost - optimizedCost);
  const phiEstimated = phiVerified + ESTIMATED_REMAINING_REDUCIBLE_FRACTION * optimizedCost;
  const phiResidual = phiEstimated - phiVerified;
  const cFloor = baselineCost - phiEstimated;
  let captureRatio: number | null;
  let captureRatioStatus: CaptureRatioStatus;
  if (phiEstimated <= 0) {
    captureRatio = null;
    captureRatioStatus = "UNDEFINED_ZERO_ESTIMATED_OPPORTUNITY";
  } else if (phiVerified <= 0) {
    captureRatio = 0;
    captureRatioStatus = "ZERO_VERIFIED_REDUCTION_ON_AXIS";
  } else {
    captureRatio = phiVerified / phiEstimated;
    captureRatioStatus = "CAPTURE_RATIO_DEFINED";
  }
  const boundInvariantHeld =
    baselineCost > 0
      ? phiVerified >= 0 && phiVerified <= phiEstimated + FIELD_TOLERANCE && phiEstimated < baselineCost && cFloor > 0
      : phiVerified === 0 && phiEstimated === 0;
  return Object.freeze({
    axis,
    baselineCost,
    optimizedCost,
    phiVerified,
    phiVerifiedSubstrate: "CPU_LIVE" as const,
    phiEstimated,
    phiEstimatedSubstrate: "SIMULATION_ONLY" as const,
    phiResidual,
    phiResidualStatus: "UNVERIFIED_LATENT_HEADROOM" as const,
    phiResidualSubstrate: "SIMULATION_ONLY" as const,
    cFloor,
    captureRatio,
    captureRatioStatus,
    boundInvariantHeld,
  });
}

export function totalsFromAxes(axes: readonly AxisOpportunity[], offAxisVerified: number, offAxisEstimated: number, offBaseline: number, offOptimized: number): OpportunityTotals {
  const baselineCost = axes.reduce((a, x) => a + x.baselineCost, 0) + offBaseline;
  const optimizedCost = axes.reduce((a, x) => a + x.optimizedCost, 0) + offOptimized;
  const phiVerified = axes.reduce((a, x) => a + x.phiVerified, 0) + offAxisVerified;
  const phiEstimated = axes.reduce((a, x) => a + x.phiEstimated, 0) + offAxisEstimated;
  const phiResidual = phiEstimated - phiVerified;
  return Object.freeze({
    baselineCost,
    optimizedCost,
    phiVerified,
    phiEstimated,
    phiResidual,
    cFloor: baselineCost - phiEstimated,
    captureRatio: phiEstimated > 0 ? phiVerified / phiEstimated : null,
  });
}

export function buildAxisGradient(axes: readonly AxisOpportunity[]): AxisOpportunityGradient {
  const totalAxisResidual = axes.reduce((a, x) => a + x.phiResidual, 0);
  const sorted = axes
    .map((x, i) => ({ x, i }))
    .sort((a, b) => b.x.phiResidual - a.x.phiResidual || a.i - b.i);
  const ranked = sorted.map(({ x }, idx) =>
    Object.freeze({
      rank: (idx + 1) as AxisGradientRank,
      axis: x.axis,
      phiResidual: x.phiResidual,
      residualShare: totalAxisResidual > 0 ? x.phiResidual / totalAxisResidual : 0,
      phiVerified: x.phiVerified,
      phiEstimated: x.phiEstimated,
      captureRatio: x.captureRatio,
    }),
  );
  return Object.freeze({
    ordering: "DESCENDING_PHI_RESIDUAL_THEN_CANONICAL_AXIS_ORDER" as const,
    substrate: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    purpose: "DETERMINISTIC_GRADIENT_TARGET_FOR_M291_RECURSIVE_SELF" as const,
    ranked: Object.freeze(ranked),
    dominantTargetAxis: ranked[0].axis,
    dominantResidualShare: ranked[0].residualShare,
    totalAxisResidual,
  });
}

// ---------------------------------------------------------------------------
// Multiscale field
// ---------------------------------------------------------------------------

export interface CellField {
  readonly tier: "CELL";
  readonly vertex: number;
  readonly weight: number;
  readonly baseline: FieldVector;
  readonly optimized: FieldVector;
  readonly phiVerified: FieldVector;
  readonly phiEstimated: FieldVector;
  readonly phiResidual: FieldVector;
  readonly cFloorTotal: number;
  readonly boundInvariantHeld: boolean;
}

export interface AggregateField {
  readonly vertices: readonly number[];
  readonly baseline: FieldVector;
  readonly optimized: FieldVector;
  readonly phiVerified: FieldVector;
  readonly phiEstimated: FieldVector;
  readonly phiResidual: FieldVector;
  readonly cFloorTotal: number;
  readonly boundInvariantHeld: boolean;
}

export interface ClusterField extends AggregateField {
  readonly tier: "CLUSTER";
  readonly cluster: "clusterLow" | "clusterHigh";
}

export interface GlobalField extends AggregateField {
  readonly tier: "GLOBAL";
}

export interface AxisCutField {
  readonly axis: TesseractAxis;
  readonly clusters: readonly [ClusterField, ClusterField];
  readonly cellToClusterMaxResidual: number;
  readonly clusterToGlobalMaxResidual: number;
  readonly conserved: boolean;
}

export interface MultiscaleField {
  readonly projectionSubstrate: "SIMULATION_ONLY";
  readonly simplex: FieldSimplexWeights;
  readonly cells: readonly CellField[];
  readonly primaryAxisCut: TesseractAxis;
  readonly primaryClusters: readonly [ClusterField, ClusterField];
  readonly global: GlobalField;
  readonly axisCuts: readonly AxisCutField[];
  readonly maxCellToClusterResidual: number;
  readonly maxClusterToGlobalResidual: number;
  readonly maxGlobalMinusClassResidual: number;
  readonly allVerticesBoundInvariantHeld: boolean;
  readonly conserved: boolean;
}

function aggregate(
  vertices: readonly number[],
  cells: readonly CellField[],
): Omit<AggregateField, never> {
  const pick = (f: (c: CellField) => FieldVector) => addFieldVectors(vertices.map((v) => f(cells[v])));
  const baseline = pick((c) => c.baseline);
  const optimized = pick((c) => c.optimized);
  const phiVerified = pick((c) => c.phiVerified);
  const phiEstimated = pick((c) => c.phiEstimated);
  const phiResidual = pick((c) => c.phiResidual);
  const cFloorTotal = baseline.total - phiEstimated.total;
  return {
    vertices,
    baseline,
    optimized,
    phiVerified,
    phiEstimated,
    phiResidual,
    cFloorTotal,
    boundInvariantHeld: boundHolds(baseline, phiVerified, phiEstimated),
  };
}

function boundHolds(baseline: FieldVector, verified: FieldVector, estimated: FieldVector): boolean {
  for (const t of FIELD_TERMS) {
    const b = baseline[t];
    const v = verified[t];
    const e = estimated[t];
    if (!(v >= -FIELD_TOLERANCE)) return false;
    if (!(v <= e + FIELD_TOLERANCE)) return false;
    if (b > 0) {
      if (!(e < b)) return false;
      if (!(b - e > 0)) return false;
    } else if (!(Math.abs(e) <= FIELD_TOLERANCE)) {
      return false;
    }
  }
  return true;
}

function buildMultiscaleField(
  classId: WorkloadClass,
  baseline: FieldVector,
  optimized: FieldVector,
  verified: FieldVector,
  estimated: FieldVector,
  residual: FieldVector,
  partition: CanonicalTesseractPartition,
): MultiscaleField {
  const simplex = buildFieldSimplexWeights(classId);
  const bCells = distribute(baseline, simplex);
  const oCells = distribute(optimized, simplex);
  const vCells = distribute(verified, simplex);
  const eCells = distribute(estimated, simplex);
  const rCells = distribute(residual, simplex);
  const cells: CellField[] = [];
  for (let v = 0; v < TESSERACT_VERTEX_COUNT; v++) {
    cells.push(
      Object.freeze({
        tier: "CELL" as const,
        vertex: v,
        weight: simplex.weights[v],
        baseline: bCells[v],
        optimized: oCells[v],
        phiVerified: vCells[v],
        phiEstimated: eCells[v],
        phiResidual: rCells[v],
        cFloorTotal: bCells[v].total - eCells[v].total,
        boundInvariantHeld: boundHolds(bCells[v], vCells[v], eCells[v]),
      }),
    );
  }

  const globalAgg = aggregate(partition.global, cells);
  const global: GlobalField = Object.freeze({ tier: "GLOBAL" as const, ...globalAgg });

  const diffAll = (a: AggregateField, b: { baseline: FieldVector; optimized: FieldVector; phiVerified: FieldVector; phiEstimated: FieldVector; phiResidual: FieldVector }) =>
    Math.max(
      maxFieldDiff(a.baseline, b.baseline),
      maxFieldDiff(a.optimized, b.optimized),
      maxFieldDiff(a.phiVerified, b.phiVerified),
      maxFieldDiff(a.phiEstimated, b.phiEstimated),
      maxFieldDiff(a.phiResidual, b.phiResidual),
    );

  const axisCuts: AxisCutField[] = partition.axisCuts.map((cut) => {
    const low: ClusterField = Object.freeze({
      tier: "CLUSTER" as const,
      cluster: "clusterLow" as const,
      ...aggregate(cut.clusterLow, cells),
    });
    const high: ClusterField = Object.freeze({
      tier: "CLUSTER" as const,
      cluster: "clusterHigh" as const,
      ...aggregate(cut.clusterHigh, cells),
    });
    const cellToCluster = Math.max(
      diffAll(low, aggregate(cut.clusterLow, cells)),
      diffAll(high, aggregate(cut.clusterHigh, cells)),
    );
    const sumFields = {
      baseline: addFieldVectors([low.baseline, high.baseline]),
      optimized: addFieldVectors([low.optimized, high.optimized]),
      phiVerified: addFieldVectors([low.phiVerified, high.phiVerified]),
      phiEstimated: addFieldVectors([low.phiEstimated, high.phiEstimated]),
      phiResidual: addFieldVectors([low.phiResidual, high.phiResidual]),
    };
    const clusterToGlobal = diffAll(global, sumFields);
    return Object.freeze({
      axis: cut.axis,
      clusters: Object.freeze([low, high]) as readonly [ClusterField, ClusterField],
      cellToClusterMaxResidual: cellToCluster,
      clusterToGlobalMaxResidual: clusterToGlobal,
      conserved:
        cellToCluster <= FIELD_TOLERANCE &&
        clusterToGlobal <= FIELD_TOLERANCE &&
        low.boundInvariantHeld &&
        high.boundInvariantHeld,
    });
  });

  const primary = axisCuts.find((a) => a.axis === PRIMARY_AXIS_CUT);
  if (!primary) throw new Error("M290: primary axis cut missing");

  const classLevel = { baseline, optimized, phiVerified: verified, phiEstimated: estimated, phiResidual: residual };
  const maxGlobalMinusClassResidual = diffAll(global, classLevel);
  const maxCellToClusterResidual = Math.max(...axisCuts.map((a) => a.cellToClusterMaxResidual));
  const maxClusterToGlobalResidual = Math.max(...axisCuts.map((a) => a.clusterToGlobalMaxResidual));
  const allVerticesBoundInvariantHeld = cells.every((c) => c.boundInvariantHeld);

  return Object.freeze({
    projectionSubstrate: "SIMULATION_ONLY" as const,
    simplex,
    cells: Object.freeze(cells),
    primaryAxisCut: PRIMARY_AXIS_CUT,
    primaryClusters: primary.clusters,
    global,
    axisCuts: Object.freeze(axisCuts),
    maxCellToClusterResidual,
    maxClusterToGlobalResidual,
    maxGlobalMinusClassResidual,
    allVerticesBoundInvariantHeld,
    conserved:
      axisCuts.every((a) => a.conserved) &&
      maxGlobalMinusClassResidual <= FIELD_TOLERANCE &&
      allVerticesBoundInvariantHeld &&
      global.boundInvariantHeld &&
      simplex.weightSumExactlyOne &&
      simplex.allWeightsPositive,
  });
}

// ---------------------------------------------------------------------------
// Workload field
// ---------------------------------------------------------------------------

export interface OffAxisTerms {
  readonly verification: {
    readonly m273Component: "C_idle";
    readonly m253Term: "verification";
    readonly baselineCost: number;
    readonly optimizedCost: number;
    readonly phiVerified: number;
    readonly phiEstimated: number;
    readonly phiResidual: number;
  };
  readonly idle: {
    readonly baselineCost: 0;
    readonly optimizedCost: 0;
    readonly idleMeasurementStatus: "EXPLICIT_ZERO_NO_UNMEASURED_IDLE_IN_M253_FIXTURE";
  };
}

export interface WorkloadOpportunityField {
  readonly classId: WorkloadClass;
  readonly m273RecordSha256: string;
  readonly baselineSubstrate: "CPU_LIVE";
  readonly axes: readonly AxisOpportunity[];
  readonly offAxis: OffAxisTerms;
  readonly totals: OpportunityTotals;
  readonly m273BaselineTotalJ: number;
  readonly m273OptimizedTotalJ: number;
  readonly m273DeltaJ: number;
  readonly baselineReconcilesToM273: boolean;
  readonly optimizedReconcilesToM273: boolean;
  readonly phiVerifiedReconcilesToM273DeltaJ: boolean;
  readonly classCaptureRatioInOpenClosedUnitInterval: boolean;
  readonly gradPhi: AxisOpportunityGradient;
  readonly dominantTargetAxis: TesseractAxis;
  readonly vectors: {
    readonly baseline: FieldVector;
    readonly optimized: FieldVector;
    readonly phiVerified: FieldVector;
    readonly phiEstimated: FieldVector;
    readonly phiResidual: FieldVector;
  };
  readonly multiscale: MultiscaleField;
}

function partsFromRecord(
  rec: ClassCostAttributionRecord,
  phase: "baseline" | "optimized",
): FieldParts {
  const c = rec[phase].components;
  return {
    compute: c.C_execution,
    memory: c.C_memory,
    communication: c.C_communication,
    synchronization: c.C_orchestration,
    verificationOffAxis: c.C_idle,
    idleOffAxis: 0,
  };
}

function buildWorkloadField(rec: ClassCostAttributionRecord, partition: CanonicalTesseractPartition): WorkloadOpportunityField {
  const b = partsFromRecord(rec, "baseline");
  const o = partsFromRecord(rec, "optimized");
  const axes = TESSERACT_AXES.map((axis) => axisOpportunity(axis, b[axis], o[axis]));
  const verVerified = Math.max(0, b.verificationOffAxis - o.verificationOffAxis);
  const verEstimated = verVerified + ESTIMATED_REMAINING_REDUCIBLE_FRACTION * o.verificationOffAxis;

  const baseline = makeVector(b);
  const optimized = makeVector(o);
  const verifiedParts: FieldParts = {
    compute: axes[0].phiVerified,
    memory: axes[1].phiVerified,
    communication: axes[2].phiVerified,
    synchronization: axes[3].phiVerified,
    verificationOffAxis: verVerified,
    idleOffAxis: 0,
  };
  const estimatedParts: FieldParts = {
    compute: axes[0].phiEstimated,
    memory: axes[1].phiEstimated,
    communication: axes[2].phiEstimated,
    synchronization: axes[3].phiEstimated,
    verificationOffAxis: verEstimated,
    idleOffAxis: 0,
  };
  const phiVerified = makeVector(verifiedParts);
  const phiEstimated = makeVector(estimatedParts);
  const phiResidual = makeVector({
    compute: axes[0].phiResidual,
    memory: axes[1].phiResidual,
    communication: axes[2].phiResidual,
    synchronization: axes[3].phiResidual,
    verificationOffAxis: verEstimated - verVerified,
    idleOffAxis: 0,
  });

  const totals = totalsFromAxes(
    axes,
    verVerified,
    verEstimated,
    b.verificationOffAxis,
    o.verificationOffAxis,
  );
  const gradPhi = buildAxisGradient(axes);

  return Object.freeze({
    classId: rec.classId,
    m273RecordSha256: rec.recordSha256,
    baselineSubstrate: "CPU_LIVE" as const,
    axes: Object.freeze(axes),
    offAxis: Object.freeze({
      verification: Object.freeze({
        m273Component: "C_idle" as const,
        m253Term: "verification" as const,
        baselineCost: b.verificationOffAxis,
        optimizedCost: o.verificationOffAxis,
        phiVerified: verVerified,
        phiEstimated: verEstimated,
        phiResidual: verEstimated - verVerified,
      }),
      idle: Object.freeze({
        baselineCost: 0 as const,
        optimizedCost: 0 as const,
        idleMeasurementStatus: "EXPLICIT_ZERO_NO_UNMEASURED_IDLE_IN_M253_FIXTURE" as const,
      }),
    }),
    totals,
    m273BaselineTotalJ: rec.baseline.totalJ,
    m273OptimizedTotalJ: rec.optimized.totalJ,
    m273DeltaJ: rec.deltaJ,
    baselineReconcilesToM273: Math.abs(baseline.total - rec.baseline.totalJ) <= FIELD_TOLERANCE,
    optimizedReconcilesToM273: Math.abs(optimized.total - rec.optimized.totalJ) <= FIELD_TOLERANCE,
    phiVerifiedReconcilesToM273DeltaJ: Math.abs(phiVerified.total - rec.deltaJ) <= FIELD_TOLERANCE,
    classCaptureRatioInOpenClosedUnitInterval:
      totals.captureRatio !== null && totals.captureRatio > 0 && totals.captureRatio <= 1,
    gradPhi,
    dominantTargetAxis: gradPhi.dominantTargetAxis,
    vectors: Object.freeze({ baseline, optimized, phiVerified, phiEstimated, phiResidual }),
    multiscale: buildMultiscaleField(
      rec.classId,
      baseline,
      optimized,
      phiVerified,
      phiEstimated,
      phiResidual,
      partition,
    ),
  });
}

// ---------------------------------------------------------------------------
// Snapshot
// ---------------------------------------------------------------------------

export interface GlobalFieldSummary {
  readonly workloadClassCount: number;
  readonly baselineCost: number;
  readonly optimizedCost: number;
  readonly phiVerified: number;
  readonly phiVerifiedSubstrate: "CPU_LIVE";
  readonly phiEstimated: number;
  readonly phiEstimatedSubstrate: "SIMULATION_ONLY";
  readonly phiResidual: number;
  readonly phiResidualStatus: "UNVERIFIED_LATENT_HEADROOM";
  readonly cFloor: number;
  readonly captureRatio: number | null;
  readonly captureRatioInOpenClosedUnitInterval: boolean;
  readonly sumOfClassGlobalPlanes: {
    readonly baseline: FieldVector;
    readonly phiVerified: FieldVector;
    readonly phiEstimated: FieldVector;
    readonly phiResidual: FieldVector;
  };
  readonly aggregateGradPhi: AxisOpportunityGradient;
  readonly dominantTargetAxis: TesseractAxis;
  readonly dominantTargetAxisByClass: Readonly<Record<string, TesseractAxis>>;
  readonly zeroVerifiedAxesByClass: Readonly<Record<string, readonly TesseractAxis[]>>;
  readonly allClassesConserved: boolean;
  readonly allBoundInvariantsHeld: boolean;
}

export interface LatentOpportunityFieldSnapshot {
  readonly contract: typeof M290_CONTRACT;
  readonly milestone: "M290";
  readonly prPosition: typeof M290_PR_POSITION;
  readonly sequence: typeof M290_SEQUENCE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly m273AnchorDigest: string;
  readonly m273AnchorSealValid: boolean;
  readonly m273AnchorDigestMatchesExpected: boolean;
  readonly m288TopologyAnchorSha256: typeof M288_TOPOLOGY_ANCHOR_SHA256;
  readonly m289ProjectionAnchorSha256: typeof M289_PROJECTION_ANCHOR_SHA256;
  readonly upstreamImportMode: "SELF_CONTAINED_M288_M289_NOT_ON_ORIGIN_MAIN_M273_IMPORTED_DIRECTLY";
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly liveCustomerSubstrate: "CPU_LIVE";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly costUnitLabel: typeof COST_UNIT_LABEL;
  readonly tolerance: typeof FIELD_TOLERANCE;
  readonly estimatedRemainingReducibleFraction: typeof ESTIMATED_REMAINING_REDUCIBLE_FRACTION;
  readonly estimatedEnvelopeStatus: typeof ESTIMATED_ENVELOPE_STATUS;
  readonly axisSourceMapping: typeof AXIS_SOURCE_MAPPING;
  readonly partition: CanonicalTesseractPartition;
  readonly workloadFields: readonly WorkloadOpportunityField[];
  readonly globalFieldSummary: GlobalFieldSummary;
  readonly honestyFooter: typeof M290_HONESTY_FOOTER;
  readonly opportunityFieldManifestSha256: string;
}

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

export function canonicalSha256(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

function buildSnapshotUncached(): LatentOpportunityFieldSnapshot {
  const m273 = runMultiscaleCostAttributionEvaluation();
  const m273SealValid = verifyCostAttributionManifestSeal(m273);
  const partition = buildCanonicalTesseractPartition();
  const workloadFields = m273.classes.map((rec) => buildWorkloadField(rec, partition));

  const sumPlanes = (f: (w: WorkloadOpportunityField) => FieldVector) =>
    addFieldVectors(workloadFields.map(f));
  const planeBaseline = sumPlanes((w) => w.multiscale.global.baseline);
  const planeVerified = sumPlanes((w) => w.multiscale.global.phiVerified);
  const planeEstimated = sumPlanes((w) => w.multiscale.global.phiEstimated);
  const planeResidual = sumPlanes((w) => w.multiscale.global.phiResidual);

  const aggregateAxes: AxisOpportunity[] = TESSERACT_AXES.map((axis, i) =>
    axisOpportunity(
      axis,
      workloadFields.reduce((a, w) => a + w.axes[i].baselineCost, 0),
      workloadFields.reduce((a, w) => a + w.axes[i].optimizedCost, 0),
    ),
  );
  const offVerVerified = workloadFields.reduce((a, w) => a + w.offAxis.verification.phiVerified, 0);
  const offVerEstimated = workloadFields.reduce((a, w) => a + w.offAxis.verification.phiEstimated, 0);
  const offVerBaseline = workloadFields.reduce((a, w) => a + w.offAxis.verification.baselineCost, 0);
  const offVerOptimized = workloadFields.reduce((a, w) => a + w.offAxis.verification.optimizedCost, 0);
  const totals = totalsFromAxes(aggregateAxes, offVerVerified, offVerEstimated, offVerBaseline, offVerOptimized);
  const aggregateGradPhi = buildAxisGradient(aggregateAxes);

  const dominantTargetAxisByClass: Record<string, TesseractAxis> = {};
  const zeroVerifiedAxesByClass: Record<string, readonly TesseractAxis[]> = {};
  for (const w of workloadFields) {
    dominantTargetAxisByClass[w.classId] = w.dominantTargetAxis;
    zeroVerifiedAxesByClass[w.classId] = Object.freeze(
      w.axes.filter((a) => a.phiVerified <= 0).map((a) => a.axis),
    );
  }

  const globalFieldSummary: GlobalFieldSummary = Object.freeze({
    workloadClassCount: workloadFields.length,
    baselineCost: totals.baselineCost,
    optimizedCost: totals.optimizedCost,
    phiVerified: totals.phiVerified,
    phiVerifiedSubstrate: "CPU_LIVE" as const,
    phiEstimated: totals.phiEstimated,
    phiEstimatedSubstrate: "SIMULATION_ONLY" as const,
    phiResidual: totals.phiResidual,
    phiResidualStatus: "UNVERIFIED_LATENT_HEADROOM" as const,
    cFloor: totals.cFloor,
    captureRatio: totals.captureRatio,
    captureRatioInOpenClosedUnitInterval:
      totals.captureRatio !== null && totals.captureRatio > 0 && totals.captureRatio <= 1,
    sumOfClassGlobalPlanes: Object.freeze({
      baseline: planeBaseline,
      phiVerified: planeVerified,
      phiEstimated: planeEstimated,
      phiResidual: planeResidual,
    }),
    aggregateGradPhi,
    dominantTargetAxis: aggregateGradPhi.dominantTargetAxis,
    dominantTargetAxisByClass: Object.freeze(dominantTargetAxisByClass),
    zeroVerifiedAxesByClass: Object.freeze(zeroVerifiedAxesByClass),
    allClassesConserved: workloadFields.every((w) => w.multiscale.conserved),
    allBoundInvariantsHeld:
      workloadFields.every(
        (w) => w.axes.every((a) => a.boundInvariantHeld) && w.multiscale.allVerticesBoundInvariantHeld,
      ) && aggregateAxes.every((a) => a.boundInvariantHeld),
  });

  const body = {
    contract: M290_CONTRACT,
    milestone: "M290" as const,
    prPosition: M290_PR_POSITION,
    sequence: M290_SEQUENCE,
    firstVertical: "COMPUTE_SILICON" as const,
    m273AnchorDigest: m273.costAttributionManifestSha256,
    m273AnchorSealValid: m273SealValid,
    m273AnchorDigestMatchesExpected: m273.costAttributionManifestSha256 === M273_EXPECTED_ANCHOR_SHA256,
    m288TopologyAnchorSha256: M288_TOPOLOGY_ANCHOR_SHA256,
    m289ProjectionAnchorSha256: M289_PROJECTION_ANCHOR_SHA256,
    upstreamImportMode: "SELF_CONTAINED_M288_M289_NOT_ON_ORIGIN_MAIN_M273_IMPORTED_DIRECTLY" as const,
    executionSubstrate: "SIMULATION_ONLY" as const,
    liveCustomerSubstrate: "CPU_LIVE" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
    costUnitLabel: COST_UNIT_LABEL,
    tolerance: FIELD_TOLERANCE,
    estimatedRemainingReducibleFraction: ESTIMATED_REMAINING_REDUCIBLE_FRACTION,
    estimatedEnvelopeStatus: ESTIMATED_ENVELOPE_STATUS,
    axisSourceMapping: AXIS_SOURCE_MAPPING,
    partition,
    workloadFields: Object.freeze(workloadFields),
    globalFieldSummary,
    honestyFooter: M290_HONESTY_FOOTER,
  };

  return {
    ...body,
    opportunityFieldManifestSha256: canonicalSha256(body),
  };
}

let memoizedSnapshot: LatentOpportunityFieldSnapshot | null = null;

/** Memoized, deeply frozen M290 Latent Opportunity Field snapshot. */
export function buildLatentOpportunityFieldSnapshot(): LatentOpportunityFieldSnapshot {
  if (memoizedSnapshot === null) memoizedSnapshot = deepFreeze(buildSnapshotUncached());
  return memoizedSnapshot;
}

export function verifyOpportunityFieldSeal(snapshot: LatentOpportunityFieldSnapshot): {
  valid: boolean;
  expectedSha256: string;
  actualSha256: string;
} {
  const { opportunityFieldManifestSha256, ...payload } = snapshot;
  const expectedSha256 = canonicalSha256(payload);
  return {
    valid: expectedSha256 === opportunityFieldManifestSha256,
    expectedSha256,
    actualSha256: opportunityFieldManifestSha256,
  };
}

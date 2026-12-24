/**
 * M289 - Cost-Conserving CELL -> CLUSTER -> GLOBAL Projection & 6-Term Cost Suture
 * (PR 2 of 20 in the M288-M307 sequential additive rollout, Compute/Silicon first vertical).
 *
 * First-vertical suture. The landed M273 cost attribution decomposes each
 * CPU_LIVE workload cost J into 5 additive components and maps the M253
 * verification term onto C_idle (RELABELED_VERIFICATION_AS_IDLE). That
 * relabeling conserves total cost but conflates verification work with idle
 * time. M289 restores the explicit 6-term decomposition without altering any
 * total:
 *
 *   J = cCompute + cMemory + cCommunication + cSynchronization
 *       + cVerification + cIdle
 *
 *   cCompute          <- M273 C_execution     (= M253 execution)
 *   cMemory           <- M273 C_memory        (= M253 memory)
 *   cCommunication    <- M273 C_communication (= M253 communication)
 *   cSynchronization  <- M273 C_orchestration (= M253 orchestration: scheduling /
 *                        dispatch coordination overhead)
 *   cVerification     <- M273 C_idle          (= M253 verification, restored)
 *   cIdle             <- 0, explicit: the M253 fixture has no measured idle term
 *                        (idleMeasurementStatus EXPLICIT_ZERO_NO_UNMEASURED_IDLE_IN_M253_FIXTURE)
 *
 * Cost-conserving multiscale projection. Each workload class phase (baseline
 * and optimized) 6-term vector is distributed over the 16 CELL vertices of the
 * canonical 4D tesseract (16 cells 0..15; 2 complementary 8-cell clusters per
 * axis cut; 1 global 16-cell plane) with deterministic normalized simplex
 * weights that sum to exactly 1. Each CELL vector is the term-wise product of
 * the class vector and its weight; the last vertex absorbs the floating-point
 * residual so CELL sums equal the class vector exactly. CLUSTER vectors are
 * exact sums of their 8 constituent CELL vectors and GLOBAL is the exact sum
 * of the 2 CLUSTER vectors, so cost is conserved at every tier and every axis
 * cut yields the same GLOBAL total.
 *
 * The M288 topology module (PR #307) is not landed on origin/main at build
 * time, so this module is self-contained and records the M288 topology anchor
 * digest rather than importing it.
 *
 * Honesty boundaries: the projection is SIMULATION_ONLY, evidenceOnly: true,
 * canOverrideCpuGate: false. CPU_LIVE is the sole live customer execution
 * substrate. All figures are deterministic CPU cost-model units; ratios and
 * deltas are model deltas, never achieved customer savings
 * (customerSavingsStatus UNMEASURED_UNTIL_CUSTOMER_RUN).
 *
 * Pure computation: no writes, no persistence, no network.
 */

import { createHash } from "node:crypto";
import {
  runMultiscaleCostAttributionEvaluation,
  verifyCostAttributionManifestSeal,
  SOURCE_TERM_MAPPING,
  type CostDecomposition,
} from "../self-advancement/multiscale-cost-attribution";
import {
  runProductionExecutionHarness,
  type CostBreakdown5Term,
  type WorkloadClass,
} from "../production-execution/recursive-cost-harness";

export const M289_CONTRACT = "aethel.multiscale-chip.cost-conserving-projection/1" as const;
export const M289_MILESTONE = "M289" as const;
export const M289_PR_POSITION = "PR 2 of 20" as const;
export const M289_SEQUENCE = "M288-M307 Convergent Multiscale Virtual Chip" as const;

export const M289_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".' as const;

export const M273_EXPECTED_ANCHOR_SHA256 =
  "2c4049f4efbd6a3dd50bf105baaf22452db1121d648c8e5e5eedf0c7da4a2455" as const;
export const M288_TOPOLOGY_ANCHOR_SHA256 =
  "7a78e3f13b5acfcbfd659523e011cc7929bc0a843ee9cd5a7b6b221649e0ec91" as const;

export const PROJECTION_TOLERANCE = 1e-9 as const;
export const SIMPLEX_UNIT_SCALE = 1_000_000_000_000 as const;
export const IDLE_MEASUREMENT_STATUS = "EXPLICIT_ZERO_NO_UNMEASURED_IDLE_IN_M253_FIXTURE" as const;
export const COST_UNIT_LABEL = "DETERMINISTIC_CPU_COST_MODEL_UNITS" as const;

// ---------------------------------------------------------------------------
// Canonical 4D tesseract partition (self-contained mirror of M288 conventions:
// axis index 0 = compute uses bit 3, so the compute cut splits 0..7 / 8..15).
// ---------------------------------------------------------------------------

export const TESSERACT_AXES = ["compute", "memory", "communication", "synchronization"] as const;
export type TesseractAxis = (typeof TESSERACT_AXES)[number];
export type TesseractAxisIndex = 0 | 1 | 2 | 3;
export const TESSERACT_VERTEX_COUNT = 16 as const;
export const PRIMARY_AXIS_CUT: TesseractAxis = "compute";

export function axisBitMask(axisIndex: TesseractAxisIndex): number {
  return 1 << (3 - axisIndex);
}

export interface CanonicalTesseractPartition {
  readonly source: "M289_SELF_CONTAINED_CANONICAL_PARTITION_M288_NOT_ON_ORIGIN_MAIN";
  readonly m288TopologyAnchorSha256: typeof M288_TOPOLOGY_ANCHOR_SHA256;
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
    source: "M289_SELF_CONTAINED_CANONICAL_PARTITION_M288_NOT_ON_ORIGIN_MAIN" as const,
    m288TopologyAnchorSha256: M288_TOPOLOGY_ANCHOR_SHA256,
    cells: Object.freeze(cells),
    axisCuts: Object.freeze(axisCuts),
    global: Object.freeze(cells.slice()),
  });
}

// ---------------------------------------------------------------------------
// 6-term cost vector
// ---------------------------------------------------------------------------

export const SIX_TERMS = [
  "cCompute",
  "cMemory",
  "cCommunication",
  "cSynchronization",
  "cVerification",
  "cIdle",
] as const;
export type SixTerm = (typeof SIX_TERMS)[number];

export interface SixTermCostVector {
  readonly cCompute: number;
  readonly cMemory: number;
  readonly cCommunication: number;
  readonly cSynchronization: number;
  readonly cVerification: number;
  readonly cIdle: number;
  readonly total: number;
}

export function sixTermSum(v: Omit<SixTermCostVector, "total">): number {
  return SIX_TERMS.reduce((acc, t) => acc + v[t], 0);
}

function makeVector(parts: Omit<SixTermCostVector, "total">): SixTermCostVector {
  return Object.freeze({ ...parts, total: sixTermSum(parts) });
}

function zeroParts(): Record<SixTerm, number> {
  return { cCompute: 0, cMemory: 0, cCommunication: 0, cSynchronization: 0, cVerification: 0, cIdle: 0 };
}

export function addVectors(vectors: readonly SixTermCostVector[]): SixTermCostVector {
  const acc = zeroParts();
  for (const v of vectors) for (const t of SIX_TERMS) acc[t] += v[t];
  return makeVector(acc);
}

/** Max absolute term-wise (including total) difference between two vectors. */
export function maxVectorDiff(a: SixTermCostVector, b: SixTermCostVector): number {
  let m = Math.abs(a.total - b.total);
  for (const t of SIX_TERMS) m = Math.max(m, Math.abs(a[t] - b[t]));
  return m;
}

export function allTermsNonNegative(v: SixTermCostVector): boolean {
  return SIX_TERMS.every((t) => Number.isFinite(v[t]) && v[t] >= 0) && v.total >= 0;
}

// ---------------------------------------------------------------------------
// First-vertical suture: M273 5-component -> M289 6-term
// ---------------------------------------------------------------------------

export type CostPhase = "BASELINE" | "OPTIMIZED";

export const SIX_TERM_SOURCE_MAPPING = Object.freeze([
  Object.freeze({ term: "cCompute" as const, m273Component: "C_execution" as const, m253Term: "execution" as const }),
  Object.freeze({ term: "cMemory" as const, m273Component: "C_memory" as const, m253Term: "memory" as const }),
  Object.freeze({ term: "cCommunication" as const, m273Component: "C_communication" as const, m253Term: "communication" as const }),
  Object.freeze({
    term: "cSynchronization" as const,
    m273Component: "C_orchestration" as const,
    m253Term: "orchestration" as const,
  }),
  Object.freeze({
    term: "cVerification" as const,
    m273Component: "C_idle" as const,
    m253Term: "verification" as const,
    restoredFrom: "M273_RELABELED_VERIFICATION_AS_IDLE" as const,
  }),
  Object.freeze({
    term: "cIdle" as const,
    m273Component: null,
    m253Term: null,
    idleMeasurementStatus: IDLE_MEASUREMENT_STATUS,
  }),
]);

export function sutureSixTerms(decomposition: CostDecomposition): SixTermCostVector {
  const c = decomposition.components;
  return makeVector({
    cCompute: c.C_execution,
    cMemory: c.C_memory,
    cCommunication: c.C_communication,
    cSynchronization: c.C_orchestration,
    cVerification: c.C_idle,
    cIdle: 0,
  });
}

export interface SutureReconciliationRecord {
  readonly classId: WorkloadClass;
  readonly phase: CostPhase;
  readonly substrate: "CPU_LIVE";
  readonly m273Components: CostDecomposition["components"];
  readonly m253Breakdown: CostBreakdown5Term;
  readonly sixTerm: SixTermCostVector;
  readonly m273LegacyTotal: number;
  readonly m253TotalJ: number;
  readonly m289SixTermTotal: number;
  readonly reconciliationResidual: number;
  readonly m253VerificationTerm: number;
  readonly m273CIdle: number;
  readonly m289CVerification: number;
  readonly verificationRestoredExactly: boolean;
  readonly m289CIdle: 0;
  readonly idleMeasurementStatus: typeof IDLE_MEASUREMENT_STATUS;
  readonly allTermsNonNegative: boolean;
  readonly reconciled: boolean;
}

export interface SutureAudit {
  readonly purpose: "RESTORE_EXPLICIT_VERIFICATION_TERM_AND_SEPARATE_TRUE_IDLE_WITHOUT_ALTERING_TOTAL_COST";
  readonly m273LegacyMapping: typeof SOURCE_TERM_MAPPING;
  readonly sixTermSourceMapping: typeof SIX_TERM_SOURCE_MAPPING;
  readonly idleMeasurementStatus: typeof IDLE_MEASUREMENT_STATUS;
  readonly tolerance: typeof PROJECTION_TOLERANCE;
  readonly records: readonly SutureReconciliationRecord[];
  readonly recordCount: number;
  readonly maxReconciliationResidual: number;
  readonly allReconciled: boolean;
  readonly allVerificationRestoredExactly: boolean;
  readonly allIdleExplicitZero: boolean;
  readonly allTermsNonNegative: boolean;
  readonly totalCostAltered: false | true;
}

// ---------------------------------------------------------------------------
// Simplex weights
// ---------------------------------------------------------------------------

export interface SimplexWeights {
  readonly method: "DETERMINISTIC_VERTEX_AFFINITY_NORMALIZED_LARGEST_REMAINDER";
  readonly classId: WorkloadClass;
  readonly phase: CostPhase;
  readonly units: readonly number[];
  readonly unitScale: typeof SIMPLEX_UNIT_SCALE;
  readonly unitSum: number;
  readonly weights: readonly number[];
  readonly weightSum: number;
  readonly weightSumExactlyOne: boolean;
  readonly allWeightsPositive: boolean;
}

function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * Deterministic positive affinity per vertex from a stable hash of
 * (class, phase, vertex), normalized to integer units summing to exactly
 * SIMPLEX_UNIT_SCALE via the largest-remainder method.
 */
export function buildSimplexWeights(classId: WorkloadClass, phase: CostPhase): SimplexWeights {
  const raw: number[] = [];
  for (let v = 0; v < TESSERACT_VERTEX_COUNT; v++) {
    raw.push(1 + (fnv1a("M289|" + classId + "|" + phase + "|" + v) % 1000));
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
  const weightSum = weights.reduce((a, b) => a + b, 0);
  return Object.freeze({
    method: "DETERMINISTIC_VERTEX_AFFINITY_NORMALIZED_LARGEST_REMAINDER" as const,
    classId,
    phase,
    units: Object.freeze(units),
    unitScale: SIMPLEX_UNIT_SCALE,
    unitSum,
    weights: Object.freeze(weights),
    weightSum,
    weightSumExactlyOne: unitSum === SIMPLEX_UNIT_SCALE && Math.abs(weightSum - 1) <= 1e-12,
    allWeightsPositive: units.every((u) => u > 0),
  });
}

// ---------------------------------------------------------------------------
// Projection
// ---------------------------------------------------------------------------

export interface CellProjection {
  readonly tier: "CELL";
  readonly vertex: number;
  readonly weight: number;
  readonly weightUnits: number;
  readonly cost: SixTermCostVector;
}

export interface ClusterProjection {
  readonly tier: "CLUSTER";
  readonly cluster: "clusterLow" | "clusterHigh";
  readonly vertices: readonly number[];
  readonly cost: SixTermCostVector;
}

export interface AxisCutProjection {
  readonly axis: TesseractAxis;
  readonly axisIndex: TesseractAxisIndex;
  readonly clusters: readonly [ClusterProjection, ClusterProjection];
  readonly clusterSum: SixTermCostVector;
  readonly cellToClusterMaxResidual: number;
  readonly clusterToGlobalMaxResidual: number;
  readonly cellToClusterConserved: boolean;
  readonly clusterToGlobalConserved: boolean;
  readonly globalEqualsM273Total: boolean;
}

export interface PhaseProjection {
  readonly phase: CostPhase;
  readonly substrate: "CPU_LIVE";
  readonly projectionSubstrate: "SIMULATION_ONLY";
  readonly sourceSixTerm: SixTermCostVector;
  readonly m273TotalCost: number;
  readonly simplex: SimplexWeights;
  readonly cells: readonly CellProjection[];
  readonly cellSum: SixTermCostVector;
  readonly primaryAxisCut: TesseractAxis;
  readonly primaryClusters: readonly [ClusterProjection, ClusterProjection];
  readonly global: { readonly tier: "GLOBAL"; readonly vertices: readonly number[]; readonly cost: SixTermCostVector };
  readonly axisCuts: readonly AxisCutProjection[];
  readonly cellToClusterMaxResidual: number;
  readonly clusterToGlobalMaxResidual: number;
  readonly globalMinusM273Total: number;
  readonly conserved: boolean;
}

function projectCells(source: SixTermCostVector, simplex: SimplexWeights): CellProjection[] {
  const cells: CellProjection[] = [];
  const running = zeroParts();
  for (let v = 0; v < TESSERACT_VERTEX_COUNT; v++) {
    const w = simplex.weights[v];
    let parts: Record<SixTerm, number>;
    if (v < TESSERACT_VERTEX_COUNT - 1) {
      parts = zeroParts();
      for (const t of SIX_TERMS) {
        parts[t] = source[t] * w;
        running[t] += parts[t];
      }
    } else {
      // Last vertex absorbs the floating-point residual so CELL sums are exact.
      parts = zeroParts();
      for (const t of SIX_TERMS) parts[t] = source[t] - running[t];
    }
    cells.push(
      Object.freeze({
        tier: "CELL" as const,
        vertex: v,
        weight: w,
        weightUnits: simplex.units[v],
        cost: makeVector(parts),
      }),
    );
  }
  return cells;
}

function clusterOf(
  name: "clusterLow" | "clusterHigh",
  vertices: readonly number[],
  cells: readonly CellProjection[],
): ClusterProjection {
  return Object.freeze({
    tier: "CLUSTER" as const,
    cluster: name,
    vertices,
    cost: addVectors(vertices.map((v) => cells[v].cost)),
  });
}

export function projectPhase(
  classId: WorkloadClass,
  phase: CostPhase,
  source: SixTermCostVector,
  m273TotalCost: number,
  partition: CanonicalTesseractPartition,
): PhaseProjection {
  const simplex = buildSimplexWeights(classId, phase);
  const cells = projectCells(source, simplex);
  const cellSum = addVectors(cells.map((c) => c.cost));
  const allVertices = partition.global;

  const axisCuts: AxisCutProjection[] = partition.axisCuts.map((cut) => {
    const low = clusterOf("clusterLow", cut.clusterLow, cells);
    const high = clusterOf("clusterHigh", cut.clusterHigh, cells);
    const clusterSum = addVectors([low.cost, high.cost]);
    const lowCellSum = addVectors(cut.clusterLow.map((v) => cells[v].cost));
    const highCellSum = addVectors(cut.clusterHigh.map((v) => cells[v].cost));
    const cellToCluster = Math.max(maxVectorDiff(lowCellSum, low.cost), maxVectorDiff(highCellSum, high.cost));
    const clusterToGlobal = Math.max(
      maxVectorDiff(clusterSum, cellSum),
      Math.abs(clusterSum.total - cellSum.total),
    );
    return Object.freeze({
      axis: cut.axis,
      axisIndex: cut.axisIndex,
      clusters: Object.freeze([low, high]) as readonly [ClusterProjection, ClusterProjection],
      clusterSum,
      cellToClusterMaxResidual: cellToCluster,
      clusterToGlobalMaxResidual: clusterToGlobal,
      cellToClusterConserved: cellToCluster <= PROJECTION_TOLERANCE,
      clusterToGlobalConserved: clusterToGlobal <= PROJECTION_TOLERANCE,
      globalEqualsM273Total: Math.abs(clusterSum.total - m273TotalCost) <= PROJECTION_TOLERANCE,
    });
  });

  const primary = axisCuts.find((a) => a.axis === PRIMARY_AXIS_CUT);
  if (!primary) throw new Error("M289: primary axis cut missing");
  const globalCost = primary.clusterSum;
  const cellToClusterMaxResidual = Math.max(...axisCuts.map((a) => a.cellToClusterMaxResidual));
  const clusterToGlobalMaxResidual = Math.max(...axisCuts.map((a) => a.clusterToGlobalMaxResidual));
  const globalMinusM273Total = globalCost.total - m273TotalCost;
  const conserved =
    axisCuts.every((a) => a.cellToClusterConserved && a.clusterToGlobalConserved && a.globalEqualsM273Total) &&
    maxVectorDiff(cellSum, source) <= PROJECTION_TOLERANCE &&
    Math.abs(globalMinusM273Total) <= PROJECTION_TOLERANCE;

  return Object.freeze({
    phase,
    substrate: "CPU_LIVE" as const,
    projectionSubstrate: "SIMULATION_ONLY" as const,
    sourceSixTerm: source,
    m273TotalCost,
    simplex,
    cells: Object.freeze(cells),
    cellSum,
    primaryAxisCut: PRIMARY_AXIS_CUT,
    primaryClusters: primary.clusters,
    global: Object.freeze({ tier: "GLOBAL" as const, vertices: allVertices, cost: globalCost }),
    axisCuts: Object.freeze(axisCuts),
    cellToClusterMaxResidual,
    clusterToGlobalMaxResidual,
    globalMinusM273Total,
    conserved,
  });
}

export interface SimulationDelta {
  readonly tag: "SIMULATION_ONLY";
  readonly cpuLiveAnchor: {
    readonly substrate: "CPU_LIVE";
    readonly baselineTotalJ: number;
    readonly optimizedTotalJ: number;
    readonly deltaJ: number;
    readonly optimizedOverBaselineRatio: number;
  };
  readonly projectedBaselineGlobalTotal: number;
  readonly projectedOptimizedGlobalTotal: number;
  readonly projectedDelta: number;
  readonly effectiveCostRatio: number;
  readonly projectedDeltaEqualsCpuLiveDelta: boolean;
  readonly note: "Model cost-model delta from the deterministic CPU_LIVE fixture projected onto the virtual tesseract; not an achieved customer saving.";
}

export interface WorkloadProjection {
  readonly classId: WorkloadClass;
  readonly baseline: PhaseProjection;
  readonly optimized: PhaseProjection;
  readonly simulationDelta: SimulationDelta;
  readonly conserved: boolean;
}

export interface AxisCutConservationSummary {
  readonly axis: TesseractAxis;
  readonly phaseRecords: number;
  readonly maxCellToClusterResidual: number;
  readonly maxClusterToGlobalResidual: number;
  readonly maxGlobalMinusM273Total: number;
  readonly conserved: boolean;
}

export interface MultiAxisInvariance {
  readonly axesCompared: readonly TesseractAxis[];
  readonly maxGlobalTotalSpreadAcrossAxes: number;
  readonly maxGlobalTermSpreadAcrossAxes: number;
  readonly invariant: boolean;
}

export interface CostConservingProjectionSnapshot {
  readonly contract: typeof M289_CONTRACT;
  readonly milestone: "M289";
  readonly prPosition: typeof M289_PR_POSITION;
  readonly sequence: typeof M289_SEQUENCE;
  readonly firstVertical: "COMPUTE_SILICON";
  readonly m273AnchorDigest: string;
  readonly m273AnchorSealValid: boolean;
  readonly m273AnchorDigestMatchesExpected: boolean;
  readonly m288TopologyAnchorSha256: typeof M288_TOPOLOGY_ANCHOR_SHA256;
  readonly m288ImportMode: "SELF_CONTAINED_M288_NOT_ON_ORIGIN_MAIN";
  readonly executionSubstrate: "SIMULATION_ONLY";
  readonly liveCustomerSubstrate: "CPU_LIVE";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly claimedAchievedSavings: false;
  readonly costUnitLabel: typeof COST_UNIT_LABEL;
  readonly tolerance: typeof PROJECTION_TOLERANCE;
  readonly partition: CanonicalTesseractPartition;
  readonly sutureAudit: SutureAudit;
  readonly workloadProjections: readonly WorkloadProjection[];
  readonly axisCutConservationSummary: readonly AxisCutConservationSummary[];
  readonly multiAxisInvariance: MultiAxisInvariance;
  readonly summary: {
    readonly workloadClassCount: number;
    readonly phaseProjectionCount: number;
    readonly cellCountPerProjection: number;
    readonly allProjectionsConserved: boolean;
    readonly allSimplexWeightsSumToOne: boolean;
    readonly allCellVectorsNonNegative: boolean;
    readonly maxCellToClusterResidual: number;
    readonly maxClusterToGlobalResidual: number;
    readonly maxAbsGlobalMinusM273Total: number;
  };
  readonly honestyFooter: typeof M289_HONESTY_FOOTER;
  readonly costProjectionManifestSha256: string;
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

// ---------------------------------------------------------------------------
// Snapshot builder
// ---------------------------------------------------------------------------

function buildSnapshotUncached(): CostConservingProjectionSnapshot {
  const m273 = runMultiscaleCostAttributionEvaluation();
  const m273SealValid = verifyCostAttributionManifestSeal(m273);
  const harness = runProductionExecutionHarness();
  const partition = buildCanonicalTesseractPartition();

  const sutureRecords: SutureReconciliationRecord[] = [];
  const workloadProjections: WorkloadProjection[] = [];

  for (const rec of m273.classes) {
    const artifact = harness.artifacts.find((a) => a.workloadClass === rec.classId);
    if (!artifact) throw new Error("M289: missing M253 artifact for " + rec.classId);
    const phases: readonly { phase: CostPhase; dec: CostDecomposition; m253: CostBreakdown5Term }[] = [
      { phase: "BASELINE", dec: rec.baseline, m253: artifact.baselineBreakdown },
      { phase: "OPTIMIZED", dec: rec.optimized, m253: artifact.finalBreakdown },
    ];
    const projected: Partial<Record<CostPhase, PhaseProjection>> = {};
    for (const p of phases) {
      const six = sutureSixTerms(p.dec);
      const residual = six.total - p.dec.totalJ;
      const restored = six.cVerification === p.dec.components.C_idle && p.dec.components.C_idle === p.m253.verification;
      sutureRecords.push(
        Object.freeze({
          classId: rec.classId,
          phase: p.phase,
          substrate: "CPU_LIVE" as const,
          m273Components: p.dec.components,
          m253Breakdown: p.m253,
          sixTerm: six,
          m273LegacyTotal: p.dec.totalJ,
          m253TotalJ: p.m253.totalJ,
          m289SixTermTotal: six.total,
          reconciliationResidual: residual,
          m253VerificationTerm: p.m253.verification,
          m273CIdle: p.dec.components.C_idle,
          m289CVerification: six.cVerification,
          verificationRestoredExactly: restored,
          m289CIdle: 0 as const,
          idleMeasurementStatus: IDLE_MEASUREMENT_STATUS,
          allTermsNonNegative: allTermsNonNegative(six),
          reconciled:
            Math.abs(residual) <= PROJECTION_TOLERANCE &&
            Math.abs(six.total - p.m253.totalJ) <= PROJECTION_TOLERANCE &&
            restored &&
            allTermsNonNegative(six),
        }),
      );
      projected[p.phase] = projectPhase(rec.classId, p.phase, six, p.dec.totalJ, partition);
    }
    const baseline = projected.BASELINE;
    const optimized = projected.OPTIMIZED;
    if (!baseline || !optimized) throw new Error("M289: phase projection missing for " + rec.classId);
    const bG = baseline.global.cost.total;
    const oG = optimized.global.cost.total;
    const cpuDelta = rec.baseline.totalJ - rec.optimized.totalJ;
    const simulationDelta: SimulationDelta = Object.freeze({
      tag: "SIMULATION_ONLY" as const,
      cpuLiveAnchor: Object.freeze({
        substrate: "CPU_LIVE" as const,
        baselineTotalJ: rec.baseline.totalJ,
        optimizedTotalJ: rec.optimized.totalJ,
        deltaJ: cpuDelta,
        optimizedOverBaselineRatio: rec.optimized.totalJ / rec.baseline.totalJ,
      }),
      projectedBaselineGlobalTotal: bG,
      projectedOptimizedGlobalTotal: oG,
      projectedDelta: bG - oG,
      effectiveCostRatio: oG / bG,
      projectedDeltaEqualsCpuLiveDelta: Math.abs(bG - oG - cpuDelta) <= PROJECTION_TOLERANCE,
      note: "Model cost-model delta from the deterministic CPU_LIVE fixture projected onto the virtual tesseract; not an achieved customer saving." as const,
    });
    workloadProjections.push(
      Object.freeze({
        classId: rec.classId,
        baseline,
        optimized,
        simulationDelta,
        conserved: baseline.conserved && optimized.conserved,
      }),
    );
  }

  const allPhases = workloadProjections.flatMap((w) => [w.baseline, w.optimized]);

  const axisCutConservationSummary: AxisCutConservationSummary[] = TESSERACT_AXES.map((axis) => {
    const cuts = allPhases.map((p) => {
      const c = p.axisCuts.find((a) => a.axis === axis);
      if (!c) throw new Error("M289: axis cut missing " + axis);
      return { cut: c, total: p.m273TotalCost };
    });
    const maxCellToClusterResidual = Math.max(...cuts.map((c) => c.cut.cellToClusterMaxResidual));
    const maxClusterToGlobalResidual = Math.max(...cuts.map((c) => c.cut.clusterToGlobalMaxResidual));
    const maxGlobalMinusM273Total = Math.max(...cuts.map((c) => Math.abs(c.cut.clusterSum.total - c.total)));
    return Object.freeze({
      axis,
      phaseRecords: cuts.length,
      maxCellToClusterResidual,
      maxClusterToGlobalResidual,
      maxGlobalMinusM273Total,
      conserved:
        maxCellToClusterResidual <= PROJECTION_TOLERANCE &&
        maxClusterToGlobalResidual <= PROJECTION_TOLERANCE &&
        maxGlobalMinusM273Total <= PROJECTION_TOLERANCE,
    });
  });

  let maxTotalSpread = 0;
  let maxTermSpread = 0;
  for (const p of allPhases) {
    const totals = p.axisCuts.map((a) => a.clusterSum.total);
    maxTotalSpread = Math.max(maxTotalSpread, Math.max(...totals) - Math.min(...totals));
    for (const t of SIX_TERMS) {
      const vals = p.axisCuts.map((a) => a.clusterSum[t]);
      maxTermSpread = Math.max(maxTermSpread, Math.max(...vals) - Math.min(...vals));
    }
  }

  const sutureAudit: SutureAudit = Object.freeze({
    purpose: "RESTORE_EXPLICIT_VERIFICATION_TERM_AND_SEPARATE_TRUE_IDLE_WITHOUT_ALTERING_TOTAL_COST" as const,
    m273LegacyMapping: SOURCE_TERM_MAPPING,
    sixTermSourceMapping: SIX_TERM_SOURCE_MAPPING,
    idleMeasurementStatus: IDLE_MEASUREMENT_STATUS,
    tolerance: PROJECTION_TOLERANCE,
    records: Object.freeze(sutureRecords),
    recordCount: sutureRecords.length,
    maxReconciliationResidual: Math.max(...sutureRecords.map((r) => Math.abs(r.reconciliationResidual))),
    allReconciled: sutureRecords.every((r) => r.reconciled),
    allVerificationRestoredExactly: sutureRecords.every((r) => r.verificationRestoredExactly),
    allIdleExplicitZero: sutureRecords.every((r) => r.m289CIdle === 0 && r.sixTerm.cIdle === 0),
    allTermsNonNegative: sutureRecords.every((r) => r.allTermsNonNegative),
    totalCostAltered: sutureRecords.every((r) => Math.abs(r.reconciliationResidual) <= PROJECTION_TOLERANCE)
      ? (false as const)
      : (true as const),
  });

  const body = {
    contract: M289_CONTRACT,
    milestone: "M289" as const,
    prPosition: M289_PR_POSITION,
    sequence: M289_SEQUENCE,
    firstVertical: "COMPUTE_SILICON" as const,
    m273AnchorDigest: m273.costAttributionManifestSha256,
    m273AnchorSealValid: m273SealValid,
    m273AnchorDigestMatchesExpected: m273.costAttributionManifestSha256 === M273_EXPECTED_ANCHOR_SHA256,
    m288TopologyAnchorSha256: M288_TOPOLOGY_ANCHOR_SHA256,
    m288ImportMode: "SELF_CONTAINED_M288_NOT_ON_ORIGIN_MAIN" as const,
    executionSubstrate: "SIMULATION_ONLY" as const,
    liveCustomerSubstrate: "CPU_LIVE" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    claimedAchievedSavings: false as const,
    costUnitLabel: COST_UNIT_LABEL,
    tolerance: PROJECTION_TOLERANCE,
    partition,
    sutureAudit,
    workloadProjections: Object.freeze(workloadProjections),
    axisCutConservationSummary: Object.freeze(axisCutConservationSummary),
    multiAxisInvariance: Object.freeze({
      axesCompared: TESSERACT_AXES,
      maxGlobalTotalSpreadAcrossAxes: maxTotalSpread,
      maxGlobalTermSpreadAcrossAxes: maxTermSpread,
      invariant: maxTotalSpread <= PROJECTION_TOLERANCE && maxTermSpread <= PROJECTION_TOLERANCE,
    }),
    summary: Object.freeze({
      workloadClassCount: workloadProjections.length,
      phaseProjectionCount: allPhases.length,
      cellCountPerProjection: TESSERACT_VERTEX_COUNT,
      allProjectionsConserved: allPhases.every((p) => p.conserved),
      allSimplexWeightsSumToOne: allPhases.every((p) => p.simplex.weightSumExactlyOne && p.simplex.allWeightsPositive),
      allCellVectorsNonNegative: allPhases.every((p) => p.cells.every((c) => allTermsNonNegative(c.cost))),
      maxCellToClusterResidual: Math.max(...allPhases.map((p) => p.cellToClusterMaxResidual)),
      maxClusterToGlobalResidual: Math.max(...allPhases.map((p) => p.clusterToGlobalMaxResidual)),
      maxAbsGlobalMinusM273Total: Math.max(...allPhases.map((p) => Math.abs(p.globalMinusM273Total))),
    }),
    honestyFooter: M289_HONESTY_FOOTER,
  };

  return {
    ...body,
    costProjectionManifestSha256: canonicalSha256(body),
  };
}

let memoizedSnapshot: CostConservingProjectionSnapshot | null = null;

/** Memoized, deeply frozen M289 snapshot for fast downstream reuse. */
export function buildCostConservingProjectionSnapshot(): CostConservingProjectionSnapshot {
  if (memoizedSnapshot === null) memoizedSnapshot = deepFreeze(buildSnapshotUncached());
  return memoizedSnapshot;
}

export function verifyCostProjectionSeal(snapshot: CostConservingProjectionSnapshot): {
  valid: boolean;
  expectedSha256: string;
  actualSha256: string;
} {
  const { costProjectionManifestSha256, ...payload } = snapshot;
  const expectedSha256 = canonicalSha256(payload);
  return {
    valid: expectedSha256 === costProjectionManifestSha256,
    expectedSha256,
    actualSha256: costProjectionManifestSha256,
  };
}

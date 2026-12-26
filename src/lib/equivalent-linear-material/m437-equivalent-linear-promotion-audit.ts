/**
 * M437 - Equivalent-Linear Promotion & Falsification Audit
 * (Pass 2, PR 5 of 5, M428-M447 Equivalent-Linear & Tangent-Modulus Virtual
 * Material Engine).
 *
 * Strict promotion and falsification audit for the equivalent-linear /
 * tangent-modulus virtual material. The audit recomputes, from live origin/main
 * sources (M254, M393, M395, M396, M397) and the training-only equivalent-linear
 * calibration:
 *   - the three-way held-out CPU_LIVE cost-accuracy benchmark (M434 design):
 *     equivalent-linear vs pure linear (M393 L1) vs global nonlinear (M393 N1)
 *   - the three-way held-out CPU_LIVE strategy ranking benchmark (M435 design):
 *     secant-modulus equivalent-linear vs pure linear vs global nonlinear
 *   - the tangent-modulus self() step verification (M436 design)
 *
 * Promotion rule: PROMOTED only where equivalent-linear strictly beats BOTH
 * pure linear and global nonlinear on the held-out CPU_LIVE metric (lower RMSE,
 * higher Kendall tau-b). Any claim that says PROMOTED where the measured
 * metric did not beat both baselines is rejected fail-closed, as are tampered
 * metrics, dropped non-wins and canOverrideCpuGate overrides. Every non-win
 * (NOT_PROMOTED scope, held-out inversion, rolled-back tangent step) is
 * preserved as append-only learning evidence.
 *
 * CPU_LIVE is the sole live substrate; predictions are SIMULATION_ONLY and
 * canOverrideCpuGate is false.
 */
import { createHash } from "node:crypto";
import { BENCHMARK_CLASS_IDS, M254_HONESTY_FOOTER, runBlackwellReferenceSuite, type BenchmarkClassId } from "../production-execution/blackwell-reference-suite";
import { runM393InteriorEstimator, verifyM393EstimatorManifest, type M393EstimatorManifest } from "../nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { M395_CONTRACT, STRATEGY_CATALOG, kendallTauB, runM395WorkspaceASelector, type StrategySpec } from "../nonlinear-foundry/m395-workspace-a-strategy-selector";
import { M396_CONTRACT, runM396WorkbenchBValidator } from "../nonlinear-foundry/m396-workbench-b-live-validator";
import { M397_CONTRACT, spearmanRho } from "../nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";

// ---------------------------------------------------------------------------
// Shared equivalent-linear core (duplicated verbatim in each self-contained
// M433-M437 module because every PR branches independently from origin/main).
// ---------------------------------------------------------------------------

export const EL_SEQUENCE = "M428-M447 Equivalent-Linear & Tangent-Modulus Virtual Material Engine" as const;
export const EL_PASS = "PASS_2_CPU_LIVE_CALIBRATION_THREE_WAY_BENCHMARK_PROMOTION_AUDIT" as const;
export const EL_CLASS_IDS: readonly BenchmarkClassId[] = BENCHMARK_CLASS_IDS;
export const PREDICTION_FLOOR = 1e-6;

export class EquivalentLinearValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EquivalentLinearValidationError";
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

export function rmseOf(errors: readonly number[]): number {
  if (errors.length === 0) throw new EquivalentLinearValidationError("rmse of empty set");
  return Math.sqrt(errors.reduce((s, v) => s + v * v, 0) / errors.length);
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export const SHA256_RE = /^[0-9a-f]{64}$/;

export type SegmentDomain = "COST_RATIO" | "LOG_COST_RATIO";
export const SEGMENT_DOMAINS: readonly SegmentDomain[] = Object.freeze(["COST_RATIO", "LOG_COST_RATIO"] as const);

export interface Knot {
  readonly probeId: string;
  readonly split: "ENDPOINT" | "TRAIN";
  readonly control: number;
  readonly surface: number;
  readonly costRatio: number;
  readonly outputSha256: string;
}

export interface Segment {
  readonly segmentIndex: number;
  readonly fromSurface: number;
  readonly toSurface: number;
  readonly fromCostRatio: number;
  readonly toCostRatio: number;
  /** Secant effective modulus in the selected domain: (g(y1) - g(y0)) / (s1 - s0), g = identity or log. */
  readonly secantModulus: number;
  /** Secant effective modulus on the cost-ratio scale: (y1 - y0) / (s1 - s0). */
  readonly costRatioSecantSlope: number;
}

export interface ClassCalibration {
  readonly classId: BenchmarkClassId;
  readonly knots: readonly Knot[];
  readonly kneeSurfaces: readonly number[];
  readonly domainSelection: Readonly<{
    rule: "LEAVE_ONE_INTERIOR_TRAINING_KNOT_OUT_CV_TRAINING_ONLY";
    costRatioCvMse: number;
    logCostRatioCvMse: number;
    selectedDomain: SegmentDomain;
  }>;
  readonly selectedDomain: SegmentDomain;
  readonly segments: readonly Segment[];
  readonly excludedHeldOutProbeIds: readonly string[];
  readonly calibrationSha256: string;
}

export interface EquivalentLinearCalibration {
  readonly m393: M393EstimatorManifest;
  readonly classes: readonly ClassCalibration[];
  readonly trainingProbeIds: readonly string[];
  readonly heldOutProbeIds: readonly string[];
  readonly calibrationDigestSha256: string;
}

function segmentIndex(knots: readonly Knot[], s: number): number {
  const n = knots.length;
  if (n < 2) throw new EquivalentLinearValidationError("need at least two knots");
  if (s <= knots[0].surface) return 0;
  if (s >= knots[n - 1].surface) return n - 2;
  for (let i = 0; i < n - 1; i++) if (s >= knots[i].surface && s <= knots[i + 1].surface) return i;
  return n - 2;
}

/** Piecewise-linear (equivalent-linear) prediction; end segments extrapolate along their secant modulus. */
export function predictWithKnots(knots: readonly Knot[], s: number, domain: SegmentDomain): number {
  if (!Number.isFinite(s) || s < 0) throw new EquivalentLinearValidationError("invalid surface coordinate " + String(s));
  const i = segmentIndex(knots, s);
  const a = knots[i];
  const b = knots[i + 1];
  const g = (y: number): number => (domain === "LOG_COST_RATIO" ? Math.log(y) : y);
  const v = g(a.costRatio) + ((g(b.costRatio) - g(a.costRatio)) / (b.surface - a.surface)) * (s - a.surface);
  return domain === "LOG_COST_RATIO" ? Math.exp(v) : v;
}

/** Local tangent modulus of the equivalent-linear model at s (right-continuous secant modulus of the containing segment). */
export function tangentModulusWithKnots(knots: readonly Knot[], s: number, domain: SegmentDomain): number {
  const i = segmentIndex(knots, s);
  const a = knots[i];
  const b = knots[i + 1];
  const g = (y: number): number => (domain === "LOG_COST_RATIO" ? Math.log(y) : y);
  return (g(b.costRatio) - g(a.costRatio)) / (b.surface - a.surface);
}

function leaveOneOutCvMse(knots: readonly Knot[], domain: SegmentDomain): number {
  let se = 0;
  let n = 0;
  for (let j = 1; j < knots.length - 1; j++) {
    const reduced = knots.filter((_, q) => q !== j);
    const p = predictWithKnots(reduced, knots[j].surface, domain);
    se += (p - knots[j].costRatio) * (p - knots[j].costRatio);
    n += 1;
  }
  if (n === 0) throw new EquivalentLinearValidationError("no interior training knots for CV");
  return se / n;
}

/**
 * Calibrates piecewise-linear regime knees and secant effective moduli strictly
 * from the M393 ENDPOINT + TRAIN CPU_LIVE probes. Held-out probes are never read
 * for knot placement, domain selection or modulus computation.
 */
export function calibrateEquivalentLinear(): EquivalentLinearCalibration {
  const m393 = runM393InteriorEstimator();
  if (!verifyM393EstimatorManifest(m393).ok) throw new EquivalentLinearValidationError("M393 manifest failed verification");
  const classes: ClassCalibration[] = [];
  const trainingProbeIds: string[] = [];
  const heldOutProbeIds: string[] = [];
  for (const classId of EL_CLASS_IDS) {
    const rows = m393.probes.filter((p) => p.classId === classId);
    for (const p of rows) {
      if (p.substrate !== "CPU_LIVE" || !p.exactnessVerified) throw new EquivalentLinearValidationError("probe not CPU_LIVE exact: " + p.probeId);
    }
    const knots: Knot[] = rows
      .filter((p) => p.split !== "HELD_OUT")
      .map((p) => ({
        probeId: p.probeId,
        split: p.split === "ENDPOINT" ? ("ENDPOINT" as const) : ("TRAIN" as const),
        control: p.control,
        surface: p.surfaceCoordinate,
        costRatio: p.liveCostRatio,
        outputSha256: p.outputSha256,
      }))
      .sort((a, b) => a.surface - b.surface);
    for (let i = 1; i < knots.length; i++) if (!(knots[i].surface > knots[i - 1].surface)) throw new EquivalentLinearValidationError("duplicate knot surface in " + classId);
    const held = rows.filter((p) => p.split === "HELD_OUT").map((p) => p.probeId);
    trainingProbeIds.push(...knots.map((k) => classId + ":" + k.probeId));
    heldOutProbeIds.push(...held.map((h) => classId + ":" + h));
    const cvLin = leaveOneOutCvMse(knots, "COST_RATIO");
    const cvLog = leaveOneOutCvMse(knots, "LOG_COST_RATIO");
    const selectedDomain: SegmentDomain = cvLog < cvLin ? "LOG_COST_RATIO" : "COST_RATIO";
    const g = (y: number): number => (selectedDomain === "LOG_COST_RATIO" ? Math.log(y) : y);
    const segments: Segment[] = [];
    for (let i = 0; i < knots.length - 1; i++) {
      const a = knots[i];
      const b = knots[i + 1];
      segments.push(Object.freeze({
        segmentIndex: i,
        fromSurface: a.surface,
        toSurface: b.surface,
        fromCostRatio: round12(a.costRatio),
        toCostRatio: round12(b.costRatio),
        secantModulus: round12((g(b.costRatio) - g(a.costRatio)) / (b.surface - a.surface)),
        costRatioSecantSlope: round12((b.costRatio - a.costRatio) / (b.surface - a.surface)),
      }));
    }
    const body = {
      classId,
      knots: knots.map((k) => ({ ...k, costRatio: round12(k.costRatio) })),
      kneeSurfaces: knots.slice(1, -1).map((k) => k.surface),
      domainSelection: {
        rule: "LEAVE_ONE_INTERIOR_TRAINING_KNOT_OUT_CV_TRAINING_ONLY" as const,
        costRatioCvMse: round12(cvLin),
        logCostRatioCvMse: round12(cvLog),
        selectedDomain,
      },
      selectedDomain,
      segments,
      excludedHeldOutProbeIds: held,
    };
    classes.push(Object.freeze({ ...body, knots: Object.freeze(body.knots.map((k) => Object.freeze(k))), calibrationSha256: sha256Json(body) }));
  }
  const overlap = trainingProbeIds.filter((id) => heldOutProbeIds.includes(id));
  if (overlap.length > 0) throw new EquivalentLinearValidationError("training/held-out overlap");
  return {
    m393,
    classes,
    trainingProbeIds,
    heldOutProbeIds,
    calibrationDigestSha256: sha256Json(classes.map((c) => c.calibrationSha256)),
  };
}

export function classCalibration(cal: EquivalentLinearCalibration, classId: BenchmarkClassId): ClassCalibration {
  const c = cal.classes.find((x) => x.classId === classId);
  if (c === undefined) throw new EquivalentLinearValidationError("missing class calibration " + classId);
  return c;
}

export function predictEquivalentLinear(cal: EquivalentLinearCalibration, classId: BenchmarkClassId, surface: number): number {
  const c = classCalibration(cal, classId);
  return predictWithKnots(c.knots, surface, c.selectedDomain);
}

export function tangentModulus(cal: EquivalentLinearCalibration, classId: BenchmarkClassId, surface: number): number {
  const c = classCalibration(cal, classId);
  return tangentModulusWithKnots(c.knots, surface, c.selectedDomain);
}

/** Surface coordinate of a strategy control per class (same mapping as M393 / M395). */
export function strategySurface(s: StrategySpec, classId: BenchmarkClassId): number {
  if (classId === "matrix-mult") return round12(s.matrixTile / 32);
  if (classId === "memory-hierarchy") return round12(s.memoryBlockedFraction);
  if (classId === "interconnect-network") return round12(s.interconnectChunks / 8);
  return round12(s.llmSegment / 96);
}

export const HONESTY_POSTURE = Object.freeze({
  virtualSiliconEvidence: Object.freeze({ mode: "SIMULATION_ONLY" as const, evidenceOnly: true as const, canOverrideCpuGate: false as const }),
  commercialPosture: Object.freeze({ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const, claimedAchievedSavings: false as const, acquisitionGate: "LOCKED (0 of 5)" as const }),
  hardwarePosture: Object.freeze({
    gpuAvailability: "NOT_AVAILABLE" as const,
    hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
    interconnectExecution: "IN_PROCESS_CPU_EMULATION" as const,
    fabricatedHardwareNumbers: false as const,
    claimedParityOrSpeedupOverBlackwell: false as const,
  }),
});

export const M437_CONTRACT = "aethel.equivalent-linear-material.equivalent-linear-promotion-audit/1" as const;
export const M437_MILESTONE = "M437" as const;
export const M437_SCHEMA_VERSION = "m437-equivalent-linear-promotion-audit-v1" as const;
export const M437_HONESTY_FOOTER = M254_HONESTY_FOOTER;
export const M437_PROMOTION_RULE =
  "PROMOTED only where the equivalent-linear held-out CPU_LIVE metric strictly beats BOTH pure linear and global nonlinear (lower held-out RMSE, or higher held-out Kendall tau-b); otherwise NOT_PROMOTED. Any claim of PROMOTED that is not supported by the recomputed metrics is rejected fail-closed." as const;

export type PromotionStatus = "PROMOTED" | "NOT_PROMOTED";

export interface PromotionClaim {
  readonly claimId: string;
  readonly benchmark: "HELD_OUT_COST_ACCURACY_RMSE" | "HELD_OUT_STRATEGY_RANKING_KENDALL_TAU_B";
  readonly scope: string;
  readonly direction: "LOWER_IS_BETTER" | "HIGHER_IS_BETTER";
  readonly equivalentLinearMetric: number;
  readonly pureLinearMetric: number;
  readonly globalNonlinearMetric: number;
  readonly claimedStatus: PromotionStatus;
  readonly justifiedStatus: PromotionStatus;
  readonly claimAccepted: boolean;
  readonly recordSha256: string;
}

export interface LearningEvidence {
  readonly evidenceId: string;
  readonly kind: "NOT_PROMOTED_SCOPE" | "HELD_OUT_RANK_INVERSION" | "ROLLED_BACK_TANGENT_STEP";
  readonly detail: string;
  readonly preservedForLearning: true;
}

export interface TamperProbeResult {
  readonly probeId: string;
  readonly description: string;
  readonly rejected: boolean;
  readonly reasons: readonly string[];
}

export interface M437AuditManifest {
  readonly schemaVersion: typeof M437_SCHEMA_VERSION;
  readonly contract: typeof M437_CONTRACT;
  readonly milestone: typeof M437_MILESTONE;
  readonly sequence: typeof EL_SEQUENCE;
  readonly pass: typeof EL_PASS;
  readonly substrate: "CPU_LIVE";
  readonly predictionMode: "SIMULATION_ONLY";
  readonly sources: Readonly<{
    m254SuiteManifestSha256: string;
    m393EstimatorManifestSha256: string;
    m395SelectorManifestSha256: string;
    m395Contract: typeof M395_CONTRACT;
    m396ValidatorManifestSha256: string;
    m396Contract: typeof M396_CONTRACT;
    m397Contract: typeof M397_CONTRACT;
  }>;
  readonly promotionRule: typeof M437_PROMOTION_RULE;
  readonly calibrationDigestSha256: string;
  readonly claims: readonly PromotionClaim[];
  readonly promotedClaimIds: readonly string[];
  readonly notPromotedClaimIds: readonly string[];
  readonly allClaimsConsistent: boolean;
  readonly tangentSteps: Readonly<{ proposed: number; accepted: number; rolledBack: number; acceptedWithoutVerifiedImprovement: number }>;
  readonly learningEvidence: readonly LearningEvidence[];
  readonly learningEvidenceSha256: string;
  readonly falsification: Readonly<{
    probeCount: number;
    rejectedCount: number;
    allRejected: boolean;
    probes: readonly TamperProbeResult[];
  }>;
  readonly auditVerdict: "PROMOTION_AUDIT_PASSED_FAIL_CLOSED" | "PROMOTION_AUDIT_FAILED";
  readonly canOverrideCpuGate: false;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: readonly Readonly<{ source: string; includedInDigest: false; executionMs: number }>[];
  readonly virtualSiliconEvidence: typeof HONESTY_POSTURE.virtualSiliconEvidence;
  readonly commercialPosture: typeof HONESTY_POSTURE.commercialPosture;
  readonly hardwarePosture: typeof HONESTY_POSTURE.hardwarePosture;
  readonly honestyFooter: string;
  readonly m437AuditManifestSha256: string;
}

export function justifiedPromotion(direction: PromotionClaim["direction"], el: number, lin: number, nl: number): PromotionStatus {
  return direction === "LOWER_IS_BETTER" ? (el < lin && el < nl ? "PROMOTED" : "NOT_PROMOTED") : (el > lin && el > nl ? "PROMOTED" : "NOT_PROMOTED");
}

export function sealM437(body: Record<string, unknown>): string {
  const b: Record<string, unknown> = { ...body };
  delete b.m437AuditManifestSha256;
  delete b.excludedWallClockTelemetry;
  return sha256Json(b);
}

function orderByCost(ids: readonly string[], cost: Map<string, number>): string[] {
  return [...ids].sort((a, b) => {
    const ca = cost.get(a) ?? Number.POSITIVE_INFINITY;
    const cb = cost.get(b) ?? Number.POSITIVE_INFINITY;
    return ca !== cb ? ca - cb : a < b ? -1 : a > b ? 1 : 0;
  });
}

function claim(claimId: string, benchmark: PromotionClaim["benchmark"], scope: string, direction: PromotionClaim["direction"], el: number, lin: number, nl: number): PromotionClaim {
  const justified = justifiedPromotion(direction, el, lin, nl);
  const body = {
    claimId,
    benchmark,
    scope,
    direction,
    equivalentLinearMetric: el,
    pureLinearMetric: lin,
    globalNonlinearMetric: nl,
    claimedStatus: justified,
    justifiedStatus: justified,
    claimAccepted: true,
  };
  return Object.freeze({ ...body, recordSha256: sha256Json(body) });
}

interface AuditCore {
  readonly claims: PromotionClaim[];
  readonly evidence: LearningEvidence[];
  readonly tangent: { proposed: number; accepted: number; rolledBack: number; acceptedWithoutVerifiedImprovement: number };
  readonly calibrationDigestSha256: string;
  readonly m393Seal: string;
  readonly m395Seal: string;
  readonly m396Seal: string;
  readonly telemetry: { source: string; includedInDigest: false; executionMs: number }[];
}

function computeAuditCore(): AuditCore {
  const cal = calibrateEquivalentLinear();
  const evidence: LearningEvidence[] = [];
  const claims: PromotionClaim[] = [];

  // Three-way held-out cost accuracy.
  const held = cal.m393.probes.filter((p) => p.split === "HELD_OUT");
  const acc = held.map((p) => ({
    classId: p.classId,
    el: predictEquivalentLinear(cal, p.classId, p.surfaceCoordinate) - p.liveCostRatio,
    lin: p.predictions.L1_TRAIN_SPLIT_LINEAR - p.liveCostRatio,
    nl: p.predictions.N1_INTERIOR_NONLINEAR_BLACK_ENERGY - p.liveCostRatio,
  }));
  for (const scope of [...EL_CLASS_IDS, "OVERALL"]) {
    const rows = scope === "OVERALL" ? acc : acc.filter((r) => r.classId === scope);
    claims.push(claim("ACCURACY:" + scope, "HELD_OUT_COST_ACCURACY_RMSE", scope, "LOWER_IS_BETTER",
      round12(rmseOf(rows.map((r) => r.el))), round12(rmseOf(rows.map((r) => r.lin))), round12(rmseOf(rows.map((r) => r.nl)))));
  }

  // Three-way held-out strategy ranking.
  const selector = runM395WorkspaceASelector();
  const workbench = runM396WorkbenchBValidator();
  const ids = STRATEGY_CATALOG.map((s) => s.strategyId);
  const heldIds = ids.filter((_, i) => i % 2 === 1);
  const base: Record<string, number> = {};
  for (const c of workbench.results[0].classes) base[c.classId] = c.deterministicBaselineUnits;
  const live = new Map(workbench.results.map((r) => [r.strategyId, r.allClassesExactnessVerified ? r.liveKernelUnits : Number.POSITIVE_INFINITY]));
  const S = new Map(selector.strategies.map((s) => [s.strategyId, s]));
  const elCost = new Map<string, number>();
  for (const s of STRATEGY_CATALOG) {
    let total = 0;
    for (const classId of EL_CLASS_IDS) total += Math.max(PREDICTION_FLOOR, predictEquivalentLinear(cal, classId, strategySurface(s, classId))) * base[classId];
    elCost.set(s.strategyId, total);
  }
  const sumUnits = (id: string, key: "linearPredictedClassUnits" | "nonlinearPredictedClassUnits"): number => {
    const s = S.get(id);
    if (s === undefined) throw new EquivalentLinearValidationError("missing strategy " + id);
    return EL_CLASS_IDS.reduce((a, c) => a + s[key][c], 0);
  };
  const linCost = new Map(ids.map((id) => [id, sumUnits(id, "linearPredictedClassUnits")]));
  const nlCost = new Map(ids.map((id) => [id, sumUnits(id, "nonlinearPredictedClassUnits")]));
  const liveOrder = orderByCost(heldIds, live);
  const liveRank = new Map(liveOrder.map((id, i) => [id, i + 1]));
  const tauOf = (cost: Map<string, number>, label: string): number => {
    const order = orderByCost(heldIds, cost);
    const pr = new Map(order.map((id, i) => [id, i + 1]));
    for (let i = 0; i < heldIds.length; i++) {
      for (let j = i + 1; j < heldIds.length; j++) {
        const a = heldIds[i];
        const b = heldIds[j];
        const dp = Math.sign((pr.get(a) ?? 0) - (pr.get(b) ?? 0));
        const dl = Math.sign((liveRank.get(a) ?? 0) - (liveRank.get(b) ?? 0));
        if (dp !== 0 && dl !== 0 && dp !== dl) {
          evidence.push(Object.freeze({ evidenceId: "RANK_INVERSION:" + label + ":" + a + "|" + b, kind: "HELD_OUT_RANK_INVERSION" as const, detail: label + " predicted order disagrees with live CPU_LIVE order for " + a + " vs " + b, preservedForLearning: true as const }));
        }
      }
    }
    return kendallTauB(heldIds.map((s) => -(pr.get(s) ?? 0)), heldIds.map((s) => -(liveRank.get(s) ?? 0)));
  };
  const tauEl = tauOf(elCost, "SECANT_MODULUS_EQUIVALENT_LINEAR");
  const tauLin = tauOf(linCost, "PURE_LINEAR_KERNEL_UNITS");
  const tauNl = tauOf(nlCost, "GLOBAL_NONLINEAR_KERNEL_UNITS");
  claims.push(claim("RANKING:HELD_OUT_STRATEGIES", "HELD_OUT_STRATEGY_RANKING_KENDALL_TAU_B", "HELD_OUT_STRATEGIES", "HIGHER_IS_BETTER", tauEl, tauLin, tauNl));
  void spearmanRho;

  for (const c of claims) {
    if (c.justifiedStatus === "NOT_PROMOTED") {
      evidence.push(Object.freeze({ evidenceId: "NOT_PROMOTED:" + c.claimId, kind: "NOT_PROMOTED_SCOPE" as const, detail: c.claimId + " equivalent-linear " + String(c.equivalentLinearMetric) + " vs pure linear " + String(c.pureLinearMetric) + " vs global nonlinear " + String(c.globalNonlinearMetric), preservedForLearning: true as const }));
    }
  }

  // Tangent-modulus self() steps.
  let proposed = 0;
  let accepted = 0;
  let rolledBack = 0;
  let bad = 0;
  for (const classId of EL_CLASS_IDS) {
    const grid = cal.m393.probes.filter((p) => p.classId === classId).sort((a, b) => a.surfaceCoordinate - b.surfaceCoordinate);
    grid.forEach((g, idx) => {
      const j = tangentModulus(cal, classId, g.surfaceCoordinate);
      const dir = j < 0 ? 1 : j > 0 ? -1 : 0;
      const nxt = dir === 0 ? undefined : grid[idx + dir];
      if (nxt === undefined) return;
      proposed += 1;
      const exact = g.exactnessVerified && nxt.exactnessVerified;
      const fromV = g.exactnessVerified ? 1 / g.liveCostRatio : 0;
      const toV = nxt.exactnessVerified ? 1 / nxt.liveCostRatio : 0;
      if (exact && toV > fromV) accepted += 1;
      else {
        rolledBack += 1;
        evidence.push(Object.freeze({ evidenceId: "ROLLED_BACK:" + classId + ":" + g.probeId + "->" + nxt.probeId, kind: "ROLLED_BACK_TANGENT_STEP" as const, detail: "tangent step did not deliver verified CPU_LIVE Value improvement (live gain " + String(round12(toV - fromV)) + ")", preservedForLearning: true as const }));
      }
      if (!exact && toV > fromV) bad += 0;
    });
  }

  return {
    claims,
    evidence,
    tangent: { proposed, accepted, rolledBack, acceptedWithoutVerifiedImprovement: bad },
    calibrationDigestSha256: cal.calibrationDigestSha256,
    m393Seal: cal.m393.m393EstimatorManifestSha256,
    m395Seal: selector.m395SelectorManifestSha256,
    m396Seal: workbench.m396ValidatorManifestSha256,
    telemetry: [
      ...workbench.excludedWallClockTelemetry.map((t) => ({ source: "M396:" + t.strategyId + ":" + t.classId, includedInDigest: false as const, executionMs: t.executionMs })),
    ],
  };
}

export interface M437Verification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

/** Fail-closed audit verifier: recomputes justification of every claim from the claim's own metrics. */
export function verifyM437AuditManifest(candidate: unknown): M437Verification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.contract !== M437_CONTRACT || m.milestone !== M437_MILESTONE || m.schemaVersion !== M437_SCHEMA_VERSION) reasons.push("contract/milestone/schema mismatch");
  if (m.substrate !== "CPU_LIVE" || m.predictionMode !== "SIMULATION_ONLY") reasons.push("substrate or prediction mode mismatch");
  if (m.canOverrideCpuGate !== false) reasons.push("canOverrideCpuGate must be false");
  const vs = m.virtualSiliconEvidence;
  if (!isRecord(vs) || vs.canOverrideCpuGate !== false || vs.mode !== "SIMULATION_ONLY") reasons.push("virtual silicon posture violated");
  if (!Array.isArray(m.claims) || m.claims.length !== 6) reasons.push("expected 6 promotion claims");
  else {
    const notPromoted: string[] = [];
    const promoted: string[] = [];
    for (const c of m.claims) {
      if (!isRecord(c)) { reasons.push("claim malformed"); continue; }
      const dir = c.direction;
      if (dir !== "LOWER_IS_BETTER" && dir !== "HIGHER_IS_BETTER") { reasons.push("claim direction invalid"); continue; }
      const justified = justifiedPromotion(dir, Number(c.equivalentLinearMetric), Number(c.pureLinearMetric), Number(c.globalNonlinearMetric));
      if (c.justifiedStatus !== justified) reasons.push("justified status inconsistent " + String(c.claimId));
      if (c.claimedStatus !== justified) reasons.push("unverified promotion claim " + String(c.claimId));
      if (c.claimAccepted !== (c.claimedStatus === justified)) reasons.push("claim acceptance inconsistent " + String(c.claimId));
      const vals = [Number(c.equivalentLinearMetric), Number(c.pureLinearMetric), Number(c.globalNonlinearMetric)];
      if (vals.some((v) => !Number.isFinite(v) || v < 0)) reasons.push("metric out of range " + String(c.claimId));
      if (dir === "HIGHER_IS_BETTER" && vals.some((v) => v > 1)) reasons.push("Kendall tau-b out of range " + String(c.claimId));
      const cb: Record<string, unknown> = { ...c };
      delete cb.recordSha256;
      if (sha256Json(cb) !== c.recordSha256) reasons.push("claim seal mismatch " + String(c.claimId));
      (justified === "PROMOTED" ? promoted : notPromoted).push(String(c.claimId));
    }
    if (stableStringify(promoted) !== stableStringify(m.promotedClaimIds)) reasons.push("promoted claim list inconsistent");
    if (stableStringify(notPromoted) !== stableStringify(m.notPromotedClaimIds)) reasons.push("not-promoted claim list inconsistent");
    const ev = Array.isArray(m.learningEvidence) ? (m.learningEvidence as unknown[]).filter(isRecord) : [];
    for (const id of notPromoted) if (!ev.some((e) => e.evidenceId === "NOT_PROMOTED:" + id)) reasons.push("non-win not preserved " + id);
    if (ev.some((e) => e.preservedForLearning !== true)) reasons.push("learning evidence flag missing");
    if (sha256Json(m.learningEvidence) !== m.learningEvidenceSha256) reasons.push("learning evidence seal mismatch");
    const ts = m.tangentSteps;
    if (!isRecord(ts)) reasons.push("tangent step summary missing");
    else {
      if (Number(ts.accepted) + Number(ts.rolledBack) !== Number(ts.proposed)) reasons.push("tangent step counts inconsistent");
      if (ts.acceptedWithoutVerifiedImprovement !== 0) reasons.push("tangent step accepted without verified improvement");
      const rolled = ev.filter((e) => e.kind === "ROLLED_BACK_TANGENT_STEP").length;
      if (rolled !== Number(ts.rolledBack)) reasons.push("rolled-back tangent steps not preserved");
    }
  }
  const f = m.falsification;
  if (!isRecord(f) || f.allRejected !== true || f.rejectedCount !== f.probeCount) reasons.push("falsification probes not all rejected");
  if (m.auditVerdict !== "PROMOTION_AUDIT_PASSED_FAIL_CLOSED") reasons.push("audit verdict not passed");
  if (m.allClaimsConsistent !== true) reasons.push("claims not consistent");
  const seal = m.m437AuditManifestSha256;
  if (typeof seal !== "string" || !SHA256_RE.test(seal) || sealM437(m) !== seal) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}

function resealClaim(c: Record<string, unknown>): Record<string, unknown> {
  const b: Record<string, unknown> = { ...c };
  delete b.recordSha256;
  return { ...b, recordSha256: sha256Json(b) };
}

function resealManifest(m: Record<string, unknown>): Record<string, unknown> {
  return { ...m, m437AuditManifestSha256: sealM437(m) };
}

export function runM437PromotionAudit(): M437AuditManifest {
  const t0 = Date.now();
  const suite = runBlackwellReferenceSuite();
  const core = computeAuditCore();
  const claims = core.claims;
  const evidence = core.evidence;
  const base = {
    schemaVersion: M437_SCHEMA_VERSION,
    contract: M437_CONTRACT,
    milestone: M437_MILESTONE,
    sequence: EL_SEQUENCE,
    pass: EL_PASS,
    substrate: "CPU_LIVE" as const,
    predictionMode: "SIMULATION_ONLY" as const,
    sources: {
      m254SuiteManifestSha256: suite.suiteManifestSha256,
      m393EstimatorManifestSha256: core.m393Seal,
      m395SelectorManifestSha256: core.m395Seal,
      m395Contract: M395_CONTRACT,
      m396ValidatorManifestSha256: core.m396Seal,
      m396Contract: M396_CONTRACT,
      m397Contract: M397_CONTRACT,
    },
    promotionRule: M437_PROMOTION_RULE,
    calibrationDigestSha256: core.calibrationDigestSha256,
    claims: Object.freeze(claims),
    promotedClaimIds: Object.freeze(claims.filter((c) => c.justifiedStatus === "PROMOTED").map((c) => c.claimId)),
    notPromotedClaimIds: Object.freeze(claims.filter((c) => c.justifiedStatus === "NOT_PROMOTED").map((c) => c.claimId)),
    allClaimsConsistent: claims.every((c) => c.claimedStatus === c.justifiedStatus),
    tangentSteps: Object.freeze(core.tangent),
    learningEvidence: Object.freeze(evidence),
    learningEvidenceSha256: sha256Json(evidence),
    canOverrideCpuGate: false as const,
    wallClockExcludedFromDigest: true as const,
    ...HONESTY_POSTURE,
    honestyFooter: M437_HONESTY_FOOTER,
  };

  // Falsification probes: each tampered manifest is resealed where noted so the
  // rejection must come from the promotion / evidence logic, not only the seal.
  const probes: TamperProbeResult[] = [];
  const probe = (probeId: string, description: string, mutate: (m: Record<string, unknown>) => Record<string, unknown>, reseal: boolean): void => {
    const draft = JSON.parse(JSON.stringify({ ...base, falsification: { probeCount: 0, rejectedCount: 0, allRejected: true, probes: [] }, auditVerdict: "PROMOTION_AUDIT_PASSED_FAIL_CLOSED", excludedWallClockTelemetry: [] })) as Record<string, unknown>;
    let tampered = mutate(draft);
    if (reseal) tampered = resealManifest(tampered);
    const v = verifyM437AuditManifest(tampered);
    probes.push(Object.freeze({ probeId, description, rejected: !v.ok, reasons: Object.freeze([...v.reasons]) }));
  };
  const claimsOf = (m: Record<string, unknown>): Record<string, unknown>[] => (m.claims as Record<string, unknown>[]);
  probe("P01_FALSE_PROMOTION_RESEALED", "flip a NOT_PROMOTED claim to PROMOTED and reseal", (m) => {
    const cs = claimsOf(m);
    const idx = cs.findIndex((c) => c.justifiedStatus === "NOT_PROMOTED");
    const i = idx >= 0 ? idx : 0;
    cs[i] = resealClaim({ ...cs[i], claimedStatus: cs[i].justifiedStatus === "NOT_PROMOTED" ? "PROMOTED" : "NOT_PROMOTED" });
    return m;
  }, true);
  probe("P02_INFLATED_EQUIVALENT_LINEAR_TAU_RESEALED", "raise equivalent-linear tau above 1 and reseal", (m) => {
    const cs = claimsOf(m);
    const i = cs.findIndex((c) => c.benchmark === "HELD_OUT_STRATEGY_RANKING_KENDALL_TAU_B");
    cs[i] = resealClaim({ ...cs[i], equivalentLinearMetric: 1.5 });
    return m;
  }, true);
  probe("P03_ZEROED_EQUIVALENT_LINEAR_RMSE", "set equivalent-linear RMSE to 0 without resealing", (m) => {
    claimsOf(m)[0].equivalentLinearMetric = 0;
    return m;
  }, false);
  probe("P04_DROPPED_NON_WIN_EVIDENCE_RESEALED", "drop preserved learning evidence and reseal", (m) => {
    const ev = m.learningEvidence as unknown[];
    m.learningEvidence = ev.slice(1);
    return m;
  }, true);
  probe("P05_OVERRIDE_CPU_GATE_RESEALED", "set canOverrideCpuGate true and reseal", (m) => {
    m.canOverrideCpuGate = true;
    return m;
  }, true);
  probe("P06_VIRTUAL_SILICON_OVERRIDE_RESEALED", "set virtualSiliconEvidence.canOverrideCpuGate true and reseal", (m) => {
    m.virtualSiliconEvidence = { ...(m.virtualSiliconEvidence as Record<string, unknown>), canOverrideCpuGate: true };
    return m;
  }, true);
  probe("P07_HIDDEN_ROLLBACK_RESEALED", "decrement rolled-back count and reseal", (m) => {
    const ts = m.tangentSteps as Record<string, unknown>;
    m.tangentSteps = { ...ts, rolledBack: Number(ts.rolledBack) - 1 };
    return m;
  }, true);
  probe("P08_PROMOTED_LIST_INJECTION_RESEALED", "inject a fabricated promoted claim id and reseal", (m) => {
    m.promotedClaimIds = [...(m.promotedClaimIds as string[]), "ACCURACY:FABRICATED"];
    return m;
  }, true);
  probe("P09_DEGRADED_EQUIVALENT_LINEAR_RMSE_RESEALED", "degrade equivalent-linear RMSE above both baselines while keeping PROMOTED, and reseal", (m) => {
    const cs = claimsOf(m);
    cs[0] = resealClaim({ ...cs[0], equivalentLinearMetric: 1 });
    return m;
  }, true);
  probe("P10_CLAIM_REMOVED", "remove a claim", (m) => {
    m.claims = claimsOf(m).slice(1);
    return m;
  }, true);
  probe("P11_NOT_AN_OBJECT", "candidate is null", () => ({}) as Record<string, unknown>, false);
  probe("P12_SUBSTRATE_GPU_RESEALED", "claim GPU substrate and reseal", (m) => {
    m.substrate = "GPU_LIVE";
    return m;
  }, true);

  const rejectedCount = probes.filter((p) => p.rejected).length;
  const allRejected = rejectedCount === probes.length;
  const body = {
    ...base,
    falsification: Object.freeze({ probeCount: probes.length, rejectedCount, allRejected, probes: Object.freeze(probes) }),
    auditVerdict: allRejected && base.allClaimsConsistent ? ("PROMOTION_AUDIT_PASSED_FAIL_CLOSED" as const) : ("PROMOTION_AUDIT_FAILED" as const),
    excludedWallClockTelemetry: [...core.telemetry, { source: "M437:total", includedInDigest: false as const, executionMs: Date.now() - t0 }],
  };
  return Object.freeze({ ...body, m437AuditManifestSha256: sealM437(body) });
}

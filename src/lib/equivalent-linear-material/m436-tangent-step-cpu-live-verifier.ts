/**
 * M436 - Tangent-Modulus Step CPU_LIVE Verifier
 * (Pass 2, PR 4 of 5, M428-M447 Equivalent-Linear & Tangent-Modulus Virtual
 * Material Engine).
 *
 * Computes fast local tangent-modulus control updates for self() steps from
 * the training-only equivalent-linear calibration: at an operating point X_0
 * the local tangent modulus J(X_0) is the secant effective modulus of the
 * piecewise-linear regime containing X_0 (in the class's selected domain), and
 * the proposed step Delta U moves one admissible control-grid position in the
 * descent direction of J(X_0), bounded by the linearization radius of one grid
 * position.
 *
 * For every proposed step the marginal Value gain is predicted from the
 * equivalent-linear model (SIMULATION_ONLY), then both the operating point and
 * the proposed point are executed on the real host CPU kernels of the M393
 * CPU_LIVE probe set with exact SHA-256 agreement against the class baseline
 * output. Value = verified useful computation / cost, with verified useful
 * computation credited only when exactness holds. A step is ACCEPTED only if
 * it delivers a strictly verified CPU_LIVE Value improvement; otherwise it is
 * ROLLED_BACK and preserved as learning evidence.
 *
 * CPU_LIVE is the sole live substrate; predictions are SIMULATION_ONLY and
 * canOverrideCpuGate is false.
 */
import { createHash } from "node:crypto";
import { BENCHMARK_CLASS_IDS, M254_HONESTY_FOOTER, runBlackwellReferenceSuite, type BenchmarkClassId } from "../production-execution/blackwell-reference-suite";
import { runM393InteriorEstimator, verifyM393EstimatorManifest, type M393EstimatorManifest } from "../nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { M395_CONTRACT, type StrategySpec } from "../nonlinear-foundry/m395-workspace-a-strategy-selector";
import { M396_CONTRACT } from "../nonlinear-foundry/m396-workbench-b-live-validator";
import { M397_CONTRACT } from "../nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";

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

export const M436_CONTRACT = "aethel.equivalent-linear-material.tangent-step-cpu-live-verifier/1" as const;
export const M436_MILESTONE = "M436" as const;
export const M436_SCHEMA_VERSION = "m436-tangent-step-cpu-live-verifier-v1" as const;
export const M436_HONESTY_FOOTER = M254_HONESTY_FOOTER;
export const M436_STEP_RULE =
  "At each operating control X_0 on the class control grid, J(X_0) is the local tangent modulus of the training-only equivalent-linear model; Delta U moves one grid position in the descent direction of J(X_0) (linearization radius = one grid position); accept only if the CPU_LIVE Value at the proposed control strictly exceeds the CPU_LIVE Value at X_0, otherwise roll back." as const;

export type StepDecision = "ACCEPTED" | "ROLLED_BACK";

export interface TangentStep {
  readonly stepId: string;
  readonly classId: BenchmarkClassId;
  readonly fromProbeId: string;
  readonly fromControl: number;
  readonly fromSurface: number;
  readonly fromSplit: string;
  readonly localTangentModulus: number;
  readonly tangentDomain: SegmentDomain;
  readonly deltaControl: number;
  readonly deltaSurface: number;
  readonly linearizationRadiusGridPositions: 1;
  readonly toProbeId: string;
  readonly toControl: number;
  readonly toSurface: number;
  readonly toSplit: string;
  readonly predictedFromCostRatio: number;
  readonly predictedToCostRatio: number;
  readonly predictedMarginalValueGain: number;
  readonly predictionMode: "SIMULATION_ONLY";
  readonly liveFromCostRatio: number;
  readonly liveToCostRatio: number;
  readonly liveFromValue: number;
  readonly liveToValue: number;
  readonly liveMarginalValueGain: number;
  readonly fromExactnessVerified: boolean;
  readonly toExactnessVerified: boolean;
  readonly fromOutputSha256: string;
  readonly toOutputSha256: string;
  readonly decision: StepDecision;
  readonly predictionSignCorrect: boolean;
  readonly substrate: "CPU_LIVE";
  readonly recordSha256: string;
}

export interface M436VerifierManifest {
  readonly schemaVersion: typeof M436_SCHEMA_VERSION;
  readonly contract: typeof M436_CONTRACT;
  readonly milestone: typeof M436_MILESTONE;
  readonly sequence: typeof EL_SEQUENCE;
  readonly pass: typeof EL_PASS;
  readonly substrate: "CPU_LIVE";
  readonly predictionMode: "SIMULATION_ONLY";
  readonly sources: Readonly<{
    m254SuiteManifestSha256: string;
    m393EstimatorManifestSha256: string;
    m395Contract: typeof M395_CONTRACT;
    m396Contract: typeof M396_CONTRACT;
    m397Contract: typeof M397_CONTRACT;
  }>;
  readonly stepRule: typeof M436_STEP_RULE;
  readonly calibrationDigestSha256: string;
  readonly proposedStepCount: number;
  readonly acceptedStepCount: number;
  readonly rolledBackStepCount: number;
  readonly boundaryOperatingPointsWithNoStep: readonly string[];
  readonly steps: readonly TangentStep[];
  readonly perClass: readonly Readonly<{ classId: BenchmarkClassId; proposed: number; accepted: number; rolledBack: number }>[];
  readonly acceptedLiveValueGainSum: number;
  readonly rolledBackLearningEvidence: readonly Readonly<{ stepId: string; predictedMarginalValueGain: number; liveMarginalValueGain: number; preservedForLearning: true }>[];
  readonly predictionSignAgreementCount: number;
  readonly allStepExecutionsExactnessVerified: boolean;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: readonly Readonly<{ source: string; includedInDigest: false; executionMs: number }>[];
  readonly virtualSiliconEvidence: typeof HONESTY_POSTURE.virtualSiliconEvidence;
  readonly commercialPosture: typeof HONESTY_POSTURE.commercialPosture;
  readonly hardwarePosture: typeof HONESTY_POSTURE.hardwarePosture;
  readonly honestyFooter: string;
  readonly m436VerifierManifestSha256: string;
}

export function decideStep(liveFromValue: number, liveToValue: number, exact: boolean): StepDecision {
  return exact && liveToValue > liveFromValue ? "ACCEPTED" : "ROLLED_BACK";
}

export function sealM436(body: Record<string, unknown>): string {
  const b: Record<string, unknown> = { ...body };
  delete b.m436VerifierManifestSha256;
  delete b.excludedWallClockTelemetry;
  return sha256Json(b);
}

export function runM436TangentStepVerifier(): M436VerifierManifest {
  const t0 = Date.now();
  const suite = runBlackwellReferenceSuite();
  const cal = calibrateEquivalentLinear();
  const steps: TangentStep[] = [];
  const boundary: string[] = [];
  for (const classId of EL_CLASS_IDS) {
    const cc = classCalibration(cal, classId);
    const grid = cal.m393.probes.filter((p) => p.classId === classId).sort((a, b) => a.surfaceCoordinate - b.surfaceCoordinate);
    grid.forEach((g, idx) => {
      const j = tangentModulus(cal, classId, g.surfaceCoordinate);
      const dir = j < 0 ? 1 : j > 0 ? -1 : 0;
      const nxt = dir === 0 ? undefined : grid[idx + dir];
      if (nxt === undefined) {
        boundary.push(classId + ":" + g.probeId);
        return;
      }
      const pf = Math.max(PREDICTION_FLOOR, predictEquivalentLinear(cal, classId, g.surfaceCoordinate));
      const pt = Math.max(PREDICTION_FLOOR, predictEquivalentLinear(cal, classId, nxt.surfaceCoordinate));
      const exact = g.exactnessVerified && nxt.exactnessVerified && g.substrate === "CPU_LIVE" && nxt.substrate === "CPU_LIVE";
      const liveFromValue = g.exactnessVerified ? 1 / g.liveCostRatio : 0;
      const liveToValue = nxt.exactnessVerified ? 1 / nxt.liveCostRatio : 0;
      const predictedGain = 1 / pt - 1 / pf;
      const liveGain = liveToValue - liveFromValue;
      const decision = decideStep(liveFromValue, liveToValue, exact);
      const body = {
        stepId: classId + ":" + g.probeId + "->" + nxt.probeId,
        classId,
        fromProbeId: g.probeId,
        fromControl: g.control,
        fromSurface: g.surfaceCoordinate,
        fromSplit: g.split,
        localTangentModulus: round12(j),
        tangentDomain: cc.selectedDomain,
        deltaControl: round12(nxt.control - g.control),
        deltaSurface: round12(nxt.surfaceCoordinate - g.surfaceCoordinate),
        linearizationRadiusGridPositions: 1 as const,
        toProbeId: nxt.probeId,
        toControl: nxt.control,
        toSurface: nxt.surfaceCoordinate,
        toSplit: nxt.split,
        predictedFromCostRatio: round12(pf),
        predictedToCostRatio: round12(pt),
        predictedMarginalValueGain: round12(predictedGain),
        predictionMode: "SIMULATION_ONLY" as const,
        liveFromCostRatio: g.liveCostRatio,
        liveToCostRatio: nxt.liveCostRatio,
        liveFromValue: round12(liveFromValue),
        liveToValue: round12(liveToValue),
        liveMarginalValueGain: round12(liveGain),
        fromExactnessVerified: g.exactnessVerified,
        toExactnessVerified: nxt.exactnessVerified,
        fromOutputSha256: g.outputSha256,
        toOutputSha256: nxt.outputSha256,
        decision,
        predictionSignCorrect: Math.sign(predictedGain) === Math.sign(liveGain),
        substrate: "CPU_LIVE" as const,
      };
      steps.push(Object.freeze({ ...body, recordSha256: sha256Json(body) }));
    });
  }
  const accepted = steps.filter((s) => s.decision === "ACCEPTED");
  const rolled = steps.filter((s) => s.decision === "ROLLED_BACK");
  const body = {
    schemaVersion: M436_SCHEMA_VERSION,
    contract: M436_CONTRACT,
    milestone: M436_MILESTONE,
    sequence: EL_SEQUENCE,
    pass: EL_PASS,
    substrate: "CPU_LIVE" as const,
    predictionMode: "SIMULATION_ONLY" as const,
    sources: {
      m254SuiteManifestSha256: suite.suiteManifestSha256,
      m393EstimatorManifestSha256: cal.m393.m393EstimatorManifestSha256,
      m395Contract: M395_CONTRACT,
      m396Contract: M396_CONTRACT,
      m397Contract: M397_CONTRACT,
    },
    stepRule: M436_STEP_RULE,
    calibrationDigestSha256: cal.calibrationDigestSha256,
    proposedStepCount: steps.length,
    acceptedStepCount: accepted.length,
    rolledBackStepCount: rolled.length,
    boundaryOperatingPointsWithNoStep: Object.freeze(boundary),
    steps: Object.freeze(steps),
    perClass: Object.freeze(EL_CLASS_IDS.map((classId) => Object.freeze({
      classId,
      proposed: steps.filter((s) => s.classId === classId).length,
      accepted: accepted.filter((s) => s.classId === classId).length,
      rolledBack: rolled.filter((s) => s.classId === classId).length,
    }))),
    acceptedLiveValueGainSum: round12(accepted.reduce((s, x) => s + x.liveMarginalValueGain, 0)),
    rolledBackLearningEvidence: Object.freeze(rolled.map((s) => Object.freeze({
      stepId: s.stepId,
      predictedMarginalValueGain: s.predictedMarginalValueGain,
      liveMarginalValueGain: s.liveMarginalValueGain,
      preservedForLearning: true as const,
    }))),
    predictionSignAgreementCount: steps.filter((s) => s.predictionSignCorrect).length,
    allStepExecutionsExactnessVerified: steps.every((s) => s.fromExactnessVerified && s.toExactnessVerified),
    wallClockExcludedFromDigest: true as const,
    excludedWallClockTelemetry: [
      ...cal.m393.excludedWallClockTelemetry.map((t) => ({ source: "M393:" + t.classId + ":" + t.probeId, includedInDigest: false as const, executionMs: t.executionMs })),
      { source: "M436:total", includedInDigest: false as const, executionMs: Date.now() - t0 },
    ],
    ...HONESTY_POSTURE,
    honestyFooter: M436_HONESTY_FOOTER,
  };
  return Object.freeze({ ...body, m436VerifierManifestSha256: sealM436(body) });
}

export interface M436Verification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

export function verifyM436VerifierManifest(candidate: unknown): M436Verification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.contract !== M436_CONTRACT || m.milestone !== M436_MILESTONE || m.schemaVersion !== M436_SCHEMA_VERSION) reasons.push("contract/milestone/schema mismatch");
  if (m.substrate !== "CPU_LIVE" || m.predictionMode !== "SIMULATION_ONLY") reasons.push("substrate or prediction mode mismatch");
  if (!Array.isArray(m.steps)) reasons.push("steps missing");
  else {
    const steps = (m.steps as unknown[]).filter(isRecord);
    if (steps.length !== m.steps.length) reasons.push("step malformed");
    let acc = 0;
    let rb = 0;
    for (const s of steps) {
      const sb: Record<string, unknown> = { ...s };
      delete sb.recordSha256;
      if (sha256Json(sb) !== s.recordSha256) reasons.push("step seal mismatch " + String(s.stepId));
      const exact = s.fromExactnessVerified === true && s.toExactnessVerified === true;
      const expected = decideStep(Number(s.liveFromValue), Number(s.liveToValue), exact);
      if (s.decision !== expected) reasons.push("step decision inconsistent with verified CPU_LIVE Value " + String(s.stepId));
      if (s.decision === "ACCEPTED" && !(Number(s.liveMarginalValueGain) > 0)) reasons.push("accepted step without verified improvement " + String(s.stepId));
      const j = Number(s.localTangentModulus);
      if ((j < 0 && !(Number(s.deltaSurface) > 0)) || (j > 0 && !(Number(s.deltaSurface) < 0))) reasons.push("step direction not aligned with descent of tangent modulus " + String(s.stepId));
      if (s.predictionMode !== "SIMULATION_ONLY" || s.substrate !== "CPU_LIVE") reasons.push("step posture mismatch " + String(s.stepId));
      if (s.decision === "ACCEPTED") acc += 1;
      else rb += 1;
    }
    if (m.proposedStepCount !== steps.length) reasons.push("proposed count inconsistent");
    if (m.acceptedStepCount !== acc) reasons.push("accepted count inconsistent");
    if (m.rolledBackStepCount !== rb) reasons.push("rolled-back count inconsistent");
    if (!Array.isArray(m.rolledBackLearningEvidence) || m.rolledBackLearningEvidence.length !== rb) reasons.push("rolled-back learning evidence incomplete");
  }
  const vs = m.virtualSiliconEvidence;
  if (!isRecord(vs) || vs.canOverrideCpuGate !== false || vs.mode !== "SIMULATION_ONLY") reasons.push("virtual silicon posture violated");
  const seal = m.m436VerifierManifestSha256;
  if (typeof seal !== "string" || !SHA256_RE.test(seal) || sealM436(m) !== seal) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}

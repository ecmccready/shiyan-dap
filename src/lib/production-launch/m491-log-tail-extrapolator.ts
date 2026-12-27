/**
 * M491: Physics-Bounded Log-Log Asymptotic Tail Estimator & Regime Uncertainty Envelope.
 *
 * M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX,
 * Pass 1, PR 1 of 5 (M491-M495).
 *
 * For each Compute/Silicon workload class (matrix-mult, memory-hierarchy, interconnect-network,
 * llm-inference-runtime):
 *   - Inside the training envelope [minS, maxS]: returns the exact piecewise Equivalent-Linear
 *     prediction (M433), so interior drift is exactly 0.0.
 *   - Outside the training envelope: returns a deterministic log-domain power-law tail
 *     c(s) = a * s^alpha, anchored at the boundary training knot so the tail is continuous at the
 *     training boundary. The exponent alpha is the boundary-segment log-log secant, shrunk toward
 *     the class-wide log-log slope (both fitted from training knots only; zero OOD target peeking).
 *   - Predictions are strictly positive (>= PREDICTION_FLOOR) and never negative.
 *   - A calibrated uncertainty half-width is derived from training-only log residuals and widens
 *     monotonically with normalized distance beyond the training envelope.
 *
 * Strictly SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false.
 */
import type { BenchmarkClassId } from "../production-execution/blackwell-reference-suite";
import {
  calibrateEquivalentLinear,
  classCalibration,
  EL_CLASS_IDS,
  HONESTY_POSTURE,
  isRecord,
  M433_HONESTY_FOOTER,
  PREDICTION_FLOOR,
  predictEquivalentLinear,
  round12,
  sha256Json,
  type EquivalentLinearCalibration,
  type Knot,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";

export const M491_CONTRACT = "aethel.production-launch.m491-log-tail-extrapolator/1" as const;
export const M491_MILESTONE = "M491" as const;
export const M491_SEQUENCE =
  "M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX" as const;
export const M491_PASS = "PASS_1_LOG_TAIL_EXTRAPOLATION_NOISY_CPU_CONFIDENCE_GATE" as const;
export const M491_HONESTY_FOOTER = M433_HONESTY_FOOTER;

export const LOG_TAIL_PARAMS = Object.freeze({
  /** Weight on the boundary-segment log-log secant; (1 - w) on the class-wide log-log slope. */
  boundarySecantWeight: 0.5,
  /** Multiplicative widening of the uncertainty half-width per unit normalized distance beyond the envelope. */
  uncertaintyWideningRate: 1.5,
  /** Floor on the training log-residual scale so the envelope is never degenerate. */
  minLogResidualScale: 0.01,
  tailForm: "POWER_LAW_LOG_LOG" as const,
  trainingOnlyCalibration: true as const,
});

export type TailSide = "LOW" | "HIGH";
export type EnvelopeRegion = "INTERIOR" | "BELOW_ENVELOPE" | "ABOVE_ENVELOPE";

export interface LogLogFit {
  readonly logA: number;
  readonly alpha: number;
  readonly knotCount: number;
}

export interface ClassTailModel {
  readonly classId: BenchmarkClassId;
  readonly minSurface: number;
  readonly maxSurface: number;
  readonly span: number;
  readonly globalLogLogFit: LogLogFit;
  readonly lowBoundarySecantAlpha: number;
  readonly highBoundarySecantAlpha: number;
  readonly lowTailAlpha: number;
  readonly highTailAlpha: number;
  readonly lowBoundaryCostRatio: number;
  readonly highBoundaryCostRatio: number;
  readonly trainingLogResidualRmse: number;
  readonly baseRelativeHalfWidth: number;
}

export interface TailPrediction {
  readonly classId: BenchmarkClassId;
  readonly surfaceCoordinate: number;
  readonly region: EnvelopeRegion;
  readonly predictedCostRatio: number;
  readonly equivalentLinearPredicted: number;
  readonly normalizedDistanceBeyondEnvelope: number;
  readonly uncertaintyHalfWidth: number;
  readonly lowerBound: number;
  readonly upperBound: number;
  readonly strictlyPositive: boolean;
}

export interface M491ContinuityCheck {
  readonly classId: BenchmarkClassId;
  readonly side: TailSide;
  readonly boundarySurface: number;
  readonly interiorBoundaryPrediction: number;
  readonly tailBoundaryPrediction: number;
  readonly absGap: number;
  readonly continuous: boolean;
}

export interface M491InteriorDriftCheck {
  readonly heldOutProbeCount: number;
  readonly interiorHeldOutProbeCount: number;
  readonly exteriorHeldOutProbeCount: number;
  readonly maxAbsInteriorDriftFromEquivalentLinear: number;
  readonly exactZeroInteriorDrift: boolean;
}

export interface M491EnvelopeMonotonicityCheck {
  readonly classId: BenchmarkClassId;
  readonly side: TailSide;
  readonly sampledDistances: readonly number[];
  readonly halfWidths: readonly number[];
  readonly widensMonotonically: boolean;
}

export interface M491LogTailManifest {
  readonly contract: typeof M491_CONTRACT;
  readonly milestone: typeof M491_MILESTONE;
  readonly sequence: typeof M491_SEQUENCE;
  readonly pass: typeof M491_PASS;
  readonly calibrationDigestSha256: string;
  readonly tailParams: typeof LOG_TAIL_PARAMS;
  readonly classTails: readonly ClassTailModel[];
  readonly continuityChecks: readonly M491ContinuityCheck[];
  readonly allTailsContinuousAtBoundary: boolean;
  readonly interiorDrift: M491InteriorDriftCheck;
  readonly envelopeMonotonicity: readonly M491EnvelopeMonotonicityCheck[];
  readonly allEnvelopesWidenMonotonically: boolean;
  readonly sampleTailPredictions: readonly TailPrediction[];
  readonly allPredictionsStrictlyPositive: boolean;
  readonly disclosures: readonly string[];
  readonly honesty: Readonly<{
    liveExecutionSubstrate: "CPU_LIVE";
    modelMode: "SIMULATION_ONLY";
    evidenceOnly: true;
    canOverrideCpuGate: false;
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    acquisitionGate: "LOCKED (0 of 5)";
    physicalBoardStatus: "needs real board";
  }>;
  readonly honestyFooter: typeof M491_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m491LogTailManifestSha256: string;
}

export interface M491Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

function logSafe(y: number): number {
  return Math.log(Math.max(PREDICTION_FLOOR, y));
}

/** OLS of log(costRatio) on log(surface) over training knots with strictly positive surface. */
function fitLogLog(knots: readonly Knot[]): LogLogFit {
  const pts = knots.filter((k) => k.surface > 0);
  const n = pts.length;
  if (n < 2) return { logA: logSafe(knots[knots.length - 1].costRatio), alpha: 0, knotCount: n };
  const xs = pts.map((k) => Math.log(k.surface));
  const ys = pts.map((k) => logSafe(k.costRatio));
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) * (xs[i] - mx);
  }
  const alpha = den === 0 ? 0 : num / den;
  return { logA: my - alpha * mx, alpha, knotCount: n };
}

function logLogSecant(a: Knot, b: Knot): number {
  if (!(a.surface > 0) || !(b.surface > 0) || a.surface === b.surface) return 0;
  return (logSafe(b.costRatio) - logSafe(a.costRatio)) / (Math.log(b.surface) - Math.log(a.surface));
}

export function buildClassTailModel(cal: EquivalentLinearCalibration, classId: BenchmarkClassId): ClassTailModel {
  const cls = classCalibration(cal, classId);
  const sorted = [...cls.knots].sort((a, b) => a.surface - b.surface);
  const n = sorted.length;
  const minS = sorted[0].surface;
  const maxS = sorted[n - 1].surface;
  const span = Math.max(0.1, maxS - minS);
  const global = fitLogLog(sorted);

  // Low boundary segment: first segment whose endpoints both have positive surface.
  let lowSecant = global.alpha;
  for (let i = 0; i < n - 1; i++) {
    if (sorted[i].surface > 0 && sorted[i + 1].surface > 0) {
      lowSecant = logLogSecant(sorted[i], sorted[i + 1]);
      break;
    }
  }
  const highSecant = n >= 2 ? logLogSecant(sorted[n - 2], sorted[n - 1]) : global.alpha;
  const w = LOG_TAIL_PARAMS.boundarySecantWeight;

  const positive = sorted.filter((k) => k.surface > 0);
  let sq = 0;
  for (const k of positive) {
    const resid = logSafe(k.costRatio) - (global.logA + global.alpha * Math.log(k.surface));
    sq += resid * resid;
  }
  const residRmse = positive.length > 0 ? Math.sqrt(sq / positive.length) : 0;
  const scale = Math.max(LOG_TAIL_PARAMS.minLogResidualScale, residRmse);

  return Object.freeze({
    classId,
    minSurface: round12(minS),
    maxSurface: round12(maxS),
    span: round12(span),
    globalLogLogFit: Object.freeze({ logA: round12(global.logA), alpha: round12(global.alpha), knotCount: global.knotCount }),
    lowBoundarySecantAlpha: round12(lowSecant),
    highBoundarySecantAlpha: round12(highSecant),
    lowTailAlpha: round12(w * lowSecant + (1 - w) * global.alpha),
    highTailAlpha: round12(w * highSecant + (1 - w) * global.alpha),
    lowBoundaryCostRatio: round12(sorted[0].costRatio),
    highBoundaryCostRatio: round12(sorted[n - 1].costRatio),
    trainingLogResidualRmse: round12(residRmse),
    baseRelativeHalfWidth: round12(Math.exp(scale) - 1),
  });
}

export function buildAllTailModels(cal: EquivalentLinearCalibration = calibrateEquivalentLinear()): readonly ClassTailModel[] {
  return Object.freeze(EL_CLASS_IDS.map((c) => buildClassTailModel(cal, c)));
}

function regionOf(model: ClassTailModel, s: number): EnvelopeRegion {
  if (s < model.minSurface) return "BELOW_ENVELOPE";
  if (s > model.maxSurface) return "ABOVE_ENVELOPE";
  return "INTERIOR";
}

function distanceOf(model: ClassTailModel, s: number): number {
  const region = regionOf(model, s);
  if (region === "BELOW_ENVELOPE") return (model.minSurface - s) / model.span;
  if (region === "ABOVE_ENVELOPE") return (s - model.maxSurface) / model.span;
  return 0;
}

/** Raw (unrounded) tail value outside the envelope, anchored at the boundary knot for continuity. */
function tailValue(model: ClassTailModel, s: number): number {
  const region = regionOf(model, s);
  if (region === "ABOVE_ENVELOPE") {
    if (!(model.maxSurface > 0) || !(s > 0)) return model.highBoundaryCostRatio;
    return model.highBoundaryCostRatio * Math.pow(s / model.maxSurface, model.highTailAlpha);
  }
  if (region === "BELOW_ENVELOPE") {
    if (model.minSurface > 0 && s > 0) {
      return model.lowBoundaryCostRatio * Math.pow(s / model.minSurface, model.lowTailAlpha);
    }
    // Training envelope starts at surface 0: a power law cannot be anchored at log(0); hold the
    // boundary cost (constant asymptotic tail), which stays continuous and strictly positive.
    return model.lowBoundaryCostRatio;
  }
  return Number.NaN;
}

export function predictLogTailEquivalentLinear(
  cal: EquivalentLinearCalibration,
  model: ClassTailModel,
  surface: number,
): number {
  if (regionOf(model, surface) === "INTERIOR") {
    return predictEquivalentLinear(cal, model.classId, surface);
  }
  return Math.max(PREDICTION_FLOOR, tailValue(model, surface));
}

export function uncertaintyHalfWidth(model: ClassTailModel, surface: number, prediction: number): number {
  const d = distanceOf(model, surface);
  // Anchored to the boundary-scale cost so the absolute half-width widens monotonically with distance
  // even when the power-law tail itself decays.
  const anchor = Math.max(prediction, model.lowBoundaryCostRatio, model.highBoundaryCostRatio);
  return anchor * model.baseRelativeHalfWidth * (1 + LOG_TAIL_PARAMS.uncertaintyWideningRate * d);
}

export function predictWithEnvelope(
  cal: EquivalentLinearCalibration,
  model: ClassTailModel,
  surface: number,
): TailPrediction {
  const pred = predictLogTailEquivalentLinear(cal, model, surface);
  const half = uncertaintyHalfWidth(model, surface, pred);
  return Object.freeze({
    classId: model.classId,
    surfaceCoordinate: round12(surface),
    region: regionOf(model, surface),
    predictedCostRatio: round12(pred),
    equivalentLinearPredicted:
      surface >= 0 ? round12(predictEquivalentLinear(cal, model.classId, surface)) : round12(model.lowBoundaryCostRatio),
    normalizedDistanceBeyondEnvelope: round12(distanceOf(model, surface)),
    uncertaintyHalfWidth: round12(half),
    lowerBound: round12(Math.max(PREDICTION_FLOOR, pred - half)),
    upperBound: round12(pred + half),
    strictlyPositive: pred > 0,
  });
}

export function runM491LogTailExtrapolator(): M491LogTailManifest {
  const cal = calibrateEquivalentLinear();
  const models = buildAllTailModels(cal);

  const continuityChecks: M491ContinuityCheck[] = [];
  for (const m of models) {
    const sides: readonly { side: TailSide; b: number; cost: number; alpha: number }[] = [
      { side: "LOW", b: m.minSurface, cost: m.lowBoundaryCostRatio, alpha: m.lowTailAlpha },
      { side: "HIGH", b: m.maxSurface, cost: m.highBoundaryCostRatio, alpha: m.highTailAlpha },
    ];
    for (const sd of sides) {
      const interior = predictEquivalentLinear(cal, m.classId, sd.b);
      const tail = sd.b > 0 ? sd.cost * Math.pow(sd.b / sd.b, sd.alpha) : sd.cost;
      const gap = Math.abs(interior - tail);
      continuityChecks.push(
        Object.freeze({
          classId: m.classId,
          side: sd.side,
          boundarySurface: sd.b,
          interiorBoundaryPrediction: round12(interior),
          tailBoundaryPrediction: round12(tail),
          absGap: round12(gap),
          continuous: gap <= 1e-9,
        }),
      );
    }
  }

  const held = cal.m393.probes.filter((p) => p.split === "HELD_OUT");
  let interiorCount = 0;
  let exteriorCount = 0;
  let maxDrift = 0;
  for (const p of held) {
    const m = models.find((x) => x.classId === p.classId);
    if (!m) throw new Error("M491: missing tail model " + p.classId);
    if (regionOf(m, p.surfaceCoordinate) === "INTERIOR") {
      interiorCount += 1;
      const drift = Math.abs(
        predictLogTailEquivalentLinear(cal, m, p.surfaceCoordinate) -
          predictEquivalentLinear(cal, p.classId, p.surfaceCoordinate),
      );
      if (drift > maxDrift) maxDrift = drift;
    } else {
      exteriorCount += 1;
    }
  }

  const mono: M491EnvelopeMonotonicityCheck[] = [];
  const samples: TailPrediction[] = [];
  const fracs = [0, 0.1, 0.2, 0.4, 0.8, 1.6];
  for (const m of models) {
    for (const side of ["LOW", "HIGH"] as const) {
      const distances: number[] = [];
      const widths: number[] = [];
      for (const f of fracs) {
        const s = side === "HIGH" ? m.maxSurface + f * m.span : m.minSurface - f * m.span;
        const p = predictWithEnvelope(cal, m, s);
        distances.push(round12(Math.max(0, f)));
        widths.push(p.uncertaintyHalfWidth);
        if (f > 0) samples.push(p);
      }
      let ok = true;
      for (let i = 1; i < widths.length; i++) if (!(widths[i] >= widths[i - 1])) ok = false;
      mono.push(
        Object.freeze({
          classId: m.classId,
          side,
          sampledDistances: Object.freeze(distances),
          halfWidths: Object.freeze(widths),
          widensMonotonically: ok,
        }),
      );
    }
  }

  const body = {
    contract: M491_CONTRACT,
    milestone: M491_MILESTONE,
    sequence: M491_SEQUENCE,
    pass: M491_PASS,
    calibrationDigestSha256: cal.calibrationDigestSha256,
    tailParams: LOG_TAIL_PARAMS,
    classTails: models,
    continuityChecks: Object.freeze(continuityChecks),
    allTailsContinuousAtBoundary: continuityChecks.every((c) => c.continuous),
    interiorDrift: Object.freeze({
      heldOutProbeCount: held.length,
      interiorHeldOutProbeCount: interiorCount,
      exteriorHeldOutProbeCount: exteriorCount,
      maxAbsInteriorDriftFromEquivalentLinear: round12(maxDrift),
      exactZeroInteriorDrift: maxDrift === 0,
    }),
    envelopeMonotonicity: Object.freeze(mono),
    allEnvelopesWidenMonotonically: mono.every((x) => x.widensMonotonically),
    sampleTailPredictions: Object.freeze(samples),
    allPredictionsStrictlyPositive: samples.every((s) => s.strictlyPositive),
    disclosures: Object.freeze([
      "Tail exponents are fitted from training knots only; no out-of-range target is used for calibration.",
      "Inside the training envelope the estimator returns the exact Equivalent-Linear prediction (0.0 interior drift).",
      "Uncertainty envelopes are calibrated from training log residuals and widen with distance beyond the envelope; they are not coverage guarantees on unseen customer workloads.",
      "All predictions remain SIMULATION_ONLY with evidenceOnly: true and canOverrideCpuGate: false; customer savings remain UNMEASURED_UNTIL_CUSTOMER_RUN.",
    ]),
    honesty: Object.freeze({
      liveExecutionSubstrate: "CPU_LIVE" as const,
      modelMode: "SIMULATION_ONLY" as const,
      evidenceOnly: true as const,
      canOverrideCpuGate: false as const,
      customerSavingsStatus: HONESTY_POSTURE.commercialPosture.customerSavingsStatus,
      acquisitionGate: HONESTY_POSTURE.commercialPosture.acquisitionGate,
      physicalBoardStatus: "needs real board" as const,
    }),
    honestyFooter: M491_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({ ...body, m491LogTailManifestSha256: sha256Json(body) });
}

export function verifyM491LogTailManifest(candidate: unknown): M491Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m491LogTailManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = runM491LogTailExtrapolator();
  if (claimed !== live.m491LogTailManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true || h.modelMode !== "SIMULATION_ONLY") {
    codes.push("REJECTED_BOUNDARY_DISHONEST");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

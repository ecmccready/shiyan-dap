/**
 * M479: Bounded Out-of-Range Extrapolation Guard (Tangent-Slope Decay & Asymptotic Secant Clamp).
 *
 * Aethel Node Asset Consolidation & Computational Advantage (M468-M487), Pass 3, PR 2 of 5 (M478-M482).
 *
 * Directly addresses M449's honest failure (EXTRAPOLATED_OUT_OF_RANGE NOT_PROMOTED at 0.3109 RMSE):
 *   - Inside the training envelope [minS, maxS], preserves exact piecewise Equivalent-Linear secant
 *     predictions (0.0 drift on M434 held-out interpolation probes).
 *   - Outside [minS, maxS], applies a training-only bounded tangent-slope decay and asymptotic
 *     secant clamp so steep boundary segment slopes decay smoothly toward the global log-secant
 *     envelope instead of diverging linearly.
 *   - Benchmarks live on the exact 16 M449 EXTRAPOLATED_OUT_OF_RANGE probes against:
 *       1. Unguarded Equivalent-Linear (M449: 0.3109 RMSE)
 *       2. Pure Linear (OLS on training knots)
 *       3. Global Nonlinear (global log-linear fit on training knots)
 *
 * Honesty: promotes (PROMOTED) ONLY where Guarded Equivalent-Linear strictly beats BOTH Pure Linear
 * and Global Nonlinear while improving over Unguarded Equivalent-Linear; every non-win is recorded
 * honestly as NOT_PROMOTED in learningEvidence. Strictly SIMULATION_ONLY, evidenceOnly: true,
 * canOverrideCpuGate: false.
 */
import type { BenchmarkClassId } from "../production-execution/blackwell-reference-suite";
import {
  calibrateEquivalentLinear,
  EL_CLASS_IDS,
  HONESTY_POSTURE,
  isRecord,
  M433_HONESTY_FOOTER,
  PREDICTION_FLOOR,
  predictEquivalentLinear,
  rmseOf,
  round12,
  sha256Json,
  type EquivalentLinearCalibration,
  type Knot,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { runM449OodGeneralizationStressSuite } from "../commercial-launch/m449-ood-generalization";

export const M479_CONTRACT = "aethel.aethel-asset.m479-out-of-range-extrapolation-guard/1" as const;
export const M479_MILESTONE = "M479" as const;
export const M479_SEQUENCE = "M468-M487 Aethel Node Asset Consolidation & Computational Advantage" as const;
export const M479_PASS = "PASS_3_COMPOUNDING_EXTRAPOLATION_SCOREBOARD_MERKLE_API" as const;
export const M479_HONESTY_FOOTER = M433_HONESTY_FOOTER;

export type ExtrapolationPromotionStatus = "PROMOTED" | "NOT_PROMOTED";

export const EXTRAPOLATION_GUARD_PARAMS = Object.freeze({
  tangentDecayLambda: 3.0,
  envelopeBlendKappa: 2.5,
  maxSlopeDeviationFromGlobal: 1.5,
  trainingOnlyCalibration: true as const,
});

export interface ExtrapolationGuardProbeRow {
  readonly probeId: string;
  readonly classId: BenchmarkClassId;
  readonly offsetTag: string;
  readonly surfaceCoordinate: number;
  readonly targetCostRatio: number;
  readonly guardedPredicted: number;
  readonly unguardedPredicted: number;
  readonly pureLinearPredicted: number;
  readonly globalNonlinearPredicted: number;
  readonly guardedAbsError: number;
  readonly unguardedAbsError: number;
  readonly pureLinearAbsError: number;
  readonly globalNonlinearAbsError: number;
  readonly guardedImprovesOverUnguarded: boolean;
  readonly guardedBeatsBothBaselines: boolean;
}

export interface ExtrapolationClassSummary {
  readonly classId: BenchmarkClassId;
  readonly probeCount: number;
  readonly guardedRmse: number;
  readonly unguardedRmse: number;
  readonly pureLinearRmse: number;
  readonly globalNonlinearRmse: number;
  readonly rmseReductionPctVsUnguarded: number;
  readonly improvesOverUnguarded: boolean;
  readonly beatsPureLinear: boolean;
  readonly beatsGlobalNonlinear: boolean;
  readonly promotion: ExtrapolationPromotionStatus;
  readonly promotionReason: string;
}

export interface ExtrapolationLearningEvidence {
  readonly scopeId: string;
  readonly status: "NOT_PROMOTED";
  readonly guardedRmse: number;
  readonly unguardedRmse: number;
  readonly pureLinearRmse: number;
  readonly globalNonlinearRmse: number;
  readonly reason: string;
}

export interface M479ExtrapolationGuardManifest {
  readonly contract: typeof M479_CONTRACT;
  readonly milestone: typeof M479_MILESTONE;
  readonly sequence: typeof M479_SEQUENCE;
  readonly pass: typeof M479_PASS;
  readonly sourceAnchors: Readonly<{
    m393ManifestSha256: string;
    m449ManifestSha256: string;
  }>;
  readonly guardParams: typeof EXTRAPOLATION_GUARD_PARAMS;
  readonly interpolationPreservation: Readonly<{
    interiorHeldOutProbeCount: number;
    exteriorHeldOutProbeCount: number;
    maxAbsInteriorDriftFromM434: number;
    exactZeroInteriorDrift: boolean;
    negativePredictionsInUnguarded: number;
    negativePredictionsInGuarded: number;
  }>;
  readonly overall: Readonly<{
    probeCount: number;
    guardedRmse: number;
    unguardedRmse: number;
    pureLinearRmse: number;
    globalNonlinearRmse: number;
    rmseDeltaVsUnguarded: number;
    rmseReductionPctVsUnguarded: number;
    improvesOverUnguarded: boolean;
    beatsPureLinear: boolean;
    beatsGlobalNonlinear: boolean;
    promotion: ExtrapolationPromotionStatus;
    promotionReason: string;
  }>;
  readonly perClass: readonly ExtrapolationClassSummary[];
  readonly promotedClasses: readonly BenchmarkClassId[];
  readonly notPromotedClasses: readonly BenchmarkClassId[];
  readonly learningEvidence: readonly ExtrapolationLearningEvidence[];
  readonly rows: readonly ExtrapolationGuardProbeRow[];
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
  readonly honestyFooter: typeof M479_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m479ExtrapolationGuardManifestSha256: string;
}

export interface M479Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

function fitGlobalLogSecant(knots: readonly Knot[]): { logIntercept: number; logSlope: number } {
  const n = knots.length;
  const xs = knots.map((k) => k.surface);
  const logYs = knots.map((k) => Math.log(Math.max(PREDICTION_FLOOR, k.costRatio)));
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = logYs.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    num += dx * (logYs[i] - my);
    den += dx * dx;
  }
  const logSlope = den === 0 ? 0 : num / den;
  return { logIntercept: my - logSlope * mx, logSlope };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Predicts cost ratio using Equivalent-Linear inside the training envelope [minS, maxS],
 * and bounded tangent-slope decay + asymptotic secant clamp strictly outside [minS, maxS].
 * Calibrated exclusively from training knots (zero OOD target peeking).
 */
export function predictGuardedEquivalentLinear(
  cal: EquivalentLinearCalibration,
  classId: BenchmarkClassId,
  surface: number,
): number {
  const cls = cal.classes.find((c) => c.classId === classId);
  if (!cls) throw new Error("M479: missing class calibration " + classId);
  const sorted = [...cls.knots].sort((a, b) => a.surface - b.surface);
  const minS = sorted[0].surface;
  const maxS = sorted[sorted.length - 1].surface;

  if (surface >= minS && surface <= maxS) {
    return predictEquivalentLinear(cal, classId, surface);
  }

  const span = Math.max(0.1, maxS - minS);
  const { logIntercept, logSlope: globalLogSlope } = fitGlobalLogSecant(sorted);

  const isLow = surface < minS;
  const boundaryKnot = isLow ? sorted[0] : sorted[sorted.length - 1];
  const adjacentKnot = isLow ? sorted[1] : sorted[sorted.length - 2];

  const dsBoundary = adjacentKnot.surface - boundaryKnot.surface;
  const localLogSlope =
    dsBoundary === 0
      ? globalLogSlope
      : (Math.log(Math.max(PREDICTION_FLOOR, adjacentKnot.costRatio)) -
          Math.log(Math.max(PREDICTION_FLOOR, boundaryKnot.costRatio))) /
        dsBoundary;

  const delta = surface - boundaryKnot.surface;
  const u = Math.abs(delta) / span;

  const clampedLocal = clamp(
    localLogSlope,
    globalLogSlope - EXTRAPOLATION_GUARD_PARAMS.maxSlopeDeviationFromGlobal,
    globalLogSlope + EXTRAPOLATION_GUARD_PARAMS.maxSlopeDeviationFromGlobal,
  );
  const decayW = Math.exp(-EXTRAPOLATION_GUARD_PARAMS.tangentDecayLambda * u);
  const effSlope = decayW * clampedLocal + (1 - decayW) * globalLogSlope;

  const tangentLogPred =
    Math.log(Math.max(PREDICTION_FLOOR, boundaryKnot.costRatio)) + effSlope * delta;
  const envelopeLogPred = logIntercept + globalLogSlope * surface;
  const alpha = 1 - Math.exp(-EXTRAPOLATION_GUARD_PARAMS.envelopeBlendKappa * u);
  const blendedLogPred = (1 - alpha) * tangentLogPred + alpha * envelopeLogPred;

  return Math.max(PREDICTION_FLOOR, Math.exp(blendedLogPred));
}

export function runM479ExtrapolationGuardBenchmark(): M479ExtrapolationGuardManifest {
  const cal = calibrateEquivalentLinear();
  const m449 = runM449OodGeneralizationStressSuite();

  // 1. Verify exact zero interior drift on all held-out M434 probes strictly inside [minS, maxS]
  const heldOutProbes = cal.m393.probes.filter((p) => p.split === "HELD_OUT");
  let interiorCount = 0;
  let exteriorCount = 0;
  let maxInteriorDrift = 0;
  for (const p of heldOutProbes) {
    const cls = cal.classes.find((c) => c.classId === p.classId);
    if (!cls) throw new Error("M479: missing class " + p.classId);
    const ss = cls.knots.map((k) => k.surface);
    const minS = Math.min(...ss);
    const maxS = Math.max(...ss);
    if (p.surfaceCoordinate >= minS && p.surfaceCoordinate <= maxS) {
      interiorCount += 1;
      const guarded = predictGuardedEquivalentLinear(cal, p.classId, p.surfaceCoordinate);
      const unguarded = predictEquivalentLinear(cal, p.classId, p.surfaceCoordinate);
      const diff = Math.abs(guarded - unguarded);
      if (diff > maxInteriorDrift) maxInteriorDrift = diff;
    } else {
      exteriorCount += 1;
    }
  }

  // 2. Evaluate on exact M449 EXTRAPOLATED_OUT_OF_RANGE probes
  const extrapRowsFromM449 = m449.rows.filter((r) => r.regimeId === "EXTRAPOLATED_OUT_OF_RANGE");
  const rows: ExtrapolationGuardProbeRow[] = [];

  for (const c of cal.classes) {
    const sorted = [...c.knots].sort((a, b) => a.surface - b.surface);
    const minS = sorted[0].surface;
    const maxS = sorted[sorted.length - 1].surface;
    const span = Math.max(0.1, maxS - minS);

    const offsets = [
      { tag: "LOW_1", s: Math.max(0.01, minS - 0.15 * span) },
      { tag: "LOW_2", s: Math.max(0.005, minS - 0.30 * span) },
      { tag: "HIGH_1", s: maxS + 0.18 * span },
      { tag: "HIGH_2", s: maxS + 0.38 * span },
    ];

    for (const o of offsets) {
      const probeId = "OOD_EXTRAP:" + c.classId + ":" + o.tag;
      const m449Row = extrapRowsFromM449.find((r) => r.probeId === probeId);
      if (!m449Row) throw new Error("M479: missing M449 probe " + probeId);

      const guarded = round12(predictGuardedEquivalentLinear(cal, c.classId, o.s));
      const target = m449Row.targetCostRatio;
      const unguarded = m449Row.equivalentLinearPredicted;
      const lin = m449Row.pureLinearPredicted;
      const nl = m449Row.globalNonlinearPredicted;

      const gErr = round12(Math.abs(guarded - target));
      const uErr = m449Row.equivalentLinearAbsError;
      const lErr = m449Row.pureLinearAbsError;
      const nErr = m449Row.globalNonlinearAbsError;

      rows.push(
        Object.freeze({
          probeId,
          classId: c.classId,
          offsetTag: o.tag,
          surfaceCoordinate: round12(o.s),
          targetCostRatio: target,
          guardedPredicted: guarded,
          unguardedPredicted: unguarded,
          pureLinearPredicted: lin,
          globalNonlinearPredicted: nl,
          guardedAbsError: gErr,
          unguardedAbsError: uErr,
          pureLinearAbsError: lErr,
          globalNonlinearAbsError: nErr,
          guardedImprovesOverUnguarded: gErr < uErr,
          guardedBeatsBothBaselines: gErr < lErr && gErr < nErr,
        }),
      );
    }
  }

  const perClass: ExtrapolationClassSummary[] = [];
  const learningEvidence: ExtrapolationLearningEvidence[] = [];

  for (const classId of EL_CLASS_IDS) {
    const clsRows = rows.filter((r) => r.classId === classId);
    const gRmse = round12(rmseOf(clsRows.map((r) => r.guardedPredicted - r.targetCostRatio)));
    const uRmse = round12(rmseOf(clsRows.map((r) => r.unguardedPredicted - r.targetCostRatio)));
    const lRmse = round12(rmseOf(clsRows.map((r) => r.pureLinearPredicted - r.targetCostRatio)));
    const nRmse = round12(rmseOf(clsRows.map((r) => r.globalNonlinearPredicted - r.targetCostRatio)));
    const improves = gRmse < uRmse;
    const beatsLin = gRmse < lRmse;
    const beatsNl = gRmse < nRmse;
    const promotion: ExtrapolationPromotionStatus =
      improves && beatsLin && beatsNl ? "PROMOTED" : "NOT_PROMOTED";
    const redPct = uRmse > 0 ? round12(((uRmse - gRmse) / uRmse) * 100) : 0;

    const reason =
      promotion === "PROMOTED"
        ? "Guarded Equivalent-Linear improved over unguarded (" +
          String(uRmse) +
          " -> " +
          String(gRmse) +
          ") and strictly beat both Pure Linear and Global Nonlinear"
        : "Guarded Equivalent-Linear (" +
          String(gRmse) +
          ") " +
          (improves ? "improved over unguarded (" + String(uRmse) + ") but " : "did not improve over unguarded (" + String(uRmse) + ") and ") +
          "did not strictly beat both Pure Linear (" +
          String(lRmse) +
          ") and Global Nonlinear (" +
          String(nRmse) +
          "); preserved honestly in learningEvidence";

    perClass.push(
      Object.freeze({
        classId,
        probeCount: clsRows.length,
        guardedRmse: gRmse,
        unguardedRmse: uRmse,
        pureLinearRmse: lRmse,
        globalNonlinearRmse: nRmse,
        rmseReductionPctVsUnguarded: redPct,
        improvesOverUnguarded: improves,
        beatsPureLinear: beatsLin,
        beatsGlobalNonlinear: beatsNl,
        promotion,
        promotionReason: reason,
      }),
    );

    if (promotion === "NOT_PROMOTED") {
      learningEvidence.push(
        Object.freeze({
          scopeId: "CLASS:" + classId,
          status: "NOT_PROMOTED" as const,
          guardedRmse: gRmse,
          unguardedRmse: uRmse,
          pureLinearRmse: lRmse,
          globalNonlinearRmse: nRmse,
          reason,
        }),
      );
    }
  }

  const overallG = round12(rmseOf(rows.map((r) => r.guardedPredicted - r.targetCostRatio)));
  const overallU = round12(rmseOf(rows.map((r) => r.unguardedPredicted - r.targetCostRatio)));
  const overallL = round12(rmseOf(rows.map((r) => r.pureLinearPredicted - r.targetCostRatio)));
  const overallN = round12(rmseOf(rows.map((r) => r.globalNonlinearPredicted - r.targetCostRatio)));
  const overallImproves = overallG < overallU;
  const overallBeatsLin = overallG < overallL;
  const overallBeatsNl = overallG < overallN;
  const overallPromotion: ExtrapolationPromotionStatus =
    overallImproves && overallBeatsLin && overallBeatsNl ? "PROMOTED" : "NOT_PROMOTED";
  const overallRedPct = overallU > 0 ? round12(((overallU - overallG) / overallU) * 100) : 0;

  const overallReason =
    overallPromotion === "PROMOTED"
      ? "Overall Guarded Equivalent-Linear (" +
        String(overallG) +
        ") beat unguarded (" +
        String(overallU) +
        "), Pure Linear (" +
        String(overallL) +
        "), and Global Nonlinear (" +
        String(overallN) +
        ")"
      : "Overall Guarded Equivalent-Linear (" +
        String(overallG) +
        ") reduced error vs unguarded (" +
        String(overallU) +
        ", -" +
        String(overallRedPct) +
        "%) but did not strictly beat both Pure Linear (" +
        String(overallL) +
        ") and Global Nonlinear (" +
        String(overallN) +
        "); recorded honestly as NOT_PROMOTED in learningEvidence";

  if (overallPromotion === "NOT_PROMOTED") {
    learningEvidence.push(
      Object.freeze({
        scopeId: "OVERALL:EXTRAPOLATED_OUT_OF_RANGE",
        status: "NOT_PROMOTED" as const,
        guardedRmse: overallG,
        unguardedRmse: overallU,
        pureLinearRmse: overallL,
        globalNonlinearRmse: overallN,
        reason: overallReason,
      }),
    );
  }

  const promotedClasses = perClass.filter((c) => c.promotion === "PROMOTED").map((c) => c.classId);
  const notPromotedClasses = perClass.filter((c) => c.promotion === "NOT_PROMOTED").map((c) => c.classId);

  const body = {
    contract: M479_CONTRACT,
    milestone: M479_MILESTONE,
    sequence: M479_SEQUENCE,
    pass: M479_PASS,
    sourceAnchors: Object.freeze({
      m393ManifestSha256: cal.m393.m393EstimatorManifestSha256,
      m449ManifestSha256: m449.m449OodGeneralizationManifestSha256,
    }),
    guardParams: EXTRAPOLATION_GUARD_PARAMS,
    interpolationPreservation: Object.freeze({
      interiorHeldOutProbeCount: interiorCount,
      exteriorHeldOutProbeCount: exteriorCount,
      maxAbsInteriorDriftFromM434: round12(maxInteriorDrift),
      exactZeroInteriorDrift: maxInteriorDrift === 0,
      negativePredictionsInUnguarded: rows.filter((r) => r.unguardedPredicted < 0).length,
      negativePredictionsInGuarded: rows.filter((r) => r.guardedPredicted < 0).length,
    }),
    overall: Object.freeze({
      probeCount: rows.length,
      guardedRmse: overallG,
      unguardedRmse: overallU,
      pureLinearRmse: overallL,
      globalNonlinearRmse: overallN,
      rmseDeltaVsUnguarded: round12(overallG - overallU),
      rmseReductionPctVsUnguarded: overallRedPct,
      improvesOverUnguarded: overallImproves,
      beatsPureLinear: overallBeatsLin,
      beatsGlobalNonlinear: overallBeatsNl,
      promotion: overallPromotion,
      promotionReason: overallReason,
    }),
    perClass: Object.freeze(perClass),
    promotedClasses: Object.freeze(promotedClasses),
    notPromotedClasses: Object.freeze(notPromotedClasses),
    learningEvidence: Object.freeze(learningEvidence),
    rows: Object.freeze(rows),
    disclosures: Object.freeze([
      "The extrapolation guard is calibrated strictly from training knots with zero OOD target peeking.",
      "Interior held-out interpolation probes experience exact 0.0 drift from M434 Equivalent-Linear predictions.",
      "Scopes where the guard reduces unguarded error but does not strictly beat both Pure Linear and Global Nonlinear are recorded honestly as NOT_PROMOTED in learningEvidence.",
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
    honestyFooter: M479_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({
    ...body,
    m479ExtrapolationGuardManifestSha256: sha256Json(body),
  });
}

export function verifyM479ExtrapolationGuardManifest(candidate: unknown): M479Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m479ExtrapolationGuardManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = runM479ExtrapolationGuardBenchmark();
  if (claimed !== live.m479ExtrapolationGuardManifestSha256) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true || h.modelMode !== "SIMULATION_ONLY") {
    codes.push("REJECTED_BOUNDARY_DISHONEST");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

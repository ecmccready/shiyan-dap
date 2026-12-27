/**
 * M494: Confidence-Gated Strategy Selector.
 *
 * M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX,
 * Pass 1, PR 4 of 5 (M491-M495).
 *
 * Uses the M491 regime uncertainty envelope to route each query:
 *   - HIGH_CONFIDENCE_INTERIOR (inside training envelope): Equivalent-Linear (M433), exact.
 *   - MODERATE_EXTRAPOLATION (outside envelope, normalized distance <= moderateDistanceLimit and
 *     relative uncertainty <= failClosedRelativeUncertainty): Log-Tail (M491).
 *   - LOW_CONFIDENCE_ABSTAIN (relative uncertainty above the fail-closed threshold, or distance
 *     beyond the moderate limit): honestly abstain and fall back to CPU_LIVE direct measurement.
 * The selector never overrides the CPU gate (canOverrideCpuGate: false) and is SIMULATION_ONLY.
 */
import type { BenchmarkClassId } from "../production-execution/blackwell-reference-suite";
import {
  calibrateEquivalentLinear,
  EL_CLASS_IDS,
  HONESTY_POSTURE,
  isRecord,
  M433_HONESTY_FOOTER,
  predictEquivalentLinear,
  round12,
  sha256Json,
  type EquivalentLinearCalibration,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import {
  buildAllTailModels,
  predictWithEnvelope,
  runM491LogTailExtrapolator,
  type ClassTailModel,
  type EnvelopeRegion,
} from "./m491-log-tail-extrapolator";

export const M494_CONTRACT = "aethel.production-launch.m494-confidence-gated-selector/1" as const;
export const M494_MILESTONE = "M494" as const;
export const M494_SEQUENCE =
  "M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX" as const;
export const M494_PASS = "PASS_1_LOG_TAIL_EXTRAPOLATION_NOISY_CPU_CONFIDENCE_GATE" as const;
export const M494_HONESTY_FOOTER = M433_HONESTY_FOOTER;

export const CONFIDENCE_GATE_PARAMS = Object.freeze({
  moderateDistanceLimit: 0.5,
  failClosedRelativeUncertainty: 0.6,
  trainingOnlyCalibration: true as const,
});

export type ConfidenceBand = "HIGH_CONFIDENCE_INTERIOR" | "MODERATE_EXTRAPOLATION" | "LOW_CONFIDENCE_ABSTAIN";
export type SelectorDecision =
  | "USE_EQUIVALENT_LINEAR"
  | "USE_LOG_TAIL"
  | "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT";

export interface SelectorResult {
  readonly classId: BenchmarkClassId;
  readonly surfaceCoordinate: number;
  readonly envelopeRegion: EnvelopeRegion;
  readonly normalizedDistanceBeyondEnvelope: number;
  readonly relativeUncertainty: number;
  readonly confidenceBand: ConfidenceBand;
  readonly decision: SelectorDecision;
  /** Model estimate when the selector does not abstain; null when abstaining (direct measurement required). */
  readonly estimate: number | null;
  readonly requiresCpuLiveDirectMeasurement: boolean;
  readonly canOverrideCpuGate: false;
}

export interface M494SelectorManifest {
  readonly contract: typeof M494_CONTRACT;
  readonly milestone: typeof M494_MILESTONE;
  readonly sequence: typeof M494_SEQUENCE;
  readonly pass: typeof M494_PASS;
  readonly sourceAnchors: Readonly<{ calibrationDigestSha256: string; m491ManifestSha256: string }>;
  readonly gateParams: typeof CONFIDENCE_GATE_PARAMS;
  readonly queryCount: number;
  readonly decisionCounts: Readonly<Record<SelectorDecision, number>>;
  readonly invariants: Readonly<{
    interiorAlwaysEquivalentLinear: boolean;
    interiorExactEquivalentLinear: boolean;
    abstentionAlwaysRequiresCpuLiveMeasurement: boolean;
    abstentionNeverEmitsEstimate: boolean;
    logTailOnlyInModerateExtrapolation: boolean;
    neverOverridesCpuGate: boolean;
    allThreeDecisionsExercised: boolean;
  }>;
  readonly results: readonly SelectorResult[];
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
  readonly honestyFooter: typeof M494_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m494SelectorManifestSha256: string;
}

export interface M494Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export function selectStrategy(
  cal: EquivalentLinearCalibration,
  model: ClassTailModel,
  surface: number,
): SelectorResult {
  const env = predictWithEnvelope(cal, model, surface);
  const anchor = Math.max(env.predictedCostRatio, model.lowBoundaryCostRatio, model.highBoundaryCostRatio);
  const rel = anchor > 0 ? env.uncertaintyHalfWidth / anchor : Number.POSITIVE_INFINITY;
  let band: ConfidenceBand;
  let decision: SelectorDecision;
  let estimate: number | null;
  if (env.region === "INTERIOR") {
    band = "HIGH_CONFIDENCE_INTERIOR";
    decision = "USE_EQUIVALENT_LINEAR";
    estimate = round12(predictEquivalentLinear(cal, model.classId, surface));
  } else if (
    env.normalizedDistanceBeyondEnvelope <= CONFIDENCE_GATE_PARAMS.moderateDistanceLimit &&
    rel <= CONFIDENCE_GATE_PARAMS.failClosedRelativeUncertainty
  ) {
    band = "MODERATE_EXTRAPOLATION";
    decision = "USE_LOG_TAIL";
    estimate = env.predictedCostRatio;
  } else {
    band = "LOW_CONFIDENCE_ABSTAIN";
    decision = "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT";
    estimate = null;
  }
  return Object.freeze({
    classId: model.classId,
    surfaceCoordinate: round12(surface),
    envelopeRegion: env.region,
    normalizedDistanceBeyondEnvelope: env.normalizedDistanceBeyondEnvelope,
    relativeUncertainty: round12(rel),
    confidenceBand: band,
    decision,
    estimate,
    requiresCpuLiveDirectMeasurement: decision === "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT",
    canOverrideCpuGate: false as const,
  });
}

export function runM494ConfidenceGatedSelector(): M494SelectorManifest {
  const cal = calibrateEquivalentLinear();
  const m491 = runM491LogTailExtrapolator();
  const models = buildAllTailModels(cal);
  const results: SelectorResult[] = [];
  for (const cid of EL_CLASS_IDS) {
    const m = models.find((x) => x.classId === cid);
    if (!m) throw new Error("M494: missing tail model " + cid);
    const cls = cal.classes.find((c) => c.classId === cid);
    if (!cls) throw new Error("M494: missing class " + cid);
    const queries = new Set<number>();
    for (const k of cls.knots) queries.add(k.surface);
    for (const p of cal.m393.probes.filter((x) => x.classId === cid)) queries.add(p.surfaceCoordinate);
    for (const f of [0.1, 0.18, 0.3, 0.38, 0.5, 0.75, 1.0, 1.5]) {
      queries.add(m.maxSurface + f * m.span);
      const low = m.minSurface - f * m.span;
      if (low >= 0) queries.add(low);
    }
    for (const s of [...queries].sort((a, b) => a - b)) results.push(selectStrategy(cal, m, s));
  }

  const interior = results.filter((r) => r.envelopeRegion === "INTERIOR");
  const counts: Record<SelectorDecision, number> = {
    USE_EQUIVALENT_LINEAR: 0,
    USE_LOG_TAIL: 0,
    ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT: 0,
  };
  for (const r of results) counts[r.decision] += 1;

  const invariants = Object.freeze({
    interiorAlwaysEquivalentLinear: interior.every((r) => r.decision === "USE_EQUIVALENT_LINEAR"),
    interiorExactEquivalentLinear: interior.every(
      (r) => r.estimate !== null && r.estimate === round12(predictEquivalentLinear(cal, r.classId, r.surfaceCoordinate)),
    ),
    abstentionAlwaysRequiresCpuLiveMeasurement: results
      .filter((r) => r.decision === "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT")
      .every((r) => r.requiresCpuLiveDirectMeasurement),
    abstentionNeverEmitsEstimate: results
      .filter((r) => r.decision === "ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT")
      .every((r) => r.estimate === null),
    logTailOnlyInModerateExtrapolation: results
      .filter((r) => r.decision === "USE_LOG_TAIL")
      .every((r) => r.confidenceBand === "MODERATE_EXTRAPOLATION" && r.envelopeRegion !== "INTERIOR"),
    neverOverridesCpuGate: results.every((r) => r.canOverrideCpuGate === false),
    allThreeDecisionsExercised:
      counts.USE_EQUIVALENT_LINEAR > 0 && counts.USE_LOG_TAIL > 0 && counts.ABSTAIN_FALLBACK_CPU_LIVE_DIRECT_MEASUREMENT > 0,
  });

  const body = {
    contract: M494_CONTRACT,
    milestone: M494_MILESTONE,
    sequence: M494_SEQUENCE,
    pass: M494_PASS,
    sourceAnchors: Object.freeze({
      calibrationDigestSha256: cal.calibrationDigestSha256,
      m491ManifestSha256: m491.m491LogTailManifestSha256,
    }),
    gateParams: CONFIDENCE_GATE_PARAMS,
    queryCount: results.length,
    decisionCounts: Object.freeze(counts),
    invariants,
    results: Object.freeze(results),
    disclosures: Object.freeze([
      "Abstention means the model declines to estimate and defers to CPU_LIVE direct measurement; it is not a claim that direct measurement was executed here.",
      "Confidence bands are derived from the M491 training-calibrated uncertainty envelope and fixed thresholds; they are not statistical coverage guarantees.",
      "The selector never overrides the CPU gate (canOverrideCpuGate: false) and remains SIMULATION_ONLY.",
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
    honestyFooter: M494_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, m494SelectorManifestSha256: sha256Json(body) });
}

export function verifyM494SelectorManifest(candidate: unknown): M494Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m494SelectorManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = runM494ConfidenceGatedSelector();
  if (claimed !== live.m494SelectorManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true || h.modelMode !== "SIMULATION_ONLY") {
    codes.push("REJECTED_BOUNDARY_DISHONEST");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

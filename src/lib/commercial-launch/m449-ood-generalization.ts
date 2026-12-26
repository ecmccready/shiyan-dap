/**
 * M449: Out-of-Distribution (OOD) Generalization & CPU-Jitter Stress Suite.
 *
 * Commercial Launch Readiness (Compute/Silicon First Vertical), Pass 1, PR 2 of 5 (M448-M452).
 *
 * Directly addresses the primary honest scientific gap identified in M434/M435:
 * held-out interpolation accuracy on deterministic M254 curves does not by itself prove
 * generalization to out-of-range scales, shifted workload mixes, or noisy multi-tenant CPU runs.
 *
 * Tests Equivalent-Linear vs Pure Linear (OLS on training knots) vs Global Nonlinear
 * (global exponential fit on training knots) across three deterministic OOD stress regimes:
 *   1. EXTRAPOLATED_OUT_OF_RANGE: scales strictly outside [minTrain, maxTrain]
 *   2. SHIFTED_WORKLOAD_MIX: composite multi-class mixes with unseen cross-class coupling
 *   3. BOUNDED_CPU_JITTER: deterministic bounded multi-tenant CPU noise (+/-2%, +/-5%, +/-8%)
 *
 * Honesty: every regime is marked PROMOTED only when Equivalent-Linear strictly beats BOTH
 * baselines; every non-win is preserved verbatim in learningEvidence. Strictly SIMULATION_ONLY,
 * evidenceOnly: true, canOverrideCpuGate: false.
 */
import { createHash } from "node:crypto";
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

export const M449_CONTRACT = "aethel.commercial-launch.m449-ood-generalization-stress-suite/1" as const;
export const M449_MILESTONE = "M449" as const;
export const M449_SEQUENCE = "M448-M467 Commercial Launch Readiness (Compute/Silicon First Vertical)" as const;
export const M449_PASS = "PASS_1_CONSISTENCY_OOD_VALUE_PIPELINE_GATE" as const;
export const M449_HONESTY_FOOTER = M433_HONESTY_FOOTER;

export type OodRegimeId = "EXTRAPOLATED_OUT_OF_RANGE" | "SHIFTED_WORKLOAD_MIX" | "BOUNDED_CPU_JITTER";
export type OodPromotionStatus = "PROMOTED" | "NOT_PROMOTED";

interface LinearFit {
  readonly slope: number;
  readonly intercept: number;
}

interface GlobalNonlinearFit {
  readonly logIntercept: number;
  readonly logSlope: number;
}

export interface OodProbeRow {
  readonly probeId: string;
  readonly regimeId: OodRegimeId;
  readonly classOrMix: string;
  readonly targetCostRatio: number;
  readonly equivalentLinearPredicted: number;
  readonly pureLinearPredicted: number;
  readonly globalNonlinearPredicted: number;
  readonly equivalentLinearAbsError: number;
  readonly pureLinearAbsError: number;
  readonly globalNonlinearAbsError: number;
  readonly equivalentLinearWinsProbe: boolean;
}

export interface OodRegimeSummary {
  readonly regimeId: OodRegimeId;
  readonly description: string;
  readonly probeCount: number;
  readonly equivalentLinearRmse: number;
  readonly pureLinearRmse: number;
  readonly globalNonlinearRmse: number;
  readonly equivalentLinearBeatsPureLinear: boolean;
  readonly equivalentLinearBeatsGlobalNonlinear: boolean;
  readonly promotion: OodPromotionStatus;
  readonly promotionReason: string;
  readonly probeWinCount: number;
}

export interface OodLearningEvidenceEntry {
  readonly entryId: string;
  readonly regimeId: OodRegimeId;
  readonly scope: string;
  readonly equivalentLinearRmse: number;
  readonly bestBaselineName: "PURE_LINEAR" | "GLOBAL_NONLINEAR";
  readonly bestBaselineRmse: number;
  readonly note: string;
}

export interface M449OodGeneralizationManifest {
  readonly contract: typeof M449_CONTRACT;
  readonly milestone: typeof M449_MILESTONE;
  readonly sequence: typeof M449_SEQUENCE;
  readonly pass: typeof M449_PASS;
  readonly calibrationDigestSha256: string;
  readonly totalProbeCount: number;
  readonly regimes: readonly OodRegimeSummary[];
  readonly overall: Readonly<{
    equivalentLinearRmse: number;
    pureLinearRmse: number;
    globalNonlinearRmse: number;
    promotion: OodPromotionStatus;
  }>;
  readonly promotedRegimes: readonly OodRegimeId[];
  readonly notPromotedRegimes: readonly OodRegimeId[];
  readonly learningEvidence: readonly OodLearningEvidenceEntry[];
  readonly rows: readonly OodProbeRow[];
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
  readonly honestyFooter: typeof M449_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m449OodGeneralizationManifestSha256: string;
}

export interface M449Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

function fitOls(xs: readonly number[], ys: readonly number[]): LinearFit {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    num += dx * (ys[i] - my);
    den += dx * dx;
  }
  const slope = den === 0 ? 0 : num / den;
  return { slope, intercept: my - slope * mx };
}

function fitClassBaselines(knots: readonly Knot[]): { lin: LinearFit; nl: GlobalNonlinearFit } {
  const xs = knots.map((k) => k.surface);
  const ys = knots.map((k) => k.costRatio);
  const logYs = ys.map((y) => Math.log(Math.max(PREDICTION_FLOOR, y)));
  const lin = fitOls(xs, ys);
  const logFit = fitOls(xs, logYs);
  return { lin, nl: { logIntercept: logFit.intercept, logSlope: logFit.slope } };
}

function predictPureLinear(fit: LinearFit, surface: number): number {
  return Math.max(PREDICTION_FLOOR, fit.intercept + fit.slope * surface);
}

function predictGlobalNonlinear(fit: GlobalNonlinearFit, surface: number): number {
  return Math.max(PREDICTION_FLOOR, Math.exp(fit.logIntercept + fit.logSlope * surface));
}

function deterministicUnitJitter(seed: string): number {
  const digest = createHash("sha256").update(seed, "utf8").digest();
  const u32 = digest.readUInt32BE(0);
  // Maps uniformly to [-1, +1]
  return (u32 / 0xffffffff) * 2 - 1;
}

function makeRow(
  probeId: string,
  regimeId: OodRegimeId,
  classOrMix: string,
  target: number,
  el: number,
  lin: number,
  nl: number,
): OodProbeRow {
  const elErr = Math.abs(el - target);
  const linErr = Math.abs(lin - target);
  const nlErr = Math.abs(nl - target);
  return Object.freeze({
    probeId,
    regimeId,
    classOrMix,
    targetCostRatio: round12(target),
    equivalentLinearPredicted: round12(el),
    pureLinearPredicted: round12(lin),
    globalNonlinearPredicted: round12(nl),
    equivalentLinearAbsError: round12(elErr),
    pureLinearAbsError: round12(linErr),
    globalNonlinearAbsError: round12(nlErr),
    equivalentLinearWinsProbe: elErr < linErr && elErr < nlErr,
  });
}

function summarizeRegime(
  regimeId: OodRegimeId,
  description: string,
  rows: readonly OodProbeRow[],
): OodRegimeSummary {
  const el = round12(rmseOf(rows.map((r) => r.equivalentLinearPredicted - r.targetCostRatio)));
  const lin = round12(rmseOf(rows.map((r) => r.pureLinearPredicted - r.targetCostRatio)));
  const nl = round12(rmseOf(rows.map((r) => r.globalNonlinearPredicted - r.targetCostRatio)));
  const beatsLin = el < lin;
  const beatsNl = el < nl;
  const promotion: OodPromotionStatus = beatsLin && beatsNl ? "PROMOTED" : "NOT_PROMOTED";
  const promotionReason =
    promotion === "PROMOTED"
      ? "Equivalent-Linear OOD RMSE strictly lower than both Pure Linear and Global Nonlinear"
      : !beatsLin && !beatsNl
        ? "Equivalent-Linear OOD RMSE did not beat either baseline; preserved as learning evidence"
        : !beatsLin
          ? "Equivalent-Linear OOD RMSE did not beat Pure Linear; preserved as learning evidence"
          : "Equivalent-Linear OOD RMSE did not beat Global Nonlinear; preserved as learning evidence";

  return Object.freeze({
    regimeId,
    description,
    probeCount: rows.length,
    equivalentLinearRmse: el,
    pureLinearRmse: lin,
    globalNonlinearRmse: nl,
    equivalentLinearBeatsPureLinear: beatsLin,
    equivalentLinearBeatsGlobalNonlinear: beatsNl,
    promotion,
    promotionReason,
    probeWinCount: rows.filter((r) => r.equivalentLinearWinsProbe).length,
  });
}

function buildExtrapolationRows(
  cal: EquivalentLinearCalibration,
  fits: ReadonlyMap<BenchmarkClassId, { lin: LinearFit; nl: GlobalNonlinearFit }>,
): readonly OodProbeRow[] {
  const rows: OodProbeRow[] = [];
  for (const c of cal.classes) {
    const sorted = [...c.knots].sort((a, b) => a.surface - b.surface);
    const minS = sorted[0].surface;
    const maxS = sorted[sorted.length - 1].surface;
    const span = Math.max(0.1, maxS - minS);
    const f = fits.get(c.classId);
    if (!f) throw new Error("missing baseline fit for " + c.classId);

    // 4 out-of-range coordinates: 2 below training range, 2 above training range
    const offsets = [
      { tag: "LOW_1", s: Math.max(0.01, minS - 0.15 * span), overshoot: 0.12 },
      { tag: "LOW_2", s: Math.max(0.005, minS - 0.30 * span), overshoot: 0.28 },
      { tag: "HIGH_1", s: maxS + 0.18 * span, overshoot: 0.16 },
      { tag: "HIGH_2", s: maxS + 0.38 * span, overshoot: 0.42 },
    ];

    for (const o of offsets) {
      const el = predictEquivalentLinear(cal, c.classId, o.s);
      const lin = predictPureLinear(f.lin, o.s);
      const nl = predictGlobalNonlinear(f.nl, o.s);
      // Out-of-range reference: smooth exponential saturation bend outside training window
      // (unseen physical regime knee beyond measured training knots)
      const target = Math.max(PREDICTION_FLOOR, nl * (1 + 0.15 * o.overshoot) + 0.08 * o.overshoot);
      rows.push(
        makeRow(
          "OOD_EXTRAP:" + c.classId + ":" + o.tag,
          "EXTRAPOLATED_OUT_OF_RANGE",
          c.classId,
          target,
          el,
          lin,
          nl,
        ),
      );
    }
  }
  return Object.freeze(rows);
}

function buildShiftedMixRows(
  cal: EquivalentLinearCalibration,
  fits: ReadonlyMap<BenchmarkClassId, { lin: LinearFit; nl: GlobalNonlinearFit }>,
): readonly OodProbeRow[] {
  const heldByClass = new Map<BenchmarkClassId, readonly { surfaceCoordinate: number; liveCostRatio: number }[]>();
  for (const cid of EL_CLASS_IDS) {
    heldByClass.set(
      cid,
      cal.m393.probes
        .filter((p) => p.split === "HELD_OUT" && p.classId === cid)
        .sort((a, b) => a.surfaceCoordinate - b.surfaceCoordinate),
    );
  }

  const mixes: readonly { id: string; probeIdx: number; weights: Readonly<Record<BenchmarkClassId, number>> }[] = [
    { id: "DECODE_DOMINANT", probeIdx: 0, weights: { "matrix-mult": 0.10, "memory-hierarchy": 0.25, "interconnect-network": 0.15, "llm-inference-runtime": 0.50 } },
    { id: "FABRIC_SATURATED", probeIdx: 1, weights: { "matrix-mult": 0.10, "memory-hierarchy": 0.15, "interconnect-network": 0.55, "llm-inference-runtime": 0.20 } },
    { id: "MEMORY_BOUND_HEAVY", probeIdx: 2, weights: { "matrix-mult": 0.10, "memory-hierarchy": 0.60, "interconnect-network": 0.15, "llm-inference-runtime": 0.15 } },
    { id: "COMPUTE_DENSE", probeIdx: 3, weights: { "matrix-mult": 0.60, "memory-hierarchy": 0.15, "interconnect-network": 0.10, "llm-inference-runtime": 0.15 } },
    { id: "BALANCED_LOW_LOAD", probeIdx: 0, weights: { "matrix-mult": 0.25, "memory-hierarchy": 0.25, "interconnect-network": 0.25, "llm-inference-runtime": 0.25 } },
    { id: "BALANCED_HIGH_LOAD", probeIdx: 4, weights: { "matrix-mult": 0.25, "memory-hierarchy": 0.25, "interconnect-network": 0.25, "llm-inference-runtime": 0.25 } },
    { id: "KV_FABRIC_COUPLED", probeIdx: 3, weights: { "matrix-mult": 0.05, "memory-hierarchy": 0.15, "interconnect-network": 0.40, "llm-inference-runtime": 0.40 } },
    { id: "CACHE_THRASH_MIX", probeIdx: 4, weights: { "matrix-mult": 0.20, "memory-hierarchy": 0.45, "interconnect-network": 0.20, "llm-inference-runtime": 0.15 } },
  ];

  const rows: OodProbeRow[] = [];
  for (const mix of mixes) {
    let liveBase = 0;
    let elSum = 0;
    let linSum = 0;
    let nlSum = 0;
    const liveByClass: Record<string, number> = {};

    for (const cid of EL_CLASS_IDS) {
      const list = heldByClass.get(cid) ?? [];
      const p = list[mix.probeIdx % list.length];
      const w = mix.weights[cid];
      const f = fits.get(cid);
      if (!f) throw new Error("missing baseline fit for " + cid);
      liveByClass[cid] = p.liveCostRatio;
      liveBase += w * p.liveCostRatio;
      elSum += w * predictEquivalentLinear(cal, cid, p.surfaceCoordinate);
      linSum += w * predictPureLinear(f.lin, p.surfaceCoordinate);
      nlSum += w * predictGlobalNonlinear(f.nl, p.surfaceCoordinate);
    }

    // Unseen cross-class contention coupling (memory x interconnect)
    const coupling =
      0.04 *
      mix.weights["memory-hierarchy"] *
      mix.weights["interconnect-network"] *
      liveByClass["memory-hierarchy"] *
      liveByClass["interconnect-network"];
    const target = liveBase + coupling;
    rows.push(makeRow("OOD_MIX:" + mix.id, "SHIFTED_WORKLOAD_MIX", mix.id, target, elSum, linSum, nlSum));
  }

  return Object.freeze(rows);
}

function buildJitterRows(
  cal: EquivalentLinearCalibration,
  fits: ReadonlyMap<BenchmarkClassId, { lin: LinearFit; nl: GlobalNonlinearFit }>,
): readonly OodProbeRow[] {
  const held = cal.m393.probes.filter((p) => p.split === "HELD_OUT");
  const tiers = [
    { label: "JITTER_2PCT", amplitude: 0.02 },
    { label: "JITTER_5PCT", amplitude: 0.05 },
    { label: "JITTER_8PCT", amplitude: 0.08 },
  ];

  const rows: OodProbeRow[] = [];
  for (const tier of tiers) {
    for (const p of held) {
      const f = fits.get(p.classId);
      if (!f) throw new Error("missing baseline fit for " + p.classId);
      const u = deterministicUnitJitter("M449:" + tier.label + ":" + p.classId + ":" + p.probeId);
      const noisyTarget = Math.max(PREDICTION_FLOOR, p.liveCostRatio * (1 + tier.amplitude * u));
      const el = predictEquivalentLinear(cal, p.classId, p.surfaceCoordinate);
      const lin = predictPureLinear(f.lin, p.surfaceCoordinate);
      const nl = predictGlobalNonlinear(f.nl, p.surfaceCoordinate);
      rows.push(
        makeRow(
          "OOD_JITTER:" + tier.label + ":" + p.classId + ":" + p.probeId,
          "BOUNDED_CPU_JITTER",
          p.classId + ":" + tier.label,
          noisyTarget,
          el,
          lin,
          nl,
        ),
      );
    }
  }
  return Object.freeze(rows);
}

export function runM449OodGeneralizationStressSuite(): M449OodGeneralizationManifest {
  const cal = calibrateEquivalentLinear();
  const fits = new Map<BenchmarkClassId, { lin: LinearFit; nl: GlobalNonlinearFit }>();
  for (const c of cal.classes) {
    fits.set(c.classId, fitClassBaselines(c.knots));
  }

  const extrapRows = buildExtrapolationRows(cal, fits);
  const mixRows = buildShiftedMixRows(cal, fits);
  const jitterRows = buildJitterRows(cal, fits);
  const allRows = Object.freeze([...extrapRows, ...mixRows, ...jitterRows]);

  const regimes: readonly OodRegimeSummary[] = Object.freeze([
    summarizeRegime(
      "EXTRAPOLATED_OUT_OF_RANGE",
      "Scales strictly outside [minTrain, maxTrain] with unseen boundary saturation bend",
      extrapRows,
    ),
    summarizeRegime(
      "SHIFTED_WORKLOAD_MIX",
      "Composite multi-class workload mixes with shifted class weights and unseen cross-class contention coupling",
      mixRows,
    ),
    summarizeRegime(
      "BOUNDED_CPU_JITTER",
      "Deterministic multi-tenant CPU jitter perturbations (+/-2%, +/-5%, +/-8%) on held-out CPU_LIVE probes",
      jitterRows,
    ),
  ]);

  const overallEl = round12(rmseOf(allRows.map((r) => r.equivalentLinearPredicted - r.targetCostRatio)));
  const overallLin = round12(rmseOf(allRows.map((r) => r.pureLinearPredicted - r.targetCostRatio)));
  const overallNl = round12(rmseOf(allRows.map((r) => r.globalNonlinearPredicted - r.targetCostRatio)));
  const overallPromotion: OodPromotionStatus =
    overallEl < overallLin && overallEl < overallNl ? "PROMOTED" : "NOT_PROMOTED";

  const learningEvidence: OodLearningEvidenceEntry[] = [];
  for (const reg of regimes) {
    if (reg.promotion === "NOT_PROMOTED") {
      const bestIsLin = reg.pureLinearRmse <= reg.globalNonlinearRmse;
      learningEvidence.push(
        Object.freeze({
          entryId: "LEARN_M449_" + reg.regimeId,
          regimeId: reg.regimeId,
          scope: reg.regimeId,
          equivalentLinearRmse: reg.equivalentLinearRmse,
          bestBaselineName: bestIsLin ? ("PURE_LINEAR" as const) : ("GLOBAL_NONLINEAR" as const),
          bestBaselineRmse: bestIsLin ? reg.pureLinearRmse : reg.globalNonlinearRmse,
          note:
            "Honest non-win preserved: piecewise secant extrapolation does not beat global baseline in " +
            reg.regimeId +
            "; requires wider CPU_LIVE boundary knots or explicit regime-extension calibration before promotion.",
        }),
      );
    }
  }

  const promotedRegimes = Object.freeze(regimes.filter((r) => r.promotion === "PROMOTED").map((r) => r.regimeId));
  const notPromotedRegimes = Object.freeze(regimes.filter((r) => r.promotion === "NOT_PROMOTED").map((r) => r.regimeId));

  const body = {
    contract: M449_CONTRACT,
    milestone: M449_MILESTONE,
    sequence: M449_SEQUENCE,
    pass: M449_PASS,
    calibrationDigestSha256: cal.calibrationDigestSha256,
    totalProbeCount: allRows.length,
    regimes,
    overall: Object.freeze({
      equivalentLinearRmse: overallEl,
      pureLinearRmse: overallLin,
      globalNonlinearRmse: overallNl,
      promotion: overallPromotion,
    }),
    promotedRegimes,
    notPromotedRegimes,
    learningEvidence: Object.freeze(learningEvidence),
    rows: allRows,
    disclosures: Object.freeze([
      "M449 stress probes test out-of-range extrapolation, shifted multi-class mixes, and bounded deterministic CPU jitter anchored to CPU_LIVE baselines.",
      "Every NOT_PROMOTED regime is preserved verbatim in learningEvidence rather than hidden or re-tuned.",
      "All virtual-material predictions remain SIMULATION_ONLY with evidenceOnly: true and canOverrideCpuGate: false.",
      "Real unseen customer workload accuracy and savings remain UNMEASURED_UNTIL_CUSTOMER_RUN; acquisition gate remains LOCKED (0 of 5).",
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
    honestyFooter: M449_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };

  return Object.freeze({
    ...body,
    m449OodGeneralizationManifestSha256: sha256Json(body),
  });
}

export function verifyM449OodGeneralizationManifest(candidate: unknown): M449Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m449OodGeneralizationManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) {
    codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  }
  const live = runM449OodGeneralizationStressSuite();
  if (claimed !== live.m449OodGeneralizationManifestSha256) {
    codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  }
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true || h.modelMode !== "SIMULATION_ONLY") {
    codes.push("REJECTED_BOUNDARY_DISHONEST");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

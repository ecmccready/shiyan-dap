/**
 * M492: 3-Way Out-of-Range Extrapolation Benchmark on the exact 16 M449 EXTRAPOLATED_OUT_OF_RANGE probes.
 *
 * M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX,
 * Pass 1, PR 2 of 5 (M491-M495).
 *
 * Compares, overall and per workload class:
 *   1. Log-Tail Equivalent-Linear (M491 power-law tail outside the training envelope)
 *   2. Unguarded Equivalent-Linear (M449, overall 0.3109 RMSE)
 *   3. M479 Bounded Extrapolation Guard / clamp (overall 0.3028 RMSE)
 *   4. Pure Linear (OLS on training knots)
 *   5. Global Nonlinear (global log-linear fit on training knots)
 *
 * Honesty: a scope is PROMOTED only when Log-Tail strictly beats Pure Linear AND Global Nonlinear AND
 * unguarded Equivalent-Linear. Every other scope is recorded as NOT_PROMOTED and preserved verbatim in
 * learningEvidence. Note: the M449 LOW probes (0.005, 0.01) lie inside the training envelope
 * [0, maxS]; under the exact 0.0 interior-drift invariant they keep the Equivalent-Linear value, and
 * that structural limit is disclosed rather than hidden.
 *
 * Strictly SIMULATION_ONLY, evidenceOnly: true, canOverrideCpuGate: false.
 */
import type { BenchmarkClassId } from "../production-execution/blackwell-reference-suite";
import {
  calibrateEquivalentLinear,
  EL_CLASS_IDS,
  HONESTY_POSTURE,
  isRecord,
  M433_HONESTY_FOOTER,
  rmseOf,
  round12,
  sha256Json,
} from "../equivalent-linear-material/m433-cpu-live-equivalent-linear-calibrator";
import { runM449OodGeneralizationStressSuite } from "../commercial-launch/m449-ood-generalization";
import { predictGuardedEquivalentLinear, runM479ExtrapolationGuardBenchmark } from "../aethel-asset/m479-extrapolation-guard";
import {
  buildAllTailModels,
  predictLogTailEquivalentLinear,
  runM491LogTailExtrapolator,
  type EnvelopeRegion,
} from "./m491-log-tail-extrapolator";

export const M492_CONTRACT = "aethel.production-launch.m492-ood-extrapolation-benchmark/1" as const;
export const M492_MILESTONE = "M492" as const;
export const M492_SEQUENCE =
  "M491-M510 Production-Grade Extrapolation Closure, Pilot Evaluation Kit, Telemetry & /evaluate UX" as const;
export const M492_PASS = "PASS_1_LOG_TAIL_EXTRAPOLATION_NOISY_CPU_CONFIDENCE_GATE" as const;
export const M492_HONESTY_FOOTER = M433_HONESTY_FOOTER;

export type M492PromotionStatus = "PROMOTED" | "NOT_PROMOTED";

export interface M492ProbeRow {
  readonly probeId: string;
  readonly classId: BenchmarkClassId;
  readonly offsetTag: string;
  readonly surfaceCoordinate: number;
  readonly envelopeRegion: EnvelopeRegion;
  readonly targetCostRatio: number;
  readonly logTailPredicted: number;
  readonly unguardedPredicted: number;
  readonly m479GuardPredicted: number;
  readonly pureLinearPredicted: number;
  readonly globalNonlinearPredicted: number;
  readonly logTailAbsError: number;
  readonly unguardedAbsError: number;
  readonly m479GuardAbsError: number;
  readonly pureLinearAbsError: number;
  readonly globalNonlinearAbsError: number;
}

export interface M492ScopeSummary {
  readonly scopeId: string;
  readonly probeCount: number;
  readonly logTailRmse: number;
  readonly unguardedRmse: number;
  readonly m479GuardRmse: number;
  readonly pureLinearRmse: number;
  readonly globalNonlinearRmse: number;
  readonly logTailBeatsUnguarded: boolean;
  readonly logTailBeatsM479Guard: boolean;
  readonly logTailBeatsPureLinear: boolean;
  readonly logTailBeatsGlobalNonlinear: boolean;
  readonly promotion: M492PromotionStatus;
  readonly promotionReason: string;
}

export interface M492LearningEvidence {
  readonly scopeId: string;
  readonly status: "NOT_PROMOTED";
  readonly logTailRmse: number;
  readonly unguardedRmse: number;
  readonly m479GuardRmse: number;
  readonly pureLinearRmse: number;
  readonly globalNonlinearRmse: number;
  readonly reason: string;
}

export interface M492BenchmarkManifest {
  readonly contract: typeof M492_CONTRACT;
  readonly milestone: typeof M492_MILESTONE;
  readonly sequence: typeof M492_SEQUENCE;
  readonly pass: typeof M492_PASS;
  readonly sourceAnchors: Readonly<{
    m449ManifestSha256: string;
    m479ManifestSha256: string;
    m491ManifestSha256: string;
  }>;
  readonly probeCount: number;
  readonly interiorEnvelopeProbeCount: number;
  readonly exteriorEnvelopeProbeCount: number;
  readonly exactZeroInteriorDrift: boolean;
  readonly overall: M492ScopeSummary;
  readonly perClass: readonly M492ScopeSummary[];
  readonly exteriorOnlyOverall: M492ScopeSummary;
  readonly promotedScopes: readonly string[];
  readonly notPromotedScopes: readonly string[];
  readonly learningEvidence: readonly M492LearningEvidence[];
  readonly rows: readonly M492ProbeRow[];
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
  readonly honestyFooter: typeof M492_HONESTY_FOOTER;
  readonly wallClockExcludedFromDigest: true;
  readonly m492BenchmarkManifestSha256: string;
}

export interface M492Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

function summarize(scopeId: string, rows: readonly M492ProbeRow[]): M492ScopeSummary {
  const rmse = (pick: (r: M492ProbeRow) => number): number =>
    round12(rmseOf(rows.map((r) => pick(r) - r.targetCostRatio)));
  const lt = rmse((r) => r.logTailPredicted);
  const ug = rmse((r) => r.unguardedPredicted);
  const gd = rmse((r) => r.m479GuardPredicted);
  const lin = rmse((r) => r.pureLinearPredicted);
  const nl = rmse((r) => r.globalNonlinearPredicted);
  const beatsU = lt < ug;
  const beatsG = lt < gd;
  const beatsL = lt < lin;
  const beatsN = lt < nl;
  const promotion: M492PromotionStatus = beatsU && beatsL && beatsN ? "PROMOTED" : "NOT_PROMOTED";
  const failed: string[] = [];
  if (!beatsU) failed.push("unguarded Equivalent-Linear (" + String(ug) + ")");
  if (!beatsL) failed.push("Pure Linear (" + String(lin) + ")");
  if (!beatsN) failed.push("Global Nonlinear (" + String(nl) + ")");
  const reason =
    promotion === "PROMOTED"
      ? "Log-Tail (" + String(lt) + ") strictly beat unguarded Equivalent-Linear (" + String(ug) + "), Pure Linear (" + String(lin) + ") and Global Nonlinear (" + String(nl) + ")"
      : "Log-Tail (" + String(lt) + ") did not strictly beat " + failed.join(", ") + "; recorded honestly as NOT_PROMOTED in learningEvidence";
  return Object.freeze({
    scopeId,
    probeCount: rows.length,
    logTailRmse: lt,
    unguardedRmse: ug,
    m479GuardRmse: gd,
    pureLinearRmse: lin,
    globalNonlinearRmse: nl,
    logTailBeatsUnguarded: beatsU,
    logTailBeatsM479Guard: beatsG,
    logTailBeatsPureLinear: beatsL,
    logTailBeatsGlobalNonlinear: beatsN,
    promotion,
    promotionReason: reason,
  });
}

export function runM492OodExtrapolationBenchmark(): M492BenchmarkManifest {
  const cal = calibrateEquivalentLinear();
  const m449 = runM449OodGeneralizationStressSuite();
  const m479 = runM479ExtrapolationGuardBenchmark();
  const m491 = runM491LogTailExtrapolator();
  const models = buildAllTailModels(cal);
  const extrap = m449.rows.filter((r) => r.regimeId === "EXTRAPOLATED_OUT_OF_RANGE");

  const rows: M492ProbeRow[] = [];
  for (const c of cal.classes) {
    const sorted = [...c.knots].sort((a, b) => a.surface - b.surface);
    const minS = sorted[0].surface;
    const maxS = sorted[sorted.length - 1].surface;
    const span = Math.max(0.1, maxS - minS);
    const model = models.find((m) => m.classId === c.classId);
    if (!model) throw new Error("M492: missing tail model " + c.classId);
    const offsets = [
      { tag: "LOW_1", s: Math.max(0.01, minS - 0.15 * span) },
      { tag: "LOW_2", s: Math.max(0.005, minS - 0.3 * span) },
      { tag: "HIGH_1", s: maxS + 0.18 * span },
      { tag: "HIGH_2", s: maxS + 0.38 * span },
    ];
    for (const o of offsets) {
      const probeId = "OOD_EXTRAP:" + c.classId + ":" + o.tag;
      const src = extrap.find((r) => r.probeId === probeId);
      const g = m479.rows.find((r) => r.probeId === probeId);
      if (!src || !g) throw new Error("M492: missing source probe " + probeId);
      const lt = round12(predictLogTailEquivalentLinear(cal, model, o.s));
      const guard = round12(predictGuardedEquivalentLinear(cal, c.classId, o.s));
      const region: EnvelopeRegion = o.s < minS ? "BELOW_ENVELOPE" : o.s > maxS ? "ABOVE_ENVELOPE" : "INTERIOR";
      const target = src.targetCostRatio;
      rows.push(
        Object.freeze({
          probeId,
          classId: c.classId,
          offsetTag: o.tag,
          surfaceCoordinate: round12(o.s),
          envelopeRegion: region,
          targetCostRatio: target,
          logTailPredicted: lt,
          unguardedPredicted: src.equivalentLinearPredicted,
          m479GuardPredicted: guard,
          pureLinearPredicted: src.pureLinearPredicted,
          globalNonlinearPredicted: src.globalNonlinearPredicted,
          logTailAbsError: round12(Math.abs(lt - target)),
          unguardedAbsError: round12(Math.abs(src.equivalentLinearPredicted - target)),
          m479GuardAbsError: round12(Math.abs(guard - target)),
          pureLinearAbsError: round12(Math.abs(src.pureLinearPredicted - target)),
          globalNonlinearAbsError: round12(Math.abs(src.globalNonlinearPredicted - target)),
        }),
      );
    }
  }

  const overall = summarize("OVERALL:EXTRAPOLATED_OUT_OF_RANGE", rows);
  const perClass = Object.freeze(EL_CLASS_IDS.map((cid) => summarize("CLASS:" + cid, rows.filter((r) => r.classId === cid))));
  const exteriorRows = rows.filter((r) => r.envelopeRegion !== "INTERIOR");
  const exteriorOnly = summarize("EXTERIOR_ONLY:ABOVE_ENVELOPE", exteriorRows);

  const scopes = [overall, ...perClass];
  const learningEvidence: M492LearningEvidence[] = scopes
    .filter((s) => s.promotion === "NOT_PROMOTED")
    .map((s) =>
      Object.freeze({
        scopeId: s.scopeId,
        status: "NOT_PROMOTED" as const,
        logTailRmse: s.logTailRmse,
        unguardedRmse: s.unguardedRmse,
        m479GuardRmse: s.m479GuardRmse,
        pureLinearRmse: s.pureLinearRmse,
        globalNonlinearRmse: s.globalNonlinearRmse,
        reason: s.promotionReason,
      }),
    );

  const interiorRows = rows.filter((r) => r.envelopeRegion === "INTERIOR");
  const zeroDrift = interiorRows.every((r) => r.logTailPredicted === r.unguardedPredicted);

  const body = {
    contract: M492_CONTRACT,
    milestone: M492_MILESTONE,
    sequence: M492_SEQUENCE,
    pass: M492_PASS,
    sourceAnchors: Object.freeze({
      m449ManifestSha256: m449.m449OodGeneralizationManifestSha256,
      m479ManifestSha256: m479.m479ExtrapolationGuardManifestSha256,
      m491ManifestSha256: m491.m491LogTailManifestSha256,
    }),
    probeCount: rows.length,
    interiorEnvelopeProbeCount: interiorRows.length,
    exteriorEnvelopeProbeCount: exteriorRows.length,
    exactZeroInteriorDrift: zeroDrift,
    overall,
    perClass,
    exteriorOnlyOverall: exteriorOnly,
    promotedScopes: Object.freeze(scopes.filter((s) => s.promotion === "PROMOTED").map((s) => s.scopeId)),
    notPromotedScopes: Object.freeze(scopes.filter((s) => s.promotion === "NOT_PROMOTED").map((s) => s.scopeId)),
    learningEvidence: Object.freeze(learningEvidence),
    rows: Object.freeze(rows),
    disclosures: Object.freeze([
      "Benchmarked on the exact 16 M449 EXTRAPOLATED_OUT_OF_RANGE probes; targets are the M449 synthetic out-of-range references.",
      "The 8 M449 LOW probes (surface 0.005 and 0.01) lie inside the training envelope [0, maxS]; the exact 0.0 interior-drift invariant keeps the Equivalent-Linear value there, which structurally limits overall out-of-range RMSE.",
      "exteriorOnlyOverall is reported as supplementary evidence only and is not a promotion scope.",
      "Every NOT_PROMOTED scope is preserved verbatim in learningEvidence rather than hidden or re-tuned.",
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
    honestyFooter: M492_HONESTY_FOOTER,
    wallClockExcludedFromDigest: true as const,
  };
  return Object.freeze({ ...body, m492BenchmarkManifestSha256: sha256Json(body) });
}

export function verifyM492BenchmarkManifest(candidate: unknown): M492Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m492BenchmarkManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== sha256Json(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = runM492OodExtrapolationBenchmark();
  if (claimed !== live.m492BenchmarkManifestSha256) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  if (isRecord(candidate.overall)) {
    const o = candidate.overall;
    const shouldPromote =
      o.logTailBeatsUnguarded === true && o.logTailBeatsPureLinear === true && o.logTailBeatsGlobalNonlinear === true;
    if ((o.promotion === "PROMOTED") !== shouldPromote) codes.push("REJECTED_PROMOTION_OVERCLAIM");
  }
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true || h.modelMode !== "SIMULATION_ONLY") {
    codes.push("REJECTED_BOUNDARY_DISHONEST");
  }
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

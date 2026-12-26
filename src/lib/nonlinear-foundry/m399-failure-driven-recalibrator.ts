/**
 * M399: Failure-Driven Recursive Foundry Recalibrator.
 *
 * Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine, Pass 3, PR 2 of 5
 * (M388-M407). Purely additive and self-contained against origin/main.
 *
 * Ingests the preserved failed predictions of the M376 nonlinear K(X) model (rank inversion,
 * unresolved rank ties, sign error, residual exceedances, and the M376 aggregate record
 * nonlinearReducesInteriorRmse: false) and runs a recursive recalibration across epochs
 * R_0 -> R_4. Each epoch proposes a candidate refinement, is scored on the 12 held-out interior
 * CPU_LIVE schedules that were never used in calibration, and is promoted only if it strictly
 * lowers interior RMSE versus the incumbent; otherwise it is rolled back (strict rollback on
 * regression).
 *
 *   R_0  incumbent: M376 nonlinear K(X) prediction
 *   R_1  linear drift model (K = 0), the reference the nonlinear model failed to beat
 *   R_2  Black Energy surface model: per-class log-linear interpolation between the CPU_LIVE
 *        baseline (P = 0) and M254 structured (P = 1) endpoint surface measurements, exponent 1
 *        fixed in advance (no interior fitting)
 *   R_3  Black Energy surface with a curvature exponent chosen by leave-one-class-out on the
 *        preserved interior failures
 *   R_4  failure-driven blend of the R_2 surface and the M376 nonlinear prediction (weight 0.5)
 *
 * Black Energy is an endogenous resource model read from CPU_LIVE surface measurements: it uses
 * no external ceiling and requires no physical silicon (noExternalCeilingAssumed: true,
 * physicalSiliconRequired: false). Black Matter is referenced only as a virtual material.
 *
 * Honesty: every number is computed from live CPU_LIVE deterministic model units; predictions
 * remain SIMULATION_ONLY (canOverrideCpuGate: false). Where a candidate does not help it is
 * rolled back and reported. Rank failures caused by schedules that share an identical state
 * vector are reported as unresolved, not claimed as fixed. Nothing is measured on a GPU.
 */
import { createHash } from "node:crypto";
import {
  runM376ResidualVerifier,
  type M376VerifierManifest,
  type VerifiedScheduleRecord,
} from "../nonlinear-compute-dynamics/m376-cpu-live-residual-verifier";

export const M399_CONTRACT = "aethel.nonlinear-foundry.m399-failure-driven-recalibrator/1" as const;
export const M399_MILESTONE = "M399" as const;
export const M399_PR_POSITION = "Pass 3, PR 2 of 5" as const;
export const M399_SEQUENCE = "M388-M407 Multiscale Nonlinear Foundry Dynamics & Virtual Material Engine" as const;
export const M399_NEW_FILES: readonly string[] = Object.freeze([
  "src/lib/nonlinear-foundry/m399-failure-driven-recalibrator.ts",
  "scripts/check-m399-failure-driven-recalibrator.ts",
]);
export const M399_HONESTY_FOOTER =
  'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board"' as const;

export const M399_EXPONENT_GRID: readonly number[] = Object.freeze([0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1]);
export const M399_BLEND_WEIGHT = 0.5 as const;
export const M399_TIE_EPSILON = 1e-9 as const;

export interface FoundryHonestyBoundary {
  readonly substrateStatus: "CPU_LIVE_SOLE_LIVE";
  readonly liveExecutionSubstrate: "CPU_LIVE";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly virtualSiliconStatus: "SIMULATION_ONLY";
  readonly nonlinearDynamicsMode: "SIMULATION_ONLY";
  readonly virtualMaterialModel: true;
  readonly physicalSiliconRequired: false;
  readonly noExternalCeilingAssumed: true;
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly scp4dStatus: "STUB_ONLY";
  readonly physicalChipStatus: "NOT_ESTABLISHED";
  readonly acquisitionGateStatus: "LOCKED_0_OF_5";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly physicalBoardStatus: "needs real board";
  readonly autoMergeAllowed: false;
  readonly autoBillingAllowed: false;
}

export const M399_HONESTY: FoundryHonestyBoundary = Object.freeze({
  substrateStatus: "CPU_LIVE_SOLE_LIVE" as const,
  liveExecutionSubstrate: "CPU_LIVE" as const,
  gpuTpuStatus: "NOT_AVAILABLE" as const,
  virtualSiliconStatus: "SIMULATION_ONLY" as const,
  nonlinearDynamicsMode: "SIMULATION_ONLY" as const,
  virtualMaterialModel: true as const,
  physicalSiliconRequired: false as const,
  noExternalCeilingAssumed: true as const,
  evidenceOnly: true as const,
  canOverrideCpuGate: false as const,
  cpuLiveAlwaysGoverns: true as const,
  scp4dStatus: "STUB_ONLY" as const,
  physicalChipStatus: "NOT_ESTABLISHED" as const,
  acquisitionGateStatus: "LOCKED_0_OF_5" as const,
  customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
  physicalBoardStatus: "needs real board" as const,
  autoMergeAllowed: false as const,
  autoBillingAllowed: false as const,
});

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) return JSON.stringify(String(value));
    if (value === undefined) return "null";
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) return "[" + value.map((v) => canonicalJson(v)).join(",") + "]";
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec)
    .filter((k) => rec[k] !== undefined)
    .sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(rec[k])).join(",") + "}";
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function canonicalSha256(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

export function round12(v: number): number {
  const r = Math.round(v * 1e12) / 1e12;
  return Object.is(r, -0) ? 0 : r;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function rmse(errs: readonly number[]): number {
  if (errs.length === 0) return Number.NaN;
  return Math.sqrt(errs.reduce((s, e) => s + e * e, 0) / errs.length);
}

type Row = VerifiedScheduleRecord;

function endpoints(rows: readonly Row[], classId: string): { baseline: Row; structured: Row } {
  const baseline = rows.find((s) => s.classId === classId && s.role === "BASELINE");
  const structured = rows.find((s) => s.classId === classId && s.role === "M254_STRUCTURED");
  if (baseline === undefined || structured === undefined) throw new Error("M399: endpoints missing for " + classId);
  return { baseline, structured };
}

/** Black Energy surface: log-linear interpolation of CPU_LIVE endpoint surface measurements. */
export function blackEnergySurface(rows: readonly Row[], s: Row, exponent: number): number {
  const { baseline, structured } = endpoints(rows, s.classId);
  const p = Math.min(1, Math.max(0, s.state[4]));
  const lb = Math.log(baseline.liveCostRatio);
  const ls = Math.log(structured.liveCostRatio);
  return Math.exp(lb + (ls - lb) * Math.pow(p, exponent));
}

// ---------------------------------------------------------------------------
// Preserved failures ingested (same detection rules as the M398 ledger, recomputed locally)
// ---------------------------------------------------------------------------

export interface IngestedFailures {
  readonly rankInversionCount: number;
  readonly rankTieUnresolvedCount: number;
  readonly signErrorCount: number;
  readonly residualExceedanceCount: number;
  readonly residualBound: number;
  readonly interiorLinearRmse: number;
  readonly interiorNonlinearRmse: number;
  readonly nonlinearReducesInteriorRmse: boolean;
  readonly failedInteriorScheduleIds: readonly string[];
  readonly ingestedFailureSetSha256: string;
}

export function ingestFailures(m376: M376VerifierManifest): IngestedFailures {
  const bound = m376.oracle.maxAbsNonlinearEndpointResidual;
  let inv = 0;
  let ties = 0;
  let sign = 0;
  let exceed = 0;
  const failedInterior = new Set<string>();
  const ids: string[] = [];
  for (const classId of [...new Set(m376.schedules.map((s) => s.classId))]) {
    const rows = m376.schedules.filter((s) => s.classId === classId);
    const base = rows.find((s) => s.role === "BASELINE");
    if (base === undefined) throw new Error("M399: baseline missing");
    for (let i = 0; i < rows.length; i++) {
      for (let j = i + 1; j < rows.length; j++) {
        const a = rows[i];
        const b = rows[j];
        const dm = a.liveCostRatio - b.liveCostRatio;
        if (Math.abs(dm) <= M399_TIE_EPSILON) continue;
        const dp = a.nonlinearPrediction - b.nonlinearPrediction;
        if (Math.abs(dp) <= M399_TIE_EPSILON) {
          ties++;
          ids.push("TIE:" + classId + ":" + a.scheduleId + "|" + b.scheduleId);
        } else if (Math.sign(dm) !== Math.sign(dp)) {
          inv++;
          ids.push("INV:" + classId + ":" + a.scheduleId + "|" + b.scheduleId);
        }
      }
    }
    for (const s of rows) {
      if (s.scheduleId !== base.scheduleId) {
        const dm = s.liveCostRatio - base.liveCostRatio;
        const dp = s.nonlinearPrediction - base.nonlinearPrediction;
        if (Math.abs(dm) > 1e-6 && Math.abs(dp) > 1e-6 && Math.sign(dm) !== Math.sign(dp)) {
          sign++;
          ids.push("SIGN:" + classId + ":" + s.scheduleId);
          if (!s.usedInCalibration) failedInterior.add(classId + "/" + s.scheduleId);
        }
      }
      if (Math.abs(s.nonlinearResidual) > bound) {
        exceed++;
        ids.push("EXCEED:" + classId + ":" + s.scheduleId);
        if (!s.usedInCalibration) failedInterior.add(classId + "/" + s.scheduleId);
      }
    }
  }
  return {
    rankInversionCount: inv,
    rankTieUnresolvedCount: ties,
    signErrorCount: sign,
    residualExceedanceCount: exceed,
    residualBound: round12(bound),
    interiorLinearRmse: m376.oracle.interiorLinearRmse,
    interiorNonlinearRmse: m376.oracle.interiorNonlinearRmse,
    nonlinearReducesInteriorRmse: m376.oracle.nonlinearReducesInteriorRmse,
    failedInteriorScheduleIds: [...failedInterior].sort(),
    ingestedFailureSetSha256: canonicalSha256(ids),
  };
}

// ---------------------------------------------------------------------------
// Epochs
// ---------------------------------------------------------------------------

export type EpochId = "R_0" | "R_1" | "R_2" | "R_3" | "R_4";
export type EpochDecision = "BASELINE_INCUMBENT" | "PROMOTED_VERIFIED_INTERIOR_GAIN" | "ROLLED_BACK_REGRESSION";
export type CandidateModel =
  | "M376_NONLINEAR_K_OF_X"
  | "LINEAR_DRIFT"
  | "BLACK_ENERGY_SURFACE_LOG_LINEAR"
  | "BLACK_ENERGY_SURFACE_LOCO_EXPONENT"
  | "FAILURE_DRIVEN_BLEND_SURFACE_NONLINEAR";

export interface EpochRecord {
  readonly epochId: EpochId;
  readonly candidateModel: CandidateModel;
  readonly description: string;
  readonly candidateInteriorRmse: number;
  readonly incumbentInteriorRmseBefore: number;
  readonly incumbentModelAfter: CandidateModel;
  readonly incumbentInteriorRmseAfter: number;
  readonly decision: EpochDecision;
  readonly parameters: Readonly<Record<string, number | string | boolean | null>>;
  readonly beatsLinearInteriorRmse: boolean;
  readonly epochSha256: string;
}

export interface SchedulePrediction {
  readonly classId: string;
  readonly scheduleId: string;
  readonly interior: boolean;
  readonly measuredCostRatio: number;
  readonly m376NonlinearPrediction: number;
  readonly linearPrediction: number;
  readonly recalibratedPrediction: number;
  readonly recalibratedResidual: number;
}

export interface RankAudit {
  readonly model: CandidateModel;
  readonly strictInversions: number;
  readonly unresolvedTies: number;
  readonly unresolvedTiesWithIdenticalState: number;
  readonly signErrors: number;
}

function rankAudit(rows: readonly Row[], model: CandidateModel, predict: (s: Row) => number): RankAudit {
  let strict = 0;
  let ties = 0;
  let identical = 0;
  let sign = 0;
  for (const classId of [...new Set(rows.map((s) => s.classId))]) {
    const cls = rows.filter((s) => s.classId === classId);
    const base = cls.find((s) => s.role === "BASELINE");
    if (base === undefined) throw new Error("M399: baseline missing");
    for (let i = 0; i < cls.length; i++) {
      for (let j = i + 1; j < cls.length; j++) {
        const a = cls[i];
        const b = cls[j];
        const dm = a.liveCostRatio - b.liveCostRatio;
        if (Math.abs(dm) <= M399_TIE_EPSILON) continue;
        const dp = predict(a) - predict(b);
        if (Math.abs(dp) <= M399_TIE_EPSILON) {
          ties++;
          if (canonicalJson(a.state) === canonicalJson(b.state)) identical++;
        } else if (Math.sign(dm) !== Math.sign(dp)) strict++;
      }
    }
    for (const s of cls) {
      if (s.scheduleId === base.scheduleId) continue;
      const dm = s.liveCostRatio - base.liveCostRatio;
      const dp = predict(s) - predict(base);
      if (Math.abs(dm) > 1e-6 && Math.abs(dp) > 1e-6 && Math.sign(dm) !== Math.sign(dp)) sign++;
    }
  }
  return { model, strictInversions: strict, unresolvedTies: ties, unresolvedTiesWithIdenticalState: identical, signErrors: sign };
}

export interface RecalibrationTrace {
  readonly epochs: readonly EpochRecord[];
  readonly promotionCount: number;
  readonly rollbackCount: number;
  readonly finalModel: CandidateModel;
  readonly finalInteriorRmse: number;
  readonly linearInteriorRmse: number;
  readonly m376NonlinearInteriorRmse: number;
  readonly recalibratedBeatsLinearInteriorRmse: boolean;
  readonly recalibratedBeatsM376NonlinearInteriorRmse: boolean;
  readonly interiorRmseReductionVsLinear: number;
  readonly locoExponentChoices: readonly { readonly heldOutClassId: string; readonly exponent: number }[];
  readonly predictions: readonly SchedulePrediction[];
  readonly rankAudits: readonly RankAudit[];
  readonly ingestedFailures: IngestedFailures;
  readonly traceSha256: string;
}

export function runFailureDrivenRecalibration(): RecalibrationTrace {
  const m376 = runM376ResidualVerifier();
  const rows = m376.schedules;
  const interior = rows.filter((s) => !s.usedInCalibration);
  const ingested = ingestFailures(m376);

  const loco: { heldOutClassId: string; exponent: number }[] = [];
  const locoPred = new Map<string, number>();
  for (const held of [...new Set(rows.map((s) => s.classId))]) {
    let best = M399_EXPONENT_GRID[0];
    let bestErr = Number.POSITIVE_INFINITY;
    for (const g of M399_EXPONENT_GRID) {
      const e = rmse(interior.filter((s) => s.classId !== held).map((s) => s.liveCostRatio - blackEnergySurface(rows, s, g)));
      if (e < bestErr - 1e-15) {
        bestErr = e;
        best = g;
      }
    }
    loco.push({ heldOutClassId: held, exponent: best });
    for (const s of rows.filter((x) => x.classId === held)) locoPred.set(s.classId + "/" + s.scheduleId, blackEnergySurface(rows, s, best));
  }

  const predictors: Record<CandidateModel, (s: Row) => number> = {
    M376_NONLINEAR_K_OF_X: (s) => s.nonlinearPrediction,
    LINEAR_DRIFT: (s) => s.linearPrediction,
    BLACK_ENERGY_SURFACE_LOG_LINEAR: (s) => blackEnergySurface(rows, s, 1),
    BLACK_ENERGY_SURFACE_LOCO_EXPONENT: (s) => locoPred.get(s.classId + "/" + s.scheduleId) ?? Number.NaN,
    FAILURE_DRIVEN_BLEND_SURFACE_NONLINEAR: (s) =>
      M399_BLEND_WEIGHT * s.nonlinearPrediction + (1 - M399_BLEND_WEIGHT) * blackEnergySurface(rows, s, 1),
  };
  const interiorRmseOf = (m: CandidateModel): number => round12(rmse(interior.map((s) => s.liveCostRatio - predictors[m](s))));
  const linearInterior = interiorRmseOf("LINEAR_DRIFT");

  const plan: { epochId: EpochId; model: CandidateModel; description: string; parameters: Record<string, number | string | boolean | null> }[] = [
    { epochId: "R_0", model: "M376_NONLINEAR_K_OF_X", description: "Incumbent M376 nonlinear K(X) prediction calibrated on M254 endpoints", parameters: { couplingTermCount: m376.models.couplingCoefficients.length } },
    { epochId: "R_1", model: "LINEAR_DRIFT", description: "Linear drift model without K(X); the reference the nonlinear model did not beat on interior schedules", parameters: { couplingEnabled: false } },
    { epochId: "R_2", model: "BLACK_ENERGY_SURFACE_LOG_LINEAR", description: "Black Energy surface: per-class log-linear interpolation of CPU_LIVE endpoint surface measurements", parameters: { exponent: 1, fittedOnInterior: false, noExternalCeilingAssumed: true } },
    { epochId: "R_3", model: "BLACK_ENERGY_SURFACE_LOCO_EXPONENT", description: "Black Energy surface with curvature exponent selected by leave-one-class-out over preserved interior failures", parameters: { exponentGridSha256: canonicalSha256(M399_EXPONENT_GRID), selection: "LEAVE_ONE_CLASS_OUT" } },
    { epochId: "R_4", model: "FAILURE_DRIVEN_BLEND_SURFACE_NONLINEAR", description: "Blend of the Black Energy surface and the M376 nonlinear prediction", parameters: { nonlinearWeight: M399_BLEND_WEIGHT } },
  ];

  const epochs: EpochRecord[] = [];
  let incumbent: CandidateModel = "M376_NONLINEAR_K_OF_X";
  let incumbentRmse = interiorRmseOf(incumbent);
  for (const p of plan) {
    const cand = interiorRmseOf(p.model);
    const before = incumbentRmse;
    let decision: EpochDecision;
    if (p.epochId === "R_0") decision = "BASELINE_INCUMBENT";
    else if (cand < incumbentRmse) {
      decision = "PROMOTED_VERIFIED_INTERIOR_GAIN";
      incumbent = p.model;
      incumbentRmse = cand;
    } else decision = "ROLLED_BACK_REGRESSION";
    const body = {
      epochId: p.epochId,
      candidateModel: p.model,
      description: p.description,
      candidateInteriorRmse: cand,
      incumbentInteriorRmseBefore: before,
      incumbentModelAfter: incumbent,
      incumbentInteriorRmseAfter: incumbentRmse,
      decision,
      parameters: p.parameters,
      beatsLinearInteriorRmse: cand < linearInterior,
    };
    epochs.push({ ...body, epochSha256: sha256Hex("m399-epoch:" + canonicalJson(body)) });
  }

  const finalRmse = incumbentRmse;
  const predictions: SchedulePrediction[] = rows.map((s) => ({
    classId: s.classId,
    scheduleId: s.scheduleId,
    interior: !s.usedInCalibration,
    measuredCostRatio: s.liveCostRatio,
    m376NonlinearPrediction: s.nonlinearPrediction,
    linearPrediction: s.linearPrediction,
    recalibratedPrediction: round12(predictors[incumbent](s)),
    recalibratedResidual: round12(s.liveCostRatio - predictors[incumbent](s)),
  }));
  const rankAudits: RankAudit[] = [
    rankAudit(rows, "M376_NONLINEAR_K_OF_X", predictors.M376_NONLINEAR_K_OF_X),
    rankAudit(rows, "LINEAR_DRIFT", predictors.LINEAR_DRIFT),
    rankAudit(rows, incumbent, predictors[incumbent]),
  ];
  const body = {
    epochs,
    promotionCount: epochs.filter((e) => e.decision === "PROMOTED_VERIFIED_INTERIOR_GAIN").length,
    rollbackCount: epochs.filter((e) => e.decision === "ROLLED_BACK_REGRESSION").length,
    finalModel: incumbent,
    finalInteriorRmse: finalRmse,
    linearInteriorRmse: linearInterior,
    m376NonlinearInteriorRmse: interiorRmseOf("M376_NONLINEAR_K_OF_X"),
    recalibratedBeatsLinearInteriorRmse: finalRmse < linearInterior,
    recalibratedBeatsM376NonlinearInteriorRmse: finalRmse < interiorRmseOf("M376_NONLINEAR_K_OF_X"),
    interiorRmseReductionVsLinear: round12(linearInterior - finalRmse),
    locoExponentChoices: loco,
    predictions,
    rankAudits,
    ingestedFailures: ingested,
  };
  return { ...body, traceSha256: canonicalSha256(body) };
}

// ---------------------------------------------------------------------------
// Manifest
// ---------------------------------------------------------------------------

export interface M399Manifest {
  readonly contract: typeof M399_CONTRACT;
  readonly milestone: typeof M399_MILESTONE;
  readonly prPosition: typeof M399_PR_POSITION;
  readonly sequence: typeof M399_SEQUENCE;
  readonly newFiles: readonly string[];
  readonly predictionMode: "SIMULATION_ONLY";
  readonly measurementSubstrate: "CPU_LIVE";
  readonly trace: RecalibrationTrace;
  readonly blackEnergyModel: {
    readonly kind: "ENDOGENOUS_SURFACE_MEASUREMENT_RESOURCE_MODEL";
    readonly surfaceSource: "CPU_LIVE_M254_ENDPOINT_COST_RATIOS";
    readonly noExternalCeilingAssumed: true;
    readonly physicalSiliconRequired: false;
    readonly blackMatterReference: "VIRTUAL_MATERIAL_NOT_PHYSICAL";
  };
  readonly rollbackPolicy: {
    readonly strictRollbackOnRegression: true;
    readonly promotionRequiresStrictInteriorRmseReduction: true;
    readonly evaluationSet: "HELD_OUT_INTERIOR_CPU_LIVE_SCHEDULES";
  };
  readonly disclosure: string;
  readonly wallClockExcludedFromDigest: true;
  readonly honesty: FoundryHonestyBoundary;
  readonly honestyFooter: typeof M399_HONESTY_FOOTER;
  readonly m399FailureDrivenRecalibratorManifestSha256: string;
}

export function buildM399FailureDrivenRecalibratorManifestUncached(): M399Manifest {
  const trace = runFailureDrivenRecalibration();
  const finalRank = trace.rankAudits[2];
  const disclosure =
    "Held-out interior RMSE: M376 nonlinear " + trace.m376NonlinearInteriorRmse.toFixed(4) +
    ", linear " + trace.linearInteriorRmse.toFixed(4) +
    ", recalibrated (" + trace.finalModel + ") " + trace.finalInteriorRmse.toFixed(4) +
    ". Recalibrated beats linear on interior RMSE: " + String(trace.recalibratedBeatsLinearInteriorRmse) +
    ". Remaining rank issues for the recalibrated model: " + String(finalRank.strictInversions) + " strict inversions, " +
    String(finalRank.unresolvedTies) + " unresolved ties (" + String(finalRank.unresolvedTiesWithIdenticalState) +
    " between schedules sharing an identical state vector), " + String(finalRank.signErrors) +
    " sign errors. SIMULATION_ONLY prediction evidence over CPU_LIVE measurements; no GPU measurement.";
  const body = {
    contract: M399_CONTRACT,
    milestone: M399_MILESTONE,
    prPosition: M399_PR_POSITION,
    sequence: M399_SEQUENCE,
    newFiles: M399_NEW_FILES,
    predictionMode: "SIMULATION_ONLY" as const,
    measurementSubstrate: "CPU_LIVE" as const,
    trace,
    blackEnergyModel: {
      kind: "ENDOGENOUS_SURFACE_MEASUREMENT_RESOURCE_MODEL" as const,
      surfaceSource: "CPU_LIVE_M254_ENDPOINT_COST_RATIOS" as const,
      noExternalCeilingAssumed: true as const,
      physicalSiliconRequired: false as const,
      blackMatterReference: "VIRTUAL_MATERIAL_NOT_PHYSICAL" as const,
    },
    rollbackPolicy: {
      strictRollbackOnRegression: true as const,
      promotionRequiresStrictInteriorRmseReduction: true as const,
      evaluationSet: "HELD_OUT_INTERIOR_CPU_LIVE_SCHEDULES" as const,
    },
    disclosure,
    wallClockExcludedFromDigest: true as const,
    honesty: M399_HONESTY,
    honestyFooter: M399_HONESTY_FOOTER,
  };
  return { ...body, m399FailureDrivenRecalibratorManifestSha256: canonicalSha256(body) };
}

let cached: M399Manifest | null = null;
export function buildM399FailureDrivenRecalibratorManifest(): M399Manifest {
  if (cached === null) cached = buildM399FailureDrivenRecalibratorManifestUncached();
  return cached;
}

export interface M399Verification {
  readonly accepted: boolean;
  readonly rejectionCodes: readonly string[];
}

export function verifyM399Manifest(candidate: unknown): M399Verification {
  if (!isRecord(candidate)) return { accepted: false, rejectionCodes: ["REJECTED_MALFORMED_MANIFEST"] };
  const codes: string[] = [];
  const { m399FailureDrivenRecalibratorManifestSha256: claimed, ...rest } = candidate;
  if (typeof claimed !== "string" || claimed !== canonicalSha256(rest)) codes.push("REJECTED_MANIFEST_SEAL_MISMATCH");
  const live = buildM399FailureDrivenRecalibratorManifest();
  const { m399FailureDrivenRecalibratorManifestSha256: liveSeal, ...liveBody } = live;
  void liveSeal;
  if (canonicalJson(rest) !== canonicalJson(liveBody)) codes.push("REJECTED_LIVE_RECOMPUTATION_MISMATCH");
  const h = isRecord(candidate.honesty) ? candidate.honesty : {};
  if (h.canOverrideCpuGate !== false || h.evidenceOnly !== true || h.noExternalCeilingAssumed !== true) codes.push("REJECTED_BOUNDARY_DISHONEST");
  return { accepted: codes.length === 0, rejectionCodes: codes };
}

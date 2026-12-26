/**
 * M408 - Regime-Aware Memory-Hierarchy Cache-Working-Set Knee Calibrator
 * (Pass 1, PR 1 of 5, M408-M427 Virtual GPU Metrics Trajectory, Internal Gap
 * Closure & Agent-Ready Asset Moat).
 *
 * Directly targets the honest M393 non-win on memory-hierarchy alone: on the
 * strictly held-out memory-hierarchy interior probes the joint M393 nonlinear +
 * black-energy model reached RMSE 0.0728 while the joint training-split linear
 * model reached 0.0345.
 *
 * M408 re-executes the real CPU_LIVE M393 probe suite (same deterministic
 * inputs, kernels and deterministic model-unit formulas as M254 / M393) and
 * restricts attention to the memory-hierarchy class:
 *
 *   ENDPOINT  strided-4099 baseline (f = 0) and blocked-4096 structured (f = 1)
 *   TRAIN     mixed blocked-prefix fractions f in {0.25, 0.5, 0.75}
 *   HELD_OUT  mixed blocked-prefix fractions f in {0.125, 0.375, 0.625, 0.875}
 *
 * Regime-aware basis (declared before fitting):
 *   phi(f) = [1, f, relu(f - 0.25), relu(f - 0.5), relu(f - 0.75), E_s(f)]
 * where the hinge terms are cache-working-set knee candidates located at the
 * training interior controls and E_s(f) = f / (1 + f) is the bounded
 * black-energy surface measurement (virtual material, endogenous resource, no
 * external ceiling). The ridge lambda is selected by leave-one-out
 * cross-validation on the 5 memory-hierarchy training rows only.
 *
 * Regime selection uses TRAINING rows only: the regime-aware candidate is the
 * memory-only linear basis when its leave-one-out RMSE is lower than or equal
 * to the knee basis leave-one-out RMSE (LINEAR_REGIME), otherwise the knee +
 * black-energy basis (KNEE_REGIME). The held-out split is never used for
 * fitting, lambda selection or regime selection.
 *
 * Comparators on the same held-out memory-hierarchy probes:
 *   M393_L1  joint training-split linear (M393 published per-class RMSE)
 *   M393_N1  joint nonlinear + black energy (M393 published per-class RMSE)
 *   MEM_LIN  memory-only linear on f (regime-restricted linear)
 *   MEM_KNEE memory-only knee + black-energy basis
 *   REGIME   regime-aware selection between MEM_LIN and MEM_KNEE by training LOO (candidate)
 *
 * Every RMSE is reported exactly as measured, whether or not the candidate
 * beats linear. Every probe output is verified against the class baseline by
 * SHA-256. Host wall-clock timings are excluded telemetry outside every digest.
 *
 * Honesty: CPU_LIVE is the sole live substrate; predictions are
 * SIMULATION_ONLY and canOverrideCpuGate is false. Nothing is measured on a GPU.
 */

import {
  HONESTY_FOOTER,
  blackEnergySurface,
  dot,
  ridgeFit,
  rmse,
  round12,
  runM393InteriorEstimator,
  sha256Json,
  type ProbeRecord,
} from "../nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";

export const M408_CONTRACT = "aethel.virtual-gpu-trajectory.memory-hierarchy-regime-calibrator/1" as const;
export const M408_MILESTONE = "M408" as const;
export const M408_SCHEMA_VERSION = "m408-memory-hierarchy-regime-calibrator-v1" as const;
export const M408_SEQUENCE = "M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat" as const;
export const M408_PASS = "PASS_1_INTERNAL_GAP_CLOSURE_CPU_LIVE" as const;
export const M408_HONESTY_FOOTER = HONESTY_FOOTER;
export const KNEE_KNOTS: readonly number[] = Object.freeze([0.25, 0.5, 0.75]);
export const LOO_LAMBDA_GRID: readonly number[] = Object.freeze([1e-9, 1e-8, 1e-7, 1e-6, 1e-5, 1e-4, 1e-3, 1e-2]);
const MEMORY_CLASS = "memory-hierarchy" as const;

export class M408ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "M408ValidationError";
  }
}

export { sha256Json, round12 };

export function relu(x: number): number {
  return x > 0 ? x : 0;
}

export function kneeFeatures(f: number): number[] {
  return [1, f, ...KNEE_KNOTS.map((k) => relu(f - k)), blackEnergySurface(f)];
}

export function memoryLinearFeatures(f: number): number[] {
  return [1, f];
}

export interface LooSelection {
  readonly lambda: number;
  readonly looRmse: number;
  readonly grid: readonly Readonly<{ lambda: number; looRmse: number }>[];
  readonly coefficients: readonly number[];
}

export function leaveOneOutRidge(rows: readonly ProbeRecord[], features: (f: number) => number[]): LooSelection {
  if (rows.length < 3) throw new M408ValidationError("too few training rows for leave-one-out");
  const grid: { lambda: number; looRmse: number }[] = [];
  let best = LOO_LAMBDA_GRID[0];
  let bestErr = Number.POSITIVE_INFINITY;
  for (const lambda of LOO_LAMBDA_GRID) {
    const errs: number[] = [];
    for (let k = 0; k < rows.length; k++) {
      const tr = rows.filter((_, i) => i !== k);
      const c = ridgeFit(tr.map((r) => features(r.control)), tr.map((r) => r.liveCostRatio), lambda, true);
      errs.push(rows[k].liveCostRatio - dot(c, features(rows[k].control)));
    }
    const e = rmse(errs);
    grid.push({ lambda, looRmse: round12(e) });
    if (e < bestErr - 1e-15) {
      bestErr = e;
      best = lambda;
    }
  }
  const coefficients = ridgeFit(rows.map((r) => features(r.control)), rows.map((r) => r.liveCostRatio), best, true);
  return { lambda: best, looRmse: bestErr, grid, coefficients };
}

export type M408ModelId = "M393_L1_JOINT_LINEAR" | "M393_N1_JOINT_NONLINEAR_BLACK_ENERGY" | "MEM_LIN_MEMORY_ONLY_LINEAR" | "MEM_KNEE_KNEE_BLACK_ENERGY" | "REGIME_AWARE_SELECTED";
export const M408_MODEL_IDS: readonly M408ModelId[] = Object.freeze([
  "M393_L1_JOINT_LINEAR",
  "M393_N1_JOINT_NONLINEAR_BLACK_ENERGY",
  "MEM_LIN_MEMORY_ONLY_LINEAR",
  "MEM_KNEE_KNEE_BLACK_ENERGY",
  "REGIME_AWARE_SELECTED",
] as const);

export interface M408ProbeRow {
  readonly probeId: string;
  readonly split: ProbeRecord["split"];
  readonly role: ProbeRecord["role"];
  readonly substrate: "CPU_LIVE";
  readonly blockedPrefixFraction: number;
  readonly liveCostRatio: number;
  readonly outputSha256: string;
  readonly baselineOutputSha256: string;
  readonly exactnessVerified: boolean;
  readonly m254AnchorMatched: boolean | null;
  readonly m393RecordSha256: string;
  readonly predictions: Readonly<Record<M408ModelId, number>>;
  readonly recordSha256: string;
}

export interface M408ModelSummary {
  readonly modelId: M408ModelId;
  readonly scope: "JOINT_ALL_CLASSES_M393" | "MEMORY_HIERARCHY_ONLY";
  readonly trainingRowCount: number;
  readonly ridgeLambda: number | null;
  readonly looRmse: number | null;
  readonly coefficients: readonly number[] | null;
  readonly coefficientsSha256: string | null;
  readonly trainingRmse: number;
  readonly heldOutRmse: number;
}

export interface M408Manifest {
  readonly schemaVersion: typeof M408_SCHEMA_VERSION;
  readonly contract: typeof M408_CONTRACT;
  readonly milestone: typeof M408_MILESTONE;
  readonly sequence: typeof M408_SEQUENCE;
  readonly pass: typeof M408_PASS;
  readonly substrate: "CPU_LIVE";
  readonly predictionMode: "SIMULATION_ONLY";
  readonly targetClass: typeof MEMORY_CLASS;
  readonly sources: Readonly<{
    m393EstimatorManifestSha256: string;
    m393MemoryHeldOutLinearRmse: number;
    m393MemoryHeldOutNonlinearRmse: number;
    m393MemoryNonlinearBeatLinear: boolean;
  }>;
  readonly splitRule: string;
  readonly kneeBasis: Readonly<{
    features: "[1, f, relu(f-0.25), relu(f-0.5), relu(f-0.75), E_s(f)]";
    kneeKnots: readonly number[];
    blackEnergySurface: "E_s(f) = f / (1 + f)";
    lambdaSelection: "LEAVE_ONE_OUT_ON_MEMORY_TRAINING_ROWS_ONLY";
    lambdaGrid: readonly number[];
  }>;
  readonly trainingRowCount: number;
  readonly heldOutRowCount: number;
  readonly rows: readonly M408ProbeRow[];
  readonly models: readonly M408ModelSummary[];
  readonly regime: Readonly<{
    selectedFrom: "TRAINING_ROWS_ONLY_LEAVE_ONE_OUT";
    linearLooRmse: number;
    kneeLooRmse: number;
    kneeAndSurfaceCoefficients: readonly number[];
    selectedModelId: "MEM_LIN_MEMORY_ONLY_LINEAR" | "MEM_KNEE_KNEE_BLACK_ENERGY";
    classification: "LINEAR_REGIME" | "KNEE_REGIME";
  }>;
  readonly heldOut: Readonly<{
    heldOutUsedInFitting: false;
    heldOutUsedInLambdaSelection: false;
    heldOutUsedInRegimeClassification: false;
    m393JointLinearRmse: number;
    m393JointNonlinearRmse: number;
    memoryOnlyLinearRmse: number;
    kneeBasisRmse: number;
    regimeAwareSelectedRmse: number;
    candidateBeatsM393JointLinear: boolean;
    candidateBeatsM393JointNonlinear: boolean;
    candidateBeatsMemoryOnlyLinear: boolean;
    relativeReductionVsM393JointLinear: number;
    verdict:
      | "REGIME_AWARE_BEATS_M393_LINEAR_ON_HELD_OUT_MEMORY"
      | "REGIME_AWARE_DOES_NOT_BEAT_M393_LINEAR_ON_HELD_OUT_MEMORY";
    memoryGapClosedVsM393Linear: boolean;
  }>;
  readonly allExactnessVerified: boolean;
  readonly allM254AnchorsMatched: boolean;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: readonly Readonly<{ probeId: string; includedInDigest: false; executionMs: number }>[];
  readonly blackEnergyModel: Readonly<{
    virtualMaterialModel: true;
    endogenousResource: true;
    noExternalCeilingAssumed: true;
    physicalSiliconRequired: false;
  }>;
  readonly virtualSiliconEvidence: Readonly<{ mode: "SIMULATION_ONLY"; evidenceOnly: true; canOverrideCpuGate: false }>;
  readonly commercialPosture: Readonly<{ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN"; claimedAchievedSavings: false; acquisitionGate: "LOCKED (0 of 5)" }>;
  readonly hardwarePosture: Readonly<{
    gpuAvailability: "NOT_AVAILABLE";
    hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
    fabricatedHardwareNumbers: false;
    claimedParityOrSpeedupOverBlackwell: false;
  }>;
  readonly honestyFooter: string;
  readonly m408RegimeCalibratorManifestSha256: string;
}

export const M408_SPLIT_RULE =
  "Memory-hierarchy rows of the live M393 suite: strided baseline and blocked structured endpoints plus mixed blocked-prefix fractions 0.25, 0.5, 0.75 are training rows; mixed fractions 0.125, 0.375, 0.625, 0.875 are strictly held-out interior rows never used for fitting, lambda selection or regime classification." as const;

export function runM408MemoryHierarchyRegimeCalibrator(): M408Manifest {
  const m393 = runM393InteriorEstimator();
  const mem = m393.probes.filter((p) => p.classId === MEMORY_CLASS);
  if (mem.length === 0) throw new M408ValidationError("no memory-hierarchy probes");
  const train = mem.filter((p) => p.split !== "HELD_OUT");
  const held = mem.filter((p) => p.split === "HELD_OUT");
  if (held.some((p) => p.role !== "INTERIOR_PROBE")) throw new M408ValidationError("held-out row is not an interior probe");

  const knee = leaveOneOutRidge(train, kneeFeatures);
  const linFirst = leaveOneOutRidge(train, memoryLinearFeatures);
  const selectLinear = linFirst.looRmse <= knee.looRmse;
  const lin = linFirst;
  const l1 = m393.models.find((m) => m.modelId === "L1_TRAIN_SPLIT_LINEAR");
  const n1 = m393.models.find((m) => m.modelId === "N1_INTERIOR_NONLINEAR_BLACK_ENERGY");
  if (l1 === undefined || n1 === undefined) throw new M408ValidationError("M393 model summaries missing");

  const predictKnee = (f: number): number => dot(knee.coefficients, kneeFeatures(f));
  const predictLin = (f: number): number => dot(lin.coefficients, memoryLinearFeatures(f));

  const rows: M408ProbeRow[] = mem.map((p) => {
    const body = {
      probeId: p.probeId,
      split: p.split,
      role: p.role,
      substrate: "CPU_LIVE" as const,
      blockedPrefixFraction: p.control,
      liveCostRatio: p.liveCostRatio,
      outputSha256: p.outputSha256,
      baselineOutputSha256: p.baselineOutputSha256,
      exactnessVerified: p.exactnessVerified,
      m254AnchorMatched: p.m254AnchorMatched,
      m393RecordSha256: p.recordSha256,
      predictions: Object.freeze({
        M393_L1_JOINT_LINEAR: p.predictions.L1_TRAIN_SPLIT_LINEAR,
        M393_N1_JOINT_NONLINEAR_BLACK_ENERGY: p.predictions.N1_INTERIOR_NONLINEAR_BLACK_ENERGY,
        MEM_LIN_MEMORY_ONLY_LINEAR: round12(predictLin(p.control)),
        MEM_KNEE_KNEE_BLACK_ENERGY: round12(predictKnee(p.control)),
        REGIME_AWARE_SELECTED: round12(selectLinear ? predictLin(p.control) : predictKnee(p.control)),
      }),
    };
    return Object.freeze({ ...body, recordSha256: sha256Json(body) });
  });

  const heldRows = rows.filter((r) => r.split === "HELD_OUT");
  const trainRows = rows.filter((r) => r.split !== "HELD_OUT");
  const heldRmse = (id: M408ModelId): number => round12(rmse(heldRows.map((r) => r.liveCostRatio - r.predictions[id])));
  const trainRmse = (id: M408ModelId): number => round12(rmse(trainRows.map((r) => r.liveCostRatio - r.predictions[id])));

  const kneeCoef = knee.coefficients.map(round12);
  const linCoef = lin.coefficients.map(round12);
  const summaries: M408ModelSummary[] = [
    { modelId: "M393_L1_JOINT_LINEAR", scope: "JOINT_ALL_CLASSES_M393", trainingRowCount: l1.trainingRowCount, ridgeLambda: l1.ridgeLambda, looRmse: null, coefficients: null, coefficientsSha256: null, trainingRmse: trainRmse("M393_L1_JOINT_LINEAR"), heldOutRmse: heldRmse("M393_L1_JOINT_LINEAR") },
    { modelId: "M393_N1_JOINT_NONLINEAR_BLACK_ENERGY", scope: "JOINT_ALL_CLASSES_M393", trainingRowCount: n1.trainingRowCount, ridgeLambda: n1.ridgeLambda, looRmse: null, coefficients: null, coefficientsSha256: null, trainingRmse: trainRmse("M393_N1_JOINT_NONLINEAR_BLACK_ENERGY"), heldOutRmse: heldRmse("M393_N1_JOINT_NONLINEAR_BLACK_ENERGY") },
    { modelId: "MEM_LIN_MEMORY_ONLY_LINEAR", scope: "MEMORY_HIERARCHY_ONLY", trainingRowCount: train.length, ridgeLambda: lin.lambda, looRmse: round12(lin.looRmse), coefficients: Object.freeze(linCoef), coefficientsSha256: sha256Json(linCoef), trainingRmse: trainRmse("MEM_LIN_MEMORY_ONLY_LINEAR"), heldOutRmse: heldRmse("MEM_LIN_MEMORY_ONLY_LINEAR") },
    { modelId: "MEM_KNEE_KNEE_BLACK_ENERGY", scope: "MEMORY_HIERARCHY_ONLY", trainingRowCount: train.length, ridgeLambda: knee.lambda, looRmse: round12(knee.looRmse), coefficients: Object.freeze(kneeCoef), coefficientsSha256: sha256Json(kneeCoef), trainingRmse: trainRmse("MEM_KNEE_KNEE_BLACK_ENERGY"), heldOutRmse: heldRmse("MEM_KNEE_KNEE_BLACK_ENERGY") },
    selectLinear
      ? { modelId: "REGIME_AWARE_SELECTED", scope: "MEMORY_HIERARCHY_ONLY", trainingRowCount: train.length, ridgeLambda: lin.lambda, looRmse: round12(lin.looRmse), coefficients: Object.freeze(linCoef), coefficientsSha256: sha256Json(linCoef), trainingRmse: trainRmse("REGIME_AWARE_SELECTED"), heldOutRmse: heldRmse("REGIME_AWARE_SELECTED") }
      : { modelId: "REGIME_AWARE_SELECTED", scope: "MEMORY_HIERARCHY_ONLY", trainingRowCount: train.length, ridgeLambda: knee.lambda, looRmse: round12(knee.looRmse), coefficients: Object.freeze(kneeCoef), coefficientsSha256: sha256Json(kneeCoef), trainingRmse: trainRmse("REGIME_AWARE_SELECTED"), heldOutRmse: heldRmse("REGIME_AWARE_SELECTED") },
  ];

  const classification = selectLinear ? "LINEAR_REGIME" : "KNEE_REGIME";

  const m393Lin = heldRmse("M393_L1_JOINT_LINEAR");
  const m393Nl = heldRmse("M393_N1_JOINT_NONLINEAR_BLACK_ENERGY");
  const memLin = heldRmse("MEM_LIN_MEMORY_ONLY_LINEAR");
  const cand = heldRmse("REGIME_AWARE_SELECTED");
  const kneeHeld = heldRmse("MEM_KNEE_KNEE_BLACK_ENERGY");
  const beatsM393Linear = cand < m393Lin;
  const anchors = rows.filter((r) => r.m254AnchorMatched !== null);

  const body = {
    schemaVersion: M408_SCHEMA_VERSION,
    contract: M408_CONTRACT,
    milestone: M408_MILESTONE,
    sequence: M408_SEQUENCE,
    pass: M408_PASS,
    substrate: "CPU_LIVE" as const,
    predictionMode: "SIMULATION_ONLY" as const,
    targetClass: MEMORY_CLASS,
    sources: Object.freeze({
      m393EstimatorManifestSha256: m393.m393EstimatorManifestSha256,
      m393MemoryHeldOutLinearRmse: l1.heldOutRmseByClass[MEMORY_CLASS],
      m393MemoryHeldOutNonlinearRmse: n1.heldOutRmseByClass[MEMORY_CLASS],
      m393MemoryNonlinearBeatLinear: n1.heldOutRmseByClass[MEMORY_CLASS] < l1.heldOutRmseByClass[MEMORY_CLASS],
    }),
    splitRule: M408_SPLIT_RULE,
    kneeBasis: Object.freeze({
      features: "[1, f, relu(f-0.25), relu(f-0.5), relu(f-0.75), E_s(f)]" as const,
      kneeKnots: KNEE_KNOTS,
      blackEnergySurface: "E_s(f) = f / (1 + f)" as const,
      lambdaSelection: "LEAVE_ONE_OUT_ON_MEMORY_TRAINING_ROWS_ONLY" as const,
      lambdaGrid: LOO_LAMBDA_GRID,
    }),
    trainingRowCount: train.length,
    heldOutRowCount: held.length,
    rows: Object.freeze(rows),
    models: Object.freeze(summaries.map((s) => Object.freeze(s))),
    regime: Object.freeze({
      selectedFrom: "TRAINING_ROWS_ONLY_LEAVE_ONE_OUT" as const,
      linearLooRmse: round12(lin.looRmse),
      kneeLooRmse: round12(knee.looRmse),
      selectedModelId: selectLinear ? ("MEM_LIN_MEMORY_ONLY_LINEAR" as const) : ("MEM_KNEE_KNEE_BLACK_ENERGY" as const),
      kneeAndSurfaceCoefficients: Object.freeze(kneeCoef.slice(2)),
      classification: classification as "LINEAR_REGIME" | "KNEE_REGIME",
    }),
    heldOut: Object.freeze({
      heldOutUsedInFitting: false as const,
      heldOutUsedInLambdaSelection: false as const,
      heldOutUsedInRegimeClassification: false as const,
      m393JointLinearRmse: m393Lin,
      m393JointNonlinearRmse: m393Nl,
      memoryOnlyLinearRmse: memLin,
      kneeBasisRmse: kneeHeld,
      regimeAwareSelectedRmse: cand,
      candidateBeatsM393JointLinear: beatsM393Linear,
      candidateBeatsM393JointNonlinear: cand < m393Nl,
      candidateBeatsMemoryOnlyLinear: cand < memLin,
      relativeReductionVsM393JointLinear: m393Lin === 0 ? 0 : round12((m393Lin - cand) / m393Lin),
      verdict: beatsM393Linear
        ? ("REGIME_AWARE_BEATS_M393_LINEAR_ON_HELD_OUT_MEMORY" as const)
        : ("REGIME_AWARE_DOES_NOT_BEAT_M393_LINEAR_ON_HELD_OUT_MEMORY" as const),
      memoryGapClosedVsM393Linear: beatsM393Linear,
    }),
    allExactnessVerified: rows.every((r) => r.exactnessVerified && r.outputSha256 === r.baselineOutputSha256),
    allM254AnchorsMatched: anchors.length === 2 && anchors.every((r) => r.m254AnchorMatched === true),
    wallClockExcludedFromDigest: true as const,
    blackEnergyModel: Object.freeze({ virtualMaterialModel: true as const, endogenousResource: true as const, noExternalCeilingAssumed: true as const, physicalSiliconRequired: false as const }),
    virtualSiliconEvidence: Object.freeze({ mode: "SIMULATION_ONLY" as const, evidenceOnly: true as const, canOverrideCpuGate: false as const }),
    commercialPosture: Object.freeze({ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const, claimedAchievedSavings: false as const, acquisitionGate: "LOCKED (0 of 5)" as const }),
    hardwarePosture: Object.freeze({ gpuAvailability: "NOT_AVAILABLE" as const, hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const, fabricatedHardwareNumbers: false as const, claimedParityOrSpeedupOverBlackwell: false as const }),
    honestyFooter: M408_HONESTY_FOOTER,
  };
  const telemetry = m393.excludedWallClockTelemetry
    .filter((t) => t.classId === MEMORY_CLASS)
    .map((t) => Object.freeze({ probeId: t.probeId, includedInDigest: false as const, executionMs: t.executionMs }));
  return Object.freeze({ ...body, excludedWallClockTelemetry: Object.freeze(telemetry), m408RegimeCalibratorManifestSha256: sha256Json(body) });
}

export interface M408Verification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const SHA256_RE = /^[0-9a-f]{64}$/;

export function verifyM408Manifest(candidate: unknown): M408Verification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.schemaVersion !== M408_SCHEMA_VERSION || m.contract !== M408_CONTRACT || m.milestone !== M408_MILESTONE) reasons.push("identity mismatch");
  if (m.substrate !== "CPU_LIVE") reasons.push("substrate is not CPU_LIVE");
  if (m.predictionMode !== "SIMULATION_ONLY") reasons.push("prediction mode is not SIMULATION_ONLY");
  if (m.targetClass !== MEMORY_CLASS) reasons.push("target class mismatch");
  const rows = Array.isArray(m.rows) ? m.rows : [];
  if (rows.length !== Number(m.trainingRowCount) + Number(m.heldOutRowCount) || rows.length !== 9) reasons.push("row count mismatch");
  const parsed: M408ProbeRow[] = [];
  for (const r of rows) {
    if (!isRecord(r)) {
      reasons.push("row is not an object");
      continue;
    }
    const rest: Record<string, unknown> = { ...r };
    delete rest.recordSha256;
    if (typeof r.recordSha256 !== "string" || sha256Json(rest) !== r.recordSha256) reasons.push("row seal mismatch " + String(r.probeId));
    if ("executionMs" in r) reasons.push("wall-clock present in row " + String(r.probeId));
    if (r.substrate !== "CPU_LIVE") reasons.push("row substrate mismatch");
    if (r.exactnessVerified !== true || r.outputSha256 !== r.baselineOutputSha256) reasons.push("row exactness not verified " + String(r.probeId));
    if (r.split === "HELD_OUT" && r.role !== "INTERIOR_PROBE") reasons.push("held-out row is not interior");
    if (r.m254AnchorMatched !== null && r.m254AnchorMatched !== true) reasons.push("M254 anchor mismatch " + String(r.probeId));
    parsed.push(r as unknown as M408ProbeRow);
  }
  const held = parsed.filter((r) => r.split === "HELD_OUT");
  const train = parsed.filter((r) => r.split !== "HELD_OUT");
  if (held.length !== m.heldOutRowCount || train.length !== m.trainingRowCount) reasons.push("split counts inconsistent");
  const trainIds = new Set(train.map((r) => r.probeId));
  if (held.some((r) => trainIds.has(r.probeId))) reasons.push("held-out row overlaps training");
  const models = Array.isArray(m.models) ? m.models : [];
  if (models.length !== M408_MODEL_IDS.length) reasons.push("model count mismatch");
  const heldOf = new Map<string, number>();
  for (const mm of models) {
    if (!isRecord(mm)) {
      reasons.push("model summary is not an object");
      continue;
    }
    const id = String(mm.modelId) as M408ModelId;
    if (held.length > 0) {
      const recomputed = round12(rmse(held.map((r) => r.liveCostRatio - r.predictions[id])));
      if (Math.abs(recomputed - Number(mm.heldOutRmse)) > 1e-9) reasons.push("held-out RMSE inconsistent for " + id);
    }
    if (mm.coefficients !== null && sha256Json(mm.coefficients) !== mm.coefficientsSha256) reasons.push("coefficient seal mismatch for " + id);
    heldOf.set(id, Number(mm.heldOutRmse));
  }
  const h = m.heldOut;
  if (!isRecord(h)) reasons.push("held-out summary missing");
  else {
    const cand = heldOf.get("REGIME_AWARE_SELECTED");
    const lin = heldOf.get("M393_L1_JOINT_LINEAR");
    const nl = heldOf.get("M393_N1_JOINT_NONLINEAR_BLACK_ENERGY");
    const memLin = heldOf.get("MEM_LIN_MEMORY_ONLY_LINEAR");
    if (cand === undefined || lin === undefined || nl === undefined || memLin === undefined) reasons.push("model summaries incomplete");
    else {
      if (h.regimeAwareSelectedRmse !== cand || h.m393JointLinearRmse !== lin || h.m393JointNonlinearRmse !== nl || h.memoryOnlyLinearRmse !== memLin) reasons.push("held-out summary does not match model summaries");
      const beats = cand < lin;
      if (h.candidateBeatsM393JointLinear !== beats || h.memoryGapClosedVsM393Linear !== beats) reasons.push("held-out verdict flag inconsistent with measured RMSE");
      const verdict = beats ? "REGIME_AWARE_BEATS_M393_LINEAR_ON_HELD_OUT_MEMORY" : "REGIME_AWARE_DOES_NOT_BEAT_M393_LINEAR_ON_HELD_OUT_MEMORY";
      if (h.verdict !== verdict) reasons.push("held-out verdict inconsistent with measured RMSE");
      if (h.candidateBeatsMemoryOnlyLinear !== (cand < memLin)) reasons.push("memory-only linear comparison inconsistent");
    }
    if (h.heldOutUsedInFitting !== false || h.heldOutUsedInLambdaSelection !== false || h.heldOutUsedInRegimeClassification !== false) reasons.push("held-out leakage flag");
  }
  const regime = m.regime;
  if (!isRecord(regime) || regime.selectedFrom !== "TRAINING_ROWS_ONLY_LEAVE_ONE_OUT") reasons.push("regime selection source invalid");
  else {
    const selLin = Number(regime.linearLooRmse) <= Number(regime.kneeLooRmse);
    if (regime.classification !== (selLin ? "LINEAR_REGIME" : "KNEE_REGIME")) reasons.push("regime classification inconsistent");
    if (regime.selectedModelId !== (selLin ? "MEM_LIN_MEMORY_ONLY_LINEAR" : "MEM_KNEE_KNEE_BLACK_ENERGY")) reasons.push("regime selected model inconsistent");
    if (isRecord(h) && h.regimeAwareSelectedRmse !== heldOf.get(String(regime.selectedModelId))) reasons.push("regime-aware prediction does not match selected model");
  }
  const src = m.sources;
  if (!isRecord(src) || typeof src.m393EstimatorManifestSha256 !== "string" || !SHA256_RE.test(src.m393EstimatorManifestSha256)) reasons.push("M393 source seal missing");
  if (m.allExactnessVerified !== true) reasons.push("not all probes exactness-verified");
  if (m.allM254AnchorsMatched !== true) reasons.push("M254 anchors not all matched");
  const vs = m.virtualSiliconEvidence;
  if (!isRecord(vs) || vs.mode !== "SIMULATION_ONLY" || vs.canOverrideCpuGate !== false || vs.evidenceOnly !== true) reasons.push("virtual silicon boundary violated");
  const be = m.blackEnergyModel;
  if (!isRecord(be) || be.noExternalCeilingAssumed !== true || be.physicalSiliconRequired !== false || be.virtualMaterialModel !== true) reasons.push("black energy boundary violated");
  const cp = m.commercialPosture;
  if (!isRecord(cp) || cp.claimedAchievedSavings !== false || cp.acquisitionGate !== "LOCKED (0 of 5)") reasons.push("commercial posture violated");
  const hp = m.hardwarePosture;
  if (!isRecord(hp) || hp.fabricatedHardwareNumbers !== false || hp.claimedParityOrSpeedupOverBlackwell !== false) reasons.push("hardware posture violated");
  if (m.honestyFooter !== M408_HONESTY_FOOTER) reasons.push("honesty footer mismatch");
  if (m.wallClockExcludedFromDigest !== true) reasons.push("wall-clock exclusion flag missing");
  const seal = m.m408RegimeCalibratorManifestSha256;
  const body: Record<string, unknown> = { ...m };
  delete body.m408RegimeCalibratorManifestSha256;
  delete body.excludedWallClockTelemetry;
  if (typeof seal !== "string" || !SHA256_RE.test(seal) || sha256Json(body) !== seal) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}

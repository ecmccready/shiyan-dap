/**
 * M375 - Nonlinear Counterfactual Schedule Ranker (SIMULATION_ONLY)
 * (Pass 2, PR 3 of 5, M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear
 * Compute Dynamics Engine).
 *
 * Cross-scale counterfactual ranker over candidate control schedules U for the
 * four live M254 Blackwell-Reference benchmark classes. For each class the
 * candidate controls are the policy coordinates
 *
 *   U = P in {0, 0.25, 0.5, 0.75, 1}
 *
 * where P = 0 is the M254 baseline schedule and P = 1 is the M254 structured
 * schedule (both CPU_LIVE measured endpoints); intermediate controls are
 * unmeasured counterfactuals.
 *
 * Each candidate is scored under the core system metric
 *
 *   Value = Verified useful computation
 *           / (Compute + Memory + Network + Coordination + Overhead)
 *
 * twice: once with the linear drift proxy and once with the calibrated
 * nonlinear model y = y_lin + K(X), where K(X) is the Schwarzschild-inspired
 * quadratic coupling (squared and bilinear cross-scale terms) fitted by
 * deterministic two-stage ridge least squares to live CPU_LIVE M254 residuals.
 * The nonlinear-vs-linear ranking deltas (rank shifts and Kendall tau) are
 * reported per class and across all candidates.
 *
 * Evidence containment: this ranker is strictly SIMULATION_ONLY,
 * evidenceOnly: true, canOverrideCpuGate: false, finalWinnerAuthorized: false.
 * Only the CPU_LIVE measured endpoints carry verified useful computation
 * credit; counterfactual controls carry zero verified credit. CPU_LIVE always
 * governs. Nothing is measured on a GPU; no GPU / Blackwell / HBM / RDMA
 * number is produced. Host wall-clock timings stay outside every SHA-256 digest.
 *
 * Self-contained: depends only on node:crypto and the live M254 suite.
 */

import { createHash } from "node:crypto";
import {
  BENCHMARK_CLASS_IDS,
  M254_HONESTY_FOOTER,
  runBlackwellReferenceSuite,
  type BenchmarkClassId,
  type BenchmarkClassResult,
} from "../production-execution/blackwell-reference-suite";

export const M375_CONTRACT = "aethel.nonlinear-compute-dynamics.nonlinear-counterfactual-ranker/1" as const;
export const M375_MILESTONE = "M375" as const;
export const M375_SCHEMA_VERSION = "m375-nonlinear-counterfactual-ranker-v1" as const;
export const M375_SEQUENCE = "M368-M387 Shiyan Multiscale Virtual Chip - Nonlinear Compute Dynamics Engine" as const;
export const HONESTY_FOOTER = M254_HONESTY_FOOTER;

export const VALUE_FORMULA =
  "Value = Verified useful computation / (Compute + Memory + Network + Coordination + Overhead)" as const;
export const COST_TERMS = Object.freeze(["Compute", "Memory", "Network", "Coordination", "Overhead"] as const);

export const CONTROL_GRID: readonly number[] = Object.freeze([0, 0.25, 0.5, 0.75, 1]);
export const RIDGE_LAMBDA_LINEAR = 0.001 as const;
export const RIDGE_LAMBDA_COUPLING = 0.1 as const;
const OVERHEAD_FLOOR = 0.01;
const MIN_COST_RATIO = 1e-6;

export type StateVector = readonly [number, number, number, number, number];

export class RankerValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RankerValidationError";
  }
}

// ---------------------------------------------------------------------------
// Deterministic helpers
// ---------------------------------------------------------------------------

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

function saturate(x: number): number {
  if (!Number.isFinite(x) || x < 0) throw new RankerValidationError("invalid state mapping input " + String(x));
  return x / (1 + x);
}

// ---------------------------------------------------------------------------
// Live M254 observations and class descriptors
// ---------------------------------------------------------------------------

export interface ClassDescriptor {
  readonly classId: BenchmarkClassId;
  readonly intrinsic: readonly [number, number, number, number];
  readonly baselineUnits: number;
  readonly structuredUnits: number;
  readonly structuredCostRatio: number;
  readonly verificationOverheadRatio: number;
  readonly exactnessVerified: boolean;
  readonly referenceOutputSha256: string;
  readonly structuredOutputSha256: string;
}

export interface CalibrationRow {
  readonly observationId: string;
  readonly state: StateVector;
  readonly observedCostRatio: number;
}

export interface LiveSource {
  readonly m254SuiteManifestSha256: string;
  readonly classes: readonly ClassDescriptor[];
  readonly calibration: readonly CalibrationRow[];
  readonly excludedWallClockTelemetry: readonly Readonly<{
    classId: BenchmarkClassId;
    includedInDigest: false;
    baselineMs: number;
    structuredMs: number;
  }>[];
}

function intrinsicOf(c: BenchmarkClassResult): readonly [number, number, number, number] {
  const f = c.fingerprint11D.values;
  return [
    round12(saturate(f.computeIntensityFlopsPerByte)),
    round12(Math.min(1, Math.max(0, f.cacheHierarchyPressure))),
    round12(saturate(f.communicationVolumeBytes / Math.max(1, f.memoryFootprintBytes))),
    round12(saturate(Math.max(0, f.collectiveTopologyFanout - 1) / 7)),
  ];
}

export function collectLiveSource(): LiveSource {
  const suite = runBlackwellReferenceSuite();
  const classes: ClassDescriptor[] = [];
  const calibration: CalibrationRow[] = [];
  for (const classId of BENCHMARK_CLASS_IDS) {
    const c = suite.classes.find((x) => x.classId === classId);
    if (c === undefined || c.substrate !== "CPU_LIVE") throw new RankerValidationError("M254 class missing or not CPU_LIVE: " + classId);
    const intrinsic = intrinsicOf(c);
    const u = c.deterministicBenchmarkUnits;
    if (!(u.baselineUnits > 0)) throw new RankerValidationError("non-positive baseline units for " + classId);
    const ratio = round12(u.structuredUnits / u.baselineUnits);
    classes.push(
      Object.freeze({
        classId,
        intrinsic,
        baselineUnits: u.baselineUnits,
        structuredUnits: u.structuredUnits,
        structuredCostRatio: ratio,
        verificationOverheadRatio: c.fingerprint11D.values.verificationOverheadRatio,
        exactnessVerified: c.exactness.exactnessVerified,
        referenceOutputSha256: c.exactness.referenceOutputSha256,
        structuredOutputSha256: c.exactness.structuredOutputSha256,
      }),
    );
    calibration.push(
      Object.freeze({ observationId: classId + ":baseline", state: Object.freeze([...intrinsic, 0]) as StateVector, observedCostRatio: 1 }),
      Object.freeze({ observationId: classId + ":structured", state: Object.freeze([...intrinsic, 1]) as StateVector, observedCostRatio: ratio }),
    );
  }
  return Object.freeze({
    m254SuiteManifestSha256: suite.suiteManifestSha256,
    classes: Object.freeze(classes),
    calibration: Object.freeze(calibration),
    excludedWallClockTelemetry: Object.freeze(
      suite.classes.map((c) =>
        Object.freeze({
          classId: c.classId,
          includedInDigest: false as const,
          baselineMs: c.liveCpuTimingMs.baselineMs,
          structuredMs: c.liveCpuTimingMs.structuredMs,
        }),
      ),
    ),
  });
}

// ---------------------------------------------------------------------------
// Calibrated models (linear drift proxy + nonlinear coupling K(X))
// ---------------------------------------------------------------------------

export function linearFeatures(x: StateVector): number[] {
  return [1, x[0], x[1], x[2], x[3], x[4]];
}

export function couplingFeatures(x: StateVector): number[] {
  const out: number[] = [];
  for (let i = 0; i < 5; i++) out.push(x[i] * x[i]);
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) out.push(x[i] * x[j]);
  return out;
}

function dot(a: readonly number[], b: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function solveLinearSystem(a: readonly (readonly number[])[], b: readonly number[]): number[] {
  const n = b.length;
  const m: number[][] = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    if (Math.abs(m[pivot][col]) < 1e-15) throw new RankerValidationError("singular normal matrix");
    const tmp = m[col];
    m[col] = m[pivot];
    m[pivot] = tmp;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = m[r][col] / m[col][col];
      for (let k = col; k <= n; k++) m[r][k] -= factor * m[col][k];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

export function ridgeFit(features: readonly (readonly number[])[], targets: readonly number[], lambda: number, hasIntercept: boolean): number[] {
  if (features.length === 0 || features.length !== targets.length) throw new RankerValidationError("ridge fit shape mismatch");
  const p = features[0].length;
  const ata: number[][] = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  const aty: number[] = new Array<number>(p).fill(0);
  for (let i = 0; i < features.length; i++) {
    const row = features[i];
    for (let j = 0; j < p; j++) {
      aty[j] += row[j] * targets[i];
      for (let k = 0; k < p; k++) ata[j][k] += row[j] * row[k];
    }
  }
  for (let j = hasIntercept ? 1 : 0; j < p; j++) ata[j][j] += lambda;
  return solveLinearSystem(ata, aty);
}

export interface CalibratedModels {
  readonly linearCoefficients: readonly number[];
  readonly couplingCoefficients: readonly number[];
}

export function calibrateModels(rows: readonly CalibrationRow[]): CalibratedModels {
  const y = rows.map((r) => r.observedCostRatio);
  const linearCoefficients = ridgeFit(rows.map((r) => linearFeatures(r.state)), y, RIDGE_LAMBDA_LINEAR, true);
  const residuals = rows.map((r, i) => y[i] - dot(linearCoefficients, linearFeatures(r.state)));
  const couplingCoefficients = ridgeFit(rows.map((r) => couplingFeatures(r.state)), residuals, RIDGE_LAMBDA_COUPLING, false);
  return Object.freeze({ linearCoefficients: Object.freeze(linearCoefficients), couplingCoefficients: Object.freeze(couplingCoefficients) });
}

export function predictLinear(m: CalibratedModels, x: StateVector): number {
  return dot(m.linearCoefficients, linearFeatures(x));
}

export function predictNonlinear(m: CalibratedModels, x: StateVector): number {
  return predictLinear(m, x) + dot(m.couplingCoefficients, couplingFeatures(x));
}

// ---------------------------------------------------------------------------
// Value ledger
// ---------------------------------------------------------------------------

export interface ValueLedger {
  readonly verifiedUsefulComputation: number;
  readonly compute: number;
  readonly memory: number;
  readonly network: number;
  readonly coordination: number;
  readonly overhead: number;
  readonly totalCost: number;
  readonly conservationResidual: number;
  readonly value: number;
}

/**
 * Five-term conserved cost ledger. The predicted total cost (cost ratio x
 * baseline units) is partitioned across Compute, Memory, Network, Coordination
 * and Overhead in proportion to the candidate state pressures, so the five
 * terms sum exactly to the total cost (conservation residual 0 up to rounding).
 */
export function valueLedger(useful: number, totalCost: number, x: StateVector, verificationOverheadRatio: number): ValueLedger {
  if (!(totalCost > 0) || !Number.isFinite(totalCost)) throw new RankerValidationError("total cost must be positive and finite");
  const weights = [x[0], x[1], x[2], x[3], Math.max(0, verificationOverheadRatio) + OVERHEAD_FLOOR];
  const sum = weights.reduce((s, w) => s + w, 0);
  const shares = weights.map((w) => (totalCost * w) / sum);
  const termSum = shares.reduce((s, v) => s + v, 0);
  return Object.freeze({
    verifiedUsefulComputation: useful,
    compute: round12(shares[0]),
    memory: round12(shares[1]),
    network: round12(shares[2]),
    coordination: round12(shares[3]),
    overhead: round12(shares[4]),
    totalCost: round12(totalCost),
    conservationResidual: round12(termSum - totalCost),
    value: round12(useful / totalCost),
  });
}

// ---------------------------------------------------------------------------
// Ranking
// ---------------------------------------------------------------------------

export interface CandidateScore {
  readonly candidateId: string;
  readonly classId: BenchmarkClassId;
  readonly controlU: number;
  readonly state: StateVector;
  readonly endpointKind: "CPU_LIVE_MEASURED_BASELINE" | "CPU_LIVE_MEASURED_STRUCTURED" | "COUNTERFACTUAL_UNMEASURED";
  readonly cpuLiveMeasuredCostRatio: number | null;
  readonly linearPredictedCostRatio: number;
  readonly nonlinearPredictedCostRatio: number;
  readonly linearLedger: ValueLedger;
  readonly nonlinearLedger: ValueLedger;
  readonly verifiedUsefulComputationCredited: number;
  readonly linearRankInClass: number;
  readonly nonlinearRankInClass: number;
  readonly rankDeltaInClass: number;
  readonly linearRankGlobal: number;
  readonly nonlinearRankGlobal: number;
  readonly rankDeltaGlobal: number;
  readonly valueScoreDeltaNonlinearMinusLinear: number;
  readonly relativeValueScoreDelta: number;
}

interface Draft {
  candidateId: string;
  classId: BenchmarkClassId;
  controlU: number;
  state: StateVector;
  endpointKind: CandidateScore["endpointKind"];
  cpuLiveMeasuredCostRatio: number | null;
  linearPredictedCostRatio: number;
  nonlinearPredictedCostRatio: number;
  linearLedger: ValueLedger;
  nonlinearLedger: ValueLedger;
  verifiedUsefulComputationCredited: number;
}

/** Competition ranking (1 = best) by descending score; ties share a rank; ties broken deterministically by id for ordering only. */
export function rankByScore(items: readonly { id: string; score: number }[]): Map<string, number> {
  const sorted = [...items].sort((a, b) => (b.score !== a.score ? b.score - a.score : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const ranks = new Map<string, number>();
  sorted.forEach((item, idx) => {
    if (idx > 0 && sorted[idx - 1].score === item.score) ranks.set(item.id, ranks.get(sorted[idx - 1].id) ?? idx);
    else ranks.set(item.id, idx + 1);
  });
  return ranks;
}

/** Kendall tau-b between two score vectors (positive = concordant orderings). */
export function kendallTauB(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) throw new RankerValidationError("tau length mismatch");
  let concordant = 0;
  let discordant = 0;
  let tiesA = 0;
  let tiesB = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) {
      const da = Math.sign(a[i] - a[j]);
      const db = Math.sign(b[i] - b[j]);
      if (da === 0 && db === 0) continue;
      if (da === 0) tiesA += 1;
      else if (db === 0) tiesB += 1;
      else if (da === db) concordant += 1;
      else discordant += 1;
    }
  }
  const denom = Math.sqrt((concordant + discordant + tiesA) * (concordant + discordant + tiesB));
  return denom === 0 ? 0 : round12((concordant - discordant) / denom);
}

export interface ClassRankingSummary {
  readonly classId: BenchmarkClassId;
  readonly linearTopCandidateId: string;
  readonly nonlinearTopCandidateId: string;
  readonly topChoiceDiffers: boolean;
  readonly kendallTauLinearVsNonlinear: number;
  readonly maxAbsRankDelta: number;
  readonly cpuLiveMeasuredBestEndpoint: "baseline" | "structured";
}

export interface M375RankerManifest {
  readonly schemaVersion: typeof M375_SCHEMA_VERSION;
  readonly contract: typeof M375_CONTRACT;
  readonly milestone: typeof M375_MILESTONE;
  readonly sequence: typeof M375_SEQUENCE;
  readonly mode: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly finalWinnerAuthorized: false;
  readonly cpuLiveAlwaysGoverns: true;
  readonly valueFormula: typeof VALUE_FORMULA;
  readonly costTerms: typeof COST_TERMS;
  readonly controlGrid: readonly number[];
  readonly source: Readonly<{ milestone: "M254"; suiteManifestSha256: string; classCount: number; calibrationObservationCount: number }>;
  readonly models: Readonly<{
    linearCoefficients: readonly number[];
    couplingCoefficients: readonly number[];
    ridgeLambdaLinear: number;
    ridgeLambdaCoupling: number;
    coefficientsSha256: string;
  }>;
  readonly candidateCount: number;
  readonly candidates: readonly CandidateScore[];
  readonly classSummaries: readonly ClassRankingSummary[];
  readonly globalSummary: Readonly<{
    kendallTauLinearVsNonlinear: number;
    candidatesWithRankShift: number;
    maxAbsRankDelta: number;
    linearTopCandidateId: string;
    nonlinearTopCandidateId: string;
    maxAbsConservationResidual: number;
    candidatesWithValueScoreDelta: number;
    maxAbsRelativeValueScoreDelta: number;
    ordinalRankingChanged: boolean;
  }>;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: LiveSource["excludedWallClockTelemetry"];
  readonly commercialPosture: Readonly<{
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
    claimedAchievedSavings: false;
    acquisitionGate: "LOCKED (0 of 5)";
  }>;
  readonly hardwarePosture: Readonly<{
    gpuAvailability: "NOT_AVAILABLE";
    hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
    fabricatedHardwareNumbers: false;
    claimedParityOrSpeedupOverBlackwell: false;
  }>;
  readonly honestyFooter: typeof HONESTY_FOOTER;
  readonly m375RankerManifestSha256: string;
}

export function validateControl(u: unknown): number {
  if (typeof u !== "number" || !Number.isFinite(u) || u < 0 || u > 1) {
    throw new RankerValidationError("control U must be a finite number within [0, 1], got " + String(u));
  }
  return u;
}

export function buildRankerManifest(src: LiveSource, grid: readonly number[] = CONTROL_GRID): M375RankerManifest {
  if (grid.length < 2) throw new RankerValidationError("control grid needs at least two controls");
  const controls = grid.map(validateControl);
  const models = calibrateModels(src.calibration);
  const drafts: Draft[] = [];
  for (const c of src.classes) {
    if (!c.exactnessVerified) throw new RankerValidationError("M254 class not exactness-verified: " + c.classId);
    for (const u of controls) {
      const state = Object.freeze([...c.intrinsic, round12(u)]) as StateVector;
      const lin = Math.max(MIN_COST_RATIO, predictLinear(models, state));
      const nl = Math.max(MIN_COST_RATIO, predictNonlinear(models, state));
      const endpointKind: Draft["endpointKind"] =
        u === 0 ? "CPU_LIVE_MEASURED_BASELINE" : u === 1 ? "CPU_LIVE_MEASURED_STRUCTURED" : "COUNTERFACTUAL_UNMEASURED";
      const measured = u === 0 ? 1 : u === 1 ? c.structuredCostRatio : null;
      // Useful computation is the verified baseline workload (baseline deterministic units), identical
      // across schedules of a class because M254 verifies exact output agreement by SHA-256.
      const useful = c.baselineUnits;
      drafts.push({
        candidateId: c.classId + "@U=" + String(u),
        classId: c.classId,
        controlU: u,
        state,
        endpointKind,
        cpuLiveMeasuredCostRatio: measured,
        linearPredictedCostRatio: round12(lin),
        nonlinearPredictedCostRatio: round12(nl),
        linearLedger: valueLedger(useful, lin * c.baselineUnits, state, c.verificationOverheadRatio),
        nonlinearLedger: valueLedger(useful, nl * c.baselineUnits, state, c.verificationOverheadRatio),
        verifiedUsefulComputationCredited: endpointKind === "COUNTERFACTUAL_UNMEASURED" ? 0 : useful,
      });
    }
  }

  const globalLin = rankByScore(drafts.map((d) => ({ id: d.candidateId, score: d.linearLedger.value })));
  const globalNl = rankByScore(drafts.map((d) => ({ id: d.candidateId, score: d.nonlinearLedger.value })));
  const classLin = new Map<string, number>();
  const classNl = new Map<string, number>();
  const classSummaries: ClassRankingSummary[] = [];
  for (const c of src.classes) {
    const inClass = drafts.filter((d) => d.classId === c.classId);
    const rl = rankByScore(inClass.map((d) => ({ id: d.candidateId, score: d.linearLedger.value })));
    const rn = rankByScore(inClass.map((d) => ({ id: d.candidateId, score: d.nonlinearLedger.value })));
    for (const [k, v] of rl) classLin.set(k, v);
    for (const [k, v] of rn) classNl.set(k, v);
    const topL = [...rl.entries()].find(([, r]) => r === 1)?.[0] ?? "";
    const topN = [...rn.entries()].find(([, r]) => r === 1)?.[0] ?? "";
    classSummaries.push(
      Object.freeze({
        classId: c.classId,
        linearTopCandidateId: topL,
        nonlinearTopCandidateId: topN,
        topChoiceDiffers: topL !== topN,
        kendallTauLinearVsNonlinear: kendallTauB(inClass.map((d) => d.linearLedger.value), inClass.map((d) => d.nonlinearLedger.value)),
        maxAbsRankDelta: Math.max(...inClass.map((d) => Math.abs((rl.get(d.candidateId) ?? 0) - (rn.get(d.candidateId) ?? 0)))),
        cpuLiveMeasuredBestEndpoint: c.structuredCostRatio < 1 ? "structured" : "baseline",
      }),
    );
  }

  const candidates: CandidateScore[] = drafts.map((d) => {
    const lr = classLin.get(d.candidateId) ?? 0;
    const nr = classNl.get(d.candidateId) ?? 0;
    const glr = globalLin.get(d.candidateId) ?? 0;
    const gnr = globalNl.get(d.candidateId) ?? 0;
    return Object.freeze({
      ...d,
      linearRankInClass: lr,
      nonlinearRankInClass: nr,
      rankDeltaInClass: nr - lr,
      linearRankGlobal: glr,
      nonlinearRankGlobal: gnr,
      rankDeltaGlobal: gnr - glr,
      valueScoreDeltaNonlinearMinusLinear: round12(d.nonlinearLedger.value - d.linearLedger.value),
      relativeValueScoreDelta: round12((d.nonlinearLedger.value - d.linearLedger.value) / d.linearLedger.value),
    });
  });

  const linearCoefficients = Object.freeze(models.linearCoefficients.map(round12));
  const couplingCoefficients = Object.freeze(models.couplingCoefficients.map(round12));
  const body = {
    schemaVersion: M375_SCHEMA_VERSION,
    contract: M375_CONTRACT,
    milestone: M375_MILESTONE,
    sequence: M375_SEQUENCE,
    mode: "SIMULATION_ONLY" as const,
    evidenceOnly: true as const,
    canOverrideCpuGate: false as const,
    finalWinnerAuthorized: false as const,
    cpuLiveAlwaysGoverns: true as const,
    valueFormula: VALUE_FORMULA,
    costTerms: COST_TERMS,
    controlGrid: Object.freeze([...controls]),
    source: Object.freeze({
      milestone: "M254" as const,
      suiteManifestSha256: src.m254SuiteManifestSha256,
      classCount: src.classes.length,
      calibrationObservationCount: src.calibration.length,
    }),
    models: Object.freeze({
      linearCoefficients,
      couplingCoefficients,
      ridgeLambdaLinear: RIDGE_LAMBDA_LINEAR,
      ridgeLambdaCoupling: RIDGE_LAMBDA_COUPLING,
      coefficientsSha256: sha256Json({ linearCoefficients, couplingCoefficients }),
    }),
    candidateCount: candidates.length,
    candidates: Object.freeze(candidates),
    classSummaries: Object.freeze(classSummaries),
    globalSummary: Object.freeze({
      kendallTauLinearVsNonlinear: kendallTauB(candidates.map((d) => d.linearLedger.value), candidates.map((d) => d.nonlinearLedger.value)),
      candidatesWithRankShift: candidates.filter((d) => d.rankDeltaGlobal !== 0).length,
      maxAbsRankDelta: Math.max(...candidates.map((d) => Math.abs(d.rankDeltaGlobal))),
      linearTopCandidateId: [...globalLin.entries()].find(([, r]) => r === 1)?.[0] ?? "",
      nonlinearTopCandidateId: [...globalNl.entries()].find(([, r]) => r === 1)?.[0] ?? "",
      candidatesWithValueScoreDelta: candidates.filter((d) => d.valueScoreDeltaNonlinearMinusLinear !== 0).length,
      maxAbsRelativeValueScoreDelta: Math.max(...candidates.map((d) => Math.abs(d.relativeValueScoreDelta))),
      ordinalRankingChanged: candidates.some((d) => d.rankDeltaGlobal !== 0 || d.rankDeltaInClass !== 0),
      maxAbsConservationResidual: Math.max(
        ...candidates.flatMap((d) => [Math.abs(d.linearLedger.conservationResidual), Math.abs(d.nonlinearLedger.conservationResidual)]),
      ),
    }),
    wallClockExcludedFromDigest: true as const,
    commercialPosture: Object.freeze({
      customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
      claimedAchievedSavings: false as const,
      acquisitionGate: "LOCKED (0 of 5)" as const,
    }),
    hardwarePosture: Object.freeze({
      gpuAvailability: "NOT_AVAILABLE" as const,
      hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
      fabricatedHardwareNumbers: false as const,
      claimedParityOrSpeedupOverBlackwell: false as const,
    }),
    honestyFooter: HONESTY_FOOTER,
  };
  return Object.freeze({
    ...body,
    excludedWallClockTelemetry: src.excludedWallClockTelemetry,
    m375RankerManifestSha256: sha256Json(body),
  });
}

export function runM375CounterfactualRanker(): M375RankerManifest {
  return buildRankerManifest(collectLiveSource());
}

export interface ManifestVerification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

const SHA256_RE = /^[0-9a-f]{64}$/;

export function verifyM375RankerManifest(candidate: unknown): ManifestVerification {
  const reasons: string[] = [];
  if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate as Record<string, unknown>;
  if (m.schemaVersion !== M375_SCHEMA_VERSION) reasons.push("schemaVersion mismatch");
  if (m.milestone !== M375_MILESTONE) reasons.push("milestone mismatch");
  if (m.mode !== "SIMULATION_ONLY") reasons.push("mode must be SIMULATION_ONLY");
  if (m.evidenceOnly !== true) reasons.push("evidenceOnly must be true");
  if (m.canOverrideCpuGate !== false) reasons.push("canOverrideCpuGate must be false");
  if (m.finalWinnerAuthorized !== false) reasons.push("finalWinnerAuthorized must be false");
  if (m.cpuLiveAlwaysGoverns !== true) reasons.push("cpuLiveAlwaysGoverns must be true");
  if (m.valueFormula !== VALUE_FORMULA) reasons.push("value formula mismatch");
  if (m.wallClockExcludedFromDigest !== true) reasons.push("wall clock must be excluded");
  if (m.honestyFooter !== HONESTY_FOOTER) reasons.push("honesty footer mismatch");
  const cp = m.commercialPosture as Record<string, unknown> | undefined;
  if (!cp || cp.customerSavingsStatus !== "UNMEASURED_UNTIL_CUSTOMER_RUN" || cp.claimedAchievedSavings !== false) reasons.push("commercial posture violated");
  const hp = m.hardwarePosture as Record<string, unknown> | undefined;
  if (!hp || hp.fabricatedHardwareNumbers !== false) reasons.push("hardware posture violated");
  const models = m.models as Record<string, unknown> | undefined;
  if (!models || !Array.isArray(models.linearCoefficients) || !Array.isArray(models.couplingCoefficients)) reasons.push("models missing");
  else if (sha256Json({ linearCoefficients: models.linearCoefficients, couplingCoefficients: models.couplingCoefficients }) !== models.coefficientsSha256) {
    reasons.push("coefficient seal mismatch");
  }
  const cands = m.candidates;
  if (!Array.isArray(cands) || cands.length !== m.candidateCount || cands.length === 0) reasons.push("candidate count mismatch");
  else {
    for (const c of cands as Record<string, unknown>[]) {
      const u = c.controlU;
      if (typeof u !== "number" || !Number.isFinite(u) || u < 0 || u > 1) reasons.push("candidate control out of range");
      const kind = c.endpointKind;
      if (kind === "COUNTERFACTUAL_UNMEASURED" && (c.verifiedUsefulComputationCredited !== 0 || c.cpuLiveMeasuredCostRatio !== null)) {
        reasons.push("counterfactual candidate claims measured or verified credit");
      }
      if (kind !== "CPU_LIVE_MEASURED_BASELINE" && kind !== "CPU_LIVE_MEASURED_STRUCTURED" && kind !== "COUNTERFACTUAL_UNMEASURED") {
        reasons.push("unknown endpoint kind");
      }
      for (const key of ["linearLedger", "nonlinearLedger"]) {
        const l = c[key] as Record<string, unknown> | undefined;
        if (!l) {
          reasons.push("ledger missing");
          continue;
        }
        const terms = [l.compute, l.memory, l.network, l.coordination, l.overhead, l.totalCost, l.value];
        if (!terms.every((v) => typeof v === "number" && Number.isFinite(v))) reasons.push("non-finite ledger");
        else {
          const sum = (l.compute as number) + (l.memory as number) + (l.network as number) + (l.coordination as number) + (l.overhead as number);
          if (Math.abs(sum - (l.totalCost as number)) > 1e-6) reasons.push("ledger conservation violated");
        }
      }
      if ("baselineMs" in c || "structuredMs" in c) reasons.push("wall-clock telemetry inside candidate");
    }
  }
  const seal = m.m375RankerManifestSha256;
  const body: Record<string, unknown> = { ...m };
  delete body.m375RankerManifestSha256;
  delete body.excludedWallClockTelemetry;
  if (typeof seal !== "string" || !SHA256_RE.test(seal) || sha256Json(body) !== seal) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}

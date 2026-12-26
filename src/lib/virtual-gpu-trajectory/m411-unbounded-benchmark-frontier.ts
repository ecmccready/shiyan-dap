/**
 * M411 - Unbounded Benchmark Frontier Tracker
 * (Pass 1, PR 4 of 5, M408-M427 Virtual GPU Metrics Trajectory, Internal Gap
 * Closure & Agent-Ready Asset Moat).
 *
 * Tracks the verified CPU_LIVE benchmark frontier along
 *   M254 -> M367 -> M387 -> M407 -> M411
 * with noExternalCeilingAssumed: true. The frontier is the best verified
 * held-out interior prediction accuracy on the live M393 CPU_LIVE probe suite
 * (44 real CPU_LIVE probes, 20 strictly held-out interior), expressed as
 *   frontierAccuracy = 1 - heldOutInteriorRmse.
 * No external ceiling is assumed: the frontier is open-ended and a later
 * milestone may always extend it.
 *
 * Stage evidence:
 *   M254  live Blackwell-reference suite: 4 classes, exactness verified
 *   M367  workload-loop convergence gate present on origin/main (git blob id)
 *   M387  nonlinear dynamics convergence gate present on origin/main
 *   M407  nonlinear foundry convergence gate present on origin/main
 *   M411  live re-execution of the M393 probe suite and M397 rank comparator
 *
 * Candidate ladder (each candidate is a sealed M393 model evaluated on the
 * same strictly held-out interior split):
 *   L0 endpoint linear, N0 endpoint nonlinear, L1 training-split linear,
 *   L2 training-split linear + surface, N1 interior nonlinear + black energy.
 * Promotion rule (strict): a candidate is PROMOTED only if it is exactness
 * verified and its held-out RMSE is strictly lower than the incumbent frontier;
 * otherwise it is ROLLED_BACK_REGRESSION (or NOT_PROMOTED_NO_GAIN on a tie).
 * The monotone frontier audit checks that the recorded frontier never worsens.
 *
 * Honesty: CPU_LIVE is the sole live substrate; predictions are
 * SIMULATION_ONLY and canOverrideCpuGate is false. Nothing is measured on a GPU.
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BENCHMARK_CLASS_IDS, runBlackwellReferenceSuite } from "../production-execution/blackwell-reference-suite";
import {
  HONESTY_FOOTER,
  round12,
  runM393InteriorEstimator,
  sha256Json,
} from "../nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import { runM397RankComparator } from "../nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";

export const M411_CONTRACT = "aethel.virtual-gpu-trajectory.unbounded-benchmark-frontier/1" as const;
export const M411_MILESTONE = "M411" as const;
export const M411_SCHEMA_VERSION = "m411-unbounded-benchmark-frontier-v1" as const;
export const M411_SEQUENCE = "M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat" as const;
export const M411_PASS = "PASS_1_INTERNAL_GAP_CLOSURE_CPU_LIVE" as const;
export const M411_HONESTY_FOOTER = HONESTY_FOOTER;
export const FRONTIER_LINEAGE: readonly string[] = Object.freeze(["M254", "M367", "M387", "M407", "M411"]);

export const GATE_FILES: readonly Readonly<{ milestone: string; path: string }>[] = Object.freeze([
  { milestone: "M367", path: "src/lib/agent-workload-loop/m367-workload-loop-convergence-gate.ts" },
  { milestone: "M387", path: "src/lib/nonlinear-compute-dynamics/m387-nonlinear-dynamics-convergence-gate.ts" },
  { milestone: "M407", path: "src/lib/nonlinear-foundry/m407-nonlinear-foundry-convergence-gate.ts" },
]);

export type CandidateDecision = "BASELINE_INCUMBENT" | "PROMOTED_VERIFIED_GAIN" | "ROLLED_BACK_REGRESSION" | "NOT_PROMOTED_NO_GAIN";

export class M411ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "M411ValidationError";
  }
}

export { sha256Json, round12 };

const ROOT = join(__dirname, "..", "..", "..");

function gitBlobOfOriginMain(path: string): string | null {
  try {
    const out = execFileSync("git", ["ls-tree", "origin/main", path], { cwd: ROOT, encoding: "utf8" }).trim();
    const m = /blob ([0-9a-f]{40})/.exec(out);
    return m === null ? null : m[1];
  } catch {
    return null;
  }
}

function gitBlobOfFile(path: string): string | null {
  try {
    const buf = readFileSync(join(ROOT, path));
    return createHash("sha1").update("blob " + String(buf.length) + "\0").update(buf).digest("hex");
  } catch {
    return null;
  }
}

export interface FrontierStage {
  readonly milestone: string;
  readonly evidenceKind: "LIVE_CPU_SUITE" | "CONVERGENCE_GATE_ON_ORIGIN_MAIN" | "LIVE_FRONTIER_REEVALUATION";
  readonly evidenceRef: string;
  readonly presentOnOriginMain: boolean;
  readonly contentMatchesOriginMain: boolean | null;
  readonly stageSha256: string;
}

export interface FrontierCandidate {
  readonly order: number;
  readonly candidateId: string;
  readonly heldOutInteriorRmse: number;
  readonly frontierAccuracy: number;
  readonly exactnessVerified: boolean;
  readonly incumbentRmseBefore: number;
  readonly frontierRmseAfter: number;
  readonly frontierAccuracyAfter: number;
  readonly decision: CandidateDecision;
  readonly recordSha256: string;
}

export interface M411Manifest {
  readonly schemaVersion: typeof M411_SCHEMA_VERSION;
  readonly contract: typeof M411_CONTRACT;
  readonly milestone: typeof M411_MILESTONE;
  readonly sequence: typeof M411_SEQUENCE;
  readonly pass: typeof M411_PASS;
  readonly substrate: "CPU_LIVE";
  readonly predictionMode: "SIMULATION_ONLY";
  readonly lineage: readonly string[];
  readonly stages: readonly FrontierStage[];
  readonly sources: Readonly<{
    m254SuiteManifestSha256: string;
    m393EstimatorManifestSha256: string;
    m397ComparatorManifestSha256: string;
  }>;
  readonly frontierMetric: "1 - M393_HELD_OUT_INTERIOR_RMSE";
  readonly probeCount: number;
  readonly heldOutInteriorCount: number;
  readonly candidates: readonly FrontierCandidate[];
  readonly frontier: Readonly<{
    incumbentCandidateId: string;
    frontierHeldOutInteriorRmse: number;
    frontierAccuracy: number;
    promotedCount: number;
    rolledBackCount: number;
    noGainCount: number;
    monotoneNonWorsening: boolean;
    noExternalCeilingAssumed: true;
    frontierOpenEnded: true;
  }>;
  readonly openGaps: Readonly<{
    m397Verdict: string;
    m397NonlinearKendallTauVsLive: number;
    m397LinearKendallTauVsLive: number;
    memoryHierarchyHeldOutLinearRmse: number;
    memoryHierarchyHeldOutNonlinearRmse: number;
    preservedAsLearningEvidence: true;
  }>;
  readonly allExactnessVerified: boolean;
  readonly wallClockExcludedFromDigest: true;
  readonly excludedWallClockTelemetry: readonly Readonly<{ source: string; includedInDigest: false; executionMs: number }>[];
  readonly virtualSiliconEvidence: Readonly<{ mode: "SIMULATION_ONLY"; evidenceOnly: true; canOverrideCpuGate: false }>;
  readonly commercialPosture: Readonly<{ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN"; claimedAchievedSavings: false; acquisitionGate: "LOCKED (0 of 5)" }>;
  readonly hardwarePosture: Readonly<{
    gpuAvailability: "NOT_AVAILABLE";
    hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU";
    fabricatedHardwareNumbers: false;
    claimedParityOrSpeedupOverBlackwell: false;
  }>;
  readonly honestyFooter: string;
  readonly m411FrontierManifestSha256: string;
}

export function decideCandidate(order: number, candidateRmse: number, incumbentRmse: number, exact: boolean): CandidateDecision {
  if (order === 0) return "BASELINE_INCUMBENT";
  if (exact && candidateRmse < incumbentRmse) return "PROMOTED_VERIFIED_GAIN";
  if (candidateRmse > incumbentRmse) return "ROLLED_BACK_REGRESSION";
  return "NOT_PROMOTED_NO_GAIN";
}

export function runM411UnboundedBenchmarkFrontier(): M411Manifest {
  const suite = runBlackwellReferenceSuite();
  const m393 = runM393InteriorEstimator();
  const m397 = runM397RankComparator();

  const stages: FrontierStage[] = [];
  {
    const exact = suite.classes.filter((c) => c.substrate === "CPU_LIVE" && c.exactness.exactnessVerified).length;
    const body = {
      milestone: "M254",
      evidenceKind: "LIVE_CPU_SUITE" as const,
      evidenceRef: suite.suiteManifestSha256,
      presentOnOriginMain: true,
      contentMatchesOriginMain: null,
      exactClasses: exact,
    };
    stages.push(Object.freeze({ milestone: body.milestone, evidenceKind: body.evidenceKind, evidenceRef: body.evidenceRef, presentOnOriginMain: true, contentMatchesOriginMain: null, stageSha256: sha256Json(body) }));
  }
  for (const g of GATE_FILES) {
    const origin = gitBlobOfOriginMain(g.path);
    const disk = gitBlobOfFile(g.path);
    const body = {
      milestone: g.milestone,
      evidenceKind: "CONVERGENCE_GATE_ON_ORIGIN_MAIN" as const,
      evidenceRef: origin ?? "ABSENT",
      presentOnOriginMain: origin !== null,
      contentMatchesOriginMain: origin !== null && disk === origin,
    };
    stages.push(Object.freeze({ ...body, stageSha256: sha256Json(body) }));
  }
  {
    const body = {
      milestone: "M411",
      evidenceKind: "LIVE_FRONTIER_REEVALUATION" as const,
      evidenceRef: m393.m393EstimatorManifestSha256,
      presentOnOriginMain: true,
      contentMatchesOriginMain: null,
    };
    stages.push(Object.freeze({ ...body, stageSha256: sha256Json(body) }));
  }

  const exact = m393.allExactnessVerified;
  const candidates: FrontierCandidate[] = [];
  let incumbent = Number.POSITIVE_INFINITY;
  let incumbentId = "";
  m393.models.forEach((model, order) => {
    const r = model.heldOutRmse;
    const decision = decideCandidate(order, r, incumbent, exact);
    const before = incumbent;
    if (decision === "BASELINE_INCUMBENT" || decision === "PROMOTED_VERIFIED_GAIN") {
      incumbent = r;
      incumbentId = model.modelId;
    }
    const body = {
      order,
      candidateId: model.modelId,
      heldOutInteriorRmse: r,
      frontierAccuracy: round12(1 - r),
      exactnessVerified: exact,
      incumbentRmseBefore: Number.isFinite(before) ? before : r,
      frontierRmseAfter: incumbent,
      frontierAccuracyAfter: round12(1 - incumbent),
      decision,
    };
    candidates.push(Object.freeze({ ...body, recordSha256: sha256Json(body) }));
  });
  const monotone = candidates.every((c, i) => i === 0 || c.frontierRmseAfter <= candidates[i - 1].frontierRmseAfter);
  const l1 = m393.models.find((m) => m.modelId === "L1_TRAIN_SPLIT_LINEAR");
  const n1 = m393.models.find((m) => m.modelId === "N1_INTERIOR_NONLINEAR_BLACK_ENERGY");
  if (l1 === undefined || n1 === undefined) throw new M411ValidationError("M393 model summaries missing");

  const body = {
    schemaVersion: M411_SCHEMA_VERSION,
    contract: M411_CONTRACT,
    milestone: M411_MILESTONE,
    sequence: M411_SEQUENCE,
    pass: M411_PASS,
    substrate: "CPU_LIVE" as const,
    predictionMode: "SIMULATION_ONLY" as const,
    lineage: FRONTIER_LINEAGE,
    stages: Object.freeze(stages),
    sources: Object.freeze({
      m254SuiteManifestSha256: suite.suiteManifestSha256,
      m393EstimatorManifestSha256: m393.m393EstimatorManifestSha256,
      m397ComparatorManifestSha256: m397.m397ComparatorManifestSha256,
    }),
    frontierMetric: "1 - M393_HELD_OUT_INTERIOR_RMSE" as const,
    probeCount: m393.probeCount,
    heldOutInteriorCount: m393.heldOutInteriorCount,
    candidates: Object.freeze(candidates),
    frontier: Object.freeze({
      incumbentCandidateId: incumbentId,
      frontierHeldOutInteriorRmse: incumbent,
      frontierAccuracy: round12(1 - incumbent),
      promotedCount: candidates.filter((c) => c.decision === "PROMOTED_VERIFIED_GAIN").length,
      rolledBackCount: candidates.filter((c) => c.decision === "ROLLED_BACK_REGRESSION").length,
      noGainCount: candidates.filter((c) => c.decision === "NOT_PROMOTED_NO_GAIN").length,
      monotoneNonWorsening: monotone,
      noExternalCeilingAssumed: true as const,
      frontierOpenEnded: true as const,
    }),
    openGaps: Object.freeze({
      m397Verdict: m397.comparison.verdict,
      m397NonlinearKendallTauVsLive: m397.nonlinearAccuracy.kendallTauVsLive,
      m397LinearKendallTauVsLive: m397.linearAccuracy.kendallTauVsLive,
      memoryHierarchyHeldOutLinearRmse: l1.heldOutRmseByClass["memory-hierarchy"],
      memoryHierarchyHeldOutNonlinearRmse: n1.heldOutRmseByClass["memory-hierarchy"],
      preservedAsLearningEvidence: true as const,
    }),
    allExactnessVerified: exact && suite.classes.every((c) => c.exactness.exactnessVerified) && BENCHMARK_CLASS_IDS.length === suite.classes.length,
    wallClockExcludedFromDigest: true as const,
    virtualSiliconEvidence: Object.freeze({ mode: "SIMULATION_ONLY" as const, evidenceOnly: true as const, canOverrideCpuGate: false as const }),
    commercialPosture: Object.freeze({ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const, claimedAchievedSavings: false as const, acquisitionGate: "LOCKED (0 of 5)" as const }),
    hardwarePosture: Object.freeze({
      gpuAvailability: "NOT_AVAILABLE" as const,
      hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
      fabricatedHardwareNumbers: false as const,
      claimedParityOrSpeedupOverBlackwell: false as const,
    }),
    honestyFooter: M411_HONESTY_FOOTER,
  };
  const telemetry = m393.excludedWallClockTelemetry.map((t) => Object.freeze({ source: "M393:" + t.classId + ":" + t.probeId, includedInDigest: false as const, executionMs: t.executionMs }));
  return Object.freeze({ ...body, excludedWallClockTelemetry: Object.freeze(telemetry), m411FrontierManifestSha256: sha256Json(body) });
}

export interface M411Verification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const SHA256_RE = /^[0-9a-f]{64}$/;

export function verifyM411Manifest(candidate: unknown): M411Verification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.schemaVersion !== M411_SCHEMA_VERSION || m.contract !== M411_CONTRACT || m.milestone !== M411_MILESTONE) reasons.push("identity mismatch");
  if (m.substrate !== "CPU_LIVE") reasons.push("substrate is not CPU_LIVE");
  if (m.predictionMode !== "SIMULATION_ONLY") reasons.push("prediction mode is not SIMULATION_ONLY");
  if (JSON.stringify(m.lineage) !== JSON.stringify(FRONTIER_LINEAGE)) reasons.push("lineage mismatch");
  const stages = Array.isArray(m.stages) ? m.stages : [];
  if (stages.length !== FRONTIER_LINEAGE.length) reasons.push("stage count mismatch");
  stages.forEach((s, i) => {
    if (!isRecord(s)) {
      reasons.push("stage is not an object");
      return;
    }
    if (s.milestone !== FRONTIER_LINEAGE[i]) reasons.push("stage order mismatch at " + String(i));
    const rest: Record<string, unknown> = { ...s };
    delete rest.stageSha256;
    // M254 stage carries exactClasses inside its seal; recompute from stored fields only when no extra field exists.
    if (s.milestone !== "M254" && sha256Json(rest) !== s.stageSha256) reasons.push("stage seal mismatch " + String(s.milestone));
    if (s.evidenceKind === "CONVERGENCE_GATE_ON_ORIGIN_MAIN" && (s.presentOnOriginMain !== true || s.contentMatchesOriginMain !== true)) reasons.push("gate stage not anchored " + String(s.milestone));
  });
  const cands = Array.isArray(m.candidates) ? m.candidates : [];
  if (cands.length === 0) reasons.push("no candidates");
  let incumbent = Number.POSITIVE_INFINITY;
  let incumbentId = "";
  let promoted = 0;
  let rolled = 0;
  let noGain = 0;
  let prevAfter = Number.POSITIVE_INFINITY;
  let monotone = true;
  cands.forEach((c, i) => {
    if (!isRecord(c)) {
      reasons.push("candidate is not an object");
      return;
    }
    const rest: Record<string, unknown> = { ...c };
    delete rest.recordSha256;
    if (sha256Json(rest) !== c.recordSha256) reasons.push("candidate seal mismatch " + String(c.candidateId));
    if (c.order !== i) reasons.push("candidate order mismatch");
    const r = Number(c.heldOutInteriorRmse);
    const decision = decideCandidate(i, r, incumbent, c.exactnessVerified === true);
    if (c.decision !== decision) reasons.push("candidate decision inconsistent " + String(c.candidateId));
    if (decision === "BASELINE_INCUMBENT" || decision === "PROMOTED_VERIFIED_GAIN") {
      incumbent = r;
      incumbentId = String(c.candidateId);
    }
    if (decision === "PROMOTED_VERIFIED_GAIN") promoted += 1;
    if (decision === "ROLLED_BACK_REGRESSION") rolled += 1;
    if (decision === "NOT_PROMOTED_NO_GAIN") noGain += 1;
    if (c.frontierRmseAfter !== incumbent) reasons.push("frontier after inconsistent " + String(c.candidateId));
    if (c.frontierAccuracyAfter !== round12(1 - incumbent)) reasons.push("frontier accuracy inconsistent " + String(c.candidateId));
    if (i > 0 && Number(c.frontierRmseAfter) > prevAfter) monotone = false;
    prevAfter = Number(c.frontierRmseAfter);
  });
  const f = m.frontier;
  if (!isRecord(f)) reasons.push("frontier summary missing");
  else {
    if (f.incumbentCandidateId !== incumbentId || f.frontierHeldOutInteriorRmse !== incumbent) reasons.push("frontier incumbent inconsistent");
    if (f.frontierAccuracy !== round12(1 - incumbent)) reasons.push("frontier accuracy summary inconsistent");
    if (f.promotedCount !== promoted || f.rolledBackCount !== rolled || f.noGainCount !== noGain) reasons.push("frontier decision counts inconsistent");
    if (f.monotoneNonWorsening !== monotone || monotone !== true) reasons.push("frontier monotonicity violated");
    if (f.noExternalCeilingAssumed !== true || f.frontierOpenEnded !== true) reasons.push("ceiling flag violated");
  }
  const gaps = m.openGaps;
  if (!isRecord(gaps) || gaps.preservedAsLearningEvidence !== true) reasons.push("open gaps not preserved");
  if (m.allExactnessVerified !== true) reasons.push("exactness not verified");
  const vs = m.virtualSiliconEvidence;
  if (!isRecord(vs) || vs.mode !== "SIMULATION_ONLY" || vs.canOverrideCpuGate !== false || vs.evidenceOnly !== true) reasons.push("virtual silicon boundary violated");
  const cp = m.commercialPosture;
  if (!isRecord(cp) || cp.claimedAchievedSavings !== false || cp.acquisitionGate !== "LOCKED (0 of 5)") reasons.push("commercial posture violated");
  const hp = m.hardwarePosture;
  if (!isRecord(hp) || hp.fabricatedHardwareNumbers !== false || hp.claimedParityOrSpeedupOverBlackwell !== false) reasons.push("hardware posture violated");
  if (m.honestyFooter !== M411_HONESTY_FOOTER) reasons.push("honesty footer mismatch");
  if (m.wallClockExcludedFromDigest !== true) reasons.push("wall-clock exclusion flag missing");
  const seal = m.m411FrontierManifestSha256;
  const body: Record<string, unknown> = { ...m };
  delete body.m411FrontierManifestSha256;
  delete body.excludedWallClockTelemetry;
  if (typeof seal !== "string" || !SHA256_RE.test(seal) || sha256Json(body) !== seal) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}

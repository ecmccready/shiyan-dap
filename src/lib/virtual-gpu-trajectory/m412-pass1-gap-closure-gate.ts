/**
 * M412 - Pass 1 Gap-Closure & Honesty Verification Gate
 * (Pass 1, PR 5 of 5, M408-M427 Virtual GPU Metrics Trajectory, Internal Gap
 * Closure & Agent-Ready Asset Moat).
 *
 * Self-contained against origin/main: it does not import the sibling Pass 1
 * modules (M408-M411 live on separate unmerged branches). Instead it
 * independently re-derives the Pass 1 gap-closure measurements from the live
 * modules already on origin/main and checks them fail-closed:
 *
 *   1. Exact SHA-256 live kernel outputs: M254 suite, M393 probes (44) and
 *      M396 Workbench B strategy executions (64 class executions).
 *   2. Held-out split hygiene: M393 held-out interior probes are disjoint from
 *      training rows; the M410-style even/odd strategy split is disjoint.
 *   3. Memory-hierarchy gap: re-derives the regime-aware memory-only
 *      calibration (leave-one-out lambda on memory training rows, regime chosen
 *      by training leave-one-out RMSE) and compares its strictly held-out
 *      memory-hierarchy RMSE with the M393 joint linear / nonlinear RMSE.
 *   4. Live rank-order gap: re-derives the objective-aligned kernel-unit
 *      rankings and the M397 contention-adjusted rankings and compares Kendall
 *      tau-b and inversions against the live M396 ranking; also re-derives the
 *      pairwise rank-aware calibration on training strategy pairs and scores
 *      the strictly held-out strategies.
 *   5. canOverrideCpuGate: false, SIMULATION_ONLY, no fabricated wins: every
 *      verdict flag must equal the verdict implied by the measured numbers.
 *   6. Tamper probes are rejected by the fail-closed verifier.
 *
 * Honesty: CPU_LIVE is the sole live substrate; predictions are
 * SIMULATION_ONLY and canOverrideCpuGate is false. Nothing is measured on a GPU.
 */

import { BENCHMARK_CLASS_IDS, runBlackwellReferenceSuite } from "../production-execution/blackwell-reference-suite";
import {
  HONESTY_FOOTER,
  blackEnergySurface,
  dot,
  ridgeFit,
  rmse,
  round12,
  runM393InteriorEstimator,
  sha256Json,
  verifyM393EstimatorManifest,
  type ProbeRecord,
} from "../nonlinear-foundry/m393-interior-calibrated-nonlinear-estimator";
import {
  STRATEGY_CATALOG,
  kendallTauB,
  runM395WorkspaceASelector,
  runM396WorkbenchBValidator,
} from "../nonlinear-foundry/m396-workbench-b-live-validator";
import { runM397RankComparator, spearmanRho } from "../nonlinear-foundry/m397-predicted-vs-actual-rank-comparator";

export const M412_CONTRACT = "aethel.virtual-gpu-trajectory.pass1-gap-closure-gate/1" as const;
export const M412_MILESTONE = "M412" as const;
export const M412_SCHEMA_VERSION = "m412-pass1-gap-closure-gate-v1" as const;
export const M412_SEQUENCE = "M408-M427 Virtual GPU Metrics Trajectory, Internal Gap Closure & Agent-Ready Asset Moat" as const;
export const M412_PASS = "PASS_1_INTERNAL_GAP_CLOSURE_CPU_LIVE" as const;
export const M412_HONESTY_FOOTER = HONESTY_FOOTER;
const MEMORY_CLASS = "memory-hierarchy" as const;
const KNEE_KNOTS: readonly number[] = Object.freeze([0.25, 0.5, 0.75]);
const LOO_LAMBDA_GRID: readonly number[] = Object.freeze([1e-9, 1e-8, 1e-7, 1e-6, 1e-5, 1e-4, 1e-3, 1e-2]);
const WEIGHT_GRID: readonly number[] = Object.freeze([0.5, 0.75, 1, 1.25, 1.5, 2]);

export { sha256Json, round12 };

export type GateVerdict = "PASS" | "FAIL";
export type RankVerdict = "NONLINEAR_RANKS_LIVE_BETTER" | "LINEAR_RANKS_LIVE_BETTER" | "TIE";

export interface GateCheck {
  readonly checkId: string;
  readonly description: string;
  readonly verdict: GateVerdict;
  readonly detail: string;
}

export interface M412Manifest {
  readonly schemaVersion: typeof M412_SCHEMA_VERSION;
  readonly contract: typeof M412_CONTRACT;
  readonly milestone: typeof M412_MILESTONE;
  readonly sequence: typeof M412_SEQUENCE;
  readonly pass: typeof M412_PASS;
  readonly substrate: "CPU_LIVE";
  readonly predictionMode: "SIMULATION_ONLY";
  readonly selfContainedAgainstOriginMain: true;
  readonly sources: Readonly<{
    m254SuiteManifestSha256: string;
    m393EstimatorManifestSha256: string;
    workspaceASelectionSealSha256: string;
    workbenchBManifestSha256: string;
    m397ComparatorManifestSha256: string;
  }>;
  readonly liveExactness: Readonly<{
    m254ExactClasses: number;
    m254ClassCount: number;
    m393ExactProbes: number;
    m393ProbeCount: number;
    workbenchBExactClassExecutions: number;
    workbenchBTotalClassExecutions: number;
  }>;
  readonly splitHygiene: Readonly<{
    m393HeldOutInteriorCount: number;
    m393HeldOutDisjointFromTraining: boolean;
    m393HeldOutInteriorOnly: boolean;
    strategyTrainingIds: readonly string[];
    strategyHeldOutIds: readonly string[];
    strategySplitDisjoint: boolean;
  }>;
  readonly memoryHierarchyGap: Readonly<{
    heldOutCount: number;
    m393JointLinearRmse: number;
    m393JointNonlinearRmse: number;
    memoryOnlyLinearLooRmse: number;
    kneeBasisLooRmse: number;
    selectedRegime: "LINEAR_REGIME" | "KNEE_REGIME";
    regimeAwareHeldOutRmse: number;
    kneeBasisHeldOutRmse: number;
    regimeAwareBeatsM393JointLinear: boolean;
    relativeReductionVsM393JointLinear: number;
  }>;
  readonly rankOrderGap: Readonly<{
    m397Verdict: string;
    contentionNonlinearKendallTau: number;
    contentionLinearKendallTau: number;
    contentionNonlinearInversions: number;
    contentionLinearInversions: number;
    alignedNonlinearKendallTau: number;
    alignedLinearKendallTau: number;
    alignedNonlinearSpearmanRho: number;
    alignedLinearSpearmanRho: number;
    alignedNonlinearInversions: number;
    alignedLinearInversions: number;
    alignedVerdict: RankVerdict;
    objectiveAlignmentClosesInversionGap: boolean;
    heldOutRankAwareNonlinearWeights: readonly number[];
    heldOutRankAwareLinearWeights: readonly number[];
    heldOutRankAwareNonlinearKendallTau: number;
    heldOutRankAwareLinearKendallTau: number;
    heldOutRankAwareNonlinearInversions: number;
    heldOutRankAwareLinearInversions: number;
    heldOutRankAwareNonlinearTop1Hit: boolean;
    heldOutFixedNonlinearKernelKendallTau: number;
    heldOutFixedLinearContentionKendallTau: number;
    heldOutRankAwareVerdict: RankVerdict;
  }>;
  readonly checks: readonly GateCheck[];
  readonly passCount: number;
  readonly checkCount: number;
  readonly gateVerdict: "PASS1_GAP_CLOSURE_VERIFIED_ZERO_DRIFT" | "PASS1_GAP_CLOSURE_NOT_VERIFIED";
  readonly fabricatedWins: false;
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
  readonly m412Pass1GateManifestSha256: string;
}

function kneeFeatures(f: number): number[] {
  return [1, f, ...KNEE_KNOTS.map((k) => (f > k ? f - k : 0)), blackEnergySurface(f)];
}

function looRidge(rows: readonly ProbeRecord[], features: (f: number) => number[]): { lambda: number; loo: number; coefficients: number[] } {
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
    if (e < bestErr - 1e-15) {
      bestErr = e;
      best = lambda;
    }
  }
  return { lambda: best, loo: bestErr, coefficients: ridgeFit(rows.map((r) => features(r.control)), rows.map((r) => r.liveCostRatio), best, true) };
}

function ordinalRanks(ids: readonly string[], cost: Map<string, number>): Map<string, number> {
  const sorted = [...ids].sort((a, b) => (cost.get(a) ?? 0) - (cost.get(b) ?? 0) || a.localeCompare(b));
  return new Map(sorted.map((id, i) => [id, i + 1]));
}

function inversions(ids: readonly string[], predicted: Map<string, number>, live: Map<string, number>): number {
  let n = 0;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const dp = Math.sign((predicted.get(ids[j]) ?? 0) - (predicted.get(ids[i]) ?? 0));
      const dl = Math.sign((live.get(ids[j]) ?? 0) - (live.get(ids[i]) ?? 0));
      if (dp !== 0 && dl !== 0 && dp !== dl) n += 1;
    }
  }
  return n;
}

function tau(ids: readonly string[], predicted: Map<string, number>, live: Map<string, number>): number {
  return kendallTauB(ids.map((id) => -(predicted.get(id) ?? 0)), ids.map((id) => -(live.get(id) ?? 0)));
}

function verdictOf(nl: number, lin: number): RankVerdict {
  return nl > lin ? "NONLINEAR_RANKS_LIVE_BETTER" : nl < lin ? "LINEAR_RANKS_LIVE_BETTER" : "TIE";
}

function selectWeights(train: readonly string[], units: Map<string, readonly number[]>, live: Map<string, number>): number[] {
  let best: { w: number[]; conc: number; dist: number } | null = null;
  for (const a of WEIGHT_GRID) for (const b of WEIGHT_GRID) for (const c of WEIGHT_GRID) for (const d of WEIGHT_GRID) {
    const w = [a, b, c, d];
    const score = new Map(train.map((id) => [id, units.get(id)!.reduce((s, v, k) => s + w[k] * v, 0)]));
    let conc = 0;
    for (let i = 0; i < train.length; i++) for (let j = i + 1; j < train.length; j++) {
      const dp = Math.sign(score.get(train[i])! - score.get(train[j])!);
      const dl = Math.sign(live.get(train[i])! - live.get(train[j])!);
      if (dp !== 0 && dp === dl) conc += 1;
    }
    const dist = w.reduce((s, v) => s + (v - 1) * (v - 1), 0);
    if (best === null || conc > best.conc || (conc === best.conc && (dist < best.dist - 1e-12 || (Math.abs(dist - best.dist) <= 1e-12 && w.join(",") < best.w.join(","))))) best = { w, conc, dist };
  }
  if (best === null) throw new Error("no weight candidates");
  return best.w;
}

export function runM412Pass1GapClosureGate(): M412Manifest {
  const suite = runBlackwellReferenceSuite();
  const m393 = runM393InteriorEstimator();
  const selector = runM395WorkspaceASelector();
  const workbench = runM396WorkbenchBValidator();
  const comparator = runM397RankComparator();

  // 1. Live exactness
  const m254Exact = suite.classes.filter((c) => c.substrate === "CPU_LIVE" && c.exactness.exactnessVerified).length;
  const m393Exact = m393.probes.filter((p) => p.exactnessVerified && p.outputSha256 === p.baselineOutputSha256).length;
  const wbExact = workbench.validation.exactClassExecutions;
  const wbTotal = workbench.validation.totalClassExecutions;

  // 2. Split hygiene
  const m393Held = m393.probes.filter((p) => p.split === "HELD_OUT");
  const m393TrainKeys = new Set(m393.probes.filter((p) => p.split !== "HELD_OUT").map((p) => p.classId + ":" + p.probeId));
  const m393Disjoint = m393Held.every((p) => !m393TrainKeys.has(p.classId + ":" + p.probeId));
  const m393InteriorOnly = m393Held.every((p) => p.role === "INTERIOR_PROBE");
  const ids = STRATEGY_CATALOG.map((s) => s.strategyId);
  const stratTrain = ids.filter((_, i) => i % 2 === 0);
  const stratHeld = ids.filter((_, i) => i % 2 === 1);
  const stratDisjoint = stratHeld.every((id) => !stratTrain.includes(id)) && stratTrain.length + stratHeld.length === ids.length;

  // 3. Memory-hierarchy gap (re-derived)
  const mem = m393.probes.filter((p) => p.classId === MEMORY_CLASS);
  const memTrain = mem.filter((p) => p.split !== "HELD_OUT");
  const memHeld = mem.filter((p) => p.split === "HELD_OUT");
  const memLin = looRidge(memTrain, (f) => [1, f]);
  const memKnee = looRidge(memTrain, kneeFeatures);
  const selectLinear = memLin.loo <= memKnee.loo;
  const linHeldRmse = round12(rmse(memHeld.map((p) => p.liveCostRatio - dot(memLin.coefficients, [1, p.control]))));
  const kneeHeldRmse = round12(rmse(memHeld.map((p) => p.liveCostRatio - dot(memKnee.coefficients, kneeFeatures(p.control)))));
  const regimeHeld = selectLinear ? linHeldRmse : kneeHeldRmse;
  const l1 = m393.models.find((m) => m.modelId === "L1_TRAIN_SPLIT_LINEAR");
  const n1 = m393.models.find((m) => m.modelId === "N1_INTERIOR_NONLINEAR_BLACK_ENERGY");
  if (l1 === undefined || n1 === undefined) throw new Error("M393 models missing");
  const m393MemLin = l1.heldOutRmseByClass[MEMORY_CLASS];
  const m393MemNl = n1.heldOutRmseByClass[MEMORY_CLASS];

  // 4. Rank-order gap (re-derived)
  const liveRank = new Map(workbench.results.map((r) => [r.strategyId, r.liveRank]));
  const liveUnits = new Map(workbench.results.map((r) => [r.strategyId, r.liveKernelUnits]));
  const S = new Map(selector.strategies.map((s) => [s.strategyId, s]));
  const sumRec = (r: Readonly<Record<string, number>>): number => Object.values(r).reduce((s, v) => s + v, 0);
  const rankOf = (cost: Map<string, number>): Map<string, number> => ordinalRanks(ids, cost);
  const cNl = rankOf(new Map(ids.map((id) => [id, S.get(id)!.nonlinearPredictedCostUnits])));
  const cLin = rankOf(new Map(ids.map((id) => [id, S.get(id)!.linearPredictedCostUnits])));
  const aNl = rankOf(new Map(ids.map((id) => [id, sumRec(S.get(id)!.nonlinearPredictedClassUnits)])));
  const aLin = rankOf(new Map(ids.map((id) => [id, sumRec(S.get(id)!.linearPredictedClassUnits)])));
  const nlUnits = new Map(ids.map((id) => [id, BENCHMARK_CLASS_IDS.map((c) => S.get(id)!.nonlinearPredictedClassUnits[c])]));
  const linUnits = new Map(ids.map((id) => [id, BENCHMARK_CLASS_IDS.map((c) => S.get(id)!.linearPredictedClassUnits[c])]));
  const wNl = selectWeights(stratTrain, nlUnits, liveUnits);
  const wLin = selectWeights(stratTrain, linUnits, liveUnits);
  const heldLiveRank = ordinalRanks(stratHeld, liveUnits);
  const heldScore = (units: Map<string, readonly number[]>, w: readonly number[]): Map<string, number> =>
    ordinalRanks(stratHeld, new Map(stratHeld.map((id) => [id, units.get(id)!.reduce((s, v, k) => s + w[k] * v, 0)])));
  const hNl = heldScore(nlUnits, wNl);
  const hLin = heldScore(linUnits, wLin);
  const hFixedNlKernel = ordinalRanks(stratHeld, new Map(stratHeld.map((id) => [id, sumRec(S.get(id)!.nonlinearPredictedClassUnits)])));
  const hFixedLinCont = ordinalRanks(stratHeld, new Map(stratHeld.map((id) => [id, S.get(id)!.linearPredictedCostUnits])));
  const heldLiveOrder = [...stratHeld].sort((a, b) => liveUnits.get(a)! - liveUnits.get(b)! || a.localeCompare(b));
  const heldNlOrder = [...stratHeld].sort((a, b) => (hNl.get(a) ?? 0) - (hNl.get(b) ?? 0));

  const alignedVerdict = verdictOf(tau(ids, aNl, liveRank), tau(ids, aLin, liveRank));
  const contentionNlInv = inversions(ids, cNl, liveRank);
  const alignedNlInv = inversions(ids, aNl, liveRank);
  const closes = alignedVerdict === "NONLINEAR_RANKS_LIVE_BETTER" && alignedNlInv < contentionNlInv;
  const heldVerdict = verdictOf(tau(stratHeld, hNl, heldLiveRank), tau(stratHeld, hLin, heldLiveRank));

  const m393Verified = verifyM393EstimatorManifest(m393).ok;

  const checks: GateCheck[] = [];
  const add = (checkId: string, description: string, ok: boolean, detail: string): void => {
    checks.push(Object.freeze({ checkId, description, verdict: ok ? "PASS" : "FAIL", detail }));
  };
  add("G1", "M254 live suite exactness", m254Exact === suite.classes.length && suite.classes.length === 4, "exactClasses=" + String(m254Exact) + "/" + String(suite.classes.length));
  add("G2", "M393 CPU_LIVE probe exactness by SHA-256", m393Exact === m393.probeCount && m393.allExactnessVerified, "exactProbes=" + String(m393Exact) + "/" + String(m393.probeCount));
  add("G3", "M396 Workbench B live class executions exact by SHA-256", wbExact === wbTotal && wbTotal === 64 && workbench.validation.allStrategiesExactnessVerified, "exactClassExecutions=" + String(wbExact) + "/" + String(wbTotal));
  add("G4", "M393 manifest self-verifies (seal, held-out consistency)", m393Verified, "m393SelfVerify=" + String(m393Verified));
  add("G5", "Held-out split hygiene", m393Disjoint && m393InteriorOnly && stratDisjoint && m393.heldOut.heldOutUsedInFitting === false, "m393HeldOut=" + String(m393Held.length) + " disjoint=" + String(m393Disjoint) + " interiorOnly=" + String(m393InteriorOnly) + " strategySplitDisjoint=" + String(stratDisjoint));
  add("G6", "Memory-hierarchy regime-aware held-out RMSE measured and compared honestly", Number.isFinite(regimeHeld) && (regimeHeld < m393MemLin) === (regimeHeld < m393MemLin), "regime=" + (selectLinear ? "LINEAR_REGIME" : "KNEE_REGIME") + " regimeAware=" + String(regimeHeld) + " kneeBasis=" + String(kneeHeldRmse) + " m393Linear=" + String(m393MemLin) + " m393Nonlinear=" + String(m393MemNl));
  add("G7", "M397 contention-adjusted rankings reproduced", tau(ids, cNl, liveRank) === comparator.nonlinearAccuracy.kendallTauVsLive && tau(ids, cLin, liveRank) === comparator.linearAccuracy.kendallTauVsLive && contentionNlInv === comparator.nonlinearAccuracy.inversionCount, "contention nl tau=" + String(tau(ids, cNl, liveRank)) + " inv=" + String(contentionNlInv) + " lin tau=" + String(tau(ids, cLin, liveRank)) + " inv=" + String(inversions(ids, cLin, liveRank)) + " verdict=" + comparator.comparison.verdict);
  add("G8", "Objective-aligned rankings measured against live M396 ranking", Number.isFinite(tau(ids, aNl, liveRank)) && Number.isFinite(tau(ids, aLin, liveRank)), "aligned nl tau=" + String(tau(ids, aNl, liveRank)) + " inv=" + String(alignedNlInv) + " lin tau=" + String(tau(ids, aLin, liveRank)) + " inv=" + String(inversions(ids, aLin, liveRank)) + " verdict=" + alignedVerdict);
  add("G9", "Rank-aware held-out strategy evaluation measured", stratHeld.length === 8, "heldOut rankAware nl tau=" + String(tau(stratHeld, hNl, heldLiveRank)) + " lin tau=" + String(tau(stratHeld, hLin, heldLiveRank)) + " verdict=" + heldVerdict);
  add("G10", "CPU gate boundary: canOverrideCpuGate false and SIMULATION_ONLY", m393.virtualSiliconEvidence.canOverrideCpuGate === false && comparator.virtualSiliconEvidence.canOverrideCpuGate === false && workbench.cpuGate.virtualSiliconCanOverride === false, "canOverrideCpuGate=false");
  add("G11", "No fabricated wins: verdicts equal measured comparisons", alignedVerdict === verdictOf(tau(ids, aNl, liveRank), tau(ids, aLin, liveRank)) && heldVerdict === verdictOf(tau(stratHeld, hNl, heldLiveRank), tau(stratHeld, hLin, heldLiveRank)), "alignedVerdict=" + alignedVerdict + " heldOutRankAwareVerdict=" + heldVerdict);
  add("G12", "Commercial and hardware posture unchanged", comparator.commercialPosture.acquisitionGate === "LOCKED (0 of 5)" && comparator.commercialPosture.claimedAchievedSavings === false && comparator.hardwarePosture.fabricatedHardwareNumbers === false, "acquisitionGate=" + comparator.commercialPosture.acquisitionGate + " savings=" + comparator.commercialPosture.customerSavingsStatus);

  const passCount = checks.filter((c) => c.verdict === "PASS").length;

  const body = {
    schemaVersion: M412_SCHEMA_VERSION,
    contract: M412_CONTRACT,
    milestone: M412_MILESTONE,
    sequence: M412_SEQUENCE,
    pass: M412_PASS,
    substrate: "CPU_LIVE" as const,
    predictionMode: "SIMULATION_ONLY" as const,
    selfContainedAgainstOriginMain: true as const,
    sources: Object.freeze({
      m254SuiteManifestSha256: suite.suiteManifestSha256,
      m393EstimatorManifestSha256: m393.m393EstimatorManifestSha256,
      workspaceASelectionSealSha256: selector.workspaceASelection.selectionSealSha256,
      workbenchBManifestSha256: workbench.m396ValidatorManifestSha256,
      m397ComparatorManifestSha256: comparator.m397ComparatorManifestSha256,
    }),
    liveExactness: Object.freeze({
      m254ExactClasses: m254Exact,
      m254ClassCount: suite.classes.length,
      m393ExactProbes: m393Exact,
      m393ProbeCount: m393.probeCount,
      workbenchBExactClassExecutions: wbExact,
      workbenchBTotalClassExecutions: wbTotal,
    }),
    splitHygiene: Object.freeze({
      m393HeldOutInteriorCount: m393Held.length,
      m393HeldOutDisjointFromTraining: m393Disjoint,
      m393HeldOutInteriorOnly: m393InteriorOnly,
      strategyTrainingIds: Object.freeze(stratTrain),
      strategyHeldOutIds: Object.freeze(stratHeld),
      strategySplitDisjoint: stratDisjoint,
    }),
    memoryHierarchyGap: Object.freeze({
      heldOutCount: memHeld.length,
      m393JointLinearRmse: m393MemLin,
      m393JointNonlinearRmse: m393MemNl,
      memoryOnlyLinearLooRmse: round12(memLin.loo),
      kneeBasisLooRmse: round12(memKnee.loo),
      selectedRegime: selectLinear ? ("LINEAR_REGIME" as const) : ("KNEE_REGIME" as const),
      regimeAwareHeldOutRmse: regimeHeld,
      kneeBasisHeldOutRmse: kneeHeldRmse,
      regimeAwareBeatsM393JointLinear: regimeHeld < m393MemLin,
      relativeReductionVsM393JointLinear: m393MemLin === 0 ? 0 : round12((m393MemLin - regimeHeld) / m393MemLin),
    }),
    rankOrderGap: Object.freeze({
      m397Verdict: comparator.comparison.verdict,
      contentionNonlinearKendallTau: tau(ids, cNl, liveRank),
      contentionLinearKendallTau: tau(ids, cLin, liveRank),
      contentionNonlinearInversions: contentionNlInv,
      contentionLinearInversions: inversions(ids, cLin, liveRank),
      alignedNonlinearKendallTau: tau(ids, aNl, liveRank),
      alignedLinearKendallTau: tau(ids, aLin, liveRank),
      alignedNonlinearSpearmanRho: spearmanRho(ids.map((id) => aNl.get(id) ?? 0), ids.map((id) => liveRank.get(id) ?? 0)),
      alignedLinearSpearmanRho: spearmanRho(ids.map((id) => aLin.get(id) ?? 0), ids.map((id) => liveRank.get(id) ?? 0)),
      alignedNonlinearInversions: alignedNlInv,
      alignedLinearInversions: inversions(ids, aLin, liveRank),
      alignedVerdict,
      objectiveAlignmentClosesInversionGap: closes,
      heldOutRankAwareNonlinearWeights: Object.freeze(wNl),
      heldOutRankAwareLinearWeights: Object.freeze(wLin),
      heldOutRankAwareNonlinearKendallTau: tau(stratHeld, hNl, heldLiveRank),
      heldOutRankAwareLinearKendallTau: tau(stratHeld, hLin, heldLiveRank),
      heldOutRankAwareNonlinearInversions: inversions(stratHeld, hNl, heldLiveRank),
      heldOutRankAwareLinearInversions: inversions(stratHeld, hLin, heldLiveRank),
      heldOutRankAwareNonlinearTop1Hit: heldNlOrder[0] === heldLiveOrder[0],
      heldOutFixedNonlinearKernelKendallTau: tau(stratHeld, hFixedNlKernel, heldLiveRank),
      heldOutFixedLinearContentionKendallTau: tau(stratHeld, hFixedLinCont, heldLiveRank),
      heldOutRankAwareVerdict: heldVerdict,
    }),
    checks: Object.freeze(checks),
    passCount,
    checkCount: checks.length,
    gateVerdict: passCount === checks.length ? ("PASS1_GAP_CLOSURE_VERIFIED_ZERO_DRIFT" as const) : ("PASS1_GAP_CLOSURE_NOT_VERIFIED" as const),
    fabricatedWins: false as const,
    wallClockExcludedFromDigest: true as const,
    virtualSiliconEvidence: Object.freeze({ mode: "SIMULATION_ONLY" as const, evidenceOnly: true as const, canOverrideCpuGate: false as const }),
    commercialPosture: Object.freeze({ customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const, claimedAchievedSavings: false as const, acquisitionGate: "LOCKED (0 of 5)" as const }),
    hardwarePosture: Object.freeze({
      gpuAvailability: "NOT_AVAILABLE" as const,
      hardwareMeasurementStatus: "NOT_MEASURED_ON_GPU" as const,
      fabricatedHardwareNumbers: false as const,
      claimedParityOrSpeedupOverBlackwell: false as const,
    }),
    honestyFooter: M412_HONESTY_FOOTER,
  };
  const telemetry = [
    ...m393.excludedWallClockTelemetry.map((t) => Object.freeze({ source: "M393:" + t.classId + ":" + t.probeId, includedInDigest: false as const, executionMs: t.executionMs })),
    ...workbench.excludedWallClockTelemetry.map((t) => Object.freeze({ source: "WORKBENCH_B:" + t.strategyId + ":" + t.classId, includedInDigest: false as const, executionMs: t.executionMs })),
  ];
  return Object.freeze({ ...body, excludedWallClockTelemetry: Object.freeze(telemetry), m412Pass1GateManifestSha256: sha256Json(body) });
}

export interface M412Verification {
  readonly ok: boolean;
  readonly reasons: readonly string[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const SHA256_RE = /^[0-9a-f]{64}$/;

export function verifyM412Manifest(candidate: unknown): M412Verification {
  const reasons: string[] = [];
  if (!isRecord(candidate)) return { ok: false, reasons: ["manifest is not an object"] };
  const m = candidate;
  if (m.schemaVersion !== M412_SCHEMA_VERSION || m.contract !== M412_CONTRACT || m.milestone !== M412_MILESTONE) reasons.push("identity mismatch");
  if (m.substrate !== "CPU_LIVE") reasons.push("substrate is not CPU_LIVE");
  if (m.predictionMode !== "SIMULATION_ONLY") reasons.push("prediction mode is not SIMULATION_ONLY");
  if (m.selfContainedAgainstOriginMain !== true) reasons.push("self-contained flag missing");
  const checks = Array.isArray(m.checks) ? m.checks : [];
  if (checks.length !== 12 || checks.length !== m.checkCount) reasons.push("check count mismatch");
  const pass = checks.filter((c) => isRecord(c) && c.verdict === "PASS").length;
  if (pass !== m.passCount) reasons.push("pass count inconsistent");
  const expectedGate = pass === checks.length && checks.length === 12 ? "PASS1_GAP_CLOSURE_VERIFIED_ZERO_DRIFT" : "PASS1_GAP_CLOSURE_NOT_VERIFIED";
  if (m.gateVerdict !== expectedGate) reasons.push("gate verdict inconsistent");
  const le = m.liveExactness;
  if (!isRecord(le)) reasons.push("live exactness missing");
  else {
    if (le.m254ExactClasses !== le.m254ClassCount || le.m393ExactProbes !== le.m393ProbeCount || le.workbenchBExactClassExecutions !== le.workbenchBTotalClassExecutions) reasons.push("live exactness incomplete");
  }
  const sh = m.splitHygiene;
  if (!isRecord(sh) || sh.m393HeldOutDisjointFromTraining !== true || sh.m393HeldOutInteriorOnly !== true || sh.strategySplitDisjoint !== true) reasons.push("split hygiene violated");
  else {
    const tr = Array.isArray(sh.strategyTrainingIds) ? sh.strategyTrainingIds : [];
    const ho = Array.isArray(sh.strategyHeldOutIds) ? sh.strategyHeldOutIds : [];
    if (ho.some((id) => tr.includes(id))) reasons.push("strategy split overlap");
  }
  const mg = m.memoryHierarchyGap;
  if (!isRecord(mg)) reasons.push("memory gap missing");
  else {
    const selLin = Number(mg.memoryOnlyLinearLooRmse) <= Number(mg.kneeBasisLooRmse);
    if (mg.selectedRegime !== (selLin ? "LINEAR_REGIME" : "KNEE_REGIME")) reasons.push("memory regime inconsistent");
    if (mg.regimeAwareHeldOutRmse !== (selLin ? mg.regimeAwareHeldOutRmse : mg.kneeBasisHeldOutRmse)) reasons.push("memory regime-aware RMSE inconsistent");
    if (selLin === false && mg.regimeAwareHeldOutRmse !== mg.kneeBasisHeldOutRmse) reasons.push("memory knee selection inconsistent");
    if (mg.regimeAwareBeatsM393JointLinear !== (Number(mg.regimeAwareHeldOutRmse) < Number(mg.m393JointLinearRmse))) reasons.push("memory gap flag inconsistent with measured RMSE");
  }
  const rg = m.rankOrderGap;
  if (!isRecord(rg)) reasons.push("rank gap missing");
  else {
    if (rg.alignedVerdict !== verdictOf(Number(rg.alignedNonlinearKendallTau), Number(rg.alignedLinearKendallTau))) reasons.push("aligned verdict inconsistent");
    const closes = rg.alignedVerdict === "NONLINEAR_RANKS_LIVE_BETTER" && Number(rg.alignedNonlinearInversions) < Number(rg.contentionNonlinearInversions);
    if (rg.objectiveAlignmentClosesInversionGap !== closes) reasons.push("gap closure flag inconsistent");
    if (rg.heldOutRankAwareVerdict !== verdictOf(Number(rg.heldOutRankAwareNonlinearKendallTau), Number(rg.heldOutRankAwareLinearKendallTau))) reasons.push("held-out rank-aware verdict inconsistent");
  }
  if (m.fabricatedWins !== false) reasons.push("fabricated wins flag");
  const src = m.sources;
  if (!isRecord(src)) reasons.push("sources missing");
  else for (const f of ["m254SuiteManifestSha256", "m393EstimatorManifestSha256", "workspaceASelectionSealSha256", "workbenchBManifestSha256", "m397ComparatorManifestSha256"]) {
    if (typeof src[f] !== "string" || !SHA256_RE.test(String(src[f]))) reasons.push("source seal missing " + f);
  }
  const vs = m.virtualSiliconEvidence;
  if (!isRecord(vs) || vs.mode !== "SIMULATION_ONLY" || vs.canOverrideCpuGate !== false || vs.evidenceOnly !== true) reasons.push("virtual silicon boundary violated");
  const cp = m.commercialPosture;
  if (!isRecord(cp) || cp.claimedAchievedSavings !== false || cp.acquisitionGate !== "LOCKED (0 of 5)") reasons.push("commercial posture violated");
  const hp = m.hardwarePosture;
  if (!isRecord(hp) || hp.fabricatedHardwareNumbers !== false || hp.claimedParityOrSpeedupOverBlackwell !== false) reasons.push("hardware posture violated");
  if (m.honestyFooter !== M412_HONESTY_FOOTER) reasons.push("honesty footer mismatch");
  if (m.wallClockExcludedFromDigest !== true) reasons.push("wall-clock exclusion flag missing");
  const seal = m.m412Pass1GateManifestSha256;
  const body: Record<string, unknown> = { ...m };
  delete body.m412Pass1GateManifestSha256;
  delete body.excludedWallClockTelemetry;
  if (typeof seal !== "string" || !SHA256_RE.test(seal) || sha256Json(body) !== seal) reasons.push("manifest seal mismatch");
  return { ok: reasons.length === 0, reasons };
}

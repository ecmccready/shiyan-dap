/**
 * M714 Payback-Aware Confirmation & Cheap Regression Guard Unified Decision Core
 * (ONE CODE PATH for dev AND held-out).
 *
 * Changes vs M713:
 *  1) Payback-aware confirmation: enter cheap multi-pair confirm ONLY when projected N=100 payback
 *     (100 * (probeMeanDiff - z * probeSe)) exceeds sunkOneTimeMs + estimatedConfirmCostMs + guard100Ms
 *     AND probe is in the uncertain band (P < 0.80). Otherwise DIRECT_DEPLOY if probe is bit-exact and
 *     clearly faster than the noise floor with positive lower bound, else SKIP_TO_BEST_FREE.
 *  2) Cheap regression guard: skip early to best-free whenever probe is not clearly faster than the
 *     noise floor (0ms confirm cost). When confirm IS entered, reuse ALL 5 paired probe samples against
 *     bestFreeCandidate (any arm) + run at most 2 extra symmetric pairs (~50-60ms, never ~320-400ms).
 *  3) Cut fixed overhead toward <=50ms amortized via lean separate kernel compile+link & zero unused
 *     FLOP-model training, WITHOUT touching calibrated m711-engine.ts (byte-identical SHA-256).
 *
 * Zero peeking: every decision uses strictly pre-decision probe samples, amortizedExperienceCoreMs,
 * and AA noiseFloorPct.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  median,
  pinCurrentHarnessToCores,
  planCoreReservation,
  runArbitraryCommandTrial,
} from "../autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { mulberry32 } from "./m686-hash";
import { verifyAnswerOutput } from "./m693-selector";
import { getM711VerifiedExperienceStore, type M711ExtractedGateInputs } from "./m711-decision-core";
import { classifyM711ShapeClass } from "./m711-experience-store";
import {
  buildM711CommandSpec,
  exactWilcoxonHodgesLehmannCiV21,
  honestTotalCostBootstrapCi,
  measureM711InterleavedPairs,
  type M711PairedSearchSample,
} from "./m711-engine";
import { M714_BUDGETS, M714_CALIBRATION_REUSE, M714_PAYBACK_CONFIRM } from "./m714-protocol";

export { exactWilcoxonHodgesLehmannCiV21, honestTotalCostBootstrapCi, measureM711InterleavedPairs };

/** Exported constant so regression tests verify both probe halves use identical waitForQuiet! */
export const M714_SYMMETRIC_PROBE_OPTIONS = {
  firstTrialWaitForQuiet: false as const,
  secondTrialWaitForQuiet: false as const,
} as const;

export function verifyM714ReusedCalibration(): {
  readonly engineSha256: string;
  readonly calibrationSha256: string;
  readonly passed: boolean;
  readonly falseWins: number;
  readonly totalChecks: number;
  readonly falseWinRatePct: number;
  readonly clopperPearsonUpper95Pct: number;
  readonly shiyanFalseWins: number;
  readonly shiyanChecks: number;
} {
  const root = process.cwd();
  const engineSha = createHash("sha256")
    .update(readFileSync(path.join(root, M714_CALIBRATION_REUSE.measurementEngineRelPath)))
    .digest("hex");
  if (engineSha !== M714_CALIBRATION_REUSE.expectedMeasurementEngineSha256) {
    throw new Error("M714_ENGINE_HASH_MISMATCH: m711-engine.ts changed (" + engineSha + ")");
  }
  const calRaw = JSON.parse(readFileSync(path.join(root, M714_CALIBRATION_REUSE.calibrationReceiptRelPath), "utf8")) as {
    receiptSha256: string;
    passed: boolean;
    falseWins: number;
    totalChecks: number;
    falseWinRatePct: number;
    clopperPearsonUpper95Pct: number;
    byArm: { SHIYAN_VS_SHIYAN: { falseWins: number; checks: number; falseWinRatePct: number } };
  };
  if (calRaw.receiptSha256 !== M714_CALIBRATION_REUSE.expectedCalibrationReceiptSha256) {
    throw new Error("M714_CALIBRATION_SHA_MISMATCH");
  }
  return {
    engineSha256: engineSha,
    calibrationSha256: calRaw.receiptSha256,
    passed: calRaw.passed && calRaw.falseWinRatePct <= 5.0 && calRaw.byArm.SHIYAN_VS_SHIYAN.falseWinRatePct <= 5.0,
    falseWins: calRaw.falseWins,
    totalChecks: calRaw.totalChecks,
    falseWinRatePct: calRaw.falseWinRatePct,
    clopperPearsonUpper95Pct: calRaw.clopperPearsonUpper95Pct,
    shiyanFalseWins: calRaw.byArm.SHIYAN_VS_SHIYAN.falseWins,
    shiyanChecks: calRaw.byArm.SHIYAN_VS_SHIYAN.checks,
  };
}

function m714CorePlan(): ReturnType<typeof planCoreReservation> {
  const base = planCoreReservation(os.cpus().length, 1);
  if (base.hostCores >= 4 && !base.harnessCores.includes(2)) {
    return { ...base, trialCores: [2], trialCoresSpec: "2" };
  }
  return base;
}

function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) *
      Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

/**
 * Symmetric back-to-back paired search probe against the ACTUAL best measured free arm.
 * Both halves run with identical waitForQuiet (false). Does NOT touch m711-engine.ts.
 */
export async function runM714SymmetricPairedSearchProbe(input: {
  readonly workload: MatrixWorkload;
  readonly candidate: CandidateSpec;
  readonly bestFreeCandidate: CandidateSpec;
  readonly workDir: string;
  readonly pairSeed: number;
  readonly trialRunner?: typeof runArbitraryCommandTrial;
}): Promise<{
  readonly searchCostMs: number;
  readonly candidate: CandidateSpec;
  readonly pairedSearchSample: M711PairedSearchSample;
  readonly waitForQuietUsed: readonly [boolean, boolean];
}> {
  const { workload, candidate, bestFreeCandidate, workDir, pairSeed } = input;
  const runTrial = input.trialRunner ?? runArbitraryCommandTrial;
  mkdirSync(workDir, { recursive: true });
  const plan = m714CorePlan();
  pinCurrentHarnessToCores(plan);
  const candOut = path.join(workDir, "cand.bin");
  const baseOut = path.join(workDir, "base.bin");
  const candSpec = buildM711CommandSpec(workload, candidate, candOut, "m714-search-cand");
  const baseSpec = buildM711CommandSpec(workload, bestFreeCandidate, baseOut, "m714-search-base");

  const rng = mulberry32(pairSeed);
  const candFirst = rng() < 0.5;
  const first = candFirst ? candSpec : baseSpec;
  const second = candFirst ? baseSpec : candSpec;

  const w1 = M714_SYMMETRIC_PROBE_OPTIONS.firstTrialWaitForQuiet;
  const w2 = M714_SYMMETRIC_PROBE_OPTIONS.secondTrialWaitForQuiet;
  const t1 = await runTrial(first, { corePlan: plan, waitForQuiet: w1 });
  const t2 = await runTrial(second, { corePlan: plan, waitForQuiet: w2 });
  const tCand = candFirst ? t1 : t2;
  const tBase = candFirst ? t2 : t1;
  const answerPassed = input.trialRunner
    ? tCand.exitCode === 0 && tBase.exitCode === 0
    : tCand.exitCode === 0 && tBase.exitCode === 0 && verifyAnswerOutput(workload, candOut);
  const excluded = tCand.interference.disturbed || tBase.interference.disturbed;

  return {
    searchCostMs: tCand.totalCostCoreMs + tBase.totalCostCoreMs,
    candidate,
    pairedSearchSample: {
      candidateId: candidate.candidateId,
      baselineId: bestFreeCandidate.candidateId,
      baseCoreMs: tBase.totalCostCoreMs,
      candCoreMs: tCand.totalCostCoreMs,
      excluded,
      answerPassed,
    },
    waitForQuietUsed: [w1, w2] as const,
  };
}

function extractM714GateInputs(
  armRecs: readonly {
    readonly searchCostMs: number;
    readonly candidate: CandidateSpec;
    readonly pairedSearchSample?: M711PairedSearchSample;
  }[],
  expectedBaselineId: string,
  contextLabel: string,
): M711ExtractedGateInputs {
  if (armRecs.length === 0) throw new Error("M714 ONE-PATH FAIL-LOUD (" + contextLabel + "): empty armRecs");
  const candidate = armRecs[armRecs.length - 1]!.candidate;
  const searchSamples = armRecs.map((r) => r.searchCostMs);
  const validPaired = armRecs
    .map((r) => r.pairedSearchSample)
    .filter(
      (p): p is M711PairedSearchSample =>
        p !== undefined &&
        p.answerPassed &&
        !p.excluded &&
        p.baselineId === expectedBaselineId &&
        Number.isFinite(p.candCoreMs) &&
        p.candCoreMs > 0 &&
        Number.isFinite(p.baseCoreMs) &&
        p.baseCoreMs > 0,
    );
  const allPaired = armRecs
    .map((r) => r.pairedSearchSample)
    .filter((p): p is M711PairedSearchSample => p !== undefined && p.answerPassed && p.baselineId === expectedBaselineId);
  const usePaired = validPaired.length > 0 ? validPaired : allPaired;
  if (usePaired.length === 0) {
    throw new Error("M714 ONE-PATH FAIL-LOUD (" + contextLabel + "): missing live paired probe against " + expectedBaselineId);
  }
  const candidateRecords = usePaired.map((p, i) => ({
    kind: "CANDIDATE_EXEC" as const,
    candidateId: p.candidateId,
    repeatIndex: i,
    coreMs: p.candCoreMs,
    answerPassed: p.answerPassed,
    excluded: p.excluded,
  }));
  const fallbackProbeRecords = usePaired.map((p, i) => ({
    kind: "FALLBACK_PROBE" as const,
    baselineId: "expert_openblas" as const,
    repeatIndex: i,
    coreMs: p.baseCoreMs,
    answerPassed: p.answerPassed,
    excluded: p.excluded,
  }));
  return {
    candidate,
    candidateRecords,
    fallbackProbeRecords,
    candidateOnlyMedianCoreMs: median(candidateRecords.map((c) => c.coreMs)),
    liveFallbackProbeCoreMs: median(fallbackProbeRecords.map((f) => f.coreMs)),
    searchCostMedianCoreMs: median(searchSamples),
    validPairedSamples: usePaired,
  };
}

export interface M714PaybackDecision {
  readonly action: "DIRECT_DEPLOY" | "CONFIRM_THEN_DECIDE" | "SKIP_TO_BEST_FREE";
  readonly probeSavingPct: number;
  readonly effNoiseFloorPct: number;
  readonly probeMeanDiffMs: number;
  readonly probeStdErrMs: number;
  readonly lowerBoundPerJobDiffMs: number;
  readonly projectedPayback100Ms: number;
  readonly sunkOneTimeMs: number;
  readonly estimatedConfirmCostMs: number;
  readonly guard100Ms: number;
  readonly predictedWinProb: number;
  readonly reason: string;
}

export interface M714CheapConfirmResult {
  readonly reusedPairs: number;
  readonly extraPairsRun: number;
  readonly verificationCoreMs: number;
  readonly medianCandidateCoreMs: number;
  readonly medianBaselineCoreMs: number;
  readonly combinedSavingPct: number;
  readonly answerCheckPassed: boolean;
  readonly confirmedBetter: boolean;
}

export function evaluateM714PaybackController(input: {
  readonly extracted: M711ExtractedGateInputs;
  readonly amortizedExperienceCoreMs: number;
  readonly noiseFloorPct: number;
  readonly workload: MatrixWorkload;
}): M714PaybackDecision {
  const { extracted, amortizedExperienceCoreMs, noiseFloorPct, workload } = input;
  const projFree = extracted.liveFallbackProbeCoreMs;
  const measCand = extracted.candidateOnlyMedianCoreMs;
  const effNoiseFloorPct = Math.max(3.0, noiseFloorPct);
  const probeSavingPct = ((projFree - measCand) / Math.max(1e-6, projFree)) * 100;

  const diffs = extracted.validPairedSamples.map((s) => s.baseCoreMs - s.candCoreMs);
  const meanDiff = diffs.reduce((a, x) => a + x, 0) / diffs.length;
  const variance =
    diffs.length > 1
      ? diffs.reduce((a, x) => a + (x - meanDiff) * (x - meanDiff), 0) / (diffs.length - 1)
      : Math.pow(Math.max(0.5, projFree * (effNoiseFloorPct / 100)), 2);
  const se = Math.max(0.25, Math.sqrt(variance / diffs.length));
  const empiricalP = normalCdf(meanDiff / se);

  const prior = getM711VerifiedExperienceStore().strategyTable[classifyM711ShapeClass(workload)];
  const priorWeight = prior ? 0.2 * prior.confidence : 0;
  const predictedWinProb = Math.round(((1 - priorWeight) * empiricalP + priorWeight * (prior?.empiricalBetterProb ?? 0.5)) * 1000) / 1000;

  const lbPerJobDiff = meanDiff - M714_PAYBACK_CONFIRM.lowerBoundZ * se;
  const projectedPayback100Ms = M714_BUDGETS.primaryJobCount * lbPerJobDiff;
  const sunkOneTimeMs = extracted.searchCostMedianCoreMs + amortizedExperienceCoreMs;
  const estimatedConfirmCostMs = M714_PAYBACK_CONFIRM.cheapConfirmExtraPairs * (projFree + measCand);
  const guard100Ms = (effNoiseFloorPct / 100) * (M714_BUDGETS.primaryJobCount * projFree);
  const expectedGross100Ms = M714_BUDGETS.primaryJobCount * meanDiff;

  const allBitExact = extracted.candidateRecords.length > 0 && extracted.candidateRecords.every((r) => r.answerPassed);
  const clearlyFasterThanNoise = probeSavingPct > effNoiseFloorPct;

  let action: M714PaybackDecision["action"];
  let reason: string;

  // Rule 1 (Cheap regression guard / early skip): not bit-exact, not clearly faster than noise floor, or non-positive lower bound
  if (!allBitExact || !clearlyFasterThanNoise || lbPerJobDiff <= 0) {
    action = "SKIP_TO_BEST_FREE";
    reason = !allBitExact
      ? "Skip: probe bit-exact check failed"
      : !clearlyFasterThanNoise
        ? "Early skip (0ms confirm): probe saving " + probeSavingPct.toFixed(2) + "% <= noiseFloor " + effNoiseFloorPct.toFixed(2) + "%"
        : "Early skip (0ms confirm): lower-bound per-job saving " + lbPerJobDiff.toFixed(2) + "ms <= 0";
  } else if (predictedWinProb >= M714_PAYBACK_CONFIRM.directDeployMinWinProb && projectedPayback100Ms > sunkOneTimeMs) {
    // High-confidence probe win -> DIRECT_DEPLOY (0ms confirm)
    action = "DIRECT_DEPLOY";
    reason =
      "Direct deploy (0ms confirm): P=" +
      predictedWinProb.toFixed(2) +
      ", saving=" +
      probeSavingPct.toFixed(1) +
      "% > noise " +
      effNoiseFloorPct.toFixed(1) +
      "%, payback100=" +
      projectedPayback100Ms.toFixed(1) +
      "ms > sunk " +
      sunkOneTimeMs.toFixed(1) +
      "ms";
  } else if (projectedPayback100Ms > sunkOneTimeMs + estimatedConfirmCostMs + guard100Ms) {
    // Uncertain band, AND projected N=100 payback minus lower uncertainty exceeds sunk + confirm + guard -> cheap 2-pair confirm
    action = "CONFIRM_THEN_DECIDE";
    reason =
      "Payback-aware cheap confirm (~" +
      estimatedConfirmCostMs.toFixed(1) +
      "ms): payback100=" +
      projectedPayback100Ms.toFixed(1) +
      "ms > sunk+confirm+guard=" +
      (sunkOneTimeMs + estimatedConfirmCostMs + guard100Ms).toFixed(1) +
      "ms";
  } else if (expectedGross100Ms > sunkOneTimeMs) {
    // Clearly faster than noise floor with positive lower bound, but confirming would eat below the guard -> DIRECT_DEPLOY (0ms confirm)
    action = "DIRECT_DEPLOY";
    reason =
      "Direct deploy (avoiding confirm tax): saving=" +
      probeSavingPct.toFixed(1) +
      "% > noise " +
      effNoiseFloorPct.toFixed(1) +
      "%, lbDiff=+" +
      lbPerJobDiff.toFixed(2) +
      "ms, payback100=" +
      projectedPayback100Ms.toFixed(1) +
      "ms <= confirm+guard threshold";
  } else {
    action = "SKIP_TO_BEST_FREE";
    reason =
      "Skip (0ms confirm): expected gross100=" +
      expectedGross100Ms.toFixed(1) +
      "ms <= sunk=" +
      sunkOneTimeMs.toFixed(1) +
      "ms";
  }

  return {
    action,
    probeSavingPct: Math.round(probeSavingPct * 100) / 100,
    effNoiseFloorPct: Math.round(effNoiseFloorPct * 100) / 100,
    probeMeanDiffMs: Math.round(meanDiff * 1000) / 1000,
    probeStdErrMs: Math.round(se * 1000) / 1000,
    lowerBoundPerJobDiffMs: Math.round(lbPerJobDiff * 1000) / 1000,
    projectedPayback100Ms: Math.round(projectedPayback100Ms * 10) / 10,
    sunkOneTimeMs: Math.round(sunkOneTimeMs * 10) / 10,
    estimatedConfirmCostMs: Math.round(estimatedConfirmCostMs * 10) / 10,
    guard100Ms: Math.round(guard100Ms * 10) / 10,
    predictedWinProb,
    reason,
  };
}

/**
 * Cheap confirmation: reuses ALL valid paired probe samples against bestFreeCandidate (any arm!)
 * and runs at most M714_PAYBACK_CONFIRM.cheapConfirmExtraPairs (2) extra symmetric pairs.
 */
export async function confirmM714CheapPaired(input: {
  readonly workload: MatrixWorkload;
  readonly candidate: CandidateSpec;
  readonly bestFreeCandidate: CandidateSpec;
  readonly reusedSamples: readonly M711PairedSearchSample[];
  readonly noiseFloorPct: number;
  readonly workDir: string;
  readonly seed: number;
  readonly trialRunner?: typeof runArbitraryCommandTrial;
}): Promise<M714CheapConfirmResult> {
  const { workload, candidate, bestFreeCandidate, reusedSamples, noiseFloorPct, workDir, seed, trialRunner } = input;
  const effNoisePct = Math.max(3.0, noiseFloorPct);
  const matching = reusedSamples.filter(
    (s) => s.answerPassed && !s.excluded && s.candidateId === candidate.candidateId && s.baselineId === bestFreeCandidate.candidateId,
  );
  const baseVals = matching.map((s) => s.baseCoreMs);
  const candVals = matching.map((s) => s.candCoreMs);
  let verificationCoreMs = 0;
  let answerCheckPassed = true;

  for (let i = 0; i < M714_PAYBACK_CONFIRM.cheapConfirmExtraPairs; i++) {
    const p = await runM714SymmetricPairedSearchProbe({
      workload,
      candidate,
      bestFreeCandidate,
      workDir: path.join(workDir, "extra-" + i),
      pairSeed: seed + i * 97,
      trialRunner,
    });
    verificationCoreMs += p.searchCostMs;
    if (!p.pairedSearchSample.answerPassed) {
      answerCheckPassed = false;
    } else {
      baseVals.push(p.pairedSearchSample.baseCoreMs);
      candVals.push(p.pairedSearchSample.candCoreMs);
    }
  }

  const medBase = baseVals.length > 0 ? median(baseVals) : Number.POSITIVE_INFINITY;
  const medCand = candVals.length > 0 ? median(candVals) : Number.POSITIVE_INFINITY;
  const combinedSavingPct = ((medBase - medCand) / Math.max(1e-6, medBase)) * 100;
  const confirmedBetter = answerCheckPassed && medCand < medBase && combinedSavingPct > effNoisePct;

  return {
    reusedPairs: matching.length,
    extraPairsRun: M714_PAYBACK_CONFIRM.cheapConfirmExtraPairs,
    verificationCoreMs: Math.round(verificationCoreMs * 100) / 100,
    medianCandidateCoreMs: Math.round(medCand * 1000) / 1000,
    medianBaselineCoreMs: Math.round(medBase * 1000) / 1000,
    combinedSavingPct: Math.round(combinedSavingPct * 100) / 100,
    answerCheckPassed,
    confirmedBetter,
  };
}

export interface M714UnifiedDecisionResult {
  readonly extracted: M711ExtractedGateInputs;
  readonly paybackGate: M714PaybackDecision;
  readonly confirmation: M714CheapConfirmResult | null;
  readonly action: "DIRECT_DEPLOY" | "CONFIRM_AND_DEPLOY" | "SKIP_TO_BEST_FREE" | "REG_GUARD_BEST_FREE";
  readonly regressionGuardTriggered: boolean;
  readonly keptFallback: boolean;
  readonly deployedCandidate: CandidateSpec;
  readonly deployedCandidateId: string;
}

export async function runM714UnifiedDecision(input: {
  readonly workload: MatrixWorkload;
  readonly armRecs: readonly {
    readonly searchCostMs: number;
    readonly candidate: CandidateSpec;
    readonly pairedSearchSample?: M711PairedSearchSample;
  }[];
  readonly bestFreeCandidate: CandidateSpec;
  readonly amortizedExperienceCoreMs: number;
  readonly noiseFloorPct: number;
  readonly confirmWorkDir: string;
  readonly confirmSeed: number;
  readonly contextLabel: string;
  readonly trialRunner?: typeof runArbitraryCommandTrial;
}): Promise<M714UnifiedDecisionResult> {
  const { workload, armRecs, bestFreeCandidate, amortizedExperienceCoreMs, noiseFloorPct, confirmWorkDir, confirmSeed, contextLabel, trialRunner } = input;
  const extracted = extractM714GateInputs(armRecs, bestFreeCandidate.candidateId, contextLabel);
  const paybackGate = evaluateM714PaybackController({
    extracted,
    amortizedExperienceCoreMs,
    noiseFloorPct,
    workload,
  });

  if (paybackGate.action === "SKIP_TO_BEST_FREE") {
    return {
      extracted,
      paybackGate,
      confirmation: null,
      action: "SKIP_TO_BEST_FREE",
      regressionGuardTriggered: false,
      keptFallback: true,
      deployedCandidate: bestFreeCandidate,
      deployedCandidateId: bestFreeCandidate.candidateId,
    };
  }

  if (paybackGate.action === "DIRECT_DEPLOY") {
    return {
      extracted,
      paybackGate,
      confirmation: null,
      action: "DIRECT_DEPLOY",
      regressionGuardTriggered: false,
      keptFallback: false,
      deployedCandidate: extracted.candidate,
      deployedCandidateId: extracted.candidate.candidateId,
    };
  }

  const confirmation = await confirmM714CheapPaired({
    workload,
    candidate: extracted.candidate,
    bestFreeCandidate,
    reusedSamples: extracted.validPairedSamples,
    noiseFloorPct,
    workDir: confirmWorkDir,
    seed: confirmSeed,
    trialRunner,
  });

  if (!confirmation.confirmedBetter) {
    return {
      extracted,
      paybackGate,
      confirmation,
      action: "REG_GUARD_BEST_FREE",
      regressionGuardTriggered: true,
      keptFallback: true,
      deployedCandidate: bestFreeCandidate,
      deployedCandidateId: bestFreeCandidate.candidateId,
    };
  }

  return {
    extracted,
    paybackGate,
    confirmation,
    action: "CONFIRM_AND_DEPLOY",
    regressionGuardTriggered: false,
    keptFallback: false,
    deployedCandidate: extracted.candidate,
    deployedCandidateId: extracted.candidate.candidateId,
  };
}

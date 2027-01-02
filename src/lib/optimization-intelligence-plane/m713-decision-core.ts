/**
 * M713 Lean Engine Unified Decision Core (ONE CODE PATH for dev AND held-out).
 * - Uses M711's lean kernels (matrix_trial_shiyan_m711, ~73.1ms amortized experience, zero M712 archive overhead).
 * - Reuses M711's calibrated Protocol v2.1 measurement engine (m711-engine.ts) byte-for-byte.
 * - Symmetric paired search probe: BOTH t1 and t2 run with identical waitForQuiet: false (fixing M712's asymmetric t1=true, t2=false!).
 * - Probes against AND falls back to the ACTUAL best measured free arm (DEFAULTS, EXPERT_SETUP, or LIBXSMM_OR_OPENBLAS).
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
import {
  evaluateM711PaybackController,
  type M711ExtractedGateInputs,
  type M711PredictiveGateDecision,
} from "./m711-decision-core";
import {
  buildM711CommandSpec,
  confirmM711PairedWithSearchReuse,
  exactWilcoxonHodgesLehmannCiV21,
  honestTotalCostBootstrapCi,
  measureM711InterleavedPairs,
  type M711PairedSearchSample,
  type M711SequentialConfirmationResult,
} from "./m711-engine";
import { M713_CALIBRATION_REUSE } from "./m713-protocol";

export { exactWilcoxonHodgesLehmannCiV21, honestTotalCostBootstrapCi, measureM711InterleavedPairs };

/** Exported constant so regression tests verify both probe halves use identical waitForQuiet! */
export const M713_SYMMETRIC_PROBE_OPTIONS = {
  firstTrialWaitForQuiet: false as const,
  secondTrialWaitForQuiet: false as const,
} as const;

export function verifyM713ReusedCalibration(): {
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
    .update(readFileSync(path.join(root, M713_CALIBRATION_REUSE.measurementEngineRelPath)))
    .digest("hex");
  if (engineSha !== M713_CALIBRATION_REUSE.expectedMeasurementEngineSha256) {
    throw new Error("M713_ENGINE_HASH_MISMATCH: m711-engine.ts changed (" + engineSha + ")");
  }
  const calRaw = JSON.parse(readFileSync(path.join(root, M713_CALIBRATION_REUSE.calibrationReceiptRelPath), "utf8")) as {
    receiptSha256: string;
    passed: boolean;
    falseWins: number;
    totalChecks: number;
    falseWinRatePct: number;
    clopperPearsonUpper95Pct: number;
    byArm: { SHIYAN_VS_SHIYAN: { falseWins: number; checks: number; falseWinRatePct: number } };
  };
  if (calRaw.receiptSha256 !== M713_CALIBRATION_REUSE.expectedCalibrationReceiptSha256) {
    throw new Error("M713_CALIBRATION_SHA_MISMATCH");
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

function m713CorePlan(): ReturnType<typeof planCoreReservation> {
  const base = planCoreReservation(os.cpus().length, 1);
  if (base.hostCores >= 4 && !base.harnessCores.includes(2)) {
    return { ...base, trialCores: [2], trialCoresSpec: "2" };
  }
  return base;
}

/**
 * Symmetric back-to-back paired search probe of the M711 lean candidate against the ACTUAL best measured free arm.
 * Both halves run with identical waitForQuiet (false) — eliminating M712's +3ms first-trial C-state wakeup asymmetry!
 * NOTE: This touches ONLY the search probe and does NOT alter m711-engine.ts's calibrated v2.1 measurement path.
 */
export async function runM713SymmetricPairedSearchProbe(input: {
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
  const plan = m713CorePlan();
  pinCurrentHarnessToCores(plan);
  const candOut = path.join(workDir, "cand.bin");
  const baseOut = path.join(workDir, "base.bin");
  const candSpec = buildM711CommandSpec(workload, candidate, candOut, "m713-search-cand");
  const baseSpec = buildM711CommandSpec(workload, bestFreeCandidate, baseOut, "m713-search-base");

  const rng = mulberry32(pairSeed);
  const candFirst = rng() < 0.5;
  const first = candFirst ? candSpec : baseSpec;
  const second = candFirst ? baseSpec : candSpec;

  const w1 = M713_SYMMETRIC_PROBE_OPTIONS.firstTrialWaitForQuiet;
  const w2 = M713_SYMMETRIC_PROBE_OPTIONS.secondTrialWaitForQuiet;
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

function extractM713GateInputs(
  armRecs: readonly {
    readonly searchCostMs: number;
    readonly candidate: CandidateSpec;
    readonly pairedSearchSample?: M711PairedSearchSample;
  }[],
  expectedBaselineId: string,
  contextLabel: string,
): M711ExtractedGateInputs {
  if (armRecs.length === 0) throw new Error("M713 ONE-PATH FAIL-LOUD (" + contextLabel + "): empty armRecs");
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
    throw new Error("M713 ONE-PATH FAIL-LOUD (" + contextLabel + "): missing live paired probe against " + expectedBaselineId);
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

export interface M713UnifiedDecisionResult {
  readonly extracted: M711ExtractedGateInputs;
  readonly paybackGate: M711PredictiveGateDecision;
  readonly confirmation: M711SequentialConfirmationResult | null;
  readonly action: "DIRECT_DEPLOY" | "CONFIRM_AND_DEPLOY" | "SKIP_TO_BEST_FREE" | "REG_GUARD_BEST_FREE";
  readonly regressionGuardTriggered: boolean;
  readonly keptFallback: boolean;
  readonly deployedCandidate: CandidateSpec;
  readonly deployedCandidateId: string;
}

export async function runM713UnifiedDecision(input: {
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
}): Promise<M713UnifiedDecisionResult> {
  const { workload, armRecs, bestFreeCandidate, amortizedExperienceCoreMs, noiseFloorPct, confirmWorkDir, confirmSeed, contextLabel } = input;
  const extracted = extractM713GateInputs(armRecs, bestFreeCandidate.candidateId, contextLabel);
  const paybackGate = evaluateM711PaybackController({
    extracted,
    amortizedExperienceCoreMs,
    canReusePairedSearchForStage1: true,
    noiseFloorPct,
    workload,
    bestFreeCandidate,
  });

  if (paybackGate.triggered) {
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

  const confirmation = await confirmM711PairedWithSearchReuse({
    workload,
    candidate: extracted.candidate,
    baseline: bestFreeCandidate,
    workDir: confirmWorkDir,
    seed: confirmSeed,
    noiseFloorPct,
    nonConfirmOneTimeCoreMs: extracted.searchCostMedianCoreMs + amortizedExperienceCoreMs,
    pairedSearchSamples: extracted.validPairedSamples,
  });

  const regGuard =
    !confirmation.answerCheckPassed ||
    confirmation.medianCandidateCoreMs >= confirmation.medianBaselineCoreMs ||
    confirmation.verdict !== "BETTER";

  if (regGuard) {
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

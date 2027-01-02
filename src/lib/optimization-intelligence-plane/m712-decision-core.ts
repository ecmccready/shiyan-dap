/**
 * M712 Unified Decision Core (ONE CODE PATH for dev AND held-out).
 * - Reuses M711's calibrated measurement engine (m711-engine.ts) byte-for-byte.
 * - Probes against the ACTUAL best measured free arm (DEFAULTS, EXPERT_SETUP, or LIBXSMM_OR_OPENBLAS).
 * - When payback gate skips or regression guard triggers, deploys the ACTUAL best measured free arm
 *   (fixing M711's +8.27% regression on tiny b=6000 GEMMs where DEFAULTS beats expert_openblas!).
 * - Keeps Probe-to-Deploy (DIRECT_DEPLOY with 0ms separate confirm when P >= 0.80 & lower-bound saving > 0).
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  median,
  pinCurrentHarnessToCores,
  planCoreReservation,
  runArbitraryCommandTrial,
} from "../autonomous-heterogeneous-compute/m675-measurement-integrity";
import os from "node:os";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { mulberry32 } from "./m686-hash";
import { verifyAnswerOutput } from "./m693-selector";
import {
  buildM711CommandSpec,
  confirmM711PairedWithSearchReuse,
  exactWilcoxonHodgesLehmannCiV21,
  honestTotalCostBootstrapCi,
  measureM711InterleavedPairs,
  type M711PairedSearchSample,
  type M711SequentialConfirmationResult,
} from "./m711-engine";
import {
  evaluateM711PaybackController,
  type M711ExtractedGateInputs,
  type M711PredictiveGateDecision,
} from "./m711-decision-core";
import { M712_CALIBRATION_REUSE } from "./m712-protocol";

export { exactWilcoxonHodgesLehmannCiV21, honestTotalCostBootstrapCi, measureM711InterleavedPairs };

/**
 * Verifies byte-identity of m711-engine.ts and SHA-256 of the reused M711 calibration receipt.
 */
export function verifyM712ReusedCalibration(): {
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
    .update(readFileSync(path.join(root, M712_CALIBRATION_REUSE.measurementEngineRelPath)))
    .digest("hex");
  if (engineSha !== M712_CALIBRATION_REUSE.expectedMeasurementEngineSha256) {
    throw new Error(
      "M712_ENGINE_HASH_MISMATCH: m711-engine.ts changed (" + engineSha + " != " + M712_CALIBRATION_REUSE.expectedMeasurementEngineSha256 + "); must rerun A/A calibration!"
    );
  }
  const calRaw = JSON.parse(readFileSync(path.join(root, M712_CALIBRATION_REUSE.calibrationReceiptRelPath), "utf8")) as {
    receiptSha256: string;
    passed: boolean;
    falseWins: number;
    totalChecks: number;
    falseWinRatePct: number;
    clopperPearsonUpper95Pct: number;
    byArm: { SHIYAN_VS_SHIYAN: { falseWins: number; checks: number; falseWinRatePct: number } };
  };
  if (calRaw.receiptSha256 !== M712_CALIBRATION_REUSE.expectedCalibrationReceiptSha256) {
    throw new Error("M712_CALIBRATION_SHA_MISMATCH");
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

function m712CorePlan(): ReturnType<typeof planCoreReservation> {
  const base = planCoreReservation(os.cpus().length, 1);
  if (base.hostCores >= 4 && !base.harnessCores.includes(2)) {
    return { ...base, trialCores: [2], trialCoresSpec: "2" };
  }
  return base;
}

/**
 * Runs ONE paired search probe of the Pareto-selected Shiyan specialist against the ACTUAL best measured free arm!
 */
export async function runM712PairedSearchProbe(input: {
  readonly workload: MatrixWorkload;
  readonly specialist: CandidateSpec;
  readonly bestFreeCandidate: CandidateSpec;
  readonly workDir: string;
  readonly pairSeed: number;
}): Promise<{
  readonly searchCostMs: number;
  readonly candidate: CandidateSpec;
  readonly pairedSearchSample: M711PairedSearchSample;
}> {
  const { workload, specialist, bestFreeCandidate, workDir, pairSeed } = input;
  mkdirSync(workDir, { recursive: true });
  const plan = m712CorePlan();
  pinCurrentHarnessToCores(plan);
  const candOut = path.join(workDir, "cand.bin");
  const baseOut = path.join(workDir, "base.bin");
  const candSpec = buildM711CommandSpec(workload, specialist, candOut, "m712-search-cand");
  const baseSpec = buildM711CommandSpec(workload, bestFreeCandidate, baseOut, "m712-search-base");

  const rng = mulberry32(pairSeed);
  const candFirst = rng() < 0.5;
  const first = candFirst ? candSpec : baseSpec;
  const second = candFirst ? baseSpec : candSpec;

  const t1 = await runArbitraryCommandTrial(first, { corePlan: plan, waitForQuiet: true });
  const t2 = await runArbitraryCommandTrial(second, { corePlan: plan, waitForQuiet: false });
  const tCand = candFirst ? t1 : t2;
  const tBase = candFirst ? t2 : t1;
  const answerPassed = tCand.exitCode === 0 && tBase.exitCode === 0 && verifyAnswerOutput(workload, candOut);
  const excluded = tCand.interference.disturbed || tBase.interference.disturbed;

  return {
    searchCostMs: tCand.totalCostCoreMs + tBase.totalCostCoreMs,
    candidate: specialist,
    pairedSearchSample: {
      candidateId: specialist.candidateId,
      baselineId: bestFreeCandidate.candidateId,
      baseCoreMs: tBase.totalCostCoreMs,
      candCoreMs: tCand.totalCostCoreMs,
      excluded,
      answerPassed,
    },
  };
}

export interface M712UnifiedDecisionResult {
  readonly extracted: M711ExtractedGateInputs;
  readonly paybackGate: M711PredictiveGateDecision;
  readonly confirmation: M711SequentialConfirmationResult | null;
  readonly action: "DIRECT_DEPLOY" | "CONFIRM_AND_DEPLOY" | "SKIP_TO_BEST_FREE" | "REG_GUARD_BEST_FREE";
  readonly regressionGuardTriggered: boolean;
  readonly keptFallback: boolean;
  readonly deployedCandidate: CandidateSpec;
  readonly deployedCandidateId: string;
}


function extractM712GateInputs(
  armRecs: readonly {
    readonly searchCostMs: number;
    readonly candidate: CandidateSpec;
    readonly pairedSearchSample?: M711PairedSearchSample;
  }[],
  expectedBaselineId: string,
  contextLabel: string,
): M711ExtractedGateInputs {
  if (armRecs.length === 0) throw new Error("M712 ONE-PATH FAIL-LOUD (" + contextLabel + "): empty armRecs");
  const candidate = armRecs[armRecs.length - 1]!.candidate;
  const searchSamples = armRecs.map((r) => r.searchCostMs);
  const validPairedSamples = armRecs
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
  const usePaired = validPairedSamples.length > 0 ? validPairedSamples : allPaired;
  if (usePaired.length === 0) {
    throw new Error("M712 ONE-PATH FAIL-LOUD (" + contextLabel + "): missing live paired probe against " + expectedBaselineId);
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

export async function runM712UnifiedDecision(input: {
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
}): Promise<M712UnifiedDecisionResult> {
  const { workload, armRecs, bestFreeCandidate, amortizedExperienceCoreMs, noiseFloorPct, confirmWorkDir, confirmSeed, contextLabel } = input;
  const extracted = extractM712GateInputs(armRecs, bestFreeCandidate.candidateId, contextLabel);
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

export function m712Median(xs: readonly number[]): number {
  return median(xs);
}

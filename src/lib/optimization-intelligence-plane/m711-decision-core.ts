/**
 * M711 Pillar 1 (ONE CODE PATH) + Lever 1 (PROBE-TO-DEPLOY) + M708 A/B/C/D Guards:
 * Single shared module called by BOTH scripts/compare-m711-dev.ts AND scripts/run-m711-heldout.ts.
 */
import { median } from "../autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { expertCandidate } from "./m687-runtime";
import {
  confirmM711PairedWithSearchReuse,
  type M711PairedSearchSample,
  type M711PaybackGateDecision,
  type M711SequentialConfirmationResult,
} from "./m711-engine";
import {
  buildM711VerifiedExperienceStore,
  classifyM711ShapeClass,
  type M711ShapeStrategyPrior,
  type M711VerifiedExperienceStore,
} from "./m711-experience-store";
import { m711ExecutionKey } from "./m711-levers";
import { selectM711WorkloadKStar, type M711WorkloadPolicyDecision } from "./m711-policy";
import {
  M711_PAYBACK_GATE,
  M711_PRIMARY,
  M711_PROBE_TO_DEPLOY,
  M711_SEQUENTIAL_CONFIRMATION,
} from "./m711-protocol";

export type M711GateAction = "DIRECT_DEPLOY" | "CONFIRM_THEN_DECIDE" | "SKIP_TO_FALLBACK";

export interface M711CandidateExecRecord {
  readonly kind: "CANDIDATE_EXEC";
  readonly candidateId: string;
  readonly coreMs: number;
  readonly answerPassed: boolean;
  readonly excluded: boolean;
}

export interface M711FallbackProbeRecord {
  readonly kind: "FALLBACK_PROBE";
  readonly baselineId: "expert_openblas";
  readonly coreMs: number;
  readonly answerPassed: boolean;
  readonly excluded: boolean;
}

export interface M711ArmRecordLike {
  readonly searchCostMs: number;
  readonly candidate: CandidateSpec;
  readonly pairedSearchSample?: M711PairedSearchSample;
}

export interface M711ExtractedGateInputs {
  readonly candidate: CandidateSpec;
  readonly candidateRecords: readonly M711CandidateExecRecord[];
  readonly fallbackProbeRecords: readonly M711FallbackProbeRecord[];
  readonly candidateOnlyMedianCoreMs: number;
  readonly liveFallbackProbeCoreMs: number;
  readonly searchCostMedianCoreMs: number;
  readonly validPairedSamples: readonly M711PairedSearchSample[];
}

export interface M711PredictiveGateDecision extends M711PaybackGateDecision {
  readonly action: M711GateAction;
  readonly predictedWinProb: number;
  readonly expectedNetSaving100Ms: number;
  readonly lowerBoundNetSaving100Ms: number;
  readonly probeMeanSavingMs: number;
  readonly probeStdErrMs: number;
  readonly policyDecision?: M711WorkloadPolicyDecision;
}

export interface M711UnifiedDecisionResult {
  readonly extracted: M711ExtractedGateInputs;
  readonly paybackGate: M711PredictiveGateDecision;
  readonly action: M711GateAction;
  readonly confirmation: M711SequentialConfirmationResult | null;
  readonly regressionGuardTriggered: boolean;
  readonly deployedCandidate: CandidateSpec;
  readonly deployedCandidateId: string;
  readonly keptFallback: boolean;
}

let cachedExperienceStore: M711VerifiedExperienceStore | null = null;
export function getM711VerifiedExperienceStore(): M711VerifiedExperienceStore {
  if (!cachedExperienceStore) cachedExperienceStore = buildM711VerifiedExperienceStore();
  return cachedExperienceStore;
}

function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

export function isNaiveCandidate(cand: CandidateSpec): boolean {
  const id = cand.candidateId.toLowerCase();
  const backend = String(cand.payload.backend ?? "").toLowerCase();
  return id.includes("naive") || id === "defaults_naive" || backend === "naive";
}

export function resolveNonNaiveFallback(workload: MatrixWorkload, baselineCandidate: CandidateSpec): CandidateSpec {
  if (!isNaiveCandidate(baselineCandidate)) return baselineCandidate;
  return expertCandidate(workload);
}

export function extractM711GateInputs(armRecs: readonly M711ArmRecordLike[], contextLabel: string): M711ExtractedGateInputs {
  if (armRecs.length === 0) {
    throw new Error("M711 ONE-PATH ERROR (" + contextLabel + "): empty armRecs");
  }
  const validPaired = armRecs
    .map((r) => r.pairedSearchSample)
    .filter(
      (s): s is M711PairedSearchSample =>
        s !== undefined &&
        !s.excluded &&
        s.answerPassed &&
        s.baselineId === "expert_openblas" &&
        s.candidateId !== "expert_openblas" &&
        !s.candidateId.toLowerCase().includes("naive") &&
        Number.isFinite(s.baseCoreMs) &&
        s.baseCoreMs > 0 &&
        Number.isFinite(s.candCoreMs) &&
        s.candCoreMs > 0,
    );

  const usablePaired =
    validPaired.length > 0
      ? validPaired
      : armRecs
          .map((r) => r.pairedSearchSample)
          .filter(
            (s): s is M711PairedSearchSample =>
              s !== undefined &&
              s.answerPassed &&
              s.baselineId === "expert_openblas" &&
              s.candidateId !== "expert_openblas" &&
              !s.candidateId.toLowerCase().includes("naive") &&
              Number.isFinite(s.baseCoreMs) &&
              s.baseCoreMs > 0 &&
              Number.isFinite(s.candCoreMs) &&
              s.candCoreMs > 0,
          );

  if (usablePaired.length === 0) {
    throw new Error(
      "M711 ONE-PATH FAIL-LOUD (" +
        contextLabel +
        "): missing live paired expert_openblas probe in armRecs; refusing to fall back silently.",
    );
  }

  const candidateRecords: M711CandidateExecRecord[] = usablePaired.map((s) => ({
    kind: "CANDIDATE_EXEC",
    candidateId: s.candidateId,
    coreMs: s.candCoreMs,
    answerPassed: s.answerPassed,
    excluded: s.excluded,
  }));
  const fallbackProbeRecords: M711FallbackProbeRecord[] = usablePaired.map((s) => ({
    kind: "FALLBACK_PROBE",
    baselineId: "expert_openblas",
    coreMs: s.baseCoreMs,
    answerPassed: s.answerPassed,
    excluded: s.excluded,
  }));

  const candOnlyValues = candidateRecords.map((r) => r.coreMs);
  const probeValues = fallbackProbeRecords.map((r) => r.coreMs);
  const candId = candidateRecords[candidateRecords.length - 1]!.candidateId;
  const candSpec =
    armRecs.find((r) => r.candidate.candidateId === candId)?.candidate ?? {
      candidateId: candId,
      family: "small_matrix_kernel" as const,
      engineId: "PRIOR" as const,
      payload: { backend: candId, leanBinaryNoOpenBlas: true },
      simulationOnly: false as const,
    };

  if (isNaiveCandidate(candSpec)) {
    throw new Error("M711 ONE-PATH FAIL-LOUD (" + contextLabel + "): defaults_naive is forbidden as a Shiyan candidate.");
  }

  return {
    candidate: candSpec,
    candidateRecords,
    fallbackProbeRecords,
    candidateOnlyMedianCoreMs: median(candOnlyValues),
    liveFallbackProbeCoreMs: median(probeValues),
    searchCostMedianCoreMs: median(armRecs.map((r) => r.searchCostMs)),
    validPairedSamples: usablePaired,
  };
}

export function evaluateM711PaybackController(input: {
  readonly extracted: M711ExtractedGateInputs;
  readonly amortizedExperienceCoreMs: number;
  readonly canReusePairedSearchForStage1: boolean;
  readonly noiseFloorPct?: number;
  readonly workload?: MatrixWorkload;
  readonly bestFreeCandidate?: CandidateSpec;
  readonly shapePrior?: M711ShapeStrategyPrior;
}): M711PredictiveGateDecision {
  const { extracted, amortizedExperienceCoreMs, canReusePairedSearchForStage1 } = input;
  const noiseFloorPct = input.noiseFloorPct ?? 3.0;
  const projFree = extracted.liveFallbackProbeCoreMs;
  const measCand = extracted.candidateOnlyMedianCoreMs;
  if (!Number.isFinite(projFree) || projFree <= 0 || !Number.isFinite(measCand) || measCand <= 0) {
    throw new Error("M711 PAYBACK FAIL-LOUD: malformed probe/candidate measurement (" + projFree + ", " + measCand + ")");
  }
  if (projFree === 8) {
    throw new Error("M711 PAYBACK FAIL-LOUD: probe value equals legacy 8ms fallback constant; refusing hardcoded fallback.");
  }

  const probeDeltaPct = ((measCand - projFree) / projFree) * 100;
  const slowerBeyondNoise = probeDeltaPct > noiseFloorPct;

  const diffs =
    extracted.validPairedSamples.length > 0
      ? extracted.validPairedSamples.map((s) => s.baseCoreMs - s.candCoreMs)
      : [projFree - measCand];
  const meanDiff = diffs.reduce((a, x) => a + x, 0) / diffs.length;
  const variance =
    diffs.length > 1
      ? diffs.reduce((a, x) => a + (x - meanDiff) * (x - meanDiff), 0) / (diffs.length - 1)
      : Math.pow(Math.max(0.5, projFree * (noiseFloorPct / 100)), 2);
  const se = Math.max(0.25, Math.sqrt(variance / diffs.length));
  const empiricalP = normalCdf(meanDiff / se);

  const prior =
    input.shapePrior ??
    (input.workload ? getM711VerifiedExperienceStore().strategyTable[classifyM711ShapeClass(input.workload)] : undefined);
  const priorWeight = prior ? 0.2 * prior.confidence : 0;
  const predictedWinProb = Math.round(((1 - priorWeight) * empiricalP + priorWeight * (prior?.empiricalBetterProb ?? 0.5)) * 1000) / 1000;

  const projected100JobSavingCoreMs = M711_PRIMARY.jobCount * (projFree - measCand);
  const conservative100JobSavingCoreMs = M711_PAYBACK_GATE.savingDiscountFactor * projected100JobSavingCoreMs;
  const extraPairs = canReusePairedSearchForStage1
    ? M711_PAYBACK_GATE.estimatedExtraConfirmPairsWhenReused
    : M711_SEQUENTIAL_CONFIRMATION.stageCumulativePairsFresh[0];
  const estimatedMinConfirmCoreMs = extraPairs * (projFree + measCand);
  const sunkOneTimeMs = extracted.searchCostMedianCoreMs + amortizedExperienceCoreMs;
  const projectedOverheadCoreMs = sunkOneTimeMs + estimatedMinConfirmCoreMs;

  // Lower bound on expected N=100 net saving with NO separate confirmation (Probe-to-Deploy)
  const lowerBoundPerJobSaving = meanDiff - M711_PROBE_TO_DEPLOY.directDeployLowerBoundZ * se;
  const lowerBoundNetSaving100Ms = Math.round((M711_PRIMARY.jobCount * lowerBoundPerJobSaving - sunkOneTimeMs) * 100) / 100;

  // Expected net value of confirming in the uncertain band
  const expectedNetSaving100Ms =
    Math.round(
      (predictedWinProb * (conservative100JobSavingCoreMs - estimatedMinConfirmCoreMs) -
        (1 - predictedWinProb) * estimatedMinConfirmCoreMs) *
        100,
    ) / 100;

  const allBitExact = extracted.candidateRecords.length > 0 && extracted.candidateRecords.every((r) => r.answerPassed);

  let action: M711GateAction;
  if (slowerBeyondNoise || !allBitExact) {
    action = "SKIP_TO_FALLBACK";
  } else if (
    M711_PROBE_TO_DEPLOY.enabled &&
    predictedWinProb >= M711_PROBE_TO_DEPLOY.directDeployMinWinProb &&
    lowerBoundNetSaving100Ms > 0
  ) {
    action = "DIRECT_DEPLOY";
  } else if (
    predictedWinProb >= M711_PROBE_TO_DEPLOY.confirmBandMinWinProb &&
    expectedNetSaving100Ms > 0
  ) {
    action = "CONFIRM_THEN_DECIDE";
  } else {
    action = "SKIP_TO_FALLBACK";
  }

  const effectiveConfirmCost = action === "CONFIRM_THEN_DECIDE" ? estimatedMinConfirmCoreMs : 0;
  const policyDecision =
    input.workload && input.bestFreeCandidate && prior
      ? selectM711WorkloadKStar({
          workload: input.workload,
          shiyanCandidate: extracted.candidate,
          bestFreeCandidate: input.bestFreeCandidate,
          probeShiyanExecMs: measCand,
          probeFreeExecMs: projFree,
          searchCostMs: extracted.searchCostMedianCoreMs,
          amortizedCompileMs: amortizedExperienceCoreMs,
          estimatedConfirmMs: effectiveConfirmCost,
          jobs: M711_PRIMARY.jobCount,
          prior,
        })
      : undefined;

  if (policyDecision?.selectedIsFreeFallback && action !== "SKIP_TO_FALLBACK") {
    action = "SKIP_TO_FALLBACK";
  }

  const triggered = action === "SKIP_TO_FALLBACK";
  const reason =
    action === "DIRECT_DEPLOY"
      ? "Probe-to-deploy (0ms confirm): P(win)=" + predictedWinProb.toFixed(2) + " >= " + M711_PROBE_TO_DEPLOY.directDeployMinWinProb + ", LB_net100=+" + lowerBoundNetSaving100Ms.toFixed(1) + "ms"
      : action === "CONFIRM_THEN_DECIDE"
        ? "Uncertain band confirm: P(win)=" + predictedWinProb.toFixed(2) + ", E[net100]=+" + expectedNetSaving100Ms.toFixed(1) + "ms"
        : slowerBeyondNoise
          ? "Skip (probe slower by +" + probeDeltaPct.toFixed(2) + "% > noiseFloor " + noiseFloorPct.toFixed(2) + "%)"
          : "Skip to non-naive fallback: P(win)=" + predictedWinProb.toFixed(2) + ", LB_net100=" + lowerBoundNetSaving100Ms.toFixed(1) + "ms, E[net100]=" + expectedNetSaving100Ms.toFixed(1) + "ms";

  return {
    triggered,
    action,
    projectedFreeCoreMs: Math.round(projFree * 1000) / 1000,
    measuredShiyanCoreMs: Math.round(measCand * 1000) / 1000,
    projected100JobSavingCoreMs: Math.round(projected100JobSavingCoreMs * 100) / 100,
    conservative100JobSavingCoreMs: Math.round(conservative100JobSavingCoreMs * 100) / 100,
    estimatedMinConfirmCoreMs: Math.round(effectiveConfirmCost * 100) / 100,
    projectedOverheadCoreMs: Math.round(projectedOverheadCoreMs * 100) / 100,
    predictedWinProb,
    expectedNetSaving100Ms,
    lowerBoundNetSaving100Ms,
    probeMeanSavingMs: Math.round(meanDiff * 1000) / 1000,
    probeStdErrMs: Math.round(se * 1000) / 1000,
    policyDecision,
    reason,
  };
}

export async function runM711UnifiedDecision(input: {
  readonly workload: MatrixWorkload;
  readonly armRecs: readonly M711ArmRecordLike[];
  readonly baselineCandidate: CandidateSpec;
  readonly amortizedExperienceCoreMs: number;
  readonly noiseFloorPct: number;
  readonly confirmWorkDir: string;
  readonly confirmSeed: number;
  readonly contextLabel: string;
  readonly forceGateOverride?: "FORCE_CONFIRM" | "FORCE_SKIP" | "FORCE_DIRECT_DEPLOY";
}): Promise<M711UnifiedDecisionResult> {
  const extracted = extractM711GateInputs(input.armRecs, input.contextLabel);
  const safeFallback = resolveNonNaiveFallback(input.workload, input.baselineCandidate);
  const expertKey = m711ExecutionKey(expertCandidate(input.workload));
  const canReuseStage1 = m711ExecutionKey(safeFallback) === expertKey;

  const paybackGate = evaluateM711PaybackController({
    extracted,
    amortizedExperienceCoreMs: input.amortizedExperienceCoreMs,
    canReusePairedSearchForStage1: canReuseStage1,
    noiseFloorPct: input.noiseFloorPct,
    workload: input.workload,
    bestFreeCandidate: safeFallback,
  });

  const action: M711GateAction =
    input.forceGateOverride === "FORCE_SKIP"
      ? "SKIP_TO_FALLBACK"
      : input.forceGateOverride === "FORCE_DIRECT_DEPLOY"
        ? "DIRECT_DEPLOY"
        : input.forceGateOverride === "FORCE_CONFIRM"
          ? "CONFIRM_THEN_DECIDE"
          : paybackGate.action;

  if (action === "SKIP_TO_FALLBACK") {
    return {
      extracted,
      paybackGate,
      action,
      confirmation: null,
      regressionGuardTriggered: false,
      deployedCandidate: safeFallback,
      deployedCandidateId: safeFallback.candidateId,
      keptFallback: true,
    };
  }

  if (action === "DIRECT_DEPLOY") {
    // Already verified bit-exact on every paired search sample; 0ms separate confirmation cost!
    return {
      extracted,
      paybackGate,
      action,
      confirmation: null,
      regressionGuardTriggered: false,
      deployedCandidate: extracted.candidate,
      deployedCandidateId: extracted.candidate.candidateId,
      keptFallback: false,
    };
  }

  const confirmation = await confirmM711PairedWithSearchReuse({
    workload: input.workload,
    candidate: extracted.candidate,
    baseline: safeFallback,
    workDir: input.confirmWorkDir,
    seed: input.confirmSeed,
    noiseFloorPct: input.noiseFloorPct,
    nonConfirmOneTimeCoreMs: extracted.searchCostMedianCoreMs + input.amortizedExperienceCoreMs,
    pairedSearchSamples: canReuseStage1 ? extracted.validPairedSamples : undefined,
  });

  // Lever 1: Expected-value deploy criterion (bit-exact + median candidate strictly faster than median baseline)
  const expectedValuePositive =
    confirmation.answerCheckPassed &&
    Number.isFinite(confirmation.medianCandidateCoreMs) &&
    Number.isFinite(confirmation.medianBaselineCoreMs) &&
    confirmation.medianCandidateCoreMs < confirmation.medianBaselineCoreMs;

  const passesDeployRule =
    input.forceGateOverride === "FORCE_CONFIRM" ? confirmation.answerCheckPassed : expectedValuePositive;

  const regressionGuardTriggered = !passesDeployRule;
  const deployed = passesDeployRule ? extracted.candidate : safeFallback;
  return {
    extracted,
    paybackGate,
    action,
    confirmation,
    regressionGuardTriggered,
    deployedCandidate: deployed,
    deployedCandidateId: deployed.candidateId,
    keptFallback: !passesDeployRule,
  };
}

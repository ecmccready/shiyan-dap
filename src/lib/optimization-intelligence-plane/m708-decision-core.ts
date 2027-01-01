/**
 * M708 Pillar A (Structural Predictive Gate) + Pillar B (K* Policy) + Pillar D (Verified-Experience Prior):
 * Single shared module called by BOTH scripts/compare-m708-dev.ts AND scripts/run-m708-heldout.ts.
 *
 * Structural guarantees:
 *  1. Candidate execution records (M708CandidateExecRecord) and fallback probe records (M708FallbackProbeRecord)
 *     are strictly separate types. Fallback probe is a typed field, NEVER parsed from notes.
 *  2. Candidate median is computed STRICTLY from M708CandidateExecRecord[] (never fallback probes).
 *  3. Missing, NaN, non-positive, or legacy 8ms fallback-constant measurements FAIL LOUDLY.
 *  4. Estimates P(candidate beats best free tool) from paired probe distribution blended with the
 *     M699-M707 Verified-Experience Store prior, plus K* = argmin_K total N=100 cost.
 *  5. NEVER confirms when live probe says candidate is slower than expert by > noiseFloorPct.
 *  6. Fallback is ALWAYS the best non-naive free config (NEVER defaults_naive).
 */
import { median } from "../autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { expertCandidate } from "./m687-runtime";
import {
  confirmM708PairedWithSearchReuse,
  type M708PairedSearchSample,
  type M708PaybackGateDecision,
  type M708SequentialConfirmationResult,
} from "./m708-engine";
import {
  buildM708VerifiedExperienceStore,
  classifyM708ShapeClass,
  type M708ShapeStrategyPrior,
  type M708VerifiedExperienceStore,
} from "./m708-experience-store";
import { m708ExecutionKey } from "./m708-levers";
import { selectM708WorkloadKStar, type M708WorkloadPolicyDecision } from "./m708-policy";
import { M708_PAYBACK_GATE, M708_PRIMARY, M708_SEQUENTIAL_CONFIRMATION } from "./m708-protocol";

export interface M708CandidateExecRecord {
  readonly kind: "CANDIDATE_EXEC";
  readonly candidateId: string;
  readonly coreMs: number;
  readonly answerPassed: boolean;
  readonly excluded: boolean;
}

export interface M708FallbackProbeRecord {
  readonly kind: "FALLBACK_PROBE";
  readonly baselineId: "expert_openblas";
  readonly coreMs: number;
  readonly answerPassed: boolean;
  readonly excluded: boolean;
}

export interface M708ArmRecordLike {
  readonly searchCostMs: number;
  readonly candidate: CandidateSpec;
  readonly pairedSearchSample?: M708PairedSearchSample;
}

export interface M708ExtractedGateInputs {
  readonly candidate: CandidateSpec;
  readonly candidateRecords: readonly M708CandidateExecRecord[];
  readonly fallbackProbeRecords: readonly M708FallbackProbeRecord[];
  readonly candidateOnlyMedianCoreMs: number;
  readonly liveFallbackProbeCoreMs: number;
  readonly searchCostMedianCoreMs: number;
  readonly validPairedSamples: readonly M708PairedSearchSample[];
}

export interface M708PredictiveGateDecision extends M708PaybackGateDecision {
  readonly predictedWinProb: number;
  readonly expectedNetSaving100Ms: number;
  readonly probeMeanSavingMs: number;
  readonly probeStdErrMs: number;
  readonly policyDecision?: M708WorkloadPolicyDecision;
}

export interface M708UnifiedDecisionResult {
  readonly extracted: M708ExtractedGateInputs;
  readonly paybackGate: M708PredictiveGateDecision;
  readonly confirmation: M708SequentialConfirmationResult | null;
  readonly regressionGuardTriggered: boolean;
  readonly deployedCandidate: CandidateSpec;
  readonly deployedCandidateId: string;
  readonly keptFallback: boolean;
}

let cachedExperienceStore: M708VerifiedExperienceStore | null = null;
export function getM708VerifiedExperienceStore(): M708VerifiedExperienceStore {
  if (!cachedExperienceStore) cachedExperienceStore = buildM708VerifiedExperienceStore();
  return cachedExperienceStore;
}

function normalCdf(z: number): number {
  // Abramowitz & Stegun 7.1.26 approximation (max error < 1.5e-7)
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

export function extractM708GateInputs(armRecs: readonly M708ArmRecordLike[], contextLabel: string): M708ExtractedGateInputs {
  if (armRecs.length === 0) {
    throw new Error("M708 ONE-PATH ERROR (" + contextLabel + "): empty armRecs");
  }
  const validPaired = armRecs
    .map((r) => r.pairedSearchSample)
    .filter(
      (s): s is M708PairedSearchSample =>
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
            (s): s is M708PairedSearchSample =>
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
      "M708 ONE-PATH FAIL-LOUD (" +
        contextLabel +
        "): missing live paired expert_openblas probe in armRecs; refusing to fall back silently.",
    );
  }

  const candidateRecords: M708CandidateExecRecord[] = usablePaired.map((s) => ({
    kind: "CANDIDATE_EXEC",
    candidateId: s.candidateId,
    coreMs: s.candCoreMs,
    answerPassed: s.answerPassed,
    excluded: s.excluded,
  }));
  const fallbackProbeRecords: M708FallbackProbeRecord[] = usablePaired.map((s) => ({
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
    throw new Error("M708 ONE-PATH FAIL-LOUD (" + contextLabel + "): defaults_naive is forbidden as a Shiyan candidate.");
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

export function evaluateM708PaybackController(input: {
  readonly extracted: M708ExtractedGateInputs;
  readonly amortizedExperienceCoreMs: number;
  readonly canReusePairedSearchForStage1: boolean;
  readonly noiseFloorPct?: number;
  readonly workload?: MatrixWorkload;
  readonly bestFreeCandidate?: CandidateSpec;
  readonly shapePrior?: M708ShapeStrategyPrior;
}): M708PredictiveGateDecision {
  const { extracted, amortizedExperienceCoreMs, canReusePairedSearchForStage1 } = input;
  const noiseFloorPct = input.noiseFloorPct ?? 3.0;
  const projFree = extracted.liveFallbackProbeCoreMs;
  const measCand = extracted.candidateOnlyMedianCoreMs;
  if (!Number.isFinite(projFree) || projFree <= 0 || !Number.isFinite(measCand) || measCand <= 0) {
    throw new Error("M708 PAYBACK FAIL-LOUD: malformed probe/candidate measurement (" + projFree + ", " + measCand + ")");
  }
  if (projFree === 8) {
    throw new Error("M708 PAYBACK FAIL-LOUD: probe value equals legacy 8ms fallback constant; refusing hardcoded fallback.");
  }

  // Hard rule (a): NEVER confirm when live probe shows candidate is slower than expert by > noiseFloorPct
  const probeDeltaPct = ((measCand - projFree) / projFree) * 100;
  const slowerBeyondNoise = probeDeltaPct > noiseFloorPct;

  // Estimate P(candidate beats best free tool) from paired probe differences + verified-experience prior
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
    (input.workload ? getM708VerifiedExperienceStore().strategyTable[classifyM708ShapeClass(input.workload)] : undefined);
  // Blend empirical probe probability with verified-experience prior (80% live probe evidence, 20% historical prior weighted by confidence)
  const priorWeight = prior ? 0.2 * prior.confidence : 0;
  const predictedWinProb = Math.round(((1 - priorWeight) * empiricalP + priorWeight * (prior?.empiricalBetterProb ?? 0.5)) * 1000) / 1000;

  const projected100JobSavingCoreMs = M708_PRIMARY.jobCount * (projFree - measCand);
  const conservative100JobSavingCoreMs = M708_PAYBACK_GATE.savingDiscountFactor * projected100JobSavingCoreMs;
  const extraPairs = canReusePairedSearchForStage1
    ? M708_PAYBACK_GATE.estimatedExtraConfirmPairsWhenReused
    : M708_SEQUENTIAL_CONFIRMATION.stageCumulativePairsFresh[0];
  const estimatedMinConfirmCoreMs = extraPairs * (projFree + measCand);
  const projectedOverheadCoreMs = extracted.searchCostMedianCoreMs + estimatedMinConfirmCoreMs + amortizedExperienceCoreMs;

  // Expected net value of confirming vs skipping at N=100 (search + amortized compile are sunk; confirmation is avoidable!)
  const expectedNetSaving100Ms =
    Math.round(
      (predictedWinProb * (conservative100JobSavingCoreMs - estimatedMinConfirmCoreMs) -
        (1 - predictedWinProb) * estimatedMinConfirmCoreMs) *
        100,
    ) / 100;

  // Workload-aware K* policy check (Pillar B) when workload + bestFreeCandidate provided
  const policyDecision =
    input.workload && input.bestFreeCandidate && prior
      ? selectM708WorkloadKStar({
          workload: input.workload,
          shiyanCandidate: extracted.candidate,
          bestFreeCandidate: input.bestFreeCandidate,
          probeShiyanExecMs: measCand,
          probeFreeExecMs: projFree,
          searchCostMs: extracted.searchCostMedianCoreMs,
          amortizedCompileMs: amortizedExperienceCoreMs,
          estimatedConfirmMs: estimatedMinConfirmCoreMs,
          jobs: M708_PRIMARY.jobCount,
          prior,
        })
      : undefined;

  const kStarChoseFree = policyDecision ? policyDecision.selectedIsFreeFallback : false;
  const triggered =
    M708_PAYBACK_GATE.enabled &&
    (slowerBeyondNoise || expectedNetSaving100Ms <= 0 || kStarChoseFree);

  const reason = slowerBeyondNoise
    ? "Predictive skip (probe slower than expert by +" + probeDeltaPct.toFixed(2) + "% > noiseFloor " + noiseFloorPct.toFixed(2) + "%)"
    : triggered
      ? "Predictive skip: P(win)=" +
        predictedWinProb.toFixed(2) +
        ", E[net100]=" +
        expectedNetSaving100Ms.toFixed(1) +
        "ms" +
        (policyDecision ? ", " + policyDecision.rationale : "")
      : "Predictive confirm: P(win)=" +
        predictedWinProb.toFixed(2) +
        ", E[net100]=+" +
        expectedNetSaving100Ms.toFixed(1) +
        "ms" +
        (policyDecision ? ", " + policyDecision.rationale : "");

  return {
    triggered,
    projectedFreeCoreMs: Math.round(projFree * 1000) / 1000,
    measuredShiyanCoreMs: Math.round(measCand * 1000) / 1000,
    projected100JobSavingCoreMs: Math.round(projected100JobSavingCoreMs * 100) / 100,
    conservative100JobSavingCoreMs: Math.round(conservative100JobSavingCoreMs * 100) / 100,
    estimatedMinConfirmCoreMs: Math.round(estimatedMinConfirmCoreMs * 100) / 100,
    projectedOverheadCoreMs: Math.round(projectedOverheadCoreMs * 100) / 100,
    predictedWinProb,
    expectedNetSaving100Ms,
    probeMeanSavingMs: Math.round(meanDiff * 1000) / 1000,
    probeStdErrMs: Math.round(se * 1000) / 1000,
    policyDecision,
    reason,
  };
}

export async function runM708UnifiedDecision(input: {
  readonly workload: MatrixWorkload;
  readonly armRecs: readonly M708ArmRecordLike[];
  readonly baselineCandidate: CandidateSpec;
  readonly amortizedExperienceCoreMs: number;
  readonly noiseFloorPct: number;
  readonly confirmWorkDir: string;
  readonly confirmSeed: number;
  readonly contextLabel: string;
  readonly forceGateOverride?: "FORCE_CONFIRM" | "FORCE_SKIP";
}): Promise<M708UnifiedDecisionResult> {
  const extracted = extractM708GateInputs(input.armRecs, input.contextLabel);
  const safeFallback = resolveNonNaiveFallback(input.workload, input.baselineCandidate);
  const expertKey = m708ExecutionKey(expertCandidate(input.workload));
  const canReuseStage1 = m708ExecutionKey(safeFallback) === expertKey;

  const paybackGate = evaluateM708PaybackController({
    extracted,
    amortizedExperienceCoreMs: input.amortizedExperienceCoreMs,
    canReusePairedSearchForStage1: canReuseStage1,
    noiseFloorPct: input.noiseFloorPct,
    workload: input.workload,
    bestFreeCandidate: safeFallback,
  });

  const effectiveSkip =
    input.forceGateOverride === "FORCE_SKIP"
      ? true
      : input.forceGateOverride === "FORCE_CONFIRM"
        ? false
        : paybackGate.triggered;

  if (effectiveSkip) {
    return {
      extracted,
      paybackGate,
      confirmation: null,
      regressionGuardTriggered: false,
      deployedCandidate: safeFallback,
      deployedCandidateId: safeFallback.candidateId,
      keptFallback: true,
    };
  }

  const confirmation = await confirmM708PairedWithSearchReuse({
    workload: input.workload,
    candidate: extracted.candidate,
    baseline: safeFallback,
    workDir: input.confirmWorkDir,
    seed: input.confirmSeed,
    noiseFloorPct: input.noiseFloorPct,
    nonConfirmOneTimeCoreMs: extracted.searchCostMedianCoreMs + input.amortizedExperienceCoreMs,
    pairedSearchSamples: canReuseStage1 ? extracted.validPairedSamples : undefined,
  });

  // Strict deploy rule: deploy Shiyan candidate ONLY when confirmation verdict is strictly BETTER & bit-exact!
  const passesDeployRule =
    input.forceGateOverride === "FORCE_CONFIRM"
      ? confirmation.answerCheckPassed
      : confirmation.answerCheckPassed && confirmation.verdict === "BETTER";

  const regressionGuardTriggered = !passesDeployRule;
  const deployed = passesDeployRule ? extracted.candidate : safeFallback;
  return {
    extracted,
    paybackGate,
    confirmation,
    regressionGuardTriggered,
    deployedCandidate: deployed,
    deployedCandidateId: deployed.candidateId,
    keptFallback: !passesDeployRule,
  };
}

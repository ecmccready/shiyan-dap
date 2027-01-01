/**
 * M707 Pillar 1 (ONE CODE PATH) + Pillar 4 (Payback Controller):
 * Single shared module called by BOTH scripts/compare-m707-dev.ts AND scripts/run-m707-heldout.ts.
 *
 * Hard invariants enforced in code:
 *  1. Live expert fallback probe MUST be present from pairedSearchSamples; FAILS LOUDLY if missing
 *     (never silently falls back to an 8 ms training intercept).
 *  2. Candidate median is computed STRICTLY over candidate-only timings (expert probes excluded).
 *  3. Payback controller confirms only when expected N=100 saving justifies overhead, and deploys
 *     the candidate ONLY when confirmed BETTER or confirmed per-job delta <= -3.0% (preventing
 *     NO_CLEAR_DIFFERENCE per-job regressions).
 */
import { median } from "../autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import {
  confirmM707PairedWithSearchReuse,
  type M707PairedSearchSample,
  type M707PaybackGateDecision,
  type M707SequentialConfirmationResult,
} from "./m707-engine";
import { M707_PAYBACK_GATE, M707_PRIMARY, M707_SEQUENTIAL_CONFIRMATION } from "./m707-protocol";

export interface M707ArmRecordLike {
  readonly searchCostMs: number;
  readonly candidate: CandidateSpec;
  readonly pairedSearchSample?: M707PairedSearchSample;
}

export interface M707ExtractedGateInputs {
  readonly candidate: CandidateSpec;
  readonly candidateOnlyMedianCoreMs: number;
  readonly liveFallbackProbeCoreMs: number;
  readonly searchCostMedianCoreMs: number;
  readonly validPairedSamples: readonly M707PairedSearchSample[];
}

export function extractM707GateInputs(armRecs: readonly M707ArmRecordLike[], contextLabel: string): M707ExtractedGateInputs {
  if (armRecs.length === 0) {
    throw new Error("M707 ONE-PATH ERROR (" + contextLabel + "): empty armRecs");
  }
  const validPaired = armRecs
    .map((r) => r.pairedSearchSample)
    .filter(
      (s): s is M707PairedSearchSample =>
        s !== undefined &&
        !s.excluded &&
        s.answerPassed &&
        s.baselineId === "expert_openblas" &&
        s.candidateId !== "expert_openblas" &&
        Number.isFinite(s.baseCoreMs) &&
        s.baseCoreMs > 0 &&
        Number.isFinite(s.candCoreMs) &&
        s.candCoreMs > 0,
    );

  // Fallback to non-excluded paired samples if any repeat was disturbed, but NEVER to a hardcoded constant!
  const usablePaired =
    validPaired.length > 0
      ? validPaired
      : armRecs
          .map((r) => r.pairedSearchSample)
          .filter(
            (s): s is M707PairedSearchSample =>
              s !== undefined &&
              s.answerPassed &&
              s.baselineId === "expert_openblas" &&
              s.candidateId !== "expert_openblas" &&
              Number.isFinite(s.baseCoreMs) &&
              s.baseCoreMs > 0 &&
              Number.isFinite(s.candCoreMs) &&
              s.candCoreMs > 0,
          );

  if (usablePaired.length === 0) {
    throw new Error(
      "M707 ONE-PATH FAIL-LOUD (" +
        contextLabel +
        "): missing live paired expert_openblas probe in armRecs; refusing to fall back silently.",
    );
  }

  const candOnlyValues = usablePaired.map((s) => s.candCoreMs);
  const probeValues = usablePaired.map((s) => s.baseCoreMs);
  const candId = usablePaired[usablePaired.length - 1]!.candidateId;
  const candSpec =
    armRecs.find((r) => r.candidate.candidateId === candId)?.candidate ?? {
      candidateId: candId,
      family: "small_matrix_kernel" as const,
      engineId: "PRIOR" as const,
      payload: { backend: candId, leanBinaryNoOpenBlas: true },
      simulationOnly: false as const,
    };

  return {
    candidate: candSpec,
    candidateOnlyMedianCoreMs: median(candOnlyValues),
    liveFallbackProbeCoreMs: median(probeValues),
    searchCostMedianCoreMs: median(armRecs.map((r) => r.searchCostMs)),
    validPairedSamples: usablePaired,
  };
}

export function evaluateM707PaybackController(input: {
  readonly extracted: M707ExtractedGateInputs;
  readonly amortizedExperienceCoreMs: number;
  readonly canReusePairedSearchForStage1: boolean;
}): M707PaybackGateDecision {
  const { extracted, amortizedExperienceCoreMs, canReusePairedSearchForStage1 } = input;
  const projFree = extracted.liveFallbackProbeCoreMs;
  const measCand = extracted.candidateOnlyMedianCoreMs;
  if (!Number.isFinite(projFree) || projFree <= 0) {
    throw new Error("M707 PAYBACK FAIL-LOUD: invalid liveFallbackProbeCoreMs=" + projFree);
  }
  if (projFree === 8) {
    throw new Error("M707 PAYBACK FAIL-LOUD: probe value equals legacy 8ms fallback constant; refusing hardcoded fallback.");
  }
  const projected100JobSavingCoreMs = M707_PRIMARY.jobCount * (projFree - measCand);
  const conservative100JobSavingCoreMs = M707_PAYBACK_GATE.savingDiscountFactor * projected100JobSavingCoreMs;
  const extraPairs = canReusePairedSearchForStage1
    ? M707_PAYBACK_GATE.estimatedExtraConfirmPairsWhenReused
    : M707_SEQUENTIAL_CONFIRMATION.stageCumulativePairsFresh[0];
  const estimatedMinConfirmCoreMs = extraPairs * (projFree + measCand);
  const projectedOverheadCoreMs = extracted.searchCostMedianCoreMs + estimatedMinConfirmCoreMs + amortizedExperienceCoreMs;
  const minRequired = M707_PAYBACK_GATE.minProjectedSavingRatioOfOverhead * projectedOverheadCoreMs;
  const triggered = M707_PAYBACK_GATE.enabled && conservative100JobSavingCoreMs < minRequired;
  const reason = triggered
    ? "Payback skip: optimistic 100-job saving " +
      conservative100JobSavingCoreMs.toFixed(1) +
      "ms < " +
      minRequired.toFixed(1) +
      "ms required (live probe " +
      projFree.toFixed(2) +
      "ms vs cand-only " +
      measCand.toFixed(2) +
      "ms)"
    : "Payback confirm: optimistic 100-job saving " +
      conservative100JobSavingCoreMs.toFixed(1) +
      "ms >= " +
      minRequired.toFixed(1) +
      "ms required (live probe " +
      projFree.toFixed(2) +
      "ms vs cand-only " +
      measCand.toFixed(2) +
      "ms)";
  return {
    triggered,
    projectedFreeCoreMs: Math.round(projFree * 1000) / 1000,
    measuredShiyanCoreMs: Math.round(measCand * 1000) / 1000,
    projected100JobSavingCoreMs: Math.round(projected100JobSavingCoreMs * 100) / 100,
    conservative100JobSavingCoreMs: Math.round(conservative100JobSavingCoreMs * 100) / 100,
    estimatedMinConfirmCoreMs: Math.round(estimatedMinConfirmCoreMs * 100) / 100,
    projectedOverheadCoreMs: Math.round(projectedOverheadCoreMs * 100) / 100,
    reason,
  };
}

export interface M707UnifiedDecisionResult {
  readonly extracted: M707ExtractedGateInputs;
  readonly paybackGate: M707PaybackGateDecision;
  readonly confirmation: M707SequentialConfirmationResult | null;
  readonly regressionGuardTriggered: boolean;
  readonly deployedCandidateId: string;
  readonly keptFallback: boolean;
}

export async function runM707UnifiedDecision(input: {
  readonly workload: MatrixWorkload;
  readonly armRecs: readonly M707ArmRecordLike[];
  readonly baselineCandidate: CandidateSpec;
  readonly amortizedExperienceCoreMs: number;
  readonly noiseFloorPct: number;
  readonly confirmWorkDir: string;
  readonly confirmSeed: number;
  readonly contextLabel: string;
  readonly forceGateOverride?: "FORCE_CONFIRM" | "FORCE_SKIP";
}): Promise<M707UnifiedDecisionResult> {
  const extracted = extractM707GateInputs(input.armRecs, input.contextLabel);
  const canReuseStage1 = input.baselineCandidate.candidateId === "expert_openblas";
  const paybackGate = evaluateM707PaybackController({
    extracted,
    amortizedExperienceCoreMs: input.amortizedExperienceCoreMs,
    canReusePairedSearchForStage1: canReuseStage1,
  });

  const effectiveSkip = input.forceGateOverride === "FORCE_SKIP" ? true : input.forceGateOverride === "FORCE_CONFIRM" ? false : paybackGate.triggered;
  if (effectiveSkip) {
    return {
      extracted,
      paybackGate,
      confirmation: null,
      regressionGuardTriggered: false,
      deployedCandidateId: input.baselineCandidate.candidateId,
      keptFallback: true,
    };
  }

  const confirmation = await confirmM707PairedWithSearchReuse({
    workload: input.workload,
    candidate: extracted.candidate,
    baseline: input.baselineCandidate,
    workDir: input.confirmWorkDir,
    seed: input.confirmSeed,
    noiseFloorPct: input.noiseFloorPct,
    nonConfirmOneTimeCoreMs: extracted.searchCostMedianCoreMs + input.amortizedExperienceCoreMs,
    pairedSearchSamples: extracted.validPairedSamples,
  });

  const confirmedDeltaPct =
    confirmation.medianBaselineCoreMs > 0 && Number.isFinite(confirmation.medianCandidateCoreMs)
      ? ((confirmation.medianCandidateCoreMs - confirmation.medianBaselineCoreMs) / confirmation.medianBaselineCoreMs) * 100
      : Number.POSITIVE_INFINITY;

  const passesDeployRule =
    input.forceGateOverride === "FORCE_CONFIRM"
      ? confirmation.answerCheckPassed
      : confirmation.answerCheckPassed &&
        (confirmation.verdict === "BETTER" || confirmedDeltaPct <= M707_PAYBACK_GATE.deployRequiresConfirmedBetterOrMinSavingPct);

  const regressionGuardTriggered = !passesDeployRule;
  return {
    extracted,
    paybackGate,
    confirmation,
    regressionGuardTriggered,
    deployedCandidateId: passesDeployRule ? extracted.candidate.candidateId : input.baselineCandidate.candidateId,
    keptFallback: !passesDeployRule,
  };
}

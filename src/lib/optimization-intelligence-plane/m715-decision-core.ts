/**
 * M715 Gemm-Specialist + Pre-Probe Skip Prior Unified Decision Core
 * (ONE CODE PATH for dev AND held-out).
 */
import path from "node:path";
import type { CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { m711WorkloadFlops } from "./m711-levers";
import {
  exactWilcoxonHodgesLehmannCiV21,
  honestTotalCostBootstrapCi,
  measureM711InterleavedPairs,
  type M711PairedSearchSample,
} from "./m711-engine";
import { m712RegimeFor } from "./m712-archive";
import {
  M714_SYMMETRIC_PROBE_OPTIONS,
  runM714SymmetricPairedSearchProbe,
  runM714UnifiedDecision,
  verifyM714ReusedCalibration,
  type M714CheapConfirmResult,
  type M714PaybackDecision,
  type M714UnifiedDecisionResult,
} from "./m714-decision-core";
import type { M715RegimeLinearPrior } from "./m715-experience-store";
import { M715_BUDGETS, M715_PRE_PROBE_SKIP } from "./m715-protocol";

export {
  exactWilcoxonHodgesLehmannCiV21,
  honestTotalCostBootstrapCi,
  measureM711InterleavedPairs,
  M714_SYMMETRIC_PROBE_OPTIONS as M715_SYMMETRIC_PROBE_OPTIONS,
  runM714SymmetricPairedSearchProbe as runM715SymmetricPairedSearchProbe,
  verifyM714ReusedCalibration as verifyM715ReusedCalibration,
};

export interface M715PreProbeDecision {
  readonly shouldSkipPreProbe: boolean;
  readonly regime: "small_gemm" | "medium_gemm" | "small_fused" | "medium_fused";
  readonly gflops: number;
  readonly expectedFreeCoreMs: number;
  readonly expectedShiyanCoreMs: number;
  readonly predictedGainPct: number;
  readonly predictedNetPayback100Ms: number;
  readonly guardPct: number;
  readonly routingOverheadCoreMs: number;
  readonly reason: string;
}

export function evaluateM715PreProbeSkipPrior(input: {
  readonly workload: MatrixWorkload;
  readonly priors: Record<"small_gemm" | "medium_gemm" | "small_fused" | "medium_fused", M715RegimeLinearPrior>;
  readonly amortizedExperienceCoreMs: number;
  readonly preProbeRoutingCoreMs: number;
  readonly aaNoiseFloorPct?: number;
}): M715PreProbeDecision {
  const t0 = performance.now();
  const regime = m712RegimeFor(input.workload);
  const prior = input.priors[regime];
  const gflops = m711WorkloadFlops(input.workload) / 1e9;
  const expectedFreeCoreMs = Math.max(1.0, prior.freeInterceptMs + prior.freeSlopeMsPerGflop * gflops);
  const expectedShiyanCoreMs = Math.max(1.0, prior.shiyanInterceptMs + prior.shiyanSlopeMsPerGflop * gflops);
  const predictedGainPct = ((expectedFreeCoreMs - expectedShiyanCoreMs) / expectedFreeCoreMs) * 100;
  const guardPct = Math.max(M715_PRE_PROBE_SKIP.minPredictedGainPct, input.aaNoiseFloorPct ?? 3.0);
  const expectedSunkMs = input.amortizedExperienceCoreMs + prior.empiricalExpectedProbeMs;
  const predictedNetPayback100Ms = M715_BUDGETS.primaryJobCount * (expectedFreeCoreMs - expectedShiyanCoreMs) - expectedSunkMs;
  const evalMs = Math.max(0.01, performance.now() - t0);
  const routingOverheadCoreMs = Math.round((input.preProbeRoutingCoreMs + evalMs) * 1000) / 1000;

  const shouldSkip =
    predictedGainPct < guardPct || predictedNetPayback100Ms <= M715_PRE_PROBE_SKIP.minPredictedNetPayback100Ms;
  const reason = shouldSkip
    ? "Pre-probe skip (0ms compile/probe/confirm, " +
      routingOverheadCoreMs.toFixed(2) +
      "ms routing): predicted gain " +
      predictedGainPct.toFixed(1) +
      "% < guard " +
      guardPct.toFixed(1) +
      "% or netPayback100=" +
      predictedNetPayback100Ms.toFixed(1) +
      "ms <= 0"
    : "Proceed to probe: predicted gain " +
      predictedGainPct.toFixed(1) +
      "% >= guard " +
      guardPct.toFixed(1) +
      "%, netPayback100=" +
      predictedNetPayback100Ms.toFixed(1) +
      "ms";

  return {
    shouldSkipPreProbe: shouldSkip,
    regime,
    gflops: Math.round(gflops * 10000) / 10000,
    expectedFreeCoreMs: Math.round(expectedFreeCoreMs * 100) / 100,
    expectedShiyanCoreMs: Math.round(expectedShiyanCoreMs * 100) / 100,
    predictedGainPct: Math.round(predictedGainPct * 100) / 100,
    predictedNetPayback100Ms: Math.round(predictedNetPayback100Ms * 10) / 10,
    guardPct: Math.round(guardPct * 100) / 100,
    routingOverheadCoreMs,
    reason,
  };
}

export interface M715UnifiedDecisionResult {
  readonly action: "PRE_PROBE_SKIP" | M714UnifiedDecisionResult["action"];
  readonly preProbe: M715PreProbeDecision;
  readonly paybackGate: M714PaybackDecision | null;
  readonly confirmation: M714CheapConfirmResult | null;
  readonly deployedCandidate: CandidateSpec;
  readonly deployedCandidateId: string;
  readonly searchedCandidateId: string;
  readonly keptFallback: boolean;
  readonly amortizedExperienceBilledMs: number;
  readonly probeSearchSamplesMs: readonly number[];
  readonly probeSearchMedianMs: number;
  readonly verificationCoreMs: number;
  readonly totalOneTimeCoreMs: number;
  readonly candidateOnlyMedianCoreMs: number | null;
}

export async function runM715UnifiedDecision(input: {
  readonly workload: MatrixWorkload;
  readonly candidate: CandidateSpec;
  readonly bestFreeCandidate: CandidateSpec;
  readonly priors: Record<"small_gemm" | "medium_gemm" | "small_fused" | "medium_fused", M715RegimeLinearPrior>;
  readonly amortizedExperienceCoreMs: number;
  readonly preProbeRoutingCoreMs: number;
  readonly noiseFloorPct: number;
  readonly workDir: string;
  readonly searchSeeds: readonly number[];
  readonly confirmSeed: number;
  readonly contextLabel: string;
}): Promise<M715UnifiedDecisionResult> {
  const preProbe = evaluateM715PreProbeSkipPrior({
    workload: input.workload,
    priors: input.priors,
    amortizedExperienceCoreMs: input.amortizedExperienceCoreMs,
    preProbeRoutingCoreMs: input.preProbeRoutingCoreMs,
    aaNoiseFloorPct: input.noiseFloorPct,
  });

  if (preProbe.shouldSkipPreProbe) {
    const billed = Math.round(Math.min(M715_PRE_PROBE_SKIP.maxSkipOverheadCoreMs, preProbe.routingOverheadCoreMs) * 1000) / 1000;
    return {
      action: "PRE_PROBE_SKIP",
      preProbe,
      paybackGate: null,
      confirmation: null,
      deployedCandidate: input.bestFreeCandidate,
      deployedCandidateId: input.bestFreeCandidate.candidateId,
      searchedCandidateId: input.candidate.candidateId,
      keptFallback: true,
      amortizedExperienceBilledMs: 0,
      probeSearchSamplesMs: [billed],
      probeSearchMedianMs: billed,
      verificationCoreMs: 0,
      totalOneTimeCoreMs: billed,
      candidateOnlyMedianCoreMs: null,
    };
  }

  const armRecs: {
    readonly searchCostMs: number;
    readonly candidate: CandidateSpec;
    readonly pairedSearchSample: M711PairedSearchSample;
  }[] = [];
  for (let i = 0; i < input.searchSeeds.length; i++) {
    const p = await runM714SymmetricPairedSearchProbe({
      workload: input.workload,
      candidate: input.candidate,
      bestFreeCandidate: input.bestFreeCandidate,
      workDir: path.join(input.workDir, "probe-" + i),
      pairSeed: input.searchSeeds[i]!,
    });
    armRecs.push({
      searchCostMs: p.searchCostMs,
      candidate: p.candidate,
      pairedSearchSample: p.pairedSearchSample,
    });
  }

  const m714Res = await runM714UnifiedDecision({
    workload: input.workload,
    armRecs,
    bestFreeCandidate: input.bestFreeCandidate,
    amortizedExperienceCoreMs: input.amortizedExperienceCoreMs,
    noiseFloorPct: input.noiseFloorPct,
    confirmWorkDir: path.join(input.workDir, "conf-M715"),
    confirmSeed: input.confirmSeed,
    contextLabel: input.contextLabel,
  });

  const vMs = m714Res.confirmation ? m714Res.confirmation.verificationCoreMs : 0;
  const totalOneTimeCoreMs = Math.round((m714Res.extracted.searchCostMedianCoreMs + input.amortizedExperienceCoreMs + vMs) * 100) / 100;

  return {
    action: m714Res.action,
    preProbe,
    paybackGate: m714Res.paybackGate,
    confirmation: m714Res.confirmation,
    deployedCandidate: m714Res.deployedCandidate,
    deployedCandidateId: m714Res.deployedCandidateId,
    searchedCandidateId: input.candidate.candidateId,
    keptFallback: m714Res.keptFallback,
    amortizedExperienceBilledMs: input.amortizedExperienceCoreMs,
    probeSearchSamplesMs: armRecs.map((r) => r.searchCostMs),
    probeSearchMedianMs: m714Res.extracted.searchCostMedianCoreMs,
    verificationCoreMs: vMs,
    totalOneTimeCoreMs,
    candidateOnlyMedianCoreMs: m714Res.extracted.candidateOnlyMedianCoreMs,
  };
}

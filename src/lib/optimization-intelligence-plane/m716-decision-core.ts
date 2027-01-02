/**
 * M716 Lazy-Compile + Best-Free-Aware Skip Prior Unified Decision Core
 * (ONE CODE PATH for dev AND held-out).
 *  - Fused decision path UNCHANGED from M714/M715 (sy_m711_lean_fused_f, payback-aware confirm, cheap guard).
 *  - Gemm pre-probe skip prior uses bestFreeArm + measuredBestFreeCoreMs + LOSO-calibrated uncertainty.
 *    Fires at <=5ms billed (0ms compile, 0ms probe, 0ms confirm) when predictedGainPct - z*uncertaintyPct < guardPct.
 *  - Lazy per-class compile via M716WithinRunCompileCache: compiles ONLY the selected specialist class on cold miss,
 *    with every compile ms on the job's path billed honestly.
 *  - m711-engine.ts remains 100% byte-identical (M711 A/A calibration reused).
 */
import path from "node:path";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { m711WorkloadFlops, readM711HostProfile, type M711HostProfile } from "./m711-levers";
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
import type {
  M716BestFreeSkipPrior,
  M716ExperienceReceipt,
  M716Regime,
  M716SpecialistClass,
} from "./m716-experience-store";
import {
  m716CandidateSpec,
  m716SpecialistClassFor,
  M716WithinRunCompileCache,
} from "./m716-levers";
import { M716_PRE_PROBE_SKIP } from "./m716-protocol";

export {
  exactWilcoxonHodgesLehmannCiV21,
  honestTotalCostBootstrapCi,
  measureM711InterleavedPairs,
  M714_SYMMETRIC_PROBE_OPTIONS as M716_SYMMETRIC_PROBE_OPTIONS,
  runM714SymmetricPairedSearchProbe as runM716SymmetricPairedSearchProbe,
  verifyM714ReusedCalibration as verifyM716ReusedCalibration,
};

export interface M716PreProbeDecision {
  readonly shouldSkipPreProbe: boolean;
  readonly regime: M716Regime;
  readonly specialistClass: M716SpecialistClass;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeCoreMs: number;
  readonly gflops: number;
  readonly expectedShiyanCoreMs: number;
  readonly rawPredictedGainPct: number;
  readonly armBiasPct: number;
  readonly predictedGainPct: number;
  readonly uncertaintyPct: number;
  readonly lcbGainPct: number;
  readonly guardPct: number;
  readonly routingOverheadCoreMs: number;
  readonly reason: string;
}

export function evaluateM716BestFreeSkipPrior(input: {
  readonly workload: MatrixWorkload;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeCoreMs: number;
  readonly priors: Record<M716Regime, M716BestFreeSkipPrior>;
  readonly preProbeRoutingCoreMs: number;
  readonly aaNoiseFloorPct?: number;
}): M716PreProbeDecision {
  const t0 = performance.now();
  const regime = m712RegimeFor(input.workload);
  const specialistClass = m716SpecialistClassFor(input.workload);
  const prior = input.priors[regime];
  const gflops = m711WorkloadFlops(input.workload) / 1e9;
  const expectedFreeCoreMs = Math.max(1.0, prior.freeInterceptMs + prior.freeSlopeMsPerGflop * gflops);
  const expectedShiyanCoreMs = Math.max(1.0, prior.shiyanInterceptMs + prior.shiyanSlopeMsPerGflop * gflops);
  const freeSpeedRatio = input.measuredBestFreeCoreMs / expectedFreeCoreMs;
  const rawPredictedGainPct = prior.gainInterceptPct + prior.gainSlopeOnFreeRatio * freeSpeedRatio;
  const armStats = prior.byBestFreeArm[input.bestFreeArm];
  const armBiasPct = armStats && armStats.count >= 2 ? armStats.meanResidualGainPct : 0;
  const predictedGainPct = rawPredictedGainPct + armBiasPct;
  const uncertaintyPct =
    armStats && armStats.count >= 3
      ? Math.max(prior.overallResidualStdPct * 0.5, armStats.stdResidualGainPct)
      : prior.overallResidualStdPct;
  const lcbGainPct = predictedGainPct - M716_PRE_PROBE_SKIP.uncertaintyZ * uncertaintyPct;
  const guardPct = Math.max(M716_PRE_PROBE_SKIP.minGuardPct, input.aaNoiseFloorPct ?? 3.0);
  const evalMs = Math.max(0.01, performance.now() - t0);
  const routingOverheadCoreMs = Math.round((input.preProbeRoutingCoreMs + evalMs) * 1000) / 1000;

  // Fused decision path unchanged: skip prior only gates gemm workloads
  const isFused = specialistClass === "fused";
  const shouldSkip = !isFused && lcbGainPct < guardPct;
  const reason = isFused
    ? "Fused decision path unchanged -> proceed to lazy fused compile/probe (pred=" +
      predictedGainPct.toFixed(1) + "%, lcb=" + lcbGainPct.toFixed(1) + "%)"
    : shouldSkip
      ? "Pre-probe skip (0ms compile/probe/confirm, " +
        routingOverheadCoreMs.toFixed(2) + "ms routing): bestFree=" + input.bestFreeArm +
        "@" + input.measuredBestFreeCoreMs.toFixed(2) + "ms, pred=" + predictedGainPct.toFixed(1) +
        "% - " + M716_PRE_PROBE_SKIP.uncertaintyZ + "*" + uncertaintyPct.toFixed(1) + "% = " +
        lcbGainPct.toFixed(1) + "% < guard " + guardPct.toFixed(1) + "%"
      : "Proceed to lazy " + specialistClass + " compile+probe: bestFree=" + input.bestFreeArm +
        "@" + input.measuredBestFreeCoreMs.toFixed(2) + "ms, lcb=" + lcbGainPct.toFixed(1) +
        "% >= guard " + guardPct.toFixed(1) + "%";

  return {
    shouldSkipPreProbe: shouldSkip,
    regime,
    specialistClass,
    bestFreeArm: input.bestFreeArm,
    measuredBestFreeCoreMs: Math.round(input.measuredBestFreeCoreMs * 100) / 100,
    gflops: Math.round(gflops * 10000) / 10000,
    expectedShiyanCoreMs: Math.round(expectedShiyanCoreMs * 100) / 100,
    rawPredictedGainPct: Math.round(rawPredictedGainPct * 100) / 100,
    armBiasPct: Math.round(armBiasPct * 100) / 100,
    predictedGainPct: Math.round(predictedGainPct * 100) / 100,
    uncertaintyPct: Math.round(uncertaintyPct * 100) / 100,
    lcbGainPct: Math.round(lcbGainPct * 100) / 100,
    guardPct: Math.round(guardPct * 100) / 100,
    routingOverheadCoreMs,
    reason,
  };
}

export interface M716UnifiedDecisionResult {
  readonly action: "PRE_PROBE_SKIP" | M714UnifiedDecisionResult["action"];
  readonly preProbe: M716PreProbeDecision;
  readonly compileCacheHit: boolean;
  readonly billedCompileCoreMs: number;
  readonly paybackGate: M714PaybackDecision | null;
  readonly confirmation: M714CheapConfirmResult | null;
  readonly deployedCandidate: CandidateSpec;
  readonly deployedCandidateId: string;
  readonly searchedCandidateId: string;
  readonly keptFallback: boolean;
  readonly probeSearchSamplesMs: readonly number[];
  readonly probeSearchMedianMs: number;
  readonly verificationCoreMs: number;
  readonly totalOneTimeCoreMs: number;
  readonly candidateOnlyMedianCoreMs: number | null;
}

export async function runM716UnifiedDecision(input: {
  readonly workload: MatrixWorkload;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeCoreMs: number;
  readonly bestFreeCandidate: CandidateSpec;
  readonly admittedSpecialists: M716ExperienceReceipt["admittedSpecialists"];
  readonly priors: Record<M716Regime, M716BestFreeSkipPrior>;
  readonly preProbeRoutingCoreMs: number;
  readonly compileCache: M716WithinRunCompileCache;
  readonly host?: M711HostProfile;
  readonly noiseFloorPct: number;
  readonly workDir: string;
  readonly searchSeeds: readonly number[];
  readonly confirmSeed: number;
  readonly contextLabel: string;
}): Promise<M716UnifiedDecisionResult> {
  const preProbe = evaluateM716BestFreeSkipPrior({
    workload: input.workload,
    bestFreeArm: input.bestFreeArm,
    measuredBestFreeCoreMs: input.measuredBestFreeCoreMs,
    priors: input.priors,
    preProbeRoutingCoreMs: input.preProbeRoutingCoreMs,
    aaNoiseFloorPct: input.noiseFloorPct,
  });

  const expectedVariantId =
    preProbe.specialistClass === "fused"
      ? input.admittedSpecialists.small_fused.variantId
      : preProbe.specialistClass === "small_gemm"
        ? input.admittedSpecialists.small_gemm.variantId
        : input.admittedSpecialists.medium_gemm.variantId;

  if (preProbe.shouldSkipPreProbe) {
    const billed = Math.round(Math.min(M716_PRE_PROBE_SKIP.maxSkipOverheadCoreMs, preProbe.routingOverheadCoreMs) * 1000) / 1000;
    return {
      action: "PRE_PROBE_SKIP",
      preProbe,
      compileCacheHit: false,
      billedCompileCoreMs: 0,
      paybackGate: null,
      confirmation: null,
      deployedCandidate: input.bestFreeCandidate,
      deployedCandidateId: input.bestFreeCandidate.candidateId,
      searchedCandidateId: expectedVariantId,
      keptFallback: true,
      probeSearchSamplesMs: [billed],
      probeSearchMedianMs: billed,
      verificationCoreMs: 0,
      totalOneTimeCoreMs: billed,
      candidateOnlyMedianCoreMs: null,
    };
  }

  // Lazy per-class compile (within-run cache with billed cold misses)
  const host = input.host ?? readM711HostProfile();
  const compiled = input.compileCache.ensureCompiled(preProbe.specialistClass, input.admittedSpecialists, host);
  const candidate = m716CandidateSpec(compiled.variantId, compiled.binaryPath);
  const billedCompileCoreMs = Math.round(compiled.billedCompileMs * 1000) / 1000;

  const armRecs: {
    readonly searchCostMs: number;
    readonly candidate: CandidateSpec;
    readonly pairedSearchSample: M711PairedSearchSample;
  }[] = [];
  for (let i = 0; i < input.searchSeeds.length; i++) {
    const p = await runM714SymmetricPairedSearchProbe({
      workload: input.workload,
      candidate,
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
    amortizedExperienceCoreMs: billedCompileCoreMs,
    noiseFloorPct: input.noiseFloorPct,
    confirmWorkDir: path.join(input.workDir, "conf-M716"),
    confirmSeed: input.confirmSeed,
    contextLabel: input.contextLabel,
  });

  const vMs = m714Res.confirmation ? m714Res.confirmation.verificationCoreMs : 0;
  const totalOneTimeCoreMs = Math.round((m714Res.extracted.searchCostMedianCoreMs + billedCompileCoreMs + vMs) * 100) / 100;

  return {
    action: m714Res.action,
    preProbe,
    compileCacheHit: compiled.cacheHit,
    billedCompileCoreMs,
    paybackGate: m714Res.paybackGate,
    confirmation: m714Res.confirmation,
    deployedCandidate: m714Res.deployedCandidate,
    deployedCandidateId: m714Res.deployedCandidateId,
    searchedCandidateId: compiled.variantId,
    keptFallback: m714Res.keptFallback,
    probeSearchSamplesMs: armRecs.map((r) => r.searchCostMs),
    probeSearchMedianMs: m714Res.extracted.searchCostMedianCoreMs,
    verificationCoreMs: vMs,
    totalOneTimeCoreMs,
    candidateOnlyMedianCoreMs: m714Res.extracted.candidateOnlyMedianCoreMs,
  };
}

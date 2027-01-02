/**
 * M718 Unified Decision Core (ONE CODE PATH for dev AND held-out, CPU_LIVE):
 *  - Prebuilt specialist binaries (4 lean classes: small_gemm, medium_gemm, small_fused, medium_fused)
 *    with training-selected compiler flags (-O1_LEAN vs -O2_LEAN), zero runtime compilation.
 *  - Medium GEMM (and GEMM generally): replaces M717's over-eager LCB pre-probe skip with a cheap probe
 *    using the prebuilt artifact; skips pre-probe ONLY when training clearly shows NO advantage
 *    (UCB = predictedGainPct + ucbZ * uncertaintyPct < 0 with >= minArmSamplesForSkip samples).
 *  - Deploy GEMM only if live probe advantage minus uncertainty clears the guard threshold.
 *  - Fused uses the proven M714 payback-aware controller with lean prebuilt artifact billing.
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
import type { M717GemmProbeGateResult } from "./m717-decision-core";
import type {
  M718BestFreeSkipPrior,
  M718PrebuiltArtifactManifest,
  M718Regime,
  M718SpecialistClass,
} from "./m718-experience-store";
import {
  loadAndVerifyM718PrebuiltArtifact,
  m718CandidateSpec,
  m718SpecialistClassFor,
  type M718LoadedPrebuiltArtifact,
} from "./m718-levers";
import { M718_GEMM_PROBE_GATE, M718_PRE_PROBE_SKIP } from "./m718-protocol";

export {
  exactWilcoxonHodgesLehmannCiV21,
  honestTotalCostBootstrapCi,
  measureM711InterleavedPairs,
  M714_SYMMETRIC_PROBE_OPTIONS as M718_SYMMETRIC_PROBE_OPTIONS,
  runM714SymmetricPairedSearchProbe as runM718SymmetricPairedSearchProbe,
  verifyM714ReusedCalibration as verifyM718ReusedCalibration,
};

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;

export interface M718PreProbeDecision {
  readonly shouldSkipPreProbe: boolean;
  readonly regime: M718Regime;
  readonly specialistClass: M718SpecialistClass;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeCoreMs: number;
  readonly gflops: number;
  readonly predictedGainPct: number;
  readonly uncertaintyPct: number;
  readonly ucbGainPct: number;
  readonly armSampleCount: number;
  readonly routingOverheadCoreMs: number;
  readonly reason: string;
}

export function evaluateM718ClearNoAdvantageSkipPrior(input: {
  readonly workload: MatrixWorkload;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeCoreMs: number;
  readonly priors: Record<M718Regime, M718BestFreeSkipPrior>;
  readonly preProbeRoutingCoreMs: number;
}): M718PreProbeDecision {
  const t0 = performance.now();
  const regime = m712RegimeFor(input.workload);
  const specialistClass = m718SpecialistClassFor(input.workload);
  const prior = input.priors[regime];
  const gflops = m711WorkloadFlops(input.workload) / 1e9;
  const expectedFreeCoreMs = Math.max(1.0, prior.freeInterceptMs + prior.freeSlopeMsPerGflop * gflops);
  const freeSpeedRatio = input.measuredBestFreeCoreMs / expectedFreeCoreMs;
  const rawPredictedGainPct = prior.gainInterceptPct + prior.gainSlopeOnFreeRatio * freeSpeedRatio;
  const armStats = prior.byBestFreeArm[input.bestFreeArm];
  const armSampleCount = armStats?.count ?? 0;
  const armBiasPct = armStats && armSampleCount >= 2 ? armStats.meanResidualGainPct : 0;
  const predictedGainPct = rawPredictedGainPct + armBiasPct;
  const uncertaintyPct =
    armStats && armSampleCount >= 3
      ? Math.max(prior.overallResidualStdPct * 0.5, armStats.stdResidualGainPct)
      : prior.overallResidualStdPct;
  const ucbGainPct = predictedGainPct + M718_PRE_PROBE_SKIP.ucbZ * uncertaintyPct;
  const isFused = specialistClass === "fused";

  // Skip pre-probe ONLY for GEMM when training clearly shows NO advantage (UCB < 0 with sufficient samples)
  const shouldSkipPreProbe =
    !isFused &&
    armSampleCount >= M718_PRE_PROBE_SKIP.minArmSamplesForSkip &&
    ucbGainPct < 0;

  const liveMs = Math.max(0.05, performance.now() - t0);
  const routingOverheadCoreMs = r3(Math.max(input.preProbeRoutingCoreMs, liveMs));
  const reason = isFused
    ? "Fused regime: always probe with lean prebuilt artifact"
    : shouldSkipPreProbe
      ? "Clear no-advantage pre-probe skip (" + regime + " vs " + input.bestFreeArm +
        "): pred=" + r2(predictedGainPct) + "%, UCB=" + r2(ucbGainPct) + "% < 0 (n=" + armSampleCount + ")"
      : "Cheap prebuilt probe (" + regime + " vs " + input.bestFreeArm +
        "): pred=" + r2(predictedGainPct) + "%, UCB=" + r2(ucbGainPct) + "% (n=" + armSampleCount + ")";

  return {
    shouldSkipPreProbe,
    regime,
    specialistClass,
    bestFreeArm: input.bestFreeArm,
    measuredBestFreeCoreMs: r3(input.measuredBestFreeCoreMs),
    gflops: r3(gflops),
    predictedGainPct: r2(predictedGainPct),
    uncertaintyPct: r2(uncertaintyPct),
    ucbGainPct: r2(ucbGainPct),
    armSampleCount,
    routingOverheadCoreMs,
    reason,
  };
}

export interface M718UnifiedDecisionResult {
  readonly action: "PRE_PROBE_SKIP" | M714UnifiedDecisionResult["action"];
  readonly preProbe: M718PreProbeDecision;
  readonly specialistClass: M718SpecialistClass;
  readonly artifact: M718LoadedPrebuiltArtifact | null;
  readonly billedAmortizedBuildMs: number;
  readonly billedLoadVerifyMs: number;
  readonly billedArtifactCoreMs: number;
  readonly fullUnamortizedBuildMs: number;
  readonly gemmProbeGate: M717GemmProbeGateResult;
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

function medianOf(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export async function runM718UnifiedDecision(input: {
  readonly workload: MatrixWorkload;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeCoreMs: number;
  readonly bestFreeCandidate: CandidateSpec;
  readonly prebuiltManifest: M718PrebuiltArtifactManifest;
  readonly priors: Record<M718Regime, M718BestFreeSkipPrior>;
  readonly preProbeRoutingCoreMs: number;
  readonly host?: M711HostProfile;
  readonly noiseFloorPct: number;
  readonly workDir: string;
  readonly searchSeeds: readonly number[];
  readonly confirmSeed: number;
  readonly contextLabel: string;
  readonly rootDir?: string;
}): Promise<M718UnifiedDecisionResult> {
  const specialistClass = m718SpecialistClassFor(input.workload);
  const manifestEntry = input.prebuiltManifest.byClass[specialistClass];

  const preProbe = evaluateM718ClearNoAdvantageSkipPrior({
    workload: input.workload,
    bestFreeArm: input.bestFreeArm,
    measuredBestFreeCoreMs: input.measuredBestFreeCoreMs,
    priors: input.priors,
    preProbeRoutingCoreMs: input.preProbeRoutingCoreMs,
  });

  if (preProbe.shouldSkipPreProbe) {
    const billed = r3(Math.min(M718_PRE_PROBE_SKIP.maxSkipOverheadCoreMs, preProbe.routingOverheadCoreMs));
    return {
      action: "PRE_PROBE_SKIP",
      preProbe,
      specialistClass,
      artifact: null,
      billedAmortizedBuildMs: 0,
      billedLoadVerifyMs: 0,
      billedArtifactCoreMs: 0,
      fullUnamortizedBuildMs: 0,
      gemmProbeGate: {
        applied: false,
        passed: false,
        probeMeanDiffMs: 0,
        probeStdErrMs: 0,
        advantageMinusUncertaintyMs: 0,
        guardPerJobMs: 0,
        effNoiseFloorPct: r2(Math.max(M718_GEMM_PROBE_GATE.minGuardPct, input.noiseFloorPct)),
        reason: "Skipped prior to probe (training clearly showed no advantage)",
      },
      paybackGate: null,
      confirmation: null,
      deployedCandidate: input.bestFreeCandidate,
      deployedCandidateId: input.bestFreeCandidate.candidateId,
      searchedCandidateId: manifestEntry.variantId,
      keptFallback: true,
      probeSearchSamplesMs: [billed],
      probeSearchMedianMs: billed,
      verificationCoreMs: 0,
      totalOneTimeCoreMs: billed,
      candidateOnlyMedianCoreMs: null,
    };
  }

  const artifact = loadAndVerifyM718PrebuiltArtifact({
    specialistClass,
    manifest: input.prebuiltManifest,
    host: input.host ?? readM711HostProfile(),
    rootDir: input.rootDir,
  });
  const candidate = m718CandidateSpec(artifact.variantId, artifact.binaryPath);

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

  const probeSearchSamplesMs = armRecs.map((r) => r.searchCostMs);
  const probeSearchMedianMs = r3(medianOf(probeSearchSamplesMs));
  const validPaired = armRecs.map((r) => r.pairedSearchSample).filter((s) => s.answerPassed && !s.excluded);
  const allBitExact = armRecs.length > 0 && armRecs.every((r) => r.pairedSearchSample.answerPassed);
  const liveFallbackProbeCoreMs = r3(medianOf(armRecs.map((r) => r.pairedSearchSample.baseCoreMs)));
  const candidateOnlyMedianCoreMs = r3(medianOf(armRecs.map((r) => r.pairedSearchSample.candCoreMs)));

  const effNoiseFloorPct = Math.max(M718_GEMM_PROBE_GATE.minGuardPct, input.noiseFloorPct);
  const diffs = validPaired.map((s) => s.baseCoreMs - s.candCoreMs);
  const meanDiff = diffs.length > 0 ? diffs.reduce((a, x) => a + x, 0) / diffs.length : 0;
  const variance =
    diffs.length > 1
      ? diffs.reduce((a, x) => a + (x - meanDiff) * (x - meanDiff), 0) / (diffs.length - 1)
      : Math.pow(Math.max(0.5, liveFallbackProbeCoreMs * (effNoiseFloorPct / 100)), 2);
  const se = Math.max(0.25, Math.sqrt(variance / Math.max(1, diffs.length)));
  const advantageMinusUncertaintyMs = meanDiff - M718_GEMM_PROBE_GATE.uncertaintyZ * se;
  const guardPerJobMs = (effNoiseFloorPct / 100) * liveFallbackProbeCoreMs;

  const isGemm = specialistClass === "small_gemm" || specialistClass === "medium_gemm";
  const gemmGatePassed = !isGemm || (allBitExact && validPaired.length >= 3 && advantageMinusUncertaintyMs >= guardPerJobMs);
  const gemmProbeGate: M717GemmProbeGateResult = {
    applied: isGemm,
    passed: gemmGatePassed,
    probeMeanDiffMs: r3(meanDiff),
    probeStdErrMs: r3(se),
    advantageMinusUncertaintyMs: r3(advantageMinusUncertaintyMs),
    guardPerJobMs: r3(guardPerJobMs),
    effNoiseFloorPct: r2(effNoiseFloorPct),
    reason: !isGemm
      ? "Fused path uses proven M714 payback controller"
      : !allBitExact
        ? "Gemm probe fallback (0ms compile/confirm): bit-exact check failed"
        : gemmGatePassed
          ? "Gemm probe cleared guard: adv-z*se=" +
            advantageMinusUncertaintyMs.toFixed(3) + "ms >= guard " + guardPerJobMs.toFixed(3) + "ms"
          : "Gemm probe fallback (0ms compile/confirm): adv-z*se=" +
            advantageMinusUncertaintyMs.toFixed(3) + "ms < guard " + guardPerJobMs.toFixed(3) + "ms",
  };

  if (isGemm && !gemmGatePassed) {
    return {
      action: "SKIP_TO_BEST_FREE",
      preProbe,
      specialistClass,
      artifact,
      billedAmortizedBuildMs: artifact.amortizedBuildMs,
      billedLoadVerifyMs: artifact.loadVerifyMs,
      billedArtifactCoreMs: artifact.billedArtifactCoreMs,
      fullUnamortizedBuildMs: artifact.fullBuildMs,
      gemmProbeGate,
      paybackGate: null,
      confirmation: null,
      deployedCandidate: input.bestFreeCandidate,
      deployedCandidateId: input.bestFreeCandidate.candidateId,
      searchedCandidateId: artifact.variantId,
      keptFallback: true,
      probeSearchSamplesMs,
      probeSearchMedianMs,
      verificationCoreMs: 0,
      totalOneTimeCoreMs: r2(probeSearchMedianMs + artifact.billedArtifactCoreMs),
      candidateOnlyMedianCoreMs,
    };
  }

  const m714Res = await runM714UnifiedDecision({
    workload: input.workload,
    armRecs,
    bestFreeCandidate: input.bestFreeCandidate,
    amortizedExperienceCoreMs: artifact.billedArtifactCoreMs,
    noiseFloorPct: input.noiseFloorPct,
    confirmWorkDir: path.join(input.workDir, "conf-M718"),
    confirmSeed: input.confirmSeed,
    contextLabel: input.contextLabel,
  });

  const vMs = m714Res.confirmation ? m714Res.confirmation.verificationCoreMs : 0;
  const totalOneTimeCoreMs = r2(m714Res.extracted.searchCostMedianCoreMs + artifact.billedArtifactCoreMs + vMs);

  return {
    action: m714Res.action,
    preProbe,
    specialistClass,
    artifact,
    billedAmortizedBuildMs: artifact.amortizedBuildMs,
    billedLoadVerifyMs: artifact.loadVerifyMs,
    billedArtifactCoreMs: artifact.billedArtifactCoreMs,
    fullUnamortizedBuildMs: artifact.fullBuildMs,
    gemmProbeGate,
    paybackGate: m714Res.paybackGate,
    confirmation: m714Res.confirmation,
    deployedCandidate: m714Res.deployedCandidate,
    deployedCandidateId: m714Res.deployedCandidateId,
    searchedCandidateId: artifact.variantId,
    keptFallback: m714Res.keptFallback,
    probeSearchSamplesMs,
    probeSearchMedianMs: r3(m714Res.extracted.searchCostMedianCoreMs),
    verificationCoreMs: r2(vMs),
    totalOneTimeCoreMs,
    candidateOnlyMedianCoreMs,
  };
}

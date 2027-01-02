/**
 * M720 Unified Decision Core (ONE CODE PATH for dev AND held-out, CPU_LIVE):
 *  - Ultra-lean prebuilt specialist binaries (small_gemm, medium_gemm, fused) with training-selected
 *    compiler profiles (OG_LEAN, O1_FAST, O1_LEAN, O2_LEAN).
 *  - PRIMARY BILLING = FULL-BUILD (each run charged its full unamortized artifact buildMs + live load/verify).
 *    Amortized billing (buildMs / 100 + live load/verify) is tracked in parallel.
 *  - GEMM fallback improvement: replaces M718's non-robust mean/SD probe gate (sensitive to single-sample
 *    jitter outliers and 0.25ms SE floor) with a robust Hodges-Lehmann + MAD-SE probe gate, validated by
 *    8-fold LOSO CV on training seeds 72000101..72000108.
 *  - Fused decision path UNCHANGED (uses proven M714 payback-aware controller).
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
  M720BestFreeSkipPrior,
  M720PrebuiltArtifactManifest,
  M720Regime,
  M720SpecialistClass,
} from "./m720-experience-store";
import {
  loadAndVerifyM720PrebuiltArtifact,
  m720CandidateSpec,
  m720SpecialistClassFor,
  type M720LoadedPrebuiltArtifact,
} from "./m720-levers";
import { M720_GEMM_PROBE_GATE, M720_PRE_PROBE_SKIP } from "./m720-protocol";

export {
  exactWilcoxonHodgesLehmannCiV21,
  honestTotalCostBootstrapCi,
  measureM711InterleavedPairs,
  M714_SYMMETRIC_PROBE_OPTIONS as M720_SYMMETRIC_PROBE_OPTIONS,
  runM714SymmetricPairedSearchProbe as runM720SymmetricPairedSearchProbe,
  verifyM714ReusedCalibration as verifyM720ReusedCalibration,
};

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;

function medianOf(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function hodgesLehmannPoint(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  const walsh: number[] = [];
  for (let i = 0; i < xs.length; i++) {
    for (let j = i; j < xs.length; j++) {
      walsh.push((xs[i]! + xs[j]!) / 2);
    }
  }
  return medianOf(walsh);
}

export function madStdErr(xs: readonly number[], minSeMs: number): number {
  if (xs.length <= 1) return Math.max(minSeMs, 0.5);
  const med = medianOf(xs);
  const absDevs = xs.map((x) => Math.abs(x - med));
  const mad = medianOf(absDevs);
  const robustSigma = 1.4826 * mad;
  return Math.max(minSeMs, robustSigma / Math.sqrt(xs.length));
}

export interface M720GemmProbeGateResult {
  readonly applied: boolean;
  readonly passed: boolean;
  readonly estimator: "HODGES_LEHMANN_MAD";
  readonly validPairs: number;
  readonly positivePairs: number;
  readonly probeHlDiffMs: number;
  readonly probeMedianDiffMs: number;
  readonly probeRobustSeMs: number;
  readonly advantageMinusUncertaintyMs: number;
  readonly guardPerJobMs: number;
  readonly effNoiseFloorPct: number;
  readonly reason: string;
}

export function evaluateM720GemmProbeGate(input: {
  readonly isGemm: boolean;
  readonly allBitExact: boolean;
  readonly diffs: readonly number[];
  readonly baseCoreMs: number;
  readonly noiseFloorPct: number;
}): M720GemmProbeGateResult {
  const effNoiseFloorPct = Math.max(M720_GEMM_PROBE_GATE.minGuardPct, input.noiseFloorPct);
  const guardPerJobMs = (effNoiseFloorPct / 100) * input.baseCoreMs;
  if (!input.isGemm) {
    return {
      applied: false,
      passed: true,
      estimator: "HODGES_LEHMANN_MAD",
      validPairs: input.diffs.length,
      positivePairs: input.diffs.filter((d) => d > 0).length,
      probeHlDiffMs: r3(hodgesLehmannPoint(input.diffs)),
      probeMedianDiffMs: r3(medianOf(input.diffs)),
      probeRobustSeMs: r3(madStdErr(input.diffs, M720_GEMM_PROBE_GATE.minRobustSeMs)),
      advantageMinusUncertaintyMs: 0,
      guardPerJobMs: r3(guardPerJobMs),
      effNoiseFloorPct: r2(effNoiseFloorPct),
      reason: "Fused path uses proven M714 payback controller unchanged",
    };
  }

  const validPairs = input.diffs.length;
  const positivePairs = input.diffs.filter((d) => d > 0).length;
  const probeHlDiffMs = hodgesLehmannPoint(input.diffs);
  const probeMedianDiffMs = medianOf(input.diffs);
  const probeRobustSeMs = madStdErr(input.diffs, M720_GEMM_PROBE_GATE.minRobustSeMs);
  const advantageMinusUncertaintyMs = probeHlDiffMs - M720_GEMM_PROBE_GATE.uncertaintyZ * probeRobustSeMs;
  const majorityOk = !M720_GEMM_PROBE_GATE.requireMajorityPositive || positivePairs >= Math.ceil(validPairs / 2);

  const passed =
    input.allBitExact &&
    validPairs >= M720_GEMM_PROBE_GATE.minValidPairs &&
    majorityOk &&
    probeMedianDiffMs > 0 &&
    advantageMinusUncertaintyMs >= guardPerJobMs;

  const reason = !input.allBitExact
    ? "Gemm probe fallback: bit-exact check failed"
    : validPairs < M720_GEMM_PROBE_GATE.minValidPairs
      ? "Gemm probe fallback: insufficient valid pairs (" + validPairs + ")"
      : !majorityOk
        ? "Gemm probe fallback: positive pairs " + positivePairs + "/" + validPairs + " < majority"
        : passed
          ? "Gemm HL+MAD probe cleared guard: hl=" + probeHlDiffMs.toFixed(3) +
            "ms - " + M720_GEMM_PROBE_GATE.uncertaintyZ + "*se(" + probeRobustSeMs.toFixed(3) +
            "ms)=" + advantageMinusUncertaintyMs.toFixed(3) + "ms >= guard " + guardPerJobMs.toFixed(3) +
            "ms (pos=" + positivePairs + "/" + validPairs + ")"
          : "Gemm HL+MAD probe fallback: hl-z*se=" + advantageMinusUncertaintyMs.toFixed(3) +
            "ms < guard " + guardPerJobMs.toFixed(3) + "ms (pos=" + positivePairs + "/" + validPairs + ")";

  return {
    applied: true,
    passed,
    estimator: "HODGES_LEHMANN_MAD",
    validPairs,
    positivePairs,
    probeHlDiffMs: r3(probeHlDiffMs),
    probeMedianDiffMs: r3(probeMedianDiffMs),
    probeRobustSeMs: r3(probeRobustSeMs),
    advantageMinusUncertaintyMs: r3(advantageMinusUncertaintyMs),
    guardPerJobMs: r3(guardPerJobMs),
    effNoiseFloorPct: r2(effNoiseFloorPct),
    reason,
  };
}

export interface M720PreProbeDecision {
  readonly shouldSkipPreProbe: boolean;
  readonly regime: M720Regime;
  readonly specialistClass: M720SpecialistClass;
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

export function evaluateM720ClearNoAdvantageSkipPrior(input: {
  readonly workload: MatrixWorkload;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeCoreMs: number;
  readonly priors: Record<M720Regime, M720BestFreeSkipPrior>;
  readonly preProbeRoutingCoreMs: number;
}): M720PreProbeDecision {
  const t0 = performance.now();
  const regime = m712RegimeFor(input.workload);
  const specialistClass = m720SpecialistClassFor(input.workload);
  const prior = input.priors[regime];
  const gflops = m711WorkloadFlops(input.workload) / 1e9;
  const expectedFreeCoreMs = Math.max(1.0, prior.freeInterceptMs + prior.freeSlopeMsPerGflop * gflops);
  const freeSpeedRatio = input.measuredBestFreeCoreMs / expectedFreeCoreMs;
  const rawPredictedGainPct = prior.gainInterceptPct + prior.gainSlopeOnFreeRatio * freeSpeedRatio;
  const armStats = prior.byBestFreeArm[input.bestFreeArm];
  const armSampleCount = armStats?.count ?? 0;

  let predictedGainPct = rawPredictedGainPct;
  let uncertaintyPct = prior.residualStdPct;
  if (armStats && armStats.count >= 2) {
    const wArm = Math.min(0.75, armStats.count / (armStats.count + 2));
    predictedGainPct = wArm * armStats.meanGainPct + (1 - wArm) * rawPredictedGainPct;
    uncertaintyPct = Math.max(armStats.stdGainPct, 0.5 * prior.residualStdPct);
  }
  const ucbGainPct = predictedGainPct + M720_PRE_PROBE_SKIP.ucbZ * uncertaintyPct;
  const isFused = specialistClass === "fused";
  const shouldSkipPreProbe =
    !isFused &&
    armSampleCount >= M720_PRE_PROBE_SKIP.minArmSamplesForSkip &&
    ucbGainPct < 0;

  const liveMs = Math.max(0.05, performance.now() - t0);
  const routingOverheadCoreMs = r3(Math.max(input.preProbeRoutingCoreMs, liveMs));
  const reason = isFused
    ? "Fused regime: always probe with lean prebuilt artifact (fused path unchanged)"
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

export interface M720UnifiedDecisionResult {
  readonly action: "PRE_PROBE_SKIP" | M714UnifiedDecisionResult["action"];
  readonly preProbe: M720PreProbeDecision;
  readonly specialistClass: M720SpecialistClass;
  readonly artifact: M720LoadedPrebuiltArtifact | null;
  readonly fullUnamortizedBuildMs: number;
  readonly billedAmortizedBuildMs: number;
  readonly billedLoadVerifyMs: number;
  readonly billedFullBuildArtifactCoreMs: number;
  readonly billedAmortizedArtifactCoreMs: number;
  readonly gemmProbeGate: M720GemmProbeGateResult;
  readonly paybackGate: M714PaybackDecision | null;
  readonly confirmation: M714CheapConfirmResult | null;
  readonly deployedCandidate: CandidateSpec;
  readonly deployedCandidateId: string;
  readonly searchedCandidateId: string;
  readonly keptFallback: boolean;
  readonly probeSearchSamplesMs: readonly number[];
  readonly probeSearchMedianMs: number;
  readonly verificationCoreMs: number;
  /** Primary M720 one-time cost: full unamortized build + load/verify + probe + confirm. */
  readonly totalFullBuildOneTimeCoreMs: number;
  /** Secondary amortized one-time cost: build/100 + load/verify + probe + confirm. */
  readonly totalAmortizedOneTimeCoreMs: number;
  readonly candidateOnlyMedianCoreMs: number | null;
}

export async function runM720UnifiedDecision(input: {
  readonly workload: MatrixWorkload;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeCoreMs: number;
  readonly bestFreeCandidate: CandidateSpec;
  readonly prebuiltManifest: M720PrebuiltArtifactManifest;
  readonly priors: Record<M720Regime, M720BestFreeSkipPrior>;
  readonly preProbeRoutingCoreMs: number;
  readonly host?: M711HostProfile;
  readonly noiseFloorPct: number;
  readonly workDir: string;
  readonly searchSeeds: readonly number[];
  readonly confirmSeed: number;
  readonly contextLabel: string;
  readonly rootDir?: string;
}): Promise<M720UnifiedDecisionResult> {
  const specialistClass = m720SpecialistClassFor(input.workload);
  const manifestEntry = input.prebuiltManifest.byClass[specialistClass];

  const preProbe = evaluateM720ClearNoAdvantageSkipPrior({
    workload: input.workload,
    bestFreeArm: input.bestFreeArm,
    measuredBestFreeCoreMs: input.measuredBestFreeCoreMs,
    priors: input.priors,
    preProbeRoutingCoreMs: input.preProbeRoutingCoreMs,
  });

  if (preProbe.shouldSkipPreProbe) {
    const billed = r3(Math.min(M720_PRE_PROBE_SKIP.maxSkipOverheadCoreMs, preProbe.routingOverheadCoreMs));
    return {
      action: "PRE_PROBE_SKIP",
      preProbe,
      specialistClass,
      artifact: null,
      fullUnamortizedBuildMs: 0,
      billedAmortizedBuildMs: 0,
      billedLoadVerifyMs: 0,
      billedFullBuildArtifactCoreMs: 0,
      billedAmortizedArtifactCoreMs: 0,
      gemmProbeGate: {
        applied: false,
        passed: false,
        estimator: "HODGES_LEHMANN_MAD",
        validPairs: 0,
        positivePairs: 0,
        probeHlDiffMs: 0,
        probeMedianDiffMs: 0,
        probeRobustSeMs: 0,
        advantageMinusUncertaintyMs: 0,
        guardPerJobMs: 0,
        effNoiseFloorPct: r2(Math.max(M720_GEMM_PROBE_GATE.minGuardPct, input.noiseFloorPct)),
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
      totalFullBuildOneTimeCoreMs: billed,
      totalAmortizedOneTimeCoreMs: billed,
      candidateOnlyMedianCoreMs: null,
    };
  }

  const artifact = loadAndVerifyM720PrebuiltArtifact({
    specialistClass,
    manifest: input.prebuiltManifest,
    host: input.host ?? readM711HostProfile(),
    rootDir: input.rootDir,
  });
  const candidate = m720CandidateSpec(artifact.variantId, artifact.binaryPath);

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
  const diffs = validPaired.map((s) => s.baseCoreMs - s.candCoreMs);

  const isGemm = specialistClass === "small_gemm" || specialistClass === "medium_gemm";
  const gemmProbeGate = evaluateM720GemmProbeGate({
    isGemm,
    allBitExact,
    diffs,
    baseCoreMs: liveFallbackProbeCoreMs,
    noiseFloorPct: input.noiseFloorPct,
  });

  if (isGemm) {
    if (!gemmProbeGate.passed) {
      return {
        action: "SKIP_TO_BEST_FREE",
        preProbe,
        specialistClass,
        artifact,
        fullUnamortizedBuildMs: artifact.fullBuildMs,
        billedAmortizedBuildMs: artifact.amortizedBuildMs,
        billedLoadVerifyMs: artifact.loadVerifyMs,
        billedFullBuildArtifactCoreMs: artifact.billedFullBuildArtifactCoreMs,
        billedAmortizedArtifactCoreMs: artifact.billedAmortizedArtifactCoreMs,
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
        totalFullBuildOneTimeCoreMs: r2(probeSearchMedianMs + artifact.billedFullBuildArtifactCoreMs),
        totalAmortizedOneTimeCoreMs: r2(probeSearchMedianMs + artifact.billedAmortizedArtifactCoreMs),
        candidateOnlyMedianCoreMs,
      };
    }

    // GEMM cleared the robust HL+MAD probe gate (bit-exact, majority positive, HL - z*MAD_SE >= guard).
    // Deploy directly with zero extra confirmation overhead (0ms confirm cost).
    return {
      action: "DIRECT_DEPLOY",
      preProbe,
      specialistClass,
      artifact,
      fullUnamortizedBuildMs: artifact.fullBuildMs,
      billedAmortizedBuildMs: artifact.amortizedBuildMs,
      billedLoadVerifyMs: artifact.loadVerifyMs,
      billedFullBuildArtifactCoreMs: artifact.billedFullBuildArtifactCoreMs,
      billedAmortizedArtifactCoreMs: artifact.billedAmortizedArtifactCoreMs,
      gemmProbeGate,
      paybackGate: null,
      confirmation: null,
      deployedCandidate: candidate,
      deployedCandidateId: candidate.candidateId,
      searchedCandidateId: artifact.variantId,
      keptFallback: false,
      probeSearchSamplesMs,
      probeSearchMedianMs,
      verificationCoreMs: 0,
      totalFullBuildOneTimeCoreMs: r2(probeSearchMedianMs + artifact.billedFullBuildArtifactCoreMs),
      totalAmortizedOneTimeCoreMs: r2(probeSearchMedianMs + artifact.billedAmortizedArtifactCoreMs),
      candidateOnlyMedianCoreMs,
    };
  }

  // Fused path UNCHANGED: exact M714/M718 payback-aware controller.
  const m714Res = await runM714UnifiedDecision({
    workload: input.workload,
    armRecs,
    bestFreeCandidate: input.bestFreeCandidate,
    amortizedExperienceCoreMs: artifact.billedAmortizedArtifactCoreMs,
    noiseFloorPct: input.noiseFloorPct,
    confirmWorkDir: path.join(input.workDir, "conf-M720"),
    confirmSeed: input.confirmSeed,
    contextLabel: input.contextLabel,
  });

  const vMs = m714Res.confirmation ? m714Res.confirmation.verificationCoreMs : 0;
  const searchMed = r3(m714Res.extracted.searchCostMedianCoreMs);
  return {
    action: m714Res.action,
    preProbe,
    specialistClass,
    artifact,
    fullUnamortizedBuildMs: artifact.fullBuildMs,
    billedAmortizedBuildMs: artifact.amortizedBuildMs,
    billedLoadVerifyMs: artifact.loadVerifyMs,
    billedFullBuildArtifactCoreMs: artifact.billedFullBuildArtifactCoreMs,
    billedAmortizedArtifactCoreMs: artifact.billedAmortizedArtifactCoreMs,
    gemmProbeGate,
    paybackGate: m714Res.paybackGate,
    confirmation: m714Res.confirmation,
    deployedCandidate: m714Res.deployedCandidate,
    deployedCandidateId: m714Res.deployedCandidateId,
    searchedCandidateId: artifact.variantId,
    keptFallback: m714Res.keptFallback,
    probeSearchSamplesMs,
    probeSearchMedianMs: searchMed,
    verificationCoreMs: r2(vMs),
    totalFullBuildOneTimeCoreMs: r2(searchMed + artifact.billedFullBuildArtifactCoreMs + vMs),
    totalAmortizedOneTimeCoreMs: r2(searchMed + artifact.billedAmortizedArtifactCoreMs + vMs),
    candidateOnlyMedianCoreMs,
  };
}

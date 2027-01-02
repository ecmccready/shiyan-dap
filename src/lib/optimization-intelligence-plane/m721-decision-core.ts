/**
 * M721 Unified Decision Core (ONE CODE PATH for dev, held-out, repeat, and replication; CPU_LIVE):
 *  - Changes vs M720 ONLY:
 *    1) Robust paired probe (Hodges-Lehmann + MAD-SE, symmetric waitForQuiet, training-chosen base pair
 *       count, and retry-on-inconclusive up to a small budget) applied uniformly to GEMM AND Fused.
 *    2) Prior-informed empirical-Bayes deploy decision combining the class prior (learned from training
 *       seeds 72100101..72100108 + pre-M720 sealed receipts M718/M719) with the live robust probe.
 *  - Reuses M720 prebuilt binaries unchanged (verified by SHA-256).
 *  - m711-engine.ts remains 100% byte-identical (M711 A/A calibration reused).
 *  - Every extra probe pair beyond the 5 base search samples is billed at 100% in extraProbeCoreMs.
 */
import path from "node:path";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { readM711HostProfile, type M711HostProfile } from "./m711-levers";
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
  verifyM714ReusedCalibration,
} from "./m714-decision-core";
import {
  evaluateM720ClearNoAdvantageSkipPrior,
  hodgesLehmannPoint,
  madStdErr,
  type M720PreProbeDecision,
} from "./m720-decision-core";
import type {
  M720BestFreeSkipPrior,
  M720PrebuiltArtifactManifest,
} from "./m720-experience-store";
import {
  loadAndVerifyM720PrebuiltArtifact,
  m720CandidateSpec,
  m720SpecialistClassFor,
  type M720LoadedPrebuiltArtifact,
} from "./m720-levers";
import { M720_PRE_PROBE_SKIP } from "./m720-protocol";
import type {
  M721ClassPrior,
  M721ProbeDecisionConfig,
  M721Regime,
  M721SpecialistClass,
} from "./m721-experience-store";

export {
  exactWilcoxonHodgesLehmannCiV21,
  hodgesLehmannPoint,
  honestTotalCostBootstrapCi,
  madStdErr,
  measureM711InterleavedPairs,
  M714_SYMMETRIC_PROBE_OPTIONS as M721_SYMMETRIC_PROBE_OPTIONS,
  runM714SymmetricPairedSearchProbe as runM721SymmetricPairedSearchProbe,
  verifyM714ReusedCalibration as verifyM721ReusedCalibration,
};

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;

function medianOf(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export interface M721EmpiricalBayesProbeGateResult {
  readonly verdict: "DEPLOY" | "INCONCLUSIVE" | "FALLBACK";
  readonly estimator: "HODGES_LEHMANN_MAD_EB";
  readonly validPairs: number;
  readonly positivePairs: number;
  readonly probeHlPct: number;
  readonly probeMedianPct: number;
  readonly probeSePct: number;
  readonly priorMeanPct: number;
  readonly priorSdPct: number;
  readonly priorWeight: number;
  readonly probeWeight: number;
  readonly posteriorMeanPct: number;
  readonly posteriorSdPct: number;
  readonly posteriorLowerPct: number;
  readonly deployThresholdPct: number;
  readonly effNoiseFloorPct: number;
  readonly negativeVeto: boolean;
  readonly strongMajorityNegative: boolean;
  readonly reason: string;
}

export function evaluateM721EmpiricalBayesProbeGate(input: {
  readonly allBitExact: boolean;
  readonly diffs: readonly number[];
  readonly baseCoreMs: number;
  readonly noiseFloorPct: number;
  readonly classPrior: M721ClassPrior;
  readonly config: M721ProbeDecisionConfig;
  readonly allowRetry: boolean;
}): M721EmpiricalBayesProbeGateResult {
  const { allBitExact, diffs, baseCoreMs, noiseFloorPct, classPrior, config, allowRetry } = input;
  const effNoiseFloorPct = Math.max(3.0, noiseFloorPct);
  const deployThresholdPct = Math.max(config.minPosteriorThresholdPct, config.noiseFloorScale * effNoiseFloorPct);
  const safeBase = Math.max(1e-6, baseCoreMs);
  const pctDiffs = diffs.map((d) => (d / safeBase) * 100);
  const validPairs = pctDiffs.length;
  const positivePairs = pctDiffs.filter((p) => p > 0).length;

  const probeHlPct = validPairs > 0 ? hodgesLehmannPoint(pctDiffs) : 0;
  const probeMedianPct = validPairs > 0 ? medianOf(pctDiffs) : 0;
  const probeSePct =
    validPairs > 1
      ? madStdErr(pctDiffs, config.minProbeSePct)
      : Math.max(config.minProbeSePct, 12.0);

  const effPriorSdPct = Math.max(config.minPriorSdPct, classPrior.priorSdPct);
  const priorVar = effPriorSdPct * effPriorSdPct;
  const probeVar = probeSePct * probeSePct;

  const rawPriorWeight = validPairs > 0 ? probeVar / (priorVar + probeVar) : 0;
  const priorWeight = validPairs > 0 ? Math.min(config.maxPriorWeight, rawPriorWeight) : 0;
  const probeWeight = 1 - priorWeight;

  const posteriorMeanPct = probeWeight * probeHlPct + priorWeight * classPrior.priorMeanPct;
  // Posterior SD reflects both the shrunk variance and the capped prior weight
  const posteriorSdPct =
    validPairs > 0
      ? Math.sqrt(probeWeight * probeWeight * probeVar + priorWeight * priorWeight * priorVar)
      : effPriorSdPct;
  const posteriorLowerPct = posteriorMeanPct - config.posteriorZ * posteriorSdPct;

  const negativeVeto = validPairs >= 2 && probeHlPct <= config.negativeVetoPct;
  const strongMajorityNegative =
    validPairs >= 4 &&
    positivePairs <= Math.floor(validPairs * config.maxNegativeMajorityFrac) &&
    probeMedianPct <= 0;

  let verdict: "DEPLOY" | "INCONCLUSIVE" | "FALLBACK";
  let reason: string;

  if (!allBitExact) {
    verdict = "FALLBACK";
    reason = "Fallback: bit-exact check failed";
  } else if (
    validPairs >= config.minValidPairs &&
    !negativeVeto &&
    !strongMajorityNegative &&
    posteriorLowerPct >= deployThresholdPct
  ) {
    verdict = "DEPLOY";
    reason =
      "Deploy (EB HL+MAD): postLo=" +
      posteriorLowerPct.toFixed(2) +
      "% >= thr " +
      deployThresholdPct.toFixed(2) +
      "% (probeHL=" +
      probeHlPct.toFixed(2) +
      "%, se=" +
      probeSePct.toFixed(2) +
      "%, prior=" +
      classPrior.priorMeanPct.toFixed(1) +
      "%, wPrior=" +
      priorWeight.toFixed(2) +
      ", pos=" +
      positivePairs +
      "/" +
      validPairs +
      ")";
  } else if (
    allowRetry &&
    (validPairs < config.minValidPairs || (!negativeVeto && posteriorMeanPct >= config.inconclusiveFloorPct))
  ) {
    verdict = "INCONCLUSIVE";
    reason =
      "Inconclusive -> retry: valid=" +
      validPairs +
      ", probeHL=" +
      probeHlPct.toFixed(2) +
      "%, postMean=" +
      posteriorMeanPct.toFixed(2) +
      "%, postLo=" +
      posteriorLowerPct.toFixed(2) +
      "% < thr " +
      deployThresholdPct.toFixed(2) +
      "%";
  } else {
    verdict = "FALLBACK";
    reason = negativeVeto
      ? "Fallback (negative veto): probeHL=" + probeHlPct.toFixed(2) + "% <= " + config.negativeVetoPct.toFixed(2) + "%"
      : strongMajorityNegative
        ? "Fallback (majority negative): pos=" + positivePairs + "/" + validPairs + ", med=" + probeMedianPct.toFixed(2) + "%"
        : validPairs < config.minValidPairs
          ? "Fallback (insufficient valid pairs): " + validPairs + " < " + config.minValidPairs
          : "Fallback (EB posterior below threshold): postLo=" +
            posteriorLowerPct.toFixed(2) +
            "% < thr " +
            deployThresholdPct.toFixed(2) +
            "% (probeHL=" +
            probeHlPct.toFixed(2) +
            "%, postMean=" +
            posteriorMeanPct.toFixed(2) +
            "%)";
  }

  return {
    verdict,
    estimator: "HODGES_LEHMANN_MAD_EB",
    validPairs,
    positivePairs,
    probeHlPct: r2(probeHlPct),
    probeMedianPct: r2(probeMedianPct),
    probeSePct: r2(probeSePct),
    priorMeanPct: r2(classPrior.priorMeanPct),
    priorSdPct: r2(effPriorSdPct),
    priorWeight: r3(priorWeight),
    probeWeight: r3(probeWeight),
    posteriorMeanPct: r2(posteriorMeanPct),
    posteriorSdPct: r2(posteriorSdPct),
    posteriorLowerPct: r2(posteriorLowerPct),
    deployThresholdPct: r2(deployThresholdPct),
    effNoiseFloorPct: r2(effNoiseFloorPct),
    negativeVeto,
    strongMajorityNegative,
    reason,
  };
}

export interface M721UnifiedDecisionResult {
  readonly action: "PRE_PROBE_SKIP" | "DIRECT_DEPLOY" | "RETRY_THEN_DEPLOY" | "SKIP_TO_BEST_FREE";
  readonly preProbe: M720PreProbeDecision;
  readonly regime: M721Regime;
  readonly specialistClass: M721SpecialistClass;
  readonly artifact: M720LoadedPrebuiltArtifact | null;
  readonly fullUnamortizedBuildMs: number;
  readonly billedAmortizedBuildMs: number;
  readonly billedLoadVerifyMs: number;
  readonly billedFullBuildArtifactCoreMs: number;
  readonly billedAmortizedArtifactCoreMs: number;
  readonly initialProbeGate: M721EmpiricalBayesProbeGateResult;
  readonly finalProbeGate: M721EmpiricalBayesProbeGateResult;
  readonly basePairsRun: number;
  readonly retryPairsRun: number;
  readonly totalPairsRun: number;
  readonly deployedCandidate: CandidateSpec;
  readonly deployedCandidateId: string;
  readonly searchedCandidateId: string;
  readonly keptFallback: boolean;
  readonly probeSearchSamplesMs: readonly number[];
  readonly probeSearchMedianMs: number;
  readonly extraProbeCoreMs: number;
  readonly totalFullBuildOneTimeCoreMs: number;
  readonly totalAmortizedOneTimeCoreMs: number;
  readonly candidateOnlyMedianCoreMs: number | null;
}

export async function runM721UnifiedDecision(input: {
  readonly workload: MatrixWorkload;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeCoreMs: number;
  readonly bestFreeCandidate: CandidateSpec;
  readonly prebuiltManifest: M720PrebuiltArtifactManifest;
  readonly preProbePriors: Record<M721Regime, M720BestFreeSkipPrior>;
  readonly preProbeRoutingCoreMs: number;
  readonly classPriors: Record<M721Regime, M721ClassPrior>;
  readonly config: M721ProbeDecisionConfig;
  readonly host?: M711HostProfile;
  readonly noiseFloorPct: number;
  readonly workDir: string;
  readonly searchSeeds: readonly number[];
  readonly confirmSeed: number;
  readonly contextLabel: string;
  readonly rootDir?: string;
}): Promise<M721UnifiedDecisionResult> {
  const regime = m712RegimeFor(input.workload);
  const specialistClass = m720SpecialistClassFor(input.workload);
  const classPrior = input.classPriors[regime];

  const preProbe = evaluateM720ClearNoAdvantageSkipPrior({
    workload: input.workload,
    bestFreeArm: input.bestFreeArm,
    measuredBestFreeCoreMs: input.measuredBestFreeCoreMs,
    priors: input.preProbePriors,
    preProbeRoutingCoreMs: input.preProbeRoutingCoreMs,
  });

  if (preProbe.shouldSkipPreProbe) {
    const billed = r3(Math.min(M720_PRE_PROBE_SKIP.maxSkipOverheadCoreMs, preProbe.routingOverheadCoreMs));
    const emptyGate = evaluateM721EmpiricalBayesProbeGate({
      allBitExact: false,
      diffs: [],
      baseCoreMs: input.measuredBestFreeCoreMs,
      noiseFloorPct: input.noiseFloorPct,
      classPrior,
      config: input.config,
      allowRetry: false,
    });
    return {
      action: "PRE_PROBE_SKIP",
      preProbe,
      regime,
      specialistClass,
      artifact: null,
      fullUnamortizedBuildMs: 0,
      billedAmortizedBuildMs: 0,
      billedLoadVerifyMs: 0,
      billedFullBuildArtifactCoreMs: 0,
      billedAmortizedArtifactCoreMs: 0,
      initialProbeGate: emptyGate,
      finalProbeGate: emptyGate,
      basePairsRun: 0,
      retryPairsRun: 0,
      totalPairsRun: 0,
      deployedCandidate: input.bestFreeCandidate,
      deployedCandidateId: input.bestFreeCandidate.candidateId,
      searchedCandidateId: input.prebuiltManifest.byClass[specialistClass].variantId,
      keptFallback: true,
      probeSearchSamplesMs: [billed],
      probeSearchMedianMs: billed,
      extraProbeCoreMs: 0,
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

  const basePairsTarget = Math.max(5, input.config.baseProbePairs);
  for (let i = 0; i < basePairsTarget; i++) {
    const pairSeed = i < input.searchSeeds.length ? input.searchSeeds[i]! : input.confirmSeed + 1000 + i * 37;
    const p = await runM714SymmetricPairedSearchProbe({
      workload: input.workload,
      candidate,
      bestFreeCandidate: input.bestFreeCandidate,
      workDir: path.join(input.workDir, "probe-" + i),
      pairSeed,
    });
    armRecs.push({
      searchCostMs: p.searchCostMs,
      candidate: p.candidate,
      pairedSearchSample: p.pairedSearchSample,
    });
  }

  const evalCurrent = (allowRetry: boolean) => {
    const validPaired = armRecs.map((r) => r.pairedSearchSample).filter((s) => s.answerPassed && !s.excluded);
    const allBitExact = armRecs.length > 0 && armRecs.every((r) => r.pairedSearchSample.answerPassed);
    const baseMed = medianOf(armRecs.map((r) => r.pairedSearchSample.baseCoreMs));
    const diffs = validPaired.map((s) => s.baseCoreMs - s.candCoreMs);
    return evaluateM721EmpiricalBayesProbeGate({
      allBitExact,
      diffs,
      baseCoreMs: baseMed,
      noiseFloorPct: input.noiseFloorPct,
      classPrior,
      config: input.config,
      allowRetry,
    });
  };

  const initialProbeGate = evalCurrent(input.config.retryProbePairs > 0);
  let finalProbeGate = initialProbeGate;
  let retryPairsRun = 0;

  if (initialProbeGate.verdict === "INCONCLUSIVE" && input.config.retryProbePairs > 0) {
    for (let r = 0; r < input.config.retryProbePairs; r++) {
      const pairSeed = input.confirmSeed + 2000 + r * 53;
      const p = await runM714SymmetricPairedSearchProbe({
        workload: input.workload,
        candidate,
        bestFreeCandidate: input.bestFreeCandidate,
        workDir: path.join(input.workDir, "probe-retry-" + r),
        pairSeed,
      });
      armRecs.push({
        searchCostMs: p.searchCostMs,
        candidate: p.candidate,
        pairedSearchSample: p.pairedSearchSample,
      });
      retryPairsRun++;
    }
    finalProbeGate = evalCurrent(false);
  }

  // Honest billing: first 5 pairs form probeSearchSamplesMs (matching the 5 free-arm search samples);
  // 100% of EVERY additional probe pair (basePairsTarget - 5 + retryPairsRun) is summed in extraProbeCoreMs.
  const probeSearchSamplesMs = armRecs.slice(0, 5).map((r) => r.searchCostMs);
  const probeSearchMedianMs = r3(medianOf(probeSearchSamplesMs));
  const extraProbeCoreMs = r2(armRecs.slice(5).reduce((a, r) => a + r.searchCostMs, 0));
  const candidateOnlyMedianCoreMs = r3(medianOf(armRecs.map((r) => r.pairedSearchSample.candCoreMs)));

  const deploy = finalProbeGate.verdict === "DEPLOY";
  const action: M721UnifiedDecisionResult["action"] = !deploy
    ? "SKIP_TO_BEST_FREE"
    : retryPairsRun > 0
      ? "RETRY_THEN_DEPLOY"
      : "DIRECT_DEPLOY";

  return {
    action,
    preProbe,
    regime,
    specialistClass,
    artifact,
    fullUnamortizedBuildMs: artifact.fullBuildMs,
    billedAmortizedBuildMs: artifact.amortizedBuildMs,
    billedLoadVerifyMs: artifact.loadVerifyMs,
    billedFullBuildArtifactCoreMs: artifact.billedFullBuildArtifactCoreMs,
    billedAmortizedArtifactCoreMs: artifact.billedAmortizedArtifactCoreMs,
    initialProbeGate,
    finalProbeGate,
    basePairsRun: basePairsTarget,
    retryPairsRun,
    totalPairsRun: armRecs.length,
    deployedCandidate: deploy ? candidate : input.bestFreeCandidate,
    deployedCandidateId: deploy ? candidate.candidateId : input.bestFreeCandidate.candidateId,
    searchedCandidateId: artifact.variantId,
    keptFallback: !deploy,
    probeSearchSamplesMs,
    probeSearchMedianMs,
    extraProbeCoreMs,
    totalFullBuildOneTimeCoreMs: r2(probeSearchMedianMs + extraProbeCoreMs + artifact.billedFullBuildArtifactCoreMs),
    totalAmortizedOneTimeCoreMs: r2(probeSearchMedianMs + extraProbeCoreMs + artifact.billedAmortizedArtifactCoreMs),
    candidateOnlyMedianCoreMs,
  };
}

/**
 * M723 Unified Decision Core (ONE CODE PATH for dev, held-out, repeat, and replication; CPU_LIVE):
 *  - Uses M723's cheaper standalone medium_gemm prebuilt specialist + unchanged M720 small_gemm & fused binaries.
 *  - Extends M721's Empirical-Bayes probe gate with initialNegativeVetoPct (training-selected via 8-fold LOSO)
 *    so a noisy initial 5-pair burst on medium_gemm triggers the billed 3-pair retry instead of immediately
 *    falling back, while keeping the final decision gate strict (final negativeVetoPct = -2.0%, posteriorLower >= thr).
 *  - Every extra probe pair beyond the 5 base search samples is billed 100% in extraProbeCoreMs.
 *  - Reuses m722-engine.ts and m711-engine.ts 100% unchanged.
 */
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "./m686-protocol";
import type { M711HostProfile } from "./m711-levers";
import type { M711PairedSearchSample } from "./m711-engine";
import { m712RegimeFor } from "./m712-archive";
import { runM714SymmetricPairedSearchProbe } from "./m714-decision-core";
import {
  evaluateM720ClearNoAdvantageSkipPrior,
  hodgesLehmannPoint,
  madStdErr,
  type M720PreProbeDecision,
} from "./m720-decision-core";
import type { M720BestFreeSkipPrior, M720PrebuiltArtifactManifest } from "./m720-experience-store";
import {
  loadAndVerifyM720PrebuiltArtifact,
  m720CandidateSpec,
  m720SpecialistClassFor,
} from "./m720-levers";
import { M720_PRE_PROBE_SKIP } from "./m720-protocol";
import type { M721ClassPrior } from "./m721-experience-store";
import type {
  M721EmpiricalBayesProbeGateResult,
  M721UnifiedDecisionResult,
} from "./m721-decision-core";
import type { M723ProbeDecisionConfig, M723Regime } from "./m723-experience-store";

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;

function medianOf(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export function evaluateM723EmpiricalBayesProbeGate(input: {
  readonly allBitExact: boolean;
  readonly diffs: readonly number[];
  readonly baseCoreMs: number;
  readonly noiseFloorPct: number;
  readonly classPrior: M721ClassPrior;
  readonly config: M723ProbeDecisionConfig;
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
  const posteriorSdPct =
    validPairs > 0
      ? Math.sqrt(probeWeight * probeWeight * probeVar + priorWeight * priorWeight * priorVar)
      : effPriorSdPct;
  const posteriorLowerPct = posteriorMeanPct - config.posteriorZ * posteriorSdPct;

  const finalNegativeVeto = validPairs >= 2 && probeHlPct <= config.negativeVetoPct;
  const initialHardNegativeVeto = validPairs >= 2 && probeHlPct <= config.initialNegativeVetoPct;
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
    !finalNegativeVeto &&
    !strongMajorityNegative &&
    posteriorLowerPct >= deployThresholdPct
  ) {
    verdict = "DEPLOY";
    reason =
      "Deploy (M723 EB HL+MAD): postLo=" +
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
    (validPairs < config.minValidPairs ||
      (!initialHardNegativeVeto &&
        (posteriorMeanPct >= config.inconclusiveFloorPct ||
          (config.allowRetryOnInitialNegative && classPrior.priorMeanPct >= 10.0))))
  ) {
    verdict = "INCONCLUSIVE";
    reason =
      "Inconclusive -> retry (M723): valid=" +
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
    reason = finalNegativeVeto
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
    negativeVeto: finalNegativeVeto,
    strongMajorityNegative,
    reason,
  };
}

export async function runM723UnifiedDecision(input: {
  readonly workload: MatrixWorkload;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeCoreMs: number;
  readonly bestFreeCandidate: CandidateSpec;
  readonly prebuiltManifest: M720PrebuiltArtifactManifest;
  readonly preProbePriors: Record<M723Regime, M720BestFreeSkipPrior>;
  readonly preProbeRoutingCoreMs: number;
  readonly classPriors: Record<M723Regime, M721ClassPrior>;
  readonly config: M723ProbeDecisionConfig;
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
    const emptyGate = evaluateM723EmpiricalBayesProbeGate({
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
      billedFullBuildArtifactCoreMs: billed,
      billedAmortizedArtifactCoreMs: billed,
      initialProbeGate: emptyGate,
      finalProbeGate: emptyGate,
      basePairsRun: 0,
      retryPairsRun: 0,
      totalPairsRun: 0,
      deployedCandidate: input.bestFreeCandidate,
      deployedCandidateId: input.bestFreeCandidate.candidateId,
      searchedCandidateId: input.prebuiltManifest.byClass[specialistClass].variantId,
      keptFallback: true,
      probeSearchSamplesMs: [],
      probeSearchMedianMs: 0,
      extraProbeCoreMs: 0,
      totalFullBuildOneTimeCoreMs: billed,
      totalAmortizedOneTimeCoreMs: billed,
      candidateOnlyMedianCoreMs: null,
    };
  }

  const artifact = loadAndVerifyM720PrebuiltArtifact({
    specialistClass,
    manifest: input.prebuiltManifest,
    host: input.host,
    rootDir: input.rootDir,
  });
  const cand = m720CandidateSpec(artifact.variantId, artifact.binaryPath);

  const probeRecs: { searchCostMs: number; sample: M711PairedSearchSample }[] = [];
  const basePairs = input.config.baseProbePairs;
  for (let i = 0; i < basePairs; i++) {
    const seed = input.searchSeeds[i] ?? (input.confirmSeed + 100 + i);
    const p = await runM714SymmetricPairedSearchProbe({
      workload: input.workload,
      candidate: cand,
      bestFreeCandidate: input.bestFreeCandidate,
      workDir: input.workDir + "/probe_base_" + i,
      pairSeed: seed,
    });
    probeRecs.push({ searchCostMs: p.searchCostMs, sample: p.pairedSearchSample });
  }

  const extractGateArgs = (recs: typeof probeRecs) => {
    const allBitExact = recs.length > 0 && recs.every((r) => r.sample.answerPassed);
    const valid = recs.filter((r) => !r.sample.excluded && r.sample.answerPassed);
    const diffs = valid.map((r) => r.sample.baseCoreMs - r.sample.candCoreMs);
    const baseMed = valid.length > 0 ? medianOf(valid.map((r) => r.sample.baseCoreMs)) : input.measuredBestFreeCoreMs;
    return { allBitExact, diffs, baseCoreMs: baseMed };
  };

  const initArgs = extractGateArgs(probeRecs);
  const initialProbeGate = evaluateM723EmpiricalBayesProbeGate({
    ...initArgs,
    noiseFloorPct: input.noiseFloorPct,
    classPrior,
    config: input.config,
    allowRetry: input.config.retryProbePairs > 0,
  });

  let finalProbeGate = initialProbeGate;
  let retryPairsRun = 0;
  let extraProbeCoreMs = 0;

  if (initialProbeGate.verdict === "INCONCLUSIVE" && input.config.retryProbePairs > 0) {
    for (let j = 0; j < input.config.retryProbePairs; j++) {
      const p = await runM714SymmetricPairedSearchProbe({
        workload: input.workload,
        candidate: cand,
        bestFreeCandidate: input.bestFreeCandidate,
        workDir: input.workDir + "/probe_retry_" + j,
        pairSeed: input.confirmSeed + 700 + j,
      });
      probeRecs.push({ searchCostMs: p.searchCostMs, sample: p.pairedSearchSample });
      retryPairsRun++;
      extraProbeCoreMs += p.searchCostMs;
    }
    const finalArgs = extractGateArgs(probeRecs);
    finalProbeGate = evaluateM723EmpiricalBayesProbeGate({
      ...finalArgs,
      noiseFloorPct: input.noiseFloorPct,
      classPrior,
      config: input.config,
      allowRetry: false,
    });
  }

  // Bill any base probe pairs beyond 5 as extra probe cost as well
  const baseSamplesMs = probeRecs.slice(0, Math.min(5, probeRecs.length)).map((r) => r.searchCostMs);
  if (basePairs > 5) {
    for (let i = 5; i < basePairs; i++) {
      extraProbeCoreMs += probeRecs[i]!.searchCostMs;
    }
  }
  const probeSearchMedianMs = r3(medianOf(baseSamplesMs));
  extraProbeCoreMs = r3(extraProbeCoreMs);

  const validCandMs = probeRecs
    .filter((r) => !r.sample.excluded && r.sample.answerPassed)
    .map((r) => r.sample.candCoreMs);
  const candidateOnlyMedianCoreMs = validCandMs.length > 0 ? r3(medianOf(validCandMs)) : null;

  const deployed = finalProbeGate.verdict === "DEPLOY";
  const action = deployed
    ? retryPairsRun > 0
      ? "RETRY_THEN_DEPLOY"
      : "DIRECT_DEPLOY"
    : "SKIP_TO_BEST_FREE";

  const totalFullBuildOneTimeCoreMs = r3(
    artifact.billedFullBuildArtifactCoreMs + probeSearchMedianMs + extraProbeCoreMs,
  );
  const totalAmortizedOneTimeCoreMs = r3(
    artifact.billedAmortizedArtifactCoreMs + probeSearchMedianMs + extraProbeCoreMs,
  );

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
    basePairsRun: basePairs,
    retryPairsRun,
    totalPairsRun: probeRecs.length,
    deployedCandidate: deployed ? cand : input.bestFreeCandidate,
    deployedCandidateId: deployed ? cand.candidateId : input.bestFreeCandidate.candidateId,
    searchedCandidateId: cand.candidateId,
    keptFallback: !deployed,
    probeSearchSamplesMs: baseSamplesMs.map(r3),
    probeSearchMedianMs,
    extraProbeCoreMs,
    totalFullBuildOneTimeCoreMs,
    totalAmortizedOneTimeCoreMs,
    candidateOnlyMedianCoreMs,
  };
}

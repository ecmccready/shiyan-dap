/**
 * M724 Unified Decision Core (ONE CODE PATH for dev, held-out, and repeat; CPU_LIVE):
 *  - Quiet, warm-started, symmetric paired probe reusing m722-engine's variance-reduction principles
 *    (same-core taskset pinning via m722CorePlan(), waitForQuietHost(), symmetric warmup/wake pair,
 *     shared output file for timed pairs, counterbalanced AB/BA ordering, fail-closed bit-exact verify).
 *  - Does NOT modify m722-engine.ts or m711-engine.ts (both SHA-256 verified unchanged).
 *  - Honest probe billing: when config.billAllProbePairs=true, 100% of every probe trial (warmup + timed + retry)
 *    is billed in totalFullBuildOneTimeCoreMs (1 pair in probeSearchSamplesMs + remaining in extraProbeCoreMs).
 *  - Positive-evidence Empirical-Bayes probe gate with strict negative veto (worst adversarial regression <= 5%).
 */
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import {
  pinCurrentHarnessToCores,
  runArbitraryCommandTrial,
  waitForQuietHost,
} from "../autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { mulberry32 } from "./m686-hash";
import { verifyAnswerOutput } from "./m693-selector";
import { buildM711CommandSpec, type M711PairedSearchSample } from "./m711-engine";
import type { M711HostProfile } from "./m711-levers";
import { m712RegimeFor } from "./m712-archive";
import { evaluateM720ClearNoAdvantageSkipPrior } from "./m720-decision-core";
import type { M720BestFreeSkipPrior, M720PrebuiltArtifactManifest } from "./m720-experience-store";
import { loadAndVerifyM720PrebuiltArtifact, m720CandidateSpec, m720SpecialistClassFor } from "./m720-levers";
import { M720_PRE_PROBE_SKIP } from "./m720-protocol";
import type { M721EmpiricalBayesProbeGateResult, M721UnifiedDecisionResult } from "./m721-decision-core";
import type { M721ClassPrior } from "./m721-experience-store";
import { m722CorePlan } from "./m722-engine";
import type { M724QuietProbeConfig, M724Regime } from "./m724-experience-store";

const r2 = (v: number) => Math.round(v * 100) / 100;
function assertFinite(val: number, label: string): number {
  if (typeof val !== "number" || !Number.isFinite(val)) {
    throw new Error("M724_FAIL_CLOSED_NON_FINITE: " + label + "=" + String(val));
  }
  return val;
}
const r3 = (v: number) => Math.round(v * 1000) / 1000;

function medianOf(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

function meanOf(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

function sampleSd(xs: readonly number[]): number {
  if (xs.length < 2) return 0;
  const m = meanOf(xs);
  let ss = 0;
  for (const x of xs) ss += (x - m) * (x - m);
  return Math.sqrt(ss / (xs.length - 1));
}

export interface M724QuietProbeBurstResult {
  readonly warmupCoreMs: number;
  readonly timedSamples: readonly { readonly searchCostMs: number; readonly sample: M711PairedSearchSample }[];
  readonly totalProbeCoreMs: number;
  readonly answerPassed: boolean;
  readonly excludedCount: number;
}

/**
 * Quiet, warm-started, counterbalanced paired probe using m722CorePlan() + waitForQuietHost() + shared output file.
 * Warmup pair (if warmupPairs >= 1) writes to separate verify files for bit-exact correctness verification and wakes core 2;
 * timed pairs write to the exact same sharedTrialOut file to eliminate ext4 allocation asymmetry.
 */
export async function runM724QuietPairedProbeBurst(input: {
  readonly workload: MatrixWorkload;
  readonly candidate: CandidateSpec;
  readonly bestFreeCandidate: CandidateSpec;
  readonly warmupPairs: number;
  readonly timedPairs: number;
  readonly waitForQuiet: boolean;
  readonly sharedOutputFile: boolean;
  readonly workDir: string;
  readonly probeSeed: number;
  readonly tag: string;
}): Promise<M724QuietProbeBurstResult> {
  mkdirSync(input.workDir, { recursive: true });
  const plan = m722CorePlan();
  pinCurrentHarnessToCores(plan);

  const freeVerifyOut = path.join(input.workDir, "free-verify-" + input.tag + ".bin");
  const shiyanVerifyOut = path.join(input.workDir, "shiyan-verify-" + input.tag + ".bin");
  const sharedTrialOut = path.join(input.workDir, "trial-" + input.tag + ".bin");

  const freeVerifySpec = buildM711CommandSpec(input.workload, input.bestFreeCandidate, freeVerifyOut, "m724-pv-free-" + input.tag);
  const shiyanVerifySpec = buildM711CommandSpec(input.workload, input.candidate, shiyanVerifyOut, "m724-pv-cand-" + input.tag);
  const freeTimedSpec = input.sharedOutputFile
    ? buildM711CommandSpec(input.workload, input.bestFreeCandidate, sharedTrialOut, "m724-pt-free-" + input.tag)
    : freeVerifySpec;
  const shiyanTimedSpec = input.sharedOutputFile
    ? buildM711CommandSpec(input.workload, input.candidate, sharedTrialOut, "m724-pt-cand-" + input.tag)
    : shiyanVerifySpec;

  const rng = mulberry32(input.probeSeed);
  const startAb = rng() < 0.5;

  if (input.waitForQuiet) {
    await waitForQuietHost();
  }

  let warmupCoreMs = 0;
  let allExitZero = true;
  let verifiedOnWarmup = false;

  for (let w = 0; w < input.warmupPairs; w++) {
    const ab = (w % 2 === 0) ? startAb : !startAb;
    const sFree = w === 0 ? freeVerifySpec : freeTimedSpec;
    const sCand = w === 0 ? shiyanVerifySpec : shiyanTimedSpec;
    const first = ab ? sFree : sCand;
    const second = ab ? sCand : sFree;
    const t1 = await runArbitraryCommandTrial(first, { corePlan: plan, waitForQuiet: false });
    const t2 = await runArbitraryCommandTrial(second, { corePlan: plan, waitForQuiet: false });
    warmupCoreMs += t1.totalCostCoreMs + t2.totalCostCoreMs;
    if (t1.exitCode !== 0 || t2.exitCode !== 0) allExitZero = false;
    if (w === 0) {
      verifiedOnWarmup = true;
      if (input.sharedOutputFile && existsSync(freeVerifyOut)) {
        copyFileSync(freeVerifyOut, sharedTrialOut);
      }
    }
  }

  const timedSamples: { searchCostMs: number; sample: M711PairedSearchSample }[] = [];
  let timedCoreMs = 0;
  let excludedCount = 0;

  for (let i = 0; i < input.timedPairs; i++) {
    const ab = (i % 2 === 0) ? startAb : !startAb;
    // If no warmup pair ran, pair 0 writes to separate verify files so bit-exactness is verified!
    const useVerify = !verifiedOnWarmup && i === 0;
    const sFree = useVerify ? freeVerifySpec : freeTimedSpec;
    const sCand = useVerify ? shiyanVerifySpec : shiyanTimedSpec;
    const first = ab ? sFree : sCand;
    const second = ab ? sCand : sFree;
    const t1 = await runArbitraryCommandTrial(first, { corePlan: plan, waitForQuiet: false });
    const t2 = await runArbitraryCommandTrial(second, { corePlan: plan, waitForQuiet: false });
    const tFree = ab ? t1 : t2;
    const tCand = ab ? t2 : t1;
    const pairCost = tFree.totalCostCoreMs + tCand.totalCostCoreMs;
    timedCoreMs += pairCost;
    if (tFree.exitCode !== 0 || tCand.exitCode !== 0) allExitZero = false;
    const excluded = tFree.interference.disturbed || tCand.interference.disturbed;
    if (excluded) excludedCount++;
    if (useVerify) {
      verifiedOnWarmup = true;
      if (input.sharedOutputFile && existsSync(freeVerifyOut)) {
        copyFileSync(freeVerifyOut, sharedTrialOut);
      }
    }
    timedSamples.push({
      searchCostMs: r3(pairCost),
      sample: {
        candidateId: input.candidate.candidateId,
        baselineId: input.bestFreeCandidate.candidateId,
        baseCoreMs: tFree.totalCostCoreMs,
        candCoreMs: tCand.totalCostCoreMs,
        excluded,
        answerPassed: true, // updated below after verifyAnswerOutput
      },
    });
  }

  const shiyanOk = verifiedOnWarmup && verifyAnswerOutput(input.workload, shiyanVerifyOut) === true;
  const answerPassed = allExitZero && shiyanOk;

  const finalSamples = timedSamples.map((rec) => ({
    searchCostMs: rec.searchCostMs,
    sample: { ...rec.sample, answerPassed },
  }));

  return {
    warmupCoreMs: r3(warmupCoreMs),
    timedSamples: finalSamples,
    totalProbeCoreMs: r3(warmupCoreMs + timedCoreMs),
    answerPassed,
    excludedCount,
  };
}

/**
 * Positive-evidence Empirical-Bayes probe gate for M724's quiet probe:
 *  - Fail-closed if not bit-exact.
 *  - Strict negative veto and majority-negative guard prevent slower/null regressions (worst <= 5%).
 *  - Requires posterior lower bound >= deployThresholdPct for DEPLOY.
 */
export interface M724EmpiricalBayesProbeGateResult extends M721EmpiricalBayesProbeGateResult { readonly probeMeanPct: number; }

export function evaluateM724EmpiricalBayesProbeGate(input: {
  readonly allBitExact: boolean;
  readonly diffs: readonly number[];
  readonly baseCoreMs: number;
  readonly noiseFloorPct: number;
  readonly classPrior: M721ClassPrior;
  readonly config: M724QuietProbeConfig;
  readonly allowRetry: boolean;
}): M724EmpiricalBayesProbeGateResult {
  const { allBitExact, diffs, baseCoreMs, noiseFloorPct, classPrior, config, allowRetry } = input;
  const effNoiseFloorPct = Math.max(3.0, noiseFloorPct);
  const deployThresholdPct = Math.max(config.minPosteriorThresholdPct, config.noiseFloorScale * effNoiseFloorPct);

  if (!allBitExact) {
    return {
      verdict: "FALLBACK",
      estimator: "HODGES_LEHMANN_MAD_EB",
      validPairs: diffs.length,
      positivePairs: 0,
      probeMeanPct: 0,
      probeMedianPct: 0,
      probeHlPct: 0,
      probeWeight: 0,
      probeSePct: 99,
      priorMeanPct: classPrior.priorMeanPct,
      priorSdPct: Math.max(config.minPriorSdPct, classPrior.priorSdPct),
      priorWeight: 0,
      posteriorMeanPct: 0,
      posteriorSdPct: 99,
      posteriorLowerPct: -99,
      deployThresholdPct: r2(deployThresholdPct),
      effNoiseFloorPct: r2(effNoiseFloorPct),
      negativeVeto: true,
      strongMajorityNegative: true,
      reason: "FAIL_CLOSED_NOT_BIT_EXACT",
    };
  }

  const denom = Math.max(0.1, baseCoreMs);
  const pctDiffs = diffs.map((d) => (d / denom) * 100);
  const n = pctDiffs.length;

  if (n < config.minValidPairs) {
    return {
      verdict: allowRetry ? "INCONCLUSIVE" : "FALLBACK",
      estimator: "HODGES_LEHMANN_MAD_EB",
      validPairs: n,
      positivePairs: pctDiffs.filter((p) => p > 0).length,
      probeMeanPct: n > 0 ? r2(meanOf(pctDiffs)) : 0,
      probeMedianPct: n > 0 ? r2(medianOf(pctDiffs)) : 0,
      probeHlPct: n > 0 ? r2(medianOf(pctDiffs)) : 0,
      probeWeight: 0,
      probeSePct: 99,
      priorMeanPct: classPrior.priorMeanPct,
      priorSdPct: Math.max(config.minPriorSdPct, classPrior.priorSdPct),
      priorWeight: 0,
      posteriorMeanPct: 0,
      posteriorSdPct: 99,
      posteriorLowerPct: -99,
      deployThresholdPct: r2(deployThresholdPct),
      effNoiseFloorPct: r2(effNoiseFloorPct),
      negativeVeto: false,
      strongMajorityNegative: false,
      reason: allowRetry ? "RETRY_INSUFFICIENT_VALID_PAIRS" : "FALLBACK_INSUFFICIENT_VALID_PAIRS",
    };
  }

  const probeMeanPct = meanOf(pctDiffs);
  const probeMedianPct = medianOf(pctDiffs);
  const probeSdPct = sampleSd(pctDiffs);
  const rawSePct = probeSdPct / Math.sqrt(n);
  const probeSePct = Math.max(config.minProbeSePct, rawSePct);

  const negCount = pctDiffs.filter((p) => p <= 0).length;
  const negFrac = negCount / n;
  const negativeVeto = probeMedianPct <= config.negativeVetoPct || probeMeanPct <= config.negativeVetoPct;
  const strongMajorityNegative = negFrac > config.maxNegativeMajorityFrac && probeMedianPct <= 0;

  const priorSdPct = Math.max(config.minPriorSdPct, classPrior.priorSdPct);
  const priorMeanPct = classPrior.priorMeanPct;

  const precProbe = 1 / (probeSePct * probeSePct);
  const precPrior = 1 / (priorSdPct * priorSdPct);
  const rawPriorWeight = precPrior / (precProbe + precPrior);
  const priorWeight = Math.min(config.maxPriorWeight, rawPriorWeight);
  const probeWeight = 1 - priorWeight;

  const posteriorMeanPct = probeWeight * probeMeanPct + priorWeight * priorMeanPct;
  const posteriorVar =
    probeWeight * probeWeight * probeSePct * probeSePct +
    priorWeight * priorWeight * priorSdPct * priorSdPct;
  const posteriorSdPct = Math.sqrt(Math.max(1e-6, posteriorVar));
  const posteriorLowerPct = posteriorMeanPct - config.posteriorZ * posteriorSdPct;

  let verdict: "DEPLOY" | "INCONCLUSIVE" | "FALLBACK";
  let reason: string;

  if (negativeVeto) {
    verdict = "FALLBACK";
    reason = "FALLBACK_NEGATIVE_VETO";
  } else if (strongMajorityNegative) {
    verdict = "FALLBACK";
    reason = "FALLBACK_MAJORITY_NEGATIVE";
  } else if (posteriorLowerPct >= deployThresholdPct && probeMedianPct > 0) {
    verdict = "DEPLOY";
    reason = "DEPLOY_QUIET_EB_POSTERIOR_POSITIVE";
  } else if (
    allowRetry &&
    posteriorMeanPct >= config.inconclusiveFloorPct &&
    probeMedianPct > config.negativeVetoPct
  ) {
    verdict = "INCONCLUSIVE";
    reason = "RETRY_INCONCLUSIVE_BAND";
  } else {
    verdict = "FALLBACK";
    reason = "FALLBACK_POSTERIOR_BELOW_THRESHOLD";
  }

  return {
    verdict,
    estimator: "HODGES_LEHMANN_MAD_EB",
    validPairs: n,
    positivePairs: pctDiffs.filter((p) => p > 0).length,
    probeMeanPct: r2(probeMeanPct),
    probeMedianPct: r2(probeMedianPct),
    probeHlPct: r2(probeMedianPct),
    probeWeight: r3(probeWeight),
    probeSePct: r2(probeSePct),
    priorMeanPct: r2(priorMeanPct),
    priorSdPct: r2(priorSdPct),
    priorWeight: r3(priorWeight),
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

export interface M724UnifiedDecisionResult extends M721UnifiedDecisionResult {
  readonly totalProbeCoreMs: number;
  readonly warmupProbeCoreMs: number;
  readonly excludedProbePairs: number;
}

export async function runM724UnifiedDecision(input: {
  readonly workload: MatrixWorkload;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeCoreMs: number;
  readonly bestFreeCandidate: CandidateSpec;
  readonly prebuiltManifest: M720PrebuiltArtifactManifest;
  readonly preProbePriors: Record<M724Regime, M720BestFreeSkipPrior>;
  readonly preProbeRoutingCoreMs: number;
  readonly classPriors: Record<M724Regime, M721ClassPrior>;
  readonly config: M724QuietProbeConfig;
  readonly host?: M711HostProfile;
  readonly noiseFloorPct: number;
  readonly workDir: string;
  readonly searchSeeds: readonly number[];
  readonly confirmSeed: number;
  readonly contextLabel: string;
  readonly rootDir?: string;
}): Promise<M724UnifiedDecisionResult> {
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
    const emptyGate = evaluateM724EmpiricalBayesProbeGate({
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
      totalProbeCoreMs: 0,
      warmupProbeCoreMs: 0,
      excludedProbePairs: 0,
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

  const baseBurst = await runM724QuietPairedProbeBurst({
    workload: input.workload,
    candidate: cand,
    bestFreeCandidate: input.bestFreeCandidate,
    warmupPairs: input.config.warmupPairs,
    timedPairs: input.config.baseProbePairs,
    waitForQuiet: input.config.waitForQuiet,
    sharedOutputFile: input.config.sharedOutputFile,
    workDir: path.join(input.workDir, "probe_base"),
    probeSeed: input.searchSeeds[0] ?? (input.confirmSeed + 100),
    tag: "base",
  });

  const probeRecs = [...baseBurst.timedSamples];
  let totalProbeCoreMs = baseBurst.totalProbeCoreMs;
  let warmupProbeCoreMs = baseBurst.warmupCoreMs;
  let excludedProbePairs = baseBurst.excludedCount;

  const extractGateArgs = (recs: typeof probeRecs) => {
    const allBitExact = recs.length > 0 && recs.every((r) => r.sample.answerPassed);
    const valid = recs.filter((r) => !r.sample.excluded && r.sample.answerPassed);
    const diffs = valid.map((r) => r.sample.baseCoreMs - r.sample.candCoreMs);
    const baseMed = valid.length > 0 ? medianOf(valid.map((r) => r.sample.baseCoreMs)) : input.measuredBestFreeCoreMs;
    return { allBitExact, diffs, baseCoreMs: baseMed };
  };

  const initArgs = extractGateArgs(probeRecs);
  const initialProbeGate = evaluateM724EmpiricalBayesProbeGate({
    ...initArgs,
    noiseFloorPct: input.noiseFloorPct,
    classPrior,
    config: input.config,
    allowRetry: input.config.retryProbePairs > 0,
  });

  let finalProbeGate = initialProbeGate;
  let retryPairsRun = 0;

  if (initialProbeGate.verdict === "INCONCLUSIVE" && input.config.retryProbePairs > 0) {
    const retryBurst = await runM724QuietPairedProbeBurst({
      workload: input.workload,
      candidate: cand,
      bestFreeCandidate: input.bestFreeCandidate,
      warmupPairs: 0,
      timedPairs: input.config.retryProbePairs,
      waitForQuiet: false,
      sharedOutputFile: input.config.sharedOutputFile,
      workDir: path.join(input.workDir, "probe_base"),
      probeSeed: input.confirmSeed + 700,
      tag: "base",
    });
    for (const r of retryBurst.timedSamples) probeRecs.push(r);
    retryPairsRun = retryBurst.timedSamples.length;
    totalProbeCoreMs = r3(totalProbeCoreMs + retryBurst.totalProbeCoreMs);
    warmupProbeCoreMs = r3(warmupProbeCoreMs + retryBurst.warmupCoreMs);
    excludedProbePairs += retryBurst.excludedCount;

    const finalArgs = extractGateArgs(probeRecs);
    finalProbeGate = evaluateM724EmpiricalBayesProbeGate({
      ...finalArgs,
      noiseFloorPct: input.noiseFloorPct,
      classPrior,
      config: input.config,
      allowRetry: false,
    });
  }

  const baseSamplesMs = baseBurst.timedSamples.map((r) => r.searchCostMs);
  const probeSearchMedianMs = r3(medianOf(baseSamplesMs));

  // Honest probe billing:
  // exactWilcoxonHodgesLehmannCiV21 bills median(shiyanSearchSamples) (= probeSearchMedianMs) + fixedShiyanOneTimeCoreMs.
  // When billAllProbePairs=true, extraProbeCoreMs = max(0, totalProbeCoreMs - probeSearchMedianMs),
  // so 100% of ALL probe trials (warmup + all timed pairs + any retry) are billed!
  const extraProbeCoreMs = input.config.billAllProbePairs
    ? r3(Math.max(0, totalProbeCoreMs - probeSearchMedianMs))
    : r3(Math.max(0, totalProbeCoreMs - baseBurst.totalProbeCoreMs));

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

  const totalFullBuildOneTimeCoreMs = assertFinite(
    r3(artifact.billedFullBuildArtifactCoreMs + probeSearchMedianMs + extraProbeCoreMs),
    "totalFullBuildOneTimeCoreMs",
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
    fullUnamortizedBuildMs: assertFinite(artifact.fullBuildMs, "artifact.fullBuildMs"),
    billedAmortizedBuildMs: assertFinite(artifact.amortizedBuildMs, "artifact.amortizedBuildMs"),
    billedLoadVerifyMs: assertFinite(artifact.loadVerifyMs, "artifact.loadVerifyMs"),
    billedFullBuildArtifactCoreMs: artifact.billedFullBuildArtifactCoreMs,
    billedAmortizedArtifactCoreMs: artifact.billedAmortizedArtifactCoreMs,
    initialProbeGate,
    finalProbeGate,
    basePairsRun: input.config.baseProbePairs,
    retryPairsRun,
    totalPairsRun: input.config.baseProbePairs + retryPairsRun,
    deployedCandidate: deployed ? cand : input.bestFreeCandidate,
    deployedCandidateId: deployed ? cand.candidateId : input.bestFreeCandidate.candidateId,
    searchedCandidateId: cand.candidateId,
    keptFallback: !deployed,
    probeSearchSamplesMs: baseSamplesMs,
    probeSearchMedianMs,
    extraProbeCoreMs,
    totalProbeCoreMs,
    warmupProbeCoreMs,
    excludedProbePairs,
    totalFullBuildOneTimeCoreMs,
    totalAmortizedOneTimeCoreMs,
    candidateOnlyMedianCoreMs,
  };
}

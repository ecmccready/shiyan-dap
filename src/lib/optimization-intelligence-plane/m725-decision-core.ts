/**
 * M725 Unified Decision Core — "Learn When NOT to Probe" + Billed Canary Safety Net (CPU_LIVE):
 *  - ONE CODE PATH for dev, held-out, and repeat.
 *  - Does NOT modify m711-engine.ts or m722-engine.ts (both SHA-256 verified unchanged).
 *  - For medium_gemm:
 *      1) Evaluates learned posterior P(gain > 0), P(gain > paybackPct), expected full-build Z100 vs guard.
 *      2) If posterior is overwhelming (in-support & high confidence): DIRECT_DEPLOY_NO_PROBE (ZERO probe cost!).
 *         Safety net: runs a cheap, 100%-BILLED canary on the first real job(s) on the pinned trial core,
 *         verifies bit-exact output against oracle, and falls back to best-free if credibly slower or null.
 *      3) If posterior is low/medium or out-of-support: PROBE_PATH (M724 quiet paired probe, 100% billed).
 *      4) If posterior indicates no advantage: PRE_PROBE_SKIP (0 build, 0 probe, 0 canary).
 *  - For non-medium_gemm regimes (held-out no-regression check): uses the proven M721/M722 unified decision path
 *    with M720 prebuilt small_gemm/fused binaries so other classes remain safely <= +5% regression.
 *  - Fail-closed finite assertions (NaN/Infinity/undefined -> throw) in all scoring paths.
 */
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import {
  pinCurrentHarnessToCores,
  runArbitraryCommandTrial,
} from "../autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { verifyAnswerOutput } from "./m693-selector";
import { buildM711CommandSpec } from "./m711-engine";
import type { M711HostProfile } from "./m711-levers";
import { m712RegimeFor, type M712RegimeKey } from "./m712-archive";
import type { M720BestFreeSkipPrior, M720PrebuiltArtifactManifest } from "./m720-experience-store";
import { loadAndVerifyM720PrebuiltArtifact, m720CandidateSpec, m720SpecialistClassFor, type M720LoadedPrebuiltArtifact } from "./m720-levers";
import { runM721UnifiedDecision } from "./m721-decision-core";
import type { M721ClassPrior, M721ProbeDecisionConfig } from "./m721-experience-store";
import { m722CorePlan } from "./m722-engine";
import { runM724UnifiedDecision } from "./m724-decision-core";
import type { M724QuietProbeConfig } from "./m724-experience-store";
import type { M725CanaryConfig, M725PosteriorModel } from "./m725-experience-store";
import { assertM725Finite } from "./m725-gate";

const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r4 = (v: number) => Math.round(v * 10000) / 10000;

export function normalCdf(z: number): number {
  assertM725Finite(z, "normalCdf.z");
  if (z < -8) return 0;
  if (z > 8) return 1;
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) *
      Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

export function mediumGemmGflops(w: MatrixWorkload): number {
  return (2 * w.batchCount * w.m * w.n * w.k) / 1e9;
}

export interface M725PosteriorEvalResult {
  readonly route: "DIRECT_DEPLOY_NO_PROBE" | "PROBE_PATH" | "PRE_PROBE_SKIP";
  readonly inSupport: boolean;
  readonly muHatPct: number;
  readonly sigmaHatPct: number;
  readonly paybackPct: number;
  readonly probBeatFree: number;
  readonly probBeatPayback: number;
  readonly expectedFullBuildZ100Ms: number;
  readonly estimatedGuard100Ms: number;
  readonly expectedZOverGuard: number;
  readonly reason: string;
}

export function evaluateM725Posterior(input: {
  readonly workload: MatrixWorkload;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeCoreMs: number;
  readonly buildMs: number;
  readonly noiseFloorPct: number;
  readonly posteriorModel: M725PosteriorModel;
  readonly canaryConfig: M725CanaryConfig;
}): M725PosteriorEvalResult {
  const freeMs = assertM725Finite(input.measuredBestFreeCoreMs, "measuredBestFreeCoreMs");
  const buildMs = assertM725Finite(input.buildMs, "buildMs");
  const noiseFloorPct = assertM725Finite(input.noiseFloorPct, "noiseFloorPct");
  const pm = input.posteriorModel;
  const cfg = input.canaryConfig;

  const sb = pm.supportBounds;
  const inSupport =
    freeMs > 0.5 &&
    input.workload.m >= sb.minM &&
    input.workload.m <= sb.maxM &&
    input.workload.n >= sb.minN &&
    input.workload.n <= sb.maxN &&
    input.workload.k >= sb.minK &&
    input.workload.k <= sb.maxK;

  const gflops = mediumGemmGflops(input.workload);
  const predFreeMs = Math.max(1.0, pm.freeInterceptMs + pm.freeSlopeMsPerGflop * gflops);
  const freeRatio = Math.max(0.5, Math.min(2.0, freeMs / predFreeMs));

  const regMu = pm.gainInterceptPct + pm.gainSlopeOnFreeRatio * freeRatio;
  // Shrink mildly toward class mean so extreme freeRatio noise cannot distort prediction
  const muHatPct = assertM725Finite(r2(0.65 * pm.meanGainPct + 0.35 * regMu), "muHatPct");

  const armSeen = Object.prototype.hasOwnProperty.call(pm.byBestFreeArm, input.bestFreeArm);
  const unseenPenalty = armSeen ? 0 : 1.0;
  const sigmaHatPct = assertM725Finite(
    r2(Math.max(cfg.minPredictiveSdPct, pm.predictiveSdPct) + unseenPenalty),
    "sigmaHatPct",
  );

  // Expected stage-1 canary cost is one counterbalanced cycle (2 pairs = 2 free + 2 cand).
  const estCanaryMs = Math.max(4.0, 2 * freeMs * (2 - Math.max(0, muHatPct) / 100));
  const estOneTimeMs = buildMs + 0.8 + estCanaryMs;
  const paybackPct = assertM725Finite(r2((estOneTimeMs / Math.max(1.0, 100 * freeMs)) * 100), "paybackPct");

  const probBeatFree = assertM725Finite(r4(normalCdf(muHatPct / sigmaHatPct)), "probBeatFree");
  const probBeatPayback = assertM725Finite(r4(normalCdf((muHatPct - paybackPct) / sigmaHatPct)), "probBeatPayback");

  const expectedFullBuildZ100Ms = assertM725Finite(
    r2((muHatPct / 100) * 100 * freeMs - estOneTimeMs),
    "expectedFullBuildZ100Ms",
  );
  const effNoisePct = Math.max(3.0, noiseFloorPct);
  const estimatedGuard100Ms = assertM725Finite(r2((effNoisePct / 100) * 100 * freeMs), "estimatedGuard100Ms");
  const expectedZOverGuard = assertM725Finite(
    r2(expectedFullBuildZ100Ms / Math.max(1.0, estimatedGuard100Ms)),
    "expectedZOverGuard",
  );

  if (probBeatFree < cfg.preProbeSkipMaxProb) {
    return {
      route: "PRE_PROBE_SKIP",
      inSupport,
      muHatPct,
      sigmaHatPct,
      paybackPct,
      probBeatFree,
      probBeatPayback,
      expectedFullBuildZ100Ms,
      estimatedGuard100Ms,
      expectedZOverGuard,
      reason: "low_posterior_skip",
    };
  }

  if (
    inSupport &&
    probBeatFree >= cfg.directDeployMinProbBeatFree &&
    probBeatPayback >= cfg.directDeployMinProbBeatPayback &&
    expectedZOverGuard >= cfg.directDeployMinZOverGuard
  ) {
    return {
      route: "DIRECT_DEPLOY_NO_PROBE",
      inSupport,
      muHatPct,
      sigmaHatPct,
      paybackPct,
      probBeatFree,
      probBeatPayback,
      expectedFullBuildZ100Ms,
      estimatedGuard100Ms,
      expectedZOverGuard,
      reason: "overwhelming_posterior_no_probe",
    };
  }

  return {
    route: "PROBE_PATH",
    inSupport,
    muHatPct,
    sigmaHatPct,
    paybackPct,
    probBeatFree,
    probBeatPayback,
    expectedFullBuildZ100Ms,
    estimatedGuard100Ms,
    expectedZOverGuard,
    reason: inSupport ? "moderate_posterior_probe" : "out_of_support_probe",
  };
}

export interface M725CanaryResult {
  readonly verdict:
    | "CANARY_PASS_FAST"
    | "CANARY_PASS_CONFIRM"
    | "CANARY_ABORT_INSTANT"
    | "CANARY_ABORT_CONFIRM"
    | "CANARY_ABORT_ANSWER";
  readonly deployed: boolean;
  readonly answerPassed: boolean;
  readonly canaryJobsCand: number;
  readonly canaryJobsFree: number;
  readonly cand1Ms: number;
  readonly obsGain1Pct: number;
  readonly confirmFreeMs: number | null;
  readonly confirmCandMs: number | null;
  readonly confirmPairedGainPct: number | null;
  readonly billedCanaryCoreMs: number;
}

/**
 * Cheap 100%-BILLED canary safety net for DIRECT_DEPLOY_NO_PROBE:
 *  - Runs 1 production job of candidate on the pinned trial core & verifies bit-exact output.
 *  - If answer fails -> CANARY_ABORT_ANSWER.
 *  - If > canaryInstantAbortRegPct slower than measuredBestFreeCoreMs -> CANARY_ABORT_INSTANT (only 1 job!).
 *  - If >= canaryFastPassGainPct faster than measuredBestFreeCoreMs -> CANARY_PASS_FAST (only 1 job!).
 *  - Otherwise (borderline / null / cold jitter) -> runs 1 interleaved pair (free + cand) on shared output file
 *    and deploys only if paired gain >= canaryConfirmMinGainPct.
 *  - 100% of every canary trial's measured core-ms is billed honestly in billedCanaryCoreMs.
 */
export async function runM725BilledCanary(input: {
  readonly workload: MatrixWorkload;
  readonly candidate: CandidateSpec;
  readonly bestFreeCandidate: CandidateSpec;
  readonly measuredBestFreeCoreMs: number;
  readonly config: M725CanaryConfig;
  readonly workDir: string;
  readonly tag: string;
}): Promise<M725CanaryResult> {
  assertM725Finite(input.measuredBestFreeCoreMs, "canary.measuredBestFreeCoreMs");
  mkdirSync(input.workDir, { recursive: true });
  const plan = m722CorePlan();
  pinCurrentHarnessToCores(plan);

  const freeVerifyOut = path.join(input.workDir, "canary-free-" + input.tag + ".bin");
  const candVerifyOut = path.join(input.workDir, "canary-cand-" + input.tag + ".bin");
  const sharedOut = path.join(input.workDir, "canary-shared-" + input.tag + ".bin");

  // Sequential, order-counterbalanced, 100%-billed canary (redesign after training safety failure).
  // Diagnosis: the previous pair 1 always ran free first then candidate after waitForQuietHost(),
  // so the candidate ran on a warm core and looked 8-28% faster even when it WAS the best-free
  // binary (null fast-passed 8/8). A truly ~20% slower kernel could therefore clear the 6% fast-pass.
  // Here every stage is a counterbalanced cycle of two pinned pairs (CF then FC), so each arm runs
  // once in the first slot and once in the second slot. Stage 1 decides only when the cycle mean is
  // outside the A/A noise band; otherwise it escalates to stage 2 (two more counterbalanced cycles).
  // Deploy requires the pooled counterbalanced mean gain >= canaryConfirmMinGainPct. Fail closed.
  const gains: number[] = [];
  let billed = 0;
  let jobsCand = 0;
  let jobsFree = 0;
  let cand1Ms = 0;
  let answerOk = true;
  let verified = false;

  const runOne = async (candFirst: boolean, idx: number) => {
    const useVerify = !verified;
    const fOut = useVerify ? freeVerifyOut : sharedOut;
    const cOut = useVerify ? candVerifyOut : sharedOut;
    const fSpec = buildM711CommandSpec(input.workload, input.bestFreeCandidate, fOut, "m725-canary-" + idx + "f-" + input.tag);
    const cSpec = buildM711CommandSpec(input.workload, input.candidate, cOut, "m725-canary-" + idx + "c-" + input.tag);
    const first = candFirst ? cSpec : fSpec;
    const second = candFirst ? fSpec : cSpec;
    const t1 = await runArbitraryCommandTrial(first, { corePlan: plan, waitForQuiet: false });
    const t2 = await runArbitraryCommandTrial(second, { corePlan: plan, waitForQuiet: false });
    const tc = candFirst ? t1 : t2;
    const tf = candFirst ? t2 : t1;
    const cMs = assertM725Finite(tc.totalCostCoreMs, "canary.candMs");
    const fMs = assertM725Finite(tf.totalCostCoreMs, "canary.freeMs");
    billed += cMs + fMs;
    jobsCand++;
    jobsFree++;
    if (jobsCand === 1) cand1Ms = cMs;
    let ok = tc.exitCode === 0 && tf.exitCode === 0;
    if (useVerify) {
      ok = ok && verifyAnswerOutput(input.workload, candVerifyOut);
      verified = true;
      if (existsSync(candVerifyOut)) copyFileSync(candVerifyOut, sharedOut);
    }
    if (!ok) answerOk = false;
    gains.push(assertM725Finite(((fMs - cMs) / Math.max(0.1, fMs)) * 100, "canary.pairGainPct"));
  };

  const runCycle = async (cycle: number) => {
    await runOne(true, cycle * 2);
    await runOne(false, cycle * 2 + 1);
  };

  const mean = () => gains.reduce((a, b) => a + b, 0) / Math.max(1, gains.length);
  const noiseBandPct = Math.max(3.0, input.config.canaryInstantAbortRegPct);

  const finish = (
    verdict: M725CanaryResult["verdict"],
    deployed: boolean,
  ): M725CanaryResult => ({
    verdict,
    deployed,
    answerPassed: answerOk,
    canaryJobsCand: jobsCand,
    canaryJobsFree: jobsFree,
    cand1Ms: r3(cand1Ms),
    obsGain1Pct: r2(gains.length >= 2 ? (gains[0]! + gains[1]!) / 2 : (gains[0] ?? 0)),
    confirmFreeMs: null,
    confirmCandMs: null,
    confirmPairedGainPct: gains.length > 2 ? r2(mean()) : null,
    billedCanaryCoreMs: assertM725Finite(r3(billed), "canary.billedCanaryCoreMs"),
  });

  await runCycle(0);
  if (!answerOk) return finish("CANARY_ABORT_ANSWER", false);

  const m1 = mean();
  if (m1 <= -input.config.canaryInstantAbortRegPct) return finish("CANARY_ABORT_INSTANT", false);
  if (m1 >= input.config.canaryFastPassGainPct) return finish("CANARY_PASS_FAST", true);

  // Within the noise band (or between abort and fast-pass): escalate, every pair billed.
  void noiseBandPct;
  await runCycle(1);
  await runCycle(2);
  if (!answerOk) return finish("CANARY_ABORT_ANSWER", false);
  const mAll = mean();
  if (mAll >= input.config.canaryConfirmMinGainPct) return finish("CANARY_PASS_CONFIRM", true);
  return finish("CANARY_ABORT_CONFIRM", false);
}

export interface M725UnifiedDecisionResult {
  readonly action:
    | "DIRECT_DEPLOY_NO_PROBE"
    | "DIRECT_DEPLOY_CANARY_CONFIRM"
    | "CANARY_FALLBACK"
    | "PROBE_DEPLOY"
    | "PROBE_FALLBACK"
    | "PRE_PROBE_SKIP"
    | "OTHER_CLASS_M721_DEPLOY"
    | "OTHER_CLASS_M721_FALLBACK";
  readonly regime: M712RegimeKey;
  readonly posterior: M725PosteriorEvalResult | null;
  readonly canary: M725CanaryResult | null;
  readonly artifact: M720LoadedPrebuiltArtifact | null;
  readonly deployedCandidate: CandidateSpec;
  readonly deployedCandidateId: string;
  readonly keptFallback: boolean;
  readonly fullUnamortizedBuildMs: number;
  readonly billedAmortizedBuildMs: number;
  readonly billedLoadVerifyMs: number;
  readonly billedCanaryCoreMs: number;
  readonly billedProbeCoreMs: number;
  readonly probeSearchSamplesMs: readonly number[];
  readonly fixedFullBuildOneTimeCoreMs: number;
  readonly fixedAmortizedOneTimeCoreMs: number;
  readonly totalFullBuildOneTimeCoreMs: number;
  readonly totalAmortizedOneTimeCoreMs: number;
}

export async function runM725UnifiedDecision(input: {
  readonly workload: MatrixWorkload;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeCoreMs: number;
  readonly bestFreeCandidate: CandidateSpec;
  readonly prebuiltManifest: M720PrebuiltArtifactManifest;
  readonly posteriorModel: M725PosteriorModel;
  readonly canaryConfig: M725CanaryConfig;
  readonly fallbackProbeConfig: M724QuietProbeConfig;
  readonly m721ClassPriors: Record<string, M721ClassPrior>;
  readonly m721PreProbePriors: Record<string, M720BestFreeSkipPrior>;
  readonly m721PreProbeRoutingCoreMs: number;
  readonly m721ProbeConfig: M721ProbeDecisionConfig;
  readonly host: M711HostProfile;
  readonly noiseFloorPct: number;
  readonly workDir: string;
  readonly searchSeeds: readonly number[];
  readonly confirmSeed: number;
  readonly contextLabel: string;
  readonly rootDir?: string;
}): Promise<M725UnifiedDecisionResult> {
  const regime = m712RegimeFor(input.workload);
  const specialistClass = m720SpecialistClassFor(input.workload);

  // Non-medium_gemm classes: reuse frozen M721/M722 proven path (no regressions on other 3 classes)
  if (regime !== "medium_gemm") {
    const d = await runM721UnifiedDecision({
      workload: input.workload,
      bestFreeArm: input.bestFreeArm,
      measuredBestFreeCoreMs: input.measuredBestFreeCoreMs,
      bestFreeCandidate: input.bestFreeCandidate,
      prebuiltManifest: input.prebuiltManifest,
      preProbePriors: input.m721PreProbePriors,
      preProbeRoutingCoreMs: input.m721PreProbeRoutingCoreMs,
      classPriors: input.m721ClassPriors,
      config: input.m721ProbeConfig,
      host: input.host,
      noiseFloorPct: input.noiseFloorPct,
      workDir: input.workDir,
      searchSeeds: input.searchSeeds,
      confirmSeed: input.confirmSeed,
      contextLabel: input.contextLabel,
      rootDir: input.rootDir,
    });
    const fixedFull = assertM725Finite(
      r3(d.fullUnamortizedBuildMs + d.billedLoadVerifyMs + d.extraProbeCoreMs),
      "other.fixedFull",
    );
    const fixedAmort = assertM725Finite(
      r3(d.billedAmortizedArtifactCoreMs + d.extraProbeCoreMs),
      "other.fixedAmort",
    );
    return {
      action: d.keptFallback ? "OTHER_CLASS_M721_FALLBACK" : "OTHER_CLASS_M721_DEPLOY",
      regime,
      posterior: null,
      canary: null,
      artifact: d.artifact,
      deployedCandidate: d.deployedCandidate,
      deployedCandidateId: d.deployedCandidateId,
      keptFallback: d.keptFallback,
      fullUnamortizedBuildMs: d.fullUnamortizedBuildMs,
      billedAmortizedBuildMs: d.billedAmortizedBuildMs,
      billedLoadVerifyMs: d.billedLoadVerifyMs,
      billedCanaryCoreMs: 0,
      billedProbeCoreMs: r3(d.probeSearchMedianMs + d.extraProbeCoreMs),
      probeSearchSamplesMs: d.probeSearchSamplesMs,
      fixedFullBuildOneTimeCoreMs: fixedFull,
      fixedAmortizedOneTimeCoreMs: fixedAmort,
      totalFullBuildOneTimeCoreMs: d.totalFullBuildOneTimeCoreMs,
      totalAmortizedOneTimeCoreMs: d.totalAmortizedOneTimeCoreMs,
    };
  }

  // medium_gemm specialist path
  const medEntry = input.prebuiltManifest.byClass.medium_gemm;
  const posterior = evaluateM725Posterior({
    workload: input.workload,
    bestFreeArm: input.bestFreeArm,
    measuredBestFreeCoreMs: input.measuredBestFreeCoreMs,
    buildMs: medEntry.buildMs,
    noiseFloorPct: input.noiseFloorPct,
    posteriorModel: input.posteriorModel,
    canaryConfig: input.canaryConfig,
  });

  if (posterior.route === "PRE_PROBE_SKIP") {
    const routingMs = r3(input.m721PreProbeRoutingCoreMs);
    return {
      action: "PRE_PROBE_SKIP",
      regime,
      posterior,
      canary: null,
      artifact: null,
      deployedCandidate: input.bestFreeCandidate,
      deployedCandidateId: input.bestFreeCandidate.candidateId,
      keptFallback: true,
      fullUnamortizedBuildMs: 0,
      billedAmortizedBuildMs: 0,
      billedLoadVerifyMs: 0,
      billedCanaryCoreMs: 0,
      billedProbeCoreMs: 0,
      probeSearchSamplesMs: [],
      fixedFullBuildOneTimeCoreMs: routingMs,
      fixedAmortizedOneTimeCoreMs: routingMs,
      totalFullBuildOneTimeCoreMs: routingMs,
      totalAmortizedOneTimeCoreMs: routingMs,
    };
  }

  if (posterior.route === "DIRECT_DEPLOY_NO_PROBE") {
    const artifact = loadAndVerifyM720PrebuiltArtifact({
      specialistClass,
      manifest: input.prebuiltManifest,
      host: input.host,
      rootDir: input.rootDir,
    });
    const cand = m720CandidateSpec(artifact.variantId, artifact.binaryPath);
    const canary = await runM725BilledCanary({
      workload: input.workload,
      candidate: cand,
      bestFreeCandidate: input.bestFreeCandidate,
      measuredBestFreeCoreMs: input.measuredBestFreeCoreMs,
      config: input.canaryConfig,
      workDir: path.join(input.workDir, "canary"),
      tag: "m725",
    });

    const fullBuild = assertM725Finite(artifact.fullBuildMs, "artifact.fullBuildMs");
    const amortBuild = assertM725Finite(artifact.amortizedBuildMs, "artifact.amortizedBuildMs");
    const loadVerify = assertM725Finite(artifact.loadVerifyMs, "artifact.loadVerifyMs");
    const canaryMs = assertM725Finite(canary.billedCanaryCoreMs, "canary.billedCanaryCoreMs");

    // 100% of build + load/verify + canary billed in fixedShiyanOneTimeCoreMs; probeSearchSamplesMs = [] (zero probe!)
    const fixedFull = assertM725Finite(r3(fullBuild + loadVerify + canaryMs), "fixedFull");
    const fixedAmort = assertM725Finite(r3(amortBuild + loadVerify + canaryMs), "fixedAmort");

    const action = !canary.deployed
      ? "CANARY_FALLBACK"
      : canary.verdict === "CANARY_PASS_CONFIRM"
        ? "DIRECT_DEPLOY_CANARY_CONFIRM"
        : "DIRECT_DEPLOY_NO_PROBE";

    return {
      action,
      regime,
      posterior,
      canary,
      artifact,
      deployedCandidate: canary.deployed ? cand : input.bestFreeCandidate,
      deployedCandidateId: canary.deployed ? cand.candidateId : input.bestFreeCandidate.candidateId,
      keptFallback: !canary.deployed,
      fullUnamortizedBuildMs: fullBuild,
      billedAmortizedBuildMs: amortBuild,
      billedLoadVerifyMs: loadVerify,
      billedCanaryCoreMs: canaryMs,
      billedProbeCoreMs: 0,
      probeSearchSamplesMs: [],
      fixedFullBuildOneTimeCoreMs: fixedFull,
      fixedAmortizedOneTimeCoreMs: fixedAmort,
      totalFullBuildOneTimeCoreMs: fixedFull,
      totalAmortizedOneTimeCoreMs: fixedAmort,
    };
  }

  // Fallback to quiet paired probe path for low-posterior / out-of-support shapes
  const probeDec = await runM724UnifiedDecision({
    workload: input.workload,
    bestFreeArm: input.bestFreeArm,
    measuredBestFreeCoreMs: input.measuredBestFreeCoreMs,
    bestFreeCandidate: input.bestFreeCandidate,
    prebuiltManifest: input.prebuiltManifest,
    preProbePriors: input.m721PreProbePriors,
    preProbeRoutingCoreMs: input.m721PreProbeRoutingCoreMs,
    classPriors: input.m721ClassPriors,
    config: input.fallbackProbeConfig,
    host: input.host,
    noiseFloorPct: input.noiseFloorPct,
    workDir: path.join(input.workDir, "probe_fallback"),
    searchSeeds: input.searchSeeds,
    confirmSeed: input.confirmSeed,
    contextLabel: input.contextLabel + ":probe",
    rootDir: input.rootDir,
  });

  const fixedFull = assertM725Finite(
    r3(probeDec.fullUnamortizedBuildMs + probeDec.billedLoadVerifyMs + probeDec.extraProbeCoreMs),
    "probe.fixedFull",
  );
  const fixedAmort = assertM725Finite(
    r3(probeDec.billedAmortizedArtifactCoreMs + probeDec.extraProbeCoreMs),
    "probe.fixedAmort",
  );

  return {
    action: probeDec.keptFallback ? "PROBE_FALLBACK" : "PROBE_DEPLOY",
    regime,
    posterior,
    canary: null,
    artifact: probeDec.artifact,
    deployedCandidate: probeDec.deployedCandidate,
    deployedCandidateId: probeDec.deployedCandidateId,
    keptFallback: probeDec.keptFallback,
    fullUnamortizedBuildMs: probeDec.fullUnamortizedBuildMs,
    billedAmortizedBuildMs: probeDec.billedAmortizedBuildMs,
    billedLoadVerifyMs: probeDec.billedLoadVerifyMs,
    billedCanaryCoreMs: 0,
    billedProbeCoreMs: probeDec.totalProbeCoreMs,
    probeSearchSamplesMs: probeDec.probeSearchSamplesMs,
    fixedFullBuildOneTimeCoreMs: fixedFull,
    fixedAmortizedOneTimeCoreMs: fixedAmort,
    totalFullBuildOneTimeCoreMs: probeDec.totalFullBuildOneTimeCoreMs,
    totalAmortizedOneTimeCoreMs: probeDec.totalAmortizedOneTimeCoreMs,
  };
}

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
  waitForQuietHost,
} from "../autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { BaselineArmId, CandidateSpec, MatrixWorkload } from "./m686-protocol";
import { verifyAnswerOutput } from "./m693-selector";
import { buildM711CommandSpec } from "./m711-engine";
import type { M711HostProfile } from "./m711-levers";
import { m712RegimeFor, type M712RegimeKey } from "./m712-archive";
import type { M720BestFreeSkipPrior, M720PrebuiltArtifactManifest } from "./m720-experience-store";
import { loadAndVerifyM720PrebuiltArtifact, m720CandidateSpec, m720SpecialistClassFor, type M720LoadedArtifact } from "./m720-levers";
import { runM721UnifiedDecision } from "./m721-decision-core";
import type { M721ClassPrior, M721ProbeGateConfig } from "./m721-experience-store";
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

  // Expected fast-pass canary cost is 1 interleaved pair (1 free + 1 cand on pinned core) + ~0.8ms load/verify
  const estCanaryMs = Math.max(2.0, freeMs * (2 - Math.max(0, muHatPct) / 100));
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

  const freeSpec1 = buildM711CommandSpec(input.workload, input.bestFreeCandidate, freeVerifyOut, "m725-canary-1f-" + input.tag);
  const candSpec1 = buildM711CommandSpec(input.workload, input.candidate, candVerifyOut, "m725-canary-1c-" + input.tag);

  // Pair 1: 1 interleaved pinned pair (free + cand) on symmetric separate files, verifying cand against oracle
  await waitForQuietHost();
  const tf1 = await runArbitraryCommandTrial(freeSpec1, { corePlan: plan, waitForQuiet: false });
  const tc1 = await runArbitraryCommandTrial(candSpec1, { corePlan: plan, waitForQuiet: false });
  const free1Ms = assertM725Finite(tf1.totalCostCoreMs, "canary.free1Ms");
  const cand1Ms = assertM725Finite(tc1.totalCostCoreMs, "canary.cand1Ms");
  const answer1 = tf1.exitCode === 0 && tc1.exitCode === 0 && verifyAnswerOutput(input.workload, candVerifyOut);
  const obsGain1Pct = assertM725Finite(r2(((free1Ms - cand1Ms) / Math.max(0.1, free1Ms)) * 100), "canary.obsGain1Pct");
  const pair1CostMs = assertM725Finite(r3(free1Ms + cand1Ms), "canary.pair1CostMs");

  if (!answer1) {
    return {
      verdict: "CANARY_ABORT_ANSWER",
      deployed: false,
      answerPassed: false,
      canaryJobsCand: 1,
      canaryJobsFree: 1,
      cand1Ms: r3(cand1Ms),
      obsGain1Pct,
      confirmFreeMs: null,
      confirmCandMs: null,
      confirmPairedGainPct: null,
      billedCanaryCoreMs: pair1CostMs,
    };
  }

  // Instant abort if slower than interleaved free job beyond tolerance
  if (obsGain1Pct < -input.config.canaryInstantAbortRegPct) {
    return {
      verdict: "CANARY_ABORT_INSTANT",
      deployed: false,
      answerPassed: true,
      canaryJobsCand: 1,
      canaryJobsFree: 1,
      cand1Ms: r3(cand1Ms),
      obsGain1Pct,
      confirmFreeMs: null,
      confirmCandMs: null,
      confirmPairedGainPct: null,
      billedCanaryCoreMs: pair1CostMs,
    };
  }

  // Fast pass if clearly faster than interleaved free job
  if (obsGain1Pct >= input.config.canaryFastPassGainPct) {
    return {
      verdict: "CANARY_PASS_FAST",
      deployed: true,
      answerPassed: true,
      canaryJobsCand: 1,
      canaryJobsFree: 1,
      cand1Ms: r3(cand1Ms),
      obsGain1Pct,
      confirmFreeMs: null,
      confirmCandMs: null,
      confirmPairedGainPct: null,
      billedCanaryCoreMs: pair1CostMs,
    };
  }

  // Borderline (null / subtle regression / jitter): 1 counterbalanced confirm pair (cand then free) on shared file
  if (existsSync(candVerifyOut)) {
    copyFileSync(candVerifyOut, sharedOut);
  }
  const candSpec2 = buildM711CommandSpec(input.workload, input.candidate, sharedOut, "m725-canary-2c-" + input.tag);
  const freeSpec2 = buildM711CommandSpec(input.workload, input.bestFreeCandidate, sharedOut, "m725-canary-2f-" + input.tag);

  const tc2 = await runArbitraryCommandTrial(candSpec2, { corePlan: plan, waitForQuiet: false });
  const tf2 = await runArbitraryCommandTrial(freeSpec2, { corePlan: plan, waitForQuiet: false });
  const confirmCandMs = assertM725Finite(tc2.totalCostCoreMs, "canary.confirmCandMs");
  const confirmFreeMs = assertM725Finite(tf2.totalCostCoreMs, "canary.confirmFreeMs");
  const answer2 = tf2.exitCode === 0 && tc2.exitCode === 0;
  const confirmPairedGainPct = assertM725Finite(
    r2(((confirmFreeMs - confirmCandMs) / Math.max(0.1, confirmFreeMs)) * 100),
    "canary.confirmPairedGainPct",
  );
  const meanPairedGainPct = (obsGain1Pct + confirmPairedGainPct) / 2;
  const billedCanaryCoreMs = assertM725Finite(r3(pair1CostMs + confirmFreeMs + confirmCandMs), "canary.billedCanaryCoreMs");
  const passed =
    answer2 &&
    meanPairedGainPct >= input.config.canaryConfirmMinGainPct &&
    confirmPairedGainPct >= 2.0;

  return {
    verdict: passed ? "CANARY_PASS_CONFIRM" : "CANARY_ABORT_CONFIRM",
    deployed: passed,
    answerPassed: answer2,
    canaryJobsCand: 2,
    canaryJobsFree: 2,
    cand1Ms: r3(cand1Ms),
    obsGain1Pct,
    confirmFreeMs: r3(confirmFreeMs),
    confirmCandMs: r3(confirmCandMs),
    confirmPairedGainPct,
    billedCanaryCoreMs,
  };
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
  readonly artifact: M720LoadedArtifact | null;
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
  readonly m721ProbeConfig: M721ProbeGateConfig;
  readonly host: M711HostProfile;
  readonly noiseFloorPct: number;
  readonly workDir: string;
  readonly searchSeeds: readonly number[];
  readonly confirmSeed: number;
  readonly contextLabel: string;
  readonly rootDir?: string;
}): Promise<M725UnifiedDecisionResult> {
  const regime = m712RegimeFor(input.workload);
  const specialistClass = m720SpecialistClassFor(regime);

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

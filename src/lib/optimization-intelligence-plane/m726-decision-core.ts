/**
 * M726 Unified Decision Core — "Learn When NOT to Probe" + Billed Multi-Job Sequential Monitor (CPU_LIVE):
 *  - ONE CODE PATH for dev, held-out, and repeat.
 *  - Does NOT modify m711-engine.ts or m722-engine.ts (both SHA-256 verified unchanged).
 *  - For medium_gemm:
 *      1) Evaluates learned posterior P(gain > 0), P(gain > paybackPct), expected full-build Z100 vs guard.
 *      2) If posterior is overwhelming (in-support & high confidence): DIRECT_DEPLOY_NO_PROBE (ZERO probe cost!).
 *         Safety net: runs a 100%-BILLED Multi-Job Sequential Monitor (interleaved, order-counterbalanced,
 *         pinned to trial core, maxK=4 pairs in 2 cycles [CF, FC] -> [CF, FC]) with Winsorized SPRT LLR,
 *         pair-level consistency, and bit-exact verification. Falls back immediately when evidence shows
 *         a slowdown or fails to clear the deployment bar.
 *      3) If posterior is low/medium or out-of-support: PROBE_PATH (M724 quiet paired probe, 100% billed).
 *      4) If posterior indicates no advantage: PRE_PROBE_SKIP (0 build, 0 probe, 0 monitor).
 *  - For non-medium_gemm regimes (held-out no-regression check): uses frozen M721/M722 unified decision path.
 *  - Fail-closed finite assertions (NaN/Infinity/undefined -> throw) in all scoring paths.
 */
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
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
import { mediumGemmGflops, normalCdf } from "./m725-decision-core";
import type { M726MonitorConfig, M726MonitorVerdict, M726PosteriorModel } from "./m726-experience-store";
import { assertM726Finite } from "./m726-gate";

const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r4 = (v: number) => Math.round(v * 10000) / 10000;

export function clipM726PairGain(rawGainPct: number, cfg: M726MonitorConfig): number {
  assertM726Finite(rawGainPct, "clipM726PairGain.rawGainPct");
  return Math.max(cfg.clipMinPct, Math.min(cfg.clipMaxPct, rawGainPct));
}

export function sprtLlrIncrement(clippedGainPct: number, cfg: M726MonitorConfig): number {
  assertM726Finite(clippedGainPct, "sprtLlrIncrement.clippedGainPct");
  const sigma2 = cfg.sprtSigmaPct * cfg.sprtSigmaPct;
  const midpoint = 0.5 * (cfg.sprtMu1Pct + cfg.sprtMu0Pct);
  return ((cfg.sprtMu1Pct - cfg.sprtMu0Pct) / sigma2) * (clippedGainPct - midpoint);
}

export function medianOf(vals: readonly number[]): number {
  const s = [...vals].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return 0;
  const mid = Math.floor(n / 2);
  return n % 2 === 1 ? s[mid]! : 0.5 * (s[mid - 1]! + s[mid]!);
}

export interface M726Cycle1Eval {
  readonly decision: "PASS" | "ABORT" | "ESCALATE";
  readonly clippedGains: readonly [number, number];
  readonly meanClippedPct: number;
  readonly minClippedPct: number;
  readonly maxClippedPct: number;
  readonly llr: number;
}

export function evaluateM726MonitorCycle1(
  rawPairGains: readonly [number, number],
  cfg: M726MonitorConfig,
): M726Cycle1Eval {
  const g0 = clipM726PairGain(rawPairGains[0], cfg);
  const g1 = clipM726PairGain(rawPairGains[1], cfg);
  const meanClippedPct = r2(0.5 * (g0 + g1));
  const minClippedPct = r2(Math.min(g0, g1));
  const maxClippedPct = r2(Math.max(g0, g1));
  const llr = r4(sprtLlrIncrement(g0, cfg) + sprtLlrIncrement(g1, cfg));

  if (llr <= cfg.cycle1AbortMaxLlr || maxClippedPct <= cfg.cycle1AbortMaxPairGainPct) {
    return { decision: "ABORT", clippedGains: [g0, g1], meanClippedPct, minClippedPct, maxClippedPct, llr };
  }
  if (llr >= cfg.cycle1PassMinLlr && minClippedPct >= cfg.cycle1PassMinPairGainPct) {
    return { decision: "PASS", clippedGains: [g0, g1], meanClippedPct, minClippedPct, maxClippedPct, llr };
  }
  return { decision: "ESCALATE", clippedGains: [g0, g1], meanClippedPct, minClippedPct, maxClippedPct, llr };
}

export interface M726Cycle2Eval {
  readonly decision: "PASS" | "ABORT";
  readonly clippedGains: readonly number[];
  readonly meanClippedPct: number;
  readonly medianClippedPct: number;
  readonly posPairsCount: number;
  readonly llr: number;
}

export function evaluateM726MonitorCycle2(
  rawPairGains: readonly number[],
  cfg: M726MonitorConfig,
): M726Cycle2Eval {
  const clipped = rawPairGains.map((g) => clipM726PairGain(g, cfg));
  const meanClippedPct = r2(clipped.reduce((a, b) => a + b, 0) / Math.max(1, clipped.length));
  const medianClippedPct = r2(medianOf(clipped));
  const posPairsCount = clipped.filter((g) => g >= cfg.cycle2PosPairThresholdPct).length;
  const llr = r4(clipped.reduce((a, g) => a + sprtLlrIncrement(g, cfg), 0));

  const pass =
    llr >= cfg.cycle2PassMinLlr &&
    medianClippedPct >= cfg.cycle2PassMinMedianPct &&
    posPairsCount >= cfg.cycle2PassMinPosPairs;

  return {
    decision: pass ? "PASS" : "ABORT",
    clippedGains: clipped,
    meanClippedPct,
    medianClippedPct,
    posPairsCount,
    llr,
  };
}

export interface M726PosteriorEvalResult {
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

export function evaluateM726Posterior(input: {
  readonly workload: MatrixWorkload;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeCoreMs: number;
  readonly buildMs: number;
  readonly noiseFloorPct: number;
  readonly posteriorModel: M726PosteriorModel;
  readonly monitorConfig: M726MonitorConfig;
}): M726PosteriorEvalResult {
  const freeMs = assertM726Finite(input.measuredBestFreeCoreMs, "measuredBestFreeCoreMs");
  const buildMs = assertM726Finite(input.buildMs, "buildMs");
  const noiseFloorPct = assertM726Finite(input.noiseFloorPct, "noiseFloorPct");
  const pm = input.posteriorModel;
  const cfg = input.monitorConfig;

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
  const muHatPct = assertM726Finite(r2(0.65 * pm.meanGainPct + 0.35 * regMu), "muHatPct");

  const armSeen = Object.prototype.hasOwnProperty.call(pm.byBestFreeArm, input.bestFreeArm);
  const unseenPenalty = armSeen ? 0 : 1.0;
  const sigmaHatPct = assertM726Finite(
    r2(Math.max(cfg.minPredictiveSdPct, pm.predictiveSdPct) + unseenPenalty),
    "sigmaHatPct",
  );

  // Expected Cycle-1 monitor cost is one counterbalanced cycle (2 pairs = 2 free + 2 cand).
  const estMonitorMs = Math.max(4.0, 2 * freeMs * (2 - Math.max(0, muHatPct) / 100));
  const estOneTimeMs = buildMs + 0.8 + estMonitorMs;
  const paybackPct = assertM726Finite(r2((estOneTimeMs / Math.max(1.0, 100 * freeMs)) * 100), "paybackPct");

  const probBeatFree = assertM726Finite(r4(normalCdf(muHatPct / sigmaHatPct)), "probBeatFree");
  const probBeatPayback = assertM726Finite(r4(normalCdf((muHatPct - paybackPct) / sigmaHatPct)), "probBeatPayback");

  const expectedFullBuildZ100Ms = assertM726Finite(
    r2((muHatPct / 100) * 100 * freeMs - estOneTimeMs),
    "expectedFullBuildZ100Ms",
  );
  const effNoisePct = Math.max(3.0, noiseFloorPct);
  const estimatedGuard100Ms = assertM726Finite(r2((effNoisePct / 100) * 100 * freeMs), "estimatedGuard100Ms");
  const expectedZOverGuard = assertM726Finite(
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

export interface M726MonitorResult {
  readonly verdict: M726MonitorVerdict;
  readonly deployed: boolean;
  readonly fallbackAtJob: number | null;
  readonly answerPassed: boolean;
  readonly monitorJobsCand: number;
  readonly monitorJobsFree: number;
  readonly pairGainsPct: readonly number[];
  readonly cycle1MeanClippedPct: number;
  readonly cycle1MinClippedPct: number;
  readonly cycle1Llr: number;
  readonly finalLlr: number;
  readonly finalMedianClippedPct: number;
  readonly billedMonitorCoreMs: number;
}

/**
 * Billed Multi-Job Sequential Monitor for DIRECT_DEPLOY_NO_PROBE:
 *  - Interleaved, order-counterbalanced, pinned to m722CorePlan() on a shared output file.
 *  - Cycle 1 = 2 pairs [CF, FC] (bit-exact verified on pair 0).
 *  - Cycle 2 (only if Cycle 1 escalates) = 2 more pairs [CF, FC] (maxK=4 pairs total).
 *  - 100% of every candidate and reference free trial's measured core-ms is billed honestly.
 */
export async function runM726BilledSequentialMonitor(input: {
  readonly workload: MatrixWorkload;
  readonly candidate: CandidateSpec;
  readonly bestFreeCandidate: CandidateSpec;
  readonly measuredBestFreeCoreMs: number;
  readonly config: M726MonitorConfig;
  readonly workDir: string;
  readonly tag: string;
}): Promise<M726MonitorResult> {
  assertM726Finite(input.measuredBestFreeCoreMs, "monitor.measuredBestFreeCoreMs");
  mkdirSync(input.workDir, { recursive: true });
  const plan = m722CorePlan();
  pinCurrentHarnessToCores(plan);

  const freeVerifyOut = path.join(input.workDir, "mon-free-" + input.tag + ".bin");
  const candVerifyOut = path.join(input.workDir, "mon-cand-" + input.tag + ".bin");
  const sharedOut = path.join(input.workDir, "mon-shared-" + input.tag + ".bin");
  // Pre-create output files so Pair 0 candidate does not pay ext4 inode creation cost.
  writeFileSync(freeVerifyOut, "");
  writeFileSync(candVerifyOut, "");
  writeFileSync(sharedOut, "");

  const rawGains: number[] = [];
  let billed = 0;
  let jobsCand = 0;
  let jobsFree = 0;
  let answerOk = true;
  let verified = false;

  const runPair = async (candFirst: boolean, idx: number): Promise<void> => {
    const useVerify = !verified;
    const fOut = useVerify ? freeVerifyOut : sharedOut;
    const cOut = useVerify ? candVerifyOut : sharedOut;
    const fSpec = buildM711CommandSpec(input.workload, input.bestFreeCandidate, fOut, "m726-mon-" + idx + "f-" + input.tag);
    const cSpec = buildM711CommandSpec(input.workload, input.candidate, cOut, "m726-mon-" + idx + "c-" + input.tag);
    const first = candFirst ? cSpec : fSpec;
    const second = candFirst ? fSpec : cSpec;
    const t1 = await runArbitraryCommandTrial(first, { corePlan: plan, waitForQuiet: false });
    const t2 = await runArbitraryCommandTrial(second, { corePlan: plan, waitForQuiet: false });
    const tc = candFirst ? t1 : t2;
    const tf = candFirst ? t2 : t1;
    const cMs = assertM726Finite(tc.totalCostCoreMs, "monitor.candMs");
    const fMs = assertM726Finite(tf.totalCostCoreMs, "monitor.freeMs");
    billed += cMs + fMs;
    jobsCand++;
    jobsFree++;
    let ok = tc.exitCode === 0 && tf.exitCode === 0;
    if (useVerify) {
      ok = ok && verifyAnswerOutput(input.workload, candVerifyOut);
      verified = true;
      if (existsSync(candVerifyOut)) copyFileSync(candVerifyOut, sharedOut);
    }
    if (!ok) answerOk = false;
    rawGains.push(assertM726Finite(r2(((fMs - cMs) / Math.max(0.1, fMs)) * 100), "monitor.pairGainPct"));
  };

  // Cycle 1: [CF, FC]
  await runPair(true, 0);
  if (!answerOk) {
    const g0 = clipM726PairGain(rawGains[0]!, input.config);
    const llr0 = r4(sprtLlrIncrement(g0, input.config));
    return {
      verdict: "MONITOR_ABORT_ANSWER",
      deployed: false,
      fallbackAtJob: jobsCand,
      answerPassed: false,
      monitorJobsCand: jobsCand,
      monitorJobsFree: jobsFree,
      pairGainsPct: rawGains,
      cycle1MeanClippedPct: r2(g0),
      cycle1MinClippedPct: r2(g0),
      cycle1Llr: llr0,
      finalLlr: llr0,
      finalMedianClippedPct: r2(g0),
      billedMonitorCoreMs: assertM726Finite(r3(billed), "monitor.billedMonitorCoreMs"),
    };
  }
  await runPair(false, 1);
  if (!answerOk) {
    const c1 = evaluateM726MonitorCycle1([rawGains[0]!, rawGains[1]!], input.config);
    return {
      verdict: "MONITOR_ABORT_ANSWER",
      deployed: false,
      fallbackAtJob: jobsCand,
      answerPassed: false,
      monitorJobsCand: jobsCand,
      monitorJobsFree: jobsFree,
      pairGainsPct: rawGains,
      cycle1MeanClippedPct: c1.meanClippedPct,
      cycle1MinClippedPct: c1.minClippedPct,
      cycle1Llr: c1.llr,
      finalLlr: c1.llr,
      finalMedianClippedPct: c1.meanClippedPct,
      billedMonitorCoreMs: assertM726Finite(r3(billed), "monitor.billedMonitorCoreMs"),
    };
  }

  const c1 = evaluateM726MonitorCycle1([rawGains[0]!, rawGains[1]!], input.config);
  if (c1.decision === "ABORT") {
    return {
      verdict: "MONITOR_ABORT_CYCLE1",
      deployed: false,
      fallbackAtJob: jobsCand,
      answerPassed: true,
      monitorJobsCand: jobsCand,
      monitorJobsFree: jobsFree,
      pairGainsPct: rawGains,
      cycle1MeanClippedPct: c1.meanClippedPct,
      cycle1MinClippedPct: c1.minClippedPct,
      cycle1Llr: c1.llr,
      finalLlr: c1.llr,
      finalMedianClippedPct: c1.meanClippedPct,
      billedMonitorCoreMs: assertM726Finite(r3(billed), "monitor.billedMonitorCoreMs"),
    };
  }
  if (c1.decision === "PASS") {
    return {
      verdict: "MONITOR_PASS_CYCLE1",
      deployed: true,
      fallbackAtJob: null,
      answerPassed: true,
      monitorJobsCand: jobsCand,
      monitorJobsFree: jobsFree,
      pairGainsPct: rawGains,
      cycle1MeanClippedPct: c1.meanClippedPct,
      cycle1MinClippedPct: c1.minClippedPct,
      cycle1Llr: c1.llr,
      finalLlr: c1.llr,
      finalMedianClippedPct: c1.meanClippedPct,
      billedMonitorCoreMs: assertM726Finite(r3(billed), "monitor.billedMonitorCoreMs"),
    };
  }

  // Escalate to Cycle 2: [CF, FC] (total maxPairs=4)
  await runPair(true, 2);
  await runPair(false, 3);
  const c2 = evaluateM726MonitorCycle2(rawGains, input.config);
  if (!answerOk) {
    return {
      verdict: "MONITOR_ABORT_ANSWER",
      deployed: false,
      fallbackAtJob: jobsCand,
      answerPassed: false,
      monitorJobsCand: jobsCand,
      monitorJobsFree: jobsFree,
      pairGainsPct: rawGains,
      cycle1MeanClippedPct: c1.meanClippedPct,
      cycle1MinClippedPct: c1.minClippedPct,
      cycle1Llr: c1.llr,
      finalLlr: c2.llr,
      finalMedianClippedPct: c2.medianClippedPct,
      billedMonitorCoreMs: assertM726Finite(r3(billed), "monitor.billedMonitorCoreMs"),
    };
  }

  const deployed = c2.decision === "PASS";
  return {
    verdict: deployed ? "MONITOR_PASS_CYCLE2" : "MONITOR_ABORT_CYCLE2",
    deployed,
    fallbackAtJob: deployed ? null : jobsCand,
    answerPassed: true,
    monitorJobsCand: jobsCand,
    monitorJobsFree: jobsFree,
    pairGainsPct: rawGains,
    cycle1MeanClippedPct: c1.meanClippedPct,
    cycle1MinClippedPct: c1.minClippedPct,
    cycle1Llr: c1.llr,
    finalLlr: c2.llr,
    finalMedianClippedPct: c2.medianClippedPct,
    billedMonitorCoreMs: assertM726Finite(r3(billed), "monitor.billedMonitorCoreMs"),
  };
}

export interface M726UnifiedDecisionResult {
  readonly action:
    | "DIRECT_DEPLOY_MONITOR_CYCLE1"
    | "DIRECT_DEPLOY_MONITOR_CYCLE2"
    | "MONITOR_FALLBACK"
    | "PROBE_DEPLOY"
    | "PROBE_FALLBACK"
    | "PRE_PROBE_SKIP"
    | "OTHER_CLASS_M721_DEPLOY"
    | "OTHER_CLASS_M721_FALLBACK";
  readonly regime: M712RegimeKey;
  readonly posterior: M726PosteriorEvalResult | null;
  readonly monitor: M726MonitorResult | null;
  readonly artifact: M720LoadedPrebuiltArtifact | null;
  readonly deployedCandidate: CandidateSpec;
  readonly deployedCandidateId: string;
  readonly keptFallback: boolean;
  readonly fullUnamortizedBuildMs: number;
  readonly billedAmortizedBuildMs: number;
  readonly billedLoadVerifyMs: number;
  readonly billedMonitorCoreMs: number;
  readonly billedProbeCoreMs: number;
  readonly probeSearchSamplesMs: readonly number[];
  readonly fixedFullBuildOneTimeCoreMs: number;
  readonly fixedAmortizedOneTimeCoreMs: number;
  readonly totalFullBuildOneTimeCoreMs: number;
  readonly totalAmortizedOneTimeCoreMs: number;
}

export async function runM726UnifiedDecision(input: {
  readonly workload: MatrixWorkload;
  readonly bestFreeArm: BaselineArmId;
  readonly measuredBestFreeCoreMs: number;
  readonly bestFreeCandidate: CandidateSpec;
  readonly prebuiltManifest: M720PrebuiltArtifactManifest;
  readonly posteriorModel: M726PosteriorModel;
  readonly monitorConfig: M726MonitorConfig;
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
}): Promise<M726UnifiedDecisionResult> {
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
    const fixedFull = assertM726Finite(
      r3(d.fullUnamortizedBuildMs + d.billedLoadVerifyMs + d.extraProbeCoreMs),
      "other.fixedFull",
    );
    const fixedAmort = assertM726Finite(
      r3(d.billedAmortizedArtifactCoreMs + d.extraProbeCoreMs),
      "other.fixedAmort",
    );
    return {
      action: d.keptFallback ? "OTHER_CLASS_M721_FALLBACK" : "OTHER_CLASS_M721_DEPLOY",
      regime,
      posterior: null,
      monitor: null,
      artifact: d.artifact,
      deployedCandidate: d.deployedCandidate,
      deployedCandidateId: d.deployedCandidateId,
      keptFallback: d.keptFallback,
      fullUnamortizedBuildMs: d.fullUnamortizedBuildMs,
      billedAmortizedBuildMs: d.billedAmortizedArtifactCoreMs - d.billedLoadVerifyMs,
      billedLoadVerifyMs: d.billedLoadVerifyMs,
      billedMonitorCoreMs: 0,
      billedProbeCoreMs: r3(d.probeSearchMedianMs + d.extraProbeCoreMs),
      probeSearchSamplesMs: d.probeSearchSamplesMs,
      fixedFullBuildOneTimeCoreMs: fixedFull,
      fixedAmortizedOneTimeCoreMs: fixedAmort,
      totalFullBuildOneTimeCoreMs: d.totalFullBuildOneTimeCoreMs,
      totalAmortizedOneTimeCoreMs: d.totalAmortizedOneTimeCoreMs,
    };
  }

  // medium_gemm: evaluate learned posterior BEFORE any probe
  const manifestArtifact = input.prebuiltManifest.byClass[specialistClass];
  const posterior = evaluateM726Posterior({
    workload: input.workload,
    bestFreeArm: input.bestFreeArm,
    measuredBestFreeCoreMs: input.measuredBestFreeCoreMs,
    buildMs: manifestArtifact.buildMs,
    noiseFloorPct: input.noiseFloorPct,
    posteriorModel: input.posteriorModel,
    monitorConfig: input.monitorConfig,
  });

  if (posterior.route === "PRE_PROBE_SKIP") {
    return {
      action: "PRE_PROBE_SKIP",
      regime,
      posterior,
      monitor: null,
      artifact: null,
      deployedCandidate: input.bestFreeCandidate,
      deployedCandidateId: input.bestFreeCandidate.candidateId,
      keptFallback: true,
      fullUnamortizedBuildMs: 0,
      billedAmortizedBuildMs: 0,
      billedLoadVerifyMs: 0,
      billedMonitorCoreMs: 0,
      billedProbeCoreMs: 0,
      probeSearchSamplesMs: [0],
      fixedFullBuildOneTimeCoreMs: 0,
      fixedAmortizedOneTimeCoreMs: 0,
      totalFullBuildOneTimeCoreMs: 0,
      totalAmortizedOneTimeCoreMs: 0,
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
    const monitor = await runM726BilledSequentialMonitor({
      workload: input.workload,
      candidate: cand,
      bestFreeCandidate: input.bestFreeCandidate,
      measuredBestFreeCoreMs: input.measuredBestFreeCoreMs,
      config: input.monitorConfig,
      workDir: path.join(input.workDir, "monitor"),
      tag: input.contextLabel.replace(/[^a-zA-Z0-9_-]/g, "_").slice(-32),
    });

    const fullBuild = assertM726Finite(artifact.fullBuildMs, "direct.buildMs");
    const amortBuild = assertM726Finite(artifact.amortizedBuildMs, "direct.amortBuildMs");
    const loadMs = assertM726Finite(artifact.loadVerifyMs, "direct.loadMs");
    const monMs = assertM726Finite(monitor.billedMonitorCoreMs, "direct.monMs");

    const fixedFull = assertM726Finite(r3(fullBuild + loadMs + monMs), "direct.fixedFull");
    const fixedAmort = assertM726Finite(r3(amortBuild + loadMs + monMs), "direct.fixedAmort");

    const action = !monitor.deployed
      ? "MONITOR_FALLBACK"
      : monitor.verdict === "MONITOR_PASS_CYCLE1"
        ? "DIRECT_DEPLOY_MONITOR_CYCLE1"
        : "DIRECT_DEPLOY_MONITOR_CYCLE2";

    return {
      action,
      regime,
      posterior,
      monitor,
      artifact,
      deployedCandidate: monitor.deployed ? cand : input.bestFreeCandidate,
      deployedCandidateId: monitor.deployed ? cand.candidateId : input.bestFreeCandidate.candidateId,
      keptFallback: !monitor.deployed,
      fullUnamortizedBuildMs: fullBuild,
      billedAmortizedBuildMs: amortBuild,
      billedLoadVerifyMs: loadMs,
      billedMonitorCoreMs: monMs,
      billedProbeCoreMs: 0,
      probeSearchSamplesMs: [0],
      fixedFullBuildOneTimeCoreMs: fixedFull,
      fixedAmortizedOneTimeCoreMs: fixedAmort,
      totalFullBuildOneTimeCoreMs: fixedFull,
      totalAmortizedOneTimeCoreMs: fixedAmort,
    };
  }

  // PROBE_PATH: low/medium posterior or out-of-support -> fall back to M724 quiet paired probe (100% billed)
  const d = await runM724UnifiedDecision({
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
    workDir: path.join(input.workDir, "fallback-probe"),
    searchSeeds: input.searchSeeds,
    confirmSeed: input.confirmSeed,
    contextLabel: input.contextLabel,
    rootDir: input.rootDir,
  });
  const fixedFull = assertM726Finite(
    r3(d.fullUnamortizedBuildMs + d.billedLoadVerifyMs + d.extraProbeCoreMs),
    "probe.fixedFull",
  );
  const fixedAmort = assertM726Finite(
    r3(d.billedAmortizedArtifactCoreMs + d.extraProbeCoreMs),
    "probe.fixedAmort",
  );
  return {
    action: d.keptFallback ? "PROBE_FALLBACK" : "PROBE_DEPLOY",
    regime,
    posterior,
    monitor: null,
    artifact: d.artifact,
    deployedCandidate: d.deployedCandidate,
    deployedCandidateId: d.deployedCandidateId,
    keptFallback: d.keptFallback,
    fullUnamortizedBuildMs: d.fullUnamortizedBuildMs,
    billedAmortizedBuildMs: d.billedAmortizedArtifactCoreMs - d.billedLoadVerifyMs,
    billedLoadVerifyMs: d.billedLoadVerifyMs,
    billedMonitorCoreMs: 0,
    billedProbeCoreMs: d.totalProbeCoreMs,
    probeSearchSamplesMs: d.probeSearchSamplesMs,
    fixedFullBuildOneTimeCoreMs: fixedFull,
    fixedAmortizedOneTimeCoreMs: fixedAmort,
    totalFullBuildOneTimeCoreMs: d.totalFullBuildOneTimeCoreMs,
    totalAmortizedOneTimeCoreMs: d.totalAmortizedOneTimeCoreMs,
  };
}

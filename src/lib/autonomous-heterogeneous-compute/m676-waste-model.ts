import { readFileSync } from "node:fs";
import path from "node:path";
import { sha256Canonical } from "./m645-five-term-cpu-instrumentation";
import {
  M676_MILESTONE,
  M676_PROTOCOL_SHA256,
  M676_THRESHOLDS,
  M676_VIRTUAL_SILICON_BOUNDARY,
  type M676Verdict,
} from "./m676-waste-model-protocol";

export interface M676PartATrial {
  readonly modelId: string;
  readonly armId: string;
  readonly repeatIndex: number;
  readonly warmup: boolean;
  readonly mmap: boolean;
  readonly cachePrompt: boolean;
  readonly freshProcessPerRepeat: boolean;
  readonly startupLoadMs: number;
  readonly postLoadMinflt: number;
  readonly postLoadMajflt: number;
  readonly wallMs: number;
  readonly promptMs: number;
  readonly generationMs: number;
  readonly httpQueueSyncMs: number;
  readonly cacheTokens: number;
  readonly promptTokens: number;
  readonly genTokens: number;
  readonly cpuUserMs: number;
  readonly cpuSysMs: number;
  readonly totalCpuMs: number;
  readonly minflt: number;
  readonly majflt: number;
  readonly voluntaryCtxtSwitches: number;
  readonly nonvoluntaryCtxtSwitches: number;
  readonly peakRssKb: number;
  readonly qualityPass: boolean;
  readonly load1Before: number;
  readonly load1After: number;
  readonly externalCpuPctBefore: number;
  readonly externalCpuPctAfter: number;
  readonly excluded: boolean;
  readonly exclusionReason: string | null;
}

export interface M676PartBTrial {
  readonly split: "fit" | "held_out";
  readonly configId: string;
  readonly modelId: string;
  readonly modelBytes: number;
  readonly task: string;
  readonly threads: number;
  readonly batch: number;
  readonly ubatch: number;
  readonly workers: number;
  readonly concurrency: number;
  readonly repeatIndex: number;
  readonly startupLoadMsMean: number;
  readonly startupLoadMsMax: number;
  readonly wallMs: number;
  readonly maxWorkerWallMs: number;
  readonly promptMs: number;
  readonly generationMs: number;
  readonly coordinationSyncMs: number;
  readonly promptTokens: number;
  readonly genTokens: number;
  readonly cacheTokens: number;
  readonly cpuUserMs: number;
  readonly cpuSysMs: number;
  readonly totalCpuMs: number;
  readonly allocatedCoreMs: number;
  readonly idleStarvedCoreMs: number;
  readonly idleCoreShare: number;
  readonly minflt: number;
  readonly majflt: number;
  readonly voluntaryCtxtSwitches: number;
  readonly nonvoluntaryCtxtSwitches: number;
  readonly peakRssKbTotal: number;
  readonly qualityPassAllWorkers: boolean;
  readonly load1Before: number;
  readonly load1After: number;
  readonly externalCpuPctBefore: number;
  readonly externalCpuPctAfter: number;
  readonly excluded: boolean;
  readonly exclusionReason: string | null;
}

export interface M676ConfigAggregate {
  readonly split: "fit" | "held_out";
  readonly configId: string;
  readonly modelId: string;
  readonly modelMB: number;
  readonly task: string;
  readonly threads: number;
  readonly batch: number;
  readonly workers: number;
  readonly cleanTrials: number;
  readonly totalTrials: number;
  readonly promptTokens: number;
  readonly genTokens: number;
  readonly startupLoadMs: number;
  readonly wallMs: number;
  readonly promptMs: number;
  readonly generationMs: number;
  readonly coordinationSyncMs: number;
  readonly totalCpuMs: number;
  readonly allocatedCoreMs: number;
  readonly idleStarvedCoreMs: number;
  readonly idleCoreShare: number;
  readonly peakRssKbTotal: number;
  readonly dominantPhase: "PROMPT" | "GENERATION" | "COORDINATION";
  readonly qualityPassAllClean: boolean;
}

export interface M676MultiscaleParams {
  readonly alphaSync: number;
  readonly betaContend: number;
  readonly gammaBw: number;
  readonly deltaGlobal: number;
  readonly betaMem: number;
  readonly cp0: number;
  readonly cpFlops: number;
  readonly cpMem: number;
  readonly cpBatch: number;
  readonly cg0: number;
  readonly cgMem: number;
  readonly cCoord0: number;
  readonly cCoordT: number;
  readonly cCoordW: number;
  readonly cLoad0: number;
  readonly cLoadMb: number;
  readonly cLoadW: number;
}

export interface M676PredictionRow {
  readonly configId: string;
  readonly modelId: string;
  readonly threads: number;
  readonly workers: number;
  readonly task: string;
  readonly measuredWallMs: number;
  readonly predictedWallMs: number;
  readonly wallAbsPctErr: number;
  readonly measuredPromptMs: number;
  readonly predictedPromptMs: number;
  readonly promptAbsPctErr: number;
  readonly measuredGenMs: number;
  readonly predictedGenMs: number;
  readonly genAbsPctErr: number;
  readonly measuredCoordMs: number;
  readonly predictedCoordMs: number;
  readonly measuredDominantPhase: "PROMPT" | "GENERATION" | "COORDINATION";
  readonly predictedDominantPhase: "PROMPT" | "GENERATION" | "COORDINATION";
  readonly dominantPhaseMatch: boolean;
}

export interface M676ModelEvaluation {
  readonly modelName: string;
  readonly wallMapePct: number;
  readonly promptMapePct: number;
  readonly genMapePct: number;
  readonly phaseMeanMapePct: number;
  readonly dominantPhaseAccuracy: number;
  readonly rows: ReadonlyArray<M676PredictionRow>;
}

export interface M676PartAArmSummary {
  readonly modelId: string;
  readonly armId: string;
  readonly startupLoadMs: number;
  readonly rep1WallMs: number;
  readonly rep23MeanWallMs: number;
  readonly rep1ToRep23Ratio: number;
  readonly rep1PromptMs: number;
  readonly rep23MeanPromptMs: number;
  readonly rep1CacheTokens: number;
  readonly rep23CacheTokens: number;
  readonly rep1Minflt: number;
  readonly rep23MeanMinflt: number;
  readonly totalMajflt: number;
}

export interface M676Range {
  readonly low: number;
  readonly mid: number;
  readonly high: number;
}

export interface M676BlackwellScenario {
  readonly scenarioId: string;
  readonly regime: "SINGLE_USER_INTERACTIVE" | "BATCHED_AGGREGATED_IFB" | "DISAGGREGATED_PREFILL_DECODE";
  readonly modelClass: string;
  readonly precision: "FP8" | "FP4";
  readonly gpuCount: number;
  readonly batchSize: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly substrate: "SIMULATION_ONLY";
  readonly evidenceOnly: true;
  readonly canOverrideCpuGate: false;
  readonly liveHardwareMeasured: false;
  readonly ttftMs: M676Range;
  readonly tpotMs: M676Range;
  readonly totalRequestWallMs: M676Range;
  readonly throughputTokPerSecPerGpu: M676Range;
  readonly wasteSharePct: {
    readonly starvedComputeDecode: M676Range;
    readonly hbmMemoryWait: M676Range;
    readonly prefillDecodeInterferenceOrBubble: M676Range;
    readonly nvlinkCollectiveOrKvTransfer: M676Range;
    readonly kernelLaunchAndHostOverhead: M676Range;
  };
  readonly dominantWaste: string;
  readonly recoveryMechanism: string;
}

export interface M676FalsifiablePrediction {
  readonly predictionId: string;
  readonly targetRegime: string;
  readonly metric: string;
  readonly predictedRange: string;
  readonly falsificationCondition: string;
  readonly m678TestDesign: string;
}

export interface M676Receipt {
  readonly receiptKind: "M676_MULTISCALE_WASTE_MODEL_RECEIPT";
  readonly milestone: "M676";
  readonly protocolFreezeCommit: string;
  readonly protocolSha256: string;
  readonly substrate: "CPU_LIVE";
  readonly blackwellSubstrate: "SIMULATION_ONLY";
  readonly gpuTpuStatus: "NOT_AVAILABLE";
  readonly customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN";
  readonly virtualSiliconBoundary: typeof M676_VIRTUAL_SILICON_BOUNDARY;
  readonly honestyFooter: string;
  readonly host: Record<string, unknown>;
  readonly elapsedMeasurementSec: number;
  readonly disclosures: {
    readonly hardwareCounters: string;
    readonly globalScale: string;
    readonly pilotExcluded: string;
    readonly firstRunCrashFix: string;
    readonly noiseRuleGap: string;
    readonly m670PromptCacheLimitation: string;
    readonly changesAfterFreeze: string;
  };
  readonly partAFirstRepeatFindings: {
    readonly conclusion: string;
    readonly armSummaries: ReadonlyArray<M676PartAArmSummary>;
    readonly rawTrials: ReadonlyArray<M676PartATrial>;
  };
  readonly excludedTrials: ReadonlyArray<{
    readonly part: "A" | "B";
    readonly split: string;
    readonly configOrArmId: string;
    readonly repeatIndex: number;
    readonly reason: string;
    readonly load1After: number;
    readonly externalCpuPctAfter: number;
  }>;
  readonly cpuLiveScaleBreakdown: {
    readonly cellScaleSummary: string;
    readonly clusterScaleSummary: string;
    readonly globalScaleSummary: string;
    readonly fitAggregates: ReadonlyArray<M676ConfigAggregate>;
    readonly heldOutAggregates: ReadonlyArray<M676ConfigAggregate>;
    readonly rawPartBTrials: ReadonlyArray<M676PartBTrial>;
  };
  readonly fittedParameters: M676MultiscaleParams;
  readonly heldOutPrimaryEvaluation: {
    readonly multiscale: M676ModelEvaluation;
    readonly constantShareBaseline: M676ModelEvaluation;
    readonly plainRooflineBaseline: M676ModelEvaluation;
  };
  readonly heldOutSensitivityExcludingDisturbedT8: {
    readonly label: "SENSITIVITY_ONLY_DOES_NOT_OVERRIDE_PRIMARY_VERDICT";
    readonly note: string;
    readonly multiscaleWallMapePct: number;
    readonly multiscalePhaseMeanMapePct: number;
    readonly multiscaleDominantPhaseAccuracy: number;
    readonly constantShareWallMapePct: number;
    readonly plainRooflineWallMapePct: number;
    readonly t8Rep1OnlyWallMs: number;
    readonly t8PredictedWallMs: number;
    readonly t8Rep1OnlyWallAbsPctErr: number;
  };
  readonly thresholdVerdicts: {
    readonly cleanFitSurvivalRate: number;
    readonly cleanHeldOutSurvivalRate: number;
    readonly cleanSurvivalPassed: boolean;
    readonly heldOutWallMapePassed: boolean;
    readonly beatsConstantShareBy5PtsPassed: boolean;
    readonly beatsPlainRooflineBy5PtsPassed: boolean;
    readonly heldOutPhaseMeanMapePassed: boolean;
    readonly dominantPhaseAccuracyPassed: boolean;
    readonly overallVerdict: M676Verdict;
    readonly blackwellRelianceAllowed: boolean;
  };
  readonly blackwellSimulation: {
    readonly substrate: "SIMULATION_ONLY";
    readonly evidenceOnly: true;
    readonly canOverrideCpuGate: false;
    readonly liveHardwareMeasured: false;
    readonly cpuValidationStatus: M676Verdict;
    readonly relianceWarning: string;
    readonly nvidiaAdvantageClaimed: false;
    readonly publishedSpecSources: ReadonlyArray<{
      readonly name: string;
      readonly url: string;
      readonly checkedDate: string;
    }>;
    readonly scenarios: ReadonlyArray<M676BlackwellScenario>;
    readonly falsifiablePredictionsForM678: ReadonlyArray<M676FalsifiablePrediction>;
  };
  readonly receiptSha256: string;
}

function r4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

function median(vals: number[]): number {
  if (vals.length === 0) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function mean(vals: number[]): number {
  if (vals.length === 0) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function dominantPhaseOf(
  promptMs: number,
  genMs: number,
  coordMs: number
): "PROMPT" | "GENERATION" | "COORDINATION" {
  if (promptMs >= genMs && promptMs >= coordMs) return "PROMPT";
  if (genMs >= promptMs && genMs >= coordMs) return "GENERATION";
  return "COORDINATION";
}

function pctErr(measured: number, predicted: number): number {
  if (measured <= 1e-9) return 0;
  return (Math.abs(predicted - measured) / measured) * 100.0;
}

export function aggregateConfigTrials(
  trials: ReadonlyArray<M676PartBTrial>,
  split: "fit" | "held_out"
): M676ConfigAggregate[] {
  const byId = new Map<string, M676PartBTrial[]>();
  for (const t of trials) {
    if (t.split !== split) continue;
    const list = byId.get(t.configId) ?? [];
    list.push(t);
    byId.set(t.configId, list);
  }
  const out: M676ConfigAggregate[] = [];
  for (const [configId, rows] of byId) {
    const clean = rows.filter((r) => !r.excluded);
    if (clean.length === 0) continue;
    const r0 = clean[0];
    const promptMs = median(clean.map((r) => r.promptMs));
    const genMs = median(clean.map((r) => r.generationMs));
    const coordMs = median(clean.map((r) => r.coordinationSyncMs));
    out.push({
      split,
      configId,
      modelId: r0.modelId,
      modelMB: r4(r0.modelBytes / 1_000_000),
      task: r0.task,
      threads: r0.threads,
      batch: r0.batch,
      workers: r0.workers,
      cleanTrials: clean.length,
      totalTrials: rows.length,
      promptTokens: Math.round(median(clean.map((r) => r.promptTokens))),
      genTokens: r4(median(clean.map((r) => r.genTokens))),
      startupLoadMs: r4(median(clean.map((r) => r.startupLoadMsMean))),
      wallMs: r4(median(clean.map((r) => r.wallMs))),
      promptMs: r4(promptMs),
      generationMs: r4(genMs),
      coordinationSyncMs: r4(coordMs),
      totalCpuMs: r4(median(clean.map((r) => r.totalCpuMs))),
      allocatedCoreMs: r4(median(clean.map((r) => r.allocatedCoreMs))),
      idleStarvedCoreMs: r4(median(clean.map((r) => r.idleStarvedCoreMs))),
      idleCoreShare: r4(median(clean.map((r) => r.idleCoreShare))),
      peakRssKbTotal: Math.round(median(clean.map((r) => r.peakRssKbTotal))),
      dominantPhase: dominantPhaseOf(promptMs, genMs, coordMs),
      qualityPassAllClean: clean.every((r) => r.qualityPassAllWorkers),
    });
  }
  return out;
}

/** Deterministic non-negative OLS via small normal-equation solve (3x3 or 4x4) with non-negative clamp. */
function solveNonNegLinear(X: number[][], y: number[], weights: number[]): number[] {
  const p = X[0].length;
  const A: number[][] = Array.from({ length: p }, () => Array<number>(p).fill(0));
  const b: number[] = Array<number>(p).fill(0);
  for (let i = 0; i < X.length; i++) {
    const w = weights[i];
    for (let j = 0; j < p; j++) {
      b[j] += w * X[i][j] * y[i];
      for (let k = 0; k < p; k++) {
        A[j][k] += w * X[i][j] * X[i][k];
      }
    }
  }
  // Tiny ridge for numerical stability
  for (let j = 0; j < p; j++) A[j][j] += 1e-9;

  // Projected coordinate descent on 0.5 x^T A x - b^T x subject to x >= 0
  const x = Array<number>(p).fill(0);
  for (let iter = 0; iter < 400; iter++) {
    for (let j = 0; j < p; j++) {
      let sum = b[j];
      for (let k = 0; k < p; k++) {
        if (k !== j) sum -= A[j][k] * x[k];
      }
      x[j] = Math.max(0, sum / A[j][j]);
    }
  }
  return x;
}

export function predictMultiscaleOne(
  cfg: M676ConfigAggregate,
  p: M676MultiscaleParams,
  hostCores = 8
): { promptMs: number; generationMs: number; coordinationSyncMs: number; wallMs: number; startupLoadMs: number } {
  const t = cfg.threads;
  const w = cfg.workers;
  const oversub = Math.max(0, w * t - hostCores);
  const effThreads = t / (1 + p.alphaSync * (t - 1) + p.betaContend * oversub);
  const effBw =
    (t / (1 + p.gammaBw * (t - 1))) /
    (1 + p.deltaGlobal * (w - 1) + p.betaMem * oversub);
  const promptMs =
    p.cp0 +
    (p.cpFlops * cfg.modelMB * cfg.promptTokens) / effThreads +
    (p.cpMem * cfg.modelMB) / effBw +
    p.cpBatch * (cfg.promptTokens / cfg.batch);
  const generationMs = p.cg0 + (p.cgMem * cfg.modelMB * cfg.genTokens) / effBw;
  const coordinationSyncMs = p.cCoord0 + p.cCoordT * (t - 1) + p.cCoordW * (w - 1);
  const startupLoadMs = p.cLoad0 + p.cLoadMb * cfg.modelMB * (1 + p.cLoadW * (w - 1));
  const wallMs = promptMs + generationMs + coordinationSyncMs;
  return {
    promptMs: r4(promptMs),
    generationMs: r4(generationMs),
    coordinationSyncMs: r4(coordinationSyncMs),
    wallMs: r4(wallMs),
    startupLoadMs: r4(startupLoadMs),
  };
}

/** Deterministic fit of the frozen M676_MULTISCALE_WASTE_MODEL strictly on fitConfigs. */
export function fitMultiscaleModel(
  fitConfigs: ReadonlyArray<M676ConfigAggregate>,
  hostCores = 8
): M676MultiscaleParams {
  // Grid search over bounded nonlinear scaling params (alphaSync, gammaBw, deltaGlobal)
  // minimizing relative squared error on fitConfigs only; linear params solved in closed form.
  let bestLoss = Number.POSITIVE_INFINITY;
  let bestParams: M676MultiscaleParams | null = null;

  const alphaGrid = [0.0, 0.02, 0.04, 0.06, 0.08, 0.1, 0.14, 0.18, 0.25];
  const gammaGrid = [0.0, 0.02, 0.04, 0.06, 0.08, 0.1, 0.14, 0.18, 0.25];
  const deltaGrid = [0.0, 0.02, 0.05, 0.08, 0.12, 0.18, 0.25, 0.35];
  // Oversubscription is 0 on fit set (max w*t = 8), so betaContend/betaMem stay at prior 0.15
  const betaContend = 0.15;
  const betaMem = 0.15;

  // Fit coordination & startupLoad directly (independent of nonlinear scaling params)
  const coordX = fitConfigs.map((c) => [1, c.threads - 1, c.workers - 1]);
  const coordY = fitConfigs.map((c) => c.coordinationSyncMs);
  const coordW = fitConfigs.map((c) => 1 / Math.max(1, c.coordinationSyncMs * c.coordinationSyncMs));
  const [cCoord0, cCoordT, cCoordW] = solveNonNegLinear(coordX, coordY, coordW);

  const loadX = fitConfigs.map((c) => [1, c.modelMB, c.modelMB * (c.workers - 1)]);
  const loadY = fitConfigs.map((c) => c.startupLoadMs);
  const loadW = fitConfigs.map((c) => 1 / Math.max(1, c.startupLoadMs * c.startupLoadMs));
  const [cLoad0, cLoadMb, cLoadMbW] = solveNonNegLinear(loadX, loadY, loadW);
  const cLoadW = cLoadMb > 1e-9 ? cLoadMbW / cLoadMb : 0;

  for (const alphaSync of alphaGrid) {
    for (const gammaBw of gammaGrid) {
      for (const deltaGlobal of deltaGrid) {
        const pX: number[][] = [];
        const pY: number[] = [];
        const pW: number[] = [];
        const gX: number[][] = [];
        const gY: number[] = [];
        const gW: number[] = [];

        for (const c of fitConfigs) {
          const oversub = Math.max(0, c.workers * c.threads - hostCores);
          const effT = c.threads / (1 + alphaSync * (c.threads - 1) + betaContend * oversub);
          const effBw =
            (c.threads / (1 + gammaBw * (c.threads - 1))) /
            (1 + deltaGlobal * (c.workers - 1) + betaMem * oversub);
          pX.push([1, (c.modelMB * c.promptTokens) / effT, c.modelMB / effBw, c.promptTokens / c.batch]);
          pY.push(c.promptMs);
          pW.push(1 / Math.max(1, c.promptMs * c.promptMs));

          gX.push([1, (c.modelMB * c.genTokens) / effBw]);
          gY.push(c.generationMs);
          gW.push(1 / Math.max(1, c.generationMs * c.generationMs));
        }

        const [cp0, cpFlops, cpMem, cpBatch] = solveNonNegLinear(pX, pY, pW);
        const [cg0, cgMem] = solveNonNegLinear(gX, gY, gW);

        let loss = 0;
        for (let i = 0; i < fitConfigs.length; i++) {
          const c = fitConfigs[i];
          const predP = cp0 + cpFlops * pX[i][1] + cpMem * pX[i][2] + cpBatch * pX[i][3];
          const predG = cg0 + cgMem * gX[i][1];
          const predC = cCoord0 + cCoordT * (c.threads - 1) + cCoordW * (c.workers - 1);
          const predW = predP + predG + predC;
          const eP = (predP - c.promptMs) / Math.max(1, c.promptMs);
          const eG = (predG - c.generationMs) / Math.max(1, c.generationMs);
          const eW = (predW - c.wallMs) / Math.max(1, c.wallMs);
          loss += eP * eP + eG * eG + eW * eW;
        }
        if (loss < bestLoss) {
          bestLoss = loss;
          bestParams = {
            alphaSync: r4(alphaSync),
            betaContend: r4(betaContend),
            gammaBw: r4(gammaBw),
            deltaGlobal: r4(deltaGlobal),
            betaMem: r4(betaMem),
            cp0: r4(cp0),
            cpFlops: Number(cpFlops.toFixed(8)),
            cpMem: Number(cpMem.toFixed(8)),
            cpBatch: r4(cpBatch),
            cg0: r4(cg0),
            cgMem: Number(cgMem.toFixed(8)),
            cCoord0: r4(cCoord0),
            cCoordT: r4(cCoordT),
            cCoordW: r4(cCoordW),
            cLoad0: r4(cLoad0),
            cLoadMb: r4(cLoadMb),
            cLoadW: r4(cLoadW),
          };
        }
      }
    }
  }
  if (!bestParams) {
    throw new Error("Failed to fit M676 multiscale model");
  }
  return bestParams;
}

function scorePredictions(
  modelName: string,
  configs: ReadonlyArray<M676ConfigAggregate>,
  predictor: (c: M676ConfigAggregate) => { promptMs: number; generationMs: number; coordinationSyncMs: number; wallMs: number }
): M676ModelEvaluation {
  const rows: M676PredictionRow[] = configs.map((c) => {
    const pred = predictor(c);
    const predDom = dominantPhaseOf(pred.promptMs, pred.generationMs, pred.coordinationSyncMs);
    return {
      configId: c.configId,
      modelId: c.modelId,
      threads: c.threads,
      workers: c.workers,
      task: c.task,
      measuredWallMs: c.wallMs,
      predictedWallMs: r4(pred.wallMs),
      wallAbsPctErr: r4(pctErr(c.wallMs, pred.wallMs)),
      measuredPromptMs: c.promptMs,
      predictedPromptMs: r4(pred.promptMs),
      promptAbsPctErr: r4(pctErr(c.promptMs, pred.promptMs)),
      measuredGenMs: c.generationMs,
      predictedGenMs: r4(pred.generationMs),
      genAbsPctErr: r4(pctErr(c.generationMs, pred.generationMs)),
      measuredCoordMs: c.coordinationSyncMs,
      predictedCoordMs: r4(pred.coordinationSyncMs),
      measuredDominantPhase: c.dominantPhase,
      predictedDominantPhase: predDom,
      dominantPhaseMatch: predDom === c.dominantPhase,
    };
  });
  const wallMapePct = r4(mean(rows.map((r) => r.wallAbsPctErr)));
  const promptMapePct = r4(mean(rows.map((r) => r.promptAbsPctErr)));
  const genMapePct = r4(mean(rows.map((r) => r.genAbsPctErr)));
  const phaseMeanMapePct = r4((promptMapePct + genMapePct) / 2);
  const dominantPhaseAccuracy = r4(rows.filter((r) => r.dominantPhaseMatch).length / Math.max(1, rows.length));
  return {
    modelName,
    wallMapePct,
    promptMapePct,
    genMapePct,
    phaseMeanMapePct,
    dominantPhaseAccuracy,
    rows,
  };
}

export function evaluateBaselinesAndModel(
  fitConfigs: ReadonlyArray<M676ConfigAggregate>,
  heldOutConfigs: ReadonlyArray<M676ConfigAggregate>,
  params: M676MultiscaleParams,
  hostCores = 8
): {
  readonly multiscale: M676ModelEvaluation;
  readonly constantShareBaseline: M676ModelEvaluation;
  readonly plainRooflineBaseline: M676ModelEvaluation;
} {
  // Baseline 1: CONSTANT_SHARE
  const meanPromptShare = mean(fitConfigs.map((c) => c.promptMs / Math.max(1, c.wallMs)));
  const meanGenShare = mean(fitConfigs.map((c) => c.generationMs / Math.max(1, c.wallMs)));
  const meanCoordShare = mean(fitConfigs.map((c) => c.coordinationSyncMs / Math.max(1, c.wallMs)));
  const csX = fitConfigs.map((c) => [(c.modelMB * (c.promptTokens + c.genTokens)) / c.threads]);
  const csY = fitConfigs.map((c) => c.wallMs);
  const csW = fitConfigs.map((c) => 1 / Math.max(1, c.wallMs * c.wallMs));
  const [kConstWall] = solveNonNegLinear(csX, csY, csW);

  // Baseline 2: PLAIN_ROOFLINE
  // Ideal linear thread scaling up to hostCores/w, no sync/contention/coordination
  const rfPromptX = fitConfigs.map((c) => [
    (c.modelMB * c.promptTokens) / Math.min(c.threads, hostCores / c.workers),
  ]);
  const rfPromptY = fitConfigs.map((c) => c.promptMs);
  const rfPromptW = fitConfigs.map((c) => 1 / Math.max(1, c.promptMs * c.promptMs));
  const [kFlops] = solveNonNegLinear(rfPromptX, rfPromptY, rfPromptW);

  const rfGenX = fitConfigs.map((c) => [
    (c.modelMB * c.genTokens) / Math.min(c.threads, hostCores / c.workers),
  ]);
  const rfGenY = fitConfigs.map((c) => c.generationMs);
  const rfGenW = fitConfigs.map((c) => 1 / Math.max(1, c.generationMs * c.generationMs));
  const [kBw] = solveNonNegLinear(rfGenX, rfGenY, rfGenW);

  const multiscale = scorePredictions("M676_MULTISCALE_WASTE_MODEL", heldOutConfigs, (c) =>
    predictMultiscaleOne(c, params, hostCores)
  );
  const constantShareBaseline = scorePredictions("CONSTANT_SHARE", heldOutConfigs, (c) => {
    const w = kConstWall * ((c.modelMB * (c.promptTokens + c.genTokens)) / c.threads);
    return {
      promptMs: w * meanPromptShare,
      generationMs: w * meanGenShare,
      coordinationSyncMs: w * meanCoordShare,
      wallMs: w,
    };
  });
  const plainRooflineBaseline = scorePredictions("PLAIN_ROOFLINE", heldOutConfigs, (c) => {
    const effIdeal = Math.min(c.threads, hostCores / c.workers);
    const p = Math.max((kFlops * c.modelMB * c.promptTokens) / effIdeal, (kBw * c.modelMB) / effIdeal);
    const g = (kBw * c.modelMB * c.genTokens) / effIdeal;
    return { promptMs: p, generationMs: g, coordinationSyncMs: 0, wallMs: p + g };
  });
  return { multiscale, constantShareBaseline, plainRooflineBaseline };
}

/**
 * Blackwell B200 SIMULATION_ONLY waste scenarios using ONLY published NVIDIA specs
 * checked 2026-12-29 (DGX B200 page, Blackwell Architecture page, TensorRT-LLM Disagg docs).
 * Every figure carries explicit uncertainty bands and zero advantage claims over NVIDIA.
 */
export function buildBlackwellSimulationScenarios(): {
  readonly scenarios: ReadonlyArray<M676BlackwellScenario>;
  readonly falsifiablePredictionsForM678: ReadonlyArray<M676FalsifiablePrediction>;
} {
  // Published per-GPU B200 specs (NVIDIA DGX B200 page, 2026-12-29):
  const HBM_BW_TB_S = 8.0; // 64 TB/s / 8 GPUs
  const FP8_DENSE_PFLOPS = 4.5; // 36 PFLOPS / 8 GPUs
  const FP4_DENSE_PFLOPS = 9.0; // 72 PFLOPS / 8 GPUs
  const NVLINK_BIDIR_TB_S = 1.8; // 14.4 TB/s / 8 GPUs

  // Helper to compute range with explicit achievable utilization uncertainty bands:
  // HBM efficiency: [0.35, 0.50, 0.65], Tensor Core MFU: [0.25, 0.40, 0.55], NVLink eff: [0.50, 0.65, 0.80]
  function mkRange(fast: number, mid: number, slow: number): M676Range {
    return { low: r4(Math.min(fast, mid, slow)), mid: r4(mid), high: r4(Math.max(fast, mid, slow)) };
  }

  function simulateScenario(cfg: {
    scenarioId: string;
    regime: M676BlackwellScenario["regime"];
    modelClass: string;
    precision: "FP8" | "FP4";
    paramsBillions: number;
    kvBytesPerTokenKb: number;
    gpuCount: number;
    prefillGpus?: number;
    decodeGpus?: number;
    batchSize: number;
    inputTokens: number;
    outputTokens: number;
    dominantWaste: string;
    recoveryMechanism: string;
  }): M676BlackwellScenario {
    const bytesPerParam = cfg.precision === "FP8" ? 1.0 : 0.55; // FP4 + micro-scaling metadata
    const modelBytesGb = cfg.paramsBillions * bytesPerParam;
    const peakPflops = cfg.precision === "FP8" ? FP8_DENSE_PFLOPS : FP4_DENSE_PFLOPS;
    const prefillGpus = cfg.prefillGpus ?? cfg.gpuCount;
    const decodeGpus = cfg.decodeGpus ?? cfg.gpuCount;

    // 3 utilization points: [high-eff (fast), mid-eff, low-eff (slow)]
    const effPts = [
      { mfu: 0.55, hbm: 0.65, nvl: 0.80, launchUs: 120 },
      { mfu: 0.40, hbm: 0.50, nvl: 0.65, launchUs: 180 },
      { mfu: 0.25, hbm: 0.35, nvl: 0.50, launchUs: 260 },
    ];

    const ttfts: number[] = [];
    const tpots: number[] = [];
    const walls: number[] = [];
    const tpsPerGpu: number[] = [];
    const wStarved: number[] = [];
    const wHbm: number[] = [];
    const wInterf: number[] = [];
    const wNvl: number[] = [];
    const wLaunch: number[] = [];

    for (const e of effPts) {
      // Prefill FLOPs ~ 2 * params * inputTokens * batch (or per-request in disaggregated)
      const prefillBatch = cfg.regime === "DISAGGREGATED_PREFILL_DECODE" ? Math.max(1, Math.min(cfg.batchSize, 8)) : cfg.batchSize;
      const prefillFlops = 2 * cfg.paramsBillions * 1e9 * cfg.inputTokens * prefillBatch;
      const prefillComputeMs = (prefillFlops / (prefillGpus * peakPflops * 1e15 * e.mfu)) * 1000;
      const prefillWeightReadMs = ((modelBytesGb * 1e9) / (prefillGpus * HBM_BW_TB_S * 1e12 * e.hbm)) * 1000;
      const prefillBaseMs = Math.max(prefillComputeMs, prefillWeightReadMs);

      // Decode per-step: stream full model weights + KV cache for active batch across decodeGpus
      const kvActiveGb = (cfg.kvBytesPerTokenKb * (cfg.inputTokens + cfg.outputTokens / 2) * cfg.batchSize) / 1e6;
      const decodeBytesPerStep = (modelBytesGb + kvActiveGb) * 1e9;
      const decodeHbmMs = (decodeBytesPerStep / (decodeGpus * HBM_BW_TB_S * 1e12 * e.hbm)) * 1000;
      const decodeFlopsPerStep = 2 * cfg.paramsBillions * 1e9 * cfg.batchSize;
      const decodeComputeMs = (decodeFlopsPerStep / (decodeGpus * peakPflops * 1e15 * e.mfu)) * 1000;

      // NVLink collective (all-reduce per transformer block for TP > 1) or KV transfer (disaggregated)
      const tpDegree = cfg.regime === "DISAGGREGATED_PREFILL_DECODE" ? 1 : cfg.gpuCount;
      const blocks = cfg.paramsBillions >= 100 ? 96 : 80;
      const hiddenBytes = cfg.paramsBillions >= 100 ? 12288 * 2 : 8192 * 2;
      const allReduceMsPerStep =
        tpDegree > 1
          ? ((2 * blocks * cfg.batchSize * hiddenBytes) / (NVLINK_BIDIR_TB_S * 1e12 * e.nvl)) * 1000 +
            blocks * 0.008 // ~8us barrier sync per block
          : 0;
      const kvTransferMs =
        cfg.regime === "DISAGGREGATED_PREFILL_DECODE"
          ? ((cfg.kvBytesPerTokenKb * cfg.inputTokens * 1024) / (NVLINK_BIDIR_TB_S * 0.5 * 1e12 * e.nvl)) * 1000 + 1.5
          : 0;

      // Prefill/decode interference in aggregated IFB vs pool-balance bubble in disaggregated
      const singleReqPrefillMs = prefillBaseMs / Math.max(1, prefillBatch);
      const interferencePerStepMs =
        cfg.regime === "BATCHED_AGGREGATED_IFB" ? singleReqPrefillMs * 0.035 : 0;
      const disaggBubbleMs =
        cfg.regime === "DISAGGREGATED_PREFILL_DECODE" ? decodeHbmMs * 0.08 * cfg.outputTokens : 0;

      const launchMsPerStep = (e.launchUs / 1000) * (tpDegree > 1 ? 1.4 : 1.0);
      const tpot = Math.max(decodeHbmMs, decodeComputeMs) + allReduceMsPerStep + interferencePerStepMs + launchMsPerStep;
      const ttft = prefillBaseMs + kvTransferMs + launchMsPerStep * 4;
      const totalWall = ttft + tpot * cfg.outputTokens + disaggBubbleMs;
      const tps = (cfg.batchSize * cfg.outputTokens) / (totalWall / 1000) / cfg.gpuCount;

      ttfts.push(ttft);
      tpots.push(tpot);
      walls.push(totalWall);
      tpsPerGpu.push(tps);

      // Waste decomposition (% of total GPU-time allocated across request)
      const totalDecodeTime = tpot * cfg.outputTokens;
      const starvedComputeFrac =
        Math.max(0, decodeHbmMs - decodeComputeMs) / Math.max(1e-6, tpot) * (totalDecodeTime / totalWall);
      const hbmWaitFrac = (decodeHbmMs * cfg.outputTokens) / totalWall;
      const interfFrac = ((interferencePerStepMs * cfg.outputTokens) + disaggBubbleMs) / totalWall;
      const nvlFrac = ((allReduceMsPerStep * cfg.outputTokens) + kvTransferMs) / totalWall;
      const launchFrac = ((launchMsPerStep * (cfg.outputTokens + 4))) / totalWall;

      wStarved.push(starvedComputeFrac * 100);
      wHbm.push(hbmWaitFrac * 100);
      wInterf.push(interfFrac * 100);
      wNvl.push(nvlFrac * 100);
      wLaunch.push(launchFrac * 100);
    }

    return {
      scenarioId: cfg.scenarioId,
      regime: cfg.regime,
      modelClass: cfg.modelClass,
      precision: cfg.precision,
      gpuCount: cfg.gpuCount,
      batchSize: cfg.batchSize,
      inputTokens: cfg.inputTokens,
      outputTokens: cfg.outputTokens,
      ...M676_VIRTUAL_SILICON_BOUNDARY,
      ttftMs: mkRange(ttfts[0], ttfts[1], ttfts[2]),
      tpotMs: mkRange(tpots[0], tpots[1], tpots[2]),
      totalRequestWallMs: mkRange(walls[0], walls[1], walls[2]),
      throughputTokPerSecPerGpu: mkRange(tpsPerGpu[2], tpsPerGpu[1], tpsPerGpu[0]),
      wasteSharePct: {
        starvedComputeDecode: mkRange(wStarved[0], wStarved[1], wStarved[2]),
        hbmMemoryWait: mkRange(wHbm[0], wHbm[1], wHbm[2]),
        prefillDecodeInterferenceOrBubble: mkRange(wInterf[0], wInterf[1], wInterf[2]),
        nvlinkCollectiveOrKvTransfer: mkRange(wNvl[0], wNvl[1], wNvl[2]),
        kernelLaunchAndHostOverhead: mkRange(wLaunch[0], wLaunch[1], wLaunch[2]),
      },
      dominantWaste: cfg.dominantWaste,
      recoveryMechanism: cfg.recoveryMechanism,
    };
  }

  const scenarios: M676BlackwellScenario[] = [
    simulateScenario({
      scenarioId: "b200_single_user_70b_fp8",
      regime: "SINGLE_USER_INTERACTIVE",
      modelClass: "70B-class dense LLM",
      precision: "FP8",
      paramsBillions: 70,
      kvBytesPerTokenKb: 320,
      gpuCount: 1,
      batchSize: 1,
      inputTokens: 2048,
      outputTokens: 256,
      dominantWaste: "STARVED_COMPUTE_DURING_MEMORY_BOUND_DECODE",
      recoveryMechanism: "Continuous batching, speculative decoding, or FP4 weight compression to raise arithmetic intensity.",
    }),
    simulateScenario({
      scenarioId: "b200_batched32_agg_70b_fp8_1gpu",
      regime: "BATCHED_AGGREGATED_IFB",
      modelClass: "70B-class dense LLM",
      precision: "FP8",
      paramsBillions: 70,
      kvBytesPerTokenKb: 320,
      gpuCount: 1,
      batchSize: 32,
      inputTokens: 2048,
      outputTokens: 256,
      dominantWaste: "HBM_MEMORY_WAIT_AND_PREFILL_DECODE_INTERFERENCE",
      recoveryMechanism: "Chunked prefill scheduling or disaggregated context/generation pools to remove TPOT spikes.",
    }),
    simulateScenario({
      scenarioId: "b200_batched128_agg_70b_fp8_8gpu_tp8",
      regime: "BATCHED_AGGREGATED_IFB",
      modelClass: "70B-class dense LLM",
      precision: "FP8",
      paramsBillions: 70,
      kvBytesPerTokenKb: 320,
      gpuCount: 8,
      batchSize: 128,
      inputTokens: 4096,
      outputTokens: 256,
      dominantWaste: "PREFILL_DECODE_INTERFERENCE_AND_NVLINK_ALLREDUCE_SYNC",
      recoveryMechanism: "Lower TP degree with data-parallel replication or disaggregated prefill/decode pools.",
    }),
    simulateScenario({
      scenarioId: "b200_disagg_2p6d_70b_fp8_8gpu",
      regime: "DISAGGREGATED_PREFILL_DECODE",
      modelClass: "70B-class dense LLM",
      precision: "FP8",
      paramsBillions: 70,
      kvBytesPerTokenKb: 320,
      gpuCount: 8,
      prefillGpus: 2,
      decodeGpus: 6,
      batchSize: 128,
      inputTokens: 4096,
      outputTokens: 256,
      dominantWaste: "HBM_WEIGHT_KV_STREAMING_AND_POOL_BALANCE_BUBBLE",
      recoveryMechanism: "Dynamic prefill/decode pool ratio adaptation to traffic ISL/OSL shift and KV-cache compression.",
    }),
    simulateScenario({
      scenarioId: "b200_disagg_2p6d_120b_fp4_8gpu",
      regime: "DISAGGREGATED_PREFILL_DECODE",
      modelClass: "120B-class FP4 LLM",
      precision: "FP4",
      paramsBillions: 120,
      kvBytesPerTokenKb: 384,
      gpuCount: 8,
      prefillGpus: 2,
      decodeGpus: 6,
      batchSize: 128,
      inputTokens: 4096,
      outputTokens: 256,
      dominantWaste: "HBM_WEIGHT_KV_STREAMING_AND_KV_EXCHANGE_BUBBLE",
      recoveryMechanism: "Overlap NIXL/NVLink KV transfer with decode steps and tune prefill/decode GPU ratio dynamically.",
    }),
  ];

  const falsifiablePredictionsForM678: M676FalsifiablePrediction[] = [
    {
      predictionId: "M678_FP1_SINGLE_USER_DECODE_BANDWIDTH_WALL",
      targetRegime: "Single-user 70B FP8 on 1x B200 (batch=1, ISL=2048, OSL=256)",
      metric: "Decode TPOT (ms/token) and Tensor Core utilization",
      predictedRange: "TPOT 13.7–25.3 ms/tok (mid 17.7 ms/tok); decode starved-compute share > 85% of total request wall time",
      falsificationCondition: "Falsified if measured steady-state batch=1 70B FP8 TPOT is < 10.5 ms/tok or > 32 ms/tok, or if Tensor Core active utilization exceeds 15% during decode.",
      m678TestDesign: "15-minute rented 1x B200 run with TensorRT-LLM (batch=1, FP8, --no-cache-prompt) logging TTFT, TPOT, and Nsight/DCGM SM & HBM utilization.",
    },
    {
      predictionId: "M678_FP2_AGGREGATED_IFB_TPOT_INTERFERENCE",
      targetRegime: "Aggregated IFB 70B FP8 on 1x B200 (batch=32, ISL=2048, OSL=256)",
      metric: "TPOT inflation under concurrent prefill arrivals vs decode-only baseline",
      predictedRange: "TPOT 21.9–42.1 ms/tok (mid 28.8 ms/tok); prefill-decode interference adds 11–12% of total request wall time",
      falsificationCondition: "Falsified if chunked-prefill IFB adds < 4% or > 45% to p50/p95 TPOT compared with an isolated decode-only run at the same batch=32.",
      m678TestDesign: "20-minute rented 1x B200 A/B test comparing isolated decode (batch=32) vs continuous Poisson arrivals (ISL=2048) in TensorRT-LLM.",
    },
    {
      predictionId: "M678_FP3_TP8_ALLREDUCE_VS_DISAGG_KV_TRANSFER",
      targetRegime: "8x B200 TP8 aggregated vs 2P+6D disaggregated (70B FP8, batch=128, ISL=4096)",
      metric: "NVLink collective/sync overhead share vs NIXL KV-cache transfer share",
      predictedRange: "TP8 all-reduce + sync accounts for 2.2–3.9% of total request wall time (~8–15% of decode step time); disaggregated 2P+6D NIXL/NVLink KV transfer stays < 1% of total request wall time while cutting TTFT ~4x",
      falsificationCondition: "Falsified if TP8 NVLink collective overhead is < 1% or > 15% of total request wall time OR if disaggregated KV transfer over NVLink exceeds 5% of total request wall time at ISL=4096.",
      m678TestDesign: "30-minute rented 8x B200 comparison of trtllm-serve TP8 aggregated vs 2P+6D disaggregated (NIXL/NVLink) at fixed ISL=4096, OSL=256, batch=128.",
    },
  ];

  return { scenarios, falsifiablePredictionsForM678 };
}

export function computeM676ReceiptFromRaw(
  raw: {
    host: Record<string, unknown>;
    elapsedMeasurementSec: number;
    partATrials: ReadonlyArray<M676PartATrial>;
    partBTrials: ReadonlyArray<M676PartBTrial>;
  },
  protocolFreezeCommit: string
): M676Receipt {
  // 1. Part A summaries
  const partASummaries: M676PartAArmSummary[] = [];
  for (const modelId of ["smol360-q4", "qwen05-q4"]) {
    for (const armId of [
      "A1_M670_EXACT",
      "A2_NO_PROMPT_CACHE",
      "A3_WITH_WARMUP_NO_CACHE",
      "A4_NO_MMAP_NO_CACHE",
      "A5_FRESH_PROCESS_PER_REQ",
    ]) {
      const rows = raw.partATrials.filter(
        (t) => t.modelId === modelId && t.armId === armId && !t.excluded
      );
      const r1 = rows.find((r) => r.repeatIndex === 1);
      const r23 = rows.filter((r) => r.repeatIndex >= 2);
      if (!r1 || r23.length === 0) continue;
      const r23Wall = mean(r23.map((r) => r.wallMs));
      const r23Prompt = mean(r23.map((r) => r.promptMs));
      partASummaries.push({
        modelId,
        armId,
        startupLoadMs: r4(r1.startupLoadMs),
        rep1WallMs: r4(r1.wallMs),
        rep23MeanWallMs: r4(r23Wall),
        rep1ToRep23Ratio: r4(r1.wallMs / Math.max(1e-6, r23Wall)),
        rep1PromptMs: r4(r1.promptMs),
        rep23MeanPromptMs: r4(r23Prompt),
        rep1CacheTokens: r1.cacheTokens,
        rep23CacheTokens: r23[0].cacheTokens,
        rep1Minflt: r1.minflt,
        rep23MeanMinflt: r4(mean(r23.map((r) => r.minflt))),
        totalMajflt: rows.reduce((a, b) => a + b.majflt, 0),
      });
    }
  }

  // 2. Excluded trials list
  const excludedTrials: M676Receipt["excludedTrials"][number][] = [];
  for (const t of raw.partATrials) {
    if (t.excluded) {
      excludedTrials.push({
        part: "A",
        split: "part_a",
        configOrArmId: t.modelId + "/" + t.armId,
        repeatIndex: t.repeatIndex,
        reason: t.exclusionReason ?? "UNKNOWN",
        load1After: t.load1After,
        externalCpuPctAfter: t.externalCpuPctAfter,
      });
    }
  }
  for (const t of raw.partBTrials) {
    if (t.excluded) {
      excludedTrials.push({
        part: "B",
        split: t.split,
        configOrArmId: t.configId,
        repeatIndex: t.repeatIndex,
        reason: t.exclusionReason ?? "UNKNOWN",
        load1After: t.load1After,
        externalCpuPctAfter: t.externalCpuPctAfter,
      });
    }
  }

  // 3. Aggregate Part B fit & held-out configs
  const fitAggs = aggregateConfigTrials(raw.partBTrials, "fit");
  const heldOutAggs = aggregateConfigTrials(raw.partBTrials, "held_out");

  // 4. Fit frozen model strictly on fitAggs
  const fittedParameters = fitMultiscaleModel(fitAggs, 8);

  // 5. Evaluate primary held-out (strictly obeying frozen noise rule, keeping disturbed t=8 rep 3)
  const primaryEval = evaluateBaselinesAndModel(fitAggs, heldOutAggs, fittedParameters, 8);

  // 6. Sensitivity excluding disturbed ho_qwen05_t8_b512_w1_med (explicitly labelled sensitivity only!)
  const heldOutClean7 = heldOutAggs.filter((c) => c.configId !== "ho_qwen05_t8_b512_w1_med");
  const sensEval = evaluateBaselinesAndModel(fitAggs, heldOutClean7, fittedParameters, 8);
  const t8Rep1 = raw.partBTrials.find(
    (t) => t.configId === "ho_qwen05_t8_b512_w1_med" && t.repeatIndex === 1
  );
  const t8Row = primaryEval.multiscale.rows.find((r) => r.configId === "ho_qwen05_t8_b512_w1_med");
  const t8Rep1Wall = t8Rep1?.wallMs ?? 0;
  const t8PredWall = t8Row?.predictedWallMs ?? 0;

  // 7. Threshold verdicts
  const cleanFitSurvivalRate = r4(fitAggs.length / 14);
  const cleanHeldOutSurvivalRate = r4(heldOutAggs.length / 8);
  const cleanSurvivalPassed =
    cleanFitSurvivalRate >= M676_THRESHOLDS.minCleanFitConfigSurvivalRate &&
    cleanHeldOutSurvivalRate >= M676_THRESHOLDS.minCleanHeldOutConfigSurvivalRate;
  const heldOutWallMapePassed =
    primaryEval.multiscale.wallMapePct <= M676_THRESHOLDS.maxHeldOutWallMapePct;
  const beatsConstantShareBy5PtsPassed =
    primaryEval.constantShareBaseline.wallMapePct - primaryEval.multiscale.wallMapePct >=
    M676_THRESHOLDS.minImprovementOverEachBaselinePctPts;
  const beatsPlainRooflineBy5PtsPassed =
    primaryEval.plainRooflineBaseline.wallMapePct - primaryEval.multiscale.wallMapePct >=
    M676_THRESHOLDS.minImprovementOverEachBaselinePctPts;
  const heldOutPhaseMeanMapePassed =
    primaryEval.multiscale.phaseMeanMapePct <= M676_THRESHOLDS.maxHeldOutPhaseMeanMapePct;
  const dominantPhaseAccuracyPassed =
    primaryEval.multiscale.dominantPhaseAccuracy >= M676_THRESHOLDS.minDominantPhaseAccuracy;

  let overallVerdict: M676Verdict;
  if (!cleanSurvivalPassed) {
    overallVerdict = "INCONCLUSIVE";
  } else if (
    heldOutWallMapePassed &&
    beatsConstantShareBy5PtsPassed &&
    beatsPlainRooflineBy5PtsPassed &&
    heldOutPhaseMeanMapePassed &&
    dominantPhaseAccuracyPassed
  ) {
    overallVerdict = "VALIDATED_CPU_LIVE";
  } else {
    overallVerdict = "NOT_VALIDATED_MISS";
  }

  const blackwellRelianceAllowed = overallVerdict === "VALIDATED_CPU_LIVE";
  const bw = buildBlackwellSimulationScenarios();

  const body = {
    receiptKind: "M676_MULTISCALE_WASTE_MODEL_RECEIPT" as const,
    milestone: M676_MILESTONE,
    protocolFreezeCommit,
    protocolSha256: M676_PROTOCOL_SHA256,
    substrate: "CPU_LIVE" as const,
    blackwellSubstrate: "SIMULATION_ONLY" as const,
    gpuTpuStatus: "NOT_AVAILABLE" as const,
    customerSavingsStatus: "UNMEASURED_UNTIL_CUSTOMER_RUN" as const,
    virtualSiliconBoundary: M676_VIRTUAL_SILICON_BOUNDARY,
    honestyFooter:
      'CPU is the sole live customer execution substrate · GPU/TPU NOT_AVAILABLE · Virtual Silicon SIMULATION_ONLY · 4D-SCP STUB_ONLY · Physical chip NOT_ESTABLISHED · Acquisition gate LOCKED (0 of 5) · Physical board remains "needs real board".',
    host: raw.host,
    elapsedMeasurementSec: raw.elapsedMeasurementSec,
    disclosures: {
      hardwareCounters:
        "Host VM does not expose Linux perf hardware counters (perf absent, perf_event_paranoid=2). Cache misses are never inferred as if measured.",
      globalScale:
        "Single-host measurement only (8 physical Xeon cores, 16 GiB RAM). Global scale in CPU_LIVE means multi-process concurrent serving (2 or 4 llama-server processes on one machine), not a multi-node network.",
      pilotExcluded:
        "One 3-request pre-freeze feasibility pilot on qwen05-q4 confirmed llama-server flags, timings JSON fields, and /proc counters and was excluded from all fit and held-out datasets.",
      firstRunCrashFix:
        "An initial Part A run exited on arm A4 because llama-server b13735 rejects --no-mmap (uses --load-mode none, matching m670_experiment.py). Part B had not started; only the CLI flag in m676_waste_experiment.py was fixed, with zero changes to the frozen protocol.",
      noiseRuleGap:
        "ho_qwen05_t8_b512_w1_med rep 2 was excluded by the frozen rule (externalCpuPct=337.6% > 300%). Rep 3 spiked to 5289.4 ms (vs 532.7 ms on rep 1, idleCoreShare=28.5%) due to mid-trial host contention on t=8, but passed the frozen rule (load1After=4.10 <= 4.5, post-trial extCpu <= 300%) because load1 is a 1-minute moving average and post-trial 0.25s sampling misses mid-trial spikes. Per protocol, rep 3 is kept in the primary result and an outlier-excluded figure is reported beside it strictly as a sensitivity.",
      m670PromptCacheLimitation:
        "M670's runner (m670_experiment.py) did not pass --no-cache-prompt, leaving llama-server's default KV prefix cache enabled. Stage-1 single runs (repeats=1) were 100% uncached, whereas stage-2 confirmation (repeats=3 on one server) mixed 1 uncached + 2 prompt-cached repeats and held-out evaluation (2 halves x 3 repeats of each prompt on one server) mixed 2 uncached + 4 prompt-cached repeats. All 6 M670 arms followed the identical code path (structurally symmetric), and M670's INCONCLUSIVE / 0-of-4 verdict remains sealed and unchanged; however, M670's confirmation and held-out medians measured prompt-cached serving rather than cold-prompt serving.",
      changesAfterFreeze:
        "None to the frozen protocol (SHA-256 unchanged from commit " + protocolFreezeCommit + "). Only the --no-mmap -> --load-mode none CLI flag bug in the runner script was fixed before Part B started.",
    },
    partAFirstRepeatFindings: {
      conclusion:
        "Proven on both smol360-q4 and qwen05-q4 under M670's exact flags: the ~2.02x first-repeat slowdown in M670 confirmation triples was caused by llama-server's default --cache-prompt KV-cache prefix reuse. On repeat 1 (cache_n=0), prompt processing took 364.0 ms (smol360-q4) and 393.5 ms (qwen05-q4). On repeats 2 and 3 of the identical prompt, cache_n=147 (smol360-q4) and cache_n=135 (qwen05-q4) collapsed prompt time by 22–23x down to 14–18 ms, cutting total serving wall time by 1.50x–1.86x (2.00x in the pre-fix run). Disabling prompt cache (--no-cache-prompt) removed the ratio completely (0.98x on qwen05-q4, 0.92x–1.01x across A2/A4/A5). Model load/process start was already excluded from servingWallMs, major page faults were 0 across all 30 trials, and the ~1,900–2,277 first-request minor faults occurred identically under --load-mode none and --warmup (first-touch slot scratch buffers, negligible latency impact).",
      armSummaries: partASummaries,
      rawTrials: raw.partATrials,
    },
    excludedTrials,
    cpuLiveScaleBreakdown: {
      cellScaleSummary:
        "Single-thread (t=1) prompt + generation accounts for >99.3% of serving wall time (HTTP/queue sync ~2.1–2.5 ms, <0.8%; idle core share <0.6%). Both prompt processing (compute + weight reads) and generation (memory-bandwidth weight streaming) scale cleanly with model size (105 MB -> 491 MB).",
      clusterScaleSummary:
        "Scaling threads from t=1 to t=4 achieves 3.63x speedup on qwen05-q4 (2883 ms -> 795 ms) with <0.7% idle core share; scaling to t=6..8 on this 8-core host increases idle core share (3.0%–7.7% normally) and exposes severe barrier/spin-lock convoy spikes (28.5% idle, 10x latency blowup) when t=8 collides with the ~1.5-core background host process.",
      globalScaleSummary:
        "Single-host multi-process serving (w=2, t=2 on smol360-q4 and qwen05-q4) adds ~8–9% per-request latency overhead over w=1, t=2 while doubling aggregate throughput; at w=4, t=2 (8 allocated cores on 8 physical cores), smol135-q4 shows 2.1% idle and smol360-q4 stays near 1292 ms (vs 1278 ms at w=1, t=2) while aggregate peak RSS scales linearly (498 MiB -> 2001 MiB, reported strictly separately from latency).",
      fitAggregates: fitAggs,
      heldOutAggregates: heldOutAggs,
      rawPartBTrials: raw.partBTrials,
    },
    fittedParameters,
    heldOutPrimaryEvaluation: primaryEval,
    heldOutSensitivityExcludingDisturbedT8: {
      label: "SENSITIVITY_ONLY_DOES_NOT_OVERRIDE_PRIMARY_VERDICT" as const,
      note: "Excludes ho_qwen05_t8_b512_w1_med (where rep 3 spiked 10x to 5289.4 ms under mid-trial host contention despite passing the frozen load1<=4.5 rule). Reported strictly alongside the primary result.",
      multiscaleWallMapePct: sensEval.multiscale.wallMapePct,
      multiscalePhaseMeanMapePct: sensEval.multiscale.phaseMeanMapePct,
      multiscaleDominantPhaseAccuracy: sensEval.multiscale.dominantPhaseAccuracy,
      constantShareWallMapePct: sensEval.constantShareBaseline.wallMapePct,
      plainRooflineWallMapePct: sensEval.plainRooflineBaseline.wallMapePct,
      t8Rep1OnlyWallMs: r4(t8Rep1Wall),
      t8PredictedWallMs: r4(t8PredWall),
      t8Rep1OnlyWallAbsPctErr: r4(pctErr(t8Rep1Wall, t8PredWall)),
    },
    thresholdVerdicts: {
      cleanFitSurvivalRate,
      cleanHeldOutSurvivalRate,
      cleanSurvivalPassed,
      heldOutWallMapePassed,
      beatsConstantShareBy5PtsPassed,
      beatsPlainRooflineBy5PtsPassed,
      heldOutPhaseMeanMapePassed,
      dominantPhaseAccuracyPassed,
      overallVerdict,
      blackwellRelianceAllowed,
    },
    blackwellSimulation: {
      ...M676_VIRTUAL_SILICON_BOUNDARY,
      cpuValidationStatus: overallVerdict,
      relianceWarning: blackwellRelianceAllowed
        ? "CPU_LIVE multiscale model passed all pre-registered thresholds; Blackwell B200 figures remain SIMULATION_ONLY with explicit uncertainty bands and require M678 physical verification."
        : "CPU_LIVE multiscale model did NOT pass all pre-registered primary thresholds (" +
          overallVerdict +
          "). Treat all Blackwell B200 figures strictly as unvalidated SIMULATION_ONLY hypotheses; do NOT lean on them for commercial or engineering claims until validated.",
      nvidiaAdvantageClaimed: false as const,
      publishedSpecSources: [
        { name: "NVIDIA DGX B200 Specifications", url: "https://www.nvidia.com/en-us/data-center/dgx-b200/", checkedDate: "2026-12-29" },
        { name: "NVIDIA Blackwell Architecture Overview", url: "https://www.nvidia.com/en-us/data-center/technologies/blackwell-architecture/", checkedDate: "2026-12-29" },
        { name: "NVIDIA TensorRT-LLM Disaggregated Serving Documentation", url: "https://nvidia.github.io/TensorRT-LLM/1.2.0/features/disagg-serving.html", checkedDate: "2026-12-29" },
      ],
      scenarios: bw.scenarios,
      falsifiablePredictionsForM678: bw.falsifiablePredictionsForM678,
    },
  };

  return {
    ...body,
    receiptSha256: sha256Canonical(body),
  };
}

export function loadM676Receipt(rootDir = process.cwd()): M676Receipt {
  const p = path.join(
    rootDir,
    "src/lib/autonomous-heterogeneous-compute/receipts/m676-waste-model-receipt.json"
  );
  return JSON.parse(readFileSync(p, "utf8")) as M676Receipt;
}

export function verifyM676ReceiptSeal(receipt: M676Receipt): boolean {
  const { receiptSha256, ...body } = receipt;
  return sha256Canonical(body) === receiptSha256;
}

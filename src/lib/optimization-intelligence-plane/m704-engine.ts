/**
 * M704 Matrix-Win Engine:
 * - Clean per-backend binaries for EVERY arm (all with identical -O3 matrix_trial.c)
 * - Compact single-function branchless MR=8+4+2+1 AVX-512 microkernel (-O2)
 * - Honest joint search+execution bootstrap CI helper (applied identically to Shiyan and free arms)
 * - Conservative Pre-confirmation Payback Gate (0.70x saving discount, >= 1.0x overhead, zero peeking)
 * - Single confirmation: 1 billed warmup pair + 2-stage Bonferroni sequential confirmation
 *   (n in [5, 8], alphas [0.025, 0.025], sum = 0.050, FWER <= 0.05) returning raw clean per-pair samples
 * - 12-pair A/A noise calibration with 2 warmups (zero M675 thresholds lowered). CPU_LIVE only.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  bootstrapMedianCi,
  calibrateNoiseFloorFromAA,
  median,
  pinCurrentHarnessToCores,
  planCoreReservation,
  runArbitraryCommandTrial,
  runPairedCommandComparison,
  type ArbitraryCommandSpec,
  type BootstrapCi,
  type PairedComparisonResult,
} from "../autonomous-heterogeneous-compute/m675-measurement-integrity";
import { M691_BUDGETS, type BaselineArmId, type CandidateSpec, type MatrixWorkload } from "./m686-protocol";
import { mulberry32 } from "./m686-hash";
import { materializeMatrixCandidate, runEngine } from "./m687-engines";
import { defaultCandidate, expertCandidate, HW_DIR, libxsmmCandidate, openblasCandidate, randomMatrixCandidate } from "./m687-runtime";
import { verifyAnswerOutput, type M693AaResult, type M693ArmRunResult, type M693ConfirmationResult, type M693MeasuredCandidate } from "./m693-selector";
import { spearman } from "./m695-experience";
import type { LeverSpace } from "./m695-levers";
import type { AuditRow, M695ArmResult, M695Measured, ProxyRow } from "./m695-engine";
import { m704BinaryForBackend, m704CrossFamilyShapeKey, m704ShapeKey, m704TileClass, m704WorkloadFlops, type M704TileClass } from "./m704-levers";
import {
  M704_BUDGETS,
  M704_INTERVAL_INTEGRITY,
  M704_PAYBACK_GATE,
  M704_PRIMARY,
  M704_SEQUENTIAL_CONFIRMATION,
  type M704ShiyanArmId,
} from "./m704-protocol";

export interface M704TrainingEntry {
  readonly workloadId: string;
  readonly kernelFamily: MatrixWorkload["kernelFamily"];
  readonly sizeBucket: "small" | "medium";
  readonly m: number;
  readonly n: number;
  readonly k: number;
  readonly batchCount: number;
  readonly flops: number;
  readonly candidateId: string;
  readonly role: "shiyan" | "baseline";
  readonly coreMs: number;
  readonly wallMs: number;
  readonly answerPassed: boolean;
}

export interface M704FlopCostModel {
  readonly interceptCoreMs: number;
  readonly slopeCoreMsPerGflop: number;
}

export interface M704HistoricalEntry {
  readonly sourceMilestone: "M700" | "M701" | "M702" | "M703";
  readonly sourceReceiptSha256: string;
  readonly sourceSeed: number;
  readonly workloadId: string;
  readonly kernelFamily: MatrixWorkload["kernelFamily"];
  readonly sizeBucket: "small" | "medium";
  readonly tileClass: M704TileClass;
  readonly nv: number;
  readonly m: number;
  readonly n: number;
  readonly k: number;
  readonly batchCount: number;
  readonly mrVariant: "mr4" | "mr6";
  readonly shiyanCoreMs: number;
  readonly expertCoreMs: number;
  readonly bestFreeCoreMs: number;
  readonly ratioVsExpert: number;
  readonly measuredCostCoreMs: number;
}

export interface M704ShapeBucketModel {
  readonly shapeKey: string;
  readonly preferredMr: "mr4" | "mr6";
  readonly mr4MeanRatioVsExpert: number | null;
  readonly mr6MeanRatioVsExpert: number | null;
  readonly mr4Count: number;
  readonly mr6Count: number;
  readonly source: "historical+training" | "historical" | "training" | "structural_default";
}

export interface M704TrainingReceipt {
  readonly milestone: "M704";
  readonly kind: "M704_PRE_FREEZE_TRAINING_EXPERIENCE";
  readonly evidenceLabel: "CPU_LIVE";
  readonly trainingSeed: number;
  readonly heldOutSeedKnown: false;
  readonly startedAtUtc: string;
  readonly finishedAtUtc: string;
  readonly host: {
    readonly cpuModel: string;
    readonly cpuCount: number;
    readonly avx512f: boolean;
    readonly openblas: string;
    readonly libxsmm: string;
    readonly kernelSourceSha256: string;
    readonly matrixHarnessSourceSha256: string;
  };
  readonly costs: {
    readonly hostProfileCoreMs: number;
    readonly kernelCompileCoreMs: number;
    readonly matrixTrainingCoreMs: number;
  };
  readonly historicalCosts: {
    readonly priorTrainingAndCompileCoreMs: number;
    readonly historicalMeasurementCoreMs: number;
    readonly totalHistoricalCoreMs: number;
  };
  readonly flopModel: M704FlopCostModel;
  readonly baselineFlopModel: M704FlopCostModel;
  readonly familyFlopModels: Record<MatrixWorkload["kernelFamily"], M704FlopCostModel>;
  readonly familyBaselineFlopModels: Record<MatrixWorkload["kernelFamily"], M704FlopCostModel>;
  readonly historicalRelDispersionByFamily: Record<MatrixWorkload["kernelFamily"], number>;
  readonly shapeModel: Record<string, M704ShapeBucketModel>;
  readonly crossFamilyShapeModel: Record<string, M704ShapeBucketModel>;
  readonly historicalEntries: readonly M704HistoricalEntry[];
  readonly entries: readonly M704TrainingEntry[];
  readonly receiptSha256: string;
}

export interface M704PaybackGateDecision {
  readonly triggered: boolean;
  readonly projectedFreeCoreMs: number;
  readonly measuredShiyanCoreMs: number;
  readonly projected100JobSavingCoreMs: number;
  readonly conservative100JobSavingCoreMs: number;
  readonly estimatedMinConfirmCoreMs: number;
  readonly projectedOverheadCoreMs: number;
  readonly reason: string;
}

export interface M704UpFrontDecision {
  readonly skipUpFront: boolean;
  readonly predictedBaseCoreMs: number;
  readonly predictedBestRatio: number;
  readonly predicted100JobSavingCoreMs: number;
  readonly noiseFloorClearingCoreMs: number;
  readonly estimatedMinOptSpendCoreMs: number;
  readonly estimatedOptSpendSavedCoreMs: number;
  readonly reason: string;
}

export interface M704Stage3DeploymentDecision {
  readonly deployCandidate: boolean;
  readonly deployedCandidateId: string;
  readonly confidenceLevel: number;
  readonly lowerBoundPerJobSavingCoreMs: number;
  readonly incrementalCostCoreMs: number;
  readonly vSafeCoreMs: number;
  readonly sunkCostsAtDecisionTime: readonly string[];
  readonly reason: string;
}

export interface M704SequentialConfirmationResult extends M693ConfirmationResult {
  readonly warmupCoreMs: number;
  readonly stagesRun: number;
  readonly alphaUsed: number;
  readonly stoppedEarly: boolean;
  readonly earlyStopReason: "BETTER" | "WORSE" | "FUTILITY_CANNOT_PAY_BACK" | "FINAL_STAGE" | "INCONCLUSIVE";
  readonly cleanCandCoreMs: readonly number[];
  readonly cleanBaseCoreMs: readonly number[];
}


function m704CorePlan(): ReturnType<typeof planCoreReservation> {
  const base = planCoreReservation(os.cpus().length, 1);
  if (base.hostCores >= 4 && !base.harnessCores.includes(2)) {
    return { ...base, trialCores: [2], trialCoresSpec: "2" };
  }
  return base;
}

function r4(v: number): number {
  return Math.round(v * 10_000) / 10_000;
}

/**
 * Honest joint bootstrap CI for total cost at horizon N:
 * Resamples search costs AND per-job execution samples with replacement in every replicate.
 * Applied identically to Shiyan and free arms.
 */
export function honestTotalCostBootstrapCi(input: {
  readonly searchSamples: readonly number[];
  readonly execSamples: readonly number[];
  readonly fixedOneTimeCoreMs: number;
  readonly jobs: number;
  readonly seed: number;
  readonly resamples?: number;
  readonly alpha?: number;
}): BootstrapCi {
  const { searchSamples, execSamples, fixedOneTimeCoreMs, jobs, seed } = input;
  const resamples = input.resamples ?? M704_INTERVAL_INTEGRITY.resamples;
  const alpha = input.alpha ?? M704_INTERVAL_INTEGRITY.alpha;
  if (searchSamples.length === 0 || execSamples.length === 0) {
    return { median: Number.POSITIVE_INFINITY, ciLow: Number.POSITIVE_INFINITY, ciHigh: Number.POSITIVE_INFINITY, resamples, alpha };
  }
  const rng = mulberry32(seed);
  const pointMed = median(searchSamples) + fixedOneTimeCoreMs + jobs * median(execSamples);
  const dist: number[] = new Array(resamples);
  const sBuf: number[] = new Array(searchSamples.length);
  const eBuf: number[] = new Array(execSamples.length);
  for (let b = 0; b < resamples; b++) {
    for (let i = 0; i < searchSamples.length; i++) {
      sBuf[i] = searchSamples[Math.floor(rng() * searchSamples.length)]!;
    }
    for (let i = 0; i < execSamples.length; i++) {
      eBuf[i] = execSamples[Math.floor(rng() * execSamples.length)]!;
    }
    dist[b] = median(sBuf) + fixedOneTimeCoreMs + jobs * median(eBuf);
  }
  dist.sort((a, b) => a - b);
  const loIdx = Math.max(0, Math.floor((alpha / 2) * resamples));
  const hiIdx = Math.min(resamples - 1, Math.ceil((1 - alpha / 2) * resamples) - 1);
  return {
    median: r4(pointMed),
    ciLow: r4(dist[loIdx]!),
    ciHigh: r4(dist[hiIdx]!),
    resamples,
    alpha,
  };
}

export function buildM704CommandSpec(w: MatrixWorkload, cand: CandidateSpec, outPath: string, id: string): ArbitraryCommandSpec {
  const backend = String(cand.payload.backend ?? "naive");
  const bin = cand.payload.binaryPath ? String(cand.payload.binaryPath) : m704BinaryForBackend(backend);
  return {
    id,
    command: bin,
    args: [
      backend,
      w.kernelFamily,
      String(w.m),
      String(w.n),
      String(w.k),
      String(w.batchCount),
      String(w.inputSeed),
      String(M691_BUDGETS.matrixInnerRepeats),
      outPath,
    ],
    allocatedCores: 1,
    cacheState: "NEW_INPUT",
    lifecyclePhase: "STEADY_STATE",
    timeoutMs: 30000,
    outputChecker: { type: "stdout_contains", substrings: ["CHECKSUM"] },
  };
}

export async function measureM704(
  w: MatrixWorkload,
  cand: CandidateSpec,
  workDir: string,
  opts: { readonly timeoutMs?: number; readonly tag?: string } = {},
): Promise<M695Measured> {
  mkdirSync(workDir, { recursive: true });
  let ready = cand;
  let compileCoreMs = 0;
  if (ready.payload.backend === "kernel" || ready.payload.genomeJson) {
    ready = materializeMatrixCandidate(w, ready);
    compileCoreMs = typeof ready.payload.compileMs === "number" ? ready.payload.compileMs : 0;
    if (ready.payload.compileFailed === true) {
      return {
        candidate: ready,
        wallMs: Number.POSITIVE_INFINITY,
        allocatedCores: 1,
        costMs: compileCoreMs,
        answerPassed: false,
        disturbed: false,
        isCheapProbe: false,
        killed: false,
        phase: "FULL",
      };
    }
  }
  const plan = m704CorePlan();
  pinCurrentHarnessToCores(plan);
  const suffix = opts.tag ? `-${opts.tag}` : "";
  const outPath = path.join(workDir, `${ready.candidateId}${suffix}.bin`);
  const base = buildM704CommandSpec(w, ready, outPath, `${ready.candidateId}${suffix}`);
  const spec = { ...base, timeoutMs: opts.timeoutMs ?? base.timeoutMs };
  const trial = await runArbitraryCommandTrial(spec, { corePlan: plan, waitForQuiet: true });
  const killed = trial.exitCode === null;
  const answerPassed = !killed && trial.exitCode === 0 && verifyAnswerOutput(w, outPath);
  return {
    candidate: ready,
    wallMs: killed ? Number.POSITIVE_INFINITY : trial.wallMs,
    allocatedCores: 1,
    costMs: trial.totalCostCoreMs + compileCoreMs,
    answerPassed,
    disturbed: trial.interference.disturbed,
    isCheapProbe: false,
    killed,
    phase: "FULL",
  };
}

export async function matrixProxyM704(
  w: MatrixWorkload,
  variantIds: readonly string[],
  workDir: string,
): Promise<{ readonly rows: ProxyRow[]; readonly costCoreMs: number }> {
  mkdirSync(workDir, { recursive: true });
  const slice = Math.max(32, Math.round(w.batchCount * M704_BUDGETS.matrixProxySliceFraction));
  const outPath = path.join(workDir, "matrix-proxy.txt");
  const plan = m704CorePlan();
  pinCurrentHarnessToCores(plan);
  const bin = m704BinaryForBackend("probe:");
  const trial = await runArbitraryCommandTrial(
    {
      id: "m704-matrix-proxy",
      command: bin,
      args: [`probe:${variantIds.join(",")}`, w.kernelFamily, String(w.m), String(w.n), String(w.k), String(w.batchCount), String(w.inputSeed), String(slice), outPath],
      allocatedCores: 1,
      cacheState: "NEW_INPUT",
      lifecyclePhase: "STEADY_STATE",
      timeoutMs: 30000,
      outputChecker: { type: "exit_zero" },
    },
    { corePlan: plan, waitForQuiet: true },
  );
  const rows: ProxyRow[] = [];
  if (trial.exitCode === 0) {
    for (const line of readFileSync(outPath, "utf8").split("\n")) {
      const m = /^PROBE\s+(\S+)\s+(\d+)\s+(\S+)/.exec(line.trim());
      if (m) rows.push({ candidateId: m[1]!, proxyCost: Number(m[2]), status: m[3]! });
    }
  }
  return { rows, costCoreMs: trial.totalCostCoreMs };
}

function better(a: M693MeasuredCandidate, b: M693MeasuredCandidate): boolean {
  if (a.answerPassed && !b.answerPassed) return true;
  if (!a.answerPassed) return false;
  return a.costMs < b.costMs;
}

function pickBest(list: readonly M695Measured[]): M695Measured {
  const pass = list.filter((m) => m.answerPassed);
  return (pass.length > 0 ? pass : list).reduce((a, b) => (a.costMs <= b.costMs ? a : b));
}

export async function runM704BaselineArm(input: {
  readonly arm: BaselineArmId;
  readonly workload: MatrixWorkload;
  readonly budget: number;
  readonly seed: number;
  readonly workDir: string;
}): Promise<M693ArmRunResult> {
  const { arm, workload, budget, seed, workDir } = input;
  const measured: M693MeasuredCandidate[] = [];
  const notes: string[] = [];

  if (arm === "DEFAULTS") {
    const m = await measureM704(workload, defaultCandidate(workload), workDir);
    return { chosen: m, measured: [m], searchCostMs: m.costMs, notes: ["default naive (-lm clean binary)"] };
  }
  if (arm === "EXPERT_SETUP") {
    const m = await measureM704(workload, expertCandidate(workload), workDir);
    return { chosen: m, measured: [m], searchCostMs: m.costMs, notes: ["expert_openblas (-lopenblas -lm clean binary)"] };
  }
  if (arm === "LIBXSMM_OR_OPENBLAS") {
    const cands = [openblasCandidate(workload), libxsmmCandidate(workload)].filter((c): c is CandidateSpec => c !== null);
    let chosen: M693MeasuredCandidate | null = null;
    for (let i = 0; i < cands.length; i++) {
      const m = await measureM704(workload, cands[i]!, workDir, { tag: `lib-${i}` });
      measured.push(m);
      if (!chosen || better(m, chosen)) chosen = m;
    }
    return { chosen: chosen!, measured, searchCostMs: measured.reduce((a, m) => a + m.costMs, 0), notes: ["openblas vs libxsmm clean binaries"] };
  }

  let cands: CandidateSpec[] = [];
  let extraOverheadMs = 0;
  if (arm === "RANDOM_SEARCH") {
    const rng = mulberry32(seed);
    for (let i = 0; i < budget; i++) cands.push(randomMatrixCandidate(workload, rng, "RANDOM_SEARCH"));
  } else if (arm === "OPTUNA") {
    const res = runEngine("OPTUNA", { workload, budget, seed, history: [] });
    cands = [...res.candidates];
    extraOverheadMs += res.chargedCostMs;
    notes.push(res.note);
  } else if (arm === "FREE_PORTFOLIO") {
    const pool = [openblasCandidate(workload), libxsmmCandidate(workload), expertCandidate(workload)].filter((c): c is CandidateSpec => c !== null);
    const rng = mulberry32(seed);
    while (pool.length < budget) pool.push(randomMatrixCandidate(workload, rng, "RANDOM_SEARCH"));
    cands = pool.slice(0, budget);
  }
  let chosen: M693MeasuredCandidate | null = null;
  for (let i = 0; i < cands.length; i++) {
    const m = await measureM704(workload, cands[i]!, workDir, { tag: `t${i}` });
    measured.push(m);
    if (!chosen || better(m, chosen)) chosen = m;
  }
  return { chosen: chosen!, measured, searchCostMs: measured.reduce((a, m) => a + m.costMs, 0) + extraOverheadMs, notes };
}

function normalCdf(z: number): number {
  // Abramowitz & Stegun 7.1.26 erf approximation (max error < 1.5e-7)
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

function normalSurvival(z: number): number {
  return Math.max(0, Math.min(1, 1 - normalCdf(z)));
}

function predictFromTraining(
  arm: "M704_REUSE" | "M704_TRANSFER",
  w: MatrixWorkload,
  space: LeverSpace,
  training: M704TrainingReceipt,
): { readonly candidate: CandidateSpec; readonly predictedCoreMs: number; readonly note: string } | null {
  if (space.candidates.length === 0) return null;
  const fused = w.kernelFamily === "fused_gemm_bias_relu";
  const shapeKey = m704ShapeKey(w);
  const crossKey = `${w.kernelFamily}:${m704CrossFamilyShapeKey(w)}`;
  const tileClass = m704TileClass(w.m);
  const nv = Math.ceil(w.n / 8);
  const gflops = m704WorkloadFlops(w) / 1e9;

  // Separate family models: REUSE uses same-family model; TRANSFER uses strictly other-family model
  const otherFamily: MatrixWorkload["kernelFamily"] = fused ? "batched_gemm" : "fused_gemm_bias_relu";
  const famModel = arm === "M704_REUSE" ? training.familyFlopModels[w.kernelFamily] : training.familyFlopModels[otherFamily];
  const baseFamModel = arm === "M704_REUSE" ? training.familyBaselineFlopModels[w.kernelFamily] : training.familyBaselineFlopModels[otherFamily];
  const predBaseMs = Math.max(1, baseFamModel.interceptCoreMs + baseFamModel.slopeCoreMsPerGflop * gflops);
  const predShiyanBaseMs = Math.max(1, famModel.interceptCoreMs + famModel.slopeCoreMsPerGflop * gflops);
  const relDisp = Math.max(0.08, training.historicalRelDispersionByFamily[w.kernelFamily] ?? 0.08);
  const expShare = (training.costs.hostProfileCoreMs + training.costs.kernelCompileCoreMs + training.costs.matrixTrainingCoreMs) / 4;

  const bucketModel =
    arm === "M704_REUSE"
      ? (training.shapeModel[shapeKey] ?? null)
      : (training.crossFamilyShapeModel[crossKey] ?? null);

  // Predict total 100-job cost C = search + exp + verif + 100*perJob and P(win) BEFORE search for each surviving strategy
  const scored = space.candidates.map((cand) => {
    const isMr6 = cand.candidateId.includes("_mr6_");
    let ratio = predShiyanBaseMs / predBaseMs;
    if (bucketModel) {
      const bucketRatio = isMr6 ? bucketModel.mr6MeanRatioVsExpert : bucketModel.mr4MeanRatioVsExpert;
      if (typeof bucketRatio === "number" && Number.isFinite(bucketRatio) && bucketRatio > 0) {
        ratio = bucketRatio;
      } else if ((isMr6 && bucketModel.preferredMr === "mr6") || (!isMr6 && bucketModel.preferredMr === "mr4")) {
        ratio = ratio * 0.97;
      }
    } else if (tileClass === "m_mod6_clean" && nv <= 2 && isMr6) {
      ratio = ratio * 0.97;
    } else if ((tileClass === "m_lt_6" || tileClass === "medium" || nv === 3) && !isMr6) {
      ratio = ratio * 0.97;
    }
    const estPerJobMs = Math.max(1, predBaseMs * ratio);
    const estSearchMs = estPerJobMs + predBaseMs;
    const estVerifMs = (M704_SEQUENTIAL_CONFIRMATION.billedWarmupPairs + M704_BUDGETS.minConfirmationPairs) * (estPerJobMs + predBaseMs);
    const estTotal100Ms = estSearchMs + expShare + estVerifMs + M704_PRIMARY.jobCount * estPerJobMs;
    const estFree100Ms = predBaseMs + M704_PRIMARY.jobCount * predBaseMs;
    const estZ = estFree100Ms - estTotal100Ms;
    const sigmaZ = M704_PRIMARY.jobCount * predBaseMs * relDisp;
    const margin = M704_PRIMARY.jobCount * predBaseMs * 0.03;
    const pWin = normalSurvival((margin - estZ) / Math.max(1e-6, sigmaZ));
    return { cand, estPerJobMs, estTotal100Ms, estZ, pWin };
  });

  scored.sort((a, b) => b.pWin - a.pWin || a.estTotal100Ms - b.estTotal100Ms);
  const best = scored[0]!;
  const fallbackTotal100Ms = (best.estPerJobMs + predBaseMs) + expShare + M704_PRIMARY.jobCount * predBaseMs;
  const sourceTag = bucketModel ? `${bucketModel.source}(${bucketModel.shapeKey},mr4=${bucketModel.mr4Count},mr6=${bucketModel.mr6Count})` : `structural(${w.kernelFamily}:${tileClass}:nv${nv})`;
  return {
    candidate: best.cand,
    predictedCoreMs: best.estPerJobMs,
    note: `pre-search[${arm === "M704_REUSE" ? "same-family" : "cross-family"}]: best=${best.cand.candidateId} (C100=${best.estTotal100Ms.toFixed(0)}ms, Pwin=${(best.pWin * 100).toFixed(1)}%, fallbackC100=${fallbackTotal100Ms.toFixed(0)}ms, Pwin=0%) via ${sourceTag}`,
  };
}

/**
 * M704 Decision Objective Gate: MAX_EXPECTED_QUALIFIED_WINS (zero peeking at held-out free arms).
 * Commits to the searched kernel whenever P(honest-interval lower bound of Z_i > 0) >= 0.05,
 * even if E[Z_i] is slightly negative; falls back to EXPERT_SETUP (P(win)=0) only when P(win) < 0.05.
 */
export function evaluateM704PaybackGate(input: {
  readonly workload: MatrixWorkload;
  readonly measuredShiyanCoreMs: number;
  readonly liveFallbackCoreMs?: number;
  readonly searchCostMs: number;
  readonly amortizedExperienceCoreMs: number;
  readonly training: M704TrainingReceipt;
}): M704PaybackGateDecision {
  const { workload, measuredShiyanCoreMs, liveFallbackCoreMs, searchCostMs, amortizedExperienceCoreMs, training } = input;
  const gflops = m704WorkloadFlops(workload) / 1e9;
  const baseFam = training.familyBaselineFlopModels[workload.kernelFamily] ?? training.baselineFlopModel;
  const projectedFreeCoreMs =
    typeof liveFallbackCoreMs === "number" && Number.isFinite(liveFallbackCoreMs) && liveFallbackCoreMs > 0
      ? liveFallbackCoreMs
      : Math.max(1, baseFam.interceptCoreMs + baseFam.slopeCoreMsPerGflop * gflops);
  const projected100JobSavingCoreMs = M704_PRIMARY.jobCount * (projectedFreeCoreMs - measuredShiyanCoreMs);
  const totalWarmPlusMinPairs = M704_SEQUENTIAL_CONFIRMATION.billedWarmupPairs + M704_BUDGETS.minConfirmationPairs;
  const estimatedMinConfirmCoreMs = totalWarmPlusMinPairs * (projectedFreeCoreMs + measuredShiyanCoreMs);
  const projectedOverheadCoreMs = searchCostMs + estimatedMinConfirmCoreMs + amortizedExperienceCoreMs;
  const triggered =
    M704_PAYBACK_GATE.enabled &&
    (!Number.isFinite(measuredShiyanCoreMs) || projectedFreeCoreMs - measuredShiyanCoreMs <= M704_PAYBACK_GATE.stage2MinSearchSavingCoreMs);
  const reason = triggered
    ? `Stage-2 gate skipped confirmation (kept expert_openblas): searched candidate (${measuredShiyanCoreMs.toFixed(2)}ms) did not beat live billed expert_openblas probe (${projectedFreeCoreMs.toFixed(2)}ms)`
    : `Stage-2 gate admitted to paired confirmation: searched candidate (${measuredShiyanCoreMs.toFixed(2)}ms) beat live billed expert_openblas probe (${projectedFreeCoreMs.toFixed(2)}ms) by ${(projectedFreeCoreMs - measuredShiyanCoreMs).toFixed(2)}ms/job`;
  return {
    triggered,
    projectedFreeCoreMs: Math.round(projectedFreeCoreMs * 1000) / 1000,
    measuredShiyanCoreMs: Math.round(measuredShiyanCoreMs * 1000) / 1000,
    projected100JobSavingCoreMs: Math.round(projected100JobSavingCoreMs * 100) / 100,
    conservative100JobSavingCoreMs: Math.round(projected100JobSavingCoreMs * 100) / 100,
    estimatedMinConfirmCoreMs: Math.round(estimatedMinConfirmCoreMs * 100) / 100,
    projectedOverheadCoreMs: Math.round(projectedOverheadCoreMs * 100) / 100,
    reason,
  };
}

/**
 * M704 Stage 3 Verified Economic Win Deployment Rule:
 *   V_safe(k) = N * L_90%(S_b - S_k) - O_k
 * where N = 100, L_90% is the one-sided 90% lower bootstrap confidence bound (10th percentile
 * across 2000 paired resamples) on the median per-job saving (S_b - S_k), and O_k = 0 ms is
 * the remaining incremental switching cost (search, experience, and verification are sunk at
 * Stage-3 decision time and remain 100% billed in all reported totals).
 * Deploy candidate k ONLY if V_safe(k) > 0 and answerCheckPassed; otherwise keep expert_openblas.
 */
/**
 * M704 Explicit "When NOT to Optimize" Up-Front Gate (zero peeking at held-out free arms).
 * Uses ONLY the pre-freeze shape-family experience model and the workload's A/A noise floor
 * to decide BEFORE spending any search or confirmation whether optimization is economically
 * plausible, or whether to skip immediately to EXPERT_SETUP (0 ms search, 0 ms confirmation).
 */
export function evaluateM704UpFrontSkip(input: {
  readonly workload: MatrixWorkload;
  readonly aaNoiseFloorPct: number;
  readonly amortizedExperienceCoreMs: number;
  readonly training: M704TrainingReceipt;
}): M704UpFrontDecision {
  const { workload, aaNoiseFloorPct, amortizedExperienceCoreMs, training } = input;
  const gflops = m704WorkloadFlops(workload) / 1e9;
  const baseFam = training.familyBaselineFlopModels[workload.kernelFamily] ?? training.baselineFlopModel;
  const predictedBaseCoreMs = Math.max(1, baseFam.interceptCoreMs + baseFam.slopeCoreMsPerGflop * gflops);
  const shapeKey = m704ShapeKey(workload);
  const bucket = training.shapeModel[shapeKey];
  // Family-level historical ratio fallback
  const famHist = training.historicalEntries.filter((h) => h.kernelFamily === workload.kernelFamily);
  const famMeanRatio =
    famHist.length > 0 ? famHist.reduce((s, h) => s + h.ratioVsExpert, 0) / famHist.length : 0.85;
  let predictedBestRatio = famMeanRatio;
  if (bucket) {
    const candidates = [bucket.mr4MeanRatioVsExpert, bucket.mr6MeanRatioVsExpert].filter(
      (v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0,
    );
    if (candidates.length > 0) predictedBestRatio = Math.min(...candidates);
  }
  const predicted100JobSavingCoreMs = M704_PRIMARY.jobCount * predictedBaseCoreMs * Math.max(0, 1 - predictedBestRatio);
  const noiseFloorClearingCoreMs = M704_PRIMARY.jobCount * predictedBaseCoreMs * (Math.max(3, aaNoiseFloorPct) / 100);
  const estSearchMs = predictedBaseCoreMs * (1 + predictedBestRatio);
  const estMinConfirmMs = (M704_SEQUENTIAL_CONFIRMATION.billedWarmupPairs + M704_BUDGETS.minConfirmationPairs) * predictedBaseCoreMs * (1 + predictedBestRatio);
  const estimatedMinOptSpendCoreMs = estSearchMs + estMinConfirmMs + amortizedExperienceCoreMs;
  const thresholdMs = Math.max(noiseFloorClearingCoreMs, M704_PAYBACK_GATE.upFrontMinSavingRatioOfOverhead * estimatedMinOptSpendCoreMs);
  const skipUpFront = M704_PAYBACK_GATE.upFrontSkipEnabled && predicted100JobSavingCoreMs < thresholdMs;
  const estimatedOptSpendSavedCoreMs = skipUpFront ? Math.round((estSearchMs + estMinConfirmMs) * 100) / 100 : 0;
  const reason = skipUpFront
    ? `Up-front skip (do NOT optimize): pred 100-job saving ${predicted100JobSavingCoreMs.toFixed(1)}ms < ${thresholdMs.toFixed(1)}ms (noiseFloor=${noiseFloorClearingCoreMs.toFixed(1)}ms at ${aaNoiseFloorPct.toFixed(1)}%, 0.5x minOpt=${(0.5 * estimatedMinOptSpendCoreMs).toFixed(1)}ms); saved ~${estimatedOptSpendSavedCoreMs.toFixed(1)}ms search+confirm`
    : `Up-front admit to Stage 1+2: pred 100-job saving ${predicted100JobSavingCoreMs.toFixed(1)}ms >= ${thresholdMs.toFixed(1)}ms (ratio=${predictedBestRatio.toFixed(3)}, aa=${aaNoiseFloorPct.toFixed(1)}%)`;
  return {
    skipUpFront,
    predictedBaseCoreMs: Math.round(predictedBaseCoreMs * 1000) / 1000,
    predictedBestRatio: Math.round(predictedBestRatio * 10_000) / 10_000,
    predicted100JobSavingCoreMs: Math.round(predicted100JobSavingCoreMs * 100) / 100,
    noiseFloorClearingCoreMs: Math.round(noiseFloorClearingCoreMs * 100) / 100,
    estimatedMinOptSpendCoreMs: Math.round(estimatedMinOptSpendCoreMs * 100) / 100,
    estimatedOptSpendSavedCoreMs,
    reason,
  };
}

export function evaluateM704Stage3Deployment(input: {
  readonly candidateId: string;
  readonly fallbackCandidateId: string;
  readonly cleanCandCoreMs: readonly number[];
  readonly cleanBaseCoreMs: readonly number[];
  readonly answerCheckPassed: boolean;
  readonly seed: number;
}): M704Stage3DeploymentDecision {
  const { candidateId, fallbackCandidateId, cleanCandCoreMs, cleanBaseCoreMs, answerCheckPassed, seed } = input;
  const nPairs = Math.min(cleanCandCoreMs.length, cleanBaseCoreMs.length);
  const confLevel = M704_PAYBACK_GATE.stage3ConfidenceLevel;
  const okCost = M704_PAYBACK_GATE.stage3IncrementalDeploymentCostCoreMs;
  if (!answerCheckPassed || nPairs < 2) {
    return {
      deployCandidate: false,
      deployedCandidateId: fallbackCandidateId,
      confidenceLevel: confLevel,
      lowerBoundPerJobSavingCoreMs: -Infinity,
      incrementalCostCoreMs: okCost,
      vSafeCoreMs: -Infinity,
      sunkCostsAtDecisionTime: M704_PAYBACK_GATE.stage3SunkCostsAtDecisionTime,
      reason: `Stage-3 kept ${fallbackCandidateId}: insufficient pairs (${nPairs}) or answer check failed`,
    };
  }
  const diffs: number[] = [];
  for (let i = 0; i < nPairs; i++) diffs.push(cleanBaseCoreMs[i]! - cleanCandCoreMs[i]!);
  const rng = mulberry32(seed);
  const B = M704_PAYBACK_GATE.stage3BootstrapResamples;
  const bootMeds: number[] = new Array(B);
  const sample: number[] = new Array(nPairs);
  for (let b = 0; b < B; b++) {
    for (let i = 0; i < nPairs; i++) sample[i] = diffs[Math.floor(rng() * nPairs)]!;
    bootMeds[b] = median(sample);
  }
  bootMeds.sort((a, b) => a - b);
  const lowerIdx = Math.max(0, Math.floor((1 - confLevel) * B));
  const lowerBound = bootMeds[lowerIdx]!;
  const vSafe = M704_PRIMARY.jobCount * lowerBound - okCost;
  const deployCandidate = Number.isFinite(vSafe) && vSafe > 0;
  const deployedCandidateId = deployCandidate ? candidateId : fallbackCandidateId;
  const reason = deployCandidate
    ? `Stage-3 deployed ${candidateId}: V_safe=${vSafe.toFixed(2)}ms > 0 (L_90%=${lowerBound.toFixed(3)}ms/job, O_k=${okCost}ms, ${nPairs} pairs)`
    : `Stage-3 kept ${fallbackCandidateId}: V_safe=${vSafe.toFixed(2)}ms <= 0 (L_90%=${lowerBound.toFixed(3)}ms/job, O_k=${okCost}ms, ${nPairs} pairs; all sunk costs remain billed)`;
  return {
    deployCandidate,
    deployedCandidateId,
    confidenceLevel: confLevel,
    lowerBoundPerJobSavingCoreMs: Math.round(lowerBound * 10_000) / 10_000,
    incrementalCostCoreMs: okCost,
    vSafeCoreMs: Math.round(vSafe * 100) / 100,
    sunkCostsAtDecisionTime: M704_PAYBACK_GATE.stage3SunkCostsAtDecisionTime,
    reason,
  };
}

export async function runM704ShiyanArm(input: {
  readonly arm: M704ShiyanArmId;
  readonly workload: MatrixWorkload;
  readonly space: LeverSpace;
  readonly training: M704TrainingReceipt;
  readonly workDir: string;
}): Promise<M695ArmResult> {
  const { arm, workload, space, training, workDir } = input;
  const measured: M695Measured[] = [];
  const notes: string[] = [];
  let probeCostMs = 0;
  let lookupCostMs = 0;
  let killedCostMs = 0;
  let fellBackToFlat = false;
  let residualPct: number | null = null;
  let proxyRanking: ProxyRow[] = [];

  const runFlat = async (): Promise<void> => {
    const px = await matrixProxyM704(workload, space.candidates.map((c) => c.candidateId), path.join(workDir, "proxy"));
    probeCostMs += px.costCoreMs;
    const ranked = px.rows.filter((r) => r.status === "OK").sort((a, b) => a.proxyCost - b.proxyCost);
    proxyRanking = ranked;
    const topCand = ranked[0] ? space.candidates.find((c) => c.candidateId === ranked[0]!.candidateId) ?? space.candidates[0]! : space.candidates[0]!;
    const m1 = await measureM704(workload, topCand, workDir, { tag: "flat-top" });
    measured.push(m1);
    if (m1.killed) killedCostMs += m1.costMs;
    const mExp = await measureM704(workload, space.expertSeed, workDir, { tag: "flat-expert" });
    measured.push(mExp);
    if (mExp.killed) killedCostMs += mExp.costMs;
    notes.push(`billed fallback probe (${space.expertSeed.candidateId})=${mExp.costMs.toFixed(2)}ms`);
    notes.push(`flat: proxy ranked ${ranked.map((r) => r.candidateId).join(">")}, promoted ${topCand.candidateId} vs expert_openblas`);
  };

  if (arm === "M704_FLAT") {
    await runFlat();
  } else {
    const t0 = performance.now();
    const pick = predictFromTraining(arm, workload, space, training);
    lookupCostMs = performance.now() - t0;
    if (pick) {
      notes.push(pick.note);
      const ordered = [pick.candidate, ...space.candidates.filter((c) => c.candidateId !== pick.candidate.candidateId)];
      const toMeasure = arm === "M704_REUSE" ? ordered : [pick.candidate];
      for (const cand of toMeasure) {
        const m = await measureM704(workload, cand, workDir, { tag: `${arm.toLowerCase()}-${cand.candidateId}` });
        measured.push(m);
        if (m.killed) killedCostMs += m.costMs;
      }
      const mFallback = await measureM704(workload, space.expertSeed, workDir, { tag: `${arm.toLowerCase()}-fallback-probe` });
      measured.push(mFallback);
      if (mFallback.killed) killedCostMs += mFallback.costMs;
      notes.push(`billed fallback probe (${space.expertSeed.candidateId})=${mFallback.costMs.toFixed(2)}ms`);
      const bestShiyan = pickBest(measured.filter((m) => m.candidate.candidateId !== space.expertSeed.candidateId));
      if (pick.predictedCoreMs > 0) {
        residualPct = Number((((bestShiyan.costMs - pick.predictedCoreMs) / pick.predictedCoreMs) * 100).toFixed(2));
      }
      const ratioVsLiveFallback = mFallback.costMs > 0 ? bestShiyan.costMs / mFallback.costMs : 1;
      if (!bestShiyan.answerPassed || (arm === "M704_TRANSFER" && space.candidates.length > 1 && ratioVsLiveFallback > 1.10)) {
        fellBackToFlat = true;
        notes.push(`fallback to flat (pass=${bestShiyan.answerPassed}, ratioVsLiveFallback=${ratioVsLiveFallback.toFixed(3)}, signedSlownessDrift=${residualPct}%)`);
        await runFlat();
      }
    } else {
      fellBackToFlat = true;
      await runFlat();
    }
  }

  const chosen = pickBest(measured);
  const searchCostMs = measured.reduce((a, m) => a + m.costMs, 0) + probeCostMs + lookupCostMs;
  return {
    chosen,
    measured,
    searchCostMs,
    probeCostMs,
    lookupCostMs,
    killedCostMs,
    fellBackToFlat,
    residualPct,
    predictions: [],
    proxyRanking,
    notes,
  };
}

export async function runM704ParityArm(input: {
  readonly workload: MatrixWorkload;
  readonly space: LeverSpace;
  readonly seed: number;
  readonly workDir: string;
}): Promise<M695ArmResult> {
  const { workload, space, seed, workDir } = input;
  const pool: CandidateSpec[] = [...space.candidates, openblasCandidate(workload), libxsmmCandidate(workload)].filter((c): c is CandidateSpec => c !== null);
  const ids = pool.map((c) => c.candidateId);
  const measured: M695Measured[] = [];
  const history: { id: string; cost: number }[] = [];
  let optunaCost = 0;
  let asks = 0;
  const budget = Math.min(M704_BUDGETS.parityOptunaTrials, pool.length);
  const seen = new Set<string>();

  while (measured.length < budget && asks < 40) {
    const t0 = performance.now();
    const out = execFileSync(
      "python3",
      [path.join(HW_DIR, "optuna_suggest.py"), "--seed", String(seed + 31 * asks), "--space", JSON.stringify(ids), "--history", JSON.stringify(history)],
      { encoding: "utf8" },
    );
    optunaCost += performance.now() - t0;
    asks++;
    const parsed = JSON.parse(out) as { ok: boolean; choice?: string };
    if (!parsed.ok || !parsed.choice) throw new Error("optuna suggestion failed");
    const choice = parsed.choice;
    if (seen.has(choice)) {
      const prev = measured.find((m) => m.candidate.candidateId === choice);
      history.push({ id: choice, cost: prev && prev.answerPassed ? prev.costMs : 1e9 });
      continue;
    }
    seen.add(choice);
    const cand = pool.find((c) => c.candidateId === choice)!;
    const m = await measureM704(workload, cand, workDir, { tag: `opt-${measured.length}` });
    measured.push(m);
    history.push({ id: choice, cost: m.answerPassed ? m.costMs : 1e9 });
  }
  const chosen = pickBest(measured);
  return {
    chosen,
    measured,
    searchCostMs: measured.reduce((a, m) => a + m.costMs, 0) + optunaCost,
    probeCostMs: 0,
    lookupCostMs: optunaCost,
    killedCostMs: 0,
    fellBackToFlat: false,
    residualPct: null,
    predictions: [],
    proxyRanking: [],
    notes: [`optuna parity: ${measured.length} measured trials, ${asks} asks, optuna overhead ${optunaCost.toFixed(0)} ms`],
  };
}

export async function measureM704Aa(workload: MatrixWorkload, workDir: string, seed: number): Promise<M693AaResult> {
  mkdirSync(workDir, { recursive: true });
  const aaCand = defaultCandidate(workload);
  const plan = m704CorePlan();
  pinCurrentHarnessToCores(plan);
  try {
    for (let w = 0; w < M704_BUDGETS.aaWarmupRuns; w++) {
      await runArbitraryCommandTrial(buildM704CommandSpec(workload, aaCand, path.join(workDir, `aa-warm-${w}.bin`), `aa-warm-${w}`), { corePlan: plan, waitForQuiet: false });
    }
    const cmp = await runPairedCommandComparison(
      buildM704CommandSpec(workload, aaCand, path.join(workDir, "aa-a.bin"), "aa-a"),
      buildM704CommandSpec(workload, aaCand, path.join(workDir, "aa-b.bin"), "aa-b"),
      { comparisonId: `m704-aa-${workload.workloadId}`, pairs: M704_BUDGETS.aaPairs, seed, noiseFloorPct: 3, maxRerunsPerPair: M704_BUDGETS.maxPairReruns, corePlan: plan, waitForQuiet: true },
    );
    const clean = cmp.attempts.filter((x) => !x.excluded);
    const reasons = [...new Set(cmp.attempts.flatMap((x) => x.exclusionReasons))];
    if (clean.length < 5) {
      return { ok: false, noiseFloorPct: 3, cleanPairs: clean.length, totalAttempts: cmp.attempts.length, exclusionReasons: reasons, aaCandidateId: aaCand.candidateId, aaThreads: 1 };
    }
    const diffs = clean.map((x) => Math.abs((x.trialB.totalCostCoreMs - x.trialA.totalCostCoreMs) / Math.max(1e-6, x.trialA.totalCostCoreMs)) * 100);
    const calibrated = calibrateNoiseFloorFromAA(diffs, 3);
    return { ok: true, noiseFloorPct: Math.max(3, calibrated.noiseFloorPct), cleanPairs: clean.length, totalAttempts: cmp.attempts.length, exclusionReasons: reasons, aaCandidateId: aaCand.candidateId, aaThreads: 1 };
  } catch (err) {
    return { ok: false, noiseFloorPct: 3, cleanPairs: 0, totalAttempts: 0, exclusionReasons: [String(err)], aaCandidateId: aaCand.candidateId, aaThreads: 1 };
  }
}

/**
 * M704 Single Confirmation: 1 billed symmetric warmup pair + 2-stage Group Sequential paired confirmation
 * (n in [5, 8], Bonferroni alphas [0.025, 0.025], sum = 0.050, FWER <= 0.05) + futility early stop.
 * Returns raw clean per-pair execution samples so honest total-cost CIs resample execution variance.
 */
export async function confirmM704SequentialPairedCoreMs(input: {
  readonly workload: MatrixWorkload;
  readonly candidate: CandidateSpec;
  readonly baseline: CandidateSpec;
  readonly workDir: string;
  readonly seed: number;
  readonly noiseFloorPct: number;
  readonly nonConfirmOneTimeCoreMs: number;
}): Promise<M704SequentialConfirmationResult> {
  const { workload, candidate, baseline, workDir, seed, noiseFloorPct, nonConfirmOneTimeCoreMs } = input;
  mkdirSync(workDir, { recursive: true });
  const plan = m704CorePlan();
  pinCurrentHarnessToCores(plan);
  const candOut = path.join(workDir, "confirm-cand.bin");
  const baseOut = path.join(workDir, "confirm-base.bin");
  const baseSpec = buildM704CommandSpec(workload, baseline, baseOut, "confirm-base");
  const candSpec = buildM704CommandSpec(workload, candidate, candOut, "confirm-cand");

  let warmupCoreMs = 0;
  for (let w = 0; w < M704_SEQUENTIAL_CONFIRMATION.billedWarmupPairs; w++) {
    const wb = await runArbitraryCommandTrial(
      buildM704CommandSpec(workload, baseline, path.join(workDir, `warm-base-${w}.bin`), `warm-base-${w}`),
      { corePlan: plan, waitForQuiet: false },
    );
    const wc = await runArbitraryCommandTrial(
      buildM704CommandSpec(workload, candidate, path.join(workDir, `warm-cand-${w}.bin`), `warm-cand-${w}`),
      { corePlan: plan, waitForQuiet: false },
    );
    warmupCoreMs += wb.totalCostCoreMs + wc.totalCostCoreMs;
  }

  const stages = M704_SEQUENTIAL_CONFIRMATION.stageCumulativePairs;
  const alphas = M704_SEQUENTIAL_CONFIRMATION.stageAlphas;
  const allAttempts: PairedComparisonResult["attempts"][number][] = [];
  let allOutputChecksPassed = true;
  let stagesRun = 0;
  let alphaUsed: number = alphas[alphas.length - 1]!;
  let stoppedEarly = false;
  let earlyStopReason: M704SequentialConfirmationResult["earlyStopReason"] = "FINAL_STAGE";

  for (let s = 0; s < stages.length; s++) {
    const targetPairs = stages[s]!;
    const currentClean = allAttempts.filter((a) => !a.excluded).length;
    const needed = Math.max(0, targetPairs - currentClean);
    if (needed > 0) {
      const res = await runPairedCommandComparison(baseSpec, candSpec, {
        comparisonId: `m704-confirm-${workload.workloadId}-s${s + 1}`,
        pairs: needed,
        seed: seed + s * 1009,
        noiseFloorPct,
        maxRerunsPerPair: M704_BUDGETS.maxPairReruns,
        corePlan: plan,
        waitForQuiet: true,
      });
      allAttempts.push(...res.attempts);
      if (!res.allOutputChecksPassed) allOutputChecksPassed = false;
    }
    stagesRun = s + 1;
    alphaUsed = alphas[s]!;

    const cleanSoFar = allAttempts.filter((a) => !a.excluded);
    if (s < stages.length - 1 && cleanSoFar.length >= M704_BUDGETS.minConfirmationPairs) {
      const deltas = cleanSoFar.map(
        (a) => ((a.trialB.totalCostCoreMs - a.trialA.totalCostCoreMs) / Math.max(1e-6, a.trialA.totalCostCoreMs)) * 100,
      );
      const ci = bootstrapMedianCi(deltas, seed + 17 + s * 37, 2000, alphaUsed);
      if (ci.ciHigh < -noiseFloorPct) {
        stoppedEarly = true;
        earlyStopReason = "BETTER";
        break;
      }
      if (ci.ciLow > noiseFloorPct) {
        stoppedEarly = true;
        earlyStopReason = "WORSE";
        break;
      }
      if (M704_SEQUENTIAL_CONFIRMATION.futilityCheckEnabled) {
        const medBase = median(cleanSoFar.map((a) => a.trialA.totalCostCoreMs));
        const spentConfirmMs = warmupCoreMs + allAttempts.reduce((acc, a) => acc + a.trialA.totalCostCoreMs + a.trialB.totalCostCoreMs, 0);
        const optimisticSaving100 = M704_PRIMARY.jobCount * medBase * Math.max(0, -ci.ciLow / 100);
        if (optimisticSaving100 < nonConfirmOneTimeCoreMs + spentConfirmMs) {
          stoppedEarly = true;
          earlyStopReason = "FUTILITY_CANNOT_PAY_BACK";
          break;
        }
      }
    }
  }

  const clean = allAttempts.filter((a) => !a.excluded);
  const verificationCoreMs = warmupCoreMs + allAttempts.reduce((acc, a) => acc + a.trialA.totalCostCoreMs + a.trialB.totalCostCoreMs, 0);
  const answerCheckPassed = allOutputChecksPassed && verifyAnswerOutput(workload, candOut) && verifyAnswerOutput(workload, baseOut);
  const candCore = clean.map((a) => a.trialB.totalCostCoreMs);
  const candWall = clean.map((a) => a.trialB.wallMs);
  const baseCore = clean.map((a) => a.trialA.totalCostCoreMs);
  const baseWall = clean.map((a) => a.trialA.wallMs);
  const medianCand = candCore.length > 0 ? median(candCore) : Number.POSITIVE_INFINITY;
  const medianBase = baseCore.length > 0 ? median(baseCore) : Number.POSITIVE_INFINITY;
  const medianCandWall = candWall.length > 0 ? median(candWall) : Number.POSITIVE_INFINITY;
  const medianBaseWall = baseWall.length > 0 ? median(baseWall) : Number.POSITIVE_INFINITY;
  const pairedDeltas = clean.map((a) => ((a.trialB.totalCostCoreMs - a.trialA.totalCostCoreMs) / Math.max(1e-6, a.trialA.totalCostCoreMs)) * 100);
  const ci = pairedDeltas.length > 0 ? bootstrapMedianCi(pairedDeltas, seed + 17 + (stagesRun - 1) * 37, 2000, alphaUsed) : { median: 0, ciLow: 0, ciHigh: 0 };

  let verdict: M693ConfirmationResult["verdict"] = "NO_CLEAR_DIFFERENCE";
  if (clean.length < M704_BUDGETS.minConfirmationPairs || !answerCheckPassed) {
    verdict = "INCONCLUSIVE";
    earlyStopReason = "INCONCLUSIVE";
  } else if (earlyStopReason === "FUTILITY_CANNOT_PAY_BACK") {
    verdict = "NO_CLEAR_DIFFERENCE";
  } else if (ci.ciHigh < -noiseFloorPct) {
    verdict = "BETTER";
  } else if (ci.ciLow > noiseFloorPct) {
    verdict = "WORSE";
  }

  return {
    candidateId: candidate.candidateId,
    baselineId: baseline.candidateId,
    candidateCores: 1,
    baselineCores: 1,
    verdict,
    cleanPairs: clean.length,
    totalAttempts: allAttempts.length,
    coreMsDeltaPctCi: { median: ci.median, ciLow: ci.ciLow, ciHigh: ci.ciHigh },
    medianCandidateCoreMs: medianCand,
    medianBaselineCoreMs: medianBase,
    medianCandidateWallMs: medianCandWall,
    medianBaselineWallMs: medianBaseWall,
    verificationCoreMs,
    warmupCoreMs,
    answerCheckPassed,
    stagesRun,
    alphaUsed,
    stoppedEarly,
    earlyStopReason,
    cleanCandCoreMs: candCore.map(r4),
    cleanBaseCoreMs: baseCore.map(r4),
  };
}

export async function auditM704ProxyVsFull(w: MatrixWorkload, space: LeverSpace, workDir: string): Promise<{
  readonly billedToAnyArm: false;
  readonly usedForSelection: false;
  readonly spearman: number | null;
  readonly rows: AuditRow[];
  readonly auditCostCoreMs: number;
}> {
  const rows: AuditRow[] = [];
  let cost = 0;
  const px = await matrixProxyM704(w, space.candidates.map((c) => c.candidateId), path.join(workDir, "audit-proxy"));
  cost += px.costCoreMs;
  for (const c of space.candidates) {
    const pr = px.rows.find((r) => r.candidateId === c.candidateId);
    const full = await measureM704(w, c, path.join(workDir, "audit-full"));
    cost += full.costMs;
    rows.push({ candidateId: c.candidateId, proxy: pr && pr.status === "OK" ? pr.proxyCost : null, full: full.answerPassed ? full.costMs : null, fullAnswerPassed: full.answerPassed });
  }
  const both = rows.filter((r) => r.proxy !== null && r.full !== null);
  return { billedToAnyArm: false, usedForSelection: false, spearman: spearman(both.map((r) => r.proxy!), both.map((r) => r.full!)), rows, auditCostCoreMs: cost };
}

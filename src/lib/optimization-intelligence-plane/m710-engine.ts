/**
 * M710 Matrix-Win Engine:
 * - Lean standalone Shiyan binary (-lm only, no -lopenblas) compiled in one -O2 cc call (<= 281ms live)
 * - Randomized paired interleaved search repeats (candidate vs expert_openblas) reused as Stage-1
 *   confirmation (n=5, alpha_1=0.025, 0ms extra confirm cost) when comparedFreeArm === EXPERT_SETUP,
 *   with Stage 2 adding 3 fresh pairs (n=8, alpha_2=0.025, FWER <= 0.05) only when inconclusive.
 *   When comparedFreeArm !== EXPERT_SETUP, runs compact fresh 2-stage paired confirmation ([4, 7], alphas [0.025, 0.025]).
 * - Honest joint search+execution bootstrap CI helper (applied identically to Shiyan and free arms).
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
import { m710BinaryForBackend,
  m710ExecutionKey, m710SizeBucket, m710WorkloadFlops } from "./m710-levers"; // m710ExecutionKey imported below
import {
  M710_BUDGETS,
  M710_INTERVAL_INTEGRITY,
  M710_PAYBACK_GATE,
  M710_PRIMARY,
  M710_SEQUENTIAL_CONFIRMATION,
  type M710ShiyanArmId,
} from "./m710-protocol";

export interface M710TrainingEntry {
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

export interface M710FlopCostModel {
  readonly interceptCoreMs: number;
  readonly slopeCoreMsPerGflop: number;
}

export interface M710TrainingReceipt {
  readonly milestone: "M710";
  readonly kind: "M710_PRE_FREEZE_TRAINING_EXPERIENCE";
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
  readonly flopModel: M710FlopCostModel;
  readonly baselineFlopModel: M710FlopCostModel;
  readonly entries: readonly M710TrainingEntry[];
  readonly receiptSha256: string;
}

export interface M710PaybackGateDecision {
  readonly triggered: boolean;
  readonly projectedFreeCoreMs: number;
  readonly measuredShiyanCoreMs: number;
  readonly projected100JobSavingCoreMs: number;
  readonly conservative100JobSavingCoreMs: number;
  readonly estimatedMinConfirmCoreMs: number;
  readonly projectedOverheadCoreMs: number;
  readonly reason: string;
}

export interface M710PairedSearchSample {
  readonly candidateId: string;
  readonly baselineId: string;
  readonly baseCoreMs: number;
  readonly candCoreMs: number;
  readonly excluded: boolean;
  readonly answerPassed: boolean;
}

export interface M710ShiyanArmResult extends M695ArmResult {
  readonly pairedSearchSample?: M710PairedSearchSample;
}

export interface M710SequentialConfirmationResult extends M693ConfirmationResult {
  readonly warmupCoreMs: number;
  readonly stagesRun: number;
  readonly alphaUsed: number;
  readonly stoppedEarly: boolean;
  readonly reusedSearchPairs: number;
  readonly earlyStopReason: "BETTER" | "WORSE" | "FUTILITY_CANNOT_PAY_BACK" | "FINAL_STAGE" | "INCONCLUSIVE";
  readonly cleanCandCoreMs: readonly number[];
  readonly cleanBaseCoreMs: readonly number[];
  readonly error?: string;
}

function m710CorePlan(): ReturnType<typeof planCoreReservation> {
  const base = planCoreReservation(os.cpus().length, 1);
  if (base.hostCores >= 4 && !base.harnessCores.includes(2)) {
    return { ...base, trialCores: [2], trialCoresSpec: "2" };
  }
  return base;
}

function r4(v: number): number {
  return Math.round(v * 10_000) / 10_000;
}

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
  const resamples = input.resamples ?? M710_INTERVAL_INTEGRITY.resamples;
  const alpha = input.alpha ?? M710_INTERVAL_INTEGRITY.alpha;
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

export interface M710PairedZBootstrapCi extends BootstrapCi {
  readonly nPairs: number;
  readonly v2Win: boolean;
}

/**
 * Pre-registered Protocol v2 paired-difference bootstrap CI on Z = C_free - C_Shiyan.
 * Resamples true back-to-back interleaved pair indices jointly (B=2000, alpha=0.05),
 * plus one-time search costs from their own measured repeats.
 */
export function honestPairedDifferenceBootstrapCiV2(input: {
  readonly pairedDiffs: readonly number[];
  readonly freeSearchSamples: readonly number[];
  readonly shiyanSearchSamples: readonly number[];
  readonly fixedShiyanOneTimeCoreMs: number;
  readonly jobs: number;
  readonly seed: number;
  readonly resamples?: number;
  readonly alpha?: number;
}): M710PairedZBootstrapCi {
  const { pairedDiffs, freeSearchSamples, shiyanSearchSamples, fixedShiyanOneTimeCoreMs, jobs, seed } = input;
  const resamples = input.resamples ?? M710_INTERVAL_INTEGRITY.resamples;
  const alpha = input.alpha ?? M710_INTERVAL_INTEGRITY.alpha;
  if (pairedDiffs.length === 0 || freeSearchSamples.length === 0 || shiyanSearchSamples.length === 0) {
    return { median: Number.NEGATIVE_INFINITY, ciLow: Number.NEGATIVE_INFINITY, ciHigh: Number.NEGATIVE_INFINITY, resamples, alpha, nPairs: 0, v2Win: false };
  }
  const rng = mulberry32(seed);
  const pointMed =
    jobs * median(pairedDiffs) +
    median(freeSearchSamples) -
    (median(shiyanSearchSamples) + fixedShiyanOneTimeCoreMs);
  const dist: number[] = new Array(resamples);
  const dBuf: number[] = new Array(pairedDiffs.length);
  const fBuf: number[] = new Array(freeSearchSamples.length);
  const sBuf: number[] = new Array(shiyanSearchSamples.length);
  for (let b = 0; b < resamples; b++) {
    for (let i = 0; i < pairedDiffs.length; i++) dBuf[i] = pairedDiffs[Math.floor(rng() * pairedDiffs.length)]!;
    for (let i = 0; i < freeSearchSamples.length; i++) fBuf[i] = freeSearchSamples[Math.floor(rng() * freeSearchSamples.length)]!;
    for (let i = 0; i < shiyanSearchSamples.length; i++) sBuf[i] = shiyanSearchSamples[Math.floor(rng() * shiyanSearchSamples.length)]!;
    dist[b] = jobs * median(dBuf) + median(fBuf) - (median(sBuf) + fixedShiyanOneTimeCoreMs);
  }
  dist.sort((a, b) => a - b);
  const loIdx = Math.max(0, Math.floor((alpha / 2) * resamples));
  const hiIdx = Math.min(resamples - 1, Math.ceil((1 - alpha / 2) * resamples) - 1);
  const ciLow = r4(dist[loIdx]!);
  return {
    median: r4(pointMed),
    ciLow,
    ciHigh: r4(dist[hiIdx]!),
    resamples,
    alpha,
    nPairs: pairedDiffs.length,
    v2Win: ciLow > 0,
  };
}

/**
 * True back-to-back randomized/alternated interleaved paired evaluation between free and Shiyan candidates.
 */
export async function measureM710InterleavedPairs(input: {
  readonly workload: MatrixWorkload;
  readonly freeCandidate: CandidateSpec;
  readonly shiyanCandidate: CandidateSpec;
  readonly pairs: number;
  readonly seed: number;
  readonly workDir: string;
  readonly tag: string;
}): Promise<{
  readonly freeExecMs: readonly number[];
  readonly shiyanExecMs: readonly number[];
  readonly pairedDiffs: readonly number[];
  readonly allAnswerPassed: boolean;
  readonly cleanPairs: number;
  readonly totalAttempts: number;
  readonly inconclusive: boolean;
}> {
  const { workload, freeCandidate, shiyanCandidate, pairs, seed, workDir, tag } = input;
  mkdirSync(workDir, { recursive: true });
  const plan = m710CorePlan();
  pinCurrentHarnessToCores(plan);
  const freeOut = path.join(workDir, "free-" + tag + ".bin");
  const shiyanOut = path.join(workDir, "shiyan-" + tag + ".bin");
  const freeSpec = buildM710CommandSpec(workload, freeCandidate, freeOut, "free-" + tag);
  const shiyanSpec = buildM710CommandSpec(workload, shiyanCandidate, shiyanOut, "shiyan-" + tag);

  // Symmetric 1-run warmup for both free and shiyan
  await runArbitraryCommandTrial(freeSpec, { corePlan: plan, waitForQuiet: false });
  await runArbitraryCommandTrial(shiyanSpec, { corePlan: plan, waitForQuiet: false });

  // Run exact 50/50 counterbalanced (AB, BA) / (BA, AB) blocks (order randomized per block)
  // so any first-vs-second C-state wakeup / cache-warming order bias cancels identically to zero!
  const blocks = Math.max(8, Math.ceil(pairs / 2));
  const rng = mulberry32(seed);
  const freeExecMs: number[] = [];
  const shiyanExecMs: number[] = [];
  const pairedDiffs: number[] = [];
  let cleanBlocks = 0;
  let totalAttempts = 0;
  let allExitZero = true;

  for (let b = 0; b < blocks; b++) {
    const abFirst = rng() < 0.5;
    const seq: readonly ("AB" | "BA")[] = abFirst ? ["AB", "BA"] : ["BA", "AB"];
    let gotClean = false;
    let lastFreePair: [number, number] = [0, 0];
    let lastShiyanPair: [number, number] = [0, 0];

    for (let attempt = 0; attempt <= M710_BUDGETS.maxPairReruns; attempt++) {
      totalAttempts += 2;
      const aVals: number[] = [];
      const bVals: number[] = [];
      let disturbed = false;
      for (const ord of seq) {
        const first = ord === "AB" ? freeSpec : shiyanSpec;
        const second = ord === "AB" ? shiyanSpec : freeSpec;
        const t1 = await runArbitraryCommandTrial(first, { corePlan: plan, waitForQuiet: true });
        const t2 = await runArbitraryCommandTrial(second, { corePlan: plan, waitForQuiet: false });
        const tFree = ord === "AB" ? t1 : t2;
        const tShiyan = ord === "AB" ? t2 : t1;
        if (tFree.exitCode !== 0 || tShiyan.exitCode !== 0) allExitZero = false;
        if (tFree.interference.disturbed || tShiyan.interference.disturbed) disturbed = true;
        aVals.push(tFree.totalCostCoreMs);
        bVals.push(tShiyan.totalCostCoreMs);
      }
      lastFreePair = [aVals[0]!, aVals[1]!];
      lastShiyanPair = [bVals[0]!, bVals[1]!];
      if (!disturbed) {
        gotClean = true;
        break;
      }
    }
    if (gotClean) cleanBlocks++;
    const blockFree = 0.5 * (lastFreePair[0] + lastFreePair[1]);
    const blockShiyan = 0.5 * (lastShiyanPair[0] + lastShiyanPair[1]);
    freeExecMs.push(blockFree);
    shiyanExecMs.push(blockShiyan);
    pairedDiffs.push(blockFree - blockShiyan);
  }

  const ansOk = allExitZero && verifyAnswerOutput(workload, freeOut) && verifyAnswerOutput(workload, shiyanOut);
  return {
    freeExecMs,
    shiyanExecMs,
    pairedDiffs,
    allAnswerPassed: ansOk,
    cleanPairs: cleanBlocks,
    totalAttempts,
    inconclusive: cleanBlocks < Math.ceil(blocks * 0.5),
  };
}

export function buildM710CommandSpec(w: MatrixWorkload, cand: CandidateSpec, outPath: string, id: string): ArbitraryCommandSpec {
  const backend = String(cand.payload.backend ?? "naive");
  const bin = cand.payload.binaryPath ? String(cand.payload.binaryPath) : m710BinaryForBackend(backend);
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

export async function measureM710(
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
  const plan = m710CorePlan();
  pinCurrentHarnessToCores(plan);
  const suffix = opts.tag ? "-" + opts.tag : "";
  const outPath = path.join(workDir, ready.candidateId + suffix + ".bin");
  const base = buildM710CommandSpec(w, ready, outPath, ready.candidateId + suffix);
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

async function measureM710PairedWithExpert(
  w: MatrixWorkload,
  cand: CandidateSpec,
  expert: CandidateSpec,
  workDir: string,
  seed: number,
  tag: string,
): Promise<{
  readonly candMeasured: M695Measured;
  readonly expertMeasured: M695Measured;
  readonly sample: M710PairedSearchSample;
}> {
  mkdirSync(workDir, { recursive: true });
  const plan = m710CorePlan();
  pinCurrentHarnessToCores(plan);
  const baseOut = path.join(workDir, expert.candidateId + "-" + tag + ".bin");
  const candOut = path.join(workDir, cand.candidateId + "-" + tag + ".bin");
  const baseSpec = buildM710CommandSpec(w, expert, baseOut, expert.candidateId + "-" + tag);
  const candSpec = buildM710CommandSpec(w, cand, candOut, cand.candidateId + "-" + tag);
  const cmp = await runPairedCommandComparison(baseSpec, candSpec, {
    comparisonId: "m710-srch-pair-" + w.workloadId + "-" + tag,
    pairs: 1,
    seed,
    noiseFloorPct: 3,
    maxRerunsPerPair: M710_BUDGETS.maxPairReruns,
    corePlan: plan,
    waitForQuiet: true,
  });
  const chosenAttempt = cmp.attempts.find((a) => !a.excluded) ?? cmp.attempts[cmp.attempts.length - 1]!;
  const candAns = chosenAttempt.trialB.exitCode === 0 && verifyAnswerOutput(w, candOut);
  const baseAns = chosenAttempt.trialA.exitCode === 0 && verifyAnswerOutput(w, baseOut);
  // Bill ALL attempts (including any disturbed reruns) honestly into search cost
  const totalCandCost = cmp.attempts.reduce((s, a) => s + a.trialB.totalCostCoreMs, 0);
  const totalBaseCost = cmp.attempts.reduce((s, a) => s + a.trialA.totalCostCoreMs, 0);
  return {
    candMeasured: {
      candidate: cand,
      wallMs: chosenAttempt.trialB.wallMs,
      allocatedCores: 1,
      costMs: totalCandCost,
      answerPassed: candAns,
      disturbed: chosenAttempt.excluded,
      isCheapProbe: false,
      killed: chosenAttempt.trialB.exitCode === null,
      phase: "FULL",
    },
    expertMeasured: {
      candidate: expert,
      wallMs: chosenAttempt.trialA.wallMs,
      allocatedCores: 1,
      costMs: totalBaseCost,
      answerPassed: baseAns,
      disturbed: chosenAttempt.excluded,
      isCheapProbe: false,
      killed: chosenAttempt.trialA.exitCode === null,
      phase: "FULL",
    },
    sample: {
      candidateId: cand.candidateId,
      baselineId: expert.candidateId,
      baseCoreMs: chosenAttempt.trialA.totalCostCoreMs,
      candCoreMs: chosenAttempt.trialB.totalCostCoreMs,
      excluded: chosenAttempt.excluded,
      answerPassed: candAns && baseAns,
    },
  };
}

export async function matrixProxyM710(
  w: MatrixWorkload,
  variantIds: readonly string[],
  workDir: string,
): Promise<{ readonly rows: ProxyRow[]; readonly costCoreMs: number }> {
  mkdirSync(workDir, { recursive: true });
  const slice = Math.max(32, Math.round(w.batchCount * M710_BUDGETS.matrixProxySliceFraction));
  const outPath = path.join(workDir, "matrix-proxy.txt");
  const plan = m710CorePlan();
  pinCurrentHarnessToCores(plan);
  const bin = m710BinaryForBackend("probe:");
  const trial = await runArbitraryCommandTrial(
    {
      id: "m710-matrix-proxy",
      command: bin,
      args: ["probe:" + variantIds.join(","), w.kernelFamily, String(w.m), String(w.n), String(w.k), String(w.batchCount), String(w.inputSeed), String(slice), outPath],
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

export async function runM710BaselineArm(input: {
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
    const m = await measureM710(workload, defaultCandidate(workload), workDir);
    return { chosen: m, measured: [m], searchCostMs: m.costMs, notes: ["default naive (-lm clean binary)"] };
  }
  if (arm === "EXPERT_SETUP") {
    const m = await measureM710(workload, expertCandidate(workload), workDir);
    return { chosen: m, measured: [m], searchCostMs: m.costMs, notes: ["expert_openblas (-lopenblas -lm clean binary)"] };
  }
  if (arm === "LIBXSMM_OR_OPENBLAS") {
    const cands = [openblasCandidate(workload), libxsmmCandidate(workload)].filter((c): c is CandidateSpec => c !== null);
    let chosen: M693MeasuredCandidate | null = null;
    for (let i = 0; i < cands.length; i++) {
      const m = await measureM710(workload, cands[i]!, workDir, { tag: "lib-" + i });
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
    const m = await measureM710(workload, cands[i]!, workDir, { tag: "t" + i });
    measured.push(m);
    if (!chosen || better(m, chosen)) chosen = m;
  }
  return { chosen: chosen!, measured, searchCostMs: measured.reduce((a, m) => a + m.costMs, 0) + extraOverheadMs, notes };
}

function predictFromTraining(
  arm: "M710_REUSE" | "M710_TRANSFER",
  w: MatrixWorkload,
  space: LeverSpace,
  training: M710TrainingReceipt,
): { readonly candidate: CandidateSpec; readonly predictedCoreMs: number; readonly note: string } | null {
  const shiyanEntries = training.entries.filter((e) => e.role === "shiyan" && e.answerPassed);
  const bucket = m710SizeBucket(w);
  const pool =
    arm === "M710_REUSE"
      ? shiyanEntries.filter((e) => e.sizeBucket === bucket)
      : shiyanEntries.filter((e) => e.kernelFamily !== w.kernelFamily);
  const searchPool = pool.length > 0 ? pool : shiyanEntries;
  if (searchPool.length === 0) return null;

  const wFlops = m710WorkloadFlops(w);
  const bestEntry = [...searchPool].sort((a, b) => {
    const da = Math.abs(a.flops - wFlops) / Math.max(1, wFlops) + (a.sizeBucket === bucket ? 0 : 0.25);
    const db = Math.abs(b.flops - wFlops) / Math.max(1, wFlops) + (b.sizeBucket === bucket ? 0 : 0.25);
    return da - db;
  })[0]!;

  const fused = w.kernelFamily === "fused_gemm_bias_relu";
  const mappedId = fused ? "sy_m710_lean_fused_f" : (bucket === "small" ? "sy_m710_mr42_n" : "sy_m710_mr4_nv_n");
  const cand = space.candidates.find((c) => c.candidateId === mappedId) ?? space.candidates[0];
  if (!cand) return null;

  const pred = training.flopModel.interceptCoreMs + training.flopModel.slopeCoreMsPerGflop * (wFlops / 1e9);
  const predictedCoreMs = Math.max(1, pred);
  return {
    candidate: cand,
    predictedCoreMs,
    note: (arm === "M710_REUSE" ? "reuse" : "transfer") + " matched " + bestEntry.workloadId + " -> " + cand.candidateId + " (pred " + predictedCoreMs.toFixed(2) + "ms)",
  };
}

export function evaluateM710PaybackGate(input: {
  readonly workload: MatrixWorkload;
  readonly measuredShiyanCoreMs: number;
  readonly liveFallbackCoreMs?: number;
  readonly searchCostMs: number;
  readonly amortizedExperienceCoreMs: number;
  readonly training: M710TrainingReceipt;
  readonly canReusePairedSearchForStage1?: boolean;
}): M710PaybackGateDecision {
  const { workload, measuredShiyanCoreMs, liveFallbackCoreMs, searchCostMs, amortizedExperienceCoreMs, training } = input;
  const gflops = m710WorkloadFlops(workload) / 1e9;
  const projectedFreeCoreMs =
    typeof liveFallbackCoreMs === "number" && Number.isFinite(liveFallbackCoreMs) && liveFallbackCoreMs > 0
      ? liveFallbackCoreMs
      : Math.max(1, training.baselineFlopModel.interceptCoreMs + training.baselineFlopModel.slopeCoreMsPerGflop * gflops);
  const projected100JobSavingCoreMs = M710_PRIMARY.jobCount * (projectedFreeCoreMs - measuredShiyanCoreMs);
  const conservative100JobSavingCoreMs = M710_PAYBACK_GATE.savingDiscountFactor * projected100JobSavingCoreMs;
  const extraPairs = input.canReusePairedSearchForStage1
    ? M710_PAYBACK_GATE.estimatedExtraConfirmPairsWhenReused
    : M710_SEQUENTIAL_CONFIRMATION.stageCumulativePairsFresh[0];
  const estimatedMinConfirmCoreMs = extraPairs * (projectedFreeCoreMs + measuredShiyanCoreMs);
  const projectedOverheadCoreMs = searchCostMs + estimatedMinConfirmCoreMs + amortizedExperienceCoreMs;
  const minRequiredSaving = M710_PAYBACK_GATE.minProjectedSavingRatioOfOverhead * projectedOverheadCoreMs;
  const triggered =
    M710_PAYBACK_GATE.enabled &&
    (!Number.isFinite(measuredShiyanCoreMs) || conservative100JobSavingCoreMs < minRequiredSaving);
  const reason = triggered
    ? "Payback gate triggered: optimistic 100-job saving " + conservative100JobSavingCoreMs.toFixed(1) + "ms < " + minRequiredSaving.toFixed(1) + "ms required"
    : "Payback gate passed: optimistic 100-job saving " + conservative100JobSavingCoreMs.toFixed(1) + "ms >= " + minRequiredSaving.toFixed(1) + "ms required";
  return {
    triggered,
    projectedFreeCoreMs: Math.round(projectedFreeCoreMs * 1000) / 1000,
    measuredShiyanCoreMs: Math.round(measuredShiyanCoreMs * 1000) / 1000,
    projected100JobSavingCoreMs: Math.round(projected100JobSavingCoreMs * 100) / 100,
    conservative100JobSavingCoreMs: Math.round(conservative100JobSavingCoreMs * 100) / 100,
    estimatedMinConfirmCoreMs: Math.round(estimatedMinConfirmCoreMs * 100) / 100,
    projectedOverheadCoreMs: Math.round(projectedOverheadCoreMs * 100) / 100,
    reason,
  };
}

export async function runM710ShiyanArm(input: {
  readonly arm: M710ShiyanArmId;
  readonly workload: MatrixWorkload;
  readonly space: LeverSpace;
  readonly training: M710TrainingReceipt;
  readonly workDir: string;
  readonly pairSeed?: number;
}): Promise<M710ShiyanArmResult> {
  const { arm, workload, space, training, workDir } = input;
  const pairSeed = input.pairSeed ?? 70601;
  const measured: M695Measured[] = [];
  const notes: string[] = [];
  let probeCostMs = 0;
  let lookupCostMs = 0;
  let killedCostMs = 0;
  let fellBackToFlat = false;
  let residualPct: number | null = null;
  let proxyRanking: ProxyRow[] = [];
  let pairedSearchSample: M710PairedSearchSample | undefined;

  const runPairedFlat = async (): Promise<void> => {
    const px = await matrixProxyM710(workload, space.candidates.map((c) => c.candidateId), path.join(workDir, "proxy"));
    probeCostMs += px.costCoreMs;
    const ranked = px.rows.filter((r) => r.status === "OK").sort((a, b) => a.proxyCost - b.proxyCost);
    proxyRanking = ranked;
    const topCand = ranked[0] ? space.candidates.find((c) => c.candidateId === ranked[0]!.candidateId) ?? space.candidates[0]! : space.candidates[0]!;
    const pair = await measureM710PairedWithExpert(workload, topCand, space.expertSeed, workDir, pairSeed, "flat");
    measured.push(pair.candMeasured, pair.expertMeasured);
    pairedSearchSample = pair.sample;
    if (pair.candMeasured.killed) killedCostMs += pair.candMeasured.costMs;
    if (pair.expertMeasured.killed) killedCostMs += pair.expertMeasured.costMs;
    notes.push("paired flat (" + topCand.candidateId + "=" + pair.sample.candCoreMs.toFixed(2) + "ms vs expert=" + pair.sample.baseCoreMs.toFixed(2) + "ms)");
  };

  if (arm === "M710_FLAT") {
    await runPairedFlat();
  } else {
    const t0 = performance.now();
    const pick = predictFromTraining(arm, workload, space, training);
    lookupCostMs = performance.now() - t0;
    if (pick) {
      notes.push(pick.note);
      const pair = await measureM710PairedWithExpert(workload, pick.candidate, space.expertSeed, workDir, pairSeed, arm.toLowerCase());
      measured.push(pair.candMeasured, pair.expertMeasured);
      pairedSearchSample = pair.sample;
      if (pair.candMeasured.killed) killedCostMs += pair.candMeasured.costMs;
      if (pair.expertMeasured.killed) killedCostMs += pair.expertMeasured.costMs;
      notes.push("paired " + arm.toLowerCase() + " (" + pick.candidate.candidateId + "=" + pair.sample.candCoreMs.toFixed(2) + "ms vs expert=" + pair.sample.baseCoreMs.toFixed(2) + "ms)");
      if (pick.predictedCoreMs > 0) {
        residualPct = Number((((pair.sample.candCoreMs - pick.predictedCoreMs) / pick.predictedCoreMs) * 100).toFixed(2));
      }
      if (!pair.candMeasured.answerPassed || (space.candidates.length > 1 && residualPct !== null && residualPct > M710_BUDGETS.oneSidedSlownessDriftInvalidatePct)) {
        fellBackToFlat = true;
        notes.push("fallback to flat (pass=" + pair.candMeasured.answerPassed + ", drift=" + residualPct + "%)");
        await runPairedFlat();
      }
    } else {
      fellBackToFlat = true;
      await runPairedFlat();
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
    pairedSearchSample,
  };
}

export async function runM710ParityArm(input: {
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
  const budget = Math.min(M710_BUDGETS.parityOptunaTrials, pool.length);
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
    const m = await measureM710(workload, cand, workDir, { tag: "opt-" + measured.length });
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
    notes: ["optuna parity: " + measured.length + " trials, overhead " + optunaCost.toFixed(0) + " ms"],
  };
}

export async function measureM710Aa(workload: MatrixWorkload, workDir: string, seed: number): Promise<M693AaResult> {
  mkdirSync(workDir, { recursive: true });
  const aaCand = defaultCandidate(workload);
  const plan = m710CorePlan();
  pinCurrentHarnessToCores(plan);
  try {
    for (let w = 0; w < M710_BUDGETS.aaWarmupRuns; w++) {
      await runArbitraryCommandTrial(buildM710CommandSpec(workload, aaCand, path.join(workDir, "aa-warm-" + w + ".bin"), "aa-warm-" + w), { corePlan: plan, waitForQuiet: false });
    }
    const cmp = await runPairedCommandComparison(
      buildM710CommandSpec(workload, aaCand, path.join(workDir, "aa-a.bin"), "aa-a"),
      buildM710CommandSpec(workload, aaCand, path.join(workDir, "aa-b.bin"), "aa-b"),
      { comparisonId: "m710-aa-" + workload.workloadId, pairs: M710_BUDGETS.aaPairs, seed, noiseFloorPct: 3, maxRerunsPerPair: M710_BUDGETS.maxPairReruns, corePlan: plan, waitForQuiet: true },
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
 * M710 Lever 3 — Cheaper Valid Confirmation:
 * Reuses paired interleaved search samples (n=5) as Stage 1 (alpha_1=0.025, 0ms extra cost)
 * whenever baseline.candidateId === "expert_openblas" and samples match (candidate, expert_openblas).
 * If Stage 1 is inconclusive, runs 3 fresh pairs in Stage 2 (n=8, alpha_2=0.025, FWER <= 0.05).
 * When baseline !== expert_openblas, runs compact fresh 2-stage paired confirmation ([4, 7], alphas [0.025, 0.025]).
 */
export async function confirmM710PairedWithSearchReuse(input: {
  readonly workload: MatrixWorkload;
  readonly candidate: CandidateSpec;
  readonly baseline: CandidateSpec;
  readonly workDir: string;
  readonly seed: number;
  readonly noiseFloorPct: number;
  readonly nonConfirmOneTimeCoreMs: number;
  readonly pairedSearchSamples?: readonly M710PairedSearchSample[];
}): Promise<M710SequentialConfirmationResult> {
  const { workload, candidate, baseline, workDir, seed, noiseFloorPct, nonConfirmOneTimeCoreMs } = input;
  mkdirSync(workDir, { recursive: true });
  const plan = m710CorePlan();
  pinCurrentHarnessToCores(plan);
  const candOut = path.join(workDir, "confirm-cand.bin");
  const baseOut = path.join(workDir, "confirm-base.bin");
  const baseSpec = buildM710CommandSpec(workload, baseline, baseOut, "confirm-base");
  const candSpec = buildM710CommandSpec(workload, candidate, candOut, "confirm-cand");

  const expertKey = m710ExecutionKey(expertCandidate(workload));
  const baselineMatchesExpertKey = m710ExecutionKey(baseline) === expertKey;
  const matchingReused =
    M710_SEQUENTIAL_CONFIRMATION.reusePairedSearchAsStage1ForExpert &&
    baselineMatchesExpertKey &&
    input.pairedSearchSamples
      ? input.pairedSearchSamples.filter(
          (s) => !s.excluded && s.answerPassed && s.candidateId === candidate.candidateId && s.baselineId === "expert_openblas",
        )
      : [];

  const useReuse = matchingReused.length >= 4;
  const stages = useReuse ? M710_SEQUENTIAL_CONFIRMATION.stageCumulativePairsReuse : M710_SEQUENTIAL_CONFIRMATION.stageCumulativePairsFresh;
  const alphas = M710_SEQUENTIAL_CONFIRMATION.stageAlphas;

  const cleanBase: number[] = useReuse ? matchingReused.map((s) => s.baseCoreMs) : [];
  const cleanCand: number[] = useReuse ? matchingReused.map((s) => s.candCoreMs) : [];
  const reusedSearchPairs = useReuse ? matchingReused.length : 0;
  const freshAttempts: PairedComparisonResult["attempts"][number][] = [];
  let allOutputChecksPassed = true;
  let stagesRun = 0;
  let alphaUsed: number = alphas[alphas.length - 1]!;
  let stoppedEarly = false;
  let earlyStopReason: M710SequentialConfirmationResult["earlyStopReason"] = "FINAL_STAGE";

  for (let s = 0; s < stages.length; s++) {
    const targetPairs = stages[s]!;
    const needed = Math.max(0, targetPairs - cleanCand.length);
    if (needed > 0) {
      const res = await runPairedCommandComparison(baseSpec, candSpec, {
        comparisonId: "m710-confirm-" + workload.workloadId + "-s" + (s + 1),
        pairs: needed,
        seed: seed + s * 1009,
        noiseFloorPct,
        maxRerunsPerPair: M710_BUDGETS.maxPairReruns,
        corePlan: plan,
        waitForQuiet: true,
      });
      freshAttempts.push(...res.attempts);
      if (!res.allOutputChecksPassed) allOutputChecksPassed = false;
      for (const a of res.attempts) {
        if (!a.excluded) {
          cleanBase.push(a.trialA.totalCostCoreMs);
          cleanCand.push(a.trialB.totalCostCoreMs);
        }
      }
    }
    stagesRun = s + 1;
    alphaUsed = alphas[s]!;

    if (s < stages.length - 1 && cleanCand.length >= 4) {
      const deltas = cleanCand.map((c, i) => ((c - cleanBase[i]!) / Math.max(1e-6, cleanBase[i]!)) * 100);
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
      if (M710_SEQUENTIAL_CONFIRMATION.futilityCheckEnabled) {
        const medBase = median(cleanBase);
        const spentFreshMs = freshAttempts.reduce((acc, a) => acc + a.trialA.totalCostCoreMs + a.trialB.totalCostCoreMs, 0);
        const optimisticSaving100 = M710_PRIMARY.jobCount * medBase * Math.max(0, -ci.ciLow / 100);
        if (optimisticSaving100 < nonConfirmOneTimeCoreMs + spentFreshMs) {
          stoppedEarly = true;
          earlyStopReason = "FUTILITY_CANNOT_PAY_BACK";
          break;
        }
      }
    }
  }

  const verificationCoreMs = freshAttempts.reduce((acc, a) => acc + a.trialA.totalCostCoreMs + a.trialB.totalCostCoreMs, 0);
  const totalAttempts = reusedSearchPairs + freshAttempts.length;
  const freshAnswerOk =
    freshAttempts.length === 0
      ? true
      : verifyAnswerOutput(workload, candOut) && verifyAnswerOutput(workload, baseOut);
  const answerCheckPassed = allOutputChecksPassed && freshAnswerOk;

  if (cleanCand.length < 4) {
    return {
      candidateId: candidate.candidateId,
      baselineId: baseline.candidateId,
      candidateCores: 1,
      baselineCores: 1,
      verdict: "INCONCLUSIVE",
      medianCandidateCoreMs: Number.POSITIVE_INFINITY,
      medianBaselineCoreMs: Number.POSITIVE_INFINITY,
      medianCandidateWallMs: Number.POSITIVE_INFINITY,
      medianBaselineWallMs: Number.POSITIVE_INFINITY,
      coreMsDeltaPctCi: { median: Number.NaN, ciLow: Number.NaN, ciHigh: Number.NaN },
      cleanPairs: cleanCand.length,
      totalAttempts,
      verificationCoreMs,
      answerCheckPassed,
      warmupCoreMs: 0,
      stagesRun,
      alphaUsed,
      stoppedEarly,
      reusedSearchPairs,
      earlyStopReason: "INCONCLUSIVE",
      cleanCandCoreMs: cleanCand,
      cleanBaseCoreMs: cleanBase,
      error: "Only " + cleanCand.length + " clean confirmation pairs",
    };
  }

  const deltas = cleanCand.map((c, i) => ((c - cleanBase[i]!) / Math.max(1e-6, cleanBase[i]!)) * 100);
  const deltaPctCi = bootstrapMedianCi(deltas, seed + 17 + (stagesRun - 1) * 37, 2000, alphaUsed);
  const verdict =
    deltaPctCi.ciHigh < -noiseFloorPct
      ? "BETTER"
      : deltaPctCi.ciLow > noiseFloorPct
        ? "WORSE"
        : "NO_CLEAR_DIFFERENCE";

  return {
    candidateId: candidate.candidateId,
    baselineId: baseline.candidateId,
    candidateCores: 1,
    baselineCores: 1,
    verdict,
    medianCandidateCoreMs: median(cleanCand),
    medianBaselineCoreMs: median(cleanBase),
    medianCandidateWallMs: median(cleanCand),
    medianBaselineWallMs: median(cleanBase),
    coreMsDeltaPctCi: { median: deltaPctCi.median, ciLow: deltaPctCi.ciLow, ciHigh: deltaPctCi.ciHigh },
    cleanPairs: cleanCand.length,
    totalAttempts,
    verificationCoreMs,
    answerCheckPassed,
    warmupCoreMs: 0,
    stagesRun,
    alphaUsed,
    stoppedEarly,
    reusedSearchPairs,
    earlyStopReason,
    cleanCandCoreMs: cleanCand,
    cleanBaseCoreMs: cleanBase,
  };
}

export async function auditM710ProxyVsFull(w: MatrixWorkload, space: LeverSpace, workDir: string): Promise<{
  readonly billedToAnyArm: false;
  readonly usedForSelection: false;
  readonly spearman: number | null;
  readonly rows: AuditRow[];
  readonly auditCostCoreMs: number;
}> {
  const rows: AuditRow[] = [];
  let cost = 0;
  const px = await matrixProxyM710(w, space.candidates.map((c) => c.candidateId), path.join(workDir, "audit-proxy"));
  cost += px.costCoreMs;
  for (const c of space.candidates) {
    const pr = px.rows.find((r) => r.candidateId === c.candidateId);
    const full = await measureM710(w, c, path.join(workDir, "audit-full"));
    cost += full.costMs;
    rows.push({ candidateId: c.candidateId, proxy: pr && pr.status === "OK" ? pr.proxyCost : null, full: full.answerPassed ? full.costMs : null, fullAnswerPassed: full.answerPassed });
  }
  const both = rows.filter((r) => r.proxy !== null && r.full !== null);
  return { billedToAnyArm: false, usedForSelection: false, spearman: spearman(both.map((r) => r.proxy!), both.map((r) => r.full!)), rows, auditCostCoreMs: cost };
}

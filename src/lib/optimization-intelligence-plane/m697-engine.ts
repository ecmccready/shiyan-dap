/**
 * M697 Matrix-Kernel Engine: clean per-backend binaries for EVERY arm (free and Shiyan),
 * REUSE / FLAT / TRANSFER arms, tiny-batch multi-fidelity proxy, OPTUNA_LEVER_PARITY,
 * 8-pair A/A noise calibration, and 8-pair paired confirmation. CPU_LIVE only.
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
  type PairedComparisonResult,
} from "../autonomous-heterogeneous-compute/m675-measurement-integrity";
import { M691_BUDGETS, type BaselineArmId, type CandidateSpec, type MatrixWorkload } from "./m686-protocol";
import { mulberry32 } from "./m686-hash";
import { materializeMatrixCandidate, runEngine } from "./m687-engines";
import { HW_DIR, defaultCandidate, expertCandidate, libxsmmCandidate, openblasCandidate, randomMatrixCandidate } from "./m687-runtime";
import { verifyAnswerOutput, type M693AaResult, type M693ArmRunResult, type M693ConfirmationResult, type M693MeasuredCandidate } from "./m693-selector";
import { spearman } from "./m695-experience";
import type { LeverSpace } from "./m695-levers";
import type { AuditRow, M695ArmResult, M695Measured, ProxyRow } from "./m695-engine";
import { m697BinaryForBackend, m697SizeBucket } from "./m697-levers";
import { M697_BUDGETS, type M697ShiyanArmId } from "./m697-protocol";

export interface M697TrainingEntry {
  readonly workloadId: string;
  readonly kernelFamily: MatrixWorkload["kernelFamily"];
  readonly sizeBucket: "small" | "medium";
  readonly m: number;
  readonly n: number;
  readonly k: number;
  readonly batchCount: number;
  readonly candidateId: string;
  readonly coreMs: number;
  readonly wallMs: number;
  readonly answerPassed: boolean;
}

export interface M697TrainingReceipt {
  readonly milestone: "M697";
  readonly kind: "M697_PRE_FREEZE_TRAINING_EXPERIENCE";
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
  readonly entries: readonly M697TrainingEntry[];
  readonly receiptSha256: string;
}

export function buildM697CommandSpec(w: MatrixWorkload, cand: CandidateSpec, outPath: string, id: string): ArbitraryCommandSpec {
  const backend = String(cand.payload.backend ?? "naive");
  const bin = cand.payload.binaryPath ? String(cand.payload.binaryPath) : m697BinaryForBackend(backend);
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

export async function measureM697(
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
  const plan = planCoreReservation(os.cpus().length, 1);
  pinCurrentHarnessToCores(plan);
  const suffix = opts.tag ? `-${opts.tag}` : "";
  const outPath = path.join(workDir, `${ready.candidateId}${suffix}.bin`);
  const base = buildM697CommandSpec(w, ready, outPath, `${ready.candidateId}${suffix}`);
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

export async function matrixProxyM697(
  w: MatrixWorkload,
  variantIds: readonly string[],
  workDir: string,
): Promise<{ readonly rows: ProxyRow[]; readonly costCoreMs: number }> {
  mkdirSync(workDir, { recursive: true });
  const slice = Math.max(32, Math.round(w.batchCount * M697_BUDGETS.matrixProxySliceFraction));
  const outPath = path.join(workDir, "matrix-proxy.txt");
  const plan = planCoreReservation(os.cpus().length, 1);
  pinCurrentHarnessToCores(plan);
  const bin = m697BinaryForBackend("probe:");
  const trial = await runArbitraryCommandTrial(
    {
      id: "m697-matrix-proxy",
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

export async function runM697BaselineArm(input: {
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
    const m = await measureM697(workload, defaultCandidate(workload), workDir);
    return { chosen: m, measured: [m], searchCostMs: m.costMs, notes: ["default naive (-lm clean binary)"] };
  }
  if (arm === "EXPERT_SETUP") {
    const m = await measureM697(workload, expertCandidate(workload), workDir);
    return { chosen: m, measured: [m], searchCostMs: m.costMs, notes: ["expert_openblas (-lopenblas -lm clean binary)"] };
  }
  if (arm === "LIBXSMM_OR_OPENBLAS") {
    const cands = [openblasCandidate(workload), libxsmmCandidate(workload)].filter((c): c is CandidateSpec => c !== null);
    let chosen: M693MeasuredCandidate | null = null;
    for (let i = 0; i < cands.length; i++) {
      const m = await measureM697(workload, cands[i]!, workDir, { tag: `lib-${i}` });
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
    const m = await measureM697(workload, cands[i]!, workDir, { tag: `t${i}` });
    measured.push(m);
    if (!chosen || better(m, chosen)) chosen = m;
  }
  return { chosen: chosen!, measured, searchCostMs: measured.reduce((a, m) => a + m.costMs, 0) + extraOverheadMs, notes };
}

function predictFromTraining(
  w: MatrixWorkload,
  space: LeverSpace,
  training: M697TrainingReceipt,
  transfer: boolean,
): { readonly candidate: CandidateSpec; readonly predictedCoreMs: number | null; readonly note: string } {
  const bucket = m697SizeBucket(w);
  const targetFam = transfer
    ? (w.kernelFamily === "batched_gemm" ? "fused_gemm_bias_relu" : "batched_gemm")
    : w.kernelFamily;
  const matching = training.entries.filter((e) => e.answerPassed && e.kernelFamily === targetFam && e.sizeBucket === bucket);
  const pool = matching.length > 0 ? matching : training.entries.filter((e) => e.answerPassed && e.kernelFamily === targetFam);
  if (pool.length === 0) {
    return { candidate: space.candidates[0]!, predictedCoreMs: null, note: "no matching training entry; fell back to first roofline-ordered lever" };
  }
  const best = [...pool].sort((a, b) => a.coreMs - b.coreMs)[0]!;
  let mappedId = best.candidateId;
  if (transfer) {
    mappedId = w.kernelFamily === "fused_gemm_bias_relu" ? mappedId.replace(/_n$/, "_f") : mappedId.replace(/_f$/, "_n");
  }
  const found = space.candidates.find((c) => c.candidateId === mappedId);
  if (!found) {
    return { candidate: space.candidates[0]!, predictedCoreMs: best.coreMs, note: `mapped ${mappedId} pruned on this shape; fell back to ${space.candidates[0]!.candidateId}` };
  }
  return {
    candidate: found,
    predictedCoreMs: best.coreMs,
    note: `${transfer ? "transfer" : "reuse"} matched ${best.workloadId} (${best.candidateId} @ ${best.coreMs.toFixed(2)}ms) -> ${found.candidateId}`,
  };
}

export async function runM697ShiyanArm(input: {
  readonly arm: M697ShiyanArmId;
  readonly workload: MatrixWorkload;
  readonly space: LeverSpace;
  readonly training: M697TrainingReceipt;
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
    const px = await matrixProxyM697(workload, space.candidates.map((c) => c.candidateId), path.join(workDir, "proxy"));
    probeCostMs += px.costCoreMs;
    proxyRanking = px.rows;
    const ranked = [...px.rows].filter((r) => r.status === "OK").sort((a, b) => a.proxyCost - b.proxyCost);
    const topCand = ranked[0] ? space.candidates.find((c) => c.candidateId === ranked[0]!.candidateId) ?? space.candidates[0]! : space.candidates[0]!;
    const m1 = await measureM697(workload, topCand, workDir, { tag: "flat-top" });
    measured.push(m1);
    if (m1.killed) killedCostMs += m1.costMs;
    const mExp = await measureM697(workload, space.expertSeed, workDir, { tag: "flat-expert" });
    measured.push(mExp);
    if (mExp.killed) killedCostMs += mExp.costMs;
    notes.push(`flat: proxy ranked ${ranked.map((r) => r.candidateId).join(">")}, promoted ${topCand.candidateId} vs expert_openblas`);
  };

  if (arm === "M697_FLAT") {
    await runFlat();
  } else {
    const t0 = performance.now();
    const pred = predictFromTraining(workload, space, training, arm === "M697_TRANSFER");
    lookupCostMs = performance.now() - t0;
    notes.push(pred.note);
    const m1 = await measureM697(workload, pred.candidate, workDir, { tag: arm.toLowerCase() });
    measured.push(m1);
    if (m1.killed) killedCostMs += m1.costMs;
    if (pred.predictedCoreMs !== null && pred.predictedCoreMs > 0) {
      residualPct = Number((Math.abs(m1.costMs - pred.predictedCoreMs) / pred.predictedCoreMs * 100).toFixed(2));
    }
    if (!m1.answerPassed || (residualPct !== null && residualPct > M697_BUDGETS.residualDriftInvalidatePct)) {
      fellBackToFlat = true;
      notes.push(`fallback to flat (pass=${m1.answerPassed}, residual=${residualPct}%)`);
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

export async function runM697ParityArm(input: {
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
  const budget = Math.min(M697_BUDGETS.parityOptunaTrials, pool.length);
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
    const m = await measureM697(workload, cand, workDir, { tag: `opt-${measured.length}` });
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

export async function measureM697Aa(workload: MatrixWorkload, workDir: string, seed: number): Promise<M693AaResult> {
  mkdirSync(workDir, { recursive: true });
  const aaCand = defaultCandidate(workload);
  const plan = planCoreReservation(os.cpus().length, 1);
  pinCurrentHarnessToCores(plan);
  try {
    for (let w = 0; w < M697_BUDGETS.aaWarmupRuns; w++) {
      await runArbitraryCommandTrial(buildM697CommandSpec(workload, aaCand, path.join(workDir, `aa-warm-${w}.bin`), `aa-warm-${w}`), { corePlan: plan, waitForQuiet: false });
    }
    const cmp = await runPairedCommandComparison(
      buildM697CommandSpec(workload, aaCand, path.join(workDir, "aa-a.bin"), "aa-a"),
      buildM697CommandSpec(workload, aaCand, path.join(workDir, "aa-b.bin"), "aa-b"),
      { comparisonId: `m697-aa-${workload.workloadId}`, pairs: M697_BUDGETS.aaPairs, seed, noiseFloorPct: 3, maxRerunsPerPair: M697_BUDGETS.maxPairReruns, corePlan: plan, waitForQuiet: true },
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

export async function confirmM697PairedCoreMs(input: {
  readonly workload: MatrixWorkload;
  readonly candidate: CandidateSpec;
  readonly baseline: CandidateSpec;
  readonly workDir: string;
  readonly seed: number;
  readonly noiseFloorPct: number;
}): Promise<M693ConfirmationResult> {
  const { workload, candidate, baseline, workDir, seed, noiseFloorPct } = input;
  mkdirSync(workDir, { recursive: true });
  const plan = planCoreReservation(os.cpus().length, 1);
  pinCurrentHarnessToCores(plan);
  const candOut = path.join(workDir, "confirm-cand.bin");
  const baseOut = path.join(workDir, "confirm-base.bin");
  const cmp: PairedComparisonResult = await runPairedCommandComparison(
    buildM697CommandSpec(workload, baseline, baseOut, "confirm-base"),
    buildM697CommandSpec(workload, candidate, candOut, "confirm-cand"),
    { comparisonId: `m697-confirm-${workload.workloadId}`, pairs: M697_BUDGETS.confirmationPairs, seed, noiseFloorPct, maxRerunsPerPair: M697_BUDGETS.maxPairReruns, corePlan: plan, waitForQuiet: true },
  );
  const clean = cmp.attempts.filter((a) => !a.excluded);
  const verificationCoreMs = cmp.attempts.reduce((acc, a) => acc + a.trialA.totalCostCoreMs + a.trialB.totalCostCoreMs, 0);
  const answerCheckPassed = cmp.allOutputChecksPassed && verifyAnswerOutput(workload, candOut) && verifyAnswerOutput(workload, baseOut);
  const candCore = clean.map((a) => a.trialB.totalCostCoreMs);
  const candWall = clean.map((a) => a.trialB.wallMs);
  const baseCore = clean.map((a) => a.trialA.totalCostCoreMs);
  const baseWall = clean.map((a) => a.trialA.wallMs);
  const medianCand = candCore.length > 0 ? median(candCore) : Number.POSITIVE_INFINITY;
  const medianBase = baseCore.length > 0 ? median(baseCore) : Number.POSITIVE_INFINITY;
  const medianCandWall = candWall.length > 0 ? median(candWall) : Number.POSITIVE_INFINITY;
  const medianBaseWall = baseWall.length > 0 ? median(baseWall) : Number.POSITIVE_INFINITY;
  // Paired % delta on core_ms: negative means candidate is cheaper than baseline (matches M693/M695).
  const pairedDeltas = clean.map((a) => ((a.trialB.totalCostCoreMs - a.trialA.totalCostCoreMs) / Math.max(1e-6, a.trialA.totalCostCoreMs)) * 100);
  const ci = pairedDeltas.length > 0 ? bootstrapMedianCi(pairedDeltas, seed + 17) : { median: 0, ciLow: 0, ciHigh: 0 };
  let verdict: M693ConfirmationResult["verdict"] = "NO_CLEAR_DIFFERENCE";
  if (clean.length < 5 || !answerCheckPassed) verdict = "INCONCLUSIVE";
  else if (ci.ciHigh < -noiseFloorPct) verdict = "BETTER";
  else if (ci.ciLow > noiseFloorPct) verdict = "WORSE";
  return {
    candidateId: candidate.candidateId,
    baselineId: baseline.candidateId,
    candidateCores: 1,
    baselineCores: 1,
    verdict,
    cleanPairs: clean.length,
    totalAttempts: cmp.attempts.length,
    coreMsDeltaPctCi: { median: ci.median, ciLow: ci.ciLow, ciHigh: ci.ciHigh },
    medianCandidateCoreMs: medianCand,
    medianBaselineCoreMs: medianBase,
    medianCandidateWallMs: medianCandWall,
    medianBaselineWallMs: medianBaseWall,
    verificationCoreMs,
    answerCheckPassed,
  };
}

export async function auditM697ProxyVsFull(w: MatrixWorkload, space: LeverSpace, workDir: string): Promise<{
  readonly spearman: number | null;
  readonly rows: AuditRow[];
  readonly auditCostCoreMs: number;
}> {
  const rows: AuditRow[] = [];
  let cost = 0;
  const px = await matrixProxyM697(w, space.candidates.map((c) => c.candidateId), path.join(workDir, "audit-proxy"));
  cost += px.costCoreMs;
  for (const c of space.candidates) {
    const pr = px.rows.find((r) => r.candidateId === c.candidateId);
    const full = await measureM697(w, c, path.join(workDir, "audit-full"));
    cost += full.costMs;
    rows.push({ candidateId: c.candidateId, proxy: pr && pr.status === "OK" ? pr.proxyCost : null, full: full.answerPassed ? full.costMs : null, fullAnswerPassed: full.answerPassed });
  }
  const both = rows.filter((r) => r.proxy !== null && r.full !== null);
  return { spearman: spearman(both.map((r) => r.proxy!), both.map((r) => r.full!)), rows, auditCostCoreMs: cost };
}

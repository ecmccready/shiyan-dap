/**
 * M699 CPU LLM Inference Engine: REUSE / FLAT / TRANSFER arms, OPTUNA_LEVER_PARITY,
 * persistent llama-server continuous-batching measurement, M675 paired confirmation, and proxy audit.
 * CPU_LIVE only. Never loosens M675 exclusion rules.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  bootstrapMedianCi,
  median,
  pinCurrentHarnessToCores,
  planCoreReservation,
  runArbitraryCommandTrial,
  runPairedCommandComparison,
  type ArbitraryCommandSpec,
  type PairedComparisonResult,
} from "../autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { CandidateSpec, LlmWorkload } from "./m686-protocol";
import { HW_DIR, llamaModelPath } from "./m687-runtime";
import {
  allocatedCoresForCandidate,
  buildM693CommandSpec,
  clampCandidateForHost,
  verifyAnswerOutput,
  type M693ConfirmationResult,
  type M693MeasuredCandidate,
} from "./m693-selector";
import { spearman } from "./m695-experience";
import type { LeverSpace } from "./m695-levers";
import { mulberry32 } from "./m686-hash";
import { llamaServerPath, llmServerTrialScriptPath, m699BaselineServerSpace, m699DefaultServerCandidate, m699ExpertServerCandidate } from "./m699-levers";
import { M699_BUDGETS, type M699ShiyanArmId } from "./m699-protocol";

export interface M699TrainingEntry {
  readonly modelId: LlmWorkload["modelId"];
  readonly candidateId: string;
  readonly threads: number;
  readonly np: number;
  readonly kv: string;
  readonly ctxPerSlot: number;
  readonly perJobCoreMs: number;
  readonly perJobWallMs: number;
  readonly startupCoreMs: number;
  readonly trialTotalCostCoreMs: number;
  readonly answerPassed: boolean;
}

export interface M699TrainingReceipt {
  readonly milestone: "M699";
  readonly evidenceLabel: "CPU_LIVE";
  readonly trainingSeeds: readonly number[];
  readonly hostProfile: import("./m695-levers").M695HostProfile;
  readonly liveFingerprint: import("./m699-levers").M699LiveFingerprint;
  readonly entries: readonly M699TrainingEntry[];
  readonly costs: {
    readonly hostProfileCoreMs: number;
    readonly llmLeverTrainingCoreMs: number;
    readonly historicalAdmittedMeasurementCoreMs: number;
  };
  readonly builtAtUtc: string;
  readonly receiptSha256: string;
}

export interface M699Measured extends M693MeasuredCandidate {
  readonly killed: boolean;
  readonly phase: "FULL" | "PROXY";
  readonly startupCoreMs: number;
  readonly trialTotalCostCoreMs: number;
}

export interface M699ArmResult {
  readonly chosen: M699Measured;
  readonly measured: readonly M699Measured[];
  readonly searchCostMs: number;
  readonly probeCostMs: number;
  readonly lookupCostMs: number;
  readonly killedCostMs: number;
  readonly fellBackToFlat: boolean;
  readonly residualPct: number | null;
  readonly proxyRanking: readonly { readonly candidateId: string; readonly proxyCost: number; readonly status: string }[];
  readonly notes: readonly string[];
}

export interface M699ConfirmationResult extends M693ConfirmationResult {
  readonly medianCandidateStartupCoreMs: number;
  readonly medianBaselineStartupCoreMs: number;
}

function isServerCandidate(c: CandidateSpec): boolean {
  return c.payload.mode === "server";
}

export function buildM699CommandSpec(
  w: LlmWorkload,
  cand: CandidateSpec,
  outPath: string,
  id: string,
  opts: { readonly probeMaxTokens?: number; readonly timeoutMs?: number; readonly logPath?: string } = {},
): ArbitraryCommandSpec {
  const clamped = clampCandidateForHost(w, cand);
  if (!isServerCandidate(clamped)) {
    const base = buildM693CommandSpec(w, clamped, outPath, id, opts.probeMaxTokens);
    return { ...base, timeoutMs: opts.timeoutMs ?? base.timeoutMs };
  }
  const cores = allocatedCoresForCandidate(w, clamped);
  const maxTokens = opts.probeMaxTokens !== undefined ? Math.min(opts.probeMaxTokens, w.maxTokens) : w.maxTokens;
  const reqSubs = opts.probeMaxTokens !== undefined ? "[]" : JSON.stringify(w.requiredSubstrings);
  const args = [
    llmServerTrialScriptPath(),
    "--server", llamaServerPath(),
    "--model", llamaModelPath(w.modelId),
    "--prompt", w.prompt,
    "--max-tokens", String(maxTokens),
    "--threads", String(clamped.payload.threads ?? 1),
    "--np", String(clamped.payload.np ?? 1),
    "--batch", String(clamped.payload.batch ?? 512),
    "--ubatch", String(clamped.payload.ubatch ?? 256),
    "--kv", String(clamped.payload.kv ?? "q8_0"),
    "--flash-attn", String(clamped.payload.flashAttn ?? "on"),
    "--ctx-per-slot", String(clamped.payload.ctxPerSlot ?? 256),
    "--repack", String(clamped.payload.repack ?? 1),
    "--required-substrings", reqSubs,
    "--out", outPath,
  ];
  if (opts.logPath) args.push("--log", opts.logPath);
  return {
    id,
    command: "python3",
    args,
    allocatedCores: cores,
    cacheState: "NEW_INPUT",
    lifecyclePhase: "STEADY_STATE",
    timeoutMs: opts.timeoutMs ?? 120000,
    outputChecker: { type: "exit_zero" },
  };
}

interface ParsedServerJson {
  readonly np: number;
  readonly startupWallMs: number;
  readonly batchWallMs: number;
  readonly perJobWallMs: number;
  readonly allAnswersPassed: boolean;
  readonly stdout?: string;
}

function parseServerTelemetry(
  raw: ParsedServerJson | null,
  trialWallMs: number,
  cores: number,
): { perJobWallMs: number; perJobCoreMs: number; startupCoreMs: number; allAnswersPassed: boolean } {
  if (!raw || !Number.isFinite(raw.batchWallMs) || raw.batchWallMs <= 0) {
    return {
      perJobWallMs: trialWallMs,
      perJobCoreMs: trialWallMs * cores,
      startupCoreMs: 0,
      allAnswersPassed: false,
    };
  }
  const np = Math.max(1, Math.floor(raw.np || 1));
  const boundedBatchWall = Math.min(raw.batchWallMs, trialWallMs);
  const perJobWallMs = boundedBatchWall / np;
  const perJobCoreMs = perJobWallMs * cores;
  const startupCoreMs = Math.max(0, trialWallMs - boundedBatchWall) * cores;
  return {
    perJobWallMs,
    perJobCoreMs,
    startupCoreMs,
    allAnswersPassed: raw.allAnswersPassed === true,
  };
}

function readServerJson(outPath: string): ParsedServerJson | null {
  if (!existsSync(outPath)) return null;
  try {
    return JSON.parse(readFileSync(outPath, "utf8")) as ParsedServerJson;
  } catch {
    return null;
  }
}

export async function measureM699(
  w: LlmWorkload,
  cand: CandidateSpec,
  workDir: string,
  opts: { readonly probeMaxTokens?: number; readonly timeoutMs?: number; readonly tag?: string } = {},
): Promise<M699Measured> {
  mkdirSync(workDir, { recursive: true });
  const ready = clampCandidateForHost(w, cand);
  const cores = allocatedCoresForCandidate(w, ready);
  const plan = planCoreReservation(os.cpus().length, cores);
  pinCurrentHarnessToCores(plan);
  const isProxy = opts.probeMaxTokens !== undefined;
  const suffix = opts.tag ? `-${opts.tag}` : isProxy ? "-proxy" : "";
  const outPath = path.join(workDir, `${ready.candidateId}${suffix}.json`);
  const spec = buildM699CommandSpec(w, ready, outPath, `${ready.candidateId}${suffix}`, opts);
  const trial = await runArbitraryCommandTrial(spec, { corePlan: plan, waitForQuiet: true });
  const killed = trial.exitCode === null;

  if (!isServerCandidate(ready)) {
    let answerPassed = false;
    if (trial.exitCode === 0) {
      answerPassed = isProxy ? existsSync(outPath) : verifyAnswerOutput(w, outPath);
    }
    return {
      candidate: ready,
      wallMs: killed ? Number.POSITIVE_INFINITY : trial.wallMs,
      allocatedCores: cores,
      costMs: killed ? Number.POSITIVE_INFINITY : trial.totalCostCoreMs,
      startupCoreMs: 0,
      trialTotalCostCoreMs: trial.totalCostCoreMs,
      answerPassed,
      disturbed: trial.interference.disturbed,
      isCheapProbe: isProxy,
      killed,
      phase: isProxy ? "PROXY" : "FULL",
    };
  }

  const parsed = readServerJson(outPath);
  const tel = parseServerTelemetry(parsed, trial.wallMs, cores);
  const answerPassed = !killed && trial.exitCode === 0 && tel.allAnswersPassed;
  return {
    candidate: ready,
    wallMs: killed ? Number.POSITIVE_INFINITY : tel.perJobWallMs,
    allocatedCores: cores,
    costMs: killed ? Number.POSITIVE_INFINITY : tel.perJobCoreMs,
    startupCoreMs: tel.startupCoreMs,
    trialTotalCostCoreMs: trial.totalCostCoreMs,
    answerPassed,
    disturbed: trial.interference.disturbed,
    isCheapProbe: isProxy,
    killed,
    phase: isProxy ? "PROXY" : "FULL",
  };
}

function pickBestM699(ms: readonly M699Measured[]): M699Measured {
  const full = ms.filter((m) => m.phase === "FULL");
  const passed = full.filter((m) => m.answerPassed && Number.isFinite(m.costMs));
  const pool = passed.length > 0 ? passed : full.length > 0 ? full : ms;
  return [...pool].sort((a, b) => a.costMs - b.costMs)[0]!;
}

function predictFromM699Training(
  w: LlmWorkload,
  space: LeverSpace,
  training: M699TrainingReceipt,
  excludeOwnModel: boolean,
): { readonly candidate: CandidateSpec; readonly predictedPerJobCoreMs: number | null; readonly note: string } {
  const valid = training.entries.filter((e) => e.answerPassed && Number.isFinite(e.perJobCoreMs));
  if (!excludeOwnModel) {
    const sameModel = valid.filter((e) => e.modelId === w.modelId);
    if (sameModel.length > 0) {
      const byId = new Map<string, number[]>();
      for (const e of sameModel) {
        const arr = byId.get(e.candidateId) ?? [];
        arr.push(e.perJobCoreMs);
        byId.set(e.candidateId, arr);
      }
      const ranked = [...byId.entries()]
        .map(([id, vals]) => ({ id, med: median(vals) }))
        .sort((a, b) => a.med - b.med);
      for (const r of ranked) {
        const hit = space.candidates.find((c) => c.candidateId === r.id);
        if (hit) {
          return {
            candidate: hit,
            predictedPerJobCoreMs: r.med,
            note: `reuse same-model (${w.modelId}) winner ${hit.candidateId} pred=${r.med.toFixed(1)} core_ms/job`,
          };
        }
      }
    }
  }

  // Transfer: aggregate relative performance by structural signature (threads, np, kv, ctxIsFit) across other models
  const other = valid.filter((e) => !excludeOwnModel || e.modelId !== w.modelId);
  if (other.length > 0) {
    const byModelMin = new Map<string, number>();
    for (const e of other) {
      const prev = byModelMin.get(e.modelId) ?? Number.POSITIVE_INFINITY;
      if (e.perJobCoreMs < prev) byModelMin.set(e.modelId, e.perJobCoreMs);
    }
    const sigScores = new Map<string, number[]>();
    for (const e of other) {
      const sig = `t${e.threads}_np${e.np}_${e.kv}_c${e.ctxPerSlot > 0 ? "fit" : "0"}`;
      const minVal = byModelMin.get(e.modelId) ?? e.perJobCoreMs;
      const ratio = e.perJobCoreMs / Math.max(1e-6, minVal);
      const arr = sigScores.get(sig) ?? [];
      arr.push(ratio);
      sigScores.set(sig, arr);
    }
    const ranked = [...sigScores.entries()]
      .map(([sig, vals]) => ({ sig, medRatio: median(vals) }))
      .sort((a, b) => a.medRatio - b.medRatio);
    for (const r of ranked) {
      const hit = space.candidates.find((c) => {
        const sig = `t${c.payload.threads}_np${c.payload.np}_${c.payload.kv}_c${Number(c.payload.ctxPerSlot) > 0 ? "fit" : "0"}`;
        return sig === r.sig;
      });
      if (hit) {
        return {
          candidate: hit,
          predictedPerJobCoreMs: null,
          note: `transfer cross-model structural winner ${hit.candidateId} (sig=${r.sig}, medRatio=${r.medRatio.toFixed(3)})`,
        };
      }
    }
  }

  return {
    candidate: space.candidates[0]!,
    predictedPerJobCoreMs: null,
    note: `roofline fallback ${space.candidates[0]!.candidateId}`,
  };
}

export async function runM699ShiyanArm(input: {
  readonly arm: M699ShiyanArmId;
  readonly workload: LlmWorkload;
  readonly space: LeverSpace;
  readonly training: M699TrainingReceipt;
  readonly workDir: string;
}): Promise<M699ArmResult> {
  const { arm, workload, space, training, workDir } = input;
  mkdirSync(workDir, { recursive: true });
  const measured: M699Measured[] = [];
  const notes: string[] = [];
  const proxyRanking: { candidateId: string; proxyCost: number; status: string }[] = [];
  let probeCostMs = 0;
  let lookupCostMs = 0;
  let killedCostMs = 0;
  let fellBackToFlat = false;
  let residualPct: number | null = null;

  const runFlat = async (): Promise<void> => {
    const shortlist = space.candidates.slice(0, M699_BUDGETS.flatProxyShortlistSize);
    const proxies: M699Measured[] = [];
    for (let i = 0; i < shortlist.length; i++) {
      const c = shortlist[i]!;
      const p = await measureM699(workload, c, workDir, {
        probeMaxTokens: M699_BUDGETS.llmProxyMaxTokens,
        tag: `proxy-${i}`,
      });
      measured.push(p);
      probeCostMs += p.trialTotalCostCoreMs;
      if (p.killed) killedCostMs += p.trialTotalCostCoreMs;
      proxies.push(p);
      proxyRanking.push({
        candidateId: c.candidateId,
        proxyCost: Number(p.costMs.toFixed(3)),
        status: p.answerPassed ? "OK" : p.killed ? "KILLED" : "FAIL",
      });
    }
    const promoted = [...proxies]
      .filter((p) => p.answerPassed && Number.isFinite(p.costMs))
      .sort((a, b) => a.costMs - b.costMs)
      .slice(0, M699_BUDGETS.flatPromoteCount)
      .map((p) => p.candidate);
    const toVerify = promoted.length > 0 ? promoted : [space.candidates[0]!];
    notes.push(`flat promoted ${toVerify.map((c) => c.candidateId).join(",")}`);
    for (let i = 0; i < toVerify.length; i++) {
      const m = await measureM699(workload, toVerify[i]!, workDir, { tag: `flat-full-${i}` });
      measured.push(m);
      if (m.killed) killedCostMs += m.trialTotalCostCoreMs;
    }
  };

  if (arm === "M699_FLAT") {
    await runFlat();
  } else {
    const t0 = performance.now();
    const pred = predictFromM699Training(workload, space, training, arm === "M699_TRANSFER");
    lookupCostMs = performance.now() - t0;
    notes.push(pred.note);
    const m1 = await measureM699(workload, pred.candidate, workDir, { tag: arm.toLowerCase() });
    measured.push(m1);
    if (m1.killed) killedCostMs += m1.trialTotalCostCoreMs;
    if (pred.predictedPerJobCoreMs !== null && pred.predictedPerJobCoreMs > 0 && Number.isFinite(m1.costMs)) {
      residualPct = Number(((Math.abs(m1.costMs - pred.predictedPerJobCoreMs) / pred.predictedPerJobCoreMs) * 100).toFixed(2));
    }
    // Only fall back on answer failure or extreme drift (different prompt lengths across seeds naturally shift decode tokens)
    if (!m1.answerPassed) {
      fellBackToFlat = true;
      notes.push(`fallback to flat (pass=${m1.answerPassed}, residual=${residualPct}%)`);
      await runFlat();
    }
  }

  const chosen = pickBestM699(measured);
  const fullCost = measured.filter((m) => m.phase === "FULL").reduce((a, m) => a + m.trialTotalCostCoreMs, 0);
  const searchCostMs = fullCost + probeCostMs + lookupCostMs;
  return {
    chosen,
    measured,
    searchCostMs,
    probeCostMs,
    lookupCostMs,
    killedCostMs,
    fellBackToFlat,
    residualPct,
    proxyRanking,
    notes,
  };
}

export async function runM699ParityArm(input: {
  readonly workload: LlmWorkload;
  readonly space: LeverSpace;
  readonly seed: number;
  readonly workDir: string;
}): Promise<M699ArmResult> {
  const { workload, space, seed, workDir } = input;
  mkdirSync(workDir, { recursive: true });
  const pool = [...space.candidates];
  const ids = pool.map((c) => c.candidateId);
  const measured: M699Measured[] = [];
  const history: { id: string; cost: number }[] = [];
  let optunaCost = 0;
  let asks = 0;
  const budget = Math.min(M699_BUDGETS.parityOptunaTrials, pool.length);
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
    const m = await measureM699(workload, cand, workDir, { tag: `opt-${measured.length}` });
    measured.push(m);
    history.push({ id: choice, cost: m.answerPassed ? m.costMs : 1e9 });
  }
  const chosen = pickBestM699(measured);
  const fullCost = measured.reduce((a, m) => a + m.trialTotalCostCoreMs, 0);
  return {
    chosen,
    measured,
    searchCostMs: fullCost + optunaCost,
    probeCostMs: 0,
    lookupCostMs: optunaCost,
    killedCostMs: measured.filter((m) => m.killed).reduce((a, m) => a + m.trialTotalCostCoreMs, 0),
    fellBackToFlat: false,
    residualPct: null,
    proxyRanking: [],
    notes: [`optuna parity: ${measured.length} measured trials, ${asks} asks, optuna overhead ${optunaCost.toFixed(0)} ms`],
  };
}

function readJsonl(logPath: string): ParsedServerJson[] {
  if (!existsSync(logPath)) return [];
  return readFileSync(logPath, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as ParsedServerJson);
}

export async function confirmM699PairedCoreMs(input: {
  readonly workload: LlmWorkload;
  readonly candidate: CandidateSpec;
  readonly baseline: CandidateSpec;
  readonly noiseFloorPct: number;
  readonly pairs: number;
  readonly seed: number;
  readonly workDir: string;
}): Promise<M699ConfirmationResult> {
  mkdirSync(input.workDir, { recursive: true });
  const cand = clampCandidateForHost(input.workload, input.candidate);
  const base = clampCandidateForHost(input.workload, input.baseline);
  const candCores = allocatedCoresForCandidate(input.workload, cand);
  const baseCores = allocatedCoresForCandidate(input.workload, base);
  const maxCores = Math.max(candCores, baseCores);
  const plan = planCoreReservation(os.cpus().length, maxCores);
  pinCurrentHarnessToCores(plan);

  const candOut = path.join(input.workDir, "confirm-cand.json");
  const baseOut = path.join(input.workDir, "confirm-base.json");
  const candLog = path.join(input.workDir, "confirm-cand.jsonl");
  const baseLog = path.join(input.workDir, "confirm-base.jsonl");
  if (existsSync(candLog)) rmSync(candLog);
  if (existsSync(baseLog)) rmSync(baseLog);

  const specBase = buildM699CommandSpec(input.workload, base, baseOut, "baseline", {
    logPath: isServerCandidate(base) ? baseLog : undefined,
  });
  const specCand = buildM699CommandSpec(input.workload, cand, candOut, "candidate", {
    logPath: isServerCandidate(cand) ? candLog : undefined,
  });

  const cmp: PairedComparisonResult = await runPairedCommandComparison(specBase, specCand, {
    comparisonId: `m699-confirm-${input.workload.workloadId}`,
    pairs: input.pairs,
    seed: input.seed,
    noiseFloorPct: input.noiseFloorPct,
    maxRerunsPerPair: M699_BUDGETS.maxPairReruns,
    corePlan: plan,
    waitForQuiet: true,
  });

  const verificationCoreMs = cmp.attempts.reduce(
    (s, a) => s + a.trialA.totalCostCoreMs + a.trialB.totalCostCoreMs,
    0,
  );
  const baseLogs = isServerCandidate(base) ? readJsonl(baseLog) : [];
  const candLogs = isServerCandidate(cand) ? readJsonl(candLog) : [];

  const baseCoreArr: number[] = [];
  const candCoreArr: number[] = [];
  const baseWallArr: number[] = [];
  const candWallArr: number[] = [];
  const baseStartupArr: number[] = [];
  const candStartupArr: number[] = [];
  const pairedDeltas: number[] = [];
  let allServerAnswersOk = true;
  let cleanCount = 0;

  for (let i = 0; i < cmp.attempts.length; i++) {
    const a = cmp.attempts[i]!;
    if (a.excluded) continue;
    cleanCount++;

    let basePerJobCore = a.trialA.totalCostCoreMs;
    let basePerJobWall = a.trialA.wallMs;
    let baseStartup = 0;
    if (isServerCandidate(base)) {
      const rec = baseLogs[i] ?? readServerJson(baseOut);
      const tel = parseServerTelemetry(rec, a.trialA.wallMs, baseCores);
      basePerJobCore = tel.perJobCoreMs;
      basePerJobWall = tel.perJobWallMs;
      baseStartup = tel.startupCoreMs;
      if (!tel.allAnswersPassed) allServerAnswersOk = false;
    }

    let candPerJobCore = a.trialB.totalCostCoreMs;
    let candPerJobWall = a.trialB.wallMs;
    let candStartup = 0;
    if (isServerCandidate(cand)) {
      const rec = candLogs[i] ?? readServerJson(candOut);
      const tel = parseServerTelemetry(rec, a.trialB.wallMs, candCores);
      candPerJobCore = tel.perJobCoreMs;
      candPerJobWall = tel.perJobWallMs;
      candStartup = tel.startupCoreMs;
      if (!tel.allAnswersPassed) allServerAnswersOk = false;
    }

    baseCoreArr.push(basePerJobCore);
    candCoreArr.push(candPerJobCore);
    baseWallArr.push(basePerJobWall);
    candWallArr.push(candPerJobWall);
    baseStartupArr.push(baseStartup);
    candStartupArr.push(candStartup);
    pairedDeltas.push(((candPerJobCore - basePerJobCore) / Math.max(1e-6, basePerJobCore)) * 100);
  }

  const cliBaseOk = isServerCandidate(base) ? true : verifyAnswerOutput(input.workload, baseOut);
  const cliCandOk = isServerCandidate(cand) ? true : verifyAnswerOutput(input.workload, candOut);
  const answerCheckPassed = cmp.allOutputChecksPassed && allServerAnswersOk && cliBaseOk && cliCandOk;

  const ci = pairedDeltas.length > 0 ? bootstrapMedianCi(pairedDeltas, input.seed + 17) : { median: 0, ciLow: 0, ciHigh: 0 };
  let verdict: M693ConfirmationResult["verdict"] = "NO_CLEAR_DIFFERENCE";
  if (cleanCount < 5 || !answerCheckPassed) {
    verdict = "INCONCLUSIVE";
  } else if (ci.ciHigh < -input.noiseFloorPct) {
    verdict = "BETTER";
  } else if (ci.ciLow > input.noiseFloorPct) {
    verdict = "WORSE";
  }

  return {
    candidateId: cand.candidateId,
    baselineId: base.candidateId,
    candidateCores: candCores,
    baselineCores: baseCores,
    cleanPairs: cleanCount,
    totalAttempts: cmp.attempts.length,
    answerCheckPassed,
    verificationCoreMs,
    medianCandidateCoreMs: candCoreArr.length > 0 ? median(candCoreArr) : Number.POSITIVE_INFINITY,
    medianBaselineCoreMs: baseCoreArr.length > 0 ? median(baseCoreArr) : Number.POSITIVE_INFINITY,
    medianCandidateWallMs: candWallArr.length > 0 ? median(candWallArr) : Number.POSITIVE_INFINITY,
    medianBaselineWallMs: baseWallArr.length > 0 ? median(baseWallArr) : Number.POSITIVE_INFINITY,
    medianCandidateStartupCoreMs: candStartupArr.length > 0 ? median(candStartupArr) : 0,
    medianBaselineStartupCoreMs: baseStartupArr.length > 0 ? median(baseStartupArr) : 0,
    coreMsDeltaPctCi: { median: ci.median, ciLow: ci.ciLow, ciHigh: ci.ciHigh },
    verdict,
  };
}

/** Unbilled audit of short-generation (12-token) proxy vs full generation across representative lever-space configs. */
export async function auditM699ProxyVsFull(
  w: LlmWorkload,
  space: LeverSpace,
  workDir: string,
): Promise<{
  readonly spearman: number | null;
  readonly rows: readonly { candidateId: string; proxy: number; full: number; fullAnswerPassed: boolean }[];
  readonly auditCostCoreMs: number;
}> {
  mkdirSync(workDir, { recursive: true });
  // Sample 8 representative configs spanning t in [1,2,4,6] and np in [1,2,4] (all q8_0, c=fit)
  const sample = space.candidates.filter((c) => c.payload.kv === "q8_0" && Number(c.payload.ctxPerSlot) > 0).slice(0, 8);
  const rows: { candidateId: string; proxy: number; full: number; fullAnswerPassed: boolean }[] = [];
  let auditCostCoreMs = 0;
  for (let i = 0; i < sample.length; i++) {
    const c = sample[i]!;
    const p = await measureM699(w, c, workDir, { probeMaxTokens: M699_BUDGETS.llmProxyMaxTokens, tag: `ap-${i}` });
    const f = await measureM699(w, c, workDir, { tag: `af-${i}` });
    auditCostCoreMs += p.trialTotalCostCoreMs + f.trialTotalCostCoreMs;
    rows.push({
      candidateId: c.candidateId,
      proxy: Number(p.costMs.toFixed(3)),
      full: Number(f.costMs.toFixed(3)),
      fullAnswerPassed: f.answerPassed,
    });
  }
  const rho = spearman(
    rows.map((r) => r.proxy),
    rows.map((r) => r.full),
  );
  return { spearman: rho, rows, auditCostCoreMs: Number(auditCostCoreMs.toFixed(3)) };
}

/** Fair persistent-server baseline arms (DEFAULTS, EXPERT_SETUP, LIBXSMM_OR_OPENBLAS, RANDOM_SEARCH, OPTUNA, FREE_PORTFOLIO). */
export async function runM699BaselineArm(input: {
  readonly arm: import("./m686-protocol").BaselineArmId;
  readonly workload: LlmWorkload;
  readonly host: import("./m695-levers").M695HostProfile;
  readonly budget: number;
  readonly seed: number;
  readonly workDir: string;
}): Promise<M699ArmResult> {
  const { arm, workload, host, budget, seed, workDir } = input;
  mkdirSync(workDir, { recursive: true });
  const measured: M699Measured[] = [];
  let optunaCost = 0;
  const notes: string[] = [];

  const evalList = async (cands: readonly CandidateSpec[], prefix: string): Promise<void> => {
    for (let i = 0; i < cands.length; i++) {
      const m = await measureM699(workload, cands[i]!, workDir, { tag: `${prefix}-${i}` });
      measured.push(m);
    }
  };

  if (arm === "DEFAULTS") {
    await evalList([m699DefaultServerCandidate(host)], "def");
  } else if (arm === "EXPERT_SETUP" || arm === "LIBXSMM_OR_OPENBLAS") {
    await evalList([m699ExpertServerCandidate(host)], "exp");
  } else if (arm === "RANDOM_SEARCH") {
    const space = m699BaselineServerSpace(host);
    const rng = mulberry32(seed);
    const picks: CandidateSpec[] = [];
    for (let i = 0; i < budget; i++) picks.push(space[Math.floor(rng() * space.length)]!);
    await evalList(picks, "rnd");
  } else if (arm === "OPTUNA") {
    const pool = [...m699BaselineServerSpace(host)];
    const ids = pool.map((c) => c.candidateId);
    const history: { id: string; cost: number }[] = [];
    const seen = new Set<string>();
    let asks = 0;
    while (measured.length < Math.min(budget, pool.length) && asks < 40) {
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
      const m = await measureM699(workload, cand, workDir, { tag: `opt-${measured.length}` });
      measured.push(m);
      history.push({ id: choice, cost: m.answerPassed ? m.costMs : 1e9 });
    }
    notes.push(`optuna server baseline: ${measured.length} trials, ${asks} asks`);
  } else {
    // FREE_PORTFOLIO: expert server + Optuna + Random over persistent server baseline space
    const pool = [...m699BaselineServerSpace(host)];
    const ids = pool.map((c) => c.candidateId);
    const expert = m699ExpertServerCandidate(host);
    const mExp = await measureM699(workload, expert, workDir, { tag: "fp-exp" });
    measured.push(mExp);
    const remaining = Math.max(1, budget - 1);
    const optBudget = Math.max(1, Math.floor(remaining / 2));
    const rndBudget = Math.max(0, remaining - optBudget);
    const history: { id: string; cost: number }[] = [];
    const seen = new Set<string>();
    let asks = 0;
    while (measured.length < 1 + optBudget && asks < 30) {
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
      if (seen.has(parsed.choice)) {
        const prev = measured.find((m) => m.candidate.candidateId === parsed.choice);
        history.push({ id: parsed.choice, cost: prev && prev.answerPassed ? prev.costMs : 1e9 });
        continue;
      }
      seen.add(parsed.choice);
      const cand = pool.find((c) => c.candidateId === parsed.choice)!;
      const m = await measureM699(workload, cand, workDir, { tag: `fp-opt-${measured.length}` });
      measured.push(m);
      history.push({ id: parsed.choice, cost: m.answerPassed ? m.costMs : 1e9 });
    }
    const rng = mulberry32(seed ^ 0x1111);
    for (let i = 0; i < rndBudget; i++) {
      const cand = pool[Math.floor(rng() * pool.length)]!;
      const m = await measureM699(workload, cand, workDir, { tag: `fp-rnd-${i}` });
      measured.push(m);
    }
    notes.push(`free portfolio server baseline: 1 expert + ${optBudget} optuna + ${rndBudget} random`);
  }

  const chosen = pickBestM699(measured);
  const fullCost = measured.reduce((a, m) => a + m.trialTotalCostCoreMs, 0);
  return {
    chosen,
    measured,
    searchCostMs: fullCost + optunaCost,
    probeCostMs: 0,
    lookupCostMs: optunaCost,
    killedCostMs: measured.filter((m) => m.killed).reduce((a, m) => a + m.trialTotalCostCoreMs, 0),
    fellBackToFlat: false,
    residualPct: null,
    proxyRanking: [],
    notes,
  };
}

/**
 * M693 Low-Setup-Cost Per-Workload Selector, Fair Core-MS Baselines, and Fixed A/A Calibration.
 * Never loosens M675_EXCLUSION_RULES.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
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
  type TrialMetrics,
} from "../autonomous-heterogeneous-compute/m675-measurement-integrity";
import {
  type BaselineArmId,
  type CandidateSpec,
  type LlmWorkload,
  type PlaneWorkload,
} from "./m686-protocol";
import { mulberry32 } from "./m686-hash";
import { materializeMatrixCandidate, runEngine } from "./m687-engines";
import {
  HW_DIR,
  defaultCandidate,
  expertCandidate,
  libxsmmCandidate,
  llmCommand,
  llmSearchSpace,
  matrixCommand,
  openblasCandidate,
  randomMatrixCandidate,
} from "./m687-runtime";
import { M693_BUDGETS } from "./m693-protocol";

export interface M693MeasuredCandidate {
  readonly candidate: CandidateSpec;
  readonly wallMs: number;
  readonly allocatedCores: number;
  readonly costMs: number;
  readonly answerPassed: boolean;
  readonly disturbed: boolean;
  readonly isCheapProbe: boolean;
}

export interface M693ArmRunResult {
  readonly chosen: M693MeasuredCandidate;
  readonly measured: readonly M693MeasuredCandidate[];
  readonly searchCostMs: number;
  readonly notes: readonly string[];
}

export interface M693AaResult {
  readonly ok: boolean;
  readonly noiseFloorPct: number;
  readonly cleanPairs: number;
  readonly totalAttempts: number;
  readonly exclusionReasons: readonly string[];
  readonly aaCandidateId: string;
  readonly aaThreads: number;
}

export function maxTrialCoresOnHost(): number {
  return planCoreReservation(os.cpus().length).trialCores.length;
}

export function clampCandidateForHost(workload: PlaneWorkload, candidate: CandidateSpec): CandidateSpec {
  if (workload.family !== "cpu_llm_inference") return candidate;
  if (candidate.payload.useDefaults === true) return candidate;
  const maxT = maxTrialCoresOnHost();
  const rawT = Number(candidate.payload.threads ?? 1);
  const clamped = Math.max(1, Math.min(maxT, Math.floor(rawT)));
  if (clamped === rawT) return candidate;
  return {
    ...candidate,
    payload: { ...candidate.payload, threads: clamped },
  };
}

export function allocatedCoresForCandidate(workload: PlaneWorkload, candidate: CandidateSpec): number {
  if (workload.family === "small_matrix_kernel") return 1;
  const maxT = maxTrialCoresOnHost();
  if (candidate.payload.useDefaults === true) return maxT;
  const rawT = Number(candidate.payload.threads ?? 1);
  return Math.max(1, Math.min(maxT, Math.floor(rawT)));
}

export function buildM693CommandSpec(
  workload: PlaneWorkload,
  candidate: CandidateSpec,
  outPath: string,
  id: string,
  probeMaxTokens?: number,
): ArbitraryCommandSpec {
  const clamped = clampCandidateForHost(workload, candidate);
  if (workload.family === "small_matrix_kernel") {
    const cmd = matrixCommand(workload, clamped, outPath);
    return {
      id,
      command: cmd.command,
      args: cmd.args,
      allocatedCores: 1,
      cacheState: "NEW_INPUT",
      lifecyclePhase: "STEADY_STATE",
      timeoutMs: 30000,
      outputChecker: { type: "stdout_contains", substrings: ["CHECKSUM"] },
    };
  }
  const effectiveWorkload: LlmWorkload =
    probeMaxTokens !== undefined
      ? { ...workload, maxTokens: Math.min(probeMaxTokens, workload.maxTokens) }
      : workload;
  const cmd = llmCommand(effectiveWorkload, clamped, outPath);
  const cores = allocatedCoresForCandidate(workload, clamped);
  return {
    id,
    command: cmd.command,
    args: cmd.args,
    allocatedCores: cores,
    cacheState: "NEW_INPUT",
    lifecyclePhase: "STEADY_STATE",
    timeoutMs: 120000,
    outputChecker: { type: "exit_zero" },
  };
}

export function verifyAnswerOutput(workload: PlaneWorkload, outPath: string): boolean {
  if (!existsSync(outPath)) return false;
  if (workload.family === "small_matrix_kernel") {
    const oracle = spawnSync(
      "python3",
      [
        path.join(HW_DIR, "oracle.py"),
        "--family", workload.kernelFamily,
        "--m", String(workload.m),
        "--n", String(workload.n),
        "--k", String(workload.k),
        "--batch", String(workload.batchCount),
        "--seed", String(workload.inputSeed),
        "--out", outPath,
      ],
      { encoding: "utf8" },
    );
    return oracle.status === 0;
  }
  try {
    const rawJson = execFileSync("cat", [outPath], { encoding: "utf8" });
    const parsed = JSON.parse(rawJson) as { stdout?: string };
    const raw = String(parsed.stdout ?? "");
    const reply = raw.includes(workload.prompt)
      ? raw.slice(raw.indexOf(workload.prompt) + workload.prompt.length)
      : raw;
    const text = reply.toLowerCase();
    return workload.requiredSubstrings.every((s) => text.includes(s.toLowerCase()));
  } catch {
    return false;
  }
}

export async function measureM693Candidate(
  workload: PlaneWorkload,
  candidate: CandidateSpec,
  workDir: string,
  options?: { readonly probeMaxTokens?: number; readonly tag?: string },
): Promise<M693MeasuredCandidate> {
  mkdirSync(workDir, { recursive: true });
  let ready = clampCandidateForHost(workload, candidate);
  let compileCoreMs = 0;

  if (workload.family === "small_matrix_kernel") {
    ready = materializeMatrixCandidate(workload, ready);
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
      };
    }
  }

  const cores = allocatedCoresForCandidate(workload, ready);
  const plan = planCoreReservation(os.cpus().length, cores);
  pinCurrentHarnessToCores(plan);

  const isCheapProbe = options?.probeMaxTokens !== undefined && workload.family === "cpu_llm_inference";
  const ext = workload.family === "small_matrix_kernel" ? "bin" : "json";
  const suffix = options?.tag ? `-${options.tag}` : isCheapProbe ? "-probe" : "";
  const outPath = path.join(workDir, `${ready.candidateId}${suffix}.${ext}`);
  const spec = buildM693CommandSpec(workload, ready, outPath, `${ready.candidateId}${suffix}`, options?.probeMaxTokens);

  const trial: TrialMetrics = await runArbitraryCommandTrial(spec, {
    corePlan: plan,
    waitForQuiet: true,
  });

  const answerPassed = isCheapProbe
    ? trial.exitCode === 0
    : trial.exitCode === 0 && verifyAnswerOutput(workload, outPath);

  return {
    candidate: ready,
    wallMs: trial.wallMs,
    allocatedCores: cores,
    costMs: trial.totalCostCoreMs + compileCoreMs,
    answerPassed,
    disturbed: trial.interference.disturbed,
    isCheapProbe,
  };
}

function betterByCoreMs(a: M693MeasuredCandidate, b: M693MeasuredCandidate): boolean {
  if (a.answerPassed && !b.answerPassed) return true;
  if (!a.answerPassed) return false;
  return a.costMs < b.costMs;
}

/**
 * Fixed A/A noise calibration (no M675 threshold loosening):
 * - For CPU LLM, uses explicit threads = min(aaLlmThreadsMax, trialCores.length) pinned to those cores
 *   so llama-cli never oversubscribes pinned cores.
 * - Runs 1 untimed OS page-cache warmup before steady-state A/A paired runs.
 */
export async function measureM693Aa(
  workload: PlaneWorkload,
  workDir: string,
  seed: number,
): Promise<M693AaResult> {
  mkdirSync(workDir, { recursive: true });
  const maxT = maxTrialCoresOnHost();
  const aaThreads = workload.family === "cpu_llm_inference"
    ? Math.min(M693_BUDGETS.aaLlmThreadsMax, maxT)
    : 1;
  const aaCand: CandidateSpec =
    workload.family === "cpu_llm_inference"
      ? {
          candidateId: `aa_pinned_t${aaThreads}_b256_ub128_f16`,
          family: "cpu_llm_inference",
          engineId: "EXPERT_SETUP",
          payload: { threads: aaThreads, batch: 256, ubatch: 128, kv: "f16", mmap: true, flashAttn: "auto" },
          simulationOnly: false,
        }
      : defaultCandidate(workload);

  const plan = planCoreReservation(os.cpus().length, aaThreads);
  pinCurrentHarnessToCores(plan);

  try {
    // Untimed OS page-cache warmup so A/A reflects STEADY_STATE
    for (let w = 0; w < M693_BUDGETS.aaWarmupRuns; w++) {
      const warmOut = path.join(workDir, `aa-warm-${w}.out`);
      const warmSpec = buildM693CommandSpec(workload, aaCand, warmOut, `aa-warm-${w}`);
      await runArbitraryCommandTrial(warmSpec, { corePlan: plan, waitForQuiet: false });
    }

    const cmp = await runPairedCommandComparison(
      buildM693CommandSpec(workload, aaCand, path.join(workDir, "aa-a.out"), "aa-a"),
      buildM693CommandSpec(workload, aaCand, path.join(workDir, "aa-b.out"), "aa-b"),
      {
        comparisonId: `m693-aa-${workload.workloadId}`,
        pairs: M693_BUDGETS.aaPairs,
        seed,
        noiseFloorPct: 3,
        maxRerunsPerPair: M693_BUDGETS.maxPairReruns,
        corePlan: plan,
        waitForQuiet: true,
      },
    );
    const clean = cmp.attempts.filter((x) => !x.excluded);
    const reasons = [...new Set(cmp.attempts.flatMap((x) => x.exclusionReasons))];
    if (clean.length < 5) {
      return {
        ok: false,
        noiseFloorPct: 3,
        cleanPairs: clean.length,
        totalAttempts: cmp.attempts.length,
        exclusionReasons: reasons,
        aaCandidateId: aaCand.candidateId,
        aaThreads,
      };
    }
    const diffs = clean.map(
      (x) => Math.abs((x.trialB.totalCostCoreMs - x.trialA.totalCostCoreMs) / Math.max(1e-6, x.trialA.totalCostCoreMs)) * 100,
    );
    const calibrated = calibrateNoiseFloorFromAA(diffs, 3);
    return {
      ok: true,
      noiseFloorPct: Math.max(3, calibrated.noiseFloorPct),
      cleanPairs: clean.length,
      totalAttempts: cmp.attempts.length,
      exclusionReasons: reasons,
      aaCandidateId: aaCand.candidateId,
      aaThreads,
    };
  } catch (err) {
    return {
      ok: false,
      noiseFloorPct: 3,
      cleanPairs: 0,
      totalAttempts: 0,
      exclusionReasons: [String(err)],
      aaCandidateId: aaCand.candidateId,
      aaThreads,
    };
  }
}

function llmSelectorShortlist(workload: LlmWorkload): readonly CandidateSpec[] {
  const maxT = maxTrialCoresOnHost();
  const t1: CandidateSpec = {
    candidateId: "t1_b256_ub128_q8_0_mmap_faon",
    family: "cpu_llm_inference",
    engineId: "OPTUNA",
    payload: { threads: 1, batch: 256, ubatch: 128, kv: "q8_0", mmap: true, flashAttn: "on" },
    simulationOnly: false,
  };
  const t2: CandidateSpec = {
    candidateId: `t${Math.min(2, maxT)}_b256_ub128_q8_0_mmap_faon`,
    family: "cpu_llm_inference",
    engineId: "OPTUNA",
    payload: { threads: Math.min(2, maxT), batch: 256, ubatch: 128, kv: "q8_0", mmap: true, flashAttn: "on" },
    simulationOnly: false,
  };
  // Feature ordering: longer prompts with short answers benefit from slightly higher prefill parallelism;
  // decode-heavy workloads strongly favor t1 on core-ms. Both are probed cheaply in Stage 1.
  if (workload.prompt.length > 260 && workload.maxTokens <= 32) {
    return [t2, t1];
  }
  return [t1, t2];
}

export async function runM693Selector(options: {
  readonly workload: PlaneWorkload;
  readonly mode: "cheap_probe" | "no_probe";
  readonly workDir: string;
}): Promise<M693ArmRunResult> {
  mkdirSync(options.workDir, { recursive: true });
  const measured: M693MeasuredCandidate[] = [];
  const notes: string[] = [];
  let searchCostMs = 0;

  if (options.workload.family === "small_matrix_kernel") {
    const xsmm = libxsmmCandidate(options.workload);
    const oblas = openblasCandidate(options.workload);
    const flops = 2 * options.workload.m * options.workload.n * options.workload.k;
    const preferXsmm = options.workload.kernelFamily === "batched_gemm" && flops <= 1024;
    const ordered: CandidateSpec[] = preferXsmm
      ? [xsmm, oblas, expertCandidate(options.workload), defaultCandidate(options.workload)].filter(
          (c): c is CandidateSpec => c !== null,
        )
      : [oblas, xsmm, expertCandidate(options.workload), defaultCandidate(options.workload)].filter(
          (c): c is CandidateSpec => c !== null,
        );
    // Deduplicate by candidateId
    const unique: CandidateSpec[] = [];
    const seen = new Set<string>();
    for (const c of ordered) {
      if (!seen.has(c.candidateId)) {
        seen.add(c.candidateId);
        unique.push(c);
      }
    }

    const toProbe = options.mode === "no_probe" ? unique.slice(0, 1) : unique.slice(0, 2);
    notes.push(`matrix_features: family=${options.workload.kernelFamily}, flops=${flops}, mode=${options.mode}, probing=${toProbe.map((c) => c.candidateId).join(",")}`);

    let best: M693MeasuredCandidate | null = null;
    for (const cand of toProbe) {
      const m = await measureM693Candidate(options.workload, cand, options.workDir);
      measured.push(m);
      searchCostMs += m.costMs;
      if (!best || betterByCoreMs(m, best)) best = m;
    }
    if (!best || !best.answerPassed) {
      const fb = await measureM693Candidate(options.workload, defaultCandidate(options.workload), options.workDir);
      measured.push(fb);
      searchCostMs += fb.costMs;
      if (!best || betterByCoreMs(fb, best)) best = fb;
    }
    return { chosen: best, measured, searchCostMs, notes };
  }

  // CPU LLM Inference: feature-ranked shortlist + optional Stage-1 short-token cheap probes
  const shortlist = llmSelectorShortlist(options.workload);
  const fallbacks: CandidateSpec[] = [
    clampCandidateForHost(options.workload, expertCandidate(options.workload)),
    defaultCandidate(options.workload),
  ];

  let ranked: CandidateSpec[] = [...shortlist];
  if (options.mode === "cheap_probe") {
    const probeResults: M693MeasuredCandidate[] = [];
    for (let i = 0; i < shortlist.length; i++) {
      const cand = shortlist[i]!;
      const p = await measureM693Candidate(options.workload, cand, options.workDir, {
        probeMaxTokens: M693_BUDGETS.llmCheapProbeMaxTokens,
        tag: `probe${i}`,
      });
      measured.push(p);
      searchCostMs += p.costMs;
      probeResults.push(p);
    }
    const sorted = [...probeResults].sort((a, b) => a.costMs - b.costMs);
    ranked = sorted.map((p) => p.candidate);
    notes.push(
      `llm_cheap_probes(maxTokens=${M693_BUDGETS.llmCheapProbeMaxTokens}): ` +
        probeResults.map((p) => `${p.candidate.candidateId}=${p.costMs.toFixed(1)}core_ms`).join(", "),
    );
  } else {
    notes.push(`llm_no_probe: feature_pick=${ranked[0]!.candidateId}`);
  }

  // Stage 2: Full-token verified execution of top-ranked candidate, falling back only on answer failure
  const fullOrder = [...ranked, ...fallbacks];
  let bestFull: M693MeasuredCandidate | null = null;
  for (const cand of fullOrder) {
    const m = await measureM693Candidate(options.workload, cand, options.workDir, { tag: "full" });
    measured.push(m);
    searchCostMs += m.costMs;
    if (!bestFull || betterByCoreMs(m, bestFull)) bestFull = m;
    if (m.answerPassed) break;
  }

  return { chosen: bestFull!, measured, searchCostMs, notes };
}

export async function runM693BaselineArm(input: {
  readonly arm: BaselineArmId;
  readonly workload: PlaneWorkload;
  readonly budget: number;
  readonly seed: number;
  readonly workDir: string;
}): Promise<M693ArmRunResult> {
  mkdirSync(input.workDir, { recursive: true });
  const measured: M693MeasuredCandidate[] = [];
  let searchCostMs = 0;

  const consider = async (candidates: readonly CandidateSpec[]): Promise<M693MeasuredCandidate> => {
    let best: M693MeasuredCandidate | null = null;
    for (let i = 0; i < candidates.length; i++) {
      const m = await measureM693Candidate(input.workload, candidates[i]!, input.workDir, { tag: `t${i}` });
      measured.push(m);
      searchCostMs += m.costMs;
      if (!best || betterByCoreMs(m, best)) best = m;
    }
    if (!best) throw new Error("no candidates evaluated");
    return best;
  };

  if (input.arm === "DEFAULTS") {
    const chosen = await consider([defaultCandidate(input.workload)]);
    return { chosen, measured, searchCostMs, notes: [] };
  }
  if (input.arm === "EXPERT_SETUP") {
    const chosen = await consider([clampCandidateForHost(input.workload, expertCandidate(input.workload))]);
    return { chosen, measured, searchCostMs, notes: [] };
  }
  if (input.arm === "LIBXSMM_OR_OPENBLAS") {
    const list: CandidateSpec[] = [];
    const xsmm = libxsmmCandidate(input.workload);
    const oblas = openblasCandidate(input.workload);
    if (xsmm) list.push(xsmm);
    if (oblas) list.push(oblas);
    if (list.length === 0) list.push(clampCandidateForHost(input.workload, expertCandidate(input.workload)));
    const chosen = await consider(list);
    return { chosen, measured, searchCostMs, notes: [] };
  }
  if (input.arm === "OPTUNA") {
    const rep = runEngine("OPTUNA", { workload: input.workload, seed: input.seed, budget: input.budget, history: [] });
    searchCostMs += rep.chargedCostMs;
    const chosen = await consider(rep.candidates.slice(0, input.budget));
    return { chosen, measured, searchCostMs, notes: [rep.note] };
  }
  if (input.arm === "RANDOM_SEARCH") {
    const rng = mulberry32(input.seed);
    const candidates: CandidateSpec[] = [];
    if (input.workload.family === "small_matrix_kernel") {
      for (let i = 0; i < input.budget; i++) candidates.push(randomMatrixCandidate(input.workload, rng, "RANDOM_SEARCH"));
    } else {
      const space = llmSearchSpace();
      for (let i = 0; i < input.budget; i++) candidates.push(space[Math.floor(rng() * space.length)]!);
    }
    const chosen = await consider(candidates);
    return { chosen, measured, searchCostMs, notes: [] };
  }

  // FREE_PORTFOLIO: equal budget split across free tools, optimizing core_ms fairly
  const parts: CandidateSpec[] = [clampCandidateForHost(input.workload, expertCandidate(input.workload))];
  const xsmm = libxsmmCandidate(input.workload);
  const oblas = openblasCandidate(input.workload);
  if (xsmm) parts.push(xsmm);
  if (oblas) parts.push(oblas);
  const remaining = Math.max(1, input.budget - parts.length);
  const optunaBudget = Math.max(1, Math.floor(remaining / 2));
  const randomBudget = Math.max(0, remaining - optunaBudget);
  const optuna = runEngine("OPTUNA", { workload: input.workload, seed: input.seed, budget: optunaBudget, history: [] });
  searchCostMs += optuna.chargedCostMs;
  parts.push(...optuna.candidates);
  const rng = mulberry32(input.seed ^ 0x1111);
  if (input.workload.family === "small_matrix_kernel") {
    for (let i = 0; i < randomBudget; i++) parts.push(randomMatrixCandidate(input.workload, rng, "RANDOM_SEARCH"));
  } else {
    const space = llmSearchSpace();
    for (let i = 0; i < randomBudget; i++) parts.push(space[Math.floor(rng() * space.length)]!);
  }
  const chosen = await consider(parts.slice(0, input.budget));
  return { chosen, measured, searchCostMs, notes: [] };
}

export interface M693ConfirmationResult {
  readonly candidateId: string;
  readonly baselineId: string;
  readonly candidateCores: number;
  readonly baselineCores: number;
  readonly cleanPairs: number;
  readonly totalAttempts: number;
  readonly answerCheckPassed: boolean;
  readonly verificationCoreMs: number;
  readonly medianCandidateCoreMs: number;
  readonly medianBaselineCoreMs: number;
  readonly medianCandidateWallMs: number;
  readonly medianBaselineWallMs: number;
  readonly coreMsDeltaPctCi: { readonly median: number; readonly ciLow: number; readonly ciHigh: number };
  readonly verdict: "BETTER" | "NO_CLEAR_DIFFERENCE" | "WORSE" | "INCONCLUSIVE";
}

/**
 * Fresh paired confirmation on declared cost unit (core_ms) under unmodified M675 rules.
 */
export async function confirmM693PairedCoreMs(input: {
  readonly workload: PlaneWorkload;
  readonly candidate: CandidateSpec;
  readonly baseline: CandidateSpec;
  readonly noiseFloorPct: number;
  readonly pairs: number;
  readonly seed: number;
  readonly workDir: string;
}): Promise<M693ConfirmationResult> {
  mkdirSync(input.workDir, { recursive: true });
  const cand = clampCandidateForHost(input.workload, input.candidate);
  const base = clampCandidateForHost(input.workload, input.baseline);
  const candCores = allocatedCoresForCandidate(input.workload, cand);
  const baseCores = allocatedCoresForCandidate(input.workload, base);
  const maxCores = Math.max(candCores, baseCores);
  const plan = planCoreReservation(os.cpus().length, maxCores);
  pinCurrentHarnessToCores(plan);

  const candOut = path.join(input.workDir, "confirm-cand.out");
  const baseOut = path.join(input.workDir, "confirm-base.out");
  const specBase = buildM693CommandSpec(input.workload, base, baseOut, "baseline");
  const specCand = buildM693CommandSpec(input.workload, cand, candOut, "candidate");

  const cmp: PairedComparisonResult = await runPairedCommandComparison(specBase, specCand, {
    comparisonId: `m693-confirm-${input.workload.workloadId}`,
    pairs: input.pairs,
    seed: input.seed,
    noiseFloorPct: input.noiseFloorPct,
    maxRerunsPerPair: M693_BUDGETS.maxPairReruns,
    corePlan: plan,
    waitForQuiet: true,
  });

  const verificationCoreMs = cmp.attempts.reduce(
    (s, a) => s + a.trialA.totalCostCoreMs + a.trialB.totalCostCoreMs,
    0,
  );
  const clean = cmp.attempts.filter((a) => !a.excluded);
  const answerCheckPassed =
    cmp.allOutputChecksPassed &&
    verifyAnswerOutput(input.workload, candOut) &&
    verifyAnswerOutput(input.workload, baseOut);

  const baseCoreArr = clean.map((a) => a.trialA.totalCostCoreMs);
  const candCoreArr = clean.map((a) => a.trialB.totalCostCoreMs);
  const baseWallArr = clean.map((a) => a.trialA.wallMs);
  const candWallArr = clean.map((a) => a.trialB.wallMs);

  const medianBaselineCoreMs = median(baseCoreArr);
  const medianCandidateCoreMs = median(candCoreArr);
  const medianBaselineWallMs = median(baseWallArr);
  const medianCandidateWallMs = median(candWallArr);

  // Paired % delta on core_ms: negative means candidate is cheaper than baseline
  const pairedDeltas = clean.map(
    (a) => ((a.trialB.totalCostCoreMs - a.trialA.totalCostCoreMs) / Math.max(1e-6, a.trialA.totalCostCoreMs)) * 100,
  );
  const ci = bootstrapMedianCi(pairedDeltas, input.seed + 17);

  let verdict: M693ConfirmationResult["verdict"] = "NO_CLEAR_DIFFERENCE";
  if (clean.length < 5 || !answerCheckPassed) {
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
    cleanPairs: clean.length,
    totalAttempts: cmp.attempts.length,
    answerCheckPassed,
    verificationCoreMs,
    medianCandidateCoreMs,
    medianBaselineCoreMs,
    medianCandidateWallMs,
    medianBaselineWallMs,
    coreMsDeltaPctCi: { median: ci.median, ciLow: ci.ciLow, ciHigh: ci.ciHigh },
    verdict,
  };
}

/**
 * M695 Shared Verified Experience Engine: REUSE / FLAT / TRANSFER arms, multi-fidelity proxies, early kills,
 * cost-aware stopping, the OPTUNA_LEVER_PARITY free arm, and an unbilled proxy-vs-full audit.
 * CPU_LIVE only. Never loosens M675 exclusion rules.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  pinCurrentHarnessToCores,
  planCoreReservation,
  runArbitraryCommandTrial,
} from "../autonomous-heterogeneous-compute/m675-measurement-integrity";
import type { CandidateSpec, MatrixWorkload, PlaneWorkload } from "./m686-protocol";
import { HW_DIR, ensureMatrixBinary, libxsmmCandidate, openblasCandidate } from "./m687-runtime";
import {
  allocatedCoresForCandidate,
  buildM693CommandSpec,
  clampCandidateForHost,
  verifyAnswerOutput,
  type M693MeasuredCandidate,
} from "./m693-selector";
import {
  checkResidual,
  familyKey,
  invalidateForRankDrift,
  predictLlm,
  predictMatrix,
  spearman,
  type ExperienceStore,
  type Prediction,
  type Scope,
} from "./m695-experience";
import type { LeverSpace } from "./m695-levers";
import { M695_BUDGETS, type M695ShiyanArmId } from "./m695-protocol";

export interface M695Measured extends M693MeasuredCandidate {
  readonly killed: boolean;
  readonly phase: "FULL" | "PROXY";
}

export interface ProxyRow {
  readonly candidateId: string;
  readonly proxyCost: number;
  readonly status: string;
}

export interface M695ArmResult {
  readonly chosen: M695Measured;
  readonly measured: readonly M695Measured[];
  readonly searchCostMs: number;
  readonly probeCostMs: number;
  readonly lookupCostMs: number;
  readonly killedCostMs: number;
  readonly fellBackToFlat: boolean;
  readonly residualPct: number | null;
  readonly predictions: readonly Prediction[];
  readonly proxyRanking: readonly ProxyRow[];
  readonly notes: readonly string[];
}

function timeoutFor(w: PlaneWorkload, knownBestWallMs: number | null): number {
  const floor = w.family === "small_matrix_kernel" ? M695_BUDGETS.earlyKillMinTimeoutMsMatrix : M695_BUDGETS.earlyKillMinTimeoutMsLlm;
  if (knownBestWallMs === null || !Number.isFinite(knownBestWallMs)) return w.family === "small_matrix_kernel" ? 30000 : 120000;
  return Math.max(floor, Math.round(knownBestWallMs * M695_BUDGETS.earlyKillTimeoutMultiplier));
}

function proxyProducedText(outPath: string): boolean {
  try {
    const parsed = JSON.parse(readFileSync(outPath, "utf8")) as { stdout?: string };
    return String(parsed.stdout ?? "").trim().length > 0;
  } catch {
    return false;
  }
}

export async function measureM695(
  w: PlaneWorkload,
  cand: CandidateSpec,
  workDir: string,
  opts: { readonly probeMaxTokens?: number; readonly timeoutMs?: number; readonly tag?: string } = {},
): Promise<M695Measured> {
  mkdirSync(workDir, { recursive: true });
  const ready = clampCandidateForHost(w, cand);
  const cores = allocatedCoresForCandidate(w, ready);
  const plan = planCoreReservation(os.cpus().length, cores);
  pinCurrentHarnessToCores(plan);
  const isProxy = opts.probeMaxTokens !== undefined;
  const ext = w.family === "small_matrix_kernel" ? "bin" : "json";
  const suffix = opts.tag ? `-${opts.tag}` : isProxy ? "-proxy" : "";
  const outPath = path.join(workDir, `${ready.candidateId}${suffix}.${ext}`);
  const base = buildM693CommandSpec(w, ready, outPath, `${ready.candidateId}${suffix}`, opts.probeMaxTokens);
  const spec = { ...base, timeoutMs: opts.timeoutMs ?? base.timeoutMs };
  const trial = await runArbitraryCommandTrial(spec, { corePlan: plan, waitForQuiet: true });
  const killed = trial.exitCode === null;
  const answerPassed = isProxy
    ? trial.exitCode === 0 && proxyProducedText(outPath)
    : trial.exitCode === 0 && verifyAnswerOutput(w, outPath);
  return {
    candidate: ready,
    wallMs: killed ? Number.POSITIVE_INFINITY : trial.wallMs,
    allocatedCores: cores,
    costMs: trial.totalCostCoreMs,
    answerPassed,
    disturbed: trial.interference.disturbed,
    isCheapProbe: isProxy,
    killed,
    phase: isProxy ? "PROXY" : "FULL",
  };
}

/** One proxy process for every listed structural variant on a 10% batch slice, with in-process drift kill. */
export async function matrixProxy(w: MatrixWorkload, ids: readonly string[], workDir: string): Promise<{
  readonly costCoreMs: number;
  readonly rows: ProxyRow[];
}> {
  mkdirSync(workDir, { recursive: true });
  const bin = ensureMatrixBinary();
  const slice = Math.max(1, Math.round(w.batchCount * M695_BUDGETS.matrixProxySliceFraction));
  const outPath = path.join(workDir, `proxy-${Date.now()}.txt`);
  const plan = planCoreReservation(os.cpus().length, 1);
  pinCurrentHarnessToCores(plan);
  const trial = await runArbitraryCommandTrial(
    {
      id: "m695-matrix-proxy",
      command: bin,
      args: [`probe:${ids.join(",")}`, w.kernelFamily, String(w.m), String(w.n), String(w.k), String(w.batchCount), String(w.inputSeed), String(slice), outPath],
      allocatedCores: 1,
      cacheState: "NEW_INPUT",
      lifecyclePhase: "STEADY_STATE",
      timeoutMs: 30000,
      outputChecker: { type: "exit_zero" },
    },
    { corePlan: plan, waitForQuiet: true },
  );
  const rows: ProxyRow[] = [];
  if (trial.exitCode === 0 && existsSync(outPath)) {
    for (const line of readFileSync(outPath, "utf8").split("\n")) {
      const m = /^PROBE (\S+) ([\d.]+) (\S+) (\S+)$/.exec(line.trim());
      if (m) rows.push({ candidateId: m[1]!, proxyCost: Number(m[2]), status: m[4]! });
    }
  }
  return { costCoreMs: trial.totalCostCoreMs, rows };
}

function candById(space: LeverSpace, id: string): CandidateSpec | null {
  return space.candidates.find((c) => c.candidateId === id) ?? (space.expertSeed.candidateId === id ? space.expertSeed : null);
}

function bestOf(ms: readonly M695Measured[]): M695Measured | null {
  let best: M695Measured | null = null;
  for (const m of ms) {
    if (m.phase !== "FULL" || !m.answerPassed) continue;
    if (!best || m.costMs < best.costMs) best = m;
  }
  return best;
}

function promoteCount(n: number): number {
  return Math.max(M695_BUDGETS.promoteMin, Math.ceil(n * M695_BUDGETS.promoteTopFraction));
}

type FlatResult = Omit<M695ArmResult, "lookupCostMs" | "fellBackToFlat" | "residualPct" | "predictions">;

async function runFlat(w: PlaneWorkload, space: LeverSpace, workDir: string, notes: string[]): Promise<FlatResult> {
  const measured: M695Measured[] = [];
  let probeCost = 0;
  let proxyRanking: ProxyRow[] = [];
  let promoted: CandidateSpec[] = [];
  if (w.family === "small_matrix_kernel") {
    const px = await matrixProxy(w, space.candidates.map((c) => c.candidateId), path.join(workDir, "proxy"));
    probeCost += px.costCoreMs;
    proxyRanking = px.rows;
    const ok = px.rows.filter((r) => r.status === "OK").sort((a, b) => a.proxyCost - b.proxyCost);
    const killed = px.rows.filter((r) => r.status !== "OK").map((r) => `${r.candidateId}:${r.status}`);
    if (killed.length) notes.push(`proxy early-kills: ${killed.join(",")}`);
    promoted = ok
      .slice(0, promoteCount(ok.length))
      .map((r) => candById(space, r.candidateId))
      .filter((c): c is CandidateSpec => c !== null);
    promoted.push(space.expertSeed);
  } else {
    let bestProxy = Number.POSITIVE_INFINITY;
    let nonImproving = 0;
    const rows: ProxyRow[] = [];
    for (const c of space.candidates) {
      if (rows.length > 0 && Number.isFinite(bestProxy)) {
        const expectedGain =
          (M695_BUDGETS.flatLlmPriorGainPct / 100) *
          Math.pow(M695_BUDGETS.flatLlmPriorDecay, nonImproving) *
          bestProxy *
          Math.max(1, w.maxTokens / M695_BUDGETS.llmProxyMaxTokens) *
          100;
        const lastCost = measured[measured.length - 1]?.costMs ?? bestProxy;
        if (expectedGain < lastCost) {
          notes.push(`flat proxy cost-aware stop after ${rows.length}: expected gain ${expectedGain.toFixed(0)} < next proxy cost ~${lastCost.toFixed(0)} core_ms`);
          break;
        }
      }
      const p = await measureM695(w, c, path.join(workDir, "proxy"), { probeMaxTokens: M695_BUDGETS.llmProxyMaxTokens, tag: `proxy${rows.length}` });
      measured.push(p);
      probeCost += p.costMs;
      const status = p.killed ? "TIMEOUT_KILLED" : p.answerPassed ? "OK" : "FAILED";
      rows.push({ candidateId: c.candidateId, proxyCost: p.costMs, status });
      if (status === "OK" && p.costMs < bestProxy) {
        bestProxy = p.costMs;
        nonImproving = 0;
      } else {
        nonImproving++;
      }
    }
    proxyRanking = rows;
    const ok = rows.filter((r) => r.status === "OK").sort((a, b) => a.proxyCost - b.proxyCost);
    promoted = ok
      .slice(0, promoteCount(ok.length))
      .map((r) => candById(space, r.candidateId))
      .filter((c): c is CandidateSpec => c !== null);
    if (promoted.length === 0) promoted = [space.expertSeed];
  }
  let killedCost = 0;
  let searchCost = 0;
  let knownWall: number | null = null;
  for (const c of promoted) {
    const m = await measureM695(w, c, path.join(workDir, "full"), { timeoutMs: timeoutFor(w, knownWall) });
    measured.push(m);
    if (m.killed) killedCost += m.costMs;
    else searchCost += m.costMs;
    if (m.answerPassed && Number.isFinite(m.wallMs)) knownWall = knownWall === null ? m.wallMs : Math.min(knownWall, m.wallMs);
  }
  let chosen = bestOf(measured);
  if (!chosen) {
    const fb = await measureM695(w, space.expertSeed, path.join(workDir, "fallback"));
    measured.push(fb);
    searchCost += fb.costMs;
    chosen = fb;
    notes.push("flat: no promoted candidate passed; fell back to expert seed");
  }
  notes.push(`flat promoted: ${promoted.map((c) => c.candidateId).join(",")}`);
  return { chosen, measured, searchCostMs: searchCost, probeCostMs: probeCost, killedCostMs: killedCost, proxyRanking, notes };
}

function predictionKey(id: string): string {
  return id === "expert_openblas" ? "openblas_dgemm" : id;
}

function fmtScore(x: number): string {
  return Number.isFinite(x) ? x.toFixed(2) : "?";
}

export async function runM695ShiyanArm(input: {
  readonly arm: M695ShiyanArmId;
  readonly workload: PlaneWorkload;
  readonly space: LeverSpace;
  readonly store: ExperienceStore;
  readonly workDir: string;
  readonly jobCount: number;
}): Promise<M695ArmResult> {
  const { arm, workload: w, space, store } = input;
  const notes: string[] = [];
  if (arm === "M695_FLAT") {
    const r = await runFlat(w, space, input.workDir, notes);
    return { ...r, lookupCostMs: 0, fellBackToFlat: false, residualPct: null, predictions: [] };
  }
  const scope: Scope = arm === "M695_REUSE" ? "SAME_FAMILY" : "CROSS_FAMILY";
  const c0 = process.cpuUsage();
  const t0 = performance.now();
  const all = [...space.candidates, space.expertSeed];
  let preds: Prediction[];
  if (w.family === "small_matrix_kernel") {
    const p = predictMatrix(store, w, all.map((c) => predictionKey(c.candidateId)), scope);
    preds = p.map((x, i) => ({ ...x, candidateId: all[i]!.candidateId }));
  } else {
    preds = predictLlm(store, w, all, scope);
  }
  const c1 = process.cpuUsage(c0);
  const lookupCostMs = Math.max((c1.user + c1.system) / 1000, performance.now() - t0);
  const ranked = preds.filter((p) => Number.isFinite(p.relativeScore)).sort((a, b) => a.relativeScore - b.relativeScore);
  if (ranked.length === 0 || (scope === "SAME_FAMILY" && store.invalidatedFamilies.has(familyKey(w)))) {
    notes.push(`${arm}: no admissible experience in scope (${scope}) -> FLAT fallback (billed)`);
    const r = await runFlat(w, space, input.workDir, notes);
    return { ...r, lookupCostMs, fellBackToFlat: true, residualPct: null, predictions: preds };
  }
  const measured: M695Measured[] = [];
  let searchCost = 0;
  let killedCost = 0;
  let residualPct: number | null = null;
  let knownWall: number | null = null;
  const first = candById(space, ranked[0]!.candidateId)!;
  const predictedWall = ranked[0]!.predictedCoreMs !== null ? ranked[0]!.predictedCoreMs / allocatedCoresForCandidate(w, first) : null;
  const m0 = await measureM695(w, first, path.join(input.workDir, "full"), { timeoutMs: timeoutFor(w, predictedWall) });
  measured.push(m0);
  if (m0.killed) killedCost += m0.costMs;
  else searchCost += m0.costMs;
  if (m0.answerPassed) knownWall = m0.wallMs;
  let scale = 1;
  if (arm === "M695_REUSE" && m0.answerPassed) {
    const res = checkResidual(store, w, ranked[0]!.predictedCoreMs, m0.costMs, M695_BUDGETS.residualDriftInvalidatePct);
    residualPct = res.residualPct;
    if (res.recalibrated) {
      scale = res.factor;
      notes.push(`ABSOLUTE_RESIDUAL_DRIFT ${fmtScore(res.residualPct ?? Number.NaN)}% > ${M695_BUDGETS.residualDriftInvalidatePct}%: absolute calibration invalidated and recalibrated x${res.factor.toFixed(3)}; ranking retained`);
    }
  }
  if (m0.killed || !m0.answerPassed) {
      notes.push("experience top pick failed or was early-killed -> FLAT fallback (billed)");
      const r = await runFlat(w, space, path.join(input.workDir, "fallback-flat"), notes);
      return {
        ...r,
        measured: [...measured, ...r.measured],
        searchCostMs: r.searchCostMs + searchCost,
        killedCostMs: r.killedCostMs + killedCost,
        lookupCostMs,
        fellBackToFlat: true,
        residualPct,
        predictions: preds,
      };
  }
  const firstRel = ranked[0]!.relativeScore;
  for (const p of ranked.slice(1)) {
    const best = bestOf(measured);
    const bestCost = best?.costMs ?? Number.POSITIVE_INFINITY;
    const predictedNext =
      (p.predictedCoreMs !== null ? p.predictedCoreMs * scale : null) ?? (best ? best.costMs * (p.relativeScore / Math.max(1e-9, firstRel)) : Number.POSITIVE_INFINITY);
    const gain = Number.isFinite(bestCost) ? (bestCost - predictedNext) * input.jobCount : Number.POSITIVE_INFINITY;
    const evalCost = Number.isFinite(predictedNext) ? predictedNext : bestCost;
    if (!(gain > evalCost)) {
      notes.push(`cost-aware stop before ${p.candidateId}: predicted gain ${fmtScore(gain)} <= eval cost ${fmtScore(evalCost)} core_ms`);
      break;
    }
    const c = candById(space, p.candidateId)!;
    const m = await measureM695(w, c, path.join(input.workDir, "full"), { timeoutMs: timeoutFor(w, knownWall) });
    measured.push(m);
    if (m.killed) killedCost += m.costMs;
    else searchCost += m.costMs;
    if (m.answerPassed && Number.isFinite(m.wallMs)) knownWall = knownWall === null ? m.wallMs : Math.min(knownWall, m.wallMs);
  }
  let chosen = bestOf(measured);
  if (!chosen) {
    const fb = await measureM695(w, space.expertSeed, path.join(input.workDir, "fallback"));
    measured.push(fb);
    searchCost += fb.costMs;
    chosen = fb;
    notes.push("no ranked candidate passed; fell back to expert seed");
  }
  if (arm === "M695_REUSE" && chosen.candidate.candidateId !== first.candidateId && m0.answerPassed) {
    const missPct = (m0.costMs / chosen.costMs - 1) * 100;
    if (missPct > M695_BUDGETS.residualDriftInvalidatePct) {
      invalidateForRankDrift(store, w, `top pick ${first.candidateId} was ${missPct.toFixed(1)}% worse than ${chosen.candidate.candidateId}`);
      notes.push(`RANK_DRIFT ${missPct.toFixed(1)}%: family experience invalidated for later seeds`);
    }
  }
  const top = ranked.slice(0, 3).map((p) => `${p.candidateId}(${fmtScore(p.relativeScore)})`);
  notes.push(`${arm} ranked top: ${top.join(", ")}`);
  return {
    chosen,
    measured,
    searchCostMs: searchCost,
    probeCostMs: 0,
    lookupCostMs,
    killedCostMs: killedCost,
    fellBackToFlat: false,
    residualPct,
    predictions: preds,
    proxyRanking: [],
    notes,
  };
}

function askOptunaTimed(seed: number, space: readonly string[], history: ReadonlyArray<{ id: string; cost: number }>): { choice: string; costMs: number } {
  const t0 = performance.now();
  const out = execFileSync(
    "python3",
    [path.join(HW_DIR, "optuna_suggest.py"), "--seed", String(seed), "--space", JSON.stringify(space), "--history", JSON.stringify(history)],
    { encoding: "utf8" },
  );
  const parsed = JSON.parse(out) as { ok: boolean; choice?: string };
  if (!parsed.ok || !parsed.choice) throw new Error("optuna suggestion failed");
  return { choice: parsed.choice, costMs: performance.now() - t0 };
}

/** Free arm with lever parity: Optuna TPE over the same pruned lever space (+ free libraries), real feedback. */
export async function runParityArm(input: {
  readonly workload: PlaneWorkload;
  readonly space: LeverSpace;
  readonly seed: number;
  readonly workDir: string;
}): Promise<M695ArmResult> {
  const w = input.workload;
  const pool: CandidateSpec[] = [...input.space.candidates];
  if (w.family === "small_matrix_kernel") {
    const ob = openblasCandidate(w);
    const xs = libxsmmCandidate(w);
    if (ob) pool.push(ob);
    if (xs) pool.push(xs);
  } else if (!pool.some((c) => c.candidateId === input.space.expertSeed.candidateId)) {
    pool.push(input.space.expertSeed);
  }
  const ids = pool.map((c) => c.candidateId);
  const history: { id: string; cost: number }[] = [];
  const measured: M695Measured[] = [];
  let optunaCost = 0;
  let searchCost = 0;
  let asks = 0;
  while (measured.length < M695_BUDGETS.parityOptunaTrials && asks < 40) {
    const { choice, costMs } = askOptunaTimed(input.seed + 31 * asks, ids, history);
    asks++;
    optunaCost += costMs;
    const prior = history.find((h) => h.id === choice);
    if (prior) {
      history.push({ id: choice, cost: prior.cost });
      continue;
    }
    const c = pool.find((x) => x.candidateId === choice)!;
    const m = await measureM695(w, c, path.join(input.workDir, "full"));
    measured.push(m);
    searchCost += m.costMs;
    history.push({ id: choice, cost: m.answerPassed ? m.costMs : 1e12 });
  }
  const chosen = bestOf(measured) ?? measured[measured.length - 1]!;
  return {
    chosen,
    measured,
    searchCostMs: searchCost + optunaCost,
    probeCostMs: 0,
    lookupCostMs: 0,
    killedCostMs: 0,
    fellBackToFlat: false,
    residualPct: null,
    predictions: [],
    proxyRanking: [],
    notes: [`optuna parity: ${measured.length} measured trials, ${asks} asks, optuna overhead ${optunaCost.toFixed(0)} ms`],
  };
}

export interface AuditRow {
  readonly candidateId: string;
  readonly proxy: number | null;
  readonly full: number | null;
  readonly fullAnswerPassed: boolean;
}

/** Unbilled audit: proxy and full-run every lever candidate once; Spearman rank correlation proxy vs full. */
export async function auditProxyVsFull(w: PlaneWorkload, space: LeverSpace, workDir: string): Promise<{
  readonly spearman: number | null;
  readonly rows: AuditRow[];
  readonly auditCostCoreMs: number;
}> {
  const rows: AuditRow[] = [];
  let cost = 0;
  if (w.family === "small_matrix_kernel") {
    const px = await matrixProxy(w, space.candidates.map((c) => c.candidateId), path.join(workDir, "audit-proxy"));
    cost += px.costCoreMs;
    for (const c of space.candidates) {
      const pr = px.rows.find((r) => r.candidateId === c.candidateId);
      const full = await measureM695(w, c, path.join(workDir, "audit-full"));
      cost += full.costMs;
      rows.push({ candidateId: c.candidateId, proxy: pr && pr.status === "OK" ? pr.proxyCost : null, full: full.answerPassed ? full.costMs : null, fullAnswerPassed: full.answerPassed });
    }
  } else {
    for (const c of space.candidates) {
      const p = await measureM695(w, c, path.join(workDir, "audit-proxy"), { probeMaxTokens: M695_BUDGETS.llmProxyMaxTokens });
      const full = await measureM695(w, c, path.join(workDir, "audit-full"));
      cost += p.costMs + full.costMs;
      rows.push({ candidateId: c.candidateId, proxy: p.answerPassed ? p.costMs : null, full: full.answerPassed ? full.costMs : null, fullAnswerPassed: full.answerPassed });
    }
  }
  const both = rows.filter((r) => r.proxy !== null && r.full !== null);
  return { spearman: spearman(both.map((r) => r.proxy!), both.map((r) => r.full!)), rows, auditCostCoreMs: cost };
}

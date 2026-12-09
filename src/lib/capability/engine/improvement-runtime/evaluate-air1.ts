/**
 * AIR-1 evaluation: J per arm (development and held-out), the development learning overhead, the declared default
 * strategy, the strongest fixed baseline, the paired bootstrap CI of ΔJ, the noise rule, the replay of the
 * experience graph, and the five gates. Pure function of the recorded raw data (the check calls it again).
 */
import { splitmix32 } from "../agent-runtime/kernels-ar5";
import { RuntimeExperienceGraphAIR1, knowledgeSha256AIR1 } from "./modules-air1";
import { FIXED_STRATEGIES_AIR1, ARMS_AIR1, type ArmAIR1 } from "./protocol-air1";
import type { RoundAIR1, TrialAIR1 } from "./runtime-air1";
import type { ProbeAIR1 } from "./probes-air1";

export type VerdictAIR1 = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";
type Fixed = (typeof FIXED_STRATEGIES_AIR1)[number];
const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);

export type ArmTotalsAIR1 = { readonly arm: ArmAIR1; readonly execution: number; readonly planning: number; readonly verification: number; readonly memory: number; readonly learning: number; readonly total: number; readonly nVerified: number; readonly nOutcomes: number; readonly J: number | null; readonly wallSeconds: number };

function totalsOf(trials: readonly TrialAIR1[], arm: ArmAIR1, extra: { memory?: number; learning?: number } = {}): ArmTotalsAIR1 {
  const ts = trials.filter((t) => t.arm === arm);
  const execution = sum(ts.map((t) => t.costs.execution));
  const planning = sum(ts.map((t) => t.costs.planning));
  const verification = sum(ts.map((t) => t.costs.verification));
  const memory = sum(ts.map((t) => t.costs.memory)) + (extra.memory ?? 0);
  const learning = extra.learning ?? 0;
  const total = execution + planning + verification + memory + learning;
  const nVerified = ts.filter((t) => t.verified).length;
  return { arm, execution, planning, verification, memory, learning, total, nVerified, nOutcomes: ts.length, J: nVerified > 0 ? total / nVerified : null, wallSeconds: sum(ts.map((t) => t.wall)) };
}

/** Development summary (P1): totals, the learning overhead and the declared default strategy. */
export function developmentAIR1(trials: readonly TrialAIR1[], rounds: readonly RoundAIR1[]) {
  const measured = trials.filter((t) => t.segment === "development" && t.stage === "measured");
  const persists = sum(rounds.filter((r) => r.segment === "development").map((r) => r.persist?.cost ?? 0));
  const arms = Object.fromEntries(ARMS_AIR1.map((a) => [a, totalsOf(measured, a, a === "adaptive" ? { memory: persists } : {})])) as Record<ArmAIR1, ArmTotalsAIR1>;
  let defaultStrategy: Fixed = FIXED_STRATEGIES_AIR1[0];
  for (const f of FIXED_STRATEGIES_AIR1) if ((arms[f].J ?? Infinity) < (arms[defaultStrategy].J ?? Infinity)) defaultStrategy = f;
  const bestFixedTotal = Math.min(...FIXED_STRATEGIES_AIR1.map((f) => arms[f].total));
  const learningOverhead = Math.max(0, arms.adaptive.total - bestFixedTotal);
  return { arms, persists, defaultStrategy, bestFixedTotal, learningOverhead };
}

/** Replay every measured development observation (recorded order) through a fresh graph; returns the knowledge sha256. */
export function replayAIR1(trials: readonly TrialAIR1[], defaultStrategy: string) {
  const g = new RuntimeExperienceGraphAIR1();
  for (const t of trials) {
    if (t.arm !== "adaptive" || t.segment !== "development" || t.stage !== "measured" || !t.trace) continue;
    const cond = t.trace.profiler.conditionKey;
    const conditions = Object.fromEntries(cond.split("|").map((kv) => { const [k, v] = kv.split("="); return [k!, /^-?\d+(\.\d+)?$/.test(v!) ? Number(v) : v!]; }));
    const cell = g.cell(conditions, ["inline", "w1", "w4", "w8"]);
    g.observe(cell, t.allocation, t.trace.memory.learnedCost!, t.verified, () => true);
  }
  const cells = g.snapshot();
  return { cells, sha256: knowledgeSha256AIR1(cells, defaultStrategy) };
}

export function noiseAIR1(rounds: readonly RoundAIR1[]) {
  const m = rounds.filter((r) => r.stage === "measured");
  const meanForeign = sum(m.map((r) => r.foreignCores)) / Math.max(1, m.length);
  const maxForeign = Math.max(0, ...m.map((r) => r.foreignCores));
  return { rounds: m.length, meanForeign, maxForeign, pass: meanForeign <= 1.0 && maxForeign <= 2.0 };
}

export type HeldOutInputAIR1 = { readonly p1Trials: readonly TrialAIR1[]; readonly p1Rounds: readonly RoundAIR1[]; readonly p2Trials: readonly TrialAIR1[]; readonly p2Rounds: readonly RoundAIR1[]; readonly freezeCost: number; readonly loadCost: number; readonly loadAccepted: boolean; readonly loadedKnowledgeSha256: string | null; readonly frozenKnowledgeSha256: string; readonly decisionsFromLoaded: boolean; readonly probes: readonly ProbeAIR1[]; readonly probeTrial: TrialAIR1 | null; readonly launchedOnce: boolean; readonly contractsValid: boolean; readonly bootstrapSeed: number; readonly resamples: number };

export function evaluateAIR1(input: HeldOutInputAIR1) {
  const dev = developmentAIR1(input.p1Trials, input.p1Rounds);
  const heldMeasured = input.p2Trials.filter((t) => t.segment === "held-out" && t.stage === "measured");
  const heldPersists = sum(input.p2Rounds.map((r) => r.persist?.cost ?? 0));
  const adaptiveConstMemory = heldPersists + input.loadCost + input.freezeCost;
  const arms = Object.fromEntries(ARMS_AIR1.map((a) => [a, totalsOf(heldMeasured, a, a === "adaptive" ? { memory: adaptiveConstMemory, learning: dev.learningOverhead } : {})])) as Record<ArmAIR1, ArmTotalsAIR1>;
  let strongest: Fixed = FIXED_STRATEGIES_AIR1[0];
  for (const f of FIXED_STRATEGIES_AIR1) if ((arms[f].J ?? Infinity) < (arms[strongest].J ?? Infinity)) strongest = f;
  const deltaJ = (arms[strongest].J ?? NaN) - (arms.adaptive.J ?? NaN);

  // Paired bootstrap: held-out instances (all arms together) and development instances (all arms together), independently.
  const instances = (ts: readonly TrialAIR1[]) => {
    const keys = [...new Set(ts.map((t) => t.instance))];
    const idx = new Map(keys.map((k, i) => [k, i]));
    const A = ARMS_AIR1.length;
    const cost = new Float64Array(keys.length * A);
    const ver = new Uint8Array(keys.length * A);
    for (const t of ts) { const i = idx.get(t.instance)! * A + ARMS_AIR1.indexOf(t.arm); cost[i] = t.cost; ver[i] = t.verified ? 1 : 0; }
    return { n: keys.length, cost, ver };
  };
  const H = instances(heldMeasured);
  const D = instances(input.p1Trials.filter((t) => t.segment === "development" && t.stage === "measured"));
  const A = ARMS_AIR1.length;
  const next = splitmix32(input.bootstrapSeed);
  const deltas = new Float64Array(input.resamples);
  const strongestCounts: Record<string, number> = {};
  for (let b = 0; b < input.resamples; b += 1) {
    const dTot = new Float64Array(A);
    for (let k = 0; k < D.n; k += 1) { const i = next() % D.n; for (let a = 0; a < A; a += 1) dTot[a] += D.cost[i * A + a]!; }
    let bestDev = Infinity;
    for (let a = 1; a < A; a += 1) bestDev = Math.min(bestDev, dTot[a]!);
    const excess = Math.max(0, dTot[0]! + dev.persists - bestDev);
    const hTot = new Float64Array(A); const hN = new Float64Array(A);
    for (let k = 0; k < H.n; k += 1) { const i = next() % H.n; for (let a = 0; a < A; a += 1) { hTot[a] += H.cost[i * A + a]!; hN[a] += H.ver[i * A + a]!; } }
    const jA = (hTot[0]! + adaptiveConstMemory + excess) / hN[0]!;
    let best = Infinity; let bestArm = "";
    for (let a = 1; a < A; a += 1) { const j = hTot[a]! / hN[a]!; if (j < best) { best = j; bestArm = ARMS_AIR1[a]!; } }
    strongestCounts[bestArm] = (strongestCounts[bestArm] ?? 0) + 1;
    deltas[b] = best - jA;
  }
  const sorted = Array.from(deltas).sort((x, y) => x - y);
  const ci: [number, number] = [sorted[Math.floor(0.025 * input.resamples)]!, sorted[Math.floor(0.975 * input.resamples)]!];

  const noise = noiseAIR1([...input.p1Rounds, ...input.p2Rounds]);
  const allTrials = [...input.p1Trials, ...input.p2Trials];
  const complete = allTrials.every((t) => t.ok);
  const adaptiveHeld = heldMeasured.filter((t) => t.arm === "adaptive");
  const adaptiveCorrect = adaptiveHeld.every((t) => t.verified);
  const restartOk = input.loadAccepted && input.loadedKnowledgeSha256 === input.frozenKnowledgeSha256 && input.decisionsFromLoaded;
  let g5: VerdictAIR1; let g5Reason: string;
  if (!adaptiveCorrect) { g5 = "NOT MET"; g5Reason = "an adaptive held-out outcome failed verification (correctness is a hard constraint)"; }
  else if (ci[1] <= 0) { g5 = "NOT MET"; g5Reason = `the 95% CI of ΔJ lies at or below zero [${ci[0]}, ${ci[1]}]`; }
  else if (!complete) { g5 = "INSUFFICIENT_EVIDENCE"; g5Reason = "a measured trial did not complete"; }
  else if (!noise.pass) { g5 = "INSUFFICIENT_EVIDENCE"; g5Reason = `noise rule failed (mean ${noise.meanForeign.toFixed(3)}, max ${noise.maxForeign.toFixed(3)} cores)`; }
  else if (!restartOk) { g5 = "INSUFFICIENT_EVIDENCE"; g5Reason = "the restart did not load the frozen knowledge, or a P2 decision did not derive from it"; }
  else if (ci[0] <= 0) { g5 = "INSUFFICIENT_EVIDENCE"; g5Reason = `the 95% CI of ΔJ straddles zero [${ci[0]}, ${ci[1]}]`; }
  else if (!(deltaJ > 0)) { g5 = "NOT MET"; g5Reason = "ΔJ is not positive"; }
  else { g5 = "MET"; g5Reason = `J(adaptive) < J(${strongest}) with the 95% CI of ΔJ above zero`; }

  // Gates G1-G4
  const adaptiveAll = allTrials.filter((t) => t.arm === "adaptive");
  const g1: VerdictAIR1 = input.contractsValid && adaptiveAll.every((t) => t.contractSha256 && t.trace?.profiler.valid) ? "MET" : "NOT MET";
  const traceComplete = adaptiveAll.every((t) => t.trace && t.trace.profiler.contractSha256 && t.trace.strategist.choice && t.trace.executor.allocation === t.allocation && t.trace.verifier.checked && t.trace.memory.recordId);
  const g2: VerdictAIR1 = input.launchedOnce && traceComplete ? "MET" : "NOT MET";
  const outcomes = [...allTrials, ...(input.probeTrial ? [input.probeTrial] : [])];
  const checked = outcomes.every((t) => typeof t.verified === "boolean" && (t.outputSha256 !== null || !t.ok));
  const g3: VerdictAIR1 = checked ? "MET" : "NOT MET";
  const replay = replayAIR1(input.p1Trials, dev.defaultStrategy);
  const reuse = adaptiveHeld.filter((t) => t.trace?.strategist.transfer.action === "REUSE");
  const recompute = adaptiveHeld.filter((t) => t.trace?.strategist.transfer.action === "RECOMPUTE");
  const abstain = adaptiveHeld.filter((t) => t.trace?.strategist.transfer.action === "ABSTAIN");
  const replayCells = new Map(replay.cells.map((c) => [c.key, c]));
  const reuseInBoundary = reuse.every((t) => { const c = replayCells.get(t.trace!.profiler.conditionKey); return c && c.status === "retained" && c.retained === t.allocation && c.candidates.find((x) => x.id === t.allocation)!.failed === 0; });
  const probesPass = input.probes.length > 0 && input.probes.every((p) => p.pass);
  let g4: VerdictAIR1;
  if (replay.sha256 !== input.frozenKnowledgeSha256 || !restartOk || !reuseInBoundary || !probesPass) g4 = "NOT MET";
  else if (reuse.length === 0) g4 = "INSUFFICIENT_EVIDENCE";
  else g4 = "MET";
  const perJob: Record<string, { reuse: number; recompute: number; abstain: number; allocations: Record<string, number>; adaptiveCost: number; costs: Record<string, number> }> = {};
  for (const t of heldMeasured) {
    const e = (perJob[t.job] ??= { reuse: 0, recompute: 0, abstain: 0, allocations: {}, adaptiveCost: 0, costs: {} });
    e.costs[t.arm] = (e.costs[t.arm] ?? 0) + t.cost;
    if (t.arm === "adaptive") {
      e.adaptiveCost += t.cost;
      e.allocations[t.allocation] = (e.allocations[t.allocation] ?? 0) + 1;
      const a = t.trace!.strategist.transfer.action;
      if (a === "REUSE") e.reuse += 1; else if (a === "RECOMPUTE") e.recompute += 1; else e.abstain += 1;
    }
  }
  return {
    development: dev, heldOut: { arms, strongest, deltaJ, ci, strongestCounts, instances: H.n, adaptiveConstMemory, heldPersists, perJob },
    noise, complete, adaptiveCorrect, restartOk,
    decisions: { reuse: reuse.length, recompute: recompute.length, abstain: abstain.length },
    replay: { sha256: replay.sha256, equalsFrozen: replay.sha256 === input.frozenKnowledgeSha256, cells: replay.cells.map((c) => ({ key: c.key, status: c.status, retained: c.retained })) },
    reuseInBoundary, probesPass,
    gates: { G1: g1, G2: g2, G3: g3, G4: g4, G5: g5 }, g5Reason,
    verifiedCounts: { outcomes: outcomes.length, verified: outcomes.filter((t) => t.verified).length },
  };
}
export type EvaluationAIR1 = ReturnType<typeof evaluateAIR1>;

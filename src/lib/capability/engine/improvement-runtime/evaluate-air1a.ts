/**
 * AIR-1A evaluation. AIR-1's evaluateAIR1 is called unchanged for the shared pieces (development summary, noise, G1-G3,
 * restart/probe/REUSE bookkeeping); the AIR-1A rules are applied on top: J with an explicit C_exploration, the fixed
 * baseline selected on development data only, its own paired bootstrap, the extended G4 (replay includes exploration),
 * generalization on the unseen subset, the sealed verdict order. Pure function of the recorded raw data.
 */
import { splitmix32 } from "../agent-runtime/kernels-ar5";
import { N_MIN_AIR1, RuntimeExperienceGraphAIR1, knowledgeSha256AIR1, type CellSnapshotAIR1 } from "./modules-air1";
import { evaluateAIR1, replayAIR1, type HeldOutInputAIR1, type VerdictAIR1 } from "./evaluate-air1";
import { ARMS_AIR1, FIXED_STRATEGIES_AIR1, type ArmAIR1 } from "./protocol-air1";
import type { TrialAIR1 } from "./runtime-air1";
import type { JobSpecAR5 } from "../agent-runtime/suite-ar5";
import { GENERALIZATION_MARGIN_AIR1A, HELDOUT_SPECS_AIR1A, MIN_RELATIVE_MARGIN_AIR1A, isUnseenSpecAIR1A } from "./protocol-air1a";
import type { ExplorationStepAIR1A, TraceAIR1A } from "./runtime-air1a";
import { conditionalCountsAIR1A, predictAIR1A, resolveCellAIR1A, type CostModelAIR1A } from "./model-air1a";

const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);

export type InputAIR1A = HeldOutInputAIR1 & {
  readonly heldSpecs: readonly JobSpecAR5[];
  readonly exploration: readonly ExplorationStepAIR1A[];
  readonly cellsBeforeExploration: readonly CellSnapshotAIR1[];
  readonly frozenCells: readonly CellSnapshotAIR1[];
  readonly frozenModel: CostModelAIR1A;
  readonly defaultStrategy: string;
  readonly modelSha256P2: string;
  readonly decisionsSha256P2: string;
  readonly reproduction: { readonly knowledgeSha256: string | null; readonly modelSha256: string | null; readonly decisionsSha256: string | null; readonly acceptedLoads: number; readonly identicalLoads: boolean };
  readonly journal: { readonly ok: boolean; readonly lines: number; readonly records: number };
  readonly unseenBootstrapSeed: number;
};

/** Replay: development observations (AIR-1's replay order) followed by the exploration observations. */
export function replayAIR1A(trials: readonly TrialAIR1[], exploration: readonly ExplorationStepAIR1A[], defaultStrategy: string) {
  const g = RuntimeExperienceGraphAIR1.fromSnapshot(replayAIR1(trials, defaultStrategy).cells);
  for (const s of exploration) {
    const cell = g.cells.get(s.cell);
    if (!cell) throw new Error(`exploration cell ${s.cell} missing in replay`);
    g.observe(cell, s.candidate, s.learnedCost, s.verified, () => true);
  }
  const cells = g.snapshot();
  return { cells, sha256: knowledgeSha256AIR1(cells, defaultStrategy) };
}

type Kind = "interpolated" | "out-of-distribution";
const kindOf = (job: string): Kind => (HELDOUT_SPECS_AIR1A.find((s) => s.id === job)?.regime.includes("out-of-distribution") ? "out-of-distribution" : "interpolated");

/** Paired bootstrap on the unseen subset: adaptive vs one fixed arm, per-trial costs. */
export function generalizationAIR1A(heldMeasured: readonly TrialAIR1[], fallback: string, seed: number, resamples: number, filter: (job: string) => boolean = isUnseenSpecAIR1A) {
  const ts = heldMeasured.filter((t) => filter(t.job) && (t.arm === "adaptive" || t.arm === fallback));
  const keys = [...new Set(ts.map((t) => t.instance))];
  const idx = new Map(keys.map((k, i) => [k, i]));
  const n = keys.length;
  const ca = new Float64Array(n), cf = new Float64Array(n), va = new Uint8Array(n), vf = new Uint8Array(n);
  for (const t of ts) { const i = idx.get(t.instance)!; if (t.arm === "adaptive") { ca[i] = t.cost; va[i] = t.verified ? 1 : 0; } else { cf[i] = t.cost; vf[i] = t.verified ? 1 : 0; } }
  const jA = sum(Array.from(ca)) / Math.max(1, sum(Array.from(va)));
  const jF = sum(Array.from(cf)) / Math.max(1, sum(Array.from(vf)));
  const next = splitmix32(seed);
  const deltas = new Float64Array(resamples);
  for (let b = 0; b < resamples; b += 1) {
    let a = 0, f = 0, na = 0, nf = 0;
    for (let k = 0; k < n; k += 1) { const i = next() % n; a += ca[i]!; f += cf[i]!; na += va[i]!; nf += vf[i]!; }
    deltas[b] = f / nf - a / na;
  }
  const sorted = Array.from(deltas).sort((x, y) => x - y);
  const ci: [number, number] = [sorted[Math.floor(0.025 * resamples)]!, sorted[Math.floor(0.975 * resamples)]!];
  const deltaJ = jF - jA;
  const floor = -GENERALIZATION_MARGIN_AIR1A * jF;
  const verdict = ci[0] > 0 && deltaJ > 0 ? "BETTER" : deltaJ < 0 ? "WORSE" : ci[0] > floor ? "NON-INFERIOR" : "INCONCLUSIVE";
  return { fallback, instances: n, jAdaptive: jA, jFallback: jF, deltaJ, relative: deltaJ / jF, ci, nonInferiorityFloor: floor, verdict };
}

export function evaluateAIR1A(input: InputAIR1A) {
  const base = evaluateAIR1(input);
  const dev = base.development;
  const F = input.defaultStrategy as Exclude<ArmAIR1, "adaptive">;
  const heldMeasured = input.p2Trials.filter((t) => t.segment === "held-out" && t.stage === "measured");
  const adaptiveHeld = heldMeasured.filter((t) => t.arm === "adaptive");
  // J with C_exploration (AIR-1's arm totals + exploration)
  const exploration = { executions: input.exploration.length, execution: sum(input.exploration.map((s) => s.costs.execution)), planning: sum(input.exploration.map((s) => s.costs.planning)), verification: sum(input.exploration.map((s) => s.costs.verification)), memory: sum(input.exploration.map((s) => s.costs.memory)), total: sum(input.exploration.map((s) => s.costs.total)), verified: input.exploration.filter((s) => s.verified).length };
  const arms = Object.fromEntries(ARMS_AIR1.map((a) => {
    const t = base.heldOut.arms[a];
    const exp = a === "adaptive" ? exploration.total : 0;
    const total = t.total + exp;
    return [a, { ...t, exploration: exp, total, J: t.nVerified > 0 ? total / t.nVerified : null }];
  })) as Record<ArmAIR1, (typeof base.heldOut.arms)[ArmAIR1] & { exploration: number }>;
  const jA = arms.adaptive.J!;
  const jF = arms[F].J!;
  const deltaJ = jF - jA;
  const relative = deltaJ / jF;
  // Paired bootstrap (dev-selected baseline), plus the ex-post strongest disclosure in the same resamples
  const A = ARMS_AIR1.length;
  const inst = (ts: readonly TrialAIR1[]) => {
    const keys = [...new Set(ts.map((t) => t.instance))]; const idx = new Map(keys.map((k, i) => [k, i]));
    const cost = new Float64Array(keys.length * A); const ver = new Uint8Array(keys.length * A);
    for (const t of ts) { const i = idx.get(t.instance)! * A + ARMS_AIR1.indexOf(t.arm); cost[i] = t.cost; ver[i] = t.verified ? 1 : 0; }
    return { n: keys.length, cost, ver };
  };
  const H = inst(heldMeasured);
  const D = inst(input.p1Trials.filter((t) => t.segment === "development" && t.stage === "measured"));
  const fIdx = ARMS_AIR1.indexOf(F);
  const constA = base.heldOut.adaptiveConstMemory + exploration.total;
  const next = splitmix32(input.bootstrapSeed);
  const dF = new Float64Array(input.resamples), dS = new Float64Array(input.resamples);
  for (let b = 0; b < input.resamples; b += 1) {
    const dTot = new Float64Array(A);
    for (let k = 0; k < D.n; k += 1) { const i = next() % D.n; for (let a = 0; a < A; a += 1) dTot[a] += D.cost[i * A + a]!; }
    let bestDev = Infinity; for (let a = 1; a < A; a += 1) bestDev = Math.min(bestDev, dTot[a]!);
    const excess = Math.max(0, dTot[0]! + dev.persists - bestDev);
    const hTot = new Float64Array(A); const hN = new Float64Array(A);
    for (let k = 0; k < H.n; k += 1) { const i = next() % H.n; for (let a = 0; a < A; a += 1) { hTot[a] += H.cost[i * A + a]!; hN[a] += H.ver[i * A + a]!; } }
    const ja = (hTot[0]! + constA + excess) / hN[0]!;
    let best = Infinity; for (let a = 1; a < A; a += 1) best = Math.min(best, hTot[a]! / hN[a]!);
    dF[b] = hTot[fIdx]! / hN[fIdx]! - ja; dS[b] = best - ja;
  }
  const ciOf = (d: Float64Array): [number, number] => { const s = Array.from(d).sort((x, y) => x - y); return [s[Math.floor(0.025 * input.resamples)]!, s[Math.floor(0.975 * input.resamples)]!]; };
  const ci = ciOf(dF);
  let strongest: Exclude<ArmAIR1, "adaptive"> = FIXED_STRATEGIES_AIR1[0];
  for (const f of FIXED_STRATEGIES_AIR1) if ((arms[f].J ?? Infinity) < (arms[strongest].J ?? Infinity)) strongest = f;
  const disclosure = { strongestHeldOut: strongest, deltaJ: arms[strongest].J! - jA, relative: (arms[strongest].J! - jA) / arms[strongest].J!, ci: ciOf(dS), fixedArmsBeatingAdaptive: FIXED_STRATEGIES_AIR1.filter((f) => (arms[f].J ?? Infinity) < jA) };

  // Decisions and the extended G4
  const actionOf = (t: TrialAIR1) => (t.trace as TraceAIR1A | null)?.air1a?.action ?? null;
  const counts: Record<string, number> = { REUSE: 0, RESOLVE: 0, TRANSFER: 0, RECOMPUTE: 0, ABSTAIN: 0 };
  for (const t of adaptiveHeld) { const a = actionOf(t) ?? "missing"; counts[a] = (counts[a] ?? 0) + 1; }
  const cellsByKey = new Map(input.frozenCells.map((c) => [c.key, c]));
  const specOf = (job: string) => input.heldSpecs.find((s) => s.id === job) ?? null;
  const reuseOk = adaptiveHeld.filter((t) => actionOf(t) === "REUSE").every((t) => { const c = cellsByKey.get(t.trace!.profiler.conditionKey); return !!c && c.status === "retained" && c.retained === t.allocation && c.candidates.find((x) => x.id === t.allocation)!.failed === 0; });
  const resolveOk = adaptiveHeld.filter((t) => actionOf(t) === "RESOLVE").every((t) => {
    const c = cellsByKey.get(t.trace!.profiler.conditionKey); const x = c?.candidates.find((y) => y.id === t.allocation);
    return !!c && c.status === "conditional" && !!x && x.state === "active" && x.failed === 0 && x.costs.length >= N_MIN_AIR1 && resolveCellAIR1A(c)?.strategy === t.allocation;
  });
  const transferOk = adaptiveHeld.filter((t) => actionOf(t) === "TRANSFER").every((t) => {
    const c = cellsByKey.get(t.trace!.profiler.conditionKey);
    const noBetter = !c || c.status === "rejected" || (c.status === "conditional" && resolveCellAIR1A(c) === null);
    const spec = specOf(t.job); const p = spec ? predictAIR1A(input.frozenModel, spec.params) : null;
    return noBetter && !!p && p.admitted && p.choice === t.allocation;
  });
  const defaultOk = adaptiveHeld.filter((t) => ["ABSTAIN", "RECOMPUTE"].includes(actionOf(t) ?? "")).every((t) => t.allocation === input.defaultStrategy);
  const tracesOk = adaptiveHeld.every((t) => actionOf(t) !== null);
  const replay = replayAIR1A(input.p1Trials, input.exploration, dev.defaultStrategy);
  const replayOk = replay.sha256 === input.frozenKnowledgeSha256;
  const rep = input.reproduction;
  const reproduced = rep.identicalLoads && rep.acceptedLoads === 2 && rep.knowledgeSha256 === input.frozenKnowledgeSha256 && rep.modelSha256 === input.frozenModel.sha256 && rep.decisionsSha256 === input.decisionsSha256P2;
  const modelOk = input.modelSha256P2 === input.frozenModel.sha256;
  const restartOk = base.restartOk && modelOk && reproduced && input.journal.ok;
  const explorationChecked = input.exploration.every((s) => typeof s.verified === "boolean" && (s.outputSha256 !== null || !s.ok) && s.contractSha256.length === 64);
  let g4: VerdictAIR1;
  if (!replayOk || !restartOk || !reuseOk || !resolveOk || !transferOk || !defaultOk || !tracesOk || !base.probesPass) g4 = "NOT MET";
  else if (counts.REUSE === 0) g4 = "INSUFFICIENT_EVIDENCE";
  else g4 = "MET";
  const gates = { G1: base.gates.G1, G2: base.gates.G2, G3: base.gates.G3 === "MET" && explorationChecked ? "MET" : "NOT MET", G4: g4 } as Record<string, VerdictAIR1>;
  const correctness = base.adaptiveCorrect;
  const generalization = generalizationAIR1A(heldMeasured, F, input.unseenBootstrapSeed, input.resamples);
  const byKind = Object.fromEntries((["interpolated", "out-of-distribution"] as const).map((k) => [k, generalizationAIR1A(heldMeasured, F, input.unseenBootstrapSeed + 1 + (k === "interpolated" ? 0 : 1), input.resamples, (j) => isUnseenSpecAIR1A(j) && kindOf(j) === k)]));
  const g = Object.values(gates);
  let verdict: VerdictAIR1; let reason: string;
  if (!correctness) { verdict = "NOT MET"; reason = "an adaptive held-out outcome failed verification (correctness)"; }
  else if (ci[1] <= 0) { verdict = "NOT MET"; reason = `the 95% CI of ΔJ lies at or below zero [${ci[0]}, ${ci[1]}]`; }
  else if (g.includes("NOT MET")) { verdict = "NOT MET"; reason = `a gate is NOT MET (${JSON.stringify(gates)})`; }
  else if (!base.complete) { verdict = "INSUFFICIENT_EVIDENCE"; reason = "a measured trial did not complete"; }
  else if (!base.noise.pass) { verdict = "INSUFFICIENT_EVIDENCE"; reason = `noise rule failed (mean ${base.noise.meanForeign.toFixed(3)}, max ${base.noise.maxForeign.toFixed(3)} cores)`; }
  else if (!restartOk) { verdict = "INSUFFICIENT_EVIDENCE"; reason = "reliability: the restart, the P3 reproduction or the journal did not hold"; }
  else if (g.includes("INSUFFICIENT_EVIDENCE")) { verdict = "INSUFFICIENT_EVIDENCE"; reason = `a gate is INSUFFICIENT_EVIDENCE (${JSON.stringify(gates)})`; }
  else if (ci[0] <= 0) { verdict = "INSUFFICIENT_EVIDENCE"; reason = `the 95% CI of ΔJ straddles zero [${ci[0]}, ${ci[1]}]`; }
  else if (!(deltaJ > 0)) { verdict = "NOT MET"; reason = "ΔJ is not positive"; }
  else if (relative < MIN_RELATIVE_MARGIN_AIR1A) { verdict = "NOT MET"; reason = `the CI is entirely positive but the relative improvement ${(relative * 100).toFixed(2)}% is below the declared 5%`; }
  else if (generalization.deltaJ < 0) { verdict = "NOT MET"; reason = `generalization: the adaptive arm is worse than ${F} on the unseen subset (ΔJ_u ${generalization.deltaJ})`; }
  else if (!(generalization.ci[0] > generalization.nonInferiorityFloor)) { verdict = "INSUFFICIENT_EVIDENCE"; reason = `generalization: non-inferiority on the unseen subset not shown (CI lower ${generalization.ci[0]} <= ${generalization.nonInferiorityFloor})`; }
  else { verdict = "MET"; reason = `J(adaptive) < J(${F}, dev-selected) by ${(relative * 100).toFixed(2)}% after all costs, 95% CI entirely above zero, generalization ${generalization.verdict}`; }
  const perJob: Record<string, { action: string | null; allocations: Record<string, number>; adaptive: number; fixed: Record<string, number>; bestFixed: string; unseen: boolean; kind: Kind | "seen" }> = {};
  for (const t of heldMeasured) {
    const e = (perJob[t.job] ??= { action: null, allocations: {}, adaptive: 0, fixed: {}, bestFixed: "", unseen: isUnseenSpecAIR1A(t.job), kind: isUnseenSpecAIR1A(t.job) ? kindOf(t.job) : "seen" });
    if (t.arm === "adaptive") { e.adaptive += t.cost; e.allocations[t.allocation] = (e.allocations[t.allocation] ?? 0) + 1; e.action = actionOf(t); } else e.fixed[t.arm] = (e.fixed[t.arm] ?? 0) + t.cost;
  }
  for (const e of Object.values(perJob)) e.bestFixed = FIXED_STRATEGIES_AIR1.reduce((b, s) => ((e.fixed[s] ?? Infinity) < (e.fixed[b] ?? Infinity) ? s : b), FIXED_STRATEGIES_AIR1[0] as string);
  return {
    verdict, reason, baseline: F, arms, jAdaptive: jA, jBaseline: jF, deltaJ, relative, ci, ciEntirelyPositive: ci[0] > 0, disclosure,
    development: { arms: dev.arms, defaultStrategy: dev.defaultStrategy, learningOverhead: dev.learningOverhead, persists: dev.persists }, exploration,
    gates, correctness, complete: base.complete, noise: base.noise, restartOk, modelOk, reproduced, replay: { sha256: replay.sha256, equalsFrozen: replayOk },
    decisions: counts, decisionChecks: { reuseOk, resolveOk, transferOk, defaultOk, tracesOk, explorationChecked }, probesPass: base.probesPass,
    generalization, generalizationByKind: byKind, perJob,
    conditional: { beforeExploration: conditionalCountsAIR1A(input.cellsBeforeExploration), atFreeze: conditionalCountsAIR1A(input.frozenCells) },
    journal: input.journal, instances: { held: H.n, development: D.n }, air1Base: { gates: base.gates, decisions: base.decisions, note: "AIR-1's evaluateAIR1 applied unchanged (its G4/G5 use AIR-1's rules: replay without exploration, strongest ex post); reported for transparency only" },
  };
}
export type EvaluationAIR1A = ReturnType<typeof evaluateAIR1A>;

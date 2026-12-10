/**
 * AIR-1A amended Strategist: the conditional cost model (unseen conditions), the RESOLVE rule (conditional cells) and
 * the held-out decision function. Pure functions of the frozen durable knowledge (no clock, no randomness), so a fresh
 * process re-derives every decision bit-for-bit. AIR-1's TransferEvaluator and ExperienceGraph are imported unchanged.
 */
import { sha256Text, stableJson } from "../hash";
import { unitsOf, type JobParamsAR5 } from "../agent-runtime/kernels-ar5";
import { conditionKeyAIR1, type ConditionsAIR1 } from "./contract-air1";
import { computeAdapterAIR1, workOfAIR1 } from "./compute-adapter-air1";
import { ELIM_MIN_N_AIR1, N_MIN_AIR1, RuntimeExperienceGraphAIR1, RuntimeTransferEvaluatorAIR1, boundsAIR1, type CellSnapshotAIR1, type ReuseContextAIR1, type TransferDecisionAIR1 } from "./modules-air1";
import { FIXED_STRATEGIES_AIR1 } from "./protocol-air1";
import { TRANSFER_MIN_CELLS_AIR1A, TRANSFER_WORK_RANGE_FACTOR_AIR1A } from "./protocol-air1a";
import type { JobSpecAR5 } from "../agent-runtime/suite-ar5";

type Strategy = (typeof FIXED_STRATEGIES_AIR1)[number];
const WORKERS: Record<Strategy, number> = { inline: 0, w1: 1, w4: 4, w8: 8 };

/** Work and parallel units of every development cell (mean over the development workloads that fall in it). */
export type CellShapeAIR1A = { readonly key: string; readonly family: string; readonly table: number | null; readonly work: number; readonly units: number };
export function cellShapesAIR1A(devSpecs: readonly JobSpecAR5[]): CellShapeAIR1A[] {
  const by = new Map<string, { family: string; table: number | null; works: number[]; units: number[] }>();
  for (const s of devSpecs) {
    const key = conditionKeyAIR1(computeAdapterAIR1.conditionsOf(s.params));
    const e = by.get(key) ?? { family: s.params.kind, table: s.params.kind === "gather" ? s.params.log2Words : null, works: [], units: [] };
    e.works.push(workOfAIR1(s.params));
    e.units.push(unitsOf(s.params));
    by.set(key, e);
  }
  return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([key, e]) => ({ key, family: e.family, table: e.table, work: e.works.reduce((x, y) => x + y, 0) / e.works.length, units: e.units.reduce((x, y) => x + y, 0) / e.units.length }));
}

export type LineFitAIR1A = { readonly a: number; readonly g: number; readonly points: number };
/** Least squares y = a + g x with a >= 0, g >= 0 (a bound that would be violated is fixed at 0 and the other refitted); one point: a = 0. */
export function fitLineAIR1A(xs: readonly number[], ys: readonly number[]): LineFitAIR1A {
  const n = xs.length;
  const through0 = () => { const sxx = xs.reduce((s, x) => s + x * x, 0); const sxy = xs.reduce((s, x, i) => s + x * ys[i]!, 0); return { a: 0, g: sxx > 0 ? Math.max(0, sxy / sxx) : 0, points: n }; };
  if (n === 0) return { a: 0, g: 0, points: 0 };
  if (n === 1) return through0();
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = ys.reduce((s, y) => s + y, 0) / n;
  const sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  if (sxx <= 0) return through0();
  const g = xs.reduce((s, x, i) => s + (x - mx) * (ys[i]! - my), 0) / sxx;
  const a = my - g * mx;
  if (g < 0) return { a: Math.max(0, my), g: 0, points: n };
  if (a < 0) return through0();
  return { a, g, points: n };
}

export type FamilyModelAIR1A = { readonly group: string; readonly cells: readonly string[]; readonly complete: number; readonly workMin: number; readonly workMax: number; readonly b: number; readonly fits: Readonly<Record<Strategy, LineFitAIR1A>> };
export type CostModelAIR1A = { readonly groups: readonly FamilyModelAIR1A[]; readonly sha256: string };

const meanOf = (cell: CellSnapshotAIR1, id: string): number | null => {
  const c = cell.candidates.find((x) => x.id === id);
  if (!c || c.failed > 0 || c.costs.length < ELIM_MIN_N_AIR1) return null;
  return boundsAIR1(c.costs).mean;
};
const groupOf = (family: string, table: number | null) => (table === null ? family : `${family}|table=${table}`);

/** Fit the model from the frozen cells and the development cell shapes. Groups: every family, plus family|table for gather tables seen. */
export function fitCostModelAIR1A(cells: readonly CellSnapshotAIR1[], shapes: readonly CellShapeAIR1A[]): CostModelAIR1A {
  const byKey = new Map(cells.map((c) => [c.key, c]));
  const groups = new Map<string, CellShapeAIR1A[]>();
  for (const s of shapes) {
    if (!byKey.has(s.key)) continue;
    for (const g of new Set([groupOf(s.family, null), groupOf(s.family, s.table)])) groups.set(g, [...(groups.get(g) ?? []), s]);
  }
  const out: FamilyModelAIR1A[] = [];
  for (const [group, members] of [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const pts = members.map((s) => ({ s, cell: byKey.get(s.key)! }));
    const inl = pts.filter((p) => meanOf(p.cell, "inline") !== null);
    const inlineFit = fitLineAIR1A(inl.map((p) => p.s.work), inl.map((p) => meanOf(p.cell, "inline")!));
    const b = inlineFit.g;
    const fits = { inline: inlineFit } as Record<Strategy, LineFitAIR1A>;
    for (const s of FIXED_STRATEGIES_AIR1) {
      if (s === "inline") continue;
      const k = WORKERS[s];
      const ok = pts.filter((p) => meanOf(p.cell, s) !== null);
      fits[s] = fitLineAIR1A(ok.map((p) => (b * p.s.work) / Math.min(k, Math.max(1, p.s.units))), ok.map((p) => meanOf(p.cell, s)!));
    }
    const complete = pts.filter((p) => FIXED_STRATEGIES_AIR1.every((s) => meanOf(p.cell, s) !== null)).length;
    out.push({ group, cells: members.map((m) => m.key), complete, workMin: Math.min(...members.map((m) => m.work)), workMax: Math.max(...members.map((m) => m.work)), b, fits });
  }
  return { groups: out, sha256: sha256Text(stableJson(out)) };
}

export type PredictionAIR1A = { readonly group: string; readonly admitted: boolean; readonly why: string; readonly costs: Readonly<Record<Strategy, number | null>>; readonly choice: Strategy | null };
export function predictAIR1A(model: CostModelAIR1A, p: JobParamsAR5): PredictionAIR1A | null {
  const table = p.kind === "gather" ? p.log2Words : null;
  const g = model.groups.find((x) => x.group === groupOf(p.kind, table)) ?? model.groups.find((x) => x.group === groupOf(p.kind, null));
  if (!g) return null;
  const w = workOfAIR1(p);
  const u = Math.max(1, unitsOf(p));
  const costs = {} as Record<Strategy, number | null>;
  let choice: Strategy | null = null;
  for (const s of FIXED_STRATEGIES_AIR1) {
    const f = g.fits[s];
    const v = f.points === 0 ? null : s === "inline" ? f.a + f.g * w : f.a + f.g * ((g.b * w) / Math.min(WORKERS[s], u));
    costs[s] = v;
    if (v !== null && (choice === null || v < costs[choice]!)) choice = s;
  }
  const lo = g.workMin / TRANSFER_WORK_RANGE_FACTOR_AIR1A, hi = g.workMax * TRANSFER_WORK_RANGE_FACTOR_AIR1A;
  const admitted = g.complete >= TRANSFER_MIN_CELLS_AIR1A && w >= lo && w <= hi && choice !== null;
  const why = g.complete < TRANSFER_MIN_CELLS_AIR1A ? `group ${g.group} has ${g.complete} development cell(s) with a verified mean for every candidate (< ${TRANSFER_MIN_CELLS_AIR1A})` : w < lo || w > hi ? `work ${w} outside [${lo}, ${hi}] of group ${g.group}` : `admitted: group ${g.group}, ${g.complete} complete cells, work ${w} within [${lo}, ${hi}]`;
  return { group: g.group, admitted, why, costs, choice };
}

/** RESOLVE: lowest-mean still-active, never-failed candidate with n >= N_MIN; null if none qualifies. */
export function resolveCellAIR1A(cell: CellSnapshotAIR1): { strategy: string; mean: number; n: number } | null {
  let best: { strategy: string; mean: number; n: number } | null = null;
  for (const id of FIXED_STRATEGIES_AIR1) {
    const c = cell.candidates.find((x) => x.id === id);
    if (!c || c.state !== "active" || c.failed > 0 || c.costs.length < N_MIN_AIR1) continue;
    const m = boundsAIR1(c.costs).mean!;
    if (!best || m < best.mean) best = { strategy: id, mean: m, n: c.costs.length };
  }
  return best;
}

export type ActionAIR1A = "REUSE" | "RESOLVE" | "TRANSFER" | "RECOMPUTE" | "ABSTAIN";
export type DecisionAIR1A = { readonly action: ActionAIR1A; readonly strategy: string; readonly cellKey: string | null; readonly reason: string; readonly base: TransferDecisionAIR1; readonly prediction: PredictionAIR1A | null };

/** The held-out decision (DECISION_RULE_AIR1A + SIMILARITY_RULE_AIR1A). */
export function decideAIR1A(p: JobParamsAR5, conditions: ConditionsAIR1, graph: RuntimeExperienceGraphAIR1 | null, cells: readonly CellSnapshotAIR1[], model: CostModelAIR1A | null, stored: ReuseContextAIR1 | null, running: ReuseContextAIR1, defaultStrategy: string): DecisionAIR1A {
  const base = RuntimeTransferEvaluatorAIR1.decide(conditions, graph, stored, running);
  const key = conditionKeyAIR1(conditions);
  if (base.action === "REUSE" && base.strategy) return { action: "REUSE", strategy: base.strategy, cellKey: key, reason: base.reason, base, prediction: null };
  const cell = cells.find((c) => c.key === key) ?? null;
  const noCell = base.action === "RECOMPUTE" && !!graph && !!stored && base.reason.startsWith("conditions do not match: no cell");
  if (base.action === "RECOMPUTE" && !noCell) return { action: "RECOMPUTE", strategy: defaultStrategy, cellKey: null, reason: `${base.reason}; stored knowledge is not valid here; the declared default ${defaultStrategy} runs`, base, prediction: null };
  if (cell && cell.status === "conditional") {
    const r = resolveCellAIR1A(cell);
    if (r) return { action: "RESOLVE", strategy: r.strategy, cellKey: key, reason: `conditional cell ${key}: ${r.strategy} has the lowest mean (${r.mean.toFixed(5)}, n ${r.n}) among still-active, never-failed candidates with n >= ${N_MIN_AIR1}`, base, prediction: null };
  }
  const situation = !cell ? `unseen condition ${key}` : `cell ${key} is ${cell.status} with no candidate qualifying for RESOLVE`;
  const pred = model ? predictAIR1A(model, p) : null;
  if (pred && pred.admitted && pred.choice) return { action: "TRANSFER", strategy: pred.choice, cellKey: cell ? key : null, reason: `${situation}: feature model ${pred.group} predicts ${FIXED_STRATEGIES_AIR1.map((s) => `${s} ${pred.costs[s] === null ? "n/a" : pred.costs[s]!.toFixed(5)}`).join(", ")}; lowest is ${pred.choice} (${pred.why})`, base, prediction: pred };
  return { action: "ABSTAIN", strategy: defaultStrategy, cellKey: cell ? key : null, reason: `${situation}; the similarity rule does not admit the feature model (${pred ? pred.why : "no development evidence for the family"}); the declared default ${defaultStrategy} runs`, base, prediction: pred };
}

/** Decision table for a list of workload specs (P2 memo source and P3 reproduction). */
export function decisionTableAIR1A(specs: readonly JobSpecAR5[], cells: readonly CellSnapshotAIR1[], model: CostModelAIR1A | null, stored: ReuseContextAIR1 | null, running: ReuseContextAIR1, defaultStrategy: string) {
  const graph = RuntimeExperienceGraphAIR1.fromSnapshot(cells);
  const rows = specs.map((s) => { const d = decideAIR1A(s.params, computeAdapterAIR1.conditionsOf(s.params), graph, cells, model, stored, running, defaultStrategy); return { job: s.id, action: d.action, strategy: d.strategy, cellKey: d.cellKey }; });
  return { rows, sha256: sha256Text(stableJson(rows)) };
}

/** Conditional-cell counts before (AIR-1 rule: conditional -> ABSTAIN) and after (AIR-1A RESOLVE). */
export function conditionalCountsAIR1A(cells: readonly CellSnapshotAIR1[]) {
  const conditional = cells.filter((c) => c.status === "conditional");
  const resolved = conditional.filter((c) => resolveCellAIR1A(c) !== null);
  return {
    cells: cells.length, retained: cells.filter((c) => c.status === "retained").length, conditional: conditional.length, rejected: cells.filter((c) => c.status === "rejected").length,
    before: { decided: cells.filter((c) => c.status === "retained").length, abstain: conditional.length + cells.filter((c) => c.status === "rejected").length },
    after: { resolved: resolved.length, notResolvable: conditional.length - resolved.length + cells.filter((c) => c.status === "rejected").length },
    resolvedCells: resolved.map((c) => ({ key: c.key, strategy: resolveCellAIR1A(c)!.strategy })),
  };
}

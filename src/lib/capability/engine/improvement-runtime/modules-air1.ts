/**
 * AIR-1 runtime implementations of the five Universal Improvement Engine modules. The research versions
 * (system-model.ts, counterfactual-engine.ts, experiment-planner.ts, experience-graph.ts, transfer-evaluator-v2.ts)
 * stay untouched as immutable reference implementations; the AIR-1 check pins them byte-identical. This file imports
 * the research planner's declared ranking (rankPlannerEstimates, score = IG - 0.35 cost - 0.35 risk - 0.30 uncertainty)
 * and the research verdict and promotion vocabulary (VerdictName; PromotionRule C ∧ P ∧ R ∧ G) unchanged, and adds a
 * domain-agnostic runtime state, estimate, plan, experience and transfer step that operate on live workloads through a
 * domain adapter. Deterministic: the same observation sequence always yields the same experience graph (the check
 * replays it). This module does not write into Level 4.
 */
import type { PromotionRule, StateTuple } from "../../universal-interfaces";
import { rankPlannerEstimates, type PlannerEstimate, type RankedEstimate } from "../experiment-planner";
import type { VerdictName } from "../transfer-evaluator-v2";
import { sha256Text, stableJson } from "../hash";
import { conditionKeyAIR1, type ConditionsAIR1, type DomainAdapterAIR1, type WorkloadContractAIR1 } from "./contract-air1";

export const MODULE_MAP_AIR1 = [
  { kind: "SystemModel", runtime: "RuntimeSystemModelAIR1", reference: "src/lib/capability/engine/system-model.ts", role: "builds S_t = (x_t, u_t, y_t, c_t, e_t) for the live workload from its contract and the adapter's features" },
  { kind: "CounterfactualEngine", runtime: "RuntimeCounterfactualEngineAIR1", reference: "src/lib/capability/engine/counterfactual-engine.ts", role: "estimates every candidate's cost from verified experience and ΔV_i = V(i) − V(baseline), V = −cost" },
  { kind: "ExperimentPlanner", runtime: "RuntimeExperimentPlannerAIR1", reference: "src/lib/capability/engine/experiment-planner.ts", role: "selects the next bounded experiment with the research rankPlannerEstimates score (imported unchanged)" },
  { kind: "ExperienceGraph", runtime: "RuntimeExperienceGraphAIR1", reference: "src/lib/capability/engine/experience-graph.ts", role: "keeps retained, rejected (failed or dominated) and conditional knowledge per condition cell; promotion = C ∧ P ∧ R ∧ G" },
  { kind: "TransferEvaluator", runtime: "RuntimeTransferEvaluatorAIR1", reference: "src/lib/capability/engine/transfer-evaluator-v2.ts", role: "decides REUSE / RECOMPUTE / ABSTAIN for a new workload from exact condition match, verified correctness and bounded evidence" },
] as const;

// ---------------------------------------------------------------------------
// Declared constants (sealed in the preregistration)

/** A strategy needs at least this many verified observations in a cell before it can be promoted. */
export const N_MIN_AIR1 = 3;
/** A candidate can be eliminated (or be the reference best) only after this many verified observations. */
export const ELIM_MIN_N_AIR1 = 2;
/** Bound half-width h = Z x max(sd, SD_FLOOR x mean) / sqrt(n). */
export const Z_AIR1 = 2;
export const SD_FLOOR_FRAC_AIR1 = 0.1;

export const EXPERIENCE_RULE_AIR1 =
  `Experience graph (declared). Knowledge is kept per condition cell (the adapter's condition key, every entry must match). Per candidate strategy: the verified costs observed in development (C_execution + C_verification of that trial), the count of failed verifications, and a state. Bound: mean ± h, h = ${Z_AIR1} x max(sample sd, ${SD_FLOOR_FRAC_AIR1} x mean) / sqrt(n). After every observation the cell is re-evaluated: a candidate with ANY failed verification is REJECTED for the cell and can never be promoted; among candidates with n >= ${ELIM_MIN_N_AIR1}, the lowest mean is the reference best, and every other candidate with n >= ${ELIM_MIN_N_AIR1} whose lower bound exceeds the best's upper bound is ELIMINATED (rejected as dominated; permanent; never sampled again). Promotion (RETAINED) = C ∧ P ∧ R ∧ G: C every observation of the best verified (no failure); P every other candidate rejected or eliminated (separated by the bounds); R the best has n >= ${N_MIN_AIR1}; G the strategy is admissible under the contract's constraints and permissions. Otherwise the cell is CONDITIONAL (evidence insufficient), or REJECTED if every candidate failed. A later failure or overlap revokes a retention. Next experiment (planner): while any active candidate has n < ${ELIM_MIN_N_AIR1}, only those are offered; the research score (information_gain 1/(1+n), execution_cost mean / max mean or 1 if unseen, risk 0, uncertainty 1 if n < 2 else min(1, h / mean)) ranks the offered set; a retained cell is exploited.`;

export const REUSE_RULE_AIR1 =
  "Reuse rule (declared). The transfer evaluator reuses knowledge for a new workload only if ALL hold: (1) matching conditions: the durable file's machine fingerprint, preregistration and adapter id/version/code hash equal the running ones, and a cell with exactly the workload's condition key exists; (2) verified correctness: that cell's retained strategy has no failed verification; (3) bounded evidence: the cell is RETAINED under the promotion rule (n >= N_MIN and separated bounds). Conditions do not match -> RECOMPUTE (no reuse; the workload is executed with the declared default strategy, never with remembered knowledge). Conditions match but the evidence is insufficient (CONDITIONAL) or the cell is REJECTED -> ABSTAIN (no reuse; default strategy). A failed result is never promoted.";

// ---------------------------------------------------------------------------
// SystemModel

export type RuntimeStateAIR1 = StateTuple & { readonly x_t: { readonly features: Readonly<Record<string, number>>; readonly conditions: ConditionsAIR1; readonly conditionKey: string } };

export const RuntimeSystemModelAIR1 = {
  kind: "SystemModel" as const,
  state<P>(contract: WorkloadContractAIR1<P>, adapter: DomainAdapterAIR1<P>): RuntimeStateAIR1 {
    const conditions = adapter.conditionsOf(contract.input.params);
    return {
      x_t: { features: adapter.featuresOf(contract.input.params), conditions, conditionKey: conditionKeyAIR1(conditions) },
      u_t: null,
      y_t: null,
      c_t: contract.constraints,
      e_t: { fingerprint: contract.input.fingerprint, oracle: contract.oracle.reference, segment: contract.evaluation.segment },
    };
  },
};

// ---------------------------------------------------------------------------
// ExperienceGraph

export type CandidateStateAIR1 = "active" | "eliminated" | "rejected" | "retained";
export type CandidateStatsAIR1 = { readonly id: string; costs: number[]; failed: number; state: CandidateStateAIR1 };
export type CellStatusAIR1 = "retained" | "conditional" | "rejected";
export type CellAIR1 = { readonly key: string; readonly conditions: ConditionsAIR1; readonly candidates: CandidateStatsAIR1[]; status: CellStatusAIR1; retained: string | null; promotion: PromotionRule | null; observations: number };

export type BoundsAIR1 = { readonly n: number; readonly mean: number | null; readonly sd: number | null; readonly lb: number | null; readonly ub: number | null };
export function boundsAIR1(costs: readonly number[]): BoundsAIR1 {
  const n = costs.length;
  if (n === 0) return { n, mean: null, sd: null, lb: null, ub: null };
  const mean = costs.reduce((s, x) => s + x, 0) / n;
  const sd = n >= 2 ? Math.sqrt(costs.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1)) : 0;
  const h = (Z_AIR1 * Math.max(sd, SD_FLOOR_FRAC_AIR1 * mean)) / Math.sqrt(n);
  return { n, mean, sd, lb: mean - h, ub: mean + h };
}

export class RuntimeExperienceGraphAIR1 {
  readonly kind = "ExperienceGraph" as const;
  readonly cells = new Map<string, CellAIR1>();

  cell(conditions: ConditionsAIR1, candidateIds: readonly string[]): CellAIR1 {
    const key = conditionKeyAIR1(conditions);
    let cell = this.cells.get(key);
    if (!cell) {
      cell = { key, conditions: { ...conditions }, candidates: candidateIds.map((id) => ({ id, costs: [], failed: 0, state: "active" as CandidateStateAIR1 })), status: "conditional", retained: null, promotion: null, observations: 0 };
      this.cells.set(key, cell);
    }
    return cell;
  }

  /** Record one development observation and re-evaluate the cell. Returns the cell's status before and after. */
  observe(cell: CellAIR1, candidateId: string, cost: number, verified: boolean, admissible: (id: string) => boolean): { before: CellStatusAIR1; after: CellStatusAIR1; retainedBefore: string | null; retainedAfter: string | null } {
    const before = cell.status;
    const retainedBefore = cell.retained;
    const c = cell.candidates.find((x) => x.id === candidateId);
    if (!c) throw new Error(`candidate ${candidateId} is not in cell ${cell.key}`);
    cell.observations += 1;
    if (!verified) { c.failed += 1; c.state = "rejected"; } else c.costs.push(cost);
    this.reevaluate(cell, admissible);
    return { before, after: cell.status, retainedBefore, retainedAfter: cell.retained };
  }

  reevaluate(cell: CellAIR1, admissible: (id: string) => boolean): void {
    for (const c of cell.candidates) { if (c.failed > 0) c.state = "rejected"; else if (c.state === "retained") c.state = "active"; }
    const actives = cell.candidates.filter((c) => c.state === "active");
    const eligible = actives.filter((c) => c.costs.length >= ELIM_MIN_N_AIR1);
    let best: CandidateStatsAIR1 | null = null;
    for (const c of eligible) {
      const m = boundsAIR1(c.costs).mean!;
      if (!best || m < boundsAIR1(best.costs).mean! || (m === boundsAIR1(best.costs).mean! && c.id < best.id)) best = c;
    }
    if (best) {
      const bestUb = boundsAIR1(best.costs).ub!;
      for (const c of eligible) if (c !== best && boundsAIR1(c.costs).lb! > bestUb) c.state = "eliminated";
    }
    const remaining = cell.candidates.filter((c) => c.state === "active");
    if (remaining.length === 0) { cell.status = "rejected"; cell.retained = null; cell.promotion = null; return; }
    if (best && remaining.length === 1 && remaining[0] === best) {
      const promotion: PromotionRule = { C: best.failed === 0, P: true, R: best.costs.length >= N_MIN_AIR1, G: admissible(best.id) };
      cell.promotion = promotion;
      if (promotion.C && promotion.P && promotion.R && promotion.G) { best.state = "retained"; cell.status = "retained"; cell.retained = best.id; return; }
    } else cell.promotion = best ? { C: best.failed === 0, P: false, R: best.costs.length >= N_MIN_AIR1, G: admissible(best.id) } : null;
    cell.status = "conditional";
    cell.retained = null;
  }

  snapshot(): CellSnapshotAIR1[] {
    return [...this.cells.values()].sort((a, b) => a.key.localeCompare(b.key)).map((cell) => ({
      key: cell.key, conditions: cell.conditions, status: cell.status, retained: cell.retained, promotion: cell.promotion, observations: cell.observations,
      candidates: cell.candidates.map((c) => ({ id: c.id, state: c.state, failed: c.failed, costs: [...c.costs], ...boundsAIR1(c.costs) })),
    }));
  }

  static fromSnapshot(cells: readonly CellSnapshotAIR1[]): RuntimeExperienceGraphAIR1 {
    const g = new RuntimeExperienceGraphAIR1();
    for (const s of cells) g.cells.set(s.key, { key: s.key, conditions: { ...s.conditions }, status: s.status, retained: s.retained, promotion: s.promotion, observations: s.observations, candidates: s.candidates.map((c) => ({ id: c.id, costs: [...c.costs], failed: c.failed, state: c.state })) });
    return g;
  }
}
export type CellSnapshotAIR1 = { readonly key: string; readonly conditions: ConditionsAIR1; readonly status: CellStatusAIR1; readonly retained: string | null; readonly promotion: PromotionRule | null; readonly observations: number; readonly candidates: readonly (BoundsAIR1 & { readonly id: string; readonly state: CandidateStateAIR1; readonly failed: number; readonly costs: readonly number[] })[] };
export const knowledgeSha256AIR1 = (cells: readonly CellSnapshotAIR1[], defaultStrategy: string | null): string => sha256Text(stableJson({ cells, defaultStrategy }));

// ---------------------------------------------------------------------------
// CounterfactualEngine

export type EstimateAIR1 = { readonly id: string; readonly predictedCost: number | null; readonly n: number; readonly deltaVvsBaseline: number | null; readonly state: CandidateStateAIR1 | "unseen" };
export const RuntimeCounterfactualEngineAIR1 = {
  kind: "CounterfactualEngine" as const,
  /** ΔV_i = V(i) − V(baseline), V = −cost, from verified development experience only. A missing estimate stays null (not invented). */
  estimate(cell: CellAIR1 | null, candidateIds: readonly string[], baselineId: string | null): EstimateAIR1[] {
    const meanOf = (id: string | null) => { if (!cell || !id) return null; const c = cell.candidates.find((x) => x.id === id); return c ? boundsAIR1(c.costs).mean : null; };
    const base = meanOf(baselineId);
    return candidateIds.map((id) => {
      const c = cell?.candidates.find((x) => x.id === id) ?? null;
      const m = meanOf(id);
      return { id, predictedCost: m, n: c?.costs.length ?? 0, deltaVvsBaseline: m !== null && base !== null ? base - m : null, state: c ? c.state : "unseen" };
    });
  },
};

// ---------------------------------------------------------------------------
// TransferEvaluator

export type ReuseContextAIR1 = { readonly fingerprintSha256: string; readonly preregistrationHash: string; readonly adapterId: string; readonly adapterVersion: string; readonly adapterCodeSha256: string };
export type TransferDecisionAIR1 = { readonly action: "REUSE" | "RECOMPUTE" | "ABSTAIN"; readonly verdict: VerdictName | null; readonly cellKey: string | null; readonly strategy: string | null; readonly reason: string };
export const RuntimeTransferEvaluatorAIR1 = {
  kind: "TransferEvaluator" as const,
  decide(conditions: ConditionsAIR1, graph: RuntimeExperienceGraphAIR1 | null, stored: ReuseContextAIR1 | null, running: ReuseContextAIR1): TransferDecisionAIR1 {
    const key = conditionKeyAIR1(conditions);
    if (!graph || !stored) return { action: "RECOMPUTE", verdict: null, cellKey: null, strategy: null, reason: "no accepted durable knowledge" };
    for (const f of ["fingerprintSha256", "preregistrationHash", "adapterId", "adapterVersion", "adapterCodeSha256"] as const) {
      if (stored[f] !== running[f]) return { action: "RECOMPUTE", verdict: null, cellKey: null, strategy: null, reason: `conditions do not match: ${f} differs` };
    }
    const cell = graph.cells.get(key);
    if (!cell) return { action: "RECOMPUTE", verdict: null, cellKey: null, strategy: null, reason: `conditions do not match: no cell ${key}` };
    if (cell.status === "retained" && cell.retained) {
      const c = cell.candidates.find((x) => x.id === cell.retained)!;
      if (c.failed === 0 && c.costs.length >= N_MIN_AIR1 && cell.promotion?.C && cell.promotion.P && cell.promotion.R && cell.promotion.G) {
        return { action: "REUSE", verdict: "RETAINED", cellKey: key, strategy: cell.retained, reason: `cell retained ${cell.retained} (n ${c.costs.length}, separated bounds, no failed verification)` };
      }
    }
    if (cell.status === "rejected") return { action: "ABSTAIN", verdict: "REJECTED", cellKey: key, strategy: null, reason: "every candidate in the matching cell failed verification; nothing is promoted" };
    return { action: "ABSTAIN", verdict: "INSUFFICIENT_EVIDENCE", cellKey: key, strategy: null, reason: "matching cell is conditional: evidence insufficient for reuse" };
  },
};

// ---------------------------------------------------------------------------
// ExperimentPlanner

export type PlanAIR1 = { readonly mode: "exploit" | "experiment" | "default"; readonly choice: string; readonly ranked: readonly RankedEstimate[]; readonly why: string };
export const RuntimeExperimentPlannerAIR1 = {
  kind: "ExperimentPlanner" as const,
  /**
   * Learning mode: a retained cell is exploited; otherwise the next bounded experiment is the active candidate ranked
   * first by the research score, among the under-sampled active candidates (n < ELIM_MIN_N) while any exist (successive
   * elimination), else among all active candidates. Inputs: information_gain = 1/(1+n); execution_cost = mean / max seen mean (1 if unseen);
   * risk = 0 for admissible candidates (inadmissible ones are not offered); uncertainty = 1 if n < 2 else min(1, h / mean).
   */
  plan(cell: CellAIR1, transfer: TransferDecisionAIR1, learning: boolean, defaultStrategy: string | null): PlanAIR1 {
    if (transfer.action === "REUSE" && transfer.strategy) return { mode: "exploit", choice: transfer.strategy, ranked: [], why: `reuse: ${transfer.reason}` };
    if (!learning) {
      if (!defaultStrategy) throw new Error("no default strategy for a frozen run");
      return { mode: "default", choice: defaultStrategy, ranked: [], why: `${transfer.action.toLowerCase()}: ${transfer.reason}; learning is disabled on this segment, so the declared default strategy ${defaultStrategy} runs` };
    }
    const actives = cell.candidates.filter((c) => c.state === "active");
    if (actives.length === 0) {
      if (!defaultStrategy) throw new Error(`cell ${cell.key} has no active candidate and no default`);
      return { mode: "default", choice: defaultStrategy, ranked: [], why: "no active candidate left in the cell; default strategy" };
    }
    const seenMeans = cell.candidates.map((c) => boundsAIR1(c.costs).mean).filter((m): m is number => m !== null);
    const maxMean = seenMeans.length ? Math.max(...seenMeans) : 1;
    // Successive elimination needs ELIM_MIN_N verified observations of every active candidate before any comparison,
    // so under-sampled active candidates are offered first; the research score ranks inside that set.
    const underSampled = actives.filter((c) => c.costs.length < ELIM_MIN_N_AIR1);
    const offered = underSampled.length > 0 ? underSampled : actives;
    const items: PlannerEstimate[] = offered.map((c) => {
      const b = boundsAIR1(c.costs);
      return {
        id: c.id,
        information_gain: 1 / (1 + b.n),
        execution_cost: b.mean === null ? 1 : b.mean / maxMean,
        risk: 0,
        uncertainty: b.n < 2 || b.mean === null || b.mean <= 0 ? 1 : Math.min(1, (b.ub! - b.mean) / b.mean),
        summary: `${c.id}: n ${b.n}${b.mean === null ? "" : `, mean ${b.mean.toFixed(6)}`}`,
      };
    });
    const ranked = rankPlannerEstimates(items);
    return { mode: "experiment", choice: ranked[0]!.id, ranked, why: `bounded experiment: ${ranked[0]!.id} ranks first (score ${ranked[0]!.score}) among ${offered.length} ${underSampled.length > 0 ? `under-sampled (n < ${ELIM_MIN_N_AIR1})` : "active"} candidates; cell ${transfer.action === "ABSTAIN" ? "conditional" : "new"}` };
  },
};

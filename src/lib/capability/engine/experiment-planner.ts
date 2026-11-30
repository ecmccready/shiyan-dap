/**
 * ExperimentPlanner. Ranks candidate next tests with a declared heuristic score.
 * Scoring inputs are estimates, not measurements. freezePlan writes one plan file.
 * verifyFreezeBeforeResults checks git history when a plan has results.
 * This module does not run an experiment and does not write into Level 4.
 * The interface literal stays status "proposed" so existing assignments stay valid.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ExperimentPlanner } from "../universal-interfaces";
import { FORBIDDEN_NEW_SEEDS, MISSING_LOG_ID, PLAN_PATH, SCORE_FORMULA, heuristicScore } from "./constants";
import type { Evidence } from "./evidence";
import { seal, sha256Text } from "./hash";
import { asArray, asBoolean, asRecord, asString, isRecord } from "./schema";
import type { SystemModelResult } from "./system-model";

export const experimentPlanner: ExperimentPlanner = {
  kind: "ExperimentPlanner",
  status: "proposed",
};

export type CandidateInput = {
  readonly id: string;
  readonly information_gain: number;
  readonly execution_cost: number;
  readonly risk: number;
  readonly uncertainty: number;
  readonly summary: string;
};

export type RankedCandidate = CandidateInput & {
  readonly rank: number;
  readonly score: number;
  readonly input_kind: "heuristic-estimate";
};

export type PlanBody = {
  readonly format: "improvement-engine-frozen-plan-v1";
  readonly locked_before_results: true;
  readonly results_forbidden_in_this_file: true;
  readonly results_path: null;
  readonly executed: false;
  readonly scoring_inputs: "heuristic estimates, not measurements";
  readonly scoring_formula: string;
  readonly scoring_note: string;
  readonly hypothesis: string;
  readonly chosen_id: string;
  readonly candidates: readonly RankedCandidate[];
  readonly test_plan: {
    readonly id: string;
    readonly domain: "robotics";
    readonly will_not_simulate: true;
    readonly seed_selected: null;
    readonly forbidden_seeds: readonly number[];
    readonly already_used_seeds_not_repeated: readonly number[];
    readonly required_arms: readonly string[];
    readonly feature_rule: string;
    readonly success_signal: string;
  };
  readonly boundaries: {
    readonly level4_writes: false;
    readonly phi: false;
    readonly clinical_claims: false;
    readonly clinical_note: string;
    readonly power: "needs real board";
    readonly physical_validation: "not yet physically validated";
    readonly acquisition_gate: "LOCKED";
    readonly acquisition_met_count: 0;
    readonly acquisition_condition_count: 5;
    readonly single_score: false;
  };
};

const CANDIDATES: readonly CandidateInput[] = [
  {
    id: MISSING_LOG_ID,
    information_gain: 0.9,
    execution_cost: 0.4,
    risk: 0.2,
    uncertainty: 0.7,
    summary: "Commit a per-step robotics log with greedy, look-back, and a feature-selected arm on one new seed. This is the measurement TransferEvaluator v2 does not have. Do not execute it here.",
  },
  {
    id: "silicon-suite-sign-on-a-new-seed-pair",
    information_gain: 0.55,
    execution_cost: 0.65,
    risk: 0.25,
    uncertainty: 0.4,
    summary: "Ask whether the v0.3 suite sign repeats on a seed pair that is not 9, 13, 17, 23, 31, 35, 53, or 59. Do not retune percent or hold. Do not execute it here.",
  },
  {
    id: "leave-addr12-full-replacement-outside-the-grid",
    information_gain: 0.35,
    execution_cost: 0.7,
    risk: 0.55,
    uncertainty: 0.6,
    summary: "The v0.3 training record already excludes ADDR_W 12 full replacement because hybrid was not bit-exact. A future log could keep that cell outside the selector grid. Do not execute it here.",
  },
];

function usedRoboticsSeeds(evidence: Evidence): number[] {
  const seeds = new Set<number>();
  for (const pack of evidence.packs) for (const seed of pack.seeds) seeds.add(seed.seed);
  for (const seed of evidence.transferV1.seeds) seeds.add(seed.seed);
  for (const seed of evidence.v2.seeds) seeds.add(seed.seed);
  for (const log of evidence.trajectories) {
    if (log.experiment === "feature-selected-v1") continue;
    seeds.add(log.seed);
  }
  return [...seeds].sort((a, b) => a - b);
}

export function rankCandidates(evidence: Evidence, model: SystemModelResult): RankedCandidate[] {
  const featureSeeds = new Set(model.features.map((feature) => feature.seed));
  const selectorSeeds = new Set(
    model.records.filter((record) => record.domain === "robotics" && record.u_t.domain === "robotics" && record.u_t.policy === "selector").map((record) => (record.x_t.domain === "robotics" ? record.x_t.seed : -1)),
  );
  const missing = [...featureSeeds].filter((seed) => !selectorSeeds.has(seed));
  if (missing.length === 0) throw new Error("planner expected trajectory seeds without a selector arm");
  for (const seed of FORBIDDEN_NEW_SEEDS) {
    if (CANDIDATES.some((item) => item.summary.includes(`seed ${seed} as the next`))) {
      throw new Error(`candidate names forbidden seed ${seed}`);
    }
  }
  const ranked = CANDIDATES.map((item) => ({
    ...item,
    score: heuristicScore(item),
    input_kind: "heuristic-estimate" as const,
    rank: 0,
  }));
  ranked.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  ranked.forEach((item, index) => {
    item.rank = index + 1;
  });
  if (ranked[0]?.id !== MISSING_LOG_ID) throw new Error("the missing robotics log is not the top-ranked test");
  const overlap = usedRoboticsSeeds(evidence).filter((seed) => FORBIDDEN_NEW_SEEDS.includes(seed as 9 | 13));
  if (overlap.length > 0) throw new Error(`forbidden seeds appeared in robotics evidence: ${overlap.join(",")}`);
  return ranked;
}

export function buildPlanBody(evidence: Evidence, model: SystemModelResult): PlanBody {
  const candidates = rankCandidates(evidence, model);
  return {
    format: "improvement-engine-frozen-plan-v1",
    locked_before_results: true,
    results_forbidden_in_this_file: true,
    results_path: null,
    executed: false,
    scoring_inputs: "heuristic estimates, not measurements",
    scoring_formula: SCORE_FORMULA,
    scoring_note: "information_gain, execution_cost, risk, and uncertainty are heuristic estimates in the unit interval. The weights 1, 0.35, 0.35, and 0.30 are declared here. None of these inputs is a measurement.",
    hypothesis: "A per-step robotics log on one seed outside the already measured set, and outside seeds 9 and 13, can record greedy, look-back, and the recovery arm chosen by applying the retained silicon class rule to disturbance features extracted from that same log. Until that log exists, a feature-based cross-domain Promote score has insufficient evidence. This plan does not collect the log.",
    chosen_id: candidates[0]!.id,
    candidates,
    test_plan: {
      id: MISSING_LOG_ID,
      domain: "robotics",
      will_not_simulate: true,
      seed_selected: null,
      forbidden_seeds: [...FORBIDDEN_NEW_SEEDS],
      already_used_seeds_not_repeated: usedRoboticsSeeds(evidence),
      required_arms: ["greedy", "look-back", "feature-selected"],
      feature_rule: "Extract disturbance features from logged actions, contact forces, rewards, and intervention flags. Do not copy a hand-written window schedule into the policy.",
      success_signal: "A committed log with the three arms would let a later run score Promote(r) = C ∧ P ∧ R ∧ G or reject it. This file contains no arm and no measured delta.",
    },
    boundaries: {
      level4_writes: false,
      phi: false,
      clinical_claims: false,
      clinical_note: "Clinical validation and privacy safeguards are essential.",
      power: "needs real board",
      physical_validation: "not yet physically validated",
      acquisition_gate: "LOCKED",
      acquisition_met_count: 0,
      acquisition_condition_count: 5,
      single_score: false,
    },
  };
}

function assertWritable(rel: string): void {
  if (rel.includes("level4") || rel.startsWith("src/") || rel.includes("..")) {
    throw new Error(`refuse to write ${rel}`);
  }
  if (!rel.startsWith("fixtures/capability/")) throw new Error(`plan writes stay under fixtures/capability: ${rel}`);
}

export function freezePlan(root: string, evidence: Evidence, model: SystemModelResult, destination = PLAN_PATH): { path: string; plan_sha256: string; text: string } {
  assertWritable(destination);
  const body = buildPlanBody(evidence, model);
  const sealed = seal({ ...body }, "plan_sha256");
  writeFileSync(join(root, destination), sealed.text, "utf8");
  return { path: destination, plan_sha256: sealed.hash, text: sealed.text };
}

export function readFrozenPlan(root: string, evidence: Evidence, model: SystemModelResult, destination = PLAN_PATH): { body: PlanBody; plan_sha256: string; file_sha256: string; text: string } {
  const abs = join(root, destination);
  if (!existsSync(abs)) throw new Error(`frozen plan is missing at ${destination}. Run engine:run --freeze once.`);
  const text = readFileSync(abs, "utf8");
  const parsed = JSON.parse(text) as unknown;
  if (!isRecord(parsed)) throw new Error("frozen plan must be an object");
  const plan_sha256 = asString(parsed.plan_sha256, "plan.plan_sha256");
  const copy = { ...parsed };
  delete copy.plan_sha256;
  const expected = buildPlanBody(evidence, model);
  const sealed = seal({ ...expected }, "plan_sha256");
  if (sealed.hash !== plan_sha256 || sealed.text !== text) {
    throw new Error("frozen plan does not match the recomputed plan body");
  }
  return { body: expected, plan_sha256, file_sha256: sha256Text(text), text };
}

export type FreezeOrder =
  | { readonly status: "no-results"; readonly plan_path: string }
  | { readonly status: "ordered"; readonly plan_commit: string; readonly results_commit: string }
  | { readonly status: "violation"; readonly reason: string };

function firstAdd(root: string, rel: string): string | null {
  const out = execFileSync("git", ["log", "--diff-filter=A", "--format=%H", "--", rel], { cwd: root, encoding: "utf8" }).trim();
  const lines = out.split("\n").filter((line) => line.length > 0);
  return lines[lines.length - 1] ?? null;
}

function isAncestor(root: string, earlier: string, later: string): boolean {
  try {
    execFileSync("git", ["merge-base", "--is-ancestor", earlier, later], { cwd: root, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export function verifyFreezeBeforeResults(root: string, input: { planPath: string; resultsPath: string | null }): FreezeOrder {
  const planAbs = join(root, input.planPath);
  if (!existsSync(planAbs)) return { status: "violation", reason: "plan file is missing" };
  const parsed = JSON.parse(readFileSync(planAbs, "utf8")) as unknown;
  const plan = asRecord(parsed, input.planPath);
  if (plan.locked_before_results !== true || plan.results_forbidden_in_this_file !== true) {
    return { status: "violation", reason: "plan is not locked before results" };
  }
  for (const key of ["verdict", "measurement_sha256", "seeds_measured", "measured_delta"]) {
    if (Object.prototype.hasOwnProperty.call(plan, key)) return { status: "violation", reason: `plan contains ${key}` };
  }
  if (input.resultsPath === null || !existsSync(join(root, input.resultsPath))) {
    return { status: "no-results", plan_path: input.planPath };
  }
  const results = JSON.parse(readFileSync(join(root, input.resultsPath), "utf8")) as unknown;
  asRecord(results, input.resultsPath);
  const planCommit = firstAdd(root, input.planPath);
  const resultsCommit = firstAdd(root, input.resultsPath);
  if (!planCommit || !resultsCommit) return { status: "violation", reason: "git has no add commit for the plan or the results" };
  if (!isAncestor(root, planCommit, resultsCommit)) {
    return { status: "violation", reason: `${planCommit} is not an ancestor of ${resultsCommit}` };
  }
  return { status: "ordered", plan_commit: planCommit, results_commit: resultsCommit };
}

export type PlannerEstimate = {
  readonly id: string;
  readonly information_gain: number;
  readonly execution_cost: number;
  readonly risk: number;
  readonly uncertainty: number;
  readonly summary: string;
};

export type RankedEstimate = PlannerEstimate & {
  readonly rank: number;
  readonly score: number;
  readonly input_kind: "heuristic-estimate";
};

/** Rank declared heuristic estimates. The estimates are not measurements. */
export function rankPlannerEstimates(items: readonly PlannerEstimate[]): RankedEstimate[] {
  if (items.length === 0) throw new Error("planner needs at least one candidate");
  const ranked = items.map((item) => ({
    ...item,
    score: heuristicScore(item),
    input_kind: "heuristic-estimate" as const,
    rank: 0,
  }));
  ranked.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  ranked.forEach((item, index) => {
    item.rank = index + 1;
  });
  return ranked;
}

export function assertPlanHasNoMeasuredResults(plan: PlanBody): void {
  asBoolean(plan.executed, "executed");
  if (plan.executed !== false) throw new Error("the example plan must not be executed");
  if (plan.results_path !== null) throw new Error("the example plan must not name a results file");
  asArray(plan.test_plan.forbidden_seeds, "forbidden");
  for (const seed of plan.test_plan.forbidden_seeds) {
    if (seed === 9 || seed === 13) continue;
    throw new Error("forbidden seed list drifted");
  }
  if (plan.test_plan.forbidden_seeds.length !== 2) throw new Error("forbidden seed list must stay 9 and 13");
  asString(plan.hypothesis, "hypothesis");
}

/**
 * TransferEvaluator v2. Scores measured transfers of the retained silicon rule.
 * Cross-domain scoring stays INSUFFICIENT_EVIDENCE when the feature-selected
 * robotics arm was not measured. It does not simulate a replacement.
 * It uses SystemModel, CounterfactualEngine, ExperimentPlanner, and ExperienceGraph.
 * This module does not write into Level 4.
 * The interface literal stays status "proposed" so existing assignments stay valid.
 */
import type { TransferEvaluator } from "../universal-interfaces";
import { MISSING_LOG_ID } from "./constants";
import type { CounterfactualRow } from "./counterfactual-engine";
import { counterfactualEngine } from "./counterfactual-engine";
import type { Evidence } from "./evidence";
import type { ExperienceGraphResult, ResultNode } from "./experience-graph";
import { experienceGraph } from "./experience-graph";
import type { PlanBody } from "./experiment-planner";
import { experimentPlanner } from "./experiment-planner";
import { systemModel, type SystemModelResult } from "./system-model";

export const transferEvaluatorV2: TransferEvaluator = {
  kind: "TransferEvaluator",
  status: "proposed",
};

export const USES = [systemModel.kind, counterfactualEngine.kind, experimentPlanner.kind, experienceGraph.kind] as const;

export type VerdictName = "RETAINED" | "REJECTED" | "INSUFFICIENT_EVIDENCE";

export type VerdictCondition = {
  readonly id: "C" | "P" | "R" | "G";
  readonly evaluated: boolean;
  readonly pass: boolean | null;
  readonly reason: string;
};

export type TransferVerdict = {
  readonly id: string;
  readonly scope: string;
  readonly verdict: VerdictName;
  readonly evaluated: boolean;
  readonly conditions: readonly VerdictCondition[];
  readonly promote_satisfied: boolean | null;
  readonly summary: string;
  readonly missing_experiment_id: string | null;
  readonly family_row_ids: readonly string[];
};

function fromResult(result: ResultNode): VerdictCondition[] {
  return result.conditions.map((item) => ({ id: item.id, evaluated: item.evaluated, pass: item.pass, reason: item.reason }));
}

function promoteOf(conditions: readonly VerdictCondition[]): boolean | null {
  if (conditions.some((item) => !item.evaluated || item.pass === null)) return null;
  return conditions.every((item) => item.pass === true);
}

function verdictFrom(conditions: readonly VerdictCondition[]): VerdictName {
  const promote = promoteOf(conditions);
  if (promote === null) return "INSUFFICIENT_EVIDENCE";
  return promote ? "RETAINED" : "REJECTED";
}

function assertConsistent(verdict: TransferVerdict): void {
  if (verdict.id === "adaptive-model-discovery-robotics" && verdict.verdict === "INSUFFICIENT_EVIDENCE") {
    const promote = promoteOf(verdict.conditions);
    if (promote !== false || verdict.promote_satisfied !== false) {
      throw new Error(`${verdict.id} must keep Promote false when the selector matches the baseline`);
    }
    if (verdict.conditions.some((item) => !item.evaluated || item.pass === null)) {
      throw new Error(`${verdict.id} left a held-out condition unscored`);
    }
    return;
  }
  if (verdict.verdict === "INSUFFICIENT_EVIDENCE") {
    if (verdict.promote_satisfied !== null) throw new Error(`${verdict.id} invents a Promote result`);
    if (verdict.conditions.some((item) => item.evaluated || item.pass !== null)) throw new Error(`${verdict.id} evaluates a missing measurement`);
    return;
  }
  const promote = promoteOf(verdict.conditions);
  if (verdict.verdict === "RETAINED" && promote !== true) throw new Error(`${verdict.id} is RETAINED without C ∧ P ∧ R ∧ G`);
  if (verdict.verdict === "REJECTED" && promote !== false) throw new Error(`${verdict.id} is REJECTED without a failed condition`);
  if (verdict.promote_satisfied !== promote) throw new Error(`${verdict.id} Promote flag drifted`);
}

function scoredFeatureVerdict(measured: Evidence["featureSelected"], featureArms: readonly { seed: number }[]): TransferVerdict {
  if (!measured.present || !measured.conditions || !measured.verdict || !measured.page_statement) {
    throw new Error("feature-selected fixture is missing its verdict");
  }
  for (const seed of measured.seeds) {
    if (!featureArms.some((feature) => feature.seed === seed.seed)) {
      throw new Error(`missing feature-selected log for seed ${seed.seed}`);
    }
  }
  const conditions: VerdictCondition[] = (["C", "P", "R", "G"] as const).map((id) => ({
    id,
    evaluated: true,
    pass: measured.conditions![id].pass,
    reason: measured.conditions![id].reason,
  }));
  const verdict = verdictFrom(conditions);
  if (verdict !== measured.verdict) throw new Error("feature-selected verdict does not match C ∧ P ∧ R ∧ G");
  const seeds = measured.seeds.map((seed) => seed.seed).join(", ");
  return {
    id: "silicon-rule-to-robotics-features",
    scope: `Feature-based transfer of the retained silicon rule onto robotics. Seeds ${seeds}. The recovery is chosen from the measured residual and the completed full-activity run, at a latency of one step. A hand-written window schedule is not the selector.`,
    verdict,
    evaluated: true,
    conditions,
    promote_satisfied: promoteOf(conditions),
    summary: `${featureArms.length} feature-selected logs were measured on seeds ${seeds}. ${measured.page_statement}`,
    missing_experiment_id: null,
    family_row_ids: measured.seeds.map((seed) => `robotics-feature-seed-${seed.seed}-vs-baseline`),
  };
}

export function evaluateTransferV2(input: {
  evidence: Evidence;
  model: SystemModelResult;
  rows: readonly CounterfactualRow[];
  plan: PlanBody;
  graph: ExperienceGraphResult;
}): TransferVerdict[] {
  if (USES.length !== 4) throw new Error("transfer v2 must use the four sibling modules");
  const suite = input.graph.results.find((item) => item.id === "silicon-v03");
  if (!suite) throw new Error("experience graph is missing silicon-v03");
  const suiteConditions = fromResult(suite);
  const familyIds = ["sparse", "modest", "burst", "sustained"].map((name) => `silicon-v03-${name}-vs-always-hybrid`);
  for (const id of familyIds) {
    if (!input.rows.some((row) => row.id === id && row.measured.channel === "recomputed")) throw new Error(`missing family row ${id}`);
  }
  const familyValues = familyIds.map((id) => {
    const row = input.rows.find((item) => item.id === id)!;
    return { id, value: row.measured.value };
  });
  const everyFamily = familyValues.every((item) => item.value !== null && item.value > 0);
  const strictConditions: VerdictCondition[] = [
    { ...suiteConditions[0]! },
    {
      id: "P",
      evaluated: true,
      pass: everyFamily,
      reason: everyFamily
        ? "Every workload family has a positive recomputed ΔV against always-hybrid."
        : `Family ΔV against always-hybrid: ${familyValues.map((item) => `${item.id} ${item.value}`).join("; ")}. A zero is a tie. A tie is not an improvement.`,
    },
    suiteConditions[2]!,
    suiteConditions[3]!,
  ];
  const featureArms = input.model.features.filter((feature) => feature.policy === "feature-selected");
  if (!input.plan.candidates.some((item) => item.id === MISSING_LOG_ID)) {
    throw new Error("ExperimentPlanner did not propose the missing robotics log");
  }
  const measured = input.evidence.featureSelected;
  const featureVerdict: TransferVerdict = measured.present && measured.conditions && measured.verdict && measured.page_statement
    ? scoredFeatureVerdict(measured, featureArms)
    : {
        id: "silicon-rule-to-robotics-features",
        scope: "Feature-based transfer of the retained silicon rule onto robotics. Measured trajectory features are inputs. A hand-written window schedule is not the selector.",
        verdict: "INSUFFICIENT_EVIDENCE",
        evaluated: false,
        conditions: (["C", "P", "R", "G"] as const).map((id) => ({
          id,
          evaluated: false,
          pass: null,
          reason: "Not scored. The measured logs have greedy and look-back arms. They do not have an arm whose policy was chosen from trajectory features. Seeds 71 and 89 have a v1 schedule selector and no per-step log in this engine, so those ΔΦ values are not reused as a feature-based score.",
        })),
        promote_satisfied: null,
        summary: `${input.model.features.length} measured policy logs were featurized (${featureArms.length} feature-selected arms on those seeds). Promote is not scored. The planner's top test, ${MISSING_LOG_ID}, is the missing experiment. v1's retained schedule test stays a separate result and is not reused as this verdict.`,
        missing_experiment_id: MISSING_LOG_ID,
        family_row_ids: [],
      };
  const v2Fixture = input.graph.results.find((item) => item.id === "transfer-v2");
  const v2Verdict: TransferVerdict | null = v2Fixture
    ? {
        id: "silicon-rule-v2-committed-fixture",
        scope: `Committed v2 fixture on seeds ${input.evidence.v2.seeds.map((seed) => seed.seed).join(", ")}. The class rule was applied through the pre-registered windows. This engine does not rerun those seeds.`,
        verdict: verdictFrom(fromResult(v2Fixture)),
        evaluated: true,
        conditions: fromResult(v2Fixture),
        promote_satisfied: promoteOf(fromResult(v2Fixture)),
        summary: `The committed v2 result is ${v2Fixture.disposition}. v1_evidence_relation is ${input.evidence.v2.v1_evidence_relation}. ${input.evidence.v2.page_statement ?? ""}`,
        missing_experiment_id: null,
        family_row_ids: input.evidence.v2.seeds.map((seed) => `robotics-v2-seed-${seed.seed}-vs-baseline`),
      }
    : null;
  const verdicts: TransferVerdict[] = [
    {
      id: "silicon-suite-across-seeds",
      scope: "Silicon workload families on held-out seeds 53 and 59. This restates the committed v0.3 suite comparison. It is not a cross-domain transfer and not a physical board result.",
      verdict: verdictFrom(suiteConditions),
      evaluated: true,
      conditions: suiteConditions,
      promote_satisfied: promoteOf(suiteConditions),
      summary: "The retained v0.3 selector is faster than always-hybrid on the suite, and both held-out seeds have a positive recomputed ΔV. The published suite figure is the measured 25.566089 µs. No held-out numeric prediction exists.",
      missing_experiment_id: null,
      family_row_ids: familyIds,
    },
    {
      id: "silicon-every-family-strict",
      scope: "Same measured cells. The claim under test is a strict improvement inside every workload family, not only on the suite.",
      verdict: verdictFrom(strictConditions),
      evaluated: true,
      conditions: strictConditions,
      promote_satisfied: promoteOf(strictConditions),
      summary: "The suite gain is the burst family, where the selector chooses n4-full-scan. sparse, modest, and sustained choose hybrid, so their ΔV against always-hybrid is a tie. The strict every-family claim is rejected.",
      missing_experiment_id: null,
      family_row_ids: familyIds,
    },
    {
      ...featureVerdict,
    },
    ...(v2Verdict ? [v2Verdict] : []),
  ];
  const discoveryNode = input.graph.results.find((item) => item.id === "adaptive-model-discovery");
  if (discoveryNode && input.evidence.discovery.present) {
    const discoveryConditions = fromResult(discoveryNode);
    const discoveryVerdictName = input.evidence.discovery.verdict === "INSUFFICIENT_EVIDENCE"
      ? "INSUFFICIENT_EVIDENCE"
      : verdictFrom(discoveryConditions);
    verdicts.push({
      id: "adaptive-model-discovery-robotics",
      scope: "Held-out robotics seeds on lateral-dual-step and lateral-impulse-then-chirp. The residual-bin selector is compared with always-look-back and always-greedy. This is not a chip result.",
      verdict: discoveryVerdictName,
      evaluated: true,
      conditions: discoveryConditions,
      promote_satisfied: discoveryVerdictName === "INSUFFICIENT_EVIDENCE" ? false : promoteOf(discoveryConditions),
      summary: `${discoveryNode.reusable_when}`,
      missing_experiment_id: null,
      family_row_ids: input.evidence.discovery.cells.map((cell) => `discovery-robotics-seed-${cell.seed}-${cell.family}-vs-look-back`),
    });
  }
  for (const verdict of verdicts) assertConsistent(verdict);
  if (input.evidence.v03.held_out_seeds.some((seed) => seed === 9 || seed === 13)) {
    throw new Error("v03 held-out list includes a forbidden seed");
  }
  return verdicts;
}

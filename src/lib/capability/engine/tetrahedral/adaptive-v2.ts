/**
 * Adaptive Scaling v2. Depth is a function of complexity, uncertainty,
 * expected value, and available resources. A tied intermediate score does not
 * buy a shared mean. Level 3.1 keeps the evidence ring when weight traffic stops.
 * Read-only with respect to the Level 4 plant. The v1 controller is not modified.
 */
import type { TaskInput } from "./cell";
import { resourceCap, type AdaptiveAction, type AdaptiveDepth, type ProblemDescription } from "./adaptive";

export const FRESH_SEEDS = [379, 1013, 1069] as const;

export const PRIOR_SEEDS = [9, 13, 17, 21, 23, 34, 53, 55, 59, 71, 89, 101, 103, 107, 109, 113, 127, 131, 132, 133] as const;

export const SCORE_WEIGHTS_V2 = { complexity: 0.34, uncertainty: 0.33, expectedValue: 0.33 } as const;

export const INITIAL_V2 = {
  level3MinScore: 0.72,
  level3MinUncertainty: 0.75,
  level3MinComplexity: 0.7,
  level2MinScore: 0.45,
  level2MinComplexity: 0.55,
  level2MaxUncertainty: 0.75,
} as const;

export const ADJUST_V2 = {
  oscillationUncertainty: 0.75,
  informativeUncertainty: 0.5,
  informativeComplexity: 0.5,
  contractUncertaintyBelow: 0.5,
  contractComplexityBelow: 0.55,
} as const;

export const INPUT_RULE_V2 =
  "Features are numeric. Workload names are not a lookup table. frameRatio = min(1, frames / 8). complexity = 0.50 * fraction + 0.35 * frameRatio + 0.15 * (addr_w / 12). uncertainty = 1 - abs(fraction - frameRatio). expectedValue = min(1, frameRatio * min(1, fraction / 0.25)). availableResources is 1 in this benchmark. The score is 0.34 * complexity + 0.33 * uncertainty + 0.33 * expectedValue. Initial depth is 3 when the score is at least 0.72 and uncertainty is at least 0.75 and complexity is at least 0.70. Otherwise it is 2 when the score is at least 0.45 and complexity is at least 0.55 and uncertainty is below 0.75. Otherwise it is 1. The resource cap still applies: below 1/3 the cap is 1, below 2/3 the cap is 2. These inputs are not the frozen selector, the measured-best strategy, or a cycle count.";

export const ADJUST_RULE_V2 =
  "The intermediate pass is the first pass of a fresh machine. Zero weights tie, and the tie-break predicts event-driven, so the margin is 0. That cold start is not evidence that a deeper shared mean is worthwhile. If the probe was not rejected, or the evidence is unverified, or the gate reports an error, depth expands by one when the resource cap allows. The unverified probe is rejected and is not a successful result. If the margin is 0 and uncertainty is at least 0.75 and depth is above 1, depth contracts to 1. High feature ambiguity is the regime where a thin shared mean oscillates, so the local cell is the depth that is worthwhile. If the margin is 0 and depth is above 1 and uncertainty is below 0.75, depth contracts by one. If the margin is above 0, the evidence is clean, and the commit still disagrees with the frozen selector, depth expands by one when uncertainty is at least 0.5 and complexity is at least 0.5 and the cap allows it. If the evidence is clean, the margin is above 0, uncertainty is below 0.5, complexity is below 0.55, and depth is above 1, depth contracts by one. Otherwise depth holds. When depth holds, the same machine continues and keeps its weights. When depth changes, the task joins the machine already running at the destination. That machine keeps the weights it has learned. The source machine's mean is not copied.";

export const COORDINATION_RULE_V2 =
  "Level 3.1 coordinates the 16 cells with three gates. Weight snapshots move on a star of real tetrahedral edges into the hub vertex and back out, instead of every directed edge. A snapshot that still equals the last adopted weights is not sent; the hub reuses it. When every snapshot is unchanged, weight traffic stops for that pass. The evidence ring still runs on every pass, inside each cluster and across the four clusters, and the neighbor still rejects an unverified probe. Full Level 3 remains the published all-to-all exchange. Level 3.1 does not change the mean on a pass that still synchronizes, and it skips a pass only when that mean would not change.";

export const SUCCESS_CONDITION_V2 =
  "On the fresh untouched seeds, Adaptive v2 produces a verified useful outcome for every task, the same 100 percent correctness bar as fixed Level 2, and its sequential operations per verified useful outcome are strictly lower than fixed Level 2 on those same tasks. The ratio uses counted software operations. Hardware-simulation microseconds are not in the ratio. The 20-task seeds 53 and 59 are a continuity comparison and are not this condition.";

export type V2Verification = {
  readonly verified: boolean;
  readonly probeRejected: boolean;
  readonly disagreement: boolean;
  readonly gateErrors: number;
  readonly margin: number;
};

export type V2Decision = {
  readonly initialL: AdaptiveDepth;
  readonly adjustedL: AdaptiveDepth;
  readonly finalL: AdaptiveDepth;
  readonly action: AdaptiveAction;
  readonly reason: string;
  readonly score: number;
  readonly resourceCap: AdaptiveDepth;
  readonly inputs: ProblemDescription;
  readonly margin: number;
  readonly coldStart: boolean;
};

export function preregistrationBody(): {
  readonly fresh_seeds: readonly number[];
  readonly success_condition: string;
  readonly input_rule: string;
  readonly adjust_rule: string;
  readonly coordination_rule: string;
  readonly score_weights: typeof SCORE_WEIGHTS_V2;
  readonly initial: typeof INITIAL_V2;
  readonly adjust: typeof ADJUST_V2;
} {
  return {
    fresh_seeds: [...FRESH_SEEDS],
    success_condition: SUCCESS_CONDITION_V2,
    input_rule: INPUT_RULE_V2,
    adjust_rule: ADJUST_RULE_V2,
    coordination_rule: COORDINATION_RULE_V2,
    score_weights: SCORE_WEIGHTS_V2,
    initial: INITIAL_V2,
    adjust: ADJUST_V2,
  };
}

function clamp01(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error(`${label} must be inside [0, 1]`);
  return value;
}

export function problemFromTaskV2(task: Pick<TaskInput, "fraction" | "frames" | "addr_w" | "seed">, availableResources = 1): ProblemDescription {
  if (task.seed === 9 || task.seed === 13) throw new Error("seeds 9 and 13 are not read");
  const frameRatio = Math.min(1, task.frames / 8);
  const complexity = clamp01(0.5 * task.fraction + 0.35 * frameRatio + 0.15 * (task.addr_w / 12), "complexity");
  const uncertainty = clamp01(1 - Math.abs(task.fraction - frameRatio), "uncertainty");
  const expectedValue = clamp01(Math.min(1, frameRatio * Math.min(1, task.fraction / 0.25)), "expectedValue");
  return { complexity, uncertainty, expectedValue, availableResources };
}

export function depthScoreV2(problem: ProblemDescription): number {
  return SCORE_WEIGHTS_V2.complexity * clamp01(problem.complexity, "complexity")
    + SCORE_WEIGHTS_V2.uncertainty * clamp01(problem.uncertainty, "uncertainty")
    + SCORE_WEIGHTS_V2.expectedValue * clamp01(problem.expectedValue, "expectedValue");
}

export function selectInitialDepthV2(problem: ProblemDescription): AdaptiveDepth {
  const cap = resourceCap(problem.availableResources);
  const complexity = clamp01(problem.complexity, "complexity");
  const uncertainty = clamp01(problem.uncertainty, "uncertainty");
  const score = depthScoreV2(problem);
  const raw: AdaptiveDepth = score >= INITIAL_V2.level3MinScore
    && uncertainty >= INITIAL_V2.level3MinUncertainty
    && complexity >= INITIAL_V2.level3MinComplexity
    ? 3
    : score >= INITIAL_V2.level2MinScore
      && complexity >= INITIAL_V2.level2MinComplexity
      && uncertainty < INITIAL_V2.level2MaxUncertainty
      ? 2
      : 1;
  return (raw > cap ? cap : raw) as AdaptiveDepth;
}

function stepDown(depth: AdaptiveDepth): AdaptiveDepth {
  return depth === 1 ? 1 : (depth - 1) as AdaptiveDepth;
}

function stepUp(depth: AdaptiveDepth, cap: AdaptiveDepth): AdaptiveDepth {
  const next = depth === 3 ? 3 : (depth + 1) as AdaptiveDepth;
  return next > cap ? cap : next;
}

export function adjustDepthV2(initialL: AdaptiveDepth, problem: ProblemDescription, verification: V2Verification): V2Decision {
  const cap = resourceCap(problem.availableResources);
  const inputs = {
    complexity: clamp01(problem.complexity, "complexity"),
    uncertainty: clamp01(problem.uncertainty, "uncertainty"),
    expectedValue: clamp01(problem.expectedValue, "expectedValue"),
    availableResources: clamp01(problem.availableResources, "availableResources"),
  };
  const score = depthScoreV2(inputs);
  const margin = verification.margin;
  if (!Number.isFinite(margin) || margin < 0) throw new Error("margin must be a non-negative number");
  const coldStart = margin === 0;
  const clean = verification.verified === true && verification.probeRejected === true && verification.gateErrors === 0;
  let action: AdaptiveAction = "hold";
  let adjustedL = initialL;
  let reason: string;
  if (!verification.probeRejected || !verification.verified || verification.gateErrors > 0) {
    if (initialL < cap) {
      action = "expand";
      adjustedL = stepUp(initialL, cap);
      reason = verification.probeRejected
        ? "Intermediate verification failed, so depth expands by one. An unverified result is not accepted."
        : "The unverified probe was rejected. Depth expands by one so the task can be checked again. The rejected probe is not a successful result.";
    } else {
      reason = "Verification failed and the resource cap already holds the depth. The unverified probe was rejected and is not a successful result.";
    }
  } else if (coldStart && inputs.uncertainty >= ADJUST_V2.oscillationUncertainty && initialL > 1) {
    action = "contract";
    adjustedL = 1;
    reason = "The intermediate scores were tied, so the disagreement is the cold-start tie-break and not a measured need for a shared mean. Uncertainty is high enough that a thin shared mean oscillates, so depth contracts to the local cell.";
  } else if (coldStart && initialL > 1) {
    action = "contract";
    adjustedL = stepDown(initialL);
    reason = "The intermediate scores were tied. A tie does not justify the current depth, so depth contracts by one. The features are separated enough that this is not the oscillation case.";
  } else if (!coldStart && verification.disagreement && inputs.uncertainty >= ADJUST_V2.informativeUncertainty && inputs.complexity >= ADJUST_V2.informativeComplexity) {
    if (initialL < cap) {
      action = "expand";
      adjustedL = stepUp(initialL, cap);
      reason = "The intermediate commit disagreed with the frozen selector after a nonzero margin, and complexity and uncertainty are both high enough that one more depth is worthwhile.";
    } else {
      reason = "The intermediate commit disagreed after a nonzero margin, but the resource cap already holds the depth.";
    }
  } else if (clean && !coldStart && inputs.uncertainty < ADJUST_V2.contractUncertaintyBelow && inputs.complexity < ADJUST_V2.contractComplexityBelow && initialL > 1) {
    action = "contract";
    adjustedL = stepDown(initialL);
    reason = "Verification passed with a nonzero margin, and complexity and uncertainty are both low, so depth contracts by one.";
  } else if (coldStart) {
    reason = "The intermediate scores were tied at depth 1. The local cell keeps the depth and keeps its weights. The unverified probe was rejected.";
  } else {
    reason = "Verification passed and the depth already matches the score, so the depth holds and the machine keeps its weights. The unverified probe was rejected.";
  }
  return {
    initialL,
    adjustedL,
    finalL: adjustedL,
    action,
    reason,
    score,
    resourceCap: cap,
    inputs,
    margin,
    coldStart,
  };
}

export const RULE_DEMONSTRATIONS_V2 = [
  {
    name: "low-score-clean-hold",
    problem: { complexity: 0.2, uncertainty: 0.1, expectedValue: 0.05, availableResources: 1 },
    verification: { verified: true, probeRejected: true, disagreement: false, gateErrors: 0, margin: 0.4 },
  },
  {
    name: "oscillation-cold-start-contract",
    problem: { complexity: 0.95, uncertainty: 1, expectedValue: 1, availableResources: 1 },
    verification: { verified: true, probeRejected: true, disagreement: true, gateErrors: 0, margin: 0 },
  },
  {
    name: "separated-cold-start-step-down",
    problem: { complexity: 0.7, uncertainty: 0.2, expectedValue: 0.8, availableResources: 1 },
    verification: { verified: true, probeRejected: true, disagreement: true, gateErrors: 0, margin: 0 },
  },
  {
    name: "informative-disagree-expand",
    problem: { complexity: 0.7, uncertainty: 0.6, expectedValue: 0.4, availableResources: 1 },
    verification: { verified: true, probeRejected: true, disagreement: true, gateErrors: 0, margin: 0.2 },
  },
  {
    name: "unverified-probe-rejected",
    problem: { complexity: 0.3, uncertainty: 0.2, expectedValue: 0.1, availableResources: 1 },
    verification: { verified: false, probeRejected: false, disagreement: true, gateErrors: 1, margin: 0.2 },
  },
  {
    name: "resource-cap-blocks-expansion",
    problem: { complexity: 0.9, uncertainty: 0.9, expectedValue: 1, availableResources: 0.2 },
    verification: { verified: false, probeRejected: false, disagreement: true, gateErrors: 1, margin: 0.2 },
  },
] as const;

export function demonstrateRuleV2(): readonly (V2Decision & { readonly name: string })[] {
  return RULE_DEMONSTRATIONS_V2.map((item) => ({
    name: item.name,
    ...adjustDepthV2(selectInitialDepthV2(item.problem), item.problem, item.verification),
  }));
}

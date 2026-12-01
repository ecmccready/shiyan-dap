/**
 * Adaptive Scaling v3. Depth is chosen from complexity, uncertainty,
 * expected value, and available resources, then checked against the
 * intermediate verification signal. The selector never reads a beneficial-depth
 * label. Read-only with respect to the Level 4 plant.
 */
import { resourceCap, type AdaptiveAction, type AdaptiveDepth, type ProblemDescription } from "./adaptive";
import { OpCounter } from "./geometry";

export const SCORE_WEIGHTS_V3 = { complexity: 0.5, uncertainty: 0.3, expectedValue: 0.2 } as const;

export const FEATURE_SCALES_V3 = { withinSpread: 3, betweenSpread: 1.2 } as const;

export const INITIAL_V3 = {
  level3MinComplexity: 0.28,
  level3MinUncertainty: 0.2,
  level3MinScore: 0.4,
  level2MinUncertainty: 0.3,
  level2MinComplexity: 0.28,
} as const;

export const ADJUST_V3 = {
  contractUncertaintyBelow: 0.2,
  contractComplexityBelow: 0.15,
} as const;

export const INPUT_RULE_V3 =
  "Features are numeric properties of the sensor geometry. Names are not a lookup table. Views are grouped into tetrahedra. withinSpread is the mean root-mean-square distance of views from their group centroid. betweenSpread is the root-mean-square distance of the group centroids, and it is 0 when the task has one group. complexity = min(1, betweenSpread / 1.2). uncertainty = min(1, withinSpread / 3). expectedValue = min(1, viewCount / 16). availableResources is 1 in this benchmark. The score is 0.50 * complexity + 0.30 * uncertainty + 0.20 * expectedValue. Initial depth is 3 when complexity is at least 0.28, uncertainty is at least 0.20, and the score is at least 0.40. Otherwise it is 2 when uncertainty is at least 0.30 or complexity is at least 0.28. Otherwise it is 1. The resource cap still applies: below 1/3 the cap is 1, below 2/3 the cap is 2. These inputs are not a beneficial-depth label.";

export const ADJUST_RULE_V3 =
  "The intermediate pass runs at the initial depth and is scored with the same evidence gate as the final pass. An unverified probe is rejected and is not a successful result. If the probe was not rejected, or the evidence does not verify, or the gate reports an error, depth expands by one when the resource cap allows. If the evidence verifies, the probe was rejected, the gate is clean, uncertainty is below 0.20, complexity is below 0.15, and depth is above 1, depth contracts to 1. A verified single-sensor geometry does not keep a cluster. If the evidence verifies, complexity is below 0.15, and depth is 3, depth contracts to 2. One tetrahedron does not need the outer cluster. Otherwise depth holds. A split local vote that still verifies is the coupling the current depth was selected to absorb, so it is not by itself a reason to expand. When depth changes, the task is evaluated again at the destination. The source machine's weights are not copied.";

export const SUCCESS_CONDITION_V3 =
  "On the frozen multi-regime suite, Adaptive v3 produces a verified useful outcome on every task, matching or beating every fixed depth, and rejects every unverified probe. Its verified useful outcomes per sequential operation are strictly higher than Fixed Level 1, Fixed Level 2, and Fixed Level 3, and its sequential operations per verified useful outcome are strictly lower than each of those three. Fixed Level 3 uses the Level 3.1 reduced-overhead coordination. The ratio uses counted software operations. Hardware-simulation microseconds are not in the ratio. The beneficial depth stored beside each task is for post-hoc alignment only.";

export type ViewPoint = { readonly x: number; readonly y: number };

export type V3Verification = {
  readonly verified: boolean;
  readonly probeRejected: boolean;
  readonly disagreement: boolean;
  readonly gateErrors: number;
};

export type V3Decision = {
  readonly initialL: AdaptiveDepth;
  readonly adjustedL: AdaptiveDepth;
  readonly finalL: AdaptiveDepth;
  readonly action: AdaptiveAction;
  readonly reason: string;
  readonly score: number;
  readonly resourceCap: AdaptiveDepth;
  readonly inputs: ProblemDescription;
};

export function preregistrationPolicy(): {
  readonly input_rule: string;
  readonly adjust_rule: string;
  readonly success_condition: string;
  readonly score_weights: typeof SCORE_WEIGHTS_V3;
  readonly feature_scales: typeof FEATURE_SCALES_V3;
  readonly initial: typeof INITIAL_V3;
  readonly adjust: typeof ADJUST_V3;
} {
  return {
    input_rule: INPUT_RULE_V3,
    adjust_rule: ADJUST_RULE_V3,
    success_condition: SUCCESS_CONDITION_V3,
    score_weights: SCORE_WEIGHTS_V3,
    feature_scales: FEATURE_SCALES_V3,
    initial: INITIAL_V3,
    adjust: ADJUST_V3,
  };
}

function saturate01(value: number, label: string): number {
  if (!Number.isFinite(value)) throw new Error(`${label} must be finite`);
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function centroid(points: readonly ViewPoint[]): ViewPoint {
  let x = 0;
  let y = 0;
  for (const point of points) {
    x += point.x;
    y += point.y;
  }
  return { x: x / points.length, y: y / points.length };
}

function rms(points: readonly ViewPoint[], center: ViewPoint): number {
  let sum = 0;
  for (const point of points) {
    const dx = point.x - center.x;
    const dy = point.y - center.y;
    sum += dx * dx + dy * dy;
  }
  return Math.sqrt(sum / points.length);
}

export function observeGroups(groups: readonly (readonly ViewPoint[])[], availableResources = 1, ops?: OpCounter): ProblemDescription {
  if (groups.length === 0 || groups.some((group) => group.length === 0)) throw new Error("a task needs at least one view");
  ops?.add(groups.reduce((sum, group) => sum + group.length, 0));
  const resources = availableResources;
  if (!Number.isFinite(resources) || resources < 0 || resources > 1) throw new Error("availableResources must be inside [0, 1]");
  const centers = groups.map((group) => centroid(group));
  let within = 0;
  for (const group of groups) within += rms(group, centroid(group));
  within /= groups.length;
  const between = groups.length === 1 ? 0 : rms(centers, centroid(centers));
  const viewCount = groups.reduce((sum, group) => sum + group.length, 0);
  const complexity = saturate01(between / FEATURE_SCALES_V3.betweenSpread, "complexity");
  const uncertainty = saturate01(within / FEATURE_SCALES_V3.withinSpread, "uncertainty");
  const expectedValue = saturate01(viewCount / 16, "expectedValue");
  return { complexity, uncertainty, expectedValue, availableResources: resources };
}

export function depthScoreV3(problem: ProblemDescription): number {
  return SCORE_WEIGHTS_V3.complexity * saturate01(problem.complexity, "complexity")
    + SCORE_WEIGHTS_V3.uncertainty * saturate01(problem.uncertainty, "uncertainty")
    + SCORE_WEIGHTS_V3.expectedValue * saturate01(problem.expectedValue, "expectedValue");
}

export function selectInitialDepthV3(problem: ProblemDescription): AdaptiveDepth {
  const cap = resourceCap(problem.availableResources);
  const complexity = saturate01(problem.complexity, "complexity");
  const uncertainty = saturate01(problem.uncertainty, "uncertainty");
  const score = depthScoreV3(problem);
  const raw: AdaptiveDepth = complexity >= INITIAL_V3.level3MinComplexity
    && uncertainty >= INITIAL_V3.level3MinUncertainty
    && score >= INITIAL_V3.level3MinScore
    ? 3
    : uncertainty >= INITIAL_V3.level2MinUncertainty || complexity >= INITIAL_V3.level2MinComplexity
      ? 2
      : 1;
  return (raw > cap ? cap : raw) as AdaptiveDepth;
}

function stepDown(depth: AdaptiveDepth): AdaptiveDepth {
  return depth === 1 ? 1 : ((depth - 1) as AdaptiveDepth);
}

function stepUp(depth: AdaptiveDepth, cap: AdaptiveDepth): AdaptiveDepth {
  const next = depth === 3 ? 3 : ((depth + 1) as AdaptiveDepth);
  return next > cap ? cap : next;
}

export function adjustDepthV3(initialL: AdaptiveDepth, problem: ProblemDescription, verification: V3Verification): V3Decision {
  const cap = resourceCap(problem.availableResources);
  const inputs = {
    complexity: saturate01(problem.complexity, "complexity"),
    uncertainty: saturate01(problem.uncertainty, "uncertainty"),
    expectedValue: saturate01(problem.expectedValue, "expectedValue"),
    availableResources: saturate01(problem.availableResources, "availableResources"),
  };
  const score = depthScoreV3(inputs);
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
  } else if (clean && inputs.uncertainty < ADJUST_V3.contractUncertaintyBelow && inputs.complexity < ADJUST_V3.contractComplexityBelow && initialL > 1) {
    action = "contract";
    adjustedL = 1;
    reason = "Verification passed and both complexity and uncertainty are low, so the extra cluster is not needed and depth contracts to the single cell. The unverified probe was rejected.";
  } else if (clean && inputs.complexity < ADJUST_V3.contractComplexityBelow && initialL === 3) {
    action = "contract";
    adjustedL = stepDown(initialL);
    reason = "Verification passed and the group centroids do not disagree, so the outer cluster is not needed and depth contracts by one. The unverified probe was rejected.";
  } else if (clean && verification.disagreement) {
    reason = "Verification passed with a split local vote. That split is the coupling this depth was selected to absorb, so the depth holds. The unverified probe was rejected.";
  } else {
    reason = "Verification passed and the depth already matches the sensor geometry, so the depth holds. The unverified probe was rejected.";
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
  };
}

export const RULE_DEMONSTRATIONS_V3 = [
  {
    name: "low-score-clean-hold",
    problem: { complexity: 0, uncertainty: 0, expectedValue: 0.0625, availableResources: 1 },
    verification: { verified: true, probeRejected: true, disagreement: false, gateErrors: 0 },
  },
  {
    name: "coupled-split-hold",
    problem: { complexity: 0, uncertainty: 0.55, expectedValue: 0.25, availableResources: 1 },
    verification: { verified: true, probeRejected: true, disagreement: true, gateErrors: 0 },
  },
  {
    name: "hierarchical-clean-hold",
    problem: { complexity: 0.55, uncertainty: 0.5, expectedValue: 1, availableResources: 1 },
    verification: { verified: true, probeRejected: true, disagreement: true, gateErrors: 0 },
  },
  {
    name: "failed-verification-expand",
    problem: { complexity: 0, uncertainty: 0.1, expectedValue: 0.0625, availableResources: 1 },
    verification: { verified: false, probeRejected: true, disagreement: true, gateErrors: 0 },
  },
  {
    name: "over-depth-contract",
    problem: { complexity: 0.05, uncertainty: 0.05, expectedValue: 0.0625, availableResources: 1 },
    verification: { verified: true, probeRejected: true, disagreement: false, gateErrors: 0 },
  },
  {
    name: "unverified-probe-rejected",
    problem: { complexity: 0.2, uncertainty: 0.2, expectedValue: 0.25, availableResources: 1 },
    verification: { verified: false, probeRejected: false, disagreement: true, gateErrors: 1 },
  },
  {
    name: "resource-cap-blocks-expansion",
    problem: { complexity: 0.8, uncertainty: 0.8, expectedValue: 1, availableResources: 0.2 },
    verification: { verified: false, probeRejected: true, disagreement: true, gateErrors: 1 },
  },
] as const;

export function demonstrateRuleV3(): readonly (V3Decision & { readonly name: string; readonly started: AdaptiveDepth })[] {
  return RULE_DEMONSTRATIONS_V3.map((item) => {
    const started = item.name === "over-depth-contract" ? 2 : selectInitialDepthV3(item.problem);
    return { name: item.name, started, ...adjustDepthV3(started, item.problem, item.verification) };
  });
}

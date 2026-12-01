/**
 * Adaptive depth for the experimental tetrahedral software simulation.
 * The tetrahedron is the elementary block. Recursion sets the scale.
 * Coordination is the collective work. Verification decides what is accepted.
 * Depth is chosen. It is not a fixed hierarchy on every task.
 * Read-only with respect to the Level 4 plant.
 */
import type { TaskInput } from "./cell";

export const ADAPTIVE_DEPTHS = [1, 2, 3] as const;
export type AdaptiveDepth = (typeof ADAPTIVE_DEPTHS)[number];
export type AdaptiveAction = "hold" | "expand" | "contract";

export type ProblemDescription = {
  readonly complexity: number;
  readonly uncertainty: number;
  readonly expectedValue: number;
  readonly availableResources: number;
};

export type IntermediateVerification = {
  readonly verified: boolean;
  readonly probeRejected: boolean;
  readonly disagreement: boolean;
  readonly gateErrors: number;
};

export type DepthDecision = {
  readonly initialL: AdaptiveDepth;
  readonly adjustedL: AdaptiveDepth;
  readonly finalL: AdaptiveDepth;
  readonly action: AdaptiveAction;
  readonly reason: string;
  readonly score: number;
  readonly resourceCap: AdaptiveDepth;
  readonly inputs: ProblemDescription;
};

/** Declared workload priors. They are not fit to selector agreement. */
export const WORKLOAD_COMPLEXITY = {
  sparse: 0.25,
  modest: 0.45,
  burst: 0.7,
  sustained: 0.9,
} as const;

export const WORKLOAD_UNCERTAINTY = {
  sparse: 0.2,
  modest: 0.45,
  burst: 0.65,
  sustained: 0.8,
} as const;

export const SCORE_WEIGHTS = { complexity: 0.45, uncertainty: 0.35, expectedValue: 0.2 } as const;
export const INITIAL_THRESHOLDS = { level1Below: 0.4, level2Below: 0.7 } as const;
export const CONTRACT_UNCERTAINTY_BELOW = 0.5;
export const EXPAND_UNCERTAINTY_AT_LEAST = 0.5;
export const BENCHMARK_RESOURCES = 1;

export const INPUT_RULE =
  "complexity = 0.75 * workloadComplexity + 0.25 * (addr_w / 12). workloadComplexity is sparse 0.25, modest 0.45, burst 0.70, sustained 0.90. uncertainty is the workload prior: sparse 0.20, modest 0.45, burst 0.65, sustained 0.80. expectedValue = min(1, (frames / 8) * min(1, fraction / 0.25)). availableResources is 1 in this benchmark. The score is 0.45 * complexity + 0.35 * uncertainty + 0.20 * expectedValue. Initial depth is 1 when the score is below 0.40, 2 when it is below 0.70, and 3 otherwise, then clamped by the resource cap. A resource value below 1/3 caps depth at 1. A value below 2/3 caps depth at 2. These inputs are not the frozen selector, the measured-best strategy, or a cycle count.";

export const ADJUST_RULE =
  "After the intermediate pass, an unverified probe is rejected and is never a successful result. If the probe is not rejected, or the evidence is unverified, or the gate reports an error, depth expands by one when the resource cap allows. If the evidence is verified and the probe is rejected and the gate is clean, a disagreement expands depth by one only when the prior uncertainty is at least 0.5. When the evidence is verified, the probe is rejected, the gate is clean, and the prior uncertainty is below 0.5, depth contracts by one when it is above 1. Otherwise depth holds. Disagreement means the intermediate commit does not match the frozen selector. That comparison is in-sample. It is not a second held-out trial.";

type WorkloadName = keyof typeof WORKLOAD_COMPLEXITY;

function isWorkload(value: string): value is WorkloadName {
  return value === "sparse" || value === "modest" || value === "burst" || value === "sustained";
}

function clamp01(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error(`${label} must be inside [0, 1]`);
  return value;
}

export function resourceCap(availableResources: number): AdaptiveDepth {
  const resources = clamp01(availableResources, "availableResources");
  if (resources >= 2 / 3) return 3;
  if (resources >= 1 / 3) return 2;
  return 1;
}

export function depthScore(problem: ProblemDescription): number {
  const complexity = clamp01(problem.complexity, "complexity");
  const uncertainty = clamp01(problem.uncertainty, "uncertainty");
  const expectedValue = clamp01(problem.expectedValue, "expectedValue");
  return SCORE_WEIGHTS.complexity * complexity
    + SCORE_WEIGHTS.uncertainty * uncertainty
    + SCORE_WEIGHTS.expectedValue * expectedValue;
}

export function selectInitialDepth(problem: ProblemDescription): AdaptiveDepth {
  const cap = resourceCap(problem.availableResources);
  const score = depthScore(problem);
  const raw: AdaptiveDepth = score < INITIAL_THRESHOLDS.level1Below
    ? 1
    : score < INITIAL_THRESHOLDS.level2Below
      ? 2
      : 3;
  return (raw > cap ? cap : raw) as AdaptiveDepth;
}

function stepDepth(depth: AdaptiveDepth, direction: -1 | 1, cap: AdaptiveDepth): AdaptiveDepth {
  const next = depth + direction;
  if (next < 1) return 1;
  if (next > cap) return cap;
  return next as AdaptiveDepth;
}

export function adjustDepth(
  initialL: AdaptiveDepth,
  problem: ProblemDescription,
  verification: IntermediateVerification,
): DepthDecision {
  const cap = resourceCap(problem.availableResources);
  const score = depthScore(problem);
  const inputs = {
    complexity: clamp01(problem.complexity, "complexity"),
    uncertainty: clamp01(problem.uncertainty, "uncertainty"),
    expectedValue: clamp01(problem.expectedValue, "expectedValue"),
    availableResources: clamp01(problem.availableResources, "availableResources"),
  };
  const clean = verification.verified === true && verification.probeRejected === true && verification.gateErrors === 0;
  let action: AdaptiveAction = "hold";
  let adjustedL = initialL;
  let reason: string;
  if (!verification.probeRejected || !verification.verified || verification.gateErrors > 0) {
    if (initialL < cap) {
      action = "expand";
      adjustedL = stepDepth(initialL, 1, cap);
      reason = verification.probeRejected
        ? "Intermediate verification failed, so depth expands by one. An unverified result is not accepted."
        : "The unverified probe was rejected. Depth expands by one so the task can be checked again. The rejected probe is not a successful result.";
    } else {
      reason = verification.probeRejected
        ? "Intermediate verification failed, and available resources already cap the depth, so the depth holds. The failed check is not accepted."
        : "The unverified probe was rejected. Available resources already cap the depth, so the depth holds. The rejected probe is not a successful result.";
    }
  } else if (verification.disagreement && inputs.uncertainty >= EXPAND_UNCERTAINTY_AT_LEAST) {
    if (initialL < cap) {
      action = "expand";
      adjustedL = stepDepth(initialL, 1, cap);
      reason = "The intermediate commit disagreed with the frozen selector and the prior uncertainty is at least 0.5, so depth expands by one. The disagreement is in-sample.";
    } else {
      reason = "The intermediate commit disagreed with the frozen selector and the prior uncertainty is high, but available resources already cap the depth, so the depth holds.";
    }
  } else if (clean && inputs.uncertainty < CONTRACT_UNCERTAINTY_BELOW && initialL > 1) {
    action = "contract";
    adjustedL = stepDepth(initialL, -1, cap);
    reason = "Verification passed cleanly and the prior uncertainty is below 0.5, so depth contracts by one. The unverified probe was rejected.";
  } else if (clean && inputs.uncertainty < CONTRACT_UNCERTAINTY_BELOW) {
    reason = "Verification passed cleanly at depth 1 and the prior uncertainty is below 0.5, so the depth holds. The unverified probe was rejected.";
  } else {
    reason = "Verification passed cleanly and the depth already matches the score, so the depth holds. The unverified probe was rejected.";
  }
  if (!clean && action === "hold" && initialL < cap) {
    throw new Error("a failed verification must expand when the resource cap allows it");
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

export function problemFromTask(task: TaskInput, availableResources = BENCHMARK_RESOURCES): ProblemDescription {
  if (!isWorkload(task.workload)) throw new Error(`workload ${task.workload} has no declared prior`);
  if (task.seed === 9 || task.seed === 13) throw new Error("seeds 9 and 13 are not read");
  const complexity = WORKLOAD_COMPLEXITY[task.workload] * 0.75 + (task.addr_w / 12) * 0.25;
  const uncertainty = WORKLOAD_UNCERTAINTY[task.workload];
  const expectedValue = Math.min(1, (task.frames / 8) * Math.min(1, task.fraction / 0.25));
  return { complexity, uncertainty, expectedValue, availableResources };
}

export const RULE_DEMONSTRATIONS = [
  {
    name: "low-score-clean-hold",
    problem: { complexity: 0.2, uncertainty: 0.2, expectedValue: 0.05, availableResources: 1 },
    verification: { verified: true, probeRejected: true, disagreement: false, gateErrors: 0 },
  },
  {
    name: "mid-score-clean-contract",
    problem: { complexity: 0.55, uncertainty: 0.4, expectedValue: 0.2, availableResources: 1 },
    verification: { verified: true, probeRejected: true, disagreement: true, gateErrors: 0 },
  },
  {
    name: "mid-score-disagree-expand",
    problem: { complexity: 0.7, uncertainty: 0.65, expectedValue: 0.25, availableResources: 1 },
    verification: { verified: true, probeRejected: true, disagreement: true, gateErrors: 0 },
  },
  {
    name: "unverified-probe-rejected",
    problem: { complexity: 0.3, uncertainty: 0.2, expectedValue: 0.1, availableResources: 1 },
    verification: { verified: false, probeRejected: false, disagreement: true, gateErrors: 1 },
  },
  {
    name: "resource-cap-blocks-expansion",
    problem: { complexity: 0.9, uncertainty: 0.9, expectedValue: 1, availableResources: 0.2 },
    verification: { verified: false, probeRejected: false, disagreement: true, gateErrors: 1 },
  },
] as const;

export function demonstrateRule(): readonly (DepthDecision & { readonly name: string })[] {
  return RULE_DEMONSTRATIONS.map((item) => ({
    name: item.name,
    ...adjustDepth(selectInitialDepth(item.problem), item.problem, item.verification),
  }));
}

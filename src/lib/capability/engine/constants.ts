/**
 * Shared labels for the read-only improvement engine.
 * This module does not write into Level 4.
 */

export const RESEARCH_STATUS = "minimal read-only research implementation" as const;
export const RESEARCH_BADGE = "MINIMAL READ-ONLY RESEARCH IMPLEMENTATION" as const;

export const SILICON_LABEL = "Icarus simulation, not a physical board.";
export const ROBOTICS_LABEL = "Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.";

export const FORBIDDEN_NEW_SEEDS = [9, 13] as const;

export const V2_FIXTURE_PATH = "fixtures/capability/transfer-silicon-to-robotics-v2.json";
export const PLAN_PATH = "fixtures/capability/improvement-engine-plan-example.json";
export const SNAPSHOT_PATH = "fixtures/capability/experience-graph-snapshot.json";

export const MISSING_LOG_ID = "commit-feature-selected-robotics-log";

export const SCORE_FORMULA =
  "score = information_gain - 0.35 * execution_cost - 0.35 * risk - 0.30 * uncertainty";

export const SCORE_WEIGHTS = {
  information_gain: 1,
  execution_cost: 0.35,
  risk: 0.35,
  uncertainty: 0.3,
} as const;

export function heuristicScore(input: {
  information_gain: number;
  execution_cost: number;
  risk: number;
  uncertainty: number;
}): number {
  const score =
    SCORE_WEIGHTS.information_gain * input.information_gain -
    SCORE_WEIGHTS.execution_cost * input.execution_cost -
    SCORE_WEIGHTS.risk * input.risk -
    SCORE_WEIGHTS.uncertainty * input.uncertainty;
  return Number(score.toFixed(6));
}

/**
 * Retention rule carried from the computational domain onto a robotics trajectory.
 * No node imports, so a client component can render the label and the gate notes.
 *
 * The source rule is hybrid_success.wall_PASS in fixtures/scp/v0130-prereg.json.
 * The Self-improvement evaluator retains a candidate only when correctness holds
 * and the end-to-end metric beats the declared baselines. The decisions-per-LUT
 * figure is recorded with retention_check false, so a worse proxy does not reject
 * a candidate that passes those two tests, and a better proxy does not retain one
 * that fails them.
 */
import { ISAACLAB_FIXTURE_LABEL } from "./labels";

export { ISAACLAB_FIXTURE_LABEL };

export const TRANSFER_LABEL = "computational domain → physical domain";
export const TRANSFER_SOURCE_FILE = "fixtures/scp/v0130-prereg.json";
export const TRANSFER_SOURCE_RULE = "hybrid_success.wall_PASS";
export const TRANSFER_CORRECTNESS_RULE = "hybrid_success.bit_exact_PASS";
export const TRANSFER_PROXY_ANALOGUE = "decisions per second per LUT, retention_check false";

export type ArmRank = {
  intervention_count: number;
  mtbi_seconds: number | null;
};

/**
 * End-to-end comparison declared in the robotics prereg.
 * Zero interventions ranks strictly above any positive count.
 * A tie on zero interventions is not a strict improvement.
 * When both counts are positive, the larger MTBI in seconds wins.
 */
export function endToEndBeatsBaseline(candidate: ArmRank, baseline: ArmRank): boolean {
  if (candidate.intervention_count === 0 && baseline.intervention_count === 0) return false;
  if (candidate.intervention_count === 0 && baseline.intervention_count > 0) return true;
  if (candidate.intervention_count > 0 && baseline.intervention_count === 0) return false;
  if (candidate.mtbi_seconds === null || baseline.mtbi_seconds === null) return false;
  return candidate.mtbi_seconds > baseline.mtbi_seconds;
}

export type IsaacView = {
  label: typeof ISAACLAB_FIXTURE_LABEL;
  seed: number;
  disturbance_profile: string;
  verdict: "RETAINED" | "REJECTED";
  transfer_label: typeof TRANSFER_LABEL;
  transfer_source_file: typeof TRANSFER_SOURCE_FILE;
  transfer_source_rule: typeof TRANSFER_SOURCE_RULE;
  correctness_held: boolean;
  end_to_end_beats_baseline: boolean;
  proxy_worse: boolean;
  proxy_metric: string;
  lookback_phi: number | null;
  greedy_phi: number | null;
  delta_phi: number | null;
  failure_state_delta_phi: number | null;
  delta_note: string;
  lookback_mtbi_report: string;
  greedy_mtbi_report: string;
  lookback_interventions: number;
  greedy_interventions: number;
  lookback_steps: number;
  greedy_steps: number;
  lookback_mtbi_seconds: number | null;
  greedy_mtbi_seconds: number | null;
  lookback_cumulative_reward: number;
  greedy_cumulative_reward: number;
  lookback_final_distance_m: number;
  greedy_final_distance_m: number;
  lookback_correct: boolean;
  greedy_correct: boolean;
  evidence_sha256: string;
  root_sha256: string;
  prereg_sha256: string;
  schema_steps: number;
  verification: string;
  gate_status: "LOCKED";
  gate_met_count: number;
  gate_condition_count: number;
  canonical: {
    observation_sequence: string;
    policy_actions: string;
    intervention_events: string;
  };
  hashes: {
    observation_sequence: string;
    policy_actions: string;
    intervention_events: string;
    root: string;
  };
};

export type TransferInput = {
  correctness_held: boolean;
  candidate: ArmRank;
  baseline: ArmRank;
  candidate_cumulative_reward: number;
  baseline_cumulative_reward: number;
};

export type TransferVerdict = {
  label: typeof TRANSFER_LABEL;
  source_file: typeof TRANSFER_SOURCE_FILE;
  source_rule: typeof TRANSFER_SOURCE_RULE;
  correctness_rule: typeof TRANSFER_CORRECTNESS_RULE;
  proxy_analogue: typeof TRANSFER_PROXY_ANALOGUE;
  correctness_held: boolean;
  end_to_end_metric: "mtbi_seconds_with_zero_intervention_rank";
  end_to_end_beats_baseline: boolean;
  proxy_metric: "cumulative_reward_or_subgoal_progress";
  proxy_retention_check: false;
  proxy_worse: boolean;
  verdict: "RETAINED" | "REJECTED";
};

export function applyTransferRule(input: TransferInput): TransferVerdict {
  const beats = endToEndBeatsBaseline(input.candidate, input.baseline);
  const proxy_worse = input.candidate_cumulative_reward < input.baseline_cumulative_reward;
  const verdict = input.correctness_held && beats ? "RETAINED" : "REJECTED";
  return {
    label: TRANSFER_LABEL,
    source_file: TRANSFER_SOURCE_FILE,
    source_rule: TRANSFER_SOURCE_RULE,
    correctness_rule: TRANSFER_CORRECTNESS_RULE,
    proxy_analogue: TRANSFER_PROXY_ANALOGUE,
    correctness_held: input.correctness_held,
    end_to_end_metric: "mtbi_seconds_with_zero_intervention_rank",
    end_to_end_beats_baseline: beats,
    proxy_metric: "cumulative_reward_or_subgoal_progress",
    proxy_retention_check: false,
    proxy_worse,
    verdict,
  };
}

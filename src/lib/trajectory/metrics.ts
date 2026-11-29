/**
 * MTBI and retrospective ΔΦ on normalized trajectory steps.
 * Does not import the Level 4 plant. The look-back comparison that reuses
 * scoreSealedPaths lives in roe-adapter.ts.
 */
import type { NormalizedTrajectoryStep, TrajectoryPolicy } from "./schema";
import { canonicalJson } from "./canonical";
import { sha256Hex } from "./hash";
import { DELTA_PHI_SCHEMA, EVIDENCE_SCHEMA, MTBI_NO_INTERVENTION, MTBI_SCHEMA } from "./labels";

const r4 = (n: number) => Number(n.toFixed(4));

export type MtbiReport = {
  schema: typeof MTBI_SCHEMA;
  step_count: number;
  intervention_count: number;
  active_seconds: number | null;
  mtbi_steps: number | null;
  mtbi_seconds: number | null;
  report: string;
};

export type EvidencePack = {
  schema: typeof EVIDENCE_SCHEMA;
  observation_sequence: string;
  policy_actions: string;
  intervention_events: string;
  root_preimage: string;
  observation_sequence_sha256: string;
  policy_actions_sha256: string;
  intervention_events_sha256: string;
  root_sha256: string;
};

function instantSeconds(step: NormalizedTrajectoryStep): number | null {
  if (step.timestamp_seconds !== null) return step.timestamp_seconds;
  const ms = Date.parse(step.timestamp);
  return Number.isFinite(ms) ? ms / 1000 : null;
}

function episodeKey(step: NormalizedTrajectoryStep): string {
  return `${step.policy ?? "unlabeled"}:${step.episode_index ?? 0}`;
}

/** Sum of per-episode spans. Gaps between episodes are not active time. */
export function activeSeconds(steps: NormalizedTrajectoryStep[]): number | null {
  const groups = new Map<string, number[]>();
  for (const step of steps) {
    const instant = instantSeconds(step);
    if (instant === null) return null;
    const list = groups.get(episodeKey(step)) ?? [];
    list.push(instant);
    groups.set(episodeKey(step), list);
  }
  let total = 0;
  for (const instants of groups.values()) {
    total += Math.max(...instants) - Math.min(...instants);
  }
  return r4(total);
}

export function meanTimeBetweenInterventions(steps: NormalizedTrajectoryStep[]): MtbiReport {
  const intervention_count = steps.filter((step) => step.intervention_flag !== "none").length;
  const active_seconds = activeSeconds(steps);
  if (intervention_count === 0) {
    return {
      schema: MTBI_SCHEMA,
      step_count: steps.length,
      intervention_count: 0,
      active_seconds,
      mtbi_steps: null,
      mtbi_seconds: null,
      report: MTBI_NO_INTERVENTION,
    };
  }
  const mtbi_steps = r4(steps.length / intervention_count);
  const mtbi_seconds = active_seconds === null ? null : r4(active_seconds / intervention_count);
  const seconds = mtbi_seconds === null ? "" : ` (${mtbi_seconds} seconds between interventions)`;
  return {
    schema: MTBI_SCHEMA,
    step_count: steps.length,
    intervention_count,
    active_seconds,
    mtbi_steps,
    mtbi_seconds,
    report: `${mtbi_steps} steps between interventions${seconds}`,
  };
}

export function evidencePack(steps: NormalizedTrajectoryStep[]): EvidencePack {
  const observation_sequence = canonicalJson(steps.map((step) => ({
    contact_forces: step.contact_forces,
    end_effector_pose: step.end_effector_pose,
    episode_index: step.episode_index,
    frame_index: step.frame_index,
    joint_positions: step.joint_positions,
    timestamp: step.timestamp,
  })));
  const policy_actions = canonicalJson(steps.map((step) => ({
    action_vector: step.action_vector,
    episode_index: step.episode_index,
    frame_index: step.frame_index,
    policy: step.policy,
    timestamp: step.timestamp,
  })));
  const intervention_events = canonicalJson(steps
    .filter((step) => step.intervention_flag !== "none")
    .map((step) => ({
      episode_index: step.episode_index,
      frame_index: step.frame_index,
      intervention_flag: step.intervention_flag,
      timestamp: step.timestamp,
    })));
  const observation_sequence_sha256 = sha256Hex(observation_sequence);
  const policy_actions_sha256 = sha256Hex(policy_actions);
  const intervention_events_sha256 = sha256Hex(intervention_events);
  const root_preimage = canonicalJson({
    intervention_events: intervention_events_sha256,
    observation_sequence: observation_sequence_sha256,
    policy_actions: policy_actions_sha256,
  });
  return {
    schema: EVIDENCE_SCHEMA,
    observation_sequence,
    policy_actions,
    intervention_events,
    root_preimage,
    observation_sequence_sha256,
    policy_actions_sha256,
    intervention_events_sha256,
    root_sha256: sha256Hex(root_preimage),
  };
}

export type PolicyPath = {
  policy: TrajectoryPolicy;
  run_id: string;
  rewards: number[];
  flags: NormalizedTrajectoryStep["intervention_flag"][];
  phi: number;
};

export function policyPaths(steps: NormalizedTrajectoryStep[]): PolicyPath[] {
  const groups = new Map<string, NormalizedTrajectoryStep[]>();
  for (const step of steps) {
    if (step.policy !== "look-back" && step.policy !== "greedy") continue;
    const key = episodeKey(step);
    const list = groups.get(key) ?? [];
    list.push(step);
    groups.set(key, list);
  }
  const paths: PolicyPath[] = [];
  for (const [key, list] of groups) {
    const ordered = [...list].sort((a, b) => (a.frame_index ?? 0) - (b.frame_index ?? 0) || a.timestamp.localeCompare(b.timestamp));
    const rewards = ordered.map((step) => step.reward_or_subgoal_progress);
    const start = rewards[0] ?? 0;
    const final = rewards[rewards.length - 1] ?? start;
    const policy = ordered[0]!.policy as TrajectoryPolicy;
    paths.push({
      policy,
      run_id: `${policy}-ep${ordered[0]!.episode_index ?? 0}`,
      rewards,
      flags: ordered.map((step) => step.intervention_flag),
      phi: r4(final - start),
    });
  }
  paths.sort((a, b) => a.run_id.localeCompare(b.run_id));
  return paths;
}

/** Error reduction after the first failure: final progress minus progress just before that failure. */
export function failureStateReduction(rewards: number[], flags: NormalizedTrajectoryStep["intervention_flag"][]): number | null {
  let first = -1;
  for (let i = 0; i < rewards.length; i++) {
    const dropped = i > 0 && rewards[i]! < rewards[i - 1]!;
    if (dropped || flags[i] !== "none") {
      first = i;
      break;
    }
  }
  if (first < 0 || rewards.length === 0) return null;
  const before = first === 0 ? rewards[0]! : rewards[first - 1]!;
  return r4(rewards[rewards.length - 1]! - before);
}

export type DeltaPhiReport = {
  schema: typeof DELTA_PHI_SCHEMA;
  paired: boolean;
  lookback_phi: number | null;
  greedy_phi: number | null;
  delta_phi: number | null;
  failure_state_delta_phi: number | null;
  lookback_run_id: string | null;
  greedy_run_id: string | null;
  note: string;
};

export function deltaPhiReport(steps: NormalizedTrajectoryStep[]): DeltaPhiReport {
  const paths = policyPaths(steps);
  const lookbacks = paths.filter((path) => path.policy === "look-back");
  const greedies = paths.filter((path) => path.policy === "greedy");
  if (!lookbacks.length || !greedies.length) {
    return {
      schema: DELTA_PHI_SCHEMA,
      paired: false,
      lookback_phi: lookbacks[0]?.phi ?? null,
      greedy_phi: greedies[0]?.phi ?? null,
      delta_phi: null,
      failure_state_delta_phi: null,
      lookback_run_id: lookbacks[0]?.run_id ?? null,
      greedy_run_id: greedies[0]?.run_id ?? null,
      note: "Paired look-back and greedy policies are not both present. No ΔΦ number is reported.",
    };
  }
  const lookback = [...lookbacks].sort((a, b) => b.phi - a.phi || a.run_id.localeCompare(b.run_id))[0]!;
  const greedy = [...greedies].sort((a, b) => b.phi - a.phi || a.run_id.localeCompare(b.run_id))[0]!;
  const lbFailure = failureStateReduction(lookback.rewards, lookback.flags);
  const grFailure = failureStateReduction(greedy.rewards, greedy.flags);
  return {
    schema: DELTA_PHI_SCHEMA,
    paired: true,
    lookback_phi: lookback.phi,
    greedy_phi: greedy.phi,
    delta_phi: r4(lookback.phi - greedy.phi),
    failure_state_delta_phi: lbFailure === null || grFailure === null ? null : r4(lbFailure - grFailure),
    lookback_run_id: lookback.run_id,
    greedy_run_id: greedy.run_id,
    note: "Φ is final progress minus starting progress on each path. ΔΦ is look-back minus greedy. Failure-state ΔΦ uses progress recovered after the first failure on each path. Error for the Level 4 look-back adapter is the negation of progress, so a drop in error is an increase in progress.",
  };
}

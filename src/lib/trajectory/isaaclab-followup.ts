/**
 * Pre-registered follow-up to the depth-8 seed-21 rejection.
 *
 * The decision function is fixed with the prereg. It does not read a verdict
 * out of the prereg file. Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
 */
import { ISAACLAB_FIXTURE_LABEL } from "./labels";
import {
  parseIsaacPrereg,
  type IsaacPrereg,
} from "./isaaclab";
import {
  TRANSFER_CORRECTNESS_RULE,
  TRANSFER_LABEL,
  TRANSFER_PROXY_ANALOGUE,
  TRANSFER_SOURCE_FILE,
  TRANSFER_SOURCE_RULE,
} from "./isaaclab-rule";

export const FOLLOWUP_PREREG_SCHEMA = "aethel.trajectory.isaaclab-followup-prereg.v1" as const;
export const FOLLOWUP_CANDIDATE = "mean-lookback-depth-4" as const;
export const FOLLOWUP_REPLICATION_SEED = 21;
export const FOLLOWUP_CONFIRMATION_SEEDS = [34] as const;
export const FOLLOWUP_PRIOR_PREREG = "fixtures/trajectory/isaaclab-prereg.json";

const FORBIDDEN_KEYS = new Set([
  "verdict",
  "mtbi",
  "delta_phi",
  "intervention_count",
  "results",
  "phi",
  "final_distance_m",
  "cumulative_reward",
  "evidence_sha256",
]);

export type FollowupSeedDecision = {
  passes: boolean;
  positive_terminal_progress: boolean;
  correctness_held: boolean;
  interventions_not_worse: boolean;
  mtbi_ok: boolean;
  end_to_end_beats_baseline: boolean;
  reasons: string[];
};

export type FollowupSeedInput = {
  delta_phi: number | null;
  look_correct: boolean;
  look_interventions: number;
  greedy_interventions: number;
  look_mtbi_seconds: number | null;
  greedy_mtbi_seconds: number | null;
};

/**
 * Locked with the follow-up prereg, before the confirmation seed is rolled out.
 * A zero-zero intervention tie is not an end-to-end win by itself and is not a loss.
 * Terminal progress has to carry that tie, and correctness is still required.
 */
export function decideFollowupSeed(input: FollowupSeedInput): FollowupSeedDecision {
  const reasons: string[] = [];
  const positive = input.delta_phi !== null && input.delta_phi > 0;
  if (!positive) reasons.push("ΔΦ is not positive");
  if (!input.look_correct) reasons.push("look-back correctness is not held");
  const interventions_not_worse = input.look_interventions <= input.greedy_interventions;
  if (!interventions_not_worse) reasons.push("look-back has more interventions than greedy");
  let mtbi_ok = true;
  if (input.look_interventions > 0 && input.greedy_interventions > 0) {
    mtbi_ok = input.look_mtbi_seconds !== null
      && input.greedy_mtbi_seconds !== null
      && input.look_mtbi_seconds > input.greedy_mtbi_seconds;
    if (!mtbi_ok) reasons.push("both arms intervene and look-back MTBI is not strictly greater");
  }
  const strictInterventionWin = input.look_interventions === 0 && input.greedy_interventions > 0;
  const bothPositive = input.look_interventions > 0 && input.greedy_interventions > 0 && mtbi_ok;
  const zeroTieCarriedByProgress = input.look_interventions === 0 && input.greedy_interventions === 0 && positive;
  const end_to_end_beats_baseline = interventions_not_worse && (strictInterventionWin || bothPositive || zeroTieCarriedByProgress);
  if (!end_to_end_beats_baseline) reasons.push("end-to-end metric does not beat the greedy baseline");
  const passes = positive && input.look_correct && interventions_not_worse && mtbi_ok && end_to_end_beats_baseline;
  return {
    passes,
    positive_terminal_progress: positive,
    correctness_held: input.look_correct,
    interventions_not_worse,
    mtbi_ok,
    end_to_end_beats_baseline,
    reasons,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function rejectForbidden(value: unknown, path: string): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => rejectForbidden(item, `${path}[${index}]`));
    return;
  }
  if (!isRecord(value)) return;
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key)) throw new Error(`follow-up prereg must not contain ${path}.${key}`);
    rejectForbidden(value[key], `${path}.${key}`);
  }
}

export type ParsedFollowupPrereg = {
  candidate_name: typeof FOLLOWUP_CANDIDATE;
  lookback_window: number;
  compensation: "mean";
  replication: IsaacPrereg;
  confirmation: IsaacPrereg[];
  prior_prereg: typeof FOLLOWUP_PRIOR_PREREG;
};

export function parseIsaacFollowupPrereg(value: unknown, original: IsaacPrereg): ParsedFollowupPrereg {
  if (!isRecord(value)) throw new Error("follow-up prereg must be an object");
  rejectForbidden(value, "prereg");
  if (value.schema !== FOLLOWUP_PREREG_SCHEMA) throw new Error("unexpected follow-up prereg schema");
  if (value.locked_before_results !== true) throw new Error("follow-up prereg must be locked before results");
  if (value.label !== ISAACLAB_FIXTURE_LABEL) throw new Error("follow-up prereg label is not the fixture limitation");
  if (value.results_forbidden_in_this_file !== true) throw new Error("follow-up prereg must forbid results");
  if (value.prior_prereg !== FOLLOWUP_PRIOR_PREREG) throw new Error("follow-up prereg must cite the depth-8 prereg");
  if (value.proxy_retention_check !== false) throw new Error("proxy_retention_check must be false");
  const candidate = value.candidate;
  if (!isRecord(candidate) || candidate.name !== FOLLOWUP_CANDIDATE || candidate.compensation !== "mean" || candidate.outside_level4 !== true) {
    throw new Error("candidate must be the mean look-back depth-4 policy outside Level 4");
  }
  if (candidate.lookback_window !== 4) throw new Error("candidate look-back depth must be 4");
  const seeds = value.seeds;
  if (!isRecord(seeds) || seeds.replication !== FOLLOWUP_REPLICATION_SEED || seeds.diagnosis_seed !== FOLLOWUP_REPLICATION_SEED) {
    throw new Error("replication seed must be 21");
  }
  const confirmation = seeds.confirmation;
  if (!Array.isArray(confirmation) || confirmation.length !== 1 || confirmation[0] !== FOLLOWUP_CONFIRMATION_SEEDS[0]) {
    throw new Error("confirmation seeds must be [34]");
  }
  const held = seeds.held_out_not_used;
  if (!Array.isArray(held) || held.length !== 2 || held[0] !== 9 || held[1] !== 13) {
    throw new Error("held-out seeds must stay 9 and 13");
  }
  if (value.disturbance_profile_family !== "lateral-impulse-then-chirp") {
    throw new Error("disturbance family must stay lateral-impulse-then-chirp");
  }
  const transfer = value.transfer;
  if (!isRecord(transfer)
    || transfer.label !== TRANSFER_LABEL
    || transfer.source_file !== TRANSFER_SOURCE_FILE
    || transfer.source_rule !== TRANSFER_SOURCE_RULE
    || transfer.correctness_rule !== TRANSFER_CORRECTNESS_RULE
    || transfer.proxy_analogue !== TRANSFER_PROXY_ANALOGUE) {
    throw new Error("transfer citation does not match the retained rule");
  }
  const profiles = value.profiles;
  if (!isRecord(profiles)) throw new Error("profiles must name each seed");
  const replication = projectSeed(value, original, FOLLOWUP_REPLICATION_SEED);
  const confirmationPreregs = FOLLOWUP_CONFIRMATION_SEEDS.map((seed) => projectSeed(value, original, seed));
  samePlant(replication, original);
  for (const prereg of confirmationPreregs) samePlant(prereg, original);
  if (replication.lookback_window !== 4 || confirmationPreregs.some((prereg) => prereg.lookback_window !== 4)) {
    throw new Error("projected look-back depth is not 4");
  }
  if (replication.disturbance_profile !== "seed-21.lateral-impulse-then-chirp") {
    throw new Error("seed 21 must keep the lateral-impulse-then-chirp profile name");
  }
  return {
    candidate_name: FOLLOWUP_CANDIDATE,
    lookback_window: 4,
    compensation: "mean",
    replication,
    confirmation: confirmationPreregs,
    prior_prereg: FOLLOWUP_PRIOR_PREREG,
  };
}

function projectSeed(value: Record<string, unknown>, original: IsaacPrereg, seed: number): IsaacPrereg {
  const profiles = value.profiles;
  if (!isRecord(profiles)) throw new Error("profiles must name each seed");
  const profile = profiles[String(seed)];
  if (profile !== `seed-${seed}.lateral-impulse-then-chirp`) {
    throw new Error(`profile for seed ${seed} must be the same impulse-then-chirp schedule`);
  }
  const projected: Record<string, unknown> = { ...value };
  for (const key of ["schema", "candidate", "seeds", "prior_prereg", "disturbance_profile_family", "profiles", "success", "results_forbidden_in_this_file", "plant_note"]) {
    delete projected[key];
  }
  projected.schema = "aethel.trajectory.isaaclab-prereg.v1";
  projected.seed = seed;
  projected.lookback_window = 4;
  projected.disturbance_profile = profile;
  projected.held_out_seeds_not_used = [9, 13];
  projected.label = ISAACLAB_FIXTURE_LABEL;
  projected.locked_before_results = true;
  projected.proxy_retention_check = false;
  projected.transfer = {
    label: TRANSFER_LABEL,
    source_file: TRANSFER_SOURCE_FILE,
    source_rule: TRANSFER_SOURCE_RULE,
    correctness_rule: TRANSFER_CORRECTNESS_RULE,
    proxy_analogue: TRANSFER_PROXY_ANALOGUE,
  };
  const parsed = parseIsaacPrereg(projected);
  if (parsed.seed === 9 || parsed.seed === 13) throw new Error("held-out seed projected");
  if (parsed.seed !== seed) throw new Error("projected seed mismatch");
  if (original.seed !== 21) throw new Error("original prereg is not the seed-21 record");
  return parsed;
}

function samePlant(candidate: IsaacPrereg, original: IsaacPrereg): void {
  const keys: (keyof IsaacPrereg)[] = [
    "rng", "dt_s", "steps", "inertia_kg_m2", "viscous_damping", "kp", "kd", "tau_max_nm",
    "ik_lambda", "ik_task_gain", "ik_dq_max_rad", "noise_scale_quiet_nm", "noise_scale_chirp_nm",
    "contact_plane_below_start_m", "contact_stiffness_n_per_m", "contact_damping_n_s_per_m",
    "contact_force_limit_n", "takeover_margin_m", "correctness_max_distance_m", "proxy_retention_check",
  ];
  for (const key of keys) {
    if (candidate[key] !== original[key]) throw new Error(`plant field ${key} drifted from the depth-8 prereg`);
  }
  if (JSON.stringify(candidate.impulse) !== JSON.stringify(original.impulse)) throw new Error("impulse schedule drifted");
  if (JSON.stringify(candidate.chirp) !== JSON.stringify(original.chirp)) throw new Error("chirp schedule drifted");
  if (JSON.stringify(candidate.q0_rad) !== JSON.stringify(original.q0_rad)) throw new Error("q0 drifted");
  if (JSON.stringify(candidate.q_goal_rad) !== JSON.stringify(original.q_goal_rad)) throw new Error("q_goal drifted");
  if (JSON.stringify(candidate.q_min_rad) !== JSON.stringify(original.q_min_rad)) throw new Error("q_min drifted");
  if (JSON.stringify(candidate.q_max_rad) !== JSON.stringify(original.q_max_rad)) throw new Error("q_max drifted");
  if (JSON.stringify(candidate.dh) !== JSON.stringify(original.dh)) throw new Error("dh drifted");
  if (candidate.lookback_window === original.lookback_window) throw new Error("candidate depth must differ from the rejected depth");
}

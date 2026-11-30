/**
 * Pre-registered torque-aware damping controller.
 *
 * The decision function is fixed with the prereg. It does not read a verdict
 * out of the prereg file. The legacy PD stays the default simulator law.
 *
 * Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.
 */
import { evaluateAcquisitionGate, type AcquisitionGateSnapshot } from "./acquisition-gate";
import { ISAACLAB_FIXTURE_LABEL } from "./labels";
import {
  measureIsaacLerobot,
  parseIsaacPrereg,
  sha256Text,
  simulateIsaacFixture,
  stableJson,
  traceIsaacFixture,
  type ControllerLaw,
  type IsaacEvidence,
  type IsaacPrereg,
  type IsaacStepTrace,
} from "./isaaclab";
import {
  TRANSFER_CORRECTNESS_RULE,
  TRANSFER_LABEL,
  TRANSFER_PROXY_ANALOGUE,
  TRANSFER_SOURCE_FILE,
  TRANSFER_SOURCE_RULE,
} from "./isaaclab-rule";

export const CONTROLLER_PREREG_SCHEMA = "aethel.trajectory.isaaclab-controller-prereg.v1" as const;
export const CONTROLLER_CANDIDATE = "torque-aware-damping-critical" as const;
export const CONTROLLER_REPLICATION_SEED = 21;
export const CONTROLLER_CONFIRMATION_SEEDS = [55] as const;
export const CONTROLLER_PRIOR_PREREG = "fixtures/trajectory/isaaclab-prereg.json";
export const CONTROLLER_PRIOR_FOLLOWUP = "fixtures/trajectory/isaaclab-followup-prereg.json";
export const CONTROLLER_VELOCITY_REMAINDER = 0.2;
export const CONTROLLER_KP_APPLIED = 20;
export const CONTROLLER_KD_APPLIED = 1.5;
export const CONTROLLER_EVIDENCE_SCHEMA = "aethel.trajectory.isaaclab-controller-evidence.v1" as const;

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

const PROJECT_KEYS = [
  "schema",
  "candidate",
  "seeds",
  "prior_prereg",
  "prior_followup",
  "disturbance_profile_family",
  "profiles",
  "success",
  "results_forbidden_in_this_file",
  "plant_note",
  "tuning",
  "undisturbed_criterion",
];

export type ControllerSeedDecision = {
  passes: boolean;
  positive_terminal_progress: boolean;
  correctness_held: boolean;
  interventions_not_worse: boolean;
  mtbi_ok: boolean;
  end_to_end_beats_baseline: boolean;
  reasons: string[];
};

export type ControllerSeedInput = {
  delta_phi: number | null;
  look_correct: boolean;
  look_interventions: number;
  greedy_interventions: number;
  look_mtbi_seconds: number | null;
  greedy_mtbi_seconds: number | null;
};

/**
 * Locked with the controller prereg, before seed 55 is rolled out.
 * A zero-zero intervention tie is not an end-to-end win by itself and is not a loss.
 * Terminal progress has to carry that tie, and correctness is still required.
 */
export function decideControllerSeed(input: ControllerSeedInput): ControllerSeedDecision {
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

export function torqueAwareLaw(): ControllerLaw {
  return { mode: "torque-aware-damping", kp_applied: CONTROLLER_KP_APPLIED, kd_applied: CONTROLLER_KD_APPLIED };
}

export function assertControllerDerivation(plant: IsaacPrereg): void {
  if (plant.inertia_kg_m2 !== 0.05 || plant.dt_s !== 0.02 || plant.viscous_damping !== 0.5) {
    throw new Error("derivation expects the fixture inertia, step, and viscous damping");
  }
  if (plant.kp !== 50 || plant.kd !== 5 || plant.tau_max_nm !== 25) {
    throw new Error("declared gains or the torque limit drifted");
  }
  const kdFormula = (1 - CONTROLLER_VELOCITY_REMAINDER) * plant.inertia_kg_m2 / plant.dt_s - plant.viscous_damping;
  if (Math.abs(kdFormula - CONTROLLER_KD_APPLIED) > 1e-12) {
    throw new Error("kd_applied is not the discrete damping cap");
  }
  const kpFormula = ((CONTROLLER_KD_APPLIED + plant.viscous_damping) ** 2) / (4 * plant.inertia_kg_m2);
  if (Math.abs(kpFormula - CONTROLLER_KP_APPLIED) > 1e-12) {
    throw new Error("kp_applied is not critical damping under the cap");
  }
  const coefficient = 1 - plant.dt_s * (CONTROLLER_KD_APPLIED + plant.viscous_damping) / plant.inertia_kg_m2;
  if (!(coefficient > 0 && coefficient < 1)) throw new Error("applied velocity coefficient is outside (0, 1)");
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
    if (FORBIDDEN_KEYS.has(key)) throw new Error(`controller prereg must not contain ${path}.${key}`);
    rejectForbidden(value[key], `${path}.${key}`);
  }
}

export type ParsedControllerPrereg = {
  candidate_name: typeof CONTROLLER_CANDIDATE;
  replication: IsaacPrereg;
  confirmation: IsaacPrereg[];
  prior_prereg: typeof CONTROLLER_PRIOR_PREREG;
};

export function parseIsaacControllerPrereg(value: unknown, original: IsaacPrereg): ParsedControllerPrereg {
  if (!isRecord(value)) throw new Error("controller prereg must be an object");
  rejectForbidden(value, "prereg");
  if (value.schema !== CONTROLLER_PREREG_SCHEMA) throw new Error("unexpected controller prereg schema");
  if (value.locked_before_results !== true) throw new Error("controller prereg must be locked before results");
  if (value.label !== ISAACLAB_FIXTURE_LABEL) throw new Error("controller prereg label is not the fixture limitation");
  if (value.results_forbidden_in_this_file !== true) throw new Error("controller prereg must forbid results");
  if (value.prior_prereg !== CONTROLLER_PRIOR_PREREG) throw new Error("controller prereg must cite the depth-8 prereg");
  if (value.prior_followup !== CONTROLLER_PRIOR_FOLLOWUP) throw new Error("controller prereg must cite the depth-4 prereg");
  if (value.proxy_retention_check !== false) throw new Error("proxy_retention_check must be false");
  const candidate = value.candidate;
  if (!isRecord(candidate) || candidate.name !== CONTROLLER_CANDIDATE || candidate.controller !== "torque-aware-damping" || candidate.legacy_controller !== "legacy-pd") {
    throw new Error("candidate must be torque-aware damping with the legacy PD still selectable");
  }
  if (candidate.compensation !== "mean" || candidate.outside_level4 !== true || candidate.lookback_window !== 8) {
    throw new Error("candidate must keep mean look-back at depth 8 and stay outside Level 4");
  }
  if (candidate.velocity_remainder !== CONTROLLER_VELOCITY_REMAINDER) throw new Error("velocity_remainder must stay 0.2");
  if (candidate.kp_declared !== 50 || candidate.kd_declared !== 5 || candidate.kp_applied !== CONTROLLER_KP_APPLIED || candidate.kd_applied !== CONTROLLER_KD_APPLIED) {
    throw new Error("declared or applied gains do not match the locked derivation");
  }
  if (candidate.tau_max_nm !== 25 || candidate.tau_max_status !== "unchanged") {
    throw new Error("torque limit must stay 25 Nm and be labeled unchanged");
  }
  if (candidate.ik_dq_max_rad !== 0.15 || candidate.ik_step_status !== "unchanged") {
    throw new Error("IK step limit must stay 0.15 rad");
  }
  const tuning = value.tuning;
  if (!isRecord(tuning) || tuning.method !== "none" || tuning.rollouts_used_to_choose_gains !== 0) {
    throw new Error("this prereg locks a derivation, not a seed search");
  }
  if (!Array.isArray(tuning.seeds_not_used_for_tuning) || tuning.seeds_not_used_for_tuning.join(",") !== "9,13,21,34,55") {
    throw new Error("tuning exclusion must stay 9, 13, 21, 34, 55");
  }
  const seeds = value.seeds;
  if (!isRecord(seeds) || seeds.replication !== CONTROLLER_REPLICATION_SEED) throw new Error("replication seed must be 21");
  const confirmation = seeds.confirmation;
  if (!Array.isArray(confirmation) || confirmation.length !== 1 || confirmation[0] !== CONTROLLER_CONFIRMATION_SEEDS[0]) {
    throw new Error("confirmation seeds must be [55]");
  }
  const held = seeds.held_out_not_used;
  if (!Array.isArray(held) || held.join(",") !== "9,13") throw new Error("held-out seeds must stay 9 and 13");
  const priorConfirmation = seeds.prior_confirmation_not_reused;
  if (!Array.isArray(priorConfirmation) || priorConfirmation.join(",") !== "34") {
    throw new Error("seed 34 stays the depth-4 confirmation seed and is not reused");
  }
  if (value.disturbance_profile_family !== "lateral-impulse-then-chirp") {
    throw new Error("disturbance family must stay lateral-impulse-then-chirp");
  }
  const undisturbed = value.undisturbed_criterion;
  if (!isRecord(undisturbed) || undisturbed.uses_scored_profile !== false || undisturbed.seed !== 21) {
    throw new Error("undisturbed criterion must be a separate seed-21 rollout");
  }
  if (undisturbed.impulse_amplitude_nm !== 0 || undisturbed.chirp_amplitude_nm !== 0 || undisturbed.noise_scale_quiet_nm !== 0 || undisturbed.noise_scale_chirp_nm !== 0) {
    throw new Error("undisturbed criterion must zero the impulse, the chirp, and the noise");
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
  const replication = projectSeed(value, original, CONTROLLER_REPLICATION_SEED);
  const confirmationPreregs = CONTROLLER_CONFIRMATION_SEEDS.map((seed) => projectSeed(value, original, seed));
  samePlant(replication, original);
  for (const prereg of confirmationPreregs) samePlant(prereg, original);
  assertControllerDerivation(replication);
  return {
    candidate_name: CONTROLLER_CANDIDATE,
    replication,
    confirmation: confirmationPreregs,
    prior_prereg: CONTROLLER_PRIOR_PREREG,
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
  for (const key of PROJECT_KEYS) delete projected[key];
  projected.schema = "aethel.trajectory.isaaclab-prereg.v1";
  projected.seed = seed;
  projected.lookback_window = 8;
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
  if (parsed.seed === 9 || parsed.seed === 13 || parsed.seed === 34) throw new Error("excluded seed projected");
  if (parsed.seed !== seed) throw new Error("projected seed mismatch");
  if (original.seed !== 21) throw new Error("original prereg is not the seed-21 record");
  return parsed;
}

function samePlant(candidate: IsaacPrereg, original: IsaacPrereg): void {
  const keys: (keyof IsaacPrereg)[] = [
    "rng", "dt_s", "steps", "inertia_kg_m2", "viscous_damping", "kp", "kd", "tau_max_nm",
    "ik_lambda", "ik_task_gain", "ik_dq_max_rad", "lookback_window", "noise_scale_quiet_nm", "noise_scale_chirp_nm",
    "contact_plane_below_start_m", "contact_stiffness_n_per_m", "contact_damping_n_s_per_m",
    "contact_force_limit_n", "takeover_margin_m", "correctness_max_distance_m", "proxy_retention_check",
  ];
  for (const key of keys) {
    if (candidate[key] !== original[key]) throw new Error(`plant field ${key} drifted from the depth-8 prereg`);
  }
  if (candidate.lookback_window !== 8) throw new Error("controller candidate must keep depth 8");
  if (JSON.stringify(candidate.impulse) !== JSON.stringify(original.impulse)) throw new Error("impulse schedule drifted");
  if (JSON.stringify(candidate.chirp) !== JSON.stringify(original.chirp)) throw new Error("chirp schedule drifted");
  if (JSON.stringify(candidate.q0_rad) !== JSON.stringify(original.q0_rad)) throw new Error("q0 drifted");
  if (JSON.stringify(candidate.q_goal_rad) !== JSON.stringify(original.q_goal_rad)) throw new Error("q_goal drifted");
  if (JSON.stringify(candidate.q_min_rad) !== JSON.stringify(original.q_min_rad)) throw new Error("q_min drifted");
  if (JSON.stringify(candidate.q_max_rad) !== JSON.stringify(original.q_max_rad)) throw new Error("q_max drifted");
  if (JSON.stringify(candidate.dh) !== JSON.stringify(original.dh)) throw new Error("dh drifted");
}

export type ControllerEvent = {
  frame: number;
  flag: IsaacStepTrace["intervention_flag"];
  contact_force_n: number;
};

export type ControllerTail = {
  step_198_distance_m: number;
  step_199_distance_m: number;
  step_198_tau_cmd_1: number;
  step_199_tau_cmd_1: number;
  step_198_qd_1: number;
  step_199_qd_1: number;
  saturated_joint1_steps: number;
  tail_signs: string;
};

export type ControllerSeedRecord = {
  seed: number;
  role: "replication" | "confirmation";
  disturbance_profile: string;
  lookback_window: number;
  lerobot_sha256: string;
  isaac_style_sha256: string;
  observation_sequence_sha256: string;
  policy_actions_sha256: string;
  intervention_events_sha256: string;
  root_sha256: string;
  greedy: IsaacEvidence["greedy"];
  look_back: IsaacEvidence["look_back"];
  paired: IsaacEvidence["paired"];
  existing_lookback_comparison: IsaacEvidence["existing_lookback_comparison"];
  greedy_tail: ControllerTail;
  look_back_tail: ControllerTail;
  greedy_events: ControllerEvent[];
  look_back_events: ControllerEvent[];
  mtbi_note: string;
  decision: ControllerSeedDecision;
};

export type ControllerUndisturbed = {
  seed: 21;
  disturbance_profile: "seed-21.undisturbed";
  lerobot_sha256: string;
  isaac_style_sha256: string;
  greedy: IsaacEvidence["greedy"];
  look_back: IsaacEvidence["look_back"];
  paired: IsaacEvidence["paired"];
  greedy_tail: ControllerTail;
  look_back_tail: ControllerTail;
  greedy_events: ControllerEvent[];
  look_back_events: ControllerEvent[];
  reached: boolean;
};

export type ControllerEvidence = {
  schema: typeof CONTROLLER_EVIDENCE_SCHEMA;
  label: typeof ISAACLAB_FIXTURE_LABEL;
  live_isaac_lab_run: false;
  synthetic: true;
  candidate_name: typeof CONTROLLER_CANDIDATE;
  controller: {
    mode: "torque-aware-damping";
    legacy_mode: "legacy-pd";
    kp_declared: 50;
    kd_declared: 5;
    kp_applied: typeof CONTROLLER_KP_APPLIED;
    kd_applied: typeof CONTROLLER_KD_APPLIED;
    velocity_remainder: typeof CONTROLLER_VELOCITY_REMAINDER;
    tau_max_nm: 25;
    tau_max_status: "unchanged";
    lookback_window: 8;
    law_changed_the_rollout: true;
  };
  prior_prereg: typeof CONTROLLER_PRIOR_PREREG;
  prior_followup: typeof CONTROLLER_PRIOR_FOLLOWUP;
  hashes: { prereg_sha256: string };
  seeds: ControllerSeedRecord[];
  undisturbed: ControllerUndisturbed;
  verdict: "RETAINED" | "REJECTED";
  reasons: string[];
  retention_requires_every_seed: true;
  mtbi_note: string;
  gate: AcquisitionGateSnapshot;
  commercial_bits_unset: true;
};

export type ControllerLogs = {
  seed: number;
  role: "replication" | "confirmation" | "undisturbed";
  lerobot: string;
  isaacStyle: string;
};

function r6(n: number): number {
  return Number(n.toFixed(6));
}

function tailOf(traces: IsaacStepTrace[], policy: IsaacStepTrace["policy"], tauMax: number): ControllerTail {
  const rows = traces.filter((row) => row.policy === policy);
  const at = (frame: number) => {
    const row = rows.find((item) => item.frame === frame);
    if (!row) throw new Error(`missing ${policy} frame ${frame}`);
    return row;
  };
  const saturated = rows.filter((row) => Math.abs(Math.abs(row.tau_cmd[1]!) - tauMax) < 1e-9).length;
  const signs = rows.filter((row) => row.frame >= 190 && row.frame <= 199).map((row) => {
    const tau = row.tau_cmd[1]!;
    if (tau > 0) return "+";
    if (tau < 0) return "-";
    return "0";
  }).join("");
  if (signs.length !== 10) throw new Error("tail sign pattern is not 10 steps");
  const near = at(198);
  const far = at(199);
  return {
    step_198_distance_m: r6(near.distance_m),
    step_199_distance_m: r6(far.distance_m),
    step_198_tau_cmd_1: r6(near.tau_cmd[1]!),
    step_199_tau_cmd_1: r6(far.tau_cmd[1]!),
    step_198_qd_1: r6(near.qd[1]!),
    step_199_qd_1: r6(far.qd[1]!),
    saturated_joint1_steps: saturated,
    tail_signs: signs,
  };
}

function mtbiNote(look: number, greedy: number): string {
  if (look === 0 && greedy === 0) {
    return "Interventions are 0/0, so MTBI is null on both arms and does not inform the comparison.";
  }
  if (look === 0 || greedy === 0) {
    return "One arm has zero interventions, so that arm's MTBI is null. The zero count ranks strictly above a positive count, and MTBI seconds are not compared across that split.";
  }
  return "Both arms intervene, so the comparison uses MTBI seconds.";
}

function eventsOf(traces: IsaacStepTrace[], policy: IsaacStepTrace["policy"]): ControllerEvent[] {
  return traces.filter((row) => row.policy === policy && row.intervention_flag !== "none").map((row) => ({
    frame: row.frame,
    flag: row.intervention_flag,
    contact_force_n: r6(Math.hypot(row.contact_force[0]!, row.contact_force[1]!, row.contact_force[2]!)),
  }));
}

function withoutDisturbance(prereg: IsaacPrereg): IsaacPrereg {
  return {
    ...prereg,
    disturbance_profile: "seed-21.undisturbed",
    noise_scale_quiet_nm: 0,
    noise_scale_chirp_nm: 0,
    impulse: { ...prereg.impulse, amplitude_nm: 0 },
    chirp: { ...prereg.chirp, amplitude_nm: 0 },
  };
}

function measurePair(
  prereg: IsaacPrereg,
  preregSha: string,
  law: ControllerLaw,
): {
  artifacts: ReturnType<typeof simulateIsaacFixture>;
  measured: IsaacEvidence;
  tails: { greedy: ControllerTail; look: ControllerTail };
  events: { greedy: ControllerEvent[]; look: ControllerEvent[] };
} {
  const artifacts = simulateIsaacFixture(prereg, { mode: "mean" }, law);
  const measured = measureIsaacLerobot(prereg, artifacts.lerobot, {
    prereg_sha256: preregSha,
    isaac_style_jsonl_sha256: sha256Text(artifacts.isaacStyle),
    lerobot_jsonl_sha256: sha256Text(artifacts.lerobot),
    observation_sequence_sha256: "",
    policy_actions_sha256: "",
    intervention_events_sha256: "",
    root_sha256: "",
  });
  if (measured.gate.met_count !== 0 || measured.gate.status_line !== "LOCKED") {
    throw new Error("controller measurement unlocked the acquisition gate");
  }
  const traced = traceIsaacFixture(prereg, { mode: "mean" }, law);
  const maxAbs = Math.max(...artifacts.samples.flatMap((sample) => sample.action.map((value) => Math.abs(value))));
  if (maxAbs > prereg.tau_max_nm + 1e-9) throw new Error("a logged command exceeded the 25 Nm fixture limit");
  return {
    artifacts,
    measured,
    tails: {
      greedy: tailOf(traced.traces, "greedy", prereg.tau_max_nm),
      look: tailOf(traced.traces, "look-back", prereg.tau_max_nm),
    },
    events: {
      greedy: eventsOf(traced.traces, "greedy"),
      look: eventsOf(traced.traces, "look-back"),
    },
  };
}

export function buildIsaacController(controllerText: string, originalText: string): {
  evidence: ControllerEvidence;
  evidenceText: string;
  evidenceSha256: string;
  logs: ControllerLogs[];
} {
  const original = parseIsaacPrereg(JSON.parse(originalText) as unknown);
  const parsed = parseIsaacControllerPrereg(JSON.parse(controllerText) as unknown, original);
  const prereg_sha256 = sha256Text(controllerText);
  const law = torqueAwareLaw();
  const legacy = simulateIsaacFixture(parsed.replication);
  const probe = simulateIsaacFixture(parsed.replication, { mode: "mean" }, law);
  if (legacy.lerobot === probe.lerobot) throw new Error("torque-aware law matched the legacy rollout");
  const planned = [
    { role: "replication" as const, prereg: parsed.replication },
    ...parsed.confirmation.map((prereg) => ({ role: "confirmation" as const, prereg })),
  ];
  const logs: ControllerLogs[] = [];
  const seeds: ControllerSeedRecord[] = [];
  for (const item of planned) {
    if (item.prereg.seed === 9 || item.prereg.seed === 13 || item.prereg.seed === 34) {
      throw new Error("excluded seed was rolled out");
    }
    const run = measurePair(item.prereg, prereg_sha256, law);
    const decision = decideControllerSeed({
      delta_phi: run.measured.paired.delta_phi,
      look_correct: run.measured.look_back.correct,
      look_interventions: run.measured.look_back.intervention_count,
      greedy_interventions: run.measured.greedy.intervention_count,
      look_mtbi_seconds: run.measured.look_back.mtbi_seconds,
      greedy_mtbi_seconds: run.measured.greedy.mtbi_seconds,
    });
    logs.push({ seed: item.prereg.seed, role: item.role, lerobot: run.artifacts.lerobot, isaacStyle: run.artifacts.isaacStyle });
    seeds.push({
      seed: item.prereg.seed,
      role: item.role,
      disturbance_profile: item.prereg.disturbance_profile,
      lookback_window: item.prereg.lookback_window,
      lerobot_sha256: run.measured.hashes.lerobot_jsonl_sha256,
      isaac_style_sha256: run.measured.hashes.isaac_style_jsonl_sha256,
      observation_sequence_sha256: run.measured.hashes.observation_sequence_sha256,
      policy_actions_sha256: run.measured.hashes.policy_actions_sha256,
      intervention_events_sha256: run.measured.hashes.intervention_events_sha256,
      root_sha256: run.measured.hashes.root_sha256,
      greedy: run.measured.greedy,
      look_back: run.measured.look_back,
      paired: run.measured.paired,
      existing_lookback_comparison: run.measured.existing_lookback_comparison,
      greedy_tail: run.tails.greedy,
      look_back_tail: run.tails.look,
      greedy_events: run.events.greedy,
      look_back_events: run.events.look,
      mtbi_note: mtbiNote(run.measured.look_back.intervention_count, run.measured.greedy.intervention_count),
      decision,
    });
  }
  const quiet = withoutDisturbance(parsed.replication);
  const quietRun = measurePair(quiet, prereg_sha256, law);
  logs.push({ seed: 21, role: "undisturbed", lerobot: quietRun.artifacts.lerobot, isaacStyle: quietRun.artifacts.isaacStyle });
  const undisturbed: ControllerUndisturbed = {
    seed: 21,
    disturbance_profile: "seed-21.undisturbed",
    lerobot_sha256: quietRun.measured.hashes.lerobot_jsonl_sha256,
    isaac_style_sha256: quietRun.measured.hashes.isaac_style_jsonl_sha256,
    greedy: quietRun.measured.greedy,
    look_back: quietRun.measured.look_back,
    paired: quietRun.measured.paired,
    greedy_tail: quietRun.tails.greedy,
    look_back_tail: quietRun.tails.look,
    greedy_events: quietRun.events.greedy,
    look_back_events: quietRun.events.look,
    reached: quietRun.measured.look_back.correct && quietRun.measured.greedy.correct,
  };
  const reasons = seeds.flatMap((seed) => seed.decision.reasons.map((reason) => `seed ${seed.seed}: ${reason}`));
  if (!undisturbed.reached) {
    reasons.push(`undisturbed plant does not reach 0.05 m (look-back ${undisturbed.look_back.final_distance_m} m, greedy ${undisturbed.greedy.final_distance_m} m)`);
  }
  const gate = evaluateAcquisitionGate({ synthetic: true });
  if (gate.met_count !== 0 || gate.locked !== true || gate.status_line !== "LOCKED" || gate.condition_count !== 5) {
    throw new Error("synthetic controller run must leave the gate locked at 0 of 5");
  }
  const zeroTie = seeds.every((seed) => seed.look_back.intervention_count === 0 && seed.greedy.intervention_count === 0);
  const oneSided = seeds.every((seed) => seed.look_back.intervention_count === 0 && seed.greedy.intervention_count > 0);
  const evidence: ControllerEvidence = {
    schema: CONTROLLER_EVIDENCE_SCHEMA,
    label: ISAACLAB_FIXTURE_LABEL,
    live_isaac_lab_run: false,
    synthetic: true,
    candidate_name: parsed.candidate_name,
    controller: {
      mode: "torque-aware-damping",
      legacy_mode: "legacy-pd",
      kp_declared: 50,
      kd_declared: 5,
      kp_applied: CONTROLLER_KP_APPLIED,
      kd_applied: CONTROLLER_KD_APPLIED,
      velocity_remainder: CONTROLLER_VELOCITY_REMAINDER,
      tau_max_nm: 25,
      tau_max_status: "unchanged",
      lookback_window: 8,
      law_changed_the_rollout: true,
    },
    prior_prereg: CONTROLLER_PRIOR_PREREG,
    prior_followup: CONTROLLER_PRIOR_FOLLOWUP,
    hashes: { prereg_sha256 },
    seeds,
    undisturbed,
    verdict: reasons.length === 0 ? "RETAINED" : "REJECTED",
    reasons,
    retention_requires_every_seed: true,
    mtbi_note: zeroTie
      ? "Interventions are 0/0 on every scored arm, so MTBI is null and does not inform the comparison."
      : oneSided
        ? "Look-back interventions are 0, so look-back MTBI is null. Greedy has a positive count, so greedy MTBI is active time divided by that count. This is not a 0/0 tie."
        : "MTBI is reported per arm. A zero count leaves that arm's MTBI null.",
    gate,
    commercial_bits_unset: true,
  };
  const evidenceText = stableJson(evidence);
  return { evidence, evidenceText, evidenceSha256: sha256Text(evidenceText), logs };
}

function show(value: number | null): string {
  return JSON.stringify(value);
}

function eventSentence(arm: string, events: ControllerEvent[]): string {
  if (!events.length) return `${arm} interventions: none.`;
  const detail = events.map((event) => `step ${event.frame} ${event.flag}, contact force ${show(event.contact_force_n)} N`).join("; ");
  return `${arm} interventions: ${detail}.`;
}

function yesNo(value: boolean): string {
  return value ? "yes" : "no";
}

function legacyFailureLines(original: IsaacPrereg): string[] {
  const traced = traceIsaacFixture(original);
  const quiet = traceIsaacFixture(withoutDisturbance(original));
  const coefficient = 1 - original.dt_s * (original.kd + original.viscous_damping) / original.inertia_kg_m2;
  const bound = original.inertia_kg_m2 / original.dt_s - original.viscous_damping;
  const inertial = original.tau_max_nm * original.dt_s / original.inertia_kg_m2;
  const lines: string[] = [];
  lines.push(`Legacy PD on seed ${original.seed}, profile \`${original.disturbance_profile}\`. Declared kp ${original.kp}, kd ${original.kd}, torque limit ${original.tau_max_nm} Nm. The semi-implicit velocity coefficient is ${show(r6(coefficient))}. The one-step non-reversal bound on kd is ${show(r6(bound))} N·m·s/rad. A saturated ${original.tau_max_nm} Nm step changes joint velocity by ${show(r6(inertial))} rad/s before viscous drag.`);
  for (const [label, rows] of [["disturbed", traced.traces], ["undisturbed", quiet.traces]] as const) {
    for (const policy of ["greedy", "look-back"] as const) {
      const tail = tailOf(rows, policy, original.tau_max_nm);
      lines.push(`${label} ${policy}: step 198 distance ${show(tail.step_198_distance_m)} m, command ${show(tail.step_198_tau_cmd_1)} Nm, start qd ${show(tail.step_198_qd_1)} rad/s. Step 199 distance ${show(tail.step_199_distance_m)} m, command ${show(tail.step_199_tau_cmd_1)} Nm, start qd ${show(tail.step_199_qd_1)} rad/s. Joint 1 is on the rail for ${tail.saturated_joint1_steps} of ${original.steps} steps. Steps 190–199 signs ${tail.tail_signs}.`);
    }
  }
  return lines;
}

function armRows(seed: number, role: string, record: { greedy: IsaacEvidence["greedy"]; look_back: IsaacEvidence["look_back"]; paired: IsaacEvidence["paired"] }): string[] {
  const rows = [
    ["greedy", record.greedy],
    ["look-back", record.look_back],
  ] as const;
  return rows.map(([arm, report]) => `| ${seed} | ${role} | ${arm} | ${show(report.phi)} | ${show(record.paired.delta_phi)} | ${show(record.paired.failure_state_delta_phi)} | ${report.intervention_count} | ${show(report.mtbi_seconds)} | ${show(report.final_distance_m)} | ${yesNo(report.correct)} |`);
}

export function renderIsaacControllerResult(controllerText: string, originalText: string): string {
  const original = parseIsaacPrereg(JSON.parse(originalText) as unknown);
  const built = buildIsaacController(controllerText, originalText);
  const evidence = built.evidence;
  const lines: string[] = [];
  lines.push("# Torque-aware damping on lateral-impulse-then-chirp");
  lines.push("");
  lines.push("Generated by `scripts/isaaclab-controller-evidence.ts`. Do not edit.");
  lines.push("");
  lines.push(ISAACLAB_FIXTURE_LABEL);
  lines.push("");
  lines.push("## Verdict");
  lines.push("");
  lines.push(`Candidate \`${evidence.candidate_name}\` is ${evidence.verdict}. Retention requires seed 21, confirmation seed 55, and the undisturbed plant. Evidence pack SHA-256 \`${built.evidenceSha256}\`. Prereg SHA-256 \`${evidence.hashes.prereg_sha256}\`. The acquisition gate stays LOCKED, ${evidence.gate.met_count} of ${evidence.gate.condition_count}.`);
  lines.push("");
  if (evidence.reasons.length === 0) {
    lines.push("Every pre-registered criterion passed.");
  } else {
    lines.push(`Rejected because: ${evidence.reasons.join("; ")}.`);
  }
  lines.push("");
  for (const seed of evidence.seeds) {
    lines.push(`Seed ${seed.seed} correctness held: ${yesNo(seed.decision.correctness_held)} (look-back final distance ${show(seed.look_back.final_distance_m)} m, greedy ${show(seed.greedy.final_distance_m)} m, threshold 0.05 m). Positive ΔΦ: ${yesNo(seed.decision.positive_terminal_progress)} (ΔΦ ${show(seed.paired.delta_phi)}, failure-state ΔΦ ${show(seed.paired.failure_state_delta_phi)}). End-to-end beats baseline: ${yesNo(seed.decision.end_to_end_beats_baseline)} (interventions look-back ${seed.look_back.intervention_count}, greedy ${seed.greedy.intervention_count}).`);
    lines.push(eventSentence("Look-back", seed.look_back_events));
    lines.push(eventSentence("Greedy", seed.greedy_events));
  }
  lines.push(`Undisturbed plant reaches the target: ${yesNo(evidence.undisturbed.reached)} (look-back ${show(evidence.undisturbed.look_back.final_distance_m)} m, greedy ${show(evidence.undisturbed.greedy.final_distance_m)} m). Failure-state ΔΦ on that run is ${show(evidence.undisturbed.paired.failure_state_delta_phi)}.`);
  lines.push("");
  lines.push(evidence.mtbi_note);
  lines.push("");
  lines.push("## Confirmed legacy failure");
  lines.push("");
  lines.push("Recomputed from the depth-8 prereg with the legacy PD. This is the failure the candidate was written to fix. The depth-8 and depth-4 packs stay the historical records.");
  lines.push("");
  for (const line of legacyFailureLines(original)) lines.push(line);
  lines.push("");
  lines.push("Step 199 is the scored sample. On the legacy law it is the far half of a period-2 orbit: the command has the opposite sign from step 198, and both commands are on the ±25 Nm rails. The undisturbed far half is outside 0.05 m, so no disturbance observer can land the scored sample inside a ball the shared loop does not hold.");
  lines.push("");
  lines.push("## Controller");
  lines.push("");
  lines.push(`The candidate clamps the declared derivative torque, -kd qd with kd ${evidence.controller.kd_declared}, to ±${evidence.controller.kd_applied} |qd|. The proportional term uses kp ${evidence.controller.kp_applied} instead of ${evidence.controller.kp_declared}. velocity_remainder is ${evidence.controller.velocity_remainder}. The ±${evidence.controller.tau_max_nm} Nm clamp still runs after look-back compensation. Status: ${evidence.controller.tau_max_status}. Look-back depth stays ${evidence.controller.lookback_window}. The legacy PD remains selectable, and this rollout differs from it (${evidence.controller.law_changed_the_rollout}). The disturbance profile is the same impulse-then-chirp schedule.`);
  lines.push("");
  lines.push("## Scored runs");
  lines.push("");
  lines.push("| Seed | Role | Arm | Φ | ΔΦ | Failure-state ΔΦ | Interventions | MTBI s | Final m | Correct |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const seed of evidence.seeds) lines.push(...armRows(seed.seed, seed.role, seed));
  lines.push(...armRows(evidence.undisturbed.seed, "undisturbed", evidence.undisturbed));
  lines.push("");
  lines.push("ΔΦ and failure-state ΔΦ are paired values, repeated on both arms of a run. Correctness for retention reads the look-back final distance on the scored profiles. The undisturbed rows are the separate zero-disturbance criterion, not a replacement profile.");
  lines.push("");
  for (const seed of evidence.seeds) {
    lines.push(`Seed ${seed.seed} (${seed.role}, \`${seed.disturbance_profile}\`) decision ${seed.decision.passes ? "pass" : "fail"}. ${seed.mtbi_note} Look-back joint 1 rail steps ${seed.look_back_tail.saturated_joint1_steps}. Greedy joint 1 rail steps ${seed.greedy_tail.saturated_joint1_steps}. Look-back steps 190–199 signs ${seed.look_back_tail.tail_signs}. Greedy steps 190–199 signs ${seed.greedy_tail.tail_signs}. Look-back step 198 command ${show(seed.look_back_tail.step_198_tau_cmd_1)} Nm, step 199 command ${show(seed.look_back_tail.step_199_tau_cmd_1)} Nm. Look-back start qd ${show(seed.look_back_tail.step_198_qd_1)} rad/s at step 198 and ${show(seed.look_back_tail.step_199_qd_1)} rad/s at step 199.`);
    lines.push("");
  }
  lines.push(`Undisturbed plant, \`${evidence.undisturbed.disturbance_profile}\`, reached the target: ${yesNo(evidence.undisturbed.reached)}. Look-back final distance ${show(evidence.undisturbed.look_back.final_distance_m)} m. Greedy final distance ${show(evidence.undisturbed.greedy.final_distance_m)} m. Look-back joint 1 rail steps ${evidence.undisturbed.look_back_tail.saturated_joint1_steps}. Greedy joint 1 rail steps ${evidence.undisturbed.greedy_tail.saturated_joint1_steps}.`);
  lines.push("");
  lines.push("## Gate");
  lines.push("");
  lines.push(`${ISAACLAB_FIXTURE_LABEL} The acquisition gate is LOCKED, ${evidence.gate.met_count} of ${evidence.gate.condition_count}. Synthetic evidence satisfies none of the conditions.`);
  lines.push("");
  return `${lines.join("\n")}\n`;
}

export function controllerModuleSource(preregText: string, evidenceText: string, evidenceSha256: string): string {
  return `/** Generated by scripts/isaaclab-controller-evidence.ts. Do not edit.\n * ${ISAACLAB_FIXTURE_LABEL}\n */\nexport const ISAAC_CONTROLLER_PREREG_TEXT: string = ${JSON.stringify(preregText)};\nexport const ISAAC_CONTROLLER_EVIDENCE_JSON: string = ${JSON.stringify(evidenceText)};\nexport const ISAAC_CONTROLLER_EVIDENCE_SHA256: string = ${JSON.stringify(evidenceSha256)};\n`;
}

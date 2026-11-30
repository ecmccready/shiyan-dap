/**
 * Read-only scorer for the feature-selected robotics log.
 * It reads the frozen plan and the supplement, then scores a measurement the caller already ran.
 * It does not simulate, does not write a file, and does not import the plant.
 * No production route imports this module.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { seal, sha256Text } from "./engine/hash";
import { PLAN_PATH } from "./engine/constants";

export const RESEARCH_STATUS = "minimal read-only research implementation" as const;
export const FIXTURE_PATH = "fixtures/capability/transfer-feature-selected-v1.json";
export const SUPPLEMENT_PATH = "fixtures/capability/transfer-feature-selected-v1-prereg.json";
export const REPLAY_COMMAND = "npm run transfer:feature-selected";
export const CHECK_COMMAND = "npm run check:transfer-feature-selected";
export const PLAN_SHA256 = "144798ac4e2cfbf0673ced4469a6818da0b72b3c0a0b688c2fe1fee55c914bf6";
export const PLAN_COMMIT = "1a2188138a749b339b24a5ea278656b9cc609a55";
export const HYPOTHESIS_SHA256 = "80d9afa55a6cfb2f5a9cfec4c8dc53006004cafef9304473752041b872dfa9c6";
export const SUPPLEMENT_COMMIT = "64be0a24cd186203173989d980fff196b9b82db1";
export const FRESH_SEEDS = [109, 113, 127] as const;
export const FAMILY = "lateral-dual-step";
export const PHI_EFFECT_MIN = 0.005;
export const PHI_NOT_WORSE_TOLERANCE = 0;
export const CORRECTNESS_TOLERANCE_M = 0.05;
export const FULL_ACTIVITY_NM = 7;
export const SPARSE_MODEST_CUT = 0.027;
export const MODEST_FULL_CUT = 0.525;
export const DURATION_TIE_STEPS = 40;
export const LATENCY_STEPS = 1;

const INPUT_PATHS = [
  PLAN_PATH,
  SUPPLEMENT_PATH,
  "fixtures/capability/adaptive-compute-v03.json",
  "fixtures/capability/adaptive-compute-v03-prediction.json",
  "fixtures/trajectory/isaaclab-prereg.json",
  "fixtures/trajectory/isaaclab-controller-prereg.json",
] as const;

export type ArmRun = {
  final_distance_m: number;
  phi: number;
  cumulative_reward: number;
  intervention_count: number;
  safety_stop_count: number;
  active_seconds: number;
  mtbi_seconds: number | null;
  finite: boolean;
  distance_correct: boolean;
  action_sha256: string;
  lookback_steps: number;
  greedy_steps: number;
};

export type ClassSteps = { sparse: number; modest: number; burst: number; sustained: number };

export type SeedRun = {
  seed: number;
  disturbance_profile: string;
  selector: ArmRun;
  greedy: ArmRun;
  look_back: ArmRun;
  class_steps: ClassSteps;
  log_sha256: string;
};

export type GovernanceFacts = {
  level4_clean: boolean;
  production_unwired: boolean;
  supplement_commit_contains_result: boolean;
};

type Hold = { start_step: number; end_step: number; joint: number; amplitude_nm: number };

export type LoadedSupplement = {
  hypothesis: string;
  fresh: readonly number[];
  family: string;
  noise_scale_nm: number;
  impulse: Hold;
  holds: Hold[];
  chirp: { start_step: number; end_step: number; joint: number; f0_hz: number; f_slope_hz_per_step: number; amplitude_nm: number };
  thresholds: {
    full_activity_nm: number;
    sparse_modest_cut: number;
    modest_full_cut: number;
    duration_tie_steps: number;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

export function hashMeasurement(runs: readonly SeedRun[]): string {
  return sha256Text(canonicalJson(runs));
}

function hold(value: unknown, path: string): Hold {
  if (!isRecord(value)) throw new Error(`${path} must be an object`);
  return {
    start_step: Number(value.start_step),
    end_step: Number(value.end_step),
    joint: Number(value.joint),
    amplitude_nm: Number(value.amplitude_nm),
  };
}

export function loadFrozenSupplement(root: string): {
  supplement: LoadedSupplement;
  supplement_sha256: string;
  hypothesis: string;
  input_hashes: Record<string, string>;
} {
  const supplementText = readFileSync(join(root, SUPPLEMENT_PATH), "utf8");
  const value = JSON.parse(supplementText) as unknown;
  if (!isRecord(value)) throw new Error("supplement must be an object");
  for (const key of ["verdict", "fixture_sha256", "measurement_sha256", "seeds_measured"]) {
    if (Object.prototype.hasOwnProperty.call(value, key)) throw new Error(`supplement must not contain ${key}`);
  }
  if (value.locked_before_results !== true || value.results_forbidden_in_this_file !== true) {
    throw new Error("supplement is not locked");
  }
  const planText = readFileSync(join(root, PLAN_PATH), "utf8");
  const plan = JSON.parse(planText) as unknown;
  if (!isRecord(plan) || plan.plan_sha256 !== PLAN_SHA256) throw new Error("frozen plan hash does not match the locked value");
  const planCopy = { ...plan };
  delete planCopy.plan_sha256;
  const resealed = seal(planCopy, "plan_sha256");
  if (resealed.hash !== PLAN_SHA256 || resealed.text !== planText) throw new Error("frozen plan file was modified");
  if (value.plan_hypothesis !== plan.hypothesis) throw new Error("supplement hypothesis does not match the frozen plan");
  if (value.plan_hypothesis_sha256 !== HYPOTHESIS_SHA256 || sha256Text(String(plan.hypothesis)) !== HYPOTHESIS_SHA256) {
    throw new Error("plan hypothesis hash drifted");
  }
  if (!isRecord(value.plan) || value.plan.plan_sha256 !== PLAN_SHA256 || value.plan.plan_commit !== PLAN_COMMIT) {
    throw new Error("supplement does not name the locked plan commit");
  }
  if (!isRecord(value.seeds) || !Array.isArray(value.seeds.fresh) || value.seeds.fresh.join(",") !== FRESH_SEEDS.join(",")) {
    throw new Error("fresh seeds must stay 109, 113, and 127");
  }
  if (!isRecord(value.feature_rule)) throw new Error("feature rule is missing");
  const rule = value.feature_rule;
  if (rule.full_activity_nm !== FULL_ACTIVITY_NM || rule.sparse_modest_cut !== SPARSE_MODEST_CUT || rule.modest_full_cut !== MODEST_FULL_CUT) {
    throw new Error("feature cuts drifted");
  }
  if (rule.duration_tie_steps !== DURATION_TIE_STEPS || rule.latency_steps !== LATENCY_STEPS) {
    throw new Error("duration tie or latency drifted");
  }
  if (!isRecord(value.thresholds) || value.thresholds.phi_effect_min !== PHI_EFFECT_MIN || value.thresholds.correctness_tolerance_m !== CORRECTNESS_TOLERANCE_M) {
    throw new Error("effect size or tolerance drifted");
  }
  if (!isRecord(value.plant_disturbance) || value.plant_disturbance.family !== FAMILY) throw new Error("profile family drifted");
  if (value.plant_disturbance.selector_must_not_read_this_object !== true) throw new Error("plant schedule must stay out of the selector");
  if (!isRecord(value.plant) || value.plant.tau_max_nm !== 25 || value.plant.tau_max_status !== "unchanged") {
    throw new Error("torque limit is not the unchanged 25 Nm limit");
  }
  const disturbance = value.plant_disturbance;
  const chirp = disturbance.chirp_parser_window;
  if (!isRecord(chirp)) throw new Error("chirp parser window is missing");
  const input_hashes: Record<string, string> = {};
  for (const rel of INPUT_PATHS) input_hashes[rel] = sha256Text(readFileSync(join(root, rel), "utf8"));
  return {
    supplement: {
      hypothesis: String(plan.hypothesis),
      fresh: [...FRESH_SEEDS],
      family: FAMILY,
      noise_scale_nm: Number(disturbance.noise_scale_nm),
      impulse: hold(disturbance.impulse_slot, "impulse_slot"),
      holds: (disturbance.extra_holds as unknown[]).map((row, index) => hold(row, `extra_holds.${index}`)),
      chirp: {
        start_step: Number(chirp.start_step),
        end_step: Number(chirp.end_step),
        joint: Number(chirp.joint),
        f0_hz: Number(chirp.f0_hz),
        f_slope_hz_per_step: Number(chirp.f_slope_hz_per_step),
        amplitude_nm: Number(disturbance.chirp_amplitude_nm),
      },
      thresholds: {
        full_activity_nm: FULL_ACTIVITY_NM,
        sparse_modest_cut: SPARSE_MODEST_CUT,
        modest_full_cut: MODEST_FULL_CUT,
        duration_tie_steps: DURATION_TIE_STEPS,
      },
    },
    supplement_sha256: sha256Text(supplementText),
    hypothesis: String(plan.hypothesis),
    input_hashes,
  };
}

const r4 = (n: number) => Number(n.toFixed(4));

function betterFixed(greedy: ArmRun, look: ArmRun): "greedy" | "look-back" {
  if (greedy.phi !== look.phi) return greedy.phi > look.phi ? "greedy" : "look-back";
  if (greedy.intervention_count !== look.intervention_count) {
    return greedy.intervention_count < look.intervention_count ? "greedy" : "look-back";
  }
  if (greedy.safety_stop_count !== look.safety_stop_count) {
    return greedy.safety_stop_count < look.safety_stop_count ? "greedy" : "look-back";
  }
  return "greedy";
}

function armView(arm: ArmRun) {
  return {
    final_error_m: arm.final_distance_m,
    phi: arm.phi,
    interventions: arm.intervention_count,
    safety_stops: arm.safety_stop_count,
    mtbi_seconds: arm.mtbi_seconds,
    distance_correct: arm.distance_correct,
    cumulative_reward: arm.cumulative_reward,
    action_sha256: arm.action_sha256,
    finite: arm.finite,
    lookback_steps: arm.lookback_steps,
    greedy_steps: arm.greedy_steps,
  };
}

export function scoreFeatureSelected(input: {
  hypothesis: string;
  supplement_sha256: string;
  input_hashes: Record<string, string>;
  runs: readonly SeedRun[];
  measurement_sha256: string;
  replay_match: boolean;
  governance: GovernanceFacts;
}): Record<string, unknown> {
  if (sha256Text(input.hypothesis) !== HYPOTHESIS_SHA256) throw new Error("scored hypothesis does not match the frozen plan");
  if (input.runs.map((run) => run.seed).join(",") !== FRESH_SEEDS.join(",")) throw new Error("scored seeds are not 109, 113, then 127");
  const seeds = input.runs.map((run) => {
    if (run.disturbance_profile !== `seed-${run.seed}.${FAMILY}`) throw new Error(`profile for seed ${run.seed} drifted`);
    const deltaGreedy = r4(run.selector.phi - run.greedy.phi);
    const deltaLook = r4(run.selector.phi - run.look_back.phi);
    const better = betterFixed(run.greedy, run.look_back);
    const deltaBetter = better === "greedy" ? deltaGreedy : deltaLook;
    const progress = deltaBetter >= PHI_EFFECT_MIN;
    const economy = run.selector.intervention_count < run.greedy.intervention_count
      && run.selector.intervention_count < run.look_back.intervention_count
      && run.selector.safety_stop_count < run.greedy.safety_stop_count
      && run.selector.safety_stop_count < run.look_back.safety_stop_count
      && deltaGreedy >= PHI_NOT_WORSE_TOLERANCE
      && deltaLook >= PHI_NOT_WORSE_TOLERANCE;
    const onePolicy = run.selector.greedy_steps === 0 || run.selector.lookback_steps === 0;
    const tiesGreedy = run.selector.action_sha256 === run.greedy.action_sha256;
    const tiesLook = run.selector.action_sha256 === run.look_back.action_sha256;
    const degenerate = onePolicy || tiesGreedy || tiesLook;
    const effect = (progress || economy) && !degenerate;
    const correctness = run.selector.finite && run.selector.final_distance_m <= CORRECTNESS_TOLERANCE_M && run.selector.safety_stop_count === 0;
    const countsNotHigher = run.selector.intervention_count <= run.greedy.intervention_count
      && run.selector.intervention_count <= run.look_back.intervention_count
      && run.selector.safety_stop_count <= run.greedy.safety_stop_count
      && run.selector.safety_stop_count <= run.look_back.safety_stop_count;
    const classTotal = run.class_steps.sparse + run.class_steps.modest + run.class_steps.burst + run.class_steps.sustained;
    if (classTotal !== run.selector.greedy_steps + run.selector.lookback_steps) {
      throw new Error(`seed ${run.seed} class counts do not match policy steps`);
    }
    const effectReason = degenerate
      ? `Degenerate selector fails P. One recovery on every step: ${onePolicy}. Action hash ties always-greedy: ${tiesGreedy}. Action hash ties always-look-back: ${tiesLook}. ΔΦ versus ${better} is ${deltaBetter}.`
      : effect
        ? `Effect path ${progress ? "progress" : "economy"}. ΔΦ versus greedy ${deltaGreedy}, versus look-back ${deltaLook}, versus ${better} ${deltaBetter}.`
        : `Effect size not met. Progress ${progress}. Economy ${economy}. ΔΦ versus greedy ${deltaGreedy}, versus look-back ${deltaLook}, versus ${better} ${deltaBetter}. Floor ${PHI_EFFECT_MIN}.`;
    return {
      seed: run.seed,
      disturbance_profile: run.disturbance_profile,
      better_baseline: better,
      correctness_pass: correctness,
      effect_pass: effect,
      counts_not_higher: countsNotHigher,
      selector: {
        ...armView(run.selector),
        delta_phi_vs_greedy: deltaGreedy,
        delta_phi_vs_look_back: deltaLook,
        delta_phi_vs_baseline: deltaBetter,
      },
      always_greedy: { ...armView(run.greedy), delta_phi_vs_arm: deltaGreedy },
      always_look_back: { ...armView(run.look_back), delta_phi_vs_arm: deltaLook },
      mapping: {
        greedy_steps: run.selector.greedy_steps,
        lookback_steps: run.selector.lookback_steps,
        class_steps: run.class_steps,
        same_policy_everywhere: onePolicy,
        ties_always_greedy: tiesGreedy,
        ties_always_look_back: tiesLook,
        degenerate,
        action_sha256: run.selector.action_sha256,
        greedy_action_sha256: run.greedy.action_sha256,
        look_back_action_sha256: run.look_back.action_sha256,
      },
      log_sha256: run.log_sha256,
      effect_reason: effectReason,
    };
  });

  const C = seeds.every((seed) => seed.correctness_pass)
    ? { pass: true, reason: seeds.map((seed) => `Seed ${seed.seed} final error ${seed.selector.final_error_m} m is within 0.05 m and safety_stops is 0.`).join(" ") }
    : { pass: false, reason: seeds.map((seed) => `Seed ${seed.seed} final error ${seed.selector.final_error_m} m, finite ${seed.selector.finite}, safety_stops ${seed.selector.safety_stops}, correctness ${seed.correctness_pass}.`).join(" ") };
  const P = seeds.every((seed) => seed.effect_pass)
    ? { pass: true, reason: seeds.map((seed) => `Seed ${seed.seed} versus ${seed.better_baseline}. ${seed.effect_reason}`).join(" ") }
    : { pass: false, reason: seeds.map((seed) => `Seed ${seed.seed} versus ${seed.better_baseline}. ${seed.effect_reason}`).join(" ") };
  const profilesHeld = seeds.length === FRESH_SEEDS.length && seeds.every((seed) => seed.disturbance_profile === `seed-${seed.seed}.${FAMILY}`);
  const R = input.replay_match && profilesHeld
    ? { pass: true, reason: `Two measurement builds share SHA-256 ${input.measurement_sha256}. Seeds ${FRESH_SEEDS.join(", ")} each ran ${FAMILY}.` }
    : { pass: false, reason: `Replay match ${input.replay_match}. Profiles ${seeds.map((seed) => seed.disturbance_profile).join(", ") || "none"}.` };
  const countsOk = seeds.every((seed) => seed.counts_not_higher);
  const countDetail = seeds.map((seed) => `Seed ${seed.seed} interventions ${seed.selector.interventions} versus greedy ${seed.always_greedy.interventions} and look-back ${seed.always_look_back.interventions}, safety_stops ${seed.selector.safety_stops} versus greedy ${seed.always_greedy.safety_stops} and look-back ${seed.always_look_back.safety_stops}.`).join(" ");
  const staticOk = input.governance.level4_clean && input.governance.production_unwired && !input.governance.supplement_commit_contains_result;
  const G = countsOk && staticOk
    ? { pass: true, reason: `Torque limit stays 25 Nm. ${countDetail} Level 4 is unchanged. No production route imports the scorer. The supplement commit does not contain the result file.` }
    : { pass: false, reason: `Torque limit stays 25 Nm. Counts not higher ${countsOk}. ${countDetail} Level 4 clean ${input.governance.level4_clean}. Production unwired ${input.governance.production_unwired}. Supplement commit contains result ${input.governance.supplement_commit_contains_result}.` };
  const verdict = C.pass && P.pass && R.pass && G.pass ? "RETAINED" : "REJECTED";
  const degenerate = seeds.some((seed) => seed.mapping.degenerate);
  const settles = verdict === "RETAINED"
    ? `This settles the transfer question for the retained silicon class rule in this simulated robotics setting, on seeds ${FRESH_SEEDS.join(", ")} of ${FAMILY}: Promote passed.`
    : `This settles the transfer question for the retained silicon class rule in this simulated robotics setting, on seeds ${FRESH_SEEDS.join(", ")} of ${FAMILY}: Promote did not pass.`;
  const doesNotSettle = "It does not settle general cross-domain transfer, a live Isaac Lab run, or physical hardware.";
  const page = `${settles} ${doesNotSettle} Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.`;
  return {
    format: "transfer-feature-selected-v1",
    evaluator: RESEARCH_STATUS,
    label: "Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.",
    live_isaac_lab_run: false,
    synthetic: true,
    timestamp: "2026-11-30T23:00:00.000Z",
    hypothesis: input.hypothesis,
    hypothesis_sha256: HYPOTHESIS_SHA256,
    plan_path: PLAN_PATH,
    plan_sha256: PLAN_SHA256,
    plan_commit: PLAN_COMMIT,
    supplement_path: SUPPLEMENT_PATH,
    supplement_sha256: input.supplement_sha256,
    supplement_commit: SUPPLEMENT_COMMIT,
    parameter_sources: {
      from_the_plan: [
        "hypothesis sentence",
        "arms greedy, look-back, and feature-selected",
        "feature rule that extracts logged actions, contact forces, rewards, and intervention flags and does not copy a window schedule",
        "forbidden seeds 9 and 13",
        "Promote(r) = C ∧ P ∧ R ∧ G",
        "torque limit 25 Nm",
      ],
      from_the_supplement: [
        "fresh seeds 109, 113, and 127",
        "profile family lateral-dual-step and the numeric plant schedule",
        "effect size 0.005 and the economy path",
        "feature cuts 0.027, 0.525, and duration tie 40",
        "one-step causal latency",
      ],
    },
    measured_features: {
      latency_steps: LATENCY_STEPS,
      latency: "The decision for step t uses completed steps 0 through t-1 only. Step 0 has an empty history, so it is the sparse class and the recovery is greedy.",
      driving_signals: ["residual_peak_nm of the previous completed step", "full_run_steps of consecutive full-activity residuals ending at t-1"],
      extracted_on_every_step_and_not_the_class_cut: ["contact_force_n", "action_abs_mean_nm", "reward", "tracking_error_m", "intervention_flag"],
      class_rule: "fraction_hat is residual_peak_nm / 7. Below 0.027 is sparse and greedy. Below 0.525 is modest and greedy. At or above 0.525, a completed full run of 40 steps or fewer is burst and look-back, and a longer run is sustained and greedy.",
      does_not_read: "The selector does not read profile names, window names, start_step, end_step, or the ground-truth amplitude schedule.",
    },
    input_hashes: input.input_hashes,
    thresholds: {
      phi_effect_min: PHI_EFFECT_MIN,
      phi_not_worse_tolerance: PHI_NOT_WORSE_TOLERANCE,
      correctness_tolerance_m: CORRECTNESS_TOLERANCE_M,
    },
    profile: { family: FAMILY, seeds: [...FRESH_SEEDS] },
    law: { mode: "torque-aware-damping", kp_applied: 20, kd_applied: 1.5, tau_max_nm: 25, tau_max_status: "unchanged", lookback_window: 8, compensation: "mean" },
    seeds,
    conditions: { C, P, R, G },
    promote: "C ∧ P ∧ R ∧ G",
    verdict,
    degenerate,
    settles,
    does_not_settle: doesNotSettle,
    page_statement: page,
    mapping_summary: {
      degenerate,
      note: degenerate
        ? "At least one seed is degenerate: the selector used one recovery on every step, or its action hash equals a fixed arm. A tie with a fixed arm fails P."
        : "The selector uses both recoveries. Its action hash matches neither fixed arm. The class cut is the measured residual and the completed full-activity run, at a latency of one step.",
    },
    gate: { locked: true, status_line: "LOCKED", met_count: 0, condition_count: 5 },
    measurement_sha256: input.measurement_sha256,
    replay: { command: REPLAY_COMMAND, check: CHECK_COMMAND },
    boundaries: {
      acquisition_gate: "LOCKED, 0 of 5. This is simulation evidence, not a non-synthetic source observation.",
      level4_writes: false,
      production_wiring: false,
      automatic_charging: false,
      phi: false,
      clinical_claims: false,
      clinical_sentence: "Clinical validation and privacy safeguards are essential.",
      power: "needs real board",
      physical_validation: "not yet physically validated",
      single_score: false,
    },
  };
}

export function sealFeatureFixture(report: Record<string, unknown>): { text: string; fixture_sha256: string } {
  const sealed = seal(report, "fixture_sha256");
  return { text: sealed.text, fixture_sha256: sealed.hash };
}

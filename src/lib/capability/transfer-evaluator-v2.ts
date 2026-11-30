/**
 * Read-only scorer for the second silicon-to-robotics transfer test.
 * It reads the frozen prereg and scores a measurement the caller already ran.
 * It does not simulate, does not write a file, and does not import the plant.
 * No production route imports this module.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sealFixture, sha256Text, stableJson } from "./transfer-evaluator";

export const RESEARCH_STATUS = "minimal read-only research implementation" as const;
export const FIXTURE_PATH = "fixtures/capability/transfer-silicon-to-robotics-v2.json";
export const PREREG_PATH = "fixtures/capability/transfer-silicon-to-robotics-v2-prereg.json";
export const REPLAY_COMMAND = "npm run transfer:silicon-robotics-v2";
export const CHECK_COMMAND = "npm run check:transfer-silicon-robotics-v2";
export const EVIDENCE_TIMESTAMP = "2026-11-30T22:10:00.000Z";
export const HYPOTHESIS = "Assign each declared window of the lateral dual-step profile to a retained v0.3 silicon class using the committed fraction and duration ratios, then apply that class's retained strategy: look-back on burst, and greedy on sparse, modest, and sustained.";
export const HYPOTHESIS_SHA256 = "f0e76bbf0bb434c7ee782342cc799447603e7cd5d3d30dea0196739402858bf2";
export const EXPECTED_PREDICTION_SHA256 = "747591b999b5419201c4579fbf758408ea87f70b0e1f50caf11c7b1173e6e3f1";
export const FRESH_SEEDS = [101, 103, 107] as const;
export const FORBIDDEN_SEEDS = [9, 13, 17, 21, 23, 34, 53, 55, 59, 71, 89] as const;
export const PHI_EFFECT_MIN = 0.005;
export const PHI_NOT_WORSE_TOLERANCE = 0;
export const FAMILY = "lateral-dual-step";

const INPUT_PATHS = [
  "fixtures/capability/adaptive-compute-v03.json",
  "fixtures/capability/adaptive-compute-v03-prediction.json",
  "fixtures/capability/adaptive-compute-v03-prereg.json",
  "fixtures/capability/transfer-silicon-to-robotics-v1-prereg.json",
  "fixtures/capability/transfer-silicon-to-robotics-v1.json",
  "fixtures/trajectory/isaaclab-prereg.json",
  "fixtures/trajectory/isaaclab-controller-prereg.json",
  "docs/isaaclab-lookback-diagnosis.md",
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

export type SeedRun = {
  seed: number;
  disturbance_profile: string;
  selector: ArmRun;
  greedy: ArmRun;
  look_back: ArmRun;
};

export type GovernanceFacts = {
  level4_clean: boolean;
  production_unwired: boolean;
  prereg_commit: string;
  prereg_commit_contains_result: boolean;
};

export type Condition = { pass: boolean; reason: string };

type WindowRow = {
  name: string;
  start_step: number;
  end_step: number;
  deterministic_amplitude_nm: number;
  length_steps: number;
  joint: number;
  waveform: string;
  class: string;
  silicon_strategy: string;
  recovery: "greedy" | "look-back";
};

export type FrozenPrereg = {
  hypothesis: string;
  plant: {
    tau_max_nm: number;
    tau_max_status: string;
    kp_applied: number;
    kd_applied: number;
    lookback_window: number;
    compensation_when_selected: string;
    steps: number;
    dt_s: number;
  };
  metrics: { correctness_tolerance_m: number };
  seeds: { fresh: number[] };
  windows: WindowRow[];
  statements: { RETAINED: string; REJECTED: string };
  proof_notes: { RETAINED: string; REJECTED: string };
  relation_text: { STRENGTHENS: string; WEAKENS: string; "LEAVES UNCHANGED": string };
  evidence_timestamp: string;
  raw: Record<string, unknown>;
};

const EXPECTED_WINDOWS: WindowRow[] = [
  { name: "quiet-prefix", start_step: 0, end_step: 56, deterministic_amplitude_nm: 0, length_steps: 56, joint: 1, waveform: "none", class: "sparse", silicon_strategy: "hybrid", recovery: "greedy" },
  { name: "burst-hold", start_step: 56, end_step: 72, deterministic_amplitude_nm: 7, length_steps: 16, joint: 1, waveform: "constant", class: "burst", silicon_strategy: "n4-full-scan", recovery: "look-back" },
  { name: "modest-hold", start_step: 72, end_step: 136, deterministic_amplitude_nm: 0.35, length_steps: 64, joint: 1, waveform: "constant", class: "modest", silicon_strategy: "hybrid", recovery: "greedy" },
  { name: "sustained-hold", start_step: 136, end_step: 200, deterministic_amplitude_nm: 7, length_steps: 64, joint: 1, waveform: "constant", class: "sustained", silicon_strategy: "hybrid", recovery: "greedy" },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function sameNumbers(left: number[], right: number[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function sameWindow(actual: WindowRow, expected: WindowRow): boolean {
  return (Object.keys(expected) as (keyof WindowRow)[]).every((key) => actual[key] === expected[key]);
}

function readPrereg(text: string): FrozenPrereg {
  const value = JSON.parse(text) as unknown;
  if (!isRecord(value)) throw new Error("prereg must be an object");
  for (const key of ["verdict", "fixture_sha256", "measurement_sha256", "seeds_measured"]) {
    if (Object.prototype.hasOwnProperty.call(value, key)) throw new Error(`prereg must not contain ${key}`);
  }
  if (value.locked_before_results !== true || value.results_forbidden_in_this_file !== true) throw new Error("prereg is not locked");
  if (value.hypothesis !== HYPOTHESIS) throw new Error("prereg hypothesis does not match the frozen sentence");
  if (value.hypothesis_sha256 !== HYPOTHESIS_SHA256 || sha256Text(HYPOTHESIS) !== HYPOTHESIS_SHA256) {
    throw new Error("prereg hypothesis hash drifted");
  }
  if (!isRecord(value.plant) || value.plant.tau_max_nm !== 25 || value.plant.tau_max_status !== "unchanged") {
    throw new Error("prereg torque limit is not the unchanged 25 Nm limit");
  }
  if (value.plant.kp_applied !== 20 || value.plant.kd_applied !== 1.5 || value.plant.lookback_window !== 8) {
    throw new Error("prereg plant gains or look-back depth drifted");
  }
  if (value.plant.compensation_when_selected !== "mean") throw new Error("prereg compensation must stay mean");
  if (value.plant.steps !== 200 || value.plant.dt_s !== 0.02) throw new Error("prereg horizon drifted");
  if (!isRecord(value.metrics) || value.metrics.correctness_tolerance_m !== 0.05) throw new Error("correctness tolerance must stay 0.05 m");
  if (!isRecord(value.thresholds) || value.thresholds.phi_effect_min !== PHI_EFFECT_MIN || value.thresholds.phi_not_worse_tolerance !== PHI_NOT_WORSE_TOLERANCE) {
    throw new Error("effect-size thresholds drifted");
  }
  if (!isRecord(value.seeds) || !Array.isArray(value.seeds.fresh) || !sameNumbers(value.seeds.fresh, [...FRESH_SEEDS])) {
    throw new Error("fresh seeds must stay 101, 103, and 107");
  }
  if (!Array.isArray(value.seeds.forbidden_already_used) || !sameNumbers(value.seeds.forbidden_already_used, [...FORBIDDEN_SEEDS])) {
    throw new Error("forbidden seed list drifted");
  }
  if (!isRecord(value.disturbance_profiles) || value.disturbance_profiles.family !== FAMILY) throw new Error("profile family drifted");
  if (!isRecord(value.mapping) || !Array.isArray(value.mapping.windows)) throw new Error("mapping windows are missing");
  const windows: WindowRow[] = value.mapping.windows.map((row): WindowRow => {
    if (!isRecord(row)) throw new Error("window must be an object");
    const recovery = row.recovery;
    if (recovery !== "greedy" && recovery !== "look-back") throw new Error("window recovery must be greedy or look-back");
    return {
      name: String(row.name),
      start_step: Number(row.start_step),
      end_step: Number(row.end_step),
      deterministic_amplitude_nm: Number(row.deterministic_amplitude_nm),
      length_steps: Number(row.length_steps),
      joint: Number(row.joint),
      waveform: String(row.waveform),
      class: String(row.class),
      silicon_strategy: String(row.silicon_strategy),
      recovery,
    };
  });
  if (windows.length !== EXPECTED_WINDOWS.length || windows.some((row, index) => !sameWindow(row, EXPECTED_WINDOWS[index]!))) {
    throw new Error("windows do not match the frozen lateral dual-step schedule");
  }
  if (!isRecord(value.statements) || typeof value.statements.RETAINED !== "string" || typeof value.statements.REJECTED !== "string") {
    throw new Error("prereg statements are missing");
  }
  if (!isRecord(value.proof_notes) || typeof value.proof_notes.RETAINED !== "string" || typeof value.proof_notes.REJECTED !== "string") {
    throw new Error("prereg proof notes are missing");
  }
  if (!isRecord(value.evidence_relation_text)) throw new Error("evidence relation text is missing");
  const relationSource = value.evidence_relation_text;
  const relationText = (key: "STRENGTHENS" | "WEAKENS" | "LEAVES UNCHANGED"): string => {
    const sentence = relationSource[key];
    if (typeof sentence !== "string") throw new Error(`relation text ${key} is missing`);
    return sentence;
  };
  if (value.evidence_timestamp !== EVIDENCE_TIMESTAMP) throw new Error("evidence timestamp drifted");
  return {
    hypothesis: HYPOTHESIS,
    plant: {
      tau_max_nm: 25,
      tau_max_status: "unchanged",
      kp_applied: 20,
      kd_applied: 1.5,
      lookback_window: 8,
      compensation_when_selected: "mean",
      steps: 200,
      dt_s: 0.02,
    },
    metrics: { correctness_tolerance_m: 0.05 },
    seeds: { fresh: [...FRESH_SEEDS] },
    windows,
    statements: { RETAINED: value.statements.RETAINED, REJECTED: value.statements.REJECTED },
    proof_notes: { RETAINED: value.proof_notes.RETAINED, REJECTED: value.proof_notes.REJECTED },
    relation_text: {
      STRENGTHENS: relationText("STRENGTHENS"),
      WEAKENS: relationText("WEAKENS"),
      "LEAVES UNCHANGED": relationText("LEAVES UNCHANGED"),
    },
    evidence_timestamp: EVIDENCE_TIMESTAMP,
    raw: value,
  };
}

export type SiliconFacts = {
  verdict: "RETAINED";
  prediction_sha256: string;
  classes: { sparse: "hybrid"; modest: "hybrid"; burst: "n4-full-scan"; sustained: "hybrid" };
};

export function loadFrozenInputs(root: string): {
  prereg: FrozenPrereg;
  prereg_sha256: string;
  hypothesis_sha256: string;
  silicon: SiliconFacts;
  input_hashes: Record<string, string>;
} {
  const preregText = readFileSync(join(root, PREREG_PATH), "utf8");
  const prereg = readPrereg(preregText);
  const siliconText = readFileSync(join(root, INPUT_PATHS[0]), "utf8");
  const siliconJson = JSON.parse(siliconText) as unknown;
  if (!isRecord(siliconJson) || !isRecord(siliconJson.prediction) || !isRecord(siliconJson.prediction.classes)) {
    throw new Error("silicon fixture is missing the selector classes");
  }
  const classes = siliconJson.prediction.classes;
  const strategy = (name: string) => {
    const row = classes[name];
    if (!isRecord(row) || typeof row.strategy !== "string") throw new Error(`silicon class ${name} is missing`);
    return row.strategy;
  };
  if (siliconJson.verdict !== "RETAINED") throw new Error("silicon selector verdict is not RETAINED");
  if (siliconJson.prediction_sha256 !== EXPECTED_PREDICTION_SHA256) throw new Error("silicon prediction hash drifted");
  if (strategy("sparse") !== "hybrid" || strategy("modest") !== "hybrid" || strategy("burst") !== "n4-full-scan" || strategy("sustained") !== "hybrid") {
    throw new Error("silicon class rule is not n4-full-scan on burst and hybrid otherwise");
  }
  const predictionText = readFileSync(join(root, INPUT_PATHS[1]), "utf8");
  if (sha256Text(predictionText) !== EXPECTED_PREDICTION_SHA256) throw new Error("prediction file hash drifted");
  const input_hashes: Record<string, string> = {};
  for (const rel of INPUT_PATHS) input_hashes[rel] = sha256Text(readFileSync(join(root, rel), "utf8"));
  return {
    prereg,
    prereg_sha256: sha256Text(preregText),
    hypothesis_sha256: HYPOTHESIS_SHA256,
    silicon: {
      verdict: "RETAINED",
      prediction_sha256: EXPECTED_PREDICTION_SHA256,
      classes: { sparse: "hybrid", modest: "hybrid", burst: "n4-full-scan", sustained: "hybrid" },
    },
    input_hashes,
  };
}

export function chooseRecovery(prereg: FrozenPrereg, frame: number): "greedy" | "look-back" {
  const row = prereg.windows.find((window) => frame >= window.start_step && frame < window.end_step);
  if (!row) throw new Error(`step ${frame} is outside the frozen windows`);
  return row.recovery;
}

export function constantHolds(prereg: FrozenPrereg): { start_step: number; end_step: number; joint: number; amplitude_nm: number }[] {
  return prereg.windows
    .filter((window) => window.waveform === "constant" && window.name !== "burst-hold")
    .map((window) => ({
      start_step: window.start_step,
      end_step: window.end_step,
      joint: window.joint,
      amplitude_nm: window.deterministic_amplitude_nm,
    }));
}

const r4 = (n: number) => Number(n.toFixed(4));

export function hashMeasurement(runs: SeedRun[]): string {
  return sha256Text(canonicalJson(runs));
}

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

function correctnessNotWorse(selectorDistance: number, armDistance: number, tolerance: number): boolean {
  if (armDistance <= tolerance) return selectorDistance <= tolerance;
  return selectorDistance <= armDistance;
}

function armView(arm: ArmRun, deltaPhi: number | null) {
  return {
    final_error_m: arm.final_distance_m,
    phi: arm.phi,
    delta_phi: deltaPhi,
    interventions: arm.intervention_count,
    safety_stops: arm.safety_stop_count,
    mtbi_seconds: arm.mtbi_seconds,
    distance_correct: arm.distance_correct,
    cumulative_reward: arm.cumulative_reward,
    action_sha256: arm.action_sha256,
    finite: arm.finite,
  };
}

export function scoreTransfer(input: {
  prereg: FrozenPrereg;
  prereg_sha256: string;
  hypothesis_sha256: string;
  prereg_commit: string;
  silicon: SiliconFacts;
  input_hashes: Record<string, string>;
  runs: SeedRun[];
  measurement_sha256: string;
  replay_match: boolean;
  governance: GovernanceFacts;
  law: { kp_applied: number; kd_applied: number; tau_max_nm: number };
}): Record<string, unknown> {
  if (input.law.kp_applied !== 20 || input.law.kd_applied !== 1.5 || input.law.tau_max_nm !== 25) {
    throw new Error("applied law does not match the frozen plant");
  }
  if (input.runs.map((run) => run.seed).join(",") !== FRESH_SEEDS.join(",")) throw new Error("scored seeds are not 101, 103, then 107");
  const burstSteps = input.prereg.windows.filter((row) => row.recovery === "look-back").reduce((sum, row) => sum + row.length_steps, 0);
  const greedySteps = input.prereg.plant.steps - burstSteps;
  if (burstSteps !== 16 || greedySteps !== 184) throw new Error("frozen step counts drifted");

  const seeds = input.runs.map((run) => {
    if (FORBIDDEN_SEEDS.includes(run.seed as (typeof FORBIDDEN_SEEDS)[number])) throw new Error(`forbidden seed ${run.seed} was scored`);
    if (run.disturbance_profile !== `seed-${run.seed}.${FAMILY}`) throw new Error(`profile for seed ${run.seed} drifted`);
    if (run.selector.lookback_steps !== burstSteps || run.selector.greedy_steps !== greedySteps) {
      throw new Error(`seed ${run.seed} did not apply the frozen window map`);
    }
    const tolerance = input.prereg.metrics.correctness_tolerance_m;
    const deltaGreedy = r4(run.selector.phi - run.greedy.phi);
    const deltaLook = r4(run.selector.phi - run.look_back.phi);
    const better = betterFixed(run.greedy, run.look_back);
    const deltaBetter = better === "greedy" ? deltaGreedy : deltaLook;
    const progress = deltaGreedy >= PHI_EFFECT_MIN && deltaLook >= PHI_EFFECT_MIN && deltaBetter >= PHI_EFFECT_MIN;
    const economy = run.selector.intervention_count < run.greedy.intervention_count
      && run.selector.intervention_count < run.look_back.intervention_count
      && run.selector.safety_stop_count < run.greedy.safety_stop_count
      && run.selector.safety_stop_count < run.look_back.safety_stop_count
      && deltaGreedy >= -PHI_NOT_WORSE_TOLERANCE
      && deltaLook >= -PHI_NOT_WORSE_TOLERANCE;
    const correctnessNotWorseThanEither = correctnessNotWorse(run.selector.final_distance_m, run.greedy.final_distance_m, tolerance)
      && correctnessNotWorse(run.selector.final_distance_m, run.look_back.final_distance_m, tolerance);
    const safetyNotWorse = run.selector.intervention_count <= run.greedy.intervention_count
      && run.selector.intervention_count <= run.look_back.intervention_count
      && run.selector.safety_stop_count <= run.greedy.safety_stop_count
      && run.selector.safety_stop_count <= run.look_back.safety_stop_count;
    const performance_pass = correctnessNotWorseThanEither && safetyNotWorse && (progress || economy);
    const performance_path = progress ? "progress" : economy ? "economy" : "none";
    const correctness_pass = run.selector.finite && run.selector.final_distance_m <= tolerance && run.selector.safety_stop_count === 0;
    const policies_used = [
      ...(run.selector.greedy_steps > 0 ? ["greedy"] : []),
      ...(run.selector.lookback_steps > 0 ? ["look-back"] : []),
    ];
    const performance_reason = performance_pass
      ? `Path ${performance_path}. ΔΦ versus greedy ${deltaGreedy}, versus look-back ${deltaLook}, versus ${better} ${deltaBetter}. Interventions ${run.selector.intervention_count} versus greedy ${run.greedy.intervention_count} and look-back ${run.look_back.intervention_count}. Safety stops ${run.selector.safety_stop_count} versus greedy ${run.greedy.safety_stop_count} and look-back ${run.look_back.safety_stop_count}.`
      : `No path passed. Progress ${progress}. Economy ${economy}. Correctness not worse ${correctnessNotWorseThanEither}. Safety not worse ${safetyNotWorse}. ΔΦ versus greedy ${deltaGreedy}, versus look-back ${deltaLook}, versus ${better} ${deltaBetter}. Effect floor ${PHI_EFFECT_MIN}. Tolerance ${PHI_NOT_WORSE_TOLERANCE}. Interventions ${run.selector.intervention_count} versus ${run.greedy.intervention_count} and ${run.look_back.intervention_count}. Safety stops ${run.selector.safety_stop_count} versus ${run.greedy.safety_stop_count} and ${run.look_back.safety_stop_count}.`;
    return {
      seed: run.seed,
      disturbance_profile: run.disturbance_profile,
      better_baseline: better,
      performance_pass,
      performance_path,
      correctness_pass,
      correctness_not_worse: correctnessNotWorseThanEither,
      safety_not_worse: safetyNotWorse,
      safety_stop_not_increased: run.selector.safety_stop_count <= run.greedy.safety_stop_count && run.selector.safety_stop_count <= run.look_back.safety_stop_count,
      selector: {
        ...armView(run.selector, deltaBetter),
        delta_phi_vs_greedy: deltaGreedy,
        delta_phi_vs_look_back: deltaLook,
        delta_phi_vs_baseline: deltaBetter,
        lookback_steps: run.selector.lookback_steps,
        greedy_steps: run.selector.greedy_steps,
      },
      always_greedy: armView(run.greedy, deltaGreedy),
      always_look_back: armView(run.look_back, deltaLook),
      mapping: {
        policies_used,
        lookback_steps: run.selector.lookback_steps,
        greedy_steps: run.selector.greedy_steps,
        same_policy_everywhere: policies_used.length < 2,
        ties_always_greedy: run.selector.action_sha256 === run.greedy.action_sha256,
        ties_always_look_back: run.selector.action_sha256 === run.look_back.action_sha256,
        action_sha256: run.selector.action_sha256,
      },
      performance_reason,
    };
  });

  const C: Condition = seeds.every((seed) => seed.correctness_pass)
    ? { pass: true, reason: seeds.map((seed) => `Seed ${seed.seed} final error ${seed.selector.final_error_m} m is within 0.05 m and safety_stops is ${seed.selector.safety_stops}.`).join(" ") }
    : { pass: false, reason: seeds.map((seed) => `Seed ${seed.seed} final error ${seed.selector.final_error_m} m, finite ${seed.selector.finite}, safety_stops ${seed.selector.safety_stops}, correctness ${seed.correctness_pass}.`).join(" ") };

  const P: Condition = seeds.every((seed) => seed.performance_pass)
    ? { pass: true, reason: seeds.map((seed) => `Seed ${seed.seed} clears the effect size against ${seed.better_baseline}. ${seed.performance_reason}`).join(" ") }
    : { pass: false, reason: seeds.map((seed) => `Seed ${seed.seed} versus ${seed.better_baseline}: ${seed.performance_reason}`).join(" ") };

  const mapHeld = input.replay_match && seeds.length === FRESH_SEEDS.length && seeds.every((seed) => seed.mapping.lookback_steps === 16 && seed.mapping.greedy_steps === 184 && seed.disturbance_profile.endsWith(`.${FAMILY}`));
  const R: Condition = mapHeld
    ? { pass: true, reason: `Two measurement builds share SHA-256 ${input.measurement_sha256}. Seeds ${FRESH_SEEDS.join(", ")} each ran ${FAMILY} with 16 look-back steps and 184 greedy steps.` }
    : { pass: false, reason: `Replay match ${input.replay_match}. Scored profiles ${seeds.map((seed) => seed.disturbance_profile).join(", ") || "none"}.` };

  const torqueOk = input.law.tau_max_nm === 25 && input.prereg.plant.tau_max_status === "unchanged";
  const safetyOk = seeds.every((seed) => seed.safety_stop_not_increased);
  const staticOk = input.governance.level4_clean && input.governance.production_unwired && !input.governance.prereg_commit_contains_result && /^[0-9a-f]{40}$/.test(input.governance.prereg_commit);
  const G: Condition = torqueOk && safetyOk && staticOk
    ? { pass: true, reason: `Torque limit stays 25 Nm. Selector safety_stops do not exceed either fixed policy. Level 4 is unchanged. No production route imports the transfer evaluator. Prereg commit ${input.governance.prereg_commit} does not contain the result file.` }
    : { pass: false, reason: `Torque unchanged ${torqueOk}. Safety not increased versus either arm ${safetyOk}. Level 4 clean ${input.governance.level4_clean}. Production unwired ${input.governance.production_unwired}. Prereg commit contains result ${input.governance.prereg_commit_contains_result}.` };

  const verdict = C.pass && P.pass && R.pass && G.pass ? "RETAINED" : "REJECTED";
  const safetyIncreased = seeds.some((seed) => !seed.safety_stop_not_increased);
  const relation = verdict === "RETAINED"
    ? "STRENGTHENS"
    : !C.pass || !P.pass || safetyIncreased
      ? "WEAKENS"
      : "LEAVES UNCHANGED";
  const samePolicy = seeds.every((seed) => seed.mapping.same_policy_everywhere);
  const ties = seeds.some((seed) => seed.mapping.ties_always_greedy || seed.mapping.ties_always_look_back);
  const mapping_note = samePolicy
    ? "The mapping selects one recovery strategy on every step, so it is degenerate."
    : ties
      ? "The selector action hash matches a fixed arm, so the prior ties that baseline."
      : "The mapping selects look-back on the 16-step burst hold and greedy on the quiet prefix, the modest hold, and the sustained hold. The action hash matches neither fixed arm.";

  return {
    format: "transfer-silicon-to-robotics-v2",
    evaluator: RESEARCH_STATUS,
    label: "Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.",
    live_isaac_lab_run: false,
    synthetic: true,
    timestamp: input.prereg.evidence_timestamp,
    timestamp_basis: "Fixed evidence epoch for transfer-silicon-to-robotics-v2. Replay writes this same value. It is not a wall clock.",
    hypothesis: HYPOTHESIS,
    hypothesis_sha256: input.hypothesis_sha256,
    prereg_path: PREREG_PATH,
    prereg_sha256: input.prereg_sha256,
    prereg_commit: input.prereg_commit,
    silicon: input.silicon,
    input_hashes: input.input_hashes,
    thresholds: {
      phi_effect_min: PHI_EFFECT_MIN,
      phi_not_worse_tolerance: PHI_NOT_WORSE_TOLERANCE,
      correctness_tolerance_m: 0.05,
    },
    profile: {
      family: FAMILY,
      seeds: [...FRESH_SEEDS],
      windows: input.prereg.windows,
    },
    law: {
      mode: "torque-aware-damping",
      kp_applied: input.law.kp_applied,
      kd_applied: input.law.kd_applied,
      tau_max_nm: input.law.tau_max_nm,
      tau_max_status: "unchanged",
      lookback_window: 8,
      compensation: "mean",
    },
    seeds,
    conditions: { C, P, R, G },
    promote: "C ∧ P ∧ R ∧ G",
    verdict,
    page_statement: input.prereg.statements[verdict],
    proof_note: input.prereg.proof_notes[verdict],
    v1_evidence_relation: relation,
    v1_evidence_relation_reason: input.prereg.relation_text[relation],
    mapping_summary: {
      same_policy_everywhere: samePolicy,
      ties_a_fixed_baseline: ties,
      meaningful: !samePolicy && !ties,
      lookback_steps: burstSteps,
      greedy_steps: greedySteps,
      note: mapping_note,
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
      note: "One second transfer test in simulation. Capabilities stay separate and are not combined into a single score. SystemModel, CounterfactualEngine, ExperimentPlanner, and ExperienceGraph stay proposed and are not yet implemented.",
    },
  };
}

export function sealTransferFixture(report: Record<string, unknown>): { text: string; fixture_sha256: string } {
  return sealFixture(report);
}

export { stableJson, sha256Text };

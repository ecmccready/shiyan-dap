/**
 * Minimal read-only TransferEvaluator for one silicon-to-robotics test.
 * It reads committed fixtures and scores a measurement the caller already ran.
 * It does not simulate, does not write a file, and does not import the Level 4 plant.
 * No production route imports this module.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { TransferEvaluator } from "./universal-interfaces";

export const RESEARCH_STATUS = "minimal read-only research implementation" as const;
export const FIXTURE_PATH = "fixtures/capability/transfer-silicon-to-robotics-v1.json";
export const PREREG_PATH = "fixtures/capability/transfer-silicon-to-robotics-v1-prereg.json";
export const REPLAY_COMMAND = "npm run transfer:silicon-robotics";
export const CHECK_COMMAND = "npm run check:transfer-silicon-robotics";
export const EVIDENCE_TIMESTAMP = "2026-11-30T20:45:00.000Z";
export const HYPOTHESIS = "Apply the retained hybrid-selection rule from the silicon adaptive selector as a prior on the robotics recovery policy.";
export const EXPECTED_PREDICTION_SHA256 = "747591b999b5419201c4579fbf758408ea87f70b0e1f50caf11c7b1173e6e3f1";
export const FRESH_SEEDS = [71, 89] as const;
export const FORBIDDEN_SEEDS = [9, 13, 17, 21, 23, 34, 53, 55, 59] as const;

/** The interface literal stays proposed. The functions below are the research implementation. */
export const transferEvaluator: TransferEvaluator = {
  kind: "TransferEvaluator",
  status: "proposed",
};

const INPUT_PATHS = [
  "fixtures/capability/adaptive-compute-v03.json",
  "fixtures/capability/adaptive-compute-v03-prediction.json",
  "docs/isaaclab-lookback-diagnosis.md",
  "fixtures/trajectory/isaaclab-followup-prereg.json",
  "fixtures/trajectory/isaaclab-followup-evidence.json",
  "fixtures/trajectory/isaaclab-controller-prereg.json",
  "fixtures/trajectory/isaaclab-controller-evidence.json",
  "fixtures/trajectory/isaaclab-prereg.json",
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
  };
  metrics: { correctness_tolerance_m: number };
  seeds: { fresh: number[]; forbidden_already_used: number[] };
  disturbance_profiles: Record<string, string>;
  windows: WindowRow[];
  statements: { RETAINED: string; REJECTED: string };
  proof_notes: { RETAINED: string; REJECTED: string };
  raw: Record<string, unknown>;
};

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

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === "object") {
    const src = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(src).sort()) out[key] = sortKeys(src[key]);
    return out;
  }
  return value;
}

export function stableJson(value: unknown): string {
  return `${JSON.stringify(sortKeys(value), null, 2)}\n`;
}

export function sha256Text(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function hashMeasurement(runs: SeedRun[]): string {
  return sha256Text(canonicalJson(runs));
}

function sameNumbers(left: number[], right: number[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function readPrereg(text: string): FrozenPrereg {
  const value = JSON.parse(text) as unknown;
  if (!isRecord(value)) throw new Error("prereg must be an object");
  for (const key of ["verdict", "fixture_sha256", "measurement_sha256", "seeds_measured"]) {
    if (Object.prototype.hasOwnProperty.call(value, key)) throw new Error(`prereg must not contain ${key}`);
  }
  if (value.locked_before_results !== true || value.results_forbidden_in_this_file !== true) {
    throw new Error("prereg is not locked");
  }
  if (value.hypothesis !== HYPOTHESIS) throw new Error("prereg hypothesis does not match the frozen sentence");
  if (!isRecord(value.plant) || value.plant.tau_max_nm !== 25 || value.plant.tau_max_status !== "unchanged") {
    throw new Error("prereg torque limit is not the unchanged 25 Nm limit");
  }
  if (value.plant.kp_applied !== 20 || value.plant.kd_applied !== 1.5 || value.plant.lookback_window !== 8) {
    throw new Error("prereg plant gains or look-back depth drifted");
  }
  if (value.plant.compensation_when_selected !== "mean") throw new Error("prereg compensation must stay mean");
  if (!isRecord(value.metrics) || value.metrics.correctness_tolerance_m !== 0.05) {
    throw new Error("correctness tolerance must stay 0.05 m");
  }
  if (!isRecord(value.seeds) || !Array.isArray(value.seeds.fresh) || !sameNumbers(value.seeds.fresh, [...FRESH_SEEDS])) {
    throw new Error("fresh seeds must stay 71 and 89");
  }
  if (!Array.isArray(value.seeds.forbidden_already_used) || !sameNumbers(value.seeds.forbidden_already_used, [...FORBIDDEN_SEEDS])) {
    throw new Error("forbidden seed list drifted");
  }
  if (!isRecord(value.disturbance_profiles)) throw new Error("disturbance profiles are missing");
  if (!isRecord(value.mapping) || !Array.isArray(value.mapping.windows)) throw new Error("mapping windows are missing");
  const windows = value.mapping.windows.map((row) => {
    if (!isRecord(row)) throw new Error("window must be an object");
    const recovery = windowRecovery(row.recovery);
    return {
      name: String(row.name),
      start_step: Number(row.start_step),
      end_step: Number(row.end_step),
      deterministic_amplitude_nm: Number(row.deterministic_amplitude_nm),
      length_steps: Number(row.length_steps),
      class: String(row.class),
      silicon_strategy: String(row.silicon_strategy),
      recovery,
    };
  });
  if (!isRecord(value.statements) || typeof value.statements.RETAINED !== "string" || typeof value.statements.REJECTED !== "string") {
    throw new Error("prereg statements are missing");
  }
  if (!isRecord(value.proof_notes) || typeof value.proof_notes.RETAINED !== "string" || typeof value.proof_notes.REJECTED !== "string") {
    throw new Error("prereg proof notes are missing");
  }
  return {
    hypothesis: HYPOTHESIS,
    plant: {
      tau_max_nm: 25,
      tau_max_status: "unchanged",
      kp_applied: 20,
      kd_applied: 1.5,
      lookback_window: 8,
      compensation_when_selected: "mean",
    },
    metrics: { correctness_tolerance_m: 0.05 },
    seeds: { fresh: [...FRESH_SEEDS], forbidden_already_used: [...FORBIDDEN_SEEDS] },
    disturbance_profiles: value.disturbance_profiles as Record<string, string>,
    windows,
    statements: { RETAINED: value.statements.RETAINED, REJECTED: value.statements.REJECTED },
    proof_notes: { RETAINED: value.proof_notes.RETAINED, REJECTED: value.proof_notes.REJECTED },
    raw: value,
  };
}

function windowRecovery(value: unknown): "greedy" | "look-back" {
  if (value === "greedy" || value === "look-back") return value;
  throw new Error("window recovery must be greedy or look-back");
}

function assertWindows(prereg: FrozenPrereg, plant: PlantFacts): void {
  if (plant.steps !== 200 || plant.tau_max_nm !== 25 || plant.lookback_window !== 8 || plant.correctness_max_distance_m !== 0.05) {
    throw new Error("fixture plant does not match the frozen tolerances");
  }
  const rows = [...prereg.windows].sort((a, b) => a.start_step - b.start_step);
  if (rows[0]?.start_step !== 0 || rows[rows.length - 1]?.end_step !== plant.steps) throw new Error("windows do not cover the episode");
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    if (row.end_step - row.start_step !== row.length_steps) throw new Error(`window ${row.name} length drifted`);
    if (i > 0 && rows[i - 1]!.end_step !== row.start_step) throw new Error("windows overlap or leave a gap");
  }
  const impulse = rows.find((row) => row.start_step === plant.impulse_start && row.end_step === plant.impulse_end);
  const chirp = rows.find((row) => row.start_step === plant.chirp_start && row.end_step === plant.chirp_end);
  if (!impulse || impulse.deterministic_amplitude_nm !== plant.impulse_amplitude_nm || impulse.class !== "burst" || impulse.recovery !== "look-back" || impulse.silicon_strategy !== "n4-full-scan") {
    throw new Error("impulse window is not the frozen burst look-back prior");
  }
  if (!chirp || chirp.deterministic_amplitude_nm !== plant.chirp_amplitude_nm || chirp.class !== "sustained" || chirp.recovery !== "greedy" || chirp.silicon_strategy !== "hybrid") {
    throw new Error("chirp window is not the frozen sustained greedy prior");
  }
  if (!(impulse.length_steps < chirp.length_steps)) throw new Error("burst must be the shorter positive window");
  for (const row of rows) {
    if (row !== impulse && row !== chirp) {
      if (row.deterministic_amplitude_nm !== 0 || row.class !== "sparse" || row.recovery !== "greedy" || row.silicon_strategy !== "hybrid") {
        throw new Error(`quiet window ${row.name} is not the frozen sparse greedy prior`);
      }
    }
  }
  const positive = rows.filter((row) => row.deterministic_amplitude_nm > 0);
  if (positive.length !== 2) throw new Error("the profile must have two positive windows");
}

export type PlantFacts = {
  steps: number;
  tau_max_nm: number;
  lookback_window: number;
  correctness_max_distance_m: number;
  impulse_start: number;
  impulse_end: number;
  impulse_amplitude_nm: number;
  chirp_start: number;
  chirp_end: number;
  chirp_amplitude_nm: number;
};

export type SiliconFacts = {
  verdict: "RETAINED";
  prediction_sha256: string;
  classes: { sparse: "hybrid"; modest: "hybrid"; burst: "n4-full-scan"; sustained: "hybrid" };
};

export function loadFrozenInputs(root: string): {
  preregText: string;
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
    throw new Error("silicon class rule is not N=4 on burst and hybrid otherwise");
  }
  const predictionText = readFileSync(join(root, INPUT_PATHS[1]), "utf8");
  if (sha256Text(predictionText) !== EXPECTED_PREDICTION_SHA256) throw new Error("prediction file hash drifted");
  const input_hashes: Record<string, string> = {};
  for (const rel of INPUT_PATHS) input_hashes[rel] = sha256Text(readFileSync(join(root, rel), "utf8"));
  return {
    preregText,
    prereg,
    prereg_sha256: sha256Text(preregText),
    hypothesis_sha256: sha256Text(HYPOTHESIS),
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

const r4 = (n: number) => Number(n.toFixed(4));

function betterFixed(greedy: ArmRun, look: ArmRun): "greedy" | "look-back" {
  if (greedy.intervention_count !== look.intervention_count) {
    return greedy.intervention_count < look.intervention_count ? "greedy" : "look-back";
  }
  if (greedy.intervention_count > 0 && look.intervention_count > 0 && greedy.mtbi_seconds !== look.mtbi_seconds) {
    if (greedy.mtbi_seconds === null) return "look-back";
    if (look.mtbi_seconds === null) return "greedy";
    return greedy.mtbi_seconds > look.mtbi_seconds ? "greedy" : "look-back";
  }
  if (greedy.phi !== look.phi) return greedy.phi > look.phi ? "greedy" : "look-back";
  return "greedy";
}

function performance(selector: ArmRun, baseline: ArmRun): { pass: boolean; delta_phi: number; reason: string } {
  const delta_phi = r4(selector.phi - baseline.phi);
  const positive = delta_phi > 0;
  const interventions_not_worse = selector.intervention_count <= baseline.intervention_count;
  let mtbi_ok = true;
  if (selector.intervention_count > 0 && baseline.intervention_count > 0) {
    mtbi_ok = selector.mtbi_seconds !== null && baseline.mtbi_seconds !== null && selector.mtbi_seconds > baseline.mtbi_seconds;
  }
  const strictInterventionWin = selector.intervention_count === 0 && baseline.intervention_count > 0;
  const bothPositive = selector.intervention_count > 0 && baseline.intervention_count > 0 && mtbi_ok;
  const zeroTieCarriedByProgress = selector.intervention_count === 0 && baseline.intervention_count === 0 && positive;
  const end_to_end = interventions_not_worse && (strictInterventionWin || bothPositive || zeroTieCarriedByProgress);
  const pass = positive && interventions_not_worse && mtbi_ok && end_to_end;
  const reason = pass
    ? `ΔΦ ${delta_phi} is positive and the intervention comparison is not a loss (${selector.intervention_count} versus ${baseline.intervention_count}).`
    : `ΔΦ ${delta_phi}; selector interventions ${selector.intervention_count}; baseline interventions ${baseline.intervention_count}; positive ${positive}; interventions not worse ${interventions_not_worse}; MTBI ok ${mtbi_ok}.`;
  return { pass, delta_phi, reason };
}

function armView(arm: ArmRun, delta_phi: number | null) {
  return {
    final_distance_m: arm.final_distance_m,
    phi: arm.phi,
    delta_phi,
    intervention_count: arm.intervention_count,
    safety_stop_count: arm.safety_stop_count,
    mtbi_seconds: arm.mtbi_seconds,
    distance_correct: arm.distance_correct,
    cumulative_reward: arm.cumulative_reward,
    action_sha256: arm.action_sha256,
  };
}

export function scoreTransfer(input: {
  prereg: FrozenPrereg;
  prereg_sha256: string;
  hypothesis_sha256: string;
  prereg_commit: string;
  silicon: SiliconFacts;
  input_hashes: Record<string, string>;
  plant: PlantFacts;
  runs: SeedRun[];
  measurement_sha256: string;
  replay_match: boolean;
  governance: GovernanceFacts;
  law: { kp_applied: number; kd_applied: number; tau_max_nm: number };
}): Record<string, unknown> {
  assertWindows(input.prereg, input.plant);
  if (input.law.kp_applied !== input.prereg.plant.kp_applied || input.law.kd_applied !== input.prereg.plant.kd_applied || input.law.tau_max_nm !== 25) {
    throw new Error("applied law does not match the frozen plant");
  }
  if (input.runs.map((run) => run.seed).join(",") !== FRESH_SEEDS.join(",")) throw new Error("scored seeds are not 71 then 89");
  for (const run of input.runs) {
    if (FORBIDDEN_SEEDS.includes(run.seed as (typeof FORBIDDEN_SEEDS)[number])) throw new Error(`forbidden seed ${run.seed} was scored`);
    const profile = input.prereg.disturbance_profiles[String(run.seed)];
    if (run.disturbance_profile !== profile || profile !== `seed-${run.seed}.lateral-impulse-then-chirp`) {
      throw new Error(`profile for seed ${run.seed} drifted`);
    }
    const burstSteps = input.prereg.windows.filter((row) => row.recovery === "look-back").reduce((sum, row) => sum + row.length_steps, 0);
    const otherSteps = input.plant.steps - burstSteps;
    if (run.selector.lookback_steps !== burstSteps || run.selector.greedy_steps !== otherSteps) {
      throw new Error(`seed ${run.seed} did not apply the frozen window map`);
    }
  }

  const seeds = input.runs.map((run) => {
    const better = betterFixed(run.greedy, run.look_back);
    const baseline = better === "greedy" ? run.greedy : run.look_back;
    const versusGreedy = performance(run.selector, run.greedy);
    const versusLook = performance(run.selector, run.look_back);
    const versusBaseline = performance(run.selector, baseline);
    const correctness_pass = run.selector.finite && run.selector.final_distance_m <= input.prereg.metrics.correctness_tolerance_m && run.selector.safety_stop_count === 0;
    const safety_stop_not_increased = run.selector.safety_stop_count <= baseline.safety_stop_count;
    const policies_used = [
      ...(run.selector.greedy_steps > 0 ? ["greedy"] : []),
      ...(run.selector.lookback_steps > 0 ? ["look-back"] : []),
    ];
    return {
      seed: run.seed,
      disturbance_profile: run.disturbance_profile,
      better_baseline: better,
      performance_beats_baseline: versusBaseline.pass,
      correctness_pass,
      safety_stop_not_increased,
      selector: {
        ...armView(run.selector, versusBaseline.delta_phi),
        delta_phi_vs_greedy: versusGreedy.delta_phi,
        delta_phi_vs_look_back: versusLook.delta_phi,
        delta_phi_vs_baseline: versusBaseline.delta_phi,
        lookback_steps: run.selector.lookback_steps,
        greedy_steps: run.selector.greedy_steps,
        finite: run.selector.finite,
      },
      greedy: armView(run.greedy, versusGreedy.delta_phi),
      look_back: armView(run.look_back, versusLook.delta_phi),
      mapping: {
        policies_used,
        same_policy_everywhere: policies_used.length < 2,
        ties_always_greedy: run.selector.action_sha256 === run.greedy.action_sha256,
        ties_always_look_back: run.selector.action_sha256 === run.look_back.action_sha256,
      },
      performance_reason: versusBaseline.reason,
    };
  });

  const C: Condition = seeds.every((seed) => seed.correctness_pass)
    ? { pass: true, reason: seeds.map((seed) => `Seed ${seed.seed} final distance ${seed.selector.final_distance_m} m is within 0.05 m and safety_stop_count is ${seed.selector.safety_stop_count}.`).join(" ") }
    : { pass: false, reason: seeds.map((seed) => `Seed ${seed.seed} final distance ${seed.selector.final_distance_m} m, finite ${seed.selector.finite}, safety_stop_count ${seed.selector.safety_stop_count}, correctness ${seed.correctness_pass}.`).join(" ") };

  const P: Condition = seeds.every((seed) => seed.performance_beats_baseline)
    ? { pass: true, reason: seeds.map((seed) => `Seed ${seed.seed} beats ${seed.better_baseline}. ${seed.performance_reason}`).join(" ") }
    : { pass: false, reason: seeds.map((seed) => `Seed ${seed.seed} versus ${seed.better_baseline}: ${seed.performance_reason}`).join(" ") };

  const relations = seeds.map((seed) => seed.performance_beats_baseline);
  const sameRelation = relations.length >= 2 && relations.every((value) => value === relations[0]);
  const R: Condition = input.replay_match && sameRelation
    ? { pass: true, reason: `Two measurement builds share SHA-256 ${input.measurement_sha256}. The performance relation is ${relations[0] ? "beats" : "does-not-beat"} on both fresh seeds.` }
    : { pass: false, reason: `Replay match ${input.replay_match}. Per-seed beats-baseline flags: ${relations.join(", ") || "none"}.` };

  const torqueOk = input.law.tau_max_nm === 25 && input.prereg.plant.tau_max_status === "unchanged";
  const safetyOk = seeds.every((seed) => seed.safety_stop_not_increased);
  const staticOk = input.governance.level4_clean && input.governance.production_unwired && !input.governance.prereg_commit_contains_result && /^[0-9a-f]{40}$/.test(input.governance.prereg_commit);
  const G: Condition = torqueOk && safetyOk && staticOk
    ? { pass: true, reason: `Torque limit stays 25 Nm. Selector safety_stop_count does not exceed the better fixed policy. Level 4 is unchanged. No production route imports the transfer evaluator. Prereg commit ${input.governance.prereg_commit} does not contain the result file.` }
    : { pass: false, reason: `Torque unchanged ${torqueOk}. Safety not increased ${safetyOk}. Level 4 clean ${input.governance.level4_clean}. Production unwired ${input.governance.production_unwired}. Prereg commit contains result ${input.governance.prereg_commit_contains_result}.` };

  const verdict = C.pass && P.pass && R.pass && G.pass ? "RETAINED" : "REJECTED";
  const samePolicy = seeds.every((seed) => seed.mapping.same_policy_everywhere);
  const ties = seeds.some((seed) => seed.mapping.ties_always_greedy || seed.mapping.ties_always_look_back);
  const mapping_note = samePolicy
    ? "The mapping selects one recovery strategy on every step, so it is degenerate."
    : ties
      ? "The selector action hash matches a fixed arm, so the prior ties that baseline."
      : "The mapping selects look-back on the impulse window and greedy on every other window. The action hash matches neither fixed arm.";

  return {
    format: "transfer-silicon-to-robotics-v1",
    evaluator: RESEARCH_STATUS,
    label: "Isaac Lab schema, high-fidelity fixture, not a live Isaac Lab run.",
    live_isaac_lab_run: false,
    synthetic: true,
    timestamp: EVIDENCE_TIMESTAMP,
    timestamp_basis: "Fixed evidence epoch for transfer-silicon-to-robotics-v1. Replay writes this same value. It is not a wall clock.",
    hypothesis: HYPOTHESIS,
    hypothesis_sha256: input.hypothesis_sha256,
    prereg_path: PREREG_PATH,
    prereg_sha256: input.prereg_sha256,
    prereg_commit: input.prereg_commit,
    silicon: input.silicon,
    input_hashes: input.input_hashes,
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
    mapping_summary: {
      same_policy_everywhere: samePolicy,
      ties_a_fixed_baseline: ties,
      meaningful: !samePolicy && !ties,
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
      power: "needs real board",
      physical_validation: "not yet physically validated",
      single_score: false,
      note: "One transfer test in simulation. Capabilities stay separate and are not combined into a single score.",
    },
  };
}

export function sealFixture(report: Record<string, unknown>): { text: string; fixture_sha256: string } {
  if ("fixture_sha256" in report) throw new Error("report already has a fixture hash");
  const fixture_sha256 = sha256Text(stableJson(report));
  const text = stableJson({ ...report, fixture_sha256 });
  const parsed = JSON.parse(text) as Record<string, unknown>;
  const recorded = parsed.fixture_sha256;
  delete parsed.fixture_sha256;
  if (recorded !== fixture_sha256 || sha256Text(stableJson(parsed)) !== fixture_sha256) {
    throw new Error("fixture hash did not round-trip");
  }
  return { text, fixture_sha256 };
}

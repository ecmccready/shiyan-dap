/**
 * Loads and schema-checks the committed fixtures the engine is allowed to read.
 * The v2 transfer fixture is optional. This module does not write a file and
 * does not write into Level 4. It does not run a simulator.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { V2_FIXTURE_PATH } from "./constants";
import { sha256Text } from "./hash";
import {
  asArray,
  asBoolean,
  asBooleanOrNull,
  asFinite,
  asFiniteOrNull,
  asRecord,
  asString,
  isRecord,
  asStringOrNull,
  oneOf,
} from "./schema";

const STRATEGIES = ["event-driven", "n4-full-scan", "hybrid"] as const;
export type SiliconStrategy = (typeof STRATEGIES)[number];

export type FileHash = { readonly path: string; readonly sha256: string };

export type StrategyCell = {
  readonly strategy: SiliconStrategy;
  readonly wall_us: number;
  readonly wall_us_6: number;
  readonly cycles: number;
  readonly bit_exact: boolean | null;
  readonly fmax_mhz: number;
};

export type V03Cell = {
  readonly index: number;
  readonly workload: "sparse" | "modest" | "burst" | "sustained";
  readonly seed: number;
  readonly addr_w: number;
  readonly fraction: number;
  readonly frames: number;
  readonly events: number;
  readonly D: number;
  readonly synthetic: boolean;
  readonly used_for_prediction: boolean;
  readonly predicted_strategy: SiliconStrategy;
  readonly measured_best: string;
  readonly selected_wall_us: number;
  readonly selected_bit_exact: boolean;
  readonly strategies: Record<SiliconStrategy, StrategyCell>;
};

export type V03Class = {
  readonly name: "sparse" | "modest" | "burst" | "sustained";
  readonly strategy: SiliconStrategy;
  readonly fraction: number;
  readonly frames: number;
  readonly prior_wall_us: Record<string, number>;
};

export type V03 = {
  readonly path: string;
  readonly sha256: string;
  readonly verdict: "RETAINED" | "REJECTED";
  readonly evidence_label: string;
  readonly power: string;
  readonly physical_validation: string;
  readonly processor_rewritten: boolean;
  readonly prediction_sha256: string;
  readonly held_out_seeds: number[];
  readonly correctness_pass: boolean;
  readonly suite_improvement_us: number;
  readonly suite_improvement_us_6: number;
  readonly suite_adaptive_wall_us: number;
  readonly suite_best_fixed_wall_us: number;
  readonly suite_best_fixed_strategy: string;
  readonly suite_beats_best_fixed: boolean;
  readonly v02_verdict: "RETAINED" | "REJECTED";
  readonly classes: V03Class[];
  readonly cells: V03Cell[];
  readonly prediction_file_sha256: string;
};

export type V02Cell = {
  readonly index: number;
  readonly workload: string;
  readonly seed: number | null;
  readonly addr_w: number;
  readonly synthetic: boolean;
  readonly predicted_strategy: SiliconStrategy;
  readonly measured_best: string;
  readonly strategies: Record<SiliconStrategy, StrategyCell>;
};

export type V02 = {
  readonly path: string;
  readonly sha256: string;
  readonly verdict: "RETAINED" | "REJECTED";
  readonly evidence_label: string;
  readonly power: string;
  readonly processor_rewritten: boolean;
  readonly prediction_sha256: string;
  readonly held_out_seeds: number[];
  readonly correctness_pass: boolean;
  readonly suite_improvement_us: number;
  readonly suite_improvement_us_6: number;
  readonly suite_best_fixed_strategy: string;
  readonly suite_beats_best_fixed: boolean;
  readonly classes: { readonly name: string; readonly strategy: SiliconStrategy }[];
  readonly cells: V02Cell[];
};

export type Arm = {
  readonly phi: number;
  readonly final_distance_m: number;
  readonly intervention_count: number;
  readonly safety_stop_count: number | null;
  readonly mtbi_seconds: number | null;
  readonly correct: boolean | null;
  readonly policy: string;
};

export type RoboticsSeed = {
  readonly seed: number;
  readonly disturbance_profile: string;
  readonly delta_phi: number;
  readonly greedy: Arm;
  readonly look_back: Arm;
  readonly pointer: string;
};

export type Pack = {
  readonly id: string;
  readonly pr: number;
  readonly path: string;
  readonly sha256: string;
  readonly verdict: "RETAINED" | "REJECTED";
  readonly label: string;
  readonly live: boolean;
  readonly synthetic: boolean;
  readonly gate_locked: boolean;
  readonly gate_met: number;
  readonly gate_of: number;
  readonly seeds: RoboticsSeed[];
};

export type TransferSeed = {
  readonly seed: number;
  readonly disturbance_profile: string;
  readonly better_baseline: "greedy" | "look-back";
  readonly delta_phi_vs_baseline: number;
  readonly delta_phi_vs_greedy: number;
  readonly delta_phi_vs_look_back: number;
  readonly selector: Arm;
  readonly greedy: Arm;
  readonly look_back: Arm;
};

export type TransferV1 = {
  readonly path: string;
  readonly sha256: string;
  readonly verdict: "RETAINED" | "REJECTED";
  readonly label: string;
  readonly live: boolean;
  readonly synthetic: boolean;
  readonly hypothesis: string;
  readonly conditions: Record<"C" | "P" | "R" | "G", { readonly pass: boolean; readonly reason: string }>;
  readonly gate_locked: boolean;
  readonly gate_met: number;
  readonly gate_of: number;
  readonly page_statement: string;
  readonly tau_max_nm: number;
  readonly seeds: TransferSeed[];
};

export type TrajectoryStep = {
  readonly frame_index: number;
  readonly policy: "greedy" | "look-back" | "feature-selected";
  readonly action: number[];
  readonly contact_forces: number[];
  readonly reward: number;
  readonly intervention_flag: string;
};

export type TrajectoryLog = {
  readonly path: string;
  readonly sha256: string;
  readonly experiment: string;
  readonly seed: number;
  readonly disturbance_profile: string;
  readonly synthetic: boolean;
  readonly fixture_label: string;
  readonly steps: TrajectoryStep[];
};

export type V2Arm = {
  readonly phi: number;
  readonly final_error_m: number;
  readonly interventions: number;
  readonly safety_stops: number;
  readonly mtbi_seconds: number | null;
  readonly policy: string;
};

export type V2Seed = {
  readonly index: number;
  readonly seed: number;
  readonly disturbance_profile: string;
  readonly better_baseline: "greedy" | "look-back";
  readonly delta_phi_vs_baseline: number;
  readonly delta_phi_vs_greedy: number;
  readonly delta_phi_vs_look_back: number;
  readonly selector: V2Arm;
  readonly greedy: V2Arm;
  readonly look_back: V2Arm;
};

export type OptionalV2 = {
  readonly path: string;
  readonly present: boolean;
  readonly sha256: string | null;
  readonly format: string | null;
  readonly verdict: "RETAINED" | "REJECTED" | null;
  readonly schema_ok: boolean;
  readonly v1_evidence_relation: string | null;
  readonly v1_evidence_relation_reason: string | null;
  readonly label: string | null;
  readonly live: boolean | null;
  readonly synthetic: boolean | null;
  readonly page_statement: string | null;
  readonly prereg_commit: string | null;
  readonly conditions: TransferV1["conditions"] | null;
  readonly gate_locked: boolean | null;
  readonly gate_met: number | null;
  readonly gate_of: number | null;
  readonly tau_max_nm: number | null;
  readonly seeds: readonly V2Seed[];
};

export type FeatureArm = {
  readonly phi: number;
  readonly final_error_m: number;
  readonly interventions: number;
  readonly safety_stops: number;
  readonly mtbi_seconds: number | null;
};

export type FeatureSeed = {
  readonly index: number;
  readonly seed: number;
  readonly disturbance_profile: string;
  readonly better_baseline: "greedy" | "look-back";
  readonly delta_phi_vs_baseline: number;
  readonly delta_phi_vs_greedy: number;
  readonly delta_phi_vs_look_back: number;
  readonly greedy_steps: number;
  readonly lookback_steps: number;
  readonly degenerate: boolean;
  readonly selector: FeatureArm;
  readonly greedy: FeatureArm;
  readonly look_back: FeatureArm;
};

export type OptionalFeature = {
  readonly path: string;
  readonly present: boolean;
  readonly sha256: string | null;
  readonly verdict: "RETAINED" | "REJECTED" | null;
  readonly settles: string | null;
  readonly does_not_settle: string | null;
  readonly page_statement: string | null;
  readonly label: string | null;
  readonly live: boolean | null;
  readonly synthetic: boolean | null;
  readonly plan_sha256: string | null;
  readonly plan_commit: string | null;
  readonly supplement_path: string | null;
  readonly supplement_sha256: string | null;
  readonly supplement_commit: string | null;
  readonly conditions: TransferV1["conditions"] | null;
  readonly gate_locked: boolean | null;
  readonly gate_met: number | null;
  readonly gate_of: number | null;
  readonly tau_max_nm: number | null;
  readonly degenerate: boolean | null;
  readonly seeds: readonly FeatureSeed[];
};

export type DiscoveryCell = {
  readonly index: number;
  readonly seed: number;
  readonly family: string;
  readonly delta_phi_vs_look_back: number;
  readonly delta_phi_vs_greedy: number;
};

export type OptionalDiscovery = {
  readonly path: string;
  readonly present: boolean;
  readonly sha256: string | null;
  readonly verdict: "RETAINED" | "REJECTED" | "INSUFFICIENT_EVIDENCE" | null;
  readonly settles: string | null;
  readonly does_not_settle: string | null;
  readonly remaining_uncertainty: string | null;
  readonly page_statement: string | null;
  readonly label: string | null;
  readonly live: boolean | null;
  readonly synthetic: boolean | null;
  readonly plan_sha256: string | null;
  readonly plan_commit: string | null;
  readonly model_sha256: string | null;
  readonly degenerate: boolean | null;
  readonly conditions: TransferV1["conditions"] | null;
  readonly gate_locked: boolean | null;
  readonly gate_met: number | null;
  readonly gate_of: number | null;
  readonly cells: readonly DiscoveryCell[];
};

export type OptionalRegistry = {
  readonly path: string;
  readonly present: boolean;
  readonly sha256: string | null;
  readonly silicon_verdict: string | null;
  readonly robotics_verdict: string | null;
  readonly silicon_model_hash: string | null;
  readonly robotics_model_hash: string | null;
  readonly seal_sha256: string | null;
};

export type Evidence = {
  readonly files: Record<string, string>;
  readonly v03: V03;
  readonly v02: V02;
  readonly transferV1: TransferV1;
  readonly packs: Pack[];
  readonly trajectories: TrajectoryLog[];
  readonly v2: OptionalV2;
  readonly featureSelected: OptionalFeature;
  readonly discovery: OptionalDiscovery;
  readonly registry: OptionalRegistry;
  readonly tau_max_nm: { readonly depth8: number; readonly followup: number; readonly controller: number };
};

const V03_PATH = "fixtures/capability/adaptive-compute-v03.json";
const V03_PREDICTION = "fixtures/capability/adaptive-compute-v03-prediction.json";
const V02_PATH = "fixtures/capability/adaptive-compute-v02.json";
const TRANSFER_PATH = "fixtures/capability/transfer-silicon-to-robotics-v1.json";
const DEPTH8_PATH = "fixtures/trajectory/isaaclab-evidence.json";
const FOLLOWUP_PATH = "fixtures/trajectory/isaaclab-followup-evidence.json";
const CONTROLLER_PATH = "fixtures/trajectory/isaaclab-controller-evidence.json";
const FEATURE_FIXTURE_PATH = "fixtures/capability/transfer-feature-selected-v1.json";
const DISCOVERY_FIXTURE_PATH = "fixtures/capability/adaptive-model-discovery-v1.json";
const REGISTRY_PATH = "fixtures/capability/candidate-model-registry.json";

const LOGS: readonly { path: string; experiment: string }[] = [
  { path: "fixtures/trajectory/isaaclab-isaac-style.jsonl", experiment: "pr48-depth8" },
  { path: "fixtures/trajectory/isaaclab-followup-seed21.isaac.jsonl", experiment: "pr49-depth4" },
  { path: "fixtures/trajectory/isaaclab-followup-seed34.isaac.jsonl", experiment: "pr49-depth4" },
  { path: "fixtures/trajectory/isaaclab-controller-seed21.isaac.jsonl", experiment: "pr51-controller" },
  { path: "fixtures/trajectory/isaaclab-controller-seed55.isaac.jsonl", experiment: "pr51-controller" },
  { path: "fixtures/trajectory/isaaclab-controller-undisturbed.isaac.jsonl", experiment: "pr51-controller-undisturbed" },
  { path: "fixtures/trajectory/feature-selected-seed109.isaac.jsonl", experiment: "feature-selected-v1" },
  { path: "fixtures/trajectory/feature-selected-seed113.isaac.jsonl", experiment: "feature-selected-v1" },
  { path: "fixtures/trajectory/feature-selected-seed127.isaac.jsonl", experiment: "feature-selected-v1" },
];

function readText(root: string, rel: string): { text: string; sha256: string; json?: unknown } {
  const text = readFileSync(join(root, rel), "utf8");
  return { text, sha256: sha256Text(text) };
}

function readJson(root: string, rel: string): { text: string; sha256: string; json: unknown } {
  const loaded = readText(root, rel);
  return { ...loaded, json: JSON.parse(loaded.text) as unknown };
}

function strategyAt(value: unknown, path: string): StrategyCell {
  const row = asRecord(value, path);
  const strategy = oneOf(row.strategy, `${path}.strategy`, STRATEGIES);
  return {
    strategy,
    wall_us: asFinite(row.wall_us, `${path}.wall_us`),
    wall_us_6: asFinite(row.wall_us_6, `${path}.wall_us_6`),
    cycles: asFinite(row.cycles, `${path}.cycles`),
    bit_exact: asBooleanOrNull(row.bit_exact, `${path}.bit_exact`),
    fmax_mhz: asFinite(row.fmax_mhz, `${path}.fmax_mhz`),
  };
}

function strategiesAt(value: unknown, path: string): Record<SiliconStrategy, StrategyCell> {
  const row = asRecord(value, path);
  return {
    "event-driven": strategyAt(row["event-driven"], `${path}.event-driven`),
    "n4-full-scan": strategyAt(row["n4-full-scan"], `${path}.n4-full-scan`),
    hybrid: strategyAt(row.hybrid, `${path}.hybrid`),
  };
}

function loadV03(root: string, files: Record<string, string>): V03 {
  const loaded = readJson(root, V03_PATH);
  files[V03_PATH] = loaded.sha256;
  const prediction = readText(root, V03_PREDICTION);
  files[V03_PREDICTION] = prediction.sha256;
  const value = asRecord(loaded.json, V03_PATH);
  if (value.format !== "adaptive-compute-v03") throw new Error("v03 format drifted");
  const suite = asRecord(value.suite, `${V03_PATH}.suite`);
  const best = asRecord(suite.best_fixed, `${V03_PATH}.suite.best_fixed`);
  const held = asRecord(value.held_out, `${V03_PATH}.held_out`);
  const correctness = asRecord(value.correctness, `${V03_PATH}.correctness`);
  const history = asRecord(value.v02_history, `${V03_PATH}.v02_history`);
  const predictionBody = asRecord(value.prediction, `${V03_PATH}.prediction`);
  const classRecord = asRecord(predictionBody.classes, `${V03_PATH}.prediction.classes`);
  const classNames = ["sparse", "modest", "burst", "sustained"] as const;
  const classes = classNames.map((name) => {
    const row = asRecord(classRecord[name], `${V03_PATH}.prediction.classes.${name}`);
    const prior = asRecord(row.prior_wall_us, `${V03_PATH}.prediction.classes.${name}.prior_wall_us`);
    const priorWall: Record<string, number> = {};
    for (const key of Object.keys(prior).sort()) priorWall[key] = asFinite(prior[key], `${name}.prior_wall_us.${key}`);
    return {
      name,
      strategy: oneOf(row.strategy, `${name}.strategy`, STRATEGIES),
      fraction: asFinite(row.fraction, `${name}.fraction`),
      frames: asFinite(row.frames, `${name}.frames`),
      prior_wall_us: priorWall,
    };
  });
  const cells = asArray(value.cells, `${V03_PATH}.cells`).map((cell, index) => {
    const row = asRecord(cell, `${V03_PATH}.cells.${index}`);
    const workload = oneOf(row.workload, `cells.${index}.workload`, classNames);
    return {
      index,
      workload,
      seed: asFinite(row.seed, `cells.${index}.seed`),
      addr_w: asFinite(row.addr_w, `cells.${index}.addr_w`),
      fraction: asFinite(row.fraction, `cells.${index}.fraction`),
      frames: asFinite(row.frames, `cells.${index}.frames`),
      events: asFinite(row.events, `cells.${index}.events`),
      D: asFinite(row.D, `cells.${index}.D`),
      synthetic: asBoolean(row.synthetic, `cells.${index}.synthetic`),
      used_for_prediction: asBoolean(row.used_for_prediction, `cells.${index}.used_for_prediction`),
      predicted_strategy: oneOf(row.predicted_strategy, `cells.${index}.predicted_strategy`, STRATEGIES),
      measured_best: asString(row.measured_best, `cells.${index}.measured_best`),
      selected_wall_us: asFinite(row.selected_wall_us, `cells.${index}.selected_wall_us`),
      selected_bit_exact: asBoolean(row.selected_bit_exact, `cells.${index}.selected_bit_exact`),
      strategies: strategiesAt(row.strategies, `cells.${index}.strategies`),
    };
  });
  if (prediction.sha256 !== asString(value.prediction_sha256, "prediction_sha256")) {
    throw new Error("v03 prediction file hash does not match the fixture field");
  }
  return {
    path: V03_PATH,
    sha256: loaded.sha256,
    verdict: oneOf(value.verdict, "v03.verdict", ["RETAINED", "REJECTED"]),
    evidence_label: asString(value.evidence_label, "v03.evidence_label"),
    power: asString(value.power, "v03.power"),
    physical_validation: asString(value.physical_validation, "v03.physical_validation"),
    processor_rewritten: asBoolean(value.processor_rewritten, "v03.processor_rewritten"),
    prediction_sha256: prediction.sha256,
    held_out_seeds: asArray(held.seeds, "v03.held_out.seeds").map((seed, index) => asFinite(seed, `held_out.seeds.${index}`)),
    correctness_pass: asBoolean(correctness.pass, "v03.correctness.pass"),
    suite_improvement_us: asFinite(suite.improvement_us, "suite.improvement_us"),
    suite_improvement_us_6: asFinite(suite.improvement_us_6, "suite.improvement_us_6"),
    suite_adaptive_wall_us: asFinite(suite.adaptive_wall_us, "suite.adaptive_wall_us"),
    suite_best_fixed_wall_us: asFinite(best.wall_us, "suite.best_fixed.wall_us"),
    suite_best_fixed_strategy: asString(best.strategy, "suite.best_fixed.strategy"),
    suite_beats_best_fixed: asBoolean(suite.beats_best_fixed, "suite.beats_best_fixed"),
    v02_verdict: oneOf(history.verdict, "v02_history.verdict", ["RETAINED", "REJECTED"]),
    classes,
    cells,
    prediction_file_sha256: prediction.sha256,
  };
}

function loadV02(root: string, files: Record<string, string>): V02 {
  const loaded = readJson(root, V02_PATH);
  files[V02_PATH] = loaded.sha256;
  const value = asRecord(loaded.json, V02_PATH);
  if (value.format !== "adaptive-compute-v02") throw new Error("v02 format drifted");
  const suite = asRecord(value.suite, "v02.suite");
  const best = asRecord(suite.best_fixed, "v02.suite.best_fixed");
  const held = asRecord(value.held_out, "v02.held_out");
  const correctness = asRecord(value.correctness, "v02.correctness");
  const prediction = asRecord(value.prediction, "v02.prediction");
  const classRecord = asRecord(prediction.classes, "v02.prediction.classes");
  const classes = Object.keys(classRecord).sort().map((name) => {
    const row = asRecord(classRecord[name], `v02.classes.${name}`);
    return { name, strategy: oneOf(row.strategy, `v02.classes.${name}.strategy`, STRATEGIES) };
  });
  const cells = asArray(value.cells, "v02.cells").map((cell, index) => {
    const row = asRecord(cell, `v02.cells.${index}`);
    return {
      index,
      workload: asString(row.workload, `v02.cells.${index}.workload`),
      seed: asFiniteOrNull(row.seed, `v02.cells.${index}.seed`),
      addr_w: asFinite(row.addr_w, `v02.cells.${index}.addr_w`),
      synthetic: asBoolean(row.synthetic, `v02.cells.${index}.synthetic`),
      predicted_strategy: oneOf(row.predicted_strategy, `v02.cells.${index}.predicted_strategy`, STRATEGIES),
      measured_best: asString(row.measured_best, `v02.cells.${index}.measured_best`),
      strategies: strategiesAt(row.strategies, `v02.cells.${index}.strategies`),
    };
  });
  return {
    path: V02_PATH,
    sha256: loaded.sha256,
    verdict: oneOf(value.verdict, "v02.verdict", ["RETAINED", "REJECTED"]),
    evidence_label: asString(value.evidence_label, "v02.evidence_label"),
    power: asString(value.power, "v02.power"),
    processor_rewritten: asBoolean(value.processor_rewritten, "v02.processor_rewritten"),
    prediction_sha256: asString(value.prediction_sha256, "v02.prediction_sha256"),
    held_out_seeds: asArray(held.seeds, "v02.held_out.seeds").map((seed, index) => asFinite(seed, `v02.held_out.${index}`)),
    correctness_pass: asBoolean(correctness.pass, "v02.correctness.pass"),
    suite_improvement_us: asFinite(suite.improvement_us, "v02.suite.improvement_us"),
    suite_improvement_us_6: asFinite(suite.improvement_us_6, "v02.suite.improvement_us_6"),
    suite_best_fixed_strategy: asString(best.strategy, "v02.best_fixed.strategy"),
    suite_beats_best_fixed: asBoolean(suite.beats_best_fixed, "v02.beats_best_fixed"),
    classes,
    cells,
  };
}

function armAt(value: unknown, path: string, fallbackPolicy: string): Arm {
  const row = asRecord(value, path);
  return {
    phi: asFinite(row.phi, `${path}.phi`),
    final_distance_m: asFinite(row.final_distance_m, `${path}.final_distance_m`),
    intervention_count: asFinite(row.intervention_count, `${path}.intervention_count`),
    safety_stop_count: row.safety_stop_count === undefined ? null : asFiniteOrNull(row.safety_stop_count, `${path}.safety_stop_count`),
    mtbi_seconds: asFiniteOrNull(row.mtbi_seconds, `${path}.mtbi_seconds`),
    correct: row.correct === undefined ? null : asBoolean(row.correct, `${path}.correct`),
    policy: typeof row.policy === "string" ? row.policy : fallbackPolicy,
  };
}

function gateAt(value: unknown, path: string): { locked: boolean; met: number; of: number } {
  const gate = asRecord(value, path);
  return {
    locked: asBoolean(gate.locked, `${path}.locked`),
    met: asFinite(gate.met_count, `${path}.met_count`),
    of: asFinite(gate.condition_count, `${path}.condition_count`),
  };
}

function roboticsSeed(value: unknown, path: string): RoboticsSeed {
  const row = asRecord(value, path);
  const paired = asRecord(row.paired, `${path}.paired`);
  return {
    seed: asFinite(row.seed, `${path}.seed`),
    disturbance_profile: asString(row.disturbance_profile, `${path}.disturbance_profile`),
    delta_phi: asFinite(paired.delta_phi, `${path}.paired.delta_phi`),
    greedy: armAt(row.greedy, `${path}.greedy`, "greedy"),
    look_back: armAt(row.look_back, `${path}.look_back`, "look-back"),
    pointer: path,
  };
}

function loadDepth8(root: string, files: Record<string, string>): Pack {
  const loaded = readJson(root, DEPTH8_PATH);
  files[DEPTH8_PATH] = loaded.sha256;
  const value = asRecord(loaded.json, DEPTH8_PATH);
  if (value.schema !== "aethel.trajectory.isaaclab-evidence.v1") throw new Error("depth-8 schema drifted");
  const transfer = asRecord(value.transfer, `${DEPTH8_PATH}.transfer`);
  const gate = gateAt(value.gate, `${DEPTH8_PATH}.gate`);
  const paired = asRecord(value.paired, `${DEPTH8_PATH}.paired`);
  const seed: RoboticsSeed = {
    seed: asFinite(value.seed, `${DEPTH8_PATH}.seed`),
    disturbance_profile: asString(value.disturbance_profile, `${DEPTH8_PATH}.disturbance_profile`),
    delta_phi: asFinite(paired.delta_phi, `${DEPTH8_PATH}.paired.delta_phi`),
    greedy: armAt(value.greedy, `${DEPTH8_PATH}.greedy`, "greedy"),
    look_back: armAt(value.look_back, `${DEPTH8_PATH}.look_back`, "look-back"),
    pointer: DEPTH8_PATH,
  };
  return {
    id: "robotics-pr48-depth8",
    pr: 48,
    path: DEPTH8_PATH,
    sha256: loaded.sha256,
    verdict: oneOf(transfer.verdict, "depth8.transfer.verdict", ["RETAINED", "REJECTED"]),
    label: asString(value.label, "depth8.label"),
    live: asBoolean(value.live_isaac_lab_run, "depth8.live"),
    synthetic: asBoolean(value.synthetic, "depth8.synthetic"),
    gate_locked: gate.locked,
    gate_met: gate.met,
    gate_of: gate.of,
    seeds: [seed],
  };
}

function loadSeedPack(root: string, files: Record<string, string>, path: string, id: string, pr: number, schema: string): Pack {
  const loaded = readJson(root, path);
  files[path] = loaded.sha256;
  const value = asRecord(loaded.json, path);
  if (value.schema !== schema) throw new Error(`${path} schema drifted`);
  const gate = gateAt(value.gate, `${path}.gate`);
  const seeds = asArray(value.seeds, `${path}.seeds`).map((seed, index) => roboticsSeed(seed, `${path}.seeds.${index}`));
  return {
    id,
    pr,
    path,
    sha256: loaded.sha256,
    verdict: oneOf(value.verdict, `${path}.verdict`, ["RETAINED", "REJECTED"]),
    label: asString(value.label, `${path}.label`),
    live: asBoolean(value.live_isaac_lab_run, `${path}.live`),
    synthetic: asBoolean(value.synthetic, `${path}.synthetic`),
    gate_locked: gate.locked,
    gate_met: gate.met,
    gate_of: gate.of,
    seeds,
  };
}

function loadTransfer(root: string, files: Record<string, string>): TransferV1 {
  const loaded = readJson(root, TRANSFER_PATH);
  files[TRANSFER_PATH] = loaded.sha256;
  const value = asRecord(loaded.json, TRANSFER_PATH);
  if (value.format !== "transfer-silicon-to-robotics-v1") throw new Error("transfer v1 format drifted");
  const conditionsIn = asRecord(value.conditions, "transfer.conditions");
  const conditions = {} as TransferV1["conditions"];
  for (const key of ["C", "P", "R", "G"] as const) {
    const row = asRecord(conditionsIn[key], `transfer.conditions.${key}`);
    conditions[key] = { pass: asBoolean(row.pass, `transfer.conditions.${key}.pass`), reason: asString(row.reason, `transfer.conditions.${key}.reason`) };
  }
  const gate = gateAt(value.gate, "transfer.gate");
  const law = asRecord(value.law, "transfer.law");
  const seeds = asArray(value.seeds, "transfer.seeds").map((seed, index) => {
    const row = asRecord(seed, `transfer.seeds.${index}`);
    const selector = asRecord(row.selector, `transfer.seeds.${index}.selector`);
    return {
      seed: asFinite(row.seed, `transfer.seeds.${index}.seed`),
      disturbance_profile: asString(row.disturbance_profile, `transfer.seeds.${index}.profile`),
      better_baseline: oneOf(row.better_baseline, `transfer.seeds.${index}.better_baseline`, ["greedy", "look-back"] as const),
      delta_phi_vs_baseline: asFinite(selector.delta_phi_vs_baseline, `transfer.seeds.${index}.selector.delta_phi_vs_baseline`),
      delta_phi_vs_greedy: asFinite(selector.delta_phi_vs_greedy, `transfer.seeds.${index}.selector.delta_phi_vs_greedy`),
      delta_phi_vs_look_back: asFinite(selector.delta_phi_vs_look_back, `transfer.seeds.${index}.selector.delta_phi_vs_look_back`),
      selector: armAt(row.selector, `transfer.seeds.${index}.selector`, "selector"),
      greedy: armAt(row.greedy, `transfer.seeds.${index}.greedy`, "greedy"),
      look_back: armAt(row.look_back, `transfer.seeds.${index}.look_back`, "look-back"),
    };
  });
  return {
    path: TRANSFER_PATH,
    sha256: loaded.sha256,
    verdict: oneOf(value.verdict, "transfer.verdict", ["RETAINED", "REJECTED"]),
    label: asString(value.label, "transfer.label"),
    live: asBoolean(value.live_isaac_lab_run, "transfer.live"),
    synthetic: asBoolean(value.synthetic, "transfer.synthetic"),
    hypothesis: asString(value.hypothesis, "transfer.hypothesis"),
    conditions,
    gate_locked: gate.locked,
    gate_met: gate.met,
    gate_of: gate.of,
    page_statement: asString(value.page_statement, "transfer.page_statement"),
    tau_max_nm: asFinite(law.tau_max_nm, "transfer.law.tau_max_nm"),
    seeds,
  };
}

function loadLog(root: string, files: Record<string, string>, rel: string, experiment: string): TrajectoryLog {
  const loaded = readText(root, rel);
  files[rel] = loaded.sha256;
  const lines = loaded.text.split("\n").filter((line) => line.length > 0);
  if (lines.length < 2) throw new Error(`${rel} has no steps`);
  const header = asRecord(JSON.parse(lines[0]!) as unknown, `${rel}:0`);
  const steps: TrajectoryStep[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const row = asRecord(JSON.parse(lines[i]!) as unknown, `${rel}:${i}`);
    const action = asArray(row.action, `${rel}:${i}.action`).map((item, j) => asFinite(item, `${rel}:${i}.action.${j}`));
    const contact = asArray(row.contact_forces, `${rel}:${i}.contact_forces`).map((item, j) => asFinite(item, `${rel}:${i}.contact.${j}`));
    steps.push({
      frame_index: asFinite(row.frame_index, `${rel}:${i}.frame_index`),
      policy: oneOf(row.policy, `${rel}:${i}.policy`, ["greedy", "look-back", "feature-selected"] as const),
      action,
      contact_forces: contact,
      reward: asFinite(row.reward, `${rel}:${i}.reward`),
      intervention_flag: asString(row.intervention_flag, `${rel}:${i}.intervention_flag`),
    });
  }
  return {
    path: rel,
    sha256: loaded.sha256,
    experiment,
    seed: asFinite(header.seed, `${rel}.seed`),
    disturbance_profile: asString(header.disturbance_profile, `${rel}.disturbance_profile`),
    synthetic: asBoolean(header.synthetic, `${rel}.synthetic`),
    fixture_label: asString(header.fixture_label, `${rel}.fixture_label`),
    steps,
  };
}

function loadTau(root: string, files: Record<string, string>, rel: string): number {
  const loaded = readJson(root, rel);
  files[rel] = loaded.sha256;
  const value = asRecord(loaded.json, rel);
  return asFinite(value.tau_max_nm, `${rel}.tau_max_nm`);
}

function v2Arm(value: unknown, path: string, policy: string): V2Arm {
  const row = asRecord(value, path);
  return {
    phi: asFinite(row.phi, `${path}.phi`),
    final_error_m: asFinite(row.final_error_m, `${path}.final_error_m`),
    interventions: asFinite(row.interventions, `${path}.interventions`),
    safety_stops: asFinite(row.safety_stops, `${path}.safety_stops`),
    mtbi_seconds: asFiniteOrNull(row.mtbi_seconds, `${path}.mtbi_seconds`),
    policy,
  };
}

const ABSENT_V2: OptionalV2 = {
  path: V2_FIXTURE_PATH,
  present: false,
  sha256: null,
  format: null,
  verdict: null,
  schema_ok: true,
  v1_evidence_relation: null,
  v1_evidence_relation_reason: null,
  label: null,
  live: null,
  synthetic: null,
  page_statement: null,
  prereg_commit: null,
  conditions: null,
  gate_locked: null,
  gate_met: null,
  gate_of: null,
  tau_max_nm: null,
  seeds: [],
};

function loadV2(root: string, files: Record<string, string>): OptionalV2 {
  const abs = join(root, V2_FIXTURE_PATH);
  if (!existsSync(abs)) return ABSENT_V2;
  const loaded = readJson(root, V2_FIXTURE_PATH);
  files[V2_FIXTURE_PATH] = loaded.sha256;
  const value = asRecord(loaded.json, V2_FIXTURE_PATH);
  if (value.format !== "transfer-silicon-to-robotics-v2") throw new Error("v2 format drifted");
  const conditionsIn = asRecord(value.conditions, "v2.conditions");
  const conditions = {} as NonNullable<OptionalV2["conditions"]>;
  for (const key of ["C", "P", "R", "G"] as const) {
    const row = asRecord(conditionsIn[key], `v2.conditions.${key}`);
    conditions[key] = { pass: asBoolean(row.pass, `v2.conditions.${key}.pass`), reason: asString(row.reason, `v2.conditions.${key}.reason`) };
  }
  const gate = gateAt(value.gate, "v2.gate");
  const law = asRecord(value.law, "v2.law");
  const seeds = asArray(value.seeds, "v2.seeds").map((seed, index) => {
    const row = asRecord(seed, `v2.seeds.${index}`);
    const selector = asRecord(row.selector, `v2.seeds.${index}.selector`);
    return {
      index,
      seed: asFinite(row.seed, `v2.seeds.${index}.seed`),
      disturbance_profile: asString(row.disturbance_profile, `v2.seeds.${index}.profile`),
      better_baseline: oneOf(row.better_baseline, `v2.seeds.${index}.better_baseline`, ["greedy", "look-back"] as const),
      delta_phi_vs_baseline: asFinite(selector.delta_phi_vs_baseline, `v2.seeds.${index}.selector.delta_phi_vs_baseline`),
      delta_phi_vs_greedy: asFinite(selector.delta_phi_vs_greedy, `v2.seeds.${index}.selector.delta_phi_vs_greedy`),
      delta_phi_vs_look_back: asFinite(selector.delta_phi_vs_look_back, `v2.seeds.${index}.selector.delta_phi_vs_look_back`),
      selector: v2Arm(row.selector, `v2.seeds.${index}.selector`, "selector"),
      greedy: v2Arm(row.always_greedy, `v2.seeds.${index}.always_greedy`, "greedy"),
      look_back: v2Arm(row.always_look_back, `v2.seeds.${index}.always_look_back`, "look-back"),
    };
  });
  if (seeds.length < 2) throw new Error("v2 fixture needs at least two seeds");
  return {
    path: V2_FIXTURE_PATH,
    present: true,
    sha256: loaded.sha256,
    format: "transfer-silicon-to-robotics-v2",
    verdict: oneOf(value.verdict, "v2.verdict", ["RETAINED", "REJECTED"] as const),
    schema_ok: true,
    v1_evidence_relation: asString(value.v1_evidence_relation, "v2.v1_evidence_relation"),
    v1_evidence_relation_reason: asString(value.v1_evidence_relation_reason, "v2.v1_evidence_relation_reason"),
    label: asString(value.label, "v2.label"),
    live: asBoolean(value.live_isaac_lab_run, "v2.live"),
    synthetic: asBoolean(value.synthetic, "v2.synthetic"),
    page_statement: asString(value.page_statement, "v2.page_statement"),
    prereg_commit: asString(value.prereg_commit, "v2.prereg_commit"),
    conditions,
    gate_locked: gate.locked,
    gate_met: gate.met,
    gate_of: gate.of,
    tau_max_nm: asFinite(law.tau_max_nm, "v2.law.tau_max_nm"),
    seeds,
  };
}

const ABSENT_FEATURE: OptionalFeature = {
  path: FEATURE_FIXTURE_PATH,
  present: false,
  sha256: null,
  verdict: null,
  settles: null,
  does_not_settle: null,
  page_statement: null,
  label: null,
  live: null,
  synthetic: null,
  plan_sha256: null,
  plan_commit: null,
  supplement_path: null,
  supplement_sha256: null,
  supplement_commit: null,
  conditions: null,
  gate_locked: null,
  gate_met: null,
  gate_of: null,
  tau_max_nm: null,
  degenerate: null,
  seeds: [],
};

function featureArm(value: unknown, path: string): FeatureArm {
  const row = asRecord(value, path);
  return {
    phi: asFinite(row.phi, `${path}.phi`),
    final_error_m: asFinite(row.final_error_m, `${path}.final_error_m`),
    interventions: asFinite(row.interventions, `${path}.interventions`),
    safety_stops: asFinite(row.safety_stops, `${path}.safety_stops`),
    mtbi_seconds: asFiniteOrNull(row.mtbi_seconds, `${path}.mtbi_seconds`),
  };
}

function loadFeature(root: string, files: Record<string, string>): OptionalFeature {
  const abs = join(root, FEATURE_FIXTURE_PATH);
  if (!existsSync(abs)) return ABSENT_FEATURE;
  const loaded = readJson(root, FEATURE_FIXTURE_PATH);
  files[FEATURE_FIXTURE_PATH] = loaded.sha256;
  const value = asRecord(loaded.json, FEATURE_FIXTURE_PATH);
  if (value.format !== "transfer-feature-selected-v1") throw new Error("feature-selected format drifted");
  const conditionsIn = asRecord(value.conditions, "feature.conditions");
  const conditions = {} as NonNullable<OptionalFeature["conditions"]>;
  for (const key of ["C", "P", "R", "G"] as const) {
    const row = asRecord(conditionsIn[key], `feature.conditions.${key}`);
    conditions[key] = { pass: asBoolean(row.pass, `feature.conditions.${key}.pass`), reason: asString(row.reason, `feature.conditions.${key}.reason`) };
  }
  const gate = gateAt(value.gate, "feature.gate");
  const law = asRecord(value.law, "feature.law");
  const seeds = asArray(value.seeds, "feature.seeds").map((seed, index) => {
    const row = asRecord(seed, `feature.seeds.${index}`);
    const selector = asRecord(row.selector, `feature.seeds.${index}.selector`);
    const mapping = asRecord(row.mapping, `feature.seeds.${index}.mapping`);
    return {
      index,
      seed: asFinite(row.seed, `feature.seeds.${index}.seed`),
      disturbance_profile: asString(row.disturbance_profile, `feature.seeds.${index}.profile`),
      better_baseline: oneOf(row.better_baseline, `feature.seeds.${index}.better_baseline`, ["greedy", "look-back"] as const),
      delta_phi_vs_baseline: asFinite(selector.delta_phi_vs_baseline, `feature.seeds.${index}.selector.delta_phi_vs_baseline`),
      delta_phi_vs_greedy: asFinite(selector.delta_phi_vs_greedy, `feature.seeds.${index}.selector.delta_phi_vs_greedy`),
      delta_phi_vs_look_back: asFinite(selector.delta_phi_vs_look_back, `feature.seeds.${index}.selector.delta_phi_vs_look_back`),
      greedy_steps: asFinite(mapping.greedy_steps, `feature.seeds.${index}.mapping.greedy_steps`),
      lookback_steps: asFinite(mapping.lookback_steps, `feature.seeds.${index}.mapping.lookback_steps`),
      degenerate: asBoolean(mapping.degenerate, `feature.seeds.${index}.mapping.degenerate`),
      selector: featureArm(row.selector, `feature.seeds.${index}.selector`),
      greedy: featureArm(row.always_greedy, `feature.seeds.${index}.always_greedy`),
      look_back: featureArm(row.always_look_back, `feature.seeds.${index}.always_look_back`),
    };
  });
  if (seeds.length < 3) throw new Error("feature-selected fixture needs at least three seeds");
  return {
    path: FEATURE_FIXTURE_PATH,
    present: true,
    sha256: loaded.sha256,
    verdict: oneOf(value.verdict, "feature.verdict", ["RETAINED", "REJECTED"] as const),
    settles: asString(value.settles, "feature.settles"),
    does_not_settle: asString(value.does_not_settle, "feature.does_not_settle"),
    page_statement: asString(value.page_statement, "feature.page_statement"),
    label: asString(value.label, "feature.label"),
    live: asBoolean(value.live_isaac_lab_run, "feature.live"),
    synthetic: asBoolean(value.synthetic, "feature.synthetic"),
    plan_sha256: asString(value.plan_sha256, "feature.plan_sha256"),
    plan_commit: asString(value.plan_commit, "feature.plan_commit"),
    supplement_path: asString(value.supplement_path, "feature.supplement_path"),
    supplement_sha256: asString(value.supplement_sha256, "feature.supplement_sha256"),
    supplement_commit: asString(value.supplement_commit, "feature.supplement_commit"),
    conditions,
    gate_locked: gate.locked,
    gate_met: gate.met,
    gate_of: gate.of,
    tau_max_nm: asFinite(law.tau_max_nm, "feature.law.tau_max_nm"),
    degenerate: asBoolean(value.degenerate, "feature.degenerate"),
    seeds,
  };
}

const ABSENT_DISCOVERY: OptionalDiscovery = {
  path: DISCOVERY_FIXTURE_PATH,
  present: false,
  sha256: null,
  verdict: null,
  settles: null,
  does_not_settle: null,
  remaining_uncertainty: null,
  page_statement: null,
  label: null,
  live: null,
  synthetic: null,
  plan_sha256: null,
  plan_commit: null,
  model_sha256: null,
  degenerate: null,
  conditions: null,
  gate_locked: null,
  gate_met: null,
  gate_of: null,
  cells: [],
};

function loadDiscovery(root: string, files: Record<string, string>): OptionalDiscovery {
  const abs = join(root, DISCOVERY_FIXTURE_PATH);
  if (!existsSync(abs)) return ABSENT_DISCOVERY;
  const loaded = readJson(root, DISCOVERY_FIXTURE_PATH);
  files[DISCOVERY_FIXTURE_PATH] = loaded.sha256;
  const value = asRecord(loaded.json, DISCOVERY_FIXTURE_PATH);
  if (value.format !== "adaptive-model-discovery-v1") throw new Error("adaptive model discovery format drifted");
  const conditionsIn = asRecord(value.conditions, "discovery.conditions");
  const conditions = {} as NonNullable<OptionalDiscovery["conditions"]>;
  for (const key of ["C", "P", "R", "G"] as const) {
    const row = asRecord(conditionsIn[key], `discovery.conditions.${key}`);
    conditions[key] = { pass: asBoolean(row.pass, `discovery.conditions.${key}.pass`), reason: asString(row.reason, `discovery.conditions.${key}.reason`) };
  }
  const gate = asRecord(value.gate, "discovery.gate");
  const status = asString(gate.status_line, "discovery.gate.status_line");
  if (status !== "LOCKED") throw new Error("adaptive model discovery gate is not LOCKED");
  const cells = asArray(value.cells, "discovery.cells").map((cell, index) => {
    const row = asRecord(cell, `discovery.cells.${index}`);
    const selector = asRecord(row.learned_selector, `discovery.cells.${index}.learned_selector`);
    return {
      index,
      seed: asFinite(row.seed, `discovery.cells.${index}.seed`),
      family: asString(row.family, `discovery.cells.${index}.family`),
      delta_phi_vs_look_back: asFinite(selector.delta_phi_vs_look_back, `discovery.cells.${index}.learned_selector.delta_phi_vs_look_back`),
      delta_phi_vs_greedy: asFinite(selector.delta_phi_vs_greedy, `discovery.cells.${index}.learned_selector.delta_phi_vs_greedy`),
    };
  });
  return {
    path: DISCOVERY_FIXTURE_PATH,
    present: true,
    sha256: loaded.sha256,
    verdict: oneOf(value.verdict, "discovery.verdict", ["RETAINED", "REJECTED", "INSUFFICIENT_EVIDENCE"] as const),
    settles: asString(value.settles, "discovery.settles"),
    does_not_settle: asString(value.does_not_settle, "discovery.does_not_settle"),
    remaining_uncertainty: asString(value.remaining_uncertainty, "discovery.remaining_uncertainty"),
    page_statement: asString(value.page_statement, "discovery.page_statement"),
    label: asString(value.label, "discovery.label"),
    live: asBoolean(value.live_isaac_lab_run, "discovery.live"),
    synthetic: asBoolean(value.synthetic, "discovery.synthetic"),
    plan_sha256: asString(value.plan_sha256, "discovery.plan_sha256"),
    plan_commit: asString(value.plan_commit, "discovery.plan_commit"),
    model_sha256: asString(value.model_sha256, "discovery.model_sha256"),
    degenerate: asBoolean(value.degenerate, "discovery.degenerate"),
    conditions,
    gate_locked: true,
    gate_met: asFinite(gate.met_count, "discovery.gate.met_count"),
    gate_of: asFinite(gate.condition_count, "discovery.gate.condition_count"),
    cells,
  };
}

const ABSENT_REGISTRY: OptionalRegistry = {
  path: REGISTRY_PATH,
  present: false,
  sha256: null,
  silicon_verdict: null,
  robotics_verdict: null,
  silicon_model_hash: null,
  robotics_model_hash: null,
  seal_sha256: null,
};

function loadRegistry(root: string, files: Record<string, string>): OptionalRegistry {
  const abs = join(root, REGISTRY_PATH);
  if (!existsSync(abs)) return ABSENT_REGISTRY;
  const loaded = readJson(root, REGISTRY_PATH);
  files[REGISTRY_PATH] = loaded.sha256;
  const value = asRecord(loaded.json, REGISTRY_PATH);
  const models = asArray(value.models, "registry.models");
  const silicon = asRecord(models.find((item) => isRecord(item) && item.domain === "silicon") ?? {}, "registry.silicon");
  const robotics = asRecord(models.find((item) => isRecord(item) && item.domain === "robotics") ?? {}, "registry.robotics");
  return {
    path: REGISTRY_PATH,
    present: true,
    sha256: loaded.sha256,
    silicon_verdict: asString(silicon.verdict, "registry.silicon.verdict"),
    robotics_verdict: asString(robotics.verdict, "registry.robotics.verdict"),
    silicon_model_hash: asString(silicon.model_hash, "registry.silicon.model_hash"),
    robotics_model_hash: asString(robotics.model_hash, "registry.robotics.model_hash"),
    seal_sha256: asString(value.registry_sha256, "registry.registry_sha256"),
  };
}

export function loadEvidence(root: string): Evidence {
  const files: Record<string, string> = {};
  const v03 = loadV03(root, files);
  const v02 = loadV02(root, files);
  const transferV1 = loadTransfer(root, files);
  const packs = [
    loadDepth8(root, files),
    loadSeedPack(root, files, FOLLOWUP_PATH, "robotics-pr49-depth4", 49, "aethel.trajectory.isaaclab-followup-evidence.v1"),
    loadSeedPack(root, files, CONTROLLER_PATH, "robotics-pr51-controller", 51, "aethel.trajectory.isaaclab-controller-evidence.v1"),
  ];
  const trajectories = LOGS.map((log) => loadLog(root, files, log.path, log.experiment));
  const tau_max_nm = {
    depth8: loadTau(root, files, "fixtures/trajectory/isaaclab-prereg.json"),
    followup: loadTau(root, files, "fixtures/trajectory/isaaclab-followup-prereg.json"),
    controller: loadTau(root, files, "fixtures/trajectory/isaaclab-controller-prereg.json"),
  };
  const v2 = loadV2(root, files);
  const featureSelected = loadFeature(root, files);
  const discovery = loadDiscovery(root, files);
  const registry = loadRegistry(root, files);
  return { files, v03, v02, transferV1, packs, trajectories, v2, featureSelected, discovery, registry, tau_max_nm };
}

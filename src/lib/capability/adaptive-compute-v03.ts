/**
 * Adaptive Compute Controller for 4D-SCP v0.3.
 * Pure and deterministic. It reads committed measurements. It does not simulate RTL,
 * does not import src/scp or hw/scp4d, and does not modify the Level 4 plant or the ROE.
 *
 * Order inside buildAdaptiveComputeV03Report:
 * read the training measurements, build the prediction, hash that prediction,
 * and only then read the held-out measurement file. Seeds 9, 13, 31 and 35 are never inputs.
 * Held-out seeds 53 and 59 are not inputs to the prediction.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { canonicalJson } from "./self-improvement-evaluator";
import { GENERATOR, HELD_OUT_SEEDS, PLAN_NOTE, PROTECTED_SEEDS, TRAIN_SEEDS, WORKLOADS, preregDocument, type WorkloadPlan } from "./adaptive-compute-v03-plan";

export const EVALUATOR_VERSION = "adaptive-compute-v03";
export const EVIDENCE_TIMESTAMP = "2026-11-30T01:40:00.000Z";
export const RUN_MODE = "evaluated from committed fixture" as const;
export const FIXTURE_PATH = "fixtures/capability/adaptive-compute-v03.json";
export const TRAIN_PATH = "fixtures/capability/adaptive-compute-v03-train.json";
export const HELD_PATH = "fixtures/capability/adaptive-compute-v03-heldout.json";
export const PREDICTION_PATH = "fixtures/capability/adaptive-compute-v03-prediction.json";
export const FREEZE_PATH = "fixtures/capability/adaptive-compute-v03-freeze.json";
export const PREREG_PATH = "fixtures/capability/adaptive-compute-v03-prereg.json";
export const REPLAY_COMMAND = "npm run capability:adaptive-compute-v03";
export const CHECK_COMMAND = "npm run check:capability-adaptive-compute-v03";
export const MEASURE_COMMAND = "npx --yes tsx@4 --tsconfig ./tsconfig.json scripts/scp-v03-activity-measure.ts --suite=heldout";

const STRATEGY_ORDER = ["event-driven", "n4-full-scan", "hybrid"] as const;
export type StrategyId = (typeof STRATEGY_ORDER)[number];
export type Verdict = "RETAINED" | "REJECTED";

export const STRATEGY_LABEL: Record<StrategyId, string> = {
  "event-driven": "event-driven / K1",
  "n4-full-scan": "N=4 full-scan",
  hybrid: "hybrid",
};

export const STRATEGY_DESIGN: Record<StrategyId, string> = {
  "event-driven": "loop-k1fast-w4l8",
  "n4-full-scan": "loop-fsd4-w4l8",
  hybrid: "loop-hff-w4l8",
};

const TIMESTAMP_BASIS =
  "Fixed evidence epoch for adaptive-compute-v03. Replay writes this same value. It is not a wall clock.";

const RUN_MODE_REASON =
  "Training and held-out host cycles were measured with Icarus Verilog on hw/scp4d/tb/scp4d_loop_v03_activity_tb.v and committed. This replay does not re-run the simulator. Wall time is those host cycles divided by that strategy's own five-seed 45F median Fmax in MHz, the same formula as src/lib/capability/self-improvement-evaluator.ts. Seeds 9 and 13 stay evaluation-only for v0.1.30 and are not used here. The v0.1.30 percent and hold are not retuned.";

const POSITIONING =
  "Aethel Adaptive Compute Fabric is an evidence-driven adaptive processor. v0.3 asks whether a selector can choose different committed strategies for different activity classes and beat the best fixed strategy on held-out workloads. The record is simulation and place-and-route evidence. It is not a physical board result.";

const RULE =
  "For each declared workload class, choose the strategy with the lowest sum of training wall time across that class. Wall time is closed-loop host cycles divided by that design's own five-seed 45F median Fmax. A training cell is a cost input only when event-driven, N=4 full-scan, and hybrid are all bit-exact. An exact tie keeps the earlier of event-driven, N=4 full-scan, hybrid. Hybrid percent and hold stay 8 and 1. Seeds 9, 13, 31, 35, 53 and 59 are not cost inputs.";

export type Measure = {
  cycles: number;
  eng_cycles: number;
  evals: number;
  bit_exact: boolean;
  fsd_frames: number;
  k1_frames: number;
  design: string;
  module: string;
};

export type ActivityCell = {
  workload: WorkloadPlan["id"];
  seed: number;
  addr_w: number;
  fraction: number;
  frames: number;
  D: number;
  picked_per_frame: number;
  events: number;
  strategies: Record<StrategyId, Measure>;
};

export type ExcludedCell = ActivityCell & { reason: string };

type TrainFile = {
  format: "adaptive-compute-v03-train";
  provenance: "icarus-verilog";
  iverilog: string;
  simulator: string;
  testbench: string;
  measure_script: string;
  generator: string;
  hybrid_percent: 8;
  hybrid_hold: 1;
  addr_w_rtl: 11;
  fmax_source: string;
  cells: ActivityCell[];
  excluded: ExcludedCell[];
};

type HeldFile = {
  format: "adaptive-compute-v03-heldout";
  provenance: "icarus-verilog";
  iverilog: string;
  cells: ActivityCell[];
};

export type ClassChoice = {
  strategy: StrategyId;
  label: string;
  fraction: number;
  frames: number;
  addr: number[];
  basis: string;
  prior_wall_us: Record<StrategyId, number>;
  prior_wall_us_6: Record<StrategyId, number>;
  cells: number;
};

export type FrozenPrediction = {
  format: "adaptive-compute-v03-prediction";
  evaluator_version: typeof EVALUATOR_VERSION;
  rule: string;
  tie_break: string;
  percent: 8;
  hold: 1;
  percent_hold_note: string;
  plan_note: string;
  tuned_on_seeds: number[];
  not_used_for_tuning: number[];
  held_out_seeds: number[];
  held_out_measured_in_this_document: false;
  fmax_mhz: Record<StrategyId, number>;
  fmax_source: "fixtures/scp/v0119-industry-benchmark.json";
  classes: Record<WorkloadPlan["id"], ClassChoice>;
  workload_order: WorkloadPlan["id"][];
};

type DesignFacts = {
  id: string;
  fmax: number;
  n: number;
  routed: number;
  seeds: number;
  resources: { seed: number; lut: number; ff: number; bram: number };
};

export type SuiteStrategy = { strategy: StrategyId; label: string; wall_us: number; wall_us_6: number };

export type ReportCell = {
  workload: WorkloadPlan["id"];
  workload_label: string;
  seed: number;
  addr_w: number;
  fraction: number;
  frames: number;
  D: number;
  events: number;
  synthetic: false;
  used_for_prediction: false;
  predicted_strategy: StrategyId;
  strategies: Record<StrategyId, {
    strategy: StrategyId;
    label: string;
    design: string;
    module: string;
    cycles: number;
    eng_cycles: number;
    cycles_derivation: string;
    fmax_mhz: number;
    fmax_source: string;
    wall_us: number;
    wall_us_6: number;
    bit_exact: boolean;
    bit_exact_note: string;
    fsd_frames: number;
    k1_frames: number;
  }>;
  selected_wall_us: number;
  selected_wall_us_6: number;
  measured_best: StrategyId;
  prediction_matches_measured_best: boolean;
  selected_bit_exact: boolean;
};

export type AdaptiveV03Report = {
  format: "adaptive-compute-v03";
  evaluator_version: typeof EVALUATOR_VERSION;
  milestone: "4D-SCP v0.3";
  title: "Verified Adaptive Advantage";
  positioning: string;
  timestamp: typeof EVIDENCE_TIMESTAMP;
  timestamp_basis: string;
  run_mode: typeof RUN_MODE;
  run_mode_reason: string;
  evidence_label: "simulation / place-and-route evidence only";
  power: "needs real board";
  physical_validation: "not yet physically validated";
  processor_rewritten: false;
  v02_history: { fixture: "fixtures/capability/adaptive-compute-v02.json"; verdict: "REJECTED"; note: string };
  provenance: {
    kind: "icarus-verilog";
    iverilog: string;
    simulator: string;
    testbench: string;
    measure_script: string;
    generator: string;
    synthetic_cycle_model: false;
    note: string;
  };
  held_out: { seeds: number[]; used_to_fit: false; note: string };
  prediction: FrozenPrediction;
  prediction_sha256: string;
  prediction_hash_basis: string;
  ordering: { prediction_commit: string; prediction_file: string; heldout_file: string; note: string };
  cells: ReportCell[];
  suite: {
    definition: string;
    cells: number;
    by_strategy: SuiteStrategy[];
    adaptive_wall_us: number;
    adaptive_wall_us_6: number;
    best_fixed: { strategy: StrategyId; label: string; wall_us: number; wall_us_6: number };
    beats_best_fixed: boolean;
    improvement_us: number;
    improvement_us_6: number;
    improvement_percent: number;
    improvement_percent_6: number;
    distinct_strategies: StrategyId[];
  };
  correctness: { pass: boolean; summary: string; resimulated_in_this_replay: false };
  excluded_training: { workload: string; seed: number; addr_w: number; reason: string; bit_exact: Record<StrategyId, boolean> }[];
  resources: {
    source: "fixtures/scp/v0119-industry-benchmark.json";
    note: string;
    designs: { strategy: StrategyId; design: string; seed: number; lut: number; ff: number; bram: number; routed: number; seeds: number; fmax_mhz: number }[];
  };
  criteria: { id: number; title: string; status: "met" | "not met"; detail: string; readme: string }[];
  failures: string[];
  verdict: Verdict;
  reason: string;
  gate: { kind: "ImprovementGate"; pattern: "Self-improvement ImprovementGate"; retain: boolean; rule: string };
  replay: { command: string; check: string; fixture: string; measure: string };
  source_hashes: Record<string, string>;
};

function rec(v: unknown, path: string): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(`expected object ${path}`);
  return v as Record<string, unknown>;
}
function num(v: unknown, path: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`expected finite number ${path}`);
  return v;
}
function str(v: unknown, path: string): string {
  if (typeof v !== "string" || v.length === 0) throw new Error(`expected string ${path}`);
  return v;
}
function bool(v: unknown, path: string): boolean {
  if (typeof v !== "boolean") throw new Error(`expected boolean ${path}`);
  return v;
}

export function sha256Text(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}
function sha256File(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}
export function wallUs(cycles: number, fmaxMhz: number): number {
  return cycles / fmaxMhz;
}
export function round6(x: number): number {
  return Math.round(x * 1e6) / 1e6;
}

function readJson(root: string, rel: string): unknown {
  return JSON.parse(readFileSync(join(root, rel), "utf8")) as unknown;
}

function lowest(costs: Record<StrategyId, number>): StrategyId {
  let best: StrategyId = STRATEGY_ORDER[0];
  let bestCost = Infinity;
  for (const id of STRATEGY_ORDER) {
    if (costs[id] < bestCost) {
      best = id;
      bestCost = costs[id];
    }
  }
  return best;
}

function designFacts(designs: Record<string, unknown>, id: string): DesignFacts {
  const d = rec(designs[id], `designs.${id}`);
  const fmax = rec(d.fmax_mhz, `designs.${id}.fmax_mhz`);
  const seeds = d.seeds_45f;
  if (!Array.isArray(seeds)) throw new Error(`expected seeds_45f for ${id}`);
  const routed = seeds.filter((seed) => rec(seed, "seed").status === "routed").length;
  const resources = rec(d.resources_at_median_fmax_seed, `designs.${id}.resources`);
  return {
    id,
    fmax: num(fmax.median, `designs.${id}.fmax_mhz.median`),
    n: num(fmax.n, `designs.${id}.fmax_mhz.n`),
    routed,
    seeds: seeds.length,
    resources: {
      seed: num(resources.seed, "resources.seed"),
      lut: num(resources.lut, "resources.lut"),
      ff: num(resources.ff, "resources.ff"),
      bram: num(resources.bram, "resources.bram"),
    },
  };
}

function parseMeasure(v: unknown, path: string): Measure {
  const o = rec(v, path);
  return {
    cycles: num(o.cycles, `${path}.cycles`),
    eng_cycles: num(o.eng_cycles, `${path}.eng_cycles`),
    evals: num(o.evals, `${path}.evals`),
    bit_exact: bool(o.bit_exact, `${path}.bit_exact`),
    fsd_frames: num(o.fsd_frames, `${path}.fsd_frames`),
    k1_frames: num(o.k1_frames, `${path}.k1_frames`),
    design: str(o.design, `${path}.design`),
    module: str(o.module, `${path}.module`),
  };
}

function parseCell(v: unknown, path: string): ActivityCell {
  const o = rec(v, path);
  const strategies = rec(o.strategies, `${path}.strategies`);
  const workload = str(o.workload, `${path}.workload`);
  if (!WORKLOADS.some((item) => item.id === workload)) throw new Error(`unknown workload ${workload}`);
  return {
    workload: workload as WorkloadPlan["id"],
    seed: num(o.seed, `${path}.seed`),
    addr_w: num(o.addr_w, `${path}.addr_w`),
    fraction: num(o.fraction, `${path}.fraction`),
    frames: num(o.frames, `${path}.frames`),
    D: num(o.D, `${path}.D`),
    picked_per_frame: num(o.picked_per_frame, `${path}.picked_per_frame`),
    events: num(o.events, `${path}.events`),
    strategies: {
      "event-driven": parseMeasure(strategies["event-driven"], `${path}.event-driven`),
      "n4-full-scan": parseMeasure(strategies["n4-full-scan"], `${path}.n4-full-scan`),
      hybrid: parseMeasure(strategies.hybrid, `${path}.hybrid`),
    },
  };
}

function keyOf(cell: { workload: string; seed: number; addr_w: number }): string {
  return `${cell.workload}|${cell.seed}|${cell.addr_w}`;
}

function expectedKeys(seeds: readonly number[]): string[] {
  const keys: string[] = [];
  for (const workload of WORKLOADS) {
    for (const seed of seeds) {
      for (const addr of workload.addr) keys.push(`${workload.id}|${seed}|${addr}`);
    }
  }
  return keys;
}

export function readTrain(root: string): TrainFile {
  const raw = rec(readJson(root, TRAIN_PATH), "train");
  if (raw.format !== "adaptive-compute-v03-train") throw new Error("train format");
  if (raw.provenance !== "icarus-verilog") throw new Error("train provenance");
  if (num(raw.hybrid_percent, "hybrid_percent") !== 8 || num(raw.hybrid_hold, "hybrid_hold") !== 1) {
    throw new Error("training record retunes the v0.1.30 hybrid pair");
  }
  if (num(raw.addr_w_rtl, "addr_w_rtl") !== 11) throw new Error("training record moved ADDR_W");
  const cellsIn = raw.cells;
  const excludedIn = raw.excluded;
  if (!Array.isArray(cellsIn) || !Array.isArray(excludedIn)) throw new Error("train cells");
  const cells = cellsIn.map((item, i) => parseCell(item, `cells[${i}]`));
  const excluded = excludedIn.map((item, i) => {
    const cell = parseCell(item, `excluded[${i}]`);
    return { ...cell, reason: str(rec(item, `excluded[${i}]`).reason, `excluded[${i}].reason`) };
  });
  return {
    format: "adaptive-compute-v03-train",
    provenance: "icarus-verilog",
    iverilog: str(raw.iverilog, "iverilog"),
    simulator: str(raw.simulator, "simulator"),
    testbench: str(raw.testbench, "testbench"),
    measure_script: str(raw.measure_script, "measure_script"),
    generator: str(raw.generator, "generator"),
    hybrid_percent: 8,
    hybrid_hold: 1,
    addr_w_rtl: 11,
    fmax_source: str(raw.fmax_source, "fmax_source"),
    cells,
    excluded,
  };
}

function assertGrid(cells: readonly ActivityCell[], seeds: readonly number[], label: string): void {
  const keys = cells.map(keyOf);
  const want = expectedKeys(seeds);
  if (keys.length !== want.length || want.some((key) => !keys.includes(key))) {
    throw new Error(`${label} grid does not match the frozen plan`);
  }
  const seen = new Set<string>();
  for (const cell of cells) {
    const id = keyOf(cell);
    if (seen.has(id)) throw new Error(`duplicate ${label} cell ${id}`);
    seen.add(id);
    const plan = WORKLOADS.find((item) => item.id === cell.workload);
    if (!plan) throw new Error(`missing plan ${cell.workload}`);
    if (cell.fraction !== plan.fraction || cell.frames !== plan.frames) throw new Error(`${id} does not match the declared fraction or frames`);
    if (!plan.addr.includes(cell.addr_w)) throw new Error(`${id} addr is outside the plan`);
    if ((PROTECTED_SEEDS as readonly number[]).includes(cell.seed)) throw new Error(`${label} used a protected seed ${cell.seed}`);
  }
}

function readDesigns(root: string): Record<StrategyId, DesignFacts> {
  const benchmark = rec(readJson(root, "fixtures/scp/v0119-industry-benchmark.json"), "benchmark");
  const designs = rec(benchmark.designs, "designs");
  return {
    "event-driven": designFacts(designs, STRATEGY_DESIGN["event-driven"]),
    "n4-full-scan": designFacts(designs, STRATEGY_DESIGN["n4-full-scan"]),
    hybrid: designFacts(designs, STRATEGY_DESIGN.hybrid),
  };
}

function confirmPreregFmax(root: string, designs: Record<StrategyId, DesignFacts>): void {
  const prereg = rec(readJson(root, "fixtures/scp/v0130-prereg.json"), "prereg");
  const measured = rec(prereg.baselines_already_measured, "baselines");
  const k1 = num(rec(measured.pipelined_k1, "k1").fmax_mhz_median, "k1.fmax");
  const n4 = num(rec(measured.n4_full_scan, "n4").fmax_mhz_median, "n4.fmax");
  if (k1 !== designs["event-driven"].fmax) throw new Error("loop-k1fast median Fmax does not match v0.1.30 prereg");
  if (n4 !== designs["n4-full-scan"].fmax) throw new Error("loop-fsd4 median Fmax does not match v0.1.30 prereg");
  for (const id of STRATEGY_ORDER) {
    if (designs[id].n !== 5 || designs[id].routed !== 5) throw new Error(`${STRATEGY_DESIGN[id]} is not five routed 45F seeds`);
  }
}

export function buildPredictionAt(root: string): FrozenPrediction {
  const train = readTrain(root);
  const designs = readDesigns(root);
  confirmPreregFmax(root, designs);
  const prereg = readJson(root, PREREG_PATH);
  if (canonicalJson(prereg) !== canonicalJson(preregDocument())) throw new Error("v0.3 prereg does not match the declared plan");
  return buildPrediction(train, designs);
}

export function buildPrediction(train: TrainFile, designs: Record<StrategyId, DesignFacts>): FrozenPrediction {
  if (train.hybrid_percent !== 8 || train.hybrid_hold !== 1 || train.addr_w_rtl !== 11) {
    throw new Error("training record does not keep the frozen hybrid pair");
  }
  assertGrid(train.cells, TRAIN_SEEDS, "training");
  for (const cell of train.cells) {
    if (!(TRAIN_SEEDS as readonly number[]).includes(cell.seed)) throw new Error(`training seed ${cell.seed} is outside 17 and 23`);
    if ((HELD_OUT_SEEDS as readonly number[]).includes(cell.seed)) throw new Error("training contains a held-out seed");
    for (const id of STRATEGY_ORDER) {
      if (cell.strategies[id].bit_exact !== true) throw new Error(`training cell ${keyOf(cell)} ${id} is not bit-exact`);
      if (cell.strategies[id].design !== STRATEGY_DESIGN[id]) throw new Error(`design name ${cell.strategies[id].design}`);
    }
  }
  const fmax = {
    "event-driven": designs["event-driven"].fmax,
    "n4-full-scan": designs["n4-full-scan"].fmax,
    hybrid: designs.hybrid.fmax,
  } as Record<StrategyId, number>;
  const classes = {} as Record<WorkloadPlan["id"], ClassChoice>;
  for (const plan of WORKLOADS) {
    const group = train.cells.filter((cell) => cell.workload === plan.id);
    const prior = {} as Record<StrategyId, number>;
    for (const id of STRATEGY_ORDER) {
      prior[id] = group.reduce((sum, cell) => sum + wallUs(cell.strategies[id].cycles, fmax[id]), 0);
    }
    const rounded = {} as Record<StrategyId, number>;
    for (const id of STRATEGY_ORDER) rounded[id] = round6(prior[id]);
    classes[plan.id] = {
      strategy: lowest(prior),
      label: plan.label,
      fraction: plan.fraction,
      frames: plan.frames,
      addr: [...plan.addr],
      basis: `lowest training wall sum on seeds ${TRAIN_SEEDS.join(" and ")}`,
      prior_wall_us: prior,
      prior_wall_us_6: rounded,
      cells: group.length,
    };
  }
  return {
    format: "adaptive-compute-v03-prediction",
    evaluator_version: EVALUATOR_VERSION,
    rule: RULE,
    tie_break: "The lowest wall wins. An exact tie keeps the earlier of event-driven, N=4 full-scan, hybrid.",
    percent: 8,
    hold: 1,
    percent_hold_note: "The hybrid instance is compiled with PERCENT=8 and HOLD=1. Those are the frozen v0.1.30 pair. This selector does not sweep them, and it does not rewrite fixtures/scp/v0130-prereg.json.",
    plan_note: PLAN_NOTE,
    tuned_on_seeds: [...TRAIN_SEEDS],
    not_used_for_tuning: [...PROTECTED_SEEDS, ...HELD_OUT_SEEDS],
    held_out_seeds: [...HELD_OUT_SEEDS],
    held_out_measured_in_this_document: false,
    fmax_mhz: fmax,
    fmax_source: "fixtures/scp/v0119-industry-benchmark.json",
    classes,
    workload_order: WORKLOADS.map((item) => item.id),
  };
}

function readHeld(root: string): HeldFile {
  const raw = rec(readJson(root, HELD_PATH), "heldout");
  if (raw.format !== "adaptive-compute-v03-heldout") throw new Error("heldout format");
  if (raw.provenance !== "icarus-verilog") throw new Error("heldout provenance");
  const cellsIn = raw.cells;
  if (!Array.isArray(cellsIn)) throw new Error("heldout cells");
  return {
    format: "adaptive-compute-v03-heldout",
    provenance: "icarus-verilog",
    iverilog: str(raw.iverilog, "held.iverilog"),
    cells: cellsIn.map((item, i) => parseCell(item, `held[${i}]`)),
  };
}

function predictionCommit(root: string): string {
  return execFileSync("git", ["log", "-1", "--format=%H", "--", PREDICTION_PATH], { cwd: root, encoding: "utf8" }).trim();
}

const BIT_NOTE =
  "Bit-exact was checked in the Icarus run against scripts/scp-v0120-ede-model.ts: stepEde for event-driven, stepFsd for N=4 full-scan, and the percent-8 hold-1 frame plan for hybrid. This replay reads that flag and does not re-simulate the cell.";

function criteriaFor(facts: {
  three: boolean;
  fromPrior: boolean;
  frozen: boolean;
  correct: boolean;
  beats: boolean;
  gate: boolean;
}): AdaptiveV03Report["criteria"] {
  const titles = [
    "Same workload, multiple available strategies",
    "The controller predicts the strategy from prior measured evidence",
    "The prediction is frozen before held-out execution",
    "Correctness stays identical",
    "Wall-clock performance improves against the best fixed baseline",
    "Results are retained only when independently reproducible",
    "Physical FPGA results confirm the virtual measurements",
  ];
  const lines: { met: boolean; metLine: string; unmetLine: string }[] = [
    {
      met: facts.three,
      metLine: "Same workload, multiple available strategies. Event-driven/K1, N=4 full-scan, and hybrid are measured on every held-out cell.",
      unmetLine: "Same workload, multiple available strategies. A strategy is missing from a held-out cell.",
    },
    {
      met: facts.fromPrior,
      metLine: "The controller predicts the strategy from training seeds 17 and 23. Seeds 9, 13, 31, 35, 53 and 59 are not used to tune.",
      unmetLine: "The controller predicts the strategy from prior measured evidence. The training check failed.",
    },
    {
      met: facts.frozen,
      metLine: "The prediction is frozen. Its SHA-256 is computed before the held-out measurement file is read.",
      unmetLine: "The prediction is frozen. The hash was not committed before the held-out measurement file.",
    },
    {
      met: facts.correct,
      metLine: "Correctness of every strategy on every held-out cell stays on the bit-exact rule recorded by the Icarus run.",
      unmetLine: "Correctness failed. A held-out cell is not bit-exact for every strategy.",
    },
    {
      met: facts.beats,
      metLine: "Wall-clock performance improves against the best fixed baseline across the held-out suite.",
      unmetLine: "Wall-clock performance does not improve on the best fixed baseline. The selector ties or loses. The verdict is REJECTED.",
    },
    {
      met: facts.gate,
      metLine: "Results are retained only when the replay matches the fixture and the suite is strictly faster than the best fixed baseline.",
      unmetLine: "Results are retained only when independently reproducible. The gate was not applied.",
    },
    {
      met: false,
      metLine: "Physical FPGA results confirm the virtual measurements.",
      unmetLine: "Physical FPGA results are not in this record. Needs real board. Not yet physically validated.",
    },
  ];
  return lines.map((line, i) => ({
    id: i + 1,
    title: titles[i]!,
    status: line.met ? "met" : "not met",
    detail: line.met ? line.metLine : line.unmetLine,
    readme: `${i + 1}. ${line.met ? "Met" : "Not met"}. ${line.met ? line.metLine : line.unmetLine}`,
  }));
}

export function buildAdaptiveComputeV03Report(root: string): AdaptiveV03Report {
  const train = readTrain(root);
  const designs = readDesigns(root);
  confirmPreregFmax(root, designs);
  const prediction = buildPredictionAt(root);
  const predictionDocument = canonicalJson(prediction);
  const predictionSha = sha256Text(predictionDocument);
  const freeze = rec(readJson(root, FREEZE_PATH), "freeze");
  const committedPrediction = canonicalJson(readJson(root, PREDICTION_PATH));
  const held = readHeld(root);

  const failures: string[] = [];
  if (str(freeze.prediction_sha256, "freeze.sha") !== predictionSha) failures.push("The freeze file hash does not match the prediction built from training.");
  if (committedPrediction !== predictionDocument) failures.push("The committed prediction file does not match the prediction built from training.");
  if (prediction.held_out_measured_in_this_document !== false) failures.push("The prediction document claims to contain held-out measurements.");
  let orderingSha = "";
  try {
    orderingSha = predictionCommit(root);
    const listed = execFileSync("git", ["ls-tree", "-r", "--name-only", orderingSha], { cwd: root, encoding: "utf8" });
    if (listed.split("\n").includes(HELD_PATH)) failures.push("The prediction commit already contains the held-out measurement file.");
  } catch {
    failures.push("The prediction commit could not be read.");
  }

  assertGrid(held.cells, HELD_OUT_SEEDS, "held-out");
  for (const cell of held.cells) {
    if (!(HELD_OUT_SEEDS as readonly number[]).includes(cell.seed)) failures.push(`Held-out seed ${cell.seed} is outside 53 and 59.`);
    if ((TRAIN_SEEDS as readonly number[]).includes(cell.seed)) failures.push("A held-out cell uses a training seed.");
  }
  if (train.iverilog !== held.iverilog) failures.push("Training and held-out were not recorded with the same Icarus version string.");

  const cells: ReportCell[] = [];
  for (const plan of WORKLOADS) {
    for (const seed of HELD_OUT_SEEDS) {
      for (const addr of plan.addr) {
        const cell = held.cells.find((item) => item.workload === plan.id && item.seed === seed && item.addr_w === addr);
        if (!cell) throw new Error(`missing held-out ${plan.id} seed ${seed} ADDR_W ${addr}`);
        const strategies = {} as ReportCell["strategies"];
        for (const id of STRATEGY_ORDER) {
          const measured = cell.strategies[id];
          const wall = wallUs(measured.cycles, designs[id].fmax);
          strategies[id] = {
            strategy: id,
            label: STRATEGY_LABEL[id],
            design: measured.design,
            module: measured.module,
            cycles: measured.cycles,
            eng_cycles: measured.eng_cycles,
            cycles_derivation: `${HELD_PATH} host cycles from Icarus Verilog ${held.iverilog}`,
            fmax_mhz: designs[id].fmax,
            fmax_source: "fixtures/scp/v0119-industry-benchmark.json five-seed 45F median",
            wall_us: wall,
            wall_us_6: round6(wall),
            bit_exact: measured.bit_exact,
            bit_exact_note: BIT_NOTE,
            fsd_frames: measured.fsd_frames,
            k1_frames: measured.k1_frames,
          };
        }
        const costs = {
          "event-driven": strategies["event-driven"].wall_us,
          "n4-full-scan": strategies["n4-full-scan"].wall_us,
          hybrid: strategies.hybrid.wall_us,
        };
        const predicted = prediction.classes[plan.id].strategy;
        const selected = strategies[predicted];
        cells.push({
          workload: plan.id,
          workload_label: plan.label,
          seed,
          addr_w: addr,
          fraction: cell.fraction,
          frames: cell.frames,
          D: cell.D,
          events: cell.events,
          synthetic: false,
          used_for_prediction: false,
          predicted_strategy: predicted,
          strategies,
          selected_wall_us: selected.wall_us,
          selected_wall_us_6: selected.wall_us_6,
          measured_best: lowest(costs),
          prediction_matches_measured_best: lowest(costs) === predicted,
          selected_bit_exact: selected.bit_exact === true,
        });
      }
    }
  }

  const byStrategy: SuiteStrategy[] = STRATEGY_ORDER.map((strategy) => {
    const wall = cells.reduce((sum, cell) => sum + cell.strategies[strategy].wall_us, 0);
    return { strategy, label: STRATEGY_LABEL[strategy], wall_us: wall, wall_us_6: round6(wall) };
  });
  const adaptive = cells.reduce((sum, cell) => sum + cell.selected_wall_us, 0);
  const best = byStrategy.reduce((pick, item) => item.wall_us < pick.wall_us ? item : pick);
  const beats = adaptive < best.wall_us;
  const distinct = [...new Set(cells.map((cell) => cell.predicted_strategy))];
  const correct = cells.length > 0 && cells.every((cell) => STRATEGY_ORDER.every((id) => cell.strategies[id].bit_exact));
  const wallsMatch = cells.every((cell) => STRATEGY_ORDER.every((id) => {
    const item = cell.strategies[id];
    return item.wall_us === wallUs(item.cycles, item.fmax_mhz) && item.wall_us_6 === round6(item.wall_us);
  }));
  if (!wallsMatch) failures.push("A wall time does not equal host cycles divided by that strategy's median Fmax.");
  if (!correct) failures.push("A held-out strategy is not bit-exact.");
  if (distinct.length < 2) failures.push("The selector does not choose different strategies across the held-out suite.");
  if (!beats) failures.push("Suite wall time does not beat the best fixed baseline.");
  if (sha256Text(canonicalJson(prediction)) !== predictionSha) failures.push("The prediction hash was not stable.");

  const verdict: Verdict = failures.length === 0 ? "RETAINED" : "REJECTED";
  const criteria = criteriaFor({
    three: cells.every((cell) => STRATEGY_ORDER.every((id) => Number.isFinite(cell.strategies[id].wall_us))),
    fromPrior: prediction.tuned_on_seeds.join(",") === TRAIN_SEEDS.join(",") && cells.every((cell) => cell.used_for_prediction === false),
    frozen: failures.every((item) => !item.includes("freeze") && !item.includes("prediction commit") && !item.includes("prediction file")),
    correct,
    beats,
    gate: true,
  });
  const improvement = best.wall_us - adaptive;
  const improvementPercent = best.wall_us === 0 ? 0 : (improvement / best.wall_us) * 100;
  const chosen = WORKLOADS.map((plan) => `${plan.id}=${prediction.classes[plan.id].strategy}`).join(", ");
  const reason = verdict === "RETAINED"
    ? `RETAINED. The frozen selector (${chosen}) has held-out suite wall ${round6(adaptive)} µs. The best fixed baseline is ${best.label} at ${best.wall_us_6} µs. Improvement ${round6(improvement)} µs (${round6(improvementPercent)}%). Every held-out strategy is bit-exact under the Icarus check. The replay does not re-simulate.`
    : `REJECTED. Adaptive suite wall ${round6(adaptive)} µs against the best fixed baseline ${best.label} at ${best.wall_us_6} µs. Improvement ${round6(improvement)} µs. ${failures.join(" ")}`;

  const hashes: Record<string, string> = {};
  for (const rel of [TRAIN_PATH, HELD_PATH, PREDICTION_PATH, FREEZE_PATH, PREREG_PATH, "fixtures/scp/v0130-prereg.json", "fixtures/scp/v0119-industry-benchmark.json"]) {
    hashes[rel] = sha256File(readFileSync(join(root, rel)));
  }

  return {
    format: "adaptive-compute-v03",
    evaluator_version: EVALUATOR_VERSION,
    milestone: "4D-SCP v0.3",
    title: "Verified Adaptive Advantage",
    positioning: POSITIONING,
    timestamp: EVIDENCE_TIMESTAMP,
    timestamp_basis: TIMESTAMP_BASIS,
    run_mode: RUN_MODE,
    run_mode_reason: RUN_MODE_REASON,
    evidence_label: "simulation / place-and-route evidence only",
    power: "needs real board",
    physical_validation: "not yet physically validated",
    processor_rewritten: false,
    v02_history: {
      fixture: "fixtures/capability/adaptive-compute-v02.json",
      verdict: "REJECTED",
      note: "v0.2 predicted hybrid for every workload and tied the best fixed baseline at 0 µs. That fixture stays in place. v0.3 does not retune it.",
    },
    provenance: {
      kind: "icarus-verilog",
      iverilog: train.iverilog,
      simulator: train.simulator,
      testbench: train.testbench,
      measure_script: train.measure_script,
      generator: train.generator,
      synthetic_cycle_model: false,
      note: "Host cycles are the closed-loop TOTAL cycle counter from the Icarus run. They are not typed in and they are not taken from a synthetic cycle formula. Fmax values are the committed place-and-route medians. nextpnr was not re-run.",
    },
    held_out: {
      seeds: [...HELD_OUT_SEEDS],
      used_to_fit: false,
      note: "Seeds 53 and 59 use the same generator and the same declared fractions, frame counts, and address widths as training. They were measured after the prediction file was frozen.",
    },
    prediction,
    prediction_sha256: predictionSha,
    prediction_hash_basis: "SHA-256 of the canonical prediction JSON, including the trailing newline. Computed from the training measurement file and the committed Fmax medians, before the held-out measurement file is read.",
    ordering: {
      prediction_commit: orderingSha,
      prediction_file: PREDICTION_PATH,
      heldout_file: HELD_PATH,
      note: "git ls-tree on prediction_commit does not list the held-out measurement file. That commit is an ancestor of the commit that adds the held-out file.",
    },
    cells,
    suite: {
      definition: "Held-out seeds 53 and 59. Sparse and modest at ADDR_W 8, 10 and 12. Full-replacement burst (2 frames) and sustained (8 frames) at ADDR_W 8 and 10. A fixed baseline uses one strategy for every cell. The best fixed baseline is the lowest of those three sums.",
      cells: cells.length,
      by_strategy: byStrategy,
      adaptive_wall_us: adaptive,
      adaptive_wall_us_6: round6(adaptive),
      best_fixed: { strategy: best.strategy, label: best.label, wall_us: best.wall_us, wall_us_6: best.wall_us_6 },
      beats_best_fixed: beats,
      improvement_us: improvement,
      improvement_us_6: round6(improvement),
      improvement_percent: improvementPercent,
      improvement_percent_6: round6(improvementPercent),
      distinct_strategies: distinct,
    },
    correctness: {
      pass: correct,
      summary: correct
        ? `All three strategies are bit-exact on all ${cells.length} held-out cells under the flag recorded by the Icarus run. This replay does not re-simulate those cells. Selector: ${chosen}.`
        : `Correctness failed on ${cells.filter((cell) => !STRATEGY_ORDER.every((id) => cell.strategies[id].bit_exact)).map((cell) => `${cell.workload} seed ${cell.seed} ADDR_W ${cell.addr_w}`).join(", ")}.`,
      resimulated_in_this_replay: false,
    },
    excluded_training: train.excluded.map((cell) => ({
      workload: cell.workload,
      seed: cell.seed,
      addr_w: cell.addr_w,
      reason: cell.reason,
      bit_exact: {
        "event-driven": cell.strategies["event-driven"].bit_exact,
        "n4-full-scan": cell.strategies["n4-full-scan"].bit_exact,
        hybrid: cell.strategies.hybrid.bit_exact,
      },
    })),
    resources: {
      source: "fixtures/scp/v0119-industry-benchmark.json",
      note: "Committed place-and-route resources at the median-Fmax seed. Not re-measured in this replay. Power is not in these figures.",
      designs: STRATEGY_ORDER.map((strategy) => ({
        strategy,
        design: designs[strategy].id,
        seed: designs[strategy].resources.seed,
        lut: designs[strategy].resources.lut,
        ff: designs[strategy].resources.ff,
        bram: designs[strategy].resources.bram,
        routed: designs[strategy].routed,
        seeds: designs[strategy].seeds,
        fmax_mhz: designs[strategy].fmax,
      })),
    },
    criteria,
    failures,
    verdict,
    reason,
    gate: {
      kind: "ImprovementGate",
      pattern: "Self-improvement ImprovementGate",
      retain: verdict === "RETAINED",
      rule: "Retain only when the prediction hash matches the freeze file, the prediction commit does not contain the held-out file, seeds 9, 13, 31 and 35 are absent, wall time matches host cycles divided by the committed median Fmax, every held-out strategy is bit-exact, the selector uses more than one strategy, and the suite is strictly faster than the best fixed baseline. A tie is not an improvement. This gate does not rewrite the processor.",
    },
    replay: { command: REPLAY_COMMAND, check: CHECK_COMMAND, fixture: FIXTURE_PATH, measure: MEASURE_COMMAND },
    source_hashes: hashes,
  };
}

export function buildAdaptiveComputeV03Fixture(root: string): { text: string; report: AdaptiveV03Report } {
  const report = buildAdaptiveComputeV03Report(root);
  return { text: canonicalJson(report), report };
}

export const adaptiveComputeV03Gate = {
  kind: "ImprovementGate" as const,
  pattern: "Self-improvement ImprovementGate" as const,
  retain(report: { verdict: Verdict }): boolean {
    return report.verdict === "RETAINED";
  },
};

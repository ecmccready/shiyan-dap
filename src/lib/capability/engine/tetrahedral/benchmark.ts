/**
 * Benchmark one TetrahedralCell on the committed v0.3 held-out cells.
 * Reads fixtures/capability/adaptive-compute-v03.json. Does not modify it,
 * does not re-simulate RTL, and does not write into the Level 4 plant.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { seal } from "../hash";
import {
  LEARNING_PASSES,
  LAMBDA,
  MU,
  OBJECTIVE_FORMULA,
  OBJECTIVE_UNIT_NOTE,
  SAMPLE_NOTE,
  STRATEGY_ORDER,
  TetrahedralCell,
  type PassResult,
  type StrategyId,
  type TaskInput,
  type TaskStep,
  verifyEvidenceGate,
} from "./cell";
import { verifyClusterAssembly } from "./cluster";
import { verifyGeometry } from "./geometry";

export const FIXTURE_PATH = "fixtures/capability/tetrahedral-cell-v1.json";
export const SOURCE_FIXTURE = "fixtures/capability/adaptive-compute-v03.json";
export const SOURCE_FIXTURE_SHA256 = "8f2674c5b9a966799a2c90f37edde5c1c3685a958c47101ef7aaa96c716fafcf";
export const REPLAY_COMMAND = "npm run tetrahedral:benchmark";
export const CHECK_COMMAND = "npm run check:tetrahedral-cell";
export const STATUS_LABEL =
  "experimental, software simulation only, not a physical chip, not a challenge to or replacement for Google's TPU";

const WORKLOADS = ["sparse", "modest", "burst", "sustained"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function num(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${label} is not a finite number`);
  return value;
}

function text(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(`${label} is not text`);
  return value;
}

function flag(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") throw new Error(label);
  return value;
}

function strategyId(value: unknown, label: string): StrategyId {
  if (value === "event-driven" || value === "n4-full-scan" || value === "hybrid") return value;
  throw new Error(`${label} is not a known strategy`);
}

function parseStrategy(value: unknown, label: string): TaskInput["strategies"][StrategyId] {
  if (!isRecord(value)) throw new Error(label);
  if (typeof value.bit_exact !== "boolean") throw new Error(`${label}.bit_exact`);
  return {
    cycles: num(value.cycles, `${label}.cycles`),
    wall_us: num(value.wall_us, `${label}.wall_us`),
    wall_us_6: num(value.wall_us_6, `${label}.wall_us_6`),
    bit_exact: value.bit_exact,
  };
}

type SourceLoad = {
  readonly sha256: string;
  readonly iverilog: string;
  readonly simulator: string;
  readonly tasks: readonly TaskInput[];
  readonly suite_wall_us: number;
  readonly suite_wall_us_6: number;
  readonly suite_cells: number;
};

function loadSource(root: string): SourceLoad {
  const abs = join(root, SOURCE_FIXTURE);
  const bytes = readFileSync(abs);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (sha256 !== SOURCE_FIXTURE_SHA256) {
    throw new Error(`source fixture hash ${sha256} does not match ${SOURCE_FIXTURE_SHA256}`);
  }
  const parsed: unknown = JSON.parse(bytes.toString("utf8"));
  if (!isRecord(parsed)) throw new Error("source fixture is not an object");
  const provenance = parsed.provenance;
  const suite = parsed.suite;
  const prediction = parsed.prediction;
  if (!isRecord(provenance) || !isRecord(suite) || !isRecord(prediction)) throw new Error("source fixture is missing provenance, suite, or prediction");
  const order = prediction.workload_order;
  if (!Array.isArray(order) || order.join(",") !== WORKLOADS.join(",")) {
    throw new Error("source workload order is not sparse, modest, burst, sustained");
  }
  if (!Array.isArray(parsed.cells)) throw new Error("source cells are missing");
  const tasks: TaskInput[] = parsed.cells.map((cell, index) => {
    if (!isRecord(cell) || !isRecord(cell.strategies)) throw new Error(`cell ${index} is malformed`);
    const seed = num(cell.seed, `cell ${index} seed`);
    if (seed !== 53 && seed !== 59) throw new Error(`cell ${index} seed ${seed} is outside 53 and 59`);
    const workload = text(cell.workload, `cell ${index} workload`);
    if (!WORKLOADS.includes(workload as (typeof WORKLOADS)[number])) throw new Error(`cell ${index} workload ${workload}`);
    const predicted = strategyId(cell.predicted_strategy, `cell ${index} predicted_strategy`);
    const strategies = {
      "event-driven": parseStrategy(cell.strategies["event-driven"], `cell ${index} event-driven`),
      "n4-full-scan": parseStrategy(cell.strategies["n4-full-scan"], `cell ${index} n4-full-scan`),
      hybrid: parseStrategy(cell.strategies.hybrid, `cell ${index} hybrid`),
    };
    return {
      workload,
      workload_label: text(cell.workload_label, `cell ${index} workload_label`),
      seed,
      addr_w: num(cell.addr_w, `cell ${index} addr_w`),
      fraction: num(cell.fraction, `cell ${index} fraction`),
      frames: num(cell.frames, `cell ${index} frames`),
      D: num(cell.D, `cell ${index} D`),
      events: num(cell.events, `cell ${index} events`),
      predicted_strategy: predicted,
      measured_best: strategyId(cell.measured_best, `cell ${index} measured_best`),
      selected_wall_us: num(cell.selected_wall_us, `cell ${index} selected_wall_us`),
      selected_wall_us_6: num(cell.selected_wall_us_6, `cell ${index} selected_wall_us_6`),
      selected_cycles: strategies[predicted].cycles,
      selected_bit_exact: flag(cell.selected_bit_exact, `cell ${index} selected_bit_exact`),
      strategies,
    };
  });
  if (tasks.length !== 20) throw new Error(`expected 20 held-out cells, found ${tasks.length}`);
  if (num(suite.cells, "suite.cells") !== 20) throw new Error("source suite cell count is not 20");
  const seeds = new Set(tasks.map((task) => task.seed));
  if (!seeds.has(53) || !seeds.has(59) || seeds.size !== 2) throw new Error("held-out seeds are not exactly 53 and 59");
  return {
    sha256,
    iverilog: text(provenance.iverilog, "provenance.iverilog"),
    simulator: text(provenance.simulator, "provenance.simulator"),
    tasks,
    suite_wall_us: num(suite.adaptive_wall_us, "suite.adaptive_wall_us"),
    suite_wall_us_6: num(suite.adaptive_wall_us_6, "suite.adaptive_wall_us_6"),
    suite_cells: 20,
  };
}

export type HeldOutSource = SourceLoad;

/** Same loader the one-cell benchmark uses. Does not modify the source fixture. */
export function loadHeldOutSource(root: string): HeldOutSource {
  return loadSource(root);
}

function comparability(iverilog: string): string {
  return [
    `The virtual chip figures are hardware-simulation microseconds: ${iverilog} closed-loop host cycles divided by the committed five-seed 45F place-and-route median Fmax.`,
    "That division is the wall-time formula already recorded in fixtures/capability/adaptive-compute-v03.json.",
    "The tetrahedral cell runs in Node/TypeScript as a software simulation.",
    "Its processing cost is counted arithmetic operations and comparisons, with verification operations counted separately.",
    "Hardware-simulation microseconds and counted software operations are not directly comparable as silicon speed.",
    "No silicon speedup is claimed.",
    "process.hrtime host timing is not stored in this fixture because it is not stable across runs and is not a hardware-simulation microsecond.",
  ].join(" ");
}

function sum(rows: readonly TaskStep[], pick: (row: TaskStep) => number): number {
  return rows.reduce((total, row) => total + pick(row), 0);
}

function passRecord(pass: number, result: PassResult) {
  const rowBase = sum(result.rows, (row) => row.base_operations);
  const rowVerification = sum(result.rows, (row) => row.verification_operations);
  return {
    pass,
    kind: "learning" as const,
    update_weights: result.update_weights,
    E_prediction: result.E_prediction,
    E_verification: result.E_verification,
    C_computation: result.C_computation,
    verification_operations: result.verification_operations,
    verification_overhead_percent: result.verification_overhead_percent,
    objective: result.objective,
    balance_norm_mean: result.balance_norm_mean,
    disagreements: result.disagreements,
    gate_errors: result.gate_errors,
    gate_checks: result.gate_checks,
    updates: result.updates,
    selector_agreements: result.selector_agreements,
    measured_best_agreements: result.measured_best_agreements,
    reference_output_agreements: result.reference_output_agreements,
    probes_rejected: result.probes_rejected,
    tasks: result.tasks,
    weights: result.weights,
    task_step_base_operations: rowBase,
    task_step_verification_operations: rowVerification,
    reduction_base_operations: result.C_computation - rowBase,
    reduction_verification_operations: result.verification_operations - rowVerification,
  };
}

function better(a: { objective: number; E_prediction: number; C_computation: number; pass: number }, b: typeof a): boolean {
  if (a.objective !== b.objective) return a.objective < b.objective;
  if (a.E_prediction !== b.E_prediction) return a.E_prediction < b.E_prediction;
  if (a.C_computation !== b.C_computation) return a.C_computation < b.C_computation;
  return a.pass < b.pass;
}

export function buildTetrahedralFixture(root: string): { text: string; hash: string } {
  const source = loadSource(root);
  const geometry = verifyGeometry();
  if (!geometry.pass) throw new Error("tetrahedral geometry verification failed");
  const cluster = verifyClusterAssembly();
  if (!cluster.pass) throw new Error(`cluster assembly failed: ${JSON.stringify(cluster)}`);
  const gate = verifyEvidenceGate();
  if (!gate.pass) throw new Error("evidence gate failed");

  const cell = new TetrahedralCell("benchmark-cell");
  const passes = [];
  let final: PassResult | null = null;
  for (let pass = 1; pass <= LEARNING_PASSES; pass += 1) {
    final = cell.runPass(source.tasks, true);
    passes.push(passRecord(pass, final));
  }
  if (!final) throw new Error("no learning pass ran");

  const minimizing = passes.reduce((best, item) => better(item, best) ? item : best);
  const selectedCycles = source.tasks.reduce((total, task) => total + task.selected_cycles, 0);
  const selectedWall = source.tasks.reduce((total, task) => total + task.selected_wall_us, 0);
  const bitExactTasks = source.tasks.filter((task) => task.selected_bit_exact).length;
  const selectorMatchesBest = source.tasks.filter((task) => task.predicted_strategy === task.measured_best).length;
  const experimentBase = passes.reduce((total, pass) => total + pass.C_computation, 0);
  const experimentVerification = passes.reduce((total, pass) => total + pass.verification_operations, 0);

  const byWorkload = WORKLOADS.map((workload) => {
    const rows = final.rows.filter((row) => row.workload === workload);
    return {
      workload,
      label: rows[0]?.workload_label ?? workload,
      tasks: rows.length,
      virtual_chip_wall_us: rows.reduce((total, row) => total + row.selected_wall_us, 0),
      virtual_chip_cycles: rows.reduce((total, row) => total + row.selected_cycles, 0),
      base_operations: rows.reduce((total, row) => total + row.base_operations, 0),
      verification_operations: rows.reduce((total, row) => total + row.verification_operations, 0),
      selector_agreements: rows.filter((row) => row.selector_agreement).length,
      measured_best_agreements: rows.filter((row) => row.measured_best_agreement).length,
      reference_output_agreements: rows.filter((row) => row.reference_output_agreement).length,
    };
  });

  const body = {
    format: "tetrahedral-cell-v1",
    status: STATUS_LABEL,
    power: "needs real board",
    physical_validation: "not yet physically validated",
    physical_fpga_or_chip_validation_claimed: false,
    replaces_virtual_chip: false,
    acquisition_gate: { status_line: "LOCKED", met_count: 0, condition_count: 5 },
    automatic_charging: false,
    contains_phi: false,
    clinical_claims: false,
    level_4_writes: false,
    module_directory: "src/lib/capability/engine/tetrahedral",
    objective_formula: OBJECTIVE_FORMULA,
    lambda: LAMBDA,
    mu: MU,
    objective_unit_note: OBJECTIVE_UNIT_NOTE,
    sample_note: SAMPLE_NOTE,
    channels: [
      { id: "know", label: "Know", vector: "v1" },
      { id: "know_how", label: "Know How", vector: "v2" },
      { id: "show", label: "Show", vector: "v3" },
      { id: "do", label: "Do", vector: "v4" },
    ],
    central_state: ["State", "Compute", "Evidence"],
    cluster_interface: "A TetrahedralCluster holds 4 TetrahedralCell instances or 4 child TetrahedralCluster nodes at v1, v2, v3, and v4. Messages pass along the edge between those directions.",
    comparability: comparability(source.iverilog),
    software_host_timing: {
      stored: false,
      reason: "process.hrtime.bigint varies across runs and hosts. It is excluded so this fixture matches byte-for-byte on replay. Counted operations are the processing-cost record.",
    },
    geometry,
    source: {
      fixture: SOURCE_FIXTURE,
      fixture_sha256: source.sha256,
      seeds: [53, 59],
      workloads: [...WORKLOADS],
      iverilog: source.iverilog,
      simulator: source.simulator,
      strategy_order: [...STRATEGY_ORDER],
      note: "Committed v0.3 numbers are copied from this file. The file is not modified. Icarus Verilog is not re-run. Seeds 9 and 13 are not read.",
    },
    virtual_chip: {
      unit: "hardware-simulation microseconds",
      tasks: source.tasks.length,
      suite_wall_us: source.suite_wall_us,
      suite_wall_us_6: source.suite_wall_us_6,
      selected_wall_us_sum: selectedWall,
      selected_wall_us_sum_matches_suite: selectedWall === source.suite_wall_us,
      selected_cycles_sum: selectedCycles,
      selected_bit_exact_tasks: bitExactTasks,
      selector_matches_measured_best_tasks: selectorMatchesBest,
      throughput_tasks_per_microsecond: source.tasks.length / source.suite_wall_us,
      microseconds_per_task: source.suite_wall_us / source.tasks.length,
      derived_from: "suite.adaptive_wall_us in the committed v0.3 fixture, which is the sum of selected hardware-simulation wall times",
    },
    tetrahedral_cell: {
      unit: "counted operations in a Node/TypeScript software simulation",
      cell_id: cell.id,
      cells_exercised: 1,
      cluster_used_for_throughput: false,
      learning_passes: LEARNING_PASSES,
      passes,
      final_pass: passes[passes.length - 1],
      minimizing_pass: {
        pass: minimizing.pass,
        objective: minimizing.objective,
        E_prediction: minimizing.E_prediction,
        E_verification: minimizing.E_verification,
        C_computation: minimizing.C_computation,
        tie_break: "lowest objective, then lowest E_prediction, then lowest C_computation, then the earliest pass",
      },
      experiment: {
        base_operations: experimentBase,
        verification_operations: experimentVerification,
        verification_overhead_percent: experimentBase + experimentVerification === 0
          ? 0
          : (experimentVerification / (experimentBase + experimentVerification)) * 100,
        throughput_tasks_per_operation: (source.tasks.length * LEARNING_PASSES) / (experimentBase + experimentVerification),
        operations_per_task_step: (experimentBase + experimentVerification) / (source.tasks.length * LEARNING_PASSES),
      },
      final_central_state: cell.centralState,
    },
    correctness: {
      tasks: final.tasks,
      selector_agreements: final.selector_agreements,
      measured_best_agreements: final.measured_best_agreements,
      reference_output_agreements: final.reference_output_agreements,
      probes_rejected: final.probes_rejected,
      committed_tasks: final.rows.filter((row) => row.committed).length,
      reference_selected_bit_exact_tasks: bitExactTasks,
      note: "reference_output_agreement means the committed strategy matches the frozen selector and both the action evidence and the reference selected_bit_exact flag are true. Bit-exact flags are read from the Icarus record. They are not recomputed.",
    },
    by_workload: byWorkload,
    tasks: final.rows,
    cluster,
    evidence_gate: gate,
    replay: {
      command: REPLAY_COMMAND,
      check: CHECK_COMMAND,
      fixture: FIXTURE_PATH,
    },
  };

  return seal(body, "fixture_sha256");
}

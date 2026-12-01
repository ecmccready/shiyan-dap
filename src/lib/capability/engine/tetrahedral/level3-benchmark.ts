/**
 * Level 3 benchmark: four Level 2 TetrahedralCluster nodes, sixteen cells.
 * The 20 committed v0.3 held-out tasks are partitioned across those clusters.
 * Each pass updates cells, exchanges evidence inside each Level 2 cluster,
 * then exchanges evidence across the four clusters. A neighbor cluster
 * re-checks evidence before the Level 3 cluster records a commit.
 * Unverified probes are rejected by that gate.
 * Software operation counts stay separate from Icarus hardware-simulation microseconds.
 *
 * Read-only with respect to the Level 4 plant and the frozen fixtures.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { seal } from "../hash";
import {
  SOURCE_FIXTURE,
  SOURCE_FIXTURE_SHA256,
  STATUS_LABEL,
  loadHeldOutSource,
} from "./benchmark";
import {
  LEARNING_PASSES,
  LAMBDA,
  MU,
  OBJECTIVE_FORMULA,
  OBJECTIVE_UNIT_NOTE,
  STRATEGY_ORDER,
  TetrahedralCell,
  verifyEvidenceGate,
  type StrategyId,
  type TaskInput,
  type TaskStep,
  type Weights,
} from "./cell";
import { type Slot } from "./cluster";
import { CELL_SPECS } from "./cluster-benchmark";
import { NORMALIZED, PAIR_DOT_TARGET, TOLERANCE, OpCounter, type Vec3, type VectorId } from "./geometry";
import {
  LEVEL3_CELL_SPECS,
  LEVEL3_CLUSTER_SPECS,
  LEVEL3_PARTITION_RULE,
  LEVEL3_RECURSIVE_RULE,
  TetrahedralLevel3Cluster,
  level3Assignment,
  verifyLevel3Assembly,
} from "./level3";

export const LEVEL3_FIXTURE_PATH = "fixtures/capability/tetrahedral-cluster-l3-v1.json";
export const LEVEL3_REPLAY_COMMAND = "npm run tetrahedral:cluster-l3-benchmark";
export const LEVEL3_CHECK_COMMAND = "npm run check:tetrahedral-cluster-l3";
export const LEVEL3_CRITICAL_PATH_LABEL =
  "modeled parallel critical path across 16 cells / 4 clusters in software simulation, not hardware wall time";

const ONE_CELL_FIXTURE = "fixtures/capability/tetrahedral-cell-v1.json";
const LEVEL2_FIXTURE = "fixtures/capability/tetrahedral-cluster-l2-v1.json";
const HYBRID_FIXTURE = "fixtures/capability/hybrid-addrw12-fix-v1.json";
const ONE_CELL_SHA256 = "057b2472b65aa9430535180bafa08ad92dbb197b00efdf6db5457e378f52b528";
const LEVEL2_SHA256 = "eb6c223f81ade810031df2d919795755a5dbf8072a27f62de8b6e9afb0fb8d80";
const HYBRID_BODY_SHA256 = "9d6137974028f960ab8d16a189c2e71eaade7d4b5fad9a812e151663ba7c9361";
const HYBRID_FILE_SHA256 = "e128467fd4da45df927bbd861f83791d31334f429a2c6617170db30002cd59d3";
const HYBRID_FMAX = 39.474205017089844;
const SLOTS: readonly Slot[] = [0, 1, 2, 3];

const COORDINATION_NOTE =
  "Coordination operations are the coordination overhead. They are split into Level 2 intra-cluster coordination and Level 3 inter-cluster coordination. A directed route counts 1 distinct-vertex comparison, 5 arithmetic operations for the edge dot, 1 child-kind comparison, and 1 delivery. The receiver counts the comparisons that check delivery, edge tolerance, and decoded fields, including the round-trip of each weight component. Each intra-cluster mean and each inter-cluster mean counts the adds and the division over four weight snapshots. Level 3 route, delivery, and decode operations are charged to cell A of the sending cluster and cell A of the receiving cluster. Cell A is the representative. The inter-cluster mean is charged to every cell. These operations are not included in C_computation. JSON.parse materializes message fields and is not given an invented operation cost. Sequential total operations are base operations plus verification operations plus coordination operations.";

const PARALLEL_NOTE =
  "The driver runs the sixteen cells one after another in one Node process. The sequential total is every counted operation, including coordination overhead. Within a pass, local updates and Level 2 intra-cluster exchange are modeled as concurrent across the 16 cells. A cell's intra total is its base operations, its local verification, its intra-cluster peer verification, and its Level 2 coordination. Inter-cluster exchange starts only after every cluster has finished that intra work. Inter-cluster work is then modeled as concurrent across the 4 clusters. The pass depth is the maximum intra total plus the maximum inter total. Those two maxima can sit on different cells, so the depth can exceed every single cell's own sum. The four cells that hold 2 tasks, and the cells that receive their evidence, are what make the intra maximum longer than a 1-task cell. The depth is not a mean and it does not hide that imbalance. Passes are sequential because the next pass uses the averaged weights. This is the modeled parallel critical path across 16 cells / 4 clusters in software simulation, not hardware wall time.";

const INTRA_EVIDENCE_SOURCE =
  "peer check of the owning cell's evidence message before the Level 2 cluster accepts it. The bit_exact flag is the committed flag in fixtures/capability/adaptive-compute-v03.json. The cluster does not re-simulate RTL.";

const INTER_EVIDENCE_SOURCE =
  "neighbor-cluster check of the sending cluster's evidence message before the Level 3 cluster records the commit. The bit_exact flag is the committed flag in fixtures/capability/adaptive-compute-v03.json. The cluster does not re-simulate RTL.";

type ClusterId = (typeof LEVEL3_CLUSTER_SPECS)[number]["id"];
type CellFace = (typeof LEVEL3_CELL_SPECS)[number]["id"];

type MessageRecord = {
  readonly pass: number;
  readonly level: "level2-intra" | "level3-inter";
  readonly cluster: ClusterId | null;
  readonly from: Slot;
  readonly to: Slot;
  readonly from_id: string;
  readonly to_id: string;
  readonly kind: "weights" | "evidence";
  readonly edge_dot: number;
  readonly delivered: boolean;
};

type EvidenceItem = {
  readonly strategy: StrategyId;
  readonly verified: boolean;
  readonly committed: boolean;
  readonly committed_strategy: StrategyId | null;
  readonly probe_rejected: boolean;
};

type OwnedTask = {
  readonly task: TaskInput;
  readonly index: number;
};

type CellPass = {
  readonly cluster: ClusterId;
  readonly cluster_slot: Slot;
  readonly cluster_vector: VectorId;
  readonly id: CellFace;
  readonly cell_id: string;
  readonly slot: Slot;
  readonly vector: VectorId;
  readonly tasks: number;
  readonly base_operations: number;
  readonly local_verification_operations: number;
  readonly intra_cluster_verification_operations: number;
  readonly inter_cluster_verification_operations: number;
  readonly verification_operations: number;
  readonly level2_coordination_operations: number;
  readonly level3_coordination_operations: number;
  readonly coordination_operations: number;
  readonly intra_total_operations: number;
  readonly inter_total_operations: number;
  readonly total_operations: number;
};

type TaskOutcome = {
  readonly cluster: ClusterId;
  readonly cell: CellFace;
  readonly cell_id: string;
  readonly slot: Slot;
  readonly vector: VectorId;
  readonly workload: string;
  readonly workload_label: string;
  readonly seed: number;
  readonly addr_w: number;
  readonly predicted_strategy: StrategyId;
  readonly measured_best: StrategyId;
  readonly tetrahedral_predicted: StrategyId;
  readonly selected_wall_us: number;
  readonly selected_wall_us_6: number;
  readonly selected_bit_exact: boolean;
  readonly owner_committed: boolean;
  readonly intra_cluster_committed: boolean;
  readonly level3_committed: boolean;
  readonly committed_strategy: StrategyId | null;
  readonly intra_probe_rejected: boolean;
  readonly probe_rejected: boolean;
  readonly selector_agreement: boolean;
  readonly measured_best_agreement: boolean;
  readonly reference_output_agreement: boolean;
  readonly step_base_operations: number;
  readonly step_verification_operations: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sha256File(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function readStrategy(value: unknown, ops: OpCounter): StrategyId {
  ops.coordinate(1);
  if (value === "event-driven") return "event-driven";
  ops.coordinate(1);
  if (value === "n4-full-scan") return "n4-full-scan";
  ops.coordinate(1);
  if (value === "hybrid") return "hybrid";
  throw new Error("message strategy");
}

function chargeEdge(value: number, ops: OpCounter): void {
  ops.coordinate(1);
  const delta = value - PAIR_DOT_TARGET;
  ops.coordinate(1);
  const magnitude = Math.abs(delta);
  ops.coordinate(1);
  if (magnitude > TOLERANCE) throw new Error(`edge dot ${value} is outside tolerance`);
}

function chargeDelivery(inbox: readonly { body: string }[], body: string, ops: OpCounter): void {
  const last = inbox[inbox.length - 1];
  ops.coordinate(1);
  if (!last) throw new Error("message was not delivered");
  ops.coordinate(1);
  if (last.body !== body) throw new Error("delivered message body does not match");
}

function weightBody(pass: number, from: Slot, weights: Weights): string {
  return JSON.stringify({
    kind: "weights",
    pass,
    from,
    weights: STRATEGY_ORDER.map((id) => [weights[id][0], weights[id][1], weights[id][2]]),
  });
}

function readWeights(body: string, ops: OpCounter, expectedPass: number, expectedFrom: Slot): Weights {
  const parsed: unknown = JSON.parse(body);
  ops.coordinate(1);
  if (!isRecord(parsed) || parsed.kind !== "weights") throw new Error("weight message kind");
  ops.coordinate(1);
  if (parsed.pass !== expectedPass) throw new Error("weight message pass");
  ops.coordinate(1);
  if (parsed.from !== expectedFrom) throw new Error("weight message source");
  const rows: unknown = parsed.weights;
  ops.coordinate(1);
  if (!Array.isArray(rows) || rows.length !== STRATEGY_ORDER.length) throw new Error("weight message strategies");
  const out = {} as Record<StrategyId, Vec3>;
  STRATEGY_ORDER.forEach((id, index) => {
    const row: unknown = rows[index];
    ops.coordinate(1);
    if (!Array.isArray(row) || row.length !== 3) throw new Error("weight message width");
    const triple: number[] = [];
    for (const component of row) {
      ops.coordinate(1);
      if (typeof component !== "number" || !Number.isFinite(component)) throw new Error("weight message number");
      triple.push(component);
    }
    out[id] = [triple[0]!, triple[1]!, triple[2]!];
  });
  return out;
}

function sameWeights(parsed: Weights, snapshot: Weights, ops: OpCounter): void {
  for (const id of STRATEGY_ORDER) {
    for (let component = 0; component < 3; component += 1) {
      ops.coordinate(1);
      if (parsed[id][component] !== snapshot[id][component]) throw new Error("weight message did not round-trip");
    }
  }
}

function evidenceBody(pass: number, from: Slot, rows: readonly TaskStep[]): string {
  return JSON.stringify({
    kind: "evidence",
    pass,
    from,
    tasks: rows.map((row) => ({
      workload: row.workload,
      seed: row.seed,
      addr_w: row.addr_w,
      strategy: row.tetrahedral_predicted,
      verified: row.central.evidence.verified,
      committed: row.committed,
      committed_strategy: row.committed_strategy,
      probe_rejected: row.probe_rejected,
    })),
  });
}

function readEvidence(
  body: string,
  ops: OpCounter,
  expectedPass: number,
  expectedFrom: Slot,
  rows: readonly TaskStep[],
): EvidenceItem[] {
  const parsed: unknown = JSON.parse(body);
  ops.coordinate(1);
  if (!isRecord(parsed) || parsed.kind !== "evidence") throw new Error("evidence message kind");
  ops.coordinate(1);
  if (parsed.pass !== expectedPass) throw new Error("evidence message pass");
  ops.coordinate(1);
  if (parsed.from !== expectedFrom) throw new Error("evidence message source");
  const tasks: unknown = parsed.tasks;
  ops.coordinate(1);
  if (!Array.isArray(tasks) || tasks.length !== rows.length) throw new Error("evidence message length");
  return tasks.map((item, index) => {
    const row = rows[index]!;
    ops.coordinate(1);
    if (!isRecord(item)) throw new Error("evidence task");
    ops.coordinate(1);
    if (item.workload !== row.workload) throw new Error("evidence workload");
    ops.coordinate(1);
    if (item.seed !== row.seed) throw new Error("evidence seed");
    ops.coordinate(1);
    if (item.addr_w !== row.addr_w) throw new Error("evidence address width");
    const strategy = readStrategy(item.strategy, ops);
    ops.coordinate(1);
    if (strategy !== row.tetrahedral_predicted) throw new Error("evidence strategy");
    ops.coordinate(1);
    if (typeof item.verified !== "boolean" || item.verified !== row.central.evidence.verified) throw new Error("evidence flag");
    ops.coordinate(1);
    if (typeof item.committed !== "boolean" || item.committed !== row.committed) throw new Error("evidence commit");
    ops.coordinate(1);
    if (typeof item.probe_rejected !== "boolean" || item.probe_rejected !== row.probe_rejected) throw new Error("evidence probe");
    const committedStrategy = item.committed_strategy;
    ops.coordinate(1);
    if (!(committedStrategy === null || committedStrategy === "event-driven" || committedStrategy === "n4-full-scan" || committedStrategy === "hybrid")) {
      throw new Error("evidence committed strategy");
    }
    ops.coordinate(1);
    if (committedStrategy !== row.committed_strategy) throw new Error("evidence committed strategy mismatch");
    return {
      strategy,
      verified: item.verified,
      committed: item.committed,
      committed_strategy: committedStrategy,
      probe_rejected: item.probe_rejected,
    };
  });
}

function weightsEqual(left: Weights, right: Weights): boolean {
  return STRATEGY_ORDER.every((id) =>
    left[id][0] === right[id][0] && left[id][1] === right[id][1] && left[id][2] === right[id][2]);
}

function better(
  candidate: { objective: number; E_prediction: number; C_computation: number; pass: number },
  incumbent: { objective: number; E_prediction: number; C_computation: number; pass: number },
): boolean {
  if (candidate.objective !== incumbent.objective) return candidate.objective < incumbent.objective;
  if (candidate.E_prediction !== incumbent.E_prediction) return candidate.E_prediction < incumbent.E_prediction;
  if (candidate.C_computation !== incumbent.C_computation) return candidate.C_computation < incumbent.C_computation;
  return candidate.pass < incumbent.pass;
}

function requireNumber(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${label} is not a finite number`);
  return value;
}

function requireText(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(`${label} is not text`);
  return value;
}

type SoftwareColumn = {
  readonly cells: number;
  readonly base_operations: number;
  readonly verification_operations: number;
  readonly coordination_operations: number;
  readonly coordination_overhead_percent: number;
  readonly sequential_total_operations: number;
  readonly critical_path_operations: number;
  readonly final_pass: {
    readonly base_operations: number;
    readonly verification_operations: number;
    readonly coordination_operations: number;
    readonly sequential_total_operations: number;
    readonly critical_path_operations: number;
    readonly E_prediction: number;
    readonly E_verification: number;
    readonly C_computation: number;
    readonly objective: number;
    readonly selector_agreements: number;
    readonly measured_best_agreements: number;
    readonly reference_output_agreements: number;
    readonly probes_rejected: number;
    readonly tasks: number;
  };
};

function readSoftwareColumn(value: unknown, label: string, cells: number): SoftwareColumn {
  if (!isRecord(value)) throw new Error(label);
  const finalPass = value.final_pass;
  if (!isRecord(finalPass)) throw new Error(`${label}.final_pass`);
  const columnCells = requireNumber(value.cells, `${label}.cells`);
  if (columnCells !== cells) throw new Error(`${label} cell count`);
  return {
    cells: columnCells,
    base_operations: requireNumber(value.base_operations, `${label}.base_operations`),
    verification_operations: requireNumber(value.verification_operations, `${label}.verification_operations`),
    coordination_operations: requireNumber(value.coordination_operations, `${label}.coordination_operations`),
    coordination_overhead_percent: requireNumber(value.coordination_overhead_percent, `${label}.coordination_overhead_percent`),
    sequential_total_operations: requireNumber(value.sequential_total_operations, `${label}.sequential_total_operations`),
    critical_path_operations: requireNumber(value.critical_path_per_cell_operations, `${label}.critical_path_per_cell_operations`),
    final_pass: {
      base_operations: requireNumber(finalPass.base_operations, `${label}.final_pass.base_operations`),
      verification_operations: requireNumber(finalPass.verification_operations, `${label}.final_pass.verification_operations`),
      coordination_operations: requireNumber(finalPass.coordination_operations, `${label}.final_pass.coordination_operations`),
      sequential_total_operations: requireNumber(finalPass.sequential_total_operations, `${label}.final_pass.sequential_total_operations`),
      critical_path_operations: requireNumber(finalPass.critical_path_per_cell_operations, `${label}.final_pass.critical_path_per_cell_operations`),
      E_prediction: requireNumber(finalPass.E_prediction, `${label}.final_pass.E_prediction`),
      E_verification: requireNumber(finalPass.E_verification, `${label}.final_pass.E_verification`),
      C_computation: requireNumber(finalPass.C_computation, `${label}.final_pass.C_computation`),
      objective: requireNumber(finalPass.objective, `${label}.final_pass.objective`),
      selector_agreements: requireNumber(finalPass.selector_agreements, `${label}.final_pass.selector_agreements`),
      measured_best_agreements: requireNumber(finalPass.measured_best_agreements, `${label}.final_pass.measured_best_agreements`),
      reference_output_agreements: requireNumber(finalPass.reference_output_agreements, `${label}.final_pass.reference_output_agreements`),
      probes_rejected: requireNumber(finalPass.probes_rejected, `${label}.final_pass.probes_rejected`),
      tasks: requireNumber(finalPass.tasks, `${label}.final_pass.tasks`),
    },
  };
}

function loadFrozenColumns(root: string): { level1: SoftwareColumn; level2: SoftwareColumn } {
  const onePath = join(root, ONE_CELL_FIXTURE);
  const twoPath = join(root, LEVEL2_FIXTURE);
  const one = JSON.parse(readFileSync(onePath, "utf8")) as unknown;
  const two = JSON.parse(readFileSync(twoPath, "utf8")) as unknown;
  if (!isRecord(one) || !isRecord(two)) throw new Error("frozen tetrahedral fixture is not an object");
  if (one.fixture_sha256 !== ONE_CELL_SHA256) throw new Error("one-cell fixture hash drifted");
  if (two.fixture_sha256 !== LEVEL2_SHA256) throw new Error("Level 2 fixture hash drifted");
  if (two.level_3_measured !== false) throw new Error("Level 2 fixture must keep Level 3 unmeasured");
  const cell = one.tetrahedral_cell;
  if (!isRecord(cell) || !isRecord(cell.experiment) || !isRecord(cell.final_pass)) throw new Error("one-cell fixture shape");
  const oneBase = requireNumber(cell.experiment.base_operations, "level 1 base");
  const oneVerification = requireNumber(cell.experiment.verification_operations, "level 1 verification");
  const oneFinal = cell.final_pass;
  const oneFinalBase = requireNumber(oneFinal.C_computation, "level 1 final base");
  const oneFinalVerification = requireNumber(oneFinal.verification_operations, "level 1 final verification");
  const level1: SoftwareColumn = {
    cells: 1,
    base_operations: oneBase,
    verification_operations: oneVerification,
    coordination_operations: 0,
    coordination_overhead_percent: 0,
    sequential_total_operations: oneBase + oneVerification,
    critical_path_operations: oneBase + oneVerification,
    final_pass: {
      base_operations: oneFinalBase,
      verification_operations: oneFinalVerification,
      coordination_operations: 0,
      sequential_total_operations: oneFinalBase + oneFinalVerification,
      critical_path_operations: oneFinalBase + oneFinalVerification,
      E_prediction: requireNumber(oneFinal.E_prediction, "level 1 final E_prediction"),
      E_verification: requireNumber(oneFinal.E_verification, "level 1 final E_verification"),
      C_computation: oneFinalBase,
      objective: requireNumber(oneFinal.objective, "level 1 final objective"),
      selector_agreements: requireNumber(oneFinal.selector_agreements, "level 1 final selector"),
      measured_best_agreements: requireNumber(oneFinal.measured_best_agreements, "level 1 final measured"),
      reference_output_agreements: requireNumber(oneFinal.reference_output_agreements, "level 1 final reference"),
      probes_rejected: requireNumber(oneFinal.probes_rejected, "level 1 final probes"),
      tasks: requireNumber(oneFinal.tasks, "level 1 final tasks"),
    },
  };
  if (!isRecord(two.comparison) || !isRecord(two.experiment) || !isRecord(two.final_pass)) throw new Error("Level 2 fixture shape");
  const fromComparison = readSoftwareColumn(two.comparison.one_cell, "Level 2 copy of Level 1", 1);
  if (fromComparison.sequential_total_operations !== level1.sequential_total_operations
    || fromComparison.final_pass.selector_agreements !== level1.final_pass.selector_agreements
    || fromComparison.final_pass.probes_rejected !== level1.final_pass.probes_rejected) {
    throw new Error("Level 2 copy of the one-cell totals does not match the one-cell fixture");
  }
  const level2Experiment = {
    cells: 4,
    base_operations: two.experiment.base_operations,
    verification_operations: two.experiment.verification_operations,
    coordination_operations: two.experiment.coordination_operations,
    coordination_overhead_percent: two.experiment.coordination_overhead_percent,
    sequential_total_operations: two.experiment.sequential_total_operations,
    critical_path_per_cell_operations: two.experiment.critical_path_per_cell_operations,
    final_pass: {
      base_operations: two.final_pass.base_operations,
      verification_operations: two.final_pass.verification_operations,
      coordination_operations: two.final_pass.coordination_operations,
      sequential_total_operations: two.final_pass.sequential_total_operations,
      critical_path_per_cell_operations: two.final_pass.critical_path_per_cell_operations,
      E_prediction: two.final_pass.E_prediction,
      E_verification: two.final_pass.E_verification,
      C_computation: two.final_pass.C_computation,
      objective: two.final_pass.objective,
      selector_agreements: two.final_pass.selector_agreements,
      measured_best_agreements: two.final_pass.measured_best_agreements,
      reference_output_agreements: two.final_pass.reference_output_agreements,
      probes_rejected: two.final_pass.probes_rejected,
      tasks: two.final_pass.probes_offered,
    },
  };
  return { level1, level2: readSoftwareColumn(level2Experiment, "Level 2", 4) };
}

type HybridStrategy = { cycles: number; bit_exact: boolean; wall_us: number; wall_us_6: number; fmax_mhz: number };
type HybridCell = {
  workload: string;
  role: string;
  seed: number;
  addr_w: number;
  fraction: number;
  frames: number;
  strategies: Record<StrategyId, HybridStrategy>;
};

function loadVirtualChip(root: string): {
  suite_wall_us: number;
  suite_wall_us_6: number;
  always_hybrid_wall_us: number;
  always_hybrid_wall_us_6: number;
  bit_exact_tasks: number;
  tasks: number;
  iverilog: string;
  simulator: string;
  grid_cells: number;
  grid_regression: string;
  held_out_cells_compared: number;
  held_out_strategy_rows_compared: number;
  held_out_mismatches: number;
  addrw12: readonly {
    workload: string;
    seed: number;
    addr_w: number;
    frames: number;
    cycles: number;
    wall_us: number;
    wall_us_6: number;
    bit_exact: boolean;
    fmax_mhz: number;
  }[];
} {
  const source = JSON.parse(readFileSync(join(root, SOURCE_FIXTURE), "utf8")) as unknown;
  const hybridText = readFileSync(join(root, HYBRID_FIXTURE), "utf8");
  if (sha256File(join(root, SOURCE_FIXTURE)) !== SOURCE_FIXTURE_SHA256) throw new Error("v0.3 file hash drifted");
  if (sha256File(join(root, HYBRID_FIXTURE)) !== HYBRID_FILE_SHA256) throw new Error("hybrid file hash drifted");
  const hybrid = JSON.parse(hybridText) as unknown;
  if (!isRecord(source) || !isRecord(hybrid)) throw new Error("virtual chip fixture shape");
  if (hybrid.fixture_sha256 !== HYBRID_BODY_SHA256) throw new Error("hybrid body hash drifted");
  const suite = source.suite;
  const provenance = source.provenance;
  if (!isRecord(suite) || !isRecord(provenance) || !Array.isArray(source.cells)) throw new Error("v0.3 suite shape");
  const byStrategy = suite.by_strategy;
  if (!Array.isArray(byStrategy)) throw new Error("v0.3 strategy sums");
  const hybridSum = byStrategy.find((row) => isRecord(row) && row.strategy === "hybrid");
  if (!isRecord(hybridSum)) throw new Error("v0.3 hybrid sum");
  let bitExact = 0;
  for (const cell of source.cells) {
    if (!isRecord(cell) || cell.selected_bit_exact !== true) continue;
    const strategies = cell.strategies;
    if (!isRecord(strategies)) throw new Error("v0.3 cell strategies");
    const allExact = STRATEGY_ORDER.every((id) => isRecord(strategies[id]) && strategies[id].bit_exact === true);
    if (allExact) bitExact += 1;
  }
  if (bitExact !== 20 || source.cells.length !== 20) throw new Error("v0.3 held-out suite is not 20/20 bit-exact");
  const after = hybrid.after_fix;
  if (!isRecord(after) || !Array.isArray(after.cells_detail)) throw new Error("hybrid after_fix shape");
  const detail = after.cells_detail.filter(isRecord) as unknown as HybridCell[];
  const grid = detail.filter((cell) => cell.role === "v03-grid" && (cell.seed === 53 || cell.seed === 59));
  let compared = 0;
  let mismatches = 0;
  for (const cell of source.cells) {
    if (!isRecord(cell)) throw new Error("v0.3 cell");
    const match = grid.find((row) => row.workload === cell.workload && row.seed === cell.seed && row.addr_w === cell.addr_w && row.fraction === cell.fraction && row.frames === cell.frames);
    if (!match) {
      mismatches += 1;
      continue;
    }
    const strategies = cell.strategies;
    if (!isRecord(strategies)) throw new Error("v0.3 strategies");
    for (const id of STRATEGY_ORDER) {
      compared += 1;
      const prior = strategies[id];
      const next = match.strategies[id];
      if (!isRecord(prior) || prior.cycles !== next.cycles || prior.bit_exact !== next.bit_exact) mismatches += 1;
    }
  }
  if (grid.length !== 20 || compared !== 60 || mismatches !== 0) {
    throw new Error("held-out v0.3 grid cells are not unchanged in the hybrid record");
  }
  if (after.v03_grid_cycle_regression !== "none" || after.v03_grid_cells !== 40) {
    throw new Error("hybrid v0.3 grid regression flag drifted");
  }
  const wanted = [
    { workload: "burst", seed: 53, cycles: 11203 },
    { workload: "burst", seed: 59, cycles: 11185 },
    { workload: "sustained", seed: 53, cycles: 35754 },
    { workload: "sustained", seed: 59, cycles: 35761 },
  ];
  const addrw12 = wanted.map((want) => {
    const cell = detail.find((row) => row.role === "addrw12-full" && row.workload === want.workload && row.seed === want.seed && row.addr_w === 12);
    if (!cell) throw new Error(`missing ADDR_W 12 ${want.workload} seed ${want.seed}`);
    const hybridStrategy = cell.strategies.hybrid;
    if (hybridStrategy.cycles !== want.cycles || hybridStrategy.bit_exact !== true || hybridStrategy.fmax_mhz !== HYBRID_FMAX) {
      throw new Error(`ADDR_W 12 ${want.workload} seed ${want.seed} cycles drifted`);
    }
    return {
      workload: want.workload,
      seed: want.seed,
      addr_w: 12,
      frames: cell.frames,
      cycles: hybridStrategy.cycles,
      wall_us: hybridStrategy.wall_us,
      wall_us_6: hybridStrategy.wall_us_6,
      bit_exact: true,
      fmax_mhz: hybridStrategy.fmax_mhz,
    };
  });
  return {
    suite_wall_us: requireNumber(suite.adaptive_wall_us, "suite.adaptive_wall_us"),
    suite_wall_us_6: requireNumber(suite.adaptive_wall_us_6, "suite.adaptive_wall_us_6"),
    always_hybrid_wall_us: requireNumber(hybridSum.wall_us, "hybrid wall"),
    always_hybrid_wall_us_6: requireNumber(hybridSum.wall_us_6, "hybrid wall 6"),
    bit_exact_tasks: bitExact,
    tasks: 20,
    iverilog: requireText(provenance.iverilog, "provenance.iverilog"),
    simulator: requireText(provenance.simulator, "provenance.simulator"),
    grid_cells: 40,
    grid_regression: "none",
    held_out_cells_compared: 20,
    held_out_strategy_rows_compared: compared,
    held_out_mismatches: mismatches,
    addrw12,
  };
}

function gateTask(
  cell: TetrahedralCell,
  task: TaskInput,
  item: EvidenceItem,
  source: string,
  flagCounter: OpCounter,
): {
  flagMatches: boolean;
  committed: boolean;
  strategy: StrategyId | null;
  probeRejected: boolean;
  errors: number;
  checks: number;
} {
  flagCounter.verify(1);
  const flagMatches = item.verified === task.strategies[item.strategy].bit_exact;
  const commit = cell.commit(
    { strategy: item.strategy, kind: "task" },
    { verified: item.verified, strategy: item.strategy, source },
  );
  const probe = cell.commit(
    { strategy: item.strategy, kind: "probe" },
    { verified: false, strategy: item.strategy, source: "explicit unverified probe" },
  );
  const probeRejected = probe.committed === false && probe.reason === "unverified";
  let errors = 0;
  let checks = 0;
  checks += 1;
  if (commit.committed !== (item.verified === true)) errors += 1;
  checks += 1;
  if (!probeRejected) errors += 1;
  checks += 1;
  if (!flagMatches) errors += 1;
  return {
    flagMatches,
    committed: commit.committed,
    strategy: commit.strategy,
    probeRejected,
    errors,
    checks,
  };
}

export function buildTetrahedralLevel3Fixture(root: string): { text: string; hash: string } {
  const source = loadHeldOutSource(root);
  if (source.sha256 !== SOURCE_FIXTURE_SHA256) throw new Error("held-out source hash drifted");
  if (source.tasks.length !== 20) throw new Error("expected 20 held-out tasks");
  const frozen = loadFrozenColumns(root);
  const chip = loadVirtualChip(root);
  const gate = verifyEvidenceGate();
  if (!gate.pass) throw new Error("evidence gate failed");
  const assembly = verifyLevel3Assembly();
  if (!assembly.pass) throw new Error("Level 3 assembly failed");
  if (CELL_SPECS.map((spec) => spec.id).join(",") !== LEVEL3_CELL_SPECS.map((spec) => spec.id).join(",")) {
    throw new Error("Level 3 cell faces do not match the Level 2 cell faces");
  }

  const level3 = new TetrahedralLevel3Cluster();
  const buckets: OwnedTask[][][] = SLOTS.map(() => SLOTS.map(() => []));
  source.tasks.forEach((task, index) => {
    const assigned = level3Assignment(index);
    if (task.seed !== 53 && task.seed !== 59) throw new Error("task seed is outside 53 and 59");
    buckets[assigned.cluster_slot]![assigned.cell_slot]!.push({ task, index });
  });
  const tasksPerCluster = SLOTS.map((cluster) => SLOTS.reduce((total: number, cell) => total + buckets[cluster]![cell]!.length, 0));
  if (tasksPerCluster.some((count) => count !== 5)) throw new Error("partition is not 5 tasks per Level 2 cluster");
  const taskCounts = SLOTS.flatMap((cluster) => SLOTS.map((cell) => buckets[cluster]![cell]!.length));
  if (taskCounts.filter((count) => count === 2).length !== 4 || taskCounts.filter((count) => count === 1).length !== 12) {
    throw new Error("partition is not 4 cells with 2 tasks and 12 cells with 1 task");
  }

  const intraOps = SLOTS.map(() => SLOTS.map(() => new OpCounter()));
  const interOps = SLOTS.map(() => SLOTS.map(() => new OpCounter()));
  const messages: MessageRecord[] = [];
  const passes = [];
  let finalOutcomes: TaskOutcome[] = [];
  let weightsIdentical = true;
  let finalWeights: Weights | null = null;

  for (let pass = 1; pass <= LEARNING_PASSES; pass += 1) {
    const local = SLOTS.map((cluster) => SLOTS.map((cell) => {
      const owned = buckets[cluster]![cell]!;
      return level3.cellAt(cluster, cell).runPass(owned.map((item) => item.task), true);
    }));
    const baseAt = SLOTS.map((cluster) => SLOTS.map((cell) => level3.cellAt(cluster, cell).countedOperations.base));
    const intraAt = SLOTS.map((cluster) => SLOTS.map((cell) => intraOps[cluster]![cell]!.coordination));
    const interAt = SLOTS.map((cluster) => SLOTS.map((cell) => interOps[cluster]![cell]!.coordination));

    const intraPeerVerification: number[][] = SLOTS.map(() => SLOTS.map(() => 0));
    const intraMeans: Weights[] = [];
    let intraErrors = 0;
    let intraChecks = 0;
    const intraCommitted = SLOTS.map((cluster) => SLOTS.map((cell) => {
      const rows = local[cluster]![cell]!.rows;
      return rows.map(() => false);
    }));
    const intraProbeRejected = SLOTS.map((cluster) => SLOTS.map((cell) => {
      const rows = local[cluster]![cell]!.rows;
      return rows.map(() => false);
    }));

    for (const cluster of SLOTS) {
      const clusterCells = SLOTS.map((cell) => level3.cellAt(cluster, cell));
      const clusterCoord = intraOps[cluster]!;
      const snapshots = SLOTS.map((cell) => local[cluster]![cell]!.weights);
      const received: Weights[][] = SLOTS.map(() => new Array<Weights>(4));
      for (const from of SLOTS) {
        received[from]![from] = snapshots[from]!;
        for (const to of SLOTS) {
          if (from === to) continue;
          const body = weightBody(pass, from, snapshots[from]!);
          const message = level3.clusters[cluster]!.route(from, to, body, clusterCoord[from]);
          chargeDelivery(clusterCells[to]!.inbox, body, clusterCoord[to]!);
          chargeEdge(message.edge_dot, clusterCoord[to]!);
          const parsed = readWeights(body, clusterCoord[to]!, pass, from);
          sameWeights(parsed, snapshots[from]!, clusterCoord[to]!);
          received[to]![from] = parsed;
          messages.push({
            pass,
            level: "level2-intra",
            cluster: LEVEL3_CLUSTER_SPECS[cluster]!.id,
            from,
            to,
            from_id: `${LEVEL3_CLUSTER_SPECS[cluster]!.id}-${LEVEL3_CELL_SPECS[from]!.id}`,
            to_id: `${LEVEL3_CLUSTER_SPECS[cluster]!.id}-${LEVEL3_CELL_SPECS[to]!.id}`,
            kind: "weights",
            edge_dot: message.edge_dot,
            delivered: true,
          });
        }
      }
      for (const from of SLOTS) {
        const to = ((from + 1) % 4) as Slot;
        const rows = local[cluster]![from]!.rows;
        const owned = buckets[cluster]![from]!;
        const body = evidenceBody(pass, from, rows);
        const message = level3.clusters[cluster]!.route(from, to, body, clusterCoord[from]);
        chargeDelivery(clusterCells[to]!.inbox, body, clusterCoord[to]!);
        chargeEdge(message.edge_dot, clusterCoord[to]!);
        const decoded = readEvidence(body, clusterCoord[to]!, pass, from, rows);
        messages.push({
          pass,
          level: "level2-intra",
          cluster: LEVEL3_CLUSTER_SPECS[cluster]!.id,
          from,
          to,
          from_id: `${LEVEL3_CLUSTER_SPECS[cluster]!.id}-${LEVEL3_CELL_SPECS[from]!.id}`,
          to_id: `${LEVEL3_CLUSTER_SPECS[cluster]!.id}-${LEVEL3_CELL_SPECS[to]!.id}`,
          kind: "evidence",
          edge_dot: message.edge_dot,
          delivered: true,
        });
        const verificationBefore = clusterCells[to]!.countedOperations.verification;
        const flagCounter = new OpCounter();
        decoded.forEach((item, index) => {
          const task = owned[index]!.task;
          const verdict = gateTask(clusterCells[to]!, task, item, INTRA_EVIDENCE_SOURCE, flagCounter);
          intraChecks += verdict.checks;
          intraErrors += verdict.errors;
          const recorded = verdict.flagMatches
            && item.committed
            && verdict.committed
            && verdict.strategy === item.strategy
            && item.committed_strategy === item.strategy
            && verdict.probeRejected
            && item.probe_rejected;
          intraCommitted[cluster]![from]![index] = recorded;
          intraProbeRejected[cluster]![from]![index] = verdict.probeRejected;
        });
        intraPeerVerification[cluster]![to] = clusterCells[to]!.countedOperations.verification - verificationBefore + flagCounter.verification;
      }
      const means = SLOTS.map((cell) => {
        const group = SLOTS.map((from) => {
          const weights = received[cell]![from];
          if (!weights) throw new Error(`cell ${LEVEL3_CELL_SPECS[cell]!.id} is missing an intra-cluster snapshot`);
          return weights;
        });
        return clusterCells[cell]!.adoptMean([group[0]!, group[1]!, group[2]!, group[3]!], clusterCoord[cell]!);
      });
      if (!means.every((weights) => weightsEqual(weights, means[0]!))) {
        throw new Error(`pass ${pass} intra-cluster mean was not identical in ${LEVEL3_CLUSTER_SPECS[cluster]!.id}`);
      }
      intraMeans[cluster] = means[0]!;
    }

    const interPeerVerification: number[][] = SLOTS.map(() => SLOTS.map(() => 0));
    let interErrors = 0;
    let interChecks = 0;
    const outcomes: TaskOutcome[] = [];
    const receivedClusters: Weights[][] = SLOTS.map(() => new Array<Weights>(4));
    for (const from of SLOTS) {
      receivedClusters[from]![from] = intraMeans[from]!;
      for (const to of SLOTS) {
        if (from === to) continue;
        const body = weightBody(pass, from, intraMeans[from]!);
        const message = level3.outer.route(from, to, body, interOps[from]![0]);
        chargeDelivery(level3.clusters[to]!.inbox, body, interOps[to]![0]!);
        chargeEdge(message.edge_dot, interOps[to]![0]!);
        const parsed = readWeights(body, interOps[to]![0]!, pass, from);
        sameWeights(parsed, intraMeans[from]!, interOps[to]![0]!);
        receivedClusters[to]![from] = parsed;
        messages.push({
          pass,
          level: "level3-inter",
          cluster: null,
          from,
          to,
          from_id: LEVEL3_CLUSTER_SPECS[from]!.id,
          to_id: LEVEL3_CLUSTER_SPECS[to]!.id,
          kind: "weights",
          edge_dot: message.edge_dot,
          delivered: true,
        });
      }
    }

    for (const from of SLOTS) {
      const to = ((from + 1) % 4) as Slot;
      const owned = SLOTS.flatMap((cell) => buckets[from]![cell]!.map((item, index) => ({
        ...item,
        cell,
        row: local[from]![cell]!.rows[index]!,
        intra: intraCommitted[from]![cell]![index]!,
        intraProbe: intraProbeRejected[from]![cell]![index]!,
      })));
      const rows = owned.map((item) => item.row);
      const body = evidenceBody(pass, from, rows);
      const message = level3.outer.route(from, to, body, interOps[from]![0]);
      chargeDelivery(level3.clusters[to]!.inbox, body, interOps[to]![0]!);
      chargeEdge(message.edge_dot, interOps[to]![0]!);
      const decoded = readEvidence(body, interOps[to]![0]!, pass, from, rows);
      messages.push({
        pass,
        level: "level3-inter",
        cluster: null,
        from,
        to,
        from_id: LEVEL3_CLUSTER_SPECS[from]!.id,
        to_id: LEVEL3_CLUSTER_SPECS[to]!.id,
        kind: "evidence",
        edge_dot: message.edge_dot,
        delivered: true,
      });
      const representative = level3.cellAt(to, 0);
      const verificationBefore = representative.countedOperations.verification;
      const flagCounter = new OpCounter();
      decoded.forEach((item, index) => {
        const ownedTask = owned[index]!;
        const verdict = gateTask(representative, ownedTask.task, item, INTER_EVIDENCE_SOURCE, flagCounter);
        interChecks += verdict.checks;
        interErrors += verdict.errors;
        const level3Committed = verdict.flagMatches
          && ownedTask.intra
          && item.committed
          && verdict.committed
          && verdict.strategy === item.strategy
          && item.committed_strategy === item.strategy
          && verdict.probeRejected;
        const committedStrategy = level3Committed ? item.strategy : null;
        const selectorAgreement = level3Committed && committedStrategy === ownedTask.task.predicted_strategy;
        const measuredBestAgreement = level3Committed && committedStrategy === ownedTask.task.measured_best;
        const referenceAgreement = selectorAgreement && item.verified === true && ownedTask.task.selected_bit_exact === true;
        outcomes.push({
          cluster: LEVEL3_CLUSTER_SPECS[from]!.id,
          cell: LEVEL3_CELL_SPECS[ownedTask.cell]!.id,
          cell_id: `${LEVEL3_CLUSTER_SPECS[from]!.id}-${LEVEL3_CELL_SPECS[ownedTask.cell]!.id}`,
          slot: ownedTask.cell,
          vector: LEVEL3_CELL_SPECS[ownedTask.cell]!.vector,
          workload: ownedTask.task.workload,
          workload_label: ownedTask.task.workload_label,
          seed: ownedTask.task.seed,
          addr_w: ownedTask.task.addr_w,
          predicted_strategy: ownedTask.task.predicted_strategy,
          measured_best: ownedTask.task.measured_best,
          tetrahedral_predicted: ownedTask.row.tetrahedral_predicted,
          selected_wall_us: ownedTask.task.selected_wall_us,
          selected_wall_us_6: ownedTask.task.selected_wall_us_6,
          selected_bit_exact: ownedTask.task.selected_bit_exact,
          owner_committed: item.committed,
          intra_cluster_committed: ownedTask.intra,
          level3_committed: level3Committed,
          committed_strategy: committedStrategy,
          intra_probe_rejected: ownedTask.intraProbe,
          probe_rejected: verdict.probeRejected,
          selector_agreement: selectorAgreement,
          measured_best_agreement: measuredBestAgreement,
          reference_output_agreement: referenceAgreement,
          step_base_operations: ownedTask.row.base_operations,
          step_verification_operations: ownedTask.row.verification_operations,
        });
      });
      interPeerVerification[to]![0] = representative.countedOperations.verification - verificationBefore + flagCounter.verification;
    }

    const globalGroup = SLOTS.map((from) => {
      const weights = receivedClusters[0]![from];
      if (!weights) throw new Error("Level 3 weight exchange is missing a cluster snapshot");
      return weights;
    });
    for (const cluster of SLOTS) {
      for (const from of SLOTS) {
        const weights = receivedClusters[cluster]![from];
        if (!weights || !weightsEqual(weights, globalGroup[from]!)) {
          throw new Error("Level 3 clusters did not receive the same weight snapshots");
        }
      }
    }
    const globalMeans = SLOTS.flatMap((cluster) => SLOTS.map((cell) =>
      level3.cellAt(cluster, cell).adoptMean(
        [globalGroup[0]!, globalGroup[1]!, globalGroup[2]!, globalGroup[3]!],
        interOps[cluster]![cell]!,
      )));
    if (!globalMeans.every((weights) => weightsEqual(weights, globalMeans[0]!))) {
      throw new Error(`pass ${pass} Level 3 mean was not identical across the 16 cells`);
    }
    weightsIdentical = weightsIdentical && true;
    finalWeights = globalMeans[0]!;

    for (const cluster of SLOTS) {
      for (const cell of SLOTS) {
        if (level3.cellAt(cluster, cell).countedOperations.base !== baseAt[cluster]![cell]) {
          throw new Error("coordination changed a cell's base operations");
        }
      }
    }

    const cellRows: CellPass[] = SLOTS.flatMap((cluster) => SLOTS.map((cell) => {
      const spec = LEVEL3_CLUSTER_SPECS[cluster]!;
      const face = LEVEL3_CELL_SPECS[cell]!;
      const base = local[cluster]![cell]!.C_computation;
      const localVerification = local[cluster]![cell]!.verification_operations;
      const intraVerification = intraPeerVerification[cluster]![cell] ?? 0;
      const interVerification = interPeerVerification[cluster]![cell] ?? 0;
      const level2 = intraOps[cluster]![cell]!.coordination - intraAt[cluster]![cell]!;
      const level3Coordination = interOps[cluster]![cell]!.coordination - interAt[cluster]![cell]!;
      const verification = localVerification + intraVerification + interVerification;
      const coordination = level2 + level3Coordination;
      return {
        cluster: spec.id,
        cluster_slot: spec.slot,
        cluster_vector: spec.vector,
        id: face.id,
        cell_id: `${spec.id}-${face.id}`,
        slot: face.slot,
        vector: face.vector,
        tasks: buckets[cluster]![cell]!.length,
        base_operations: base,
        local_verification_operations: localVerification,
        intra_cluster_verification_operations: intraVerification,
        inter_cluster_verification_operations: interVerification,
        verification_operations: verification,
        level2_coordination_operations: level2,
        level3_coordination_operations: level3Coordination,
        coordination_operations: coordination,
        intra_total_operations: base + localVerification + intraVerification + level2,
        inter_total_operations: interVerification + level3Coordination,
        total_operations: base + verification + coordination,
      };
    }));

    const baseOperations = cellRows.reduce((total, row) => total + row.base_operations, 0);
    const localVerification = cellRows.reduce((total, row) => total + row.local_verification_operations, 0);
    const intraVerification = cellRows.reduce((total, row) => total + row.intra_cluster_verification_operations, 0);
    const interVerification = cellRows.reduce((total, row) => total + row.inter_cluster_verification_operations, 0);
    const verificationOperations = localVerification + intraVerification + interVerification;
    const level2Coordination = cellRows.reduce((total, row) => total + row.level2_coordination_operations, 0);
    const level3Coordination = cellRows.reduce((total, row) => total + row.level3_coordination_operations, 0);
    const coordinationOperations = level2Coordination + level3Coordination;
    const sequential = baseOperations + verificationOperations + coordinationOperations;
    const intraCritical = cellRows.reduce((max, row) => Math.max(max, row.intra_total_operations), 0);
    const interCritical = cellRows.reduce((max, row) => Math.max(max, row.inter_total_operations), 0);
    const critical = intraCritical + interCritical;
    const intraCell = cellRows.find((row) => row.intra_total_operations === intraCritical) ?? cellRows[0]!;
    const interCell = cellRows.find((row) => row.inter_total_operations === interCritical) ?? cellRows[0]!;
    const intraCriticalCells = cellRows.filter((row) => row.intra_total_operations === intraCritical).map((row) => row.cell_id);
    const interCriticalCells = cellRows.filter((row) => row.inter_total_operations === interCritical).map((row) => row.cell_id);
    const selectorAgreements = outcomes.filter((row) => row.selector_agreement).length;
    const measuredBestAgreements = outcomes.filter((row) => row.measured_best_agreement).length;
    const referenceAgreements = outcomes.filter((row) => row.reference_output_agreement).length;
    const probesRejected = outcomes.filter((row) => row.probe_rejected).length;
    const intraProbesRejected = outcomes.filter((row) => row.intra_probe_rejected).length;
    const localErrors = local.reduce((total, row) => row.reduce((sum, result) => sum + result.gate_errors, total), 0);
    const localChecks = local.reduce((total, row) => row.reduce((sum, result) => sum + result.gate_checks, total), 0);
    const disagreements = outcomes.length - selectorAgreements;
    const E_prediction = outcomes.length === 0 ? 0 : disagreements / outcomes.length;
    const gateChecks = localChecks + intraChecks + interChecks;
    const E_verification = gateChecks === 0 ? 0 : (localErrors + intraErrors + interErrors) / gateChecks;
    const objective = E_prediction + LAMBDA * E_verification + MU * baseOperations;
    if (outcomes.length !== 20) throw new Error("a pass did not cover every held-out task");
    if (cellRows.some((row) => row.total_operations !== row.intra_total_operations + row.inter_total_operations)) {
      throw new Error("cell totals do not split into intra and inter parts");
    }

    passes.push({
      pass,
      kind: "learning" as const,
      cells: cellRows,
      base_operations: baseOperations,
      local_verification_operations: localVerification,
      intra_cluster_verification_operations: intraVerification,
      inter_cluster_verification_operations: interVerification,
      verification_operations: verificationOperations,
      level2_intra_cluster_coordination_operations: level2Coordination,
      level3_inter_cluster_coordination_operations: level3Coordination,
      coordination_operations: coordinationOperations,
      sequential_total_operations: sequential,
      intra_critical_path_operations: intraCritical,
      inter_critical_path_operations: interCritical,
      modeled_parallel_critical_path_operations: critical,
      critical_path_per_cell_operations: critical,
      intra_critical_cell: intraCell.cell_id,
      intra_critical_cells: intraCriticalCells,
      intra_critical_cell_tasks: intraCell.tasks,
      inter_critical_cell: interCell.cell_id,
      inter_critical_cells: interCriticalCells,
      critical_cell: intraCell.cell_id,
      critical_cluster: intraCell.cluster,
      E_prediction,
      E_verification,
      C_computation: baseOperations,
      objective,
      lambda: LAMBDA,
      mu: MU,
      local_gate_errors: localErrors,
      local_gate_checks: localChecks,
      intra_gate_errors: intraErrors,
      intra_gate_checks: intraChecks,
      inter_gate_errors: interErrors,
      inter_gate_checks: interChecks,
      selector_agreements: selectorAgreements,
      measured_best_agreements: measuredBestAgreements,
      reference_output_agreements: referenceAgreements,
      probes_offered: outcomes.length,
      probes_rejected: probesRejected,
      intra_probes_rejected: intraProbesRejected,
      probe_rejection_rate: probesRejected / outcomes.length,
      intra_messages: 64,
      inter_messages: 16,
      messages: 80,
      weights_identical_after_barrier: true,
    });
    finalOutcomes = outcomes;
  }

  if (passes.length !== LEARNING_PASSES || !finalWeights) throw new Error("learning passes did not finish");
  const experimentBase = passes.reduce((total, pass) => total + pass.base_operations, 0);
  const experimentVerification = passes.reduce((total, pass) => total + pass.verification_operations, 0);
  const experimentLocal = passes.reduce((total, pass) => total + pass.local_verification_operations, 0);
  const experimentIntraVerification = passes.reduce((total, pass) => total + pass.intra_cluster_verification_operations, 0);
  const experimentInterVerification = passes.reduce((total, pass) => total + pass.inter_cluster_verification_operations, 0);
  const experimentLevel2 = passes.reduce((total, pass) => total + pass.level2_intra_cluster_coordination_operations, 0);
  const experimentLevel3 = passes.reduce((total, pass) => total + pass.level3_inter_cluster_coordination_operations, 0);
  const experimentCoordination = experimentLevel2 + experimentLevel3;
  const experimentSequential = passes.reduce((total, pass) => total + pass.sequential_total_operations, 0);
  const experimentCritical = passes.reduce((total, pass) => total + pass.modeled_parallel_critical_path_operations, 0);
  if (experimentVerification !== experimentLocal + experimentIntraVerification + experimentInterVerification) {
    throw new Error("verification operations are not local plus intra-cluster plus inter-cluster");
  }
  if (experimentSequential !== experimentBase + experimentVerification + experimentCoordination) {
    throw new Error("sequential total does not include every counted operation");
  }
  if (experimentCritical > experimentSequential) throw new Error("critical path exceeds the sequential total");
  const maxCellSum = passes.reduce((total, pass) => total + Math.max(...pass.cells.map((cell) => cell.total_operations)), 0);
  if (experimentCritical < maxCellSum) throw new Error("barrier critical path is below the busiest cell sum");

  const perCell = cellRowsOf(passes);
  const inboxOk = SLOTS.every((cluster) => SLOTS.every((cell) => level3.cellAt(cluster, cell).inbox.length === LEARNING_PASSES * 4));
  const clusterInboxOk = level3.clusters.every((cluster) => cluster.inbox.length === LEARNING_PASSES * 4);
  if (!inboxOk || !clusterInboxOk) throw new Error("inbox counts are not 4 messages per pass");
  const finalPass = passes[passes.length - 1]!;
  const minimizing = passes.reduce((best, pass) => better(pass, best) ? pass : best);
  const predictionSeries = passes.map((pass) => pass.E_prediction);
  const improvedSteps = predictionSeries.filter((value, index) => index > 0 && value < predictionSeries[index - 1]!).length;
  const probesOffered = passes.reduce((total, pass) => total + pass.probes_offered, 0);
  const probesRejected = passes.reduce((total, pass) => total + pass.probes_rejected, 0);
  const intraProbesRejected = passes.reduce((total, pass) => total + pass.intra_probes_rejected, 0);
  if (messages.length !== LEARNING_PASSES * 80) throw new Error(`expected ${LEARNING_PASSES * 80} messages`);
  if (messages.filter((message) => message.level === "level2-intra").length !== LEARNING_PASSES * 64) {
    throw new Error("intra-cluster message count drifted");
  }
  if (messages.filter((message) => message.level === "level3-inter").length !== LEARNING_PASSES * 16) {
    throw new Error("inter-cluster message count drifted");
  }

  const assignments = source.tasks.map((task, index) => {
    const assigned = level3Assignment(index);
    return {
      ...assigned,
      workload: task.workload,
      seed: task.seed,
      addr_w: task.addr_w,
    };
  });

  const ratio = (numerator: number, denominator: number) => numerator / denominator;
  const level3Column = {
    cells: 16,
    clusters: 4,
    base_operations: experimentBase,
    verification_operations: experimentVerification,
    local_verification_operations: experimentLocal,
    intra_cluster_verification_operations: experimentIntraVerification,
    inter_cluster_verification_operations: experimentInterVerification,
    coordination_operations: experimentCoordination,
    level2_intra_cluster_coordination_operations: experimentLevel2,
    level3_inter_cluster_coordination_operations: experimentLevel3,
    coordination_overhead_percent: experimentSequential === 0 ? 0 : (experimentCoordination / experimentSequential) * 100,
    level2_coordination_overhead_percent: experimentSequential === 0 ? 0 : (experimentLevel2 / experimentSequential) * 100,
    level3_coordination_overhead_percent: experimentSequential === 0 ? 0 : (experimentLevel3 / experimentSequential) * 100,
    verification_overhead_percent: experimentBase + experimentVerification === 0
      ? 0
      : (experimentVerification / (experimentBase + experimentVerification)) * 100,
    sequential_total_operations: experimentSequential,
    modeled_parallel_critical_path_operations: experimentCritical,
    critical_path_per_cell_operations: experimentCritical,
    critical_path_label: LEVEL3_CRITICAL_PATH_LABEL,
    final_pass: {
      base_operations: finalPass.base_operations,
      verification_operations: finalPass.verification_operations,
      coordination_operations: finalPass.coordination_operations,
      level2_intra_cluster_coordination_operations: finalPass.level2_intra_cluster_coordination_operations,
      level3_inter_cluster_coordination_operations: finalPass.level3_inter_cluster_coordination_operations,
      sequential_total_operations: finalPass.sequential_total_operations,
      modeled_parallel_critical_path_operations: finalPass.modeled_parallel_critical_path_operations,
      critical_path_per_cell_operations: finalPass.critical_path_per_cell_operations,
      E_prediction: finalPass.E_prediction,
      E_verification: finalPass.E_verification,
      C_computation: finalPass.C_computation,
      objective: finalPass.objective,
      selector_agreements: finalPass.selector_agreements,
      measured_best_agreements: finalPass.measured_best_agreements,
      reference_output_agreements: finalPass.reference_output_agreements,
      probes_rejected: finalPass.probes_rejected,
      tasks: finalPass.probes_offered,
      probe_rejection_rate: finalPass.probe_rejection_rate,
    },
  };

  const positions = LEVEL3_CLUSTER_SPECS.map((spec) => {
    const at = level3.outer.positions[spec.slot];
    const expected = NORMALIZED[spec.vector];
    if (at[0] !== expected[0] || at[1] !== expected[1] || at[2] !== expected[2]) {
      throw new Error(`cluster ${spec.id} is not positioned at ${spec.vector}`);
    }
    return { slot: spec.slot, id: spec.id, vector: spec.vector, at: [at[0], at[1], at[2]] as Vec3 };
  });

  const body = {
    format: "tetrahedral-cluster-l3-v1",
    status: STATUS_LABEL,
    level: 3,
    level_name: "Level 3",
    level_3_measured: true,
    level_4_measured: false,
    recursive_rule: LEVEL3_RECURSIVE_RULE,
    power: "needs real board",
    physical_validation: "not yet physically validated",
    physical_fpga_or_chip_validation_claimed: false,
    physical_allocator: false,
    replaces_virtual_chip: false,
    replaces_level_1_benchmark: false,
    replaces_level_2_benchmark: false,
    acquisition_gate: { status_line: "LOCKED", met_count: 0, condition_count: 5 },
    automatic_charging: false,
    contains_phi: false,
    clinical_claims: false,
    level_4_writes: false,
    not_a_tpu_challenge: true,
    module_directory: "src/lib/capability/engine/tetrahedral",
    objective_formula: OBJECTIVE_FORMULA,
    lambda: LAMBDA,
    mu: MU,
    objective_unit_note: OBJECTIVE_UNIT_NOTE,
    sample_note:
      "The sixteen cells learn on a partition of the same 20 committed v0.3 held-out cells. Agreement is in-sample on that partition. It is not a second held-out trial and it does not retune the frozen selector. Seeds 9 and 13 are not read. Wall time and cycle counts are copied for workload context and are not classifier inputs. Counted software operations are not hardware-simulation microseconds.",
    partition_rule: LEVEL3_PARTITION_RULE,
    load_imbalance: {
      tasks: 20,
      cells: 16,
      clusters: 4,
      tasks_per_cluster: 5,
      cells_with_one_task: 12,
      cells_with_two_tasks: 4,
      two_task_cells: ["W-A", "X-A", "Y-A", "Z-A"],
      note: "Twenty tasks do not divide evenly across sixteen cells. Cell A of each Level 2 cluster holds 2 tasks and the other three cells hold 1. The modeled critical path uses the maximum intra total, so a 2-task cell or the cell that receives that cell's evidence sets the intra depth. Averaging the twelve 1-task cells would hide that imbalance, and this record does not do that.",
      critical_path_observation: criticalPathObservation(passes),
    },
    coordination_note: COORDINATION_NOTE,
    parallel_note: PARALLEL_NOTE,
    critical_path_label: LEVEL3_CRITICAL_PATH_LABEL,
    critical_path_formula: "per pass, maximum intra-cell total plus maximum inter-cell total, then summed across the 8 sequential passes",
    software_unit: "counted operations in a Node/TypeScript software simulation",
    hardware_unit: "hardware-simulation microseconds",
    units_are_not_directly_comparable: true,
    silicon_speedup_claimed: false,
    comparability: comparability(source.iverilog),
    software_host_timing: {
      stored: false,
      reason: "process.hrtime.bigint varies across runs and hosts. It is excluded so this fixture matches byte-for-byte on replay. Counted operations are the processing-cost record.",
    },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. The file SHA-256 covers the sealed file bytes, including fixture_sha256, and is locked by scripts/check-tetrahedral-cluster-l3.ts. Storing the file hash inside the body would change the file bytes.",
    source: {
      fixture: SOURCE_FIXTURE,
      fixture_sha256: source.sha256,
      seeds: [53, 59],
      tasks: source.tasks.length,
      iverilog: source.iverilog,
      simulator: source.simulator,
      note: "Committed v0.3 numbers are copied from this file. The file is not modified. Icarus Verilog is not re-run. Seeds 9 and 13 are not read.",
    },
    one_cell_fixture: {
      fixture: ONE_CELL_FIXTURE,
      fixture_sha256: ONE_CELL_SHA256,
      cells_exercised: 1,
      read_directly: true,
    },
    level_2_fixture: {
      fixture: LEVEL2_FIXTURE,
      fixture_sha256: LEVEL2_SHA256,
      cells_exercised: 4,
      level_3_measured: false,
      read_directly: true,
    },
    virtual_chip: {
      unit: "hardware-simulation microseconds",
      simulator_label: "Icarus Verilog 12.0 simulation",
      fmax_mhz: HYBRID_FMAX,
      fmax_label: "pre-fix baseline Fmax. Place-and-route was not re-run after the ADDR_W 12 frame-buffer fix. This is not a post-fix Fmax.",
      not_directly_comparable_to_software_operation_counts: true,
      silicon_speedup_claimed: false,
      held_out_suite: {
        source: SOURCE_FIXTURE,
        source_sha256: SOURCE_FIXTURE_SHA256,
        tasks: chip.tasks,
        bit_exact_tasks: chip.bit_exact_tasks,
        adaptive_wall_us: chip.suite_wall_us,
        adaptive_wall_us_6: chip.suite_wall_us_6,
        always_hybrid_wall_us: chip.always_hybrid_wall_us,
        always_hybrid_wall_us_6: chip.always_hybrid_wall_us_6,
        unchanged_confirmation: {
          source: HYBRID_FIXTURE,
          body_sha256: HYBRID_BODY_SHA256,
          file_sha256: HYBRID_FILE_SHA256,
          v03_grid_cells: chip.grid_cells,
          v03_grid_cycle_regression: chip.grid_regression,
          held_out_cells_compared: chip.held_out_cells_compared,
          held_out_strategy_rows_compared: chip.held_out_strategy_rows_compared,
          held_out_mismatches: chip.held_out_mismatches,
          note: "The 20 held-out v0.3 cells, seeds 53 and 59, match the committed adaptive-compute-v03.json strategy cycles and bit-exact flags in the post-PR #62 hybrid record. That record also reports no cycle regression on all 40 existing v0.3 grid cells. The 20-task suite wall is the v0.3 adaptive wall, not a sum of the newly recovered ADDR_W 12 cells.",
        },
      },
      addrw12_full_replacement: {
        source: HYBRID_FIXTURE,
        body_sha256: HYBRID_BODY_SHA256,
        simulator: "Icarus Verilog 12.0 simulation",
        fmax_mhz: HYBRID_FMAX,
        fmax_basis: "pre-fix baseline Fmax. Place-and-route was not re-run.",
        unit: "host cycles, and hardware-simulation microseconds equal to cycles divided by the pre-fix baseline Fmax",
        not_directly_comparable_to_software_operation_counts: true,
        cells: chip.addrw12,
        note: "These four cells are the recovered ADDR_W 12 full-replacement burst and sustained rows for seeds 53 and 59. They were outside the original 20-cell v0.3 grid. Their wall times use the pre-fix baseline Fmax of 39.474205 MHz. They are Icarus Verilog 12.0 simulation results. They are not software operation counts and they are not a silicon speedup.",
      },
    },
    assembly,
    cluster: {
      clusters: 4,
      cells: 16,
      names: LEVEL3_CLUSTER_SPECS.map((spec) => spec.id),
      cell_faces: LEVEL3_CELL_SPECS.map((spec) => spec.id),
      positions,
      edge_dot_target: PAIR_DOT_TARGET,
      tolerance: TOLERANCE,
      messages: messages.length,
      delivered: messages.filter((message) => message.delivered).length,
      intra_messages: messages.filter((message) => message.level === "level2-intra").length,
      inter_messages: messages.filter((message) => message.level === "level3-inter").length,
      weights_identical_after_barrier: weightsIdentical,
      final_weights: finalWeights,
      inbox_messages_per_cell: LEARNING_PASSES * 4,
      inbox_messages_per_cluster: LEARNING_PASSES * 4,
    },
    messages,
    assignments,
    passes,
    per_cell: perCell,
    experiment: level3Column,
    final_pass: finalPass,
    minimizing_pass: {
      pass: minimizing.pass,
      objective: minimizing.objective,
      E_prediction: minimizing.E_prediction,
      E_verification: minimizing.E_verification,
      C_computation: minimizing.C_computation,
      tie_break: "lowest objective, then lowest E_prediction, then lowest C_computation, then the earliest pass",
    },
    convergence: {
      definition: "On this 20-task sample, convergence is the series of pass-level E_prediction. A step improves when E_prediction is strictly below the previous pass. The run meets the frozen selector when E_prediction is 0. This is in-sample on the Level 3 partition. It is not a second held-out trial.",
      E_prediction_by_pass: predictionSeries,
      improved_steps: improvedSteps,
      steps: LEARNING_PASSES - 1,
      reached_frozen_selector: predictionSeries[predictionSeries.length - 1] === 0,
      first_E_prediction: predictionSeries[0],
      final_E_prediction: predictionSeries[predictionSeries.length - 1],
    },
    correctness: {
      tasks: finalOutcomes.length,
      selector_agreements: finalPass.selector_agreements,
      measured_best_agreements: finalPass.measured_best_agreements,
      reference_output_agreements: finalPass.reference_output_agreements,
      probes_offered: probesOffered,
      probes_rejected: probesRejected,
      intra_probes_rejected: intraProbesRejected,
      probe_rejection_rate: probesOffered === 0 ? 0 : probesRejected / probesOffered,
      final_probes_offered: finalPass.probes_offered,
      final_probes_rejected: finalPass.probes_rejected,
      final_probe_rejection_rate: finalPass.probe_rejection_rate,
      note: "selector_agreement means the Level 3 cluster recorded a neighbor-cluster verified commit whose strategy equals the frozen selector, after the intra-cluster gate had also accepted that task. reference_output_agreement also requires the evidence flag and the reference selected_bit_exact flag. probe_rejected counts unverified probes refused by the neighbor-cluster gate. Intra-cluster probes are counted separately and must also be refused. Bit-exact flags are read from the Icarus record. They are not recomputed.",
    },
    tasks: finalOutcomes,
    evidence_gate: gate,
    comparison: {
      software_unit: "counted operations in a Node/TypeScript software simulation",
      hardware_unit: "hardware-simulation microseconds",
      hardware_wall_us_not_used_in_op_counts: true,
      workload_virtual_chip_suite_wall_us_6: chip.suite_wall_us_6,
      workload_always_hybrid_wall_us_6: chip.always_hybrid_wall_us_6,
      workload_note: "The virtual-chip suite wall is the committed hardware-simulation time of these 20 tasks. It is not a result of any software column. The ADDR_W 12 full-replacement wall times are a separate Icarus Verilog 12.0 record at the pre-fix baseline Fmax.",
      level_1: {
        ...frozen.level1,
        critical_path_label: "One cell has no parallel split and no inter-cell routing. Its critical path equals its sequential total. This is not hardware wall time.",
        fixture: ONE_CELL_FIXTURE,
        fixture_sha256: ONE_CELL_SHA256,
      },
      level_2: {
        ...frozen.level2,
        critical_path_label: "modeled parallel critical path across 4 cells in software simulation, not hardware wall time",
        fixture: LEVEL2_FIXTURE,
        fixture_sha256: LEVEL2_SHA256,
      },
      level_3: level3Column,
      operation_count_ratios: {
        sequential_level_2_over_level_1: ratio(frozen.level2.sequential_total_operations, frozen.level1.sequential_total_operations),
        sequential_level_3_over_level_1: ratio(experimentSequential, frozen.level1.sequential_total_operations),
        sequential_level_3_over_level_2: ratio(experimentSequential, frozen.level2.sequential_total_operations),
        critical_path_level_2_over_level_1: ratio(frozen.level2.critical_path_operations, frozen.level1.critical_path_operations),
        critical_path_level_3_over_level_1: ratio(experimentCritical, frozen.level1.critical_path_operations),
        critical_path_level_3_over_level_2: ratio(experimentCritical, frozen.level2.critical_path_operations),
        final_pass_sequential_level_3_over_level_1: ratio(finalPass.sequential_total_operations, frozen.level1.final_pass.sequential_total_operations),
        final_pass_sequential_level_3_over_level_2: ratio(finalPass.sequential_total_operations, frozen.level2.final_pass.sequential_total_operations),
        final_pass_critical_path_level_3_over_level_1: ratio(finalPass.modeled_parallel_critical_path_operations, frozen.level1.final_pass.critical_path_operations),
        final_pass_critical_path_level_3_over_level_2: ratio(finalPass.modeled_parallel_critical_path_operations, frozen.level2.final_pass.critical_path_operations),
        note: "These ratios divide counted software operations. A critical-path ratio below 1 means the modeled parallel depth, summed across passes, counts fewer operations than the compared sequential or critical-path total. It is not a hardware speedup and it is not a microsecond comparison. The sequential ratio includes coordination overhead. Hardware-simulation microseconds stay in their own columns.",
      },
    },
    replay: {
      command: LEVEL3_REPLAY_COMMAND,
      check: LEVEL3_CHECK_COMMAND,
      fixture: LEVEL3_FIXTURE_PATH,
      one_cell_fixture: ONE_CELL_FIXTURE,
      level_2_fixture: LEVEL2_FIXTURE,
      virtual_chip_fixture: SOURCE_FIXTURE,
      hybrid_fixture: HYBRID_FIXTURE,
    },
  };

  return seal(body, "fixture_sha256");
}

function criticalPathObservation(passes: readonly {
  cells: readonly { tasks: number; cell_id: string; intra_total_operations: number; level2_coordination_operations: number }[];
  intra_critical_path_operations: number;
  intra_critical_cells: readonly string[];
  inter_critical_cells: readonly string[];
}[]): string {
  const tied = passes.length === LEARNING_PASSES && passes.every((pass) => {
    const leaders = pass.cells.filter((cell) => cell.tasks === 2);
    const receivers = pass.cells.filter((cell) => cell.cell_id.endsWith("-B"));
    return leaders.length === 4
      && receivers.length === 4
      && leaders.every((cell) => cell.intra_total_operations === pass.intra_critical_path_operations)
      && pass.intra_critical_cells.length === 4
      && pass.inter_critical_cells.length === 4
      && receivers.every((cell) => leaders.every((leader) => cell.level2_coordination_operations > leader.level2_coordination_operations))
      && receivers.every((cell) => cell.intra_total_operations < pass.intra_critical_path_operations);
  });
  if (!tied) {
    return "The critical cell on each pass is the measured intra maximum recorded in that pass. It is not an average across the sixteen cells.";
  }
  return "On every pass the four cells that hold 2 tasks are tied for the intra maximum and for the inter maximum. Cell B of each cluster has higher Level 2 coordination than cell A because it receives cell A's two-task evidence. That extra coordination does not exceed the two-task cell total, so the critical path follows the four two-task cells.";
}

function cellRowsOf(passes: readonly { cells: readonly CellPass[] }[]): CellPass[] {
  const first = passes[0];
  if (!first) return [];
  return first.cells.map((seed) => {
    const rows = passes.flatMap((pass) => pass.cells.filter((cell) => cell.cell_id === seed.cell_id));
    const base = rows.reduce((total, row) => total + row.base_operations, 0);
    const localVerification = rows.reduce((total, row) => total + row.local_verification_operations, 0);
    const intraVerification = rows.reduce((total, row) => total + row.intra_cluster_verification_operations, 0);
    const interVerification = rows.reduce((total, row) => total + row.inter_cluster_verification_operations, 0);
    const level2 = rows.reduce((total, row) => total + row.level2_coordination_operations, 0);
    const level3Coordination = rows.reduce((total, row) => total + row.level3_coordination_operations, 0);
    const verification = localVerification + intraVerification + interVerification;
    const coordination = level2 + level3Coordination;
    return {
      ...seed,
      base_operations: base,
      local_verification_operations: localVerification,
      intra_cluster_verification_operations: intraVerification,
      inter_cluster_verification_operations: interVerification,
      verification_operations: verification,
      level2_coordination_operations: level2,
      level3_coordination_operations: level3Coordination,
      coordination_operations: coordination,
      intra_total_operations: base + localVerification + intraVerification + level2,
      inter_total_operations: interVerification + level3Coordination,
      total_operations: base + verification + coordination,
    };
  });
}

function comparability(iverilog: string): string {
  return [
    `The virtual chip figures are hardware-simulation microseconds: ${iverilog} closed-loop host cycles divided by the committed five-seed 45F place-and-route median Fmax.`,
    "The ADDR_W 12 full-replacement wall times use that same hybrid median, 39.474205 MHz, which is a pre-fix baseline because place-and-route was not re-run.",
    "That division is the wall-time formula already recorded in fixtures/capability/adaptive-compute-v03.json and fixtures/capability/hybrid-addrw12-fix-v1.json.",
    "Level 1, Level 2, and Level 3 run in Node/TypeScript as a software simulation.",
    "Their processing cost is counted arithmetic operations and comparisons.",
    "Verification operations and coordination operations are counted separately.",
    "The sequential total includes coordination overhead.",
    `The critical-path figure is the ${LEVEL3_CRITICAL_PATH_LABEL}.`,
    "Hardware-simulation microseconds and counted software operations are not directly comparable as silicon speed.",
    "No silicon speedup is claimed.",
    "process.hrtime host timing is not stored in this fixture because it is not stable across runs and is not a hardware-simulation microsecond.",
  ].join(" ");
}

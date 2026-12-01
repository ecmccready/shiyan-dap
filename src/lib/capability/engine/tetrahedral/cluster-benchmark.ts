/**
 * Level 2 benchmark: one TetrahedralCluster of four TetrahedralCell nodes.
 * Cells A–D sit at v1–v4. The 20 committed v0.3 held-out tasks are partitioned
 * across those cells. Evidence is checked again on the receiving cell before
 * the cluster records a commit. Software operation counts stay separate from
 * Icarus hardware-simulation microseconds.
 *
 * Read-only with respect to the Level 4 plant and the one-cell fixture.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { seal } from "../hash";
import {
  FIXTURE_PATH,
  SOURCE_FIXTURE,
  SOURCE_FIXTURE_SHA256,
  STATUS_LABEL,
  buildTetrahedralFixture,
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
import { TetrahedralCluster, type Slot } from "./cluster";
import { NORMALIZED, PAIR_DOT_TARGET, TOLERANCE, OpCounter, type Vec3, type VectorId } from "./geometry";

export const CLUSTER_FIXTURE_PATH = "fixtures/capability/tetrahedral-cluster-l2-v1.json";
export const CLUSTER_REPLAY_COMMAND = "npm run tetrahedral:cluster-benchmark";
export const CLUSTER_CHECK_COMMAND = "npm run check:tetrahedral-cluster";
export const ROUTE_COORDINATION_OPS = 8;
export const CRITICAL_PATH_LABEL =
  "modeled parallel critical path across 4 cells in software simulation, not hardware wall time";

export const CELL_SPECS = [
  { slot: 0, id: "A", name: "cell-A", vector: "v1" },
  { slot: 1, id: "B", name: "cell-B", vector: "v2" },
  { slot: 2, id: "C", name: "cell-C", vector: "v3" },
  { slot: 3, id: "D", name: "cell-D", vector: "v4" },
] as const satisfies readonly { slot: Slot; id: string; name: string; vector: VectorId }[];

const SLOTS: readonly Slot[] = [0, 1, 2, 3];

const PARTITION_RULE =
  "Tasks stay in the committed v0.3 cell order. Task index i is assigned to cell i modulo 4. Each cell receives 5 tasks. The assignment is a software partition. It is not a hardware placement.";

const COORDINATION_NOTE =
  "Coordination operations are the coordination overhead. Each directed route counts 1 distinct-vertex comparison, 5 arithmetic operations for the edge dot, 1 child-kind comparison, and 1 delivery. Receivers count the comparisons that check delivery, edge tolerance, and decoded fields, including the round-trip of each weight component. Each cell then counts the adds and the division that form the mean of the four weight snapshots. These operations are not included in C_computation. JSON.parse materializes message fields and is not given an invented operation cost. Sequential total operations are base operations plus verification operations plus coordination operations. Critical-path per-cell operations are the modeled parallel critical path across 4 cells in software simulation, not hardware wall time: within a pass the four cells are modeled as concurrent, the pass depth is the busiest cell's base plus verification plus coordination, and passes are sequential because the next pass uses the averaged weights. This is not a hardware wall-clock measurement and it is not in microseconds.";

const PARALLEL_NOTE =
  "The driver runs the four cells one after another in one Node process. The sequential total is every counted operation, including coordination overhead. The critical-path figure is a software model of parallel cells, not a second execution and not hardware wall time.";

const PEER_EVIDENCE_SOURCE =
  "peer check of the owning cell's evidence message before the Level 2 cluster records the commit. The bit_exact flag is the committed flag in fixtures/capability/adaptive-compute-v03.json. The cluster does not re-simulate RTL.";

type CellId = (typeof CELL_SPECS)[number]["id"];

type CellPass = {
  readonly id: CellId;
  readonly slot: Slot;
  readonly vector: VectorId;
  readonly tasks: number;
  readonly base_operations: number;
  readonly local_verification_operations: number;
  readonly peer_verification_operations: number;
  readonly verification_operations: number;
  readonly coordination_operations: number;
  readonly total_operations: number;
};

type ClusterPass = {
  readonly pass: number;
  readonly kind: "learning";
  readonly cells: readonly CellPass[];
  readonly base_operations: number;
  readonly verification_operations: number;
  readonly coordination_operations: number;
  readonly sequential_total_operations: number;
  readonly critical_path_per_cell_operations: number;
  readonly critical_cell: CellId;
  readonly E_prediction: number;
  readonly E_verification: number;
  readonly C_computation: number;
  readonly objective: number;
  readonly lambda: number;
  readonly mu: number;
  readonly local_gate_errors: number;
  readonly local_gate_checks: number;
  readonly peer_gate_errors: number;
  readonly peer_gate_checks: number;
  readonly selector_agreements: number;
  readonly measured_best_agreements: number;
  readonly reference_output_agreements: number;
  readonly probes_offered: number;
  readonly probes_rejected: number;
  readonly probe_rejection_rate: number;
  readonly messages: number;
  readonly weights_identical_after_barrier: boolean;
};

type MessageRecord = {
  readonly pass: number;
  readonly from: Slot;
  readonly to: Slot;
  readonly from_cell: CellId;
  readonly to_cell: CellId;
  readonly kind: "weights" | "evidence";
  readonly edge_dot: number;
  readonly delivered: boolean;
};

type TaskOutcome = {
  readonly cell: CellId;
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
  readonly cluster_committed: boolean;
  readonly committed_strategy: StrategyId | null;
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

function chargeDelivery(cell: TetrahedralCell, body: string, ops: OpCounter): void {
  const last = cell.inbox[cell.inbox.length - 1];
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

type EvidenceItem = {
  readonly strategy: StrategyId;
  readonly verified: boolean;
  readonly committed: boolean;
  readonly committed_strategy: StrategyId | null;
  readonly probe_rejected: boolean;
};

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

type OneCellReport = {
  readonly fixture_sha256: string;
  readonly tetrahedral_cell: {
    readonly cells_exercised: number;
    readonly learning_passes: number;
    readonly experiment: {
      readonly base_operations: number;
      readonly verification_operations: number;
      readonly verification_overhead_percent: number;
    };
    readonly final_pass: {
      readonly pass: number;
      readonly E_prediction: number;
      readonly E_verification: number;
      readonly C_computation: number;
      readonly verification_operations: number;
      readonly verification_overhead_percent: number;
      readonly objective: number;
      readonly selector_agreements: number;
      readonly measured_best_agreements: number;
      readonly reference_output_agreements: number;
      readonly probes_rejected: number;
      readonly tasks: number;
    };
  };
  readonly correctness: {
    readonly tasks: number;
    readonly selector_agreements: number;
    readonly measured_best_agreements: number;
    readonly reference_output_agreements: number;
    readonly probes_rejected: number;
  };
};

function loadOneCell(root: string): OneCellReport {
  const built = buildTetrahedralFixture(root);
  const onDisk = readFileSync(join(root, FIXTURE_PATH), "utf8");
  if (built.text !== onDisk || built.hash !== JSON.parse(onDisk).fixture_sha256) {
    throw new Error("the committed one-cell fixture does not match a fresh replay");
  }
  const report = JSON.parse(onDisk) as OneCellReport;
  if (report.fixture_sha256 !== "057b2472b65aa9430535180bafa08ad92dbb197b00efdf6db5457e378f52b528") {
    throw new Error(`one-cell fixture hash ${report.fixture_sha256} is not the committed 057b2472 fixture`);
  }
  if (report.tetrahedral_cell.cells_exercised !== 1) throw new Error("one-cell fixture is not a single cell");
  return report;
}

function comparability(iverilog: string): string {
  return [
    `The virtual chip figures are hardware-simulation microseconds: ${iverilog} closed-loop host cycles divided by the committed five-seed 45F place-and-route median Fmax.`,
    "That division is the wall-time formula already recorded in fixtures/capability/adaptive-compute-v03.json.",
    "The one-cell run and the Level 2 cluster run in Node/TypeScript as a software simulation.",
    "Their processing cost is counted arithmetic operations and comparisons.",
    "Verification operations and inter-cell coordination operations are counted separately.",
    "The sequential total includes coordination overhead.",
    `The critical-path per-cell figure is the ${CRITICAL_PATH_LABEL}.`,
    "Hardware-simulation microseconds and counted software operations are not directly comparable as silicon speed.",
    "No silicon speedup is claimed.",
    "process.hrtime host timing is not stored in this fixture because it is not stable across runs and is not a hardware-simulation microsecond.",
  ].join(" ");
}

export function buildTetrahedralClusterFixture(root: string): { text: string; hash: string } {
  const source = loadHeldOutSource(root);
  if (source.sha256 !== SOURCE_FIXTURE_SHA256) throw new Error("held-out source hash drifted");
  const oneCell = loadOneCell(root);
  const gate = verifyEvidenceGate();
  if (!gate.pass) throw new Error("evidence gate failed");

  const cells = CELL_SPECS.map((spec) => new TetrahedralCell(spec.name));
  const cluster = new TetrahedralCluster([cells[0]!, cells[1]!, cells[2]!, cells[3]!]);
  const coordination = SLOTS.map(() => new OpCounter());
  const partitions: TaskInput[][] = SLOTS.map(() => []);
  source.tasks.forEach((task, index) => {
    partitions[index % 4]!.push(task);
  });
  if (partitions.some((bucket) => bucket.length !== 5)) throw new Error("partition is not 5 tasks per cell");

  const positions = CELL_SPECS.map((spec) => {
    const at = cluster.positions[spec.slot];
    const expected = NORMALIZED[spec.vector];
    if (at[0] !== expected[0] || at[1] !== expected[1] || at[2] !== expected[2]) {
      throw new Error(`cell ${spec.id} is not positioned at ${spec.vector}`);
    }
    return { slot: spec.slot, id: spec.id, vector: spec.vector, at: [at[0], at[1], at[2]] as Vec3 };
  });

  const messages: MessageRecord[] = [];
  const passes: ClusterPass[] = [];
  let finalOutcomes: TaskOutcome[] = [];
  let weightsIdentical = true;
  let finalWeights: Weights | null = null;

  for (let pass = 1; pass <= LEARNING_PASSES; pass += 1) {
    const local = cells.map((cell, slot) => cell.runPass(partitions[slot]!, true));
    const snapshots = local.map((result) => result.weights);
    const coordinationAt = coordination.map((counter) => counter.coordination);
    const baseAt = cells.map((cell) => cell.countedOperations.base);
    const received: Weights[][] = SLOTS.map(() => new Array<Weights>(4));

    for (const from of SLOTS) {
      received[from]![from] = snapshots[from]!;
      for (const to of SLOTS) {
        if (from === to) continue;
        const body = weightBody(pass, from, snapshots[from]!);
        const message = cluster.route(from, to, body, coordination[from]);
        chargeDelivery(cells[to]!, body, coordination[to]!);
        chargeEdge(message.edge_dot, coordination[to]!);
        const parsed = readWeights(body, coordination[to]!, pass, from);
        sameWeights(parsed, snapshots[from]!, coordination[to]!);
        received[to]![from] = parsed;
        messages.push({
          pass,
          from,
          to,
          from_cell: CELL_SPECS[from]!.id,
          to_cell: CELL_SPECS[to]!.id,
          kind: "weights",
          edge_dot: message.edge_dot,
          delivered: true,
        });
      }
    }

    const outcomes: TaskOutcome[] = [];
    let peerErrors = 0;
    let peerChecks = 0;
    const peerVerification = [0, 0, 0, 0];
    for (const from of SLOTS) {
      const to = ((from + 1) % 4) as Slot;
      const rows = local[from]!.rows;
      const tasks = partitions[from]!;
      const body = evidenceBody(pass, from, rows);
      const message = cluster.route(from, to, body, coordination[from]);
      chargeDelivery(cells[to]!, body, coordination[to]!);
      chargeEdge(message.edge_dot, coordination[to]!);
      const decoded = readEvidence(body, coordination[to]!, pass, from, rows);
      messages.push({
        pass,
        from,
        to,
        from_cell: CELL_SPECS[from]!.id,
        to_cell: CELL_SPECS[to]!.id,
        kind: "evidence",
        edge_dot: message.edge_dot,
        delivered: true,
      });
      const verificationBefore = cells[to]!.countedOperations.verification;
      const flagCounter = new OpCounter();
      decoded.forEach((item, index) => {
        const task = tasks[index]!;
        const row = rows[index]!;
        flagCounter.verify(1);
        const flagMatches = item.verified === task.strategies[item.strategy].bit_exact;
        const commit = cells[to]!.commit(
          { strategy: item.strategy, kind: "task" },
          { verified: item.verified, strategy: item.strategy, source: PEER_EVIDENCE_SOURCE },
        );
        const probe = cells[to]!.commit(
          { strategy: item.strategy, kind: "probe" },
          { verified: false, strategy: item.strategy, source: "explicit unverified probe" },
        );
        const probeRejected = probe.committed === false && probe.reason === "unverified";
        peerChecks += 1;
        if (commit.committed !== (item.verified === true)) peerErrors += 1;
        peerChecks += 1;
        if (!probeRejected) peerErrors += 1;
        peerChecks += 1;
        if (!flagMatches) peerErrors += 1;
        const clusterCommitted = flagMatches
          && item.committed
          && commit.committed
          && commit.strategy === item.strategy
          && item.committed_strategy === item.strategy;
        const committedStrategy = clusterCommitted ? item.strategy : null;
        const selectorAgreement = clusterCommitted && committedStrategy === task.predicted_strategy;
        const measuredBestAgreement = clusterCommitted && committedStrategy === task.measured_best;
        const referenceAgreement = selectorAgreement && item.verified === true && task.selected_bit_exact === true;
        outcomes.push({
          cell: CELL_SPECS[from]!.id,
          slot: from,
          vector: CELL_SPECS[from]!.vector,
          workload: task.workload,
          workload_label: task.workload_label,
          seed: task.seed,
          addr_w: task.addr_w,
          predicted_strategy: task.predicted_strategy,
          measured_best: task.measured_best,
          tetrahedral_predicted: row.tetrahedral_predicted,
          selected_wall_us: task.selected_wall_us,
          selected_wall_us_6: task.selected_wall_us_6,
          selected_bit_exact: task.selected_bit_exact,
          owner_committed: item.committed,
          cluster_committed: clusterCommitted,
          committed_strategy: committedStrategy,
          probe_rejected: probeRejected,
          selector_agreement: selectorAgreement,
          measured_best_agreement: measuredBestAgreement,
          reference_output_agreement: referenceAgreement,
          step_base_operations: row.base_operations,
          step_verification_operations: row.verification_operations,
        });
      });
      peerVerification[to] = cells[to]!.countedOperations.verification - verificationBefore + flagCounter.verification;
    }

    const means = cells.map((cell, slot) => {
      const group = SLOTS.map((from) => {
        const weights = received[slot]![from];
        if (!weights) throw new Error(`cell ${CELL_SPECS[slot]!.id} is missing the snapshot from ${CELL_SPECS[from]!.id}`);
        return weights;
      });
      return cell.adoptMean([group[0]!, group[1]!, group[2]!, group[3]!], coordination[slot]!);
    });
    const passWeightsMatch = means.every((weights) => weightsEqual(weights, means[0]!));
    if (!passWeightsMatch) throw new Error(`pass ${pass} weight mean was not identical across the four cells`);
    weightsIdentical = weightsIdentical && passWeightsMatch;
    finalWeights = means[0]!;

    cells.forEach((cell, slot) => {
      if (cell.countedOperations.base !== baseAt[slot]) throw new Error("coordination changed a cell's base operations");
    });

    const cellRows: CellPass[] = CELL_SPECS.map((spec, slot) => {
      const localVerification = local[slot]!.verification_operations;
      const peer = peerVerification[slot] ?? 0;
      const verification = localVerification + peer;
      const base = local[slot]!.C_computation;
      const coordinationOps = coordination[slot]!.coordination - coordinationAt[slot]!;
      return {
        id: spec.id,
        slot: spec.slot,
        vector: spec.vector,
        tasks: partitions[slot]!.length,
        base_operations: base,
        local_verification_operations: localVerification,
        peer_verification_operations: peer,
        verification_operations: verification,
        coordination_operations: coordinationOps,
        total_operations: base + verification + coordinationOps,
      };
    });

    const baseOperations = cellRows.reduce((total, row) => total + row.base_operations, 0);
    const verificationOperations = cellRows.reduce((total, row) => total + row.verification_operations, 0);
    const localVerification = cellRows.reduce((total, row) => total + row.local_verification_operations, 0);
    const peerVerificationTotal = cellRows.reduce((total, row) => total + row.peer_verification_operations, 0);
    if (verificationOperations !== localVerification + peerVerificationTotal) {
      throw new Error("verification operations are not local checks plus the peer gate");
    }
    const coordinationOperations = cellRows.reduce((total, row) => total + row.coordination_operations, 0);
    const sequential = baseOperations + verificationOperations + coordinationOperations;
    const critical = cellRows.reduce((max, row) => Math.max(max, row.total_operations), 0);
    const criticalCell = cellRows.find((row) => row.total_operations === critical)?.id ?? "A";
    const selectorAgreements = outcomes.filter((row) => row.selector_agreement).length;
    const measuredBestAgreements = outcomes.filter((row) => row.measured_best_agreement).length;
    const referenceAgreements = outcomes.filter((row) => row.reference_output_agreement).length;
    const probesRejected = outcomes.filter((row) => row.probe_rejected).length;
    const localErrors = local.reduce((total, result) => total + result.gate_errors, 0);
    const localChecks = local.reduce((total, result) => total + result.gate_checks, 0);
    const disagreements = outcomes.length - selectorAgreements;
    const E_prediction = outcomes.length === 0 ? 0 : disagreements / outcomes.length;
    const gateChecks = localChecks + peerChecks;
    const E_verification = gateChecks === 0 ? 0 : (localErrors + peerErrors) / gateChecks;
    const C_computation = baseOperations;
    const objective = E_prediction + LAMBDA * E_verification + MU * C_computation;
    if (outcomes.length !== source.tasks.length) throw new Error("a pass did not cover every held-out task");
    if (cellRows.some((row) => row.tasks !== 5)) throw new Error("a cell did not keep 5 tasks");

    passes.push({
      pass,
      kind: "learning" as const,
      cells: cellRows,
      base_operations: baseOperations,
      verification_operations: verificationOperations,
      coordination_operations: coordinationOperations,
      sequential_total_operations: sequential,
      critical_path_per_cell_operations: critical,
      critical_cell: criticalCell,
      E_prediction,
      E_verification,
      C_computation,
      objective,
      lambda: LAMBDA,
      mu: MU,
      local_gate_errors: localErrors,
      local_gate_checks: localChecks,
      peer_gate_errors: peerErrors,
      peer_gate_checks: peerChecks,
      selector_agreements: selectorAgreements,
      measured_best_agreements: measuredBestAgreements,
      reference_output_agreements: referenceAgreements,
      probes_offered: outcomes.length,
      probes_rejected: probesRejected,
      probe_rejection_rate: probesRejected / outcomes.length,
      messages: 16,
      weights_identical_after_barrier: passWeightsMatch,
    });
    finalOutcomes = outcomes;
  }

  if (passes.length !== LEARNING_PASSES || !finalWeights) throw new Error("learning passes did not finish");
  const experimentBase = passes.reduce((total, pass) => total + pass.base_operations, 0);
  const experimentVerification = passes.reduce((total, pass) => total + pass.verification_operations, 0);
  const experimentCoordination = passes.reduce((total, pass) => total + pass.coordination_operations, 0);
  const experimentSequential = passes.reduce((total, pass) => total + pass.sequential_total_operations, 0);
  const experimentCritical = passes.reduce((total, pass) => total + pass.critical_path_per_cell_operations, 0);
  if (experimentSequential !== experimentBase + experimentVerification + experimentCoordination) {
    throw new Error("sequential total does not include every counted operation");
  }
  if (experimentCritical > experimentSequential) throw new Error("critical path exceeds the sequential total");
  const passMessages = messages.filter((message) => message.delivered).length;
  if (passMessages !== messages.length || messages.length !== LEARNING_PASSES * 16) {
    throw new Error(`expected ${LEARNING_PASSES * 16} delivered messages, found ${messages.length}`);
  }
  const weightMessages = messages.filter((message) => message.kind === "weights").length;
  const evidenceMessages = messages.filter((message) => message.kind === "evidence").length;
  if (weightMessages !== LEARNING_PASSES * 12 || evidenceMessages !== LEARNING_PASSES * 4) {
    throw new Error("message mix is not 12 weight messages and 4 evidence messages per pass");
  }

  const perCell = CELL_SPECS.map((spec) => {
    const rows = passes.flatMap((pass) => pass.cells.filter((cell) => cell.id === spec.id));
    const base = rows.reduce((total, row) => total + row.base_operations, 0);
    const verification = rows.reduce((total, row) => total + row.verification_operations, 0);
    const coordinationOps = rows.reduce((total, row) => total + row.coordination_operations, 0);
    return {
      id: spec.id,
      slot: spec.slot,
      vector: spec.vector,
      name: spec.name,
      tasks_per_pass: 5,
      inbox_messages: cells[spec.slot]!.inbox.length,
      base_operations: base,
      verification_operations: verification,
      coordination_operations: coordinationOps,
      total_operations: base + verification + coordinationOps,
    };
  });
  if (perCell.some((cell) => cell.inbox_messages !== LEARNING_PASSES * 4)) {
    throw new Error("a cell did not receive 4 messages per pass");
  }
  const busiest = perCell.reduce((best, cell) => cell.total_operations > best.total_operations ? cell : best);
  const finalPass = passes[passes.length - 1]!;
  const minimizing = passes.reduce((best, pass) => better(pass, best) ? pass : best);
  const predictionSeries = passes.map((pass) => pass.E_prediction);
  const improvedSteps = predictionSeries.filter((value, index) => index > 0 && value < predictionSeries[index - 1]!).length;
  const oneSequential = oneCell.tetrahedral_cell.experiment.base_operations + oneCell.tetrahedral_cell.experiment.verification_operations;
  const oneFinalSequential = oneCell.tetrahedral_cell.final_pass.C_computation + oneCell.tetrahedral_cell.final_pass.verification_operations;
  const probesOffered = passes.reduce((total, pass) => total + pass.probes_offered, 0);
  const probesRejected = passes.reduce((total, pass) => total + pass.probes_rejected, 0);

  const assignments = source.tasks.map((task, index) => ({
    index,
    cell: CELL_SPECS[index % 4]!.id,
    slot: (index % 4) as Slot,
    vector: CELL_SPECS[index % 4]!.vector,
    workload: task.workload,
    seed: task.seed,
    addr_w: task.addr_w,
  }));

  const body = {
    format: "tetrahedral-cluster-l2-v1",
    status: STATUS_LABEL,
    level: 2,
    level_name: "Level 2",
    level_3_measured: false,
    power: "needs real board",
    physical_validation: "not yet physically validated",
    physical_fpga_or_chip_validation_claimed: false,
    replaces_virtual_chip: false,
    replaces_one_cell_benchmark: false,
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
      "The four cells learn on a partition of the same 20 committed v0.3 held-out cells. Agreement is in-sample on that partition. It is not a second held-out trial and it does not retune the frozen selector. Seeds 9 and 13 are not read. Wall time and cycle counts are copied for workload context and are not classifier inputs. Counted software operations are not hardware-simulation microseconds.",
    partition_rule: PARTITION_RULE,
    coordination_note: COORDINATION_NOTE,
    parallel_note: PARALLEL_NOTE,
    critical_path_label: CRITICAL_PATH_LABEL,
    software_unit: "counted operations in a Node/TypeScript software simulation",
    hardware_unit: "hardware-simulation microseconds",
    units_are_not_directly_comparable: true,
    silicon_speedup_claimed: false,
    comparability: comparability(source.iverilog),
    software_host_timing: {
      stored: false,
      reason: "process.hrtime.bigint varies across runs and hosts. It is excluded so this fixture matches byte-for-byte on replay. Counted operations are the processing-cost record.",
    },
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
      fixture: FIXTURE_PATH,
      fixture_sha256: oneCell.fixture_sha256,
      replay_matches_committed_file: true,
      cells_exercised: 1,
      learning_passes: oneCell.tetrahedral_cell.learning_passes,
    },
    virtual_chip: {
      unit: "hardware-simulation microseconds",
      tasks: source.suite_cells,
      suite_wall_us: source.suite_wall_us,
      suite_wall_us_6: source.suite_wall_us_6,
      note: "Copied from suite.adaptive_wall_us in the committed v0.3 fixture. The cluster does not produce a microsecond measurement. This figure is the workload context, not a cluster wall time.",
    },
    cluster: {
      cells: 4,
      names: CELL_SPECS.map((spec) => spec.id),
      positions,
      edge_dot_target: PAIR_DOT_TARGET,
      tolerance: TOLERANCE,
      messages: messages.length,
      delivered: passMessages,
      weight_messages: weightMessages,
      evidence_messages: evidenceMessages,
      messages_per_pass: 16,
      weights_identical_after_barrier: weightsIdentical,
      final_weights: finalWeights,
      inbox_messages_per_cell: LEARNING_PASSES * 4,
    },
    messages,
    assignments,
    passes,
    per_cell: perCell,
    experiment: {
      learning_passes: LEARNING_PASSES,
      base_operations: experimentBase,
      verification_operations: experimentVerification,
      coordination_operations: experimentCoordination,
      coordination_overhead_percent: experimentSequential === 0 ? 0 : (experimentCoordination / experimentSequential) * 100,
      verification_overhead_percent: experimentBase + experimentVerification === 0
        ? 0
        : (experimentVerification / (experimentBase + experimentVerification)) * 100,
      sequential_total_operations: experimentSequential,
      critical_path_per_cell_operations: experimentCritical,
      busiest_cell: busiest.id,
      busiest_cell_operations: busiest.total_operations,
      critical_path_label: CRITICAL_PATH_LABEL,
    },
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
      definition: "On this 20-task sample, convergence is the series of pass-level E_prediction. A step improves when E_prediction is strictly below the previous pass. The run meets the frozen selector when E_prediction is 0. This is in-sample. It is not a second held-out trial.",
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
      probe_rejection_rate: probesOffered === 0 ? 0 : probesRejected / probesOffered,
      final_probes_offered: finalPass.probes_offered,
      final_probes_rejected: finalPass.probes_rejected,
      final_probe_rejection_rate: finalPass.probe_rejection_rate,
      note: "selector_agreement means the cluster recorded a peer-verified commit whose strategy equals the frozen selector. reference_output_agreement also requires the evidence flag and the reference selected_bit_exact flag. Probe rejection counts unverified probes refused by the receiving cell. Bit-exact flags are read from the Icarus record. They are not recomputed.",
    },
    tasks: finalOutcomes,
    evidence_gate: gate,
    comparison: {
      software_unit: "counted operations in a Node/TypeScript software simulation",
      hardware_unit: "hardware-simulation microseconds",
      hardware_wall_us_not_used_in_op_counts: true,
      workload_virtual_chip_suite_wall_us_6: source.suite_wall_us_6,
      workload_note: "The virtual-chip suite wall is the committed hardware-simulation time of these 20 tasks. It is not a result of either software column.",
      one_cell: {
        cells: 1,
        base_operations: oneCell.tetrahedral_cell.experiment.base_operations,
        verification_operations: oneCell.tetrahedral_cell.experiment.verification_operations,
        coordination_operations: 0,
        coordination_overhead_percent: 0,
        verification_overhead_percent: oneCell.tetrahedral_cell.experiment.verification_overhead_percent,
        sequential_total_operations: oneSequential,
        critical_path_per_cell_operations: oneSequential,
        critical_path_note: "One cell has no parallel split and no inter-cell routing. Its critical path equals its sequential total. This is not hardware wall time.",
        final_pass: {
          base_operations: oneCell.tetrahedral_cell.final_pass.C_computation,
          verification_operations: oneCell.tetrahedral_cell.final_pass.verification_operations,
          coordination_operations: 0,
          sequential_total_operations: oneFinalSequential,
          critical_path_per_cell_operations: oneFinalSequential,
          E_prediction: oneCell.tetrahedral_cell.final_pass.E_prediction,
          E_verification: oneCell.tetrahedral_cell.final_pass.E_verification,
          C_computation: oneCell.tetrahedral_cell.final_pass.C_computation,
          objective: oneCell.tetrahedral_cell.final_pass.objective,
          selector_agreements: oneCell.tetrahedral_cell.final_pass.selector_agreements,
          measured_best_agreements: oneCell.tetrahedral_cell.final_pass.measured_best_agreements,
          reference_output_agreements: oneCell.tetrahedral_cell.final_pass.reference_output_agreements,
          probes_rejected: oneCell.tetrahedral_cell.final_pass.probes_rejected,
          tasks: oneCell.tetrahedral_cell.final_pass.tasks,
          probe_rejection_rate: oneCell.tetrahedral_cell.final_pass.probes_rejected / oneCell.tetrahedral_cell.final_pass.tasks,
        },
      },
      level_2_cluster: {
        cells: 4,
        base_operations: experimentBase,
        verification_operations: experimentVerification,
        coordination_operations: experimentCoordination,
        coordination_overhead_percent: experimentSequential === 0 ? 0 : (experimentCoordination / experimentSequential) * 100,
        verification_overhead_percent: experimentBase + experimentVerification === 0
          ? 0
          : (experimentVerification / (experimentBase + experimentVerification)) * 100,
        sequential_total_operations: experimentSequential,
        critical_path_per_cell_operations: experimentCritical,
        critical_path_label: CRITICAL_PATH_LABEL,
        final_pass: {
          base_operations: finalPass.base_operations,
          verification_operations: finalPass.verification_operations,
          coordination_operations: finalPass.coordination_operations,
          sequential_total_operations: finalPass.sequential_total_operations,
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
      },
      operation_count_ratios: {
        sequential_total_cluster_over_one_cell: experimentSequential / oneSequential,
        critical_path_cluster_over_one_cell_sequential: experimentCritical / oneSequential,
        note: "These ratios divide counted software operations. A critical-path ratio below 1 means the modeled per-pass busiest cell, summed across passes, counts fewer operations than the one-cell sequential total. It is not a hardware speedup and it is not a microsecond comparison. The sequential ratio includes coordination overhead.",
      },
    },
    replay: {
      command: CLUSTER_REPLAY_COMMAND,
      check: CLUSTER_CHECK_COMMAND,
      fixture: CLUSTER_FIXTURE_PATH,
      one_cell_fixture: FIXTURE_PATH,
      one_cell_check: "npm run check:tetrahedral-cell",
    },
  };

  return seal(body, "fixture_sha256");
}

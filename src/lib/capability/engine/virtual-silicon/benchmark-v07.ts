/**
 * Virtual Silicon V0.7. Recursive tetrahedral composition at Level 1.
 * The preregistration hash is sealed before either arm runs.
 * Software operation counts only. No physical board and no plant writes.
 */
import { seal, sha256Text, stableJson } from "../hash";
import { round12, type Verdict } from "./benchmark-v02";
import { FOUR_CELL } from "./cluster-v04";
import { MODULUS } from "./cell";
import {
  CausalVerifiedMemory,
  PROBE_VERIFY_OPS,
  RETRIEVE_OPS,
  rejectUnverifiedProbe,
} from "./memory";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "./skip-recovery";
import {
  FRESH_SEEDS,
  WORKLOADS,
  buildVirtualSiliconV07Tasks,
  type V07Task,
  type WorkloadId,
} from "./suite-v07";
import {
  FLAT_BOND_RULE,
  FLAT_ORDER,
  HIERARCHICAL_DRIVER_RULE,
  INTERFACE_COMPARE_OPS,
  LEVEL0_EDGE_BACKING,
  LEVEL0_PORT_BACKING,
  LEVEL1_ORDER,
  WITNESS_COMPARE_OPS,
  Level0Cell,
  Level1Cluster,
  clusterBacking,
  declaredTaskLedger,
  driveFlat,
  driveLevel1,
  interLevelMessages,
  interLevelOps,
  totalFromAccounting,
  type CommittedView,
  type PortMessages,
  type UnitAccounting,
  type Witness,
} from "./tetrahedral-unit-v07";

export const V07_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v0.7.json";
export const V07_PREREG_PATH = "fixtures/capability/virtual-silicon-v0.7-prereg.json";
export const V07_REPLAY_COMMAND = "npm run virtual-silicon:v0.7-benchmark";
export const V07_CHECK_COMMAND = "npm run check:virtual-silicon-v0.7";
export const V07_STATUS = "RECORDED — SOFTWARE LEVEL-1 INTERFACE TEST";

export const CONFIGURATION_RULE =
  "BarrierNode is off. Skip-and-recovery is off. Edge nodes are off. The 4D-SCP STUB keeps its label and is not called, so stub operations are zero. V0.2 through V0.6 already measured reuse, face skip, and edge nodes. Those mechanisms change which operations run or which residues move. V0.7 asks whether a Level 1 unit addressed only through the shared interface computes the same cell states, faces, and outcomes as four Level 0 cells addressed directly, and whether the extra interface cost stays inside the declared bound. One pass is enough: without BarrierNode a repeated signature only repeats the same ledger.";

export const TOTAL_OPS_RULE =
  "totalOps is vertexOps + faceOps + outcomeOps + localCommunicationOps + routeOps + featureCrossingOps + publishOps + parentReadOps + aggregationOps + probeOps + verifyOps + scpStubOps. Edge-node operations and the BarrierNode loop are zero. Feature crossings, publishes, parent reads, directed bond routes, and aggregations are the inter-level messages, and their operations sit inside totalOps. Probe retrieval and the witness compares sit inside totalOps. A cost channel is not left outside the total.";

export const BOUND_RULE =
  "The bound is the reduced ratio of the declared hierarchical per-task ledger to the declared flat per-task ledger. It is fixed from those ledgers before either arm runs. The example bound 1.05 is not used: the required second feature crossing, cluster publish, parent read, aggregation, and witness compare already exceed five percent of the flat ledger. An implementation that adds an operation past the declared hierarchical ledger fails the integer test. The test is hierarchicalTotal * flatDeclared <= flatTotal * hierarchicalDeclared, with flatDeclared and hierarchicalDeclared equal to the per-task ledgers times the task count.";

export const CORRECTNESS_RULE =
  "The hierarchical arm is bit-exact against the flat arm when every cell state, every face, and every folded outcome matches. A cluster task is verified when all four cells match and every unverified probe on both arms was rejected. The Level 1 ports, edges, and outcome are checked against the flat cells' committed outcomes and edge residues. A mismatch there is a correctness failure.";

export const DECISIONS = [
  "One TypeScript interface, TetrahedralUnit, is implemented by Level0Cell and Level1Cluster. It has four ports, six edges, load, step, commit, accept, and fold. The flat order and the Level 1 order are frozen lists.",
  "Level 0 port i is vertex register S_i. Level 0 edge k is (S_u + S_v) mod 65536, the residue the V0 step already counted. Face registers stay off the interface. The harness witness is not part of the interface.",
  "Level 1 wraps four Level 0 cells with the six V0.4 bonds 0-1, 0-2, 0-3, 1-2, 1-3, and 2-3. Each cell bonds edges 0, 1, and 2. Edges 3, 4, and 5 stay inside the cell. The cluster holds each child behind a seal that throws if a property outside the interface is read.",
  "Cluster port i is child i's committed folded outcome. Cluster edge k is the sum of the two children's committed residues on that bond, modulo 65536. The cluster outcome adds the four ports and the six edges with the same 21-operation shape as a cell outcome. None of those reads use a vertex register.",
  "The flat driver addresses the four cells through the cell interface. It unpacks each four-word port message into four one-word port loads, steps and commits in index order, then routes the six bonds itself in bond-list order, lower index first, using only committed edge residues, then folds in index order.",
  "The hierarchical parent calls load, step, and commit on the Level 1 unit and nothing else. The unit runs the same child step, commit, bond, and fold order inside that call.",
  "Configuration is neither BarrierNode nor skip-and-recovery, and edge nodes stay off. The 4D-SCP STUB label is kept. The stub is not called. Level 2 and Level 3 are not built.",
  "The bound is the closed-form ledger ratio, not 1.05. 1.05 would reject the port crossings, publish, parent read, and aggregation this comparison exists to count. The integer test uses that ratio. Equality is the expected result. A larger hierarchical total is NOT MET.",
  "Every inter-level word is counted: feature writes, publishes, parent reads, directed routes, and aggregations. Probe checks use the existing V0 memory retrieve and the existing unverified-probe refusal. Nothing is stored. No new memory system is added.",
  "V0.7 is a small-scale Level 1 test. Milestone V1 stays proposed. The workbench shows V2 supercluster and V3 virtual chip as proposed. Customer savings does not gain a V0.7 row.",
  "The V0.4, V0.5, and V0.6 check allowlists grow only enough to recognize these later files. No V0 through V0.6 fixture, engine, or benchmark behavior changes.",
] as const;

let preregSealed = false;

function assertSealed(): void {
  if (!preregSealed) throw new Error("an arm ran before the preregistration was sealed");
}

function messagesFor(task: V07Task): PortMessages {
  if (task.cells.length !== 4) throw new Error("a task has four cells");
  return [task.cells[0]!.features, task.cells[1]!.features, task.cells[2]!.features, task.cells[3]!.features];
}

function withHarness(base: UnitAccounting, probeOps: number, verifyOps: number): UnitAccounting {
  return addAccounting(base, { ...blankAccounting(), probeOps, verifyOps });
}

type ArmId = "flat" | "hierarchical";

type ArmTotals = UnitAccounting & {
  readonly id: ArmId;
  readonly totalOps: number;
  readonly interLevelMessages: number;
  readonly interLevelOps: number;
  readonly verifiedOutcomes: number;
  readonly bitExactMatches: number;
  readonly faceMismatches: number;
  readonly probesRejected: number;
  readonly totalCells: number;
  readonly totalTasks: number;
};

function blankTotals(id: ArmId): ArmTotals {
  return {
    id,
    vertexOps: 0,
    faceOps: 0,
    outcomeOps: 0,
    localCommunicationOps: 0,
    routeOps: 0,
    directedMessages: 0,
    featureCrossingOps: 0,
    featureCrossings: 0,
    publishOps: 0,
    publishCrossings: 0,
    parentReadOps: 0,
    parentReads: 0,
    aggregationOps: 0,
    aggregations: 0,
    acceptedResidues: 0,
    probeOps: 0,
    verifyOps: 0,
    scpStubOps: 0,
    totalOps: 0,
    interLevelMessages: 0,
    interLevelOps: 0,
    verifiedOutcomes: 0,
    bitExactMatches: 0,
    faceMismatches: 0,
    probesRejected: 0,
    totalCells: 0,
    totalTasks: 0,
  };
}

function accumulate(total: ArmTotals, costs: UnitAccounting, task: { verified: boolean; exact: number; faces: number; probes: number; cells: number }): ArmTotals {
  const next: ArmTotals = {
    ...total,
    vertexOps: total.vertexOps + costs.vertexOps,
    faceOps: total.faceOps + costs.faceOps,
    outcomeOps: total.outcomeOps + costs.outcomeOps,
    localCommunicationOps: total.localCommunicationOps + costs.localCommunicationOps,
    routeOps: total.routeOps + costs.routeOps,
    directedMessages: total.directedMessages + costs.directedMessages,
    featureCrossingOps: total.featureCrossingOps + costs.featureCrossingOps,
    featureCrossings: total.featureCrossings + costs.featureCrossings,
    publishOps: total.publishOps + costs.publishOps,
    publishCrossings: total.publishCrossings + costs.publishCrossings,
    parentReadOps: total.parentReadOps + costs.parentReadOps,
    parentReads: total.parentReads + costs.parentReads,
    aggregationOps: total.aggregationOps + costs.aggregationOps,
    aggregations: total.aggregations + costs.aggregations,
    acceptedResidues: total.acceptedResidues + costs.acceptedResidues,
    probeOps: total.probeOps + costs.probeOps,
    verifyOps: total.verifyOps + costs.verifyOps,
    scpStubOps: total.scpStubOps + costs.scpStubOps,
    totalOps: 0,
    interLevelMessages: 0,
    interLevelOps: 0,
    verifiedOutcomes: total.verifiedOutcomes + (task.verified ? 1 : 0),
    bitExactMatches: total.bitExactMatches + task.exact,
    faceMismatches: total.faceMismatches + task.faces,
    probesRejected: total.probesRejected + task.probes,
    totalCells: total.totalCells + task.cells,
    totalTasks: total.totalTasks + 1,
  };
  return {
    ...next,
    totalOps: totalFromAccounting(next),
    interLevelMessages: interLevelMessages(next),
    interLevelOps: interLevelOps(next),
  };
}

function rejectProbes(cells: readonly { futureProbe: readonly number[] }[]): { readonly ops: number; readonly rejected: number } {
  let ops = 0;
  let rejected = 0;
  for (const cell of cells) {
    const memory = new CausalVerifiedMemory();
    const retrieved = memory.retrieve(cell.futureProbe);
    if (retrieved.record !== null) throw new Error("an unverified probe was visible");
    if (retrieved.operations !== RETRIEVE_OPS) throw new Error("retrieve cost drifted");
    const probe = rejectUnverifiedProbe({ verifiedSuccess: false, probeRejected: false });
    if (!probe.rejected || probe.operations !== PROBE_VERIFY_OPS) throw new Error("probe refusal drifted");
    ops += retrieved.operations + probe.operations;
    rejected += 1;
  }
  return { ops, rejected };
}

function compareWitness(produced: Witness, reference: Witness): { readonly match: boolean; readonly faceMismatch: boolean; readonly ops: number } {
  let ops = 0;
  let match = true;
  let faceMismatch = false;
  for (let index = 0; index < 4; index += 1) {
    ops += 1;
    if (produced.state[index] !== reference.state[index]) match = false;
  }
  for (let index = 0; index < 4; index += 1) {
    ops += 1;
    if (produced.faces[index] !== reference.faces[index]) {
      match = false;
      faceMismatch = true;
    }
  }
  ops += 1;
  if (produced.outcome !== reference.outcome) match = false;
  if (ops !== WITNESS_COMPARE_OPS) throw new Error("witness compare drifted");
  return { match, faceMismatch, ops };
}

function compareInterface(view: CommittedView, flatViews: readonly CommittedView[], flatWitnesses: readonly Witness[]): { readonly ops: number; readonly match: boolean } {
  let ops = 0;
  let match = true;
  const ports: number[] = [];
  for (let index = 0; index < 4; index += 1) {
    const expected = flatWitnesses[index]!.outcome;
    ports.push(expected);
    ops += 1;
    if (view.ports[index] !== expected) match = false;
  }
  const edges: number[] = [];
  FOUR_CELL.bonds.forEach((bond, index) => {
    const expected = (flatViews[bond.a]!.edges[bond.aEdge]! + flatViews[bond.b]!.edges[bond.bEdge]!) & (MODULUS - 1);
    edges.push(expected);
    ops += 1;
    if (view.edges[index] !== expected) match = false;
  });
  let outcome = 0;
  for (const port of ports) outcome = (outcome + port) & (MODULUS - 1);
  for (const edge of edges) outcome = (outcome + edge) & (MODULUS - 1);
  ops += 1;
  if (view.outcome !== outcome) match = false;
  if (ops !== INTERFACE_COMPARE_OPS) throw new Error("interface compare drifted");
  return { ops, match };
}

function assertCellShape(cells: readonly Level0Cell[]): void {
  for (const cell of cells) {
    const trace = cell.executionTrace();
    const accepts = trace.filter((item) => item === "accept").length;
    if (trace[0] !== "load" || trace[1] !== "step" || trace[2] !== "commit" || trace[trace.length - 1] !== "fold") {
      throw new Error("cell order drifted");
    }
    if (accepts !== 3 || trace.length !== 7) throw new Error("cell accept count drifted");
    const edges = [...cell.acceptedEdges()].sort((left, right) => left - right);
    if (edges.join(",") !== "0,1,2") throw new Error("bonded edges drifted from 0, 1, 2");
  }
}

type TaskResult = {
  readonly flat: UnitAccounting;
  readonly hierarchical: UnitAccounting;
  readonly verified: boolean;
  readonly exact: number;
  readonly faces: number;
  readonly flatProbes: number;
  readonly hierarchicalProbes: number;
};

function runTask(task: V07Task): TaskResult {
  assertSealed();
  const messages = messagesFor(task);
  const flatCells = [new Level0Cell(), new Level0Cell(), new Level0Cell(), new Level0Cell()] as [Level0Cell, Level0Cell, Level0Cell, Level0Cell];
  const hierarchicalCells = [new Level0Cell(), new Level0Cell(), new Level0Cell(), new Level0Cell()] as [Level0Cell, Level0Cell, Level0Cell, Level0Cell];
  const cluster = new Level1Cluster(hierarchicalCells);
  const flatDrive = driveFlat(flatCells, messages);
  const view = driveLevel1(cluster, messages);
  assertCellShape(flatCells);
  assertCellShape(hierarchicalCells);
  const flatProbes = rejectProbes(task.cells);
  const hierarchicalProbes = rejectProbes(task.cells);
  let exact = 0;
  let faces = 0;
  let verifyOps = 0;
  const flatWitnesses: Witness[] = [];
  for (let index = 0; index < 4; index += 1) {
    const reference = flatCells[index]!.witness();
    const produced = hierarchicalCells[index]!.witness();
    flatWitnesses.push(reference);
    const compared = compareWitness(produced, reference);
    verifyOps += compared.ops;
    if (compared.match) exact += 1;
    if (compared.faceMismatch) faces += 1;
  }
  const interfaceCompared = compareInterface(view, flatDrive.views, flatWitnesses);
  verifyOps += interfaceCompared.ops;
  if (verifyOps !== 4 * WITNESS_COMPARE_OPS + INTERFACE_COMPARE_OPS) throw new Error("verify cost drifted");
  let flatCosts = blankAccounting();
  for (const cell of flatCells) flatCosts = addAccounting(flatCosts, cell.accounting());
  flatCosts = addAccounting(flatCosts, {
    ...blankAccounting(),
    routeOps: flatDrive.routeOps,
    directedMessages: flatDrive.directedMessages,
  });
  flatCosts = withHarness(flatCosts, flatProbes.ops, 0);
  const hierarchicalCosts = withHarness(cluster.accounting(), hierarchicalProbes.ops, verifyOps);
  return {
    flat: flatCosts,
    hierarchical: hierarchicalCosts,
    verified: exact === 4 && faces === 0 && interfaceCompared.match && flatProbes.rejected === 4 && hierarchicalProbes.rejected === 4,
    exact,
    faces,
    flatProbes: flatProbes.rejected,
    hierarchicalProbes: hierarchicalProbes.rejected,
  };
}

function blankAccounting(): UnitAccounting {
  return {
    vertexOps: 0,
    faceOps: 0,
    outcomeOps: 0,
    localCommunicationOps: 0,
    routeOps: 0,
    directedMessages: 0,
    featureCrossingOps: 0,
    featureCrossings: 0,
    publishOps: 0,
    publishCrossings: 0,
    parentReadOps: 0,
    parentReads: 0,
    aggregationOps: 0,
    aggregations: 0,
    acceptedResidues: 0,
    probeOps: 0,
    verifyOps: 0,
    scpStubOps: 0,
  };
}

function addAccounting(left: UnitAccounting, right: UnitAccounting): UnitAccounting {
  return {
    vertexOps: left.vertexOps + right.vertexOps,
    faceOps: left.faceOps + right.faceOps,
    outcomeOps: left.outcomeOps + right.outcomeOps,
    localCommunicationOps: left.localCommunicationOps + right.localCommunicationOps,
    routeOps: left.routeOps + right.routeOps,
    directedMessages: left.directedMessages + right.directedMessages,
    featureCrossingOps: left.featureCrossingOps + right.featureCrossingOps,
    featureCrossings: left.featureCrossings + right.featureCrossings,
    publishOps: left.publishOps + right.publishOps,
    publishCrossings: left.publishCrossings + right.publishCrossings,
    parentReadOps: left.parentReadOps + right.parentReadOps,
    parentReads: left.parentReads + right.parentReads,
    aggregationOps: left.aggregationOps + right.aggregationOps,
    aggregations: left.aggregations + right.aggregations,
    acceptedResidues: left.acceptedResidues + right.acceptedResidues,
    probeOps: left.probeOps + right.probeOps,
    verifyOps: left.verifyOps + right.verifyOps,
    scpStubOps: left.scpStubOps + right.scpStubOps,
  };
}

function runWorkload(id: WorkloadId, tasks: readonly V07Task[]): { flat: ArmTotals; hierarchical: ArmTotals } {
  let flat = blankTotals("flat");
  let hierarchical = blankTotals("hierarchical");
  for (const task of tasks) {
    const result = runTask(task);
    flat = accumulate(flat, result.flat, {
      verified: result.verified,
      exact: result.exact,
      faces: result.faces,
      probes: result.flatProbes,
      cells: 4,
    });
    hierarchical = accumulate(hierarchical, result.hierarchical, {
      verified: result.verified,
      exact: result.exact,
      faces: result.faces,
      probes: result.hierarchicalProbes,
      cells: 4,
    });
  }
  return { flat, hierarchical };
}

function withinBound(flatOps: number, hierarchicalOps: number, tasks: number, flatDeclared: number, hierarchicalDeclared: number): { readonly passed: boolean; readonly finite: boolean; readonly test: string } {
  const finite = flatOps > 0 && hierarchicalOps > 0 && tasks > 0 && Number.isFinite(flatOps) && Number.isFinite(hierarchicalOps);
  const left = hierarchicalOps * flatDeclared;
  const right = flatOps * hierarchicalDeclared;
  return { passed: finite && left <= right, finite, test: `${left} <= ${right}` };
}

function armRecord(arm: ArmTotals, tasks: number) {
  const per = arm.verifiedOutcomes > 0 ? round12(arm.totalOps / arm.verifiedOutcomes) : null;
  return {
    id: arm.id,
    totalOps: arm.totalOps,
    opsPerVerifiedOutcome: per,
    verifiedOutcomes: arm.verifiedOutcomes,
    verifiedRatio: `${arm.verifiedOutcomes}/${tasks}`,
    bitExactMatches: arm.bitExactMatches,
    bitExactRatio: `${arm.bitExactMatches}/${arm.totalCells}`,
    faceMismatches: arm.faceMismatches,
    probesRejected: arm.probesRejected,
    probeRatio: `${arm.probesRejected}/${arm.totalCells}`,
    totalCells: arm.totalCells,
    totalTasks: arm.totalTasks,
    vertexOps: arm.vertexOps,
    faceOps: arm.faceOps,
    outcomeOps: arm.outcomeOps,
    localCommunicationOps: arm.localCommunicationOps,
    routeOps: arm.routeOps,
    directedMessages: arm.directedMessages,
    featureCrossingOps: arm.featureCrossingOps,
    featureCrossings: arm.featureCrossings,
    publishOps: arm.publishOps,
    publishCrossings: arm.publishCrossings,
    parentReadOps: arm.parentReadOps,
    parentReads: arm.parentReads,
    aggregationOps: arm.aggregationOps,
    aggregations: arm.aggregations,
    probeOps: arm.probeOps,
    verifyOps: arm.verifyOps,
    scpStubOps: arm.scpStubOps,
    edgeNodeOps: 0,
    barrierLoopOps: 0,
    interLevelMessages: arm.interLevelMessages,
    interLevelOps: arm.interLevelOps,
    channelsSumToTotal: totalFromAccounting(arm) === arm.totalOps,
  };
}

function publicLedger(arm: ReturnType<typeof declaredTaskLedger>["flat"]) {
  return {
    vertexOps: arm.vertexOps,
    faceOps: arm.faceOps,
    outcomeOps: arm.outcomeOps,
    localCommunicationOps: arm.localCommunicationOps,
    routeOps: arm.routeOps,
    directedMessages: arm.directedMessages,
    featureCrossingOps: arm.featureCrossingOps,
    featureCrossings: arm.featureCrossings,
    publishOps: arm.publishOps,
    publishCrossings: arm.publishCrossings,
    parentReadOps: arm.parentReadOps,
    parentReads: arm.parentReads,
    aggregationOps: arm.aggregationOps,
    aggregations: arm.aggregations,
    acceptedResidues: arm.acceptedResidues,
    probeOps: arm.probeOps,
    verifyOps: arm.verifyOps,
    scpStubOps: arm.scpStubOps,
    declared_ops: arm.totalOps,
    inter_level_messages: arm.interLevelMessages,
    inter_level_ops: arm.interLevelOps,
  };
}

export function preregistrationBody(schedule = buildVirtualSiliconV07Tasks()) {
  const ledger = declaredTaskLedger();
  const backing = clusterBacking();
  return {
    format: "virtual-silicon-v0.7-preregistration",
    milestone: "V0.7",
    status: "PRE-REGISTERED",
    results_forbidden_in_this_file: true,
    software_simulation_only: true,
    physical_fpga: false,
    physical_asic: false,
    power: "needs real board",
    acquisition_gate: "LOCKED, 0 of 5",
    phi: false,
    clinical_claims: false,
    level4_writes: false,
    rtl_generated: false,
    performance_theorem: false,
    framing: "This is a proposed architecture, not an established performance theorem.",
    fresh_seeds: [...FRESH_SEEDS],
    reserved_seed_rule: "A fresh seed is rejected when it is 9 or 13, when it appears as a seed field in an earlier capability fixture, or when its decimal digits occur anywhere under fixtures, scripts, src, or hw outside this pre-registration, its result fixture, its schedule module, and the workbench copy that quotes the recorded run.",
    decisions: [...DECISIONS],
    configuration_rule: CONFIGURATION_RULE,
    correctness_rule: CORRECTNESS_RULE,
    total_ops_rule: TOTAL_OPS_RULE,
    bound_rule: BOUND_RULE,
    flat_bond_rule: FLAT_BOND_RULE,
    hierarchical_driver_rule: HIERARCHICAL_DRIVER_RULE,
    level0_port_backing: LEVEL0_PORT_BACKING,
    level0_edge_backing: LEVEL0_EDGE_BACKING,
    cluster_backing: backing,
    level1_order: [...LEVEL1_ORDER],
    flat_order: [...FLAT_ORDER],
    barrier_node: false,
    skip_and_recovery: false,
    edge_nodes: false,
    levels_built: [0, 1],
    levels_not_built: [2, 3],
    small_scale_level1_test: true,
    milestone_v1_status: "PROPOSED",
    declared_flat_ops_per_task: ledger.flat.totalOps,
    declared_hierarchical_ops_per_task: ledger.hierarchical.totalOps,
    bound_numerator: ledger.boundNumerator,
    bound_denominator: ledger.boundDenominator,
    declared_flat_ledger: publicLedger(ledger.flat),
    declared_hierarchical_ledger: publicLedger(ledger.hierarchical),
    questions: [
      {
        id: "Q1",
        prompt: "Does the Level 1 unit match the flat arm inside the declared cost bound?",
        tests: [
          "hierarchical cell state, faces, and outcomes match the flat arm",
          "every cluster task is verified",
          "every unverified probe is rejected",
          "every cost channel is inside the total",
          "hierarchical ops per verified outcome are at most flat times the declared bound",
        ],
      },
    ],
    workload_grid: WORKLOADS.map((workload) => ({
      id: workload.id,
      profile: workload.profile,
      passes: workload.passes,
      seeds: [...workload.seeds],
      factor: workload.factor,
    })),
    scp_stub: {
      label: SCP_STUB_LABEL,
      kind: SCP_STUB_KIND,
      is_rtl_hardware: false,
      wired_to_production: false,
      called: false,
    },
    scope: {
      level2: false,
      level3: false,
      new_memory_systems: false,
      shared_bus: false,
      all_to_all: false,
      edge_nodes: 0,
      bonds: ["0-1", "0-2", "0-3", "1-2", "1-3", "2-3"],
    },
    tasks: WORKLOADS.flatMap((workload) => schedule[workload.id].map((task) => ({
      workload: task.workload,
      taskId: task.taskId,
      taskIndex: task.taskIndex,
      pass: task.pass,
      seed: task.seed,
      unique: task.unique,
      clusterSignature: task.clusterSignature,
      cells: task.cells.map((cell) => ({
        cell: cell.cell,
        features: [...cell.features],
        signature: cell.signature,
        futureProbe: [...cell.futureProbe],
      })),
    }))),
  };
}

export function sealVirtualSiliconV07Preregistration(): {
  readonly text: string;
  readonly hash: string;
  readonly fileSha256: string;
} {
  const source = preregistrationBody();
  const prereg = seal(source, "preregistrationHash");
  if (sha256Text(stableJson(source)) !== prereg.hash) throw new Error("preregistration hash drifted before the run");
  if (prereg.text.includes("\"totalOps\"") || prereg.text.includes("\"verdict\"") || prereg.text.includes("\"opsPerVerifiedOutcome\"")) {
    throw new Error("preregistration contains a measured result field");
  }
  preregSealed = true;
  return { text: prereg.text, hash: prereg.hash, fileSha256: sha256Text(prereg.text) };
}

function verdictFor(passed: boolean, finite: boolean): Verdict {
  if (!finite) return "INSUFFICIENT_EVIDENCE";
  return passed ? "MET" : "NOT MET";
}

export function buildVirtualSiliconV07Fixture(): {
  text: string;
  hash: string;
  fileSha256: string;
  preregText: string;
  preregHash: string;
  preregFileSha256: string;
} {
  const prereg = sealVirtualSiliconV07Preregistration();
  const ledger = declaredTaskLedger();
  const schedule = buildVirtualSiliconV07Tasks();
  const workloads = WORKLOADS.map((workload) => {
    const tasks = schedule[workload.id];
    const ran = runWorkload(workload.id, tasks);
    const bound = withinBound(ran.flat.totalOps, ran.hierarchical.totalOps, tasks.length, ledger.flat.totalOps, ledger.hierarchical.totalOps);
    const correct = ran.flat.bitExactMatches === ran.flat.totalCells
      && ran.hierarchical.bitExactMatches === ran.hierarchical.totalCells
      && ran.flat.faceMismatches === 0
      && ran.hierarchical.faceMismatches === 0
      && ran.flat.probesRejected === ran.flat.totalCells
      && ran.hierarchical.probesRejected === ran.hierarchical.totalCells
      && ran.flat.verifiedOutcomes === tasks.length
      && ran.hierarchical.verifiedOutcomes === tasks.length
      && ran.flat.scpStubOps === 0
      && ran.hierarchical.scpStubOps === 0;
    const accounted = totalFromAccounting(ran.flat) === ran.flat.totalOps && totalFromAccounting(ran.hierarchical) === ran.hierarchical.totalOps;
    const finite = bound.finite && accounted && ran.flat.verifiedOutcomes > 0 && ran.hierarchical.verifiedOutcomes > 0;
    const passed = finite && correct && bound.passed && accounted;
    return {
      id: workload.id,
      profile: workload.profile,
      passes: workload.passes,
      seeds: [...workload.seeds],
      tasks: tasks.length,
      arms: [armRecord(ran.flat, tasks.length), armRecord(ran.hierarchical, tasks.length)],
      bound_test: bound.test,
      bound_passed: bound.passed,
      correct,
      accounted,
      finite,
      passed,
    };
  });
  const flatOps = workloads.reduce((sum, workload) => sum + workload.arms[0]!.totalOps, 0);
  const hierarchicalOps = workloads.reduce((sum, workload) => sum + workload.arms[1]!.totalOps, 0);
  const tasks = workloads.reduce((sum, workload) => sum + workload.tasks, 0);
  const aggregateBound = withinBound(flatOps, hierarchicalOps, tasks, ledger.flat.totalOps, ledger.hierarchical.totalOps);
  const correct = workloads.every((workload) => workload.correct);
  const accounted = workloads.every((workload) => workload.accounted);
  const finite = aggregateBound.finite && workloads.every((workload) => workload.finite);
  const passed = finite && correct && accounted && workloads.every((workload) => workload.passed) && aggregateBound.passed;
  const verdict = verdictFor(passed, finite);
  const flatPer = round12(flatOps / tasks);
  const hierarchicalPer = round12(hierarchicalOps / tasks);
  const ratio = round12(hierarchicalPer / flatPer);
  const body = {
    format: "virtual-silicon-v0.7",
    milestone: "V0.7",
    status: V07_STATUS,
    software_simulation_only: true,
    physical_chip_claim: false,
    physical_fpga: false,
    physical_asic: false,
    rtl_generated: false,
    phi: false,
    clinical_claims: false,
    power: "needs real board",
    acquisition_gate: { line: "LOCKED, 0 of 5", met: 0, of: 5 },
    level4_writes: false,
    performance_theorem: false,
    framing: "This is a proposed architecture, not an established performance theorem.",
    small_scale_level1_test: true,
    milestone_v1: "PROPOSED",
    levels_built: [0, 1],
    levels_not_built: [2, 3],
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: prereg.fileSha256,
    fresh_seeds: [...FRESH_SEEDS],
    decisions: [...DECISIONS],
    configuration: {
      barrier_node: false,
      skip_and_recovery: false,
      edge_nodes: false,
      passes: 1,
      rule: CONFIGURATION_RULE,
    },
    scp_stub: {
      label: SCP_STUB_LABEL,
      kind: SCP_STUB_KIND,
      is_rtl_hardware: false,
      wired_to_production: false,
      called: false,
      ops: 0,
    },
    interface: {
      name: "TetrahedralUnit",
      ports: 4,
      edges: 6,
      level0_port_backing: LEVEL0_PORT_BACKING,
      level0_edge_backing: LEVEL0_EDGE_BACKING,
      cluster_backing: clusterBacking(),
      flat_bond_rule: FLAT_BOND_RULE,
      hierarchical_driver_rule: HIERARCHICAL_DRIVER_RULE,
      level1_order: [...LEVEL1_ORDER],
      flat_order: [...FLAT_ORDER],
    },
    bound: {
      numerator: ledger.boundNumerator,
      denominator: ledger.boundDenominator,
      declared_flat_ops_per_task: ledger.flat.totalOps,
      declared_hierarchical_ops_per_task: ledger.hierarchical.totalOps,
      rule: BOUND_RULE,
    },
    correctness_rule: CORRECTNESS_RULE,
    total_ops_rule: TOTAL_OPS_RULE,
    workloads,
    aggregate: {
      tasks,
      flat: {
        totalOps: flatOps,
        opsPerVerifiedOutcome: flatPer,
        interLevelMessages: workloads.reduce((sum, workload) => sum + workload.arms[0]!.interLevelMessages, 0),
        interLevelOps: workloads.reduce((sum, workload) => sum + workload.arms[0]!.interLevelOps, 0),
        verifiedOutcomes: workloads.reduce((sum, workload) => sum + workload.arms[0]!.verifiedOutcomes, 0),
      },
      hierarchical: {
        totalOps: hierarchicalOps,
        opsPerVerifiedOutcome: hierarchicalPer,
        interLevelMessages: workloads.reduce((sum, workload) => sum + workload.arms[1]!.interLevelMessages, 0),
        interLevelOps: workloads.reduce((sum, workload) => sum + workload.arms[1]!.interLevelOps, 0),
        verifiedOutcomes: workloads.reduce((sum, workload) => sum + workload.arms[1]!.verifiedOutcomes, 0),
      },
      ratio,
      bound_test: aggregateBound.test,
      bound_passed: aggregateBound.passed,
      correct,
      accounted,
    },
    question: {
      id: "Q1",
      prompt: "Does the Level 1 unit match the flat arm inside the declared cost bound?",
      verdict,
      failing_workloads: workloads.filter((workload) => workload.finite && !workload.passed).map((workload) => workload.id),
      aggregate_passed: aggregateBound.passed && correct && accounted,
    },
    verdict,
    scope: {
      level2: false,
      level3: false,
      new_memory_systems: false,
      shared_bus: false,
      all_to_all: false,
      edge_nodes: 0,
    },
    replay: { command: V07_REPLAY_COMMAND, check: V07_CHECK_COMMAND },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed before any arm ran.",
  };
  const sealed = seal(body, "fixture_sha256");
  return {
    text: sealed.text,
    hash: sealed.hash,
    fileSha256: sha256Text(sealed.text),
    preregText: prereg.text,
    preregHash: prereg.hash,
    preregFileSha256: prereg.fileSha256,
  };
}

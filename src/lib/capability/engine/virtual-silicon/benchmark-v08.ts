/**
 * Virtual Silicon V0.8. Level 2 supercluster against a flat 16-cell reference.
 * The preregistration hash is sealed before either arm runs.
 * Software operation counts only. No physical board and no plant writes.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seal, sha256Text, stableJson } from "../hash";
import { round12, type Verdict } from "./benchmark-v02";
import { edgePayload, foldReceived, FOUR_CELL } from "./cluster-v04";
import { step, type VertexState } from "./cell";
import {
  addAccounting,
  blankAccounting,
  messageRows,
  rowsOps,
  subtractAccounting,
  type LedgerLevel,
  type MessageRow,
} from "./accounting-v08";
import { CELL_COUNT, CHILD_COUNT, assertSealRejectsPrivateRead, createLevel1Children, portWords } from "./cluster-v08";
import {
  INTER_CLUSTER_BOND_RULE,
  INTER_CLUSTER_BONDS,
  assertUndeclaredRouteRejected,
} from "./routing-v08";
import {
  LEVEL2_COMMIT_RULE,
  LEVEL2_INTERFACE_RULE,
  LEVEL2_ORDER,
  Level2Supercluster,
  assertLevel2InterfaceShape,
  driveFlatSupercluster,
  expectedFlatTrace,
} from "./hierarchy-v08";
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
  buildVirtualSiliconV08Tasks,
  type V08Task,
  type WorkloadId,
} from "./suite-v08";
import {
  INTERFACE_COMPARE_OPS,
  WITNESS_COMPARE_OPS,
  Level0Cell,
  interLevelMessages,
  interLevelOps,
  totalFromAccounting,
  type PortMessages,
  type UnitAccounting,
  type Witness,
} from "./tetrahedral-unit-v07";

export const V08_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v0.8.json";
export const V08_PREREG_PATH = "fixtures/capability/virtual-silicon-v0.8-prereg.json";
export const V08_REPLAY_COMMAND = "npm run virtual-silicon:v0.8-benchmark";
export const V08_CHECK_COMMAND = "npm run check:virtual-silicon-v0.8";
export const V08_STATUS = "RECORDED — SOFTWARE LEVEL-2 SUPERCLUSTER TEST";

/** V0.7 measured per-level ratio 227/196. Two levels compound by squaring it. Not a V0.8 ledger ratio. */
export const PRIOR_LEVEL_NUMERATOR = 227;
export const PRIOR_LEVEL_DENOMINATOR = 196;
export const BOUND_NUMERATOR = PRIOR_LEVEL_NUMERATOR * PRIOR_LEVEL_NUMERATOR;
export const BOUND_DENOMINATOR = PRIOR_LEVEL_DENOMINATOR * PRIOR_LEVEL_DENOMINATOR;

export const BOUND_RULE =
  "The bound is the square of the V0.7 measured per-level ratio 227/196. V0.7 recorded hierarchical 1362 and flat 1176 operations per verified outcome, which reduce to 227/196. A Level 2 parent adds a second composition level, so the pre-declared cap is (227/196)^2 = 51529/38416. The integer test is hierarchicalTotal * 38416 <= flatTotal * 51529. The bound is not the reduced ratio of a V0.8 cost ledger, and it is not revised after the arms run. A larger hierarchical total is NOT MET. The test is an overhead cap. A speedup is claimed only when the measured hierarchical total is strictly smaller than the flat total.";

export const CORRECTNESS_RULE =
  "The flat arm is the reference. It addresses 16 Level 0 cells and routes every declared intra-cluster bond and every declared inter-cluster bond itself. The hierarchical arm addresses one Level 2 unit. A task is bit-exact when all 16 cell states, faces, and folded outcomes match, each of the four Level 1 committed views matches, and the Level 2 ports, edges, and outcome match. The flat cells are also checked against a pure reference that calls the V0 step and foldReceived directly and does not use the coordinator. A mismatch there stops the run as an invariant failure. Every unverified probe on both arms must be rejected.";

export const TOTAL_OPS_RULE =
  "totalOps is the sum of the level 0, level 1, and level 2 ledgers. Each ledger is vertexOps + faceOps + outcomeOps + localCommunicationOps + routeOps + featureCrossingOps + publishOps + parentReadOps + aggregationOps + probeOps + verifyOps + scpStubOps. Probe checks, witness compares, scale-crossing aggregations, inter-cluster routes, and the Level 2 publish and parent read sit inside that sum. The 4D-SCP stub is not called. Edge-node operations and the BarrierNode loop are zero.";

export const BASELINE_RULE =
  "The flat arm is the baseline. It computes the same function as the hierarchical arm: the same 16 cells, the same six intra-cluster bonds inside each child, and the same six inter-cluster bonds. It is the V0.7 flat driver applied to each group of four cells, followed by the same aggregation and the same declared inter-cluster delivery. It is not a weaker driver that skips bonds or drops the Level 2 state.";

export const DECISIONS = [
  "V0.8 adds a Level 2 parent over four unmodified V0.7 Level 1 clusters. That is 16 Level 0 cells. Level 3 is not built.",
  "The parent implements four ports, six edges, and load, step, commit, accept, fold, and accounting. The frozen TetrahedralUnit level union cannot name 2, so the Level 2 commit view uses a V0.8 view type with level 2. A later Level 3 can hold four of these parents without a change to this class.",
  "Each child is sealed. A read of witness, executionTrace, children, state, faces, or acceptedEdges through the seal throws. The parent calls only load, step, commit, and accept.",
  "V0.7 Level 1 fold throws, and this milestone does not edit V0.7. Inter-cluster delivery calls accept on the committed child and counts the V0.7 route ledger. The residue is not folded into the child outcome. Both arms follow that rule. The Level 2 ports and edges are aggregated from committed outcomes and committed edges.",
  "The six inter-cluster bonds copy the V0.4 four-cell bond table. Bond (a, b) carries child a committed edge aEdge and child b committed edge bEdge. Those indices are 0, 1, and 2. Child edges 3, 4, and 5 are not bonded. An undeclared route throws before accept.",
  "The flat driver addresses the 16 cells directly. Inside each group of four it uses the V0.7 flat driver. It then aggregates each group, delivers the same six inter-cluster bonds, and aggregates the Level 2 state with the same function the parent uses.",
  "The bound is (227/196)^2 from the V0.7 measurement. It is fixed before the arms run. It is not computed from the V0.8 ledger.",
  "BarrierNode is off. Skip-and-recovery is off. Edge nodes are off. The 4D-SCP STUB keeps its label and is not called. Probes use the existing V0 memory retrieve and the existing unverified-probe refusal. Nothing is stored.",
  "The V0.4 through V0.7 check allowlists gain only the names of these new files, so those checks can see a later milestone. No V0 through V0.7 fixture, engine, benchmark, or verification result is edited.",
  "Level 3 and above stay proposed. Customer savings does not gain a V0.8 row. Milestone V1 in the earlier roadmap stays proposed.",
] as const;

const FROZEN_FILES = [
  "fixtures/capability/virtual-silicon-v0.json",
  "fixtures/capability/virtual-silicon-v0-prereg.json",
  "fixtures/capability/virtual-silicon-v0.1.json",
  "fixtures/capability/virtual-silicon-v0.1-prereg.json",
  "fixtures/capability/virtual-silicon-v0.2.json",
  "fixtures/capability/virtual-silicon-v0.2-prereg.json",
  "fixtures/capability/virtual-silicon-v0.3.json",
  "fixtures/capability/virtual-silicon-v0.3-prereg.json",
  "fixtures/capability/virtual-silicon-v0.3-rtl.json",
  "fixtures/capability/virtual-silicon-v0.4.json",
  "fixtures/capability/virtual-silicon-v0.4-prereg.json",
  "fixtures/capability/virtual-silicon-v0.5.json",
  "fixtures/capability/virtual-silicon-v0.5-prereg.json",
  "fixtures/capability/virtual-silicon-v0.6.json",
  "fixtures/capability/virtual-silicon-v0.6-prereg.json",
  "fixtures/capability/virtual-silicon-v0.7.json",
  "fixtures/capability/virtual-silicon-v0.7-prereg.json",
  "src/lib/capability/engine/barrier-node.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v01.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v02.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v03.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v04.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v05.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v06.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark-v07.ts",
  "src/lib/capability/engine/virtual-silicon/benchmark.ts",
  "src/lib/capability/engine/virtual-silicon/cell.ts",
  "src/lib/capability/engine/virtual-silicon/cluster-v04.ts",
  "src/lib/capability/engine/virtual-silicon/edge-nodes-v05.ts",
  "src/lib/capability/engine/virtual-silicon/edge-nodes-v06.ts",
  "src/lib/capability/engine/virtual-silicon/memory.ts",
  "src/lib/capability/engine/virtual-silicon/scp-stub.ts",
  "src/lib/capability/engine/virtual-silicon/skip-recovery.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v01.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v02.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v03.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v04.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v05.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v06.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v07.ts",
  "src/lib/capability/engine/virtual-silicon/suite.ts",
  "src/lib/capability/engine/virtual-silicon/tetrahedral-unit-v07.ts",
] as const;

let preregSealed = false;

function assertSealed(): void {
  if (!preregSealed) throw new Error("an arm ran before the preregistration was sealed");
}

function repoRoot(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  return join(here, "..", "..", "..", "..", "..");
}

function messagesFor(task: V08Task): PortMessages {
  const ports: number[][] = [];
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    const cells = task.cells.filter((cell) => cell.cluster === cluster).sort((left, right) => left.cell - right.cell);
    ports.push(portWords(cells));
  }
  if (ports.length !== 4) throw new Error("a task has four child payloads");
  return [ports[0]!, ports[1]!, ports[2]!, ports[3]!];
}

function freshCells(): Level0Cell[] {
  return Array.from({ length: CELL_COUNT }, () => new Level0Cell());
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

function compareView(
  produced: { readonly ports: readonly number[]; readonly edges: readonly number[]; readonly outcome: number },
  reference: { readonly ports: readonly number[]; readonly edges: readonly number[]; readonly outcome: number },
): { readonly match: boolean; readonly ops: number } {
  let ops = 0;
  let match = true;
  for (let index = 0; index < 4; index += 1) {
    ops += 1;
    if (produced.ports[index] !== reference.ports[index]) match = false;
  }
  for (let index = 0; index < 6; index += 1) {
    ops += 1;
    if (produced.edges[index] !== reference.edges[index]) match = false;
  }
  ops += 1;
  if (produced.outcome !== reference.outcome) match = false;
  if (ops !== INTERFACE_COMPARE_OPS) throw new Error("interface compare drifted");
  return { match, ops };
}

function referenceWitnesses(task: V08Task): Witness[] {
  const witnesses: Witness[] = [];
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    const cells = task.cells.filter((cell) => cell.cluster === cluster).sort((left, right) => left.cell - right.cell);
    const computed = cells.map((cell) => step(cell.features));
    for (let index = 0; index < cells.length; index += 1) {
      const received: number[] = [];
      for (const bond of FOUR_CELL.bonds) {
        if (bond.b === index) received.push(edgePayload(computed[bond.a]!.state, bond.aEdge));
        if (bond.a === index) received.push(edgePayload(computed[bond.b]!.state, bond.bEdge));
      }
      const folded = foldReceived(computed[index]!.outcome, received);
      const state: VertexState = computed[index]!.state;
      const faces: VertexState = computed[index]!.faces;
      witnesses.push({ state, faces, outcome: folded.outcome });
    }
  }
  if (witnesses.length !== CELL_COUNT) throw new Error("reference witness count drifted");
  return witnesses;
}

type LevelBundle = Record<LedgerLevel, UnitAccounting>;

type TaskResult = {
  readonly flat: LevelBundle;
  readonly hierarchical: LevelBundle;
  readonly verified: boolean;
  readonly exact: number;
  readonly faces: number;
  readonly flatProbes: number;
  readonly hierarchicalProbes: number;
  readonly routes: number;
};

function withExtra(base: UnitAccounting, extra: Partial<UnitAccounting>): UnitAccounting {
  return addAccounting(base, { ...blankAccounting(), ...extra });
}

function runTask(task: V08Task): TaskResult {
  assertSealed();
  const messages = messagesFor(task);
  const flatCells = freshCells();
  const hierarchicalCells = freshCells();
  const children = createLevel1Children(hierarchicalCells);
  const parent = new Level2Supercluster(children);
  const flatDrive = driveFlatSupercluster(flatCells, messages);
  parent.load(messages);
  parent.step();
  const view = parent.commit();
  const flatProbes = rejectProbes(task.cells);
  const hierarchicalProbes = rejectProbes(task.cells);
  const reference = referenceWitnesses(task);
  let exact = 0;
  let faces = 0;
  let flatVerify = 0;
  let hierarchicalWitness = 0;
  for (let index = 0; index < CELL_COUNT; index += 1) {
    const flatWitness = flatCells[index]!.witness();
    const pure = compareWitness(flatWitness, reference[index]!);
    flatVerify += pure.ops;
    if (!pure.match) throw new Error(`flat cell ${index} diverged from the pure reference`);
    const compared = compareWitness(hierarchicalCells[index]!.witness(), flatWitness);
    hierarchicalWitness += compared.ops;
    if (compared.match) exact += 1;
    if (compared.faceMismatch) faces += 1;
  }
  let clusterVerify = 0;
  let clustersMatch = true;
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    const compared = compareView(children[cluster]!.commit(), flatDrive.clusterViews[cluster]!);
    clusterVerify += compared.ops;
    if (!compared.match) clustersMatch = false;
  }
  const level2Compared = compareView(view, flatDrive.level2);
  const verified = exact === CELL_COUNT
    && faces === 0
    && clustersMatch
    && level2Compared.match
    && flatProbes.rejected === CELL_COUNT
    && hierarchicalProbes.rejected === CELL_COUNT;
  const flatCellsCost = flatCells.reduce((sum, cell) => addAccounting(sum, cell.accounting()), blankAccounting());
  const hierarchicalCellsCost = hierarchicalCells.reduce((sum, cell) => addAccounting(sum, cell.accounting()), blankAccounting());
  const clusterCost = children.reduce((sum, child) => addAccounting(sum, child.accounting()), blankAccounting());
  const parentCost = parent.accounting();
  const clusterAggOps = flatDrive.clusterViews.reduce((sum, item) => sum + item.ops, 0);
  const clusterAggCount = flatDrive.clusterViews.reduce((sum, item) => sum + item.aggregations, 0);
  const flat: LevelBundle = {
    0: withExtra(flatCellsCost, { probeOps: flatProbes.ops, verifyOps: flatVerify }),
    1: withExtra(blankAccounting(), {
      routeOps: flatDrive.intraRouteOps,
      directedMessages: flatDrive.intraMessages,
      aggregationOps: clusterAggOps,
      aggregations: clusterAggCount,
    }),
    2: withExtra(blankAccounting(), {
      routeOps: flatDrive.interRouteOps,
      directedMessages: flatDrive.interMessages,
      aggregationOps: flatDrive.level2.ops,
      aggregations: flatDrive.level2.aggregations,
    }),
  };
  const hierarchical: LevelBundle = {
    0: withExtra(hierarchicalCellsCost, { probeOps: hierarchicalProbes.ops, verifyOps: hierarchicalWitness }),
    1: withExtra(subtractAccounting(clusterCost, hierarchicalCellsCost), { verifyOps: clusterVerify }),
    2: withExtra(subtractAccounting(parentCost, clusterCost), { verifyOps: level2Compared.ops }),
  };
  if (flatVerify !== CELL_COUNT * WITNESS_COMPARE_OPS) throw new Error("flat witness cost drifted");
  if (hierarchicalWitness !== CELL_COUNT * WITNESS_COMPARE_OPS) throw new Error("hierarchical witness cost drifted");
  if (clusterVerify !== CHILD_COUNT * INTERFACE_COMPARE_OPS) throw new Error("cluster compare cost drifted");
  if (level2Compared.ops !== INTERFACE_COMPARE_OPS) throw new Error("Level 2 compare cost drifted");
  if (flatDrive.deliveries !== INTER_CLUSTER_BONDS.length * 2 || parent.executionTrace().join(",") !== LEVEL2_ORDER.join(",")) {
    throw new Error("declared route count drifted");
  }
  return {
    flat,
    hierarchical,
    verified,
    exact,
    faces,
    flatProbes: flatProbes.rejected,
    hierarchicalProbes: hierarchicalProbes.rejected,
    routes: flatDrive.interMessages,
  };
}

type ArmId = "flat" | "hierarchical";

type ArmTotals = {
  readonly id: ArmId;
  readonly levels: LevelBundle;
  readonly totalOps: number;
  readonly interLevelMessages: number;
  readonly interLevelOps: number;
  readonly verifiedOutcomes: number;
  readonly bitExactMatches: number;
  readonly faceMismatches: number;
  readonly probesRejected: number;
  readonly totalCells: number;
  readonly totalTasks: number;
  readonly declaredRoutes: number;
};

function sumLevels(levels: LevelBundle): UnitAccounting {
  return addAccounting(addAccounting(levels[0], levels[1]), levels[2]);
}

function blankBundle(): LevelBundle {
  return { 0: blankAccounting(), 1: blankAccounting(), 2: blankAccounting() };
}

function addBundle(left: LevelBundle, right: LevelBundle): LevelBundle {
  return {
    0: addAccounting(left[0], right[0]),
    1: addAccounting(left[1], right[1]),
    2: addAccounting(left[2], right[2]),
  };
}

function blankArm(id: ArmId): ArmTotals {
  const levels = blankBundle();
  return {
    id,
    levels,
    totalOps: 0,
    interLevelMessages: 0,
    interLevelOps: 0,
    verifiedOutcomes: 0,
    bitExactMatches: 0,
    faceMismatches: 0,
    probesRejected: 0,
    totalCells: 0,
    totalTasks: 0,
    declaredRoutes: 0,
  };
}

function accumulate(total: ArmTotals, levels: LevelBundle, task: { verified: boolean; exact: number; faces: number; probes: number; routes: number }): ArmTotals {
  const nextLevels = addBundle(total.levels, levels);
  const summed = sumLevels(nextLevels);
  return {
    id: total.id,
    levels: nextLevels,
    totalOps: totalFromAccounting(summed),
    interLevelMessages: interLevelMessages(summed),
    interLevelOps: interLevelOps(summed),
    verifiedOutcomes: total.verifiedOutcomes + (task.verified ? 1 : 0),
    bitExactMatches: total.bitExactMatches + task.exact,
    faceMismatches: total.faceMismatches + task.faces,
    probesRejected: total.probesRejected + task.probes,
    totalCells: total.totalCells + CELL_COUNT,
    totalTasks: total.totalTasks + 1,
    declaredRoutes: total.declaredRoutes + task.routes,
  };
}

function runWorkload(tasks: readonly V08Task[]): { flat: ArmTotals; hierarchical: ArmTotals } {
  let flat = blankArm("flat");
  let hierarchical = blankArm("hierarchical");
  for (const task of tasks) {
    const result = runTask(task);
    flat = accumulate(flat, result.flat, {
      verified: result.verified,
      exact: result.exact,
      faces: result.faces,
      probes: result.flatProbes,
      routes: result.routes,
    });
    hierarchical = accumulate(hierarchical, result.hierarchical, {
      verified: result.verified,
      exact: result.exact,
      faces: result.faces,
      probes: result.hierarchicalProbes,
      routes: result.routes,
    });
  }
  return { flat, hierarchical };
}

function withinBound(flatOps: number, hierarchicalOps: number): { readonly passed: boolean; readonly finite: boolean; readonly test: string } {
  const finite = flatOps > 0 && hierarchicalOps > 0 && Number.isSafeInteger(flatOps) && Number.isSafeInteger(hierarchicalOps);
  const left = hierarchicalOps * BOUND_DENOMINATOR;
  const right = flatOps * BOUND_NUMERATOR;
  const safe = Number.isSafeInteger(left) && Number.isSafeInteger(right);
  return { passed: finite && safe && left <= right, finite: finite && safe, test: `${left} <= ${right}` };
}

function armRecord(arm: ArmTotals) {
  const per = arm.verifiedOutcomes > 0 ? round12(arm.totalOps / arm.verifiedOutcomes) : null;
  const summed = sumLevels(arm.levels);
  const rows = ([0, 1, 2] as const).flatMap((level) => messageRows(level, arm.levels[level], {
    cells: level === 0 ? arm.totalCells : 0,
    probes: level === 0 ? arm.totalCells : 0,
    verifies: level === 0
      ? arm.totalCells
      : arm.id === "hierarchical" && level === 1
        ? arm.totalTasks * CHILD_COUNT
        : arm.id === "hierarchical" && level === 2
          ? arm.totalTasks
          : 0,
  }));
  if (rowsOps(rows) !== arm.totalOps) throw new Error(`${arm.id} message rows do not sum to totalOps`);
  if (arm.levels[0].scpStubOps + arm.levels[1].scpStubOps + arm.levels[2].scpStubOps !== 0) {
    throw new Error("the 4D-SCP stub was called");
  }
  return {
    id: arm.id,
    totalOps: arm.totalOps,
    opsPerVerifiedOutcome: per,
    verifiedOutcomes: arm.verifiedOutcomes,
    verifiedRatio: `${arm.verifiedOutcomes}/${arm.totalTasks}`,
    bitExactMatches: arm.bitExactMatches,
    bitExactRatio: `${arm.bitExactMatches}/${arm.totalCells}`,
    faceMismatches: arm.faceMismatches,
    probesRejected: arm.probesRejected,
    probeRatio: `${arm.probesRejected}/${arm.totalCells}`,
    totalCells: arm.totalCells,
    totalTasks: arm.totalTasks,
    declaredRoutes: arm.declaredRoutes,
    interLevelMessages: arm.interLevelMessages,
    interLevelOps: arm.interLevelOps,
    channelsSumToTotal: totalFromAccounting(summed) === arm.totalOps,
    levels: ([0, 1, 2] as const).map((level) => ({
      level,
      totalOps: totalFromAccounting(arm.levels[level]),
      interLevelMessages: interLevelMessages(arm.levels[level]),
      interLevelOps: interLevelOps(arm.levels[level]),
      ...arm.levels[level],
    })),
    messages: rows,
  };
}

function assertContracts(): {
  readonly isolationAttempts: number;
  readonly undeclaredRejected: true;
  readonly level3FoldRefused: true;
} {
  assertLevel2InterfaceShape();
  const isolation = assertSealRejectsPrivateRead();
  const routing = assertUndeclaredRouteRejected();
  if (routing.acceptCalls !== 0) throw new Error("an undeclared route called accept");
  const cells = freshCells();
  const parent = new Level2Supercluster(createLevel1Children(cells));
  const words = Array.from({ length: 16 }, () => 1);
  const messages: PortMessages = [words, words, words, words];
  parent.load(messages);
  parent.step();
  const view = parent.commit();
  let bare = false;
  try {
    parent.fold();
  } catch (error) {
    bare = error instanceof Error && error.message.includes("Level 3 is not built");
  }
  parent.accept(0, 1);
  let loaded = false;
  try {
    parent.fold();
  } catch (error) {
    loaded = error instanceof Error && error.message.includes("Level 3 is not built");
  }
  const again = parent.commit();
  if (!bare || !loaded || again.outcome !== view.outcome || again.level !== 2) {
    throw new Error("Level 3 fold was not refused, or accept changed the committed view");
  }
  if (BOUND_NUMERATOR !== 51529 || BOUND_DENOMINATOR !== 38416) throw new Error("compounded bound drifted from 51529/38416");
  if (expectedFlatTrace().length < LEVEL2_ORDER.length) throw new Error("flat order is shorter than the Level 2 order");
  return { isolationAttempts: isolation.attempts, undeclaredRejected: routing.rejected, level3FoldRefused: true };
}

function frozenHashes(): { readonly path: string; readonly sha256: string }[] {
  const root = repoRoot();
  if (!readFileSync(join(root, "package.json"), "utf8").includes("check:virtual-silicon-v0.7")) {
    throw new Error("repo root resolution drifted");
  }
  return FROZEN_FILES.map((path) => ({ path, sha256: sha256Text(readFileSync(join(root, path), "utf8")) }));
}

function bondTable() {
  return INTER_CLUSTER_BONDS.map((bond, index) => ({
    edge: index,
    bond: `${bond.a}-${bond.b}`,
    child_a_edge: bond.aEdge,
    child_b_edge: bond.bEdge,
    payload: `child ${bond.a} committed edge ${bond.aEdge} and child ${bond.b} committed edge ${bond.bEdge}`,
    unused_child_edges: [3, 4, 5],
  }));
}

export function preregistrationBody(schedule = buildVirtualSiliconV08Tasks()) {
  return {
    format: "virtual-silicon-v0.8-preregistration",
    milestone: "V0.8",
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
    hierarchy: { level2_children: CHILD_COUNT, cells: CELL_COUNT, level3: "PROPOSED" },
    interface_rule: LEVEL2_INTERFACE_RULE,
    commit_rule: LEVEL2_COMMIT_RULE,
    bond_rule: INTER_CLUSTER_BOND_RULE,
    bonds: bondTable(),
    level2_order: [...LEVEL2_ORDER],
    flat_order: [...expectedFlatTrace()],
    baseline_rule: BASELINE_RULE,
    correctness_rule: CORRECTNESS_RULE,
    total_ops_rule: TOTAL_OPS_RULE,
    bound_rule: BOUND_RULE,
    prior_level_numerator: PRIOR_LEVEL_NUMERATOR,
    prior_level_denominator: PRIOR_LEVEL_DENOMINATOR,
    bound_numerator: BOUND_NUMERATOR,
    bound_denominator: BOUND_DENOMINATOR,
    bound_source: "V0.7 measured 227/196 per composition level. This bound squares that ratio. It is not derived from a V0.8 ledger.",
    questions: [
      {
        id: "Q1",
        prompt: "Does the Level 2 supercluster match the flat 16-cell reference inside the compounded overhead bound?",
        tests: [
          "four Level 1 children and 16 cells",
          "sealed children reject private reads",
          "undeclared routes are rejected",
          "cell state, faces, outcomes, Level 1 views, and the Level 2 view match the flat arm",
          "every unverified probe is rejected",
          "every level and message cost is inside the total",
          "the same inputs produce the same measurement hash twice",
          "hierarchical ops per verified outcome are at most flat times 51529/38416",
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
    acceptance_definitions: [
      { id: 1, name: "Hierarchy", rule: "The parent addresses 4 Level 1 children." },
      { id: 2, name: "Base units", rule: "Each task addresses 16 Level 0 cells." },
      { id: 3, name: "Interface isolation", rule: "A sealed child throws on a private read." },
      { id: 4, name: "Correctness", rule: "Bit-exact against the flat 16-cell reference." },
      { id: 5, name: "Routing", rule: "Only declared bonds are delivered. An undeclared route throws before accept." },
      { id: 6, name: "Accounting", rule: "Every inter-level operation is inside totalOps, split by level and message type." },
      { id: 7, name: "Repeatability", rule: "Two runs on the frozen inputs produce the same measurement hash." },
      { id: 8, name: "Regression", rule: "V0 through V0.7 fixtures and engines keep the bytes hashed in the report." },
      { id: 9, name: "Evidence", rule: "The preregistration hash is sealed before the arms, and the replay command reproduces the report." },
    ],
    scp_stub: {
      label: SCP_STUB_LABEL,
      kind: SCP_STUB_KIND,
      is_rtl_hardware: false,
      wired_to_production: false,
      called: false,
    },
    scope: {
      level2: true,
      level3: false,
      new_memory_systems: false,
      recursive_optimizer: false,
      shared_bus: false,
      all_to_all: false,
      edge_nodes: 0,
      children: CHILD_COUNT,
      cells: CELL_COUNT,
    },
    tasks: WORKLOADS.flatMap((workload) => schedule[workload.id].map((task) => ({
      workload: task.workload,
      taskId: task.taskId,
      taskIndex: task.taskIndex,
      pass: task.pass,
      seed: task.seed,
      unique: task.unique,
      signature: task.signature,
      cells: task.cells.map((cell) => ({
        cluster: cell.cluster,
        cell: cell.cell,
        index: cell.index,
        features: [...cell.features],
        signature: cell.signature,
        futureProbe: [...cell.futureProbe],
      })),
    }))),
  };
}

export function sealVirtualSiliconV08Preregistration(): {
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

type Measured = {
  readonly contracts: ReturnType<typeof assertContracts>;
  readonly workloads: ReturnType<typeof workloadRecord>[];
  readonly frozen: ReturnType<typeof frozenHashes>;
};

function workloadRecord(id: WorkloadId, tasks: readonly V08Task[]) {
  const ran = runWorkload(tasks);
  const flat = armRecord(ran.flat);
  const hierarchical = armRecord(ran.hierarchical);
  const bound = withinBound(flat.totalOps, hierarchical.totalOps);
  const correct = flat.bitExactMatches === flat.totalCells
    && hierarchical.bitExactMatches === hierarchical.totalCells
    && flat.faceMismatches === 0
    && hierarchical.faceMismatches === 0
    && flat.probesRejected === flat.totalCells
    && hierarchical.probesRejected === hierarchical.totalCells
    && flat.verifiedOutcomes === tasks.length
    && hierarchical.verifiedOutcomes === tasks.length;
  const accounted = flat.channelsSumToTotal && hierarchical.channelsSumToTotal;
  const finite = bound.finite && accounted && flat.verifiedOutcomes > 0 && hierarchical.verifiedOutcomes > 0;
  return {
    id,
    profile: WORKLOADS.find((workload) => workload.id === id)!.profile,
    passes: 1,
    seeds: [...WORKLOADS.find((workload) => workload.id === id)!.seeds],
    tasks: tasks.length,
    arms: [flat, hierarchical],
    bound_test: bound.test,
    bound_passed: bound.passed,
    correct,
    accounted,
    finite,
    passed: finite && correct && bound.passed && accounted,
    levels: [0, 1, 2].map((level) => ({
      level,
      flatOps: flat.levels[level]!.totalOps,
      hierarchicalOps: hierarchical.levels[level]!.totalOps,
      flatInterLevelOps: flat.levels[level]!.interLevelOps,
      hierarchicalInterLevelOps: hierarchical.levels[level]!.interLevelOps,
    })),
  };
}

function measure(): Measured {
  assertSealed();
  const contracts = assertContracts();
  const schedule = buildVirtualSiliconV08Tasks();
  return {
    contracts,
    workloads: WORKLOADS.map((workload) => workloadRecord(workload.id, schedule[workload.id])),
    frozen: frozenHashes(),
  };
}

function ratioOf(flatOps: number, hierarchicalOps: number, flatVerified: number, hierarchicalVerified: number): number | null {
  if (flatVerified <= 0 || hierarchicalVerified <= 0) return null;
  return round12((hierarchicalOps / hierarchicalVerified) / (flatOps / flatVerified));
}

export function buildVirtualSiliconV08Fixture(): {
  text: string;
  hash: string;
  fileSha256: string;
  preregText: string;
  preregHash: string;
  preregFileSha256: string;
} {
  const prereg = sealVirtualSiliconV08Preregistration();
  const first = measure();
  const second = measure();
  const repeatHash = sha256Text(stableJson(first));
  const repeatMatch = repeatHash === sha256Text(stableJson(second));
  const workloads = first.workloads;
  const flatOps = workloads.reduce((sum, workload) => sum + workload.arms[0]!.totalOps, 0);
  const hierarchicalOps = workloads.reduce((sum, workload) => sum + workload.arms[1]!.totalOps, 0);
  const tasks = workloads.reduce((sum, workload) => sum + workload.tasks, 0);
  const flatVerified = workloads.reduce((sum, workload) => sum + workload.arms[0]!.verifiedOutcomes, 0);
  const hierarchicalVerified = workloads.reduce((sum, workload) => sum + workload.arms[1]!.verifiedOutcomes, 0);
  const aggregateBound = withinBound(flatOps, hierarchicalOps);
  const correct = workloads.every((workload) => workload.correct);
  const accounted = workloads.every((workload) => workload.accounted);
  const finite = aggregateBound.finite && workloads.every((workload) => workload.finite) && repeatMatch;
  const boundPassed = aggregateBound.passed && workloads.every((workload) => workload.bound_passed);
  const probesPass = workloads.every((workload) => workload.arms[0]!.probesRejected === workload.arms[0]!.totalCells
    && workload.arms[1]!.probesRejected === workload.arms[1]!.totalCells);
  const cellsPass = workloads.every((workload) => workload.arms[0]!.totalCells === workload.tasks * CELL_COUNT);
  const routesPass = workloads.every((workload) => workload.arms[0]!.declaredRoutes === workload.tasks * INTER_CLUSTER_BONDS.length * 2
    && workload.arms[1]!.declaredRoutes === workload.tasks * INTER_CLUSTER_BONDS.length * 2);
  const acceptance = [
    { id: 1, name: "Hierarchy", passed: CHILD_COUNT === 4, detail: `${CHILD_COUNT} Level 1 children` },
    { id: 2, name: "Base units", passed: CELL_COUNT === 16 && cellsPass, detail: `${CELL_COUNT} cells per task` },
    { id: 3, name: "Interface isolation", passed: first.contracts.isolationAttempts === 6, detail: `${first.contracts.isolationAttempts} private reads rejected` },
    { id: 4, name: "Correctness", passed: correct, detail: "bit-exact against the flat 16-cell reference" },
    { id: 5, name: "Routing", passed: first.contracts.undeclaredRejected === true && routesPass, detail: "undeclared route rejected; declared bonds delivered on both arms" },
    { id: 6, name: "Accounting", passed: accounted, detail: "level and message rows sum to totalOps" },
    { id: 7, name: "Repeatability", passed: repeatMatch, detail: repeatHash },
    { id: 8, name: "Regression", passed: first.frozen.length === FROZEN_FILES.length && first.frozen.every((item, index) => item.sha256 === second.frozen[index]?.sha256), detail: `${first.frozen.length} frozen files hashed` },
    { id: 9, name: "Evidence", passed: prereg.hash.length === 64 && preregSealed, detail: V08_REPLAY_COMMAND },
  ];
  const acceptancePass = acceptance.every((item) => item.passed) && probesPass && first.contracts.level3FoldRefused;
  const passed = finite && correct && accounted && boundPassed && acceptancePass && probesPass;
  const verdict = verdictFor(passed, finite && flatVerified > 0 && hierarchicalVerified > 0);
  const speedup = hierarchicalOps < flatOps;
  const flatMessages = workloads.reduce((sum, workload) => sum + workload.arms[0]!.interLevelMessages, 0);
  const hierarchicalMessages = workloads.reduce((sum, workload) => sum + workload.arms[1]!.interLevelMessages, 0);
  const flatMessageOps = workloads.reduce((sum, workload) => sum + workload.arms[0]!.interLevelOps, 0);
  const hierarchicalMessageOps = workloads.reduce((sum, workload) => sum + workload.arms[1]!.interLevelOps, 0);
  const messages = mergeMessages(workloads);
  const body = {
    format: "virtual-silicon-v0.8",
    milestone: "V0.8",
    status: V08_STATUS,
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
    level3: "PROPOSED",
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: prereg.fileSha256,
    fresh_seeds: [...FRESH_SEEDS],
    decisions: [...DECISIONS],
    configuration: {
      barrier_node: false,
      skip_and_recovery: false,
      edge_nodes: false,
      passes: 1,
      children: CHILD_COUNT,
      cells: CELL_COUNT,
      rule: "BarrierNode is off. Skip-and-recovery is off. Edge nodes are off. The 4D-SCP STUB is not called. No memory record is stored.",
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
      children: CHILD_COUNT,
      cells: CELL_COUNT,
      rule: LEVEL2_INTERFACE_RULE,
      commit_rule: LEVEL2_COMMIT_RULE,
      level2_order: [...LEVEL2_ORDER],
      flat_order_length: expectedFlatTrace().length,
    },
    bonds: bondTable(),
    bond_rule: INTER_CLUSTER_BOND_RULE,
    baseline_rule: BASELINE_RULE,
    bound: {
      numerator: BOUND_NUMERATOR,
      denominator: BOUND_DENOMINATOR,
      prior_level_numerator: PRIOR_LEVEL_NUMERATOR,
      prior_level_denominator: PRIOR_LEVEL_DENOMINATOR,
      rule: BOUND_RULE,
    },
    correctness_rule: CORRECTNESS_RULE,
    total_ops_rule: TOTAL_OPS_RULE,
    acceptance,
    probes_rejected: probesPass,
    level3_fold_refused: first.contracts.level3FoldRefused,
    repeatability: { runs: 2, hash: repeatHash, match: repeatMatch },
    frozen_files: first.frozen,
    workloads,
    messages,
    aggregate: {
      tasks,
      cells: tasks * CELL_COUNT,
      flat: {
        totalOps: flatOps,
        opsPerVerifiedOutcome: flatVerified > 0 ? round12(flatOps / flatVerified) : null,
        interLevelMessages: flatMessages,
        interLevelOps: flatMessageOps,
        verifiedOutcomes: flatVerified,
      },
      hierarchical: {
        totalOps: hierarchicalOps,
        opsPerVerifiedOutcome: hierarchicalVerified > 0 ? round12(hierarchicalOps / hierarchicalVerified) : null,
        interLevelMessages: hierarchicalMessages,
        interLevelOps: hierarchicalMessageOps,
        verifiedOutcomes: hierarchicalVerified,
      },
      ratio: ratioOf(flatOps, hierarchicalOps, flatVerified, hierarchicalVerified),
      bound_test: aggregateBound.test,
      bound_passed: aggregateBound.passed,
      correct,
      accounted,
      speedup_claimed: speedup,
      speedup_rule: "A speedup is claimed only when hierarchical totalOps is strictly smaller than flat totalOps.",
    },
    question: {
      id: "Q1",
      prompt: "Does the Level 2 supercluster match the flat 16-cell reference inside the compounded overhead bound?",
      verdict,
      failing_workloads: workloads.filter((workload) => workload.finite && !workload.passed).map((workload) => workload.id),
    },
    verdict,
    scope: {
      level2: true,
      level3: false,
      new_memory_systems: false,
      recursive_optimizer: false,
      shared_bus: false,
      all_to_all: false,
      edge_nodes: 0,
    },
    replay: { command: V08_REPLAY_COMMAND, check: V08_CHECK_COMMAND },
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

function mergeMessages(workloads: ReturnType<typeof workloadRecord>[]): { flat: MessageRow[]; hierarchical: MessageRow[] } {
  function fold(id: ArmId): MessageRow[] {
    const map = new Map<string, MessageRow>();
    for (const workload of workloads) {
      const arm = workload.arms.find((item) => item.id === id);
      if (!arm) throw new Error(`missing ${id} arm`);
      for (const row of arm.messages) {
        const key = `${row.level}:${row.type}`;
        const prior = map.get(key);
        map.set(key, prior ? { ...row, count: prior.count + row.count, ops: prior.ops + row.ops } : { ...row });
      }
    }
    return [...map.values()].sort((left, right) => left.level - right.level || left.type.localeCompare(right.type));
  }
  return { flat: fold("flat"), hierarchical: fold("hierarchical") };
}

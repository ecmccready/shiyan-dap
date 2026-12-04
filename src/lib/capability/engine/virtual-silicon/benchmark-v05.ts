/**
 * Virtual Silicon V0.5. The V0.4 4-cell cluster plus four constrained edge nodes.
 * The preregistration hash is sealed before Baseline, Arm B, or Arm G runs.
 * Face-sum skip-and-recovery is the V0.2/V0.3 rule, applied inside each cell on a miss.
 * Software operation counts only. No physical board and no plant writes.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BARRIER_DECLARED,
  BARRIER_RULE,
  COUPLING_RULE as BARRIER_COUPLING_RULE,
  RELATION_RULE,
  Y_RULE,
  admitModulation,
  demonstrateBarrierNode,
  readOnlySystemIdentity,
  runContractingBarrier,
} from "../barrier-node";
import { seal, sha256Text, stableJson } from "../hash";
import { PRODUCED_FACE_COMPARE_OPS, exactLeverageBeats, round12, round6, type Verdict } from "./benchmark-v02";
import {
  EXCHANGE_ORDER,
  FOUR_CELL,
  PAYLOAD_FORMAT,
  PAYLOAD_WIDTH,
  RECEIVE_LEDGER,
  RECEIVE_OPS,
  SEND_LEDGER,
  SEND_OPS,
  degreeOf,
  foldReceived,
  topologyRecord,
} from "./cluster-v04";
import { declaredCellCosts, step, type VertexState } from "./cell";
import {
  COST_SPLIT_RULE,
  EDGE_NODE_COUNT,
  EDGE_NODES,
  FIXED_POINT_LEDGER,
  FIXED_POINT_MAP_RULE,
  FIXED_POINT_OPS,
  IMPLEMENTATION_ORDER_RULE,
  INTEGER_MIDPOINT,
  INTERSECTION_LEDGER,
  INTERSECTION_MAP_RULE,
  INTERSECTION_OPS,
  MESSAGE_RULE,
  NEW_LINKS,
  PLACEMENT_RULE,
  assertEdgeNodes,
  edgeNodeOpsForSender,
  edgeNodeRecord,
  exchangeThroughEdgeNodes,
  type NodePass,
} from "./edge-nodes-v05";
import {
  BITEXACT_VERIFY_OPS,
  CausalVerifiedMemory,
  HIT_VERIFY_OPS,
  PROBE_VERIFY_OPS,
  RETRIEVE_OPS,
  STORE_OPS,
  countBitExact,
  rejectUnverifiedProbe,
} from "./memory";
import {
  ENERGY_ESTIMATES,
  FACE_SUM_HEADER,
  HIT_RULE,
  RECOVERY_OPS,
  RECOVERY_OP_LEDGER,
  RECOVERY_RULE,
  SCP_STUB_ENCODED_INTEGERS,
  SCP_STUB_KIND,
  SCP_STUB_LABEL,
  SCP_STUB_MISS_OPS,
  SCP_STUB_RAW_FACE_INTEGERS,
  SKIPPED_FACE_UPDATES,
  STUB_OP_LEDGER,
  evaluateMemoryMiss,
  skippedFaceOps,
} from "./skip-recovery";
import { CELL_FEATURE_BIASES, FRESH_SEEDS, STREAM_PASSES, buildVirtualSiliconV05Tasks, type ClusterTask } from "./suite-v05";

export const V05_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v0.5.json";
export const V05_PREREG_PATH = "fixtures/capability/virtual-silicon-v0.5-prereg.json";
export const V05_REPLAY_COMMAND = "npm run virtual-silicon:v0.5-benchmark";
export const V05_CHECK_COMMAND = "npm run check:virtual-silicon-v0.5";
export const V05_STATUS = "RECORDED — SOFTWARE EDGE-NODE TEST";
export const V05_TOPOLOGY_ID = "four-cell-plus-edge-nodes";

export const TOTAL_OPS_RULE =
  "A cell totalOps is vertexOps + faceOps + outcomeOps + localCommunicationOps + exchangeSendOps + exchangeReceiveOps + edgeNodeOps + memoryStoreOps + memoryRetrieveOps + memoryVerifyOps + scpStubOps + recoveryOps. outcomeOps includes the local outcome fold and the received-residue fold. exchangeSendOps and exchangeReceiveOps are the bond ledgers. edgeNodeOps is the frozen map on each directed residue this cell sends through a hosted bond. Local edge messages stay in localCommunicationOps and are not added a second time. The BarrierNode orbit is not inside the cell total and is not inside edgeNodeOps. Aggregate totalOps is the sum of the cell totals plus barrierLoopOps counted once per cluster task. A hit adds no vertex, face, outcome, edge, exchange, edge-node, stub, or recovery operations.";

export const AVOIDED_RULE =
  "computationsAvoided counts cell compute operations the arm does not perform. On a verified whole-cluster memory hit it equals the full miss compute without face skipping: the V0 computeOps plus the received-residue fold. It does not include communication, edge-node maps, memory, barrier, stub, or recovery. On an Arm G miss it equals the skipped face updates and does not include stub, recovery, or edge-node maps. On an Arm B miss and on every Baseline cell it is 0.";

export const COMMUNICATION_RULE =
  "On a miss every cell emits its six local edge messages and then runs the frozen six-bond exchange. Each bonded edge contributes one send and one receive of a single residue. Four of the six bonds pass that residue through a constrained node. The other two bonds forward the raw residue. On a whole-cluster hit every cell exchanges nothing and visits no node. There is no bus, no new link, and no payload of four vertex words.";

export const MEMORY_RULE =
  "Each cell has its own V0 causal verified memory. A cell does not read another cell's memory. The record holds that cell's four vertex integers and its outcome, including received residues folded into that outcome after the edge-node maps. It does not hold faces. A record is written only after the cell matches Baseline on vertex state and outcome and the unverified probe was rejected. Baseline does not store and does not reuse. Hits are taken only when every cell in the cluster task hits.";

export const COUPLING_RULE =
  "Arm B never calls the 4D-SCP stub and never skips a face update. Arm G calls the explicitly labeled 4D-SCP STUB only on a memory miss, once per cell, using that cell's vertex residues. The stub skips that cell's four face updates and recovery reconstructs those faces. Neighbor exchange and the edge-node maps do not feed the face update. On a hit, stub operations and recovery operations are zero. Baseline, Arm B, and Arm G apply the same edge-node maps.";

export const SUCCESS_CONDITION =
  "Arm G beats Arm B on aggregate ops per verified cluster outcome, leverageGvsB = armB.opsPerVerifiedOutcome / armG.opsPerVerifiedOutcome > 1.0. Every cluster outcome is verified, recovery matches Baseline bit for bit, every unverified probe is rejected, and every edge-node, communication, barrier, memory, stub, and recovery cost is inside totalOps. The displayed ratio is rounded to 12 decimal places. The comparison that decides the verdict is the integer test verified_G * totalOps_B > verified_B * totalOps_G.";

export const VERDICT_RULE =
  "INSUFFICIENT_EVIDENCE when Baseline, Arm B, or Arm G is missing, a verified-outcome count is not positive, a totalOps value is not positive, or a ratio is not finite. Otherwise the topology is MET when the integer leverage test is true and Baseline, Arm B, and Arm G each verify every cluster task, match Baseline bit for bit, and reject every unverified probe. The topology is NOT MET when that test fails or a correctness count is short. INSUFFICIENT_EVIDENCE is not used for a completed comparison that fails the integer test.";

export const LEVERAGE_G_VS_B =
  "leverageGvsB = armB.opsPerVerifiedOutcome / armG.opsPerVerifiedOutcome, with opsPerVerifiedOutcome = aggregate totalOps / verified cluster outcomes.";

export const LEVERAGE_G_VS_BASELINE =
  "leverageGvsBaseline = baseline.opsPerVerifiedOutcome / armG.opsPerVerifiedOutcome, using the same aggregate totals.";

export const V04_CONTEXT_RULE =
  "The result file reports the committed V0.4 4-cell Arm B total, Arm G total, and leverage beside the V0.5 totals. Those V0.4 figures come from fixtures/capability/virtual-silicon-v0.4.json. The seed sets differ. The comparison is context, not a paired test.";

export const DECISIONS = [
  "Start from the V0.4 4-cell cluster and its six bonds. Do not rerun the 2-cell cluster. The question is this richer topology only.",
  "Read the comma in the owner's relations as multiplication, the reading already frozen in BarrierNode v1. y stays 1. The modulus stays 65536. No new coefficient is introduced.",
  "Place the three intersection nodes on the three bonds incident to cell 0, bond order 0-1, 0-2, 0-3. Place the fixed-point node on bond 2-3, the last bond in the frozen list. Leave bonds 1-2 and 1-3 without a node.",
  "Anchor each node at the lower cell index of its bond and record the other cell's edge as the same bond, not as a second node. Position is the integer midpoint, barycentric weights (1, 1).",
  "An intersection node writes (y*x + y*x) mod 65536. A fixed-point node evaluates the barrier predicate and writes one floor-divide-by-2 step. The full contraction orbit stays in barrierLoopOps, once per task, on Arm B and Arm G only.",
  "Charge each node map to the sending cell. Count messagesTo and messagesFrom once per directed residue. Do not add those counts on top of the inter-cell total, and do not create a link.",
  "Keep the V0.2/V0.3 face-sum skip inside each cell. The 4D-SCP STUB label stays. Hits still skip exchange, nodes, stub, and recovery.",
  "Use four new seeds and the V0.4 schedule shape: 4 seeds, 4 uniques, 4 passes. Arms share that workload. Baseline recomputes every task. Arm B and Arm G reuse a whole-cluster hit.",
] as const;

const ARM_LIST = [
  {
    id: "baseline",
    arm: "baseline",
    label: "Baseline",
    barrier: false,
    skipRecovery: false,
    detail: "Full face updates, the six-bond exchange, and the four edge-node maps on every cluster task. No BarrierNode reuse. No 4D-SCP stub. Bit-exact ground truth.",
  },
  {
    id: "B",
    arm: "B",
    label: "Arm B",
    barrier: true,
    skipRecovery: false,
    detail: "BarrierNode reuse. No face-sum skip. The six-bond exchange and the four edge-node maps run on a miss. Barrier cost counted once per cluster task.",
  },
  {
    id: "G",
    arm: "G",
    label: "Arm G",
    barrier: true,
    skipRecovery: true,
    detail: "BarrierNode reuse plus the V0.2/V0.3 face-sum skip-and-recovery rule inside each cell on a miss. The six-bond exchange and the four edge-node maps still run. Stub, recovery, edge-node, and barrier costs counted.",
  },
] as const;

type ArmSpec = (typeof ARM_LIST)[number];

type Reference = {
  readonly state: VertexState;
  readonly faces: VertexState;
  readonly outcome: number;
};

export type CellRow = {
  readonly taskId: string;
  readonly taskIndex: number;
  readonly cell: number;
  readonly pass: number;
  readonly seed: number;
  readonly unique: number;
  readonly signature: string;
  readonly reused: boolean;
  readonly newlyComputed: boolean;
  readonly stored: boolean;
  readonly probeRejected: boolean;
  readonly futureProbeMiss: boolean;
  readonly newestVisibleTaskIndex: number;
  readonly bitExact: boolean;
  readonly faceMismatch: boolean;
  readonly outcome: number;
  readonly state: VertexState;
  readonly faces: VertexState;
  readonly faceStateProduced: boolean;
  readonly vertexOps: number;
  readonly faceOps: number;
  readonly localOutcomeOps: number;
  readonly receivedFoldOps: number;
  readonly outcomeOps: number;
  readonly computeOps: number;
  readonly localEdgeMessages: number;
  readonly interCellMessages: number;
  readonly edgeMessages: number;
  readonly localCommunicationOps: number;
  readonly exchangeSendOps: number;
  readonly exchangeReceiveOps: number;
  readonly communicationOps: number;
  readonly edgeNodeOps: number;
  readonly edgeNodeMessages: number;
  readonly memoryStoreOps: number;
  readonly memoryRetrieveOps: number;
  readonly memoryVerifyOps: number;
  readonly scpStubOps: number;
  readonly scpStubApplied: boolean;
  readonly recoveryOps: number;
  readonly recoveryApplied: boolean;
  readonly computationsAvoided: number;
  readonly totalOps: number;
};

type LocalEval = {
  readonly state: VertexState;
  readonly faces: VertexState;
  readonly outcome: number;
  readonly vertexOps: number;
  readonly faceOps: number;
  readonly outcomeOps: number;
  readonly edgeMessages: number;
  readonly communicationOps: number;
  readonly scpStubOps: number;
  readonly recoveryOps: number;
};

function localEval(features: ClusterTask["cells"][number]["features"], skip: boolean): LocalEval {
  if (skip) {
    const evaluated = evaluateMemoryMiss(features);
    if (evaluated.compressed.header !== FACE_SUM_HEADER) throw new Error("face-sum header drifted");
    return {
      state: evaluated.state,
      faces: evaluated.faces,
      outcome: evaluated.outcome,
      vertexOps: evaluated.vertexOps,
      faceOps: evaluated.faceOps,
      outcomeOps: evaluated.outcomeOps,
      edgeMessages: evaluated.edgeMessages,
      communicationOps: evaluated.communicationOps,
      scpStubOps: evaluated.scpStubOps,
      recoveryOps: evaluated.recoveryOps,
    };
  }
  const evaluated = step(features);
  return {
    state: evaluated.state,
    faces: evaluated.faces,
    outcome: evaluated.outcome,
    vertexOps: evaluated.vertexOps,
    faceOps: evaluated.faceOps,
    outcomeOps: evaluated.outcomeOps,
    edgeMessages: evaluated.edgeMessages,
    communicationOps: evaluated.communicationOps,
    scpStubOps: 0,
    recoveryOps: 0,
  };
}

function cellTotal(row: {
  computeOps: number;
  communicationOps: number;
  edgeNodeOps: number;
  memoryStoreOps: number;
  memoryRetrieveOps: number;
  memoryVerifyOps: number;
  scpStubOps: number;
  recoveryOps: number;
}): number {
  return row.computeOps
    + row.communicationOps
    + row.edgeNodeOps
    + row.memoryStoreOps
    + row.memoryRetrieveOps
    + row.memoryVerifyOps
    + row.scpStubOps
    + row.recoveryOps;
}

function assertClosedForm(row: CellRow, arm: ArmSpec): void {
  const degree = degreeOf(FOUR_CELL, row.cell);
  const costs = declaredCellCosts();
  const fullCompute = costs.computeOps + degree * 2;
  if (row.computeOps !== row.vertexOps + row.faceOps + row.outcomeOps) throw new Error("compute split drifted");
  if (row.outcomeOps !== row.localOutcomeOps + row.receivedFoldOps) throw new Error("outcome split drifted");
  if (row.communicationOps !== row.localCommunicationOps + row.exchangeSendOps + row.exchangeReceiveOps) {
    throw new Error("communication split drifted");
  }
  if (row.edgeMessages !== row.localEdgeMessages + row.interCellMessages) throw new Error("edge message split drifted");
  if (row.totalOps !== cellTotal(row)) throw new Error("cell totalOps omitted a counted channel");
  if (row.reused) {
    if (
      row.vertexOps !== 0
      || row.faceOps !== 0
      || row.outcomeOps !== 0
      || row.communicationOps !== 0
      || row.edgeMessages !== 0
      || row.edgeNodeOps !== 0
      || row.edgeNodeMessages !== 0
      || row.scpStubOps !== 0
      || row.recoveryOps !== 0
      || row.computationsAvoided !== fullCompute
      || row.memoryRetrieveOps !== RETRIEVE_OPS * 2
      || row.memoryVerifyOps !== PROBE_VERIFY_OPS + HIT_VERIFY_OPS + BITEXACT_VERIFY_OPS
      || row.memoryStoreOps !== 0
    ) {
      throw new Error("hit accounting drifted");
    }
    return;
  }
  const faceOps = arm.skipRecovery ? 0 : costs.faceOps;
  const stub = arm.skipRecovery ? SCP_STUB_MISS_OPS : 0;
  const recovery = arm.skipRecovery ? RECOVERY_OPS : 0;
  const avoided = arm.skipRecovery ? costs.faceOps : 0;
  const retrieve = arm.barrier ? RETRIEVE_OPS * 2 : RETRIEVE_OPS;
  const store = arm.barrier ? STORE_OPS : 0;
  const verify = PROBE_VERIFY_OPS + BITEXACT_VERIFY_OPS + PRODUCED_FACE_COMPARE_OPS;
  if (
    row.vertexOps !== costs.vertexOps
    || row.faceOps !== faceOps
    || row.localOutcomeOps !== costs.outcomeOps
    || row.receivedFoldOps !== degree * 2
    || row.localEdgeMessages !== costs.edgeMessages
    || row.localCommunicationOps !== costs.communicationOps
    || row.interCellMessages !== degree * 2
    || row.exchangeSendOps !== degree * SEND_OPS
    || row.exchangeReceiveOps !== degree * RECEIVE_OPS
    || row.edgeNodeOps !== edgeNodeOpsForSender(row.cell)
    || row.edgeNodeMessages !== [3, 1, 2, 2][row.cell]
    || row.scpStubOps !== stub
    || row.recoveryOps !== recovery
    || row.computationsAvoided !== avoided
    || row.memoryRetrieveOps !== retrieve
    || row.memoryVerifyOps !== verify
    || row.memoryStoreOps !== store
    || row.computeOps !== fullCompute - (arm.skipRecovery ? costs.faceOps : 0)
  ) {
    throw new Error(`${arm.id} miss accounting drifted on ${row.taskId} cell ${row.cell}`);
  }
}

function runArm(
  tasks: readonly ClusterTask[],
  arm: ArmSpec,
  baseline: readonly (readonly Reference[])[] | null,
): { readonly rows: CellRow[]; readonly references: Reference[][]; readonly barrierLoopOps: number; readonly nodes: NodePass[] } {
  const memories = Array.from({ length: FOUR_CELL.cells }, () => new CausalVerifiedMemory());
  const costs = declaredCellCosts();
  const rows: CellRow[] = [];
  const references: Reference[][] = [];
  let barrierLoopOps = 0;
  const nodeTotals: Array<{ id: string; role: NodePass["role"]; messagesTo: number; messagesFrom: number; ops: number }> = EDGE_NODES.map((node) => ({
    id: node.id,
    role: node.role,
    messagesTo: 0,
    messagesFrom: 0,
    ops: 0,
  }));
  for (const task of tasks) {
    if (task.cells.length !== FOUR_CELL.cells) throw new Error("task cell count drifted");
    let taskBarrier = 0;
    let barrierAdmit = false;
    if (arm.barrier) {
      const trace = runContractingBarrier();
      const admission = admitModulation(trace);
      taskBarrier = trace.loopOps + admission.operations;
      if (
        taskBarrier !== BARRIER_DECLARED.expectedBarrierLoopOpsPerTask
        || trace.x !== 0
        || trace.iterations !== BARRIER_DECLARED.expectedContractions
        || trace.converged !== true
        || admission.admit !== true
      ) {
        throw new Error(`${arm.id} ${task.taskId} left the BarrierNode v1 orbit`);
      }
      barrierAdmit = admission.admit;
    }
    barrierLoopOps += taskBarrier;

    const probes = task.cells.map((cell) => {
      const memory = memories[cell.cell]!;
      const newestVisibleTaskIndex = memory.newestTaskIndex();
      if (newestVisibleTaskIndex >= task.taskIndex) throw new Error(`${arm.id} ${task.taskId} cell ${cell.cell} can see a future record`);
      const future = memory.retrieve(cell.futureProbe);
      if (future.record !== null || future.operations !== RETRIEVE_OPS) {
        throw new Error(`${arm.id} ${task.taskId} cell ${cell.cell} failed the future-probe miss`);
      }
      const probe = rejectUnverifiedProbe({ verifiedSuccess: false, probeRejected: false });
      const refused = memory.store({
        features: cell.features,
        state: [0, 0, 0, 0],
        outcome: -1,
        taskIndex: task.taskIndex,
        verifiedSuccess: false,
        probeRejected: false,
      });
      if (!probe.rejected || probe.operations !== PROBE_VERIFY_OPS || refused.stored || refused.reason !== "unverified" || refused.operations !== 0) {
        throw new Error(`${arm.id} ${task.taskId} cell ${cell.cell} accepted an unverified probe`);
      }
      return { newestVisibleTaskIndex, future, probe };
    });

    const lookups = task.cells.map((cell) => {
      if (!arm.barrier) return null;
      const looked = memories[cell.cell]!.retrieve(cell.features);
      if (looked.operations !== RETRIEVE_OPS) throw new Error("signature retrieve cost drifted");
      return looked;
    });
    const hitVerifyOps = task.cells.map(() => 0);
    let mode: "hit" | "miss" = "miss";
    if (arm.barrier && barrierAdmit) {
      const flags = task.cells.map((cell, index) => {
        const looked = lookups[index];
        if (!looked?.record) return false;
        const accepted = memories[cell.cell]!.verifyHit(looked.record, cell.features, task.taskIndex);
        hitVerifyOps[index] = accepted.operations;
        if (!accepted.match || accepted.operations !== HIT_VERIFY_OPS) {
          throw new Error(`${arm.id} ${task.taskId} cell ${cell.cell} accepted a record that failed the hit check`);
        }
        return true;
      });
      if (flags.some(Boolean) && !flags.every(Boolean)) throw new Error(`${arm.id} ${task.taskId} partial cluster hit`);
      if (flags.every(Boolean)) mode = "hit";
      else if (hitVerifyOps.some((ops) => ops !== 0)) throw new Error(`${arm.id} ${task.taskId} verified a hit during a miss`);
    }

    const produced: Array<{
      state: VertexState;
      faces: VertexState;
      outcome: number;
      vertexOps: number;
      faceOps: number;
      localOutcomeOps: number;
      receivedFoldOps: number;
      localEdgeMessages: number;
      localCommunicationOps: number;
      exchangeSendOps: number;
      exchangeReceiveOps: number;
      interCellMessages: number;
      edgeNodeOps: number;
      edgeNodeMessages: number;
      scpStubOps: number;
      scpStubApplied: boolean;
      recoveryOps: number;
      recoveryApplied: boolean;
      faceStateProduced: boolean;
      computationsAvoided: number;
    }> = [];

    if (mode === "hit") {
      for (let index = 0; index < task.cells.length; index += 1) {
        const cell = task.cells[index]!;
        const record = lookups[index]?.record;
        if (!record) throw new Error("hit without a record");
        const degree = degreeOf(FOUR_CELL, cell.cell);
        produced.push({
          state: record.state,
          faces: [0, 0, 0, 0],
          outcome: record.outcome,
          vertexOps: 0,
          faceOps: 0,
          localOutcomeOps: 0,
          receivedFoldOps: 0,
          localEdgeMessages: 0,
          localCommunicationOps: 0,
          exchangeSendOps: 0,
          exchangeReceiveOps: 0,
          interCellMessages: 0,
          edgeNodeOps: 0,
          edgeNodeMessages: 0,
          scpStubOps: 0,
          scpStubApplied: false,
          recoveryOps: 0,
          recoveryApplied: false,
          faceStateProduced: false,
          computationsAvoided: costs.computeOps + degree * 2,
        });
      }
    } else {
      const local = task.cells.map((cell) => localEval(cell.features, arm.skipRecovery));
      const exchanged = exchangeThroughEdgeNodes(local.map((item) => item.state), FOUR_CELL.bonds);
      for (const node of exchanged.nodes) {
        const bucket = nodeTotals.find((item) => item.id === node.id);
        if (!bucket) throw new Error("node total bucket missing");
        bucket.messagesTo += node.messagesTo;
        bucket.messagesFrom += node.messagesFrom;
        bucket.ops += node.ops;
      }
      for (let index = 0; index < task.cells.length; index += 1) {
        const cell = task.cells[index]!;
        const evaluated = local[index]!;
        const degree = degreeOf(FOUR_CELL, cell.cell);
        const folded = foldReceived(evaluated.outcome, exchanged.received[index]!);
        if (exchanged.sendOps[index] !== degree * SEND_OPS || exchanged.receiveOps[index] !== degree * RECEIVE_OPS) {
          throw new Error("exchange cost drifted from the bond degree");
        }
        if (folded.ops !== degree * 2) throw new Error("received fold cost drifted");
        if (arm.skipRecovery) {
          if (evaluated.faceOps !== 0 || evaluated.scpStubOps !== SCP_STUB_MISS_OPS || evaluated.recoveryOps !== RECOVERY_OPS) {
            throw new Error("skip-and-recovery cost drifted");
          }
        } else if (evaluated.faceOps !== costs.faceOps || evaluated.scpStubOps !== 0 || evaluated.recoveryOps !== 0) {
          throw new Error("full face update cost drifted");
        }
        produced.push({
          state: evaluated.state,
          faces: evaluated.faces,
          outcome: folded.outcome,
          vertexOps: evaluated.vertexOps,
          faceOps: evaluated.faceOps,
          localOutcomeOps: evaluated.outcomeOps,
          receivedFoldOps: folded.ops,
          localEdgeMessages: evaluated.edgeMessages,
          localCommunicationOps: evaluated.communicationOps,
          exchangeSendOps: exchanged.sendOps[index]!,
          exchangeReceiveOps: exchanged.receiveOps[index]!,
          interCellMessages: exchanged.directedMessages[index]!,
          edgeNodeOps: exchanged.edgeNodeOpsByCell[index]!,
          edgeNodeMessages: exchanged.edgeNodeMessagesByCell[index]!,
          scpStubOps: arm.skipRecovery ? evaluated.scpStubOps : 0,
          scpStubApplied: arm.skipRecovery,
          recoveryOps: arm.skipRecovery ? evaluated.recoveryOps : 0,
          recoveryApplied: arm.skipRecovery,
          faceStateProduced: true,
          computationsAvoided: arm.skipRecovery ? skippedFaceOps() : 0,
        });
      }
    }

    if (references.length !== task.taskIndex) throw new Error("task index drifted");
    const cellRefs: Reference[] = [];
    for (let index = 0; index < task.cells.length; index += 1) {
      const cell = task.cells[index]!;
      const item = produced[index]!;
      const probe = probes[index]!;
      const prior = baseline === null ? null : baseline[task.taskIndex]?.[index];
      if (baseline !== null && !prior) throw new Error("missing Baseline reference");
      let faces = item.faces;
      if (mode === "hit") {
        if (!prior) throw new Error("hit has no Baseline faces");
        faces = prior.faces;
      }
      const state: VertexState = [item.state[0], item.state[1], item.state[2], item.state[3]];
      const faceState: VertexState = [faces[0]!, faces[1]!, faces[2]!, faces[3]!];
      const exactReference = prior ?? { state, faces: faceState, outcome: item.outcome };
      const exact = countBitExact({ state, outcome: item.outcome }, exactReference);
      let memoryVerifyOps = probe.probe.operations + exact.operations + hitVerifyOps[index]!;
      let faceMismatch = false;
      if (item.faceStateProduced) {
        for (let face = 0; face < PRODUCED_FACE_COMPARE_OPS; face += 1) {
          memoryVerifyOps += 1;
          if (faceState[face] !== exactReference.faces[face]) faceMismatch = true;
        }
      }
      const bitExact = exact.match && !faceMismatch;
      let memoryStoreOps = 0;
      let stored = false;
      if (arm.barrier && barrierAdmit && mode === "miss" && bitExact) {
        const wrote = memories[cell.cell]!.store({
          features: cell.features,
          state,
          outcome: item.outcome,
          taskIndex: task.taskIndex,
          verifiedSuccess: true,
          probeRejected: true,
        });
        memoryStoreOps += wrote.operations;
        stored = wrote.stored;
        if (!wrote.stored || wrote.reason !== "stored" || wrote.operations !== STORE_OPS) {
          throw new Error(`${arm.id} ${task.taskId} cell ${cell.cell} did not store a verified miss`);
        }
      }
      const memoryRetrieveOps = probe.future.operations + (lookups[index]?.operations ?? 0);
      const outcomeOps = item.localOutcomeOps + item.receivedFoldOps;
      const computeOps = item.vertexOps + item.faceOps + outcomeOps;
      const communicationOps = item.localCommunicationOps + item.exchangeSendOps + item.exchangeReceiveOps;
      const edgeMessages = item.localEdgeMessages + item.interCellMessages;
      const row: CellRow = {
        taskId: task.taskId,
        taskIndex: task.taskIndex,
        cell: cell.cell,
        pass: task.pass,
        seed: task.seed,
        unique: task.unique,
        signature: cell.signature,
        reused: mode === "hit",
        newlyComputed: mode === "miss",
        stored,
        probeRejected: true,
        futureProbeMiss: true,
        newestVisibleTaskIndex: probe.newestVisibleTaskIndex,
        bitExact,
        faceMismatch,
        outcome: item.outcome,
        state,
        faces: faceState,
        faceStateProduced: item.faceStateProduced,
        vertexOps: item.vertexOps,
        faceOps: item.faceOps,
        localOutcomeOps: item.localOutcomeOps,
        receivedFoldOps: item.receivedFoldOps,
        outcomeOps,
        computeOps,
        localEdgeMessages: item.localEdgeMessages,
        interCellMessages: item.interCellMessages,
        edgeMessages,
        localCommunicationOps: item.localCommunicationOps,
        exchangeSendOps: item.exchangeSendOps,
        exchangeReceiveOps: item.exchangeReceiveOps,
        communicationOps,
        edgeNodeOps: item.edgeNodeOps,
        edgeNodeMessages: item.edgeNodeMessages,
        memoryStoreOps,
        memoryRetrieveOps,
        memoryVerifyOps,
        scpStubOps: item.scpStubOps,
        scpStubApplied: item.scpStubApplied,
        recoveryOps: item.recoveryOps,
        recoveryApplied: item.recoveryApplied,
        computationsAvoided: item.computationsAvoided,
        totalOps: 0,
      };
      const totalOps = cellTotal(row);
      const finished = { ...row, totalOps };
      assertClosedForm(finished, arm);
      rows.push(finished);
      cellRefs.push({ state, faces: faceState, outcome: item.outcome });
    }
    references.push(cellRefs);
  }
  const expectedBarrier = arm.barrier ? tasks.length * BARRIER_DECLARED.expectedBarrierLoopOpsPerTask : 0;
  if (barrierLoopOps !== expectedBarrier) throw new Error(`${arm.id} barrier total drifted`);
  const missTasks = rows.filter((row) => row.cell === 0 && row.newlyComputed).length;
  for (const node of nodeTotals) {
    if (node.messagesTo !== missTasks * 2 || node.messagesFrom !== node.messagesTo) {
      throw new Error(`${arm.id} ${node.id} message count drifted from the miss schedule`);
    }
  }
  return { rows, references, barrierLoopOps, nodes: nodeTotals };
}

function assertRepeatIdentity(tasks: readonly ClusterTask[], references: readonly (readonly Reference[])[]): void {
  const first = new Map<string, readonly Reference[]>();
  for (const task of tasks) {
    const current = references[task.taskIndex];
    if (!current) throw new Error("missing reference");
    const prior = first.get(task.clusterSignature);
    if (!prior) {
      first.set(task.clusterSignature, current);
      continue;
    }
    for (let cell = 0; cell < current.length; cell += 1) {
      const left = prior[cell]!;
      const right = current[cell]!;
      if (left.outcome !== right.outcome || left.faces.some((value, index) => value !== right.faces[index]) || left.state.some((value, index) => value !== right.state[index])) {
        throw new Error(`${task.taskId} repeat is not the same cluster result`);
      }
    }
  }
}

function sumRows(rows: readonly CellRow[], key: keyof CellRow): number {
  return rows.reduce((total, row) => total + Number(row[key]), 0);
}

export type OpsBlock = {
  readonly totalOps: number;
  readonly opsPerVerifiedOutcome: number;
  readonly verifiedOutcomes: number;
  readonly verifiedRatio: string;
  readonly computeOps: number;
  readonly vertexOps: number;
  readonly faceOps: number;
  readonly outcomeOps: number;
  readonly edgeMessages: number;
  readonly localEdgeMessages: number;
  readonly interCellMessages: number;
  readonly directedInterCellTransmissions: number;
  readonly communicationOps: number;
  readonly localCommunicationOps: number;
  readonly exchangeSendOps: number;
  readonly exchangeReceiveOps: number;
  readonly communicationShareOfTotalOps: number;
  readonly edgeNodeOps: number;
  readonly edgeNodeMessages: number;
  readonly edgeNodeShareOfTotalOps: number;
  readonly memoryStoreOps: number;
  readonly memoryRetrieveOps: number;
  readonly memoryVerifyOps: number;
  readonly barrierLoopOps: number;
  readonly scpStubOps: number;
  readonly recoveryOps: number;
  readonly computationsAvoided: number;
  readonly bitExactMatches: number;
  readonly faceMismatches: number;
  readonly probesRejected: number;
  readonly totalCells: number;
  readonly reused: number;
  readonly newlyComputed: number;
};

function opsBlock(rows: readonly CellRow[], barrierLoopOps: number, verifiedOutcomes: number, opportunities: number): OpsBlock {
  const cellsTotal = sumRows(rows, "totalOps");
  const totalOps = cellsTotal + barrierLoopOps;
  if (opportunities <= 0 || totalOps <= 0) throw new Error("ops block requires positive totals");
  if (verifiedOutcomes <= 0) throw new Error("ops block has no verified outcome");
  const communicationOps = sumRows(rows, "communicationOps");
  const edgeNodeOps = sumRows(rows, "edgeNodeOps");
  const interCellMessages = sumRows(rows, "interCellMessages");
  if (interCellMessages % 2 !== 0) throw new Error("inter-cell endpoint count is not two ends of each transmission");
  return {
    totalOps,
    opsPerVerifiedOutcome: round12(totalOps / verifiedOutcomes),
    verifiedOutcomes,
    verifiedRatio: `${verifiedOutcomes}/${opportunities}`,
    computeOps: sumRows(rows, "computeOps"),
    vertexOps: sumRows(rows, "vertexOps"),
    faceOps: sumRows(rows, "faceOps"),
    outcomeOps: sumRows(rows, "outcomeOps"),
    edgeMessages: sumRows(rows, "edgeMessages"),
    localEdgeMessages: sumRows(rows, "localEdgeMessages"),
    interCellMessages,
    directedInterCellTransmissions: interCellMessages / 2,
    communicationOps,
    localCommunicationOps: sumRows(rows, "localCommunicationOps"),
    exchangeSendOps: sumRows(rows, "exchangeSendOps"),
    exchangeReceiveOps: sumRows(rows, "exchangeReceiveOps"),
    communicationShareOfTotalOps: round6(communicationOps / totalOps),
    edgeNodeOps,
    edgeNodeMessages: sumRows(rows, "edgeNodeMessages"),
    edgeNodeShareOfTotalOps: round6(edgeNodeOps / totalOps),
    memoryStoreOps: sumRows(rows, "memoryStoreOps"),
    memoryRetrieveOps: sumRows(rows, "memoryRetrieveOps"),
    memoryVerifyOps: sumRows(rows, "memoryVerifyOps"),
    barrierLoopOps,
    scpStubOps: sumRows(rows, "scpStubOps"),
    recoveryOps: sumRows(rows, "recoveryOps"),
    computationsAvoided: sumRows(rows, "computationsAvoided"),
    bitExactMatches: rows.filter((row) => row.bitExact).length,
    faceMismatches: rows.filter((row) => row.faceMismatch).length,
    probesRejected: rows.filter((row) => row.probeRejected).length,
    totalCells: rows.length,
    reused: rows.filter((row) => row.reused).length,
    newlyComputed: rows.filter((row) => row.newlyComputed).length,
  };
}

function verifiedTasks(rows: readonly CellRow[], tasks: number): number {
  let verified = 0;
  for (let taskIndex = 0; taskIndex < tasks; taskIndex += 1) {
    const group = rows.filter((row) => row.taskIndex === taskIndex);
    if (group.length !== FOUR_CELL.cells) throw new Error("cell rows missing for a cluster task");
    if (group.every((row) => row.bitExact && row.probeRejected)) verified += 1;
  }
  return verified;
}

export type ArmReport = {
  readonly id: ArmSpec["id"];
  readonly arm: ArmSpec["arm"];
  readonly label: string;
  readonly detail: string;
  readonly barrier: boolean;
  readonly skipRecovery: boolean;
  readonly scpStubLabel: string | null;
  readonly aggregate: OpsBlock;
  readonly perCell: readonly (OpsBlock & { readonly cell: number })[];
  readonly edgeNodes: readonly NodePass[];
};

function armReport(rows: readonly CellRow[], arm: ArmSpec, tasks: number, barrierLoopOps: number, nodes: readonly NodePass[]): ArmReport {
  const parts = sumRows(rows, "computeOps")
    + sumRows(rows, "communicationOps")
    + sumRows(rows, "edgeNodeOps")
    + sumRows(rows, "memoryStoreOps")
    + sumRows(rows, "memoryRetrieveOps")
    + sumRows(rows, "memoryVerifyOps")
    + sumRows(rows, "scpStubOps")
    + sumRows(rows, "recoveryOps")
    + barrierLoopOps;
  if (parts !== sumRows(rows, "totalOps") + barrierLoopOps) throw new Error(`${arm.id} left a channel out of totalOps`);
  const nodeOps = nodes.reduce((total, node) => total + node.ops, 0);
  const nodeTo = nodes.reduce((total, node) => total + node.messagesTo, 0);
  const nodeFrom = nodes.reduce((total, node) => total + node.messagesFrom, 0);
  if (nodeOps !== sumRows(rows, "edgeNodeOps") || nodeTo !== sumRows(rows, "edgeNodeMessages") || nodeFrom !== nodeTo) {
    throw new Error(`${arm.id} edge-node traffic does not match the cell rows`);
  }
  const verified = verifiedTasks(rows, tasks);
  const perCell = Array.from({ length: FOUR_CELL.cells }, (_, cell) => {
    const subset = rows.filter((row) => row.cell === cell);
    const cellVerified = subset.filter((row) => row.bitExact && row.probeRejected).length;
    return { cell, ...opsBlock(subset, 0, cellVerified, subset.length) };
  });
  const aggregate = opsBlock(rows, barrierLoopOps, verified, tasks);
  const cellSum = perCell.reduce((total, cell) => total + cell.totalOps, 0);
  if (cellSum + barrierLoopOps !== aggregate.totalOps) throw new Error(`${arm.id} per-cell totals do not add up to the aggregate`);
  if (aggregate.directedInterCellTransmissions !== aggregate.edgeNodeMessages + (aggregate.newlyComputed / FOUR_CELL.cells) * 4) {
    throw new Error(`${arm.id} hosted and unhosted transmissions do not partition the bond traffic`);
  }
  return {
    id: arm.id,
    arm: arm.arm,
    label: arm.label,
    detail: arm.detail,
    barrier: arm.barrier,
    skipRecovery: arm.skipRecovery,
    scpStubLabel: arm.skipRecovery ? SCP_STUB_LABEL : null,
    aggregate,
    perCell,
    edgeNodes: nodes,
  };
}

function judge(baseline: ArmReport, armB: ArmReport, armG: ArmReport, tasks: number): {
  readonly verdict: Verdict;
  readonly leverageGvsB: number | null;
  readonly leverageGvsBaseline: number | null;
  readonly gBeatsB: boolean;
  readonly integerTest: string | null;
} {
  const verifiedB = armB.aggregate.verifiedOutcomes;
  const verifiedG = armG.aggregate.verifiedOutcomes;
  const verifiedBase = baseline.aggregate.verifiedOutcomes;
  const totalB = armB.aggregate.totalOps;
  const totalG = armG.aggregate.totalOps;
  const totalBase = baseline.aggregate.totalOps;
  const finite = [verifiedB, verifiedG, verifiedBase, totalB, totalG, totalBase].every((value) => Number.isFinite(value) && value > 0);
  if (!finite || tasks <= 0) {
    return { verdict: "INSUFFICIENT_EVIDENCE", leverageGvsB: null, leverageGvsBaseline: null, gBeatsB: false, integerTest: null };
  }
  const leverageGvsB = round12((totalB / verifiedB) / (totalG / verifiedG));
  const leverageGvsBaseline = round12((totalBase / verifiedBase) / (totalG / verifiedG));
  const gBeatsB = exactLeverageBeats(verifiedG, totalG, verifiedB, totalB);
  const integerTest = `${verifiedG * totalB} > ${verifiedB * totalG}`;
  const correct = [baseline, armB, armG].every((report) => (
    report.aggregate.verifiedOutcomes === tasks
    && report.aggregate.bitExactMatches === report.aggregate.totalCells
    && report.aggregate.probesRejected === report.aggregate.totalCells
    && report.aggregate.faceMismatches === 0
  ));
  if (!correct) return { verdict: "NOT MET", leverageGvsB, leverageGvsBaseline, gBeatsB, integerTest };
  return { verdict: gBeatsB ? "MET" : "NOT MET", leverageGvsB, leverageGvsBaseline, gBeatsB, integerTest };
}

export function preregistrationBody(tasks: readonly ClusterTask[]) {
  assertEdgeNodes();
  const costs = declaredCellCosts();
  const topology = topologyRecord(FOUR_CELL);
  return {
    format: "virtual-silicon-v0.5-preregistration",
    milestone: "V0.5",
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
    reserved_seed_rule: "A fresh seed is rejected when it is 9 or 13, when it appears as a seed field in an earlier capability fixture, or when its decimal digits occur anywhere under fixtures, scripts, src, or hw outside this pre-registration, its result fixture, its schedule module, and the workbench copy that quotes the recorded run. Those earlier integers are not copied into this document.",
    decisions: [...DECISIONS],
    placement_rule: PLACEMENT_RULE,
    message_rule: MESSAGE_RULE,
    intersection_map_rule: INTERSECTION_MAP_RULE,
    fixed_point_map_rule: FIXED_POINT_MAP_RULE,
    cost_split_rule: COST_SPLIT_RULE,
    implementation_order_rule: IMPLEMENTATION_ORDER_RULE,
    barrier_node_grounding: {
      coupling_rule: BARRIER_COUPLING_RULE,
      relation_rule: RELATION_RULE,
      y_rule: Y_RULE,
      barrier_rule: BARRIER_RULE,
      y: 1,
    },
    edge_nodes: edgeNodeRecord(),
    edge_node_count: EDGE_NODE_COUNT,
    new_links: NEW_LINKS,
    hosted_bonds: EDGE_NODES.map((node) => `${node.bond.a}-${node.bond.b}`),
    unhosted_bonds: ["1-2", "1-3"],
    integer_midpoint: INTEGER_MIDPOINT.note,
    same_recovery_rule_as_v0_2_and_v0_3: true,
    same_bond_graph_as_v0_4: true,
    recovery_rule: RECOVERY_RULE,
    hit_rule: HIT_RULE,
    coupling_rule: COUPLING_RULE,
    communication_rule: COMMUNICATION_RULE,
    memory_rule: MEMORY_RULE,
    payload_format: PAYLOAD_FORMAT,
    exchange_order: EXCHANGE_ORDER,
    v04_context_rule: V04_CONTEXT_RULE,
    energy_estimates: ENERGY_ESTIMATES,
    scope: {
      horizontal_expansion: false,
      mechanism: "V0.2/V0.3 face-sum skip-and-recovery inside each cell of the V0.4 4-cell cluster, plus exactly four constrained nodes on existing bonds",
      new_architectural_tiers: false,
      new_cell_types: false,
      new_memory_systems: false,
      new_links: false,
      shared_bus: false,
      all_to_all: false,
      edge_node_bound: EDGE_NODE_COUNT,
    },
    cell: {
      modulus: 65536,
      vertex_steps: 8,
      face_steps: 4,
      costs,
      same_cell_as_v0: true,
      euler: "V - E + F = 2",
    },
    topology,
    feature_biases: [...CELL_FEATURE_BIASES],
    passes: STREAM_PASSES,
    uniques_per_seed: 4,
    skipped_face_updates: SKIPPED_FACE_UPDATES.map((row) => ({
      face: row.face,
      vertices: [...row.vertices],
      opposite: row.opposite,
      name: row.name,
    })),
    cost_rules: {
      total_ops: TOTAL_OPS_RULE,
      avoided: AVOIDED_RULE,
      leverage_g_vs_b: LEVERAGE_G_VS_B,
      leverage_g_vs_baseline: LEVERAGE_G_VS_BASELINE,
      success_condition: SUCCESS_CONDITION,
      verdict_rule: VERDICT_RULE,
      barrier_loop_ops_per_enabled_task: BARRIER_DECLARED.expectedBarrierLoopOpsPerTask,
      probe_verify_ops: PROBE_VERIFY_OPS,
      retrieve_ops: RETRIEVE_OPS,
      hit_verify_ops: HIT_VERIFY_OPS,
      store_ops: STORE_OPS,
      bitexact_verify_ops: BITEXACT_VERIFY_OPS,
      produced_face_compare_ops: PRODUCED_FACE_COMPARE_OPS,
      scp_stub_ops_per_memory_miss: SCP_STUB_MISS_OPS,
      recovery_ops_per_memory_miss: RECOVERY_OPS,
      skipped_face_ops_per_memory_miss: skippedFaceOps(),
      send_ops_per_directed_message: SEND_OPS,
      receive_ops_per_directed_message: RECEIVE_OPS,
      intersection_ops_per_directed_message: INTERSECTION_OPS,
      fixed_point_ops_per_directed_message: FIXED_POINT_OPS,
      send_ledger: [...SEND_LEDGER],
      receive_ledger: [...RECEIVE_LEDGER],
      intersection_ledger: [...INTERSECTION_LEDGER],
      fixed_point_ledger: [...FIXED_POINT_LEDGER],
      stub_op_ledger: [...STUB_OP_LEDGER],
      recovery_op_ledger: [...RECOVERY_OP_LEDGER],
      payload_width: PAYLOAD_WIDTH,
    },
    scp_stub: {
      label: SCP_STUB_LABEL,
      kind: SCP_STUB_KIND,
      is_rtl_hardware: false,
      wired_to_production: false,
      compression_bytes_claimed: false,
      header: FACE_SUM_HEADER,
      encoded_integers: SCP_STUB_ENCODED_INTEGERS,
      raw_face_integers: SCP_STUB_RAW_FACE_INTEGERS,
      applied_on: "per-cell memory misses only",
      memory_hit_stub_ops: 0,
      memory_hit_recovery_ops: 0,
    },
    arms: ARM_LIST.map((arm) => ({
      id: arm.id,
      arm: arm.arm,
      label: arm.label,
      barrier: arm.barrier,
      skipRecovery: arm.skipRecovery,
      detail: arm.detail,
    })),
    seeds: [...FRESH_SEEDS],
    scheduled_tasks: tasks.length,
    scheduled_cold_tasks: FRESH_SEEDS.length * 4,
    tasks: tasks.map((task) => ({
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
    })),
  };
}

export function sealVirtualSiliconV05Preregistration(tasks = buildVirtualSiliconV05Tasks()): {
  readonly text: string;
  readonly hash: string;
  readonly fileSha256: string;
  readonly tasks: readonly ClusterTask[];
} {
  const source = preregistrationBody(tasks);
  const prereg = seal(source, "preregistrationHash");
  if (sha256Text(stableJson(source)) !== prereg.hash) throw new Error("preregistration hash drifted before the run");
  if (prereg.text.includes("\"totalOps\"") || prereg.text.includes("\"leverageGvsB\"") || prereg.text.includes("\"verdict\"")) {
    throw new Error("preregistration contains a measured result field");
  }
  return { text: prereg.text, hash: prereg.hash, fileSha256: sha256Text(prereg.text), tasks };
}

const V04_RECORDED_ARM_B = 27136;
const V04_RECORDED_ARM_G = 24640;
const V04_RECORDED_LEVERAGE = 1.101298701299;

function round4(value: number): number {
  return Math.round(value * 1e4) / 1e4;
}

function readV04FourCellContext(): { readonly armB: number; readonly armG: number; readonly leverage: number; readonly leverageRounded4dp: number } {
  const path = join(import.meta.dirname, "../../../../../fixtures/capability/virtual-silicon-v0.4.json");
  const parsed = JSON.parse(readFileSync(path, "utf8")) as {
    clusters: Array<{ id: string; leverageGvsB: number; arms: Array<{ id: string; aggregate: { totalOps: number } }> }>;
  };
  const cluster = parsed.clusters.find((item) => item.id === "four-cell");
  const armB = cluster?.arms.find((arm) => arm.id === "B")?.aggregate.totalOps;
  const armG = cluster?.arms.find((arm) => arm.id === "G")?.aggregate.totalOps;
  if (!cluster || armB !== V04_RECORDED_ARM_B || armG !== V04_RECORDED_ARM_G || cluster.leverageGvsB !== V04_RECORDED_LEVERAGE) {
    throw new Error("V0.4 four-cell context does not match the committed fixture");
  }
  const leverageRounded4dp = round4(cluster.leverageGvsB);
  if (leverageRounded4dp !== 1.1013) throw new Error("V0.4 leverage no longer rounds to the cited 4 decimal places");
  return { armB, armG, leverage: cluster.leverageGvsB, leverageRounded4dp };
}

export function buildVirtualSiliconV05Fixture(): {
  text: string;
  hash: string;
  fileSha256: string;
  preregText: string;
  preregHash: string;
  preregFileSha256: string;
} {
  const prereg = sealVirtualSiliconV05Preregistration();
  const demonstration = demonstrateBarrierNode();
  if (Object.values(demonstration).some((value) => value !== true)) throw new Error("BarrierNode v1 contract demonstration failed");
  const tasks = prereg.tasks;
  const baselineRun = runArm(tasks, ARM_LIST[0], null);
  assertRepeatIdentity(tasks, baselineRun.references);
  const armBRun = runArm(tasks, ARM_LIST[1], baselineRun.references);
  const armGRun = runArm(tasks, ARM_LIST[2], baselineRun.references);
  const baseline = armReport(baselineRun.rows, ARM_LIST[0], tasks.length, baselineRun.barrierLoopOps, baselineRun.nodes);
  const armB = armReport(armBRun.rows, ARM_LIST[1], tasks.length, armBRun.barrierLoopOps, armBRun.nodes);
  const armG = armReport(armGRun.rows, ARM_LIST[2], tasks.length, armGRun.barrierLoopOps, armGRun.nodes);
  const cold = new Set(tasks.map((task) => task.clusterSignature)).size;
  const coldCells = cold * FOUR_CELL.cells;
  const hitCells = (tasks.length - cold) * FOUR_CELL.cells;
  if (armG.aggregate.newlyComputed !== coldCells || armB.aggregate.newlyComputed !== coldCells) {
    throw new Error("miss count drifted from the cold schedule");
  }
  if (armG.aggregate.reused !== hitCells || armB.aggregate.reused !== hitCells) {
    throw new Error("hit count drifted from the repeat schedule");
  }
  if (baseline.aggregate.newlyComputed !== tasks.length * FOUR_CELL.cells || baseline.aggregate.reused !== 0) {
    throw new Error("Baseline reused a cell");
  }
  if (armG.aggregate.scpStubOps !== cold * FOUR_CELL.cells * SCP_STUB_MISS_OPS) throw new Error("stub cost was not charged on every miss");
  if (armG.aggregate.recoveryOps !== cold * FOUR_CELL.cells * RECOVERY_OPS) throw new Error("recovery cost was not charged on every miss");
  if (armB.aggregate.scpStubOps !== 0 || armB.aggregate.recoveryOps !== 0 || baseline.aggregate.scpStubOps !== 0) {
    throw new Error("stub or recovery was charged on an arm that does not skip");
  }
  if (baseline.aggregate.edgeNodeOps !== tasks.length * 54 || armB.aggregate.edgeNodeOps !== cold * 54 || armG.aggregate.edgeNodeOps !== cold * 54) {
    throw new Error("edge-node cost was not charged on every miss and only on misses");
  }
  const decision = judge(baseline, armB, armG, tasks.length);
  const prior = readV04FourCellContext();
  const avoidedDelta = armG.aggregate.computationsAvoided - armB.aggregate.computationsAvoided;
  const note = [
    `Verdict ${decision.verdict}.`,
    `leverageGvsB ${decision.leverageGvsB}. leverageGvsBaseline ${decision.leverageGvsBaseline}.`,
    `Integer test ${decision.integerTest}.`,
    `computations avoided G minus B is ${avoidedDelta}.`,
    "Edge-node message counts are the directed bond residues that pass through each node. They are already inside the inter-cell total. They are not new links.",
    `V0.4 4-cell context, different seed set: Arm B ${prior.armB}, Arm G ${prior.armG}, leverage ${prior.leverage} (${prior.leverageRounded4dp} at 4 decimal places).`,
    decision.leverageGvsB === null ? "No V0.5 delta because the leverage is not finite." : `V0.5 minus that context: Arm B ${armB.aggregate.totalOps - prior.armB}, Arm G ${armG.aggregate.totalOps - prior.armG}, leverage ${round12(decision.leverageGvsB - prior.leverage)}.`,
    "The 4D-SCP STUB is a bit-exact face-sum skip-and-recovery placeholder, not the RTL 4D-SCP hardware.",
    "Power needs real board. This is a software simulation, not a physical chip claim.",
  ].join(" ");
  const body = {
    format: "virtual-silicon-v0.5",
    milestone: "V0.5",
    status: V05_STATUS,
    topology_id: V05_TOPOLOGY_ID,
    software_simulation_only: true,
    physical_fpga: false,
    physical_asic: false,
    physical_chip_claim: false,
    power: "needs real board",
    acquisition_gate: { status: "LOCKED", met: 0, of: 5, line: "LOCKED, 0 of 5" },
    phi: false,
    clinical_claims: false,
    level4_writes: false,
    scp_wired_to_production: false,
    scp_is_rtl_hardware: false,
    rtl_generated: false,
    performance_theorem: false,
    framing: "This is a proposed architecture, not an established performance theorem.",
    scope: {
      horizontal_expansion: false,
      new_architectural_tiers: false,
      new_cell_types: false,
      new_memory_systems: false,
      new_links: false,
      shared_bus: false,
      all_to_all: false,
      edge_node_bound: EDGE_NODE_COUNT,
      cell: "V0 tetrahedral cell",
      cluster: "V0.4 4-cell bond graph",
      memory: "one V0 CausalVerifiedMemory per cell",
      interaction: "declared edge bonds only, four constrained nodes on existing bonds",
    },
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: prereg.fileSha256,
    preregistration_path: V05_PREREG_PATH,
    fresh_seeds: [...FRESH_SEEDS],
    decisions: [...DECISIONS],
    placement_rule: PLACEMENT_RULE,
    edge_nodes: edgeNodeRecord(),
    hosted_bonds: EDGE_NODES.map((node) => `${node.bond.a}-${node.bond.b}`),
    unhosted_bonds: ["1-2", "1-3"],
    new_links: NEW_LINKS,
    topology: topologyRecord(FOUR_CELL),
    leverage_formula: LEVERAGE_G_VS_B,
    leverage_vs_baseline_formula: LEVERAGE_G_VS_BASELINE,
    success_condition: SUCCESS_CONDITION,
    verdict_rule: VERDICT_RULE,
    total_ops_rule: TOTAL_OPS_RULE,
    avoided_rule: AVOIDED_RULE,
    communication_rule: COMMUNICATION_RULE,
    recovery_rule: RECOVERY_RULE,
    hit_rule: HIT_RULE,
    tasks: tasks.length,
    cold_tasks: cold,
    misses: armG.aggregate.newlyComputed / FOUR_CELL.cells,
    hits: armG.aggregate.reused / FOUR_CELL.cells,
    verdict: decision.verdict,
    leverageGvsB: decision.leverageGvsB,
    leverageGvsBaseline: decision.leverageGvsBaseline,
    g_beats_b: decision.gBeatsB,
    integer_test: decision.integerTest,
    computationsAvoided_B: armB.aggregate.computationsAvoided,
    computationsAvoided_G: armG.aggregate.computationsAvoided,
    computationsAvoided_delta_G_minus_B: avoidedDelta,
    v04_four_cell_context: {
      label: "V0.4 4-cell aggregate on a different seed set. Not a paired comparison.",
      seeds_differ: true,
      paired_comparison: false,
      source_fixture: "fixtures/capability/virtual-silicon-v0.4.json",
      arm_b_totalOps: prior.armB,
      arm_g_totalOps: prior.armG,
      leverageGvsB: prior.leverage,
      leverageGvsB_rounded_4dp: prior.leverageRounded4dp,
      delta_arm_b_totalOps: armB.aggregate.totalOps - prior.armB,
      delta_arm_g_totalOps: armG.aggregate.totalOps - prior.armG,
      delta_leverageGvsB: decision.leverageGvsB === null ? null : round12(decision.leverageGvsB - prior.leverage),
    },
    arms: [baseline, armB, armG],
    rows: { baseline: baselineRun.rows, B: armBRun.rows, G: armGRun.rows },
    interpretation: note,
    scp_stub: {
      label: SCP_STUB_LABEL,
      kind: SCP_STUB_KIND,
      is_rtl_hardware: false,
      wired_to_production: false,
      ops_per_cell_memory_miss: SCP_STUB_MISS_OPS,
      recovery_ops_per_cell_memory_miss: RECOVERY_OPS,
      skipped_face_ops_per_cell_memory_miss: skippedFaceOps(),
    },
    system_model: readOnlySystemIdentity(),
    barrier_contract_demonstration: demonstration,
    replay: {
      command: V05_REPLAY_COMMAND,
      check: V05_CHECK_COMMAND,
      fixture: V05_FIXTURE_PATH,
      preregistration: V05_PREREG_PATH,
    },
    software_host_timing: { stored: false },
    energy_estimates: ENERGY_ESTIMATES,
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed before Baseline, Arm B, and Arm G ran.",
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

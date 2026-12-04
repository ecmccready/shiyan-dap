/**
 * Virtual Silicon V0.6. Adaptive placement on the V0.4/V0.5 4-cell cluster.
 * The preregistration hash is sealed before any arm, calibration placement, or evaluation run.
 * Software operation counts only. No physical board and no plant writes.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BARRIER_DECLARED,
  admitModulation,
  demonstrateBarrierNode,
  runContractingBarrier,
} from "../barrier-node";
import { seal, sha256Text, stableJson } from "../hash";
import { PRODUCED_FACE_COMPARE_OPS, exactLeverageBeats, round12, round6, type Verdict } from "./benchmark-v02";
import { declaredCellCosts, step, type VertexState } from "./cell";
import { FOUR_CELL, degreeOf, foldReceived } from "./cluster-v04";
import {
  ALL_SITES_MASK,
  FIXED_POINT_CONSEQUENCE,
  FIXED_POINT_FALSE_LEDGER,
  FIXED_POINT_FALSE_OPS,
  FIXED_POINT_RULE,
  FIXED_POINT_RULE_ID,
  FIXED_POINT_TRUE_LEDGER,
  FIXED_POINT_TRUE_OPS,
  NO_SITES_MASK,
  PLACEMENT_SITES,
  PLACEMENT_SPACE_RULE,
  bondsForMask,
  exchangeSelected,
  proveFixedPointDomain,
  type NodePass,
} from "./edge-nodes-v06";
import { INTERSECTION_LEDGER, INTERSECTION_OPS } from "./edge-nodes-v05";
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
  SCP_STUB_KIND,
  SCP_STUB_LABEL,
  SCP_STUB_MISS_OPS,
  STUB_OP_LEDGER,
  evaluateMemoryMiss,
  skippedFaceOps,
} from "./skip-recovery";
import {
  FRESH_SEEDS,
  WORKLOADS,
  buildVirtualSiliconV06Tasks,
  type V06Task,
  type WorkloadId,
} from "./suite-v06";

export const V06_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v0.6.json";
export const V06_PREREG_PATH = "fixtures/capability/virtual-silicon-v0.6-prereg.json";
export const V06_REPLAY_COMMAND = "npm run virtual-silicon:v0.6-benchmark";
export const V06_CHECK_COMMAND = "npm run check:virtual-silicon-v0.6";
export const V06_STATUS = "RECORDED — SOFTWARE ADAPTIVE-EDGE TEST";

export const CORRECTNESS_RULE =
  "Each arm is bit-exact against its own full-recompute reference: the same workload, the same placement mask, the same features, and the full face update. Memory hits must reproduce the stored vertex state and outcome. Skip-and-recovery must reproduce the reference faces. Edge nodes change residue payloads, so arms with different masks are not required to share outcomes. The shared check is separate: vertex state and faces are identical on every arm of the same task, because a node map does not enter the local vertex update or the face recovery, and every arm that uses the same mask produces the same outcome. A cluster outcome is verified when all four cells are bit-exact and every unverified probe was rejected.";

export const POLICY_RULE =
  "Calibration is uniques 0 and 1. Evaluation is uniques 2 and 3. The splits share no signature. For each workload, on the calibration tasks only, run all 16 placement masks with BarrierNode on and skip-and-recovery on, each against the same-mask full recompute. A mask is eligible when that calibration run is fully verified, fully bit-exact, and rejects every probe. Choose the eligible mask with the smallest calibration totalOps. Ties break toward the smaller mask, which prefers a bond with no node. Record the choice, then run evaluation with a fresh memory. Evaluation totals are the question totals. Calibration totals are not added to them and are not read while choosing a later workload's mask.";

export const STRATEGY_MEMORY_RULE =
  "Strategy memory is a record in this fixture. It is not a new memory system. A record is one placement mask on one workload, measured on the calibration split with BarrierNode on and skip-and-recovery on. It is retained only when that run is bit-exact against the matched baseline and strictly cheaper on the integer test. The matched baseline is the same mask, the same calibration tasks, BarrierNode off, and skip-and-recovery off. A record that fails either condition is rejected, and the reason is stored. The record does not change the placement after the cost policy has chosen. The existing per-cell causal verified memory is the only memory used during a run.";

export const TOTAL_OPS_RULE =
  "A cell total is vertexOps + faceOps + outcomeOps + weighted communication + edgeNodeOps + memoryStoreOps + memoryRetrieveOps + memoryVerifyOps + scpStubOps + recoveryOps. vertexOps is the V0 vertex ledger times the workload's cell-workload integer. The mathematical state is still one V0 step. Communication inside the total is the V0.4 local-edge, send, and receive ledgers times the workload's communication weight. Edge-node ops are not multiplied by that weight. Aggregate total adds barrierLoopOps once per cluster task when the arm has BarrierNode on. A hit adds no vertex, face, outcome, communication, edge-node, stub, or recovery operations.";

export const VERDICT_AGGREGATION =
  "Each question is scored on the evaluation split of every workload. A question is MET only when every workload passes its integer tests and every arm in those tests is fully verified, fully bit-exact, and rejects every probe, with zero face mismatches. It is NOT MET when the counts are complete and at least one workload fails an integer test or a correctness count. The failing workload ids are listed. It is INSUFFICIENT_EVIDENCE only when an arm is missing, a verified count is not positive, a total is not positive, or a ratio is not finite. The aggregate sum is reported beside the per-workload results. For Q1, Q2, and Q3 the aggregate does not override the every-workload rule. For Q4 the every-workload rule and the aggregate test must both pass.";

export const DECISIONS = [
  "Freeze predicate-dependent contraction for the fixed-point node. The relation is a predicate. V0.5 computed it and then applied floor(x / 2) anyway. V0.6 applies the contraction only when the predicate holds. The intersection nodes stay the unconditional V0.5 output map, (2*x) mod 65536, at 6 operations.",
  "Prove, before any arm, that at y = 1 the predicate holds only at x = 0, and that the resulting map is an identity on every residue. The false path costs 7 operations. The true path costs 9 and is reached only at 0, where floor(0 / 2) is 0. The node's only contribution is cost.",
  "Reuse the V0.4 4-cell cluster and the six bonds. Adaptive placement chooses a subset of the four V0.5 sites. Bonds 1-2 and 1-3 stay raw. No new link, no moved site, and no fifth node type.",
  "Keep the V0.2/V0.3 face-sum skip inside each cell, with the 4D-SCP STUB label. BarrierNode admission stays the isolated v1 orbit, counted once per task, and is not repeated inside the edge node.",
  "Declare four workloads, not a full factorial: repeat (4 passes, compact, cell workload 1, communication weight 1), once (1 pass, compact, 1, 1), wide-comm (4 passes, spread, 1, 4), and heavy (2 passes, compact, 3, 1). Repetition is the pass count. A barrier arm's hit rate is (passes - 1) / passes. An arm without BarrierNode has no hits.",
  "Cell workload multiplies the vertex ledger only. Communication weight multiplies the existing communication ledger only. Neither changes the vertex state.",
  "Split each workload by unique index. Uniques 0 and 1 are calibration. Uniques 2 and 3 are evaluation. The placement policy sees only calibration.",
  "Arm A is nodes off, BarrierNode off, skip off. Arm B is all four nodes on, BarrierNode off, skip off. Arm C is nodes off, BarrierNode on, skip off. Arm D is all four nodes on, BarrierNode on, skip off. Arm E is all four nodes on, BarrierNode on, skip on. Arm F is the calibration-chosen mask, BarrierNode on, skip on.",
  "Score ops per verified outcome with the integer cross-multiplication test. Q1 asks whether B beats A and D beats C. Q2 asks whether C beats A and D beats B. Q3 asks whether E beats D. Q4 asks whether F beats the best of A-E on every evaluation workload and in the aggregate.",
  "Retain a calibration strategy only when it is bit-exact and strictly cheaper than its same-mask full recompute. Store the retain-or-reject reason in the fixture record. Do not build a new memory system.",
] as const;

const ARM_DETAILS = {
  A: "Edge nodes off, BarrierNode off, skip-and-recovery off. Full face updates and the six-bond exchange of raw residues on every task.",
  B: "All four V0.5 edge nodes on, BarrierNode off, skip-and-recovery off. Same full recompute as Arm A with the four maps applied.",
  C: "Edge nodes off, BarrierNode on, skip-and-recovery off. Raw residues. Reuse on a whole-cluster hit. No face skip.",
  D: "All four edge nodes on, BarrierNode on, skip-and-recovery off. The V0.5 Arm B shape, with the V0.6 fixed-point rule.",
  E: "All four edge nodes on, BarrierNode on, skip-and-recovery on. The V0.5 Arm G shape, with the V0.6 fixed-point rule.",
  F: "BarrierNode on, skip-and-recovery on, and the placement mask chosen on the calibration split. Evaluated on the held-out split with a fresh memory.",
} as const;

type ArmId = keyof typeof ARM_DETAILS;

type ArmConfig = {
  readonly id: string;
  readonly label: string;
  readonly barrier: boolean;
  readonly skipRecovery: boolean;
  readonly mask: number;
  readonly cellWorkload: number;
  readonly commWeight: number;
};

type Reference = {
  readonly state: VertexState;
  readonly faces: VertexState;
  readonly outcome: number;
};

type CellRow = {
  readonly taskIndex: number;
  readonly cell: number;
  readonly reused: boolean;
  readonly bitExact: boolean;
  readonly faceMismatch: boolean;
  readonly probeRejected: boolean;
  readonly outcome: number;
  readonly state: VertexState;
  readonly faces: VertexState;
  readonly vertexOps: number;
  readonly faceOps: number;
  readonly outcomeOps: number;
  readonly computeOps: number;
  readonly communicationOps: number;
  readonly communicationLedgerOps: number;
  readonly edgeNodeOps: number;
  readonly edgeNodeMessages: number;
  readonly memoryStoreOps: number;
  readonly memoryRetrieveOps: number;
  readonly memoryVerifyOps: number;
  readonly scpStubOps: number;
  readonly recoveryOps: number;
  readonly computationsAvoided: number;
  readonly totalOps: number;
  readonly interCellMessages: number;
};

type StreamResult = {
  readonly rows: readonly CellRow[];
  readonly references: readonly (readonly Reference[])[];
  readonly barrierLoopOps: number;
  readonly nodes: readonly NodePass[];
};

let preregSealed = false;

function assertSealed(): void {
  if (!preregSealed) throw new Error("an arm ran before the preregistration was sealed");
}

function localBase(features: V06Task["cells"][number]["features"], skip: boolean): {
  state: VertexState;
  faces: VertexState;
  outcome: number;
  vertexOps: number;
  faceOps: number;
  outcomeOps: number;
  edgeMessages: number;
  communicationOps: number;
  scpStubOps: number;
  recoveryOps: number;
} {
  if (skip) {
    const evaluated = evaluateMemoryMiss(features);
    if (evaluated.compressed.header !== FACE_SUM_HEADER) throw new Error("face-sum header drifted");
    return evaluated;
  }
  const evaluated = step(features);
  return { ...evaluated, scpStubOps: 0, recoveryOps: 0 };
}

function runStream(tasks: readonly V06Task[], arm: ArmConfig, baseline: readonly (readonly Reference[])[] | null): StreamResult {
  assertSealed();
  const memories = Array.from({ length: FOUR_CELL.cells }, () => new CausalVerifiedMemory());
  const costs = declaredCellCosts();
  const rows: CellRow[] = [];
  const references: Reference[][] = [];
  let barrierLoopOps = 0;
  const nodeTotals = PLACEMENT_SITES.map((site) => ({
    id: site.id,
    role: site.role,
    enabled: (arm.mask & (1 << site.bit)) !== 0,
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
      barrierAdmit = true;
    }
    barrierLoopOps += taskBarrier;
    const probes = task.cells.map((cell) => {
      const memory = memories[cell.cell]!;
      if (memory.newestTaskIndex() >= task.taskIndex) throw new Error(`${arm.id} ${task.taskId} can see a future record`);
      const future = memory.retrieve(cell.futureProbe);
      if (future.record !== null || future.operations !== RETRIEVE_OPS) throw new Error(`${arm.id} ${task.taskId} failed the future-probe miss`);
      const probe = rejectUnverifiedProbe({ verifiedSuccess: false, probeRejected: false });
      const refused = memory.store({
        features: cell.features,
        state: [0, 0, 0, 0],
        outcome: -1,
        taskIndex: task.taskIndex,
        verifiedSuccess: false,
        probeRejected: false,
      });
      if (!probe.rejected || probe.operations !== PROBE_VERIFY_OPS || refused.stored || refused.operations !== 0) {
        throw new Error(`${arm.id} ${task.taskId} accepted an unverified probe`);
      }
      return { future, probe };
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
        if (!accepted.match || accepted.operations !== HIT_VERIFY_OPS) throw new Error(`${arm.id} ${task.taskId} failed the hit check`);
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
      recoveryOps: number;
      faceStateProduced: boolean;
      computationsAvoided: number;
    }> = [];
    if (mode === "hit") {
      for (let index = 0; index < task.cells.length; index += 1) {
        const record = lookups[index]?.record;
        if (!record) throw new Error("hit without a record");
        const degree = degreeOf(FOUR_CELL, task.cells[index]!.cell);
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
          recoveryOps: 0,
          faceStateProduced: false,
          computationsAvoided: costs.computeOps + (arm.cellWorkload - 1) * costs.vertexOps + degree * 2,
        });
      }
    } else {
      const local = task.cells.map((cell) => localBase(cell.features, arm.skipRecovery));
      const exchanged = exchangeSelected(local.map((item) => item.state), FOUR_CELL.bonds, arm.mask);
      for (const node of exchanged.nodes) {
        const bucket = nodeTotals.find((item) => item.id === node.id);
        if (!bucket) throw new Error("node total bucket missing");
        bucket.messagesTo += node.messagesTo;
        bucket.messagesFrom += node.messagesFrom;
        bucket.ops += node.ops;
      }
      for (let index = 0; index < task.cells.length; index += 1) {
        const evaluated = local[index]!;
        const degree = degreeOf(FOUR_CELL, task.cells[index]!.cell);
        const folded = foldReceived(evaluated.outcome, exchanged.received[index]!);
        if (folded.ops !== degree * 2) throw new Error("received fold cost drifted");
        if (evaluated.vertexOps !== costs.vertexOps) throw new Error("vertex ledger drifted from the declared cell");
        produced.push({
          state: evaluated.state,
          faces: evaluated.faces,
          outcome: folded.outcome,
          vertexOps: evaluated.vertexOps * arm.cellWorkload,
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
          recoveryOps: arm.skipRecovery ? evaluated.recoveryOps : 0,
          faceStateProduced: true,
          computationsAvoided: arm.skipRecovery ? skippedFaceOps() : 0,
        });
      }
    }
    const cellRefs: Reference[] = [];
    for (let index = 0; index < task.cells.length; index += 1) {
      const cell = task.cells[index]!;
      const item = produced[index]!;
      const probe = probes[index]!;
      const prior = baseline === null ? null : baseline[task.taskIndex]?.[index];
      if (baseline !== null && !prior) throw new Error("missing full-recompute reference");
      let faces = item.faces;
      if (mode === "hit") {
        if (!prior) throw new Error("hit has no reference faces");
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
        if (!wrote.stored || wrote.operations !== STORE_OPS) throw new Error(`${arm.id} ${task.taskId} did not store a verified miss`);
      }
      const outcomeOps = item.localOutcomeOps + item.receivedFoldOps;
      const computeOps = item.vertexOps + item.faceOps + outcomeOps;
      const communicationLedgerOps = item.localCommunicationOps + item.exchangeSendOps + item.exchangeReceiveOps;
      const communicationOps = communicationLedgerOps * arm.commWeight;
      const memoryRetrieveOps = probe.future.operations + (lookups[index]?.operations ?? 0);
      const row: CellRow = {
        taskIndex: task.taskIndex,
        cell: cell.cell,
        reused: mode === "hit",
        bitExact,
        faceMismatch,
        probeRejected: true,
        outcome: item.outcome,
        state,
        faces: faceState,
        vertexOps: item.vertexOps,
        faceOps: item.faceOps,
        outcomeOps,
        computeOps,
        communicationOps,
        communicationLedgerOps,
        edgeNodeOps: item.edgeNodeOps,
        edgeNodeMessages: item.edgeNodeMessages,
        memoryStoreOps,
        memoryRetrieveOps,
        memoryVerifyOps,
        scpStubOps: item.scpStubOps,
        recoveryOps: item.recoveryOps,
        computationsAvoided: item.computationsAvoided,
        totalOps: 0,
        interCellMessages: item.interCellMessages,
      };
      const totalOps = computeOps + communicationOps + row.edgeNodeOps + memoryStoreOps + memoryRetrieveOps + memoryVerifyOps + row.scpStubOps + row.recoveryOps;
      const finished = { ...row, totalOps };
      assertRow(finished, arm, mode, costs);
      rows.push(finished);
      cellRefs.push({ state, faces: faceState, outcome: item.outcome });
    }
    references.push(cellRefs);
  }
  const expectedBarrier = arm.barrier ? tasks.length * BARRIER_DECLARED.expectedBarrierLoopOpsPerTask : 0;
  if (barrierLoopOps !== expectedBarrier) throw new Error(`${arm.id} barrier total drifted`);
  return { rows, references, barrierLoopOps, nodes: nodeTotals };
}

function assertRow(row: CellRow, arm: ArmConfig, mode: "hit" | "miss", costs: ReturnType<typeof declaredCellCosts>): void {
  const degree = degreeOf(FOUR_CELL, row.cell);
  if (row.totalOps !== row.computeOps + row.communicationOps + row.edgeNodeOps + row.memoryStoreOps + row.memoryRetrieveOps + row.memoryVerifyOps + row.scpStubOps + row.recoveryOps) {
    throw new Error("a counted channel was left out of totalOps");
  }
  if (row.communicationOps !== row.communicationLedgerOps * arm.commWeight) throw new Error("communication weight was not applied");
  if (mode === "hit") {
    if (row.vertexOps !== 0 || row.faceOps !== 0 || row.edgeNodeOps !== 0 || row.communicationOps !== 0 || row.scpStubOps !== 0 || row.recoveryOps !== 0) {
      throw new Error("a hit still charged compute, communication, or a node");
    }
    if (row.memoryRetrieveOps !== RETRIEVE_OPS * 2 || row.memoryStoreOps !== 0 || row.memoryVerifyOps !== PROBE_VERIFY_OPS + HIT_VERIFY_OPS + BITEXACT_VERIFY_OPS) {
      throw new Error("hit memory accounting drifted");
    }
    return;
  }
  const missRetrieve = arm.barrier ? RETRIEVE_OPS * 2 : RETRIEVE_OPS;
  const missStore = arm.barrier && row.bitExact ? STORE_OPS : 0;
  const missVerify = PROBE_VERIFY_OPS + BITEXACT_VERIFY_OPS + PRODUCED_FACE_COMPARE_OPS;
  if (row.memoryRetrieveOps !== missRetrieve || row.memoryStoreOps !== missStore || row.memoryVerifyOps !== missVerify) {
    throw new Error("miss memory accounting drifted");
  }
  if (row.vertexOps !== costs.vertexOps * arm.cellWorkload) throw new Error("cell workload did not scale the vertex ledger");
  if (row.faceOps !== (arm.skipRecovery ? 0 : costs.faceOps)) throw new Error("face ledger drifted");
  if (arm.skipRecovery && (row.scpStubOps !== SCP_STUB_MISS_OPS || row.recoveryOps !== RECOVERY_OPS)) throw new Error("skip-and-recovery cost drifted");
  if (!arm.skipRecovery && (row.scpStubOps !== 0 || row.recoveryOps !== 0)) throw new Error("a non-skip arm charged stub or recovery");
  if (row.interCellMessages !== degree * 2) throw new Error("exchange endpoint count drifted");
}

export type ArmSummary = {
  readonly id: string;
  readonly label: string;
  readonly barrier: boolean;
  readonly skipRecovery: boolean;
  readonly placementMask: number;
  readonly bonds: readonly string[];
  readonly totalOps: number;
  readonly opsPerVerifiedOutcome: number;
  readonly verifiedOutcomes: number;
  readonly verifiedRatio: string;
  readonly bitExactMatches: number;
  readonly probesRejected: number;
  readonly faceMismatches: number;
  readonly totalCells: number;
  readonly hits: number;
  readonly misses: number;
  readonly edgeNodeOps: number;
  readonly edgeNodeMessages: number;
  readonly communicationOps: number;
  readonly communicationLedgerOps: number;
  readonly communicationShareOfTotalOps: number;
  readonly edgeNodeShareOfTotalOps: number;
  readonly barrierLoopOps: number;
  readonly scpStubOps: number;
  readonly recoveryOps: number;
  readonly computationsAvoided: number;
  readonly computeOps: number;
  readonly memoryStoreOps: number;
  readonly memoryRetrieveOps: number;
  readonly memoryVerifyOps: number;
  readonly nodes: readonly NodePass[];
};

function summarize(rows: readonly CellRow[], arm: ArmConfig, tasks: number, barrierLoopOps: number, nodes: readonly NodePass[]): ArmSummary {
  const sum = (key: keyof CellRow) => rows.reduce((total, row) => total + Number(row[key]), 0);
  const cellsTotal = sum("totalOps");
  const totalOps = cellsTotal + barrierLoopOps;
  const parts = sum("computeOps") + sum("communicationOps") + sum("edgeNodeOps") + sum("memoryStoreOps") + sum("memoryRetrieveOps") + sum("memoryVerifyOps") + sum("scpStubOps") + sum("recoveryOps") + barrierLoopOps;
  if (parts !== totalOps) throw new Error(`${arm.id} left a channel out of aggregate totalOps`);
  let verified = 0;
  let hits = 0;
  let misses = 0;
  for (let taskIndex = 0; taskIndex < tasks; taskIndex += 1) {
    const group = rows.filter((row) => row.taskIndex === taskIndex);
    if (group.length !== FOUR_CELL.cells) throw new Error("cell rows missing");
    if (group.every((row) => row.bitExact && row.probeRejected && !row.faceMismatch)) verified += 1;
    if (group[0]?.reused) hits += 1;
    else misses += 1;
  }
  if (verified <= 0 || totalOps <= 0) throw new Error(`${arm.id} has no positive total`);
  const communicationOps = sum("communicationOps");
  const edgeNodeOps = sum("edgeNodeOps");
  const enabled = nodes.filter((node) => node.enabled).length;
  const missTasks = misses;
  const nodeMessages = nodes.reduce((total, node) => total + node.messagesTo, 0);
  if (nodeMessages !== missTasks * enabled * 2) throw new Error(`${arm.id} edge-node message count drifted`);
  if (nodes.reduce((total, node) => total + node.ops, 0) !== edgeNodeOps) throw new Error(`${arm.id} edge-node ops drifted`);
  return {
    id: arm.id,
    label: arm.label,
    barrier: arm.barrier,
    skipRecovery: arm.skipRecovery,
    placementMask: arm.mask,
    bonds: bondsForMask(arm.mask),
    totalOps,
    opsPerVerifiedOutcome: round12(totalOps / verified),
    verifiedOutcomes: verified,
    verifiedRatio: `${verified}/${tasks}`,
    bitExactMatches: rows.filter((row) => row.bitExact).length,
    probesRejected: rows.filter((row) => row.probeRejected).length,
    faceMismatches: rows.filter((row) => row.faceMismatch).length,
    totalCells: rows.length,
    hits,
    misses,
    edgeNodeOps,
    edgeNodeMessages: nodeMessages,
    communicationOps,
    communicationLedgerOps: sum("communicationLedgerOps"),
    communicationShareOfTotalOps: round6(communicationOps / totalOps),
    edgeNodeShareOfTotalOps: round6(edgeNodeOps / totalOps),
    barrierLoopOps,
    scpStubOps: sum("scpStubOps"),
    recoveryOps: sum("recoveryOps"),
    computationsAvoided: sum("computationsAvoided"),
    computeOps: sum("computeOps"),
    memoryStoreOps: sum("memoryStoreOps"),
    memoryRetrieveOps: sum("memoryRetrieveOps"),
    memoryVerifyOps: sum("memoryVerifyOps"),
    nodes,
  };
}

function configFor(id: ArmId, workload: (typeof WORKLOADS)[number], mask: number): ArmConfig {
  const barrier = id === "C" || id === "D" || id === "E" || id === "F";
  const skipRecovery = id === "E" || id === "F";
  const resolved = id === "A" || id === "C" ? NO_SITES_MASK : id === "F" ? mask : ALL_SITES_MASK;
  return {
    id,
    label: `Arm ${id}`,
    barrier,
    skipRecovery,
    mask: resolved,
    cellWorkload: workload.cellWorkload,
    commWeight: workload.commWeight,
  };
}

type StrategyRecord = {
  readonly workload: WorkloadId;
  readonly mask: number;
  readonly bonds: readonly string[];
  readonly calibration_totalOps: number;
  readonly matched_baseline_totalOps: number;
  readonly bit_exact: boolean;
  readonly retained: boolean;
  readonly reason: string;
};

function fullyCorrect(summary: ArmSummary, tasks: number): boolean {
  return summary.verifiedOutcomes === tasks
    && summary.bitExactMatches === summary.totalCells
    && summary.probesRejected === summary.totalCells
    && summary.faceMismatches === 0;
}

function calibrate(workload: (typeof WORKLOADS)[number], tasks: readonly V06Task[]): {
  mask: number;
  records: StrategyRecord[];
  fixedPointOnlyMatchesRaw: boolean;
  allNodesChangeAnOutcome: boolean;
} {
  if (tasks.some((task) => task.split !== "calibration" || task.unique > 1)) throw new Error("calibration received an evaluation task");
  const baselines: StreamResult[] = [];
  const strategies: ArmSummary[] = [];
  for (let mask = 0; mask <= ALL_SITES_MASK; mask += 1) {
    const baseArm: ArmConfig = {
      id: `baseline-${mask}`,
      label: `matched baseline ${mask}`,
      barrier: false,
      skipRecovery: false,
      mask,
      cellWorkload: workload.cellWorkload,
      commWeight: workload.commWeight,
    };
    const strategyArm: ArmConfig = {
      id: `strategy-${mask}`,
      label: `strategy ${mask}`,
      barrier: true,
      skipRecovery: true,
      mask,
      cellWorkload: workload.cellWorkload,
      commWeight: workload.commWeight,
    };
    const base = runStream(tasks, baseArm, null);
    const strategy = runStream(tasks, strategyArm, base.references);
    baselines.push(base);
    strategies.push(summarize(strategy.rows, strategyArm, tasks.length, strategy.barrierLoopOps, strategy.nodes));
  }
  const raw = baselines[NO_SITES_MASK]!;
  const fixedOnly = baselines[8]!;
  let fixedPointOnlyMatchesRaw = true;
  let allNodesChangeAnOutcome = false;
  for (let taskIndex = 0; taskIndex < tasks.length; taskIndex += 1) {
    for (let cell = 0; cell < FOUR_CELL.cells; cell += 1) {
      const left = raw.references[taskIndex]![cell]!;
      const mid = fixedOnly.references[taskIndex]![cell]!;
      const right = baselines[ALL_SITES_MASK]!.references[taskIndex]![cell]!;
      if (left.outcome !== mid.outcome || left.state.some((value, index) => value !== mid.state[index])) fixedPointOnlyMatchesRaw = false;
      if (left.outcome !== right.outcome) allNodesChangeAnOutcome = true;
    }
  }
  if (!fixedPointOnlyMatchesRaw) throw new Error(`${workload.id} fixed-point node changed a payload`);
  if (!allNodesChangeAnOutcome) throw new Error(`${workload.id} intersection nodes did not change any outcome`);
  const records: StrategyRecord[] = strategies.map((summary, mask) => {
    const matched = summarize(baselines[mask]!.rows, {
      id: `baseline-${mask}`,
      label: "matched",
      barrier: false,
      skipRecovery: false,
      mask,
      cellWorkload: workload.cellWorkload,
      commWeight: workload.commWeight,
    }, tasks.length, baselines[mask]!.barrierLoopOps, baselines[mask]!.nodes);
    const exact = fullyCorrect(summary, tasks.length) && fullyCorrect(matched, tasks.length);
    const beats = exact && exactLeverageBeats(summary.verifiedOutcomes, summary.totalOps, matched.verifiedOutcomes, matched.totalOps);
    let reason = "retained: bit-exact and strictly cheaper than the same-mask full recompute";
    if (!exact) reason = "rejected: calibration was not bit-exact against the same-mask full recompute, or a probe was not rejected";
    else if (!beats) reason = "rejected: calibration totalOps did not strictly beat the matched full recompute";
    return {
      workload: workload.id,
      mask,
      bonds: bondsForMask(mask),
      calibration_totalOps: summary.totalOps,
      matched_baseline_totalOps: matched.totalOps,
      bit_exact: exact,
      retained: beats,
      reason,
    };
  });
  const eligible = records.filter((record) => record.bit_exact);
  if (eligible.length === 0) throw new Error(`${workload.id} has no bit-exact placement`);
  const chosen = [...eligible].sort((left, right) => (
    left.calibration_totalOps - right.calibration_totalOps || left.mask - right.mask
  ))[0]!;
  return {
    mask: chosen.mask,
    records,
    fixedPointOnlyMatchesRaw,
    allNodesChangeAnOutcome,
  };
}

function sameValue(left: VertexState, right: VertexState): boolean {
  return left.every((value, index) => value === right[index]);
}

function assertShared(arms: readonly { config: ArmConfig; result: StreamResult }[], tasks: number): void {
  const anchor = arms.find((arm) => arm.config.id === "A");
  if (!anchor) throw new Error("shared check is missing Arm A");
  for (let taskIndex = 0; taskIndex < tasks; taskIndex += 1) {
    for (let cell = 0; cell < FOUR_CELL.cells; cell += 1) {
      const base = anchor.result.references[taskIndex]![cell]!;
      for (const arm of arms) {
        const row = arm.result.rows.find((item) => item.taskIndex === taskIndex && item.cell === cell);
        if (!row) throw new Error("shared check is missing a row");
        if (!sameValue(row.state, base.state) || !sameValue(row.faces, base.faces)) {
          throw new Error(`${arm.config.id} local state or faces diverged from Arm A`);
        }
      }
      const byMask = new Map<number, number>();
      for (const arm of arms) {
        const row = arm.result.rows.find((item) => item.taskIndex === taskIndex && item.cell === cell)!;
        const prior = byMask.get(arm.config.mask);
        if (prior === undefined) byMask.set(arm.config.mask, row.outcome);
        else if (prior !== row.outcome) throw new Error(`mask ${arm.config.mask} produced two outcomes`);
      }
    }
  }
}

type WorkloadReport = {
  readonly id: WorkloadId;
  readonly factor: string;
  readonly passes: number;
  readonly profile: string;
  readonly cell_workload: number;
  readonly communication_weight: number;
  readonly seeds: readonly number[];
  readonly evaluation_tasks: number;
  readonly calibration_tasks: number;
  readonly adaptive_mask: number;
  readonly adaptive_bonds: readonly string[];
  readonly adaptive_retained: boolean;
  readonly adaptive_reason: string;
  readonly fixed_point_only_matches_raw_outcome: boolean;
  readonly all_four_nodes_change_an_outcome: boolean;
  readonly best_fixed_arm: ArmId;
  readonly arms: readonly ArmSummary[];
};

function runWorkload(
  workload: (typeof WORKLOADS)[number],
  splits: { calibration: readonly V06Task[]; evaluation: readonly V06Task[] },
): { report: WorkloadReport; records: StrategyRecord[] } {
  const choice = calibrate(workload, splits.calibration);
  const evaluation = splits.evaluation;
  if (evaluation.some((task) => task.split !== "evaluation" || task.unique < 2)) throw new Error("evaluation split leaked a calibration unique");
  const armA = runStream(evaluation, configFor("A", workload, choice.mask), null);
  const armB = runStream(evaluation, configFor("B", workload, choice.mask), null);
  const referenceFor = (mask: number): readonly (readonly Reference[])[] => {
    if (mask === NO_SITES_MASK) return armA.references;
    if (mask === ALL_SITES_MASK) return armB.references;
    const referenceArm = configFor("A", workload, choice.mask);
    return runStream(evaluation, { ...referenceArm, id: `reference-${mask}`, label: "reference", mask }, null).references;
  };
  const ran: Array<{ id: ArmId; result: StreamResult; config: ArmConfig }> = [
    { id: "A", result: armA, config: configFor("A", workload, choice.mask) },
    { id: "B", result: armB, config: configFor("B", workload, choice.mask) },
  ];
  for (const id of ["C", "D", "E", "F"] as const) {
    const config = configFor(id, workload, choice.mask);
    ran.push({ id, result: runStream(evaluation, config, referenceFor(config.mask)), config });
  }
  assertShared(ran.map((item) => ({ config: item.config, result: item.result })), evaluation.length);
  const arms = ran.map((item) => summarize(item.result.rows, item.config, evaluation.length, item.result.barrierLoopOps, item.result.nodes));
  const cold = workload.seeds.length * 2;
  for (const arm of arms) {
    if (arm.barrier) {
      if (arm.misses !== cold || arm.hits !== evaluation.length - cold) throw new Error(`${workload.id} ${arm.id} hit schedule drifted`);
    } else if (arm.hits !== 0 || arm.misses !== evaluation.length) {
      throw new Error(`${workload.id} ${arm.id} reused without BarrierNode`);
    }
  }
  const fixed = arms.filter((arm) => arm.id !== "F");
  const best = [...fixed].sort((left, right) => left.totalOps - right.totalOps || left.id.charCodeAt(0) - right.id.charCodeAt(0))[0]!;
  const selected = choice.records.find((record) => record.mask === choice.mask);
  if (!selected) throw new Error("selected mask has no strategy record");
  return {
    records: choice.records,
    report: {
      id: workload.id,
      factor: workload.factor,
      passes: workload.passes,
      profile: workload.profile,
      cell_workload: workload.cellWorkload,
      communication_weight: workload.commWeight,
      seeds: [...workload.seeds],
      evaluation_tasks: evaluation.length,
      calibration_tasks: splits.calibration.length,
      adaptive_mask: choice.mask,
      adaptive_bonds: bondsForMask(choice.mask),
      adaptive_retained: selected.retained,
      adaptive_reason: selected.reason,
      fixed_point_only_matches_raw_outcome: choice.fixedPointOnlyMatchesRaw,
      all_four_nodes_change_an_outcome: choice.allNodesChangeAnOutcome,
      best_fixed_arm: best.id as ArmId,
      arms,
    },
  };
}

function armOf(report: WorkloadReport, id: string): ArmSummary {
  const found = report.arms.find((arm) => arm.id === id);
  if (!found) throw new Error(`missing arm ${id}`);
  return found;
}

function pairPass(left: ArmSummary, right: ArmSummary, tasks: number): { readonly finite: boolean; readonly correct: boolean; readonly beats: boolean; readonly test: string } {
  const finite = [left.totalOps, right.totalOps, left.verifiedOutcomes, right.verifiedOutcomes].every((value) => Number.isFinite(value) && value > 0);
  const correct = fullyCorrect(left, tasks) && fullyCorrect(right, tasks);
  const beats = finite && correct && exactLeverageBeats(left.verifiedOutcomes, left.totalOps, right.verifiedOutcomes, right.totalOps);
  return {
    finite,
    correct,
    beats,
    test: `${left.verifiedOutcomes * right.totalOps} > ${right.verifiedOutcomes * left.totalOps}`,
  };
}

function questionVerdict(cells: readonly { finite: boolean; passed: boolean }[], aggregatePassed: boolean, requireAggregate: boolean): Verdict {
  if (cells.length === 0 || cells.some((cell) => !cell.finite)) return "INSUFFICIENT_EVIDENCE";
  if (cells.some((cell) => !cell.passed)) return "NOT MET";
  if (requireAggregate && !aggregatePassed) return "NOT MET";
  return "MET";
}

function readV05Context(): { readonly edge_node_ops_on_reuse_arms: number; readonly edge_node_ops_on_full_recompute: number; readonly note: string } {
  const path = join(import.meta.dirname, "../../../../../fixtures/capability/virtual-silicon-v0.5.json");
  const parsed = JSON.parse(readFileSync(path, "utf8")) as {
    arms: Array<{ id: string; aggregate: { edgeNodeOps: number } }>;
  };
  const full = parsed.arms.find((arm) => arm.id === "baseline")?.aggregate.edgeNodeOps;
  const reuseB = parsed.arms.find((arm) => arm.id === "B")?.aggregate.edgeNodeOps;
  const reuseG = parsed.arms.find((arm) => arm.id === "G")?.aggregate.edgeNodeOps;
  if (full !== 3456 || reuseB !== 864 || reuseG !== 864) throw new Error("V0.5 edge-node context does not match the committed fixture");
  return {
    edge_node_ops_on_full_recompute: full,
    edge_node_ops_on_reuse_arms: reuseB,
    note: "V0.5 charged 864 edge-node operations on both reuse arms and 3456 on its full recompute. Those arms shared the nodes, so the cost cancelled in the comparison. The seed sets differ. This is context, not a paired test.",
  };
}

export function preregistrationBody(schedule = buildVirtualSiliconV06Tasks()) {
  const domain = proveFixedPointDomain();
  const costs = declaredCellCosts();
  return {
    format: "virtual-silicon-v0.6-preregistration",
    milestone: "V0.6",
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
    fixed_point_rule: FIXED_POINT_RULE,
    fixed_point_consequence: FIXED_POINT_CONSEQUENCE,
    fixed_point_rule_id: FIXED_POINT_RULE_ID,
    fixed_point_domain: domain,
    placement_space_rule: PLACEMENT_SPACE_RULE,
    placement_sites: PLACEMENT_SITES.map((site) => ({ bit: site.bit, id: site.id, role: site.role, bond: site.bondLabel })),
    policy_rule: POLICY_RULE,
    strategy_memory_rule: STRATEGY_MEMORY_RULE,
    correctness_rule: CORRECTNESS_RULE,
    verdict_aggregation: VERDICT_AGGREGATION,
    questions: [
      { id: "Q1", prompt: "Does the edge topology itself help?", tests: ["B beats A", "D beats C"] },
      { id: "Q2", prompt: "Does BarrierNode improve the result?", tests: ["C beats A", "D beats B"] },
      { id: "Q3", prompt: "Does skip-and-recovery add further improvement?", tests: ["E beats D"] },
      { id: "Q4", prompt: "Does adaptive placement beat the best fixed arm on the held-out evaluation?", tests: ["F beats the best of A-E on every workload", "F beats the best of A-E in aggregate"] },
    ],
    arms: (["A", "B", "C", "D", "E", "F"] as const).map((id) => ({ id, detail: ARM_DETAILS[id] })),
    workload_grid: WORKLOADS.map((workload) => ({
      id: workload.id,
      passes: workload.passes,
      profile: workload.profile,
      cell_workload: workload.cellWorkload,
      communication_weight: workload.commWeight,
      seeds: [...workload.seeds],
      factor: workload.factor,
      calibration_uniques: [0, 1],
      evaluation_uniques: [2, 3],
    })),
    recovery_rule: RECOVERY_RULE,
    hit_rule: HIT_RULE,
    energy_estimates: ENERGY_ESTIMATES,
    scope: {
      new_links: false,
      new_memory_systems: false,
      new_architectural_tiers: false,
      shared_bus: false,
      all_to_all: false,
      edge_node_bound: 4,
      bonds: ["0-1", "0-2", "0-3", "1-2", "1-3", "2-3"],
    },
    cell: {
      modulus: 65536,
      costs,
      euler: "V - E + F = 2",
      cell_workload_scales: "vertex ledger only",
      communication_weight_scales: "local edge messages, send ledger, and receive ledger",
    },
    cost_rules: {
      total_ops: TOTAL_OPS_RULE,
      barrier_loop_ops_per_enabled_task: BARRIER_DECLARED.expectedBarrierLoopOpsPerTask,
      intersection_ops: INTERSECTION_OPS,
      fixed_point_false_ops: FIXED_POINT_FALSE_OPS,
      fixed_point_true_ops: FIXED_POINT_TRUE_OPS,
      intersection_ledger: [...INTERSECTION_LEDGER],
      fixed_point_false_ledger: [...FIXED_POINT_FALSE_LEDGER],
      fixed_point_true_ledger: [...FIXED_POINT_TRUE_LEDGER],
      stub_op_ledger: [...STUB_OP_LEDGER],
      recovery_op_ledger: [...RECOVERY_OP_LEDGER],
      scp_stub_label: SCP_STUB_LABEL,
      scp_stub_kind: SCP_STUB_KIND,
    },
    scp_stub: {
      label: SCP_STUB_LABEL,
      is_rtl_hardware: false,
      wired_to_production: false,
    },
    tasks: WORKLOADS.flatMap((workload) => {
      const splits = schedule[workload.id];
      return (["calibration", "evaluation"] as const).flatMap((split) => splits[split].map((task) => ({
        workload: task.workload,
        split: task.split,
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
      })));
    }),
  };
}

export function sealVirtualSiliconV06Preregistration(): {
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

function sumArm(reports: readonly WorkloadReport[], id: string): { totalOps: number; verifiedOutcomes: number; edgeNodeOps: number; communicationOps: number; opsPerVerifiedOutcome: number } {
  const arms = reports.map((report) => armOf(report, id));
  const totalOps = arms.reduce((total, arm) => total + arm.totalOps, 0);
  const verifiedOutcomes = arms.reduce((total, arm) => total + arm.verifiedOutcomes, 0);
  const edgeNodeOps = arms.reduce((total, arm) => total + arm.edgeNodeOps, 0);
  const communicationOps = arms.reduce((total, arm) => total + arm.communicationOps, 0);
  return {
    totalOps,
    verifiedOutcomes,
    edgeNodeOps,
    communicationOps,
    opsPerVerifiedOutcome: round12(totalOps / verifiedOutcomes),
  };
}

export function buildVirtualSiliconV06Fixture(): {
  text: string;
  hash: string;
  fileSha256: string;
  preregText: string;
  preregHash: string;
  preregFileSha256: string;
} {
  const prereg = sealVirtualSiliconV06Preregistration();
  const demonstration = demonstrateBarrierNode();
  if (Object.values(demonstration).some((value) => value !== true)) throw new Error("BarrierNode v1 contract demonstration failed");
  const schedule = buildVirtualSiliconV06Tasks();
  const ran = WORKLOADS.map((workload) => runWorkload(workload, schedule[workload.id]));
  const reports = ran.map((item) => item.report);
  const records = ran.flatMap((item) => item.records);
  const questions = buildQuestions(reports);
  const aggregateArms = (["A", "B", "C", "D", "E", "F"] as const).map((id) => ({ id, ...sumArm(reports, id) }));
  const bestAggregate = [...aggregateArms.filter((arm) => arm.id !== "F")].sort((left, right) => left.totalOps - right.totalOps || left.id.charCodeAt(0) - right.id.charCodeAt(0))[0]!;
  const retained = records.filter((record) => record.retained).length;
  const rejected = records.length - retained;
  const reasonCounts = new Map<string, number>();
  for (const record of records) reasonCounts.set(record.reason, (reasonCounts.get(record.reason) ?? 0) + 1);
  const domain = proveFixedPointDomain();
  const body = {
    format: "virtual-silicon-v0.6",
    milestone: "V0.6",
    status: V06_STATUS,
    software_simulation_only: true,
    physical_chip_claim: false,
    physical_fpga: false,
    physical_asic: false,
    rtl_generated: false,
    phi: false,
    clinical_claims: false,
    power: "needs real board",
    acquisition_gate: { line: "LOCKED, 0 of 5", met: 0, of: 5 },
    framing: "This is a proposed architecture, not an established performance theorem.",
    preregistrationHash: prereg.hash,
    fresh_seeds: [...FRESH_SEEDS],
    fixed_point_rule: {
      choice: FIXED_POINT_RULE_ID,
      false_path_ops: domain.false_path_ops,
      true_path_ops: domain.true_path_ops,
      residues_checked: domain.residues_checked,
      residues_where_predicate_holds: domain.residues_where_predicate_holds,
      only_residue: domain.only_residue,
      identity_on_all_residues: domain.identity_on_all_residues,
      summary: FIXED_POINT_CONSEQUENCE,
    },
    correctness_rule: CORRECTNESS_RULE,
    verdict_aggregation: VERDICT_AGGREGATION,
    v05_context: { ...readV05Context(), seeds_differ: true, paired_comparison: false },
    questions,
    workloads: reports,
    aggregate: {
      evaluation_tasks: reports.reduce((total, report) => total + report.evaluation_tasks, 0),
      best_fixed_arm: bestAggregate.id,
      arms: aggregateArms,
    },
    strategy_memory: {
      kind: "fixture record of calibration placements",
      new_memory_system: false,
      retained,
      rejected,
      reason_counts: [...reasonCounts.entries()].map(([reason, count]) => ({ reason, count })),
      selected: reports.map((report) => ({
        workload: report.id,
        mask: report.adaptive_mask,
        bonds: report.adaptive_bonds,
        retained: report.adaptive_retained,
        reason: report.adaptive_reason,
      })),
      summary: `${retained} of ${records.length} calibration placements were retained. ${rejected} were rejected. The cost policy's selected mask on each workload is listed with the same retain-or-reject reason.`,
      records,
    },
    shared_check: {
      passed: true,
      detail: "On every evaluation task, every arm reproduced Arm A's vertex state and faces. Arms that used the same placement mask produced the same outcome.",
    },
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, is_rtl_hardware: false },
    scope: {
      new_links: 0,
      new_memory_systems: false,
      new_architectural_tiers: false,
      all_to_all: false,
      shared_bus: false,
    },
    replay: { command: V06_REPLAY_COMMAND, check: V06_CHECK_COMMAND },
    barrier_contract_demonstration: demonstration,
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

function buildQuestions(reports: readonly WorkloadReport[]) {
  const cells = reports.map((report) => {
    const tasks = report.evaluation_tasks;
    const A = armOf(report, "A");
    const B = armOf(report, "B");
    const C = armOf(report, "C");
    const D = armOf(report, "D");
    const E = armOf(report, "E");
    const F = armOf(report, "F");
    const bVsA = pairPass(B, A, tasks);
    const dVsC = pairPass(D, C, tasks);
    const cVsA = pairPass(C, A, tasks);
    const dVsB = pairPass(D, B, tasks);
    const eVsD = pairPass(E, D, tasks);
    const best = armOf(report, report.best_fixed_arm);
    const fVsBest = pairPass(F, best, tasks);
    return { report, bVsA, dVsC, cVsA, dVsB, eVsD, fVsBest, best };
  });
  const agg = (id: string) => sumArm(reports, id);
  const aggregatePairs = {
    bVsA: pairPass(asSummary(agg("B")), asSummary(agg("A")), agg("A").verifiedOutcomes),
    dVsC: pairPass(asSummary(agg("D")), asSummary(agg("C")), agg("C").verifiedOutcomes),
    cVsA: pairPass(asSummary(agg("C")), asSummary(agg("A")), agg("A").verifiedOutcomes),
    dVsB: pairPass(asSummary(agg("D")), asSummary(agg("B")), agg("B").verifiedOutcomes),
    eVsD: pairPass(asSummary(agg("E")), asSummary(agg("D")), agg("D").verifiedOutcomes),
    fVsBest: pairPass(asSummary(agg("F")), asSummary(agg(bestAggregateId(reports))), agg(bestAggregateId(reports)).verifiedOutcomes),
  };
  const q1Cells = cells.map((cell) => ({
    workload: cell.report.id,
    finite: cell.bVsA.finite && cell.dVsC.finite,
    passed: cell.bVsA.beats && cell.dVsC.beats,
    B_vs_A: cell.bVsA.test,
    B_beats_A: cell.bVsA.beats,
    D_vs_C: cell.dVsC.test,
    D_beats_C: cell.dVsC.beats,
    correct: cell.bVsA.correct && cell.dVsC.correct,
  }));
  const q2Cells = cells.map((cell) => ({
    workload: cell.report.id,
    finite: cell.cVsA.finite && cell.dVsB.finite,
    passed: cell.cVsA.beats && cell.dVsB.beats,
    C_vs_A: cell.cVsA.test,
    C_beats_A: cell.cVsA.beats,
    D_vs_B: cell.dVsB.test,
    D_beats_B: cell.dVsB.beats,
    correct: cell.cVsA.correct && cell.dVsB.correct,
  }));
  const q3Cells = cells.map((cell) => ({
    workload: cell.report.id,
    finite: cell.eVsD.finite,
    passed: cell.eVsD.beats,
    E_vs_D: cell.eVsD.test,
    E_beats_D: cell.eVsD.beats,
    correct: cell.eVsD.correct,
  }));
  const q4Cells = cells.map((cell) => ({
    workload: cell.report.id,
    finite: cell.fVsBest.finite,
    passed: cell.fVsBest.beats,
    best_fixed_arm: cell.report.best_fixed_arm,
    F_vs_best: cell.fVsBest.test,
    F_beats_best: cell.fVsBest.beats,
    correct: cell.fVsBest.correct,
  }));
  const pack = (
    id: string,
    prompt: string,
    rows: readonly { workload: string; finite: boolean; passed: boolean }[],
    aggregatePassed: boolean,
    requireAggregate: boolean,
    detail: unknown,
  ) => {
    const verdict = questionVerdict(rows, aggregatePassed, requireAggregate);
    const failing = rows.filter((row) => row.finite && !row.passed).map((row) => row.workload);
    return {
      id,
      prompt,
      verdict,
      failing_workloads: failing,
      aggregate_passed: aggregatePassed,
      aggregate_overrides_verdict: false,
      require_aggregate: requireAggregate,
      workloads: detail,
    };
  };
  return [
    pack("Q1", "Does the edge topology itself help?", q1Cells, aggregatePairs.bVsA.beats && aggregatePairs.dVsC.beats, false, q1Cells),
    pack("Q2", "Does BarrierNode improve the result?", q2Cells, aggregatePairs.cVsA.beats && aggregatePairs.dVsB.beats, false, q2Cells),
    pack("Q3", "Does skip-and-recovery add further improvement?", q3Cells, aggregatePairs.eVsD.beats, false, q3Cells),
    pack("Q4", "Does adaptive placement beat the best fixed arm on the held-out evaluation?", q4Cells, aggregatePairs.fVsBest.beats, true, q4Cells),
  ];
}

function bestAggregateId(reports: readonly WorkloadReport[]): string {
  const ids = ["A", "B", "C", "D", "E"] as const;
  return [...ids].sort((left, right) => sumArm(reports, left).totalOps - sumArm(reports, right).totalOps || left.charCodeAt(0) - right.charCodeAt(0))[0]!;
}

function asSummary(partial: { totalOps: number; verifiedOutcomes: number }): ArmSummary {
  return {
    id: "aggregate",
    label: "aggregate",
    barrier: false,
    skipRecovery: false,
    placementMask: 0,
    bonds: [],
    totalOps: partial.totalOps,
    opsPerVerifiedOutcome: round12(partial.totalOps / partial.verifiedOutcomes),
    verifiedOutcomes: partial.verifiedOutcomes,
    verifiedRatio: "",
    bitExactMatches: partial.verifiedOutcomes * FOUR_CELL.cells,
    probesRejected: partial.verifiedOutcomes * FOUR_CELL.cells,
    faceMismatches: 0,
    totalCells: partial.verifiedOutcomes * FOUR_CELL.cells,
    hits: 0,
    misses: 0,
    edgeNodeOps: 0,
    edgeNodeMessages: 0,
    communicationOps: 0,
    communicationLedgerOps: 0,
    communicationShareOfTotalOps: 0,
    edgeNodeShareOfTotalOps: 0,
    barrierLoopOps: 0,
    scpStubOps: 0,
    recoveryOps: 0,
    computationsAvoided: 0,
    computeOps: 0,
    memoryStoreOps: 0,
    memoryRetrieveOps: 0,
    memoryVerifyOps: 0,
    nodes: [],
  };
}

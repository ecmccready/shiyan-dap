/**
 * AR-2 (Autonomous Agent Intelligence) runtime, built on AR-1. Two agents under Workspace A execute pre-declared unseen
 * workloads. Workspace A plans each workload with the name-blind policy (policy-ar2), delegates each block to an agent
 * by load and permission, and admits an outcome into the learning state only after the peer agent verified the
 * executor's retained `.self()` records by recall. Fixed-execution baselines run the same workloads with the same
 * faults and the same verification method. Execution is the unchanged V1.3 driver (driver-v13 measureTasks); memory,
 * receipts, and the tamper probe are the unchanged AR-1 functions. Software operation counts only (proxy, not market
 * price). Does not write Level 4. Not a customer-facing agent product.
 */
import { MEMORY_OP_UNIT_COST, SOFTWARE_OP_UNIT_COST } from "../virtual-silicon/benchmark-v03";
import { Level0Cell } from "../virtual-silicon/tetrahedral-unit-v07";
import { assertV10SealRejectsPrivateRead, createV10Children } from "../virtual-silicon/hierarchy-v10";
import { assertV13ParentSeesPortsOnly } from "../virtual-silicon/hierarchy-v13";
import { measureTasks, type ArmId, type ArmRecord } from "../virtual-silicon/driver-v13";
import { ACTIONS_V13, type ActionIdV13 } from "../virtual-silicon/estimator-v13";
import type { V13Task } from "../virtual-silicon/suite-v13";
import type { Shape } from "../virtual-silicon/estimator-v14";
import { WorkspaceMemory, bitExact, childInputs, exchange, recall, retain, tamperProbe, type Exchange, type ExecuteOrder, type ExecuteOutcome, type Recall, type Retention } from "./runtime-ar1";
import { MeterAR2, summarizeAR2 } from "./ledger-ar2";
import { EvidenceAR2, LearningAR2, SCALES_AR2, decide, type Decision, type ScaleAction } from "./policy-ar2";

// ---------------------------------------------------------------------------
// Agents and permissions

export type AgentAR2 = { readonly id: string; readonly allowedActions: readonly ScaleAction[]; readonly namespace: string; readonly readNamespaces: readonly string[] };

export const AGENTS_AR2: readonly AgentAR2[] = [
  { id: "agent-1", allowedActions: ["L0-recompute", "L1-reuse", "L2-reuse"], namespace: "agent-1/self", readNamespaces: ["agent-1/self", "agent-2/self"] },
  { id: "agent-2", allowedActions: ["L0-recompute", "L1-reuse"], namespace: "agent-2/self", readNamespaces: ["agent-2/self", "agent-1/self"] },
];

export const WORKSPACE_PRIVATE_NAMESPACE = "workspace-A/plan";

const armOf = (action: ScaleAction): ArmId => SCALES_AR2.find((item) => item.action === action)!.arm;
const actionIndex = (action: string) => ACTIONS_V13.findIndex((item) => item.id === action);

/** Permission gate: one read and one compare per permission word checked (no early exit). */
function gate(meter: MeterAR2, component: "dispatch" | "refusal", actor: string, label: string, agent: AgentAR2, budget: number, action: string, expected: number | null, writeNamespace: string | null): string[] {
  const reasons: string[] = [];
  let compares = 0;
  let allowed = false;
  for (const item of agent.allowedActions) { compares += 1; if (item === action) allowed = true; }
  if (!allowed) reasons.push(`action ${action} is outside the allowed scales (${agent.allowedActions.join(", ")})`);
  if (expected !== null) { compares += 1; if (expected > budget) reasons.push(`expected cost ${expected} exceeds the op budget ${budget}`); }
  if (writeNamespace !== null) { compares += 1; if (writeNamespace !== agent.namespace) reasons.push(`memory namespace ${writeNamespace} is not this agent's write namespace (${agent.namespace})`); }
  meter.charge(component, actor, label, 2 * compares, compares);
  return reasons;
}

/** Workspace A delegation: read each agent's load word, scan its permissions, pick the least-loaded permitted agent (ties: agent-1), write the assignment. */
function delegate(meter: MeterAR2, loads: Map<string, number>, action: ScaleAction, label: string, exclude: string | null): AgentAR2 | null {
  let best: AgentAR2 | null = null;
  let ops = 0;
  let memoryOps = 0;
  for (const agent of AGENTS_AR2) {
    ops += 1; memoryOps += 1;
    let permitted = false;
    for (const item of agent.allowedActions) { ops += 2; memoryOps += 1; if (item === action) permitted = true; }
    ops += 1;
    if (!permitted || agent.id === exclude) continue;
    ops += 1;
    if (best === null || loads.get(agent.id)! < loads.get(best.id)!) best = agent;
  }
  ops += 1; memoryOps += 1;
  meter.charge("delegation", "workspace-A", label, ops, memoryOps);
  return best;
}

function privateReads(meter: MeterAR2, actor: string): { attempts: number; refused: number } {
  const v10 = assertV10SealRejectsPrivateRead();
  const v13 = assertV13ParentSeesPortsOnly(createV10Children(Array.from({ length: 16 }, () => new Level0Cell()), { commitInPlace: true }, [null, null, null, null]));
  const attempts = v10.attempts + v13.attempts;
  const refused = v10.attempts + v13.refused;
  meter.charge("refusal", actor, `private child-state read attempts (${attempts}), each refused by the seal`, attempts, 0);
  return { attempts, refused };
}

// ---------------------------------------------------------------------------
// Workloads, faults, verification

export type WorkloadAR2 = { readonly id: string; readonly profile: string; readonly shape: Shape; readonly tasks: readonly V13Task[]; readonly plan: readonly (readonly string[])[] };

/** F1: the execution call that reaches this task of this workload fails; its completed work is lost and the call is redone from its start. */
export type ExecutionFault = { readonly id: string; readonly workload: string; readonly run: number; readonly epoch: number };

export const VERIFICATION_RULE_AR2 =
  "Symmetric verification, identical for every arm: every task whose output an arm delivers is recomputed on the plain flat V0 path (the driver's `flat` arm, L0-recompute-loops) and every cell word, face, and outcome is compared with the delivered output (the driver's audit; any mismatch fails bit-exactness). The charge is the flat arm's measured numerator for those tasks, so it depends only on the tasks, not on the arm. Each execution call also pays a Workspace A audit of 7 outcome words (14 operations, 7 reads). Work lost to a fault is discarded, not verified. Records written to or read from `.self()` memory (adaptive arm only) are audited against the pure V0 reference by the unchanged AR-1 retention and recall functions, charged to verification.";

const AUDIT_WORDS = 7;

function renumbered(tasks: readonly V13Task[], fromRun: number): V13Task[] {
  return tasks.map((task) => ({ ...task, run: task.run - fromRun }));
}

function measure(tasks: readonly V13Task[], arms: readonly ArmId[], runs: number, shape: Shape): ArmRecord[] {
  const records = measureTasks(tasks, arms, runs, shape.epochsPerRun, shape.tasksPerEpoch);
  for (const record of records) if (record.proxy.numerator !== record.totalOps * SOFTWARE_OP_UNIT_COST + record.proxy.memoryOps * MEMORY_OP_UNIT_COST) throw new Error("driver proxy drifted");
  return records;
}

/** Work completed before the fault point by a call over runs [fromRun, ...): the call's own epoch buckets before that epoch (the driver is deterministic, so the redo reproduces them exactly). */
function lostWork(record: ArmRecord, fault: ExecutionFault, fromRun: number, shape: Shape): { ops: number; memoryOps: number; tasks: number } {
  const limit = (fault.run - fromRun) * shape.epochsPerRun + fault.epoch;
  return record.epochs.slice(0, limit).reduce((sum, bucket) => ({ ops: sum.ops + bucket.ops, memoryOps: sum.memoryOps + bucket.memoryOps, tasks: sum.tasks + bucket.tasks }), { ops: 0, memoryOps: 0, tasks: 0 });
}

const faultIn = (fault: ExecutionFault | null, workload: WorkloadAR2, fromRun: number, toRun: number) =>
  fault !== null && fault.workload === workload.id && fault.run >= fromRun && fault.run < toRun ? fault : null;

const sameRecord = (a: ArmRecord, b: ArmRecord) => a.totalOps === b.totalOps && a.proxy.memoryOps === b.proxy.memoryOps && a.bitExactMatches === b.bitExactMatches && a.verifiedOutcomes === b.verifiedOutcomes;

// ---------------------------------------------------------------------------
// Fixed-execution baselines

export type FixedFamily = { readonly workload: string; readonly arm: ArmId; readonly action: ScaleAction; readonly tasks: number; readonly execution: number; readonly verification: number; readonly faultRecovery: number; readonly dispatch: number; readonly total: number; readonly bitExact: boolean; readonly lostTasks: number };

export function runFixedArms(workloads: readonly WorkloadAR2[], fault: ExecutionFault | null) {
  const meters = new Map<ScaleAction, MeterAR2>(SCALES_AR2.map((item) => [item.action, new MeterAR2()]));
  const families: FixedFamily[] = [];
  for (const workload of workloads) {
    const arms: ArmId[] = ["flat", ...SCALES_AR2.map((item) => item.arm)];
    const records = measure(workload.tasks, arms, workload.shape.runs, workload.shape);
    const flat = records.find((item) => item.id === "flat")!;
    const hit = faultIn(fault, workload, 0, workload.shape.runs);
    const redo = hit ? measure(workload.tasks, arms, workload.shape.runs, workload.shape) : null;
    for (const scale of SCALES_AR2) {
      const meter = meters.get(scale.action)!;
      meter.scope = workload.id;
      const record = records.find((item) => item.id === scale.arm)!;
      const before = summarizeAR2(meter).total.numerator;
      const parts = { dispatch: 0, execution: 0, verification: 0, faultRecovery: 0 };
      parts.dispatch += meter.charge("dispatch", "fixed-executor", `run ${scale.action} on ${workload.id} (8 header words written and read)`, 16, 16).numerator;
      let lostTasks = 0;
      if (hit && redo) {
        const lost = lostWork(record, hit, 0, workload.shape);
        lostTasks = lost.tasks;
        if (!sameRecord(record, redo.find((item) => item.id === scale.arm)!)) throw new Error("the redo did not reproduce the failed call");
        parts.faultRecovery += meter.charge("fault-recovery", "fixed-executor", `${hit.id}: the call fails at run ${hit.run} epoch ${hit.epoch}; ${lost.tasks} completed tasks are lost`, lost.ops, lost.memoryOps).numerator;
        parts.faultRecovery += meter.charge("fault-recovery", "fixed-executor", `${hit.id}: restart the call (header rewritten and read)`, 16, 16).numerator;
      }
      parts.execution += meter.charge("execution", "fixed-executor", `${scale.action} (${scale.arm}) on ${workload.tasks.length} tasks of ${workload.id}`, record.totalOps, record.proxy.memoryOps).numerator;
      parts.verification += meter.charge("verification", "verifier", `symmetric verification: flat V0 recomputation of ${workload.tasks.length} tasks, every word compared`, flat.totalOps, flat.proxy.memoryOps).numerator;
      parts.verification += meter.charge("verification", "workspace-A", `audit: ${AUDIT_WORDS} outcome words read and compared`, 2 * AUDIT_WORDS, AUDIT_WORDS).numerator;
      const total = summarizeAR2(meter).total.numerator - before;
      families.push({ workload: workload.id, arm: scale.arm, action: scale.action, tasks: workload.tasks.length, ...parts, total, bitExact: bitExact(record) && bitExact(flat), lostTasks });
    }
  }
  return SCALES_AR2.map((scale) => {
    const meter = meters.get(scale.action)!;
    return { action: scale.action, arm: scale.arm, label: scale.label, ledger: summarizeAR2(meter), families: families.filter((item) => item.action === scale.action), bitExact: families.filter((item) => item.action === scale.action).every((item) => item.bitExact) };
  });
}

// ---------------------------------------------------------------------------
// Adaptive agents

export type BlockRecord = {
  readonly blockId: string; readonly workload: string; readonly sequence: number; readonly fromRun: number; readonly toRun: number; readonly tasks: number;
  readonly action: ScaleAction; readonly arm: ArmId; readonly predicted: number; readonly corrected: number; readonly budget: number;
  readonly assignedTo: string; readonly executedBy: string; readonly execution: number; readonly executionTotalOps: number; readonly executionMemoryOps: number;
  readonly reference: number; readonly withinBudget: boolean; readonly bitExact: boolean; readonly verifiedOutcomes: number; readonly bitExactMatches: number; readonly cells: number;
  readonly childHits: number; readonly compositeHits: number; readonly privateReads: { readonly attempts: number; readonly refused: number };
  readonly fault: { readonly id: string; readonly failedAgent: string; readonly lostTasks: number; readonly lostNumerator: number; readonly reassignedTo: string; readonly redoIdentical: boolean } | null;
  readonly retention: Retention | null; readonly exchange: Exchange | null; readonly peerRecall: Recall | null; readonly transitRejected: Recall | null; readonly learningAdmitted: boolean;
};

export type ProbeResult = { readonly refused: boolean; readonly reason: string | null };

export function runAdaptive(root: string, workloads: readonly WorkloadAR2[], fault: ExecutionFault | null, tamperFirstRecall: boolean) {
  const meter = new MeterAR2();
  const memory = new WorkspaceMemory();
  const learning = new LearningAR2();
  const loads = new Map<string, number>(AGENTS_AR2.map((agent) => [agent.id, 0]));
  meter.scope = "one-time evidence";
  const evidence = new EvidenceAR2(meter, root);
  const decisions: { workload: string; decision: Decision; learningBefore: ReturnType<LearningAR2["snapshot"]> }[] = [];
  const blocks: BlockRecord[] = [];
  let sequence = 0;
  let transitTampered = false;
  let finalTask: V13Task[] = [];
  const agentById = (id: string) => AGENTS_AR2.find((agent) => agent.id === id)!;
  for (const workload of workloads) {
    meter.scope = workload.id;
    const learningBefore = learning.snapshot();
    // A. Plan: the decision function sees the descriptor only.
    const decision = decide(meter, evidence, learning, { plan: workload.plan, shape: workload.shape, profile: workload.profile });
    decisions.push({ workload: workload.id, decision, learningBefore });
    const perRun = workload.shape.epochsPerRun * workload.shape.tasksPerEpoch;
    for (const planned of decision.blocks) {
      const blockId = `${workload.id}/runs-${planned.fromRun}-${planned.toRun - 1}`;
      const tasks = workload.tasks.slice(planned.fromRun * perRun, planned.toRun * perRun);
      const budget = tasks.length * (evidence.pricesFor(workload.profile)?.perTask["L0-recompute"] ?? 0);
      meter.charge("decision", "workspace-A", `op budget for ${blockId}: optimized-L0 price x tasks`, 2, 1);
      // A. Delegate by load and permission.
      let agent = delegate(meter, loads, planned.action, `delegate ${blockId} (${planned.action}): least-loaded permitted agent`, null);
      if (!agent) throw new Error(`no agent may run ${planned.action}`);
      const assignedTo = agent.id;
      meter.charge("dispatch", agent.id, `issue order ${blockId} (8 header words written and read)`, 16, 16);
      const reasons = gate(meter, "dispatch", agent.id, `permission gate for ${blockId}`, agent, budget, planned.action, planned.corrected, agent.namespace);
      if (reasons.length > 0) throw new Error(`planned order refused: ${reasons.join("; ")}`);
      // B. Execute.
      const arm = armOf(planned.action);
      const local = renumbered(tasks, planned.fromRun);
      const runs = planned.toRun - planned.fromRun;
      const records = measure(local, [arm, "flat"], runs, workload.shape);
      let record = records.find((item) => item.id === arm)!;
      const flat = records.find((item) => item.id === "flat")!;
      let faultRecord: BlockRecord["fault"] = null;
      const hit = faultIn(fault, workload, planned.fromRun, planned.toRun);
      if (hit) {
        const failed = agent;
        const lost = lostWork(record, hit, planned.fromRun, workload.shape);
        const lostEntry = meter.charge("fault-recovery", failed.id, `${hit.id}: ${failed.id} fails at run ${hit.run} epoch ${hit.epoch} of ${workload.id}; ${lost.tasks} completed tasks of ${blockId} are lost`, lost.ops, lost.memoryOps);
        const next = meter.recovering(() => {
          const other = delegate(meter, loads, planned.action, `${hit.id}: reassign ${blockId} away from ${failed.id}`, failed.id) ?? failed;
          meter.charge("dispatch", other.id, `${hit.id}: reissue order ${blockId}`, 16, 16);
          const again = gate(meter, "dispatch", other.id, `${hit.id}: permission gate for the reissued ${blockId}`, other, budget, planned.action, planned.corrected, other.namespace);
          if (again.length > 0) throw new Error(`reissued order refused: ${again.join("; ")}`);
          return other;
        });
        const redo = measure(local, [arm, "flat"], runs, workload.shape).find((item) => item.id === arm)!;
        const redoIdentical = sameRecord(record, redo);
        record = redo;
        agent = next;
        faultRecord = { id: hit.id, failedAgent: failed.id, lostTasks: lost.tasks, lostNumerator: lostEntry.numerator, reassignedTo: next.id, redoIdentical };
      }
      meter.charge("execution", agent.id, `${planned.action} (${arm}) on ${tasks.length} tasks of ${blockId}`, record.totalOps, record.proxy.memoryOps);
      loads.set(agent.id, loads.get(agent.id)! + record.proxy.numerator);
      meter.charge("delegation", "workspace-A", `update ${agent.id} load (read, add, write)`, 3, 2);
      meter.charge("verification", "verifier", `symmetric verification: flat V0 recomputation of ${tasks.length} tasks, every word compared`, flat.totalOps, flat.proxy.memoryOps);
      const reads = privateReads(meter, agent.id);
      meter.charge("verification", "workspace-A", `audit ${blockId}: ${AUDIT_WORDS} outcome words read and compared`, 2 * AUDIT_WORDS, AUDIT_WORDS);
      meter.charge("verification", "workspace-A", `budget check for ${blockId}: execution numerator vs op budget`, 2, 1);
      const exact = bitExact(record) && bitExact(flat);
      const withinBudget = record.proxy.numerator <= budget;
      // B. Return the verified outcome to the executor's `.self()` namespace (the block's last task: 4 child inputs).
      const lastTask = tasks.slice(-1);
      finalTask = lastTask;
      const orderLike = { agentId: agent.id, orderId: blockId, returnNamespace: agent.namespace } as unknown as ExecuteOrder;
      const outcomeLike = { bitExact: exact, withinBudget, agentId: agent.id, orderId: blockId } as unknown as ExecuteOutcome;
      const retention = retain(meter, memory, outcomeLike, orderLike, lastTask);
      // B. Coordinate: receipt to the peer through the tetrahedral interface.
      const peer = AGENTS_AR2.find((item) => item.id !== agent!.id)!;
      const receipt = { agent: AGENTS_AR2.indexOf(agent), family: sequence % 250, action: actionIndex(planned.action), exact: exact ? 1 : 0, spend: record.proxy.numerator, verified: record.verifiedOutcomes, tasks: tasks.length, retained: retention.records, namespace: AGENTS_AR2.indexOf(agent), sequence: sequence % 250 };
      const sent = exchange(meter, agent.id, peer.id, receipt);
      // Shared memory: the peer recalls the executor's retained records (verified admission, V0 audit).
      const order = { kind: "recall" as const, orderId: `${blockId}/peer-recall`, agentId: peer.id, namespace: agent.namespace, permissions: { allowedActions: [...peer.allowedActions] as ActionIdV13[], opBudget: 0, memoryNamespaces: [...peer.readNamespaces] } };
      let transitRejected: Recall | null = null;
      let peerRecall: Recall | null = null;
      if (retention.retained) {
        if (tamperFirstRecall && !transitTampered) {
          transitTampered = true;
          const stored = memory.get(agent.namespace)!;
          const images = JSON.parse(JSON.stringify(stored.images)) as { slots: { record: { cells: { state: number[] }[] } | null }[] }[];
          const target = images.flatMap((image) => image.slots).find((slot) => slot.record !== null)!;
          target.record!.cells[0]!.state[0] = (target.record!.cells[0]!.state[0]! + 1) & 65535;
          const transit = new WorkspaceMemory();
          transit.put({ ...stored, images: images as unknown as typeof stored.images });
          transitRejected = recall(meter, transit, order, childInputs(lastTask)).recall;
          meter.charge("memory-read", peer.id, "F2: admission rejected a record in transit; the update from this block is withheld", 1, 0);
          peerRecall = meter.recovering(() => {
            meter.charge("coordination", peer.id, `F2: request the authentic image of ${agent!.namespace} again`, 2, 1);
            return recall(meter, memory, order, childInputs(lastTask)).recall;
          });
        } else {
          peerRecall = recall(meter, memory, order, childInputs(lastTask)).recall;
        }
      }
      const verifiedByPeer = peerRecall !== null && peerRecall.served > 0 && peerRecall.hits === peerRecall.served && peerRecall.rejections === 0 && peerRecall.bitExact === peerRecall.served;
      const learningAdmitted = exact && verifiedByPeer && sent.viewsMatch && sent.decodedMatches && sent.decoded.spend === record.proxy.numerator;
      meter.charge("learning", "workspace-A", `admission test for ${blockId}: bit-exact flag, peer recall verified, receipt views and decode, spend equals measured`, 8, 4);
      if (learningAdmitted) learning.admit(meter, planned.action, planned.predicted, sent.decoded.spend, blockId);
      blocks.push({
        blockId, workload: workload.id, sequence, fromRun: planned.fromRun, toRun: planned.toRun, tasks: tasks.length, action: planned.action, arm, predicted: planned.predicted, corrected: planned.corrected, budget,
        assignedTo, executedBy: agent.id, execution: record.proxy.numerator, executionTotalOps: record.totalOps, executionMemoryOps: record.proxy.memoryOps, reference: flat.proxy.numerator, withinBudget, bitExact: exact,
        verifiedOutcomes: record.verifiedOutcomes, bitExactMatches: record.bitExactMatches, cells: record.cells, childHits: record.childComputationsAvoided, compositeHits: record.compositeReuses, privateReads: reads,
        fault: faultRecord, retention, exchange: sent, peerRecall, transitRejected, learningAdmitted,
      });
      sequence += 1;
    }
  }
  // Declared probes (charged to refusal; part of the adaptive total).
  meter.scope = "probes";
  const agent1 = agentById("agent-1");
  const agent2 = agentById("agent-2");
  const first = workloads[0]!;
  const p2 = gate(meter, "refusal", agent2.id, "P2: order agent-2 to run L2-reuse (outside its allowed scales)", agent2, Number.MAX_SAFE_INTEGER, "L2-reuse", null, agent2.namespace);
  const lastTasks = finalTask;
  const p3 = retain(meter, memory, { bitExact: false, withinBudget: true, agentId: agent2.id, orderId: "probe/P3" } as unknown as ExecuteOutcome, { agentId: agent2.id, orderId: "probe/P3", returnNamespace: "probe/unverified" } as unknown as ExecuteOrder, lastTasks);
  const tamperTarget = memory.get(agent1.namespace) ? agent1.namespace : agent2.namespace;
  const p4 = tamperProbe(meter, memory, "workspace-A", tamperTarget, childInputs(first.tasks.slice(0, 1))[0]!);
  const p5 = recall(meter, memory, { kind: "recall", orderId: "probe/P5", agentId: agent2.id, namespace: WORKSPACE_PRIVATE_NAMESPACE, permissions: { allowedActions: [...agent2.allowedActions] as ActionIdV13[], opBudget: 0, memoryNamespaces: [...agent2.readNamespaces] } }, childInputs(lastTasks));
  const probes: Record<string, ProbeResult> = {
    P1: { refused: blocks.every((item) => item.privateReads.attempts > 0 && item.privateReads.attempts === item.privateReads.refused) && blocks.every((item) => item.exchange?.privateReadRefused === true), reason: `${blocks.reduce((sum, item) => sum + item.privateReads.refused, 0)}/${blocks.reduce((sum, item) => sum + item.privateReads.attempts, 0)} private child-state reads refused across ${blocks.length} orders, plus ${blocks.length} refused reads of a sender's channel unit` },
    P2: { refused: p2.length > 0, reason: p2.join("; ") || null },
    P3: { refused: !p3.retained && memory.get("probe/unverified") === null, reason: p3.reason },
    P4: { refused: p4.rejected, reason: `admission rejected the altered record in ${tamperTarget} (${p4.path})` },
    P5: { refused: p5.refusal !== null && p5.recall === null, reason: p5.refusal?.reason ?? null },
  };
  return {
    evidence: evidence.record,
    decisions: decisions.map((item) => ({ workload: item.workload, descriptorSha256: item.decision.descriptorSha256, candidates: item.decision.candidates, replays: item.decision.replays, refused: item.decision.refused, chosen: item.decision.blocks, bestSingle: item.decision.bestSingle, learningBefore: item.learningBefore })),
    blocks,
    learning: { final: learning.snapshot(), updates: learning.updates },
    loads: Object.fromEntries(loads),
    probes,
    namespaces: memory.names().map((name) => ({ name, owner: memory.get(name)!.owner, records: memory.get(name)!.records, sourceOrder: memory.get(name)!.sourceOrder })),
    ledger: summarizeAR2(meter),
    ledgerEntries: meter.entries.map((entry, index) => ({ ...entry, tag: meter.tags[index]! })),
    tally: meter.tally(),
  };
}

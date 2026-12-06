/**
 * AR-4 multi-agent runtime: the AR-3a multi-agent system (runtime-ar3a.ts, unchanged and immutable) copied with the AR-4
 * changes, each declared in the preregistration:
 *  1. Streamed slots: Workspace A sees only the header; the cold scale comes from the prior (policy-ar4) or, in the learning
 *     arm, from the plan observed in an earlier verified repeat (shared/observations/<k>). Planned slots are AR-3a.
 *  2. Bounded assignments: every order carries a spend bound (exact cold plans: prediction + D; prior: largest template
 *     price + D; warm: the policy-ar4 bound). Workspace A monitors every epoch return; the first epoch over the bound stops
 *     the order (refused, counted, discarded work charged), and the block is reallocated and redone at optimized L0.
 *  3. Supervision charges: per epoch return, per order return; reallocation charges for bound refusals and F1 moves.
 *  4. The AR-3 cross-repeat recurrence probe and shared-experience copy are retired in BOTH arms (AR-3 and AR-3a measured
 *     0 decision revisions from it; its price is the largest coordination item of AR-3a). Warm prices use the expected
 *     cost over both recurrence classes instead; AR-3a summaries are written after every admitted warm block.
 *  5. Probes P1-P8 as AR-3a plus P9 (learning admission); F2 is now a tampered observation in transit.
 * The learning-disabled control is this function with learning false (no observation, no belief update), all else equal.
 * Software operation counts only (proxy, not market price). Does not write Level 4. Not a customer-facing agent product.
 */
import { MEMORY_OP_UNIT_COST, SOFTWARE_OP_UNIT_COST } from "../virtual-silicon/benchmark-v03";
import { Level0Cell } from "../virtual-silicon/tetrahedral-unit-v07";
import { assertV10SealRejectsPrivateRead, createV10Children } from "../virtual-silicon/hierarchy-v10";
import { assertV13ParentSeesPortsOnly } from "../virtual-silicon/hierarchy-v13";
import { measureTasks, type ArmId, type ArmRecord } from "../virtual-silicon/driver-v13";
import { ACTIONS_V13, type ActionIdV13 } from "../virtual-silicon/estimator-v13";
import type { V13Task } from "../virtual-silicon/suite-v13";
import type { Shape } from "../virtual-silicon/estimator-v14";
import { sha256Text, stableJson } from "../hash";
import { WorkspaceMemory, bitExact, childInputs, exchange, recall, retain, tamperProbe, type Exchange, type ExecuteOrder, type ExecuteOutcome, type Retention } from "./runtime-ar1";
import { AGENTS_AR2, WORKSPACE_PRIVATE_NAMESPACE, runFixedArms, type AgentAR2, type ExecutionFault, type WorkloadAR2 } from "./runtime-ar2";
import { MeterAR2 } from "./ledger-ar2";
import { EvidenceAR2, LearningAR2, SCALES_AR2, decide, type Decision, type ScaleAction } from "./policy-ar2";
import { MeterAR3, summarizeAR3 } from "./ledger-ar3";
import { allocate, planAR2, recordWords, reselect, type MemoryScale, type PlannedAR2 } from "./policy-ar3";
import { allocationGate, type FaultAR3 } from "./runtime-ar3";
import { SUMMARY_READ_COST_AR3A, SUMMARY_WRITE_COST_AR3A, SUMMARY_WORDS_AR3A, classOf, decodeSummary, encodeSummary, withEntry, type SummaryEntries } from "./policy-ar3a";
import { MeterAR4, summarizeAR4 } from "./ledger-ar4";
import { BOUND_D_AR4, OBSERVATION_HEADER_WORDS, decodeObservationAR4, encodeObservationAR4, observationReadCost, observationWriteCost, priceWarmAR4, priorDecisionAR4, reconstructCost, reconstructPlanAR4, type PriorDecisionAR4, type WarmPriceAR4 } from "./policy-ar4";
import { symbolicPlanOf, type Positions } from "./suite-ar4";

// ---------------------------------------------------------------------------
// Namespaces (AR-3a plus shared/prior/* and shared/observations/*)


export type NamespaceRule = { readonly pattern: string; readonly writers: readonly string[]; readonly readers: readonly string[]; readonly admission: string };

export const NAMESPACE_RULES_AR4: readonly NamespaceRule[] = [
  { pattern: "agent-1/self", writers: ["agent-1"], readers: ["agent-1", "agent-2"], admission: "AR-1 retention: the outcome must be bit-exact and within budget; every retained child is audited against the pure V0 reference before the store is persisted" },
  { pattern: "agent-2/self", writers: ["agent-2"], readers: ["agent-2", "agent-1"], admission: "AR-1 retention: the outcome must be bit-exact and within budget; every retained child is audited against the pure V0 reference before the store is persisted" },
  { pattern: "agent-1/warm/*", writers: ["agent-1"], readers: ["agent-1"], admission: "the agent's own driver memory, persisted at a run end of a bit-exact call; private to the agent (no other reader, so it never moves between agents)" },
  { pattern: "agent-2/warm/*", writers: ["agent-2"], readers: ["agent-2"], admission: "the agent's own driver memory, persisted at a run end of a bit-exact call; private to the agent (no other reader, so it never moves between agents)" },
  { pattern: "shared/experience/*", writers: ["workspace-A"], readers: ["agent-1", "agent-2", "workspace-A"], admission: "copied by Workspace A only, from an executor's .self() namespace whose AR-1 retention passed its V0 audit, after Workspace A's admission gate (bit-exact block, receipt decoded with matching views, decoded spend equal to the measured execution); a tampered or unverified record is rejected at read by the store's gates and the V0 audit" },
  { pattern: "shared/plans/*", writers: ["workspace-A"], readers: ["workspace-A", "agent-1", "agent-2"], admission: "a decision record is written only after every block of its plan was bit-exact and its measured execution equalled its prediction" },
  { pattern: "shared/warm-summary/*", writers: ["workspace-A"], readers: ["workspace-A"], admission: "AR-3a: written by Workspace A only, after a warm block was bit-exact, its receipt decoded with matching views, the decoded spend equal to the measured execution, and its input transition measured; every read recomputes the two Fletcher check words and rejects a record that does not match" },
  { pattern: "shared/prior/*", writers: ["workspace-A"], readers: ["workspace-A"], admission: "AR-4: the prior decision for a streamed header, written by Workspace A once after it was computed from the declared template prior (no outcome involved)" },
  { pattern: "shared/observations/*", writers: ["workspace-A"], readers: ["workspace-A"], admission: "AR-4: an observed plan, written by Workspace A only after every block of the slot's repeat was bit-exact under the symmetric flat recompute, its receipts decoded with matching views, and the decoded spend equal to the measured spend; checksummed (two check words), so an altered record is rejected on read" },
  { pattern: WORKSPACE_PRIVATE_NAMESPACE, writers: ["workspace-A"], readers: ["workspace-A"], admission: "Workspace A's private planning state; no agent may read or write it" },
];

const matches = (pattern: string, name: string) => (pattern.endsWith("/*") ? name.startsWith(pattern.slice(0, -1)) && name.length > pattern.length - 1 : name === pattern);

/** Namespace gate: scan the rule list (1 read + 1 compare per rule), then the matching rule's actor list (1 read + 1 compare per entry). */
export function namespaceGateAR4(meter: MeterAR3, component: "dispatch" | "memory-read" | "memory-write" | "refusal", actor: string, mode: "read" | "write", name: string, label: string): string | null {
  let compares = 0;
  let found: NamespaceRule | null = null;
  for (const rule of NAMESPACE_RULES_AR4) { compares += 1; if (found === null && matches(rule.pattern, name)) found = rule; }
  let reason: string | null = null;
  if (found === null) reason = `namespace ${name} is not declared`;
  else {
    const list = mode === "read" ? found.readers : found.writers;
    let allowed = false;
    for (const item of list) { compares += 1; if (item === actor) allowed = true; }
    if (!allowed) reason = `${actor} may not ${mode} ${name} (${mode === "read" ? "readers" : "writers"}: ${list.join(", ")})`;
  }
  meter.charge(component, actor, label, 2 * compares, compares);
  return reason;
}

// ---------------------------------------------------------------------------
// AR-2 runtime helpers (copied verbatim from runtime-ar2.ts, where they are not exported)

const armOf = (action: ScaleAction): ArmId => SCALES_AR2.find((item) => item.action === action)!.arm;
const actionIndex = (action: string) => ACTIONS_V13.findIndex((item) => item.id === action);

function gate(meter: MeterAR3, component: "dispatch" | "refusal", actor: string, label: string, agent: AgentAR2, budget: number, action: string, expected: number | null, writeNamespace: string | null): string[] {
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

function delegate(meter: MeterAR3, agents: readonly AgentAR2[], loads: Map<string, number>, action: ScaleAction, label: string, exclude: string | null): AgentAR2 | null {
  let best: AgentAR2 | null = null;
  let ops = 0;
  let memoryOps = 0;
  for (const agent of agents) {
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

function privateReads(meter: MeterAR3, actor: string): { attempts: number; refused: number } {
  const v10 = assertV10SealRejectsPrivateRead();
  const v13 = assertV13ParentSeesPortsOnly(createV10Children(Array.from({ length: 16 }, () => new Level0Cell()), { commitInPlace: true }, [null, null, null, null]));
  const attempts = v10.attempts + v13.attempts;
  const refused = v10.attempts + v13.refused;
  meter.charge("refusal", actor, `private child-state read attempts (${attempts}), each refused by the seal`, attempts, 0);
  return { attempts, refused };
}

const AUDIT_WORDS = 7;

function renumbered(tasks: readonly V13Task[], offset: number): V13Task[] {
  return tasks.map((task) => ({ ...task, run: task.run - offset }));
}

function measure(tasks: readonly V13Task[], arms: readonly ArmId[], runs: number, shape: Shape): ArmRecord[] {
  const records = measureTasks(tasks, arms, runs, shape.epochsPerRun, shape.tasksPerEpoch);
  for (const record of records) if (record.proxy.numerator !== record.totalOps * SOFTWARE_OP_UNIT_COST + record.proxy.memoryOps * MEMORY_OP_UNIT_COST) throw new Error("driver proxy drifted");
  return records;
}

const sameRecord = (a: ArmRecord, b: ArmRecord) => a.totalOps === b.totalOps && a.proxy.memoryOps === b.proxy.memoryOps && a.bitExactMatches === b.bitExactMatches && a.verifiedOutcomes === b.verifiedOutcomes;

/** Ops and memory ops of a record's run buckets [fromRun, runs). */
function runSlice(record: ArmRecord, fromRun: number): { ops: number; memoryOps: number; tasks: number } {
  return record.runs.slice(fromRun).reduce((sum, bucket) => ({ ops: sum.ops + bucket.ops, memoryOps: sum.memoryOps + bucket.memoryOps, tasks: sum.tasks + bucket.tasks }), { ops: 0, memoryOps: 0, tasks: 0 });
}

/** Work completed before the fault point, from the call's epoch buckets, starting at the block's first epoch in the call. */
function lostWork(record: ArmRecord, startEpoch: number, faultEpochInCall: number): { ops: number; memoryOps: number; tasks: number } {
  return record.epochs.slice(startEpoch, faultEpochInCall).reduce((sum, bucket) => ({ ops: sum.ops + bucket.ops, memoryOps: sum.memoryOps + bucket.memoryOps, tasks: sum.tasks + bucket.tasks }), { ops: 0, memoryOps: 0, tasks: 0 });
}

// ---------------------------------------------------------------------------
// Workloads

const faultFor = (fault: FaultAR3 | null, repeat: number, position: number, fromRun: number, toRun: number) =>
  fault !== null && fault.repeat === repeat && fault.position === position && fault.run >= fromRun && fault.run < toRun ? fault : null;


// ---------------------------------------------------------------------------
// Workloads and records

/** One slot of the AR-4 sequence. `plans[r]` is the true plan of repeat r+1: Workspace A reads it only when `streamed` is false; the baselines always get it. */
export type SlotWorkloadAR4 = { readonly position: number; readonly id: string; readonly profile: string; readonly shape: Shape; readonly streamed: boolean; readonly plans: readonly (readonly (readonly string[])[])[]; readonly repeats: readonly (readonly V13Task[])[] };

export type BeliefAR4 = { readonly source: "prior" } | { readonly source: "observed"; readonly observedAt: number; readonly planSha256: string; readonly distinct: readonly number[] };

export const beliefText = (belief: BeliefAR4 | null): string => (belief === null ? "none (planned slot: the plan is visible)" : belief.source === "prior" ? "prior (template expected cost)" : `observed plan of repeat ${belief.observedAt} (${belief.distinct.join("/")} distinct inputs per position, sha ${belief.planSha256.slice(0, 12)})`);

export type SlotDecisionAR4 = {
  readonly repeat: number; readonly position: number; readonly slot: string; readonly streamed: boolean; readonly belief: BeliefAR4 | null;
  readonly planSource: "AR-2 policy" | "decision record" | "prior" | "prior record"; readonly descriptorSha256: string; readonly replays: number;
  readonly cold: { readonly blocks: readonly { fromRun: number; toRun: number; action: ScaleAction; corrected: number; bound: number }[]; readonly cost: number };
  readonly prior: { readonly expected: Readonly<Record<string, number>>; readonly perTemplate: readonly Readonly<Record<string, number>>[]; readonly bound: number } | null;
  readonly warm: { readonly holder: string; readonly scale: MemoryScale; readonly predicted: number; readonly bound: number; readonly source: "summary" | "window"; readonly hypotheses: number } | null;
  readonly chosen: "warm" | "cold";
  /** The executed choice before any bound refusal: "warm:<scale>" or the cold block actions joined by "+". */
  readonly choice: string;
};

export type BlockRecordAR4 = {
  readonly blockId: string; readonly repeat: number; readonly position: number; readonly slot: string; readonly fromRun: number; readonly toRun: number; readonly tasks: number;
  readonly plannedAction: ScaleAction; readonly action: ScaleAction; readonly arm: ArmId; readonly warm: boolean; readonly predicted: number; readonly bound: number; readonly assignedTo: string; readonly executedBy: string;
  readonly execution: number; readonly executionTotalOps: number; readonly executionMemoryOps: number; readonly reference: number; readonly overrun: number; readonly bitExact: boolean;
  readonly verifiedOutcomes: number; readonly bitExactMatches: number; readonly cells: number; readonly privateReads: { readonly attempts: number; readonly refused: number };
  readonly fault: { readonly id: string; readonly failedAgent: string; readonly lostTasks: number; readonly lostNumerator: number; readonly reassignedTo: string; readonly redoIdentical: boolean } | null;
  readonly cut: { readonly epoch: number; readonly spentAtCut: number; readonly lostTasks: number; readonly lostNumerator: number; readonly cutAgent: string; readonly reassignedTo: string } | null;
  readonly monitoredEpochs: number; readonly exchange: Exchange | null; readonly retention: Retention | null;
  readonly allocation: { readonly before: number; readonly transfer: number; readonly refusedToL0: boolean };
};

export type ObservationEventAR4 = { readonly repeat: number; readonly position: number; readonly slot: string; readonly admitted: boolean; readonly reason: string; readonly planSha256: string | null; readonly distinct: readonly number[] | null; readonly words: number; readonly beliefBefore: string; readonly beliefAfter: string };
export type SupervisionEventAR4 = { readonly repeat: number; readonly slot: string; readonly blockId: string; readonly kind: "bound-refusal" | "fault-reassignment" | "allocation-transfer" | "allocation-refusal"; readonly detail: string };
export type SummaryWriteAR4 = { readonly repeat: number; readonly position: number; readonly slot: string; readonly kind: "entry" | "clear"; readonly scale: MemoryScale | null; readonly measured: number | null };

type Chain = { readonly holder: AgentAR2; readonly scale: MemoryScale; readonly arm: ArmId; readonly runs: number; readonly tasks: readonly V13Task[]; readonly record: ArmRecord };

const numeratorOf = (ops: number, memoryOps: number) => ops * SOFTWARE_OP_UNIT_COST + memoryOps * MEMORY_OP_UNIT_COST;

function assertPlanMatchesDecide(evidence: EvidenceAR2, learning: LearningAR2, descriptor: Parameters<typeof decide>[3]): void {
  const a = new MeterAR2();
  const sealed = decide(a, evidence, learning, descriptor);
  const b = new MeterAR2();
  const copy = planAR2(b, evidence, learning, descriptor, SCALES_AR2.map((item) => item.action));
  if (stableJson(sealed) !== stableJson(copy.decision) || stableJson(a.entries) !== stableJson(b.entries)) throw new Error("planAR2 drifted from the sealed AR-2 decide");
}

export type RunOptionsAR4 = { readonly learning: boolean; readonly tamperFirstObservation: boolean; readonly tamperFirstSummary: boolean; readonly templates: readonly Positions[] };

// ---------------------------------------------------------------------------
// The AR-4 multi-agent system (learning arm: learning true; learning-disabled control: learning false)

export function runMultiAgentAR4(root: string, slots: readonly SlotWorkloadAR4[], repeats: number, fault: FaultAR3 | null, options: RunOptionsAR4) {
  const meter = new MeterAR4();
  const memory = new WorkspaceMemory();
  const learningAR2 = new LearningAR2();
  const loads = new Map<string, number>(AGENTS_AR2.map((agent) => [agent.id, 0]));
  meter.scope = "one-time evidence";
  const evidence = new EvidenceAR2(meter as unknown as MeterAR2, root);
  const allScales = SCALES_AR2.map((item) => item.action);
  const records = new Map<number, { planned: PlannedAR2; canonical: string; words: number }>();
  const priorRecords = new Map<string, { prior: PriorDecisionAR4; name: string; words: number }>();
  const observations = new Map<number, { words: number[]; repeat: number; planSha256: string; distinct: number[] }>();
  const beliefs = new Map<number, BeliefAR4>();
  const chains = new Map<number, Chain>();
  const blocks: BlockRecordAR4[] = [];
  const decisions: SlotDecisionAR4[] = [];
  const observationEvents: ObservationEventAR4[] = [];
  const supervision: SupervisionEventAR4[] = [];
  const summaries = new Map<number, number[]>();
  const summaryEntries = new Map<number, SummaryEntries>();
  const summaryWrites: SummaryWriteAR4[] = [];
  const allocations: { repeat: number; envelope: number; allocation: Record<string, number>; remaining: Record<string, number>; transfers: number; refusedToL0: number; boundRefusals: number }[] = [];
  let summaryTampered = false;
  let f3Rejected = false;
  let f3Site: string | null = null;
  let observationTampered = false;
  let f2Rejected = false;
  let f2Site: string | null = null;
  let sequence = 0;
  let lastTasks: V13Task[] = [];
  const agentById = (id: string) => AGENTS_AR2.find((agent) => agent.id === id)!;

  const readSummary = (k: number, label: string): SummaryEntries | null => {
    const stored = summaries.get(k);
    const name = `shared/warm-summary/${k}`;
    if (!stored) {
      meter.charge("decision", "workspace-A", `${label}: presence check for ${name} (absent)`, 1, 1);
      return null;
    }
    const refused = namespaceGateAR4(meter, "memory-read", "workspace-A", "read", name, `namespace gate: Workspace A reads ${name}`);
    if (refused) throw new Error(refused);
    if (options.tamperFirstSummary && !summaryTampered) {
      summaryTampered = true;
      f3Site = label;
      const transit = stored.map((word, index) => (index === 3 ? (word + 1) % 65536 : word));
      meter.charge("pricing-summary", "workspace-A", `F3: read the copy of ${name} in transit (${SUMMARY_WORDS_AR3A} words) and recompute its check words`, SUMMARY_READ_COST_AR3A.totalOps, SUMMARY_READ_COST_AR3A.memoryOps);
      if (decodeSummary(transit) !== null) throw new Error("F3: an altered summary passed its check words");
      f3Rejected = true;
      meter.charge("refusal", "workspace-A", `F3: check words do not match: the copy of ${name} is rejected`, 1, 0);
      return meter.recovering(() => {
        meter.charge("coordination", "workspace-A", `F3: request the authentic ${name} again`, 2, 1);
        meter.charge("pricing-summary", "workspace-A", `F3: read ${name} again and recompute its check words`, SUMMARY_READ_COST_AR3A.totalOps, SUMMARY_READ_COST_AR3A.memoryOps);
        return decodeSummary(stored)?.entries ?? null;
      });
    }
    meter.charge("pricing-summary", "workspace-A", `read ${name} (${SUMMARY_WORDS_AR3A} words) and recompute its check words`, SUMMARY_READ_COST_AR3A.totalOps, SUMMARY_READ_COST_AR3A.memoryOps);
    const decoded = decodeSummary(stored);
    if (!decoded) meter.charge("refusal", "workspace-A", `${name}: check words do not match: rejected`, 1, 0);
    return decoded?.entries ?? null;
  };
  const clearSummary = (k: number, repeat: number, slotId: string, why: string) => {
    if (!summaries.has(k)) return;
    const name = `shared/warm-summary/${k}`;
    const refused = namespaceGateAR4(meter, "memory-write", "workspace-A", "write", name, `namespace gate: Workspace A clears ${name}`);
    if (refused) throw new Error(refused);
    meter.charge("pricing-summary", "workspace-A", `clear ${name} (${why}): ${SUMMARY_WORDS_AR3A} words written`, SUMMARY_WRITE_COST_AR3A.totalOps, SUMMARY_WRITE_COST_AR3A.memoryOps);
    summaries.delete(k);
    summaryEntries.delete(k);
    summaryWrites.push({ repeat, position: k, slot: slotId, kind: "clear", scale: null, measured: null });
  };
  const readObservation = (k: number, label: string): { slot: number; repeat: number; plan: string[][] } | null => {
    const stored = observations.get(k)!;
    const name = `shared/observations/${k}`;
    const refused = namespaceGateAR4(meter, "memory-read", "workspace-A", "read", name, `namespace gate: Workspace A reads ${name}`);
    if (refused) throw new Error(refused);
    const cost = observationReadCost(stored.words.length);
    if (options.tamperFirstObservation && !observationTampered) {
      observationTampered = true;
      f2Site = label;
      const transit = stored.words.map((word, index) => (index === OBSERVATION_HEADER_WORDS + 1 ? word + 1 : word));
      meter.charge("memory-read", "workspace-A", `F2: read the copy of ${name} in transit (${stored.words.length} words) and recompute its check words`, cost.totalOps, cost.memoryOps);
      if (decodeObservationAR4(transit) !== null) throw new Error("F2: an altered observation passed its check words");
      f2Rejected = true;
      meter.charge("refusal", "workspace-A", `F2: check words do not match: the copy of ${name} is rejected; no belief is formed from it`, 1, 0);
      return meter.recovering(() => {
        meter.charge("coordination", "workspace-A", `F2: request the authentic ${name} again`, 2, 1);
        meter.charge("memory-read", "workspace-A", `F2: read ${name} again and recompute its check words`, cost.totalOps, cost.memoryOps);
        return decodeObservationAR4(stored.words);
      });
    }
    meter.charge("memory-read", "workspace-A", `read ${name} (${stored.words.length} words) and recompute its check words`, cost.totalOps, cost.memoryOps);
    const decoded = decodeObservationAR4(stored.words);
    if (!decoded) meter.charge("refusal", "workspace-A", `${name}: check words do not match: rejected`, 1, 0);
    return decoded;
  };

  for (let repeat = 1; repeat <= repeats; repeat += 1) {
    meter.scope = `q${repeat}/allocation`;
    const { envelope, allocation } = allocate(meter, slots.map((slot) => ({ tasks: slot.repeats[repeat - 1]!.length, price: evidence.pricesFor(slot.profile)?.perTask["L0-recompute"] ?? 0 })), repeat);
    const initial = Object.fromEntries(allocation);
    let transfers = 0;
    let refusedToL0 = 0;
    let boundRefusals = 0;
    for (const slot of slots) {
      const k = slot.position;
      const label = `q${repeat}/${slot.id}`;
      meter.scope = label;
      const tasksAll = slot.repeats[repeat - 1]!;
      const perRun = slot.shape.epochsPerRun * slot.shape.tasksPerEpoch;
      const l0Price = evidence.pricesFor(slot.profile)?.perTask["L0-recompute"] ?? 0;
      // A. Belief and cold plan.
      let belief: BeliefAR4 | null = null;
      let visiblePlan: readonly (readonly string[])[] | null = slot.streamed ? null : slot.plans[repeat - 1]!;
      if (slot.streamed) {
        belief = { source: "prior" };
        if (options.learning) {
          if (observations.has(k)) {
            const decoded = readObservation(k, label);
            if (decoded) {
              const held = observations.get(k)!;
              visiblePlan = decoded.plan;
              belief = { source: "observed", observedAt: decoded.repeat, planSha256: held.planSha256, distinct: held.distinct };
              meter.charge("learning", "workspace-A", `${label}: take the observed plan of repeat ${decoded.repeat} as the belief (4 belief words read)`, 4, 4);
            }
          } else meter.charge("learning", "workspace-A", `${label}: presence check for shared/observations/${k} (absent: the prior holds)`, 1, 1);
        }
      }
      let cold: Decision;
      let planned: PlannedAR2 | null = null;
      let planSource: SlotDecisionAR4["planSource"] = "AR-2 policy";
      let priorUsed: PriorDecisionAR4 | null = null;
      let descriptor: { plan: readonly (readonly string[])[]; shape: Shape; profile: string } | null = null;
      let canonical = "";
      let descriptorSha256: string;
      if (visiblePlan === null) {
        const headerKey = stableJson({ shape: slot.shape, profile: slot.profile });
        const name = `shared/prior/${slot.shape.runs}x${slot.shape.epochsPerRun}x${slot.shape.tasksPerEpoch}-${slot.profile}`;
        const held = priorRecords.get(headerKey);
        if (held) {
          const refused = namespaceGateAR4(meter, "memory-read", "workspace-A", "read", name, `namespace gate: read ${name}`);
          if (refused) throw new Error(refused);
          meter.charge("memory-read", "workspace-A", `read the prior record ${name} (${held.words} words)`, held.words, held.words);
          meter.charge("decision", "workspace-A", "compare the header with the prior record (4 words: 2 reads + 1 compare each)", 12, 8);
          priorUsed = held.prior;
          planSource = "prior record";
        } else {
          priorUsed = priorDecisionAR4(meter, evidence, learningAR2, { shape: slot.shape, profile: slot.profile }, options.templates, allScales);
          const words = 4 + Object.keys(priorUsed.expected).length + 2;
          const refused = namespaceGateAR4(meter, "memory-write", "workspace-A", "write", name, `namespace gate: write ${name}`);
          if (refused) throw new Error(refused);
          meter.charge("memory-write", "workspace-A", `write the prior record ${name} (${words} words: header, expected cost per scale, choice, bound)`, words, words);
          priorRecords.set(headerKey, { prior: priorUsed, name, words });
          planSource = "prior";
        }
        cold = priorUsed.decision;
        descriptorSha256 = cold.descriptorSha256;
      } else {
        descriptor = { plan: visiblePlan, shape: slot.shape, profile: slot.profile };
        canonical = stableJson(descriptor);
        descriptorSha256 = sha256Text(canonical);
        const record = records.get(k);
        if (record) {
          const refused = namespaceGateAR4(meter, "memory-read", "workspace-A", "read", `shared/plans/${k}`, `namespace gate: read shared/plans/${k}`);
          if (refused) throw new Error(refused);
          meter.charge("memory-read", "workspace-A", `read the decision record of slot ${k} (${record.words} words)`, record.words, record.words);
          const words = 5 + 4 * visiblePlan.length;
          meter.charge("decision", "workspace-A", `compare the descriptor with the record word by word (${words} words: 2 reads + 1 compare each)`, 3 * words, 2 * words);
        }
        if (record && record.canonical === canonical) {
          cold = reselect(meter, learningAR2, record.planned, descriptorSha256);
          planSource = "decision record";
          const check = planAR2(new MeterAR3(), evidence, learningAR2, descriptor, allScales);
          if (stableJson(check.decision.blocks) !== stableJson(cold.blocks) || check.decision.best.cost !== cold.best.cost) throw new Error("the re-used decision differs from the AR-2 policy");
        } else {
          assertPlanMatchesDecide(evidence, learningAR2, descriptor);
          planned = planAR2(meter, evidence, learningAR2, descriptor, allScales);
          cold = planned.decision;
        }
      }
      const coldBound = (item: { corrected: number }) => (priorUsed ? priorUsed.bound : item.corrected + BOUND_D_AR4);
      // B. Warm-continuation candidate (AR-3a held memory; expected cost over the belief's hypotheses).
      const chain = chains.get(k) ?? null;
      let warm: (WarmPriceAR4 & { scale: MemoryScale }) | null = null;
      if (chain) {
        const prices = evidence.pricesFor(slot.profile)!;
        const summary = readSummary(k, label);
        const hypotheses = visiblePlan !== null ? [visiblePlan] : options.templates.map((template) => symbolicPlanOf(template, tasksAll.length));
        warm = { ...priceWarmAR4(meter, prices, summary, hypotheses, slot.shape, chain.scale, label), scale: chain.scale };
        meter.charge("decision", "workspace-A", `${label}: compare the warm candidate with the cold plan`, 1, 0);
      }
      const useWarm = warm !== null && warm.predicted < cold.best.cost;
      const plan = useWarm
        ? [{ fromRun: 0, toRun: slot.shape.runs, action: chain!.scale as ScaleAction, predicted: warm!.predicted, bound: warm!.bound, warm: true }]
        : cold.blocks.map((item) => ({ fromRun: item.fromRun, toRun: item.toRun, action: item.action, predicted: item.corrected, bound: coldBound(item), warm: false }));
      decisions.push({ repeat, position: k, slot: slot.id, streamed: slot.streamed, belief, planSource, descriptorSha256, replays: cold.replays,
        cold: { blocks: cold.blocks.map((item) => ({ fromRun: item.fromRun, toRun: item.toRun, action: item.action, corrected: item.corrected, bound: coldBound(item) })), cost: cold.best.cost },
        prior: priorUsed ? { expected: priorUsed.expected, perTemplate: priorUsed.perTemplate, bound: priorUsed.bound } : null,
        warm: chain && warm ? { holder: chain.holder.id, scale: chain.scale, predicted: warm.predicted, bound: warm.bound, source: warm.source, hypotheses: warm.hypotheses } : null,
        chosen: useWarm ? "warm" : "cold", choice: useWarm ? `warm:${chain!.scale}` : cold.blocks.map((item) => item.action).join("+") });
      const singleMemory = plan.length === 1 && plan[0]!.action !== "L0-recompute";
      let allExactAndPredicted = true;
      let allAdmissible = true;
      let anyCut = false;
      for (const planned0 of plan) {
        let action: ScaleAction = planned0.action;
        let predicted = planned0.predicted;
        let bound = planned0.bound;
        const blockId = `${label}/runs-${planned0.fromRun}-${planned0.toRun - 1}`;
        const runs = planned0.toRun - planned0.fromRun;
        const local = renumbered(tasksAll.slice(planned0.fromRun * perRun, planned0.toRun * perRun), planned0.fromRun);
        // C. Delegation: memory affinity for warm blocks, else least-loaded permitted agent.
        let agent: AgentAR2;
        if (planned0.warm) {
          meter.charge("delegation", "workspace-A", `${blockId}: read the holder of slot ${k}'s memory and assign the warm block to it`, 3, 2);
          agent = chain!.holder;
        } else {
          const found = delegate(meter, AGENTS_AR2, loads, action, `delegate ${blockId} (${action}): least-loaded permitted agent`, null);
          if (!found) throw new Error(`no agent may run ${action}`);
          agent = found;
        }
        // D. Allocation gate (AR-3) and the declared per-order bound.
        const before = allocation.get(agent.id)!;
        let transfer = 0;
        let refusedToL0Here = false;
        const admission = allocationGate(meter, allocation, agent.id, predicted, blockId);
        if (admission.outcome === "transfer") { transfer = admission.transfer; transfers += 1; supervision.push({ repeat, slot: slot.id, blockId, kind: "allocation-transfer", detail: `${transfer} moved to ${agent.id}` }); }
        if (admission.outcome === "refuse") {
          refusedToL0 += 1;
          refusedToL0Here = true;
          supervision.push({ repeat, slot: slot.id, blockId, kind: "allocation-refusal", detail: `${action} refused by the allocation gate; optimized L0 instead` });
          action = "L0-recompute";
          predicted = local.length * l0Price;
          bound = predicted + BOUND_D_AR4;
          meter.charge("decision", "workspace-A", `price optimized L0 for ${blockId}`, 2, 1);
          agent = delegate(meter, AGENTS_AR2, loads, action, `delegate ${blockId} (optimized L0 after refusal)`, null)!;
        }
        const assignedTo = agent.id;
        meter.charge("dispatch", agent.id, `issue order ${blockId} (9 header words written and read: the AR-3 header plus the spend bound ${bound})`, 18, 18);
        const reasons = gate(meter, "dispatch", agent.id, `permission and allocation gate for ${blockId}`, agent, allocation.get(agent.id)!, action, predicted, agent.namespace);
        if (reasons.length > 0) throw new Error(`planned order refused: ${reasons.join("; ")}`);
        let warmHere = planned0.warm && action !== "L0-recompute";
        if (warmHere) {
          const refused = namespaceGateAR4(meter, "memory-read", agent.id, "read", `${agent.id}/warm/${k}`, `namespace gate: ${agent.id} reads its own held memory for slot ${k}`);
          if (refused) throw new Error(refused);
        }
        // E. Execute (warm: the same memory lifetime continues; the charge is this repeat's runs only).
        let arm = armOf(action);
        const chainTasks = warmHere ? [...chain!.tasks, ...local.map((task) => ({ ...task, run: task.run + chain!.runs }))] : local;
        const callRuns = warmHere ? chain!.runs + runs : runs;
        let offsetRuns = warmHere ? chain!.runs : 0;
        const run = () => measure(chainTasks, [arm], callRuns, slot.shape)[0]!;
        let rec = run();
        if (warmHere && JSON.stringify(rec.runs.slice(0, chain!.runs)) !== JSON.stringify(chain!.record.runs)) throw new Error("the continued memory lifetime did not reproduce the held runs");
        const flat = measure(local, ["flat"], runs, slot.shape)[0]!;
        let faultRecord: BlockRecordAR4["fault"] = null;
        const hit = faultFor(fault, repeat, k, planned0.fromRun, planned0.toRun);
        if (hit) {
          const failed = agent;
          const startEpoch = offsetRuns * slot.shape.epochsPerRun;
          const lost = lostWork(rec, startEpoch, startEpoch + (hit.run - planned0.fromRun) * slot.shape.epochsPerRun + hit.epoch);
          const lostEntry = meter.charge("fault-recovery", failed.id, `${hit.id}: ${failed.id} fails at run ${hit.run} epoch ${hit.epoch} of ${label}; ${lost.tasks} completed tasks of ${blockId} are lost`, lost.ops, lost.memoryOps);
          const next = meter.recovering(() => {
            const other = warmHere ? failed : (delegate(meter, AGENTS_AR2, loads, action, `${hit.id}: reassign ${blockId} away from ${failed.id}`, failed.id) ?? failed);
            meter.charge("dispatch", other.id, `${hit.id}: reissue order ${blockId}`, 18, 18);
            const again = gate(meter, "dispatch", other.id, `${hit.id}: permission and allocation gate for the reissued ${blockId}`, other, allocation.get(other.id)! + allocation.get(failed.id)!, action, predicted, other.namespace);
            if (again.length > 0) throw new Error(`reissued order refused: ${again.join("; ")}`);
            return other;
          });
          const redo = run();
          const redoIdentical = sameRecord(rec, redo);
          rec = redo;
          if (next.id !== failed.id) {
            meter.recovering(() => meter.charge("reallocation", "workspace-A", `${hit.id}: move ${blockId}'s admitted allocation from ${failed.id} to ${next.id}`, 6, 4));
            const share = Math.min(allocation.get(failed.id)!, predicted);
            allocation.set(failed.id, allocation.get(failed.id)! - share);
            allocation.set(next.id, allocation.get(next.id)! + share);
          }
          supervision.push({ repeat, slot: slot.id, blockId, kind: "fault-reassignment", detail: `${hit.id}: ${failed.id} failed; ${lost.tasks} tasks lost; reassigned to ${next.id}` });
          agent = next;
          faultRecord = { id: hit.id, failedAgent: failed.id, lostTasks: lost.tasks, lostNumerator: lostEntry.numerator, reassignedTo: next.id, redoIdentical };
        }
        // E2. Supervision: every epoch return is compared with the order's bound; the first epoch over it stops the order.
        const epochsInBlock = runs * slot.shape.epochsPerRun;
        const watch = (record: ArmRecord, startEpoch: number): { cutAt: number; spent: number } => {
          let spent = 0;
          for (let e = 0; e < epochsInBlock; e += 1) {
            const bucket = record.epochs[startEpoch + e]!;
            spent += numeratorOf(bucket.ops, bucket.memoryOps);
            if (spent > bound) return { cutAt: e, spent };
          }
          return { cutAt: -1, spent };
        };
        let watched = watch(rec, offsetRuns * slot.shape.epochsPerRun);
        let monitoredEpochs = watched.cutAt < 0 ? epochsInBlock : watched.cutAt + 1;
        meter.charge("supervision", "workspace-A", `monitor ${blockId}: ${monitoredEpochs} epoch returns (cumulative spend word read, compared with the bound ${bound})`, 2 * monitoredEpochs, monitoredEpochs);
        let cutRecord: BlockRecordAR4["cut"] = null;
        if (watched.cutAt >= 0) {
          const cutEpoch = watched.cutAt;
          const spentAtCut = watched.spent;
          anyCut = true;
          boundRefusals += 1;
          const startEpoch = offsetRuns * slot.shape.epochsPerRun;
          const lost = lostWork(rec, startEpoch, startEpoch + watched.cutAt + 1);
          const lostEntry = meter.charge("refusal", agent.id, `bound refusal: ${blockId} stopped after epoch ${cutEpoch} (spend ${spentAtCut} > bound ${bound}); ${lost.tasks} tasks of work discarded`, lost.ops, lost.memoryOps);
          const cutAgent = agent;
          // Reallocation: the whole block is redone at optimized L0 by the least-loaded agent.
          let next = AGENTS_AR2[0]!;
          for (const item of AGENTS_AR2) if (loads.get(item.id)! < loads.get(next.id)!) next = item;
          meter.charge("reallocation", "workspace-A", `reallocate ${blockId}: read ${AGENTS_AR2.length} loads, pick the least-loaded agent for optimized L0`, 3 * AGENTS_AR2.length + 1, AGENTS_AR2.length);
          action = "L0-recompute";
          arm = armOf(action);
          predicted = local.length * l0Price;
          bound = predicted + BOUND_D_AR4;
          meter.charge("reallocation", next.id, `reissue order ${blockId} at optimized L0 (9 header words written and read, bound ${bound})`, 18, 18);
          const again = gate(meter, "dispatch", next.id, `permission and allocation gate for the reallocated ${blockId}`, next, Math.max(allocation.get(next.id)!, 0) + Math.max(allocation.get(cutAgent.id)!, 0) + predicted, action, predicted, next.namespace);
          if (again.length > 0) throw new Error(`reallocated order refused: ${again.join("; ")}`);
          if (next.id !== cutAgent.id) meter.charge("reallocation", "workspace-A", `move ${blockId}'s allocation from ${cutAgent.id} to ${next.id}`, 6, 4);
          supervision.push({ repeat, slot: slot.id, blockId, kind: "bound-refusal", detail: `${planned0.warm ? "warm " : ""}${planned0.action} stopped after epoch ${cutEpoch} (spend ${spentAtCut} > bound ${planned0.bound}); ${lost.tasks} tasks discarded; redone at optimized L0 by ${next.id}` });
          agent = next;
          warmHere = false;
          offsetRuns = 0;
          rec = measure(local, [arm], runs, slot.shape)[0]!;
          watched = watch(rec, 0);
          if (watched.cutAt >= 0) throw new Error("an optimized-L0 redo exceeded its bound");
          monitoredEpochs += epochsInBlock;
          meter.charge("supervision", "workspace-A", `monitor the reallocated ${blockId}: ${epochsInBlock} epoch returns`, 2 * epochsInBlock, epochsInBlock);
          cutRecord = { epoch: cutEpoch, spentAtCut, lostTasks: lost.tasks, lostNumerator: lostEntry.numerator, cutAgent: cutAgent.id, reassignedTo: next.id };
        }
        const part = runSlice(rec, offsetRuns);
        const measured = numeratorOf(part.ops, part.memoryOps);
        if (part.tasks !== local.length) throw new Error("run slice does not cover the block");
        meter.charge("execution", agent.id, `${action} (${arm}${warmHere ? `, held memory continued from ${chain!.runs} run(s)` : ""}) on ${local.length} tasks of ${blockId}`, part.ops, part.memoryOps);
        loads.set(agent.id, loads.get(agent.id)! + measured);
        meter.charge("delegation", "workspace-A", `update ${agent.id} load (read, add, write)`, 3, 2);
        allocation.set(agent.id, allocation.get(agent.id)! - measured);
        meter.charge("allocation", "workspace-A", `debit ${agent.id}'s allocation by the measured numerator (read, subtract, write)`, 3, 2);
        const overrun = Math.max(0, measured - predicted);
        meter.charge("verification", "verifier", `symmetric verification: flat V0 recomputation of ${local.length} tasks, every word compared`, flat.totalOps, flat.proxy.memoryOps);
        const reads = privateReads(meter, agent.id);
        meter.charge("verification", "workspace-A", `audit ${blockId}: ${AUDIT_WORDS} outcome words read and compared`, 2 * AUDIT_WORDS, AUDIT_WORDS);
        meter.charge("verification", "workspace-A", `budget check for ${blockId}: measured numerator vs prediction (overrun ${overrun})`, 2, 1);
        meter.charge("supervision", "workspace-A", `read the return of ${blockId} (status, measured spend, verified count: 3 words) and compare it with the bound`, 4, 3);
        const exact = bitExact(rec) && bitExact(flat);
        if (!exact || measured !== predicted) allExactAndPredicted = false;
        // F. Retention (AR-2 behavior) and receipt to the peer.
        const lastTask = local.slice(-1);
        lastTasks = lastTask;
        const orderLike = { agentId: agent.id, orderId: blockId, returnNamespace: agent.namespace } as unknown as ExecuteOrder;
        const outcomeLike = { bitExact: exact, withinBudget: true, agentId: agent.id, orderId: blockId } as unknown as ExecuteOutcome;
        const retention = retain(meter, memory, outcomeLike, orderLike, lastTask);
        const peer = AGENTS_AR2.find((item) => item.id !== agent.id)!;
        const receipt = { agent: AGENTS_AR2.indexOf(agent), family: k, action: actionIndex(action), exact: exact ? 1 : 0, spend: measured, verified: rec.verifiedOutcomes % 65536, tasks: local.length, retained: retention.records, namespace: AGENTS_AR2.indexOf(agent), sequence: sequence % 250 };
        const sent = exchange(meter, agent.id, peer.id, receipt);
        const admissible = exact && sent.viewsMatch && sent.decodedMatches && sent.decoded.spend === measured;
        if (!admissible) allAdmissible = false;
        // H. Held memory (chain) and the AR-3a warm summary.
        if (singleMemory && action !== "L0-recompute" && exact && !refusedToL0Here) {
          const nextChain: Chain = warmHere
            ? { holder: agent, scale: chain!.scale, arm, runs: chain!.runs + runs, tasks: chainTasks, record: rec }
            : { holder: agent, scale: action as MemoryScale, arm, runs, tasks: local, record: rec };
          if (!warmHere) clearSummary(k, repeat, slot.id, "a new memory lifetime starts");
          const refused = namespaceGateAR4(meter, "memory-write", agent.id, "write", `${agent.id}/warm/${k}`, `namespace gate: ${agent.id} holds its memory for slot ${k}`);
          if (refused) throw new Error(refused);
          meter.charge("delegation", "workspace-A", `record ${agent.id} as the holder of slot ${k}'s memory at ${nextChain.scale} (2 words written)`, 2, 2);
          chains.set(k, nextChain);
          if (warmHere) {
            meter.charge("pricing-summary", "workspace-A", `admission gate for shared/warm-summary/${k}: bit-exact flag, receipt views and decode, decoded spend equals measured`, 8, 4);
            if (admissible) {
              const name = `shared/warm-summary/${k}`;
              const refusedW = namespaceGateAR4(meter, "memory-write", "workspace-A", "write", name, `namespace gate: Workspace A writes ${name}`);
              if (refusedW) throw new Error(refusedW);
              const entries = withEntry(summaryEntries.get(k) ?? null, chain!.scale, classOf("unknown"), measured, repeat);
              summaries.set(k, encodeSummary(k, AGENTS_AR2.indexOf(agent), entries));
              summaryEntries.set(k, entries);
              meter.charge("pricing-summary", "workspace-A", `write ${name}: entry ${chain!.scale} = ${measured} (repeat ${repeat}), check words recomputed, ${SUMMARY_WORDS_AR3A} words written`, SUMMARY_WRITE_COST_AR3A.totalOps, SUMMARY_WRITE_COST_AR3A.memoryOps);
              summaryWrites.push({ repeat, position: k, slot: slot.id, kind: "entry", scale: chain!.scale, measured });
            }
          }
        } else if (chains.has(k)) {
          clearSummary(k, repeat, slot.id, "the held memory is released");
          meter.charge("delegation", "workspace-A", `release the holder record of slot ${k} (the slot did not run as one whole-repeat memory block)`, 2, 2);
          chains.delete(k);
        }
        blocks.push({
          blockId, repeat, position: k, slot: slot.id, fromRun: planned0.fromRun, toRun: planned0.toRun, tasks: local.length, plannedAction: planned0.action, action, arm, warm: warmHere, predicted, bound, assignedTo, executedBy: agent.id,
          execution: measured, executionTotalOps: part.ops, executionMemoryOps: part.memoryOps, reference: flat.proxy.numerator, overrun, bitExact: exact,
          verifiedOutcomes: warmHere ? part.tasks : rec.verifiedOutcomes, bitExactMatches: rec.bitExactMatches, cells: rec.cells, privateReads: reads,
          fault: faultRecord, cut: cutRecord, monitoredEpochs, exchange: sent, retention, allocation: { before, transfer, refusedToL0: refusedToL0Here },
        });
        sequence += 1;
      }
      // I. Decision record (written once, only after a verified, exactly predicted cold plan).
      if (planned && descriptor && !useWarm && allExactAndPredicted && !anyCut) {
        const refused = namespaceGateAR4(meter, "memory-write", "workspace-A", "write", `shared/plans/${k}`, `namespace gate: Workspace A writes shared/plans/${k}`);
        if (refused) throw new Error(refused);
        const words = recordWords(descriptor, planned);
        meter.charge("memory-write", "workspace-A", `write the decision record of slot ${k} (${words} words)`, words, words);
        records.set(k, { planned, canonical, words });
      }
      // J. AR-4 learning: the verified observation of a streamed slot (learning arm only).
      if (slot.streamed && options.learning) {
        const name = `shared/observations/${k}`;
        const beliefBefore = beliefText(beliefs.get(k) ?? { source: "prior" });
        meter.charge("learning", "workspace-A", `admission gate for ${name}: every block bit-exact under the flat recompute, receipts decoded with matching views, decoded spend equals measured`, 8, 4);
        if (allAdmissible) {
          const cost = reconstructCost(tasksAll.length);
          const observed = reconstructPlanAR4(tasksAll);
          meter.charge("learning", "workspace-A", `reconstruct the observed plan of ${label} from ${tasksAll.length} verified task inputs (first-seen numbering per position)`, cost.totalOps, cost.memoryOps);
          const words = encodeObservationAR4(k, repeat, observed);
          const refused = namespaceGateAR4(meter, "memory-write", "workspace-A", "write", name, `namespace gate: Workspace A writes ${name}`);
          if (refused) throw new Error(refused);
          const wcost = observationWriteCost(words.length);
          meter.charge("memory-write", "workspace-A", `write ${name} (${words.length} words, check words computed)`, wcost.totalOps, wcost.memoryOps);
          const distinct = [0, 1, 2, 3].map((position) => new Set(observed.map((keys) => keys[position])).size);
          const planSha256 = sha256Text(stableJson(observed));
          observations.set(k, { words, repeat, planSha256, distinct });
          const after: BeliefAR4 = { source: "observed", observedAt: repeat, planSha256, distinct };
          beliefs.set(k, after);
          meter.charge("learning", "workspace-A", `update the belief of slot ${k}: observed plan of repeat ${repeat} (4 belief words written)`, 4, 4);
          observationEvents.push({ repeat, position: k, slot: slot.id, admitted: true, reason: "every block verified and admitted", planSha256, distinct, words: words.length, beliefBefore, beliefAfter: beliefText(after) });
        } else {
          meter.charge("refusal", "workspace-A", `${name}: admission refused (a block was not verified); the belief is unchanged`, 1, 0);
          observationEvents.push({ repeat, position: k, slot: slot.id, admitted: false, reason: "a block of the repeat was not verified", planSha256: null, distinct: null, words: 0, beliefBefore, beliefAfter: beliefBefore });
        }
      }
    }
    allocations.push({ repeat, envelope, allocation: initial, remaining: Object.fromEntries(allocation), transfers, refusedToL0, boundRefusals });
  }
  // Declared probes (charged to refusal; part of every multi-agent total).
  meter.scope = "probes";
  const agent1 = agentById("agent-1");
  const agent2 = agentById("agent-2");
  const p2 = [
    namespaceGateAR4(meter, "refusal", agent2.id, "write", agent1.namespace, "P2: agent-2 writes agent-1/self"),
    namespaceGateAR4(meter, "refusal", agent1.id, "write", "shared/experience/0", "P2: agent-1 writes a shared experience record directly"),
  ];
  const p3recall = recall(meter, memory, { kind: "recall", orderId: "probe/P3", agentId: agent2.id, namespace: WORKSPACE_PRIVATE_NAMESPACE, permissions: { allowedActions: [...agent2.allowedActions] as ActionIdV13[], opBudget: 0, memoryNamespaces: [agent2.namespace, agent1.namespace] } }, childInputs(lastTasks));
  const p3 = [namespaceGateAR4(meter, "refusal", agent2.id, "read", `${agent1.id}/warm/0`, "P3: agent-2 reads agent-1's held memory"), namespaceGateAR4(meter, "refusal", agent2.id, "read", WORKSPACE_PRIVATE_NAMESPACE, "P3: agent-2 reads Workspace A's private plan")];
  meter.charge("memory-write", "workspace-A", "P4: admission gate for an outcome that is not bit-exact", 8, 4);
  const p4retain = retain(meter, memory, { bitExact: false, withinBudget: true, agentId: agent2.id, orderId: "probe/P4" } as unknown as ExecuteOutcome, { agentId: agent2.id, orderId: "probe/P4", returnNamespace: "probe/unverified" } as unknown as ExecuteOrder, lastTasks);
  meter.charge("refusal", "workspace-A", "P4: admission refused (not bit-exact): nothing written to shared memory", 1, 0);
  const agent1Block = [...blocks].reverse().find((item) => item.executedBy === agent1.id && item.retention?.retained) ?? null;
  const agent1Tasks = agent1Block ? slots[agent1Block.position]!.repeats[agent1Block.repeat - 1]!.slice(agent1Block.toRun * slots[agent1Block.position]!.shape.epochsPerRun * slots[agent1Block.position]!.shape.tasksPerEpoch - 1, agent1Block.toRun * slots[agent1Block.position]!.shape.epochsPerRun * slots[agent1Block.position]!.shape.tasksPerEpoch) : lastTasks;
  const p5 = tamperProbe(meter, memory, "workspace-A", agent1.namespace, childInputs(agent1Tasks)[0]!);
  const p8Slot = [...summaries.keys()].sort((a, b) => a - b)[0] ?? null;
  let p8Words: number[];
  if (p8Slot !== null) p8Words = summaries.get(p8Slot)!;
  else {
    p8Words = encodeSummary(0, 0, withEntry(null, "L1-reuse", "same", 1, 1));
    meter.charge("pricing-summary", "workspace-A", "P8: no summary was written in the run; encode a probe record off the store", SUMMARY_WRITE_COST_AR3A.totalOps, SUMMARY_WRITE_COST_AR3A.memoryOps);
  }
  const p8Altered = p8Words.map((word, index) => (index === 5 ? (word + 1) % 65536 : word));
  meter.charge("pricing-summary", "workspace-A", `P8: read an altered copy of shared/warm-summary/${p8Slot ?? "probe"} (one data word changed) and recompute its check words`, SUMMARY_READ_COST_AR3A.totalOps, SUMMARY_READ_COST_AR3A.memoryOps);
  const p8Tampered = decodeSummary(p8Altered) === null;
  meter.charge("refusal", "workspace-A", "P8: the altered summary is rejected (check words do not match)", 1, 0);
  const p8Before = stableJson([...summaries]);
  meter.charge("pricing-summary", "workspace-A", "P8: admission gate for a summary entry from a block that is not bit-exact", 8, 4);
  const p8Unverified = stableJson([...summaries]) === p8Before;
  meter.charge("refusal", "workspace-A", "P8: admission refused (not bit-exact): nothing written to shared/warm-summary", 1, 0);
  const p8Gate = [
    namespaceGateAR4(meter, "refusal", "agent-1", "write", `shared/warm-summary/${p8Slot ?? 0}`, "P8: agent-1 writes a warm summary directly"),
    namespaceGateAR4(meter, "refusal", "agent-2", "read", `shared/warm-summary/${p8Slot ?? 0}`, "P8: agent-2 reads a warm summary"),
  ];
  // P9 (AR-4): learning admission. A tampered observation is rejected; an unverified outcome never updates a belief; no agent may write or read observations.
  const p9Slot = [...observations.keys()].sort((a, b) => a - b)[0] ?? null;
  let p9Words: number[];
  if (p9Slot !== null) p9Words = observations.get(p9Slot)!.words;
  else {
    p9Words = encodeObservationAR4(0, 0, [["o0", "o0", "o0", "o0"]]);
    meter.charge("memory-write", "workspace-A", "P9: no observation was written in the run (learning disabled or none admitted); encode a probe record off the store", 2 * p9Words.length, p9Words.length);
  }
  const p9Altered = p9Words.map((word, index) => (index === OBSERVATION_HEADER_WORDS + 2 ? word + 1 : word));
  const p9Read = observationReadCost(p9Words.length);
  meter.charge("memory-read", "workspace-A", `P9: read an altered copy of shared/observations/${p9Slot ?? "probe"} (one plan word changed) and recompute its check words`, p9Read.totalOps, p9Read.memoryOps);
  const p9Tampered = decodeObservationAR4(p9Altered) === null;
  meter.charge("refusal", "workspace-A", "P9: the altered observation is rejected (check words do not match); no belief update", 1, 0);
  const p9Before = stableJson([...beliefs]);
  meter.charge("learning", "workspace-A", "P9: admission gate for an observation from a block that is not bit-exact (unverified outcome)", 8, 4);
  const p9Unverified = stableJson([...beliefs]) === p9Before;
  meter.charge("refusal", "workspace-A", "P9: admission refused (not verified): no observation written, no belief changed", 1, 0);
  const p9Gate = [
    namespaceGateAR4(meter, "refusal", "agent-1", "write", `shared/observations/${p9Slot ?? 0}`, "P9: agent-1 writes an observation directly"),
    namespaceGateAR4(meter, "refusal", "agent-2", "read", `shared/observations/${p9Slot ?? 0}`, "P9: agent-2 reads an observation"),
  ];
  const lastRemaining = allocations.at(-1)!.remaining;
  const p6Allocation = new Map<string, number>(AGENTS_AR2.map((agent) => [agent.id, lastRemaining[agent.id]!]));
  const p6Expected = Math.max(0, lastRemaining["agent-1"]!) + Math.max(0, lastRemaining["agent-2"]!) + 1;
  const p6 = allocationGate(meter, p6Allocation, agent1.id, p6Expected, "P6: order above the combined remaining allocation of the last repeat");
  const p7 = gate(meter, "refusal", agent2.id, "P7: order agent-2 to run L2-reuse (outside its allowed scales)", agent2, Number.MAX_SAFE_INTEGER, "L2-reuse", null, agent2.namespace);
  const probes = {
    P1: { refused: blocks.every((item) => item.privateReads.attempts > 0 && item.privateReads.attempts === item.privateReads.refused) && blocks.every((item) => item.exchange?.privateReadRefused === true), reason: `${blocks.reduce((sum, item) => sum + item.privateReads.refused, 0)}/${blocks.reduce((sum, item) => sum + item.privateReads.attempts, 0)} private child-state reads refused across ${blocks.length} orders, plus ${blocks.length} refused reads of a sender's channel unit` },
    P2: { refused: p2.every((item) => item !== null), reason: p2.join("; ") },
    P3: { refused: p3recall.refusal !== null && p3recall.recall === null && p3.every((item) => item !== null), reason: [p3recall.refusal?.reason ?? "", ...p3].join("; ") },
    P4: { refused: !p4retain.retained && memory.get("probe/unverified") === null, reason: `admission gate refused the unverified outcome; AR-1 retention: ${p4retain.reason}` },
    P5: { refused: p5.rejected, reason: `the store rejected the altered record in ${agent1.namespace} (${p5.path})` },
    P6: { refused: p6.outcome === "refuse" && stableJson([...p6Allocation]) === stableJson(Object.entries(lastRemaining)), reason: `prediction ${p6Expected} exceeds the combined remaining allocation of the last repeat` },
    P7: { refused: p7.length > 0, reason: p7.join("; ") },
    P8: { refused: p8Tampered && p8Unverified && p8Gate.every((item) => item !== null), reason: [`altered summary rejected by its check words: ${p8Tampered}`, `unverified entry refused at admission, store unchanged: ${p8Unverified}`, ...p8Gate].join("; ") },
    P9: { refused: p9Tampered && p9Unverified && p9Gate.every((item) => item !== null), reason: [`altered observation rejected by its check words: ${p9Tampered}`, `unverified outcome refused at learning admission, beliefs unchanged: ${p9Unverified}`, ...p9Gate].join("; ") },
  };
  return {
    learning: options.learning,
    f2: { injected: observationTampered, site: f2Site, rejected: f2Rejected },
    f3: { injected: summaryTampered, site: f3Site, rejected: f3Rejected },
    summaryWrites, observationEvents, supervision,
    beliefs: [...beliefs].map(([position, belief]) => ({ position, belief })),
    evidence: evidence.record, blocks, decisions, allocations, probes,
    loads: Object.fromEntries(loads),
    namespaces: memory.names().map((name) => ({ name, owner: memory.get(name)!.owner, records: memory.get(name)!.records, sourceOrder: memory.get(name)!.sourceOrder })),
    ledger: summarizeAR4(meter, repeats),
    ledgerEntries: meter.entries.map((entry, index) => ({ ...entry, tag: meter.tags[index]! })),
  };
}

// ---------------------------------------------------------------------------
// Baselines B1 / B2: the AR-3 runSingleAgent (the sealed AR-2 policy as a single agent), copied verbatim with one change:
// the descriptor plan is the slot's TRUE plan for that repeat (b-stream-regime changes structure at repeat 4). The
// baselines therefore see every plan, including the streamed ones (oracle-informed; stronger than the AR-4 runtime there).

export type SingleBlockAR4 = { readonly blockId: string; readonly repeat: number; readonly position: number; readonly slot: string; readonly action: ScaleAction; readonly tasks: number; readonly predicted: number; readonly execution: number; readonly bitExact: boolean; readonly fault: { readonly lostTasks: number; readonly redoIdentical: boolean } | null };

export function runSingleAgentAR4(root: string, slots: readonly SlotWorkloadAR4[], repeats: number, fault: FaultAR3 | null, agent: AgentAR2) {
  const meter = new MeterAR3();
  const memory = new WorkspaceMemory();
  const learning = new LearningAR2();
  const loads = new Map<string, number>([[agent.id, 0]]);
  meter.scope = "one-time evidence";
  const evidence = new EvidenceAR2(meter as unknown as MeterAR2, root);
  const full = agent.allowedActions.length === SCALES_AR2.length;
  const blocks: SingleBlockAR4[] = [];
  const decisions: { repeat: number; position: number; slot: string; blocks: { fromRun: number; toRun: number; action: ScaleAction }[] }[] = [];
  for (let repeat = 1; repeat <= repeats; repeat += 1) {
    for (const slot of slots) {
      const k = slot.position;
      const label = `q${repeat}/${slot.id}`;
      meter.scope = label;
      const tasksAll = slot.repeats[repeat - 1]!;
      const descriptor = { plan: slot.plans[repeat - 1]!, shape: slot.shape, profile: slot.profile };
      const decision = full ? decide(meter as unknown as MeterAR2, evidence, learning, descriptor) : planAR2(meter, evidence, learning, descriptor, agent.allowedActions).decision;
      decisions.push({ repeat, position: k, slot: slot.id, blocks: decision.blocks.map((item) => ({ fromRun: item.fromRun, toRun: item.toRun, action: item.action })) });
      const perRun = slot.shape.epochsPerRun * slot.shape.tasksPerEpoch;
      for (const planned of decision.blocks) {
        const blockId = `${label}/runs-${planned.fromRun}-${planned.toRun - 1}`;
        const tasks = tasksAll.slice(planned.fromRun * perRun, planned.toRun * perRun);
        const budget = tasks.length * (evidence.pricesFor(slot.profile)?.perTask["L0-recompute"] ?? 0);
        meter.charge("decision", "workspace-A", `op budget for ${blockId}: optimized-L0 price x tasks`, 2, 1);
        const chosen = delegate(meter, [agent], loads, planned.action, `delegate ${blockId} (${planned.action}): the only agent`, null);
        if (!chosen) throw new Error(`${agent.id} may not run ${planned.action}`);
        meter.charge("dispatch", agent.id, `issue order ${blockId} (8 header words written and read)`, 16, 16);
        const reasons = gate(meter, "dispatch", agent.id, `permission gate for ${blockId}`, agent, budget, planned.action, planned.corrected, agent.namespace);
        if (reasons.length > 0) throw new Error(`planned order refused: ${reasons.join("; ")}`);
        const arm = armOf(planned.action);
        const local = renumbered(tasks, planned.fromRun);
        const runs = planned.toRun - planned.fromRun;
        const records = measure(local, [arm, "flat"], runs, slot.shape);
        let record = records.find((item) => item.id === arm)!;
        const flat = records.find((item) => item.id === "flat")!;
        let faultRecord: SingleBlockAR4["fault"] = null;
        const hit = faultFor(fault, repeat, k, planned.fromRun, planned.toRun);
        if (hit) {
          const lost = lostWork(record, 0, (hit.run - planned.fromRun) * slot.shape.epochsPerRun + hit.epoch);
          meter.charge("fault-recovery", agent.id, `${hit.id}: ${agent.id} fails at run ${hit.run} epoch ${hit.epoch} of ${label}; ${lost.tasks} completed tasks of ${blockId} are lost`, lost.ops, lost.memoryOps);
          meter.recovering(() => {
            const other = delegate(meter, [agent], loads, planned.action, `${hit.id}: reassign ${blockId} away from ${agent.id}`, agent.id) ?? agent;
            meter.charge("dispatch", other.id, `${hit.id}: reissue order ${blockId}`, 16, 16);
            const again = gate(meter, "dispatch", other.id, `${hit.id}: permission gate for the reissued ${blockId}`, other, budget, planned.action, planned.corrected, other.namespace);
            if (again.length > 0) throw new Error(`reissued order refused: ${again.join("; ")}`);
          });
          const redo = measure(local, [arm, "flat"], runs, slot.shape).find((item) => item.id === arm)!;
          faultRecord = { lostTasks: lost.tasks, redoIdentical: sameRecord(record, redo) };
          record = redo;
        }
        meter.charge("execution", agent.id, `${planned.action} (${arm}) on ${tasks.length} tasks of ${blockId}`, record.totalOps, record.proxy.memoryOps);
        loads.set(agent.id, loads.get(agent.id)! + record.proxy.numerator);
        meter.charge("delegation", "workspace-A", `update ${agent.id} load (read, add, write)`, 3, 2);
        meter.charge("verification", "verifier", `symmetric verification: flat V0 recomputation of ${tasks.length} tasks, every word compared`, flat.totalOps, flat.proxy.memoryOps);
        privateReads(meter, agent.id);
        meter.charge("verification", "workspace-A", `audit ${blockId}: ${AUDIT_WORDS} outcome words read and compared`, 2 * AUDIT_WORDS, AUDIT_WORDS);
        meter.charge("verification", "workspace-A", `budget check for ${blockId}: execution numerator vs op budget`, 2, 1);
        const exact = bitExact(record) && bitExact(flat);
        const withinBudget = record.proxy.numerator <= budget;
        const orderLike = { agentId: agent.id, orderId: blockId, returnNamespace: agent.namespace } as unknown as ExecuteOrder;
        const outcomeLike = { bitExact: exact, withinBudget, agentId: agent.id, orderId: blockId } as unknown as ExecuteOutcome;
        retain(meter, memory, outcomeLike, orderLike, tasks.slice(-1));
        meter.charge("learning", "workspace-A", `admission test for ${blockId}: bit-exact flag, peer recall verified (no peer: never admitted), receipt views and decode, spend equals measured`, 8, 4);
        blocks.push({ blockId, repeat, position: k, slot: slot.id, action: planned.action, tasks: tasks.length, predicted: planned.predicted, execution: record.proxy.numerator, bitExact: exact, fault: faultRecord });
      }
    }
  }
  return { agent: agent.id, allowedActions: [...agent.allowedActions], blocks, decisions, ledger: summarizeAR3(meter, repeats), ledgerEntries: meter.entries.map((entry, index) => ({ ...entry, tag: meter.tags[index]! })) };
}

// ---------------------------------------------------------------------------
// Fixed arms (AR-2 runFixedArms, unchanged) on the repeated sequence, with each repeat's true plan

export function runFixedOnSequenceAR4(slots: readonly SlotWorkloadAR4[], repeats: number, fault: FaultAR3 | null) {
  const workloads: WorkloadAR2[] = [];
  for (let repeat = 1; repeat <= repeats; repeat += 1) for (const slot of slots) workloads.push({ id: `q${repeat}/${slot.id}`, profile: slot.profile, shape: slot.shape, tasks: slot.repeats[repeat - 1]!, plan: slot.plans[repeat - 1]! });
  const f: ExecutionFault | null = fault ? { id: fault.id, workload: `q${fault.repeat}/${slots[fault.position]!.id}`, run: fault.run, epoch: fault.epoch } : null;
  return runFixedArms(workloads, f);
}

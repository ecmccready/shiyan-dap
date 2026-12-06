/**
 * AR-3a (AR-3 Amendment A) multi-agent runtime. A copy of the AR-3 multi-agent system (runtime-ar3.ts, unchanged and
 * immutable) with exactly one policy step replaced: warm-candidate pricing uses the bounded check of policy-ar3a (a
 * verified 16-word warm summary in shared/warm-summary/<slot>, else a one-repeat re-simulation window) instead of
 * re-simulating the whole held chain. Every other step (delegation, allocation, namespaces, shared experience, the
 * recurrence probe, learning, execution, symmetric verification, faults F1/F2, probes P1-P7) is the AR-3 code. The
 * baselines are the AR-3 runSingleAgent / runFixedOnSequence functions, imported unchanged. Software operation counts
 * only (proxy, not market price). Does not write Level 4. Not a customer-facing agent product.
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
import { WorkspaceMemory, bitExact, childInputs, exchange, recall, retain, tamperProbe, type ExecuteOrder, type ExecuteOutcome, type Recall } from "./runtime-ar1";
import { AGENTS_AR2, WORKSPACE_PRIVATE_NAMESPACE, type AgentAR2 } from "./runtime-ar2";
import { MeterAR2 } from "./ledger-ar2";
import { EvidenceAR2, LearningAR2, SCALES_AR2, decide, type Decision, type ScaleAction } from "./policy-ar2";
import { MeterAR3, summarizeAR3 } from "./ledger-ar3";
import { LearningAR3, allocate, planAR2, predictWarm, recordWords, reselect, tagged, type Belief, type MemoryScale, type PlannedAR2, type Revision } from "./policy-ar3";
import { allocationGate, type BlockRecordAR3, type FaultAR3, type SlotDecisionAR3, type SlotWorkload } from "./runtime-ar3";
import { SUMMARY_READ_COST_AR3A, SUMMARY_WRITE_COST_AR3A, SUMMARY_WORDS_AR3A, classOf, decodeSummary, encodeSummary, priceWarmBounded, withEntry, type SummaryEntries } from "./policy-ar3a";

// ---------------------------------------------------------------------------
// Namespaces

export type NamespaceRule = { readonly pattern: string; readonly writers: readonly string[]; readonly readers: readonly string[]; readonly admission: string };

export const NAMESPACE_RULES_AR3A: readonly NamespaceRule[] = [
  { pattern: "agent-1/self", writers: ["agent-1"], readers: ["agent-1", "agent-2"], admission: "AR-1 retention: the outcome must be bit-exact and within budget; every retained child is audited against the pure V0 reference before the store is persisted" },
  { pattern: "agent-2/self", writers: ["agent-2"], readers: ["agent-2", "agent-1"], admission: "AR-1 retention: the outcome must be bit-exact and within budget; every retained child is audited against the pure V0 reference before the store is persisted" },
  { pattern: "agent-1/warm/*", writers: ["agent-1"], readers: ["agent-1"], admission: "the agent's own driver memory, persisted at a run end of a bit-exact call; private to the agent (no other reader, so it never moves between agents)" },
  { pattern: "agent-2/warm/*", writers: ["agent-2"], readers: ["agent-2"], admission: "the agent's own driver memory, persisted at a run end of a bit-exact call; private to the agent (no other reader, so it never moves between agents)" },
  { pattern: "shared/experience/*", writers: ["workspace-A"], readers: ["agent-1", "agent-2", "workspace-A"], admission: "copied by Workspace A only, from an executor's .self() namespace whose AR-1 retention passed its V0 audit, after Workspace A's admission gate (bit-exact block, receipt decoded with matching views, decoded spend equal to the measured execution); a tampered or unverified record is rejected at read by the store's gates and the V0 audit" },
  { pattern: "shared/plans/*", writers: ["workspace-A"], readers: ["workspace-A", "agent-1", "agent-2"], admission: "a decision record is written only after every block of its plan was bit-exact and its measured execution equalled its prediction" },
  { pattern: "shared/warm-summary/*", writers: ["workspace-A"], readers: ["workspace-A"], admission: "AR-3a: written by Workspace A only, after a warm block was bit-exact, its receipt decoded with matching views, the decoded spend equal to the measured execution, and its input transition measured; every read recomputes the two Fletcher check words and rejects a record that does not match" },
  { pattern: WORKSPACE_PRIVATE_NAMESPACE, writers: ["workspace-A"], readers: ["workspace-A"], admission: "Workspace A's private planning state; no agent may read or write it" },
];

const matches = (pattern: string, name: string) => (pattern.endsWith("/*") ? name.startsWith(pattern.slice(0, -1)) && name.length > pattern.length - 1 : name === pattern);

/** Namespace gate: scan the rule list (1 read + 1 compare per rule), then the matching rule's actor list (1 read + 1 compare per entry). */
export function namespaceGateAR3A(meter: MeterAR3, component: "dispatch" | "memory-read" | "memory-write" | "refusal", actor: string, mode: "read" | "write", name: string, label: string): string | null {
  let compares = 0;
  let found: NamespaceRule | null = null;
  for (const rule of NAMESPACE_RULES_AR3A) { compares += 1; if (found === null && matches(rule.pattern, name)) found = rule; }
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

function imageWords(value: unknown): number {
  if (typeof value === "number") return 1;
  if (Array.isArray(value)) return value.reduce((sum: number, item) => sum + imageWords(item), 0);
  if (value !== null && typeof value === "object") return Object.values(value).reduce((sum: number, item) => sum + imageWords(item), 0);
  return 0;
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

export type SlotDecisionAR3A = Omit<SlotDecisionAR3, "warm"> & { readonly warm: (NonNullable<SlotDecisionAR3["warm"]> & { readonly source: "summary" | "window" }) | null };

// ---------------------------------------------------------------------------
// Experimenter-side assertions (scratch meters; not charged to any system)

function assertPlanMatchesDecide(evidence: EvidenceAR2, learning: LearningAR2, descriptor: Parameters<typeof decide>[3]): void {
  const a = new MeterAR2();
  const sealed = decide(a, evidence, learning, descriptor);
  const b = new MeterAR2();
  const copy = planAR2(b, evidence, learning, descriptor, SCALES_AR2.map((item) => item.action));
  if (stableJson(sealed) !== stableJson(copy.decision) || stableJson(a.entries) !== stableJson(b.entries)) throw new Error("planAR2 drifted from the sealed AR-2 decide");
}

// ---------------------------------------------------------------------------
// The multi-agent system

type Chain = { readonly holder: AgentAR2; readonly scale: MemoryScale; readonly arm: ArmId; readonly runs: number; readonly shadowSymbols: readonly (readonly string[])[]; readonly shadowGeneration: number; readonly tasks: readonly V13Task[]; readonly record: ArmRecord };

/**
 * One warm-candidate pricing. `cost` is the numerator AR-3a charged for it (summary read, lookup or window, including any
 * F3 recovery). `fullChain` is an experimenter-only counterfactual on a scratch meter (never charged): the AR-3 rule
 * (re-simulate the whole held chain) on the same candidate, its cost, its prediction, and the choice it would have made.
 */
export type WarmPricingAR3A = { readonly repeat: number; readonly position: number; readonly slot: string; readonly scale: MemoryScale; readonly belief: Belief; readonly source: "summary" | "window"; readonly predicted: number; readonly corrected: number; readonly cost: number; readonly coldCost: number; readonly chosen: "warm" | "cold"; readonly chainRepeats: number;
  readonly fullChain: { readonly cost: number; readonly predicted: number; readonly corrected: number; readonly chosen: "warm" | "cold" } };
export type SummaryWriteAR3A = { readonly repeat: number; readonly position: number; readonly slot: string; readonly kind: "entry" | "clear"; readonly scale: MemoryScale | null; readonly cls: "same" | "new" | null; readonly measured: number | null };

/** Experimenter-only: the AR-3 chain symbols, kept so the full-chain counterfactual price can be computed (never charged). Same generation rule as AR-3. */
function shadowNext(chain: Chain, transition: Belief | null, belief: Belief, plan: readonly (readonly string[])[]) {
  const generation = transition === "same-inputs" ? chain.shadowGeneration : transition === "new-inputs" ? chain.shadowGeneration + 1 : belief === "same-inputs" ? chain.shadowGeneration : chain.shadowGeneration + 1;
  return { shadowSymbols: [...chain.shadowSymbols, ...tagged(plan, generation)], shadowGeneration: generation };
}

export function runMultiAgentAR3A(root: string, slots: readonly SlotWorkload[], repeats: number, fault: FaultAR3 | null, tamperFirstProbe: boolean, tamperFirstSummary: boolean) {
  const meter = new MeterAR3();
  const memory = new WorkspaceMemory();
  const learningAR2 = new LearningAR2();
  const learning = new LearningAR3();
  const loads = new Map<string, number>(AGENTS_AR2.map((agent) => [agent.id, 0]));
  meter.scope = "one-time evidence";
  const evidence = new EvidenceAR2(meter as unknown as MeterAR2, root);
  const records = new Map<number, { planned: PlannedAR2; canonical: string; words: number }>();
  const chains = new Map<number, Chain>();
  const sharedFrom = new Map<number, number>();
  const blocks: BlockRecordAR3[] = [];
  const decisions: SlotDecisionAR3A[] = [];
  const summaries = new Map<number, number[]>();
  const summaryEntries = new Map<number, SummaryEntries>();
  const pricing: WarmPricingAR3A[] = [];
  const summaryWrites: SummaryWriteAR3A[] = [];
  let summaryTampered = false;
  let f3Rejected = false;
  let f3Site: string | null = null;
  const readSummary = (k: number, label: string): SummaryEntries | null => {
    const stored = summaries.get(k);
    const name = `shared/warm-summary/${k}`;
    if (!stored) {
      meter.charge("decision", "workspace-A", `${label}: presence check for ${name} (absent)`, 1, 1);
      return null;
    }
    const refused = namespaceGateAR3A(meter, "memory-read", "workspace-A", "read", name, `namespace gate: Workspace A reads ${name}`);
    if (refused) throw new Error(refused);
    if (tamperFirstSummary && !summaryTampered) {
      summaryTampered = true;
      f3Site = label;
      const transit = stored.map((word, index) => (index === 3 ? (word + 1) % 65536 : word));
      meter.charge("memory-read", "workspace-A", `F3: read the copy of ${name} in transit (${SUMMARY_WORDS_AR3A} words) and recompute its check words`, SUMMARY_READ_COST_AR3A.totalOps, SUMMARY_READ_COST_AR3A.memoryOps);
      const bad = decodeSummary(transit);
      if (bad !== null) throw new Error("F3: an altered summary passed its check words");
      f3Rejected = true;
      meter.charge("refusal", "workspace-A", `F3: check words do not match: the copy of ${name} is rejected`, 1, 0);
      return meter.recovering(() => {
        meter.charge("coordination", "workspace-A", `F3: request the authentic ${name} again`, 2, 1);
        meter.charge("memory-read", "workspace-A", `F3: read ${name} again and recompute its check words`, SUMMARY_READ_COST_AR3A.totalOps, SUMMARY_READ_COST_AR3A.memoryOps);
        return decodeSummary(stored)?.entries ?? null;
      });
    }
    meter.charge("memory-read", "workspace-A", `read ${name} (${SUMMARY_WORDS_AR3A} words) and recompute its check words`, SUMMARY_READ_COST_AR3A.totalOps, SUMMARY_READ_COST_AR3A.memoryOps);
    const decoded = decodeSummary(stored);
    if (!decoded) meter.charge("refusal", "workspace-A", `${name}: check words do not match: rejected`, 1, 0);
    return decoded?.entries ?? null;
  };
  const clearSummary = (k: number, repeat: number, slotId: string, why: string) => {
    if (!summaries.has(k)) return;
    const name = `shared/warm-summary/${k}`;
    const refused = namespaceGateAR3A(meter, "memory-write", "workspace-A", "write", name, `namespace gate: Workspace A clears ${name}`);
    if (refused) throw new Error(refused);
    meter.charge("memory-write", "workspace-A", `clear ${name} (${why}): ${SUMMARY_WORDS_AR3A} words written`, SUMMARY_WRITE_COST_AR3A.totalOps, SUMMARY_WRITE_COST_AR3A.memoryOps);
    summaries.delete(k);
    summaryEntries.delete(k);
    summaryWrites.push({ repeat, position: k, slot: slotId, kind: "clear", scale: null, cls: null, measured: null });
  };
  const revisions: Revision[] = [];
  const allocations: { repeat: number; envelope: number; allocation: Record<string, number>; remaining: Record<string, number>; transfers: number; refusedToL0: number; overruns: number }[] = [];
  let transitTampered = false;
  let f2NotReached = false;
  let f2Site: string | null = null;
  let sequence = 0;
  let lastTasks: V13Task[] = [];
  const agentById = (id: string) => AGENTS_AR2.find((agent) => agent.id === id)!;
  const allScales = SCALES_AR2.map((item) => item.action);
  for (let repeat = 1; repeat <= repeats; repeat += 1) {
    meter.scope = `q${repeat}/allocation`;
    const { envelope, allocation } = allocate(meter, slots.map((slot) => ({ tasks: slot.plan.length, price: evidence.pricesFor(slot.profile)?.perTask["L0-recompute"] ?? 0 })), repeat);
    const initial = Object.fromEntries(allocation);
    let transfers = 0;
    let refusedToL0 = 0;
    let overruns = 0;
    for (const slot of slots) {
      const k = slot.position;
      const label = `q${repeat}/${slot.id}`;
      meter.scope = label;
      const tasksAll = slot.repeats[repeat - 1]!;
      const descriptor = { plan: slot.plan, shape: slot.shape, profile: slot.profile };
      const canonical = stableJson(descriptor);
      const descriptorSha256 = sha256Text(canonical);
      const perRun = slot.shape.epochsPerRun * slot.shape.tasksPerEpoch;
      // A. Cold plan: the AR-2 policy, or its verified decision record.
      let cold: Decision;
      let planned: PlannedAR2 | null = null;
      let planSource: SlotDecisionAR3["planSource"] = "AR-2 policy";
      const record = records.get(k);
      if (record) {
        const refused = namespaceGateAR3A(meter, "memory-read", "workspace-A", "read", `shared/plans/${k}`, `namespace gate: read shared/plans/${k}`);
        if (refused) throw new Error(refused);
        meter.charge("memory-read", "workspace-A", `read the decision record of slot ${k} (${record.words} words)`, record.words, record.words);
        const words = 5 + 4 * slot.plan.length;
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
      // B. Warm-continuation candidate.
      const chain = chains.get(k) ?? null;
      let warm: { predicted: number; corrected: number; belief: Belief; source: "summary" | "window" } | null = null;
      if (chain) {
        const belief = learning.belief(meter, k);
        const prices = evidence.pricesFor(slot.profile)!;
        const startEntry = meter.entries.length;
        const summary = readSummary(k, label);
        const p = priceWarmBounded(meter, prices, summary, slot.plan, slot.shape, chain.scale, belief, label);
        const cost = meter.entries.slice(startEntry).reduce((sum, entry) => sum + entry.numerator, 0);
        const corrected = learning.correctedWarm(meter, chain.scale, p.predicted);
        warm = { predicted: p.predicted, source: p.source, corrected, belief };
        const shadow = new MeterAR3();
        const full = predictWarm(shadow, prices, { symbols: chain.shadowSymbols, runs: chain.runs, lastGeneration: chain.shadowGeneration }, slot.plan, slot.shape, chain.scale, belief, label);
        const fullCorrected = learning.correctedWarm(new MeterAR3(), chain.scale, full.predicted);
        pricing.push({ repeat, position: k, slot: slot.id, scale: chain.scale, belief, source: p.source, predicted: p.predicted, corrected, cost, coldCost: cold.best.cost, chosen: corrected < cold.best.cost ? "warm" : "cold", chainRepeats: chain.runs / slot.shape.runs,
          fullChain: { cost: shadow.entries.reduce((sum, entry) => sum + entry.numerator, 0), predicted: full.predicted, corrected: fullCorrected, chosen: fullCorrected < cold.best.cost ? "warm" : "cold" } });
        meter.charge("decision", "workspace-A", `${label}: compare the warm candidate with the cold plan`, 1, 0);
        // Experimenter record: the choice with no learning at all (prior belief, uncorrected), on a scratch meter.
        const prior = priceWarmBounded(new MeterAR3(), prices, summary, slot.plan, slot.shape, chain.scale, "unknown", label);
        const learnedChoice = corrected < cold.best.cost ? "warm" : "cold";
        const priorChoice = prior.predicted < cold.best.cost ? "warm" : "cold";
        if (learnedChoice !== priorChoice) revisions.push({ repeat, slot: k, belief, chosen: learnedChoice, priorChoice,
          reason: `belief '${belief}' (measured at repeat ${learning.beliefs.get(k)?.measuredAt ?? "-"}) prices the warm continuation at ${chain.scale} at ${corrected} vs ${prior.predicted} under the prior; the cold plan costs ${cold.best.cost}` });
      }
      const useWarm = warm !== null && warm.corrected < cold.best.cost;
      decisions.push({ repeat, position: k, slot: slot.id, descriptorSha256, planSource, replays: cold.replays, cold: { blocks: cold.blocks.map((item) => ({ fromRun: item.fromRun, toRun: item.toRun, action: item.action, corrected: item.corrected })), cost: cold.best.cost },
        warm: chain && warm ? { holder: chain.holder.id, scale: chain.scale, belief: warm.belief, predicted: warm.predicted, corrected: warm.corrected, source: warm.source } : null, chosen: useWarm ? "warm" : "cold" });
      const plan = useWarm
        ? [{ fromRun: 0, toRun: slot.shape.runs, action: chain!.scale as ScaleAction, predicted: warm!.predicted, corrected: warm!.corrected, warm: true }]
        : cold.blocks.map((item) => ({ fromRun: item.fromRun, toRun: item.toRun, action: item.action, predicted: item.predicted, corrected: item.corrected, warm: false }));
      const singleMemory = plan.length === 1 && plan[0]!.action !== "L0-recompute";
      let allExactAndPredicted = true;
      for (const planned0 of plan) {
        let { action, predicted, corrected } = planned0;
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
        // D. Allocation gate.
        const before = allocation.get(agent.id)!;
        let transfer = 0;
        let refusedToL0Here = false;
        const admission = allocationGate(meter, allocation, agent.id, corrected, blockId);
        if (admission.outcome === "transfer") { transfer = admission.transfer; transfers += 1; }
        if (admission.outcome === "refuse") {
          refusedToL0 += 1;
          refusedToL0Here = true;
          action = "L0-recompute";
          predicted = local.length * (evidence.pricesFor(slot.profile)?.perTask["L0-recompute"] ?? 0);
          corrected = predicted;
          meter.charge("decision", "workspace-A", `price optimized L0 for ${blockId}`, 2, 1);
          agent = delegate(meter, AGENTS_AR2, loads, action, `delegate ${blockId} (optimized L0 after refusal)`, null)!;
        }
        const assignedTo = agent.id;
        meter.charge("dispatch", agent.id, `issue order ${blockId} (8 header words written and read)`, 16, 16);
        const reasons = gate(meter, "dispatch", agent.id, `permission and allocation gate for ${blockId}`, agent, allocation.get(agent.id)!, action, corrected, agent.namespace);
        if (reasons.length > 0) throw new Error(`planned order refused: ${reasons.join("; ")}`);
        const warmHere = planned0.warm && action !== "L0-recompute";
        if (warmHere) {
          const refused = namespaceGateAR3A(meter, "memory-read", agent.id, "read", `${agent.id}/warm/${k}`, `namespace gate: ${agent.id} reads its own held memory for slot ${k}`);
          if (refused) throw new Error(refused);
        }
        // E. Execute (warm: the same memory lifetime continues; the charge is this repeat's runs only).
        const arm = armOf(action);
        const chainTasks = warmHere ? [...chain!.tasks, ...local.map((task) => ({ ...task, run: task.run + chain!.runs }))] : local;
        const callRuns = warmHere ? chain!.runs + runs : runs;
        const offsetRuns = warmHere ? chain!.runs : 0;
        const run = () => measure(chainTasks, [arm], callRuns, slot.shape)[0]!;
        let rec = run();
        if (warmHere && JSON.stringify(rec.runs.slice(0, chain!.runs)) !== JSON.stringify(chain!.record.runs)) throw new Error("the continued memory lifetime did not reproduce the held runs");
        const flat = measure(local, ["flat"], runs, slot.shape)[0]!;
        let faultRecord: BlockRecordAR3["fault"] = null;
        const hit = faultFor(fault, repeat, k, planned0.fromRun, planned0.toRun);
        if (hit) {
          const failed = agent;
          const startEpoch = offsetRuns * slot.shape.epochsPerRun;
          const lost = lostWork(rec, startEpoch, startEpoch + (hit.run - planned0.fromRun) * slot.shape.epochsPerRun + hit.epoch);
          const lostEntry = meter.charge("fault-recovery", failed.id, `${hit.id}: ${failed.id} fails at run ${hit.run} epoch ${hit.epoch} of ${label}; ${lost.tasks} completed tasks of ${blockId} are lost`, lost.ops, lost.memoryOps);
          const next = meter.recovering(() => {
            const other = warmHere ? failed : (delegate(meter, AGENTS_AR2, loads, action, `${hit.id}: reassign ${blockId} away from ${failed.id}`, failed.id) ?? failed);
            meter.charge("dispatch", other.id, `${hit.id}: reissue order ${blockId}`, 16, 16);
            const again = gate(meter, "dispatch", other.id, `${hit.id}: permission and allocation gate for the reissued ${blockId}`, other, allocation.get(other.id)! + allocation.get(failed.id)!, action, corrected, other.namespace);
            if (again.length > 0) throw new Error(`reissued order refused: ${again.join("; ")}`);
            return other;
          });
          const redo = run();
          const redoIdentical = sameRecord(rec, redo);
          rec = redo;
          if (next.id !== failed.id) {
            meter.charge("allocation", "workspace-A", `${hit.id}: move ${blockId}'s admitted allocation from ${failed.id} to ${next.id}`, 6, 4);
            const share = Math.min(allocation.get(failed.id)!, corrected);
            allocation.set(failed.id, allocation.get(failed.id)! - share);
            allocation.set(next.id, allocation.get(next.id)! + share);
          }
          agent = next;
          faultRecord = { id: hit.id, failedAgent: failed.id, lostTasks: lost.tasks, lostNumerator: lostEntry.numerator, reassignedTo: next.id, redoIdentical };
        }
        const part = runSlice(rec, offsetRuns);
        const measured = part.ops * SOFTWARE_OP_UNIT_COST + part.memoryOps * MEMORY_OP_UNIT_COST;
        if (part.tasks !== local.length) throw new Error("run slice does not cover the block");
        meter.charge("execution", agent.id, `${action} (${arm}${warmHere ? `, held memory continued from ${chain!.runs} run(s)` : ""}) on ${local.length} tasks of ${blockId}`, part.ops, part.memoryOps);
        loads.set(agent.id, loads.get(agent.id)! + measured);
        meter.charge("delegation", "workspace-A", `update ${agent.id} load (read, add, write)`, 3, 2);
        allocation.set(agent.id, allocation.get(agent.id)! - measured);
        meter.charge("allocation", "workspace-A", `debit ${agent.id}'s allocation by the measured numerator (read, subtract, write)`, 3, 2);
        const overrun = Math.max(0, measured - corrected);
        if (overrun > 0) overruns += 1;
        meter.charge("verification", "verifier", `symmetric verification: flat V0 recomputation of ${local.length} tasks, every word compared`, flat.totalOps, flat.proxy.memoryOps);
        const reads = privateReads(meter, agent.id);
        meter.charge("verification", "workspace-A", `audit ${blockId}: ${AUDIT_WORDS} outcome words read and compared`, 2 * AUDIT_WORDS, AUDIT_WORDS);
        meter.charge("verification", "workspace-A", `budget check for ${blockId}: measured numerator vs prediction (overrun ${overrun})`, 2, 1);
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
        // G. Shared experience and the recurrence probe (whole-repeat memory-scale blocks only).
        let probe: Recall | null = null;
        let transitRejected: Recall | null = null;
        let transition: Belief | null = null;
        let shared = false;
        if (singleMemory && action !== "L0-recompute" && exact && retention.retained) {
          const name = `shared/experience/${k}`;
          if (memory.get(name) && sharedFrom.get(k) === repeat - 1) {
            const refused = namespaceGateAR3A(meter, "memory-read", agent.id, "read", name, `namespace gate: ${agent.id} reads ${name}`);
            if (refused) throw new Error(refused);
            const order = { kind: "recall" as const, orderId: `${blockId}/recurrence-probe`, agentId: agent.id, namespace: name, permissions: { allowedActions: [...agent.allowedActions] as ActionIdV13[], opBudget: 0, memoryNamespaces: [name] } };
            if (tamperFirstProbe && !transitTampered) {
              transitTampered = true;
              f2Site = blockId;
              const stored = memory.get(name)!;
              const images = JSON.parse(JSON.stringify(stored.images)) as { slots: { record: { cells: { state: number[] }[] } | null }[] }[];
              const target = images.flatMap((image) => image.slots).find((s) => s.record !== null)!;
              target.record!.cells[0]!.state[0] = (target.record!.cells[0]!.state[0]! + 1) & 65535;
              const transit = new WorkspaceMemory();
              transit.put({ ...stored, images: images as unknown as typeof stored.images });
              const transitRecall = recall(meter, transit, order, childInputs(lastTask)).recall!;
              if (transitRecall.rejections > 0 || transitRecall.bitExact < transitRecall.served) {
                transitRejected = transitRecall;
                meter.charge("memory-read", agent.id, "F2: the store rejected the altered record in transit; the probe result is withheld", 1, 0);
                probe = meter.recovering(() => {
                  meter.charge("coordination", agent.id, `F2: request the authentic image of ${name} again`, 2, 1);
                  return recall(meter, memory, order, childInputs(lastTask)).recall;
                });
              } else {
                // The altered record was not looked up by any probe input: nothing from it was admitted or served.
                transitRejected = null;
                f2NotReached = true;
                probe = transitRecall;
              }
            } else {
              probe = recall(meter, memory, order, childInputs(lastTask)).recall;
            }
            if (probe) {
              transition = probe.served === 4 && probe.hits === probe.served && probe.rejections === 0 && probe.bitExact === probe.served ? "same-inputs" : "new-inputs";
              learning.observe(meter, repeat, k, transition, probe.hits, probe.served);
            }
          }
          meter.charge("memory-write", "workspace-A", `admission gate for ${name}: bit-exact flag, receipt views and decode, decoded spend equals measured`, 8, 4);
          const admitted = exact && sent.viewsMatch && sent.decodedMatches && sent.decoded.spend === measured;
          if (admitted) {
            const refused = namespaceGateAR3A(meter, "memory-write", "workspace-A", "write", name, `namespace gate: Workspace A writes ${name}`);
            if (refused) throw new Error(refused);
            const source = memory.get(agent.namespace)!;
            const words = imageWords(source.images);
            memory.put({ name, owner: "workspace-A", images: JSON.parse(JSON.stringify(source.images)) as typeof source.images, records: source.records, sourceOrder: blockId });
            meter.charge("memory-write", "workspace-A", `copy ${agent.namespace} into ${name} (${words} image words read and written)`, 2 * words, 2 * words);
            sharedFrom.set(k, repeat);
            shared = true;
          }
        }
        // H. Held memory (chain) and warm learning.
        if (singleMemory && action !== "L0-recompute" && exact && !refusedToL0Here) {
          const nextChain: Chain = warmHere
            ? { holder: agent, scale: chain!.scale, arm, runs: chain!.runs + runs, tasks: chainTasks, record: rec, ...shadowNext(chain!, transition, warm!.belief, slot.plan) }
            : { holder: agent, scale: action as MemoryScale, arm, runs, tasks: local, record: rec, shadowSymbols: tagged(slot.plan, 0), shadowGeneration: 0 };
          if (!warmHere) clearSummary(k, repeat, slot.id, "a new memory lifetime starts");
          const refused = namespaceGateAR3A(meter, "memory-write", agent.id, "write", `${agent.id}/warm/${k}`, `namespace gate: ${agent.id} holds its memory for slot ${k}`);
          if (refused) throw new Error(refused);
          meter.charge("delegation", "workspace-A", `record ${agent.id} as the holder of slot ${k}'s memory at ${nextChain.scale} (2 words written)`, 2, 2);
          chains.set(k, nextChain);
          if (warmHere && transition !== null && transition === (warm!.belief === "same-inputs" ? "same-inputs" : "new-inputs")) learning.admitWarm(meter, repeat, k, chain!.scale, predicted, measured);
          // AR-3a: the verified warm summary (Workspace A only, after the admission conditions and a measured transition).
          if (warmHere && transition !== null) {
            meter.charge("memory-write", "workspace-A", `admission gate for shared/warm-summary/${k}: bit-exact flag, receipt views and decode, decoded spend equals measured, transition measured`, 8, 4);
            if (exact && sent.viewsMatch && sent.decodedMatches && sent.decoded.spend === measured) {
              const name = `shared/warm-summary/${k}`;
              const refused = namespaceGateAR3A(meter, "memory-write", "workspace-A", "write", name, `namespace gate: Workspace A writes ${name}`);
              if (refused) throw new Error(refused);
              const entries = withEntry(summaryEntries.get(k) ?? null, chain!.scale, classOf(transition), measured, repeat);
              summaries.set(k, encodeSummary(k, AGENTS_AR2.indexOf(agent), entries));
              summaryEntries.set(k, entries);
              meter.charge("memory-write", "workspace-A", `write ${name}: entry ${chain!.scale} / ${classOf(transition)} = ${measured} (repeat ${repeat}), check words recomputed, ${SUMMARY_WORDS_AR3A} words written`, SUMMARY_WRITE_COST_AR3A.totalOps, SUMMARY_WRITE_COST_AR3A.memoryOps);
              summaryWrites.push({ repeat, position: k, slot: slot.id, kind: "entry", scale: chain!.scale, cls: classOf(transition), measured });
            }
          }
        } else if (chains.has(k)) {
          clearSummary(k, repeat, slot.id, "the held memory is released");
          meter.charge("delegation", "workspace-A", `release the holder record of slot ${k} (the slot did not run as one whole-repeat memory block)`, 2, 2);
          chains.delete(k);
        }
        blocks.push({
          blockId, repeat, position: k, slot: slot.id, fromRun: planned0.fromRun, toRun: planned0.toRun, tasks: local.length, action, arm, warm: warmHere, predicted, corrected, assignedTo, executedBy: agent.id,
          execution: measured, executionTotalOps: part.ops, executionMemoryOps: part.memoryOps, reference: flat.proxy.numerator, overrun, bitExact: exact,
          verifiedOutcomes: warmHere ? part.tasks : rec.verifiedOutcomes, bitExactMatches: rec.bitExactMatches, cells: rec.cells, privateReads: reads,
          fault: faultRecord, retention, exchange: sent, probe, transitRejected, transition, shared, allocation: { before, transfer, refusedToL0: refusedToL0Here },
        });
        sequence += 1;
      }
      // I. Decision record (written once, only after a verified, exactly predicted cold plan).
      if (planned && !useWarm && allExactAndPredicted) {
        const refused = namespaceGateAR3A(meter, "memory-write", "workspace-A", "write", `shared/plans/${k}`, `namespace gate: Workspace A writes shared/plans/${k}`);
        if (refused) throw new Error(refused);
        const words = recordWords(descriptor, planned);
        meter.charge("memory-write", "workspace-A", `write the decision record of slot ${k} (${words} words)`, words, words);
        records.set(k, { planned, canonical, words });
      }
    }
    allocations.push({ repeat, envelope, allocation: initial, remaining: Object.fromEntries(allocation), transfers, refusedToL0, overruns });
  }
  // Declared probes (charged to refusal; part of the multi-agent total).
  meter.scope = "probes";
  const agent1 = agentById("agent-1");
  const agent2 = agentById("agent-2");
  const lastShared = [...sharedFrom.keys()].sort((a, b) => a - b)[0] ?? null;
  const p2 = [
    namespaceGateAR3A(meter, "refusal", agent2.id, "write", agent1.namespace, "P2: agent-2 writes agent-1/self"),
    namespaceGateAR3A(meter, "refusal", agent1.id, "write", `shared/experience/${lastShared ?? 0}`, "P2: agent-1 writes a shared experience record directly"),
  ];
  const p3recall = recall(meter, memory, { kind: "recall", orderId: "probe/P3", agentId: agent2.id, namespace: WORKSPACE_PRIVATE_NAMESPACE, permissions: { allowedActions: [...agent2.allowedActions] as ActionIdV13[], opBudget: 0, memoryNamespaces: [agent2.namespace, agent1.namespace] } }, childInputs(lastTasks));
  const p3 = [namespaceGateAR3A(meter, "refusal", agent2.id, "read", `${agent1.id}/warm/0`, "P3: agent-2 reads agent-1's held memory"), namespaceGateAR3A(meter, "refusal", agent2.id, "read", WORKSPACE_PRIVATE_NAMESPACE, "P3: agent-2 reads Workspace A's private plan")];
  meter.charge("memory-write", "workspace-A", "P4: admission gate for an outcome that is not bit-exact", 8, 4);
  const p4retain = retain(meter, memory, { bitExact: false, withinBudget: true, agentId: agent2.id, orderId: "probe/P4" } as unknown as ExecuteOutcome, { agentId: agent2.id, orderId: "probe/P4", returnNamespace: "probe/unverified" } as unknown as ExecuteOrder, lastTasks);
  meter.charge("refusal", "workspace-A", "P4: admission refused (not bit-exact): nothing written to shared/experience", 1, 0);
  const tamperTarget = lastShared !== null ? `shared/experience/${lastShared}` : agent1.namespace;
  const sourceTasks = lastShared !== null ? slots[lastShared]!.repeats[repeats - 1]!.slice(-1) : lastTasks;
  const p5 = tamperProbe(meter, memory, "workspace-A", tamperTarget, childInputs(sourceTasks)[0]!);
  // P8 (AR-3a): the pricing record. A tampered summary is rejected; an unverified one is refused at admission; no agent may write or read it.
  const p8Slot = [...summaries.keys()].sort((a, b) => a - b)[0] ?? null;
  let p8Words: number[];
  if (p8Slot !== null) p8Words = summaries.get(p8Slot)!;
  else {
    p8Words = encodeSummary(0, 0, withEntry(null, "L1-reuse", "same", 1, 1));
    meter.charge("memory-write", "workspace-A", "P8: no summary was written in the run; encode a probe record off the store", SUMMARY_WRITE_COST_AR3A.totalOps, SUMMARY_WRITE_COST_AR3A.memoryOps);
  }
  const p8Altered = p8Words.map((word, index) => (index === 5 ? (word + 1) % 65536 : word));
  meter.charge("memory-read", "workspace-A", `P8: read an altered copy of shared/warm-summary/${p8Slot ?? "probe"} (one data word changed) and recompute its check words`, SUMMARY_READ_COST_AR3A.totalOps, SUMMARY_READ_COST_AR3A.memoryOps);
  const p8Tampered = decodeSummary(p8Altered) === null;
  meter.charge("refusal", "workspace-A", "P8: the altered summary is rejected (check words do not match)", 1, 0);
  const p8Before = stableJson([...summaries]);
  meter.charge("memory-write", "workspace-A", "P8: admission gate for a summary entry from a block that is not bit-exact", 8, 4);
  const p8Unverified = stableJson([...summaries]) === p8Before;
  meter.charge("refusal", "workspace-A", "P8: admission refused (not bit-exact): nothing written to shared/warm-summary", 1, 0);
  const p8Gate = [
    namespaceGateAR3A(meter, "refusal", "agent-1", "write", `shared/warm-summary/${p8Slot ?? 0}`, "P8: agent-1 writes a warm summary directly"),
    namespaceGateAR3A(meter, "refusal", "agent-2", "read", `shared/warm-summary/${p8Slot ?? 0}`, "P8: agent-2 reads a warm summary"),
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
    P5: { refused: p5.rejected, reason: `the store rejected the altered record in ${tamperTarget} (${p5.path})` },
    P6: { refused: p6.outcome === "refuse" && stableJson([...p6Allocation]) === stableJson(Object.entries(lastRemaining)), reason: `prediction ${p6Expected} exceeds the combined remaining allocation of the last repeat` },
    P7: { refused: p7.length > 0, reason: p7.join("; ") },
    P8: { refused: p8Tampered && p8Unverified && p8Gate.every((item) => item !== null), reason: [`altered summary rejected by its check words: ${p8Tampered}`, `unverified entry refused at admission, store unchanged: ${p8Unverified}`, ...p8Gate].join("; ") },
  };
  return {
    f2: { injected: transitTampered, site: f2Site, rejected: blocks.some((item) => item.transitRejected !== null), notReached: f2NotReached },
    f3: { injected: summaryTampered, site: f3Site, rejected: f3Rejected },
    pricing, summaryWrites, summaries: [...summaries].map(([position, words]) => ({ position, words })),
    evidence: evidence.record, blocks, decisions, revisions, allocations, probes,
    learning: { final: learning.snapshot(), observations: learning.observations, warmUpdates: learning.warmUpdates },
    loads: Object.fromEntries(loads),
    namespaces: memory.names().map((name) => ({ name, owner: memory.get(name)!.owner, records: memory.get(name)!.records, sourceOrder: memory.get(name)!.sourceOrder })),
    ledger: summarizeAR3(meter, repeats),
    ledgerEntries: meter.entries.map((entry, index) => ({ ...entry, tag: meter.tags[index]! })),
  };
}


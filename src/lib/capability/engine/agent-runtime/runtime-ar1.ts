/**
 * Agent Runtime milestone (AR-1), the software milestone after V1.4: typed dispatch, permission-bounded agents,
 * scale selection from the frozen V1.4 policy, coordination through the existing tetrahedral interface, and
 * verified outcomes returned to the existing `.self()` memory (the V1.0 PersistentSelfStore and its image format).
 *
 * Every piece of computation and memory is an existing V0-V1.4 module imported unchanged:
 *   execution and its bit-exact audit and probes: driver-v13 measureTasks (the V1.3 / V1.4 driver);
 *   scale choice: the frozenChoices of fixtures/capability/virtual-silicon-v1.4.json, verified by its recorded sha256;
 *   coordination: Level1ClusterV10 units sealed to the tetrahedral interface (load, step, commit), no private reads;
 *   memory: PersistentSelfStore (V1.0 `.self()` records) and its L1Image persistence format.
 * Nothing here re-runs V1.4, writes a V1.x file, or touches Level 4. Software operation counts only (proxy, not market price).
 * This is not a customer-facing agent product.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256Text, stableJson } from "../hash";
import { MEMORY_OP_UNIT_COST, SOFTWARE_OP_UNIT_COST } from "../virtual-silicon/benchmark-v03";
import { edgePayload, foldReceived, FOUR_CELL } from "../virtual-silicon/cluster-v04";
import { step } from "../virtual-silicon/cell";
import { CHILD_COUNT } from "../virtual-silicon/cluster-v08";
import { Level0Cell, INTERFACE_COMPARE_OPS, WITNESS_COMPARE_OPS, totalFromAccounting, type CommittedView, type PortMessages } from "../virtual-silicon/tetrahedral-unit-v07";
import type { AuditWitness } from "../virtual-silicon/hierarchy-v09";
import { deriveEntry } from "../virtual-silicon/self-memory-v09";
import { Level1ClusterV10, assertV10SealRejectsPrivateRead, createV10Children, sealV10Child } from "../virtual-silicon/hierarchy-v10";
import { assertV13ParentSeesPortsOnly } from "../virtual-silicon/hierarchy-v13";
import { PersistentSelfStore, l1MemoryOps, type L1Image } from "../virtual-silicon/persistent-memory-v10";
import { measureTasks, type ArmId, type ArmRecord } from "../virtual-silicon/driver-v13";
import { ACTIONS_V13, type ActionIdV13 } from "../virtual-silicon/estimator-v13";
import type { V13Task } from "../virtual-silicon/suite-v13";

export const V14_EVIDENCE_PATH = "fixtures/capability/virtual-silicon-v1.4.json";
/** The fixture_sha256 recorded in the committed V1.4 fixture. The runtime refuses to dispatch if the fixture does not re-hash to it. */
export const V14_EVIDENCE_SHA256 = "381a7a9315da9c2e293dbe4c863d49523831ffbf3d2d1106aaefbf622194af72";
/** The frozenChoicesSha256 recorded in the same fixture. */
export const V14_FROZEN_CHOICES_SHA256 = "387943a7af732abf3cfeb3b770e0b0944e53b969fa4db84889cbbb03915f9e06";

// ---------------------------------------------------------------------------
// Ledger

export const LEDGER_COMPONENTS = ["dispatch", "policy-lookup", "execution", "verification", "coordination", "memory-write", "memory-read", "refusal"] as const;
export type LedgerComponent = (typeof LEDGER_COMPONENTS)[number];
export type LedgerEntry = { readonly component: LedgerComponent; readonly actor: string; readonly label: string; readonly totalOps: number; readonly memoryOps: number; readonly numerator: number };

export const COST_RULE_AR1 =
  `Every charge is a pair (totalOps, memoryOps) with memoryOps counted inside totalOps, priced exactly as in V1.4: numerator = ${SOFTWARE_OP_UNIT_COST} x totalOps + ${MEMORY_OP_UNIT_COST} x memoryOps (proxy, not market price). A read or write of one stored word is 1 memory op; a compare, add, mask, or decode step is 1 op; one SHA-256 compression of a 64-byte block is 1 op over 1 memory op (the block read). Charges go to one of eight components: dispatch, policy-lookup, execution, verification, coordination, memory-write, memory-read, refusal.`;

export class Meter {
  readonly entries: LedgerEntry[] = [];
  #tallyOps = 0;
  #tallyMemory = 0;

  charge(component: LedgerComponent, actor: string, label: string, totalOps: number, memoryOps: number): LedgerEntry {
    if (!Number.isSafeInteger(totalOps) || !Number.isSafeInteger(memoryOps) || totalOps < 0 || memoryOps < 0 || memoryOps > totalOps) throw new Error(`bad charge ${label}`);
    const entry = { component, actor, label, totalOps, memoryOps, numerator: totalOps * SOFTWARE_OP_UNIT_COST + memoryOps * MEMORY_OP_UNIT_COST };
    this.entries.push(entry);
    this.#tallyOps += totalOps;
    this.#tallyMemory += memoryOps;
    return entry;
  }

  /** The running tally kept independently of the entry list. */
  tally() {
    return { totalOps: this.#tallyOps, memoryOps: this.#tallyMemory, numerator: this.#tallyOps * SOFTWARE_OP_UNIT_COST + this.#tallyMemory * MEMORY_OP_UNIT_COST };
  }
}

export function summarizeLedger(entries: readonly LedgerEntry[]) {
  const add = (items: readonly LedgerEntry[]) => items.reduce((sum, item) => ({ totalOps: sum.totalOps + item.totalOps, memoryOps: sum.memoryOps + item.memoryOps, numerator: sum.numerator + item.numerator }), { totalOps: 0, memoryOps: 0, numerator: 0 });
  const actors = [...new Set(entries.map((item) => item.actor))];
  return {
    byComponent: LEDGER_COMPONENTS.map((component) => ({ component, ...add(entries.filter((item) => item.component === component)) })),
    byActor: actors.map((actor) => ({ actor, ...add(entries.filter((item) => item.actor === actor)) })),
    total: add(entries),
  };
}

// ---------------------------------------------------------------------------
// Multiscale Dispatch Interface: the frozen V1.4 evidence

type V14Family = { id: string; chosen: string; chosenArm: string; adaptive: { numerator: number }; optimizedL0: number; l1Reuse: number; l2Reuse: number; bestFixed: string; suitability: string };
type V14Fixture = {
  fixture_sha256: string; frozenChoicesSha256: string; verdict: string; preregistrationHash: string;
  frozenChoices: { family: string; action: string; arm: string; unseparated: boolean }[];
  families: V14Family[];
  conditionA: { met: boolean; family: string }; conditionB: { met: boolean; witnesses: string[] };
};

const SHA_BLOCK = 64;
/** SHA-256 compressions for a message of `bytes` bytes (padding adds 1 byte plus an 8-byte length). */
export function shaBlocks(bytes: number): number {
  return Math.ceil((bytes + 9) / SHA_BLOCK);
}

export type PolicyEvidence = {
  readonly family: string;
  readonly action: ActionIdV13;
  readonly arm: ArmId;
  readonly level: string;
  readonly recordedExecutionNumerator: number;
  readonly recordedOptimizedL0: number;
  readonly recordedL1Reuse: number;
  readonly recordedL2Reuse: number;
  readonly scaledL1Family: string;
  readonly l2BenefitFamilies: readonly string[];
};

export class FrozenV14Policy {
  readonly #fixture: V14Fixture;
  readonly verified: { fixtureSha256: string; recomputed: string; frozenChoicesSha256: string; frozenRecomputed: string; matches: boolean; blocks: number };

  /** Reads the committed V1.4 fixture and verifies it against its recorded sha256 and the constant pinned in this file. */
  constructor(meter: Meter, root: string) {
    const text = readFileSync(join(root, V14_EVIDENCE_PATH), "utf8");
    const parsed = JSON.parse(text) as V14Fixture & Record<string, unknown>;
    const body = { ...parsed } as Record<string, unknown>;
    delete body.fixture_sha256;
    const canonical = stableJson(body);
    const recomputed = sha256Text(canonical);
    const frozenText = stableJson(parsed.frozenChoices);
    const frozenRecomputed = sha256Text(frozenText);
    const blocks = shaBlocks(Buffer.byteLength(canonical, "utf8")) + shaBlocks(Buffer.byteLength(frozenText, "utf8"));
    // Four 64-hex-digit compares: recomputed vs recorded and recorded vs pinned, for the fixture and for frozenChoices.
    const compareOps = 4 * 64;
    meter.charge("policy-lookup", "workspace-A", "verify the V1.4 fixture and frozenChoices sha256 (SHA-256 blocks + hash compares)", blocks + compareOps, blocks);
    const matches = recomputed === parsed.fixture_sha256 && parsed.fixture_sha256 === V14_EVIDENCE_SHA256
      && frozenRecomputed === parsed.frozenChoicesSha256 && parsed.frozenChoicesSha256 === V14_FROZEN_CHOICES_SHA256;
    this.verified = { fixtureSha256: parsed.fixture_sha256, recomputed, frozenChoicesSha256: parsed.frozenChoicesSha256, frozenRecomputed, matches, blocks };
    this.#fixture = parsed;
  }

  /** Per-dispatch lookup: scan every frozen choice (read the family word and compare, no early exit), then read the choice and its evidence. */
  lookup(meter: Meter, actor: string, family: string): PolicyEvidence | null {
    if (!this.verified.matches) return null;
    let found: V14Fixture["frozenChoices"][number] | null = null;
    let scanOps = 0;
    let scanMemory = 0;
    for (const choice of this.#fixture.frozenChoices) {
      scanMemory += 1;
      scanOps += 2;
      if (choice.family === family) found = choice;
    }
    const record = this.#fixture.families.find((item) => item.id === family) ?? null;
    // Reads: action, arm, and four recorded numerators (execution, optimized L0, L1-reuse, L2-reuse), plus the condition (a) family word and the (b) witness count.
    const reads = found && record ? 8 : 0;
    meter.charge("policy-lookup", actor, `frozen V1.4 choice for ${family} (scan ${this.#fixture.frozenChoices.length} entries, read ${reads} words)`, scanOps + reads, scanMemory + reads);
    if (!found || !record || found.arm !== record.chosenArm || found.action !== record.chosen) return null;
    const action = ACTIONS_V13.find((item) => item.id === found!.action);
    if (!action) return null;
    return {
      family,
      action: action.id,
      arm: action.arm,
      level: action.level,
      recordedExecutionNumerator: record.adaptive.numerator,
      recordedOptimizedL0: record.optimizedL0,
      recordedL1Reuse: record.l1Reuse,
      recordedL2Reuse: record.l2Reuse,
      scaledL1Family: this.#fixture.conditionA.family,
      l2BenefitFamilies: [...this.#fixture.conditionB.witnesses],
    };
  }

  frozenChoiceFor(family: string): string | null {
    return this.#fixture.frozenChoices.find((item) => item.family === family)?.action ?? null;
  }
}

// ---------------------------------------------------------------------------
// Typed dispatch

export type Permissions = {
  readonly allowedActions: readonly ActionIdV13[];
  /** Proxy-numerator budget for the execution component of this order. */
  readonly opBudget: number;
  readonly memoryNamespaces: readonly string[];
};

export type ExecuteOrder = {
  readonly kind: "execute";
  readonly orderId: string;
  readonly agentId: string;
  readonly family: string;
  readonly tasks: readonly V13Task[];
  readonly shape: { readonly runs: number; readonly epochsPerRun: number; readonly tasksPerEpoch: number };
  readonly permissions: Permissions;
  /** Namespace the verified outcome is returned to. */
  readonly returnNamespace: string;
  /** When set, the order asks for this action instead of the policy's choice (used only by the declared refusal probes). */
  readonly forceAction?: ActionIdV13;
};

export type RecallOrder = {
  readonly kind: "recall";
  readonly orderId: string;
  readonly agentId: string;
  readonly namespace: string;
  readonly permissions: Permissions;
};

export type Refusal = { readonly orderId: string; readonly agentId: string; readonly reason: string };

/** Permission gate: each check reads one stored permission word and compares it (no early exit). */
function gate(meter: Meter, component: LedgerComponent, actor: string, label: string, permissions: Permissions, action: ActionIdV13 | null, expectedCost: number | null, namespaces: readonly string[]): string[] {
  const reasons: string[] = [];
  let compares = 0;
  if (action !== null) {
    let allowed = false;
    for (const item of permissions.allowedActions) {
      compares += 1;
      if (item === action) allowed = true;
    }
    if (!allowed) reasons.push(`action ${action} is outside the allowed scales (${permissions.allowedActions.join(", ")})`);
  }
  if (expectedCost !== null) {
    compares += 1;
    if (expectedCost > permissions.opBudget) reasons.push(`expected cost ${expectedCost} exceeds the op budget ${permissions.opBudget}`);
  }
  for (const namespace of namespaces) {
    let allowed = false;
    for (const item of permissions.memoryNamespaces) {
      compares += 1;
      if (item === namespace) allowed = true;
    }
    if (!allowed) reasons.push(`memory namespace ${namespace} is outside the allowed namespaces (${permissions.memoryNamespaces.join(", ")})`);
  }
  meter.charge(component, actor, label, 2 * compares, compares);
  return reasons;
}

// ---------------------------------------------------------------------------
// Verifiable outcome

export function bitExact(arm: ArmRecord): boolean {
  return arm.verifiedOutcomes === arm.tasks && arm.bitExactMatches === arm.cells && arm.faceMismatches === 0 && arm.v0ProbesRejected === arm.cells
    && arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.memoryProbeCases.every((item) => item.passed) && arm.channelsSumToTotal;
}

export type ExecuteOutcome = {
  readonly orderId: string;
  readonly agentId: string;
  readonly family: string;
  readonly policy: PolicyEvidence;
  readonly action: ActionIdV13;
  readonly arm: ArmId;
  readonly level: string;
  readonly tasks: number;
  readonly cells: number;
  readonly verifiedOutcomes: number;
  readonly bitExactMatches: number;
  readonly faceMismatches: number;
  readonly v0ProbesRejected: number;
  readonly memoryProbesRejected: number;
  readonly memoryProbesAdversarial: number;
  readonly childComputationsAvoided: number;
  readonly compositeReuses: number;
  readonly executionNumerator: number;
  readonly executionTotalOps: number;
  readonly executionMemoryOps: number;
  readonly referenceNumerator: number;
  readonly withinBudget: boolean;
  readonly bitExact: boolean;
  readonly privateReads: { readonly attempts: number; readonly refused: number };
};

const AUDIT_FIELDS = 7;

/** One agent executes one order independently: policy lookup, permission gate, execution in the driver, outcome audit. */
export function executeOrder(meter: Meter, policy: FrozenV14Policy, order: ExecuteOrder, sharedBudgetRemaining: number | null): { outcome: ExecuteOutcome | null; refusal: Refusal | null } {
  const actor = order.agentId;
  // Dispatch: the order header (order id, agent, family, kind, shape x3, return namespace) is written once and read once by the agent.
  meter.charge("dispatch", actor, `issue order ${order.orderId} (8 header words written and read)`, 16, 16);
  const evidence = policy.lookup(meter, actor, order.family);
  if (!evidence) return { outcome: null, refusal: { orderId: order.orderId, agentId: actor, reason: "the frozen V1.4 evidence did not verify or has no choice for this family" } };
  const action = order.forceAction ?? evidence.action;
  const expected = order.forceAction ? null : evidence.recordedExecutionNumerator;
  const reasons = gate(meter, order.forceAction ? "refusal" : "dispatch", actor, `permission gate for ${order.orderId}`, order.permissions, action, expected, [order.returnNamespace]);
  if (sharedBudgetRemaining !== null && expected !== null) {
    meter.charge("coordination", actor, `compare expected cost with the shared budget left after the peer's receipt`, 1, 0);
    if (expected > sharedBudgetRemaining) reasons.push(`expected cost ${expected} exceeds the shared budget left (${sharedBudgetRemaining})`);
  }
  if (order.forceAction && reasons.length === 0) reasons.push("a forced action is only used by refusal probes");
  if (reasons.length > 0) return { outcome: null, refusal: { orderId: order.orderId, agentId: actor, reason: reasons.join("; ") } };
  const { runs, epochsPerRun, tasksPerEpoch } = order.shape;
  const arms: ArmId[] = evidence.arm === "flat" ? ["flat"] : [evidence.arm, "flat"];
  const records = measureTasks(order.tasks, arms, runs, epochsPerRun, tasksPerEpoch);
  const record = records.find((item) => item.id === evidence.arm)!;
  const reference = records.find((item) => item.id === "flat")!;
  if (record.proxy.numerator !== record.totalOps * SOFTWARE_OP_UNIT_COST + record.proxy.memoryOps * MEMORY_OP_UNIT_COST) throw new Error("driver proxy drifted");
  meter.charge("execution", actor, `${evidence.action} (${evidence.arm}) on ${order.tasks.length} tasks of ${order.family}`, record.totalOps, record.proxy.memoryOps);
  meter.charge("verification", actor, `bit-exact reference: plain flat recomputation of the same ${order.tasks.length} tasks (the driver's audit reference)`, reference.totalOps, reference.proxy.memoryOps);
  // Private child-state reads: the existing V1.0 seal test and the V1.3 parent-sees-ports-only test on fresh children.
  const v10 = assertV10SealRejectsPrivateRead();
  const v13 = assertV13ParentSeesPortsOnly(createV10Children(Array.from({ length: 16 }, () => new Level0Cell()), { commitInPlace: true }, [null, null, null, null]));
  const attempts = v10.attempts + v13.attempts;
  const refused = v10.attempts + v13.refused;
  meter.charge("refusal", actor, `private child-state read attempts (${attempts}), each refused by the seal`, attempts, 0);
  // Workspace A Verify: read the seven audit words of the outcome and compare each with its required value.
  meter.charge("verification", "workspace-A", `audit ${order.orderId}: ${AUDIT_FIELDS} outcome words read and compared`, 2 * AUDIT_FIELDS, AUDIT_FIELDS);
  const exact = bitExact(record) && bitExact(reference);
  meter.charge("verification", "workspace-A", `budget check for ${order.orderId}: execution numerator vs op budget`, 2, 1);
  const outcome: ExecuteOutcome = {
    orderId: order.orderId,
    agentId: actor,
    family: order.family,
    policy: evidence,
    action: evidence.action,
    arm: evidence.arm,
    level: evidence.level,
    tasks: record.tasks,
    cells: record.cells,
    verifiedOutcomes: record.verifiedOutcomes,
    bitExactMatches: record.bitExactMatches,
    faceMismatches: record.faceMismatches,
    v0ProbesRejected: record.v0ProbesRejected,
    memoryProbesRejected: record.memoryProbesRejected,
    memoryProbesAdversarial: record.memoryProbesAdversarial,
    childComputationsAvoided: record.childComputationsAvoided,
    compositeReuses: record.compositeReuses,
    executionNumerator: record.proxy.numerator,
    executionTotalOps: record.totalOps,
    executionMemoryOps: record.proxy.memoryOps,
    referenceNumerator: reference.proxy.numerator,
    withinBudget: record.proxy.numerator <= order.permissions.opBudget,
    bitExact: exact,
    privateReads: { attempts, refused },
  };
  return { outcome, refusal: null };
}

// ---------------------------------------------------------------------------
// Coordination through the existing tetrahedral interface

/** 16 receipt words, each a feature word 1..250 (base-250 digit + 1), laid out as four ports of four words. */
export type Receipt = { readonly agent: number; readonly family: number; readonly action: number; readonly exact: number; readonly spend: number; readonly verified: number; readonly tasks: number; readonly retained: number; readonly namespace: number; readonly sequence: number };

function digits(value: number, count: number): number[] {
  if (!Number.isSafeInteger(value) || value < 0 || value >= 250 ** count) throw new Error("receipt value does not fit its words");
  const out: number[] = [];
  let rest = value;
  for (let index = 0; index < count; index += 1) {
    out.push((rest % 250) + 1);
    rest = Math.floor(rest / 250);
  }
  return out;
}

function undigits(words: readonly number[]): { value: number; ops: number } {
  let value = 0;
  let ops = 0;
  for (let index = words.length - 1; index >= 0; index -= 1) {
    value = value * 250 + (words[index]! - 1);
    ops += 3;
  }
  return { value, ops };
}

export function encodeReceipt(receipt: Receipt): PortMessages {
  return [
    [receipt.agent + 1, receipt.family + 1, receipt.action + 1, receipt.exact + 1],
    digits(receipt.spend, 4),
    [...digits(receipt.verified, 2), ...digits(receipt.tasks, 2)],
    [...digits(receipt.retained, 2), receipt.namespace + 1, receipt.sequence + 1],
  ];
}

export function decodeReceipt(messages: PortMessages): { receipt: Receipt; ops: number } {
  const [p0, p1, p2, p3] = messages;
  const parts = [undigits([p0[0]!]), undigits([p0[1]!]), undigits([p0[2]!]), undigits([p0[3]!]), undigits(p1), undigits(p2.slice(0, 2)), undigits(p2.slice(2)), undigits(p3.slice(0, 2)), undigits([p3[2]!]), undigits([p3[3]!])];
  const [agent, family, action, exact, spend, verified, tasks, retained, namespace, sequence] = parts.map((item) => item.value) as [number, number, number, number, number, number, number, number, number, number];
  return { receipt: { agent, family, action, exact, spend, verified, tasks, retained, namespace, sequence }, ops: parts.reduce((sum, item) => sum + item.ops, 0) };
}

function sameView(left: CommittedView, right: CommittedView): { match: boolean; ops: number } {
  let match = true;
  let ops = 0;
  for (let index = 0; index < 4; index += 1) { ops += 1; if (left.ports[index] !== right.ports[index]) match = false; }
  for (let index = 0; index < 6; index += 1) { ops += 1; if (left.edges[index] !== right.edges[index]) match = false; }
  ops += 1;
  if (left.outcome !== right.outcome) match = false;
  if (ops !== INTERFACE_COMPARE_OPS) throw new Error("interface compare drifted");
  return { match, ops };
}

function channelUnit() {
  const cells = [new Level0Cell(), new Level0Cell(), new Level0Cell(), new Level0Cell()] as const;
  return sealV10Child(new Level1ClusterV10(cells, { commitInPlace: true }, null));
}

export type Exchange = { readonly from: string; readonly to: string; readonly words: readonly number[]; readonly senderView: CommittedView; readonly receiverView: CommittedView; readonly viewsMatch: boolean; readonly decoded: Receipt; readonly decodedMatches: boolean; readonly privateReadRefused: boolean; readonly ops: number };

/**
 * Sender drives its receipt through a sealed Level 1 unit (load, step, commit: the tetrahedral interface) and publishes the committed view.
 * The receiver loads the same port words into its own sealed unit, compares the two committed views word for word, then decodes the words.
 * Neither side reads the other's unit beyond the interface; one private read on the sender's unit is attempted and must be refused.
 */
export function exchange(meter: Meter, from: string, to: string, receipt: Receipt): Exchange {
  const messages = encodeReceipt(receipt);
  const sender = channelUnit();
  sender.load(messages);
  sender.step();
  const senderView = sender.commit();
  const receiver = channelUnit();
  receiver.load(messages);
  receiver.step();
  const receiverView = receiver.commit();
  const compared = sameView(senderView, receiverView);
  const decoded = decodeReceipt(messages);
  let privateReadRefused = false;
  try {
    void (sender as unknown as Record<string, unknown>).auditWitnesses;
  } catch (error) {
    privateReadRefused = error instanceof Error && error.message.startsWith("child internal state is not readable");
  }
  const sendOps = totalFromAccounting(sender.accounting());
  const receiveOps = totalFromAccounting(receiver.accounting());
  const ops = sendOps + receiveOps + compared.ops + decoded.ops + 1;
  meter.charge("coordination", from, `send receipt to ${to}: sealed Level 1 unit load, step, commit (16 port words)`, sendOps, 0);
  meter.charge("coordination", to, `receive from ${from}: own sealed unit on the same port words, ${INTERFACE_COMPARE_OPS} view compares, decode, 1 refused private read`, receiveOps + compared.ops + decoded.ops + 1, 0);
  return { from, to, words: messages.flat(), senderView, receiverView, viewsMatch: compared.match, decoded: decoded.receipt, decodedMatches: stableJson(decoded.receipt) === stableJson(receipt), privateReadRefused, ops };
}

// ---------------------------------------------------------------------------
// Memory return: the existing `.self()` store (V1.0 PersistentSelfStore) and its persistence image

export type ChildInput = { readonly slot: number; readonly taskId: string; readonly features: readonly (readonly number[])[] };

/** The 16 inbound words of each Level 1 child of a task, in the same cell order the driver uses. */
export function childInputs(tasks: readonly V13Task[]): ChildInput[] {
  const out: ChildInput[] = [];
  for (const task of tasks) {
    for (let slot = 0; slot < CHILD_COUNT; slot += 1) {
      const cells = task.cells.filter((cell) => cell.cluster === slot).sort((left, right) => left.cell - right.cell);
      out.push({ slot, taskId: task.taskId, features: cells.map((cell) => [...cell.features]) });
    }
  }
  return out;
}

/** Pure V0 reference for one child: cell steps, received edge residues folded, and the V0.9 derived committed view. Ops are counted. */
function referenceFor(input: ChildInput): { witnesses: AuditWitness[]; view: CommittedView; ops: number } {
  const computed = input.features.map((features) => step(features as Parameters<typeof step>[0]));
  let ops = computed.reduce((sum, item) => sum + item.computeOps, 0);
  const witnesses: AuditWitness[] = computed.map((item, index) => {
    const received: number[] = [];
    for (const bond of FOUR_CELL.bonds) {
      if (bond.b === index) { received.push(edgePayload(computed[bond.a]!.state, bond.aEdge)); ops += 2; }
      if (bond.a === index) { received.push(edgePayload(computed[bond.b]!.state, bond.bEdge)); ops += 2; }
    }
    const folded = foldReceived(item.outcome, received);
    ops += folded.ops;
    return { state: item.state, faces: item.faces, outcome: folded.outcome };
  });
  const entry = deriveEntry(input.features.flat(), computed.map((item) => item.state));
  return { witnesses, view: { level: 1, ports: entry.view.ports, edges: entry.view.edges, outcome: entry.view.outcome }, ops };
}

function compareWitness(left: AuditWitness, right: AuditWitness): { match: boolean; ops: number } {
  let match = true;
  let ops = 0;
  for (let index = 0; index < 4; index += 1) { ops += 1; if (left.state[index] !== right.state[index]) match = false; }
  for (let index = 0; index < 4; index += 1) { ops += 1; if (left.faces[index] !== right.faces[index]) match = false; }
  ops += 1;
  if (left.outcome !== right.outcome) match = false;
  if (ops !== WITNESS_COMPARE_OPS) throw new Error("witness compare drifted");
  return { match, ops };
}

export type Namespace = { readonly name: string; readonly owner: string; readonly images: readonly L1Image[]; readonly records: number; readonly sourceOrder: string };

/** Workspace A memory: named namespaces, each the four per-child-slot persistence images of the existing `.self()` store. */
export class WorkspaceMemory {
  readonly #namespaces = new Map<string, Namespace>();

  put(namespace: Namespace): void {
    this.#namespaces.set(namespace.name, namespace);
  }

  get(name: string): Namespace | null {
    return this.#namespaces.get(name) ?? null;
  }

  names(): string[] {
    return [...this.#namespaces.keys()];
  }
}

const STORE_MODE = { cheapVerify: true } as const;

type DriveResult = { path: string; view: CommittedView; witnesses: readonly AuditWitness[]; unitOps: number };

function driveChild(store: PersistentSelfStore, input: ChildInput): DriveResult {
  const cells = [new Level0Cell(), new Level0Cell(), new Level0Cell(), new Level0Cell()] as const;
  const unit = new Level1ClusterV10(cells, { commitInPlace: true }, store, "COMPUTE_ONLY");
  unit.configure("REUSE_AND_RECORD");
  unit.load(input.features.map((features) => [...features]) as unknown as PortMessages);
  unit.step();
  const view = unit.commit();
  return { path: unit.path(), view, witnesses: unit.auditWitnesses(), unitOps: totalFromAccounting(unit.accounting()) + unit.controlOps() };
}

export type Retention = { readonly namespace: string; readonly retained: boolean; readonly reason: string | null; readonly records: number; readonly writes: number; readonly verifiedInputs: number; readonly inputs: number; readonly storeOps: number; readonly computeOps: number };

/**
 * Return a verified outcome to memory. Gate: the outcome must be bit-exact and within budget; otherwise nothing is written.
 * Retained: the Level 1 child outcomes of the order's last epoch (declared before the run), driven through Level 1 units that
 * write `.self()` records, each audited against the pure V0 reference before the store is persisted.
 */
export function retain(meter: Meter, memory: WorkspaceMemory, outcome: ExecuteOutcome | { bitExact: false; withinBudget: boolean; agentId: string; orderId: string }, order: ExecuteOrder, finalEpoch: readonly V13Task[]): Retention {
  const actor = order.agentId;
  meter.charge("memory-write", actor, `retention gate for ${order.orderId}: read bit-exact and budget flags`, 4, 2);
  if (!outcome.bitExact || !outcome.withinBudget) {
    meter.charge("refusal", actor, `retention refused for ${order.orderId}: outcome not verified`, 1, 0);
    return { namespace: order.returnNamespace, retained: false, reason: "outcome is not bit-exact or not within budget", records: 0, writes: 0, verifiedInputs: 0, inputs: 0, storeOps: 0, computeOps: 0 };
  }
  const stores = Array.from({ length: CHILD_COUNT }, () => new PersistentSelfStore(STORE_MODE));
  const inputs = childInputs(finalEpoch);
  let computeOps = 0;
  let verifyOps = 0;
  let verifiedInputs = 0;
  for (const input of inputs) {
    const driven = driveChild(stores[input.slot]!, input);
    computeOps += driven.unitOps;
    const reference = referenceFor(input);
    verifyOps += reference.ops;
    const view = sameView(driven.view, reference.view);
    verifyOps += view.ops;
    let ok = view.match;
    driven.witnesses.forEach((witness, index) => {
      const compared = compareWitness(witness, reference.witnesses[index]!);
      verifyOps += compared.ops;
      if (!compared.match) ok = false;
    });
    if (ok) verifiedInputs += 1;
  }
  if (verifiedInputs !== inputs.length) {
    meter.charge("refusal", actor, `retention refused for ${order.orderId}: a child record failed its audit`, 1, 0);
    return { namespace: order.returnNamespace, retained: false, reason: "a child record failed its reference audit", records: 0, writes: 0, verifiedInputs, inputs: inputs.length, storeOps: 0, computeOps };
  }
  const images = stores.map((store) => store.persist(null));
  const storeOps = stores.reduce((sum, store) => sum + l1MemoryOps(store.counters), 0);
  const writes = stores.reduce((sum, store) => sum + store.counters.writes, 0);
  const records = stores.reduce((sum, store) => sum + store.liveRecords(), 0);
  meter.charge("memory-write", actor, `${inputs.length} child inputs driven through Level 1 units that write .self() records (cell compute, ports, commit)`, computeOps, 0);
  meter.charge("memory-write", actor, `.self() store ops: ${writes} record writes, lookups, and persistence of ${records} records`, storeOps, storeOps);
  meter.charge("verification", actor, `audit of the ${inputs.length} retained child outcomes against the pure V0 reference`, verifyOps, 0);
  memory.put({ name: order.returnNamespace, owner: actor, images, records, sourceOrder: order.orderId });
  return { namespace: order.returnNamespace, retained: true, reason: null, records, writes, verifiedInputs, inputs: inputs.length, storeOps, computeOps };
}

export type Recall = { readonly orderId: string; readonly agentId: string; readonly namespace: string; readonly served: number; readonly hits: number; readonly crossRunHits: number; readonly misses: number; readonly rejections: number; readonly writes: number; readonly bitExact: number; readonly storeOps: number; readonly unitOps: number; readonly verifyOps: number };

/**
 * The next agent action consults memory: load the namespace's persistence images into fresh `.self()` stores and re-serve the
 * retained child inputs through Level 1 units with REUSE_AND_RECORD. A hit is admitted only after the store's own identity,
 * condition, generation, and witness-chain gates. Every served view is audited against the pure V0 reference.
 */
export function recall(meter: Meter, memory: WorkspaceMemory, order: RecallOrder, inputs: readonly ChildInput[]): { recall: Recall | null; refusal: Refusal | null } {
  const actor = order.agentId;
  meter.charge("dispatch", actor, `issue recall order ${order.orderId} (4 header words written and read)`, 8, 8);
  const reasons = gate(meter, "dispatch", actor, `namespace gate for ${order.orderId}`, order.permissions, null, null, [order.namespace]);
  const stored = memory.get(order.namespace);
  if (reasons.length > 0 || !stored) {
    meter.charge("refusal", actor, `recall ${order.orderId} refused`, 1, 0);
    return { recall: null, refusal: { orderId: order.orderId, agentId: actor, reason: reasons.length > 0 ? reasons.join("; ") : "namespace is empty" } };
  }
  const stores = stored.images.map((image) => new PersistentSelfStore(STORE_MODE, JSON.parse(JSON.stringify(image)) as L1Image));
  let unitOps = 0;
  let verifyOps = 0;
  let exact = 0;
  for (const input of inputs) {
    const driven = driveChild(stores[input.slot]!, input);
    unitOps += driven.unitOps;
    const reference = referenceFor(input);
    verifyOps += reference.ops;
    const view = sameView(driven.view, reference.view);
    verifyOps += view.ops;
    let ok = view.match;
    driven.witnesses.forEach((witness, index) => {
      const compared = compareWitness(witness, reference.witnesses[index]!);
      verifyOps += compared.ops;
      if (!compared.match) ok = false;
    });
    if (ok) exact += 1;
  }
  const sum = (key: "verifiedHits" | "crossRunHits" | "misses" | "rejections" | "writes") => stores.reduce((total, store) => total + store.counters[key], 0);
  const storeOps = stores.reduce((total, store) => total + l1MemoryOps(store.counters), 0);
  meter.charge("memory-read", actor, `${order.namespace}: load images, lookups, identity/condition/generation gates, witness-chain admission, touches`, storeOps, storeOps);
  meter.charge("memory-read", actor, `${inputs.length} Level 1 units serving from memory (feature crossing, control word, commit)`, unitOps, 0);
  meter.charge("verification", actor, `audit of ${inputs.length} served child outcomes against the pure V0 reference`, verifyOps, 0);
  return {
    recall: { orderId: order.orderId, agentId: actor, namespace: order.namespace, served: inputs.length, hits: sum("verifiedHits"), crossRunHits: sum("crossRunHits"), misses: sum("misses"), rejections: sum("rejections"), writes: sum("writes"), bitExact: exact, storeOps, unitOps, verifyOps },
    refusal: null,
  };
}

/** Adversarial memory probe: one word of one retained record is altered in a copy of the image; the store must reject it at admission. */
export function tamperProbe(meter: Meter, memory: WorkspaceMemory, actor: string, namespace: string, input: ChildInput): { rejected: boolean; path: string; reasons: number } {
  const stored = memory.get(namespace);
  if (!stored) throw new Error("tamper probe needs a retained namespace");
  const image = JSON.parse(JSON.stringify(stored.images[input.slot]!)) as { slots: { record: { cells: { state: number[] }[] } | null }[] };
  const target = image.slots.find((slot) => slot.record !== null);
  if (!target || !target.record) throw new Error("no record to tamper");
  target.record.cells[0]!.state[0] = (target.record.cells[0]!.state[0]! + 1) & 65535;
  const store = new PersistentSelfStore(STORE_MODE, image as unknown as L1Image);
  const identity = (image.slots.find((slot) => slot.record !== null)!.record as unknown as { identity: number[] }).identity;
  const probeInput: ChildInput = { slot: input.slot, taskId: "tamper-probe", features: [identity.slice(0, 4), identity.slice(4, 8), identity.slice(8, 12), identity.slice(12, 16)] };
  const driven = driveChild(store, probeInput);
  const storeOps = l1MemoryOps(store.counters);
  meter.charge("refusal", actor, `tamper probe on ${namespace}: altered record loaded, admission chain rejects it, child recomputes`, storeOps + driven.unitOps, storeOps);
  return { rejected: store.counters.rejections === 1 && driven.path === "rejected-then-computed", path: driven.path, reasons: store.counters.invalidatedAtAdmission };
}

/**
 * Agent Runtime milestone (AR-1) pre-registered demonstration. One Workspace A plan dispatches two agents on a mixed
 * workload: agent-1 on the V1.4 family where Level 1 reuse is advantageous (shared-clusters-scaled), agent-2 on a V1.4
 * family where optimized Level 0 is correct (mixed-recurrence). Fresh seeds, sealed before any run.
 * The V1.4 fixture is read and verified, never re-run or written. Software operation counts only (proxy, not market price).
 */
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seal, sha256Text, stableJson } from "../hash";
import { MEMORY_OP_UNIT_COST, PROXY_PRICE_LABEL, SOFTWARE_OP_UNIT_COST } from "../virtual-silicon/benchmark-v03";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "../virtual-silicon/skip-recovery";
import { unlockDriver } from "../virtual-silicon/driver-v13";
import { ACTIONS_V13 } from "../virtual-silicon/estimator-v13";
import { FRESH_SEEDS_V14, buildVirtualSiliconV14Tasks, familyForV14, seedsForV14 } from "../virtual-silicon/suite-v14";
import type { V13Task } from "../virtual-silicon/suite-v13";
import {
  COST_RULE_AR1,
  FrozenV14Policy,
  LEDGER_COMPONENTS,
  Meter,
  V14_EVIDENCE_PATH,
  V14_EVIDENCE_SHA256,
  V14_FROZEN_CHOICES_SHA256,
  WorkspaceMemory,
  childInputs,
  exchange,
  executeOrder,
  recall,
  retain,
  summarizeLedger,
  tamperProbe,
  type ExecuteOrder,
  type ExecuteOutcome,
  type Permissions,
  type RecallOrder,
} from "./runtime-ar1";

export const AR1_FIXTURE_PATH = "fixtures/agent-runtime/agent-runtime-ar1.json";
export const AR1_PREREG_PATH = "fixtures/agent-runtime/agent-runtime-ar1-prereg.json";
export const AR1_DEMO_COMMAND = "npm run agent-runtime:demo";
export const AR1_CHECK_COMMAND = "npm run check:agent-runtime";
export const AR1_NAME = "Agent Runtime milestone (AR-1), the software milestone after V1.4";
export const AR1_TITLE = "Agent Runtime and Multiscale Dispatch Interface";

export type VerdictAR1 = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";

/** Fresh seeds: 15061001 + 12k, as many as the V1.4 task builder needs. The check proves they were never used in V0-V1.4. */
export const SEED_BASE_AR1 = 15061001;
export const SEED_STEP_AR1 = 12;
export const FRESH_SEEDS_AR1: readonly number[] = Array.from({ length: FRESH_SEEDS_V14.length }, (_, k) => SEED_BASE_AR1 + SEED_STEP_AR1 * k);

export const AGENT_1 = { id: "agent-1", family: "shared-clusters-scaled", expectedAction: "L1-reuse", namespace: "agent-1/self", allowedActions: ["L0-recompute", "L1-reuse"] } as const;
export const AGENT_2 = { id: "agent-2", family: "mixed-recurrence", expectedAction: "L0-recompute", namespace: "agent-2/self", allowedActions: ["L0-recompute"] } as const;
export const DEMO_FAMILIES = [AGENT_1.family, AGENT_2.family] as const;

export const LOOP_AR1 = [
  { id: "A", name: "Workspace / Aethel Node", steps: ["Supervise", "Remember", "Plan", "Verify"] },
  { id: "B", name: "Workbench / Agent Runtime", steps: ["Dispatch", "Execute", "Coordinate", "Measure"] },
  { id: "VMS", name: "Virtual Multiscale Silicon", steps: ["L0", "L1", "L2", "Verified computation"] },
  { id: "M", name: "Measured outcomes", steps: ["verified recursive memory", "next agent action"] },
] as const;

export const DISPATCH_RULE_AR1 =
  "Typed dispatch. An execute order names one agent, one V1.4 family, its tasks and shape, a return namespace, and explicit permissions: allowed scale actions (from L0-recompute, L0-recompute-loops, L2-delegate-recompute, L1-reuse, L2-reuse), an op budget (proxy numerator for the execution component), and allowed memory namespaces. The agent looks up the frozen V1.4 choice for the family, then the permission gate compares the action against every allowed action, the expected cost (the V1.4 recorded execution numerator) against the budget, and the return namespace against every allowed namespace. Anything outside is refused before execution, and the refusal and its gate ops are charged. A recall order names one namespace and passes the same namespace gate.";

export const POLICY_RULE_AR1 =
  `Multiscale dispatch consults the committed V1.4 fixture (${V14_EVIDENCE_PATH}) only. Workspace A re-hashes its canonical body and requires fixture_sha256 = ${V14_EVIDENCE_SHA256} and frozenChoicesSha256 = ${V14_FROZEN_CHOICES_SHA256}; the dispatch is refused if either differs. Per order the agent scans every frozen choice (8 entries), then reads the action, the arm, and the recorded evidence (execution, optimized L0, L1-reuse, and L2-reuse numerators; the scaled L1 family of condition (a); the L2-benefit families of condition (b)). The agent executes the frozen arm in the unchanged V1.3 / V1.4 driver. V1.4 is not re-run and no V1.x file is written. Hash and lookup ops are charged to policy-lookup.`;

export const COORDINATION_RULE_AR1 =
  "Coordination uses the existing tetrahedral interface only. Workspace A gives both agents one shared op budget (the sum of their two budgets). After agent-1 returns, it sends a 16-word receipt (agent, family, action, bit-exact flag, execution numerator, verified outcomes, tasks, retained records, namespace, sequence; each word a feature word 1..250) as the four port messages of a sealed Level 1 unit (load, step, commit). Agent-2 loads the same port words into its own sealed unit, compares the two committed views word for word (11 compares), decodes the receipt, and checks its own expected cost against the shared budget left before it executes. Agent-2 then acknowledges with its own receipt the same way. One private read of the sender's unit is attempted on each exchange and must be refused. All unit, compare, and decode ops are charged to coordination.";

export const MEMORY_RULE_AR1 =
  "Memory return uses the existing .self() store: the V1.0 PersistentSelfStore (capacity 32 per child slot, identity, condition, generation, and witness-chain gates) and its L1Image persistence format, one image per child slot, held under the agent's namespace. Only a bit-exact, within-budget outcome is retained; anything else is refused and charged. What is retained (declared before the run): the Level 1 child outcomes of the order's last epoch (4 tasks x 4 child slots), driven through Level 1 units with REUSE_AND_RECORD that write the records, each audited against the pure V0 reference before persist. The next agent action is a recall order per agent: Workspace A reads the namespace's record count, then the agent loads the images into fresh stores and re-serves the same child inputs; each is served only after the store's own gates and witness-chain admission and is audited against the pure V0 reference. Write, persist, load, lookup, gate, admission, and touch ops are charged to memory-write and memory-read.";

export const PROBE_RULE_AR1 =
  "Declared refusal probes, each must be refused and charged: P1 agent-1 asks to run L2-reuse on its family (outside its allowed scales). P2 agent-2 asks to recall agent-1/self (outside its allowed namespaces). P3 agent-2 is dispatched on shared-clusters-scaled with its own permissions (the frozen choice L1-reuse is outside its scales and the recorded cost exceeds its budget). P4 an outcome that is not bit-exact is offered for retention. P5 one word of one record in a copy of agent-1/self is altered; the store must reject it at admission. P6 private child-state reads on sealed units (the V1.0 seal test and the V1.3 parent-sees-ports-only test, on every execute order) must all be refused.";

export const SUCCESS_RULE_AR1 =
  "Success, all of: (S1) both agents' outcomes are bit-exact: every task verified, every cell bit-exact, no face mismatch, every V0 probe rejected, every adversarial memory probe rejected, ledger channels sum, and the reference arm is bit-exact too. (S2) each agent's executed action equals the frozen V1.4 policy's choice for its family read from the fixture (agent-1 L1-reuse on shared-clusters-scaled, agent-2 L0-recompute on mixed-recurrence), and each execution stays within its op budget. (S3) every cost is counted: the ledger entries sum to the independent running tally; the component subtotals and the actor subtotals each sum to the total; each of the eight components (dispatch, policy-lookup, execution, verification, coordination, memory-write, memory-read, refusal) is charged; the execution component equals the two driver numerators. (S4) both outcomes are retained in their namespaces and the next action reads them back: for each agent, every retained child input is served from memory (verified hits = served, cross-run hits = served, 0 misses, 0 rejections, 0 writes) and every served outcome is bit-exact against the pure V0 reference. (S5) both port exchanges have matching committed views and decoded receipts, and each refuses the private read. (S6) probes P1-P6 are all refused.";

export const VERDICT_RULE_AR1 =
  "INSUFFICIENT_EVIDENCE if the V1.4 evidence does not verify (fixture or frozenChoices sha256 mismatch, or a demo family has no frozen choice), or if two full runs of the demo are not identical; nothing can be concluded then. Otherwise MET if S1-S6 all hold, and NOT MET if any fails. No rule, budget, permission, family, or retention set may change after a run on the AR-1 seeds.";

export const SMOKE_DISCLOSURE_AR1 =
  "Pre-seal smoke tests, disclosed: before this file was sealed, the full demo pipeline was run three times on the V1.4 fresh seeds (FRESH_SEEDS_V14, already public in the V1.4 fixture), never on the AR-1 seeds, to find wiring errors. The first run found no code error. Between the first and second runs one change was made, before any AR-1 seed was run: the plan reads its op budgets from the sealed preregistration (charged as plan-constant reads) instead of re-reading the V1.4 fixture outside the ledger; the second and third runs used the same code. All six criteria held in all three runs. Smoke results are not evidence for this milestone, because those seeds are the V1.4 seeds and reproduce V1.4 by definition. No AR-1 seed was run before sealing, and nothing was tuned after an AR-1 result.";

export const CAVEAT_AR1 =
  "Honest caveat, recorded before the run: V1.4 showed that proxy costs are operation counts of the declared schedule and do not depend on the seeds, and the agents' choices are read from the frozen V1.4 policy. Matching the policy and staying within a budget equal to the V1.4 recorded numerator is therefore largely by construction. This demonstration proves the operational wiring (typed dispatch, permissions, policy lookup, coordination, verified memory return, and a full ledger), not new optimization evidence.";

export const BOUNDARY_AR1 =
  "Software simulation only. Not a customer-facing agent product, and customer acquisition is not claimed. Power needs real board. Acquisition gate LOCKED (0 of 5). 4D-SCP STUB only, not called. Level 4 untouched. No PHI. No clinical claims.";

function repoRoot(): string {
  return join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "..");
}

function permissionsFor(agent: typeof AGENT_1 | typeof AGENT_2, budget: number): Permissions {
  return { allowedActions: [...agent.allowedActions], opBudget: budget, memoryNamespaces: [agent.namespace] };
}

/** Budgets are the V1.4 recorded execution numerators of the frozen choices, read from the fixture before sealing. */
export function budgetsAR1(root = repoRoot()) {
  const policy = new FrozenV14Policy(new Meter(), root);
  const one = policy.lookup(new Meter(), AGENT_1.id, AGENT_1.family);
  const two = policy.lookup(new Meter(), AGENT_2.id, AGENT_2.family);
  if (!one || !two) throw new Error("the V1.4 evidence does not verify");
  return { agent1: one.recordedExecutionNumerator, agent2: two.recordedExecutionNumerator, shared: one.recordedExecutionNumerator + two.recordedExecutionNumerator, choices: { [AGENT_1.family]: one.action, [AGENT_2.family]: two.action } };
}

export function preregistrationBodyAR1() {
  const budgets = budgetsAR1();
  return {
    format: "agent-runtime-ar1-preregistration",
    milestone: "AR-1",
    name: AR1_NAME,
    title: AR1_TITLE,
    status: "PREREGISTERED — SOFTWARE SIMULATION",
    hardware_correspondence: "V1.5 Hardware correspondence stays PROPOSED and unchanged",
    loop: LOOP_AR1,
    v14_evidence: { path: V14_EVIDENCE_PATH, fixture_sha256: V14_EVIDENCE_SHA256, frozenChoicesSha256: V14_FROZEN_CHOICES_SHA256, frozen_choices_for_demo: budgets.choices },
    agents: [AGENT_1, AGENT_2].map((agent, index) => ({
      id: agent.id,
      family: agent.family,
      expected_action: agent.expectedAction,
      permissions: { allowed_actions: [...agent.allowedActions], op_budget: index === 0 ? budgets.agent1 : budgets.agent2, memory_namespaces: [agent.namespace] },
      op_budget_source: "the V1.4 recorded execution numerator of the frozen choice for this family",
      shape: { ...familyForV14(agent.family).shape },
      seeds: seedsForV14(agent.family, FRESH_SEEDS_AR1),
    })),
    shared_budget: budgets.shared,
    fresh_seeds: [...FRESH_SEEDS_AR1],
    seed_rule: `${FRESH_SEEDS_AR1.length} seeds, ${SEED_BASE_AR1} + ${SEED_STEP_AR1}k for k = 0..${FRESH_SEEDS_AR1.length - 1}, passed to the unchanged V1.4 task builder; only the two demo families are run. Never used: seeds 9 and 13 and every number in every fixture and script of V0-V1.4; the check asserts it.`,
    rules: { dispatch: DISPATCH_RULE_AR1, policy: POLICY_RULE_AR1, coordination: COORDINATION_RULE_AR1, memory: MEMORY_RULE_AR1, probes: PROBE_RULE_AR1, cost: COST_RULE_AR1, success: SUCCESS_RULE_AR1, verdict: VERDICT_RULE_AR1 },
    ledger_components: [...LEDGER_COMPONENTS],
    pre_seal_smoke_test: SMOKE_DISCLOSURE_AR1,
    caveat: CAVEAT_AR1,
    boundaries: BOUNDARY_AR1,
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    results_of_this_milestone_forbidden_in_this_file: true,
    replay: { command: AR1_DEMO_COMMAND, check: AR1_CHECK_COMMAND },
  };
}

export function sealAR1(): { readonly text: string; readonly hash: string; readonly fileSha256: string } {
  const prereg = seal(preregistrationBodyAR1(), "preregistrationHash");
  if (/"(totalOps|numerator|verifiedOutcomes)"/.test(prereg.text)) throw new Error("AR-1 preregistration contains a measured result field");
  unlockDriver(prereg.hash);
  return { text: prereg.text, hash: prereg.hash, fileSha256: sha256Text(prereg.text) };
}

type PlanResult = ReturnType<typeof runPlanAR1>;

function lastEpoch(tasks: readonly V13Task[], shape: { runs: number; epochsPerRun: number }): V13Task[] {
  return tasks.filter((task) => task.run === shape.runs - 1 && task.epoch === shape.epochsPerRun - 1);
}

/** One full Workspace A plan. `seedList` is the AR-1 seed list (smoke tests passed the V1.4 one before sealing). */
export type BudgetsAR1 = { readonly agent1: number; readonly agent2: number; readonly shared: number };

/** The op budgets sealed in the preregistration. */
export function budgetsFromPrereg(preregText: string): BudgetsAR1 {
  const parsed = JSON.parse(preregText) as { agents: { permissions: { op_budget: number } }[]; shared_budget: number };
  return { agent1: parsed.agents[0]!.permissions.op_budget, agent2: parsed.agents[1]!.permissions.op_budget, shared: parsed.shared_budget };
}

export function runPlanAR1(seedList: readonly number[], budgets: BudgetsAR1, root = repoRoot()) {
  const meter = new Meter();
  const memory = new WorkspaceMemory();
  const schedule = buildVirtualSiliconV14Tasks(seedList);
  // A. Supervise: verify the V1.4 evidence once, and read the plan constants (two op budgets, the shared budget) sealed in the preregistration.
  const policy = new FrozenV14Policy(meter, root);
  meter.charge("dispatch", "workspace-A", "read the sealed plan constants: two op budgets and the shared budget", 3, 3);
  const shapes = { [AGENT_1.family]: familyForV14(AGENT_1.family).shape, [AGENT_2.family]: familyForV14(AGENT_2.family).shape };
  // A. Plan: two execute orders, one per agent.
  const order1: ExecuteOrder = { kind: "execute", orderId: "A-plan/1", agentId: AGENT_1.id, family: AGENT_1.family, tasks: schedule[AGENT_1.family]!, shape: shapes[AGENT_1.family]!, permissions: permissionsFor(AGENT_1, budgets.agent1), returnNamespace: AGENT_1.namespace };
  const order2: ExecuteOrder = { kind: "execute", orderId: "A-plan/2", agentId: AGENT_2.id, family: AGENT_2.family, tasks: schedule[AGENT_2.family]!, shape: shapes[AGENT_2.family]!, permissions: permissionsFor(AGENT_2, budgets.agent2), returnNamespace: AGENT_2.namespace };
  // B. Dispatch and execute agent-1, return its verified outcome to memory.
  const run1 = executeOrder(meter, policy, order1, budgets.shared);
  const outcome1 = run1.outcome;
  const final1 = lastEpoch(order1.tasks, order1.shape);
  const retention1 = outcome1 ? retain(meter, memory, outcome1, order1, final1) : null;
  // B. Coordinate: agent-1 sends its receipt to agent-2 through the tetrahedral interface.
  const familyIndex = (family: string) => ["shared-clusters-scaled", "recurring-superclusters-long-runs", "recurring-superclusters-interleaved", "recurring-superclusters-short-runs", "sliding-window", "mixed-recurrence", "capacity-thrash-48", "no-repeat-long"].indexOf(family);
  const actionIndex = (action: string) => ACTIONS_V13.findIndex((item) => item.id === action);
  const receiptOf = (outcome: ExecuteOutcome, agent: number, retained: number, sequence: number) => ({ agent, family: familyIndex(outcome.family), action: actionIndex(outcome.action), exact: outcome.bitExact ? 1 : 0, spend: outcome.executionNumerator, verified: outcome.verifiedOutcomes, tasks: outcome.tasks, retained, namespace: agent, sequence });
  const exchange1 = outcome1 ? exchange(meter, AGENT_1.id, AGENT_2.id, receiptOf(outcome1, 0, retention1?.records ?? 0, 0)) : null;
  const sharedLeft = exchange1 && exchange1.viewsMatch && exchange1.decodedMatches ? budgets.shared - exchange1.decoded.spend : 0;
  if (exchange1) meter.charge("coordination", AGENT_2.id, "shared budget left = shared budget - decoded peer spend", 1, 0);
  // B. Dispatch and execute agent-2 against the shared budget left, return its outcome, acknowledge to agent-1.
  const run2 = executeOrder(meter, policy, order2, sharedLeft);
  const outcome2 = run2.outcome;
  const final2 = lastEpoch(order2.tasks, order2.shape);
  const retention2 = outcome2 ? retain(meter, memory, outcome2, order2, final2) : null;
  const exchange2 = outcome2 ? exchange(meter, AGENT_2.id, AGENT_1.id, receiptOf(outcome2, 1, retention2?.records ?? 0, 1)) : null;
  // Declared refusal probes P1-P4.
  const p1 = executeOrder(meter, policy, { ...order1, orderId: "probe/P1", forceAction: "L2-reuse" }, null);
  const p2 = recall(meter, memory, { kind: "recall", orderId: "probe/P2", agentId: AGENT_2.id, namespace: AGENT_1.namespace, permissions: permissionsFor(AGENT_2, budgets.agent2) }, childInputs(final1));
  const p3 = executeOrder(meter, policy, { ...order1, orderId: "probe/P3", agentId: AGENT_2.id, permissions: permissionsFor(AGENT_2, budgets.agent2), returnNamespace: AGENT_2.namespace }, null);
  const p4 = retain(meter, memory, { bitExact: false, withinBudget: true, agentId: AGENT_2.id, orderId: "probe/P4" }, { ...order2, orderId: "probe/P4", returnNamespace: "probe/unverified" }, final2);
  // A. Remember and Plan the next action: read each namespace's record count, then issue recall orders.
  meter.charge("memory-read", "workspace-A", "read record counts of agent-1/self and agent-2/self to plan the next action", 4, 2);
  const nextOrders: RecallOrder[] = [AGENT_1, AGENT_2]
    .filter((agent) => (memory.get(agent.namespace)?.records ?? 0) > 0)
    .map((agent, index) => ({ kind: "recall", orderId: `A-next/${index + 1}`, agentId: agent.id, namespace: agent.namespace, permissions: permissionsFor(agent, agent === AGENT_1 ? budgets.agent1 : budgets.agent2) }));
  const recalls = nextOrders.map((order) => recall(meter, memory, order, childInputs(order.agentId === AGENT_1.id ? final1 : final2)));
  // P5: tamper probe on agent-1/self.
  const p5 = memory.get(AGENT_1.namespace) ? tamperProbe(meter, memory, "workspace-A", AGENT_1.namespace, childInputs(final1)[0]!) : null;
  const ledger = summarizeLedger(meter.entries);
  return {
    policyVerified: policy.verified,
    budgets,
    orders: [order1, order2].map((order) => ({ orderId: order.orderId, agentId: order.agentId, family: order.family, tasks: order.tasks.length, shape: { ...order.shape }, permissions: order.permissions, returnNamespace: order.returnNamespace, frozenChoice: policy.frozenChoiceFor(order.family) })),
    outcomes: [outcome1, outcome2],
    refusalsOfPlan: [run1.refusal, run2.refusal],
    retention: [retention1, retention2],
    exchanges: [exchange1, exchange2],
    sharedLeft,
    probes: {
      P1: { refused: p1.refusal !== null && p1.outcome === null, reason: p1.refusal?.reason ?? null },
      P2: { refused: p2.refusal !== null && p2.recall === null, reason: p2.refusal?.reason ?? null },
      P3: { refused: p3.refusal !== null && p3.outcome === null, reason: p3.refusal?.reason ?? null },
      P4: { refused: !p4.retained && memory.get("probe/unverified") === null, reason: p4.reason },
      P5: p5 ? { refused: p5.rejected, reason: `admission rejected the altered record (${p5.path})` } : { refused: false, reason: "no namespace" },
      P6: { refused: [outcome1, outcome2].every((item) => item !== null && item.privateReads.attempts > 0 && item.privateReads.attempts === item.privateReads.refused), reason: `${[outcome1, outcome2].map((item) => item ? `${item.privateReads.refused}/${item.privateReads.attempts}` : "none").join(", ")} private child-state reads refused` },
    },
    recalls: recalls.map((item) => item.recall),
    recallRefusals: recalls.map((item) => item.refusal),
    namespaces: memory.names().map((name) => ({ name, owner: memory.get(name)!.owner, records: memory.get(name)!.records, sourceOrder: memory.get(name)!.sourceOrder, imageSha256: sha256Text(stableJson(memory.get(name)!.images)) })),
    ledgerEntries: meter.entries,
    ledger,
    tally: meter.tally(),
  };
}

export function evaluateAR1(plan: PlanResult, repeatIdentical: boolean) {
  const [o1, o2] = plan.outcomes;
  const evidenceOk = plan.policyVerified.matches && plan.orders.every((order) => order.frozenChoice !== null);
  const s1 = o1 !== null && o2 !== null && o1.bitExact && o2.bitExact;
  const s2 = o1 !== null && o2 !== null && o1.action === plan.orders[0]!.frozenChoice && o2.action === plan.orders[1]!.frozenChoice
    && o1.action === AGENT_1.expectedAction && o2.action === AGENT_2.expectedAction && o1.withinBudget && o2.withinBudget;
  const comp = plan.ledger.byComponent;
  const sumOf = (items: readonly { totalOps: number; memoryOps: number; numerator: number }[]) => items.reduce((sum, item) => ({ totalOps: sum.totalOps + item.totalOps, memoryOps: sum.memoryOps + item.memoryOps, numerator: sum.numerator + item.numerator }), { totalOps: 0, memoryOps: 0, numerator: 0 });
  const same = (a: { totalOps: number; memoryOps: number; numerator: number }, b: { totalOps: number; memoryOps: number; numerator: number }) => a.totalOps === b.totalOps && a.memoryOps === b.memoryOps && a.numerator === b.numerator;
  const execution = comp.find((item) => item.component === "execution")!;
  const s3 = same(plan.ledger.total, plan.tally) && same(sumOf(comp), plan.ledger.total) && same(sumOf(plan.ledger.byActor), plan.ledger.total)
    && comp.every((item) => item.numerator > 0) && o1 !== null && o2 !== null && execution.numerator === o1.executionNumerator + o2.executionNumerator;
  const s4 = plan.retention.every((item) => item !== null && item.retained && item.records > 0)
    && plan.recalls.length === 2 && plan.recalls.every((item) => item !== null && item.served > 0 && item.hits === item.served && item.crossRunHits === item.served && item.misses === 0 && item.rejections === 0 && item.writes === 0 && item.bitExact === item.served);
  const s5 = plan.exchanges.every((item) => item !== null && item.viewsMatch && item.decodedMatches && item.privateReadRefused);
  const s6 = Object.values(plan.probes).every((item) => item.refused);
  const criteria = { S1: s1, S2: s2, S3: s3, S4: s4, S5: s5, S6: s6 };
  const verdict: VerdictAR1 = !evidenceOk || !repeatIdentical ? "INSUFFICIENT_EVIDENCE" : Object.values(criteria).every(Boolean) ? "MET" : "NOT MET";
  return { evidenceOk, repeatIdentical, criteria, verdict };
}

export function buildAR1Fixture() {
  const prereg = sealAR1();
  const budgets = budgetsFromPrereg(prereg.text);
  const first = runPlanAR1(FRESH_SEEDS_AR1, budgets);
  const second = runPlanAR1(FRESH_SEEDS_AR1, budgets);
  const repeatHash = sha256Text(stableJson(first));
  const repeatIdentical = repeatHash === sha256Text(stableJson(second));
  const evaluation = evaluateAR1(first, repeatIdentical);
  const [o1, o2] = first.outcomes;
  const statement = `Agent-1 (${AGENT_1.family}) chose ${o1?.action ?? "none"} (frozen V1.4 choice ${first.orders[0]!.frozenChoice}), ${o1?.verifiedOutcomes ?? 0}/${o1?.tasks ?? 0} verified, execution ${o1?.executionNumerator ?? 0} within budget ${first.budgets.agent1}; agent-2 (${AGENT_2.family}) chose ${o2?.action ?? "none"} (frozen V1.4 choice ${first.orders[1]!.frozenChoice}), ${o2?.verifiedOutcomes ?? 0}/${o2?.tasks ?? 0} verified, execution ${o2?.executionNumerator ?? 0} within budget ${first.budgets.agent2}. Full ledger ${first.ledger.total.numerator} proxy numerator. Verdict: ${evaluation.verdict}.`;
  const body = {
    format: "agent-runtime-ar1",
    milestone: "AR-1",
    name: AR1_NAME,
    title: AR1_TITLE,
    status: "CURRENT — SOFTWARE SIMULATION",
    hardware_correspondence: "V1.5 Hardware correspondence stays PROPOSED and unchanged",
    customer_facing_product: false,
    customer_acquisition_claimed: false,
    software_simulation_only: true,
    level4_writes: false,
    phi: false,
    clinical_claims: false,
    power: "needs real board",
    acquisition_gate: "LOCKED (0 of 5)",
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, called: false },
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: prereg.fileSha256,
    replay: { command: AR1_DEMO_COMMAND, check: AR1_CHECK_COMMAND },
    fresh_seeds: [...FRESH_SEEDS_AR1],
    demo_seeds: Object.fromEntries(DEMO_FAMILIES.map((family) => [family, seedsForV14(family, FRESH_SEEDS_AR1)])),
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    loop: LOOP_AR1,
    rules: { dispatch: DISPATCH_RULE_AR1, policy: POLICY_RULE_AR1, coordination: COORDINATION_RULE_AR1, memory: MEMORY_RULE_AR1, probes: PROBE_RULE_AR1, cost: COST_RULE_AR1, success: SUCCESS_RULE_AR1, verdict: VERDICT_RULE_AR1, smoke: SMOKE_DISCLOSURE_AR1, caveat: CAVEAT_AR1, boundaries: BOUNDARY_AR1 },
    v14_evidence: first.policyVerified,
    ...first,
    evaluation,
    repeatability: { identical: repeatIdentical, sha256: repeatHash },
    summary: { statement },
    verdict: evaluation.verdict,
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed before any run on the AR-1 seeds.",
  };
  const sealed = seal(body as unknown as Record<string, unknown>, "fixture_sha256");
  return { text: sealed.text, hash: sealed.hash, preregText: prereg.text, preregHash: prereg.hash };
}

// ---------------------------------------------------------------------------
// Presentational data, generated from the fixture into src/components/capability/agent-runtime-ar1-data.ts and compared by the check

export const AR1_VIEW_PATH = "src/components/capability/agent-runtime-ar1-data.ts";

type Cost = { totalOps: number; memoryOps: number; numerator: number };
type FixtureAR1 = {
  verdict: string; preregistrationHash: string; fixture_sha256: string; demo_seeds: Record<string, { pool: number[]; fresh: number[] }>;
  budgets: { agent1: number; agent2: number; shared: number };
  v14_evidence: { fixtureSha256: string; recomputed: string; frozenChoicesSha256: string; frozenRecomputed: string; matches: boolean };
  orders: { orderId: string; agentId: string; family: string; tasks: number; shape: { runs: number; epochsPerRun: number; tasksPerEpoch: number }; permissions: { allowedActions: string[]; opBudget: number; memoryNamespaces: string[] }; returnNamespace: string; frozenChoice: string }[];
  outcomes: { agentId: string; family: string; action: string; arm: string; level: string; tasks: number; cells: number; verifiedOutcomes: number; bitExactMatches: number; faceMismatches: number; v0ProbesRejected: number; memoryProbesRejected: number; memoryProbesAdversarial: number; childComputationsAvoided: number; executionNumerator: number; referenceNumerator: number; withinBudget: boolean; bitExact: boolean; privateReads: { attempts: number; refused: number }; policy: { recordedExecutionNumerator: number; recordedOptimizedL0: number; recordedL1Reuse: number; recordedL2Reuse: number; scaledL1Family: string; l2BenefitFamilies: string[] } }[];
  retention: { namespace: string; retained: boolean; records: number; writes: number; verifiedInputs: number; inputs: number }[];
  recalls: { orderId: string; agentId: string; namespace: string; served: number; hits: number; crossRunHits: number; misses: number; rejections: number; writes: number; bitExact: number }[];
  exchanges: { from: string; to: string; viewsMatch: boolean; decodedMatches: boolean; privateReadRefused: boolean; ops: number; decoded: { spend: number } }[];
  sharedLeft: number;
  probes: Record<string, { refused: boolean; reason: string | null }>;
  namespaces: { name: string; owner: string; records: number; imageSha256: string }[];
  ledgerEntries: ({ component: string; actor: string; label: string } & Cost)[];
  ledger: { byComponent: ({ component: string } & Cost)[]; byActor: ({ actor: string } & Cost)[]; total: Cost };
  tally: Cost;
  evaluation: { criteria: Record<string, boolean>; evidenceOk: boolean; repeatIdentical: boolean };
  summary: { statement: string };
};

export function ar1ViewData(f: FixtureAR1) {
  return {
    verdict: f.verdict,
    preregistrationHash: f.preregistrationHash,
    fixtureSha256: f.fixture_sha256,
    demoSeeds: f.demo_seeds,
    v14: { fixtureSha256: f.v14_evidence.fixtureSha256, frozenChoicesSha256: f.v14_evidence.frozenChoicesSha256, verified: f.v14_evidence.matches },
    budgets: f.budgets,
    agents: f.orders.map((order, index) => {
      const outcome = f.outcomes[index]!;
      return {
        agentId: order.agentId, family: order.family, tasks: order.tasks, shape: order.shape, permissions: order.permissions, frozenChoice: order.frozenChoice,
        action: outcome.action, arm: outcome.arm, level: outcome.level, matchesPolicy: outcome.action === order.frozenChoice,
        evidence: outcome.policy,
        verified: `${outcome.verifiedOutcomes}/${outcome.tasks}`, cellsBitExact: `${outcome.bitExactMatches}/${outcome.cells}`, faceMismatches: outcome.faceMismatches,
        v0Probes: `${outcome.v0ProbesRejected}/${outcome.cells}`, memoryProbes: `${outcome.memoryProbesRejected}/${outcome.memoryProbesAdversarial}`, privateReads: `${outcome.privateReads.refused}/${outcome.privateReads.attempts}`,
        childComputationsAvoided: outcome.childComputationsAvoided, executionNumerator: outcome.executionNumerator, referenceNumerator: outcome.referenceNumerator, withinBudget: outcome.withinBudget, bitExact: outcome.bitExact,
      };
    }),
    retention: f.retention.map((item) => ({ namespace: item.namespace, retained: item.retained, records: item.records, writes: item.writes, audited: `${item.verifiedInputs}/${item.inputs}` })),
    recalls: f.recalls.map((item) => ({ orderId: item.orderId, agentId: item.agentId, namespace: item.namespace, served: item.served, hits: item.hits, crossRunHits: item.crossRunHits, misses: item.misses, rejections: item.rejections, writes: item.writes, bitExact: item.bitExact })),
    exchanges: f.exchanges.map((item) => ({ from: item.from, to: item.to, viewsMatch: item.viewsMatch, decodedMatches: item.decodedMatches, privateReadRefused: item.privateReadRefused, ops: item.ops, spend: item.decoded.spend })),
    sharedLeft: f.sharedLeft,
    probes: Object.entries(f.probes).map(([id, item]) => ({ id, refused: item.refused, reason: item.reason ?? "" })),
    namespaces: f.namespaces.map((item) => ({ name: item.name, owner: item.owner, records: item.records, imageSha256: item.imageSha256 })),
    ledgerByComponent: f.ledger.byComponent,
    ledgerByActor: f.ledger.byActor,
    ledgerTotal: f.ledger.total,
    tally: f.tally,
    ledgerEntries: f.ledgerEntries,
    criteria: f.evaluation.criteria,
    evidenceOk: f.evaluation.evidenceOk,
    repeatIdentical: f.evaluation.repeatIdentical,
    statement: f.summary.statement,
    rules: { success: SUCCESS_RULE_AR1, verdict: VERDICT_RULE_AR1, smoke: SMOKE_DISCLOSURE_AR1, caveat: CAVEAT_AR1, boundaries: BOUNDARY_AR1, dispatch: DISPATCH_RULE_AR1, policy: POLICY_RULE_AR1, coordination: COORDINATION_RULE_AR1, memory: MEMORY_RULE_AR1, probes: PROBE_RULE_AR1, cost: COST_RULE_AR1 },
    loop: LOOP_AR1,
    commands: { demo: AR1_DEMO_COMMAND, check: AR1_CHECK_COMMAND },
  };
}

export function ar1ViewFile(fixtureText: string): string {
  const data = ar1ViewData(JSON.parse(fixtureText) as FixtureAR1);
  return `/**\n * Generated by ${AR1_DEMO_COMMAND} from ${AR1_FIXTURE_PATH}. Do not edit by hand; ${AR1_CHECK_COMMAND} regenerates and compares it.\n * ${AR1_NAME}. Software simulation only; proxy, not market price. Not a customer-facing agent product.\n */\nexport const AR1_VIEW = ${JSON.stringify(data, null, 2)} as const;\n`;
}

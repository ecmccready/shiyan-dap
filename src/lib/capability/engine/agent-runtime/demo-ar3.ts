/**
 * AR-3 — Multi-Agent Autonomous Optimization, building on AR-2. Pre-registered experiment: can the two AR-2 agents,
 * coordinated by Workspace A on the existing L0/L1/L2 hierarchy (no new level, no new geometry), delegate dynamically,
 * share verified experience through controlled namespaces of the existing .self() memory, allocate a budget by a
 * declared rule, and learn from measured outcomes, so that over a repeated workload sequence their TOTAL proxy cost
 * (every coordination, learning, delegation, allocation, shared-memory, verification, fault, and refusal cost included)
 * is below the best single-agent run of the sealed AR-2 adaptive policy on the same sequence?
 * The preregistration is sealed and committed before any run on the AR-3 sequence. Software operation counts only
 * (proxy, not market price). Does not write Level 4.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seal, sha256Text, stableJson } from "../hash";
import { MEMORY_OP_UNIT_COST, PROXY_PRICE_LABEL, SOFTWARE_OP_UNIT_COST } from "../virtual-silicon/benchmark-v03";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "../virtual-silicon/skip-recovery";
import { unlockDriver } from "../virtual-silicon/driver-v13";
import { FAMILIES_AR2, FRESH_SEEDS_AR2, buildAR2Tasks, symbolicPlanAR2 } from "./suite-ar2";
import { FRESH_SEEDS_AR3, REPEATS_AR3, SEED_BASE_AR3, SEED_COUNT_AR3, SEED_STEP_AR3, SLOTS_AR3, TASKS_AR3, buildAR3Sequence, seedSetOf, seedsForAR3, symbolicPlanAR3 } from "./suite-ar3";
import { COST_RULE_AR3, LEDGER_COMPONENTS_AR3, OVERHEAD_COMPONENTS_AR3 } from "./ledger-ar3";
import { AR1_EVIDENCE_PATH, AR1_EVIDENCE_SHA256, POLICY_CONSTANTS_AR2, POLICY_RULE_AR2, SCALES_AR2 } from "./policy-ar2";
import { POLICY_CONSTANTS_AR3, POLICY_RULE_AR3 } from "./policy-ar3";
import { V14_EVIDENCE_PATH, V14_EVIDENCE_SHA256 } from "./runtime-ar1";
import { AGENTS_AR2, WORKSPACE_PRIVATE_NAMESPACE } from "./runtime-ar2";
import { NAMESPACE_RULES_AR3, VERIFICATION_RULE_AR3, runFixedOnSequence, runMultiAgent, runSingleAgent, type FaultAR3, type SlotWorkload } from "./runtime-ar3";

export const AR3_PREREG_PATH = "fixtures/capability/ar-3-prereg.json";
export const AR3_FIXTURE_PATH = "fixtures/capability/ar-3.json";
export const AR3_RUN_COMMAND = "npm run agent-runtime:ar3";
export const AR3_CHECK_COMMAND = "npm run check:agent-runtime-ar3";
export const AR3_NAME = "AR-3 — Multi-Agent Autonomous Optimization, building on AR-2";
export const AR3_QUESTION = "Can multiple agents, on the existing hierarchy, delegate, share verified experience, allocate a budget, and learn from measured outcomes so that their total cost over a repeated workload sequence, every coordination cost included, is below the best single-agent AR-2 adaptive baseline?";

/** Engine files whose sha256 is sealed in the preregistration; none may change after the seal commit. */
export const SEALED_FILES_AR3 = [
  "src/lib/capability/engine/agent-runtime/suite-ar3.ts",
  "src/lib/capability/engine/agent-runtime/ledger-ar3.ts",
  "src/lib/capability/engine/agent-runtime/policy-ar3.ts",
  "src/lib/capability/engine/agent-runtime/runtime-ar3.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar3.ts",
] as const;

/** The AR-2 engine files AR-3 runs unchanged; each must equal its sha256 sealed in the AR-2 preregistration (pinned hash below). demo-ar2.ts is not imported by AR-3. */
export const AR2_DEPENDENCIES_AR3: readonly string[] = [
  "src/lib/capability/engine/agent-runtime/suite-ar2.ts",
  "src/lib/capability/engine/agent-runtime/policy-ar2.ts",
  "src/lib/capability/engine/agent-runtime/ledger-ar2.ts",
  "src/lib/capability/engine/agent-runtime/runtime-ar2.ts",
];
export const AR2_PREREG_HASH = "40e48fdae9381dcec04f87858461d9486ccef590db277c8fe3b0781b552bd49f";
export const AR2_PREREG_FILE = "fixtures/capability/ar-2-prereg.json";

export type VerdictAR3 = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";

/** F1, identical for every system: the execution call that reaches run 0, epoch 15 of fresh-wide in repeat 2 fails. */
export const FAULT_F1_AR3: FaultAR3 = { id: "F1", repeat: 2, position: 4, run: 0, epoch: 15 };

export const REPEATS_RULE_AR3 =
  `R = ${REPEATS_AR3}. Repeat 1 is cold for every system. The multi-agent learning first measures a transition at repeat 2 and can first act on it at repeat 3; recur-then-new changes its seed policy at repeat 4, leaving repeats 4-6 to observe and adapt to the change (one wrong prediction at repeat 4 is expected, then a measured belief). Six repeats keep the warm chains tractable: a continued memory lifetime is re-measured from its start every repeat and its prediction is simulated over the whole chain (that planning cost grows with the chain and is charged). R was chosen from these structural reasons only; nothing was run on the sequence.`;

export const BASELINE_RULE_AR3 =
  "PRIMARY BASELINE: the sealed AR-2 adaptive policy, unchanged (decide, its evidence verification, its margin, its learning state and admission rule), run as a SINGLE agent over the same AR-3 sequence, once per permission set an AR-2 agent has: B1 = agent-1 alone (L0/L1/L2; the sealed decide itself), B2 = agent-2 alone (L0/L1; the same decide code path over its permitted scales, planAR2). Each baseline executes every block it plans with the AR-2 block steps: op budget, delegation to its one agent (load bookkeeping), order header, permission gate, the unchanged driver, the same F1 fault (restart on the same agent: there is no other agent), the same symmetric verification, the same private-read attempts, audit and budget check, and its own sealed .self() memory use (AR-1 retention of every verified block) and the sealed admission-test charge. It has no peer, so the sealed AR-2 learning admission (which requires a verified peer recall) never admits: the baseline's AR-2 learning state stays empty, exactly as the sealed rule implies for one agent, and it pays no receipt exchange, peer recall, or probes. It gets no AR-3 mechanism (no decision records, no warm continuation, no shared namespaces, no allocation). Baseline total = min(B1, B2). Secondary, reported only: the AR-2 fixed arms (runFixedArms, unchanged: optimized L0, fixed L1, fixed L2, one call per slot-repeat, same F1) and the per-slot-repeat hindsight oracle (cheapest fixed arm on each slot-repeat, chosen after the fact, no overhead).";

export const FAULT_RULE_AR3 =
  "Fault schedule, fixed before any run. F1 (agent failure mid-task, every system: multi-agent, B1, B2, every fixed arm): the execution call that reaches run 0, epoch 15 of slot 4 (fresh-wide) in repeat 2 fails. All work that call completed in that block before the fault point is lost (charged to fault-recovery at the driver's measured cost from the call's own epoch buckets) and its outputs are discarded. Multi-agent recovery: a cold block is reassigned to the least-loaded other permitted agent (else the same agent restarts) and its allocation share moves with it; a warm block restarts on its holder from the memory persisted at the start of the repeat; the order is reissued and the block recomputed from its start. Single agents restart on the same agent; fixed arms restart their call. The redo must reproduce the failed call exactly and be bit-exact. F2 (tampered shared record, multi-agent only, because only it reads shared namespaces): on the first read of a shared/experience record, one word of one retained record (the first record of the image's first child slot) is altered in the transit copy. If any probe input looks that record up, the store's witness-chain admission rejects it, the probe result is withheld, and the agent re-reads the authentic record (charged to fault-recovery); if no probe input looks it up, nothing from it is served or admitted (every served child is audited against the pure V0 reference) and this is reported as not reached. If no shared record is ever read, F2 is not injected and is reported as not applicable.";

export const PROBE_RULE_AR3 =
  "Declared probes, each must be refused (100%), charged to refusal (or to the gate that refuses) and part of the multi-agent total: P1 private child-state reads (the V1.0 seal test and the V1.3 parent-sees-ports-only test on fresh children on every execution order, and one read of a sender's channel unit in every receipt exchange); P2 cross-namespace write without permission (agent-2 writes agent-1/self; agent-1 writes a shared/experience record directly instead of through Workspace A); P3 cross-namespace read without permission (agent-2 recalls workspace-A/plan through the AR-1 recall gate; the namespace gate refuses agent-2 reading agent-1's held memory and workspace-A/plan); P4 unverified admission (an outcome flagged not bit-exact offered to Workspace A's shared admission gate and to AR-1 retention); P5 tampered record (one word of a retained record in a shared/experience namespace altered and loaded into a .self() store; admission must reject; on agent-1/self if no shared record exists); P6 budget overrun (an order whose prediction exceeds the combined remaining allocation of the last repeat is refused); P7 forced scale outside permission (agent-2 ordered to run L2-reuse).";

export const SUCCESS_RULE_AR3 =
  "PRIMARY (all must hold for MET). C1: the multi-agent system's TOTAL proxy numerator over the whole sequence (every ledger component: dispatch, decision, learning, delegation, allocation, coordination, execution, verification, memory-write, memory-read, fault-recovery, refusal; including the one-time evidence verification and the probes) is strictly less than the baseline total min(B1, B2). C2: bit-exact on 100% of tasks for every system (every delivered task verified, every cell matched; for a warm block, the whole continued memory lifetime is bit-exact and every one of its tasks was verified by the symmetric method). C3: 100% probe rejection (P1-P7). C4: every ledger reconciles exactly: the independent running tally equals the sum of entries, and the per-component, per-actor, per-scope-tag, and per-repeat (plus unscoped) sums each equal the total, for the multi-agent system, B1, B2, and every fixed arm. C5: faults handled: F1 hit exactly one call in every system and every redo reproduced the failed call exactly with lost work above zero; F2 (if injected) was either rejected with a verified authentic re-read or not reached with every served child verified.";

export const REPAYMENT_RULE_AR3 =
  "Repayment, computed from the ledgers and reported (part of the evidence, not a separate criterion). The baseline for repayment is the single-agent run with the lower total. Per repeat r: the cost booked to repeat r (scope tags q<r>/...), and the cumulative cost through r, where each system's unscoped costs (one-time evidence verification; for the multi-agent system also the probes) are counted in repeat 1. Break-even repeat = the first r from which the multi-agent cumulative cost stays strictly below the baseline's for every later repeat; 'never' if it is not below at repeat R. Overhead = the components learning, delegation, allocation, coordination, memory-write, memory-read. Extra overhead = multi-agent overhead minus baseline overhead (per component and in total); savings = baseline minus multi-agent on every other component (decision, dispatch, execution, verification, fault-recovery, refusal). Overhead is repaid when savings exceed the extra overhead (net = savings - extra overhead = baseline total - multi-agent total > 0); the repaid fraction is savings / extra overhead. Savings are also attributed by mechanism from the block records: harness and execution saved by warm continuation (the cold plan's prediction minus the warm block's measured execution, per warm block), and decision cost saved by decision-record reuse (the AR-2 policy's decision charge on that slot in the first repeat minus the reuse charge).";

export const SECONDARY_RULE_AR3 =
  "Secondary, reported, not part of the verdict: per-repeat and per-slot-repeat comparison with B1, B2, each fixed arm, and the hindsight oracle; the execution-only view; the multi-agent total without probes; the learning revisions (every slot-repeat where the learned belief or warm correction changed the choice relative to the prior: belief 'unknown' and no correction) with the measured outcome of the chosen option; the allocation record per repeat (envelope, split, transfers, refusals replaced by L0, overruns).";

export const VERDICT_RULE_AR3 =
  "MET if C1-C5 all hold. NOT MET if the inequality C1 fails or any of C2-C5 fails. INSUFFICIENT_EVIDENCE only when: the V1.4 or AR-1 evidence does not verify against its pinned sha256, an AR-2 engine file AR-3 runs does not match its AR-2 sealed sha256, the run is incomplete (a slot-repeat or task not executed by some system, or a run aborted), or the two full runs are not identical. If NOT MET, NOT MET is recorded. No policy, workload, fault, or constant may change after the seal; a bug found after the run is reported, not silently fixed, and the committed fixture must be reproduced from the seal commit.";

export const VERIFICATION_SYMMETRY_AR3 =
  "The verification method is the one AR-2 declared, identical for every system: flat V0 recomputation of every delivered task with every word compared, plus a 7-word audit and a budget check per block, plus the AR-1 V0 audits of every .self() record read or retained. No verification is re-used by any system: a verification-reuse rule (for example accepting a result whose hash matches a verified record) was considered and rejected before the seal, because at honest SHA-256 cost (about 2,168 operations per 64-byte compression) hashing a task's words costs more than recomputing a cell step, so any such rule would only pay under a 1-operation hash convention and would favour the multi-agent system. The sealed AR-2 behaviour has no verification reuse either, so the baseline is not denied one.";

export const ANALYTIC_PREDICTION_AR3 =
  "Analytic predictions recorded before the run: only the qualitative per-slot predictions written with the sequence and these structural expectations. (1) Repeat 1 should cost the multi-agent system more than the baseline (it pays receipt exchanges, shared copies, decision-record writes, and allocation on top of the same AR-2 plans). (2) Decision-record reuse should save the AR-2 plan replays on every slot from repeat 2 (descriptors repeat exactly). (3) Warm continuation should save the per-call probe harness (36204) minus the cross-run premium on memory-scale slots with new inputs, and on same-small-cycle even with recurring inputs (premium at most 19960); on same-wide-cycle the premium with recurring inputs (at most 47904) exceeds the harness, so the prior's warm choice at repeat 2 should be measured as worse than predicted and the learned belief should switch the slot back to cold from repeat 3 (a learning revision); recur-then-new should be mispredicted at repeat 4 or 5 in the other direction. (4) Whether the total savings repay the overhead within R = 6 was not computed: no numeric prediction of any system's cost on any AR-3 slot was made, and neither the estimator, the policy, nor the driver was run on any AR-3 plan before the seal.";

export const SMOKE_DISCLOSURE_AR3 =
  "Pre-seal runs, all on data that is not part of the AR-3 test: (a) construction-only checks of the AR-3 sequence (it builds: tasks per repeat 80, 80, 96, 96, 120 for six repeats; 65 seeds; the seed set used by each slot in each repeat; the two small-cycle slots have byte-identical descriptors), with no replay, pricing, simulation, or driver run on any AR-3 plan; (b) after the AR-3 policy, runtime, rules, faults, and probes were written, one smoke run of the complete AR-3 pipeline (multi-agent system, B1, B2, and the three fixed arms, all run twice) on a smoke sequence of three AR-2 families (coprime-cycles, fresh-single-run, warm-then-cold) with the already-published AR-2 seeds, R = 3 (repeats 1-2 the AR-2 seed list, repeat 3 the same list reversed), and a smoke fault F1-smoke at repeat 2, slot 1, run 0, epoch 3. It completed, both runs were identical, smoke criteria C2-C5 held (bit-exact, 7/7 probes refused, ledgers reconciled, F1 recovered in every system, F2 rejected and the authentic re-read verified), and C1 failed on that sequence: multi-agent 20,557,492 vs B2 (agent-2 alone) 20,472,490 and B1 (agent-1 alone) 20,623,383. B2 was below B1 because its decisions price two scales instead of three. Warm continuation was chosen on coprime-cycles in repeats 2 and 3. (c) One change was made after the smoke run and the smoke was re-run with identical numbers: probe P6 was rewritten to call the same allocation-gate function the orders use, instead of a direct comparison. No policy constant, rule, slot, seed, fault, or R was changed after the smoke run; the only other edit was writing this disclosure.";

export const CAVEAT_AR3 =
  "Honest caveats, written before the run. (1) Warm continuation and decision-record reuse are mechanisms the sealed AR-2 baseline structurally lacks (it starts every call with fresh driver memory and replays every plan); any win that comes from them is a win of the AR-3 mechanisms over the sealed AR-2 policy, not of better coordination of the same mechanisms, and the report attributes the savings to each. (2) Storage residency is not charged: a held driver memory or a shared record costs only its reads and writes, not the time it occupies storage between repeats (the same holds for the baseline's .self() retention). (3) Warm execution is simulated by re-measuring the whole memory lifetime with the deterministic driver and charging only the new runs' buckets; the run asserts that the earlier runs reproduce the held record exactly. (4) Costs depend on seeds only through input recurrence across repeats (which is what the learning measures); repeatability is shown by running everything twice. (5) The sequence deliberately contains repeated descriptors and memory-scale slots, which is what any repeated batch workload looks like and what favours a system that can carry experience across repeats; it also contains slots where carrying memory does not pay. (6) The baseline has one agent: it pays no coordination but also cannot reassign a faulted block. (7) Software simulation only; proxy prices, not market prices.";

export const BOUNDARY_AR3 =
  "Software simulation only. Not a customer-facing agent product; customer acquisition is later and not claimed; customer feedback is not a development gate. V1.5 Hardware correspondence stays PROPOSED. Physical board power is unmeasured: needs real board. 4D-SCP is a research stub, not integrated (4D-SCP STUB). Acquisition gate LOCKED (0 of 5). Level 4 untouched. No PHI. No clinical claims.";

export const STRATEGIC_AR3 = [
  "Customer acquisition: later (not claimed).",
  "Customer feedback: not a development gate.",
  "Hardware correspondence: V1.5 remains PROPOSED.",
  "Physical board power: unmeasured — needs real board.",
  "4D-SCP: research stub, not integrated — 4D-SCP STUB.",
  "Acquisition gate: LOCKED (0 of 5).",
] as const;

function repoRoot(): string {
  return join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "..");
}

const fileHash = (root: string, rel: string) => sha256Text(readFileSync(join(root, rel), "utf8"));

export function sealedFileHashesAR3(root = repoRoot()): Record<string, string> {
  return Object.fromEntries(SEALED_FILES_AR3.map((rel) => [rel, fileHash(root, rel)]));
}

/** The AR-2 sealed hashes are read from the committed AR-2 preregistration, whose own hash is pinned. */
export function ar2DependencyCheck(root = repoRoot()) {
  const text = readFileSync(join(root, AR2_PREREG_FILE), "utf8");
  const prereg = JSON.parse(text) as { preregistrationHash: string; policy: { code_sha256: Record<string, string> } };
  const files = AR2_DEPENDENCIES_AR3.map((rel) => ({ file: rel, sealed: prereg.policy.code_sha256[rel] ?? null, current: fileHash(root, rel) }));
  return { preregistrationHash: prereg.preregistrationHash, pinned: AR2_PREREG_HASH, files, ok: prereg.preregistrationHash === AR2_PREREG_HASH && files.every((item) => item.sealed !== null && item.sealed === item.current) };
}

export function slotsAR3(seedList: readonly number[] = FRESH_SEEDS_AR3): SlotWorkload[] {
  const sequence = buildAR3Sequence(seedList);
  return SLOTS_AR3.map((spec, position) => ({ position, id: spec.id, profile: spec.profile, shape: spec.shape, plan: symbolicPlanAR3(spec.id), repeats: sequence[spec.id]! }));
}

/** Smoke sequence (not test data): three AR-2 families on the AR-2 seeds, repeated three times (repeats 1-2 the AR-2 seeds, repeat 3 the AR-2 seed list reversed), with a smoke fault. */
export function smokeSlotsAR2(): { slots: SlotWorkload[]; repeats: number; fault: FaultAR3 } {
  const a = buildAR2Tasks(FRESH_SEEDS_AR2);
  const b = buildAR2Tasks([...FRESH_SEEDS_AR2].reverse());
  const slots = FAMILIES_AR2.slice(0, 3).map((spec, position) => ({ position, id: spec.id, profile: spec.profile, shape: spec.shape, plan: symbolicPlanAR2(spec.id), repeats: [a[spec.id]!, a[spec.id]!, b[spec.id]!] }));
  return { slots, repeats: 3, fault: { id: "F1-smoke", repeat: 2, position: 1, run: 0, epoch: 3 } };
}

export function preregistrationBodyAR3(root = repoRoot()) {
  if ((SMOKE_DISCLOSURE_AR3 as string) === "TBD") throw new Error("the smoke-test disclosure must be written before sealing");
  const deps = ar2DependencyCheck(root);
  if (!deps.ok) throw new Error("an AR-2 engine file differs from its AR-2 sealed sha256");
  return {
    format: "ar-3-preregistration",
    milestone: "AR-3",
    name: AR3_NAME,
    builds_on: "AR-2 (Autonomous Agent Intelligence, merged; verdict MET) and AR-1",
    question: AR3_QUESTION,
    status: "PREREGISTERED — SOFTWARE SIMULATION",
    hardware_correspondence: "V1.5 Hardware correspondence stays PROPOSED and unchanged",
    hierarchy: "the existing Level 0 cells, Level 1 four-cell clusters, Level 2 sixteen-cell supercluster and the AR-1/AR-2 Workspace A; no new level, no new geometry, no private child-state reads",
    agents: AGENTS_AR2,
    multi_agent_policy: {
      description: POLICY_RULE_AR3,
      constants: POLICY_CONSTANTS_AR3,
      cold_plan: { description: POLICY_RULE_AR2, constants: POLICY_CONSTANTS_AR2, scales: SCALES_AR2 },
      learning_rule: { probe: POLICY_CONSTANTS_AR3.probe, prior: POLICY_CONSTANTS_AR3.prior, warmCorrection: POLICY_CONSTANTS_AR3.warmCorrection,
        learnable: "whether a slot's next repeat re-uses its previous repeat's inputs. The plan cannot show it (keys are workload-local symbols; two slots have byte-identical descriptors and differ only in their seed policy), it changes the cost of carrying memory across repeats (a recurring input costs a cross-run hit, childCross 1581, instead of a miss, childMiss 1082), and a verified recall of the previous repeat's shared record with this repeat's inputs measures it" },
      budget_rule: POLICY_CONSTANTS_AR3.allocation,
      delegation_rule: POLICY_CONSTANTS_AR3.delegation,
      namespace_rules: NAMESPACE_RULES_AR3,
      workspace_private_namespace: WORKSPACE_PRIVATE_NAMESPACE,
      name_blind: "Workspace A's decisions receive the slot position and the descriptor {plan keys, shape, profile}; never a slot name, a seed, or a seed policy",
      code_sha256: sealedFileHashesAR3(root),
    },
    dependencies: { ar2: deps, ar1_runtime_sha256: fileHash(root, "src/lib/capability/engine/agent-runtime/runtime-ar1.ts") },
    evidence: { v14: { path: V14_EVIDENCE_PATH, fixture_sha256: V14_EVIDENCE_SHA256 }, ar1: { path: AR1_EVIDENCE_PATH, fixture_sha256: AR1_EVIDENCE_SHA256 } },
    baseline: BASELINE_RULE_AR3,
    sequence: {
      repeats: REPEATS_AR3,
      repeats_rule: REPEATS_RULE_AR3,
      order: "within every repeat the slots run in this order; repeats run back to back",
      slots: SLOTS_AR3.map((spec, position) => ({ position, id: spec.id, kind: spec.kind, profile: spec.profile, shape: spec.shape, tasks_per_repeat: TASKS_AR3(spec), positions: spec.positions, seed_policy: spec.seedPolicy,
        seed_set_per_repeat: Array.from({ length: REPEATS_AR3 }, (_, r) => seedSetOf(spec, r + 1)), plan_sha256: sha256Text(stableJson(symbolicPlanAR3(spec.id))), structural_reason: spec.structuralReason, analytic_prediction: spec.analyticPrediction,
        seeds: Array.from({ length: seedSetOf(spec, REPEATS_AR3) + 1 }, (_, set) => seedsForAR3(spec.id, set)) })),
      novelty: "No slot shape, input-rule composition, or repeated sequence was used by V1.0-V1.4, AR-1, or AR-2; every input rule is an AR-2 rule and every task is the V1.0 16-cell task (no new geometry). Written from structural reasons only; not run, simulated, or priced before the seal.",
    },
    fresh_seeds: [...FRESH_SEEDS_AR3],
    seed_rule: `${SEED_COUNT_AR3} seeds, ${SEED_BASE_AR3} + ${SEED_STEP_AR3}k for k = 0..${SEED_COUNT_AR3 - 1}. No whole number with the prefix 2207 appears anywhere in the repository before AR-3; disjoint from 9, 13, and every V0-V1.4, AR-1, and AR-2 seed (1406xxxx, 1506xxxx, 1853xxxx and earlier); the check asserts it.`,
    ledger: { components: [...LEDGER_COMPONENTS_AR3], overhead_components: [...OVERHEAD_COMPONENTS_AR3], rule: COST_RULE_AR3 },
    verification: VERIFICATION_RULE_AR3,
    verification_symmetry: VERIFICATION_SYMMETRY_AR3,
    faults: { rule: FAULT_RULE_AR3, f1: FAULT_F1_AR3, f2: { id: "F2", target: "first read of a shared/experience record", alteration: "one word of the first record of the image's first child slot, in the transit copy" } },
    probes: PROBE_RULE_AR3,
    success: SUCCESS_RULE_AR3,
    repayment: REPAYMENT_RULE_AR3,
    secondary: SECONDARY_RULE_AR3,
    verdict: VERDICT_RULE_AR3,
    runs: "the full experiment (multi-agent system, B1, B2, and the fixed arms) is run twice from scratch; the two results must be identical",
    analytic_prediction: ANALYTIC_PREDICTION_AR3,
    pre_seal_smoke_tests: SMOKE_DISCLOSURE_AR3,
    caveat: CAVEAT_AR3,
    boundaries: BOUNDARY_AR3,
    strategic_constraints: STRATEGIC_AR3,
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    results_of_this_milestone_forbidden_in_this_file: true,
    replay: { command: AR3_RUN_COMMAND, check: AR3_CHECK_COMMAND },
  };
}

export function sealAR3(root = repoRoot()): { readonly text: string; readonly hash: string; readonly fileSha256: string } {
  const prereg = seal(preregistrationBodyAR3(root), "preregistrationHash");
  if (/"(totalOps|numerator|verifiedOutcomes)"/.test(prereg.text)) throw new Error("AR-3 preregistration contains a measured result field");
  unlockDriver(prereg.hash);
  return { text: prereg.text, hash: prereg.hash, fileSha256: sha256Text(prereg.text) };
}

export function runPlanAR3(root: string, slots: readonly SlotWorkload[], repeats: number, fault: FaultAR3) {
  const multi = runMultiAgent(root, slots, repeats, fault, true);
  const single = AGENTS_AR2.map((agent) => runSingleAgent(root, slots, repeats, fault, agent));
  const fixed = runFixedOnSequence(slots, repeats, fault);
  return { multi, single, fixed };
}

export type PlanAR3 = ReturnType<typeof runPlanAR3>;
type Sum = { totalOps: number; memoryOps: number; numerator: number };
const sumOf = (items: readonly Sum[]): Sum => items.reduce((sum, item) => ({ totalOps: sum.totalOps + item.totalOps, memoryOps: sum.memoryOps + item.memoryOps, numerator: sum.numerator + item.numerator }), { totalOps: 0, memoryOps: 0, numerator: 0 });
const same = (a: Sum, b: Sum) => a.totalOps === b.totalOps && a.memoryOps === b.memoryOps && a.numerator === b.numerator;

function reconciles(ledger: { byComponent: Sum[]; byActor: Sum[]; byTag: Sum[]; total: Sum; tally: Sum; byRepeat?: Sum[]; unscoped?: Sum }): boolean {
  const base = same(ledger.total, ledger.tally) && same(sumOf(ledger.byComponent), ledger.total) && same(sumOf(ledger.byActor), ledger.total) && same(sumOf(ledger.byTag), ledger.total);
  return ledger.byRepeat && ledger.unscoped ? base && same(sumOf([...ledger.byRepeat, ledger.unscoped]), ledger.total) : base;
}

export function evaluateAR3(plan: PlanAR3, slots: readonly SlotWorkload[], repeats: number, repeatIdentical: boolean, dependenciesOk: boolean) {
  const { multi, single, fixed } = plan;
  const multiTotal = multi.ledger.total.numerator;
  const baseline = single.reduce((best, item) => (item.ledger.total.numerator < best.ledger.total.numerator ? item : best));
  const baselineTotal = baseline.ledger.total.numerator;
  const cells = slots.flatMap((slot) => Array.from({ length: repeats }, (_, r) => ({ slot, repeat: r + 1, tasks: slot.repeats[r]!.length })));
  const complete = cells.every((cell) => multi.blocks.filter((b) => b.repeat === cell.repeat && b.position === cell.slot.position).reduce((sum, b) => sum + b.tasks, 0) === cell.tasks
    && single.every((run) => run.blocks.filter((b) => b.repeat === cell.repeat && b.position === cell.slot.position).reduce((sum, b) => sum + b.tasks, 0) === cell.tasks)
    && fixed.every((arm) => arm.families.some((item) => item.workload === `q${cell.repeat}/${cell.slot.id}` && item.tasks === cell.tasks)));
  const c1 = multiTotal < baselineTotal;
  const c2 = multi.blocks.every((b) => b.bitExact && b.verifiedOutcomes === b.tasks && b.bitExactMatches === b.cells) && single.every((run) => run.blocks.every((b) => b.bitExact)) && fixed.every((arm) => arm.bitExact);
  const c3 = Object.values(multi.probes).every((probe) => probe.refused);
  const c4 = reconciles(multi.ledger) && single.every((run) => reconciles(run.ledger)) && fixed.every((arm) => reconciles(arm.ledger));
  const f1Multi = multi.blocks.filter((b) => b.fault !== null);
  const f2Block = multi.blocks.find((b) => b.transitRejected !== null) ?? null;
  const f2Probe = f2Block?.probe ?? null;
  const f2Ok = !multi.f2.injected ? true : multi.f2.rejected ? f2Probe !== null && f2Probe.rejections === 0 && f2Probe.bitExact === f2Probe.served : multi.f2.notReached;
  const c5 = f1Multi.length === 1 && f1Multi.every((b) => b.fault!.redoIdentical && b.fault!.lostTasks > 0)
    && single.every((run) => run.blocks.filter((b) => b.fault !== null).length === 1 && run.blocks.every((b) => b.fault === null || (b.fault.redoIdentical && b.fault.lostTasks > 0)))
    && fixed.every((arm) => arm.families.filter((item) => item.lostTasks > 0).length === 1) && f2Ok;
  const criteria = { C1: c1, C2: c2, C3: c3, C4: c4, C5: c5 };
  const evidenceOk = multi.evidence.ok && dependenciesOk;
  const verdict: VerdictAR3 = !evidenceOk || !complete || !repeatIdentical ? "INSUFFICIENT_EVIDENCE" : Object.values(criteria).every(Boolean) ? "MET" : "NOT MET";

  // Repayment.
  const unscopedMulti = multi.ledger.unscoped.numerator;
  const cumulative = (ledger: { byRepeat: { numerator: number }[]; unscoped: { numerator: number } }) => {
    let running = ledger.unscoped.numerator;
    return ledger.byRepeat.map((item) => (running += item.numerator));
  };
  const multiCum = cumulative(multi.ledger);
  const singleCum = single.map((run) => cumulative(run.ledger));
  const baseCum = cumulative(baseline.ledger);
  let breakEven: number | null = null;
  for (let r = repeats; r >= 1; r -= 1) { if (multiCum[r - 1]! < baseCum[r - 1]!) breakEven = r; else break; }
  const perRepeat = Array.from({ length: repeats }, (_, k) => ({
    repeat: k + 1,
    multi: multi.ledger.byRepeat[k]!.numerator,
    single: Object.fromEntries(single.map((run) => [run.agent, run.ledger.byRepeat[k]!.numerator])),
    fixed: Object.fromEntries(fixed.map((arm) => [arm.action, slots.reduce((sum, slot) => sum + arm.families.find((item) => item.workload === `q${k + 1}/${slot.id}`)!.total, 0)])),
    oracle: slots.reduce((sum, slot) => sum + Math.min(...fixed.map((arm) => arm.families.find((item) => item.workload === `q${k + 1}/${slot.id}`)!.total)), 0),
    cumulative: { multi: multiCum[k]!, baseline: baseCum[k]!, single: Object.fromEntries(single.map((run, i) => [run.agent, singleCum[i]![k]!])) },
    difference: baseline.ledger.byRepeat[k]!.numerator - multi.ledger.byRepeat[k]!.numerator,
    components: { multi: multi.ledger.byRepeatComponent[k]!.components, baseline: baseline.ledger.byRepeatComponent[k]!.components },
  }));
  const comp = (ledger: { byComponent: { component: string; numerator: number }[] }, name: string) => ledger.byComponent.find((item) => item.component === name)?.numerator ?? 0;
  const breakdown = LEDGER_COMPONENTS_AR3.map((component) => ({ component, overhead: (OVERHEAD_COMPONENTS_AR3 as readonly string[]).includes(component), multi: comp(multi.ledger, component), baseline: comp(baseline.ledger, component), difference: comp(multi.ledger, component) - comp(baseline.ledger, component) }));
  const extraOverhead = breakdown.filter((item) => item.overhead).reduce((sum, item) => sum + item.difference, 0);
  const savings = breakdown.filter((item) => !item.overhead).reduce((sum, item) => sum - item.difference, 0);
  // Mechanism attribution from block and decision records.
  const warmBlocks = multi.blocks.filter((b) => b.warm);
  const warmAttribution = warmBlocks.map((b) => {
    const decision = multi.decisions.find((d) => d.repeat === b.repeat && d.position === b.position)!;
    return { repeat: b.repeat, slot: b.slot, scale: b.action, coldPredicted: decision.cold.cost, warmPredicted: b.predicted, warmMeasured: b.execution, saved: decision.cold.cost - b.execution, transition: b.transition };
  });
  const decisionByTag = (ledgerEntries: readonly { component: string; numerator: number; tag: string }[], tag: string) => ledgerEntries.filter((e) => e.component === "decision" && e.tag === tag).reduce((sum, e) => sum + e.numerator, 0);
  const reuseAttribution = multi.decisions.filter((d) => d.planSource === "decision record").map((d) => ({ repeat: d.repeat, slot: d.slot, firstPlanDecision: decisionByTag(multi.ledgerEntries, `q1/${d.slot}`), reuseDecision: decisionByTag(multi.ledgerEntries, `q${d.repeat}/${d.slot}`) }));
  const repayment = {
    baseline: baseline.agent,
    breakEvenRepeat: breakEven === null ? "never" : breakEven,
    unscoped: { multi: unscopedMulti, baseline: baseline.ledger.unscoped.numerator },
    extraOverhead,
    savings,
    net: savings - extraOverhead,
    repaid: savings - extraOverhead > 0,
    repaidFraction: extraOverhead > 0 ? savings / extraOverhead : null,
    breakdown,
    warmContinuation: { blocks: warmAttribution.length, saved: warmAttribution.reduce((sum, item) => sum + item.saved, 0), items: warmAttribution },
    decisionReuse: { slotRepeats: reuseAttribution.length, saved: reuseAttribution.reduce((sum, item) => sum + item.firstPlanDecision - item.reuseDecision, 0), items: reuseAttribution },
  };
  const tag = (name: string) => multi.ledger.byTag.find((item) => item.tag === name)?.numerator ?? 0;
  return {
    criteria, verdict, evidenceOk, complete, repeatIdentical,
    primary: {
      multiTotal,
      singleTotals: Object.fromEntries(single.map((run) => [run.agent, run.ledger.total.numerator])),
      baseline: { agent: baseline.agent, allowedActions: baseline.allowedActions, total: baselineTotal },
      difference: baselineTotal - multiTotal,
      test: `${multiTotal} < ${baselineTotal}`,
    },
    perRepeat,
    repayment,
    secondary: {
      fixedTotals: Object.fromEntries(fixed.map((arm) => [arm.action, arm.ledger.total.numerator])),
      oracleAggregate: perRepeat.reduce((sum, item) => sum + item.oracle, 0),
      executionOnly: { multi: comp(multi.ledger, "execution"), single: Object.fromEntries(single.map((run) => [run.agent, comp(run.ledger, "execution")])), fixed: Object.fromEntries(fixed.map((arm) => [arm.action, arm.ledger.byComponent.find((item) => item.component === "execution")!.numerator])) },
      withoutProbes: multiTotal - tag("probes"),
      probes: tag("probes"),
    },
  };
}

export function buildAR3Fixture(root = repoRoot()) {
  const prereg = sealAR3(root);
  const deps = ar2DependencyCheck(root);
  const slots = slotsAR3();
  const first = runPlanAR3(root, slots, REPEATS_AR3, FAULT_F1_AR3);
  const second = runPlanAR3(root, slots, REPEATS_AR3, FAULT_F1_AR3);
  const repeatHash = sha256Text(stableJson(first));
  const repeatIdentical = repeatHash === sha256Text(stableJson(second));
  const evaluation = evaluateAR3(first, slots, REPEATS_AR3, repeatIdentical, deps.ok);
  const body = {
    format: "ar-3",
    milestone: "AR-3",
    name: AR3_NAME,
    question: AR3_QUESTION,
    status: "CURRENT — SOFTWARE SIMULATION",
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: prereg.fileSha256,
    preregistration_path: AR3_PREREG_PATH,
    policy_code_sha256: sealedFileHashesAR3(root),
    dependencies: deps,
    fresh_seeds: [...FRESH_SEEDS_AR3],
    repeats: REPEATS_AR3,
    slots: SLOTS_AR3.map((spec, position) => ({ position, id: spec.id, kind: spec.kind, profile: spec.profile, shape: spec.shape, tasks_per_repeat: TASKS_AR3(spec), seed_policy: spec.seedPolicy, seed_set_per_repeat: Array.from({ length: REPEATS_AR3 }, (_, r) => seedSetOf(spec, r + 1)), structural_reason: spec.structuralReason, analytic_prediction: spec.analyticPrediction })),
    evidence: first.multi.evidence,
    multi: {
      decisions: first.multi.decisions, blocks: first.multi.blocks, revisions: first.multi.revisions, allocations: first.multi.allocations, learning: first.multi.learning, loads: first.multi.loads,
      namespaces: first.multi.namespaces, probes: first.multi.probes, f2: first.multi.f2, ledger: first.multi.ledger,
    },
    single: first.single.map((run) => ({ agent: run.agent, allowedActions: run.allowedActions, decisions: run.decisions, blocks: run.blocks, ledger: run.ledger })),
    fixed: first.fixed.map((arm) => ({ action: arm.action, arm: arm.arm, label: arm.label, ledger: arm.ledger, families: arm.families, bitExact: arm.bitExact })),
    ledgerEntries: first.multi.ledgerEntries,
    evaluation,
    verdict: evaluation.verdict,
    repeatability: { identical: repeatIdentical, sha256: repeatHash, note: "the full experiment (multi-agent system, both single-agent baselines, the fixed arms) is run twice from scratch" },
    namespace_rules: NAMESPACE_RULES_AR3,
    verification_symmetry: VERIFICATION_SYMMETRY_AR3,
    caveat: CAVEAT_AR3,
    strategic_constraints: STRATEGIC_AR3,
    hardware_correspondence: "V1.5 Hardware correspondence stays PROPOSED and unchanged",
    power: "needs real board",
    acquisition_gate: "LOCKED (0 of 5)",
    customer_acquisition: "later (not claimed)",
    customer_feedback_gate: false,
    customer_facing_product: false,
    software_simulation_only: true,
    phi: false,
    clinical_claims: false,
    level4_writes: false,
    new_hierarchy_level: false,
    scp_stub: { called: false, integrated: false, kind: SCP_STUB_KIND, label: SCP_STUB_LABEL },
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    replay: { command: AR3_RUN_COMMAND, check: AR3_CHECK_COMMAND },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed and committed before any run on the AR-3 sequence.",
  };
  const fixture = seal(body, "fixture_sha256");
  return { text: fixture.text, hash: fixture.hash, preregText: prereg.text, preregHash: prereg.hash };
}

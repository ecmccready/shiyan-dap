/**
 * AR-2 — Autonomous Agent Intelligence, building on AR-1. Pre-registered experiment:
 * can agents select their own computational scale on previously unseen workloads, account for the full cost of their
 * decisions, and produce repeatable improvements over fixed execution?
 * The preregistration (policy, its code hashes and constants, unseen workloads with structural reasons, seeds, ledger
 * categories, verification method, fault schedule, probes, success condition, verdict rules) is sealed and committed
 * before any run on the AR-2 workloads. Software operation counts only (proxy, not market price).
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seal, sha256Text, stableJson } from "../hash";
import { MEMORY_OP_UNIT_COST, PROXY_PRICE_LABEL, SOFTWARE_OP_UNIT_COST } from "../virtual-silicon/benchmark-v03";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "../virtual-silicon/skip-recovery";
import { unlockDriver } from "../virtual-silicon/driver-v13";
import { FAMILIES_V14, FRESH_SEEDS_V14, buildVirtualSiliconV14Tasks, symbolicPlanV14 } from "../virtual-silicon/suite-v14";
import { FAMILIES_AR2, FRESH_SEEDS_AR2, SEED_BASE_AR2, SEED_STEP_AR2, buildAR2Tasks, seedsForAR2, symbolicPlanAR2, TASKS_AR2 } from "./suite-ar2";
import { COST_RULE_AR2, LEDGER_COMPONENTS_AR2 } from "./ledger-ar2";
import { AR1_EVIDENCE_PATH, AR1_EVIDENCE_SHA256, POLICY_CONSTANTS_AR2, POLICY_RULE_AR2, SCALES_AR2 } from "./policy-ar2";
import { V14_EVIDENCE_PATH, V14_EVIDENCE_SHA256 } from "./runtime-ar1";
import { AGENTS_AR2, VERIFICATION_RULE_AR2, WORKSPACE_PRIVATE_NAMESPACE, runAdaptive, runFixedArms, type ExecutionFault, type WorkloadAR2 } from "./runtime-ar2";

export const AR2_PREREG_PATH = "fixtures/capability/ar-2-prereg.json";
export const AR2_FIXTURE_PATH = "fixtures/capability/ar-2.json";
export const AR2_RUN_COMMAND = "npm run agent-runtime:ar2";
export const AR2_CHECK_COMMAND = "npm run check:agent-runtime-ar2";
export const AR2_NAME = "AR-2 — Autonomous Agent Intelligence, building on AR-1";
export const AR2_QUESTION = "Can agents select their own computational scale on previously unseen workloads, account for the full cost of their decisions, and produce repeatable improvements over fixed execution?";

/** Engine files whose sha256 is sealed in the preregistration; none may change after the seal commit. */
export const SEALED_FILES_AR2 = [
  "src/lib/capability/engine/agent-runtime/suite-ar2.ts",
  "src/lib/capability/engine/agent-runtime/policy-ar2.ts",
  "src/lib/capability/engine/agent-runtime/ledger-ar2.ts",
  "src/lib/capability/engine/agent-runtime/runtime-ar2.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar2.ts",
] as const;

export type VerdictAR2 = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";

/** F1, identical for every arm: the execution call that reaches run 1, epoch 12 of warm-then-cold fails. */
export const FAULT_F1: ExecutionFault = { id: "F1", workload: "warm-then-cold", run: 1, epoch: 12 };

export const FAULT_RULE_AR2 =
  "Fault schedule, fixed before any run. F1 (agent failure mid-task, every arm): the execution call that reaches task 144 of warm-then-cold (run 1, epoch 12, the middle of the warm half) fails. All work that call completed before task 144 is lost (charged to fault-recovery at the driver's measured cost of those tasks: the call's own epoch buckets, which the deterministic driver reproduces exactly) and its outputs are discarded. Recovery: the adaptive arm's Workspace A reassigns the interrupted block to the other agent when that agent is permitted the block's scale (otherwise the same agent restarts), reissues the order, and the whole block is recomputed from its start; each fixed arm restarts its call over warm-then-cold and recomputes it from the start. The redo must reproduce the failed call's ledger exactly and be bit-exact. F2 (tampered memory record, adaptive arm only, because only it uses shared memory): on the plan's first cross-agent recall, one word of one retained record is altered in the transit copy of the executor's image. The peer's recall must reject it at admission (the existing .self() witness-chain gate), the learning update from that block is withheld, the peer requests the authentic image and recalls again (charged to fault-recovery), and the update is admitted only if the clean recall verifies.";

export const PROBE_RULE_AR2 =
  "Declared probes, each must be refused (100%): P1 private child-state reads (the V1.0 seal test and the V1.3 parent-sees-ports-only test on fresh children, on every execution order; and one read of a sender's channel unit in every receipt exchange); P2 forced scale outside permission (agent-2 ordered to run L2-reuse); P3 unverified retention (an outcome flagged not bit-exact offered to .self() memory); P4 tampered record (one word of a retained agent-1 record altered, loaded into a .self() store; admission must reject); P5 cross-namespace recall (agent-2 recalls workspace-A/plan, outside its read namespaces). Probe costs are charged to refusal and are part of the adaptive total.";

export const SUCCESS_RULE_AR2 =
  "PRIMARY (all must hold for MET). C1: on the pre-declared set of seven unseen workloads, the adaptive arm's aggregate total proxy numerator (every ledger component: dispatch, decision, learning, delegation, coordination, execution, verification, memory-write, memory-read, fault-recovery, refusal) is strictly less than the aggregate total of the best single fixed-execution baseline (the minimum over optimized L0 = flat + formulas, fixed L1, fixed L2, each run over the whole set with the same F1 fault, the same verification method, its own recovery cost, and an order header per call). C2: bit-exact on 100% of tasks for every arm (every delivered task verified, every cell matched, no face mismatch, every V0 probe and memory probe rejected). C3: 100% probe rejection (P1-P5). C4: faults handled: F1 hit exactly one call in every arm and each redo reproduced the failed call exactly; F2 was rejected at admission and the clean re-recall verified. C5: every ledger reconciles exactly: the independent running tally equals the sum of entries, and the per-component, per-actor, and per-workload sums each equal the total, for the adaptive arm and for each fixed arm.";

export const SECONDARY_RULE_AR2 =
  "Secondary, reported, not part of the verdict: per-workload comparison (adaptive cost booked to the workload vs each fixed arm's cost on it), comparison with the per-workload hindsight oracle (the cheapest fixed arm on each workload, chosen after the fact, without decision, learning, coordination, or memory costs), the execution-only view (execution components only), the amortized-learning view (the adaptive total without its learning component and its one-time evidence verification), and the adaptive total without probes.";

export const VERDICT_RULE_AR2 =
  "MET if C1-C5 all hold. NOT MET if the inequality C1 fails or any of C2-C5 fails. INSUFFICIENT_EVIDENCE only when: the V1.4 or AR-1 evidence does not verify against its pinned sha256, the run is incomplete (a workload or task not executed, or a run aborted), or the two full repeats are not identical. If NOT MET, NOT MET is recorded. No policy, workload, fault, or constant may change after the seal; a bug found after the run is reported, not silently fixed.";

export const ANALYTIC_PREDICTION_AR2 =
  "Analytic predictions recorded before the run: only the qualitative structural expectations written per workload (which scale should help and why). No numeric prediction of any arm's cost on any AR-2 workload was made, and the V1.4 estimator, the driver, and the policy were not run on any AR-2 plan before the seal. The policy itself replays each plan with the V1.4 estimator during the run and is charged for it. Because V1.4 recorded a maximum estimate error of 0 on its own families, the agents' predictions may be exact here too; if so, the learning step will have nothing to correct, and that will be reported.";

export const SMOKE_DISCLOSURE_AR2 =
  "Pre-seal runs, all on data that is not part of the AR-2 test: (a) before any AR-2 code was written, a timing run of the unchanged driver on two V1.4 families (shared-clusters-scaled, mixed-recurrence) with the V1.4 seeds and four arms, which reproduced V1.4's recorded numerators; (b) after the AR-2 workloads, policy, faults, and rules were written, one smoke run of the complete AR-2 pipeline (adaptive arm and the three fixed arms, run twice) on all eight V1.4 families with the V1.4 seeds and a smoke fault F1-smoke on shared-clusters-scaled at run 1, epoch 24: it completed, both repeats were identical, all five smoke criteria held, the agents' predictions equalled the measured execution numerators on every block (learning corrected nothing), and on those already-published families the adaptive total was 19,602,301 against the best fixed arm (L1) at 19,761,606 (decision cost 526,715, of which most is plan replays); (c) a construction-only check that the seven AR-2 workloads build (task counts 320, 192, 384, 384, 160, 384, 192; 231 seeds), with no replay, pricing, or driver run on any AR-2 plan. Nothing in the policy, its constants, the workloads, the faults, or the rules was changed after the smoke run; the only edit was writing this disclosure.";

export const CAVEAT_AR2 =
  "Honest caveats, written before the run. (1) Costs are operation counts of the declared schedules and do not depend on the seeds, so repeatability is shown mainly by the schedules; the full experiment is run twice and must be identical. (2) The policy prices plans with the V1.4 estimator, which was exact on V1.4; if it is exact here, choosing the cheapest scale per block is largely by construction, and the experiment then measures whether the full overhead of autonomy (decisions, learning, delegation, coordination, verified memory exchange, fault recovery) costs less than what per-workload and mid-schedule choice saves over the best single fixed arm. (3) The workload set deliberately mixes reuse, optimized-L0, borderline, and state-change families (a mix is what makes a single fixed arm a compromise); the structural reasons were written before any run, but the mix itself favours any agent that can choose. (4) Fixed baselines pay no decision, learning, coordination, delegation, or memory-exchange costs. (5) Software simulation only; proxy prices, not market prices.";

export const BOUNDARY_AR2 =
  "Software simulation only. Not a customer-facing agent product; customer acquisition is later and not claimed; customer feedback is not a development gate. V1.5 Hardware correspondence stays PROPOSED. Physical board power is unmeasured: needs real board. 4D-SCP is a research stub, not integrated (4D-SCP STUB). Acquisition gate LOCKED (0 of 5). Level 4 untouched. No PHI. No clinical claims.";

export const STRATEGIC_AR2 = [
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

export function sealedFileHashes(root = repoRoot()): Record<string, string> {
  return Object.fromEntries(SEALED_FILES_AR2.map((rel) => [rel, sha256Text(readFileSync(join(root, rel), "utf8"))]));
}

export function workloadsAR2(seedList: readonly number[] = FRESH_SEEDS_AR2): WorkloadAR2[] {
  const tasks = buildAR2Tasks(seedList);
  return FAMILIES_AR2.map((spec) => ({ id: spec.id, profile: spec.profile, shape: spec.shape, tasks: tasks[spec.id]!, plan: symbolicPlanAR2(spec.id) }));
}

/** Smoke workloads (not test data): the eight V1.4 families on the V1.4 seeds, with a smoke fault on shared-clusters-scaled. */
export function smokeWorkloadsV14(): { workloads: WorkloadAR2[]; fault: ExecutionFault } {
  const tasks = buildVirtualSiliconV14Tasks(FRESH_SEEDS_V14);
  return {
    workloads: FAMILIES_V14.map((spec) => ({ id: spec.id, profile: spec.profile, shape: spec.shape, tasks: tasks[spec.id]!, plan: symbolicPlanV14(spec.id) })),
    fault: { id: "F1-smoke", workload: "shared-clusters-scaled", run: 1, epoch: 24 },
  };
}

export function preregistrationBodyAR2(root = repoRoot()) {
  if ((SMOKE_DISCLOSURE_AR2 as string) === "TBD") throw new Error("the smoke-test disclosure must be written before sealing");
  return {
    format: "ar-2-preregistration",
    milestone: "AR-2",
    name: AR2_NAME,
    builds_on: "AR-1 (Agent Runtime and Multiscale Dispatch Interface, merged)",
    question: AR2_QUESTION,
    status: "PREREGISTERED — SOFTWARE SIMULATION",
    hardware_correspondence: "V1.5 Hardware correspondence stays PROPOSED and unchanged",
    policy: {
      description: POLICY_RULE_AR2,
      constants: POLICY_CONSTANTS_AR2,
      scales: SCALES_AR2,
      name_blind: "the decision function's only input is the descriptor {plan keys, shape, profile}; it never receives a family name and never reads the V1.4 frozen per-family choices",
      code_sha256: sealedFileHashes(root),
    },
    evidence: { v14: { path: V14_EVIDENCE_PATH, fixture_sha256: V14_EVIDENCE_SHA256 }, ar1: { path: AR1_EVIDENCE_PATH, fixture_sha256: AR1_EVIDENCE_SHA256 } },
    agents: AGENTS_AR2,
    workspace_private_namespace: WORKSPACE_PRIVATE_NAMESPACE,
    workloads: FAMILIES_AR2.map((spec) => ({ id: spec.id, kind: spec.kind, profile: spec.profile, shape: spec.shape, tasks: TASKS_AR2(spec), phases: spec.phases, structural_expectation: spec.structuralExpectation, structural_reason: spec.rationale, plan_sha256: sha256Text(stableJson(symbolicPlanAR2(spec.id))), seeds: seedsForAR2(spec.id) })),
    workload_order: FAMILIES_AR2.map((spec) => spec.id),
    novelty: "None of these families, input rules with these parameters, or run shapes was used by V1.0-V1.4 or AR-1; two of them change their input rule at a run boundary. Structural reasons only; not chosen by running anything on them.",
    fresh_seeds: [...FRESH_SEEDS_AR2],
    seed_rule: `${FRESH_SEEDS_AR2.length} seeds, ${SEED_BASE_AR2} + ${SEED_STEP_AR2}k for k = 0..${FRESH_SEEDS_AR2.length - 1}. No number with the prefix 1853 appears anywhere in the repository before AR-2; disjoint from 9, 13, and every V0-V1.4 and AR-1 seed list (the check asserts it). Costs do not depend on seeds.`,
    ledger: { components: [...LEDGER_COMPONENTS_AR2], rule: COST_RULE_AR2 },
    verification: VERIFICATION_RULE_AR2,
    faults: { rule: FAULT_RULE_AR2, f1: FAULT_F1, f2: { id: "F2", target: "first cross-agent recall", alteration: "one word of one retained record in the transit copy" } },
    probes: PROBE_RULE_AR2,
    success: SUCCESS_RULE_AR2,
    secondary: SECONDARY_RULE_AR2,
    verdict: VERDICT_RULE_AR2,
    repeats: "the full experiment (adaptive arm and the three fixed arms) is run twice from scratch; the two results must be identical",
    analytic_prediction: ANALYTIC_PREDICTION_AR2,
    pre_seal_smoke_tests: SMOKE_DISCLOSURE_AR2,
    caveat: CAVEAT_AR2,
    boundaries: BOUNDARY_AR2,
    strategic_constraints: STRATEGIC_AR2,
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    results_of_this_milestone_forbidden_in_this_file: true,
    replay: { command: AR2_RUN_COMMAND, check: AR2_CHECK_COMMAND },
  };
}

export function sealAR2(root = repoRoot()): { readonly text: string; readonly hash: string; readonly fileSha256: string } {
  const prereg = seal(preregistrationBodyAR2(root), "preregistrationHash");
  if (/"(totalOps|numerator|verifiedOutcomes)"/.test(prereg.text)) throw new Error("AR-2 preregistration contains a measured result field");
  unlockDriver(prereg.hash);
  return { text: prereg.text, hash: prereg.hash, fileSha256: sha256Text(prereg.text) };
}

export function runPlanAR2(root: string, workloads: readonly WorkloadAR2[], fault: ExecutionFault) {
  const adaptive = runAdaptive(root, workloads, fault, true);
  const fixed = runFixedArms(workloads, fault);
  return { adaptive, fixed };
}

export type PlanAR2 = ReturnType<typeof runPlanAR2>;
type Sum = { totalOps: number; memoryOps: number; numerator: number };
const sumOf = (items: readonly Sum[]): Sum => items.reduce((sum, item) => ({ totalOps: sum.totalOps + item.totalOps, memoryOps: sum.memoryOps + item.memoryOps, numerator: sum.numerator + item.numerator }), { totalOps: 0, memoryOps: 0, numerator: 0 });
const same = (a: Sum, b: Sum) => a.totalOps === b.totalOps && a.memoryOps === b.memoryOps && a.numerator === b.numerator;

function reconciles(ledger: { byComponent: Sum[]; byActor: Sum[]; byTag: Sum[]; total: Sum; tally: Sum }): boolean {
  return same(ledger.total, ledger.tally) && same(sumOf(ledger.byComponent), ledger.total) && same(sumOf(ledger.byActor), ledger.total) && same(sumOf(ledger.byTag), ledger.total);
}

export function evaluateAR2(plan: PlanAR2, workloads: readonly WorkloadAR2[], repeatIdentical: boolean) {
  const { adaptive, fixed } = plan;
  const adaptiveTotal = adaptive.ledger.total.numerator;
  let best = fixed[0]!;
  for (const arm of fixed.slice(1)) if (arm.ledger.total.numerator < best.ledger.total.numerator) best = arm;
  const complete = workloads.every((workload) => adaptive.blocks.filter((block) => block.workload === workload.id).reduce((sum, block) => sum + block.tasks, 0) === workload.tasks.length
    && fixed.every((arm) => arm.families.some((item) => item.workload === workload.id && item.tasks === workload.tasks.length)));
  const c1 = adaptiveTotal < best.ledger.total.numerator;
  const c2 = adaptive.blocks.every((block) => block.bitExact && block.verifiedOutcomes === block.tasks && block.bitExactMatches === block.cells) && fixed.every((arm) => arm.bitExact);
  const c3 = Object.values(adaptive.probes).every((probe) => probe.refused);
  const f1Adaptive = adaptive.blocks.filter((block) => block.fault !== null);
  const f2 = adaptive.blocks.filter((block) => block.transitRejected !== null);
  const c4 = f1Adaptive.length === 1 && f1Adaptive.every((block) => block.fault!.redoIdentical && block.fault!.lostTasks > 0)
    && fixed.every((arm) => arm.families.filter((item) => item.lostTasks > 0).length === 1)
    && f2.length === 1 && f2.every((block) => block.transitRejected!.rejections >= 1 && block.peerRecall !== null && block.peerRecall.rejections === 0 && block.peerRecall.hits === block.peerRecall.served && block.learningAdmitted);
  const c5 = reconciles(adaptive.ledger) && fixed.every((arm) => reconciles(arm.ledger));
  const criteria = { C1: c1, C2: c2, C3: c3, C4: c4, C5: c5 };
  const evidenceOk = adaptive.evidence.ok;
  const verdict: VerdictAR2 = !evidenceOk || !complete || !repeatIdentical ? "INSUFFICIENT_EVIDENCE" : Object.values(criteria).every(Boolean) ? "MET" : "NOT MET";
  // Secondary views.
  const component = (name: string) => adaptive.ledger.byComponent.find((item) => item.component === name)!.numerator;
  const tag = (name: string) => adaptive.ledger.byTag.find((item) => item.tag === name)?.numerator ?? 0;
  const perWorkload = workloads.map((workload) => {
    const arms = Object.fromEntries(fixed.map((arm) => [arm.action, arm.families.find((item) => item.workload === workload.id)!.total]));
    const oracle = Math.min(...Object.values(arms));
    const chosen = adaptive.blocks.filter((block) => block.workload === workload.id).map((block) => ({ runs: `${block.fromRun}-${block.toRun - 1}`, action: block.action, executedBy: block.executedBy }));
    return { workload: workload.id, adaptive: tag(workload.id), fixed: arms, oracle, oracleScale: Object.entries(arms).find(([, value]) => value === oracle)![0], chosen };
  });
  const executionOnly = { adaptive: component("execution"), fixed: Object.fromEntries(fixed.map((arm) => [arm.action, arm.ledger.byComponent.find((item) => item.component === "execution")!.numerator])) };
  return {
    criteria,
    verdict,
    evidenceOk,
    complete,
    repeatIdentical,
    primary: {
      adaptiveTotal,
      fixedTotals: Object.fromEntries(fixed.map((arm) => [arm.action, arm.ledger.total.numerator])),
      bestFixed: { action: best.action, arm: best.arm, total: best.ledger.total.numerator },
      difference: best.ledger.total.numerator - adaptiveTotal,
      test: `${adaptiveTotal} < ${best.ledger.total.numerator}`,
    },
    secondary: {
      perWorkload,
      oracleAggregate: perWorkload.reduce((sum, item) => sum + item.oracle, 0),
      executionOnly,
      amortizedLearning: adaptiveTotal - component("learning") - tag("one-time evidence"),
      withoutProbes: adaptiveTotal - tag("probes"),
    },
  };
}

export function buildAR2Fixture(root = repoRoot()) {
  const prereg = sealAR2(root);
  const workloads = workloadsAR2();
  const first = runPlanAR2(root, workloads, FAULT_F1);
  const second = runPlanAR2(root, workloads, FAULT_F1);
  const repeatHash = sha256Text(stableJson(first));
  const repeatIdentical = repeatHash === sha256Text(stableJson(second));
  const evaluation = evaluateAR2(first, workloads, repeatIdentical);
  const body = {
    format: "ar-2",
    milestone: "AR-2",
    name: AR2_NAME,
    question: AR2_QUESTION,
    status: "CURRENT — SOFTWARE SIMULATION",
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: prereg.fileSha256,
    preregistration_path: AR2_PREREG_PATH,
    policy_code_sha256: sealedFileHashes(root),
    fresh_seeds: [...FRESH_SEEDS_AR2],
    workloads: FAMILIES_AR2.map((spec) => ({ id: spec.id, kind: spec.kind, profile: spec.profile, shape: spec.shape, tasks: TASKS_AR2(spec), structural_expectation: spec.structuralExpectation, seeds: seedsForAR2(spec.id) })),
    evidence: first.adaptive.evidence,
    decisions: first.adaptive.decisions,
    blocks: first.adaptive.blocks,
    learning: first.adaptive.learning,
    loads: first.adaptive.loads,
    namespaces: first.adaptive.namespaces,
    probes: first.adaptive.probes,
    ledger: { adaptive: first.adaptive.ledger, fixed: first.fixed.map((arm) => ({ action: arm.action, arm: arm.arm, label: arm.label, ledger: arm.ledger, families: arm.families, bitExact: arm.bitExact })) },
    ledgerEntries: first.adaptive.ledgerEntries,
    evaluation,
    verdict: evaluation.verdict,
    repeatability: { identical: repeatIdentical, sha256: repeatHash, note: "costs are seed-independent operation counts; repeatability is shown by running the full experiment twice from scratch" },
    caveat: CAVEAT_AR2,
    strategic_constraints: STRATEGIC_AR2,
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
    scp_stub: { called: false, integrated: false, kind: SCP_STUB_KIND, label: SCP_STUB_LABEL },
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    replay: { command: AR2_RUN_COMMAND, check: AR2_CHECK_COMMAND },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed and committed before any run on the AR-2 workloads.",
  };
  const fixture = seal(body, "fixture_sha256");
  return { text: fixture.text, hash: fixture.hash, preregText: prereg.text, preregHash: prereg.hash };
}

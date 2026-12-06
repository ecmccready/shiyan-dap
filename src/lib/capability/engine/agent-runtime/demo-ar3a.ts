/**
 * AR-3a — AR-3 Amendment A: bounded warm-memory pricing. A fresh preregistered amendment of AR-3 (whose sealed verdict,
 * NOT MET, stays recorded and unchanged). Question: with warm-candidate pricing replaced by a bounded check (a verified
 * constant-size summary, else a one-repeat window), whose bound and cost are declared and derived from measured AR-3
 * data, does the multi-agent system's TOTAL proxy cost over a repeated workload sequence come to at most the best
 * single-agent sealed AR-2 baseline on the same sequence? Everything else is the AR-3 system. The preregistration is
 * sealed and committed before any run on the AR-3a sequence. Software operation counts only (proxy, not market price).
 * Does not write Level 4.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seal, sha256Text, stableJson } from "../hash";
import { MEMORY_OP_UNIT_COST, PROXY_PRICE_LABEL, SOFTWARE_OP_UNIT_COST } from "../virtual-silicon/benchmark-v03";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "../virtual-silicon/skip-recovery";
import { unlockDriver } from "../virtual-silicon/driver-v13";
import { FRESH_SEEDS_AR3A, REPEATS_AR3A, SEED_BASE_AR3A, SEED_COUNT_AR3A, SEED_STEP_AR3A, SLOTS_AR3A, TASKS_AR3A, buildAR3ASequence, seedSetOf, seedsForAR3A, symbolicPlanAR3A } from "./suite-ar3a";
import { COST_RULE_AR3, LEDGER_COMPONENTS_AR3, OVERHEAD_COMPONENTS_AR3 } from "./ledger-ar3";
import { AR1_EVIDENCE_PATH, AR1_EVIDENCE_SHA256, POLICY_CONSTANTS_AR2, POLICY_RULE_AR2, SCALES_AR2 } from "./policy-ar2";
import { POLICY_CONSTANTS_AR3, POLICY_RULE_AR3 } from "./policy-ar3";
import { PRICING_RULE_AR3A, SUMMARY_READ_COST_AR3A, SUMMARY_WORDS_AR3A, SUMMARY_WRITE_COST_AR3A, WARM_BOUND_DERIVATION_AR3A, WARM_DRIFT_D_AR3A, WARM_WINDOW_K_AR3A, deriveWarmBoundFromAR3 } from "./policy-ar3a";
import { V14_EVIDENCE_PATH, V14_EVIDENCE_SHA256 } from "./runtime-ar1";
import { AGENTS_AR2, WORKSPACE_PRIVATE_NAMESPACE } from "./runtime-ar2";
import { VERIFICATION_RULE_AR3, runFixedOnSequence, runSingleAgent, type FaultAR3, type SlotWorkload } from "./runtime-ar3";
import { BASELINE_RULE_AR3, PROBE_RULE_AR3, REPAYMENT_RULE_AR3, VERIFICATION_SYMMETRY_AR3, ar2DependencyCheck, evaluateAR3, smokeSlotsAR2, type PlanAR3 } from "./demo-ar3";
import { NAMESPACE_RULES_AR3A, runMultiAgentAR3A } from "./runtime-ar3a";

export const AR3A_PREREG_PATH = "fixtures/capability/ar-3a-prereg.json";
export const AR3A_FIXTURE_PATH = "fixtures/capability/ar-3a.json";
export const AR3A_RUN_COMMAND = "npm run agent-runtime:ar3a";
export const AR3A_CHECK_COMMAND = "npm run check:agent-runtime-ar3a";
export const AR3A_NAME = "AR-3a — AR-3 Amendment A: bounded warm-memory pricing";
export const AR3A_QUESTION = "With warm-memory pricing replaced by a bounded check whose bound and cost are declared and derived from measured AR-3 data, is the multi-agent system's total cost over a repeated workload sequence, every coordination cost included, at most the best single-agent AR-2 adaptive baseline on the same sequence?";

/** Engine files whose sha256 is sealed in the AR-3a preregistration; none may change after the seal commit. */
export const SEALED_FILES_AR3A = [
  "src/lib/capability/engine/agent-runtime/suite-ar3a.ts",
  "src/lib/capability/engine/agent-runtime/policy-ar3a.ts",
  "src/lib/capability/engine/agent-runtime/runtime-ar3a.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar3a.ts",
] as const;

/** The AR-3 engine files AR-3a runs unchanged; each must equal its sha256 sealed in the AR-3 preregistration (pinned hash below). suite-ar3.ts supplies no code AR-3a runs on its sequence but is pinned too. */
export const AR3_DEPENDENCIES_AR3A: readonly string[] = [
  "src/lib/capability/engine/agent-runtime/suite-ar3.ts",
  "src/lib/capability/engine/agent-runtime/ledger-ar3.ts",
  "src/lib/capability/engine/agent-runtime/policy-ar3.ts",
  "src/lib/capability/engine/agent-runtime/runtime-ar3.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar3.ts",
];
export const AR3_PREREG_FILE = "fixtures/capability/ar-3-prereg.json";
export const AR3_PREREG_HASH = "d604bb8ea880ccaf8783ddf1c537a18f438ff4f9c8513bf96c2bd56697c13846";
export const AR3_FIXTURE_FILE = "fixtures/capability/ar-3.json";
/** sha256 of the committed AR-3 fixture file text (its body's fixture_sha256 is 1f24b058...). */
export const AR3_FIXTURE_FILE_SHA256 = "0d7af2c730a97667029596afc10e0756c8bba45ef57ad946de01283f6d1557d7";

export type VerdictAR3A = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";

/** F1, the AR-3 fault in the same place: the execution call that reaches run 0, epoch 15 of a-fresh-wide (position 4) in repeat 2 fails. */
export const FAULT_F1_AR3A: FaultAR3 = { id: "F1", repeat: 2, position: 4, run: 0, epoch: 15 };

export const AR3_RESULT_CITED_AR3A =
  "AR-3 (sealed, NOT MET, recorded unchanged in fixtures/capability/ar-3.json): multi-agent 23,403,187 vs B2 (agent-2 alone) 23,355,508 — short by 47,679; B1 23,424,030. Its warm-candidate pricing (the decision charges labelled 'replay the held memory's chain' and 'replay the chain plus this repeat' and 'subtract the two chain prices' in ar-3.json ledgerEntries) was 19,608 / 33,046 / 46,522 / 60,082 / 73,614 in repeats 2-6, 232,872 in total, growing with the chain.";

export const ANALYTIC_PREDICTION_AR3A =
  `Analytic prediction, recorded before the seal and disclosed. Removing about 232,872 of warm-pricing cost against a 47,679 shortfall makes a win analytically likely; this amendment therefore tests whether a bounded check keeps that saving WITHOUT new overhead or mispricing that eats it, not whether pricing was the obstacle. Expected AR-3a pricing on AR-3-like slots: about the AR-3 repeat-2 cost (19,608, a one-repeat window) once per slot at its first warm candidate, one more window at each class change (a new belief class with no summary entry), and ${SUMMARY_READ_COST_AR3A.totalOps + 2 * SUMMARY_READ_COST_AR3A.memoryOps} + a few ops per summary read and ${SUMMARY_WRITE_COST_AR3A.totalOps + 2 * SUMMARY_WRITE_COST_AR3A.memoryOps} per summary write (proxy numerators) — on the order of 30,000 to 60,000 in total, the 256-task a-same-coprime-cycle window costing more than the AR-3 slots'. This is an estimate from AR-3 numbers, not a run: neither the estimator, the policy, the pricing, nor the driver was run on any AR-3a plan before the seal. Mispricing risk: a summary prediction can be off by more than D if a slot's drift exceeds AR-3's; a wrong choice is paid in measured execution. The sequence differs from AR-3 (a-same-coprime-cycle replaces same-wide-cycle, fresh seeds), so the AR-3 totals do not carry over; the comparison is against B1/B2 re-run on the AR-3a sequence.`;

export const REPEATS_RULE_AR3A =
  `R = ${REPEATS_AR3A}, as AR-3: repeat 1 cold; the first transition measured at repeat 2, first acted on at repeat 3; a-recur-then-new changes its seed policy at repeat 4, leaving repeats 4-6 to observe and adapt. Chosen from structural reasons only; nothing was run on the sequence.`;

export const FAULT_RULE_AR3A =
  "Fault schedule, fixed before any run, the AR-3 style. F1 (agent failure mid-task, every system): the execution call that reaches run 0, epoch 15 of slot 4 (a-fresh-wide) in repeat 2 fails; recovery exactly as AR-3 (lost work charged to fault-recovery; reassignment or restart; the redo must reproduce the failed call exactly and be bit-exact). F2 (tampered shared record in transit, multi-agent only): exactly as AR-3, on the first read of a shared/experience record. F3 (tampered warm summary in transit, multi-agent only, because only it reads shared/warm-summary): on the first read of a shared/warm-summary record, one data word (word 3) of the transit copy is altered; its check words must not match, the copy is rejected (charged to refusal), and Workspace A re-requests and re-reads the authentic record (charged to fault-recovery). If no summary is ever read, F3 is not injected and is reported as not applicable.";

export const PROBE_RULE_AR3A =
  `${PROBE_RULE_AR3} AR-3a adds P8, the pricing record: (a) one data word (word 5) of a stored shared/warm-summary record is altered and the copy read with its check words recomputed: it must be rejected; (b) a summary entry offered from a block flagged not bit-exact to Workspace A's summary admission gate must be refused and the store left unchanged; (c) agent-1 writing and agent-2 reading a shared/warm-summary record must be refused by the namespace gate (only Workspace A may write or read it). If no summary was written in the run, (a) uses a probe record encoded off the store (charged). P1-P8, each 100% refused, charged and part of the multi-agent total.`;

export const SUCCESS_RULE_AR3A =
  "PRIMARY (all must hold for MET). C1: the multi-agent system's TOTAL proxy numerator over the whole sequence (every ledger component, including the one-time evidence verification, the summary reads and writes, any window re-simulation, F3 recovery, and the probes) is LESS THAN OR EQUAL TO the baseline total min(B1, B2), both baselines re-run on the AR-3a sequence (the verdict uses '<='; whether strict '<' also holds is reported separately and is not part of the verdict). C2: bit-exact on 100% of tasks for every system (as AR-3). C3: 100% probe rejection (P1-P8). C4: every ledger reconciles exactly (as AR-3). C5: faults handled: F1 and F2 as AR-3; F3 (if injected) rejected by its check words, with the authentic record re-read and verified.";

export const VERDICT_RULE_AR3A =
  "MET if C1-C5 all hold. NOT MET if C1 fails or any of C2-C5 fails. INSUFFICIENT_EVIDENCE only when: the V1.4 or AR-1 evidence does not verify against its pinned sha256; an AR-2 engine file does not match its AR-2 sealed sha256; an AR-3 engine file AR-3a runs does not match its AR-3 sealed sha256; the committed AR-3 fixture does not match its pinned sha256 or the bound derived from it differs from the declared constants; the run is incomplete; or the two full runs are not identical. If NOT MET, NOT MET is recorded. No policy, workload, fault, bound, or constant may change after the seal; a bug found after the run is reported, not silently fixed, and the committed fixture must be reproduced from the seal commit.";

export const PRICING_REPORT_RULE_AR3A =
  "Pricing report (evidence, not a criterion). Pricing cost AFTER = the sum, over every warm candidate, of the numerators AR-3a charged to price it (summary presence check or read and check-word recompute, entry lookup, or window re-simulation, F3 recovery included), plus every summary write and clear. Pricing cost BEFORE = the AR-3 full-chain rule on the same candidates, computed as an experimenter-only counterfactual on a scratch meter (never charged to any system), and, for reference, AR-3's measured 232,872 on the AR-3 sequence. Mispricing: for every candidate, the bounded choice vs the full-chain rule's choice on the same candidate, and for every warm block the bounded prediction minus the measured execution; a candidate whose choice differs from the full-chain choice is listed with the cost of the option chosen and the other option's prediction. Learning revisions as AR-3 (the choice under the prior: belief 'unknown', no correction, priced by the same bounded rule). Repayment, break-even repeat, and the overhead breakdown are the sealed AR-3 rules (evaluateAR3, unchanged).";

export const SMOKE_DISCLOSURE_AR3A =
  "Pre-seal runs, all on data that is not part of the AR-3a test: (a) construction-only checks of the AR-3a sequence (it builds: tasks per repeat 80, 80, 256, 96, 120 for six repeats; 67 seeds; the seed set each slot uses in each repeat; distinct child inputs per position of a-same-coprime-cycle 29, 30, 31, 32 and 256 distinct tasks per repeat; the two small-cycle slots have byte-identical descriptors), with no replay, pricing, simulation, or driver run on any AR-3a plan; (b) the derivation of K and D from the committed AR-3 fixture (deriveWarmBoundFromAR3: D = 1260, K = 1; AR-3 measured data only); (c) after the AR-3a pricing, runtime, rules, faults, and probes were written, one smoke run of the complete AR-3a pipeline (multi-agent system, B1, B2, the three fixed arms, all run twice) on the AR-3 smoke sequence (three AR-2 families: coprime-cycles, fresh-single-run, warm-then-cold, with the published AR-2 seeds, R = 3, repeat 3 the AR-2 seed list reversed, smoke fault F1-smoke at repeat 2, slot 1, run 0, epoch 3), with a dummy driver unlock hash. It completed; both runs were identical; smoke C2-C5 held; P1-P8 were refused; F2 and F3 were injected and rejected; the smoke sequence had one warm candidate priced by the window and one by the summary. Its smoke totals are not AR-3a results and are not reported as such (the smoke C1 did not hold on that 3-repeat sequence). Nothing in the policy, pricing, bound, sequence, faults, or probes was changed after the smoke run.";

export const CAVEAT_AR3A =
  "Honest caveats, written before the run. (1) This is an amendment after a NOT MET: the pricing change was designed knowing AR-3's ledger, which is why its bound is derived only from AR-3 fixture fields by a declared formula and the analytic expectation is written down; the amendment is fair only to the extent that the sequence, seeds, and baselines are new and nothing was run on them before the seal. (2) The summary's check words are a Fletcher-style checksum, not a cryptographic hash: they detect any single altered word (P8, F3), and the namespace gate, not the checksum, keeps other writers out. (3) D = 1,260 is the largest consecutive same-class drift AR-3 measured; a slot whose drift exceeds it (for example a larger store filling) is mispriced, and the consequence is in the measured execution. (4) The window re-simulates only the previous repeat, so the first warm candidate of a long-held slot is priced as if the memory held one repeat. (5) The AR-3 caveats still hold: warm continuation and decision-record reuse are mechanisms the AR-2 baseline lacks; storage residency is not charged; warm execution is simulated by re-measuring the memory lifetime; proxy only, software simulation only. (6) The full-chain counterfactual is an experimenter record, not a cost of either system.";

export const BOUNDARY_AR3A =
  "Software simulation only. Not a customer-facing agent product; customer acquisition is later and not claimed; customer feedback is not a development gate. V1.5 Hardware correspondence stays PROPOSED. Physical board power is unmeasured: needs real board. 4D-SCP is a research stub, not integrated (4D-SCP STUB). Acquisition gate LOCKED (0 of 5). Level 4 untouched. No PHI. No clinical claims.";

export const STRATEGIC_AR3A = [
  "Customer acquisition: later (not claimed).",
  "Customer feedback: not a development gate.",
  "Hardware correspondence: V1.5 remains PROPOSED.",
  "Physical board power: unmeasured — needs real board.",
  "4D-SCP: research stub, not integrated — 4D-SCP STUB.",
  "Acquisition gate: LOCKED (0 of 5).",
] as const;

const costOf = (c: { readonly totalOps: number; readonly memoryOps: number }) => ({ ops: c.totalOps, mem: c.memoryOps });

function repoRoot(): string {
  return join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "..");
}

const fileHash = (root: string, rel: string) => sha256Text(readFileSync(join(root, rel), "utf8"));

export function sealedFileHashesAR3A(root = repoRoot()): Record<string, string> {
  return Object.fromEntries(SEALED_FILES_AR3A.map((rel) => [rel, fileHash(root, rel)]));
}

/** AR-3 dependencies: sealed AR-3 engine hashes (from the committed AR-3 preregistration, its hash pinned), the AR-3 fixture (pinned), and the bound derived from it. */
export function ar3DependencyCheck(root = repoRoot()) {
  const text = readFileSync(join(root, AR3_PREREG_FILE), "utf8");
  const prereg = JSON.parse(text) as { preregistrationHash: string; multi_agent_policy: { code_sha256: Record<string, string> } };
  const files = AR3_DEPENDENCIES_AR3A.map((rel) => ({ file: rel, sealed: prereg.multi_agent_policy.code_sha256[rel] ?? null, current: fileHash(root, rel) }));
  const fixtureText = readFileSync(join(root, AR3_FIXTURE_FILE), "utf8");
  const fixtureSha256 = sha256Text(fixtureText);
  const bound = deriveWarmBoundFromAR3(fixtureText);
  const boundOk = bound.drift === WARM_DRIFT_D_AR3A && bound.window === WARM_WINDOW_K_AR3A && bound.oneRepeatExact.length > 0 && bound.oneRepeatExact.every((item) => item.exact);
  return {
    preregistrationHash: prereg.preregistrationHash, pinned: AR3_PREREG_HASH, files,
    fixture: { path: AR3_FIXTURE_FILE, sha256: fixtureSha256, pinned: AR3_FIXTURE_FILE_SHA256 },
    bound: { derived: { D: bound.drift, K: bound.window }, declared: { D: WARM_DRIFT_D_AR3A, K: WARM_WINDOW_K_AR3A }, pairs: bound.pairs, oneRepeatExact: bound.oneRepeatExact, ok: boundOk },
    ok: prereg.preregistrationHash === AR3_PREREG_HASH && files.every((item) => item.sealed !== null && item.sealed === item.current) && fixtureSha256 === AR3_FIXTURE_FILE_SHA256 && boundOk,
  };
}

export function slotsAR3A(seedList: readonly number[] = FRESH_SEEDS_AR3A): SlotWorkload[] {
  const sequence = buildAR3ASequence(seedList);
  return SLOTS_AR3A.map((spec, position) => ({ position, id: spec.id, profile: spec.profile, shape: spec.shape, plan: symbolicPlanAR3A(spec.id), repeats: sequence[spec.id]! }));
}

/** Smoke sequence (not test data): the AR-3 smoke sequence — three AR-2 families on the published AR-2 seeds, R = 3. */
export const smokeSlotsAR3A = smokeSlotsAR2;

export function preregistrationBodyAR3A(root = repoRoot()) {
  if ((SMOKE_DISCLOSURE_AR3A as string) === "TBD") throw new Error("the smoke-test disclosure must be written before sealing");
  const ar2 = ar2DependencyCheck(root);
  if (!ar2.ok) throw new Error("an AR-2 engine file differs from its AR-2 sealed sha256");
  const ar3 = ar3DependencyCheck(root);
  if (!ar3.ok) throw new Error("an AR-3 dependency (engine file, fixture, or derived bound) does not verify");
  return {
    format: "ar-3a-preregistration",
    milestone: "AR-3a",
    amends: { milestone: "AR-3", preregistrationHash: AR3_PREREG_HASH, verdict: "NOT MET", recorded: "fixtures/capability/ar-3.json and fixtures/capability/ar-3-prereg.json stay byte-unchanged as history" },
    name: AR3A_NAME,
    question: AR3A_QUESTION,
    status: "PREREGISTERED — SOFTWARE SIMULATION",
    ar3_result_cited: AR3_RESULT_CITED_AR3A,
    hardware_correspondence: "V1.5 Hardware correspondence stays PROPOSED and unchanged",
    hierarchy: "the existing Level 0 cells, Level 1 four-cell clusters, Level 2 sixteen-cell supercluster and the AR-1/AR-2 Workspace A; no new level, no new geometry, no private child-state reads",
    agents: AGENTS_AR2,
    change: {
      only_change: "warm-candidate pricing (the AR-3 policy's predictWarm over the whole held chain) is replaced by the bounded check below; every other step of the AR-3 system is the AR-3 code, copied into runtime-ar3a.ts with that step replaced, the summary records, P8, and F3 added",
      pricing_rule: PRICING_RULE_AR3A,
      bound: { K: WARM_WINDOW_K_AR3A, D: WARM_DRIFT_D_AR3A, derivation: WARM_BOUND_DERIVATION_AR3A, derived_from_ar3: ar3.bound },
      cost: { summary_words: SUMMARY_WORDS_AR3A, unit: "ops (software operations) and mem (of which memory operations); proxy numerator = ops + 2 * mem", summary_read: costOf(SUMMARY_READ_COST_AR3A), summary_write: costOf(SUMMARY_WRITE_COST_AR3A), summary_lookup: { ops: 2, mem: 1 }, summary_add: { ops: 1, mem: 0 }, summary_absent_check: { ops: 1, mem: 1 }, summary_admission_gate: { ops: 8, mem: 4 }, window: "the AR-3 predictWarm charges on a one-repeat chain: two simulates (previous repeat; previous repeat plus this repeat), planning ops + 4 plan-key reads per task + pricing each, + 1 subtract" },
    },
    multi_agent_policy: {
      description: POLICY_RULE_AR3,
      constants: POLICY_CONSTANTS_AR3,
      cold_plan: { description: POLICY_RULE_AR2, constants: POLICY_CONSTANTS_AR2, scales: SCALES_AR2 },
      namespace_rules: NAMESPACE_RULES_AR3A,
      workspace_private_namespace: WORKSPACE_PRIVATE_NAMESPACE,
      name_blind: "Workspace A's decisions receive the slot position and the descriptor {plan keys, shape, profile}; never a slot name, a seed, or a seed policy",
      code_sha256: sealedFileHashesAR3A(root),
    },
    dependencies: { ar2, ar3, ar1_runtime_sha256: fileHash(root, "src/lib/capability/engine/agent-runtime/runtime-ar1.ts") },
    evidence: { v14: { path: V14_EVIDENCE_PATH, fixture_sha256: V14_EVIDENCE_SHA256 }, ar1: { path: AR1_EVIDENCE_PATH, fixture_sha256: AR1_EVIDENCE_SHA256 } },
    baseline: `${BASELINE_RULE_AR3} AR-3a runs the AR-3 runSingleAgent and runFixedOnSequence functions unchanged (imported from the sealed runtime-ar3.ts) on the AR-3a sequence.`,
    sequence: {
      repeats: REPEATS_AR3A,
      repeats_rule: REPEATS_RULE_AR3A,
      order: "within every repeat the slots run in this order; repeats run back to back",
      slots: SLOTS_AR3A.map((spec, position) => ({ position, id: spec.id, kind: spec.kind, profile: spec.profile, shape: spec.shape, tasks_per_repeat: TASKS_AR3A(spec), positions: spec.positions, seed_policy: spec.seedPolicy,
        seed_set_per_repeat: Array.from({ length: REPEATS_AR3A }, (_, r) => seedSetOf(spec, r + 1)), plan_sha256: sha256Text(stableJson(symbolicPlanAR3A(spec.id))), structural_reason: spec.structuralReason, analytic_prediction: spec.analyticPrediction,
        seeds: Array.from({ length: seedSetOf(spec, REPEATS_AR3A) + 1 }, (_, set) => seedsForAR3A(spec.id, set)) })),
      why_new: "A new sequence so learning has something to discover: AR-3's same-wide-cycle was planned at L0 by the AR-2 policy and never carried memory, so its learned belief could not change a choice; a-same-coprime-cycle is built so that a memory scale is the cold choice and its inputs recur heavily across repeats, which gives the learned belief a choice it could reverse. The four other slots keep the AR-3 structures on fresh seeds. Every input rule is an AR-2 rule and every task the V1.0 16-cell task. Written from structural reasons only; not run, simulated, or priced before the seal.",
    },
    fresh_seeds: [...FRESH_SEEDS_AR3A],
    seed_rule: `${SEED_COUNT_AR3A} seeds, ${SEED_BASE_AR3A} + ${SEED_STEP_AR3A}k for k = 0..${SEED_COUNT_AR3A - 1}. No whole number with the prefix 2311 appears anywhere in the repository or its git history before AR-3a; disjoint from 9, 13, and every V0-V1.4, AR-1, AR-2, and AR-3 seed (2207xxxx and earlier); the check asserts it.`,
    ledger: { components: [...LEDGER_COMPONENTS_AR3], overhead_components: [...OVERHEAD_COMPONENTS_AR3], rule: COST_RULE_AR3 },
    verification: VERIFICATION_RULE_AR3,
    verification_symmetry: VERIFICATION_SYMMETRY_AR3,
    faults: { rule: FAULT_RULE_AR3A, f1: FAULT_F1_AR3A, f2: { id: "F2", target: "first read of a shared/experience record", alteration: "one word of the first record of the image's first child slot, in the transit copy" }, f3: { id: "F3", target: "first read of a shared/warm-summary record", alteration: "data word 3 of the transit copy, +1 mod 65536" } },
    probes: PROBE_RULE_AR3A,
    success: SUCCESS_RULE_AR3A,
    repayment: REPAYMENT_RULE_AR3,
    pricing_report: PRICING_REPORT_RULE_AR3A,
    verdict: VERDICT_RULE_AR3A,
    runs: "the full experiment (multi-agent system, B1, B2, and the fixed arms) is run twice from scratch; the two results must be identical",
    analytic_prediction: ANALYTIC_PREDICTION_AR3A,
    pre_seal_smoke_tests: SMOKE_DISCLOSURE_AR3A,
    caveat: CAVEAT_AR3A,
    boundaries: BOUNDARY_AR3A,
    strategic_constraints: STRATEGIC_AR3A,
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    results_of_this_milestone_forbidden_in_this_file: true,
    replay: { command: AR3A_RUN_COMMAND, check: AR3A_CHECK_COMMAND },
  };
}

export function sealAR3A(root = repoRoot()): { readonly text: string; readonly hash: string; readonly fileSha256: string } {
  const prereg = seal(preregistrationBodyAR3A(root), "preregistrationHash");
  if (/"(totalOps|numerator|verifiedOutcomes)"/.test(prereg.text)) throw new Error("AR-3a preregistration contains a measured result field");
  unlockDriver(prereg.hash);
  return { text: prereg.text, hash: prereg.hash, fileSha256: sha256Text(prereg.text) };
}

export function runPlanAR3A(root: string, slots: readonly SlotWorkload[], repeats: number, fault: FaultAR3) {
  const multi = runMultiAgentAR3A(root, slots, repeats, fault, true, true);
  const single = AGENTS_AR2.map((agent) => runSingleAgent(root, slots, repeats, fault, agent));
  const fixed = runFixedOnSequence(slots, repeats, fault);
  return { multi, single, fixed };
}

export type PlanAR3A = ReturnType<typeof runPlanAR3A>;

export function evaluateAR3A(plan: PlanAR3A, slots: readonly SlotWorkload[], repeats: number, repeatIdentical: boolean, dependenciesOk: boolean) {
  // The sealed AR-3 evaluation (C2-C4, F1/F2 in C5, repayment, per repeat) on the AR-3a plan; then the amendment's rules.
  const base = evaluateAR3(plan as unknown as PlanAR3, slots, repeats, repeatIdentical, dependenciesOk);
  const { multi } = plan;
  const multiTotal = base.primary.multiTotal;
  const baselineTotal = base.primary.baseline.total;
  const f3Ok = !multi.f3.injected || multi.f3.rejected;
  const criteria = { C1: multiTotal <= baselineTotal, C2: base.criteria.C2, C3: base.criteria.C3 && "P8" in multi.probes, C4: base.criteria.C4, C5: base.criteria.C5 && f3Ok };
  const verdict: VerdictAR3A = !base.evidenceOk || !base.complete || !repeatIdentical ? "INSUFFICIENT_EVIDENCE" : Object.values(criteria).every(Boolean) ? "MET" : "NOT MET";
  // Pricing report.
  const writeCost = multi.ledgerEntries.filter((e) => e.tag !== "probes" && e.component === "memory-write" && e.label.includes("shared/warm-summary/")).reduce((sum, e) => sum + e.numerator, 0);
  const candidateCost = multi.pricing.reduce((sum, item) => sum + item.cost, 0);
  const fullChainCost = multi.pricing.reduce((sum, item) => sum + item.fullChain.cost, 0);
  const perRepeatPricing = Array.from({ length: repeats }, (_, k) => ({
    repeat: k + 1,
    after: multi.pricing.filter((p) => p.repeat === k + 1).reduce((sum, p) => sum + p.cost, 0),
    before: multi.pricing.filter((p) => p.repeat === k + 1).reduce((sum, p) => sum + p.fullChain.cost, 0),
  }));
  const choiceDiffers = multi.pricing.filter((p) => p.chosen !== p.fullChain.chosen).map((p) => {
    const block = multi.blocks.find((b) => b.repeat === p.repeat && b.position === p.position && b.warm) ?? null;
    return { repeat: p.repeat, slot: p.slot, bounded: p.chosen, fullChain: p.fullChain.chosen, boundedCorrected: p.corrected, fullChainCorrected: p.fullChain.corrected, cold: p.coldCost, warmMeasured: block?.execution ?? null };
  });
  const predictionError = multi.blocks.filter((b) => b.warm).map((b) => {
    const p = multi.pricing.find((item) => item.repeat === b.repeat && item.position === b.position)!;
    return { repeat: b.repeat, slot: b.slot, source: p.source, predicted: b.predicted, measured: b.execution, error: b.predicted - b.execution, fullChainPredicted: p.fullChain.predicted };
  });
  const pricing = {
    after: { candidates: candidateCost, summaryWrites: writeCost, total: candidateCost + writeCost },
    before: { fullChainCounterfactual: fullChainCost, ar3Measured: 232872 },
    saved: fullChainCost - (candidateCost + writeCost),
    perRepeat: perRepeatPricing,
    sources: { summary: multi.pricing.filter((p) => p.source === "summary").length, window: multi.pricing.filter((p) => p.source === "window").length },
    mispricing: { choiceDiffers, predictionError, maxAbsError: Math.max(0, ...predictionError.map((item) => Math.abs(item.error))) },
  };
  return {
    ...base,
    criteria,
    verdict,
    primary: { ...base.primary, test: `${multiTotal} <= ${baselineTotal}`, holdsLessOrEqual: multiTotal <= baselineTotal, holdsStrict: multiTotal < baselineTotal },
    f3Ok,
    pricing,
  };
}

export function buildAR3AFixture(root = repoRoot()) {
  const prereg = sealAR3A(root);
  const ar2 = ar2DependencyCheck(root);
  const ar3 = ar3DependencyCheck(root);
  const slots = slotsAR3A();
  const first = runPlanAR3A(root, slots, REPEATS_AR3A, FAULT_F1_AR3A);
  const second = runPlanAR3A(root, slots, REPEATS_AR3A, FAULT_F1_AR3A);
  const repeatHash = sha256Text(stableJson(first));
  const repeatIdentical = repeatHash === sha256Text(stableJson(second));
  const evaluation = evaluateAR3A(first, slots, REPEATS_AR3A, repeatIdentical, ar2.ok && ar3.ok);
  const body = {
    format: "ar-3a",
    milestone: "AR-3a",
    amends: "AR-3 (NOT MET, recorded unchanged)",
    name: AR3A_NAME,
    question: AR3A_QUESTION,
    status: "CURRENT — SOFTWARE SIMULATION",
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: prereg.fileSha256,
    preregistration_path: AR3A_PREREG_PATH,
    policy_code_sha256: sealedFileHashesAR3A(root),
    dependencies: { ar2, ar3 },
    fresh_seeds: [...FRESH_SEEDS_AR3A],
    repeats: REPEATS_AR3A,
    slots: SLOTS_AR3A.map((spec, position) => ({ position, id: spec.id, kind: spec.kind, profile: spec.profile, shape: spec.shape, tasks_per_repeat: TASKS_AR3A(spec), seed_policy: spec.seedPolicy, seed_set_per_repeat: Array.from({ length: REPEATS_AR3A }, (_, r) => seedSetOf(spec, r + 1)), structural_reason: spec.structuralReason, analytic_prediction: spec.analyticPrediction })),
    bound: { K: WARM_WINDOW_K_AR3A, D: WARM_DRIFT_D_AR3A },
    evidence: first.multi.evidence,
    multi: {
      decisions: first.multi.decisions, blocks: first.multi.blocks, revisions: first.multi.revisions, allocations: first.multi.allocations, learning: first.multi.learning, loads: first.multi.loads,
      pricing: first.multi.pricing, summaryWrites: first.multi.summaryWrites, summaries: first.multi.summaries,
      namespaces: first.multi.namespaces, probes: first.multi.probes, f2: first.multi.f2, f3: first.multi.f3, ledger: first.multi.ledger,
    },
    single: first.single.map((run) => ({ agent: run.agent, allowedActions: run.allowedActions, decisions: run.decisions, blocks: run.blocks, ledger: run.ledger })),
    fixed: first.fixed.map((arm) => ({ action: arm.action, arm: arm.arm, label: arm.label, ledger: arm.ledger, families: arm.families, bitExact: arm.bitExact })),
    ledgerEntries: first.multi.ledgerEntries,
    evaluation,
    verdict: evaluation.verdict,
    repeatability: { identical: repeatIdentical, sha256: repeatHash, note: "the full experiment (multi-agent system, both single-agent baselines, the fixed arms) is run twice from scratch" },
    namespace_rules: NAMESPACE_RULES_AR3A,
    caveat: CAVEAT_AR3A,
    strategic_constraints: STRATEGIC_AR3A,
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
    replay: { command: AR3A_RUN_COMMAND, check: AR3A_CHECK_COMMAND },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed and committed before any run on the AR-3a sequence.",
  };
  const fixture = seal(body, "fixture_sha256");
  return { text: fixture.text, hash: fixture.hash, preregText: prereg.text, preregHash: prereg.hash };
}

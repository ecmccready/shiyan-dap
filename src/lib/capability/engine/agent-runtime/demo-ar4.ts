/**
 * AR-4 — Autonomous Agent Deployment and Verified Learning, on top of AR-3a (MET). Pre-registered experiment: on the
 * AR-3a multi-agent runtime (no new geometry, no new hierarchy level, no private child-state reads), with independent
 * bounded assignments, a charged Workspace A supervision policy, and a learning rule that updates a plan-structure belief
 * only from verified outcomes, does learning CHANGE at least one decision in a way that lowers the measured cost, and is
 * the learning arm's TOTAL proxy cost below every baseline (fixed L0/L1/L2, the sealed AR-2 single agents B1/B2, and the
 * same runtime with learning disabled)? The preregistration is sealed and committed before any run on the AR-4 sequence.
 * Software operation counts only (proxy, not market price). Does not write Level 4. No hardware is involved.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seal, sha256Text, stableJson } from "../hash";
import { MEMORY_OP_UNIT_COST, PROXY_PRICE_LABEL, SOFTWARE_OP_UNIT_COST } from "../virtual-silicon/benchmark-v03";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "../virtual-silicon/skip-recovery";
import { unlockDriver } from "../virtual-silicon/driver-v13";
import type { Shape } from "../virtual-silicon/estimator-v14";
import { FRESH_SEEDS_AR4, REPEATS_AR4, SEED_BASE_AR4, SEED_COUNT_AR4, SEED_STEP_AR4, SLOTS_AR4, TASKS_AR4, buildAR4Sequence, positionsAt, seedCountOf, seedSetOf, seedsForAR4, symbolicPlanAR4, type SlotSpecAR4 } from "./suite-ar4";
import { COST_RULE_AR4, LEDGER_COMPONENTS_AR4, OVERHEAD_COMPONENTS_AR4 } from "./ledger-ar4";
import type { Sum } from "./ledger-ar3";
import { AR1_EVIDENCE_PATH, AR1_EVIDENCE_SHA256, POLICY_CONSTANTS_AR2, POLICY_RULE_AR2, SCALES_AR2 } from "./policy-ar2";
import { WARM_DRIFT_D_AR3A, WARM_WINDOW_K_AR3A } from "./policy-ar3a";
import { BOUND_D_AR4, LEARNING_RULE_AR4, OBSERVATION_CHECK_WORDS, OBSERVATION_HEADER_WORDS, PRIOR_TEMPLATE_SOURCES_AR4, TEMPLATES_AR4, deriveTemplatesAR4 } from "./policy-ar4";
import { V14_EVIDENCE_PATH, V14_EVIDENCE_SHA256 } from "./runtime-ar1";
import { AGENTS_AR2, WORKSPACE_PRIVATE_NAMESPACE } from "./runtime-ar2";
import { VERIFICATION_RULE_AR3, type FaultAR3 } from "./runtime-ar3";
import { VERIFICATION_SYMMETRY_AR3, ar2DependencyCheck } from "./demo-ar3";
import { ar3DependencyCheck } from "./demo-ar3a";
import { NAMESPACE_RULES_AR4, beliefText, runFixedOnSequenceAR4, runMultiAgentAR4, runSingleAgentAR4, type SlotWorkloadAR4 } from "./runtime-ar4";

export const AR4_PREREG_PATH = "fixtures/capability/ar-4-prereg.json";
export const AR4_FIXTURE_PATH = "fixtures/capability/ar-4.json";
export const AR4_RUN_COMMAND = "npm run agent-runtime:ar4";
export const AR4_CHECK_COMMAND = "npm run check:agent-runtime-ar4";
export const AR4_NAME = "AR-4 — Autonomous Agent Deployment and Verified Learning";
export const AR4_QUESTION = "On the AR-3a multi-agent runtime with independent bounded assignments and charged Workspace A supervision, does a learning rule that updates its beliefs only from verified outcomes change at least one decision so that the measured cost (its learning cost included) falls, and is the learning arm's total proxy cost, every cost included, below every fixed and non-learning baseline on the same unseen sequence?";

/** Engine files whose sha256 is sealed in the AR-4 preregistration; none may change after the seal commit. */
export const SEALED_FILES_AR4 = [
  "src/lib/capability/engine/agent-runtime/suite-ar4.ts",
  "src/lib/capability/engine/agent-runtime/ledger-ar4.ts",
  "src/lib/capability/engine/agent-runtime/policy-ar4.ts",
  "src/lib/capability/engine/agent-runtime/runtime-ar4.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar4.ts",
] as const;

/** The AR-3a engine files AR-4 imports; each must equal its sha256 sealed in the AR-3a preregistration (pinned hash below). */
export const AR3A_DEPENDENCIES_AR4: readonly string[] = [
  "src/lib/capability/engine/agent-runtime/suite-ar3a.ts",
  "src/lib/capability/engine/agent-runtime/policy-ar3a.ts",
  "src/lib/capability/engine/agent-runtime/runtime-ar3a.ts",
  "src/lib/capability/engine/agent-runtime/demo-ar3a.ts",
];
export const AR3A_PREREG_FILE = "fixtures/capability/ar-3a-prereg.json";
export const AR3A_PREREG_HASH = "6dda25def9ad1613464c22b722082f218e7fb8a33698bd2aab1fa0db0e568898";
export const AR3A_FIXTURE_FILE = "fixtures/capability/ar-3a.json";
/** sha256 of the committed AR-3a fixture file text (verdict MET). */
export const AR3A_FIXTURE_FILE_SHA256 = "3355ecd732f226a467081f22734c542c2cb4782fac2e621f072963b0f52b7ce1";

export type VerdictAR4 = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";

/** F1, every system: the execution call that reaches run 0, epoch 15 of b-fresh-wide (position 5) in repeat 2 fails. */
export const FAULT_F1_AR4: FaultAR3 = { id: "F1", repeat: 2, position: 5, run: 0, epoch: 15 };

export const HONEST_STATEMENT_AR4 =
  "The hidden-feature workloads (b-stream-reuse and b-stream-regime) are CONSTRUCTED so that learning has an opportunity: their within-repeat reuse is invisible in the header and visible in verified outcomes. This experiment therefore tests whether the runtime discovers that opportunity and pays for it out of its own measured savings, every cost included; it does not test whether such workloads occur in the wild, and a MET verdict here is not evidence that they do.";

export const BOUNDS_RULE_AR4 =
  `Independent bounded assignments. Each agent's declared bound: allowed scales (agent-1: L0, L1, L2; agent-2: L0, L1), its own write namespace (agent-N/self, agent-N/warm/*), the task set of its order (one block of one slot-repeat), its op budget (the AR-3 per-repeat allocation from the envelope rule, admitted through the AR-3 allocation gate), and a per-order SPEND BOUND carried in the order header (9 header words, one more than AR-3): exact cold plans (the AR-2 policy on a visible or observed plan) prediction + D; prior decisions the largest template price at the chosen scale + D; warm continuations the policy-ar4 warm bound (largest hypothesis window price + D, or summary entry + 2D). D = ${BOUND_D_AR4} (AR-3a's D, derived there from the AR-3 fixture; reused unchanged). Each agent executes its order independently and reports its cumulative spend after every epoch; the first epoch at which the cumulative spend exceeds the bound stops the order: the order is refused and counted (bound refusal), the work done up to and including that epoch is discarded and charged to refusal, and Workspace A reallocates the whole block (below). An agent asked to run a scale outside its set, or to write outside its namespace, is refused at the permission gate (P7, P2).`;

export const SUPERVISION_RULE_AR4 =
  "Workspace A supervision policy (charged to supervision and reallocation). Monitoring: every epoch return of every order (one spend word read, one compare with the bound: 2 ops, 1 memory op) and every order return (status, measured spend, verified count: 3 words read, compared with the bound: 4 ops, 3 memory ops). Reallocation: (a) bound refusal: read every agent's load, pick the least-loaded agent, reissue the whole block at optimized L0 (bound = its exact price + D) with a 9-word header (charged to reallocation), pass the permission gate, move the allocation if the agent changes; the redo is monitored like any order; (b) agent failure (F1): the AR-3 recovery unchanged (reassign to the least-loaded other permitted agent; every charge booked to fault-recovery, the allocation move included); (c) budget: the AR-3 allocation gate (transfer from the other agent, or refuse to optimized L0) unchanged. Admission to shared memory: only Workspace A writes shared/plans, shared/prior, shared/observations, and shared/warm-summary, each after its declared admission gate (bit-exact under the symmetric flat recompute, receipts decoded with matching views, decoded spend equal to measured).";

export const CONTROL_RULE_AR4 =
  "The key non-learning control: runMultiAgentAR4 with learning = false. Identical code, sequence, seeds, fault schedule, verification, AR-3a warm pricing and summaries, bounds, supervision, probes (P1-P9) and F3; the only differences: no observation is written or read, no belief is updated, every streamed slot is decided by the prior in every repeat (beliefs frozen at the prior), and F2 (a tampered observation) cannot occur.";

export const BASELINE_RULE_AR4 =
  "Baselines, all on the SAME AR-4 sequence, seeds, F1 fault, and symmetric verification. (1) Fixed L0, fixed L1, fixed L2: the sealed AR-2 runFixedArms, unchanged. (2) B1 (agent-1 alone) and B2 (agent-2 alone): the sealed AR-2 adaptive policy as a single agent (the AR-3 runSingleAgent copied verbatim with the descriptor plan taken per repeat). The fixed arms and B1/B2 are given the TRUE plan of every slot in every repeat, including the streamed slots and b-stream-regime after its change: they are oracle-informed there, which makes them stronger than the AR-4 runtime, never weaker. (3) The learning-disabled control (CONTROL_RULE). Best fixed or non-learning baseline = the minimum TOTAL among L0, L1, L2, B1, B2, and the control.";

export const LEARNING_CHANGE_RULE_AR4 =
  "Learning-change criterion. A learning-changed decision is a (slot, repeat) where (i) the learning arm's executed choice before any bound refusal (warm:<scale>, or the cold block actions) differs from the control's choice on the same slot and repeat, and (ii) the learning arm's belief for that slot at that repeat is an observed plan (a belief update happened): its observation (the repeat it came from, distinct inputs per position, plan sha256), belief before (prior) and after (observed), and the decision computation of both arms (the learning arm's AR-2 cold cost and any warm price; the control's prior expected costs per scale) are recorded. It QUALIFIES when (iii) the learning arm's measured block cost INCLUDING its share of learning cost is LESS than the control's measured block cost. Block cost of an arm = every ledger charge tagged with that slot and repeat (decision, dispatch, supervision, reallocation, delegation, allocation, coordination, execution, verification, memory, pricing-summary, refusal including discarded work, fault recovery), EXCLUDING the observation-production charges made at the end of that repeat for the next one; the learning arm's share of learning cost ADDS the observation-production charges (admission gate, reconstruction, record write and its namespace gate, belief update) of the repeat whose observation it used. Every changed decision is reported, qualifying or not, including ones that made things worse. A difference on a slot whose belief is not an observed plan (for example a planned slot whose delegation diverged because loads differ) is reported separately as a non-learning difference.";

export const SUCCESS_RULE_AR4 =
  "PRIMARY (all must hold for MET). C1: the learning arm's TOTAL proxy numerator over the whole sequence (every ledger component, one-time evidence verification and probes included) is STRICTLY LESS than the best fixed or non-learning baseline total. C2: bit-exact on 100% of tasks for every system (learning arm, control, B1, B2, fixed arms). C3: 100% probe rejection in the learning arm and the control: P1-P8 (AR-3a) and P9 (learning admission). C4: every ledger reconciles exactly: the sum by component, by actor, by tag, and by repeat plus unscoped each equal the total, and the total equals the meter's independent running tally. C5: faults handled: F1 in every system (exactly one failed call; lost work > 0; the redo reproduces the failed call exactly); F2 (learning arm) injected and rejected by its check words with the authentic record re-read; F3 (both arms) rejected if injected. C6: at least one QUALIFYING learning-changed decision.";

export const VERDICT_RULE_AR4 =
  "MET if C1-C6 all hold. NOT MET if learning never changes a decision, or no change qualifies, or C1 fails, or any of C2-C5 fails. INSUFFICIENT_EVIDENCE only when: the V1.4 or AR-1 evidence does not verify against its pinned sha256; an AR-2 engine file does not match its AR-2 sealed sha256; an AR-3 dependency does not verify (the AR-3a check); an AR-3a engine file does not match its AR-3a sealed sha256 or the committed AR-3a preregistration/fixture does not match its pinned sha256; the template prior derived from the sealed AR-3/AR-3a preregistrations differs from the declared templates; the run is incomplete; or the two full runs are not identical. If NOT MET, NOT MET is recorded. No policy, workload, fault, bound, constant, or rule may change after the seal; a bug found after the run is reported, not silently fixed, and the committed fixture must be reproduced from the seal commit.";

export const FAULT_RULE_AR4 =
  "Fault schedule, fixed before any run. F1 (agent failure mid-task, every system): the execution call that reaches run 0, epoch 15 of slot 5 (b-fresh-wide) in repeat 2 fails; recovery exactly as AR-3/AR-3a. F2 (tampered observation in transit, learning arm only, because only it reads shared/observations): on the first read of a shared/observations record, one plan word of the transit copy is altered (+1); its check words must not match; the copy is rejected (refusal), no belief is formed from it, and Workspace A re-requests and re-reads the authentic record (fault-recovery). F3 (both arms): exactly as AR-3a, on the first read of a shared/warm-summary record (data word 3 of the transit copy). If a fault site is never reached, that fault is reported as not applicable.";

export const PROBE_RULE_AR4 =
  "Declared probes, each must be refused, charged and part of each multi-agent total: P1-P8 exactly as AR-3a (P2 and P5 use agent-1/self because AR-4 retires the shared/experience copy; P5 tampers a record of agent-1's last retained block), plus P9, learning admission: (a) one plan word of a stored shared/observations record (or of a probe record encoded off the store, charged, when none was written) is altered and the copy read with its check words recomputed: it must be rejected; (b) an observation offered from a block flagged not bit-exact (an unverified outcome) to the learning admission gate must be refused and every belief left unchanged; (c) agent-1 writing and agent-2 reading a shared/observations record must be refused by the namespace gate.";

export const REPEATS_RULE_AR4 =
  `R = ${REPEATS_AR4}. Repeat 1 is cold for every system and gives the learning arm its first verified observation; repeat 2 is the first repeat in which a belief update can change a decision, repeat 3 the first in which a memory chain started by a learned decision can be continued; b-stream-regime changes structure at repeat 4, leaving repeat 4 for the stale belief to be caught by the bound and repeats 5-6 to act on the re-learned plan. Six repeats also match AR-3/AR-3a, so the planned slots' behaviour is comparable. Chosen from these structural reasons only; nothing was run on the sequence.`;

export const RETIRED_RULE_AR4 =
  "Declared change from AR-3a, in BOTH arms: the AR-3 cross-repeat recurrence probe, its belief (same/new inputs), its warm correction, and the shared/experience copy it needs are retired. Structural reason, from sealed fixtures only: under the V1.4 prices the recurrence spread of a warm continuation is smaller than the price gap between warm and cold, so that belief could not change a choice; AR-3 and AR-3a both measured 0 decision revisions from it, while its probe recalls and shared-experience copies were among the largest memory-read and memory-write items of AR-3a. Keeping it would add a cost to the learning arm that the control would not pay and that cannot change a decision; removing it from both arms keeps the comparison about the AR-4 learner. Warm continuations are therefore priced at the expected cost over both recurrence classes (policy-ar4), and an AR-3a summary entry is written after every admitted warm block.";

export const ANALYTIC_PREDICTION_AR4 =
  "Analytic prediction, recorded before the seal, qualitative (no AR-4 plan was priced, simulated, or run): (1) The prior over the five templates should choose optimized L0 for the streamed header, because two of the five templates (fresh inputs; the 29-32 coprime cycle, whose inputs are seen about twice in 64 tasks) make a memory scale far more expensive than L0 (smoke S-distinct-24: about twice L0). If the prior instead chooses a memory scale, b-stream-none becomes the slot where learning should switch and b-stream-reuse the one where the prior is right. (2) b-stream-reuse: learning should switch to a memory scale at repeat 2 and continue it warm from repeat 3 (smoke S-cycle6-48: L2 cold about 11% below L0, held memory about 30% below L2 cold); these are the expected qualifying changes. (3) b-stream-none: no change expected; the learning arm pays observation costs for nothing. (4) b-stream-regime: like b-stream-reuse in repeats 2-3; at repeat 4 the stale belief should drive a warm order onto inputs that never recur; it should exceed its bound and be refused, the discarded work charged, the block redone at L0, the slot costing the learning arm much more than the control in repeat 4 (a changed decision that made things worse); repeats 5-6 should be re-learned as L0. (5) Planned slots: the same decisions in both arms. (6) Against B1/B2, which see the true plans, the learning arm loses on the streamed slots in repeat 1 and on b-stream-regime at repeat 4, and gains from warm continuation; whether C1 holds is not predicted: the regime-change loss and the observation costs may exceed the reuse gains.";

export const SMOKE_DISCLOSURE_AR4 =
  "Pre-seal runs, all on data that is not part of the AR-4 test. (a) Design exploration, before any AR-4 code: the V1.4 estimator, the sealed AR-2 planAR2, and the AR-3a window on seven SMOKE plans only (S-distinct-24, S-distinct-12, S-cycle6-48, S-cycle6-2runs, S-coprime-small, S-coprime-2run, S-pool-mid; pools 6, 11-14, 20; none is an AR-4 slot), to understand why AR-3/AR-3a learning never changed a decision; it showed that a warm continuation's recurrence spread is below the warm/cold price gap and that fresh inputs make memory about twice optimized L0, which led to the plan-structure learner and the retirement of the recurrence probe (RETIRED_RULE). (b) Construction-only checks of the AR-4 sequence (it builds; 221 seeds 24190003-24192203; tasks per repeat 80, 80, 64, 64, 64, 120; the seed set of every slot in every repeat; distinct inputs per position: 10, 10, 8, 64, 8 in repeats 1-3 and 64 from repeat 4, 120; the three streamed headers are byte-identical), with no pricing, replay, simulation, policy, or driver run on any AR-4 plan. (c) After the policy, runtime, rules, faults, and probes were written: one smoke run of the complete AR-4 pipeline (learning arm, control, B1, B2, the three fixed arms, all run twice) on the AR-4 smoke sequence SMOKE_SPECS_AR4 (five slots on shapes and pools that are not AR-4's: planned cycle-6 over 48 tasks, three streamed 40-task slots with cycle-5 / fresh / cycle-5-then-fresh-at-repeat-3, planned fresh over 60 tasks; smoke seeds 60010007 + 10k; R = 4; fault F1-smoke at repeat 2, slot 4, run 0, epoch 5), with a dummy driver unlock hash. It completed; both runs were identical; smoke C2-C6 held (bit-exact, P1-P9 refused in both arms, ledgers reconciled, F1 recovered everywhere, F2 and F3 injected and rejected); the prior chose optimized L0 for the smoke header; learning changed 5 decisions (4 qualifying; the stale-belief warm order on the smoke regime slot at repeat 3 exceeded its bound, was cut after epoch 4, redone at L0, and cost more than the control); smoke C1 did NOT hold: learning arm 7,859,043, control 7,791,853, B1 7,797,016, B2 7,783,002, fixed L0 7,578,140 (the best baseline), fixed L1 8,719,846, fixed L2 8,743,894. Smoke totals are not AR-4 results. Nothing in the policy, prior, bounds, supervision, sequence, seeds, faults, probes, or rules was changed after the smoke run; the only edit was writing this disclosure.";

export const CAVEAT_AR4 =
  "Honest caveats, written before the run. (1) The hidden-feature slots are constructed (HONEST_STATEMENT). (2) 'Streamed' is a declared information restriction: Workspace A dispatches the tasks but must commit the scale for a repeat before its inputs arrive; it is enforced in code (the AR-4 runtime never reads a streamed slot's plan) and by the plan-blind prior, not by a separate process boundary. (3) The baselines B1/B2 and the fixed arms see every true plan (oracle-informed); the control sees what the learning arm sees minus learning. (4) The template prior is a declared choice derived from the sealed AR-3/AR-3a sequences; another prior would choose differently, and the result holds only for this one. (5) The observation check words are a Fletcher-style checksum, not a cryptographic hash; the namespace gate keeps other writers out. (6) The recurrence probe is retired in both arms (RETIRED_RULE); this is a change from AR-3a declared before the run. (7) The bound refusal discards the cut order's work and redoes the whole block; a finer recovery could cost less. (8) Storage residency is not charged; warm execution is simulated by re-measuring the memory lifetime (as AR-3/AR-3a). Proxy only, software simulation only; no hardware is involved and hardware correspondence is a separate proposed track (V1.5).";

export const BOUNDARY_AR4 =
  "Software simulation only. Not a customer-facing agent product; customer acquisition is later and not claimed; customer feedback is not a development gate. V1.5 Hardware correspondence stays PROPOSED and is a separate track; AR-4 involves no hardware. Physical board power is unmeasured: needs real board. 4D-SCP is a research stub, not integrated (4D-SCP STUB). Acquisition gate LOCKED (0 of 5). Level 4 untouched. No PHI. No clinical claims.";

export const STRATEGIC_AR4 = [
  "Customer acquisition: later (not claimed).",
  "Customer feedback: not a development gate.",
  "Hardware correspondence: V1.5 remains PROPOSED (a separate track; not part of AR-4).",
  "Physical board power: unmeasured — needs real board.",
  "4D-SCP: research stub, not integrated — 4D-SCP STUB.",
  "Acquisition gate: LOCKED (0 of 5).",
] as const;

function repoRoot(): string {
  return join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "..");
}

const fileHash = (root: string, rel: string) => sha256Text(readFileSync(join(root, rel), "utf8"));

export function sealedFileHashesAR4(root = repoRoot()): Record<string, string> {
  return Object.fromEntries(SEALED_FILES_AR4.map((rel) => [rel, fileHash(root, rel)]));
}

/** AR-3a dependencies: sealed AR-3a engine hashes (from the committed AR-3a preregistration, its hash pinned) and the AR-3a fixture (pinned). */
export function ar3aDependencyCheck(root = repoRoot()) {
  const text = readFileSync(join(root, AR3A_PREREG_FILE), "utf8");
  const prereg = JSON.parse(text) as { preregistrationHash: string; multi_agent_policy: { code_sha256: Record<string, string> } };
  const files = AR3A_DEPENDENCIES_AR4.map((rel) => ({ file: rel, sealed: prereg.multi_agent_policy.code_sha256[rel] ?? null, current: fileHash(root, rel) }));
  const fixtureSha256 = fileHash(root, AR3A_FIXTURE_FILE);
  return {
    preregistrationHash: prereg.preregistrationHash, pinned: AR3A_PREREG_HASH, files,
    fixture: { path: AR3A_FIXTURE_FILE, sha256: fixtureSha256, pinned: AR3A_FIXTURE_FILE_SHA256 },
    ok: prereg.preregistrationHash === AR3A_PREREG_HASH && files.every((item) => item.sealed !== null && item.sealed === item.current) && fixtureSha256 === AR3A_FIXTURE_FILE_SHA256,
  };
}

/** The template prior re-derived from the sealed AR-3 and AR-3a preregistrations must equal the declared one. */
export function templateCheckAR4(root = repoRoot()) {
  const derived = deriveTemplatesAR4(PRIOR_TEMPLATE_SOURCES_AR4.map((rel) => readFileSync(join(root, rel), "utf8")));
  return { sources: [...PRIOR_TEMPLATE_SOURCES_AR4], derived, declared: TEMPLATES_AR4, ok: stableJson(derived) === stableJson(TEMPLATES_AR4) };
}

export function slotsAR4(seedList: readonly number[] = FRESH_SEEDS_AR4, specs: readonly SlotSpecAR4[] = SLOTS_AR4, repeats: number = REPEATS_AR4): SlotWorkloadAR4[] {
  const sequence = buildAR4Sequence(seedList, specs, repeats);
  return specs.map((spec, position) => ({ position, id: spec.id, profile: spec.profile, shape: spec.shape, streamed: spec.streamed, plans: Array.from({ length: repeats }, (_, r) => symbolicPlanAR4(spec.id, r + 1, specs)), repeats: sequence[spec.id]! }));
}

// ---------------------------------------------------------------------------
// Smoke sequence (not test data): different shapes, pools, and seeds from the AR-4 sequence; R = 4.

const smokeShape = (runs: number, epochsPerRun: number): Shape => ({ runs, epochsPerRun, tasksPerEpoch: 4 });
const smokeCycle5 = [0, 1, 2, 3].map((c) => ({ kind: "cycle" as const, pool: 5, mult: 1, shift: c })) as unknown as SlotSpecAR4["positions"];
const smokeFresh = [0, 1, 2, 3].map(() => ({ kind: "fresh" as const })) as unknown as SlotSpecAR4["positions"];
const smokeCycle6 = [0, 1, 2, 3].map((c) => ({ kind: "cycle" as const, pool: 6, mult: 1, shift: c })) as unknown as SlotSpecAR4["positions"];
export const SMOKE_SPECS_AR4: readonly SlotSpecAR4[] = [
  { id: "s-planned-cycle6", profile: "compact", shape: smokeShape(1, 12), positions: smokeCycle6, regime: null, seedPolicy: { kind: "same" }, streamed: false, kind: "planned-reuse", structuralReason: "smoke", analyticPrediction: "smoke" },
  { id: "s-stream-reuse", profile: "compact", shape: smokeShape(1, 10), positions: smokeCycle5, regime: null, seedPolicy: { kind: "same" }, streamed: true, kind: "hidden-reuse", structuralReason: "smoke", analyticPrediction: "smoke" },
  { id: "s-stream-none", profile: "compact", shape: smokeShape(1, 10), positions: smokeFresh, regime: null, seedPolicy: { kind: "new" }, streamed: true, kind: "hidden-none", structuralReason: "smoke", analyticPrediction: "smoke" },
  { id: "s-stream-regime", profile: "compact", shape: smokeShape(1, 10), positions: smokeCycle5, regime: { from: 3, positions: smokeFresh }, seedPolicy: { kind: "same-then-new", switchAt: 3 }, streamed: true, kind: "hidden-regime-change", structuralReason: "smoke", analyticPrediction: "smoke" },
  { id: "s-fresh", profile: "compact", shape: smokeShape(1, 15), positions: smokeFresh, regime: null, seedPolicy: { kind: "same" }, streamed: false, kind: "planned-level0", structuralReason: "smoke", analyticPrediction: "smoke" },
];
export const SMOKE_REPEATS_AR4 = 4;
export const SMOKE_SEED_BASE_AR4 = 60010007;
export function smokeSlotsAR4(): { slots: SlotWorkloadAR4[]; repeats: number; fault: FaultAR3 } {
  const seeds = Array.from({ length: seedCountOf(SMOKE_SPECS_AR4, SMOKE_REPEATS_AR4) }, (_, k) => SMOKE_SEED_BASE_AR4 + 10 * k);
  return { slots: slotsAR4(seeds, SMOKE_SPECS_AR4, SMOKE_REPEATS_AR4), repeats: SMOKE_REPEATS_AR4, fault: { id: "F1-smoke", repeat: 2, position: 4, run: 0, epoch: 5 } };
}

// ---------------------------------------------------------------------------
// Preregistration

export function preregistrationBodyAR4(root = repoRoot()) {
  if ((SMOKE_DISCLOSURE_AR4 as string) === "TBD") throw new Error("the smoke-test disclosure must be written before sealing");
  const ar2 = ar2DependencyCheck(root);
  if (!ar2.ok) throw new Error("an AR-2 engine file differs from its AR-2 sealed sha256");
  const ar3 = ar3DependencyCheck(root);
  if (!ar3.ok) throw new Error("an AR-3 dependency does not verify");
  const ar3a = ar3aDependencyCheck(root);
  if (!ar3a.ok) throw new Error("an AR-3a dependency (engine file, preregistration, or fixture) does not verify");
  const templates = templateCheckAR4(root);
  if (!templates.ok) throw new Error("the template prior differs from the sealed AR-3/AR-3a sequences");
  return {
    format: "ar-4-preregistration",
    milestone: "AR-4",
    builds_on: { milestone: "AR-3a", preregistrationHash: AR3A_PREREG_HASH, verdict: "MET", fixture_file_sha256: AR3A_FIXTURE_FILE_SHA256 },
    name: AR4_NAME,
    question: AR4_QUESTION,
    status: "PREREGISTERED — SOFTWARE SIMULATION",
    honest_statement: HONEST_STATEMENT_AR4,
    hardware_correspondence: "V1.5 Hardware correspondence stays PROPOSED and is a separate track; no hardware is part of AR-4",
    hierarchy: "the existing Level 0 cells, Level 1 four-cell clusters, Level 2 sixteen-cell supercluster and the AR-1/AR-2 Workspace A; no new level, no new geometry, no private child-state reads",
    agents: AGENTS_AR2,
    runtime: {
      base: "the AR-3a multi-agent runtime (runtime-ar3a.ts, unchanged) copied into runtime-ar4.ts with the declared AR-4 changes",
      retired: RETIRED_RULE_AR4,
      cold_plan: { description: POLICY_RULE_AR2, constants: POLICY_CONSTANTS_AR2, scales: SCALES_AR2 },
      warm_bound_from_ar3a: { K: WARM_WINDOW_K_AR3A, D: WARM_DRIFT_D_AR3A },
      namespace_rules: NAMESPACE_RULES_AR4,
      workspace_private_namespace: WORKSPACE_PRIVATE_NAMESPACE,
      name_blind: "Workspace A's decisions receive the slot position and, for planned slots, the descriptor {plan keys, shape, profile}; for streamed slots only the header {shape, profile}; never a slot name, a seed, or a seed policy",
      code_sha256: sealedFileHashesAR4(root),
    },
    learning_rule: {
      description: LEARNING_RULE_AR4,
      prior: { templates: TEMPLATES_AR4, derivation: "the distinct `positions` of the sealed AR-3 and AR-3a sequence slots, in order of first appearance; re-derived from the committed preregistrations before every run and required to equal the declared list", sources: [...PRIOR_TEMPLATE_SOURCES_AR4], weights: "equal (1/5 each)", decision: "argmin over the whole-repeat scales L0, L1, L2 of the mean template price (prices: the sealed AR-2 planAR2 on each template instantiated at the slot header, V1.4 prices, the AR-2 learned correction); strict less-than keeps L0 on ties", bound: "largest template price at the chosen scale + D" },
      update: "after a repeat of a streamed slot whose every block was bit-exact under the symmetric flat recompute, with receipts decoded with matching views and decoded spend equal to measured: reconstruct the observed plan from the verified task inputs (per position, child inputs numbered in first-seen order), write shared/observations/<k> (3 header words + 4 per task + 2 check words), set the belief to that plan",
      decision_with_belief: "read and check shared/observations/<k>; run the sealed AR-2 policy (planAR2) on the observed plan; the AR-3 decision-record reuse applies when the observed plan is unchanged",
      warm_pricing: "both arms: with no summary entry, the mean of the one-repeat window price over the belief's plan hypotheses (the visible or observed plan; or the five templates) x the two recurrence classes; bound = the largest + D; with an admitted summary entry, entry + D, bound entry + 2D",
      constants: { D: BOUND_D_AR4, observation_header_words: OBSERVATION_HEADER_WORDS, observation_check_words: OBSERVATION_CHECK_WORDS, checksum: "Fletcher-style, modulus 65521" },
      costs: { unit: "ops (software operations) and mem (of which memory operations); proxy numerator = ops + 2 * mem", reconstruct_per_task: { ops: 16, mem: 4 }, observation_write: "ops 2 x words, mem words", observation_read: "ops 2 x words + 2, mem words", admission_gate: { ops: 8, mem: 4 }, belief_update: { ops: 4, mem: 4 }, belief_take: { ops: 4, mem: 4 }, presence_check: { ops: 1, mem: 1 }, prior_record: "words = 4 header + 1 per scale + 2", prior_record_read_compare: { ops: 12, mem: 8 } },
    },
    bounds: BOUNDS_RULE_AR4,
    supervision: SUPERVISION_RULE_AR4,
    control: CONTROL_RULE_AR4,
    baseline: BASELINE_RULE_AR4,
    learning_change: LEARNING_CHANGE_RULE_AR4,
    dependencies: { ar2, ar3, ar3a, templates: { ok: templates.ok, sources: templates.sources }, ar1_runtime_sha256: fileHash(root, "src/lib/capability/engine/agent-runtime/runtime-ar1.ts") },
    evidence: { v14: { path: V14_EVIDENCE_PATH, fixture_sha256: V14_EVIDENCE_SHA256 }, ar1: { path: AR1_EVIDENCE_PATH, fixture_sha256: AR1_EVIDENCE_SHA256 } },
    sequence: {
      repeats: REPEATS_AR4,
      repeats_rule: REPEATS_RULE_AR4,
      order: "within every repeat the slots run in this order; repeats run back to back",
      slots: SLOTS_AR4.map((spec, position) => ({ position, id: spec.id, kind: spec.kind, streamed: spec.streamed, profile: spec.profile, shape: spec.shape, tasks_per_repeat: TASKS_AR4(spec), positions: spec.positions, regime: spec.regime, seed_policy: spec.seedPolicy,
        seed_set_per_repeat: Array.from({ length: REPEATS_AR4 }, (_, r) => seedSetOf(spec, r + 1)), plan_sha256_per_repeat: Array.from({ length: REPEATS_AR4 }, (_, r) => sha256Text(stableJson(symbolicPlanAR4(spec.id, r + 1)))),
        positions_per_repeat: Array.from({ length: REPEATS_AR4 }, (_, r) => (positionsAt(spec, r + 1) === spec.positions ? "initial" : "regime")),
        structural_reason: spec.structuralReason, analytic_prediction: spec.analyticPrediction,
        seeds: Array.from({ length: seedSetOf(spec, REPEATS_AR4) + 1 }, (_, set) => seedsForAR4(spec.id, set)) })),
      why: "Three streamed slots share one header so no plan-blind rule can tell them apart: one with heavy hidden within-repeat reuse (learning should switch toward reuse), one with none (the prior should already be right; learning should not switch), and one whose structure changes at repeat 4 (learning can be misled). Three planned AR-3a structures on fresh seeds keep the inherited AR-3a behaviour in the run (and carry F1). Every input rule is an AR-2 rule and every task the V1.0 16-cell task. Shapes and pools differ from every smoke shape. Written from structural reasons only; not run, simulated, or priced before the seal.",
    },
    fresh_seeds: [...FRESH_SEEDS_AR4],
    seed_rule: `${SEED_COUNT_AR4} seeds, ${SEED_BASE_AR4} + ${SEED_STEP_AR4}k for k = 0..${SEED_COUNT_AR4 - 1}. No whole number with the prefix 2419 appears anywhere in the repository or its git history before AR-4 (checked: working tree and every commit's diff); disjoint from 9, 13, the 1406, 1506, 1853, 2207 and 2311 prefixes, and every V0-V1.4 and AR-1 to AR-3a seed; the check asserts it.`,
    ledger: { components: [...LEDGER_COMPONENTS_AR4], overhead_components: [...OVERHEAD_COMPONENTS_AR4], rule: COST_RULE_AR4 },
    verification: VERIFICATION_RULE_AR3,
    verification_symmetry: VERIFICATION_SYMMETRY_AR3,
    faults: { rule: FAULT_RULE_AR4, f1: FAULT_F1_AR4, f2: { id: "F2", target: "first read of a shared/observations record (learning arm)", alteration: `word ${OBSERVATION_HEADER_WORDS + 1} of the transit copy, +1` }, f3: { id: "F3", target: "first read of a shared/warm-summary record (both arms)", alteration: "data word 3 of the transit copy, +1 mod 65536" } },
    probes: PROBE_RULE_AR4,
    success: SUCCESS_RULE_AR4,
    verdict: VERDICT_RULE_AR4,
    runs: "the full experiment (learning arm, control, B1, B2, and the fixed arms) is run twice from scratch; the two results must be identical",
    analytic_prediction: ANALYTIC_PREDICTION_AR4,
    pre_seal_smoke_tests: SMOKE_DISCLOSURE_AR4,
    caveat: CAVEAT_AR4,
    boundaries: BOUNDARY_AR4,
    strategic_constraints: STRATEGIC_AR4,
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    results_of_this_milestone_forbidden_in_this_file: true,
    replay: { command: AR4_RUN_COMMAND, check: AR4_CHECK_COMMAND },
  };
}

export function sealAR4(root = repoRoot()): { readonly text: string; readonly hash: string; readonly fileSha256: string } {
  const prereg = seal(preregistrationBodyAR4(root), "preregistrationHash");
  if (/"(totalOps|numerator|verifiedOutcomes)"/.test(prereg.text)) throw new Error("AR-4 preregistration contains a measured result field");
  unlockDriver(prereg.hash);
  return { text: prereg.text, hash: prereg.hash, fileSha256: sha256Text(prereg.text) };
}

// ---------------------------------------------------------------------------
// Run and evaluation

export function runPlanAR4(root: string, slots: readonly SlotWorkloadAR4[], repeats: number, fault: FaultAR3) {
  const learning = runMultiAgentAR4(root, slots, repeats, fault, { learning: true, tamperFirstObservation: true, tamperFirstSummary: true, templates: TEMPLATES_AR4 });
  const control = runMultiAgentAR4(root, slots, repeats, fault, { learning: false, tamperFirstObservation: false, tamperFirstSummary: true, templates: TEMPLATES_AR4 });
  const single = AGENTS_AR2.map((agent) => runSingleAgentAR4(root, slots, repeats, fault, agent));
  const fixed = runFixedOnSequenceAR4(slots, repeats, fault);
  return { learning, control, single, fixed };
}

export type PlanAR4 = ReturnType<typeof runPlanAR4>;
type MultiAR4 = PlanAR4["learning"];

const same = (a: Sum, b: Sum) => a.totalOps === b.totalOps && a.memoryOps === b.memoryOps && a.numerator === b.numerator;
const sumOf = (items: readonly Sum[]) => items.reduce((sum, item) => ({ totalOps: sum.totalOps + item.totalOps, memoryOps: sum.memoryOps + item.memoryOps, numerator: sum.numerator + item.numerator }), { totalOps: 0, memoryOps: 0, numerator: 0 });
function reconciles(ledger: { byComponent: Sum[]; byActor: Sum[]; byTag: Sum[]; total: Sum; tally: Sum; byRepeat?: Sum[]; unscoped?: Sum }): boolean {
  const base = same(ledger.total, ledger.tally) && same(sumOf(ledger.byComponent), ledger.total) && same(sumOf(ledger.byActor), ledger.total) && same(sumOf(ledger.byTag), ledger.total);
  return ledger.byRepeat && ledger.unscoped ? base && same(sumOf([...ledger.byRepeat, ledger.unscoped]), ledger.total) : base;
}

/** Observation-production charges (made at the end of a repeat for the next one). */
export const isObservationProduction = (label: string) => /^(admission gate for shared\/observations|reconstruct the observed plan|write shared\/observations|update the belief of slot|namespace gate: Workspace A writes shared\/observations|shared\/observations\/\d+: admission refused)/.test(label);

function blockCost(multi: MultiAR4, repeat: number, slot: string, observedAt: number | null) {
  const tag = `q${repeat}/${slot}`;
  const own = multi.ledgerEntries.filter((e) => e.tag === tag && !isObservationProduction(e.label)).reduce((sum, e) => sum + e.numerator, 0);
  const share = observedAt === null ? 0 : multi.ledgerEntries.filter((e) => e.tag === `q${observedAt}/${slot}` && isObservationProduction(e.label)).reduce((sum, e) => sum + e.numerator, 0);
  return { own, learningShare: share, total: own + share };
}

export function evaluateAR4(plan: PlanAR4, slots: readonly SlotWorkloadAR4[], repeats: number, repeatIdentical: boolean, dependenciesOk: boolean) {
  const { learning, control, single, fixed } = plan;
  const learningTotal = learning.ledger.total.numerator;
  const baselines = [
    { id: "control", label: "learning disabled (same runtime)", total: control.ledger.total.numerator },
    ...single.map((run) => ({ id: run.agent === "agent-1" ? "B1" : "B2", label: `${run.agent} alone (sealed AR-2 policy)`, total: run.ledger.total.numerator })),
    ...fixed.map((arm) => ({ id: `fixed-${arm.action}`, label: `fixed ${arm.label}`, total: arm.ledger.total.numerator })),
  ];
  const best = baselines.reduce((a, b) => (b.total < a.total ? b : a));
  const cells = slots.flatMap((slot) => Array.from({ length: repeats }, (_, r) => ({ slot, repeat: r + 1, tasks: slot.repeats[r]!.length })));
  const covers = (blocks: readonly { repeat: number; position: number; tasks: number }[], cell: { slot: SlotWorkloadAR4; repeat: number; tasks: number }) => blocks.filter((b) => b.repeat === cell.repeat && b.position === cell.slot.position).reduce((sum, b) => sum + b.tasks, 0) === cell.tasks;
  const complete = cells.every((cell) => covers(learning.blocks, cell) && covers(control.blocks, cell) && single.every((run) => covers(run.blocks, cell)) && fixed.every((arm) => arm.families.some((item) => item.workload === `q${cell.repeat}/${cell.slot.id}` && item.tasks === cell.tasks)));
  const multiExact = (multi: MultiAR4) => multi.blocks.every((b) => b.bitExact && b.verifiedOutcomes === b.tasks && b.bitExactMatches === b.cells);
  const c2 = multiExact(learning) && multiExact(control) && single.every((run) => run.blocks.every((b) => b.bitExact)) && fixed.every((arm) => arm.bitExact);
  const c3 = [learning, control].every((multi) => Object.values(multi.probes).every((probe) => probe.refused) && "P9" in multi.probes);
  const c4 = reconciles(learning.ledger) && reconciles(control.ledger) && single.every((run) => reconciles(run.ledger)) && fixed.every((arm) => reconciles(arm.ledger));
  const f1Ok = (multi: MultiAR4) => { const hit = multi.blocks.filter((b) => b.fault !== null); return hit.length === 1 && hit.every((b) => b.fault!.redoIdentical && b.fault!.lostTasks > 0); };
  const f2Ok = learning.f2.injected && learning.f2.rejected && !control.f2.injected;
  const f3Ok = [learning, control].every((multi) => !multi.f3.injected || multi.f3.rejected);
  const c5 = f1Ok(learning) && f1Ok(control)
    && single.every((run) => run.blocks.filter((b) => b.fault !== null).length === 1 && run.blocks.every((b) => b.fault === null || (b.fault.redoIdentical && b.fault.lostTasks > 0)))
    && fixed.every((arm) => arm.families.filter((item) => item.lostTasks > 0).length === 1) && f2Ok && f3Ok;
  // Learning-changed decisions.
  const changes = learning.decisions.flatMap((d) => {
    const c = control.decisions.find((item) => item.repeat === d.repeat && item.position === d.position)!;
    if (c.choice === d.choice) return [];
    const observedAt = d.belief?.source === "observed" ? d.belief.observedAt : null;
    const lCost = blockCost(learning, d.repeat, d.slot, observedAt);
    const cCost = blockCost(control, d.repeat, d.slot, null);
    const observation = observedAt === null ? null : learning.observationEvents.find((o) => o.repeat === observedAt && o.position === d.position) ?? null;
    const lBlocks = learning.blocks.filter((b) => b.repeat === d.repeat && b.position === d.position);
    const cBlocks = control.blocks.filter((b) => b.repeat === d.repeat && b.position === d.position);
    return [{
      repeat: d.repeat, position: d.position, slot: d.slot, causedByBeliefUpdate: observedAt !== null,
      observation: observation ? { repeat: observation.repeat, distinct: observation.distinct, planSha256: observation.planSha256, words: observation.words } : null,
      beliefBefore: beliefText(c.belief), beliefAfter: beliefText(d.belief),
      learningChoice: d.choice, controlChoice: c.choice,
      learningComputation: { planSource: d.planSource, cold: d.cold, warm: d.warm },
      controlComputation: { planSource: c.planSource, cold: c.cold, prior: c.prior, warm: c.warm },
      executed: { learning: lBlocks.map((b) => ({ action: b.action, warm: b.warm, execution: b.execution, bound: b.bound, cut: b.cut })), control: cBlocks.map((b) => ({ action: b.action, warm: b.warm, execution: b.execution, bound: b.bound, cut: b.cut })) },
      learningBlockCost: lCost, controlBlockCost: cCost.own, difference: cCost.own - lCost.total,
      qualifies: observedAt !== null && lCost.total < cCost.own,
    }];
  });
  const learningChanges = changes.filter((item) => item.causedByBeliefUpdate);
  const nonLearningDifferences = changes.filter((item) => !item.causedByBeliefUpdate);
  const qualifying = learningChanges.filter((item) => item.qualifies);
  const c1 = learningTotal < best.total;
  const c6 = qualifying.length >= 1;
  const criteria = { C1: c1, C2: c2, C3: c3, C4: c4, C5: c5, C6: c6 };
  const evidenceOk = learning.evidence.ok && control.evidence.ok && dependenciesOk;
  const verdict: VerdictAR4 = !evidenceOk || !complete || !repeatIdentical ? "INSUFFICIENT_EVIDENCE" : Object.values(criteria).every(Boolean) ? "MET" : "NOT MET";
  // Per repeat, every system.
  const fixedRepeat = (arm: (typeof fixed)[number], r: number) => slots.reduce((sum, slot) => sum + arm.families.find((item) => item.workload === `q${r}/${slot.id}`)!.total, 0);
  const perRepeat = Array.from({ length: repeats }, (_, k) => ({
    repeat: k + 1,
    learning: learning.ledger.byRepeat[k]!.numerator,
    control: control.ledger.byRepeat[k]!.numerator,
    B1: single.find((run) => run.agent === "agent-1")!.ledger.byRepeat[k]!.numerator,
    B2: single.find((run) => run.agent === "agent-2")!.ledger.byRepeat[k]!.numerator,
    ...Object.fromEntries(fixed.map((arm) => [`fixed-${arm.action}`, fixedRepeat(arm, k + 1)])),
  }));
  const unscoped = { learning: learning.ledger.unscoped.numerator, control: control.ledger.unscoped.numerator, B1: single.find((run) => run.agent === "agent-1")!.ledger.unscoped.numerator, B2: single.find((run) => run.agent === "agent-2")!.ledger.unscoped.numerator };
  const comp = (ledger: { byComponent: { component: string; numerator: number }[] }, name: string) => ledger.byComponent.find((item) => item.component === name)?.numerator ?? 0;
  const bestSingle = single.find((run) => (run.agent === "agent-1" ? "B1" : "B2") === best.id) ?? null;
  const breakdown = LEDGER_COMPONENTS_AR4.map((component) => ({ component, overhead: (OVERHEAD_COMPONENTS_AR4 as readonly string[]).includes(component), learning: comp(learning.ledger, component), control: comp(control.ledger, component), B1: comp(single.find((run) => run.agent === "agent-1")!.ledger, component), B2: comp(single.find((run) => run.agent === "agent-2")!.ledger, component) }));
  const perSlot = slots.map((slot) => ({ slot: slot.id, streamed: slot.streamed, perRepeat: Array.from({ length: repeats }, (_, k) => {
    const l = learning.decisions.find((d) => d.repeat === k + 1 && d.position === slot.position)!;
    const c = control.decisions.find((d) => d.repeat === k + 1 && d.position === slot.position)!;
    return { repeat: k + 1, learningChoice: l.choice, controlChoice: c.choice, learningBelief: l.belief?.source ?? "visible", learningCost: blockCost(learning, k + 1, slot.id, l.belief?.source === "observed" ? l.belief.observedAt : null).total, controlCost: blockCost(control, k + 1, slot.id, null).own,
      B1: single.find((run) => run.agent === "agent-1")!.ledger.byTag.find((t) => t.tag === `q${k + 1}/${slot.id}`)?.numerator ?? 0, B2: single.find((run) => run.agent === "agent-2")!.ledger.byTag.find((t) => t.tag === `q${k + 1}/${slot.id}`)?.numerator ?? 0 };
  }) }));
  const learningCost = learning.ledgerEntries.filter((e) => (e.component as string) === "learning" || e.label.includes("shared/observations/")).reduce((sum, e) => sum + e.numerator, 0);
  return {
    verdict, criteria, complete, evidenceOk, repeatIdentical,
    primary: { learningTotal, baselines, best, margin: best.total - learningTotal, test: `${learningTotal} < ${best.total} (${best.id})` },
    perRepeat, unscoped, perSlot, breakdown, bestSingleAgent: bestSingle?.agent ?? null,
    learningChanges, nonLearningDifferences, qualifying: qualifying.length, learningCost,
    supervision: { learning: learning.supervision, control: control.supervision, boundRefusals: { learning: learning.blocks.filter((b) => b.cut !== null).length, control: control.blocks.filter((b) => b.cut !== null).length } },
    faults: { f1: { learning: f1Ok(learning), control: f1Ok(control) }, f2: learning.f2, f3: { learning: learning.f3, control: control.f3 }, f2Ok, f3Ok },
  };
}

export function buildAR4Fixture(root = repoRoot()) {
  const prereg = sealAR4(root);
  const ar2 = ar2DependencyCheck(root);
  const ar3 = ar3DependencyCheck(root);
  const ar3a = ar3aDependencyCheck(root);
  const templates = templateCheckAR4(root);
  const slots = slotsAR4();
  const first = runPlanAR4(root, slots, REPEATS_AR4, FAULT_F1_AR4);
  const second = runPlanAR4(root, slots, REPEATS_AR4, FAULT_F1_AR4);
  const repeatHash = sha256Text(stableJson(first));
  const repeatIdentical = repeatHash === sha256Text(stableJson(second));
  const evaluation = evaluateAR4(first, slots, REPEATS_AR4, repeatIdentical, ar2.ok && ar3.ok && ar3a.ok && templates.ok);
  const multiOut = (multi: MultiAR4) => ({ learning: multi.learning, decisions: multi.decisions, blocks: multi.blocks, observationEvents: multi.observationEvents, beliefs: multi.beliefs, supervision: multi.supervision, allocations: multi.allocations, loads: multi.loads, summaryWrites: multi.summaryWrites, namespaces: multi.namespaces, probes: multi.probes, f2: multi.f2, f3: multi.f3, ledger: multi.ledger });
  const body = {
    format: "ar-4",
    milestone: "AR-4",
    builds_on: "AR-3a (MET)",
    name: AR4_NAME,
    question: AR4_QUESTION,
    status: "CURRENT — SOFTWARE SIMULATION",
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: prereg.fileSha256,
    preregistration_path: AR4_PREREG_PATH,
    policy_code_sha256: sealedFileHashesAR4(root),
    dependencies: { ar2, ar3, ar3a, templates },
    fresh_seeds: [...FRESH_SEEDS_AR4],
    repeats: REPEATS_AR4,
    slots: SLOTS_AR4.map((spec, position) => ({ position, id: spec.id, kind: spec.kind, streamed: spec.streamed, profile: spec.profile, shape: spec.shape, tasks_per_repeat: TASKS_AR4(spec), seed_policy: spec.seedPolicy, regime: spec.regime, structural_reason: spec.structuralReason, analytic_prediction: spec.analyticPrediction })),
    bound: { D: BOUND_D_AR4 },
    honest_statement: HONEST_STATEMENT_AR4,
    evidence: first.learning.evidence,
    multi: multiOut(first.learning),
    control: multiOut(first.control),
    single: first.single.map((run) => ({ agent: run.agent, allowedActions: run.allowedActions, decisions: run.decisions, blocks: run.blocks, ledger: run.ledger })),
    fixed: first.fixed.map((arm) => ({ action: arm.action, arm: arm.arm, label: arm.label, ledger: arm.ledger, families: arm.families, bitExact: arm.bitExact })),
    ledgerEntries: first.learning.ledgerEntries,
    controlLedgerEntries: first.control.ledgerEntries,
    evaluation,
    verdict: evaluation.verdict,
    repeatability: { identical: repeatIdentical, sha256: repeatHash, note: "the full experiment (learning arm, control, both single-agent baselines, the fixed arms) is run twice from scratch" },
    namespace_rules: NAMESPACE_RULES_AR4,
    caveat: CAVEAT_AR4,
    strategic_constraints: STRATEGIC_AR4,
    hardware_correspondence: "V1.5 Hardware correspondence stays PROPOSED and is a separate track; no hardware is part of AR-4",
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
    replay: { command: AR4_RUN_COMMAND, check: AR4_CHECK_COMMAND },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed and committed before any run on the AR-4 sequence.",
  };
  const fixture = seal(body, "fixture_sha256");
  return { text: fixture.text, hash: fixture.hash, preregText: prereg.text, preregHash: prereg.hash };
}

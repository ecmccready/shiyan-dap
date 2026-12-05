/**
 * Virtual Silicon V1.1. Autonomous multiscale strategy selection with a closed experience loop.
 * On each pre-declared workload the policy consults verified experience, otherwise calibrates three candidate
 * strategies on a separate calibration instance (different fresh seeds, same family), freezes the cheapest
 * bit-exact one by proxy cost, executes it on the held-out instance, measures it, and writes the result back.
 * The preregistration hash is sealed before any arm runs. Software operation counts only.
 * No new architectural level, no physical board, no plant writes, no production RTL.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seal, sha256Text, stableJson } from "../hash";
import { round12, type Verdict } from "./benchmark-v02";
import { MEMORY_OP_UNIT_COST, PROXY_PRICE_LABEL, SOFTWARE_OP_UNIT_COST } from "./benchmark-v03";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "./skip-recovery";
import { FROZEN_FILE_LIST as V10_FROZEN_FILE_LIST, V10_FIXTURE_PATH } from "./benchmark-v10";
import { buildVirtualSiliconV10Tasks } from "./suite-v10";
import { CLOSED_FORM_RULE } from "./closed-form-v10";
import {
  CANDIDATE_ARMS,
  atMost,
  measureTasks,
  replayV10Schedule,
  unlockDriver,
  type ArmId,
  type ArmRecord,
  type CandidateArm,
} from "./driver-v11";
import {
  CONDITION_WIDTH,
  CONSULT_DECISION_OPS,
  CONSULT_GATE_OPS,
  CONSULT_LOOKUP_OPS,
  CONSULT_VERIFY_OPS,
  DECISION_OPS,
  DISPATCH_OPS_PER_RUN,
  EXPERIENCE_CAPACITY,
  EXPERIENCE_CONDITION,
  EXPERIENCE_GENERATION,
  EXPERIENCE_RULE,
  ExperienceStore,
  RECORD_WORDS,
  SELF_CERTIFY_RULE,
  SIGNATURE_WIDTH,
  WRITE_BACK_OPS,
  tieBreakMinimum,
  type ExperienceRecord,
} from "./experience-v11";
import {
  EPOCHS_PER_RUN,
  FRESH_SEEDS,
  HELD_OUT_ORDER,
  RUNS,
  SEED_BASE,
  SEED_STEP,
  TASKS_PER_EPOCH,
  buildVirtualSiliconV11Tasks,
  seedsFor,
  workloadSignature,
  type V11Schedule,
  type V11Task,
} from "./suite-v11";

export const V11_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v1.1.json";
export const V11_PREREG_PATH = "fixtures/capability/virtual-silicon-v1.1-prereg.json";
export const V11_REPLAY_COMMAND = "npm run virtual-silicon:v1.1-benchmark";
export const V11_CHECK_COMMAND = "npm run check:virtual-silicon-v1.1";
export const V11_STATUS = "RECORDED — SOFTWARE AUTONOMOUS STRATEGY SELECTION TEST";

export const ARM_LABELS: Readonly<Record<ArmId | "autonomous", string>> = {
  flat: "Flat 16-cell reference (context only, not a candidate)",
  "flat-closed-form": "(a) Flat + V1.0 closed-form formulas",
  "hierarchical-v1.0": "(b) Hierarchical V1.0 with persistent memory",
  "hierarchical-no-memory": "(c) Hierarchical without memory",
  "cheap-verify-only": "V1.0 ablation",
  "persistence-only": "V1.0 ablation",
  "no-recursion": "V1.0 ablation",
  autonomous: "Autonomous policy",
};

export const POLICY_RULE =
  `Policy, per workload, in the pre-declared order: (1) consult the experience store with the workload signature. (2) If no record passes the gates, run all three candidate strategies on the workload's calibration instance (same family, different fresh seeds, the same ${RUNS} runs x ${EPOCHS_PER_RUN} epochs x ${TASKS_PER_EPOCH} tasks): (a) flat with V1.0's exact closed-form vertex and face formulas, (b) hierarchical V1.0 with persistent memory and its gates unchanged, (c) hierarchical without memory (the V1.0 units on the existing Level 2 interface, COMPUTE_ONLY on every task). (3) A candidate is eligible only if it is bit-exact on calibration: every outcome verified, every cell, Level 1 view, and Level 2 view matching the reference, every V0 probe rejected, and every memory probe rejected with every control accepted. (4) Freeze the eligible candidate with the lowest proxy cost per verified outcome, compared by integer cross-multiplication, with the tie-break below. (5) Execute only the frozen strategy on the held-out instance, measure it, and audit it. (6) Write the measured result back as one experience record.`;
export const TIE_BREAK_RULE =
  "Tie-break, pre-declared: equal proxy cost per verified outcome is broken by lower total operations per verified outcome, then by the fixed order flat-closed-form, hierarchical-no-memory, hierarchical-v1.0 (simplest first).";
export const BOOKING_RULE =
  `Cost booking, pre-declared. View A (held-out) books, for the autonomous arm: the frozen strategy's full held-out run (identical ledger to that fixed arm), plus EVERY policy operation for that workload: the consult (${CONSULT_LOOKUP_OPS} lookup, plus ${CONSULT_GATE_OPS} gate and ${CONSULT_VERIFY_OPS} verification on a candidate record; memory operations), the decision (${DECISION_OPS} after calibration, ${CONSULT_DECISION_OPS} after a passing consult; software operations), the dispatch read of the frozen choice at the start of each held-out run (${DISPATCH_OPS_PER_RUN} x ${RUNS}; software), and the write-back (${WRITE_BACK_OPS}; memory). Nothing the policy does is booked to calibration. View B (total) adds the calibration runs of all three candidates (their full measured ledgers) and the experience-probe harness. Fixed arms have no policy and no calibration: their View A and View B are their held-out run. The reference computation used to audit every arm is the shared harness, as in V1.0, and is charged to no arm.`;
export const PRIMARY_RULE =
  "PRIMARY (View A), per held-out workload: the autonomous arm's held-out proxy numerator, with every policy operation of that workload included, is at most the best fixed arm's held-out proxy numerator among the three candidates, tested as auto_numerator * best_verified <= best_numerator * auto_verified (integer cross-multiplication). Each workload also requires: every arm bit-exact on held-out and the autonomous run audited bit-exact, every V0 probe and memory probe rejected and every control accepted, every experience probe rejected and the experience control accepted, and every cost counted (channels sum to the total on every level). A workload is MET if all hold, NOT MET if a finite test fails, INSUFFICIENT_EVIDENCE if a test is not finite. The overall verdict is MET only if every held-out workload is MET and the driver reproduces the recorded V1.0 fixture on the V1.0 schedule.";
export const VIEW_B_RULE =
  "View B (total, reported, not the verdict): the autonomous arm's calibration runs, experience-probe harness, and View A cost, against each fixed arm's held-out cost. Amortization, pre-declared: each workload's calibration is charged in full to that workload's single held-out instance (H = 1). The report also derives, per workload and fixed arm, the smallest H at which calibration would be repaid if the same held-out cost repeated H times, or states that it is never repaid.";
export const CONSEQUENCE_NOTE =
  "Stated before the run: because every policy operation is booked on held-out and the autonomous arm executes exactly one candidate's ledger, its View A cost is that candidate's held-out cost plus the policy overhead. It can be at most the best fixed arm's cost only if the policy overhead is zero. This design has a nonzero overhead on every workload, so View A is expected to be NOT MET on every workload even when the policy picks the best arm. The selection is reported separately: whether the frozen choice equals the best fixed arm on held-out, and by how many operations the overhead exceeds it.";
export const PROXY_RULE =
  "Economic proxy: the frozen V0.3 weights, 1 per software operation and 2 per memory operation, labeled proxy, not market price. proxyNumerator = totalOps * 1 + memoryOps * 2, the same formula as V0.9 and V1.0. Consult, write-back, and experience-probe operations are memory operations. Decision and dispatch operations are software operations.";
export const ORDER_RULE =
  `Pre-declared held-out order: ${HELD_OUT_ORDER.map((item) => item.id).join(", ")}. repeat-cycle-b and no-repeat-b are second instances of earlier families on new seeds, so the closed loop can be observed. The policy for workload i may consult only records written by workloads before i. When a consult passes, the calibration that would have run is still measured as a labeled counterfactual: it is not booked to any arm. It is reported only to show the calibration cost the consult avoided and whether calibration would have chosen the same arm.`;

export const DECISIONS = [
  "V1.1 adds no architectural level. The candidates use the V0.7 cell, the V0.8 Level 1 and Level 2 shape, the V0.9 commit-in-place ledger, and the V1.0 persistent memory with its gates unchanged. V0 through V1.0 files are imported and never edited.",
  "The V1.1 driver is a copy of the V1.0 measurement protocol with one added arm, hierarchical without memory. The check script replays the V1.0 schedule through it and requires every recorded V1.0 arm record exactly.",
  "Hierarchical without memory differs from the V0.9 reduction-only ablation by the V1.0 parent's control words (2 per child per task), which the existing interface charges.",
  "Experience records are keyed by the workload family's shape (8 words), never by seeds, so a later instance of a family can consult an earlier one.",
  "Experience probes run once, after the first workload's write-back, on planted copies of the first record in separate probe stores: wrong signature, wrong condition, stale generation, wrong generation, untagged, unverified, not bit-exact, probes not rejected, inconsistent proxy, self-certified choice, and an in-place write to an admitted record. A valid control must be accepted. Their operations are booked to View B of the first workload.",
  "V1.0 memory probes run inside every hierarchical V1.0 run, calibration and held-out, exactly as in V1.0, and are part of that arm's ledger.",
  `Fresh seeds: ${FRESH_SEEDS.length} seeds, ${SEED_BASE} + ${SEED_STEP}k for k = 0..${FRESH_SEEDS.length - 1}. The first half calibrates and the second half is held out, in held-out order. None is 9 or 13 or appears in any earlier capability fixture, including V1.0. The check script asserts disjointness.`,
  "BarrierNode, skip-and-recovery, and edge nodes are off. The 4D-SCP STUB keeps its label and is not called.",
  "Roadmap: V1.0 RECORDED, V1.1 Autonomous strategy selection CURRENT. Hardware correspondence, previously listed as V1.1, moves to V1.2 and stays PROPOSED.",
] as const;

const FROZEN_FILES = [
  ...V10_FROZEN_FILE_LIST,
  "fixtures/capability/virtual-silicon-v1.0.json",
  "fixtures/capability/virtual-silicon-v1.0-prereg.json",
  "src/lib/capability/engine/virtual-silicon/benchmark-v10.ts",
  "src/lib/capability/engine/virtual-silicon/closed-form-v10.ts",
  "src/lib/capability/engine/virtual-silicon/hierarchy-v10.ts",
  "src/lib/capability/engine/virtual-silicon/persistent-memory-v10.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v10.ts",
] as const;

export const FROZEN_FILE_LIST: readonly string[] = FROZEN_FILES;

function repoRoot(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  return join(here, "..", "..", "..", "..", "..");
}

function frozenHashes(): { readonly path: string; readonly sha256: string }[] {
  const root = repoRoot();
  if (!readFileSync(join(root, "package.json"), "utf8").includes("check:virtual-silicon-v1.0")) throw new Error("repo root resolution drifted");
  return FROZEN_FILES.map((path) => ({ path, sha256: sha256Text(readFileSync(join(root, path), "utf8")) }));
}

// ---------------------------------------------------------------------------
// Preregistration

function allTasks(schedule: V11Schedule): V11Task[] {
  return HELD_OUT_ORDER.flatMap((item) => [...schedule[item.id].calibration, ...schedule[item.id]["held-out"]]);
}

export function preregistrationBody(schedule = buildVirtualSiliconV11Tasks()) {
  const tasks = allTasks(schedule);
  const full = tasks.map((task) => ({ taskId: task.taskId, cells: task.cells.map((cell) => ({ index: cell.index, features: [...cell.features], futureProbe: [...cell.futureProbe] })) }));
  return {
    format: "virtual-silicon-v1.1-preregistration",
    milestone: "V1.1",
    title: "Virtual Silicon V1.1 — Autonomous multiscale strategy selection",
    status: "PRE-REGISTERED BEFORE ANY ARM RAN",
    software_simulation_only: true,
    physical_asic: false,
    physical_fpga: false,
    rtl_generated: false,
    level4_writes: false,
    phi: false,
    clinical_claims: false,
    new_architectural_levels: 0,
    power: "needs real board",
    acquisition_gate: "LOCKED, 0 of 5",
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, called: false, wired_to_production: false },
    framing: "Software operation counts on a simulated supercluster. Not a device speedup, not a time measurement, not a market price.",
    candidates: CANDIDATE_ARMS.map((id) => ({ id, label: ARM_LABELS[id] })),
    context_arm: { id: "flat", label: ARM_LABELS.flat },
    closed_form_rule: CLOSED_FORM_RULE,
    policy_rule: POLICY_RULE,
    tie_break_rule: TIE_BREAK_RULE,
    booking_rule: BOOKING_RULE,
    primary_rule: PRIMARY_RULE,
    view_b_rule: VIEW_B_RULE,
    consequence_note: CONSEQUENCE_NOTE,
    proxy_rule: PROXY_RULE,
    order_rule: ORDER_RULE,
    experience_rule: EXPERIENCE_RULE,
    self_certify_rule: SELF_CERTIFY_RULE,
    experience: {
      generation: EXPERIENCE_GENERATION,
      condition: [...EXPERIENCE_CONDITION],
      capacity: EXPERIENCE_CAPACITY,
      signature_width: SIGNATURE_WIDTH,
      condition_width: CONDITION_WIDTH,
      record_words: RECORD_WORDS,
      ledger: {
        consult_lookup: CONSULT_LOOKUP_OPS,
        consult_gate: CONSULT_GATE_OPS,
        consult_verify: CONSULT_VERIFY_OPS,
        decision_after_calibration: DECISION_OPS,
        decision_after_consult: CONSULT_DECISION_OPS,
        dispatch_per_run: DISPATCH_OPS_PER_RUN,
        write_back: WRITE_BACK_OPS,
      },
    },
    held_out_order: HELD_OUT_ORDER.map((item) => ({ id: item.id, family: item.family, signature: [...workloadSignature(item.family)] })),
    runs: RUNS,
    epochs_per_run: EPOCHS_PER_RUN,
    tasks_per_epoch: TASKS_PER_EPOCH,
    seeds: HELD_OUT_ORDER.map((item) => ({ id: item.id, calibration: [...seedsFor(item.id, "calibration")], held_out: [...seedsFor(item.id, "held-out")] })),
    fresh_seeds: [...FRESH_SEEDS],
    reserved_seed_rule: "Seeds 9 and 13 and every seed recorded in any earlier capability fixture (V1.0's 11274101 to 11274509 included) are excluded. The check script reads every fixture and asserts disjointness.",
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    decisions: [...DECISIONS],
    results_forbidden_in_this_file: true,
    schedule: tasks.map((task) => ({ instance: task.instance, phase: task.phase, taskId: task.taskId, seed: task.seed, unique: task.unique, signature_sha256: sha256Text(task.signature) })),
    schedule_sha256: sha256Text(stableJson(full)),
    replay: { command: V11_REPLAY_COMMAND, check: V11_CHECK_COMMAND },
  };
}

export function sealVirtualSiliconV11Preregistration(): { readonly text: string; readonly hash: string; readonly fileSha256: string } {
  const source = preregistrationBody();
  const prereg = seal(source, "preregistrationHash");
  if (sha256Text(stableJson(source)) !== prereg.hash) throw new Error("preregistration hash drifted before the run");
  if (/"(totalOps|verdict|opsPerVerifiedOutcome|numerator)"/.test(prereg.text)) throw new Error("preregistration contains a measured result field");
  unlockDriver(prereg.hash);
  return { text: prereg.text, hash: prereg.hash, fileSha256: sha256Text(prereg.text) };
}

// ---------------------------------------------------------------------------
// Closed loop

type Cost = { readonly totalOps: number; readonly memoryOps: number; readonly numerator: number };

function cost(totalOps: number, memoryOps: number): Cost {
  return { totalOps, memoryOps, numerator: totalOps * SOFTWARE_OP_UNIT_COST + memoryOps * MEMORY_OP_UNIT_COST };
}

function addCost(...items: readonly Cost[]): Cost {
  return cost(items.reduce((sum, item) => sum + item.totalOps, 0), items.reduce((sum, item) => sum + item.memoryOps, 0));
}

function armCost(arm: ArmRecord): Cost {
  return cost(arm.totalOps, arm.proxy.memoryOps);
}

function bitExact(arm: ArmRecord): boolean {
  return arm.verifiedOutcomes === arm.tasks && arm.bitExactMatches === arm.cells && arm.faceMismatches === 0 && arm.v0ProbesRejected === arm.cells
    && arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.memoryProbeCases.every((item) => item.passed) && arm.channelsSumToTotal;
}

function summary(arm: ArmRecord) {
  return {
    id: arm.id,
    label: ARM_LABELS[arm.id as ArmId],
    totalOps: arm.totalOps,
    memoryOps: arm.proxy.memoryOps,
    numerator: arm.proxy.numerator,
    verifiedOutcomes: arm.verifiedOutcomes,
    tasks: arm.tasks,
    cells: arm.cells,
    bitExactMatches: arm.bitExactMatches,
    v0ProbesRejected: arm.v0ProbesRejected,
    memoryProbesRejected: arm.memoryProbesRejected,
    memoryProbesAdversarial: arm.memoryProbesAdversarial,
    memoryProbeCases: arm.memoryProbeCases.map((item) => ({ id: item.id, expect: item.expect, result: item.result, reasons: [...item.reasons] })),
    channelsSumToTotal: arm.channelsSumToTotal,
    bitExact: bitExact(arm),
    opsPerVerifiedOutcome: arm.opsPerVerifiedOutcome,
    proxyCostPerVerifiedOutcome: arm.proxy.estimatedCostPerVerifiedOutcome,
    levels: arm.levels.map((level) => ({ level: level.level, totalOps: level.totalOps, controlOps: level.controlOps ?? 0 })),
    runs: arm.runs.map((run) => ({ run: run.run, ops: run.ops, memoryOps: run.memoryOps, proxyCostPerVerifiedOutcome: run.proxyCostPerVerifiedOutcome, childHits: run.childHits, compositeHits: run.compositeHits })),
    memory: arm.memory,
  };
}

function choose(arms: readonly ArmRecord[]): { arm: CandidateArm; eligible: CandidateArm[]; numerators: number[]; totals: number[] } {
  const byId = (id: CandidateArm) => arms.find((arm) => arm.id === id)!;
  const eligible = CANDIDATE_ARMS.filter((id) => bitExact(byId(id)));
  if (eligible.length === 0) throw new Error("no candidate is bit-exact on calibration");
  const verified = byId(eligible[0]!).verifiedOutcomes;
  if (eligible.some((id) => byId(id).verifiedOutcomes !== verified)) throw new Error("eligible candidates differ in verified count");
  const numerators = CANDIDATE_ARMS.map((id) => (eligible.includes(id) ? byId(id).proxy.numerator : Number.MAX_SAFE_INTEGER));
  const totals = CANDIDATE_ARMS.map((id) => (eligible.includes(id) ? byId(id).totalOps : Number.MAX_SAFE_INTEGER));
  return { arm: CANDIDATE_ARMS[tieBreakMinimum(numerators, totals)]!, eligible, numerators, totals };
}

type ProbeCase = { readonly id: string; readonly expect: "rejected" | "accepted"; readonly result: "rejected" | "accepted"; readonly reasons: readonly string[]; readonly ops: number; readonly passed: boolean };

function runExperienceProbes(base: ExperienceRecord): { cases: ProbeCase[]; ops: number; rejected: number; adversarial: number } {
  const sig = base.signature;
  const otherArm = CANDIDATE_ARMS.find((id) => id !== base.arm)!;
  const variants: { id: string; record: ExperienceRecord; tagged: boolean; want: string }[] = [
    { id: "wrong-signature", record: { ...base, signature: [sig[0]! + 100, ...sig.slice(1)] }, tagged: true, want: "identity" },
    { id: "wrong-condition", record: { ...base, condition: [11, 3, 1, 3] }, tagged: true, want: "condition" },
    { id: "stale-generation", record: { ...base, generation: 0 }, tagged: true, want: "generation" },
    { id: "wrong-generation", record: { ...base, generation: 7 }, tagged: true, want: "generation" },
    { id: "untagged", record: base, tagged: false, want: "admission" },
    { id: "unverified", record: { ...base, verifiedOutcomes: base.tasks - 1 }, tagged: true, want: "verification:outcomes" },
    { id: "not-bit-exact", record: { ...base, bitExactCells: base.cells - 1 }, tagged: true, want: "verification:bit-exact" },
    { id: "probes-not-rejected", record: { ...base, probesRejected: base.probesAdversarial - 1 }, tagged: true, want: "verification:probes" },
    { id: "inconsistent-proxy", record: { ...base, heldOutNumerator: base.heldOutNumerator + 1 }, tagged: true, want: "verification:proxy" },
    { id: "self-certified-choice", record: { ...base, arm: otherArm }, tagged: true, want: "verification:choice" },
  ];
  const cases: ProbeCase[] = [];
  let ops = 0;
  for (const variant of variants) {
    const store = new ExperienceStore();
    store.plantForProbe(sig, variant.record, variant.tagged);
    ops += WRITE_BACK_OPS;
    const result = store.consult(sig);
    ops += result.ops;
    const rejected = result.record === null;
    cases.push({ id: variant.id, expect: "rejected", result: rejected ? "rejected" : "accepted", reasons: result.reasons, ops: WRITE_BACK_OPS + result.ops, passed: rejected && result.reasons.includes(variant.want) });
  }
  {
    const store = new ExperienceStore();
    const writeOps = store.writeBack(base);
    const refused = store.tryMutate(sig);
    const result = store.consult(sig);
    ops += writeOps + 1 + result.ops;
    const intact = result.record !== null && result.record.heldOutNumerator === base.heldOutNumerator;
    cases.push({ id: "mutate-admitted", expect: "rejected", result: refused ? "rejected" : "accepted", reasons: refused ? ["frozen"] : [], ops: writeOps + 1 + result.ops, passed: refused && intact });
  }
  {
    const store = new ExperienceStore();
    const writeOps = store.writeBack(base);
    const result = store.consult(sig);
    ops += writeOps + result.ops;
    cases.push({ id: "valid-control", expect: "accepted", result: result.record ? "accepted" : "rejected", reasons: result.reasons, ops: writeOps + result.ops, passed: result.record !== null });
  }
  const adversarial = cases.filter((item) => item.expect === "rejected");
  return { cases, ops, rejected: adversarial.filter((item) => item.passed).length, adversarial: adversarial.length };
}

function breakEven(calibration: number, autoA: number, fixed: number): number | null {
  if (fixed <= autoA) return null;
  return Math.max(1, Math.ceil(calibration / (fixed - autoA)));
}

function runLoop(schedule: V11Schedule) {
  const store = new ExperienceStore();
  let experienceProbes: ReturnType<typeof runExperienceProbes> | null = null;
  const workloads = HELD_OUT_ORDER.map((item, index) => {
    const signature = workloadSignature(item.family);
    const consult = store.consult(signature);
    const calibrationTasks = schedule[item.id].calibration;
    const heldTasks = schedule[item.id]["held-out"];
    const calibrationArms = measureTasks(calibrationTasks, CANDIDATE_ARMS, RUNS, EPOCHS_PER_RUN, TASKS_PER_EPOCH);
    const calibrated = choose(calibrationArms);
    const consulted = consult.record;
    const chosen: CandidateArm = consulted ? consulted.arm : calibrated.arm;
    const decisionOps = consulted ? CONSULT_DECISION_OPS : DECISION_OPS;
    // When a consult passes, the calibration above is a labeled counterfactual and is booked to no arm.
    const calibrationBooked = consulted ? cost(0, 0) : addCost(...calibrationArms.map(armCost));
    const counterfactualCalibration = consulted ? addCost(...calibrationArms.map(armCost)) : null;

    const heldArms = measureTasks(heldTasks, ["flat", ...CANDIDATE_ARMS], RUNS, EPOCHS_PER_RUN, TASKS_PER_EPOCH);
    const executed = measureTasks(heldTasks, [chosen], RUNS, EPOCHS_PER_RUN, TASKS_PER_EPOCH)[0]!;
    const fixedChosen = heldArms.find((arm) => arm.id === chosen)!;
    if (stableJson(executed) !== stableJson(fixedChosen)) throw new Error("the autonomous execution differs from the fixed arm's run of the same strategy");
    const executedExact = bitExact(executed);
    let invalidationOps = 0;
    if (!executedExact && consulted) invalidationOps = store.invalidate(signature);
    const record: ExperienceRecord = {
      signature: [...signature],
      condition: [...EXPERIENCE_CONDITION],
      generation: EXPERIENCE_GENERATION,
      arm: chosen,
      basis: consulted ? "consulted" : "calibrated",
      heldOutTotalOps: executed.totalOps,
      heldOutMemoryOps: executed.proxy.memoryOps,
      heldOutNumerator: executed.proxy.numerator,
      verifiedOutcomes: executed.verifiedOutcomes,
      tasks: executed.tasks,
      bitExactCells: executed.bitExactMatches,
      cells: executed.cells,
      probesRejected: executed.memoryProbesRejected,
      probesAdversarial: executed.memoryProbesAdversarial,
      calibrationNumerators: consulted ? [...consulted.calibrationNumerators] : calibrated.numerators,
      calibrationTotalOps: consulted ? [...consulted.calibrationTotalOps] : calibrated.totals,
    };
    const writeBackOps = executedExact ? store.writeBack(record) : 0;
    if (index === 0) experienceProbes = runExperienceProbes(record);
    const probeHarness = index === 0 && experienceProbes ? cost(experienceProbes.ops, experienceProbes.ops) : cost(0, 0);

    const policySoftware = decisionOps + DISPATCH_OPS_PER_RUN * RUNS;
    const policyMemory = consult.memoryOps + writeBackOps + invalidationOps;
    const policy = cost(policySoftware + policyMemory, policyMemory);
    const autoA = addCost(armCost(executed), policy);
    const candidates = CANDIDATE_ARMS.map((id) => heldArms.find((arm) => arm.id === id)!);
    const bestIndex = tieBreakMinimum(candidates.map((arm) => arm.proxy.numerator), candidates.map((arm) => arm.totalOps));
    const best = candidates[bestIndex]!;
    const viewA = atMost(autoA.numerator, executed.verifiedOutcomes, best.proxy.numerator, best.verifiedOutcomes);
    const autoB = addCost(calibrationBooked, probeHarness, autoA);
    const allExact = heldArms.every(bitExact) && executedExact && calibrationArms.every((arm) => arm.verifiedOutcomes === arm.tasks);
    const probesOk = heldArms.every((arm) => arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.v0ProbesRejected === arm.cells)
      && (experienceProbes !== null && experienceProbes.rejected === experienceProbes.adversarial && experienceProbes.cases.every((item) => item.passed));
    const counted = heldArms.every((arm) => arm.channelsSumToTotal) && calibrationArms.every((arm) => arm.channelsSumToTotal);
    const verdict: Verdict = !viewA.finite ? "INSUFFICIENT_EVIDENCE" : viewA.passed && allExact && probesOk && counted ? "MET" : "NOT MET";
    const per = (numerator: number, verified: number) => (verified > 0 ? round12(numerator / verified) : null);
    return {
      id: item.id,
      family: item.family,
      order: index,
      signature: [...signature],
      seeds: { calibration: [...seedsFor(item.id, "calibration")], held_out: [...seedsFor(item.id, "held-out")] },
      consult: {
        result: consulted ? "hit" : consult.reasons.join(","),
        ops: consult.ops,
        source: consulted ? HELD_OUT_ORDER.find((prior) => workloadSignature(prior.family).join(",") === signature.join(",") && prior.id !== item.id)?.id ?? null : null,
        changedDecision: consulted ? consulted.arm !== calibrated.arm : false,
        calibrationWouldHaveChosen: calibrated.arm,
        calibrationAvoided: counterfactualCalibration,
      },
      calibration: {
        booked: !consulted,
        arms: calibrationArms.map(summary),
        eligible: calibrated.eligible,
        cost: calibrationBooked,
        counterfactual: consulted !== null,
      },
      choice: { arm: chosen, basis: consulted ? "consulted" : "calibrated", decisionOps },
      heldOut: { arms: heldArms.map(summary), best: best.id, choiceIsBest: best.id === chosen },
      autonomous: {
        execution: summary(executed),
        policy: { consultOps: consult.ops, decisionOps, dispatchOps: DISPATCH_OPS_PER_RUN * RUNS, writeBackOps, invalidationOps, totalOps: policy.totalOps, memoryOps: policy.memoryOps, numerator: policy.numerator },
        viewA: { ...autoA, proxyCostPerVerifiedOutcome: per(autoA.numerator, executed.verifiedOutcomes) },
        viewB: { ...autoB, calibration: calibrationBooked, probeHarness, proxyCostPerVerifiedOutcome: per(autoB.numerator, executed.verifiedOutcomes) },
      },
      viewA: {
        test: viewA.test,
        passed: viewA.passed,
        bestFixed: best.id,
        bestNumerator: best.proxy.numerator,
        autonomousNumerator: autoA.numerator,
        excessNumerator: autoA.numerator - best.proxy.numerator,
        excessOps: autoA.totalOps - best.totalOps,
        perArm: candidates.map((arm) => ({ id: arm.id, numerator: arm.proxy.numerator, autonomousAtMost: atMost(autoA.numerator, executed.verifiedOutcomes, arm.proxy.numerator, arm.verifiedOutcomes) })),
      },
      viewB: {
        autonomousNumerator: autoB.numerator,
        perArm: candidates.map((arm) => ({
          id: arm.id,
          numerator: arm.proxy.numerator,
          autonomousAtMost: atMost(autoB.numerator, executed.verifiedOutcomes, arm.proxy.numerator, arm.verifiedOutcomes),
          breakEvenHeldOutInstances: breakEven(calibrationBooked.numerator + probeHarness.numerator, autoA.numerator, arm.proxy.numerator),
        })),
        paysForExploration: atMost(autoB.numerator, executed.verifiedOutcomes, best.proxy.numerator, best.verifiedOutcomes).passed,
      },
      gates: { allBitExact: allExact, probesRejected: probesOk, everyCostCounted: counted },
      verdict,
    };
  });
  return { workloads, experienceProbes: experienceProbes!, store: { ...store.counters, live: store.liveRecords() } };
}

export function v10ParityAgainstFixture(): { readonly matches: boolean; readonly detail: string } {
  const recorded = JSON.parse(readFileSync(join(repoRoot(), V10_FIXTURE_PATH), "utf8")) as { workloads: { id: string; arms: { id: string }[] }[] };
  const replay = replayV10Schedule(buildVirtualSiliconV10Tasks() as unknown as Readonly<Record<string, readonly V11Task[]>>);
  let compared = 0;
  const mismatched: string[] = [];
  for (const workload of replay) {
    const recordedWorkload = recorded.workloads.find((item) => item.id === workload.id)!;
    for (const arm of workload.arms) {
      compared += 1;
      const recordedArm = recordedWorkload.arms.find((item) => item.id === arm.id);
      if (!recordedArm || stableJson(arm) !== stableJson(recordedArm)) mismatched.push(`${workload.id}:${arm.id}`);
    }
  }
  return { matches: mismatched.length === 0 && compared === 24, detail: `${compared - mismatched.length} of ${compared} V1.0 arm records (4 workloads x flat, flat-closed-form, hierarchical-v1.0, and three ablations) reproduced exactly by the V1.1 driver on the V1.0 schedule.${mismatched.length ? ` Mismatched: ${mismatched.join(", ")}.` : ""}` };
}

export function buildVirtualSiliconV11Fixture(v10Parity: { readonly matches: boolean; readonly detail: string }) {
  const prereg = sealVirtualSiliconV11Preregistration();
  const schedule = buildVirtualSiliconV11Tasks();
  const first = runLoop(schedule);
  const second = runLoop(schedule);
  const repeatHash = sha256Text(stableJson(first));
  const repeatMatch = repeatHash === sha256Text(stableJson(second));
  const workloads = first.workloads;
  const finite = workloads.every((item) => item.verdict !== "INSUFFICIENT_EVIDENCE");
  const allMet = workloads.every((item) => item.verdict === "MET");
  const verdict: Verdict = !finite ? "INSUFFICIENT_EVIDENCE" : allMet && v10Parity.matches && repeatMatch ? "MET" : "NOT MET";
  const choices = workloads.map((item) => item.choice.arm);
  const allFlat = choices.every((arm) => arm === "flat-closed-form");
  const sumOver = (pick: (item: (typeof workloads)[number]) => number) => workloads.reduce((total, item) => total + pick(item), 0);
  const heldNumerator = (item: (typeof workloads)[number], id: string) => item.heldOut.arms.find((arm) => arm.id === id)!.numerator;
  const pooled = {
    verifiedOutcomes: sumOver((item) => item.autonomous.execution.verifiedOutcomes),
    autonomousViewA: sumOver((item) => item.autonomous.viewA.numerator),
    autonomousViewB: sumOver((item) => item.autonomous.viewB.numerator),
    fixed: Object.fromEntries(["flat", ...CANDIDATE_ARMS].map((id) => [id, sumOver((item) => heldNumerator(item, id))])),
  };
  const statement = [
    allFlat
      ? "The policy chose flat + V1.0 closed-form formulas on every held-out workload. On this workload mix the cheapest verified path did not use the hierarchy."
      : `The policy chose: ${workloads.map((item) => `${item.id} ${item.choice.arm}`).join("; ")}.`,
    `The frozen choice equals the best fixed arm on held-out on ${workloads.filter((item) => item.heldOut.choiceIsBest).length} of ${workloads.length} workloads.`,
    `View A (held-out, every policy operation included): ${workloads.filter((item) => item.viewA.passed).length} of ${workloads.length} workloads at most the best fixed arm.`,
    `View B (with calibration and probes, H = 1): autonomy pays for its own exploration on ${workloads.filter((item) => item.viewB.paysForExploration).length} of ${workloads.length} workloads.`,
    "Proxy, not market price. No revenue and no live customer billing are claimed.",
  ].join(" ");
  const body = {
    format: "virtual-silicon-v1.1",
    milestone: "V1.1",
    title: "Virtual Silicon V1.1 — Autonomous multiscale strategy selection",
    status: V11_STATUS,
    software_simulation_only: true,
    physical_asic: false,
    physical_fpga: false,
    physical_chip_claim: false,
    rtl_generated: false,
    level4_writes: false,
    phi: false,
    clinical_claims: false,
    new_architectural_levels: 0,
    power: "needs real board",
    acquisition_gate: { line: "LOCKED, 0 of 5", met: 0, of: 5 },
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, called: false, ops: 0, is_rtl_hardware: false, wired_to_production: false },
    framing: "Software operation counts on a simulated supercluster. Not a device speedup, not a time measurement, not a market price.",
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: prereg.fileSha256,
    fresh_seeds: [...FRESH_SEEDS],
    rules: { policy: POLICY_RULE, tie_break: TIE_BREAK_RULE, booking: BOOKING_RULE, primary: PRIMARY_RULE, view_b: VIEW_B_RULE, consequence: CONSEQUENCE_NOTE, proxy: PROXY_RULE, order: ORDER_RULE, experience: EXPERIENCE_RULE, self_certify: SELF_CERTIFY_RULE, closed_form: CLOSED_FORM_RULE },
    decisions: [...DECISIONS],
    repeatability: { runs: 2, match: repeatMatch, hash: repeatHash },
    v10_parity: v10Parity,
    workloads,
    experience_probes: first.experienceProbes,
    experience_store: first.store,
    summary: {
      choices: workloads.map((item) => ({ id: item.id, arm: item.choice.arm, basis: item.choice.basis, choiceIsBest: item.heldOut.choiceIsBest, viewA: item.viewA.passed, viewAExcessNumerator: item.viewA.excessNumerator, paysForExploration: item.viewB.paysForExploration, verdict: item.verdict })),
      all_flat_closed_form: allFlat,
      hierarchy_chosen_on: workloads.filter((item) => item.choice.arm !== "flat-closed-form").map((item) => item.id),
      consults: workloads.map((item) => ({ id: item.id, result: item.consult.result, source: item.consult.source, changedDecision: item.consult.changedDecision, calibrationAvoidedNumerator: item.consult.calibrationAvoided?.numerator ?? 0 })),
      pooled,
      statement,
    },
    commercialization: {
      label: PROXY_PRICE_LABEL,
      basis: "Measured counted software operations on this simulated workload mix, weighted with the frozen V0.3 proxy weights. Not a market price, not revenue, not a device speedup, and not a time measurement.",
      per_workload: workloads.map((item) => ({
        id: item.id,
        chosen: item.choice.arm,
        autonomous_view_a: item.autonomous.viewA.proxyCostPerVerifiedOutcome,
        autonomous_view_b: item.autonomous.viewB.proxyCostPerVerifiedOutcome,
        best_fixed: item.viewA.bestFixed,
        best_fixed_cost: item.heldOut.arms.find((arm) => arm.id === item.viewA.bestFixed)!.proxyCostPerVerifiedOutcome,
        flat_cost: item.heldOut.arms.find((arm) => arm.id === "flat")!.proxyCostPerVerifiedOutcome,
      })),
      customer_benefit: statement,
    },
    roadmap: [
      { code: "V1.0", name: "Recursive verified memory", mark: "RECORDED" },
      { code: "V1.1", name: "Autonomous multiscale strategy selection", mark: "CURRENT" },
      { code: "V1.2", name: "Hardware correspondence", mark: "PROPOSED" },
    ],
    roadmap_note: "Hardware correspondence was listed as V1.1 (PROPOSED). The user defined V1.1 as autonomous strategy selection, so hardware correspondence moves to V1.2 and stays PROPOSED.",
    frozen_files: frozenHashes(),
    verdict,
    question: {
      id: "Q1",
      prompt: "On every pre-declared held-out workload, is the autonomous arm's held-out proxy cost, with every policy operation included, at most the best fixed candidate's, bit-exact, with every probe rejected and every cost counted?",
      verdict,
    },
    replay: { command: V11_REPLAY_COMMAND, check: V11_CHECK_COMMAND },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed before any arm ran.",
  };
  const sealed = seal(body, "fixture_sha256");
  return { text: sealed.text, hash: sealed.hash, fileSha256: sha256Text(sealed.text), preregText: prereg.text, preregHash: prereg.hash, preregFileSha256: prereg.fileSha256 };
}

// ---------------------------------------------------------------------------
// Presentational data. The workbench section and the evidence entry hold a literal copy of these objects;
// the V1.1 check regenerates them from the committed fixture and requires the copy byte for byte.

type FixtureArm = { id: string; totalOps: number; numerator: number; verifiedOutcomes: number; tasks: number; bitExact: boolean; proxyCostPerVerifiedOutcome: number | null };
type FixtureWorkload = {
  id: string;
  family: string;
  seeds: { calibration: number[]; held_out: number[] };
  consult: { result: string; ops: number; source: string | null; changedDecision: boolean; calibrationWouldHaveChosen: string; calibrationAvoided: { numerator: number } | null };
  calibration: { booked: boolean; arms: FixtureArm[]; cost: { numerator: number } };
  choice: { arm: string; basis: string; decisionOps: number };
  heldOut: { arms: FixtureArm[]; best: string; choiceIsBest: boolean };
  autonomous: { policy: Record<string, number>; viewA: { totalOps: number; numerator: number; proxyCostPerVerifiedOutcome: number | null }; viewB: { numerator: number; proxyCostPerVerifiedOutcome: number | null; probeHarness: { numerator: number } } };
  viewA: { test: string; passed: boolean; excessNumerator: number; excessOps: number };
  viewB: { paysForExploration: boolean; perArm: { id: string; breakEvenHeldOutInstances: number | null }[] };
  verdict: string;
};
type FixtureView = {
  verdict: string;
  preregistrationHash: string;
  fixture_sha256: string;
  fresh_seeds: number[];
  workloads: FixtureWorkload[];
  experience_probes: { cases: { id: string; expect: string; result: string; reasons: string[]; passed: boolean }[]; rejected: number; adversarial: number; ops: number };
  v10_parity: { matches: boolean; detail: string };
  summary: { all_flat_closed_form: boolean; statement: string; pooled: { autonomousViewA: number; autonomousViewB: number; verifiedOutcomes: number; fixed: Record<string, number> } };
};

const str = (value: unknown) => String(value);

export function v11SectionData(fixture: FixtureView) {
  return {
    hash: fixture.preregistrationHash,
    body: fixture.fixture_sha256,
    verdict: fixture.verdict,
    seeds: `${fixture.fresh_seeds[0]} to ${fixture.fresh_seeds.at(-1)}, step ${SEED_STEP} (${fixture.fresh_seeds.length} seeds; first half calibration, second half held out)`,
    allFlat: fixture.summary.all_flat_closed_form,
    statement: fixture.summary.statement,
    parity: fixture.v10_parity.detail,
    pooled: {
      verified: str(fixture.summary.pooled.verifiedOutcomes),
      autoA: str(fixture.summary.pooled.autonomousViewA),
      autoB: str(fixture.summary.pooled.autonomousViewB),
      fixed: Object.entries(fixture.summary.pooled.fixed).map(([id, numerator]) => ({ id, numerator: str(numerator) })),
    },
    workloads: fixture.workloads.map((w) => ({
      id: w.id,
      family: w.family,
      seeds: `${w.seeds.calibration.length} + ${w.seeds.held_out.length}`,
      choice: w.choice.arm,
      basis: w.choice.basis,
      consult: w.consult.result,
      consultSource: w.consult.source ?? "",
      consultOps: str(w.consult.ops),
      changedDecision: w.consult.changedDecision,
      wouldHaveChosen: w.consult.calibrationWouldHaveChosen,
      calibrationBooked: w.calibration.booked,
      calibrationCost: str(w.calibration.cost.numerator),
      calibrationAvoided: str(w.consult.calibrationAvoided?.numerator ?? 0),
      calibration: w.calibration.arms.map((arm) => ({ id: arm.id, numerator: str(arm.numerator), bitExact: arm.bitExact })),
      heldOut: w.heldOut.arms.map((arm) => ({ id: arm.id, numerator: str(arm.numerator), proxy: str(arm.proxyCostPerVerifiedOutcome), verified: `${arm.verifiedOutcomes}/${arm.tasks}` })),
      best: w.heldOut.best,
      choiceIsBest: w.heldOut.choiceIsBest,
      policy: `consult ${w.autonomous.policy.consultOps}, decision ${w.autonomous.policy.decisionOps}, dispatch ${w.autonomous.policy.dispatchOps}, write-back ${w.autonomous.policy.writeBackOps} (numerator ${w.autonomous.policy.numerator})`,
      autoA: str(w.autonomous.viewA.numerator),
      autoAProxy: str(w.autonomous.viewA.proxyCostPerVerifiedOutcome),
      viewATest: w.viewA.test,
      viewAPassed: w.viewA.passed,
      excess: `${w.viewA.excessNumerator} proxy numerator (${w.viewA.excessOps} ops)`,
      autoB: str(w.autonomous.viewB.numerator),
      autoBProxy: str(w.autonomous.viewB.proxyCostPerVerifiedOutcome),
      probeHarness: str(w.autonomous.viewB.probeHarness.numerator),
      pays: w.viewB.paysForExploration,
      breakEven: w.viewB.perArm.map((arm) => `${arm.id} ${arm.breakEvenHeldOutInstances === null ? "never" : `H = ${arm.breakEvenHeldOutInstances}`}`).join("; "),
      verdict: w.verdict,
    })),
    probes: fixture.experience_probes.cases.map((item) => ({ id: item.id, expect: item.expect, result: item.result, reasons: item.reasons.join(", ") || "none" })),
    probeTotals: `${fixture.experience_probes.rejected}/${fixture.experience_probes.adversarial} adversarial rejected, control accepted, ${fixture.experience_probes.ops} memory ops (View B of the first workload)`,
  };
}

export function v11EntryData(fixture: FixtureView) {
  return {
    verdict: fixture.verdict,
    allFlat: fixture.summary.all_flat_closed_form,
    workloads: fixture.workloads.map((w) => ({
      id: w.id,
      choice: w.choice.arm,
      proxy: str(w.autonomous.viewA.proxyCostPerVerifiedOutcome),
      bestFixed: str(w.heldOut.arms.find((arm) => arm.id === w.heldOut.best)!.proxyCostPerVerifiedOutcome),
    })),
  };
}

export function literal(name: string, value: unknown): string {
  return `const ${name} = ${JSON.stringify(value, null, 2)} as const;`;
}

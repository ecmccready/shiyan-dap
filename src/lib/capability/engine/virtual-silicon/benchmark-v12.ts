/**
 * Virtual Silicon V1.2 — probabilistic multiscale autonomy.
 * Each level consults an information reference (a learned, verification-gated table of measured costs) and an
 * expected-cost estimator, then acts: execute locally at Level 0, recompute, delegate to Level 1 and Level 2,
 * reuse verified experience, or allocate more resources (declared unavailable).
 * The preregistration is sealed before any learning or held-out run. Every learning, decision, consult, freeze
 * and write-back cost is booked to the adaptive arm. Software operation counts only.
 * No new geometry and no new level. Imports V0 through V1.1 and amendment A unchanged. Does not write Level 4.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seal, sha256Text, stableJson } from "../hash";
import { MEMORY_OP_UNIT_COST, PROXY_PRICE_LABEL, SOFTWARE_OP_UNIT_COST } from "./benchmark-v03";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "./skip-recovery";
import { CLOSED_FORM_RULE } from "./closed-form-v10";
import { v10ParityAgainstFixture } from "./benchmark-v11";
import { measureTasks, unlockDriver, type ArmId, type ArmRecord } from "./driver-v11";
import { FROZEN_FILE_LIST_A, V11A_FIXTURE_PATH, V11A_PREREG_PATH } from "./amendment-v11a";
import {
  ACTIONS,
  AVAILABLE_ACTIONS,
  CONSULT_GATE_OPS,
  CONSULT_READ_MEMORY_OPS,
  DECISION_OPS_V12,
  DECISION_RULE,
  ENTRY_GENERATION,
  ESTIMATOR_RULE,
  FREEZE_MEMORY_OPS,
  LEARN_WRITE_MEMORY_OPS,
  LearnedTable,
  WRITE_BACK_MEMORY_OPS,
  chooseAction,
  countsFor,
  estimateTimes4,
  type ActionId,
  type LearnedEntry,
} from "./estimator-v12";
import {
  EPOCHS_PER_RUN,
  FRESH_SEEDS_V12,
  HELD_OUT,
  INSTANCE_ORDER,
  LEARNING,
  LEARNING_EPOCHS,
  LEARNING_RUNS,
  RUNS,
  SEED_BASE_V12,
  SEED_STEP_V12,
  TASKS_PER_EPOCH,
  buildVirtualSiliconV12Tasks,
  seedsFor,
  signatureOf,
  specFor,
  type HeldOutId,
  type V12Task,
} from "./suite-v12";

export const V12_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v1.2.json";
export const V12_PREREG_PATH = "fixtures/capability/virtual-silicon-v1.2-prereg.json";
export const V12_REPLAY_COMMAND = "npm run virtual-silicon:v1.2-benchmark";
export const V12_CHECK_COMMAND = "npm run check:virtual-silicon-v1.2";

export type VerdictV12 = "MET" | "NOT MET" | "INSUFFICIENT_EVIDENCE";

/** The fixed arms. "flat" alone is plain flat; the strongest flat baseline is flat + V1.0 closed-form formulas. */
export const FIXED_ARMS: readonly ArmId[] = ["flat-closed-form", "flat", "hierarchical-v1.0", "hierarchical-no-memory"];
const MEASURED_ARMS: readonly ArmId[] = AVAILABLE_ACTIONS.map((item) => item.arm!) as ArmId[];

export const FIXED_ARMS_RULE =
  "Fixed arms, each run on every held-out workload with no policy: (1) flat + V1.0 closed-form formulas (flat-closed-form), the strongest flat baseline; (2) plain flat (flat, no formulas); (3) hierarchical V1.0 with persistent memory (hierarchical-v1.0); (4) hierarchical without memory (hierarchical-no-memory). 'Best fixed arm' means the minimum aggregate over all four.";
export const LEARNING_RULE =
  "Learning, once, before any held-out run: each available action runs on each learning instance (one per residue profile, 2 runs x 2 epochs x 4 tasks, fresh seeds). Each result is written to the learned table with its four epoch numerators and its verification record. The full proxy numerator of every learning run, every table write, and the experience probe harness is the learning cost, booked to the adaptive arm.";
export const HELD_OUT_RULE_V12 =
  "Held-out, per workload: consult the learned table for the workload's profile and every available action (charged), compute the estimate for each admitted entry (charged as decision ops), choose the argmin, freeze it (charged), execute only that action (charged), then write the verified result back (charged). No held-out result is read by any later held-out decision: all choices depend on learning only. The fixed arms and every available action are also measured on the same tasks for reporting and to check the executed action is identical to its fixed-arm run.";
export const SUCCESS_RULE_V12 =
  "Success (MET) iff every correctness gate holds AND aggregate C_adaptive < min over the four fixed arms of aggregate C, strictly, compared by integer cross-multiplication of numerator and verified outcomes. C_adaptive = learning cost + the sum over held-out workloads of (consult + decision + freeze + executed action + write-back). Per-workload wins are reported only and are not part of the headline condition.";
export const VERDICT_RULE_V12 =
  "INSUFFICIENT_EVIDENCE if any correctness gate fails: any learning or held-out run of an available action or fixed arm is not bit-exact or not fully verified, any memory probe or experience probe is not rejected, the experience control is not accepted, the executed action differs from its fixed-arm run, V1.0 parity fails, the two repeat runs differ, or no available action is admitted for a workload. If the run cannot complete, no fixture is written and the milestone stays INSUFFICIENT_EVIDENCE. Otherwise MET iff the strict aggregate inequality holds, else NOT MET. No tuning after results. A bug found after sealing is recorded as a separately sealed amendment, never a silent edit.";
export const COST_RULE_V12 =
  "C counts communication (inter-level messages), memory (store, load, persist, lookups), computation (cell updates and closed forms), verification (checks and probes), and recovery (rejections and recomputes), as booked by the V1.1 driver ledgers. Proxy numerator = software ops * 1 + memory ops * 2 (proxy, not market price).";

const FROZEN_FILES = [
  ...FROZEN_FILE_LIST_A,
  V11A_FIXTURE_PATH,
  V11A_PREREG_PATH,
  "src/lib/capability/engine/virtual-silicon/amendment-v11a.ts",
] as const;
export const FROZEN_FILE_LIST_V12: readonly string[] = FROZEN_FILES;

function repoRoot(): string {
  return join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "..");
}

// ---------------------------------------------------------------------------
// Preregistration

export function preregistrationBodyV12() {
  const schedule = buildVirtualSiliconV12Tasks();
  const full = INSTANCE_ORDER.flatMap((id) => schedule[id]!.map((task) => ({ taskId: task.taskId, cells: task.cells.map((cell) => ({ index: cell.index, features: [...cell.features], futureProbe: [...cell.futureProbe] })) })));
  return {
    format: "virtual-silicon-v1.2-preregistration",
    milestone: "V1.2",
    title: "Virtual Silicon V1.2 — probabilistic multiscale autonomy",
    status: "PRE-REGISTERED BEFORE ANY LEARNING OR HELD-OUT RUN",
    software_simulation_only: true,
    physical_asic: false,
    rtl_generated: false,
    level4_writes: false,
    phi: false,
    clinical_claims: false,
    new_architectural_levels: 0,
    new_geometry: false,
    hierarchy: "Level 0 cell, Level 1 four-cell cluster, Level 2 sixteen-cell supercluster (V0.7 to V1.1, unchanged)",
    power: "needs real board",
    acquisition_gate: "LOCKED, 0 of 5",
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, called: false, wired_to_production: false },
    decision_rule: { rule: DECISION_RULE, label: "proposed, not a performance theorem" },
    estimator_rule: ESTIMATOR_RULE,
    cost_rule: COST_RULE_V12,
    closed_form_rule: CLOSED_FORM_RULE,
    actions: ACTIONS.map((item) => ({ ...item })),
    fixed_arms: [...FIXED_ARMS],
    fixed_arms_rule: FIXED_ARMS_RULE,
    learning_rule: LEARNING_RULE,
    held_out_rule: HELD_OUT_RULE_V12,
    success_rule: SUCCESS_RULE_V12,
    verdict_rule: VERDICT_RULE_V12,
    policy_charges: {
      decision_ops_per_workload: DECISION_OPS_V12,
      consult_per_entry: { gate_ops: CONSULT_GATE_OPS, memory_read_ops: CONSULT_READ_MEMORY_OPS },
      freeze_memory_ops_per_workload: FREEZE_MEMORY_OPS,
      write_back_memory_ops_per_workload: WRITE_BACK_MEMORY_OPS,
      learn_write_memory_ops_per_entry: LEARN_WRITE_MEMORY_OPS,
      entry_generation: ENTRY_GENERATION,
      memory_op_booking: "a memory op counts once in total ops and once in memory ops, as in the V1.1 driver",
    },
    learning: LEARNING.map((item) => ({ id: item.id, profile: item.profile, runs: LEARNING_RUNS, epochs_per_run: LEARNING_EPOCHS, tasks_per_epoch: TASKS_PER_EPOCH, seeds: [...seedsFor(item.id).hot, ...seedsFor(item.id).cold] })),
    held_out: HELD_OUT.map((item) => ({ ...item, hotUniques: [...item.hotUniques], runs: RUNS, epochs_per_run: EPOCHS_PER_RUN, tasks_per_epoch: TASKS_PER_EPOCH, signature: signatureOf(item.id), counts: countsFor(signatureOf(item.id)), seeds: { hot: [...seedsFor(item.id).hot], cold: [...seedsFor(item.id).cold] } })),
    held_out_note: "The held-out set was declared before any run and was not chosen so the adaptive arm wins. repeat-cycle and repeat-spread are the workloads where Level 1 and Level 2 reuse is most plausibly cheaper; no-repeat and cross-run are included where it is not.",
    pre_seal_smoke_test: "Before sealing, the learning shape (2 runs x 2 epochs x 4 tasks) was run once for crashes only on 16 existing V1.0 repeat-cycle tasks. No fresh V1.2 seed was run before this file was sealed, and nothing in this file was changed after that smoke test except this note.",
    fresh_seeds: [...FRESH_SEEDS_V12],
    seed_rule: `${FRESH_SEEDS_V12.length} seeds, ${SEED_BASE_V12} + ${SEED_STEP_V12}k for k = 0..${FRESH_SEEDS_V12.length - 1}: ${LEARNING.length} learning, ${FRESH_SEEDS_V12.length - LEARNING.length} held out. Seeds 9 and 13 and every seed in any earlier capability fixture (V0 through V1.1 and amendment A) are excluded. The check script asserts disjointness.`,
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    results_forbidden_in_this_file: true,
    schedule: INSTANCE_ORDER.flatMap((id) => schedule[id]!.map((task) => ({ instance: task.instance, phase: task.phase, taskId: task.taskId, seed: task.seed, unique: task.unique, signature_sha256: sha256Text(task.signature) }))),
    schedule_sha256: sha256Text(stableJson(full)),
    replay: { command: V12_REPLAY_COMMAND, check: V12_CHECK_COMMAND },
  };
}

export function sealV12(): { readonly text: string; readonly hash: string; readonly fileSha256: string } {
  const prereg = seal(preregistrationBodyV12(), "preregistrationHash");
  if (/"(totalOps|opsPerVerifiedOutcome|numerator)"/.test(prereg.text)) throw new Error("V1.2 preregistration contains a measured result field");
  unlockDriver(prereg.hash);
  return { text: prereg.text, hash: prereg.hash, fileSha256: sha256Text(prereg.text) };
}

// ---------------------------------------------------------------------------
// Run

export type Cost = { readonly totalOps: number; readonly memoryOps: number; readonly numerator: number };
const cost = (totalOps: number, memoryOps: number): Cost => ({ totalOps, memoryOps, numerator: totalOps * SOFTWARE_OP_UNIT_COST + memoryOps * MEMORY_OP_UNIT_COST });
const addCost = (...items: readonly Cost[]): Cost => cost(items.reduce((sum, item) => sum + item.totalOps, 0), items.reduce((sum, item) => sum + item.memoryOps, 0));
const armCost = (arm: ArmRecord): Cost => cost(arm.totalOps, arm.proxy.memoryOps);

function bitExact(arm: ArmRecord): boolean {
  return arm.verifiedOutcomes === arm.tasks && arm.bitExactMatches === arm.cells && arm.faceMismatches === 0 && arm.v0ProbesRejected === arm.cells
    && arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.memoryProbeCases.every((item) => item.passed) && arm.channelsSumToTotal;
}

const actionOf = (arm: ArmId): ActionId => AVAILABLE_ACTIONS.find((item) => item.arm === arm)!.id;
const armOf = (action: ActionId): ArmId => ACTIONS.find((item) => item.id === action)!.arm!;

function armSummary(arm: ArmRecord) {
  return {
    id: arm.id,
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
    channelsSumToTotal: arm.channelsSumToTotal,
    bitExact: bitExact(arm),
    proxyCostPerVerifiedOutcome: arm.proxy.estimatedCostPerVerifiedOutcome,
  };
}

type ProbeCase = { readonly id: string; readonly expect: "rejected" | "accepted"; readonly result: "rejected" | "accepted"; readonly reasons: readonly string[]; readonly passed: boolean };

function runExperienceProbes(base: LearnedEntry): { cases: ProbeCase[]; cost: Cost; rejected: number; adversarial: number; controlAccepted: boolean } {
  const p = base.profile;
  const a = base.action;
  const other = p === "compact" ? "spread" : "compact";
  const variants: { id: string; key: [string, string]; entry: LearnedEntry; tagged: boolean; want: string }[] = [
    { id: "wrong-profile", key: [p, a], entry: { ...base, profile: other }, tagged: true, want: "identity" },
    { id: "wrong-action", key: [p, a], entry: { ...base, action: a === "L0-execute" ? "reuse-L1-L2" : "L0-execute" }, tagged: true, want: "identity" },
    { id: "stale-generation", key: [p, a], entry: { ...base, generation: ENTRY_GENERATION - 1 }, tagged: true, want: "generation" },
    { id: "untagged", key: [p, a], entry: base, tagged: false, want: "admission" },
    { id: "unverified", key: [p, a], entry: { ...base, verifiedOutcomes: base.tasks - 1 }, tagged: true, want: "verification:outcomes" },
    { id: "not-bit-exact", key: [p, a], entry: { ...base, bitExactCells: base.cells - 1 }, tagged: true, want: "verification:bit-exact" },
    { id: "probes-not-rejected", key: [p, a], entry: { ...base, probesRejected: base.probesAdversarial - 1 }, tagged: true, want: "verification:probes" },
    { id: "inconsistent-total", key: [p, a], entry: { ...base, totalNumerator: base.totalNumerator - 1 }, tagged: true, want: "verification:total" },
  ];
  const cases: ProbeCase[] = [];
  let ops = 0;
  let memoryOps = 0;
  for (const variant of variants) {
    const table = new LearnedTable();
    const write = table.plantForProbe(variant.key[0], variant.key[1], variant.entry, variant.tagged);
    const result = table.consult(p, a);
    ops += write + result.ops + result.memoryOps;
    memoryOps += write + result.memoryOps;
    const rejected = result.entry === null;
    cases.push({ id: variant.id, expect: "rejected", result: rejected ? "rejected" : "accepted", reasons: result.reasons, passed: rejected && result.reasons.includes(variant.want) });
  }
  {
    const table = new LearnedTable();
    const write = table.admit(base);
    const refused = table.tryMutate(p, a);
    const result = table.consult(p, a);
    ops += write + 1 + result.ops + result.memoryOps;
    memoryOps += write + 1 + result.memoryOps;
    const intact = result.entry !== null && result.entry.totalNumerator === base.totalNumerator;
    cases.push({ id: "mutate-admitted", expect: "rejected", result: refused ? "rejected" : "accepted", reasons: refused ? ["frozen"] : [], passed: refused && intact });
  }
  const table = new LearnedTable();
  const write = table.admit(base);
  const result = table.consult(p, a);
  ops += write + result.ops + result.memoryOps;
  memoryOps += write + result.memoryOps;
  const controlAccepted = result.entry !== null;
  cases.push({ id: "valid-control", expect: "accepted", result: controlAccepted ? "accepted" : "rejected", reasons: result.reasons, passed: controlAccepted });
  const adversarial = cases.filter((item) => item.expect === "rejected");
  return { cases, cost: cost(ops, memoryOps), rejected: adversarial.filter((item) => item.passed).length, adversarial: adversarial.length, controlAccepted };
}

const epochNumerator = (bucket: { ops: number; memoryOps: number }) => bucket.ops * SOFTWARE_OP_UNIT_COST + bucket.memoryOps * MEMORY_OP_UNIT_COST;

function runV12(schedule: Readonly<Record<string, readonly V12Task[]>>) {
  // Phase 1: learning. Nothing here reads a held-out task.
  const table = new LearnedTable();
  let tableWriteMemory = 0;
  const learning = LEARNING.map((inst) => {
    const arms = measureTasks(schedule[inst.id]!, MEASURED_ARMS, LEARNING_RUNS, LEARNING_EPOCHS, TASKS_PER_EPOCH);
    const actions = arms.map((arm) => {
      const epochs = arm.epochs.map((bucket) => epochNumerator(bucket));
      if (epochs.length !== 4) throw new Error("learning epochs drifted");
      const entry: LearnedEntry = {
        profile: inst.profile,
        action: actionOf(arm.id),
        generation: ENTRY_GENERATION,
        epochNumerators: [epochs[0]!, epochs[1]!, epochs[2]!, epochs[3]!],
        totalNumerator: arm.proxy.numerator,
        verifiedOutcomes: bitExact(arm) ? arm.verifiedOutcomes : Math.min(arm.verifiedOutcomes, arm.tasks - 1),
        tasks: arm.tasks,
        bitExactCells: arm.bitExactMatches,
        cells: arm.cells,
        probesRejected: arm.memoryProbesRejected,
        probesAdversarial: arm.memoryProbesAdversarial,
      };
      tableWriteMemory += table.admit(entry);
      return { action: entry.action, arm: armSummary(arm), epochNumerators: [...entry.epochNumerators], entry };
    });
    return { instance: inst.id, profile: inst.profile, seeds: [...seedsFor(inst.id).hot], actions };
  });
  const probes = runExperienceProbes(learning[0]!.actions[0]!.entry);
  const learningRuns = addCost(...learning.flatMap((inst) => inst.actions.map((item) => cost(item.arm.totalOps, item.arm.memoryOps))));
  const learningCost = {
    runs: learningRuns,
    tableWrites: cost(tableWriteMemory, tableWriteMemory),
    probeHarness: probes.cost,
    total: addCost(learningRuns, cost(tableWriteMemory, tableWriteMemory), probes.cost),
  };

  // Phase 2: decide and freeze every held-out choice from learning alone.
  const decisions = HELD_OUT.map((w) => {
    const x = signatureOf(w.id);
    const counts = countsFor(x);
    let consultOps = 0;
    let consultMemory = 0;
    const estimates = ACTIONS.map((spec) => {
      if (!spec.available) return { action: spec.id, admitted: false, reasons: ["unavailable"], times4: null as number | null, estimate: null as number | null };
      const found = table.consult(x.profile, spec.id);
      consultOps += found.ops + found.memoryOps;
      consultMemory += found.memoryOps;
      const times4 = found.entry ? estimateTimes4(found.entry, counts) : null;
      return { action: spec.id, admitted: found.entry !== null, reasons: [...found.reasons], times4, estimate: times4 === null ? null : times4 / 4 };
    });
    const chosen = chooseAction(estimates);
    return {
      id: w.id as HeldOutId,
      signature: x,
      counts,
      estimates,
      chosen,
      charges: {
        consult: cost(consultOps, consultMemory),
        decision: cost(DECISION_OPS_V12, 0),
        freeze: cost(FREEZE_MEMORY_OPS, FREEZE_MEMORY_OPS),
        writeBack: cost(WRITE_BACK_MEMORY_OPS, WRITE_BACK_MEMORY_OPS),
      },
    };
  });

  // Phase 3: held-out. Execute the frozen choice; measure the fixed arms and every action for comparison.
  const workloads = decisions.map((d) => {
    const tasks = schedule[d.id]!;
    const all = measureTasks(tasks, MEASURED_ARMS, RUNS, EPOCHS_PER_RUN, TASKS_PER_EPOCH);
    const byArm = (arm: ArmId) => all.find((item) => item.id === arm)!;
    let executed: ArmRecord | null = null;
    let identicalToFixedRun = false;
    if (d.chosen !== null) {
      executed = measureTasks(tasks, [armOf(d.chosen)], RUNS, EPOCHS_PER_RUN, TASKS_PER_EPOCH)[0]!;
      identicalToFixedRun = stableJson(executed) === stableJson(byArm(armOf(d.chosen)));
    }
    const policy = addCost(d.charges.consult, d.charges.decision, d.charges.freeze, d.charges.writeBack);
    const executedCost = executed ? armCost(executed) : cost(0, 0);
    const adaptive = addCost(policy, executedCost);
    const fixed = FIXED_ARMS.map((arm) => armSummary(byArm(arm)));
    const bestFixed = [...fixed].sort((p, q) => p.numerator - q.numerator || FIXED_ARMS.indexOf(p.id) - FIXED_ARMS.indexOf(q.id))[0]!;
    const actual = AVAILABLE_ACTIONS.map((spec) => ({ action: spec.id, level: spec.level, arm: spec.arm!, numerator: byArm(spec.arm!).proxy.numerator }));
    const est = d.estimates.find((item) => item.action === d.chosen);
    const cheapestActual = [...actual].sort((p, q) => p.numerator - q.numerator || AVAILABLE_ACTIONS.findIndex((s) => s.id === p.action) - AVAILABLE_ACTIONS.findIndex((s) => s.id === q.action))[0]!;
    const why = d.chosen === null
      ? "No action was admitted by the learned table."
      : `Chose ${d.chosen} (${armOf(d.chosen)}) because its estimate ${est!.estimate} was the lowest: ${d.estimates.filter((item) => item.estimate !== null).map((item) => `${item.action} ${item.estimate}`).join(", ")}; allocate-resources unavailable.`;
    return {
      id: d.id,
      kind: specFor(d.id).kind,
      profile: d.signature.profile,
      seeds: { hot: [...seedsFor(d.id).hot], cold: [...seedsFor(d.id).cold] },
      signature: d.signature,
      counts: d.counts,
      estimates: d.estimates,
      chosen: d.chosen,
      chosenLevel: d.chosen === null ? null : ACTIONS.find((item) => item.id === d.chosen)!.level,
      chosenArm: d.chosen === null ? null : armOf(d.chosen),
      why,
      estimatedChosen: est?.estimate ?? null,
      actualChosen: executed ? executed.proxy.numerator : null,
      estimateError: executed && est?.times4 != null ? (executed.proxy.numerator * 4 - est.times4) / 4 : null,
      actual,
      cheapestActualAction: cheapestActual.action,
      choiceWasCheapestAction: d.chosen === cheapestActual.action,
      executed: executed ? { ...armSummary(executed), identicalToFixedRun } : null,
      charges: d.charges,
      policy,
      adaptive: { ...adaptive, verifiedOutcomes: executed ? executed.verifiedOutcomes : 0, tasks: tasks.length },
      fixed,
      bestFixed: bestFixed.id,
      bestFixedNumerator: bestFixed.numerator,
      adaptiveBeatBestFixed: executed !== null && adaptive.numerator * bestFixed.verifiedOutcomes < bestFixed.numerator * executed.verifiedOutcomes,
      all: all.map((arm) => armSummary(arm)),
      allBitExact: all.every((arm) => bitExact(arm)) && (executed === null || bitExact(executed)),
    };
  });

  const fixedTotals = FIXED_ARMS.map((arm) => {
    const items = workloads.map((w) => w.fixed.find((item) => item.id === arm)!);
    return { arm, ...addCost(...items.map((item) => cost(item.totalOps, item.memoryOps))), verifiedOutcomes: items.reduce((sum, item) => sum + item.verifiedOutcomes, 0) };
  });
  const bestFixedTotal = [...fixedTotals].sort((p, q) => p.numerator - q.numerator || FIXED_ARMS.indexOf(p.arm) - FIXED_ARMS.indexOf(q.arm))[0]!;
  const executedTotal = addCost(...workloads.map((w) => (w.executed ? cost(w.executed.totalOps, w.executed.memoryOps) : cost(0, 0))));
  const policyTotal = addCost(...workloads.map((w) => w.policy));
  const adaptiveTotal = addCost(learningCost.total, policyTotal, executedTotal);
  const adaptiveVerified = workloads.reduce((sum, w) => sum + w.adaptive.verifiedOutcomes, 0);
  const lhs = adaptiveTotal.numerator * bestFixedTotal.verifiedOutcomes;
  const rhs = bestFixedTotal.numerator * adaptiveVerified;
  const aggregate = {
    fixed: fixedTotals,
    bestFixed: bestFixedTotal.arm,
    bestFixedNumerator: bestFixedTotal.numerator,
    adaptive: { learning: learningCost.total, policy: policyTotal, executed: executedTotal, total: adaptiveTotal, verifiedOutcomes: adaptiveVerified },
    adaptiveWithoutLearning: addCost(policyTotal, executedTotal),
    test: `C_adaptive * V_best < C_best * V_adaptive: ${adaptiveTotal.numerator} * ${bestFixedTotal.verifiedOutcomes} = ${lhs} vs ${bestFixedTotal.numerator} * ${adaptiveVerified} = ${rhs}`,
    strictlyLower: lhs < rhs,
    margin: adaptiveTotal.numerator - bestFixedTotal.numerator,
    workloadsBeatingBestFixed: workloads.filter((w) => w.adaptiveBeatBestFixed).length,
  };
  const gates = {
    learningBitExact: learning.every((inst) => inst.actions.every((item) => item.arm.bitExact)),
    learningEpochsSumToTotal: learning.every((inst) => inst.actions.every((item) => item.epochNumerators.reduce((s, n) => s + n, 0) === item.arm.numerator)),
    heldOutBitExact: workloads.every((w) => w.allBitExact),
    executedIdentical: workloads.every((w) => w.executed !== null && w.executed.identicalToFixedRun),
    everyWorkloadDecided: workloads.every((w) => w.chosen !== null),
    memoryProbesRejected: workloads.every((w) => w.all.every((arm) => arm.memoryProbesRejected === arm.memoryProbesAdversarial)) && learning.every((inst) => inst.actions.every((item) => item.arm.memoryProbesRejected === item.arm.memoryProbesAdversarial)),
    experienceProbesRejected: probes.rejected === probes.adversarial,
    experienceControlAccepted: probes.controlAccepted,
    verifiedOutcomesEqual: adaptiveVerified === bestFixedTotal.verifiedOutcomes && fixedTotals.every((item) => item.verifiedOutcomes === adaptiveVerified),
  };
  return {
    learning: learning.map((inst) => ({ instance: inst.instance, profile: inst.profile, seeds: inst.seeds, actions: inst.actions.map((item) => ({ action: item.action, arm: item.arm, epochNumerators: item.epochNumerators })) })),
    learningCost,
    experienceProbes: { cases: probes.cases, rejected: probes.rejected, adversarial: probes.adversarial, controlAccepted: probes.controlAccepted },
    workloads,
    aggregate,
    gates,
  };
}

export function buildV12Fixture() {
  const prereg = sealV12();
  const parity = v10ParityAgainstFixture();
  const schedule = buildVirtualSiliconV12Tasks();
  const first = runV12(schedule);
  const second = runV12(schedule);
  const repeatHash = sha256Text(stableJson(first));
  const repeatMatch = repeatHash === sha256Text(stableJson(second));
  const gatesOk = Object.values(first.gates).every(Boolean) && parity.matches && repeatMatch;
  const verdict: VerdictV12 = !gatesOk ? "INSUFFICIENT_EVIDENCE" : first.aggregate.strictlyLower ? "MET" : "NOT MET";
  const a = first.aggregate;
  const statement = [
    `V1.2 verdict ${verdict}.`,
    `Adaptive aggregate proxy numerator ${a.adaptive.total.numerator} (learning ${a.adaptive.learning.numerator}, policy ${a.adaptive.policy.numerator}, executed ${a.adaptive.executed.numerator}) against the best fixed arm, ${a.bestFixed}, at ${a.bestFixedNumerator}; difference ${a.margin >= 0 ? "+" : ""}${a.margin}.`,
    `Without the one-time learning cost the adaptive arm totals ${a.adaptiveWithoutLearning.numerator}.`,
    `Per workload, the adaptive arm beat the best fixed arm on ${a.workloadsBeatingBestFixed} of ${first.workloads.length} (reported only).`,
    "Proxy, not market price. No revenue and no live customer billing are claimed.",
  ].join(" ");
  const body = {
    format: "virtual-silicon-v1.2",
    milestone: "V1.2",
    title: "Virtual Silicon V1.2 — probabilistic multiscale autonomy",
    status: "RECORDED — SOFTWARE ADAPTIVE-SELECTION TEST",
    software_simulation_only: true,
    physical_chip_claim: false,
    rtl_generated: false,
    level4_writes: false,
    phi: false,
    clinical_claims: false,
    new_architectural_levels: 0,
    new_geometry: false,
    power: "needs real board",
    acquisition_gate: { line: "LOCKED, 0 of 5", met: 0, of: 5 },
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, called: false, ops: 0, wired_to_production: false },
    preregistrationHash: prereg.hash,
    preregistration_file_sha256: prereg.fileSha256,
    fresh_seeds: [...FRESH_SEEDS_V12],
    decision_rule: { rule: DECISION_RULE, label: "proposed, not a performance theorem" },
    rules: { estimator: ESTIMATOR_RULE, cost: COST_RULE_V12, fixed_arms: FIXED_ARMS_RULE, learning: LEARNING_RULE, held_out: HELD_OUT_RULE_V12, success: SUCCESS_RULE_V12, verdict: VERDICT_RULE_V12 },
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    repeatability: { runs: 2, match: repeatMatch, hash: repeatHash },
    v10_parity: parity,
    ...first,
    learningCostLine: `Learning cost (one-time, booked to the adaptive arm): proxy numerator ${first.learningCost.total.numerator} (${first.learningCost.total.totalOps} ops, ${first.learningCost.total.memoryOps} memory ops).`,
    summary: { statement },
    frozen_files: FROZEN_FILES.map((path) => ({ path, sha256: sha256Text(readFileSync(join(repoRoot(), path), "utf8")) })),
    verdict,
    replay: { command: V12_REPLAY_COMMAND, check: V12_CHECK_COMMAND },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed before any learning or held-out run.",
  };
  const sealed = seal(body, "fixture_sha256");
  return { text: sealed.text, hash: sealed.hash, preregText: prereg.text, preregHash: prereg.hash };
}

// ---------------------------------------------------------------------------
// Presentational data, copied literally into the V1.2 section and the evidence entry and compared by the check

type View = ReturnType<typeof runV12> & { verdict: string; preregistrationHash: string; fixture_sha256: string; fresh_seeds: number[]; learningCostLine: string; summary: { statement: string } };
const str = (value: unknown) => String(value);

export function v12SectionData(f: View) {
  return {
    hash: f.preregistrationHash,
    body: f.fixture_sha256,
    verdict: f.verdict,
    seeds: `${f.fresh_seeds[0]} to ${f.fresh_seeds.at(-1)}, step ${SEED_STEP_V12} (${f.fresh_seeds.length} seeds; ${LEARNING.length} learning, ${f.fresh_seeds.length - LEARNING.length} held out)`,
    statement: f.summary.statement,
    learning: f.learningCostLine,
    workloads: f.workloads.map((w) => ({
      id: w.id,
      chosen: `${w.chosen} at ${w.chosenLevel} (${w.chosenArm})`,
      why: w.why,
      estimated: str(w.estimatedChosen),
      actual: str(w.actualChosen),
      adaptive: str(w.adaptive.numerator),
      fixed: w.fixed.map((arm) => `${arm.id} ${arm.numerator}`).join("; "),
      best: `${w.bestFixed} ${w.bestFixedNumerator}`,
      beat: w.adaptiveBeatBestFixed,
    })),
    aggregate: [
      ...f.aggregate.fixed.map((item) => ({ arm: item.arm, numerator: str(item.numerator) })),
      { arm: "adaptive (learning + policy + executed)", numerator: str(f.aggregate.adaptive.total.numerator) },
    ],
    test: `${f.aggregate.test} (${f.aggregate.strictlyLower ? "strictly lower" : "not strictly lower"})`,
    probes: `${f.experienceProbes.rejected}/${f.experienceProbes.adversarial} experience probes rejected; control ${f.experienceProbes.controlAccepted ? "accepted" : "not accepted"}`,
  };
}

export function v12EntryData(f: View) {
  return {
    verdict: f.verdict,
    adaptive: str(f.aggregate.adaptive.total.numerator),
    learning: str(f.aggregate.adaptive.learning.numerator),
    bestFixed: `${f.aggregate.bestFixed} ${f.aggregate.bestFixedNumerator}`,
    choices: f.workloads.map((w) => `${w.id}: ${w.chosen}`).join("; "),
  };
}

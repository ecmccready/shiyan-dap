/**
 * Virtual Silicon V1.2 amendment A: offline frozen choice.
 * The sealed V1.2 preregistration, its fixture, and its NOT MET verdict stay exactly as recorded.
 * This amendment is a separately sealed preregistration. The same expected-cost estimator over the same V1.2
 * action set learns once, offline, on its own fresh learning seeds and freezes one choice per held-out workload
 * family before any held-out run. Held-out workloads run only the frozen choice and are charged nothing for
 * learning, consulting, deciding, or writing back. Every policy cost goes to an amortized ledger reported separately.
 * Software operation counts only. No new geometry and no new level. Imports V0 through V1.2 unchanged.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seal, sha256Text, stableJson } from "../hash";
import { MEMORY_OP_UNIT_COST, PROXY_PRICE_LABEL, SOFTWARE_OP_UNIT_COST } from "./benchmark-v03";
import { SCP_STUB_KIND, SCP_STUB_LABEL } from "./skip-recovery";
import { futureProbeFor, UNIQUES_PER_SEED } from "./suite";
import { CELL_COUNT, CELLS_PER_CHILD, CHILD_COUNT } from "./cluster-v08";
import { featuresForUnit, type ResidueProfile } from "./suite-v08";
import type { CellInputV10 } from "./suite-v10";
import { v10ParityAgainstFixture } from "./benchmark-v11";
import { measureTasks, unlockDriver, type ArmId, type ArmRecord } from "./driver-v11";
import { FIXED_ARMS, FROZEN_FILE_LIST_V12, V12_FIXTURE_PATH, V12_PREREG_PATH, type VerdictV12 } from "./benchmark-v12";
import {
  ACTIONS,
  AVAILABLE_ACTIONS,
  CONSULT_GATE_OPS,
  CONSULT_READ_MEMORY_OPS,
  DECISION_RULE,
  ESTIMATOR_RULE,
  DECISION_OPS_V12,
  ENTRY_GENERATION,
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
  LEARNING,
  LEARNING_EPOCHS,
  LEARNING_RUNS,
  RUNS,
  TASKS_PER_EPOCH,
  signatureOf,
  type HeldOutId,
  type WorkloadSpecV12,
} from "./suite-v12";

export const V12A_FIXTURE_PATH = "fixtures/capability/virtual-silicon-v1.2-amendment-a.json";
export const V12A_PREREG_PATH = "fixtures/capability/virtual-silicon-v1.2-amendment-a-prereg.json";
export const V12A_REPLAY_COMMAND = "npm run virtual-silicon:v1.2a-benchmark";
export const V12A_CHECK_COMMAND = "npm run check:virtual-silicon-v1.2a";
/** The commit that recorded the original V1.2 run (PR #91 head). */
export const V12_ORIGINAL_COMMIT = "85ccd5588ad8b911ceed20522daa61a0bf56e1de";

export const SEED_BASE_V12A = 13631017;
export const SEED_STEP_V12A = 12;

const ALL: readonly WorkloadSpecV12[] = [...LEARNING, ...HELD_OUT];
const SEED_COUNT = ALL.reduce((sum, item) => sum + item.hotSeedCount + item.coldSeedCount, 0);
export const FRESH_SEEDS_V12A: readonly number[] = Array.from({ length: SEED_COUNT }, (_, k) => SEED_BASE_V12A + SEED_STEP_V12A * k);
export const INSTANCE_ORDER_A: readonly string[] = ALL.map((item) => item.id);

export function seedsForV12A(id: string): { readonly hot: readonly number[]; readonly cold: readonly number[] } {
  let offset = 0;
  for (const item of ALL) {
    const count = item.hotSeedCount + item.coldSeedCount;
    if (item.id === id) {
      const seeds = FRESH_SEEDS_V12A.slice(offset, offset + count);
      return { hot: seeds.slice(0, item.hotSeedCount), cold: seeds.slice(item.hotSeedCount) };
    }
    offset += count;
  }
  throw new Error(`unknown V1.2 amendment instance ${id}`);
}

export const AMENDMENT_REASON_V12A =
  "The sealed V1.2 run is NOT MET: the policy chose the cheapest action (L0-execute, flat + V1.0 formulas) on every held-out workload, but its one-time learning cost and small per-workload consult, decision, freeze and write-back charges made the adaptive aggregate more expensive than running that path directly. This amendment asks a narrower, separately pre-registered question: does an offline, frozen choice from the same estimator select the cheapest verified path and transfer to fresh held-out seeds? It is not tuning: the estimator, action set, workload families and fixed arms are the V1.2 ones, unchanged, on fresh seeds.";
export const OFFLINE_POLICY_RULE_V12A =
  "Offline, once, before any held-out run: run every available V1.2 action on the two fresh learning instances, admit the results to the learned table, consult it for each held-out family's profile, compute E[C(a) | X, E] with the V1.2 estimator, choose the argmin (tie-break by the fixed action order), and freeze that choice per family. All of this is booked to the amortized ledger.";
export const HELD_OUT_RULE_V12A =
  "Held-out: each workload runs only its frozen action. Zero decision, consult, learning, freeze or write-back ops are charged to held-out workloads; every execution op of the frozen action is counted. Write-back of the verified held-out result happens offline after all held-out runs and is booked to the amortized ledger. The four fixed arms and every available action are also measured on the same tasks for comparison.";
export const SUCCESS_RULE_V12A =
  "MET iff every correctness gate holds AND on every held-out workload C_adaptive <= min(C_flat, C_hierarchical), where C_flat = min(flat + V1.0 formulas, plain flat) and C_hierarchical = min(hierarchical V1.0 with memory, hierarchical without memory), compared by integer cross-multiplication of proxy numerator and verified outcomes. If the frozen choice is not the cheapest on any workload, the verdict is NOT MET.";
export const VERDICT_RULE_V12A =
  "INSUFFICIENT_EVIDENCE if any correctness gate fails: any learning or held-out run is not bit-exact or not fully verified, any memory or experience probe is not rejected, the experience control is not accepted, the frozen execution differs from its fixed-arm run, V1.0 parity fails, the two repeat runs differ, or no action is admitted for a family. If the run cannot complete, no fixture is written and the amendment stays INSUFFICIENT_EVIDENCE. Otherwise MET or NOT MET by the success rule. No tuning after results; a bug found after sealing is a further, separately sealed amendment.";
export const AMORTIZED_LABEL = "amortized, not part of the per-workload success condition";
export const CONSTRUCTION_NOTE_V12A =
  "With a free frozen choice, the adaptive arm equals the chosen fixed arm by construction. What this amendment demonstrates is that the offline choice selects the cheapest verified path and that the choice transfers to fresh held-out seeds. It is not a strict win over the best fixed arm.";
export const BREAK_EVEN_RULE_V12A =
  "Break-even, reported only: L = the amortized ledger's proxy numerator. Against each fixed arm X, per held-out workload w, the saving is s_w = X_w - adaptive_w. Per workload, the number of held-out runs that repay L is ceil(L / s_w) when s_w > 0, otherwise never. Over the six-workload mix, passes = ceil(L / sum of s_w) when the sum is positive, otherwise never.";

const FROZEN_FILES = [
  ...FROZEN_FILE_LIST_V12,
  V12_FIXTURE_PATH,
  V12_PREREG_PATH,
  "src/lib/capability/engine/virtual-silicon/benchmark-v12.ts",
  "src/lib/capability/engine/virtual-silicon/estimator-v12.ts",
  "src/lib/capability/engine/virtual-silicon/suite-v12.ts",
  "scripts/virtual-silicon-v1.2-benchmark.ts",
] as const;
export const FROZEN_FILE_LIST_V12A: readonly string[] = FROZEN_FILES;

function repoRoot(): string {
  return join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..", "..");
}

function originalV12(): { preregistrationHash: string; fixture_sha256: string; verdict: string } {
  const recorded = JSON.parse(readFileSync(join(repoRoot(), V12_FIXTURE_PATH), "utf8")) as { preregistrationHash: string; fixture_sha256: string; verdict: string };
  return { preregistrationHash: recorded.preregistrationHash, fixture_sha256: recorded.fixture_sha256, verdict: recorded.verdict };
}

// ---------------------------------------------------------------------------
// Schedule

export type V12ATask = {
  readonly instance: string;
  readonly phase: "learning" | "held-out";
  readonly taskId: string;
  readonly taskIndex: number;
  readonly run: number;
  readonly epoch: number;
  readonly slot: number;
  readonly role: "hot" | "cold";
  readonly seed: number;
  readonly unique: number;
  readonly signature: string;
  readonly cells: readonly CellInputV10[];
};

function cellsFor(seed: number, unique: number, profile: ResidueProfile, taskIndex: number): CellInputV10[] {
  const cells: CellInputV10[] = [];
  const localSeen = new Set<string>();
  for (let cluster = 0; cluster < CHILD_COUNT; cluster += 1) {
    for (let cell = 0; cell < CELLS_PER_CHILD; cell += 1) {
      const features = featuresForUnit(seed, unique, cluster, cell, profile);
      const signature = features.join(",");
      if (localSeen.has(signature)) throw new Error("a supercluster task repeats a cell signature");
      localSeen.add(signature);
      const index = cluster * CELLS_PER_CHILD + cell;
      cells.push({ cluster, cell, index, features, signature, futureProbe: futureProbeFor(taskIndex * CELL_COUNT + index) });
    }
  }
  if (cells.length !== CELL_COUNT) throw new Error("a supercluster task must hold 16 cells");
  return cells;
}

function buildInstanceA(id: string): readonly V12ATask[] {
  const spec = ALL.find((item) => item.id === id)!;
  const learning = LEARNING.some((item) => item.id === id);
  const runs = learning ? LEARNING_RUNS : RUNS;
  const epochs = learning ? LEARNING_EPOCHS : EPOCHS_PER_RUN;
  if (UNIQUES_PER_SEED !== 4) throw new Error("unique count drifted from the V0 generator");
  if (spec.hotPerEpoch + spec.coldPerEpoch !== TASKS_PER_EPOCH) throw new Error(`${id} epoch width drifted`);
  const seeds = seedsForV12A(id);
  const hot = seeds.hot.flatMap((seed) => spec.hotUniques.map((unique) => ({ seed, unique, role: "hot" as const })));
  const cold = seeds.cold.flatMap((seed) => [0, 1, 2, 3].map((unique) => ({ seed, unique, role: "cold" as const })));
  if (hot.length !== spec.hotPerEpoch) throw new Error(`${id} hot set drifted`);
  const coldPerRun = spec.coldPerEpoch * epochs;
  if (cold.length !== (spec.coldAcrossRuns === "fresh" ? coldPerRun * runs : coldPerRun)) throw new Error(`${id} cold set drifted`);
  const tasks: V12ATask[] = [];
  for (let run = 0; run < runs; run += 1) {
    const runCold = spec.coldAcrossRuns === "fresh" ? cold.slice(run * coldPerRun, (run + 1) * coldPerRun) : cold;
    for (let epoch = 0; epoch < epochs; epoch += 1) {
      const items = [...hot, ...runCold.slice(epoch * spec.coldPerEpoch, (epoch + 1) * spec.coldPerEpoch)];
      items.forEach((item, slot) => {
        const taskIndex = tasks.length;
        const cells = cellsFor(item.seed, item.unique, spec.profile, taskIndex);
        tasks.push({
          instance: id,
          phase: learning ? "learning" : "held-out",
          taskId: `v12a-${id}-r${run}-e${epoch}-k${slot}-s${item.seed}-u${item.unique}-i${taskIndex}`,
          taskIndex, run, epoch, slot, role: item.role, seed: item.seed, unique: item.unique,
          signature: cells.map((cell) => cell.signature).join("|"),
          cells,
        });
      });
    }
  }
  if (tasks.length !== runs * epochs * TASKS_PER_EPOCH) throw new Error(`${id} task count drifted`);
  return tasks;
}

export function buildAmendmentV12ATasks(): Readonly<Record<string, readonly V12ATask[]>> {
  if (new Set(FRESH_SEEDS_V12A).size !== FRESH_SEEDS_V12A.length) throw new Error("fresh seeds are not unique");
  if (FRESH_SEEDS_V12A.some((seed) => seed === 9 || seed === 13 || FRESH_SEEDS_V12.includes(seed))) throw new Error("a reserved or V1.2 seed was scheduled");
  const out: Record<string, readonly V12ATask[]> = {};
  const identityBySignature = new Map<string, string>();
  for (const id of INSTANCE_ORDER_A) {
    const tasks = buildInstanceA(id);
    for (const task of tasks) {
      const identity = `${task.seed}:${task.unique}:${ALL.find((item) => item.id === id)!.profile}`;
      const prior = identityBySignature.get(task.signature);
      if (prior !== undefined && prior !== identity) throw new Error("two different task identities share a supercluster signature");
      identityBySignature.set(task.signature, identity);
    }
    out[id] = tasks;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Preregistration

export function amendmentV12APreregistrationBody() {
  const schedule = buildAmendmentV12ATasks();
  const full = INSTANCE_ORDER_A.flatMap((id) => schedule[id]!.map((task) => ({ taskId: task.taskId, cells: task.cells.map((cell) => ({ index: cell.index, features: [...cell.features], futureProbe: [...cell.futureProbe] })) })));
  const original = originalV12();
  return {
    format: "virtual-silicon-v1.2-amendment-a-preregistration",
    milestone: "V1.2",
    amendment: "A",
    title: "Virtual Silicon V1.2 amendment A — offline frozen choice",
    status: "PRE-REGISTERED BEFORE ANY AMENDED RUN",
    amends: { preregistrationHash: original.preregistrationHash, fixture_sha256: original.fixture_sha256, verdict: original.verdict, commit: V12_ORIGINAL_COMMIT, edited: false },
    reason: AMENDMENT_REASON_V12A,
    software_simulation_only: true,
    physical_asic: false,
    rtl_generated: false,
    level4_writes: false,
    phi: false,
    clinical_claims: false,
    new_architectural_levels: 0,
    new_geometry: false,
    power: "needs real board",
    acquisition_gate: "LOCKED, 0 of 5",
    scp_stub: { label: SCP_STUB_LABEL, kind: SCP_STUB_KIND, called: false, wired_to_production: false },
    decision_rule: { rule: DECISION_RULE, label: "proposed, not a performance theorem" },
    estimator_rule: ESTIMATOR_RULE,
    actions: ACTIONS.map((item) => ({ ...item })),
    fixed_arms: [...FIXED_ARMS],
    arm_groups: { flat: ["flat-closed-form", "flat"], hierarchical: ["hierarchical-v1.0", "hierarchical-no-memory"] },
    choice_granularity: "one frozen choice per held-out workload family, from that family's declared signature",
    offline_policy_rule: OFFLINE_POLICY_RULE_V12A,
    held_out_rule: HELD_OUT_RULE_V12A,
    success_rule: SUCCESS_RULE_V12A,
    verdict_rule: VERDICT_RULE_V12A,
    amortized_label: AMORTIZED_LABEL,
    construction_note: CONSTRUCTION_NOTE_V12A,
    break_even_rule: BREAK_EVEN_RULE_V12A,
    held_out_charges: { decision: 0, consult: 0, learning: 0, freeze: 0, write_back: 0 },
    amortized_ledger: {
      learning: "every learning run, table write, and experience probe harness",
      consult_per_family: { gate_ops: CONSULT_GATE_OPS * AVAILABLE_ACTIONS.length, memory_read_ops: CONSULT_READ_MEMORY_OPS * AVAILABLE_ACTIONS.length },
      decision_per_family: DECISION_OPS_V12,
      freeze_memory_ops_per_family: FREEZE_MEMORY_OPS,
      write_back_memory_ops_per_held_out_workload_offline: WRITE_BACK_MEMORY_OPS,
      learn_write_memory_ops_per_entry: LEARN_WRITE_MEMORY_OPS,
    },
    learning: LEARNING.map((item) => ({ id: item.id, profile: item.profile, runs: LEARNING_RUNS, epochs_per_run: LEARNING_EPOCHS, tasks_per_epoch: TASKS_PER_EPOCH, seeds: [...seedsForV12A(item.id).hot] })),
    held_out: HELD_OUT.map((item) => ({ id: item.id, kind: item.kind, profile: item.profile, signature: signatureOf(item.id), counts: countsFor(signatureOf(item.id)), seeds: { hot: [...seedsForV12A(item.id).hot], cold: [...seedsForV12A(item.id).cold] } })),
    held_out_note: "The same six held-out workload families as V1.2, unchanged, on fresh seeds.",
    fresh_seeds: [...FRESH_SEEDS_V12A],
    seed_rule: `${FRESH_SEEDS_V12A.length} seeds, ${SEED_BASE_V12A} + ${SEED_STEP_V12A}k for k = 0..${FRESH_SEEDS_V12A.length - 1}: ${LEARNING.length} learning, ${FRESH_SEEDS_V12A.length - LEARNING.length} held out. Seeds 9 and 13, the 42 V1.2 seeds, the V1.1 and V1.1 amendment A seeds, and every seed in any earlier capability fixture are excluded. The check asserts disjointness, including between learning and held-out.`,
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    results_forbidden_in_this_file: true,
    schedule: INSTANCE_ORDER_A.flatMap((id) => schedule[id]!.map((task) => ({ instance: task.instance, phase: task.phase, taskId: task.taskId, seed: task.seed, unique: task.unique, signature_sha256: sha256Text(task.signature) }))),
    schedule_sha256: sha256Text(stableJson(full)),
    replay: { command: V12A_REPLAY_COMMAND, check: V12A_CHECK_COMMAND },
  };
}

export function sealAmendmentV12A(): { readonly text: string; readonly hash: string; readonly fileSha256: string } {
  const prereg = seal(amendmentV12APreregistrationBody(), "preregistrationHash");
  if (/"(totalOps|opsPerVerifiedOutcome|numerator)"/.test(prereg.text)) throw new Error("amendment preregistration contains a measured result field");
  unlockDriver(prereg.hash);
  return { text: prereg.text, hash: prereg.hash, fileSha256: sha256Text(prereg.text) };
}

// ---------------------------------------------------------------------------
// Run

export type Cost = { readonly totalOps: number; readonly memoryOps: number; readonly numerator: number };
const cost = (totalOps: number, memoryOps: number): Cost => ({ totalOps, memoryOps, numerator: totalOps * SOFTWARE_OP_UNIT_COST + memoryOps * MEMORY_OP_UNIT_COST });
const addCost = (...items: readonly Cost[]): Cost => cost(items.reduce((sum, item) => sum + item.totalOps, 0), items.reduce((sum, item) => sum + item.memoryOps, 0));
const MEASURED_ARMS: readonly ArmId[] = AVAILABLE_ACTIONS.map((item) => item.arm!) as ArmId[];
const actionOf = (arm: ArmId): ActionId => AVAILABLE_ACTIONS.find((item) => item.arm === arm)!.id;
const armOf = (action: ActionId): ArmId => ACTIONS.find((item) => item.id === action)!.arm!;

function bitExact(arm: ArmRecord): boolean {
  return arm.verifiedOutcomes === arm.tasks && arm.bitExactMatches === arm.cells && arm.faceMismatches === 0 && arm.v0ProbesRejected === arm.cells
    && arm.memoryProbesRejected === arm.memoryProbesAdversarial && arm.memoryProbeCases.every((item) => item.passed) && arm.channelsSumToTotal;
}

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
  const variants: { id: string; entry: LearnedEntry; tagged: boolean; want: string }[] = [
    { id: "wrong-profile", entry: { ...base, profile: other }, tagged: true, want: "identity" },
    { id: "wrong-action", entry: { ...base, action: a === "L0-execute" ? "reuse-L1-L2" : "L0-execute" }, tagged: true, want: "identity" },
    { id: "stale-generation", entry: { ...base, generation: ENTRY_GENERATION - 1 }, tagged: true, want: "generation" },
    { id: "untagged", entry: base, tagged: false, want: "admission" },
    { id: "unverified", entry: { ...base, verifiedOutcomes: base.tasks - 1 }, tagged: true, want: "verification:outcomes" },
    { id: "not-bit-exact", entry: { ...base, bitExactCells: base.cells - 1 }, tagged: true, want: "verification:bit-exact" },
    { id: "probes-not-rejected", entry: { ...base, probesRejected: base.probesAdversarial - 1 }, tagged: true, want: "verification:probes" },
    { id: "inconsistent-total", entry: { ...base, totalNumerator: base.totalNumerator - 1 }, tagged: true, want: "verification:total" },
  ];
  const cases: ProbeCase[] = [];
  let ops = 0;
  let memoryOps = 0;
  for (const variant of variants) {
    const table = new LearnedTable();
    const write = table.plantForProbe(p, a, variant.entry, variant.tagged);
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
const ceilDiv = (a: number, b: number) => Math.floor((a + b - 1) / b);

function runAmendmentV12A(schedule: Readonly<Record<string, readonly V12ATask[]>>) {
  // Phase 1, offline: learn, consult, decide, freeze. Booked to the amortized ledger only.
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
    return { instance: inst.id, profile: inst.profile, seeds: [...seedsForV12A(inst.id).hot], actions };
  });
  const probes = runExperienceProbes(learning[0]!.actions[0]!.entry);
  let consultOps = 0;
  let consultMemory = 0;
  const decisions = HELD_OUT.map((w) => {
    const x = signatureOf(w.id);
    const counts = countsFor(x);
    const estimates = ACTIONS.map((spec) => {
      if (!spec.available) return { action: spec.id, admitted: false, reasons: ["unavailable"], times4: null as number | null, estimate: null as number | null };
      const found = table.consult(x.profile, spec.id);
      consultOps += found.ops + found.memoryOps;
      consultMemory += found.memoryOps;
      const times4 = found.entry ? estimateTimes4(found.entry, counts) : null;
      return { action: spec.id, admitted: found.entry !== null, reasons: [...found.reasons], times4, estimate: times4 === null ? null : times4 / 4 };
    });
    return { id: w.id as HeldOutId, signature: x, counts, estimates, chosen: chooseAction(estimates) };
  });
  const frozen = Object.fromEntries(decisions.map((d) => [d.id, d.chosen]));

  // Phase 2, held-out: execute only the frozen choice. Nothing is charged but its execution.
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
    const fixed = FIXED_ARMS.map((arm) => armSummary(byArm(arm)));
    const num = (id: string) => fixed.find((arm) => arm.id === id)!;
    const flatBest = [num("flat-closed-form"), num("flat")].sort((p, q) => p.numerator - q.numerator)[0]!;
    const hierBest = [num("hierarchical-v1.0"), num("hierarchical-no-memory")].sort((p, q) => p.numerator - q.numerator)[0]!;
    const best = [flatBest, hierBest].sort((p, q) => p.numerator - q.numerator)[0]!;
    const adaptive = executed ? { ...armSummary(executed), identicalToFixedRun } : null;
    const passed = adaptive !== null && adaptive.numerator * best.verifiedOutcomes <= best.numerator * adaptive.verifiedOutcomes;
    const est = d.estimates.find((item) => item.action === d.chosen);
    return {
      id: d.id,
      kind: HELD_OUT.find((item) => item.id === d.id)!.kind,
      seeds: { hot: [...seedsForV12A(d.id).hot], cold: [...seedsForV12A(d.id).cold] },
      signature: d.signature,
      counts: d.counts,
      estimates: d.estimates,
      chosen: d.chosen,
      chosenArm: d.chosen === null ? null : armOf(d.chosen),
      chosenLevel: d.chosen === null ? null : ACTIONS.find((item) => item.id === d.chosen)!.level,
      estimatedChosen: est?.estimate ?? null,
      heldOutCharges: { decision: 0, consult: 0, learning: 0, freeze: 0, writeBack: 0 },
      adaptive,
      fixed,
      actual: AVAILABLE_ACTIONS.map((spec) => ({ action: spec.id, arm: spec.arm!, numerator: byArm(spec.arm!).proxy.numerator })),
      cFlat: { arm: flatBest.id, numerator: flatBest.numerator },
      cHierarchical: { arm: hierBest.id, numerator: hierBest.numerator },
      best: best.id,
      test: adaptive ? `${adaptive.numerator} * ${best.verifiedOutcomes} <= ${best.numerator} * ${adaptive.verifiedOutcomes}` : "no frozen choice",
      passed,
      choiceIsCheapest: passed,
      all: all.map((arm) => armSummary(arm)),
      allBitExact: all.every((arm) => bitExact(arm)) && (executed === null || bitExact(executed)),
    };
  });

  // Phase 3, offline after held-out: write back verified results. Amortized ledger only.
  const writeBackMemory = workloads.filter((w) => w.adaptive !== null && w.adaptive.bitExact).length * WRITE_BACK_MEMORY_OPS;
  const learningRuns = addCost(...learning.flatMap((inst) => inst.actions.map((item) => cost(item.arm.totalOps, item.arm.memoryOps))));
  const ledger = {
    learningRuns,
    tableWrites: cost(tableWriteMemory, tableWriteMemory),
    probeHarness: probes.cost,
    consult: cost(consultOps, consultMemory),
    decision: cost(DECISION_OPS_V12 * HELD_OUT.length, 0),
    freeze: cost(FREEZE_MEMORY_OPS * HELD_OUT.length, FREEZE_MEMORY_OPS * HELD_OUT.length),
    writeBack: cost(writeBackMemory, writeBackMemory),
  };
  const amortized = { ...ledger, total: addCost(...Object.values(ledger)), label: AMORTIZED_LABEL };
  const L = amortized.total.numerator;
  const adaptiveHeldOut = workloads.reduce((sum, w) => sum + (w.adaptive ? w.adaptive.numerator : 0), 0);
  const fixedHeldOut = Object.fromEntries(FIXED_ARMS.map((arm) => [arm, workloads.reduce((sum, w) => sum + w.fixed.find((item) => item.id === arm)!.numerator, 0)]));
  const verifiedOutcomes = workloads.reduce((sum, w) => sum + (w.adaptive ? w.adaptive.verifiedOutcomes : 0), 0);
  const breakEven = FIXED_ARMS.map((arm) => {
    const perWorkload = workloads.map((w) => {
      const saving = w.fixed.find((item) => item.id === arm)!.numerator - (w.adaptive ? w.adaptive.numerator : 0);
      return { id: w.id, saving, heldOutRuns: saving > 0 ? ceilDiv(L, saving) : null };
    });
    const mixSaving = perWorkload.reduce((sum, item) => sum + item.saving, 0);
    return { against: arm, perWorkload, mixSaving, mixPasses: mixSaving > 0 ? ceilDiv(L, mixSaving) : null };
  });
  const gates = {
    learningBitExact: learning.every((inst) => inst.actions.every((item) => item.arm.bitExact)),
    learningEpochsSumToTotal: learning.every((inst) => inst.actions.every((item) => item.epochNumerators.reduce((s, v) => s + v, 0) === item.arm.numerator)),
    heldOutBitExact: workloads.every((w) => w.allBitExact),
    frozenExecutionIdentical: workloads.every((w) => w.adaptive !== null && w.adaptive.identicalToFixedRun),
    everyFamilyFrozen: decisions.every((d) => d.chosen !== null),
    memoryProbesRejected: workloads.every((w) => w.all.every((arm) => arm.memoryProbesRejected === arm.memoryProbesAdversarial)) && learning.every((inst) => inst.actions.every((item) => item.arm.memoryProbesRejected === item.arm.memoryProbesAdversarial)),
    experienceProbesRejected: probes.rejected === probes.adversarial,
    experienceControlAccepted: probes.controlAccepted,
  };
  return {
    learning: learning.map((inst) => ({ instance: inst.instance, profile: inst.profile, seeds: inst.seeds, actions: inst.actions.map((item) => ({ action: item.action, arm: item.arm, epochNumerators: item.epochNumerators })) })),
    frozen,
    experienceProbes: { cases: probes.cases, rejected: probes.rejected, adversarial: probes.adversarial, controlAccepted: probes.controlAccepted },
    workloads,
    amortized,
    totals: { adaptiveHeldOut, adaptiveWithAmortized: adaptiveHeldOut + L, fixedHeldOut, verifiedOutcomes },
    breakEven,
    gates,
  };
}

export function buildAmendmentV12AFixture() {
  const prereg = sealAmendmentV12A();
  const parity = v10ParityAgainstFixture();
  const schedule = buildAmendmentV12ATasks();
  const first = runAmendmentV12A(schedule);
  const second = runAmendmentV12A(schedule);
  const repeatHash = sha256Text(stableJson(first));
  const repeatMatch = repeatHash === sha256Text(stableJson(second));
  const gatesOk = Object.values(first.gates).every(Boolean) && parity.matches && repeatMatch;
  const verdict: VerdictV12 = !gatesOk ? "INSUFFICIENT_EVIDENCE" : first.workloads.every((w) => w.passed) ? "MET" : "NOT MET";
  const original = originalV12();
  const statement = [
    `Amendment A verdict ${verdict}. The original sealed V1.2 verdict stays ${original.verdict}.`,
    `Frozen choices: ${Object.entries(first.frozen).map(([id, action]) => `${id} ${action}`).join("; ")}.`,
    `C_adaptive <= min(C_flat, C_hierarchical) on ${first.workloads.filter((w) => w.passed).length} of ${first.workloads.length} held-out workloads.`,
    `Held-out policy charges: zero. Amortized ledger: proxy numerator ${first.amortized.total.numerator} (${AMORTIZED_LABEL}).`,
    "By construction the adaptive arm equals the chosen arm; this is not a strict win.",
    "Proxy, not market price. No revenue and no live customer billing are claimed.",
  ].join(" ");
  const body = {
    format: "virtual-silicon-v1.2-amendment-a",
    milestone: "V1.2",
    amendment: "A",
    title: "Virtual Silicon V1.2 amendment A — offline frozen choice",
    status: "RECORDED — SOFTWARE OFFLINE FROZEN-CHOICE TEST",
    amends: { preregistrationHash: original.preregistrationHash, fixture_sha256: original.fixture_sha256, verdict: original.verdict, commit: V12_ORIGINAL_COMMIT, edited: false },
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
    fresh_seeds: [...FRESH_SEEDS_V12A],
    rules: { reason: AMENDMENT_REASON_V12A, offline_policy: OFFLINE_POLICY_RULE_V12A, held_out: HELD_OUT_RULE_V12A, success: SUCCESS_RULE_V12A, verdict: VERDICT_RULE_V12A, construction: CONSTRUCTION_NOTE_V12A, break_even: BREAK_EVEN_RULE_V12A, amortized: AMORTIZED_LABEL },
    economic_proxy: { label: PROXY_PRICE_LABEL, software: SOFTWARE_OP_UNIT_COST, memory: MEMORY_OP_UNIT_COST },
    repeatability: { runs: 2, match: repeatMatch, hash: repeatHash },
    v10_parity: parity,
    ...first,
    summary: { statement },
    frozen_files: FROZEN_FILES.map((path) => ({ path, sha256: sha256Text(readFileSync(join(repoRoot(), path), "utf8")) })),
    verdict,
    replay: { command: V12A_REPLAY_COMMAND, check: V12A_CHECK_COMMAND },
    hash_note: "fixture_sha256 is the SHA-256 of the canonical JSON body with that field removed. preregistrationHash was sealed before any amended run.",
  };
  const sealed = seal(body, "fixture_sha256");
  return { text: sealed.text, hash: sealed.hash, preregText: prereg.text, preregHash: prereg.hash };
}

// ---------------------------------------------------------------------------
// Presentational data, copied literally into the V1.2 section and the evidence entry and compared by the check

type View = ReturnType<typeof runAmendmentV12A> & { verdict: string; preregistrationHash: string; fixture_sha256: string; fresh_seeds: number[]; amends: { preregistrationHash: string; verdict: string }; summary: { statement: string } };
const str = (value: unknown) => String(value);

export function amendmentV12ASectionData(f: View) {
  return {
    hash: f.preregistrationHash,
    body: f.fixture_sha256,
    verdict: f.verdict,
    amends: `${f.amends.preregistrationHash} (${f.amends.verdict}, unchanged)`,
    seeds: `${f.fresh_seeds[0]} to ${f.fresh_seeds.at(-1)}, step ${SEED_STEP_V12A} (${f.fresh_seeds.length} seeds; ${LEARNING.length} learning, ${f.fresh_seeds.length - LEARNING.length} held out)`,
    statement: f.summary.statement,
    workloads: f.workloads.map((w) => ({
      id: w.id,
      chosen: `${w.chosen} at ${w.chosenLevel} (${w.chosenArm})`,
      adaptive: str(w.adaptive?.numerator),
      fixed: w.fixed.map((arm) => `${arm.id} ${arm.numerator}`).join("; "),
      best: `${w.best}`,
      test: `${w.test} ${w.passed ? "passed" : "failed"}`,
    })),
    amortized: `${f.amortized.total.numerator} (${AMORTIZED_LABEL}): learning runs ${f.amortized.learningRuns.numerator}, table writes ${f.amortized.tableWrites.numerator}, probe harness ${f.amortized.probeHarness.numerator}, consult ${f.amortized.consult.numerator}, decision ${f.amortized.decision.numerator}, freeze ${f.amortized.freeze.numerator}, offline write-back ${f.amortized.writeBack.numerator}`,
    totals: `adaptive held-out ${f.totals.adaptiveHeldOut}; with amortized ledger ${f.totals.adaptiveWithAmortized}; fixed arms held-out ${Object.entries(f.totals.fixedHeldOut).map(([id, value]) => `${id} ${value}`).join(", ")} (${f.totals.verifiedOutcomes} verified outcomes)`,
    breakEven: f.breakEven.map((b) => `${b.against}: ${b.mixPasses === null ? "never" : `${b.mixPasses} passes of the six-workload mix`} (per workload ${b.perWorkload.map((item) => `${item.id} ${item.heldOutRuns === null ? "never" : item.heldOutRuns}`).join(", ")})`),
    probes: `${f.experienceProbes.rejected}/${f.experienceProbes.adversarial} experience probes rejected; control ${f.experienceProbes.controlAccepted ? "accepted" : "not accepted"}; memory probes rejected on every arm`,
  };
}

export function amendmentV12AEntryData(f: View) {
  return {
    verdict: f.verdict,
    originalVerdict: f.amends.verdict,
    amortized: str(f.amortized.total.numerator),
    choices: f.workloads.map((w) => `${w.id}: ${w.chosen} ${w.adaptive?.numerator} (best fixed ${w.fixed.find((arm) => arm.id === w.best)!.numerator})`).join("; "),
  };
}
